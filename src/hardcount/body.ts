import { clamp, lerp, smooth, qaxis, qexp, qfrom, qimul, qmix, qmul, qnorm, qrot, wrap, type A } from './m.ts';
import { Anim, B, NB, PAR, fk, kid, type Motion } from './motion.ts';
import type { Rag } from './ragdoll.ts';
/**
 * An athlete. On his feet he's a mass that can only do what legs and cleats allow: push falls off toward top speed the way a sprinter's
 * does, and braking, cutting and driving all share the same grip on the grass. His limbs come from the captures, with his hands, head and
 * lean laid over them.
 */
export interface Build { h: number; m: number; spd: number; acc: number; agi: number; str: number; skin: number }
export type Mode = 'up' | 'hit' | 'rise';
const tq = new Float32Array(NB * 4), th3 = new Float32Array(3); const an_root = (b: Body) => b.root && !!b.an.clip;
/** where a captured action goes: the root's path from its start, and where the right foot is at the moment that matters */
export function clipWay(mo: Motion, name: string, sc: number) { const c = mo.act[name], q = new Float32Array(NB * 4), h = new Float32Array(3), P = new Float32Array(NB * 3), G = new Float32Array(NB * 4); let x = 0, z = 0, y = 0; for (let f = c.a; f < c.a + (c.go ?? c.l - 1); f++) { y += mo.vel[f * 3 + 2] / 30; const a = mo.vel[f * 3] * sc / 30, b = mo.vel[f * 3 + 1] * sc / 30; x += a * Math.cos(y) + b * Math.sin(y); z += -a * Math.sin(y) + b * Math.cos(y); } mo.sample(c.a + (c.go ?? 0), 0, q, h); fk(mo.off, q, x, z, y, h, sc, P, G); return { x, z, yaw: y, fx: P[B.toeR * 3], fz: P[B.toeR * 3 + 2], t: (c.go ?? 0) / 30 }; }
const I4 = [0, 0, 0, 1], t = new Float64Array(8), u = new Float64Array(3), qA = new Float64Array(4), qB_ = new Float64Array(4), qC = new Float64Array(4);
export function basis(o: A, i: number, xx: number, xy: number, xz: number, yx: number, yy: number, yz: number) {
  // columns x, y, z = x cross y
  const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx, tr = xx + yy + zz; let x, y, z, w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (yz - zy) / s; y = (zx - xz) / s; z = (xy - yx) / s; } else if (xx > yy && xx > zz) { const s = Math.sqrt(1 + xx - yy - zz) * 2; w = (yz - zy) / s; x = s / 4; y = (yx + xy) / s; z = (zx + xz) / s; } else if (yy > zz) { const s = Math.sqrt(1 + yy - xx - zz) * 2; w = (zx - xz) / s; x = (yx + xy) / s; y = s / 4; z = (zy + yz) / s; } else { const s = Math.sqrt(1 + zz - xx - yy) * 2; w = (xy - yx) / s; x = (zx + xz) / s; y = (zy + yz) / s; z = s / 4; }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w; qnorm(o, i);
}
/** bend a limb of two bones so its end reaches a place; `pole` is where the middle joint should point */
export function limb(off: Float32Array, lq: A, P: Float32Array, G: Float32Array, sc: number, a: number, arm: number, tx: number, ty: number, tz: number, px: number, py: number, pz: number, w: number) {
  const b = a + 1, c = a + 2, A3 = a * 3, l1 = Math.hypot(off[b * 3], off[b * 3 + 1], off[b * 3 + 2]) * sc, l2 = Math.hypot(off[c * 3], off[c * 3 + 1], off[c * 3 + 2]) * sc; let dx = tx - P[A3], dy = ty - P[A3 + 1], dz = tz - P[A3 + 2], d = Math.hypot(dx, dy, dz) || 1e-4; dx /= d; dy /= d; dz /= d; d = clamp(d, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
  const k = px * dx + py * dy + pz * dz; let ex = px - k * dx, ey = py - k * dy, ez = pz - k * dz; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el; const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const d1x = dx * ca + ex * sa, d1y = dy * ca + ey * sa, d1z = dz * ca + ez * sa, kx = d1x * l1, ky = d1y * l1, kz = d1z * l1; let d2x = dx * d - kx, d2y = dy * d - ky, d2z = dz * d - kz; const l = Math.hypot(d2x, d2y, d2z) || 1; d2x /= l; d2y /= l; d2z /= l;
  const hx = ey * dz - ez * dy, hy = ez * dx - ex * dz, hz = ex * dy - ey * dx; // hinge
  const put = (i: number, x: number, y: number, z: number) => { if (arm === 0) basis(qA, 0, hx, hy, hz, -x, -y, -z); else basis(qA, 0, x * arm, y * arm, z * arm, -hx * arm, -hy * arm, -hz * arm); if (w >= 0.999) for (let q = 0; q < 4; q++) G[i * 4 + q] = qA[q]; else qmix(G, i * 4, G, i * 4, qA, 0, w); };
  const keep = arm === 0 ? [G[c * 4], G[c * 4 + 1], G[c * 4 + 2], G[c * 4 + 3]] : null; put(a, d1x, d1y, d1z); put(b, d2x, d2y, d2z);
  for (const i of [b, c]) { qrot(u, 0, G, PAR[i] * 4, off[i * 3] * sc, off[i * 3 + 1] * sc, off[i * 3 + 2] * sc); for (let q = 0; q < 3; q++) P[i * 3 + q] = P[PAR[i] * 3 + q] + u[q]; }
  if (keep) { for (let q = 0; q < 4; q++) G[c * 4 + q] = keep[q]; } else qmul(G, c * 4, G, b * 4, lq, c * 4); kid(off, lq, c + 1, sc, P, G);
}
export interface Stance { q: Float32Array; hip: Float32Array }
interface Spec { y: number; z: number; pitch: number; spine: number; neck: number; fl: number[]; fr: number[]; hl: number[]; hr: number[]; roll?: number; twist?: number }
/** a set position worked out from where the hips, feet and hands go */
export function stance(off: Float32Array, s: Spec): Stance {
  const lq = new Float32Array(NB * 4), P = new Float32Array(NB * 3), G = new Float32Array(NB * 4), hip = new Float32Array([0, s.y, s.z]); for (let i = 0; i < NB; i++) lq[i * 4 + 3] = 1; qaxis(t, 0, 1, 0, 0, s.pitch); qaxis(t, 4, 0, 1, 0, s.twist ?? 0); qmul(lq, 0, t, 0, t, 4); for (const b of [B.spine1, B.spine2, B.chest]) qaxis(lq, b * 4, 1, 0, 0, s.spine / 3); for (const b of [B.neck, B.head]) qaxis(lq, b * 4, 1, 0, 0, s.neck / 2);
  fk(off, lq, 0, 0, 0, hip, 1, P, G);
  [[B.thighL, s.fl, 1], [B.thighR, s.fr, -1]].forEach(([b, f, sd]) => { const e = f as number[], bb = b as number; qaxis(G, (bb + 2) * 4, 0, 1, 0, (sd as number) * 0.18); if (e[2]) { qaxis(t, 0, 1, 0, 0, e[2]); qmul(G, (bb + 2) * 4, G, (bb + 2) * 4, t, 0); } limb(off, lq, P, G, 1, bb, 0, e[0], 0.086 + (e[2] ? 0.09 : 0), e[1], (sd as number) * 0.25, 0.1, 1, 1); });
  limb(off, lq, P, G, 1, B.uarmL, 1, s.hl[0], s.hl[1], s.hl[2], 0.6, -0.5, -0.5, 1); limb(off, lq, P, G, 1, B.uarmR, -1, s.hr[0], s.hr[1], s.hr[2], -0.6, -0.5, -0.5, 1);
  return { q: unfk(G, 0), hip };
}
/** local turns from world ones */
export function unfk(G: A, yaw: number, o = new Float32Array(NB * 4)) { qaxis(t, 0, 0, 1, 0, yaw); qimul(o, 0, t, 0, G, 0); for (let i = 1; i < NB; i++) qimul(o, i * 4, G, PAR[i] * 4, G, i * 4); return o; }
export function stances(off: Float32Array): Record<string, Stance> {
  return {
    three: stance(off, { y: 0.66, z: -0.32, pitch: 1.05, spine: 0.3, neck: -0.95, fl: [0.26, -0.18, 0], fr: [-0.27, -0.46, 0.5], hl: [0.26, 0.5, 0.12], hr: [-0.13, 0.07, 0.44] }),
    two: stance(off, { y: 0.71, z: -0.16, pitch: 0.55, spine: 0.25, neck: -0.65, fl: [0.31, 0.06, 0], fr: [-0.33, -0.16, 0], hl: [0.27, 0.56, 0.33], hr: [-0.27, 0.56, 0.3] }),
    center: stance(off, { y: 0.68, z: -0.34, pitch: 1.0, spine: 0.35, neck: -0.9, fl: [0.31, -0.24, 0], fr: [-0.31, -0.24, 0], hl: [0.24, 0.52, 0.05], hr: [-0.02, 0.17, 0.4] }),
    gun: stance(off, { y: 0.875, z: -0.05, pitch: 0.22, spine: 0.15, neck: -0.25, fl: [0.2, 0.1, 0], fr: [-0.2, -0.1, 0], hl: [0.1, 0.98, 0.42], hr: [-0.1, 0.98, 0.42] }),
    split: stance(off, { y: 0.84, z: -0.02, pitch: 0.38, spine: 0.25, neck: -0.5, fl: [0.11, 0.34, 0], fr: [-0.12, -0.36, 0.55], hl: [0.27, 0.78, 0.22], hr: [-0.26, 0.86, 0.26], twist: -0.1 }),
    back: stance(off, { y: 0.76, z: -0.14, pitch: 0.55, spine: 0.3, neck: -0.65, fl: [0.23, 0.04, 0], fr: [-0.23, 0.0, 0], hl: [0.24, 0.62, 0.17], hr: [-0.24, 0.62, 0.13] }),
    holder: stance(off, { y: 0.4, z: -0.12, pitch: 0.35, spine: 0.4, neck: -0.2, fl: [0.16, 0.32, 0], fr: [-0.14, -0.4, 0.9], hl: [0.12, 0.33, 0.52], hr: [-0.08, 0.3, 0.5] }),
  };
}
export class Body {
  id: number; b: Build; sc: number; mo: Motion; an: Anim; rag!: Rag;
  x = 0; z = 0; vx = 0; vz = 0; yaw = 0; yawV = 0; mode: Mode = 'up'; ax = 0; az = 0;
  /** what he's trying to do: a velocity, a way to face (null: the way he runs), how low, and how much of his legs he gives it */
  wx = 0; wz = 0; face: number | null = null; crouch = 0.93; crouchW = 0.12; effort = 1; tired = 0; slow = 0; grip = 1;
  P = new Float32Array(NB * 3); G = new Float32Array(NB * 4); pP = new Float32Array(NB * 3); pG = new Float32Array(NB * 4); lq = new Float32Array(NB * 4);
  // laid over the captures
  carry = 0; carryW = 0; spine = 0; spineW = 0; side = 0; sideW = 0; look: number[] | null = null; lookY = 0; lookP = 0; hl = [0, 0, 0]; hr = [0, 0, 0]; hlT = 0; hrT = 0; hlW = 0; hrW = 0; elbow = 0; leanX = 0; leanZ = 0; hop = 0; hopV = 0; fist = 0.4; lock = [0, 0, 0, 0, 0, 0]; lk = [0, 0]; dirty = 0; hipDrop = 0;
  /** locked up with somebody: the feet keep working though he's hardly moving */
  churn = 0; /** and the way he leans into him */ brace = [0, 0];
  /** a captured action for the upper body only (a throw on the move), and its own turning */
  over: { a: number; f: number; end: number; rate: number; w: number; go: number; done: boolean; yaw: number; /** he may face where he likes meanwhile */ free?: boolean; mir?: number; /** 1: his feet do the throw too, not only his arms */ all?: number } | null = null; spin = 0; spinD = 1; root = false;
  /** knocked: the trunk rocks and comes back like something with weight on a spring */
  jx = 0; jz = 0; jvx = 0; jvz = 0; jolt(x: number, z: number) { this.jvx = clamp(this.jvx + x, -3.2, 3.2); this.jvz = clamp(this.jvz + z, -3.2, 3.2); }
  private pa = { x: [0, 0, 0], z: [0, 0, 0], a: [0, 0, 0], vx: 0, vz: 0 };
  constructor(id: number, b: Build, mo: Motion) { this.id = id; this.b = b; this.sc = b.h / 1.86; this.mo = mo; this.an = new Anim(mo); this.an.until = (id % 7) * 0.016; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  put(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vz = this.yawV = 0; this.wx = this.wz = 0; this.lk[0] = this.lk[1] = 0; this.leanX = this.leanZ = 0; }
  /** the change of speed his legs can make in dt toward a wanted velocity; returned in place */
  static push(b: Build, v: number[], wx: number, wz: number, effort: number, grip: number, tired: number, dt: number) {
    const s = Math.hypot(v[0], v[1]), top = b.spd * (1 - 0.13 * tired), w = Math.hypot(wx, wz); if (w > top) { wx *= top / w; wz *= top / w; } const fx = s > 0.3 ? v[0] / s : w > 0.1 ? wx / w : 0, fz = s > 0.3 ? v[1] / s : w > 0.1 ? wz / w : 1; const dx = wx - v[0], dz = wz - v[1]; let f = dx * fx + dz * fz, l = dx * fz - dz * fx;
    const go = b.acc * (1 - 0.2 * tired) * effort * Math.max(0.05, 1 - s / (top * 1.06)), stop = 8.6 * (0.8 + 0.2 * b.agi) * grip, cut = 8.8 * b.agi * grip * (s < 2 ? 1.2 : 1); f = clamp(f, -stop * dt, go * dt); l = clamp(l, -cut * dt, cut * dt); const e = Math.hypot(f / (stop * dt), l / (cut * dt)); if (e > 1 && f < 0) { f /= e; l /= e; }
    // turning costs speed: grip spent sideways isn't there to drive
    if (f > 0) f *= 1 - 0.75 * Math.min(1, Math.abs(l) / (cut * dt)) ** 2; v[0] += fx * f + fz * l; v[1] += fz * f - fx * l;
  }
  move(dt: number) {
    const v = [this.vx, this.vz]; let e = this.effort; if (this.slow > 0) { this.slow -= dt; e *= 0.35; } Body.push(this.b, v, this.wx, this.wz, e, this.grip, this.tired, dt); this.ax = lerp(this.ax, (v[0] - this.vx) / dt, 0.2); this.az = lerp(this.az, (v[1] - this.vz) / dt, 0.2); this.vx = v[0]; this.vz = v[1]; this.x += this.vx * dt; this.z += this.vz * dt;
    const s = this.speed; this.tired = clamp(this.tired + dt * (s > 6.2 ? 0.045 : s > 4 ? 0.012 : -0.03), 0, 1);
  }
  private heading(vx: number, vz: number) { const s = Math.hypot(vx, vz); return this.face !== null ? this.face : s > 0.7 ? Math.atan2(vx, vz) : this.yaw; }
  /** turn, move the limbs, lay everything over; bones come out in P and G */
  /** throw something: the upper body does the captured throw while the legs do as they like; `yaw` is where it goes */
  toss(yaw: number, rate = 1, from = 0) { const c = this.mo.act.pass; this.over = { a: c.a, f: c.a + from, end: c.a + c.l - 1, rate, w: 0, go: c.a + c.go!, done: false, yaw, all: this.speed < 2.6 && this.mode === 'up' ? 1 : 0 }; }
  animate(dt: number, rx = this.x, rz = this.z, vx = this.vx, vz = this.vz) {
    const ov = this.over; let turn = 0; if (ov) { ov.f += dt * 30 * ov.rate; ov.w = Math.min(1, ov.w + dt * 9); if (ov.f >= ov.end) this.over = null; else { const vel = this.mo.vel; for (let f = Math.floor(ov.f); f < ov.go; f++) turn -= vel[f * 3 + 2] / 30; if (!ov.free) this.face = ov.yaw + turn * 0.8; if (ov.all && this.mode === 'up') { /* the step into it carries him */ const v = this.mo.vel[Math.floor(ov.f) * 3 + 1] * ov.rate * this.sc * ov.w; this.vx = this.wx = Math.sin(this.yaw) * v; this.vz = this.wz = Math.cos(this.yaw) * v; } } }
    if (this.spin > 0) { this.spin -= dt; this.face = null; }
    const tgt = this.heading(vx, vz), d = wrap(tgt - this.yaw), k = this.mode === 'hit' ? 5 : ov ? 16 : 11; this.yawV = clamp(d * k, -9, 9) * 0.5 + this.yawV * 0.5; const dy = Math.abs(this.yawV * dt) > Math.abs(d) ? d : this.yawV * dt; this.yaw = wrap(this.yaw + dy); if (this.spin > 0) this.yaw = wrap(this.yaw + this.spinD * dt * 13.5 * smooth(0, 0.12, this.spin)); if (an_root(this)) { const f = Math.floor(this.an.f) * 3, v = this.mo.vel, sg = this.an.mir ? -1 : 1, r = this.an.clipRate; this.yaw = wrap(this.yaw + v[f + 2] * sg * r * dt); const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw), a = v[f] * sg * r * this.sc, b = v[f + 1] * r * this.sc; this.x += (a * cs + b * sn) * dt; this.z += (-a * sn + b * cs) * dt; }
    { const an = this.an, d = this.mo.act.drive; if (d) { if (this.churn > 0.6 && this.mode === 'up') { if (!an.clip && !an.stance) an.play('drive', 1, this.id & 1, this.id % 14); if (an.clip === d) an.clipRate = 0.95 + 0.3 * Math.min(4, Math.hypot(vx, vz)); } else if (an.clip === d) an.stop(); } }
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), an = this.an, p = this.pa, sc = this.sc; let path = null;
    if (!an.clip && !an.stance) {
      // what comes next, in his own frame, in a body the captures' size
      const v = [vx, vz]; let x = 0, z = 0, at = 0, y = this.yaw; const H = [0.2, 0.4, 0.667]; for (let i = 0; i < 3; i++) { while (at < H[i] - 1e-3) { const h = 0.0667; Body.push(this.b, v, this.wx, this.wz, this.effort, this.grip, this.tired, h); x += v[0] * h; z += v[1] * h; at += h; const hd = this.heading(v[0], v[1]); y += clamp(wrap(hd - y), -9 * h, 9 * h) * 0.75; } p.x[i] = (x * c - z * s) / sc; p.z[i] = (x * s + z * c) / sc; p.a[i] = wrap(y - this.yaw); }
      p.vx = (vx * c - vz * s) / sc; p.vz = (vx * s + vz * c) / sc; if (this.churn > 0.01) { const w = Math.hypot(this.wx, this.wz) || 1, k = this.churn * Math.min(1, w) * 1.5 / w, ux = ((this.wx * c - this.wz * s) * k) / sc, uz = ((this.wx * s + this.wz * c) * k) / sc; for (let i = 0; i < 3; i++) { p.x[i] = ux * H[i]; p.z[i] = uz * H[i]; p.a[i] = 0; } p.vx = ux; p.vz = uz; } path = p; an.hipY = this.crouch; an.short = this.mode === 'hit'; an.hipW = Math.max(this.crouchW, this.crouch > 0.9 ? 0.6 * smooth(3.1, 2.3, Math.hypot(vx, vz)) : 0); /* a slow jog is upright */
    }
    an.step(dt, path); this.lq.set(an.q); const lq = this.lq; if (this.over) { const o = this.over, w = o.w * clamp((o.end - o.f) / 6, 0, 1); this.mo.sample(o.f, o.mir ?? 0, tq, th3); if (o.all) { for (let b = 0; b < NB; b++) qmix(lq, b * 4, lq, b * 4, tq, b * 4, w); for (let k = 0; k < 3; k++) an.hip[k] += (th3[k] - an.hip[k]) * w; if (w > 0.5) an.feet = this.mo.feet[Math.floor(o.f)]; }
      else { /* on the move his hips go with his legs, so his back takes the turn */ if (o.all !== undefined) { const y = 2 * Math.atan2(tq[1], tq[3]); qaxis(t, 0, 0, 1, 0, clamp(y * 0.7, -0.85, 0.5)); qmul(t, 4, t, 0, tq, 4); for (let i = 0; i < 4; i++) tq[4 + i] = t[4 + i]; } for (let b = 1; b < 16; b++) qmix(lq, b * 4, lq, b * 4, tq, b * 4, w); } } this.pP.set(this.P); this.pG.set(this.G);
    this.spineW += (this.spine - this.spineW) * Math.min(1, dt * 9); this.sideW += (this.side - this.sideW) * Math.min(1, dt * 9);
    if (Math.abs(this.spineW) > 0.01 || Math.abs(this.sideW) > 0.01) for (const b of [B.spine1, B.spine2, B.chest]) { qexp(t, 0, this.spineW / 3, 0, this.sideW / 3); qmul(t, 4, t, 0, lq, b * 4); for (let i = 0; i < 4; i++) lq[b * 4 + i] = t[4 + i]; }
    if (Math.abs(this.spineW) > 0.05) { qexp(t, 0, -this.spineW * 0.7, 0, 0); qmul(t, 4, t, 0, lq, B.neck * 4); for (let i = 0; i < 4; i++) lq[B.neck * 4 + i] = t[4 + i]; }
    // head: turn toward what he's watching
    let ly = 0, lp = 0; if (this.look && this.P[1]) { const hx = this.look[0] - this.P[15], hy = this.look[1] - this.P[16], hz = this.look[2] - this.P[17]; ly = clamp(wrap(Math.atan2(hx, hz) - this.yaw), -1.25, 1.25); lp = clamp(-Math.atan2(hy, Math.hypot(hx, hz)), -0.8, 0.5); } this.lookY += (ly - this.lookY) * Math.min(1, dt * 8); this.lookP += (lp - this.lookP) * Math.min(1, dt * 8);
    if (this.hop > 0 || this.hopV > 0) { this.hop += this.hopV * dt; this.hopV -= 9.81 * dt; if (this.hop <= 0) { this.hop = 0; this.hopV = 0; } }
    this.hipDrop += ((an.clip || an.stance ? 0 : 0) - this.hipDrop) * dt; const hip = an.hip; fk(this.mo.off, lq, rx, rz, this.yaw, hip, sc, this.P, this.G);
    if (Math.abs(this.jx) + Math.abs(this.jz) + Math.abs(this.jvx) + Math.abs(this.jvz) > 0.01) { this.jvx += (-this.jx * 95 - this.jvx * 11) * dt; this.jvz += (-this.jz * 95 - this.jvz * 11) * dt; this.jx = clamp(this.jx + this.jvx * dt, -0.4, 0.4); this.jz = clamp(this.jz + this.jvz * dt, -0.4, 0.4); if (this.mode === 'up') this.rock(); }
    if (this.look || Math.abs(this.lookY) + Math.abs(this.lookP) > 0.02) this.headTo();
    // lean into the push
    const ch = this.churn, lx = lerp(clamp(this.ax * 0.045, -0.36, 0.36), this.brace[0], ch), lz = lerp(clamp(this.az * 0.045, -0.36, 0.36), this.brace[1], ch), free = (!an.clip || an.clip.loop) && !an.stance && this.mode === 'up' ? 1 : 0; this.leanX += (lx * free - this.leanX) * Math.min(1, dt * 7); this.leanZ += (lz * free - this.leanZ) * Math.min(1, dt * 7); if (Math.abs(this.leanX) + Math.abs(this.leanZ) > 0.01) this.tip(rx, rz);
    if (this.hop > 0) for (let i = 0; i < NB; i++) this.P[i * 3 + 1] += this.hop; if (this.mode === 'up') { this.plant(dt, rx, rz); this.settle(dt); } this.hands(dt); an.mark(this.P, rx, rz, this.yaw, sc, dt);
  }
  /** a last word on how he holds himself, before the hands go where they're wanted */
  protected settle(dt: number) { void dt; }
  private headTo() { // most of it from the skull, some from the neck, laid on in the world so the eyes stay level
    for (const [b, w] of [[B.neck, 0.4], [B.head, 0.6]]) { qexp(t, 0, 0, this.lookY * w, 0); const cy = Math.cos(this.yaw + this.lookY), sy = Math.sin(this.yaw + this.lookY); qexp(t, 4, cy * this.lookP * w, 0, -sy * this.lookP * w); qmul(qA, 0, t, 4, t, 0); if (b === B.head) { qmul(qB_, 0, this.G, B.neck * 4, this.lq, B.head * 4); qmul(this.G, B.head * 4, qA, 0, qB_, 0); } else { qmul(qB_, 0, qA, 0, this.G, b * 4); for (let i = 0; i < 4; i++) this.G[b * 4 + i] = qB_[i]; } if (b === B.neck) { qrot(u, 0, this.G, B.neck * 4, this.mo.off[15] * this.sc, this.mo.off[16] * this.sc, this.mo.off[17] * this.sc); for (let i = 0; i < 3; i++) this.P[15 + i] = this.P[12 + i] + u[i]; } }
  }
  /** bend the back by the knock: a third at each joint, legs left where they are, head last */
  private rock() { for (const [b, w] of [[B.spine1, 0.4], [B.spine2, 0.35], [B.chest, 0.35], [B.neck, -0.35]]) qexp(t, 0, this.jz * w, 0, -this.jx * w), qmul(qB_, 0, t, 0, this.G, b * 4), this.G.set(qB_, b * 4), kid2(this.mo.off, this.lq, b, this.sc, this.P, this.G); }
  private tip(rx: number, rz: number) { qexp(qA, 0, this.leanZ, 0, -this.leanX); for (let i = 0; i < NB; i++) { const o = i * 3; qrot(u, 0, qA, 0, this.P[o] - rx, this.P[o + 1], this.P[o + 2] - rz); this.P[o] = rx + u[0]; this.P[o + 1] = u[1]; this.P[o + 2] = rz + u[2]; qmul(qB_, 0, qA, 0, this.G, i * 4); for (let k = 0; k < 4; k++) this.G[i * 4 + k] = qB_[k]; } }
  /** a foot that's down stays where it landed; none goes through the grass */
  private plant(dt: number, rx: number, rz: number) {
    void rx; void rz; const c = Math.cos(this.yaw), s = Math.sin(this.yaw); let low = 9; for (const b of [B.footL, B.footR]) low = Math.min(low, this.P[b * 3 + 1] - 0.075 * this.sc, this.P[b * 3 + 4] - 0.012); if (this.hop <= 0 && low < 0) for (let i = 0; i < NB; i++) this.P[i * 3 + 1] -= low * 0.8;
    for (let k = 0; k < 2; k++) {
      const th = k ? B.thighR : B.thighL, f = th + 2, o = f * 3, L = k * 3, on = (this.an.feet >> k) & 1 && this.hop <= 0; const t0 = this.mo.own ? o + 3 : o; /* runners turn over the ball of the foot */ if (on && !this.lk[k]) { this.lock[L] = this.P[t0]; this.lock[L + 1] = this.P[t0 + 1]; this.lock[L + 2] = this.P[t0 + 2]; }
      const dx = this.lock[L] - this.P[t0], dz = this.lock[L + 2] - this.P[t0 + 2], far = Math.hypot(dx, dz); const w = on && far < 0.34 * this.sc ? 1 : 0; this.lk[k] = w ? Math.min(1, (this.lk[k] || 0.001) + dt * 14) : this.lk[k] > 0.02 ? this.lk[k] * Math.exp(-dt * 16) : 0; const g = this.lk[k];
      if (g > 0.02 && far < 0.7) { const m = g > 0.96 ? 1 : 0.93 * g; let y = this.P[o + 1]; const ty = this.P[o + 4]; if (ty < 0.012) y += 0.012 - ty; limb(this.mo.off, this.lq, this.P, this.G, this.sc, th, 0, this.P[o] + dx * m, y, this.P[o + 2] + dz * m, s + (k ? -c : c) * 0.12, 0.05, c + (k ? s : -s) * 0.12, 1); }
    }
  }
  /** hands to where they're wanted; the ball arm tucks it against the ribs */
  private hands(dt: number) {
    const r = Math.min(1, dt * 11); this.hlW += (this.hlT - this.hlW) * r; this.hrW += (this.hrT - this.hrW) * r; this.carryW += ((this.carry ? 1 : 0) - this.carryW) * r; const { P, G, sc } = this, C = B.chest * 4, off = this.mo.off;
    if (this.carryW > 0.02 && this.carry) { const L = this.carry > 0 ? 1 : -1, a = L > 0 ? B.uarmL : B.uarmR; qrot(t, 0, G, C, L * 0.17 * sc, -0.1 * sc, 0.235 * sc); qrot(t, 4, G, C, L * 0.75, -0.55, -0.55); limb(off, this.lq, P, G, sc, a, L, P[9] + t[0], P[10] + t[1], P[11] + t[2], t[4], t[5], t[6], this.carryW); }
    const e = this.elbow; if (this.hlW > 0.02) { qrot(t, 4, G, C, 0.75, -0.6 + e, -0.35); limb(off, this.lq, P, G, sc, B.uarmL, 1, this.hl[0], this.hl[1], this.hl[2], t[4], t[5], t[6], this.hlW); } if (this.hrW > 0.02) { qrot(t, 4, G, C, -0.75, -0.6 + e, -0.35); limb(off, this.lq, P, G, sc, B.uarmR, -1, this.hr[0], this.hr[1], this.hr[2], t[4], t[5], t[6], this.hrW); }
  }
  /** a place in the chest's frame, in the world */
  at(o: number[], bone: number, x: number, y: number, z: number) { qrot(t, 0, this.G, bone * 4, x * this.sc, y * this.sc, z * this.sc); o[0] = this.P[bone * 3] + t[0]; o[1] = this.P[bone * 3 + 1] + t[1]; o[2] = this.P[bone * 3 + 2] + t[2]; return o; }
  /** get up from wherever the body lies */
  rise(rate: number) {
    qrot(u, 0, this.G, B.chest * 4, 0, 0, 1); const back = u[1] > 0, n = back ? (this.id & 1 ? 'upback' : 'upback2') : this.id & 1 ? 'upfront' : 'upfront2', mir = (this.id >> 1) & 1, c = this.mo.act[n]; const q = new Float32Array(NB * 4), h = new Float32Array(3); this.mo.sample(c.a, mir, q, h); qrot(u, 0, q, 0, 0, 1, 0); const a = Math.atan2(u[0], u[2]); qrot(u, 0, this.G, 0, 0, 1, 0); this.yaw = wrap(Math.atan2(u[0], u[2]) - a);
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); this.x = this.P[0] - (h[0] * cs + h[2] * sn) * this.sc; this.z = this.P[2] - (-h[0] * sn + h[2] * cs) * this.sc; this.vx = this.vz = 0; this.wx = this.wz = 0; this.face = this.yaw; this.mode = 'rise'; this.an.play(n, rate, mir); this.an.half = 0.22; this.adopt(); this.spineW = this.sideW = 0;
  }
  /** carry on moving from the bones as they are */
  adopt() { const q = unfk(this.G, this.yaw), cs = Math.cos(this.yaw), sn = Math.sin(this.yaw), dx = (this.P[0] - this.x) / this.sc, dz = (this.P[2] - this.z) / this.sc; this.an.from(q, new Float32Array([dx * cs - dz * sn, this.P[1] / this.sc, dx * sn + dz * cs])); this.lk[0] = this.lk[1] = 0; }
}
/** everything hanging from a bone, set again from it (head, arms) */
function kid2(off: Float32Array, lq: A, b: number, sc: number, P: Float32Array, G: Float32Array) { for (let i = b + 1; i < 16; i++) { let a = PAR[i]; while (a > b) a = PAR[a]; if (a === b) kid(off, lq, i, sc, P, G); } }
void I4; void qfrom; void qC;
