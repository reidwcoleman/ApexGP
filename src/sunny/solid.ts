import type { V3 } from './data.ts';
/** What can be stood on, hidden behind and shot at: triangles in a grid of columns. Runs with or without a picture. */
export interface Hit { d: number; nx: number; ny: number; nz: number; tri: number }
const CELL = 2;
export class Solid {
  /** nine numbers a triangle, then its normal in `n` */
  readonly v: Float32Array; readonly n: Float32Array;
  private readonly grid: Int32Array[]; private readonly x0: number; private readonly z0: number; private readonly nx: number; private readonly nz: number;
  private readonly mark: Int32Array; private stamp = 0;
  constructor(tris: number[][]) {
    const T = tris.length;
    this.v = new Float32Array(T * 9); this.n = new Float32Array(T * 3); this.mark = new Int32Array(T);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    tris.forEach((t, i) => {
      this.v.set(t, i * 9);
      const ax = t[3] - t[0], ay = t[4] - t[1], az = t[5] - t[2], bx = t[6] - t[0], by = t[7] - t[1], bz = t[8] - t[2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
      this.n.set([nx / l, ny / l, nz / l], i * 3);
      for (let k = 0; k < 9; k += 3) { x0 = Math.min(x0, t[k]); x1 = Math.max(x1, t[k]); z0 = Math.min(z0, t[k + 2]); z1 = Math.max(z1, t[k + 2]); }
    });
    this.x0 = x0 - 1; this.z0 = z0 - 1; this.nx = Math.ceil((x1 - x0 + 2) / CELL); this.nz = Math.ceil((z1 - z0 + 2) / CELL);
    const g: number[][] = Array.from({ length: this.nx * this.nz }, () => []);
    tris.forEach((t, i) => {
      const a = this.cx(Math.min(t[0], t[3], t[6])), b = this.cx(Math.max(t[0], t[3], t[6])), c = this.cz(Math.min(t[2], t[5], t[8])), d = this.cz(Math.max(t[2], t[5], t[8]));
      for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) g[z * this.nx + x].push(i);
    });
    this.grid = g.map((q) => Int32Array.from(q));
  }
  private cx(x: number) { return Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.x0) / CELL))); }
  private cz(z: number) { return Math.max(0, Math.min(this.nz - 1, Math.floor((z - this.z0) / CELL))); }

  /** the first thing along a line (d a unit vector), or null */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Hit | null {
    let gx = Math.floor((ox - this.x0) / CELL), gz = Math.floor((oz - this.z0) / CELL), t = 0;
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(dx) > 1e-9 ? 1 / dx : 1e18, iz = Math.abs(dz) > 1e-9 ? 1 / dz : 1e18;
    let tx = Math.abs(dx) > 1e-9 ? (this.x0 + (gx + (dx > 0 ? 1 : 0)) * CELL - ox) * ix : 1e18, tz = Math.abs(dz) > 1e-9 ? (this.z0 + (gz + (dz > 0 ? 1 : 0)) * CELL - oz) * iz : 1e18;
    const ax = CELL * Math.abs(ix), az = CELL * Math.abs(iz), s = ++this.stamp;
    let best = max, tri = -1;
    for (let k = 0; k < 400 && t <= best; k++) {
      if (gx >= 0 && gz >= 0 && gx < this.nx && gz < this.nz) for (const i of this.grid[gz * this.nx + gx]) {
        if (this.mark[i] === s) continue;
        this.mark[i] = s;
        const d = this.hit(i, ox, oy, oz, dx, dy, dz);
        if (d >= 0 && d < best) { best = d; tri = i; }
      } else if ((gx < 0 && sx < 0) || (gz < 0 && sz < 0) || (gx >= this.nx && sx > 0) || (gz >= this.nz && sz > 0)) break;
      if (tx < tz) { t = tx; tx += ax; gx += sx; } else { t = tz; tz += az; gz += sz; }
    }
    if (tri < 0) return null;
    const n = this.n, j = tri * 3, f = n[j] * dx + n[j + 1] * dy + n[j + 2] * dz > 0 ? -1 : 1;
    return { d: best, nx: n[j] * f, ny: n[j + 1] * f, nz: n[j + 2] * f, tri };
  }
  private hit(i: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const v = this.v, k = i * 9, ax = v[k], ay = v[k + 1], az = v[k + 2], e1x = v[k + 3] - ax, e1y = v[k + 4] - ay, e1z = v[k + 5] - az, e2x = v[k + 6] - ax, e2y = v[k + 7] - ay, e2z = v[k + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) return -1;
    const q = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * q;
    if (u < -1e-6 || u > 1 + 1e-6) return -1;
    const rx = ty * e1z - tz * e1y, ry = tz * e1x - tx * e1z, rz = tx * e1y - ty * e1x, w = (dx * rx + dy * ry + dz * rz) * q;
    if (w < -1e-6 || u + w > 1 + 1e-6) return -1;
    return (e2x * rx + e2y * ry + e2z * rz) * q;
  }
  sees(a: V3, b: V3) {
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d = Math.hypot(x, y, z);
    return d < 0.01 || !this.ray(a.x, a.y, a.z, x / d, y / d, z / d, d - 0.05);
  }
  /** height of what is under a point (from `up` above it), or -Infinity */
  floor(x: number, y: number, z: number, up = 0.6, down = 60) { const h = this.ray(x, y + up, z, 0, -1, 0, up + down); return h ? y + up - h.d : -Infinity; }

  /** the ball at p is moved out of whatever it is in; `on` hears of each push. Returns whether it touched anything */
  push(p: V3, r: number, on: (nx: number, ny: number, nz: number, deep: number) => void): boolean {
    let any = false;
    for (let it = 0; it < 4; it++) {
      let deep = 1e-4, bx = 0, by = 0, bz = 0;
      const a = this.cx(p.x - r), b = this.cx(p.x + r), c = this.cz(p.z - r), d = this.cz(p.z + r), s = ++this.stamp;
      for (let gz = c; gz <= d; gz++) for (let gx = a; gx <= b; gx++) for (const i of this.grid[gz * this.nx + gx]) {
        if (this.mark[i] === s) continue;
        this.mark[i] = s;
        const j = i * 3, k = i * 9, pl = (p.x - this.v[k]) * this.n[j] + (p.y - this.v[k + 1]) * this.n[j + 1] + (p.z - this.v[k + 2]) * this.n[j + 2];
        // (a step is never longer than 0.2: farther behind a face than that, and one is on the other side of something thin, such as a ladder's board)
        if (pl > r || pl < -0.24) continue;
        this.near(i, p.x, p.y, p.z);
        const x = p.x - cl[0], y = p.y - cl[1], z = p.z - cl[2], l = Math.hypot(x, y, z);
        // (behind its face: out the way the face looks)
        if (pl < 0) { if (l < Math.abs(pl) + 1e-3 && r - pl > deep) { deep = r - pl; bx = this.n[j]; by = this.n[j + 1]; bz = this.n[j + 2]; } continue; }
        if (r - l > deep && l > 1e-6) { deep = r - l; bx = x / l; by = y / l; bz = z / l; }
      }
      if (deep <= 1e-4) break;
      p.x += bx * deep; p.y += by * deep; p.z += bz * deep;
      on(bx, by, bz, deep);
      any = true;
    }
    return any;
  }
  /** the closest point of a triangle, into cl */
  private near(i: number, px: number, py: number, pz: number) {
    const v = this.v, k = i * 9, ax = v[k], ay = v[k + 1], az = v[k + 2], bx = v[k + 3], by = v[k + 4], bz = v[k + 5], cx = v[k + 6], cy = v[k + 7], cz = v[k + 8];
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
    const set = (x: number, y: number, z: number) => { cl[0] = x; cl[1] = y; cl[2] = z; };
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) return set(ax, ay, az);
    const qx = px - bx, qy = py - by, qz = pz - bz, d3 = abx * qx + aby * qy + abz * qz, d4 = acx * qx + acy * qy + acz * qz;
    if (d3 >= 0 && d4 <= d3) return set(bx, by, bz);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return set(ax + abx * t, ay + aby * t, az + abz * t); }
    const rx = px - cx, ry = py - cy, rz = pz - cz, d5 = abx * rx + aby * ry + abz * rz, d6 = acx * rx + acy * ry + acz * rz;
    if (d6 >= 0 && d5 <= d6) return set(cx, cy, cz);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return set(ax + acx * t, ay + acy * t, az + acz * t); }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + (d5 - d6)); return set(bx + (cx - bx) * t, by + (cy - by) * t, bz + (cz - bz) * t); }
    const q = 1 / (va + vb + vc), s = vb * q, w = vc * q;
    set(ax + abx * s + acx * w, ay + aby * s + acy * w, az + abz * s + acz * w);
  }
}
const cl = [0, 0, 0];
