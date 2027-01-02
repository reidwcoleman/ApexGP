// The match's display in every state (score, feed, points, messages, replay, stats, end): node tools/boost/hud.mjs <folder> <chromebook 0|1> [port] [width] [height]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, cb = '0', port = '5195', W = '1920', H = '1080'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/403|CORS|ERR_FAILED/.test(m.text()) && console.log(m.text().slice(0, 400)));
p.on('pageerror', (e) => console.log('pageerror', e.message, e.stack?.slice(0, 300)));
await p.goto(`http://localhost:${port}/boost.html?settle=0&seed=1&chromebook=${cb}&gfx=high&map=park&time=day&weather=clear&intro=0`);
await p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
const shot = (n) => p.screenshot({ path: `${out}/hud-${cb}-${n}.jpg`, type: 'jpeg', quality: 92 });
const ev = (e) => p.evaluate((e) => window.__boost.onEvent(e, true), e);
await p.evaluate(() => window.__boost.playOffline(3, 0.55, 5));
await p.waitForTimeout(600); await shot('count');
await p.waitForFunction(() => window.__boost.world.phase === 'play', null, { timeout: 30000 });
await p.evaluate(() => { const g = window.__boost, w = g.world; w.score = [3, 2]; w.clock = 246; w.stats.forEach((s, i) => Object.assign(s, { score: 612 - i * 87, goals: [2, 1, 0, 1, 1, 0][i], assists: i % 2, saves: (i * 2) % 3, shots: 4 - (i % 3), demos: i % 3 })); });
await p.waitForTimeout(1200);
await ev({ t: 'demo', car: 4, by: 1, x: 0, y: 3000, z: 50 }); await ev({ t: 'award', car: 3, what: 'Shot on goal', pts: 10 }); await ev({ t: 'award', car: 0, what: 'Save', pts: 50 });
for (const ms of [90, 220, 260, 200, 500]) { await p.waitForTimeout(ms); await shot('aw' + ms); }
await p.evaluate(() => { window.__boost.world.clock = 60.2; }); await p.waitForTimeout(900); await shot('minute');
await p.evaluate(() => { const g = window.__boost; g.showBoard(); g.boardOpen = true; }); await p.waitForTimeout(300); await shot('tab');
await p.evaluate(() => { const g = window.__boost; g.boardOpen = false; g.ui.board(false); g.world.overtime = true; g.world.clock = 12; }); await p.waitForTimeout(400);
// a real goal: the ball rolled over the line, then its replay
await p.evaluate(() => { const g = window.__boost, w = g.world; w.overtime = false; w.clock = 200; w.score = [3, 2]; const q = w.ball; w.touches[0] = [0, 2]; q.pos.x = 0; q.pos.y = 4700; q.pos.z = 300; q.vel.x = 0; q.vel.y = 3200; q.vel.z = 0; });
await p.waitForFunction(() => window.__boost.world.phase !== 'play', null, { timeout: 8000 }).catch(() => console.log('no goal')); await p.waitForTimeout(1100); await shot('scored');
await p.waitForFunction(() => window.__boost.world.phase === 'replay', null, { timeout: 8000 }).catch(() => console.log('no replay')); await p.waitForTimeout(1500); await shot('replay');
await p.evaluate(() => { const g = window.__boost; g.world.score = [4, 2]; g.world.clock = 0; g.world.phase = 'end'; g.onEvent({ t: 'end' }, true); }); await p.waitForTimeout(3500); await shot('win');
await p.waitForFunction(() => !document.querySelector('#o-end').hidden, null, { timeout: 9000 }).catch(() => console.log('no end')); await p.evaluate(() => document.querySelector('#end .board')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(700); await shot('end');
await b.close();
