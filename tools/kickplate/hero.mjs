// Kickplate's card picture, taken in the game: node tools/kickplate/hero.mjs OUT.png [seed]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, map = 'tannery'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:5194/kickplate.html');
await p.waitForFunction(() => window.__kp, null, { timeout: 90000 });
await p.waitForTimeout(900);
await p.evaluate(() => {
  const P = __kp.play, S = __kp.stage; P.halt = true;
  document.querySelector('.menu').hidden = true;
  P.start({ name: 'T', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', skill: 0.5, size: 5 }, 5);
  for (let i = 0; i < 30; i++) P.frame(1 / 60);
  const m = P.match; m.minds.clear(); for (const a of m.actors) a.bot = false; m.phase = 'live'; m.clock = 99; m.time = 0;
  document.getElementById('ui').style.display = 'none';
  // the wall between the hall and the saleroom, from the saleroom's side: they come through it
  const w = m.s.b.panels.all.find((q) => q.ax === 0 && q.kind === 'soft' && Math.abs(q.c - 8) < 0.1 && q.v0 < 0.1 && q.u0 < 3 && q.u1 > 3);
  m.blow(w, 2.3, 1.15, 1.0, 7);
  window.go = (n) => { for (let i = 0; i < n; i++) { const B = m.actors; const put = (a, x, z, yaw, o = {}) => { Object.assign(a.b, { x, y: 0, z, vx: 0, vz: 0, h: o.crouch ? 1.2 : 1.78 }); a.yaw = yaw; a.pitch = o.pitch ?? 0; a.crouch = !!o.crouch; a.guns[0] = o.gun ?? 'carbine'; };
    const us = B.filter((a) => a.team === P.me.team && a !== P.me), them = B.filter((a) => a.team !== P.me.team);
    put(us[0], 7.35, 2.35, 1.75, { crouch: true }); put(us[1], 8.75, 2.35, 1.5, { gun: 'shotgun' }); put(us[2], 30, 30, 0); put(us[3], 30, 31, 0);
    put(them[0], 1.6, 4.4, -1.35, { gun: 'smg' }); them.slice(1).forEach((a, k) => put(a, 31 + k, 30, 0));
    Object.assign(P.me.b, { x: 28, y: 0, z: 30 });
    P.fx.update(1 / 60, 700); for (const [id, q] of P.bodies) { q.update(1 / 60, B[id], S.cam, false); }
    S.cam.fov = 50; S.cam.updateProjectionMatrix(); S.cam.position.set(4.75, 1.12, 3.0); S.cam.rotation.set(0.03, -1.4, 0.03, 'YXZ'); S.cam.updateMatrixWorld(); } S.render(); };
  go(4); P.fx.broke({ x: 8, y: 1.2, z: 2.3 }, 0, 0.95, 3.4); P.fx.explode({ x: 8.5, y: 0.9, z: 2.6 }, 0.7); if (P.blows.length) S.broke(P.blows.splice(0));
});
await p.waitForTimeout(1500);
await p.evaluate(() => go(22));
await p.screenshot({ path: out });
await b.close();
