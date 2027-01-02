import * as THREE from 'three';
import { SEA } from './level.ts';
import { glsl, LOW, SUN, SUNC, U } from './look.ts';

/**
 * The sea and the sky. The ship stays still and everything round her moves: her roll, pitch and heave are worked out here and
 * taken from the water and the sky instead, so nothing aboard has to know. The swell is a few long waves; on top of it lies a
 * tile of small ones, drawn once from a wind's spectrum, at three sizes going three ways.
 */
const WAVES: [number, number, number, number][] = [[0.34, 92, 1.15, 0], [-0.1, 57, 0.62, 1.3], [0.95, 38, 0.42, 4.1], [-0.72, 23, 0.26, 2.2], [0.2, 13.5, 0.15, 5.2]];   // heading from ahead, length, height, phase
const waveAt = (x: number, z: number, t: number) => { let y = 0; for (const [a, l, h, p] of WAVES) { const k = (2 * Math.PI) / l; y += h * Math.sin((Math.sin(a) * x + Math.cos(a) * z) * k - Math.sqrt(9.81 * k) * t + p); } return y; };
/** how fast she goes through the water */
const SPEED = 5;

function chop(n: number): THREE.DataTexture {
  const h = new Float32Array(n * n), R = mulberry(5), W: [number, number, number, number][] = [];
  for (let i = 0; i < 80; i++) { const a = (R() - 0.5) * 2.6, k = 2 + Math.pow(R(), 1.7) * 26, x = Math.round(Math.sin(a) * k), y = Math.round(Math.cos(a) * k), l = Math.hypot(x, y) || 1; W.push([x, y, Math.pow(l, -1.25), R() * 6.283]); }
  const S = Array.from({ length: n * 4 }, (_, i) => Math.sin((i / n) * 2 * Math.PI)); void S;
  for (const [x, y, a, p] of W) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = Math.sin(((i * x + j * y) / n) * 2 * Math.PI + p); h[j * n + i] += a * (1 - Math.abs(q)) * 1.6 - a * 0.5; }
  const d = new Uint8Array(n * n * 4); let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const g = (a: number, b: number) => h[((b + n) % n) * n + ((a + n) % n)], k = 4.2; d.set([128 + Math.max(-127, Math.min(127, (g(i - 1, j) - g(i + 1, j)) * k * 127 * 0.5)), 128 + Math.max(-127, Math.min(127, (g(i, j - 1) - g(i, j + 1)) * k * 127 * 0.5)), ((h[j * n + i] - lo) / (hi - lo)) * 255, 255], (j * n + i) * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const mulberry = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class Sea {
  readonly group = new THREE.Group();
  /** the ship's own axes in the world's, and where her middle is */
  readonly ship = new THREE.Matrix4(); private readonly inv = new THREE.Matrix4();
  roll = 0; pitch = 0; heave = 0;
  /** going down: how far over (radians), how far by the head, how much lower (metres) */
  list = 0; trim = 0; sink = 0;
  private readonly water: THREE.Mesh; private readonly dome: THREE.Mesh; private readonly u: Record<string, THREE.IUniform>; private readonly eye = new THREE.Vector3(); private readonly e = new THREE.Euler();
  constructor() {
    const rings = LOW.on ? 54 : 120, arms = LOW.on ? 96 : 200, p: number[] = [0, 0, 0], ix: number[] = [], g = new THREE.BufferGeometry();
    for (let r = 0; r < rings; r++) { const d = 1.2 * Math.pow(7000 / 1.2, r / (rings - 1)); for (let a = 0; a < arms; a++) { const q = (a / arms) * 2 * Math.PI + (r % 2) * (Math.PI / arms); p.push(Math.cos(q) * d, 0, Math.sin(q) * d); } }
    for (let a = 0; a < arms; a++) ix.push(0, 1 + ((a + 1) % arms), 1 + a);
    for (let r = 0; r < rings - 1; r++) for (let a = 0; a < arms; a++) { const i = 1 + r * arms, j = i + arms, b = (a + 1) % arms; if (r % 2) ix.push(i + a, i + b, j + b, i + a, j + b, j + a); else ix.push(i + a, i + b, j + a, i + b, j + b, j + a); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.u = { ...U, chop: { value: chop(LOW.on ? 128 : 256) }, eyeW: { value: this.eye }, run: { value: 0 }, waves: { value: WAVES.map(([a, l, h, ph]) => new THREE.Vector4(Math.sin(a) * 2 * Math.PI / l, Math.cos(a) * 2 * Math.PI / l, h, ph)) }, om: { value: WAVES.map(([, l]) => Math.sqrt(9.81 * 2 * Math.PI / l)) } };
    this.water = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u,
      vertexShader: /* glsl */ `uniform vec3 eyeW; uniform float time, run; uniform vec4 waves[ 5 ]; uniform float om[ 5 ]; varying vec3 w; varying vec3 sw; varying float crest;
        void main() { vec3 p = position; p.xz += eyeW.xz; float far = smoothstep( 900.0, 160.0, length( position.xz ) ); vec2 q = vec2( p.x, p.z + run ); vec2 g = vec2( 0.0 ); float y = 0.0;
          for ( int i = 0; i < 5; i ++ ) { vec4 v = waves[ i ]; float f = dot( v.xy, q ) - om[ i ] * time + v.w, s = sin( f ), c = cos( f ); y += v.z * s; g += v.xy * v.z * c; p.xz -= normalize( v.xy ) * c * v.z * 0.5 * far; }
          p.y = y * far + ${SEA.toFixed(2)}; w = p; sw = normalize( vec3( - g.x * far, 1.0, - g.y * far ) ); crest = y; gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 ); gl_Position.z = min( gl_Position.z, gl_Position.w * 0.99999 ); }`,
      fragmentShader: /* glsl */ `varying vec3 w, sw; varying float crest; uniform vec3 eyeW; uniform float time, run, alarm; uniform sampler2D chop, wear; uniform vec4 fires[ 4 ];
        ${glsl.sky} ${glsl.noise}
        float hullAt( float z ) { return z < -56.0 ? 14.9 * max( 0.0, 1.0 - pow( clamp( ( -56.0 - z ) / 38.0, 0.0, 1.0 ), 1.7 ) ) : z > 52.0 ? 14.9 * ( 1.0 - pow( ( min( z, 92.0 ) - 52.0 ) / 40.0, 2.0 ) * 0.55 ) : 14.9; }
        void main() {
          vec2 q = vec2( w.x, w.z + run ); vec3 v = w - eyeW; float l = length( v ); v /= l; float z = w.z, ax = abs( w.x ), hb = hullAt( z );
          if ( z > -93.0 && z < 85.8 && ax < hb - 0.25 ) discard;
          float a = exp( - l * 0.004 ), b = exp( - l * 0.0012 );
          vec3 c1 = texture2D( chop, q * 0.031 + vec2( 0.011, -0.021 ) * time ).rgb, c2 = texture2D( chop, q.yx * 0.0083 + vec2( -0.0062, 0.0049 ) * time ).rgb${LOW.on ? ', c0 = c1;' : ', c0 = texture2D( chop, q * 0.117 + vec2( -0.045, -0.06 ) * time ).rgb;'}
          vec2 g = ( c1.rg * 2.0 - 1.0 ) * 0.5 * ( 0.3 + 0.7 * a ) + ( c2.yx * 2.0 - 1.0 ) * 0.42 * ( 0.35 + 0.65 * b ) + ( c0.rg * 2.0 - 1.0 ) * 0.34 * a;
          vec3 n = normalize( vec3( sw.x + g.x, 1.0, sw.z + g.y ) ); float nv = max( dot( n, - v ), 0.03 ), f = 0.02 + 0.98 * pow( 1.0 - nv, 5.0 ); f *= 1.0 / ( 1.0 + 1.6 * ( 1.0 - a ) * 0.6 );
          vec3 r = reflect( v, n ); r.y = abs( r.y ) * 0.9 + 0.03; vec3 refl = skyW( normalize( r ), 1.5 + 3.2 * ( 1.0 - a ) );
          vec3 sun = vec3( ${SUN.toArray().map((k) => k.toFixed(4)).join(', ')} ); vec3 h = normalize( sun - v ); float sp = pow( max( dot( n, h ), 0.0 ), mix( 90.0, 420.0, a ) ); refl += vec3( ${SUNC.toArray().map((k) => k.toFixed(3)).join(', ')} ) * sp * mix( 9.0, 26.0, a );
          // light through the backs of the waves
          float back = pow( max( dot( v, sun ) * 0.5 + 0.5, 0.0 ), 3.0 ) * max( 0.0, crest * 0.5 + c2.b * 1.1 - 0.35 ); vec3 deep = vec3( 0.006, 0.026, 0.034 ) * 1.6 + vec3( 0.012, 0.085, 0.078 ) * ( back + 0.16 * max( 0.0, dot( n, sun ) ) );
          vec3 c = mix( deep, refl, f );
          // white water: where the crests break, along her side, and the road she leaves behind her
          float tex = texture2D( wear, q * 0.09 + c1.rg * 0.06 ).b * 0.55 + texture2D( wear, q.yx * 0.31 - c1.gb * 0.05 ).b * 0.55, lace = c1.b * 0.6 + c0.b * 0.5;
          float foam = smoothstep( 0.72, 1.05, c2.b * 0.55 + crest * 0.2 + c1.b * 0.34 - ( 1.0 - b ) * 0.12 ) * ( 0.4 + tex );
          float side = ( z > -96.0 && z < 88.0 ) ? max( 0.0, ax - hb ) : z <= -96.0 ? length( vec2( w.x, z + 95.0 ) ) : 99.0; float bow = smoothstep( -40.0, -92.0, z );
          foam += exp( - side / ( 0.7 + 2.4 * bow + 1.3 * smoothstep( -60.0, 80.0, z ) ) ) * ( 0.3 + 1.3 * tex );
          float arm = ax - 14.0 - ( z + 84.0 ) * 0.3; foam += ( z > -90.0 ? exp( - arm * arm / ( 6.0 + ( z + 90.0 ) * 0.12 ) ) * exp( - ( z + 90.0 ) * 0.011 ) * ( 0.1 + tex * 1.1 ) * 0.5 : 0.0 );
          if ( z > 84.0 ) { float wd = 11.0 + ( z - 84.0 ) * 0.07; foam += smoothstep( wd + 5.0, wd - 7.0, ax ) * exp( - ( z - 84.0 ) * 0.006 ) * ( 0.2 + 1.3 * tex * ( 0.5 + lace ) ); }
          foam = clamp( foam * ( 0.35 + 0.95 * lace ), 0.0, 1.0 ); foam *= mix( 0.55, 1.0, a );
          vec3 fl = vec3( 0.42, 0.45, 0.46 ) * 0.9 + vec3( 1.0, 0.74, 0.48 ) * 0.8 * max( 0.0, dot( n, sun ) + 0.12 ); c = mix( c, fl, foam * 0.88 );
          c = mix( c, skyW( normalize( vec3( v.x, 0.035, v.z ) ), 4.0 ) * 0.9, 1.0 - exp( - max( 0.0, l - 60.0 ) * 0.00052 ) );
          for ( int i = 0; i < 4; i ++ ) if ( fires[ i ].w > 0.01 ) { vec3 d = fires[ i ].xyz - w; float q2 = dot( d, d ); c += vec3( 1.0, 0.4, 0.1 ) * fires[ i ].w * ( f * 0.6 + foam * 0.3 + 0.03 ) * 3.0 / ( 1.0 + q2 * 0.01 ); }
          gl_FragColor = vec4( c, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.water.frustumCulled = false; this.water.renderOrder = 50;   // (last of all that is solid: most of it is behind the ship, and need not be worked out)
    this.water.matrixAutoUpdate = false;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, run: this.u.run },
      vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 50.0, 1.0 ); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform float time; ${glsl.dome} void main() { vec3 n = tilt * normalize( d ); vec3 c = skyW( n, 0.0 ); float s = max( dot( n, vec3( ${SUN.toArray().map((k) => k.toFixed(4)).join(', ')} ) ), 0.0 ); c += vec3( 1.0, 0.72, 0.42 ) * ( pow( s, 2600.0 ) * 60.0 + pow( s, 90.0 ) * 0.9 + pow( s, 12.0 ) * 0.22 ); c = mix( c, skyW( normalize( vec3( n.x, 0.035, n.z ) ), 4.0 ) * 0.9, smoothstep( 0.05, -0.005, n.y ) ); gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 51;
    this.group.add(this.dome, this.water);
  }
  /** t: seconds; cam: the eye, in the ship's axes */
  update(t: number, cam: THREE.Vector3) {
    // she answers the long waves, late and smoothly: the height of the water at her bow, stern and sides
    const W = (x: number, z: number) => waveAt(x, z + t * SPEED, t - 0.6) * 0.62, b = W(0, -70), s = W(0, 65), p = W(-13, 0), q = W(13, 0);
    this.heave = (b + s + p + q) / 4 - this.sink; this.pitch = Math.atan2(b - s, 135) * 1.5 - this.trim; this.roll = Math.atan2(q - p, 26) * 0.42 + Math.sin(t * 0.52) * 0.022 + this.list;
    this.e.set(this.pitch, 0, this.roll, 'XZY'); this.ship.makeRotationFromEuler(this.e); this.ship.setPosition(0, this.heave, 0);
    // (she turns about her middle at the waterline)
    const T = new THREE.Matrix4().makeTranslation(0, -SEA, 0), T2 = new THREE.Matrix4().makeTranslation(0, SEA, 0); this.ship.premultiply(T2).multiply(T);
    this.inv.copy(this.ship).invert(); (U.tilt.value as THREE.Matrix3).setFromMatrix4(this.ship);
    this.eye.copy(cam).applyMatrix4(this.ship); this.u.run.value = t * SPEED;
    this.water.matrix.copy(this.inv); this.water.matrixWorldNeedsUpdate = true;
  }
  /** the real upright, in the ship's axes */
  up(out: THREE.Vector3) { return out.set(0, 1, 0).transformDirection(this.inv); }
  /** a place in the world brought aboard */
  aboard(p: THREE.Vector3) { return p.applyMatrix4(this.inv); }
}
