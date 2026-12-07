import * as THREE from 'three';
import { noFarShadow } from '../world/sky';
import type { Kit, KitObject } from '../assets/kit';
import type { Textures } from '../world/city';
import { makeKitMaterial, makeCarGlass } from '../render/kitMaterial';
import type { CollisionWorld } from '../physics/collide';

/**
 * A car: the Blender body (+ its see-through glass) and four wheels, driven by an arcade
 * model (bicycle steering, lateral grip that lets go under the handbrake or at the limit,
 * weight transfer shown as pitch and roll), colliding with the city as a chain of circles.
 */

export interface CarSpec {
  name: string;
  /** top speed m/s, acceleration m/s², grip */
  vmax: number;
  accel: number;
  grip: number;
  mass: number;
  paints: number[];
  /** how willingly the tail steps out (1 = an ordinary car) */
  drifty?: number;
}

export const CAR_SPECS: Record<string, CarSpec> = {
  sedan: { name: 'Cormorant', vmax: 52, accel: 7.5, grip: 7.0, mass: 1500, paints: [0x1d2a3a, 0x8a8f96, 0xe9e7e2, 0x6b1f22, 0x24452f, 0x0d0d0f, 0xc7b89a] },
  coupe: { name: 'Riptide GT', vmax: 64, accel: 10, grip: 8.0, mass: 1400, paints: [0xd8262f, 0xf2f2f2, 0x1a1a1c, 0x2457c5, 0xf5b700] },
  suv: { name: 'Everglade', vmax: 48, accel: 6.8, grip: 6.2, mass: 2100, paints: [0x2f3236, 0xe9e7e2, 0x4d5a3c, 0x1d2a3a, 0x8a8f96] },
  pickup: { name: 'Mule 2500', vmax: 47, accel: 6.5, grip: 6.0, mass: 2300, paints: [0xb3261e, 0xe9e7e2, 0x2f3236, 0x1f4e79, 0x7c6a4f] },
  compact: { name: 'Pipit', vmax: 45, accel: 7.0, grip: 7.2, mass: 1150, paints: [0x7fc8c4, 0xf4a7b9, 0xf3e3c3, 0x3a7d44, 0xe9e7e2, 0xff8a3d] },
  sports: { name: 'Stingray RS', vmax: 76, accel: 10.5, grip: 9.5, mass: 1350, paints: [0xff2d55, 0x00b3a4, 0xffd23f, 0x111111, 0xf2f2f2, 0x7a3cff] },
  stiletto: { name: 'Stiletto', vmax: 94, accel: 12.5, grip: 11.5, mass: 1380, paints: [0x1f8fff, 0xe8e6e1, 0x111214, 0xc8102e, 0xf2b705, 0x2f6f4f] },
  tarpon: { name: 'Tarpon GT', vmax: 88, accel: 11.5, grip: 10.6, mass: 1550, paints: [0xa50f1a, 0x0f1012, 0xd9d6cf, 0x1d3b2a, 0x6d7a86, 0x0e2c5a] },
  van: { name: 'Packet', vmax: 40, accel: 5.2, grip: 5.6, mass: 2600, paints: [0xf2f2f2, 0xc9c9c9, 0x1f4e79] },
  taxi: { name: 'Cormorant Cab', vmax: 50, accel: 7.2, grip: 7.0, mass: 1500, paints: [0xf6c20f] },
  police: { name: 'Interceptor', vmax: 60, accel: 9.2, grip: 8.0, mass: 1700, paints: [0x101214] },
  muscle: { name: 'Bulldog SS', vmax: 80, accel: 11, grip: 7.6, mass: 1650, drifty: 1.3, paints: [0xf26a1b, 0x0f1012, 0xe8e6e1, 0x1c3f94, 0x2d5e3a, 0xb3122e] },
  hatch: { name: 'Sandpiper GTI', vmax: 66, accel: 9.6, grip: 8.6, mass: 1250, paints: [0xd8262f, 0xf2f2f2, 0x1a1a1c, 0x3a6ea5, 0x8a8f96] },
  wagon: { name: 'Gannet Estate', vmax: 54, accel: 7.6, grip: 7.2, mass: 1600, paints: [0x24452f, 0xc7b89a, 0x1d2a3a, 0x8a8f96, 0x6b1f22, 0xe9e7e2] },
  drift: { name: 'Kaze R', vmax: 74, accel: 10.5, grip: 8.4, mass: 1240, drifty: 1.6, paints: [0xf2f2f2, 0x111214, 0xf5b700, 0x00b3a4, 0x7a3cff, 0xff2d55] },
  limo: { name: 'Regent Stretch', vmax: 50, accel: 6.2, grip: 6.6, mass: 2900, paints: [0x0d0d0f, 0xf2f2f2, 0x1d2a3a] },
  jeep: { name: 'Gator 4x4', vmax: 50, accel: 7.4, grip: 6.8, mass: 2000, paints: [0x4d5a3c, 0xc7b89a, 0x2f3236, 0xb3261e, 0xf2f2f2, 0x1f4e79] },
  // drift and race cars (2026-12-07)
  rally: { name: 'Sirocco Rally', vmax: 70, accel: 11, grip: 9.0, mass: 1300, drifty: 1.35, paints: [0x1c3f94, 0xf2f2f2, 0xf5b700, 0xd8262f, 0x111214] },
  gt: { name: 'Hayate GT', vmax: 78, accel: 10.8, grip: 8.6, mass: 1380, drifty: 1.7, paints: [0xf2f2f2, 0xff2d55, 0x111214, 0x00b3a4, 0xf26a1b, 0x7a3cff] },
  classic: { name: "Corsair '72", vmax: 72, accel: 10.2, grip: 7.2, mass: 1550, drifty: 1.8, paints: [0x2d5e3a, 0xf5b700, 0x6b1f22, 0x1c3f94, 0xe8e6e1, 0x0f1012] },
  ta: { name: 'Raijin TA', vmax: 86, accel: 12, grip: 10.8, mass: 1280, drifty: 1.2, paints: [0x00b3a4, 0x111214, 0xf2f2f2, 0xff2d55, 0xf5b700] },
  vortex: { name: 'Vortex', vmax: 102, accel: 13.5, grip: 12, mass: 1320, paints: [0xf2b705, 0x111214, 0x7a3cff, 0x1f8fff, 0xe8e6e1, 0xc8102e] },
};

export type Driver = 'player' | 'ai' | 'police' | null;

export class Vehicle {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly wheels: THREE.Object3D[] = [];
  readonly spec: CarSpec;
  readonly meta: NonNullable<KitObject['car']>;
  readonly mat: THREE.MeshStandardMaterial;
  /** position (ground contact centre), yaw (0 = facing +z) */
  readonly pos = new THREE.Vector3();
  yaw = 0;
  readonly vel = new THREE.Vector2();
  yawRate = 0;
  steer = 0;
  throttle = 0;
  brake = 0;
  handbrake = false;
  driver: Driver = null;
  health = 1000;
  /** smoothed for the body motion */
  private pitch = 0;
  private roll = 0;
  private lastVf = 0;
  private wheelSpin = 0;
  /** 0..1 how sideways it's going (for tyre smoke + squeal) */
  slip = 0;
  /** sliding on purpose (see step), the slip angle (rad) while it lasts */
  drifting = false;
  driftAngle = 0;
  private driftOut = 0;
  /** an impact this frame (m/s), for sound / camera shake / damage */
  impact = 0;
  siren = false;
  sirenPhase = 0;
  lights = false;
  indicate = 0;
  sinking = 0;
  /** reference back to the AI that owns it */
  ai: unknown = null;
  readonly radius: number;
  paint = new THREE.Color();
  readonly halfL: number;
  readonly halfW: number;
  readonly type: string;
  destroyed = false;
  private fire: THREE.PointLight | null = null;
  private hi!: { body: THREE.BufferGeometry; mat: THREE.Material; glass: THREE.BufferGeometry | null; wheel: THREE.BufferGeometry };
  private lo: { body: THREE.BufferGeometry; mat: THREE.Material; glass: THREE.BufferGeometry | null; wheel: THREE.BufferGeometry } | null = null;
  private bodyMesh!: THREE.Mesh;
  private glassMesh: THREE.Mesh | null = null;
  private spins: THREE.Mesh[] = [];
  private far = false;

  /** swap to the light version beyond a few car lengths (and back) */
  setLod(far: boolean) {
    if (!this.lo || far === this.far) return;
    this.far = far;
    const v = far ? this.lo : this.hi;
    this.bodyMesh.geometry = v.body;
    this.bodyMesh.material = v.mat;
    if (this.glassMesh && v.glass) this.glassMesh.geometry = v.glass;
    for (const s of this.spins) s.geometry = v.wheel;
  }
  /** vertical speed (m/s) and flight: ramps launch the car */
  vy = 0;
  airborne = false;
  /** seconds in the air on this flight, and where it took off */
  air = 0;
  readonly takeoff = new THREE.Vector3();
  /** a landing this frame: downward speed at touchdown (m/s) */
  landed = 0;
  /** the ground's slope under the car (rad, + = nose up) */
  private grade = 0;
  private airPitch = 0;
  /** seconds since it took a hard hit or landed (for the combo system) */
  wreckT = 0;

  constructor(kit: Kit, type: string, tex: Textures, materials: Map<string, THREE.MeshStandardMaterial>, paint?: number) {
    this.type = type;
    const ko = kit.objects.get(type)!;
    this.meta = ko.car!;
    this.spec = CAR_SPECS[type];
    // per-car material (its paint colour and light state are uniforms)
    let base = materials.get(type);
    if (!base) {
      base = makeKitMaterial({ albedo: tex.albedo, normal: tex.normal, ao: ko.ao, physical: true, car: true });
      materials.set(type, base);
    }
    this.mat = cloneKitMat(base);
    const p = paint ?? this.spec.paints[Math.floor(Math.random() * this.spec.paints.length)];
    this.paint.set(p);
    (this.mat.userData.kit.uPaint.value as THREE.Color).copy(this.paint);
    const bodyMesh = new THREE.Mesh(ko.geometry, this.mat);
    this.hi = { body: ko.geometry, mat: this.mat, glass: kit.objects.get(type + '_glass')?.geometry ?? null, wheel: kit.objects.get(type + '_wheel')!.geometry };
    this.bodyMesh = bodyMesh;
    // the far version: same uniforms (paint, lights), lighter geometry, no AO bake of its own
    const lko = kit.objects.get(type + '_lod');
    if (lko) {
      let lbase = materials.get(type + '_lod');
      if (!lbase) {
        lbase = makeKitMaterial({ albedo: tex.albedo, normal: tex.normal, physical: true, car: true });
        materials.set(type + '_lod', lbase);
      }
      this.lo = { body: lko.geometry, mat: cloneKitMat(lbase, this.mat.userData.kit), glass: kit.objects.get(type + '_lod_glass')?.geometry ?? null, wheel: kit.objects.get(type + '_wheel_lod')?.geometry ?? this.hi.wheel };
    }
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.body.add(bodyMesh);
    const gko = kit.objects.get(type + '_glass');
    if (gko) {
      const g = new THREE.Mesh(gko.geometry, glassMat());
      g.renderOrder = 2;
      this.glassMesh = g;
      this.body.add(g);
    }
    const wko = kit.objects.get(type + '_wheel')!;
    let wmat = materials.get(type + '_wheel');
    if (!wmat) {
      wmat = makeKitMaterial({ albedo: tex.albedo, normal: tex.normal });
      materials.set(type + '_wheel', wmat);
    }
    for (const [wx, wy] of this.meta.wheels) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, this.meta.wr, -wy);
      const spin = new THREE.Mesh(wko.geometry, wmat);
      this.spins.push(spin);
      spin.castShadow = true;
      if (wx < 0) spin.rotation.y = Math.PI;
      const holder = new THREE.Group();
      holder.add(spin);
      pivot.add(holder);
      this.group.add(pivot);
      this.wheels.push(pivot);
    }
    this.group.add(this.body);
    this.halfL = this.meta.L / 2;
    this.halfW = this.meta.W / 2;
    this.radius = this.halfW;
    this.group.userData.vehicle = this;
    noFarShadow(this.group);
  }

  get speed() {
    return this.vel.length();
  }
  get forward() {
    return new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw));
  }
  /** forward speed (signed) */
  get vf() {
    return this.vel.x * Math.sin(this.yaw) + this.vel.y * Math.cos(this.yaw);
  }

  place(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.vel.set(0, 0);
    this.yawRate = 0;
    this.sync(0);
  }

  /** physics step (player, police and knocked AI cars) */
  step(dt: number, world: CollisionWorld, groundY: (x: number, z: number) => number) {
    const s = this.spec;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -fz, rz = fx;
    let vf = this.vel.x * fx + this.vel.y * fz;
    let vl = this.vel.x * rx + this.vel.y * rz;
    const dead = this.health <= 0 || this.sinking > 0;
    const fly = this.airborne;
    const thr = dead || fly ? 0 : this.throttle;
    const brk = dead || fly ? 0 : this.brake;
    // engine: strong low down, fading towards top speed
    // (the handbrake locks the driven rear wheels: the engine can't push through it)
    if (thr > 0 && this.handbrake) vf += s.accel * thr * 0.15 * dt;
    else if (thr > 0) {
      if (vf < -0.5) vf += 14 * thr * dt;
      else vf += s.accel * thr * Math.max(0.08, 1 - (vf / s.vmax) ** 2) * dt;
    }
    if (brk > 0) {
      if (vf > 0.5) vf -= 16 * brk * dt;
      else vf -= 6 * brk * Math.max(0, 1 + vf / 12) * dt; // reverse
    }
    // rolling + air drag
    vf -= vf * (0.02 + Math.abs(vf) * 0.0007) * dt;
    if (thr === 0 && brk === 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1.2 * dt);
    if (this.handbrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (this.drifting ? 2.2 : 6) * dt);
    // steering: less lock at speed (more of it held in a drift, for the counter-steer)
    const lock = 0.62 / (1 + Math.abs(vf) * (this.drifting ? 0.018 : 0.045));
    const ang = this.steer * lock;
    const wb = this.meta.wb;
    const target = (vf * Math.tan(ang)) / wb;
    // ---- drifting: the handbrake (or a big lift-and-turn / power-on flick in a lively car) breaks the rear loose;
    // then the throttle holds the angle, the counter-steer catches it, and the car keeps most of its speed
    const beta = Math.atan2(vl, Math.max(2, Math.abs(vf)));
    const lively = (s.drifty ?? 1) * (s.accel >= 10 ? 1.15 : 0.9);
    if (!fly && !dead && vf > 7) {
      if (this.handbrake) this.drifting = true;
      else if (thr > 0.6 && Math.abs(this.steer) > 0.75 && vf > 13 && lively > 1.05 && Math.abs(this.yawRate) > 0.35) this.drifting = true;
    }
    if (this.drifting) {
      const settled = Math.abs(beta) < 0.09 && !this.handbrake;
      this.driftOut = settled ? this.driftOut + dt : 0;
      if (this.driftOut > 0.25 || vf < 4 || fly || dead) this.drifting = false;
    }
    let grip = fly ? 0 : s.grip * (dead ? 0.6 : 1);
    if (this.drifting) {
      // the rear lets go: the velocity follows the nose slowly
      grip *= this.handbrake ? 0.16 : 0.3 / Math.min(1.6, lively);
      // yaw: the steering (with the counter-steer it allows), the throttle pushing the tail out, the slide's own pull
      const push = thr * Math.sign(beta || this.steer) * 0.55 * lively;
      const want = target * 0.75 + push + beta * 0.25;
      this.yawRate += (want - this.yawRate) * Math.min(1, 3.4 * dt);
      // past ~75 degrees it's a spin
      if (Math.abs(beta) > 1.3) this.yawRate *= 1 - Math.min(1, dt * 0.5);
      // the sideways speed is fed back into forward speed (the throttle drives it through the slide)
      vf += Math.abs(vl) * (0.1 + thr * 0.22) * dt;
    } else if (fly) this.yawRate += (this.steer * 0.9 - this.yawRate) * Math.min(1, dt * 1.5);
    else this.yawRate += (target - this.yawRate) * Math.min(1, 7 * dt);
    // the lateral grip limit: past it the car slides
    const latAcc = Math.abs(vf * this.yawRate);
    const limit = s.grip * 1.55;
    const over = this.drifting ? 0 : Math.max(0, latAcc - limit) / limit;
    vl -= vl * Math.min(1, grip * (1 / (1 + over * 2)) * dt);
    // the handbrake throws the tail out (drift entry)
    if (this.handbrake && Math.abs(vf) > 6 && !fly) vl += this.yawRate * vf * 0.3 * dt;
    this.driftAngle = this.drifting ? beta : 0;
    this.slip = fly ? 0 : THREE.MathUtils.clamp(Math.abs(vl) / 6 + over * 0.8, 0, 1);
    if (fly) {
      // keep the momentum: the car turns under it, the velocity does not follow
      const vx = this.vel.x, vz = this.vel.y;
      this.yaw += this.yawRate * dt;
      this.vel.set(vx, vz).multiplyScalar(1 - 0.004 * dt);
    } else {
      this.yaw += this.yawRate * dt;
      this.vel.set(fx * vf + rx * vl, fz * vf + rz * vl);
    }
    // integrate
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.y * dt;
    // ground / water / flight
    const gy = groundY(this.pos.x, this.pos.z);
    const G = 11.5;
    this.landed = 0;
    if (this.sinking > 0 || (gy < -2 && this.pos.y < -0.55)) {
      // in the water: sink
      if (this.airborne) {
        this.airborne = false;
        this.landed = -this.vy;
      }
      this.sinking += dt;
      this.vy = 0;
      this.pos.y = Math.max(-4, this.pos.y - dt * (1.5 + this.sinking));
      this.vel.multiplyScalar(1 - Math.min(1, dt * 1.5));
      this.yawRate *= 1 - Math.min(1, dt * 2);
    } else if (this.airborne) {
      this.air += dt;
      this.vy -= G * dt;
      this.pos.y += this.vy * dt;
      this.airPitch += (THREE.MathUtils.clamp(Math.atan2(this.vy, Math.max(4, this.vel.length())) * 0.8, -0.5, 0.45) - this.airPitch) * Math.min(1, dt * 2.2);
      if (this.pos.y <= gy) {
        this.landed = -this.vy;
        this.pos.y = gy;
        this.vy = 0;
        this.airborne = false;
      }
    } else {
      // ride the ground; where it falls away faster than the car can fall, it flies
      const ny = gy < -2 ? -6 : gy;
      const climb = (ny - this.pos.y) / Math.max(1e-3, dt);
      const ballistic = this.pos.y + this.vy * dt - 0.5 * G * dt * dt;
      if (ny < ballistic - 0.03 && (this.vy > 1.2 || ny < -2) && dt > 0) {
        this.airborne = true;
        this.air = 0;
        this.takeoff.copy(this.pos);
        this.airPitch = this.grade;
        this.pos.y = ballistic;
        this.vy -= G * dt;
      } else {
        this.vy = THREE.MathUtils.clamp(climb, -20, 20);
        this.pos.y = ny;
      }
    }
    // the slope under the car (pitches the body on a ramp)
    if (!this.airborne && this.sinking === 0) {
      const h = this.meta.L * 0.4;
      const gF = groundY(this.pos.x + fx * h, this.pos.z + fz * h), gB = groundY(this.pos.x - fx * h, this.pos.z - fz * h);
      this.grade = gF > -2 && gB > -2 ? Math.atan2(gF - gB, 2 * h) : 0;
    }
    // collisions with the city: three circles down the length
    this.impact = 0;
    const n = 3;
    for (let k = 0; k < n; k++) {
      const off = (k / (n - 1) - 0.5) * (this.meta.L - this.meta.W) * 0.95;
      const cx = this.pos.x + fx * off, cz = this.pos.z + fz * off;
      const hit = world.pushCircle(cx, cz, this.halfW * 0.98, this.pos.y + 0.3, (b) => b.kind === 'soft' || (b.kind === 'breakable' && this.speed > 4));
      if (hit) {
        this.pos.x += hit.dx;
        this.pos.z += hit.dz;
        const vn = this.vel.x * hit.nx + this.vel.y * hit.nz;
        if (vn < 0) {
          const e = 0.25;
          this.vel.x -= (1 + e) * vn * hit.nx;
          this.vel.y -= (1 + e) * vn * hit.nz;
          // scrape: lose some tangential speed too
          this.vel.multiplyScalar(1 - Math.min(0.5, Math.abs(vn) * 0.02));
          this.impact = Math.max(this.impact, -vn);
          // a hit off the centre line spins the car
          this.yawRate += (off / this.halfL) * vn * 0.08 * Math.sign(hit.nx * rz - hit.nz * rx || 1);
        }
      }
    }
    if (this.impact > 4) this.damage(this.impact * this.impact * 0.6);
    if (this.landed > 11) this.damage((this.landed - 11) ** 2 * 3);
    if (this.impact > 6) this.wreckT = 0;
    else this.wreckT += dt;
    this.sync(dt);
  }

  damage(amount: number) {
    if (this.health <= 0) return;
    this.health -= amount;
    if (this.health <= 0) this.health = 0;
  }

  /** visual: body pitch/roll, wheel spin/steer, lights */
  sync(dt: number) {
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    const vf = this.vf;
    const acc = dt > 0 ? (vf - this.lastVf) / dt : 0;
    this.lastVf = vf;
    const latAcc = vf * this.yawRate;
    const tp = THREE.MathUtils.clamp(-acc * 0.004, -0.05, 0.05);
    const tr = THREE.MathUtils.clamp(latAcc * 0.006, -0.06, 0.06);
    const k = Math.min(1, dt * 6);
    this.pitch += (tp - this.pitch) * k;
    this.roll += (tr - this.roll) * k;
    const lean = this.airborne ? this.airPitch : this.grade;
    this.body.rotation.set(this.pitch - lean, 0, this.roll);
    if (this.sinking > 0) this.body.rotation.x = Math.min(0.5, this.sinking * 0.2);
    this.wheelSpin += (vf * dt) / this.meta.wr;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      const front = i < 2;
      w.rotation.y = front ? this.steer * 0.55 : 0;
      (w.children[0] as THREE.Object3D).rotation.x = this.wheelSpin;
    }
    const u = this.mat.userData.kit;
    const braking = this.brake > 0.1 && vf > 0.5;
    u.uLights.value.set(this.lights ? 1 : 0, braking ? 1 : 0, this.indicate < 0 ? (Math.sin(performance.now() / 160) > 0 ? 1 : 0) : 0, this.indicate > 0 ? (Math.sin(performance.now() / 160) > 0 ? 1 : 0) : 0);
    if (this.siren) this.sirenPhase += dt * 1.6;
    u.uSiren.value = this.siren ? this.sirenPhase : -1;
    // a wrecked car: blackened and smoking
    if (this.health <= 0 && !this.destroyed) {
      this.destroyed = true;
      (u.uPaint.value as THREE.Color).setRGB(0.04, 0.035, 0.03);
    }
  }

  /** world position of the driver's door (left side) */
  doorPos(out = new THREE.Vector3()) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    // left of a car facing +z is +x
    const lx = fz, lz = -fx;
    const seatZ = -this.meta.seat[1];
    return out.set(this.pos.x + lx * (this.halfW + 0.6) + fx * seatZ, this.pos.y, this.pos.z + lz * (this.halfW + 0.6) + fz * seatZ);
  }

  /** the seat in the car's frame (game coords) */
  seatLocal(out = new THREE.Vector3()) {
    return out.set(this.meta.seat[0], this.meta.seat[2] - 0.45, -this.meta.seat[1]);
  }

  dispose() {
    this.group.removeFromParent();
    this.mat.dispose();
    this.fire?.dispose();
  }
}

let _glass: THREE.MeshPhysicalMaterial | null = null;
function glassMat() {
  return (_glass ??= makeCarGlass());
}

/** a clone that shares the program (same onBeforeCompile + cache key) but owns its uniforms */
function cloneKitMat(base: THREE.MeshStandardMaterial, share?: Record<string, { value: unknown }>): THREE.MeshStandardMaterial {
  // Material.clone JSON-copies userData, and ours holds the texture arrays (tens of MB):
  // take it off for the clone, or every new car stalls the game for seconds
  const u = base.userData.kit;
  const ud = base.userData;
  base.userData = {};
  const m = base.clone() as THREE.MeshStandardMaterial;
  base.userData = ud;
  const mine = share ?? {
    tAlbedo: u.tAlbedo,
    tNormal: u.tNormal,
    uPaint: { value: new THREE.Color(1, 1, 1) },
    uLights: { value: new THREE.Vector4() },
    uSiren: { value: -1 },
    uEmissive: { value: 1 },
  };
  m.userData = { kit: mine };
  const obc = base.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    obc.call(base, sh, r);
    Object.assign(sh.uniforms, mine);
  };
  m.customProgramCacheKey = base.customProgramCacheKey;
  return m;
}
