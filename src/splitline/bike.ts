import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Centerline, fbm1 } from './road';
import { bakeGeometry } from './geo';
import { RiderBody } from './riderBody';
import { buildCockpit, repaint, type Cockpit, canvasTex } from './cockpit';
import { buildSuperbike, restyle, settle, STYLES, type Superbike } from './superbike';

/**
 * The bike and the rider's head. Physics in road coordinates (s along, d across, psi = heading off the
 * road's): an engine with a torque curve and six gears, aero drag and rolling resistance, traction and
 * wheelie limits, lean-to-turn steering (yaw rate = g tan(lean) / v) with a roll rate that slows with
 * speed, braking traded off against lean. The cockpit is the Kiln model (kiln/splitline/cockpit.kiln.js).
 */

export interface BikeSpec {
  id: string; name: string; blurb: string; color: string;
  hp: number; peakRpm: number; redline: number; idle: number;
  gears: number[]; final: number; mass: number; cda: number; vmax: number;
}

export const BIKES: BikeSpec[] = [
  { id: 'r6', name: 'Vesta 600 RR', blurb: 'Screams to 16,000. Light and quick to lean.', color: '#a3141c', hp: 118, peakRpm: 14300, redline: 16000, idle: 1300, gears: [2.58, 2.0, 1.67, 1.44, 1.29, 1.18], final: 2.73 * 2.07, mass: 265, cda: 0.3, vmax: 76 },
  { id: 'k1', name: 'Corsa 1000 R', blurb: 'Two hundred horsepower. The all-rounder.', color: '#1f5fa8', hp: 205, peakRpm: 13200, redline: 14200, idle: 1200, gears: [2.6, 2.05, 1.76, 1.52, 1.38, 1.27], final: 2.53 * 1.63, mass: 278, cda: 0.32, vmax: 83 },
  { id: 'h2', name: 'Kraken 1400 S', blurb: 'Supercharged torque from anywhere. Heavy.', color: '#1b1c1e', hp: 228, peakRpm: 11000, redline: 12000, idle: 1100, gears: [2.39, 1.95, 1.68, 1.45, 1.3, 1.17], final: 2.47 * 1.6, mass: 310, cda: 0.34, vmax: 83.4 },
];

const G = 9.81, WHEEL_R = 0.31;
/** chassis: wheelbase, centre of mass height (bike + rider), its distance behind the front / ahead of the rear axle, rake */
const WB = 1.41, H_CG = 0.62, LF = 0.72, LR = WB - LF, RAKE = THREE.MathUtils.degToRad(24);
const RIDER_MASS = 80;

export interface Input { throttle: number; brake: number; steer: number; shiftUp: boolean; shiftDown: boolean }

/** what the physics reports to the game each step */
export type BikeEvent = 'lowside' | 'highside' | 'scrape' | 'land' | 'lock';

/**
 * A motorcycle, not a car. Rolling is an inverted pendulum about the tyres' contact line:
 *   lean'' = (g sin lean − a_lat cos lean) / h
 * and the rider steers the bars to lean the bike where they want it (a roll controller), so a lean to the
 * left starts with a flick of the bars to the right: countersteer falls out of the physics. The bars set
 * the yaw rate (kinematic, through the rake), capped by what the tyres can hold.
 * Grip is a friction circle shared by cornering, drive and braking. Weight moves between the wheels with
 * acceleration: under brakes the front loads up (until the rear lifts: a stoppie), under power the rear
 * loads (until the front lifts: a wheelie, held down by anti-wheelie). Fork and shock are springs and
 * dampers fed by that load and by the road's bumps and joints. ABS, traction control, anti-wheelie;
 * peg scrape past ~48 degrees; lowsides when the tyres let go; a tank-slapper after a crooked landing.
 */
export class BikeSim {
  s = 0; d = 7; psi = 0; v = 0;
  lean = 0; leanRate = 0; leanTarget = 0;
  steer = 0; yawRate = 0;
  gear = 1; rpm = 1200; clutch = 0; shiftT = 0; autoShift = true;
  throttle = 0; brake = 0; latAcc = 0; lonAcc = 0; offroad = 0;
  limiter = 0; backfire = 0; distance = 0; topSpeed = 0;
  /** pitch of the whole bike about a wheel's contact patch (wheelie > 0, stoppie < 0) */
  pitch = 0; pitchRate = 0;
  /** fork and shock compression (m) and their rates */
  fork = 0; forkV = 0; shock = 0; shockV = 0;
  /** loads on the tyres (N) */
  nFront = 0; nRear = 0;
  /** how much of the grip the tyres are using, 0..1+ */
  gripUse = 0; slide = 0; slideT = 0;
  wobble = 0; wobblePhase = 0;
  tuck = 0; scrape = 0; abs = 0; tc = 0;
  wet = 0;
  /** sideways push from a gust, m/s (the bike drifts, the rider leans into it) */
  wind = 0;
  private windV = 0;
  aids = { abs: true, tc: true, antiWheelie: true };
  events: BikeEvent[] = [];
  /** the road's surface under the wheels this step (bumps, m) */
  private bumpF = 0; private bumpR = 0;
  constructor(public spec: BikeSpec, private cl: Centerline) {
    this.rpm = spec.idle;
  }
  get mass() { return this.spec.mass + RIDER_MASS; }
  /** chassis pitch for the camera: wheelie/stoppie + the suspension (fork dive, squat) */
  get chassisPitch() { return this.pitch + Math.atan2(this.fork - this.shock, WB); }
  get heave() { return -(this.fork + this.shock) * 0.5; }
  ratio(g = this.gear) { return this.spec.gears[g - 1] * this.spec.final; }
  /** engine torque (Nm) at rpm, full throttle: a sport-bike curve shaped to the spec's peak power */
  torque(rpm: number) {
    const sp = this.spec;
    const x = rpm / sp.peakRpm;
    const peakT = (sp.hp * 745.7) / ((sp.peakRpm * 2 * Math.PI) / 60) * 1.06;
    const shape = sp.id === 'h2' ? 0.82 + 0.25 * x - 0.12 * x * x : 0.55 + 0.75 * x - 0.36 * x * x;
    const fall = rpm > sp.peakRpm ? 1 - (rpm - sp.peakRpm) / (sp.redline - sp.peakRpm) * 0.35 : 1;
    return Math.max(0, peakT * shape * fall);
  }
  /** tyre-road friction here */
  mu() {
    const base = 1.18 - this.wet * 0.38;
    return base * (1 - this.offroad * 0.45);
  }
  /** road surface height variation (m) at s: fine texture, swells, and a joint every 15 m */
  roadBump(s: number) {
    const j = s % 15;
    const joint = j < 0.12 ? -0.006 * Math.sin((j / 0.12) * Math.PI) : 0;
    return fbm1(s / 1.7, 41, 3) * 0.0035 + fbm1(s / 23, 43, 2) * 0.012 + joint;
  }
  step(dt: number, inp: Input) {
    const sp = this.spec, m = this.mass;
    this.events.length = 0;
    this.throttle += (inp.throttle - this.throttle) * Math.min(1, dt * 12);
    this.brake += (inp.brake - this.brake) * Math.min(1, dt * 14);
    // ---- gearbox (quickshifter up, auto-blip down)
    if (this.shiftT > 0) this.shiftT -= dt;
    const wheelRpm = (this.v / WHEEL_R) * 60 / (2 * Math.PI);
    if (this.autoShift) {
      if (this.rpm > sp.redline * 0.965 && this.gear < 6 && this.shiftT <= 0 && this.throttle > 0.3) this.shift(1);
      else if (this.gear > 1 && wheelRpm * this.ratio(this.gear - 1) < sp.redline * (this.brake > 0.2 ? 0.72 : 0.58) && this.shiftT <= 0) this.shift(-1);
    } else {
      if (inp.shiftUp) this.shift(1);
      if (inp.shiftDown) this.shift(-1);
    }
    const target = Math.max(sp.idle, wheelRpm * this.ratio());
    this.clutch = Math.min(1, this.v / 7);
    const freeRev = sp.idle + this.throttle * (sp.redline * 0.6 - sp.idle);
    let rpm = target * this.clutch + Math.max(target, freeRev) * (1 - this.clutch);
    this.limiter = 0;
    if (rpm >= sp.redline) { rpm = sp.redline - Math.random() * 300; this.limiter = 1; }
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * (this.shiftT > 0 ? 25 : 18));

    // ---- loads on the tyres from last step's acceleration (+ the aero lifting the front a little)
    const mu = this.mu();
    const a0 = this.lonAcc;
    const lift = 0.5 * 1.2 * 0.04 * this.v * this.v;
    const wheelie = this.pitch > 0.002, stoppie = this.pitch < -0.002;
    this.nFront = wheelie ? 0 : Math.max(0, (m * G * LR) / WB - (m * a0 * H_CG) / WB - lift);
    this.nRear = stoppie ? 0 : Math.max(0, m * G * Math.cos(Math.atan(this.cl.slopeAt(this.s))) - this.nFront);
    if (stoppie) this.nFront = m * G;
    if (wheelie) this.nRear = m * G;
    // cornering uses part of each tyre's grip
    const aLatReq = Math.abs(this.v * this.yawRate);
    const latUse = Math.min(0.999, aLatReq / (mu * G));
    const longLeft = Math.sqrt(1 - latUse * latUse);

    // ---- drive (rear) and brakes (front 75 %, rear 25 %)
    const shiftCut = this.shiftT > 0.06 ? 0.15 : 1;
    let drive = this.limiter ? 0 : (this.torque(this.rpm) * this.throttle * this.ratio() * 0.9 * shiftCut) / WHEEL_R;
    if (this.v > sp.vmax) drive = Math.min(drive, 0);
    const engineBrake = (1 - this.throttle) * (this.rpm / sp.redline) * this.ratio() * 10 * (this.clutch > 0.5 ? 1 : 0);
    const rearCap = mu * this.nRear * longLeft;
    this.tc = 0;
    if (drive > rearCap) {
      if (this.aids.tc) { drive = rearCap * 0.97; this.tc = 1; }
      else { this.slide += (drive - rearCap) / (m * G) * dt * 4; drive = rearCap * 0.85; }
    }
    // anti-wheelie trims the torque as the front comes up
    if (this.aids.antiWheelie && this.pitch > 0.05) drive *= THREE.MathUtils.clamp(1 - (this.pitch - 0.05) * 12, 0.25, 1);
    const want = this.brake * 1.3 * m * G;
    let bF = want * 0.75, bR = want * 0.25 + engineBrake;
    const fCap = mu * this.nFront * longLeft, rCap = mu * this.nRear * longLeft;
    this.abs = 0;
    if (bF > fCap) {
      if (this.aids.abs) { bF = fCap * (0.9 + 0.08 * Math.random()); this.abs = 1; }
      else { bF = fCap * 0.75; if (Math.abs(this.lean) > 0.12 && this.v > 8) this.events.push('lowside'); else this.events.push('lock'); }
    }
    if (bR > rCap) { bR = rCap * (this.aids.abs ? 0.92 : 0.7); this.abs = this.aids.abs ? 1 : this.abs; }
    // the stoppie limit: past ~1.1 g the rear comes up; ABS rear-lift mitigation holds it near there
    const aero = 0.5 * 1.2 * sp.cda * (1 - this.tuck * 0.18) * (1 + (1 - this.throttle) * 0.2) * this.v * this.v;
    const rolling = m * G * 0.015 + 3.5 * this.v;
    let F = drive - aero - rolling - (bF + bR) * Math.sign(this.v);
    if (this.offroad > 0) F -= this.offroad * m * G * 0.3 * Math.sign(this.v);
    F -= m * G * this.cl.slopeAt(this.s);
    this.lonAcc = F / m;
    this.v = Math.max(0, this.v + this.lonAcc * dt);
    if (this.v < 0.3 && inp.throttle < 0.05) this.v = Math.max(0, this.v - 2 * dt);
    this.backfire = this.throttle < 0.1 && this.rpm > sp.redline * 0.55 ? 1 : 0;

    // ---- pitch: wheelies and stoppies about the wheel that stays down
    const I = H_CG * H_CG + LR * LR;
    if (this.pitch > 0 || (this.nFront <= 0 && this.lonAcc > 0)) {
      const tq = this.lonAcc * H_CG * Math.cos(this.pitch) - G * (LR * Math.cos(this.pitch) - H_CG * Math.sin(this.pitch));
      this.pitchRate += (tq / I) * dt;
    } else if (this.pitch < 0 || (this.nRear <= 0 && this.lonAcc < 0)) {
      const tq = this.lonAcc * H_CG * Math.cos(this.pitch) + G * (LF * Math.cos(this.pitch) + H_CG * Math.sin(this.pitch));
      this.pitchRate += (tq / (H_CG * H_CG + LF * LF)) * dt;
      if (this.aids.abs && this.pitch < -0.03) this.brake *= 0.8;
    }
    this.pitchRate *= Math.exp(-dt * 0.8);
    const before = this.pitch;
    this.pitch += this.pitchRate * dt;
    if ((before > 0 && this.pitch <= 0) || (before < 0 && this.pitch >= 0)) {
      // a wheel comes back down: the fork (or shock) takes the hit
      const hit = Math.abs(this.pitchRate) * WB;
      if (before > 0) { this.forkV += hit * 1.2; if (hit > 0.5 && this.v > 15 && Math.abs(this.leanRate) + Math.abs(this.yawRate) > 0.15) this.wobble = Math.min(1, this.wobble + hit * 0.5); }
      else this.shockV += hit;
      if (hit > 0.3) this.events.push('land');
      this.pitch = 0; this.pitchRate = 0;
    }
    if (this.pitch > 1.25) { this.events.push('highside'); this.pitch = 1.25; } // looped it
    if (this.pitch < -0.5) { this.events.push('highside'); this.pitch = -0.5; }

    // ---- suspension: springs and dampers between the load and the road
    const bf = this.roadBump(this.s + LF), br = this.roadBump(this.s - LR);
    const dbf = (bf - this.bumpF) / dt, dbr = (br - this.bumpR) / dt;
    this.bumpF = bf; this.bumpR = br;
    const kF = 70, cF = 2 * 0.55 * Math.sqrt(kF), kR = 85, cR = 2 * 0.6 * Math.sqrt(kR);
    const staticF = (m * G * LR) / WB, staticR = m * G - staticF;
    const fLoad = this.pitch > 0 ? -staticF : this.nFront - staticF; // fork tops out in a wheelie
    const rLoad = this.pitch < 0 ? -staticR : this.nRear - staticR;
    this.forkV += (fLoad / m * 2.2 - kF * this.fork - cF * this.forkV + (this.pitch > 0 ? 0 : dbf * 9)) * dt;
    this.shockV += (rLoad / m * 2.2 - kR * this.shock - cR * this.shockV + (this.pitch < 0 ? 0 : dbr * 9)) * dt;
    this.fork = THREE.MathUtils.clamp(this.fork + this.forkV * dt, -0.04, 0.12);
    this.shock = THREE.MathUtils.clamp(this.shock + this.shockV * dt, -0.03, 0.08);
    if (this.fork >= 0.12 || this.fork <= -0.04) this.forkV *= -0.2;
    if (this.shock >= 0.08 || this.shock <= -0.03) this.shockV *= -0.2;

    // ---- where the rider wants the bike: the bars ask for a lean; released, the rider holds the road's line
    const vk = this.v * 3.6;
    const maxLean = THREE.MathUtils.degToRad(Math.min(50, 8 + vk * 0.42));
    const kRoad = this.cl.curvAt(this.s);
    const holdYaw = this.psi * 1.5 - kRoad * this.v;
    const holdLean = THREE.MathUtils.clamp(Math.atan((holdYaw * Math.max(this.v, 3)) / G), -0.5, 0.5);
    const free = 1 - Math.min(1, Math.abs(inp.steer) * 1.6);
    this.leanTarget = -Math.sign(inp.steer) * Math.pow(Math.abs(inp.steer), 1.5) * maxLean + holdLean * free * (this.v > 4 ? 1 : 0);
    // tuck in behind the screen on a long pull
    const tuckWant = this.v > 36 && this.throttle > 0.6 && Math.abs(inp.steer) < 0.3 ? 1 : 0;
    this.tuck += (tuckWant - this.tuck) * Math.min(1, dt * 2.5);

    // ---- the front end: the rider's roll controller sets the bars, the bars set the yaw rate
    const k = kRoad;
    if (this.v > 3) {
      // the rider can roll a light bike faster than a heavy one, and anything slower at speed (gyroscopes)
      const agility = sp.id === 'r6' ? 1.15 : sp.id === 'h2' ? 0.85 : 1;
      const wn = THREE.MathUtils.lerp(6.5, 3.4, Math.min(1, this.v / 80)) * agility;
      const accDes = THREE.MathUtils.clamp(wn * wn * (this.leanTarget - this.lean) - 2 * 0.95 * wn * this.leanRate, -9, 9);
      // the rider asks only what the tyres can give (90 % of the grip left after drive / braking)
      const aAvail = mu * G * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(this.lonAcc) / (mu * G), 2))) * 0.9;
      const rCmd = THREE.MathUtils.clamp((G * Math.sin(this.lean) - H_CG * accDes) / (this.v * Math.cos(this.lean)), -aAvail / this.v, aAvail / this.v);
      let steer = Math.atan((rCmd * WB) / this.v) / Math.cos(RAKE);
      // a tank-slapper: the bars shake themselves, the rider fights it
      if (this.wobble > 0.01) {
        this.wobblePhase += dt * 2 * Math.PI * 9;
        steer += Math.sin(this.wobblePhase) * this.wobble * 0.08;
        this.wobble *= Math.exp(-dt * (this.throttle > 0.3 ? 1.6 : 0.8));
      }
      const maxSteer = THREE.MathUtils.lerp(0.5, 0.06, Math.min(1, this.v / 40));
      steer = THREE.MathUtils.clamp(steer, -maxSteer, maxSteer);
      this.steer += THREE.MathUtils.clamp(steer - this.steer, -2.5 * dt, 2.5 * dt);
      let r = (this.v * Math.tan(this.steer * Math.cos(RAKE))) / WB;
      // the tyres hold only so much: past that the bike runs wide and the slide builds
      const aMax = mu * G * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(this.lonAcc) / (mu * G), 2)));
      const aLat = this.v * r;
      this.gripUse = Math.abs(aLat) / aMax;
      if (Math.abs(aLat) > aMax) {
        this.slide += (Math.abs(aLat) - aMax) / G * dt * 3;
        r = (Math.sign(r) * aMax) / this.v;
      } else this.slide = Math.max(0, this.slide - dt * 1.5);
      this.yawRate = r;
      this.latAcc = this.v * r;
      // roll
      const acc = (G * Math.sin(this.lean) - this.latAcc * Math.cos(this.lean)) / H_CG;
      this.leanRate += acc * dt;
      this.leanRate *= Math.exp(-dt * 0.6);
      this.lean += this.leanRate * dt;
    } else {
      // walking pace: plain steering, the bike held upright
      this.steer += (inp.steer * -0.5 - this.steer) * Math.min(1, dt * 6);
      this.yawRate = (this.v * Math.tan(this.steer)) / WB;
      this.lean += (0 - this.lean) * Math.min(1, dt * 4);
      this.leanRate = 0;
      this.latAcc = this.v * this.yawRate;
      this.gripUse = 0;
    }
    // pegs and knees on the tarmac, then the bike goes down
    const al = Math.abs(this.lean);
    this.scrape = al > 0.84 ? Math.min(1, (al - 0.84) / 0.1) : 0;
    if (this.scrape > 0) this.events.push('scrape');
    if (al > 1.0 || this.slide > 0.6) this.events.push('lowside');

    // ---- motion in road coordinates
    const ds = (this.v * Math.cos(this.psi)) / Math.max(0.2, 1 - k * this.d);
    this.psi += (-this.yawRate - k * ds) * dt;
    this.psi = THREE.MathUtils.clamp(this.psi, -1.3, 1.3);
    this.s += ds * dt;
    this.windV += (this.wind * Math.min(1, this.v / 25) - this.windV) * Math.min(1, dt * 1.5);
    this.d += (this.v * Math.sin(this.psi) + this.windV) * dt;
    this.distance += Math.max(0, ds * dt);
    this.topSpeed = Math.max(this.topSpeed, this.v);
  }
  /** a side-swipe or a barrier: pushed sideways, turned, slowed, the bars shaken */
  knock(dd: number, dpsi: number, dvFrac: number, shake: number) {
    this.d += dd;
    this.psi += dpsi;
    this.v *= 1 - dvFrac;
    this.leanRate += dpsi * 3;
    this.wobble = Math.min(1, this.wobble + shake);
  }
  shift(dir: number) {
    const g = this.gear + dir;
    if (g < 1 || g > 6 || this.shiftT > 0) return false;
    if (dir < 0) {
      const wheelRpm = (this.v / WHEEL_R) * 60 / (2 * Math.PI);
      if (wheelRpm * this.ratio(g) > this.spec.redline * 1.02) return false;
    }
    this.gear = g;
    this.shiftT = 0.12;
    return true;
  }
}

// ------------------------------------------------------------------ the cockpit + camera

export class Rider {
  root = new THREE.Group(); // at the contact patch, rolls with the lean
  cockpit = new THREE.Group();
  bars: THREE.Object3D | null = null;
  paint: THREE.MeshStandardMaterial | null = null;
  camera: THREE.PerspectiveCamera;
  head = new THREE.Group();
  lcd: { tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; c: HTMLCanvasElement };
  mirrorRT: THREE.WebGLRenderTarget | null = null;
  mirrorCam = new THREE.PerspectiveCamera(26, 3.2, 0.5, 900);
  private mirrorFaces: THREE.Mesh[] = [];
  private mirrorTick = 0;
  headlight: THREE.SpotLight;
  private lastDash = 0;
  units: 'mph' | 'kmh' = 'mph';
  body = new RiderBody();
  private built: Cockpit | null = null;
  private gripMarks: THREE.Object3D[] = [];
  bike: Superbike | null = null;
  dashGlow: THREE.PointLight | null = null;
  helmet: THREE.Object3D | null = null;
  /** first person, a chase camera, or the showroom orbit on the menu */
  view: 'pov' | 'chase' | 'orbit' = 'pov';
  shadow: THREE.Mesh;
  groundP = new THREE.Vector3();
  groundN = new THREE.Vector3(0, 1, 0);
  lights = 1;
  chaseYaw = 0;
  chasePos = new THREE.Vector3();
  chaseInit = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.05, 6000);
    this.root.add(this.cockpit, this.head);
    this.cockpit.rotation.y = Math.PI; // Kiln faces +z; the bike drives toward local -z
    this.head.position.set(0, 1.265, 0.56);
    this.head.add(this.camera);
    this.camera.rotation.x = -0.2;
    const mk = (w: number, h: number) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return { c, g: c.getContext('2d')!, tex: t };
    };
    this.lcd = mk(640, 384);
    this.headlight = new THREE.SpotLight(0xfff2de, 0, 180, 0.42, 0.55, 1.4);
    this.headlight.position.set(0, 0.85, -0.75);
    this.headlight.target.position.set(0, 0, -45);
    this.root.add(this.headlight, this.headlight.target);
    // a soft contact shadow under the bike (seen from the chase camera)
    const sh = canvasTex(128, 256, (g) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256);
      const grd = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      grd.addColorStop(0, '#fff'); grd.addColorStop(0.55, '#888'); grd.addColorStop(1, '#000');
      g.save(); g.scale(1, 2); g.fillStyle = grd; g.fillRect(0, 0, 128, 128); g.restore();
    }, false);
    sh.wrapS = sh.wrapT = THREE.ClampToEdgeWrapping;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.5), new THREE.MeshBasicMaterial({ alphaMap: sh, transparent: true, depthWrite: false, color: 0x000000, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.shadow.renderOrder = 1;
  }

  async load() {
    await this.body.load();
    this.cockpit.add(this.body.group);
    const ck = buildCockpit('#1f5fa8');
    this.built = ck;
    this.cockpit.add(ck.group);
    // steer about the steering head (y 0.86, the axis raked back 24 degrees)
    const outer = new THREE.Group();
    outer.position.set(0, 0.86, 0);
    outer.rotation.x = THREE.MathUtils.degToRad(24);
    const pivot = new THREE.Group();
    const inner = new THREE.Group();
    inner.rotation.x = THREE.MathUtils.degToRad(-24);
    ck.bars.position.set(0, -0.86, 0);
    inner.add(ck.bars);
    pivot.add(inner);
    outer.add(pivot);
    this.bars = pivot;
    this.cockpit.add(outer);
    // the rest of the bike: frame, engine, wheels, bodywork; its front end steers with the bars
    const sb = buildSuperbike(STYLES.k1);
    this.bike = sb;
    this.cockpit.add(sb.group);
    ck.bars.add(sb.steer);
    this.helmet = this.body.helmet;
    // everything solid on the bike and the rider casts and takes the sun's shadow
    this.cockpit.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const mat = m.material as THREE.Material; if (mat.transparent || (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) return; m.castShadow = true; m.receiveShadow = true; });
    if (this.helmet) this.helmet.visible = false;
    for (const sx of [-1, 1]) {
      const mk = new THREE.Object3D();
      mk.position.set(sx * 0.37, 0.817, -0.095);
      ck.bars.add(mk);
      this.gripMarks.push(mk);
    }
    // the dash faces: canvases in place of the Kiln parts
    const face = (geo: THREE.BufferGeometry, tex: THREE.Texture, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: true, color: new THREE.Color(1.7, 1.7, 1.7) }));
      m.rotation.set(THREE.MathUtils.degToRad(22), Math.PI, 0, 'XYZ');
      const n = new THREE.Vector3(0, Math.sin(THREE.MathUtils.degToRad(22)), -Math.cos(THREE.MathUtils.degToRad(22)));
      m.position.set(x, y, z).addScaledVector(n, 0.004);
      this.cockpit.add(m);
    };
    face(new THREE.PlaneGeometry(0.15, 0.09), this.lcd.tex, 0, 0.958 + 0.0088, 0.208 - 0.0218);
    // the dash lights the cockpit: a cool glow on the clamp, the tank and the gloves after dark
    this.dashGlow = new THREE.PointLight(0xbfd8ff, 0, 1.1, 1.6);
    // (low and forward, under the screen's face: higher up it sits at the mirror angle off the stem nut and glares)
    this.dashGlow.position.set(0, 0.925, 0.185);
    this.cockpit.add(this.dashGlow);
    // the mirrors: one rear camera, its two halves on the two glasses (flipped, as a mirror is)
    this.head.parent!.add(this.mirrorCam);
    // behind the rider's back at shoulder height, looking back down the road (the root's +z)
    this.mirrorCam.position.set(0, 1.1, 1.25);
    this.mirrorCam.rotation.set(0, Math.PI, 0);
    this.mirrorCam.rotateX(-0.03);
    for (const sx of [-1, 1]) {
      // rounded glass, set a little inside the pod so its painted rim shows round it
      const W2 = 0.062, H2 = 0.021, rr = 0.017;
      const sh = new THREE.Shape();
      sh.moveTo(-W2 + rr, -H2); sh.lineTo(W2 - rr, -H2); sh.quadraticCurveTo(W2, -H2, W2, -H2 + rr); sh.lineTo(W2, H2 - rr); sh.quadraticCurveTo(W2, H2, W2 - rr, H2);
      sh.lineTo(-W2 + rr, H2); sh.quadraticCurveTo(-W2, H2, -W2, H2 - rr); sh.lineTo(-W2, -H2 + rr); sh.quadraticCurveTo(-W2, -H2, -W2 + rr, -H2);
      const g = new THREE.ShapeGeometry(sh, 8);
      const gp = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) { const u = (gp.getX(i) + W2) / (2 * W2), v = (gp.getY(i) + H2) / (2 * H2); uv.setXY(i, sx > 0 ? 1 - 0.5 * u : 0.5 - 0.5 * u, v); }
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xc8ced3 }));
      m.rotation.set(0, Math.PI, 0);
      m.position.set(sx * 0.4, 0.995, 0.2635);
      this.cockpit.add(m);
      this.mirrorFaces.push(m);
    }
  }

  setPaint(hex: string, id?: string) {
    if (this.built) repaint(this.built, hex);
    if (this.bike && id && STYLES[id]) restyle(this.bike, STYLES[id]);
    this.body.setColor(id === 'h2' ? '#6d7479' : hex);
  }

  /** the TFT: a rev arc across the top, speed, gear, live lean angle, riding aids, fuel, temperature */
  drawDash(sim: BikeSim, t: number, lights: number) {
    this.lights = lights;
    if (this.dashGlow) this.dashGlow.intensity = this.view === 'pov' ? 0.02 + lights * lights * 0.11 : 0;
    if (t - this.lastDash < 1 / 20) return;
    this.lastDash = t;
    const sp = sim.spec;
    const { g, c } = this.lcd;
    const W = c.width, H = c.height;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#05070b'); bg.addColorStop(1, '#0b1018');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // rev arc: segments along a shallow curve, white, then amber, then red past the shift point
    const frac = Math.min(1, sim.rpm / sp.redline);
    const n = 48;
    for (let i = 0; i < n; i++) {
      const u = i / n, x = 30 + u * (W - 60), y = 70 - Math.sin(u * Math.PI * 0.9) * 34 - u * 10;
      const on = u < frac;
      const col = u > 0.9 ? '#ff2a2a' : u > 0.75 ? '#ffb02e' : '#e9f3f7';
      g.fillStyle = on ? (sim.limiter && t % 0.12 < 0.06 ? '#ffffff' : col) : 'rgba(255,255,255,0.08)';
      g.fillRect(x, y, (W - 60) / n - 3, 16 + u * 10);
    }
    g.fillStyle = '#7f8d96'; g.font = '600 15px "Barlow", sans-serif'; g.textAlign = 'center';
    const maxK = Math.ceil(sp.redline / 1000);
    for (let k = 0; k <= maxK; k += 2) { const u = (k * 1000) / sp.redline; if (u > 1) break; g.fillText(String(k), 30 + u * (W - 60), 108 - Math.sin(u * Math.PI * 0.9) * 34 - u * 10 + 14); }
    // speed
    const spd = this.units === 'mph' ? sim.v * 2.23694 : sim.v * 3.6;
    g.fillStyle = '#f4fbff'; g.font = '700 150px "Barlow Condensed", "Barlow", sans-serif'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillText(String(Math.round(spd)), 430, 300);
    g.fillStyle = '#7f8d96'; g.font = '600 22px "Barlow", sans-serif'; g.fillText(this.units === 'mph' ? 'mph' : 'km/h', 430, 332);
    // gear
    g.strokeStyle = sim.shiftT > 0 ? '#ffb02e' : '#e9f3f7'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(470, 150, 130, 160, 14); g.stroke();
    g.fillStyle = sim.shiftT > 0 ? '#ffb02e' : '#ffffff'; g.font = '700 140px "Barlow Condensed", sans-serif'; g.textAlign = 'center';
    g.fillText(sim.v < 0.5 && sim.gear === 1 ? 'N' : String(sim.gear), 535, 290);
    // left column: lean angle, mode, aids
    g.textAlign = 'left'; g.font = '600 18px "Barlow", sans-serif'; g.fillStyle = '#7f8d96';
    g.fillText('LEAN', 30, 160);
    g.fillStyle = '#e9f3f7'; g.font = '700 44px "Barlow Condensed", sans-serif';
    g.fillText(`${sim.lean > 0.02 ? 'L' : sim.lean < -0.02 ? 'R' : ''}${Math.round(Math.abs(sim.lean) * 57.3)}°`, 30, 204);
    g.font = '600 18px "Barlow", sans-serif'; g.fillStyle = '#7f8d96'; g.fillText('MODE', 30, 244);
    g.fillStyle = '#36c2ff'; g.font = '700 30px "Barlow Condensed", sans-serif'; g.fillText(sim.wet > 0.3 ? 'RAIN' : 'SPORT', 30, 274);
    g.font = '700 20px "Barlow", sans-serif';
    g.fillStyle = sim.tc ? (t % 0.2 < 0.12 ? '#ffb02e' : '#3a2a10') : '#2c3a44'; g.fillText('TC', 30, 312);
    g.fillStyle = sim.abs ? (t % 0.2 < 0.12 ? '#ffb02e' : '#3a2a10') : '#2c3a44'; g.fillText('ABS', 72, 312);
    g.fillStyle = sim.aids.antiWheelie && sim.pitch > 0.04 ? '#ffb02e' : '#2c3a44'; g.fillText('AW', 126, 312);
    // bottom strip: fuel, temperature, trip, lights
    g.fillStyle = '#16202a'; g.fillRect(0, H - 34, W, 34);
    g.fillStyle = '#7f8d96'; g.font = '600 17px "Barlow", sans-serif';
    g.fillText(`FUEL`, 20, H - 11);
    for (let i = 0; i < 8; i++) { g.fillStyle = i < 6 ? '#e9f3f7' : '#2c3a44'; g.fillRect(70 + i * 13, H - 25, 9, 14); }
    g.fillStyle = '#7f8d96'; g.fillText(`${Math.round(82 + sim.rpm / sp.redline * 14)}°C`, 200, H - 11);
    g.fillText(`TRIP ${(sim.distance / (this.units === 'mph' ? 1609.34 : 1000)).toFixed(1)}`, 290, H - 11);
    g.fillStyle = lights > 0.5 ? '#36c2ff' : '#2c3a44'; g.fillText('◖HI', W - 70, H - 11);
    this.lcd.tex.needsUpdate = true;
  }

  /** the mirrors' view: a small render from the rear camera, every other frame */
  renderMirrors(renderer: THREE.WebGLRenderer, scene: THREE.Scene, lite: boolean) {
    if (lite) return;
    if (!this.mirrorRT) {
      this.mirrorRT = new THREE.WebGLRenderTarget(512, 160, { type: THREE.HalfFloatType });
      for (const m of this.mirrorFaces) { const mat = m.material as THREE.MeshBasicMaterial; mat.map = this.mirrorRT.texture; mat.needsUpdate = true; }
    }
    if (this.mirrorTick++ % 3 !== 0) return;
    for (const m of this.mirrorFaces) m.visible = false;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.mirrorRT);
    renderer.render(scene, this.mirrorCam);
    renderer.setRenderTarget(prev);
    for (const m of this.mirrorFaces) m.visible = true;
  }

  // ---- placing the rig each frame
  private P = new THREE.Vector3();
  private shake = new THREE.Vector3();
  place(sim: BikeSim, cl: Centerline, t: number, dt: number, steerIn: number, fovK: number) {
    const h = cl.at(sim.s, sim.d, this.P);
    this.root.position.copy(this.P);
    const slope = cl.slopeAt(sim.s);
    this.groundP.copy(this.P);
    this.groundN.set(0, 1, 0).applyEuler(new THREE.Euler(Math.atan(slope), -(h + sim.psi), 0, 'YXZ'));
    this.root.rotation.set(0, 0, 0);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = -(h + sim.psi);
    const pitch = sim.chassisPitch;
    this.root.rotation.x = Math.atan(slope) + pitch;
    // a wheelie pivots on the rear tyre, 1.4 m behind the steering head: lift the front with it
    this.root.position.y += Math.sin(Math.max(0, sim.pitch)) * 1.41 + sim.heave;
    if (this.bars) this.bars.rotation.y = THREE.MathUtils.clamp(sim.steer * (1.4 + 6 / Math.max(4, sim.v)), -0.45, 0.45);
    // the head: counter-leans part of the bike's roll, looks into the turn, buffets in the wind
    const v = sim.v;
    const wind = Math.min(1, Math.max(0, (v - 25) / 60));
    const vib = sim.rpm / sim.spec.redline;
    this.shake.set(
      fbm1(t * 9, 3, 3) * 0.006 * wind + Math.sin(t * sim.rpm / 60 * 2) * 0.0006 * vib,
      fbm1(t * 7.3, 5, 3) * 0.005 * wind + fbm1(sim.s / 3, 9, 2) * 0.004 * Math.min(1, v / 20),
      0,
    );
    this.head.position.set(this.shake.x - sim.lean * 0.06, 1.265 - sim.tuck * 0.085 + this.shake.y - sim.brake * 0.02 + sim.forkV * 0.004, 0.56 - sim.tuck * 0.09 - sim.brake * 0.05);
    this.head.rotation.order = 'YXZ';
    this.head.rotation.z = -sim.lean * 0.42 + fbm1(t * 5.1, 11, 2) * 0.012 * wind;
    this.head.rotation.y = -sim.lean * 0.18 + fbm1(t * 3.7, 13, 2) * 0.008 * wind;
    this.head.rotation.x = -0.06 + sim.tuck * 0.05 - sim.lonAcc * 0.003 - sim.pitch * 0.35 + fbm1(t * 6.2, 17, 2) * 0.006 * wind;
    if (this.view === 'pov') { this.camera.fov = 82 + fovK * 7; this.camera.updateProjectionMatrix(); }
    void dt;
    if (this.gripMarks.length === 2) {
      this.root.updateMatrixWorld(true);
      const g = this.gripMarks.map((m) => this.cockpit.worldToLocal(m.getWorldPosition(new THREE.Vector3()))) as [THREE.Vector3, THREE.Vector3];
      const hp = this.head.position;
      this.body.pose({ grips: g, eye: new THREE.Vector3(-hp.x, hp.y, -hp.z), headRoll: -this.head.rotation.z, tuck: sim.tuck, throttle: sim.throttle, brake: sim.brake, hang: sim.lean * 0.25 });
    }
    if (this.bike && this.bars) settle(this.bike, this.cockpit, this.bars, this.groundP, this.groundN, sim.v, dt, sim.brake, this.lights);
    // the shadow under the bike, pushed toward the low side as it leans
    this.shadow.position.copy(this.groundP).addScaledVector(this.groundN, 0.025);
    this.shadow.rotation.order = 'YXZ'; this.shadow.rotation.set(-Math.PI / 2, this.root.rotation.y, 0);
    const side = new THREE.Vector3(Math.cos(this.root.rotation.y), 0, -Math.sin(this.root.rotation.y));
    this.shadow.position.addScaledVector(side, -Math.sin(sim.lean) * 0.45);
    this.shadow.position.addScaledVector(new THREE.Vector3(-Math.sin(this.root.rotation.y), 0, -Math.cos(this.root.rotation.y)), -0.45);
  }
}

// ------------------------------------------------------------------ the cameras

const _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3(), _c3 = new THREE.Vector3();
/** put the camera for the current view; for chase and orbit the camera lives in the scene */
export function viewCamera(r: Rider, scene: THREE.Scene, sim: BikeSim, t: number, dt: number) {
  const cam = r.camera;
  const pov = r.view === 'pov';
  if (r.helmet) r.helmet.visible = !pov;
  if (pov) {
    if (cam.parent !== r.head) { r.head.add(cam); cam.position.set(0, 0, 0); cam.quaternion.identity(); cam.rotation.x = -0.2; }
    r.chaseInit = false;
    return;
  }
  if (cam.parent !== scene) scene.add(cam);
  const yaw = r.root.rotation.y;
  const base = _c1.copy(r.groundP);
  if (r.view === 'orbit') {
    const a = t * 0.16 + 2.2;
    const rad = 4.3 + Math.sin(t * 0.07) * 0.3;
    cam.position.set(base.x + Math.sin(a + yaw) * rad, base.y + 1.05 + Math.sin(t * 0.11) * 0.15, base.z + Math.cos(a + yaw) * rad);
    cam.up.set(0, 1, 0);
    cam.lookAt(base.x, base.y + 0.62, base.z);
    // the menu covers the left of the screen: frame the bike right of centre
    cam.rotateY(0.4);
    cam.fov = 40; cam.updateProjectionMatrix();
    r.chaseInit = false;
    return;
  }
  // chase: low behind the tail, lagging the bike's heading a little, rolling a little with it
  if (!r.chaseInit) { r.chaseYaw = yaw; r.chaseInit = true; r.chasePos.set(0, 0, 0); }
  let dy = yaw - r.chaseYaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  r.chaseYaw += dy * Math.min(1, dt * 4.5);
  const cy = r.chaseYaw;
  const fwd = _c2.set(-Math.sin(cy), 0, -Math.cos(cy));
  const right = _c3.set(Math.cos(cy), 0, -Math.sin(cy));
  const dist = 2.85 + Math.min(1, sim.v / 80) * 0.55;
  const lag = r.chasePos as THREE.Vector3;
  lag.lerp(new THREE.Vector3(sim.lean * 0.5, 0, 0), Math.min(1, dt * 3));
  cam.position.copy(base).addScaledVector(fwd, -dist).addScaledVector(right, -lag.x);
  cam.position.y += 1.2;
  const look = base.clone().addScaledVector(fwd, 3.2);
  look.y += 0.72;
  cam.up.set(0, 1, 0).applyAxisAngle(fwd, -sim.lean * 0.22);
  cam.lookAt(look);
  cam.fov = 56 + Math.min(1, Math.max(0, (sim.v - 20) / 60)) * 10;
  cam.updateProjectionMatrix();
}

// ------------------------------------------------------------------ crash: the rider's body thrown down the road

export class Tumble {
  p = new THREE.Vector3();
  v = new THREE.Vector3();
  q = new THREE.Quaternion();
  w = new THREE.Vector3();
  t = 0;
  settled = false;
  start(cam: THREE.Camera, vel: THREE.Vector3) {
    cam.updateMatrixWorld(true);
    cam.getWorldPosition(this.p);
    cam.getWorldQuaternion(this.q);
    this.v.copy(vel);
    this.v.y += 3 + Math.random() * 3;
    this.w.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 12);
    this.t = 0;
    this.settled = false;
  }
  step(dt: number, groundY: (x: number, z: number) => number) {
    this.t += dt;
    this.v.y -= 9.81 * dt;
    this.p.addScaledVector(this.v, dt);
    const gy = groundY(this.p.x, this.p.z) + 0.25;
    if (this.p.y < gy) {
      this.p.y = gy;
      if (this.v.y < 0) this.v.y = -this.v.y * 0.3;
      const f = Math.exp(-dt * 2.2);
      this.v.x *= f; this.v.z *= f;
      this.w.multiplyScalar(Math.exp(-dt * 1.6));
    }
    const wl = this.w.length();
    if (wl > 1e-4) {
      const dq = new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * dt);
      this.q.premultiply(dq);
    }
    if (this.v.length() < 0.5 && this.t > 1.5) this.settled = true;
  }
}
