import { GUNS } from './kit.ts';
import type { Foe, Sim } from './sim.ts';
import type { V3 } from './space.ts';

/**
 * How the crew think. They walk their rounds till they see or hear something; then the word goes round. Each picks something
 * to get behind, puts his head out to shoot, ducks, and moves up or round the side when he has been there long enough. Only a
 * few at a time shoot to hit: the rest keep your head down.
 */
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k, flat = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z);
export class Mind {
  private readonly g: Sim; private aimT = 0; private n = 0; private sharp = new Set<number>(); private still = 0; private readonly was = { x: 0, y: 0, z: 0 };
  constructor(g: Sim) { this.g = g; }
  /** he knows. The others hear of it from him, a moment later */
  rouse(f: Foe, tell = true) { if (f.mode === 'fight') return; f.mode = 'fight'; f.walk = null; f.think = 0.15 + this.g.rnd() * 0.35; f.cool = 0.5 + this.g.rnd() * 0.5; if (tell) { f.loud = true; this.g.ev.push({ e: 'spot', id: f.id }); } }
  step(dt: number) {
    const g = this.g, p = g.p; if (dt <= 0) return; if ((this.aimT -= dt) < 0) { this.aimT = 0.3; g.ways.aim(p); this.pick(); }
    if (Math.hypot(p.x - this.was.x, p.z - this.was.z) > 3.2) { this.still = 0; Object.assign(this.was, { x: p.x, y: p.y, z: p.z }); } else this.still += dt;
    for (const f of g.foes) if (f.alive) { this.one(f, dt); if (f.loud) { f.loud = false; for (const q of g.foes) if (q.mode === 'calm' && flat(q, f) < 26 && Math.abs(q.y - f.y) < 7) this.rouse(q, false); } }
  }
  /** how taken a place is: by those close to it, and by those who already have you from that side */
  private crowd(a: V3, f: Foe) {
    const g = this.g, p = g.p, side = Math.atan2(a.x - p.x, a.z - p.z); let n = 0;
    for (const o of g.foes) { if (o === f || !o.alive) continue; const q = o.path.length && o.goal ? o.goal : o, l = flat(q, a) + Math.abs(q.y - a.y) * 1.2; if (l < 11) n += (1 - l / 11) ** 1.5 * 11; if (o.mode !== 'fight') continue; const s = Math.atan2(q.x - p.x, q.z - p.z), off = Math.abs(Math.atan2(Math.sin(s - side), Math.cos(s - side))); if (off < 0.8) n += (1 - off / 0.8) * 3.2; }
    return n;
  }
  /** who shoots to hit just now: the nearest who can see */
  private pick() { const g = this.g; this.sharp = new Set(g.foes.filter((f) => f.alive && f.mode === 'fight' && f.sees).sort((a, b) => flat(a, g.p) + (a.kind === 'captain' ? -20 : 0) - flat(b, g.p)).slice(0, g.mission === g.siege ? Math.min(g.h.few, 1 + Math.floor(g.siege.wave / 3)) : g.h.few).map((f) => f.id)); }
  private eye(f: Foe): V3 { return { x: f.x, y: f.y + (1.58 - f.low * 0.56) * f.k.size, z: f.z }; }
  private one(f: Foe, dt: number) {
    const g = this.g, p = g.p, e = this.eye(f), pe = g.eye(), d = flat(f, p), dead = g.phase !== 'play';
    if ((this.n++ & 3) === 0 || f.wind > 0 || f.left > 0) f.sees = !dead && d < 130 && (g.s.clear(e, pe) || g.s.clear(e, { x: p.x, y: p.y + p.h * 0.5, z: p.z })); f.seenT = f.sees ? f.seenT + dt : Math.max(0, f.seenT - dt * 2); f.lostT = f.sees ? 0 : f.lostT + dt; f.stag = Math.max(0, f.stag - dt); f.cool -= dt;
    if (f.mode === 'calm') this.calm(f, dt, d, pe); else if (f.stag <= 0) this.fight(f, dt, d, pe, e);
    this.walk(f, dt);
  }
  // ---- nothing wrong yet
  private calm(f: Foe, dt: number, d: number, pe: V3) {
    const g = this.g, p = g.p, to = Math.atan2(-(p.x - f.x), -(p.z - f.z)), off = Math.abs(Math.atan2(Math.sin(to - f.yaw), Math.cos(to - f.yaw)));
    if (f.sees && ((off < 1.05 && d < 34) || d < 2.2)) f.know += dt * (d < 6 ? 3.2 : 1.7 - d / 30) * (p.low > 0.5 ? 0.5 : 1) * (Math.hypot(p.vx, p.vz) > 5.5 ? 1.7 : 1); else f.know = Math.max(0, f.know - dt * 0.35);
    for (const n of g.noise) if (Math.hypot(n.at.x - f.x, (n.at.y - f.y) * 1.5, n.at.z - f.z) < n.r) f.know = Math.max(f.know, n.r > 20 ? 1 : f.know + 0.6);
    if (d < 5 && Math.hypot(p.vx, p.vz) > 6 && Math.abs(p.y - f.y) < 2) f.know += dt * 1.2; if (f.know >= 1) return this.rouse(f); void pe;
    if (f.walk && !f.path.length) { f.cool -= 0; if (f.cool < 0) { f.walkN = (f.walkN + 1) % f.walk.length; this.send(f, f.walk[f.walkN]); f.cool = 3 + g.rnd() * 3; } }
    f.speed = 1.35; if (f.know > 0.35) { f.yaw = turn(f.yaw, to, 1 - Math.exp(-dt * 3)); f.path.length = 0; }
  }
  private send(f: Foe, to: V3) { const w = this.g.ways.path(f, to); f.path = w ?? []; f.at = f.path.length > 1 ? 1 : 0; f.goal = to; return !!w; }
  // ---- something very wrong
  private fight(f: Foe, dt: number, d: number, pe: V3, e: V3) {
    const g = this.g, p = g.p, k = f.k, G = GUNS[f.gun], moving = f.path.length > 0; f.speed = k.speed; f.think -= dt; f.peek -= dt; f.pinned = Math.max(0, f.pinned - dt); f.dodge -= dt;
    // ---- a grenade of yours at his feet: most see it, and get away from it
    if (f.dodge <= 0 && f.kind !== 'heavy' && g.nades.length) { const n = g.nades.find((q) => q.mine && Math.hypot(q.x - f.x, (q.y - f.y) * 1.5, q.z - f.z) < 4.8 && Math.hypot(q.vx, q.vz) < 7); if (n) { f.dodge = 2.6; if (g.rnd() < 0.7) { let best: V3 | null = null, bs = 0; const a = g.ways.around(f, 8, 1.5); for (let q = 0; q < 14 && a.length; q++) { const w = g.ways.at[a[Math.floor(g.rnd() * a.length)]], s = flat(w, n) - flat(w, f) * 0.35; if (s > bs) { bs = s; best = w; } } if (best && this.send(f, best)) { f.cover = false; f.think = 1.5; f.left = 0; f.wind = 0; } } } }
    if (f.dodge > 1.2 && moving) f.speed *= 1.3;
    // ---- an empty gun: down behind something till it is full
    if (f.fill > 0) { f.fill -= dt; f.left = 0; f.wind = 0; if (f.fill <= 0) { f.mag = G.mag; f.cool = 0.3; } }
    // ---- where to be
    if (f.think <= 0) {
      f.think = 1.6 + g.rnd() * 1.8;
      if (f.kind === 'sniper') { if (f.post && flat(f, f.post) > 1) this.send(f, f.post); }
      else if (f.kind === 'rusher' || f.kind === 'breacher' || f.kind === 'heavy') { const near = f.kind === 'breacher' ? 4.5 : f.kind === 'rusher' ? 7 : 13; if (!f.sees || d > near) this.close(f); else { f.path.length = 0; if (f.kind === 'rusher' || this.packed(f)) this.round(f); } f.think = f.kind === 'heavy' ? 1.4 : 0.55 + g.rnd() * 0.5; }
      else if (!moving && p.reload > 0.8 && d < 26 && d > 9 && f.fill <= 0 && f.pinned <= 0 && g.rnd() < 0.3) { f.via = null; this.close(f); f.think = 1.2; }
      else if (!moving) { f.turns++; if (this.packed(f)) f.turns = 9; if (!f.cover || f.turns > 2 + g.rnd() * 3 || (f.lostT > 4 && f.cover)) { f.turns = 0; if (!this.hide(f)) this.close(f); } }
    }
    if (!moving && f.cover) { if (f.peek <= 0 && f.left <= 0 && f.wind <= 0) { f.duck = !f.duck; f.peek = f.duck ? 0.6 + g.rnd() * 1.1 : 1.5 + g.rnd() * 1.2; } if ((f.pinned > 0.35 || f.fill > 0) && f.kind !== 'captain') { if (!f.duck && f.left > 0) f.left = 1; f.duck = true; f.peek = Math.max(f.peek, 0.35); } } else f.duck = false;
    // ---- a grenade, for somebody who will not move
    f.nadeT -= dt; if (f.nadeT < 0 && f.kind !== 'sniper' && this.still > 5 && d > 8 && d < 26 && f.lostT < 6 && g.nades.filter((n) => !n.mine).length < 1 && g.hard > 0) { f.nadeT = 14 + g.rnd() * 10; this.still = 1; const T = 0.95 + d * 0.025, o = { x: f.x, y: f.y + 1.6, z: f.z }; g.nades.push({ id: -Math.floor(g.t * 1000), ...o, vx: (p.x - o.x) / T, vy: (p.y - o.y) / T + 0.5 * 13 * T, vz: (p.z - o.z) / T, t: T + 1.9, mine: false }); g.ev.push({ e: 'foenade', at: o }); f.cool = 1; }
    // ---- which way to look, and shooting
    const px = p.x + p.vx * 0.06, pz = p.z + p.vz * 0.06; if (f.sees) { const a = 1 - Math.exp(-dt * 7); f.aim.x += (px - f.aim.x) * a; f.aim.y += (p.y + 1.05 - p.low * 0.35 - f.aim.y) * a; f.aim.z += (pz - f.aim.z) * a; }
    const run = moving && !(f.sees && d < 24 && f.kind !== 'rifle'); const look = run && f.path[f.at] ? Math.atan2(-(f.path[f.at].x - f.x), -(f.path[f.at].z - f.z)) : Math.atan2(-(f.aim.x - f.x), -(f.aim.z - f.z)); f.yaw = turn(f.yaw, look, 1 - Math.exp(-dt * (run ? 9 : 11))); f.pitch += ((run ? 0 : Math.atan2(f.aim.y - e.y, Math.max(1, flat(f.aim, f)))) - f.pitch) * (1 - Math.exp(-dt * 10));
    const on = Math.abs(Math.atan2(Math.sin(look - f.yaw), Math.cos(look - f.yaw))) < 0.2;
    if (f.left > 0) { f.cool -= 0; if (f.cool <= 0) { if (f.low > 0.7 && !f.sees) f.left = 0; else { this.shoot(f, d, pe); f.left--; if (--f.mag <= 0) { f.left = 0; f.fill = Math.min(2.6, G.reload) * (0.9 + g.rnd() * 0.3); if (!f.cover && f.kind === 'rifle' && !moving) f.think = 0; } f.cool = f.left > 0 ? Math.max(G.rate, 0.085) : k.gap * (0.8 + g.rnd() * 0.6); } } return; }
    if (f.wind > 0) { f.wind -= dt; f.glint = f.kind === 'sniper' ? Math.min(1, 1.2 - f.wind / k.wind) : 0; if (!f.sees && f.kind !== 'sniper' && f.lostT > 3.2) { f.wind = 0; return; } if (f.wind <= 0) { f.left = f.kind === 'rifle' ? 2 + Math.floor(g.rnd() * 4) : k.burst; f.cool = 0; f.glint = 0; } return; }
    const blind = !f.sees && f.lostT > 0.3 && f.lostT < 2.8 && f.cover && !f.duck && (f.id + Math.floor(g.t / 3)) % 3 === 0 && f.kind !== 'sniper';   // (you are behind that, somewhere)
    if (f.fill <= 0 && (f.sees || blind) && f.cool <= 0 && !run && on && !f.duck && d < (f.kind === 'breacher' ? 17 : 120) && g.phase === 'play') f.wind = k.wind * (0.8 + g.rnd() * 0.4) * (f.seenT < 0.6 ? 1.35 : 1) * (g.hard > 1 ? 0.8 : 1); else f.glint = 0;
  }
  private shoot(f: Foe, d: number, pe: V3) {
    const g = this.g, p = g.p, k = f.k, G = GUNS[f.gun], o = { x: f.x - Math.sin(f.yaw) * 0.55, y: f.y + (1.45 - f.low * 0.56) * k.size, z: f.z - Math.cos(f.yaw) * 0.55 }, sharp = this.sharp.has(f.id), v = Math.hypot(p.vx, p.vz); let hit = 0; const to: V3[] = [];
    // (how wide: farther off and faster is harder; the first of a burst goes wide to say where it came from)
    const warn = f.kind === 'sniper' && !f.warned && g.hard < 3; if (warn) f.warned = true; const wide = (warn ? 9 : 1) * k.wide * 1.2 * g.h.aim * (0.5 + d / 28) * (1 + v * 0.1 + (p.slide > 0 ? 0.8 : 0)) * (sharp ? 1 : 2.6) * (f.seenT < 0.9 ? 2.2 : 1) * (f.path.length ? 1.5 : 1) * (1 - p.low * -0.25);
    for (let n = 0; n < G.pellets; n++) {
      const r = wide * Math.sqrt(g.rnd()), a = g.rnd() * 6.283, t = { x: f.aim.x + Math.cos(a) * r * Math.cos(f.yaw), y: f.aim.y + Math.sin(a) * r * 0.75, z: f.aim.z - Math.cos(a) * r * Math.sin(f.yaw) }, l = Math.hypot(t.x - o.x, t.y - o.y, t.z - o.z), q = { x: (t.x - o.x) / l, y: (t.y - o.y) / l, z: (t.z - o.z) / l };
      const h = g.s.ray(o, q, 140), far = h ? h.t : 140, tx = (p.x - o.x) * q.x + (p.y + p.h * 0.5 - o.y) * q.y + (p.z - o.z) * q.z, off = Math.hypot(o.x + q.x * tx - p.x, o.z + q.z * tx - p.z), y = o.y + q.y * tx;
      if (tx > 0 && tx < far && off < 0.34 && y > p.y && y < p.y + p.h + 0.05) { hit++; to.push({ x: o.x + q.x * tx, y, z: o.z + q.z * tx }); } else { to.push({ x: o.x + q.x * far, y: o.y + q.y * far, z: o.z + q.z * far }); if (h) { if (h.s.pane >= 0) g.smash(h.s.pane, h, q); else if (n < 3) g.ev.push({ e: 'mark', at: h, n: h.n, m: h.s.m }); } if (tx > 0 && tx < far && off < 2.2 && Math.abs(y - pe.y) < 1.8) g.ev.push({ e: 'whip', at: { x: o.x + q.x * tx, y, z: o.z + q.z * tx } }); }
    }
    g.ev.push({ e: 'shot', mine: false, id: f.id, gun: f.gun, from: o, to }); if (hit) g.hurt(k.dmg * hit * (f.kind === 'breacher' ? Math.max(0.25, 1.15 - d / 16) : 1), { x: f.x, y: f.y, z: f.z });
  }
  /** go at them: first round by a side nobody else has, then in. Each stops at a distance of his own */
  private close(f: Foe) {
    const g = this.g, W = g.ways, p = g.p; f.cover = false; const d = flat(f, p);
    if (f.via && (flat(f, f.via) < 2.5 || d < 7)) f.via = null;
    if (f.via === undefined && d > 9) { // (once for each: where to come in from)
      let best = -1, bs = -1e9; const all = W.around(p, 19, 3.5); for (let q = 0; q < 26 && all.length; q++) { const n = all[Math.floor(g.rnd() * all.length)], a = W.at[n], l = flat(a, p); if (W.far[n] > 1e8 || l < 8) continue; const s = -this.crowd(a, f) * 1.5 - flat(a, f) * 0.22 + g.rnd() * 3; if (s > bs) { bs = s; best = n; } }
      f.via = best < 0 ? null : W.at[best];
    }
    if (f.via && f.path.length && f.goal === f.via) return; if (f.via) { if (this.send(f, f.via)) return; f.via = null; }
    const w = W.path(f, p); if (!w || w.length < 2) { if (!w && f.lostT > 14) { f.alive = false; g.mission.killed(f); } return; }   // (nobody left behind where nobody can get)
    const near = f.kind === 'heavy' ? 11 : f.kind === 'rifle' ? 8 + (f.id % 4) * 3 : 3 + (f.id % 3) * 2; f.path = w.slice(0, Math.max(2, Math.min(w.length - near, 14))); f.at = 1; f.goal = f.path[f.path.length - 1];
  }
  /** round about, to where there is most room */
  private round(f: Foe) { const g = this.g, a = g.ways.around(f, 7, 1.2); let best: V3 | null = null, bs = -1e9; for (let n = 0; n < 8 && a.length; n++) { const w = g.ways.at[a[Math.floor(g.rnd() * a.length)]]; if (flat(w, g.p) < 3) continue; const s = -this.crowd(w, f) + g.rnd() * 3; if (s > bs) { bs = s; best = w; } } if (best) this.send(f, best); }
  /** something to get behind: out of sight when down, and with a line on you when up */
  private hide(f: Foe): boolean {
    const g = this.g, W = g.ways, pe = g.eye(), all = W.around(f, f.turns || f.cover ? 16 : 24, 4); if (!all.length) return false; let best = -1, bs = -1e9, crouch = true; const want = f.kind === 'captain' ? 13 : f.like;
    for (let q = 0; q < 64; q++) {
      const n = all[Math.floor(g.rnd() * all.length)], a = W.at[n]; if (W.far[n] > 1e8) continue; const d = flat(a, g.p); if (d < 6 || d > 46 || (f.post && flat(a, f.post) > f.roam)) continue;
      if (g.foes.some((o) => o !== f && o.alive && ((flat(o, a) < 4.2 && Math.abs(o.y - a.y) < 2) || (o.goal && (o.cover || o.path.length) && flat(o.goal, a) < 4.2)))) continue; if (g.s.clear({ x: a.x, y: a.y + 0.85, z: a.z }, pe)) continue; if (!g.s.clear({ x: a.x, y: a.y + 1.5, z: a.z }, pe)) continue;
      // (not all from the one side, nor all behind the one box)
      const s = -flat(a, f) * 0.34 - Math.abs(d - want) * 0.5 - this.crowd(a, f) + (a.y > g.p.y + 1 ? 2 : 0) + g.rnd() * 2.5; if (s > bs) { bs = s; best = n; crouch = true; }
    }
    if (best < 0) return false; void crouch; if (!this.send(f, W.at[best])) return false; f.cover = true; f.duck = false; f.peek = 0.4; return true;
  }
  /** somebody too near? the later of the two moves off */
  private packed(f: Foe) { return this.g.foes.some((o) => o !== f && o.alive && o.id < f.id && flat(o, f) < 3.6 && Math.abs(o.y - f.y) < 1.5); }
  // ---- their feet
  private walk(f: Foe, dt: number) {
    const g = this.g; let x = 0, z = 0; const t = f.path[f.at];
    if (t && f.stag <= 0.12) { const dx = t.x - f.x, dz = t.z - f.z, l = Math.hypot(dx, dz); if (l < 0.32 && Math.abs(t.y - f.y) < 1.5) { if (++f.at >= f.path.length) f.path.length = 0; } else { const held = g.foes.some((o) => o !== f && o.alive && o.path.length && o.id < f.id && flat(o, f) < 3 && (o.x - f.x) * dx + (o.z - f.z) * dz > 0 && Math.abs(o.y - f.y) < 1.2), v = held ? f.speed * 0.5 : f.mode === 'calm' ? f.speed : f.left > 0 || f.wind > 0 ? f.speed * 0.45 : f.speed; x = (dx / l) * v; z = (dz / l) * v; } if (Math.hypot(f.x - f.last.x, f.z - f.last.z) < 0.02 * dt * 60 * 0.3) { f.stuck += dt; if (f.stuck > 0.9) { f.stuck = 0; f.path.length = 0; f.cover = false; f.think = 0; } } else f.stuck = 0; }
    for (const o of g.foes) if (o !== f && o.alive) { const dx = f.x - o.x, dz = f.z - o.z, l = Math.hypot(dx, dz); if (l > 2.6 || l < 0.01 || Math.abs(f.y - o.y) > 1.2 || f.mode === 'calm') continue; const q = l < 1 ? 3 : f.path.length || !f.cover ? (1 - l / 2.6) * 3.4 : l < 2 ? 1 : 0; x += (dx / l) * q; z += (dz / l) * q; }
    f.last.x = f.x; f.last.z = f.z; const k = 1 - Math.exp(-dt * 11); f.vx += (x - f.vx) * k; f.vz += (z - f.vz) * k; f.vy = f.grounded ? -1 : f.vy - 14 * dt; g.s.move(f, dt, 0.42, true); const low = f.cover && !f.path.length && f.duck ? 1 : 0; f.low += (low - f.low) * (1 - Math.exp(-dt * 9));
    if (f.y < -30) { f.alive = false; }
  }
}
