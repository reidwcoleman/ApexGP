// The stands close up, in every arena: node tools/boost/crowd.mjs <folder> <chromebook 0|1> [map,map…] [port]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, cb = '0', maps = 'park,tokyo,miami,temple,coliseum,jungle,reef', port = '5195'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(maps.split(',').map(async (map) => {
  const p = await b.newPage({ viewport: { width: 1000, height: 562 } });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/403|CORS|ERR_FAILED/.test(m.text()) && console.log(map, m.text().slice(0, 700)));
  p.on('pageerror', (e) => console.log(map, 'pageerror', e.message));
  await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&seed=1&chromebook=${cb}&gfx=high&map=${map}&time=day&weather=clear`);
  await p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  await p.addStyleTag({ content: '#ui,.cb-note{visibility:hidden!important}' });
  const r = await p.evaluate(() => {
    let m; window.__boost.stage.scene.traverse((o) => { if (o.name === 'fans' && o.parent?.visible) m = o; });
    const a = m.geometry.attributes.at, A = a.array, o = []; 
    // (a row near the middle of one side, and one behind a goal)
    const near = (fx, fy) => { let b = 0, d = 1e9; for (let i = 0; i < a.count; i++) { const q = Math.hypot(A[i * 4] - fx, A[i * 4 + 1] - fy) + A[i * 4 + 2] * 0.5; if (q < d) { d = q; b = i; } } return [...A.slice(b * 4, b * 4 + 4)]; };
    o.push(near(-60, -25), near(-60, 30)); return { o, n: a.count };
  });
  for (const [k, [x, y, z, t]] of r.o.entries()) {
    const fx = -Math.sin(t), fy = Math.cos(t), d = k ? 26 : 7;
    await p.evaluate((c) => window.__boost.debugCam(...c), [[(x + fx * d) * 100, (y + fy * d) * 100, (z + (k ? 6 : 2.6)) * 100], [(x - fx * 3) * 100, (y - fy * 3) * 100, (z + 1.6) * 100], 50]);
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}/crowd-${cb}-${map}-${k}.jpg`, type: 'jpeg', quality: 88 });
  }
  // and as they are when orange scores: orange's end up, blue's down
  for (const [k, sy] of [[2, 1], [3, -1]]) {
    await p.evaluate((sy) => { const g = window.__boost; clearInterval(window.iv); window.iv = setInterval(() => { g.excite = 1; }, 10); g.world.score = [1, 0]; g.debugCam([-1500, sy * 1500, 500], [-7200, sy * 4600, 700], 50); }, sy);
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${out}/crowd-${cb}-${map}-${k}.jpg`, type: 'jpeg', quality: 88 });
  }
  console.log(cb, map, r.n, 'fans'); await p.close();
}));
await b.close();
