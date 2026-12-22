// Plays Kickplate with the clock driven by hand: node tools/kickplate/play.mjs OUT [side: in|hold] [seed]
// menu, card, prep, then a round with pictures on the way; prints what was thrown and how long frames take.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, side = 'in', seed = '5'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', (e.stack ?? e.message).slice(0, 500)); });
p.on('console', (m) => m.type() === 'error' && (bad++, console.log('error', m.text().slice(0, 900))));
await p.goto('http://localhost:5194/kickplate.html?map=' + (process.argv[5] ?? 'tannery'));
await p.waitForFunction(() => window.__kp, null, { timeout: 90000 });
await p.waitForTimeout(800);
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
await shot('0menu');
await p.evaluate(([side, seed]) => {
  const P = __kp.play; P.halt = true;
  const m0 = { name: 'Tester', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', skill: 0.5, size: 5 };
  document.querySelector('.menu').hidden = true;
  P.start(m0, Number(seed));
  if (side === 'hold') { P.match.round = 1; P.match.newRound(); }
  window.run = (s, f) => { let worst = 0, sum = 0, n = 0; for (let t = 0; t < s; t += 1 / 60) { if (f && f(P, P.match) === false) break; const a = performance.now(); P.frame(1 / 60); const d = performance.now() - a; sum += d; n++; worst = Math.max(worst, d); } return { mean: +(sum / n).toFixed(2), worst: +worst.toFixed(1), n, phase: P.match?.phase, clock: P.match?.clock.toFixed(0) }; };
}, [side, seed]);
const run = async (s, f) => console.log(JSON.stringify(await p.evaluate(`run(${s}, ${f ?? 'null'})`)));
await run(1); await shot('1card');
await run(3.2); await run(3); await shot('2prep');
await run(28); await run(0.5); await shot('3live');
// stood in the saleroom, looking about, with everything as the round goes
await p.evaluate(() => { const P = __kp.play; P.me.hp = 1e5; Object.assign(P.me.b, { x: 5, y: 0, z: 6 }); P.me.yaw = 0.6; });
await run(0.6); await shot('4hip');
await p.evaluate(() => { __kp.play.ctl.force('aim', true); }); await run(0.7); await shot('5aim');
await p.evaluate(() => { __kp.play.ctl.force('fire', true); __kp.play.pulled = false; }); await run(0.35); await shot('6fire');
await p.evaluate(() => { const P = __kp.play; P.ctl.clear(); P.match.reload(P.me); }); await run(0.9); await shot('7reload');
await run(2);
// a teammate close to, and one of them down
await p.evaluate(() => { const P = __kp.play, f = P.match.actors.find((a) => a.team === P.me.team && a !== P.me && a.alive) ?? P.match.actors[1]; const y = P.me.yaw; Object.assign(f.b, { x: P.me.b.x - Math.sin(y) * 2.2, y: 0, z: P.me.b.z - Math.cos(y) * 2.2, vx: 0, vz: 0 }); f.yaw = y + 2.4; P.match.minds.delete(f.id); f.bot = false; f.crouch = false; P.me.pitch = -0.08; window.f = f; });
await run(0.6); await shot('8mate');
{ // everybody is drawn where they are
  const off = await p.evaluate(() => { const P = __kp.play; let w = 0; for (const [id, b] of P.bodies) { const a = P.match.actors[id]; if (!a.alive || !b.p.root.visible) continue; const e = b.p.root.matrixWorld.elements; w = Math.max(w, Math.hypot(e[12] - a.b.x, e[14] - a.b.z)); } return w; });
  if (off > 0.6) { bad++; console.log(`FAIL somebody is drawn ${off.toFixed(1)} m from where they are`); }
}
await p.evaluate(() => { const P = __kp.play; P.match.hurt(f, P.match.actors.find((a) => a.team !== f.team), 500, 'chest', { x: 0.6, y: 0, z: -0.8 }, 'shotgun'); P.me.pitch = -0.35; });
await run(0.3); await shot('9fall'); await run(1.6); await shot('10down');
await p.evaluate(() => { const P = __kp.play, m = P.match, w = m.s.b.panels.all.filter((q) => q.kind === 'soft' && q.ax !== 1).map((q) => ({ q, l: q.local(P.me.b) })).filter((o) => o.l.u > o.q.u0 + 1 && o.l.u < o.q.u1 - 1 && Math.abs(o.q.v0) < 0.1).sort((a, c) => Math.abs(a.l.w) - Math.abs(c.l.w))[0]; if (!w) return console.error('no wall'); const c = w.q.point(w.l.u, 1.1, 0); P.me.yaw = Math.atan2(-(c.x - P.me.b.x), -(c.z - P.me.b.z)); P.me.pitch = -0.1; m.blow(w.q, w.l.u, 1.1, 0.95, 7); m.bang(c, 0.7, 0, P.me, w.q); });
await run(0.15); await shot('11bang'); await run(3); await shot('12hole');
console.log('frame ms with GPU:', JSON.stringify(await p.evaluate(async () => { const gl = __kp.stage.r.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < 60; i++) { __kp.play.frame(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / 60).toFixed(1); })));
await p.evaluate(() => { __kp.play.me.hp = 1; }); 
await run(120, '(P, m) => m.phase === "live"'); await shot('13end');
await run(9); await shot('14next');
console.log(bad, 'errors');
await b.close();
