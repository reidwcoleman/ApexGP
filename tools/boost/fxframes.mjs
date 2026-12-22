// Every goal explosion played through at a goal, every frame looked at: a frame gone black is a shader
// that made a number that isn't one (the bloom spreads it over the screen). And what each costs.
//   node tools/boost/fxframes.mjs <port> [chromebook 0|1] [map]
import { chromium } from 'playwright-core';
import { ANGLE, CHROME } from '../chrome.mjs';
const [port = 5233, cb = 0, map = 'park'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const out = await Promise.all([0, 1].map(async (w) => {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = [];
  p.on('console', (m) => m.type() === 'error' && !/403|Failed to load/.test(m.text()) && errs.push(m.text().slice(0, 300)));
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://localhost:${port}/boost.html?auto=1&size=1&skill=0&min=9&weather=clear&seed=1&chromebook=${cb}&map=${map}`);
  await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  return [await p.evaluate(async (w) => {
    const g = window.__boost, V = g.world.ball.pos.constructor, fx = g.fx, src = document.getElementById('gl');
    g.world.step = () => {};
    g.dbgCam = { fov: 60, pos: new V(900, 1500, 420), look: new V(0, 5120, 760) };
    const c = document.createElement('canvas');
    c.width = 32; c.height = 18;
    const x = c.getContext('2d', { willReadFrequently: true });
    const real = g.stage.render.bind(g.stage);
    let seen = [];
    g.stage.render = (...a) => {
      const r = real(...a);
      x.drawImage(src, 0, 0, 32, 18);
      const d = x.getImageData(0, 0, 32, 18).data;
      let s = 0, z = 0;
      for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; s += v; if (v < 6) z++; }
      seen.push([s / d.length, z]);
      return r;
    };
    const rows = [];
    let up = 0, n = 0;
    const u = fx.update.bind(fx);
    fx.update = (dt) => { const t = performance.now(); u(dt); up += performance.now() - t; n++; };
    for (let i = w; i < 16; i += 2) {
      seen = []; up = 0; n = 0;
      const t0 = performance.now();
      fx.goal(0, 5150, 260, i % 4 < 2 ? 0 : 1, i);
      const born = performance.now() - t0;
      let most = [0, 0];
      const end = performance.now() + 3300;
      while (performance.now() < end) { await new Promise((q) => requestAnimationFrame(q)); most = (fx.counts ?? [0, 0]).map((v, k) => Math.max(v, most[k])); }
      rows.push({ i, frames: seen.length, black: seen.filter((q) => q[1] > 400).length, dimmest: +Math.min(...seen.map((q) => q[0])).toFixed(0), bornMs: +born.toFixed(1), updateMs: +(up / n).toFixed(2), light: most[0], stuff: most[1] });
    }
    return rows;
  }, w), errs];
}));
await b.close();
console.table(out.flatMap((o) => o[0]).sort((a, c) => a.i - c.i));
const bad = out.flatMap((o) => o[0]).filter((r) => r.black);
console.log(bad.length ? `BLACK FRAMES in ${bad.map((r) => r.i)}` : 'no black frames', out.flatMap((o) => o[1]).join('\n') || 'no errors');
