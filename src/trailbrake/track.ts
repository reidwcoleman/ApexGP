/** The circuit as the wheels feel it: heights, kerbs, grip and barriers. Shared by the physics, the pictures and the tests. x east, y up, z south; metres. */
export interface TrackData { n: number; base: number; x: number[]; z: number[]; wl: number[]; wr: number[]; h: number[]; kerbs: { side: number; a: number; b: number; w: number; kind: number }[]; rails: { k: string; p: number[] }[]; bridge: [number, number]; foot: [number, number]; pit: [number, number] }
export const ROAD = 0, KERB = 1, GRASS = 2, PAVED = 3, DIRT = 4
export interface Hit { y: number; nx: number; ny: number; nz: number; kind: number; grip: number; s: number; t: number; i: number }
export const hit = (): Hit => ({ y: 0, nx: 0, ny: 1, nz: 0, kind: 0, grip: 1, s: 0, t: 0, i: -1 })
export interface Wall { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; k: string; y: number; h: number }
export class Track {
  n: number; d: TrackData; x: Float64Array; z: Float64Array; tx: Float64Array; tz: Float64Array; wl: Float64Array; wr: Float64Array; H: Float32Array; curv: Float64Array
  near: Float32Array | null = null; nn = 0; paved: Uint8Array | null = null; pn = 0; ph = 1024
  kl: Int16Array; kr: Int16Array; walls: Wall[] = []; grid = new Map<number, number[]>()
  constructor(d: TrackData) {
    this.d = d; const n = (this.n = d.n); this.x = Float64Array.from(d.x); this.z = Float64Array.from(d.z); this.wl = Float64Array.from(d.wl); this.wr = Float64Array.from(d.wr); this.H = Float32Array.from(d.h, (v) => v / 1000)
    this.tx = new Float64Array(n); this.tz = new Float64Array(n); this.curv = new Float64Array(n); this.kl = new Int16Array(n).fill(-1); this.kr = new Int16Array(n).fill(-1)
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l }
    for (let i = 0; i < n; i++) { const a = (i + n - 3) % n, b = (i + 3) % n; this.curv[i] = Math.asin(this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]) / 6 }
    d.kerbs.forEach((k, q) => { const L = ((k.b - k.a) % n + n) % n; for (let i = 0; i <= L; i++) (k.side < 0 ? this.kl : this.kr)[(k.a + i) % n] = q })
  }
  setGround(near: Float32Array, nn: number) { this.near = near; this.nn = nn; this.buildWalls() }
  /** height of the bare ground from the 1 m survey */
  ground(x: number, z: number): number {
    const N = this.nn, q = this.near!; let u = x + N / 2 - .5, v = z + N / 2 - .5; u = Math.max(0, Math.min(N - 1.001, u)); v = Math.max(0, Math.min(N - 1.001, v))
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (q[k] * (1 - a) + q[k + 1] * a) * (1 - b) + (q[k + N] * (1 - a) + q[k + N + 1] * a) * b
  }
  /** where a point is along the road: walks from the last answer, or searches everywhere */
  locate(x: number, z: number, i = -1): number {
    const n = this.n, X = this.x, Z = this.z; const D = (k: number) => (X[k] - x) ** 2 + (Z[k] - z) ** 2
    if (i < 0) { let b = 1e18; for (let k = 0; k < n; k += 4) { const e = D(k); if (e < b) { b = e; i = k } } }
    let e = D(i); for (let g = 0; g < 60; g++) { const a = (i + 1) % n, b = (i + n - 1) % n, ea = D(a), eb = D(b); if (ea < e && ea <= eb) { e = ea; i = a } else if (eb < e) { e = eb; i = b } else break }
    return i
  }
  /** road surface height at s along, t right of the middle (the scan, smoothed), without the fine bumps */
  roadH(s: number, t: number): number {
    const n = this.n; s = ((s % n) + n) % n; const i = s | 0, a = s - i, j1 = Math.max(0, Math.min(27.999, t + 14)), j = j1 | 0, b = j1 - j, p = i * 29 + j, q = ((i + 1) % n) * 29 + j, H = this.H
    return (H[p] * (1 - b) + H[p + 1] * b) * (1 - a) + (H[q] * (1 - b) + H[q + 1] * b) * a
  }
  wL(s: number) { const n = this.n; s = ((s % n) + n) % n; const i = s | 0, a = s - i; return this.wl[i] * (1 - a) + this.wl[(i + 1) % n] * a }
  wR(s: number) { const n = this.n; s = ((s % n) + n) % n; const i = s | 0, a = s - i; return this.wr[i] * (1 - a) + this.wr[(i + 1) % n] * a }
  /** kerb height over the road for a point `o` metres outside the white line */
  kerbH(k: number, s: number, o: number): number {
    const q = this.d.kerbs[k], n = this.n, L = (q.b - q.a + n) % n, f = (((s - q.a) % n) + n) % n, end = Math.max(0, Math.min(1, Math.min(f, L - f) / 3)); if (o < 0 || o > q.w) return 0
    const u = o / q.w; if (q.kind) return end * (.012 + .045 * u + .012 * Math.max(0, Math.sin(s * 7.2)) * Math.min(1, u * 4)) * Math.min(1, (q.w - o) / .06)
    return end * .032 * u * Math.min(1, (q.w - o) / .08)
  }
  /** the small bumps a laser scan from a plane can't see: a few millimetres, the same every lap */
  bump(x: number, z: number): number { return 1.25 * (.0014 * Math.sin(x * 1.31 + z * .77) * Math.sin(z * 1.73 - x * .41) + .0021 * Math.sin(x * .37 - z * .29 + 1.3) * Math.sin(x * .19 + z * .43) + .0007 * Math.sin(x * 4.1 + z * 2.3) * Math.sin(z * 5.2 - x * 1.7) + .0005 * Math.sin(x * 9.7 - z * 3.9) * Math.sin(z * 11.3 + x * 5.1)) }
  pave(x: number, z: number): boolean { if (!this.paved) return false; const N = this.pn, i = ((x + this.ph) / (2 * this.ph) * N) | 0, j = ((z + this.ph) / (2 * this.ph) * N) | 0; return i >= 0 && j >= 0 && i < N && j < N && this.paved[j * N + i] > 128 }
  height(x: number, z: number, h: Hit): number {
    const i = (h.i = this.locate(x, z, h.i)), dx = x - this.x[i], dz = z - this.z[i], a = dx * this.tx[i] + dz * this.tz[i], t = -dx * this.tz[i] + dz * this.tx[i], s = i + Math.max(-.99, Math.min(.99, a)); h.s = (s + this.n) % this.n; h.t = t
    if (Math.abs(t) > 13.5) { const p = this.pave(x, z); h.kind = p ? PAVED : GRASS; return this.ground(x, z) + (p ? this.bump(x, z) : 6 * this.bump(x * .8, z * .8)) }
    const L = this.wL(s), R = this.wR(s), o = t < 0 ? -t - L : t - R; let y = this.roadH(s, t)
    if (o <= .05) { h.kind = ROAD; return y + this.bump(x, z) }
    const k = t < 0 ? this.kl[i] : this.kr[i]; if (k >= 0 && o < this.d.kerbs[k].w) { h.kind = KERB; return y + this.kerbH(k, s, o) + this.bump(x, z) }
    const w = Math.max(0, Math.min(1, (Math.abs(t) - 11) / 2.5)); if (w > 0) y = y * (1 - w) + this.ground(x, z) * w
    const p = this.pave(x, z); h.kind = p ? PAVED : GRASS; return y - (p ? 0 : .025 * Math.min(1, o / .3)) + (p ? this.bump(x, z) : 6 * this.bump(x * .8, z * .8) * Math.min(1, o))
  }
  probe(x: number, z: number, h: Hit) {
    const e = .12, i = h.i, y = this.height(x, z, h), k = h.kind, s = h.s, t = h.t, j = h.i; if (k === ROAD) { // on the tarmac the slope comes straight from the survey grid
      const r = this.roadH(s, t), a = (this.roadH(s + .5, t) - r) * 2, b = (this.roadH(s, t + .5) - r) * 2, tx = this.tx[j], tz = this.tz[j], gx = a * tx - b * tz, gz = a * tz + b * tx, l = 1 / Math.sqrt(gx * gx + gz * gz + 1); h.y = y; h.nx = -gx * l; h.ny = l; h.nz = -gz * l; h.grip = this.rubber(j, t); return }
    const hx = this.height(x + e, z, h), hz = this.height(x, z + e, h); h.i = j < 0 ? i : j; h.kind = k; h.s = s; h.t = t; h.y = y
    let nx = -(hx - y) / e, nz = -(hz - y) / e; if (k === KERB) { nx *= .35; nz *= .35 } const l = 1 / Math.sqrt(nx * nx + nz * nz + 1); h.nx = nx * l; h.ny = l; h.nz = nz * l
    h.grip = k === ROAD ? 1 : k === KERB ? .93 : k === PAVED ? .95 : .52
  }
  /** near enough to the edge of the road that a wide tyre could be half off it */
  edge(h: Hit) { return h.t < 0 ? -h.t > this.wL(h.s) - .2 : h.t > this.wR(h.s) - .2 }
  groove: Float32Array | null = null
  /** the line everybody drives is rubbered in; off it the road is greener, and dusty with crumbs of tyre outside the corners */
  setGroove(t: Float64Array, ds: number) { const n = this.n, m = t.length, g = (this.groove = new Float32Array(n)); for (let i = 0; i < n; i++) { const u = i / ds, k = Math.floor(u) % m, f = u - Math.floor(u); g[i] = t[k] * (1 - f) + t[(k + 1) % m] * f } }
  rubber(i: number, t: number) { if (!this.groove) return 1; const d = t - this.groove[i], a = Math.max(0, Math.min(1, (Math.abs(d) - 1.1) / 2.4)), c = this.curv[i]; return 1.004 - .028 * a * a * (3 - 2 * a) - (d * c < 0 ? .022 * a * Math.min(1, Math.abs(c) * 90) : 0) }
  buildWalls() {
    this.walls = []; this.grid.clear()
    const add = (ax: number, az: number, bx: number, bz: number, k: string) => { const l = Math.hypot(bx - ax, bz - az); if (l < .01) return; const m = this.walls.length; this.walls.push({ ax, az, bx, bz, nx: -(bz - az) / l, nz: (bx - ax) / l, k, y: this.ground(ax, az), h: k === 't' ? 1.05 : k === 'x' ? 6 : .95 })
      const c = 8; for (let q = 0; q <= Math.ceil(l / 4); q++) { const f = Math.min(1, (q * 4) / l), gx = Math.floor((ax + (bx - ax) * f) / c), gz = Math.floor((az + (bz - az) * f) / c); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const key = (gx + u) * 4096 + gz + v; let L = this.grid.get(key); if (!L) this.grid.set(key, (L = [])); if (!L.includes(m)) L.push(m) } } }
    for (const r of this.d.rails) for (let i = 0; i + 3 < r.p.length; i += 2) add(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r.k)
    const [b0, b1] = this.d.bridge; for (const sd of [-1, 1]) { const P = (s: number, t: number): [number, number] => { const i = ((s % this.n) + this.n) % this.n; return [this.x[i] - this.tz[i] * t, this.z[i] + this.tx[i] * t] }; const w = sd < 0 ? 8.3 : 9.3; const a = P(b0, sd * w), b = P(b1, sd * w); add(a[0], a[1], b[0], b[1], 'x') }
  }
  wallsNear(x: number, z: number): number[] | undefined { return this.grid.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) }
}
/** the files as they come: heights as 16-bit steps, differenced along each row, high and low bytes apart, gzipped */
export function unpack(b: Uint8Array, n: number): Uint16Array { const o = new Uint16Array(n * n), m = n * n; for (let j = 0; j < n; j++) { let v = 0; for (let i = 0; i < n; i++) { const k = j * n + i; v = (v + (b[k] | (b[k + m] << 8))) & 65535; o[k] = v } } return o }
