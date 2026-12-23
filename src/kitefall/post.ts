import * as THREE from 'three';
import { SUN, U } from './look.ts';

/**
 * The picture after the scene is drawn, in as few passes as will do it. The scene goes into one buffer allocated once
 * at the most it will ever need; how much of it is used changes freely from frame to frame, so resolution follows the
 * graphics chip without anything being rebuilt. Then: contact shade at half size, bloom down and up a short chain,
 * shafts from the sun, the grade, and one last pass that smooths edges, scales up and sharpens.
 */
const VERT = 'out vec2 uv; void main(){ vec2 p = vec2( float( ( gl_VertexID << 1 ) & 2 ), float( gl_VertexID & 2 ) ); uv = p; gl_Position = vec4( p * 2.0 - 1.0, 0.0, 1.0 ); }';
const HEAD = 'precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o;\n';
const DEPTH = /* glsl */ `
uniform sampler2D tD; uniform vec2 uS; uniform vec4 uC; // near, far, tan half-width, tan half-height
float lin( vec2 q ) { float d = texture( tD, q * uS ).r; return uC.x * uC.y / ( uC.y - d * ( uC.y - uC.x ) ); }
vec3 vp( vec2 q ) { float z = lin( q ); return vec3( ( q * 2.0 - 1.0 ) * uC.zw * z, z ); }
`;
type Uni = Record<string, THREE.IUniform>;
const pass = (frag: string, u: Uni, add = false) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: HEAD + frag, uniforms: u, depthTest: false, depthWrite: false, ...(add ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true } : {}) });

const BLOOMS = 4;
export class Post {
  /** how much of the buffer's width and height is drawn, 0.4 .. 1 */
  scale = 1;
  ao = true;
  private r: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private cam: THREE.PerspectiveCamera;
  private lean: boolean;
  private tri: THREE.Mesh;
  private ts = new THREE.Scene();
  private tc = new THREE.Camera();
  private rt!: THREE.WebGLRenderTarget;
  private aoA!: THREE.WebGLRenderTarget;
  private aoB!: THREE.WebGLRenderTarget;
  private ldr!: THREE.WebGLRenderTarget;
  private shaft!: THREE.WebGLRenderTarget;
  private bl: THREE.WebGLRenderTarget[] = [];
  private m: Record<string, THREE.RawShaderMaterial> = {};
  private S = { value: new THREE.Vector2(1, 1) };
  private C = { value: new THREE.Vector4() };
  private D: THREE.IUniform = { value: null };
  private g = { uHurt: { value: 0 }, uStorm: { value: 0 }, uLow: { value: 0 }, uTime: { value: 0 } };
  private w = 1;
  private h = 1;

  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, lean: boolean) {
    this.r = r;
    this.scene = scene;
    this.cam = cam;
    this.lean = lean;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    this.tri = new THREE.Mesh(g);
    this.tri.frustumCulled = false;
    this.ts.add(this.tri);
    const { S, C, D } = this, T = (): THREE.IUniform => ({ value: null }), P = { value: new THREE.Vector2() };
    this.m.ao = pass(DEPTH + /* glsl */ `
      uniform vec2 uP;
      // whole texels only: half this size, a pixel's middle falls between two of them, and rounding either way draws stripes
      vec3 at( ivec2 c ) { vec2 q = ( vec2( c ) + 0.5 ) * uP; float d = texelFetch( tD, clamp( c, ivec2( 0 ), ivec2( 1.0 / uP ) - 1 ), 0 ).r, z = uC.x * uC.y / ( uC.y - d * ( uC.y - uC.x ) ); return vec3( ( q * 2.0 - 1.0 ) * uC.zw * z, z ); }
      void main(){
        ivec2 c = ivec2( gl_FragCoord.xy ) * 2; vec2 uv = ( vec2( c ) + 0.5 ) * uP; vec3 p = at( c );
        if ( p.z > 110.0 ) { o = vec4( 1.0, 1.0, 1.0, 1.0 ); return; }
        vec3 r = at( c + ivec2( 1, 0 ) ), l = at( c - ivec2( 1, 0 ) ), t = at( c + ivec2( 0, 1 ) ), b = at( c - ivec2( 0, 1 ) );
        vec3 dx = abs( r.z - p.z ) < abs( p.z - l.z ) ? r - p : p - l, dy = abs( t.z - p.z ) < abs( p.z - b.z ) ? t - p : p - b;
        vec3 n = normalize( cross( dy, dx ) );
        vec2 rad = min( vec2( 1.15 / ( uC.z * 2.0 ), 1.15 / ( uC.w * 2.0 ) ) / p.z, vec2( 0.16 ) );
        float an = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2832, oc = 0.0;
        for ( int i = 0; i < 9; i ++ ) {
          float f = ( float( i ) + 0.5 ) / 9.0, a = an + float( i ) * 2.39996;
          vec3 v = at( ivec2( ( uv + vec2( cos( a ), sin( a ) ) * rad * f ) / uP ) ) - p;
          float d2 = dot( v, v ); oc += max( 0.0, dot( v, n ) - 0.012 - p.z * 0.0022 ) / ( d2 + 0.03 ) * max( 0.0, 1.0 - d2 / 1.6 );
        }
        float k = clamp( 1.0 - oc * 0.21, 0.0, 1.0 ); k = mix( k, 1.0, smoothstep( 60.0, 110.0, p.z ) );
        float z = p.z / 110.0 * 255.0; o = vec4( k, floor( z ) / 255.0, fract( z ), 1.0 );
      }`, { tD: D, uS: S, uC: C, uP: P });
    this.m.blur = pass(/* glsl */ `uniform sampler2D tA; uniform vec2 uS; uniform vec2 uP;
      void main(){ vec4 c = texture( tA, uv * uS ); float z = c.g * 255.0 + c.b, s = 0.0, w = 0.0;
        for ( int y = -1; y <= 2; y ++ ) for ( int x = -1; x <= 2; x ++ ) { vec4 q = texture( tA, min( uv * uS + ( vec2( float( x ), float( y ) ) - 0.5 ) * uP, uS - uP ) ); float k = max( 0.0, 1.0 - abs( q.g * 255.0 + q.b - z ) / ( 0.35 + z * 0.06 ) ) + 1e-3; s += q.r * k; w += k; }
        o = vec4( s / w ); }`, { tA: T(), uS: S, uP: { value: new THREE.Vector2() } });
    const box = /* glsl */ `
      vec3 dn( sampler2D t, vec2 q, vec2 p ) { vec2 m = uS - p * 1.0;
        #define X( a, b ) texture( t, min( q + vec2( a, b ) * p, m ) ).rgb
        return X( 0.0, 0.0 ) * 0.25 + ( X( -1.0, -1.0 ) + X( 1.0, -1.0 ) + X( -1.0, 1.0 ) + X( 1.0, 1.0 ) ) * 0.125 + ( X( -2.0, 0.0 ) + X( 2.0, 0.0 ) + X( 0.0, -2.0 ) + X( 0.0, 2.0 ) ) * 0.0625; }`;
    this.m.first = pass('uniform sampler2D tA; uniform vec2 uS; uniform vec2 uP;' + box + 'void main(){ vec3 c = min( dn( tA, uv * uS, uP ), vec3( 24.0 ) ); float l = max( c.r, max( c.g, c.b ) ); o = vec4( c * smoothstep( 0.85, 1.5, l ), 1.0 ); }', { tA: T(), uS: S, uP: { value: new THREE.Vector2() } });
    this.m.down = pass('uniform sampler2D tA; uniform vec2 uS; uniform vec2 uP;' + box + 'void main(){ o = vec4( dn( tA, uv * uS, uP ), 1.0 ); }', { tA: T(), uS: S, uP: { value: new THREE.Vector2() } });
    // the sun's shafts: how much open sky lies between here and it
    this.m.shaft = pass('uniform sampler2D tD; uniform vec2 uS; uniform vec3 uSunAt; void main(){ vec2 d = ( uSunAt.xy - uv ) * 0.82; float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), s = 0.0; for ( int i = 0; i < 14; i ++ ) { float f = ( float( i ) + a ) / 14.0; vec2 q = uv + d * f; float in1 = step( 0.0, q.x ) * step( q.x, 1.0 ) * step( 0.0, q.y ) * step( q.y, 1.0 ); s += mix( 0.6, step( 0.999995, texture( tD, clamp( q, 0.001, 0.999 ) * uS ).r ), in1 ) * ( 1.0 - f * 0.5 ); } vec2 e = ( uSunAt.xy - uv ) * vec2( 1.6, 1.0 ); o = vec4( s / 10.5 * exp( - dot( e, e ) * 2.1 ) * uSunAt.z ); }', { tD: D, uS: S, uSunAt: { value: new THREE.Vector3() } });
    this.m.grade = pass(/* glsl */ `
      uniform sampler2D tA; uniform sampler2D tO; uniform sampler2D tB; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3; uniform sampler2D tF; uniform vec2 uB; uniform vec2 uS; uniform float uHurt, uStorm, uLow, uFull, uNightK; uniform vec3 uSunC;
      vec3 curve( vec3 x ) { x = max( x, 0.0 ); return clamp( ( x * ( 2.35 * x + 0.06 ) ) / ( x * ( 2.15 * x + 0.62 ) + 0.16 ), 0.0, 1.0 ); }
      // the glow, wider and fainter by turns: read straight from the chain, so there's no climbing back up it
      vec3 soft( sampler2D t, vec2 q, float k ) { vec2 p = uB * k, m = uS - p; return ( texture( t, min( q + p * vec2( 0.6, 0.2 ), m ) ).rgb + texture( t, min( q + p * vec2( -0.2, 0.6 ), m ) ).rgb + texture( t, min( q + p * vec2( -0.6, -0.2 ), m ) ).rgb + texture( t, min( q + p * vec2( 0.2, -0.6 ), m ) ).rgb ) * 0.25; }
      void main(){
        vec2 q = uv * uS; vec3 c = texture( tA, q ).rgb;
        if ( uFull > 0.5 ) {
          float ao = texture( tO, q ).r; float l0 = dot( c, vec3( 0.3, 0.55, 0.15 ) );
          // shade gathers colour, not soot, and bright things shrug it off
          c *= mix( vec3( 1.0 ), mix( vec3( 0.2, 0.15, 0.26 ), vec3( 1.0 ), ao ), 1.0 - smoothstep( 0.9, 2.2, l0 ) );
          c += texture( tB, q ).rgb * 0.16 + soft( tB1, q, 8.0 ) * 0.17 + soft( tB2, q, 16.0 ) * 0.17 + soft( tB3, q, 32.0 ) * 0.15;
          c += uSunC * texture( tF, q ).r;
        }
        vec3 x = c * 0.7;
        float m = max( x.r, max( x.g, x.b ) ); vec3 a = curve( x ), b = x / max( m, 1e-4 ) * curve( vec3( m ) ).r;
        x = mix( a, b, 0.45 * ( 1.0 - smoothstep( 0.9, 2.6, m ) ) );
        float l = dot( x, vec3( 0.2126, 0.7152, 0.0722 ) );
        x = mix( vec3( l ), x, 1.18 );
        x += vec3( -0.012, 0.0, 0.03 ) * ( 1.0 - smoothstep( 0.0, 0.45, l ) ) + vec3( 0.022, 0.01, -0.02 ) * smoothstep( 0.45, 1.0, l );
        vec2 e = uv - 0.5; float v = dot( e, e );
        x *= 1.0 - v * 0.42;
        x = mix( x, vec3( l * 0.55 + 0.02, l * 0.5, l * 0.75 + 0.05 ), uStorm * ( 0.3 + v * 1.2 ) );
        x = mix( x, ( uHurt < 0.0 ? vec3( 0.04, 0.32, 0.72 ) : vec3( 0.62, 0.05, 0.03 ) ) * ( l + 0.25 ), clamp( abs( uHurt ) * v * 2.6, 0.0, 0.85 ) );
        x = clamp( mix( x, vec3( l ), uLow * 0.55 ), 0.0, 1.0 );
        x = mix( x * 12.92, 1.055 * pow( x, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, x ) );
        o = vec4( x, dot( x, vec3( 0.299, 0.587, 0.114 ) ) );
      }`, { tA: T(), tO: T(), tB: T(), tB1: T(), tB2: T(), tB3: T(), uB: { value: new THREE.Vector2() }, tF: T(), uS: S, ...this.g, uFull: { value: lean ? 0 : 1 }, uNightK: U.kNight, uSunC: { value: new THREE.Vector3() } });
    // edges smoothed along their own direction, then scaled to the window with a little of the crispness put back
    this.m.last = pass(/* glsl */ `
      uniform sampler2D tA; uniform vec2 uS; uniform vec2 uP; uniform float uSharp; uniform float uTime;
      void main(){
        vec2 q = uv * uS, m = uS - uP * 0.5;
        #define G( a, b ) texture( tA, min( q + vec2( a, b ) * uP, m ) )
        vec4 M = G( 0.0, 0.0 ), nw = G( -1.0, -1.0 ), ne = G( 1.0, -1.0 ), sw = G( -1.0, 1.0 ), se = G( 1.0, 1.0 );
        float lo = min( M.a, min( min( nw.a, ne.a ), min( sw.a, se.a ) ) ), hi = max( M.a, max( max( nw.a, ne.a ), max( sw.a, se.a ) ) );
        vec3 c = M.rgb;
        if ( hi - lo > max( 0.035, hi * 0.1 ) ) {
          vec2 d = vec2( - ( ( nw.a + ne.a ) - ( sw.a + se.a ) ), ( nw.a + sw.a ) - ( ne.a + se.a ) );
          float k = 1.0 / ( min( abs( d.x ), abs( d.y ) ) + max( ( nw.a + ne.a + sw.a + se.a ) * 0.03125, 0.0078125 ) );
          d = clamp( d * k, -8.0, 8.0 );
          vec3 A = 0.5 * ( G( d.x * -0.16667, d.y * -0.16667 ).rgb + G( d.x * 0.16667, d.y * 0.16667 ).rgb ), B = A * 0.5 + 0.25 * ( G( d.x * -0.5, d.y * -0.5 ).rgb + G( d.x * 0.5, d.y * 0.5 ).rgb );
          float lb = dot( B, vec3( 0.299, 0.587, 0.114 ) ); c = lb < lo || lb > hi ? A : B;
        }
        vec3 av = ( nw.rgb + ne.rgb + sw.rgb + se.rgb ) * 0.25, mn = min( min( nw.rgb, ne.rgb ), min( sw.rgb, se.rgb ) ), mx = max( max( nw.rgb, ne.rgb ), max( sw.rgb, se.rgb ) );
        c = clamp( c + ( c - av ) * uSharp * ( 1.0 - smoothstep( 0.08, 0.4, hi - lo ) ), min( mn, c ), max( mx, c ) );
        o = vec4( c + ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) / 255.0, 1.0 );
      }`, { tA: T(), uS: S, uP: { value: new THREE.Vector2() }, uSharp: { value: 0.55 }, uTime: this.g.uTime });
  }
  set(hurt: number, storm: number, low: number) {
    this.g.uHurt.value = hurt;
    this.g.uStorm.value = storm;
    this.g.uLow.value = low;
  }
  /** the window changed: the only time anything is allocated. w, h: the most pixels the scene is ever drawn at */
  size(w: number, h: number) {
    w = Math.max(16, Math.ceil(w));
    h = Math.max(16, Math.ceil(h));
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    for (const t of [this.rt, this.aoA, this.aoB, this.ldr, this.shaft, ...this.bl]) t?.dispose();
    // eleven bits a channel: half the memory traffic of half-floats, and nobody can tell
    const hdr = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, generateMipmaps: false, depthBuffer: false } as THREE.RenderTargetOptions, low = { type: THREE.UnsignedByteType, depthBuffer: false } as THREE.RenderTargetOptions;
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...hdr, depthBuffer: true });
    if (!this.lean) {
      this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.NearestFilter;
      const a = w >> 1, b = h >> 1;
      this.aoA = new THREE.WebGLRenderTarget(a, b, { ...low, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.aoB = new THREE.WebGLRenderTarget(a, b, low);
      this.shaft = new THREE.WebGLRenderTarget(w >> 2, h >> 2, low);
      this.bl = Array.from({ length: BLOOMS }, (_, i) => new THREE.WebGLRenderTarget(Math.max(4, w >> (i + 2)), Math.max(4, h >> (i + 2)), hdr));
    }
    this.ldr = new THREE.WebGLRenderTarget(w, h, low);
  }
  private run(m: THREE.RawShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.tri.material = m;
    if (to) to.viewport.set(0, 0, Math.ceil(to.width * this.S.value.x), Math.ceil(to.height * this.S.value.y));
    this.r.setRenderTarget(to);
    this.r.render(this.ts, this.tc);
  }
  /** ready every shader in the scene, all at once and without holding anything up. (Which buffer it's for is part of a shader: asked for the window's, they were all made a second time) */
  async ready() {
    this.r.setRenderTarget(this.rt);
    const done = this.r.compileAsync(this.scene, this.cam);
    this.r.setRenderTarget(null);
    await done;
  }
  render(dt: number) {
    const r = this.r, { m, rt } = this, s = this.scale, full = !this.lean, was = r.autoClear;
    const vw = Math.round(this.w * s), vh = Math.round(this.h * s);
    this.S.value.set(vw / this.w, vh / this.h);
    rt.viewport.set(0, 0, vw, vh);
    this.g.uTime.value += dt;
    r.setRenderTarget(rt);
    r.render(this.scene, this.cam);
    r.autoClear = false;
    if (full) {
      const c = this.cam, th = Math.tan((c.fov * Math.PI) / 360);
      this.C.value.set(c.near, c.far, th * c.aspect, th);
      this.D.value = rt.depthTexture;
      if (this.ao) {
        m.ao.uniforms.uP.value.set(1 / vw, 1 / vh);
        this.run(m.ao, this.aoA);
        m.blur.uniforms.tA.value = this.aoA.texture;
        m.blur.uniforms.uP.value.set(1 / this.aoA.width, 1 / this.aoA.height);
        this.run(m.blur, this.aoB);
      }
      m.first.uniforms.tA.value = rt.texture;
      m.first.uniforms.uP.value.set(2 / this.w, 2 / this.h);
      this.run(m.first, this.bl[0]);
      for (let i = 1; i < BLOOMS; i++) {
        m.down.uniforms.tA.value = this.bl[i - 1].texture;
        m.down.uniforms.uP.value.set(1 / this.bl[i - 1].width, 1 / this.bl[i - 1].height);
        this.run(m.down, this.bl[i]);
      }
      // where the sun is on the picture, and whether it's ahead at all
      const v = this.v.copy(SUN).transformDirection(c.matrixWorldInverse), at = m.shaft.uniforms.uSunAt.value as THREE.Vector3, on = v.z < -0.05 ? Math.min(1, (-v.z - 0.05) * 3) : 0;
      if (on) at.set((v.x / -v.z / (th * c.aspect)) * 0.5 + 0.5, (v.y / -v.z / th) * 0.5 + 0.5, on);
      else at.z = 0;
      this.run(m.shaft, this.shaft);
      m.grade.uniforms.tO.value = this.ao ? this.aoB.texture : this.white;
      this.bl.forEach((t, i) => (m.grade.uniforms['tB' + (i || '')].value = t.texture));
      m.grade.uniforms.uB.value.set(1 / this.w, 1 / this.h);
      m.grade.uniforms.tF.value = this.shaft.texture;
      m.grade.uniforms.uSunC.value.copy(U.kS.value).multiplyScalar(0.34 * (1 - this.g.uStorm.value));
    }
    m.grade.uniforms.tA.value = rt.texture;
    this.run(m.grade, this.ldr);
    m.last.uniforms.tA.value = this.ldr.texture;
    m.last.uniforms.uP.value.set(1 / this.w, 1 / this.h);
    this.run(m.last, null);
    r.autoClear = was;
  }
  private v = new THREE.Vector3();
  private white = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
}
