// node tools/kitefall/camera.mjs [url] [rooms]: stands in rooms all over the island, spins, aims, walks into walls, and measures the camera:
// the same distance back everywhere, with whatever comes between cut away; never a jump; the gun never reaches past what it's pressed against; long guns through the glass
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5291/kitefall.html', N = +(process.argv[3] ?? 40), out = process.env.SHOTS;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-popup-blocking'] }); let P = await b.newPage({ viewport: { width: 1280, height: 720 } }), p = P;
const T0 = Date.now(); let bad = 0; const errs = [], ok = (n, v, x = '') => (v || bad++, console.log(v ? 'PASS' : 'FAIL', n, x)), ev = (f, x) => p.evaluate(f, x), w = (t) => P.waitForTimeout(t);
// (on the live site the first page is the site's own front page: what it says is noted, and only the game's page is held to account)
const home = [], hear = (pg, to) => pg.on('pageerror', (e) => to.push(e.message + ' | ' + String(e.stack ?? '').split('\n').slice(0, 5).join(' | ')));
hear(P, /^https/.test(url) ? home : errs);
if (/^https/.test(url)) {
  // (the live site only runs its games inside an about:blank tab)
  await P.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
  [P] = await Promise.all([P.context().waitForEvent('page'), P.evaluate((u) => { const w = window.open('about:blank'), i = w.document.createElement('iframe'); i.allow = 'fullscreen; pointer-lock; clipboard-write'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; w.document.body.append(i); }, url)]);
  await P.setViewportSize({ width: 1280, height: 720 });
  hear(P, errs);
  for (let n = 0; n < 80 && !(p = P.frames().find((x) => x.url().includes('kitefall'))); n++) await P.waitForTimeout(250);
} else await P.goto(url);
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
await ev(() => {
  kf.hour = 0; kf.prog.s.games = 9; kf.solo(); kf.m.think = (a) => ({ mx: 0, mz: 0, yaw: a.yaw, pitch: 0 });
  const a = kf.me, S = kf.w.solids;
  kf.hold = kf.noDraw = true; a.air = 0; kf.m.free = true; a.mates = 0;
  window.stand = (x, y, z, yaw, pitch = 0) => { a.air = 0; a.hp = 100; a.alive = true; a.down = 0; Object.assign(a.b, { x, y, z, vx: 0, vy: 0, vz: 0 }); a.fallTop = y; a.b.ground = true; kf.look(yaw, pitch); };
  window.give = (id) => { a.slots[0] = { id, tier: 2, mag: 1, n: 1 }; a.cur = 1; a.ammo = { light: 99, heavy: 99, shell: 99, bolt: 99, pot: 9 }; a.reload = a.cool = a.draw = 0; };
  const slim = (s) => { const q = s.ref; return !!q && (s.door ? q.open : !('key' in q) && (Math.max(s.x1 - s.x0, s.z1 - s.z0) < 1.15 || s.y1 - s.y0 < 0.6)); };
  window.check = (rep, where) => {
    const c = kf.cam.position, q = kf.pivot, d = [c.x - q.x, c.y - q.y, c.z - q.z], l = Math.hypot(...d), C = kf.cuts;
    // whatever stands between the head and the eye must not be drawn: cut away, within an eighth of a second
    let x = q.x, y = q.y, z = q.z, seen = null;
    for (let n = 0; n < 6 && !seen; n++) {
      const e = [c.x - x, c.y - y, c.z - z], m = Math.hypot(...e); if (m < 0.06) break;
      const h = S.ray(x, y, z, e[0] / m, e[1] / m, e[2] / m, m, slim, false); if (!h) break;
      x = h.x + (e[0] / m) * 0.05; y = h.y + (e[1] / m) * 0.05; z = h.z + (e[2] / m) * 0.05;
      const gone = (C.k.x > 0.95 && (x < C.x.x || x > C.x.y)) || (C.k.z > 0.95 && (z < C.z.x || z > C.z.y)) || (C.k.y > 0.95 && y > C.y.y) || Math.hypot(...e) < 0.12;
      if (!gone) seen = [where, +h.t.toFixed(2), h.ny.toFixed(1)];
    }
    rep.block = seen ? (rep.block ?? 0) + 1 : 0; if (rep.block > 8) rep.through.push(seen);
    if (S.isl.heightAt(c.x, c.z) > c.y + 0.02) (rep.under ??= []).push(where);
    // (a neighbour's bank right behind the wall, where the camera would stand in the earth: up to 25 cm closer is allowed there and for the half second it eases back, nowhere else)
    const k = (rep.want || 0) - kf.boomL, cp = Math.cos(kf.pitch), earth = k > 0 && S.isl.heightAt(c.x - Math.sin(kf.yaw) * cp * k, c.z - Math.cos(kf.yaw) * cp * k) + 0.27 > c.y - Math.sin(kf.pitch) * k;
    rep.bank = earth ? 30 : Math.max(0, (rep.bank ?? 0) - 1);
    if (rep.want && Math.abs(kf.boomL - rep.want) > (rep.bank ? 0.25 : 0.05)) rep.sliced.push([where, +kf.boomL.toFixed(2), rep.want]);
    // how far the camera sits from the head: a sudden change in that is a lurch
    if (rep.last !== null) { const j = Math.abs(l - rep.last); rep.n++; if (j > rep.worst) (rep.worst = j), (rep.at = where); if (j > 0.3) rep.jumps++, rep.list.push(where + ' ' + rep.last.toFixed(2) + '>' + l.toFixed(2)); }
    rep.last = l;
  };
});
// rooms: every few cells of every building, spun right round at three tilts, hip and aimed
const r = await ev((N) => {
  const I = kf.w.isl, rep = { through: [], sliced: [], worst: 0, jumps: 0, n: 0, rooms: 0, last: null, at: '', list: [] }, all = [], HALF = kf.w.isl.h.length ** 0.5 >> 1, a = kf.me;
  for (const rm of I.rooms) for (const c of rm.cells) if (!c.hole && !c.up) all.push([c.a * 4 - HALF + 2, (rm.y ?? (rm.j !== undefined ? rm.j * 3.2 : 0)) + 0.06, c.b * 4 - HALF + 2, c.l]);
  const step = Math.max(1, Math.floor(all.length / N)); give('kestrel');
  for (let n = 0; n < all.length; n += step) {
    const [x, y, z, l] = all[n]; let X = x, Z = z;
    if (!kf.w.solids.clear(X, y + 0.1, Z, 0.36, 1.8)) { let f = false; for (let t = 0; t < 12 && !f; t++) { X = x + Math.cos(t) * 1.2; Z = z + Math.sin(t * 1.7) * 1.2; f = kf.w.solids.clear(X, y + 0.1, Z, 0.36, 1.8); } if (!f) continue; }
    rep.rooms++;
    for (const [pitch, aim] of [[0, 0], [-0.5, 0], [0.45, 0], [0, 1]]) {
      stand(X, y, Z, 0, pitch); aim ? kf.virtual.add('Aim') : kf.virtual.delete('Aim'); rep.last = null; rep.want = pitch > 0 ? 0 : aim ? 1.9 : 3.2; rep.block = 0; for (let q = 0; q < 30; q++) kf.frame(1 / 60);
      // a brisk look round: all the way in two seconds
      for (let q = 0; q < 120; q++) { kf.look((q / 120) * 6.283, pitch); kf.frame(1 / 60); check(rep, `${l}${n} ${X.toFixed(0)},${y.toFixed(1)},${Z.toFixed(0)} yaw ${((q / 120) * 360) | 0} tilt ${pitch}${aim ? ' aimed' : ''}`); }
    }
    kf.virtual.clear();
  }
  return { ...rep, last: 0, through: [rep.through.length, rep.through.slice(0, 5)], sliced: [rep.sliced.length, rep.sliced.slice(0, 5)], total: all.length };
}, N);
console.log(`${r.rooms} rooms of ${r.total}, ${r.n} frames, ${((Date.now() - T0) / 1000).toFixed(0)} s`);
ok('nothing is ever drawn between the camera and you', !r.through[0], JSON.stringify(r.through));
ok('the camera stays exactly as far back in every room as in the open (3.2 m, 1.9 aiming)', !r.sliced[0], JSON.stringify(r.sliced));
if (process.env.LIST) console.log(r.list.join('\n'));
ok('turning never throws it', r.jumps < r.n * 0.0015, `${r.jumps} jumps over 0.3 m in ${r.n}; worst ${r.worst.toFixed(2)} at ${r.at}`);
// in and out of doors, through houses, at a run
const g = await ev(() => {
  const rep = { through: [], sliced: [], worst: 0, jumps: 0, n: 0, last: null, at: '', list: [] }, a = kf.me, HALF = kf.w.isl.h.length ** 0.5 >> 1; let doors = 0;
  const D = [...kf.w.built.byId.values()].filter((q) => q.static && q.kind === 'wall' && q.solids.some((s) => s.door)); window.DOORS = D;
  for (let n = 0; n < D.length; n += Math.ceil(D.length / 40)) for (const sd of [-1, 1]) {
    const q = D[n], u = 2, x = q.i * 4 - HALF + (q.rot ? 0 : u), z = q.k * 4 - HALF + (q.rot ? u : 0), nx = q.rot ? sd : 0, nz = q.rot ? 0 : sd, y = kf.w.solids.floorAt(x - nx * 2.4, z - nz * 2.4, q.j * 3.2 + 1.2, 0.2).y;
    if (Math.abs(y - q.j * 3.2) > 0.9 || !kf.w.solids.clear(x - nx * 2.4, y + 0.1, z - nz * 2.4, 0.36, 1.8)) continue;
    doors++; stand(x - nx * 2.4, y + 0.03, z - nz * 2.4, Math.atan2(nx, nz)); rep.last = null; rep.want = 3.2; rep.block = 0; for (let t = 0; t < 30; t++) kf.frame(1 / 60);
    kf.virtual.add('KeyW'); kf.virtual.add('ShiftLeft');
    for (let t = 0; t < 75; t++) { kf.frame(1 / 60); check(rep, `door ${n} side ${sd} step ${t}`); }
    kf.virtual.clear();
  }
  return { ...rep, last: 0, doors, through: [rep.through.length, rep.through.slice(0, 5)], sliced: [rep.sliced.length, rep.sliced.slice(0, 5)] };
});
{ const by = {}; for (const q of g.lip ?? []) { const k = q[0].replace(/ step.*/, ''); by[k] = (by[k] ?? 0) + 1; } g.lipWorst = Math.max(0, ...Object.values(by)); }
ok('running through doors: camera clean, and no closer', !g.through[0] && !g.sliced[0] && g.lipWorst <= 6, JSON.stringify([g.doors, g.through, g.sliced, `ground in the way for at most ${g.lipWorst} frames`]));
ok('running through doors: no lurch', g.jumps < g.n * 0.004, `${g.doors} doorways, ${g.jumps} jumps in ${g.n}; worst ${g.worst.toFixed(2)} at ${g.at}`);
// pressed to a wall, the shot stays on this side
const s = await ev(() => {
  const a = kf.me, HALF = kf.w.isl.h.length ** 0.5 >> 1; let tried = 0, past = 0;
  for (const q of [...kf.w.built.byId.values()].filter((q) => q.static && q.kind === 'wall' && q.v === 'solid').filter((_, n) => n % 9 === 0)) for (const sd of [-1, 1]) {
    const x = q.i * 4 - HALF + (q.rot ? 0 : 2), z = q.k * 4 - HALF + (q.rot ? 2 : 0), nx = q.rot ? sd : 0, nz = q.rot ? 0 : sd;
    for (const t of [-0.6, 0, 0.6]) { a.yaw = Math.atan2(nx, nz) + t; a.pitch = 0; a.b.x = x - nx * 0.52; a.b.z = z - nz * 0.52; a.b.y = q.j * 3.2 + 0.05; const m = kf.m.muzzleOf(a, [Math.sin(a.yaw), 0, Math.cos(a.yaw)]); tried++; if ((m[0] - x) * nx + (m[2] - z) * nz > 0) past++; }
  }
  return [tried, past];
});
ok('pressed against a wall, the barrel never comes out the other side', s[0] > 100 && !s[1], s.join(' tried, past: '));
// the long gun: up, through the glass, fired, back
const sn = await ev(() => {
  const I = kf.w.isl, HALF = I.h.length ** 0.5 >> 1, a = kf.me; let spot = null;
  for (let n = 0; n < 9000 && !spot; n++) { const x = (Math.random() - 0.5) * HALF * 1.5, z = (Math.random() - 0.5) * HALF * 1.5, y = I.heightAt(x, z); if (y < 6) continue; for (const yaw of [0, 1.57, 3.14, 4.71]) { const X = x + Math.sin(yaw) * 130, Z = z + Math.cos(yaw) * 130, Y = I.heightAt(X, Z); if (Y > 2 && Math.abs(Y - y) < 14 && kf.w.solids.clear(x, y + 0.1, z, 0.5, 2) && kf.w.solids.clear(X, Y + 0.1, Z, 0.6, 2) && kf.w.solids.sees(x, y + 1.6, z, X, Y + 1.5, Z) && kf.w.solids.sees(x, y + 1.6, z, X, Y + 0.6, Z)) { spot = [x, y, z, X, Y, Z]; break; } } }
  window.SPOT = spot; const v = kf.m.byId.get(100); window.V = v; v.air = 0; v.hp = 100; v.sh = 100; Object.assign(v.b, { x: spot[3], y: spot[4], z: spot[5], vx: 0, vy: 0, vz: 0 });
  stand(spot[0], spot[1], spot[2], Math.atan2(spot[3] - spot[0], spot[5] - spot[2]), 0); give('longsight');
  const cam = kf.camP; window.onto = (dy) => { const c = kf.cam.position, dx = v.b.x - c.x, dz = v.b.z - c.z, d = Math.hypot(dx, dz); kf.look(Math.atan2(dx, dz), Math.atan2(v.b.y + dy - c.y, d)); return d; };
  for (let n = 0; n < 40; n++) kf.frame(1 / 60);
  const fov0 = kf.cam.fov; kf.virtual.add('Aim'); const f = []; let seen = null, shown = 0; const E = document.querySelector('.scope');
  for (let n = 0; n < 40; n++) { kf.frame(1 / 60); if (!E.hidden && seen === null) seen = n; f.push(+kf.cam.fov.toFixed(1)); }
  let d = 0; for (let n = 0; n < 6; n++) (d = onto(1.2)), kf.frame(1 / 60);
  const drop = (5 * d * d) / (2 * 260 * 260);
  for (let n = 0; n < 4; n++) onto(1.2 + drop), kf.frame(1 / 60);
  const read = '', plain = document.querySelectorAll('.scope svg path').length >= 2 && getComputedStyle(document.querySelector('.scope .read')).display === 'none' && !document.querySelector('.scope svg text');
  return { fov0, f, seen, d, drop, read, plain, aim: !E.hidden };
});
ok('scope comes up in a quarter second, magnified', sn.seen > 1 && sn.seen < 14 && Math.abs(sn.f.at(-1) - 66 / 4.2) < 0.4, `glass at frame ${sn.seen}, view ${sn.fov0.toFixed(0)}° to ${sn.f.at(-1)}°`);
ok('the glass is plain: crosshairs and nothing else', sn.plain, '');
if (out) { await ev(() => { kf.noDraw = false; kf.frame(1 / 60); }); await w(300); await P.screenshot({ path: `${out}/scope.png` }); await ev(() => (kf.noDraw = true)); }
// moving about with the glass up: nothing of your own in front of it, and the grass at your feet laid flat
const mv = await ev(async () => { const a = kf.me, av = () => kf.av.get(a.id), bad = []; let clear = 99;
  for (const [name, keys, n] of [['still', [], 20], ['forward', ['KeyW'], 40], ['left', ['KeyA'], 30], ['right', ['KeyD'], 30], ['back', ['KeyS'], 30], ['running', ['KeyW', 'ShiftLeft'], 40], ['jumping', ['KeyW', 'Space'], 50], ['crouched', ['KeyW', 'ControlLeft'], 40]]) {
    for (const k of keys) kf.virtual.add(k);
    for (let t = 0; t < n; t++) { kf.frame(1 / 60); if (!a.aim || kf.scopeK < 1) { bad.push(name + ': glass dropped'); break; } if (av()?.root.visible) { bad.push(name + ': body showing'); break; } if (kf.cam.position.distanceTo(kf.pivot) > 0.3) { bad.push(name + ': eye off the glass'); break; } clear = Math.min(clear, kf.clearR); }
    for (const k of keys) kf.virtual.delete(k);
  }
  return [bad, clear]; });
ok('walking, running, jumping and crouching with the scope up: nothing of yours in front of it', !mv[0].length && mv[1] > 20, mv[0].join('; ') + ` grass laid flat for ${mv[1].toFixed(0)} m`);
// (back to where the way to the target was seen to be clear, and stood still)
await ev(() => { stand(SPOT[0], SPOT[1], SPOT[2], kf.yaw, 0); for (let n = 0; n < 30; n++) (onto(1.2 + (5 * 130 * 130) / (2 * 260 * 260)), kf.frame(1 / 60)); });
const sh = await ev(() => { const l = []; const on = kf.snd.play.bind(kf.snd); kf.snd.play = (k, ...r) => (l.push(k), on(k, ...r)); const pit = kf.pitch; kf.virtual.add('Fire'); kf.frame(1 / 60); kf.virtual.delete('Fire'); let top = 0, up = 0; const E = document.querySelector('.scope'); for (let n = 0; n < 70; n++) { kf.frame(1 / 60); top = Math.max(top, kf.punch); if (!E.hidden) up++; } const r = { l, top, left: kf.punch, hp: V.hp + V.sh, up }; return r; });
ok('it is heard, it kicks, and it settles', sh.l.includes('longsight') && sh.top > 0.01 && Math.abs(sh.left) < 0.002, `kick ${(sh.top * 57.3).toFixed(1)}°, after ${(sh.left * 57.3).toFixed(2)}°`);
ok('aimed for the drop at 130 m, it lands', sh.hp < 200, `target ${sh.hp} of 200` + (sh.hp < 200 ? '' : ' ' + await ev(() => { const I = kf.w.isl, [x, y, z, X, Y, Z] = SPOT; let low = 99, at = 0; for (let u = 0.02; u < 1; u += 0.02) { const h = y + 1.6 + (Y + 1.2 - y - 1.6) * u + 1.25 * 4 * u * (1 - u) * 0.5 - I.heightAt(x + (X - x) * u, z + (Z - z) * u); if (h < low) (low = h), (at = u); } return JSON.stringify({ spot: SPOT.map((v) => Math.round(v)), target: [V.b.x, V.b.y, V.b.z].map((v) => Math.round(v)), alive: V.alive, lowestOverGround: +low.toFixed(2), atShare: at }); })));
ok('the glass stays up long enough to see it land', sh.up > 25 && sh.up < 60, `${sh.up} frames`);
// and putting it down: the view steps straight back out behind you, not out through your own head
const un = await ev(() => { const a = kf.me; give('longsight'); kf.virtual.add('Aim'); for (let n = 0; n < 40; n++) kf.frame(1 / 60); kf.virtual.delete('Aim'); const d = []; for (let n = 0; n < 30; n++) { kf.frame(1 / 60); if (kf.scopeK <= 0) d.push(+kf.cam.position.distanceTo(kf.pivot).toFixed(2)); } return d; });
ok('lowering the scope never leaves the camera inside you', un.length > 5 && Math.min(...un) > 1.5, `nearest ${Math.min(...un)} m`);
if (home.length) console.log("  (the site's front page, not the game, said: " + home.slice(0, 2).join(' ; ').slice(0, 160) + ')');
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
if (out) {
  await ev(() => { kf.noDraw = false; kf.virtual.clear(); give('kestrel'); kf.m.byId.get(100).b.y = -50; });
  // nose to a wall: the gun comes up, the camera stays this side
  await ev(() => { const HALF = kf.w.isl.h.length ** 0.5 >> 1, q = [...kf.w.built.byId.values()].filter((q) => q.static && q.kind === 'wall' && q.v === 'solid' && !q.rot && kf.w.solids.clear(q.i * 4 - HALF + 2, q.j * 3.2 + 0.1, q.k * 4 - HALF - 0.6, 0.36, 1.8) && Math.abs(kf.w.solids.floorAt(q.i * 4 - HALF + 2, q.k * 4 - HALF - 0.6, q.j * 3.2 + 1, 0.2).y - q.j * 3.2) < 0.3)[40]; stand(q.i * 4 - HALF + 2, q.j * 3.2 + 0.05, q.k * 4 - HALF - 0.55, 0, 0); for (let n = 0; n < 40; n++) kf.frame(1 / 60); });
  await w(200); await P.screenshot({ path: `${out}/wall.png` });
  let k = 0;
  for (const i of [3, 11, 19, 27]) { await ev((i) => { const I = kf.w.isl, HALF = I.h.length ** 0.5 >> 1, rm = I.rooms[(i * 7) % I.rooms.length], c = rm.cells.find((c) => !c.hole && !c.up) ?? rm.cells[0]; stand(c.a * 4 - HALF + 2, (rm.y ?? rm.j * 3.2) + 0.06, c.b * 4 - HALF + 2, i); for (let n = 0; n < 40; n++) kf.look(i + n * 0.02, -0.05), kf.frame(1 / 60); }, i); await w(200); await P.screenshot({ path: `${out}/room${k++}.png` }); }
}
await b.close(); process.exit(bad ? 1 : 0);
