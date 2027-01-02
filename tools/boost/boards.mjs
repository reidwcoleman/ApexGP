// The stadium's scoreboards, the score on screen and the Tab board: node tools/boost/boards.mjs <folder> <chromebook 0|1> [maps] [port]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, cb = '0', maps = 'park,tokyo,miami,temple,coliseum,jungle,reef', port = '5195'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(maps.split(',').map(async (map) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/403|CORS|ERR_FAILED/.test(m.text()) && console.log(map, m.text().slice(0, 600)));
  p.on('pageerror', (e) => console.log(map, 'pageerror', e.message, e.stack?.slice(0, 200)));
  await p.goto(`http://localhost:${port}/boost.html?settle=0&seed=1&chromebook=${cb}&gfx=high&map=${map}&time=day&weather=clear&intro=0`);
  await p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  await p.evaluate(() => window.__boost.playOffline(3, 0.55, 5));
  await p.waitForFunction(() => window.__boost.world.phase === 'play', null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.__boost, w = g.world; w.score = [3, 2]; w.clock = 94; w.stats.forEach((s, i) => Object.assign(s, { score: 612 - i * 87, goals: [2, 1, 0, 1, 1, 0][i], assists: i % 2, saves: (i * 2) % 3, shots: 4 - (i % 3), demos: i % 3 })); });
  const shot = (n) => p.screenshot({ path: `${out}/board-${cb}-${map}-${n}.jpg`, type: 'jpeg', quality: 90 });
  await p.waitForTimeout(500); await shot('play');
  // the board over a goal, from the middle of the pitch, and close to
  await p.evaluate(() => window.__boost.debugCam([0, 600, 260], [0, 6200, 1350], 46)); await p.waitForTimeout(5200); await shot('far');
  await p.evaluate(() => window.__boost.debugCam([0, 3400, 1500], [0, 6600, 1550], 42)); await p.waitForTimeout(700); await shot('near');
  await p.evaluate(() => window.__boost.debugCam([0, -600, 260], [0, -6200, 1350], 46)); await p.waitForTimeout(500); await shot('other');
  await p.evaluate(() => { const g = window.__boost; g.debugCam(null); g.world.score = [4, 2]; }); await p.waitForTimeout(600); await p.evaluate(() => window.__boost.debugCam([0, 600, 260], [0, 6200, 1350], 46)); await p.waitForTimeout(400); await shot('goal'); await p.waitForTimeout(500); await shot('goal2');
  await p.evaluate(() => { const g = window.__boost; g.debugCam(null); g.showBoard(); }); await p.waitForTimeout(500); await shot('tab');
  await p.close();
}));
await b.close();
