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
        vec2 kxy = ( kpPk.rg * 2.0 - 1.0 ) * vec2( 1.0, 1.0 );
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
