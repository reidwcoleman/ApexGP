import * as THREE from 'three/webgpu';
import { ROOT } from '../bx';
import type { Bare } from './models.worker';
/** models as they come off the wire (made by tools/biscayne/blender/props/pack.py, cut into files by first_models.py, unpacked in models.worker.ts) */
export interface Lod { geo: THREE.BufferGeometry; tris: number; /** palms: half the width of a leaflet, m */ half?: number; /** ... and how many times wider than one they are (models.worker.ts `coarse`) */ broad?: number }
/** `lods` is empty until the file is here; size, posts and lamps (props/kinds.json) are known from the start */
export interface Model { name: string; lods: (Lod | null)[]; lo: number[]; hi: number[]; /** metres of the tallest use, for trees */ H?: number; meta: any }
const crew: Worker[] = [], wait = new Map<number, (o: any) => void>(); let next = 0;
const unpack = (buf: ArrayBuffer) => new Promise<any>((ok) => { const id = next++, i = id % 2, w = crew[i] ??= new Worker(new URL('./models.worker.ts', import.meta.url), { type: 'module' }); w.onmessage ??= (e) => { wait.get(e.data.id)?.(e.data); wait.delete(e.data.id); }; wait.set(id, ok); w.postMessage({ id, buf }, [buf]); });
const lod = (o: Bare | null): Lod | null => { if (!o) return null; const g = new THREE.BufferGeometry(), b = (a: any, s: number, n = false) => new THREE.BufferAttribute(a, s, n); g.setAttribute('position', b(o.P, 3)); g.setAttribute('aN', b(o.N, 4, true)); g.setAttribute('uv', b(o.T, 2)); g.setAttribute('aC', b(o.C, 4, true)); g.setAttribute('aW', b(o.W, 4, true)); g.setIndex(b(o.I, 1)); return { geo: g, tris: o.I.length / 3, half: o.half, broad: o.broad }; };
/** a file of one or more models: props/m/*, props/m0/* */
export async function loadModels(file: string): Promise<Record<string, Model>> {
  const r = await fetch(ROOT + 'props/' + file); if (!r.ok) throw new Error(`${r.status} ${file}`); const { models, bad } = await unpack(await r.arrayBuffer()), out: Record<string, Model> = {}; if (bad) throw new Error(`${file}: ${bad}`);
  for (const [name, m, l] of models) { const lods = l.map(lod); lods[0] ??= lods.find(Boolean) ?? null; /* (the finest level of plants comes later: m0/) */ out[name] = { name, lods, lo: m.lo, hi: m.hi, H: m.H, meta: m }; } return out;
}
