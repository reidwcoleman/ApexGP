import { PACKS } from './pack.gen';

/**
 * Fetches the packed assets (tools/saltwater/pack.mjs). Files are named by their contents, so one that has been
 * fetched once is kept in the browser's cache storage for good: a second visit downloads nothing. A download that
 * stalls is tried again, and one is unzipped off the main thread.
 */

const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'saltwater/pack/';
const STORE = 'saltwater-packs';
const pending = new Map<string, Promise<PackFile>>();
/** bytes wanted and received so far of the packs the loading bar counts */
export const progress = { want: 0, got: 0 };

export interface PackFile {
  header: Record<string, unknown>;
  bytes(at: [number, number]): Uint8Array<ArrayBuffer>;
}

/** a promise, or `or` if it hasn't settled in time (the browser's storage can hang on a full or locked-down machine) */
const within = <T,>(p: Promise<T>, ms: number, or: T): Promise<T> => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(or), ms))]);

const opening: Promise<Cache | null> = (async () => {
  try {
    const c = await caches.open(STORE);
    // drop what an older version of the game left behind
    const live = new Set(Object.values(PACKS).map((p) => p[0]));
    void c.keys().then((ks) => ks.forEach((k) => !live.has(k.url.split('/').pop()!) && void c.delete(k)));
    return c;
  } catch {
    return null; // (no cache storage here: a plain download)
  }
})();

const store = within(opening, 1500, null);

/** a whole file. A download that stops arriving is dropped and tried again, four times in all */
async function pull(url: string, count: boolean): Promise<Blob> {
  for (let k = 0; ; k++) {
    const stop = new AbortController();
    let got = 0, timer = 0;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), 15000) as unknown as number;
    };
    try {
      wait();
      const res = await fetch(url, { signal: stop.signal });
      if (!res.ok) throw new Error(`${url.split('/').pop()}: ${res.status}`);
      const parts: Uint8Array<ArrayBuffer>[] = [], r = res.body!.getReader();
      for (;;) {
        const { done, value } = await r.read();
        if (done) break;
        wait();
        parts.push(value as Uint8Array<ArrayBuffer>);
        got += value.byteLength;
        if (count) progress.got += value.byteLength;
      }
      clearTimeout(timer);
      return new Blob(parts);
    } catch (e) {
      clearTimeout(timer);
      if (count) progress.got -= got;
      if (k >= 3) throw e;
      await new Promise((r) => setTimeout(r, 400 * 2 ** k));
    }
  }
}

/** a pack by name (the same promise however often it is asked for); `count`: the loading bar waits for it */
export function grab(name: string, count = false): Promise<PackFile> {
  let p = pending.get(name);
  if (!p) {
    const [file, size] = PACKS[name];
    if (count) progress.want += size;
    p = (async () => {
      const url = BASE + file;
      const c = await store;
      const open = (b: Blob) => new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const kept = c ? await within(c.match(url).catch(() => undefined), 3000, undefined) : undefined;
      let buf: ArrayBuffer | null = null;
      if (kept) {
        buf = await kept.blob().then(open).catch(() => null); // (a copy cut short: fetched afresh)
        if (buf && count) progress.got += size;
      }
      if (!buf) {
        const blob = await pull(url, count);
        buf = await open(blob);
        if (c) void c.put(url, new Response(blob)).catch(() => undefined);
      }
      const dv = new DataView(buf);
      if (dv.getUint32(0, true) !== 0x31505753) throw new Error('bad pack ' + file);
      const hl = dv.getUint32(4, true);
      const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
      return { header, bytes: ([o, l]) => new Uint8Array(buf, 8 + hl + o, l) };
    })();
    pending.set(name, p);
  }
  return p;
}

/** let a pack's bytes go once it has been used */
export function drop(name: string) {
  pending.delete(name);
}

/** an image in a pack, decoded off the main thread */
export function picture(f: PackFile, at: [number, number], flip = false): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([f.bytes(at)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'from-image' });
}

/** the sky files in PRESETS order are named after their photo */
export const skyPack = (file: string) => 'sky_' + file.replace(/_puresky\.hdr$/, '').replace(/[^a-z0-9]+/g, '_');

/**
 * Work on the graphics card that arrives while the game runs (texture uploads, a sky's environment): done at the start
 * of a frame, before anything is drawn, one piece a frame. (Done between frames it can leave the canvas blank for one.)
 */
const jobs: (() => void)[] = [];
let running = false;
export const inFrame = (): Promise<void> => (running ? new Promise((r) => jobs.push(r)) : Promise.resolve());
export function frameJobs() {
  running = true;
  jobs.shift()?.();
}
