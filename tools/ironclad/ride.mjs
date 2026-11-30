// Speeder chase + whip + strafe run. node tools/ironclad/ride.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) { errs.push(e.message); console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 3).join(' | ')); } });
page.on('response', (r) => { if (r.status() >= 400) console.log(r.status(), r.url()); });
await page.goto('http://127.0.0.1:5190/ironclad.html?play=dusthaven', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 90000 });
const shot = (n) => page.screenshot({ path: `shots/ironclad/ride-${n}.jpg`, quality: 82 });
const tap = async (k) => { await page.keyboard.down(k); await page.waitForTimeout(60); await page.keyboard.up(k); };
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; g.director.abort(); g.hud.clearSubs();
  const P = g.player; P.spawn(new P.pos.constructor(14, 0, 212), Math.atan2(16, 23));
  window.__b = g.spawnBike(15.5, 214, Math.atan2(16, 23)); window.__b.rideable = true; });
await page.waitForTimeout(800);
for (let i = 0; i < 4 && !(await page.evaluate(() => !!window.__game.ride)); i++) { await tap('KeyE'); await page.waitForTimeout(400); }
console.log('riding', await page.evaluate(() => !!window.__game.ride));
await page.keyboard.down('KeyW');
await page.waitForTimeout(1500);
await page.evaluate(() => { const g = window.__game, P = g.player; const back = new P.pos.constructor(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  window.__en = [-1, 1].map((sd, i) => { const p = P.pos.clone().addScaledVector(back, 14 + i * 6).add(new P.pos.constructor(sd * 3, 0, 0)); return g.spawnEnemyBike(p.x, p.z, P.yaw, { side: sd, lead: 2 + i * 3 }); }); });
await page.waitForTimeout(2500); await shot(0);
// steer along the path for a while
for (let i = 0; i < 6; i++) {
  await page.evaluate(() => { const g = window.__game, P = g.player, T = g.terrain; const [d, t] = T.pathDist(P.pos.x, P.pos.z); const k = Math.min(T.path.length - 1, Math.floor(t) + 1); const q = T.path[k]; P.camYaw = Math.atan2(q.x - P.pos.x, q.y - P.pos.z); });
  await page.waitForTimeout(700);
}
await shot(1);
console.log('bike', await page.evaluate(() => { const b = window.__b; return { x: Math.round(b.pos.x), z: Math.round(b.pos.z), speed: Math.round(b.speed), en: window.__en.map((e) => [e.alive, Math.round(e.pos.distanceTo(b.pos))]) }; }));
// shoot an enemy bike
await page.evaluate(() => { const e = window.__en[0]; e.damage(999, e.pos.clone().setY(e.pos.y + 1), null, { team: 'player' }); });
await page.waitForTimeout(500); await shot(2);
await page.keyboard.up('KeyW');
await page.waitForTimeout(2500);
await page.evaluate(() => { window.__game.ride?.dismount(); window.__b.rideable = false; });
await page.waitForTimeout(500);
// whip a grunt
await page.evaluate(() => { const g = window.__game, P = g.player; const f = new P.pos.constructor(Math.sin(P.camYaw), 0, Math.cos(P.camYaw)); P.camPitch = 0;
  window.__gr = g.spawnEnemy('grunt', P.pos.x + f.x * 12, P.pos.z + f.z * 12, {}); });
await page.waitForTimeout(600);
await tap('KeyE');
await page.waitForTimeout(150); await shot(3);
await page.waitForTimeout(700);
console.log('whip', await page.evaluate(() => ({ d: Math.round(window.__gr.pos.distanceTo(window.__game.player.pos) * 10) / 10, cd: window.__game.player.cd.whip })));
// strafe run
await tap('KeyB');
await page.waitForTimeout(1500); await shot(4);
await page.waitForTimeout(800); await shot(5);
console.log('strafe', await page.evaluate(() => ({ cd: Math.round(window.__game.player.cd.strafe), alive: window.__gr.alive })), 'errors', errs.length);
await browser.close();
