import type { Bx } from '../bx';
/** The road and pavement network of geo/net.binz, made quick to ask. No three.js in here: it also runs in Node for tools/biscayne/life_test.mjs.
 *  Sideways positions ("lat") are metres to the RIGHT of a lane's middle, seen in its direction. */

export interface Spot { x: number; y: number; z: number; /** unit direction */ fx: number; fz: number }
/** two lanes of a junction that come too close to be driven at once: from a0 to a1 on the one asked about, b0 to b1 on the other */
export interface Conflict { other: number; a0: number; a1: number; b0: number; b1: number; /** both run the same way there: one follows the other */ along: boolean; /** both start in the same lane */ fork: boolean }
export const RED = 0, YELLOW = 1, GREEN = 2;
const CELL = 32, KEY = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048);

/** small repeatable random numbers */
export function dice(seed: number): () => number { let s = (Math.imul(seed | 0, 48271) ^ 0x5bd1e995) >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class Net {
  readonly n: number; readonly lp: Float32Array; readonly ls: Uint32Array; readonly kind: Uint8Array; readonly speed: Float32Array; readonly left: Int32Array; readonly right: Int32Array; readonly cls: Uint8Array; readonly road: Uint16Array; readonly width: Float32Array;
  readonly ns: Uint32Array; readonly nx: Uint32Array; readonly sig: Int32Array; readonly stop: Uint8Array; readonly ys: Uint32Array; readonly yx: Uint32Array;
  /** metres along the lane at every point, and the length of every lane */ readonly cum: Float32Array; readonly len: Float32Array;
  /** speed that a bend allows at every point (m/s) */ readonly vp: Float32Array;
  /** the lane that leads into it (the first, for lanes with several) and all of them */ readonly from: Int32Array; readonly ps: Uint32Array; readonly px: Uint32Array;
  /** angle a lane turns through (rad, + = right) */ readonly bend: Float32Array;
  /** lanes that turn round at the edge of the map */ readonly loop: Uint8Array; readonly streets: string[];
  /** keep this much farther right than the middle: the lane of the other direction lies too close (known once `conflicts` was asked) */ readonly shift: Float32Array; /** 1 = a lane that runs back over itself or has a hairpin nobody can drive: used only when there is no other way */ readonly knot: Uint8Array;
  /** short lanes that only join two others (the road gets wider or narrower there) */ readonly joint: Uint8Array; /** lanes that may only be entered with leave: turns, and whatever follows a lamp or a stop sign */ readonly gate: Uint8Array;
  private cells = new Map<number, number[]>(); private conf = new Map<number, Conflict[]>(); private stampOf: Uint32Array; private stamp = 0;
  private signals: { groups: number[]; cycle: [number, number[]][]; offset: number; total: number }[]; private sigOf = new Map<number, number>(); private sx: Float32Array;
  readonly walks: Walks;

  constructor(b: Bx) {
    const a = b.a as any; this.lp = a.lp; this.ls = a.ls; this.kind = a.kind; this.speed = a.speed; this.left = a.left; this.right = a.right; this.cls = a.cls; this.road = a.road; this.width = a.width; this.ns = a.ns; this.nx = a.nx; this.sig = a.sig.slice(); this.stop = a.stop.slice(); this.ys = a.ys; this.yx = a.yx;
    this.sx = a.sx; const n = this.n = this.kind.length, lp = this.lp; this.streets = b.meta.streets; this.cum = new Float32Array(lp.length / 3); this.len = new Float32Array(n); this.vp = new Float32Array(lp.length / 3); this.from = new Int32Array(n).fill(-1); this.bend = new Float32Array(n); this.loop = new Uint8Array(n); for (const l of b.meta.loops) this.loop[l] = 1; this.stampOf = new Uint32Array(n);
    for (let l = 0; l < n; l++) {
      const p0 = this.ls[l], p1 = this.ls[l + 1]; let s = 0;
      for (let p = p0; p < p1; p++) { if (p > p0) s += Math.hypot(lp[p * 3] - lp[p * 3 - 3], lp[p * 3 + 2] - lp[p * 3 - 1]); this.cum[p] = s; }
      this.len[l] = Math.max(s, .05);
      // how fast each point may be taken: from the bend there, then braking ahead of it
      for (let p = p0; p < p1; p++) {
        let v = this.speed[l];
        if (this.kind[l] === 0 && p > p0 && p < p1 - 1) { const ax = lp[p * 3] - lp[p * 3 - 3], az = lp[p * 3 + 2] - lp[p * 3 - 1], bx = lp[p * 3 + 3] - lp[p * 3], bz = lp[p * 3 + 5] - lp[p * 3 + 2], t = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)), d = (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2; if (t > .04 && d > .5) v = Math.min(v, Math.max(3, Math.sqrt(2.6 * d / t))); }
        this.vp[p] = v;
      }
      for (let p = p1 - 2; p >= p0; p--) this.vp[p] = Math.min(this.vp[p], Math.sqrt(this.vp[p + 1] ** 2 + 2 * 1.6 * (this.cum[p + 1] - this.cum[p])));
      const h = (i: number, j: number) => Math.atan2(lp[j * 3] - lp[i * 3], -(lp[j * 3 + 2] - lp[i * 3 + 2])); this.bend[l] = p1 - p0 > 2 ? wrap(h(p1 - 2, p1 - 1) - h(p0, p0 + 1)) : 0;
      let last = -1; for (let p = p0; p < p1; p++) { const k = KEY(Math.floor(lp[p * 3] / CELL), Math.floor(lp[p * 3 + 2] / CELL)); if (k !== last) { last = k; const c = this.cells.get(k); if (!c) this.cells.set(k, [l]); else if (c[c.length - 1] !== l) c.push(l); } }
    }
    const cnt = new Uint32Array(n + 1); for (const t of this.nx) cnt[t + 1]++; for (let i = 0; i < n; i++) cnt[i + 1] += cnt[i]; this.ps = cnt; this.px = new Uint32Array(this.nx.length); const at = cnt.slice();
    for (let l = 0; l < n; l++) for (let k = this.ns[l]; k < this.ns[l + 1]; k++) { const t = this.nx[k]; this.px[at[t]++] = l; if (this.from[t] < 0) this.from[t] = l; }
    this.shift = new Float32Array(n); this.knot = new Uint8Array(n); for (let l = 0; l < n; l++) { const a = this.ls[l], b = this.ls[l + 1]; if (this.kind[l] === 0) for (let i = a + 1; i < b - 1; i++) { const ax = lp[i * 3] - lp[i * 3 - 3], az = lp[i * 3 + 2] - lp[i * 3 - 1], bx = lp[i * 3 + 3] - lp[i * 3], bz = lp[i * 3 + 5] - lp[i * 3 + 2]; if (Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) > 1.35) this.knot[l] = 1; } /* (a hairpin without a radius) */ if (this.len[l] < 14) continue; for (let i = a; i < b && !this.knot[l]; i++) for (let j = i + 2; j < b; j++) if (this.cum[j] - this.cum[i] > 9 && (lp[i * 3] - lp[j * 3]) ** 2 + (lp[i * 3 + 2] - lp[j * 3 + 2]) ** 2 < 8.5) { this.knot[l] = 1; break; } }
    this.joint = new Uint8Array(n); this.gate = new Uint8Array(n); for (let l = 0; l < n; l++) { const f = this.from[l]; if (this.kind[l] === 0 && f >= 0 && this.kind[f] === 0 && this.len[l] < 60) this.joint[l] = 1; if (this.kind[l] === 1 || f >= 0 && this.kind[f] === 0 && (this.sig[f] >= 0 || this.stop[f])) this.gate[l] = 1; }
    // a second lamp or stop sign a few metres after the first belongs to the same crossing: whoever is in goes on
    for (let pass = 0; pass < 2; pass++) for (let l = 0; l < n; l++) if ((this.sig[l] >= 0 || this.stop[l]) && this.len[l] < 14 && this.from[l] >= 0) { let all = true; for (let k = this.ps[l]; k < this.ps[l + 1]; k++) if (!this.gate[this.px[k]]) all = false; if (all) { this.sig[l] = -1; this.stop[l] = 0; } }
    this.signals = b.meta.signals.map((s: any) => ({ ...s, total: s.cycle.reduce((q: number, c: any) => q + c[0], 0) })); this.signals.forEach((s, i) => s.groups.forEach((g) => this.sigOf.set(g, i)));
    this.free = this.freed(); this.walks = new Walks(a);
  }

  /** a place on a lane; beyond its ends the lane goes straight on */
  at(l: number, s: number, o: Spot, lat = 0): Spot {
    const c = this.cum, p = this.lp; let a = this.ls[l], b = this.ls[l + 1] - 1;
    if (s >= c[b]) a = b - 1; else if (s > 0) { let e = b; while (e - a > 1) { const m = (a + e) >> 1; if (c[m] <= s) a = m; else e = m; } }
    b = a + 1; const d = c[b] - c[a] || 1e-3, k = (s - c[a]) / d, i = a * 3, j = b * 3, fx = (p[j] - p[i]) / d, fz = (p[j + 2] - p[i + 2]) / d;
    o.x = p[i] + (p[j] - p[i]) * k - fz * lat; o.y = p[i + 1] + (p[j + 1] - p[i + 1]) * clamp(k, 0, 1); o.z = p[i + 2] + (p[j + 2] - p[i + 2]) * k + fx * lat; o.fx = fx; o.fz = fz; return o;
  }
  /** speed the road allows there */
  limit(l: number, s: number): number { const c = this.cum; let a = this.ls[l], e = this.ls[l + 1] - 1; if (s <= 0) return this.vp[a]; if (s >= c[e]) return this.vp[e]; while (e - a > 1) { const m = (a + e) >> 1; if (c[m] <= s) a = m; else e = m; } const k = (s - c[a]) / (c[e] - c[a] || 1); return this.vp[a] + (this.vp[e] - this.vp[a]) * k; }
  /** nearest place of a lane to a point: metres along, metres to the right, and the direction there */
  private pj = { s: 0, lat: 0, d: 0, y: 0, fx: 0, fz: 1, seg: 0 };
  project(l: number, x: number, z: number, /** only look near this point of the lane (as `seg` of an earlier answer) */ hint = -1) {
    const p = this.lp, c = this.cum, o = this.pj; let best = 1e18; const a0 = this.ls[l], b0 = this.ls[l + 1] - 1, a1 = hint < 0 ? a0 : Math.max(a0, hint - 5), b1 = hint < 0 ? b0 : Math.min(b0, hint + 6);
    for (let a = a1; a < b1; a++) {
      const i = a * 3, dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], d = c[a + 1] - c[a]; if (d < 1e-4) continue; const fx = dx / d, fz = dz / d, wx = x - p[i], wz = z - p[i + 2]; let t = wx * fx + wz * fz; if (a > a0 && t < 0) t = 0; if (a < b0 - 1 && t > d) t = d; const ex = wx - fx * t, ez = wz - fz * t, q = ex * ex + ez * ez;
      if (q < best) { best = q; o.seg = a; o.s = c[a] + t; o.lat = -fz * wx + fx * wz; o.d = Math.sqrt(q); o.y = p[i + 1] + (p[i + 4] - p[i + 1]) * clamp(t / d, 0, 1); o.fx = fx; o.fz = fz; }
    } return o;
  }
  /** every lane that has a point within about r (+ up to one cell) of a place */
  near(x: number, z: number, r: number, f: (lane: number) => void) { const st = ++this.stamp; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const c = this.cells.get(KEY(i, j)); if (c) for (const l of c) if (this.stampOf[l] !== st) { this.stampOf[l] = st; f(l); } } }
  known(l: number) { return this.conf.has(l); }
  /** lanes of the same junction that this one crosses, joins or leaves together with; worked out when first asked */
  conflicts(l: number): Conflict[] {
    let r = this.conf.get(l); if (r) return r; r = []; this.conf.set(l, r); if (this.kind[l] === 0 && !this.joint[l]) return this.strangers(l, r); const NEAR = 2.45, L = this.len[l], n = Math.max(3, Math.ceil(L)), px = new Float32Array(n), pz = new Float32Array(n), o: Spot = { x: 0, y: 0, z: 0, fx: 0, fz: 0 }; let cx = 0, cz = 0, cy = 0;
    for (let i = 0; i < n; i++) { this.at(l, L * i / (n - 1), o); px[i] = o.x; pz[i] = o.z; cx += o.x / n; cz += o.z / n; cy += o.y / n; }
    const cand: number[] = []; this.near(cx, cz, L / 2 + 6, (m) => { if (m !== l && (this.kind[m] === 1 || this.joint[m])) cand.push(m); });
    for (const m of cand) {
      if (this.leads(l, m) || this.leads(m, l)) continue; const M = this.len[m], k = Math.max(3, Math.ceil(M)); let a0 = 1e9, a1 = -1, b0 = 1e9, b1 = -1, dot = 0, cnt = 0;
      for (let j = 0; j < k; j++) { const s = M * j / (k - 1); this.at(m, s, o); if (Math.abs(o.y - cy) > 3.5) continue; let hit = false; for (let i = 0; i < n; i++) if ((px[i] - o.x) ** 2 + (pz[i] - o.z) ** 2 < NEAR * NEAR) { const q = L * i / (n - 1); if (q < a0) a0 = q; if (q > a1) a1 = q; hit = true; const e = Math.min(n - 2, i), hx = px[e + 1] - px[e], hz = pz[e + 1] - pz[e]; dot += (hx * o.fx + hz * o.fz) / (Math.hypot(hx, hz) || 1); cnt++; } if (hit) { if (s < b0) b0 = s; if (s > b1) b1 = s; } }
      if (a1 >= 0) r.push({ other: m, a0, a1, b0, b1, along: dot / cnt > .82, fork: this.from[m] === this.from[l] });
    } return this.strangers(l, r);
  }
  /** lanes of other roads that lie on top of this one for a stretch (tight corners, motorway tapers, two roads drawn too close together) */
  private strangers(l: number, r: Conflict[]): Conflict[] {
    if (this.loop[l]) return r; const hint = new Map<number, number>(), kin = new Set<number>([l]); for (let q = this.left[l]; q >= 0; q = this.left[q]) kin.add(q); for (let q = this.right[l]; q >= 0; q = this.right[q]) kin.add(q); const own = this.kind[l] === 0 && !this.joint[l], L = this.len[l], hit = new Map<number, { a0: number; a1: number; b0: number; b1: number; dot: number; n: number; d: number }>(), o: Spot = { x: 0, y: 0, z: 0, fx: 0, fz: 0 };
    for (let s = .5; s < L; s += L > 200 ? 3 : 1.5) { this.at(l, s, o); const { x, y, z, fx, fz } = o; this.near(x, z, .5, (m) => { if (kin.has(m) || this.loop[m] || (!own && (this.kind[m] === 1 || this.joint[m])) || this.leads(l, m) || this.leads(m, l)) return; const p = this.project(m, x, z, hint.get(m) ?? -1); hint.set(m, p.seg); if (p.d > (p.fx * fx + p.fz * fz < -.75 ? 2.2 : 1.7) || Math.abs(p.y - y) > 2 || p.s <= .05 || p.s >= this.len[m] - .05) return; let h = hit.get(m); if (!h) hit.set(m, h = { a0: s, a1: s, b0: p.s, b1: p.s, dot: 0, n: 0, d: 9 }); h.a1 = s; h.b0 = Math.min(h.b0, p.s); h.b1 = Math.max(h.b1, p.s); h.dot += p.fx * fx + p.fz * fz; h.n++; h.d = Math.min(h.d, p.d); }); }
    for (const [m, h] of hit) if (h.n > 1) if (h.dot / h.n < -.75) this.shift[l] = Math.max(this.shift[l], Math.min(.6, (2.4 - h.d) / 2)); /* (oncoming: both keep to the right) */ else r.push({ other: m, a0: h.a0, a1: h.a1, b0: h.b0, b1: h.b1, along: h.dot / h.n > .8, fork: false }); return r;
  }
  /** 1 = from here one gets on to the rest of the city without changing lanes; the others are dead ends that only lead round and round */ readonly free: Uint8Array;
  private freed() {
    const flood = (from: number, st: Uint32Array, to: Uint32Array) => { const seen = new Uint8Array(this.n), q = [from]; seen[from] = 1; for (let i = 0; i < q.length; i++) for (let j = st[q[i]]; j < st[q[i] + 1]; j++) if (!seen[to[j]]) { seen[to[j]] = 1; q.push(to[j]); } return { seen, n: q.length }; }, r = dice(5);
    for (let k = 0; k < 40; k++) { const at = Math.floor(r() * this.n); if (flood(at, this.ns, this.nx).n > this.n * .4) return flood(at, this.ps, this.px).seen; } return new Uint8Array(this.n).fill(1);
  }
  private leads(a: number, b: number) { for (let k = this.ns[a]; k < this.ns[a + 1]; k++) if (this.nx[k] === b) return true; return false; }
  /** what a group of lamps shows at time t: RED, YELLOW or GREEN; `left` = seconds until that ends (never less than 0) */
  left_ = 0;
  light(g: number, t: number): number {
    const i = this.sigOf.get(g); if (i === undefined) return RED; const s = this.signals[i]; let q = (t + s.offset) % s.total, k = 0; while (q >= s.cycle[k][0]) { q -= s.cycle[k][0]; k = (k + 1) % s.cycle.length; }
    const [d, on] = s.cycle[k]; if (on.includes(g)) { this.left_ = d - q; return GREEN; }
    if (!on.length) { const was = s.cycle[(k + s.cycle.length - 1) % s.cycle.length]; if (was[1].includes(g) && q < 3.6) { this.left_ = 3.6 - q; return YELLOW; } } this.left_ = 0; return RED;
  }
  /** which signal a group belongs to (-1 none), and what it is doing: phase number, seconds into it, seconds left of it */
  centre(i: number): [number, number] { return [this.sx[i * 3], this.sx[i * 3 + 2]]; }
  signalOf(g: number) { return this.sigOf.get(g) ?? -1; }
  phase(i: number, t: number) { const s = this.signals[i]; let q = (t + s.offset) % s.total, k = 0; while (q >= s.cycle[k][0]) { q -= s.cycle[k][0]; k = (k + 1) % s.cycle.length; } return { k, at: q, left: s.cycle[k][0] - q, cycle: s.cycle }; }
  /** the signal's clock jumps ahead (a green nobody needs is cut short, a phase nobody waits for is left out) */
  hasten(i: number, sec: number) { const s = this.signals[i]; s.offset = (s.offset + sec + s.total) % s.total; }
  /** seconds a group will still show red (0 = not red) */
  redFor(g: number, t: number): number { for (let k = 0; k < 90; k += 1) if (this.light(g, t + k) !== RED) return k; return 90; }
}

/** The pavement graph. Nodes, edges with a width and a sort: 0 pavement, 1 crossing, 2 promenade or park path, 3 beach */
export class Walks {
  readonly p: Float32Array; readonly e: Uint32Array; readonly w: Float32Array; readonly k: Uint8Array; readonly sig: Int32Array; readonly sig2: Int32Array; readonly len: Float32Array; readonly ns: Uint32Array; readonly ne: Uint32Array; readonly n: number; private cells = new Map<number, number[]>();
  constructor(a: any) {
    this.p = a.wp; this.e = a.we; this.w = a.ww; this.k = a.wk.slice(); this.sig = a.wsig.slice(); this.sig2 = a.wsig2; const E = this.n = this.w.length, N = this.p.length / 3; this.len = new Float32Array(E); const c = new Uint32Array(N + 1);
    for (let i = 0; i < E; i++) { const u = this.e[i * 2], v = this.e[i * 2 + 1], p = this.p; this.len[i] = Math.hypot(p[u * 3] - p[v * 3], p[u * 3 + 2] - p[v * 3 + 2]); c[u + 1]++; c[v + 1]++; const m = Math.max(1, Math.ceil(this.len[i] / CELL)); let last = -1; for (let q = 0; q <= m; q++) { const k = KEY(Math.floor((p[u * 3] + (p[v * 3] - p[u * 3]) * q / m) / CELL), Math.floor((p[u * 3 + 2] + (p[v * 3 + 2] - p[u * 3 + 2]) * q / m) / CELL)); if (k !== last) { last = k; const l = this.cells.get(k); if (!l) this.cells.set(k, [i]); else if (l[l.length - 1] !== i) l.push(i); } } }
    for (let i = 0; i < N; i++) c[i + 1] += c[i]; this.ns = c; this.ne = new Uint32Array(E * 2); const at = c.slice(); for (let i = 0; i < E; i++) { this.ne[at[this.e[i * 2]]++] = i; this.ne[at[this.e[i * 2 + 1]]++] = i; }
  }
  near(x: number, z: number, r: number): number[] { const s = new Set<number>(); for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const e of this.cells.get(KEY(i, j)) ?? []) s.add(e); return [...s]; }
  /** a pavement line that runs over a street is a crossing too, even when nobody has mapped it as one: found out when somebody first comes near */
  private known = new Set<number>();
  check(net: Net, x: number, z: number, r: number) {
    const p = this.p; for (const e of this.near(x, z, r)) {
      if (this.known.has(e)) continue; this.known.add(e); if (this.k[e] !== 0 && this.k[e] !== 2) continue; const a = this.e[e * 2] * 3, b = this.e[e * 2 + 1] * 3, ax = p[a], az = p[a + 2], dx = p[b] - ax, dz = p[b + 2] - az, y = (p[a + 1] + p[b + 1]) / 2; let hit = false, sig = -1;
      net.near(ax + dx / 2, az + dz / 2, this.len[e] / 2 + 1, (l) => { if (net.kind[l] !== 0 && !hit && net.kind[l] !== 1 || net.cls[l] === 5) return; for (let q = net.ls[l]; q + 1 < net.ls[l + 1]; q++) { const i = q * 3, lx = net.lp[i], lz = net.lp[i + 2], ex = net.lp[i + 3] - lx, ez = net.lp[i + 5] - lz, D = dx * ez - dz * ex; if (Math.abs(D) < 1e-6 || Math.abs(net.lp[i + 1] - y) > 2) continue; const t = ((lx - ax) * ez - (lz - az) * ex) / D, u = ((lx - ax) * dz - (lz - az) * dx) / D; if (t < 0 || t > 1 || u < 0 || u > 1) continue; hit = true; if (net.kind[l] === 0 && net.sig[l] >= 0 && net.len[l] - net.cum[q] < 28) sig = net.sig[l]; return; } });
      if (hit) { this.k[e] = 1; if (this.sig[e] < 0) this.sig[e] = sig; }
    }
  }
  other(edge: number, node: number) { return this.e[edge * 2] === node ? this.e[edge * 2 + 1] : this.e[edge * 2]; }
}

/** which district a place lies in ('' = none) */
export class Zones {
  constructor(private z: { id: string; poly: number[][] }[]) {}
  at(x: number, z: number): string { for (const q of this.z) { let c = false; const p = q.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; if (c) return q.id; } return ''; }
}

/** The houses as a coarse picture seen from above, to ask whether something is hidden behind them. 4 m per dot, value = height above ground in metres (up to 255) */
export class Blinds {
  private g: Uint8Array; private W: number; private H: number;
  constructor(b: Bx, private x0: number, private z0: number, x1: number, z1: number, private s = 4) {
    this.W = Math.ceil((x1 - x0) / s); this.H = Math.ceil((z1 - z0) / s); this.g = new Uint8Array(this.W * this.H); const P = b.a.pts, st = b.a.start, ht = b.a.height, base = b.a.base;
    for (let i = 0; i < ht.length; i++) { if (base[i] > 6) continue; const a = st[i], e = st[i + 1]; let z0_ = 1e9, z1_ = -1e9; for (let k = a; k < e; k++) { z0_ = Math.min(z0_, P[k * 2 + 1]); z1_ = Math.max(z1_, P[k * 2 + 1]); }
      for (let j = Math.max(0, Math.ceil((z0_ - z0) / s - .5)); j < this.H; j++) { const z = z0 + (j + .5) * s; if (z > z1_) break; const xs: number[] = []; for (let k = a, m = e - 1; k < e; m = k++) { const za = P[k * 2 + 1], zb = P[m * 2 + 1]; if ((za > z) !== (zb > z)) xs.push(P[k * 2] + (P[m * 2] - P[k * 2]) * (z - za) / (zb - za)); } xs.sort((p, q) => p - q); for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] - x0) / s - .5)); c < this.W && x0 + (c + .5) * s <= xs[k + 1]; c++) { const o = j * this.W + c; this.g[o] = Math.max(this.g[o], Math.min(255, ht[i])); } } }
  }
  at(x: number, z: number) { const i = Math.floor((x - this.x0) / this.s), j = Math.floor((z - this.z0) / this.s); return i < 0 || j < 0 || i >= this.W || j >= this.H ? 0 : this.g[j * this.W + i]; }
  /** is a thing of about 2 m at b hidden from an eye at a (height h above the ground)? */
  hides(ax: number, az: number, h: number, bx: number, bz: number): boolean { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (this.s * .9)); for (let i = 1; i < n; i++) { const k = i / n; if (this.at(ax + (bx - ax) * k, az + (bz - az) * k) > h + (2 - h) * k) return true; } return false; }
}
