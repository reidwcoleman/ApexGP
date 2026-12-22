import { CELLS, G, H, HALF, clamp } from './shared.ts';
import type { Island } from './island.ts';

/** Everything that stops a body or a bullet, on the build grid's own 4 m cells. */
export const BOX = 0, RAMP = 1, CONE = 2, CYL = 3;
export interface Solid {
  t: number;
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  /** ramps: the way up (0 +z, 1 +x, 2 -z, 3 -x) */
  d: number;
  /** what it belongs to: a Piece or a Prop */
  ref: unknown;
  /** bodies pass, bullets don't (or neither: foliage) */
  soft?: boolean;
  /** a roof with corners pulled up (bits: 1 x0z0, 2 x1z0, 4 x0z1, 8 x1z1) */
  m?: number;
  /** a door's leaf: pathfinding goes through it, since it can be opened */
  door?: boolean;
  stamp: number;
}
export interface Hit {
  t: number;
  x: number; y: number; z: number;
  nx: number; ny: number; nz: number;
  solid: Solid | null;
}
export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  r: number;
  h: number;
  ground: boolean;
  /** what they stand on (null: the earth) */
  on: Solid | null;
  wall: number;
}

/** height of a ramp's or a cone's top surface over (x, z) */
export function surf(s: Solid, x: number, z: number): number {
  const u = clamp((x - s.x0) / (s.x1 - s.x0)), v = clamp((z - s.z0) / (s.z1 - s.z0)), hh = s.y1 - s.y0;
  if (s.t === RAMP) return s.y0 + hh * (s.d === 0 ? v : s.d === 1 ? u : s.d === 2 ? 1 - v : 1 - u);
  if (s.m) {
    // nine heights: the middle up, each corner up if pulled, each side's middle up if both its corners are
    const c = (a: number, b: number): number => (a === 1 && b === 1 ? 1 : a === 1 ? +(!!(s.m! & (1 << b)) && !!(s.m! & (2 << b))) : b === 1 ? +(!!(s.m! & (a ? 2 : 1)) && !!(s.m! & (a ? 8 : 4))) : +!!(s.m! & (1 << ((a ? 1 : 0) + (b ? 2 : 0)))));
    const a = u < 0.5 ? 0 : 1, b = v < 0.5 ? 0 : 1, p = u * 2 - a, q = v * 2 - b;
    const h0 = c(a, b) * (1 - p) + c(a + 1, b) * p, h1 = c(a, b + 1) * (1 - p) + c(a + 1, b + 1) * p;
    return s.y0 + hh * (h0 * (1 - q) + h1 * q);
  }
  return s.y0 + hh * Math.min(1, 2 * Math.min(u, 1 - u, v, 1 - v));
}

export class Solids {
  private cells: Solid[][] = Array.from({ length: CELLS * CELLS }, () => []);
  private stamp = 1;
  isl: Island;
  constructor(isl: Island) {
    this.isl = isl;
  }

  private span(s: Solid, f: (c: Solid[]) => void) {
    const a0 = clamp(Math.floor((s.x0 + HALF - 0.01) / G), 0, CELLS - 1), a1 = clamp(Math.floor((s.x1 + HALF + 0.01) / G), 0, CELLS - 1);
    const b0 = clamp(Math.floor((s.z0 + HALF - 0.01) / G), 0, CELLS - 1), b1 = clamp(Math.floor((s.z1 + HALF + 0.01) / G), 0, CELLS - 1);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) f(this.cells[b * CELLS + a]);
  }
  add(t: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ref: unknown, d = 0, soft = false): Solid {
    const s: Solid = { t, x0, y0, z0, x1, y1, z1, d, ref, soft, stamp: 0 };
    this.span(s, (c) => c.push(s));
    return s;
  }
  put(s: Solid) {
    this.span(s, (c) => c.push(s));
  }
  remove(s: Solid) {
    this.span(s, (c) => {
      const i = c.indexOf(s);
      if (i >= 0) c.splice(i, 1);
    });
  }
  near(x: number, z: number, r: number, f: (s: Solid) => void) {
    const st = ++this.stamp;
    const a0 = clamp(Math.floor((x - r + HALF) / G), 0, CELLS - 1), a1 = clamp(Math.floor((x + r + HALF) / G), 0, CELLS - 1);
    const b0 = clamp(Math.floor((z - r + HALF) / G), 0, CELLS - 1), b1 = clamp(Math.floor((z + r + HALF) / G), 0, CELLS - 1);
    for (let b = b0; b <= b1; b++)
      for (let a = a0; a <= a1; a++)
        for (const s of this.cells[b * CELLS + a])
          if (s.stamp !== st) {
            s.stamp = st;
            f(s);
          }
  }

  /** what levelAt() last found itself standing on (null: the earth) */
  under: Solid | null = null;
  /** the height of the highest thing to stand on at (x, z) that isn't above `top` (asked thousands of times a second: a thing in two cells is simply looked at twice) */
  levelAt(x: number, z: number, top: number, r = 0.25): number {
    let y = this.isl.heightAt(x, z), who: Solid | null = null;
    const a0 = clamp(Math.floor((x - r + HALF) / G), 0, CELLS - 1), a1 = clamp(Math.floor((x + r + HALF) / G), 0, CELLS - 1);
    const b0 = clamp(Math.floor((z - r + HALF) / G), 0, CELLS - 1), b1 = clamp(Math.floor((z + r + HALF) / G), 0, CELLS - 1);
    for (let b = b0; b <= b1; b++)
      for (let a = a0; a <= a1; a++) {
        const c = this.cells[b * CELLS + a];
        for (let i = 0; i < c.length; i++) {
          const s = c[i];
          if (s.soft || s.y1 <= y) continue;
          let q = -1e9;
          if (s.t === BOX) {
            if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) q = s.y1;
          } else if (s.t === CYL) {
            const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, R = (s.x1 - s.x0) / 2 + r * 0.5;
            if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < R * R) q = s.y1;
          } else if (x > s.x0 - 0.05 && x < s.x1 + 0.05 && z > s.z0 - 0.05 && z < s.z1 + 0.05) q = surf(s, x, z);
          if (q > y && q <= top) (y = q), (who = s);
        }
      }
    this.under = who;
    return y;
  }
  floorAt(x: number, z: number, top: number, r = 0.25): { y: number; s: Solid | null } {
    const y = this.levelAt(x, z, top, r);
    return { y, s: this.under };
  }

  /** move a body by its velocity: slide along walls, climb steps, land, bump heads */
  move(b: Body, dt: number, step = 0.62) {
    const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vz) * dt) / 0.28));
    b.wall = 0;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      b.x += b.vx * h;
      b.z += b.vz * h;
      this.shove(b, step);
    }
    b.x = clamp(b.x, -HALF + 3, HALF - 3);
    b.z = clamp(b.z, -HALF + 3, HALF - 3);
    const y0 = b.y;
    b.y += b.vy * dt;
    if (b.vy > 0) {
      const head0 = y0 + b.h, head1 = b.y + b.h;
      this.near(b.x, b.z, b.r, (s) => {
        if (s.soft) return;
        let under = s.y0;
        if (s.t === RAMP || s.t === CONE) {
          if (b.x < s.x0 || b.x > s.x1 || b.z < s.z0 || b.z > s.z1) return;
          under = surf(s, b.x, b.z) - 0.22;
        } else if (b.x < s.x0 - b.r * 0.6 || b.x > s.x1 + b.r * 0.6 || b.z < s.z0 - b.r * 0.6 || b.z > s.z1 + b.r * 0.6) return;
        if (head0 <= under + 0.25 && head1 > under) {
          b.y = Math.min(b.y, under - b.h);
          b.vy = Math.min(b.vy, 0);
        }
      });
    }
    const f = this.floorAt(b.x, b.z, Math.max(y0, b.y) + (b.ground ? step : 0.35));
    if (b.y <= f.y) {
      b.y = f.y;
      b.vy = Math.max(0, b.vy);
      b.ground = true;
      b.on = f.s;
    } else if (b.ground && b.vy <= 0 && b.y - f.y < 0.5) {
      // keep to the ground running down a slope or a stair
      b.y = f.y;
      b.vy = 0;
      b.on = f.s;
    } else {
      b.ground = false;
      b.on = null;
    }
  }

  shove(b: Body, step: number) {
    for (let it = 0; it < 2; it++)
      this.near(b.x, b.z, b.r, (s) => {
        if (s.soft) return;
        const up = b.ground ? step : 0.3;
        if (s.t === BOX) {
          if (b.y + up >= s.y1 || b.y + b.h <= s.y0 + 0.02) return;
          const cx = clamp(b.x, s.x0, s.x1), cz = clamp(b.z, s.z0, s.z1);
          let dx = b.x - cx, dz = b.z - cz;
          const d = Math.hypot(dx, dz);
          if (d >= b.r) return;
          if (d < 1e-5) {
            const l = b.x - s.x0, r = s.x1 - b.x, n = b.z - s.z0, f = s.z1 - b.z, m = Math.min(l, r, n, f);
            dx = m === l ? -1 : m === r ? 1 : 0;
            dz = dx ? 0 : m === n ? -1 : 1;
            b.x += dx * (m + b.r);
            b.z += dz * (m + b.r);
          } else {
            dx /= d;
            dz /= d;
            b.x += dx * (b.r - d);
            b.z += dz * (b.r - d);
          }
          this.stop(b, dx, dz);
        } else if (s.t === CYL) {
          if (b.y + up >= s.y1 || b.y + b.h <= s.y0) return;
          const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, R = (s.x1 - s.x0) / 2 + b.r;
          let dx = b.x - cx, dz = b.z - cz;
          const d = Math.hypot(dx, dz) || 1e-4;
          if (d >= R) return;
          dx /= d;
          dz /= d;
          b.x = cx + dx * R;
          b.z = cz + dz * R;
          this.stop(b, dx, dz);
        } else {
          if (b.x < s.x0 || b.x > s.x1 || b.z < s.z0 || b.z > s.z1) return;
          const y = surf(s, b.x, b.z);
          if (y <= b.y + up + 0.1 || b.y + b.h <= y - 0.22) return;
          // under a ramp with no headroom: back out toward its tall side
          const gx = s.t === RAMP ? (s.d === 1 ? 1 : s.d === 3 ? -1 : 0) : Math.sign((s.x0 + s.x1) / 2 - b.x), gz = s.t === RAMP ? (s.d === 0 ? 1 : s.d === 2 ? -1 : 0) : 0;
          const m = Math.min(0.12, (b.y + b.h - y + 0.22) * 0.5);
          if (b.y < s.y0 - 0.4 && b.y + b.h > s.y0) {
            b.x += gx * m;
            b.z += gz * m;
            this.stop(b, gx, gz);
          } else if (y - b.y < 1.4 && b.y >= s.y0 - 0.4) b.y = y; // came in from the side: up onto it
          else {
            b.x += gx * m;
            b.z += gz * m;
            this.stop(b, gx, gz);
          }
        }
      });
  }
  private stop(b: Body, nx: number, nz: number) {
    const v = b.vx * nx + b.vz * nz;
    if (v < 0) {
      b.vx -= v * nx;
      b.vz -= v * nz;
      b.wall = Math.max(b.wall, -v);
    }
  }

  /** is there room for a body here */
  clear(x: number, y: number, z: number, r: number, h: number, doors = false): boolean {
    if (this.isl.heightAt(x, z) >= y + 0.3) return false;
    const a0 = clamp(Math.floor((x - r + HALF) / G), 0, CELLS - 1), a1 = clamp(Math.floor((x + r + HALF) / G), 0, CELLS - 1);
    const b0 = clamp(Math.floor((z - r + HALF) / G), 0, CELLS - 1), b1 = clamp(Math.floor((z + r + HALF) / G), 0, CELLS - 1);
    for (let b = b0; b <= b1; b++)
      for (let a = a0; a <= a1; a++) {
        const c = this.cells[b * CELLS + a];
        for (let i = 0; i < c.length; i++) {
          const s = c[i];
          if (s.soft || (doors && s.door)) continue;
          if (s.t === RAMP || s.t === CONE) {
            if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) {
              const q = surf(s, x, z);
              if (q > y + 0.1 && q - 0.2 < y + h) return false;
            }
          } else if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r && y + 0.34 < s.y1 && y + h > s.y0) return false;
        }
      }
    return true;
  }

  /** the first thing a ray meets (d is a unit vector) */
  /** how far a ball can go: five lines, one down the middle and four round the rim */
  sweep(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, r: number, skip?: (s: Solid) => boolean): number {
    // two directions across the way it's going
    const h = Math.hypot(dx, dz), ax = h > 0.01 ? -dz / h : 1, az = h > 0.01 ? dx / h : 0, bx = -dy * az, by = dx * az - dz * ax, bz = dy * ax;
    let t = max;
    for (let n = 0; n < 5; n++) {
      const a = n === 1 ? r : n === 2 ? -r : 0, b = n === 3 ? r : n === 4 ? -r : 0;
      const q = this.ray(ox + ax * a + bx * b, oy + by * b, oz + az * a + bz * b, dx, dy, dz, max + r, skip);
      if (q) t = Math.min(t, q.t - (n ? 0.1 : r));
    }
    return Math.max(0, t);
  }
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip?: (s: Solid) => boolean, land = true): Hit | null {
    let best = max, bs: Solid | null = null, nx = 0, ny = 0, nz = 0, got = false;
    const st = ++this.stamp;
    const ix = dx ? 1 / dx : 1e30, iy = dy ? 1 / dy : 1e30, iz = dz ? 1 / dz : 1e30;
    let a = Math.floor((ox + HALF) / G), b = Math.floor((oz + HALF) / G);
    const sa = dx > 0 ? 1 : -1, sb = dz > 0 ? 1 : -1;
    let ta = dx ? ((a + (dx > 0 ? 1 : 0)) * G - HALF - ox) * ix : 1e30, tb = dz ? ((b + (dz > 0 ? 1 : 0)) * G - HALF - oz) * iz : 1e30;
    const da = Math.abs(G * ix), db = Math.abs(G * iz);
    let t = 0;
    for (let guard = 0; guard < 400 && t <= best; guard++) {
      if (a >= 0 && b >= 0 && a < CELLS && b < CELLS)
        for (const s of this.cells[b * CELLS + a]) {
          if (s.stamp === st) continue;
          s.stamp = st;
          if (s.soft || (skip && skip(s))) continue;
          // the bounding box first
          let t0 = (s.x0 - ox) * ix, t1 = (s.x1 - ox) * ix, ax = 0;
          let n = t0 < t1 ? t0 : t1, f = t0 < t1 ? t1 : t0;
          t0 = (s.y0 - (s.t === BOX || s.t === CYL ? 0 : 0.2) - oy) * iy;
          t1 = (s.y1 - oy) * iy;
          if (t0 > t1) [t0, t1] = [t1, t0];
          if (t0 > n) (n = t0), (ax = 1);
          if (t1 < f) f = t1;
          t0 = (s.z0 - oz) * iz;
          t1 = (s.z1 - oz) * iz;
          if (t0 > t1) [t0, t1] = [t1, t0];
          if (t0 > n) (n = t0), (ax = 2);
          if (t1 < f) f = t1;
          if (n > f || f < 0 || n >= best) continue;
          if (s.t === BOX) {
            if (n < 0) continue;
            best = n;
            bs = s;
            got = true;
            nx = ax === 0 ? -sa : 0;
            ny = ax === 1 ? (dy > 0 ? -1 : 1) : 0;
            nz = ax === 2 ? -sb : 0;
          } else if (s.t === CYL) {
            const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, R = (s.x1 - s.x0) / 2;
            const qx = ox - cx, qz = oz - cz, A = dx * dx + dz * dz, B = qx * dx + qz * dz, C = qx * qx + qz * qz - R * R, D = B * B - A * C;
            if (D < 0 || A < 1e-9) continue;
            const q = (-B - Math.sqrt(D)) / A, y = oy + dy * q;
            if (q < 0 || q >= best || y < s.y0 || y > s.y1) {
              if (ax === 1 && n > 0 && (ox + dx * n - cx) ** 2 + (oz + dz * n - cz) ** 2 < R * R) (best = n), (bs = s), (got = true), (nx = nz = 0), (ny = dy > 0 ? -1 : 1);
              continue;
            }
            best = q;
            bs = s;
            got = true;
            nx = (ox + dx * q - cx) / R;
            nz = (oz + dz * q - cz) / R;
            ny = 0;
          } else {
            // march the sloped sheet: the sign of (ray - surface) changes where it is crossed
            const A = Math.max(0, n), B = Math.min(best, f), m = 10;
            let p = oy + dy * A - surf(s, ox + dx * A, oz + dz * A) + 0.08;
            for (let q = 1; q <= m; q++) {
              const u = A + ((B - A) * q) / m, c = oy + dy * u - surf(s, ox + dx * u, oz + dz * u) + 0.08;
              if (p > 0 !== c > 0) {
                const w = A + ((B - A) * (q - 1 + p / (p - c))) / m;
                if (w < best) {
                  best = w;
                  bs = s;
                  got = true;
                  const sg = p > 0 ? 1 : -1;
                  const hx = ox + dx * w, hz = oz + dz * w;
                  const gx = surf(s, hx + 0.05, hz) - surf(s, hx - 0.05, hz), gz = surf(s, hx, hz + 0.05) - surf(s, hx, hz - 0.05), l = Math.hypot(gx, 0.1, gz);
                  nx = (-gx / l) * sg;
                  ny = (0.1 / l) * sg;
                  nz = (-gz / l) * sg;
                }
                break;
              }
              p = c;
            }
          }
        }
      if (ta < tb) (t = ta), (ta += da), (a += sa);
      else (t = tb), (tb += db), (b += sb);
    }
    if (land) {
      // the earth: longer strides the higher the ray is above it
      let q = 0, p = oy - this.isl.heightAt(ox, oz);
      while (q < best) {
        const s = clamp(Math.abs(p) * 0.6, 0.5, 14), u = Math.min(best, q + s);
        const c = oy + dy * u - this.isl.heightAt(ox + dx * u, oz + dz * u);
        if (c < 0) {
          let lo = q, hi = u;
          for (let i = 0; i < 8; i++) {
            const m = (lo + hi) / 2;
            if (oy + dy * m - this.isl.heightAt(ox + dx * m, oz + dz * m) < 0) hi = m;
            else lo = m;
          }
          best = lo;
          bs = null;
          got = true;
          const x = ox + dx * lo, z = oz + dz * lo, gx = this.isl.heightAt(x + 0.5, z) - this.isl.heightAt(x - 0.5, z), gz = this.isl.heightAt(x, z + 0.5) - this.isl.heightAt(x, z - 0.5), l = Math.hypot(gx, 1, gz);
          nx = -gx / l;
          ny = 1 / l;
          nz = -gz / l;
          break;
        }
        p = c;
        q = u;
      }
    }
    return got ? { t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, nx, ny, nz, solid: bs } : null;
  }
  /** nothing solid between two points */
  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1;
    return !this.ray(ax, ay, az, dx / d, dy / d, dz / d, d - 0.3);
  }
}
void H;
