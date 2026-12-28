import { ROOT } from './bx';
import { inKeys } from './play/save';
/** Files in bundles. The built game does not ship a thousand small files: `tools/biscayne/packs.mjs` (called by vite.config.ts) puts them together into some twenty packs and writes `packs/index.json` (which file lies where).
 *  Here every `fetch` of a file of the game is answered out of its pack; a pack is fetched when the first of its files is asked for, those marked `first` at once. In development nothing is packed and everything goes through as it is.
 *  Pictures loaded through three's TextureLoader (an <img>) and files that workers fetch are not packed: they never come by here.
 *  A pack: "PK01", u32 length of the list, the list {name: [offset, bytes]} as JSON, then the files */
interface Index { packs: { file: string; size: number; first?: boolean; /** only for who begins in the Keys: the house, the truck */ keys?: boolean; /** only for who does not */ city?: boolean }[]; files: Record<string, number> }
export type Pack = { get(name: string): Blob | null; names: string[] };
/** bytes that came so far, and how many are awaited before the first frame (loading.ts) */ export const meter = { got: 0, want: 34e6, begun: 0 };
const TYPES: Record<string, string> = { json: 'application/json', webp: 'image/webp', jpg: 'image/jpeg' }, type = (n: string) => TYPES[n.slice(n.lastIndexOf('.') + 1)] ?? 'application/octet-stream', plain = globalThis.fetch.bind(globalThis);
/** reads an answer to its end and counts on the way */
async function counted(r: Response): Promise<Blob> { if (!r.ok) throw new Error(`${r.status} ${r.url}`); if (!r.body) return r.blob(); const l: BlobPart[] = [], rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) return new Blob(l); l.push(value as any); meter.got += value.length; } }
export async function unpack(b: Blob): Promise<Pack> { const h = new DataView(await b.slice(0, 8).arrayBuffer()); if (h.getUint32(0, false) !== 0x504b3031) throw new Error('not a pack'); const n = h.getUint32(4, true), list = JSON.parse(await b.slice(8, 8 + n).text()) as Record<string, [number, number]>, base = 8 + n; return { names: Object.keys(list), get(k) { const e = list[k]; return e ? b.slice(base + e[0], base + e[0] + e[1], type(k)) : null; } }; }
export const loadPack = async (path: string) => unpack(await counted(await plain(ROOT + path)));
/** the small copies of the largest pictures (tools/biscayne/first.py); null = none, then the real ones are used from the start */ let few: Promise<Pack | null> | undefined; export const small = () => (few ??= loadPack('first.pack').catch(() => null));
export async function openPacks() {
  let ix: Index | null = null; if (!(import.meta as any).env?.DEV) ix = await plain(ROOT + 'packs/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const up = new Map<number, Promise<Pack>>(), pack = (i: number) => up.get(i) ?? up.set(i, loadPack('packs/' + ix!.packs[i].file).catch((e) => { up.delete(i); throw e; })).get(i)!;
  if (ix) { const south = inKeys(new URLSearchParams(location.search)), now = (p: Index['packs'][number]) => p.first || (south ? p.keys : p.city); meter.want = ix.packs.reduce((a, p) => a + (now(p) ? p.size : 0), 0) + 3.6e6; ix.packs.forEach((p, i) => { if (now(p)) pack(i).catch(() => {}); }); }
  globalThis.fetch = (u: any, o?: any) => { if (typeof u !== 'string' || !u.startsWith(ROOT)) return plain(u, o); const k = u.slice(ROOT.length).replace(/^\w+\/\.\.\//, ''), i = ix?.files[k]; if (i !== undefined) return pack(i).then((p) => new Response(p.get(k), { headers: { 'content-type': type(k) } })); return document.body.dataset.ready ? plain(u, o) : plain(u, o).then(async (r) => (r.ok ? new Response(await counted(r), { status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? type(k) } }) : r)); };
}
/** something to be done after the first drive has begun, one after the other, each when the picture has had time to breathe */
/** when each began and ended, how many were left (for tests) */ export const done: [number, number, number][] = [];
const line: (() => Promise<void> | void)[] = []; let going = false; export const pause = (ms = 0) => new Promise<void>((r) => (ms ? setTimeout(() => requestAnimationFrame(() => r()), ms) : requestAnimationFrame(() => r())));
export function afterwards(job: () => Promise<void> | void) { line.push(job); if (going) return; going = true; void (async () => { while (!document.body.dataset.ready) await pause(300); await pause(1200); for (let j; (j = line.shift());) { const t0 = performance.now(); try { await j(); } catch (e) { console.warn('later:', e); } done.push([Math.round(t0), Math.round(performance.now()), line.length]); await pause(30); } going = false; })(); }
