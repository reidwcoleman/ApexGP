import * as THREE from 'three';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';

/**
 * Two things worked out from the finished picture and its depth. Floors that shine give back what stands on them (how much
 * is in the picture's alpha: look.ts), followed across the screen; water does too, and takes the sky where nothing is.
 * And the air indoors shows the sun: a few steps along each line of sight are looked up in the sun's own shadow map.
 */
const FRAG = /* glsl */ `
uniform mat4 inv, vp, sunM; uniform vec3 eye, sunD, sunC, size; uniform float skyK, time, haze;
uniform sampler2D sky; uniform highp sampler2DShadow sunS;
vec3 at( vec2 uv, float d ) { vec4 p = inv * vec4( vec3( uv, d ) * 2.0 - 1.0, 1.0 ); return p.xyz / p.w; }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float h3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float n3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + 1.0 ), f.x ), f.y ), f.z ); }
vec3 skyAt( vec3 d ) { vec2 q = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, 1.0 - ( 0.5 - asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 ) / 0.54 ); vec3 c = textureLod( sky, q, 0.0 ).rgb; return c * c * skyK; }
void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
  vec3 c = inputColor.rgb, P = at( uv, depth ), V = P - eye;
  float far = length( V ), j = ign( gl_FragCoord.xy + 5.588238 * mod( floor( time * 60.0 ), 64.0 ) );
  V /= far;
  float m = 1.0 - inputColor.a;
  if ( m > 0.02 && depth < 1.0 ) {
    bool water = m > 0.93;
    vec3 n = vec3( 0.0, 1.0, 0.0 );
    if ( water ) { vec2 w = P.xz; float t = time * 0.5; n.xz += ( vec2( n3( vec3( w * 1.7, t ) ) + n3( vec3( w * 5.1, t * 1.6 ) ) * 0.5, n3( vec3( w.yx * 1.7 + 9.0, t ) ) + n3( vec3( w.yx * 5.1 + 3.0, t * 1.6 ) ) * 0.5 ) - 0.75 ) * 0.09; n = normalize( n ); }
    vec3 R = reflect( V, n );
    R.y = max( R.y, 0.01 );
    float f = water ? 0.02 + 0.98 * pow( 1.0 - max( 0.0, - dot( V, n ) ), 5.0 ) : m * ( 0.05 + 0.95 * pow( 1.0 - max( 0.0, - V.y ), 3.6 ) );
    float t = 0.02, dt = 0.045, hit = 0.0, last = 0.0;
    vec2 q = uv;
    vec3 O = P + vec3( 0.0, 0.012, 0.0 );
    for ( int i = 0; i < 34; i++ ) {
      last = t; t += dt * ( 0.6 + 0.8 * j ); dt *= 1.17;
      vec4 s = vp * vec4( O + R * t, 1.0 );
      if ( s.w < 0.05 ) break;
      q = s.xy / s.w * 0.5 + 0.5;
      if ( q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 ) break;
      float z = s.z / s.w * 0.5 + 0.5, d = textureLod( depthBuffer, q, 0.0 ).r;
      if ( d < z ) {
        float gap = length( at( q, d ) - eye ) - length( O + R * t - eye );
        if ( gap > - ( 0.1 + min( 0.45, dt * 1.6 ) ) ) { hit = 1.0; break; }
      }
    }
    vec3 r = vec3( 0.0 );
    if ( hit > 0.5 ) {
      float a = last, b = t;
      for ( int i = 0; i < 5; i++ ) { float k = ( a + b ) * 0.5; vec4 s = vp * vec4( O + R * k, 1.0 ); vec2 e = s.xy / s.w * 0.5 + 0.5; if ( textureLod( depthBuffer, e, 0.0 ).r < s.z / s.w * 0.5 + 0.5 ) { b = k; q = e; } else a = k; }
      // (a floor is not a mirror: the further off a thing stands, the softer it comes back)
      float w = water ? 0.0006 : min( 0.014, 0.0012 + b * 0.0035 );
      for ( int i = 0; i < 6; i++ ) { float g = ( float( i ) + j ) * 1.0472; r += min( vec3( 9.0 ), textureLod( inputBuffer, q + vec2( cos( g ), sin( g ) * 1.6 ) * w * ( 0.4 + 0.6 * fract( float( i ) * 0.618 + j ) ), 0.0 ).rgb ); }
      r /= 6.0;
      vec2 g = smoothstep( vec2( 0.0 ), vec2( 0.09 ), q ) * smoothstep( vec2( 0.0 ), vec2( 0.09 ), 1.0 - q );
      hit = g.x * g.y;
    }
    if ( water ) r = mix( skyAt( R ), r, hit ), hit = 1.0;
    c = mix( c, r, f * hit );
  }
  if ( haze > 0.0 ) {
    // only what of the line lies inside the building
    vec3 iv = 1.0 / ( V + vec3( 1e-5 ) ), a = - eye * iv, b = ( size - eye ) * iv, lo = min( a, b ), hi = max( a, b );
    float t0 = max( 0.0, max( lo.x, max( lo.y, lo.z ) ) ), t1 = min( min( far, 16.0 ), min( hi.x, min( hi.y, hi.z ) ) );
    if ( t1 > t0 ) {
      float st = ( t1 - t0 ) / 40.0, sum = 0.0;
      for ( int i = 0; i < 40; i++ ) {
        vec3 p = eye + V * ( t0 + ( float( i ) + j ) * st );
        vec4 s = sunM * vec4( p, 1.0 );
        sum += texture( sunS, vec3( s.xy, s.z - 0.0008 ) ) * ( 0.55 + 0.9 * n3( p * 1.7 + vec3( time * 0.05, - time * 0.03, 0.0 ) ) );
      }
      float mu = dot( V, sunD ), g = 0.55, ph = ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * mu, 1.5 );
      c += sunC * sum * st * haze * ( 0.35 + ph );
    }
  }
  outputColor = vec4( c, 1.0 );
}`;

export class Air extends Effect {
  constructor() {
    const U = (v: unknown) => new THREE.Uniform(v);
    super('Air', FRAG, { blendFunction: BlendFunction.SRC, attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, uniforms: new Map<string, THREE.Uniform>([
      ['inv', U(new THREE.Matrix4())], ['vp', U(new THREE.Matrix4())], ['sunM', U(new THREE.Matrix4())], ['eye', U(new THREE.Vector3())], ['sunD', U(new THREE.Vector3())], ['sunC', U(new THREE.Vector3())], ['size', U(new THREE.Vector3(22, 6.2, 15))],
      ['skyK', U(1)], ['time', U(0)], ['haze', U(0.0035)], ['sky', U(null)], ['sunS', U(null)],
    ]) });
  }
  set(k: string, v: unknown) { this.uniforms.get(k)!.value = v; }
  look(cam: THREE.PerspectiveCamera, sun: THREE.DirectionalLight) {
    const g = (k: string) => this.uniforms.get(k)!.value;
    (g('vp') as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    (g('inv') as THREE.Matrix4).copy(g('vp') as THREE.Matrix4).invert();
    (g('eye') as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld);
    this.set('time', performance.now() / 1000);
    const map = sun.shadow.map?.depthTexture;
    if (map) { this.set('sunS', map); (g('sunM') as THREE.Matrix4).copy(sun.shadow.matrix); }
  }
}

/** the last of it, on the finished picture: a little grain, which also hides the steps in a dark wall; and the lens */
export class Film extends Effect {
  constructor() {
    super('Film', /* glsl */ `uniform float t;
      float r( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      void mainImage( const in vec4 i, const in vec2 uv, out vec4 o ) {
        vec2 d = uv - 0.5; float k = dot( d, d );
        vec3 c = vec3( texture2D( inputBuffer, uv + d * k * 0.0035 ).r, i.g, texture2D( inputBuffer, uv - d * k * 0.0035 ).b );
        float g = r( gl_FragCoord.xy + t ) + r( gl_FragCoord.yx + t + 71.0 ) - 1.0, l = dot( c, vec3( 0.3, 0.6, 0.1 ) );
        c += g * mix( 0.0085, 0.005, l );
        // the shoulders of a film: deeper blacks, a touch of warmth above and of blue below
        { float g = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = max( vec3( 0.0 ), g + ( c - g ) * 1.06 ); }
        c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.34 ) * mix( vec3( 0.985, 1.0, 1.02 ), vec3( 1.012, 1.0, 0.985 ), l );
        o = vec4( c * ( 1.0 - k * 0.42 ), i.a );
      }`, { blendFunction: BlendFunction.SRC, attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['t', new THREE.Uniform(0)]]) });
  }
  update() { this.uniforms.get('t')!.value = Math.random() * 1000; }
}
