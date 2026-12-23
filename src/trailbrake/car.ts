/**
 * One car, simulated 400 times a second the way Assetto Corsa builds one: a rigid body on four unsprung corners (spring, bump/rebound damper,
 * bump stop, anti-roll bar, roll-centre and anti-dive links), brush-type tyres (load sensitivity, combined slip, falloff past the peak, relaxation
 * length, camber thrust, heat and wear), and an engine, clutch, gearbox and limited-slip differential solved as real spinning masses.
 * Body axes: x right, y up, z back (the car points to -z). SI units throughout.
 */
import type { Spec, Tyre } from './specs.ts'
import { Track, hit, GRASS, KERB, type Hit } from './track.ts'
const G = 9.81, RHO = 1.2
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export interface Wheel { x: number; z: number; R: number; W: number; m: number; I: number; y: number; vy: number; w: number; spin: number; sa: number; sr: number; steer: number; load: number; fx: number; fy: number; rho: number; slip: number; temp: number; core: number; wear: number; h: Hit; px: number; py: number; pz: number; on: boolean; comp: number; brakeT: number; k0: number; free: number; kind: number }
export class Car {
  s: Spec; tr: Track; p = [0, 0, 0]; q = [0, 0, 0, 1]; v = [0, 0, 0]; o = [0, 0, 0]; m = new Float64Array(9)
  w: Wheel[] = []; m0: number; I: [number, number, number]; fuel = 25
  thr = 0; brk = 0; steer = 0; hand = 0; clutch = 1; gear = 1; want = 1; shiftT = 0; auto = true; rpmW: number; drs = false; tcOn = true; absOn = true; tcCut = 0; absT = 0; escT = 0; boost = 0; cut = 0; limiter = 0
  s0 = 0; t0 = 0; idx = -1; lap = 0; time = 0; best = 0; last = 0; prog = 0; valid = true; off = 0; wake = 1; ax = 0; ay = 0; bump = 0; hitV = 0; hitAt = [0, 0, 0]; scrape = 0; blip = 0; revT = 0; started = false; upT = 0; wrong = 0; bodyH = hit(); aero = 0; whine = 0; speed = 0; col: number[][]; tmax: number
  constructor(s: Spec, tr: Track) {
    this.s = s; this.tr = tr; this.m0 = s.mass; this.tmax = Math.max(...s.torque.map((t) => t[1])); this.I = s.inertia; this.rpmW = (s.idle * Math.PI) / 30
    const zf = -s.wb * (1 - s.front), zr = s.wb * s.front
    for (let i = 0; i < 4; i++) { const f = i < 2, R = f ? s.rf : s.rr, m = f ? s.unf : s.unr, load = (s.mass * G * (f ? s.front : 1 - s.front)) / 2, sp = (load - m * G) / (f ? s.kf : s.kr)
      this.w.push({ x: ((i & 1 ? 1 : -1) * (f ? s.tf : s.tr)) / 2, z: f ? zf : zr, R, W: f ? s.wf : s.wr, m, I: .5 * m * .62 * R * R * 1.35, y: 0, vy: 0, w: 0, spin: 0, sa: 0, sr: 0, steer: 0, load, fx: 0, fy: 0, rho: 0, slip: 0, temp: 72, core: 72, wear: 0, h: hit(), px: 0, py: 0, pz: 0, on: true, comp: 0, brakeT: 0, k0: load / (f ? s.tyre.kz : (s.tyreR?.kz ?? s.tyre.kz)), free: sp, kind: 0 }) }
    const L = s.len / 2, W = s.wid / 2, b = -s.cg + .13, tp = s.hgt - s.cg, mid = (zf + zr) / 2; this.col = [[-W, b, mid - L], [W, b, mid - L], [-W, b, mid + L], [W, b, mid + L], [-W * .72, tp, mid - .1], [W * .72, tp, mid - .1], [-W * .72, tp, mid + .8], [W * .72, tp, mid + .8], [-W, 0, mid - L * .8], [W, 0, mid - L * .8], [-W, 0, mid + L * .9], [W, 0, mid + L * .9]]
  }
  tyre(i: number): Tyre { return i < 2 ? this.s.tyre : this.ty2 ?? (this.ty2 = { ...this.s.tyre, ...this.s.tyreR }) } private ty2?: Tyre
  mat() { const [x, y, z, w] = this.q, m = this.m; m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - w * z); m[2] = 2 * (x * z + w * y); m[3] = 2 * (x * y + w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - w * x); m[6] = 2 * (x * z - w * y); m[7] = 2 * (y * z + w * x); m[8] = 1 - 2 * (x * x + y * y) }
  place(s: number, t: number, v = 0) {
    const T = this.tr, n = T.n; s = ((s % n) + n) % n; const i = s | 0, a = s - i, x = T.x[i] + T.tx[i] * a - T.tz[i] * t, z = T.z[i] + T.tz[i] * a + T.tx[i] * t; this.idx = i; this.bodyH.i = i
    this.put(x, z, Math.atan2(-T.tx[i], -T.tz[i]), v)
  }
  put(x: number, z: number, yaw: number, v = 0) {
    const T = this.tr, fx = -Math.sin(yaw), fz = -Math.cos(yaw); T.probe(x, z, this.bodyH); const h = this.bodyH; this.p = [x, h.y + this.s.cg, z]
    const f = [fx, 0, fz], d = f[0] * h.nx + f[2] * h.nz; const b = [-(f[0] - h.nx * d), h.ny * d, -(f[2] - h.nz * d)]; const l = Math.hypot(b[0], b[1], b[2]); b[0] /= l; b[1] /= l; b[2] /= l; const u = [h.nx, h.ny, h.nz], r = [u[1] * b[2] - u[2] * b[1], u[2] * b[0] - u[0] * b[2], u[0] * b[1] - u[1] * b[0]]
    this.q = fromAxes(r, u, b); this.v = [-b[0] * v, -b[1] * v, -b[2] * v]; this.o = [0, 0, 0]; this.gear = v > 5 ? 3 : 1; this.want = this.gear; this.shiftT = 0; for (const w of this.w) { w.y = 0; w.vy = 0; w.w = v / w.R; w.sa = w.sr = 0; w.h.i = h.i } this.mat(); if (v < 1) this.rpmW = (this.s.idle * Math.PI) / 30
  }
  power(rpm: number) { const T = this.s.torque; if (rpm <= T[0][0]) return 0; for (let i = 1; i < T.length; i++) if (rpm < T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + ((b[1] - a[1]) * (rpm - a[0])) / (b[0] - a[0]) } return 0 }
  get rpm() { return (this.rpmW * 30) / Math.PI }
  ratio(g = this.gear) { return g > 0 ? this.s.gears[g - 1] * this.s.final : g < 0 ? -this.s.rev * this.s.final : 0 }
  shift(d: number) { const g = clamp(this.want + d, -1, this.s.gears.length); if (g === this.want || this.shiftT > 0) return; if (d < 0 && g > 0) { const r = (Math.abs(this.driveW()) * this.ratio(g) * 30) / Math.PI; if (r > this.s.limit * 1.03) return } if (g < 0 && this.speed > 3) return; this.want = g; this.shiftT = this.s.shiftT; this.blip = d < 0 ? 1 : 0 }
  driveW() { const w = this.w, f = (w[0].w + w[1].w) / 2, r = (w[2].w + w[3].w) / 2; return this.s.drive === 'A' ? f * this.s.split! + r * (1 - this.s.split!) : r }
  box(dt: number) {   // automatic gearbox
    if (this.shiftT > 0) { this.shiftT -= dt; if (this.shiftT <= 0) this.gear = this.want; return }
    if (!this.auto || this.want < 1) return; const s = this.s, g = this.gear, rw = this.driveW(), r = (rw * this.ratio() * 30) / Math.PI; this.upT -= dt
    const slip = Math.max(this.w[2].sr, this.w[3].sr) > .25 && this.speed < 25
    if (g < s.gears.length && r > s.shift * (this.thr > .55 || this.thr < .05 || this.brk > .05 ? 1 : .88) && !slip && this.upT <= 0) { this.shift(1); this.upT = .35 }
    else if (g > 1) { const lo = (rw * this.ratio(g - 1) * 30) / Math.PI; if (lo < s.shift * (this.brk > .1 ? .86 : this.thr > .9 ? .80 : .55) && this.upT <= .1) { this.shift(-1); this.upT = this.brk > .1 ? .12 : .5 } }
  }
  step(dt: number) {
    const s = this.s, m = this.m, p = this.p, v = this.v, o = this.o, W = this.w, T = this.tr; this.mat()
    const M = s.mass + this.fuel - 25, sp = (this.speed = Math.hypot(v[0], v[1], v[2])); let Fx = 0, Fy = -M * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0   // world force, body torque
    const lvx = m[0] * v[0] + m[3] * v[1] + m[6] * v[2], lvy = m[1] * v[0] + m[4] * v[1] + m[7] * v[2], lvz = m[2] * v[0] + m[5] * v[1] + m[8] * v[2]
    const at = (x: number, y: number, z: number, fx: number, fy: number, fz: number) => { Fx += fx; Fy += fy; Fz += fz; const a = m[0] * fx + m[3] * fy + m[6] * fz, b = m[1] * fx + m[4] * fy + m[7] * fz, c = m[2] * fx + m[5] * fy + m[8] * fz; Tx += y * c - z * b; Ty += z * a - x * c; Tz += x * b - y * a }
    const loc = (x: number, y: number, z: number, a: number, b: number, c: number) => at(x, y, z, m[0] * a + m[1] * b + m[2] * c, m[3] * a + m[4] * b + m[5] * c, m[6] * a + m[7] * b + m[8] * c)
    // air
    const fwd = -lvz, q = .5 * RHO * sp * sp, qf = .5 * RHO * fwd * Math.abs(fwd) * this.wake, open = this.drs && s.drs ? 1 : 0; const rake = clamp(1 - Math.abs(Math.atan2(lvx, Math.abs(fwd) + 1)) * 1.1, .3, 1)
    if (sp > .5) { const d = (q * this.wake * (s.cda - open * (s.drs?.[0] ?? 0))) / sp; at(0, 0, 0, -v[0] * d, -v[1] * d, -v[2] * d); loc(0, .05, .25, -.5 * RHO * lvx * Math.abs(lvx) * 2.1, 0, 0) }
    const df = Math.max(0, qf) * rake; this.aero = df * (s.clf + s.clr); loc(0, 0, W[0].z, 0, -df * s.clf, 0); loc(0, 0, W[2].z, 0, -df * (s.clr - open * (s.drs?.[1] ?? 0)), 0)
    // steering, with a little Ackermann and static toe
    const lock = (s.lock * Math.PI) / 180, st = this.steer * lock; for (let i = 0; i < 2; i++) W[i].steer = st * (1 + (i ? 1 : -1) * Math.sign(st) * -.05 * Math.abs(this.steer)); W[2].steer = (s.toer * Math.PI) / 180 * -1; W[3].steer = -W[2].steer
    // engine
    const rpm = this.rpm; let th = this.thr; if (this.shiftT > 0) th = this.blip ? .55 : 0; if (rpm < s.idle) th = Math.max(th, clamp((s.idle - rpm) / 250 + .12, 0, .6)); else if (rpm < s.idle * 1.15) th = Math.max(th, .1)
    if (rpm > s.limit) this.limiter = .035; if (this.limiter > 0) { this.limiter -= dt; th = 0 }
    this.absT = 0; this.escT = 0; let tcut = 1; if (s.tc && this.tcOn && sp > 2 && this.gear > 0) { const k = Math.max(W[2].sr, W[3].sr, s.drive === 'A' ? Math.max(W[0].sr, W[1].sr) : 0), lat = Math.min(1, Math.abs(W[2].sa) / .14); const lim = s.tc * (1 - .45 * lat); if (k > lim) tcut = clamp(1 - (k - lim) * 9, .08, 1); if (s.esc) { const x = (Math.abs(W[2].sa) + Math.abs(W[3].sa)) / 2 - (s.tyre.peak * Math.PI) / 180 * s.esc; if (x > 0) tcut = Math.min(tcut, clamp(1 - x * 9, .1, 1)) } } this.tcCut += (tcut - this.tcCut) * Math.min(1, dt * 60); th *= this.tcCut
    if (s.turbo) { const tg = th * clamp((rpm - s.turbo[1] * .45) / (s.turbo[1] * .55), 0, 1); this.boost += (tg - this.boost) * Math.min(1, dt / (tg > this.boost ? s.turbo[0] : .15)) }
    const tq = this.power(rpm) * (s.turbo ? .62 + .38 * this.boost : 1), drag = s.brakeT * (.35 + .65 * (rpm / s.limit)), Te = (tq + drag) * th - drag
    // wheels
    const ex = [0, 0, 0, 0], ks = [s.kf, s.kf, s.kr, s.kr]; let grass = 0
    for (let i = 0; i < 4; i++) {
      const w = W[i], ty = this.tyre(i), f = i < 2, hy = w.y - s.cg + w.R - w.k0 * 1; // hub height in body axes; y > 0 is bump
      const wx = p[0] + m[0] * w.x + m[1] * hy + m[2] * w.z, wy = p[1] + m[3] * w.x + m[4] * hy + m[5] * w.z, wz = p[2] + m[6] * w.x + m[7] * hy + m[8] * w.z
      T.probe(wx, wz, w.h); const h = w.h, gap = (wy - h.y) * h.ny - w.R; w.px = wx; w.py = wy; w.pz = wz
      // velocity of the contact point
      const cy = hy - w.R, rvx = o[1] * w.z - o[2] * cy, rvy = o[2] * w.x - o[0] * w.z, rvz = o[0] * cy - o[1] * w.x, bx = lvx + rvx, by = lvy + rvy, bz = lvz + rvz
      const Vx = m[0] * bx + m[1] * by + m[2] * bz, Vy = m[3] * bx + m[4] * by + m[5] * bz, Vz = m[6] * bx + m[7] * by + m[8] * bz
      let N = 0; if (gap < 0) { const vn = Vx * h.nx + (Vy + w.vy * m[4]) * h.ny + Vz * h.nz; N = Math.max(0, -gap * ty.kz - vn * 420) } if (N > 6 * w.load + 4000) N = 6 * w.load + 4000
      w.on = N > 0; w.kind = h.kind; if (h.kind === GRASS) grass++
      // wheel directions on the ground
      const cs = Math.cos(w.steer), sn = Math.sin(w.steer), lx = sn, lz = -cs; let fxw = m[0] * lx + m[2] * lz, fyw = m[3] * lx + m[5] * lz, fzw = m[6] * lx + m[8] * lz; const dn = fxw * h.nx + fyw * h.ny + fzw * h.nz; fxw -= dn * h.nx; fyw -= dn * h.ny; fzw -= dn * h.nz; const L = 1 / Math.hypot(fxw, fyw, fzw); fxw *= L; fyw *= L; fzw *= L
      const sx = fyw * h.nz - fzw * h.ny, sy = fzw * h.nx - fxw * h.nz, sz = fxw * h.ny - fyw * h.nx   // to the right
      const vl = Vx * fxw + Vy * fyw + Vz * fzw, vs = Vx * sx + Vy * sy + Vz * sz, re = w.R - Math.min(.02, N / ty.kz) * .4, a = Math.abs(vl), rl = ty.relax * (1 + .4 * (N / ty.fz0 - 1))
      // the tread bends before it slides: slip follows after a relaxation length (and holds the car still when parked)
      const rk = Math.max(.05, rl * .55); w.sr = clamp((w.sr + (dt * (w.w * re - vl)) / rk) / (1 + (dt * a) / rk), -4, 4); w.sa = clamp((w.sa + (dt * vs) / rl) / (1 + (dt * a) / rl), -4, 4)
      const n = N / ty.fz0, ls = n > .02 ? Math.pow(n, ty.ls - 1) : 1.5, tf = 1 - .16 * Math.min(1, ((w.core - ty.hot) / ty.range) ** 2), gr = h.grip * tf * (1 - .1 * w.wear) * Math.min(ls, 1.35), Dx = ty.dx * gr * N, Dy = ty.dy * gr * N
      const loose = h.kind === GRASS ? 2.2 : 1, al = Math.tan((ty.peak * Math.PI) / 180) * loose * (.88 + .12 * n), kl = ty.kpeak * loose * (.9 + .1 * n)
      const cam = ((f ? s.camf : s.camr) * Math.PI) / 180 * (i & 1 ? 1 : -1), lean = Math.asin(clamp(m[3] * h.ny + m[0] * h.nx + m[6] * h.nz, -1, 1)), inc = cam + lean * -1 + (w.y * (i & 1 ? -1 : 1)) * .55
      const u = w.sa / al - clamp(inc * 2.2, -.35, .35) * (N > 0 ? .5 : 0), k = w.sr / kl, rho = Math.hypot(u, k), g = rho < 1 ? rho * (3 - 3 * rho + rho * rho) : ty.fall + (1 - ty.fall) * Math.exp(-(rho - 1) * ty.fallv)
      let Fl = 0, Fs = 0; if (rho > 1e-6) { Fl = (Dx * g * k) / rho; Fs = (-Dy * g * u) / rho } const cl = 1 - Math.min(1, a / 3); Fs -= cl * vs * Math.min(1, N / 1000) * 900; Fl += cl * (w.w * re - vl) * Math.min(1, N / 1000) * 260
      const roll = N * (.012 + (h.kind === GRASS ? .055 : 0)) * clamp(vl, -1, 1); w.fx = Fl; w.fy = Fs; w.rho = rho; w.slip = Math.hypot(w.w * re - vl, vs) * (N > 200 ? 1 : 0)
      ex[i] = -Fl * re - Math.abs(w.w) * .02 * Math.sign(w.w)
      const gx = fxw * (Fl - roll) + sx * Fs, gy = fyw * (Fl - roll) + sy * Fs, gz = fzw * (Fl - roll) + sz * Fs; at(w.x, cy + (w.R - re), w.z, gx, gy, gz)
      // the ground's push goes through the wheel to the springs; the links carry part of the roll and dive
      const tk = (f ? s.tf : s.tr) / 2, rc = f ? s.rcf : s.rcr, jack = (-Fs * rc * Math.sign(w.x)) / tk + (f ? 1 : 1) * Fl * s.anti * .25 * (f ? -1 : 1) * (Fl < 0 ? 1 : f ? 0 : 1)
      const o2 = W[i ^ 1], K = ks[i], rate = w.vy, c = f ? s.cf : s.cr; let Fsus = K * (w.free + w.y) + (rate > 0 ? c[0] : c[1]) * clamp(rate, -.25, .25) + (rate > .25 ? c[0] * .5 * (rate - .25) : rate < -.25 ? c[1] * .5 * (rate + .25) : 0) + (f ? s.arbf : s.arbr) * (w.y - o2.y)
      const mx = s.travel; if (w.y > mx * .6) Fsus += (w.y - mx * .6) ** 2 * K * 45; if (Fsus < 0 && w.y < -w.free) Fsus = Math.max(Fsus, -1500); w.comp = Fsus
      const Nl = N * (h.nx * m[1] + h.ny * m[4] + h.nz * m[7]), acc = (Nl - Fsus - jack - w.m * G * m[4]) / w.m; w.vy += acc * dt; w.y += w.vy * dt; if (w.y > mx) { w.y = mx; if (w.vy > 0) w.vy = 0 } if (w.y < -mx) { w.y = -mx; if (w.vy < 0) w.vy = 0 }
      const up = w.y >= mx ? Math.max(Fsus + jack, Nl) : Fsus + jack; loc(w.x, 0, w.z, 0, up + w.m * G * m[4], 0)   // (the hub's weight is already in the car's)
      const tl = N * (h.nx * m[0] + h.ny * m[3] + h.nz * m[6]), tz = N * (h.nx * m[2] + h.ny * m[5] + h.nz * m[8]); loc(w.x, cy, w.z, tl, 0, tz)
      Ty += -Fs * .0; // heat
      const heat = (Math.abs(Fl * (w.w * re - vl)) + Math.abs(Fs * vs)) * 1; w.temp += dt * (heat * .0011 - (w.temp - w.core) * .9 - (w.temp - 25) * (.012 + .0011 * a)); w.core += dt * ((w.temp - w.core) * .055 + N * a * 9e-7 - (w.core - 25) * .0045); w.wear = Math.min(1, w.wear + heat * dt * 2.2e-9); w.load = N
    }
    // brakes
    // stability control: a slide past the rear tyres' peak is met with the brake of the outer front wheel, and the rears are let go a little
    let es = 0, eo = -1; if (s.esc && this.absOn && sp > 7 && lvz < 0) { const r = (W[2].sa + W[3].sa) / 2, x = Math.abs(r) - (s.tyre.peak * Math.PI) / 180 * s.esc; if (x > 0) { es = Math.min(1, x * 11); eo = r < 0 ? 0 : 1; this.escT = 1 } }
    const bt = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) { const f = i < 2; let b = (this.brk * s.brake * (f ? s.bias : 1 - s.bias)) / 2 * 1.0; if (es) { if (i === eo) b += es * s.brake * s.bias * .45; else b *= 1 - es * (f ? .5 : .8) } const w = W[i]; if (s.abs && this.absOn && sp > 3 && b > 0) { const lim = s.abs * (1 - .35 * Math.min(1, Math.abs(w.sa) / .15)); if (w.sr < -lim) { b *= clamp(1 - (-w.sr - lim) * 14, .05, 1); this.absT = 1 } } if (!f) b += this.hand * s.brake * .42; bt[i] = b }
    // driveline: engine | clutch | gearbox | differential(s) | wheels
    const r = this.shiftT > 0 ? 0 : this.ratio(), dr = [0, 0, 0, 0], sh = s.drive === 'A' ? [s.split! / 2, s.split! / 2, (1 - s.split!) / 2, (1 - s.split!) / 2] : [0, 0, .5, .5]; let Tc = 0
    if (r !== 0) {
      let wd = 0, inv = 0, acc = 0; for (let i = 0; i < 4; i++) { wd += W[i].w * sh[i]; inv += (sh[i] * sh[i]) / W[i].I; acc += (ex[i] / W[i].I) * sh[i] } wd *= r; inv *= r * r; acc *= r
      const bite = this.gear * this.gear === 1 && sp < 14 && wd < s.limit * .05 ? Math.max(s.idle * 1.02, s.limit * .56 * this.thr) : s.idle * .75, cap = (this.thr < .04 && wd < s.idle * .1 ? 0 : 1.9) * this.tmax * this.clutch * clamp((rpm - bite) / (s.idle * .5 + bite * .12), 0, 1); const e2 = 1 / s.Ie
      Tc = clamp((this.rpmW + dt * Te * e2 - wd - dt * acc) / (dt * (e2 + inv)), -cap, cap); this.rpmW += dt * (Te - Tc) * e2; const Td = Tc * r * (Tc > 0 ? .9 : 1.05); for (let i = 0; i < 4; i++) dr[i] = Td * sh[i]
      const lsd = (a: number, b: number, t: number) => { const ramp = s.lsd[2] + Math.abs(t) * (t * r > 0 ? s.lsd[0] : s.lsd[1]), wa = W[a], wb = W[b], d = wa.w - wb.w + dt * ((dr[a] + ex[a]) / wa.I - (dr[b] + ex[b]) / wb.I), x = clamp(d / (dt * (1 / wa.I + 1 / wb.I)), -ramp, ramp); dr[a] -= x; dr[b] += x }
      if (s.drive === 'A') { const d = (W[0].w + W[1].w - W[2].w - W[3].w) / 2, x = clamp(d * 60, -260, 260); dr[0] -= x / 2; dr[1] -= x / 2; dr[2] += x / 2; dr[3] += x / 2; lsd(0, 1, dr[0] + dr[1]) } lsd(2, 3, dr[2] + dr[3])
    } else this.rpmW += (dt * Te) / s.Ie
    this.rpmW = Math.max(this.rpmW, s.idle * .05); this.cut = Tc
    for (let i = 0; i < 4; i++) { const w = W[i]; w.w += (dt * (dr[i] + ex[i])) / w.I; const d = (dt * bt[i]) / w.I; if (Math.abs(w.w) <= d) w.w = 0; else w.w -= d * Math.sign(w.w); w.w = clamp(w.w, -450, 450); w.spin += w.w * dt; w.brakeT = bt[i] }
    // the body touching the ground
    this.bump = 0; this.scrape = 0; const gy = Math.max(W[0].h.y, W[1].h.y, W[2].h.y, W[3].h.y), flat = m[4] > .9 && Math.abs(W[0].h.y - W[3].h.y) < .7 && Math.abs(W[1].h.y - W[2].h.y) < .7; for (const c of this.col) { const wy = p[1] + m[3] * c[0] + m[4] * c[1] + m[5] * c[2], wx = p[0] + m[0] * c[0] + m[1] * c[1] + m[2] * c[2], wz = p[2] + m[6] * c[0] + m[7] * c[1] + m[8] * c[2]; if (flat && wy > gy + .22) continue; if (wy > this.bodyH.y + 1.6 && m[4] > .6) continue; const h = this.bodyH; const g = T.height(wx, wz, h) - wy; if (g > 0) { const [a, b, d] = this.velAt(c); const N = clamp(g * 90e3 - b * 5200, 0, 60e3), vt = Math.hypot(a, d) + .05, mu = .42 * N; at(c[0], c[1], c[2], (-a / vt) * mu, N, (-d / vt) * mu); this.scrape = Math.max(this.scrape, Math.min(1, (N / 9000) * Math.min(1, vt / 6))) } }
    // integrate
    const i1 = this.I; o[0] += (dt * (Tx - (i1[2] - i1[1]) * o[1] * o[2])) / i1[0] * 1; o[1] += (dt * (Ty - (i1[0] - i1[2]) * o[2] * o[0])) / i1[1]; o[2] += (dt * (Tz - (i1[1] - i1[0]) * o[0] * o[1])) / i1[2]
    this.ax += ((m[0] * Fx + m[3] * (Fy + M * G) + m[6] * Fz) / M / G - this.ax) * Math.min(1, dt * 25); this.ay += (-(m[2] * Fx + m[5] * (Fy + M * G) + m[8] * Fz) / M / G - this.ay) * Math.min(1, dt * 25)
    v[0] += (dt * Fx) / M; v[1] += (dt * Fy) / M; v[2] += (dt * Fz) / M; p[0] += dt * v[0]; p[1] += dt * v[1]; p[2] += dt * v[2]
    const Q = this.q, hx = o[0] * dt * .5, hy = o[1] * dt * .5, hz = o[2] * dt * .5, x = Q[0], y = Q[1], z = Q[2], wq = Q[3]; Q[0] = x + wq * hx + y * hz - z * hy; Q[1] = y + wq * hy + z * hx - x * hz; Q[2] = z + wq * hz + x * hy - y * hx; Q[3] = wq - x * hx - y * hy - z * hz; const ql = 1 / Math.hypot(Q[0], Q[1], Q[2], Q[3]); for (let k = 0; k < 4; k++) Q[k] *= ql
    this.barriers(); this.box(dt); this.fuel = Math.max(3, this.fuel - dt * th * s.hp * 4.2e-5)
  }
  velAt(c: number[]): [number, number, number] { const m = this.m, o = this.o, v = this.v, a = o[1] * c[2] - o[2] * c[1], b = o[2] * c[0] - o[0] * c[2], d = o[0] * c[1] - o[1] * c[0]; return [v[0] + m[0] * a + m[1] * b + m[2] * d, v[1] + m[3] * a + m[4] * b + m[5] * d, v[2] + m[6] * a + m[7] * b + m[8] * d] }
  /** a push at a body point, in world axes */
  impulse(c: number[], jx: number, jy: number, jz: number) { const m = this.m, M = this.s.mass; this.v[0] += jx / M; this.v[1] += jy / M; this.v[2] += jz / M; const a = m[0] * jx + m[3] * jy + m[6] * jz, b = m[1] * jx + m[4] * jy + m[7] * jz, d = m[2] * jx + m[5] * jy + m[8] * jz; this.o[0] += (c[1] * d - c[2] * b) / this.I[0]; this.o[1] += (c[2] * a - c[0] * d) / this.I[1]; this.o[2] += (c[0] * b - c[1] * a) / this.I[2] }
  /** how much a push at c along (nx,nz) moves that point */
  eff(c: number[], nx: number, nz: number) { const m = this.m, a = m[0] * nx + m[6] * nz, b = m[1] * nx + m[7] * nz, d = m[2] * nx + m[8] * nz, x = c[1] * d - c[2] * b, y = c[2] * a - c[0] * d, z = c[0] * b - c[1] * a; return 1 / this.s.mass + (x * x) / this.I[0] + (y * y) / this.I[1] + (z * z) / this.I[2] }
  barriers() {
    const T = this.tr, L = T.wallsNear(this.p[0], this.p[2]); if (!L) return; const m = this.m
    for (const id of L) { const w = T.walls[id], side = (this.p[0] - w.ax) * w.nx + (this.p[2] - w.az) * w.nz < 0 ? -1 : 1, nx = w.nx * side, nz = w.nz * side, ex = w.bx - w.ax, ez = w.bz - w.az, l2 = ex * ex + ez * ez
      for (let k = 0; k < 12; k++) { if (k > 3 && k < 8) continue; const c = this.col[k], x = p3(this, c, 0), z = p3(this, c, 2), f = ((x - w.ax) * ex + (z - w.az) * ez) / l2; if (f < -.02 || f > 1.02) continue; const pen = .16 - ((x - w.ax) * nx + (z - w.az) * nz); if (pen <= 0 || pen > 1.4) continue; const y = p3(this, c, 1); if (y > w.y + w.h + .5) continue
        const V = this.velAt(c), vn = V[0] * nx + V[2] * nz; this.p[0] += nx * pen * .35; this.p[2] += nz * pen * .35; if (vn >= 0) continue; const soft = w.k === 't', j = (-vn * (soft ? 1.05 : 1.18)) / this.eff(c, nx, nz), tx = -nz, tz = nx, vt = V[0] * tx + V[2] * tz, jt = clamp(-vt / this.eff(c, tx, tz), -j * (soft ? .5 : .28), j * (soft ? .5 : .28)); this.impulse(c, nx * j + tx * jt, 0, nz * j + tz * jt); if (-vn > this.hitV) { this.hitV = -vn; this.hitAt = [x, y, z] } this.scrape = Math.max(this.scrape, Math.min(1, Math.abs(vt) / 25)) } }
    void m
  }
  /** laps and place on the road, once a frame */
  track(dt: number) {
    const T = this.tr, n = T.n, i = T.locate(this.p[0], this.p[2], this.idx < 0 ? -1 : this.idx), dx = this.p[0] - T.x[i], dz = this.p[2] - T.z[i], s = i + dx * T.tx[i] + dz * T.tz[i]; this.t0 = -dx * T.tz[i] + dz * T.tx[i]; let d = s - this.s0; if (d > n / 2) d -= n; if (d < -n / 2) d += n; const was = this.prog; this.prog += Math.abs(d) < 60 ? d : 0; this.s0 = s; this.idx = i; this.time += dt
    const out = this.w.every((w) => { const k = w.h; return k.t < 0 ? -k.t > T.wL(k.s) + .25 : k.t > T.wR(k.s) + .25 }); if (out) { this.off += dt; if (this.off > .25) this.valid = false } else this.off = 0
    const f = -(this.m[2] * T.tx[i] + this.m[8] * T.tz[i]); this.wrong = f < -.3 && this.speed > 4 ? this.wrong + dt : 0
    if (Math.floor(this.prog / n) > Math.floor(was / n) && this.prog > this.lap * n) { const over = (this.prog - Math.floor(this.prog / n) * n) / Math.max(5, this.speed); this.lap = Math.floor(this.prog / n); if (this.started) { this.last = this.time - over; if (this.valid && (!this.best || this.last < this.best)) this.best = this.last } this.started = true; this.time = over; this.valid = true; return true } return false
  }
}
const p3 = (c: Car, b: number[], k: number) => c.p[k] + c.m[k * 3] * b[0] + c.m[k * 3 + 1] * b[1] + c.m[k * 3 + 2] * b[2]
export function fromAxes(r: number[], u: number[], b: number[]): number[] { const t = r[0] + u[1] + b[2]; let q: number[]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(u[2] - b[1]) / s, (b[0] - r[2]) / s, (r[1] - u[0]) / s, s / 4] } else if (r[0] > u[1] && r[0] > b[2]) { const s = Math.sqrt(1 + r[0] - u[1] - b[2]) * 2; q = [s / 4, (u[0] + r[1]) / s, (b[0] + r[2]) / s, (u[2] - b[1]) / s] } else if (u[1] > b[2]) { const s = Math.sqrt(1 + u[1] - r[0] - b[2]) * 2; q = [(u[0] + r[1]) / s, s / 4, (b[1] + u[2]) / s, (b[0] - r[2]) / s] } else { const s = Math.sqrt(1 + b[2] - r[0] - u[1]) * 2; q = [(b[0] + r[2]) / s, (b[1] + u[2]) / s, s / 4, (r[1] - u[0]) / s] } const l = Math.hypot(...(q as [number, number, number, number])); return q.map((v) => v / l) }
void KERB
