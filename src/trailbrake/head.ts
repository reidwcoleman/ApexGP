/** The driver's head: a weight on a neck, pushed about by the car, with eyes that look where the road goes */
import type { Car } from './car.ts'
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** a weight on a spring: f swings a second, z how quickly they die */
class Spring { x = 0; v = 0; step(to: number, f: number, z: number, dt: number) { const w = 6.283 * f; for (let n = Math.ceil(dt / .004), h = dt / n, i = 0; i < n; i++) { this.v += ((to - this.x) * w * w - 2 * z * w * this.v) * h; this.x += this.v * h } return this.x } }
export class Head {
  sx = new Spring(); sy = new Spring(); sz = new Spring(); sr = new Spring(); sp = new Spring(); yaw = 0; vy = 0; g = 0; rough = 0; t = 0; look = true
  reset() { for (const s of [this.sx, this.sy, this.sz, this.sr, this.sp]) s.x = s.v = 0; this.yaw = 0; this.g = 0; this.rough = 0 }
  /** x, y, z: how far the eyes have moved in the car; yaw, pitch, roll: where they point */
  update(c: Car, dt: number) {
    this.t += dt; const sp = c.speed, open = c.s.id === 'f1' || c.s.id === 't7' ? 1.25 : 1, up = dt > 0 ? cl((c.v[1] - this.vy) / dt / 9.81, -2.5, 2.5) : 0; this.vy = c.v[1]; this.g += (up - this.g) * Math.min(1, dt * 40)
    // the neck gives most sideways, less fore and aft, and hardly at all up and down; hard cornering is met with a braced neck
    const lat = c.ax / (1 + Math.abs(c.ax) * .35), lon = c.ay / (1 + Math.abs(c.ay) * .3); const x = this.sx.step(-lat * .034 * open, 1.9, .55, dt), z = this.sz.step(lon * .040, 2.1, .6, dt), y = this.sy.step(-this.g * .010 - Math.abs(lat) * .004, 4.2, .4, dt)
    const roll = this.sr.step(lat * .030 * open, 1.8, .6, dt), pitch = this.sp.step(lon * .020 - this.g * .006, 2.4, .55, dt)
    // what the wheels hammer into the seat
    let h = 0; for (const w of c.w) h += Math.abs(w.vy); this.rough += (Math.min(1, h * .28) + c.buzz * .5 - this.rough) * Math.min(1, dt * 14); const R = this.rough, n = (a: number, b: number) => Math.sin(this.t * a + b) * Math.sin(this.t * a * .73 + b * 2.1), idle = .00012 * (1 + 2 * c.thr) * Math.min(1, c.rpm / 6000)
    // the eyes run ahead to where the car will be in a second or so
    let to = 0; if (this.look && c.idx >= 0 && sp > 5) { const T = c.tr, i = (c.idx + Math.round(cl(sp * .95, 12, 46))) % T.n, fx = -c.m[2], fz = -c.m[8], dx = T.x[i] - T.tz[i] * c.t0 * .5 - c.p[0], dz = T.z[i] + T.tx[i] * c.t0 * .5 - c.p[2], a = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz); if (Math.abs(a) < 1.3) to = cl(a * .95, -.44, .44) * cl((sp - 5) / 9, 0, 1) * (c.wrong > .2 ? 0 : 1) } const drift = sp > 8 ? cl((c.w[2].sa + c.w[3].sa) * .25, -.2, .2) : 0
    this.yaw += (to + drift - this.yaw) * (1 - Math.exp(-dt * 3.1))
    return { x: x + n(61, .3) * R * .0016, y: y + n(83, 1.1) * R * .0034 + n(190, 0) * idle, z: z + n(53, 2) * R * .0010, yaw: -this.yaw, pitch: pitch * -1 + n(71, .7) * R * .0022, roll: roll + n(47, 1.9) * R * .0016 }
  }
}
