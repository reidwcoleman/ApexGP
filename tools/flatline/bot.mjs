// a player of a given skill plays through, without a picture: node tools/flatline/bot.mjs [runs] [skill 0..1] [--waves 10]
import { Sim, idle } from '../../src/flatline/sim.ts';
import { GUNS, PULSE } from '../../src/flatline/kit.ts';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; }, max = +opt('waves', 10), easy = +opt('easy', 1), from = +opt('from', 0), twist = opt('twist', ''), secs = +opt('secs', 840), runs = +(a[0] ?? 10), skill = +(a[1] ?? 0.6);
const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const reached = Array(max + 1).fill(0), life = [], stats = { arrests: 0, restarts: 0, how: {}, perWave: [], hurt: {}, nan: 0, stuck: 0, tags: {} };
for (let n = 0; n < runs; n++) {
  const r = rng(n * 7919 + 13), s = new Sim(r), i = idle(); let see = 0, target = null, turnAt = 0, side = 1, waveAt = 0;
  s.easy = easy; s.start(from); if (from) { s.p.guns.carbine = { mag: 30, spare: 150 }; s.p.guns.shotgun = { mag: 6, spare: 30 }; s.p.max = 150; s.p.heart = 150; for (const k of ['cold', 'glass', 'hollow', 'lung', 'paddles', 'hands']) s.perks[k] = 1; }
  for (let f = 0; f < 60 * secs; f++) {
    const p = s.p, e = s.eye();
    Object.assign(i, { jump: false, dash: false, kick: false, reload: false, nade: false, slow: false, hook: false, fire: false, gun: null, next: 0 });
    if (twist && s.twist !== twist) { s.twist = twist; if (twist === 'gold') s.gold = 3; }
    if (s.phase === 'pick') { s.take(s.offer[Math.floor(r() * s.offer.length)]); }
    // whoever is nearest and in sight, after a moment to notice
    if (f % 6 === 0) { let best = null, l = 1e9; for (const q of s.foes) { const d = Math.hypot(q.x - p.x, q.z - p.z) + (q === target ? -4 : 0); if (q.alive && d < l && s.s.clear(e, { x: q.x, y: q.y + 1.3, z: q.z })) { l = d; best = q; } } if (best !== target) { target = best; see = 0.42 - 0.3 * skill; } }
    see -= 1 / 60;
    let go = null;
    if (target?.alive) {
      const d = Math.hypot(target.x - p.x, target.z - p.z), wob = (1 - skill) * 0.05 + 0.006, hx = target.x - e.x, hy = target.y + (r() < skill * 0.5 ? 1.6 : 1.2) * target.k.size - e.y, hz = target.z - e.z;
      const yaw = Math.atan2(-hx, -hz) + Math.sin(f * 0.13) * wob, pitch = Math.atan2(hy, d) + Math.cos(f * 0.17) * wob * 0.6, k = 1 - Math.exp(-(6 + 16 * skill) / 60);
      i.yaw += wrap(yaw - i.yaw) * k; i.pitch += (pitch - i.pitch) * k;
      const off = Math.abs(wrap(yaw - i.yaw)) + Math.abs(pitch - i.pitch), g = GUNS[p.held];
      i.fire = see < 0 && off < 0.03 + 0.4 / Math.max(1, d) && (g.auto || f % Math.ceil(9 - 4 * skill) === 0); i.aim = d > 14 && p.held !== 'shotgun';
      if (d < 2.4) i.kick = true;
      if (s.foes.some((q) => q.alive && q.dazed > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 6) && r() < 0.08 + skill * 0.2) { const q = s.foes.filter((q) => q.alive && q.dazed > 0).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; i.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z)); i.kick = true; }
      if (d > 7 && r() < 0.006 + 0.008 * skill) i.hook = true; i.hooking = true;
      if (--turnAt < 0) { turnAt = 30 + r() * 50; side = r() < 0.5 ? -1 : 1; }
      i.x = side; i.z = d > 12 ? -1 : d < 5 && target.kind !== 'suit' ? 1 : -0.2;
      if (s.shots.length > 3 && r() < 0.03 * skill) i.dash = true;
      if (p.nades > 0 && d > 7 && d < 16 && s.foes.filter((q) => Math.hypot(q.x - target.x, q.z - target.z) < 4).length > 2) i.nade = true;
      if (s.ship && s.ship.dead < 0 && p.guns.rocket) i.gun = null;
      if (p.rage > 60 && !p.slow && s.foes.length > 4 && skill > 0.4) i.slow = true;
      const own = Object.entries(p.guns).filter(([, v]) => v.mag + v.spare > 0).map(([k2]) => k2), like = d < 5 && p.guns.katana ? ['katana'] : d < 7 ? ['shotgun', 'smg', 'carbine', 'pistol'] : d < 22 ? (r() < 0.4 ? ['rocket', 'carbine', 'smg', 'pistol'] : ['carbine', 'smg', 'pistol']) : ['dmr', 'carbine', 'pistol'], best = like.find((k2) => own.includes(k2)); if (best && best !== p.held && f % 60 === 0) i.gun = best;
    } else if (s.ship && s.ship.dead < 0 && s.ship.t > 4) {
      const S = s.ship, x = S.x - e.x, y = S.y + 1.4 - e.y, z = S.z - e.z, yaw = Math.atan2(-x, -z), pitch = Math.atan2(y, Math.hypot(x, z)), k = 1 - Math.exp(-(6 + 16 * skill) / 60); i.yaw += wrap(yaw - i.yaw) * k; i.pitch += (pitch - i.pitch) * k; i.fire = Math.abs(wrap(yaw - i.yaw)) < 0.05 && f % 4 !== 0; if (--turnAt < 0) { turnAt = 40 + r() * 60; side = r() < 0.5 ? -1 : 1; } i.x = side; i.z = 0; if (f % 200 === 0) i.dash = true; if (r() < 0.004 * skill) i.hook = true; i.hooking = true; const own = Object.entries(p.guns).filter(([k2, v]) => v.mag + v.spare > 0 && k2 !== 'katana').map(([k2]) => k2), best = ['rocket', 'dmr', 'carbine', 'pistol'].find((q) => own.includes(q)); if (best && best !== p.held && f % 60 === 0) i.gun = best;
    } else {
      // towards the nearest of them
      let near = null, l = 1e9; for (const q of s.foes) { const d = Math.hypot(q.x - p.x, q.z - p.z, (q.y - p.y) * 3); if (d < l) { l = d; near = q; } }
      if (near) { // (its own way there, from their end)
        s.ways.botFar ??= Object.assign(Object.create(s.ways), { far: new Float32Array(s.ways.at.length) }); const w = s.ways.botFar; if (f % 20 === 0) w.aim(near); s.botAt ??= { node: -1 }; if (f % 90 === 0) s.botAt.node = -1; go = w.step(s.botAt, p); }
      if (go) { const yaw = Math.atan2(-(go.x - p.x), -(go.z - p.z)); i.yaw += wrap(yaw - i.yaw) * 0.25; i.pitch *= 0.9; i.x = 0; i.z = -1; } else { i.x = 0; i.z = 0; }
    }
    i.jump = r() < 0.012 * (0.5 + skill); i.jumpHeld = true; i.crouch = r() < 0.5 ? i.crouch : r() < 0.03;
    s.step(1 / 60, i);
    for (const v of s.ev) { if (v.e === 'arrest') stats.arrests++; if (v.e === 'restart') stats.restarts++; if (v.e === 'kill') { stats.how[v.how] = (stats.how[v.how] ?? 0) + 1; for (const t of v.tags) stats.tags[t] = (stats.tags[t] ?? 0) + 1; } if (v.e === 'hurt') { const q = v.from ? 'round' : 'fall'; stats.hurt[q] = (stats.hurt[q] ?? 0) + v.dmg; } if (v.e === 'clear') { (stats.perWave[v.n] ??= []).push(s.t - waveAt); } if (v.e === 'wave') { waveAt = s.t; } if (v.e === 'shipdown') (stats.ship ??= []).push(s.t - waveAt); if (v.e === 'twist') stats.twist = { ...stats.twist, [v.id]: (stats.twist?.[v.id] ?? 0) + 1 }; if (v.e === 'boost') stats.boost = (stats.boost ?? 0) + 1; }
    s.ev.length = 0;
    if (!Number.isFinite(p.x + p.y + p.z + p.heart) || s.foes.some((q) => !Number.isFinite(q.x + q.y + q.z))) { stats.nan++; break; }
    if (s.phase === 'fight' && s.t - waveAt > 240) { stats.stuck++; console.log('stuck', n, 'wave', s.wave, s.foes.map((q) => `${q.kind}@${q.x.toFixed(1)},${q.y.toFixed(1)},${q.z.toFixed(1)} ${q.way}`).join(' '), 'me', p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1)); break; }
    if (s.phase === 'dead' || s.wave >= max || (s.won && max <= 10)) break;
  }
  for (const k of ['shocks', 'hooks', 'back', 'kicks', 'falls', 'glass', 'blade', 'rockets']) stats.tally = { ...stats.tally, [k]: (stats.tally?.[k] ?? 0) + s.tally[k] / runs };
  const w = s.won ? max : s.wave; reached[Math.min(max, w)]++; life.push(s.t);
}
console.log(`skill ${skill} x${easy}${from ? ' from ' + (from + 1) : ''}: ended in wave`, reached.map((v, k) => (v ? `${k === max ? 'WON' : k + 1}:${v}` : '')).filter(Boolean).join(' '), '| minutes', (life.reduce((x, y) => x + y, 0) / runs / 60).toFixed(1));
console.log('  seconds a wave', stats.perWave.map((v) => Math.round(v.reduce((x, y) => x + y, 0) / v.length)).join(' '), `| arrests ${stats.arrests} restarted ${stats.restarts} | nan ${stats.nan} stuck ${stats.stuck}`);
console.log('  by', JSON.stringify(stats.how), 'lost to', JSON.stringify(Object.fromEntries(Object.entries(stats.hurt).map(([k, v]) => [k, Math.round(v / runs)]))));
console.log('  a run', JSON.stringify(Object.fromEntries(Object.entries(stats.tally).map(([k, v]) => [k, Math.round(v * 10) / 10]))), 'boosts', ((stats.boost ?? 0) / runs).toFixed(1), 'gunship down in', (stats.ship ?? []).map((v) => Math.round(v)).join(' '), 'twists', JSON.stringify(stats.twist ?? {}));
void PULSE; process.exit(stats.nan || stats.stuck ? 1 : 0);
