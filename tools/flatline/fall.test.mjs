// fifty people shot dead all over the place: nobody may take off, and nobody may sink. node tools/flatline/fall.test.mjs [--url URL]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio'] }), p = await b.newPage(); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log(e.message); });
await p.goto('http://localhost:5207/flatline.html?tier=0'); await p.waitForFunction(() => window.__fl, null, { timeout: 60000 });
const r = await p.evaluate(() => { const P = __fl.play, s = P.sim, out = []; P.halt = true; P.begin(0); s.spawnT = 1e9; const spots = s.ways.at.filter((_, i) => i % 61 === 0).slice(0, 50);
  for (const [n, q] of spots.entries()) { const f = s.add(['suit', 'gunner', 'blade'][n % 3], { x: q.x, y: q.y, z: q.z }); f.way = 'on'; P.folk(1 / 60); const b2 = P.body(f.id), a = n * 2.4, d = { x: Math.sin(a), y: 0.1, z: Math.cos(a) }; s.strike(f, [40, 90, 150][n % 3] + 60, { x: f.x, y: f.y + 1.2, z: f.z }, d, n % 4 === 0, 'shotgun', 2); s.foes = []; for (const e of s.ev) if (e.e === 'kill') b2.fall(e.dir, e.hard, e.vel, e.head); s.ev.length = 0;
    let top = 0, slow = n % 2 ? 1 / 60 : 0.3 / 60; for (let k = 0; k < (n % 2 ? 200 : 600); k++) { b2.lie(slow); if (b2.limp) top = Math.max(top, b2.limp[2].a.y - q.y); } const L = b2.limp; out.push({ at: [q.x, q.y, q.z], top, end: L ? L[2].a.y - s.s.floorUnder(L[2].a.x, L[2].a.y + 0.3, L[2].a.z) : 0, far: L ? Math.hypot(L[2].a.x - q.x, L[2].a.z - q.z) : 0, nan: L ? L.some((j) => !Number.isFinite(j.a.x + j.a.y + j.a.z)) : false }); b2.hide(); } return out; });
for (const q of r) if (q.top > 2.3 || q.nan || (q.end > 1.2 && q.end < 50)) // (further than that: off the building, as they should) { bad++; console.log('FAIL', JSON.stringify(q)); }
console.log(`${r.length} fell; highest ${Math.max(...r.map((q) => q.top)).toFixed(2)} m, furthest ${Math.max(...r.map((q) => q.far)).toFixed(1)} m; ${bad} bad`); await b.close(); process.exit(bad ? 1 : 0);
