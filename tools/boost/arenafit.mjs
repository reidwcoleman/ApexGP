// How well sim/shape.ts matches the real arena: every measured wheel contact (point + slope, f32 ×6 each,
// from recordings of the real game) against the nearest triangle, by region.
//   node --experimental-transform-types --no-warnings tools/boost/arenafit.mjs <contacts.f32> [worst]
import { readFileSync } from 'node:fs';
import { goalSurfaces, SHAPE, shellMesh } from '../../src/boost/sim/shape.ts';
const T = [];
const take = (m) => { for (let i = 0; i < m.t.length; i += 3) T.push([0, 1, 2].map((k) => m.v.slice(m.t[i + k] * 3, m.t[i + k] * 3 + 3))); };
take(shellMesh());
for (const s of [-1, 1]) for (const m of Object.values(goalSurfaces(s))) take(m);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const C = 80, G = new Map(), key = (x, y, z) => (x + 200) * 1e6 + (y + 200) * 1e3 + z + 100;
const tri = T.map(([a, b, c]) => { const n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n); return { a, b, c, n: n.map((v) => v / l) }; });
tri.forEach((t) => { const lo = [0, 1, 2].map((k) => Math.floor((Math.min(t.a[k], t.b[k], t.c[k]) - 30) / C)), hi = [0, 1, 2].map((k) => Math.floor((Math.max(t.a[k], t.b[k], t.c[k]) + 30) / C));
  for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const mid = [(x + .5) * C, (y + .5) * C, (z + .5) * C]; if (Math.abs(dot(sub(mid, t.a), t.n)) > C * .87 + 30) continue; const k = key(x, y, z); (G.get(k) ?? G.set(k, []).get(k)).push(t); } });
const seg = (p, a, b) => { const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d))); return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t); };
const dist = (p, t) => { const h = dot(sub(p, t.a), t.n); const ins = dot(cross(sub(t.b, t.a), sub(p, t.a)), t.n) >= 0 && dot(cross(sub(t.c, t.b), sub(p, t.b)), t.n) >= 0 && dot(cross(sub(t.a, t.c), sub(p, t.c)), t.n) >= 0; return ins ? Math.abs(h) : Math.min(seg(p, t.a, t.b), seg(p, t.b, t.c), seg(p, t.c, t.a)); };
const b = readFileSync(process.argv[2]), M = new Float32Array(b.buffer, b.byteOffset, b.length / 4), R = {}, worst = +(process.argv[3] ?? 0), W = [];
for (let i = 0; i < M.length; i += 6) { const p = [M[i], M[i + 1], M[i + 2]], n = [M[i + 3], M[i + 4], M[i + 5]], x = Math.abs(p[0]), y = Math.abs(p[1]), z = p[2];
  let d = 99, tn = null; for (const t of G.get(key(Math.floor(p[0] / C), Math.floor(p[1] / C), Math.floor(z / C))) ?? []) { const e = dist(p, t); if (e < d - 1e-3 || (e < d + 1e-3 && tn && Math.abs(dot(t.n, n)) > Math.abs(dot(tn, n)))) { d = e; tn = t.n; } }
  d = Math.min(d, Math.abs(z), Math.abs(SHAPE.Z - z), y < 5120 ? Math.abs(SHAPE.X - x) : 99);
  const a = Math.atan2(Math.abs(n[1]), Math.abs(n[0])) * 57.29578;
  const g = y > 5121 ? (Math.abs(n[0]) < .01 ? 'goal floor/back/roof' : Math.abs(n[1]) < .06 ? 'goal side edges' : 'goal corners') : y > 5000 && x < 900 ? 'round the posts' : (z < 260 ? 'ramp ' : z > 1500 ? 'top ' : 'wall ') + (Math.abs(n[2]) > .9999 ? 'flat' : a < .5 ? 'side' : a > 89.5 && x > 1344 ? 'back' : x < 1344 && y > 4900 ? 'by goal' : Math.abs(a - 45) < .1 && x > 3190 ? 'corner' : y < 4240 ? 'side join' : 'back join');
  (R[g] ??= []).push(d); if (worst) W.push([d, ...p, ...n]); }
for (const g of Object.keys(R).sort()) { const v = R[g].sort((p, q) => p - q), q = (f) => v[Math.floor(f * (v.length - 1))].toFixed(3); console.log(g.padEnd(22), String(v.length).padStart(6), 'half', q(.5), '90%', q(.9), '99%', q(.99), 'max', q(1)); }
const all = Object.values(R).flat(); console.log('all', all.length, 'within 0.05:', (100 * all.filter((d) => d < .05).length / all.length).toFixed(1) + '%', 'within 0.5:', (100 * all.filter((d) => d < .5).length / all.length).toFixed(1) + '%', 'within 2:', (100 * all.filter((d) => d < 2).length / all.length).toFixed(2) + '%');
if (worst) for (const w of W.sort((p, q) => q[0] - p[0]).slice(0, worst)) console.log(w.map((v) => v.toFixed(3)).join(' '));
