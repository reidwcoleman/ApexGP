// Kickplate's ropes: every window upstairs that the walking map says can be come at on one, by one bot with nobody about.
//   node tools/kickplate/ropes.test.mjs
import assert from 'node:assert/strict';
import { build } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Match } from '../../src/kickplate/match.ts';
import { Nav } from '../../src/kickplate/nav.ts';
let bad = 0;
for (const plan of ['tannery', 'lodge']) {
  const s = new Space(build(plan)), nav = new Nav(s, s.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z }))), ways = nav.nodes.flatMap((n) => n.next.filter((e) => e.how === 'rope').map((e) => [n, nav.nodes[e.to]]));
  let ok = 0;
  for (const [from, to] of ways) for (const boards of [0, 127]) {
    const m = new Match(s, () => {}, { seed: 3, nav });
    m.fill(1);
    m.start();
    m.to('live');
    const a = m.actors.find((q) => m.attacks(q)), f = m.actors.find((q) => !m.attacks(q)), mind = m.minds.get(a.id);
    f.bot = false; m.minds.delete(f.id); Object.assign(f.b, { x: -12, y: 0, z: -15 }); mind.waitT = 0;
    Object.assign(a.b, { x: from.x, y: 0, z: from.z });
    for (const w of s.boards) { w.up = w.o.window && w.o.v0 > 2 ? boards : 0; w.hp = new Array(7).fill(1); }
    mind.plan = () => (Math.hypot(a.b.x - to.x, a.b.z - to.z) < 0.7 && a.b.y > 3 ? [0, 0] : (mind.path = mind.path.length && mind.pi < 2 ? mind.path : [from, to], mind.pi = 1, mind.rappel(from, to)));
    let t = 0, top = 0;
    for (; t < 24 && !(a.b.y > 3 && !a.rope && a.b.grounded); t += 1 / 60) { m.clock = 99; m.update(1 / 60); top = Math.max(top, a.b.y); }
    if (t < 24) ok++; else { bad++; console.log(`FAIL ${plan} ${from.x}, ${from.z} to ${to.x}, ${to.z}${boards ? ' boarded' : ''}: got to ${a.b.x.toFixed(2)}, ${a.b.y.toFixed(2)}, ${a.b.z.toFixed(2)} (top ${top.toFixed(2)})${a.rope ? ' on the rope' : ''}`); }
  }
  console.log(`${plan}: ${ways.length} windows, ${ok} of ${ways.length * 2} climbed`);
}
assert.equal(bad, 0);
console.log('PASS');
