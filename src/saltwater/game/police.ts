import * as THREE from 'three';
import { Vehicle } from '../entities/vehicle';
import type { Kit } from '../assets/kit';
import type { Textures } from '../world/city';
import type { CollisionWorld } from '../physics/collide';
import type { PeopleKit } from '../../people/Humans';
import { Human } from '../entities/human';
import type { CityMap, Node, Edge } from '../world/map';
import type { Traffic, AiDriver } from './traffic';
import { Tactics, type Orders } from './tactics';

/**
 * Heat: crimes raise a wanted level of one to five badges when someone sees them; police
 * cruisers come with sirens, chase (aiming ahead of you, ramming at higher levels), and
 * officers get out and shoot when you're on foot or stopped. Out of sight for long enough,
 * the level cools one badge at a time. Stopped with a cruiser alongside: arrested.
 */

export interface Cop {
  car: Vehicle;
  officer: Human | null;
  /** the other one in the car (from two badges up) */
  mate?: Human | null;
  state: 'chase' | 'out' | 'leave';
  stuck: number;
  reverse: number;
  fireT: number;
  /** the road route to the target, and when to re-plan */
  path: { x: number; z: number }[];
  planT: number;
  /** lane driving (far away) until it has you in sight, then physical pursuit */
  lane: AiDriver | null;
  /** searching: the point in the search area this cruiser is checking */
  search?: { x: number; z: number } | null;
  /** a roadblock: parked across the road until you reach it (seconds left) */
  hold?: number;
}

export class Police {
  level = 0;
  /** 0..1 progress towards the next badge from smaller crimes */
  heat = 0;
  /** time out of sight */
  lostT = 0;
  seen = true;
  readonly cops: Cop[] = [];
  private spawnT = 0;
  bustT = 0;
  private r = Math.random;
  /** the player's last known position (the search centre) */
  readonly lastKnown = new THREE.Vector3();
  onShoot: ((from: THREE.Vector3, at: THREE.Vector3, hit: boolean) => void) | null = null;
  /** they gave up looking */
  onLost: (() => void) | null = null;
  /** the way between two points when one of them is indoors (the next place to walk to, or null: straight there) */
  through: ((from: THREE.Vector3, to: THREE.Vector3) => { x: number; z: number } | null) | null = null;
  /** where a car should pull up for somebody indoors at P */
  kerb: ((P: THREE.Vector3) => THREE.Vector3 | null) | null = null;
  private tmpT = new THREE.Vector3();
  readonly tactics: Tactics;
  /** you have a gun out or have fired one (the game says), and how long they go on treating you that way */
  threat = false;
  private callT = 2;
  /** is there anybody near enough to see you go by (the game says) */
  bystanders: (at: THREE.Vector3) => boolean = () => false;
  /** the helicopter has you (airunit.ts) */
  aloft = false;
  private threatT = 0;
  /** cruisers knocked out of the chase (wrecked, or the crew down): the game takes them over as parked cars */
  readonly abandoned: Vehicle[] = [];
  /** officers who went down (left lying where they fell) */
  readonly fallen: Human[] = [];
  /** 0 day .. 1 night: they see less far in the dark */
  night = 0;
  /** out of sight and outside the search area: this long and they give up */
  escapeT = 0;
  /** the search area: a circle round where they last saw you */
  get searchR() {
    return 60 + this.level * 30;
  }
  get escapeNeed() {
    return 3 + this.level * 2.4;
  }

  /** a shot into a moving cruiser through the glass: the driver is hit and the car rolls to a stop */
  hitCrew(car: Vehicle): boolean {
    const i = this.cops.findIndex((c) => c.car === car);
    if (i < 0) return false;
    const c = this.cops[i];
    if (c.officer) return false;
    car.siren = false;
    car.driver = null;
    car.throttle = 0;
    this.cops.splice(i, 1);
    this.abandoned.push(car);
    return true;
  }

  constructor(
    private map: CityMap,
    private kit: Kit,
    private tex: Textures,
    private mats: Map<string, THREE.MeshStandardMaterial>,
    private people: PeopleKit,
    private scene: THREE.Scene,
    private world: CollisionWorld,
    private groundY: (x: number, z: number) => number,
    private traffic: Traffic,
  ) {
    this.tactics = new Tactics(world);
  }

  /** a crime: severity 1 = a badge, fractions add up */
  crime(sev: number, at: THREE.Vector3, witnessed = true) {
    if (!witnessed) return;
    this.heat += sev;
    while (this.heat >= 1 && this.level < 5) {
      this.heat -= 1;
      this.level++;
    }
    if (this.level >= 5) this.heat = 0;
    this.lostT = 0;
    this.escapeT = 0;
    this.lastKnown.copy(at);
  }

  clear() {
    this.level = 0;
    this.heat = 0;
    for (const c of this.cops) c.state = 'leave';
  }

  get searching() {
    return this.level > 0 && !this.seen;
  }

  /** is an officer within d of a point (chasing, or a patrol car going by)? */
  watching(at: THREE.Vector3, d: number) {
    return this.cops.some((c) => c.state !== 'leave' && c.car.pos.distanceTo(at) < d) || this.traffic.patrols.some((v) => v.health > 0 && !v.tumble && v.pos.distanceTo(at) < d);
  }

  /** the nearest patrol car answers the call: lights on, out of the traffic and after you */
  private answer(target: THREE.Vector3): boolean {
    let best: Vehicle | null = null, bd = 190;
    for (const v of this.traffic.patrols) {
      const ai = v.ai as AiDriver;
      const d = v.pos.distanceTo(target);
      if (d < bd && v.health > 0 && ai.loose === 0 && !v.tumble) {
        bd = d;
        best = v;
      }
    }
    if (!best) return false;
    const lane = best.ai as AiDriver;
    this.traffic.release(best);
    best.driver = 'police';
    best.siren = best.lights = true;
    this.cops.push({ car: best, officer: null, state: 'chase', stuck: 0, reverse: 0, fireT: 1 + this.r(), path: [], planT: 0, lane });
    return true;
  }

  /** two cruisers nose to nose across the road you're flying down */
  private blockT = 0;
  private roadblock(P: THREE.Vector3, vel: THREE.Vector2): boolean {
    const sp = vel.length();
    const ux = vel.x / sp, uz = vel.y / sp;
    const D = 110 + sp * 1.6;
    const qx = P.x + ux * D, qz = P.z + uz * D;
    for (const e of this.map.edgesNear(qx, qz, 40)) {
      const al = e.dx * ux + e.dz * uz;
      if (Math.abs(al) < 0.94) continue;
      const a = this.map.nodes[e.a];
      const s = (qx - a.x) * e.dx + (qz - a.z) * e.dz;
      if (s < 16 || s > e.len - 16 || Math.abs((qx - a.x) * e.dz - (qz - a.z) * e.dx) > 14) continue;
      const dir = al > 0 ? 1 : -1;
      for (const k of [1, -1]) {
        const p = this.traffic.lanePoint(e, dir * k, 0, k > 0 ? (dir > 0 ? s : e.len - s) : dir > 0 ? e.len - s : s);
        if (this.traffic.cars.some((c) => c.pos.distanceTo(p) < 7)) continue;
        const car = new Vehicle(this.kit, 'police', this.tex, this.mats);
        car.driver = 'police';
        car.place(p.x, p.z, Math.atan2(e.dx * dir, e.dz * dir) + k * (Math.PI / 2 - 0.25));
        car.siren = car.lights = true;
        this.scene.add(car.group);
        this.cops.push({ car, officer: null, state: 'chase', stuck: 0, reverse: 0, fireT: 1 + this.r(), path: [], planT: 0, lane: null, hold: 14 });
      }
      return true;
    }
    return false;
  }

  private spawnCop(target: THREE.Vector3, vel?: THREE.Vector2) {
    if (this.answer(target)) return;
    // running: they come in from where you're heading
    if (vel && vel.length() > 14) target = target.clone().add(new THREE.Vector3(vel.x, 0, vel.y).multiplyScalar(3.2));
    // on a road 80-140 m away (out in the open, like the airport, anywhere up to 520 m)
    const near = this.map.edgesNear(target.x, target.z, 140), wide = this.map.edgesNear(target.x, target.z, 520);
    for (let tries = 0; tries < 64 && wide.length; tries++) {
      const cand = tries < 44 && near.length ? near : wide, e = cand[Math.floor(this.r() * cand.length)];
      const a = this.map.nodes[e.a];
      const s = this.r() * e.len;
      const x = a.x + e.dx * s, z = a.z + e.dz * s;
      const d = Math.hypot(x - target.x, z - target.z);
      if (tries < 44 ? d < 75 || d > 150 : d < 60 || d > 520) continue;
      const car = new Vehicle(this.kit, 'police', this.tex, this.mats);
      car.driver = 'police';
      // on the lane heading towards the target end of the edge
      const b = this.map.nodes[e.b];
      const dir = Math.hypot(b.x - target.x, b.z - target.z) < Math.hypot(a.x - target.x, a.z - target.z) ? 1 : -1;
      const sAlong = dir > 0 ? s : e.len - s;
      const lane = this.traffic.driverOn(e, dir, 0, sAlong, 24);
      lane.speed = 12;
      const p = this.traffic.lanePoint(e, dir, 0, sAlong);
      car.place(p.x, p.z, Math.atan2(e.dx * dir, e.dz * dir));
      car.siren = true;
      car.lights = true;
      this.scene.add(car.group);
      this.cops.push({ car, officer: null, state: 'chase', stuck: 0, reverse: 0, fireT: 1 + this.r(), path: [], planT: 0, lane });
      return;
    }
  }

  update(dt: number, player: { pos: THREE.Vector3; vel: THREE.Vector2; inCar: Vehicle | null; alive: boolean }, losCheck: (a: THREE.Vector3, b: THREE.Vector3) => boolean, damagePlayer: (n: number, from: THREE.Vector3) => void, others: Vehicle[]) {
    const P = player.pos;
    // sight: a cop close enough with a clear line (less far at night, and a car moving fast is hard to follow)
    this.seen = this.aloft;
    const range = (52 + this.level * 6) * (1 - this.night * 0.3);
    for (const c of this.cops) {
      if (c.state === 'leave') continue;
      const src = c.officer && c.officer.alive ? c.officer.pos : c.car.pos;
      const d = src.distanceTo(P);
      if (d < range && (d < 12 || losCheck(src, P))) this.seen = true;
    }
    if (this.level > 0) {
      if (this.seen) {
        this.lostT = 0;
        this.escapeT = 0;
        this.lastKnown.copy(P);
      } else {
        this.lostT += dt;
        // somebody rings it in: from two badges up, wherever there are people about, they hear where you went past
        this.callT -= dt;
        if (this.callT <= 0) {
          this.callT = 2.2 + this.r() * 1.6;
          if (this.level >= 2 && this.r() < 0.18 + this.level * 0.11 && this.bystanders(P)) {
            this.lastKnown.copy(P);
            this.escapeT = 0;
            for (const c of this.cops) (c.search = null), (c.planT = 0);
          }
        }
        // out of the search area: they lose you altogether in a few seconds
        const out = Math.hypot(P.x - this.lastKnown.x, P.z - this.lastKnown.z) > this.searchR;
        this.escapeT = out ? this.escapeT + dt : Math.max(0, this.escapeT - dt * 0.5);
        if (this.escapeT > this.escapeNeed) {
          this.level = 0;
          this.lostT = 0;
          this.escapeT = 0;
          this.clear();
          this.onLost?.();
        } else if (this.lostT > 9 + this.level) {
          // lying low inside it: a badge at a time
          this.level--;
          this.lostT = 0;
          if (this.level === 0) {
            this.clear();
            this.onLost?.();
          }
        }
      }
    }
    // keep enough cruisers (fewer than before: 1, 2, 2, 3, 4)
    const want = [0, 1, 2, 3, 4, 5][this.level];
    const active = this.cops.filter((c) => c.state !== 'leave').length;
    this.spawnT -= dt;
    if (active < want && this.spawnT <= 0) {
      this.spawnT = 6 - this.level * 0.8;
      // they come to where they think you are, not where you are
      this.spawnCop(this.seen ? P : this.lastKnown, this.seen ? player.vel : undefined);
    }
    this.blockT -= dt;
    if (this.level >= 3 && this.seen && this.blockT <= 0 && player.inCar && player.vel.length() > 20 && this.cops.length < want + 2) this.blockT = this.roadblock(P, player.vel) ? 26 - this.level * 3 : 2;
    const baseTarget = this.seen ? P : this.lastKnown;
    this.tactics.tick();
    this.threatT = this.threat ? 12 : Math.max(0, this.threatT - dt);
    const orders: Orders = {
      level: this.level, threat: this.threatT > 0 || this.level >= 3, player: P, vel: player.vel, inCar: !!player.inCar, alive: player.alive, los: losCheck,
      cars: others.filter((v) => Math.abs(v.pos.x - P.x) < 60 && Math.abs(v.pos.z - P.z) < 60 && v !== player.inCar),
      shoot: (o, hit) => {
        if (hit) damagePlayer(3 + this.level * 0.8, o.pos);
        this.onShoot?.(o.pos.clone().setY(o.pos.y + 1.4), P.clone().setY(P.y + 1.1), hit);
      },
    };
    // holed up indoors and they know it: the cars pull up outside, in a row
    const door = this.level > 0 && (this.seen || this.lastKnown.distanceTo(P) < 15) ? this.kerb?.(P) ?? null : null;
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i];
      const car = c.car;
      // searching: each cruiser checks points round the last place they saw you
      let target = baseTarget;
      if (!this.seen && this.level > 0) {
        if (!c.search || Math.hypot(car.pos.x - c.search.x, car.pos.z - c.search.z) < 18) {
          const a = this.r() * Math.PI * 2, rr = this.r() * this.searchR * 0.8;
          c.search = { x: this.lastKnown.x + Math.cos(a) * rr, z: this.lastKnown.z + Math.sin(a) * rr };
        }
        target = this.tmpT.set(c.search.x, 0, c.search.z);
      } else c.search = null;
      if (door) target = this.tmpT.copy(door);
      // (one of the two down: the other fights on)
      if (c.officer && !c.officer.alive && c.mate?.alive) (this.fallen.push(c.officer), (c.officer = c.mate), (c.mate = null));
      else if (c.mate && !c.mate.alive) (this.fallen.push(c.mate), (c.mate = null));
      // a wrecked cruiser, or one whose officer is down, is out of it: the car stays where it is (yours to take)
      if (car.health <= 0 || car.upset || (c.officer && !c.officer.alive)) {
        car.siren = false;
        car.driver = null;
        car.lights = false;
        this.cops.splice(i, 1);
        this.abandoned.push(car);
        if (c.officer) this.fallen.push(c.officer);
        if (c.mate) this.fallen.push(c.mate);
        continue;
      }
      const d = car.pos.distanceTo(door ?? P);
      if (car.tumble) {
        c.lane = null;
        car.step(dt, this.world, this.groundY);
        continue;
      }
      if (c.state === 'leave') {
        car.siren = false;
        if (d > 200) {
          car.dispose();
          c.officer?.dispose();
          c.mate?.dispose();
          this.cops.splice(i, 1);
          continue;
        }
      }
      if (c.state === 'out' && c.officer) {
        for (const o of [c.officer, c.mate]) {
          if (!o) continue;
          if (!o.alive || o.state === 'down') o.move(dt, new THREE.Vector2(), this.world, this.groundY);
          else this.tactics.act(o, dt, orders, car, Math.hypot(P.x - o.pos.x, P.z - o.pos.z) < 60 ? this.through?.(o.pos, P) ?? null : null, this.groundY);
        }
        // back in the car if you drive off
        const dist = Math.min(c.officer.pos.distanceTo(P), c.mate ? c.mate.pos.distanceTo(P) : 1e9);
        if (c.officer.alive && (player.inCar ? dist > 30 && player.vel.length() > 5 : dist > 75)) {
          for (const o of [c.officer, c.mate]) if (o) this.tactics.forget(o), o.dispose();
          c.officer = c.mate = null;
          c.state = 'chase';
        }
        car.throttle = 0;
        car.brake = 1;
        car.step(dt, this.world, this.groundY);
        continue;
      }
      if (c.hold) {
        // the roadblock: sit tight until you're on it (or through it, or gone another way)
        c.hold = Math.max(0, c.hold - dt);
        if (d < 16 || car.speed > 1) c.hold = 0;
        car.throttle = 0;
        car.brake = 1;
        car.handbrake = true;
        car.step(dt, this.world, this.groundY);
        continue;
      }
      // far away: drive the lanes like traffic (fast, through red lights), turning towards you
      if (c.lane) {
        const inSight = (d < 55 && losCheck(car.pos, target)) || d < 20;
        if (!inSight && c.state === 'chase') {
          const ai = c.lane;
          ai.speed += THREE.MathUtils.clamp((ai.turn ? 14 : this.seen ? 26 + this.level * 3 : 20 + this.level * 2.4) - ai.speed, -12 * dt, 7 * dt);
          this.traffic.advance(car, ai, dt, (node, from) => this.towards(node, from, target));
          car.throttle = 0.8;
          car.brake = 0;
          car.sync(dt);
          continue;
        }
        // hand over to physics, keeping the speed
        c.lane = null;
      } else if (c.state === 'chase' && d > 70 && !losCheck(car.pos, target)) {
        // lost you: back onto the nearest lane going our way
        c.lane = this.relane(car);
      }
      // driving: pure pursuit along a lane-offset line through the route's junctions
      // (re-planned every couple of seconds), straight at you once the way is clear
      c.planT -= dt;
      const direct = (d < 60 && losCheck(car.pos, target)) || d < 18;
      if (!direct && (c.planT <= 0 || c.path.length < 2)) {
        c.planT = 2.5;
        const nodes = this.map.route(car.pos.x, car.pos.z, target.x, target.z);
        // never plan back through a junction that's behind us
        const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
        while (nodes.length > 1 && (nodes[0].x - car.pos.x) * fx + (nodes[0].z - car.pos.z) * fz < 4) nodes.shift();
        c.path = lanePolyline(nodes, car.pos, target);
      }
      const lead = player.inCar ? Math.min(1.2, d / 30) : 0;
      let tx = target.x + player.vel.x * lead, tz = target.z + player.vel.y * lead;
      // each has a job: one on your tail (from three badges it leans on your back wheel until you spin), one up each side
      // to get past and box you in
      let pace = Infinity;
      if (direct && this.seen && player.inCar && player.vel.length() > 6 && d < 34) {
        const q = player.inCar, qx = Math.sin(q.yaw), qz = Math.cos(q.yaw), rx = car.pos.x - P.x, rz = car.pos.z - P.z, al = rx * qx + rz * qz, la = rx * qz - rz * qx;
        const job = this.cops.filter((k) => k.state === 'chase' && !k.hold).indexOf(c) % 3, v = player.vel.length(), s = job === 0 ? Math.sign(la) || 1 : job === 1 ? 1 : -1;
        if (job === 0) {
          const turnIn = this.level >= 3 && al > -q.halfL - 4.5 && al < 0.5 && Math.abs(la) < 4.2;
          const a = turnIn ? -q.halfL * 0.7 + v * 0.12 : -q.halfL - 1.5 + v * 0.35, b = turnIn ? -s * 0.6 : this.level >= 3 ? s * 1.9 : 0;
          (tx = P.x + qx * a + qz * b), (tz = P.z + qz * a - qx * b);
          pace = v + (al < -9 ? 12 : this.level >= 3 ? 5 : 1.5);
        } else if (al > q.halfL + 2.5 && Math.abs(la) < 3.4 && al < 18) {
          // in front: sit there and slow down
          (tx = P.x + qx * (al + 14) + qz * la * 0.3), (tz = P.z + qz * (al + 14) - qx * la * 0.3);
          pace = Math.max(0, v * 0.72 - 1);
        } else {
          const a = Math.min(al + 15, q.halfL + 9) + v * 0.3, b = al > q.halfL + 1 ? s * 0.8 : s * 3.1;
          (tx = P.x + qx * a + qz * b), (tz = P.z + qz * a - qx * b);
          pace = v + 10;
        }
      }
      // flat out they're no match for a fast car: a few m/s quicker at each badge
      let want = Math.min(29 + this.level * 3.4, pace);
      if (!direct && c.path.length >= 2) {
        const look = 9 + car.speed * 0.45;
        const ahead = pursuit(c.path, car.pos.x, car.pos.z, look);
        tx = ahead.x;
        tz = ahead.z;
        want = ahead.corner;
        // trim the part of the line already driven
        if (ahead.index > 1) c.path.splice(0, ahead.index - 1);
      }
      let ang = Math.atan2(tx - car.pos.x, tz - car.pos.z) - car.yaw;
      ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      // feelers
      const look = 8 + car.speed * 0.6;
      let avoid = 0;
      for (const side of [-0.4, 0.4]) {
        const a = car.yaw + side;
        const hit = this.world.ray(car.pos.x, 0.8, car.pos.z, Math.sin(a), 0, Math.cos(a), look, (b) => b.kind === 'soft' || b.kind === 'breakable');
        if (hit.t < look) avoid -= Math.sign(side) * (1 - hit.t / look) * (direct ? 1.4 : 0.6);
      }
      let steer = THREE.MathUtils.clamp(ang * 2.2 + avoid, -1, 1);
      if (c.reverse > 0) {
        c.reverse -= dt;
        car.throttle = 0;
        car.brake = 1;
        car.steer = -steer;
      } else {
        car.steer = steer;
        const close = d < 14;
        const slow = player.inCar ? player.inCar.speed : 0;
        if (Math.abs(ang) > 0.9) want = Math.min(want, 7);
        if ((close || (door && d < 18)) && (!player.inCar || slow < 3)) want = 0;
        car.throttle = car.speed < want ? 1 : 0;
        car.brake = car.speed > want + 3 ? 1 : 0;
        car.handbrake = false;
      }
      car.step(dt, this.world, this.groundY);
      // stuck against something: back out
      if (car.speed < 1 && car.throttle > 0.5 && c.reverse <= 0) {
        c.stuck += dt;
        if (c.stuck > 1.2) {
          c.reverse = 1.3;
          c.stuck = 0;
        }
      } else c.stuck = 0;
      // stop and get out next to a player on foot or in a stopped car
      if (c.state === 'chase' && d < (door ? 20 : 14) && car.speed < 2 && (!player.inCar || player.inCar.speed < 3)) {
        c.state = 'out';
        const o = this.ready.pop() ?? this.newOfficer();
        const door = car.doorPos();
        o.pos.copy(door);
        o.health = this.level >= 4 ? 120 : 75;
        this.scene.add(o.root);
        c.officer = o;
        if (this.level >= 2) {
          const q = (c.mate = this.ready.pop() ?? this.newOfficer());
          q.pos.copy(car.pos).multiplyScalar(2).sub(door);
          q.pos.y = door.y;
          q.health = o.health;
          this.scene.add(q.root);
        }
      }
    }
    // arrest: you're stopped (or on foot) with an officer or cruiser right next to you
    const close = this.cops.some((c) => c.state !== 'leave' && (c.officer ? [c.officer, c.mate].some((o) => o?.alive && o.state !== 'down' && o.pos.distanceTo(P) < 2.6) : c.car.pos.distanceTo(P) < 4.5));
    const still = player.inCar ? player.inCar.speed < 1.5 : player.vel.length() < 1.0;
    if (this.level > 0 && close && still && player.alive) this.bustT += dt;
    else this.bustT = Math.max(0, this.bustT - dt * 2);
  }

  /** officers dressed and waiting: making one takes a few frames' time, and the chase is no moment for it */
  private ready: Human[] = [];
  newOfficer() {
    return new Human(this.people, { female: false, body: 'Pilot_Male_03', tone: this.r(), hair: 'none', hairColor: 0x1a1a1a, top: 'polo', topColor: 0x1b2b4a, bottom: 'trousers', bottomColor: 0x111622, cap: 0x111622 });
  }
  /** one more in waiting (up to four): the game calls this in a quiet moment; the new one, or null */
  standby(): Human | null {
    if (this.ready.length >= 4 || !this.people.avatars.has('Pilot_Male_03')) return null;
    const o = this.newOfficer();
    this.ready.push(o);
    return o;
  }

  /** an officer's uniform for somebody else (a bank's guard) */
  lend(): Human {
    return this.ready.pop() ?? this.newOfficer();
  }

  private relane(car: Vehicle): AiDriver | null {
    let best: AiDriver | null = null, bd = 25;
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    for (const e of this.map.edgesNear(car.pos.x, car.pos.z, 40)) {
      for (const dir of [1, -1]) {
        const align = e.dx * dir * fx + e.dz * dir * fz;
        if (align < -0.2) continue;
        const a = this.map.nodes[dir > 0 ? e.a : e.b];
        const s = THREE.MathUtils.clamp((car.pos.x - a.x) * e.dx * dir + (car.pos.z - a.z) * e.dz * dir, 6, e.len - 6);
        const p = this.traffic.lanePoint(e, dir, 0, s);
        const d = Math.hypot(p.x - car.pos.x, p.z - car.pos.z) + (1 - align) * 6;
        if (d < bd) {
          bd = d;
          best = this.traffic.driverOn(e, dir, 0, s, 24);
          best.speed = Math.max(6, car.speed);
        }
      }
    }
    return best;
  }

  /** at a junction: the outgoing edge that leads towards the target (by road distance) */
  private towards(node: Node, from: Edge, target: THREE.Vector3): number | null {
    let best: number | null = null, bd = Infinity;
    const routeLen = (x0: number, z0: number) => {
      const r = this.map.route(x0, z0, target.x, target.z);
      let L = 0;
      let px = x0, pz = z0;
      for (const p of r) {
        L += Math.hypot(p.x - px, p.z - pz);
        px = p.x;
        pz = p.z;
      }
      return L + Math.hypot(target.x - px, target.z - pz);
    };
    for (const id of node.edges) {
      if (id === from.id && node.edges.length > 1) continue;
      const e = this.map.edges[id];
      const other = this.map.nodes[e.a === node.id ? e.b : e.a];
      // straight-line check first: is the target on this edge?
      const onEdge = pointSegDist(target.x, target.z, node.x, node.z, other.x, other.z) < 12;
      const L = onEdge ? 0 : e.len + routeLen(other.x, other.z);
      if (L < bd) {
        bd = L;
        best = id;
      }
    }
    return best;
  }

  /** all the cruisers (for traffic avoidance and collisions) */
  get vehicles(): Vehicle[] {
    return this.cops.map((c) => c.car);
  }
  get officers(): Human[] {
    return this.cops.flatMap((c) => [c.officer, c.mate]).filter((o): o is Human => !!o);
  }

  reset() {
    for (const c of this.cops) {
      c.car.dispose();
      c.officer?.dispose();
      c.mate?.dispose();
    }
    this.cops.length = 0;
    for (const o of this.fallen) o.dispose();
    this.fallen.length = 0;
    this.level = 0;
    this.heat = 0;
    this.bustT = 0;
    this.escapeT = 0;
    this.aloft = false;
  }
}

/** the route's junctions as a line in the right-hand lane, from the car to the target */
function lanePolyline(nodes: { x: number; z: number }[], from: THREE.Vector3, to: THREE.Vector3): { x: number; z: number }[] {
  const pts: { x: number; z: number }[] = [{ x: from.x, z: from.z }];
  const all = [...nodes, { x: to.x, z: to.z }];
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    const q = all[i + 1];
    if (!q) {
      pts.push(p);
      break;
    }
    const dx = q.x - p.x, dz = q.z - p.z;
    const L = Math.hypot(dx, dz);
    if (L < 1) continue;
    const ux = dx / L, uz = dz / L;
    // right of travel is (-uz, ux)
    const off = 2.6;
    const ox = -uz * off, oz = ux * off;
    const inset = Math.min(9, L / 2);
    pts.push({ x: p.x + ux * inset + ox, z: p.z + uz * inset + oz }, { x: q.x - ux * inset + ox, z: q.z - uz * inset + oz });
  }
  return pts;
}

/** pure pursuit: the point `look` metres along the line past the car's closest point, and a speed for the bend ahead */
function pursuit(pts: { x: number; z: number }[], x: number, z: number, look: number) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < Math.min(pts.length, 8); i++) {
    const d = Math.hypot(pts[i].x - x, pts[i].z - z);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  let acc = 0;
  let i = best;
  let px = pts[i].x, pz = pts[i].z;
  let corner = 40;
  let travelled = 0;
  for (; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    // how sharp is the bend at b, and how far away
    const c = pts[i + 2];
    if (c) {
      const a1 = Math.atan2(b.x - a.x, b.z - a.z), a2 = Math.atan2(c.x - b.x, c.z - b.z);
      const turn = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)));
      const dist = travelled + L;
      if (turn > 0.35 && dist < 60) corner = Math.min(corner, 9 + (1 - Math.min(1, turn / 1.6)) * 14 + dist * 0.35);
    }
    travelled += L;
    if (acc + L >= look) {
      const t = (look - acc) / Math.max(L, 1e-6);
      px = a.x + (b.x - a.x) * t;
      pz = a.z + (b.z - a.z) * t;
      return { x: px, z: pz, corner, index: best };
    }
    acc += L;
    px = b.x;
    pz = b.z;
  }
  return { x: px, z: pz, corner, index: best };
}

function pointSegDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
