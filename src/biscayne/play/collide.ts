import type { Mover, Movers, Solids } from '../ctx';
import type { CarSim } from './sim';
/** What the car's body meets: walls, posts, other cars, people. Seen from above, a rectangle. Called after every step of the physics (240 a second). */
export interface Bump { x: number; y: number; z: number; /** the way out of what was hit */ nx: number; nz: number; v: number; what: 'wall' | 'post' | 'car' | 'person' | 'prop'; with?: Mover }
/** speed (m/s) at which a post of this strength gives way: the same rule as props/knock.ts */
export const need = (s: number) => 1.4 + s * s * 42;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export class Body {
  hw: number; hl: number; ahead: number; /** last blow of each other car: until it has had time to answer, count with the speed we gave it */ private gave = new Map<number, { vx: number; vz: number; ox: number; oz: number; t: number }>(); private knocked = new Map<number, number>(); private t = 0;
  constructor(private car: CarSim, private solids: Solids, private movers: Movers, public me: Mover, size: { width: number; length: number; ahead: number }, private onBump: (b: Bump) => void) { this.hw = size.width / 2 - .03; this.hl = size.length / 2 - .04; this.ahead = size.ahead; }
  /** world -> the car's own flat frame (x left, z ahead, from the middle of the body) */
  private near: Mover[] = []; private walls: number[] = []; private posts: number[] = [];
  /** once a picture: what could be met during it */
  look() { const c = this.car, r = this.hl + 1.2 + c.speed * .05; this.walls.length = this.posts.length = 0; this.solids.near(c.x, c.z, r, (a, b, d, e, y0, y1) => { if (y0 < c.y + 1 && y1 > c.y + .32) this.walls.push(a, b, d, e); }, (x, z, rad, y0, y1, st, _k, _i) => { if (y0 < c.y + 1 && y1 > c.y + .32) this.posts.push(x, z, rad, st); }); this.near = this.movers.near(c.x, c.z, r + 8).filter((m) => m !== this.me && Math.abs(m.y - c.y) < 2.4); }
  step(dt: number) {
    this.t += dt; const c = this.car; if (c.y < -1.5) return; const { hw, hl } = this;
    for (let n = 0; n < this.walls.length; n += 4) this.wall(this.walls[n], this.walls[n + 1], this.walls[n + 2], this.walls[n + 3]);
    for (let n = 0; n < this.posts.length; n += 4) { const st = this.posts[n + 3]; if (st < .9 && c.speed > need(st)) continue; /* (the props part knocks it down and says so: prop_down) */ this.post(this.posts[n], this.posts[n + 1], this.posts[n + 2]); }
    for (const m of this.near) if (m.kind === 'person') this.person(m, hw, hl); else this.other(m);
  }
  private frame() { const s = Math.sin(this.car.yaw), k = Math.cos(this.car.yaw); return { s, k, x: this.car.x + s * this.ahead, z: this.car.z + k * this.ahead }; }
  private out(nx: number, nz: number, d: number, px: number, pz: number, what: 'wall' | 'post') { const c = this.car; c.x += nx * d; c.z += nz * d; c.what = what; const v = c.blow(px, pz, nx, nz, 0, .12, .24, 0); const along = Math.abs(c.vx * -nz + c.vz * nx); if (what === 'wall') { c.scrape = Math.max(c.scrape, Math.min(1, along / 22)); c.scrapeAt = [px, c.y + .5, pz]; } if (v > .7) this.onBump({ x: px, y: c.y + .55, z: pz, nx, nz, v, what }); }
  /** a wall is a line without thickness. Cut out the part of it inside the rectangle; leave it by the shortest way: across the wall, or (its end sticks in) along the car */
  private wall(x0: number, z0: number, x1: number, z1: number) {
    const f = this.frame(), { hw, hl } = this, ax = (x0 - f.x) * f.k - (z0 - f.z) * f.s, az = (x0 - f.x) * f.s + (z0 - f.z) * f.k, bx = (x1 - f.x) * f.k - (z1 - f.z) * f.s, bz = (x1 - f.x) * f.s + (z1 - f.z) * f.k, dx = bx - ax, dz = bz - az; let a = 0, b = 1;
    for (const [p, q] of [[-dx, ax + hw], [dx, hw - ax], [-dz, az + hl], [dz, hl - az]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return; } else { const r = q / p; if (p < 0) { if (r > b) return; if (r > a) a = r; } else { if (r < a) return; if (r < b) b = r; } } } if (b - a < 1e-6 && Math.hypot(dx, dz) > .01) return;
    const L = Math.hypot(dx, dz) || 1; let nx = -dz / L, nz = dx / L; const off = -(ax * nx + az * nz); /* where the middle of the car stands */ if (off < 0) { nx = -nx; nz = -nz; } const reach = Math.abs(nx) * hw + Math.abs(nz) * hl, across = reach - Math.abs(off);
    // the four ways out along the car's own axes
    const cx0 = ax + dx * a, cx1 = ax + dx * b, cz0 = az + dz * a, cz1 = az + dz * b, ways: [number, number, number][] = [[hw - Math.min(cx0, cx1), -1, 0], [hw + Math.max(cx0, cx1), 1, 0], [hl - Math.min(cz0, cz1), 0, -1], [hl + Math.max(cz0, cz1), 0, 1]]; let way = ways[0]; for (const w of ways) if (w[0] < way[0]) way = w;
    let ox = nx, oz = nz, d = across, lx = 0, lz = 0; if (way[0] < across - .02) { [d, ox, oz] = way; lx = (cx0 + cx1) / 2; lz = (cz0 + cz1) / 2; } else { /* the corner that went through; both when it lies flat */ const sx = -Math.sign(nx) * hw, sz = -Math.sign(nz) * hl; lx = Math.abs(nx) < .06 ? clamp((cx0 + cx1) / 2, -hw, hw) : sx; lz = Math.abs(nz) < .06 ? clamp((cz0 + cz1) / 2, -hl, hl) : sz; }
    if (d > 2.6) return; this.out(ox * f.k + oz * f.s, -ox * f.s + oz * f.k, d, f.x + lx * f.k + lz * f.s, f.z - lx * f.s + lz * f.k, 'wall');
  }
  private touch(x: number, z: number, r: number): [number, number, number, number, number] | null { const f = this.frame(), { hw, hl } = this, lx = (x - f.x) * f.k - (z - f.z) * f.s, lz = (x - f.x) * f.s + (z - f.z) * f.k; if (Math.abs(lx) > hw + r || Math.abs(lz) > hl + r) return null; const qx = clamp(lx, -hw, hw), qz = clamp(lz, -hl, hl); let nx = qx - lx, nz = qz - lz, d = Math.hypot(nx, nz), pen: number; if (d > r) return null; if (d > 1e-4) { nx /= d; nz /= d; pen = r - d; } else { const ex = hw - Math.abs(lx), ez = hl - Math.abs(lz); if (ex < ez) { nx = -Math.sign(lx) || 1; nz = 0; pen = ex + r; } else { nx = 0; nz = -Math.sign(lz) || 1; pen = ez + r; } } d = pen; return [nx * f.k + nz * f.s, -nx * f.s + nz * f.k, d, f.x + qx * f.k + qz * f.s, f.z - qx * f.s + qz * f.k]; }
  private post(x: number, z: number, r: number) { const h = this.touch(x, z, r); if (h) this.out(h[0], h[1], h[2], h[3], h[4], 'post'); }
  private person(m: Mover, _w: number, _l: number) { const h = this.touch(m.x, m.z, .24); if (!h) return; const c = this.car, v = -((c.vx - m.vx) * h[0] + (c.vz - m.vz) * h[1]); if (v < 1.2 || this.t - (this.knocked.get(m.id) ?? -9) < .8) return; this.knocked.set(m.id, this.t); m.struck?.(h[3], h[4], -h[0], -h[1], v, this.me); c.tap(h[0], h[1], h[3], h[4], 28); this.onBump({ x: h[3], y: c.y + .6, z: h[4], nx: h[0], nz: h[1], v, what: 'person', with: m }); }
  /** two rectangles: the axis on which they overlap least is the way out; the blow goes through the middle of the overlap and both take it by their weight */
  private other(m: Mover) {
    const f = this.frame(), c = this.car, { hw, hl } = this, s2 = Math.sin(m.yaw), k2 = Math.cos(m.yaw), dx = m.x - f.x, dz = m.z - f.z, axes: [number, number][] = [[f.k, -f.s], [f.s, f.k], [k2, -s2], [s2, k2]]; let best = 1e9, nx = 0, nz = 0;
    for (const [x, z] of axes) { const d = dx * x + dz * z, a = hw * Math.abs(x * f.k - z * f.s) + hl * Math.abs(x * f.s + z * f.k), b = m.hw * Math.abs(x * k2 - z * s2) + m.hl * Math.abs(x * s2 + z * k2), o = a + b - Math.abs(d); if (o <= 0) return; if (o < best) { best = o; const g = d > 0 ? -1 : 1; nx = x * g; nz = z * g; } }
    // the middle of what overlaps, from the corners of each that are inside the other
    let px = 0, pz = 0, n = 0; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { let x = f.x + i * hw * f.k + j * hl * f.s, z = f.z - i * hw * f.s + j * hl * f.k, u = (x - m.x) * k2 - (z - m.z) * s2, w = (x - m.x) * s2 + (z - m.z) * k2; if (Math.abs(u) <= m.hw + .02 && Math.abs(w) <= m.hl + .02) { px += x; pz += z; n++; } x = m.x + i * m.hw * k2 + j * m.hl * s2; z = m.z - i * m.hw * s2 + j * m.hl * k2; u = (x - f.x) * f.k - (z - f.z) * f.s; w = (x - f.x) * f.s + (z - f.z) * f.k; if (Math.abs(u) <= hw + .02 && Math.abs(w) <= hl + .02) { px += x; pz += z; n++; } } if (n) { px /= n; pz /= n; } else { px = f.x + dx / 2; pz = f.z + dz / 2; }
    const share = m.mass / (m.mass + c.spec.mass), g = this.gave.get(m.id), fresh = g && this.t - g.t < .12 && g.ox === m.vx && g.oz === m.vz, ovx = fresh ? g.vx : m.vx, ovz = fresh ? g.vz : m.vz; c.x += nx * best * Math.max(.35, share); c.z += nz * best * Math.max(.35, share);
    c.what = 'car'; const v0x = c.vx, v0z = c.vz, vn = c.blow(px, pz, nx, nz, ovx * nx + ovz * nz, .14, .22, 1.35 / m.mass); if (vn <= .15) return; const k = c.spec.mass / m.mass; this.gave.set(m.id, { vx: ovx - (c.vx - v0x) * k, vz: ovz - (c.vz - v0z) * k, ox: m.vx, oz: m.vz, t: this.t }); m.struck?.(px, pz, -nx, -nz, vn, this.me); this.onBump({ x: px, y: c.y + .55, z: pz, nx, nz, v: vn, what: 'car', with: m });
  }
}
