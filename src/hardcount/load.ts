/** Fetch a gzipped file and unpack it (GitHub Pages doesn't compress these itself). */
export async function gz(url: string, on?: (n: number) => void): Promise<ArrayBuffer> {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); let s = r.body!; if (on) s = s.pipeThrough(new TransformStream({ transform(c, k) { on(c.byteLength); k.enqueue(c); } }));
  const b = await new Response(s).arrayBuffer(), h = new Uint8Array(b, 0, 2); if (h[0] !== 0x1f || h[1] !== 0x8b) return b; // (a server that already unpacked it)
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'hardcount/';
