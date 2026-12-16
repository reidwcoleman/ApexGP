// What each part of the picture costs: the same view, each thing switched off and on in turn. node tools/kitefall/perf.mjs [?lean]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5190/kitefall.html' + (process.argv[2] ?? ''));
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
const r = await p.evaluate(async () => {
  const g = kf, a = (g.solo(), g.me), gl = g.r.getContext(), px = new Uint8Array(4), out = {};
  g.hold = true; g.govern = () => {};
  const med = (l) => l.sort((x, y) => x - y)[l.length >> 1];
  const put = (x, z, yaw) => { a.air = 0; a.b.x = x; a.b.z = z; a.b.y = g.w.solids.floorAt(x, z, 300).y; a.b.vx = a.b.vy = a.b.vz = 0; g.look(yaw, -0.05); g.w.force = true; };
  const one = () => { const t = performance.now(); g.frame(1 / 60); const c = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [performance.now() - t, c - t]; };
  const run = async (n) => { const T = [], C = []; for (let i = 0; i < n; i++) { await new Promise((q) => setTimeout(q, 0)); const [t, c] = one(); T.push(t); C.push(c); } return [med(T), med(C)]; };
  for (const [n, x, z, y] of [['town', 14, 26, 2.6], ['moor', -190, -60, 2.4], ['woods', 60, -230, 3.0], ['harbour', 48, 360, 3.1]]) { put(x, z, y); await run(12); const [t, c] = await run(40); out[n] = `${t.toFixed(1)} ms, script ${c.toFixed(1)}, ${(g.r.info.render.triangles / 1e6).toFixed(2)}M tris, ${g.r.info.render.calls} calls`; }
  put(14, 26, 2.6); await run(12);
  const P = g.post.comp.passes, W = g.w, off = {
    grass: [() => W.grass?.meshes.forEach((m) => (m.visible = false)), () => W.grass?.meshes.forEach((m) => (m.visible = true))],
    shadows: [() => (g.r.shadowMap.autoUpdate = false), () => (g.r.shadowMap.autoUpdate = true)],
    ao: [() => g.post.ao && (g.post.ao.enabled = false), () => g.post.ao && (g.post.ao.enabled = true)],
    smaa: [() => P.length > 3 && ((P.at(-1).enabled = false), (P.at(-2).renderToScreen = true)), () => P.length > 3 && ((P.at(-2).renderToScreen = false), (P.at(-1).enabled = true))],
    ground: [() => (W.terrain.group.visible = false), () => (W.terrain.group.visible = true)],
    'sky, sea': [() => (W.sky.mesh.visible = W.sea.visible = false), () => (W.sky.mesh.visible = W.sea.visible = true)],
    buildings: [() => (W.paint.visible = false), () => (W.paint.visible = true)],
    'half pixels': [() => ((g.px = 0.707), g.resize()), () => ((g.px = 1), g.resize())],
  };
  for (const k in off) { let d = []; for (let q = 0; q < 5; q++) { off[k][0](); await run(3); const [x] = await run(9); off[k][1](); await run(3); const [y] = await run(9); d.push(y - x); } out['- ' + k] = med(d).toFixed(1) + ' ms'; }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
