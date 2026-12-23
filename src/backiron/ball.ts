import { clamp } from '../hardcount/m.ts';
/**
 * The ball, the rims, the glass and the nets. Nothing here knows whether a shot "should" go in: it flies with drag and lift from its
 * spin, and whatever it touches pushes back at the point of contact, so spin turns into speed and speed into spin.
 * Metres, seconds; x runs along the floor, z across it, y up. Hoop 0 is at -x, hoop 1 at +x.
 */
export const HALF_L = 14.325, HALF_W = 7.62, RIM_Y = 3.048, RIM_R = 0.2286, WIRE = 0.009, RIM_X = HALF_L - 1.6, BOARD_X = HALF_L - 1.219, BOARD_W = 0.915, BOARD_LO = 2.896, BOARD_HI = 3.963, NET = 0.43;
export const BALL_R = 0.1205, BALL_M = 0.624, G = 9.81;
/** drag and lift per unit mass: half rho area / m, times the coefficient */
const DRAG = (0.5 * 1.2 * Math.PI * BALL_R * BALL_R * 0.5) / BALL_M, LIFT = (0.5 * 1.2 * Math.PI * BALL_R ** 3 * 0.9) / BALL_M;
const H = 1 / 480;
export type V3 = [number, number, number];
export interface Touch { what: 'floor' | 'rim' | 'glass' | 'net' | 'arm'; v: number; x: number; y: number; z: number; hoop: number }
export class Ball {
  p: V3 = [0, 1, 0]; v: V3 = [0, 0, 0]; w: V3 = [0, 0, 0]; q = [0, 0, 0, 1];
  /** what it touched since this was last emptied, and baskets (which hoop) */
  hits: Touch[] = []; made: number[] = []; rest = 0;
  /** how far each net is pushed about, for drawing */
  net = [{ x: 0, z: 0, s: 0, vx: 0, vz: 0, vs: 0 }, { x: 0, z: 0, s: 0, vx: 0, vz: 0, vs: 0 }]; shake = [0, 0]; private inNet = -1; private acc = 0; private perch = 0;
  set(p: V3, v: V3, w: V3 = [0, 0, 0]) { this.p = [...p]; this.v = [...v]; this.w = [...w]; this.inNet = -1; this.rest = 0; }
  step(dt: number) { this.acc += dt; while (this.acc >= H) { this.acc -= H; this.sub(H); } this.sway(dt); }
  /** push at a contact: n points from the thing into the ball */
  private bump(nx: number, ny: number, nz: number, deep: number, e: number, mu: number, what: Touch['what'], hoop = -1) {
    const { p, v, w } = this, r = BALL_R; p[0] += nx * deep; p[1] += ny * deep; p[2] += nz * deep; const vn = v[0] * nx + v[1] * ny + v[2] * nz; if (vn >= 0) return;
    // slow touches are deader than fast ones; very hard ones lose a little more again
    const s = -vn, k = e * clamp(s / 0.35, 0, 1) * (1 - 0.012 * s), jn = (1 + k) * s;
    // surface speed at the contact: v + w x (-r n)
    const cx = -r * nx, cy = -r * ny, cz = -r * nz; let tx = v[0] + w[1] * cz - w[2] * cy, ty = v[1] + w[2] * cx - w[0] * cz, tz = v[2] + w[0] * cy - w[1] * cx; const tn = tx * nx + ty * ny + tz * nz; tx -= tn * nx; ty -= tn * ny; tz -= tn * nz; const tl = Math.hypot(tx, ty, tz);
    v[0] += nx * jn; v[1] += ny * jn; v[2] += nz * jn;
    // a thin shell: inertia 2/3 m r2, so stopping the slip takes 0.4 of it
    if (tl > 1e-5) { const j = Math.min(mu * jn, 0.4 * tl), jx = (-tx / tl) * j, jy = (-ty / tl) * j, jz = (-tz / tl) * j, i = 1.5 / (r * r); v[0] += jx; v[1] += jy; v[2] += jz; w[0] += (cy * jz - cz * jy) * i; w[1] += (cz * jx - cx * jz) * i; w[2] += (cx * jy - cy * jx) * i; }
    if (s > 0.25) { this.hits.push({ what, v: s, x: p[0], y: p[1], z: p[2], hoop }); if (hoop >= 0 && what !== 'net') this.shake[hoop] = Math.min(1, this.shake[hoop] + s * 0.09); }
  }
  private sub(h: number) {
    const { p, v, w } = this, s = Math.hypot(v[0], v[1], v[2]), d = DRAG * s, oy = p[1];
    v[0] += (-d * v[0] + LIFT * (w[1] * v[2] - w[2] * v[1])) * h; v[1] += (-G - d * v[1] + LIFT * (w[2] * v[0] - w[0] * v[2])) * h; v[2] += (-d * v[2] + LIFT * (w[0] * v[1] - w[1] * v[0])) * h; const sp = Math.exp(-0.06 * h); w[0] *= sp; w[1] *= sp; w[2] *= sp;
    p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h; this.spin(h);
    if (p[1] < BALL_R) { this.bump(0, 1, 0, BALL_R - p[1], 0.87, 0.55, 'floor'); if (Math.abs(v[1]) < 0.12 && p[1] < BALL_R + 0.004) { v[1] = 0; const f = Math.exp(-0.35 * h); v[0] *= f; v[2] *= f; this.rest += h; } }
    if (p[1] > 2.6 && s < 0.25) { this.perch += h; if (this.perch > 0.5) { v[0] -= Math.sign(p[0]) * 0.9; v[2] += p[2] >= 0 ? 0.7 : -0.7; v[1] += 0.9; this.perch = 0; } } else this.perch = 0;
    if (Math.abs(p[0]) > RIM_X - 1.2 && p[1] > 2.3 && p[1] < 4.3 && Math.abs(p[2]) < 1.3) this.hoop(p[0] > 0 ? 1 : 0, oy, h); else this.inNet = -1;
  }
  private hoop(k: number, oy: number, h: number) {
    const { p, v } = this, sd = k ? 1 : -1, hx = sd * RIM_X, dx = p[0] - hx, dz = p[2], l = Math.hypot(dx, dz);
    // the ring: nearest point of the wire
    if (l > 1e-4) { const ux = dx / l, uz = dz / l, ex = dx - ux * RIM_R, ey = p[1] - RIM_Y, ez = dz - uz * RIM_R, d = Math.hypot(ex, ey, ez); if (d < BALL_R + WIRE && d > 1e-5) this.bump(ex / d, ey / d, ez / d, BALL_R + WIRE - d, 0.52, 0.5, 'rim', k); }
    // the plate that holds the ring to the board
    this.block(sd * (BOARD_X + RIM_X + sd * 0 + sd * RIM_R) / 2, RIM_Y - 0.03, 0, Math.max(0.01, (BOARD_X - RIM_X - RIM_R) / 2), 0.03, 0.07, 0.5, 0.5, 'rim', k);
    // the glass, and the arm behind it
    this.block(sd * (BOARD_X + 0.02), (BOARD_LO + BOARD_HI) / 2, 0, 0.02, (BOARD_HI - BOARD_LO) / 2, BOARD_W, 0.72, 0.42, 'glass', k); this.block(sd * (BOARD_X + 0.7), 3.25, 0, 0.62, 0.12, 0.1, 0.5, 0.5, 'arm', k);
    // through the ring, from above
    const r = Math.hypot(p[0] - hx, p[2]); if (oy >= RIM_Y && p[1] < RIM_Y && r < RIM_R && v[1] < 0) { this.made.push(k); this.inNet = k; this.hits.push({ what: 'net', v: Math.hypot(v[0], v[1], v[2]), x: p[0], y: p[1], z: p[2], hoop: k }); const n = this.net[k]; n.vx += v[0] * 0.6; n.vz += v[2] * 0.6; n.vs += Math.abs(v[1]) * 0.55; }
    if (this.inNet === k) { // cords: they narrow, take the sideways speed out and hold it back a moment
      const y = RIM_Y - p[1]; if (y > NET + 0.1 || y < -0.05) { this.inNet = -1; return; } const room = 0.115 * (1 - y / NET) + 0.012, ux = r > 1e-5 ? (p[0] - hx) / r : 0, uz = r > 1e-5 ? p[2] / r : 0; if (r > room) { const pull = (r - room) * 900 * h; v[0] -= ux * pull; v[2] -= uz * pull; } const f = Math.exp(-7 * h), g = v[1] < -2.1 ? Math.exp(-6.5 * h) : 1; v[0] *= f; v[2] *= f; v[1] *= g; for (let i = 0; i < 3; i++) this.w[i] *= Math.exp(-3 * h);
    } else if (p[1] < RIM_Y - 0.03 && p[1] > RIM_Y - NET - 0.05) { // from outside the net only brushes it
      const y = RIM_Y - p[1], R = 0.225 - 0.10 * (y / NET), pen = R + BALL_R - r; if (pen > 0 && r > 1e-4) { const ux = (p[0] - hx) / r, uz = p[2] / r; v[0] += ux * pen * 60 * h; v[2] += uz * pen * 60 * h; const n = this.net[k]; n.vx -= ux * pen * 14 * h; n.vz -= uz * pen * 14 * h; } }
  }
  private block(cx: number, cy: number, cz: number, ax: number, ay: number, az: number, e: number, mu: number, what: Touch['what'], k: number) {
    const p = this.p, qx = clamp(p[0], cx - ax, cx + ax), qy = clamp(p[1], cy - ay, cy + ay), qz = clamp(p[2], cz - az, cz + az), x = p[0] - qx, y = p[1] - qy, z = p[2] - qz, d = Math.hypot(x, y, z); if (d < BALL_R && d > 1e-6) this.bump(x / d, y / d, z / d, BALL_R - d, e, mu, what, k);
  }
  private spin(h: number) { const { q, w } = this, a = w[0] * h / 2, b = w[1] * h / 2, c = w[2] * h / 2, [x, y, z, u] = q; q[0] = x + a * u + b * z - c * y; q[1] = y + b * u + c * x - a * z; q[2] = z + c * u + a * y - b * x; q[3] = u - a * x - b * y - c * z; const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; }
  private sway(dt: number) { for (const n of this.net) { const f = Math.exp(-4.2 * dt); n.vx = (n.vx - 170 * n.x * dt) * f; n.vz = (n.vz - 170 * n.z * dt) * f; n.vs = (n.vs - 210 * n.s * dt) * f; n.x = clamp(n.x + n.vx * dt, -0.16, 0.16); n.z = clamp(n.z + n.vz * dt, -0.16, 0.16); n.s = clamp(n.s + n.vs * dt, -0.2, 0.3); } this.shake[0] *= Math.exp(-5 * dt); this.shake[1] *= Math.exp(-5 * dt); }
}
/** where a throw is when it comes down (or passes) height y; null if it never does */
export function fly(p: V3, v: V3, w: V3, y: number, max = 3): { x: number; z: number; t: number; vy: number; top: number } | null {
  let [x, py, z] = p, [a, b, c] = v, top = py; const h = 1 / 240; for (let t = 0; t < max; t += h) { const s = Math.hypot(a, b, c), d = DRAG * s, na = a + (-d * a + LIFT * (w[1] * c - w[2] * b)) * h, nb = b + (-G - d * b + LIFT * (w[2] * a - w[0] * c)) * h, nc = c + (-d * c + LIFT * (w[0] * b - w[1] * a)) * h; a = na; b = nb; c = nc; const oy = py; x += a * h; py += b * h; z += c * h; if (py > top) top = py; if (b < 0 && oy >= y && py < y) { const u = (oy - y) / (oy - py); return { x: x - a * h * (1 - u), z: z - c * h * (1 - u), t: t + h * u, vy: b, top }; } } return null;
}
/** backspin for a throw toward (dx, dz): about the level axis across its path, `rps` turns a second */
export function backspin(dx: number, dz: number, rps: number): V3 { const l = Math.hypot(dx, dz) || 1, k = rps * 2 * Math.PI; return [(-dz / l) * k, 0, (dx / l) * k]; }
/** the throw that leaves at `ang` (radians above level) and comes down through a point, air and spin included */
export function aim(from: V3, to: V3, ang: number, rps = 2): { v: V3; w: V3; t: number } | null {
  const dx = to[0] - from[0], dz = to[2] - from[2], D = Math.hypot(dx, dz), dy = to[1] - from[1]; if (D < 0.02) return null; const c = Math.cos(ang), s = Math.sin(ang), need = D * Math.tan(ang) - dy; if (need <= 0.001) return null; let u = Math.sqrt((G * D * D) / (2 * c * c * need)); const ux = dx / D, uz = dz / D, w = backspin(dx, dz, rps); let t = 0;
  for (let i = 0; i < 7; i++) { const f = fly(from, [ux * c * u, s * u, uz * c * u], w, to[1]); if (!f) { u *= 1.04; continue; } const got = (f.x - from[0]) * ux + (f.z - from[2]) * uz; t = f.t; if (Math.abs(got - D) < 0.0015) break; u *= 1 + clamp((D - got) / D, -0.2, 0.2) * 0.52; }
  return { v: [ux * c * u, s * u, uz * c * u], w, t };
}
/** how high to loft it: about 50 to 53 degrees from range, more the closer in, so it always comes down into the ring steeply enough */
export function arc(D: number, rise: number, entry = 0.8 + 0.5 * clamp((1.2 - D) / 0.7, 0, 1)) { return Math.max(0.9, Math.atan(Math.tan(entry) + (2 * rise) / Math.max(0.25, D))); }
