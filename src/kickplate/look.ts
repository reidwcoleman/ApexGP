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
export const LIT = { shR: { value: volume() }, shG: { value: volume() }, shB: { value: volume() } };

/** new light: twelve half floats a point, a colour's four together */
export function setLight(h: Uint16Array) {
  [LIT.shR, LIT.shG, LIT.shB].forEach((u, c) => {
    const a = u.value.image.data as unknown as Uint16Array;
    for (let q = 0; q < COUNT; q++) for (let k = 0; k < 4; k++) a[q * 4 + k] = h[q * 12 + c * 4 + k];
    u.value.needsUpdate = true;
  });
}

const VOL = /* glsl */ `
uniform highp sampler3D shR, shG, shB;
vec3 kpLight( vec3 p, vec3 n ) {
  vec3 q = ( p + n * 0.2 - vec3( ${G0.x}, ${G0.y}, ${G0.z} ) ) / ${GAP.toFixed(2)};
  q = ( q + 0.5 ) / vec3( ${NX}.0, ${NY}.0, ${NZ}.0 );
  vec4 r = texture( shR, q ), g = texture( shG, q ), b = texture( shB, q );
  vec3 a = vec3( r.x, g.x, b.x );
  // (a strong light from one side never takes the far side below nothing)
  return max( a + vec3( dot( r.yzw, n ), dot( g.yzw, n ), dot( b.yzw, n ) ), a * 0.12 );
}`;

/** patch a lit material: the building's light, and a scan laid on by position if given one */
export function light<T extends THREE.MeshStandardMaterial>(m: T, scan?: { c: THREE.Texture; n: THREE.Texture; size: number; mean: number[] }): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LIT);
    if (scan) Object.assign(s.uniforms, { kC: { value: scan.c }, kN: { value: scan.n }, kS: { value: 1 / scan.size }, kM: { value: new THREE.Vector3(...scan.mean) } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 kpP; varying vec3 kpN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 kpw = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          kpw = instanceMatrix * kpw;
        #endif
        kpP = ( modelMatrix * kpw ).xyz;
        kpN = inverseTransformDirection( transformedNormal, viewMatrix );`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kpP; varying vec3 kpN;\n${VOL}\n${scan ? 'uniform sampler2D kC, kN; uniform float kS; uniform vec3 kM; vec3 kpPk;' : ''}`);
    if (scan) f = f
      .replace('#include <map_fragment>', `
        vec3 kan = abs( kpN );
        vec2 kuv = ( kan.y > kan.x && kan.y > kan.z ? kpP.xz : kan.x > kan.z ? kpP.zy : kpP.xy ) * kS;
        kpPk = texture2D( kN, kuv ).rgb;
        vec3 kc = texture2D( kC, kuv ).rgb;
        kc = mix( kc / 12.92, pow( ( kc + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, kc ) );
        diffuseColor.rgb *= kc / kM;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( roughness * kpPk.b * 1.6, 0.05, 1.0 );')
      .replace('#include <normal_fragment_maps>', `
        vec2 kxy = ( kpPk.rg * 2.0 - 1.0 ) * ( kpN.y < - 0.8 ? 0.22 : 1.0 ); // (a ceiling is trowelled flat)
        vec3 kwn = normalize( kpN );
        kwn = kan.y > kan.x && kan.y > kan.z ? vec3( kwn.x + kxy.x, kwn.y, kwn.z + kxy.y ) : kan.x > kan.z ? vec3( kwn.x, kwn.y + kxy.y, kwn.z + kxy.x ) : vec3( kwn.x + kxy.x, kwn.y + kxy.y, kwn.z );
        normal = normalize( ( viewMatrix * vec4( normalize( kwn ), 0.0 ) ).xyz );`);
    f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        {
          vec3 kwN = inverseTransformDirection( normal, viewMatrix ), kg = normalize( kpN );
          vec3 kp = kpP;
          irradiance += PI * kpLight( kp + ( kg - kwN ) * 0.2, kwN );
          vec3 kr = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix );
          radiance += kpLight( kp + ( kg - kr ) * 0.2, kr );
        }`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (scan ? 'kp-scan' : 'kp');
  return m;
}

export type Key = 'brick' | 'plaster' | 'ceil' | 'boards' | 'parquet' | 'tile' | 'slab' | 'conc' | 'wood' | 'metal' | 'asphalt' | 'cloth';
export type Mats = Record<Key | 'plain', THREE.MeshStandardMaterial>;

export async function loadMats(aniso: number, step: () => void): Promise<Mats> {
  const info = (await (await fetch(url('materials.json'))).json()) as Record<Key, { size: number; mean: number[] }>;
  const L = new THREE.TextureLoader();
  const tex = async (f: string) => {
    const t = await L.loadAsync(url(f));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    step();
    return t;
  };
  const out = {} as Mats;
  const rough: Partial<Record<Key, number>> = { tile: 0.55, slab: 0.6, parquet: 0.75, metal: 0.8 };
  await Promise.all((Object.keys(info) as Key[]).map(async (k) => {
    const [c, n] = await Promise.all([tex(`${k}_c.webp`), tex(`${k}_n.webp`)]);
    out[k] = light(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough[k] ?? 1, metalness: k === 'metal' ? 0.3 : 0 }), { c, n, ...info[k] });
  }));
  out.plain = light(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  return out;
}

/** give a material made elsewhere (the people's) the building's light on top of what it does already */
export function relight<T extends THREE.Material>(m: T): T {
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

export interface ArmPart { geo: THREE.BufferGeometry; lo: THREE.Vector3; hi: THREE.Vector3; keys: string[] }
/** what was modelled in Blender (tools/kickplate/blend): 'arms', the guns, hands and gear; 'props', what stands in the rooms, a mesh a room with a material group for each kind of stuff */
export async function loadPack(name: 'arms' | 'arms_lite' | 'props'): Promise<Map<string, ArmPart>> {
  const [info, bin] = await Promise.all([fetch(url(name + '.json')).then((r) => r.json()), fetch(url(name + '.binz')).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]) as [Record<string, { g?: [string, number, number][]; n: number; i: number; wide: boolean; lo: number[]; hi: number[]; p: number; nor: number; c: number; r: number; idx: number }>, ArrayBuffer];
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
    out.set(k, { keys: (q.g ?? []).map((e) => e[0]), geo: g, lo: new THREE.Vector3(...q.lo), hi: new THREE.Vector3(...q.hi) });
  }
  return out;
}
/** what they are drawn with. `own`: in one's own hands, seen with a narrower lens than the world and never cut by a wall */
export const OWN = { proj: { value: new THREE.Matrix4() } };
export function armMat(own: boolean): THREE.MeshStandardMaterial {
  const m = light(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }));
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
  m.customProgramCacheKey = () => (own ? 'kp-own' : 'kp-arm');
  return m;
}
