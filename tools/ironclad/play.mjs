// Headless play test: node tools/play.mjs <level> [scenario]
// Drives Kael with real key presses (pointer lock faked), prints state, saves frames to shots/.
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
import fs from 'node:fs';
const level = process.argv[2] ?? 'dusthaven';
const scen = process.argv[3] ?? 'walk';
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('[pageerror]', e.message, e.stack?.split('\n').slice(0, 3).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)); });
await page.goto(`http://127.0.0.1:5190/ironclad.html?play=${level}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 60000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} }); });
const st = () => page.evaluate(() => {
  const g = window.__game, p = g.player;
  return { t: +g.time.toFixed(1), x: +p.pos.x.toFixed(1), y: +p.pos.y.toFixed(1), z: +p.pos.z.toFixed(1), hp: Math.round(p.hp), ar: Math.round(p.armor), fuel: Math.round(p.fuel),
    heat: Math.round(p.heat), enemies: g.enemies.filter((e) => e.alive).length, obj: document.querySelector('.obj-text').textContent, fps: g.fps };
});
const shot = (n) => page.screenshot({ path: `shots/${level}-${n}.jpg`, quality: 80 });
const hold = async (k, ms) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
const look = (dx, dy = 0) => page.evaluate(([a, b]) => { window.__game.input.mdx += a; window.__game.input.mdy += b; }, [dx, dy]);
await page.waitForTimeout(1500);
console.log('start', await st());
await shot('0-start');
if (scen === 'walk') {
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  console.log('walk', await st());
  await shot('1-walk');
  await page.keyboard.down('Space'); await page.waitForTimeout(1200);
  await shot('2-jet');
  console.log('jet', await st());
  await page.keyboard.up('Space');
  await page.waitForTimeout(4000);
  await page.keyboard.up('KeyW');
  console.log('walk2', await st());
  await shot('3-walk');
  // fire a few shots + pulse + rockets
  await page.mouse.move(640, 360);
  await page.evaluate(() => window.__game.input.btn.add(0));
  await page.waitForTimeout(800);
  await shot('4-fire');
  await page.evaluate(() => window.__game.input.btn.delete(0));
  await hold('KeyF', 100); await page.waitForTimeout(400); await shot('5-pulse');
  await hold('KeyQ', 100); await page.waitForTimeout(600); await shot('6-rockets');
  console.log('after', await st());
}
if (scen === 'fight') {
  // teleport near the ambush and fight with auto-aim
  await page.evaluate(() => { const g = window.__game; g.player.spawn(new (g.player.pos.constructor)(8, 0, 18), 0); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.__game; g.player.spawn(new (g.player.pos.constructor)(10, 0, 50), 0); });
  await page.waitForTimeout(500);
  for (let i = 0; i < 40; i++) {
    await page.evaluate(() => {
      const g = window.__game, P = g.player;
      const e = g.enemies.filter((e) => e.alive).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0];
      if (!e) { g.input.btn.delete(0); return; }
      const c = e.pos.clone(); c.y += 1.3;
      const d = c.clone().sub(g.camera.position);
      P.camYaw = Math.atan2(d.x, d.z); P.camPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      g.input.btn.add(0);
    });
    await page.waitForTimeout(250);
    if (i === 6) await shot('fight-1');
    if (i === 14) { await hold('KeyF', 80); await page.waitForTimeout(300); await shot('fight-pulse'); }
    if (i === 20) await shot('fight-2');
  }
  console.log('fight', await st());
  await shot('fight-3');
}
if (scen === 'tour') {
  for (const [x, z, yaw, n] of JSON.parse(process.argv[4])) {
    await page.evaluate(([x, z, yaw]) => { const g = window.__game; g.godMode = true; g.player.spawn(new (g.player.pos.constructor)(x, 0, z), yaw); }, [x, z, yaw]);
    await page.waitForTimeout(1500);
    await shot('tour-' + n);
  }
}
console.log('errors', errs.length);
await browser.close();
