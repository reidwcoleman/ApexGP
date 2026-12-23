import { qexp, qmul, qnorm, qrot, type Rng } from './m.ts';
/**
 * The football: a spinning rigid body in air. 0.415 kg, 28.4 cm by 17 cm. Air drags on it more side-on than nose-on and tries to turn the
 * nose away from the wind; the spin turns that into a slow wobble that follows the flight, so a spiral noses over and drifts, a duck flutters
 * and a kick tumbles end over end. On the grass it is an ellipsoid with friction, so it takes real, silly bounces.
 */
export const BALL = { m: 0.415, a: 0.142, b: 0.085, Il: 0.00194, It: 0.00321 };
export interface Post { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number }
const t3 = new Float64Array(3), u3 = new Float64Array(3), tq = new Float64Array(4), tr = new Float64Array(4);
export class Ball {
  p = new Float64Array([0, 0.09, 0]); v = new Float64Array(3); q = new Float64Array([0, 0, 0, 1]); w = new Float64Array(3);
  live = false; still = false; wind = [0, 0]; wet = 0; soft = 0; onGround = false; hits = 0; lastPost = 0; bounce = 0;
  set(x: number, y: number, z: number) { this.p[0] = x; this.p[1] = y; this.p[2] = z; }
  /** let go: place, speed, spin about the nose (rad/s) and how untidily it leaves the hand */
  launch(x: number, y: number, z: number, vx: number, vy: number, vz: number, spin: number, wob: number, rng: Rng) {
    this.set(x, y, z); this.v[0] = vx; this.v[1] = vy; this.v[2] = vz; const l = Math.hypot(vx, vy, vz) || 1; this.aim(vx / l + rng.g() * wob, vy / l + rng.g() * wob, vz / l + rng.g() * wob);
    qrot(t3, 0, this.q, 0, 0, 0, 1); for (let k = 0; k < 3; k++) this.w[k] = t3[k] * spin + rng.g() * wob * 9; this.live = true; this.still = false; this.onGround = false; this.hits = 0; this.lastPost = 0; this.bounce = 0;
  }
  /** point the nose (+z of the ball) somewhere */
  aim(x: number, y: number, z: number) { const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const w = 1 + z; if (w < 1e-6) { this.q.set([0, 1, 0, 0]); return; } this.q.set([-y, x, 0, w]); qnorm(this.q, 0); }
  step(dt: number, posts: Post[]) { if (!this.live) return; const n = 4, h = dt / n; for (let i = 0; i < n; i++) this.sub(h, posts); }
  private sub(h: number, posts: Post[]) {
    const { p, v, q, w } = this, { m, a, b, Il, It } = BALL; const rx = v[0] - this.wind[0] * Math.min(1, p[1] / 6), ry = v[1], rz = v[2] - this.wind[1] * Math.min(1, p[1] / 6), s = Math.hypot(rx, ry, rz); qrot(t3, 0, q, 0, 0, 0, 1); const nx = t3[0], ny = t3[1], nz = t3[2];
    let fx = 0, fy = -9.81 * m, fz = 0, tx = 0, ty = 0, tz = 0;
    if (s > 0.3) {
      const dx = rx / s, dy = ry / s, dz = rz / s, c = nx * dx + ny * dy + nz * dz, s2 = 1 - c * c, qd = 0.5 * 1.2 * s * s, area = Math.PI * b * b;
      const cd = 0.16 + 0.62 * s2, D = qd * area * cd; fx -= dx * D; fy -= dy * D; fz -= dz * D;
      // lift when the nose is off the line of flight
      const L = qd * area * 0.35 * c, lx = nx - c * dx, ly = ny - c * dy, lz = nz - c * dz; fx += lx * L; fy += ly * L; fz += lz * L;
      // sideways push from spin across the flight
      const S = 0.5 * 1.2 * area * 0.17 * 0.35; fx += S * (w[1] * rz - w[2] * ry); fy += S * (w[2] * rx - w[0] * rz); fz += S * (w[0] * ry - w[1] * rx);
      // the overturning moment, and air damping of the wobble
      const M = qd * area * 0.284 * 0.45 * c * (c < 0 ? 1 : 1); tx += M * (dy * nz - dz * ny); ty += M * (dz * nx - dx * nz); tz += M * (dx * ny - dy * nx);
      const wn = w[0] * nx + w[1] * ny + w[2] * nz, kd = 0.00001 * s; tx -= (w[0] - wn * nx) * kd; ty -= (w[1] - wn * ny) * kd; tz -= (w[2] - wn * nz) * kd; const ks = 0.0000045 * s; tx -= wn * nx * ks; ty -= wn * ny * ks; tz -= wn * nz * ks;
    }
    // angular momentum form keeps the gyroscope honest
    { const wn = w[0] * nx + w[1] * ny + w[2] * nz, d = Il - It; const Lx = It * w[0] + d * wn * nx + tx * h, Ly = It * w[1] + d * wn * ny + ty * h, Lz = It * w[2] + d * wn * nz + tz * h; qexp(tq, 0, w[0] * h, w[1] * h, w[2] * h); qmul(tr, 0, tq, 0, q, 0); q.set(tr); qnorm(q, 0); qrot(t3, 0, q, 0, 0, 0, 1); const Ln = Lx * t3[0] + Ly * t3[1] + Lz * t3[2], e = 1 / Il - 1 / It; w[0] = Lx / It + e * Ln * t3[0]; w[1] = Ly / It + e * Ln * t3[1]; w[2] = Lz / It + e * Ln * t3[2]; }
    v[0] += (fx / m) * h; v[1] += (fy / m) * h; v[2] += (fz / m) * h; p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    // the ground: lowest point of the ellipsoid
    const gx = t3[0], gy = t3[1], gz = t3[2], k = Math.sqrt(b * b + (a * a - b * b) * gy * gy); this.onGround = false;
    if (p[1] < k) { const u = ((a * a - b * b) * gy) / k; this.contact(-gx * u, -(b * b / k + gy * u), -gz * u, 0, 1, 0, k - p[1], 0.62 - 0.14 * this.soft - 0.1 * this.wet, 0.62 - 0.27 * this.wet, h); this.onGround = true; const e = Math.hypot(v[0], v[1], v[2]), ew = Math.hypot(w[0], w[1], w[2]); if (e < 0.12 && ew < 0.5 && Math.abs(gy) < 0.12) { this.still = true; v.fill(0); w.fill(0); } const r = Math.exp(-h * (1.1 + this.soft + this.wet * .4)); w[0] *= r; w[1] *= r; w[2] *= r; v[0] *= Math.exp(-h * 0.5); v[2] *= Math.exp(-h * 0.5); }
    for (const o of posts) { const ex = o.bx - o.ax, ey = o.by - o.ay, ez = o.bz - o.az, t = Math.max(0, Math.min(1, ((p[0] - o.ax) * ex + (p[1] - o.ay) * ey + (p[2] - o.az) * ez) / (ex * ex + ey * ey + ez * ez))); this.bump(o.ax + ex * t, o.ay + ey * t, o.az + ez * t, o.r, 0.62, 0.35, 0, 0, 0, h) && (this.lastPost = 1); }
  }
  /** something round at a place, moving: bounce off it if touching */
  bump(cx: number, cy: number, cz: number, r: number, e: number, mu: number, ux: number, uy: number, uz: number, h: number) {
    const { p, q } = this, { a, b } = BALL; let nx = p[0] - cx, ny = p[1] - cy, nz = p[2] - cz; const d = Math.hypot(nx, ny, nz); if (d > r + a || d < 1e-5) return false; nx /= d; ny /= d; nz /= d; qrot(u3, 0, q, 0, 0, 0, 1); const g = u3[0] * nx + u3[1] * ny + u3[2] * nz, k = Math.sqrt(b * b + (a * a - b * b) * g * g); if (d > r + k) return false;
    const u = ((a * a - b * b) * g) / k; this.v[0] -= ux; this.v[1] -= uy; this.v[2] -= uz; this.contact(-(nx * b * b / k + u3[0] * u), -(ny * b * b / k + u3[1] * u), -(nz * b * b / k + u3[2] * u), nx, ny, nz, r + k - d, e, mu, h); this.v[0] += ux; this.v[1] += uy; this.v[2] += uz; return true;
  }
  /** an impulse with friction at an arm r from the middle */
  private contact(rx: number, ry: number, rz: number, nx: number, ny: number, nz: number, deep: number, e: number, mu: number, h: number) {
    const { p, v, w, q } = this, { m, Il, It } = BALL; p[0] += nx * deep; p[1] += ny * deep; p[2] += nz * deep; qrot(u3, 0, q, 0, 0, 0, 1); const ax = u3[0], ay = u3[1], az = u3[2], inv = (x: number, y: number, z: number) => { const d = (x * ax + y * ay + z * az) * (1 / Il - 1 / It); return [x / It + ax * d, y / It + ay * d, z / It + az * d]; };
    const ux = v[0] + w[1] * rz - w[2] * ry, uy = v[1] + w[2] * rx - w[0] * rz, uz = v[2] + w[0] * ry - w[1] * rx, un = ux * nx + uy * ny + uz * nz; if (un >= 0) return;
    const k = (x: number, y: number, z: number) => { const c = inv(ry * z - rz * y, rz * x - rx * z, rx * y - ry * x); return 1 / m + x * (c[1] * rz - c[2] * ry) + y * (c[2] * rx - c[0] * rz) + z * (c[0] * ry - c[1] * rx); };
    const E = un < -0.7 ? e : 0, jn = (-(1 + E) * un) / k(nx, ny, nz); if (un < -1.2) { this.hits++; this.bounce = -un; } let sx = ux - un * nx, sy = uy - un * ny, sz = uz - un * nz; const sl = Math.hypot(sx, sy, sz); let jt = 0; if (sl > 1e-4) { sx /= sl; sy /= sl; sz /= sl; jt = Math.min(mu * jn, sl / k(sx, sy, sz)); }
    const jx = nx * jn - sx * jt, jy = ny * jn - sy * jt, jz = nz * jn - sz * jt; v[0] += jx / m; v[1] += jy / m; v[2] += jz / m; const c = inv(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); w[0] += c[0]; w[1] += c[1]; w[2] += c[2]; void h;
  }
}
/** a quick flight of a tidy spiral (drag as in the real one, nose along the path): where it is after t seconds */
export function flight(v: number[], t: number, wind = [0, 0]) { let x = 0, y = 0, z = 0, [a, b, c] = v; const n = Math.max(4, Math.ceil(t * 40)), h = t / n, k = (0.5 * 1.2 * Math.PI * BALL.b ** 2 * 0.175) / BALL.m; for (let i = 0; i < n; i++) { const rx = a - wind[0], rz = c - wind[1], s = Math.hypot(rx, b, rz), g = k * s; a -= g * rx * h; b -= (g * b + 9.81) * h; c -= g * rz * h; x += a * h; y += b * h; z += c * h; } return [x, y, z, a, b, c]; }
/** the launch that comes through (dx, dy, dz) after t seconds */
export function solve(dx: number, dy: number, dz: number, t: number, wind = [0, 0]) { const v = [dx / t, dy / t + 4.905 * t, dz / t]; for (let i = 0; i < 6; i++) { const f = flight(v, t, wind); v[0] += (dx - f[0]) / t; v[1] += (dy - f[1]) / t; v[2] += (dz - f[2]) / t; } return v; }
