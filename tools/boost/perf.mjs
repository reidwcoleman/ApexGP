// Frame cost of each arena on the real GPU: node tools/boost/perf.mjs [port] [chromebook 0|1] [map,map] [time]
// Draws the same view back to back with a GPU sync after each frame, so it reads the drawing cost, not
// the screen's refresh. Compare runs made close together: other work on the machine moves the numbers.
import { chromium } from 'playwright-core';
const [port = '5233', cb = '0', maps = 'park,tokyo', time = 'day'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const map of maps.split(',')) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&map=${map}&time=${time}&weather=clear&gfx=high&chromebook=${cb}`);
  await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    const g = window.__boost, s = g.stage, gl = s.renderer.getContext(), px = new Uint8Array(4), out = {};
    const V = { low: [[0, -4300, 320], [0, 3000, 900], 85], side: [[3000, 0, 300], [-4096, 800, 1300], 90], corner: [[-3300, -4100, 1500], [1500, 3000, 300], 85] };
    for (const [k, v] of Object.entries(V)) {
      g.debugCam(...v);
      for (let i = 0; i < 4; i++) await new Promise((q) => requestAnimationFrame(q));
      const t = [];
      for (let i = 0; i < 12; i++) {
        const a = performance.now();
        s.render(0.016);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        t.push(performance.now() - a);
      }
      t.sort((a, c) => a - c);
      s.renderer.info.autoReset = false;
      s.renderer.info.reset();
      s.render(0.016);
      out[k] = `${t[3].toFixed(1)} ms, ${s.renderer.info.render.calls} draws, ${(s.renderer.info.render.triangles / 1000).toFixed(0)}k tris`;
      s.renderer.info.autoReset = true;
    }
    return { gpu: s.gpu.slice(0, 60), out };
  });
  console.log(map, JSON.stringify(r.out), r.gpu, errs.length ? 'ERRORS ' + errs.slice(0, 2) : '');
  await p.close();
}
await b.close();
