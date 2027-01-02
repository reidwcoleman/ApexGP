/** Everything that moves, 2000 times a second: beams stretch, fold and tear; tyres, sheet metal, posts, walls and other cars push back. */
import { DT } from './build.ts'
import { Body, Wheel, quad } from './body.ts'
import { Ground, SURF } from './ground.ts'
import { EV, type Solid } from './types.ts'
import type { Link } from './dummy.ts'
const EVERY = 8      // steps between two searches for who is near whom
export interface Ev { t: number; body: number; x: number; y: number; z: number; e: number; name: string }
export class World {
  g: Ground; bodies: Body[] = []; solids: Solid[] = []; time = 0; steps = 0; gravity = -9.81; events: Ev[] = []; grab: { body: Body; node: number; x: number; y: number; z: number } | null = null; movers: ((t: number, dt: number) => void)[] = []; links: Link[] = []; every: (() => void)[] = []; /** run every step, before things move */ each: (() => void)[] = []; tyreK = 1; onStep: ((b: Body) => void) | null = null
  private pairs: { a: Body; b: Body; nt: number[]; sg: number[]; wt: number[] }[] = []; private side = new Map<number, number>(); private cell = new Map<number, number[]>()
  constructor(g: Ground) { this.g = g }
  solid(o: Partial<Solid> & { x: number; y: number; z: number }): Solid {
    const s: Solid = { kind: 0, hx: 1, hy: 1, hz: 1, m: new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), r: .1, h: 1, v: [0, 0, 0], w: [0, 0, 0], mu: .5, mat: 1, rad: 0, id: this.solids.length, load: 0, on: true, ...o } as Solid; s.rad = s.kind ? Math.hypot(s.r, s.h) : Math.hypot(s.hx, s.hy, s.hz); this.solids.push(s); return s
  }
  /** solids that stand still, by 16 m squares */
  index() { this.cell.clear(); for (const s of this.solids) if (!s.moving) { const r = s.rad; for (let i = Math.floor((s.x - r) / 16); i <= Math.floor((s.x + r) / 16); i++) for (let j = Math.floor((s.z - r) / 16); j <= Math.floor((s.z + r) / 16); j++) { const k = i * 4096 + j, l = this.cell.get(k); if (l) l.push(s.id); else this.cell.set(k, [s.id]) } } }
  add(b: Body) { b.onYield = (e, fe) => { this.yield_(b, e, fe); return b.X[e] === 1 }; this.bodies.push(b); return b }
  drop(b: Body) { this.bodies = this.bodies.filter(o => o !== b); this.pairs = this.pairs.filter(p => p.a !== b && p.b !== b) }
  step(n: number) { for (let k = 0; k < n; k++) this.one() }
  private one() {
    if (this.steps % EVERY === 0) { this.search(); for (const f of this.every) f() } this.steps++; this.time += DT; for (const m of this.movers) m(this.time, DT)
    for (const b of this.bodies) if (!b.asleep && !b.gone) { this.beams(b); if (b.wheels.length) { this.onStep?.(b); for (const w of b.wheels) this.wheel(b, w) } }
    for (let k = 0; k < this.links.length; k++) this.link(this.links[k])
    for (let k = 0; k < this.each.length; k++) this.each[k]()
    const q = this.grab; if (q && !q.body.gone) { const b = q.body, i = q.node * 3, m = b.b.M[q.node], k = b.mass * 48, c = Math.min(b.mass * 5, .4 * m / DT); b.asleep = false; b.still = 0; const fx = (q.x - b.p[i]) * k - b.v[i] * c, fy = (q.y - b.p[i + 1]) * k - b.v[i + 1] * c, fz = (q.z - b.p[i + 2]) * k - b.v[i + 2] * c, l = Math.hypot(fx, fy, fz), s = Math.min(1, b.mass * 46 / l); b.f[i] += fx * s; b.f[i + 1] += fy * s; b.f[i + 2] += fz * s }
    for (const b of this.bodies) if (!b.asleep && !b.gone) this.move(b)
    for (const p of this.pairs) this.contact(p)
  }
  private link(l: Link) {
    const a = l.a, b = l.b; if (a.gone || b.gone) return; if (a.asleep || b.asleep) { if (a.asleep && b.asleep) return; if ((a.asleep ? b : a).maxV > .25) { this.wake(a); this.wake(b) } else return }
    const i = l.i * 3, j = l.j * 3, p = a.p, q = b.p, x = p[i] - q[j], y = p[i + 1] - q[j + 1], z = p[i + 2] - q[j + 2], d = x * x + y * y + z * z; if (l.way === 1 ? d >= l.L * l.L : l.way === 2 ? d <= l.L * l.L : false) return
    const s = Math.sqrt(d) + 1e-9; if (l.way === 0 && (s > l.L + .16 || s < l.L - .2)) { l.k = l.d = 0; return }      // (a hand slips off the wheel)
    const F = (l.k * (s - l.L) + l.d * ((a.v[i] - b.v[j]) * x + (a.v[i + 1] - b.v[j + 1]) * y + (a.v[i + 2] - b.v[j + 2]) * z) / s) / s, X = x * F, Y = y * F, Z = z * F; a.f[i] -= X; a.f[i + 1] -= Y; a.f[i + 2] -= Z; b.f[j] += X; b.f[j + 1] += Y; b.f[j + 2] += Z
  }
  /** everything near x, y, z is thrown outward (m/s a metre away) */
  blast(x: number, y: number, z: number, e: number, r: number, except?: Body) { for (const b of this.bodies) { if (b.gone || b === except) continue; if (Math.hypot(b.com[0] - x, b.com[1] - y, b.com[2] - z) > r + 3) continue; this.wake(b); for (let i = 0; i < b.n; i++) { const k = i * 3, dx = b.p[k] - x, dy = b.p[k + 1] - y + .4, dz = b.p[k + 2] - z, d = Math.hypot(dx, dy, dz) + .01; if (d > r) continue; const q = e / (1 + d) * (1 - d / r) / d; b.v[k] += dx * q; b.v[k + 1] += dy * q; b.v[k + 2] += dz * q } } }
  /** a charge: everything flies, every pane near it goes */
  boom(x: number, y: number, z: number, e: number, r: number) {
    this.blast(x, y, z, e, r); for (const b of this.bodies) if (b.kind === 'car' && Math.hypot(b.com[0] - x, b.com[1] - y, b.com[2] - z) < r * .6) for (const k in b.glass) this.shatter(b, k, 2); this.events.push({ t: EV.boom, body: -1, x, y, z, e, name: '' })
  }
  shatter(b: Body, k: string, st: number) { if (b.glass[k] >= st) return; b.glass[k] = st; const q = b.b.def.glass[k], i = q[0] * 3, j = q[3] * 3; this.events.push({ t: EV.glass, body: b.id, x: (b.p[i] + b.p[j]) / 2, y: (b.p[i + 1] + b.p[j + 1]) / 2, z: (b.p[i + 2] + b.p[j + 2]) / 2, e: st, name: k }) }
  // ------------------------------------------------------------ beams
  private beams(b: Body) {
    if (b.fast) { b.fast(); return }
    const Q = b.Q, IJ = b.IJ, p = b.p, v = b.v, f = b.f, two = b.b.two, nb = b.b.nb
    for (let e = 0, q = 0, k = 0; e < two; e++, q += 2, k += 4) {
      const K = Q[k + 1]; if (K === 0) continue      // (torn)
      const i = IJ[q] >> 3, j = IJ[q + 1] >> 3, dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], dz = p[i + 2] - p[j + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), r = 1 / (l + 1e-9), fe = K * (l - Q[k])
      const F = (fe + Q[k + 2] * ((v[i] - v[j]) * dx + (v[i + 1] - v[j + 1]) * dy + (v[i + 2] - v[j + 2]) * dz) * r) * r
      if (Math.abs(fe) > Q[k + 3]) { this.yield_(b, e, fe); if (Q[k + 1] === 0) continue }
      const fx = dx * F, fy = dy * F, fz = dz * F; f[i] -= fx; f[i + 1] -= fy; f[i + 2] -= fz; f[j] += fx; f[j + 1] += fy; f[j + 2] += fz
    }
    for (let e = two; e < nb; e++) {
      const i = IJ[e * 2] >> 3, j = IJ[e * 2 + 1] >> 3, k = e * 4, dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], dz = p[i + 2] - p[j + 2], d = dx * dx + dy * dy + dz * dz, L = Q[k]; if (d >= L * L) continue
      const l = Math.sqrt(d) + 1e-9, r = 1 / l, fe = Q[k + 1] * (l - L), F = (fe + Q[k + 2] * ((v[i] - v[j]) * dx + (v[i + 1] - v[j + 1]) * dy + (v[i + 2] - v[j + 2]) * dz) * r) * r; if (-fe > Q[k + 3]) this.yield_(b, e, fe)
      const fx = dx * F, fy = dy * F, fz = dz * F; f[i] -= fx; f[i + 1] -= fy; f[i + 2] -= fz; f[j] += fx; f[j + 1] += fy; f[j + 2] += fz
    }
  }
  private yield_(b: Body, e: number, fe: number) {
    const B = b.b, L0 = B.L[e], Q = b.Q, k = e * 4, y = Q[k + 3], over = (Math.abs(fe) - y) / B.K[e], sg = fe > 0 ? 1 : -1; let nl = Q[k] + sg * over
    if (B.F[e] & 1) { if (nl < L0 * .35) nl = L0 * .35; b.T[e] += over / L0; Q[k] = nl; return }
    if (nl < L0 * .16) { nl = L0 * .16 }      // folded flat
    if (b.T[e] > .004) Q[k + 2] = B.E[e]      // folded metal does not ring
    const dl = Math.abs(nl - Q[k]); Q[k] = nl; b.T[e] += dl / L0; Q[k + 3] = y * (1 + B.H[e] * dl / L0); const w = y * dl; b.work += w; const i = B.I[e], j = B.J[e], a = b.workAt, h = Math.min(1, w / (b.work + 1e-9) * 1.5); a[0] += (b.p[i * 3] - a[0]) * h; a[1] += (b.p[i * 3 + 1] - a[1]) * h; a[2] += (b.p[i * 3 + 2] - a[2]) * h
    b.hurt[i] += dl; b.hurt[j] += dl; const st = (nl - L0) / L0, g = B.joint[e]
    if (g >= 0) { if (Math.abs(st) > B.S[e] || b.T[e] > B.S[e] * 2.2) this.tear(b, g) } else if (st > B.S[e]) { b.X[e] = 1; Q[k + 1] = 0; b.brokenBeams++ }
  }
  /** a joint lets go: all of it at once */
  tear(b: Body, g: number) {
    if (b.broken[g]) return
    b.broken[g] = 1; b.torn = true; const B = b.b, [s, t] = B.jointRange[g]; for (let e = s; e < t; e++) { b.X[e] = 1; b.Q[e * 4 + 1] = 0 }
    const i = B.I[s] * 3; this.events.push({ t: EV.break, body: b.id, x: b.p[i], y: b.p[i + 1], z: b.p[i + 2], e: B.Y[s], name: B.jointNames[g] })
  }
  // ------------------------------------------------------------ nodes against the world
  private move(b: Body) {
    const p = b.p, v = b.v, f = b.f, im = b.im, n = b.n * 3, g = this.gravity, dr = 1 - b.drag * DT
    for (let k = 0, i = 0; k < n; k += 3, i++) { const q = im[i] * DT; v[k] = (v[k] + f[k] * q) * dr; v[k + 1] = (v[k + 1] + f[k + 1] * q + g * DT) * dr; v[k + 2] = (v[k + 2] + f[k + 2] * q) * dr; f[k] = f[k + 1] = f[k + 2] = 0 }
    if (b.maxV < 90) for (let k = 0; k < n; k += 3) { const s = v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2]; if (s > 14400) { const q = 120 / Math.sqrt(s); v[k] *= q; v[k + 1] *= q; v[k + 2] *= q } }
    const G = this.g, near = b.near, M = b.b.M
    for (let q = 0; q < near.length; q++) {
      const i = near[q], k = i * 3, y = p[k + 1], h = G.at(p[k], p[k + 2]), d = (h - y) * G.ny; if (d <= 0) continue
      const s = SURF[G.surf]; this.press(b, i, G.nx, G.ny, G.nz, d, 0, 0, 0, s.dust ? .55 : b.muNode, M[i])
    }
    const so = b.solids; if (b.skipT < this.time) for (let q = 0; q < so.length; q += 2) { const s = this.solids[so[q]], i = so[q + 1]; if (i >= 0) this.node(b, i, s); else this.edges(b, s) }
    for (let k = 0; k < n; k++) p[k] += v[k] * DT
  }
  /** a node d deep in something with normal n that moves with u: no faster inward, eased out, and rubbed */
  private press(b: Body, i: number, nx: number, ny: number, nz: number, d: number, ux: number, uy: number, uz: number, mu: number, m: number): number {
    const v = b.v, k = i * 3, rx = v[k] - ux, ry = v[k + 1] - uy, rz = v[k + 2] - uz, vn = rx * nx + ry * ny + rz * nz, want = Math.min(1.6, Math.max(0, d - .002) * 60); if (vn >= want) return 0
    const j = want - vn; let tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz; const vt = Math.sqrt(tx * tx + ty * ty + tz * tz), c = vt > 1e-9 ? Math.min(1, mu * j / vt) : 0
    v[k] += nx * j - tx * c; v[k + 1] += ny * j - ty * c; v[k + 2] += nz * j - tz * c
    if (vt > 1.2) { const w = m * mu * Math.min(j, vt / mu) * vt; b.scrape += w; if (w > 1e-4) { const a = b.scrapeAt, q = Math.min(1, w / (b.scrape + 1e-9) * 2); a[0] += (b.p[k] - a[0]) * q; a[1] += (b.p[k + 1] - a[1]) * q; a[2] += (b.p[k + 2] - a[2]) * q } }
    return j * m
  }
  private q = [0, 0, 0, 0]   // nx, ny, nz, depth
  /** where a point is in a solid (depth > 0 inside) */
  private probe(s: Solid, x: number, y: number, z: number, pad: number): boolean {
    const o = this.q, dx = x - s.x, dy = y - s.y, dz = z - s.z, m = s.m, a = m[0] * dx + m[1] * dy + m[2] * dz, b = m[3] * dx + m[4] * dy + m[5] * dz, c = m[6] * dx + m[7] * dy + m[8] * dz
    if (s.kind === 0) {
      const ex = s.hx + pad - Math.abs(a), ey = s.hy + pad - Math.abs(b), ez = s.hz + pad - Math.abs(c); if (ex <= 0 || ey <= 0 || ez <= 0) return false
      if (ex < ey && ex < ez) { const t = a > 0 ? 1 : -1; o[0] = m[0] * t; o[1] = m[1] * t; o[2] = m[2] * t; o[3] = ex } else if (ey < ez) { const t = b > 0 ? 1 : -1; o[0] = m[3] * t; o[1] = m[4] * t; o[2] = m[5] * t; o[3] = ey } else { const t = c > 0 ? 1 : -1; o[0] = m[6] * t; o[1] = m[7] * t; o[2] = m[8] * t; o[3] = ez }
      return true
    }
    const r = Math.sqrt(a * a + c * c), er = s.r + pad - r, eh = s.h + pad - Math.abs(b); if (er <= 0 || eh <= 0) return false
    if (er < eh) { const q = 1 / (r + 1e-9), A = a * q, C = c * q; o[0] = m[0] * A + m[6] * C; o[1] = m[1] * A + m[7] * C; o[2] = m[2] * A + m[8] * C; o[3] = er } else { const t = b > 0 ? 1 : -1; o[0] = m[3] * t; o[1] = m[4] * t; o[2] = m[5] * t; o[3] = eh }
    return true
  }
  private uv = [0, 0, 0]; private at(s: Solid, x: number, y: number, z: number) { const u = this.uv, w = s.w, a = x - s.x, b = y - s.y, c = z - s.z; u[0] = s.v[0] + w[1] * c - w[2] * b; u[1] = s.v[1] + w[2] * a - w[0] * c; u[2] = s.v[2] + w[0] * b - w[1] * a; return u }
  private node(b: Body, i: number, s: Solid) { const p = b.p, k = i * 3; if (!s.on || !this.probe(s, p[k], p[k + 1], p[k + 2], .006)) return; const q = this.q, u = s.moving ? this.at(s, p[k], p[k + 1], p[k + 2]) : ZERO; s.load += this.press(b, i, q[0], q[1], q[2], q[3], u[0], u[1], u[2], s.mu, b.b.M[i]) }
  /** posts, and the upright corners of boxes, reach between the nodes: pushed against the edges of the sheet metal */
  private edges(b: Body, s: Solid) {
    if (!s.on || s.plain) return
    if (s.kind === 1) { this.post(b, s, s.x, s.y, s.z, s.r, s.h); return } if (s.hx < .02 || s.hz < .02 || s.hy < .15) return
    const m = s.m, r = .03; for (let k = 0; k < 4; k++) { const a = (k & 1 ? 1 : -1) * (s.hx - r), c = (k & 2 ? 1 : -1) * (s.hz - r); this.post(b, s, s.x + m[0] * a + m[6] * c, s.y + m[1] * a + m[7] * c, s.z + m[2] * a + m[8] * c, r, s.hy) }
  }
  private post(b: Body, s: Solid, cx: number, cy: number, cz: number, r: number, h: number) {
    const E = b.b.edges, p = b.p, v = b.v, im = b.im, m = s.m, ax = m[3], ay = m[4], az = m[5], R = r + .008
    for (let e = 0; e < E.length; e += 2) {
      const i = E[e] * 3, j = E[e + 1] * 3, x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2] - cz; if (x * x + y * y + z * z > (h + 1.2) * (h + 1.2)) continue
      const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], da = dx * ax + dy * ay + dz * az, wa = x * ax + y * ay + z * az, ux = dx - da * ax, uy = dy - da * ay, uz = dz - da * az, qx = x - wa * ax, qy = y - wa * ay, qz = z - wa * az, uu = ux * ux + uy * uy + uz * uz; if (uu < 1e-6 || uu > 2.2) continue
      let t = -(qx * ux + qy * uy + qz * uz) / uu; if (t <= .02 || t >= .98) continue; if (Math.abs(wa + da * t) > h) continue
      let nx = qx + ux * t, ny = qy + uy * t, nz = qz + uz * t; const d = Math.sqrt(nx * nx + ny * ny + nz * nz); if (d >= R || d < 1e-6) continue; nx /= d; ny /= d; nz /= d
      const a = 1 - t, w = a * a * im[E[e]] + t * t * im[E[e + 1]], U = s.moving ? this.at(s, cx, cy, cz) : ZERO, rx = v[i] * a + v[j] * t - U[0], ry = v[i + 1] * a + v[j + 1] * t - U[1], rz = v[i + 2] * a + v[j + 2] * t - U[2], vn = rx * nx + ry * ny + rz * nz, want = Math.min(1.6, (R - d) * 50); if (vn >= want) continue
      const J = (want - vn) / w, tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz, vt = Math.sqrt(tx * tx + ty * ty + tz * tz), c = vt > 1e-9 ? Math.min(vt / w, s.mu * J) / vt : 0, X = nx * J - tx * c, Y = ny * J - ty * c, Z = nz * J - tz * c, A = a * im[E[e]], C = t * im[E[e + 1]]
      v[i] += X * A; v[i + 1] += Y * A; v[i + 2] += Z * A; v[j] += X * C; v[j + 1] += Y * C; v[j + 2] += Z * C; s.load += J
    }
  }
  // ------------------------------------------------------------ who is near whom
  private search() {
    const S = this.solids, dt = EVERY * DT
    for (const b of this.bodies) { if (b.gone) continue; if (b.torn) b.pieces(); if (!b.asleep) { b.bounds(); if (b.com[1] < -400 || !(b.maxV < 400)) { b.gone = true; continue } if (b.maxV < .12 && b.peakStill()) b.still += dt; else b.still = 0 } }
    for (const b of this.bodies) {
      if (b.gone) continue
      const lo = b.lo, hi = b.hi, pad = b.maxV * dt + .05
      if (b.asleep) { for (const s of S) if (s.moving && s.on && Math.abs(s.x - b.com[0]) < s.rad + 4 && Math.abs(s.z - b.com[2]) < s.rad + 4 && Math.hypot(s.v[0], s.v[1], s.v[2]) + Math.hypot(s.w[0], s.w[1], s.w[2]) > .01) this.wake(b); if (b.asleep) continue }
      b.near.length = 0; b.solids.length = 0; const p = b.p, G = this.g
      for (let i = 0; i < b.n; i++) { const k = i * 3; if (p[k + 1] - G.at(p[k], p[k + 2]) < pad + .04) b.near.push(i) }
      const seen = new Set<number>(), test = (s: Solid) => {
        if (!s.on) return; const sp = s.moving ? Math.hypot(s.v[0], s.v[1], s.v[2]) * dt + Math.hypot(s.w[0], s.w[1], s.w[2]) * s.rad * dt : 0, q = pad + sp, m = s.m, ex = s.kind ? s.r : s.hx, ez = s.kind ? s.r : s.hz, ey = s.kind ? s.h : s.hy, X = Math.abs(m[0]) * ex + Math.abs(m[3]) * ey + Math.abs(m[6]) * ez + q, Y = Math.abs(m[1]) * ex + Math.abs(m[4]) * ey + Math.abs(m[7]) * ez + q, Z = Math.abs(m[2]) * ex + Math.abs(m[5]) * ey + Math.abs(m[8]) * ez + q
        if (lo[0] > s.x + X || hi[0] < s.x - X || lo[1] > s.y + Y || hi[1] < s.y - Y || lo[2] > s.z + Z || hi[2] < s.z - Z) return
        let any = false; for (let i = 0; i < b.n; i++) { const k = i * 3; if (Math.abs(p[k] - s.x) < X + .5 && Math.abs(p[k + 1] - s.y) < Y + .5 && Math.abs(p[k + 2] - s.z) < Z + .5) { any = true; if (this.probe(s, p[k], p[k + 1], p[k + 2], q)) b.solids.push(s.id, i) } } if (any) b.solids.push(s.id, -1)
      }
      for (let i = Math.floor((lo[0] - 1) / 16); i <= Math.floor((hi[0] + 1) / 16); i++) for (let j = Math.floor((lo[2] - 1) / 16); j <= Math.floor((hi[2] + 1) / 16); j++) { const l = this.cell.get(i * 4096 + j); if (l) for (const k of l) if (!seen.has(k)) { seen.add(k); test(S[k]) } }
      for (const s of S) if (s.moving) test(s); this.close.set(b, [...seen].filter(k => { const s = S[k]; return Math.abs(s.x - b.com[0]) < s.rad + 4 && Math.abs(s.z - b.com[2]) < s.rad + 4 }).concat(S.filter(s => s.moving && s.on && Math.abs(s.x - b.com[0]) < s.rad + 4 && Math.abs(s.z - b.com[2]) < s.rad + 4).map(s => s.id)))
      if (b.still > 1.2 && !b.car?.live && this.grab?.body !== b && !(b.host && !b.host.asleep)) { b.asleep = true; b.v.fill(0) }
      this.glass(b)
    }
    this.couple()
  }
  close = new Map<Body, number[]>()
  wake(b: Body) { b.asleep = false; b.still = 0 }
  private glass(b: Body) { for (const k in b.glass) { if (b.glass[k] >= 2) continue; const q = b.b.def.glass[k], a = quad(b.p, q), r = b.glassL[k]; let m = 0; for (let i = 0; i < 6; i++) m = Math.max(m, Math.abs(a[i] - r[i]) / r[i]); const lam = k === 'glassF', st = m > (lam ? .16 : .075) ? 2 : m > .014 && lam ? 1 : 0; this.shatter(b, k, st) } }
  /** nodes of one body close to triangles of another */
  private couple() {
    const bs = this.bodies, old = this.side, side = new Map<number, number>(); this.pairs.length = 0
    for (let x = 0; x < bs.length; x++) for (let y = 0; y < bs.length; y++) {
      const a = bs[x], b = bs[y], own = x === y; if (own && !a.loose || a.skip === b && a.skipT > this.time || a.gone || b.gone || a.asleep && b.asleep) continue
      const r = Math.min(a.maxV + b.maxV, a.maxR + b.maxR + Math.hypot(a.vel[0] - b.vel[0], a.vel[1] - b.vel[1], a.vel[2] - b.vel[2])) * EVERY * DT * 1.15 + .07, al = a.lo, ah = a.hi, bl = b.lo, bh = b.hi; if (al[0] > bh[0] + r || ah[0] < bl[0] - r || al[1] > bh[1] + r || ah[1] < bl[1] - r || al[2] > bh[2] + r || ah[2] < bl[2] - r) continue
      if (a.asleep && b.maxV > .15) this.wake(a); if (b.asleep && a.maxV > .15) this.wake(b); if (a.asleep || b.asleep) continue
      // the nodes of a, the triangles of b
      // (a body against its own torn-off parts: only what is near those parts counts)
      let al_ = bl, ah_ = bh; if (own) { const L = [1e9, 1e9, 1e9], M = [-1e9, -1e9, -1e9], g = a.b.group; for (let i = 0; i < a.n; i++) if (a.comp[g[i]]) for (let c = 0; c < 3; c++) { const v = a.p[i * 3 + c]; if (v < L[c]) L[c] = v; if (v > M[c]) M[c] = v } al_ = L; ah_ = M }
      const nn: number[] = [], p = a.p, q = b.p, T = b.b.tris, nt: number[] = [], sg: number[] = [], wt: number[] = []
      for (let i = 0; i < a.n; i++) { const k = i * 3; if (p[k] > al_[0] - r && p[k] < ah_[0] + r && p[k + 1] > al_[1] - r && p[k + 1] < ah_[1] + r && p[k + 2] > al_[2] - r && p[k + 2] < ah_[2] + r) nn.push(i) }
      const ln = own ? nn.filter(i => a.comp[a.b.group[i]]) : nn, qa = own ? al_ : al, qh = own ? ah_ : ah
      const grp = b.b.group, comp = b.comp
      const wh = own ? [] : a.wheels.filter(w => !w.off && w.c[0] > bl[0] - w.r - r && w.c[0] < bh[0] + w.r + r && w.c[1] > bl[1] - w.r - r && w.c[1] < bh[1] + w.r + r && w.c[2] > bl[2] - w.r - r && w.c[2] < bh[2] + w.r + r)
      if (!nn.length && !wh.length) continue
      for (let t = 0; t < T.length; t += 3) {
        const pn = b.paneOf[t / 3]; if (pn >= 0 && b.glass[b.panes[pn]] >= 2) continue; const tc = own ? comp[grp[T[t]]] : 0      // (no glass there any more)
        const A = T[t] * 3, B = T[t + 1] * 3, C = T[t + 2] * 3, x0 = Math.min(q[A], q[B], q[C]) - r, x1 = Math.max(q[A], q[B], q[C]) + r; if (x1 < qa[0] || x0 > qh[0]) continue; const z0 = Math.min(q[A + 2], q[B + 2], q[C + 2]) - r, z1 = Math.max(q[A + 2], q[B + 2], q[C + 2]) + r; if (z1 < qa[2] || z0 > qh[2]) continue; const y0 = Math.min(q[A + 1], q[B + 1], q[C + 1]) - r, y1 = Math.max(q[A + 1], q[B + 1], q[C + 1]) + r; if (y1 < qa[1] || y0 > qh[1]) continue
        for (const i of tc ? nn : ln) { if (own && comp[a.b.group[i]] === tc) continue; const k = i * 3; if (p[k] < x0 || p[k] > x1 || p[k + 1] < y0 || p[k + 1] > y1 || p[k + 2] < z0 || p[k + 2] > z1) continue; const key = ((a.id * 1024 + b.id) * 512 + i) * 1024 + t / 3; let s = old.get(key); const d = this.depth(q, A, B, C, p[k], p[k + 1], p[k + 2]); if (s === undefined || Math.abs(d) > .16) s = d >= 0 ? 1 : -1; side.set(key, s); nt.push(i, t); sg.push(s) }
        for (const w of wh) if (w.c[0] > x0 - w.r && w.c[0] < x1 + w.r && w.c[1] > y0 - w.r && w.c[1] < y1 + w.r && w.c[2] > z0 - w.r && w.c[2] < z1 + w.r) wt.push(w.i, t)
      }
      if (nt.length || wt.length) this.pairs.push({ a, b, nt, sg, wt })
    }
    this.side = side
  }
  private depth(q: Float64Array, A: number, B: number, C: number, x: number, y: number, z: number) { const ux = q[B] - q[A], uy = q[B + 1] - q[A + 1], uz = q[B + 2] - q[A + 2], vx = q[C] - q[A], vy = q[C + 1] - q[A + 1], vz = q[C + 2] - q[A + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; return ((x - q[A]) * nx + (y - q[A + 1]) * ny + (z - q[A + 2]) * nz) / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12) }
  private contact(P: { a: Body; b: Body; nt: number[]; sg: number[]; wt: number[] }) {
    const { a, b, nt, sg, wt } = P, p = a.p, q = b.p, v = a.v, u = b.v, T = b.b.tris, TH = .014, mu = .35
    for (let e = 0, c = 0; e < nt.length; e += 2, c++) {
      const i = nt[e], k = i * 3, t = nt[e + 1], A = T[t] * 3, B = T[t + 1] * 3, C = T[t + 2] * 3
      const ux = q[B] - q[A], uy = q[B + 1] - q[A + 1], uz = q[B + 2] - q[A + 2], vx = q[C] - q[A], vy = q[C + 1] - q[A + 1], vz = q[C + 2] - q[A + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nn = nx * nx + ny * ny + nz * nz; if (nn < 1e-10) continue
      const wx = p[k] - q[A], wy = p[k + 1] - q[A + 1], wz = p[k + 2] - q[A + 2], l = 1 / Math.sqrt(nn); let d = (wx * nx + wy * ny + wz * nz) * l * sg[c]; if (d > TH || d < -.16) continue
      const g = ((uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz) / nn, h = ((wy * vz - wz * vy) * nx + (wz * vx - wx * vz) * ny + (wx * vy - wy * vx) * nz) / nn, f = 1 - g - h; if (g < -.03 || h < -.03 || f < -.03) continue
      // (h belongs to B, g to C)
      const s = l * sg[c]; nx *= s; ny *= s; nz *= s; const J = this.pair(a, i, 1, -1, 0, -1, 0, b, T[t], f, T[t + 1], h, T[t + 2], g, nx, ny, nz, TH - d, mu)
      // a head, a shoulder or a barrel against a window: it cracks, then lets them through
      if (J > 4) { const pn = b.paneOf[t / 3]; if (pn >= 0) { const k_ = b.panes[pn], lam = k_ === 'glassF'; b.knock[pn] += J; this.shatter(b, k_, b.knock[pn] > (lam ? 42 : 14) ? 2 : lam ? 1 : 0) } }
    }
    for (let e = 0; e < wt.length; e += 2) this.wheelTri(a, a.wheels[wt[e]], b, wt[e + 1])
  }
  /** push apart a node of a and a point of a triangle of b */
  private pair(a: Body, i: number, _w: number, _j: number, _x: number, _k: number, _y: number, b: Body, A: number, f: number, B: number, h: number, C: number, g: number, nx: number, ny: number, nz: number, d: number, mu: number): number {
    const v = a.v, u = b.v, k = i * 3, x = A * 3, y = B * 3, z = C * 3, mi = a.im[i], ma = b.im[A], mb = b.im[B], mc = b.im[C], w = mi + f * f * ma + h * h * mb + g * g * mc
    const rx = v[k] - u[x] * f - u[y] * h - u[z] * g, ry = v[k + 1] - u[x + 1] * f - u[y + 1] * h - u[z + 1] * g, rz = v[k + 2] - u[x + 2] * f - u[y + 2] * h - u[z + 2] * g, vn = rx * nx + ry * ny + rz * nz, want = Math.min(1.2, d * 40); if (vn >= want) return 0
    const J = (want - vn) / w, tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz, vt = Math.sqrt(tx * tx + ty * ty + tz * tz), c = vt > 1e-9 ? Math.min(vt / w, mu * J) / vt : 0, X = nx * J - tx * c, Y = ny * J - ty * c, Z = nz * J - tz * c
    v[k] += X * mi; v[k + 1] += Y * mi; v[k + 2] += Z * mi; u[x] -= X * f * ma; u[x + 1] -= Y * f * ma; u[x + 2] -= Z * f * ma; u[y] -= X * h * mb; u[y + 1] -= Y * h * mb; u[y + 2] -= Z * h * mb; u[z] -= X * g * mc; u[z + 1] -= Y * g * mc; u[z + 2] -= Z * g * mc
    if (vt > 1.5) { const e = c * vt * vt; a.scrape += e; const q = a.scrapeAt, s = Math.min(1, e / (a.scrape + 1e-9) * 2); q[0] += (a.p[k] - q[0]) * s; q[1] += (a.p[k + 1] - q[1]) * s; q[2] += (a.p[k + 2] - q[2]) * s }
    return J
  }
  // ------------------------------------------------------------ wheels
  private con = new Float64Array(8 * 10); private nc = 0
  private hit(nx: number, ny: number, nz: number, pen: number, x: number, y: number, z: number, ux: number, uy: number, uz: number, surf: number) { if (this.nc >= 8) return; const c = this.con, k = this.nc++ * 10; c[k] = nx; c[k + 1] = ny; c[k + 2] = nz; c[k + 3] = pen; c[k + 4] = x; c[k + 5] = y; c[k + 6] = z; c[k + 7] = ux * nx + uy * ny + uz * nz; c[k + 8] = surf; c[k + 9] = 0; this.cu[this.nc - 1] = [ux, uy, uz] }
  private cu: number[][] = []
  private wheel(b: Body, w: Wheel) {
    const q = w.def.hub, p = b.p, v = b.v, c = w.c, a = w.a, V = w.v, A = w.av, cw = w.cw, aw = w.aw; c[0] = c[1] = c[2] = a[0] = a[1] = a[2] = V[0] = V[1] = V[2] = A[0] = A[1] = A[2] = 0
    for (let n = 0; n < 4; n++) { const k = q[n] * 3, s = cw[n], t = aw[n]; for (let d = 0; d < 3; d++) { c[d] += p[k + d] * s; a[d] += p[k + d] * t; V[d] += v[k + d] * s; A[d] += v[k + d] * t } }
    let l = 1 / (Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) + 1e-9); a[0] *= l; a[1] *= l; a[2] *= l; l = a[0] * A[0] + a[1] * A[1] + a[2] * A[2]; A[0] -= l * a[0]; A[1] -= l * a[1]; A[2] -= l * a[2]
    const R = w.flat ? w.r - .055 : w.r, G = this.g; this.nc = 0
    // the ground: the lowest point of the tread and a little before and behind it
    const h0 = G.at(c[0], c[2]); if (c[1] - h0 < R + .45) {
      let nx = G.nx, ny = G.ny, nz = G.nz, bp = -1, bx = 0, by = 0, bz = 0, Nx = 0, Ny = 1, Nz = 0, sf = 0, an = a[0] * nx + a[1] * ny + a[2] * nz, dx = an * a[0] - nx, dy = an * a[1] - ny, dz = an * a[2] - nz, m = 1 / (Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9); dx *= m; dy *= m; dz *= m
      const fx = a[1] * dz - a[2] * dy, fy = a[2] * dx - a[0] * dz, fz = a[0] * dy - a[1] * dx, off = Math.max(-1, Math.min(1, -an * 4)) * w.hw
      for (let s = -1; s <= 1; s++) { const t = s * .46, C = Math.cos(t) * R, S = Math.sin(t) * R, x = c[0] + dx * C + fx * S + a[0] * off, y = c[1] + dy * C + fy * S + a[1] * off, z = c[2] + dz * C + fz * S + a[2] * off, h = G.at(x, z); let pen = (h - y) * G.ny; const sp = SURF[G.surf].bump; if (sp) pen += sp * rough(x, z); if (pen > bp && pen > 0) { bp = pen; bx = x; by = y; bz = z; Nx = G.nx; Ny = G.ny; Nz = G.nz; sf = G.surf } }
      if (bp > 0) this.hit(Nx, Ny, Nz, bp, bx, by, bz, 0, 0, 0, sf)
    }
    const near = this.close.get(b); if (near) for (let k = 0; k < near.length; k++) this.wheelSolid(w, this.solids[near[k]], R)
    w.load = 0; w.con = this.nc > 0; w.rough = 0; let T = w.drive, Fx = 0, Fy = 0, Fz = 0, Tx = 0, Ty = 0, Tz = 0, main = 0
    if (!this.nc) { w.ux *= .99; w.uy *= .99; w.slip = 0; w.fx = w.fy = 0; w.pen *= .98 } else {
      const C = this.con; for (let k = 1; k < this.nc; k++) if (C[k * 10 + 3] > C[main * 10 + 3]) main = k
      for (let k = 0; k < this.nc; k++) {
        const o = k * 10, nx = C[o], ny = C[o + 1], nz = C[o + 2], pen = C[o + 3], rx = C[o + 4] - c[0], ry = C[o + 5] - c[1], rz = C[o + 6] - c[2], U = this.cu[k], ar = A[0] * rx + A[1] * ry + A[2] * rz, vx = V[0] - a[0] * ar - U[0], vy = V[1] - a[1] * ar - U[1], vz = V[2] - a[2] * ar - U[2], vn = vx * nx + vy * ny + vz * nz
        const deep = R - w.rim - .012; let N = (w.flat ? 5e4 : 2.1e5 * this.tyreK) * pen - (w.flat ? 700 : 900) * vn; if (pen > deep) { N += 1.6e6 * (pen - deep) - 2500 * vn; if (!w.flat && !w.off && pen > deep + .022 && vn < -2.2) { w.flat = true; this.events.push({ t: EV.tyre, body: b.id, x: C[o + 4], y: C[o + 5], z: C[o + 6], e: 1, name: '' }) } } if (N <= 0) continue; if (N > 3e5) N = 3e5
        // along the rolling direction and across it
        let fx = a[1] * nz - a[2] * ny, fy = a[2] * nx - a[0] * nz, fz = a[0] * ny - a[1] * nx; const fl = Math.sqrt(fx * fx + fy * fy + fz * fz); let X = 0, Y = 0, sx = a[0], sy = a[1], sz = a[2]
        const S = SURF[C[o + 8]]; let mu = S.mu * (b.car?.grip ?? 1) * (1.06 - Math.min(.35, 2.2e-5 * Math.max(0, N - 2500))) * (w.flat ? .55 : 1)
        if (fl > .2) {
          fx /= fl; fy /= fl; fz /= fl; sx = ny * fz - nz * fy; sy = nz * fx - nx * fz; sz = nx * fy - ny * fx; const vl = vx * fx + vy * fy + vz * fz, vs = vx * sx + vy * sy + vz * sz, rr = w.w * R, loose = S.dust > .5, sgx = .10, sgy = .30, kp = loose ? .26 : .105, ap = loose ? .30 : .15
          if (k === main) {
            const ref = Math.max(Math.abs(vl), Math.abs(rr)), dx = rr - vl; w.ux = (w.ux + DT * dx) / (1 + DT * ref / sgx); w.uy = (w.uy - DT * vs) / (1 + DT * ref / sgy); if (ref < 1) { const m = 1.3 * sgx * kp, n = 1.3 * sgy * ap; if (w.ux > m) w.ux = m; else if (w.ux < -m) w.ux = -m; if (w.uy > n) w.uy = n; else if (w.uy < -n) w.uy = -n }
            const gx = w.ux / sgx / kp, gy = w.uy / sgy / ap, rho = Math.sqrt(gx * gx + gy * gy) + 1e-9, g = loose ? Math.sin(1.18 * Math.atan(4.0 * rho)) : Math.sin(1.42 * Math.atan(1.99 * rho)), F = mu * N * g / rho, damp = 1 / (1 + ref * 1.2); X = F * gx + 2400 * dx * damp; Y = F * gy - 2400 * vs * damp; const m = Math.sqrt(X * X + Y * Y), lim = mu * N; if (m > lim) { X *= lim / m; Y *= lim / m }
            w.slip = Math.sqrt(dx * dx + vs * vs); w.surf = C[o + 8]; w.vx = vl; w.fx = X; w.fy = Y; w.px = C[o + 4]; w.py = C[o + 5]; w.pz = C[o + 6]; w.pen = pen; w.rough = S.bump * Math.min(1, Math.abs(vl) * .2)
          } else { const dx = rr - vl, m = Math.sqrt(dx * dx + vs * vs) + .05; X = mu * N * dx / m; Y = -mu * N * vs / m }
          const roll = (S.roll * (1 + (w.flat ? 9 : 0)) * N * R) * Math.max(-1, Math.min(1, w.w * 2)); T -= X * R + roll
        } else { const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, m = Math.sqrt(tx * tx + ty * ty + tz * tz) + .05; fx = tx / m; fy = ty / m; fz = tz / m; X = -mu * .8 * N * Math.min(1, m); sx = sy = sz = 0; T -= Math.max(-1, Math.min(1, w.w)) * mu * N * .2 }
        w.load += N; const qx = nx * N + fx * X + sx * Y, qy = ny * N + fy * X + sy * Y, qz = nz * N + fz * X + sz * Y; Fx += qx; Fy += qy; Fz += qz; Tx += ry * qz - rz * qy; Ty += rz * qx - rx * qz; Tz += rx * qy - ry * qx
      }
    }
    // the wheel turns; the brake holds it against the hub
    const I = w.inertia; let om = w.w + T / I * DT; let used = 0
    if (w.brake > 0) {   // (the disc is held by the hub, which can turn a little itself)
      let zx = 0, zy = 0, zz = 0, ux = 0, uy = 0, uz = 0; const zw = w.zw; for (let n = 0; n < 4; n++) { const k = q[n] * 3, s = zw[n]; zx += p[k] * s; zy += p[k + 1] * s; zz += p[k + 2] * s; ux += v[k] * s; uy += v[k + 1] * s; uz += v[k + 2] * s }
      const wh = (a[0] * (zy * uz - zz * uy) + a[1] * (zz * ux - zx * uz) + a[2] * (zx * uy - zy * ux)) / (zx * zx + zy * zy + zz * zz + 1e-9), br = w.brake * DT / I, d = (om - wh) * .22; used = d > br ? -br : d < -br ? br : -d
    }
    om += used; w.w = om; w.ang += om * DT; if (w.ang > 628.3185) w.ang -= 628.3185; else if (w.ang < -628.3185) w.ang += 628.3185; const bt = -used * I / DT
    const ta = Tx * a[0] + Ty * a[1] + Tz * a[2]; Tx += (bt - ta) * a[0]; Ty += (bt - ta) * a[1]; Tz += (bt - ta) * a[2]; this.load(b, q, c, Fx, Fy, Fz, Tx, Ty, Tz)
  }
  /** a force at c and a turning moment, laid on four nodes as if they were one solid piece */
  load(b: Body, q: number[], c: number[], Fx: number, Fy: number, Fz: number, Tx: number, Ty: number, Tz: number) {
    const p = b.p, f = b.f, M = b.b.M; let m = 0, x = 0, y = 0, z = 0; for (let n = 0; n < q.length; n++) { const k = q[n] * 3, s = M[q[n]]; m += s; x += p[k] * s; y += p[k + 1] * s; z += p[k + 2] * s } x /= m; y /= m; z /= m
    const ax = c[0] - x, ay = c[1] - y, az = c[2] - z; Tx += ay * Fz - az * Fy; Ty += az * Fx - ax * Fz; Tz += ax * Fy - ay * Fx
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0; for (let n = 0; n < q.length; n++) { const k = q[n] * 3, s = M[q[n]], X = p[k] - x, Y = p[k + 1] - y, Z = p[k + 2] - z; xx += s * (Y * Y + Z * Z); yy += s * (X * X + Z * Z); zz += s * (X * X + Y * Y); xy -= s * X * Y; xz -= s * X * Z; yz -= s * Y * Z }
    const A = yy * zz - yz * yz, B = xz * yz - xy * zz, C = xy * yz - xz * yy, det = xx * A + xy * B + xz * C; if (Math.abs(det) < 1e-9) return
    const D = xx * zz - xz * xz, E = xy * xz - xx * yz, F = xx * yy - xy * xy, wx = (A * Tx + B * Ty + C * Tz) / det, wy = (B * Tx + D * Ty + E * Tz) / det, wz = (C * Tx + E * Ty + F * Tz) / det
    for (let n = 0; n < q.length; n++) { const k = q[n] * 3, s = M[q[n]], X = p[k] - x, Y = p[k + 1] - y, Z = p[k + 2] - z; f[k] += s * (Fx / m + wy * Z - wz * Y); f[k + 1] += s * (Fy / m + wz * X - wx * Z); f[k + 2] += s * (Fz / m + wx * Y - wy * X) }
  }
  private wheelSolid(w: Wheel, s: Solid, R: number) {
    if (!s.on) return; const c = w.c, a = w.a, m = s.m, dx = c[0] - s.x, dy = c[1] - s.y, dz = c[2] - s.z; if (dx * dx + dy * dy + dz * dz > (s.rad + R + .2) ** 2) return
    let x = m[0] * dx + m[1] * dy + m[2] * dz, y = m[3] * dx + m[4] * dy + m[5] * dz, z = m[6] * dx + m[7] * dy + m[8] * dz, px: number, py: number, pz: number
    if (s.kind === 0) { px = x < -s.hx ? -s.hx : x > s.hx ? s.hx : x; py = y < -s.hy ? -s.hy : y > s.hy ? s.hy : y; pz = z < -s.hz ? -s.hz : z > s.hz ? s.hz : z } else { const r = Math.sqrt(x * x + z * z), q = r > s.r ? s.r / r : 1; px = x * q; pz = z * q; py = y < -s.h ? -s.h : y > s.h ? s.h : y }
    let ex = x - px, ey = y - py, ez = z - pz; const L = Math.sqrt(ex * ex + ey * ey + ez * ez); if (L < 1e-6) { if (this.probe(s, c[0], c[1], c[2], 0)) { const q = this.q; this.hit(q[0], q[1], q[2], Math.min(.2, R + q[3]), c[0] - q[0] * R, c[1] - q[1] * R, c[2] - q[2] * R, 0, 0, 0, s.mat) } return }
    if (L > R + w.hw) return; ex /= L; ey /= L; ez /= L; const nx = m[0] * ex + m[3] * ey + m[6] * ez, ny = m[1] * ex + m[4] * ey + m[7] * ez, nz = m[2] * ex + m[5] * ey + m[8] * ez, an = a[0] * nx + a[1] * ny + a[2] * nz, reach = Math.sqrt(Math.max(0, 1 - an * an)) * R + Math.abs(an) * w.hw, pen = reach - L; if (pen <= 0) return
    const X = c[0] - nx * L, Y = c[1] - ny * L, Z = c[2] - nz * L, U = s.moving ? this.at(s, X, Y, Z) : ZERO; this.hit(nx, ny, nz, pen, X, Y, Z, U[0], U[1], U[2], s.mat)
  }
  /** a tyre on somebody's bodywork */
  private wheelTri(a: Body, w: Wheel, b: Body, t: number) {
    const T = b.b.tris, A = T[t], B = T[t + 1], C = T[t + 2], q = b.p, c = w.c, r = tri(q, A * 3, B * 3, C * 3, c[0], c[1], c[2]), R = w.flat ? w.r - .055 : w.r; let nx = c[0] - r[0], ny = c[1] - r[1], nz = c[2] - r[2]; const L = Math.sqrt(nx * nx + ny * ny + nz * nz); if (L < .02 || L > R) return; nx /= L; ny /= L; nz /= L
    const ax = w.a, an = ax[0] * nx + ax[1] * ny + ax[2] * nz, pen = Math.sqrt(Math.max(0, 1 - an * an)) * R + Math.abs(an) * w.hw - L; if (pen <= 0) return
    const u = b.v, f = r[3], h = r[4], g = r[5], V = w.v, ux = u[A * 3] * f + u[B * 3] * h + u[C * 3] * g, uy = u[A * 3 + 1] * f + u[B * 3 + 1] * h + u[C * 3 + 1] * g, uz = u[A * 3 + 2] * f + u[B * 3 + 2] * h + u[C * 3 + 2] * g; let rx = V[0] - ux, ry = V[1] - uy, rz = V[2] - uz; const vn = rx * nx + ry * ny + rz * nz; const M = b.b.M, mt = f * M[A] + h * M[B] + g * M[C], N = Math.min(1.2e5, Math.max(0, 1.3e5 * pen - Math.min(900, mt * 300) * vn)); if (N <= 0) return
    // rolling: the tread moves with the wheel
    const fx = ax[1] * nz - ax[2] * ny, fy = ax[2] * nx - ax[0] * nz, fz = ax[0] * ny - ax[1] * nx, wr = w.w * R; rx -= vn * nx + fx * wr; ry -= vn * ny + fy * wr; rz -= vn * nz + fz * wr; const vt = Math.sqrt(rx * rx + ry * ry + rz * rz), k = .7 * N / (vt + .4), X = nx * N - rx * k, Y = ny * N - ry * k, Z = nz * N - rz * k
    w.w += (rx * fx + ry * fy + rz * fz) * k * R / w.inertia * DT; const hub = w.def.hub, v = a.v, im = a.im; let m = 0; for (const i of hub) m += a.b.M[i]; const s = DT / m; for (const i of hub) { v[i * 3] += X * s; v[i * 3 + 1] += Y * s; v[i * 3 + 2] += Z * s }
    void im; for (const [i, e] of [[A, f], [B, h], [C, g]] as const) { const d = DT * e * b.im[i]; u[i * 3] -= X * d; u[i * 3 + 1] -= Y * d; u[i * 3 + 2] -= Z * d }
  }
}
const ZERO = [0, 0, 0]
/** fine bumps of loose ground, -1..1 */
function rough(x: number, z: number) { return Math.sin(x * 7.1 + Math.sin(z * 5.3)) * .5 + Math.sin(z * 9.7 + Math.sin(x * 4.1) * 1.7) * .5 }
/** the point of a triangle closest to x, y, z, and its weights */
function tri(q: Float64Array, A: number, B: number, C: number, x: number, y: number, z: number): number[] {
  const abx = q[B] - q[A], aby = q[B + 1] - q[A + 1], abz = q[B + 2] - q[A + 2], acx = q[C] - q[A], acy = q[C + 1] - q[A + 1], acz = q[C + 2] - q[A + 2], apx = x - q[A], apy = y - q[A + 1], apz = z - q[A + 2], d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz, R = (b: number, c: number) => [q[A] + abx * b + acx * c, q[A + 1] + aby * b + acy * c, q[A + 2] + abz * b + acz * c, 1 - b - c, b, c]
  if (d1 <= 0 && d2 <= 0) return R(0, 0); const bpx = x - q[B], bpy = y - q[B + 1], bpz = z - q[B + 2], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return R(1, 0); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return R(d1 / (d1 - d3), 0)
  const cpx = x - q[C], cpy = y - q[C + 1], cpz = z - q[C + 2], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return R(0, 1); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return R(0, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return R(1 - w, w) } const den = 1 / (va + vb + vc); return R(vb * den, vc * den)
}
