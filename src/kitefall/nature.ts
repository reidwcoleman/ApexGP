import * as THREE from 'three';
import { SIZE, HALF, rng, type Rng } from './shared.ts';
import type { Island } from './island.ts';
import { N } from './island.ts';
import { ATMOS, SUN, U, dress } from './look.ts';
import { Geo } from './geo.ts';
import type { TreeDef } from './propkit.ts';

/** The land's surface, the sea, the sky, the grass and the leaves. */

const GROUND_GLSL = /* glsl */ `
uniform sampler2D uSplat; uniform sampler2D uTone; uniform sampler2D uNormal; uniform sampler2DArray uTexC; uniform sampler2DArray uTexN; uniform float uTile[20];
`;

const I = new THREE.Matrix4();
export class Terrain {
  readonly group = new THREE.Group();
  /** every chunk drawn at one fineness, together */
  private at: THREE.InstancedMesh[] = [];
  private n = [0, 0, 0, 0];
  private half = 40;
  private chunks: { x: number; z: number; ox: number; oz: number; lod: number; d: number; r: number; y: number }[] = [];
  constructor(h: Float32Array, lean: boolean) {
    const mat = dress(new THREE.MeshLambertMaterial(), {
      ground: true,
      key: 'terrain' + lean,
      vertHead: 'uniform sampler2D uHeight; uniform sampler2D uNormal; attribute float skirt;',
      vert: `
        vec2 cell = ( instanceMatrix * vec4( position, 1.0 ) ).xz + ${HALF}.0;
        transformed.y = texelFetch( uHeight, ivec2( clamp( cell + 0.01, vec2( 0.0 ), vec2( ${SIZE}.0 ) ) ), 0 ).r - skirt * 6.0;`,
      fragHead: GROUND_GLSL + ` float gSpec = 0.0;
        // (gradients taken once, outside the branches: each pixel only looks up what is really there)
        vec2 gx, gy;
        vec4 lay( float l, vec2 p, float k ) { float t = uTile[ int( l ) ]; return textureGrad( uTexC, vec3( p * t, l ), gx * k * t, gy * k * t ) * 2.0; }
        vec4 layg( float l, vec2 p, vec2 dx, vec2 dy ) { float t = uTile[ int( l ) ]; return textureGrad( uTexC, vec3( p * t, l ), dx * t, dy * t ) * 2.0; }
        vec3 bump( float l, vec2 p, vec2 dx, vec2 dy ) { float t = uTile[ int( l ) ]; vec3 q = textureGrad( uTexN, vec3( p * t, l ), dx * t, dy * t ).xyz; return vec3( q.xy * 2.0 - 1.0, q.z ); }`,
      frag: `
        {
          vec2 uvw = vW.xz / ${SIZE}.0 + 0.5, P = vW.xz; vec3 wx = dFdx( vW ), wy = dFdy( vW ); gx = wx.xz; gy = wy.xz;
          vec3 wn = normalize( texture2D( uNormal, uvw ).xyz * 2.0 - 1.0 );
          vec4 sp = texture2D( uSplat, uvw ); vec3 tone = texture2D( uTone, uvw ).rgb;
          float d = distance( vW, cameraPosition ); bool near = d < 60.0; float close = 1.0 - smoothstep( 38.0, 60.0, d );
          float g2 = lay( 0.0, P.yx * 0.23, 0.23 ).g, g1 = near ? mix( g2, lay( 0.0, P, 1.0 ).g, close ) : g2;
          float sl = 1.0 - wn.y, nz = textureLod( uTexC, vec3( P * 0.021, 1.0 ), 0.0 ).g, rk = smoothstep( 0.3, 0.44, sl + ( nz - 0.5 ) * 0.14 );
          vec3 col = tone * mix( 0.72, 1.06, clamp( ( g1 * 0.5 + g2 * 0.5 ) * 0.72, 0.0, 1.0 ) ), b = vec3( 0.0, 0.0, 1.0 ); float cob = 0.0, k;
          float wet = ( 1.0 - smoothstep( 0.25, 0.85, vW.y + 0.18 * sin( uTime * 0.7 + vW.x * 0.05 ) ) ) * step( vW.y, 1.4 );
          if ( rk < 0.995 ) {
            float top = max( smoothstep( 0.4, 0.5, sp.r ), max( sp.g, sp.a ) );
            if ( near && top < 0.5 ) b = bump( 0.0, P, gx, gy ) * 0.8;
            // the floor of the woods
            if ( sp.b > 0.1 ) { vec4 lf = lay( 5.0, P, 1.0 ); k = smoothstep( 0.25, 0.75, sp.b ); col = mix( col, tone * vec3( 0.62, 0.66, 0.5 ) * mix( 1.0, lf.g, 0.5 ), k * 0.7 ); if ( near ) b = mix( b, bump( 5.0, P, gx, gy ), k * 0.4 ); }
            // the road: sp.r is how near its middle we are (one there, nought six metres off), so its edge and its lines are ruled, not painted
            if ( sp.r > 0.3 ) { float w = max( fwidth( sp.r ), 0.004 ), m = ( 1.0 - sp.r ) * 6.4; k = smoothstep( 0.5 - w, 0.5 + w, sp.r );
              float verge = smoothstep( 0.44 - w, 0.44 + w, sp.r ); col = mix( col, tone * 0.55 + vec3( 0.16, 0.13, 0.085 ), verge * ( 1.0 - k ) );
              vec3 tar = vec3( 0.072, 0.082, 0.1 ) * lay( 3.0, P, 1.0 ).rgb; float e2 = max( w * 6.4, 0.03 );
              tar = mix( tar, vec3( 0.78, 0.8, 0.84 ), ( 1.0 - smoothstep( 0.07, 0.07 + e2, abs( m - 2.78 ) ) ) * ( 1.0 - smoothstep( 60.0, 130.0, d ) ) * 0.9 );
              col = mix( col, tar, k ); if ( near ) b = mix( b, bump( 3.0, P, gx, gy ) * vec3( 0.5, 0.5, 1.0 ), k ); }
            if ( sp.a > 0.1 ) { vec4 cb = mix( lay( 4.0, P * 0.8, 0.8 ), vec4( 1.0 ), smoothstep( 14.0, 70.0, d ) * 0.6 ); k = smoothstep( 0.48, 0.52, sp.a ); cob = k;
              col = mix( col, vec3( 0.47, 0.50, 0.55 ) * cb.rgb, k ); if ( near ) b = mix( b, bump( 4.0, P * 0.8, gx * 0.8, gy * 0.8 ) * vec3( 1.25, 1.25, 1.0 ), k ); }
            if ( sp.g > 0.1 ) { k = smoothstep( 0.3, 0.7, sp.g ); col = mix( col, vec3( 0.88, 0.70, 0.42 ) * lay( 2.0, P, 1.0 ).rgb, k ); if ( near ) b = mix( b, bump( 2.0, P, gx, gy ), k ); }
            col *= mix( 1.0, 0.52, wet );
          }
          // chalk, in beds, laid on from whichever side it faces
          if ( rk > 0.001 ) {
            vec3 w = pow( abs( wn ), vec3( 5.0 ) ); w /= w.x + w.y + w.z; w = max( w - 0.12, 0.0 ); w /= w.x + w.y + w.z;
            vec3 q = vW * 0.75, rc = vec3( 0.0 ), rb = vec3( 0.0 ); wx *= 0.75; wy *= 0.75;
            if ( w.x > 0.0 ) rc += layg( 18.0, q.zy, wx.zy, wy.zy ).rgb * w.x, rb += near ? bump( 18.0, q.zy, wx.zy, wy.zy ) * w.x : vec3( 0.0 );
            if ( w.z > 0.0 ) rc += layg( 18.0, q.xy, wx.xy, wy.xy ).rgb * w.z, rb += near ? bump( 18.0, q.xy, wx.xy, wy.xy ) * w.z : vec3( 0.0 );
            // (what lies on top is broken stone, not smooth rock)
            if ( w.y > 0.0 ) rc += mix( layg( 1.0, q.xz, wx.xz, wy.xz ).rgb, layg( 4.0, q.xz * 0.9, wx.xz * 0.9, wy.xz * 0.9 ).rgb * 1.08, near ? 0.75 * close : 0.0 ) * w.y, rb += near ? bump( 4.0, q.xz * 0.9, wx.xz * 0.9, wy.xz * 0.9 ) * w.y : vec3( 0.0 );
            float band = 0.5 + 0.5 * sin( vW.y * 1.35 + nz * 5.0 );
            vec3 chalk = mix( vec3( 0.80, 0.735, 0.62 ), vec3( 0.66, 0.55, 0.44 ), band * 0.5 ) * rc * mix( 1.0, nz * 2.0, 0.35 );
            if ( near ) {
              // finer grain from the same faces, the dark line between one bed and the next, and cracks running down
              vec3 q2 = vW * 2.9, fx2 = wx * 3.87, fy2 = wy * 3.87; float fine = 0.0, side = w.x + w.z;
              if ( w.x > 0.0 ) fine += layg( 18.0, q2.zy, fx2.zy, fy2.zy ).g * w.x;
              if ( w.z > 0.0 ) fine += layg( 18.0, q2.xy, fx2.xy, fy2.xy ).g * w.z;
              if ( w.y > 0.0 ) fine += layg( 1.0, q2.xz, fx2.xz, fy2.xz ).g * w.y;
              float bed = fract( vW.y * 0.62 + nz * 1.6 + fine * 0.07 ), seam = smoothstep( 0.0, 0.05, bed ) * ( 1.0 - smoothstep( 0.93, 1.0, bed ) );
              float crack = smoothstep( 0.42, 0.5, abs( fract( ( vW.x + vW.z ) * 0.19 + fine * 0.35 + floor( vW.y * 0.62 + nz * 1.6 ) * 0.37 ) - 0.5 ) * 2.0 * 0.52 + 0.26 );
              chalk *= mix( 1.0, ( 0.8 + 0.4 * fine * 0.5 ) * mix( 1.0, mix( 0.8, 1.0, seam ) * mix( 0.9, 1.0, crack ), side ), close );
            }
            // (under burnt ground the rock is black)
            chalk *= mix( vec3( 0.13, 0.11, 0.13 ), vec3( 1.0 ), smoothstep( 0.115, 0.17, max( tone.r, max( tone.g, tone.b ) ) ) );
            chalk = mix( chalk, chalk * vec3( 0.5, 0.56, 0.42 ), smoothstep( 2.6, 0.2, vW.y ) );
            col = mix( col, chalk, rk ); b = mix( b, rb * 1.4, rk );
          }
          // snow lies on whatever the map paints white, deepest where it's level
          { float sn = smoothstep( 0.66, 0.8, min( tone.r, min( tone.g, tone.b ) ) ) * ( 1.0 - smoothstep( 0.34, 0.5, sl + ( nz - 0.5 ) * 0.2 ) ) * ( 1.0 - cob );
            if ( sn > 0.0 ) { float sk = smoothstep( 0.49, 0.51, sp.r ); col = mix( col, vec3( 0.80, 0.87, 0.97 ) * ( 0.9 + 0.1 * nz * 2.0 ) * ( 0.95 + 0.05 * g2 ) * 1.0, sn * ( 1.0 - sk * 0.86 ) ); b *= 1.0 - sn * 0.85; } }
          diffuseColor.rgb = col;
          vec3 t1 = normalize( vec3( wn.y, - wn.x, 0.0 ) ), t2 = cross( t1, wn );
          float fade = close;
          vec3 wn2 = normalize( wn + ( t1 * b.x - t2 * b.y ) * 0.9 * fade );
          normal = normalize( ( viewMatrix * vec4( wn2, 0.0 ) ).xyz );
          // the only shine the ground has: wet sand, and worn cobbles toward the sun
          { vec3 hv = normalize( normalize( cameraPosition - vW ) + uSun ); float s1 = pow( max( dot( wn2, hv ), 0.0 ), 34.0 ); gSpec = s1 * ( wet * 0.55 + cob * 0.1 ); }
        }`,
    });
    this.half = lean ? 76 : 40;
    const C = lean ? 128 : 64, geos = (lean ? [64, 32, 16] : [64, 32, 16, 8]).map((s) => grid(C, s));
    for (let z = 0; z < SIZE; z += C)
      for (let x = 0; x < SIZE; x += C) {
        let lo = 1e9, hi = -1e9;
        for (let b = 0; b <= C; b += 4) for (let a = 0; a <= C; a += 4) { const v = h[(z + b) * N + x + a]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
        if (hi < -8.4) continue;
        const r = Math.hypot(C * 0.71, (hi - lo) / 2 + 3);
        this.chunks.push({ x: x + C / 2 - HALF, z: z + C / 2 - HALF, ox: x - HALF, oz: z - HALF, lod: -1, d: 0, r, y: (lo + hi) / 2 });
      }
    this.at = geos.map((g) => {
      const o = new THREE.InstancedMesh(g, mat, this.chunks.length);
      o.receiveShadow = true;
      o.frustumCulled = false;
      o.renderOrder = 2; // after what stands on it
      for (let i = 0; i < this.chunks.length; i++) o.setMatrixAt(i, I);
      o.count = 0;
      o.matrixAutoUpdate = false;
      this.group.add(o);
      return o;
    });
  }
  /** `slack`: how far past the edges of the view to keep drawing, for each metre off, when it isn't asked again every picture */
  update(cam: THREE.Vector3, planes: THREE.Plane[], scale: number, slack = 0) {
    let changed = false;
    for (const c of this.chunks) {
      const d = (c.d = Math.hypot(c.x - cam.x, c.z - cam.z, Math.max(0, cam.y - c.y) * 0.7) - this.half);
      let out = false;
      const edge = -c.r - Math.max(0, d + this.half) * slack;
      for (const p of planes) if (p.normal.x * c.x + p.normal.y * c.y + p.normal.z * c.z + p.constant < edge) { out = true; break; }
      const n = this.at.length, want = out ? -1 : Math.min(n - 1, d < 50 * scale ? 0 : d < 130 * scale ? 1 : d < 300 * scale ? 2 : 3);
      if (want !== c.lod) (c.lod = want), (changed = true);
    }
    if (!changed) return;
    // (the nearest first, so what a hill hides isn't painted)
    this.chunks.sort((a, b) => a.d - b.d);
    const n = this.n.fill(0);
    for (const c of this.chunks) {
      if (c.lod < 0) continue;
      const e = this.at[c.lod].instanceMatrix.array as Float32Array, k = n[c.lod]++ * 16;
      (e[k + 12] = c.ox), (e[k + 14] = c.oz);
    }
    this.at.forEach((o, l) => {
      o.count = n[l];
      o.visible = n[l] > 0;
      o.instanceMatrix.clearUpdateRanges();
      o.instanceMatrix.addUpdateRange(0, n[l] * 16);
      o.instanceMatrix.needsUpdate = true;
    });
  }
}
function grid(C: number, s: number): THREE.BufferGeometry {
  const pos: number[] = [], sk: number[] = [], idx: number[] = [], n = s + 3, st = C / s;
  for (let b = 0; b < n; b++)
    for (let a = 0; a < n; a++) {
      const e = a === 0 || b === 0 || a === n - 1 || b === n - 1;
      pos.push(Math.min(C, Math.max(0, (a - 1) * st)), 0, Math.min(C, Math.max(0, (b - 1) * st)));
      sk.push(e ? 1 : 0);
    }
  for (let b = 0; b < n - 1; b++)
    for (let a = 0; a < n - 1; a++) {
      const i = b * n + a;
      idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('skirt', new THREE.Float32BufferAttribute(sk, 1));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------------------------- the sky
export const SKY_GLSL = /* glsl */ `
uniform vec3 kH, kM, kZ, kG, kL, kD; uniform float kCover, kNight;
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fb( vec2 p ) { float v = 0.0, a = 0.5; for ( int i = 0; i < 5; i ++ ) { v += a * vn( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p; a *= 0.5; } return v; }
float h31( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float vn3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec2 e = vec2( 0, 1 );
  return mix( mix( mix( h31( i ), h31( i + e.yxx ), f.x ), mix( h31( i + e.xyx ), h31( i + e.yyx ), f.x ), f.y ), mix( mix( h31( i + e.xxy ), h31( i + e.yxy ), f.x ), mix( h31( i + e.xyy ), h31( i + e.yyy ), f.x ), f.y ), f.z ); }
float fb3( vec3 p ) { float v = 0.0, a = 0.5; for ( int i = 0; i < 6; i ++ ) { v += a * vn3( p ); p = p * 2.07 + 3.1; a *= 0.5; } return v; }
vec3 skyBase( vec3 v, vec3 sun ) {
  float y = max( v.y, 0.0 );
  vec3 c = mix( kH, kM, 1.0 - exp( - y * 3.6 ) );
  c = mix( c, kZ, smoothstep( 0.35, 1.0, y ) );
  float s = max( dot( v, sun ), 0.0 );
  c += kG * vec3( 1.08, 0.82, 0.52 ) * pow( s, 6.0 ) * 0.24 * ( 1.0 - y * 0.6 );
  c = mix( c, kG, exp( - y * 11.0 ) * 0.5 * ( 0.25 + 0.75 * pow( s * 0.5 + 0.5, 2.0 ) ) );
  return c;
}
// heaped clouds standing on the horizon, painted in flat-ish tones
vec4 heap( vec3 v, vec3 sun, float t ) {
  float a = atan( v.z, v.x ), y = v.y, sl = length( v.xz );
  vec4 o = vec4( 0.0 );
  for ( int i = 0; i < 2; i ++ ) {
    float fi = float( i ), sc = 2.4 + fi * 1.9, ky = 5.2 + fi * 2.2;
    vec2 ring = v.xz / max( sl, 1e-3 ) * sc;
    vec3 p = vec3( ring.x, y * ky, ring.y ) + fi * 13.7;
    float base = smoothstep( 0.36 - kCover, 0.78 - kCover, vn3( vec3( ring * 0.75, 3.0 + fi * 9.0 ) ) );
    float top = base * ( 0.46 - fi * 0.13 );
    float puff = fb3( p * 1.9 );
    float den = smoothstep( 0.0, 0.055, top - y + ( puff - 0.5 ) * 0.34 ) * smoothstep( 0.0, 0.05, y + ( puff - 0.5 ) * 0.06 );
    vec3 q = p * 1.9 + normalize( vec3( sun.x, sun.y * 1.3, sun.z ) ) * 0.32;
    float sh = smoothstep( -0.09, 0.12, puff - fb3( q ) + ( y / max( top, 0.05 ) - 0.5 ) * 0.1 );
    float s = pow( max( dot( v, sun ), 0.0 ), 3.0 );
    vec3 c = mix( kD, kL, sh ); c = mix( c, kL * vec3( 1.13, 0.92, 0.7 ), s * 0.5 );
    c = mix( mix( kH, kD, 0.4 ), c, smoothstep( 0.0, 0.16, y ) * 0.8 + 0.2 );
    if ( i == 0 ) o = vec4( c, den * 0.97 ); else o = vec4( mix( c, o.rgb, o.a ), max( o.a, den * 0.9 ) );
  }
  return o;
}
vec3 sky( vec3 v, vec3 sun, float t ) {
  vec3 c = skyBase( v, sun );
  if ( v.y > 0.02 ) {
    vec2 p = v.xz / ( v.y + 0.12 );
    float w = fb( p * 0.9 + t * 0.006 ), w2 = fb( p * vec2( 2.6, 1.1 ) + 4.0 + t * 0.004 );
    float ci = smoothstep( 0.6 - kCover * 1.6, 0.95 - kCover, w * 0.75 + w2 * 0.4 ) * smoothstep( 0.1, 0.45, v.y );
    c = mix( c, kL * 0.62, ci * ( 0.3 + kCover * 2.0 ) );
    if ( kNight > 0.0 ) { vec2 sp = vec2( atan( v.z, v.x ) * 90.0, v.y * 120.0 ); float st = h21( floor( sp ) ); vec2 f = fract( sp ) - 0.5; c += vec3( 0.8, 0.9, 1.2 ) * step( 0.985, st ) * smoothstep( 0.32, 0.0, length( f ) ) * ( 0.5 + st ) * kNight * ( 1.0 - ci ) * smoothstep( 0.02, 0.3, v.y ); }
  }
  vec4 h = heap( v, sun, t ); c = mix( c, h.rgb, h.a * smoothstep( -0.02, 0.02, v.y ) );
  return c;
}
`;
export class Sky {
  readonly mesh: THREE.Mesh;
  env!: THREE.Texture;
  private shot: () => void;
  constructor(r: THREE.WebGLRenderer, size: number) {
    // painted once into a cube: the clouds drift by turning it
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { ...U },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec3 v; uniform vec3 uSun; ${SKY_GLSL} void main(){ gl_FragColor = vec4( sky( normalize( v ), uSun, 0.0 ), 1.0 ); }`,
    });
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), m));
    const cc = new THREE.CubeCamera(0.1, 50, rt);
    let was: THREE.WebGLRenderTarget | null = null;
    this.shot = () => {
      cc.update(r, s);
      const pm = new THREE.PMREMGenerator(r), e = pm.fromCubemap(rt.texture);
      was?.dispose();
      was = e;
      this.env = e.texture;
      pm.dispose();
    };
    this.shot();
    this.cube.value = rt.texture;
    const dome = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      uniforms: { ...U, uCube: this.cube, uStorm: this.storm },
      vertexShader: 'varying vec3 v; void main(){ v = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; gl_Position.z *= 0.99999; }',
      fragmentShader: `varying vec3 v; uniform samplerCube uCube; uniform float uStorm; uniform vec3 kS; ${ATMOS}
        void main(){
          vec3 d = normalize( v ); float a = uTime * 0.0012; vec3 q = vec3( cos( a ) * d.x - sin( a ) * d.z, d.y, sin( a ) * d.x + cos( a ) * d.z ); q.x *= -1.0;
          vec3 c = textureCube( uCube, q ).rgb;
          float s = max( dot( d, uSun ), 0.0 );
          c += kS * ( smoothstep( 0.9988, 0.99975, s ) * 9.0 + pow( s, 1100.0 ) * 2.4 + pow( s, 160.0 ) * 0.7 + pow( s, 30.0 ) * 0.24 );
          c = mix( c, uFogCol, smoothstep( 0.03, -0.06, d.y ) );
          float l = dot( c, vec3( 0.3, 0.55, 0.15 ) );
          c = mix( c, uStormCol * ( 0.3 + l * 0.75 ), uStorm );
          gl_FragColor = vec4( c, 1.0 );
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), dome);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  /** the same sky, at another hour */
  repaint() {
    this.shot();
  }
  readonly cube = { value: null as THREE.Texture | null };
  readonly storm = { value: 0 };
}

// ---------------------------------------------------------------------------------- the sea
export function makeSea(sky: Sky): THREE.Mesh {
  const g = new THREE.RingGeometry(0.1, 3000, 64, 40);
  // rings closer together near the middle
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i)), k = (r / 3000) ** 1.8 * 3000 / (r || 1);
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uCube: sky.cube },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp sampler2DArray; varying vec3 vW; uniform sampler2D uHeight; uniform samplerCube uCube; uniform sampler2DArray uTexC; uniform sampler2D uShade; uniform vec3 kS; ${ATMOS} ${SKY_GLSL}
      float ht( vec2 p ) { vec2 u = clamp( p + ${HALF}.0, vec2( 0.0 ), vec2( ${SIZE - 1}.0 ) ); ivec2 i = ivec2( u ); vec2 f = fract( u );
        return mix( mix( texelFetch( uHeight, i, 0 ).r, texelFetch( uHeight, i + ivec2( 1, 0 ), 0 ).r, f.x ), mix( texelFetch( uHeight, i + ivec2( 0, 1 ), 0 ).r, texelFetch( uHeight, i + ivec2( 1, 1 ), 0 ).r, f.x ), f.y ); }
      float far2 = 0.0;
      float waves( vec2 p, float t ) { float w = vn( p * 0.16 + t * 0.12 ) + vn( p * 0.41 - t * vec2( 0.2, 0.13 ) ) * 0.45; if ( far2 < 90.0 ) w += vn( p * 1.1 + t * vec2( 0.3, -0.35 ) ) * 0.2 + ( far2 < 40.0 ? vn( p * 2.7 - t * 0.6 ) * 0.08 : 0.04 ); else w += 0.14; return w; }
      void main(){
        float out2 = max( abs( vW.x ), abs( vW.z ) );
        float dep = out2 > ${HALF - 2}.0 ? 9.0 : max( 0.0, vW.y - ht( vW.xz ) );
        if ( dep <= 0.0 ) discard;
        vec3 v = normalize( cameraPosition - vW ); float d = distance( cameraPosition, vW );
        far2 = d; float t = uTime, e = 0.12 + d * 0.004, amp = 0.34 / ( 1.0 + d * 0.012 );
        float w0 = waves( vW.xz, t ); vec3 n = normalize( vec3( ( w0 - waves( vW.xz + vec2( e, 0.0 ), t ) ) / e * amp, 1.0, ( w0 - waves( vW.xz + vec2( 0.0, e ), t ) ) / e * amp ) );
        float dd = 1.0 - exp( - dep * 0.42 );
        float inland = 1.0 - smoothstep( 600.0, 720.0, length( vW.xz ) );
        vec3 c = mix( vec3( 0.25, 0.62, 0.56 ), vec3( 0.045, 0.29, 0.38 ), dd ); c = mix( c, vec3( 0.018, 0.125, 0.25 ), smoothstep( 4.0, 9.0, dep ) );
        // fresh water is browner in the shallows and bottle green over the bed
        c = mix( c, mix( vec3( 0.23, 0.36, 0.22 ), vec3( 0.03, 0.165, 0.17 ), 1.0 - exp( - dep * 1.5 ) ), inland );
        c *= ( 0.78 + 0.3 * w0 ) * mix( vec3( 1.0 ), clamp( ( kH + kM ) * 1.15, 0.0, 1.15 ), 0.8 );
        float sun = smoothstep( -0.4, 0.9, 1.0 - ( texture2D( uShade, vW.xz / ${SIZE}.0 + 0.5 ).g - vW.y ) ); c *= mix( 0.55, 1.0, out2 > ${HALF - 2}.0 ? 1.0 : sun );
        float fr = 0.02 + 0.98 * pow( 1.0 - max( dot( n, v ), 0.0 ), 5.0 );
        vec3 r = reflect( - v, n ); r.y = abs( r.y ); vec3 q = r; q.x *= -1.0;
        c = mix( c, textureLod( uCube, q, 2.0 ).rgb, min( 1.0, fr * 0.85 + inland * 0.1 ) );
        vec3 h = normalize( v + uSun ); float sp = pow( max( dot( n, h ), 0.0 ), 380.0 ); c += kS * sp * 5.0 * sun;
        // foam: a swash line breathing in and out, and lacy edges behind it
        float lace = vn( vW.xz * 1.9 + w0 ) * 0.6 + vn( vW.zx * 4.3 - t * 0.2 ) * 0.4; float lace2 = vn( vW.zx * 0.8 - t * 0.05 ) * 0.55 + vn( vW.xz * 2.3 + t * 0.09 ) * 0.45;
        float ph = dep * 1.35 - t * 0.55 + vn( vW.xz * 0.12 ) * 5.0; float line = smoothstep( 0.72, 1.0, sin( ph ) ) * smoothstep( 3.4, 0.4, dep );
        float foam = max( smoothstep( 0.42, 0.06, dep + ( lace2 - 0.5 ) * 0.4 ), line * smoothstep( 0.42, 0.62, lace * 0.6 + lace2 * 0.4 ) );
        float cap = smoothstep( 1.22, 1.45, w0 + lace2 * 0.2 ) * smoothstep( 3.0, 8.0, dep ) * ( 1.0 - smoothstep( 40.0, 170.0, d ) );
        foam = clamp( foam + cap * 0.7 * smoothstep( 0.45, 0.8, lace ), 0.0, 1.0 );
        c = mix( c, clamp( kL * 0.66, 0.1, 1.0 ) * mix( 0.7, 1.0, sun ), foam * 0.9 );
        float al = clamp( max( smoothstep( 0.0, 1.5, dep ) * 0.55 + 0.42 + fr * 0.4, foam ), 0.0, 1.0 ) * smoothstep( 0.0, 0.05, dep );
        c = kfAir( c, vW );
        gl_FragColor = vec4( c, al );
      }`,
    transparent: true,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 4;
  return o;
}

/** the island's brooks: a ribbon down each bed, its water running the way the ground falls */
export function makeStreams(isl: Island, sky: Sky): THREE.Mesh | null {
  const pos: number[] = [], uv: number[] = [], sl: number[] = [], idx: number[] = [];
  for (const S of isl.streams) {
    if (S.sea) continue;
    const P = S.pts, base = pos.length / 3;
    let run = 0;
    for (let n = 0; n < P.length; n++) {
      const a = P[Math.max(0, n - 1)], b = P[Math.min(P.length - 1, n + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l, w = P[n].w + 0.38;
      if (n) run += Math.hypot(P[n].x - P[n - 1].x, P[n].z - P[n - 1].z);
      // (a hair under the level at the very ends, so it comes out of the ground and goes into the sea)
      const y = P[n].y - (n === 0 ? 0.3 : 0), fall = Math.max(0, (a.y - b.y) / l);
      pos.push(P[n].x - nx * w, y, P[n].z - nz * w, P[n].x + nx * w, y, P[n].z + nz * w);
      uv.push(-1, run, 1, run);
      sl.push(fall, fall);
      if (n) { const q = base + n * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); }
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aU', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(sl, 1));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uCube: sky.cube },
    vertexShader: `attribute vec2 aU; attribute float aS; varying vec3 vW; varying vec2 vU; varying float vS; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vU = aU; vS = aS; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp sampler2DArray; varying vec3 vW; varying vec2 vU; varying float vS; uniform sampler2D uHeight; uniform samplerCube uCube; uniform sampler2DArray uTexC; uniform sampler2D uShade; uniform vec3 kS; ${ATMOS} ${SKY_GLSL}
      float ht( vec2 p ) { vec2 u = clamp( p + ${HALF}.0, vec2( 0.0 ), vec2( ${SIZE - 1}.0 ) ); ivec2 i = ivec2( u ); vec2 f = fract( u );
        return mix( mix( texelFetch( uHeight, i, 0 ).r, texelFetch( uHeight, i + ivec2( 1, 0 ), 0 ).r, f.x ), mix( texelFetch( uHeight, i + ivec2( 0, 1 ), 0 ).r, texelFetch( uHeight, i + ivec2( 1, 1 ), 0 ).r, f.x ), f.y ); }
      float run( vec2 q ) { return vn( q ) + vn( q * 2.3 + 1.7 ) * 0.5; }
      void main(){
        float dep = max( 0.0, vW.y - ht( vW.xz ) );
        if ( dep <= 0.0 ) discard;
        float d = distance( cameraPosition, vW ), sp = 0.9 + vS * 6.0;
        // the water's own grain slides down the bed, quicker where it's steep
        vec2 q = vec2( vU.x * 1.6, vU.y * 0.5 - uTime * sp * 0.55 ); float w0 = run( q ), e = 0.2;
        vec3 n = normalize( vec3( ( w0 - run( q + vec2( e, 0.0 ) ) ) / e * 0.22, 1.0, ( w0 - run( q + vec2( 0.0, e ) ) ) / e * 0.22 ) );
        vec3 v = normalize( cameraPosition - vW );
        vec3 c = mix( vec3( 0.27, 0.42, 0.27 ), vec3( 0.035, 0.2, 0.2 ), 1.0 - exp( - dep * 2.6 ) );
        c *= ( 0.8 + 0.22 * w0 ) * mix( vec3( 1.0 ), clamp( ( kH + kM ) * 1.15, 0.0, 1.15 ), 0.8 );
        float sun = smoothstep( -0.4, 0.9, 1.0 - ( texture2D( uShade, vW.xz / ${SIZE}.0 + 0.5 ).g - vW.y ) ); c *= mix( 0.55, 1.0, sun );
        float fr = 0.02 + 0.98 * pow( 1.0 - max( dot( n, v ), 0.0 ), 5.0 );
        vec3 r = reflect( - v, n ); r.y = abs( r.y ); r.x *= -1.0;
        c = mix( c, textureLod( uCube, r, 2.0 ).rgb, fr * 0.7 );
        vec3 h = normalize( v + uSun ); c += kS * pow( max( dot( n, h ), 0.0 ), 260.0 ) * 4.0 * sun;
        // white where it falls, and a lace along the stones at the edge
        float lace = vn( vec2( vU.x * 4.0, vU.y * 1.5 - uTime * sp * 1.5 ) ), lace2 = vn( vec2( vU.x * 9.0 + 3.0, vU.y * 4.0 - uTime * sp * 2.6 ) );
        float fall = smoothstep( 0.1, 0.42, vS ) * ( 0.4 + 0.6 * smoothstep( 0.3, 0.75, lace ) );
        float edge = smoothstep( 0.2, 0.03, dep ) * smoothstep( 0.35, 0.7, lace2 ) * 0.75 + smoothstep( 0.82, 1.0, abs( vU.x ) ) * smoothstep( 0.5, 0.8, lace ) * 0.3;
        float foam = clamp( max( fall, edge ), 0.0, 1.0 ) * ( 1.0 - smoothstep( 90.0, 220.0, d ) * 0.6 );
        c = mix( c, clamp( kL * 0.66, 0.1, 1.0 ) * mix( 0.7, 1.0, sun ), foam * 0.92 );
        float al = clamp( max( 0.5 + dep * 0.7 + fr * 0.4, foam ), 0.0, 0.94 ) * smoothstep( 0.0, 0.05, dep );
        c = kfAir( c, vW );
        gl_FragColor = vec4( c, al );
      }`,
    transparent: true,
    depthWrite: false,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 4;
  return o;
}

/** the yellow dashes down the middle of every road, one mesh for the island */
export function makeDashes(isl: Island): THREE.Mesh {
  const pos: number[] = [], idx: number[] = [];
  for (const R of isl.roads) {
    let run = 0;
    for (let n = 0; n < R.length - 1; n++) {
      const a = R[n], b = R[n + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
      // (two metres and a half of paint, four of none; each dash in three short lengths so it lies to the ground)
      for (let t = (6.5 - (run % 6.5)) % 6.5; t < l; t += 6.5) {
        const o = pos.length / 3;
        for (let q = 0; q <= 3; q++) { const e = t + (q / 3) * 2.5, x = a.x + ux * e, z = a.z + uz * e, y = isl.heightAt(x, z) + 0.035; for (const s of [-0.08, 0.08]) pos.push(x - uz * s, isl.splatAt(x, z, 0) > 0.85 ? y : -50, z + ux * s); if (q) idx.push(o + q * 2 - 2, o + q * 2 - 1, o + q * 2, o + q * 2, o + q * 2 - 1, o + q * 2 + 1); }
      }
      run += l;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  const m = dress(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {
    ground: true, key: 'dash',
    // (too fine to draw a long way off: they shrink to nothing instead of crawling)
    vert: 'transformed.y -= smoothstep( 110.0, 150.0, distance( position, cameraPosition ) ) * 4.0;',
    fragHead: '', frag: 'diffuseColor.rgb = vec3( 0.95, 0.66, 0.08 );',
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false; o.receiveShadow = true; o.renderOrder = 3; o.matrixAutoUpdate = false;
  return o;
}

// ---------------------------------------------------------------------------------- grass
/** blades on a lattice that travels with the camera: heights, colours and wind all read in the shader */
export class Grass {
  readonly meshes: THREE.Mesh[] = [];
  private cam = { value: new THREE.Vector2() };
  constructor(density: number, reach: number) {
    const rings: [number, number, number, number][] = [[reach * 0.42, density, 7, 0], [reach, density * 0.34, 3, reach * 0.36]];
    rings.forEach(([R, den, blades, from], ri) => {
      const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], bl: number[] = [], idx: number[] = [], r = rng(5 + ri);
      for (let b = 0; b < blades; b++) {
        const a = r() * 6.283, rad = Math.sqrt(r()) * 0.34, x = Math.cos(a) * rad, z = Math.sin(a) * rad, f = r() * 6.283, w = (0.018 + r() * 0.015) * (ri ? 2.1 : 1), h = 0.65 + r() * 0.6, lean = 0.12 + r() * 0.3;
        const seg = ri ? 1 : 2, o = pos.length / 3;
        for (let s = 0; s <= seg; s++) {
          const u = s / (seg + 0.0), ww = w * (1 - u * 0.75), cx = x + Math.cos(f) * lean * u * u * h, cz = z + Math.sin(f) * lean * u * u * h;
          for (const e of [-1, 1]) pos.push(cx - Math.sin(f) * ww * e, u * h * 0.85, cz + Math.cos(f) * ww * e), bl.push(u * 0.85, r());
          if (s) idx.push(o + s * 2 - 2, o + s * 2 - 1, o + s * 2, o + s * 2, o + s * 2 - 1, o + s * 2 + 1);
        }
        pos.push(x + Math.cos(f) * lean * 1.25 * h, h, z + Math.sin(f) * lean * 1.25 * h);
        bl.push(1, r());
        const q = o + seg * 2;
        idx.push(q, q + 1, q + 2);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('aB', new THREE.Float32BufferAttribute(bl, 2));
      g.setIndex(idx);
      const side = Math.ceil(Math.sqrt(den) * R * 2), cell = (R * 2) / side, off = new Float32Array(side * side * 4);
      for (let i = 0; i < side * side; i++) {
        off[i * 4] = ((i % side) + r() * 0.95) * cell;
        off[i * 4 + 1] = (Math.floor(i / side) + r() * 0.95) * cell;
        off[i * 4 + 2] = r();
        off[i * 4 + 3] = r();
      }
      g.setAttribute('aO', new THREE.InstancedBufferAttribute(off, 4));
      g.instanceCount = side * side;
      const m = dress(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), {
        ground: true, key: 'grass' + ri,
        uniforms: { uGC: this.cam, uGR: { value: new THREE.Vector2(R, from) } },
        vertHead: `uniform sampler2D uHeight; uniform sampler2D uTone; uniform sampler2D uSplat; uniform vec2 uGC; uniform vec2 uGR; uniform vec3 uBody; uniform float uClear; attribute vec4 aO; attribute vec2 aB; varying vec3 vG; varying float vT;
          float ht( vec2 p ) { vec2 u = clamp( p + ${HALF}.0, vec2( 0.0 ), vec2( ${SIZE - 1}.0 ) ); ivec2 i = ivec2( u ); vec2 f = fract( u ); float a = texelFetch( uHeight, i, 0 ).r, b = texelFetch( uHeight, i + ivec2( 1, 0 ), 0 ).r, c = texelFetch( uHeight, i + ivec2( 0, 1 ), 0 ).r, d = texelFetch( uHeight, i + ivec2( 1, 1 ), 0 ).r;
            return f.x + f.y < 1.0 ? a + ( b - a ) * f.x + ( c - a ) * f.y : d + ( c - d ) * ( 1.0 - f.x ) + ( b - d ) * ( 1.0 - f.y ); }`,
        vert: `
          float W = uGR.x * 2.0; vec2 lo = uGC - uGR.x; vec2 at = lo + mod( aO.xy - lo, vec2( W ) );
          vec2 uvg = at / ${SIZE}.0 + 0.5; vec4 tn = texture2D( uTone, uvg ); float dist = distance( at, uGC );
          float keep = step( aO.z, tn.a * 1.15 ) * step( 0.06, tn.a ) * smoothstep( uGR.x, uGR.x * 0.8, dist + aO.w * 3.0 ) * ( uGR.y > 0.0 ? smoothstep( uGR.y - 2.0, uGR.y + 2.0, dist ) : 1.0 );
          if ( uClear > 0.0 ) keep *= smoothstep( uClear * 0.5, uClear, dist );
          float patchy = texture2D( uTone, uvg * 7.0 ).g;
          float hgt = ( 0.15 + aO.w * 0.13 + patchy * 0.12 ) * ( 0.5 + tn.a * 0.55 ) * keep;
          float ca = cos( aO.w * 6.283 ), sa = sin( aO.w * 6.283 );
          transformed.xz = mat2( ca, sa, - sa, ca ) * transformed.xz; transformed.xz *= ( 0.75 + aO.z * 0.6 ) * keep; transformed.y *= hgt * 1.55;
          float gust = sin( dot( at, uWind ) * 0.16 - uTime * 1.7 ) * 0.5 + sin( dot( at, uWind.yx ) * 0.37 - uTime * 2.9 ) * 0.25;
          float flut = sin( uTime * 5.0 + aO.w * 40.0 ) * 0.05;
          float bend = aB.x * aB.x * hgt;
          transformed.xz += uWind * ( 0.35 + gust * 0.8 + flut ) * bend;
          vec3 bd = vec3( at.x, 0.0, at.y ) - uBody; float pr = smoothstep( 1.0, 0.2, length( bd.xz ) ) * step( abs( ht( at ) - uBody.y ), 1.0 );
          transformed.xz += normalize( bd.xz + 0.001 ) * pr * bend * 1.6; transformed.y *= 1.0 - pr * 0.55 * aB.x;
          transformed.x += at.x; transformed.z += at.y; transformed.y += ht( at ) - 0.03;
          vT = aB.x; vec3 tip = mix( vec3( 1.28, 1.22, 0.9 ), vec3( 1.5, 1.2, 0.75 ), aO.z );
          vG = tn.rgb * mix( vec3( 0.86, 0.9, 0.82 ), tip * ( 0.86 + gust * 0.12 ), aB.x ) * ( 0.94 + aB.y * 0.12 );
          // little flowers, in drifts
          float fl = step( 0.985, aO.z ) * smoothstep( 0.5, 0.62, patchy ) * step( 0.95, aB.x );
          vG = mix( vG, aO.w < 0.35 ? vec3( 1.0, 0.92, 0.75 ) : aO.w < 0.7 ? vec3( 0.95, 0.5, 0.2 ) : vec3( 0.72, 0.4, 0.8 ), fl );`,
        fragHead: 'varying vec3 vG; varying float vT; uniform sampler2D uNormal;',
        frag: `diffuseColor.rgb = vG; vec3 gn = normalize( texture2D( uNormal, vW.xz / ${SIZE}.0 + 0.5 ).xyz * 2.0 - 1.0 ); normal = normalize( ( viewMatrix * vec4( gn, 0.0 ) ).xyz );
          totalEmissiveRadiance += vG * vT * vec3( 0.9, 0.85, 0.35 ) * pow( max( dot( normalize( vW - cameraPosition ), uSun ), 0.0 ), 3.0 ) * 0.7;`,
      });
      const o = new THREE.Mesh(g, m);
      o.frustumCulled = false;
      o.receiveShadow = true;
      o.renderOrder = 3;
      this.meshes.push(o);
    });
  }
  update(x: number, z: number) {
    this.cam.value.set(x, z);
  }
}

// ---------------------------------------------------------------------------------- leaves
/** a painted spray of leaves (or pine needles, or a palm frond): three cells of one sheet */
function leafSheet(): THREE.Texture {
  const S = 512, c = document.createElement('canvas');
  c.width = S * 3;
  c.height = S;
  const g = c.getContext('2d')!, r = rng(77);
  const leaf = (x: number, y: number, a: number, l: number, w: number, v: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const q = (k: number) => `rgb(${Math.min(255, v * k * 1.02)},${Math.min(255, v * k)},${Math.min(255, v * k * 0.93)})`;
    g.fillStyle = q(1);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.45, -w, l, 0);
    g.quadraticCurveTo(l * 0.45, w, 0, 0);
    g.fill();
    g.fillStyle = q(0.82);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.45, w, l, 0);
    g.lineTo(0, 0);
    g.fill();
    g.restore();
  };
  // broadleaf: leaves pointing out from the middle, darker ones first
  for (let n = 0; n < 190; n++) {
    const u = n / 190, a = r() * 6.283, q = Math.sqrt(r()) * S * 0.37 * (1 - u * 0.12);
    leaf(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q, a + (r() - 0.5) * 1.6, 44 + r() * 26, 15 + r() * 7, 118 + u * 88 + r() * 34);
  }
  // pine: drooping needles either side of a stem
  for (let n = 0; n < 520; n++) {
    const u = r(), x = S + S / 2 + (r() - 0.5) * S * 0.12, y = S * 0.05 + u * S * 0.82, side = r() < 0.5 ? -1 : 1, l = (60 + (1 - Math.abs(u - 0.42) * 1.3) * 190) * (0.5 + r() * 0.5);
    leaf(x, y, Math.PI / 2 - side * (0.75 + r() * 0.45), l, 6 + r() * 4, 110 + (n / 520) * 90 + r() * 35);
  }
  // palm: a long rib with blades
  for (let n = 0; n < 130; n++) {
    const u = n / 130, y = S * (0.97 - u * 0.93), l = S * 0.44 * Math.sin(Math.min(1, u * 1.4 + 0.12) * Math.PI * 0.5) * (1.05 - u * 0.75);
    for (const s of [-1, 1]) leaf(S * 2.5, y, s > 0 ? -0.6 : Math.PI + 0.6, l, 8, 140 + r() * 80);
  }
  g.strokeStyle = 'rgb(190,180,130)';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(S * 2.5, S);
  g.lineTo(S * 2.5, S * 0.05);
  g.stroke();
  // spread the colour under the cut-out edge so mipmaps don't pull in black
  const im = g.getImageData(0, 0, S * 3, S), d = im.data;
  let sr = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) (sr += d[i]), n++;
  const m = sr / n;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 130) (d[i] = m), (d[i + 1] = m), (d[i + 2] = m * 0.93);
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S * 3, S, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
let leafMat: THREE.MeshLambertMaterial | null = null;
export function leafMaterial(): THREE.MeshLambertMaterial {
  if (leafMat) return leafMat;
  leafMat = dress(new THREE.MeshLambertMaterial({ map: leafSheet(), alphaTest: 0.42, side: THREE.DoubleSide }), {
    leaf: true, key: 'leaf',
    vertHead: 'attribute vec4 iTint; attribute vec4 aLeaf; varying vec3 vTi; varying vec4 vLf; varying vec3 vLn;',
    vert: `
      vTi = iTint.rgb; vLf = aLeaf;
      vec3 ip = instanceMatrix[ 3 ].xyz; float ph = dot( ip.xz, vec2( 0.13, 0.17 ) );
      float gu = sin( uTime * 1.3 + ph * 3.0 ) * 0.5 + sin( uTime * 2.7 + ph * 7.0 + position.y ) * 0.25;
      transformed.xz += uWind * gu * 0.05 * aLeaf.w * max( position.y, 0.0 );
      transformed += normal * sin( uTime * 4.2 + aLeaf.z * 40.0 ) * 0.035 * aLeaf.w;
      vLn = normalize( mat3( instanceMatrix ) * normal );`,
    fragHead: 'varying vec3 vTi; varying vec4 vLf; varying vec3 vLn; uniform vec3 uBody; uniform float uClear;',
    frag: `
      // leaves part for the eye: those right in front of it, and those hiding whoever it follows
      { vec3 cw = vW - cameraPosition, cb = uBody + vec3( 0.0, 1.1, 0.0 ) - cameraPosition; float dc = length( cw ), lb = length( cb ); vec3 cd = cb / max( lb, 1e-3 ); float al = dot( cw, cd ), of = length( cw - cd * al );
        float keep = smoothstep( 0.7, 2.6, dc ); if ( uClear > 0.0 ) keep = min( keep, smoothstep( uClear * 0.22, uClear * 0.36, dc ) ); if ( lb < 12.0 && al > 0.0 && al < lb - 0.2 ) keep = min( keep, mix( 0.06, 1.0, smoothstep( 0.95, 2.1, of ) ) );
        if ( keep < 0.999 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) > keep ) discard; }
      vec3 base = pow( vTi, vec3( 2.2 ) ); float ao = vLf.x;
      vec3 sunny = base * vec3( 1.22, 1.16, 0.82 ), deep = base * vec3( 0.34, 0.5, 0.5 );
      diffuseColor.rgb *= mix( deep, sunny, smoothstep( 0.1, 1.0, ao ) ) * 1.75 * ( 0.86 + vLf.z * 0.28 );
      normal = normalize( ( viewMatrix * vec4( normalize( vLn ), 0.0 ) ).xyz );
      totalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 0.95, 0.5 ) * pow( max( dot( normalize( vW - cameraPosition ), uSun ), 0.0 ), 2.5 ) * 0.75 * ao;`,
  });
  return leafMat;
}
/** the crown of a tree: cards set in shells round its balls, each lit as part of the whole */
/** a trunk from a way off: four sides from where it stands to where it ends, in the colour it comes to */
export function stub(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const P = g.getAttribute('position'), n = P.count, o = new THREE.BufferGeometry();
  let lo = 9e9, hi = -9e9;
  for (let i = 0; i < n; i++) (lo = Math.min(lo, P.getY(i))), (hi = Math.max(hi, P.getY(i)));
  const ring = (from: number, to: number) => { let x = 0, z = 0, k = 0, r = 0; for (const go of [0, 1]) { for (let i = 0; i < n; i++) { const y = P.getY(i); if (y < from || y > to) continue; if (go) r += Math.hypot(P.getX(i) - x, P.getZ(i) - z) / k; else (x += P.getX(i)), (z += P.getZ(i)), k++; } if (!go) (x /= k || 1), (z /= k || 1); if (!k) break; } return [x, z, Math.max(0.05, r)]; };
  const H = hi - lo, a = ring(lo + H * 0.05, lo + H * 0.4), b = ring(hi - H * 0.25, hi), A = k4(a, lo), B = k4(b, hi);
  const pos = [...A, ...B].flat(), nor = [...A, ...B].flatMap((_, i) => { const t = (i % 4) * (Math.PI / 2); return [Math.cos(t), 0, Math.sin(t)]; }), idx: number[] = [];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(i, i + 4, j, j, i + 4, j + 4); }
  for (const k of Object.keys(g.attributes)) {
    const s = g.getAttribute(k) as THREE.BufferAttribute, w = s.itemSize, out = new (s.array.constructor as Float32ArrayConstructor)(8 * w);
    if (k === 'position') out.set(pos);
    else if (k === 'normal') out.set(nor);
    else if (k === 'uv') for (let i = 0; i < 8; i++) (out[i * 2] = (i % 4) * 0.4), (out[i * 2 + 1] = i < 4 ? 0 : H);
    else for (let q = 0; q < w; q++) { let v = 0; for (let i = 0; i < n; i++) v += s.array[i * w + q] / n; for (let i = 0; i < 8; i++) out[i * w + q] = k === 'aMat' && !q ? s.array[0] : v; }
    o.setAttribute(k, new THREE.BufferAttribute(out, w, s.normalized));
  }
  o.setIndex(idx);
  o.computeBoundingSphere();
  return o;
}
const k4 = (r: number[], y: number) => [0, 1, 2, 3].map((i) => [r[0] + Math.cos((i * Math.PI) / 2) * r[2], y, r[1] + Math.sin((i * Math.PI) / 2) * r[2]]);
export function leafGeo(d: TreeDef, lod: number, seed = 1): THREE.BufferGeometry {
  const r: Rng = rng(seed * 991 + d.cards);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], lf: number[] = [], idx: number[] = [];
  const frac = lod === 0 ? 1 : lod === 1 ? 0.4 : lod === 2 ? 0.17 : 0.12, size = d.size * (lod === 0 ? 1 : lod === 1 ? 1.5 : lod === 2 ? 2.2 : 2.6);
  const n = Math.max(6, Math.round(d.cards * frac)), tot = d.crown.reduce((a, c) => a + c[3] * c[3], 0);
  const top = Math.max(...d.crown.map((c) => c[1] + c[3])), bot = Math.min(...d.crown.map((c) => c[1] - c[3]));
  const mid = new THREE.Vector3(...d.crown.reduce((a, c) => [a[0] + (c[0] * c[3] * c[3]) / tot, a[1] + (c[1] * c[3] * c[3]) / tot, a[2] + (c[2] * c[3] * c[3]) / tot], [0, 0, 0]));
  const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3();
  const card = (c: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, s: number, sv: number, cell: number, nrm: (p: THREE.Vector3) => THREE.Vector3, ao: (p: THREE.Vector3) => number, sway: number, curl = 0) => {
    const id = r(), o = pos.length / 3, rows = curl && lod < 3 ? 3 : 1;
    for (let b = 0; b <= rows; b++)
      for (const a of [-1, 1]) {
        const t = b / rows;
        Q.copy(c).addScaledVector(u, a * s).addScaledVector(v, (t * 2 - 1) * sv);
        if (curl) Q.y -= curl * t * t * sv;
        const m = nrm(Q);
        pos.push(Q.x, Q.y, Q.z);
        nor.push(m.x, m.y, m.z);
        uv.push((cell + (a + 1) / 2) / 3, cell === 2 ? 1 - t : cell === 1 ? t : t);
        lf.push(ao(Q), 0, id, sway);
        if (b && a > 0) idx.push(o + b * 2 - 2, o + b * 2 - 1, o + b * 2, o + b * 2, o + b * 2 - 1, o + b * 2 + 1);
      }
  };
  if (d.form === 0)
    for (const c of d.crown) {
      const k = Math.max(2, Math.round((n * c[3] * c[3]) / tot)), C = new THREE.Vector3(c[0], c[1], c[2]);
      for (let i = 0; i < k; i++) {
        const y = 1 - (2 * (i + 0.5)) / k, ph = i * 2.39996 + seed, q = Math.sqrt(1 - y * y);
        D.set(Math.cos(ph) * q, y, Math.sin(ph) * q);
        P.copy(C).addScaledVector(D, c[3] * (0.62 + r() * 0.36));
        // the card faces out, more or less, rolled at random
        A.set(r() - 0.5, r() - 0.5, r() - 0.5).addScaledVector(D, -0.2).cross(D).normalize();
        B.crossVectors(D, A).normalize().addScaledVector(D, (r() - 0.5) * 0.9).normalize();
        const s = size * (0.42 + r() * 0.16);
        card(P.clone(), A.clone(), B.clone(), s, s, 0, (p) => p.clone().sub(C).normalize().multiplyScalar(0.8).add(p.clone().sub(mid).normalize().multiplyScalar(0.6)).add(new THREE.Vector3(0, 0.25, 0)).normalize(), (p) => {
          const o = p.distanceTo(C) / (c[3] * 1.25), h = (p.y - bot) / (top - bot);
          return Math.min(1, 0.1 + 0.5 * Math.max(0, h) + 0.42 * o * o);
        }, 1);
      }
    }
  else if (d.form === 1)
    for (const [tier, c] of d.crown.entries()) {
      // (from far off every other ring of branches, each a little fuller)
      const thin = lod === 3 && d.crown.length > 5;
      if (thin && tier % 2 && tier < d.crown.length - 1) continue;
      const k = Math.max(4, Math.round((n * c[3]) / d.crown.reduce((a, q) => a + q[3], 0)));
      for (let i = 0; i < k; i++) {
        const ph = (i / k) * 6.283 + c[1] * 1.7 + (r() - 0.5) * 0.7, dn = 0.2 + r() * 0.42;
        D.set(Math.cos(ph), -dn, Math.sin(ph)).normalize();
        A.set(-Math.sin(ph), 0, Math.cos(ph));
        const len = c[3] * 0.56 * (0.72 + r() * 0.5);
        P.set(c[0], c[1] + 0.35 + (r() - 0.5) * 0.5, c[2]).addScaledVector(D, len);
        // (each rolled a little on its own stem, so a tier has depth and daylight in it)
        A.y += (r() - 0.5) * 0.9;
        A.normalize();
        card(P.clone(), A.clone(), D.clone(), len * (thin ? 1.25 : lod ? 0.85 : 0.5), len * (thin ? 1.12 : 1), 1, (p) => new THREE.Vector3(p.x - c[0], 0.75 * c[3], p.z - c[2]).normalize(), (p) => Math.min(1, 0.12 + 0.75 * (Math.hypot(p.x - c[0], p.z - c[2]) / c[3]) ** 1.3 + (p.y / top) * 0.2), 0.7);
      }
    }
  else
    for (let i = 0; i < d.cards; i++) {
      const c = d.crown[0], ph = (i / d.cards) * 6.283 + r() * 0.3, up = 0.15 + r() * 0.75;
      D.set(Math.cos(ph), up, Math.sin(ph)).normalize();
      A.set(-Math.sin(ph), 0, Math.cos(ph));
      P.set(c[0], c[1], c[2]).addScaledVector(D, d.size * 0.5);
      card(P.clone(), A.clone(), D.clone(), 0.62, d.size * 0.5, 2, (p) => new THREE.Vector3(p.x - c[0], 1.6, p.z - c[2]).normalize(), (p) => Math.min(1, 0.45 + Math.hypot(p.x - c[0], p.z - c[2]) * 0.22), 1.3, 1.1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(lf, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
void Geo;
