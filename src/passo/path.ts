import { World, ROAD_W, STEP, type Road } from './world';
/** a way through the country: a chain of roads laid end to end, with the line and the speed a good driver would take */
export interface Leg { road: number; from: number; to: number; dir: 1 | -1 }
export interface Pt { x: number; y: number; z: number; tx: number; tz: number; k: number; bank: number }
export class Path {
  n = 0; len = 0; road!: Int16Array; rs!: Float32Array; rd!: Int8Array; k!: Float32Array; line!: Float32Array; vmax!: Float32Array; closed: boolean;
  constructor(public w: World, public legs: Leg[], closed: boolean, public grip = 9.3, cap = 74) {
    this.closed = closed; const R: number[] = [], S: number[] = [], D: number[] = []; for (const l of legs) { const r = w.roads[l.road]; let L = (l.to - l.from) * l.dir; if (L <= 0 && r.closed) L += r.len; for (let q = 0; q < L; q += STEP) { R.push(l.road); S.push(l.from + q * l.dir); D.push(l.dir); } }
    const n = this.n = R.length; this.len = n * STEP; this.road = Int16Array.from(R); this.rs = Float32Array.from(S); this.rd = Int8Array.from(D); const f = () => new Float32Array(n); this.k = f(); this.line = f(); this.vmax = f(); for (let i = 0; i < n; i++) this.k[i] = w.at(w.roads[R[i]], S[i], 0).k * D[i];
    const ix = (i: number) => closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i)); const box = (a: Float32Array, h: number) => { const o = f(); for (let i = 0; i < n; i++) { let s = 0; for (let q = -h; q <= h; q++) s += a[ix(i + q)]; o[i] = s / (2 * h + 1); } return o; };
    // clip the inside at the apex, wide before and after
    const near = box(this.k, 6), wide = box(this.k, 34); const own = w.single && legs[0].dir > 0 ? w.roads[legs[0].road].line : null; for (let i = 0; i < n; i++) this.line[i] = own ? own[Math.min(own.length - 1, Math.round(S[i] / STEP))] : Math.max(-3.5, Math.min(3.5, near[i] * 300 - wide[i] * 130)); this.line = box(box(this.line, 9), 9);
    for (let i = 0; i < n; i++) { const c = Math.max(1e-4, Math.abs(near[i]) * .88); this.vmax[i] = Math.min(cap, Math.sqrt(grip / c)); } for (let p = 0; p < 2; p++) for (let i = n - 1; i >= 0; i--) { if (!closed && i === n - 1) continue; const v = this.vmax[ix(i + 1)]; this.vmax[i] = Math.min(this.vmax[i], Math.sqrt(v * v + 2 * grip * .88 * STEP)); }
  }
  ix(s: number) { const i = Math.floor(s / STEP); return this.closed ? ((i % this.n) + this.n) % this.n : Math.max(0, Math.min(this.n - 1, i)); }
  samp(a: Float32Array, s: number) { const i = this.ix(s), j = this.ix(s + STEP), t = s / STEP - Math.floor(s / STEP); return a[i] + (a[j] - a[i]) * t; }
  /** d is to the right of travel */
  at(s: number, d: number): Pt { const i = this.ix(s), dir = this.rd[i], t = s / STEP - Math.floor(s / STEP), p = this.w.at(this.w.roads[this.road[i]], this.rs[i] + t * STEP * dir, d * dir); return { x: p.x, y: p.y, z: p.z, tx: p.tx * dir, tz: p.tz * dir, k: p.k * dir, bank: 0 }; }
  /** where along the way a point is; looks near the last answer first */
  find(x: number, z: number, near = -1): { s: number; d: number; dist: number } { let b = 1e12, bi = 0; const t = (i: number) => { const p = this.w.roads[this.road[i]], h = p.closed ? p.len / p.n : p.len / (p.n - 1), q = Math.round(this.rs[i] / h), k = p.closed ? ((q % p.n) + p.n) % p.n : Math.max(0, Math.min(p.n - 1, q)); const d = (p.x[k] - x) ** 2 + (p.z[k] - z) ** 2; if (d < b) { b = d; bi = i; } }; if (near >= 0) { const c = Math.floor(near / STEP); for (let q = -30; q <= 60; q++) t(this.ix((c + q) * STEP)); } if (near < 0 || b > 45 * 45) for (let i = 0; i < this.n; i += 2) t(i); const p = this.at(bi * STEP, 0), al = (x - p.x) * p.tx + (z - p.z) * p.tz; return { s: bi * STEP + al, d: (x - p.x) * -p.tz + (z - p.z) * p.tx, dist: Math.sqrt(b) }; }
}
export interface Route { id: string; name: string; sub: string; laps: number; path: Path; km: number; startAt: number; prize: number }
/** the events. Direction at each junction follows the way the link road leaves the main one, so no route asks for a hairpin at a fork */
export function routes(w: World): Route[] {
  if (w.single) { const P = w.place, r = w.roads[0]; const lap = new Path(w, [{ road: 0, from: 0, to: r.len - .01, dir: 1 }], true, P.grip, 92); return [{ id: P.id, name: P.name, sub: P.line, laps: P.laps, path: lap, km: r.len * P.laps / 1000, startAt: r.start!, prize: P.prize }]; }
  const g = w.roads[0], bo = w.roads[1], la = w.roads[2]; const on = (r: Road, x: number, z: number) => w.near(x, z, 200, r.id)!; const vil = on(g, -1290, 1130).s, pass = on(g, 130, -1290).s, lake = on(g, 1430, 640).s;
  const join = (r: Road, end: 0 | 1, o: Road) => { const i = end ? r.n - 1 : 0, h = on(o, r.x[i], r.z[i]), dir = (Math.sign(h.tx * r.tx[i] + h.tz * r.tz[i]) || 1) as 1 | -1; return { s: h.s, dir }; }; const A = join(bo, 0, g), B = join(bo, 1, g), C = join(la, 0, g), D = join(la, 1, bo);
  const list: Route[] = []; const add = (id: string, name: string, sub: string, legs: Leg[], closed: boolean, laps: number, prize: number) => { const p = new Path(w, legs, closed); list.push({ id, name, sub, laps, path: p, km: p.len * laps / 1000, startAt: 90, prize }); }; const off = (s: number, d: number) => ((s + d) % g.len + g.len) % g.len;
  add('salita', 'La Salita', 'Lake shore to the pass, up the hairpins', [{ road: 0, from: off(lake, 60), to: off(pass, 40), dir: 1 }], false, 1, 1400);
  add('bosco', 'Strada del Bosco', 'Flat out under the beeches, up to the pass', [{ road: 0, from: off(A.s, -A.dir * 700), to: A.s, dir: A.dir }, { road: 1, from: 0, to: bo.len, dir: 1 }, { road: 0, from: B.s, to: off(B.s, B.dir * 420), dir: B.dir }], false, 1, 1000);
  add('discesa', 'La Discesa', 'Down from the snowline, fast and narrow', [{ road: 0, from: off(pass, -60), to: off(vil, 60), dir: 1 }], false, 1, 1200);
  add('lago', 'Via del Lago', 'Lake shore, then across to the wood road', [{ road: 0, from: off(C.s, -C.dir * 1500), to: C.s, dir: C.dir }, { road: 2, from: 0, to: la.len, dir: 1 }, { road: 1, from: D.s, to: D.dir > 0 ? bo.len : 0, dir: D.dir }], false, 1, 1100);
  add('giro', 'Giro Nero', 'The whole mountain, one lap', [{ road: 0, from: off(vil, 80), to: off(vil, 78), dir: 1 }], true, 1, 2600);
  return list;
}
export { ROAD_W };
