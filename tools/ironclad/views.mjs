// Grab a few beauty frames from the ground chapters: node tools/ironclad/views.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
import fs from 'node:fs';
fs.mkdirSync('shots/ironclad', { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
for (const [lvl, views] of [['dusthaven', [[0, -40, 0.0, 0.05], [0, -50, Math.PI, 0.02]]], ['foundry', [[0, 0, 0, 0.0], [0, 0, Math.PI * 0.5, 0.05]]]]) {
  await page.goto(`http://127.0.0.1:5190/ironclad.html?play=${lvl}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 90000 });
  await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; g.lockControls = true; document.getElementById('hud').style.visibility = 'hidden'; });
  let i = 0;
  for (const [x, z, yaw, pitch] of views) {
    await page.evaluate(([x, z, yaw, pitch]) => { const P = window.__game.player; if (x || z) P.spawn(new P.pos.constructor(x, 0, z), yaw); P.camYaw = yaw; P.camPitch = pitch; }, [x, z, yaw, pitch]);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `shots/ironclad/view-${lvl}-${i++}.jpg`, quality: 85 });
  }
}
await browser.close();
