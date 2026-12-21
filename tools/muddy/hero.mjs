// The picture on the games page: a real frame of the game with the panels hidden.
//   node tools/muddy/hero.mjs [out.png]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:5190/muddysunday.html?quick=mil,cop'); await p.waitForFunction(() => window.__muddy && document.querySelector('#loading').className === 'done');
await p.evaluate(() => {
  __muddy.hold(true); document.querySelector('#ui').style.display = 'none'; const m = __muddy.m, v = __muddy.view, T = (n) => { for (let i = 0; i < n; i++) __muddy.tick(1 / 60, false); };
  // an afternoon's wear, then a runner breaking clear in front of the bleachers
  for (let i = 0; i < 900; i++) m.addMud(38 + Math.random() * 44, 6 + Math.random() * 36, 0.05); for (const e of m.evs.splice(0)) if (e.t === 'mud') v.ground.churn(e.x, e.y, e.n * 1.6);
  m.phase = 'dead'; m.newSeries(0, 52); m.choose(m.offer[0]); T(70); m.snap(); while (!m.handed) T(1); T(35);
  const c = m.carrier, put = (o, x, y, st, vx, eng) => { Object.assign(o, { x, y, st, t: 9, vx, vy: 0, eng, face: vx < 0 ? -1 : 1, mud: 0.5, step: Math.random() * 4 }); };
  const D = m.bodies.filter((o) => o.side === 1), O = m.bodies.filter((o) => o.side === 0 && o !== c);
  D.forEach((o, i) => put(o, 47 + (i * 6.1) % 27, 7 + (i * 9.7) % 30, 'up', -5, null)); O.forEach((o, i) => { const d = D[i + 3]; if (d) { put(o, d.x - 1.2, d.y, 'up', 0, d); d.eng = o; } else put(o, 44 + i * 1.6, 10 + (i * 7) % 22, 'up', 6, null); });
  put(D[0], 55.4, 14.2, 'dive', 8, null); put(D[1], 66, 19, 'up', -7, null); put(D[2], 51, 21, 'down', 0, null); put(c, 58.6, 14.6, 'up', 8, null); c.face = 1; c.step = 0.1; m.me = null; m.unit = 'punt'; m.ball.mode = 'held'; m.carrier = c;
  v.splash(57, 15, 60); v.roar = 3; for (const q of v.bits) { q.z = Math.random() * 2.5; q.t = 2; } v.camX = 90 + 58 * 9 - v.w * 0.5; v.camY = 0; m.o.user = -1; v.frame(m, 0.001);
});
await p.waitForTimeout(100); await p.screenshot({ path: process.argv[2] ?? '/tmp/muddy_hero.png' }); await b.close();
