import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, cb, map, size = '3'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/403|CORS|ERR_FAILED/.test(m.text()) && console.log(m.type(), m.text().slice(0, 400)));
p.on('pageerror', (e) => console.log('pageerror', e.message, e.stack?.slice(0, 400)));
await p.goto(`http://localhost:5195/boost.html?settle=0&seed=1&chromebook=${cb}&gfx=high&map=${map}&time=dynamic&weather=dynamic&plan=day,sunset,clear,rain,0.74`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await p.waitForTimeout(800);
const shot = (n) => p.screenshot({ path: `${out}/show-${cb}-${n}.jpg`, type: 'jpeg', quality: 88 });
await p.evaluate((n) => window.__boost.playOffline(n, 0.55, 5), +size);
for (const t of [5.9, 4.6, 3.5]) { await p.waitForFunction((t) => window.__boost.world.phaseT < t, t); await shot('in' + t); }
await p.waitForFunction(() => window.__boost.world.phase === 'play');
await p.waitForTimeout(1500);
// a wreck, seen from close by
await p.evaluate(() => { const g = window.__boost, c = g.world.cars[1]; g.debugCam([c.pos.x - 700, c.pos.y - 500, 260], [c.pos.x, c.pos.y, 120], 60); g.onEvent({ t: 'demo', x: c.pos.x, y: c.pos.y, z: 40, car: 1, by: 0 }, true); });
await p.waitForTimeout(420); await shot('wreck');
await p.evaluate(() => { const g = window.__boost; g.debugCam(null); g.world.score = [3, 1]; g.world.stats[0].score = 612; g.world.stats[1].score = 340; g.world.clock = 0; g.world.phase = 'end'; g.onEvent({ t: 'end' }, true); });
await p.waitForTimeout(700); await shot('win1');
await p.waitForTimeout(1900); await p.keyboard.down('Space'); await p.waitForTimeout(80); await p.keyboard.up('Space'); await p.waitForTimeout(250); await shot('win2');
await p.waitForTimeout(1500); await shot('win3');
await p.waitForTimeout(3600); await shot('end');
await b.close();
