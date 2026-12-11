import * as THREE from 'three';
import type { CityMap, Edge, Node } from '../world/map';
import { Vehicle } from '../entities/vehicle';
import type { Kit } from '../assets/kit';
import type { Textures } from '../world/city';
import type { CollisionWorld } from '../physics/collide';
import { LITE } from '../lite/lite';

/**
 * Traffic on the lane graph: right-hand driving, one or two lanes each way, smooth turns
 * through junctions, a two-phase signal cycle at every signalled junction (with amber), safe
 * following distance, stopping for people and the player. Cars that get hit become physical
 * until they come to rest.
 */

const LANE = 3.4;
const TYPES = ['sedan', 'sedan', 'sedan', 'compact', 'compact', 'suv', 'suv', 'pickup', 'coupe', 'van', 'taxi', 'sports', 'sedan', 'suv', 'compact', 'tarpon', 'sedan', 'coupe', 'stiletto', 'compact', 'muscle', 'hatch', 'wagon', 'drift', 'jeep', 'wagon', 'hatch', 'limo', 'muscle', 'jeep', 'gt', 'rally', 'classic', 'ta', 'vortex', 'gt', 'classic', 'minnow', 'minnow', 'lowrider', 'sovereign', 'fortress', 'fortress', 'hopper', 'medic', 'mako', 'monster', 'barracuda', 'bulwark', 'lowrider', 'minnow'];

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
  /** how far it has pulled over to the kerb to let a siren by (m) */
  pull?: number;
}

export class Traffic {
  readonly cars: Vehicle[] = [];
  max = 34;
  /** cruisers on patrol among the traffic */
  patrolMax = 2;
  get patrols() {
    return this.cars.filter((c) => c.type === 'police');
  }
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
  signal(node: Node, vertical: boolean): 'g' | 'a' | 'r' {
    if (!node.signal) return 'g';
    const cyc = 30;
    const ph = (this.t + node.id * 7.3) % cyc;
    const nsGreen = ph < cyc / 2;
    const local = ph % (cyc / 2);
    const mine = vertical ? nsGreen : !nsGreen;
    if (!mine) return 'r';
    return local > cyc / 2 - 3.5 ? 'a' : 'g';
  }

  get time() {
    return this.t;
  }

  /** a lane's point: distance s along edge e in direction dir, lane k */
  lanePoint(e: Edge, dir: number, lane: number, s: number, out = new THREE.Vector3()) {
    const rd = this.map.roads[e.road];
    const a = this.map.nodes[dir > 0 ? e.a : e.b];
    const dx = e.dx * dir, dz = e.dz * dir;
    const off = rd.median / 2 + (lane + 0.5) * LANE;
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
      if (this.cars.some((c) => Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 12)) continue;
      // there is always a patrol car or two about
      const type = this.patrols.length < this.patrolMax ? 'police' : TYPES[Math.floor(this.r() * TYPES.length)];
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
      this.spawnT = 0.15;
      this.spawnOne(focus, 70, LITE ? 170 : 220);
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i];
      if (Math.hypot(v.pos.x - focus.x, v.pos.z - focus.z) > (LITE ? 210 : 300) && !(v.ai as AiDriver).dest) {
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
        const vertical = rd.x0 === rd.x1;
        const sig = this.signal(endNode, vertical);
        if (endNode.signal && !ai.dest?.runReds && (sig === 'r' || (sig === 'a' && toStop > 12))) {
          if (toStop > -1) limit = Math.min(limit, Math.max(0, (toStop - 1.5) * 0.9));
        }
      }
      // look ahead along the heading for cars / people
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const look = 8 + v.speed * 1.4;
      let near = Infinity;
      for (const o of allVehicles) {
        if (o === v) continue;
        const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z;
        const ahead = dx * fx + dz * fz;
        if (ahead <= 0 || ahead > look) continue;
        const side = Math.abs(dx * fz - dz * fx);
        if (side < 2.2) near = Math.min(near, ahead - (o.halfL + v.halfL));
      }
      for (const ob of obstacles) {
        const dx = ob.x - v.pos.x, dz = ob.z - v.pos.z;
        const ahead = dx * fx + dz * fz;
        if (ahead <= 0 || ahead > look) continue;
        const side = Math.abs(dx * fz - dz * fx);
        if (side < 1.4 + ob.r) near = Math.min(near, ahead - v.halfL - ob.r);
      }
      if (near < Infinity) limit = Math.min(limit, Math.max(0, (near - 2.5) * 0.8));
      // a siren coming up behind: over to the kerb and let it by
      let yieldTo = 0;
      for (const o of sirens) {
        const dx = v.pos.x - o.pos.x, dz = v.pos.z - o.pos.z;
        const d = Math.hypot(dx, dz);
        if (o === v || d > 48 || v.type === 'police') continue;
        if ((dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw)) / (d || 1) > 0.3) yieldTo = 1.5;
      }
      ai.pull = (ai.pull ?? 0) + THREE.MathUtils.clamp((ai.turn ? 0 : yieldTo) - (ai.pull ?? 0), -1.2 * dt, 1.8 * dt);
      if (yieldTo) limit = Math.min(limit, 4);
      if (ai.fleeing) limit = Math.max(limit, ai.cruise * 1.4);
      if (ai.dest) {
        // a story car: slow for the last stretch and stop at the destination
        const dd = Math.hypot(ai.dest.x - v.pos.x, ai.dest.z - v.pos.z);
        if (dd < 40) limit = Math.min(limit, Math.max(0, (dd - 6) * 0.5));
        if (dd < 9) ai.dest.arrived = true;
      }
      // speed control
      const acc = limit > ai.speed ? 3.0 : 8.0;
      ai.speed += THREE.MathUtils.clamp(limit - ai.speed, -acc * dt, acc * dt);
      if (ai.speed < 0) ai.speed = 0;
      ai.waitT = ai.speed < 0.5 && near < 6 ? ai.waitT + dt : 0;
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
      }
    } else {
      ai.s += ai.speed * dt;
      const endNode = this.map.nodes[ai.dir > 0 ? e.b : e.a];
      const sd = this.stopDist(endNode, rd);
      if (ai.s >= e.len - sd) this.beginTurn(v, ai, e, endNode, choose?.(endNode, e) ?? undefined);
      this.lanePoint(e, ai.dir, ai.lane, Math.min(ai.s, e.len - sd), tmp);
      if (ai.pull) {
        tmp.x -= e.dz * ai.dir * ai.pull;
        tmp.z += e.dx * ai.dir * ai.pull;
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

  private stopDist(n: Node, rd: { width: number }) {
    if (n.roads.length < 2) return 0;
    let w = 0;
    for (const id of n.roads) {
      const r2 = this.map.roads[id];
      w = Math.max(w, r2.width / 2 + r2.walk);
    }
    return w + 1.0 + 0 * rd.width;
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
    const ne = this.map.edges[next];
    const nextDir = ne.a === node.id ? 1 : -1;
    const nrd = this.map.roads[ne.road];
    const nextLane = Math.min(ai.lane, nrd.lanes - 1);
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
    ai.turn = { p0, p1, p2, t: 0, len: Math.max(1, len * 0.92), next, nextDir, nextLane };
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
    if (best > (ai.dest ? 16 : 8)) {
      // too far off the road: leave it parked where it is
      ai.loose = 9999;
      return;
    }
    ai.turn = null;
    ai.speed = 0;
  }
}
