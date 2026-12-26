import * as THREE from 'three/webgpu';
/** A patch of wind-blown water that tiles in space and in time: slopes (r = along x, g = along z), their squares (b, for the roughness of water too far to see its waves) and height (a).
 *  FRAMES pictures; the longest waves are a third of the tile, the shortest a 48th. Made at the start (a quarter of a second), nothing to download */
export const FRAMES = 48, SIZE = 256; /** slope at the ends of the 8-bit range, in units of the rms slope */ export const RANGE = 3.6;
function fft(re: Float32Array, im: Float32Array, n: number, off: number, step: number) {
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const p = off + i * step, q = off + j * step; let t = re[p]; re[p] = re[q]; re[q] = t; t = im[p]; im[p] = im[q]; im[q] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = 2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1; for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const p = off + (i + k) * step, q = p + h * step, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
export function waveTexture(): THREE.DataArrayTexture {
  const N = SIZE, data = new Uint8Array(N * N * 4 * FRAMES); let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd());
  // half of the plane of waves; the other half mirrors it, so that the heights are real numbers
  const list: { i: number; j: number; ar: number; ai: number; w: number }[] = []; let v = 0; for (let j = -48; j <= 48; j++) for (let i = -48; i <= 48; i++) { const k = Math.hypot(i, j); if (k < 2.9 || k > 48) continue; const c = i / k; if (c < -.35) continue; /* the wind blows along +x */ const dir = .12 + Math.max(0, c) ** 2, a = Math.pow(k, -1.95) * dir * Math.exp(-((k / 40) ** 4)); const e = { i, j, ar: gauss() * a, ai: gauss() * a, w: Math.max(1, Math.round(9.6 * Math.sqrt(k / 48))) }; list.push(e); v += (e.ar * e.ar + e.ai * e.ai) * k * k; }
  const s = 1 / Math.sqrt(v * 2), sr = new Float32Array(N * N), si = new Float32Array(N * N), hr = new Float32Array(N * N), hi = new Float32Array(N * N), at = (i: number, j: number) => ((j + N) % N) * N + (i + N) % N; // height is given in tiles of length
  for (let f = 0; f < FRAMES; f++) { sr.fill(0); si.fill(0); hr.fill(0); hi.fill(0);
    for (const e of list) { const p = -2 * Math.PI * e.w * f / FRAMES, c = Math.cos(p), n = Math.sin(p), r = (e.ar * c - e.ai * n) * s, m = (e.ar * n + e.ai * c) * s, a = at(e.i, e.j), b = at(-e.i, -e.j); // slope x = i kx h, slope z = i kz h, both in one transform: X + iZ
      hr[a] += r; hi[a] += m; hr[b] += r; hi[b] -= m; const xr = -m * e.i, xi = r * e.i, zr = -m * e.j, zi = r * e.j; sr[a] += xr - zi; si[a] += xi + zr; sr[b] += xr + zi; si[b] += -xi + zr; }
    for (const [re, im] of [[sr, si], [hr, hi]] as const) { for (let j = 0; j < N; j++) fft(re, im, N, j * N, 1); for (let i = 0; i < N; i++) fft(re, im, N, i, N); }
    const o = f * N * N * 4; for (let q = 0; q < N * N; q++) { const x = sr[q], z = si[q]; data[o + q * 4] = Math.max(0, Math.min(255, (x / RANGE * .5 + .5) * 255 + .5)); data[o + q * 4 + 1] = Math.max(0, Math.min(255, (z / RANGE * .5 + .5) * 255 + .5)); data[o + q * 4 + 2] = Math.min(255, (x * x + z * z) / (RANGE * RANGE) * 255 + .5); data[o + q * 4 + 3] = Math.max(0, Math.min(255, (hr[q] * 5 * .5 + .5) * 255)); } }
  const t = new THREE.DataArrayTexture(data as any, N, N, FRAMES); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
