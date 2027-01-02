import { BEDS, HOUSE, BARN, JETTY, LAWNTREES, Land, RAILS, TREES, WALLS, clamp, height, lerp, noise, shore } from './world';

/** The tractor as a machine: hydrostatic drive, front-wheel steering, four tyres that are its only springs, a seat that has its own, and an engine that has to work for it. */
export const BASE = 1.27, TRACK = .86, WIDTH = 1.37, LANE = 1.27;
export interface Input { go: number; steer: number; brake: boolean; blades: boolean; fast: boolean }
type Seg = [number, number, number, number, number]; // a wall: ends and half thickness
export const solids = { round: [] as [number, number, number, string][], seg: [] as [...Seg, string][] };
{ for (let i = 0; i < LAWNTREES; i++) { const t = TREES[i]; solids.round.push([t.x, t.z, [.55, .46, .36, .15, .19, .18, .36, .38, .9][t.k] * t.s, 'wood']); } for (const w of WALLS) for (let i = 1; i < w.p.length; i++) solids.seg.push([...w.p[i - 1], ...w.p[i], .33, 'stone']); for (const r of RAILS) for (let i = 1; i < r.length; i++) solids.seg.push([...r[i - 1], ...r[i], .09, 'wood']); for (const b of BEDS) solids.seg.push([...b.a, ...b.b, b.r - .22, 'soft']); solids.seg.push([80.3, -31, 80.3, -22.5, .1, 'wood'], [JETTY.x, JETTY.z - .6, JETTY.x, JETTY.z + JETTY.len, .9, 'wood']);
  solids.seg.push([HOUSE.x - HOUSE.w + 4, HOUSE.z, HOUSE.x + HOUSE.w - 4, HOUSE.z, 5, 'stone']); const c = Math.cos(BARN.turn), s = Math.sin(BARN.turn); void c; void s; solids.seg.push([BARN.x - 1.6, BARN.z - .7, BARN.x + 1.6, BARN.z + .7, 3.9, 'stone']); }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
interface Spring { x: number; v: number }
const spring = (s: Spring, to: number, w: number, z: number, dt: number) => { s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * dt; s.x += s.v * dt; };
export class Sim {
  x = 0; z = 0; h = 0; v = 0; /** front wheels, radians, + = to the left */ steer = 0; yaw = 0; /** pedal -1..1 */ pedal = 0; spin = 0; rpm = 0; on = false; load = 0; cm = 5; height: Spring = { x: 0, v: 0 }; pitch: Spring = { x: 0, v: 0 }; roll: Spring = { x: 0, v: 0 }; seat: Spring = { x: 0, v: 0 }; turn = { fl: 0, fr: 0, rl: 0, rr: 0 }; ax = 0; ay = 0; jolt = 0; hit = { n: 0, kind: '', hard: 0 }; axle = 0; dist = 0; assist = true; /** where stripe assist is steering to, for the screen */ guide: { on: boolean; off: number } = { on: false, off: 0 }; surface = 0;
  private lines: { x: number; z: number; h: number; n: number }[] = []; private run = 0; private runX = 0; private runZ = 0; private runH = 0; private idle = 0;
  constructor(private land: Land) {}
  place(x: number, z: number, h: number) { this.x = x; this.z = z; this.h = h; this.v = this.yaw = this.steer = this.pedal = 0; this.height.x = this.land.h(x, z); this.height.v = 0; this.pitch.x = this.roll.x = 0; this.run = 0; }
  forget() { this.lines.length = 0; this.run = 0; }
  private rough(x: number, z: number) { const g = this.land.grass(x, z); const a = g > 0 ? .010 : .006; return this.land.h(x, z) + a * noise(x * 2.9, z * 2.9) + a * .5 * noise(x * 7.1 + 5, z * 7.1); }
  step(i: Input, dt: number) {
    // ---- engine: a governor that is always a little late, and grass that pulls it down
    const idle = this.on ? (i.blades || Math.abs(this.v) > .15 || Math.abs(i.go) > 0 ? 3350 : 1750) : 0; const want = idle - this.load * 520 * (i.blades ? 1 : 0) - Math.abs(this.ax) * 40; this.rpm += (want - this.rpm) * Math.min(1, dt * (want > this.rpm ? 2.4 : 3.6)); this.spin += ((i.blades && this.on ? 1 : 0) - this.spin) * Math.min(1, dt * (i.blades ? 1.5 : .9)); if (this.spin < .01 && !i.blades) this.spin = 0;
    // ---- the driver's foot and hands: nothing jumps
    const go = this.on ? i.go : 0; this.pedal += clamp(go - this.pedal, -dt * 2.6, dt * (Math.abs(go) > Math.abs(this.pedal) ? 1.7 : 2.6)); const held = Math.abs(i.steer), top = (i.blades ? 2.75 : i.fast ? 4.3 : 3.3) * (1 - .17 * this.load) * (this.rpm > 1200 ? 1 : .2); let vt = this.pedal > 0 ? this.pedal * top : this.pedal * 1.45; vt *= 1 - .40 * clamp(Math.abs(this.steer) / .6, 0, 1); if (i.brake) vt = 0;
    const slope = Math.sin(this.pitch.x), a0 = clamp((vt - this.v) * 3.2, -(i.brake ? 4.6 : 2.7), 2.1) - slope * 1.1 * (Math.abs(vt) > .05 ? 1 : 0); this.v += a0 * dt; if (Math.abs(vt) < .01 && Math.abs(this.v) < .03) this.v = 0;
    const v = this.v, grip = this.surface ? .8 : 1, lim = Math.min(.86, Math.atan(2.9 * grip * BASE / Math.max(v * v, .2))); let to = clamp(i.steer, -1, 1) * lim; if (held > .02) { this.idle = 0; this.guide.on = false; } else { this.idle += dt; to = this.keep(dt); }
    const rate = held > .02 ? 1.15 : 1.5; this.steer += clamp((to - this.steer) * 9, -rate, rate) * dt; const yw = v * Math.tan(this.steer) / BASE; this.yaw += (yw - this.yaw) * Math.min(1, dt * 11); this.h = wrap(this.h + this.yaw * dt); const ox = this.x, oz = this.z; this.x += Math.sin(this.h) * v * dt; this.z += Math.cos(this.h) * v * dt; this.ax += (a0 - this.ax) * Math.min(1, dt * 8); this.ay += (v * this.yaw - this.ay) * Math.min(1, dt * 8);
    this.bump(ox, oz); this.dist += Math.abs(v) * dt; this.track(v, dt);
    // ---- four tyres on rough ground. The front axle swings on its pin, so only the back decides how the body leans
    const s = Math.sin(this.h), c = Math.cos(this.h), at = (side: number, f: number) => this.rough(this.x + s * f + c * side, this.z + c * f - s * side), rl = at(TRACK / 2, 0), rr = at(-TRACK / 2, 0), fl = at(.40, BASE), fr = at(-.40, BASE), rear = (rl + rr) / 2, front = (fl + fr) / 2; const k = this.height, pv = k.v;
    spring(k, rear, 21, .42, dt); spring(this.pitch, Math.atan2(front - rear, BASE) + this.ax * .010, 19, .36, dt); spring(this.roll, Math.atan2(rl - rr, TRACK) - this.ay * .016, 20, .34, dt); this.axle = Math.atan2(fl - fr, .8) - this.roll.x; const acc = (k.v - pv) / dt + this.pitch.v * .3; this.jolt += (Math.abs(acc) - this.jolt) * Math.min(1, dt * 12); this.seat.v += -acc * .55 * dt; spring(this.seat, 0, 12.5, .30, dt); this.seat.x = clamp(this.seat.x, -.05, .05);
    const w = (r: number, side: number) => (v - this.yaw * side * 0 + 0) / r; const yd = this.yaw * TRACK / 2; this.turn.rl += (v - yd) / .29 * dt; this.turn.rr += (v + yd) / .29 * dt; void w; this.turn.fl += v / Math.cos(this.steer) / .19 * dt; this.turn.fr += v / Math.cos(this.steer) / .19 * dt; this.surface = this.land.grass(this.x + s * .6, this.z + c * .6) < 0 ? 1 : 0;
  }
  /** nobody steering: hold the line; and if the last stripe runs alongside, lie down neatly against it */
  private keep(dt: number) {
    void dt; this.guide.on = false; if (this.v < .4) return this.steer * .86; let th = NaN; if (this.assist && this.idle > .12) { let best = 1e9; for (const L of [...this.lines, ...(this.run > 6 ? [{ x: this.runX, z: this.runZ, h: this.runH, n: -1 }] : [])]) { const d = wrap(this.h - L.h), flip = Math.abs(d) > Math.PI / 2, e = flip ? wrap(d - Math.PI) : d; if (Math.abs(e) > (L.n < 0 ? .12 : .44)) continue; const s = Math.sin(L.h), c = Math.cos(L.h), px = this.x - L.x, pz = this.z - L.z, lat = px * c - pz * s, own = L.n < 0; const k = Math.max(1, Math.round(Math.abs(lat) / LANE)); if (!own && (Math.abs(lat) < .6 || k > 7)) continue; /* stripes lie on a grid, one cutting width apart, whichever one you come back on */ const aim = own ? 0 : Math.sign(lat) * k * LANE, err = lat - aim, score = (own ? 1.1 : Math.abs(err)) + Math.abs(e) * .8; if (score < best) { best = score; const head = L.h + (flip ? Math.PI : 0), side = flip ? -err : err; th = wrap(head - clamp(side * .8, -.26, .26) - this.h); this.guide.on = !own; this.guide.off = err; } } }
    if (Number.isNaN(th)) return 0; return clamp(Math.atan(th * 2.9 * BASE / Math.max(.8, this.v)), -.42, .42);
  }
  /** remembers the straight runs */
  private track(v: number, dt: number) { if (this.spin > .5 && v > .5 && Math.abs(this.yaw) < .07) { if (this.run === 0) { this.runX = this.x; this.runZ = this.z; this.runH = this.h; } this.run += v * dt; if (this.run > 2 && this.run < 9) { this.runH = Math.atan2(this.x - this.runX, this.z - this.runZ); } } else if (Math.abs(this.yaw) > .22 || this.spin < .2) { if (this.run > 5) { this.lines.unshift({ x: this.runX, z: this.runZ, h: this.runH, n: this.run }); if (this.lines.length > 8) this.lines.pop(); } this.run = 0; } }
  /** three circles along the machine against everything that does not give way */
  private bump(ox: number, oz: number) {
    const s = Math.sin(this.h), c = Math.cos(this.h); let hard = 0, kind = ''; for (const [f, r] of [[-.05, .50], [.62, .66], [1.38, .36]] as const) { let px = this.x + s * f, pz = this.z + c * f; const out = (nx: number, nz: number, pen: number, k: string) => { this.x += nx * pen; this.z += nz * pen; px += nx * pen; pz += nz * pen; this.h = wrap(this.h + clamp((nx * c - nz * s) * (f - .2) * pen * .9, -.02, .02)); const into = -(nx * s + nz * c) * this.v; if (into > 0) { if (into > hard) { hard = into; kind = k; } this.v *= k === 'soft' ? .96 : Math.max(0, 1 - Math.abs(nx * s + nz * c) * .55); } };
      for (const [x, z, R, k] of solids.round) { const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz), p = R + r - d; if (p > 0) out(dx / (d || 1), dz / (d || 1), p, k); } for (const [ax, az, bx, bz, R, k] of solids.seg) { const ex = bx - ax, ez = bz - az, t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez), 0, 1), dx = px - ax - ex * t, dz = pz - az - ez * t, d = Math.hypot(dx, dz), p = R + r - d; if (p > 0) out(dx / (d || 1), dz / (d || 1), p, k); }
      const sh = shore(px, pz); if (sh < 1.1) { const e = .3, nx = shore(px + e, pz) - sh, nz = shore(px, pz + e) - sh, l = Math.hypot(nx, nz) || 1; out(nx / l, nz / l, Math.min(.2, 1.1 - sh), 'soft'); } }
    void ox; void oz; if (hard > .25) { this.hit = { n: this.hit.n + 1, kind, hard }; if (kind !== 'soft') { this.pitch.v += hard * .5; this.height.v += hard * .12; } }
  }
  get tilt() { return { s: Math.sin(this.h), c: Math.cos(this.h) }; }
}
export const shutUp = [height, lerp];
export const clampN = clamp;
