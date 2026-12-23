// Is anything in anybody's way? An egg walks, without jumping, up and down every flight of stairs (in the middle and near both sides), up every ladder and off its top,
// and from every open cell to the open cells beside it. node tools/sunny/walk.mjs [map|all]
import fs from 'node:fs'; import { ground, Match } from '../../src/sunny/match.ts'; import { MAP_IDS, MAPS } from '../../src/sunny/maps.ts';
const kit = JSON.parse(fs.readFileSync('public/sunny/kit.json')), m = process.argv[2] ?? 'all'; let bad = 0;
for (const id of m === 'all' ? MAP_IDS : [m]) {
  const M = MAPS[id], g = ground(id, kit), q = new Match(g, 'ffa', 'soft'), a = q.add('walker', false), W = M.w / 2, D = M.d / 2, say = (t) => { bad++; console.log(`  ${id}: ${t}`); }, name = (x, z) => `${Math.floor(x / 2 + W / 2)}, ${Math.floor(z / 2 + D / 2)}`;
  // from one point straight at another; how near it gets, and how high it ends
  const go = (from, to, t = 0) => { const yaw = Math.atan2(-(to.x - from.x), -(to.z - from.z)), l = Math.hypot(to.x - from.x, to.z - from.z), ux = (to.x - from.x) / l, uz = (to.z - from.z) / l; q.put(a, { x: from.x, y: from.y + 0.03, z: from.z }, yaw); let far = 0; const T = t || l / 2.2 + 0.8; for (let s = 0; s < T && far < l - 0.1; s += 1 / 60) { q.move(a, { mx: 0, mz: -1, jump: false, aim: false }, 1 / 60); far = Math.max(far, (a.x - from.x) * ux + (a.z - from.z) * uz); } return { left: l - far, y: a.y, side: Math.abs((a.x - from.x) * uz - (a.z - from.z) * ux) }; };
  const flights = new Map(M.stairs.map((s) => [`${s.x},${s.z},${s.y0}`, s])); let n = 0;
  for (const s of M.stairs) {
    const above = flights.has(`${s.x + s.dx * 2},${s.z + s.dz * 2},${s.y0 + 2}`), below = flights.has(`${s.x - s.dx * 2},${s.z - s.dz * 2},${s.y0 - 2}`), F = below ? 0.95 : 1.7, T = above ? 0.95 : 1.7, r = [];
    for (const e of [0, -0.45, 0.45]) { const P = (k, y) => ({ x: s.x + s.dx * k - s.dz * e, y, z: s.z + s.dz * k + s.dx * e }), lo = P(-F, s.y0 + (below ? 0.05 : 0)), hi = P(T, s.y0 + 2 - (above ? 0.05 : 0)), u = go(lo, hi), d = go(hi, lo); if (u.left > 0.25 || u.y < s.y0 + 1.6) r.push(`up ${e < 0 ? 'on one side' : e ? 'on the other side' : 'in the middle'}, ${u.left.toFixed(1)} short at height ${(u.y - s.y0).toFixed(1)}`); if (d.left > 0.25 || d.y > s.y0 + 0.5) r.push(`down ${e < 0 ? 'on one side' : e ? 'on the other side' : 'in the middle'}, ${d.left.toFixed(1)} short`); n++; }
    // room for a head all the way
    for (let k = -1; k <= 1; k += 0.25) { const h = g.solid.ray(s.x + s.dx * k, s.y0 + 1 + k + 0.2, s.z + s.dz * k, 0, 1, 0, 1.5); if (h && h.d < 1.35) { r.push(`only ${(h.d + 0.2).toFixed(1)} of height over them`); break; } }
    if (r.length) say(`stairs at ${name(s.x, s.z)} (height ${s.y0}): ${r.join('; ')}`);
  }
  for (const l of M.ladders) { const u = go({ x: l.x - l.dx * 0.1, y: l.y0, z: l.z - l.dz * 0.1 }, { x: l.x + l.dx * 2, y: l.y1, z: l.z + l.dz * 2 }, 3); if (u.left > 0.4 || u.y < l.y1 - 0.2) say(`ladder at ${name(l.x, l.z)} (height ${l.y0}): ${u.left.toFixed(1)} short, at height ${(u.y - l.y0).toFixed(1)} of ${l.y1 - l.y0}`); }
  // open cells side by side, on one level: a thing to hide behind may fill a cell, but not reach into the ones round it
  const open = new Set(), top = (x, z, y) => { const f = g.solid.floor(x, y + 0.4, z, 0.3, 0.8); return f > y - 0.1 && f < y + 0.1 && !M.inside(x, y + 0.3, z); };
  const things = new Set([...flights.keys()]); const full = []; let pairs = 0;
  for (let y = 0; y <= 8; y += 2) for (let x = -W + 1; x < W; x += 2) for (let z = -D + 1; z < D; z += 2) { if (!top(x, z, y) || things.has(`${x},${z},${y}`)) continue; let clear = true; for (const [i, j] of [[0, 0], [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) if (!top(x + i, z + j, y)) clear = false; for (let k = 0; k < 8 && clear; k++) { const h = g.solid.ray(x, y + 0.45, z, Math.cos(k * 0.785), 0, Math.sin(k * 0.785), 0.6); if (h) clear = false; } if (g.solid.ray(x, y + 0.2, z, 0, 1, 0, 1.6)) clear = false; if (!clear) full.push([x, z, y]); if (clear) open.add(`${x},${z},${y}`); }
  for (const c of open) { const [x, z, y] = c.split(',').map(Number); for (const [i, j] of [[2, 0], [0, 2]]) if (open.has(`${x + i},${z + j},${y}`)) { pairs++; for (const [p, r] of [[{ x, y, z }, { x: x + i, y, z: z + j }], [{ x: x + i, y, z: z + j }, { x, y, z }]]) { const u = go(p, r); if (u.left > 0.2 || Math.abs(u.y - y) > 0.15 || u.side > 0.3) { say(`between ${name(p.x, p.z)} and ${name(r.x, r.z)}, height ${y}: ${u.left.toFixed(1)} short, ends at ${u.y.toFixed(1)}, ${u.side.toFixed(1)} aside`); break; } } } }
  // something that fills a cell where there is only one way through, or at the foot of a ladder
  const free = (x, z, y) => open.has(`${x},${z},${y}`) || flights.has(`${x},${z},${y}`), rung = new Set(M.ladders.map((l) => `${l.x},${l.z},${l.y0}`)), pass = (x, z, y) => free(x, z, y) || rung.has(`${x},${z},${y}`);
  for (const [x, z, y] of full) { if (rung.has(`${x},${z},${y}`)) continue; const [e, w, n, s] = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([i, j]) => pass(x + i, z + j, y)); if ((e && w && !n && !s) || (n && s && !e && !w)) say(`something plugs the way through ${name(x, z)}, height ${y}`); }
  for (const l of M.ladders) if (!M.stairs.some((q) => q.x + q.dx * 2 === l.x && q.z + q.dz * 2 === l.z && q.y0 + 2 === l.y0) && !M.ladders.some((q) => q.x + q.dx * 2 === l.x && q.z + q.dz * 2 === l.z && q.y1 === l.y0) && ![[2, 0], [-2, 0], [0, 2], [0, -2]].some(([i, j]) => pass(l.x + i, l.z + j, l.y0))) say(`no way to the foot of the ladder at ${name(l.x, l.z)}, height ${l.y0}`);
  console.log(`${id}: ${M.stairs.length} flights, ${M.ladders.length} ladders, ${open.size} open cells, ${pairs} ways between them`);
}
console.log(bad ? `${bad} in the way` : 'nothing in the way'); process.exit(bad ? 1 : 0);
