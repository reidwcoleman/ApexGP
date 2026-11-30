// The Run: approach, trench, chasers, torpedo, platform. node tools/trench/run.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) { errs.push(e.message); console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 3).join(' | ')); } });
page.on('response', (r) => { if (r.status() >= 400) console.log(r.status(), r.url()); });
await page.goto('http://127.0.0.1:5190/trench.html?play=run', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.space?.run, null, { timeout: 90000 });
const shot = (n) => page.screenshot({ path: `shots/trench/run-${n}.jpg`, quality: 82 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; });
await page.waitForTimeout(3000); await shot(0);
// hold the Sabre down the middle of the trench
await page.evaluate(() => { const S = window.__game.space, V = S.pos.constructor;
  window.__fly = setInterval(() => { if (S.pos.z > 0 && S.pos.z < 4150 && !window.__free) { S.pos.x *= 0.9; S.pos.y += (-22 - S.pos.y) * 0.1; S.quat.identity(); S.speed = 110; S.vel.set(0, 0, 110); S.aim.set(0, 0); } }, 16);
  S.pos.set(0, -22, 600); S.quat.identity(); S.camQ.identity(); S.camPos.copy(S.pos).add(new V(0, 4, -17)); });
await page.waitForTimeout(2500); await shot(1);
await page.waitForFunction(() => window.__game.space.lancers.some((l) => l.custom), null, { timeout: 30000 }).catch(() => console.log('no chasers'));
await page.waitForTimeout(3000); await shot(2);
await page.evaluate(() => { const S = window.__game.space; S.pos.z = 2200; });
await page.waitForTimeout(2000); await shot(3);
await page.evaluate(() => { const S = window.__game.space; S.pos.z = 3500; });
await page.waitForFunction(() => window.__game.space.run.vent.objective, null, { timeout: 20000 }).catch(() => console.log('vent not armed'));
await page.waitForTimeout(800); await shot(4);
await page.keyboard.down('KeyQ'); await page.waitForTimeout(60); await page.keyboard.up('KeyQ');
await page.waitForTimeout(2500);
console.log('vent', await page.evaluate(() => ({ alive: window.__game.space.run.vent.alive, z: Math.round(window.__game.space.pos.z) })));
// pull up and away
await page.evaluate(() => { window.__free = true; const S = window.__game.space, V = S.pos.constructor; S.pos.set(0, 30, 4000); S.quat.setFromUnitVectors(new V(0, 0, 1), new V(0, 1, 0.4).normalize()); S.camQ.copy(S.quat); });
await page.waitForTimeout(2000); await shot(5);
await page.evaluate(() => { window.__game.space.pos.y = 600; });
await page.waitForTimeout(3500); await shot(6);
console.log('obj', await page.evaluate(() => document.querySelector('.obj-text').textContent), 'errors', errs.length);
await browser.close();
