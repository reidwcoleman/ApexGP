// Every arena's frame in one page, taken in turns (so a busy machine slows them all alike), at 4K:
//   node tools/boost/arenas.mjs <port> [chromebook 1|0] [rounds]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port = '5233', cb = '1', rounds = '16'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&map=park&time=day&weather=clear&chromebook=${cb}&gfx=high`);
await p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
const r = await p.evaluate(async (rounds) => {
  const g = window.__boost, s = g.stage, R = s.renderer, gl = R.getContext(), px = new Uint8Array(4), ids = ['park', 'tokyo', 'miami', 'temple', 'coliseum', 'jungle', 'reef'], out = {};
  s.autoQuality = false;
  for (let i = 0; i < rounds + 1; i++) for (const m of ids) {
    s.lost = false;
    g.setLook(m, 'day', 'clear');
    g.debugCam([0, -3300, 260], [600, 2500, 400], 85);
    for (let k = 0; k < 4; k++) await new Promise((q) => requestAnimationFrame(q));
    s.lost = true;
    R.setPixelRatio(1);
    const o = (out[m] ??= { t: [], s: [] });
    for (const [w, h, to] of [[3840, 2160, o.t], [320, 180, o.s]]) {
      R.setSize(w, h, false);
      R.render(s.scene, s.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const a = performance.now();
      for (let k = 0; k < 3; k++) R.render(s.scene, s.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (i) to.push((performance.now() - a) / 3);
    }
    R.info.autoReset = false; R.info.reset(); R.render(s.scene, s.camera); o.d = R.info.render.calls; o.k = Math.round(R.info.render.triangles / 1000); R.info.autoReset = true;
  }
  return out;
}, +rounds);
const q = (a, f) => a.sort((x, y) => x - y)[Math.floor(f * (a.length - 1))].toFixed(2);
for (const [m, o] of Object.entries(r)) console.log(`${m.padEnd(6)} chromebook=${cb} best ${q(o.t, 0)} half ${q(o.t, 0.5)} ms; tiny ${q(o.s, 0)}; ${o.d} draws, ${o.k}k triangles`);
await b.close();
