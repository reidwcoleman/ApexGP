// The picture on the games page: a real frame of the game with the panels hidden.
//   node tools/muddy/hero.mjs [out.png]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:5196/muddysunday.html?quick=mil,cop&hour=dusk&level=4'); await p.waitForFunction(() => window.__muddy && document.querySelector('#loading').className === 'done');
await p.evaluate(() => {
  __muddy.hold(true); document.querySelector('#ui').style.display = 'none'; const m = __muddy.m, v = __muddy.view, T = (n) => { for (let i = 0; i < n; i++) __muddy.tick(1 / 60, false); };
  // an afternoon's wear, then a runner breaking clear in front of the stands
  for (let i = 0; i < 70; i++) v.ground.churn(38 + Math.random() * 46, 14 + Math.random() * 32, 0.05 + Math.random() * 0.12); m.phase = 'dead'; m.newSeries(0, 52); m.choose(m.offer[0]); T(50); __muddy.press(); T(3); while (!m.handed) T(1); T(12);
  const c = m.carrier, put = (o, x, y, st, vx, eng) => { Object.assign(o, { x, y, st, was: st, age: 0.3, t: 9, vx, vy: 0, eng, face: vx < 0 ? -1 : 1, mud: 0.55, step: Math.random() * 4 }); }, D = m.bodies.filter((o) => o.side === 1), O = m.bodies.filter((o) => o.side === 0 && o !== c);
  const at = [[63.5, 24], [77, 17], [55, 30], [70, 33], [49, 19], [81, 31], [58, 38], [73, 42], [46, 34], [86, 22], [66, 46]]; D.forEach((o, i) => put(o, at[i][0], at[i][1], 'up', -6, null)); O.forEach((o, i) => { const d = D[i + 3]; if (d) { put(o, d.x - 1.3, d.y, 'up', 1, d); d.eng = o; } else put(o, 52 + i * 3, 12 + i * 4, 'up', 7, null); });
  put(D[0], 61.4, 23.4, 'dive', 9, null); put(D[2], 55, 30, 'down', 0, null); put(c, 65, 22.6, 'up', 9, null); c.step = 0.25; m.me = null; m.unit = 'punt'; m.phase = 'live'; m.ball.mode = 'held'; m.carrier = c; v.splash(63.6, 23, 50, -1); v.puff(63.4, 23.2, 7); v.roar = 3; for (const q of v.bits) { q.z = Math.random() * 2.2; q.t = 0.5; }
  v.floor = 0; v.scale = 4; v.resize(); v.time = 3.2; m.o.user = -1; v.camX = 120 + 65 * 11 - v.w / 2; v.camY = 0; v.cut = 0; v.shake = 0; v.frame(m, 0.0001); v.camX = 120 + 65 * 11 - v.w / 2; v.frame(m, 0.0001);
});
await p.waitForTimeout(100); await p.screenshot({ path: process.argv[2] ?? '/tmp/muddy_hero.png' }); await b.close();
