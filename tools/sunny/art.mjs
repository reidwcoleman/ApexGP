// The maps' little pictures and the games page's big one, taken in the game. node tools/sunny/art.mjs [OUT.png] [hero]   (dev server on 5196)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os';
import { CHROME, ANGLE } from '../chrome.mjs';
const T = fs.mkdtempSync(os.tmpdir() + '/sunny'), b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
const views = { castle: [[-27, 13, 25], [1, 3, -2]], roofs: [[-21, 12.5, 17], [2, 3.5, -4]], ruins: [[-23, 13, 24], [1, 3, -1]], docks: [[-20, 12, 22], [2, 3, -1]], frost: [[-22, 12, 23], [1, 3, -2]], moon: [[-23, 12, 21], [2, 3.5, -2]], alley: [[-15, 11, 15], [1, 3, -2]], bridge: [[-25, 10.5, 15], [2, 3, -1]] };
const page = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.addInitScript(() => localStorage.setItem('sunny.v1', '{"online":false}')); await p.goto('http://localhost:5196/sunny.html?tier=2'); await p.waitForFunction(() => window.__sun, null, { timeout: 90000 }); await p.evaluate(() => { __sun.stage.r.setAnimationLoop(null); document.getElementById('loading').remove(); }); return p; };
const maps = async () => { const q = await page(960, 540); for (const [m, [f, to]] of Object.entries(views)) {
  await q.evaluate(async ([m, f, to]) => { const g = __sun, { MAPS } = await import('/src/sunny/maps.ts'); await g.stage.build(MAPS[m]); g.stage.studio(false); g.menuEgg.g.visible = g.dish.visible = false; g.ui.root.style.display = 'none'; const c = g.stage.cam; c.fov = 40; c.near = m === 'alley' ? 7 : 0.1; c.position.set(...f); c.lookAt(...to); c.updateProjectionMatrix(); g.stage.render(); g.stage.render(); }, [m, f, to]);
  await q.screenshot({ path: `${T}/${m}.png` }); execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', '480', '270', `${T}/${m}.png`, '-o', `public/sunny/map_${m}.webp`]); } };
const hero = async () => { const p = await page(1600, 900); await p.evaluate(async () => {
  const g = __sun; g.p.map = 'castle'; g.next = 'castle'; g.p.mode = 'ffa'; g.play(); await new Promise((r) => setTimeout(r, 1200)); g.advance(0.03); const m = g.match; g.ui.root.style.display = 'none'; g.vm.visible = false; const A = m.actors; A.forEach((a) => (a.state = 'out')); g.items.forEach((o) => (o.visible = false));
  const cx = -13.4, cz = -20.4, A0 = -1.32, at = (n, far, side, y, turn, o, look, gun) => { const dx = -Math.sin(A0), dz = -Math.cos(A0), x = cx + dx * far - dz * side, z = cz + dz * far + dx * side; Object.assign(A[n], { state: 'egg', hp: 100, vx: 0, vy: 0, vz: 0, ground: !y, safe: 0, pitch: 0, reload: 0, x, z, y: 3.03 + y, yaw: A0 + turn, ...o }); A[n].look = look; A[n].gun = gun; g.views[n].dress(look, -1); };
  const L = (color, pattern, hat) => ({ color, pattern, hat, boots: '#d8432f', skins: 'aeaajiha' });
  at(1, 3.2, -1.3, 0, 3.5, { aim: true }, L('#f3dcc0', 's_smile', 'hat_bobble'), 'spudder'); at(2, 4.5, 1.1, 0, -2.75, { hp: 40, aim: true }, L('#d9a679', 's_bolt', 'hat_viking'), 'popper'); at(3, 5.6, -0.3, 1.5, 2.9, {}, L('#faf6ee', 's_star', 'hat_chef'), 'jammer'); at(4, 7, 2.6, 0, -2.2, {}, L('#b9dcd6', 's_paw', 'hat_prop'), 'corker'); at(5, 7.6, -2.9, 1.1, 2.2, {}, L('#f7d774', 's_dizzy', 'hat_crown'), 'mill');
  for (let i = 1; i < 6; i++) for (let k = 0; k < 6; k++) g.views[i].update(A[i], A[i].gun, 0.05, 1.3);
  const f = (far, side, y) => { const dx = -Math.sin(A0), dz = -Math.cos(A0); return { x: cx + dx * far - dz * side, y: 3 + y, z: cz + dz * far + dx * side }; };
  g.fx.boom(f(10, 1.2, 0.4), 'chilli'); g.fx.shatter(f(5.2, 0.1, 0.2), '#f2a3b1'); for (let i = 0; i < 5; i++) g.fx.update(0.028);
  const k = g.stage.cam, to = f(9, 0.5, 1.25); k.fov = 50; k.position.set(cx, 4.05, cz); k.lookAt(to.x, to.y, to.z); k.updateProjectionMatrix(); g.stage.render(); g.stage.render();
}); await p.screenshot({ path: `${T}/hero.png` }); execFileSync('cwebp', ['-quiet', '-q', '84', `${T}/hero.png`, '-o', 'public/loading/sunny_hero.webp']); fs.copyFileSync(`${T}/hero.png`, process.argv[2] ?? `${T}/h.png`); };
await Promise.all(process.argv.includes('hero') ? [hero()] : [maps(), hero()]); await b.close();
