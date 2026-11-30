// Title art: down the trench with Talons behind. node tools/trench/keyart.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('http://127.0.0.1:5190/trench.html?play=run', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.space?.run, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game, S = g.space, V = S.pos.constructor; g.noPauseOnUnlock = true; g.godMode = true; g.lockControls = true;
  document.getElementById('hud').style.visibility = 'hidden';
  window.__fly = setInterval(() => { S.pos.x = 6 + Math.sin(performance.now() / 900) * 2; S.pos.y = -20; S.quat.setFromEuler(new THREE_E()); S.speed = 120; S.vel.set(0, 0, 120); S.aim.set(0, 0); }, 16);
  function THREE_E() { return { x: 0, y: 0, z: -0.25, order: 'XYZ', isEuler: true, _x: 0, _y: 0, _z: -0.25, _order: 'XYZ' }; }
  S.pos.set(6, -20, 1100); });
await page.waitForTimeout(6000);
await page.evaluate(() => { const S = window.__game.space; S.camOff = [5.5, -20, 2.5]; });
await page.waitForTimeout(1500);
await page.screenshot({ path: 'shots/trench/keyart.jpg', quality: 92 });
await browser.close();
