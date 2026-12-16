import { HALF, G, H, angDiff, clamp, lerp, pick, rng, type Rng } from './shared.ts';
import { POIS } from './island.ts';
import { Match, emptyInput, type Actor, type Chest, type Drop, type Input } from './match.ts';
import { ITEMS, WEAPONS } from './arms.ts';
import type { Mat } from './structure.ts';
import { BOX } from './solids.ts';

/** The other sailors: where they drop, what they go for, how they fight. */
interface Mind {
  r: Rng;
  skill: number;
  nerve: number;
  drop: { x: number; z: number };
  goal: { x: number; y: number; z: number } | null;
  via: { x: number; z: number } | null;
  chest: Chest | null;
  item: Drop | null;
  foe: Actor | null;
  seen: number;
  lost: number;
  look: number;
  plan: number;
  stuck: number;
  hack: number;
  side: number;
  sideT: number;
  err: [number, number];
  errT: number;
  burst: number;
  lx: number; lz: number;
  wallT: number;
  heal: number;
  wander: number;
  jump: number;
  last: { x: number; y: number; z: number } | null;
  bad: Map<number, number>;
}
export class Bots {
  m: Match;
  level: number;
  constructor(m: Match, level: number) {
    this.m = m;
    this.level = level;
    m.think = (a, dt) => this.think(a, dt);
  }
  private mind(a: Actor): Mind {
    if (a.ai) return a.ai as Mind;
    const r = rng(a.id * 7717 + Math.floor(this.m.r() * 1e6)), p = POIS[(a.id * 7 + Math.floor(r() * 3)) % POIS.length], an = r() * 6.28, q = (0.25 + r() * 0.75) * p.r * 1.05;
    const lone = r() < 0.34;
    const s: Mind = {
      r, skill: clamp(this.level + (r() - 0.5) * 0.35, 0.03, 1), nerve: r(),
      drop: lone ? { x: (r() - 0.5) * 620, z: (r() - 0.5) * 620 } : { x: p.x + Math.cos(an) * q, z: p.z + Math.sin(an) * q },
      goal: null, via: null, chest: null, item: null, foe: null, seen: 0, lost: 9, look: r(), plan: 0, stuck: 0, hack: 0, side: 1, sideT: 0, err: [0, 0], errT: 0, burst: 0, lx: 0, lz: 0, wallT: 0, heal: 0, wander: r() * 6.28, jump: 0, last: null, bad: new Map(),
    };
    a.ai = s;
    return s;
  }
  private think(a: Actor, dt: number): Input {
    const s = this.mind(a), i = emptyInput(), b = a.b, M = this.m;
    i.yaw = a.yaw;
    if (a.air === 3) {
      const f = M.ferryAt(), n = M.ferryAt(M.ferry.t + 1.5), d = Math.hypot(f.x - s.drop.x, f.z - s.drop.z), d2 = Math.hypot(n.x - s.drop.x, n.z - s.drop.z);
      i.jump = f.u > 0.07 && ((d2 > d && s.r() < 0.25) || d < 60) && !a.jumpHeld;
      return i;
    }
    if (a.air) {
      const dx = s.drop.x - b.x, dz = s.drop.z - b.z, d = Math.hypot(dx, dz);
      i.yaw = Math.atan2(dx, dz);
      i.mz = d > 3 ? 1 : 0;
      i.pitch = d < (b.y - 30) * 0.5 ? -1.1 : -0.3;
      return i;
    }
    // ---- who is about
    s.look -= dt;
    s.lost += dt;
    if (s.look <= 0) {
      s.look = 0.25 + s.r() * 0.25;
      this.scan(a, s);
    }
    const foe = s.foe;
    if (foe && (!foe.alive || s.lost > 6)) s.foe = null;
    const hurt = M.t - a.lastHurt < 0.5;
    if (hurt && !s.foe && a.lastBy >= 0) {
      const by = M.byId.get(a.lastBy);
      if (by?.alive) (s.foe = by), (s.seen = 0), (s.lost = 0), (s.last = { x: by.b.x, y: by.b.y, z: by.b.z });
    }
    this.pickArm(a, s);
    const Z = M.zone, out = Math.hypot(b.x - Z.nx, b.z - Z.nz) - Z.nr, inStorm = M.outside(b.x, b.z) > -4;
    const rush = inStorm || (Z.closing && out > 0) || (Z.phase >= 0 && out > 0 && M.zoneLeft < out / 5.5 + 8);
    if (s.foe && !(inStorm && out > 30)) this.fight(a, s, i, dt);
    else this.roam(a, s, i, dt, rush);
    return i;
  }
  private scan(a: Actor, s: Mind) {
    const M = this.m, b = a.b;
    let best: Actor | null = null, bd = 1e9, n = 0;
    // with the squall still far off, people mind their own business more
    const calm = M.zone.phase < 1 ? 0.6 : M.zone.phase < 2 ? 0.8 : 1, sight = lerp(55, 105, s.skill) * calm;
    for (const q of M.actors) {
      if (q === a || !q.alive || q.air === 3 || q.air === 1) continue;
      const dx = q.b.x - b.x, dz = q.b.z - b.z, d = Math.hypot(dx, dz);
      if (d > sight || d > bd) continue;
      const off = Math.abs(angDiff(Math.atan2(dx, dz), a.yaw)), noisy = d < 14 && Math.hypot(q.b.vx, q.b.vz) > 4 && !q.crouch;
      if (off > 1.25 && !noisy && q !== s.foe) continue;
      // crouched in the grass, at range: easy to miss
      if (q.crouch && d > 26 && s.r() < 0.75 && q !== s.foe) continue;
      if (n++ > 3) break;
      if (!M.w.solids.sees(b.x, a.eye, b.z, q.b.x, q.b.y + (q.crouch ? 0.9 : 1.4), q.b.z)) continue;
      best = q;
      bd = d;
    }
    if (best) {
      if (best !== s.foe) (s.seen = 0), (s.err = [(s.r() - 0.5) * 0.12, (s.r() - 0.5) * 0.07]);
      s.foe = best;
      s.lost = 0;
      s.last = { x: best.b.x, y: best.b.y, z: best.b.z };
    }
  }
  private pickArm(a: Actor, s: Mind) {
    if (a.use > 0 || a.reload > 0 || a.swing > 0) return;
    const d = s.foe ? Math.hypot(s.foe.b.x - a.b.x, s.foe.b.z - a.b.z) : 30;
    if (!s.foe) return;
    let best = 0, bs = -1;
    a.slots.forEach((q, n) => {
      const W = q && WEAPONS[q.id];
      if (!W || !q) return;
      const k = W.kind, f = k === 'shotgun' ? (d < 9 ? 3 : d < 16 ? 1.3 : 0.2) : k === 'smg' ? (d < 24 ? 2.2 : 0.8) : k === 'ar' ? (d < 8 ? 1.5 : 2.1) : k === 'sniper' ? (d > 45 ? 2.6 : 0.3) : k === 'pistol' ? 1 : d > 8 && d < 40 ? 1.4 : 0.1;
      const v = f * (1 + q.tier * 0.12) * (q.mag > 0 ? 1 : 0.6);
      if (v > bs) (bs = v), (best = n + 1);
    });
    if (best && best !== a.cur && a.cool <= 0.1) this.m.select(a, best);
  }
  private fight(a: Actor, s: Mind, i: Input, dt: number) {
    const M = this.m, f = s.foe!, b = a.b, see = s.lost < 0.6, at = see ? f.b : s.last!;
    s.seen += see ? dt : 0;
    const W = WEAPONS[a.held], dx = at.x - b.x, dz = at.z - b.z, d = Math.hypot(dx, dz), armed = a.slots.some((q) => q && WEAPONS[q.id]);
    const low = a.hp + a.sh < 62, hide = low && s.heal <= 0 && a.slots.some((q) => q && ITEMS[q.id] && !ITEMS[q.id].thrown);
    s.heal -= dt;
    s.wallT -= dt;
    // take cover behind something built, when shot at
    if (M.t - a.lastHurt < 0.35 && s.wallT <= 0 && s.r() < 0.35 + s.skill * 0.65) {
      s.wallT = lerp(4.5, 1.1, s.skill) * (0.7 + s.r());
      a.yaw = Math.atan2(dx, dz);
      this.cover(a, s, d);
    }
    if ((hide && (!see || M.t - a.lastHurt > 1.2) && d > 7) || a.use > 0) {
      if (this.mend(a, i)) {
        i.yaw = Math.atan2(dx, dz);
        i.crouch = true;
        return;
      }
    }
    if (!armed) {
      if (d < 3.2 && (s.nerve > 0.55 || M.t - a.lastHurt < 4)) {
        M.select(a, 0);
        i.fire = true;
        i.yaw = Math.atan2(dx, dz);
        i.mz = 1;
        return;
      }
      if (d > 12 || s.nerve < 0.6) {
        // nothing to fight with: away, or on to the nearest loot
        this.roam(a, s, i, dt, false);
        i.sprint = true;
        return;
      }
    }
    // aim: swing toward them, with an error that settles the longer they're in view
    const shotgun = W?.kind === 'shotgun', lead = W?.speed ? d / W.speed : 0;
    s.errT -= dt;
    if (s.errT <= 0) {
      s.errT = 0.16 + s.r() * 0.3;
      const settle = lerp(0.1, 0.028, s.skill) * (1 + 1.6 * Math.exp(-s.seen * lerp(0.8, 2.2, s.skill))) * (1 + Math.hypot(f.b.vx, f.b.vz) * 0.05) * (f.crouch ? 1.15 : 1);
      s.err = [(s.r() + s.r() - 1) * settle, (s.r() + s.r() - 1) * settle * 0.6];
    }
    const ty = at.y + (f.crouch ? 0.75 : s.skill > 0.6 && s.r() < 0.3 ? 1.55 : 1.1), wy = Math.atan2(dx + (see ? f.b.vx * lead : 0), dz + (see ? f.b.vz * lead : 0)) + s.err[0], wp = Math.atan2(ty - a.eye + (W?.kind === 'launcher' ? d * 0.16 : 0), d) + s.err[1];
    const k = 1 - Math.exp(-lerp(5, 14, s.skill) * dt);
    i.yaw = a.yaw + angDiff(wy, a.yaw) * k;
    i.pitch = a.pitch + (wp - a.pitch) * k;
    const on = Math.abs(angDiff(wy, a.yaw)) < 0.09 + 0.5 / d;
    // feet: keep a comfortable range, weave
    const like = W ? (shotgun ? 5 : W.kind === 'smg' ? 13 : W.kind === 'sniper' ? 60 : 24) : 3;
    s.sideT -= dt;
    if (s.sideT <= 0) {
      s.side = s.r() < 0.12 ? 0 : s.r() < 0.5 ? -1 : 1;
      s.sideT = 0.45 + s.r() * 1.1;
    }
    i.mx = s.side * (d < 45 ? 1 : 0.3);
    i.mz = !see ? 1 : d > like * 1.25 ? (s.nerve > 0.35 || shotgun ? 1 : 0) : d < like * 0.55 ? -0.8 : 0;
    i.aim = !!W && d > 11 && see;
    s.jump -= dt;
    if (b.wall > 1 || (d < 13 && s.jump <= 0 && s.r() < s.skill * 0.06)) (i.jump = !a.jumpHeld), (s.jump = 1.2);
    const ready = s.seen > lerp(0.75, 0.22, s.skill);
    if (W && see && ready && on && a.slot!.mag > 0) {
      s.burst -= dt;
      if (s.burst < -lerp(0.55, 0.16, s.skill) * (d > 25 ? 1.4 : 0.7)) s.burst = W.auto ? 0.3 + s.r() * 0.7 : 0.2;
      i.fire = s.burst > 0 || shotgun;
    }
    if (!see && s.lost > 2.2) {
      i.reload = true;
      if (a.slot && W && a.slot.mag < W.mag * 0.6) i.reload = true;
    }
    this.unstick(a, s, i, dt, at.x, at.z);
    if (a.mats.wood + a.mats.stone > 60 && see && at.y - b.y > 4 && d < 22 && s.wallT <= 0 && b.ground) {
      // they have the high ground: climb to it
      s.wallT = 0.5;
      a.yaw = Math.atan2(dx, dz);
      const g = Match.ghost(a, 'ramp', 0);
      M.raise(a, 'ramp', g.i, g.j, g.l, g.r, this.matOf(a));
      i.mz = 1;
    }
  }
  private matOf(a: Actor): Mat {
    return a.mats.stone >= 30 ? 'stone' : a.mats.wood >= 10 ? 'wood' : a.mats.stone >= 10 ? 'stone' : 'metal';
  }
  private cover(a: Actor, s: Mind, d: number) {
    const M = this.m, m = this.matOf(a), w = Match.ghost(a, 'wall', 0);
    if (!M.raise(a, 'wall', w.i, w.j, w.l, w.r, m)) return;
    if (s.skill > 0.45 && d > 10 && s.r() < 0.6) {
      const g = Match.ghost(a, 'ramp', 0);
      M.raise(a, 'ramp', g.i, g.j, g.l, g.r, m);
    }
    if (s.skill > 0.65) for (const t of [1, -1]) {
      const y = a.yaw;
      a.yaw += (t * Math.PI) / 2;
      const g = Match.ghost(a, 'wall', 0);
      a.yaw = y;
      if (s.r() < 0.5) M.raise(a, 'wall', g.i, g.j, g.l, g.r, m);
    }
  }
  /** drink or bandage if there's reason to */
  private mend(a: Actor, i: Input): boolean {
    if (a.use > 0) return (i.fire = true);
    let n = -1;
    a.slots.forEach((q, k) => {
      const I = q && ITEMS[q.id];
      if (!I || I.thrown) return;
      if ((I.hp && a.hp < I.hpMax! - 8) || (I.sh && a.sh < I.shMax! - 8)) if (n < 0 || I.sh) n = k;
    });
    if (n < 0) return false;
    this.m.select(a, n + 1);
    i.fire = true;
    return true;
  }
  private roam(a: Actor, s: Mind, i: Input, dt: number, rush: boolean) {
    const M = this.m, b = a.b;
    if (!rush && !s.foe && a.cur && WEAPONS[a.held] && a.slot!.mag < WEAPONS[a.held].mag) i.reload = true;
    if (!rush && !s.foe && M.t - a.lastHurt > 3 && (a.sh < 50 || a.hp < 75) && this.mend(a, i)) {
      i.yaw = a.yaw + dt * 0.7;
      return;
    }
    s.plan -= dt;
    if (s.plan <= 0 || !s.goal) this.choose(a, s, rush);
    const g = s.goal;
    if (!g) return;
    const dd = Math.hypot(g.x - b.x, g.z - b.z);
    // the thing itself
    if (s.chest && !s.chest.open && s.chest.fall <= 0 && Math.hypot(s.chest.x - b.x, s.chest.z - b.z) < 2 && Math.abs(s.chest.y - b.y) < 2.2) {
      M.act({ t: 'chest', id: s.chest.id, by: a.id });
      s.chest = null;
      s.plan = 0.8;
      return;
    }
    if (s.item && Math.hypot(s.item.x - b.x, s.item.z - b.z) < 1.5 && Math.abs(s.item.y - b.y) < 2) {
      if (M.drops.has(s.item.id)) M.act({ t: 'take', id: s.item.id, by: a.id });
      s.item = null;
      s.plan = 0;
      return;
    }
    if (dd < 1.6) s.plan = 0;
    let tx = g.x, tz = g.z;
    // in through a door, if it's indoors
    if (s.via) {
      tx = s.via.x;
      tz = s.via.z;
      if (Math.hypot(tx - b.x, tz - b.z) < 1.1) s.via = null;
    }
    const yaw = Math.atan2(tx - b.x, tz - b.z);
    i.yaw = a.yaw + angDiff(yaw, a.yaw) * (1 - Math.exp(-7 * dt));
    i.pitch = 0;
    i.mz = Math.abs(angDiff(yaw, a.yaw)) < 1.3 ? 1 : 0.25;
    i.sprint = rush || dd > 40;
    if (!s.foe && !rush && a.mats.wood + a.mats.stone < 140 && !s.chest && !s.item) this.harvest(a, s, i);
    this.unstick(a, s, i, dt, tx, tz);
  }
  /** chop what's on the way */
  private harvest(a: Actor, s: Mind, i: Input) {
    const b = a.b;
    let near = false;
    this.m.w.solids.near(b.x + Math.sin(a.yaw) * 1.4, b.z + Math.cos(a.yaw) * 1.4, 1.1, (q) => {
      if (q.ref && 'give' in (q.ref as object) && q.y1 > b.y + 0.4 && q.y0 < b.y + 1.5) near = true;
    });
    if (near) {
      this.m.select(a, 0);
      i.fire = true;
      i.mz = 0.3;
      i.sprint = false;
      s.stuck = 0;
      s.plan = Math.max(s.plan, 0.6);
    }
  }
  private unstick(a: Actor, s: Mind, i: Input, dt: number, tx: number, tz: number) {
    const b = a.b, moved = Math.hypot(b.x - s.lx, b.z - s.lz);
    s.lx = b.x;
    s.lz = b.z;
    if (i.mz > 0.4 && moved < 1.7 * dt && a.use <= 0) s.stuck += dt;
    else s.stuck = Math.max(0, s.stuck - dt * 2);
    if (s.stuck > 0.25) i.jump = !a.jumpHeld;
    if (s.stuck > 0.6) i.mx = s.side || 1;
    if (s.stuck > 1.3 && s.hack <= 0) s.hack = 1.8;
    if (s.hack > 0) {
      // through it, then
      s.hack -= dt;
      this.m.select(a, 0);
      i.fire = true;
      i.yaw = Math.atan2(tx - b.x, tz - b.z);
      i.mx = 0;
      i.pitch = -0.1;
      if (s.hack <= 0) {
        s.stuck = 0;
        s.side *= -1;
        s.via = null;
        if (s.item) s.bad.set(s.item.id, this.m.t), (s.item = null);
        if (s.chest) s.bad.set(-s.chest.id, this.m.t), (s.chest = null);
        s.plan = 0;
      }
    }
  }
  private choose(a: Actor, s: Mind, rush: boolean) {
    const M = this.m, b = a.b, Z = M.zone;
    s.plan = 5 + s.r() * 4;
    s.chest = null;
    s.item = null;
    s.via = null;
    const go = (x: number, y: number, z: number) => {
      s.goal = { x, y, z };
      // is there a roof over it, and a door to go in by?
      if (this.indoors(x, y, z) && !this.sameRoom(b.x, a.eye, b.z, x, y + 1, z)) {
        let bd = 1e9;
        for (const d of M.doors) {
          if (Math.abs(d.y - y) > 4 || Math.abs(d.x - x) > 16 || Math.abs(d.z - z) > 16) continue;
          const q = Math.hypot(d.x - b.x, d.z - b.z) + Math.hypot(d.x - x, d.z - z) * 1.5;
          if (q < bd) (bd = q), (s.via = { x: d.x, z: d.z });
        }
      }
    };
    if (rush) {
      const an = s.r() * 6.28, q = s.r() * Z.nr * 0.7;
      return go(Z.nx + Math.cos(an) * q, 0, Z.nz + Math.sin(an) * q);
    }
    const guns = a.slots.filter((q) => q && WEAPONS[q.id]).length, full = a.slots.every(Boolean);
    const inZ = (x: number, z: number) => Z.phase < 0 || Math.hypot(x - Z.nx, z - Z.nz) < Z.nr + (M.zoneLeft > 25 && !Z.closing ? 60 : 0);
    let best = 1e9;
    const reach = guns ? 34 : 70;
    for (const d of M.drops.values()) {
      if (Math.abs(d.x - b.x) > reach || Math.abs(d.z - b.z) > reach || !inZ(d.x, d.z)) continue;
      if (M.t - (s.bad.get(d.id) ?? -99) < 40) continue;
      let v = Math.hypot(d.x - b.x, d.z - b.z) + Math.abs(d.y - b.y) * 4;
      if (d.kind === 'w') {
        if (full || (guns >= 3 && d.tier < 2)) continue;
        v *= guns ? 1 : 0.35;
      } else if (d.kind === 'i') {
        if (!M.fits(a, d)) continue;
        v *= 0.9;
      } else v = v * 2 + 10;
      if (v < best) (best = v), (s.item = d);
    }
    for (const c of M.chests) {
      if (c.open || c.fall > 0 || !inZ(c.x, c.z) || M.t - (s.bad.get(-c.id) ?? -99) < 60) continue;
      const v = (Math.hypot(c.x - b.x, c.z - b.z) + Math.abs(c.y - b.y) * 4) * (c.big ? 0.4 : guns ? 0.8 : 0.6);
      if (v < best && v < 70) (best = v), (s.chest = c), (s.item = null);
    }
    if (s.item) return go(s.item.x, s.item.y, s.item.z);
    if (s.chest) return go(s.chest.x, s.chest.y, s.chest.z);
    // nothing near: on toward the middle by way of somewhere
    if (Z.phase >= 1 || (Z.phase === 0 && s.r() < 0.6)) {
      const an = s.r() * 6.28, q = Math.sqrt(s.r()) * Z.nr * 0.85;
      go(Z.nx + Math.cos(an) * q, 0, Z.nz + Math.sin(an) * q);
    } else {
      const p = [...POIS].sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) - Math.hypot(y.x - b.x, y.z - b.z))[Math.floor(s.r() * 3)], an = s.r() * 6.28;
      go(p.x + Math.cos(an) * p.r * 0.5, 0, p.z + Math.sin(an) * p.r * 0.5);
    }
    s.plan = 12;
  }
  private indoors(x: number, y: number, z: number): boolean {
    let yes = false;
    this.m.w.solids.near(x, z, 0.1, (q) => {
      if (q.y0 > y + 1.5 && q.y0 < y + 4.5 && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) yes = true;
    });
    return yes;
  }
  private sameRoom(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    return Math.hypot(ax - bx, az - bz) < 14 && this.m.w.solids.sees(ax, ay, az, bx, by, bz);
  }
}
void HALF; void G; void H; void BOX;
