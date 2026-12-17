import * as THREE from 'three';
import { steep, type CityMap, type Edge, type Node, type Road } from '../world/map';
import { Vehicle } from '../entities/vehicle';
import type { Kit } from '../assets/kit';
import type { Textures } from '../world/city';
import type { CollisionWorld } from '../physics/collide';
import { LITE } from '../lite/lite';
import { pickCar } from '../entities/cars';

/**
 * Traffic on the lane graph: right-hand driving, one or two lanes each way, smooth turns
 * through junctions, a two-phase signal cycle at every signalled junction (with amber), safe
 * following distance, stopping for people and the player. Cars that get hit become physical
 * until they come to rest.
 */

const LANE = 3.4;

export interface AiDriver {
  edge: number;
  /** +1 a->b, -1 b->a */
  dir: number;
  lane: number;
  /** distance along the edge in travel direction */
  s: number;
  speed: number;
  cruise: number;
  /** turning through a junction */
  turn: { p0: THREE.Vector3; p1: THREE.Vector3; p2: THREE.Vector3; t: number; len: number; next: number; nextDir: number; nextLane: number } | null;
  /** knocked loose: physics until it stops */
  loose: number;
  /** stopped at a light / behind someone (for honking) */
  waitT: number;
  /** a story car: drives a route to a destination, never despawns */
  dest?: { x: number; z: number; arrived: boolean; runReds?: boolean };
  honk: number;
  fleeing: boolean;
  /** how far it has pulled over to the kerb to let a siren by (m); below 0, out round something in the way */
  pull?: number;
  /** what it is going round, and how long it has been at it */
  passing?: { pos: { x: number; z: number }; halfL: number } | null;
  passT?: number;
  /** how far over it goes to get by: left into the other lane (below 0), or a squeeze past on the kerb side */
  over?: number;
  /** where it will go at the next junction (chosen on the way there), how sharp that is (0..1), and whether it crosses the traffic coming the other way */
  plan?: { from: number; next: number; bend: number; across: boolean; wait: number } | null;
  /** held up by something that isn't the lights (or behind somebody who is) */
  jam?: boolean;
  /** how short-tempered (0..1) */
  temper?: number;
}

export class Traffic {
  readonly cars: Vehicle[] = [];
  max = 34;
  /** cruisers on patrol among the traffic */
  patrolMax = 2;
  get patrols() {
    return this.cars.filter((c) => c.type === 'police');
  }
  /** a horn, at this car (game.ts makes the noise) */
  onHonk: ((v: Vehicle, angry: boolean) => void) | null = null;
  private hornT = 0;
  private t = 0;
  private spawnT = 0;
  private r = Math.random;

  constructor(
    private map: CityMap,
    private kit: Kit,
    private tex: Textures,
    private mats: Map<string, THREE.MeshStandardMaterial>,
    private scene: THREE.Scene,
    private world: CollisionWorld,
    private groundY: (x: number, z: number) => number,
  ) {}

  /** the light for an approach: 'g' | 'a' | 'r' (vertical = travelling along z) */
  signal(node: Node, vertical: boolean, slant = false): 'g' | 'a' | 'r' {
    if (!node.signal) return 'g';
    // (where an avenue cuts across a whole crossroads it gets a turn of its own)
    const three = node.edges.length > 4, part = three ? 12 : 15;
    const ph = (this.t + node.id * 7.3) % (part * (three ? 3 : 2)), turn = Math.floor(ph / part), local = ph % part;
    if ((three && slant ? 2 : vertical ? 0 : 1) !== turn) return 'r';
    // everybody waits a moment at each change, for whoever is still crossing
    return local < 1.8 ? 'r' : local > part - 3.2 ? 'a' : 'g';
  }

  get time() {
    return this.t;
  }

  /** a lane's point: distance s along edge e in direction dir, lane k */
  lanePoint(e: Edge, dir: number, lane: number, s: number, out = new THREE.Vector3()) {
    const rd = this.map.roads[e.road];
    const a = this.map.nodes[dir > 0 ? e.a : e.b];
    const dx = e.dx * dir, dz = e.dz * dir;
    // (a winding street keeps its two lanes a little further apart: round a bend, a car's corners swing out)
    const off = rd.median / 2 + (lane + 0.5) * LANE + (rd.slant && rd.lanes === 1 ? 0.3 : 0);
    // right of travel: (-dz, dx)
    return out.set(a.x + dx * s - dz * off, 0, a.z + dz * s + dx * off);
  }

  private spawnOne(near: THREE.Vector3, minD: number, maxD: number) {
    const m = this.map;
    const cand = m.edgesNear(near.x, near.z, maxD);
    if (!cand.length) return null;
    for (let tries = 0; tries < 12; tries++) {
      const e = cand[Math.floor(this.r() * cand.length)];
      const a = m.nodes[e.a], b = m.nodes[e.b];
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const d = Math.hypot(mx - near.x, mz - near.z);
      if (d < minD - e.len / 2 || d > maxD + e.len / 2) continue;
      const dir = this.r() < 0.5 ? 1 : -1;
      const rd = m.roads[e.road];
      const lane = Math.floor(this.r() * rd.lanes);
      const s = 12 + this.r() * Math.max(1, e.len - 24);
      const p = this.lanePoint(e, dir, lane, s);
      const dp = Math.hypot(p.x - near.x, p.z - near.z);
      if (dp < minD || dp > maxD) continue;
      if (this.cars.some((c) => Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 12 + c.speed * 1.5)) continue;
      // there is always a patrol car or two about
      const type = this.patrols.length < this.patrolMax ? 'police' : pickCar(m.zoneAt(p.x, p.z), this.r());
      const v = new Vehicle(this.kit, type, this.tex, this.mats);
      const ai: AiDriver = { edge: e.id, dir, lane, s, speed: 8, cruise: (rd.lanes > 1 ? 16 : 12.5) * (0.85 + this.r() * 0.3), turn: null, loose: 0, waitT: 0, honk: 0, fleeing: false };
      v.ai = ai;
      v.driver = 'ai';
      v.place(p.x, p.z, Math.atan2(e.dx * dir, e.dz * dir));
      this.scene.add(v.group);
      this.cars.push(v);
      return v;
    }
    return null;
  }

  remove(v: Vehicle) {
    const i = this.cars.indexOf(v);
    if (i >= 0) this.cars.splice(i, 1);
  }

  /** hand a car over (stolen by the player): it leaves traffic */
  release(v: Vehicle) {
    this.remove(v);
    v.ai = null;
  }

  update(dt: number, focus: THREE.Vector3, obstacles: { x: number; z: number; r: number }[], night: number, allVehicles: Vehicle[]) {
    this.t += dt;
    // spawn / despawn around the focus
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.cars.length < this.max) {
      this.spawnT = this.cars.length < this.max * 0.6 ? 0.04 : 0.15;
      this.spawnOne(focus, 70, LITE ? 170 : 230);
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i];
      const ai = v.ai as AiDriver, d = Math.hypot(v.pos.x - focus.x, v.pos.z - focus.z);
      // (and one that has been shut in for most of a minute, or knocked off the road for good, once you are not beside it)
      if ((d > (LITE ? 210 : 300) || (d > 60 && (ai.waitT > 40 || ai.loose > 100))) && !ai.dest) {
        v.dispose();
        this.cars.splice(i, 1);
      }
    }
    const sirens = allVehicles.filter((v) => v.siren);
    for (const v of this.cars) {
      const ai = v.ai as AiDriver;
      v.lights = night > 0.45;
      if (ai.loose > 0 || v.health <= 0) {
        // physical until it settles, then it rejoins (or stays wrecked)
        v.throttle = 0;
        v.brake = 0.4;
        v.handbrake = false;
        v.step(dt, this.world, this.groundY);
        if (v.speed < 0.5) ai.loose -= dt;
        if (ai.loose <= 0 && v.health > 0 && !v.tumble) this.rejoin(v, ai);
        continue;
      }
      const e = this.map.edges[ai.edge];
      const rd = this.map.roads[e.road];
      // what's ahead: the stop line, a car, a person, the player
      let limit = ai.cruise;
      if (!ai.turn) {
        const endNode = this.map.nodes[ai.dir > 0 ? e.b : e.a];
        const stopS = e.len - this.stopDist(endNode, rd);
        const toStop = stopS - ai.s;
        const vertical = steep(rd);
        const sig = this.signal(endNode, vertical, rd.slant);
        if (endNode.signal && !ai.dest?.runReds && (sig === 'r' || (sig === 'a' && toStop > 12))) {
          if (toStop > -1) limit = Math.min(limit, Math.max(0, (toStop - 1.5) * 0.9));
        }
        if (!ai.dest && toStop < 38) {
          if (ai.plan?.from !== e.id) ai.plan = this.choose(e, ai.dir, endNode, ai.lane);
          const pl = ai.plan;
          // brake for the corner before it, not in it
          const slow = THREE.MathUtils.lerp(ai.cruise, ai.fleeing ? 11 : 6, pl.bend);
          limit = Math.min(limit, Math.sqrt(slow * slow + 2 * 3.2 * Math.max(0, toStop)));
          // turning across the oncoming lane: wait for a gap (but not for ever)
          if (toStop < 9 && toStop > -1 && ((pl.wait < 25 && (this.crossed(v, ai, e, endNode, pl.next) || (endNode.edges.length > 2 && this.full(v, ai, e, endNode, pl.next)))) || (pl.across && pl.wait < 9 && this.oncoming(v, e, ai.dir, endNode)))) {
            pl.wait += dt;
            limit = Math.min(limit, Math.max(0, (toStop - 0.8) * 0.9));
          }
        }
      }
      // look ahead along the heading for cars / people
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const look = 8 + v.speed * 1.4;
      let near = Infinity, block: Vehicle | null = null, walker: { x: number; z: number; r: number } | null = null;
      for (const o of allVehicles) {
        if (o === v || (o === ai.passing && (ai.pull ?? 0) < -2.1)) continue;
        const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z;
        const ahead = dx * fx + dz * fz;
        if (ahead <= 0 || ahead > look) continue;
        const side = Math.abs(dx * fz - dz * fx);
        // (two that have ended up inside each other: one of them has to go first)
        if (ahead - (o.halfL + v.halfL) < -0.8 && side < 2.2 && this.cars.indexOf(v) < this.cars.indexOf(o)) continue;
        if (side < 2.2 && ahead - (o.halfL + v.halfL) < near) (near = ahead - (o.halfL + v.halfL)), (block = o);
      }
      for (const ob of obstacles) {
        if (ai.passing && Math.abs(ai.pull ?? 0) > ((ai.over ?? 0) > 0 ? 1.45 : 2.1) && Math.hypot(ob.x - ai.passing.pos.x, ob.z - ai.passing.pos.z) < 2.5) continue;
        const dx = ob.x - v.pos.x, dz = ob.z - v.pos.z;
        const ahead = dx * fx + dz * fz;
        if (ahead <= 0 || ahead > look) continue;
        const side = Math.abs(dx * fz - dz * fx);
        if (side < 1.4 + ob.r && ahead - v.halfL - ob.r < near) (near = ahead - v.halfL - ob.r), (walker = ob), (block = null);
      }
      if (!ai.turn && (rd.slant || e.len - ai.s < look + 4)) {
        // round a bend or up to a corner, the one in front is not straight ahead: look along the lane itself
        const c = this.alongLane(v, ai, e, look, allVehicles);
        if (c.who && c.near < near) (near = c.near), (block = c.who), (walker = null);
      }
      if (ai.turn && !this.gentle(ai.turn)) {
        // round a corner: along the line it is going to take, not off over the pavement
        const c = this.clearRound(v, ai.turn, allVehicles);
        if (c.who && c.near < near && !(c.who.ai && (c.who.ai as AiDriver).turn && this.cars.indexOf(v) < this.cars.indexOf(c.who) && c.near < 0.5)) (near = c.near), (block = c.who), (walker = null);
      }
      if (near < Infinity) limit = Math.min(limit, Math.max(0, (near - (ai.turn ? 1.4 : 2.5)) * 0.8));
      // a siren coming up behind: over to the kerb and let it by
      let yieldTo = 0;
      for (const o of sirens) {
        const dx = v.pos.x - o.pos.x, dz = v.pos.z - o.pos.z;
        const d = Math.hypot(dx, dz);
        if (o === v || d > 48 || v.type === 'police') continue;
        if ((dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw)) / (d || 1) > 0.3) yieldTo = 1.5;
      }
      // a corner is taken at a corner's speed, and slowed for before it
      if (ai.turn) {
        const q = ai.turn, bend = 1 - Math.abs(((q.p1.x - q.p0.x) * (q.p2.x - q.p1.x) + (q.p1.z - q.p0.z) * (q.p2.z - q.p1.z)) / ((q.p0.distanceTo(q.p1) || 1) * (q.p1.distanceTo(q.p2) || 1)));
        limit = Math.min(limit, THREE.MathUtils.lerp(ai.cruise, ai.fleeing ? 11 : 6.2, Math.min(1, bend * 1.6)));
      }
      // stuck behind something that isn't going anywhere: the horn, then round it if the other side is clear
      ai.temper ??= this.r();
      // (a curve is a string of short pieces: to a driver going round something it is all one road)
      const bendy = this.map.nodes[ai.dir > 0 ? e.b : e.a].edges.length === 2, left = bendy ? 99 : e.len - ai.s;
      if (ai.passing) {
        ai.passT = (ai.passT ?? 0) + dt;
        const dx = ai.passing.pos.x - v.pos.x, dz = ai.passing.pos.z - v.pos.z, ahead = dx * fx + dz * fz;
        if (ahead < -(ai.passing.halfL + v.halfL + 1.5) || ai.passT > 12 || (ai.turn && !this.gentle(ai.turn)) || left < 14) ai.passing = null;
        else limit = Math.max(Math.min(ai.cruise, (ai.over ?? 0) > 0 ? 3.5 : 6.5) * (near < 3 ? 0 : 1), Math.abs(ai.pull ?? 0) > 1.45 ? 0 : 0.8);
      } else if (ai.waitT > 0 && (block || walker) && (!ai.turn || this.gentle(ai.turn))) {
        // (a queue at the lights is only a queue: what matters is what is at the front of it)
        const other = block && block.driver === 'ai' && this.cars.includes(block) ? (block.ai as AiDriver) : null, still = !block || (block.speed < 0.6 && (!other || other.loose > 0 || !!other.jam));
        ai.jam = still;
        if (still && ai.waitT > 1.6 + (1 - ai.temper) * 3 && (ai.honk -= dt) <= 0 && this.t > this.hornT) {
          ai.honk = 3 + this.r() * 7;
          this.hornT = this.t + 0.7 + this.r();
          this.onHonk?.(v, ai.temper > 0.6 || ai.waitT > 7);
        }
        // somebody standing in the middle of the road: there is room on the inside
        const inside = walker && (walker.x - v.pos.x) * fz - (walker.z - v.pos.z) * fx > 0.15;
        if (still && inside && ai.waitT > 2.5 + (1 - ai.temper) * 3 && left > 20 && !ai.dest) (ai.passing = { pos: { x: walker!.x, z: walker!.z }, halfL: walker!.r }), (ai.passT = 0), (ai.over = 1.95);
        else if (still && ai.waitT > (rd.slant ? 16 : 3) + (1 - ai.temper) * 5 && left > 46 && !ai.dest && this.clearBeside(v, allVehicles, fx, fz)) (ai.passing = block ?? { pos: { x: walker!.x, z: walker!.z }, halfL: walker!.r }), (ai.passT = 0), (ai.over = -(LANE - 0.1));
      }
      else ai.jam = false;
      let aside = ai.turn && !(ai.passing && this.gentle(ai.turn)) ? 0 : ai.passing ? ai.over ?? -(LANE - 0.1) : yieldTo;
      // not back into the lane while there is somebody in it alongside
      if (!ai.passing && (ai.pull ?? 0) < -0.8)
        for (const o of allVehicles) {
          if (o === v) continue;
          const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, ahead = dx * fx + dz * fz, right = -(dx * fz - dz * fx);
          if (right > 0.6 && right < 4.6 && Math.abs(ahead) < o.halfL + v.halfL + 1.2) { aside = ai.pull!; break; }
        }
      ai.pull = (ai.pull ?? 0) + THREE.MathUtils.clamp(aside - (ai.pull ?? 0), -(ai.passing ? 2.4 : 1.2) * dt, 1.8 * dt);
      if (yieldTo) limit = Math.min(limit, 4);
      if (ai.fleeing) limit = Math.max(limit, ai.cruise * 1.4);
      if (ai.dest) {
        // a story car: slow for the last stretch and stop at the destination
        const dd = Math.hypot(ai.dest.x - v.pos.x, ai.dest.z - v.pos.z);
        if (dd < 40) limit = Math.min(limit, Math.max(0, (dd - 6) * 0.5));
        if (dd < 9) ai.dest.arrived = true;
      }
      // nose to nose in the middle of a junction: after a few seconds of "after you", one of them creeps through
      if (ai.turn && ai.waitT > 5 + (this.cars.indexOf(v) % 5) * 1.5 && !(walker && near < 1.2)) limit = Math.max(limit, 2.2);
      // speed control
      const acc = limit > ai.speed ? 3.0 : 8.0;
      ai.speed += THREE.MathUtils.clamp(limit - ai.speed, -acc * dt, acc * dt);
      if (ai.speed < 0) ai.speed = 0;
      ai.waitT = (ai.speed < 0.5 || (ai.turn && ai.waitT > 5 && ai.speed < 2.6)) && near < 6 ? ai.waitT + dt : 0;
      this.advance(v, ai, dt, ai.dest ? (node, from) => this.towards(node, from, ai.dest!) : undefined);
      v.brake = limit < ai.speed - 0.5 || ai.speed < 0.3 ? 1 : 0;
      v.throttle = v.brake ? 0 : 0.5;
      v.indicate = ai.turn ? 0 : 0;
      v.sync(dt);
    }
  }

  /**
   * move a lane-following car along its lane (and through junction turns) at ai.speed;
   * `choose` picks the next edge at a junction (default: random, mostly straight on)
   */
  advance(v: Vehicle, ai: AiDriver, dt: number, choose?: (node: Node, from: Edge) => number | null) {
    const tmp = new THREE.Vector3();
    const e = this.map.edges[ai.edge];
    const rd = this.map.roads[e.road];
    const prev = v.pos.clone();
    if (ai.turn) {
      const tr = ai.turn;
      tr.t += (ai.speed * dt) / tr.len;
      if (tr.t >= 1) {
        ai.edge = tr.next;
        ai.dir = tr.nextDir;
        ai.lane = tr.nextLane;
        const ne = this.map.edges[ai.edge];
        const nn = this.map.nodes[ai.dir > 0 ? ne.a : ne.b];
        ai.s = this.stopDist(nn, this.map.roads[ne.road]);
        ai.turn = null;
        this.lanePoint(ne, ai.dir, ai.lane, ai.s, tmp);
      } else {
        const t = tr.t, u = 1 - t;
        tmp.set(0, 0, 0).addScaledVector(tr.p0, u * u).addScaledVector(tr.p1, 2 * u * t).addScaledVector(tr.p2, t * t);
        if (ai.pull && ai.passing) {
          tmp.x -= Math.cos(v.yaw) * ai.pull;
          tmp.z += Math.sin(v.yaw) * ai.pull;
        }
      }
    } else {
      ai.s += ai.speed * dt;
      const endNode = this.map.nodes[ai.dir > 0 ? e.b : e.a];
      const sd = this.stopDist(endNode, rd);
      if (ai.s >= e.len - sd) this.beginTurn(v, ai, e, endNode, choose?.(endNode, e) ?? (ai.plan?.from === e.id ? ai.plan.next : undefined)), (ai.plan = null);
      this.lanePoint(e, ai.dir, ai.lane, Math.min(ai.s, e.len - sd), tmp);
      if (ai.pull) {
        tmp.x -= e.dz * ai.dir * ai.pull;
        tmp.z += e.dx * ai.dir * ai.pull;
      }
    }
    // never a jump: back from a knock, or into a turn from out of its lane, it drives over to where it should be.
    // (put there in one frame, it was "doing" 300 mph for that frame, and sent whatever it touched flying)
    {
      const gx = tmp.x - prev.x, gz = tmp.z - prev.z, gap = Math.hypot(gx, gz), most = (ai.speed * 1.12 + 1.6) * dt;
      if (gap > most) {
        tmp.x = prev.x + (gx / gap) * most;
        tmp.z = prev.z + (gz / gap) * most;
        // (its place in the lane waits for it)
        if (gap > 2.5 && !ai.turn) ai.s = Math.max(0, ai.s - ai.speed * dt * 0.9);
      }
    }
    v.pos.x = tmp.x;
    v.pos.z = tmp.z;
    v.pos.y = 0;
    const mdx = v.pos.x - prev.x, mdz = v.pos.z - prev.z;
    const ml = Math.hypot(mdx, mdz);
    if (ml > 1e-4) {
      const h = Math.atan2(mdx, mdz);
      let d = h - v.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const nyaw = v.yaw + d * Math.min(1, dt * 10);
      v.yawRate = (nyaw - v.yaw) / Math.max(dt, 1e-4);
      v.yaw = nyaw;
      v.steer = THREE.MathUtils.clamp(d * 3, -1, 1);
    }
    v.vel.set(mdx / Math.max(dt, 1e-4), mdz / Math.max(dt, 1e-4));
  }

  /** at a junction: the outgoing edge that leads towards a point by road */
  towards(node: Node, from: Edge, target: { x: number; z: number }): number | null {
    let best: number | null = null, bd = Infinity;
    for (const id of node.edges) {
      if (id === from.id && node.edges.length > 1) continue;
      const e = this.map.edges[id];
      const other = this.map.nodes[e.a === node.id ? e.b : e.a];
      // the target on this very edge?
      const ex = other.x - node.x, ez = other.z - node.z;
      const L2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((target.x - node.x) * ex + (target.z - node.z) * ez) / L2));
      const onEdge = Math.hypot(target.x - (node.x + ex * t), target.z - (node.z + ez * t)) < 14;
      let L = 0;
      if (!onEdge) {
        const r = this.map.route(other.x, other.z, target.x, target.z);
        let px = other.x, pz = other.z;
        for (const p of r) {
          L += Math.hypot(p.x - px, p.z - pz);
          px = p.x;
          pz = p.z;
        }
        L += Math.hypot(target.x - px, target.z - pz) + e.len;
      }
      if (L < bd) {
        bd = L;
        best = id;
      }
    }
    return best;
  }

  /** put a story car on the nearest lane heading towards dest; it drives there through traffic */
  addRouted(v: Vehicle, dest: { x: number; z: number }, cruise: number, runReds = false) {
    let bestE: Edge | null = null, bestDir = 1, bestS = 0, bd = Infinity;
    for (const e of this.map.edgesNear(v.pos.x, v.pos.z, 120)) {
      for (const dir of [1, -1]) {
        const a = this.map.nodes[dir > 0 ? e.a : e.b];
        const s = THREE.MathUtils.clamp((v.pos.x - a.x) * e.dx * dir + (v.pos.z - a.z) * e.dz * dir, 8, e.len - 8);
        const p = this.lanePoint(e, dir, 0, s);
        // prefer the direction that heads towards the destination
        const b = this.map.nodes[dir > 0 ? e.b : e.a];
        const toward = Math.hypot(b.x - dest.x, b.z - dest.z) < Math.hypot(a.x - dest.x, a.z - dest.z) ? 0 : 12;
        const d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z) + toward;
        if (d < bd) {
          bd = d;
          bestE = e;
          bestDir = dir;
          bestS = s;
        }
      }
    }
    if (!bestE) return null;
    const ai = this.driverOn(bestE, bestDir, 0, bestS, cruise);
    ai.dest = { x: dest.x, z: dest.z, arrived: false, runReds };
    const p = this.lanePoint(bestE, bestDir, 0, bestS);
    v.place(p.x, p.z, Math.atan2(bestE.dx * bestDir, bestE.dz * bestDir));
    v.driver = 'ai';
    v.ai = ai;
    this.cars.push(v);
    return ai;
  }

  /** a fresh lane driver for a car placed on edge e */
  driverOn(e: Edge, dir: number, lane: number, s: number, cruise: number): AiDriver {
    return { edge: e.id, dir, lane, s, speed: 0, cruise, turn: null, loose: 0, waitT: 0, honk: 0, fleeing: false };
  }

  private stopDist(n: Node, rd: Road) {
    if (n.roads.length < 2) return 0;
    // (a bend in one winding street is not a junction: just enough room to round it off)
    if (n.edges.length === 2 && n.roads.every((id) => this.map.roads[id].slant)) return 2.4;
    let w = 0;
    for (const id of n.roads) {
      const r2 = this.map.roads[id];
      w = Math.max(w, r2.width / 2 + r2.walk);
    }
    // (a road that comes in at a slant stops further back: the corner beside it is a sharp one, and cars swing wide round it)
    return w + 1.0 + (rd.slant && n.edges.length > 2 && Math.min(Math.abs(rd.x1 - rd.x0), Math.abs(rd.z1 - rd.z0)) > 0.5 * Math.hypot(rd.x1 - rd.x0, rd.z1 - rd.z0) ? 5 : 0);
  }

  /** the way on from a junction: straight about half the time, never back where it came from unless there is nowhere else */
  private choose(e: Edge, dir: number, node: Node, lane = 0) {
    const fx = e.dx * dir, fz = e.dz * dir, lanes = this.map.roads[e.road].lanes;
    const way = (id: number) => { const ne = this.map.edges[id], d = ne.a === node.id ? 1 : -1; return [ne.dx * d, ne.dz * d]; };
    let opts = node.edges.filter((id) => id !== e.id);
    if (lanes > 1) {
      // left from the inside lane, right from the outside one
      const mine = opts.filter((id) => { const [x, z] = way(id), l = x * fz - z * fx; return lane === 0 ? l > -0.35 : lane === lanes - 1 ? l < 0.35 : Math.abs(l) < 0.35; });
      if (mine.length) opts = mine;
    }
    const on = opts.find((id) => { const [x, z] = way(id); return x * fx + z * fz > 0.97; });
    const next = !opts.length ? e.id : on !== undefined && this.r() < 0.6 ? on : opts[Math.floor(this.r() * opts.length)];
    const [x, z] = way(next), along = x * fx + z * fz, left = x * fz - z * fx;
    return { from: e.id, next, bend: THREE.MathUtils.clamp((1 - along) * 1.4, 0, 1), across: node.edges.length > 2 && left > 0.4, wait: 0 };
  }

  /** is anybody about to come through the junction the other way? */
  private oncoming(v: Vehicle, e: Edge, dir: number, node: Node) {
    const fx = e.dx * dir, fz = e.dz * dir;
    for (const o of this.cars) {
      const ai = o.ai as AiDriver;
      if (o === v || !ai || ai.loose > 0) continue;
      // (stood at the lights, or behind somebody; but one at the front of its queue on a green is about to come)
      if (ai.speed < 1.5 && (ai.turn || ai.waitT > 0 || ai.plan?.across || this.signal(node, steep(this.map.roads[this.map.edges[ai.edge].road]), this.map.roads[this.map.edges[ai.edge].road].slant) === 'r')) continue;
      const hx = Math.sin(o.yaw), hz = Math.cos(o.yaw), dx = node.x - o.pos.x, dz = node.z - o.pos.z, d = Math.hypot(dx, dz);
      if (hx * fx + hz * fz < -0.6 && d < 14 + ai.speed * 2.6 && (dx * hx + dz * hz > -4)) return true;
    }
    return false;
  }

  private beginTurn(v: Vehicle, ai: AiDriver, e: Edge, node: Node, forced?: number) {
    // pick an outgoing edge (no U-turns unless it's a dead end)
    const opts = node.edges.filter((id) => id !== e.id);
    let next = forced ?? (opts.length ? opts[Math.floor(this.r() * opts.length)] : e.id);
    // prefer straight on a little
    const straight = opts.find((id) => {
      const ne = this.map.edges[id];
      const d = ne.a === node.id ? 1 : -1;
      return Math.abs(ne.dx * d - e.dx * ai.dir) < 0.1 && Math.abs(ne.dz * d - e.dz * ai.dir) < 0.1;
    });
    if (forced === undefined && straight !== undefined && this.r() < 0.5) next = straight;
    ai.turn = this.curve(ai, e, node, next);
  }

  /** the line through a junction, from the stop line of one lane to the start of the next */
  private curve(ai: AiDriver, e: Edge, node: Node, next: number): NonNullable<AiDriver['turn']> {
    const ne = this.map.edges[next];
    const nextDir = ne.a === node.id ? 1 : -1;
    const nrd = this.map.roads[ne.road];
    const bendL = e.dx * ai.dir * (ne.dz * nextDir) - e.dz * ai.dir * (ne.dx * nextDir); // (+ right, - left)
    const nextLane = bendL > 0.35 ? nrd.lanes - 1 : bendL < -0.35 ? 0 : Math.min(ai.lane, nrd.lanes - 1);
    const p0 = this.lanePoint(e, ai.dir, ai.lane, e.len - this.stopDist(node, this.map.roads[e.road]));
    const s2 = this.stopDist(node, nrd);
    const p2 = this.lanePoint(ne, nextDir, nextLane, s2);
    // control point: where the two lane lines cross (or the middle if they're parallel)
    const d0x = e.dx * ai.dir, d0z = e.dz * ai.dir;
    const d1x = ne.dx * nextDir, d1z = ne.dz * nextDir;
    const den = d0x * d1z - d0z * d1x;
    let p1: THREE.Vector3;
    if (Math.abs(den) < 1e-3) p1 = p0.clone().add(p2).multiplyScalar(0.5);
    else {
      const t = ((p2.x - p0.x) * d1z - (p2.z - p0.z) * d1x) / den;
      p1 = new THREE.Vector3(p0.x + d0x * t, 0, p0.z + d0z * t);
    }
    const len = p0.distanceTo(p1) + p1.distanceTo(p2);
    return { p0, p1, p2, t: 0, len: Math.max(1, len * 0.92), next, nextDir, nextLane };
  }

  /** is somebody already in the junction whose line crosses the one this car is about to take? */
  private crossed(v: Vehicle, ai: AiDriver, e: Edge, node: Node, next: number) {
    let mine: NonNullable<AiDriver['turn']> | null = null;
    const at = (q: NonNullable<AiDriver['turn']>, t: number): [number, number] => {
      const u = 1 - t;
      return [q.p0.x * u * u + q.p1.x * 2 * u * t + q.p2.x * t * t, q.p0.z * u * u + q.p1.z * 2 * u * t + q.p2.z * t * t];
    };
    for (const o of this.cars) {
      const q = (o.ai as AiDriver | null)?.turn;
      if (o === v || !q || (o.ai as AiDriver).loose > 0 || Math.hypot(o.pos.x - node.x, o.pos.z - node.z) > 26) continue;
      mine ??= this.curve(ai, e, node, next);
      // (the rest of their way, against all of ours)
      for (let i = 0; i <= 4; i++) {
        const tail = Math.max(0, q.t - o.halfL / q.len), [ox, oz] = at(q, tail + (1 - tail) * (i / 4));
        for (let k = 0; k <= 6; k++) {
          const [mx, mz] = at(mine, k / 6);
          if ((mx - ox) ** 2 + (mz - oz) ** 2 < (v.halfW + o.halfW + 1) ** 2) return true;
        }
      }
    }
    return false;
  }

  /** is the far side full: somebody slow just past the junction, where this car would have to stop in the middle of it */
  private full(v: Vehicle, ai: AiDriver, e: Edge, node: Node, next: number) {
    const q = this.curve(ai, e, node, next), ne = this.map.edges[next], dx = ne.dx * q.nextDir, dz = ne.dz * q.nextDir;
    for (const o of this.cars) {
      if (o === v || o.speed > 3) continue;
      const x = o.pos.x - q.p2.x, z = o.pos.z - q.p2.z, along = x * dx + z * dz;
      if (along > -2 && along - o.halfL < v.halfL * 2 + 1.5 && Math.abs(x * dz - z * dx) < 1.7) return true;
    }
    return false;
  }

  /** how far along the line of a turn there is room: the gap to the first car in the way of it */
  private clearRound(v: Vehicle, q: NonNullable<AiDriver['turn']>, all: Vehicle[]) {
    let near = Infinity, who: Vehicle | null = null;
    const left = (1 - q.t) * q.len + 4, n = Math.max(3, Math.ceil(left / 1.6));
    for (const o of all) {
      if (o === v || Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) > left + o.halfL + v.halfL) continue;
      const hx = Math.sin(o.yaw), hz = Math.cos(o.yaw), r = v.halfW + o.halfW + 0.35;
      for (let i = 1; i <= n; i++) {
        const d = (i / n) * left, t = q.t + d / q.len;
        if (d >= near || d < v.halfL * 0.6) continue;
        let x: number, z: number;
        if (t <= 1) { const u = 1 - t; x = q.p0.x * u * u + q.p1.x * 2 * u * t + q.p2.x * t * t; z = q.p0.z * u * u + q.p1.z * 2 * u * t + q.p2.z * t * t; }
        else { const l = q.p1.distanceTo(q.p2) || 1, over = (t - 1) * q.len; x = q.p2.x + ((q.p2.x - q.p1.x) / l) * over; z = q.p2.z + ((q.p2.z - q.p1.z) / l) * over; }
        // (the other car as the line down its middle)
        const rx = x - o.pos.x, rz = z - o.pos.z, a = THREE.MathUtils.clamp(rx * hx + rz * hz, -o.halfL + o.halfW, o.halfL - o.halfW);
        if ((rx - hx * a) ** 2 + (rz - hz * a) ** 2 < r * r) { near = d; who = o; break; }
      }
    }
    return { near: near - v.halfL, who };
  }

  /** the gap to the first car on this car's way ahead: the rest of its lane, through the corner it means to take, and on */
  private alongLane(v: Vehicle, ai: AiDriver, e: Edge, look: number, all: Vehicle[]) {
    const pts: { x: number; z: number; d: number }[] = [], tmp = new THREE.Vector3(), node = this.map.nodes[ai.dir > 0 ? e.b : e.a], sd = this.stopDist(node, this.map.roads[e.road]);
    let d = 0;
    for (let s = ai.s + 1.5; s < e.len - sd && d < look; s += 1.5) (d = s - ai.s), this.lanePoint(e, ai.dir, ai.lane, s, tmp), pts.push({ x: tmp.x, z: tmp.z, d });
    const next = ai.plan?.from === e.id ? ai.plan.next : node.edges.length === 2 ? node.edges.find((id) => id !== e.id) : undefined;
    if (d < look && next !== undefined && next !== e.id) {
      const q = this.curve(ai, e, node, next), base = Math.max(0, e.len - sd - ai.s);
      for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t; pts.push({ x: q.p0.x * u * u + q.p1.x * 2 * u * t + q.p2.x * t * t, z: q.p0.z * u * u + q.p1.z * 2 * u * t + q.p2.z * t * t, d: base + q.len * t }); }
      const ne = this.map.edges[next];
      for (let s = this.stopDist(node, this.map.roads[ne.road]) + 1.5, k = 0; k < 12; s += 1.5, k++) this.lanePoint(ne, q.nextDir, q.nextLane, Math.min(s, ne.len), tmp), pts.push({ x: tmp.x, z: tmp.z, d: base + q.len + s });
    }
    let near = Infinity, who: Vehicle | null = null;
    for (const o of all) {
      if (o === v) continue;
      const ox = o.pos.x - v.pos.x, oz = o.pos.z - v.pos.z;
      if (ox * ox + oz * oz > (look + 6) ** 2) continue;
      const hx = Math.sin(o.yaw), hz = Math.cos(o.yaw), r = v.halfW + o.halfW + 0.2;
      for (const p of pts) {
        if (p.d - v.halfL > near) break;
        const rx = p.x - o.pos.x, rz = p.z - o.pos.z, a = THREE.MathUtils.clamp(rx * hx + rz * hz, -o.halfL + o.halfW, o.halfL - o.halfW);
        if ((rx - hx * a) ** 2 + (rz - hz * a) ** 2 < r * r) { near = p.d - v.halfL - o.halfW; who = o; break; }
      }
    }
    return { near, who };
  }

  /** a bend in the road, not a corner */
  private gentle(q: NonNullable<AiDriver['turn']>) {
    const ax = q.p1.x - q.p0.x, az = q.p1.z - q.p0.z, bx = q.p2.x - q.p1.x, bz = q.p2.z - q.p1.z;
    return ax * bx + az * bz > 0.82 * Math.hypot(ax, az) * Math.hypot(bx, bz);
  }

  /** nothing coming, and nothing standing, in the lane to the left for as far as it takes to get by */
  private clearBeside(v: Vehicle, all: Vehicle[], fx: number, fz: number) {
    for (const o of all) {
      if (o === v) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, ahead = dx * fx + dz * fz, left = dx * fz - dz * fx;
      if (left < 1.8 || left > 5.4 || ahead < -9) continue;
      // (what is coming the other way needs a good deal more room)
      const coming = -(o.vel.x * fx + o.vel.y * fz);
      if (ahead < 24 + Math.max(0, coming) * 5) return false;
    }
    return true;
  }

  /** put a settled car back on the nearest lane */
  private rejoin(v: Vehicle, ai: AiDriver) {
    let best = Infinity;
    const tmp = new THREE.Vector3();
    for (const e of this.map.edges) {
      for (const dir of [1, -1]) {
        const a = this.map.nodes[dir > 0 ? e.a : e.b];
        const dx = e.dx * dir, dz = e.dz * dir;
        const s = THREE.MathUtils.clamp((v.pos.x - a.x) * dx + (v.pos.z - a.z) * dz, 10, e.len - 10);
        this.lanePoint(e, dir, 0, s, tmp);
        let d = tmp.distanceTo(v.pos);
        if (ai.dest) {
          // a story car rejoins heading for its destination
          const b = this.map.nodes[dir > 0 ? e.b : e.a];
          if (Math.hypot(b.x - ai.dest.x, b.z - ai.dest.z) > Math.hypot(a.x - ai.dest.x, a.z - ai.dest.z)) d += 6;
        }
        if (d < best) {
          best = d;
          ai.edge = e.id;
          ai.dir = dir;
          ai.lane = 0;
          ai.s = s;
        }
      }
    }
    if (best > (ai.dest ? 16 : 13)) {
      // too far off the road: leave it parked where it is
      ai.loose = 9999;
      return;
    }
    ai.turn = null;
    ai.speed = 0;
  }
}
