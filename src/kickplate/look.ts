import * as THREE from 'three';
import { COUNT, G0, GAP, NX, NY, NZ } from './light.ts';

/**
 * Kickplate's surfaces. One lit material patched three ways: its light from all round comes out of the building's grid of
 * points (light.ts) at the very spot being drawn, its grain is laid on by where it is in the world, and its colour comes
 * with the vertices. Anything that moves through the building (a gun, a hand, a chunk of plaster) takes the same patch,
 * so it goes dark in the hall and bright by a window like everything else.
 */

const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'kickplate/';
export const url = (f: string) => BASE + f;

const volume = () => {
  const t = new THREE.Data3DTexture(new Uint16Array(COUNT * 4), NX, NY, NZ);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1;
  return t;
};
export const LIT = { shR: { value: volume() }, shG: { value: volume() }, shB: { value: volume() }, kpD: { value: volume() }, kpMap: { value: null as THREE.Texture | null }, kpMapK: { value: 1 }, kpGlowK: { value: 1 }, /** has the light changed at all since the building was whole? */ kpNew: { value: 0 } };
/** the light as the building was first lit, to tell what has changed since */
let first: Uint16Array | null = null;
/** the light at the start of a round, still to hand when the walls go back up */
export const restore = () => { if (first) setLight(first); };

/** new light on its way in, and how much of it is worked out */
let coming: { h: Uint16Array; q: number } | null = null;
/** new light: twelve half floats a point, a colour's four together. begin: this is the building whole. slowly: a part of it
 *  each time `lightWork` is called, and seen when all of it is there */
export function setLight(h: Uint16Array, begin = false, slowly = false) {
  if (begin) first = h;
  coming = { h, q: 0 };
  if (!slowly) lightWork(COUNT);
}
export function lightWork(n = 3600) {
  if (!coming) return;
  const { h, q: from0 } = coming, to0 = Math.min(COUNT, from0 + n), from = THREE.DataUtils.fromHalfFloat, to = THREE.DataUtils.toHalfFloat, L = [LIT.shR, LIT.shG, LIT.shB];
  const d = LIT.kpD.value.image.data as unknown as Uint16Array;
  for (let c = 0; c < 3; c++) {
    const a = L[c].value.image.data as unknown as Uint16Array;
    for (let q = from0; q < to0; q++) {
      const i = q * 12 + c * 4, o = q * 4;
      a[o] = h[i]; a[o + 1] = h[i + 1]; a[o + 2] = h[i + 2]; a[o + 3] = h[i + 3];
      const v = h[i], w = first ? first[i] : v;
      d[o + c] = v === w ? 0 : to(from(v) - from(w));
    }
  }
  coming.q = to0;
  if (to0 < COUNT) return;
  LIT.kpNew.value = h === first ? 0 : 1;
  for (const u of L) u.value.needsUpdate = true;
  LIT.kpD.value.needsUpdate = true;
  coming = null;
}
/** how bright it is about a spot (for the eye to get used to) */
export function level(x: number, y: number, z: number) {
  const f = (v: number, g: number, n: number) => Math.min(n - 1, Math.max(0, Math.round((v - g) / GAP)));
  const q = ((f(z, G0.z, NZ) * NY + f(y, G0.y, NY)) * NX + f(x, G0.x, NX)) * 4, g = (t: { value: THREE.Data3DTexture }) => THREE.DataUtils.fromHalfFloat((t.value.image.data as unknown as Uint16Array)[q]);
  return g(LIT.shR) * 0.3 + g(LIT.shG) * 0.55 + g(LIT.shB) * 0.15;
}

const VOL = /* glsl */ `
uniform highp sampler3D shR, shG, shB, kpD;
uniform sampler2D kpMap; uniform float kpMapK, kpGlowK, kpNew;
vec3 kpAt( vec3 p ) { return ( ( p - vec3( ${G0.x}, ${G0.y}, ${G0.z} ) ) / ${GAP.toFixed(2)} + 0.5 ) / vec3( ${NX}.0, ${NY}.0, ${NZ}.0 ); }
vec3 kpLight( vec3 p, vec3 n ) {
  vec3 q = kpAt( p + n * 0.2 );
  vec4 r = texture( shR, q ), g = texture( shG, q ), b = texture( shB, q );
  vec3 a = vec3( r.x, g.x, b.x );
  // (a strong light from one side never takes the far side below nothing)
  return max( a + vec3( dot( r.yzw, n ), dot( g.yzw, n ), dot( b.yzw, n ) ), a * 0.12 );
}`;

/** its place in the world, and that of everything in it, is worked out only when that is asked for outright (`updateMatrixWorld(true)`),
 *  not again every frame. The scene's own matrix has to be still for this: moving, it makes everything under it follow */
export function still<T extends THREE.Object3D>(o: T): T {
  const f = o.updateMatrixWorld;
  o.updateMatrixWorld = (force?: boolean) => { if (force === true) f.call(o, true); };
  return o;
}

/** the light way of drawing things, for machines like Chromebooks: chosen once, as the page loads */
export const LOW = { on: false };
type Given = THREE.MeshStandardMaterialParameters;
/** a material lit by the building. On low it is a plain matt one: no shine to work out, no grain in the relief */
export function mat(p: Given, scan?: Scan): THREE.MeshStandardMaterial {
  // (shadows are cast by both sides: by the far ones alone, a wall's own inside edge lets it through)
  if (!p.side && !p.transparent) p = { shadowSide: THREE.DoubleSide, ...p };
  if (!LOW.on) return light(new THREE.MeshStandardMaterial(p), scan);
  const { roughness, metalness, ...q } = p, c = new THREE.Color(p.color ?? 0xffffff);
  void roughness;
  if ((metalness ?? 0) > 0.5) c.multiplyScalar(0.7);
  return light(new THREE.MeshLambertMaterial({ ...q, color: c }) as unknown as THREE.MeshStandardMaterial, scan);
}

export interface Scan { c: THREE.Texture; n: THREE.Texture | null; size: number; mean: number[]; /** how much a floor of it gives back what stands on it */ shine?: number; /** how far its colour wanders over a wall */ vary?: number }

/** patch a lit material: the building's light, and a scan laid on by position if given one */
export function light<T extends THREE.MeshStandardMaterial>(m: T, scan?: Scan): T {
  const low = LOW.on, bump = !!scan?.n && !low;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LIT);
    if (scan) Object.assign(s.uniforms, { kC: { value: scan.c }, kN: { value: scan.n }, kS: { value: 1 / scan.size }, kM: { value: new THREE.Vector3(...scan.mean) }, kV: { value: new THREE.Vector2(scan.shine ?? 0, scan.vary ?? 0.2) } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 kpP; varying vec3 kpN; attribute vec2 lm; varying vec2 kLm; attribute vec3 gl; varying vec3 kGl;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 kpw = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          kpw = instanceMatrix * kpw;
        #endif
        kpP = ( modelMatrix * kpw ).xyz;
        kpN = inverseTransformDirection( transformedNormal, viewMatrix );
        kLm = lm;
        kGl = gl * gl * kpGlowK * step( 0.002, gl.g );`)
      .replace('void main() {', 'uniform float kpGlowK;\nvoid main() {');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kpP; varying vec3 kpN; varying vec2 kLm; varying vec3 kGl;\n${VOL}\n${scan ? 'uniform sampler2D kC, kN; uniform float kS; uniform vec3 kM; uniform vec2 kV; vec3 kpPk;' : ''}`);
    if (scan) f = f
      .replace('#include <map_fragment>', `
        vec3 kan = abs( kpN );
        vec2 kuv = ( kan.y > kan.x && kan.y > kan.z ? kpP.xz : kan.x > kan.z ? kpP.zy : kpP.xy ) * kS;
        ${bump ? 'kpPk = texture2D( kN, kuv ).rgb;' : 'kpPk = vec3( 0.5, 0.5, 0.6 );'}
        vec3 kc = texture2D( kC, kuv ).rgb;
        kc = kc * kc * ( kc * 0.305306011 + 0.682171111 ) + kc * 0.012522878;
        diffuseColor.rgb *= kc / kM;
        // the same scan, far larger and turned: no two stretches of a wall are quite the same colour
        float kvr = ${low ? 'texture2D( kC, kuv.yx * 0.083 + 0.31 ).g' : 'texture2D( kC, kuv.yx * 0.117 + 0.31 ).g * 0.6 + texture2D( kC, kuv * 0.043 + 0.77 ).g * 0.4'};
        diffuseColor.rgb *= 1.0 + kV.y * ( kvr * kvr / kM.g - 1.0 );
        // scuffs and dust gather low on a wall
        if ( kan.y < 0.5 ) { float kh = mod( kpP.y + 0.02, 3.2 ); diffuseColor.rgb *= 1.0 - 0.22 * smoothstep( 0.55, 0.0, kh ) * smoothstep( 0.1, 0.5, kvr ); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( roughness * kpPk.b * 1.6, 0.05, 1.0 );');
    if (bump) f = f.replace('#include <normal_fragment_maps>', `
        vec2 kxy = ( kpPk.rg * 2.0 - 1.0 ) * ( kpN.y < - 0.8 ? 0.22 : 1.0 ); // (a ceiling is trowelled flat)
        vec3 kwn = normalize( kpN );
        kwn = kan.y > kan.x && kan.y > kan.z ? vec3( kwn.x + kxy.x, kwn.y, kwn.z + kxy.y ) : kan.x > kan.z ? vec3( kwn.x, kwn.y + kxy.y, kwn.z + kxy.x ) : vec3( kwn.x + kxy.x, kwn.y + kxy.y, kwn.z );
        normal = normalize( ( viewMatrix * vec4( normalize( kwn ), 0.0 ) ).xyz );`);
    f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        {
          vec3 kwN = inverseTransformDirection( normal, viewMatrix ), kg = normalize( kpN );
          if ( kLm.x > 1.5 || kGl.g > 0.0 ) {
            // the baked light (out of its picture for a wall, from the corners for a thing), and whatever has changed since
            vec3 kb = kGl;
            if ( kLm.x > 1.5 ) { kb = texture2D( kpMap, kLm - 2.0 ).rgb; kb = kb * kb * kpMapK; }
            if ( kpNew > 0.5 ) kb = max( kb + texture( kpD, kpAt( kpP + kg * 0.2 ) ).rgb, kb * 0.1 );
            ${bump ? 'kb *= clamp( dot( kpLight( kpP + ( kg - kwN ) * 0.2, kwN ), vec3( 0.34 ) ) / max( 0.001, dot( kpLight( kpP, kg ), vec3( 0.34 ) ) ), 0.45, 1.7 );' : ''}
            irradiance += PI * kb;
          } else irradiance += PI * kpLight( kpP + ( kg - kwN ) * 0.2, kwN );
          #ifdef RE_IndirectSpecular
            vec3 kr = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix );
            radiance += kpLight( kpP + ( kg - kr ) * 0.2, kr );
          #endif
        }`);
    // (what a floor gives back is left in the alpha for the pass that draws it: air.ts)
    if (scan?.shine && !low) f = f.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1.0 - kV.x * step( 0.9, kpN.y ) * clamp( 1.5 - roughnessFactor * 1.2, 0.0, 1.0 );');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `kp${scan ? '-scan' : ''}${bump ? '-b' : ''}${scan?.shine ? '-s' : ''}${low ? '-low' : ''}`;
  return m;
}

/** open ground: grass that wears to earth and gives way to gravel, by the two shares each corner carries (in the place of its
 *  roughness and metal). Where they meet, the higher parts of the one stand out of the other */
function ground(a: Scan, b: Scan, c: Scan) {
  const m = mat({ vertexColors: true, roughness: 1 }, a), was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    const V = (q: Scan) => ({ value: new THREE.Vector3(...q.mean) });
    Object.assign(s.uniforms, { gB: { value: b.c }, gC: { value: c.c }, gBn: { value: b.n }, gCn: { value: c.n }, gBm: V(b), gCm: V(c), gS: { value: new THREE.Vector2(a.size / b.size, a.size / c.size) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rm; varying vec2 kMix;').replace('#include <project_vertex>', '#include <project_vertex>\nkMix = rm.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 kMix; uniform sampler2D gB, gC, gBn, gCn; uniform vec3 gBm, gCm; uniform vec2 gS;')
      .replace('diffuseColor.rgb *= kc / kM;', /* glsl */ `
        vec3 g1 = texture2D( gB, kuv * gS.x ).rgb, g2 = texture2D( gC, kuv * gS.y ).rgb;
        g1 *= g1; g2 *= g2;
        float w1 = smoothstep( 0.3, 0.7, kMix.x + ( g1.g / gBm.g - kc.g / kM.g ) * 0.22 ), w2 = smoothstep( 0.35, 0.65, kMix.y + ( g2.g / gCm.g - 1.0 ) * 0.2 );
        diffuseColor.rgb *= mix( mix( vec3( 0.36, 0.42, 0.15 ) * kc / kM, vec3( 0.25, 0.19, 0.13 ) * g1 / gBm, w1 ), vec3( 0.46, 0.43, 0.38 ) * g2 / gCm, w2 );
        ${LOW.on ? '' : 'kpPk = mix( mix( kpPk, texture2D( gBn, kuv * gS.x ).rgb, w1 ), texture2D( gCn, kuv * gS.y ).rgb, w2 );'}`);
  };
  m.customProgramCacheKey = () => key.call(m) + '-ground';
  return m;
}

export type Mats = Record<string, THREE.MeshStandardMaterial>;

/** the scans a building is finished in (and `more`), each made a material */
export async function loadMats(keys: Iterable<string>, had: Mats, aniso: number, step: () => void): Promise<Mats> {
  const info = (await (await fetch(url('materials.json'))).json()) as Record<string, { size: number; mean: number[]; rough?: number; metal?: number; shine?: number; vary?: number }>;
  const L = new THREE.TextureLoader();
  const tex = async (f: string) => {
    const t = await L.loadAsync(url(f));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    step();
    return t;
  };
  const maps: Record<string, Scan> = {};
  await Promise.all([...new Set(keys)].filter((k) => k in info && !had[k]).map(async (k) => {
    const [c, n] = await Promise.all([tex(LOW.on ? `low/${k}.webp` : `${k}_c.webp`), LOW.on ? null : tex(`${k}_n.webp`)]), i = info[k];
    had[k] = mat({ vertexColors: true, roughness: i.rough ?? 1, metalness: i.metal ?? 0 }, { c, n, ...i });
    maps[k] = { c, n, ...i };
  }));
  if (maps.grass && maps.earth && maps.gravel) had.ground ??= ground(maps.grass, maps.earth, maps.gravel);
  had.plain ??= mat({ vertexColors: true, roughness: 0.7 });
  return had;
}

/** give a material made elsewhere (the people's) the building's light on top of what it does already */
export function relight<T extends THREE.Material>(m: T): T {
  if (m.userData.kpLit) return m; // (it has it)
  m.userData.kpLit = true;
  if (m.transparent) m.forceSinglePass = true; // (else three sets it up twice for every draw, back and front)
  const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    Object.assign(s.uniforms, LIT);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kpP; varying vec3 kpN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nkpP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; kpN = inverseTransformDirection( transformedNormal, viewMatrix );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kpP; varying vec3 kpN;\n${VOL}`)
      .replace('#include <lights_fragment_maps>', `{ vec3 kwN = inverseTransformDirection( normal, viewMatrix ); irradiance += PI * kpLight( kpP, kwN ); radiance += kpLight( kpP, inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ) ) * 0.7; }
        #include <lights_fragment_maps>`);
  };
  m.customProgramCacheKey = () => key.call(m) + '|kp';
  return m;
}

export interface ArmPart { geo: THREE.BufferGeometry; lo: THREE.Vector3; hi: THREE.Vector3; keys: string[]; /** set down again and again: x, y, z, size, turn */ at?: number[][] }
/** what was modelled in Blender (tools/kickplate/blend): 'arms', the guns, hands and gear; 'props', what stands in the rooms, a mesh a room with a material group for each kind of stuff */
export async function loadPack(name: string): Promise<Map<string, ArmPart>> {
  const [info, bin] = await Promise.all([fetch(url(name + '.json')).then((r) => r.json()), fetch(url(name + '.binz')).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]) as [Record<string, { g?: [string, number, number][]; at?: number[][]; n: number; i: number; wide: boolean; lo: number[]; hi: number[]; p: number; nor: number; c: number; r: number; idx: number }>, ArrayBuffer];
  const out = new Map<string, ArmPart>();
  for (const [k, q] of Object.entries(info)) {
    const p = new Uint16Array(bin, q.p, q.n * 4), pos = new Float32Array(q.n * 3), c = new Uint8Array(bin, q.c, q.n * 4), col = new Float32Array(q.n * 3);
    for (let i = 0; i < q.n; i++) for (let r = 0; r < 3; r++) { pos[i * 3 + r] = q.lo[r] + (p[i * 4 + r] / 65535) * (q.hi[r] - q.lo[r]); col[i * 3 + r] = (c[i * 4 + r] / 255) ** 2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, q.nor, q.n * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('rm', new THREE.BufferAttribute(new Uint8Array(bin, q.r, q.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(q.wide ? new Uint32Array(bin, q.idx, q.i) : new Uint16Array(bin, q.idx, q.i), 1));
    (q.g ?? []).forEach(([, at, n], i) => g.addGroup(at, n, i));
    out.set(k, { at: q.at, keys: (q.g ?? []).map((e) => e[0]), geo: g, lo: new THREE.Vector3(...q.lo), hi: new THREE.Vector3(...q.hi) });
  }
  return out;
}
/** what they are drawn with. `own`: in one's own hands, seen with a narrower lens than the world and never cut by a wall */
export const OWN = { proj: { value: new THREE.Matrix4() } };
export function armMat(own: boolean, side: THREE.Side = THREE.FrontSide): THREE.MeshStandardMaterial {
  const m = own ? light(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })) : mat({ vertexColors: true, roughness: 1, metalness: LOW.on ? 0 : 1 });
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 rm; varying vec2 vRm; ${own ? 'uniform mat4 kpProj;' : ''}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm.xy;');
    if (own) {
      s.uniforms.kpProj = OWN.proj;
      s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = kpProj * mvPosition; gl_Position.z = mix( - gl_Position.w, gl_Position.z, 0.06 );');
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRm;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max( 0.28, vRm.x );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y * 0.75;');
  };
  m.side = side;
  if (side === THREE.FrontSide) m.shadowSide = THREE.DoubleSide;
  m.customProgramCacheKey = () => (own ? 'kp-own' : 'kp-arm') + (LOW.on ? '-low' : '');
  return m;
}
