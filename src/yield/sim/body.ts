import { build, DT, type Built } from './build.ts'
import type { BodyDef, WheelDef } from './types.ts'
import { kernel } from './kernel.ts'
/** one wheel on its four hub nodes */
export class Wheel {
  def: WheelDef; i: number; w = 0; ang = 0; ux = 0; uy = 0; load = 0; slip = 0; surf = 0; flat = false; off = false; hot = 0; inertia: number; r: number; hw: number; rim: number
  c = [0, 0, 0]; a = [1, 0, 0]; v = [0, 0, 0]; av = [0, 0, 0]; cw = new Float64Array(4); aw = new Float64Array(4); zw = new Float64Array(4); drive = 0; brake = 0; fx = 0; fy = 0; vx = 0; pen = 0; Ld = 0; F0 = 0; len = 0; px = 0; py = 0; pz = 0; comp = 0; spin = 0; rough = 0; con = false; ins = 0
  constructor(d: WheelDef, i: number, P: Float64Array) {
    this.def = d; this.i = i; this.r = d.r; this.hw = d.w / 2; this.rim = d.r * .70; this.inertia = 16 * d.r * d.r * .62
    // where the middle and the axis are, as weights of the four nodes
    const q = d.hub, o = [P[q[0] * 3], P[q[0] * 3 + 1], P[q[0] * 3 + 2]], e = [1, 2, 3].map(k => [0, 1, 2].map(c => P[q[k] * 3 + c] - o[c])); const inv = inv3(e), W = (d_: number[], point: boolean, out: Float64Array) => { const w = [0, 1, 2].map(k => d_[0] * inv[0][k] + d_[1] * inv[1][k] + d_[2] * inv[2][k]); out[1] = w[0]; out[2] = w[1]; out[3] = w[2]; out[0] = (point ? 1 : 0) - w[0] - w[1] - w[2] }
    W([d.c[0] - o[0], d.c[1] - o[1], d.c[2] - o[2]], true, this.cw); W([1, 0, 0], false, this.aw); W([0, 0, 1], false, this.zw)
    const s = d.strut; this.Ld = Math.hypot(P[s[0] * 3] - P[s[1] * 3], P[s[0] * 3 + 1] - P[s[1] * 3 + 1], P[s[0] * 3 + 2] - P[s[1] * 3 + 2])
  }
}
/** rows of e are vectors; x = w . e  ->  w = x . inv(e) */
function inv3(e: number[][]) { const [a, b, c] = e, d = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); return [[(b[1] * c[2] - b[2] * c[1]) / d, (a[2] * c[1] - a[1] * c[2]) / d, (a[1] * b[2] - a[2] * b[1]) / d], [(b[2] * c[0] - b[0] * c[2]) / d, (a[0] * c[2] - a[2] * c[0]) / d, (a[2] * b[0] - a[0] * b[2]) / d], [(b[0] * c[1] - b[1] * c[0]) / d, (a[1] * c[0] - a[0] * c[1]) / d, (a[0] * b[1] - a[1] * b[0]) / d]] }

export class Body {
  b: Built; id: number; n: number; p: Float64Array; v: Float64Array; f: Float64Array; im: Float64Array; /** per beam: rest length, stiffness, damping, yield force */ Q: Float64Array; /** byte offsets of its two nodes */ IJ: Int32Array; /** the beam loop in WebAssembly, where there is one */ fast: (() => void) | null = null; T: Float64Array; X: Uint8Array; hurt: Float64Array; wheels: Wheel[]; mass = 0; kind: 'car' | 'prop' | 'dummy'
  lo = [0, 0, 0]; hi = [0, 0, 0]; asleep = false; still = 0; near: number[] = []; solids: number[] = []; broken: Uint8Array; work = 0; workAt = [0, 0, 0]; scrape = 0; scrapeAt = [0, 0, 0]; scrapeN = [0, 1, 0]; glass: Record<string, number>; glassL: Record<string, number[]>; maxV = 0; /** fastest node against the body as a whole */ maxR = 0; vel = [0, 0, 0]; com = [0, 0, 0]; car: any = null; /** a dummy's car, while it sits in it */ host: Body | null = null; /** who sits in this car */ rider: Body | null = null; /** passes through this one, until then */ skip: Body | null = null; skipT = 0; /** how much stronger or weaker than real metal */ str = 1; muNode = .42; peakG = 0; drag = 0; gone = false; brokenBeams = 0; /** which pieces still hold together: one number per group */ comp: Uint8Array; loose = false; torn = false; paneOf: Int8Array; panes: string[]; /** knocks each pane has had */ knock: Float64Array
  constructor(def: BodyDef | Built, id: number, kind: 'car' | 'prop' | 'dummy') {
    const b = this.b = 'nb' in def ? def : build(def); this.id = id; this.kind = kind; this.n = b.n; const sz = [b.n * 24, b.n * 24, b.n * 24, b.nb * 32, b.nb * 8], kn = kernel(sz, (e, fe) => this.onYield(e, fe)), M_ = kn?.buf ?? new ArrayBuffer(sz.reduce((a, c) => a + c, 0)); let o = 0; const F6 = (k: number) => { const a = new Float64Array(M_, o, sz[k] / 8); o += sz[k]; return a }; this.p = F6(0); this.p.set(b.P); this.v = F6(1); this.f = F6(2); this.im = b.M.map(m => 1 / m); this.Q = F6(3); this.IJ = new Int32Array(M_, o, b.nb * 2); for (let e = 0; e < b.nb; e++) { this.IJ[e * 2] = b.I[e] * 24; this.IJ[e * 2 + 1] = b.J[e] * 24 } if (kn) this.fast = () => kn.run(b.two, b.nb); this.whole(); this.T = new Float64Array(b.nb); this.X = new Uint8Array(b.nb); this.hurt = new Float64Array(b.n); this.broken = new Uint8Array(b.jointNames.length); this.wheels = b.def.wheels.map((w, i) => new Wheel(w, i, b.P)); for (const m of b.M) this.mass += m
    this.comp = new Uint8Array(b.groupNames.length); this.panes = Object.keys(b.def.glass); this.knock = new Float64Array(this.panes.length); this.paneOf = new Int8Array(b.tris.length / 3).fill(-1); for (const [t, n] of b.def.panes ?? []) this.paneOf[t] = this.panes.indexOf(n)
    this.glass = {}; this.glassL = {}; for (const k in b.def.glass) { this.glass[k] = 0; this.glassL[k] = quad(b.P, b.def.glass[k]) }
  }
  peakStill() { for (const w of this.wheels) if (Math.abs(w.w) > .3) return false; return true }
  /** what hangs on what, after something let go */
  pieces() {
    const b = this.b, n = b.groupNames.length, to = Array.from({ length: n }, (_, i) => i), find = (i: number): number => to[i] === i ? i : (to[i] = find(to[i])); this.torn = false
    b.jointRange.forEach(([s, e], g) => { if (this.broken[g] || b.F[s] & 1) return; for (let k = s; k < e; k++) { const x = find(b.group[b.I[k]]), y = find(b.group[b.J[k]]); if (x !== y) to[x] = y } }); const main = find(b.groupNames.indexOf('b')); this.loose = false; for (let i = 0; i < n; i++) { const c = find(i); this.comp[i] = c === main ? 0 : c + 1; if (c !== main && !b.groupNames[i].startsWith('hub')) this.loose = true }
  }
  /** set by the world: a beam is past its limit. True if it tore */
  onYield: (e: number, fe: number) => boolean = () => false
  private whole() { const b = this.b, Q = this.Q; for (let e = 0, k = 0; e < b.nb; e++, k += 4) { Q[k] = b.L[e]; Q[k + 1] = b.K[e]; Q[k + 2] = b.D[e]; Q[k + 3] = b.Y[e] * this.str } }
  strength(s: number) { const r = s / this.str; if (r === 1) return; this.str = s; for (let k = 3; k < this.Q.length; k += 4) this.Q[k] *= r }
  joint(name: string) { return this.b.jointNames.indexOf(name) }
  /** as new, standing at x, y, z and looking along yaw (0 = +z); up to the metre where its lowest point was at 0 */
  place(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0) {
    const b = this.b, P = b.P, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll)
    for (let i = 0; i < this.n; i++) { let a = P[i * 3], c = P[i * 3 + 1], d = P[i * 3 + 2], t = a * cr - c * sr; c = a * sr + c * cr; a = t; t = c * cp - d * sp; d = c * sp + d * cp; c = t; this.p[i * 3] = x + a * cy + d * sy; this.p[i * 3 + 1] = y + c; this.p[i * 3 + 2] = z - a * sy + d * cy }
    this.v.fill(0); this.whole(); this.T.fill(0); this.X.fill(0); this.hurt.fill(0); this.broken.fill(0); this.brokenBeams = 0; for (const k in this.glass) this.glass[k] = 0; this.asleep = false; this.still = 0; this.work = this.scrape = 0; this.peakG = 0; this.gone = false; this.comp.fill(0); this.knock.fill(0); this.loose = this.torn = false
    for (const w of this.wheels) { w.w = w.ux = w.uy = w.load = w.slip = 0; w.flat = w.off = false; w.hot = 0 }
    this.bounds()
  }
  push(vx: number, vy: number, vz: number) { for (let i = 0; i < this.n; i++) { this.v[i * 3] += vx; this.v[i * 3 + 1] += vy; this.v[i * 3 + 2] += vz } const s = this.frame().f; for (const w of this.wheels) w.w += (vx * s[0] + vy * s[1] + vz * s[2]) / w.r; this.bounds(); this.car?.calm(); this.asleep = false; this.still = 0 }
  /** spin about an axis through the middle (rad/s) */
  turn(wx: number, wy: number, wz: number) { this.bounds(); const c = this.com; for (let i = 0; i < this.n; i++) { const x = this.p[i * 3] - c[0], y = this.p[i * 3 + 1] - c[1], z = this.p[i * 3 + 2] - c[2]; this.v[i * 3] += wy * z - wz * y; this.v[i * 3 + 1] += wz * x - wx * z; this.v[i * 3 + 2] += wx * y - wy * x } }
  bounds() {
    const p = this.p, v = this.v, M = this.b.M, lo = this.lo, hi = this.hi; lo[0] = lo[1] = lo[2] = 1e9; hi[0] = hi[1] = hi[2] = -1e9; let m = 0, cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0, mv = 0, mr = 0; const [ux, uy, uz] = this.vel
    for (let i = 0, k = 0; i < this.n; i++, k += 3) { const x = p[k], y = p[k + 1], z = p[k + 2], q = M[i]; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z; cx += x * q; cy += y * q; cz += z * q; vx += v[k] * q; vy += v[k + 1] * q; vz += v[k + 2] * q; m += q; const s = v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2]; if (s > mv) mv = s; const e = (v[k] - ux) ** 2 + (v[k + 1] - uy) ** 2 + (v[k + 2] - uz) ** 2; if (e > mr) mr = e }
    this.com[0] = cx / m; this.com[1] = cy / m; this.com[2] = cz / m; this.vel[0] = vx / m; this.vel[1] = vy / m; this.vel[2] = vz / m; this.maxV = Math.sqrt(mv); this.maxR = Math.sqrt(mr)
  }
  /** the cabin's axes: left, up, forward, and its middle */
  fr = { l: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1], o: [0, 0, 0] }; private fi: number[] | null = null
  frame() {
    const o = this.fr; if (this.kind !== 'car') { o.o = this.com.slice(); return o } const p = this.p, N = this.b.def.names, q = this.fi ??= ['fl10', 'fl13', 'fl30', 'fl33', 'bp0L', 'bp0R', 'fl00', 'fl03'].map(s => N.indexOf(s)), g = (k: number, c: number) => p[q[k] * 3 + c]
    const l = [0, 1, 2].map(c => g(0, c) + g(2, c) - g(1, c) - g(3, c)), f = [0, 1, 2].map(c => g(0, c) + g(1, c) - g(2, c) - g(3, c)); nrm(f); const d = l[0] * f[0] + l[1] * f[1] + l[2] * f[2]; for (let c = 0; c < 3; c++) l[c] -= f[c] * d; nrm(l); o.l = l; o.f = f; o.u = [f[1] * l[2] - f[2] * l[1], f[2] * l[0] - f[0] * l[2], f[0] * l[1] - f[1] * l[0]]; for (let c = 0; c < 3; c++) o.o[c] = (g(0, c) + g(1, c) + g(2, c) + g(3, c)) / 4; return o
  }
  energy() { let e = 0; for (let i = 0; i < this.n; i++) e += .5 * this.b.M[i] * (this.v[i * 3] ** 2 + this.v[i * 3 + 1] ** 2 + this.v[i * 3 + 2] ** 2); return e }
}
export const nrm = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a }
export function quad(P: Float64Array, q: number[]) { const d = (a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); return [d(q[0], q[1]), d(q[2], q[3]), d(q[0], q[2]), d(q[1], q[3]), d(q[0], q[3]), d(q[1], q[2])] }
export { DT }
