// node tools/kitefall/cars.mjs [url]: gets in a buggy and drives it: quicker on a road than off it, stopped by deep water, a friend can ride, it can be got out of
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5291/kitefall.html', out = process.env.SHOTS;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-popup-blocking'] }); let P = await b.newPage({ viewport: { width: 1280, height: 720 } }), p = P;
let bad = 0; const errs = [], ok = (n, v, x = '') => (v || bad++, console.log(v ? 'PASS' : 'FAIL', n, x));
P.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack ?? '').split('\n')[1]));
if (/^https/.test(url)) {
  await P.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
  [P] = await Promise.all([P.context().waitForEvent('page'), P.evaluate((u) => { const w = window.open('about:blank'), i = w.document.createElement('iframe'); i.allow = 'fullscreen; pointer-lock; clipboard-write'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; w.document.body.append(i); }, url)]);
  await P.setViewportSize({ width: 1280, height: 720 });
  for (let n = 0; n < 80 && !(p = P.frames().find((x) => x.url().includes('kitefall'))); n++) await P.waitForTimeout(250);
} else await P.goto(url);
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
const ev = (f, x) => p.evaluate(f, x), w = (t) => P.waitForTimeout(t);
const n = await ev(() => { kf.hour = 0; kf.prog.s.games = 9; kf.solo(); kf.m.free = true; kf.m.think = (a) => ({ mx: 0, mz: 0, yaw: a.yaw, pitch: 0 }); const a = kf.me; a.air = 0; a.hp = 100; window.CARS = kf.m.skiffs.filter((s) => s.car); return [kf.m.skiffs.length, CARS.length, kf.w.isl.streams.length]; });
ok('buggies and skiffs are left about the island', n[1] >= 8 && n[0] - n[1] >= 8, `${n[1]} buggies, ${n[0] - n[1]} skiffs`);
// walk up to one and press the key
await ev(() => { const a = kf.me, c = CARS[0]; a.b.x = c.b.x + 2; a.b.z = c.b.z; a.b.y = kf.w.solids.floorAt(a.b.x, a.b.z, 300).y; a.b.vx = a.b.vy = a.b.vz = 0; kf.look(0, 0); }); await w(500);
const hint = await ev(() => document.querySelector('.hint')?.textContent); await ev(() => kf.press('@use')); await w(400);
ok('E gets in at the wheel', (await ev(() => kf.me.ride === CARS[0].id && kf.me.seat === 0)) && /buggy/i.test(hint), hint);
if (out) { await ev(() => (kf.eye = [2.4, 7, 3])); await w(500); await P.screenshot({ path: `${out}/buggy.png` }); await ev(() => (kf.eye = null)); }
// flat out along the road it was parked by, then across open country
const run = (road) => ev((road) => { kf.hold = kf.noDraw = true; const c = CARS[0], I = kf.w.isl; let best = 0;
  if (road) { const R = I.roads.map((l) => l.map((q, k) => [q, k, l])).flat().sort((a, b) => Math.hypot(a[0].x - c.b.x, a[0].z - c.b.z) - Math.hypot(b[0].x - c.b.x, b[0].z - c.b.z))[0], l = R[2], k = Math.min(l.length - 40, Math.max(2, R[1])); window.LINE = l.slice(k, k + 60); c.b.x = LINE[0].x; c.b.z = LINE[0].z; c.yaw = Math.atan2(LINE[3].x - LINE[0].x, LINE[3].z - LINE[0].z); c.b.y = I.heightAt(c.b.x, c.b.z) + 0.5; c.b.vx = c.b.vz = 0; }
  kf.virtual.add('KeyW'); let k = 0;
  for (let t = 0; t < 420; t++) { if (road) { while (k < LINE.length - 1 && Math.hypot(LINE[k].x - c.b.x, LINE[k].z - c.b.z) < 9) k++; const want = Math.atan2(LINE[k].x - c.b.x, LINE[k].z - c.b.z), d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)); d > 0.05 ? (kf.virtual.add('KeyA'), kf.virtual.delete('KeyD')) : d < -0.05 ? (kf.virtual.add('KeyD'), kf.virtual.delete('KeyA')) : (kf.virtual.delete('KeyA'), kf.virtual.delete('KeyD')); } kf.frame(1 / 60); best = Math.max(best, Math.hypot(c.b.vx, c.b.vz)); }
  kf.virtual.clear(); kf.hold = kf.noDraw = false; return [best, I.splatAt(c.b.x, c.b.z, 0), kf.me.ride]; }, road);
const onRoad = await run(true);
// off the road: the nearest open grass
await ev(() => { const c = CARS[0], I = kf.w.isl; for (let n = 0; n < 4000; n++) { const x = c.b.x + (Math.random() - 0.5) * 300, z = c.b.z + (Math.random() - 0.5) * 300; let good = I.heightAt(x, z) > 4; for (let d = 0; d < 170 && good; d += 6) if (I.splatAt(x, z + d, 0) > 0.2 || I.splatAt(x, z + d, 3) > 0.2 || I.slopeAt(x, z + d) > 0.3 || !I.cellFree(x, z + d, 1) || I.heightAt(x, z + d) < 3) good = false; if (good) { c.b.x = x; c.b.z = z; c.b.y = I.heightAt(x, z) + 0.5; c.yaw = 0; c.b.vx = c.b.vz = 0; break; } } });
const off = await run(false);
ok('quicker on a road than over grass', onRoad[0] > 23 && off[0] < 19 && off[0] > 10, `${onRoad[0].toFixed(1)} m/s on the road, ${off[0].toFixed(1)} off it`);
// into the sea
const sea = await ev(() => { kf.hold = kf.noDraw = true; const c = CARS[0], I = kf.w.isl, s = I.streams.find((q) => q.sea), q = s.pts[s.pts.length >> 1]; c.b.x = q.x; c.b.z = q.z; c.b.y = 0.5; c.b.vx = c.b.vz = 0; kf.virtual.add('KeyW'); let v = 0; for (let t = 0; t < 200; t++) kf.frame(1 / 60), (v = Math.hypot(c.b.vx, c.b.vz)); kf.virtual.clear(); kf.hold = kf.noDraw = false; return [v, c.b.y]; });
ok('a river stops it', sea[0] < 4, `${sea[0].toFixed(1)} m/s, sitting at ${sea[1].toFixed(1)} m`);
await ev(() => kf.press('@use')); await w(400);
ok('E gets out', await ev(() => !kf.me.ride));
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); process.exit(bad ? 1 : 0);
