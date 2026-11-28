import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://127.0.0.1:5190/?pick', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 12; i++) {
  const st = await page.evaluate(() => document.getElementById('picker')?.className || 'gone');
  console.log('state', st);
  if (/st-home/.test(st) || st === 'gone') break;
  if (/press|login/.test(st)) await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
}
console.log('has tile', await page.evaluate(() => !!document.querySelector('[data-game=ironclad]')), await page.evaluate(() => document.getElementById('picker')?.className));
for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250); }
await page.waitForTimeout(1800);
await page.screenshot({ path: 'shots/ironclad/hub.jpg', quality: 80 });
await browser.close();
