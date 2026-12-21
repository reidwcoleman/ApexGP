// Plays computer-only Muddy Sunday games and prints what football looks like in them.
//   node tools/muddy/sim.mjs [games=40] [quarter=120]
// Split over worker threads, one part of the games each.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism, loadavg } from 'node:os';
import { Match } from '../../src/muddy/match.ts';
import { CLUBS, makeSquad } from '../../src/muddy/data.ts';
const N = +(process.argv[2] ?? 40), Q = +(process.argv[3] ?? 120);
const add = (a, b) => { for (const k in b) a[k] = (a[k] ?? 0) + b[k]; };
function part(from, to) {
const T = { pts: 0, plays: 0, yds: 0, pass: 0, rush: 0, comp: 0, att: 0, tos: 0, sacks: 0, first: 0 };
const res = {}, evs = {}; let stuck = 0, hot = 0, bigD = 0, real = 0; const ko = [];
const skies = ['clear', 'rain', 'snow', 'fog'];
for (let i = from; i < to; i++) {
  const lv = [55 + Math.random() * 25, 55 + Math.random() * 25];
  const m = new Match({ club: CLUBS[i % 12], squad: makeSquad(lv[0]) }, { club: CLUBS[(i + 5) % 12], squad: makeSquad(lv[1]) }, { quarter: Q, sky: skies[i % 4], user: -1, hard: 0.5, mustWin: true });
  let t = 0; const c = { mx: 0, my: 0, act: false, swap: false };
  while (m.phase !== 'final' && t < 6000) {
    m.step(1 / 60, c); t += 1 / 60;
    for (const e of m.evs) { evs[e.t] = (evs[e.t] ?? 0) + 1; if (e.t === 'whistle') { const k = e.text.replace(/\d+/g, '#').replace(/(by|to) .*/, '$1 X').replace(/^\w+ (for|brings)/, 'X $1'); res[k] = (res[k] ?? 0) + 1; if (/brings/.test(e.text) && m.unit === 'kickoff') ko.push(+e.text.match(/\d+/)[0]); } }
    m.evs.length = 0;
    for (const b of m.bodies) if (!Number.isFinite(b.x + b.y)) throw new Error('NaN body');
    if (m.liveT > 25 && m.phase === 'live') { stuck++; console.log('STUCK', m.unit, m.ball.mode, m.play.id, m.ball.x, m.ball.y, m.carrier?.role); break; }
  }
  real += t;
  if (t >= 6000) { hot++; console.log('ENDLESS', m.phase, m.q, m.clock, m.unit); }
  if (process.argv.includes('-v')) console.log(m.teams[0].club.abbr, m.score.join('-'), m.teams[1].club.abbr, 'levels', lv.map(Math.round).join('/'));
  if ((m.score[0] > m.score[1]) === (lv[0] > lv[1])) bigD++;
  for (const s of [0, 1]) { T.pts += m.score[s]; for (const k of Object.keys(m.stats[s])) T[k] += m.stats[s][k]; }
}
return { T, res, evs, stuck, hot, bigD, real, ko };
}
if (!isMainThread) parentPort.postMessage(part(...workerData));
else {
const n = Math.max(1, Math.min(N, loadavg()[0] > availableParallelism() * 2 ? 3 : Math.floor(availableParallelism() / 2))), T = {}, res = {}, evs = {}, S = { stuck: 0, hot: 0, bigD: 0, real: 0 }, ko = [];
const parts = await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: [Math.floor(k * N / n), Math.floor((k + 1) * N / n)], argv: process.argv.slice(2) }); w.on('message', ok); w.on('error', no); })));
for (const p of parts) { add(T, p.T); add(res, p.res); add(evs, p.evs); for (const k in S) S[k] += p[k]; ko.push(...p.ko); }
const { stuck, hot, bigD, real } = S;
const g = (v) => (v / N / 2).toFixed(1);
console.log(`${N} games, ${(real / N / 60).toFixed(1)} min each; stronger side won ${Math.round(100 * bigD / N)}%; stuck ${stuck}, endless ${hot}`);
console.log(`per team: points ${g(T.pts)}, plays ${g(T.plays)}, yards ${g(T.yds)} (pass ${g(T.pass)}, run ${g(T.rush)}), first downs ${g(T.first)}, turnovers ${g(T.tos)}, sacks ${g(T.sacks)}`);
console.log(`completion ${(100 * T.comp / T.att).toFixed(0)}%, yards/att ${(T.pass / T.att).toFixed(1)}, yards/run ${(T.rush / Math.max(1, T.plays - T.att - T.sacks)).toFixed(1)}, kick return avg ${(ko.reduce((a, b) => a + b, 0) / ko.length).toFixed(1)} (${ko.length})`);
console.log(Object.entries(res).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(' | '));
console.log('events', JSON.stringify(Object.fromEntries(Object.entries(evs).filter(([k]) => !['mud'].includes(k)))));
}
