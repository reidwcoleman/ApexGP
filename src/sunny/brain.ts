import { LEVELS, PRIMARIES, SAYINGS, type GunId, type V3 } from './data.ts';
import { EYE, type Actor, type Input, type Match } from './match.ts';
import { CLIMB, HOP, type Spot } from './nav.ts';
/**
 * A bot, meant to be taken for somebody at a keyboard. It sees what is in front of it and hears shots near by; what it sees it knows a
 * moment late, and its hand has weight: it flicks, goes a little too far and comes back. It presses keys, so it runs eight ways and no
 * others. Everyone has habits of their own: some rush, some wait up high with a skewer, some cannot stop jumping.
 */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a: number, b: number, f: number) => a + (b - a) * f, lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** how far away each gun likes its egg to be */
const LIKES: Record<GunId, number> = { spudder: 11, mill: 6, popper: 3.6, skewer: 20, corker: 15, triple: 12, jammer: 10, snapper: 8 };
export type Kind = 'rusher' | 'roamer' | 'camper' | 'hopper' | 'sneak';
/** push: goes after what it has seen; hop: jumps about; calm: waits, looks round, lets others come; tidy: reloads when it need not */
const KINDS: Record<Kind, { n: number; push: number; hop: number; calm: number; tidy: number; guns: GunId[] }> = {
  rusher: { n: 3, push: 0.95, hop: 0.35, calm: 0.05, tidy: 0.4, guns: ['popper', 'mill', 'spudder', 'popper'] },
  roamer: { n: 4, push: 0.65, hop: 0.15, calm: 0.3, tidy: 0.7, guns: ['spudder', 'triple', 'corker', 'spudder', 'jammer'] },
  camper: { n: 2, push: 0.2, hop: 0.05, calm: 0.9, tidy: 0.9, guns: ['skewer', 'corker', 'skewer', 'triple'] },
  hopper: { n: 2, push: 0.75, hop: 0.9, calm: 0.1, tidy: 0.5, guns: ['mill', 'popper', 'corker', 'jammer'] },
  sneak: { n: 2, push: 0.45, hop: 0.08, calm: 0.55, tidy: 0.8, guns: ['triple', 'mill', 'spudder', 'skewer'] },
};
const BAG = (Object.keys(KINDS) as Kind[]).flatMap((k) => Array<Kind>(KINDS[k].n).fill(k));
/** what a bot can do at a given skill, 0 to 1 */
const able = (s: number) => ({ react: mix(0.62, 0.17, s), late: mix(0.24, 0.09, s), err: mix(0.095, 0.014, s ** 0.8), quick: mix(9, 21, s), top: mix(5.5, 15, s), guess: mix(0.25, 0.95, s), click: mix(0.36, 0.17, s) });
interface Step { s: Spot; how: number }
export class Brain {
  readonly kind: Kind; private readonly k: (typeof KINDS)[Kind];
  /** better or worse than the rest by this much, always */
  private readonly knack: number;
  private path: Step[] = []; private plan = 0; private foe: Actor | null = null; private on = 0; private last: V3 | null = null; private lastAt = -99; private look = 0;
  private strafe = 1; private lean = 0; private flip = 0; private hop = 0; private hopIn = 2; private stuck = 0; private was = { x: 0, z: 0 }; private wander = 0;
  private vy = 0; private vp = 0; private off = { x: 0, y: 0 }; private to = { x: 0, y: 0 }; private drift = 0; private seen: V3 = { x: 0, y: 0, z: 0 }; private sv = { x: 0, z: 0 }; private bias = { x: 0, y: 0 };
  private glance = { t: 0, yaw: 0, pitch: 0, for: 0 }; private burst = 0; private rest = 0; private spray = 0; private tossed = 6; private fill = 0; private hide = 0; private hold = 0; private still = 0.4; private lives = -1; private chat = 0; private will = -1; private easy = { t: 0, n: 0 };
  private readonly m: Match; private readonly a: Actor; /** always this good (for tests: a stand-in for a player) */ private readonly set: number;
  constructor(m: Match, a: Actor, set = -1) {
    this.m = m; this.a = a; this.set = set; this.kind = BAG[Math.floor(m.rnd() * BAG.length)]; this.k = KINDS[this.kind]; this.knack = (m.rnd() + m.rnd() - 1) * 0.2; this.look = m.rnd() * 0.3; this.plan = m.rnd() * 0.6; this.bias = { x: (m.rnd() - 0.5) * 0.12, y: (m.rnd() - 0.5) * 0.2 }; this.arm();
  }
  private arm() { const l = this.k.guns; this.a.next = l[Math.floor(this.m.rnd() * l.length)] ?? PRIMARIES[0]; if (this.a.state === 'out') this.a.gun = this.a.next; }
  /** how good it is just now, against this one: against people as good as they are themselves, as near as can be told */
  private skill(f: Actor | null) { if (this.set >= 0) return this.set; const m = this.m, L = LEVELS[m.level].skill; return lim((L >= 0 ? L : f ? (f.bot ? 0.42 : f.skill) : m.people()) + this.knack, 0, 1); }

  // ---- what it notices --------------------------------------------------------------------------------------------------------
  private sees(q: Actor) { const s = this.m.g.solid, e = this.m.eye(this.a); return s.sees(e, { x: q.x, y: q.y + 0.95, z: q.z }) || s.sees(e, { x: q.x, y: q.y + 0.35, z: q.z }); }
  private scan(s: number) {
    const { m, a } = this; let best: Actor | null = null, bs = 1e9;
    for (const q of m.actors) {
      if (!m.foes(a, q) || q.state !== 'egg' || q.safe > 0.3) continue;
      const d = Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z), had = q === this.foe, turn = Math.abs(wrap(Math.atan2(-(q.x - a.x), -(q.z - a.z)) - a.yaw));
      if (d > 58) continue;
      // (out of the corner of the eye, or a long way off, one can be missed)
      if (!had) { if (turn > 1.02) continue; const miss = (turn > 0.6 ? 0.45 : 0) + (d > 24 ? 0.35 : 0) + (q.y - a.y > 3 ? 0.2 : 0) - s * 0.3; if (miss > 0 && m.rnd() < miss) continue; }
      if (!this.sees(q)) continue;
      // nobody is set upon by everybody at once; the newer the player the fewer
      const crowd = q.bot || had ? 0 : Math.max(0, m.after(q) - Math.floor(q.skill * 5)) * 15;
      const w = d + crowd - (m.pan.by === q.id ? 5 : 0) - (had ? 7 : 0) - (q.id === a.by && m.time - a.hurtAt < 2 ? 8 : 0); if (w < bs) { bs = w; best = q; }
    }
    if (best !== this.foe) {
      if (best) { this.on = -able(s).react * (0.75 + m.rnd() * 0.5) * (this.lastAt > m.time - 1.5 ? 0.6 : 1); this.seen = { x: best.x, y: best.y, z: best.z }; this.sv = { x: 0, z: 0 }; this.flip = 0; this.hold = 0; }
      else if (this.foe) { this.spray = m.rnd() * 0.3; this.lost(); }
      this.foe = best; a.foe = best ? best.id : -1;
    }
    if (best) { this.last = { x: best.x, y: best.y, z: best.z }; this.lastAt = m.time; return; }
    // a shot from somewhere, or into oneself
    const by = m.actors[a.by]; if (by && by.state === 'egg' && m.time - a.hurtAt < 0.9 && m.time - a.hurtAt > able(s).react * 0.6) { this.last = { x: by.x + (m.rnd() - 0.5) * 3, y: by.y, z: by.z + (m.rnd() - 0.5) * 3 }; this.lastAt = m.time; this.turnTo(this.last, 0.9); return; }
    for (const n of m.noise) {
      const q = m.actors[n.id]; if (!q || !m.foes(a, q) || m.time - n.t > 0.5 || m.time - this.lastAt < 1.2 || m.time < this.deaf) continue;
      const d = Math.hypot(n.x - a.x, n.z - a.z) + Math.abs(n.y - a.y) * 2; if (d > 21 || m.rnd() > 0.5 - d * 0.018) continue;
      this.last = { x: n.x + (m.rnd() - 0.5) * d * 0.3, y: n.y, z: n.z + (m.rnd() - 0.5) * d * 0.3 }; this.lastAt = m.time; this.turnTo(this.last, 0.7 + m.rnd() * 0.6); if (m.rnd() < this.k.push * 0.7) this.plan = Math.min(this.plan, 0.25); break;
    }
  }
  /** it went out of sight: after it, or wait for it to come back, or round the other way */
  private lost() { const r = this.m.rnd(); this.plan = 0; if (r > this.k.push) { if (r < this.k.push + 0.35) { this.hold = 0.8 + this.m.rnd() * 1.6; this.path = []; } else this.last = null; } }
  private turnTo(p: V3, secs: number) { const a = this.a, x = p.x - a.x, z = p.z - a.z; this.glance = { t: secs, yaw: Math.atan2(-x, -z), pitch: Math.atan2(p.y - a.y, Math.max(2, Math.hypot(x, z))), for: 1.5 + this.m.rnd() * 2 }; }

  think(dt: number): Input {
    const { m, a } = this, i: Input = { mx: 0, mz: 0, jump: false, aim: false };
    if (a.deaths !== this.lives) { this.lives = a.deaths; this.foe = null; this.path = []; this.last = null; this.hide = this.hold = this.spray = 0; this.still = 0.1 + m.rnd() * 0.5; this.plan = 0; this.fill = 0; if (m.rnd() < 0.16) this.arm(); this.vy = this.vp = 0; }
    const s = this.skill(this.foe), T = able(s), g = m.gun(a);
    // (somebody who has only just started is missed a good deal, and given time to look round)
    if (this.foe && !this.foe.bot && this.set < 0 && LEVELS[m.level].skill < 0) { const k = Math.max(0, 0.2 - this.foe.skill) * 5; T.err *= 1 + k * 1.7; T.react *= 1 + k * 1.2; }
    if ((this.look -= dt) <= 0) { this.look = 0.11 + m.rnd() * 0.09; this.scan(s); }
    const f = this.foe && this.foe.state === 'egg' ? this.foe : null; if (!f) { this.foe = null; a.foe = -1; }
    if (f) this.on += dt;
    this.hide -= dt; this.hold -= dt; this.still -= dt; this.spray -= dt; this.rest -= dt;
    const d = f ? Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) : 99, sure = !!f && this.on > 0, low = a.hp < 42;
    if ((this.plan -= dt) <= 0 || (!this.path.length && !f && this.hold <= 0 && this.still <= 0)) this.choose(low, f, d);

    // ---- the feet
    let dir = this.still > 0 || this.hold > 0 ? null : this.follow(i, dt), keys = true;
    if (f && sure && !a.climb && this.hide <= 0) {
      const like = LIKES[g.id] * (this.k.push > 0.8 ? 0.7 : 1), near = d < like * 0.6, far = d > like * 1.6 || d > g.fade * 0.8, N = m.g.map.nests[m.nest.n], home = m.mode === 'nest' && Math.hypot(a.x - N.x, a.z - N.z) < 2.6 && Math.abs(a.y - N.y) < 1.2;
      if ((this.flip -= dt) <= 0) {
        this.flip = 0.22 + m.rnd() * 0.75; const r = m.rnd(); this.strafe = r < 0.46 ? -1 : r < 0.92 ? 1 : 0; this.lean = near ? -1 : far ? (m.rnd() < this.k.push ? 1 : 0) : m.rnd() < 0.3 ? 1 : 0;
        // (somebody with a long gun stands still to use it)
        if (g.id === 'skewer' && m.rnd() < 0.6) this.strafe = 0;
        if (m.rnd() < this.k.hop * 0.38) this.hop = 0.1;
      }
      if (!far || home || !dir || m.rnd() < 0) {
        const tx = (f.x - a.x) / (d || 1), tz = (f.z - a.z) / (d || 1), w = { x: -tz * this.strafe + tx * this.lean, z: tx * this.strafe + tz * this.lean };
        if (home) dir = { x: N.x - a.x + w.x * 1.4, z: N.z - a.z + w.z * 1.4 }; else if (!this.strafe && !this.lean) dir = null; else if (this.safe(w)) dir = w; else { this.strafe *= -1; const u = { x: -tz * this.strafe, z: tx * this.strafe }; dir = this.safe(u) ? u : null; keys = false; }
      }
    }
    // (nowhere to go from here, on top of something perhaps: off it, any way there is)
    if (!dir && !f && this.still <= 0 && this.hold <= 0 && !this.path.length) { if ((this.lostFor += dt) > 0.25) { const t = Math.floor(m.time * 1.4 + a.id) * 2.4; dir = { x: Math.cos(t), z: Math.sin(t) }; keys = false; if (this.lostFor > 0.8) i.jump = true; } } else this.lostFor = 0;
    // the same spot for too long, and not on purpose: shaken loose, and off somewhere else
    if (Math.hypot(a.x - this.spot.x, a.z - this.spot.z) > 1.7 || Math.abs(a.y - this.spot.y) > 1.2 || this.still > 0 || this.hold > 0) this.spot = { x: a.x, y: a.y, z: a.z, t: m.time };
    else if (m.time - this.spot.t > (f ? 5 : 2.6)) { this.spot.t = m.time; this.shake = 0.7; this.shakeTo = m.rnd() * 6.283; this.deaf = m.time + 5; this.last = null; this.path = []; this.wander = 0; this.away(); }
    if ((this.shake -= dt) > 0) { dir = { x: Math.cos(this.shakeTo), z: Math.sin(this.shakeTo) }; keys = false; if (this.shake < 0.45 && this.shake > 0.3) i.jump = true; }
    // a chilli at one's feet is walked away from, by those who see it
    for (const q of m.flying) if (q.what === 'chilli' && q.t > T.react && (q.id === a.id || m.foes(m.actors[q.id], a))) { const x = a.x - q.x, z = a.z - q.z, l = Math.hypot(x, z); if (l < 4.6 && Math.abs(q.y - a.y) < 2) { const w = { x: x / (l || 1), z: z / (l || 1) }; if (this.safe(w)) { dir = w; keys = false; } } }
    if (dir) this.steer(i, dir, keys && !a.climb && (this.path[0]?.s.edge ?? 0) < 0.6 && this.path[0]?.how !== HOP);
    if ((this.hopIn -= dt) <= 0) { this.hopIn = 1 + m.rnd() * (4.5 - this.k.hop * 3); if (dir && !f && !a.climb && m.rnd() < this.k.hop && (this.path[0]?.s.edge ?? 1) < 0.6 && (this.path[2]?.s.edge ?? 1) < 0.6) this.hop = 0.1; }

    // ---- the hand
    let yaw = a.yaw, pitch = 0, quick = 6.5, damp = 1;
    if ((this.drift -= dt) <= 0) { this.drift = 0.14 + m.rnd() * 0.26; const e = T.err * (f ? 0.6 + 1.1 * Math.exp(-Math.max(0, this.on) * 1.6) + Math.min(0.8, Math.hypot(f.vx, f.vz) * 0.06) + (a.ground ? 0 : 0.4) + (m.time - a.hurtAt < 0.4 ? 0.5 : 0) : 1); this.to = { x: (m.rnd() + m.rnd() - 1) * e * 1.5, y: (m.rnd() + m.rnd() - 1) * e * 1.1 }; }
    { const k = 1 - Math.exp(-dt * 7); this.off.x += (this.to.x - this.off.x) * k; this.off.y += (this.to.y - this.off.y) * k; }
    let gap = 9;
    if (f) {
      // where it was a moment ago, and where that means it ought to be by now
      const p = m.was(f, m.time - T.late), k = 1 - Math.exp(-dt * 9), nx = (p.x - this.seen.x) / dt, nz = (p.z - this.seen.z) / dt; if (Math.hypot(nx, nz) < 14) { this.sv.x += (nx - this.sv.x) * k; this.sv.z += (nz - this.sv.z) * k; } this.seen = { x: p.x, y: p.y, z: p.z };
      const lob = g.lob, ahead = T.late * T.guess + (lob ? (d / lob.v) * T.guess : 0), x = p.x + this.sv.x * ahead - a.x, z = p.z + this.sv.z * ahead - a.z, h = Math.hypot(x, z), y = p.y + (lob ? 0.12 : 0.64 + this.bias.y * (1 - s)) - m.eye(a).y, w = 1 / Math.max(1.2, d);
      yaw = Math.atan2(-x, -z) + this.off.x + this.bias.x * w; pitch = Math.atan2(y, h) + this.off.y; if (lob) { const t = d / lob.v; pitch += (4.5 * t * t - lob.up * t) / Math.max(1, h); }
      quick = sure ? T.quick : 4; damp = mix(0.62, 0.82, s); gap = Math.hypot(wrap(yaw - a.yaw) * Math.cos(a.pitch), pitch - a.pitch);
      if (!sure) yaw = a.yaw + wrap(yaw - a.yaw) * 0.25;
    } else if (this.glance.t > 0) { this.glance.t -= dt; yaw = this.glance.yaw; pitch = this.glance.pitch; quick = 9; damp = 0.85; }
    else {
      if (this.hold > 0 && this.last) { const l = this.last; yaw = Math.atan2(-(l.x - a.x), -(l.z - a.z)); pitch = Math.atan2(l.y + 0.6 - a.y - EYE, Math.hypot(l.x - a.x, l.z - a.z)); quick = 8; }
      else {
        // the way it is going, a few steps on; now and then a look to the side, or back
        const n = this.path[Math.min(4, this.path.length - 1)]; if (n && dir) { const x = n.s.x - a.x, z = n.s.z - a.z; if (Math.hypot(x, z) > 0.8) yaw = Math.atan2(-x, -z); else yaw = Math.atan2(-dir.x, -dir.z); pitch = lim((n.s.y - a.y) * 0.14, -0.55, 0.55); }
        if ((this.glance.for -= dt) <= 0 && !a.climb) { const r = m.rnd(), wide = this.still > 0 || !dir ? 2.4 : r < 0.12 ? 2.8 : 1.1; this.glance = { t: 0.25 + m.rnd() * 0.5, yaw: yaw + (m.rnd() < 0.5 ? -1 : 1) * (0.35 + m.rnd() * wide), pitch: (m.rnd() - 0.4) * 0.35, for: 1.3 + m.rnd() * (this.k.calm > 0.5 ? 1.6 : 3.4) }; }
      }
      yaw += this.off.x * 0.5; pitch += this.off.y * 0.5;
    }
    { const ay = quick * quick * wrap(yaw - a.yaw) - 2 * damp * quick * this.vy, ap = quick * quick * (pitch - a.pitch) - 2 * damp * quick * this.vp; this.vy = lim(this.vy + ay * dt, -T.top, T.top); this.vp = lim(this.vp + ap * dt, -T.top * 0.7, T.top * 0.7); a.yaw += this.vy * dt; a.pitch = lim(a.pitch + this.vp * dt, -1.4, 1.4); }
    a.aim = i.aim = !!f && sure && d > (g.id === 'skewer' ? 5 : 11) && g.id !== 'popper' && g.id !== 'jammer' && a.reload <= 0;

    // ---- the trigger
    if (a.queue > 0 && a.cool <= 0) this.shoot(g.kick, s);
    if (a.queue <= 0 && this.rest <= 0 && ((f && sure) || this.spray > 0)) {
      const wide = Math.atan(0.46 / Math.max(0.8, d)) * (g.pellets > 1 ? 1.5 : 1.05) + T.err * 0.45, panic = !!f && d < 4.5 && gap < 0.4 && s < 0.55, reach = d < (g.lob ? 24 : g.fade * 1.2);
      if ((!f && g.auto) || ((gap < wide || panic) && reach && !(g.lob && d < 3.4) && (g.id !== 'skewer' || this.on > 0.18 + (1 - s) * 0.45))) {
        const n = a.ammo[a.slot][0]; if (this.shoot(g.kick, s) || a.ammo[a.slot][0] < n) {
          if (!g.auto) this.rest = Math.max(0, T.click * (0.6 + m.rnd() * 0.7) - 0.02) + (d > 12 ? (1 - s) * 0.25 * m.rnd() : 0);
          // (a long way off in short bursts, near by all of it)
          else if (this.burst-- <= 0) { this.burst = d < 7 ? 14 + m.rnd() * 16 : 3 + m.rnd() * (4 + s * 5); this.rest = d < 7 ? m.rnd() * 0.15 : 0.12 + m.rnd() * mix(0.5, 0.2, s); }
        }
      }
    }
    if (f && sure) { if (d < 2 && m.rnd() < dt * (this.k.push > 0.8 ? 5 : 2.5)) m.spoon(a); if (g.lob && d < 3.6 && a.slot === 0) m.swap(a, 1); }
    this.chillies(dt, f, d, s); this.magazine(dt, f, d, g.mag); this.talk(dt);
    if ((this.hop -= dt) > 0) i.jump = true;
    return i;
  }
  /** pulls the trigger; the gun kicks as it does for anyone */
  private shoot(kick: number, s: number) { const { m, a } = this, k = m.pull(a); if (!k) return false; m.fired(a, k.o, k.d); a.pitch = Math.min(1.4, a.pitch + kick * mix(0.8, 0.35, s)); a.yaw += (m.rnd() - 0.5) * kick * 0.7; return true; }
  /** over the wall to where they went, or into a crowd */
  private chillies(dt: number, f: Actor | null, d: number, s: number) {
    if ((this.tossed -= dt) > 0) return; const { m, a } = this, l = this.last; this.tossed = 0.7;
    if (!a.chillies || !l || a.climb || m.time - this.lastAt > 5 || m.rnd() > (f ? 0.06 : 0.3) + s * 0.08) return;
    const x = l.x - a.x, z = l.z - a.z, h = Math.hypot(x, z); if (h < 5.5 || h > 17 || Math.abs(l.y - a.y) > 4.5 || (f && d < 7)) return;
    const e = m.eye(a), up = 0.3 + Math.max(0, l.y - a.y) * 0.1, n = 1 / Math.hypot(h, h * up); if (!m.g.solid.sees(e, { x: e.x + (x / h) * 2.4, y: e.y + up * 2.4 + 0.3, z: e.z + (z / h) * 2.4 })) return;
    m.chilli(a, { x: x * n, y: h * up * n, z: z * n }, lim((h + (m.rnd() - 0.5) * mix(5, 1.5, s)) / 17, 0, 1)); this.tossed = 5 + m.rnd() * 6; a.yaw = Math.atan2(-x, -z);
  }
  private magazine(dt: number, f: Actor | null, d: number, mag: number) {
    const { m, a } = this, am = a.ammo[a.slot];
    if (am[0] <= 0) {
      if (!a.slot && a.ammo[1][0] > 0 && ((am[1] <= 0 && a.reload <= 0) || (f && d < 10 && a.reload <= 0 && a.hp > 25))) m.swap(a, 1);
      else if (a.reload <= 0) { m.load(a); if (f && this.hide <= 0 && m.rnd() < 0.7) this.cover(f, 1.4); }
    } else if (!f && a.reload <= 0 && am[0] < mag * (0.35 + this.k.tidy * 0.5)) { if ((this.fill += dt) > 0.35 + (1 - this.k.tidy) * 1.2) { this.fill = 0; m.load(a); } } else this.fill = 0;
    if (a.slot === 1 && !f && a.reload <= 0 && a.ammo[0][0] + a.ammo[0][1] > 0 && m.time - this.lastAt > 0.7) m.swap(a, 0);
  }
  /** a word now and then: an answer to somebody's, or for a good shot */
  private talk(dt: number) {
    const { m, a } = this; if (this.will >= 0 && (this.chat -= dt) <= 0) { m.say(a, this.will); this.will = -1; }
    const h = m.heard; if (!h || h.t === this.easy.t) return; this.easy.t = h.t; const by = m.actors[h.id]; if (!by || by === a || this.will >= 0 || m.rnd() > 1.3 / m.actors.length) return;
    const w = SAYINGS[h.n]; this.will = w === 'Hello!' ? h.n : w === 'Good game!' ? h.n : w === 'Nice shot!' ? SAYINGS.indexOf('Good game!') : w === 'Help!' || w === 'Follow me' ? (m.foes(a, by) ? -1 : SAYINGS.indexOf('On my way')) : -1; this.chat = 1 + m.rnd() * 2; if (this.will >= 0 && (w === 'Help!' || w === 'Follow me')) { this.go(by); this.plan = 5; }
  }

  // ---- where to --------------------------------------------------------------------------------------------------------------------
  /** somewhere near that this one cannot see */
  private cover(f: Actor, secs: number): boolean {
    const { m, a } = this, e = m.eye(f); let b: Spot | null = null, bd = 1e9;
    for (let k = 0; k < 14; k++) { const s = m.g.nav.random(m.rnd, a, 8), d = Math.hypot(s.x - a.x, s.z - a.z) + Math.abs(s.y - a.y) * 2; if (d > 1 && d < bd && !m.g.solid.sees(e, { x: s.x, y: s.y + 0.8, z: s.z })) { bd = d; b = s; } }
    if (!b) return false; this.hide = secs + bd / 6; this.plan = this.hide; this.go(b); return true;
  }
  /** up somewhere, with a long way to see */
  private perch(): Spot {
    const { m } = this; let b = m.g.nav.random(m.rnd), bs = -1;
    for (let k = 0; k < 12; k++) { const s = m.g.nav.random(m.rnd); let v = Math.min(6, s.y) * 5; for (let j = 0; j < 6; j++) { const t = j * 1.047; v += Math.min(24, m.g.solid.ray(s.x, s.y + EYE, s.z, Math.cos(t), -0.12, Math.sin(t), 24)?.d ?? 24); } if (v > bs) { bs = v; b = s; } }
    return b;
  }
  private choose(low: boolean, f: Actor | null, d: number) {
    const { m, a, k } = this, near = (w: string, r = 24) => { let b: V3 | null = null, bd = r; for (const q of m.items) if (q.what === w && q.back <= 0) { const l = Math.hypot(q.p.x - a.x, (q.p.y - a.y) * 2, q.p.z - a.z); if (l < bd) { bd = l; b = q.p; } } return b; };
    if (this.hide > 0) { this.plan = this.hide; return; }
    this.plan = 1.4 + m.rnd() * 1.4;
    if (f && low && k.push < 0.9 && m.rnd() < 0.75 && this.cover(f, 1.8 + m.rnd() * 2)) return;
    const need = a.ammo[0][1] < 1 ? near('tin', 40) : a.chillies < 1 && !f ? near('hot', 12) : a.ammo[0][1] < 30 ? near('tin', 9) : null; if (need) return this.go(need);
    if (m.mode === 'nest' && !(f && d < 8) && (k.calm < 0.8 || m.rnd() < 0.4)) { const p = m.g.map.nests[m.nest.n], t = m.rnd() * 6.283; return this.go({ x: p.x + Math.cos(t) * 1.3, y: p.y, z: p.z + Math.sin(t) * 1.3 }); }
    if (m.mode === 'pan' && !(f && d < 8) && m.pan.by !== a.id && (m.pan.by < 0 || m.actors[m.pan.by].team !== a.team || m.rnd() < 0.4)) return this.go(m.pan);
    if (f) return this.go(m.rnd() < k.push || d > 20 ? f : m.g.nav.random(m.rnd, f, 9));
    if (this.last && m.time - this.lastAt < 6 && m.rnd() < k.push + 0.15) { const l = this.last; this.last = null; this.go(l); if (this.path.length > 3) return; }
    if (this.path.length > 3 && (this.wander -= this.plan) > 0) return;
    this.wander = 8;
    // (having come to a good place, some stay for a while)
    if (k.calm > 0.5 && a.y > 1.5 && this.hold <= 0 && m.rnd() < k.calm) { this.still = 1 + m.rnd() * 3.5 * k.calm; this.plan = this.still; if (m.rnd() < 0.5) return; }
    const r = m.rnd(); if (this.kind === 'camper' && r < 0.65) return this.go(this.perch());
    if (m.teams && r < 0.2) { const l = m.actors.filter((q) => q !== a && q.team === a.team && q.state === 'egg'); if (l.length) return this.go(m.g.nav.random(m.rnd, l[Math.floor(m.rnd() * l.length)], 5)); }
    if (r < 0.42 && m.noise.length) { const n = m.noise[Math.floor(m.rnd() * m.noise.length)]; if (n.id !== a.id) return this.go(m.g.nav.random(m.rnd, n, 7)); }
    // the middle is where people meet; and up is better than down
    if (r > 0.84) return this.go(m.g.nav.random(m.rnd, { x: 0, y: 0, z: 0 }, 9)); this.away();
  }
  private go(p: V3) { this.path = this.m.g.nav.path(this.a, p) ?? []; this.path.shift(); }
  /** a good way off, and rather up than down */
  private away() { const { m, a } = this; let b: Spot | null = null, bs = -1e9; for (let k = 0; k < 5; k++) { const s = m.g.nav.random(m.rnd), v = Math.min(18, Math.hypot(s.x - a.x, s.z - a.z)) * 0.5 + Math.min(6, s.y) * 1.3 + m.rnd() * 9; if (v > bs) { bs = v; b = s; } } if (b) this.go(b); this.plan = 3; }
  private cutAt = 0; private lostFor = 0; private spot = { x: 0, y: 0, z: 0, t: 0 }; private shake = 0; private shakeTo = 0; private deaf = 0;
  private follow(i: Input, dt: number): { x: number; z: number } | null {
    const a = this.a;
    if (!this.path.length) return null;
    let n = this.path[0];
    while (this.path.length && Math.hypot(n.s.x - a.x, n.s.z - a.z) < (n.how === HOP ? 0.4 : 0.6) && !(n.how === CLIMB && a.y < n.s.y - 0.1) && Math.abs(n.s.y - a.y) < 0.75) { this.path.shift(); n = this.path[0]; }
    if (!n) return null;
    // corners are cut where the footing allows: nobody walks from square to square
    if ((this.cutAt -= dt) <= 0 && !a.climb && a.ground) { this.cutAt = 0.12; for (let j = Math.min(5, this.path.length - 1); j > 0; j--) { if (this.path.slice(0, j + 1).some((q) => q.how !== 0 || Math.abs(q.s.y - a.y) > 0.35)) continue; if (this.clear(this.path[j].s)) { this.path.splice(0, j); n = this.path[0]; break; } } }
    const x = n.s.x - a.x, z = n.s.z - a.z, d = Math.hypot(x, z) || 1;
    if (n.how === HOP && a.ground && n.s.y - a.y > 0.45 && d < 1.7) i.jump = true;
    if (n.how === CLIMB && a.y < n.s.y - 0.02) {
      const L = this.m.g.map.ladders.reduce((b, q) => { const k = (v: typeof q) => Math.hypot(v.x + v.dx - (n.s.x + a.x) / 2, v.z + v.dz - (n.s.z + a.z) / 2) + (a.y < v.y0 - 1 || a.y > v.y1 ? 50 : 0); return k(q) < k(b) ? q : b; });
      const lx = L.x + L.dx * 0.45 - a.x, lz = L.z + L.dz * 0.45 - a.z, off = Math.abs((a.x - L.x) * L.dz - (a.z - L.z) * L.dx), h = Math.hypot(lx, lz) || 1;
      if ((this.stuck += dt) > 3.5) { this.stuck = 0; this.path = []; this.plan = 0; }
      return off > 0.3 && !a.climb ? { x: lx / h, z: lz / h } : { x: L.dx, z: L.dz };
    }
    if ((this.stuck += dt) > 0.7) { if (Math.hypot(a.x - this.was.x, a.z - this.was.z) < 0.5) { i.jump = true; if (this.m.rnd() < 0.5) { this.path = []; this.plan = 0; } } this.stuck = 0; this.was = { x: a.x, z: a.z }; }
    if (d > 9) { this.path = []; this.plan = 0; }
    return { x: x / d, z: z / d };
  }
  /** straight there, with nothing in the way and floor all along? */
  private clear(p: V3) {
    const a = this.a, S = this.m.g.solid, x = p.x - a.x, z = p.z - a.z, l = Math.hypot(x, z); if (l < 0.5) return true; const ux = x / l, uz = z / l;
    for (const k of [-0.42, 0.42]) for (const h of [0.5, 1.05]) if (S.ray(a.x - uz * k, a.y + h, a.z + ux * k, ux, 0, uz, l + 0.3)) return false;
    for (let r = 0.6; r < l; r += 0.6) { const f = S.floor(a.x + ux * r, a.y, a.z + uz * r, 0.6, 1.2); if (Math.abs(f - a.y) > 0.35) return false; }
    return true;
  }
  /** is there still something to stand on that way? */
  private safe(w: { x: number; z: number }, far = 1.6) { const a = this.a, l = Math.hypot(w.x, w.z) || 1; for (let r = 0.8; r <= far; r += 0.8) { const f = this.m.g.solid.floor(a.x + (w.x / l) * r, a.y, a.z + (w.z / l) * r, 0.9, 12); if (f < a.y - 2.4 || f < -0.5) return false; } return true; }
  /** with the keys there are: eight ways from where one looks. Along an edge it is more careful than that */
  private steer(i: Input, w: { x: number; z: number }, keys: boolean) {
    const s = Math.sin(this.a.yaw), c = Math.cos(this.a.yaw), l = Math.hypot(w.x, w.z) || 1; let x = (w.x * c - w.z * s) / l, z = (w.x * s + w.z * c) / l;
    if (keys) { const t = (Math.round(Math.atan2(z, x) / (Math.PI / 4)) * Math.PI) / 4; x = Math.cos(t); z = Math.sin(t); }
    i.mx = x; i.mz = z;
  }
}
