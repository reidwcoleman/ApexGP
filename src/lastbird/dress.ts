import * as THREE from 'three';
import { DRESS } from './level.ts';
import { LOW, relight, unzip, url } from './look.ts';
import type { Space } from './space.ts';

/**
 * Gear that hangs and lies about the ship: fire extinguishers, lifebelts, jackets, boxes, fuel cans. Scans from Poly Haven
 * (CC0), put on one sheet by tools/lastbird/blend/dress.py. Where each goes is in level.ts; what hangs is put on the wall
 * it is thrown at. It is all one shape per stretch of the ship, so it costs five draws.
 */
interface Info { n: number; i: number; lo: number[]; hi: number[]; p: number; nor: number; uv: number; idx: number }
export async function dress(space: Space): Promise<{ group: THREE.Group; drum: THREE.BufferGeometry; mat: THREE.Material }> {
  const L = new THREE.TextureLoader(), pic = async (f: string, colour: boolean) => { const t = await L.loadAsync(url(f)); t.flipY = false; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t; };
  const [info, bin, map, nr] = await Promise.all([fetch(url(LOW.on ? 'dress_low.json' : 'dress.json')).then((r) => r.json()) as Promise<{ parts: Record<string, Info> }>, unzip(LOW.on ? 'dress_low.binz' : 'dress.binz'), pic(LOW.on ? 'dress_low.webp' : 'dress_c.webp', true), LOW.on ? null : pic('dress_n.webp', false)]), geo = new Map<string, THREE.BufferGeometry>();
  for (const [k, q] of Object.entries(info.parts)) {
    const a = new Uint16Array(bin, q.p, q.n * 4), b = new Int8Array(bin, q.nor, q.n * 4), c = new Uint16Array(bin, q.uv, q.n * 2), pos = new Float32Array(q.n * 3), nor = new Float32Array(q.n * 3), uv = new Float32Array(q.n * 2), g = new THREE.BufferGeometry();
    for (let i = 0; i < q.n; i++) { for (let r = 0; r < 3; r++) { pos[i * 3 + r] = q.lo[r] + (a[i * 4 + r] / 65535) * (q.hi[r] - q.lo[r]); nor[i * 3 + r] = b[i * 4 + r] / 127; } uv[i * 2] = c[i * 2] / 65535; uv[i * 2 + 1] = c[i * 2 + 1] / 65535; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex([...new Uint16Array(bin, q.idx, q.i)]); geo.set(k, g);
  }
  // (the blue of the bumps' sheet is how rough it is, so their depth is worked out from the other two)
  const made = () => { const mat = LOW.on ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshStandardMaterial({ map, normalMap: nr, roughnessMap: nr, roughness: 1, metalness: 0 });
  if (!LOW.on) { mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( texture2D( roughnessMap, vRoughnessMapUv ).b, 0.2, 1.0 );').replace('#include <normal_fragment_maps>', 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) ); normal = normalize( tbn * mapN );'); }; mat.customProgramCacheKey = () => 'lb-dress'; }
  return relight(mat); }, mat = made(); const group = new THREE.Group(), lots = new Map<number, THREE.BufferGeometry[]>(), m = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Q = new THREE.Quaternion();
  for (const [k, x, y, z, turn, way] of DRESS) {
    const g = geo.get(k)!.clone(), q = info.parts[k]; v.set(x, y, z); let yaw = turn;
    if (way) { const d = { x: way === '+x' ? 1 : way === '-x' ? -1 : 0, y: 0, z: way === '+z' ? 1 : way === '-z' ? -1 : 0 }, h = space.ray(v, d, 4); if (!h) { console.warn('nothing to hang it on', k, x, y, z); continue; } yaw = Math.atan2(-d.x, -d.z); v.addScaledVector(d as THREE.Vector3, h.t + q.lo[2] - 0.004); e.set(0, yaw, turn, 'YXZ'); } else e.set(0, yaw, 0);
    g.applyMatrix4(m.compose(v, Q.setFromEuler(e), one)); const c = Math.floor((z + 100) / 38); if (!lots.has(c)) lots.set(c, []); lots.get(c)!.push(g);
  }
  for (const gs of lots.values()) { const o = new THREE.Mesh(merge(gs), mat); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; group.add(o); }
  return { group, drum: geo.get('drum')!, mat: made() };
}
function merge(gs: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry(); let n = 0; const idx: number[] = []; for (const g of gs) { const i = g.index!.array; for (let k = 0; k < i.length; k++) idx.push(i[k] + n); n += g.attributes.position.count; }
  for (const [a, w] of [['position', 3], ['normal', 3], ['uv', 2]] as [string, number][]) { const q = new Float32Array(n * w); let at = 0; for (const g of gs) { q.set(g.attributes[a].array as Float32Array, at); at += g.attributes[a].array.length; } out.setAttribute(a, new THREE.BufferAttribute(q, w)); }
  out.setIndex(idx); out.computeBoundingSphere(); return out;
}
