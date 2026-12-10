/**
 * How a car drives: a two-axle model with tyres that have a limit. Each axle makes side force from its slip angle (up
 * to a peak, then it lets go and slides), what it spends on power or braking it can't spend on cornering, and the
 * car's weight moves onto the axle it leans on: brake and the nose bites, floor it and the tail squats. On top, the
 * help a keyboard needs: steering lock that follows the speed, wheels that follow a slide, and a drift that holds an
 * angle with the throttle instead of spinning. No three.js here, so it runs in tests (tools/saltwater/carsim.test.mjs).
 *
 * Frame: yaw 0 faces +z and grows towards +x (the car's left), `r` is the yaw rate, velocities are world x/z.
 */

export interface DriveSpec {
  vmax: number;
  accel: number;
  grip: number;
  drifty?: number;
}

export interface DriveInput {
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  /** how hard the handbrake holds (1; less with nobody in the car, so it can be shoved along) */
  hold?: number;
}

export interface DriveState {
  yaw: number;
  vx: number;
  vz: number;
  r: number;
  /** the body's acceleration along and to the left of the nose (for weight transfer, pitch and roll) */
  ax: number;
  ay: number;
  /** the slide: angle between where it points and where it goes (+ in a left-hand drift), and whether it is one */
  beta: number;
  drifting: boolean;
  out: number;
  /** front wheel angle (rad), how far past its limit each axle is (0..1), and the driven wheels spinning (0..1) */
  delta: number;
  slideF: number;
  slideR: number;
  spin: number;
  gear: number;
  /** 0..1 of the rev range, and the time left in a gear change */
  rpm: number;
  shift: number;
}

export const newDrive = (): DriveState => ({ yaw: 0, vx: 0, vz: 0, r: 0, ax: 0, ay: 0, beta: 0, drifting: false, out: 0, delta: 0, slideF: 0, slideR: 0, spin: 0, gear: 1, rpm: 0.2, shift: 0 });

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** side force of a tyre at x = slip angle / peak angle: rises to 1 at the peak, falls away to 0.8 sliding */
const tyre = (x: number) => {
  const s = Math.sign(x), a = Math.abs(x);
  return s * (a < 1 ? 1.5 * a - 0.5 * a * a * a : 0.8 + 0.2 * Math.exp(-(a - 1) * 0.7));
};

const GEARS = 6;
/** the speed each gear runs out at: close at the bottom, the top one at vmax */
export const gearTop = (g: number, vmax: number) => vmax * (0.17 + 0.83 * Math.pow((g - 1) / (GEARS - 1), 1.18));
const PEAK_F = 0.12, PEAK_R = 0.105;

/** one small step (call at 1/120 s or finer); `ground` 0 in the air .. 1, `wheelbase` in metres */
export function stepDrive(s: DriveState, spec: DriveSpec, wheelbase: number, i: DriveInput, h: number, ground = 1) {
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  let u = s.vx * fx + s.vz * fz; // along the nose
  let l = s.vx * fz - s.vz * fx; // to the left
  const a = wheelbase * 0.5, b = wheelbase * 0.5;
  const speed = Math.hypot(u, l), au = Math.abs(u);
  const lively = spec.drifty ?? 1;
  if (ground <= 0) {
    s.yaw += s.r * h;
    s.ax = s.ay = 0;
    s.slideF = s.slideR = s.spin = 0;
    return;
  }

  // ---- gearbox and engine
  if (s.shift > 0) s.shift -= h;
  const top = gearTop(s.gear, spec.vmax);
  if (s.shift <= 0 && i.throttle > 0.1 && s.gear < GEARS && u > top * 0.97) {
    s.gear++;
    s.shift = 0.16;
  } else if (s.shift <= 0 && s.gear > 1 && u < gearTop(s.gear - 1, spec.vmax) * 0.72) s.gear--;
  const wheelRpm = clamp(au / top, 0, 1.05);
  const rpmTo = Math.max(0.16, wheelRpm, s.spin * 0.95, i.handbrake ? i.throttle * 0.9 : 0, au < 4 ? i.throttle * 0.45 : 0);
  s.rpm += (rpmTo - s.rpm) * Math.min(1, h * (rpmTo > s.rpm ? 16 : 9));
  let drive = 0;
  if (i.throttle > 0) {
    if (u < -0.5) drive = 14 * i.throttle;
    else {
      // strong low down, fading to nothing at top speed; a dip in each gear change, a shove as the next one bites
      const fade = Math.max(0.06, 1 - (u / spec.vmax) ** 2);
      const band = 0.92 + 0.16 * Math.sin(clamp(wheelRpm, 0.2, 1) * Math.PI * 0.8);
      drive = spec.accel * i.throttle * fade * band * (s.shift > 0 ? 0.25 : 1) * (i.handbrake ? 0.2 : s.drifting ? 0.6 : 1);
    }
  }
  let brake = 0;
  if (i.brake > 0) {
    if (u > 0.5) brake = i.brake;
    else drive -= 6 * i.brake * Math.max(0, 1 + u / 12); // reverse
  }

  // ---- what each axle can hold: total grip, split by where the weight is
  const A = spec.grip * 1.5 * ground;
  const front = clamp(0.52 - s.ax * 0.014, 0.34, 0.74);
  const capF = A * front, capR = A * (1 - front);

  // ---- steering: the lock that just reaches the front tyres' limit at this speed, and wheels that follow a slide
  const lock = Math.min(0.6, (wheelbase * A * 0.95) / Math.max(1, u * u) + PEAK_F * 1.15);
  const vAng = au > 1 ? Math.atan2(l + s.r * a, au) : 0;
  const sliding = s.drifting ? 1 : smooth(0.1, 0.3, Math.abs(s.beta));
  const want = clamp(i.steer * lock * (s.drifting ? 0.8 : 1) + clamp(vAng, -0.7, 0.7) * 0.8 * sliding, -0.72, 0.72);
  s.delta += (want - s.delta) * Math.min(1, h * 22);

  // ---- tyres
  const dir = u < 0 ? -1 : 1;
  const xF = (vAng * dir - s.delta * dir) / PEAK_F;
  const aR = au > 1 ? Math.atan2(l - s.r * b, au) : 0;
  const xR = aR / PEAK_R;
  // power spends the rear tyres' grip: a lot of it in a lively car, little in a family one
  const trac = 0.36 + 0.34 * (lively - 1) + (spec.accel > 10 ? 0.08 : 0);
  const useR = clamp(Math.max((Math.abs(drive) / Math.max(1, capR)) * trac, brake * 0.6, i.handbrake ? 0.965 : 0), 0, 0.97);
  const useF = clamp(brake * 0.62, 0, 0.9);
  let sideF = -capF * tyre(xF) * Math.sqrt(1 - useF * useF);
  let sideR = -capR * tyre(xR) * Math.sqrt(1 - useR * useR);
  // a drift glides: the tyres are painted on the road, not dug into it
  if (s.drifting) {
    const g = i.handbrake ? 0.5 : 0.6;
    sideF *= g;
    sideR *= g;
  }
  const low = smooth(2, 6, au); // the tyre model means nothing at a walking pace
  s.slideF = low * clamp((Math.abs(xF) - 1.1) / 2, 0, 1);
  s.slideR = low * clamp((Math.abs(xR) - 1.1) / 2.5, 0, 1);
  const spinTo = i.throttle > 0.7 && !i.brake ? clamp((spec.accel - A * 0.72) / 5 + (lively - 1) * 0.5, 0, 1) * (1 - smooth(5, 17, au)) : 0;
  s.spin += ((i.handbrake ? i.throttle * 0.6 : Math.max(spinTo, s.drifting ? i.throttle * 0.6 : 0)) - s.spin) * Math.min(1, h * 10);

  // ---- along the nose
  let f = drive;
  const sg = Math.sign(u);
  if (brake) f -= sg * Math.min(Math.abs(u) / h, Math.min(16, A * 1.25) * brake);
  if (i.handbrake) f -= sg * Math.min(Math.abs(u) / h, (s.drifting ? 1.6 : Math.abs(i.steer) > 0.15 ? 3.2 : 6.5) * (i.hold ?? 1));
  f -= u * (0.02 + au * 0.0007);
  if (!i.throttle && !i.brake) f -= sg * Math.min(Math.abs(u) / h, 1.3);

  // ---- turn and move
  const side = (sideF * Math.cos(s.delta) + sideR) * low;
  s.r += ((a * sideF * Math.cos(s.delta) - b * sideR) / (a * b * 1.15)) * low * h;
  if (s.drifting) {
    // hold an angle: more throttle or more lock a bigger one, counter-steer or lift a smaller one
    const d = Math.sign(s.beta) || 1;
    const held = d * clamp(0.16 + 0.34 * i.throttle + 0.26 * i.steer * d + (i.handbrake ? 0.22 : 0), 0, 0.95) * (0.82 + 0.18 * Math.min(1.8, lively));
    const path = side / Math.max(6, speed); // how fast the way it's going bends
    const to = clamp(path + (held - s.beta) * 2.4, -2.6, 2.6);
    s.r += (to - s.r) * Math.min(1, h * 5);
    // the wheels drive it through the slide: most of the speed the angle would scrub off is kept
    if (speed > 1) {
      const scrub = Math.max(0, (-side * l) / speed) * (0.45 + 0.4 * i.throttle);
      s.vx += (s.vx / speed) * scrub * h;
      s.vz += (s.vz / speed) * scrub * h;
      u = s.vx * fx + s.vz * fz;
      l = s.vx * fz - s.vz * fx;
    }
  } else {
    // the handbrake flick: lock the back wheels with the wheel turned and the tail comes round, straight away
    if (i.handbrake && u > 7 && Math.abs(i.steer) > 0.15) s.r += (i.steer * 2.1 - s.r) * Math.min(1, h * 5.5);
    // a planted car gathers itself up before the tail gets away (a lively one less so)
    const save = i.handbrake ? 0 : smooth(0.07, 0.2, Math.abs(aR)) * (2.6 - 1.2 * Math.min(1.6, lively));
    s.r -= s.r * Math.min(1, h * (0.8 + save * 2));
  }
  u += f * h;
  l += side * h;
  // parking speeds: it goes where the wheels point
  if (low < 1) {
    const k = Math.min(1, h * 14) * (1 - low);
    const rk = (u * Math.tan(s.delta)) / wheelbase;
    s.r += (rk - s.r) * k;
    l += (rk * b * 0.9 - l) * k;
  }
  s.vx = fx * u + fz * l;
  s.vz = fz * u - fx * l;
  s.yaw += s.r * h;
  s.ax += (f - s.ax) * Math.min(1, h * 12);
  s.ay += (side - s.ay) * Math.min(1, h * 12);

  // ---- sliding or not
  s.beta = au > 2 ? Math.atan2(-l, au) : 0;
  const ab = Math.abs(s.beta);
  if (!s.drifting) {
    if (u > 7 && ab > (i.handbrake ? 0.16 : lively > 1.25 ? 0.2 : 0.3)) {
      s.drifting = true;
      s.out = 0;
    }
  } else {
    s.out = ab < 0.1 && !i.handbrake ? s.out + h : 0;
    if (s.out > 0.18 || speed < 4.5 || u < 1) s.drifting = false;
  }
}

/** a push at a point on the car (offset from its centre, world x/z): moves it and turns it. `inertia` per unit mass */
export function shove(s: { vx: number; vz: number; r: number }, jx: number, jz: number, ox: number, oz: number, inertia: number) {
  s.vx += jx;
  s.vz += jz;
  s.r += (oz * jx - ox * jz) / inertia;
}
