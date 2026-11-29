// Ground combat toys: fuel drums, thermal charge, dodge roll, combos, slow motion. node tools/ironclad/fun.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('[pageerror]', e.message); });
await page.goto('http://127.0.0.1:5190/ironclad.html?play=dusthaven', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.player, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} });
  const P = g.player; P.spawn(new P.pos.constructor(0, 0, 84), 0); P.camYaw = 0; P.camPitch = -0.05;
  g.spawnEnemy('grunt', 1, 95, { alert: true }); g.spawnEnemy('grunt', 4, 98, { alert: true }); g.spawnEnemy('grunt', -8, 100, { alert: true }); });
await page.waitForTimeout(1200);
const st = () => page.evaluate(() => { const g = window.__game; return { alive: g.enemies.filter((e) => e.alive).length, kills: g.kills ?? 0, combo: g.combo ?? 0, slow: +(g.slowT ?? 0).toFixed(2), drums: [...g.world.targets].filter((t) => t.team === 'drum').length, feed: document.querySelector('#feed')?.textContent, fires: g.fires.length }; });
console.log('start', await st());
// shoot the drum pair next to the soldiers
await page.evaluate(() => { const g = window.__game; const d = [...g.world.targets].filter((t) => t.team === 'drum').sort((a, b) => a.pos.distanceTo(new a.pos.constructor(2, 0, 96)) - b.pos.distanceTo(new a.pos.constructor(2, 0, 96)))[0]; d.hit(50); });
await page.waitForTimeout(250);
await page.screenshot({ path: 'shots/ironclad/fun-drum.jpg', quality: 80 });
await page.waitForTimeout(600);
console.log('after drum', await st());
await page.screenshot({ path: 'shots/ironclad/fun-drum2.jpg', quality: 80 });
// thermal charge at the survivor
await page.evaluate(() => { const g = window.__game, P = g.player; const e = g.enemies.find((x) => x.alive); if (e) { const d = e.pos.clone().sub(P.pos); P.camYaw = Math.atan2(d.x, d.z); } });
await page.waitForTimeout(200);
await page.keyboard.press('KeyG');
await page.waitForTimeout(900);
await page.screenshot({ path: 'shots/ironclad/fun-charge.jpg', quality: 80 });
await page.waitForTimeout(1500);
console.log('after charge', await st());
// dodge roll
await page.keyboard.down('KeyA'); await page.keyboard.press('KeyC');
await page.waitForTimeout(180);
await page.screenshot({ path: 'shots/ironclad/fun-roll.jpg', quality: 80 });
await page.keyboard.up('KeyA');
await page.waitForTimeout(800);
// gauntlet strike on a soldier right in front
await page.evaluate(() => { const g = window.__game, P = g.player; const f = new P.pos.constructor(Math.sin(P.camYaw), 0, Math.cos(P.camYaw));
  window.__e = g.spawnEnemy('grunt', P.pos.x + f.x * 1.8, P.pos.z + f.z * 1.8, {}); });
await page.waitForTimeout(300);
await page.keyboard.down('KeyV'); await page.waitForTimeout(60); await page.keyboard.up('KeyV');
await page.waitForTimeout(400);
console.log('strike', await page.evaluate(() => ({ hp: window.__e.hp, alive: window.__e.alive, lock: window.__game.lockControls, cine: !!window.__game.cine, obj: document.querySelector('.obj-text').textContent })));
await page.screenshot({ path: 'shots/ironclad/fun-strike.jpg', quality: 80 });
console.log('end', await st(), 'errors', errs.length);
await browser.close();
