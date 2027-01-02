/** The crash-test dummy: eighteen nodes, limbs that fold, a belt, a seat, and a meter in its head. */
import { Body, DT } from './body.ts'
import type { BodyDef } from './types.ts'
import type { World } from './world.ts'
// from the middle of the head: left, up, forward (m), kg
const N: Record<string, [number, number, number, number]> = {
  top: [0, .10, -.01, 1.5], face: [0, -.04, .09, 1.5], nape: [0, -.04, -.09, 1.5], neck: [0, -.19, -.05, 2.5], shL: [.19, -.25, -.07, 5], shR: [-.19, -.25, -.07, 5], chest: [0, -.34, .07, 7], back: [0, -.42, -.14, 6], belly: [0, -.60, .07, 5], hipL: [.13, -.69, -.05, 9], hipR: [-.13, -.69, -.05, 9],
  elL: [.27, -.47, .12, 2], haL: [.15, -.40, .36, 1.4], elR: [-.27, -.47, .12, 2], haR: [-.15, -.40, .36, 1.4], knL: [.15, -.60, .38, 6], ftL: [.14, -.88, .58, 3], knR: [-.15, -.60, .38, 6], ftR: [-.14, -.88, .58, 3],
}
export const DN = Object.keys(N), DI = (s: string) => DN.indexOf(s)
/** what is drawn: each piece runs from one node to another */
export const LIMBS: [string, string][] = [['neck', 'top'], ['belly', 'neck'], ['hipR', 'hipL'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'], ['hipL', 'knL'], ['knL', 'ftL'], ['hipR', 'knR'], ['knR', 'ftR']]
/** wheel: its middle and its axis, for the hands */
export function dummyDef(eye: number[], wheel?: number[][]): BodyDef {
  const pos = DN.map(k => [eye[0] + N[k][0], eye[1] + N[k][1], eye[2] + N[k][2]])
  if (wheel) for (const [s, q] of [['L', 1], ['R', -1]] as const) { // hands at ten and two, elbows hanging where the arms' lengths put them
    const c = wheel[0], S = pos[DI('sh' + s)], a = wheel[1], al = Math.hypot(a[0], a[1], a[2]), t = [0, -a[2] / al, a[1] / al], up = t[1] < 0 ? -1 : 1, h = [c[0] + q * .165, c[1] + up * t[1] * .075, c[2] + up * t[2] * .075 - .045], d = h.map((v, i) => v - S[i]), l = Math.hypot(d[0], d[1], d[2]), m = Math.min(l, .555), H = S.map((v, i) => v + d[i] / l * m), x = (m * m + .296 ** 2 - .27 ** 2) / 2 / m, r = Math.sqrt(Math.max(1e-4, .296 ** 2 - x * x)), o = [q * .45, -1, -.1], k = (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]) / l / l, n = o.map((v, i) => v - d[i] * k), nl = Math.hypot(n[0], n[1], n[2]); pos[DI('ha' + s)] = H; pos[DI('el' + s)] = S.map((v, i) => v + d[i] / l * x + n[i] / nl * r)
  }
  const beams: [number, number, string][] = [], B = (a: string, b: string, c: string) => beams.push([DI(a), DI(b), c]), all = (l: string[], c: string) => l.forEach((a, i) => l.slice(i + 1).forEach(b => B(a, b, c)))
  all(['top', 'face', 'nape', 'neck'], 'dhead'); for (const h of ['top', 'face', 'nape']) for (const s of ['shL', 'shR', 'back', 'chest']) B(h, s, 'dneck'); all(['neck', 'shL', 'shR', 'chest', 'back'], 'dbone'); all(['belly', 'hipL', 'hipR'], 'dbone'); for (const a of ['chest', 'back', 'shL', 'shR']) for (const b of ['belly', 'hipL', 'hipR']) B(a, b, 'dspine')
  for (const s of ['L', 'R']) { B('sh' + s, 'el' + s, 'dbone'); B('el' + s, 'ha' + s, 'dbone'); B('hip' + s, 'kn' + s, 'dbone'); B(s === 'L' ? 'hipR' : 'hipL', 'kn' + s, 'dspine'); B('belly', 'kn' + s, 'dlimp'); B('kn' + s, 'ft' + s, 'dbone'); B('hip' + s, 'ft' + s, 'dlimp'); B('chest', 'el' + s, 'dlimp'); B('back', 'el' + s, 'dlimp'); B('sh' + s, 'ha' + s, 'dlimp'); B('chest', 'ha' + s, 'dlimp') } B('knL', 'knR', 'dlimp'); B('ftL', 'ftR', 'dlimp')
  return { id: 'dummy', name: 'dummy', pos, mass: DN.map(k => N[k][3]), groups: DN.map(() => 'b'), zones: DN.map(() => 'b'), names: DN, beams, joints: [], tris: [], wheels: [], glass: {}, engine: [], rad: [], tank: [], eye, parts: [], drive: '', nose: 0, tail: 0, W: 1 }
}
/** between two bodies. way: 0 both ways, 1 only pushes, 2 only pulls */
export interface Link { a: Body; i: number; b: Body; j: number; L: number; k: number; d: number; way: number }
export class Dummy {
  b: Body; car: Body; belt = true; links: Link[] = []; out = false; headG = 0; peak = 0; far = 0; private hv = [0, 0, 0]; private t = 0
  constructor(b: Body, car: Body) { this.b = b; this.car = car; b.muNode = .6; b.host = car }
  /** sat down and strapped in; both bodies must stand as built */
  sit(W: World, belt: boolean) {
    { const q = this.car.frame(); this.ax = { l: q.l, u: q.u, f: q.f } }
    this.belt = belt; this.out = false; this.b.host = this.car; this.car.rider = this.b; this.b.skipT = 0; this.past.length = 0; this.bag = 0; this.bagT = -1; this.headG = this.peak = this.far = 0; W.links = W.links.filter(l => l.a !== this.b); const P = this.b.b.P, Q = this.car.b.P, d = this.car.b.def, D = (i: number, j: number) => Math.hypot(P[i * 3] - Q[j * 3], P[i * 3 + 1] - Q[j * 3 + 1], P[i * 3 + 2] - Q[j * 3 + 2]), L = this.links = [] as Link[], cell = d.zones.map((z, j) => [z, j] as const).filter(([z, j]) => d.groups[j] === 'b' && (z === 'cell' || z === 'roof')).map(q => q[1])
    for (let i = 0; i < DN.length; i++) { const n = DN[i], near = cell.map(j => [D(i, j), j]).filter(q => q[0] < 1.15).sort((a, b) => a[0] - b[0]).slice(0, 7), sit = /hip|back|ft|kn|sh|belly/.test(n); for (const [l, j] of near) { if (!belt && (Q[j * 3 + 2] > P[i * 3 + 2] + .02 || Q[j * 3 + 1] > P[i * 3 + 1] + .1)) continue;      // (nothing holds him from ahead or above)
       L.push({ a: this.b, i, b: this.car, j, L: sit ? l * .995 : l * .52, k: sit ? 2.6e4 : 2.2e4, d: 160, way: 1 }) } }
    // hands on the wheel, as long as they can hold on; feet on the pedals
    for (const h of ['haL', 'haR']) { const i = DI(h), q = cell.map(j => [D(i, j), j]).sort((a, b) => a[0] - b[0]).slice(0, 3); for (const [l, j] of q) L.push({ a: this.b, i, b: this.car, j, L: l, k: 900, d: 20, way: 0 }) }
    if (belt) { const S = d.eye[0] > 0 ? 'L' : 'R', nm = (s: string) => d.names.indexOf(s), up = nm('bp1' + S), lo = [nm('bp0' + S), nm('fl20'), nm('fl21'), nm('fl10'), nm('fl11')].filter(j => j >= 0); for (const h of ['hipL', 'hipR', 'belly']) for (const j of lo) L.push({ a: this.b, i: DI(h), b: this.car, j, L: D(DI(h), j) + .012, k: 6e4, d: 420, way: 2 }); for (const h of ['sh' + S, 'chest', 'back']) L.push({ a: this.b, i: DI(h), b: this.car, j: up, L: D(DI(h), up) + .008, k: 9e4, d: 500, way: 2 }); for (const h of ['chest', S === 'L' ? 'shR' : 'shL']) for (const j of lo.slice(2)) L.push({ a: this.b, i: DI(h), b: this.car, j, L: D(DI(h), j) + .010, k: 6e4, d: 300, way: 2 }) }
    W.links.push(...L)
  }
  private ax = { l: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] }; private fl: number[] = []; private cw: number[] = []; private zc = .9; private yc = .7; private o0 = [0, 0, 0]
  /** the dashboard: it slopes, so what is not strapped down rides up it. Below it the bulkhead */
  dash() {
    const c = this.car; if (this.out || c.gone || c.asleep || this.b.gone) return; if (!this.fl.length) { const nm = c.b.def.names, P = c.b.P, at = (s: string) => nm.indexOf(s); this.fl = ['fl10', 'fl13', 'fl30', 'fl33'].map(at); this.cw = ['co0', 'co1', 'co2', 'co3', 'hp1L', 'hp1R', 'fl00', 'fl01', 'fl02', 'fl03', 'fl10', 'fl11', 'fl12', 'fl13', 'fl20', 'fl21', 'fl22', 'fl23', 'bp0L', 'bp0R'].map(at).filter(i => i >= 0); this.o0 = [0, 1, 2].map(k => this.fl.reduce((s, i) => s + P[i * 3 + k] / 4, 0)); this.zc = P[at('co1') * 3 + 2] - this.o0[2]; this.yc = P[at('co1') * 3 + 1] - this.o0[1] }
    const q = c.p, w = c.v, p = this.b.p, v = this.b.v, M = this.b.b.M, { u, f } = this.ax; let ox = 0, oy = 0, oz = 0, cx = 0, cy = 0, cz = 0; for (const i of this.fl) { ox += q[i * 3] / 4; oy += q[i * 3 + 1] / 4; oz += q[i * 3 + 2] / 4 } let m_ = 0; for (const i of this.cw) { const m = c.b.M[i]; m_ += m; cx += w[i * 3] * m; cy += w[i * 3 + 1] * m; cz += w[i * 3 + 2] * m } cx /= m_; cy /= m_; cz /= m_; if (this.bag > 0) this.cushion(ox, oy, oz, cx, cy, cz); let X = 0, Y = 0, Z = 0
    const z0 = this.zc - .42, y0 = .18, z1 = this.zc + .06, y1 = this.yc + .01, L = Math.hypot(z1 - z0, y1 - y0), nz = -(y1 - y0) / L, ny = (z1 - z0) / L
    for (let k = 0; k < p.length; k += 3) { const x = p[k] - ox, y = p[k + 1] - oy, z = p[k + 2] - oz, h = x * u[0] + y * u[1] + z * u[2], e = x * f[0] + y * f[1] + z * f[2]; let d = 0, a = 0, b = 0; if (h > y1 || e < z0) continue; if (h > y0) { d = -((e - z0) * nz + (h - y0) * ny); a = nz; b = ny; if (e > z1 + .1) { d = y1 - h; a = 0; b = 1 } } else { d = e - this.zc + .04; a = -1 } if (d <= 0) continue
      const nx = f[0] * a + u[0] * b, n1 = f[1] * a + u[1] * b, n2 = f[2] * a + u[2] * b, vn = (v[k] - cx) * nx + (v[k + 1] - cy) * n1 + (v[k + 2] - cz) * n2, j = Math.min(1.5, d * 25) - vn; if (j <= 0) continue; const m = M[k / 3] * j; v[k] += nx * j; v[k + 1] += n1 * j; v[k + 2] += n2 * j; X -= nx * m; Y -= n1 * m; Z -= n2 * m }
    if (X || Y || Z) { let m = 0; for (const i of this.cw) m += c.b.M[i]; for (const i of this.cw) { w[i * 3] += X / m; w[i * 3 + 1] += Y / m; w[i * 3 + 2] += Z / m } }
  }
  /** the airbag: 0 folded away, 1 full */ bag = 0; private bagT = -1; private bc: number[] | null = null
  private cushion(ox: number, oy: number, oz: number, cx: number, cy: number, cz: number) {
    const s = (this.car.b.def as any).steerC; if (!s) return; this.bc ??= [s[0][0] - this.o0[0], s[0][1] - this.o0[1] + .06, s[0][2] - this.o0[2] - .17]; const { l, u, f } = this.ax, b = this.bc, R = .30 * this.bag, X = ox + l[0] * b[0] + u[0] * b[1] + f[0] * b[2], Y = oy + l[1] * b[0] + u[1] * b[1] + f[1] * b[2], Z = oz + l[2] * b[0] + u[2] * b[1] + f[2] * b[2], p = this.b.p, v = this.b.v, g = this.b.f, k0 = this.bagT < .16 ? 1 : Math.max(0, 1 - (this.bagT - .16) * 3); if (k0 <= 0) return
    for (const i of [0, 1, 2, 3, 6, 7]) { const k = i * 3, x = p[k] - X, y = p[k + 1] - Y, z = p[k + 2] - Z, d = Math.hypot(x, y, z) + 1e-6; if (d > R) continue; const nx = x / d, ny = y / d, nz = z / d, vn = (v[k] - cx) * nx + (v[k + 1] - cy) * ny + (v[k + 2] - cz) * nz, F = Math.max(0, k0 * (i < 4 ? 1 : 2.4) * (5200 * (R - d) - 130 * vn)); g[k] += nx * F; g[k + 1] += ny * F; g[k + 2] += nz * F }
  }
  calm() { const v = this.b.v; this.hv = [v[0], v[1], v[2]]; this.peak = this.headG = 0 }
  private past: number[][] = []
  private leave(W: World) { const p = this.b.p; this.out = true; this.b.host = null; this.car.rider = null; W.links = W.links.filter(l => l.a !== this.b); W.events.push({ t: 7, body: this.b.id, x: p[0], y: p[1], z: p[2], e: 0, name: 'out' }) }
  /** every few steps: how hard the head is stopped, and whether he is still in the car */
  watch(W: World, steps: number) {
    const v = this.b.v, dt = steps * DT; let g = 0; for (let c = 0; c < 3; c++) { const u = (v[c] * 1.5 + v[3 + c] * 1.5 + v[6 + c] * 1.5) / 4.5; g += (u - this.hv[c]) ** 2; this.hv[c] = u } g = Math.sqrt(g) / dt / 9.81; this.headG += (g - this.headG) * .5; if (this.headG > this.peak) this.peak = this.headG
    { const q = this.car.frame(); this.ax = { l: q.l, u: q.u, f: q.f } }
    if (!this.belt && !this.out && !this.b.asleep) {      // nothing to hold him: the car stops, he does not
      this.past.push(this.car.vel.slice()); if (this.past.length > 45) this.past.shift(); const w = this.car, e = this.ax.f, M = this.b.b.M; let x = 0, y = 0, z = 0, m = 0; for (let i = 0; i < 11; i++) { m += M[i]; x += v[i * 3] * M[i]; y += v[i * 3 + 1] * M[i]; z += v[i * 3 + 2] * M[i] } x /= m; y /= m; z /= m; const r = (x - w.vel[0]) * e[0] + (y - w.vel[1]) * e[1] + (z - w.vel[2]) * e[2]
      if (r > 7.5) { const q0 = this.past[0], k0 = .95 / (1 + Math.hypot(q0[0], q0[2]) / 75); x = q0[0] * k0; z = q0[2] * k0; const h = Math.hypot(x, z), up = Math.max(y, h * .21 + 1.1), o = this.b.com, p = this.b.p; this.b.bounds(); for (let i = 0; i < this.b.n; i++) { const k = i * 3, a = p[k + 1] - o[1], q = 1 + a * .09; v[k] = x * q; v[k + 1] = up - ((p[k] - o[0]) * x + (p[k + 2] - o[2]) * z) / (h + .1) * h * .09; v[k + 2] = z * q } W.shatter(this.car, 'glassF', 2); this.b.skip = this.car; this.b.skipT = W.time + Math.min(.45, 3.2 / (h + 1)); this.leave(W) }
    }
    { const c = this.car.car, e = this.ax.f; if (this.bagT >= 0) { this.bagT += dt; const t = this.bagT; this.bag = t < .03 ? t / .03 : t < .14 ? 1 : Math.max(.42, 1 - (t - .14) * .55) } else if (this.belt && !this.out && c && c.g[0] * e[0] + c.g[1] * e[1] + c.g[2] * e[2] < -9) { this.bagT = 0; W.events.push({ t: 9, body: this.b.id, x: this.b.p[0], y: this.b.p[1], z: this.b.p[2], e: 0, name: 'bag' }) } }
    if ((this.t += steps) < 40) return; this.t = 0; const q = this.car.frame(), p = this.b.p, i = DI('back') * 3, x = p[i] - q.o[0], y = p[i + 1] - q.o[1], z = p[i + 2] - q.o[2], a = Math.abs(x * q.l[0] + y * q.l[1] + z * q.l[2]), h = x * q.u[0] + y * q.u[1] + z * q.u[2], f = x * q.f[0] + y * q.f[1] + z * q.f[2]; if (!this.out && (a > 1.15 || h > 1.75 || h < -.45 || f > 1.75 || f < -2.2)) this.leave(W); if (this.out) this.far = Math.max(this.far, Math.hypot(p[i] - q.o[0], p[i + 2] - q.o[2]))
  }
}
