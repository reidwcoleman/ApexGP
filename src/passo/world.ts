/**
 * The country: 4 km of mountains with one pass road round it and two forest roads across it. Everything else (the
 * ground, the trees, the rails, the cars' wheels) asks this file where the road is and how high the ground stands.
 *
 * Road coordinates: s metres along, d metres across (+ to the right of travel along +s). World: y up; right = (-tz, tx).
 */
export const HALF = 2048, GRID = 1025, CELL = 4, STEP = 2;
export const ROAD_W = 5.6, VERGE = 13;

export interface Road { id: number; name: string; closed: boolean; n: number; len: number; x: Float32Array; y: Float32Array; z: Float32Array; tx: Float32Array; tz: Float32Array; k: Float32Array; bank: Float32Array; open: Float32Array; railL: Uint8Array; railR: Uint8Array }
export interface Hit { road: Road; i: number; s: number; d: number; y: number; tx: number; tz: number; bank: number }

const hash = (x: number, y: number) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export { hash };
export function vnoise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }
export const fbm = (x: number, y: number, o: number) => { let a = 1, s = 0, t = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); t += a; a *= 0.5; const q = x * 1.6 - y * 1.2 + 17.3; y = x * 1.2 + y * 1.6 + 5.1; x = q; } return s / t; };
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type P3 = [number, number, number];
const GIRO: P3[] = [
  [-1250, 1150, 120], [-920, 1235, 122], [-600, 1130, 127], [-260, 1245, 130], [110, 1290, 127], [450, 1140, 122], [790, 1205, 117], [1120, 1090, 112], [1370, 830, 109], [1420, 500, 109], [1270, 210, 115], [1345, -110, 127], [1230, -370, 141],
  [1010, -425, 151], [800, -440, 159], [690, -512, 166], [800, -590, 173], [1040, -612, 183], [1150, -690, 190], [1030, -770, 197], [790, -790, 206], [672, -868, 213], [780, -955, 220], [930, -1060, 230], [820, -1235, 243], [500, -1350, 258],
  [120, -1270, 268], [-240, -1385, 258], [-600, -1300, 240], [-950, -1410, 224], [-1330, -1270, 206], [-1530, -950, 189], [-1390, -620, 176], [-1510, -290, 162], [-1340, 40, 150], [-1490, 360, 138], [-1640, 690, 128], [-1530, 1010, 121],
];
const BOSCO: P3[] = [[-130, 1100, 134], [-60, 900, 142], [-250, 650, 156], [-90, 380, 169], [-230, 80, 186], [40, -210, 201], [-50, -520, 222], [140, -800, 243], [-10, -1050, 259]];
const LAGO: P3[] = [[1130, 40, 121], [900, 170, 129], [610, 60, 143], [330, 190, 157], [120, 140, 168]];
export const LAKE = { x: 1745, z: 650, r: 300, y: 103.5 };
export const VILLAGE = { x: -1290, z: 1130, r: 190 };
export const MEADOW = { x: 130, z: -1290, r: 210 };

function curve(ctrl: P3[], closed: boolean): { x: number[]; y: number[]; z: number[] } {
  const pts: P3[] = []; const n = ctrl.length;
  const at = (i: number) => closed ? ctrl[(i + n) % n] : ctrl[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const t = (a: P3, b: P3) => Math.sqrt(Math.max(1e-3, Math.hypot(a[0] - b[0], a[1] - b[1]))); const t1 = t(p0, p1), t2 = t1 + t(p1, p2), t3 = t2 + t(p2, p3); const m = Math.ceil(Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) / 4);
    for (let k = 0; k < m; k++) {
      const u = t1 + (t2 - t1) * k / m; const q = [0, 0, 0] as P3;
      for (let a = 0; a < 3; a++) {
        const A1 = p0[a] * (t1 - u) / t1 + p1[a] * u / t1, A2 = p1[a] * (t2 - u) / (t2 - t1) + p2[a] * (u - t1) / (t2 - t1), A3 = p2[a] * (t3 - u) / (t3 - t2) + p3[a] * (u - t2) / (t3 - t2);
        const B1 = A1 * (t2 - u) / t2 + A2 * u / t2, B2 = A2 * (t3 - u) / (t3 - t1) + A3 * (u - t1) / (t3 - t1); q[a] = B1 * (t2 - u) / (t2 - t1) + B2 * (u - t1) / (t2 - t1);
      }
      pts.push(q);
    }
  }
  if (!closed) pts.push(ctrl[n - 1]);
  let x = pts.map((p) => p[0]), z = pts.map((p) => p[1]), y = pts.map((p) => p[2]);
  const relax = (a: number[], it: number, w: number) => { for (let k = 0; k < it; k++) { const b = a.slice(); const m = a.length; for (let i = closed ? 0 : 1; i < (closed ? m : m - 1); i++) b[i] = a[i] * (1 - w) + (a[(i + m - 1) % m] + a[(i + 1) % m]) * w * 0.5; a = b; } return a; };
  x = relax(x, 14, 0.6); z = relax(z, 14, 0.6); y = relax(y, 900, 0.9);
  return { x, y, z };
}

function build(id: number, name: string, c: { x: number[]; y: number[]; z: number[] }, closed: boolean): Road {
  const m = c.x.length, S = [0]; const last = closed ? m : m - 1;
  for (let i = 0; i < last; i++) { const j = (i + 1) % m; S.push(S[i] + Math.hypot(c.x[j] - c.x[i], c.z[j] - c.z[i])); }
  const len = S[last], n = Math.round(len / STEP) + (closed ? 0 : 1), h = closed ? len / n : len / (n - 1);
  const f = () => new Float32Array(n); const r: Road = { id, name, closed, n, len, x: f(), y: f(), z: f(), tx: f(), tz: f(), k: f(), bank: f(), open: f(), railL: new Uint8Array(n), railR: new Uint8Array(n) };
  let k = 0;
  for (let i = 0; i < n; i++) { const s = Math.min(i * h, len - 1e-3); while (S[k + 1] < s) k++; const t = (s - S[k]) / (S[k + 1] - S[k]), j = (k + 1) % m; r.x[i] = lerp(c.x[k], c.x[j], t); r.y[i] = lerp(c.y[k], c.y[j], t); r.z[i] = lerp(c.z[k], c.z[j], t); }
  const ix = (i: number) => closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
  for (let i = 0; i < n; i++) { const a = ix(i - 1), b = ix(i + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = Math.hypot(dx, dz) || 1; r.tx[i] = dx / l; r.tz[i] = dz / l; }
  // curvature: + bends right
  const raw = f(); for (let i = 0; i < n; i++) { const a = ix(i - 3), b = ix(i + 3); raw[i] = (r.tx[a] * r.tz[b] - r.tz[a] * r.tx[b]) / (h * Math.max(1, closed ? 6 : b - a)); }
  for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let q = -8; q <= 8; q++) { s += raw[ix(i + q)]; w++; } r.k[i] = s / w; }
  for (let i = 0; i < n; i++) { let s = 0; for (let q = -12; q <= 12; q++) s += r.k[ix(i + q)]; r.bank[i] = Math.max(-0.062, Math.min(0.062, (s / 25) * 6.5)); }
  return r;
}

export class World {
  roads: Road[] = [];
  /** ground as nature (and the road's cuttings) left it, before the road's own section is laid over it */
  H = new Float32Array(GRID * GRID);
  /** metres to the nearest centreline (capped) */
  D = new Float32Array(GRID * GRID).fill(400);
  /** how much wood stands there, 0..1 */
  F = new Float32Array(GRID * GRID);
  private hashG = new Map<number, number[]>();
  joins: { road: number; s: number; into: number; at: number }[] = [];

  constructor() {
    const giro = build(0, 'Giro Nero', curve(GIRO, true), true); this.roads.push(giro);
    this.index(giro);
    this.roads.push(this.link(1, 'Strada del Bosco', BOSCO, giro, giro)); this.index(this.roads[1]);
    this.roads.push(this.link(2, 'Via del Lago', LAGO, giro, this.roads[1])); this.index(this.roads[2]);
    this.ground(); this.woods(); this.rails();
  }

  private index(r: Road) { for (let i = 0; i < r.n; i++) { const c = Math.floor((r.x[i] + 4096) / 24) * 512 + Math.floor((r.z[i] + 4096) / 24); let l = this.hashG.get(c); if (!l) this.hashG.set(c, l = []); l.push(r.id * 65536 + i); } }

  /** within 260 m of either end */
  private joinReach(i: number, n: number) { return Math.min(i, n - 1 - i) * STEP < 260; }
  /** a road that leaves one road on a tangent and slides into another */
  private link(id: number, name: string, mid: P3[], a: Road, b: Road): Road {
    const near = (r: Road, x: number, z: number) => { let bi = 0, bd = 1e9; for (let i = 0; i < r.n; i++) { const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
    const lead = (r: Road, p: P3, q: P3): P3[] => {
      // join ~90 m before the nearest point, running the way the link wants to go
      const i = near(r, p[0], p[1]); const dir = Math.sign(r.tx[i] * (q[0] - p[0]) + r.tz[i] * (q[1] - p[1])) || 1; const wrap = (k: number) => r.closed ? (k + r.n) % r.n : Math.max(0, Math.min(r.n - 1, k)); const out: P3[] = [];
      for (const [m, off] of [[-150, 0], [-110, 0.6], [-75, 4], [-40, 13]] as const) { const k = wrap(i + Math.round(dir * m / STEP)); const side = Math.sign((p[0] - r.x[k]) * -r.tz[k] + (p[1] - r.z[k]) * r.tx[k]); out.push([r.x[k] - r.tz[k] * side * off, r.z[k] + r.tx[k] * side * off, r.y[k]]); }
      return out;
    };
    const A = lead(a, mid[0], mid[1]), B = lead(b, mid[mid.length - 1], mid[mid.length - 2]).reverse();
    const c = curve([...A, ...mid, ...B], false);
    const r = build(id, name, c, false);
    // while it lies on the other road it is that road's height
    for (const o of a === b ? [a] : [a, b]) for (let i = 0; i < r.n; i++) { const h = this.near(r.x[i], r.z[i], 40, o.id); if (!h) continue; const w = smooth(34, 9, Math.abs(h.d)); r.y[i] = lerp(r.y[i], h.y - h.d * h.bank, w); r.bank[i] = lerp(r.bank[i], h.bank * Math.sign(h.tx * r.tx[i] + h.tz * r.tz[i]), smooth(26, 8, Math.abs(h.d))); }
    // ease in and out of that, slope and banking both: no step or crest where the two part. The closer the other road, the less it may differ
    const free = new Float32Array(r.n); for (let i = 0; i < r.n; i++) { let d = 99; for (const o of [a, b]) { const h = this.near(r.x[i], r.z[i], 20, o.id); if (h) d = Math.min(d, Math.abs(h.d)); } free[i] = smooth(3, 15, d); }
    for (let k = 0; k < 140; k++) { let y = r.y[0], q = r.bank[0]; for (let i = 1; i < r.n - 1; i++) { const y1 = r.y[i], q1 = r.bank[i], near2 = this.joinReach(i, r.n); r.y[i] += ((y + r.y[i + 1]) / 2 - y1) * .5 * free[i]; if (near2) r.bank[i] += ((q + r.bank[i + 1]) / 2 - q1) * .5 * free[i]; y = y1; q = q1; } }
    this.joins.push({ road: id, s: 0, into: a.id, at: 0 }, { road: id, s: r.len, into: b.id, at: 0 });
    return r;
  }

  /** the road under or beside a point (nearest centreline within reach) */
  near(x: number, z: number, reach = 24, only = -1, not = -1): Hit | null {
    const cx = Math.floor((x + 4096) / 24), cz = Math.floor((z + 4096) / 24), R = Math.max(1, Math.ceil(reach / 24)); let best = 1e9, bk = -1;
    for (let i = cx - R; i <= cx + R; i++) for (let j = cz - R; j <= cz + R; j++) { const l = this.hashG.get(i * 512 + j); if (l) for (const k of l) { const id = k >> 16; if ((only >= 0 && id !== only) || id === not) continue; const r = this.roads[id], q = k & 65535, d = (r.x[q] - x) ** 2 + (r.z[q] - z) ** 2; if (d < best) { best = d; bk = k; } } }
    if (bk < 0 || best > (reach + 2) ** 2) return null;
    return this.project(this.roads[bk >> 16], bk & 65535, x, z);
  }
  project(r: Road, i: number, x: number, z: number): Hit {
    const n = r.n, h = r.closed ? r.len / n : r.len / (n - 1); let a = i, t = (x - r.x[i]) * r.tx[i] + (z - r.z[i]) * r.tz[i];
    if (t < 0) { if (r.closed || a > 0) { a = (a + n - 1) % n; } t = Math.max(0, h + t); }
    const b = r.closed ? (a + 1) % n : Math.min(n - 1, a + 1); t = Math.min(1, t / h);
    const tx0 = lerp(r.tx[a], r.tx[b], t), tz0 = lerp(r.tz[a], r.tz[b], t), l = Math.hypot(tx0, tz0), tx = tx0 / l, tz = tz0 / l; const px = lerp(r.x[a], r.x[b], t), pz = lerp(r.z[a], r.z[b], t);
    const d = (x - px) * -tz + (z - pz) * tx, bank = lerp(r.bank[a], r.bank[b], t); return { road: r, i: a, s: (a + t) * h, d, y: lerp(r.y[a], r.y[b], t) + d * bank, tx, tz, bank };
  }
  /** a point on a road from s, d */
  at(r: Road, s: number, d: number) {
    const n = r.n, h = r.closed ? r.len / n : r.len / (n - 1); s = r.closed ? ((s % r.len) + r.len) % r.len : Math.max(0, Math.min(r.len - 1e-3, s)); const f = s / h, a = Math.min(n - 1, Math.floor(f)), t = f - a, b = r.closed ? (a + 1) % n : Math.min(n - 1, a + 1);
    const tx = lerp(r.tx[a], r.tx[b], t), tz = lerp(r.tz[a], r.tz[b], t), l = Math.hypot(tx, tz); const x = lerp(r.x[a], r.x[b], t) - tz / l * d, z = lerp(r.z[a], r.z[b], t) + tx / l * d; return { x, z, y: lerp(r.y[a], r.y[b], t) + this.section(d, lerp(r.bank[a], r.bank[b], t)), tx: tx / l, tz: tz / l, k: lerp(r.k[a], r.k[b], t) };
  }
  /** the road's own cross-section: banked, a little crown, gravel shoulders falling away */
  section(d: number, bank: number) { const a = Math.abs(d); return d * bank - 0.012 * Math.min(a, ROAD_W) * (a / ROAD_W) - (a > ROAD_W ? Math.min(0.22, (a - ROAD_W) * 0.09) : 0); }

  private bil(A: Float32Array, x: number, z: number) { const u = Math.max(0, Math.min(GRID - 1.001, (x + HALF) / CELL)), v = Math.max(0, Math.min(GRID - 1.001, (z + HALF) / CELL)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * GRID + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + GRID] * (1 - a) + A[k + GRID + 1] * a) * b; }
  nature(x: number, z: number) { return this.bil(this.H, x, z); }
  dist(x: number, z: number) { return this.bil(this.D, x, z); }
  wood(x: number, z: number) { return this.bil(this.F, x, z); }
  /** the ground a wheel or a boot finds */
  height(x: number, z: number, hit?: Hit | null) {
    const h = hit === undefined ? (this.dist(x, z) < VERGE + 5 ? this.near(x, z, VERGE + 3) : null) : hit; const g = this.nature(x, z);
    if (!h) return g; const a = Math.abs(h.d); if (a > VERGE) return g; return lerp(h.y - h.d * h.bank + this.section(h.d, h.bank), g, smooth(ROAD_W + 1.4, VERGE, a));
  }

  private ground() {
    const N = GRID, H = this.H, D = this.D;
    // the valley floor and hillsides between the roads: heights spread out from the roads like heat through a plate
    const M = 129, c = new Float32Array(M * M).fill(170), fix = new Uint8Array(M * M), cnt = new Float32Array(M * M), sum = new Float32Array(M * M);
    for (const r of this.roads) for (let i = 0; i < r.n; i += 4) { const u = Math.round((r.x[i] + HALF) / 32), v = Math.round((r.z[i] + HALF) / 32), k = v * M + u; sum[k] += r.y[i]; cnt[k]++; }
    for (let k = 0; k < M * M; k++) if (cnt[k]) { c[k] = sum[k] / cnt[k]; fix[k] = 1; }
    for (let it = 0; it < 700; it++) for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) { const k = v * M + u; if (fix[k]) continue; const a = c[v * M + Math.max(0, u - 1)], b = c[v * M + Math.min(M - 1, u + 1)], e = c[Math.max(0, v - 1) * M + u], f = c[Math.min(M - 1, v + 1) * M + u]; c[k] += ((a + b + e + f) / 4 - c[k]) * 1.7; }
    const cub = (x: number, z: number) => { const u = Math.min(M - 1.001, Math.max(0, x)), v = Math.min(M - 1.001, Math.max(0, z)), i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const k = j * M + i; return (c[k] * (1 - a) + c[k + 1] * a) * (1 - b) + (c[k + M] * (1 - a) + c[k + M + 1] * a) * b; };
    // distance to, and height of, the nearest road
    const Y = new Float32Array(N * N);
    for (const r of this.roads) for (let i = 0; i < r.n; i += 2) {
      const R = 30, u0 = Math.round((r.x[i] + HALF) / CELL), v0 = Math.round((r.z[i] + HALF) / CELL);
      for (let v = Math.max(0, v0 - R); v <= Math.min(N - 1, v0 + R); v++) for (let u = Math.max(0, u0 - R); u <= Math.min(N - 1, u0 + R); u++) { const dx = u * CELL - HALF - r.x[i], dz = v * CELL - HALF - r.z[i], k = v * N + u, al = dx * r.tx[i] + dz * r.tz[i], d = Math.sqrt(Math.max(0, dx * dx + dz * dz - Math.min(16, al * al))); if (d < D[k]) { D[k] = d; Y[k] = r.y[i] + Math.max(-7, Math.min(7, -dx * r.tz[i] + dz * r.tx[i])) * r.bank[i]; } }
    }
    // carry the distance on past the stamped strip (two chamfer sweeps)
    const w1 = CELL, w2 = CELL * Math.SQRT2; const rel1 = (k: number, q: number, w: number) => { const d = D[q] + w; if (d < D[k]) D[k] = d; };
    for (let v = 1; v < N - 1; v++) for (let u = 1; u < N - 1; u++) { const k = v * N + u; if (D[k] < 110) continue; rel1(k, k - 1, w1); rel1(k, k - N, w1); rel1(k, k - N - 1, w2); rel1(k, k - N + 1, w2); }
    for (let v = N - 2; v > 0; v--) for (let u = N - 2; u > 0; u--) { const k = v * N + u; if (D[k] < 110) continue; rel1(k, k + 1, w1); rel1(k, k + N, w1); rel1(k, k + N + 1, w2); rel1(k, k + N - 1, w2); }
    // the slow, wide noises on a 16 m lattice
    const L = 258, coarse = (f: (x: number, z: number) => number) => { const a = new Float32Array(L * L); for (let v = 0; v < L; v++) for (let u = 0; u < L; u++) a[v * L + u] = f(u * 16 - HALF, v * 16 - HALF); return (u: number, v: number) => { const i = u >> 2, j = v >> 2, p = (u & 3) / 4, q = (v & 3) / 4, k = j * L + i; return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + L] * (1 - p) + a[k + L + 1] * p) * q; }; };
    const bigN = coarse((x, z) => fbm(x / 420 + 3, z / 420, 4)), leanN = coarse((x, z) => fbm(x / 260 + 40, z / 260 + 11, 2));
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
      const k = v * N + u, x = u * CELL - HALF, z = v * CELL - HALF, d = D[k]; let base = cub((x + HALF) / 32, (z + HALF) / 32);
      // relief: big shoulders of hill, then hummocks; it grows away from the road, so the road sits in cuttings and on ledges
      const big = bigN(u, v), mid = fbm(x / 95, z / 95 + 9, 3), low = fbm(x / 26, z / 26, 2); const edge = Math.pow((x / 1000) ** 8 + (z / 1000) ** 8, 0.125) * 1000;
      let rel = big * 105 * smooth(20, 300, d) + mid * (5 + 22 * smooth(10, 90, d)) * smooth(9, 46, d) + low * 1.5 * smooth(8, 22, d) + 62 * smooth(70, 420, d) + 240 * smooth(1500, 2048, edge) * smooth(60, 400, d);
      // the hill's lean across the road: one side climbs, the other falls away
      const lean = leanN(u, v); rel += (Math.abs(lean) * 8 + lean * 26) * smooth(9, 42, d);
      const q = Math.hypot(x - MEADOW.x, (z - MEADOW.z) * 1.2); rel *= 0.35 + 0.65 * smooth(MEADOW.r * 0.7, MEADOW.r * 1.8, q); const vq = Math.hypot(x - VILLAGE.x, z - VILLAGE.z); rel *= 0.12 + 0.88 * smooth(VILLAGE.r * 0.8, VILLAGE.r * 1.7, vq);
      let h = base + rel; if (d < 60) h = lerp(h, Y[k] - 0.25 + rel, smooth(60, 12, d));
      const lq = Math.hypot(x - LAKE.x, (z - LAKE.z) * 0.72) + 26 * vnoise(x / 70, z / 70); const inl = smooth(LAKE.r * 1.22, LAKE.r * 0.93, lq) * smooth(11, 30, d); h = lerp(h, LAKE.y - 9 * smooth(LAKE.r * 1.02, LAKE.r * 0.7, lq) + 1.2, inl);
      H[k] = h;
    }
  }

  private woods() {
    const N = GRID, L = 258, a = new Float32Array(L * L); for (let v = 0; v < L; v++) for (let u = 0; u < L; u++) a[v * L + u] = smooth(-0.62, -0.22, fbm((u * 16 - HALF) / 170 + 70, (v * 16 - HALF) / 170, 3));
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
      const k = v * N + u, x = u * CELL - HALF, z = v * CELL - HALF; const p = (u & 3) / 4, q = (v & 3) / 4, c = (v >> 2) * L + (u >> 2); let f = (a[c] * (1 - p) + a[c + 1] * p) * (1 - q) + (a[c + L] * (1 - p) + a[c + L + 1] * p) * q;
      f *= smooth(MEADOW.r * 0.75, MEADOW.r * 1.15, Math.hypot(x - MEADOW.x, (z - MEADOW.z) * 1.2) + 40 * vnoise(x / 60, z / 60)); f *= smooth(VILLAGE.r * 0.85, VILLAGE.r * 1.25, Math.hypot(x - VILLAGE.x, z - VILLAGE.z) + 30 * vnoise(x / 50, z / 50));
      f *= smooth(LAKE.y + 0.8, LAKE.y + 2.5, this.H[k]) ; const h = this.H[k]; f *= 1 - smooth(330, 400, h + 25 * vnoise(x / 80, z / 80)); f = Math.max(f, smooth(70, 30, this.D[k]) * smooth(9, 12, this.D[k]) * 0.92 * smooth(MEADOW.r * 0.8, MEADOW.r * 1.3, Math.hypot(x - MEADOW.x, z - MEADOW.z)) * smooth(VILLAGE.r, VILLAGE.r * 1.3, Math.hypot(x - VILLAGE.x, z - VILLAGE.z)) * smooth(LAKE.y + 0.8, LAKE.y + 2.5, h)); this.F[k] = f;
    }
  }

  private rails() {
    for (const r of this.roads) {
      const want = [new Float32Array(r.n), new Float32Array(r.n)];
      for (let i = 0; i < r.n; i++) for (const [q, sg] of [[0, -1], [1, 1]]) {
        const x = r.x[i] - r.tz[i] * sg * 20, z = r.z[i] + r.tx[i] * sg * 20, drop = r.y[i] - this.nature(x, z), outer = -r.k[i] * sg; const run = vnoise(r.id * 40 + i / 70, sg * 9);
        want[q][i] = (drop > 1.0 ? 1 : 0) + (outer > 1 / 210 ? 1 : 0) + (run > -0.12 ? 1 : 0); if (Math.hypot(r.x[i] - VILLAGE.x, r.z[i] - VILLAGE.z) < VILLAGE.r * 0.95 || Math.hypot(r.x[i] - MEADOW.x, r.z[i] - MEADOW.z) < MEADOW.r * 0.8) want[q][i] = outer > 1 / 90 ? 1 : 0;
        // nothing across the mouth of another road
        for (const off of [3, 8]) { const o = this.near(r.x[i] - r.tz[i] * sg * (ROAD_W + off - 1.5), r.z[i] + r.tx[i] * sg * (ROAD_W + off - 1.5), 13, -1, r.id); if (o && Math.abs(o.d) < ROAD_W + 5.5) want[q][i] = -99; }
      }
      const W = 14;
      for (const q of [0, 1]) { const out = q ? r.railR : r.railL; for (let i = 0; i < r.n; i++) { let s = 0, bad = false; for (let j = -W; j <= W; j++) { const w = want[q][r.closed ? (i + j + r.n) % r.n : Math.max(0, Math.min(r.n - 1, i + j))]; if (w < 0) { if (Math.abs(j) < 3) bad = true; } else s += w > 0 ? 1 : 0; } out[i] = !bad && s > W ? 1 : 0; } }
    }
  }
}
