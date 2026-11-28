// boss fight -> kill boss -> watch the shuttle snatch Pip -> 'taken' film starts
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://127.0.0.1:5190/ironclad.html?play=foundry&boss=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.boss, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} }); });
await page.waitForFunction(() => window.__game.boss?.alive && !window.__game.lockControls, null, { timeout: 60000 }).catch(() => {});
await page.evaluate(() => { const b = window.__game.boss; b.hp = 1; b.damage ? b.damage(50, b.pos.clone(), 'rocket') : (b.hp = 0); });
await page.waitForFunction(() => window.__game.boss && !window.__game.boss.alive, null, { timeout: 60000 });
await page.waitForTimeout(3500);
console.log('boss alive', await page.evaluate(() => window.__game.boss.alive));
for (let i = 0; i < 10; i++) {
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `shots/ironclad/snatch-${i}.jpg`, quality: 75 });
  console.log(i, await page.evaluate(() => ({ state: window.__game.state, level: window.__game.levelId, sub: document.getElementById('subs')?.textContent?.slice(0, 80) })));
}
await page.waitForTimeout(4000);
console.log('final', await page.evaluate(() => ({ state: window.__game.state, level: window.__game.levelId, cut: document.querySelector('#cutscene video')?.src })));
await browser.close();
