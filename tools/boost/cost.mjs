// What each part of an arena costs to draw, Chromebook mode by default: hides one part at a time and
// times the same frame with a GPU sync.   node tools/boost/cost.mjs [port] [map] [chromebook 1|0] [w] [h]
// Drawn big (default 3840 x 2160) so the pixels, what a small GPU runs out of, stand out over the noise.
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port = '5233', map = 'tokyo', cb = '1', w = process.env.SOFT ? '960' : '3840', h = process.env.SOFT ? '540' : '2160'] = process.argv.slice(2);
// SOFT=1: drawn by the processor instead. Every instruction and every covered pixel is paid for there, as on a
// small Intel GPU (Apple's hide both), so its shares are the better guide to what to trim for a Chromebook.
const SOFT = +(process.env.SOFT ?? 0); // (1: by part, a map's world as one; 2: the whole frame only)
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: SOFT ? { width: 256, height: 144 } : { width: 1280, height: 720 } });
await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&map=${map}&time=day&weather=clear&chromebook=${cb}`);
await p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
const r = await p.evaluate(async ([W, H, soft]) => {
  const g = window.__boost, s = g.stage, R = s.renderer, gl = R.getContext(), px = new Uint8Array(4);
  s.autoQuality = false;
  g.debugCam([0, -3300, 260], [0, 3000, 800], 90);
  for (let i = 0; i < 6; i++) await new Promise((q) => requestAnimationFrame(q));
  s.lost = true;
  R.setPixelRatio(1);
  R.setSize(W, H, false);
  const time = (n = soft ? 3 : 9) => {
    const t = [];
    for (let i = 0; i < n; i++) {
      const a = performance.now();
      for (let k = soft ? 1 : 3; k; k--) R.render(s.scene, s.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      t.push((performance.now() - a) / (soft ? 1 : 3));
    }
    return t.sort((x, y) => x - y)[0];
  };
  time(soft ? 2 : 6);
  const parts = [], t0 = performance.now();
  const add = (o, n) => o.visible && parts.push([n, o]);
  const root = g.arena.root;
  root.children.forEach((c, i) => {
    if (/^world/.test(c.name) && soft) add(c, c.name);
    else if (/^world/.test(c.name)) c.children.forEach((k, j) => add(k, 'world/' + (k.name || k.material?.name || j)));
    else add(c, (c.name || c.material?.name || c.type) + '#' + i);
  });
  s.scene.children.forEach((c, i) => c !== root && !c.isLight && add(c, 'scene/' + (c.name || c.type) + i));
  const base = time(soft ? 4 : 15), out = [];
  // (and the same frame small: what's left when there are hardly any pixels is the triangles and the draws)
  R.setSize(320, 180, false);
  const small = time(soft ? 4 : 15);
  R.setSize(W, H, false);
  time(3);
  for (const [n, o] of soft === 2 ? [] : parts) {
    if (soft && performance.now() - t0 > 25000) break;
    let tris = 0, draws = 0;
    o.traverse((m) => { if (m.isMesh || m.isPoints) { draws++; tris += ((m.geometry.index?.count ?? m.geometry.attributes.position?.count ?? 0) / 3) * (m.isInstancedMesh ? m.count : 1); } });
    o.visible = false;
    const t = time();
    o.visible = true;
    out.push([n, base - t, Math.round(tris), draws]);
  }
  out.sort((x, y) => y[1] - x[1]);
  return { small, base, again: time(soft ? 4 : 15), out };
}, [+w, +h, SOFT]);
console.log(`${map} chromebook=${cb} whole frame ${r.base.toFixed(2)} ms (again ${r.again.toFixed(2)}); at 320x180 ${r.small.toFixed(2)} ms`);
for (const [n, t, tr, d] of r.out.filter((x) => x[1] > (SOFT ? 0.8 : 0.12) || x[2] > 8000)) console.log(`  ${t.toFixed(2).padStart(6)} ms  ${String(tr).padStart(7)} tris ${String(d).padStart(3)} draws  ${n}`);
await b.close();
