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
  /** who shoots to hit just now: the nearest who can see */
  private pick() { const g = this.g; this.sharp = new Set(g.foes.filter((f) => f.alive && f.mode === 'fight' && f.sees).sort((a, b) => flat(a, g.p) + (a.kind === 'captain' ? -20 : 0) - flat(b, g.p)).slice(0, g.h.few).map((f) => f.id)); }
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
    const g = this.g, p = g.p, k = f.k, G = GUNS[f.gun], moving = f.path.length > 0; f.speed = k.speed; f.think -= dt; f.peek -= dt;
    // ---- where to be
    if (f.think <= 0) {
      f.think = 1.6 + g.rnd() * 1.8;
      if (f.kind === 'sniper') { if (f.post && flat(f, f.post) > 1) this.send(f, f.post); }
      else if (f.kind === 'rusher' || f.kind === 'breacher' || f.kind === 'heavy') { const near = f.kind === 'breacher' ? 4.5 : f.kind === 'rusher' ? 7 : 13; if (!f.sees || d > near) this.close(f); else { f.path.length = 0; if (f.kind === 'rusher') this.round(f); } f.think = f.kind === 'heavy' ? 1.4 : 0.55 + g.rnd() * 0.5; }
      else if (!moving) { f.turns++; if (!f.cover || f.turns > 2 + g.rnd() * 3 || (f.lostT > 4 && f.cover)) { f.turns = 0; if (!this.hide(f)) this.close(f); } }
    }
    if (!moving && f.cover) { if (f.peek <= 0 && f.left <= 0 && f.wind <= 0) { f.duck = !f.duck; f.peek = f.duck ? 0.6 + g.rnd() * 1.1 : 1.5 + g.rnd() * 1.2; } } else f.duck = false;
    // ---- a grenade, for somebody who will not move
    f.nadeT -= dt; if (f.nadeT < 0 && f.kind !== 'sniper' && this.still > 5 && d > 8 && d < 26 && f.lostT < 6 && g.nades.filter((n) => !n.mine).length < 1 && g.hard > 0) { f.nadeT = 14 + g.rnd() * 10; this.still = 1; const T = 0.95 + d * 0.025, o = { x: f.x, y: f.y + 1.6, z: f.z }; g.nades.push({ id: -Math.floor(g.t * 1000), ...o, vx: (p.x - o.x) / T, vy: (p.y - o.y) / T + 0.5 * 13 * T, vz: (p.z - o.z) / T, t: T + 1.9, mine: false }); g.ev.push({ e: 'foenade', at: o }); f.cool = 1; }
    // ---- which way to look, and shooting
    const px = p.x + p.vx * 0.06, pz = p.z + p.vz * 0.06; if (f.sees) { const a = 1 - Math.exp(-dt * 7); f.aim.x += (px - f.aim.x) * a; f.aim.y += (p.y + 1.05 - p.low * 0.35 - f.aim.y) * a; f.aim.z += (pz - f.aim.z) * a; }
    const run = moving && !(f.sees && d < 24 && f.kind !== 'rifle'); const look = run && f.path[f.at] ? Math.atan2(-(f.path[f.at].x - f.x), -(f.path[f.at].z - f.z)) : Math.atan2(-(f.aim.x - f.x), -(f.aim.z - f.z)); f.yaw = turn(f.yaw, look, 1 - Math.exp(-dt * (run ? 9 : 11))); f.pitch += ((run ? 0 : Math.atan2(f.aim.y - e.y, Math.max(1, flat(f.aim, f)))) - f.pitch) * (1 - Math.exp(-dt * 10));
    const on = Math.abs(Math.atan2(Math.sin(look - f.yaw), Math.cos(look - f.yaw))) < 0.2;
    if (f.left > 0) { f.cool -= 0; if (f.cool <= 0) { if (f.low > 0.7 && !f.sees) f.left = 0; else { this.shoot(f, d, pe); f.left--; f.cool = f.left > 0 ? Math.max(G.rate, 0.085) : k.gap * (0.8 + g.rnd() * 0.6); } } return; }
    if (f.wind > 0) { f.wind -= dt; f.glint = f.kind === 'sniper' ? Math.min(1, 1.2 - f.wind / k.wind) : 0; if (!f.sees && f.kind !== 'sniper') { f.wind = 0; return; } if (f.wind <= 0) { f.left = f.kind === 'rifle' ? 2 + Math.floor(g.rnd() * 4) : k.burst; f.cool = 0; f.glint = 0; } return; }
    if (f.sees && f.cool <= 0 && !run && on && !f.duck && d < (f.kind === 'breacher' ? 17 : 120) && g.phase === 'play') f.wind = k.wind * (0.8 + g.rnd() * 0.4) * (f.seenT < 0.6 ? 1.35 : 1) * (g.hard > 1 ? 0.8 : 1); else f.glint = 0;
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
  /** go at them, by the shortest way */
  private close(f: Foe) { const g = this.g; f.cover = false; const w = g.ways.path(f, g.p); if (!w || w.length < 2) { if (!w && f.lostT > 14) { f.alive = false; g.mission.killed(f); } return; }   // (nobody left behind where nobody can get)
    const near = f.kind === 'heavy' ? 10 : f.kind === 'rifle' ? 9 : 3; f.path = w.slice(0, Math.max(2, Math.min(w.length - near, 14))); f.at = 1; }
  private round(f: Foe) { const g = this.g, a = g.ways.around(f, 5, 1.2), q = a[Math.floor(g.rnd() * a.length)]; if (q === undefined) return; const w = g.ways.at[q]; if (flat(w, g.p) > 3) this.send(f, w); }
  /** something to get behind: out of sight when down, and with a line on you when up */
  private hide(f: Foe): boolean {
    const g = this.g, W = g.ways, pe = g.eye(), all = W.around(f, 15, 4); if (!all.length) return false; let best = -1, bs = -1e9, crouch = true; const want = f.kind === 'captain' ? 13 : 17;
    for (let q = 0; q < 46; q++) {
      const n = all[Math.floor(g.rnd() * all.length)], a = W.at[n]; if (W.far[n] > 1e8) continue; const d = flat(a, g.p); if (d < 6 || d > 46 || (f.post && flat(a, f.post) > f.roam)) continue;
      if (g.foes.some((o) => o !== f && o.alive && (flat(o, a) < 1.8 || (o.goal && o.cover && flat(o.goal, a) < 1.6)))) continue; if (g.s.clear({ x: a.x, y: a.y + 0.85, z: a.z }, pe)) continue; if (!g.s.clear({ x: a.x, y: a.y + 1.5, z: a.z }, pe)) continue;
      // (not all from the one side)
      const side = Math.atan2(a.x - g.p.x, a.z - g.p.z); let crowd = 0; for (const o of g.foes) if (o !== f && o.alive && o.mode === 'fight') { const s = Math.atan2(o.x - g.p.x, o.z - g.p.z); crowd += Math.abs(Math.atan2(Math.sin(s - side), Math.cos(s - side))) < 0.35 ? 1 : 0; }
      const s = -flat(a, f) * 0.5 - Math.abs(d - want) * 0.55 - crowd * 1.6 + (a.y > g.p.y + 1 ? 2 : 0) + g.rnd() * 3; if (s > bs) { bs = s; best = n; crouch = true; }
    }
    if (best < 0) return false; void crouch; if (!this.send(f, W.at[best])) return false; f.cover = true; f.duck = false; f.peek = 0.4; return true;
  }
  // ---- their feet
  private walk(f: Foe, dt: number) {
    const g = this.g; let x = 0, z = 0; const t = f.path[f.at];
    if (t && f.stag <= 0.12) { const dx = t.x - f.x, dz = t.z - f.z, l = Math.hypot(dx, dz); if (l < 0.32 && Math.abs(t.y - f.y) < 1.5) { if (++f.at >= f.path.length) f.path.length = 0; } else { const v = f.mode === 'calm' ? f.speed : f.left > 0 || f.wind > 0 ? f.speed * 0.45 : f.speed; x = (dx / l) * v; z = (dz / l) * v; } if (Math.hypot(f.x - f.last.x, f.z - f.last.z) < 0.02 * dt * 60 * 0.3) { f.stuck += dt; if (f.stuck > 0.9) { f.stuck = 0; f.path.length = 0; f.cover = false; f.think = 0; } } else f.stuck = 0; }
    for (const o of g.foes) if (o !== f && o.alive) { const dx = f.x - o.x, dz = f.z - o.z, l = Math.hypot(dx, dz); if (l < 0.75 && l > 0.01 && Math.abs(f.y - o.y) < 1.2) { x += (dx / l) * 1.6; z += (dz / l) * 1.6; } }
    f.last.x = f.x; f.last.z = f.z; const k = 1 - Math.exp(-dt * 11); f.vx += (x - f.vx) * k; f.vz += (z - f.vz) * k; f.vy = f.grounded ? -1 : f.vy - 14 * dt; g.s.move(f, dt, 0.42, true); const low = f.cover && !f.path.length && f.duck ? 1 : 0; f.low += (low - f.low) * (1 - Math.exp(-dt * 9));
    if (f.y < -30) { f.alive = false; }
  }
}
