/**
 * Kickplate's walls and floors. A soft wall is built like a real one: a sheet of board on each side and upright studs
 * between. Each sheet is a grid of small cells that can be knocked out, each stud a column of them, so a round leaves a
 * hole to look through, buckshot an opening, and a charge a way in with splintered studs round its edge. Floors are the
 * same thing lying down (boards over joists, ceiling under them). Masonry never gives.
 *
 * Everything else (what is drawn, what stops a body, a round, a look or the light) is worked out from these grids. There
 * is no rendering in here, and the same blow with the same seed takes out the same cells on every machine.
 */

/** the side of a cell, metres */
export const CELL = 0.1;
/** studs: this far apart, this wide */
export const STUD_GAP = 0.6, STUD_W = 0.05;
/** how thick a sheet of board is */
export const SKIN = 0.016;

/** the axis across it: 0 x, 1 y (a floor), 2 z */
export type Axis = 0 | 1 | 2;
export type Kind = 'soft' | 'hard' | 'floor';
export interface V3 { x: number; y: number; z: number }
export interface Rect { u0: number; v0: number; u1: number; v1: number }

/** a cell's state: whole, knocked out, or never there (a doorway, a window) */
export const WHOLE = 1, GONE = 0, OPEN = 2;
/** the layers of a panel: the sheet on the low side of its axis, the one on the high side, the studs */
export const LOW = 1, HIGH = 2, STUDS = 4, ALL = 7;

export interface Hit {
  t: number;
  panel: Panel;
  layer: number;
  u: number;
  v: number;
  /** which way the face hit looks along the panel's axis */
  side: 1 | -1;
}

/** a random number from three whole ones, the same everywhere */
export function hash(a: number, b: number, c: number) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 1640531527);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Panel {
  id = -1;
  readonly ax: Axis;
  readonly c: number;
  readonly t: number;
  readonly kind: Kind;
  readonly u0: number;
  readonly v0: number;
  readonly nu: number;
  readonly nv: number;
  readonly low: Uint8Array;
  readonly high: Uint8Array;
  /** where each stud stands (its middle, along u) and which cells of it are left */
  readonly studs: { u: number; cells: Uint8Array }[] = [];
  /** steel bolted over one side: nothing goes through it until it is cut (0 none) */
  steel: 0 | 1 | -1 = 0;
  /** goes up with every change: what is built from the grid knows when to be built again */
  rev = 0;

  constructor(ax: Axis, c: number, t: number, r: Rect, kind: Kind, holes: Rect[] = []) {
    this.ax = ax;
    this.c = c;
    this.t = t;
    this.kind = kind;
    this.u0 = r.u0;
    this.v0 = r.v0;
    this.nu = Math.max(1, Math.round((r.u1 - r.u0) / CELL));
    this.nv = Math.max(1, Math.round((r.v1 - r.v0) / CELL));
    this.low = new Uint8Array(this.nu * this.nv).fill(WHOLE);
    for (const h of holes) {
      const a = Math.max(0, Math.round((h.u0 - r.u0) / CELL)), b = Math.min(this.nu, Math.round((h.u1 - r.u0) / CELL));
      const d = Math.max(0, Math.round((h.v0 - r.v0) / CELL)), e = Math.min(this.nv, Math.round((h.v1 - r.v0) / CELL));
      for (let j = d; j < e; j++) for (let i = a; i < b; i++) this.low[j * this.nu + i] = OPEN;
    }
    this.high = this.low.slice();
    if (kind !== 'hard') {
      for (let u = STUD_GAP / 2; u < this.nu * CELL; u += STUD_GAP) {
        const i = Math.min(this.nu - 1, Math.floor(u / CELL));
        const cells = new Uint8Array(this.nv);
        for (let j = 0; j < this.nv; j++) cells[j] = this.low[j * this.nu + i];
        this.studs.push({ u: this.u0 + u, cells });
      }
    }
  }

  get u1() { return this.u0 + this.nu * CELL; }
  get v1() { return this.v0 + this.nv * CELL; }

  /** a point of the panel (across it: w, from its middle) in the world */
  point(u: number, v: number, w = 0): V3 {
    if (this.ax === 0) return { x: this.c + w, y: v, z: u };
    if (this.ax === 1) return { x: u, y: this.c + w, z: v };
    return { x: u, y: v, z: this.c + w };
  }
  /** a point of the world on the panel: along it, up it, across it */
  local(p: V3): { u: number; v: number; w: number } {
    if (this.ax === 0) return { u: p.z, v: p.y, w: p.x - this.c };
    if (this.ax === 1) return { u: p.x, v: p.z, w: p.y - this.c };
    return { u: p.x, v: p.y, w: p.z - this.c };
  }

  private at(g: Uint8Array, u: number, v: number) {
    const i = Math.floor((u - this.u0) / CELL), j = Math.floor((v - this.v0) / CELL);
    return i < 0 || j < 0 || i >= this.nu || j >= this.nv ? OPEN : g[j * this.nu + i];
  }
  /** is there a stud here? */
  private studAt(u: number, v: number) {
    const j = Math.floor((v - this.v0) / CELL);
    if (j < 0 || j >= this.nv) return false;
    for (const s of this.studs) if (Math.abs(s.u - u) <= STUD_W / 2) return s.cells[j] === WHOLE;
    return false;
  }

  /** the first thing of the panel a ray meets after t0, or null */
  ray(o: V3, d: V3, t0: number, t1: number): Hit | null {
    // (most rays go nowhere near most walls: found out before anything is made)
    const ax = this.ax, n = ax === 0 ? d.x : ax === 1 ? d.y : d.z;
    if (n < 1e-7 && n > -1e-7) return null;
    const h = this.t / 2, w = (ax === 0 ? o.x : ax === 1 ? o.y : o.z) - this.c;
    const side = (n > 0 ? -1 : 1) as 1 | -1;
    const near = (side * h - w) / n, far = (-side * h - w) / n;
    if (far < t0 || near > t1) return null;
    const du = ax === 0 ? d.z : d.x, dv = ax === 1 ? d.z : d.y, ou = ax === 0 ? o.z : o.x, ov = ax === 1 ? o.z : o.y;
    const p0 = ou + du * near, p1 = ou + du * far, q0 = ov + dv * near, q1 = ov + dv * far, e = 0.12;
    if ((p0 < this.u0 - e && p1 < this.u0 - e) || (p0 > this.u1 + e && p1 > this.u1 + e) || (q0 < this.v0 - e && q1 < this.v0 - e) || (q0 > this.v1 + e && q1 > this.v1 + e)) return null;
    const a = { u: ou, v: ov, w };
    const first = side > 0 ? this.high : this.low, last = side > 0 ? this.low : this.high;
    if (near >= t0) {
      const u = a.u + du * near, v = a.v + dv * near;
      if (this.at(first, u, v) === WHOLE) return { t: near, panel: this, layer: side > 0 ? HIGH : LOW, u, v, side };
    }
    if (this.kind === 'hard') {
      // solid through: going in by a window and meeting the reveal
      // (only as far as the ray goes: one nearly along the wall would otherwise be followed for ever)
      const from = Math.max(near, t0), to = Math.min(far, t1), run = (to - from) * Math.hypot(du, dv), steps = Math.max(2, Math.ceil(run / (CELL * 0.5)));
      if (run > 1e-4) for (let k = near >= t0 ? 1 : 0; k < steps; k++) {
        const t = from + ((to - from) * k) / steps, u = a.u + du * t, v = a.v + dv * t;
        if (this.at(first, u, v) === WHOLE) return { t, panel: this, layer: side > 0 ? HIGH : LOW, u, v, side };
      }
      return null;
    }
    // between the sheets: the studs, each a plane or two crossed on the way
    let best = Infinity, bu = 0, bv = 0;
    for (const s of this.studs) {
      let ts: number;
      const uNear = a.u + du * near;
      if (Math.abs(uNear - s.u) <= STUD_W / 2) ts = near;
      else if (Math.abs(du) < 1e-7) continue;
      else ts = (s.u - Math.sign(du) * (STUD_W / 2) - a.u) / du;
      if (ts < Math.max(near, t0) || ts > Math.min(far, t1) || ts >= best) continue;
      const v = a.v + dv * ts, j = Math.floor((v - this.v0) / CELL);
      if (j < 0 || j >= this.nv || s.cells[j] !== WHOLE) continue;
      best = ts;
      bu = a.u + du * ts;
      bv = v;
    }
    if (best < Infinity) return { t: best, panel: this, layer: STUDS, u: bu, v: bv, side };
    if (far >= t0 && far <= t1) {
      const u = a.u + du * far, v = a.v + dv * far;
      if (this.at(last, u, v) === WHOLE) return { t: far, panel: this, layer: side > 0 ? LOW : HIGH, u, v, side };
    }
    return null;
  }

  /**
   * Knock a ragged round hole in it. r: how big; layers: which of it goes; the seed makes the edge. Returns the cells
   * that came out (along, up, layer), those left hanging by nothing among them.
   */
  blow(u: number, v: number, r: number, layers: number, seed: number): { u: number; v: number; layer: number }[] {
    const out: { u: number; v: number; layer: number }[] = [];
    if (this.kind === 'hard') return out;
    const i0 = Math.max(0, Math.floor((u - r * 1.3 - this.u0) / CELL)), i1 = Math.min(this.nu - 1, Math.floor((u + r * 1.3 - this.u0) / CELL));
    const j0 = Math.max(0, Math.floor((v - r * 1.3 - this.v0) / CELL)), j1 = Math.min(this.nv - 1, Math.floor((v + r * 1.3 - this.v0) / CELL));
    const own = Math.floor((u - this.u0) / CELL), ownV = Math.floor((v - this.v0) / CELL);
    for (const layer of [LOW, HIGH]) {
      if (!(layers & layer)) continue;
      const g = layer === LOW ? this.low : this.high;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * this.nu + i;
        if (g[k] !== WHOLE) continue;
        const d = Math.hypot(this.u0 + (i + 0.5) * CELL - u, this.v0 + (j + 0.5) * CELL - v);
        // (the cell that was hit always goes, however small the hole)
        if (!(i === own && j === ownV) && d > r * (0.88 + 0.24 * hash(i + layer * 977, j, seed))) continue;
        g[k] = GONE;
        out.push({ u: this.u0 + (i + 0.5) * CELL, v: this.v0 + (j + 0.5) * CELL, layer });
      }
      this.shed(g, layer, out);
    }
    if (layers & STUDS) for (const s of this.studs) {
      const du = Math.abs(s.u - u);
      if (du > r) continue;
      const half = Math.sqrt(r * r - du * du);
      for (let j = j0; j <= j1; j++) {
        if (s.cells[j] !== WHOLE) continue;
        const d = Math.abs(this.v0 + (j + 0.5) * CELL - v);
        // (a stud breaks off longer or shorter than the hole: the splintered ends stand out into it)
        if (d > half * (0.7 + 0.35 * hash(j, Math.round(s.u * 100), seed))) continue;
        s.cells[j] = GONE;
        out.push({ u: s.u, v: this.v0 + (j + 0.5) * CELL, layer: STUDS });
      }
    }
    if (out.length) this.rev++;
    return out;
  }

  /** pieces of a sheet joined to nothing (no edge of the panel, no stud behind them) come away */
  private shed(g: Uint8Array, layer: number, out: { u: number; v: number; layer: number }[]) {
    const { nu, nv } = this;
    const seen = new Uint8Array(nu * nv);
    const held = new Uint8Array(nu * nv);
    for (const s of this.studs) {
      const i = Math.min(nu - 1, Math.max(0, Math.floor((s.u - this.u0) / CELL)));
      for (let j = 0; j < nv; j++) if (s.cells[j] === WHOLE) held[j * nu + i] = 1;
    }
    for (let start = 0; start < g.length; start++) {
      if (g[start] !== WHOLE || seen[start]) continue;
      const piece = [start];
      seen[start] = 1;
      let fixed = false;
      for (let q = 0; q < piece.length; q++) {
        const k = piece[q], i = k % nu, j = (k / nu) | 0;
        if (held[k] || i === 0 || j === 0 || i === nu - 1 || j === nv - 1) fixed = true;
        for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
          if (a < 0 || b < 0 || a >= nu || b >= nv) continue;
          const n = b * nu + a;
          if (g[n] === WHOLE && !seen[n]) {
            seen[n] = 1;
            piece.push(n);
          }
        }
      }
      if (fixed) continue;
      for (const k of piece) {
        g[k] = GONE;
        out.push({ u: this.u0 + ((k % nu) + 0.5) * CELL, v: this.v0 + (((k / nu) | 0) + 0.5) * CELL, layer });
      }
    }
  }

  /** what is left of a layer as few rectangles as a simple sweep finds, in the panel's own metres */
  rects(layer: number): Rect[] {
    const { nu, nv } = this;
    if (layer === STUDS) {
      const out: Rect[] = [];
      for (const s of this.studs) for (let j = 0; j < nv; j++) {
        if (s.cells[j] !== WHOLE) continue;
        let e = j;
        while (e < nv && s.cells[e] === WHOLE) e++;
        out.push({ u0: s.u - STUD_W / 2, u1: s.u + STUD_W / 2, v0: this.v0 + j * CELL, v1: this.v0 + e * CELL });
        j = e;
      }
      return out;
    }
    const g = layer === LOW ? this.low : this.high;
    const used = new Uint8Array(g.length);
    const out: Rect[] = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * nu + i;
      if (g[k] !== WHOLE || used[k]) continue;
      let w = 1;
      while (i + w < nu && g[k + w] === WHOLE && !used[k + w]) w++;
      let h = 1;
      grow: while (j + h < nv) {
        for (let a = 0; a < w; a++) {
          const n = (j + h) * nu + i + a;
          if (g[n] !== WHOLE || used[n]) break grow;
        }
        h++;
      }
      for (let b = 0; b < h; b++) used.fill(1, (j + b) * nu + i, (j + b) * nu + i + w);
      out.push({ u0: this.u0 + i * CELL, u1: this.u0 + (i + w) * CELL, v0: this.v0 + j * CELL, v1: this.v0 + (j + h) * CELL });
    }
    return out;
  }

  /** is this whole stretch of it clear, both sheets and the studs? */
  clear(u0: number, u1: number, v0: number, v1: number) {
    const e = CELL / 2;
    for (let v = v0 + e; v < v1; v += CELL) for (let u = u0 + e; u < u1; u += CELL) {
      if (this.at(this.low, u, v) === WHOLE || this.at(this.high, u, v) === WHOLE) return false;
    }
    for (const s of this.studs) if (s.u + STUD_W / 2 > u0 && s.u - STUD_W / 2 < u1) {
      for (let v = v0 + e; v < v1; v += CELL) if (this.studAt(s.u, v)) return false;
    }
    return true;
  }
}

/** every panel of a building, and the questions asked of all of them */
export class Panels {
  readonly all: Panel[] = [];

  add(p: Panel) {
    p.id = this.all.length;
    this.all.push(p);
    return p;
  }

  /** the first thing on the way from o along d (a unit) */
  ray(o: V3, d: V3, max: number, t0 = 0): Hit | null {
    let best: Hit | null = null;
    for (const p of this.all) {
      const h = p.ray(o, d, t0, best ? best.t : max);
      if (h && (!best || h.t < best.t)) best = h;
    }
    return best;
  }

  /** can b be seen from a? */
  sees(a: V3, b: V3) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, n = Math.hypot(dx, dy, dz);
    if (n < 1e-6) return true;
    const d = { x: dx / n, y: dy / n, z: dz / n };
    for (const p of this.all) if (p.ray(a, d, 0, n - 1e-4)) return false;
    return true;
  }
}
