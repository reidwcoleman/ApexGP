// Story scene frames: Dusthaven standoff + Maro talk + Pip's shield. node tools/ironclad/story.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) { errs.push(e.message); console.log('[pageerror]', e.message); } });
await page.goto('http://127.0.0.1:5190/ironclad.html?play=dusthaven', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 90000 });
const shot = async (n) => page.screenshot({ path: `shots/ironclad/story-${n}.jpg`, quality: 82 });
// skip the ambush: kill it and walk to the village edge
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; });
await page.waitForFunction(() => window.__game.enemies.length >= 3, null, { timeout: 60000 }).catch(() => {});
await page.evaluate(() => { const g = window.__game, P = g.player; P.spawn(new P.pos.constructor(0, 0, 100), 0); });
await page.waitForFunction(() => window.__game.enemies.length >= 3, null, { timeout: 30000 });
await page.evaluate(() => { for (const e of window.__game.enemies) if (e.alive) e.target.hit(999, e.pos, e.pos.clone().setY(0)); });
await page.waitForTimeout(9000);
await page.evaluate(() => { const P = window.__game.player; P.spawn(new P.pos.constructor(0, 0, 128), 0); });
for (const [i, w] of [[0, 1800], [1, 4200], [2, 4000], [3, 2600]].entries()) { await page.waitForTimeout(w[1]); await shot('stand' + i); }
console.log('cine', await page.evaluate(() => !!window.__game.cine), 'sarge', await page.evaluate(() => window.__game.enemies.filter((e) => e.tag === 'sarge').map((e) => e.alive)));
await page.waitForTimeout(3500);
await shot('stand4');
console.log('after', await page.evaluate(() => ({ cine: !!window.__game.cine, lock: window.__game.lockControls, obj: document.querySelector('.obj-text').textContent })));
// clear the village to get to Maro
for (let k = 0; k < 6; k++) { await page.evaluate(() => { for (const e of window.__game.enemies) if (e.alive) e.target.hit(999, e.pos, e.pos.clone().setY(0)); }); await page.waitForTimeout(1500); }
await page.waitForTimeout(6500); await shot('maro0');
await page.waitForTimeout(7000); await shot('maro1');
await page.waitForTimeout(7000); await shot('maro2');
console.log('maro', await page.evaluate(() => ({ cine: !!window.__game.cine, sub: document.querySelector('#subs').textContent.slice(0, 60) })));
// Pip's shield
await page.waitForFunction(() => !window.__game.cine, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game; g.godMode = false; g.player.hp = 100; g.director.pipSaves(); });
await page.waitForTimeout(500); await shot('shield0');
await page.waitForTimeout(1500); await shot('shield1');
console.log('shield', await page.evaluate(() => ({ hp: window.__game.player.hp, sh: window.__game.player.shieldT })), 'errors', errs.length);
await browser.close();
