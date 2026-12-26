/** The whole city's ground in few triangles, for everything beyond the full tiles: public/biscayne/ground/far.binz.  Kerbs melt into the ground, tile borders stay corner for corner, so a full tile and its simple neighbours meet without a gap.
 *  tools/biscayne/heavy.sh cpu node tools/biscayne/ground/far.mjs */
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'; import { read, write } from '../bx.mjs';
await S.ready; const G = process.env.GEO_OUT ?? 'public/biscayne/geo/', D = process.env.GROUND_OUT ?? 'public/biscayne/ground/', tiles = JSON.parse(fs.readFileSync(G + 'map.json')).tiles, ERR = +(process.env.ERR ?? .22), P = [], K = [], I = [], T = []; let n = 0, was = 0; const start = [0];
for (const [ti, [ix, iz]] of tiles.entries()) {
  const { a } = read(`${G}g_${ix}_${iz}.binz`), { pos, idx, kind } = a, F = kind.length; was += F;
  // a corner for every kind that uses it; the same kind at the same place (kerb steps aside) is one corner
  const id = new Map(), vp = [], vk = [], ni = new Uint32Array(F * 3); for (let f = 0; f < F; f++) for (let c = 0; c < 3; c++) { const v = idx[f * 3 + c], k = kind[f], h = `${pos[v * 3]},${pos[v * 3 + 1]},${pos[v * 3 + 2]},${k}`; let j = id.get(h); if (j === undefined) { id.set(h, j = vk.length); vp.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); vk.push(k); } ni[f * 3 + c] = j; }
  const vps = Float32Array.from(vp), lock = new Uint8Array(vk.length); for (let v = 0; v < vk.length; v++) { const x = vps[v * 3], z = vps[v * 3 + 2]; if (x < .01 || x > 255.99 || z < .01 || z > 255.99) lock[v] = 1; }
  const [out] = S.simplifyWithAttributes(ni, vps, 3, new Float32Array(vk.length), 1, [0], lock, 0, ERR, ['ErrorAbsolute', 'Prune', 'Permissive']);
  // out goes what looks down (undersides) and slivers of height nobody sees from afar
  const seen = new Map(), l = [], q = []; for (let f = 0; f < out.length; f += 3) { const t = [out[f], out[f + 1], out[f + 2]], [A, B, C] = t.map((v) => [vps[v * 3], vps[v * 3 + 1], vps[v * 3 + 2]]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), dy = Math.max(A[1], B[1], C[1]) - Math.min(A[1], B[1], C[1]), nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]), L = Math.hypot(nx, ny, nz); if (L < 1e-5 || ny / L < -.5 || (ny / L < .4 && dy < .35)) continue; for (const v of t) { let j = seen.get(v); if (j === undefined) { seen.set(v, j = l.length); l.push(v); } q.push(j + n); } }
  for (const v of l) { P.push(vps[v * 3], vps[v * 3 + 1], vps[v * 3 + 2]); K.push(vk[v]); T.push(ti); } for (const v of q) I.push(v); n += l.length; start.push(I.length);
}
console.log('triangles', was, '->', I.length / 3, 'corners', n); fs.mkdirSync(D, { recursive: true });
const raw = 'assets-src/biscayne/ground/far_raw.binz'; write(raw, { pos: [Float32Array.from(P), 3], kind: [Uint8Array.from(K), 1], idx: [Uint32Array.from(I), 1], start: [Uint32Array.from(start), 1] }, { tiles });
execFileSync('assets-src/biscayne/venv/bin/python', ['-c', `import sys; sys.path.insert(0, 'tools/biscayne'); import bx; a, m = bx.read('${raw}'); bx.write('${D}far.binz', a, m, small=dict(pos=(1 / 128, 1 / 512, 1 / 128), idx='delta'))`]); console.log(fs.statSync(D + 'far.binz').size / 1e6, 'MB');
