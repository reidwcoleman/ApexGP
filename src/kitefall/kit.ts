import type { Geo, Paint } from './geo.ts';
import type { LayerName } from './shared.ts';

/**
 * The building kit: window frames, shutters, porches, timbering, laid tiles, chimneys and the rest, modelled in Blender
 * (tools/kitefall/blender/kit.py) and packed in public/kitefall/kit3.bin. piecekit.ts puts them together; here they're only unpacked.
 */
interface Slot { n: string; l: LayerName; c: number; t: number; metal: number; glow: number; sway: number }
type Info = [off: number, verts: number, tris: number, scale: number, uv?: number] | null;
let slots: Slot[] = [], parts: Record<string, Info[]> = {}, buf: ArrayBuffer | null = null, base = 0;

let coming: Promise<void> | null = null;
/** once, however many ask; again if it failed */
export const loadKit = (at: string) => (coming ??= bring(at).catch((e) => { coming = null; throw e; }));
async function bring(at: string) {
  // (packed small for the trip: the site sends it as it is)
  const b = await fetch(at + 'kit3.bin').then((r) => { if (!r.ok || !r.body) throw new Error('kit3.bin ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }), n = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  slots = h.slots;
  parts = h.parts;
  base = 4 + n;
  buf = b;
}
/** what a slot is to be made of this time: another colour, layer or shine */
export type Palette = Record<string, Partial<Paint>>;
/** add a part where the geometry stands. A part with nothing to show from far off adds nothing at lod 1 */
export function kit(g: Geo, name: string, lod: number, pal?: Palette): Geo {
  const P = parts[name];
  if (!P) throw new Error(buf ? 'no kit part ' + name : 'the kit is not here yet: ' + name);
  const q = P[lod ? 1 : 0];
  if (!q || !buf) return g;
  const [off, n, m, sc, us = 1000] = q, o = base + off, pos = new Int16Array(buf, o, n * 3).slice();
  let at = o + n * 6;
  const uv: number[] = [], idx: number[] = [], nor: number[] = [], ss: number[] = [];
  const U16 = new Int16Array(buf, at, n * 2), I16 = new Uint16Array(buf, (at += n * 4), m * 3), N8 = new Int8Array(buf, (at += m * 6), n * 3), S8 = new Uint8Array(buf, at + n * 3, n * 2);
  for (let i = 0; i < U16.length; i++) uv.push(U16[i] / us);
  for (let i = 0; i < I16.length; i++) idx.push(I16[i]);
  for (let i = 0; i < N8.length; i++) nor.push(N8[i] / 127);
  for (let i = 0; i < S8.length; i++) ss.push(S8[i]);
  const paint: Paint[] = slots.map((s) => ({ l: s.l, c: s.c, t: s.t, metal: s.metal, glow: s.glow, sway: s.sway, ...(pal?.[s.n] ?? {}) }));
  const v0 = g.pos.length / 3;
  for (let i = 0; i < n; i++) g.vert([pos[i * 3] / sc, pos[i * 3 + 1] / sc, pos[i * 3 + 2] / sc], [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], uv[i * 2], uv[i * 2 + 1], paint[ss[i * 2]], ss[i * 2 + 1] / 200);
  for (const i of idx) g.idx.push(v0 + i);
  return g;
}
/** a part as it lies in the file, its triangles sorted by what they're made of: for things drawn with their own materials (cars.ts) */
export function kitBy(name: string, lod: number): Record<string, { slot: Slot; pos: number[]; nor: number[]; uv: number[]; shade: number[] }> {
  const q = parts[name]?.[lod ? 1 : 0], out: ReturnType<typeof kitBy> = {};
  if (!q || !buf) throw new Error('no kit part ' + name);
  const [off, n, m, sc] = q, o = base + off, d = new DataView(buf), uvAt = o + n * 6, ixAt = uvAt + n * 4, norAt = ixAt + m * 6, ssAt = norAt + n * 3;
  for (let i = 0; i < m * 3; i++) {
    const v = d.getUint16(ixAt + i * 2, true), s = slots[d.getUint8(ssAt + v * 2)], e = (out[s.n] ??= { slot: s, pos: [], nor: [], uv: [], shade: [] });
    for (let k = 0; k < 3; k++) e.pos.push(d.getInt16(o + (v * 3 + k) * 2, true) / sc), e.nor.push(d.getInt8(norAt + v * 3 + k) / 127);
    e.uv.push(d.getInt16(uvAt + v * 4, true) / 1000, d.getInt16(uvAt + v * 4 + 2, true) / 1000);
    e.shade.push(d.getUint8(ssAt + v * 2 + 1) / 200);
  }
  return out;
}
