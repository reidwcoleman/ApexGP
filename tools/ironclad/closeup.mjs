import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://127.0.0.1:5190/ironclad.html?play=dusthaven', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 60000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} });
  const P = g.player; P.spawn(new P.pos.constructor(0, 0, 150), 0);
  g.spawnEnemy('grunt', -3, 162, { alert: true }); g.spawnEnemy('warden', 3, 165, { alert: true }); g.spawnEnemy('grunt', 8, 170, { alert: true }); });
for (const [i, w] of [[1, 1500], [2, 1200]]) {
  await page.waitForTimeout(w);
  await page.evaluate(() => { const g = window.__game, P = g.player; const e = g.enemies[0]; const d = e.pos.clone().setY(e.pos.y + 1.3).sub(g.camera.position); P.camYaw = Math.atan2(d.x, d.z); P.camPitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); g.input.btn.add(2); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `shots/close-${i}.jpg`, quality: 85 });
}
await page.evaluate(() => window.__game.input.btn.add(0));
await page.waitForTimeout(1300);
await page.screenshot({ path: 'shots/close-3.jpg', quality: 85 });
await browser.close();
