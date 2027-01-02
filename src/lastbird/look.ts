import * as THREE from 'three';
import { GRID } from './level.ts';

/**
 * Surfaces. The light that does not move was worked out in Blender: a picture of it (light.webp) for what stands still, a
 * grid of points for whatever moves, and where the sun falls (sun.webp). High adds the sun itself with its shadows near the
 * eye; low (for Chromebooks) has the sun in the picture already and works nothing out. Paint, rust, chips and puddles are
 * laid on by where a thing is, from a few scans, so a 190-metre ship needs hardly any pictures.
 */
const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'lastbird/';
export const url = (f: string) => BASE + f;
export const LOW = { on: false, /** the processor is behind: what can wait, waits */ busy: false };
export const SUN = new THREE.Vector3(0.62, 0.3, -0.7).normalize(), SUNC = new THREE.Color(1, 0.74, 0.48), SUNK = 7;
const f3 = (...v: number[]) => `vec3( ${v.map((q) => q.toFixed(4)).join(', ')} )`;

/** everything the shaders share */
export const U = {
  shR: { value: null as THREE.Data3DTexture | null }, shG: { value: null as THREE.Data3DTexture | null }, shB: { value: null as THREE.Data3DTexture | null }, shS: { value: null as THREE.Data3DTexture | null },
  lmap: { value: null as THREE.Texture | null }, lsun: { value: null as THREE.Texture | null }, wear: { value: null as THREE.Texture | null }, rustC: { value: null as THREE.Texture | null }, paintN: { value: null as THREE.Texture | null }, treadN: { value: null as THREE.Texture | null }, planksC: { value: null as THREE.Texture | null }, planksN: { value: null as THREE.Texture | null }, clothN: { value: null as THREE.Texture | null }, gunD: { value: null as THREE.Texture | null }, gunN: { value: null as THREE.Texture | null }, polyN: { value: null as THREE.Texture | null },
  sky: { value: null as THREE.Texture | null }, skyK: { value: 9 }, /** (small computers) the sky folded flat, to be read without working out angles; patterns of chance, drawn once; whether any light is flashing or burning just now */ skyF: { value: null as THREE.Texture | null }, nz: { value: null as THREE.Texture | null }, popOn: { value: 0 },
  /** the ship's roll and pitch: from her own axes to the world's */ tilt: { value: new THREE.Matrix3() },
  time: { value: 0 }, /** 0..1: the alarm is sounding; how much the lamps flicker; how wet it is */ alarm: { value: 0 }, flick: { value: 0 }, wet: { value: 1 },
  /** two lights that come and go: a gun, a blast */ flash: { value: new THREE.Vector4(0, 0, 0, 0) }, flashC: { value: new THREE.Color() }, flash2: { value: new THREE.Vector4(0, 0, 0, 0) }, flash2C: { value: new THREE.Color() },
  /** fires that burn on: where, and how big */ fires: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) },
  /** where the sun's own shadows are drawn round, and how far */ shC: { value: new THREE.Vector3() },
};
export const NEAR = 30;
let sh: Float32Array | null = null;
export function useProbes(buf: ArrayBuffer) {
  const n = GRID.nx * GRID.ny * GRID.nz, h = new Uint16Array(buf, 0, n * 12), s = buf.byteLength >= n * 25 ? new Uint8Array(buf, n * 24, n) : new Uint8Array(n).fill(255); sh = new Float32Array(n);
  [U.shR, U.shG, U.shB].forEach((u, c) => {
    const a = new Uint16Array(n * 4);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) a[i * 4 + k] = h[i * 12 + c * 4 + k]; sh![i] += THREE.DataUtils.fromHalfFloat(h[i * 12 + c * 4]) * [0.3, 0.55, 0.15][c]; }
    const t = new THREE.Data3DTexture(a, GRID.nx, GRID.ny, GRID.nz); Object.assign(t, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true }); u.value = t;
  });
  const t = new THREE.Data3DTexture(s, GRID.nx, GRID.ny, GRID.nz); Object.assign(t, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true }); U.shS.value = t;
}
/** how bright it is about a spot */
export function level(p: { x: number; y: number; z: number }) {
  if (!sh) return 0.3;
  const f = (v: number, g: number, n: number) => Math.min(n - 1, Math.max(0, Math.round((v - g) / GRID.gap)));
  return sh[(f(p.z, GRID.z, GRID.nz) * GRID.ny + f(p.y, GRID.y, GRID.ny)) * GRID.nx + f(p.x, GRID.x, GRID.nx)];
}

/** skyW: the sky by the world's own directions. skyAt: by the ship's, which lean with her */
const SKYF_ = /* glsl */ `
uniform sampler2D sky; uniform float skyK; uniform mat3 tilt;
vec3 skyW( vec3 d, float lod ) {
  vec2 q = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, 0.0, 1.0 ) ) * 0.63661977 ); q.y = clamp( q.y, 0.002, 0.998 );
  vec3 c = textureLod( sky, q, lod ).rgb; c *= c; c *= c * skyK;
  return mix( c, vec3( 0.03, 0.045, 0.05 ), smoothstep( 0.0, -0.3, d.y ) );
}
vec3 skyAt( vec3 d, float lod ) { return skyW( tilt * d, lod ); }`;
const NOISE_ = /* glsl */ `
float hsh( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float nse( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hsh( i ), hsh( i + vec2( 1, 0 ) ), f.x ), mix( hsh( i + vec2( 0, 1 ) ), hsh( i + 1.0 ), f.x ), f.y ); }`;
/** the sea air: what is far off goes the colour of the sky behind it */
const HAZE_ = /* glsl */ `vec3 haze( vec3 c, vec3 p, vec3 eye ) { vec3 d = p - eye; float l = length( d ); return mix( c, skyAt( normalize( vec3( d.x, abs( d.y ) * 0.3 + l * 0.03, d.z ) ), 4.5 ) * 0.9, 1.0 - exp( - max( 0.0, l - 12.0 ) * 0.0016 ) ); }`;
const PROBE_ = /* glsl */ `
uniform highp sampler3D shR, shG, shB, shS; uniform vec4 flash, flash2, fires[ 4 ]; uniform vec3 flashC, flash2C; uniform float alarm, flick;
vec3 gq( vec3 p ) { return ( ( p - ${f3(GRID.x, GRID.y, GRID.z)} ) / ${GRID.gap.toFixed(2)} + 0.5 ) / vec3( ${GRID.nx}.0, ${GRID.ny}.0, ${GRID.nz}.0 ); }
vec3 grid( vec3 p, vec3 n ) { vec3 q = gq( p + n * 0.35 ); vec4 r = texture( shR, q ), g = texture( shG, q ), b = texture( shB, q ); vec3 a = vec3( r.x, g.x, b.x ); return max( a + vec3( dot( r.yzw, n ), dot( g.yzw, n ), dot( b.yzw, n ) ), a * 0.15 ); }
float sunV( vec3 p ) { return texture( shS, gq( p ) ).r; }
vec3 one( vec4 f, vec3 c, vec3 p, vec3 n, float k ) { if ( f.w < 0.001 ) return vec3( 0.0 ); vec3 d = f.xyz - p; float l = dot( d, d ); return c * f.w * ( 0.35 + 0.65 * max( dot( n, d / sqrt( l + 0.01 ) ), 0.0 ) ) / ( 1.0 + l * k ); }
vec3 pop( vec3 p, vec3 n ) { vec3 o = one( flash, flashC, p, n, 0.55 ) + one( flash2, flash2C, p, n, 0.12 ); for ( int i = 0; i < 4; i ++ ) o += one( fires[ i ], vec3( 1.0, 0.42, 0.1 ), p, n, 0.2 ); return o; }
float inside( vec3 p ) { return step( p.y, -0.4 ) + step( abs( p.x ), 11.0 ) * step( abs( p.z - 23.0 ), 11.0 ) * step( -0.1, p.y ) * step( p.y, 8.9 ); }`;


// ---- the same for a small computer: looked up, where the others work it out
const SKYL = /* glsl */ `
uniform sampler2D skyF; uniform float skyK; uniform mat3 tilt;
vec3 skyW( vec3 d, float lod ) { vec3 c = textureLod( skyF, d.xz / ( 1.0 + abs( d.y ) ) * 0.5 + 0.5, max( 0.0, lod - 2.0 ) ).rgb; c *= c; c *= c * skyK; return mix( c, vec3( 0.03, 0.045, 0.05 ), smoothstep( 0.0, -0.3, d.y ) ); }
vec3 skyAt( vec3 d, float lod ) { return skyW( tilt * d, lod ); }`;
const NOISEL = /* glsl */ `
uniform sampler2D nz; float hsh( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float nse( vec2 p ) { return texture2D( nz, p * 0.03125 ).r; }`;
/** the same words for both, each answering with its own (chosen before anything that draws is made) */
export const glsl = { get sky() { return LOW.on ? SKYL : SKYF_; }, /** the sky as it is seen, which is always the fine one */ dome: SKYF_, get noise() { return LOW.on ? NOISEL : NOISE_; }, haze: HAZE_, probe: PROBE_ };
/** the two pictures the small computer reads instead of working things out */
export function folded(r: THREE.WebGLRenderer) {
  const n = 512, P = 32, g = new Float32Array(P * P).map(() => Math.random()), d = new Uint8Array(n * n * 4), at = (x: number, y: number) => { const i = Math.floor(x), k = Math.floor(y); let u = x - i, v = y - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const G = (a: number, b: number) => g[(((b % P) + P) % P) * P + (((a % P) + P) % P)]; return (G(i, k) * (1 - u) + G(i + 1, k) * u) * (1 - v) + (G(i, k + 1) * (1 - u) + G(i + 1, k + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (x / n) * P, b = (y / n) * P, o = (y * n + x) * 4, one = at(a, b); d[o] = one * 255; d[o + 1] = (one * 0.6 + at(a * 4, b * 4) * 0.4) * 255; d[o + 2] = (one * 0.6 + at(a * 3, b * 3) * 0.28 + at(a * 6, b * 6) * 0.12) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.nz.value = t;
  const rt = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), m = new THREE.ShaderMaterial({ uniforms: { sky: U.sky }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'varying vec2 q; uniform sampler2D sky; void main() { float r = min( 0.9999, dot( q, q ) ); vec3 d = normalize( vec3( 2.0 * q.x, max( 0.0, 1.0 - r ), 2.0 * q.y ) ); vec2 u = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, 0.0, 1.0 ) ) * 0.63661977 ); gl_FragColor = vec4( textureLod( sky, vec2( u.x, clamp( u.y, 0.002, 0.998 ) ), 1.0 ).rgb, 1.0 ); }' }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), was = r.toneMapping;
  q.frustumCulled = false; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(rt); r.render(q as unknown as THREE.Scene, new THREE.Camera()); r.setRenderTarget(null); r.toneMapping = was; q.geometry.dispose(); m.dispose(); U.skyF.value = rt.texture;
}

type Kind = 'paint' | 'deck' | 'tread' | 'lino' | 'gear' | 'wood' | 'hgear' | 'rail' | 'grate' | 'net' | 'hull' | 'mark' | 'glassd';
/** what each is like: whether it has its place in the light picture, how rough, whether rust and damp get at it */
const KIND: Record<Kind, { lit: boolean; rough: number; bump: string; size: number; metal?: number }> = {
  paint: { lit: true, rough: 0.5, bump: 'paintN', size: 2.2 }, deck: { lit: true, rough: 0.62, bump: 'paintN', size: 1.1 }, tread: { lit: true, rough: 0.5, bump: 'treadN', size: 0.9 }, lino: { lit: true, rough: 0.3, bump: '', size: 2 }, gear: { lit: false, rough: 0.55, bump: 'paintN', size: 0.9 }, wood: { lit: false, rough: 0.78, bump: 'planksN', size: 1.15 }, hgear: { lit: false, rough: 0.34, bump: '', size: 1 },
  rail: { lit: false, rough: 0.5, bump: '', size: 0.8 }, grate: { lit: false, rough: 0.6, bump: '', size: 1 }, net: { lit: false, rough: 0.9, bump: '', size: 1 }, hull: { lit: false, rough: 0.5, bump: 'paintN', size: 3 }, mark: { lit: false, rough: 0.55, bump: '', size: 1.3 }, glassd: { lit: false, rough: 0.05, bump: '', size: 1 },
};
const GLOW: Record<string, [number, number, number]> = { lampo: [9, 4.2, 1.2], lampw: [8, 6.8, 5], lampr: [5, 0.25, 0.12], lampc: [5, 6.4, 7.4], screen: [0.25, 1.1, 0.9], ledg: [0.3, 3, 0.9], ledr: [3, 0.25, 0.1], dust: [1, 1, 1] };
const TEX: [keyof typeof U, string, boolean][] = [['wear', 'wear.webp', false], ['rustC', 'rust_c.webp', false], ['planksC', 'planks_c.webp', false], ['planksN', 'planks_n.webp', true], ['paintN', 'paint_n.webp', true], ['treadN', 'tread_n.webp', false], ['clothN', 'cloth_n.webp', false], ['gunD', 'gun_d.webp', true], ['gunN', 'gun_n.webp', true], ['polyN', 'poly_n.webp', true]];
export async function loadMaps(aniso: number, tick: () => void) {
  const L = new THREE.TextureLoader();
  await Promise.all(TEX.map(async ([k, f, high]) => { if (high && LOW.on) return; const t = await L.loadAsync(url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; (U[k] as { value: unknown }).value = t; tick(); }));
}
const made = new Map<string, THREE.Material>();
/** many: for things drawn by the dozen at once, which need a copy of their own (one that changes hands is made ready again at every change) */
export function stuff(name: string, moving = false, many = false): THREE.Material {
  const key = name + (moving ? '|m' : '') + (many ? '|i' : ''); if (made.has(key)) return made.get(key)!;
  let m: THREE.Material;
  if (GLOW[name]) {
    const b = new THREE.MeshBasicMaterial({ color: new THREE.Color(...GLOW[name]) }); if (LOW.on) { const c = b.color, q = Math.max(1, c.r, c.g, c.b) / 1.6; c.multiplyScalar(1 / q); }
    b.onBeforeCompile = (q) => { Object.assign(q.uniforms, { time: U.time, alarm: U.alarm, flick: U.flick }); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;').replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nwP = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;\n#else\nwP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n#endif\n'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time, alarm, flick; varying vec3 wP;').replace('#include <color_fragment>', name === 'lampr' ? 'diffuseColor.rgb *= 1.0 + alarm * 2.2 * step( 0.0, sin( time * 5.5 + floor( wP.z * 0.3 ) ) );' : ['lampc', 'lampw', 'lampo'].includes(name) ? 'float ff = fract( sin( floor( wP.z * 0.5 + wP.x ) * 12.9 + floor( time * 14.0 ) ) * 43758.5 ); diffuseColor.rgb *= 1.0 - flick * step( ff, 0.45 ) * 0.85;' : ''); };
    m = b;
  } else {
    const k = KIND[name as Kind] ?? KIND.gear, two = name === 'net' || name === 'hgear' || name === 'paint' || name === 'grate';
    const side = two ? THREE.DoubleSide : THREE.FrontSide;
    m = patch(LOW.on ? new THREE.MeshBasicMaterial({ color: 0xffffff, side }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: k.rough, metalness: k.metal ?? 0, side, shadowSide: THREE.DoubleSide }), name as Kind, moving, two);
    if (name === 'mark') { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -3; }
  }
  made.set(key, m); return m;
}
/** worked out at the corners, for a small computer: the haze over everything, and the light on whatever is made of small pieces */
const LOWV = /* glsl */ `${SKYL} ${PROBE_} uniform float popOn; varying vec4 vHz; varying vec3 vIr;
void hazeV( vec3 p ) { vec3 d = p - cameraPosition; float l = length( d ); vHz = vec4( skyAt( normalize( vec3( d.x, abs( d.y ) * 0.3 + l * 0.03, d.z ) ), 4.5 ) * 0.9, 1.0 - exp( - max( 0.0, l - 12.0 ) * 0.0016 ) ); }
vec3 lightV( vec3 p, vec3 n ) { vec3 l = grid( p, n ) + ${f3(SUNC.r * SUNK / Math.PI, SUNC.g * SUNK / Math.PI, SUNC.b * SUNK / Math.PI)} * sunV( p + n * 0.4 ) * max( dot( n, ${f3(SUN.x, SUN.y, SUN.z)} ), 0.0 ); if ( popOn > 0.0 ) l += pop( p, n ); return l; }`;
/** three's own sun, with its shadow near by and the baked one far off */
const LIT = THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \]([^;]*)\) : 1\.0;/, (_, a) => `directLight.color *= sunShade( getShadow( directionalShadowMap[ i ]${a}) );`);
function patch<M extends THREE.Material>(m: M, name: Kind, moving: boolean, two: boolean): M {
  const k = KIND[name] ?? KIND.gear, low = LOW.on, lit = k.lit && !moving, bump = k.bump && !low, floor = name === 'deck' || name === 'tread', rusts = !['hgear', 'glassd', 'net', 'mark', 'lino', 'wood'].includes(name);
  const near = moving || name === 'wood';   // (small computers: made of pieces small enough for their light to be worked out at the corners)
  m.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, U);
    q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>\n${low ? LOWV : ''}` + '\nattribute vec2 lm; attribute vec4 tint; varying vec2 vLm; varying vec4 vT; varying vec3 wP, wN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq = vec4( transformed, 1.0 ); vec3 wn = normal;
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq; wn = mat3( instanceMatrix ) * wn;
        #endif
        wP = ( modelMatrix * wq ).xyz; wN = normalize( mat3( modelMatrix ) * wn ); vLm = lm; vT = vec4( tint.rgb * tint.rgb, tint.a ); ${low ? `hazeV( wP ); ${near ? 'vIr = lightV( wP, wN );' : 'vIr = vec3( 0.0 );'}` : ''}`);
    let f = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vLm; varying vec4 vT; varying vec3 wP, wN; uniform sampler2D lmap, lsun, wear, rustC, planksC; ${bump ? `uniform sampler2D ${k.bump};` : ''} uniform float time, wet; uniform vec3 shC;
      ${glsl.sky} ${glsl.noise} ${low ? '' : glsl.haze} ${low && lit ? PROBE_.slice(0, PROBE_.indexOf('vec3 gq(')) + PROBE_.slice(PROBE_.indexOf('vec3 one(')) : low && near ? 'uniform float alarm, flick; ' + PROBE_.slice(PROBE_.indexOf('float inside(')) : glsl.probe} ${low ? 'uniform float popOn; varying vec4 vHz; varying vec3 vIr;' : ''}
      float rusty = 0.0, damp = 0.0, sunB = 1.0; vec3 pk = vec3( 0.5, 0.5, 0.5 );
      float sunShade( float s ) { vec3 d = wP - shC; return mix( s, sunB, smoothstep( ${(NEAR - 5).toFixed(1)}, ${(NEAR - 0.5).toFixed(1)}, length( d ) ) ); }`);
    f = f.replace('#include <map_fragment>', /* glsl */ `
      vec3 gn = normalize( wN ) ${two ? '* ( gl_FrontFacing ? 1.0 : -1.0 )' : ''}, an = abs( gn ); float away = length( wP - cameraPosition );
      ${name === 'grate' ? 'if ( an.y > 0.5 ) { vec2 g = abs( fract( wP.xz * vec2( 18.0, 8.0 ) ) - 0.5 ); if ( max( step( 0.33, g.x ), step( 0.42, g.y ) ) < 0.5 && ( away < 7.0 || hsh( gl_FragCoord.xy ) > smoothstep( 7.0, 22.0, away ) * 0.55 ) ) discard; }' : ''}
      ${name === 'net' ? '{ vec2 g = abs( fract( vec2( wP.x + wP.z, wP.x - wP.z ) * 5.0 ) - 0.5 ); if ( max( g.x, g.y ) < 0.41 ) discard; }' : ''}
      vec2 wu = an.y > an.x && an.y > an.z ? wP.xz : an.x > an.z ? wP.zy : wP.xy;
      vec3 col = vT.rgb; vec3 w1 = texture2D( wear, wu * 0.31 ).rgb; ${low ? 'vec3 w2 = w1;' : 'vec3 w2 = texture2D( wear, wu * vec2( 1.13, 0.87 ) + 0.37 ).rgb;'}
      float big = ${low ? 'texture2D( nz, ( wu * 0.47 + 7.3 ) * 0.03125 ).g' : 'nse( wu * 0.47 + 7.3 ) * 0.6 + nse( wu * 1.9 ) * 0.4'};
      ${name === 'mark' ? 'if ( w1.b * 0.7 + w2.b * 0.45 > 0.86 && away < 60.0 ) discard; col *= 0.75 + 0.4 * w1.r;' : ''}
      ${name === 'wood' ? 'vec2 pw = vec2( wu.y, wu.x ) * 0.87 + floor( wP.yy * 7.4 ) * 0.37; vec3 wd = texture2D( planksC, wu * 0.87 ).rgb; float wl = dot( wd, vec3( 0.34 ) ); col *= 0.35 + 2.3 * wl * wl + 0.5 * wd.r; col *= 0.8 + 0.35 * big; col = mix( col, col * 0.45, smoothstep( 0.62, 0.9, w2.b ) * 0.6 );' : ''}
      ${name === 'lino' ? 'vec2 tl = abs( fract( wP.xz / 0.6 ) - 0.5 ); col *= 0.86 + 0.28 * hsh( floor( wP.xz / 0.6 ) ) * 0.6 + 0.1 * big; col *= 1.0 - 0.35 * smoothstep( 0.49, 0.497, max( tl.x, tl.y ) ); col *= 1.0 - 0.45 * w1.b * w2.b;' : ''}
      ${rusts ? `col *= ${name === 'deck' ? '1.4 * ' : ''}( 0.74 + 0.34 * w1.r + 0.14 * w2.r * big );
      { float run = an.y < 0.5 ? nse( vec2( wu.x * 9.0, wu.y * 0.55 ) ) * 0.36 : 0.12, g1 = an.y < 0.5 ? w1.g * 0.55 + w2.g * 0.25 : w1.b * 0.5 + w2.b * 0.34, k = g1 + big * 0.5 + run, th = 1.64 - vT.a * 0.46; rusty = smoothstep( th, th + 0.17, k ); float halo = smoothstep( th - 0.24, th + 0.1, k );
        vec3 rc = texture2D( rustC, wu * 0.42 ).rgb; rc *= rc; rc = mix( vec3( 0.2, 0.085, 0.036 ) * ( 0.6 + 0.9 * w2.r ), rc, smoothstep( 0.05, 0.3, rc.r - rc.b ) ); col = mix( col, col * vec3( 0.66, 0.46, 0.33 ), halo * 0.62 ); col = mix( col, rc * vec3( 0.62, 0.43, 0.34 ) * ( 0.5 + 0.8 * w2.r ), rusty * 0.92 ); }` : ''}
      ${name === 'deck' ? 'if ( vT.b < vT.r * 0.45 && vT.r > 0.14 && vT.r < 0.2 ) { vec3 pl = texture2D( planksC, wP.zx * 0.38 ).rgb; col = pl * pl * 2.3; rusty = 0.0; } else { vec2 sm = abs( fract( wP.xz / vec2( 2.4, 6.0 ) + vec2( 0.5, 0.0 ) ) - 0.5 ) * vec2( 2.4, 6.0 ); float se = 1.0 - smoothstep( 0.008, 0.022, min( sm.x, sm.y ) ); col *= 1.0 - se * 0.45; float ch = smoothstep( 0.52, 0.8, w1.b * 0.65 + w2.b * 0.5 ); col = mix( col, vec3( 0.052, 0.04, 0.034 ), ch * 0.7 ); }' : ''}
      ${floor ? `if ( an.y > 0.9 ) { float pd = ${low ? 'texture2D( nz, ( wP.xz * 0.27 + 4.0 ) * 0.03125 ).b' : 'nse( wP.xz * 0.27 + 4.0 ) * 0.6 + nse( wP.xz * 0.83 ) * 0.28 + nse( wP.xz * 3.1 ) * 0.12'}; damp = smoothstep( 0.585, 0.615, pd + ( w1.r - 0.5 ) * 0.03 ) * wet * ${name === 'tread' ? '0.9' : '1.0'}; col *= 1.0 - damp * 0.5 - wet * 0.12; }` : ''}
      diffuseColor.rgb = col; ${bump ? `pk = texture2D( ${k.bump}, wu * ${(1 / k.size).toFixed(3)} ).rgb;` : ''}`);
    const baked = lit ? `vec3 baked = texture2D( lmap, vLm ).rgb; baked *= baked * baked * 6.0; ${low ? '' : 'sunB = texture2D( lsun, vLm ).r;'}` : low && near ? 'vec3 baked = vIr;' : `vec3 baked = grid( wP, gn ); sunB = sunV( wP + gn * 0.4 ); ${low ? `baked += ${f3(SUNC.r * SUNK / Math.PI, SUNC.g * SUNK / Math.PI, SUNC.b * SUNK / Math.PI)} * sunB * max( dot( gn, ${f3(SUN.x, SUN.y, SUN.z)} ), 0.0 );` : ''}`;
    const trouble = 'baked *= 1.0 - flick * inside( wP ) * 0.5 * step( fract( sin( floor( time * 14.0 ) ) * 43758.5 ), 0.45 ); baked += alarm * vec3( 0.5, 0.02, 0.01 ) * inside( wP ) * max( 0.0, sin( time * 5.5 + floor( wP.z * 0.3 ) ) );';
    if (low) f = f.replace('#include <opaque_fragment>', `{ ${baked} if ( alarm + flick > 0.004 ) { ${trouble} } vec3 vd = normalize( wP - cameraPosition ); float fr = pow( 1.0 - max( dot( - vd, gn ), 0.0 ), 5.0 );
        ${near ? '' : 'if ( popOn > 0.0 ) baked += pop( wP, gn );'} outgoingLight = diffuseColor.rgb * baked;
        ${floor || name === 'glassd' || name === 'lino' || name === 'hgear' ? `outgoingLight += skyAt( reflect( vd, gn ), 3.0 ) * ( ${floor ? '( 0.03 + 0.8 * fr ) * ( 0.2 + 0.8 * damp )' : '0.04 + 0.7 * fr'} ) * clamp( dot( baked, vec3( 0.6 ) ), 0.03, 1.0 );` : ''}
        outgoingLight = mix( outgoingLight, vHz.rgb, vHz.a ); }
        #include <opaque_fragment>`);
    else {
      f = f.replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * ( 0.8 + 0.5 * w1.r ); roughnessFactor = mix( roughnessFactor, 0.85, rusty ); ${floor ? 'roughnessFactor = mix( roughnessFactor - 0.12 * wet, 0.045, damp );' : ''} roughnessFactor = clamp( roughnessFactor, 0.04, 1.0 );`);
      if (bump) f = f.replace('#include <normal_fragment_maps>', `{ vec2 xy = ( pk.rg * 2.0 - 1.0 ) * ${({ treadN: 1.1, paintN: 0.7, planksN: 1.0 } as Record<string, number>)[k.bump].toFixed(2)} * ( 1.0 + rusty ) * ( 1.0 - damp * 0.93 ); vec3 n = gn; n = an.y > an.x && an.y > an.z ? vec3( n.x + xy.x, n.y, n.z + xy.y ) : an.x > an.z ? vec3( n.x, n.y + xy.y, n.z + xy.x ) : vec3( n.x + xy.x, n.y + xy.y, n.z );
        ${floor ? 'if ( damp > 0.05 ) { vec2 q = wP.xz * 2.1; n.xz += vec2( sin( q.x * 3.0 + time * 1.7 + q.y ), cos( q.y * 2.6 - time * 1.9 + q.x ) ) * 0.012 * damp; }' : ''}
        normal = normalize( ( viewMatrix * vec4( normalize( n ), 0.0 ) ).xyz ); }`);
      f = f.replace('#include <lights_fragment_begin>', `vec3 bn = inverseTransformDirection( normal, viewMatrix ); ${baked} ${trouble}
        ${bump && lit ? 'baked *= clamp( dot( grid( wP, bn ), vec3( 0.34 ) ) / max( 0.004, dot( grid( wP, gn ), vec3( 0.34 ) ) ), 0.55, 1.5 );' : ''}
        ${LIT}
        { irradiance += PI * ( baked + pop( wP, bn ) );
          vec3 rd = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ); float open = clamp( dot( baked, vec3( 0.5 ) ) * 1.5, 0.02, 1.0 );
          vec3 rf = mix( skyAt( rd, roughnessFactor * 7.0 ), grid( wP, rd ), smoothstep( 0.25, 0.75, roughnessFactor ) ) * open; rf = mix( grid( wP, rd ) * 0.9, rf, clamp( rd.y * 4.0 + 0.4, 0.0, 1.0 ) ); radiance += rf + pop( wP, rd ) * 0.3; }`);
      f = f.replace('#include <opaque_fragment>', 'outgoingLight = haze( outgoingLight, wP, cameraPosition );\n#include <opaque_fragment>');
    }
    q.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `lb-${name}${lit ? '' : '-g'}${low ? '-low' : ''}`;
  return m;
}

/** a material made elsewhere (the people's), given this ship's light on top of what it does already */
export const RIM = { value: 1 };
export function relight<M extends THREE.Material>(m: M, rim = 0, gloss = false): M {
  if (m.userData.lb) return m;
  m.userData.lb = true; if (m.transparent) m.forceSinglePass = true;
  const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    if (LOW.on) { for (const k of ['skyF', 'popOn'] as const) s.uniforms[k] = U[k]; }
    for (const k of ['shR', 'shG', 'shB', 'shS', 'flash', 'flashC', 'flash2', 'flash2C', 'fires', 'alarm', 'flick', 'sky', 'skyK', 'tilt'] as const) s.uniforms[k] = U[k]; s.uniforms.rimK = RIM;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP; varying vec3 wN;' + (LOW.on ? '\n' + LOWV : '')).replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nwP = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;\n#else\nwP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n#endif\nwN = inverseTransformDirection( transformedNormal, viewMatrix );' + (LOW.on ? ` hazeV( wP ); vIr = max( lightV( wP, normalize( wN ) )${rim ? ' * 1.3' : ''}, ${rim ? 'vec3( 0.085, 0.092, 0.1 )' : 'vec3( 0.030, 0.033, 0.036 )'} * ( 0.7 + 0.3 * wN.y ) );` : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wP; varying vec3 wN; uniform float rimK;\n${LOW.on ? 'varying vec4 vHz; varying vec3 vIr;' : SKYF_ + HAZE_ + PROBE_}`);
    if (LOW.on) { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', 'irradiance += PI * vIr;\n#include <lights_fragment_maps>').replace('#include <opaque_fragment>', 'outgoingLight = mix( outgoingLight, vHz.rgb, vHz.a );\n#include <opaque_fragment>'); return; }
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `{ vec3 bn = inverseTransformDirection( normal, viewMatrix ); irradiance += PI * ( max( grid( wP, bn ) * 1.15, vec3( 0.030, 0.033, 0.036 ) * ( 0.7 + 0.3 * bn.y ) ) + pop( wP, bn ) );
      #ifdef RE_IndirectSpecular
        vec3 rd = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ), gr_ = grid( wP, rd ); radiance += gr_ * ${gloss ? '0.55' : '0.8'};
        ${gloss ? `{ // steel gives back the sky (or, under a roof, as much light as there is from that side), with the horizon a hard line across it
          float open = clamp( dot( grid( wP, vec3( 0.0, 1.0, 0.0 ) ), vec3( 0.6 ) ) * 3.2, 0.02, 1.0 ), ro = material.roughness; vec3 sk = skyAt( vec3( rd.x, max( rd.y, 0.02 ), rd.z ), ro * 6.0 ); float up = smoothstep( - 0.16 - ro * 0.5, 0.1 + ro * 0.6, rd.y ); radiance += mix( gr_ * 0.5, sk * 1.7 * open, up ); }` : ''} ${rim ? `{ float e = pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 2.6 ); irradiance += rimK * ${rim.toFixed(2)} * e * vec3( 1.5, 1.6, 1.8 ) * ( 0.15 + grid( wP, bn ).g ); }` : ''}
      #endif
      }
      #include <lights_fragment_maps>`).replace('#include <opaque_fragment>', 'outgoingLight = haze( outgoingLight, wP, cameraPosition );\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => key.call(m) + '|lb' + rim + (gloss ? 'g' : '');
  return m;
}

export interface Part { geo: THREE.BufferGeometry; lo: THREE.Vector3; hi: THREE.Vector3 }
export const unzip = (f: string) => fetch(url(f)).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); });
export async function loadShip(name = 'ship'): Promise<Map<string, Part>> {
  const [info, bin] = await Promise.all([fetch(url(name + '.json')).then((r) => r.json()) as Promise<{ parts: Record<string, { n: number; i: number; lo: number[]; hi: number[]; at: number }> }>, unzip(name + '.binz')]), out = new Map<string, Part>();
  for (const [k, e] of Object.entries(info.parts)) {
    const q = new Uint16Array(bin, e.at, e.n * 4), pos = new Float32Array(e.n * 3), g = new THREE.BufferGeometry(), a = e.at + e.n * 8, b = a + e.n * 4, c = b + e.n * 4, d = c + e.n * 4;
    for (let i = 0; i < e.n; i++) for (let r = 0; r < 3; r++) pos[i * 3 + r] = e.lo[r] + (q[i * 4 + r] / 65535) * (e.hi[r] - e.lo[r]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin.slice(a, b)), 4, true)); g.setAttribute('lm', new THREE.BufferAttribute(new Uint16Array(bin.slice(b, c)), 2, true)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(bin.slice(c, d)), 4, true));
    const idx = new Uint32Array(bin.slice(d, d + e.i * 4)); g.setIndex(new THREE.BufferAttribute(e.n < 65536 ? new Uint16Array(idx) : idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    out.set(k, { geo: g, lo: new THREE.Vector3(...e.lo), hi: new THREE.Vector3(...e.hi) });
  }
  return out;
}
/** the guns, sights and hands (blend/guns.py) */
export async function loadArms(name: string): Promise<Map<string, Part>> {
  const [info, bin] = await Promise.all([fetch(url(name + '.json')).then((r) => r.json()), unzip(name + '.binz')]) as [Record<string, Packed>, ArrayBuffer]; return shapes(info, bin);
}
interface Packed { n: number; i: number; wide: boolean; lo: number[]; hi: number[]; p: number; nor: number; c: number; r: number; idx: number }
/** the crew for a small computer (tools/lastbird/lite.mjs): each gun with its sight in one light piece, and shorter lists of triangles for the people */
export async function loadCrew(): Promise<{ guns: Map<string, Part>; people: Map<string, { verts: number; near: Uint16Array; far: Uint16Array }> }> {
  const [info, bin] = await Promise.all([fetch(url('crew_low.json')).then((r) => r.json()), unzip('crew_low.binz')]) as [{ guns: Record<string, Packed>; people: Record<string, { verts: number; near: [number, number]; far: [number, number] }> }, ArrayBuffer];
  return { guns: shapes(info.guns, bin), people: new Map(Object.entries(info.people).map(([k, q]) => [k, { verts: q.verts, near: new Uint16Array(bin, ...q.near), far: new Uint16Array(bin, ...q.far) }])) };
}
function shapes(info: Record<string, Packed>, bin: ArrayBuffer): Map<string, Part> {
  const out = new Map<string, Part>();
  for (const [k, q] of Object.entries(info)) {
    const p = new Uint16Array(bin, q.p, q.n * 4), pos = new Float32Array(q.n * 3), c = new Uint8Array(bin, q.c, q.n * 4), col = new Float32Array(q.n * 3), shade = new Uint8Array(q.n);
    for (let i = 0; i < q.n; i++) for (let r = 0; r < 3; r++) { pos[i * 3 + r] = q.lo[r] + (p[i * 4 + r] / 65535) * (q.hi[r] - q.lo[r]); col[i * 3 + r] = (c[i * 4 + r] / 255) ** 2; } for (let i = 0; i < q.n; i++) shade[i] = c[i * 4 + 3];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, q.nor, q.n * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('ao', new THREE.BufferAttribute(shade, 1, true)); g.setAttribute('rm', new THREE.BufferAttribute(new Uint8Array(bin, q.r, q.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(q.wide ? new Uint32Array(bin, q.idx, q.i) : new Uint16Array(bin, q.idx, q.i), 1)); out.set(k, { geo: g, lo: new THREE.Vector3(...q.lo), hi: new THREE.Vector3(...q.hi) });
  }
  return out;
}
/** in one's own hands: seen through a narrower lens than the world, and never cut by a wall */
export const OWN = { proj: { value: new THREE.Matrix4() } };
/** the gun in one's own hands, good to a hand's breadth from the eye: coated metal rubbed bare on its edges, moulded polymer, oiled steel, laminated wood. What each part is, where its edges are and how deep it sits come with the shape (blend/finish.py) */
export function gunMat(): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { kpProj: OWN.proj, gunD: U.gunD, gunN: U.gunN, polyN: U.polyN });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rm; attribute float ao; varying vec4 vRm; varying vec3 oP, oN; varying float vAo; uniform mat4 kpProj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm; oP = position; oN = normal; vAo = ao;')
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = kpProj * mvPosition; gl_Position.z = mix( - gl_Position.w, gl_Position.z, 0.06 );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vRm; varying vec3 oP, oN; varying float vAo; uniform sampler2D gunD, gunN, polyN; uniform mat3 normalMatrix;
      vec3 tri( sampler2D t, vec3 w, float k ) { return texture2D( t, oP.zy * k ).rgb * w.x + texture2D( t, oP.zx * k + 0.37 ).rgb * w.y + texture2D( t, oP.xy * k + 0.71 ).rgb * w.z; }
      vec3 bump( sampler2D t, vec3 w, float k ) { vec2 a = texture2D( t, oP.zy * k ).rg * 2.0 - 1.0, b = texture2D( t, oP.zx * k + 0.37 ).rg * 2.0 - 1.0, c = texture2D( t, oP.xy * k + 0.71 ).rg * 2.0 - 1.0; return vec3( 0.0, a.y, a.x ) * w.x + vec3( b.y, 0.0, b.x ) * w.y + vec3( c.x, c.y, 0.0 ) * w.z; }`)
      .replace('#include <map_fragment>', `vec3 tw = pow( abs( normalize( oN ) ), vec3( 8.0 ) ); tw /= tw.x + tw.y + tw.z; vec3 d1 = tri( gunD, tw, 5.3 ), d2 = tri( gunD, tw, 15.7 ); float what = floor( vRm.w * 10.0 + 0.5 ), bare = 0.0, rgh = vRm.x, met = vRm.y, ed = vRm.z, rub = d1.g * 0.55 + d2.g * 0.3 + d2.b * 0.15, sc = max( d1.r, d2.r * 0.6 );`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 c = diffuseColor.rgb; float deep = 1.0 - vAo, smear = d1.g - 0.5;
          if ( what < 0.5 ) { // a coat on metal: rubbed through on the edges, scratched here and there
            bare = ed * smoothstep( 0.5, 0.69, rub ) * smoothstep( 0.35, 0.85, vAo ) * 0.85; bare = max( bare, smoothstep( 0.62, 0.95, sc ) * 0.55 * vAo ); c *= 0.86 + 0.5 * d1.g; c += ( sc * 0.03 + ed * 0.05 ) * ( 0.4 + d2.g ); rgh += smear * 0.42 - sc * 0.1; c = mix( c, vec3( 0.5, 0.49, 0.47 ), bare ); rgh = mix( rgh, 0.3, bare ); met = mix( met, 1.0, bare );
          } else if ( what < 1.5 ) { c *= 0.84 + 0.4 * d1.g; c = mix( c, c * 1.9 + 0.012, ed * smoothstep( 0.4, 0.62, rub ) * 0.7 ); c += sc * 0.022; rgh += smear * 0.3 - ed * 0.14; }
          else if ( what < 2.5 ) { float g = texture2D( gunD, vec2( oP.z * 2.2, oP.y * 11.0 + oP.x * 7.0 ) ).b, h = texture2D( gunD, vec2( oP.z * 0.9, oP.y * 3.1 + oP.x * 2.0 ) ).g, ply = smoothstep( 0.25, 0.75, 0.5 + 0.5 * sin( ( oP.y * 0.92 + oP.x * 0.3 + h * 0.011 + oP.z * 0.012 ) * 2300.0 ) ); c = diffuse * mix( vec3( 0.062, 0.015, 0.0045 ), vec3( 0.235, 0.073, 0.02 ), 0.28 + 0.44 * ply ) * ( 0.3 + 1.3 * g ) * ( 0.55 + 0.95 * h ) * ( 0.45 + 0.55 * vAo ); c = mix( c, vec3( 0.34, 0.17, 0.075 ), ed * smoothstep( 0.44, 0.62, rub ) * 0.6 ); c += sc * 0.05; rgh = 0.34 + smear * 0.35 + ed * 0.2; }
          else if ( what < 3.5 ) { c *= 0.8 + 0.5 * d1.g; rgh = 0.86 - 0.1 * d1.g; }
          else if ( what < 5.5 ) { c *= 0.78 + 0.34 * d1.g; c *= 1.0 - 0.3 * smoothstep( 0.3, 0.9, d2.r ); rgh += smear * 0.3 + 0.05; met = 1.0; }
          float dust = clamp( deep * ( 0.15 + 0.9 * d1.g ) * 0.75, 0.0, 0.5 ); c = mix( c, vec3( 0.085, 0.075, 0.06 ), dust * 0.55 ); rgh = mix( rgh, 0.95, dust ); met *= 1.0 - dust; diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( rgh, 0.16, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp( met, 0.0, 1.0 );')
      .replace('#include <normal_fragment_maps>', `{ vec3 b = what > 0.5 && what < 1.5 ? bump( polyN, tw, 21.0 ) * 0.34 : bump( gunN, tw, 9.0 ) * ( what < 0.5 ? 0.3 : what < 2.5 ? 0.12 : 0.2 ); normal = normalize( normal + normalMatrix * b * ( 1.0 - bare * 0.6 ) ); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.35 + 0.65 * vAo; reflectedLight.indirectSpecular *= vAo * vAo; reflectedLight.directSpecular *= 0.3 + 0.7 * vAo;');
  };
  m.customProgramCacheKey = () => 'lb-gun'; return relight(m, 0, true);
}
/** steel and polymer, or (cloth) gloves and sleeves, with a grain of their own close to */
export function armMat(own: boolean, cloth = false): THREE.Material {
  if (own && !cloth && !LOW.on) return gunMat();
  const low = LOW.on, m = low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { kpProj: OWN.proj, wear: U.wear, clothN: U.clothN });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 rm; varying vec3 vRm, oP, oN; ${own ? 'uniform mat4 kpProj;' : ''}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm.xyz; oP = position; oN = normal;');
    if (own) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = kpProj * mvPosition; gl_Position.z = mix( - gl_Position.w, gl_Position.z, 0.06 );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRm, oP, oN; uniform sampler2D wear, clothN;' + (cloth ? ' float h3( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); } float vn( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); } float fold( vec3 p ) { return vn( p * vec3( 20.0, 20.0, 62.0 ) + vn( p * 30.0 ) * 1.6 ) * 0.7 + vn( p * vec3( 45.0, 45.0, 120.0 ) ) * 0.3; }' : ''))
      .replace('#include <map_fragment>', `vec3 oa = abs( normalize( oN ) ); vec2 ou = oa.y > oa.x && oa.y > oa.z ? oP.xz : oa.x > oa.z ? oP.zy : oP.xy; ${cloth ? 'vec3 cn = texture2D( clothN, ou * 15.0 ).rgb; float gr = cn.b; if ( diffuseColor.b > diffuseColor.r * 1.28 ) { float a = vn( oP * vec3( 46.0, 62.0, 34.0 ) ) + 0.42 * vn( oP * 118.0 ), b = vn( oP * vec3( 58.0, 50.0, 40.0 ) + 19.0 ) + 0.42 * vn( oP * 131.0 + 7.0 ); vec3 k = vec3( 0.062, 0.071, 0.078 ); k = mix( k, vec3( 0.118, 0.127, 0.124 ), smoothstep( 0.74, 0.78, a ) ); k = mix( k, vec3( 0.026, 0.031, 0.038 ), smoothstep( 0.8, 0.84, b ) ); k = mix( k, vec3( 0.165, 0.168, 0.15 ), smoothstep( 1.0, 1.03, a ) ); diffuseColor.rgb = k * ( 0.8 + 0.5 * fold( oP ) ); } diffuseColor.rgb *= 0.6 + 0.8 * cn.b;' : 'vec3 gw = texture2D( wear, ou * 5.0 ).rgb, gx = texture2D( wear, ou.yx * 23.0 ).rgb; float gr = gw.r; diffuseColor.rgb *= 1.15 + 0.4 * gw.r + 0.2 * gx.r; ' + `diffuseColor.rgb *= mix( ${own ? '1.5' : '1.0'}, ${low ? '0.5' : '1.0'}, step( 0.5, vRm.y ) ); diffuseColor.rgb += smoothstep( 0.8, 1.0, gx.g * 0.6 + gw.b * 0.5 ) * 0.03;`}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp( vRm.x * ( 0.66 + 0.5 * gr ), 0.14, 1.0 ); `).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y * 0.85;');
    if (cloth && !low) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '{ vec2 xy = ( cn.rg * 2.0 - 1.0 ) * 0.7; vec3 tx = oa.y > oa.x && oa.y > oa.z ? vec3( xy.x, 0.0, xy.y ) : oa.x > oa.z ? vec3( 0.0, xy.y, xy.x ) : vec3( xy, 0.0 ); if ( length( vRm ) > - 1.0 ) { float e = 0.0011, f0 = fold( oP ); vec3 g = vec3( fold( oP + vec3( e, 0, 0 ) ), fold( oP + vec3( 0, e, 0 ) ), fold( oP + vec3( 0, 0, e ) ) ) - f0; tx -= g / e * 0.0052; } normal = normalize( normal + normalMatrix * tx * 0.6 ); }').replace('uniform sampler2D wear, clothN;', 'uniform sampler2D wear, clothN; uniform mat3 normalMatrix;');
  };
  m.customProgramCacheKey = () => (own ? 'lb-own' : 'lb-arm') + (low ? '-low' : '') + (cloth ? '-cl' : '');
  return relight(m, 0, !cloth);
}
