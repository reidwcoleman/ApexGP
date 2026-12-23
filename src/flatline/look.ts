import * as THREE from 'three';
import { GRID, POOL } from './level.ts';

/**
 * Surfaces. The place's own light was worked out in Blender: a picture of it (light.webp) for what stands still, and a grid
 * of points for whatever moves. High adds the sun on top, with its shadows, and what the wet floor gives back; low (for
 * Chromebooks) has the sun in the picture already and works nothing out.
 */
const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'flatline/';
export const url = (f: string) => BASE + f;
export const LOW = { on: false };
export const SUN = new THREE.Vector3(0.35, 0.21, 0.9).normalize();
export const SUNC = new THREE.Color(1, 0.47, 0.2);
const v3 = (g: typeof GRID) => `vec3( ${g.x.toFixed(3)}, ${g.y.toFixed(3)}, ${g.z.toFixed(3)} )`;

/** everything the shaders share */
export const U = {
  shR: { value: null as THREE.Data3DTexture | null }, shG: { value: null as THREE.Data3DTexture | null }, shB: { value: null as THREE.Data3DTexture | null },
  lmap: { value: null as THREE.Texture | null }, lmapK: { value: 6 },
  sky: { value: null as THREE.Texture | null }, skyK: { value: 14 },
  mir: { value: null as THREE.Texture | null }, mirOn: { value: 0 }, res: { value: new THREE.Vector2(1, 1) },
  time: { value: 0 }, beat: { value: 0 }, flash: { value: new THREE.Vector4(0, 0, 0, 0) }, flashC: { value: new THREE.Color() },
};
let sh: Float32Array | null = null;
export function setProbes(buf: ArrayBuffer) {
  const h = new Uint16Array(buf), n = GRID.nx * GRID.ny * GRID.nz;
  sh = new Float32Array(n * 3);
  [U.shR, U.shG, U.shB].forEach((u, c) => {
    const a = new Uint16Array(n * 4);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) a[i * 4 + k] = h[i * 12 + c * 4 + k]; sh![i * 3 + c] = THREE.DataUtils.fromHalfFloat(h[i * 12 + c * 4]); }
    const t = new THREE.Data3DTexture(a, GRID.nx, GRID.ny, GRID.nz);
    Object.assign(t, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    u.value = t;
  });
}
/** how bright it is about a spot */
export function level(p: { x: number; y: number; z: number }) {
  if (!sh) return 0.3;
  const f = (v: number, g: number, n: number) => Math.min(n - 1, Math.max(0, Math.round((v - g) / GRID.gap)));
  const i = ((f(p.z, GRID.z, GRID.nz) * GRID.ny + f(p.y, GRID.y, GRID.ny)) * GRID.nx + f(p.x, GRID.x, GRID.nx)) * 3;
  return sh[i] * 0.3 + sh[i + 1] * 0.55 + sh[i + 2] * 0.15;
}

export const SKYF = /* glsl */ `
uniform sampler2D sky; uniform float skyK;
vec3 skyAt( vec3 d, float lod ) {
  vec2 q = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, 0.0, 1.0 ) ) * 0.63661977 );
  q.y = clamp( q.y, 0.004, 0.996 );
  vec3 c = textureLod( sky, q, lod ).rgb; c *= c * skyK;
  return mix( c, vec3( 0.11, 0.035, 0.02 ), smoothstep( 0.0, -0.25, d.y ) );
}`;
const PROBE = /* glsl */ `
uniform highp sampler3D shR, shG, shB;
vec3 grid( vec3 p, vec3 n ) {
  vec3 q = ( ( p + n * 0.25 - ${v3(GRID)} ) / ${GRID.gap.toFixed(2)} + 0.5 ) / vec3( ${GRID.nx}.0, ${GRID.ny}.0, ${GRID.nz}.0 );
  vec4 r = texture( shR, q ), g = texture( shG, q ), b = texture( shB, q );
  vec3 a = vec3( r.x, g.x, b.x );
  return max( a + vec3( dot( r.yzw, n ), dot( g.yzw, n ), dot( b.yzw, n ) ), a * 0.15 );
}
// a gun going off, or a blast: one light that comes and goes, for nothing
uniform vec4 flash; uniform vec3 flashC;
vec3 pop( vec3 p, vec3 n ) { vec3 d = flash.xyz - p; float l = dot( d, d ); return flashC * flash.w * ( 0.35 + 0.65 * max( dot( n, d / sqrt( l + 0.01 ) ), 0.0 ) ) / ( 1.0 + l * 0.55 ); }`;

interface Stuff { tex?: string; size?: number; mean?: number[]; col: [number, number, number]; rough: number; metal?: number; vary?: number; bump?: number; floor?: number; /** its own light */ glow?: [number, number, number]; two?: boolean }
const T: Record<string, { size: number; mean: number[] }> = { slab: { size: 3.4, mean: [0.2421, 0.2011, 0.1612] }, marble: { size: 4.2, mean: [0.1651, 0.1215, 0.0916] }, stone: { size: 2.6, mean: [0.428, 0.4332, 0.4816] }, conc: { size: 3, mean: [0.0932, 0.0942, 0.089] }, wood: { size: 1.6, mean: [0.0876, 0.069, 0.0499] }, planks: { size: 2.6, mean: [0.0558, 0.0331, 0.0261] }, metal: { size: 1.8, mean: [0.0498, 0.0739, 0.0342] }, cloth: { size: 0.8, mean: [0.286, 0.4091, 0.6148] }, plaster: { size: 2.4, mean: [0.4071, 0.366, 0.3509] }, mosaic: { size: 1.3, mean: [0.2766, 0.2341, 0.181] } };
/** floor: how much of a mirror it is, wet or polished */
const STUFF: Record<string, Stuff> = {
  slab: { tex: 'slab', col: [0.1, 0.085, 0.075], rough: 0.62, vary: 0.35, floor: 1 }, marble: { tex: 'marble', col: [0.165, 0.12, 0.09], rough: 0.14, vary: 0, bump: 0.15, floor: 2 },
  mosaic: { tex: 'mosaic', col: [0.12, 0.34, 0.36], rough: 0.4 }, white: { tex: 'plaster', col: [0.42, 0.38, 0.36], rough: 0.75, vary: 0.25 }, dark: { col: [0.03, 0.03, 0.034], rough: 0.42, metal: 0.4 },
  stone: { tex: 'stone', col: [0.045, 0.042, 0.048], rough: 0.2, bump: 0.2 }, conc: { tex: 'conc', col: [0.2, 0.19, 0.18], rough: 0.8, vary: 0.3 }, felt: { tex: 'conc', col: [0.055, 0.055, 0.058], rough: 0.9, vary: 0.4 },
  pad: { tex: 'conc', col: [0.07, 0.07, 0.075], rough: 0.7, vary: 0.35 }, line: { tex: 'conc', col: [0.75, 0.68, 0.5], rough: 0.7 }, wood: { tex: 'wood', col: [0.13, 0.07, 0.04], rough: 0.5 }, planks: { tex: 'planks', col: [0.12, 0.07, 0.045], rough: 0.8 },
  brass: { col: [0.78, 0.5, 0.2], rough: 0.26, metal: 1 }, leather: { tex: 'cloth', col: [0.17, 0.012, 0.014], rough: 0.38, bump: 0.3 }, steel: { col: [0.42, 0.42, 0.44], rough: 0.4, metal: 0.8 }, rubber: { col: [0.02, 0.02, 0.02], rough: 0.6 },
  canvas: { tex: 'cloth', col: [0.55, 0.5, 0.44], rough: 0.95 }, drape: { tex: 'cloth', col: [0.55, 0.48, 0.42], rough: 0.95, two: true }, earth: { col: [0.03, 0.022, 0.015], rough: 1 }, paint: { tex: 'metal', col: [0.3, 0.045, 0.03], rough: 0.55 },
  leaf: { col: [0.035, 0.075, 0.022], rough: 0.7, two: true }, blade: { col: [0.24, 0.17, 0.06], rough: 0.8, two: true }, tiledark: { col: [0.02, 0.02, 0.02], rough: 0.12 }, bottle: { col: [0.24, 0.09, 0.02], rough: 0.08 }, heli: { col: [0.025, 0.026, 0.03], rough: 0.25, metal: 0.3 }, canopy: { col: [0.01, 0.01, 0.012], rough: 0.05 },
  glow: { col: [0, 0, 0], rough: 1, glow: [9, 5, 2.2] }, lamp: { col: [0, 0, 0], rough: 1, glow: [7, 6, 4.9] }, amber: { col: [0, 0, 0], rough: 1, glow: [2.3, 0.95, 0.22] }, neon: { col: [0, 0, 0], rough: 1, glow: [2.2, 0.015, 0.16] }, neonred: { col: [0, 0, 0], rough: 1, glow: [2.6, 0.015, 0.2] }, aqua: { col: [0, 0, 0], rough: 1, glow: [0.25, 3.4, 4.2] }, tilelight: { col: [0, 0, 0], rough: 1, glow: [0.9, 0.0, 0.012] }, fire: { col: [0, 0, 0], rough: 1, glow: [15, 5.4, 1.1] },
};
const maps = new Map<string, { c: THREE.Texture; n: THREE.Texture | null }>();
export async function loadMaps(aniso: number, tick: () => void) {
  const L = new THREE.TextureLoader();
  const get = async (f: string) => { const t = await L.loadAsync(url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; tick(); return t; };
  await Promise.all(Object.keys(T).map(async (k) => { const [c, n] = await Promise.all([get(`${k}_c.webp`), LOW.on ? null : get(`${k}_n.webp`)]); maps.set(k, { c, n }); }));
}
const made = new Map<string, THREE.Material>();
/** a surface by name. moving: it takes its light from the grid whatever it says about itself */
export function stuff(name: string, moving = false): THREE.Material {
  const key = name + (moving ? '|m' : '');
  if (made.has(key)) return made.get(key)!;
  const s = STUFF[name] ?? STUFF.dark, side = s.two ? THREE.DoubleSide : THREE.FrontSide;
  let m: THREE.Material;
  if (s.glow) {
    const b = new THREE.MeshBasicMaterial({ color: new THREE.Color(...s.glow), side });
    if (name === 'neonred' || name === 'tilelight' || name === 'neon') b.onBeforeCompile = (q) => { q.uniforms.beat = U.beat; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float beat;').replace('#include <color_fragment>', `diffuseColor.rgb *= ${name === 'tilelight' ? '0.5 + beat * 1.6' : '0.86 + beat * 0.3'};`); };
    m = b;
  } else m = patch(LOW.on ? new THREE.MeshBasicMaterial({ color: new THREE.Color(...s.col), side }) : new THREE.MeshStandardMaterial({ color: new THREE.Color(...s.col), roughness: s.rough, metalness: s.metal ?? 0, side, ...(side === THREE.FrontSide ? { shadowSide: THREE.DoubleSide } : {}) }), s, name, moving);
  made.set(key, m);
  return m;
}
function patch<M extends THREE.Material>(m: M, s: Stuff, name: string, moving: boolean): M {
  const low = LOW.on, tex = s.tex ? maps.get(s.tex)! : null, t = s.tex ? T[s.tex] : null, bump = !!tex?.n && !low, floor = s.floor ?? 0, grid = moving || name === 'leaf' || name === 'blade' || name === 'drape';
  m.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, U);
    if (tex) Object.assign(q.uniforms, { tC: { value: tex.c }, tN: { value: tex.n } });
    const sway = name === 'blade' || name === 'leaf' || name === 'drape';
    q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 lm; varying vec2 vLm; varying vec3 wP; varying vec3 wN; ${sway ? 'uniform float time;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLm = lm; ${sway ? `{ float k = max( 0.0, position.y ${name === 'drape' ? '* -1.0 + 2.6' : '- 0.5'} ); transformed.x += sin( time * 1.7 + position.x * 1.3 + position.z * 0.7 ) * 0.07 * k; transformed.z += sin( time * 2.3 + position.z * 1.9 ) * 0.04 * k; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq = vec4( transformed, 1.0 ); vec3 wn = normal;
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq; wn = mat3( instanceMatrix ) * wn;
        #endif
        wP = ( modelMatrix * wq ).xyz; wN = normalize( mat3( modelMatrix ) * wn );`);
    let f = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vLm; varying vec3 wP; varying vec3 wN; uniform sampler2D lmap, mir; uniform float lmapK, mirOn, time; uniform vec2 res; ${tex ? 'uniform sampler2D tC, tN;' : ''}
      ${PROBE} ${SKYF}
      float hsh( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      float nse( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hsh( i ), hsh( i + vec2( 1, 0 ) ), f.x ), mix( hsh( i + vec2( 0, 1 ) ), hsh( i + 1.0 ), f.x ), f.y ); }
      vec3 baked; float wet = 0.0; vec3 pk = vec3( 0.5, 0.5, 0.5 );`);
    // colour, by where it is
    f = f.replace('#include <map_fragment>', `
      vec3 gn = normalize( wN ) ${side(s) ? '* ( gl_FrontFacing ? 1.0 : -1.0 )' : ''}, an = abs( gn );
      vec2 tu = ( an.y > an.x && an.y > an.z ? wP.xz : an.x > an.z ? wP.zy : wP.xy ) * ${(1 / (t?.size ?? 1)).toFixed(4)};
      ${tex ? `vec3 tc = texture2D( tC, tu ).rgb; tc = pow( tc, vec3( 2.2 ) ); diffuseColor.rgb *= tc / vec3( ${t!.mean.map((v) => v.toFixed(4)).join(', ')} ); ${bump ? 'pk = texture2D( tN, tu ).rgb;' : ''}` : ''}
      ${s.vary ? `{ float vr = nse( wP.xz * 0.31 + wP.y * 0.4 ) * 0.6 + nse( wP.xz * 1.3 + wP.yy ) * 0.4; diffuseColor.rgb *= 1.0 + ${s.vary.toFixed(2)} * ( vr * 2.0 - 1.0 ); }` : ''}
      ${name === 'leaf' ? 'diffuseColor.rgb *= 0.6 + 0.8 * hsh( floor( wP.xz * 23.0 ) + floor( wP.y * 19.0 ) );' : ''}${name === 'blade' ? 'diffuseColor.rgb *= smoothstep( 0.35, 1.15, wP.y ) * 1.3 + 0.12;' : ''}
      ${name === 'mosaic' ? 'if ( wP.y < -0.12 ) { vec2 cq = wP.xz * 1.7 + wP.y; float ca = 0.0; for ( int i = 0; i < 3; i ++ ) { cq += vec2( sin( cq.y * 1.4 + time * 0.9 ), cos( cq.x * 1.3 - time * 0.8 ) ); ca += abs( sin( cq.x + cq.y ) ); } diffuseColor.rgb *= 0.6 + 2.6 * pow( 1.0 - ca / 3.0, 3.0 ); }' : ''}
      // puddles left by the rain: where the deck lies a little lower
      ${floor === 1 ? 'if ( an.y > 0.9 ) { float pd = nse( wP.xz * 0.23 + 4.0 ) * 0.62 + nse( wP.xz * 0.71 ) * 0.28 + nse( wP.xz * 2.9 ) * 0.1; wet = smoothstep( 0.45, 0.6, pd ); diffuseColor.rgb *= 1.0 - wet * 0.5; }' : ''}`);
    const bakedAt = grid ? 'baked = grid( wP, wN0 );' : `if ( vLm.x > 0.99995 ) baked = grid( wP, wN0 ); else { baked = texture2D( lmap, vLm ).rgb; baked *= baked * lmapK; }`;
    if (low) {
      f = f.replace('#include <opaque_fragment>', `
        { vec3 wN0 = gn; ${bakedAt}
        vec3 vd = normalize( wP - cameraPosition ); float fr = pow( 1.0 - max( dot( - vd, gn ), 0.0 ), 5.0 );
        outgoingLight = diffuseColor.rgb * ( baked + pop( wP, gn ) );
        ${s.metal ? 'outgoingLight *= 1.6;' : ''}
        ${s.rough < 0.5 || floor ? `vec3 rd = reflect( vd, gn ); outgoingLight += skyAt( rd, 3.0 ) * ${s.metal && s.metal > 0.7 ? 'diffuseColor.rgb * 0.6' : floor === 1 ? '( 0.03 + 0.7 * fr ) * ( 0.25 + 0.75 * wet )' : '( 0.03 + 0.6 * fr )'} * clamp( dot( baked, vec3( 0.6 ) ), 0.05, 1.0 );` : ''} }
        #include <opaque_fragment>`);
    } else {
      f = f.replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness ${bump ? '* ( 0.55 + pk.b * 0.9 )' : ''}; roughnessFactor = mix( clamp( roughnessFactor, 0.05, 1.0 ), 0.05, wet );`);
      if (bump) f = f.replace('#include <normal_fragment_maps>', `{ vec2 xy = ( pk.rg * 2.0 - 1.0 ) * ${(s.bump ?? 1).toFixed(2)} * ( 1.0 - wet * 0.94 ); vec3 n = gn;
        n = an.y > an.x && an.y > an.z ? vec3( n.x + xy.x, n.y, n.z + xy.y ) : an.x > an.z ? vec3( n.x, n.y + xy.y, n.z + xy.x ) : vec3( n.x + xy.x, n.y + xy.y, n.z );
        normal = normalize( ( viewMatrix * vec4( normalize( n ), 0.0 ) ).xyz ); }`);
      f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        { vec3 wN0 = gn, bn = inverseTransformDirection( normal, viewMatrix ); ${bakedAt}
          ${bump && !grid ? 'baked *= clamp( dot( grid( wP, bn ), vec3( 0.34 ) ) / max( 0.002, dot( grid( wP, gn ), vec3( 0.34 ) ) ), 0.5, 1.6 );' : ''}
          irradiance += PI * ( baked + pop( wP, bn ) );
          // what it gives back: the sky, as much of it as can be seen from here (which the light that got here tells)
          vec3 rd = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix );
          float open = clamp( dot( baked, vec3( 0.55 ) ) * 1.6, 0.03, 1.0 );
          vec3 rf = mix( skyAt( rd, roughnessFactor * 7.0 ), grid( wP, rd ), smoothstep( 0.2, 0.75, roughnessFactor ) ) * open;
          rf = mix( grid( wP, rd ) * 0.9, rf, clamp( rd.y * 4.0 + 0.4, 0.0, 1.0 ) );
          ${floor ? 'if ( mirOn > 0.5 && an.y > 0.9 && wP.y < 0.01 ) { vec2 mu = gl_FragCoord.xy / res; mu.x = 1.0 - mu.x; mu += ( bn.xz - gn.xz ) * vec2( 0.10, 0.16 ); rf = textureLod( mir, mu, roughnessFactor * 7.5 ).rgb; }' : ''}
          radiance += rf; }`);
    }
    q.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `fl-${name}${grid ? '-g' : ''}${low ? '-low' : ''}`;
  return m;
}
const side = (s: Stuff) => !!s.two;

/** a material made elsewhere (the people's), given this place's light on top of what it does already. rim: an edge of red, so
 *  that a dark suit stands out against a dark wall */
export const RIM = { value: 1 };
export function relight<M extends THREE.Material>(m: M, rim = 0): M {
  if (m.userData.fl) return m;
  m.userData.fl = true;
  if (m.transparent) m.forceSinglePass = true;
  const was = m.onBeforeCompile, key = m.customProgramCacheKey, glint = m as unknown as { envMapIntensity?: number };
  void glint;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    Object.assign(s.uniforms, { shR: U.shR, shG: U.shG, shB: U.shB, flash: U.flash, flashC: U.flashC, rimK: RIM });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP; varying vec3 wN;').replace('#include <project_vertex>', '#include <project_vertex>\nwP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; wN = inverseTransformDirection( transformedNormal, viewMatrix );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wP; varying vec3 wN; uniform float rimK;\n${PROBE}`);
    const rimLine = rim ? `{ float e = pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 2.6 ); irradiance += rimK * ${rim.toFixed(2)} * e * vec3( 5.0, 0.7, 0.45 ); radiance += rimK * ${rim.toFixed(2)} * e * vec3( 1.7, 0.16, 0.1 ); }` : '';
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `{ vec3 bn = inverseTransformDirection( normal, viewMatrix ); irradiance += PI * ( grid( wP, bn ) * 1.25 + pop( wP, bn ) );
      #ifdef RE_IndirectSpecular
        radiance += grid( wP, inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ) ) * 0.8; ${rimLine}
      #endif
      }
      #include <lights_fragment_maps>`);
    if (!s.fragmentShader.includes('RE_IndirectSpecular') ) s.fragmentShader = s.fragmentShader.replace('radiance +=', '// radiance +=');
  };
  m.customProgramCacheKey = () => key.call(m) + '|fl' + rim;
  return m;
}

export interface Part { geo: THREE.BufferGeometry; lo: THREE.Vector3; hi: THREE.Vector3 }
const unzip = (f: string) => fetch(url(f)).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); });
export async function loadArena(): Promise<Map<string, Part>> {
  const [info, bin] = await Promise.all([fetch(url('arena.json')).then((r) => r.json()) as Promise<{ parts: Record<string, { n: number; i: number; lo: number[]; hi: number[]; at: number }> }>, unzip('arena.binz')]);
  const out = new Map<string, Part>();
  for (const [k, e] of Object.entries(info.parts)) {
    const q = new Uint16Array(bin.slice(e.at, e.at + e.n * 8)), pos = new Float32Array(e.n * 3), g = new THREE.BufferGeometry(), a = e.at + e.n * 8, b = a + e.n * 4, c = b + e.n * 4;
    for (let i = 0; i < e.n; i++) for (let r = 0; r < 3; r++) pos[i * 3 + r] = e.lo[r] + (q[i * 4 + r] / 65535) * (e.hi[r] - e.lo[r]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin.slice(a, b)), 4, true));
    g.setAttribute('lm', new THREE.BufferAttribute(new Uint16Array(bin.slice(b, c)), 2, true));
    const idx = new Uint32Array(bin.slice(c, c + e.i * 4));
    g.setIndex(new THREE.BufferAttribute(e.n < 65536 ? new Uint16Array(idx) : idx, 1));
    out.set(k, { geo: g, lo: new THREE.Vector3(...e.lo), hi: new THREE.Vector3(...e.hi) });
  }
  return out;
}
/** Kickplate's guns, hands and armour (made in Blender for it): the same files, read for this place's light */
export async function loadArms(name: string): Promise<Map<string, Part>> {
  const base = BASE.replace('flatline/', 'kickplate/');
  const [info, bin] = await Promise.all([fetch(base + name + '.json').then((r) => r.json()), fetch(base + name + '.binz').then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]) as [Record<string, { n: number; i: number; wide: boolean; lo: number[]; hi: number[]; p: number; nor: number; c: number; r: number; idx: number }>, ArrayBuffer];
  const out = new Map<string, Part>();
  for (const [k, q] of Object.entries(info)) {
    const p = new Uint16Array(bin, q.p, q.n * 4), pos = new Float32Array(q.n * 3), c = new Uint8Array(bin, q.c, q.n * 4), col = new Float32Array(q.n * 3);
    for (let i = 0; i < q.n; i++) for (let r = 0; r < 3; r++) { pos[i * 3 + r] = q.lo[r] + (p[i * 4 + r] / 65535) * (q.hi[r] - q.lo[r]); col[i * 3 + r] = (c[i * 4 + r] / 255) ** 2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, q.nor, q.n * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('rm', new THREE.BufferAttribute(new Uint8Array(bin, q.r, q.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(q.wide ? new Uint32Array(bin, q.idx, q.i) : new Uint16Array(bin, q.idx, q.i), 1));
    out.set(k, { geo: g, lo: new THREE.Vector3(...q.lo), hi: new THREE.Vector3(...q.hi) });
  }
  return out;
}
/** in one's own hands: seen through a narrower lens than the world, and never cut by a wall */
export const OWN = { proj: { value: new THREE.Matrix4() } };
export function armMat(own: boolean): THREE.Material {
  const low = LOW.on, m = low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.kpProj = OWN.proj;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 rm; varying vec2 vRm; ${own ? 'uniform mat4 kpProj;' : ''}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm.xy;');
    if (own) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = kpProj * mvPosition; gl_Position.z = mix( - gl_Position.w, gl_Position.z, 0.06 );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRm;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max( 0.24, vRm.x );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y * 0.8;');
  };
  m.customProgramCacheKey = () => (own ? 'fl-own' : 'fl-arm') + (low ? '-low' : '');
  return relight(m);
}
export const POOLBOX = POOL;
