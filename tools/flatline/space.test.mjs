// can everybody get everywhere they should? node tools/flatline/space.test.mjs
import { Space, Ways } from '../../src/flatline/space.ts';
import { DOORS, PERCHES, START, VENTS, HEATERS, PAD } from '../../src/flatline/level.ts';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const s = new Space(); let t = performance.now(); const w = new Ways(s); console.log(w.at.length, 'points', w.at.reduce((a, b) => a + b.next.length, 0), 'links in', (performance.now() - t).toFixed(0), 'ms');
const v = (a) => ({ x: a[0], y: a[1], z: a[2] });
t = performance.now(); for (let i = 0; i < 20; i++) w.aim(v(START)); console.log('aim', ((performance.now() - t) / 20).toFixed(2), 'ms');
for (const to of [v(START), { x: 0, y: 5, z: 7 }, { x: 0, y: 0.3, z: 0 }, { x: -24, y: 1, z: 0 }, { x: 22, y: -1.1, z: 0 }, { x: 0, y: 0, z: -20 }]) {
  w.aim(to);
  for (const d of [...DOORS.map((d) => [d.id, v(d.out)]), ['pad', { x: PAD.x, y: 1, z: PAD.z }], ['roof', { x: 8, y: 5, z: 6 }]]) {
    const f = w.far[w.nearest(d[1])]; ok(f < 2000, `${d[0]} cannot reach ${JSON.stringify(to)} (${f})`);
  }
  // somebody really walks it
  for (const d of DOORS) {
    const b = { ...v(d.at), vx: 0, vy: 0, vz: 0, r: 0.3, h: 1.8, grounded: true }; let k = 0, out = false; const who = { node: -1 };
    ok(!s.touching(b.x, b.y + 0.01, b.z, b.r, b.h, true), `${d.id} starts inside something`);
    for (; k < 1500; k++) {
      if (!out && Math.hypot(b.x - d.out[0], b.z - d.out[2]) < 0.4) out = true;
      const n = (out ? w.step(who, b) : v(d.out)) ?? to, l = Math.hypot(n.x - b.x, n.z - b.z) || 1; b.vx = (n.x - b.x) / l * 5; b.vz = (n.z - b.z) / l * 5; b.vy -= 20 / 60; s.move(b, 1 / 60, 0.4, true);
      if (out && Math.hypot(b.x - to.x, b.z - to.z) < 1.5 && Math.abs(b.y - to.y) < 1) break;
    }
    ok(k < 1500, `${d.id} got stuck on the way to ${JSON.stringify(to)} at ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)}`);
  }
}
for (const p of PERCHES) { ok(Math.abs(s.floorUnder(p[0], p[1] + 0.1, p[2]) - p[1]) < 0.01, 'perch ' + p); ok(!s.touching(p[0], p[1] + 0.01, p[2], 0.3, 1.8), 'perch blocked ' + p); }
for (const p of VENTS) ok(!s.touching(p.x, p.y + 0.01, p.z, 0.6, 1.8), `vent blocked ${p.x},${p.z} by ${JSON.stringify(s.touching(p.x, p.y + 0.01, p.z, 0.6, 1.8))}`);
for (const p of HEATERS) ok(!s.touching(p[0], p[1] + 0.01, p[2], 0.25, 2.2), `heater in something ${p} ${JSON.stringify(s.touching(p[0], p[1] + 0.01, p[2], 0.25, 2.2))}`);
t = performance.now(); let h = 0; for (let i = 0; i < 1e5; i++) { const a = i * 2.399, e = Math.sin(i) * 0.3, c = Math.cos(e); if (s.ray({ x: (i % 50) - 25, y: 1.6, z: (i % 40) - 20 }, { x: Math.cos(a) * c, y: Math.sin(e), z: Math.sin(a) * c }, 80)) h++; } console.log('ray', ((performance.now() - t) / 1e5 * 1000).toFixed(2), 'us', h);
console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
