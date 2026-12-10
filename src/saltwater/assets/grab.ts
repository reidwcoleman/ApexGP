import { PACKS } from './pack.gen';

/**
 * Fetches the packed assets (tools/saltwater/pack.mjs). Files are named by their contents, so one that has been
 * fetched once is kept in the browser's cache storage for good: a second visit downloads nothing. The download is
 * unzipped as it arrives, off the main thread.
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

const store: Promise<Cache | null> = (async () => {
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

/** a pack by name (the same promise however often it is asked for); `count`: the loading bar waits for it */
export function grab(name: string, count = false): Promise<PackFile> {
  let p = pending.get(name);
  if (!p) {
    const [file, size] = PACKS[name];
    if (count) progress.want += size;
    p = (async () => {
      const url = BASE + file;
      const c = await store;
      let res = await c?.match(url).catch(() => undefined);
      if (!res) {
        res = await fetch(url);
        if (!res.ok) throw new Error(`${file}: ${res.status}`);
        if (c) void c.put(url, res.clone()).catch(() => undefined);
      }
      const tally = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(chunk, ctl) {
          if (count) progress.got += chunk.byteLength;
          ctl.enqueue(chunk);
        },
      });
      const buf = await new Response(res.body!.pipeThrough(tally).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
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
