import { PLAIN, HATS } from '../world/cast';
import * as THREE from 'three';
import type { CityMap } from '../world/map';
import type { PeopleKit } from '../../people/Humans';
import { Human, randomLook } from '../entities/human';
import type { CollisionWorld } from '../physics/collide';
import { LITE } from '../lite/lite';
import { Crowd, type Folk, type Spot } from '../world/crowd';

/**
 * Pedestrians on the sidewalks: each walks a sidewalk (edge, side) towards a junction, picks
 * the next sidewalk there (sometimes crossing), pauses now and then, and runs from danger.
 * A fixed pool of people is recycled around the player.
 */

interface PedAI {
  edge: number;
  side: number;
  dir: number;
  s: number;
  speed: number;
  pause: number;
  fear: number;
  fleeFrom: THREE.Vector2;
  /** crossing to a new sidewalk: walk straight to this point */
  goal: THREE.Vector2 | null;
  /** its place in the crowd (gather.ts) */
  stand?: { x: number; z: number; clip: string } | null;
  /** how far across the pavement they keep (0 kerb .. 1 wall) */
  off?: number;
  /** out of the crowd (world/crowd.ts), with a place of their own there */
  spot?: Spot | null;
  /** along the way between the spot's two ends */
  k?: number;
  /** at their post (a bank's staff): they stand here, and get down when frightened. `own`: not one of the pool */
  post?: { x: number; z: number; heading: number; y: number; own: boolean };
}

export class Peds {
  readonly list: Human[] = [];
  private pool: Human[] = [];
  max = 34;
  /** where it's all seen from (the light renderer leaves out who you can't see) */
  view: THREE.Camera | null = null;
  private spawnT = 0;
  /** everybody is wanted here (gather.ts): they run over, whatever is going on, and dance */
  gather: { x: number; z: number } | null = null;
  /** everybody else in town: the ones near you step out of it */
  crowd: Crowd | null = null;
  /** there is shooting (or about to be): people further off are made real too */
  alert = false;
  private made = 0;
  private r = Math.random;

  constructor(private map: CityMap, private kit: PeopleKit, private scene: THREE.Scene, private world: CollisionWorld, private groundY: (x: number, z: number) => number, private kerbY: (x: number, z: number) => number) {}

  /** warm the pool (Person creation compiles materials: do it behind the loading screen) */
  prewarm(n: number) {
    for (let i = 0; i < n; i++) this.pool.push(new Human(this.kit, randomLook(this.r), LITE));
  }

  /** everybody has loaded: the first few faces were worn by the whole street, so fill the pool with the real crowd, one
   *  person a frame, and send the doubles home once they're well away from you */
  async mix(n: number, focus: () => THREE.Vector3, frame: () => Promise<void>) {
    for (const h of this.pool.splice(0)) if (h.standin) h.dispose();
    else this.pool.push(h);
    while (this.pool.length < n) {
      await frame();
      this.pool.unshift(new Human(this.kit, randomLook(this.r), LITE));
    }
    for (const h of [...this.list]) if (h.standin && h.pos.distanceTo(focus()) > 32) this.despawn(h);
  }

  /** somebody in the crowd becomes a real person, in the same clothes, doing the same thing */
  adopt(f: Folk, must = false): Human | null {
    const C = this.crowd!, name = C.bodyName(f);
    let i = this.pool.findIndex((h) => !h.standin && h.person.asset.body.meta.name === name), h: Human;
    if (i >= 0) h = this.pool.splice(i, 1)[0];
    else {
      // (nobody of that build is free: a new one, if there hasn't just been one)
      if (this.made > 0 && !must) return null;
      this.made = 4;
      if (this.pool.length > 26) this.pool.shift()!.dispose();
      const look = randomLook(this.r, this.kit.avatars.get(name)?.meta.female);
      h = new Human(this.kit, { ...look, body: name, head: name }, LITE);
    }
    h.revive();
    h.state = 'idle';
    h.health = 100;
    h.downT = 0;
    h.pos.set(f.x, f.y, f.z);
    h.kerb = f.y;
    h.vel.set(0, 0);
    h.heading = f.h;
    const u = (h.person.body.material as THREE.Material).userData.cloth as Record<string, THREE.IUniform>;
    u.uTopC.value.copy(f.tint);
    u.uTint.value = f.dyed;
    u.uMode.value = f.dyed > 0 ? 1 : 0;
    const w = h.wear(f.seed, PLAIN.has(name), HATS.has(name));
    h.person.root.children[0].scale.set(f.size * w.girth, f.size, f.size);
    h.ai = { edge: f.edge, side: f.side, dir: f.dir, s: f.s, off: f.off, speed: f.speed, pause: f.pause, fear: f.fear, fleeFrom: new THREE.Vector2(f.x - f.fx, f.z - f.fz), goal: f.goal ? new THREE.Vector2(f.goal.x, f.goal.z) : null, spot: f.spot, k: f.s } as PedAI;
    if (f.with && !f.spot) {
      const g = f.with, ai = h.ai as PedAI;
      Object.assign(ai, { edge: g.edge, side: g.side, dir: g.dir, s: g.s, off: 0.55 });
    }
    if (f.spot) {
      h.idleClip = f.spot.clip;
      h.lie = !!f.spot.lie;
    } else if (f.clip === 'walk' || f.clip === 'jog') h.vel.set(Math.sin(f.h) * f.speed, Math.cos(f.h) * f.speed);
    const s = f.spot;
    C.drop(f);
    if (s) s.taken = f; // (the place is still theirs)
    this.scene.add(h.root);
    this.list.push(h);
    h.move(1e-3, new THREE.Vector2(h.vel.x, h.vel.y), null, this.groundY);
    return h;
  }

  /** they have been left behind: back into the crowd */
  private melt(h: Human): boolean {
    const C = this.crowd!, ai = h.ai as PedAI, u = (h.person.body.material as THREE.Material).userData.cloth as Record<string, THREE.IUniform>;
    const f = C.take(h.person.asset.body.meta.name, u.uTopC.value, u.uMode.value ? u.uTint.value : 0, h.person.root.children[0].scale.y);
    if (!f) return false;
    if (h.seed) f.seed = h.seed;
    Object.assign(f, { x: h.pos.x, y: h.pos.y, z: h.pos.z, h: h.heading, edge: ai.edge, side: ai.side, dir: ai.dir, s: ai.s, off: ai.off ?? 0.55, speed: ai.speed, pause: ai.pause, goal: ai.goal ? { x: ai.goal.x, z: ai.goal.y } : null, clip: ai.speed > 2 ? 'jog' : 'walk' });
    if (ai.spot) {
      f.spot = ai.spot;
      ai.spot.taken = f;
      f.clip = ai.spot.to ? f.clip : ai.spot.clip;
      f.s = ai.k ?? 0;
      if (!ai.spot.to) (f.x = ai.spot.x), (f.y = ai.spot.y), (f.z = ai.spot.z), (f.h = ai.spot.h);
    } else if (ai.pause > 0) f.clip = 'idle';
    ai.spot = null;
    this.despawn(h);
    return true;
  }

  /** whoever a shot may be about to meet steps out of the crowd first */
  wake(o: THREE.Vector3, d: THREE.Vector3, range: number, most = 3) {
    if (this.crowd) for (const f of this.crowd.along(o, d, range).slice(0, most)) this.adopt(f, true);
  }
  wakeNear(x: number, z: number, r: number, most = 10) {
    if (this.crowd) for (const f of this.crowd.near(x, z, r).slice(0, most)) this.adopt(f, true);
  }

  private walkPoint(edgeId: number, side: number, s: number, out = new THREE.Vector2(), off = 0.55) {
    const e = this.map.edges[edgeId];
    const rd = this.map.roads[e.road];
    const a = this.map.nodes[e.a];
    const o = rd.width / 2 + rd.walk * off;
    return out.set(a.x + e.dx * s - e.dz * o * side, a.z + e.dz * s + e.dx * o * side);
  }

  private spawn(focus: THREE.Vector3) {
    const m = this.map;
    const cand = m.edgesNear(focus.x, focus.z, 90);
    if (!cand.length) return null;
    for (let tries = 0; tries < 10; tries++) {
      const e = cand[Math.floor(this.r() * cand.length)];
      const rd = m.roads[e.road];
      if (rd.bridge && this.r() < 0.8) continue;
      const s = 6 + this.r() * Math.max(1, e.len - 12);
      const side = this.r() < 0.5 ? 1 : -1;
      const p = this.walkPoint(e.id, side, s);
      const d = Math.hypot(p.x - focus.x, p.y - focus.z);
      // a few close by at the start, then out of sight range
      if (d < (this.list.length < 8 ? 12 : 35) || d > 85) continue;
      if (!m.isLand(p.x, p.y)) continue;
      const h = this.pool.pop() ?? new Human(this.kit, randomLook(this.r), LITE);
      h.revive();
      h.state = 'walk';
      h.health = 100;
      h.downT = 0;
      h.pos.set(p.x, 0.15, p.y);
      h.vel.set(0, 0);
      const ai: PedAI = { edge: e.id, side, dir: this.r() < 0.5 ? 1 : -1, s, speed: 1.1 + this.r() * 0.5, pause: 0, fear: 0, fleeFrom: new THREE.Vector2(), goal: null };
      h.ai = ai;
      h.heading = Math.atan2(e.dx * ai.dir, e.dz * ai.dir);
      this.scene.add(h.root);
      this.list.push(h);
      return h;
    }
    return null;
  }

  /** somebody with a place to be: at (x, z) facing `heading`, on a floor at y (h: a body of your own, else one of the pool) */
  post(x: number, z: number, heading: number, y: number, own?: Human): Human {
    const h = own ?? this.pool.pop() ?? new Human(this.kit, randomLook(this.r), LITE);
    h.revive();
    h.state = 'idle';
    h.health = 100;
    h.downT = 0;
    h.pos.set(x, y, z);
    h.vel.set(0, 0);
    h.heading = heading;
    h.kerb = y;
    h.ai = { edge: 0, side: 1, dir: 1, s: 0, speed: 1, pause: 0, fear: 0, fleeFrom: new THREE.Vector2(), goal: null, post: { x, z, heading, y, own: !!own } } as PedAI;
    this.scene.add(h.root);
    this.list.push(h);
    return h;
  }

  despawn(h: Human) {
    const sp = (h.ai as PedAI | null)?.spot;
    if (sp && this.crowd) this.crowd.vacate(sp, h.alive ? 5 : 150);
    const own = (h.ai as PedAI | null)?.post?.own;
    const i = this.list.indexOf(h);
    if (i >= 0) this.list.splice(i, 1);
    h.root.removeFromParent();
    h.ai = null;
    // recycle a living-looking body; the dead are recycled too (reset on spawn)
    h.root.quaternion.identity();
    if (h.standin || own) h.dispose();
    else this.pool.push(h);
  }

  /** a noise / danger at (x, z): people within r panic */
  scare(x: number, z: number, r: number) {
    this.crowd?.scare(x, z, r);
    for (const h of this.list) {
      const ai = h.ai as PedAI;
      if (!ai || !h.alive) continue;
      const d = Math.hypot(h.pos.x - x, h.pos.z - z);
      if (d < r) {
        ai.fear = 8 + this.r() * 6;
        ai.fleeFrom.set(x, z);
        ai.goal = null;
      }
    }
  }

  /** a car ran somebody down (the gore, the police) */
  onCarHit: ((h: Human, car: { pos: THREE.Vector3; vel: THREE.Vector2; speed: number; halfL: number; halfW: number; yaw: number }) => void) | null = null;

  update(dt: number, focus: THREE.Vector3, cars: { pos: THREE.Vector3; vel: THREE.Vector2; speed: number; halfL: number; halfW: number; yaw: number }[]) {
    this.spawnT -= dt;
    this.made--;
    const C = this.crowd?.ready && !this.gather ? this.crowd : null;
    if (C) {
      // the nearest of the crowd become real, the furthest of the real go back to it
      const v = cars.find((c) => c.pos === focus), R = Crowd.NEAR + (this.alert ? (LITE ? 6 : 14) : 0) + (v ? Math.min(26, v.speed * 0.7) : 0), FAR = Math.max(Crowd.FAR, R + 8);
      for (let i = this.list.length - 1; i >= 0; i--) {
        const h = this.list[i], ai = h.ai as PedAI;
        if (!h.alive || ai.post || ai.fear > 0 || h.rag || h.state === 'down' || h.frozen || h.bled || h.lost.size || h.stuck.length) continue;
        if (Math.hypot(h.pos.x - focus.x, h.pos.z - focus.z) > FAR) this.melt(h);
      }
      let room = this.max - this.list.length;
      if (room > 0) {
        const near = C.folk.map((f) => [Math.hypot(f.x - focus.x, f.z - focus.z), f] as const).filter((q) => q[0] < R).sort((a, b) => a[0] - b[0]);
        for (const [, f] of near.slice(0, 4)) if (room-- > 0 && !f.gone) this.adopt(f);
      }
    } else if (this.spawnT <= 0 && this.list.length < this.max) {
      this.spawnT = 0.2;
      this.spawn(this.gather ? new THREE.Vector3(this.gather.x, 0, this.gather.z) : focus);
    }
    const want = new THREE.Vector2();
    const tmp = new THREE.Vector2();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i];
      const d = Math.hypot(h.pos.x - focus.x, h.pos.z - focus.z);
      if (d > (this.gather ? 190 : 110) || (h.state === 'dead' && d > 70)) {
        this.despawn(h);
        continue;
      }
      h.visible = d < (LITE ? 75 : 90) + (this.gather ? 45 : 0);
      if (LITE && this.view) {
        // behind you: not drawn, not animated; far off: animated every second or third frame
        const vx = h.pos.x - this.view.position.x, vz = h.pos.z - this.view.position.z, m = this.view.matrixWorld.elements;
        const c = -(vx * m[8] + vz * m[10]), l = Math.hypot(vx, vz);
        if (l > 5 && c < l * 0.45 * Math.hypot(m[8], m[10])) h.visible = false;
        h.every = l < 18 ? 1 : l < 40 ? 2 : 3;
      }
      h.root.visible = h.visible;
      const ai = h.ai as PedAI;
      want.set(0, 0);
      if (h.alive && h.state !== 'down') {
        // cars bearing down: jump out of the way, or get hit
        for (const c of cars) {
          if (c.speed < 2) continue;
          const dx = h.pos.x - c.pos.x, dz = h.pos.z - c.pos.z;
          const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
          const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
          if (Math.abs(along) < c.halfL + 0.3 && Math.abs(side) < c.halfW + 0.3) {
            // hit
            const sp = c.speed;
            h.knock(c.vel.x, c.vel.y, Math.min(9, sp * 0.6), sp > 13);
            if (sp > 13 || h.health <= 0) h.state = 'dead';
            ai.fear = 10;
            this.onCarHit?.(h, c);
            break;
          }
          if (along > 0 && along < c.halfL + c.speed * 0.9 && Math.abs(side) < c.halfW + 1.5 && ai.fear <= 0) {
            ai.fear = 4;
            ai.fleeFrom.set(c.pos.x, c.pos.z);
          }
        }
      }
      if (ai.spot && (ai.fear > 0 || !h.alive || h.state === 'down')) {
        // whatever they were doing, they aren't now
        this.crowd?.vacate(ai.spot, h.alive ? 60 : 200);
        ai.spot = null;
        ai.off = 0.55;
        h.lie = false;
        h.idleClip = 'idle';
        h.pos.y = Math.max(this.kerbY(h.pos.x, h.pos.z), this.groundY(h.pos.x, h.pos.z));
        if (ai.fear <= 0) ai.fear = 5;
      }
      if (h.state === 'dead' || h.state === 'down') {
        h.move(dt, want, this.world, this.groundY);
        continue;
      }
      if (ai.post) {
        // (a guard keeps to his feet)
        ai.fear -= dt;
        h.state = ai.fear > 0 && !ai.post.own ? 'cower' : 'idle';
        h.kerb = ai.post.y;
        want.set(ai.post.x - h.pos.x, ai.post.z - h.pos.z);
        if (ai.fear > 0 || want.length() < 0.25) want.set(0, 0);
        else want.normalize();
        h.move(dt, want, this.world, this.groundY);
        continue;
      }
      if (ai.spot) {
        const S = ai.spot;
        h.state = 'idle';
        if (S.to) {
          const L = Math.hypot(S.to.x - S.x, S.to.z - S.z) || 1;
          ai.k = (ai.k ?? 0) + (ai.dir * ai.speed * dt) / L;
          if (ai.k > 1) (ai.k = 1), (ai.dir = -1);
          if (ai.k < 0) (ai.k = 0), (ai.dir = 1);
          want.set(S.x + (S.to.x - S.x) * ai.k - h.pos.x, S.z + (S.to.z - S.z) * ai.k - h.pos.z).multiplyScalar(2).clampLength(0, ai.speed * 1.4);
          h.state = 'walk';
          h.kerb = Math.max(S.y > 0.3 ? S.y : 0, this.kerbY(h.pos.x, h.pos.z));
          h.move(dt, want, this.world, this.groundY);
        } else {
          h.kerb = S.y;
          h.move(dt, want, null, this.groundY);
        }
        continue;
      }
      if (this.gather) {
        const G = this.gather;
        ai.fear = 0;
        if (!ai.stand || Math.hypot(ai.stand.x - G.x, ai.stand.z - G.z) > 9) {
          const a = this.r() * 6.283, q = Math.sqrt(this.r()) * 7.5;
          ai.stand = { x: G.x + Math.cos(a) * q, z: G.z + Math.sin(a) * q, clip: ['dance', 'dance', 'cheer3', 'talk', 'idle'][Math.floor(this.r() * 5)] };
        }
        tmp.set(ai.stand.x - h.pos.x, ai.stand.z - h.pos.z);
        const l = tmp.length();
        if (l > 1) {
          want.copy(tmp.multiplyScalar(Math.min(5.6, 1 + l) / l));
          h.state = 'flee';
          h.idleClip = 'idle';
        } else {
          h.state = 'idle';
          h.idleClip = ai.stand.clip;
        }
      } else if (ai.stand) {
        // sent home (or what's left of them: they run)
        ai.stand = null;
        h.idleClip = 'idle';
        ai.fear = 6;
        ai.fleeFrom.set(h.pos.x + this.r() - 0.5, h.pos.z + this.r() - 0.5);
      } else if (ai.fear > 0) {
        ai.fear -= dt;
        tmp.set(h.pos.x - ai.fleeFrom.x, h.pos.z - ai.fleeFrom.y);
        if (tmp.lengthSq() < 0.01) tmp.set(1, 0);
        tmp.normalize().multiplyScalar(5.2);
        want.copy(tmp);
        h.state = 'flee';
        if (ai.fear <= 0) {
          // find the nearest sidewalk again
          this.resnap(h, ai);
          h.state = 'walk';
        }
      } else if (ai.pause > 0) {
        ai.pause -= dt;
        h.state = 'idle';
      } else if (ai.goal) {
        tmp.set(ai.goal.x - h.pos.x, ai.goal.y - h.pos.z);
        const l = tmp.length();
        if (l < 0.6) ai.goal = null;
        else want.copy(tmp.multiplyScalar(ai.speed / l));
        h.state = 'walk';
      } else {
        const e = this.map.edges[ai.edge];
        ai.s += ai.dir * ai.speed * dt;
        const endPad = this.map.roads[e.road].width / 2 + this.map.roads[e.road].walk + 1;
        if (ai.s > e.len - endPad || ai.s < endPad) {
          // at the corner: choose the next sidewalk
          const node = this.map.nodes[ai.s > e.len / 2 ? e.b : e.a];
          const opts = node.edges;
          const ne = this.map.edges[opts[Math.floor(this.r() * opts.length)]];
          const ndir = ne.a === node.id ? 1 : -1;
          const nrd = this.map.roads[ne.road];
          const np = nrd.width / 2 + nrd.walk + 1.5;
          const ns = ndir > 0 ? np : ne.len - np;
          // the nearer side (stays on this corner), sometimes the far one (crosses the road)
          const p1 = this.walkPoint(ne.id, 1, ns, undefined, ai.off), p2 = this.walkPoint(ne.id, -1, ns, undefined, ai.off);
          const d1 = Math.hypot(p1.x - h.pos.x, p1.y - h.pos.z), d2 = Math.hypot(p2.x - h.pos.x, p2.y - h.pos.z);
          let side = d1 < d2 ? 1 : -1;
          if (this.r() < 0.25) side = -side;
          ai.edge = ne.id;
          ai.side = side;
          ai.dir = ndir;
          ai.s = ns;
          ai.goal = this.walkPoint(ne.id, side, ns, undefined, ai.off).clone();
          if (this.r() < 0.15) ai.pause = 2 + this.r() * 5;
        } else {
          this.walkPoint(ai.edge, ai.side, ai.s, tmp, ai.off);
          tmp.set(tmp.x - h.pos.x, tmp.y - h.pos.z);
          const l = tmp.length();
          // steer onto the path point ahead
          want.set(e.dx * ai.dir * ai.speed, e.dz * ai.dir * ai.speed).addScaledVector(tmp, 1.5);
          if (l > 3) want.copy(tmp.multiplyScalar(ai.speed / l));
          h.state = 'walk';
          if (this.r() < dt * 0.02) ai.pause = 2 + this.r() * 6;
        }
      }
      h.kerb = this.kerbY(h.pos.x, h.pos.z);
      h.move(dt, want, this.world, this.groundY, h.state === 'flee' ? 8 : 5);
    }
  }

  /** a crowd for gather.ts: up to n people near it, at once */
  rally(n: number) {
    const G = this.gather;
    if (!G) return;
    const at = new THREE.Vector3(G.x, 0, G.z);
    for (let k = 0; k < n * 2 && this.list.filter((h) => h.alive).length < n; k++) this.spawn(at);
  }

  private resnap(h: Human, ai: PedAI) {
    let best = Infinity;
    const tmp = new THREE.Vector2();
    for (const e of this.map.edges) {
      const a = this.map.nodes[e.a];
      const s = THREE.MathUtils.clamp((h.pos.x - a.x) * e.dx + (h.pos.z - a.z) * e.dz, 8, e.len - 8);
      for (const side of [1, -1]) {
        this.walkPoint(e.id, side, s, tmp);
        const d = Math.hypot(tmp.x - h.pos.x, tmp.y - h.pos.z);
        if (d < best) {
          best = d;
          ai.edge = e.id;
          ai.side = side;
          ai.s = s;
        }
      }
    }
    ai.goal = this.walkPoint(ai.edge, ai.side, ai.s).clone();
  }
}
