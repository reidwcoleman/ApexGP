import type { CarSim, Input } from './sim';
import type { Way } from './net';
/** A calm driver that follows a line of points: for tests, pictures (?auto=1) and ghosts. Looks ahead, brakes for bends, keeps off the car in front */
export class Bot {
  i = 0; done = false; /** how hard it corners (m/s2), fastest it goes (m/s) */ side = 5; top = 40; private vmax: Float32Array; private cum: Float32Array; /** metres off the line now */ off = 0; private st = 0;
  constructor(public way: Way, side = 5, top = 40) {
    this.side = side; this.top = top; const p = way.p, n = p.length / 3; this.vmax = new Float32Array(n).fill(top); this.cum = new Float32Array(n); for (let i = 1; i < n; i++) this.cum[i] = this.cum[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]);
    const at = (s: number) => { let i = 1; while (i < n - 1 && this.cum[i] < s) i++; const k = Math.max(0, Math.min(1, (s - this.cum[i - 1]) / (this.cum[i] - this.cum[i - 1] || 1))); return [p[i * 3 - 3] + (p[i * 3] - p[i * 3 - 3]) * k, p[i * 3 - 1] + (p[i * 3 + 2] - p[i * 3 - 1]) * k]; };
    for (let i = 0; i < n; i++) { const s = this.cum[i], [ax, az] = at(Math.max(0, s - 7)), [bx, bz] = at(s), [cx, cz] = at(s + 7), a = Math.atan2(bx - ax, bz - az), b = Math.atan2(cx - bx, cz - bz), t = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); this.vmax[i] = Math.min(top, Math.sqrt(side * 7 / Math.max(.001, t))); } this.vmax[n - 1] = 0;
    for (let i = n - 2; i >= 0; i--) this.vmax[i] = Math.min(this.vmax[i], Math.sqrt(this.vmax[i + 1] ** 2 + 2 * 4.2 * (this.cum[i + 1] - this.cum[i]))); }
  /** room = metres free ahead (another car), and its speed */
  drive(c: CarSim, dt: number, room = 1e9, vAhead = 0): Input {
    const p = this.way.p, n = p.length / 3; const d2 = (i: number) => (p[i * 3] - c.x) ** 2 + (p[i * 3 + 2] - c.z) ** 2; while (this.i < n - 2 && d2(this.i + 1) <= d2(this.i)) this.i++; const a = this.i, b = Math.min(n - 1, a + 1), ux = p[b * 3] - p[a * 3], uz = p[b * 3 + 2] - p[a * 3 + 2], L = Math.hypot(ux, uz) || 1; this.off = ((c.x - p[a * 3]) * -uz + (c.z - p[a * 3 + 2]) * ux) / L; const v = c.speed, look = 4 + v * .42; let j = a; while (j < n - 1 && this.cum[j] - this.cum[a] < look) j++;
    const dx = p[j * 3] - c.x, dz = p[j * 3 + 2] - c.z, dist = Math.max(2, Math.hypot(dx, dz)), e = Math.atan2(dx, dz) - c.yaw, al = Math.atan2(Math.sin(e), Math.cos(e)) + Math.max(-1.2, Math.min(1.2, this.off)) * .8 / dist /* (aiming ahead cuts bends: pull back to the line) */, ay = 2 * v * v * Math.sin(al) / dist; // pure pursuit: the sideways pull that takes us there
    const slow = Math.max(-1, Math.min(1, -al * 1.6)), quick = -ay / 9.4, mix = Math.max(0, Math.min(1, (v - 3) / 5)); let want = slow + (Math.max(-1, Math.min(1, Math.sign(quick) * Math.abs(quick) ** .95)) - slow) * mix; this.st += Math.max(-dt * 5, Math.min(dt * 5, want - this.st)); if (a >= n - 3 && dist < 4) this.done = true;
    let to = this.vmax[a]; if (room < 1e8) to = Math.min(to, Math.sqrt(Math.max(0, vAhead ** 2 + 2 * 4 * (room - 5 - v * .5)))); const err = to - v; return { throttle: Math.max(0, Math.min(1, err * .28 + (err > -.5 ? .08 : 0))), brake: err < -.6 || to < .3 ? Math.min(1, Math.max(.15, -err * .22)) : 0, steer: this.st, hand: 0, reverse: false };
  }
}
