// Beauty frames of Dusthaven village + a firefight: node tools/ironclad/village.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) console.log('[pageerror]', e.message); });
await page.goto('http://127.0.0.1:5190/ironclad.html?play=dusthaven', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; g.lockControls = true; document.getElementById('hud').style.visibility = 'hidden';
  const P = g.player; P.spawn(new P.pos.constructor(-4, 0, 138), 0.1); P.camYaw = 0.1; P.camPitch = 0.02;
  for (const [x, z] of [[-6, 156], [4, 160], [10, 166], [-14, 170]]) g.spawnEnemy('grunt', x, z, {});
  g.spawnEnemy('warden', 2, 172, {}); });
await page.waitForTimeout(3000);
await page.screenshot({ path: 'shots/ironclad/village-0.jpg', quality: 85 });
await page.evaluate(() => { const g = window.__game, P = g.player; P.spawn(new P.pos.constructor(16, 0, 186), -2.4); P.camYaw = -2.4; P.camPitch = 0.08; });
await page.waitForTimeout(2500);
await page.screenshot({ path: 'shots/ironclad/village-1.jpg', quality: 85 });
await browser.close();
