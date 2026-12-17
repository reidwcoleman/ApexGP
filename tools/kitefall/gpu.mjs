// True GPU time (timer queries, the quiet quarter of the samples) for the whole frame with parts switched off in turn.
// node tools/kitefall/gpu.mjs [?lean] [width height dpr]
import { chromium } from 'playwright-core';
const [q = '', w = 1440, h = 900, d = 2] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +d }), p = await c.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5291/kitefall.html' + q);
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
console.log(await p.evaluate(async () => {
  const g = kf, W = g.w, gl = g.r.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), out = [];
  g.hour = 0; g.solo(); g.govern = () => {}; g.hold = true;
  g.m.think = () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0 });
  const a = g.me, next = () => new Promise((r) => requestAnimationFrame(r));
  const put = (x, z, y) => { a.hp = 100; a.air = 0; a.b.x = x; a.b.z = z; a.b.y = W.solids.floorAt(x, z, 300).y; a.b.vx = a.b.vy = a.b.vz = 0; g.look(y, -0.05); W.force = true; };
  const cost = async (n = 24) => {
    const L = [];
    for (let i = 0; i < 4; i++) g.frame(1 / 60), await next();
    for (let i = 0; i < n; i++) {
      const Q = gl.createQuery();
      gl.beginQuery(X.TIME_ELAPSED_EXT, Q); g.frame(1 / 60); gl.endQuery(X.TIME_ELAPSED_EXT);
      let k = 0; do await next(); while (!gl.getQueryParameter(Q, gl.QUERY_RESULT_AVAILABLE) && k++ < 60);
      L.push(gl.getQueryParameter(Q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(Q);
    }
    L.sort((x, y) => x - y);
    return L.slice(0, n >> 2).reduce((x, y) => x + y) / (n >> 2);
  };
  const S = W.scene, vis = (o) => [() => (o().visible = false), () => (o().visible = true)];
  const off = {
    'contact shade': !g.lean && [() => (g.post.ao = false), () => (g.post.ao = true)],
    shadows: g.r.shadowMap.enabled && [() => (g.r.shadowMap.autoUpdate = false), () => (g.r.shadowMap.autoUpdate = true)],
    'environment light': [() => (S.environment = null), () => (S.environment = W.sky.env)],
    grass: W.grass && [() => W.grass.meshes.forEach((m) => (m.visible = false)), () => W.grass.meshes.forEach((m) => (m.visible = true))],
    ground: vis(() => W.terrain.group), 'painted things': vis(() => W.paint), sky: vis(() => W.sky.mesh), sea: vis(() => W.sea),
    'whole scene': vis(() => S),
    'half the pixels': [() => (g.post.scale = 0.707), () => (g.post.scale = 1)],
  };
  out.push(`window ${g.r.domElement.width}x${g.r.domElement.height}, scene ${g.post.w}x${g.post.h}`);
  for (const [n, x, z, y] of [['town', 14, 26, 2.6], ['moor', -190, -60, 2.4], ['woods', 60, -230, 3], ['harbour', 48, 360, 3.1], ['Frostholm', 250, -215, 2.7], ['Saffron', -300, 290, 3.5], ['Brightwater', 384, -50, 3.1], ['fair', 120, 215, 2.7], ['Petal', -360, 10, 4.3], ['Mosswater', -250, -270, 3.9], ['Greywatch', -8, -350, 3.1], ['Starfall', -120, -20, 3.1]]) {
    put(x, z, y); for (let i = 0; i < 30; i++) g.frame(1 / 60);
    const base = await cost(40), r = [];
    if (n === 'town' || n === 'moor') for (const k in off) { if (!off[k]) continue; off[k][0](); const v = await cost(); off[k][1](); r.push(`${k} ${(base - v).toFixed(1)}`); }
    out.push(`${n}: ${base.toFixed(1)} ms GPU, ${g.r.info.render.calls} calls, ${(g.r.info.render.triangles / 1e6).toFixed(2)}M tris${r.length ? '\n    ' + r.join(', ') : ''}`);
  }
  return out.join('\n');
}));
await b.close();
