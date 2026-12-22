// Plays Kickplate with the clock driven by hand, taking pictures on the way, and checks that what was done was done.
//   node tools/kickplate/play.mjs OUT [part ...] [--map lodge] [--query '&chromebook=1'] [--size 1280x720]
// parts, each in a browser of its own at the same time: attack (rover, rope, drill), hold (steel, wire, cameras), down
// (the floor, and up again), walls (guns, a body, a wall blown in), scrap and waves (the other two games). All of them if none is named.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; };
const map = opt('map', 'tannery'), query = opt('query', ''), [w, h] = opt('size', '1280x720').split('x').map(Number), out = a.shift();
fs.mkdirSync(out, { recursive: true });
let bad = 0;
const ME = { name: 'Tester', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', inGad: 'stun', holdGad: 'barb', skill: 0.5, size: 5 };

async function table(part, side, picks = {}) {
  const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  p.on('pageerror', (e) => { bad++; console.log(part, 'pageerror', (e.stack ?? e.message).slice(0, 500)); });
  p.on('console', (m) => m.type() === 'error' && (bad++, console.log(part, 'error', m.text().slice(0, 700))));
  await p.goto(`http://localhost:5194/kickplate.html?map=${map}${query}`);
  await p.waitForFunction(() => window.__kp, null, { timeout: 120000 });
  await p.waitForTimeout(500);
  const T = {
    p, js: (f, x) => p.evaluate(f, x), shot: (n) => p.screenshot({ path: `${out}/${part}_${n}.png` }),
    ok: (c, t) => { if (!c) bad++; console.log(`${c ? 'ok  ' : 'FAIL'} ${part}: ${t}`); },
    run: (s, f) => p.evaluate(`run(${s}, ${f ?? 'null'})`), hold: async (k, s) => { await p.evaluate((k) => __kp.play.ctl.force(k, true), k); await T.run(s); await p.evaluate((k) => __kp.play.ctl.force(k, false), k); },
    tap: async (k) => { await p.evaluate((k) => { __kp.play.ctl.down.add(k); __kp.play.frame(1 / 60); }, k); }, end: () => b.close(),
    // everybody else out of the way and doing nothing
    alone: () => p.evaluate(() => { const m = __kp.play.match; m.minds.clear(); for (const q of m.actors) if (q !== __kp.play.me) Object.assign(q.b, { x: -12 + q.id * 0.6, y: 0, z: 24, vx: 0, vz: 0 }); }),
  };
  await p.evaluate(([m0, side]) => {
    const P = __kp.play;
    P.halt = true;
    localStorage.setItem('kickplate.picks', JSON.stringify(m0));
    document.querySelector('.menu').hidden = true;
    P.start(m0, 5);
    if (side === 'hold') { P.match.round = 1; P.match.newRound(); }
    window.times = [];
    window.run = (s, f) => { for (let t = 0; t < s; t += 1 / 60) { if (f && f(P, P.match) === false) return t; const n = performance.now(); P.frame(1 / 60); times.push(performance.now() - n); } return s; };
    window.at = (x, y, z, yaw, pitch = 0) => { Object.assign(P.me.b, { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true }); P.me.yaw = yaw; P.me.pitch = pitch; };
    window.face = (c, dy = 0) => { const e = P.match.eye(P.me); P.me.yaw = Math.atan2(-(c.x - e.x), -(c.z - e.z)); P.me.pitch = Math.atan2(c.y + dy - e.y, Math.hypot(c.x - e.x, c.z - e.z)); };
  }, [{ ...ME, ...picks }, side]);
  return T;
}

const PARTS = {
  async scrap() {
    const T = await table('scrap', 'in', { mode: 'scrap' });
    await T.run(0.4); await T.shot('1card');
    await T.js(() => __kp.play.match.skip()); await T.run(1);
    T.ok(await T.js(() => __kp.play.match.phase === 'live' && !__kp.play.match.safes.length), 'straight into it, and no safes');
    // a boot at a run, through a wall and whoever is behind it
    await T.alone();
    const made = await T.js(() => { const P = __kp.play, m = P.match; for (const w of m.s.b.panels.all) { if (w.kind !== 'soft' || w.ax === 1 || w.v0 > 0.1 || w.u1 - w.u0 < 3) continue; const u = (w.u0 + w.u1) / 2; for (const s of [-1, 1]) { const x = w.ax === 0 ? w.c + s * 2.6 : u, z = w.ax === 0 ? u : w.c + s * 2.6, d = { x: w.ax === 0 ? -s : 0, y: 0, z: w.ax === 0 ? 0 : -s }, h = m.s.ray({ x, y: 0.85, z }, d, 4), q = m.s.ray({ x, y: 1.6, z }, { x: -d.x, y: 0, z: -d.z }, 1); if (!m.s.fits(x, 0, z, 1.7) || h?.what !== 'panel' || h.hit.panel !== w || q) continue; const bx = w.ax === 0 ? w.c - s * 0.75 : u, bz = w.ax === 0 ? u : w.c - s * 0.75; if (!m.s.fits(bx, 0, bz, 1.7)) continue; at(x, 0, z, Math.atan2(-d.x, -d.z)); const f = m.actors.find((a) => a.team !== P.me.team); f.alive = true; f.hp = 100; Object.assign(f.b, { x: bx, y: 0, z: bz }); window.foe = f; window.rev = w.rev; window.wall = w; return true; } } return false; });
    await T.js(() => { const C = __kp.play.ctl; C.force('KeyW', true); C.force('run', true); });
    await T.run(2, '(P) => { const w = wall, d = Math.abs((w.ax === 0 ? P.me.b.x : P.me.b.z) - w.c); return d > 1.35; }');
    await T.tap('knife'); await T.run(0.1); await T.shot('2boot'); await T.js(() => { const C = __kp.play.ctl; C.force('KeyW', false); C.force('run', false); }); await T.run(0.5); await T.shot('3through');
    T.ok(made && await T.js(() => wall.rev > rev && foe.hp < 100), `a boot at a run goes through the wall and into whoever is behind it (${await T.js(() => Math.round(foe.hp))} left)`);
    // a power-up
    await T.js(() => { const P = __kp.play, m = P.match, b = { ...P.me.b }, d = { x: -Math.sin(P.me.yaw), z: -Math.cos(P.me.yaw) }; at(b.x - d.x * 1.6, 0, b.z - d.z * 1.6, P.me.yaw, -0.25); foe.b.x = -12; for (const [k, s] of [['rage', 0], ['plate', 0.7]]) { const q = { n: 900 + s * 10, kind: k, p: { x: b.x + d.x * 0.6 - d.z * s, y: 0, z: b.z + d.z * 0.6 + d.x * s } }; m.picks.push(q); m.emit({ t: 'boost', n: q.n, kind: k, p: q.p, id: -1 }); } });
    await T.run(0.3); await T.shot('4case');
    await T.js(() => { const P = __kp.play, q = P.match.picks.find((e) => e.kind === 'rage'); Object.assign(P.me.b, { x: q.p.x, z: q.p.z }); }); await T.run(0.2); await T.shot('5rage');
    T.ok(await T.js(() => __kp.play.me.rage > 12), 'walking into a case gives what is in it');
    // three in a row, and hit numbers
    await T.js(() => { const P = __kp.play, m = P.match, foes = m.actors.filter((a) => a.team !== P.me.team), b = P.me.b, d = { x: -Math.sin(P.me.yaw), z: -Math.cos(P.me.yaw) }; foes.slice(0, 4).forEach((f, i) => { f.alive = true; f.hp = 100; Object.assign(f.b, { x: b.x - d.x * 2 + d.z * (i - 1.5) * 0.9, y: 0, z: b.z - d.z * 2 - d.x * (i - 1.5) * 0.9 }); }); P.me.yaw += Math.PI; P.me.pitch = 0; for (const f of foes.slice(0, 3)) m.hurt(f, P.me, 300, 'chest', d, 'carbine'); m.hurt(foes[3], P.me, 20, 'chest', d, 'carbine'); });
    await T.run(0.25); await T.shot('6run');
    T.ok(await T.js(() => __kp.play.me.streak === 3 && __kp.play.me.sight > 8 && /\d/.test(document.querySelector('.pins .num')?.textContent ?? '')), 'three in a row shows the others, and a hit shows what it took');
    // and back in
    await T.js(() => { const P = __kp.play; P.match.hurt(P.me, foe, 900, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); }); await T.run(1); await T.shot('7out');
    T.ok(await T.js(() => !__kp.play.me.alive && /Back in/.test(document.querySelector('.task').textContent)), 'dead: told when they are back');
    await T.run(2.6); await T.shot('8back');
    T.ok(await T.js(() => __kp.play.me.alive && __kp.play.me.hp === 100 && __kp.play.hands.root.visible), 'and they are, whole, with a gun in their hands');
    await T.js(() => { const m = __kp.play.match; for (const a of m.actors) if (a.team !== __kp.play.me.team) a.deaths = 30; m.hurt(foe, __kp.play.me, 900, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); foe.alive = true; m.hurt(foe, __kp.play.me, 900, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); });
    await T.run(0.2); await T.p.waitForTimeout(2500); await T.shot('9over');
    T.ok(await T.js(() => __kp.play.match.phase === 'over' && !document.querySelector('.menu').hidden), 'the side that gets there first has won');
    await T.end();
  },
  async waves() {
    const T = await table('waves', 'in', { mode: 'hold', size: 4 });
    await T.run(0.4); await T.shot('1card');
    T.ok(await T.js(() => { const m = __kp.play.match; return !m.attacks(__kp.play.me) && m.actors.filter((a) => a.team === 0).length === 4 && m.actors.every((a) => a.team === 0 || !a.alive); }), 'four of them inside, and nobody outside yet');
    await T.js(() => __kp.play.match.skip()); await T.run(1); await T.shot('2ready');
    await T.tap('go'); await T.run(5); await T.shot('3live');
    T.ok(await T.js(() => __kp.play.match.phase === 'live' && __kp.play.match.actors.some((a) => a.team === 1 && a.alive)), 'Enter starts the wave, and they come');
    await T.js(() => { const m = __kp.play.match; m.wave = 3; m.left = 1; m.minds.clear(); for (const a of m.actors) if (a.team === 1) { a.alive = false; } m.pickT = 0; });
    await T.run(0.2);
    T.ok(await T.js(() => { window.big = __kp.play.match.actors.find((a) => a.boss && a.alive); return !!big && big.hp > 400; }), 'the third wave ends with somebody very large');
    await T.js(() => { const P = __kp.play, b = P.me.b, s = P.match.s; let best = 0, y = 0; for (let k = 0; k < 16; k++) { const w = k * Math.PI / 8, t = s.ray({ x: b.x, y: b.y + 1.4, z: b.z }, { x: -Math.sin(w), y: 0, z: -Math.cos(w) }, 9)?.t ?? 9; if (t > best) { best = t; y = w; } } P.me.yaw = y; P.me.pitch = 0; const d = Math.min(3.4, best - 0.6); Object.assign(big.b, { x: b.x - Math.sin(y) * d, y: b.y, z: b.z - Math.cos(y) * d }); big.yaw = y + Math.PI; const p = P.match.actors.find((a) => a.team === 0 && a !== P.me); Object.assign(p.b, { x: big.b.x + Math.cos(y) * 0.9, y: b.y, z: big.b.z - Math.sin(y) * 0.9 }); });
    await T.run(0.4); await T.shot('4big');
    await T.js(() => { const P = __kp.play; P.match.hurt(big, P.me, 9000, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); }); await T.run(0.5); await T.shot('5held');
    T.ok(await T.js(() => __kp.play.match.phase === 'after' && __kp.play.match.picks.length > 0), 'stopped, the wave is over, and they dropped something');
    await T.run(4.2); await T.shot('6next');
    T.ok(await T.js(() => __kp.play.match.wave === 4 && __kp.play.match.phase === 'prep' && __kp.play.me.alive), 'and the next is on its way');
    await T.end();
  },
  async attack() {
    const T = await table('attack', 'in');
    await T.run(0.6); await T.shot('1card');
    await T.js(() => __kp.play.match.skip()); await T.run(1);
    T.ok(await T.js(() => __kp.play.match.phase === 'prep' && __kp.play.feed?.who === __kp.play.me), 'getting ready, their own rover comes up by itself');
    await T.shot('2rover');
    const p0 = await T.js(() => ({ ...__kp.play.me.rover.b })); await T.hold('KeyW', 2); const p1 = await T.js(() => ({ ...__kp.play.me.rover.b }));
    T.ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 4, `it drives (${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m in 2 s)`);
    // inside, under a boarded door, and in sight of a safe
    await T.js(() => { const m = __kp.play.match, w = m.s.boards.find((q) => !q.o.window && !q.o.outer && q.o.v0 < 1); w.up = 127; w.hp = Array(7).fill(1); m.emit({ t: 'boards', i: w.o.id, up: 127, by: 5 }); const v = __kp.play.me.rover, o = w.o, u = (o.u0 + o.u1) / 2; Object.assign(v.b, o.ax === 0 ? { x: o.c + 1, y: 0, z: u } : { x: u, y: 0, z: o.c + 1 }, { vx: 0, vz: 0 }); v.yaw = o.ax === 0 ? Math.PI / 2 : 0; window.door = o; });
    await T.run(0.2); await T.shot('3boards'); await T.hold('KeyW', 1);
    T.ok(await T.js(() => { const v = __kp.play.me.rover.b; return (door.ax === 0 ? v.x : v.z) < door.c - 0.3; }), 'and goes under a boarded door');
    await T.js(() => { const m = __kp.play.match, c = m.safes[0], v = __kp.play.me.rover; m.found = false; for (const t of m.things) if (t.what === 'jam') t.p.x = 99; const k = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i * Math.PI / 4).find((q) => m.s.fits(c.x + Math.sin(q) * 1.7, c.y, c.z + Math.cos(q) * 1.7, 0.2, 0.13, true)) ?? 0; Object.assign(v.b, { x: c.x + Math.sin(k) * 1.7, y: c.y, z: c.z + Math.cos(k) * 1.7, vx: 0, vz: 0 }); v.yaw = k; v.pitch = 0.1; v.on = true; });
    await T.run(0.8); await T.shot('4safe');
    T.ok(await T.js(() => __kp.play.match.found), 'a rover in front of a safe has found it');
    await T.js(() => (__kp.play.match.clock = 0.01)); await T.run(0.3); await T.alone();
    T.ok(await T.js(() => __kp.play.match.phase === 'live' && !__kp.play.feed && !__kp.play.me.away), 'the round starts and they are themselves again');
    // up a wall and in at a window
    await T.js(() => { const s = __kp.play.match.s, o = s.boards.find((q) => q.o.window && q.o.v0 > 3 && q.o.ax === 0 && q.o.c > 20 && s.fits(q.o.c + 0.8, 0, (q.o.u0 + q.o.u1) / 2, 1.8)).o; window.win = o; at(o.c + 0.8, 0, (o.u0 + o.u1) / 2, Math.PI / 2, 0.4); });
    await T.run(0.3); await T.shot('5wall'); await T.hold('use', 0.9);
    T.ok(await T.js(() => !!__kp.play.me.rope), 'a rope on the wall');
    await T.hold('KeyW', 0.9); await T.shot('6rope'); await T.hold('KeyW', 1.2); await T.js(() => (__kp.play.me.pitch = 0)); await T.run(0.3); await T.shot('7window');
    await T.tap('climb'); await T.run(1);
    T.ok(await T.js(() => !__kp.play.me.rope && __kp.play.me.b.y > 3 && __kp.play.me.b.x < win.c), 'and in at the window upstairs');
    await T.shot('8inside');
    // a stun, then the drill
    await T.js(() => { const m = __kp.play.match, c = m.safes[0]; const n = m.nav.nodes.filter((q) => Math.abs(q.y - c.y) < 0.3 && !q.low && !m.blocked(q)).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[1]; at(n.x, n.y, n.z, 0); face({ x: c.x, y: c.y + 0.5, z: c.z }); });
    await T.run(0.3); await T.shot('9atsafe'); await T.hold('use', 2.5); await T.shot('10setting'); await T.hold('use', 5);
    T.ok(await T.js(() => __kp.play.match.drill.on >= 0 && __kp.play.match.clock > 30), 'the drill is set and the clock starts again');
    await T.js(() => { const b = __kp.play.me.b, c = __kp.play.match.safes[__kp.play.match.drill.on], l = Math.hypot(b.x - c.x, b.z - c.z), s = __kp.play.match.s; for (let k = 2; k > 1; k -= 0.1) { const x = c.x + (b.x - c.x) / l * k, z = c.z + (b.z - c.z) / l * k; if (s.fits(x, b.y, z, 1.8)) { at(x, b.y, z, 0); break; } } face({ x: c.x, y: c.y + 0.45, z: c.z }); });
    await T.run(1); await T.shot('11drill');
    await T.js(() => (__kp.play.match.clock = 0.02)); await T.run(0.4); await T.shot('12won');
    T.ok(await T.js(() => __kp.play.match.phase === 'after' && __kp.play.match.score[__kp.play.me.team] === 1), 'through: the round is theirs');
    await T.end();
  },
  async hold() {
    const T = await table('hold', 'hold');
    await T.js(() => __kp.play.match.skip()); await T.run(1); await T.alone();
    const spot = () => T.js(() => { const m = __kp.play.match; for (const w of m.s.b.panels.all) { if (w.kind !== 'soft' || Math.abs(w.v0 - m.safes[0].y) > 0.3) continue; for (let u = w.u0 + 1; u < w.u1 - 1; u += 0.4) for (const s of [1, -1]) { const p = w.point(u, w.v0, s * 1); if (m.inSite(p) && m.s.fits(p.x, p.y, p.z, 1.8) && !w.clear(u - 0.6, u + 0.6, w.v0 + 0.2, w.v0 + 1.9) && !m.s.boards.some((b) => Math.hypot((b.o.ax === 0 ? b.o.c : (b.o.u0 + b.o.u1) / 2) - p.x, (b.o.ax === 0 ? (b.o.u0 + b.o.u1) / 2 : b.o.c) - p.z) < 1.9)) { at(p.x, p.y, p.z, 0); face(w.point(u, w.v0 + 1.4)); if (m.uses(__kp.play.me)?.what === 'steel') return true; } } } return false; });
    T.ok(await spot(), 'a wall of the rooms to put steel on'); await T.run(0.3); const s0 = await T.js(() => __kp.play.me.steel); await T.hold('use', 2.2); await T.run(0.4); await T.shot('1steel');
    T.ok(await T.js((s0) => __kp.play.me.steel === s0 - 1 && __kp.play.match.sheets.length > 0, s0), 'steel up, one sheet fewer');
    await T.js(() => { const c = __kp.play.match.safes[1], m = __kp.play.match, n = m.nav.nodes.filter((q) => Math.abs(q.y - c.y) < 0.3 && !q.low && !m.blocked(q) && m.inSite(q)).map((q) => { let l = 9; for (let k = 0; k < 8; k++) l = Math.min(l, m.s.ray({ x: q.x, y: q.y + 0.5, z: q.z }, { x: Math.sin(k * 0.785), y: 0, z: Math.cos(k * 0.785) }, 9)?.t ?? 9); return { q, l }; }).sort((p, q) => q.l - p.l)[0].q; at(n.x, n.y, n.z, 0.7, -0.35); });
    await T.run(0.3); await T.hold('gad', 1.3); await T.run(0.3); await T.shot('2wire'); T.ok(await T.js(() => __kp.play.match.things.some((t) => t.what === 'barb')), 'wire down');
    await T.js(() => (__kp.play.me.yaw += 2)); await T.run(0.2); await T.hold('tool', 1.5); await T.run(0.4); await T.shot('3cover'); T.ok(await T.js(() => __kp.play.match.things.some((t) => t.what === 'cover')), 'steel cover standing');
    await T.tap('feed'); await T.run(0.4); await T.shot('4camera'); T.ok(await T.js(() => !!__kp.play.feed?.thing), 'the building\'s cameras to look through');
    await T.tap('next'); await T.run(0.3); await T.shot('5camera'); await T.tap('mark'); await T.tap('feed'); await T.run(0.2); T.ok(await T.js(() => !__kp.play.feed), 'and away again');
    // the others' things, all in a row, to look at
    await T.js(() => { const P = __kp.play, m = P.match, b = P.me.b, y = P.me.yaw = (P.me.yaw + Math.PI) % 6.28, s = Math.sin(y), c = Math.cos(y); P.me.pitch = -0.5; [['jam', 0], ['frag', 0.1], ['stun', 0.1], ['gas', 0.1], ['puck', 0.05], ['eye', 0.05]].forEach(([what, h], i) => { const k = (i - 2.5) * 0.3; m.put(what, P.me, { x: b.x - s * 1.3 + c * k, y: b.y + h, z: b.z - c * 1.3 - s * k }, what === 'puck' || what === 'eye' ? { q: { x: 0, y: 1, z: 0 } } : {}); }); });
    await T.run(0.1); await T.shot('6things');
    await T.js(() => { const P = __kp.play, m = P.match; m.things = m.things.filter((t) => t.what === 'cam'); m.clock = 0.01; }); await T.run(0.3); await T.alone();
    await T.js(() => { const P = __kp.play, m = P.match; m.drill = { on: 0, by: m.actors.find((q) => m.attacks(q)).id, side: 0 }; m.clock = 30; m.emit({ t: 'drill', ...m.drill }); const c = m.safes[0], n = m.nav.nodes.filter((q) => Math.abs(q.y - c.y) < 0.3 && !q.low && !m.blocked(q)).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0]; at(n.x, n.y, n.z, 0); face({ x: c.x, y: c.y + 0.5, z: c.z }); });
    await T.run(0.5); await T.shot('7theirdrill'); await T.hold('use', 5); T.ok(await T.js(() => __kp.play.match.phase === 'after' && __kp.play.match.score[__kp.play.me.team] === 1), 'the drill smashed, and the round won');
    await T.end();
  },
  async down() {
    const T = await table('down', 'in', { in: 'juno' });
    await T.js(() => { const m = __kp.play.match; m.skip(); }); await T.run(1); await T.js(() => (__kp.play.match.clock = 0.01)); await T.run(0.3); await T.alone();
    await T.js(() => { const P = __kp.play, m = P.match; window.mate = m.actors.find((q) => q.team === P.me.team && q !== P.me); window.foe = m.actors.find((q) => q.team !== P.me.team); at(5, 0, 5.4, 0); Object.assign(mate.b, { x: 5, y: 0, z: 3.6 }); mate.yaw = 1.2; Object.assign(foe.b, { x: 3, y: 0, z: 2 }); m.hurt(mate, foe, 400, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); face({ x: 5, y: 0.3, z: 3.8 }); });
    T.ok(await T.js(() => mate.alive && mate.down > 0), 'a friend shot in the chest is on the floor, not dead'); await T.run(1.4); await T.shot('1mate');
    await T.js(() => { at(5, 0, 4.6, 0); face({ x: 5, y: 0.3, z: 3.7 }); Object.assign(foe.b, { x: -11, z: 22 }); }); await T.run(0.2); await T.hold('use', 3.5); T.ok(await T.js(() => mate.alive && !mate.down && mate.hp === 45), 'and can be got up again'); await T.run(0.4); await T.run(0.8); await T.shot('2up');
    // the reader, a foe through the wall
    await T.js(() => { Object.assign(foe.b, { x: 10.5, y: 0, z: 5 }); foe.down = 0; Object.assign(mate.b, { x: -11, z: 23 }); at(5, 0, 5, -Math.PI / 2); __kp.play.ctl.force('tool', true); }); await T.run(1.2); await T.shot('3reader'); T.ok(await T.js(() => __kp.play.seen.size > 0), 'the reader finds a heart through a wall'); await T.js(() => __kp.play.ctl.force('tool', false));
    // themselves
    await T.js(() => { const P = __kp.play; P.match.hurt(P.me, foe, 400, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); P.me.pitch = 0.1; }); await T.run(1); await T.shot('4me'); T.ok(await T.js(() => __kp.play.me.alive && __kp.play.me.down > 0), 'shot down themselves, still in it');
    const x0 = await T.js(() => __kp.play.me.b.x); await T.hold('KeyW', 1.5); T.ok((await T.js(() => __kp.play.me.b.x)) > x0 + 0.4, 'they can drag themselves along');
    const d0 = await T.js(() => __kp.play.me.down); await T.hold('use', 2); const d1 = await T.js(() => __kp.play.me.down); T.ok(d0 - d1 < 0.8, `a hand on it slows the bleeding (${(d0 - d1).toFixed(1)} s gone in 2)`);
    await T.js(() => { __kp.play.me.down = 0.05; }); await T.run(1); T.ok(await T.js(() => !__kp.play.me.alive), 'nobody came'); await T.run(3); await T.shot('5watch');
    await T.js(() => { const P = __kp.play, m = P.match; m.score[0] = 3; m.win(0, 'Test'); P.hud.over(m, P.me, true, 'The drill is through', () => {}, () => {}, P.progress); }); await T.shot('6over');
    await T.end();
  },
  async walls() {
    const T = await table('walls', 'in', { in: 'sable' });
    await T.js(() => { __kp.play.match.skip(); }); await T.run(1); await T.js(() => (__kp.play.match.clock = 0.01)); await T.run(0.3); await T.alone();
    await T.js(() => { at(5, 0, 6, 0.6); }); await T.run(0.6); await T.shot('1hip'); await T.js(() => __kp.play.ctl.force('aim', true)); await T.run(0.7); await T.shot('2aim'); await T.js(() => { __kp.play.ctl.force('fire', true); __kp.play.pulled = false; }); await T.run(0.35); await T.shot('3fire'); await T.js(() => __kp.play.ctl.clear()); await T.run(0.4);
    await T.tap('knife'); await T.run(0.12); await T.shot('4hit'); await T.run(0.8);
    await T.js(() => { const P = __kp.play, m = P.match, w = m.s.b.panels.all.find((q) => q.kind === 'soft' && q.ax === 0 && q.v0 < 0.1), u = 5.6; w.steel = 1; m.sheets.push({ panel: w.id, u }); m.emit({ t: 'sheet', panel: w.id, side: 1, u, v: w.v0 }); const p = w.point(u, 0, -1); at(p.x, 0, p.z, 0); face(w.point(u, 1.3)); window.wall = w; });
    await T.run(0.4); await T.hold('tool', 2.1); T.ok(await T.js(() => __kp.play.match.things.some((t) => t.what === 'lance')), 'a lance on the steel'); await T.js(() => { const p = wall.point(5.6, 0, -3.2); at(p.x, 0, p.z, 0); face(wall.point(5.6, 1.1)); }); await T.run(1.6); await T.shot('5lance'); await T.run(2.2); await T.shot('6through');
    T.ok(await T.js(() => __kp.play.match.sheets.length === 0 && wall.clear(5.3, 5.9, 0.4, 1.5)), 'and a way through it');
    await T.js(() => { const P = __kp.play; __kp.play.me.gads = 3; at(5, 0, 6.5, 0, 0.1); }); await T.hold('gad', 0.4); await T.run(1.2); await T.shot('7stun'); await T.run(2); await T.js(() => { at(5, 0, 6, 0); __kp.play.match.flash({ x: 5, y: 1, z: 2.5 }); }); await T.run(0.05); await T.p.waitForTimeout(150); await T.shot('7white'); T.ok(await T.js(() => __kp.play.me.blind > 1.5), 'looking at a stun blinds'); await T.js(() => (__kp.play.me.blind = 0));
    await T.js(() => { const m = __kp.play.match, f = m.actors.find((q) => q.team !== __kp.play.me.team); Object.assign(f.b, { x: 4, y: 0, z: 3 }); f.yaw = 2; window.f = f; at(5, 0, 6, 0); face({ x: 4, y: 1, z: 3 }); }); await T.run(0.5); await T.shot('8foe');
    await T.js(() => { const m = __kp.play.match; m.hurt(f, __kp.play.me, 60, 'chest', { x: 0, y: 0, z: -1 }, 'carbine'); m.hurt(f, __kp.play.me, 300, 'head', { x: 0, y: 0, z: -1 }, 'carbine'); }); await T.run(0.5); await T.shot('9dead'); T.ok(await T.js(() => !f.alive), 'the last round to the head finishes it');
    const off = await T.js(() => { const P = __kp.play; let w = 0; for (const [id, b] of P.bodies) { const a = P.match.actors[id]; if (!a.alive || !b.p.root.visible) continue; const e = b.p.root.matrixWorld.elements; w = Math.max(w, Math.hypot(e[12] - a.b.x, e[14] - a.b.z)); } return w; });
    T.ok(off < 0.6, `everybody is drawn where they are (${off.toFixed(2)} m)`);
    console.log('walls: frame', await T.js(() => { const s = [...times].sort((p, q) => p - q); return `median ${s[s.length >> 1].toFixed(1)} ms, 99% ${s[s.length * 0.99 | 0].toFixed(1)}, worst ${s.at(-1).toFixed(0)}`; }));
    await T.end();
  },
};
const got = await Promise.allSettled((a.length ? a : Object.keys(PARTS)).map((k) => PARTS[k]().catch((e) => { bad++; console.log(k, 'stopped:', e.message.slice(0, 600)); })));
void got;
console.log(bad, 'wrong');
process.exit(bad ? 1 : 0);
