// node tools/boost/goalviews.mjs <port> <chromebook 0|1> <map> <out dir> [names]: close looks at the goals, the walls and the curves
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port, cb, map, out, only] = process.argv.slice(2);
const V = {
  front: [[0, 3300, 320], [0, 5400, 300], 75], mouth: [[-700, 4300, 240], [250, 5700, 260], 85], inside: [[0, 5250, 330], [300, 6000, 200], 95],
  insideup: [[-300, 5200, 120], [500, 5900, 520], 95], out: [[500, 5850, 260], [-400, 4200, 260], 95], post: [[-1500, 4550, 330], [-880, 5180, 260], 70],
  ramp: [[2300, 4000, 260], [1800, 5120, 200], 75], corner: [[1700, 3300, 420], [3700, 4500, 350], 85], side: [[2700, 300, 300], [4096, 1100, 260], 85],
  top: [[2300, 2500, 1300], [4000, 3900, 1950], 85], chase: [[-300, 3500, 190], [100, 5120, 230], 95], wide: [[0, 900, 500], [0, 5120, 700], 90],
};
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = new Set();
p.on('console', (m) => m.type() === 'error' && errs.add(m.text().slice(0, 500)));
p.on('pageerror', (e) => errs.add(e.message));
await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&map=${map}&weather=clear&gfx=high&chromebook=${cb}`);
await p.waitForFunction(() => window.__ready && window.__boost, null, { timeout: 80000 });
await p.waitForTimeout(1200);
await p.addStyleTag({ content: '#ui,[class*=chromebook]{opacity:0!important}' });
for (const n of only ? only.split(',') : Object.keys(V)) {
  await p.evaluate((v) => window.__boost.debugCam(...v), V[n]);
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${out}/${map}${cb}-${n}.png` });
}
console.log(map, cb, errs.size ? [...errs].join('\n') : 'no errors');
await b.close();
