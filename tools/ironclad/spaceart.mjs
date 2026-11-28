import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://127.0.0.1:5190/ironclad.html?play=orbit', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.state === 'play' && window.__game.space, null, { timeout: 90000 });
await page.evaluate(() => {
  const g = window.__game, S = g.space; g.godMode = true; g.noPauseOnUnlock = true; g.lockControls = true;
  S.arriveSentinel(); S.sentT = 8;
  S.sentinel.position.copy(S.requiem.position).add(new S.pos.constructor(-520, 90, -350));
  const T = S.requiem.position.clone().add(new S.pos.constructor(0, 40, -150));
  S.pos.copy(S.requiem.position).add(new S.pos.constructor(160, 70, -900));
  const d = T.clone().sub(S.pos).normalize();
  S.quat.setFromUnitVectors(new S.pos.constructor(0, 0, 1), d);
  S.camQ.copy(S.quat); S.camPos.copy(S.pos);
  S.throttle = 0.3; S.speed = 40;
  const L = S.spawnLancers(4, S.pos.clone().add(d.clone().multiplyScalar(140)), 120);
  for (const l of L) { l.mode = 'break'; l.modeT = 99; l.evadeDir.copy(d); l.q.setFromUnitVectors(new S.pos.constructor(0, 0, 1), d); }
  S.spawnWrens(3);
  S.wrens.forEach((w, i) => { w.p.copy(S.pos).add(new S.pos.constructor(-30 + i * 30, 10 - i * 6, 40 + i * 25)); w.q.copy(S.quat); });
  document.getElementById('hud').style.visibility = 'hidden';
});
await page.waitForTimeout(2500);
await page.screenshot({ path: 'shots/ironclad/spaceart.png' });
// a slow pass along the Requiem's flank
await page.evaluate(() => {
  const g = window.__game, S = g.space, V3 = S.pos.constructor;
  S.pos.copy(S.requiem.position).add(new V3(-170, 60, 120));
  const T = S.requiem.position.clone().add(new V3(0, 20, -120));
  S.quat.setFromUnitVectors(new V3(0, 0, 1), T.clone().sub(S.pos).normalize()); S.camQ.copy(S.quat); S.camPos.copy(S.pos);
});
await page.waitForTimeout(2000);
await page.screenshot({ path: 'shots/ironclad/spaceart2.png' });
await browser.close();
