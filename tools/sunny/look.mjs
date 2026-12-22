// Pictures of Sunny Side Down. node tools/sunny/look.mjs OUT [map,map|all] [over,play,menu] [tier]   (dev server on 5196)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, maps = 'all', what = 'over,play', tier = '2'] = process.argv.slice(2), M = maps === 'all' ? ['brunch', 'trains', 'bench', 'fridge'] : maps.split(','); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
await Promise.all(M.map(async (m) => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 810 } })).newPage(), seen = new Set();
  const bad = (t) => { if (!seen.has(t)) { seen.add(t); console.log(m, t); } };
  p.on('pageerror', (e) => bad('pageerror ' + (e.stack ?? e.message).slice(0, 500))); p.on('console', (q) => (q.type() === 'error' || /THREE|shader/i.test(q.text())) && bad(q.type() + ' ' + q.text().slice(0, 500)));
  await p.addInitScript((m) => localStorage.setItem('sunny.v1', JSON.stringify({ name: 'Reid', map: m, mode: m === 'bench' ? 'goose' : 'teams', level: 'medium', lv: 9, look: { hat: 'hat_bobble', color: '#b9dcd6', pattern: 'daisies', boots: '#d8432f' } })), m);
  const t = Date.now(); await p.goto(`http://localhost:5196/sunny.html?tier=${tier}`); await p.waitForFunction(() => window.__sun, null, { timeout: 150000 }).catch(async () => { console.log(m, 'never loaded', await p.textContent('#lstep')); });
  console.log(m, 'loaded', Date.now() - t, 'ms'); await p.waitForTimeout(1500);
  if (what.includes('menu')) await p.screenshot({ path: `${out}/${m}_menu.png` });
  await p.evaluate(() => { const g = __sun; g.stage.r.setAnimationLoop(null); g.play(); }); await p.waitForTimeout(900);
  await p.evaluate(() => { const g = __sun; for (let i = 0; i < 420; i++) g.advance(1 / 30); });
  if (what.includes('over')) { await p.evaluate((m) => { const g = __sun; g.draw(0.03); for (const v of g.views) v.g.visible = true; g.ui.hud.hidden = true; g.vm.visible = false; const c = g.stage.cam; c.fov = 50; if (m === 'fridge') { c.position.set(0, 16, 48); c.lookAt(0, 13, 0); } else { c.position.set(-34, 27, 36); c.lookAt(0, 0, 2); } c.updateProjectionMatrix(); g.stage.render(); g.stage.render(); }, m); await p.screenshot({ path: `${out}/${m}_over.png` }); }
  if (what.includes('play')) {
    await p.evaluate(() => { const g = __sun; g.ui.hud.hidden = false; let t = 0; const m = g.match, me = g.me; const ok = () => me.state === 'egg' && m.actors.some((q) => q !== me && m.foes(me, q) && q.state === 'egg' && Math.hypot(q.x - me.x, q.z - me.z) < 13 && Math.abs(q.y - me.y) < 2 && m.g.solid.sees(m.eye(me), { x: q.x, y: q.y + 0.7, z: q.z })); while (!ok() && t++ < 60) { const f = m.actors.find((q) => q !== me && m.foes(me, q) && q.state === 'egg'); if (f) { const s = m.g.nav.random(Math.random, f, 9); m.put(me, { x: s.x, y: s.y + 0.05, z: s.z }, 0); } } const f = m.actors.filter((q) => q !== me && m.foes(me, q) && q.state === 'egg').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (f) { me.yaw = Math.atan2(-(f.x - me.x), -(f.z - me.z)) + 0.12; me.pitch = -0.06; } g.p.fov = 80; for (let i = 0; i < 12; i++) g.draw(0.03); g.stage.render(); g.stage.render(); });
    await p.screenshot({ path: `${out}/${m}_play.png` });
  }
}));
await b.close();
