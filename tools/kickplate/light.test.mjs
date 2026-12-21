// Kickplate's light, as numbers: node tools/kickplate/light.test.mjs
import assert from 'node:assert/strict';
import { build } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Light, COUNT } from '../../src/kickplate/light.ts';
import { ALL } from '../../src/kickplate/panels.ts';

const s = new Space(build());
const l = new Light(s);
let t = performance.now();
l.trace();
const first = performance.now() - t;
t = performance.now();
l.gather();
console.log(`${COUNT} points: looked round in ${first.toFixed(0)} ms, handed round in ${(performance.now() - t).toFixed(0)} ms`);
for (const r of s.b.rooms) console.log(`  ${r.label.padEnd(12)} ${l.level({ x: (r.x0 + r.x1) / 2, y: r.floor * 3.2 + 1.4, z: (r.z0 + r.z1) / 2 }).toFixed(2)}`);
console.log(`  street       ${l.level({ x: 10, y: 1.4, z: -1.6 }).toFixed(2)}`);
assert.ok(l.sh.every(Number.isFinite), 'a point with no number');
for (const r of s.b.rooms) assert.ok(l.level({ x: (r.x0 + r.x1) / 2, y: r.floor * 3.2 + 1.4, z: (r.z0 + r.z1) / 2 }) > 0.05, `${r.name} is black`);

// blow the wall between the saleroom and the hall open: only the points round it look again, and it changes what is there
const at = { x: 8.35, y: 1.4, z: 6.4 }, before = l.level(at);
s.b.panels.all.find((q) => q.ax === 0 && q.c === 8 && q.v0 === 0).blow(6.4, 1.1, 1.1, ALL, 5);
t = performance.now();
const n = l.trace({ x: 4.5, y: 0, z: 3 }, { x: 11.5, y: 3, z: 10 });
l.gather();
console.log(`a hole: ${n} points looked again, ${(performance.now() - t).toFixed(0)} ms in all; beside it ${before.toFixed(2)} -> ${l.level(at).toFixed(2)}`);
assert.ok(Math.abs(l.level(at) - before) > 0.02, 'the hole let nothing through');
console.log('PASS');
