/** Somebody who knows the course: rides the tests, sets the medal times and shows the way in the menu. */
import { Bike, noInput, type Input } from './sim.ts';
import { Track, type Spot } from './track.ts';
export class Bot {
  want: Float32Array; inp: Input = noInput(); private sp: Spot = { s: 0, d: 0, i: 0 };
  t: Track; skill: number; constructor(t: Track, skill = 1) { this.t = t; this.skill = skill;
    const n = t.n, k = new Float32Array(n), v = new Float32Array(n);
    for (let i = 3; i < n - 3; i++) { const a = Math.atan2(t.hz[i - 3], t.hx[i - 3]), b = Math.atan2(t.hz[i + 3], t.hx[i + 3]); k[i] = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / 3; }
    const desert = !!t.c.strip, at = (i: number) => Math.min(t.c.bank.length - 1, Math.round(i * t.c.step / t.c.ds)); for (let i = 0; i < n; i++) { let m = 0; for (let j = -4; j <= 4; j++) m = Math.max(m, k[Math.max(0, Math.min(n - 1, i + j))]); const bank = Math.abs(t.c.bank[at(i)]); v[i] = Math.min(desert ? 24 : 16, Math.sqrt((desert ? 6.6 + bank * 2.4 : 7.2 + bank * 3.2) * skill / Math.max(m, .008))); }
    if (t.c.pace) for (let i = 0; i < n; i++) v[i] = Math.min(v[i], t.c.pace[Math.min(t.c.pace.length - 1, Math.round(i * t.c.step))] * (.55 + .45 * skill) * 1.03 + .4);      // (nobody goes faster at a jump than it was made for)
    for (const j of t.c.jumps ?? []) for (let i = Math.max(0, Math.round((j.s - 9) / t.c.step)); i < n && i * t.c.step < j.s + 1; i++) v[i] += 3;      // (and nobody brakes on the way up it)
    for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 4.6 * skill * .5));
    this.want = v;
  }
  drive(b: Bike): Input {
    const look = 1.6 + b.v * .42 + Math.max(0, b.v - 11) * .85, p = this.t.at(b.s + look), dx = p.x - b.x, dz = p.z - b.z, yaw = Math.atan2(-dx, -dz), e = Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw)), L = Math.hypot(dx, dz), a = 2 * Math.sin(e) / Math.max(1, L) * b.v * b.v;
    this.inp.steer = b.air > .1 ? 0 : Math.max(-1, Math.min(1, a / 9.2)); const w = this.want[Math.min(this.t.n - 1, Math.round((b.s + b.v * .24) / this.t.c.step))], over = b.v - w;
    this.inp.pedal = over < .2 ? 1 : 0; this.inp.brake = over > .5 ? Math.min(1, (over - .5) * .7) : 0; this.inp.sprint = over < -2.5 && b.energy > .3; this.inp.hop = false; this.inp.lean = 0; return this.inp;
  }
}
