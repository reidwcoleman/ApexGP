/** BX: the one binary format of the game. gzip( "BX01" | u32 header bytes | header JSON | padding to 8 | arrays, each aligned to 8 ).
 *  header = { meta: any, arrays: { name: { t: 'f32'|'u32'|'i32'|'u16'|'i16'|'u8'|'i8', o: byte offset from the start of the data, n: element count, s: components per item } } }
 *  Writers: tools/biscayne/bx.py (Python) and tools/biscayne/bx.mjs (Node). Files end in .binz */
const T = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array } as const;
export type BxArray = Float32Array | Uint32Array | Int32Array | Uint16Array | Int16Array | Uint8Array | Int8Array;
export interface Bx { meta: any; a: Record<string, BxArray>; size: Record<string, number> }
/** arrays written with `small` in bx.py: p byte planes per component, differences (zigzag) from row to row in steps of q; h = triangle corners counted back from the highest number so far. What comes out is a plain array */
function unpack(d: any, buf: ArrayBuffer, base: number): BxArray {
  const out = new (T as any)[d.t](d.n) as BxArray, s = d.s, r = d.n / s, p = d.p, u = new Uint8Array(buf, base + d.o, d.n * p);
  if (d.h) { let top = 0; for (let i = 0; i < r; i++) { let v = 0; for (let k = 0; k < p; k++) v |= u[k * r + i] << (8 * k); out[i] = v ? top - v : top++; } return out; }
  for (let c = 0; c < s; c++) { const o = c * r * p, q = d.q ? d.q[c] : 1; let acc = 0; for (let i = 0; i < r; i++) { let v = 0; for (let k = 0; k < p; k++) v |= u[o + k * r + i] << (8 * k); acc += (v >>> 1) ^ -(v & 1); out[i * s + c] = acc * q; } }
  return out;
}
export function parseBx(buf: ArrayBuffer): Bx {
  const v = new DataView(buf); if (v.getUint32(0, false) !== 0x42583031) throw new Error('not a BX file');
  const n = v.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = (8 + n + 7) & ~7, a: Bx['a'] = {}, size: Bx['size'] = {};
  for (const [k, d] of Object.entries<any>(h.arrays)) { a[k] = d.p ? unpack(d, buf, base) : new (T as any)[d.t](buf, base + d.o, d.n); size[k] = d.s; }
  return { meta: h.meta, a, size };
}
export async function unzip(r: Response): Promise<ArrayBuffer> {
  if (!r.ok) throw new Error(`${r.status} ${r.url}`); const b = await r.arrayBuffer(), u = new Uint8Array(b);
  return u[0] === 0x1f && u[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; // (some servers unpack it on the way)
}
/** the dev server only knows the public files that were there when it started; asked for by their path in the repo it serves new ones too. The built game uses the plain path */
export const ROOT = (import.meta as any).env?.DEV ? 'public/biscayne/' : 'biscayne/';
export async function loadBx(path: string): Promise<Bx> { return parseBx(await unzip(await fetch(ROOT + path))); }
