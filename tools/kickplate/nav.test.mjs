// Kickplate's walking map: node tools/kickplate/nav.test.mjs
import assert from 'node:assert/strict';
import { build, roomAt } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Nav } from '../../src/kickplate/nav.ts';
import { ALL } from '../../src/kickplate/panels.ts';
const s = new Space(build());
let t = performance.now();
const nav = new Nav(s, s.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z })));
console.log(`${nav.nodes.length} squares in ${(performance.now() - t).toFixed(0)} ms`);
for (const a of s.b.spawns) for (const site of s.b.sites) for (const [x, y, z] of site.spots) {
  const p = nav.path(nav.nearest({ x: a.x, y: 0, z: a.z }), nav.nearest({ x, y, z }));
  assert.ok(p.length > 5, `${a.name} to ${site.name}: no way`);
}
console.log('ok  every start reaches every case');
const from = nav.nearest({ x: 10.5, y: 0, z: 10.5 }), to = nav.nearest({ x: 6, y: 0, z: 10.5 });
const before = nav.path(from, to).length;
const p = s.b.panels.all.find((q) => q.ax === 0 && q.c === 8 && q.v0 === 0);
p.blow(10.5, 0.9, 1, ALL, 4);
t = performance.now();
nav.mend({ x: 8, y: 0.9, z: 10.5 }, 1);
console.log(`mended in ${(performance.now() - t).toFixed(0)} ms; ${before} squares round by the door, ${nav.path(from, to).length} through the hole`);
assert.ok(nav.path(from, to).length < before);
const f = s.b.panels.all.find((q) => q.ax === 1 && q.kind === 'floor' && q.u0 === 13);
f.blow(17, 5.5, 0.9, ALL, 3);
nav.mend({ x: 17, y: 3.2, z: 5.5 }, 1);
const down = nav.path(nav.nearest({ x: 17, y: 3.2, z: 6.5 }) ?? nav.nearest({ x: 15.5, y: 3.2, z: 5.5 }), nav.nearest({ x: 17.5, y: 0, z: 4.5 }));
assert.ok(down.length && down.length < 20, `down through the floor: ${down.length}`);
console.log(`ok  down through a hole in the floor in ${down.length} squares, landing in the ${roomAt(s.b.rooms, 17, 0, 5.5).label}`);
console.log('PASS');
