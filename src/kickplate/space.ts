import type { Box, Building, Opening } from './building.ts';
import { CELL, STUDS, STUD_W, WHOLE, type Hit, type Panel, type V3 } from './panels.ts';

/**
 * The building as something solid: what a body bumps into, stands on and climbs, and what a round or a look meets. Bodies
 * are upright boxes. A hole in a wall is a way through as soon as it is big enough, and a hole in a floor something to
 * fall down.
 */

/** half a body's width, and how high a step it takes without climbing */
export const R = 0.24, STEP = 0.36;
export const STAND = 1.78, CROUCH = 1.2, PRONE = 0.5;

export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** how tall it is now */
  h: number;
  grounded: boolean;
  /** half its width, if it is not a person's; and so low that it goes under the bottom board */
  r?: number; tiny?: boolean;
}

/** boards nailed over an opening: which of them are up, a bit each from the bottom */
export interface Boards { o: Opening; up: number; hp: number[] }
export const PLANKS = 7, PLANKS_ALL = (1 << PLANKS) - 1;

export type Struck =
  | { t: number; what: 'panel'; hit: Hit; n: V3 }
  | { t: number; what: 'box'; box: Box; n: V3 }
  | { t: number; what: 'plank'; boards: Boards; plank: number; n: V3 }
  | { t: number; what: 'ground'; n: V3 };

export class Space {
  boards: Boards[];
  /** steel gates and the like put up by the players: solid boxes that come and go */
  readonly extra: Box[] = [];

  b: Building;

  constructor(b: Building) {
    this.b = b;
    this.boards = b.openings.map((o) => ({ o, up: 0, hp: [] }));
  }
  /** another building in its place: whoever holds this goes on holding it */
  use(b: Building) {
    this.b = b;
    this.boards = b.openings.map((o) => ({ o, up: 0, hp: [] }));
    this.extra.length = 0;
  }

  // ------------------------------------------------------------------ bodies

  /** does anything solid stand in this upright box? */
  private solid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tiny = false): boolean {
    for (const p of this.b.panels.all) if (panelIn(p, x0, y0, z0, x1, y1, z1)) return true;
    for (const list of [this.b.boxes, this.extra]) for (const b of list)
      if (x1 > b.min[0] && x0 < b.max[0] && y1 > b.min[1] && y0 < b.max[1] && z1 > b.min[2] && z0 < b.max[2]) return true;
    for (const w of this.boards) {
      if (!w.up) continue;
      const o = w.o, a0 = o.ax === 0 ? x0 : z0, a1 = o.ax === 0 ? x1 : z1, u0 = o.ax === 0 ? z0 : x0, u1 = o.ax === 0 ? z1 : x1;
      if (a1 < o.c - 0.04 || a0 > o.c + 0.04 || u1 < o.u0 || u0 > o.u1) continue;
      for (let k = tiny && !o.window ? 1 : 0; k < PLANKS; k++) if (w.up >> k & 1) {
        const [v0, v1] = plankAt(o, k);
        if (y1 > v0 && y0 < v1) return true;
      }
    }
    return false;
  }

  /** could a body of this height be at this spot? */
  fits(x: number, y: number, z: number, h: number, r = R, tiny = false) {
    return y >= -0.02 && !this.solid(x - r, y + 0.02, z - r, x + r, y + h, z + r, tiny);
  }

  /** the top of whatever is under a spot, looking down from y */
  floorUnder(x: number, y: number, z: number, r = R): number {
    let top = 0;
    for (const p of this.b.panels.all) {
      if (p.ax !== 1) continue;
      const t = p.c + p.t / 2;
      if (t <= y + 1e-3 && t > top && panelIn(p, x - r, t - 0.02, z - r, x + r, t + 0.02, z + r)) top = t;
    }
    for (const list of [this.b.boxes, this.extra]) for (const b of list) {
      const t = b.max[1];
      if (t <= y + 1e-3 && t > top && x + r > b.min[0] && x - r < b.max[0] && z + r > b.min[2] && z - r < b.max[2]) top = t;
    }
    // (the cut edge of a wall blown away low down is stood on too, if it is a step or less: `move` finds it by trying)
    return top;
  }

  /** one tick of a body: along each axis by itself, up steps, down falls. Returns how hard it landed (m/s), or 0 */
  move(m: Body, dt: number): number {
    const n = Math.max(1, Math.ceil((Math.hypot(m.vx, m.vy, m.vz) * dt) / 0.12));
    let landed = 0;
    for (let k = 0; k < n; k++) {
      const s = dt / n;
      this.slide(m, 'x', m.vx * s);
      this.slide(m, 'z', m.vz * s);
      m.vy -= 14 * s;
      const want = m.y + m.vy * s;
      if (m.vy > 0) {
        if (this.fits(m.x, want, m.z, m.h, m.r, m.tiny)) m.y = want;
        else m.vy = 0;
        m.grounded = false;
        continue;
      }
      const f = this.floorUnder(m.x, m.y + 0.05, m.z, m.r);
      if (want <= f || (m.grounded && m.y - f < (m.tiny ? 0.1 : STEP) && m.vy > -3)) {
        if (!m.grounded) landed = Math.max(landed, -m.vy);
        m.y = f;
        m.vy = 0;
        m.grounded = true;
      } else if (this.fits(m.x, want, m.z, m.h, m.r, m.tiny)) {
        m.y = want;
        m.grounded = false;
      } else {
        // resting on something that is not a floor: the cut edge of a wall, a stud
        if (!m.grounded) landed = Math.max(landed, -m.vy);
        m.vy = 0;
        m.grounded = true;
      }
    }
    return landed;
  }

  private slide(m: Body, a: 'x' | 'z', d: number) {
    if (!d) return;
    const x = a === 'x' ? m.x + d : m.x, z = a === 'z' ? m.z + d : m.z;
    if (this.fits(x, m.y, z, m.h, m.r, m.tiny)) {
      m.x = x;
      m.z = z;
      return;
    }
    // a step: the lowest lift that clears it
    if (m.grounded) for (let up = 0.06; up <= (m.tiny ? 0.22 : STEP); up += 0.06) {
      if (!this.fits(m.x, m.y + up, m.z, m.h, m.r, m.tiny)) break;
      if (this.fits(x, m.y + up, z, m.h, m.r, m.tiny)) {
        m.x = x;
        m.z = z;
        m.y = Math.max(m.y, Math.min(m.y + up, this.floorUnder(x, m.y + up, z, m.r)));
        if (!this.fits(m.x, m.y, m.z, m.h, m.r, m.tiny)) m.y += up;
        return;
      }
    }
    if (a === 'x') m.vx = 0;
    else m.vz = 0;
  }

  /**
   * Something waist to chest high in front that a body can get over, or through the gap above: where it would come down.
   * d: the way it faces, along the ground.
   */
  vault(m: Body, dx: number, dz: number): { top: number; x: number; y: number; z: number } | null {
    for (let lift = 0.4; lift <= 1.35; lift += 0.05) {
      const near = 0.45;
      if (!this.fits(m.x, m.y + lift, m.z, CROUCH * 0.85)) return null;
      if (!this.fits(m.x + dx * near, m.y + lift, m.z + dz * near, CROUCH * 0.85)) continue;
      // over it: the first place past it with room for a crouched body, coming down no further than a fall that hurts nobody
      for (let f = 0.7; f <= 1.5; f += 0.1) {
        const x = m.x + dx * f, z = m.z + dz * f;
        if (!this.fits(x, m.y + lift, z, CROUCH * 0.85)) break;
        const y = this.floorUnder(x, m.y + lift, z);
        if (this.fits(x, y, z, CROUCH)) return { top: m.y + lift, x, y, z };
      }
      return null;
    }
    return null;
  }

  // ------------------------------------------------------------------ rounds and looks

  /** the first thing met from o along d (a unit), after t0. any: whatever is met will do, not the nearest */
  ray(o: V3, d: V3, max: number, t0 = 0, any = false): Struck | null {
    let best: Struck | null = null;
    let far = max;
    if (d.y < -1e-6) {
      const t = -o.y / d.y;
      if (t > t0 && t < far) {
        far = t;
        best = { t, what: 'ground', n: { x: 0, y: 1, z: 0 } };
      }
    }
    const h = this.b.panels.ray(o, d, far, t0);
    if (h) {
      far = h.t;
      const s = h.side;
      best = { t: h.t, what: 'panel', hit: h, n: h.panel.ax === 0 ? { x: s, y: 0, z: 0 } : h.panel.ax === 1 ? { x: 0, y: s, z: 0 } : { x: 0, y: 0, z: s } };
    }
    if (any && best) return best;
    let box: Box | null = null, ax = 0;
    for (let q = 0; q < 2; q++) {
      const list = q ? this.extra : this.b.boxes;
      for (let i = 0; i < list.length; i++) {
        const t = enter(o, d, list[i].min, list[i].max, far);
        if (t >= t0 && t < far) { far = t; box = list[i]; ax = into; if (any) break; }
      }
    }
    if (box) best = { t: far, what: 'box', box, n: { x: ax === 0 ? -Math.sign(d.x) : 0, y: ax === 1 ? -Math.sign(d.y) : 0, z: ax === 2 ? -Math.sign(d.z) : 0 } };
    if (any && best) return best;
    for (const w of this.boards) {
      if (!w.up) continue;
      const n = w.o.ax === 0 ? d.x : d.z;
      if (Math.abs(n) < 1e-6) continue;
      const t = (w.o.c - (w.o.ax === 0 ? o.x : o.z)) / n;
      if (t < t0 || t >= far) continue;
      const u = w.o.ax === 0 ? o.z + d.z * t : o.x + d.x * t, v = o.y + d.y * t;
      if (u < w.o.u0 || u > w.o.u1) continue;
      for (let k = 0; k < PLANKS; k++) {
        if (!(w.up >> k & 1)) continue;
        const [v0, v1] = plankAt(w.o, k);
        if (v < v0 || v > v1) continue;
        far = t;
        const s = -Math.sign(n);
        best = { t, what: 'plank', boards: w, plank: k, n: w.o.ax === 0 ? { x: s, y: 0, z: 0 } : { x: 0, y: 0, z: s } };
        break;
      }
    }
    return best;
  }

  /** is there nothing at all between two points? */
  sees(a: V3, b: V3) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, n = Math.hypot(dx, dy, dz);
    return n < 1e-6 || !this.ray(a, { x: dx / n, y: dy / n, z: dz / n }, n - 1e-3, 0, true);
  }
}

/** where plank k of an opening sits: a gap of a finger or two between one and the next */
export function plankAt(o: Opening, k: number): [number, number] {
  const p = (o.v1 - o.v0) / PLANKS;
  return [o.v0 + k * p + 0.012, o.v0 + (k + 1) * p - 0.012];
}

/** is any whole cell of a panel inside this box? */
function panelIn(p: Panel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  const h = p.t / 2;
  const a0 = p.ax === 0 ? x0 : p.ax === 1 ? y0 : z0, a1 = p.ax === 0 ? x1 : p.ax === 1 ? y1 : z1;
  if (a1 <= p.c - h || a0 >= p.c + h) return false;
  const u0 = p.ax === 0 ? z0 : x0, u1 = p.ax === 0 ? z1 : x1, v0 = p.ax === 1 ? z0 : y0, v1 = p.ax === 1 ? z1 : y1;
  if (u1 <= p.u0 || u0 >= p.u1 || v1 <= p.v0 || v0 >= p.v1) return false;
  const e = 1e-6;
  const i0 = Math.max(0, Math.floor((u0 - p.u0) / CELL + e)), i1 = Math.min(p.nu - 1, Math.ceil((u1 - p.u0) / CELL - e) - 1);
  const j0 = Math.max(0, Math.floor((v0 - p.v0) / CELL + e)), j1 = Math.min(p.nv - 1, Math.ceil((v1 - p.v0) / CELL - e) - 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * p.nu + i;
    if (p.low[k] === WHOLE || p.high[k] === WHOLE) return true;
  }
  for (const s of p.studs) {
    if (s.u + STUD_W / 2 <= u0 || s.u - STUD_W / 2 >= u1) continue;
    for (let j = j0; j <= j1; j++) if (s.cells[j] === WHOLE) return true;
  }
  return false;
}
void STUDS;

/** how far along a ray it goes into a box, or -1; and which way that side faces. (asked tens of thousands of times a second: it makes nothing) */
let into = 0;
function enter(o: V3, d: V3, min: number[], max: number[], far: number): number {
  let t0 = -Infinity, t1 = Infinity, ax = 0, a: number, b: number, v = d.x;
  if (v < 1e-9 && v > -1e-9) { if (o.x < min[0] || o.x > max[0]) return -1; }
  else { a = (min[0] - o.x) / v; b = (max[0] - o.x) / v; if (a > b) { t0 = b; t1 = a; } else { t0 = a; t1 = b; } if (t1 < 0 || t0 >= far) return -1; }
  v = d.z;
  if (v < 1e-9 && v > -1e-9) { if (o.z < min[2] || o.z > max[2]) return -1; }
  else { a = (min[2] - o.z) / v; b = (max[2] - o.z) / v; if (a > b) { const c = a; a = b; b = c; } if (a > t0) { t0 = a; ax = 2; } if (b < t1) t1 = b; if (t0 > t1) return -1; }
  v = d.y;
  if (v < 1e-9 && v > -1e-9) { if (o.y < min[1] || o.y > max[1]) return -1; }
  else { a = (min[1] - o.y) / v; b = (max[1] - o.y) / v; if (a > b) { const c = a; a = b; b = c; } if (a > t0) { t0 = a; ax = 1; } if (b < t1) t1 = b; if (t0 > t1) return -1; }
  into = ax;
  return t0 < 0 ? -1 : t0;
}
