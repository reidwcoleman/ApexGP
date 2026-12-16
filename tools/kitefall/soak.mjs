// An autopilot plays whole matches through the real player code and renderer. node tools/kitefall/soak.mjs [matches] [--lean]
import { chromium } from 'playwright-core';
const N = +(process.argv[2] ?? 2), lean = process.argv.includes('--lean') ? '?lean' : '';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const p = await b.newPage({ viewport: { width: 960, height: 600 } });
let errs = 0;
p.on('pageerror', (e) => (errs++, console.log('ERR', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' | '))));
p.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && (errs++, console.log('CONSOLE', m.text().slice(0, 400))));
await p.goto('http://localhost:5190/kitefall.html' + lean);
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
for (let k = 0; k < N; k++) {
  const r = await p.evaluate(async () => {
    const g = kf;
    g.hold = true;
    g.solo();
    const m = g.m, me = g.me, seen = { build: 0, kite: 0, shots: 0, chests: 0, heals: 0, slide: 0 };
    const on = m.on;
    m.on = (a) => { if (a.by === 1) { if (a.t === 'place') seen.build++; if (a.t === 'shot') seen.shots++; if (a.t === 'chest') seen.chests++; } if (a.t === 'heal' && a.id === 1) seen.heals++; on(a); };
    const read = g.readInput.bind(g);
    let last = null, stuck = 0, worst = 0, wp = null, nan = 0;
    g.readInput = () => { const i = m.think(me, 1 / 30); g.yaw = i.yaw; g.pitch = i.pitch; return i; };
    const t0 = performance.now();
    let n = 0;
    while (g.state === 'play' && n < 30 * 900) {
      g.frame(1 / 30);
      n++;
      if (me.air === 2) seen.kite = 1;
      if (!(Number.isFinite(me.b.x + me.b.y + me.b.z) && Number.isFinite(g.cam.position.x + g.cam.position.y))) nan++;
      if (me.alive && !me.air && me.b.y < g.w.isl.heightAt(me.b.x, me.b.z) - 0.6 && me.b.y > -0.8) worst++;
      if (n % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    const under = m.actors.filter((a) => a.alive && !a.air && a.b.y < g.w.isl.heightAt(a.b.x, a.b.z) - 0.6 && a.b.y > -0.8).length;
    const out = { placed: me.place, kills: me.kills, t: Math.round(m.t), seen, nan, sunk: worst, under, ms: ((performance.now() - t0) / n).toFixed(1), av: g.av.size, geos: g.r.info.memory.geometries, tex: g.r.info.memory.textures, prog: g.r.info.programs.length, spawn: document.querySelector('.end h2')?.textContent };
    delete g.readInput;
    g.quit();
    g.frame(1 / 60);
    return out;
  });
  console.log(JSON.stringify(r));
}
console.log(errs ? `FAIL ${errs} errors` : 'PASS no errors');
await b.close();
