import * as THREE from 'three/webgpu';
import { loadBx, ROOT } from '../bx';
import { raw, type Raw } from './raw';
/** car files (tools/biscayne/blender/cars/kit.py): undoes `planes()` and makes geometry. Positions are 16 bit, whole = `scale` metres (see `pos` in mats.ts) */
export interface MeshInfo { v: number; i: number; /** [first index, count] per group of materials */ run: [number, number][]; scale: number }
export interface CarFile { meta: any; mesh: Record<string, { geo: THREE.BufferGeometry; info: MeshInfo }> }
function geo({ P, N, u, c, D, i, R }: Raw, info: MeshInfo): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2, true)); g.setAttribute('tint', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('kind', new THREE.BufferAttribute(D, 4, true));
  g.setIndex(new THREE.BufferAttribute(i, 1)); info.run.forEach((r, q) => r[1] && g.addGroup(r[0], r[1], q)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R); return g;
}
export const makeGeo = (a: Record<string, any>, k: string, info: MeshInfo) => geo(raw(a, k, info), info);
const team: Worker[] = []; let next = 0; const wait = new Map<number, (o: any) => void>();
/** a job for one of two workers: unpacking, carving a body, painting the detail tile. None of it holds up the start or a picture */
export const ask = (o: object, move: ArrayBuffer[] = []) => new Promise<any>((ok) => { const id = ++next; let w = team[id % 2]; if (!w) { w = team[id % 2] = new Worker(new URL('./raw.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e) => { wait.get(e.data.id)?.(e.data); wait.delete(e.data.id); }; } wait.set(id, ok); w.postMessage({ id, ...o }, move); });
/** `aside` = the unpacking is done in one of two workers, so that neither the start nor a picture waits for it */
export async function loadCar(path: string, aside = false): Promise<CarFile> {
  const mesh: CarFile['mesh'] = {}; if (aside) { const buf = await (await fetch(ROOT + path)).arrayBuffer(), o = await ask({ buf }, [buf]); if (o.bad) throw new Error(`${path}: ${o.bad}`); for (const [k, info] of Object.entries<MeshInfo>(o.meta.meshes)) mesh[k] = { geo: geo(o.out[k], info), info }; return { meta: o.meta, mesh }; }
  const f = await loadBx(path); for (const [k, info] of Object.entries<MeshInfo>(f.meta.meshes)) mesh[k] = { geo: makeGeo(f.a, k, info), info }; return { meta: f.meta, mesh };
}
/** the same geometry, only one of its groups: for giving each group its own Mesh */
export function part(g: THREE.BufferGeometry, run: [number, number]): THREE.BufferGeometry { const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, a); o.setIndex(g.index); o.setDrawRange(run[0], run[1]); o.boundingSphere = g.boundingSphere; return o; }
