import { Island, N } from './island.ts';
import { SIZE } from './shared.ts';

/**
 * The island, worked out once when the site is built (tools/kitefall/bake.mjs) and only read here: a slow machine spends seconds on it.
 * It's what `new Island(7)` makes, its heights to the nearest 1/128 m and everything else to a millimetre. Without the file the game works it out itself.
 */
const ARRAYS = ['h', 'tone', 'splat', 'wet', 'cellUse'], SKIP = new Set([...ARRAYS, 'r', 'r2', 'walks', 'roadD', 'late', 'pads']);
type Raw = Record<string, unknown>;
/** each channel by itself, each value as the change from the one before it (heights: the change of the change): small, once squeezed */
export function pack(I: Island): Uint8Array {
  const raw = I as unknown as Raw, out: Uint8Array[] = [], h = raw.h as Float32Array, lo = new Uint8Array(h.length), hi = new Uint8Array(h.length);
  for (let z = 0; z < N; z++) for (let x = 0, p = 0, d = 0; x < N; x++) {
    const i = z * N + x, v = Math.round(h[i] * 128), q = v - p - d, u = (q << 1) ^ (q >> 31);
    (d = v - p), (p = v), (lo[i] = u & 255), (hi[i] = (u >> 8) & 255);
  }
  out.push(lo, hi);
  for (const [k, bits] of [['tone', 1], ['splat', 0]] as [string, number][]) for (let c = 0; c < 4; c++) {
    const t = raw[k] as Uint8Array, b = new Uint8Array(t.length / 4);
    // (the colours of the ground to one part in a hundred and twenty-eight: nobody can tell, and it's a third smaller)
    for (let i = 0, p = 0; i < b.length; i++) { if (i % SIZE === 0) p = 0; const v = t[i * 4 + c] >> bits; b[i] = (v - p) & 255; p = v; }
    out.push(b);
  }
  out.push(new Uint8Array((raw.wet as Int16Array).slice().buffer), (raw.cellUse as Uint8Array).slice());
  const rest: Raw = {};
  for (const k of Object.keys(raw)) if (!SKIP.has(k)) rest[k] = raw[k];
  const js = new TextEncoder().encode(JSON.stringify(rest, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v)));
  const all = new Uint8Array(4 + js.length + out.reduce((n, a) => n + a.length, 0));
  new DataView(all.buffer).setUint32(0, js.length, true);
  all.set(js, 4);
  let at = 4 + js.length;
  for (const a of out) all.set(a, at), (at += a.length);
  return all;
}
export function unpack(b: Uint8Array): Island {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), rest = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Raw, h = new Float32Array(N * N), M = SIZE * SIZE;
  let at = 4 + n;
  const take = (k: number) => b.subarray(at, (at += k)), lo = take(N * N), hi = take(N * N);
  for (let z = 0, i = 0; z < N; z++) for (let x = 0, p = 0, d = 0; x < N; x++, i++) { const u = lo[i] | (hi[i] << 8); d += (u >>> 1) ^ -(u & 1); p += d; h[i] = p / 128; }
  const four = (bits: number) => { const t = new Uint8Array(M * 4); for (let c = 0; c < 4; c++) { const s = take(M); for (let z = 0, i = 0; z < SIZE; z++) for (let x = 0, p = 0; x < SIZE; x++, i++) { p = (p + s[i]) & 255; t[i * 4 + c] = p << bits; } } return t; };
  const tone = four(1), splat = four(0), wet = new Int16Array(take(N * N * 2).slice().buffer), cellUse = b.slice(at);
  return Object.assign(Object.create(Island.prototype) as object, rest, { h, tone, splat, wet, cellUse, walks: new WeakMap() }) as unknown as Island;
}
declare const __ISLE__: string;
/** the ready-made one, if it can be had */
export async function fetchIsle(base: string): Promise<Island | null> {
  const name = typeof __ISLE__ === 'string' ? __ISLE__ : '';
  if (!name) return null;
  try {
    const r = await fetch(base + name);
    if (!r.ok || !r.body) return null;
    return unpack(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
  } catch (e) { console.warn('the island is worked out here instead', e); return null; }
}
