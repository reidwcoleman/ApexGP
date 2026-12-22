// Every place, empty: from outside and above, and three looks from where an egg stands. node tools/sunny/views.mjs OUT [map,map|all] [tier] [over|eye|both]   (dev server on 5196)
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import { CHROME, ANGLE } from '../chrome.mjs';
const [out, maps = 'all', tier = '1', what = 'both'] = process.argv.slice(2), all = ['castle', 'roofs', 'ruins', 'docks', 'frost', 'moon', 'alley', 'bridge', 'cake', 'farm'], L = maps === 'all' ? all : maps.split(','); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
await Promise.all([0, 1].map(async () => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300))); p.on('console', (q) => /THREE|shader/i.test(q.text()) && console.log(q.text().slice(0, 300)));
  await p.addInitScript(() => localStorage.setItem('sunny.v1', '{"online":false}')); await p.goto(`http://localhost:5196/sunny.html?tier=${tier}`); await p.waitForFunction(() => window.__sun, null, { timeout: 90000 }); await p.evaluate(() => { __sun.stage.r.setAnimationLoop(null); document.getElementById('loading')?.remove(); });
  for (let m; (m = L.shift()); ) {
    await p.evaluate(async (m) => { const g = __sun, { MAPS } = await import('/src/sunny/maps.ts'), { ground } = await import('/src/sunny/match.ts'); await g.stage.build(MAPS[m]); g.stage.studio(false); g.menuEgg.g.visible = g.dish.visible = false; g.ui.root.style.display = 'none'; window.G = null; try { const kit = await (await fetch('/sunny/kit.json')).json(), nav = await (await fetch(`/sunny/nav_${m}.json`)).json(); window.G = ground(m, kit, { [m]: nav }); } catch (e) { console.log('THREE ' + e.message); } }, m);
    const view = (from, to, fov) => p.evaluate(([f, t, fov]) => { const g = __sun, c = g.stage.cam; c.fov = fov; c.near = 0.05; c.position.set(...f); c.lookAt(...t); c.updateProjectionMatrix(); for (let i = 0; i < 3; i++) g.stage.render(); }, [from, to, fov]), shot = (n) => p.screenshot({ path: `${out}/${m}_${n}.jpg`, type: 'jpeg', quality: 88 });
    if (what !== 'eye') { const { w, d } = await p.evaluate(async (m) => (await import('/src/sunny/maps.ts')).MAPS[m], m), k = Math.hypot(w, d) / 62; await view([-31 * k, 25 * k, 35 * k], [0, 0, 1.5], 46); await shot('over'); }
    if (what !== 'over') for (let i = 0; i < 3; i++) { // the longest view there is from a few places on each level, always the same ones
      const v = await p.evaluate((i) => { const S = G.nav.spots.filter((s) => s.main && s.edge < 1 && (i === 0 ? s.y < 0.5 : i === 1 ? s.y > 1.5 && s.y < 2.5 : s.y > 3.5)); let b = null, k = -1; for (let n = 0; n < 40; n++) { const s = S[(n * 97 + 13) % S.length]; if (!s) return null; for (let a = 0; a < 6.28; a += 0.4) { const L = [-0.3, 0, 0.3].map((e) => Math.min(26, G.solid.ray(s.x, s.y + 0.95, s.z, Math.sin(a + e), -0.02, Math.cos(a + e), 26)?.d ?? (Math.hypot(s.x, s.z) > 14 ? 9 : 26))), q = Math.min(L[0], 14) + L[1] + Math.min(L[2], 14) - (Math.min(...L) < 3 ? 20 : 0) - Math.max(0, s.x * Math.sin(a) + s.z * Math.cos(a)) * 0.9; if (q > k) { k = q; b = [s.x, s.y + 0.95, s.z, a]; } } } return b; }, i);
      if (v) { await view(v.slice(0, 3), [v[0] + Math.sin(v[3]) * 5, v[1] - 0.1, v[2] + Math.cos(v[3]) * 5], 74); await shot(`eye${i}`); }
    }
  }
}));
await b.close();
