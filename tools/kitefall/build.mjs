// node tools/kitefall/build.mjs [url] [--list]: the drills a builder knows by heart, done with the keys and the mouse as a player would:
// boxing up, a ramp rush with the button held, a covered push (wall, floor, ramp), a tower straight up, and a wall below from an edge
import { chromium } from 'playwright-core';
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:5291/kitefall.html', list = process.argv.includes('--list');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-popup-blocking'] }); let P = await b.newPage({ viewport: { width: 1280, height: 720 } }), p = P;
let bad = 0; const errs = [], ok = (n, v, x = '') => (v || bad++, console.log(v ? 'PASS' : 'FAIL', n, x));
// (on the live site the first page is the site's own front page: what it says is noted, and only the game's page is held to account)
const home = [], hear = (pg, to) => pg.on('pageerror', (e) => to.push(e.message + ' | ' + String(e.stack ?? '').split('\n').slice(0, 5).join(' | ')));
hear(P, /^https/.test(url) ? home : errs);
if (/^https/.test(url)) {
  await P.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
  [P] = await Promise.all([P.context().waitForEvent('page'), P.evaluate((u) => { const w = window.open('about:blank'), i = w.document.createElement('iframe'); i.allow = 'fullscreen; pointer-lock; clipboard-write'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; w.document.body.append(i); }, url)]);
  await P.setViewportSize({ width: 1280, height: 720 });
  hear(P, errs);
  for (let n = 0; n < 80 && !(p = P.frames().find((x) => x.url().includes('kitefall'))); n++) await P.waitForTimeout(250);
} else await P.goto(url);
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 240000 });
const ev = (f, x) => p.evaluate(f, x);
await ev(() => {
  kf.hour = 0; kf.prog.s.games = 9; kf.solo(); kf.m.free = true; kf.m.think = (a) => ({ mx: 0, mz: 0, yaw: a.yaw, pitch: 0 }); kf.hold = kf.noDraw = true;
  const a = kf.me, I = kf.w.isl, G = 4, H = 3.2, HALF = I.h.length ** 0.5 >> 1; a.air = 0;
  // a parade ground: somewhere with no buildings, rolled dead level a hand above a storey's own height, so every drill starts from the same footing
  let x = 0, z = 0, found = false; for (let n = 0; n < 60000 && !found; n++) { x = (Math.floor((Math.random() - 0.5) * 300) + 0.5) * G; z = (Math.floor((Math.random() - 0.5) * 300) + 0.5) * G; found = I.heightAt(x, z) > 6; for (let u = -36; u <= 36 && found; u += 4) for (let v = -28; v <= 68 && found; v += 4) found = I.cellFree(x + u, z + v, 1) && I.heightAt(x + u, z + v) > 4; }
  if (!found) throw new Error('nowhere to drill');
  { const N = Math.round(I.h.length ** 0.5), y = Math.round(I.heightAt(x, z) / H) * H + 0.3; for (let v = -34; v <= 74; v++) for (let u = -42; u <= 42; u++) I.h[Math.round(z + v + HALF) * N + Math.round(x + u + HALF)] = y; }
  for (const q of kf.w.props) if (!q.dead && Math.abs(q.x - x) < 40 && Math.abs(q.z - z) < 56) kf.m.apply({ t: 'hitW', id: q.id, d: 1e7, by: 1 });
  window.F = { x, z, G, H, HALF };
  window.mine = () => [...kf.w.built.byId.values()].filter((q) => !q.static && !q.dead);
  window.clear = () => { for (const q of mine()) kf.w.built.destroy(q, false); run(2); };
  window.stand = (dx, dz, yaw, pitch = 0) => { kf.virtual.clear(); a.hp = 100; a.alive = true; a.mats = { wood: 999, stone: 999, metal: 999 }; const X = F.x + dx, Z = F.z + dz; Object.assign(a.b, { x: X, y: kf.w.solids.floorAt(X, Z, 300).y, z: Z, vx: 0, vy: 0, vz: 0 }); a.b.ground = true; a.fallTop = a.b.y; kf.look(yaw, pitch); for (let n = 0; n < 6; n++) kf.frame(1 / 60); };
  window.run = (n, f) => { for (let t = 0; t < n; t++) { f?.(t); kf.frame(1 / 60); } };
  window.key = (k) => { kf.press(k); run(3); };
  // walk forward until something is so (or it never is), and stop there
  window.walk = (n, done) => { kf.virtual.add('KeyW'); for (let t = 0; t < n && !done(); t++) kf.frame(1 / 60); kf.virtual.delete('KeyW'); a.b.vx = a.b.vz = 0; run(3); };
  window.click = () => { kf.virtual.add('Fire'); kf.hits.add('Click'); run(4); kf.virtual.delete('Fire'); run(8); };
  // where a piece is, counted in cells from the sailor's own at the start of a drill, and in storeys from the ground there
  window.rel = (c0) => mine().map((q) => `${q.kind[0]}${q.kind === 'wall' ? q.rot & 1 : q.kind === 'ramp' ? q.rot : ''} ${q.i - c0[0]},${q.j - c0[1]},${q.k - c0[2]}`).sort();
  window.cell = () => [Math.floor((a.b.x + HALF) / G), Math.floor((a.b.y + 0.6) / H), Math.floor((a.b.z + HALF) / G)];
});
const show = (n, l) => list && console.log('   ', n, JSON.stringify(l));
// ---- boxing up: four walls round you, a floor under and a roof over, turning on the spot
let r = await ev(() => { clear(); stand(0, 0, 0); const c = cell(); key('KeyZ'); for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { kf.look(yaw, 0); run(4); click(); } key('KeyX'); kf.look(0, -1.3); run(4); click(); key('KeyV'); kf.look(0, 1.2); run(4); click(); return rel(c); });
show('box', r);
ok('boxing up: four walls, a floor and a roof, all round your own cell', ['w0 0,0,0', 'w0 0,0,1', 'w1 0,0,0', 'w1 1,0,0'].every((q) => r.includes(q)) && r.some((q) => /^f 0,0,0$/.test(q)) && r.some((q) => /^c 0,[01],0$/.test(q)) && r.length === 6, r.join(' | '));
// ---- a ramp rush: stairs selected, the button held, running forward: one flight after another, climbing, and nothing wasted on the way
r = await ev(() => { clear(); stand(0, 0, 0); const c = cell(), a = kf.me; key('KeyC'); kf.look(0, 0.12); kf.virtual.add('Fire'); kf.virtual.add('KeyW'); kf.virtual.add('ShiftLeft'); run(260); kf.virtual.clear(); run(10); return [rel(c), a.b.y - F.H * c[1], cell().map((v, n) => v - c[n])]; });
show('rush', r);
{ const ramps = r[0].filter((q) => q[0] === 'r'), chain = []; for (let n = 0; n < 40; n++) if (ramps.includes(`r0 0,${n},${n + 1}`)) chain.push(n); else break;
  ok('ramp rush: holding the button and running builds a staircase that keeps climbing', chain.length >= 4 && r[1] > 3 * 3.2 - 0.5, `${chain.length} flights in a row, ${r[1].toFixed(1)} m up`);
  ok('ramp rush: no piece wasted off the staircase', r[0].length === chain.length, `${r[0].length} pieces for ${chain.length} flights: ${r[0].join(' | ')}`); }
// ---- a covered push: stairs ahead, onto them, a wall under their far end to take the shots, and up; three times
r = await ev(() => { clear(); stand(0, 0, 0); const c = cell(), a = kf.me; for (let s = 0; s < 3; s++) { const y0 = a.b.y; kf.look(0, 0.1); key('KeyC'); click(); kf.virtual.add('KeyW'); run(200, () => a.b.y > y0 + 0.5 && kf.virtual.delete('KeyW')); kf.virtual.clear(); key('KeyZ'); click(); kf.virtual.add('KeyW'); run(260, () => a.b.y > y0 + 2.75 && kf.virtual.delete('KeyW')); kf.virtual.clear(); run(2); } return [rel(c), a.b.y - F.H * c[1]]; });
show('push', r);
{ const k = (p) => r[0].filter((q) => q[0] === p).length; ok('a covered push: three flights, each with a wall under its far end', [0, 1, 2].every((n) => r[0].includes(`r0 0,${n},${n + 1}`) && r[0].includes(`w0 0,${n},${n + 2}`)) && r[1] > 3 * 3.2 - 1.6 && r[0].length === 6, `${k('r')} ramps, ${k('w')} walls, ${r[1].toFixed(1)} m up: ${r[0].join(' | ')}`); }
// ---- a tower one cell square: four walls, stairs inside them (looking at your feet), up, a floor at the top; and the same again from there
r = await ev(() => { clear(); stand(0, 0, 0); const c = cell(), a = kf.me;
  const lap = () => { const y0 = a.b.y; key('KeyZ'); for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { kf.look(yaw, 0); run(3); click(); } key('KeyC'); kf.look(0, -1.0); run(3); click(); kf.look(0, 0); walk(200, () => a.b.y > y0 + 2.55); key('KeyX'); kf.look(0, -1.2); run(3); click(); run(6); kf.look(Math.PI, 0); walk(40, () => { const u = (((a.b.z + F.HALF) % 4) + 4) % 4; return u < 2.2; }); run(6); };
  lap(); const y1 = a.b.y - F.H * c[1], at1 = cell().map((v, n) => v - c[n]); lap(); const k = (p) => rel(c).filter((q) => q[0] === p).length; return [rel(c), y1, a.b.y - F.H * c[1], k('r'), k('f'), k('w'), at1, cell().map((v, n) => v - c[n])]; });
show('tower', r);
ok('a tower: four walls, stairs inside, a floor on top, and the same again from there', r[2] > 6.3 && r[3] === 2 && r[4] === 2 && r[5] === 8 && r[7][0] === 0 && r[7][2] === 0, `${r[1].toFixed(1)} m after one lap, ${r[2].toFixed(1)} m after two, still in cell ${r[7][0]},${r[7][2]}: ${r[3]} ramps, ${r[4]} floors, ${r[5]} walls`);
// ---- from the edge of a floor one storey up, looking down: the wall goes on below your feet
r = await ev(() => { clear(); stand(0, 0, 0); const c = cell(), a = kf.me; key('KeyC'); kf.look(0, 0); click(); kf.virtual.add('KeyW'); run(60); kf.virtual.clear(); key('KeyX'); kf.look(0, 0); run(3); click(); kf.virtual.add('KeyW'); run(22); kf.virtual.clear(); run(8); const at = cell().map((v, n) => v - c[n]); key('KeyZ'); kf.look(0, -1.0); run(4); click(); return [rel(c), at, a.b.y - F.H * c[1]]; });
show('below', r);
ok('from the edge of a floor, looking down, the wall goes in under it', r[0].some((q) => /^w0 0,0,\d$/.test(q)), `standing at ${r[1].join(',')}, ${r[2].toFixed(1)} m up: ${r[0].join(' | ')}`);
if (home.length) console.log("  (the site's front page, not the game, said: " + home.slice(0, 2).join(' ; ').slice(0, 160) + ')');
ok('no errors', !errs.length, errs.slice(0, 3).join(' ; '));
await b.close();
process.exit(bad ? 1 : 0);
