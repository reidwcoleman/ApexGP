/** The course as the wheels meet it: height, surface and walls anywhere near the line. No picture in here. x east, y up, z south. */
export interface CourseData {
  step: number; ds: number; line: number[][]; left: number[]; right: number[]; base: number[]; top: (number | null)[]; dl: number[]; dr: number[]; surf: number[]; bank: number[]; bw?: number[]; wet: number[]; walls: number[][]; check: number[]; finish: number;
  roof?: number; air?: number; help?: number; edge?: number; kw?: number[]; strip?: { w: number; dd: number; nd: number }; names?: string[]; jumps?: { name: string; s: number; end: number; gap: number; at: number; air: number }[]; pace?: number[];      // (Venice starts on a roof: no walls before here) how strongly the bike keeps to the trail by itself; how far from the line is lost
}
export const PAVE = 0, WOOD = 1, STEP = 2, PLY = 3, ROOF = 4, WATER = 5, DIRT = 6, SAND = 7, ROCK = 8;
export interface Spot { s: number; d: number; i: number }
export interface Ground { h: number; k: number; deck: boolean }
const CELL = 4;
export class Track {
  c: CourseData; n: number; len: number;
  hx: Float32Array; hz: Float32Array;          // unit tangent at each half metre
  grid = new Map<number, number[]>();
  /** (the desert) how much higher or lower the ground is than the middle of the trail, across it from left to right, every step along */
  side: Float32Array | null = null; 
  sides(raw: ArrayBuffer) { const c = this.c, nd = c.strip!.nd, n = c.base.length, a = new Int16Array(raw), o = new Float32Array(n * nd); for (let j = 0; j < nd; j++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[j * n + i]) << 16 >> 16; o[i * nd + j] = v / 500; } } this.side = o; }
  constructor(c: CourseData) {
    this.c = c; this.n = c.line.length; this.len = (this.n - 1) * c.step;
    this.hx = new Float32Array(this.n); this.hz = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const a = c.line[Math.max(0, i - 1)], b = c.line[Math.min(this.n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      this.hx[i] = (b[0] - a[0]) / l; this.hz[i] = (b[1] - a[1]) / l;
    }
    c.walls.forEach((w, i) => {
      const l = Math.hypot(w[2] - w[0], w[3] - w[1]), m = Math.max(1, Math.ceil(l / 1)); let last = -1;
      for (let k = 0; k <= m; k++) {
        const key = this.key(w[0] + (w[2] - w[0]) * k / m, w[1] + (w[3] - w[1]) * k / m);
        if (key !== last) { let g = this.grid.get(key); if (!g) this.grid.set(key, g = []); if (!g.includes(i)) g.push(i); last = key; }
      }
    });
  }
  key(x: number, z: number) { return (Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500; }
  /** nearest place on the line, looked for around `near` (metres) */
  locate(x: number, z: number, near: number, out: Spot, reach = 9): Spot {
    const { line, step } = this.c, a = Math.max(0, Math.floor((near - reach) / step)), b = Math.min(this.n - 2, Math.ceil((near + reach) / step));
    let best = 1e9;
    for (let i = a; i <= b; i++) {
      const p = line[i], q = line[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / l2)), ex = x - p[0] - dx * t, ez = z - p[1] - dz * t, e = ex * ex + ez * ez;
      if (e < best) { best = e; out.i = i; out.s = (i + t) * step; out.d = Math.sqrt(e) * (ex * dz - ez * dx > 0 ? 1 : -1); }   // + is to the left of travel
    }
    return out;
  }
  at(s: number, d = 0): { x: number; z: number; yaw: number; tx: number; tz: number } {
    const f = Math.max(0, Math.min(this.n - 1.001, s / this.c.step)), i = Math.floor(f), t = f - i, p = this.c.line[i], q = this.c.line[i + 1];
    let tx = this.hx[i] * (1 - t) + this.hx[i + 1] * t, tz = this.hz[i] * (1 - t) + this.hz[i + 1] * t; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    return { x: p[0] + (q[0] - p[0]) * t + tz * d, z: p[1] + (q[1] - p[1]) * t - tx * d, yaw: Math.atan2(-tx, -tz), tx, tz };
  }
  private strip(s: number, d: number, out: Ground): Ground {
    const c = this.c, q = c.strip!, f = Math.max(0, Math.min(c.base.length - 1.001, s / c.ds)), i = Math.floor(f), t = f - i, g = Math.max(0, Math.min(q.nd - 1.001, (q.w - d) / q.dd)), j = Math.floor(g), u = g - j, S = this.side!, a = i * q.nd + j, b = a + q.nd, l = S[a] * (1 - u) + S[a + 1] * u, r = S[b] * (1 - u) + S[b + 1] * u, za = c.base[i] + l, zb = c.base[i + 1] + r;
    // (off the end of a take-off the ground is gone at once, not down a slope)
    out.deck = false; out.h = za - zb > .16 ? (t < .5 ? za : zb) : za + (zb - za) * t; const k = c.surf[i], ad = Math.abs(d); out.k = ad < (c.kw![i] ?? 1.7) || k === ROCK ? k : Math.abs(S[a] - S[a + 1]) > q.dd * .8 ? ROCK : ad < 2.6 ? DIRT : SAND; return out;
  }
  ground(s: number, d: number, out: Ground): Ground {
    if (this.side) return this.strip(s, d, out); const c = this.c, f = Math.max(0, Math.min(c.base.length - 2, s / c.ds)), i = Math.floor(f), t = f - i, a = c.top[i], b = c.top[i + 1];
    if (a !== null && d < c.dl[i] && d > -c.dr[i]) { out.h = b === null ? a : a + (b - a) * t; out.k = c.surf[i]; out.deck = true; return out; }
    const j = Math.min(this.n - 1, Math.round(s / c.step));
    out.deck = false; out.h = c.base[i]; out.k = a === null ? c.surf[i] : out.h > .02 ? (s < 60 ? ROOF : STEP) : PAVE;
    if (c.wet[j] && out.h < .01) { out.h = -1.3; out.k = WATER; return out; }
    const bk = c.bank[i];
    if (bk && bk * d > 0) { const q = Math.min(this.n - 1.001, Math.max(0, s / c.step)), q0 = q | 0, w = c.bw ? c.bw[q0] + (c.bw[q0 + 1] - c.bw[q0]) * (q - q0) : Math.min(4.5, bk > 0 ? c.left[j] : c.right[j]), u = Math.max(0, Math.min(1.05, (Math.abs(d) - .15) / Math.max(.6, w - .3))); if (u > .02) { out.h += Math.abs(bk) * Math.pow(u, 1.8); out.k = WOOD; } }
    return out;
  }
}
