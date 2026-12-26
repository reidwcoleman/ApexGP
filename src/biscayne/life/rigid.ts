/** A car that was hit and is no longer driven: a box that slides, spins and scrapes along walls. Flat physics (x, z, yaw); the height comes from the ground. No three.js in here. */
export interface Box { x: number; z: number; yaw: number; hl: number; hw: number }
export interface Contact { /** unit, from a towards b */ nx: number; nz: number; depth: number; x: number; z: number }
const corner = (b: Box, i: number): [number, number] => { const s = Math.sin(b.yaw), c = Math.cos(b.yaw), l = i & 1 ? b.hl : -b.hl, w = i & 2 ? b.hw : -b.hw; return [b.x + s * l + c * w, b.z + c * l - s * w]; };
/** do two boxes overlap? (separating axes) */
export function touch(a: Box, b: Box, o: Contact): boolean {
  const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > (a.hl + a.hw + b.hl + b.hw) ** 2) return false; let best = 1e9, nx = 0, nz = 0;
  for (let k = 0; k < 4; k++) { const q = k < 2 ? a : b, s = Math.sin(q.yaw), c = Math.cos(q.yaw), ux = k & 1 ? c : s, uz = k & 1 ? -s : c, r = (t: Box) => { const st = Math.sin(t.yaw), ct = Math.cos(t.yaw); return Math.abs(st * ux + ct * uz) * t.hl + Math.abs(ct * ux - st * uz) * t.hw; }, d = dx * ux + dz * uz, p = r(a) + r(b) - Math.abs(d); if (p <= 0) return false; if (p < best) { best = p; const g = d < 0 ? -1 : 1; nx = ux * g; nz = uz * g; } }
  // the point: corners of one that lie in the other, averaged
  let x = 0, z = 0, n = 0; const into = (q: Box, t: Box) => { const s = Math.sin(t.yaw), c = Math.cos(t.yaw); for (let i = 0; i < 4; i++) { const [px, pz] = corner(q, i), ex = px - t.x, ez = pz - t.z; if (Math.abs(ex * s + ez * c) <= t.hl + .02 && Math.abs(ex * c - ez * s) <= t.hw + .02) { x += px; z += pz; n++; } } }; into(a, b); into(b, a);
  o.nx = nx; o.nz = nz; o.depth = best; o.x = n ? x / n : (a.x + b.x) / 2; o.z = n ? z / n : (a.z + b.z) / 2; return true;
}
export type Walls = (x: number, z: number, r: number, wall: (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => void, post: (x: number, z: number, rad: number, y0: number, y1: number, strength: number) => void) => void;
export class Rigid implements Box {
  vx = 0; vz = 0; w = 0; /** seconds it has lain still */ still = 0; /** sum of the blows it took, m/s */ hurt = 0; /** 0 rolls freely .. 1 wheels locked */ brake = 1; /** how hard the tyres are sliding now, 0..1 (smoke, noise) */ slide = 0; dead = false;
  constructor(public x: number, public y: number, public z: number, public yaw: number, public hl: number, public hw: number, public mass: number, /** middle of the box ahead of the origin */ public ahead = 0) {}
  get inertia() { return this.mass * (this.hl * this.hl + this.hw * this.hw) / 3; }
  /** a push at a world point: J in newton seconds along the unit n */
  push(px: number, pz: number, nx: number, nz: number, J: number) { this.vx += nx * J / this.mass; this.vz += nz * J / this.mass; this.w += ((pz - this.z) * nx - (px - this.x) * nz) * J / this.inertia; this.still = 0; }
  /** speed of the point along n */ at(px: number, pz: number, nx: number, nz: number) { return (this.vx + this.w * (pz - this.z)) * nx + (this.vz - this.w * (px - this.x)) * nz; }
  /** what resists a push there: 1/mass seen by it */ ease(px: number, pz: number, nx: number, nz: number) { const r = (pz - this.z) * nx - (px - this.x) * nz; return 1 / this.mass + r * r / this.inertia; }
  step(dt: number, grip: number, walls?: Walls, onWall?: (x: number, z: number, nx: number, nz: number, v: number) => void) {
    const n = Math.max(1, Math.ceil(dt / .017)), h = dt / n; this.slide = 0;
    for (let k = 0; k < n; k++) {
      // tyres: two axles, each resists sideways motion fully and rolling only as far as it is braked
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), max = grip * 9.81 * h * this.mass / 2;
      for (const e of [1, -1]) { const ax = this.x + s * this.hl * .6 * e, az = this.z + c * this.hl * .6 * e; let ul = this.at(ax, az, s, c), uw = this.at(ax, az, c, -s); const Kl = this.ease(ax, az, s, c), Kw = this.ease(ax, az, c, -s); let jl = -ul / Kl * .5, jw = -uw / Kw * .5; const lim = max * (.04 + .8 * this.brake); jl = Math.max(-lim, Math.min(lim, jl)); const q = Math.hypot(jl, jw); if (q > max) { jl *= max / q; jw *= max / q; } if (Math.abs(uw) > 1.2 || this.brake > .5 && Math.abs(ul) > 2) this.slide = Math.max(this.slide, Math.min(1, (Math.abs(uw) + this.brake * Math.abs(ul)) / 9)); this.push2(ax, az, s, c, jl); this.push2(ax, az, c, -s, jw); }
      this.x += this.vx * h; this.z += this.vz * h; this.yaw += this.w * h;
      if (walls) walls(this.x, this.z, this.hl + 1.2, (x0, z0, x1, z1, y0, y1) => { if (y1 < this.y + .25 || y0 > this.y + 1.4) return; const L = Math.hypot(x1 - x0, z1 - z0); if (L < .01) return; let nx = -(z1 - z0) / L, nz = (x1 - x0) / L; if ((this.x - x0) * nx + (this.z - z0) * nz < 0) { nx = -nx; nz = -nz; } let deep = 0, qx = 0, qz = 0; for (let i = 0; i < 4; i++) { const [px, pz] = corner(this, i), d = (px - x0) * nx + (pz - z0) * nz, t = (px - x0) * (x1 - x0) / L + (pz - z0) * (z1 - z0) / L; if (d < deep && d > -1.6 && t > 0 && t < L) { deep = d; qx = px; qz = pz; } } if (deep < 0) this.block(qx, qz, nx, nz, -deep, onWall); },
        (px, pz, r, y0, y1, st) => { if (st < .3 || y1 < this.y + .3) return; const S = Math.sin(this.yaw), C = Math.cos(this.yaw), ex = px - this.x, ez = pz - this.z, l = ex * S + ez * C, w = ex * C - ez * S, cl = Math.max(-this.hl, Math.min(this.hl, l)), cw = Math.max(-this.hw, Math.min(this.hw, w)); let d = Math.hypot(l - cl, w - cw); if (d > r) return; let a = l - cl, b = w - cw; if (d < 1e-4) { a = 0; b = w > 0 ? 1 : -1; d = 1; this.x -= (C * b) * .05; this.z -= (-S * b) * .05; } a /= d; b /= d; const nx = -(S * a + C * b), nz = -(C * a - S * b); this.block(px, pz, nx, nz, Math.max(0, r - Math.hypot(l - cl, w - cw)), onWall); });
    }
    if (Math.hypot(this.vx, this.vz) < .12 && Math.abs(this.w) < .06) { this.still += dt; if (this.still > .3) this.vx = this.vz = this.w = 0; } else this.still = 0;
  }
  private push2(px: number, pz: number, nx: number, nz: number, J: number) { this.vx += nx * J / this.mass; this.vz += nz * J / this.mass; this.w += ((pz - this.z) * nx - (px - this.x) * nz) * J / this.inertia; }
  /** something that does not move stands in the way: n points away from it */
  private block(px: number, pz: number, nx: number, nz: number, deep: number, onWall?: (x: number, z: number, nx: number, nz: number, v: number) => void) { this.x += nx * deep * .8; this.z += nz * deep * .8; const v = this.at(px, pz, nx, nz); if (v < 0) { const J = -v * (v < -4 ? 1.05 : 1.14) / this.ease(px, pz, nx, nz); this.push2(px, pz, nx, nz, J); const u = this.at(px, pz, -nz, nx), F = Math.max(-J * .42, Math.min(J * .42, -u / this.ease(px, pz, -nz, nx))); this.push2(px, pz, -nz, nx, F); if (v < -1.5) onWall?.(px, pz, nx, nz, -v); } }
}
/** two cars run into each other: both are pushed. Returns the speed of the blow (0 = they were parting) */
export function clash(a: Rigid, b: Rigid, k: Contact): number {
  const ta = b.mass / (a.mass + b.mass); a.x -= k.nx * k.depth * ta * .8; a.z -= k.nz * k.depth * ta * .8; b.x += k.nx * k.depth * (1 - ta) * .8; b.z += k.nz * k.depth * (1 - ta) * .8;
  const v = a.at(k.x, k.z, k.nx, k.nz) - b.at(k.x, k.z, k.nx, k.nz); if (v <= 0) return 0; const J = v * (v > 4 ? 1.05 : 1.12) / (a.ease(k.x, k.z, k.nx, k.nz) + b.ease(k.x, k.z, k.nx, k.nz)); a.push(k.x, k.z, k.nx, k.nz, -J); b.push(k.x, k.z, k.nx, k.nz, J);
  /* bent into each other they grind along */ const tx = -k.nz, tz = k.nx, u = a.at(k.x, k.z, tx, tz) - b.at(k.x, k.z, tx, tz), F = Math.max(-J * .4, Math.min(J * .4, u / (a.ease(k.x, k.z, tx, tz) + b.ease(k.x, k.z, tx, tz)))); a.push(k.x, k.z, tx, tz, -F); b.push(k.x, k.z, tx, tz, F); return v;
}
