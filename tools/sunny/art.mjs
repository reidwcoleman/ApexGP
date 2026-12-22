// The maps' little pictures and the games page's big one, taken in the game. node tools/sunny/art.mjs   (dev server on 5196)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os';
import { CHROME, ANGLE } from '../chrome.mjs';
const T = fs.mkdtempSync(os.tmpdir() + '/sunny'), b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
const views = { brunch: [[-21, 9, 21], [2, 1, -3]], trains: [[-24, 12, 21], [1, 1, -2]], bench: [[-22, 10, 19], [0, 1.5, -1]], fridge: [[-3, 15.5, 37], [0, 13.2, 0]] };
const page = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.goto('http://localhost:5196/sunny.html?tier=2'); await p.waitForFunction(() => window.__sun, null, { timeout: 120000 }); await p.evaluate(() => __sun.stage.r.setAnimationLoop(null)); return p; };
const q = await page(960, 540);
for (const [m, [f, to]] of Object.entries(views)) {
  await q.evaluate(async ([m, f, to]) => { const g = __sun; g.p.map = m; await g.place(); g.menuEgg.g.visible = false; g.ui.root.style.display = 'none'; const c = g.stage.cam; c.fov = 44; c.position.set(...f); c.lookAt(...to); c.updateProjectionMatrix(); g.stage.render(); g.stage.render(); }, [m, f, to]);
  await q.screenshot({ path: `${T}/${m}.png` }); execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', '480', '270', `${T}/${m}.png`, '-o', `public/sunny/map_${m}.webp`]);
}
const p = await page(1600, 900);
await p.evaluate(async () => {
  const g = __sun; g.p.map = 'brunch'; g.p.mode = 'teams'; g.play(); await new Promise((r) => setTimeout(r, 900)); g.advance(0.03); const m = g.match; m.phase = 'live'; g.ui.root.style.display = 'none'; g.vm.visible = false;
  const A = m.actors, set = (i, o, l, gun) => { Object.assign(A[i], { state: 'egg', hp: 100, vx: 0, vz: 0, vy: 0, ground: true, safe: 0, pitch: 0, roll: 0, reload: 0, y: 0, ...o }); A[i].look = l; A[i].gun = gun; g.views[i].dress(l, i === 0 || i === 2 || i === 4 ? 0 : 1); };
  A.forEach((a) => (a.state = 'out')); const c = (color, pattern, hat) => ({ color, pattern, hat, boots: '#d8432f' });
  const f = -Math.PI / 2, on = (n, x0, z,  turn, o, l, gun) => set(n, { x: x0 + 0.9, z, yaw: f + Math.PI + turn, ...o }, l, gun);
  on(0, -21.4, -1.5, -0.55, { vx: 2, vz: 2, aim: true }, c('#f3dcc0', 'freckles', 'hat_bobble'), 'spudder'); on(1, -21.2, 1.5, 0.75, { hp: 45, aim: true }, c('#b9dcd6', 'daisies', 'hat_chef'), 'popper'); on(2, -18.6, -2.7, -0.3, { y: 1.3, ground: false }, c('#f7d774', 'zigzag', 'hat_viking'), 'jammer'); on(3, -18.4, 2.9, 0.45, { aim: true }, c('#c9b3e6', 'dots', 'hat_ducky'), 'corker'); on(4, -16.6, -0.9, -0.6, {}, c('#e0633f', 'stripes', 'hat_crown'), 'mill'); on(5, -22.9, 0.35, 0.9, { state: 'chick', vz: 5 }, c('#fff', 'plain', ''), 'snapper');
  A.forEach((a, i) => { for (let k = 0; k < 6; k++) g.views[i].update(a, a.gun, 0.05, 1.3); }); g.third = 0;
  g.fx.boom({ x: -13.5, y: 0.3, z: -3 }, 'chilli'); g.fx.shatter({ x: -19.6, y: 0.4, z: 0.6 }, '#b9dcd6'); for (let i = 0; i < 5; i++) g.fx.update(0.028);
  g.items.forEach((o) => (o.visible = false)); const k = g.stage.cam; k.fov = 50; k.position.set(-24.9, 1.85, 0); k.lookAt(-18, 1.15, 0); k.updateProjectionMatrix(); g.stage.render(); g.stage.render();
});
await p.screenshot({ path: `${T}/hero.png` }); execFileSync('cwebp', ['-quiet', '-q', '84', `${T}/hero.png`, '-o', 'public/loading/sunny_hero.webp']); fs.copyFileSync(`${T}/hero.png`, process.argv[2] ?? `${T}/h.png`);
await b.close();
