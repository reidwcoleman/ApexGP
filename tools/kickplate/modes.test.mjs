// Kickplate's other two ways to play, bots only: does each of them go the way it should, and come to an end?
//   node tools/kickplate/modes.test.mjs [matches each=2]      (each match in a process of its own, four at a time)
import { execFile } from 'node:child_process';
import { build } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Match } from '../../src/kickplate/match.ts';
const A = process.argv.slice(2);
if (A[0] !== 'one') {
  const N = Number(A[0] ?? 2), jobs = ['scrap', 'hold'].flatMap((m) => Array.from({ length: N }, (_, k) => [m, k]));
  let bad = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift());) await new Promise((go) => execFile(process.execPath, [process.argv[1], 'one', ...j.map(String)], { timeout: 100000 }, (e, out, err) => { if (e) bad++; process.stdout.write(out || `FAIL ${j}: ${err || e.message}\n`); go(); })); }));
  console.log(bad ? `${bad} wrong` : 'PASS');
  process.exit(bad ? 1 : 0);
}
let bad = 0;
const ok = (c, t) => { if (!c) bad++; console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); }, mode = A[1], k = Number(A[2]);
const c = {}, s = new Space(build(k % 2 ? 'lodge' : 'tannery')), waves = [];
let end = null, live = 0, worst = 0;
const m = new Match(s, (e) => { c[e.t] = (c[e.t] ?? 0) + 1; if (e.t === 'phase' && e.phase === 'over') end = e; if (e.t === 'phase' && e.phase === 'after') waves.push(Math.round(m.waveT)); }, { mode, seed: 40 + k, skill: 0.5 });
m.fill(mode === 'hold' ? 4 : 5); m.start(); m.skip();
for (let i = 0; i < 60 * 60 * 14 && !end; i++) { const t = performance.now(); m.update(1 / 60); worst = Math.max(worst, performance.now() - t); if (m.phase === 'live') live += 1 / 60; if (m.actors.some((a) => !Number.isFinite(a.b.x + a.b.y + a.b.z))) { ok(false, 'somebody is nowhere'); break; } }
ok(!!end, `${mode} on ${s.b.id}: ${end ? `${end.why}, ${mode === 'scrap' ? end.score.join(' to ') : 'last wave ' + m.wave + ', each took ' + waves.join(' ')}` : 'never ended, at ' + JSON.stringify([m.phase, m.wave, m.left, m.score])} after ${Math.round(live)} s; ${['die', 'spawn', 'boost', 'streak', 'kick', 'blow', 'down', 'up', 'drill'].map((q) => `${q} ${c[q] ?? 0}`).join(' ')}; slowest moment ${worst.toFixed(0)} ms`);
process.exit(bad ? 1 : 0);
