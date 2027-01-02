import * as THREE from 'three';
import { SIZE, HALF, TILE, clamp } from './shared.ts';
import { N, type Island } from './island.ts';

/**
 * The look: one painted material for nearly everything (texture arrays tinted per vertex and per
 * instance), the sun's shade and the sky's cover baked over the whole island once (a real shadow map
 * takes over near the camera), and one atmosphere: warm toward the sun, blue away from it, and bruised
 * violet past the squall's edge.
 */
export const SUN = new THREE.Vector3(-0.56, 0.6, 0.42).normalize();

/** the hours a match can be sailed in */
export interface Day { name: string; sun: [number, number, number]; light: number[]; power: number; hemi: number[]; land: number[]; fill: number; env: number; fog: number; fogCol: number[]; fogSun: number[]; hor: number[]; mid: number[]; zen: number[]; haze: number[]; lit: number[]; dim: number[]; cover: number; disc: number[]; glow: number; w: number }
export const DAYS: Day[] = [
  { name: 'Fair', sun: [-0.56, 0.6, 0.42], light: [1, 0.86, 0.66], power: 4.3, hemi: [0.6, 0.76, 1], land: [0.62, 0.5, 0.36], fill: 1.25, env: 0.4, fog: 0.00115, fogCol: [0.36, 0.56, 0.76], fogSun: [0.95, 0.72, 0.48], hor: [0.34, 0.62, 0.84], mid: [0.075, 0.27, 0.66], zen: [0.03, 0.13, 0.44], haze: [0.92, 0.74, 0.54], lit: [1.5, 1.42, 1.3], dim: [0.46, 0.6, 0.86], cover: 0, disc: [1, 0.86, 0.62], glow: 1, w: 34 },
  { name: 'First light', sun: [0.74, 0.25, 0.42], light: [1, 0.72, 0.5], power: 3.9, hemi: [0.62, 0.7, 0.98], land: [0.6, 0.46, 0.4], fill: 1.3, env: 0.42, fog: 0.0027, fogCol: [0.56, 0.6, 0.72], fogSun: [1.25, 0.78, 0.52], hor: [0.74, 0.66, 0.68], mid: [0.26, 0.42, 0.7], zen: [0.07, 0.18, 0.46], haze: [1.2, 0.72, 0.5], lit: [1.6, 1.16, 0.92], dim: [0.5, 0.5, 0.7], cover: -0.05, disc: [1.2, 0.72, 0.4], glow: 1.5, w: 20 },
  { name: 'Golden evening', sun: [-0.76, 0.31, -0.36], light: [1, 0.64, 0.35], power: 4.9, hemi: [0.58, 0.6, 0.88], land: [0.72, 0.48, 0.34], fill: 1.28, env: 0.42, fog: 0.00115, fogCol: [0.56, 0.5, 0.58], fogSun: [1.5, 0.74, 0.32], hor: [0.95, 0.6, 0.42], mid: [0.3, 0.34, 0.62], zen: [0.06, 0.12, 0.4], haze: [1.5, 0.66, 0.26], lit: [1.9, 1.08, 0.62], dim: [0.48, 0.4, 0.62], cover: 0.02, disc: [1.4, 0.66, 0.26], glow: 1.9, w: 24 },
  { name: 'Grey', sun: [-0.4, 0.72, 0.3], light: [0.9, 0.93, 1], power: 1.9, hemi: [0.72, 0.8, 0.95], land: [0.5, 0.48, 0.44], fill: 2.05, env: 0.6, fog: 0.0029, fogCol: [0.5, 0.57, 0.64], fogSun: [0.66, 0.68, 0.7], hor: [0.6, 0.66, 0.72], mid: [0.4, 0.48, 0.58], zen: [0.27, 0.34, 0.45], haze: [0.7, 0.74, 0.78], lit: [1.02, 1.05, 1.1], dim: [0.4, 0.47, 0.57], cover: 0.22, disc: [0.2, 0.2, 0.2], glow: 1.7, w: 11 },
  { name: 'Moonlight', sun: [0.42, 0.56, -0.5], light: [0.56, 0.72, 1], power: 2.15, hemi: [0.3, 0.44, 0.82], land: [0.2, 0.22, 0.34], fill: 1.5, env: 0.6, fog: 0.0016, fogCol: [0.08, 0.13, 0.26], fogSun: [0.26, 0.36, 0.56], hor: [0.12, 0.2, 0.36], mid: [0.035, 0.07, 0.19], zen: [0.01, 0.022, 0.08], haze: [0.16, 0.24, 0.4], lit: [0.44, 0.54, 0.78], dim: [0.06, 0.09, 0.18], cover: -0.03, disc: [0.75, 0.88, 1.1], glow: 3.4, w: 11 },
];
export const U = {
  kH: { value: new THREE.Vector3() }, kM: { value: new THREE.Vector3() }, kZ: { value: new THREE.Vector3() }, kG: { value: new THREE.Vector3() }, kL: { value: new THREE.Vector3() }, kD: { value: new THREE.Vector3() }, kS: { value: new THREE.Vector3() },
  /** the sky's own light on matte things, from above and from below */
  kUp: { value: new THREE.Vector3() }, kDn: { value: new THREE.Vector3() },
  kCover: { value: 0 },
  kGlow: { value: 1 },
  kNight: { value: 0 },
  uShade: { value: null as THREE.Texture | null },
  uHeight: { value: null as THREE.Texture | null },
  uNormal: { value: null as THREE.Texture | null },
  uSplat: { value: null as THREE.Texture | null },
  uTone: { value: null as THREE.Texture | null },
  uTexC: { value: null as THREE.Texture | null },
  uTexN: { value: null as THREE.Texture | null },
  uTime: { value: 0 },
  uSun: { value: SUN },
  uFog: { value: new THREE.Vector4(0.00125, 0.3, 80, 0) },
  uFogCol: { value: new THREE.Color(0.36, 0.56, 0.76) },
  uFogSun: { value: new THREE.Color(0.95, 0.72, 0.48) },
  /** the squall: centre, radius, strength */
  uZone: { value: new THREE.Vector4(0, 0, 9000, 1) },
  uStormCol: { value: new THREE.Color(0.34, 0.2, 0.6) },
  uNear: { value: 1 },
  uWind: { value: new THREE.Vector2(0.8, 0.6) },
  uTile: { value: TILE.map((t) => 1 / t) },
  /** who is pushing through the grass */
  uBody: { value: new THREE.Vector3(0, -99, 0) },
  /** through a scope, the grass this near the eye lies down out of the way (metres; 0: none does) */
  uClear: { value: 0 },
  /** something thin between the eye and its owner: which way they are from it, and how far along that way things fade */
  uCutDir: { value: new THREE.Vector3(0, 0, 1) }, uCutNear: { value: 0 },
};

export const ATMOS = /* glsl */ `
uniform vec3 uSun; uniform vec4 uFog; uniform vec3 uFogCol; uniform vec3 uFogSun; uniform vec4 uZone; uniform vec3 uStormCol; uniform float uTime;
vec3 kfAir( vec3 col, vec3 w ) {
  vec3 v = w - cameraPosition; float d = length( v ); v /= max( d, 1e-3 );
  float f = 1.0 - exp( - pow( d * uFog.x, 1.35 ) );
  f *= mix( 1.0, uFog.y, smoothstep( 0.0, uFog.z, w.y ) );
  float s = pow( max( dot( v, uSun ), 0.0 ), 5.0 );
  vec3 fc = mix( uFogCol, uFogSun, s * 0.75 );
  col = mix( col, fc, clamp( f, 0.0, 0.96 ) );
  float z = smoothstep( 0.0, 9.0, length( w.xz - uZone.xy ) - uZone.z ) * uZone.w;
  float l = dot( col, vec3( 0.3, 0.55, 0.15 ) );
  // inside the squall everything goes the colour of a bruise, and darker the deeper in
  return mix( col, uStormCol * ( 0.16 + l * 0.95 ), z * 0.78 );
}
`;
const SHADE = /* glsl */ `
uniform sampler2D uShade; uniform float uNear;
float kfSun = 1.0; float kfAmb = 1.0; float kfIn = 0.0;
// clouds going over: their shadows cross the land a field at a time
float kfH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float kfN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( kfH( i ), kfH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( kfH( i + vec2( 0.0, 1.0 ) ), kfH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
float kfCloud( vec3 w ) { vec2 p = w.xz + vec2( uTime * 3.4, uTime * 1.5 ); return smoothstep( 0.46, 0.7, kfN( p * 0.0042 ) * 0.66 + kfN( p * 0.0115 + 7.0 ) * 0.34 ); }
void kfShade( vec3 w, vec3 n ) {
  vec4 s = texture2D( uShade, ( w.xz + n.xz * 0.9 ) / ${SIZE.toFixed(1)} + 0.5 );
  float d = distance( w.xz, cameraPosition.xz );
  float far = mix( 1.0, smoothstep( 40.0, 54.0, d ), uNear );
  float land = 1.0 - smoothstep( 0.1, 2.2, s.g - w.y );
  #ifdef KF_LEAF
    kfSun = land;
  #else
    #ifdef KF_GROUND
      float all = 1.0 - smoothstep( -0.05, 0.7, s.r - w.y - 0.1 );
    #else
      float all = 1.0 - smoothstep( -0.35, 0.95, s.r - w.y - 0.35 );
    #endif
    kfSun = min( land, mix( 1.0, all, far ) );
    kfIn = smoothstep( 0.15, 1.1, s.b - w.y ); kfAmb = mix( 1.0, 0.66, kfIn );
  #endif
  if ( uNear > 0.5 ) { float cl = kfCloud( w ); kfSun *= 1.0 - 0.46 * cl; kfAmb *= 1.0 - 0.1 * cl; }
  #ifdef KF_GROUND
    kfAmb *= 1.0 - 0.5 * s.a;
  #endif
}
`;

/** three's own chunks learn the two baked terms and the air, for materials that define KF */
export function patchChunks() {
  const C = THREE.ShaderChunk as Record<string, string>;
  if (C.lights_fragment_begin.includes('KF')) return;
  // (the sun's own part of it: the name turns up earlier too, and for a while the shade was laid on the lamps, where nobody could see it)
  const i = C.lights_fragment_begin.indexOf('directionalLight = directionalLights[');
  if (i < 0) throw new Error('three has moved its sunlight');
  const j = C.lights_fragment_begin.indexOf('RE_Direct( directLight', i);
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, j) + '\n#ifdef KF\n directLight.color *= kfSun;\n#endif\n' + C.lights_fragment_begin.slice(j);
  C.aomap_fragment += '\n#ifdef KF\n #ifdef KF_MATTE\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * mix( kDn, kUp, ( vec4( normal, 0.0 ) * viewMatrix ).y * 0.5 + 0.5 );\n#endif\n reflectedLight.indirectDiffuse *= kfAmb * mix( vec3( 1.0 ), vec3( 1.32, 1.0, 0.72 ), kfIn ); reflectedLight.indirectSpecular *= kfAmb * kfAmb;\n#endif\n';
  C.fog_fragment = '#ifdef KF\n gl_FragColor.rgb = kfAir( gl_FragColor.rgb, vW ); if ( ! ( dot( gl_FragColor.rgb, vec3( 1.0 ) ) < 400.0 ) ) gl_FragColor.rgb = vec3( 0.2 );\n#else\n' + C.fog_fragment + '\n#endif\n';
}

export interface DressOpt {
  /** painted layers from the arrays (needs aCol, aMat, uv in metres) */
  paint?: boolean;
  leaf?: boolean;
  ground?: boolean;
  /** vertex code after begin_vertex (transformed, object space) */
  vert?: string;
  vertHead?: string;
  /** fragment code once diffuseColor, roughnessFactor, metalnessFactor, normal are set */
  frag?: string;
  fragHead?: string;
  uniforms?: Record<string, THREE.IUniform>;
  key?: string;
  state?: boolean;
}

/** give a standard material the island's shading */
export function dress<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(m: T, o: DressOpt = {}): T {
  const matte = !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial;
  m.defines = { ...(m.defines ?? {}), KF: '' };
  if (matte) m.defines.KF_MATTE = '';
  if (o.leaf) m.defines.KF_LEAF = '';
  if (o.ground) m.defines.KF_GROUND = '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms ?? {});
    const inst = o.paint ? `attribute vec4 aCol; attribute vec4 aMat; varying vec4 vCol; varying vec4 vMat; varying vec2 vUvm;${o.state ? 'attribute vec4 iTint; varying vec4 vTint;' : ''}` : '';
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vNW; uniform float uTime; uniform vec2 uWind; ${inst}\n${o.vertHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.paint ? `vCol = aCol; vMat = aMat; vUvm = uv;${o.state ? 'vTint = iTint;' : ''}` : ''}\n${o.vert ?? ''}`)
      .replace('#include <project_vertex>', `
        vec4 kw = vec4( transformed, 1.0 ); vec3 kn = objectNormal;
        #ifdef USE_INSTANCING
          kw = instanceMatrix * kw; kn = mat3( instanceMatrix ) * kn;
        #endif
        kw = modelMatrix * kw; kn = mat3( modelMatrix ) * kn;
        ${o.paint && !o.state ? '' : ''}
        vW = kw.xyz; vNW = normalize( kn );
        #include <project_vertex>`);
    const paint = o.paint
      ? `
        float lay = floor( vMat.x + 0.5 ); int li = int( lay );
        vec3 tc = vec3( vUvm * uTile[ li ], lay );
        vec4 tx = texture( uTexC, tc );
        vec3 base = pow( vCol.rgb, vec3( 2.2 ) );
        ${o.state ? 'base = mix( base, base * vTint.rgb, vCol.a );' : ''}
        // a slow drift of colour across big surfaces, as if a brush went over them twice
        float drift = texture( uTexC, vec3( ( vW.xz + vW.yx ) * 0.045, 1.0 ) ).g * 2.0;
        diffuseColor.rgb = base * tx.rgb * 2.0 * mix( 1.0, drift, 0.22 );
        // up close, the same weave again at a finer grain, so a wall you're pressed against is still brick and board and not a smear
        { float nd = distance( vW, cameraPosition ); if ( uNear > 0.5 && nd < 11.0 ) { float fine = texture( uTexC, vec3( vUvm * uTile[ li ] * 3.7 + 0.37, lay ) ).g * 2.0; diffuseColor.rgb *= mix( 1.0, 0.55 + 0.45 * fine, 0.75 * ( 1.0 - smoothstep( 4.0, 11.0, nd ) ) ); } }
        vec4 tn = texture( uTexN, tc );`
      : '';
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform float kGlow; uniform vec3 kUp; uniform vec3 kDn; uniform vec3 kS;\nvarying vec3 vW; varying vec3 vNW;\n${ATMOS}\n${SHADE}\n${o.paint ? `uniform sampler2DArray uTexC; uniform sampler2DArray uTexN; uniform float uTile[ ${TILE.length} ]; varying vec4 vCol; varying vec4 vMat; varying vec2 vUvm;${o.state ? 'varying vec4 vTint;' : ''}
        vec3 kfBump( vec3 n, vec3 p, vec2 uvv, vec3 t ) {
          vec3 q0 = dFdx( p ), q1 = dFdy( p ); vec2 s0 = dFdx( uvv ), s1 = dFdy( uvv );
          vec3 a = cross( q1, n ), b = cross( n, q0 ); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
          float det = max( dot( T, T ), dot( B, B ) ); float sc = det == 0.0 ? 0.0 : inversesqrt( det );
          return normalize( T * ( t.x * sc ) + B * ( t.y * sc ) + n * t.z );
        }` : ''}\n${o.fragHead ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${matte ? 'float roughnessFactor = 1.0; float metalnessFactor = 0.0;' : ''}${paint}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.paint ? `
        { vec2 nn = tn.xy * 2.0 - 1.0; normal = kfBump( normal, - vViewPosition, vUvm, vec3( nn * 1.15, 1.0 ) );
          roughnessFactor = clamp( tn.z - vMat.w * 0.45, 0.14, 1.0 ); metalnessFactor = vMat.w * 0.85; }` : ''}
        ${o.frag ?? ''}
        kfShade( vW, normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ) );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.paint ? 'totalEmissiveRadiance += diffuseColor.rgb * vMat.z * 6.0 * kGlow;' : ''}${o.ground && o.fragHead?.includes('gSpec') ? 'totalEmissiveRadiance += kS * gSpec * kfSun;' : ''}`);
  };
  m.customProgramCacheKey = () => 'kf' + (o.key ?? '') + (o.paint ? 'p' : '') + (o.state ? 's' : '') + (o.leaf ? 'l' : '') + (o.ground ? 'g' : '') + (matte ? 'm' : '');
  return m;
}

/** the sheets tools/kitefall/paint_tex.py packed (two layers to a row), as mipmapped texture arrays; a small machine takes the half-size ones */
export async function loadArrays(base: string, aniso: number, small: boolean) {
  const load = async (f: string, srgb: boolean) => {
    const b = await fetch(base + f + (small ? '_s' : '') + '.webp').then((r) => r.blob()).then((x) => createImageBitmap(x, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
    const S = b.width >> 1, n = (b.height / S) * 2, c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true })!, d = new Uint8Array(S * S * 4 * n);
    for (let i = 0; i < n; i++) g.drawImage(b, -(i & 1) * S, -(i >> 1) * S), d.set(g.getImageData(0, 0, S, S).data, i * S * S * 4);
    b.close();
    const t = new THREE.DataArrayTexture(d, S, S, n);
    t.format = THREE.RGBAFormat;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    // (once it's on the graphics chip there's no call to keep eighty megabytes of it here as well)
    t.onUpdate = () => { (t.image as { data: Uint8Array | null }).data = null; t.onUpdate = null; };
    return t;
  };
  [U.uTexC.value, U.uTexN.value] = await Promise.all([load('clean_c', true), load('clean_n', false)]);
}

/** bake the island's maps: heights, normals, splat, tone, and the sun's shade */
export function bakeMaps(isl: Island) {
  const tex = (d: Uint8Array | Float32Array | Uint16Array, w: number, f: THREE.PixelFormat, t: THREE.TextureDataType, lin = true) => {
    const x = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, w, f, t);
    x.minFilter = x.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter;
    x.needsUpdate = true;
    return x;
  };
  U.uHeight.value = tex(isl.h, N, THREE.RedFormat, THREE.FloatType, false);
  const nm = new Uint8Array(SIZE * SIZE * 4);
  for (let z = 0; z < SIZE; z++)
    for (let x = 0; x < SIZE; x++) {
      const i = z * N + x, h = isl.h;
      const xa = x ? i - 1 : i, za = z ? i - N : i;
      const dx = (h[i + 1] - h[xa]) / (x ? 2 : 1), dz = (h[i + N] - h[za]) / (z ? 2 : 1), l = Math.hypot(dx, 1, dz), o = (z * SIZE + x) * 4;
      nm[o] = (-dx / l) * 127 + 128;
      nm[o + 1] = (1 / l) * 127 + 128;
      nm[o + 2] = (-dz / l) * 127 + 128;
      nm[o + 3] = 255;
    }
  const mk = (d: Uint8Array, srgb = false) => {
    const t = tex(d, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  U.uNormal.value = mk(nm);
  U.uSplat.value = mk(isl.splat);
  U.uTone.value = mk(isl.tone, true);
}

/** blockers: tops of what stands on the land (trees as soft discs, roofs as squares) */
export class Shade {
  private top = new Float32Array(SIZE * SIZE);
  private cover = new Float32Array(SIZE * SIZE).fill(-50);
  private leaf = new Float32Array(SIZE * SIZE);
  private data = new Uint16Array(SIZE * SIZE * 4);
  readonly tex: THREE.DataTexture;
  /** (the sun has moved: the land's own shade is out of date) */
  landTop: Float32Array | null = null;
  isl: Island;
  constructor(isl: Island) {
    this.isl = isl;
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) this.top[z * SIZE + x] = isl.h[z * N + x];
    this.tex = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    U.uShade.value = this.tex;
  }
  disc(x: number, z: number, r: number, y: number, dense = 1) {
    for (let b = Math.floor(z - r + HALF); b <= z + r + HALF; b++)
      for (let a = Math.floor(x - r + HALF); a <= x + r + HALF; a++) {
        if (a < 0 || b < 0 || a >= SIZE || b >= SIZE) continue;
        const d = Math.hypot(a + 0.5 - HALF - x, b + 0.5 - HALF - z) / r;
        if (d > 1) continue;
        const i = b * SIZE + a;
        this.top[i] = Math.max(this.top[i], y - d * d * r * 0.6);
        this.leaf[i] = Math.min(1, this.leaf[i] + (1 - d * d) * 0.8 * dense);
      }
  }
  rect(x0: number, z0: number, x1: number, z1: number, y: number, roof: boolean) {
    for (let b = Math.round(z0 + HALF); b < z1 + HALF; b++)
      for (let a = Math.round(x0 + HALF); a < x1 + HALF; a++) {
        if (a < 0 || b < 0 || a >= SIZE || b >= SIZE) continue;
        const i = b * SIZE + a;
        this.top[i] = Math.max(this.top[i], y);
        if (roof) this.cover[i] = Math.max(this.cover[i], y);
      }
  }
  /** how much of the sun gets to somebody standing there, 0..1 */
  lit(x: number, y: number, z: number): number {
    const a = clamp(Math.floor(x + HALF), 0, SIZE - 1), b = clamp(Math.floor(z + HALF), 0, SIZE - 1), t = THREE.DataUtils.fromHalfFloat(this.data[(b * SIZE + a) * 4]) - y;
    return 1 - clamp((t + 0.1) / 1.1);
  }
  bake() {
    const sweep = (src: ArrayLike<number>, own: boolean) => {
      // march away from the sun: each texel's shade height is its neighbour's, lowered by the sun's slope
      const out = new Float32Array(SIZE * SIZE).fill(-99);
      const hx = SUN.x, hz = SUN.z, m = Math.max(Math.abs(hx), Math.abs(hz)), sx = hx / m, sz = hz / m, drop = SUN.y / m;
      const zMajor = Math.abs(hz) >= Math.abs(hx);
      const dirM = zMajor ? Math.sign(sz) : Math.sign(sx), off = zMajor ? sx : sz;
      for (let q = 1; q < SIZE; q++) {
        const p = dirM > 0 ? SIZE - 1 - q : q, pp = p + dirM;
        for (let w = 0; w < SIZE; w++) {
          const f = w + off, a = clamp(Math.floor(f), 0, SIZE - 2), t = clamp(f - a, 0, 1);
          const i0 = zMajor ? pp * SIZE + a : a * SIZE + pp, i1 = zMajor ? i0 + 1 : i0 + SIZE;
          const v0 = Math.max(out[i0], src[i0]), v1 = Math.max(out[i1], src[i1]);
          out[zMajor ? p * SIZE + w : w * SIZE + p] = v0 + (v1 - v0) * t - drop;
        }
      }
      void own;
      return out;
    };
    if (!this.landTop) {
      const land = new Float32Array(SIZE * SIZE);
      for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) land[z * SIZE + x] = this.isl.h[z * N + x];
      this.landTop = sweep(land, false);
    }
    const all = sweep(this.top, false), hf = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < SIZE * SIZE; i++) {
      this.data[i * 4] = hf(clamp(all[i], -99, 400));
      this.data[i * 4 + 1] = hf(clamp(this.landTop[i], -99, 400));
      this.data[i * 4 + 2] = hf(this.cover[i]);
      this.data[i * 4 + 3] = hf(this.leaf[i]);
    }
    this.tex.needsUpdate = true;
  }
}
