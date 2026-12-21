// node tools/kitefall/edits.mjs [url]: every edit, made with the real keys and mouse buttons, and used: stairs climbed, doors opened, boards stepped on
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5291/kitefall.html', out = process.env.SHOTS;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-popup-blocking'] }); let P = await b.newPage({ viewport: { width: 1100, height: 640 } }), p = P;
let bad = 0; const errs = [], ok = (n, v, x = '') => (v || bad++, console.log(v ? 'PASS' : 'FAIL', n, x));
P.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack ?? '').split('\n')[1]));
if (/^https/.test(url)) {
  // (the live site only runs its games inside an about:blank tab)
  await P.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
  [P] = await Promise.all([P.context().waitForEvent('page'), P.evaluate((u) => { const w = window.open('about:blank'), i = w.document.createElement('iframe'); i.allow = 'fullscreen; pointer-lock; clipboard-write'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; w.document.body.append(i); }, url)]);
  await P.setViewportSize({ width: 1280, height: 720 });
  for (let n = 0; n < 80 && !(p = P.frames().find((x) => x.url().includes('kitefall'))); n++) await P.waitForTimeout(250);
} else await P.goto(url);
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
const ev = (f, x) => p.evaluate(f, x), w = (t) => P.waitForTimeout(t), shot = async (n) => out && P.screenshot({ path: `${out}/e-${n}.png` });
await ev(() => {
  kf.hour = 0; kf.prog.s.games = 9; kf.solo(); kf.m.think = (a) => ({ mx: 0, mz: 0, yaw: a.yaw, pitch: 0 });
  const a = kf.me, HALF = Math.sqrt(kf.w.solids.cells.length) * 2; a.mats = { wood: 999, stone: 999, metal: 999 };
  // a flat, empty spot
  const I = kf.w.isl; let c = null;
  for (let n = 0; n < 400000 && !c; n++) { const i = Math.floor(60 + Math.random() * (HALF / 2 - 120)), k = Math.floor(60 + Math.random() * (HALF / 2 - 120)); let lo = 1e9, hi = -1e9, f = true; for (let x = -2.5; x < 3 && f; x++) for (let z = -2.5; z < 3; z++) { const X = (i + x) * 4 - HALF + 2, Z = (k + z) * 4 - HALF + 2, h = I.heightAt(X, Z); lo = Math.min(lo, h); hi = Math.max(hi, h); if (!I.cellFree(X, Z, 0) || I.waterAt(X, Z) > -90) f = false; } const y = Math.ceil((hi - 0.02) / 3.2) * 3.2; if (f && lo > 4 && hi - lo < 1.3 && y - lo < 0.8) c = [i, k, hi]; }
  // (the woods are thick: fell whatever stands on the patch)
  for (const q of kf.w.props) if (!q.dead && Math.hypot(q.x - (c[0] * 4 - HALF + 2), q.z - (c[1] * 4 - HALF + 2)) < 20) kf.m.apply({ t: 'hitW', id: q.id, d: 1e7, by: 1 });
  window.C = c; window.X = (i) => i * 4 - HALF; window.J = Math.ceil((c[2] - 0.02) / 3.2);
  window.clear = () => { for (const q of [...kf.w.built.byId.values()]) if (!q.static) kf.w.built.destroy(q, true); kf.pre.wall.v = kf.pre.floor.v = kf.pre.ramp.v = kf.pre.cone.v = 'solid'; };
  window.stand = (x, y, z, yaw, pitch = 0) => { a.air = 0; Object.assign(a.b, { x, y, z, vx: 0, vy: 0, vz: 0 }); a.fallTop = y; a.b.ground = true; kf.look(yaw, pitch); };
  window.put = (k, i, j, l, r, v) => { kf.m.act({ t: 'place', k, i: C[0] + i, j: J + j, l: C[1] + l, r, m: 'wood', by: 1, ...(v ? { v } : {}) }); };
  window.deck = () => { clear(); for (let i = -2; i < 3; i++) for (let l = -2; l < 3; l++) put('floor', i, 0, l, 0); };
  window.Y = J * 3.2;
});
// stairs: each shape drawn, then walked
for (const [name, v, from, yaw, turns] of [['half-width stairs', 'p02', [1, -1.4], 0, []], ['quarter-turn stairs', 'p023', [1, -1.4], 0, [[2.1, Math.PI / 2]]], ['double-back stairs', 'p0231', [1, -1.4], 0, [[2.1, Math.PI / 2], [2.1, Math.PI]]]]) {
  await ev(([v, f, yaw]) => { deck(); put('ramp', 0, 0, 0, 0); const q = kf.w.built.get('ramp', C[0], J, C[1], 0); kf.m.act({ t: 'edit', id: q.id, v }); stand(X(C[0]) + f[0], Y + 0.05, X(C[1]) + f[1], yaw); }, [v, from, yaw]);
  await w(250);
  await ev(() => { kf.hold = true; kf.virtual.add('KeyW'); });
  const top = await ev((v) => { const a = kf.me, X0 = X(C[0]), Z0 = X(C[1]), way = v === 'p02' ? [[1, 5]] : v === 'p023' ? [[1, 3], [5, 3]] : [[1, 3], [3, 3], [3, -1]]; let hi = 0, n = 0; for (const [x, z] of way) for (let t = 0; t < 160; t++) { const dx = X0 + x - a.b.x, dz = Z0 + z - a.b.z; if (Math.hypot(dx, dz) < 0.25) break; kf.look(Math.atan2(dx, dz), 0); kf.frame(1 / 60); hi = Math.max(hi, a.b.y - Y); n++; } return [hi, n]; }, v);
  await ev(() => { kf.virtual.delete('KeyW'); kf.hold = false; kf.eye = [2.2, 9, 5]; }); await w(250); await shot(v); await ev(() => (kf.eye = null));
  ok(`${name} climbed without a jump`, top[0] > 3.1, `rose ${top[0].toFixed(2)} m in ${top[1]} steps`);
}
// editing by hand
const look = (x, y, z) => ev(([x, y, z]) => { const c = kf.camP, t = [X(C[0]) + x, Y + y, X(C[1]) + z]; for (let n = 0; n < 1; n++) { const dx = t[0] - kf.camP.x, dy = t[1] - kf.camP.y, dz = t[2] - kf.camP.z; kf.look(Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))); } }, [x, y, z]);
const aim = async (x, y, z) => { for (let n = 0; n < 4; n++) await look(x, y, z), await w(70); };
const press = (k) => ev((k) => kf.press(k), k), hold = (on) => ev((on) => (on ? kf.virtual.add('Fire') : kf.virtual.delete('Fire')), on);
const at = (k, i = 0, j = 0, l = 0, r = 0) => ev(([k, i, j, l, r]) => { const q = kf.w.built.get(k, C[0] + i, J + j, C[1] + l, r); return q && { v: q.v, rot: q.rot, open: !!q.open }; }, [k, i, j, l, r]);
await ev(() => { deck(); put('wall', 0, 0, 1, 0); stand(X(C[0]) + 2, Y + 0.05, X(C[1]) + 1.2, 0); }); await w(300);
await aim(2, 0.5, 4); await press('@edit'); await w(80); await hold(true); await w(80); await aim(2, 1.6, 4); await hold(false); await w(80); await shot('tiles'); await press('@edit'); await w(250);
await ev(() => stand(X(C[0]) + 2, Y + 0.05, X(C[1]) + 2.2, 0)); await w(150); let q = await at('wall', 0, 0, 1); ok('a door cut by dragging over two tiles', q?.v === 'm18', q?.v);
await shot('door'); await press('@use'); await w(400); q = await at('wall', 0, 0, 1); ok('E opens it', q.open); await shot('dooropen');
await ev(() => { kf.hold = true; kf.virtual.add('KeyW'); kf.look(0, 0); for (let n = 0; n < 60; n++) kf.frame(1 / 60); kf.virtual.delete('KeyW'); kf.hold = false; }); ok('and it can be walked through', await ev(() => kf.me.b.z > X(C[1]) + 4.6));
await press('@use'); await w(300); await ev(() => kf.look(Math.PI, 0)); await w(100); await press('@use'); await w(350); q = await at('wall', 0, 0, 1);
await ev(() => { const r = kf.w.built.get('wall', C[0], J, C[1] + 1, 0); if (r.open) kf.m.act({ t: 'door', id: r.id, on: false, by: 1 }); kf.hold = true; kf.look(Math.PI, 0); kf.virtual.add('KeyW'); kf.virtual.add('ShiftLeft'); for (let n = 0; n < 90; n++) kf.frame(1 / 60); kf.virtual.clear(); kf.hold = false; });
ok('sprinting into a shut door bursts it open', (await at('wall', 0, 0, 1)).open && (await ev(() => kf.me.b.z < X(C[1]) + 3.4)));
await ev(() => { deck(); put('wall', 0, 0, 1, 0); stand(X(C[0]) + 2, Y + 0.05, X(C[1]) + 1.2, 0); }); await w(200);
for (const [m, name] of [[200, 'corner cut on the slant'], [473, 'wall cut to a triangle'], [16, 'window'], [73, 'arch side'], [504, 'low wall']]) { const r = await ev((m) => { const q = kf.w.built.get('wall', C[0], J, C[1] + 1, 0); kf.m.act({ t: 'edit', id: q.id, v: 'm' + m }); return [q.v, q.solids.length]; }, m); await w(160); if (m > 73 && m < 500) await shot('m' + m); ok(name, r[0] === 'm' + m && r[1] > 0, r.join(' ')); }
await ev(() => { deck(); put('wall', 0, 0, 0, 0); put('cone', 0, 1, 0, 0); stand(X(C[0]) + 2, Y + 0.05, X(C[1]) - 2.5, 0); }); await w(200);
for (const [m, name] of [[3, 'roof pulled up along one side'], [1, 'roof with one corner up'], [9, 'roof with opposite corners up']]) { const r = await ev((m) => { const q = kf.w.built.get('cone', C[0], J + 1, C[1], 0); kf.m.act({ t: 'edit', id: q.id, v: 'c' + m }); const S = kf.w.solids, x = X(C[0]), z = X(C[1]); return [q.v, ...[[0.1, 0.1], [3.9, 0.1], [0.1, 3.9], [3.9, 3.9], [2, 2]].map(([a, b]) => +(S.floorAt(x + a, z + b, Y + 6, 0.1).y - Y - 3.2).toFixed(1))]; }, m); await ev(() => (kf.eye = [2.6, 10, 8])); await w(200); await shot('c' + m); await ev(() => (kf.eye = null)); ok(name, r[0] === 'c' + m && r[5] > 1.6 && (m & 1 ? r[1] > 1.5 : true) && (m === 9 ? r[4] > 1.5 && r[2] < 0.3 : true), r.join(' ')); }
// stairs drawn by dragging
await ev(() => { deck(); put('ramp', 0, 0, 0, 0); stand(X(C[0]) + 2, Y + 0.05, X(C[1]) - 2.6, 0); }); await w(250);
await aim(1, 0.8, 1); await press('@edit'); await w(80); await hold(true); await w(90); await aim(1, 2.4, 3); await aim(3, 2.4, 3); await aim(3, 0.8, 1); await shot('drag'); await hold(false); await w(60); await press('@edit'); await w(250);
q = await at('ramp'); ok('stairs drawn by dragging round four tiles', /^p(0231|023|02)/.test(q?.v ?? ''), q?.v);
// the blueprint, before it goes up
await ev(() => { deck(); kf.prefs && 0; stand(X(C[0]) + 2, Y + 0.05, X(C[1]) + 1.4, 0); kf.look(0, 0); }); await w(200); await press('@wall'); await w(150); await press('@edit'); await w(100); await aim(2, 1.6, 4); await hold(true); await w(90); await hold(false); await w(60); await press('@edit'); await w(120); await ev(() => kf.look(0, 0)); await w(150); await shot('blue'); await hold(true); await w(200); await hold(false); await w(300);
q = await ev(() => [...kf.w.built.byId.values()].filter((q) => !q.static && q.kind === 'wall').map((q) => q.v)); ok('a wall edited before it was built goes up with its window', q.includes('m16'), q.join());
// boards
await ev(() => { deck(); kf.me.build = false; const a = kf.me; stand(X(C[0]) + 2, Y + 0.05, X(C[1]) + 2, 0); kf.m.act({ t: 'trap', k: 'spring', x: a.b.x, y: Y, z: a.b.z, by: 1, id: 0 }); }); await w(550); const up = await ev(() => kf.me.b.y - Y); await w(2600); ok('spring board throws you, and you land unhurt', up > 3 && (await ev(() => kf.me.hp)) === 100, up.toFixed(1));
await ev(() => { const v = kf.m.byId.get(100); v.air = 0; v.hp = 100; v.sh = 0; window.vic = v; kf.m.act({ t: 'trap', k: 'thorn', x: X(C[0]) + 6, y: Y, z: X(C[1]) + 2, by: 1, id: 0 }); Object.assign(v.b, { x: X(C[0]) + 6, y: Y, z: X(C[1]) + 2, vx: 0, vy: 0, vz: 0 }); }); await w(900); await ev(() => (kf.look(Math.PI / 2, -0.3))); await w(150); await shot('boards'); ok('snap board bites', await ev(() => vic.hp === 40), await ev(() => vic.hp));
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); process.exit(bad ? 1 : 0);
