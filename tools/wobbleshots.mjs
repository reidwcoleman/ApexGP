// Wobble Mania: a screenshot of every screen, at a desktop and a phone size, for looking at the UI.
//   node tools/wobbleshots.mjs --out dir [--port 5197] [--only menu,locker,card,hud,pause,results,lobby]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5197');
const out = opt('out', 'shots');
const only = opt('only', '').split(',').filter(Boolean);
fs.mkdirSync(out, { recursive: true });
const want = (k) => !only.length || only.includes(k);
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [];
const sizes = [['desk', 1440, 900, false], ['phone', 844, 390, true]];
for (const [tag, w, hgt, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(`${tag}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|WebSocket|ERR_/.test(m.text()) && errs.push(`${tag}: ${m.text().slice(0, 160)}`));
  const base = `http://localhost:${port}/marbles.html`;
  const shot = async (k) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${k}-${tag}.png` }); console.log('shot', `${out}/${k}-${tag}.png`); };
  await page.goto(`${base}?settle=100`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  if (want('menu')) await shot('menu');
  if (want('locker')) {
    const b = await page.$('[data-a=skins]');
    if (b) { await b.click(); await shot('locker'); await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
  }
  if (want('lobby')) {
    await page.evaluate(() => window.__marbles.hostParty());
    await page.waitForTimeout(2500);
    await shot('lobby');
    await page.goto(`${base}?settle=100`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  }
  await page.goto(`${base}?round=beancup&auto=1&settle=100`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  if (want('card')) { await page.waitForTimeout(1200); await shot('card'); }
  await page.waitForFunction(() => window.__marbles.state === 'play', null, { timeout: 60000 });
  await page.waitForTimeout(4000);
  if (want('hud')) await shot('hud');
  if (want('pause')) { await page.evaluate(() => window.__marbles.togglePause()); await shot('pause'); await page.evaluate(() => window.__marbles.togglePause()); }
  if (want('results')) {
    await page.evaluate(() => window.__marbles.endRound());
    await page.waitForFunction(() => window.__marbles.state === 'results', null, { timeout: 30000 });
    await shot('results');
  }
  await ctx.close();
}
await browser.close();
console.log(errs.length ? 'ERRORS ' + JSON.stringify(errs.slice(0, 6)) : 'NO PAGE ERRORS');
