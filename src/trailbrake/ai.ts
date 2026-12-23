/** Finds the fast way round, works out how fast each car can take it, and drives it: rivals use the same physics as the player */
import { Car } from './car.ts'
import { Track } from './track.ts'
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** how much of its grip each car can be trusted with, found by driving it: tools/trailbrake/calib.mjs */
export const AI: Record<string, number> = { rs: 1, cup: 1.02, f1: .94, 930: 1.03, elise: 1.03, delta: 1.03, t7: .85, goblin: .88 }
export interface Line { m: number; ds: number; t: Float64Array; x: Float64Array; z: Float64Array; k: Float64Array; kv: Float64Array; bank: Float64Array; slope: Float64Array }
export function racingLine(T: Track, margin = 1.15): Line {
  const m = Math.round(T.n / 3), ds = T.n / m, t = new Float64Array(m), x = new Float64Array(m), z = new Float64Array(m), lo = new Float64Array(m), hi = new Float64Array(m), nx = new Float64Array(m), nz = new Float64Array(m), cx = new Float64Array(m), cz = new Float64Array(m)
  for (let i = 0; i < m; i++) { const s = i * ds, k = Math.floor(s) % T.n, f = s - Math.floor(s), k1 = (k + 1) % T.n; cx[i] = T.x[k] * (1 - f) + T.x[k1] * f; cz[i] = T.z[k] * (1 - f) + T.z[k1] * f; nx[i] = -T.tz[k]; nz[i] = T.tx[k]; const K = (side: number) => ((side < 0 ? T.kl : T.kr)[k] >= 0 ? .45 : 0); lo[i] = -T.wl[k] + margin - K(-1); hi[i] = T.wr[k] - margin + K(1) }
  // least bending: each point eases towards where the curve through its neighbours would like it, coarse steps first
  for (const st of [16, 8, 4, 2, 1]) for (let it = 0; it < (st > 2 ? 500 : 260); it++) for (let i = 0; i < m; i++) { const g = (j: number) => (j + 4 * m) % m, a = g(i - 2 * st), b = g(i - st), c = g(i + st), d = g(i + 2 * st), X = (j: number) => cx[j] + nx[j] * t[j], Z = (j: number) => cz[j] + nz[j] * t[j]; const px = (4 * (X(b) + X(c)) - X(a) - X(d)) / 6, pz = (4 * (Z(b) + Z(c)) - Z(a) - Z(d)) / 6; const w = (px - cx[i]) * nx[i] + (pz - cz[i]) * nz[i]; t[i] = clamp(t[i] + (w - t[i]) * .6, lo[i], hi[i]) }
  for (let r = 0; r < 6; r++) { const q = t.slice(); for (let i = 0; i < m; i++) t[i] = (q[(i + m - 1) % m] + 2 * q[i] + q[(i + 1) % m]) / 4 }
  for (let i = 0; i < m; i++) { x[i] = cx[i] + nx[i] * t[i]; z[i] = cz[i] + nz[i] * t[i] }
  const k = new Float64Array(m), kv = new Float64Array(m), bank = new Float64Array(m), slope = new Float64Array(m), y = new Float64Array(m); for (let i = 0; i < m; i++) y[i] = T.roadH(i * ds, t[i])
  for (let i = 0; i < m; i++) { const a = (i + m - 3) % m, c = (i + 3) % m, ax = x[i] - x[a], az = z[i] - z[a], bx = x[c] - x[i], bz = z[c] - z[i], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); k[i] = (2 * (ax * bz - az * bx)) / (la * lb * Math.hypot(ax + bx, az + bz)); slope[i] = (y[c] - y[a]) / (la + lb); kv[i] = ((y[c] - y[i]) / lb - (y[i] - y[a]) / la) / ((la + lb) / 2); bank[i] = (T.roadH(i * ds, t[i] - 1) - T.roadH(i * ds, t[i] + 1)) / 2 }
  const q = k.slice(); for (let i = 0; i < m; i++) k[i] = (q[(i + m - 1) % m] + q[i] + q[(i + 1) % m]) / 3
  T.setGroove(t, ds); return { m, ds, t, x, z, k, kv, bank, slope }
}
/** the speed a car can carry at every point: grip, downforce, banking and crests, then braking and power */
export function profile(L: Line, c: Car, skill = 1): Float64Array {
  const s = c.s, m = L.m, v = new Float64Array(m), M = s.mass, tr = { ...s.tyre, ...s.tyreR }, ls = Math.pow((M * 9.81) / 4 / ((s.tyre.fz0 + tr.fz0) / 2), s.tyre.ls - 1), mu = Math.min(s.tyre.dy, tr.dy) * ls * .915 * skill * (AI[s.id] ?? 1), qa = (.6 * (s.clf + s.clr)) / M, qd = (.6 * s.cda) / M, P = s.hp * 745.7 * .88 / M
  const sens = (u: number) => Math.pow(1 + (qa * u * u) / 9.81, s.tyre.ls - 1)
  for (let i = 0; i < m; i++) { const k = L.k[i], a = Math.abs(k), b = L.bank[i] * Math.sign(k); let u = 40; for (let q = 0; q < 6; q++) { const M2 = mu * sens(u), den = a - M2 * (qa + L.kv[i]), num = 9.81 * (M2 + b); u = (u + (den > 1e-5 ? Math.min(120, Math.sqrt(num / den)) : 120)) / 2 } v[i] = u }
  const g = (i: number, u: number) => Math.max(1, mu * sens(u) * (9.81 + u * u * (qa + L.kv[i])) * 1.0), left = (i: number, u: number) => { const G = g(i, u), y = u * u * Math.abs(L.k[i]); return Math.sqrt(Math.max(.02, 1 - (y / G) ** 2)) * G }
  for (let r = 0; r < 2; r++) for (let j = m - 1; j >= 0; j--) { const n = (j + 1) % m, u = v[n], a = left(j, u) * .90 + qd * u * u + 9.81 * L.slope[j]; v[j] = Math.min(v[j], Math.sqrt(u * u + 2 * a * L.ds)) }
  for (let r = 0; r < 2; r++) for (let j = 0; j < m; j++) { const n = (j + 1) % m, u = v[j], a = Math.min(P / Math.max(u, 8), left(j, u) * (s.drive === 'A' ? .9 : .72)) - qd * u * u - 9.81 * L.slope[j]; v[n] = Math.min(v[n], Math.sqrt(Math.max(4, u * u + 2 * a * L.ds))) }
  return v
}
export class Driver {
  c: Car; L: Line; v: Float64Array; off = 0; want = 0; stuck = 0; pace = 1; seed: number; err = 0; hold = 0
  constructor(c: Car, L: Line, skill: number, seed: number) { this.c = c; this.L = L; this.v = profile(L, c, skill); this.seed = seed }
  drive(dt: number, others: Car[]) {
    const c = this.c, L = this.L, m = L.m, s = c.s, sp = c.speed, i0 = (((c.s0 / L.ds) % m) + m) % m, at = (A: Float64Array, u: number) => { u = ((u % m) + m) % m; const i = u | 0, f = u - i; return A[i] * (1 - f) + A[(i + 1) % m] * f }
    // room for others: move off the line beside a slower car, don't lift for one that is clear
    let slow = 1e9, w = 0; const T = c.tr, n = T.n; for (const o of others) { if (o === c) continue; let d = o.s0 - c.s0; d = ((d % n) + 1.5 * n) % n - n / 2; const gap = d - (s.len + o.s.len) / 2, side = o.t0 - c.t0; if (d > -5 && gap < 4 + Math.max(0, sp - o.speed) * 1.6 + sp * .12) { const lane = at(L.t, i0 + 6) + this.off, clash = Math.abs(o.t0 - lane) < 2.35; if (d < 4 || clash) { const lft = o.t0 + T.wL(o.s0), rgt = T.wR(o.s0) - o.t0; const go = Math.abs(side) > 1.2 && d < 6 ? -Math.sign(side) : rgt > lft ? 1 : -1; w = o.t0 + go * 2.55 - at(L.t, i0 + 6); if (d > 2 && gap < 1.2 + Math.max(0, sp - o.speed) * .55 && Math.abs(side) < 2.0) slow = Math.min(slow, o.speed - .3 + Math.max(0, gap) * .5) } } }
    this.off += clamp(w - this.off, -dt * (2.6), dt * 2.6); const la = 4.5 + sp * .36, u = i0 + la / L.ds, tt = clamp(at(L.t, u) + this.off, -T.wL(c.s0 + la) + 1.05, T.wR(c.s0 + la) - 1.05), si = (c.s0 + la + n) % n, k = si | 0, f = si - k, k1 = (k + 1) % n, X = T.x[k] * (1 - f) + T.x[k1] * f - T.tz[k] * tt, Z = T.z[k] * (1 - f) + T.z[k1] * f + T.tx[k] * tt
    const dx = X - c.p[0], dz = Z - c.p[2], fx = -c.m[2], fz = -c.m[8], ang = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz), d2 = Math.hypot(dx, dz), cur = (2 * Math.sin(ang)) / d2, lock = (s.lock * Math.PI) / 180, rear = (c.w[2].sa + c.w[3].sa) / 2, fr = (c.w[0].sa + c.w[1].sa) / 2
    let st = (Math.atan(cur * s.wb) + cur * sp * sp * .0009) / lock, beta = Math.abs(rear) > .07 ? (rear - Math.sign(rear) * .07) * 1.3 : 0; st += beta / lock + (-c.o[1] - cur * sp) * -.035 / lock * Math.min(1, sp / 15); const lim = (Math.tan((s.tyre.peak * Math.PI) / 180) * 1.05); if (Math.abs(fr) > lim && Math.sign(-fr) === Math.sign(st)) st -= Math.sign(st) * (Math.abs(fr) - lim) * .9 / lock
    c.steer += clamp(clamp(st, -1, 1) - c.steer, -dt * 5, dt * 5); let vt = at(this.v, i0 + (sp * .10) / L.ds) * this.pace * (1 - Math.min(.17, Math.abs(this.off) * .036)) * (others.some((o) => o !== c && Math.abs(o.s0 - c.s0) < 16 && Math.abs(o.t0 - c.t0) < 5) ? .955 : 1); { const er = Math.abs(c.t0 - clamp(at(L.t, i0) + this.off, -T.wL(c.s0) + 1, T.wR(c.s0) - 1)); vt *= 1 - clamp((er - 1.1) * .06, 0, .3) } vt = Math.min(vt, slow); const e = vt - sp, ahead = (at(this.v, i0 + (sp * .35) / L.ds) - at(this.v, i0)) / .35
    const kr = Math.max(c.w[2].sr, c.w[3].sr), kp = s.tyre.kpeak; let th = clamp(.35 + e * .55 + Math.max(0, ahead) * .05, 0, 1); if (e < -.3) th = 0; th *= clamp(1.35 - Math.max(0, kr / kp - .55) * 2.2, .1, 1) * clamp(1.7 - Math.abs(rear) * 6, .15, 1); c.thr += clamp(th - c.thr, -dt * 9, dt * 5)
    let b = e < -.25 ? clamp(-e * .32 + Math.max(0, -ahead) / (9.81 * s.tyre.dx * 1.15) * .8, 0, 1) : 0; const kf = Math.max(-c.w[0].sr, -c.w[1].sr, -c.w[2].sr, -c.w[3].sr); if (!s.abs) this.hold = clamp(this.hold + (kf > kp * .9 ? -dt * 14 : dt * 3), .15, 1); else this.hold = 1; c.brk = b * this.hold * clamp(1.45 - Math.abs(rear) * 5.5, .12, 1); c.hand = 0; if (s.drs) c.drs = c.thr > .95 && sp > 45 && Math.abs(at(L.k, i0)) < .002
    if (sp < 2 && c.time > 4) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2)
    if (this.stuck > 3 || (Math.abs(c.t0) > 45)) { c.place(c.s0, clamp(at(L.t, i0), -3, 3), 12); this.stuck = 0; this.off = 0 }
  }
}
