import * as THREE from 'three/webgpu';
import { carveRaw, type Cut, type Flat, type Lid, type Run } from './carve.raw';
export { LIDS, RIDGE, inLid, type Cut, type Lid } from './carve.raw';
/** the cut mesh in place of the old one */
export function recut(geo: THREE.BufferGeometry, runs: Run[], o: { at: Record<string, Flat>; ix: Uint16Array | Uint32Array }) { for (const [k, s] of Object.entries(o.at)) geo.setAttribute(k, new THREE.BufferAttribute(s.array, s.itemSize, s.normalized)); geo.setIndex(new THREE.BufferAttribute(o.ix, 1)); geo.clearGroups(); runs.forEach((r, i) => r[1] && geo.addGroup(r[0], r[1], i)); }
export function carve(geo: THREE.BufferGeometry, runs: Run[], scale: number, fine: ((x: number, y: number, z: number) => number) | null, lid: Lid | null, cuts: Cut[] = []) { recut(geo, runs, carveRaw(geo.attributes as any, geo.index!.array, runs, scale, fine, lid, cuts)); }
