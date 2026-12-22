// The maps' little pictures and the games page's big one, taken in the game. node tools/sunny/art.mjs   (dev server on 5196)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os';
import { CHROME, ANGLE } from '../chrome.mjs';
const T = fs.mkdtempSync(os.tmpdir() + '/sunny'), b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
const views = { keep: [[-15, 11, 17], [2, 2, -1]], lane: [[-19, 11, 13], [0, 1.5, -1]], blocks: [[-15, 13, 16], [1, 1.5, -1]], yard: [[-19, 11, 13], [1, 2, -1]] };
const page = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.goto('http://localhost:5196/sunny.html?tier=2'); await p.waitForFunction(() => window.__sun, null, { timeout: 120000 }); await p.evaluate(() => __sun.stage.r.setAnimationLoop(null)); return p; };
const q = await page(960, 540);
if (!process.argv.includes('hero')) for (const [m, [f, to]] of Object.entries(views)) {
  await q.evaluate(async ([m, f, to]) => { const g = __sun; g.p.map = m; await g.place(); g.menuEgg.g.visible = false; g.ui.root.style.display = 'none'; const c = g.stage.cam; c.fov = 44; c.position.set(...f); c.lookAt(...to); c.updateProjectionMatrix(); g.stage.render(); g.stage.render(); }, [m, f, to]);
  await q.screenshot({ path: `${T}/${m}.png` }); execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', '480', '270', `${T}/${m}.png`, '-o', `public/sunny/map_${m}.webp`]);
}
const p = await page(1600, 900);
await p.evaluate(async () => {
  const g = __sun; g.p.map = 'blocks'; g.p.mode = 'teams'; g.play(); await new Promise((r) => setTimeout(r, 900)); g.advance(0.03); const m = g.match; m.phase = 'live'; g.ui.root.style.display = 'none'; g.vm.visible = false;
  const A = m.actors, set = (i, o, l, gun) => { Object.assign(A[i], { state: 'egg', hp: 100, vx: 0, vz: 0, vy: 0, ground: true, safe: 0, pitch: 0, roll: 0, reload: 0, y: 0, ...o }); A[i].look = l; A[i].gun = gun; g.views[i].dress(l, i === 0 || i === 2 || i === 4 ? 0 : 1); };
  A.forEach((a) => (a.state = 'out')); const c = (color, pattern, hat) => ({ color, pattern, hat, boots: '#d8432f' });
  const F = Math.PI / 2, on = (n, x, z, turn, o, l, gun) => set(n, { x, z, yaw: F + turn, ...o }, l, gun);
  on(0, -12.6, -16.2, -0.5, { aim: true, vz: 2 }, c('#f3dcc0', 'freckles', 'hat_bobble'), 'spudder'); on(1, -12.2, -13.7, 0.6, { hp: 45, aim: true }, c('#b9dcd6', 'daisies', 'hat_chef'), 'popper'); on(2, -9.8, -16.4, -0.25, { y: 1.4, ground: false }, c('#f7d774', 'zigzag', 'hat_viking'), 'jammer'); on(3, -9.2, -13.2, 0.35, { aim: true }, c('#c9b3e6', 'dots', 'hat_ducky'), 'corker'); on(4, -8.4, -14.9, -0.2, {}, c('#e0633f', 'stripes', 'hat_crown'), 'mill'); on(5, -5, -17, -0.2, { y: 1.2 }, c('#5b9bd0', 'waves', 'hat_party'), 'skewer');
  A.forEach((a, i) => { for (let k = 0; k < 6; k++) g.views[i].update(a, a.gun, 0.05, 1.3); }); g.third = 0;
  g.fx.boom({ x: -4.5, y: 0.3, z: -14 }, 'chilli'); g.fx.shatter({ x: -10.6, y: 0.3, z: -14.6 }, '#f2a3b1'); for (let i = 0; i < 5; i++) g.fx.update(0.028);
  g.items.forEach((o) => (o.visible = false)); const k = g.stage.cam; k.fov = 50; k.position.set(-16.6, 1.75, -15); k.lookAt(-10, 1.2, -15); k.updateProjectionMatrix(); g.stage.render(); g.stage.render();
});
await p.screenshot({ path: `${T}/hero.png` }); execFileSync('cwebp', ['-quiet', '-q', '84', `${T}/hero.png`, '-o', 'public/loading/sunny_hero.webp']); fs.copyFileSync(`${T}/hero.png`, process.argv[2] ?? `${T}/h.png`);
await b.close();
