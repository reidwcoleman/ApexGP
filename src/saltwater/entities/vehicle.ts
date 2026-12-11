import * as THREE from 'three';
import { noFarShadow } from '../world/sky';
import type { Kit, KitObject } from '../assets/kit';
import type { Textures } from '../world/city';
import { makeKitMaterial, makeCarGlass } from '../render/kitMaterial';
import type { CollisionWorld } from '../physics/collide';
import { newDrive, stepDrive, shove } from '../physics/carsim';
import { tumbleStep, type Tumble } from '../physics/tumble';
import { LITE } from '../lite/lite';
import { oneCar, type OneCar } from '../lite/cars';
import type { Mods } from './mods';

/**
 * A car: the body (+ its see-through glass) and four wheels on springs, driven by the two-axle tyre model in
 * physics/carsim.ts. Each wheel stands on what is under it (kerbs, ramps) and the body rides on them: it dives,
 * squats, leans and bottoms out on a landing. It hits the city as a chain of circles with proper leverage (clip a
 * corner and it spins), dents where it was hit, and a big enough hit or blast rolls it over (a box tumbling on the
 * ground) until it comes to rest on its wheels, its side or its roof.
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
  // ten more (2026-12-11)
  mako: { name: 'Mako One', vmax: 108, accel: 14.5, grip: 12.4, mass: 1300, paints: [0x0e7c86, 0x111214, 0xf2f2f2, 0xff5d1f, 0x2b1b6b, 0xb8ff2c] },
  barracuda: { name: 'Barracuda LM', vmax: 104, accel: 14, grip: 12.8, mass: 1050, drifty: 1.15, paints: [0xe8e6e1, 0xd8262f, 0x1f8fff, 0xf5b700, 0x111214] },
  lowrider: { name: "Del Rey '64", vmax: 54, accel: 8, grip: 6.4, mass: 1850, drifty: 1.4, paints: [0x6a1b9a, 0x0e7c4a, 0xb3122e, 0x1f4ed8, 0xe07a1f, 0x111214] },
  sovereign: { name: 'Sovereign', vmax: 70, accel: 9.4, grip: 7.8, mass: 2500, paints: [0x0f1a2e, 0x3b1220, 0xe9e2d2, 0x0d0d0f, 0x5b6b5a] },
  minnow: { name: 'Minnow', vmax: 36, accel: 6, grip: 7, mass: 720, paints: [0xffd23f, 0x7fc8c4, 0xf4a7b9, 0xff5d5d, 0xf2f2f2] },
  fortress: { name: 'Fortress', vmax: 60, accel: 9.6, grip: 7, mass: 2600, paints: [0x111214, 0xf2f2f2, 0x4d5a3c, 0x5c1a22, 0x6d7a86] },
  monster: { name: 'Gator Crusher', vmax: 52, accel: 10.5, grip: 8, mass: 4600, drifty: 1.2, paints: [0x39d353, 0xff3b2f, 0x7a3cff, 0x1f8fff, 0xff9f1c] },
  hopper: { name: 'Dune Hopper', vmax: 66, accel: 11, grip: 7.8, mass: 1900, drifty: 1.5, paints: [0xff8a3d, 0xf2f2f2, 0x1c3f94, 0x111214, 0xf5b700] },
  medic: { name: 'Medic 1', vmax: 52, accel: 8, grip: 6.4, mass: 3200, paints: [0xf6f6f2] },
  bulwark: { name: 'Bulwark', vmax: 44, accel: 6.8, grip: 6.4, mass: 7500, paints: [0x23272b, 0x3a4636, 0x1b2438] },
};

export type Driver = 'player' | 'ai' | 'police' | null;

export class Vehicle {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly wheels: THREE.Object3D[] = [];
  spec: CarSpec;
  meta: NonNullable<KitObject['car']>;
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
  /** the drive model's state (gear, revs, slide; velocities are copied in and out: the game pushes cars about) */
  readonly drive = newDrive();
  /** the body on its springs: height, nose-down and left-up angle, and their rates */
  private heave = 0;
  heaveV = 0;
  private pitch = 0;
  private pitchV = 0;
  private roll = 0;
  private rollV = 0;
  /** how high each wheel stands (relative to pos.y) */
  private wheelH = [0, 0, 0, 0];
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
  /** it has a light bar to switch on */
  get hasSiren() {
    return this.type === 'police' || this.type === 'medic' || this.type === 'bulwark';
  }
  sirenPhase = 0;
  lights = false;
  indicate = 0;
  sinking = 0;
  /** reference back to the AI that owns it */
  ai: unknown = null;
  readonly radius: number;
  paint = new THREE.Color();
  readonly halfL: number;
  halfW: number;
  readonly type: string;
  destroyed = false;
  private fire: THREE.PointLight | null = null;
  hi!: { body: THREE.BufferGeometry; mat: THREE.Material; glass: THREE.BufferGeometry | null; wheel: THREE.BufferGeometry };
  lo: { body: THREE.BufferGeometry; mat: THREE.Material; glass: THREE.BufferGeometry | null; wheel: THREE.BufferGeometry } | null = null;
  bodyMesh!: THREE.Mesh;
  glassMesh: THREE.Mesh | null = null;
  spins: THREE.Mesh[] = [];
  /** the dark under the car: ambient light never gets there */
  private contact!: THREE.Mesh;
  far = false;
  // ---- what the garage did to it (entities/mods.ts)
  mods: Mods | null = null;
  /** how much higher it rides, how much of a hit gets through, seconds of nitro being burnt, what's left in the bottle */
  ride = 0;
  hitK = 1;
  boosting = false;
  nitro = 1;
  /** gadgets with moving parts */
  readonly moving: ((dt: number) => void)[] = [];
  bits: THREE.Group | null = null;
  under: THREE.Mesh | null = null;
  kit0: { hi: THREE.BufferGeometry; lo: THREE.BufferGeometry | null; glass: THREE.Material } | null = null;
  baseMeta!: NonNullable<KitObject['car']>;
  /** a gun on the roof */
  gun: { kind: 'minigun' | 'rpg'; yaw: THREE.Object3D; pitch: THREE.Object3D; muzzles: THREE.Vector3[]; next: number; spin: THREE.Object3D | null; spinV: number } | null = null;
  private one: OneCar | null = null;
  private own = false;

  /** swap to the light version beyond a few car lengths (and back) */
  setLod(far: boolean) {
    if (this.one) {
      // (the light renderer) your own car in full, the rest in one piece, with turning wheels on the near ones
      const own = this.driver === 'player';
      if (far === this.far && own === this.own) return;
      this.far = far;
      this.own = own;
      this.bodyMesh.geometry = own ? this.hi.body : far ? this.one.far : this.one.body;
      this.bodyMesh.material = own ? this.hi.mat : this.lo!.mat;
      if (this.glassMesh) this.glassMesh.visible = own;
      for (const s of this.spins) s.geometry = own ? this.hi.wheel : this.lo!.wheel;
      if (own) Vehicle.wantBody?.(this.type);
      for (const w of this.wheels) w.visible = own || !far;
      return;
    }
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
    this.meta = this.baseMeta = ko.car!;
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
    if (LITE && this.lo) {
      this.one = oneCar(kit, type);
      bodyMesh.geometry = this.one.body;
      this.bodyMesh.material = this.lo.mat;
      if (this.glassMesh) this.glassMesh.visible = false;
      for (const s of this.spins) s.geometry = this.lo.wheel;
    }
    this.contact = new THREE.Mesh(contactGeo(), contactMat());
    this.contact.scale.set(this.meta.W * 1.22, 1, this.meta.L * 1.1);
    this.contact.position.y = 0.03;
    this.contact.renderOrder = 1;
    // (the light renderer draws everybody's in one go: lite/contacts.ts)
    if (!LITE) this.group.add(this.contact);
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
    this.tumble = null;
    this.upset = false;
    this.still = 0;
    this.group.rotation.set(0, yaw, 0);
    this.sync(0);
  }

  /** what the wheels stand on (kerbs and all), how it grips, and a parked car in the way: set by the game */
  static surface: ((x: number, z: number) => number) | null = null;
  static gripAt: ((x: number, z: number) => number) | null = null;
  static unpark: ((index: number) => void) | null = null;
  /** (the light renderer) somebody is about to drive one of these: fetch its full body */
  static wantBody: ((type: string) => void) | null = null;

  /** turning inertia per unit of mass (a box's) */
  get inertia() {
    return ((this.meta.L * this.meta.L + this.meta.W * this.meta.W) / 12) * 1.15;
  }

  /** a push (change of speed, m/s) at a world point: moves and turns the car */
  push(jx: number, jz: number, px = this.pos.x, pz = this.pos.z) {
    const t = { vx: this.vel.x, vz: this.vel.y, r: this.yawRate };
    shove(t, jx, jz, px - this.pos.x, pz - this.pos.z, this.inertia);
    this.vel.set(t.vx, t.vz);
    this.yawRate = THREE.MathUtils.clamp(t.r, -7, 7);
    this.still = 0;
  }

  /** a contact at a world point with normal n (towards this car): bounce and scrape. Returns the closing speed */
  private contactHit(px: number, pz: number, nx: number, nz: number, e: number, mu: number): number {
    const ox = px - this.pos.x, oz = pz - this.pos.z;
    const vx = this.vel.x + this.yawRate * oz, vz = this.vel.y - this.yawRate * ox;
    const vn = vx * nx + vz * nz;
    if (vn >= 0) return 0;
    const I = this.inertia;
    const ln = oz * nx - ox * nz;
    const j = (-(1 + e) * vn) / (1 + (ln * ln) / I);
    const tx = -nz, tz = nx;
    const vt = vx * tx + vz * tz, lt = oz * tx - ox * tz;
    const jt = THREE.MathUtils.clamp(-vt / (1 + (lt * lt) / I), -mu * j, mu * j);
    this.push(nx * j + tx * jt, nz * j + tz * jt, px, pz);
    return -vn;
  }

  /** seconds it has been standing still (a car at rest costs nothing) */
  private still = 0;
  private acc = 0;

  /** physics step (player, police and knocked AI cars) */
  step(dt: number, world: CollisionWorld, groundY: (x: number, z: number) => number) {
    if (this.tumble) {
      this.rolling(dt, world, groundY);
      return;
    }
    // parked and at rest: nothing to do until something hits it
    if (this.throttle === 0 && this.speed < 0.04 && Math.abs(this.yawRate) < 0.02 && !this.airborne && this.sinking === 0) {
      this.still += dt;
      if (this.still > 1.5) {
        this.impact = this.landed = this.slip = 0;
        this.vel.set(0, 0);
        this.wreckT += dt;
        if (this.health <= 0 && !this.destroyed) this.sync(dt);
        return;
      }
    } else this.still = 0;
    const s = this.boosting ? { ...this.spec, vmax: this.spec.vmax * 1.35, accel: this.spec.accel * 1.5 + 9 } : this.spec;
    const dead = this.health <= 0 || this.sinking > 0;
    const d = this.drive;
    d.yaw = this.yaw;
    d.vx = this.vel.x;
    d.vz = this.vel.y;
    d.r = this.yawRate;
    const inp = { steer: this.steer, throttle: dead ? 0 : this.throttle, brake: dead ? 0.15 : this.brake, handbrake: this.handbrake, hold: this.driver ? 1 : 0.35 };
    const grip = this.airborne ? 0 : (dead ? 0.6 : 1) * (Vehicle.gripAt?.(this.pos.x, this.pos.z) ?? 1);
    if (this.airborne) d.r += (this.steer * 0.9 - d.r) * Math.min(1, dt * 1.5);
    this.acc = Math.min(this.acc + dt, 0.1);
    const H = 1 / 120;
    const n = Math.max(1, Math.round(this.acc / H));
    const h = this.acc / n;
    this.acc = 0;
    for (let k = 0; k < n; k++) {
      stepDrive(d, s, this.meta.wb, inp, h, grip);
      this.pos.x += d.vx * h;
      this.pos.z += d.vz * h;
    }
    this.yaw = d.yaw;
    this.vel.set(d.vx, d.vz);
    this.yawRate = d.r;
    this.drifting = d.drifting;
    this.driftAngle = d.drifting ? d.beta : 0;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const side = Math.abs(this.vel.x * fz - this.vel.y * fx);
    this.slip = this.airborne ? 0 : THREE.MathUtils.clamp(Math.max(side / 6, d.slideF * 0.7, d.slideR * 0.8, d.spin * 0.6), 0, 1);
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
      // thrown up by a blast, not a ramp: it goes end over end
      if (this.air === 0 && this.vy > 7 && this.driver !== 'player') {
        this.rollOver(this.vel.x, this.vy, this.vel.y, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 7);
        return;
      }
      this.air += dt;
      this.vy -= G * dt;
      this.pos.y += this.vy * dt;
      this.airPitch += (THREE.MathUtils.clamp(Math.atan2(this.vy, Math.max(4, this.vel.length())) * 0.8, -0.5, 0.45) - this.airPitch) * Math.min(1, dt * 2.2);
      if (this.pos.y <= gy) {
        this.landed = -this.vy;
        this.pos.y = gy;
        this.vy = 0;
        this.airborne = false;
        // down onto the springs
        this.heaveV -= Math.min(5, this.landed * 0.45);
        this.pitchV += THREE.MathUtils.clamp(this.airPitch * this.landed * 0.35, -2, 2);
      }
    } else {
      // ride the ground; where it falls away faster than the car can fall, it flies
      const ny = gy < -2 ? -6 : gy;
      const climb = (ny - this.pos.y) / Math.max(1e-3, dt);
      const ballistic = this.pos.y + this.vy * dt - 0.5 * G * dt * dt;
      if (ny < ballistic - 0.03 && (this.vy > 1.2 || ny < -2) && dt > 0) {
        this.airborne = true;
        this.air = 1e-4;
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
      const hh = this.meta.L * 0.4;
      const gF = groundY(this.pos.x + fx * hh, this.pos.z + fz * hh), gB = groundY(this.pos.x - fx * hh, this.pos.z - fz * hh);
      this.grade = gF > -2 && gB > -2 ? Math.atan2(gF - gB, 2 * hh) : 0;
    }
    // collisions with the city: three circles down the length
    this.impact = 0;
    const R = this.halfW * 0.98;
    let shoved = -1;
    for (let k = 0; k < 3; k++) {
      const off = (k / 2 - 0.5) * (this.meta.L - this.meta.W) * 0.95;
      const cx = this.pos.x + fx * off, cz = this.pos.z + fz * off;
      const hit = world.pushCircle(cx, cz, R, this.pos.y + 0.3, (b) => {
        if (b.kind === 'soft' || (b.kind === 'breakable' && this.speed > 4)) return true;
        // a parked car: hard enough and it is a loose one (the next frame's car-to-car contact takes it from there)
        const pk = b.kind === 'car' ? (b.ref as { parked?: number } | undefined)?.parked : undefined;
        if (pk === undefined || !Vehicle.unpark || (this.speed < 1.8 && this.throttle < 0.3)) return false;
        const lx = (cx - b.x) * b.c - (cz - b.z) * b.s, lz = (cx - b.x) * b.s + (cz - b.z) * b.c;
        if (Math.abs(lx) < b.hx + R && Math.abs(lz) < b.hz + R) shoved = pk;
        return true;
      });
      if (hit) {
        this.pos.x += hit.dx;
        this.pos.z += hit.dz;
        const px = cx + hit.dx - hit.nx * R, pz = cz + hit.dz - hit.nz * R;
        const vn = this.contactHit(px, pz, hit.nx, hit.nz, 0.22, 0.4);
        if (vn > this.impact) {
          this.impact = vn;
          this.hitAt.set(px, this.pos.y + 0.55, pz);
        }
        if (vn > 4) this.dent(px, pz, vn * 0.016);
      }
    }
    if (shoved >= 0) Vehicle.unpark!(shoved);
    if (this.impact > 4) this.damage(this.impact ** 1.7 * 0.75);
    if (this.landed > 11) this.damage((this.landed - 11) ** 2 * 3);
    if (this.impact > 6) this.wreckT = 0;
    else this.wreckT += dt;
    this.sync(dt);
  }

  /** where it last hit something */
  readonly hitAt = new THREE.Vector3();

  // ------------------------------------------------------------------- rolling over
  /** tumbling: the whole body as a box in the air and on the ground */
  tumble: Tumble | null = null;
  /** came to rest on its side or roof */
  upset = false;

  /** send it over: velocity (m/s) and spin (rad/s) in the world */
  rollOver(vx: number, vy: number, vz: number, wx: number, wy: number, wz: number) {
    if (this.tumble) {
      this.tumble.v.add(new THREE.Vector3(vx - this.tumble.v.x, Math.max(0, vy), vz - this.tumble.v.z));
      this.tumble.w.add(new THREE.Vector3(wx, wy, wz));
      this.tumble.rest = 0;
      return;
    }
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const com = this.pos.clone();
    com.y += COM;
    this.tumble = { com, v: new THREE.Vector3(vx, vy, vz), w: new THREE.Vector3(wx, wy, wz), q, rest: 0, right: 0 };
    this.airborne = false;
    this.drifting = false;
    this.still = 0;
  }

  private rolling(dt: number, world: CollisionWorld, groundY: (x: number, z: number) => number) {
    const t = this.tumble!;
    this.impact = this.landed = this.slip = 0;
    this.wreckT += dt;
    // pushes from the game since the last step
    t.v.x = this.vel.x;
    t.v.z = this.vel.y;
    if (this.airborne) {
      t.v.y = Math.max(t.v.y, this.vy);
      this.airborne = false;
    }
    const shell = { w: this.halfW * 0.95, l: this.halfL * 0.95, down: COM - 0.08, up: this.meta.H - COM };
    if (t.right > 0) {
      // set back on its wheels (the player's own car)
      t.right -= dt;
      const f = _v1.set(0, 0, 1).applyQuaternion(t.q);
      _q.setFromAxisAngle(_v2.set(0, 1, 0), Math.atan2(f.x, f.z));
      t.q.slerp(_q, Math.min(1, dt * 7));
      const g = Math.max(0, groundY(t.com.x, t.com.z));
      t.com.y += (g + COM + Math.max(0, t.right - 0.15) * 1.2 - t.com.y) * Math.min(1, dt * 9);
      if (t.right <= 0) this.onWheels();
      else this.poseTumble();
      return;
    }
    const N = Math.max(1, Math.ceil(dt * 180));
    for (let k = 0; k < N; k++)
      tumbleStep(t, shell, dt / N, groundY, (x, y, z, speed, roof) => {
        this.impact = Math.max(this.impact, speed);
        this.hitAt.set(x, y + 0.1, z);
        this.dent(x, z, speed * 0.012, roof ? 1.3 : 0.5);
      });
    const wet = t.com.y < -0.6 && groundY(t.com.x, t.com.z) < -2;
    const hit = world.pushCircle(t.com.x, t.com.z, this.halfW * 1.25, Math.max(0, t.com.y - 0.6), (b) => b.kind === 'soft' || b.kind === 'breakable' || b.kind === 'car');
    if (hit) {
      t.com.x += hit.dx;
      t.com.z += hit.dz;
      const vn = t.v.x * hit.nx + t.v.z * hit.nz;
      if (vn < 0) {
        t.v.x -= 1.35 * vn * hit.nx;
        t.v.z -= 1.35 * vn * hit.nz;
        this.impact = Math.max(this.impact, -vn);
        t.w.y += (Math.random() - 0.5) * -vn * 0.2;
      }
    }
    if (this.impact > 4) this.damage(this.impact ** 1.7 * 0.6);
    this.vel.set(t.v.x, t.v.z);
    this.yawRate = t.w.y;
    if (wet) {
      this.onWheels();
      this.pos.y = -0.6;
      this.sinking = 0.01;
      return;
    }
    const up = _v1.set(0, 1, 0).applyQuaternion(t.q).y;
    if (up > 0.8 && t.rest > 0.1) {
      this.onWheels();
      return;
    }
    if (t.rest > (this.driver === 'player' ? 0.9 : 0.5)) {
      if (this.driver === 'player' && this.health > 0) t.right = 0.9;
      else if (!this.upset) {
        this.upset = true;
        this.siren = false;
      }
    }
    this.poseTumble();
  }

  private onWheels() {
    const t = this.tumble!;
    const f = _v1.set(0, 0, 1).applyQuaternion(t.q);
    this.yaw = Math.atan2(f.x, f.z);
    this.pos.set(t.com.x, t.com.y - COM, t.com.z);
    this.vel.set(t.v.x, t.v.z).multiplyScalar(0.5);
    this.yawRate = 0;
    this.vy = 0;
    this.heave = 0.1;
    this.tumble = null;
    this.upset = false;
    this.group.rotation.set(0, this.yaw, 0);
    this.contact.visible = true;
  }

  private poseTumble() {
    const t = this.tumble!;
    this.group.quaternion.copy(t.q);
    this.group.position.copy(t.com).add(_v1.set(0, -COM, 0).applyQuaternion(t.q));
    this.pos.set(t.com.x, Math.max(0, t.com.y - COM), t.com.z);
    const f = _v1.set(0, 0, 1).applyQuaternion(t.q);
    this.yaw = Math.atan2(f.x, f.z);
    this.contact.visible = false;
    this.body.position.y = this.ride;
    this.body.rotation.set(0, 0, 0);
    for (let i = 0; i < 4; i++) this.wheels[i].position.y = this.meta.wr - 0.06;
    this.lampsAndPaint(0);
  }

  // ------------------------------------------------------------------- dents
  private dents = 0;
  /** crumple the bodywork round a world point (the shader pushes the skin in and scuffs the paint) */
  dent(px: number, pz: number, depth: number, y = 0.5 + Math.random() * 0.25) {
    const u = this.mat.userData.kit as { uDent: { value: THREE.Vector4[] }; uDentN: { value: THREE.Vector3[] } };
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const ox = px - this.pos.x, oz = pz - this.pos.z;
    const lx = THREE.MathUtils.clamp(ox * fz - oz * fx, -this.halfW, this.halfW), lz = THREE.MathUtils.clamp(ox * fx + oz * fz, -this.halfL, this.halfL);
    // the nearest old dent deepens; else a new one takes the next slot
    let k = -1;
    for (let i = 0; i < Math.min(this.dents, DENTS); i++) if (Math.hypot(u.uDent.value[i].x - lx, u.uDent.value[i].z - lz) < 0.55) k = i;
    if (k < 0) k = this.dents++ % DENTS;
    const d = u.uDent.value[k];
    d.set(lx, y, lz, Math.min(0.3, (d.w && Math.hypot(d.x - lx, d.z - lz) < 0.6 ? d.w : 0) + depth));
    const ax = Math.abs(lx) / this.halfW, az = Math.abs(lz) / this.halfL;
    if (az > ax) u.uDentN.value[k].set(lx * -0.15, 0.1, -Math.sign(lz)).normalize();
    else u.uDentN.value[k].set(-Math.sign(lx), 0.08, 0).normalize();
  }
  /** good as new */
  repair() {
    const u = this.mat.userData.kit as { uDent: { value: THREE.Vector4[] } };
    for (const d of u.uDent.value) d.set(0, 0, 0, 0);
    this.dents = 0;
    this.health = 1000;
    if (this.destroyed) {
      this.destroyed = false;
      (this.mat.userData.kit.uPaint.value as THREE.Color).copy(this.paint);
      this.mat.userData.kit.uFinish.value.setX(this.mods?.finish ?? 0).setY(this.mods?.livery ?? 0);
    }
  }

  damage(amount: number) {
    if (this.health <= 0) return;
    this.health -= amount * this.hitK;
    if (this.health <= 0) this.health = 0;
  }

  /** visual: the body on its springs, wheels, lights */
  sync(dt: number) {
    if (this.tumble) return;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    const vf = this.vf;
    if (this.one && this.far && this.driver === 'ai' && !this.airborne && this.sinking === 0) {
      // in one piece on a flat lane: nothing on it moves
      this.lastVf = vf;
      this.body.position.y = this.ride;
      this.body.rotation.set(0, 0, 0);
      this.lampsAndPaint(dt);
      return;
    }
    const acc = dt > 0 ? THREE.MathUtils.clamp((vf - this.lastVf) / dt, -18, 18) : 0;
    this.lastVf = vf;
    const latAcc = THREE.MathUtils.clamp(vf * this.yawRate, -16, 16);
    // each wheel stands on what is under it
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const h = this.wheelH;
    const onGround = !this.airborne && this.sinking === 0;
    // (traffic keeps to its lane, which is flat)
    const lane = this.driver === 'ai' && (this.ai as { loose?: number } | null)?.loose === 0;
    const surf = onGround && Vehicle.surface && !this.far && !lane ? Vehicle.surface : null;
    let avg = 0;
    for (let i = 0; i < 4; i++) {
      const [wx, wy] = this.meta.wheels[i];
      let to = onGround ? 0 : -0.09; // (hanging in the air)
      if (surf) to = Math.max(-0.2, Math.min(0.4, surf(this.pos.x + fz * wx - fx * wy, this.pos.z - fx * wx - fz * wy) - this.pos.y));
      h[i] += (to - h[i]) * Math.min(1, dt * 24);
      avg += h[i] / 4;
    }
    const sp = Math.abs(vf);
    if (dt > 0) {
      // the plane through the wheels, the weight moving about on it, and a road that isn't a table
      const T = this.meta.wheels;
      let front = 0, left = 0, nF = 0, nL = 0;
      for (let i = 0; i < 4; i++) {
        if (T[i][1] < 0) (front += h[i]), nF++;
        if (T[i][0] > 0) (left += h[i]), nL++;
      }
      const slopeP = nF ? Math.atan2((front / nF - (avg * 4 - front) / (4 - nF)), this.meta.wb) : 0;
      const slopeR = nL ? Math.atan2((left / nL - (avg * 4 - left) / (4 - nL)), this.meta.W * 0.85) : 0;
      const rough = onGround ? Math.min(1, sp / 25) * 0.007 : 0;
      const wob = Math.sin(this.pos.x * 0.9 + this.pos.z * 1.1) + Math.sin(this.pos.x * 2.3 - this.pos.z * 1.9) * 0.6;
      const tp = -slopeP + THREE.MathUtils.clamp(-acc * 0.0052, -0.06, 0.075) - (this.drifting ? this.throttle * 0.015 : 0);
      const tr = slopeR + THREE.MathUtils.clamp(latAcc * 0.0062, -0.085, 0.085);
      const th = avg + wob * rough;
      const n = Math.min(8, Math.max(1, Math.ceil(dt * 120))), q = Math.min(dt, 0.07) / n;
      for (let k = 0; k < n; k++) {
        this.heaveV += ((th - this.heave) * 150 - this.heaveV * 11) * q;
        this.heave += this.heaveV * q;
        if (this.heave < avg - 0.1) {
          // on the bump stops
          this.heave = avg - 0.1;
          this.heaveV = Math.abs(this.heaveV) * 0.25;
        }
        this.pitchV += ((tp - this.pitch) * 95 - this.pitchV * 8.5) * q;
        this.pitch += this.pitchV * q;
        this.rollV += ((tr - this.roll) * 85 - this.rollV * 8) * q;
        this.roll += this.rollV * q;
      }
    }
    const lean = this.airborne ? this.airPitch : this.grade;
    this.body.position.y = this.heave + this.ride;
    this.body.rotation.set(this.pitch - lean, 0, this.roll);
    if (this.sinking > 0) this.body.rotation.x = Math.min(0.5, this.sinking * 0.2);
    this.contact.visible = this.sinking === 0 && !this.airborne;
    this.contact.position.y = 0.03 + Math.max(0, avg);
    this.contact.rotation.x = -lean;
    // the rear wheels lock on the handbrake and spin up under too much power
    this.wheelSpin += (vf * dt) / this.meta.wr;
    this.rearSpin += this.handbrake && sp > 1 ? 0 : ((vf + this.drive.spin * 16) * dt) / this.meta.wr;
    const steer = this.driver === 'ai' ? this.steer * 0.5 : this.drive.delta;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      const front = i < 2;
      w.position.y = this.meta.wr + h[i] + (lean ? Math.sin(lean) * -this.meta.wheels[i][1] : 0);
      w.rotation.y = front ? steer : 0;
      (w.children[0] as THREE.Object3D).rotation.x = front ? this.wheelSpin : this.rearSpin;
    }
    this.lampsAndPaint(dt);
  }
  private rearSpin = 0;

  private lampsAndPaint(dt: number) {
    const u = this.mat.userData.kit;
    if (dt > 0) for (const f of this.moving) f(dt);
    const braking = this.brake > 0.1 && this.vf > 0.5 && this.driver !== null;
    const blink = Math.sin(performance.now() / 160) > 0 ? 1 : 0;
    u.uLights.value.set(this.lights ? 1 : 0, braking ? 1 : 0, this.indicate < 0 || this.hazards ? blink : 0, this.indicate > 0 || this.hazards ? blink : 0);
    if (this.siren) this.sirenPhase += dt * 1.6;
    u.uSiren.value = this.siren ? this.sirenPhase : -1;
    // a wrecked car: blackened and smoking
    if (this.health <= 0 && !this.destroyed) {
      this.destroyed = true;
      (u.uPaint.value as THREE.Color).setRGB(0.04, 0.035, 0.03);
      u.uFinish.value.setX(1).setY(0);
    }
  }
  /** both indicators (a car knocked off the road) */
  hazards = false;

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

const COM = 0.55;
export const DENTS = 6;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion();

/** the soft dark patch under a car (shared by every car, and by the parked ones' instances) */
let _cGeo: THREE.BufferGeometry | null = null, _cMat: THREE.MeshBasicMaterial | null = null;
export function contactGeo() {
  return (_cGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
}
export function contactMat() {
  if (_cMat) return _cMat;
  const W = 64, H = 128, d = new Uint8Array(W * H * 4);
  const s = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = Math.abs((x + 0.5) / W - 0.5) * 2, v = Math.abs((y + 0.5) / H - 0.5) * 2;
      d[(y * W + x) * 4 + 3] = 255 * 0.82 * (1 - s(0.58, 1, u)) * (1 - s(0.74, 1, v));
    }
  const t = new THREE.DataTexture(d, W, H);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  _cMat = new THREE.MeshBasicMaterial({ map: t, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return _cMat;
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
  // (a physical material's copy() resets its defines: without KIT_CAR the paint was multiplied by the model's own
  // dark preview colour and no lamp or siren ever lit)
  m.defines = { ...base.defines };
  const mine = share ?? {
    tAlbedo: u.tAlbedo,
    tNormal: u.tNormal,
    uPaint: { value: new THREE.Color(1, 1, 1) },
    uLights: { value: new THREE.Vector4() },
    uSiren: { value: -1 },
    uEmissive: { value: 1 },
    uDent: { value: Array.from({ length: DENTS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uDentN: { value: Array.from({ length: DENTS }, () => new THREE.Vector3(0, 0, 1)) },
    uPaint2: { value: new THREE.Color(1, 1, 1) },
    uFinish: { value: new THREE.Vector4(0, 0, 2.2, 1.4) },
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
