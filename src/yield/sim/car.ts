/** what makes a body a car: springs, steering, engine, gearbox, brakes, and what stops working when it is bent */
import { DT, type Body } from './body.ts'
import type { World } from './world.ts'
import { EV, type CarSpec, type Input } from './types.ts'
const S = (o: Partial<CarSpec>): CarSpec => ({ power: [[700, 90], [1500, 165], [2500, 205], [3800, 222], [5200, 212], [6200, 180], [6900, 120]], idle: 780, red: 6600, gears: [3.6, 2.1, 1.42, 1.06, .84, .68], final: 3.9, reverse: 3.4, mass: 1450, shift: .22, spring: [30e3, 30e3], damp: [2100, 2200], bar: [16e3, 11e3], grip: 1, brake: 5600, bias: .63, steer: 1, cda: .68, lock: .15, split: 0, tyreK: 1, ...o })
export const SPECS: Record<string, CarSpec> = {
  sedan: S({}),
  hatch: S({ power: [[800, 120], [1800, 290], [2600, 360], [4500, 355], [5800, 310], [6900, 220]], red: 6900, gears: [3.4, 2.05, 1.43, 1.08, .86, .70], final: 3.75, spring: [36e3, 34e3], damp: [2700, 2600], bar: [18e3, 20e3], grip: 1.10, cda: .66, lock: .45, split: .42, shift: .12 }),
  pickup: S({ power: [[600, 300], [1400, 480], [2600, 540], [4000, 520], [5200, 430], [5900, 280]], idle: 650, red: 5700, gears: [4.2, 2.6, 1.8, 1.35, 1.0, .77], final: 3.55, spring: [46e3, 44e3], damp: [3600, 3300], bar: [20e3, 7e3], grip: .95, brake: 8200, bias: .58, cda: 1.05, lock: .35, split: .5, tyreK: 1.1 }),
  coupe: S({ power: [[800, 260], [2000, 430], [3500, 540], [5200, 560], [6600, 500], [7400, 380]], red: 7300, gears: [3.0, 2.0, 1.48, 1.15, .92, .74], final: 3.6, spring: [44e3, 46e3], damp: [3300, 3400], bar: [26e3, 18e3], grip: 1.18, brake: 8000, bias: .58, cda: .64, lock: .55, shift: .09 }),
  van: S({ power: [[700, 200], [1500, 360], [2600, 385], [3600, 330], [4400, 200]], idle: 750, red: 4300, gears: [4.1, 2.3, 1.45, 1.0, .78, .64], final: 4.1, spring: [44e3, 50e3], damp: [3000, 3300], bar: [22e3, 9e3], grip: .93, brake: 7600, bias: .6, cda: 1.55, tyreK: 1.15 }),
}
export class Car {
  b: Body; s: CarSpec; in: Input = { throttle: 0, brake: 0, steer: 0, hand: 0, gear: 0 }; live = false; grip: number; rpm = 800; gear = 1; shifting = 0; on = true; steer = 0; speed = 0; temp = 88; coolant = 1; oil = 1; health = 1; fuel = 1; fire = 0; leak = 0; fuelLeak = false; driveOk = true; turbo = 0; lastShift = 0; tc = true; abs = true; g = [0, 0, 0]; private pv = [0, 0, 0]; private axle: number[]; private tieE: number[]; private rest: number[]; torque = 0; power = 1; stall = 0; private joints: Record<string, number>; prevEng: number[] | null = null; strutOff = [false, false, false, false]; springK = 1; ride = 0; cut = 0; reverse = false; /** the rocket, 0..1 */ boost = 0; /** what is left in it */ tank = 1; boomed = false
  constructor(b: Body, id: string) {
    this.b = b; this.s = SPECS[id] ?? SPECS.sedan; this.grip = this.s.grip; b.car = this; this.joints = {}; b.b.jointNames.forEach((n, i) => this.joints[n] = i); this.tieE = [0, 1].map(k => b.b.jointRange[this.joints['tie' + k]][0]); this.rest = this.tieE.map(e => b.b.L[e])
    // what each spring must carry standing still
    const P = b.b.P, M = b.b.M, w = b.wheels; let m = 0, z = 0; for (let i = 0; i < b.n; i++) { if (b.b.def.groups[i].startsWith('hub')) continue; m += M[i]; z += P[i * 3 + 2] * M[i] } z /= m; const zf = w[0].def.c[2], zr = w[2].def.c[2], f = (z - zr) / (zf - zr); this.axle = [f, 1 - f]
    w.forEach((q, k) => { const s = q.def.strut, dy = P[s[1] * 3 + 1] - P[s[0] * 3 + 1]; q.F0 = m * 9.81 * this.axle[k >> 1] / 2 * q.Ld / dy })
  }
  reset() { this.rpm = this.s.idle; this.gear = 1; this.shifting = 0; this.on = true; this.steer = 0; this.temp = 88; this.coolant = this.oil = this.health = this.fuel = 1; this.fire = this.leak = 0; this.fuelLeak = false; this.driveOk = true; this.strutOff = [false, false, false, false]; this.pv = [0, 0, 0]; this.stall = 0; this.turbo = 0; this.cut = 0; this.reverse = false; this.boomed = false; this.tank = 1 }
  step(W: World) {
    const b = this.b, s = this.s, p = b.p, v = b.v, f = b.f, w = b.wheels, q = this.in, X = b.broken, J = this.joints
    // ---- springs, dampers, bars
    for (let k = 0; k < 4; k++) {
      const o = w[k]; if (this.strutOff[k]) continue; const [i, j] = o.def.strut, a = i * 3, c = j * 3, dx = p[a] - p[c], dy = p[a + 1] - p[c + 1], dz = p[a + 2] - p[c + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), r = 1 / (l + 1e-9), x = o.Ld - l + this.ride, vl = ((v[a] - v[c]) * dx + (v[a + 1] - v[c + 1]) * dy + (v[a + 2] - v[c + 2]) * dz) * r, e = k >> 1
      let F = o.F0 + s.spring[e] * this.springK * x - s.damp[e] * Math.sqrt(this.springK) * (vl > 0 ? 1.45 : .75) * vl; if (x > .075) F += 2.6e5 * (x - .075) + 9e6 * (x - .075) ** 2; else if (x < -.085) F += 3.2e5 * (x + .085)
      const u = w[k ^ 1]; F += s.bar[e] * (x - u.comp); o.comp = x; o.len = l; if (F > 1.6e5) F = 1.6e5; if (F < -6e4) F = -6e4
      if (Math.abs(x) > .34) { this.strutOff[k] = true; W.events.push({ t: EV.break, body: b.id, x: p[a], y: p[a + 1], z: p[a + 2], e: 3e4, name: 'strut' + k }) }
      F *= r; f[a] += dx * F; f[a + 1] += dy * F; f[a + 2] += dz * F; f[c] -= dx * F; f[c + 1] -= dy * F; f[c + 2] -= dz * F
      if (!o.off && X[J['armL' + k]] && X[J['armU' + k]]) { o.off = true; this.strutOff[k] = true }
    }
    // ---- steering
    this.steer += Math.max(-6 * DT, Math.min(6 * DT, q.steer - this.steer)); const rk = .078 * s.steer * this.steer; for (let k = 0; k < 2; k++) { const e = this.tieE[k], t = this.rest[k] + (k ? -rk : rk) + (b.Q[e * 4] - this.rest[k] - this.bent[k]); b.Q[e * 4] = t; this.bent[k] = k ? -rk : rk }
    // ---- speed along the car
    const fr = (W.steps & 7) === 0 || !this.fr ? (this.fr = b.frame()) : this.fr, sp = this.speed = v0(v, b) * fr.f[0] + v1 * fr.f[1] + v2 * fr.f[2]
    if (!(this.boost > 0 && this.live)) this.tank = Math.min(1, this.tank + DT * .11); else if (this.tank > 0) { this.tank = Math.max(0, this.tank - DT * .22); const g = 15 * Math.max(0, 1 - (sp / 78) ** 2) * DT, x = fr.f[0] * g, y = fr.f[1] * g, z = fr.f[2] * g; for (const q of [v, b.rider?.v]) if (q) for (let i = 0; i < q.length; i += 3) { q[i] += x; q[i + 1] += y; q[i + 2] += z } }
    // ---- engine and gearbox
    const fwd = w[0].def.drive, rwd = w[2].def.drive, dl = this.driveOk ? [fwd && !w[0].off, fwd && !w[1].off, rwd && !w[2].off, rwd && !w[3].off] : NONE; let n = 0, ws = 0; for (let k = 0; k < 4; k++) if (dl[k]) { ws += w[k].w; n++ }
    let th = q.throttle, bk = q.brake; if (q.gear === 0) { if (this.reverse) { const t = th; th = bk; bk = t; if (sp > -.6 && bk > .05 && q.throttle > .05) { this.reverse = false; this.gear = 1; } } else if (sp < .6 && bk > .05 && q.throttle < .05 && this.live) { this.reverse = true; this.gear = -1; const t = th; th = bk; bk = t } }
    const ratio = !this.live ? 0 : this.gear === -1 ? -s.reverse * s.final : this.gear === 0 ? 0 : s.gears[this.gear - 1] * s.final; let T = 0
    const we = this.rpm / 9.5493, wg = n ? ws / n * ratio : 0; if (this.shifting > 0) { this.shifting -= DT; th *= .1 }
    const fuel = this.on && this.fuel > 0, curve = torque(s.power, this.rpm) * this.health * this.power; if (this.rpm > s.red) this.cut = .05; if (this.cut > 0) { this.cut -= DT; th = 0 }
    const idle = this.rpm < s.idle ? Math.min(1, (s.idle - this.rpm) / 120) : 0; let te = (fuel ? curve * Math.max(th, idle * .5) : 0) - (14 + this.rpm * .0062) * (1 - th * .6) * (1 + (1 - this.health) * 2)
    let tc = 0; if (ratio && n && this.shifting <= 0) { const d = we - wg, cap = Math.max(60, curve * 1.5 + 90) * Math.min(1, Math.max(0, (this.rpm - s.idle * .72) / (s.idle * .7))); tc = Math.max(-cap, Math.min(cap, d * (this.rpm < 1500 || Math.abs(d) > 40 ? 3.2 : 9))); if (th < .02 && Math.abs(sp) < 2.5 && tc > 0) tc *= .16 }
    this.rpm += (te - tc) / .17 * DT * 9.5493; if (this.rpm < 0) this.rpm = 0; this.torque = te
    if (this.on && this.rpm < 320) { this.stall += DT; if (this.stall > .4) { if (this.live && this.health > .05) { this.rpm = s.idle; this.stall = 0 } else this.on = false } } else this.stall = 0
    T = tc * ratio * .92; if (q.gear === 0 && this.shifting <= 0 && this.gear > 0) { const r = this.rpm, tl = W.time - this.lastShift, road = Math.abs(sp) / w[fwd ? 0 : 2].r * s.gears[this.gear - 1] * s.final * 9.5493, up = s.red * (.44 + .50 * th); if (r > up && road > up * .86 && this.gear < s.gears.length && tl > .45) { this.gear++; this.shifting = s.shift; this.lastShift = W.time } else if (this.gear > 1 && tl > .7) { const dn = road * s.gears[this.gear - 2] / s.gears[this.gear - 1]; if (dn < s.red * (.26 + .56 * th)) { this.gear--; this.shifting = s.shift * .8; this.lastShift = W.time } } } else if (q.gear && q.gear !== this.gear + (this.gear === 0 ? -2 : 0)) { const g = q.gear === -2 ? 0 : q.gear; if (g !== this.gear) { this.gear = g; this.shifting = s.shift; this.reverse = g === -1 } }
    // ---- to the wheels
    for (const o of w) o.drive = 0
    const each = (a: number, c: number, t: number) => { const A = dl[a], C = dl[c]; if (!A && !C) return; if (!A || !C) { w[A ? a : c].drive = t * .35; return } const d = (w[a].w - w[c].w) * (s.lock * 160 + 6), lim = Math.abs(t) * .5 * (s.lock + .15) + s.lock * 500, l = Math.max(-lim, Math.min(lim, d)); w[a].drive = t / 2 - l; w[c].drive = t / 2 + l }
    if (T && this.tc && th > 0 && this.live) { let sl = 0; for (let k = 0; k < 4; k++) if (dl[k] && w[k].con) sl = Math.max(sl, Math.abs(w[k].w * w[k].r) - Math.abs(w[k].vx) - .8 - Math.abs(w[k].vx) * .14); if (sl > 0) T *= Math.max(.12, 1 - sl * .32) }
    if (fwd && rwd) { const d = ((w[0].w + w[1].w) - (w[2].w + w[3].w)) * 60; each(0, 1, T * s.split - d); each(2, 3, T * (1 - s.split) + d) } else if (fwd) each(0, 1, T); else each(2, 3, T)
    // the engine turns against its mounts, the axle against the body
    for (let k = 0; k < 4; k++) {
      const o = w[k], e = k >> 1; let B = bk * s.brake * (e ? 1 - s.bias : s.bias) / 2 * 1.0; if (this.abs && bk > .1 && Math.abs(sp) > 2.5 && o.con) { const sl = (Math.abs(o.vx) - Math.abs(o.w * o.r)) / (Math.abs(o.vx) + .5); if (sl > .13) B *= Math.max(.05, 1 - (sl - .13) * 9) } if (e) B += q.hand * s.brake * .42; if (this.live && th < .02 && bk < .02 && Math.abs(sp) < .9) B += 900; if (!this.live && !this.in.brake && Math.abs(sp) < 2 && this.hold) B += 1500; o.brake = B
      if (o.drive) { const t = -o.drive, a = o.a; W.load(b, this.back, o.c, 0, 0, 0, t * a[0], t * a[1], t * a[2]) }
    }
    // ---- air
    const vx = b.vel[0], vy = b.vel[1], vz = b.vel[2], va = Math.sqrt(vx * vx + vy * vy + vz * vz); b.drag = .612 * s.cda * va / b.mass
    if ((W.steps & 15) === 0) this.slow(W, 16 * DT, th)
  }
  /** a shove from outside is not a crash */
  calm() { this.pv = this.b.vel.slice(); this.g = [0, 0, 0]; this.b.peakG = 0 }
  bent = [0, 0]; private fr: any = null; hold = true; private back0: number[] | null = null
  get back() { return this.back0 ??= ['fl00', 'fl03', 'fl40', 'fl43', 'bp0L', 'bp0R', 'sb0', 'sb2'].map(n => this.b.b.def.names.indexOf(n)) }
  /** what need not be looked at every step: heat, leaks, fire, what has come loose */
  private slow(W: World, dt: number, th: number) {
    const b = this.b, J = this.joints, X = b.broken, d = b.b.def; const g = this.g; for (let c = 0; c < 3; c++) { const a = (b.vel[c] - this.pv[c]) / dt / 9.81; g[c] += (a - g[c]) * .35; this.pv[c] = b.vel[c] } const G = Math.hypot(g[0], g[1], g[2]); if (G > b.peakG) b.peakG = G
    const h = (q: number[]) => { let m = 0; for (const i of q) m = Math.max(m, b.hurt[i]); return m }, r = h(d.rad); if (r > .10) { const first = !this.leak; this.leak = Math.min(1, Math.max(this.leak, r * 2)); if (first) W.events.push({ t: EV.break, body: b.id, x: b.p[d.rad[0] * 3], y: b.p[d.rad[0] * 3 + 1], z: b.p[d.rad[0] * 3 + 2], e: 0, name: 'radiator' }) }
    this.coolant = Math.max(0, this.coolant - this.leak * dt * .05); const run = this.on && this.rpm > 300; this.temp += ((run ? 88 + (1 - this.coolant) * (80 + 130 * th) : 30) - this.temp) * dt * (run ? .035 : .004); if (this.temp > 128) this.health = Math.max(0, this.health - dt * .03 * (this.temp - 128) / 20)
    const e = h(d.engine); if (e > .12) this.health = Math.min(this.health, Math.max(0, 1 - (e - .12) * 1.8)); const loose = X[J.mountL] + X[J.mountR] + X[J.mountB]; if (loose >= 2 && this.driveOk) { this.driveOk = false } if (loose === 3 || this.health <= .02) this.on = false
    if (h(d.tank) > .16 && !this.fuelLeak) { this.fuelLeak = true } if (this.fuelLeak) { this.fuel = Math.max(0, this.fuel - dt * .012); if (!this.fire && (b.scrape > 60 && b.maxV > 6 || this.temp > 150) && Math.random() < dt * .8) this.fire = .02 } if (!this.fire && this.temp > 165 && Math.random() < dt * .05) this.fire = .02; if (this.fire) { this.fire = Math.min(1, this.fire + dt * .05); this.health = Math.max(0, this.health - dt * .04 * this.fire); if (this.fire > .7 && !this.boomed && this.fuel > .02) { this.boomed = true; this.fuel = 0; const t = d.tank[0] * 3; W.boom(b.p[t], b.p[t + 1] - .3, b.p[t + 2], 15, 9) } }
  }
}
const NONE = [false, false, false, false]; let v1 = 0, v2 = 0; function v0(_v: Float64Array, b: Body) { v1 = b.vel[1]; v2 = b.vel[2]; return b.vel[0] }
export function torque(t: [number, number][], r: number) { if (r <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (r < t[i][0]) { const a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]) } return Math.max(0, t[t.length - 1][1] * (1 - (r - t[t.length - 1][0]) / 600)) }
