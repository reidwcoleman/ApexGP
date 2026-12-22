// What a frame draws: triangles and draw calls by part, only what's in view.
//   node tools/boost/tris.mjs [port] [map] [chromebook 1|0]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port = '5233', map = 'tokyo', cb = '1'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(`http://localhost:${port}/boost.html?auto=1&map=${map}&time=day&weather=clear&chromebook=${cb}`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await p.waitForTimeout(3000);
const rows = await p.evaluate(() => {
  const g = window.__boost, s = g.stage, R = s.renderer, info = R.info;
  g.debugCam([0, -3300, 260], [0, 3000, 800], 90);
  s.lost = true;
  R.render(s.scene, s.camera);
  const out = [['ALL', info.render.triangles, info.render.calls]];
  const seen = [];
  const walk = (o, path) => {
    if (!o.visible) return;
    const n = path + '/' + (o.name || o.material?.name || o.type);
    if (o.isMesh || o.isPoints || o.isLine) seen.push([n, o]);
    o.children.forEach((c) => walk(c, n));
  };
  walk(s.scene, '');
  const sum = {};
  for (const [n, o] of seen) {
    const was = seen.map(([, q]) => q.layers.mask);
    seen.forEach(([, q]) => q !== o && (q.layers.mask = 0));
    R.render(s.scene, s.camera);
    seen.forEach(([, q], i) => (q.layers.mask = was[i]));
    const k = n.replace(/\/Scene\/?/, '');
    sum[k] ??= [k, 0, 0];
    sum[k][1] += info.render.triangles;
    sum[k][2] += info.render.calls;
  }
  return [...out, ...Object.values(sum).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1])];
});
for (const [n, t, c] of rows.slice(0, 34)) console.log(String(Math.round(t)).padStart(8), String(c).padStart(4), n);
await b.close();
