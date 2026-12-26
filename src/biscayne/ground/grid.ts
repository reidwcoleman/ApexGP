/** Triangles of a tile sorted into 64 x 64 squares, for asking heights. Used by the worker, so that the frame does not wait for it (shared.ts takes the result) */
export const CELLS = 64;
export function groundGrid(x0: number, z0: number, s: number, pos: Float32Array, idx: Uint32Array | Uint16Array): { start: Uint32Array; list: Uint32Array } {
  const N = CELLS, T = idx.length / 3, cnt = new Uint32Array(N * N + 1), box = new Uint8Array(T * 4), q = (v: number) => Math.max(0, Math.min(N - 1, Math.floor(v / s * N)));
  for (let t = 0; t < T; t++) { const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3, i0 = q(Math.min(pos[a], pos[b], pos[c]) - x0), i1 = q(Math.max(pos[a], pos[b], pos[c]) - x0), j0 = q(Math.min(pos[a + 2], pos[b + 2], pos[c + 2]) - z0), j1 = q(Math.max(pos[a + 2], pos[b + 2], pos[c + 2]) - z0); box[t * 4] = i0; box[t * 4 + 1] = i1; box[t * 4 + 2] = j0; box[t * 4 + 3] = j1; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cnt[j * N + i + 1]++; }
  for (let i = 0; i < N * N; i++) cnt[i + 1] += cnt[i]; const at = cnt.slice(), list = new Uint32Array(cnt[N * N]); for (let t = 0; t < T; t++) for (let j = box[t * 4 + 2]; j <= box[t * 4 + 3]; j++) for (let i = box[t * 4]; i <= box[t * 4 + 1]; i++) list[at[j * N + i]++] = t;
  return { start: cnt, list };
}
