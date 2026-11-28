// Chapter III end to end with cheats: clear Lancers, burn the 4 projectors, enter the hangar -> finale film
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)); });
await page.goto('http://127.0.0.1:5190/ironclad.html?play=orbit', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.space, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game; g.godMode = true; g.noPauseOnUnlock = true; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} }); });
const obj = () => page.evaluate(() => document.querySelector('.obj-text').textContent);
const killLancers = () => page.evaluate(() => { const S = window.__game.space; for (const l of S.lancers) if (l.alive) S.hitTarget(l, 999, l.p); });
await page.waitForTimeout(3000); await killLancers();
for (let k = 0; k < 24 && !/projectors/.test(await obj()); k++) { await page.waitForTimeout(5000); console.log('  waiting:', await obj(), await page.evaluate(() => [document.querySelector('#subs')?.textContent?.slice(0, 60), window.__game.space.lancers.filter((l) => l.alive).length])); }
console.log('obj:', await obj());
for (let i = 0; i < 4; i++) {
  await page.evaluate((i) => { const S = window.__game.space; const p = S.projectors[i]; S.pos.copy(p.p).add(new S.pos.constructor(0, 60, -120)); S.hitTarget(p, 999, p.p); }, i);
  await page.waitForTimeout(1500);
  console.log('obj:', await obj());
  if (i === 1) await page.screenshot({ path: 'shots/ironclad/orbit-proj.jpg', quality: 75 });
}
await page.waitForFunction(() => /hangar/.test(document.querySelector('.obj-text').textContent), null, { timeout: 60000 });
console.log('obj:', await obj(), 'shield', await page.evaluate(() => window.__game.space.shieldUp));
await page.evaluate(() => { const S = window.__game.space; S.pos.copy(S.hangar).add(new S.pos.constructor(0, -60, -250)); S.quat.setFromUnitVectors(new S.pos.constructor(0, 0, 1), S.hangar.clone().sub(S.pos).normalize()); S.camPos.copy(S.pos); });
await page.waitForTimeout(800);
await page.screenshot({ path: 'shots/ironclad/orbit-hangar.jpg', quality: 75 });
await page.evaluate(() => { const S = window.__game.space; S.pos.copy(S.hangar); });
await page.waitForFunction(() => window.__game.state === 'cutscene', null, { timeout: 20000 });
console.log('state', await page.evaluate(() => [window.__game.state, document.querySelector('#cutscene video')?.src]));
await browser.close();
