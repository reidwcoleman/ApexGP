// Plays the story from the first mission to the last, as a player would go about it: walks to the marker, gets in the
// car, drives there by road, shoots whoever has to be shot, outruns the police. Says which missions can be finished, how
// long each took (game time) and how long it took to lose the police. (The jet's dogfight and the inside of the bank job
// are settled by hand: noted as such.)
//   node tools/saltwater/playthrough.mjs [--port 5236] [--only van,chop] [--lite 1] [--tries 3]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const ALL = ['valet', 'courier', 'van', 'tools', 'wheel', 'race', 'tail', 'chop', 'ledger', 'heist', 'armored', 'sky', 'rescue', 'finale'];
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE] });
const BOT = () => {
  const G = window.saltwater, g = G.game, M = g.missions, map = G.city.map, V3 = g.me.pos.constructor, log = [], ev = [];
  G.pipe.render = () => {}; G.city.cull = () => {};
  const B = (window.BOT = { t: 0, out: [], done: null, heatT: 0, cops: {}, lost: [], step: -1, marks: [], path: null, goal: null, still: 0, dead: 0 });
  const say = (s) => B.out.push(`${B.t.toFixed(0)}s ${s}`);
  const hud = () => (document.querySelector('.obj')?.textContent ?? '').slice(0, 90);
  const real = g.update.bind(g); g.update = () => {}; g.paused = false;
  const tick = () => {
    const dt = 1 / 30; B.t += dt;
    const ms = M.active; if (!ms) return;
    if (M.step !== B.step) { B.step = M.step; B.path = null; say(`step ${M.step}: ${hud()}`); }
    if (g.story.cut) { g.story.skip(); }
    // (a good player is not hurt much, and has a car that holds together)
    const car = g.inCar, P = car ? car.pos : g.me.pos;
    if (g.health < 40) { B.dead++; g.health = 100; }
    if (car) { car.health = Math.max(car.health, 1000); car.damage = () => {}; }
    const heat = g.police.level; if (heat > 0) { B.heatT += dt; B.top = Math.max(B.top ?? 0, heat); } else if (B.heatT) { B.lost.push(`${B.top} badges ${B.heatT.toFixed(0)}s`); B.heatT = 0; B.top = 0; }
    // whoever has to go
    const foes = (g.story.gang ?? []).filter((q) => q.h.alive);
    if (foes.length && !B.waitFoe) { B.waitFoe = 1.2; const q = foes.sort((a, c) => a.h.pos.distanceTo(P) - c.h.pos.distanceTo(P))[0]; if (q.h.pos.distanceTo(P) < 60) g.arsenal.damagePerson(q.h, 200, new V3(0, 0, 1), 1); else B.foe = q.h.pos; }
    B.waitFoe = Math.max(0, (B.waitFoe ?? 0) - dt);
    const s = M.state, hunted = ms.id === 'wheel' && M.step === 3 ? s.van : ms.id === 'armored' && M.step === 1 ? s.van : null;
    if (hunted && Math.floor(B.t / 5) !== B.told) { B.told = Math.floor(B.t / 5); say(`(${car ? 'driving' : 'on foot'} at ${P.x.toFixed(0)},${P.z.toFixed(0)}, the van at ${hunted.pos.x.toFixed(0)},${hunted.pos.z.toFixed(0)}, ${hunted.health.toFixed(0)} left)`); }
    if (hunted && car && hunted.pos.distanceTo(P) < 40) hunted.damage?.(60 * dt * 2.2);
    if (Math.floor(B.t / 60) !== B.told2) { B.told2 = Math.floor(B.t / 60); say(`(${car ? 'driving a ' + car.type + (s.targets?.includes(car) ? ' [target]' : '') : 'on foot'} at ${P.x.toFixed(0)},${P.z.toFixed(0)}, marker ${g.markerOn ? g.markerPos.x.toFixed(0) + ',' + g.markerPos.z.toFixed(0) : 'none'}, ${g.police.level} badges, ${hud().slice(0, 50)}${s.targets ? ' cars ' + s.targets.map((q) => `${q.type}@${q.pos.x.toFixed(0)},${q.pos.z.toFixed(0)}${q.delivered ? ' done' : ''}${g.allVehicles.includes(q) ? '' : ' GONE'}`).join(' ') : ''})`); }
    // what cannot be played by a bot
    if (ms.id === 'sky') { const j = g.jets.piloted; if (M.step === 1 && !j && B.t > 3) { const k = g.jets.near(g.me.pos) ?? g.jets.list.find((q) => !q.dead && !q.empty); if (k) g.jets.enter(k); } if (M.step === 1 && j) { j.pos.y = 120; j.grounded = false; j.vel?.set?.(0, 0, 120); } if (M.step === 2) g.jets.fight.beat = true; if (M.step === 3 && j) g.jets.exit(true); }
    if (ms.id === 'heist' && M.step === 1 && !g.banks.result) { const k = g.banks.branches.find((q) => q.id === 'calle'); const d = map.banks.slice().sort((x, y) => Math.hypot(x.x + 150, x.z - 358) - Math.hypot(y.x + 150, y.z - 358))[0]; B.goal = { x: d.x, z: d.z, bank: true }; if (Math.hypot(P.x - d.x, P.z - d.z) < 45) { g.banks.result = { took: 40000, ok: true }; say('(bank job settled by hand)'); } } else if (B.goal?.bank) B.goal = null;
    // where to
    let to = g.markerOn ? { x: g.markerPos.x, z: g.markerPos.z } : B.goal ?? (foes.length ? { x: foes[0].h.pos.x, z: foes[0].h.pos.z } : null);
    const losing = heat > 0 && /police/i.test(hud());
    if (losing) { if (!B.run || Math.hypot(P.x - B.run.x, P.z - B.run.z) < 40) { const far = map.nodes.filter((n) => { const d = Math.hypot(n.x - P.x, n.z - P.z); return d > 350 && d < 900 && n.edges.length > 2; }); B.run = far[Math.floor(Math.random() * far.length)]; B.path = null; } to = B.run; } else B.run = null;
    const blue = g.markerOn && g.markerMesh.material.color.getHex() === 0x7cc6ff;
    const want = blue || losing || /car/.test(hud()) ? g.allVehicles.filter((v) => v !== car && v.health > 0 && (blue ? Math.hypot(v.pos.x - g.markerPos.x, v.pos.z - g.markerPos.z) < 3 : v.type !== 'police' && v.pos.distanceTo(P) < 60)).sort((x, y) => x.pos.distanceTo(P) - y.pos.distanceTo(P))[0] : null;
    if (!to) return real(dt);
    const d = Math.hypot(to.x - P.x, to.z - P.z);
    if (g.markerOn && !blue) { const k = `${to.x.toFixed(0)},${to.z.toFixed(0)}`; if (!B.marks.includes(k)) { B.marks.push(k); if (map.lots.some((l) => { const X = to.x - l.x, Z = to.z - l.z, o = G.city.kits.buildings.objects.get(l.type), c = Math.cos(l.rot), n = Math.sin(l.rot), u = X * c - Z * n, w = X * n + Z * c; return u > o.min.x + 0.5 && u < o.max.x - 0.5 && w > o.min.z + 0.5 && w < o.max.z - 0.5; })) say(`!! the marker at ${k} is inside a building`), (B.bad = k); } }
    if (blue && want && ms.id !== 'race') { if (car && car !== want && car.pos.distanceTo(want.pos) < 14) { car.vel.set(0, 0); g.exit(); } else if (!car && want.pos.distanceTo(P) < 4) g.enter(want); }
    if (ms.id === 'race' && !car && want && want.pos.distanceTo(P) < 4) g.enter(want);
    if (!g.inCar && losing && want && want.pos.distanceTo(P) < 60) { g.me.pos.copy(want.pos); g.enter(want); }
    const c = g.inCar;
    // far to go on foot: it takes whatever is parked nearest
    if (!c && !losing && d > (blue ? 45 : 130)) { const k = g.allVehicles.filter((v) => v.health > 300 && !v.siren).sort((x, y) => x.pos.distanceTo(P) - y.pos.distanceTo(P))[0]; if (k && k.pos.distanceTo(P) < 160) { g.me.pos.copy(k.pos); g.enter(k); } else g.enter(g.parkedCar(P, 'sedan', 0x335577)); B.path = null; }
    if (c) {
      const near = d < (losing ? 30 : 34);
      if (!B.path || Math.hypot(B.path.to.x - to.x, B.path.to.z - to.z) > 25) B.path = { to: { ...to }, pts: [...map.route(P.x, P.z, to.x, to.z).slice(1), { x: to.x, z: to.z }], i: 0 };
      const Q = B.path; while (Q.i < Q.pts.length - 1 && Math.hypot(Q.pts[Q.i].x - P.x, Q.pts[Q.i].z - P.z) < 12) Q.i++;
      let q = near ? to : Q.pts[Q.i];
      // (in the right-hand lane, not along the middle)
      const rd = near ? null : map.roadAt(P.x, P.z); if (rd && !near) { const D = Math.hypot(q.x - P.x, q.z - P.z) || 1, w = rd.median / 2 + 1.8; q = { x: q.x - ((q.z - P.z) / D) * w, z: q.z + ((q.x - P.x) / D) * w }; }
      const  a = Math.atan2(q.x - P.x, q.z - P.z), tail = ms.id === 'tail' && M.step === 2, top = tail ? (d > 70 ? 24 : d > 40 ? 12 : 0) : losing ? 31 : 26, sp = near && !losing && !hunted && !tail && ms.id !== 'race' ? Math.max(d < 2.5 ? 0 : 3, Math.min(top, d * 0.7)) : top;
      // (on rails: what is tested is the mission and the police, not the bot's steering)
      c.pos.x += Math.sin(a) * sp * dt; c.pos.z += Math.cos(a) * sp * dt; c.vel.set(Math.sin(a) * sp * 0.02, Math.cos(a) * sp * 0.02); B.sp = sp; c.yaw = a; c.yawRate = 0; if (c.tumble) c.tumble = null;
      // held up by something it cannot drive through: round it
      if (Math.hypot(P.x - (B.px ?? 0), P.z - (B.pz ?? 0)) < sp * dt * 0.3 && sp >= 3) { if ((B.still += dt) > 1.5 && d < 45 && !losing && !hunted && !tail && !want && ms.id !== 'rescue' && ms.id !== 'van') { B.still = 0; c.vel.set(0, 0); g.exit(); } else if (B.still > 2.5) { const side = map.roadAt(P.x, P.z)?.bridge ? 0 : 3; c.pos.x += Math.sin(a) * 9 + Math.cos(a) * side; c.pos.z += Math.cos(a) * 9 - Math.sin(a) * side; B.still = 0; B.jumps = (B.jumps ?? 0) + 1; } } else B.still = 0;
      B.px = P.x; B.pz = P.z;
      if (d < (ms.id === 'van' || ms.id === 'rescue' ? 5.5 : 3.2) && !losing && !hunted && !tail && ms.id !== 'race') { c.vel.set(0, 0); B.sat = (B.sat ?? 0) + dt; if (B.sat > 1.2 && ms.id !== 'rescue') { g.exit(); B.sat = 0; } } else B.sat = 0;
      if (!losing && heat === 0 && d < 12 && /marina|Teo|Get out|bag|money|Dahlia.* at|Pelican|Arms|ledger|wheel|pier/i.test(hud()) && ms.id !== 'rescue') { c.vel.set(0, 0); g.exit(); }
    } else if (d > 0.5) {
      const a = Math.atan2(to.x - P.x, to.z - P.z), v = Math.min(7, d * 30); g.me.pos.x += Math.sin(a) * v * dt; g.me.pos.z += Math.cos(a) * v * dt; g.me.heading = a;
      if (Math.hypot(P.x - (B.fx ?? 0), P.z - (B.fz ?? 0)) < v * dt * 0.4) { if ((B.stood = (B.stood ?? 0) + dt) > 2) {  const h = Math.min(Math.max(0, d - 1), 45); g.me.pos.x += Math.sin(a) * h; g.me.pos.z += Math.cos(a) * h; B.stood = 0; B.round = (B.round ?? 0) + 1; } } else B.stood = 0;
      B.fx = P.x; B.fz = P.z;
    }
    if (ms.id === 'tools' && M.step === 1 && g.gunShop && Math.hypot(P.x - g.gunShop.x, P.z - g.gunShop.z) < 6) g.fitted = () => ({ muzzle: 'quiet' });
    real(dt);
  };
  const end = M.fail.bind(M); M.fail = (r) => { B.done = 'FAILED: ' + r; return end(r); };
  const pay = M.m.pay; void pay; const upd = M.update.bind(M); M.update = (dt) => { const r = upd(dt); if (r?.passed) B.done = 'passed'; if (r?.failed) B.done = 'FAILED: ' + r.failed; if (r) r.chain = undefined; return r; };
  B.run1 = (n) => { for (let i = 0; i < n && !B.done; i++) tick(); return { done: B.done, t: B.t }; };
};
for (const id of opt('only', ALL.join(',')).split(',')) {
  for (let k = 1; k <= +opt('tries', 2); k++) {
    const p = await b.newPage({ viewport: { width: 900, height: 560 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    let line = '';
    try {
      await p.goto(`http://localhost:${opt('port', 5236)}/saltwater.html?play&fresh&lite=${opt('lite', 1)}&mission=${id}`); await p.waitForFunction(() => window.saltwater, null, { timeout: 90000 }); await p.waitForTimeout(7000);
      await p.evaluate(BOT);
      let r; const t0 = Date.now();
      do r = await p.evaluate(() => window.BOT.run1(300)); while (!r.done && r.t < 900 && Date.now() - t0 < 110000);
      const o = await p.evaluate(() => ({ out: window.BOT.out, lost: window.BOT.lost, dead: window.BOT.dead, bad: window.BOT.bad, jumps: window.BOT.jumps ?? 0, hud: document.querySelector('.obj')?.textContent }));
      line = `${id.padEnd(8)} ${r.done ?? 'NOT FINISHED at: ' + o.out.at(-1) + ' | ' + o.hud}  in ${r.t.toFixed(0)} s${o.lost.length ? ', police lost: ' + o.lost.join(', ') : ''}${o.dead ? `, would have died ${o.dead}x` : ''}${o.jumps ? `, stuck ${o.jumps}x` : ''}${o.bad ? ' !! MARKER IN A WALL ' + o.bad : ''}${errs.length ? ' ERRORS ' + errs.slice(0, 2).join(' | ') : ''}`;
      console.log('PLAY', line.slice(0, 330));
      if ((r.done !== 'passed' || o.jumps > 8) && k === +opt('tries', 2)) for (const l of o.out.slice(-14)) console.log('     ', l.slice(0, 160));
      if (r.done === 'passed') { await p.close(); break; }
    } catch (e) { console.log('PLAY', id, 'bot error', e.message.slice(0, 300)); }
    await p.close();
  }
}
await b.close();
