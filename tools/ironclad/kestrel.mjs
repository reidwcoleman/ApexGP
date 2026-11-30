// Close-ups of the landed Kestrel in Chapter I. node tools/ironclad/kestrel.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) console.log('[pageerror]', e.message); });
await page.goto('http://127.0.0.1:5190/ironclad.html?play=dusthaven', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; g.director.abort(); g.hud.clearSubs(); });
const shots = [[[-9, 5, -78], [-1.6, 3.5, -72]], [[7, 3, -46], [0, 2, -55]], [[12, 6, -70], [0, 2, -62]]];
let i = 0;
for (const [p, l] of shots) {
  await page.evaluate(([p, l]) => { const g = window.__game, V = g.player.pos.constructor; const y = g.terrain.height(0, -62); g.director.cine(new V(p[0], y + p[1], p[2]), new V(l[0], y + l[1], l[2]), 40); }, [p, l]);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `shots/ironclad/kestrel-${i++}.jpg`, quality: 85 });
}
await browser.close();
