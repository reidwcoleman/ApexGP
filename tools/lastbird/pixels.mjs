// What the picture costs a small computer's graphics, by the best of many frames at a great size (so that other work on this machine falls out): node tools/lastbird/pixels.mjs [port ...]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
for (const port of process.argv.length > 2 ? process.argv.slice(2) : ['5207']) {
  const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio', '--disable-frame-rate-limit'] }), p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 200)));
  await p.goto(`http://localhost:${port}/lastbird.html?x=1&tier=0`); await p.waitForFunction(() => window.__lb, null, { timeout: 40000 });
  console.log(port, await p.evaluate(async () => { const G = __lb.play, st = __lb.stage, gl = st.r.getContext(), px = new Uint8Array(4); G.halt = true; G.lock = () => {}; st.pace = () => {}; const fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), out = [];
    for (const [name, n, at] of [['yard', 3, [0, 1.6, -34, Math.PI]], ['sea', 9, [-9, 6, 60, 1.2]], ['hold', 1, [0, -6, -67, Math.PI]], ['corridor', 5, [4.4, 0, 18, Math.PI]]]) { G.begin(n); G.wake = 0; G.sim.mission.hold = true; const P = G.sim.p; G.sim.foes.length = 0; Object.assign(P, { x: at[0], y: at[1], z: at[2] }); G.yaw = at[3]; P.guns = [{ id: 'ar', optic: 'dot', mag: 30, spare: 90 }]; P.slot = 0; for (let i = 0; i < 12; i++) { P.hp = 100; G.frame(1 / 60); }
      const t = []; for (const k of [0.6, 2.4]) { st.r.setPixelRatio(k); st.r.setSize(innerWidth, innerHeight, false); let best = 1e9; for (let i = 0; i < 40; i++) { const s = performance.now(); st.render(); fin(); best = Math.min(best, performance.now() - s); if (i % 8 === 0) await new Promise((r) => setTimeout(r)); } t.push(best); } out.push(`${name} small ${t[0].toFixed(1)} big ${t[1].toFixed(1)} ms`); st.resize(); }
    return out.join('   '); })); await b.close();
}
