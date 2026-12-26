/** One picture -> all its levels, ready for the graphics chip. `planes` = four grey pictures under each other that become the four channels of one (ground/kit.ts). See finer.ts */
self.onmessage = async (e: MessageEvent) => {
  const { id, blob, w, h, srgb, planes, raw } = e.data as { id: number; blob: Blob; w: number; h: number; srgb: boolean; planes: boolean; raw: boolean };
  try {
    const im = await createImageBitmap(blob, { colorSpaceConversion: 'none', ...(raw ? { premultiplyAlpha: 'none' } : {}) }), H = planes ? h * 4 : h, c = new OffscreenCanvas(w, H), g = c.getContext('2d', { willReadFrequently: true })!; g.globalCompositeOperation = 'copy'; g.drawImage(im, 0, 0, w, H); im.close(); const d = g.getImageData(0, 0, w, H).data; let a = new Uint8Array(d.buffer);
    if (planes) { const m = w * h, o = new Uint8Array(m * 4); for (let k = 0; k < m; k++) { o[k * 4] = d[k * 4]; o[k * 4 + 1] = d[(m + k) * 4]; o[k * 4 + 2] = d[(2 * m + k) * 4]; o[k * 4 + 3] = d[(3 * m + k) * 4]; } a = o; }
    const out = [a], lin = Float32Array.from({ length: 256 }, (_, i) => (srgb ? (i / 255) ** 2.2 : i / 255)); for (let W = w, Q = h; W > 1 || Q > 1;) { const p = out[out.length - 1], x = Math.max(1, W >> 1), y = Math.max(1, Q >> 1), o = new Uint8Array(x * y * 4), sx = W > 1 ? 1 : 0, sy = Q > 1 ? 1 : 0; for (let j = 0; j < y; j++) for (let i = 0; i < x; i++) { const q = ((j << sy) * W + (i << sx)) * 4, r = q + sx * 4, s = q + sy * W * 4, t = s + sx * 4, n = (j * x + i) * 4; for (let k = 0; k < 4; k++) if (k < 3 && srgb) o[n + k] = Math.round(((lin[p[q + k]] + lin[p[r + k]] + lin[p[s + k]] + lin[p[t + k]]) / 4) ** (1 / 2.2) * 255); else o[n + k] = (p[q + k] + p[r + k] + p[s + k] + p[t + k] + 2) >> 2; } out.push(o); W = x; Q = y; }
    (self as any).postMessage({ id, out }, out.map((x) => x.buffer));
  } catch (err) { (self as any).postMessage({ id, bad: String(err) }); }
};
