// Pictures of Sunny Side Down. node tools/sunny/look.mjs OUT [map,map|all] [over,play,high,menu] [tier]   (dev server on 5196)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, maps = 'all', what = 'over,play', tier = '2'] = process.argv.slice(2), M = maps === 'all' ? ['castle', 'roofs', 'ruins', 'docks', 'frost', 'moon', 'alley', 'bridge'] : maps.split(','); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
await Promise.all(M.map(async (m, i) => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), seen = new Set(), bad = (t) => { if (!seen.has(t)) { seen.add(t); console.log(m, t); } };
  p.on('pageerror', (e) => bad('pageerror ' + (e.stack ?? e.message).slice(0, 500))); p.on('console', (q) => (q.type() === 'error' || /THREE|shader/i.test(q.text())) && bad(q.type() + ' ' + q.text().slice(0, 500)));
  await p.addInitScript(([m, mode]) => localStorage.setItem('sunny.v1', JSON.stringify({ name: 'Reid', map: m, mode, online: false, level: 'medium', coins: 640, look: { hat: 'hat_bobble', color: '#f3dcc0', pattern: 's_smile' } })), [m, ['ffa', 'teams', 'pan', 'nest'][i % 4]]);
  await p.goto(`http://localhost:5196/sunny.html?tier=${tier}`); await p.waitForFunction(() => window.__sun, null, { timeout: 90000 }).catch(async () => console.log(m, 'never loaded', await p.textContent('#lstep'))); await p.waitForTimeout(1700);
  const shot = (n) => p.screenshot({ path: `${out}/${m}_${n}.jpg`, type: 'jpeg', quality: 82 });
  if (what.includes('menu')) { await p.waitForFunction(() => getComputedStyle(document.getElementById('loading')).opacity === '0'); await shot('menu'); for (const t of ['shop', 'profile', 'settings']) { await p.click(`[data-do="tab:${t}"]`); await p.waitForTimeout(700); await shot(t); } await p.click('[data-do="tab:home"]'); await p.click('[data-do="pop:modes"]'); await p.waitForTimeout(700); await shot('modes'); }
  await p.evaluate(() => { const g = __sun; g.stage.r.setAnimationLoop(null); g.play(); }); await p.waitForTimeout(700);
  await p.evaluate(() => { const g = __sun; g.paused = false; g.ui.hide(); for (let i = 0; i < 500; i++) { g.me.safe = 1; g.advance(1 / 30); } });
  const view = (from, to, fov) => p.evaluate(([f, t, fov]) => { const g = __sun; g.draw(0.03); g.ui.root.style.display = 'none'; g.vm.visible = false; const c = g.stage.cam; if (g.match.g.map.id === 'roofs' || g.match.g.map.id === 'alley') c.near = 30; c.fov = fov; c.position.set(...f); c.lookAt(...t); c.updateProjectionMatrix(); g.stage.render(); g.stage.render(); g.ui.root.style.display = ''; }, [from, to, fov]);
  if (what.includes('over')) { await view(m === 'roofs' ? [-30, 40, 34] : m === 'alley' ? [-24, 34, 28] : [-34, 34, 40], [0, 0, 2], m === 'docks' ? 52 : 46); await p.evaluate(() => (__sun.ui.root.style.display = 'none')); await shot('over'); await p.evaluate(() => { __sun.stage.cam.near = 0.03; }); await p.evaluate(() => (__sun.ui.root.style.display = '')); }
  for (const [n, high] of [['play', 0], ['high', 1]]) if (what.includes(n)) {
    // stood somewhere with another egg in sight, not too near
    await p.evaluate((high) => { const g = __sun, m = g.match, me = g.me, N = m.g.nav.spots.filter((s) => s.main && s.edge < 1 && (high ? s.y > 3.5 : s.y < 2.6)); let best = null, bs = -1; for (let i = 0; i < 260; i++) { const s = N[Math.floor(Math.random() * N.length)], e = { x: s.x, y: s.y + 0.86, z: s.z }; let k = 0, f = null; for (const q of m.actors) { if (q === me || !m.foes(me, q) || q.state !== 'egg') continue; const d = Math.hypot(q.x - s.x, q.z - s.z); if (d > 4 && d < (high ? 26 : 13) && m.g.solid.sees(e, { x: q.x, y: q.y + 0.6, z: q.z })) { k += 20 - Math.abs(d - (high ? 15 : 7)); f ??= q; } } if (f && k > bs) { bs = k; best = [s, f]; } } if (best) { const [s, f] = best; m.put(me, { x: s.x, y: s.y + 0.02, z: s.z }, Math.atan2(-(f.x - s.x), -(f.z - s.z)) + 0.1); me.pitch = Math.atan2(f.y - s.y - 0.4, Math.hypot(f.x - s.x, f.z - s.z)); me.ground = true; } g.camY = me.y; for (let i = 0; i < 24; i++) { g.frames++; g.draw(0.03); } g.stage.render(); g.stage.render(); }, high);
    await shot(n);
  }
}));
await b.close();
