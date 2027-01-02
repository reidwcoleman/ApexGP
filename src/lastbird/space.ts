import { BOXES, DRUMS, GATES, PANES, type Vec } from './level.ts';

/** What is solid, and how things move, look and find their way through it. No picture in here: it runs in Node as well. */
export interface V3 { x: number; y: number; z: number }
export interface Solid { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; m: string; on: boolean; /** which pane of glass it is */ pane: number; /** a door that opens once */ gate: number; /** a drum of fuel */ drum: number; /** rails and the like: bullets and eyes go through */ thin: boolean }
export interface Body extends V3 { vx: number; vy: number; vz: number; r: number; h: number; grounded: boolean }
export interface Hit { t: number; x: number; y: number; z: number; n: V3; s: Solid }
export const CELL = 4, GX = 10, GZ = 50, OX = -20, OZ = -106;
const EPS = 1e-4;

export class Space {
  readonly solids: Solid[] = [];
  readonly panes: { s: Solid; hp: number }[] = [];
  readonly gates: Solid[] = []; readonly drums: Solid[] = [];
  private readonly cells: Solid[][] = Array.from({ length: GX * GZ }, () => []);
  constructor() {
    const add = (a: Vec, b: Vec, m: string, pane = -1, gate = -1) => {
      const s: Solid = { x0: a[0], y0: a[1], z0: a[2], x1: b[0], y1: b[1], z1: b[2], m, on: true, pane, gate, drum: -1, thin: m === 'rail' || m === 'clip' };
      this.solids.push(s);
      for (let i = this.cx(s.x0); i <= this.cx(s.x1); i++) for (let k = this.cz(s.z0); k <= this.cz(s.z1); k++) this.cells[k * GX + i].push(s);
      return s;
    };
    for (const b of BOXES) if (b.only !== 'see') add(b.a, b.b, b.m);
    PANES.forEach((p, i) => this.panes.push({ s: add(p.a, p.b, 'glass', i), hp: 1 }));
    DRUMS.forEach(([x, y, z], i) => { const d = add([x - 0.28, y, z - 0.28], [x + 0.28, y + 0.88, z + 0.28], 'drum'); d.drum = i; this.drums.push(d); });
    GATES.forEach((g, i) => this.gates.push(add(g.a, g.b, g.m, -1, i)));
  }
  mend() { for (const p of this.panes) { p.s.on = true; p.hp = 1; } for (const g of this.gates) g.on = true; for (const d of this.drums) d.on = true; }
  open(id: string) { const i = GATES.findIndex((g) => g.id === id); if (i >= 0) this.gates[i].on = false; }
  private cx(x: number) { return Math.min(GX - 1, Math.max(0, Math.floor((x - OX) / CELL))); }
  private cz(z: number) { return Math.min(GZ - 1, Math.max(0, Math.floor((z - OZ) / CELL))); }
  /** the solids about a box */
  private near(x0: number, z0: number, x1: number, z1: number): Solid[] {
    const i0 = this.cx(x0), i1 = this.cx(x1), k0 = this.cz(z0), k1 = this.cz(z1);
    if (i0 === i1 && k0 === k1) return this.cells[k0 * GX + i0];
    const out: Solid[] = [];
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) for (const s of this.cells[k * GX + i]) if (!out.includes(s)) out.push(s);
    return out;
  }
  about(x: number, z: number) { return this.near(x - 0.3, z - 0.3, x + 0.3, z + 0.3); }
  /** what an upright box would be inside of */
  touching(x: number, y: number, z: number, r: number, h: number, ghost = false): Solid | null {
    for (const s of this.near(x - r, z - r, x + r, z + r)) if (s.on && !(ghost && s.gate >= 0) && x + r > s.x0 + EPS && x - r < s.x1 - EPS && z + r > s.z0 + EPS && z - r < s.z1 - EPS && y + h > s.y0 + EPS && y < s.y1 - EPS) return s;
    return null;
  }
  /** the floor under a point, or -99 */
  floorUnder(x: number, y: number, z: number, r = 0.05): number {
    let f = -99;
    for (const s of this.near(x - r, z - r, x + r, z + r)) if (s.on && !s.thin && s.y1 <= y + EPS && s.y1 > f && x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1) f = s.y1;
    return f;
  }
  /** move a body and stop it at what it meets. Returns what it ran into sideways; stepping up small things on the way */
  move(b: Body, dt: number, step: number, ghost = false): { wall: Solid | null; nx: number; nz: number; land: number } {
    const out = { wall: null as Solid | null, nx: 0, nz: 0, land: 0 };
    const n = Math.max(1, Math.ceil((Math.max(Math.abs(b.vx), Math.abs(b.vz), Math.abs(b.vy)) * dt) / 0.18)), h = dt / n;
    let onGround = false;
    for (let i = 0; i < n; i++) {
      for (const ax of ['x', 'z'] as const) {
        const d = (ax === 'x' ? b.vx : b.vz) * h;
        if (!d) continue;
        b[ax] += d;
        const s = this.touching(b.x, b.y, b.z, b.r, b.h, ghost);
        if (!s) continue;
        // a step up?
        const up = s.y1 - b.y;
        if (up > 0 && up <= step && (b.grounded || onGround || b.vy <= 0.5) && !this.touching(b.x, s.y1 + 0.001, b.z, b.r, b.h, ghost)) { b.y = s.y1; if (b.vy < 0) b.vy = 0; onGround = true; continue; }
        b[ax] = ax === 'x' ? (d > 0 ? s.x0 - b.r : s.x1 + b.r) : d > 0 ? s.z0 - b.r : s.z1 + b.r;
        if (this.touching(b.x, b.y, b.z, b.r, b.h, ghost)) b[ax] -= d; // (a corner between two of them)
        out.wall = s;
        if (ax === 'x') { out.nx = -Math.sign(d); b.vx = 0; } else { out.nz = -Math.sign(d); b.vz = 0; }
      }
      const d = b.vy * h;
      b.y += d;
      const s = this.touching(b.x, b.y, b.z, b.r, b.h, ghost);
      if (s) {
        if (d <= 0) { let top = s.y1; for (let t = this.touching(b.x, top + 0.001, b.z, b.r, b.h, ghost), k = 0; t && k < 4 && t.y1 - b.y < 0.6; t = this.touching(b.x, top + 0.001, b.z, b.r, b.h, ghost), k++) top = t.y1; out.land = Math.max(out.land, -b.vy); b.y = top; onGround = true; } else b.y = s.y0 - b.h - 0.002;
        b.vy = 0;
      }
    }
    if (!onGround && b.vy <= 0) {
      // (kept to the floor going down steps)
      const f = this.floorUnder(b.x, b.y + 0.02, b.z, b.r - 0.01);
      if (b.y - f < (b.grounded ? step : 0.02)) { b.y = f; onGround = true; b.vy = 0; }
    }
    b.grounded = onGround;
    return out;
  }
  /** the first thing on a line. d is a unit vector */
  ray(o: V3, d: V3, max: number, glass = true): Hit | null {
    let best = max, hit: Solid | null = null, ax = 0;
    const ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9);
    const test = (s: Solid) => {
      if (!s.on || s.thin || (!glass && s.pane >= 0)) return;
      const ax0 = (s.x0 - o.x) * ix, ax1 = (s.x1 - o.x) * ix, ay0 = (s.y0 - o.y) * iy, ay1 = (s.y1 - o.y) * iy, az0 = (s.z0 - o.z) * iz, az1 = (s.z1 - o.z) * iz;
      const tx = Math.min(ax0, ax1), ty = Math.min(ay0, ay1), tz = Math.min(az0, az1), t0 = Math.max(tx, ty, tz), t1 = Math.min(Math.max(ax0, ax1), Math.max(ay0, ay1), Math.max(az0, az1));
      if (t0 > t1 || t0 < 0 || t0 >= best) return;
      best = t0; hit = s; ax = t0 === tx ? 0 : t0 === ty ? 1 : 2;
    };
    // the cells along it, one after another, till something nearer than the next cell has been met
    let i = this.cx(o.x), k = this.cz(o.z);
    const si = d.x > 0 ? 1 : -1, sk = d.z > 0 ? 1 : -1, dx = Math.abs(CELL * ix), dz = Math.abs(CELL * iz);
    let nx = ((OX + (i + (si > 0 ? 1 : 0)) * CELL) - o.x) * ix, nz = ((OZ + (k + (sk > 0 ? 1 : 0)) * CELL) - o.z) * iz;
    for (let q = 0; q < 120; q++) {
      for (const s of this.cells[k * GX + i]) test(s);
      const next = Math.min(nx, nz);
      if (next > best) break;
      if (nx < nz) { i += si; nx += dx; } else { k += sk; nz += dz; }
      if (i < 0 || k < 0 || i >= GX || k >= GZ) break;
    }
    const s = hit as Solid | null;
    if (!s) return null;
    return { t: best, x: o.x + d.x * best, y: o.y + d.y * best, z: o.z + d.z * best, n: { x: ax === 0 ? -Math.sign(d.x) : 0, y: ax === 1 ? -Math.sign(d.y) : 0, z: ax === 2 ? -Math.sign(d.z) : 0 }, s };
  }
  /** can one point be seen from another? (glass does not stop it) */
  clear(a: V3, b: V3): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
    return l < 0.01 || !this.ray(a, { x: dx / l, y: dy / l, z: dz / l }, l - 0.02, false);
  }
}

/** The ways about the ship: a point every metre wherever somebody can stand, and from each how far it still is to a target.
 *  Worked out once for everybody, from the far end, so twenty people asking costs no more than one. */
export class Ways {
  readonly at: { x: number; y: number; z: number; next: { to: number; cost: number }[] }[] = [];
  private readonly grid = new Map<number, number[]>();
  far!: Float32Array;
  private readonly s: Space;
  constructor(s: Space) {
    this.s = s;
    const key = (i: number, k: number) => (i + 64) * 512 + k + 128;
    for (let i = -15; i <= 15; i++) for (let k = -97; k <= 86; k++) {
      const x = i * 1, z = k * 1, ys = new Set<number>();
      for (const b of s.about(x, z)) if (b.pane < 0 && b.gate < 0 && !b.thin && x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2 && b.y1 < 9.5) ys.add(b.y1);
      for (const y of ys) {
        // (on a flight of steps somebody stands on the highest one under them)
        let yy = y, t = s.touching(x, yy + 0.02, z, 0.3, 1.75, true);
        for (let q = 0; t && t.pane < 0 && !t.thin && t.y1 - yy <= 0.36 && q < 5; q++) { yy = t.y1; t = s.touching(x, yy + 0.02, z, 0.3, 1.75, true); }
        if (t) continue;
        const l = this.grid.get(key(i, k)) ?? [];
        if (l.some((n) => Math.abs(this.at[n].y - yy) < 0.4)) continue;
        l.push(this.at.length);
        this.grid.set(key(i, k), l);
        this.at.push({ x, y: yy, z, next: [] });
      }
    }
    this.at.forEach((a, n) => {
      const i = Math.round(a.x), k = Math.round(a.z);
      for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
        if (!di && !dk) continue;
        for (const m of this.grid.get(key(i + di, k + dk)) ?? []) {
          const b = this.at[m], dy = b.y - a.y;
          if (dy > 1.3 || !this.walk(a, b)) continue;
          a.next.push({ to: m, cost: (di && dk ? 14 : 10) + (dy < -1 ? 15 : 0) });
        }
      }
    });
    const N = this.at.length, count = new Int32Array(N + 1);
    for (const a of this.at) for (const e of a.next) count[e.to + 1]++;
    for (let i = 0; i < N; i++) count[i + 1] += count[i];
    this.first = count.slice();
    this.from = new Int32Array(count[N]); this.cost = new Uint8Array(count[N]);
    this.at.forEach((a, n) => a.next.forEach((e) => { const i = count[e.to]++; this.from[i] = n; this.cost[i] = e.cost; }));
    this.far = new Float32Array(N).fill(1e9);
  }
  /** who leads to each point, and at what cost (tenths of a metre), end to end */
  private readonly first: Int32Array; private readonly from: Int32Array; private readonly cost: Uint8Array;
  /** can somebody get from one to the other on their feet (or by dropping off an edge)? A body is walked over to see */
  private walk(a: V3, b: V3): boolean {
    if (Math.abs(a.y - b.y) < 0.02) { // level ground with nothing on it: no need
      const q = a.x !== b.x && a.z !== b.z ? [0.25, 0.5, 0.75] : [0.5];
      if (q.every((k) => { const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k; return !this.s.touching(x, a.y + 0.02, z, 0.3, 1.75, true) && Math.abs(this.s.floorUnder(x, a.y + 0.1, z) - a.y) < 0.03; })) return true;
    }
    // (a drop has to be wide enough to fall down, not a crack one would stand across)
    if (a.y - b.y > 1 && this.s.touching(b.x, b.y + 0.3, b.z, 0.37, a.y - b.y, true)) return false;
    const p: Body = { x: a.x, y: a.y + 0.01, z: a.z, vx: 0, vy: 0, vz: 0, r: 0.28, h: 1.75, grounded: true };
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    for (let t = 0; t < 14; t++) { p.vx = (dx / l) * 6; p.vz = (dz / l) * 6; p.vy = -2; const o = this.s.move(p, l / 6 / 14, 0.4, true); if (o.wall) return false; }
    return Math.hypot(p.x - b.x, p.z - b.z) < 0.3 && p.y >= b.y - 0.3 && Math.abs(this.s.floorUnder(b.x, p.y + 0.1, b.z, 0.28) - b.y) < 0.4;
  }
  nearest(p: V3): number {
    let best = -1, d = 1e9;
    const i = Math.round(p.x), k = Math.round(p.z);
    for (let r = 0; r < 4 && d > r - 0.5; r++) for (let di = -r; di <= r; di++) for (let dk = -r; dk <= r; dk++) for (const n of this.grid.get((i + di + 64) * 512 + k + dk + 128) ?? []) {
      const a = this.at[n], dy = p.y - a.y, q = Math.hypot(a.x - p.x, a.z - p.z) + (dy < -0.5 ? 8 - dy * 4 : Math.abs(dy) * 0.8);
      if (q < d) { d = q; best = n; }
    }
    return best;
  }
  private readonly heap: number[][] = Array.from({ length: 32 }, () => []);
  /** how far it is to here from everywhere (tenths of a metre). Costs are small whole numbers, so those waiting are kept in 32 piles by how far they are, taken in turn */
  aim(p: V3) {
    const from = this.nearest(p), F = this.far, H = this.heap;
    if (from < 0) return;
    F.fill(1e9);
    F[from] = 0;
    H[0].push(from);
    for (let d = 0, left = 1; left > 0; d++) {
      const pile = H[d & 31];
      for (let i = 0; i < pile.length; i++) {
        const n = pile[i];
        left--;
        if (F[n] !== d) continue;
        for (let q = this.first[n]; q < this.first[n + 1]; q++) { const m = this.from[q], c = d + this.cost[q]; if (c < F[m]) { F[m] = c; H[c & 31].push(m); left++; } }
      }
      pile.length = 0;
    }
  }
  /** the next point on somebody's way to the player: they keep to it till they are there, as the ways were walked from point
   *  to point. w.node is theirs to carry (-1 to begin with). null: there is no way, or they are there */
  step(w: { node: number }, p: V3, away = false): V3 | null {
    let a = this.at[w.node];
    if (!a || Math.hypot(a.x - p.x, a.z - p.z) > 1.75 || Math.abs(a.y - p.y) > 1.6 && p.y < a.y) { w.node = this.nearest(p); a = this.at[w.node]; if (!a) return null; }
    if (this.far[w.node] > 1e8) return null;
    if (Math.hypot(a.x - p.x, a.z - p.z) < 0.22) {
      let c = -1, f = this.far[w.node];
      for (const q of a.next) if (this.far[q.to] < 1e8 && (away ? this.far[q.to] > f && Math.abs(this.at[q.to].y - a.y) < 1 : this.far[q.to] < f)) { f = this.far[q.to]; c = q.to; }
      if (c < 0) return null;
      w.node = c; a = this.at[c];
    }
    return a;
  }
  /** the points within r of a spot, on the same deck or near it */
  around(p: V3, r: number, tall = 3.5): number[] { const out: number[] = [], i0 = Math.round(p.x), k0 = Math.round(p.z), R = Math.ceil(r); for (let i = -R; i <= R; i++) for (let k = -R; k <= R; k++) if (i * i + k * k <= r * r) for (const n of this.grid.get((i0 + i + 64) * 512 + k0 + k + 128) ?? []) if (Math.abs(this.at[n].y - p.y) < tall) out.push(n); return out; }
  private g: Float32Array | null = null; private come: Int32Array | null = null; private shut: Uint8Array | null = null;
  /** a way from one place to another, or null. Looks no further than `most` points */
  path(a: V3, b: V3, most = 5200): V3[] | null {
    const s = this.nearest(a), e = this.nearest(b); if (s < 0 || e < 0) return null; if (s === e) return [this.at[e]];
    const N = this.at.length, G = (this.g ??= new Float32Array(N)).fill(1e9), C = (this.come ??= new Int32Array(N)), D = (this.shut ??= new Uint8Array(N)).fill(0), H: number[] = [], K: number[] = [], E = this.at[e], h = (n: number) => { const q = this.at[n], dx = Math.abs(q.x - E.x), dz = Math.abs(q.z - E.z); return Math.max(dx, dz) * 10 + Math.min(dx, dz) * 4 + Math.abs(q.y - E.y) * 4; };
    const push = (n: number, k: number) => { let i = H.length; H.push(n); K.push(k); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = n; K[i] = k; };
    const pop = () => { const top = H[0], n = H.pop()!, k = K.pop()!; if (H.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && K[c + 1] < K[c]) c++; if (K[c] >= k) break; H[i] = H[c]; K[i] = K[c]; i = c; } H[i] = n; K[i] = k; } return top; };
    G[s] = 0; C[s] = -1; push(s, h(s));
    for (let q = 0; H.length && q < most;) { const n = pop(); if (D[n]) continue; D[n] = 1; q++; if (n === e) { const out: V3[] = []; for (let m = e; m >= 0; m = C[m]) out.push(this.at[m]); return out.reverse(); } for (const v of this.at[n].next) { const c = G[n] + v.cost; if (c < G[v.to]) { G[v.to] = c; C[v.to] = n; push(v.to, c + h(v.to)); } } }
    return null;
  }
}
