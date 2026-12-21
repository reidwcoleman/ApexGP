// How the game treats the person playing it: a stand-in with human reactions throws to whoever looks open and chases
// the ball on defense. Runs each difficulty in its own worker.   node tools/muddy/feel.mjs [plays=250]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Match } from '../../src/muddy/match.ts';
import { CLUBS, makeSquad } from '../../src/muddy/data.ts';
import { CALLS } from '../../src/muddy/playbook.ts';
const N = +(process.argv[2] ?? 250);
function part(hard) {
  const r = { hard, comp: 0, blind: 0, blindN: 0, att: 0, yds: 0, int: 0, sack: 0, run: 0, runN: 0, tdO: 0, dYds: 0, dN: 0, mine: 0, dTd: 0, dInt: 0, by: {} }, c = { mx: 0, my: 0, act: false, swap: false }; let m;
  for (let i = 0; i < N * 3; i++) {
    if (i % 20 === 0) m = new Match({ club: CLUBS[0], squad: makeSquad(68) }, { club: CLUBS[7], squad: makeSquad(68) }, { quarter: 1e6, sky: 'clear', user: 0, hard });
    const mode = i % 3; m.phase = 'dead'; m.newSeries(mode === 2 ? 1 : 0, mode === 2 ? 75 : 45); m.evs.length = 0; Object.assign(c, { mx: 0, my: 0, act: false });
    const call = CALLS[(Math.random() * 6) | 0]; if (mode === 2) m.chooseCall(call); else m.choose(mode === 1 ? m.offer[0] : m.offer[1 + ((Math.random() * 3) | 0)]);
    let t = 0; while (m.phase === 'huddle' && t++ < 900) { c.act = t > 60; m.step(1 / 60, c); } c.act = false;
    const los = m.los, blind = Math.random() < 0.3, when = 1.1 + Math.random() * 0.5, before = m.teams[0].squad.map((p) => p.tkl ?? 0); let who = null, hx = 0, hy = 0, int = false, td = false; t = 0;
    while (m.phase === 'live' && t++ < 1500) {
      c.act = false; c.swap = false;
      if (mode === 0 && m.canThrow && m.liveT > when && t % 6 === 0) {
        let best = -1, bs = -1; for (const b of m.bodies) if (b.elig >= 0 && b.route.length) { const p = m.lead(b, true); let o = 9; for (const q of m.bodies) if (q.side === 1) o = Math.min(o, Math.hypot(q.x + q.vx * 0.5 - p[0], q.y + q.vy * 0.5 - p[1])); o += (Math.random() - 0.5) * 1.4; if (o > bs) { bs = o; best = b.elig; } }
        if (blind) m.throwAt(m.bodies.filter((b) => b.elig >= 0 && b.route.length)[(Math.random() * 4) | 0]?.elig ?? 0); else if (bs > 3.6 - m.liveT * 0.6) m.throwAt(best);
      }
      if (m.carrier?.side === 0 && m.runner) { if (t % 14 === 0) { let u = 0; for (const q of m.bodies) if (q.side === 1 && q.x > m.carrier.x - 1 && Math.hypot(q.x - m.carrier.x, q.y - m.carrier.y) < 7) u += q.y > m.carrier.y ? -1 : 1; c.my = Math.sign(u); } c.mx = c.my ? 0.6 : 0; c.juke = 0; const near = m.bodies.find((q) => q.side === 1 && !q.eng && q.st !== 'down' && Math.hypot(q.x - m.carrier.x, q.y - m.carrier.y) < 1.9); if (near && Math.random() < 0.1) { if (Math.random() < 0.5) c.act = true; else c.juke = near.y > m.carrier.y ? -1 : 1; } } else if (m.poss === 1 && m.me) {
        const b = m.carrier ?? { x: m.ball.tx, y: m.ball.ty, vx: 0, vy: 0 }; if (t % 9 === 0) { hx = b.x + b.vx * 0.3 - m.me.x; hy = b.y + b.vy * 0.3 - m.me.y; } const l = Math.hypot(hx, hy) || 1; if (m.liveT > 0.35) { c.mx = hx / l; c.my = hy / l; } const d = Math.hypot(b.x - m.me.x, b.y - m.me.y);
        if (m.me.eng) { if (t % 10 === 0) m.shed(); } else if (m.carrier && d < 2 && t % 10 === 0) c.act = true; if (d > 10 && t % 50 === 0) c.swap = true; who = m.me.who;
      } else { c.mx = c.my = 0; c.juke = 0; }
      m.step(1 / 60, c); for (const e of m.evs.splice(0)) { if (e.t === 'int') int = true; if (e.t === 'td') td = true; }
    }
    if (m.phase === 'live') continue; const caught = m.stats[0].comp; m.stats[0].comp = 0; const g = m.ball.x - los;
    if (mode === 0) { if (!m.thrown) { r.sack++; } else if (blind) { r.blindN++; r.blind += caught; } else { r.att++; r.comp += caught; if (caught) r.yds += g; } if (int) r.int++; if (td && !int) r.tdO++; } else if (mode === 1) { r.runN++; r.run += g; } else { r.dN++; const k = (r.by[call.name] ??= { n: 0, y: 0, mine: 0, tk: 0, td: 0 }); k.n++; if (td) k.td++; if (m.stats[1].comp || m.handed || !m.thrown) k.y -= g; const tk = m.teams[0].squad.findIndex((p, j) => (p.tkl ?? 0) > before[j]); if (tk >= 0) { k.tk++; if (m.teams[0].squad[tk] === who) k.mine++; } if (m.stats[1].comp || m.handed || !m.thrown) r.dYds -= g; m.stats[1].comp = 0; if (int) r.dInt++; if (td) r.dTd++; if (m.teams[0].squad.some((p, j) => (p.tkl ?? 0) > before[j] && p === who)) r.mine++; }
  }
  return r;
}
if (!isMainThread) parentPort.postMessage(part(workerData));
else for (const r of await Promise.all([0.15, 0.5, 0.9].map((h) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: h, argv: process.argv.slice(2) }); w.on('message', ok); w.on('error', no); })))) {
  const p = (a, b) => `${Math.round((100 * a) / Math.max(1, b))}%`;
  console.log(`${r.hard}: open throws ${p(r.comp, r.att)} (${(r.yds / Math.max(1, r.comp)).toFixed(1)} yds each), blind ${p(r.blind, r.blindN)}, picked ${p(r.int, r.att + r.blindN)}, sacked ${p(r.sack, N)}, runs ${(r.run / r.runN).toFixed(1)} | defense: gives up ${(r.dYds / r.dN).toFixed(1)} a play, ${p(r.dTd, r.dN)} TDs, ${p(r.mine, r.dN)} tackled by the player, ${p(r.dInt, r.dN)} picked`);
  if (r.hard === 0.5) console.log(Object.entries(r.by).map(([n, k]) => `   ${n}: ${(k.y / k.n).toFixed(1)} yds a play, ${p(k.td, k.n)} TDs, player makes ${p(k.mine, k.tk)} of tackles (${k.n} plays)`).join('\n'));
}
