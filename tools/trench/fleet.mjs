// Part One: the fleet engagement start, projectors forced down, the reactor, the Vehement going up. node tools/trench/fleet.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) { errs.push(e.message); console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 3).join(' | ')); } });
await page.goto('http://127.0.0.1:5190/trench.html?play=fleet', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.space, null, { timeout: 90000 });
const shot = (n) => page.screenshot({ path: `shots/trench/fleet-${n}.jpg`, quality: 82 });
await page.evaluate(() => { const g = window.__game; g.noPauseOnUnlock = true; g.godMode = true; });
await page.waitForTimeout(4000); await shot(0);
// skip ahead: screen down, Sentinel in, projectors down
await page.evaluate(() => { const S = window.__game.space; for (const l of S.lancers) l.alive && S.hitTarget(l, 999, l.p, false); S.pos.z = 1700; });
await page.waitForFunction(() => /projectors/.test(document.querySelector('.obj-text').textContent), null, { timeout: 60000 });
await page.evaluate(() => { const S = window.__game.space; for (const p of S.projectors) S.hitTarget(p, 9999, p.p); });
await page.waitForFunction(() => window.__game.space.targets.some((t) => t.kind === 'reactor'), null, { timeout: 60000 });
await page.evaluate(() => { const S = window.__game.space, V = S.pos.constructor; const r = S.targets.find((t) => t.kind === 'reactor'); if (!r) return;
  S.pos.copy(r.p).add(new V(0, -120, -260)); S.quat.setFromUnitVectors(new V(0, 0, 1), r.p.clone().sub(S.pos).normalize()); S.camQ.copy(S.quat); });
await page.waitForTimeout(1500); await shot(1);
await page.evaluate(() => { const S = window.__game.space; const r = S.targets.find((t) => t.kind === 'reactor'); r && S.hitTarget(r, 9999, r.p); });
await page.waitForTimeout(3500); await shot(2);
await page.waitForTimeout(3500); await shot(3);
console.log('obj', await page.evaluate(() => document.querySelector('.obj-text').textContent));
await page.waitForFunction(() => window.__game.levelId === 'run', null, { timeout: 40000 }).catch(() => console.log('did not reach run'));
console.log('level', await page.evaluate(() => window.__game.levelId), 'errors', errs.length);
await browser.close();
