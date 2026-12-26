import type { Ctx, Mover } from '../ctx';
import { ROW, type Kind, type Scatter } from './scatter';
import type { Placer } from './place';
/** Things that cars knock over. A post in ctx.solids belongs to a model row; a fast enough car takes the post away and the row becomes a small rigid box until it lies still.
 *  strength of a post = the speed it takes: `need` below (.2 a sign: 10 km/h, .4 a hydrant: 28, .72 a lamp post: 85; .9 and more never) */
export const need = (s: number) => 1.4 + s * s * 42;
interface Body { k: Kind; row: number; home: Float32Array; key: string; post: number; m: number; hx: number; hy: number; hz: number; cy: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number; still: number; age: number; hit: number }
export class Knock {
  bodies: Body[] = []; jets: { x: number; y: number; z: number; t: number }[] = []; private done = new Set<string>();
  constructor(private c: Ctx, private S: Scatter, private P: Placer) {}
  private byRow = new Map<string, Body>();
  /** knock a thing down: speed and direction of the blow in m/s */
  fell(key: string, i: number, vx: number, vz: number, by: Mover | null) {
    const a = this.P.postArr.get(key), f = this.P.fixOf.get(key)?.[i]; if (!a || !f || Number.isNaN(a[i * 6])) return; const [k, r] = f, o = r * ROW, R = k.rows, m = k.model, s = R[o + 3], mass = m.meta.mass ?? 40, light = mass < 60; a[i * 6] = NaN;
    const hx = Math.max(.05, (m.hi[0] - m.lo[0]) / 2 * s), hy = (m.hi[1] - Math.max(0, m.lo[1])) / 2 * s, hz = Math.max(.05, (m.hi[2] - m.lo[2]) / 2 * s), slim = m.meta.post ? Math.max(m.meta.post[0] * s, .05) : 0; const v = Math.hypot(vx, vz) || 1, give = Math.min(1, 1400 / (1400 + mass)) * (light ? .8 : .6);
    const b: Body = { k, row: r, home: R.slice(o, o + ROW), key, post: i, m: mass, hx: slim || hx, hy, hz: slim || hz, cy: hy, x: R[o], y: R[o + 1] + hy, z: R[o + 2], vx: vx * give, vy: Math.min(3, .4 + v * (light ? .09 : .04)), vz: vz * give, wx: 0, wy: (Math.random() - .5) * (light ? 7 : 1.2), wz: 0, still: 0, age: 0, hit: 0 };
    // struck low: the foot goes with the car, the top falls back over the bonnet
    const spin = v * give / Math.max(.5, hy) * (light ? .8 : .55); b.wx = -vz / v * spin; b.wz = vx / v * spin; b.wx *= -1; b.wz *= -1; if (!light) { b.vx *= .8; b.vz *= .8; }
    this.bodies.push(b); this.byRow.set(k.name + r, b); for (const h of this.P.lampsOf.get(k)?.get(r) ?? []) h.remove(); if (k.model.meta.lamps) R[o + 11] = 0;
    if (k.name === 'hydrant') { this.jets.push({ x: R[o], y: R[o + 1], z: R[o + 2], t: 0 }); if (this.jets.length > 3) this.jets.shift(); }
    this.c.emit('prop_down', { type: k.name, x: R[o], y: R[o + 1], z: R[o + 2], mass, v, by: by?.id, kind: by?.kind }); this.c.emit('scare', { x: R[o], z: R[o + 2], r: 14, why: 'crash' });
  }
  update(dt: number) {
    const c = this.c, F = c.focus; for (const j of this.jets) j.t += dt; this.jets = this.jets.filter((j) => j.t < 90);
    for (const m of c.movers.near(F.x, F.z, 110)) { if (m.kind === 'person') continue; const v = Math.hypot(m.vx, m.vz); if (v < 1.2) continue; const ahead = Math.min(.12, dt * 2.5), mx = m.x + m.vx * ahead, mz = m.z + m.vz * ahead, s = Math.sin(m.yaw), q = Math.cos(m.yaw);
      c.solids.near(mx, mz, m.hl + 1, () => {}, (x, z, rad, y0, y1, st, key, i) => { if (!key.startsWith('props:') || st >= .9 || v < need(st) || y0 > m.y + 2.2 || y1 < m.y - 1) return; const dx = x - mx, dz = z - mz, f = dx * s + dz * q, r = dx * q - dz * s; if (Math.abs(f) < m.hl + rad && Math.abs(r) < m.hw + rad) this.fell(key, i, m.vx, m.vz, m); });
      for (const b of this.bodies) { if (b.age - b.hit < .25) continue; const dx = b.x - m.x, dz = b.z - m.z, f = dx * s + dz * q, r = dx * q - dz * s; if (Math.abs(f) < m.hl + .25 && Math.abs(r) < m.hw + .25 && b.y < m.y + 1.6) { b.hit = b.age; b.still = 0; const k = Math.min(1, 700 / (700 + b.m)); b.vx += (m.vx * 1.05 - b.vx) * k; b.vz += (m.vz * 1.05 - b.vz) * k; b.vy += Math.min(1.8, v * .07) * k; b.wy += (Math.random() - .5) * 6 * k; b.wx += (Math.random() - .5) * v * .3 * k; b.wz += (Math.random() - .5) * v * .3 * k; } } }
    for (let i = this.bodies.length - 1; i >= 0; i--) { const b = this.bodies[i]; b.age += dt; const far = Math.hypot(b.x - F.x, b.z - F.z); if (b.age > 40 && far > 260) { this.restore(b); this.bodies.splice(i, 1); continue; } if (b.still > .7 || far > 160) continue; const n = Math.ceil(dt / .011); for (let q = 0; q < n; q++) this.step(b, dt / n); this.write(b); }
  }
  private restore(b: Body) { b.k.rows.set(b.home, b.row * ROW); const a = this.P.postArr.get(b.key)!; a[b.post * 6] = b.home[0]; this.byRow.delete(b.k.name + b.row); this.S.touch(b.k); const l = this.P.lampsOf.get(b.k)?.get(b.row); if (l) { const again = l.map((h: any) => this.c.lamps.add({ x: h.x, y: h.y, z: h.z, r: h.r, g: h.g, b: h.b, power: h.power, reach: h.reach, night: true, dir: h.dir })); this.P.lampsOf.get(b.k)!.set(b.row, again); } }
  private write(b: Body) { const R = b.k.rows, o = b.row * ROW, u = rot(R, o + 4, 0, -b.cy, 0); R[o] = b.x + u[0]; R[o + 1] = b.y + u[1]; R[o + 2] = b.z + u[2]; this.S.touch(b.k); }
  private step(b: Body, h: number) {
    const R = b.k.rows, o = b.row * ROW + 4; b.vy -= 9.81 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; let x = R[o], y = R[o + 1], z = R[o + 2], w = R[o + 3]; const e = h * .5, X = b.wx, Y = b.wy, Z = b.wz, nx = x + e * (X * w + Y * z - Z * y), ny = y + e * (Y * w + Z * x - X * z), nz = z + e * (Z * w + X * y - Y * x), nw = w - e * (X * x + Y * y + Z * z), L = Math.hypot(nx, ny, nz, nw); R[o] = nx / L; R[o + 1] = ny / L; R[o + 2] = nz / L; R[o + 3] = nw / L;
    const g = this.c.ground.at(b.x, b.z, b.y)?.y ?? b.home[1], im = 1 / b.m, I = b.m * (b.hy * b.hy * .36 + b.hx * b.hz * .3 + .004), ii = 1 / I; let touch = 0;
    for (let k = 0; k < 8; k++) { const c = rot(R, o, (k & 1 ? 1 : -1) * b.hx, (k & 2 ? 1 : -1) * b.hy, (k & 4 ? 1 : -1) * b.hz), d = g - (b.y + c[1]); if (d <= 0) continue; touch++; b.y += d * .35; const vx = b.vx + b.wy * c[2] - b.wz * c[1], vy = b.vy + b.wz * c[0] - b.wx * c[2], vz = b.vz + b.wx * c[1] - b.wy * c[0]; if (vy < 0) { const kn = im + ii * (c[0] * c[0] + c[2] * c[2]), j = -vy * (vy < -1 ? 1.28 : 1) / kn; if (vy < -2.4 && b.age - b.hit > .22) { b.hit = b.age; this.c.emit('prop_bump', { type: b.k.name, x: b.x, y: b.y, z: b.z, v: -vy, mass: b.m }); }
          b.vy += j * im; b.wx -= ii * c[2] * j; b.wz += ii * c[0] * j; const t = Math.hypot(vx, vz); if (t > .02) { const kt = im + ii * (c[1] * c[1] + .02), jt = Math.min(.55 * j, t / kt * .5), fx = -vx / t * jt, fz = -vz / t * jt; b.vx += fx * im; b.vz += fz * im; b.wx += ii * c[1] * fz; b.wy += ii * (c[2] * fx - c[0] * fz); b.wz -= ii * c[1] * fx; } } }
    const drag = touch ? Math.exp(-h * 2.2) : 1, dw = touch ? Math.exp(-h * 2.6) : Math.exp(-h * .3); b.vx *= drag; b.vz *= drag; b.wx *= dw; b.wy *= dw; b.wz *= dw; const wm = Math.hypot(b.wx, b.wy, b.wz); if (wm > 22) { b.wx *= 22 / wm; b.wy *= 22 / wm; b.wz *= 22 / wm; } if (touch && Math.hypot(b.vx, b.vy, b.vz) < .22 && wm < .35) b.still += h; else b.still = 0;
  }
}
function rot(R: Float32Array, o: number, x: number, y: number, z: number): [number, number, number] { const a = R[o], b = R[o + 1], c = R[o + 2], w = R[o + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; }
