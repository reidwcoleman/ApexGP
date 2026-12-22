import { World, ROAD_W, vnoise, type Hit } from './world';

/**
 * The car as a machine. One rigid body with weight and three real axes of rotation stands on four springs and dampers;
 * each wheel spins on its own, carries its own load and has one grip budget to share between turning and pulling; an engine
 * with inertia drives them through a clutch, gears and limited-slip differentials. Lean, dive, wheelspin, lock-up, lift-off
 * slides, jumps and landings are not written anywhere: they come out of this. SI units, 240 steps a second (tyres 960).
 *
 * The car's own axes are the model's: x left, y up, z forward, origin on the road under its middle. Yaw rate + turns left;
 * steer, slip and `ay` are + to the right.  Checked without a picture by tools/passo/physics.mjs
 */
export interface Spec {
  mass: number; hp: number; top: number; grip: number; redline: number;
  /** torque in Nm at its best, and its shape over the rev range (0..1 of the red line); how much waits for the turbo, and how long */
  nm: number; curve: number[]; turbo: number; lag: number; inertia: number; gears: number[]; final: number; reverse: number; shift: number;
  /** share of the torque sent forward; how hard the axles' and the middle differential lock (Nm, and per Nm of drive) */
  front: number; lsd: [number, number]; centre: number;
  /** wheelbase, where its middle is, half tracks, wheel radius, weight on the nose, height of the centre of mass, length */
  wb: number; ax: number; track: [number, number]; wr: [number, number]; nose: number; h: number; len: number;
  /** springs as frequencies (Hz), damping ratio, anti-roll bars (N/m) */
  hz: [number, number]; zeta: number; arb: [number, number];
  /** grip of front and rear tyres on dry tarmac, the slip angle (rad) and slip ratio where they peak */
  mu: [number, number]; peakA: [number, number]; peakK: number;
  /** drag area, lift areas front and rear (- presses down); braking (g) and its share in front; most steering lock (rad) */
  cda: number; cl: [number, number]; brake: number; bias: number; steer: number;
}
export interface Input { throttle: number; brake: number; steer: number; hand: number; reverse?: boolean }
const G = 9.81, RHO = 1.2, SUB = 4; const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x; const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
type V3 = [number, number, number]; const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// a tyre's force against its slip: rises steeply, peaks at 1, then lets go gradually to about 3/4 of its best
const TC = 1.45, TB = Math.tan(Math.PI / (2 * TC)); const curve = (s: number) => Math.sin(TC * Math.atan(TB * s));

export interface Wheel { x: number; z: number; r: number; front: boolean; om: number; ang: number; load: number; comp: number; ks: number; ta: number; slip: number; abs: number; soft: number; fx: number; fy: number; rest: number; k: number; cap: number }
export class CarSim {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; /** left, up, forward */ L: V3 = [1, 0, 0]; U: V3 = [0, 1, 0]; F: V3 = [0, 0, 1]; w: V3 = [0, 0, 0]; yaw = 0; r = 0;
  steer = 0; rpm = 900; gear = 1; shift = 0; boost = 0; private thrA = 0; tcs = 1; private tcI = 1; private esc = 0; private slideT = 0; private hold = 0;
  wheels: Wheel[]; ax = 0; ay = 0; slipF = 0; slipR = 0; pitch = 0; roll = 0; up = [0, 1, 0]; air = 0; off = 0; hit: Hit | null = null; bump = 0; impact = 0; scrape = 0; scrapeAt = [0, 0, 0]; thr = 0; brk = 0; flipped = 0; aids = 0;
  /** 0 nothing helps, .5 lets it move about, 1 catches it */ assist = 1; /** 0 dry .. 1 soaked */ wet = 1;
  private c: V3; private I: V3; private hub = 1.25;
  constructor(public spec: Spec, private world: World) {
    const s = spec, zf = s.ax + s.wb / 2, a = s.wb * (1 - s.nose); this.c = [0, s.h, zf - a]; this.I = [s.mass * 1.42, s.mass * 1.55, s.mass * .34];
    this.wheels = [0, 1, 2, 3].map((i) => { const f = i < 2, rest = s.mass * G * (f ? s.nose : 1 - s.nose) / 2, m = rest / G; return { x: (i & 1 ? -1 : 1) * s.track[f ? 0 : 1], z: zf - (f ? 0 : s.wb), r: s.wr[f ? 0 : 1], front: f, om: 0, ang: 0, load: rest, comp: 0, ks: 0, ta: 0, slip: 0, abs: 1, soft: 0, fx: 0, fy: 0, cap: rest, rest, k: m * (2 * Math.PI * s.hz[f ? 0 : 1]) ** 2 }; });
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  /** forward speed (m/s, negative in reverse) */
  get v() { return this.vx * this.F[0] + this.vy * this.F[1] + this.vz * this.F[2]; }
  /** how far each wheel sits above its resting place in the arch: front left, front right, rear left, rear right */
  get drop() { return this.wheels.map((w) => clamp(w.comp, -.07, .055)); }
  get spin() { return this.wheels.map((w) => w.ang); }
  place(x: number, z: number, yaw: number, v = 0) {
    this.x = x; this.z = z; this.yaw = yaw; const W = this.world, s = Math.sin(yaw), c = Math.cos(yaw), hh = (f: number, l: number) => W.height(x + s * f + c * l, z + c * f - s * l), p = (hh(1.3, 0) - hh(-1.3, 0)) / 2.6, q = (hh(0, .8) - hh(0, -.8)) / 1.6; this.F = unit([s, p, c]); this.U = unit(cross(this.F, [c, q, -s])); this.L = cross(this.U, this.F); this.y = (hh(1.3, .8) + hh(1.3, -.8) + hh(-1.3, .8) + hh(-1.3, -.8)) / 4;
    this.vx = this.F[0] * v; this.vy = this.F[1] * v; this.vz = this.F[2] * v; this.w = [0, 0, 0]; this.r = this.steer = this.ax = this.ay = this.thrA = this.boost = this.esc = this.air = this.flipped = this.pitch = this.roll = 0; this.tcs = this.tcI = 1; this.gear = 1; this.rpm = 1000; this.shift = 0; this.up = [...this.U]; this.hit = W.near(x, z, 26); for (const w of this.wheels) { w.om = v / w.r; w.ks = w.ta = w.comp = 0; w.abs = 1; w.load = w.rest; }
    if (v > 5) { const sp = this.spec; while (this.gear < sp.gears.length && v / sp.wr[1] * sp.gears[this.gear - 1] * sp.final * 9.549 > sp.redline * .7) this.gear++; this.rpm = v / sp.wr[1] * sp.gears[this.gear - 1] * sp.final * 9.549; }
  }
  private torque(rpm: number) { const c = this.spec.curve, t = clamp(rpm / this.spec.redline, 0, 1) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(t)); return c[i] + (c[i + 1] - c[i]) * (t - i); }
  /** the small unevenness no map shows */
  private rough(x: number, z: number, soft: number) { return .0022 * vnoise(x / 1.7, z / 1.7) + .005 * vnoise(x / 6.1 + 9, z / 6.1) + (soft > 0 ? soft * (.016 * vnoise(x / 1.3 + 5, z / 1.3) + .032 * vnoise(x / 3.7, z / 3.7 + 7)) : 0); }

  step(dt: number, i: Input) {
    const s = this.spec, W = this.world, { L, U, F, wheels, c } = this, m = s.mass; const cg: V3 = [this.x + L[0] * c[0] + U[0] * c[1] + F[0] * c[2], this.y + L[1] * c[0] + U[1] * c[1] + F[1] * c[2], this.z + L[2] * c[0] + U[2] * c[1] + F[2] * c[2]]; const v: V3 = [this.vx, this.vy, this.vz], w = this.w; const at = (p: V3): V3 => { const q = cross(w, [p[0] - cg[0], p[1] - cg[1], p[2] - cg[2]]); return [v[0] + q[0], v[1] + q[1], v[2] + q[2]]; };
    const u = dot(v, F), sp = Math.hypot(v[0], v[1], v[2]); this.hit = W.near(this.x, this.z, 26); const hit = this.hit;
    // ---- the ground under each wheel
    const P: V3[] = [], gy: number[] = []; let soft = 0; for (const q of wheels) { const p: V3 = [this.x + L[0] * q.x + F[0] * q.z, this.y + L[1] * q.x + F[1] * q.z, this.z + L[2] * q.x + F[2] * q.z]; const d = hit ? Math.abs(hit.d + (p[0] - this.x) * -hit.tz + (p[2] - this.z) * hit.tx) : 99; q.soft = sm(ROAD_W + .05, ROAD_W + .5, d) * .55 + sm(ROAD_W + 1.2, ROAD_W + 2.4, d) * .45; soft += q.soft / 4; P.push(p); gy.push(W.height(p[0], p[2]) + this.rough(p[0], p[2], q.soft)); } this.off += (soft - this.off) * Math.min(1, dt * 20);
    const g = (a: number): V3 => [P[a][0], gy[a], P[a][2]], ga = g(0), gb = g(1), gc = g(2), gd = g(3); let n = unit(cross([ga[0] - gd[0], ga[1] - gd[1], ga[2] - gd[2]], [gb[0] - gc[0], gb[1] - gc[1], gb[2] - gc[2]])); if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
    // ---- the wheel in the driver's hands. Caster turns the front wheels the way the car is really going; the hands add slip on top of that, up to what the tyres can use
    const vf = at([cg[0] + F[0] * (wheels[0].z - c[2]), cg[1], cg[2] + F[2] * (wheels[0].z - c[2])]), trail = Math.atan2(-dot(vf, L), Math.max(Math.abs(u), 2)) * sm(1.5, 5, u), wetK = 1 - .13 * this.wet, help = this.assist;
    /* power opens the line a little, as a driver unwinding the wheel would */ const most = (1 - .52 * this.thrA * help * (1 - sm(14, 30, u))) * s.peakA[0] * (help > .75 ? 1.02 : help > .25 ? 1.18 : 1.35) * (1 - .12 * this.wet), ai = Math.abs(i.steer), settled = i.steer * Math.min(s.wb * s.mu[0] * wetK * .82 * G / Math.max(u * u, 30), s.steer), fast = i.steer * most * (1 - .6 * this.esc * help) + trail * (.92 - .38 * ai * (1 - sm(.12, .3, Math.abs(trail)))) + settled * .46 * Math.min(1, ai * 1.5) * (1 - sm(.12, .3, Math.abs(trail))), slow = i.steer * s.steer, mix = sm(2.5, 7.5, Math.abs(u)); // and the hands lean against any swing the wheel did not ask for
    const calm = (this.r + Math.sign(i.steer) * curve(ai * .9) * s.mu[0] * wetK * .9 * G / Math.max(Math.abs(u), 6)) * (.10 + .10 * help) * sm(7, 20, u) * (1 - Math.min(1, i.hand * 2)); const want = clamp(slow + (fast + clamp(calm, -.09, .09) - slow) * mix, -s.steer, s.steer), hand = (i.steer * this.steer < 0 || Math.abs(i.steer) < .04 || trail * this.steer < 0 || Math.abs(trail) > .16 ? 3.6 : 1.25) * dt * (1 - .45 * sm(15, 60, sp)); this.steer += clamp((want - this.steer) * Math.min(1, dt * 26), -hand, hand); const dl = this.steer;
    // ---- springs, dampers, anti-roll bars
    const Ft: V3 = [0, -m * G, 0], T: V3 = [0, 0, 0]; const push = (p: V3, f: V3) => { Ft[0] += f[0]; Ft[1] += f[1]; Ft[2] += f[2]; const q = cross([p[0] - cg[0], p[1] - cg[1], p[2] - cg[2]], f); T[0] += q[0]; T[1] += q[1]; T[2] += q[2]; };
    const C: V3[] = [], vc: V3[] = []; let down = 0, hard = 0; for (let a = 0; a < 4; a++) { const q = wheels[a]; q.comp = clamp((gy[a] - P[a][1]) * n[1], -.4, .35); C.push([P[a][0], gy[a], P[a][2]]); vc.push(at(C[a])); }
    for (let a = 0; a < 4; a++) { const q = wheels[a], o = wheels[a ^ 1], x0 = q.rest / q.k, x = q.comp + x0; if (x <= 0) { q.load = 0; continue; } const rate = -dot(vc[a], n), cd = 2 * s.zeta * Math.sqrt(q.k * q.rest / G) * (rate > 0 ? .8 : 1.35), stop = q.comp > .055 ? (q.comp - .055) * 5 * q.k * (rate > 0 ? 1 : .25) + (rate > 0 ? rate * cd * 2 : 0) : 0; const f = q.k * x + cd * rate / (1 + Math.abs(rate) * .55) + stop + s.arb[q.front ? 0 : 1] * (q.comp - Math.max(o.comp, -x0)); q.load = clamp(f, 0, m * G * 3.2); if (q.load > 0) down++; hard = Math.max(hard, q.load / q.rest); push(C[a], [n[0] * q.load, n[1] * q.load, n[2] * q.load]); }
    if (down < 1) this.air += dt; else { if (this.air > .12 && hard > 2) this.bump = Math.max(this.bump, clamp((hard - 1.6) / 4, 0, 1)); if (down > 1) this.air = 0; }
    // ---- engine, clutch, gears
    const back = i.reverse === true && u < 1.6 && this.brk < .01 || (this.hold < 0 && i.brake > .02 && u < 1.6); this.hold = back ? -1 : 0; const pedal = back ? i.brake : i.throttle; let stopP = back ? i.throttle : i.brake; const ratio = back ? -s.reverse * s.final : s.gears[this.gear - 1] * s.final; const nf = s.front, od = (wheels[0].om + wheels[1].om) / 2 * nf + (wheels[2].om + wheels[3].om) / 2 * (1 - nf), turned = Math.abs(od * ratio) * 9.549, road = Math.abs(u) / s.wr[1] * Math.abs(ratio) * 9.549;
    this.thrA += (pedal - this.thrA) * Math.min(1, dt * (pedal > this.thrA ? 14 : 22)); this.boost += (pedal * sm(.18, .42, this.rpm / s.redline) - this.boost) * Math.min(1, dt / (pedal > this.boost ? s.lag : .15)); this.shift = Math.max(0, this.shift - dt); const bite = 950 + this.thrA * (s.redline * .42 - 950), slipping = turned < bite, rpmT = this.shift > 0 ? road : slipping ? bite : turned; this.rpm += (Math.min(rpmT, s.redline * 1.02) - this.rpm) * Math.min(1, dt * (this.shift > 0 ? 18 : 40));
    if (!back && this.shift <= 0 && this.air < .1) { const N = s.gears.length, r = road, upAt = s.redline * (.52 + .455 * Math.max(this.thrA, help > .25 ? 0 : 0) ** 1.4 + .1 * stopP); if (r > Math.min(upAt, s.redline * .975) && this.gear < N && stopP < .3) { this.gear++; this.shift = s.shift; } else if (this.gear > 1) { const low = r / s.gears[this.gear - 1] * s.gears[this.gear - 2]; if (low < s.redline * (.36 + .34 * this.thrA + .26 * stopP)) { this.gear--; this.shift = s.shift * .8; } } }
    const cut = this.rpm > s.redline || this.shift > 0 ? 0 : 1; const pull = s.nm * this.torque(this.rpm) * (1 - s.turbo + s.turbo * this.boost) * this.thrA * cut * this.tcs * (1 - .75 * this.esc), drag = (1 - this.thrA) * s.nm * (.035 + .13 * this.rpm / s.redline) * (slipping ? 0 : 1) * (this.shift > 0 ? 0 : 1) * (help > .75 && Math.abs(wheels[2].ks) + Math.abs(wheels[3].ks) > s.peakK ? .25 : 1); // traction control knows what the driven tyres can still take, and asks the engine for no more than a little over it
    let room2 = 0; for (const q of wheels) { const part = q.front ? nf : 1 - nf; if (part > .02) room2 += q.cap * q.r * Math.sqrt(Math.max(.12, 1 - Math.min(1, Math.abs(q.ta) / s.peakA[q.front ? 0 : 1]) ** 2 * .9)) * (nf > .02 ? Math.min(1, part * 1.7) : 1); } const allow = help > .75 ? 1.24 : help > .25 ? 1.55 : 99; let Tw = (pull - drag * Math.sign(od * ratio)) * ratio * .90; Tw = clamp(Tw, -room2 * allow - 1e-6 - (help > .25 ? 0 : 1e9), room2 * allow + (help > .25 ? 0 : 1e9));
    // ---- driver aids: what the brakes and the throttle are told to do about it
    const mu0 = Math.min(s.mu[0], s.mu[1]) * wetK * (1 - .42 * this.off); this.slideT = i.hand > .1 ? 1.1 : Math.max(0, this.slideT - dt); const rWant = -i.steer * Math.min(mu0 * G * 1.0 / Math.max(Math.abs(u), 1), Math.abs(u) * Math.tan(s.steer) / s.wb) * Math.sign(u || 1), err = this.r - rWant, over = err * Math.sign(this.r || 1), beta = sp > 5 ? Math.atan2(-dot(v, L), Math.abs(u)) : 0; const room = help > .75 ? .10 + .05 * Math.abs(i.steer) : .30, tooFar = Math.max(0, over - room) * sm(.075, .17, Math.abs(beta) * (help > .75 ? 1 : .5)); // a slide the driver asked for is left alone up to an angle they can still catch
    const most3 = help > .75 ? .40 : .56, ahead = Math.abs(beta) + .24 * this.r * Math.sign(beta), deep = clamp((ahead - most3) * 4, 0, 1); const escWant = help > .2 && u > 4 && down > 2 ? Math.max(deep, this.slideT <= 0 && u > 7 ? clamp(tooFar * 2.6, 0, 1) : 0) : 0; this.esc += (escWant - this.esc) * Math.min(1, dt * (escWant > this.esc ? 40 : 7)); this.aids = Math.max(this.esc, 1 - this.tcs);
    let spinning = 0, sl = 0, sw = 0; for (const q of wheels) if (q.front ? nf > .02 : nf < .98) { const pullS = q.ks * Math.sign(ratio) / (s.peakK * (1 + q.soft * 1.4)) * (.22 + .78 * sm(1, 9, Math.abs(u))); spinning = Math.max(spinning, pullS); sl += pullS * q.load; sw += q.load; } spinning = spinning * .25 + sl / Math.max(sw, 1) * .75; const aim = help > .75 ? 1.12 - .22 * Math.min(1, Math.abs(wheels[2].ta + wheels[3].ta) / 2 / s.peakA[1]) : 1.6; if (help > .25 && this.thrA > .04) { const e = aim - spinning; this.tcI = clamp(this.tcI + clamp(e, -1.2, .4) * (e < 0 ? 11 : 6) * dt, .06, 1); this.tcs = clamp(this.tcI - Math.max(0, -e) * .35, .05, 1); } else { this.tcI = Math.min(1, this.tcI + dt * 4); this.tcs = 1; } if (u > s.top * 1.04) this.tcs = Math.min(this.tcs, .2);
    // the brakes: shared front to rear, let go and caught again wheel by wheel
    const Bt = s.brake * m * G * stopP; const Tb = wheels.map((q, a) => { const share = (q.front ? s.bias : 1 - s.bias) / 2; if (help > .2 && Math.abs(u) > 1.5) { const lock = -q.ks * Math.sign(u) / s.peakK; q.abs = clamp(q.abs + (lock > 1.12 ? -46 : lock > .95 ? 0 : 13) * dt, .12, 1); } else q.abs = 1; let t = Bt * share * q.r * q.abs; if (this.esc > .01) { const outside = this.r > 0 ? a & 1 : 1 - (a & 1); if (q.front && outside) t += this.esc * q.load * q.r * .95; } if (!q.front && i.hand) t = Math.max(t, i.hand * m * G * .34 * q.r * (u > 4 ? 1 - deep * Math.min(1, help * 1.6) : 1)); return t; });
    // ---- tyres and wheels, in finer steps: they are the stiffest thing here
    const Fw = unit([F[0] - n[0] * dot(F, n), F[1] - n[1] * dot(F, n), F[2] - n[2] * dot(F, n)]), Rw = cross(Fw, n), cs = Math.cos(dl), sn = Math.sin(dl); const h = dt / SUB, dir = wheels.map((q): [V3, V3] => q.front ? [[Fw[0] * cs + Rw[0] * sn, Fw[1] * cs + Rw[1] * sn, Fw[2] * cs + Rw[2] * sn], [Rw[0] * cs - Fw[0] * sn, Rw[1] * cs - Fw[1] * sn, Rw[2] * cs - Fw[2] * sn]] : [Fw, Rw]);
    const vl = wheels.map((_, a) => dot(vc[a], dir[a][0])), vs = wheels.map((_, a) => dot(vc[a], dir[a][1])); const geared = this.shift > 0 || slipping || stopP > .3 ? 0 : s.inertia * ratio * ratio / (nf > .02 && nf < .98 ? 4 : 2);
    const cap = wheels.map((q) => { const ax = q.front ? 0 : 1, water = this.wet * (.125 + .0011 * Math.max(0, sp - 22)); return q.cap = s.mu[ax] * (1 - .10 * (q.load / q.rest - 1)) * (1 - water) * (1 - q.soft * (.36 + .10 * this.wet) * (.35 + .65 * sm(3, 13, sp))) * q.load; }); for (const q of wheels) { q.fx = 0; q.fy = 0; }
    for (let k = 0; k < SUB; k++) {
      for (let a = 0; a < 4; a++) {
        const q = wheels[a], ax = q.front ? 0 : 1, driven = q.front ? nf : 1 - nf, In = this.hub + (driven > .02 ? Math.max(geared, slipping ? 3.5 : 0) : 0), V = Math.abs(vl[a]), run = q.om * q.r - vl[a], pa = s.peakA[ax] * (1 - .12 * this.wet) * (1 + q.soft * 1.1), pk = s.peakK * (1 + q.soft * 1.4); let fx = 0, fy = 0;
        if (q.load > 0) {
          // the tread winds up over a short roll before it pushes back; near standstill it is damped and cannot wind past its grip, or the wheel would rock instead of pull
          q.ks = clamp((q.ks + h * run / .13) / (1 + h * V / .13), -4, 4); q.ta = clamp((q.ta - h * vs[a] / .30) / (1 + h * V / .30), -1.6, 1.6); const slow = Math.max(0, 1 - V / 5), still = slow * .10, wk = 2.2 * pk + (1 - slow) * 4, wa = 2.2 * pa + (1 - slow) * 1.6; q.ks = clamp(q.ks, -wk, wk); q.ta = clamp(q.ta, -wa, wa); const kx = (q.ks + run * still) / pk, ky = (q.ta - vs[a] * still) / pa, sl = Math.hypot(kx, ky); q.slip = sl; const f = sl > 1e-6 ? cap[a] * curve(sl) / sl : 0; fx = f * kx; fy = f * ky;
        } else { q.slip = 0; q.ks = q.ta = 0; }
        q.fx += fx / SUB; q.fy += fy / SUB; q.om += h * (Tw * driven / 2 - fx * q.r) / In; const b = h * Tb[a] / In; q.om = Math.abs(q.om) <= b ? 0 : q.om - Math.sign(q.om) * b;
      }
      const share = (a: number, b: number, most2: number) => { const p = wheels[a], q = wheels[b], In = this.hub + geared, d = (p.om - q.om) / 2, x = clamp(d * .6, -most2 * h / In, most2 * h / In); p.om -= x; q.om += x; }; const lk = s.lsd[0] + s.lsd[1] * Math.abs(Tw); if (nf < .98) share(2, 3, lk); if (nf > .02) { share(0, 1, lk * .35); const fa = (wheels[0].om + wheels[1].om) / 2, ra = (wheels[2].om + wheels[3].om) / 2, x = clamp((fa - ra) * .3, -s.centre * h / (this.hub + geared), s.centre * h / (this.hub + geared)); wheels[0].om -= x; wheels[1].om -= x; wheels[2].om += x; wheels[3].om += x; }
    }
    for (let a = 0; a < 4; a++) { const q = wheels[a], [f, r] = dir[a]; q.ang += q.om * dt; if (q.load <= 0) continue; const roll = q.load * (.012 + q.soft * (.035 + .045 * sm(3, 13, sp) + .0008 * sp)) * clamp(vl[a] * 1.5, -1, 1), X = q.fx - roll, Y = q.fy - q.soft * q.load * .10 * clamp(vs[a] * .6, -1, 1); push(C[a], [f[0] * X + r[0] * Y, f[1] * X + r[1] * Y, f[2] * X + r[2] * Y]); }
    this.slipF = Math.max(wheels[0].load > 0 ? wheels[0].slip : 0, wheels[1].load > 0 ? wheels[1].slip : 0) * .115; this.slipR = Math.max(wheels[2].load > 0 ? wheels[2].slip : 0, wheels[3].load > 0 ? wheels[3].slip : 0) * .115; if (sp < 1.5 && this.thrA < .1) this.slipF = this.slipR = 0;
    // ---- air
    const qd = .5 * RHO * sp; push([cg[0] + U[0] * .06, cg[1] + U[1] * .06, cg[2] + U[2] * .06], [-v[0] * qd * s.cda, -v[1] * qd * s.cda * 2.5, -v[2] * qd * s.cda]); for (const a of [0, 1]) { const z = wheels[a * 2].z, f = .5 * RHO * u * u * s.cl[a]; push([this.x + F[0] * z, this.y + F[1] * z, this.z + F[2] * z], [U[0] * f, U[1] * f, U[2] * f]); }
    // ---- shell on ground: sills, nose, tail, and the roof if it comes to that
    if (this.air > 0 || U[1] < .93 || down < 3) for (const [x, y, z] of [[.8, .13, s.len / 2 - .15], [-.8, .13, s.len / 2 - .15], [.8, .17, -s.len / 2 + .15], [-.8, .17, -s.len / 2 + .15], [.93, .55, .9], [-.93, .55, .9], [.93, .55, -1], [-.93, .55, -1], [.52, 1.24, .1], [-.52, 1.24, .1], [.5, 1.15, -.8], [-.5, 1.15, -.8]] as V3[]) { const p: V3 = [this.x + L[0] * x + U[0] * y + F[0] * z, this.y + L[1] * x + U[1] * y + F[1] * z, this.z + L[2] * x + U[2] * y + F[2] * z], pen = W.height(p[0], p[2]) - p[1]; if (pen <= 0) continue; const vp = at(p), N = clamp(pen * 2.2e5 - vp[1] * 9e3, 0, m * G * 5), t = Math.hypot(vp[0], vp[2]) || 1, fr = Math.min(.55 * N, t * m * .25 / dt * .2); push(p, [-vp[0] / t * fr, N, -vp[2] / t * fr]); if (t > 4) { this.scrape = Math.max(this.scrape, Math.min(1, t / 25)); this.scrapeAt = [p[0], p[1] + .05, p[2]]; } if (vp[1] < -3) this.impact = Math.max(this.impact, clamp(-vp[1] / 12, 0, 1)); }
    // ---- move
    const f = 1 / m; const a0: V3 = [Ft[0] * f, Ft[1] * f, Ft[2] * f]; this.vx += a0[0] * dt; this.vy += a0[1] * dt; this.vz += a0[2] * dt; const al = dot(T, L) / this.I[0], au = dot(T, U) / this.I[1], af = dot(T, F) / this.I[2], kd = 1 - dt * .25; for (let k = 0; k < 3; k++) w[k] = (w[k] + (L[k] * al + U[k] * au + F[k] * af) * dt) * kd; const wm = Math.hypot(w[0], w[1], w[2]); if (wm > 9) for (let k = 0; k < 3; k++) w[k] *= 9 / wm;
    const turn = (a: V3): V3 => { const q = cross(w, a); return [a[0] + q[0] * dt, a[1] + q[1] * dt, a[2] + q[2] * dt]; }; cg[0] += this.vx * dt; cg[1] += this.vy * dt; cg[2] += this.vz * dt; this.F = unit(turn(F)); this.U = turn(U); const du = dot(this.U, this.F); this.U = unit([this.U[0] - this.F[0] * du, this.U[1] - this.F[1] * du, this.U[2] - this.F[2] * du]); this.L = cross(this.U, this.F);
    this.seat(cg); const sm2 = Math.min(1, dt * 30), aF = a0[0] * F[0] + (a0[1] + (down ? G : 0)) * F[1] + a0[2] * F[2] - (down ? G * F[1] : 0), aL = a0[0] * L[0] + a0[1] * L[1] + a0[2] * L[2]; this.ax += (aF - this.ax) * sm2; this.ay += (-aL - this.ay) * sm2; this.thr = this.thrA; this.brk = back ? 0 : stopP;
    const gs = Math.min(1, dt * (down > 2 ? 14 : 1.5)); for (let k = 0; k < 3; k++) this.up[k] += (n[k] - this.up[k]) * gs; this.pitch = clamp(-(this.F[0] * this.up[0] + this.F[1] * this.up[1] + this.F[2] * this.up[2]), -.6, .6); this.roll = clamp(this.L[0] * this.up[0] + this.L[1] * this.up[1] + this.L[2] * this.up[2], -.9, .9); this.flipped = this.U[1] < .35 && sp < 4 ? this.flipped + dt : 0;
    this.impact *= Math.exp(-dt * 6); this.scrape *= Math.exp(-dt * 14); this.rails();
  }
  /** the origin follows the centre of mass */
  private seat(cg: V3) { const { L, U, F, c } = this; this.x = cg[0] - L[0] * c[0] - U[0] * c[1] - F[0] * c[2]; this.y = cg[1] - L[1] * c[0] - U[1] * c[1] - F[1] * c[2]; this.z = cg[2] - L[2] * c[0] - U[2] * c[1] - F[2] * c[2]; this.yaw = Math.atan2(F[0], F[2]); this.r = dot(this.w, U); }

  /** a blow at a point: n points away from whatever was hit; vo is that thing's own speed along n. The car takes it as momentum and as spin, and rubs along with friction */
  private blow(px: number, pz: number, nx: number, nz: number, vo: number, e: number, mu: number, other: number) {
    const { c, U, F, L, w } = this, m = this.spec.mass, Iy = this.I[1], rx = px - (this.x + L[0] * c[0] + U[0] * c[1] + F[0] * c[2]), rz = pz - (this.z + L[2] * c[0] + U[2] * c[1] + F[2] * c[2]); const ux = this.vx + w[1] * rz, uz = this.vz - w[1] * rx, vn = ux * nx + uz * nz - vo; if (vn >= 0) return 0;
    const rn = rz * nx - rx * nz, j = -(1 + e) * vn / (1 / m + rn * rn / Iy + other); const tx = -nz, tz = nx, vt = ux * tx + uz * tz, rt = rz * tx - rx * tz, jt = clamp(-vt / (1 / m + rt * rt / Iy + other), -mu * j, mu * j); this.vx += (nx * j + tx * jt) / m; this.vz += (nz * j + tz * jt) / m; w[1] += (rn * j + rt * jt) / Iy; const lean = clamp(j / m * .06, 0, .5); w[0] += nz * lean; w[2] -= nx * lean; this.r = dot(w, U); this.impact = Math.max(this.impact, Math.min(1, -vn / 12)); return -vn;
  }
  private rails() {
    const h = this.world.near(this.x, this.z, 12); if (!h) return; const r = h.road, { L, F } = this, hl = this.spec.len / 2 - .06;
    for (const sg of [-1, 1]) {
      const flag = sg < 0 ? r.railL : r.railR; if (!flag[h.i] || this.y > h.y + 1.1) continue; const nx = -h.tz * sg, nz = h.tx * sg, lim = ROAD_W + .60; let worst = 0; const hits: [number, number, number][] = [];
      for (const [x, z] of [[.9, hl], [-.9, hl], [.92, 0], [-.92, 0], [.9, -hl], [-.9, -hl]]) { const ox = L[0] * x + F[0] * z, oz = L[2] * x + F[2] * z, pen = h.d * sg + ox * nx + oz * nz - lim; if (pen > 0 && pen < 2.4) { hits.push([this.x + ox, this.z + oz, pen]); worst = Math.max(worst, pen); } } if (!hits.length) continue;
      hits.sort((a, b) => b[2] - a[2]); this.x -= nx * worst; this.z -= nz * worst; for (const [px, pz] of hits.slice(0, 2)) this.blow(px - nx * worst, pz - nz * worst, -nx, -nz, 0, .12, .22, 0); const al = Math.abs(this.vx * h.tx + this.vz * h.tz); this.scrape = Math.max(this.scrape, Math.min(1, al / 25)); this.scrapeAt = [hits[0][0], this.y + .5, hits[0][1]];
    }
  }
  /** a shove from something solid (or, with share .5, from another car): the normal points away from it */
  hitBy(nx: number, nz: number, pen: number, vrel: number, px: number, pz: number, e = .3, share = 1) { this.x += nx * pen; this.z += nz * pen; const mine = this.vx * nx + this.vz * nz; this.blow(px, pz, nx, nz, mine - vrel, e, share < 1 ? .25 : .45, share < 1 ? 1 / this.spec.mass : 0); }
}

const NA = [.40, .62, .76, .86, .94, 1, 1, .97, .90, .78], TURBO = [.35, .60, .90, 1, 1, 1, .99, .96, .88, .74];
export const SPECS: Record<string, Spec> = {
  // rear engine, four driven: it squats, digs in and goes
  corvara: { mass: 1560, hp: 572, top: 90, grip: 1.20, redline: 7200, nm: 700, curve: TURBO, turbo: .42, lag: .28, inertia: .16, gears: [3.95, 2.45, 1.72, 1.32, 1.05, .86, .73, .62], final: 3.45, reverse: 3.4, shift: .07, front: .30, lsd: [70, .28], centre: 420, wb: 2.4704, ax: -.0437, track: [.775, .772], wr: [.3373, .3373], nose: .40, h: .455, len: 4.5, hz: [2.0, 2.15], zeta: .42, arb: [21000, 14000], mu: [1.25, 1.30], peakA: [.118, .102], peakK: .11, cda: .66, cl: [-.10, -.28], brake: 1.45, bias: .60, steer: .60 },
  // light, narrow in its ways, everything through the back wheels
  kaido: { mass: 1240, hp: 430, top: 78, grip: 1.09, redline: 7800, nm: 470, curve: NA, turbo: 0, lag: .1, inertia: .13, gears: [3.4, 2.15, 1.55, 1.2, .97, .80], final: 3.9, reverse: 3.4, shift: .11, front: 0, lsd: [110, .42], centre: 0, wb: 2.3345, ax: -.1054, track: [.756, .757], wr: [.3284, .3284], nose: .53, h: .47, len: 4.36, hz: [1.65, 1.7], zeta: .36, arb: [15000, 8000], mu: [1.12, 1.17], peakA: [.135, .112], peakK: .13, cda: .70, cl: [.02, -.10], brake: 1.25, bias: .64, steer: .66 },
  // long, heavy, soft in the first inch: it takes a set and then holds it
  brenner: { mass: 1860, hp: 625, top: 86, grip: 1.14, redline: 6900, nm: 820, curve: TURBO, turbo: .45, lag: .34, inertia: .22, gears: [3.9, 2.45, 1.72, 1.32, 1.04, .85, .70, .60], final: 3.15, reverse: 3.4, shift: .09, front: 0, lsd: [90, .32], centre: 0, wb: 2.7903, ax: .0215, track: [.833, .846], wr: [.3266, .3266], nose: .51, h: .50, len: 4.74, hz: [1.6, 1.65], zeta: .38, arb: [24000, 13000], mu: [1.17, 1.25], peakA: [.125, .104], peakK: .115, cda: .72, cl: [-.02, -.16], brake: 1.35, bias: .62, steer: .60 },
  // engine amidships, wing, slick manners until they run out
  falco: { mass: 1390, hp: 640, top: 96, grip: 1.30, redline: 8600, nm: 640, curve: NA, turbo: 0, lag: .1, inertia: .12, gears: [3.6, 2.35, 1.72, 1.34, 1.08, .90, .76], final: 3.85, reverse: 3.4, shift: .05, front: 0, lsd: [90, .36], centre: 0, wb: 2.5523, ax: -.096, track: [.776, .879], wr: [.3378, .3545], nose: .42, h: .40, len: 4.46, hz: [2.5, 2.65], zeta: .46, arb: [26000, 18000], mu: [1.33, 1.44], peakA: [.105, .098], peakK: .10, cda: .72, cl: [-.45, -.85], brake: 1.65, bias: .57, steer: .56 },
};
