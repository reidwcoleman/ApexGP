import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://127.0.0.1:5190/ironclad.html?play=foundry&boss=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 60000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} }); });
const aim = () => page.evaluate(() => { const g = window.__game, P = g.player; if (!g.boss) return; const c = g.boss.target.pos.clone(); c.y += 1; const d = c.sub(g.camera.position); P.camYaw = Math.atan2(d.x, d.z); P.camPitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); });
for (let i = 0; i < 9; i++) { await aim(); await page.waitForTimeout(800); }
await page.screenshot({ path: 'shots/boss-1.jpg', quality: 80 });
await page.evaluate(() => { const g = window.__game; g.player.pos.copy(g.boss.pos).add(new g.player.pos.constructor(4, 0, -14)); });
for (let i = 0; i < 4; i++) { await aim(); await page.waitForTimeout(300); }
await page.keyboard.press('KeyF');
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/boss-2.jpg', quality: 80 });
await page.evaluate(() => window.__game.input.btn.add(0));
for (let i = 0; i < 8; i++) { await aim(); await page.waitForTimeout(250); }
await page.screenshot({ path: 'shots/boss-3.jpg', quality: 80 });
await page.evaluate(() => { const g = window.__game; g.boss.salvo(); });
await page.waitForTimeout(1500);
await page.screenshot({ path: 'shots/boss-4.jpg', quality: 80 });
console.log(await page.evaluate(() => ({ hp: window.__game.boss.hp, shield: window.__game.boss.shield })));
await browser.close();
