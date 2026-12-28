/** the numbers of `detailTile` (detail.ts): .1 s of work, done in a worker (raw.worker.ts) */
export function mulberry(a: number) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** 512 x 512, repeats. r,g = slope of leather grain, b = soft cloudy noise, a = fine speckle */
export function detailData(): Uint8Array {
  const S = 512, d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), rnd = mulberry(7);
  // leather: cells with rounded tops
  const G = 40, cx = new Float32Array(G * G), cy = new Float32Array(G * G), ch = new Float32Array(G * G); for (let i = 0; i < G * G; i++) { cx[i] = (i % G + .15 + rnd() * .7) / G; cy[i] = (Math.floor(i / G) + .15 + rnd() * .7) / G; ch[i] = .75 + rnd() * .25; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, gi = Math.floor(u * G), gj = Math.floor(v * G); let a = 9, b = 9, top = 1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = ((gj + j + G) % G) * G + (gi + i + G) % G; let dx = Math.abs(cx[q] - u), dy = Math.abs(cy[q] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const r = Math.hypot(dx, dy) * G; if (r < a) { b = a; a = r; top = ch[q]; } else if (r < b) b = r; } h[y * S + x] = Math.min(1, (b - a) * 2.4) ** .6 * top; }
  // clouds: sum of smooth lattices that repeat
  const cloud = new Float32Array(S * S); for (const [n, w] of [[4, .42], [8, .26], [16, .16], [32, .1], [64, .06]]) { const L = Float32Array.from({ length: n * n }, () => rnd()), at = (i: number, j: number) => L[((j + n) % n) * n + (i + n) % n]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, F = f * f * (3 - 2 * f), H = g * g * (3 - 2 * g); cloud[y * S + x] += w * ((at(i, j) * (1 - F) + at(i + 1, j) * F) * (1 - H) + (at(i, j + 1) * (1 - F) + at(i + 1, j + 1) * F) * H); } }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, gx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], gy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]; d[k * 4] = 128 + gx * 150; d[k * 4 + 1] = 128 + gy * 150; d[k * 4 + 2] = Math.max(0, Math.min(255, (cloud[k] - .5) * 380 + 128)); d[k * 4 + 3] = rnd() * 255; }
  return d;
}
