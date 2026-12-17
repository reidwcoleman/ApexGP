// Z beside C for the powerslide on the Chromebook layout (not on the Classic one): which keys hold it,
// and what the key hint says.   node tools/boostslide.mjs [screenshot.png]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const cb of [1, 0]) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await p.goto(`http://localhost:5191/boost.html?chromebook=${cb}&free=1`);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
  const r = {};
  for (const keys of [['KeyW', 'KeyD'], ['KeyW', 'KeyD', 'KeyZ'], ['KeyW', 'KeyA', 'KeyC'], ['KeyW', 'KeyA', 'KeyX']]) {
    for (const k of keys) await p.keyboard.down(k);
    await p.waitForTimeout(150);
    r[keys.join('+')] = await p.evaluate(() => window.__boost.controls.read().handbrake);
    for (const k of keys) await p.keyboard.up(k);
    await p.waitForTimeout(100);
  }
  const hint = await p.evaluate(() => document.querySelector('#h-keys')?.innerText.replace(/\s+/g, ' '));
  console.log(`chromebook=${cb}: powerslide held with`, JSON.stringify(r), '| hint:', hint);
  if (cb && process.argv[2]) await p.screenshot({ path: process.argv[2] });
}
await browser.close();
