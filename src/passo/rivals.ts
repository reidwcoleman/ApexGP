import * as THREE from 'three';
import type { Path } from './path';
import type { CarMesh } from './carmesh';
import type { World } from './world';
import { crash, type CarSim, type Input } from './sim';
import { ROAD_W } from './world';

/** other drivers: they hold a line, brake for corners, look for a way past, and lean when leaned on */
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export interface Body2 { x: number; z: number; yaw: number; hl: number; hw: number }
export function contact(a: Body2, b: Body2): { nx: number; nz: number; pen: number; px: number; pz: number } | null {
  let best = 1e9, nx = 0, nz = 0; const dx = a.x - b.x, dz = a.z - b.z; const ax = [Math.sin(a.yaw), Math.cos(a.yaw)], bx = [Math.sin(b.yaw), Math.cos(b.yaw)]; const R = (o: Body2, f: number[], x: number, z: number) => o.hl * Math.abs(f[0] * x + f[1] * z) + o.hw * Math.abs(-f[1] * x + f[0] * z);
  for (const [x, z] of [[ax[0], ax[1]], [-ax[1], ax[0]], [bx[0], bx[1]], [-bx[1], bx[0]]]) { const s = dx * x + dz * z, p = R(a, ax, x, z) + R(b, bx, x, z) - Math.abs(s); if (p <= 0) return null; if (p < best) { best = p; const g = s < 0 ? -1 : 1; nx = x * g; nz = z * g; } }
  // the corner of one nearest the other
  let px = 0, pz = 0, c = 0; for (const [o, f, q] of [[a, ax, b], [b, bx, a]] as const) for (const u of [-1, 1]) for (const v of [-1, 1]) { const x = o.x + f[0] * o.hl * u - f[1] * o.hw * v, z = o.z + f[1] * o.hl * u + f[0] * o.hw * v; const g = q === b ? bx : ax, rx = x - q.x, rz = z - q.z; if (Math.abs(rx * g[0] + rz * g[1]) < q.hl + .1 && Math.abs(-rx * g[1] + rz * g[0]) < q.hw + .1) { px += x; pz += z; c++; } } if (!c) { px = (a.x + b.x) / 2; pz = (a.z + b.z) / 2; c = 1; } return { nx, nz, pen: best, px: px / c, pz: pz / c };
}
export class Rival {
  s = 0; d = 0; v = 0; dv = 0; yaw = 0; x = 0; y = 0; z = 0; brake = false; spin = [0, 0]; steer = 0; lap = 0; done = 0; prog = 0; pass = 0; passT = 0; wob = 0; wobV = 0; pitch = 0; roll = 0; ax = 0; matrix; half = new THREE.Vector3(1.05, .72, 2.4); alive = true; yaw0 = 0; vx = 0; vz = 0; horn = 0; near = 1e9; far = false;
  constructor(public mesh: CarMesh, public path: Path, public name: string, public skill: number, public power: number, public cruise = 0) { this.matrix = mesh.matrix; this.half.z = mesh.info.L / 2 + .08; }
  real = false;
  get body(): Body2 { return { x: this.x, z: this.z, yaw: this.yaw, hl: this.mesh.info.L / 2, hw: .92 }; }
  step(dt: number, w: World, all: Rival[], pl: { s: number; d: number; v: number } | null, go: boolean, boost: number) {
    const p = this.path, la = 6 + this.v * .5; let vt = Math.min(p.samp(p.vmax, this.s + this.v * .12) * Math.sqrt(this.skill) * boost, 84 * boost), dt0 = 0; if (this.cruise) vt = Math.min(vt * .72, this.cruise); if (!go) vt = 0;
    let want = this.cruise ? 2.55 : p.samp(p.line, this.s + la * .6) * (.86 + this.skill * .1) + this.pass; this.passT -= dt; let gap = 1e9, gv = 0, gd = 0; const look = (s: number, d: number, v: number) => { let g = s - this.s; if (p.closed) g = ((g % p.len) + p.len * 1.5) % p.len - p.len / 2; if (g > 0 && g < 12 + this.v * .9 && Math.abs(d - this.d) < 2.15 && g < gap) { gap = g; gv = v; gd = d; } return g; };
    for (const o of all) if (o !== this && o.alive && o.path === p) look(o.s, o.d, o.v); if (pl) look(pl.s, pl.d, pl.v);
    if (gap < 1e8) { const free = gap - 5.4; if (!this.cruise && gv < vt - .5 && this.passT <= 0) { const side = gd > .4 ? -1 : gd < -.4 ? 1 : (p.samp(p.k, this.s + 60) > 0 ? 1 : -1); this.pass = clamp(gd + side * 2.7 - (want - this.pass), -5, 5); this.passT = 1.6; } if (Math.abs(gd - this.d) < 1.95) vt = Math.min(vt, Math.max(0, gv + free * .85)); } else if (this.passT <= 0) this.pass *= Math.exp(-dt * 1.2);
    want = clamp(want, -4.35, 4.35); const mx = 1.2 + this.v * .085; dt0 = clamp((want - this.d) * 1.15, -mx, mx); this.dv += (dt0 - this.dv) * Math.min(1, dt * 3.4); this.d += this.dv * dt; if (Math.abs(this.d) > ROAD_W - .75) { this.d = Math.sign(this.d) * (ROAD_W - .75); this.dv *= -.2; }
    const amax = Math.min(8.6, this.power / Math.max(8, this.v)) - .00042 * this.v * this.v; const a = this.v < vt ? Math.min(amax * (this.cruise ? .4 : 1), (vt - this.v) * 5) : Math.max(-10.5, (vt - this.v) * 4.5); this.v = Math.max(0, this.v + a * dt); this.ax += (a - this.ax) * Math.min(1, dt * 7); this.brake = a < -1.2; this.s += this.v * dt * (1 + this.d * p.samp(p.k, this.s)); this.prog += this.v * dt; if (p.closed && this.s >= p.len) { this.s -= p.len; this.lap++; }
    this.wobV += (-this.wob * 46 - this.wobV * 6.5) * dt; this.wob += this.wobV * dt; const q = p.at(this.s, this.d), ox = this.x, oz = this.z; this.x = q.x; this.z = q.z; const h = w.height(q.x, q.z); this.y = h; const base = Math.atan2(q.tx, q.tz) - Math.atan2(this.dv, Math.max(6, this.v)); const lat = q.k * this.v * this.v; this.yaw = base - clamp(lat * .0045, -.06, .06) + this.wob; if (dt > 0) { this.vx = (this.x - ox) / dt; this.vz = (this.z - oz) / dt; }
    this.steer += (clamp(q.k * 2.7 * (1 + this.v * .01), -.5, .5) + this.dv * .02 - this.steer) * Math.min(1, dt * 8); this.roll += (clamp(-lat * .0036, -.05, .05) - this.roll) * Math.min(1, dt * 6); this.pitch += (clamp(-this.ax * .0026, -.03, .03) - this.pitch) * Math.min(1, dt * 6); this.spin[0] += this.v / .35 * dt; this.spin[1] = this.spin[0];
  }
  /** the wheels stay on the road while the body leans over them */
  private drop() { const f = this.mesh.info, o: number[] = []; for (const a of [0, 1]) for (const g of [1, -1]) o.push(clamp(-this.roll * g * f.track[a] + this.pitch * (f.ax + (a ? -1 : 1) * f.wb / 2), -.06, .06)); return o; }
  private up = new THREE.Vector3(); private f = new THREE.Vector3(); private l = new THREE.Vector3(); private e = new THREE.Matrix4(); private eu = new THREE.Euler();
  protected stand(w: World): [number[], number[]] { const e = .9, hx = (w.height(this.x + e, this.z) - w.height(this.x - e, this.z)) / (2 * e), hz = (w.height(this.x, this.z + e) - w.height(this.x, this.z - e)) / (2 * e); this.up.set(-hx, 1, -hz).normalize(); this.f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.f.addScaledVector(this.up, -this.f.dot(this.up)).normalize(); this.l.crossVectors(this.up, this.f); this.matrix.makeBasis(this.l, this.up, this.f); this.matrix.multiply(this.e.makeRotationFromEuler(this.eu.set(this.pitch, 0, this.roll))); this.matrix.setPosition(this.x, this.y + .015, this.z); return [this.spin, this.drop()]; }
  pose(w: World, cam: THREE.Vector3, night: number) {
const [spin, drop] = this.stand(w);
    const u = this.mesh.u, i = this.path.ix(this.s); (u.uRoad.value as THREE.Vector4).set(this.path.rs[i], this.d * this.path.rd[i], this.f.x, this.f.z); (u.uState.value as THREE.Vector4).set(this.brake ? 1 : 0, 1, night, 0); u.uCan.value = w.wood(this.x + 14, this.z) * .5 + w.wood(this.x - 14, this.z) * .5; this.mesh.update(cam, this.steer, spin, drop, this.real && this.near < 26 ? 0 : 1); this.near = Math.hypot(this.x - cam.x, this.z - cam.z); const vis = this.alive && this.near < 620; this.mesh.group.visible = vis; this.mesh.caster.visible = vis && this.near < 85;
  }
  /** shoved by the player (or shoving them) */
  bump(sim: CarSim, pl: Body2) { const b = this.body; if (Math.abs(b.x - pl.x) > 6 || Math.abs(b.z - pl.z) > 6) return 0; const c = contact(pl, b); if (!c) return 0; const rv = (sim.vx - this.vx) * c.nx + (sim.vz - this.vz) * c.nz; sim.hitBy(c.nx, c.nz, c.pen * .6, rv, c.px, c.pz, .25, .5); const p = this.path.at(this.s, this.d), al = c.nx * p.tx + c.nz * p.tz, ac = c.nx * -p.tz + c.nz * p.tx; const j = Math.max(0, -rv) * .55; this.d -= ac * c.pen * .5; this.dv -= ac * j; this.v = Math.max(0, this.v - al * j); this.s -= al * c.pen * .4; const rx = c.px - this.x, rz = c.pz - this.z; this.wobV += clamp((rz * -c.nx - rx * -c.nz) * j * .5, -2.4, 2.4); return Math.max(.02, -rv / 10); }
}

/** a rival who really drives: the same car, tyres and road as the player's, with someone else's hands on the wheel */
export class Racer extends Rival {
  private stuck = 0; private mood = 0; private mt = 0; inp: Input = { throttle: 0, brake: 0, steer: 0, hand: 0 }; lost = 0;
  constructor(mesh: CarMesh, path: Path, name: string, skill: number, public sim: CarSim) { super(mesh, path, name, skill, 0); sim.assist = 1; }
  /** onto the road at s, d */
  set(s: number, d: number, v = 0) { const q = this.path.at(s, d); this.sim.place(q.x, q.z, Math.atan2(q.tx, q.tz), v); this.s = s; this.d = d; this.dv = 0; this.v = v; this.x = q.x; this.z = q.z; this.y = this.sim.y; this.yaw = this.sim.yaw; }
  override step(dt: number, w: World, all: Rival[], pl: { s: number; d: number; v: number } | null, go: boolean, boost: number) {
    const p = this.path, c = this.sim, half = ROAD_W - 1.15; const f = p.find(c.x, c.z, this.s); let ds = f.s - this.s; if (p.closed) ds = ((ds % p.len) + p.len * 1.5) % p.len - p.len / 2; if (Math.abs(ds) < 60) { this.prog += ds; if (p.closed && f.s < this.s - p.len / 2) this.lap++; else if (p.closed && f.s > this.s + p.len / 2) this.lap--; } this.s = f.s; this.d = f.d; this.v = c.v;
    // nobody drives quite the same twice
    this.mt -= dt; if (this.mt < 0) { this.mt = 2 + Math.random() * 4; this.mood = (Math.random() - .5) * .05 * (1.3 - this.skill); }
    const v = Math.max(0, c.speed), la = 7 + v * .62, ln = p.samp(p.line, this.s + la); let want = ln * .92 + this.pass; const pace = Math.sqrt(this.skill) * boost * (1 + this.mood) * (c.spec.grip / 1.2) ** .32 * (1 - .12 * c.wet); let vt = p.samp(p.vmax, this.s + v * .34) * pace;
    // who is ahead, and is there a way past
    this.passT -= dt; let gap = 1e9, gv = 0, gd = 0, left = false, right = false; const look = (s: number, d: number, sp: number) => { let g = s - this.s; if (p.closed) g = ((g % p.len) + p.len * 1.5) % p.len - p.len / 2; if (Math.abs(g) < 6.5 && Math.abs(d - this.d) < 4) { if (d < this.d) left = true; else right = true; } if (g > 0 && g < 10 + v * .8 && Math.abs(d - this.d) < 2.3 && g < gap) { gap = g; gv = sp; gd = d; } }; for (const o of all) if ((o as Rival) !== this && o.alive && o.path === p) look(o.s, o.d, o.v); if (pl) look(pl.s, pl.d, pl.v);
    if (gap < 1e8) { const free = gap - 5.6; if (gv < vt - .4 && this.passT <= 0) { const bend = p.samp(p.k, this.s + 40 + v), sd = gd > half - 2.6 ? -1 : gd < -half + 2.6 ? 1 : Math.abs(bend) > .002 ? Math.sign(bend) : gd > this.d ? -1 : 1; this.pass = clamp(gd + sd * 2.75, -half, half) - ln * .92; this.passT = 2.2; } if (Math.abs(gd - this.d) < 1.95) vt = Math.min(vt, Math.max(0, gv + Math.max(-4, free) * .8)); } else if (this.passT <= 0) this.pass *= Math.exp(-dt * .9);
    want = clamp(want, -half, half); if (left && want < this.d) want = Math.max(want, this.d - .15); if (right && want > this.d) want = Math.min(want, this.d + .15);
    const q = p.at(this.s + la, want), e0 = Math.atan2(q.x - c.x, q.z - c.z) - c.yaw, e = -Math.atan2(Math.sin(e0), Math.cos(e0)); const I = this.inp; I.steer = clamp(2 * Math.sin(e) / la * v * v / (c.spec.grip * 8) * .8 + e * (1 + 1.4 * clamp(1 - v / 12, 0, 1)), -1, 1); I.throttle = go ? clamp((vt - v) * .5, 0, 1) : 0; I.brake = !go ? 1 : v > vt + .8 ? clamp((v - vt) * .24, 0, 1) : 0; I.reverse = false;
    /* running wide of the line on the outside of a bend: breathe off until the nose comes back */ { const kn = p.samp(p.k, this.s + 4 + v * .15), out = Math.abs(kn) > .0025 ? (this.d - p.samp(p.line, this.s) * .92 - this.pass) * -Math.sign(kn) : 0, edge = Math.abs(this.d) - (ROAD_W - .9), wide = Math.max(out - 1.1, edge > 0 && this.d * -Math.sign(kn) > 0 ? edge + .4 : 0); if (wide > 0 && v > 9) { I.throttle = Math.min(I.throttle, clamp(1 - wide * .75, .05, 1)); if (wide > 1.6 && I.brake < .2 && v > vt * .9) I.brake = .2; } }
    // off the road, or facing a wall: back out, or be put back
    this.stuck = go && c.speed < 2.2 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.3 && this.stuck < 3) { I.throttle = 0; I.brake = 1; I.reverse = true; I.steer = -I.steer; } this.lost = go && (Math.abs(f.d) > ROAD_W + 14 || c.flipped > .8) ? this.lost + dt : 0; if (this.stuck > 5 || this.lost > 2.5) { this.set(this.s, clamp(this.d, -half, half), 12); this.stuck = this.lost = 0; }
    { const n = Math.max(1, Math.round(dt * 120)), h = dt / n; for (let k = 0; k < n && dt > 0; k++) c.step(h, I); }
    this.x = c.x; this.y = c.y; this.z = c.z; this.vx = c.vx; this.vz = c.vz; this.yaw = c.yaw; this.steer = c.steer; this.brake = c.brk > .06; this.v = c.v;
  }
  override real = true;
  protected override stand(_w: World): [number[], number[]] { const c = this.sim, m = this.matrix.elements; m[0] = c.L[0]; m[1] = c.L[1]; m[2] = c.L[2]; m[4] = c.U[0]; m[5] = c.U[1]; m[6] = c.U[2]; m[8] = c.F[0]; m[9] = c.F[1]; m[10] = c.F[2]; m[12] = c.x; m[13] = c.y + .015; m[14] = c.z; return [c.spin, c.drop]; }
  override bump(sim: CarSim, pl: Body2) { return this.meet(sim, pl); }
  /** touch another car that is really driven */
  meet(o: CarSim, ob: Body2) { const b = this.body; if (Math.abs(b.x - ob.x) > 6 || Math.abs(b.z - ob.z) > 6 || Math.abs(this.y - o.y) > 1.6) return 0; const c = contact(ob, b); if (!c) return 0; const v = crash(o, this.sim, c.nx, c.nz, c.pen, c.px, c.pz); return Math.max(.02, v / 10); }
}
/** the hole a car leaves in the air: how much of it reaches the one behind */
export function wake(me: CarSim, others: CarSim[]) { let t = 0; const s = Math.sin(me.yaw), c = Math.cos(me.yaw); for (const o of others) { if (o === me || o.speed < 22) continue; const dx = o.x - me.x, dz = o.z - me.z, al = dx * s + dz * c, ac = Math.abs(-dx * c + dz * s); if (al < 3 || al > 42) continue; t = Math.max(t, (1 - ac / (1.5 + al * .05)) * Math.min(1, (o.speed - 22) / 20) * (1 - Math.max(0, al - 12) / 30)); } return Math.max(0, t); }
