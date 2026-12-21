// Does the adaptive difficulty settle? Three stand-in players of different skill play a run of games; the level each
// one ends at should differ, and each should win a bit more than half.   node tools/muddy/pace.mjs [games=22]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Match } from '../../src/muddy/match.ts';
import { CLUBS, makeSquad } from '../../src/muddy/data.ts';
import { pace, learn, START } from '../../src/muddy/adapt.ts';
const N = +(process.argv[2] ?? 22);
/** skill 0–1: how well they read who is open, how often they dodge in time, how closely they chase */
function play(skill, level, fixed) {
  const m = new Match({ club: CLUBS[0], squad: makeSquad(68) }, { club: CLUBS[7], squad: makeSquad(68) }, { quarter: 90, sky: 'clear', user: 0, hard: level, mustWin: true }), c = { mx: 0, my: 0, act: false, swap: false, juke: 0 }; let t = 0, hx = 0, hy = 0;
  while (m.phase !== 'final' && t++ < 80000) {
    c.act = c.swap = false; c.juke = 0; const L = m.liveT;
    if (m.phase === 'huddle') { if (!fixed) m.o.hard = pace(level, m.score[0] - m.score[1], m.far); c.mx = c.my = 0; if (m.phaseT > 0.7) { if (m.userOff && m.down === 4) { if (m.kickYards() < m.fgRange(0) - 3) { m.specials('fg'); continue; } if (m.toGoal() > 45) { m.specials('punt'); continue; } } c.act = true; } else if (m.phaseT < 0.05 && m.userOff) m.choose(m.offer[(Math.random() * 4) | 0]); }
    else if (m.phase === 'pat') { if (m.poss === 0) m.pat(false); } else if (m.phase === 'half') m.second(); else if (m.phase === 'kick' && m.kick.by === 0) { if (m.kick.step === 0 ? Math.abs(m.kickAim()) < 0.35 - skill * 0.2 : m.kickPow() > (m.unit === 'kickoff' ? 0.85 : Math.min(0.9, (m.kickYards() + 1) / m.fgRange(0)))) m.tapKick(); }
    else if (m.phase === 'live') {
      const C = m.carrier;
      if (m.canThrow && !m.isRun && L > 1 + (1 - skill) * 0.6 && t % 6 === 0) { let best = -1, bs = -9; for (const b of m.bodies) if (b.elig >= 0 && b.elig < 4 && b.route.length) { const p = m.lead(b, true); let o = 9; for (const q of m.bodies) if (q.side === 1) o = Math.min(o, Math.hypot(q.x + q.vx * 0.5 - p[0], q.y + q.vy * 0.5 - p[1])); o += (Math.random() - 0.5) * (6 - skill * 5); if (o > bs) { bs = o; best = b.elig; } } if (bs > 3.8 - L * 0.55) m.throwAt(best); }
      if (C?.side === 0 && m.runner) { if (t % 14 === 0) { let u = 0; for (const q of m.bodies) if (q.side === 1 && q.x > C.x - 1 && Math.hypot(q.x - C.x, q.y - C.y) < 7) u += q.y > C.y ? -1 : 1; c.my = Math.random() < 0.3 + skill * 0.7 ? Math.sign(u) : 0; c.mx = c.my ? 0.6 : 0; } const q = m.bodies.find((q) => q.side === 1 && !q.eng && q.st === 'up' && Math.hypot(q.x - C.x, q.y - C.y) < 1.9); if (q && Math.random() < 0.03 + skill * 0.12) c.juke = q.y > C.y ? -1 : 1; }
      else if (m.poss === 1 && m.me) { const b = C ?? { x: m.ball.tx, y: m.ball.ty, vx: 0, vy: 0 }, d = Math.hypot(b.x - m.me.x, b.y - m.me.y); if (t % (22 - ((skill * 14) | 0)) === 0) { hx = b.x + b.vx * 0.35 * skill - m.me.x; hy = b.y + b.vy * 0.35 * skill - m.me.y; } const l = Math.hypot(hx, hy) || 1; if (L > 0.4) { c.mx = hx / l; c.my = hy / l; } if (m.me.eng) { if (t % (20 - ((skill * 10) | 0)) === 0) m.shed(); } else if (C && d < 2.1 && t % 12 === 0) c.act = true; if (d > 10 && t % 60 === 0) c.swap = true; } else c.mx = c.my = 0;
    }
    m.step(1 / 60, c); m.evs.length = 0;
  }
  if (m.phase !== 'final') console.log('unfinished', m.unit, m.ball.mode, 'carrier', m.carrier?.role, m.carrier?.side, m.carrier?.st, m.carrier?.x.toFixed(1), m.carrier?.y.toFixed(1), 'ball', m.ball.x.toFixed(1), m.ball.y.toFixed(1), 'v', m.ball.vx.toFixed(2), 'me', m.me?.role, m.me?.x.toFixed(1), 'near', Math.min(...m.bodies.map((b) => Math.hypot(b.x - m.ball.x, b.y - m.ball.y))).toFixed(1), 'poss', m.poss); return m.score[0] - m.score[1];
}
function part({ skill, fixed }) { let level = START, w = 0, dr = 0, sum = 0; const path = []; for (let i = 0; i < N; i++) { if (fixed !== undefined) level = fixed; const d = play(skill, level, fixed !== undefined); if (i >= N / 3 || fixed !== undefined) { sum += d; if (d > 0) w++; if (!d) dr++; } if (fixed === undefined) level = learn(level, d); path.push(level); } const n = fixed === undefined ? N - Math.ceil(N / 3) : N; return { skill, fixed, level, win: w / n, dr, by: sum / n, path }; }
if (!isMainThread) parentPort.postMessage(part(workerData)); else { const jobs = [{ skill: 0.1 }, { skill: 0.5 }, { skill: 0.95 }, { skill: 0.5, fixed: 0.05 }, { skill: 0.5, fixed: 0.5 }, { skill: 0.5, fixed: 1 }]; for (const r of await Promise.all(jobs.map((j) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: j, argv: process.argv.slice(2) }); w.on('message', ok); w.on('error', no); })))) console.log(r.fixed === undefined ? `player ${r.skill}: settles at ${r.level.toFixed(2)}, wins ${Math.round(r.win * 100)}%, by ${r.by.toFixed(1)}, ${r.dr} drawn   ${r.path.map((v) => v.toFixed(1)).join(' ')}` : `  fixed level ${r.fixed}: average player wins ${Math.round(r.win * 100)}%, by ${r.by.toFixed(1)}`); }
