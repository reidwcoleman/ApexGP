// Kickplate's building, walked by a body with no picture: node tools/kickplate/space.test.mjs
import assert from 'node:assert/strict';
import { build, roomAt, F1, PLANS } from '../../src/kickplate/building.ts';
import { Space, STAND, CROUCH, PLANKS_ALL } from '../../src/kickplate/space.ts';
import { atlas } from '../../src/kickplate/atlas.ts';
import { ALL } from '../../src/kickplate/panels.ts';

const fresh = (id) => new Space(build(id));
const body = (x, y, z, h = STAND) => ({ x, y, z, vx: 0, vy: 0, vz: 0, h, grounded: true });
const walk = (s, m, vx, vz, secs) => { for (let t = 0; t < secs; t += 1 / 60) { m.vx = vx; m.vz = vz; s.move(m, 1 / 60); } return m; };
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok  ' + name); };

test('a body stands on the ground floor and the one above', () => {
  const s = fresh();
  assert.equal(walk(s, body(11, 0, 3), 0, 0, 0.5).y, 0);
  assert.ok(Math.abs(walk(s, body(11, F1, 12), 0, 0, 0.5).y - F1) < 1e-6);
});
test('a wall stops it, a doorway lets it by', () => {
  const s = fresh();
  assert.ok(walk(s, body(9, 0, 1), -3, 0, 2).x > 8.2);
  assert.ok(walk(s, body(9, 0, 2.6), -3, 0, 2).x < 6);
});
test('up the hall stairs, and down', () => {
  const s = fresh();
  const m = walk(s, body(8.7, 0, 3), 0, 2.4, 4);
  assert.ok(Math.abs(m.y - F1) < 0.01 && m.z > 9, `got to y ${m.y.toFixed(2)} z ${m.z.toFixed(2)}`);
  walk(s, m, 0, -2.4, 4);
  assert.ok(m.y < 0.01, `came down to ${m.y.toFixed(2)}`);
});
test('up the iron stair at the back and in by the upper door', () => {
  const s = fresh();
  const m = walk(s, body(4.6, 0, s.b.D + 0.8), 2.4, 0, 2.6);
  assert.ok(Math.abs(m.y - F1) < 0.05, `platform at ${m.y.toFixed(2)}`);
  walk(s, m, m.x < 10.8 ? 1 : -1, 0, Math.abs(m.x - 10.8));
  walk(s, m, 0, -2.4, 1.2);
  assert.equal(roomAt(s.b.rooms, m.x, m.y, m.z)?.name, 'landing');
});
test('boards shut a doorway', () => {
  const s = fresh();
  const w = s.boards.find((q) => q.o.ax === 0 && q.o.c === 8 && q.o.u0 === 2);
  w.up = PLANKS_ALL;
  assert.ok(walk(s, body(9, 0, 2.6), -3, 0, 2).x > 8);
  // a plank stops a look, the finger's width between two planks does not
  assert.equal(s.sees({ x: 9, y: 1.4, z: 2.6 }, { x: 7, y: 1.4, z: 2.6 }), false);
  assert.equal(s.sees({ x: 9, y: 1.5, z: 2.6 }, { x: 7, y: 1.5, z: 2.6 }), true);
});
test('a charge on a wall makes a way through at a crouch', () => {
  const s = fresh();
  const p = s.b.panels.all.find((q) => q.ax === 0 && q.c === 8 && q.v0 === 0);
  assert.ok(walk(s, body(9, 0, 10.6, CROUCH), -2, 0, 2).x > 8);
  p.blow(10.6, 0.8, 1, ALL, 7);
  const m = walk(s, body(9, 0, 10.6, CROUCH), -2, 0, 2);
  assert.ok(m.x < 7, `got to x ${m.x.toFixed(2)} y ${m.y.toFixed(2)}`);
});
test('a hole blown in a floor drops whoever is on it into the room below', () => {
  const s = fresh();
  const m = body(16, F1, 5.4);
  s.b.panels.all.find((q) => q.ax === 1 && q.kind === 'floor' && q.u0 === 13).blow(16, 5.4, 0.9, ALL, 3);
  walk(s, m, 0, 0, 1.5);
  assert.equal(m.y, 0);
  assert.equal(roomAt(s.b.rooms, m.x, m.y, m.z)?.name, 'office');
});
for (const { id } of PLANS) test(`${id}: the walls and the picture of their light agree: every side of every panel has a place, and none lie over another`, () => {
  const b = build(id), a = atlas(b), used = new Uint8Array(a.w * a.h);
  b.panels.all.forEach((p, k) => a.at[k].forEach((r, i) => {
    if (p.ax === 1 && ((p.c < 0 && i === 0) || (p.c > 6 && i === 1))) return assert.equal(r, null);
    assert.ok(r.x + r.w <= a.w && r.y + r.h <= a.h, 'off the picture');
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) assert.equal(used[y * a.w + x]++, 0);
  }));
});
test('a window is climbed through', () => {
  const s = fresh();
  const v = s.vault(body(5.8, 0, -0.55), 0, 1);
  assert.ok(v && v.z > 0.3 && v.top > 0.8, JSON.stringify(v));
});
for (const { id } of PLANS) test(`${id}: every room, both ends of every site and every way in can be walked to from outside`, () => {
  // a flood over half-metre squares with the same body the game uses
  const s = fresh(id);
  const key = (x, y, z) => `${Math.round(x * 2)},${Math.round(y / 0.2)},${Math.round(z * 2)}`;
  const seen = new Map(), a0 = s.b.spawns[0], q = [[Math.round(a0.x * 2) / 2, 0, Math.round(a0.z * 2) / 2]];
  seen.set(key(...q[0]), q[0]);
  while (q.length) {
    const [x, y, z] = q.pop();
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const X = x + dx, Z = z + dz;
      if (X < -8 || X > 32 || Z < -13 || Z > 26) continue;
      const m = body(x, y, z);
      for (let k = 0; k < 14; k++) { m.vx = dx * 5; m.vz = dz * 5; if (Math.abs(m.x - X) < 0.03) m.vx = 0; if (Math.abs(m.z - Z) < 0.03) m.vz = 0; s.move(m, 1 / 60); }
      if (Math.hypot(m.x - X, m.z - Z) > 0.16) continue;
      const p = [X, m.y, Z], k = key(...p);
      if (seen.has(k) || !s.fits(X, m.y, Z, STAND)) continue;
      seen.set(k, p);
      q.push(p);
    }
  }
  const pts = [...seen.values()], got = new Set(pts.map((p) => roomAt(s.b.rooms, ...p)?.name));
  for (const r of s.b.rooms) assert.ok(got.has(r.name), `no way into the ${r.name}`);
  for (const t of s.b.sites) for (const p of t.spots) assert.ok(pts.some((a) => Math.hypot(a[0] - p[0], a[2] - p[2]) < 0.8 && Math.abs(a[1] - p[1]) < 0.3), `${t.name}: spot ${p} out of reach`);
  for (const a of s.b.spawns) assert.ok(pts.some((p) => Math.hypot(p[0] - a.x, p[2] - a.z) < 0.8), `${a.name} cut off`);
  console.log(`    ${pts.length} squares walked`);
});
console.log(`PASS ${n}`);
