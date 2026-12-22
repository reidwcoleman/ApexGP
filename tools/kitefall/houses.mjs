// node tools/kitefall/houses.mjs [--list]: walks into every building on the island, never jumping, and reports what can't be reached
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] }), p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto("http://localhost:5291/kitefall.html", { waitUntil: "commit" });
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
const R = await p.evaluate(() => {
  const S = kf.w.solids, I = kf.w.isl, HALF = S.half ?? (Math.sqrt(S.cells.length) * 4) / 2, Q = 0.4, houses = new Map(), out = [];
  for (const r of I.rooms) { const k = r.i + ',' + r.k; const h = houses.get(k) ?? houses.set(k, { i: r.i, k: r.k, w: r.w, d: r.d, kind: r.kind, j: 1e9, fl: [] }).get(k); h.j = Math.min(h.j, r.j); h.fl.push(r); }
  for (const h of houses.values()) {
    const x0 = h.i * 4 - HALF, z0 = h.k * 4 - HALF, x1 = x0 + h.w * 4, z1 = z0 + h.d * 4, M = 3.2, seen = new Map(), q = [], key = (a, c, y) => a * 4000 + c + Math.round(y * 2.5) * 16e6;
    const add = (a, c, y, from) => { const k = key(a, c, y); if (seen.has(k) || seen.has(key(a, c, y + 0.4)) || seen.has(key(a, c, y - 0.4))) return; seen.set(k, { a, c, y, from }); q.push(k); };
    const na = Math.ceil((x1 - x0 + 2 * M) / Q), nc = Math.ceil((z1 - z0 + 2 * M) / Q), X = (a) => x0 - M + a * Q, Z = (c) => z0 - M + c * Q;
    for (let a = 0; a <= na; a++) for (let c = 0; c <= nc; c++) if (a < 2 || c < 2 || a > na - 2 || c > nc - 2) { const y = S.floorAt(X(a), Z(c), h.j * 3.2 + 1.2, 0.2).y; if (S.clear(X(a), y, Z(c), 0.36, 1.75, true)) add(a, c, y, null); }
    while (q.length) {
      const n = seen.get(q.shift());
      for (const [da, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = n.a + da, c = n.c + dc;
        if (a < 0 || c < 0 || a > na || c > nc) continue;
        const y = S.floorAt(X(a), Z(c), n.y + 0.6, 0.2).y;
        if (y < n.y - 1.1 || !S.clear(X(a), y, Z(c), 0.36, 1.75, true)) continue;
        add(a, c, y, n);
      }
    }
    const at = (x, z, y, r) => { for (const n of seen.values()) if (Math.abs(X(n.a) - x) < r && Math.abs(Z(n.c) - z) < r && Math.abs(n.y - y) < 0.9) return true; return false; };
    const bad = [], miss = [];
    for (const f of h.fl) {
      const y = f.j * 3.2;
      let cells = 0, ok = 0;
      for (const c of f.cells) { if (c.hole || c.up || I.props.some((q) => q.t === 'dome' && q.on === `f,${c.a},${f.j},${c.b}`)) continue; cells++; if (at(c.a * 4 - HALF + 2, c.b * 4 - HALF + 2, y, 1.7)) ok++; else miss.push(c.l + (f.roof ? 'roof' : f.f)); }
      if (ok < cells) bad.push(ok ? `floor ${f.f}: ${ok}/${cells} cells` : `floor ${f.f}: no way up`);
    }
    for (const [n, L] of [['chest', I.chests], ['loot', I.loot]]) for (const s of L) if (s.x > x0 && s.x < x1 && s.z > z0 && s.z < z1 && s.y > h.j * 3.2 - 1 && s.y < (h.j + 9) * 3.2 && !at(s.x, s.z, s.y, 1.5)) bad.push(`${n} out of reach at +${(s.y - h.j * 3.2).toFixed(1)} (${(s.x - x0).toFixed(1)},${(s.z - z0).toFixed(1)})`);
    // how many ways in: doorways whose both sides were walked
    let ways = 0; for (const s of I.pieces) if (s.kind === 'wall' && s.j === h.j && (s.v === 'door' || s.v === 'arch') && s.i >= h.i && s.i <= h.i + h.w && s.k >= h.k && s.k <= h.k + h.d) { const r = s.rot & 1, edge = r ? s.i === h.i || s.i === h.i + h.w : s.k === h.k || s.k === h.k + h.d; if (!edge) continue; const dx = s.i * 4 - HALF + (r ? 0 : 2), dz = s.k * 4 - HALF + (r ? 2 : 0); if (at(dx + (r ? 0.9 : 0), dz + (r ? 0 : 0.9), h.j * 3.2, 0.5) && at(dx - (r ? 0.9 : 0), dz - (r ? 0 : 0.9), h.j * 3.2, 0.5)) ways++; }
    if (!ways) bad.push('no way in');
    if (miss.length) bad.push('rooms: ' + [...new Set(miss)].join(' '));
    out.push({ kind: h.kind, at: [Math.round((x0 + x1) / 2), Math.round((z0 + z1) / 2)], size: `${h.w}x${h.d}x${h.fl.length}`, ways, bad });
  }
  return out;
});
const bad = R.filter((r) => r.bad.length), one = R.filter((r) => r.ways === 1);
const why = {};
for (const r of bad) for (const x of r.bad) { const k = x.replace(/\d+\/\d+ cells/, 'some of it').replace(/\+.*/, '').replace(/floor [1-9]/, 'upstairs').replace('floor 0', 'downstairs'); why[k] = (why[k] ?? 0) + 1; }
console.log(`${R.length} buildings, ${bad.length} with something wrong, ${one.length} with only one way in`);
console.log(JSON.stringify(why, null, 1));
if (process.argv.includes('--list')) for (const r of bad) console.log(r.kind, r.size, r.at.join(','), '|', r.bad.join('; '));
console.log(bad.length ? 'FAIL' : 'PASS', 'every floor, room and chest can be walked to');
await b.close();
process.exit(bad.length ? 1 : 0);
