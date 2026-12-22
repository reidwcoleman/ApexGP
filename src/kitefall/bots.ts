import { anvilCost } from './trade.ts';
import { G, H, HALF, SIZE, angDiff, clamp, lerp, pick, rng, type Rng } from './shared.ts';
import { POIS, type PieceKind } from './island.ts';
import { Match, emptyInput, type Actor, type Chest, type Drop, type Input, type Slot } from './match.ts';
import { ITEMS, WEAPONS, type AmmoT } from './arms.ts';
import type { Mat, Piece } from './structure.ts';
import type { Prop } from './world.ts';
import type { Skiff } from './ways.ts';
import { Nav, type Pt, type Search } from './nav.ts';

/**
 * The other sailors, meant to pass for people at a mouse and keyboard. They only know what they could see or hear,
 * take a moment to notice it, swing their view with a hand that overshoots and drifts, look about as they run, and
 * each has their own temper: some rush every gunshot, some loot for ever, some box up at the first scratch, some
 * sit in a bush, and some just dance.
 */
interface Goal { k: 'go' | 'take' | 'chest' | 'chop' | 'mate' | 'bell' | 'skiff' | 'rope' | 'sound' | 'camp' | 'shop' | 'forge' | 'fire'; x: number; y: number; z: number; ref?: unknown; t: number }
interface Cell { k: PieceKind; i: number; j: number; l: number; r: number }
interface Mind {
  r: Rng;
  /** 0 new to it .. 1 plays every day */
  skill: number;
  /** tempers, 0..1 */
  rush: number; builds: number; camps: number; goof: number; hop: number; greed: number;
  drop: { x: number; z: number };
  leap: number;
  goal: Goal | null;
  plan: number;
  path: Pt[]; pi: number; find: Search | null; pathT: number; pathTo: Pt | null;
  dwell: number;
  // eyes and ears
  look: number;
  foe: Actor | null;
  vis: boolean; seen: number; lost: number; react: number; visT: number;
  last: Pt | null;
  heard: { x: number; z: number; t: number; k: string; by: number } | null;
  // the hand on the mouse
  vy: number; vp: number;
  ex: number; ey: number; flick: number;
  gaze: number; gazeT: number; gazeP: number;
  // feet
  side: number; sideT: number; jumpT: number; stuck: number; hack: number; lx: number; lz: number; tries: number;
  duck: number;
  // fighting
  tactic: 'trade' | 'push' | 'box' | 'high' | 'flee' | 'hold'; tacT: number;
  burst: number; swap: number;
  box: { i: number; j: number; l: number; t: number; peek: Piece | null; pt: number; n: number } | null;
  q: Cell[]; qt: number; built: number;
  toss: number; healT: number;
  party: number; partyAt: number; pause: number;
  kills: number;
  bad: Map<string, number>;
  sail: { back: number; stuck: number };
  /** where they last got anywhere, and when */
  ax: number; az: number; at: number;
  /** where the long way leads */
  far: { x: number; z: number } | null;
  /** seen, and left alone for now */
  leave: Map<number, number>;
}
const DRY = 46;

export class Bots {
  m: Match;
  /** 0 easy .. 1 hard, or -1 for a lobby of all sorts */
  level: number;
  nav: Nav;
  private frame = -1;
  constructor(m: Match, level: number) {
    this.m = m;
    this.level = level;
    this.nav = new Nav(m.w.solids);
    m.think = (a, dt) => {
      if (this.frame !== m.t) (this.frame = m.t), (this.minds = 0), this.nav.step([46, 31, 16, 9][m.thrift]);
      return this.think(a, dt);
    };
    m.noise = (x, z, far, by, k) => this.hear(x, z, far, by, k);
  }
  private mind(a: Actor): Mind {
    if (a.ai) return a.ai as Mind;
    const M = this.m, r = rng(a.id * 7717 + Math.floor(M.r() * 1e6)), u = r();
    const mix = u < 0.34 ? 0.08 + r() * 0.2 : u < 0.8 ? 0.3 + r() * 0.3 : 0.64 + r() * 0.34;
    const skill = a.npc ? (a.npc === 2 ? 0.6 : 0.34) : this.level < 0 ? mix : clamp(this.level + (r() - 0.5) * 0.3, 0.04, 1);
    const s: Mind = {
      r, skill, rush: r(), builds: M.bare || a.npc ? 0 : clamp(skill * 0.75 + (r() - 0.35) * 0.6), camps: r() ** 2, goof: r() ** 1.5, hop: r() ** 2, greed: r(),
      drop: this.landing(a, r), leap: 8 + r() * 70, goal: null, plan: 0, path: [], pi: 0, find: null, pathT: 0, pathTo: null, dwell: 0,
      look: r() * 0.3, foe: null, vis: false, seen: 0, lost: 99, react: 0, visT: 0, last: null, heard: null,
      vy: 0, vp: 0, ex: 0, ey: 0, flick: 0, gaze: 0, gazeT: 0, gazeP: 0,
      side: 1, sideT: 0, jumpT: r() * 3, stuck: 0, hack: 0, lx: 0, lz: 0, tries: 0, duck: 0,
      tactic: 'trade', tacT: 0, burst: 0, swap: 0, box: null, q: [], qt: 0, built: 0, toss: 4, healT: 0, party: 0, partyAt: 0, pause: 0, kills: a.kills, bad: new Map(), sail: { back: 0, stuck: 0 }, ax: 0, az: 0, at: 0, far: null, leave: new Map(),
    };
    a.ai = s;
    return s;
  }
  /** a crew lands together; people who play a lot go where the chests are, and half the island goes for the nearest town */
  private landing(a: Actor, r: Rng): { x: number; z: number } {
    const M = this.m, f = M.ferry, mate = M.mates(a).find((q) => q.ai);
    if (mate) {
      const d = (mate.ai as Mind).drop;
      return { x: d.x + (r() - 0.5) * 26, z: d.z + (r() - 0.5) * 26 };
    }
    if (r() < 0.26) return { x: (r() - 0.5) * 0.74 * SIZE, z: (r() - 0.5) * 0.74 * SIZE };
    // near the ferry's line, mostly, and never off it by more than a kite can carry
    const dx = f.x1 - f.x0, dz = f.z1 - f.z0, L = Math.hypot(dx, dz), off = (p: { x: number; z: number }) => Math.abs((p.x - f.x0) * dz - (p.z - f.z0) * dx) / L;
    // (and somewhere that isn't already spoken for: a crowd in one square is over in a minute)
    const bound = (p: { x: number; z: number; r: number }) => { let n = 0; for (const q of M.actors) if (q !== a && q.ai && !q.npc && Math.hypot((q.ai as Mind).drop.x - p.x, (q.ai as Mind).drop.z - p.z) < p.r * 1.3) n++; return n; };
    const w = POIS.map((p) => ({ p, v: (Math.exp(-off(p) / 280) * (0.4 + r()) * (p.r / 50)) / (1 + bound(p) * 0.45) })).sort((p, q) => q.v - p.v), p = w[Math.floor(r() ** 1.5 * 6)].p;
    const ch = M.chests.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < p.r * 1.2);
    if (ch.length && r() < 0.75) {
      const c = pick(r, ch);
      return { x: c.x + (r() - 0.5) * 5, z: c.z + (r() - 0.5) * 5 };
    }
    const an = r() * 6.28, q = (0.25 + r() * 0.75) * p.r;
    return { x: p.x + Math.cos(an) * q, z: p.z + Math.sin(an) * q };
  }

  // ------------------------------------------------------------------------------- ears
  private hear(x: number, z: number, far: number, by: number, k: string) {
    const M = this.m, src = M.byId.get(by);
    for (const a of M.actors) {
      if (!a.bot || !a.alive || !a.mine || a.air || a.id === by || !a.ai || (src && M.friends(a, src))) continue;
      const d = Math.hypot(a.b.x - x, a.b.z - z), s = a.ai as Mind;
      if (d > far * (0.6 + s.skill * 0.4)) continue;
      // what's near drowns what's far; a fresh sound replaces a stale one
      if (s.heard && M.t - s.heard.t < 3 && Math.hypot(a.b.x - s.heard.x, a.b.z - s.heard.z) < d * 0.8) continue;
      // nobody can place a distant shot to the metre
      s.heard = { x: x + (s.r() - 0.5) * d * 0.25, z: z + (s.r() - 0.5) * d * 0.25, t: M.t, k, by };
      if (d < 34 && !s.foe) (s.gazeT = 0.9 + s.r() * 0.6), (s.gaze = Math.atan2(s.heard.x - a.b.x, s.heard.z - a.b.z)), (s.gazeP = 0), (s.pause = 0), (s.party = 0);
    }
  }

  // ------------------------------------------------------------------------------- one bot, one moment
  /** a captain or a guard: stands about at their post, sees off whoever comes near, and goes back to it */
  private guard(a: Actor, s: Mind, i: Input, dt: number): Input {
    const M = this.m, b = a.b, h = a.home!, off = Math.hypot(b.x - h.x, b.z - h.z);
    s.lost += dt;
    s.healT -= dt;
    s.swap -= dt;
    s.toss = 9;
    if (a.kills > s.kills) s.kills = a.kills;
    this.eyes(a, s, dt);
    if (s.foe && (off > 34 || Math.hypot(s.foe.b.x - h.x, s.foe.b.z - h.z) > 58)) s.foe = null;
    if (s.foe && s.react <= 0) return this.fight(a, s, i, dt), i;
    if (a.slot && WEAPONS[a.held] && a.slot.mag < WEAPONS[a.held].mag) i.reload = true;
    if (off > 2.5) {
      s.goal = { k: 'go', ...h, t: M.t };
      const w = this.route(a, s, dt, s.goal);
      this.turn(a, s, i, Math.atan2(w.x - b.x, w.z - b.z), 0, dt, 4);
      this.walk(i, i.yaw, w.x - b.x, w.z - b.z);
      this.free(a, s, i, dt, w.x, w.z);
      i.sprint = off > 14;
      return i;
    }
    this.gun(a, s, 24);
    this.turn(a, s, i, (h as { yaw?: number }).yaw! + Math.sin(M.t * 0.3 + a.id) * 1.3, -0.04, dt, 1.6);
    return i;
  }
  private think(a: Actor, dt: number): Input {
    const s = this.mind(a), i = emptyInput(), b = a.b, M = this.m;
    i.yaw = a.yaw;
    i.pitch = a.pitch;
    if (a.air === 3) return this.leap(a, s, i);
    if (a.air) return this.glide(a, s, i, dt);
    if (a.down) return this.crawl(a, s, i, dt);
    if (a.npc) return this.guard(a, s, i, dt);
    s.lost += dt;
    s.healT -= dt;
    s.toss -= dt;
    s.swap -= dt;
    this.eyes(a, s, dt);
    if (a.kills > s.kills) this.won(a, s);
    if (a.rope) {
      this.turn(a, s, i, Math.atan2(b.vx, b.vz) + Math.sin(M.t * 0.7) * 0.5, -0.15, dt, 5);
      return i;
    }
    if (a.ride) return this.drive(a, s, i, dt);
    this.laying(a, s, dt);
    const Z = M.zone, out = Math.hypot(b.x - Z.nx, b.z - Z.nz) - Z.nr, inStorm = Z.phase >= 0 && M.outside(b.x, b.z) > -4;
    // some leave it late, as people do
    const rush = inStorm || (Z.closing && out > 0) || (Z.phase >= 0 && out > 0 && M.zoneLeft < out / 6 + lerp(4, 22, s.skill) * (1 - s.greed * 0.6));
    const fighting = s.foe && s.react <= 0 && !(inStorm && out > 25 && s.lost > 0.5);
    if (fighting) this.fight(a, s, i, dt);
    else this.live(a, s, i, dt, rush);
    // hand on the sprint key, thumb on the space bar
    s.jumpT -= dt;
    if (!fighting && i.sprint && i.mz > 0.6 && b.ground && s.jumpT <= 0) {
      s.jumpT = s.hop > 0.5 ? 0.7 + s.r() * 1.6 : 3 + s.r() * 9;
      i.jump = !a.jumpHeld;
    }
    if (s.duck > 0) (s.duck -= dt), (i.crouch = Math.floor(s.duck * 5) % 2 === 0);
    return i;
  }
  private leap(a: Actor, s: Mind, i: Input): Input {
    const M = this.m, f = M.ferryAt(), n = M.ferryAt(M.ferry.t + 1.2), d = Math.hypot(f.x - s.drop.x, f.z - s.drop.z), d2 = Math.hypot(n.x - s.drop.x, n.z - s.drop.z);
    i.yaw = Math.atan2(s.drop.x - f.x, s.drop.z - f.z);
    const boss = this.boss(a);
    if (boss && !boss.bot) {
      // in a person's crew: go when they go, and where they go
      if (boss.air !== 3) {
        s.leap -= 9;
        s.drop = { x: boss.b.x + Math.sin(boss.yaw) * 70 + (s.r() - 0.5) * 16, z: boss.b.z + Math.cos(boss.yaw) * 70 + (s.r() - 0.5) * 16 };
        i.jump = s.leap < 0 && !a.jumpHeld;
      }
      if (f.u > 0.9) i.jump = !a.jumpHeld;
      return i;
    }
    i.jump = f.u > 0.07 && ((d2 > d && s.r() < 0.3) || d < s.leap) && !a.jumpHeld;
    return i;
  }
  private glide(a: Actor, s: Mind, i: Input, dt: number): Input {
    const b = a.b, boss = this.boss(a), ping = boss && !boss.bot && this.m.pings.find((p) => p.by === boss.id && p.k === 'go');
    if (ping) s.drop = { x: ping.x + ((a.id % 5) - 2) * 2.2, z: ping.z + ((a.id % 3) - 1) * 2.6 };
    else if (boss && !boss.bot && boss.air && boss.air !== 3) s.drop = { x: boss.b.x + Math.sin(boss.yaw) * 22 + ((a.id % 5) - 2) * 4, z: boss.b.z + Math.cos(boss.yaw) * 22 + ((a.id % 3) - 1) * 5 };
    else if (boss && !boss.bot && !boss.air) s.drop = { x: boss.b.x + ((a.id % 5) - 2) * 4, z: boss.b.z + ((a.id % 3) - 1) * 5 };
    const dx = s.drop.x - b.x, dz = s.drop.z - b.z, d = Math.hypot(dx, dz);
    this.turn(a, s, i, d > 2 ? Math.atan2(dx, dz) + Math.sin(this.m.t * 0.9 + a.id) * 0.06 : a.yaw, d < (b.y - 25) * 0.55 ? -1.15 : d < b.y ? -0.5 : -0.12, dt, 3);
    i.mz = d > 2.5 ? 1 : 0;
    // pull the kite once over it, and steer down
    if (a.air === 2 && d < 6) i.mz = Math.hypot(b.vx, b.vz) > 4 ? -0.6 : 0.2;
    return i;
  }
  private crawl(a: Actor, s: Mind, i: Input, dt: number): Input {
    const M = this.m, m = M.mates(a).filter((q) => q.alive && !q.down).sort((p, q) => this.gap(a, p) - this.gap(a, q))[0];
    if (m && this.gap(a, m) > 2) {
      this.turn(a, s, i, Math.atan2(m.b.x - a.b.x, m.b.z - a.b.z), 0, dt, 4);
      i.mz = 1;
    } else this.turn(a, s, i, a.yaw + Math.sin(M.t) * 0.3, 0.1, dt, 3);
    return i;
  }
  private gap = (a: Actor, q: { b: { x: number; z: number } }) => Math.hypot(a.b.x - q.b.x, a.b.z - q.b.z);
  /** whom a crew keeps near: a person first, else the first of them */
  private boss(a: Actor): Actor | null {
    if (!a.team || this.m.size < 2) return null;
    const l = this.m.actors.filter((q) => q.team === a.team && q.alive && !q.down), p = l.find((q) => !q.bot) ?? l[0];
    return p && p !== a ? p : null;
  }

  // ------------------------------------------------------------------------------- the hand on the mouse
  /** swing the view toward somewhere, the way an arm does it: quick, not instant, and never quite straight */
  private turn(a: Actor, s: Mind, i: Input, yaw: number, pitch: number, dt: number, k: number) {
    const w = k * 1.9, ey = angDiff(yaw, a.yaw), ep = clamp(pitch, -1.3, 1.3) - a.pitch;
    for (let n = 0, c = Math.max(1, Math.ceil(dt / 0.02)), h = dt / c, y = 0, p = 0; n < c; n++) {
      s.vy += ((ey - y) * w * w - s.vy * w * 1.75) * h;
      s.vp += ((ep - p) * w * w - s.vp * w * 1.75) * h;
      const top = 6 + s.skill * 9;
      s.vy = clamp(s.vy, -top, top);
      y += s.vy * h;
      p += s.vp * h;
      i.yaw = a.yaw + y;
      i.pitch = clamp(a.pitch + p, -1.35, 1.35);
    }
  }
  /** walk toward a point whichever way they happen to be looking */
  private walk(i: Input, yaw: number, wx: number, wz: number, k = 1) {
    const l = Math.hypot(wx, wz) || 1, sn = Math.sin(yaw), cs = Math.cos(yaw), f = (wx * sn + wz * cs) / l, r = (-wx * cs + wz * sn) / l;
    // keys, not a stick: eight ways
    i.mz = Math.abs(f) > 0.38 ? Math.sign(f) * k : 0;
    i.mx = Math.abs(r) > 0.38 ? Math.sign(r) * k : 0;
  }
  private gazing(a: Actor, s: Mind, dt: number, way: number): [number, number] {
    const M = this.m;
    s.gazeT -= dt;
    if (s.gazeT <= 0) {
      const u = s.r();
      s.gazeT = 0.5 + s.r() * 1.5;
      s.gazeP = (s.r() - 0.6) * 0.22;
      if (u < 0.6) s.gaze = NaN;
      else if (u < 0.92) (s.gaze = way + (s.r() < 0.5 ? -1 : 1) * (0.35 + s.r() * 0.75)), (s.gazeT *= 0.6);
      else (s.gaze = way + (s.r() < 0.5 ? -1 : 1) * (2 + s.r())), (s.gazeT = 0.45);
      if (s.heard && M.t - s.heard.t < 5 && s.r() < 0.5) s.gaze = Math.atan2(s.heard.x - a.b.x, s.heard.z - a.b.z);
    }
    return [Number.isNaN(s.gaze) ? way + Math.sin(M.t * 1.3 + a.id) * 0.05 : s.gaze, s.gazeP];
  }

  // ------------------------------------------------------------------------------- eyes
  private canSee(a: Actor, q: Actor): boolean {
    const S = this.m.w.solids, e = a.eye;
    return S.sees(a.b.x, e, a.b.z, q.b.x, q.b.y + (q.down ? 0.4 : q.crouch ? 0.9 : 1.2), q.b.z) || (!q.down && S.sees(a.b.x, e, a.b.z, q.b.x, q.b.y + (q.crouch ? 1.25 : 1.7), q.b.z));
  }
  private notice(a: Actor, s: Mind, q: Actor, quick = 1) {
    const M = this.m, off = Math.abs(angDiff(Math.atan2(q.b.x - a.b.x, q.b.z - a.b.z), a.yaw));
    if (s.foe !== q) {
      s.react = (lerp(0.62, 0.19, s.skill) * (0.8 + s.r() * 0.5) + off * 0.12) * quick;
      s.seen = 0;
      s.tacT = 0;
      // the first flick lands near, not on
      const d = Math.max(4, this.gap(a, q));
      s.ex = (s.r() - 0.5) * (0.3 + 1.6 / d) * lerp(1, 0.35, s.skill);
      s.ey = (s.r() - 0.5) * 0.16 * lerp(1, 0.4, s.skill);
    }
    s.foe = q;
    s.lost = 0;
    s.vis = true;
    s.last = { x: q.b.x, y: q.b.y, z: q.b.z };
    s.party = s.pause = 0;
    // shouted to the crew
    if (M.size > 1) for (const m of M.mates(a)) if (m.bot && m.alive && m.ai && !m.air && this.gap(a, m) < 70) {
      const t = m.ai as Mind;
      if (!t.foe) t.heard = { x: q.b.x, z: q.b.z, t: M.t, k: 'call', by: q.id };
    }
  }
  private eyes(a: Actor, s: Mind, dt: number) {
    const M = this.m, b = a.b;
    s.react = Math.max(0, s.react - dt);
    if (s.foe && (!s.foe.alive || s.foe.air === 3 || s.lost > 7)) (s.foe = null), (s.vis = false), (s.box = s.box && M.t - s.box.t < 12 ? s.box : null);
    s.visT -= dt;
    if (s.foe && s.visT <= 0) {
      s.visT = 0.09 + s.r() * 0.06;
      s.vis = this.canSee(a, s.foe);
    }
    if (s.foe && s.vis) (s.lost = 0), (s.seen += dt), (s.last = { x: s.foe.b.x, y: s.foe.b.y, z: s.foe.b.z });
    // shot at from somewhere: they find out where
    if (M.t - a.lastHurt < 0.3 && a.lastBy >= 0) {
      const by = M.byId.get(a.lastBy);
      if (by?.alive && by !== a && (!s.foe || (!s.vis && s.foe !== by)) && !(by.bot && (s.leave.get(by.id) ?? 0) > M.t + 9)) this.notice(a, s, by, 1.25), (s.vis = this.canSee(a, by));
    }
    // while there's plenty of match left, two bots who've traded a few shots and got nowhere think better of it
    if (s.foe?.bot && !s.foe.npc && s.seen > 2.5 && M.pace() < 0.22 && this.gap(a, s.foe) > 5 && s.r() < dt * 0.5) return void (s.leave.set(s.foe.id, M.t + 14 + s.r() * 16), (s.foe = null), (s.vis = false), (s.box = null), (s.plan = 0));
    s.look -= dt;
    if (s.look > 0) return;
    s.look = 0.16 + s.r() * 0.22;
    let best: Actor | null = null, bd = 1e9, n = 0;
    const sight = a.npc ? 30 : lerp(62, 130, s.skill) * (M.zone.phase < 1 ? 0.75 : 1);
    for (const q of M.actors) {
      if (q === a || !q.alive || q.air === 3 || M.friends(a, q)) continue;
      const dx = q.b.x - b.x, dz = q.b.z - b.z, d = Math.hypot(dx, dz);
      if (d > (q.air ? (a.npc ? 0 : 45) : sight)) continue;
      // guards are left alone by those with no business there, and a bush is a bush until it's close or runs
      if (q.npc && (d > 26 || !this.armed(a) || s.rush < 0.35) && q !== s.foe) continue;
      if (q.hide && q !== s.foe && d > 6 && (Math.hypot(q.b.vx, q.b.vz) < 3 || d > 22)) continue;
      const v = d * (q.down ? 2.2 : 1) * (q === s.foe ? 0.7 : 1);
      if (v > bd) continue;
      const off = Math.abs(angDiff(Math.atan2(dx, dz), a.yaw)), sp = Math.hypot(q.b.vx, q.b.vz);
      // footsteps behind you; a corner of the eye; somebody still in long grass, easily missed
      if (off > 0.95 && q !== s.foe) {
        if (d < 13 && sp > 4 && !q.crouch && s.r() < 0.35 + s.skill * 0.5 && !s.foe) (s.gaze = Math.atan2(dx, dz)), (s.gazeT = 0.8), (s.gazeP = 0);
        continue;
      }
      if (q !== s.foe && s.r() < clamp((d - 22) / 90) * (sp < 1 ? (q.crouch ? 0.97 : 0.75) : 0.4) * (off > 0.5 ? 1.2 : 1)) continue;
      if (n++ > 3) break;
      if (!this.canSee(a, q)) continue;
      best = q;
      bd = v;
    }
    if (best && best !== s.foe && M.t - a.lastHurt > 3) {
      // not everybody in sight is worth the bother: too far for what's in the bag, or not in the mood
      const d = this.gap(a, best), t = s.leave.get(best.id);
      if (t !== undefined && M.t < t && d > 18) return;
      const reach = Math.max(...a.slots.map((q) => ({ sniper: 170, ar: 72, launcher: 45, pistol: 34, smg: 34, shotgun: 20 })[WEAPONS[q?.id ?? '']?.kind ?? ''] ?? 8));
      const keen = (best.bot ? clamp(M.pace() * 2.6, 0.2, 1) : 1) * (0.25 + s.rush * 0.75) * (M.zone.phase >= 3 ? 1.5 : M.zone.phase <= 0 ? 0.7 : 1) * (best.down ? 0.6 : 1) * (a.hp + a.sh > 80 ? 1 : 0.55);
      if (d > reach || (d > (best.bot && M.pace() < 0.25 ? 9 : 20) && s.r() > keen)) return void s.leave.set(best.id, M.t + 4 + s.r() * 7);
    }
    if (best && best !== s.foe && (!s.foe || !s.vis || bd < this.gap(a, s.foe) * 0.6)) this.notice(a, s, best);
  }
  private won(a: Actor, s: Mind) {
    const M = this.m;
    s.kills = a.kills;
    s.foe = null;
    s.vis = false;
    s.plan = 0;
    const quiet = !M.actors.some((q) => q !== a && q.alive && !M.friends(a, q) && !q.air && this.gap(a, q) < 26);
    if (quiet && s.r() < s.goof * 0.9) s.r() < 0.45 ? (s.duck = 1 + s.r()) : ((s.party = 1.6 + s.r() * 2.4), (s.partyAt = Math.floor(s.r() * 3)));
  }

  // ------------------------------------------------------------------------------- pockets
  private worth(a: Actor, id: string, tier: number): number {
    const W = WEAPONS[id];
    if (W) {
      const base = { ar: 10, shotgun: 9.5, smg: 8.5, sniper: 6.5, launcher: 6, pistol: 4 }[W.kind], twin = a.slots.filter((q) => q && q.id !== id && WEAPONS[q.id]?.kind === W.kind).length + (a.slots.filter((q) => q?.id === id).length > 1 ? 1 : 0);
      return (base + tier * 2.4) * (twin ? 0.5 : 1);
    }
    return { bream: 6.5, sprat: 5, gale: 2.5, spring: 2, thorn: 2, bush: 2, rod: 0, broth: 7.5, tonic: 8, dram: 7, wraps: 5.5, jar: 4, grapnel: 5.5, updraft: 3.5, nest: 5, flare: 6 }[id] ?? 1;
  }
  private worst(a: Actor): { n: number; v: number } {
    let n = -1, v = 1e9;
    a.slots.forEach((q, k) => {
      const w = q ? this.worth(a, q.id, q.tier) : -1;
      if (w < v) (v = w), (n = k);
    });
    return { n, v };
  }
  private wants(a: Actor, d: Drop): number {
    if (d.kind === 'a') {
      const W = a.slots.some((q) => q && WEAPONS[q.id]?.ammo === (d.item as AmmoT));
      return W && a.ammo[d.item as AmmoT] < 90 ? 0.8 : 0;
    }
    if (d.kind === 'm') return !this.m.bare && a.mats[d.item as Mat] < 250 ? 0.7 : 0;
    if (d.kind === 'g') return 0.8;
    if (d.kind === 'k') return 1.5;
    if (d.kind === 'f') return this.m.fits(a, d) && a.hp + a.sh < 170 ? 0.5 : 0;
    if (d.kind === 'p') return this.m.friends(a, this.m.byId.get(+d.item) ?? a) && !this.m.byId.get(+d.item)?.alive ? 9 : 0;
    if (d.kind === 'i' && a.slots.some((q) => q?.id === d.item && q.n < ITEMS[d.item].stack)) return 1.4;
    const same = a.slots.find((q) => q?.id === d.item);
    if (same && d.kind === 'w') return d.tier > same.tier ? 1.5 : 0;
    const v = this.worth(a, d.item, d.tier), w = this.worst(a);
    return w.v < 0 ? (d.kind === 'w' && !a.slots.some((q) => q && WEAPONS[q.id]) ? 4 : 1.2 + v * 0.06) : v > w.v + 1.2 ? 1.2 : 0;
  }
  private gun(a: Actor, s: Mind, d: number) {
    if (a.use > 0 || a.swing > 0 || s.swap > 0) return;
    let best = 0, bs = -1;
    a.slots.forEach((q, n) => {
      const W = q && WEAPONS[q.id];
      if (!W || !q) return;
      const k = W.kind, f = k === 'shotgun' ? (d < 8 ? 3.2 : d < 14 ? 1.4 : 0.15) : k === 'smg' ? (d < 22 ? 2.3 : 0.8) : k === 'ar' ? (d < 8 ? 1.6 : 2.2) : k === 'sniper' ? (d > 40 ? 2.7 : 0.25) : k === 'pistol' ? 0.9 : d > 9 && d < 45 ? 1.5 : 0.05;
      // an empty gun at close range is worse than the next one along: that's the swap people make
      const v = f * (1 + q.tier * 0.1) * (q.mag > 0 ? (a.cur === n + 1 && a.cool > 0.55 && d < 9 ? 0.55 : 1) : d < 18 ? 0.3 : 0.75) * (a.cur === n + 1 ? 1.12 : 1);
      if (v > bs) (bs = v), (best = n + 1);
    });
    if (best && best !== a.cur) this.m.select(a, best), (s.swap = lerp(0.8, 0.3, s.skill));
  }
  private armed = (a: Actor) => a.slots.some((q) => q && WEAPONS[q.id]);
  private cure(a: Actor): number {
    let n = -1, v = 0;
    a.slots.forEach((q, k) => {
      const I = q && ITEMS[q.id];
      if (!I || I.thrown || I.hook || I.flare || I.rod || I.wear) return;
      const w = I.sh && a.sh < I.shMax! - 5 ? 3 - (a.hp < 40 ? 1.5 : 0) : I.hp && a.hp < I.hpMax! - 12 ? 2 : 0;
      if (w > v) (v = w), (n = k);
    });
    return n;
  }
  /** drink or bandage, if there's reason to */
  private mend(a: Actor, i: Input): boolean {
    if (a.use > 0) return (i.fire = true);
    const n = this.cure(a);
    if (n < 0) return false;
    if (a.cur !== n + 1) this.m.select(a, n + 1);
    i.fire = a.draw <= 0;
    return true;
  }

  // ------------------------------------------------------------------------------- building
  private matOf(a: Actor): Mat | null {
    return a.mats.wood >= 10 ? 'wood' : a.mats.stone >= 10 ? 'stone' : a.mats.metal >= 10 ? 'metal' : null;
  }
  private mats = (a: Actor) => a.mats.wood + a.mats.stone + a.mats.metal;
  /** pieces go down one key at a time */
  private laying(a: Actor, s: Mind, dt: number) {
    s.qt -= dt;
    if (!s.q.length) {
      if (a.build) (a.build = false), (a.draw = 0.12);
      return;
    }
    a.build = true;
    a.reload = a.use = 0;
    while (s.q.length && s.qt <= 0) {
      const c = s.q.shift()!, m = this.matOf(a);
      if (!m) return void (s.q = []);
      if (this.m.raise(a, c.k, c.i, c.j, c.l, c.r, m)) (s.qt += lerp(0.34, 0.085, s.skill) * (0.8 + s.r() * 0.5)), (s.built = this.m.t);
    }
    s.qt = Math.max(s.qt, 0);
  }
  private ghost(a: Actor, k: PieceKind, yaw: number, pitch = 0): Cell {
    const was = a.yaw;
    a.yaw = yaw;
    const g = Match.ghost(a, k, pitch);
    a.yaw = was;
    return { k, ...g };
  }
  private boxUp(a: Actor, s: Mind, yaw: number) {
    const b = a.b, i = Math.floor((b.x + HALF) / G), l = Math.floor((b.z + HALF) / G), j = Math.floor((b.y + (b.on ? 0.6 : 1.4)) / H);
    const w: (Cell & { a: number })[] = [{ k: 'wall', i, j, l: l + 1, r: 0, a: 0 }, { k: 'wall', i: i + 1, j, l, r: 1, a: Math.PI / 2 }, { k: 'wall', i, j, l, r: 0, a: Math.PI }, { k: 'wall', i, j, l, r: 1, a: -Math.PI / 2 }];
    w.sort((p, q) => Math.abs(angDiff(p.a, yaw)) - Math.abs(angDiff(q.a, yaw)));
    s.q = [...w.slice(0, s.skill < 0.25 ? 2 : 4)];
    if (s.skill > 0.4) s.q.push({ k: 'cone', i, j: j + 1, l, r: 0 });
    s.box = { i, j, l, t: this.m.t, peek: null, pt: 1 + s.r(), n: 0 };
  }

  // ------------------------------------------------------------------------------- fighting
  private fight(a: Actor, s: Mind, i: Input, dt: number) {
    const M = this.m, f = s.foe!, b = a.b, S = M.w.solids, at = s.vis ? f.b : s.last!, dx = at.x - b.x, dz = at.z - b.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), hurt = M.t - a.lastHurt, mats = this.mats(a);
    const me = a.hp + a.sh, them = f.hp + f.sh, armed = this.armed(a);
    if (!armed) return this.unarmed(a, s, i, dt, d, to);
    // what to do about it, reconsidered every second or so
    s.tacT -= dt;
    if (s.tacT <= 0 || (hurt < 0.12 && s.tactic === 'trade' && s.tacT < 1.1)) {
      s.tacT = 0.9 + s.r() * 1.5;
      const ahead = (me - them) / 100, u = s.r(), far = d > 26;
      if (s.box && !s.q.length && this.inBox(a, s)) s.tactic = 'box';
      else if (me < 55 && s.builds > 0.3 && mats >= 40 && hurt < 2.5 && u < 0.35 + s.builds * 0.6) (s.tactic = 'box'), this.boxUp(a, s, to);
      else if (me < 60 && ahead < -0.1 && u < 0.75 - s.rush * 0.4) s.tactic = 'flee';
      else if (f.down && s.rush < 0.7) s.tactic = 'trade';
      else if (mats >= 50 && s.builds > 0.45 && (at.y > b.y + 2.4 || (d > 9 && d < 45 && u < s.builds * 0.55)) && s.vis) s.tactic = 'high';
      else if (ahead > 0.25 - s.rush * 0.6 && d < 60 && u < 0.35 + s.rush * 0.5) s.tactic = 'push';
      else s.tactic = far && u < 0.6 ? 'hold' : 'trade';
      // a wall thrown up the instant they're hit
      if (hurt < 0.5 && mats >= 10 && s.tactic !== 'box' && s.r() < 0.2 + s.builds * 0.75 && M.t - s.built > 0.8 && d > 5) {
        s.q.push(this.ghost(a, 'wall', to));
        if (s.builds > 0.55 && d > 8 && s.r() < 0.6) s.q.push(this.ghost(a, 'ramp', to));
      }
    }
    if (s.tactic === 'box') return this.boxed(a, s, i, dt, d, to, at);
    if (s.tactic === 'flee') return this.flee(a, s, i, dt, to, d);
    // out of sight a while: mend, load, or go and find them
    if (!s.vis && s.lost > 0.7 && d > 6) {
      if (me < 110 && this.cure(a) >= 0 && s.rush < 0.85 && this.mend(a, i)) {
        i.crouch = true;
        this.turn(a, s, i, to + Math.sin(M.t * 1.4) * 0.35, 0, dt, 4);
        return;
      }
      if (this.lob(a, s, i, dt, d, to, at)) return;
    } else if (a.use > 0) {
      // caught with a bottle in hand: drop it unless it's nearly down
      if (a.use < 0.75) a.use = 0;
      else i.fire = true;
    }
    this.gun(a, s, d);
    this.aim(a, s, i, dt, at, d);
    this.trigger(a, s, i, dt, at, d);
    // feet
    const W = WEAPONS[a.held], like = W ? ({ shotgun: 4.5, smg: 11, ar: 24, sniper: 62, pistol: 14, launcher: 20 } as const)[W.kind] : 3;
    s.sideT -= dt;
    if (s.sideT <= 0) {
      s.side = s.r() < 0.1 ? 0 : s.r() < 0.72 ? -Math.sign(s.side || 1) : Math.sign(s.side || 1);
      s.sideT = lerp(0.7, 0.28, s.skill) * (0.6 + s.r() * 1.4);
    }
    i.mx = s.side;
    i.mz = 0;
    if (s.tactic === 'push' || !s.vis) {
      // go after them, round corners and up stairs
      const w = this.route(a, s, dt, s.vis ? { x: f.b.x, y: f.b.y, z: f.b.z } : s.last!);
      this.walk(i, i.yaw, w.x - b.x, w.z - b.z);
      if (s.vis && d < 14) i.mx = i.mx || s.side;
      i.sprint = d > 16 && !s.vis;
      if (!s.vis && d < 3 && s.lost > 1.2) s.foe = null;
      if (s.vis && d > 9 && mats > 90 && s.builds > 0.5 && M.t - s.built > 0.55 && hurt < 1.5) s.q.push(this.ghost(a, 'wall', to), this.ghost(a, 'ramp', to));
    } else if (s.tactic === 'high' && mats >= 10) {
      i.mz = 1;
      i.mx = 0;
      if (b.ground && !s.q.length && M.t - s.built > lerp(0.5, 0.24, s.skill)) {
        if (b.y > at.y + 6.5) s.tactic = 'trade';
        else s.builds > 0.7 && mats > 60 ? s.q.push(this.ghost(a, 'wall', to), this.ghost(a, 'ramp', to)) : s.q.push(this.ghost(a, 'ramp', to));
      }
    } else if (d > like * 1.35) i.mz = s.tactic === 'hold' ? 0 : 1;
    else if (d < like * 0.5) i.mz = -1;
    if (s.tactic === 'hold' && s.vis) (i.mx = s.sideT > 0.35 ? s.side : 0), (i.crouch = d > 30 && s.skill > 0.3 && hurt > 1.5);
    // jumping about up close; a burst of crouching, from those who do that
    if (s.vis && d < 12 && s.jumpT <= 0 && b.ground) (i.jump = !a.jumpHeld), (s.jumpT = lerp(2.4, 0.75, s.skill) * (0.7 + s.r()));
    s.jumpT -= dt * 0.5;
    if (s.vis && d < 25 && s.skill > 0.6 && s.duck <= 0 && s.r() < dt * 0.25) s.duck = 0.5;
    this.free(a, s, i, dt, at.x, at.z);
    void S;
  }
  private unarmed(a: Actor, s: Mind, i: Input, dt: number, d: number, to: number) {
    const M = this.m;
    // nothing to fight with: swing at them if they're on top of you, else find something, quickly
    if (d < 4 && s.rush > 0.35) {
      if (a.cur) M.select(a, 0);
      this.turn(a, s, i, to, 0, dt, 7);
      i.fire = d < 3;
      i.mz = 1;
      i.mx = s.side;
      return;
    }
    if (s.goal?.k !== 'take' && s.goal?.k !== 'chest') s.plan = 0;
    this.live(a, s, i, dt, false);
    i.sprint = true;
  }
  private aim(a: Actor, s: Mind, i: Input, dt: number, at: Pt, d: number) {
    const f = s.foe!, b = a.b, W = WEAPONS[a.held], lat = s.vis ? Math.abs(f.b.vx * (b.z - at.z) - f.b.vz * (b.x - at.x)) / (d * d + 1) : 0;
    // the hand wanders, settles the longer they're in view, and lags somebody who keeps changing direction
    const size = lerp(0.066, 0.0125, s.skill ** 0.62) * (1 + 1.5 * Math.exp(-s.seen * lerp(0.9, 2.6, s.skill))) * (1 + lat * lerp(2.4, 0.9, s.skill)) * (Math.hypot(b.vx, b.vz) > 5 ? 1.25 : 1) * (a.aim ? 0.85 : 1.1), k = Math.exp(-lerp(2.4, 5.5, s.skill) * dt), n = Math.sqrt(1 - k * k);
    const g = () => s.r() + s.r() + s.r() - 1.5;
    s.ex = s.ex * k + g() * 2 * size * n;
    s.ey = s.ey * k + g() * 1.2 * size * n;
    const lead = W?.speed ? d / W.speed : 0, lag = lerp(0.11, 0.03, s.skill), px = at.x + (s.vis ? f.b.vx * (lead - lag) : 0), pz = at.z + (s.vis ? f.b.vz * (lead - lag) : 0);
    const low = f.down ? 0.4 : f.slide > 0 ? 0.5 : f.crouch ? 0.75 : s.skill > 0.6 && W?.kind !== 'shotgun' ? 1.42 : 1.12, ty = at.y + low + (W?.speed ? (W.blast ? 8 : 2.5) * lead * lead : 0);
    this.turn(a, s, i, Math.atan2(px - b.x, pz - b.z) + s.ex, Math.atan2(ty - a.eye, Math.max(0.5, d)) + s.ey, dt, lerp(4.6, 9.5, s.skill));
    i.aim = !!W && s.vis && d > (W.kind === 'shotgun' ? 99 : W.kind === 'smg' ? 14 : 9);
  }
  private trigger(a: Actor, s: Mind, i: Input, dt: number, at: Pt, d: number) {
    const W = WEAPONS[a.held], sl = a.slot, b = a.b;
    if (!W || !sl) return;
    if (sl.mag <= 0) return;
    const on = Math.abs(angDiff(Math.atan2(at.x - b.x, at.z - b.z), i.yaw)) < 0.055 + 0.55 / d;
    s.burst -= dt;
    if (s.vis && on) {
      if (W.kind === 'shotgun') i.fire = d < 13;
      else if (W.kind === 'sniper' || W.kind === 'launcher') i.fire = s.seen > lerp(1, 0.4, s.skill) && (a.aim || W.kind === 'launcher');
      else {
        // hold it down close in, tap it at range
        const hold = d < 12 ? 1.6 : d < 30 ? 0.65 : 0.28, rest = d < 12 ? 0.1 : d < 30 ? 0.22 : 0.4;
        if (s.burst < -rest * lerp(1.7, 0.8, s.skill)) s.burst = hold * (0.6 + s.r() * 0.8);
        i.fire = s.burst > 0;
      }
    } else if (!s.vis && s.lost < 2.6 && s.lost > 0.15 && d < 40 && s.rush > 0.3 && W.auto) {
      // they ducked behind something they built: shoot it out
      const h = this.m.w.solids.ray(b.x, a.eye, b.z, Math.sin(i.yaw) * Math.cos(i.pitch), Math.sin(i.pitch), Math.cos(i.yaw) * Math.cos(i.pitch), d + 1), p = h?.solid?.ref as Piece | undefined;
      if (p && 'key' in p && !p.static && p.owner !== a.id) i.fire = true;
    }
    if (!s.vis && s.lost > 1.4 && sl.mag < W.mag * 0.5) i.reload = true;
  }
  /** a jar over the wall at someone hiding */
  private lob(a: Actor, s: Mind, i: Input, dt: number, d: number, to: number, at: Pt): boolean {
    const n = a.slots.findIndex((q) => q?.id === 'jar');
    if (n < 0 || s.toss > 0 || d < 8 || d > 30 || s.lost > 4) return false;
    if (a.cur !== n + 1) this.m.select(a, n + 1);
    const v = 19, g = 18, h = at.y - a.eye, q = v ** 4 - g * (g * d * d + 2 * h * v * v), p = q > 0 ? Math.atan((v * v - Math.sqrt(q)) / (g * d)) : 0.6;
    this.turn(a, s, i, to, p - 0.2, dt, 6);
    if (Math.abs(angDiff(to, a.yaw)) < 0.07 && Math.abs(a.pitch - (p - 0.2)) < 0.06 && a.draw <= 0) {
      i.fire = !a.fireHeld;
      if (i.fire) s.toss = 0.9 + s.r() * 4;
    }
    return true;
  }
  private flee(a: Actor, s: Mind, i: Input, dt: number, to: number, d: number) {
    const M = this.m, b = a.b, nest = a.slots.findIndex((q) => q?.id === 'nest');
    // a lookout thrown down at their own feet
    if (nest >= 0 && s.toss <= 0 && s.vis && d > 7 && b.ground && a.use <= 0.5) {
      if (a.cur !== nest + 1) M.select(a, nest + 1);
      this.turn(a, s, i, to, -1.1, dt, 9);
      if (a.pitch < -0.8 && a.draw <= 0) (i.fire = !a.fireHeld), i.fire && (s.toss = 6);
      return;
    }
    if ((!s.vis && s.lost > 0.6 && d > 9) || a.use > 0) {
      if (this.mend(a, i)) {
        i.crouch = true;
        this.turn(a, s, i, to, 0, dt, 4);
        return;
      }
      if (s.lost > 3) s.foe = null;
    }
    // away from them, but not out into the squall
    const Z = M.zone, zx = Z.nx - b.x, zz = Z.nz - b.z, zl = Math.hypot(zx, zz) || 1, pull = Z.phase >= 0 ? clamp(zl / Math.max(20, Z.nr)) : 0, wx = -Math.sin(to) + (zx / zl) * pull * 0.9, wz = -Math.cos(to) + (zz / zl) * pull * 0.9, w = this.route(a, s, dt, { x: b.x + wx * 22, y: b.y, z: b.z + wz * 22 });
    const yaw = Math.atan2(w.x - b.x, w.z - b.z);
    this.turn(a, s, i, yaw + s.side * 0.2, 0, dt, 6);
    this.walk(i, i.yaw, w.x - b.x, w.z - b.z);
    i.sprint = true;
    if (b.ground && s.jumpT <= 0) (i.jump = !a.jumpHeld), (s.jumpT = 0.6 + s.r());
    if (s.vis && s.builds > 0.2 && this.mats(a) >= 10 && M.t - s.built > 1.1 && s.r() < 0.5) s.q.push(this.ghost(a, 'wall', to));
    this.free(a, s, i, dt, w.x, w.z);
  }
  private inBox(a: Actor, s: Mind) {
    const x = s.box!.i * G - HALF + G / 2, z = s.box!.l * G - HALF + G / 2;
    return Math.abs(a.b.x - x) < 2.1 && Math.abs(a.b.z - z) < 2.1;
  }
  private boxed(a: Actor, s: Mind, i: Input, dt: number, d: number, to: number, at: Pt) {
    const M = this.m, x = s.box;
    if (!x || !this.inBox(a, s)) return void ((s.box = null), (s.tactic = 'trade'), (s.tacT = 0));
    const b = a.b, cx = x.i * G - HALF + 2, cz = x.l * G - HALF + 2, B = M.w.built;
    if (Math.hypot(cx - b.x, cz - b.z) > 0.5) this.walk(i, a.yaw, cx - b.x, cz - b.z);
    if (s.q.length) return void this.turn(a, s, i, to, 0, dt, 6);
    const r = Math.abs(Math.sin(to)) > 0.707 ? 1 : 0, w = B.get('wall', x.i + (r && Math.sin(to) > 0 ? 1 : 0), x.j, x.l + (!r && Math.cos(to) > 0 ? 1 : 0), r);
    // knocked through: patch it, or come out fighting
    if (!w && !x.peek) {
      if (this.mats(a) >= 10 && s.r() < 0.35 + s.builds * 0.5 && x.n++ < 6) return void s.q.push({ k: 'wall', i: x.i + (r && Math.sin(to) > 0 ? 1 : 0), j: x.j, l: x.l + (!r && Math.cos(to) > 0 ? 1 : 0), r });
      (s.box = null), (s.tactic = 'trade'), (s.tacT = 1);
      return;
    }
    if (!x.peek) {
      if (this.mend(a, i)) return void (this.turn(a, s, i, to + Math.sin(M.t) * 0.4, 0.05, dt, 4), (i.crouch = s.skill > 0.5));
      this.gun(a, s, d);
      const W = WEAPONS[a.held], sl = a.slot;
      if (W && sl && (sl.mag < W.mag * 0.8 || a.reload > 0)) return void ((i.reload = true), this.turn(a, s, i, to, 0, dt, 4));
    }
    x.pt -= dt;
    this.gun(a, s, d);
    if (x.peek && !x.peek.dead) {
      // a window cut in their own wall: a few shots through it, then shut
      this.aim(a, s, i, dt, { x: at.x, y: at.y, z: at.z }, d);
      this.trigger(a, s, i, dt, at, d);
      if (x.pt <= 0 || M.t - a.lastHurt < 0.15) {
        M.act({ t: 'edit', id: x.peek.id, v: 'solid' });
        x.peek = null;
        x.pt = 0.5 + s.r() * 1.2;
        if (++x.n > 3) (s.box = null), (s.tactic = 'push'), (s.tacT = 3);
      }
      return;
    }
    x.peek = null;
    this.turn(a, s, i, to, 0, dt, 6);
    if (x.pt <= 0 && w && !w.static && w.owner === a.id) {
      const last = s.lost > 5 || s.rush > 0.75 || !s.foe;
      M.act({ t: 'edit', id: w.id, v: last || s.skill < 0.3 ? 'door' : 'window' });
      if (last || s.skill < 0.3) (s.box = null), (s.tactic = 'push'), (s.tacT = 3);
      else (x.peek = w), (x.pt = 1 + s.r() * 1.4), (s.react = 0.1);
    }
  }

  /** a column of wind near enough that comes out at about this height */
  private wind(b: { x: number; y: number; z: number }, to: Pt) {
    let best = 48, v = null;
    for (const q of this.m.w.isl.lifts) { const ox = q.x - to.x, oz = q.z - to.z; if (ox > 24 || ox < -24 || oz > 24 || oz < -24 || q.y1 <= to.y) continue; const off = Math.hypot(q.x - to.x, q.z - to.z), d = Math.hypot(q.x - b.x, q.z - b.z) + off; if (off < 24 && d < best && q.y1 > to.y && q.y1 - to.y < 26 && b.y > q.y0 - 3 && b.y < q.y1 - 1 && b.y < q.y0 + 4 + (Math.hypot(q.x - b.x, q.z - b.z) < q.r ? 99 : 0)) (best = d), (v = q); }
    return v;
  }
  // ------------------------------------------------------------------------------- getting there
  private route(a: Actor, s: Mind, dt: number, to: Pt): Pt {
    const b = a.b;
    // well above: go up on the wind, if there is one, and off it once there's floor to come down on
    if (to.y > b.y + 4 || !b.ground) { const v = this.wind(b, to); if (v) { if (Math.hypot(v.x - b.x, v.z - b.z) < v.r) { s.at = this.m.t; s.path = []; s.pathT = 0; return b.y > to.y + 1.2 ? to : { x: v.x, y: b.y, z: v.z }; } to = { x: v.x, y: v.y0, z: v.z }; } }
    const d = Math.hypot(to.x - b.x, to.z - b.z);
    // nowhere in four seconds, with nothing else going on: whatever it is, it can't be got to from here
    if (Math.hypot(b.x - s.ax, b.z - s.az) > 1.5 || a.use > 0 || s.pause > 0 || s.foe || a.ride || a.rope) (s.ax = b.x), (s.az = b.z), (s.at = this.m.t);
    else if (s.goal && this.m.t - s.at > 4 && (s.goal.k === 'take' || s.goal.k === 'chest' || s.goal.k === 'go')) {
      s.bad.set(this.name(s.goal), this.m.t);
      s.goal = null;
      s.plan = 0;
      s.at = this.m.t;
    }
    s.pathT -= dt;
    if (s.find?.done) {
      s.path = s.find.path;
      s.pi = 0;
      s.find = null;
      // skip what was walked while waiting for it
      for (let k = Math.min(s.path.length - 1, 12); k > 0; k--) if (Math.hypot(s.path[k].x - b.x, s.path[k].z - b.z) < 1.2 && Math.abs(s.path[k].y - b.y) < 1.2) { s.pi = k; break; }
    }
    const moved = !s.pathTo || Math.hypot(s.pathTo.x - to.x, s.pathTo.z - to.z) > Math.max(1.6, d * 0.12) || Math.abs(s.pathTo.y - to.y) > 2;
    if (!s.find && (s.pathT <= 0 || (moved && s.pathT < 2.2))) {
      s.pathT = 3 + s.r() * 1.5;
      s.pathTo = { ...to };
      let t = to;
      if (d > DRY) {
        // the next stretch of a long way
        const x = b.x + ((to.x - b.x) / d) * 30, z = b.z + ((to.z - b.z) / d) * 30;
        t = { x: Math.round(x), z: Math.round(z), y: this.m.w.solids.floorAt(x, z, b.y + 6, 0.1).y };
      }
      s.find = this.nav.find({ x: b.x, y: b.y, z: b.z }, t);
    }
    while (s.pi < s.path.length - 1 && Math.hypot(s.path[s.pi].x - b.x, s.path[s.pi].z - b.z) < 0.85 && Math.abs(s.path[s.pi].y - b.y) < 1.25) s.pi++;
    const p = s.path[s.pi];
    if (!p || (s.pi >= s.path.length - 1 && Math.hypot(p.x - b.x, p.z - b.z) < 1)) {
      // at the end of the way and still a floor off: there's no getting to it
      if (p && s.goal && !s.find && Math.abs(to.y - b.y) > 2.3 && Math.hypot(to.x - b.x, to.z - b.z) < 2.5 && to === (s.goal as Pt)) s.bad.set(this.name(s.goal), this.m.t), (s.goal = null), (s.plan = 0);
      return to;
    }
    if (Math.hypot(p.x - b.x, p.z - b.z) > 7) (s.path = []), (s.pathT = Math.min(s.pathT, 0.2));
    return p;
  }
  private free(a: Actor, s: Mind, i: Input, dt: number, tx: number, tz: number) {
    const b = a.b, moved = Math.hypot(b.x - s.lx, b.z - s.lz), push = Math.abs(i.mz) + Math.abs(i.mx) > 0.4;
    s.lx = b.x;
    s.lz = b.z;
    if (push && moved < 1.5 * dt && a.use <= 0 && !a.mantle) s.stuck += dt;
    else s.stuck = Math.max(0, s.stuck - dt * 2.5);
    if (b.wall > 1 && b.ground && s.stuck > 0.12) i.jump = !a.jumpHeld;
    if (s.stuck > 0.55) (i.mx = s.side || 1), (s.pathT = Math.min(s.pathT, 0.3));
    if (s.stuck > 1.2 && s.hack <= 0) (s.hack = 1.6), s.tries++;
    if (s.hack > 0) {
      // through it, then
      s.hack -= dt;
      if (a.cur) this.m.select(a, 0);
      i.fire = true;
      this.turn(a, s, i, Math.atan2(tx - b.x, tz - b.z), -0.12, dt, 6);
      i.mx = 0;
      i.mz = 1;
      if (s.hack <= 0) {
        s.stuck = 0;
        s.side *= -1;
        s.pathT = 0;
        if (s.tries > 1) {
          s.tries = 0;
          if (s.goal) s.bad.set(this.name(s.goal), this.m.t);
          s.goal = null;
          s.plan = 0;
        }
      }
    }
  }
  private name = (g: Goal) => `${g.k}${(g.ref as { id?: number } | undefined)?.id ?? Math.round(g.x) + ',' + Math.round(g.z)}`;
  private isBad = (s: Mind, k: string) => this.m.t - (s.bad.get(k) ?? -99) < 45;

  // ------------------------------------------------------------------------------- the rest of life
  private minds = 0;
  private live(a: Actor, s: Mind, i: Input, dt: number, rush: boolean) {
    const M = this.m, b = a.b, W = WEAPONS[a.held], calm = M.t - a.lastHurt > 4, foe = s.foe && s.react > 0;
    if (a.lifting) {
      const v = M.byId.get(a.lifting);
      if (v) this.turn(a, s, i, Math.atan2(v.b.x - b.x, v.b.z - b.z), -0.7, dt, 5);
      i.crouch = true;
      if (s.foe && s.vis && M.t - a.lastHurt < 0.3) a.lifting = a.lift = 0;
      return;
    }
    if (foe) {
      // a double take: the feet carry on while the eyes come round
      this.turn(a, s, i, Math.atan2(s.last!.x - b.x, s.last!.z - b.z), 0, dt, 5);
      if (s.goal) this.walk(i, i.yaw, s.goal.x - b.x, s.goal.z - b.z);
      return;
    }
    if (s.party > 0 && calm && !rush) {
      s.party -= dt;
      a.emote = s.party > 0.1 ? ['dance', 'clap', 'cheer3', 'd:windmill', 'd:hornpipe', 'd:reel', 'd:gull', 'd:stomp', 'cheer4', 'd:star'][(s.partyAt + a.id) % 10] : '';
      return;
    }
    // a friend dancing is hard to resist
    if (M.size > 1 && calm && !rush && s.r() < dt * 0.5) { const p = M.mates(a).find((q) => q.emote && this.gap(a, q) < 9); if (p) (s.party = 2 + s.r() * 2), (s.partyAt = 0); }
    if (s.pause > 0) {
      // sorting the bag out
      s.pause -= dt;
      const [y, p] = this.gazing(a, s, dt, a.yaw);
      this.turn(a, s, i, y, p, dt, 3);
      if (W && a.slot!.mag < W.mag) i.reload = true;
      return;
    }
    if (!rush && W && a.slot!.mag < W.mag * 0.85) i.reload = true;
    if (!rush && calm && (a.sh < 50 || a.hp < 78) && !(s.heard && M.t - s.heard.t < 2 && Math.hypot(s.heard.x - b.x, s.heard.z - b.z) < 20) && this.mend(a, i)) {
      const [y, p] = this.gazing(a, s, dt, a.yaw);
      this.turn(a, s, i, y, p, dt, 2.5);
      i.crouch = s.skill > 0.4 && M.zone.phase > 0;
      return;
    }
    if (s.goal?.k !== 'chop' && a.cur === 0 && this.armed(a) && s.hack <= 0 && M.zone.phase >= 0) this.gun(a, s, 24);
    s.plan -= dt;
    // (making up a mind means looking all round: on a slow machine only one of them does so in any one picture, and the rest carry on)
    if (!s.goal || (s.plan <= 0 && (!M.thrift || this.minds++ < 1))) this.choose(a, s, rush);
    const g = s.goal;
    if (!g) return;
    if (g.ref && (g.k === 'mate' || g.k === 'skiff')) { const q = (g.ref as Actor | Skiff).b; (g.x = q.x), (g.y = q.y), (g.z = q.z); }
    const dd = Math.hypot(g.x - b.x, g.z - b.z), level = Math.abs(g.y - b.y) < 2.3 || g.k === 'go' || g.k === 'sound';
    if (this.arrive(a, s, i, dt, g, dd, level)) return;
    const w = this.route(a, s, dt, g), way = Math.atan2(w.x - b.x, w.z - b.z), [gy, gp] = dd < 7 && g.k !== 'go' && g.k !== 'camp' ? [Math.atan2(g.x - b.x, g.z - b.z), -0.25] : this.gazing(a, s, dt, way);
    this.turn(a, s, i, gy, gp, dt, 3.4 + s.skill * 1.8);
    this.walk(i, i.yaw, w.x - b.x, w.z - b.z);
    const careful = g.k === 'sound' && dd < 45;
    i.sprint = (rush || dd > 9) && !careful && (i.mz > 0.5) && (a.stamina > 0.35 || s.lost < 9 || rush);
    // an axe swung at whatever's on the way: how most timber is got
    if (!M.bare && !careful && !rush && !s.foe && dd > 3 && this.mats(a) < 60 + s.builds * 420 && s.hack <= 0) {
      let hit = false;
      M.w.solids.near(b.x + Math.sin(i.yaw) * 1.5, b.z + Math.cos(i.yaw) * 1.5, 0.8, (q) => { const r = q.ref as Prop | Piece | null; if (r && q.y1 > b.y + 0.5 && q.y0 < b.y + 1.6 && ('key' in r ? r.static && !r.owner : r.mat)) hit = true; });
      if (hit) {
        if (a.cur) M.select(a, 0);
        i.fire = true;
        i.sprint = false;
      }
    }
    // a slide down a slope, for the fun of it
    if (i.sprint && s.skill > 0.45 && b.ground && s.r() < dt * 0.22) s.duck = 0.18;
    this.free(a, s, i, dt, w.x, w.z);
  }
  /** what to do on reaching the thing; true while busy with it */
  private arrive(a: Actor, s: Mind, i: Input, dt: number, g: Goal, dd: number, level: boolean): boolean {
    const M = this.m, b = a.b, face = (p = -0.6) => this.turn(a, s, i, Math.atan2(g.x - b.x, g.z - b.z), p, dt, 5.5), next = (t = 0) => ((s.goal = null), (s.plan = t), (s.dwell = 0), (s.tries = 0), true);
    switch (g.k) {
      case 'take': {
        const d = g.ref as Drop;
        if (!M.drops.has(d.id)) return next();
        if (dd > 1.5 || !level) return false;
        face();
        s.dwell += dt;
        if (!'amgkf'.includes(d.kind) && s.dwell < lerp(0.5, 0.16, s.skill)) return true;
        if ((d.kind === 'w' || (d.kind === 'i' && !M.fits(a, d))) && a.slots.every(Boolean)) a.cur = this.worst(a).n + 1;
        M.act({ t: 'take', id: d.id, by: a.id });
        // (what they've just put down for it isn't wanted again)
        for (const q of M.drops.values()) if (M.t - q.born < 0.05 && Math.hypot(q.x - b.x, q.z - b.z) < 2) s.bad.set('take' + q.id, M.t + 60);
        if (s.r() < 0.12 && M.zone.phase < 2) s.pause = 0.5 + s.r() * 1.2;
        return next(0.1);
      }
      case 'chest': {
        const c = g.ref as Chest;
        if (c.open) return next();
        if (dd > 2 || !level) return false;
        face();
        s.dwell += dt;
        if (s.dwell < lerp(0.8, 0.35, s.skill)) return true;
        M.act({ t: 'chest', id: c.id, by: a.id });
        s.pause = 0.25;
        return next(0);
      }
      case 'shop': {
        const v = g.ref as (typeof M.shops)[number], o = M.offer(v);
        if (o.cost > a.gold) return next();
        if (dd > 1.6 || !level) return false;
        s.dwell += dt;
        if (s.dwell < 0.7) return true;
        a.gold -= o.cost;
        M.act({ t: 'buy', id: v.p.id, by: a.id });
        s.bad.set('shop' + v.p.id, M.t + 60);
        return next(0.2);
      }
      case 'forge': {
        const q = g.ref as { w: Prop; n: number };
        if (dd > 1.6 || !level) return false;
        if (a.cur !== q.n + 1) M.select(a, q.n + 1);
        s.dwell += dt;
        if (s.dwell < 0.8) return true;
        M.forge(a);
        s.bad.set('forge' + q.w.id, M.t + 60);
        return next(0.1);
      }
      case 'fire': {
        const f = g.ref as (typeof M.fires)[number];
        if (a.hp > 96 || s.foe || M.t - g.t > 45) return next();
        if (dd > 1.8 || !level) return false;
        if (f.till < M.t) { if (f.till > 0) return next(); M.act({ t: 'light', id: f.p.id, by: a.id }); }
        const [y, p] = this.gazing(a, s, dt, a.yaw);
        this.turn(a, s, i, y, p, dt, 2.4);
        i.crouch = true;
        return true;
      }
      case 'chop': {
        const p = g.ref as Prop, full = a.mats.wood > 90 + s.builds * 260;
        if (p.dead || full || s.foe) return next(full ? 0 : s.r() * 0.5);
        if (dd > 2.1 + (p.solids[0] ? (p.solids[0].x1 - p.solids[0].x0) / 2 : 0)) return false;
        if (a.cur) M.select(a, 0);
        face(-0.02 + Math.sin(M.t * 2.2 + a.id) * 0.12);
        i.fire = true;
        if (dd > 1.7) i.mz = 0.4;
        return true;
      }
      case 'mate': {
        const v = g.ref as Actor;
        if (!v.alive || !v.down) return next();
        if (dd > 2.2 || !level) return false;
        if (s.foe && s.vis && s.builds > 0.3 && this.mats(a) >= 10 && M.t - s.built > 2) s.q.push(this.ghost(a, 'wall', Math.atan2(s.foe.b.x - b.x, s.foe.b.z - b.z)));
        a.lifting = v.id;
        return true;
      }
      case 'bell':
        if (!a.flags.length) return next();
        if (dd > 2.2) return false;
        a.lifting = -1;
        return true;
      case 'skiff': {
        const v = g.ref as Skiff;
        if (!M.skiffs.includes(v) || !v.seats.includes(null)) return next();
        if (dd > 2.8) return false;
        M.act({ t: 'ride', id: a.id, s: v.id, seat: v.seats.indexOf(null) });
        s.sail = { back: 0, stuck: 0 };
        s.goal = null;
        s.plan = 0;
        return true;
      }
      case 'rope': {
        if (dd > 2.2) return false;
        const q = g.ref as { r: number; u: number };
        a.rope = { r: q.r, u: q.u, d: q.u < 0.5 ? 1 : -1, v: 4 };
        return next(0);
      }
      case 'camp': {
        if (dd > 1.5) return false;
        // sit tight and watch the ways in
        const [y, p] = this.gazing(a, s, dt, a.yaw + (s.r() - 0.5) * 0.02);
        this.turn(a, s, i, y, p, dt, 2.4);
        i.crouch = true;
        return true;
      }
      case 'sound':
        if (dd < 20 || M.t - g.t > 25) return next();
        return false;
      default:
        return dd < 3 ? next(s.r() * 0.6) : false;
    }
  }
  private choose(a: Actor, s: Mind, rush: boolean) {
    const M = this.m, b = a.b, Z = M.zone, S = M.w.solids;
    s.plan = 7 + s.r() * 5;
    s.dwell = 0;
    s.pathT = 0;
    const set = (k: Goal['k'], p: { x: number; y?: number; z: number }, ref?: unknown) => void (s.goal = { k, x: p.x, y: p.y ?? S.floorAt(p.x, p.z, b.y + 8, 0.1).y, z: p.z, ref, t: M.t });
    const boss = this.boss(a), human = boss && !boss.bot;
    if (M.size > 1) {
      const v = M.mates(a).filter((q) => q.alive && q.down && this.gap(a, q) < (q.bot ? 45 : 90)).sort((p, q) => this.gap(a, p) - this.gap(a, q))[0];
      if (v && !M.actors.some((q) => q.lifting === v.id)) return set('mate', v.b, v);
      if (a.flags.length && !rush) {
        const q = M.w.ways.bells.filter((q) => Z.phase < 0 || Math.hypot(q.x - Z.x, q.z - Z.z) < Z.r - 10).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
        if (q) return set('bell', q);
      }
      if (boss?.ride && !a.ride) {
        const v2 = M.aboard(boss);
        if (v2 && v2.seats[0] !== null && v2.seats.includes(null) && this.gap(a, boss) < 16 && (human || !this.isBad(s, 'skiff' + v2.id))) return set('skiff', v2.b, v2);
      }
    }
    if (rush) {
      const an = s.r() * 6.28, q = Math.sqrt(s.r()) * Z.nr * 0.75, t = { x: Z.nx + Math.cos(an) * q, z: Z.nz + Math.sin(an) * q };
      if (this.lift(a, s, t, set)) return;
      return set('go', t);
    }
    const near = human ? boss.b : null, inZ = (x: number, z: number) => (Z.phase < 0 || Math.hypot(x - Z.nx, z - Z.nz) < Z.nr + (M.zoneLeft > 25 && !Z.closing ? 50 : 0)) && (!near || Math.hypot(x - near.x, z - near.z) < 32);
    const ping = human && M.pings.find((p) => p.by === boss.id && p.k === 'go' && M.t - p.t < 40);
    if (ping && Math.hypot(ping.x - b.x, ping.z - b.z) > 14) return set('go', { x: ping.x + (s.r() - 0.5) * 8, z: ping.z + (s.r() - 0.5) * 8 });
    // loot
    const guns = a.slots.filter((q) => q && WEAPONS[q.id]).length, reach = guns ? 26 + s.greed * 26 : 80;
    let best = 1e9, item: Drop | null = null, chest: Chest | null = null;
    for (const d of M.drops.values()) {
      if (Math.abs(d.x - b.x) > reach || Math.abs(d.z - b.z) > reach || !inZ(d.x, d.z)) continue;
      const w = this.wants(a, d);
      if (!w || this.isBad(s, 'take' + d.id)) continue;
      const v = (Math.hypot(d.x - b.x, d.z - b.z) + Math.abs(d.y - b.y) * 4 + 2) / w;
      if (v < best) (best = v), (item = d);
    }
    for (const c of M.chests) {
      // (nothing further than this could come out under 62 below)
      if (c.open || Math.abs(c.x - b.x) > 156 || Math.abs(c.z - b.z) > 156 || Math.hypot(c.x - b.x, c.z - b.z) * (c.big ? 0.4 : guns ? 0.75 : 0.5) >= Math.min(best, 62)) continue;
      if (c.fall > 0 || (c.lock && !a.keys.includes(c.lock)) || !inZ(c.x, c.z) || this.isBad(s, 'chest' + c.id)) continue;
      const v = (Math.hypot(c.x - b.x, c.z - b.z) + (c.y > b.y + 5 && this.wind(b, c) ? 10 : Math.abs(c.y - b.y) * 4)) * (c.big ? 0.4 : guns ? 0.75 : 0.5);
      if (v < best && v < 62) (best = v), (chest = c), (item = null);
    }
    const wood = (): Prop | null => {
      let p: Prop | null = null, pd = 1e9;
      S.near(b.x, b.z, 19, (q) => {
        const r = q.ref as Prop | null;
        if (!r || !('give' in r) || r.dead || r.mat !== 'wood' || r.t === 'bush') return;
        const d = Math.hypot(r.x - b.x, r.z - b.z) + Math.abs(r.y - b.y) * 3;
        if (d < pd && inZ(r.x, r.z) && !this.isBad(s, 'chop' + r.id)) (pd = d), (p = r);
      });
      return p;
    };
    // gold to spend, or a fire to sit at
    if (guns && a.gold >= 25 && s.r() < 0.6) {
      const v = M.shops.filter((q) => { const o = M.offer(q); return o.cost <= a.gold && Math.hypot(q.p.x - b.x, q.p.z - b.z) < 45 && inZ(q.p.x, q.p.z) && !this.isBad(s, 'shop' + q.p.id) && this.worth(a, o.item, o.tier) > this.worst(a).v + 1; })[0];
      if (v) return set('shop', { x: v.p.x + Math.sin(v.p.yaw) * 1.4, y: v.p.y, z: v.p.z + Math.cos(v.p.yaw) * 1.4 }, v);
      const n = a.slots.findIndex((q) => q && WEAPONS[q.id] && q.tier < WEAPONS[q.id].tiers[1] && anvilCost(q.tier) <= a.gold), w = n >= 0 && M.anvils.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < 45 && inZ(q.x, q.z) && !this.isBad(s, 'forge' + q.id));
      if (w) return set('forge', { x: w.x + Math.sin(w.yaw) * 1.3, y: w.y, z: w.z + Math.cos(w.yaw) * 1.3 }, { w, n });
    }
    if (a.hp < 65 && this.cure(a) < 0) { const f = M.fires.find((q) => (q.till < 0 || q.till > M.t) && Math.hypot(q.p.x - b.x, q.p.z - b.z) < 50 && inZ(q.p.x, q.p.z)); if (f) return set('fire', { x: f.p.x + 1.6, y: f.p.y, z: f.p.z }, f); }
    if (!M.bare && guns && this.mats(a) < 30 + s.builds * 130 && s.r() < 0.35 + s.builds * 0.6) { const p = wood(); if (p) return set('chop', p, p); }
    if (item && best < 60) return set('take', item, item);
    if (chest) return set('chest', chest, chest);
    if (human && this.gap(a, boss) > 13) {
      const an = s.r() * 6.28;
      s.plan = 2;
      return set('go', { x: boss.b.x + Math.cos(an) * 5, y: boss.b.y, z: boss.b.z + Math.sin(an) * 5 });
    }
    // gunfire, for those who like it
    const h = s.heard, me = a.hp + a.sh;
    if (h && M.t - h.t < 14 && guns && (h.k === 'shot' || h.k === 'boom' || h.k === 'call') && (h.k === 'call' || (me > 95 && s.r() < 0.15 + s.rush * 0.75)) && Math.hypot(h.x - b.x, h.z - b.z) < 60 + s.rush * 90) {
      s.heard = null;
      return set('sound', h);
    }
    if (!M.bare && a.mats.wood < 60 + s.builds * 240 && s.r() < 0.5 + s.builds * 0.5) { const p = wood(); if (p) return set('chop', p, p); }
    // late on, some would sooner be forgotten about
    if (Z.phase >= 2 && s.camps > 0.35 && s.r() < s.camps) {
      const l = M.w.props.filter((q) => !q.dead && (q.t === 'bush' || q.t === 'rock') && Math.hypot(q.x - Z.nx, q.z - Z.nz) < Z.nr * 0.9 && Math.hypot(q.x - b.x, q.z - b.z) < 70);
      s.plan = 14 + s.r() * 16;
      if (l.length) { const q = pick(s.r, l), an = s.r() * 6.28; return set('camp', { x: q.x + Math.cos(an) * 0.9, z: q.z + Math.sin(an) * 0.9 }); }
    }
    const fl = a.slots.findIndex((q) => q?.id === 'flare');
    if (fl >= 0 && !s.foe && b.ground && s.r() < 0.5) {
      const x = b.x + Math.sin(a.yaw) * 5, z = b.z + Math.cos(a.yaw) * 5;
      M.act({ t: 'flare', id: a.id, x, y: M.w.solids.floorAt(x, z, 300).y, z });
      M.spend(a, a.slots[fl]!);
    }
    s.plan = 16;
    const bells = M.w.ways.bells;
    let t: { x: number; z: number };
    if (Z.phase >= 1 || (Z.phase === 0 && s.r() < 0.5)) {
      const an = s.r() * 6.28, q = Math.sqrt(s.r()) * Z.nr * 0.85;
      t = { x: Z.nx + Math.cos(an) * q, z: Z.nz + Math.sin(an) * q };
    } else {
      const p = [...POIS].filter((q) => Math.hypot(q.x - b.x, q.z - b.z) > q.r * 0.8).sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) - Math.hypot(y.x - b.x, y.z - b.z))[Math.floor(s.r() * 3)], an = s.r() * 6.28;
      t = { x: p.x + Math.cos(an) * p.r * 0.5, z: p.z + Math.sin(an) * p.r * 0.5 };
    }
    void bells;
    if (this.lift(a, s, t, set)) return;
    set('go', t);
  }
  /** a long way to go: is there a skiff or a ropeway handy */
  private lift(a: Actor, s: Mind, t: { x: number; z: number }, set: (k: Goal['k'], p: { x: number; y?: number; z: number }, ref?: unknown) => void): boolean {
    const M = this.m, b = a.b, d = Math.hypot(t.x - b.x, t.z - b.z);
    if (d < 130) return false;
    s.far = t;
    let best = d - 45, at: (() => void) | null = null;
    for (const v of M.skiffs) {
      if (v.seats.some((q) => q !== null) || this.isBad(s, 'skiff' + v.id)) continue;
      const w = Math.hypot(v.b.x - b.x, v.b.z - b.z);
      if (w < 45 && w + d * 0.4 < best) (best = w + d * 0.4), (at = () => set('skiff', v.b, v));
    }
    M.w.ways.ropes.forEach((r, n) => {
      for (const e of [0, 1]) {
        const x = e ? r.bx : r.ax, z = e ? r.bz : r.az, w = Math.hypot(x - b.x, z - b.z), v = w + r.len * 0.4 + Math.hypot(t.x - (e ? r.ax : r.bx), t.z - (e ? r.az : r.bz));
        if (w < 55 && v < best && !this.isBad(s, 'rope' + Math.round(x) + ',' + Math.round(z))) (best = v), (at = () => set('rope', { x, y: r.gy[e as 0 | 1], z }, { r: n, u: e ? 0.985 : 0.015 }));
      }
    });
    (at as (() => void) | null)?.();
    if (at) s.plan = 14;
    return !!at;
  }
  private drive(a: Actor, s: Mind, i: Input, dt: number): Input {
    const M = this.m, v = M.aboard(a), b = a.b, boss = this.boss(a), off = () => (M.act({ t: 'alight', id: a.id }), v && s.bad.set('skiff' + v.id, M.t), (s.goal = null), (s.plan = 0), i);
    if (!v) return i;
    if (a.seat > 0) {
      if (v.seats[0] === null && (!boss?.ride || boss.bot)) return off();
      if (s.foe && s.vis) {
        const d = this.gap(a, s.foe);
        this.gun(a, s, d);
        this.aim(a, s, i, dt, s.foe.b, d);
        this.trigger(a, s, i, dt, s.foe.b, d);
      } else { const [y, p] = this.gazing(a, s, dt, v.yaw); this.turn(a, s, i, y, p, dt, 3); }
      return i;
    }
    s.plan -= dt;
    if (!s.goal || s.plan <= 0) {
      const Z = M.zone, an = s.r() * 6.28, q = Math.sqrt(s.r()) * Math.min(Z.nr, 260) * 0.7;
      s.goal = s.far && Math.hypot(s.far.x - b.x, s.far.z - b.z) > 40 ? { k: 'go', x: s.far.x, y: 0, z: s.far.z, t: M.t } : { k: 'go', x: Z.nx + Math.cos(an) * q, y: 0, z: Z.nz + Math.sin(an) * q, t: M.t };
      s.far = null;
      s.plan = 40;
    }
    const g = s.goal, d = Math.hypot(g.x - b.x, g.z - b.z), sp = Math.hypot(v.b.vx, v.b.vz);
    if (d < 16 || v.hp < 180 || (s.foe && s.vis && M.t - a.lastHurt < 1 && s.rush < 0.7) || s.sail.stuck > 4) return off();
    const S = M.w.solids, feel = (y: number) => S.ray(v.b.x, v.b.y + 0.9, v.b.z, Math.sin(y), 0.02, Math.cos(y), 15, (q) => !!(q.ref && 'give' in (q.ref as object) && (q.ref as Prop).hp < 60))?.t ?? 15;
    let want = Math.atan2(g.x - v.b.x, g.z - v.b.z);
    if (feel(v.yaw) < 13) { let bd = -1; for (const o of [0, 0.4, -0.4, 0.85, -0.85, 1.4, -1.4]) { const w = feel(v.yaw + o) - Math.abs(angDiff(v.yaw + o, want)) * 3.2; if (w > bd) (bd = w), (want = v.yaw + o); } }
    const e = angDiff(want, v.yaw);
    i.mx = Math.abs(e) > 0.06 ? clamp(-e * 2.2, -1, 1) : 0;
    i.mz = Math.abs(e) > 1.2 && sp > 6 ? 0 : 1;
    i.sprint = Math.abs(e) < 0.2 && d > 70 && v.fuel > 0.3;
    if (sp < 1.5) s.sail.stuck += dt;
    if (s.sail.back > 0) (s.sail.back -= dt), (i.mz = -1), (i.mx = s.side);
    else if (sp < 1 && s.sail.stuck > 0.8) (s.sail.back = 0.9), (s.side *= -1);
    i.yaw = v.yaw;
    i.pitch = -0.1;
    return i;
  }
}
export type { Slot };
