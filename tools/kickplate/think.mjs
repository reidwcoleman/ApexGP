// What the bots' thinking costs, moment by moment: node tools/kickplate/think.mjs [tannery|lodge] [seed]
// The same round is played four times and each moment's quickest time kept, so that a busy machine does not show.
import { build } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Match } from '../../src/kickplate/match.ts';
const [plan = 'tannery', seed = '4'] = process.argv.slice(2), best = [], phase = [], big = [];
for (let r = 0; r < 4; r++) {
  let blow = false;
  const m = new Match(new Space(build(plan)), (e) => { if (e.t === 'blow' && e.big) blow = true; }, { seed: Number(seed) });
  m.fill(5); m.start(); m.skip();
  for (let i = 0; i < 60 * 80 && m.phase !== 'after'; i++) { blow = false; const s = performance.now(); m.update(1 / 60); const d = performance.now() - s; best[i] = Math.min(best[i] ?? 1e9, d); phase[i] = m.phase; big[i] = blow; }
}
for (const p of ['prep', 'live']) {
  const v = best.filter((_, i) => phase[i] === p).sort((a, b) => a - b);
  console.log(`${plan} ${p}: middle ${v[v.length >> 1].toFixed(2)} ms, 99% ${v[v.length * 0.99 | 0].toFixed(1)}, worst ${v.slice(-6).reverse().map((x) => x.toFixed(1)).join(' ')}; worst with no wall blown ${Math.max(...best.filter((_, i) => phase[i] === p && !big[i])).toFixed(1)}`);
}
