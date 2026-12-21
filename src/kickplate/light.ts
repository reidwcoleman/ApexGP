import { F1, TOP, W, D, roomAt, type Building } from './building.ts';
import type { Space } from './space.ts';
import type { V3 } from './panels.ts';

/**
 * The light in the building, worked out from its walls as they stand. A grid of points half a metre apart each looks out
 * along a set of rays: what a ray meets, how bright the sun is on it, or the sky. Light is then handed round between the
 * points a few times, which is what fills a room from one window. Every ray's end is kept, so when a wall is opened only
 * the points near it look again, and the handing round, which is quick, is done afresh for all.
 *
 * Walls stand on whole and half metres and the points a quarter off them, so no two points either side of a wall are ever
 * blended by a surface that samples a little way out along its own normal.
 */

export const GAP = 0.5;
export const G0 = { x: -1.75, y: 0.25, z: -1.75 };
export const NX = 51, NY = 13, NZ = 37;
export const COUNT = NX * NY * NZ;
const RAYS = 56;
/** towards the sun (a unit): late in the afternoon, over the street and a little east */
export const SUN: V3 = (() => { const v = { x: 0.52, y: 0.56, z: -0.78 }, n = Math.hypot(v.x, v.y, v.z); return { x: v.x / n, y: v.y / n, z: v.z / n }; })();
export const SUN_C: [number, number, number] = [13, 10, 6.8];
const SKY_UP: [number, number, number] = [0.75, 1.1, 1.75], SKY_LOW: [number, number, number] = [1.5, 1.5, 1.5];

const DIRS: V3[] = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return { x: Math.cos(a) * r, y, z: Math.sin(a) * r };
});

const lin = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => ((c / 255 + 0.055) / 1.055) ** 2.4) as [number, number, number];
};

export class Light {
  /** what comes to each point: for each colour, all round and then along x, y and z (12 numbers a point) */
  readonly sh = new Float32Array(COUNT * 12);
  /** the point nearest each ray's end (-1: the sky), the share of light it gives back, and the light it has of its own */
  private readonly end = new Int32Array(COUNT * RAYS).fill(-1);
  private readonly back = new Uint8Array(COUNT * RAYS * 3);
  private readonly own = new Float32Array(COUNT * RAYS * 3);
  /** a lamp's light straight to each point */
  private readonly lamps = new Float32Array(COUNT * 12);
  /** a point shut inside a wall: it takes its light from a neighbour */
  private readonly shut = new Uint8Array(COUNT);
  private readonly tint = new Map<string, [number, number, number]>();
  private readonly s: Space;
  private readonly b: Building;

  constructor(s: Space) {
    this.s = s;
    this.b = s.b;
    for (const r of s.b.rooms) this.tint.set(r.name, lin(r.tint));
  }

  static at(i: number, j: number, k: number): V3 { return { x: G0.x + i * GAP, y: G0.y + j * GAP, z: G0.z + k * GAP }; }

  /** look out again from the points in this box (all of them to begin with) */
  trace(min: V3 = { x: -99, y: -99, z: -99 }, max: V3 = { x: 99, y: 99, z: 99 }) {
    const lo = (v: number, g: number) => Math.max(0, Math.ceil((v - g) / GAP)), hi = (v: number, g: number, n: number) => Math.min(n - 1, Math.floor((v - g) / GAP));
    let looked = 0;
    for (let k = lo(min.z, G0.z); k <= hi(max.z, G0.z, NZ); k++)
      for (let j = lo(min.y, G0.y); j <= hi(max.y, G0.y, NY); j++)
        for (let i = lo(min.x, G0.x); i <= hi(max.x, G0.x, NX); i++) {
          this.point(i, j, k);
          looked++;
        }
    return looked;
  }

  private point(i: number, j: number, k: number) {
    const q = (k * NY + j) * NX + i, p = Light.at(i, j, k);
    const inside = p.x > -0.15 && p.x < W + 0.15 && p.z > -0.15 && p.z < D + 0.15;
    this.shut[q] = (inside && p.y > TOP) || !this.s.fits(p.x, p.y - 0.06, p.z, 0.12, 0.05) ? 1 : 0;
    this.lamps.fill(0, q * 12, q * 12 + 12);
    if (this.shut[q]) return;
    for (let r = 0; r < RAYS; r++) {
      const d = DIRS[r], n = q * RAYS + r;
      const h = this.s.ray(p, d, 40);
      if (!h) {
        this.end[n] = -1;
        const u = Math.max(0, d.y);
        for (let c = 0; c < 3; c++) this.own[n * 3 + c] = SKY_LOW[c] + (SKY_UP[c] - SKY_LOW[c]) * Math.sqrt(u);
        continue;
      }
      const e = { x: p.x + d.x * h.t + h.n.x * 0.2, y: p.y + d.y * h.t + h.n.y * 0.2, z: p.z + d.z * h.t + h.n.z * 0.2 };
      this.end[n] = this.near(e);
      const a = this.albedo(h.what, e, h.n);
      const cos = h.n.x * SUN.x + h.n.y * SUN.y + h.n.z * SUN.z;
      const lit = cos > 0 && !this.s.ray({ x: e.x - h.n.x * 0.18, y: e.y - h.n.y * 0.18, z: e.z - h.n.z * 0.18 }, SUN, 60) ? cos / Math.PI : 0;
      for (let c = 0; c < 3; c++) {
        this.back[n * 3 + c] = Math.round(a[c] * 255);
        this.own[n * 3 + c] = a[c] * SUN_C[c] * lit;
      }
    }
    for (const l of this.b.lamps) {
      const dx = l.x - p.x, dy = l.y - p.y, dz = l.z - p.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 100 || (d2 > 0.1 && !this.s.sees(p, l))) continue;
      const d = Math.sqrt(d2) || 1, f = 1 / (d2 + 0.35);
      for (let c = 0; c < 3; c++) {
        const v = [l.r, l.g, l.b][c] * f, o = q * 12 + c * 4;
        this.lamps[o] += v * 0.25;
        this.lamps[o + 1] += (v * 0.5 * dx) / d;
        this.lamps[o + 2] += (v * 0.5 * dy) / d;
        this.lamps[o + 3] += (v * 0.5 * dz) / d;
      }
    }
  }

  private near(e: V3) {
    const i = Math.min(NX - 1, Math.max(0, Math.round((e.x - G0.x) / GAP))), j = Math.min(NY - 1, Math.max(0, Math.round((e.y - G0.y) / GAP))), k = Math.min(NZ - 1, Math.max(0, Math.round((e.z - G0.z) / GAP)));
    return (k * NY + j) * NX + i;
  }

  private albedo(what: string, e: V3, n: V3): [number, number, number] {
    if (what === 'box' || what === 'plank') return [0.24, 0.17, 0.11];
    const r = roomAt(this.b.rooms, e.x, e.y, e.z);
    if (!r) return e.y < 0.5 ? [0.2, 0.19, 0.18] : [0.3, 0.17, 0.12];
    if (n.y > 0.5) return r.floor === 1 ? [0.27, 0.17, 0.1] : [0.26, 0.23, 0.2];
    if (n.y < -0.5) return [0.72, 0.7, 0.66];
    return this.tint.get(r.name)!;
  }

  /** hand the light round: each pass is one more bounce */
  gather(passes = 4) {
    const { sh, lamps } = this;
    sh.set(lamps);
    const next = new Float32Array(sh.length);
    for (let pass = 0; pass < passes; pass++) {
      next.set(lamps);
      for (let q = 0; q < COUNT; q++) {
        if (this.shut[q]) continue;
        for (let r = 0; r < RAYS; r++) {
          const n = q * RAYS + r, e = this.end[n], d = DIRS[r];
          for (let c = 0; c < 3; c++) {
            let v = this.own[n * 3 + c];
            // (what the surface there is lit by: the point beside it, from all round)
            if (e >= 0) v += (this.back[n * 3 + c] / 255) * Math.max(0, sh[e * 12 + c * 4]);
            const o = q * 12 + c * 4, w = v / RAYS;
            next[o] += w;
            next[o + 1] += w * 2 * d.x;
            next[o + 2] += w * 2 * d.y;
            next[o + 3] += w * 2 * d.z;
          }
        }
      }
      this.fill(next);
      sh.set(next);
    }
  }

  /** a point inside something takes the mean of those beside it that are not */
  private fill(a: Float32Array) {
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const q = (k * NY + j) * NX + i;
      if (!this.shut[q]) continue;
      a.fill(0, q * 12, q * 12 + 12);
      let n = 0;
      for (const [x, y, z] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) {
        if (x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ) continue;
        const m = (z * NY + y) * NX + x;
        if (this.shut[m]) continue;
        for (let c = 0; c < 12; c++) a[q * 12 + c] += a[m * 12 + c];
        n++;
      }
      if (n) for (let c = 0; c < 12; c++) a[q * 12 + c] /= n;
    }
  }

  /** how bright a spot is, all round (for a test, or a bot in the dark) */
  level(p: V3) {
    const q = this.near(p) * 12;
    return (this.sh[q] + this.sh[q + 4] + this.sh[q + 8]) / 3;
  }
}
void F1;
