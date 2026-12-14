import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Centerline, fbm1 } from './road';
import { bakeGeometry } from './geo';
import { RiderBody } from './riderBody';
import { buildCockpit, repaint, type Cockpit, canvasTex, detail } from './cockpit';
import { fuse, shadowProxies } from './geo';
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

export interface Input { throttle: number; brake: number; steer: number; shiftUp: boolean; shiftDown: boolean; /** the trick button: with the throttle a wheelie, with the brake a stoppie */ trick?: number }

/** what the physics reports to the game each step */
export type BikeEvent = 'lowside' | 'highside' | 'scrape' | 'land' | 'lock' | 'loop' | 'endo';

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
  /** how deep in a vehicle's slipstream the bike is (0..1): set by the game from the traffic ahead */
  draft = 0;
  lean = 0; leanRate = 0; leanTarget = 0;
  /** lean a knock has put into the bike on top of what its turn needs (dies away) */
  leanKick = 0;
  steer = 0; yawRate = 0;
  gear = 1; rpm = 1200; clutch = 0; shiftT = 0; autoShift = true;
  throttle = 0; brake = 0; latAcc = 0; lonAcc = 0; offroad = 0;
  /** extra gradient under the wheels on top of the road's own (a ramp) */
  grade = 0;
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
  /** tricks: what the rider is holding the bike at ('' when both wheels are down), the angle asked for, and how long */
  trick: '' | 'wheelie' | 'stoppie' = '';
  trickAsk = 0; trickT = 0;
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
    // ---- tricks: the rider's intent. Held with the throttle: sit back, snap it open and carry the front
    // wheel, the angle creeping up the longer it is held (a dab of brake or a breath off the throttle
    // brings it back; past the balance point it goes over backwards). Held with the brake: the rear
    // comes up on the front tyre, deeper the longer it is held, until it tips over the bars.
    const tk = inp.trick ?? 0;
    const wantWheelie = tk > 0.5 && inp.throttle > 0.4 && this.v > 6 && this.v < 78 && this.pitch > -0.01 && Math.abs(this.lean) < 0.35;
    const wantStoppie = tk > 0.5 && inp.brake > 0.4 && inp.throttle < 0.2 && this.v > 9 && this.pitch < 0.01 && Math.abs(this.lean) < 0.25 && this.offroad < 0.2;
    if (wantWheelie) {
      if (this.trick !== 'wheelie') { this.trick = 'wheelie'; this.trickAsk = 0.5; this.trickT = 0; }
      this.trickT += dt;
      this.trickAsk += (inp.brake > 0.3 ? -0.9 : 0.075) * dt;
      this.trickAsk = THREE.MathUtils.clamp(this.trickAsk, 0.3, 1.0);
    } else if (wantStoppie) {
      if (this.trick !== 'stoppie') { this.trick = 'stoppie'; this.trickAsk = -0.2; this.trickT = 0; }
      this.trickT += dt;
      this.trickAsk = Math.max(-0.7, this.trickAsk - 0.11 * dt);
    } else if (this.trick && Math.abs(this.pitch) < 0.01) this.trick = '';
    else if (this.trick === 'wheelie' && !wantWheelie) this.trickAsk = Math.max(0, this.trickAsk - 1.6 * dt);
    else if (this.trick === 'stoppie' && !wantStoppie) this.trickAsk = Math.min(0, this.trickAsk + 1.4 * dt);
    const holding = this.trick !== '' && Math.abs(this.trickAsk) > 0.01;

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
    this.nRear = stoppie ? 0 : Math.max(0, m * G * Math.cos(Math.atan(this.cl.slopeAt(this.s) + this.grade)) - this.nFront);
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
    if (this.aids.antiWheelie && this.trick !== 'wheelie' && this.pitch > 0.05) drive *= THREE.MathUtils.clamp(1 - (this.pitch - 0.05) * 12, 0.25, 1);
    const want = this.brake * 1.3 * m * G;
    let bF = want * 0.75, bR = want * 0.25 + engineBrake;
    if (this.pitch > 0.05) { bF = 0; bR = want * 0.2 + engineBrake; }      // the front is in the air
    if (this.trick === 'stoppie') { bF = want * 0.98; bR = 0; }             // all on the front lever
    const fCap = mu * this.nFront * longLeft, rCap = mu * this.nRear * longLeft;
    this.abs = 0;
    if (bF > fCap) {
      if (this.aids.abs) { bF = fCap * (0.9 + 0.08 * Math.random()); this.abs = 1; }
      else { bF = fCap * 0.75; if (Math.abs(this.lean) > 0.12 && this.v > 8) this.events.push('lowside'); else this.events.push('lock'); }
    }
    if (bR > rCap) { bR = rCap * (this.aids.abs ? 0.92 : 0.7); this.abs = this.aids.abs ? 1 : this.abs; }
    // the stoppie limit: past ~1.1 g the rear comes up; ABS rear-lift mitigation holds it near there
    // (in the hole a vehicle punches in the air the drag falls by up to two fifths: the tow)
    const aero = 0.5 * 1.2 * sp.cda * (1 - this.tuck * 0.18) * (1 + (1 - this.throttle) * 0.2) * (1 - this.draft * 0.42) * this.v * this.v;
    const rolling = m * G * 0.015 + 3.5 * this.v;
    let F = drive - aero - rolling - (bF + bR) * Math.sign(this.v);
    if (this.offroad > 0) F -= this.offroad * m * G * 0.3 * Math.sign(this.v);
    F -= m * G * (this.cl.slopeAt(this.s) + this.grade);
    this.lonAcc = F / m;
    this.v = Math.max(0, this.v + this.lonAcc * dt);
    if (this.v < 0.3 && inp.throttle < 0.05) this.v = Math.max(0, this.v - 2 * dt);
    this.backfire = this.throttle < 0.1 && this.rpm > sp.redline * 0.55 ? 1 : 0;

    // ---- pitch: wheelies and stoppies about the wheel that stays down
    const I = H_CG * H_CG + LR * LR;
    if (this.pitch > 0 || (this.nFront <= 0 && this.lonAcc > 0) || (holding && this.trick === 'wheelie')) {
      const tq = this.lonAcc * H_CG * Math.cos(this.pitch) - G * (LR * Math.cos(this.pitch) - H_CG * Math.sin(this.pitch));
      // (holding a wheelie the rider rolls off as the front comes past the angle they want: the engine alone would loop it in first gear)
      const roll = holding && this.trick === 'wheelie' && tq > 0 ? THREE.MathUtils.clamp(1 - (this.pitch - this.trickAsk) * 6, 0, 1) : 1;
      this.pitchRate += ((tq * roll) / I) * dt;
      // the rider's hold: body, clutch and throttle working the front toward the angle asked for. Past
      // the balance point there is less and less to hold it with
      if (this.trick === 'wheelie') {
        const grip = THREE.MathUtils.clamp(1.35 - this.pitch, 0.15, 1);
        this.pitchRate += (22 * (this.trickAsk - this.pitch) - 6.5 * this.pitchRate) * grip * dt;
      } else if (this.throttle > 0.3 && this.pitchRate < -1.1) this.pitchRate = -1.1; // set it down on the throttle
    } else if (this.pitch < 0 || (this.nRear <= 0 && this.lonAcc < 0) || (holding && this.trick === 'stoppie')) {
      const tq = this.lonAcc * H_CG * Math.cos(this.pitch) + G * (LF * Math.cos(this.pitch) + H_CG * Math.sin(this.pitch));
      this.pitchRate += (tq / (H_CG * H_CG + LF * LF)) * dt;
      if (this.trick === 'stoppie') {
        const grip = THREE.MathUtils.clamp(0.85 + this.pitch, 0.15, 1);
        this.pitchRate += (24 * (this.trickAsk - this.pitch) - 7 * this.pitchRate) * grip * dt;
        if (this.v < 3.5) this.trickAsk = Math.min(0, this.trickAsk + 2.5 * dt); // nearly stopped: it sets itself down
      } else if (this.aids.abs && this.pitch < -0.03) this.brake *= 0.8;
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
    if (this.pitch > 1.2) { this.events.push('loop'); this.pitch = 1.2; }     // over backwards
    if (this.pitch < -0.74) { this.events.push('endo'); this.pitch = -0.74; } // over the bars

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

    // ---- where the rider wants the bike. Left alone, a rider holds the road's line. The bars ask for a
    // drift across it: so many metres a second toward that side (a lane a second, near enough, at any
    // speed), which is a heading a few degrees off the road's. Let go and the bike is brought back to
    // run along the road. So the input says where to go, a tap is a nudge and not a swerve that has to
    // be caught, and a bend in the road is ridden for you unless you choose another line through it.
    const vk = this.v * 3.6;
    const maxLean = THREE.MathUtils.degToRad(Math.min(46, 12 + vk * 0.5));
    const kRoad = this.cl.curvAt(this.s);
    const psiMax = THREE.MathUtils.clamp((2.4 + 0.024 * this.v) / Math.max(this.v, 6), 0.04, 0.42);
    // (and into a cross-wind, most of the way: a steady wind is leaned against, a gust still moves the bike)
    const psiWant = inp.steer * psiMax - (this.windV * 0.7) / Math.max(this.v, 6);
    // tuck in behind the screen on a long pull
    const tuckWant = this.v > 36 && this.throttle > 0.6 && Math.abs(inp.steer) < 0.3 && !this.trick ? 1 : 0;
    this.tuck += (tuckWant - this.tuck) * Math.min(1, dt * 2.5);

    // ---- turning. The yaw rate that closes the heading error (as hard as a lane change is ridden: some
    // 38 degrees of lean, less with a wheel in the air), on top of the yaw rate the road's bend takes,
    // inside what the tyres can give. The bike takes a moment to roll into it: a light bike rolls faster
    // than a heavy one, and anything rolls slower at speed. Its lean is the lean that turn needs, which
    // is what a rider sees and feels; the bars flick the other way while it rolls in (countersteer).
    const k = kRoad;
    if (this.v > 3) {
      const agility = sp.id === 'r6' ? 1.15 : sp.id === 'h2' ? 0.85 : 1;
      // (38 degrees into a lane change; coming back to the road's line the rider is firmer about it)
      const back = Math.abs(psiWant) < Math.abs(this.psi) && this.psi * psiWant >= 0;
      const laneLean = Math.abs(this.pitch) > 0.06 ? 0.13 : Math.min(maxLean, back ? 0.77 : 0.66);
      const laneR = (G * Math.tan(laneLean)) / this.v;
      // the rider asks only what the tyres can give (90 % of the grip left after drive / braking)
      const aMax = mu * G * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(this.lonAcc) / (mu * G), 2)));
      const rCap = Math.min((aMax * 0.9) / this.v, (G * Math.tan(maxLean)) / this.v);
      // (the error a tenth of a second on, at the rate the bike is already turning: it eases off before it arrives)
      const ahead = this.psi - psiWant - (this.yawRate + kRoad * this.v) * 0.1;
      const rWant = THREE.MathUtils.clamp(THREE.MathUtils.clamp(ahead * 4, -laneR, laneR) - kRoad * this.v, -rCap, rCap);
      const lam = THREE.MathUtils.lerp(11, 7.5, Math.min(1, this.v / 80)) * agility;
      let r = this.yawRate + (rWant - this.yawRate) * (1 - Math.exp(-dt * lam));
      // the tyres hold only so much: past that the bike runs wide and the slide builds
      const aLat = this.v * r;
      this.gripUse = Math.abs(aLat) / aMax;
      if (Math.abs(aLat) > aMax) {
        this.slide += (Math.abs(aLat) - aMax) / G * dt * 3;
        r = (Math.sign(r) * aMax) / this.v;
      } else this.slide = Math.max(0, this.slide - dt * 1.5);
      this.yawRate = r;
      this.latAcc = this.v * r;
      // the lean that goes with the turn (plus whatever a knock has put into it, dying away)
      const was = this.lean;
      this.leanKick *= Math.exp(-dt * 3);
      this.lean += (Math.atan(this.latAcc / G) + this.leanKick - this.lean) * (1 - Math.exp(-dt * 16));
      this.leanRate = (this.lean - was) / Math.max(dt, 1e-4);
      this.leanTarget = Math.atan((rWant * this.v) / G);
      // the bars: turned for the corner, and against the roll while the bike is still going over
      let steer = Math.atan((r * WB) / this.v) / Math.cos(RAKE) - this.leanRate * 0.02 * Math.min(1, 12 / this.v);
      // a tank-slapper: the bars shake themselves, the rider fights it
      if (this.wobble > 0.01) {
        this.wobblePhase += dt * 2 * Math.PI * 9;
        steer += Math.sin(this.wobblePhase) * this.wobble * 0.08;
        this.lean += Math.sin(this.wobblePhase) * this.wobble * 0.012;
        this.wobble *= Math.exp(-dt * (this.throttle > 0.3 ? 1.6 : 0.8));
      }
      const maxSteer = THREE.MathUtils.lerp(0.5, 0.06, Math.min(1, this.v / 40));
      this.steer += THREE.MathUtils.clamp(THREE.MathUtils.clamp(steer, -maxSteer, maxSteer) - this.steer, -2.5 * dt, 2.5 * dt);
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
    this.leanKick = THREE.MathUtils.clamp(this.leanKick + dpsi * 0.9, -0.3, 0.3);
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
  /** tyres on a rumble strip, 0..1 */
  rumble = 0;
  private buff = 0; private buffSide = 0; private push = 0; private fovNow = 80;
  /** 0 at town speeds .. 1 flat out: how hard the lens, the wind and the sound are leaning on the rider */
  speedK = 0;
  /** the bow wave of a car passed close: side -1 / +1, strength 0..1 */
  gust(side: number, strength: number) { this.buffSide = side; this.buff = Math.min(1.2, Math.max(this.buff, strength)); }
  /** Chromebook mode: a quarter of the dash's pixels, redrawn half as often */
  lean = false;
  private unseen: THREE.Object3D[] | null = null;
  private unseenOn = false;
  get unseenReady() { return this.unseen !== null; }
  /**
   * Chromebook mode, first person. Most of the bike and the rider is out of the eye's sight (wheels,
   * engine, tail, legs), yet those meshes straddle the view and are drawn every frame. Find the ones the
   * eye can never see, whichever way the bars and the head turn: draw each in a flat colour of its own
   * from the eye, wide, at several rolls, pitches and steering angles, and note which colours ever reach
   * the picture. hideUnseen() then leaves the rest undrawn.
   */
  findUnseen(renderer: THREE.WebGLRenderer) {
    const cam = this.camera;
    const meshes: THREE.Mesh[] = [], glass: THREE.Mesh[] = [];
    this.cockpit.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material) || m.userData.proxy) return;
      for (let p: THREE.Object3D | null = m; p && p !== this.cockpit; p = p.parent) if (!p.visible || p === this.helmet) return;
      if (m.material.transparent || this.mirrorFaces.includes(m)) glass.push(m); else meshes.push(m);
    });
    const real = meshes.map((m) => m.material as THREE.Material);
    meshes.forEach((m, i) => {
      const id = i + 1;
      m.material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((id & 255) / 255, ((id >> 8) & 255) / 255, 0, THREE.LinearSRGBColorSpace), fog: false, toneMapped: false, side: real[i].side });
    });
    for (const g of glass) g.visible = false;
    const W = 640, H = 300;
    const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
    const px = new Uint8Array(W * H * 4);
    const seen = new Set<number>();
    const keep = { fov: cam.fov, aspect: cam.aspect, q: cam.quaternion.clone(), steer: this.bars ? this.bars.rotation.y : 0, target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    cam.fov = 118; cam.aspect = W / H; cam.updateProjectionMatrix();
    renderer.setClearColor(0x000000, 1);
    const tilt = new THREE.Quaternion(), e = new THREE.Euler();
    for (const steer of [-0.3, 0, 0.3]) for (const roll of [-0.4, 0, 0.4]) for (const pitch of [-0.2, 0.1]) {
      if (this.bars) this.bars.rotation.y = steer;
      cam.quaternion.copy(keep.q).multiply(tilt.setFromEuler(e.set(pitch, 0, roll)));
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(this.root, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
      for (let i = 0; i < px.length; i += 4) { const id = px[i] | (px[i + 1] << 8); if (id) seen.add(id); }
    }
    renderer.setRenderTarget(keep.target);
    renderer.setClearColor(keep.clear, keep.alpha);
    cam.fov = keep.fov; cam.aspect = keep.aspect; cam.quaternion.copy(keep.q); cam.updateProjectionMatrix();
    if (this.bars) this.bars.rotation.y = keep.steer;
    meshes.forEach((m, i) => { (m.material as THREE.Material).dispose(); m.material = real[i]; });
    for (const g of glass) g.visible = true;
    rt.dispose();
    this.unseen = meshes.filter((_, i) => !seen.has(i + 1));
    this.unseenOn = false;
    return { parts: meshes.length, unseen: this.unseen.length };
  }
  /** leave the never-seen parts undrawn (first person) or draw everything (any other view) */
  hideUnseen(on: boolean) {
    if (!this.unseen || on === this.unseenOn) return;
    this.unseenOn = on;
    for (const m of this.unseen) m.visible = !on;
  }
  /** the tachometer's needle (thousands of rpm), damped as a stepper motor is */
  needle = 0;
  spec: BikeSpec | null = null;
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
    this.lcd = mk(1024, 576);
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

  /** Chromebook mode: a smaller dash canvas, drawn less often (before load()) */
  setLean() {
    this.lean = true;
    detail.k = 0.6;
    const c = document.createElement('canvas'); c.width = 512; c.height = 288;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
    this.lcd.tex.dispose();
    this.lcd = { c, g: c.getContext('2d')!, tex: t };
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
    face(new THREE.PlaneGeometry(0.192, 0.108), this.lcd.tex, 0, 0.962 + 0.0088, 0.206 - 0.0218);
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
    if (this.lean) {
      // Chromebook mode: the bike is made of some eighty materials, most of them one dark plastic, rubber or
      // anodised metal or another. At that resolution they cannot be told apart, and each is a draw call:
      // plain ones that match to within a shade share one material (then the meshes fuse, below).
      const pool = new Map<string, THREE.MeshStandardMaterial>();
      this.cockpit.traverse((o) => {
        const mesh = o as THREE.Mesh, m = mesh.material as THREE.MeshStandardMaterial;
        if (!mesh.isMesh || Array.isArray(m) || m.type !== 'MeshStandardMaterial' || m.map || m.alphaMap || m.transparent || m.emissiveMap || m.emissive.getHex() !== 0 || m.vertexColors) return;
        for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (p === this.body.group) return;
        const q = (v: number, n: number) => Math.round(v * n);
        const key = [q(m.color.r, 10), q(m.color.g, 10), q(m.color.b, 10), q(m.roughness, 3), q(m.metalness, 2), m.side].join(',');
        let shared = pool.get(key);
        if (!shared) { shared = m; m.roughnessMap = null; m.normalMap = null; pool.set(key, m); }
        mesh.material = shared;
      });
    }
    // several hundred small parts drawn one by one cost more than their triangles: one mesh per material
    // under each part that moves (frame, bars, fork, wheels, swingarm)
    const fused = fuse(this.cockpit, [ck.bars, sb.steer, sb.slider, sb.frontWheel, sb.swingarm, sb.rearWheel], [this.body.group, ...this.mirrorFaces]);
    (this as unknown as { fused: unknown }).fused = fused;
    if (!this.lean) {
      // the sun's shadow of the bike comes from eight outline meshes, not a second drawing of every part;
      // of the rider only the suit casts (its armour lies on it)
      shadowProxies(this.cockpit, [ck.bars, sb.steer, sb.slider, sb.frontWheel, sb.swingarm, sb.rearWheel, ...(this.helmet ? [this.helmet] : [])], [this.body.group]);
      this.body.group.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m !== this.body.mesh) m.castShadow = false; });
      if (this.helmet) shadowProxies(this.helmet, []);
    }
    if (this.lean) {
      // The costliest pixels on the screen are the bike's own: clearcoat (a second reflection of the whole
      // sky), sheen, iridescence and flake normal maps. A plain glossy surface keeps the look at arm's length.
      const done = new Set<THREE.Material>();
      this.cockpit.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
        if (!m || Array.isArray(m) || done.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
        done.add(m);
        if (m.isMeshPhysicalMaterial) {
          if (m.clearcoat > 0) { m.roughness = Math.max(0.07, m.roughness * 0.45); m.envMapIntensity *= 1.15; }
          m.clearcoat = 0; m.sheen = 0; m.iridescence = 0; m.clearcoatNormalMap = null;
        }
        if (m.normalMap && !m.map) m.normalMap = null;
        m.needsUpdate = true;
      });
    }
  }

  setPaint(hex: string, id?: string) {
    if (this.built) repaint(this.built, hex);
    if (this.bike && id && STYLES[id]) restyle(this.bike, STYLES[id]);
    this.body.setColor(id === 'h2' ? '#6d7479' : hex);
  }

  /**
   * The instrument: a superbike's TFT. A round tachometer with a needle sweeping 270 degrees (numbers in
   * thousands, the red zone marked, the swept arc lit behind the needle), the gear in its hub; the speed
   * in large figures beside it; a row of shift lights across the top that fill toward the red line and
   * flash on the limiter; riding mode, lean angle, the aids' lamps, fuel, coolant, trip and a clock.
   */
  drawDash(sim: BikeSim, t: number, lights: number) {
    this.lights = lights;
    if (this.dashGlow) this.dashGlow.intensity = this.view === 'pov' ? 0.02 + lights * lights * 0.11 : 0;
    if (t - this.lastDash < (this.lean ? 1 / 12 : 1 / 24)) return;
    this.lastDash = t;
    const sp = this.spec ?? sim.spec;
    const { g, c } = this.lcd;
    // (always drawn in the full screen's coordinates; a smaller canvas only scales them)
    const W = 1024, H = 576;
    g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    g.fillStyle = '#03050a'; g.fillRect(0, 0, W, H);
    const F = (w: number, px: number, fam = 'Barlow Condensed') => `${w} ${px}px "${fam}", "Barlow", sans-serif`;
    const maxK = Math.ceil(sp.redline / 1000) + 1;            // the dial's last number (thousands)
    const redK = sp.redline / 1000 - 0.6;                     // where the red zone starts
    const rpmK = Math.max(0, this.needle);
    // ---- shift lights
    const fr = sim.rpm / sp.redline;
    for (let i = 0; i < 12; i++) {
      const on = fr > 0.62 + i * 0.03;
      const flash = sim.limiter && (t * 14) % 1 < 0.5;
      g.fillStyle = flash ? '#ffffff' : on ? (i < 5 ? '#35d07f' : i < 9 ? '#ffc23a' : '#ff3b2f') : '#141a22';
      g.beginPath(); g.roundRect(W / 2 - 252 + i * 42, 16, 34, 14, 4); g.fill();
    }
    // ---- the tachometer
    const cx = 600, cy = 322, R = 232;
    const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5;
    const ang = (k: number) => a0 + sweep * (k / maxK);
    g.lineCap = 'butt';
    g.strokeStyle = '#10161f'; g.lineWidth = 30; g.beginPath(); g.arc(cx, cy, R - 22, a0, a0 + sweep); g.stroke();
    // the swept arc behind the needle, white to amber to red
    const grd = g.createConicGradient(a0, cx, cy);
    grd.addColorStop(0, '#5ec8ff'); grd.addColorStop(0.75 * (redK / maxK) * 0.999, '#e9f6ff'); grd.addColorStop(0.75 * (redK / maxK), '#ff3b2f'); grd.addColorStop(0.75, '#ff3b2f'); grd.addColorStop(1, '#ff3b2f');
    g.strokeStyle = grd; g.lineWidth = 30; g.beginPath(); g.arc(cx, cy, R - 22, a0, ang(Math.min(maxK, rpmK))); g.stroke();
    g.strokeStyle = '#ff3b2f'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R + 2, ang(redK), a0 + sweep); g.stroke();
    g.strokeStyle = '#8b98a5'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R + 2, a0, ang(redK)); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k <= maxK * 2; k++) {
      const major = k % 2 === 0, a = ang(k / 2);
      const r0 = R - (major ? 44 : 34), r1 = R - 8;
      g.strokeStyle = k / 2 >= redK ? '#ff5a4d' : '#e9f3f7'; g.lineWidth = major ? 5 : 2.5;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
      if (major) { g.fillStyle = k / 2 >= redK ? '#ff5a4d' : '#f4fbff'; g.font = F(700, 40); g.fillText(String(k / 2), cx + Math.cos(a) * (R - 76), cy + Math.sin(a) * (R - 76)); }
    }
    g.fillStyle = '#7f8d96'; g.font = F(600, 17, 'Barlow'); g.fillText('x1000 r/min', cx, cy + 118);
    // the needle, with a glow, over the hub
    const na = ang(Math.min(maxK, rpmK));
    g.save(); g.translate(cx, cy); g.rotate(na);
    g.shadowColor = '#ff4a2e'; g.shadowBlur = 16;
    g.fillStyle = '#ff4a2e'; g.beginPath(); g.moveTo(-34, -7); g.lineTo(R - 30, -2); g.lineTo(R - 30, 2); g.lineTo(-34, 7); g.closePath(); g.fill();
    g.restore();
    g.fillStyle = '#0a0f16'; g.beginPath(); g.arc(cx, cy, 74, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2a3540'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 74, 0, Math.PI * 2); g.stroke();
    // the gear in the hub
    g.fillStyle = sim.shiftT > 0 ? '#ffc23a' : '#ffffff'; g.font = F(800, 112);
    g.fillText(sim.v < 0.5 && sim.gear === 1 ? 'N' : String(sim.gear), cx, cy + 6);
    // ---- the speed
    const spd = this.units === 'mph' ? sim.v * 2.23694 : sim.v * 3.6;
    g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#f4fbff'; g.font = F(800, 190);
    g.fillText(String(Math.round(spd)), 330, 352);
    g.fillStyle = '#8b98a5'; g.font = F(600, 30, 'Barlow'); g.fillText(this.units === 'mph' ? 'mph' : 'km/h', 330, 392);
    // ---- left column: mode and lean
    g.textAlign = 'left';
    g.fillStyle = '#8b98a5'; g.font = F(600, 20, 'Barlow'); g.fillText('MODE', 34, 86);
    g.fillStyle = sim.wet > 0.3 ? '#5ec8ff' : '#ff8a2e'; g.font = F(800, 40); g.fillText(sim.wet > 0.3 ? 'RAIN' : sim.trick ? 'STUNT' : 'RACE', 34, 124);
    g.fillStyle = '#8b98a5'; g.font = F(600, 20, 'Barlow'); g.fillText('LEAN', 34, 446);
    g.fillStyle = '#f4fbff'; g.font = F(700, 40); g.fillText(`${sim.lean > 0.02 ? 'L ' : sim.lean < -0.02 ? 'R ' : ''}${Math.round(Math.abs(sim.lean) * 57.3)}°`, 34, 486);
    // ---- right column: the aids' lamps
    const lamp = (x: number, y: number, label: string, on: boolean, col: string) => {
      g.fillStyle = on ? col : '#121820'; g.beginPath(); g.roundRect(x, y, 104, 44, 8); g.fill();
      g.fillStyle = on ? '#05070a' : '#3a4651'; g.font = F(800, 26); g.textAlign = 'center'; g.fillText(label, x + 52, y + 31);
    };
    const blink = (t * 5) % 1 < 0.6;
    lamp(890, 70, 'TC', !!sim.tc && blink, '#ffc23a');
    lamp(890, 124, 'ABS', !!sim.abs && blink, '#ffc23a');
    lamp(890, 178, 'WHEELIE', sim.pitch > 0.05, sim.trick === 'wheelie' ? '#35d07f' : '#ffc23a');
    lamp(890, 232, lights > 0.5 ? 'HI BEAM' : 'LIGHTS', lights > 0.5, '#5ec8ff');
    // ---- bottom strip: fuel, coolant, trip, clock
    g.fillStyle = '#0c1219'; g.fillRect(0, H - 54, W, 54);
    g.textAlign = 'left'; g.fillStyle = '#8b98a5'; g.font = F(600, 20, 'Barlow');
    g.fillText('FUEL', 34, H - 20);
    const fuel = Math.max(0.08, 0.82 - sim.distance / 160000);
    for (let i = 0; i < 10; i++) { g.fillStyle = i < Math.round(fuel * 10) ? (fuel < 0.2 ? '#ff3b2f' : '#f4fbff') : '#1d2630'; g.fillRect(96 + i * 17, H - 38, 12, 22); }
    g.fillStyle = '#8b98a5'; g.fillText('TEMP', 296, H - 20);
    g.fillStyle = '#f4fbff'; g.font = F(700, 26); g.fillText(`${Math.round(this.units === 'mph' ? 180 + fr * 34 : 82 + fr * 19)}°`, 356, H - 18);
    g.fillStyle = '#8b98a5'; g.font = F(600, 20, 'Barlow'); g.fillText('TRIP', 452, H - 20);
    g.fillStyle = '#f4fbff'; g.font = F(700, 26); g.fillText((sim.distance / (this.units === 'mph' ? 1609.34 : 1000)).toFixed(1), 506, H - 18);
    const d = new Date();
    g.textAlign = 'right'; g.fillText(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, W - 34, H - 18);
    this.lcd.tex.needsUpdate = true;
  }

  private fake: { c: HTMLCanvasElement; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; last: THREE.Color; night: number } | null = null;
  /**
   * Chromebook mode's mirrors. A second render of the world is far too dear there, so the glass shows a
   * painted view of the road behind in the hour's own light: sky down to the haze, the tree lines closing
   * on the vanishing point, the carriageway with its lane lines, the rider's own arm at the inner edge.
   * `haze` is the horizon's colour as lit (the fog's), `night` 0..1.
   */
  paintMirrors(haze: THREE.Color, night: number) {
    if (!this.fake) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 80;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.fake = { c, g: c.getContext('2d')!, tex, last: new THREE.Color(-1, -1, -1), night: -1 };
      for (const m of this.mirrorFaces) { const mat = m.material as THREE.MeshBasicMaterial; mat.map = tex; mat.needsUpdate = true; }
    }
    const f = this.fake;
    if (Math.abs(f.last.r - haze.r) + Math.abs(f.last.g - haze.g) + Math.abs(f.last.b - haze.b) < 0.03 * (haze.r + haze.g + haze.b) + 0.002 && Math.abs(f.night - night) < 0.05) return;
    f.last.copy(haze); f.night = night;
    // the canvas holds the colours as a share of the brightest; the material's colour carries the level
    const L = Math.max(haze.r, haze.g, haze.b, 1e-3);
    const css = (r: number, g: number, b: number) => `rgb(${[r, g, b].map((v) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2))).join(',')})`;
    const hz: [number, number, number] = [haze.r / L, haze.g / L, haze.b / L];
    const g = f.g, W = 128, H = 80;
    for (const half of [0, 1]) {
      g.save(); g.translate(half * W, 0);
      g.beginPath(); g.rect(0, 0, W, H); g.clip();
      // (each half is one glass; the road's vanishing point sits toward the bike's own side of it)
      const vx = half === 0 ? W * 0.3 : W * 0.7, vy = H * 0.46;
      const sky = g.createLinearGradient(0, 0, 0, vy);
      sky.addColorStop(0, css(hz[0] * 0.42, hz[1] * 0.56, hz[2] * 0.8)); sky.addColorStop(1, css(hz[0] * 0.95, hz[1] * 0.95, hz[2] * 0.95));
      g.fillStyle = sky; g.fillRect(0, 0, W, vy + 1);
      g.fillStyle = css(hz[0] * 0.2, hz[1] * 0.24, hz[2] * 0.16); g.fillRect(0, vy, W, H - vy);      // verge
      // tree lines: tall at the glass's edges, down to nothing at the vanishing point
      g.fillStyle = css(hz[0] * 0.1, hz[1] * 0.15, hz[2] * 0.09);
      for (const sgn of [-1, 1]) {
        g.beginPath(); g.moveTo(vx, vy);
        for (let k = 1; k <= 12; k++) { const x = vx + sgn * k * 11; g.lineTo(x, vy - k * 2.6 - ((k * 37) % 5)); }
        g.lineTo(vx + sgn * 140, vy + 2); g.closePath(); g.fill();
      }
      // the carriageway
      g.fillStyle = css(hz[0] * 0.16, hz[1] * 0.16, hz[2] * 0.17);
      g.beginPath(); g.moveTo(vx, vy); g.lineTo(vx - 95, H); g.lineTo(vx + 95, H); g.closePath(); g.fill();
      g.strokeStyle = css(hz[0] * 0.7, hz[1] * 0.7, hz[2] * 0.68); g.lineWidth = 1.2;
      for (const k of [-0.34, 0.34]) { g.setLineDash([5, 7]); g.beginPath(); g.moveTo(vx, vy); g.lineTo(vx + k * 95, H); g.stroke(); }
      g.setLineDash([]);
      for (const k of [-0.98, 0.98]) { g.beginPath(); g.moveTo(vx, vy); g.lineTo(vx + k * 95, H); g.stroke(); }
      // headlights of the traffic behind after dark
      if (night > 0.3) { g.fillStyle = css(1, 0.95, 0.8); for (const [x, y, r] of [[-9, 6, 1.6], [-4, 6, 1.6], [14, 3.4, 1], [17, 3.4, 1]]) { g.beginPath(); g.arc(vx + x, vy + y, r, 0, 7); g.fill(); } }
      // the rider's own arm and shoulder at the inner edge
      g.fillStyle = css(0.02, 0.02, 0.025);
      g.beginPath();
      if (half === 0) { g.moveTo(W, H * 0.2); g.quadraticCurveTo(W * 0.78, H * 0.5, W * 0.7, H); g.lineTo(W, H); } else { g.moveTo(0, H * 0.2); g.quadraticCurveTo(W * 0.22, H * 0.5, W * 0.3, H); g.lineTo(0, H); }
      g.closePath(); g.fill();
      g.restore();
    }
    f.tex.needsUpdate = true;
    for (const m of this.mirrorFaces) (m.material as THREE.MeshBasicMaterial).color.setScalar(L * 0.9);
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
    // (the rear camera looks back from behind the rider: none of the bike is in its view, and hidden it is not
    // walked. Its lamps stay: a light that comes and goes makes every lit material compile a second program.)
    const hid: THREE.Object3D[] = [];
    for (const c of this.cockpit.children) if (c.visible && !(c as THREE.Light).isLight) { c.visible = false; hid.push(c); }
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.mirrorRT);
    renderer.render(scene, this.mirrorCam);
    renderer.setRenderTarget(prev);
    for (const c of hid) c.visible = true;
    for (const m of this.mirrorFaces) m.visible = true;
  }

  // ---- placing the rig each frame
  private P = new THREE.Vector3();
  private shake = new THREE.Vector3();
  /** anything raised off the road's own surface under the bike (ramps and their banks) */
  surface: ((s: number, d: number) => { h: number; slope: number } | null) | null = null;
  place(sim: BikeSim, cl: Centerline, t: number, dt: number, steerIn: number, fovK: number) {
    this.needle += (sim.rpm / 1000 - this.needle) * Math.min(1, dt * 14);
    const h = cl.at(sim.s, sim.d, this.P);
    let slope = cl.slopeAt(sim.s);
    const sf = this.surface ? this.surface(sim.s, sim.d) : null;
    if (sf) { this.P.y += sf.h; slope += sf.slope; }
    this.root.position.copy(this.P);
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
    // past 120 mph the air has the helmet by the chin: the buffeting doubles and gets quicker
    const gale = Math.min(1, Math.max(0, (v - 52) / 36));
    const vib = sim.rpm / sim.spec.redline;
    // a car passed close throws its bow wave at the rider: a shove away from it and a shake, gone in a third of a second
    this.buff *= Math.exp(-dt * 7);
    // (out of the wind in a slipstream; the tyres drumming on a rumble strip)
    const amp = wind * (1 + 1.3 * gale) * (1 - sim.draft * 0.6) + this.buff * 2.2 + this.rumble * 1.6;
    this.shake.set(
      fbm1(t * (9 + 7 * gale), 3, 3) * 0.006 * amp + Math.sin(t * sim.rpm / 60 * 2) * 0.0006 * vib - this.buffSide * this.buff * 0.018,
      fbm1(t * (7.3 + 6 * gale), 5, 3) * 0.005 * amp + fbm1(sim.s / 3, 9, 2) * 0.004 * Math.min(1, v / 20),
      0,
    );
    // (hard on the gas the rider is pressed back, hard on the brakes thrown forward)
    this.push += (THREE.MathUtils.clamp(sim.lonAcc, -10, 12) - this.push) * Math.min(1, dt * 6);
    this.head.position.set(this.shake.x - sim.lean * 0.06, 1.265 - sim.tuck * 0.085 + this.shake.y - sim.brake * 0.02 + sim.forkV * 0.004, 0.56 - sim.tuck * 0.09 - sim.brake * 0.05 + Math.max(0, this.push) * 0.0045);
    this.head.rotation.order = 'YXZ';
    this.head.rotation.z = -sim.lean * 0.42 + fbm1(t * (5.1 + 5 * gale), 11, 2) * 0.012 * amp + this.buffSide * this.buff * 0.03;
    this.head.rotation.y = -sim.lean * 0.18 + fbm1(t * 3.7, 13, 2) * 0.008 * wind;
    this.head.rotation.x = -0.06 + sim.tuck * 0.05 - sim.lonAcc * 0.003 - sim.pitch * 0.35 + fbm1(t * 6.2, 17, 2) * 0.006 * wind;
    // the view opens up with speed (the road pours in from the edges) and kicks wider under hard drive or a close pass
    void fovK;
    this.speedK = THREE.MathUtils.smoothstep(v, 10, 92);
    const fovWant = 78 + this.speedK * 24 + Math.max(0, this.push) * 0.28 + this.buff * 2.5;
    this.fovNow += (fovWant - this.fovNow) * Math.min(1, dt * 5);
    if (this.view === 'pov') { this.camera.fov = this.fovNow; this.camera.updateProjectionMatrix(); }
    void dt;
    if (this.gripMarks.length === 2) {
      this.root.updateMatrixWorld(true);
      const g = this.gripMarks.map((m) => this.cockpit.worldToLocal(m.getWorldPosition(new THREE.Vector3()))) as [THREE.Vector3, THREE.Vector3];
      const hp = this.head.position;
      this.body.pose({ grips: g, eye: new THREE.Vector3(-hp.x, hp.y, -hp.z), headRoll: -this.head.rotation.z, tuck: sim.tuck, throttle: sim.throttle, brake: sim.brake, hang: sim.lean * 0.25, pov: this.view === 'pov' });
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
  cam.fov = 54 + r.speedK * 20;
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
  /** how it meets the road: its radius, the bounce it keeps, how fast it loses speed sliding, and what a landing tells */
  radius = 0.25; rest = 0.3; drag = 2.2; grounded = false;
  /** sliding friction on the road (a body on asphalt loses about 0.7 g); 0 leaves only the drag */
  mu = 0;
  onHit: ((speed: number) => void) | null = null;
  start(cam: THREE.Object3D, vel: THREE.Vector3) {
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
    const gy = groundY(this.p.x, this.p.z) + this.radius;
    this.grounded = this.p.y < gy + 0.03;
    if (this.p.y < gy) {
      this.p.y = gy;
      if (this.v.y < -1.2 && this.onHit) this.onHit(-this.v.y);
      if (this.v.y < 0) this.v.y = this.mu > 0 && this.v.y > -2.2 ? 0 : -this.v.y * this.rest;
      if (this.mu > 0) { const hv = Math.hypot(this.v.x, this.v.z), k = hv > 1e-3 ? Math.max(0, hv - this.mu * 9.81 * dt) / hv : 0; this.v.x *= k; this.v.z *= k; }
      const f = Math.exp(-dt * this.drag);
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
