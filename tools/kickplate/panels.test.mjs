// Kickplate's walls, on their own: node tools/kickplate/panels.test.mjs
import assert from 'node:assert/strict';
import { Panel, Panels, LOW, HIGH, STUDS, ALL, CELL } from '../../src/kickplate/panels.ts';

const wall = (kind = 'soft', holes = []) => new Panel(2, 0, 0.14, { u0: 0, v0: 0, u1: 4, v1: 2.8 }, kind, holes);
const area = (rs) => rs.reduce((s, r) => s + (r.u1 - r.u0) * (r.v1 - r.v0), 0);
const fwd = { x: 0, y: 0, z: 1 };
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok  ' + name); };

test('a whole wall stops a look and is one rectangle a side', () => {
  const w = new Panels(); const p = w.add(wall());
  assert.equal(w.sees({ x: 1, y: 1.5, z: -2 }, { x: 1, y: 1.5, z: 2 }), false);
  assert.equal(p.rects(LOW).length, 1);
  assert.ok(Math.abs(area(p.rects(LOW)) - 4 * 2.8) < 1e-6);
});
test('a round through one sheet still meets the other', () => {
  const p = wall();
  p.blow(1.05, 1.55, 0.03, LOW, 1);
  const h = p.ray({ x: 1.05, y: 1.55, z: -2 }, fwd, 0, 9);
  assert.equal(h.layer, HIGH);
});
test('a hole through both sheets can be looked through, and only there', () => {
  const w = new Panels(); const p = w.add(wall());
  p.blow(1.25, 1.55, 0.03, LOW | HIGH, 1);
  assert.equal(w.sees({ x: 1.25, y: 1.55, z: -2 }, { x: 1.25, y: 1.55, z: 2 }), true);
  assert.equal(w.sees({ x: 1.65, y: 1.55, z: -2 }, { x: 1.65, y: 1.55, z: 2 }), false);
});
test('a stud behind the board stops what the board no longer does', () => {
  const p = wall();
  p.blow(0.9, 1.5, 0.3, LOW | HIGH, 2);
  assert.equal(p.ray({ x: 0.9, y: 1.5, z: -2 }, fwd, 0, 9).layer, STUDS);
});
test('a charge makes a way through a body fits', () => {
  const p = wall();
  assert.equal(p.clear(1.2, 1.9, 0.3, 1.5), false);
  p.blow(1.55, 0.95, 0.95, ALL, 3);
  assert.equal(p.clear(1.2, 1.9, 0.4, 1.5), true);
});
test('masonry never gives', () => {
  const p = wall('hard');
  assert.equal(p.blow(1, 1, 1, ALL, 4).length, 0);
});
test('a doorway is open and its reveal is solid', () => {
  const p = wall('hard', [{ u0: 1, v0: 0, u1: 2, v1: 2.1 }]);
  assert.equal(p.ray({ x: 1.5, y: 1, z: -2 }, fwd, 0, 9), null);
  assert.ok(p.ray({ x: 1.5, y: 2.5, z: -2 }, fwd, 0, 9));
});
test('a piece cut free of everything falls', () => {
  const p = wall();
  // a ring cut round a spot with no stud behind it, the middle untouched by any blow
  let cells = 0;
  for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; cells += p.blow(1.25 + Math.cos(a) * 0.2, 1.55 + Math.sin(a) * 0.2, 0.02, LOW, k).length; }
  assert.equal(p.ray({ x: 1.25, y: 1.55, z: -2 }, fwd, 0, 9).layer, HIGH);
  assert.ok(cells > 9);
});
test('rectangles and cells agree after a mess of blows', () => {
  const p = wall();
  for (let k = 0; k < 30; k++) p.blow((k * 0.37) % 4, (k * 0.53) % 2.8, 0.05 + (k % 5) * 0.06, ALL, k);
  for (const l of [LOW, HIGH]) {
    const g = l === LOW ? p.low : p.high;
    assert.ok(Math.abs(area(p.rects(l)) - g.filter((c) => c === 1).length * CELL * CELL) < 1e-6);
  }
});
test('the same blow is the same hole on every machine', () => {
  const a = wall(), b = wall();
  a.blow(2, 1.2, 0.7, ALL, 99); b.blow(2, 1.2, 0.7, ALL, 99);
  assert.deepEqual([...a.low], [...b.low]);
});
test('a floor works like a wall lying down', () => {
  const w = new Panels();
  const f = w.add(new Panel(1, 3, 0.25, { u0: 0, v0: 0, u1: 4, v1: 4 }, 'floor'));
  assert.equal(w.sees({ x: 1.6, y: 4, z: 2 }, { x: 1.6, y: 1, z: 2 }), false);
  f.blow(1.6, 2, 0.6, ALL, 5);
  assert.equal(w.sees({ x: 1.6, y: 4, z: 2 }, { x: 1.6, y: 1, z: 2 }), true);
});
{
  const w = new Panels();
  for (let k = 0; k < 150; k++) w.add(new Panel(k % 2 ? 0 : 2, (k * 7) % 24, 0.14, { u0: 0, v0: 0, u1: 16, v1: 2.8 }, 'soft'));
  const t = performance.now();
  for (let k = 0; k < 100000; k++) { const a = k * 0.61803; w.ray({ x: (k * 0.13) % 24, y: 1.4, z: (k * 0.29) % 16 }, { x: Math.cos(a) * 0.96, y: 0.28, z: Math.sin(a) * 0.96 }, 40); }
  console.log(`100,000 rays against 150 walls: ${(performance.now() - t).toFixed(0)} ms`);
}
console.log(`PASS ${n}`);
