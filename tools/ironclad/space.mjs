import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
import fs from 'node:fs';
fs.mkdirSync('shots/ironclad', { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 3).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('[error]', m.text().slice(0, 300)); });
await page.goto('http://127.0.0.1:5190/ironclad.html?play=orbit', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.space, null, { timeout: 90000 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = !!window.__god; Object.defineProperty(g.input, 'locked', { get: () => true, set() {} }); });
const st = () => page.evaluate(() => { const g = window.__game, S = g.space; return { t: +S.t.toFixed(1), pos: S.pos.toArray().map(Math.round), speed: Math.round(S.speed), hull: Math.round(S.hull), shield: Math.round(S.shield),
  lancers: S.lancers.filter((l) => l.alive).length, proj: S.projectors.filter((p) => p.alive).length, obj: document.querySelector('.obj-text').textContent, kills: g.kills ?? 0 }; });
await page.waitForTimeout(2000);
await page.screenshot({ path: 'shots/ironclad/space-0.jpg', quality: 80 });
console.log('start', await st());
await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
await page.evaluate(() => window.__game.input.mdx += 120);
await page.waitForTimeout(900);
await page.screenshot({ path: 'shots/ironclad/space-1.jpg', quality: 80 });
// autopilot: steer at the nearest target and shoot
for (let i = 0; i < 70; i++) {
  await page.evaluate(() => {
    const g = window.__game, S = g.space;
    const T = S.targets.filter((t) => t.alive && t.kind !== 'turret').sort((a, b) => a.p.distanceTo(S.pos) - b.p.distanceTo(S.pos))[0];
    if (!T) return;
    // point the ship at the target (test cheat: rotate directly)
    const d = T.p.clone().sub(S.pos).normalize();
    const q = new S.quat.constructor().setFromUnitVectors(new S.pos.constructor(0, 0, 1), d);
    S.quat.slerp(q, 0.25);
    g.input.btn.add(0);
    if (S.cd.rockets <= 0) g.input.keys.add('KeyQ'); else g.input.keys.delete('KeyQ');
  });
  await page.waitForTimeout(200);
  if (i === 20) await page.screenshot({ path: 'shots/ironclad/space-2.jpg', quality: 80 });
  if (i === 45) await page.screenshot({ path: 'shots/ironclad/space-3.jpg', quality: 80 });
}
console.log('after', await st());
await page.screenshot({ path: 'shots/ironclad/space-4.jpg', quality: 80 });
console.log('errors', errs.length);
await browser.close();
