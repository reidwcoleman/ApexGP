import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
page.on('console', (m) => console.log('[c]', m.type(), m.text().slice(0, 200)));
page.on('pageerror', (e) => console.log('[pe]', e.message));
await page.goto('http://127.0.0.1:5190/ironclad.html?play=dusthaven', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 60000 });
for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(1000);
  console.log(await page.evaluate(() => { const g = window.__game; let err = null; try { g.update(0.016); } catch (e) { err = e.message + " " + e.stack.split("\n")[1]; } return { pending: g.director.pending.length, time: g.time, err }; }));
}
await browser.close();
