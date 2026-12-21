// Kickplate, bots only and no picture, as fast as it goes: who wins, how, how long it takes, what they do.
//   node tools/kickplate/rounds.mjs [rounds] [skill] [seed] [lodge]   (V=1: a line a round)
import { build } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Match } from '../../src/kickplate/match.ts';
import { Nav } from '../../src/kickplate/nav.ts';

const plan = process.argv.includes('lodge') ? 'lodge' : 'tannery';
const [rounds = 20, skill = 0.5, seed = 1] = process.argv.slice(2).filter((a) => a !== plan).map(Number);
const why = {}, site = {};
let atkWins = 0, secs = 0, ticks = 0, spent = 0, stalls = 0, n = 0;
const c = { shot: 0, hurt: 0, die: 0, blow: 0, big: 0, boards: 0, thing: 0, lift: 0, wall: 0, sheet: 0, head: 0, reactN: 0 };
for (let k = 0; n < rounds; k++) {
  const s = new Space(build(plan));
  let end = null, live = 0;
  const line = { lift: 0, big: 0 };
  const m = new Match(s, (e) => {
    if (e.t === 'phase' && e.won !== undefined) end = e;
    if (e.t === 'blow') { c.blow++; if (e.big) { c.big++; line.big++; } }
    else if (e.t === 'case' && e.by >= 0) { c.lift++; line.lift++; }
    else if (e.t === 'die') { c.die++; if (e.through) c.wall++; if (e.part === 'head') c.head++; }
    else if (e.t === 'thing' && e.what !== 'gone') c.thing++;
    else if (e.t in c) c[e.t]++;
  }, { skill, seed: seed * 1000 + k });
  m.fill(5);
  m.start();
  const still = new Map();
  const t = performance.now();
  for (let i = 0; i < 60 * 230 && !end; i++) {
    m.update(1 / 60);
    ticks++;
    if (m.phase !== 'live') continue;
    live += 1 / 60;
    if (i % 60 === 0) for (const a of m.actors) {
      // an attacker with a whole round in front of it who has not moved two metres in twenty seconds has a problem
      const w = still.get(a.id);
      if (!a.alive || !m.attacks(a) || !w || Math.hypot(w.x - a.b.x, w.z - a.b.z) > 2) still.set(a.id, { x: a.b.x, z: a.b.z, t: live });
      else if (live - w.t > 20 && !w.told) { w.told = true; stalls++; if (process.env.V) console.log(`   stuck: ${a.name} (${a.who}) at ${a.b.x.toFixed(1)}, ${a.b.y.toFixed(1)}, ${a.b.z.toFixed(1)}`); }
    }
  }
  spent += performance.now() - t;
  n++;
  secs += live;
  const w = end?.why ?? 'no end';
  why[w] = (why[w] ?? 0) + 1;
  const q = (site[m.site.name] ??= [0, 0]);
  q[1]++;
  if (end?.won === m.atk) { atkWins++; q[0]++; }
  if (process.env.V) console.log(`${String(n).padStart(3)} ${m.site.name.padEnd(24)} ${end?.won === m.atk ? 'IN  ' : 'HOLD'} ${w.padEnd(24)} ${live.toFixed(0)}s lifts ${line.lift} big holes ${line.big}`);
}
console.log(`breaking in won ${atkWins} of ${n}; mean round ${(secs / n).toFixed(0)} s; ${JSON.stringify(why)}`);
console.log(`by site: ${Object.entries(site).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(', ')}`);
console.log(`a round: ${Object.entries(c).filter(([k]) => k !== 'reactN').map(([k, v]) => `${k} ${(v / n).toFixed(1)}`).join('  ')}`);
console.log(`hit rate ${((100 * (c.hurt + c.die)) / c.shot).toFixed(0)}%  stuck ${stalls}  ${((spent / ticks)).toFixed(2)} ms a tick`);
