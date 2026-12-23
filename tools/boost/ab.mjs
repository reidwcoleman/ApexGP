// Two builds against each other on a busy machine: both open in one browser, single 4K frames taken in turns,
// so whatever else is running slows both alike.
//   node tools/boost/ab.mjs <old port> <new port> [map] [chromebook 1|0] [rounds] [w] [h]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [oldP, newP, map = 'park', cb = '1', rounds = '60', w = '3840', h = '2160'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async (port) => {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&map=${map}&time=day&weather=clear&chromebook=${cb}&gfx=high`);
  await p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  await p.evaluate(async ([W, H]) => {
    const g = window.__boost, s = g.stage, R = s.renderer, gl = R.getContext(), px = new Uint8Array(4);
    // (a slide laid down first, so its marks are in the picture)
    const c = g.world.cars[0];
    c.pos.set(0, -2900, 20); c.vel.set(0, 1500, 0); c.rot.f.set(0, 1, 0); (c.rot.r ?? c.rot.l)?.set(-1, 0, 0); c.rot.u.set(0, 0, 1);
    g.world.pushCar(0);
    const t0 = performance.now();
    g.inputHook = () => ({ throttle: 1, steer: Math.sin((performance.now() - t0) / 300), pitch: 0, yaw: 0, roll: 0, jump: false, boost: true, handbrake: true });
    await new Promise((q) => setTimeout(q, 2500));
    s.autoQuality = false;
    g.debugCam([0, -3300, 200], [0, 1500, 0], 80);
    for (let i = 0; i < 6; i++) await new Promise((q) => requestAnimationFrame(q));
    s.lost = true;
    R.setPixelRatio(1);
    R.setSize(W, H, false);
    window.__frame = (small) => {
      R.setSize(small ? 320 : W, small ? 180 : H, false);
      R.render(s.scene, s.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const a = performance.now();
      for (let k = 0; k < 3; k++) R.render(s.scene, s.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return (performance.now() - a) / 3;
    };
  }, [+w, +h]);
  return p;
};
const P = [await open(oldP), await open(newP)], T = [[], []], S = [[], []];
for (let i = 0; i < +rounds; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) {
  T[k].push(await P[k].evaluate(() => window.__frame(false)));
  if (i % 3 === 0) S[k].push(await P[k].evaluate(() => window.__frame(true)));
}
const q = (a, f) => a.sort((x, y) => x - y)[Math.floor(f * (a.length - 1))].toFixed(2);
['old', 'new'].forEach((n, k) => console.log(`${map} chromebook=${cb} ${n}: best ${q(T[k], 0)} quarter ${q(T[k], 0.25)} half ${q(T[k], 0.5)} ms; tiny picture (triangles, draws) ${q(S[k], 0)} / ${q(S[k], 0.5)}`));
await b.close();
