// Autopilot: plays a chapter start to finish (god mode), teleporting between story waypoints and
// fighting with auto-aim. Reports objective changes, deaths, errors, and screenshots each objective.
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
import fs from 'node:fs';
const level = process.argv[2] ?? 'dusthaven';
const ROUTES = {
  dusthaven: [[8, 18], [10, 48], [6, 95], [0, 130], [0, 165], [20, 200], [28, 232], [50, 258], [70, 268], [125, 292], [150, 305], [198, 370], [205, 400], [205, 424]],
  foundry: [[0, -150], [0, -110], [0, -96], [-40, -20], [-46, -12], [50, 18], [44, 8], [-14, 50], [-10, 30], [0, 10]],
};
fs.mkdirSync('shots/auto', { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 3).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('[error]', m.text().slice(0, 300)); });
await page.goto(`http://127.0.0.1:5190/ironclad.html?play=${level}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 60000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} }); });
const route = ROUTES[level];
let wp = 0, lastObj = '', n = 0, t0 = Date.now();
while (Date.now() - t0 < (+process.env.MAXT || 300) * 1000) {
  const s = await page.evaluate(([route, wp]) => {
    const g = window.__game;
    if (g.state !== 'play' || !g.player) return { state: g.state };
    const P = g.player;
    const alive = g.enemies.filter((e) => e.alive).concat(g.gens.filter((x) => x.alive)).concat(g.boss && g.boss.alive && g.boss.active ? [g.boss] : []);
    const near = alive.map((e) => ({ e, d: (e.target?.pos ?? e.pos).distanceTo(P.pos) })).sort((a, b) => a.d - b.d);
    let mode = 'move';
    // speeder: walk to it and mount; while riding, move the bike instead of Kael
    const rb = (g.bikes ?? []).find((b) => b.rideable && !b.riding);
    if (g.lockControls || g.cine) return { state: g.state, mode: 'cine', wp, x: Math.round(P.pos.x), z: Math.round(P.pos.z), hp: Math.round(P.hp), alive: 0, obj: document.querySelector('.obj-text').textContent, boss: null };
    if (rb && !g.ride) {
      const v = rb.pos.clone().sub(P.pos).setY(0);
      if (v.length() > 2.5) { const L = v.length(); v.normalize(); P.pos.addScaledVector(v, Math.min(L - 2, 8)); P.pos.y = g.world.ground(P.pos.x, P.pos.z); }
      else { rb.mount(); let bi = 0, bd = 1e9; route.forEach(([x, z], i) => { const d = Math.hypot(x - rb.pos.x, z - rb.pos.z); if (d < bd) { bd = d; bi = i; } }); wp = Math.min(bi + 1, route.length - 1); }
      return { state: g.state, mode: 'mount', wp, x: Math.round(P.pos.x), z: Math.round(P.pos.z), hp: Math.round(P.hp), alive: 0, obj: document.querySelector('.obj-text').textContent, boss: null };
    }
    if (g.ride) { const [x, z] = route[wp]; const to = new P.pos.constructor(x - g.ride.pos.x, 0, z - g.ride.pos.z); if (to.length() < 4) wp = Math.min(wp + 1, route.length - 1); P.camYaw = Math.atan2(to.x, to.z); g.input.keys?.add?.('KeyW'); }
    if (near.length && (near[0].d < 55 || wp >= route.length - 1)) {
      mode = 'fight';
      const e = near[0].e;
      const c = (e.target?.pos ?? e.pos).clone(); c.y += e === g.boss ? 0.8 : e.target ? (e.target.y0 + e.target.y1) / 2 : 1.2;
      const d = c.clone().sub(g.camera.position);
      P.camYaw = Math.atan2(d.x, d.z); P.camPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      g.input.btn.add(0);
      if (P.heat > 85) g.input.btn.delete(0);
      // walk toward far enemies
      if (near[0].d > 25 && e !== g.boss) { const v = e.pos.clone().sub(P.pos).setY(0).normalize(); const k = near[0].d > 60 ? 3.5 : 0.4; g.world.move(P.pos, v.x * k, v.z * k, 0.38, 1.8, true); P.pos.y = g.world.ground(P.pos.x, P.pos.z, P.pos.y + 0.7); }
      if (e === g.boss && near[0].d > 14) { const v = e.pos.clone().sub(P.pos).setY(0).normalize(); P.pos.addScaledVector(v, 0.5); }
      if (P.cd.pulse <= 0 && (near[0].d < 16 || (e === g.boss && near[0].d < 26))) g.pip.tryPulse();
      if (P.cd.rockets <= 0) P.rockets();
      // stuck on one target for 25 s (e.g. a turret the bot cannot see from below): count it
      window.__stuck ??= { e: null, t: 0, hp: 0 };
      const S = window.__stuck;
      if (S.e === e && e.hp === S.hp) { if (g.time - S.t > 25 && e !== g.boss) { e.damage?.(9999, e.pos, new P.pos.constructor(0, 0, 1), {}); window.__cheats = (window.__cheats ?? 0) + 1; } }
      else { S.e = e; S.t = g.time; S.hp = e.hp; }
    } else {
      g.input.btn.delete(0);
      if (true) {
        const [x, z] = route[wp];
        const to = new P.pos.constructor(x - P.pos.x, 0, z - P.pos.z);
        const L = to.length();
        if (L < 2) wp = Math.min(wp + 1, route.length - 1);
        else {
          to.multiplyScalar(Math.min(L, 3.5) / L);
          g.world.move(P.pos, to.x, to.z, 0.38, 1.8, true); P.pos.y = g.world.ground(P.pos.x, P.pos.z, P.pos.y + 0.7);
          P.camYaw = Math.atan2(to.x, to.z); P.camPitch = -0.1;
        }
      }
    }
    return { state: g.state, mode, wp, x: Math.round(P.pos.x), z: Math.round(P.pos.z), hp: Math.round(P.hp), alive: alive.length, obj: document.querySelector('.obj-text').textContent, boss: g.boss ? Math.round(g.boss.hp) + (g.boss.shield ? 'S' : '') : null };
  }, [route, wp]);
  if (s.state !== 'play') { console.log('STATE', s.state); break; }
  wp = s.wp ?? wp; if (process.env.V) console.log(JSON.stringify(s));
  if (s.obj !== lastObj) { console.log(new Date().toISOString().slice(14, 19), 'OBJ', JSON.stringify(s)); lastObj = s.obj; await page.screenshot({ path: `shots/auto/${level}-${n++}.jpg`, quality: 70 }); }
  await page.waitForTimeout(s.mode === 'fight' ? 200 : 150);
}
console.log('final', await page.evaluate(() => ({ state: window.__game.state, kills: window.__game.kills, cheats: window.__cheats, left: window.__game.enemies.filter((e) => e.alive).map((e) => [e.constructor.name, Math.round(e.pos.x), Math.round(e.pos.y), Math.round(e.pos.z), e.hp, e.state]), P: window.__game.player?.pos.toArray().map(Math.round) })), 'errors', errs.length);
await page.screenshot({ path: `shots/auto/${level}-end.jpg`, quality: 70 });
await browser.close();
