import { Hurt } from './hurt';

/** What the car drives on, asked wheel by wheel. `near` is the height it is asked from: under a flyover it finds the street, on it the bridge.
 *  soft 0 hard .. 1 loose, deep = how far wheels dig in (sand 1), grip against dry asphalt, bumps = size of the small unevenness (asphalt 1) */
export interface Foot {
  y: number;
  soft: number;
  deep: number;
  grip: number;
  bumps: number;
  kind: number;
}
export interface Surface {
  foot(x: number, z: number, near: number): Foot;
}
const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** smooth noise, -1..1 */
export function vnoise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let u = x - i,
    v = y - j;
  u = u * u * u * (u * (u * 6 - 15) + 10);
  v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = hash(i, j),
    b = hash(i + 1, j),
    c = hash(i, j + 1),
    d = hash(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

/**
 * The car as a machine. One rigid body with weight and three real axes of rotation stands on four springs and dampers;
 * each wheel spins on its own, carries its own load and has one grip budget to share between turning and pulling; an engine
 * with inertia drives them through a clutch, gears and limited-slip differentials. Lean, dive, wheelspin, lock-up, lift-off
 * slides, jumps and landings are not written anywhere: they come out of this. SI units, 240 steps a second (tyres 960).
 *
 * The car's own axes are the model's: x left, y up, z forward, origin on the road under its middle. Yaw rate + turns left;
 * steer, slip and `ay` are + to the right.  Checked without a picture by tools/biscayne/drive_test.mjs.
 *  Grown from Passo Nero's (~/ApexGP-passo/src/passo/sim.ts); new here: the ground is asked for wheel by wheel, wheels roll up kerbs as round things do, walls and posts come from outside (collide.ts)
 */
export interface Spec {
  mass: number;
  hp: number;
  top: number;
  grip: number;
  redline: number;
  /** torque in Nm at its best, and its shape over the rev range (0..1 of the red line); how much waits for the turbo, and how long */
  nm: number;
  curve: number[];
  turbo: number;
  lag: number;
  inertia: number;
  gears: number[];
  final: number;
  reverse: number;
  shift: number;
  /** share of the torque sent forward; how hard the axles' and the middle differential lock (Nm, and per Nm of drive) */
  front: number;
  lsd: [number, number];
  centre: number;
  /** wheelbase, where its middle is, half tracks, wheel radius, weight on the nose, height of the centre of mass, length */
  wb: number;
  ax: number;
  track: [number, number];
  wr: [number, number];
  nose: number;
  h: number;
  len: number;
  /** springs as frequencies (Hz), damping ratio, anti-roll bars (N/m) */
  hz: [number, number];
  zeta: number;
  arb: [number, number];
  /** grip of front and rear tyres on dry tarmac, the slip angle (rad) and slip ratio where they peak */
  mu: [number, number];
  peakA: [number, number];
  peakK: number;
  /** drag area, lift areas front and rear (- presses down); braking (g) and its share in front; most steering lock (rad) */
  cda: number;
  cl: [number, number];
  brake: number;
  bias: number;
  steer: number;
  /** how much better the tyres pull and stop than they turn; how willingly the car turns about its middle (m2: inertia over mass); how much the brakes suffer when hot, 0..1 */
  long: number;
  spin: number;
  fade: number;
}
export interface Input {
  throttle: number;
  brake: number;
  steer: number;
  hand: number;
  reverse?: boolean;
}
const G = 9.81,
  RHO = 1.2,
  SUB = 4;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const sm = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
// a tyre's force against its slip: rises steeply, peaks at 1, then lets go gradually to about 3/4 of its best
const TC = 1.45,
  TB = Math.tan(Math.PI / (2 * TC));
const curve = (s: number) => Math.sin(TC * Math.atan(TB * s));
const DC = 1.18,
  DB = Math.tan(Math.PI / (2 * DC)),
  late = (s: number) => Math.sin(DC * Math.atan(DB * s));

/** the same car set up to be driven sideways: every bit of drive to the back wheels through a locked axle, a rack that turns half way round, soft springs, tyres that let go
 *  early and gently and go on pulling while they slide. Measured against Drift Hunters by playing it (0.5 s of handbrake at 64 km/h: 80 degrees round in about a second;
 *  hands off, the front wheels follow the slide by themselves); the code and the numbers are our own */
export const drifter = (s: Spec): Spec => {
  const g = 1.0 + (s.grip - 1.03) * 0.55;
  return {
    ...s,
    front: 0,
    centre: 0,
    lsd: [900, 2],
    steer: 0.9,
    nose: 0.5 + (s.nose - 0.5) * 0.35,
    mu: [g * 1.12, g * 0.99],
    peakA: [0.135, 0.15],
    peakK: 0.17,
    long: 1.02,
    hz: [s.hz[0] * 0.82, s.hz[1] * 0.82],
    zeta: 0.36,
    arb: [s.arb[0] * 0.55, s.arb[1] * 0.45],
    spin: 1.32,
    brake: Math.min(s.brake, 1.2),
    bias: 0.7,
    cl: [s.cl[0] * 0.5, s.cl[1] * 0.5],
  };
};
const shareL = (k: number) => Math.tan(Math.asin(clamp(k, 0, 1)) / DC) / DB;
/** how much slip gives a share k (0..1) of the grip: with it half a stick, or half a turn, is half the cornering */
const share = (k: number) => Math.tan(Math.asin(clamp(k, 0, 1)) / TC) / TB;
/** The driver between the keys and the car. A key says only yes or no; arms and feet take time. The wheel is wound on over a moment, longer the
 *  faster the car goes, let back quicker, and thrown across fast only to catch a slide; the pedals are squeezed. So a tap is a small correction */
export class Hands {
  st = 0;
  th = 0;
  br = 0;
  private held = 0;
  private was = 0;
  reset() {
    this.st = this.th = this.br = this.held = this.was = 0;
  }
  /** steer, throttle, brake as the keys have them (-1..1, 0..1); stick true: a real stick or pedal, already gradual */
  drive(dt: number, c: CarSim, steer: number, throttle: number, brake: number, stick = false): { steer: number; throttle: number; brake: number } {
    const v = c.speed,
      slide = v > 6 ? Math.atan2(-(c.vx * c.L[0] + c.vz * c.L[2]), Math.max(1, c.v)) : 0,
      k = sm(6, 46, v),
      catching = Math.abs(slide) > 0.1 && steer * slide > 0;
    if (c.drift && !stick) {
      const k2 = dt / (steer === 0 || steer * this.st < 0 ? 0.1 : 0.2);
      this.st += clamp(steer - this.st, -k2, k2);
    } else {
      const dir = Math.sign(steer);
      this.held = dir && dir === this.was ? this.held + dt : 0;
      this.was = dir;
      /* the longer the key is down the more the driver means it */ const on = stick ? 0.1 : (0.22 + 0.42 * k) / (0.5 + Math.min(1.6, this.held * 4.5)),
        back = stick ? 0.1 : 0.15 + 0.2 * k;
      const easing = steer === 0 || steer * this.st < 0 || Math.abs(steer) < Math.abs(this.st),
        rate = dt / (catching ? 0.13 : easing ? back : on);
      this.st += clamp(steer - this.st, -rate, rate);
    }
    const go = (a: number, to: number, up: number, down: number) => a + clamp(to - a, -dt / down, dt / up);
    this.th = stick ? throttle : go(this.th, throttle, 0.28, 0.14);
    this.br = stick ? brake : go(this.br, brake, 0.24, 0.12);
    return { steer: c.drift ? this.st : Math.sign(this.st) * share(Math.abs(this.st)), throttle: this.th, brake: this.br };
  }
}
export interface Wheel {
  x: number;
  z: number;
  r: number;
  front: boolean;
  om: number;
  ang: number;
  load: number;
  comp: number;
  /** speed of the wheel in its arch (m/s), and where the ground was a step ago */ cv: number;
  e0: number;
  /** height of the ground it stands on now (it climbs a kerb as a round thing does, not at once); how steep the thing it is climbing is; push of a kerb against its side; grip of the surface; KIND */ gy: number;
  kerb: number;
  kerbX: number;
  grip: number;
  kind: number;
  ks: number;
  ta: number;
  slip: number;
  abs: number;
  soft: number;
  deep: number;
  on: number;
  fx: number;
  fy: number;
  rest: number;
  k: number;
  cap: number;
  /** tyre and brake disc, degrees C */ T: number;
  Tb: number;
}
export class CarSim {
  /** what crashes have done to it */ hurt = new Hurt();
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** left, up, forward */ L: V3 = [1, 0, 0];
  U: V3 = [0, 1, 0];
  F: V3 = [0, 0, 1];
  w: V3 = [0, 0, 0];
  yaw = 0;
  r = 0;
  steer = 0;
  rpm = 900;
  gear = 1;
  shift = 0;
  boost = 0;
  private thrA = 0;
  tcs = 1;
  private tcI = 1;
  esc = 0;
  private slideT = 0;
  private hold = 0;
  /** in reverse gear */ get reversing() {
    return this.hold < 0;
  }
  wheels: Wheel[];
  ax = 0;
  ay = 0;
  slipF = 0;
  slipR = 0;
  pitch = 0;
  roll = 0;
  up = [0, 1, 0];
  air = 0;
  /** how hard the body is being tossed up and down (m/s2, smoothed) */ jolt = 0;
  off = 0;
  /** a wheel meeting a kerb: how hard, 0..1, which wheel. Whoever listens puts it back to 0 */ kerb = 0;
  kerbAt = 0;
  bump = 0;
  impact = 0;
  scrape = 0;
  scrapeAt = [0, 0, 0];
  thr = 0;
  brk = 0;
  flipped = 0;
  aids = 0;
  /** set up to drift, it still grips until it is asked to let go (the handbrake, or wheel and foot held down together): 0 gripping .. 1 sliding */ loose = 0;
  /** 0 nothing helps, .5 lets it move about, 1 catches it */ assist = 1;
  /** 0 dry .. 1 soaked */ wet = 1;
  /** running in another car's wake, 0..1; how much the surface gives over plain tarmac */ tow = 0;
  tack = 1;
  /** the driver changes gear */ manual = false;
  private rr = 0;
  /** drift set-up: the engine turns by itself (rpm) whenever the clutch is not home */ private eng = 900;
  private bite = 1;
  private limT = 0;
  private flare = 0;
  clutch = 0;
  /** a cut spark at the red line, a gear thrown in: what the exhaust makes of it, 0..1 */ pop = 0;
  private fr = 0;
  private want = 0;
  private lastT = 0;
  private kick = 0;
  private c: V3;
  private I: V3;
  private hub = 1.25;
  /** what the panels have been hit by: a point and the way out of whatever it was (world, flat), closing speed (m/s), what it was */ onHit:
    ((x: number, z: number, nx: number, nz: number, v: number, what: string) => void) | null = null;
  what = 'wall';
  /** the car's outline seen from above, x left z forward, anticlockwise */ outline: [number, number][];
  constructor(
    public spec: Spec,
    private world: Surface,
    public drift = false,
  ) {
    if (drift) {
      this.spec = spec = drifter(spec);
      this.hurt.pull = 0.45;
    }
    const s = spec;
    {
      const a = 0.92,
        b = s.len / 2;
      this.outline = [
        [a, b - 0.55],
        [a * 0.72, b - 0.12],
        [0, b],
        [-a * 0.72, b - 0.12],
        [-a, b - 0.55],
        [-a, -b + 0.4],
        [-a * 0.8, -b + 0.06],
        [a * 0.8, -b + 0.06],
        [a, -b + 0.4],
      ];
    }
    const zf = s.ax + s.wb / 2,
      a = s.wb * (1 - s.nose);
    this.c = [0, s.h, zf - a];
    this.I = [s.mass * 1.42, s.mass * s.spin, s.mass * 0.34];
    this.wheels = [0, 1, 2, 3].map((i) => {
      const f = i < 2,
        rest = (s.mass * G * (f ? s.nose : 1 - s.nose)) / 2,
        m = rest / G;
      return {
        x: (i & 1 ? -1 : 1) * s.track[f ? 0 : 1],
        z: zf - (f ? 0 : s.wb),
        r: s.wr[f ? 0 : 1],
        front: f,
        om: 0,
        ang: 0,
        load: rest,
        comp: 0,
        cv: 0,
        e0: NaN,
        gy: NaN,
        kerb: 0,
        kerbX: 0,
        grip: 1,
        kind: 0,
        ks: 0,
        ta: 0,
        slip: 0,
        abs: 1,
        soft: 0,
        deep: 0,
        on: 0,
        fx: 0,
        fy: 0,
        cap: rest,
        T: 62,
        Tb: 120,
        rest,
        k: m * (2 * Math.PI * s.hz[f ? 0 : 1]) ** 2,
      };
    });
  }
  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  /** forward speed (m/s, negative in reverse) */
  get v() {
    return this.vx * this.F[0] + this.vy * this.F[1] + this.vz * this.F[2];
  }
  /** a gear up or down, asked for by the driver; a box refuses one that would burst the engine */
  change(d: number) {
    const s = this.spec,
      g = this.gear + d;
    if (this.shift > 0 || g < 1 || g > s.gears.length) return false;
    if (d < 0 && (Math.abs(this.v) / s.wr[1]) * s.gears[g - 1] * s.final * 9.549 > s.redline * 1.01) return false;
    this.gear = g;
    this.shift = s.shift * (d < 0 ? 0.8 : 1);
    return true;
  }
  /** how far each wheel sits above its resting place in the arch: front left, front right, rear left, rear right */
  get drop() {
    return this.wheels.map((w) => clamp(w.comp, -0.07, 0.055));
  }
  get spin() {
    return this.wheels.map((w) => w.ang);
  }
  place(x: number, z: number, yaw: number, v = 0, near = 1e4) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    const W = this.world,
      s = Math.sin(yaw),
      c = Math.cos(yaw),
      hh = (f: number, l: number) => W.foot(x + s * f + c * l, z + c * f - s * l, near).y,
      p = (hh(1.3, 0) - hh(-1.3, 0)) / 2.6,
      q = (hh(0, 0.8) - hh(0, -0.8)) / 1.6;
    this.F = unit([s, p, c]);
    this.U = unit(cross(this.F, [c, q, -s]));
    this.L = cross(this.U, this.F);
    this.y = (hh(1.3, 0.8) + hh(1.3, -0.8) + hh(-1.3, 0.8) + hh(-1.3, -0.8)) / 4;
    this.vx = this.F[0] * v;
    this.vy = this.F[1] * v;
    this.vz = this.F[2] * v;
    this.w = [0, 0, 0];
    this.r = this.steer = this.ax = this.ay = this.thrA = this.boost = this.esc = this.air = this.flipped = this.pitch = this.roll = this.rr = 0;
    this.tcs = this.tcI = this.bite = 1;
    this.loose = this.clutch = this.limT = this.flare = this.fr = this.kick = this.pop = 0;
    this.gear = 1;
    this.rpm = this.eng = 1000;
    this.shift = 0;
    this.up = [...this.U];
    for (const w of this.wheels) {
      w.om = v / w.r;
      w.ks = w.ta = w.comp = w.cv = 0;
      w.e0 = w.gy = NaN;
      w.soft = w.deep = w.kerb = w.kerbX = w.slip = 0;
      w.grip = 1;
      w.abs = 1;
      w.load = w.rest;
      w.T = 62;
      w.Tb = 120;
    }
    if (v > 5) {
      const sp = this.spec;
      while (this.gear < sp.gears.length && (v / sp.wr[1]) * sp.gears[this.gear - 1] * sp.final * 9.549 > sp.redline * 0.7) this.gear++;
      this.rpm = (v / sp.wr[1]) * sp.gears[this.gear - 1] * sp.final * 9.549;
    }
  }
  private torque(rpm: number) {
    const c = this.spec.curve,
      t = clamp(rpm / this.spec.redline, 0, 1) * (c.length - 1),
      i = Math.min(c.length - 2, Math.floor(t));
    return c[i] + (c[i + 1] - c[i]) * (t - i);
  }
  /** the small unevenness no map shows */
  private rough(x: number, z: number, soft: number) {
    return (
      0.0022 * vnoise(x / 1.7, z / 1.7) +
      0.005 * vnoise(x / 6.1 + 9, z / 6.1) +
      (soft > 0 ? soft * (0.016 * vnoise(x / 1.3 + 5, z / 1.3) + 0.032 * vnoise(x / 3.7, z / 3.7 + 7)) : 0)
    );
  }

  /** called after every step: whoever minds what stands about */ after: (() => void) | null = null;
  step(dt: number, i: Input) {
    this.move(dt, i);
    this.after?.();
  }
  private move(dt: number, i: Input) {
    const s = this.spec,
      W = this.world,
      { L, U, F, wheels, c } = this,
      m = s.mass;
    const cg: V3 = [this.x + L[0] * c[0] + U[0] * c[1] + F[0] * c[2], this.y + L[1] * c[0] + U[1] * c[1] + F[1] * c[2], this.z + L[2] * c[0] + U[2] * c[1] + F[2] * c[2]];
    const v: V3 = [this.vx, this.vy, this.vz],
      w = this.w;
    const at = (p: V3): V3 => {
      const q = cross(w, [p[0] - cg[0], p[1] - cg[1], p[2] - cg[2]]);
      return [v[0] + q[0], v[1] + q[1], v[2] + q[2]];
    };
    const u = dot(v, F),
      sp = Math.hypot(v[0], v[1], v[2]);
    // ---- the ground under each wheel
    const P: V3[] = [],
      gy: number[] = [];
    let soft = 0;
    for (const q of wheels) {
      const p: V3 = [this.x + L[0] * q.x + F[0] * q.z, this.y + L[1] * q.x + F[1] * q.z, this.z + L[2] * q.x + F[2] * q.z];
      const g0 = W.foot(p[0], p[2], p[1]);
      if (g0.y > p[1] + 0.5 && !Number.isNaN(q.gy)) g0.y = q.gy; // (the top of a wall is no road)
      const r = q.r,
        k = Math.min(1, dt * 40);
      // a wheel is round: it meets a step before its middle is there, and rolls up it. Where the ground ahead or behind stands out of the slope, feel along the tread
      const fx = F[0],
        fz = F[2],
        lx = L[0] * 0.14,
        lz = L[2] * 0.14;
      let y = g0.y,
        lean = 0,
        side = 0;
      const hA = W.foot(p[0] + fx * 0.3, p[2] + fz * 0.3, p[1]).y,
        hB = W.foot(p[0] - fx * 0.3, p[2] - fz * 0.3, p[1]).y;
      if (Math.abs(hA - g0.y) > 0.035 || Math.abs(hB - g0.y) > 0.035) {
        for (const o of [0.28, 0.22, 0.14, 0.07, -0.07, -0.14, -0.22, -0.28]) {
          const rise = Math.sqrt(r * r - o * o),
            h = W.foot(p[0] + fx * o, p[2] + fz * o, p[1]).y + rise - r;
          if (h > y && h < g0.y + 0.4) {
            y = h;
            lean = o / rise;
          }
        }
      }
      const sA = W.foot(p[0] + lx, p[2] + lz, p[1]).y - g0.y,
        sB = W.foot(p[0] - lx, p[2] - lz, p[1]).y - g0.y;
      if (sA > 0.05 && sA < 0.4) side -= 1;
      if (sB > 0.05 && sB < 0.4) side += 1;
      const up = y - (Number.isNaN(q.gy) ? y : q.gy);
      const edge = up - Math.abs(u) * dt * 0.1; /* (what a climb of one in ten would give is slope, not an edge) */
      if (edge > 0.008 && edge / dt > 1.5) {
        const v1 = Math.min(1, edge / 0.03) * (0.15 + Math.min(1, sp / 24));
        if (v1 > this.kerb) {
          this.kerb = v1;
          this.kerbAt = wheels.indexOf(q);
        }
      }
      q.gy = Number.isNaN(q.gy) ? y : Math.min(y, q.gy + Math.max(2.4, Math.abs(u) * 1.1) * dt); // (sideways over a kerb there is no roundness to help: the tyre gives, and climbs in a moment)
      q.kerb = lean;
      q.kerbX = side;
      q.kind = g0.kind;
      q.grip += (g0.grip - q.grip) * k;
      q.soft += (g0.soft - q.soft) * k;
      q.deep += (g0.deep - q.deep) * k;
      q.on = q.soft > 0.5 ? 2 : 0;
      soft += q.soft / 4;
      P.push(p);
      gy.push(q.gy + this.rough(p[0], p[2], q.soft) * (q.soft < 0.1 ? 0.55 * g0.bumps : 1) - (this.hurt.on ? 0.04 * this.hurt.flat[gy.length] : 0));
    }
    this.off += (soft - this.off) * Math.min(1, dt * 20);
    const g = (a: number): V3 => [P[a][0], gy[a], P[a][2]],
      ga = g(0),
      gb = g(1),
      gc = g(2),
      gd = g(3);
    let n = unit(cross([ga[0] - gd[0], ga[1] - gd[1], ga[2] - gd[2]], [gb[0] - gc[0], gb[1] - gc[1], gb[2] - gc[2]]));
    if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
    // ---- the wheel in the driver's hands. They turn it to the angle this bend settles at (from the car's own shape and tyres), lean a little against a swing
    // nobody asked for, and wind it back when the tail comes round. Everything the weight and the pedals do to the car still reaches the road: the hands only hold the wheel
    const zc = wheels[0].z - c[2],
      zr = wheels[2].z - c[2],
      going = (z: number) => {
        const q = at([cg[0] + F[0] * z, cg[1], cg[2] + F[2] * z]);
        return Math.atan2(-dot(q, L), Math.max(Math.abs(u), 2)) * sm(1.5, 5, u);
      },
      trail = going(zc),
      tail = going(zr),
      wetK = 1 - 0.2 * this.wet,
      D = this.drift,
      hold = this.assist;
    if (D) {
      const ab = Math.abs(tail),
        asked =
          i.hand > 0.3
            ? 12
            : Math.abs(i.steer) < 0.4 && ab < 0.26
              ? -14 /* let go of near straight: it settles there */
              : Math.abs(i.steer) > 0.6 && this.thrA > 0.6 && sp > 6
                ? 1.25 - 0.65 * sm(14, 40, sp) + this.kick * 5 /* the clutch kicked, or the weight thrown across */
                : 0;
      this.loose =
        hold < 0.1 ? 1 : clamp(this.loose + dt * (asked || (this.loose > 0.5 && ab > 0.13 && this.thrA > 0.15 ? 4 : this.loose > 0.5 && ab > 0.13 ? 0 : -3)), 0, 1);
    }
    const slid = D ? sm(0.4, 0.62, this.loose) : 0,
      help = D ? (this.loose > 0.5 ? 0.21 : hold < 0.1 ? 0 : 1) : this.assist;
    if (D) {
      /* off and on the throttle in a bend, or a hard swing from one side to the other: the old ways of breaking the back loose */ if (
        i.throttle > 0.7 &&
        this.lastT < 0.35 &&
        Math.abs(i.steer) > 0.5 &&
        sp > 8
      )
        this.kick = 1;
      if (i.brake > 0.5 && Math.abs(i.steer) > 0.6 && Math.abs(this.ay) > 5 && sp > 14) this.kick = Math.max(this.kick, 0.5);
      if (i.steer * this.ay < -3.5 && Math.abs(i.steer) > 0.5 && sp > 10 && this.r * i.steer > 0.12) this.kick = 1;
      this.lastT += clamp(i.throttle - this.lastT, -dt / 0.06, dt / 0.2);
      this.kick = Math.max(0, this.kick - dt / 0.5);
    }
    const ai = Math.abs(i.steer),
      sg = Math.sign(i.steer),
      able = Math.min(s.mu[0], s.mu[1]) * this.tack * wetK * (1 - 0.42 * this.off) * 0.9 * G,
      aT = curve(ai) * able,
      v2 = Math.max(u * u, 30),
      wetA = 1 - 0.12 * this.wet,
      lim = s.peakA[0] * wetA * (help > 0.75 ? 1.04 : help > 0.25 ? 1.18 : 1.4);
    const settle = sg * (Math.min((s.wb * aT) / v2, s.steer) + ai * s.peakA[0] * wetA * 0.92 - share(curve(ai) * 0.84) * s.peakA[1] * wetA),
      rearDue = -sg * share(curve(ai) * 0.84) * s.peakA[1] * wetA;
    this.rr += ((sg * aT) / Math.max(Math.abs(u), 6) - this.rr) * Math.min(1, dt * 9);
    const out = tail - rearDue,
      dead = help > 0.75 ? 0.03 : help > 0.25 ? 0.055 : 0.09,
      caught = Math.sign(out) * Math.max(0, Math.abs(out) - dead) * (help > 0.75 ? 1.05 : help > 0.25 ? 0.85 : 0.4),
      calm = clamp((this.r + this.rr) * (0.05 + 0.07 * help), -0.06, 0.06) * sm(7, 20, u) * (1 - Math.min(1, i.hand * 2));
    const held = clamp(settle + calm + caught, trail - lim, trail + lim),
      fast = held + ((hold > 0.1 ? this.balance(trail, i.steer, i.hand, u, sp, zc, zr, wetA) : trail * 0.55 + i.steer * (0.5 - 0.24 * sm(12, 42, sp))) - held) * slid,
      slow = i.steer * s.steer * (D ? 0.72 : 1),
      mix = sm(2.5, 7.5, D ? sp : Math.abs(u)),
      want = clamp(slow + (fast - slow) * mix, -s.steer, s.steer),
      hand = D ? (3.0 + 2.6 * slid) * dt : (Math.abs(out) > dead * 1.6 ? 1.9 : i.steer * this.steer < 0 || ai < 0.04 ? 1.2 : 0.85) * dt * (1 - 0.35 * sm(12, 50, sp));
    this.steer += clamp((want - this.steer) * Math.min(1, dt * (22 + 48 * slid)), -hand, hand);
    const dl = this.steer;
    // ---- springs, dampers, anti-roll bars
    const Ft: V3 = [0, -m * G, 0],
      T: V3 = [0, 0, 0];
    const push = (p: V3, f: V3) => {
      Ft[0] += f[0];
      Ft[1] += f[1];
      Ft[2] += f[2];
      const q = cross([p[0] - cg[0], p[1] - cg[1], p[2] - cg[2]], f);
      T[0] += q[0];
      T[1] += q[1];
      T[2] += q[2];
    };
    // each wheel has its own weight, hung between the car's spring and damper above and the give of the tyre below. Small sharp things are swallowed by the tyre, long ones move the car
    const C: V3[] = [],
      vc: V3[] = [];
    let down = 0,
      hard = 0;
    const lift: number[] = [];
    for (let a = 0; a < 4; a++) {
      C.push([P[a][0], gy[a], P[a][2]]);
      vc.push(at(C[a]));
      lift.push(clamp((gy[a] - P[a][1]) * n[1], -0.6, 0.35));
    }
    for (let a = 0; a < 4; a++) {
      const q = wheels[a],
        o = wheels[a ^ 1],
        x0 = q.rest / q.k,
        kt = q.front ? 245e3 : 270e3,
        mu = q.front ? 38 : 42,
        cd = 2 * s.zeta * Math.sqrt((q.k * q.rest) / G),
        arb = s.arb[q.front ? 0 : 1] * (q.comp - o.comp),
        e = lift[a],
        er = Number.isNaN(q.e0) ? 0 : clamp((e - q.e0) / dt, -4, 4);
      q.e0 = e;
      let S = 0,
        N = 0;
      const hs = dt / SUB;
      for (let k = 0; k < SUB; k++) {
        const en = e - er * hs * (SUB - 1 - k),
          Nk = clamp(kt * (en - q.comp) + q.rest + 900 * (er - q.cv), 0, m * G * 3.2),
          cv = q.cv,
          damp = (cd * cv * (cv > 0 ? 0.8 : q.comp > 0.02 ? 2.3 : 1.35)) / (1 + Math.abs(cv) * (cv > 0 ? 0.55 : 0.25)),
          stop = q.comp > 0.055 ? (q.comp - 0.055) * 6 * q.k * (cv > 0 ? 1 : 0.02) + (cv > 0 ? cv * cd * 3.2 : 0) : 0,
          Sk = q.comp <= -x0 ? 0 : Math.max(0, q.k * (q.comp + x0) + damp + stop + arb);
        q.cv += ((Nk - Sk) / mu) * hs;
        q.cv = clamp(q.cv, -6, 6);
        q.comp += q.cv * hs;
        if (q.comp < -x0 - 0.01) {
          q.comp = -x0 - 0.01;
          q.cv = Math.max(0, q.cv);
        }
        if (q.comp > 0.11) {
          q.comp = 0.11;
          q.cv = Math.min(0, q.cv);
        }
        S += Sk / SUB;
        N += Nk / SUB;
      }
      q.load = N;
      if (N > 0) down++;
      hard = Math.max(hard, N / q.rest);
      push(C[a], [n[0] * S, n[1] * S, n[2] * S]);
      // the edge of a kerb pushes back along the way (that is what climbing it costs) and away from its side
      const vy2 = Math.sign(vc[a][0] * L[0] + vc[a][2] * L[2]);
      if (q.kerb) push(C[a], [-F[0] * S * clamp(q.kerb, -1, 1), 0, -F[2] * S * clamp(q.kerb, -1, 1)]);
      if (q.kerbX && vy2 !== q.kerbX) push(C[a], [L[0] * S * 0.8 * q.kerbX, 0, L[2] * S * 0.8 * q.kerbX]);
    }
    if (down < 1) this.air += dt;
    else {
      if (this.air > 0.12 && hard > 2) this.bump = Math.max(this.bump, clamp((hard - 1.6) / 4, 0, 1));
      if (down > 1) this.air = 0;
    }
    // ---- engine, clutch, gears
    const back = (i.reverse === true && u < 1.6 && this.brk < 0.01) || (this.hold < 0 && i.brake > 0.02 && u < 1.6);
    this.hold = back ? -1 : 0;
    const pedal = back ? i.brake : i.throttle;
    let stopP = back ? i.throttle : i.brake;
    const ratio = back ? -s.reverse * s.final : s.gears[this.gear - 1] * s.final;
    const nf = s.front,
      same = s.wr[0] / s.wr[1] /* the front drive is geared for its smaller tyres */,
      od = ((wheels[0].om + wheels[1].om) / 2) * same * nf + ((wheels[2].om + wheels[3].om) / 2) * (1 - nf),
      turned = Math.abs(od * ratio) * 9.549,
      road = (Math.abs(u) / s.wr[1]) * Math.abs(ratio) * 9.549;
    this.thrA += (pedal - this.thrA) * Math.min(1, dt * (pedal > this.thrA ? 14 : 22));
    this.boost += (pedal * sm(0.18, 0.42, this.rpm / s.redline) - this.boost) * Math.min(1, dt / (pedal > this.boost ? s.lag : 0.15));
    this.shift = Math.max(0, this.shift - dt);
    const bite = 950 + this.thrA * (s.redline * (D ? 0.55 : 0.42) - 950);
    let slipping = turned < bite;
    const rpmT = this.shift > 0 ? road : slipping ? bite : turned;
    if (!D) this.rpm += (Math.min(rpmT, s.redline * 1.02) - this.rpm) * Math.min(1, dt * (this.shift > 0 ? 18 : 40));
    if (this.manual) {
      if (Math.abs(u) < 1 && this.thrA < 0.1) this.gear = 1;
    } else if (!back && this.shift <= 0 && this.air < 0.1) {
      const N = s.gears.length,
        r = road,
        upAt = s.redline * (0.52 + 0.455 * Math.max(this.thrA, help > 0.25 ? 0 : 0) ** 1.4 + 0.1 * stopP);
      this.flare = slid > 0.4 && this.rpm > s.redline * 0.965 ? this.flare + dt : Math.max(0, this.flare - dt * 2);
      if (
        (r > Math.min(upAt, s.redline * 0.975) ||
          (D && (slid < 0.4 || Math.abs(tail) < 0.12) && this.clutch === 0 && this.eng > s.redline * 0.965 && r > s.redline * 0.7) ||
          (this.flare > 0.3 && (r / s.gears[this.gear - 1]) * s.gears[Math.min(N - 1, this.gear)] > s.redline * 0.28)) &&
        this.gear < N &&
        stopP < 0.3
      ) {
        this.flare = 0;
        this.gear++;
        this.shift = s.shift;
      } else if (this.gear > 1 && !(slid > 0.4 && (r / s.gears[this.gear - 1]) * s.gears[this.gear - 2] * 1.5 > s.redline)) {
        const low = (r / s.gears[this.gear - 1]) * s.gears[this.gear - 2];
        if (low < s.redline * (0.36 + 0.34 * this.thrA + 0.26 * stopP)) {
          this.gear--;
          this.shift = s.shift * 0.8;
        }
      }
    }
    const cut = this.rpm > s.redline || this.shift > 0 ? 0 : 1;
    const pull = s.nm * this.torque(this.rpm) * (1 - s.turbo + s.turbo * this.boost) * this.thrA * cut * this.tcs * (1 - 0.75 * this.esc) * this.hurt.power,
      drag =
        (1 - this.thrA) *
        s.nm *
        (0.035 + (0.13 * this.rpm) / s.redline) *
        (slipping ? 0 : 1) *
        (this.shift > 0 ? 0 : 1) *
        (help > 0.75 && Math.abs(wheels[2].ks) + Math.abs(wheels[3].ks) > s.peakK ? 0.25 : 1); // traction control knows what the driven tyres can still take, and asks the engine for no more than a little over it
    let room2 = 0;
    for (const q of wheels) {
      const part = q.front ? nf : 1 - nf;
      if (part > 0.02)
        room2 +=
          q.cap *
          s.long *
          q.r *
          Math.sqrt(Math.max(help > 0.75 ? 0.05 : 0.27, 1 - Math.min(1, curve(Math.min(1, Math.abs(q.ta) / (s.peakA[q.front ? 0 : 1] * wetA)))) ** 2)) *
          (nf > 0.02 ? Math.min(1, part * 1.7) : 1);
    }
    const allow = help > 0.75 ? 1.16 : help > 0.25 ? 1.5 : 99;
    let Tw = (pull - drag * Math.sign(od * ratio)) * ratio * 0.9;
    Tw = clamp(Tw, -room2 * allow - 1e-6 - (help > 0.25 ? 0 : 1e9), room2 * allow + (help > 0.25 ? 0 : 1e9));
    if (D) {
      // a real engine behind a real clutch: it revs up alone while the clutch is down (handbrake, gearchange) and lets go of all that when it bites
      const w9 = 9.549,
        open = i.hand > 0.25 || this.shift > 0;
      this.bite = open ? 0 : Math.min(1, this.bite + dt / 0.09);
      if (this.eng > s.redline && this.limT <= 0) {
        this.limT = 0.055;
        this.pop = 1;
      }
      this.limT -= dt;
      this.pop = Math.max(0, this.pop - dt / 0.12);
      const fuel = this.limT > 0 || (this.shift > 0 && i.throttle < 0.5) ? 0 : 1,
        Te =
          s.nm * this.torque(this.eng) * (1 - s.turbo + s.turbo * this.boost) * this.thrA * fuel * this.tcs * (1 - 0.75 * this.esc) * this.hurt.power -
          (1 - this.thrA * fuel) * s.nm * (0.035 + (0.13 * this.eng) / s.redline) +
          (this.eng < 950 ? (950 - this.eng) * 0.4 : 0);
      const cap2 = this.bite * s.nm * 2.0 * (turned < bite ? 0.12 * this.bite * sm(0.02, 0.2, this.thrA) + 0.75 * sm(950, bite, this.eng) : 1),
        gap = this.eng - turned,
        sg2 = Math.sign(gap) || 1,
        dE = ((Te - sg2 * cap2) / s.inertia) * w9 * dt;
      slipping = cap2 < 1 || turned < 700 || (Math.abs(gap) > 40 && Math.abs(dE) < Math.abs(gap) + 1e9 && !(sg2 * (gap + dE) <= 0));
      if (slipping) {
        this.eng = clamp(this.eng + dE, 750, s.redline * 1.04);
        Tw = sg2 * cap2 * ratio * 0.9 * (turned < 700 && gap < 0 ? 0 : 1);
      } else {
        this.eng = turned;
        Tw = Te * ratio * 0.9;
      }
      if (help > 0.25) Tw = clamp(Tw, -room2 * allow - 1e-6, room2 * allow);
      this.clutch = open ? 1 : slipping ? 0.5 : 0;
      this.rpm += (Math.max(850, this.eng) - this.rpm) * Math.min(1, dt * 60);
    }
    // ---- driver aids: what the brakes and the throttle are told to do about it
    const mu0 = Math.min(s.mu[0], s.mu[1]) * this.tack * wetK * (1 - 0.42 * this.off);
    this.slideT = i.hand > 0.1 ? 1.1 : Math.max(0, this.slideT - dt);
    const rWant = -i.steer * Math.min((mu0 * G * 1.0) / Math.max(Math.abs(u), 1), (Math.abs(u) * Math.tan(s.steer)) / s.wb) * Math.sign(u || 1),
      err = this.r - rWant,
      over = err * Math.sign(this.r || 1),
      beta = sp > 5 ? Math.atan2(-dot(v, L), Math.abs(u)) : 0;
    const room = help > 0.75 ? 0.1 + 0.05 * Math.abs(i.steer) : 0.3,
      tooFar = Math.max(0, over - room) * sm(0.075, 0.17, Math.abs(beta) * (help > 0.75 ? 1 : 0.5)); // a slide the driver asked for is left alone up to an angle they can still catch
    const most3 = help > 0.75 ? 0.4 : 0.56,
      ahead = Math.abs(beta) + 0.24 * this.r * Math.sign(beta),
      deep = clamp((ahead - most3) * 4, 0, 1);
    const escWant =
      D && this.loose >= 0.5
        ? hold > 0 && down > 2 && sp > 5 && i.hand < 0.2
          ? clamp((ahead - 0.98) * 2.5, 0, 0.8) * hold
          : 0
        : help > 0.2 && u > 4 && down > 2
          ? Math.max(deep, this.slideT <= 0 && u > 7 ? clamp(tooFar * 2.6, 0, 1) : 0)
          : 0;
    this.esc += (escWant - this.esc) * Math.min(1, dt * (escWant > this.esc ? 40 : 7));
    this.aids = Math.max(this.esc, 1 - this.tcs);
    let spinning = 0,
      sl = 0,
      sw = 0;
    for (const q of wheels)
      if (q.front ? nf > 0.02 : nf < 0.98) {
        const pullS = ((q.ks * Math.sign(ratio)) / (s.peakK * (1 + q.soft * 1.4))) * (0.22 + 0.78 * sm(1, 9, Math.abs(u)));
        spinning = Math.max(spinning, pullS);
        sl += pullS * q.load;
        sw += q.load;
      }
    spinning = spinning * 0.25 + (sl / Math.max(sw, 1)) * 0.75;
    const foot = D && slid > 0.5 && hold > 0,
      aim = foot
        ? clamp(3.8 + (this.want - Math.abs(beta)) * 7, 1.6, 6.5)
        : help > 0.75
          ? 1.12 - 0.22 * Math.min(1, Math.abs(wheels[2].ta + wheels[3].ta) / 2 / s.peakA[1])
          : 1.6;
    if ((help > 0.25 || foot) && this.thrA > 0.04) {
      const e = aim - spinning;
      this.tcI = clamp(this.tcI + clamp(e, -1.2, 0.4) * (e < 0 ? 11 : 6) * dt, foot ? 0.3 : 0.06, 1);
      this.tcs = clamp(this.tcI - Math.max(0, -e) * (foot ? 0.12 : 0.35), foot ? 0.25 : 0.05, 1);
    } else {
      this.tcI = Math.min(1, this.tcI + dt * 4);
      this.tcs = 1;
    }
    if (u > s.top * 1.04) this.tcs = Math.min(this.tcs, 0.2);
    // the brakes: shared front to rear, let go and caught again wheel by wheel
    const Bt = s.brake * m * G * stopP;
    const Tb = wheels.map((q, a) => {
      const share = (q.front ? s.bias : 1 - s.bias) / 2;
      if (help > 0.2 && Math.abs(u) > 1.5) {
        const lock = (-q.ks * Math.sign(u)) / s.peakK;
        q.abs = clamp(q.abs + (lock > 1.12 ? -46 : lock > 0.95 ? 0 : 13) * dt, 0.12, 1);
      } else q.abs = 1;
      let t = Bt * share * q.r * q.abs * (1 - 0.45 * s.fade * sm(340, 720, q.Tb));
      if (this.esc > 0.01) {
        const outside = this.r > 0 ? a & 1 : 1 - (a & 1);
        if (q.front && outside) t += this.esc * q.load * q.r * 0.95;
      }
      if (!q.front && i.hand) t = Math.max(t, i.hand * m * G * 0.34 * q.r * (u > 4 ? 1 - deep * Math.min(1, help * 1.6) : 1));
      return t;
    });
    // ---- tyres and wheels, in finer steps: they are the stiffest thing here
    const Fw = unit([F[0] - n[0] * dot(F, n), F[1] - n[1] * dot(F, n), F[2] - n[2] * dot(F, n)]),
      Rw = cross(Fw, n),
      cs = Math.cos(dl),
      sn = Math.sin(dl);
    const h = dt / SUB,
      toe = this.hurt.toe,
      dir = wheels.map((q, a): [V3, V3] => {
        const c1 = q.front ? (toe[a] ? Math.cos(dl + toe[a]) : cs) : Math.cos(toe[a]),
          s1 = q.front ? (toe[a] ? Math.sin(dl + toe[a]) : sn) : Math.sin(toe[a]);
        return q.front || toe[a]
          ? [
              [Fw[0] * c1 + Rw[0] * s1, Fw[1] * c1 + Rw[1] * s1, Fw[2] * c1 + Rw[2] * s1],
              [Rw[0] * c1 - Fw[0] * s1, Rw[1] * c1 - Fw[1] * s1, Rw[2] * c1 - Fw[2] * s1],
            ]
          : [Fw, Rw];
      });
    const vl = wheels.map((_, a) => dot(vc[a], dir[a][0])),
      vs = wheels.map((_, a) => dot(vc[a], dir[a][1]));
    const geared = this.shift > 0 || slipping || stopP > 0.3 ? 0 : ((s.inertia * ratio * ratio) / (nf > 0.02 && nf < 0.98 ? 4 : 2)) * (D ? 0.85 : 1);
    const cap = wheels.map((q, a) => {
      const ax = q.front ? 0 : 1,
        water = this.wet * (0.24 + 0.0024 * Math.max(0, sp - 20)),
        warm = (1 - 0.09 * (1 - sm(12, 58, q.T)) * (1 - this.wet)) * (1 - 0.17 * sm(108, 170, q.T));
      return (q.cap =
        s.mu[ax] *
        this.tack *
        q.grip *
        (1 - 0.12 * q.deep) *
        Math.max(0.6, 1 - 0.15 * (q.load / q.rest - 1)) *
        warm *
        (1 - water) *
        (1 - q.soft * (0.36 + 0.1 * this.wet) * (0.35 + 0.65 * sm(3, 13, sp))) *
        this.hurt.grip[a] *
        q.load);
    });
    for (const q of wheels) {
      q.fx = 0;
      q.fy = 0;
    }
    for (let k = 0; k < SUB; k++) {
      for (let a = 0; a < 4; a++) {
        const q = wheels[a],
          ax = q.front ? 0 : 1,
          driven = q.front ? nf : 1 - nf,
          In = this.hub + (driven > 0.02 ? Math.max(geared, slipping ? 3.5 : 0) : 0),
          V = Math.abs(vl[a]),
          run = q.om * q.r - vl[a],
          pa = s.peakA[ax] * wetA * (1 + q.soft * 1.1) * clamp(0.76 + (0.24 * q.load) / q.rest, 0.8, 1.35),
          pk = s.peakK * (1 + q.soft * 1.4);
        let fx = 0,
          fy = 0;
        if (q.load > 0) {
          // the tread winds up over a short roll before it pushes back; near standstill it is damped and cannot wind past its grip, or the wheel would rock instead of pull
          q.ks = clamp((q.ks + (h * run) / 0.13) / (1 + (h * V) / 0.13), -4, 4);
          q.ta = clamp((q.ta - (h * vs[a]) / 0.3) / (1 + (h * V) / 0.3), -1.6, 1.6);
          const slow = Math.max(0, 1 - V / 5),
            still = slow * 0.1,
            wk = 2.2 * pk + (1 - slow) * 4,
            wa = 2.2 * pa + (1 - slow) * 1.6;
          q.ks = clamp(q.ks, -wk, wk);
          q.ta = clamp(q.ta, -wa, wa);
          const kx = (q.ks + run * still) / pk,
            ky = (q.ta - vs[a] * still) / pa,
            sl = Math.hypot(kx, ky);
          q.slip = sl;
          const f = sl > 1e-6 ? (cap[a] * (D ? late(sl) : curve(sl))) / sl : 0;
          fx = f * kx * s.long;
          fy = f * ky;
        } else {
          q.slip = 0;
          q.ks = q.ta = 0;
        }
        q.fx += fx / SUB;
        q.fy += fy / SUB;
        q.om += (h * ((Tw * driven * (q.front ? same : 1)) / 2 - fx * q.r)) / In;
        const b = (h * Tb[a]) / In;
        q.om = Math.abs(q.om) <= b ? 0 : q.om - Math.sign(q.om) * b;
      }
      const lock = (a: number, b: number, most2: number) => {
        const p = wheels[a],
          q = wheels[b],
          In = this.hub + geared,
          d = (p.om - q.om) / 2,
          x = clamp(d * 0.6, (-most2 * h) / In, (most2 * h) / In);
        p.om -= x;
        q.om += x;
      };
      const lk = s.lsd[0] + s.lsd[1] * Math.abs(Tw);
      if (nf < 0.98) lock(2, 3, lk);
      if (nf > 0.02) {
        lock(0, 1, lk * 0.35);
        const fa = (wheels[0].om + wheels[1].om) / 2,
          ra = (wheels[2].om + wheels[3].om) / 2,
          x = clamp((fa * same - ra) * 0.3, (-s.centre * h) / (this.hub + geared), (s.centre * h) / (this.hub + geared));
        wheels[0].om -= x;
        wheels[1].om -= x;
        wheels[2].om += x;
        wheels[3].om += x;
      }
    }
    for (let a = 0; a < 4; a++) {
      const q = wheels[a],
        [f, r] = dir[a];
      q.ang += q.om * dt;
      q.Tb += dt * (Math.abs(Tb[a] * q.om) / ((q.front ? 6200 : 4300) * (1 - 0.35 * s.fade)) - (q.Tb - 25) * (0.004 + 0.0006 * sp));
      const rub = q.load > 0 ? Math.abs(q.fx * (q.om * q.r - vl[a])) + Math.abs(q.fy * vs[a]) : 0;
      q.T = Math.min(220, q.T + (dt * (rub * (1 - 0.5 * this.wet) + q.load * 0.012 * Math.abs(vl[a]) - (q.T - 26) * (70 + 7 * sp) * (1 + 1.2 * this.wet))) / 9500);
      if (q.load <= 0) continue;
      const roll =
          q.load *
          (0.012 + q.soft * (0.035 + 0.045 * sm(3, 13, sp) + 0.0008 * sp) + q.deep * (0.05 + 0.17 * sm(3, 12, sp)) + (this.hurt.on ? this.hurt.flat[a] * 0.075 : 0)) *
          clamp(vl[a] * 1.5, -1, 1),
        X = q.fx - roll,
        Y = q.fy - q.soft * q.load * 0.1 * clamp(vs[a] * 0.6, -1, 1);
      push(C[a], [f[0] * X + r[0] * Y, f[1] * X + r[1] * Y, f[2] * X + r[2] * Y]);
    }
    this.fr += (wheels[2].fy + wheels[3].fy - this.fr) * Math.min(1, dt * 60);
    this.slipF = Math.max(wheels[0].load > 0 ? wheels[0].slip : 0, wheels[1].load > 0 ? wheels[1].slip : 0) * 0.115;
    this.slipR = Math.max(wheels[2].load > 0 ? wheels[2].slip : 0, wheels[3].load > 0 ? wheels[3].slip : 0) * 0.115;
    if (sp < 1.5 && this.thrA < 0.1) this.slipF = this.slipR = 0;
    // ---- air
    const qd = 0.5 * RHO * sp;
    push(
      [cg[0] + U[0] * 0.06, cg[1] + U[1] * 0.06, cg[2] + U[2] * 0.06],
      [-v[0] * qd * s.cda * this.hurt.drag * (1 - 0.34 * this.tow), -v[1] * qd * s.cda * 2.5, -v[2] * qd * s.cda * this.hurt.drag * (1 - 0.34 * this.tow)],
    );
    for (const a of [0, 1]) {
      const z = wheels[a * 2].z,
        f = 0.5 * RHO * u * u * s.cl[a] * this.hurt.lift * (1 - 0.22 * this.tow * (a ? 0.4 : 1));
      push([this.x + F[0] * z, this.y + F[1] * z, this.z + F[2] * z], [U[0] * f, U[1] * f, U[2] * f]);
    }
    // ---- shell on ground: sills, nose, tail, and the roof if it comes to that
    if (this.air > 0 || U[1] < 0.93 || down < 3)
      for (const [x, y, z] of [
        [0.8, 0.13, s.len / 2 - 0.15],
        [-0.8, 0.13, s.len / 2 - 0.15],
        [0.8, 0.17, -s.len / 2 + 0.15],
        [-0.8, 0.17, -s.len / 2 + 0.15],
        [0.93, 0.55, 0.9],
        [-0.93, 0.55, 0.9],
        [0.93, 0.55, -1],
        [-0.93, 0.55, -1],
        [0.52, 1.24, 0.1],
        [-0.52, 1.24, 0.1],
        [0.5, 1.15, -0.8],
        [-0.5, 1.15, -0.8],
      ] as V3[]) {
        const p: V3 = [this.x + L[0] * x + U[0] * y + F[0] * z, this.y + L[1] * x + U[1] * y + F[1] * z, this.z + L[2] * x + U[2] * y + F[2] * z],
          pen = W.foot(p[0], p[2], p[1]).y - p[1];
        if (pen <= 0) continue;
        const vp = at(p),
          N = clamp(pen * 2.2e5 - vp[1] * 9e3, 0, m * G * 5),
          t = Math.hypot(vp[0], vp[2]) || 1,
          fr = Math.min(0.55 * N, ((t * m * 0.25) / dt) * 0.2);
        push(p, [(-vp[0] / t) * fr, N, (-vp[2] / t) * fr]);
        if (t > 4) {
          this.scrape = Math.max(this.scrape, Math.min(1, t / 25));
          this.scrapeAt = [p[0], p[1] + 0.05, p[2]];
        }
        if (vp[1] < -3) this.impact = Math.max(this.impact, clamp(-vp[1] / 12, 0, 1));
      }
    // ---- move
    const f = 1 / m;
    const a0: V3 = [Ft[0] * f, Ft[1] * f, Ft[2] * f];
    this.vx += a0[0] * dt;
    this.vy += a0[1] * dt;
    this.vz += a0[2] * dt;
    const al = dot(T, L) / this.I[0],
      au = dot(T, U) / this.I[1],
      af = dot(T, F) / this.I[2],
      kd = 1 - dt * 0.25;
    for (let k = 0; k < 3; k++) w[k] = (w[k] + (L[k] * al + U[k] * au + F[k] * af) * dt) * kd;
    const wm = Math.hypot(w[0], w[1], w[2]);
    if (wm > 9) for (let k = 0; k < 3; k++) w[k] *= 9 / wm;
    const turn = (a: V3): V3 => {
      const q = cross(w, a);
      return [a[0] + q[0] * dt, a[1] + q[1] * dt, a[2] + q[2] * dt];
    };
    cg[0] += this.vx * dt;
    cg[1] += this.vy * dt;
    cg[2] += this.vz * dt;
    this.F = unit(turn(F));
    this.U = turn(U);
    const du = dot(this.U, this.F);
    this.U = unit([this.U[0] - this.F[0] * du, this.U[1] - this.F[1] * du, this.U[2] - this.F[2] * du]);
    this.L = cross(this.U, this.F);
    this.seat(cg);
    const sm2 = Math.min(1, dt * 30),
      aF = a0[0] * F[0] + (a0[1] + (down ? G : 0)) * F[1] + a0[2] * F[2] - (down ? G * F[1] : 0),
      aL = a0[0] * L[0] + a0[1] * L[1] + a0[2] * L[2];
    this.ax += (aF - this.ax) * sm2;
    this.ay += (-aL - this.ay) * sm2;
    this.jolt += ((down ? a0[1] : 0) - this.jolt) * Math.min(1, dt * 45);
    this.thr = this.thrA;
    this.brk = back ? 0 : stopP;
    const gs = Math.min(1, dt * (down > 2 ? 14 : 1.5));
    for (let k = 0; k < 3; k++) this.up[k] += (n[k] - this.up[k]) * gs;
    this.pitch = clamp(-(this.F[0] * this.up[0] + this.F[1] * this.up[1] + this.F[2] * this.up[2]), -0.6, 0.6);
    this.roll = clamp(this.L[0] * this.up[0] + this.L[1] * this.up[1] + this.L[2] * this.up[2], -0.9, 0.9);
    this.flipped = this.U[1] < 0.35 && sp < 4 ? this.flipped + dt : 0;
    this.impact *= Math.exp(-dt * 6);
    this.scrape *= Math.exp(-dt * 14);
  }
  /** the hands in a slide. Nothing holds the car's angle but its tyres: the driver feels how the back pushes, knows what the front must push back for the nose to swing
   *  (or stop swinging) as wanted, and turns the wheel until the front tyres do that. Out of lock or out of grip, it goes round */
  private balance(trail: number, st: number, hb: number, u: number, sp: number, zc: number, zr: number, wetA: number) {
    const s = this.spec,
      { L, wheels: q } = this,
      b = Math.atan2(-(this.vx * L[0] + this.vy * L[1] + this.vz * L[2]), Math.max(0.5, u)),
      ab = Math.abs(b),
      sg = Math.sign(b) || -Math.sign(st) || 1,
      lean = clamp(-st * sg, -1, 1),
      k = this.assist > 0.75 ? 1 : 0.72;
    this.want = (0.54 + (lean > 0 ? 0.25 : 0.74) * lean) * Math.max(sm(0.05, 0.45, this.thrA), hb);
    const swing = this.r + this.ay / Math.max(6, sp),
      A = (clamp((this.want - ab) * 3.0, -1.7, 1.7) * sg - swing) * 7.5 * k,
      F0 = (-A * this.I[1] - this.fr * zr) / zc,
      f = clamp(F0 / Math.max(500, (q[0].cap + q[1].cap) * Math.max(0.5, Math.cos(this.steer))), -0.985, 0.985);
    return trail + Math.sign(f) * shareL(Math.abs(f)) * s.peakA[0] * wetA;
  }
  /** the origin follows the centre of mass */
  private seat(cg: V3) {
    const { L, U, F, c } = this;
    this.x = cg[0] - L[0] * c[0] - U[0] * c[1] - F[0] * c[2];
    this.y = cg[1] - L[1] * c[0] - U[1] * c[1] - F[1] * c[2];
    this.z = cg[2] - L[2] * c[0] - U[2] * c[1] - F[2] * c[2];
    this.yaw = Math.atan2(F[0], F[2]);
    this.r = dot(this.w, U);
  }

  /** a blow at a point: n points away from whatever was hit; vo is that thing's own speed along n. The car takes it as momentum and as spin, and rubs along with friction */
  blow(px: number, pz: number, nx: number, nz: number, vo: number, e: number, mu: number, other: number) {
    const { c, U, F, L, w } = this,
      m = this.spec.mass,
      Iy = this.I[1],
      rx = px - (this.x + L[0] * c[0] + U[0] * c[1] + F[0] * c[2]),
      rz = pz - (this.z + L[2] * c[0] + U[2] * c[1] + F[2] * c[2]);
    const ux = this.vx + w[1] * rz,
      uz = this.vz - w[1] * rx,
      vn = ux * nx + uz * nz - vo;
    if (vn >= 0) return 0;
    if (vn < -0.7) this.onHit?.(px, pz, nx, nz, -vn, this.what);
    const rn = rz * nx - rx * nz,
      j = (-(1 + e) * vn) / (1 / m + (rn * rn) / Iy + other);
    const tx = -nz,
      tz = nx,
      vt = ux * tx + uz * tz,
      rt = rz * tx - rx * tz,
      jt = clamp(-vt / (1 / m + (rt * rt) / Iy + other), -mu * j, mu * j);
    this.vx += (nx * j + tx * jt) / m;
    this.vz += (nz * j + tz * jt) / m;
    w[1] += (rn * j + rt * jt) / Iy;
    /* struck in front the nose dives, struck in the side the body rolls the way it is pushed */
    const lean = clamp((j / m) * 0.06, 0, 0.38),
      ahead = nx * F[0] + nz * F[2],
      aside = nx * L[0] + nz * L[2];
    for (let i = 0; i < 3; i++) w[i] += (-L[i] * ahead * 0.55 - F[i] * aside) * lean;
    this.r = dot(w, U);
    this.impact = Math.max(this.impact, Math.min(1, -vn / 12));
    return -vn;
  }
  /** into something that can be knocked away: it takes what its weight takes */
  tap(nx: number, nz: number, px: number, pz: number, mass: number) {
    this.what = mass < 6 ? 'twig' : mass < 30 ? 'sign' : 'post';
    return this.blow(px, pz, nx, nz, 0, 0.05, 0.2, 1 / mass);
  }
  /** a shove from something solid (or, with share .5, from another car): the normal points away from it */
  hitBy(nx: number, nz: number, pen: number, vrel: number, px: number, pz: number, e = 0.3, share = 1) {
    this.x += nx * pen;
    this.z += nz * pen;
    const mine = this.vx * nx + this.vz * nz;
    this.blow(px, pz, nx, nz, mine - vrel, e, share < 1 ? 0.25 : 0.45, share < 1 ? 1 / this.spec.mass : 0);
  }
}
