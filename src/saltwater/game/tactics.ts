import * as THREE from 'three';
import type { Human } from '../entities/human';
import type { Vehicle } from '../entities/vehicle';
import type { CollisionWorld } from '../physics/collide';

/**
 * How an officer on foot fights. Nobody stands in the road and trades shots: they get something solid between you and
 * them (a car's far side, the corner of a building), stay low behind it, come up to fire a short burst and go down
 * again; while one fires another moves, and they spread out so you are looked at from two sides. Rounds going past
 * keep their heads down; a hit staggers them. With one badge and no gun in your hand they just come over to arrest you.
 */
interface Mind {
  /** the place to be: behind it (low), and where to step to see round it */
  spot: { x: number; z: number; px: number; pz: number; low: boolean } | null;
  planT: number;
  /** up and firing (rounds left in this burst), or down behind cover for this long */
  up: boolean;
  t: number;
  rounds: number;
  bursts: number;
  fireT: number;
  /** heads down: rounds close by, or a hit */
  pinned: number;
  side: number;
  hidT: number;
}
export interface Orders {
  /** 1..5 badges */
  level: number;
  /** a gun in your hand, or shots fired */
  threat: boolean;
  player: THREE.Vector3;
  vel: THREE.Vector2;
  inCar: boolean;
  alive: boolean;
  cars: Vehicle[];
  los: (a: THREE.Vector3, b: THREE.Vector3) => boolean;
  shoot: (from: Human, hit: boolean) => void;
}

const RUN = 4.6, WALK = 1.9;

export class Tactics {
  private minds = new Map<Human, Mind>();
  private r = Math.random;
  /** only so many of them fire at once */
  private firing = 0;

  constructor(private world: CollisionWorld) {}

  private mind(o: Human) {
    let m = this.minds.get(o);
    if (!m) this.minds.set(o, (m = { spot: null, planT: 0.2 + this.r() * 0.5, up: false, t: 0.4 + this.r() * 0.6, rounds: 0, bursts: 0, fireT: 0.5, pinned: 0, side: this.r() < 0.5 ? -1 : 1, hidT: 0 }));
    return m;
  }
  forget(o: Human) {
    this.minds.delete(o);
  }
  /** once a frame, before anybody thinks */
  tick() {
    this.firing = 0;
    for (const [o, m] of this.minds) {
      if (!o.alive) this.minds.delete(o);
      else if (m.up && m.rounds > 0) this.firing++;
    }
  }

  /** a round went by this line: whoever it passed close to gets down */
  whizz(o: THREE.Vector3, d: THREE.Vector3, far: number) {
    for (const [h, m] of this.minds) {
      const x = h.pos.x - o.x, y = h.pos.y + 1 - o.y, z = h.pos.z - o.z, t = x * d.x + y * d.y + z * d.z;
      if (t < 0 || t > far + 1.5) continue;
      if (Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t) < 1.7) m.pinned = Math.min(2.6, m.pinned + 0.55);
    }
  }
  /** hit, and still standing */
  struck(h: Human) {
    const m = this.minds.get(h);
    if (m) (m.pinned = Math.max(m.pinned, 1.3)), (m.up = false), (m.rounds = 0), (m.fireT = 0.9);
  }

  /** what this officer does this frame; moves them too */
  act(o: Human, dt: number, c: Orders, home: Vehicle, through: { x: number; z: number } | null, groundY: (x: number, z: number) => number) {
    const m = this.mind(o), P = c.player, dx = P.x - o.pos.x, dz = P.z - o.pos.z, dist = Math.hypot(dx, dz) || 1, w = new THREE.Vector2(), see = c.los(o.pos, P);
    m.pinned = Math.max(0, m.pinned - dt);
    m.planT -= dt;
    m.hidT = see ? 0 : m.hidT + dt;
    o.face = Math.atan2(dx, dz);
    let low = false;
    const go = (x: number, z: number, v: number) => { const ax = x - o.pos.x, az = z - o.pos.z, l = Math.hypot(ax, az); if (l > 0.25) w.set(ax, az).multiplyScalar(Math.min(v, l * 4) / l); return l; };
    if (through) {
      go(through.x, through.z, RUN);
      o.face = null;
    } else if (!c.threat && c.level <= 1 && !c.inCar) {
      // an arrest: straight up to you, gun out, no shooting
      if (dist > 1.9) go(P.x, P.z, dist > 12 ? RUN : dist > 5 ? 3.2 : WALK);
      m.spot = null;
    } else {
      // ---- where to fight from
      const lost = m.hidT > 5, stale = !m.spot || (m.planT <= 0 && !m.up) || dist < 4;
      if (stale) {
        m.planT = 4 + this.r() * 4;
        // (two bursts from one place, then closer, if somebody else is keeping you busy)
        const push = m.bursts >= 2 && (this.firing > 0 || this.minds.size < 2 || lost);
        const next = this.cover(o, m, c, home, push || lost);
        if (next) (m.spot = next), (m.bursts = 0);
      }
      const s = m.spot;
      if (!s) {
        // nothing to hide behind: on one knee, at a distance
        if (dist > 24 || !see) go(P.x, P.z, RUN);
        else low = m.pinned > 0 || !m.up;
      } else if (lost && dist > 8 && m.pinned <= 0) go(P.x, P.z, WALK * 1.3);
      else {
        const peek = m.up && !s.low, l = go(peek ? s.px : s.x, peek ? s.pz : s.z, m.up ? 2.4 : RUN);
        const there = l < 0.7;
        low = there && (!m.up || m.pinned > 0);
        if (!there && l > 3) (o.face = null), (m.up = false), (m.rounds = 0), (m.t = 0.35 + this.r() * 0.5);
      }
      // ---- up, a burst, and down again
      m.t -= dt;
      if (m.pinned > 0) (m.up = false), (m.rounds = 0), (m.t = Math.max(m.t, 0.3));
      else if (m.up) {
        m.fireT -= dt;
        if (m.rounds <= 0 || m.t < -3.5) (m.up = false), m.bursts++, (m.t = 1.1 + this.r() * 1.9 - c.level * 0.12);
        else if (m.fireT <= 0 && c.alive && see && dist < 46) {
          m.rounds--;
          m.fireT = c.level > 3 ? 0.13 : 0.32 + this.r() * 0.16;
          // the first rounds of a fight go wide, then it is distance, your speed and theirs
          const p = THREE.MathUtils.clamp(0.25 - dist * 0.0058 - c.vel.length() * 0.026 - o.vel.length() * 0.04, 0.025, 0.25) * (m.bursts === 0 ? 0.35 : 1) * (c.level > 3 ? 0.6 : 1);
          c.shoot(o, this.r() < p);
        }
      } else if (m.t <= 0 && this.firing < 1 + Math.ceil(c.level / 2) && (see || !s || !s.low || m.hidT < 4)) {
        m.up = true;
        m.rounds = c.level > 3 ? 4 + Math.floor(this.r() * 4) : 2 + Math.floor(this.r() * 2);
        m.fireT = 0.28 + this.r() * 0.2;
        m.t = 0;
        this.firing++;
      }
    }
    if (o.state === 'idle' || o.state === 'cower' || o.state === 'aim') o.state = low && w.length() < 0.6 ? 'cower' : 'idle';
    o.move(dt, w, this.world, groundY);
    return { aiming: !low, dist };
  }

  /** somewhere solid to fight from: near, not somebody else's, a fair distance from you and off to their side */
  private cover(o: Human, m: Mind, c: Orders, home: Vehicle, push: boolean): Mind['spot'] {
    const P = c.player, all: NonNullable<Mind['spot']>[] = [];
    // the far side of a car, or past its tail: low enough to fire over
    for (const v of c.cars) {
      if (v.speed > 1 || v.tumble || Math.hypot(v.pos.x - o.pos.x, v.pos.z - o.pos.z) > 24 || v.health <= 0) continue;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), hw = v.halfW + 0.55, hl = v.halfL + 0.55;
      for (const [a, b] of [[hw, v.halfL * 0.55], [hw, -v.halfL * 0.55], [-hw, v.halfL * 0.55], [-hw, -v.halfL * 0.55], [0, hl], [0, -hl]]) {
        const x = v.pos.x + fz * a + fx * b, z = v.pos.z - fx * a + fz * b;
        // the car has to be between
        const ax = v.pos.x - x, az = v.pos.z - z, bx = P.x - x, bz = P.z - z;
        if (ax * bx + az * bz < 0.45 * Math.hypot(ax, az) * Math.hypot(bx, bz)) continue;
        all.push({ x, z, px: x, pz: z, low: true });
      }
    }
    // round the corner of something: you can't see them there, and one step out they can see you
    for (let k = 0; k < 14; k++) {
      const a = this.r() * Math.PI * 2, d = 3 + this.r() * 15, x = o.pos.x + Math.sin(a) * d, z = o.pos.z + Math.cos(a) * d;
      const bx = x - P.x, bz = z - P.z, l = Math.hypot(bx, bz);
      if (l < 6) continue;
      const solid = (b: { kind: string }) => b.kind === 'soft' || b.kind === 'breakable';
      if (this.world.ray(P.x, 1.2, P.z, bx / l, 0, bz / l, l, solid).t >= l || this.world.pushCircle(x, z, 0.4, 0.3)) continue;
      for (const s of [1, -1]) {
        const qx = x + (bz / l) * 1.3 * s, qz = z - (bx / l) * 1.3 * s, ql = Math.hypot(qx - P.x, qz - P.z);
        if (this.world.ray(P.x, 1.2, P.z, (qx - P.x) / ql, 0, (qz - P.z) / ql, ql, solid).t < ql - 0.1 || this.world.pushCircle(qx, qz, 0.35, 0.3)) continue;
        all.push({ x, z, px: qx, pz: qz, low: false });
        break;
      }
    }
    let best: Mind['spot'] = null, bs = -Infinity;
    const now = Math.hypot(o.pos.x - P.x, o.pos.z - P.z), want = push ? Math.max(9, now * 0.62) : THREE.MathUtils.clamp(now, 11, 24);
    for (const s of all) {
      const d = Math.hypot(s.x - P.x, s.z - P.z), walk = Math.hypot(s.x - o.pos.x, s.z - o.pos.z);
      let v = -Math.abs(d - want) * 0.55 - walk * 0.4 + (s.low ? 1.2 : 0.4) + this.r() * 1.5;
      if (d < 6) v -= 8;
      for (const [h, q] of this.minds) {
        if (h === o) continue;
        const at = q.spot ?? { x: h.pos.x, z: h.pos.z }, g = Math.hypot(at.x - s.x, at.z - s.z);
        if (g < 1.3) v -= 12;
        else if (g < 4) v -= 1.5;
        // spread round you, not stacked up on one line
        const cross = Math.abs((at.x - P.x) * (s.z - P.z) - (at.z - P.z) * (s.x - P.x)) / (Math.hypot(at.x - P.x, at.z - P.z) * d || 1);
        v += Math.min(0.8, cross) * 2.4;
      }
      if (v > bs) (bs = v), (best = s);
    }
    void home;
    return bs > -14 ? best : null;
  }
}
