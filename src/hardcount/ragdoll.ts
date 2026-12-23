import type RAPIER_T from '@dimforge/rapier3d-compat';
import { clamp, qimul, qlog, qmix, qmul, qnorm, qrot, type A } from './m.ts';
import { B, NB, PAR, kid } from './motion.ts';
/**
 * Bodies that can be hit. Every player has eleven rigid parts with real segment masses. Upright and out of trouble they follow the captured
 * movement; the moment somebody drives into them they're handed to the physics with the speed they had, and from then on only forces move
 * them: muscles (limited torque toward the movement they're still trying to make), legs (limited push and lift while the feet are under
 * the hips), hands that hold on until the pull is too much, the grass, and everybody else.
 */
type R = typeof RAPIER_T;
export const PARTS = ['pelvis', 'chest', 'head', 'uarmL', 'farmL', 'uarmR', 'farmR', 'thighL', 'shinL', 'thighR', 'shinR'] as const;
export const NP = 11;
/** the bone each part carries, and the part it hangs from */
export const PB = [B.hips, B.chest, B.neck, B.uarmL, B.farmL, B.uarmR, B.farmR, B.thighL, B.shinL, B.thighR, B.shinR];
const UP = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9];
/** share of the body's mass */
const MASS = [0.2, 0.29, 0.07, 0.03, 0.022, 0.03, 0.022, 0.11, 0.058, 0.11, 0.058];
/** strongest turn of each joint, N m for a 100 kg player */
const TORQUE = [0, 330, 60, 110, 65, 110, 65, 330, 210, 330, 210];
const GAIN = [0, 14, 12, 15, 17, 15, 17, 17, 19, 17, 19];
/** how far a joint goes from the straight body before it's stopped (rad) */
const LIMIT = [0, 0.95, 0.85, 2.3, 2.5, 2.3, 2.5, 2.1, 2.5, 2.1, 2.5];
/** capsules in the part's own frame at rest: from, to, radius */
type Cap = [number, number, number, number, number, number, number];
const CAPS: Cap[][] = [
  [[-0.075, 0.0, 0.0, 0.075, 0.0, 0.0, 0.125], [0, 0.1, 0.03, 0, 0.14, 0.03, 0.13]],
  [[-0.13, 0.08, 0.0, 0.13, 0.08, 0.0, 0.14], [-0.03, -0.05, 0.0, 0.03, -0.05, 0.0, 0.14]],
  [[0, 0.15, 0.03, 0, 0.17, 0.03, 0.145]],
  [[0.0, 0.03, 0, 0.0, 0.031, 0, 0.1], [0.08, 0, 0, 0.23, 0, 0, 0.055]], [[0.03, 0, 0, 0.32, 0, 0, 0.044]],
  [[0.0, 0.03, 0, 0.0, 0.031, 0, 0.1], [-0.08, 0, 0, -0.23, 0, 0, 0.055]], [[-0.03, 0, 0, -0.32, 0, 0, 0.044]],
  [[0, -0.06, 0, 0, -0.36, 0, 0.082]], [[0, -0.02, 0, 0, -0.38, -0.02, 0.055], [0, -0.475, -0.03, 0, -0.485, 0.1, 0.042]],
  [[0, -0.06, 0, 0, -0.36, 0, 0.082]], [[0, -0.02, 0, 0, -0.38, -0.02, 0.055], [0, -0.475, -0.03, 0, -0.485, 0.1, 0.042]],
];
export { CAPS };
const q3 = new Float64Array(4), vj = { x: 0, y: 0, z: 0 }, q1 = new Float64Array(4), q2 = new Float64Array(4), v1 = new Float64Array(3), v2 = new Float64Array(3);
/** another body's part held by a hand (or two arms round a waist) */
export interface Grip { by: Rag; hand: number; to: Rag; part: number; lx: number; ly: number; lz: number; ax: number; ay: number; az: number; max: number; t: number; strain: number }
export class Rag {
  id: number; mass: number; sc: number; str: number; slot = -1; b: RAPIER_T.RigidBody[] = []; cols: RAPIER_T.Collider[] = []; mode: 0 | 1 | 2 = 0; // away, following, loose
  /** the movement it's trying to make: world places and turns of the bones from the animation */
  tP = new Float32Array(NB * 3); tG = new Float32Array(NB * 4);
  tone = 1; support = 1; upright = 1; vx = 0; vz = 0; drive = 1; hipT = 0.9; hipY = 0.9; tilt = 0; cm = new Float64Array(3); cv = new Float64Array(3); feetUnder = 1; t = 0; held = 0; arms = 1; low = 0; I: number[] = [];
  /** each foot: where it is on the grass and how much it can carry; how far outside them his weight is */
  foot = new Float64Array(6); over = 0; /** where each planted foot is, and whether it is */ pin = new Float64Array(6); limp = false; J = new Float64Array(NP * 3); K = new Float64Array(NP * 3); /** each part's middle */ com = new Float64Array(NP * 3);
  /** a new pose to be moved to during the next step */
  go = false;
  /** the most speed his own legs can give him */
  top = 9;
  /** heights of knees, elbows, hips, chest and head off the grass, least of them */
  ground = 9; part = -1; caps: { p: number; c: Cap }[] = []; pos = new Float64Array(NP * 3); rot = new Float64Array(NP * 4); lin = new Float64Array(NP * 3); ang = new Float64Array(NP * 3); /** speeds before this step's contacts */ was = new Float64Array(NP * 3);
  constructor(id: number, mass: number, sc: number, str: number) { this.id = id; this.mass = mass; this.sc = sc; this.str = str; CAPS.forEach((cs, p) => cs.forEach((c) => this.caps.push({ p, c: c.map((v) => v * sc) as Cap }))); }
}
/** how hard one arm can pull somebody in, N */
const SQUEEZE = +((globalThis as { SQUEEZE?: number }).SQUEEZE ?? 620), DYN = 14;
export class Bodies {
  R: R; w: RAPIER_T.World; rags: Rag[] = []; grips: Grip[] = []; off: Float32Array; slots: (Rag | null)[] = new Array(DYN).fill(null); mu = 0.9; ev: RAPIER_T.EventQueue; by = new Map<number, [Rag, number]>(); max = DYN;
  /** knocks this step: who, whom, how hard (m/s), where */
  hits: { a: Rag; b: Rag | null; pa: number; pb: number; v: number; x: number; y: number; z: number }[] = [];
  constructor(R: R, off: Float32Array) {
    this.R = R; this.off = off; this.w = new R.World({ x: 0, y: -9.81, z: 0 }); this.w.numSolverIterations = 6; { /* bodies caught overlapping part at 1.2 m/s at most, not the usual 10 (which threw men in the air) */ const ip = this.w.integrationParameters, lu = 0.12; ip.lengthUnit = lu; ip.normalizedAllowedLinearError = 0.001 / lu; ip.normalizedPredictionDistance = 0.002 / lu; } this.ev = new R.EventQueue(true);
    const g = this.w.createRigidBody(R.RigidBodyDesc.fixed()); this.w.createCollider(R.ColliderDesc.cuboid(80, 1, 90).setTranslation(0, -1, 0).setFriction(0.85).setRestitution(0.05).setCollisionGroups(0xffffffff), g);
  }
  add(id: number, mass: number, sc: number, str: number) {
    const R = this.R, r = new Rag(id, mass, sc, str), off = (b: number, k: number) => this.off[b * 3 + k] * sc;
    for (let p = 0; p < NP; p++) {
      const bd = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -20 - id, 0).setAngularDamping(0.6).setLinearDamping(0.02).setCanSleep(false)); const cs = CAPS[p]; let vol = 0; const vols = cs.map((c) => { const h = Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]), v = Math.PI * c[6] * c[6] * h + (4 / 3) * Math.PI * c[6] ** 3; vol += v; return v; });
      cs.forEach((c, i) => {
        const h = Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]), q = new Float64Array(4), dy = (c[4] - c[1]) / h, dx = (c[3] - c[0]) / h, dz = (c[5] - c[2]) / h; q[0] = dz; q[2] = -dx; q[3] = 1 + dy; if (1 + dy < 1e-6) { q[0] = 1; q[3] = 0; } qnorm(q, 0);
        const foot = (p === 8 || p === 10) && i === 1, d = R.ColliderDesc.capsule((h / 2) * sc, c[6] * sc).setTranslation(((c[0] + c[3]) / 2) * sc, ((c[1] + c[4]) / 2) * sc, ((c[2] + c[5]) / 2) * sc).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }).setMass((MASS[p] * mass * vols[i]) / vol).setFriction(foot ? 0.35 : p === 2 ? 0.3 : 0.7).setRestitution(p === 2 ? 0.25 : 0.08).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(mass * 24);
        const col = this.w.createCollider(d, bd); r.cols.push(col); this.by.set(col.handle, [r, p]);
      });
      bd.setEnabled(false); r.b.push(bd);
      const L = p < 3 ? 0.3 : 0.4; r.I.push(MASS[p] * mass * L * L * 0.36 * sc * sc + 0.03);
    }
    // joints at the hips, waist, neck, shoulders, elbows and knees
    const z = { x: 0, y: 0, z: 0 }, j = (a: number, b: number, x: number, y: number, zz: number, c = z) => { const jt = this.w.createImpulseJoint(R.JointData.spherical({ x, y, z: zz }, c), r.b[a], r.b[b], false); (jt as unknown as { setContactsEnabled(v: boolean): void }).setContactsEnabled(false); };
    const s2 = [0, 1, 2].map((k) => off(1, k) + off(2, k)); j(0, 1, s2[0], s2[1], s2[2], { x: -off(3, 0), y: -off(3, 1), z: -off(3, 2) }); j(1, 2, off(4, 0), off(4, 1), off(4, 2));
    j(1, 3, off(6, 0) + off(7, 0), off(6, 1) + off(7, 1), off(6, 2) + off(7, 2)); j(3, 4, off(8, 0), off(8, 1), off(8, 2)); j(1, 5, off(11, 0) + off(12, 0), off(11, 1) + off(12, 1), off(11, 2) + off(12, 2)); j(5, 6, off(13, 0), off(13, 1), off(13, 2));
    j(0, 7, off(16, 0), off(16, 1), off(16, 2)); j(7, 8, off(17, 0), off(17, 1), off(17, 2)); j(0, 9, off(20, 0), off(20, 1), off(20, 2)); j(9, 10, off(21, 0), off(21, 1), off(21, 2));
    this.rags.push(r); return r;
  }
  /** follow the animation: only a shape for loose bodies to run into */
  follow(r: Rag, on: boolean) {
    if (r.mode === 2) return; if (!on) { if (r.mode === 1) { for (const b of r.b) b.setEnabled(false); r.mode = 0; } return; }
    if (r.mode === 0) { r.cols.forEach((c, i) => { const p = r.caps[i].p; /* a swinging foot or hand here has no give in it, so it mustn't kick a man on the ground */ c.setCollisionGroups(p === 8 || p === 10 || p === 4 || p === 6 ? 0 : 0xffffffff); }); for (let p = 0; p < NP; p++) { const b = r.b[p], k = PB[p]; b.setEnabled(true); b.setBodyType(this.R.RigidBodyType.KinematicPositionBased, false); b.setTranslation({ x: r.tP[k * 3], y: r.tP[k * 3 + 1], z: r.tP[k * 3 + 2] }, false); b.setRotation({ x: r.tG[k * 4], y: r.tG[k * 4 + 1], z: r.tG[k * 4 + 2], w: r.tG[k * 4 + 3] }, false); } r.mode = 1; return; }
    r.go = true;
  }
  /** hand a body over to the physics, moving as it was (last step's bones give each part its speed) */
  loose(r: Rag, pP: Float32Array, pG: Float32Array, dt: number, vx: number, vz: number) {
    if (r.mode === 2) return true; const s = this.slots.findIndex((x, i) => !x && i < this.max); if (s < 0) return false; this.slots[s] = r; r.slot = s;
    for (const c of r.cols) c.setCollisionGroups((((1 << s) << 16) | (0xffff ^ (1 << s))) >>> 0);
    for (let p = 0; p < NP; p++) {
      const b = r.b[p], k = PB[p], o = k * 3; b.setEnabled(true); b.setBodyType(this.R.RigidBodyType.Dynamic, true); b.setTranslation({ x: r.tP[o], y: r.tP[o + 1], z: r.tP[o + 2] }, true); b.setRotation({ x: r.tG[k * 4], y: r.tG[k * 4 + 1], z: r.tG[k * 4 + 2], w: r.tG[k * 4 + 3] }, true);
      // (limb speed relative to the hips is kept but calmed: legs in mid-stride are fast)
      const rel = (a: number) => (r.tP[o + a] - pP[o + a] - (r.tP[a] - pP[a])) / dt; b.setLinvel({ x: vx + clamp(rel(0), -6, 6) * 0.7, y: clamp((r.tP[1] - pP[1]) / dt, -2, 1) + clamp(rel(1), -5, 5) * 0.6, z: vz + clamp(rel(2), -6, 6) * 0.7 }, true);
      for (let i = 0; i < 4; i++) q1[i] = i < 3 ? -pG[k * 4 + i] : pG[k * 4 + 3]; qmul(q2, 0, r.tG, k * 4, q1, 0); qlog(v1, 0, q2, 0); b.setAngvel({ x: clamp(v1[0] / dt, -9, 9) * 0.7, y: clamp(v1[1] / dt, -9, 9) * 0.7, z: clamp(v1[2] / dt, -9, 9) * 0.7 }, true);
    }
    r.mode = 2; r.tone = 1; r.support = 1; r.upright = 1; r.arms = 1; r.t = 0; r.held = 0; r.low = 0; r.ground = 9; r.limp = false; r.pin.fill(0); this.read(r); return true;
  }
  /** back to following (the caller takes the pose with `pose` first) */
  settle(r: Rag) { if (r.mode !== 2) return; this.slots[r.slot] = null; r.slot = -1; r.mode = 0; for (const b of r.b) { b.setLinvel({ x: 0, y: 0, z: 0 }, false); b.setAngvel({ x: 0, y: 0, z: 0 }, false); b.setEnabled(false); } this.grips = this.grips.filter((g) => g.by !== r && g.to !== r); }
  read(r: Rag) {
    let m = 0; r.cm.fill(0); r.cv.fill(0); for (let p = 0; p < NP; p++) { const b = r.b[p], t = b.translation(), q = b.rotation(), v = b.linvel(), w = b.angvel(), o = p * 3; r.pos[o] = t.x; r.pos[o + 1] = t.y; r.pos[o + 2] = t.z; r.rot[p * 4] = q.x; r.rot[p * 4 + 1] = q.y; r.rot[p * 4 + 2] = q.z; r.rot[p * 4 + 3] = q.w; r.lin[o] = v.x; r.lin[o + 1] = v.y; r.lin[o + 2] = v.z; r.ang[o] = w.x; r.ang[o + 1] = w.y; r.ang[o + 2] = w.z; const c = b.worldCom(), M = MASS[p]; r.com[o] = c.x; r.com[o + 1] = c.y; r.com[o + 2] = c.z; m += M; r.cm[0] += c.x * M; r.cm[1] += c.y * M; r.cm[2] += c.z * M; r.cv[0] += v.x * M; r.cv[1] += v.y * M; r.cv[2] += v.z * M; }
    for (let k = 0; k < 3; k++) { r.cm[k] /= m; r.cv[k] /= m; }
  }
  grab(by: Rag, hand: number, to: Rag, part: number, x: number, y: number, z: number, max: number) {
    if (this.grips.some((g) => g.by === by && g.hand === hand)) return; const o = part * 3; q1[0] = -to.rot[part * 4]; q1[1] = -to.rot[part * 4 + 1]; q1[2] = -to.rot[part * 4 + 2]; q1[3] = to.rot[part * 4 + 3]; qrot(v1, 0, q1, 0, x - to.pos[o], y - to.pos[o + 1], z - to.pos[o + 2]);
    this.grips.push({ by, hand, to, part, lx: v1[0], ly: v1[1], lz: v1[2], ax: (hand === 4 ? 0.3 : -0.3) * by.sc, ay: 0, az: 0, max, t: 0, strain: 0 });
  }
  /** move everything on by dt in small steps */
  step(dt: number) {
    this.hits.length = 0; const dyn = this.slots.filter(Boolean) as Rag[]; if (!dyn.length) return; const n = 2, h = dt / n; this.w.timestep = h;
    for (let s = 0; s < n; s++) {
      // the ones on their feet cover the same ground in every small step, so they hit at the speed they're running
      const f = 1 / (n - s); for (const r of this.rags) if (r.mode === 1 && r.go) { for (let p = 0; p < NP; p++) { const b = r.b[p], k = PB[p], t = b.translation(), q = b.rotation(); b.setNextKinematicTranslation({ x: t.x + (r.tP[k * 3] - t.x) * f, y: t.y + (r.tP[k * 3 + 1] - t.y) * f, z: t.z + (r.tP[k * 3 + 2] - t.z) * f }); q1[0] = q.x; q1[1] = q.y; q1[2] = q.z; q1[3] = q.w; qmix(q1, 0, q1, 0, r.tG, k * 4, f); b.setNextKinematicRotation({ x: q1[0], y: q1[1], z: q1[2], w: q1[3] }); } if (s === n - 1) r.go = false; }
      for (const r of dyn) { r.was.set(r.lin); this.muscles(r, h); } this.hold(h); this.w.step(this.ev);
      this.ev.drainContactForceEvents((e) => {
        const a = this.by.get(e.collider1()), b = this.by.get(e.collider2()); const A_ = a ?? b; if (!A_) return; const O = a ? b : undefined; if (a && b && a[0] === b[0]) return; const F = e.maxForceMagnitude(), ma = A_[0].mass; const v = (F * h) / (ma * 0.35); if (v < 0.5) return; const o = A_[1] * 3; this.hits.push({ a: A_[0], b: O ? O[0] : null, pa: A_[1], pb: O ? O[1] : -1, v, x: A_[0].pos[o], y: A_[0].pos[o + 1], z: A_[0].pos[o + 2] });
      });
      for (const r of dyn) { this.read(r); const over = r.cv[1] - 2.7; if (over > 0) { for (let p = 0; p < NP; p++) { const o = p * 3; r.lin[o + 1] -= over; r.b[p].setLinvel({ x: r.lin[o], y: r.lin[o + 1], z: r.lin[o + 2] }, true); } r.cv[1] = 2.7; } }
    }
    for (const r of dyn) { r.t += dt; this.touch(r); }
  }
  private muscles(r: Rag, h: number) {
    // everything is added up here and handed over once per part: each call into the engine costs more than the sums do
    const J = r.J, K = r.K, com = r.com; J.fill(0); K.fill(0); const push = (p: number, x: number, y: number, z: number) => { p *= 3; J[p] += x; J[p + 1] += y; J[p + 2] += z; }, turn = (p: number, x: number, y: number, z: number) => { p *= 3; K[p] += x; K[p + 1] += y; K[p + 2] += z; };
    const b = r.b, { rot, ang, tG, pos } = r, m = r.mass, k100 = (m / 100) * r.str;
    for (let p = 1; p < NP; p++) {
      const u = UP[p], arm = p >= 3 && p <= 6, tn = r.tone * (arm ? r.arms : 1); // the turn from where the joint is to where the movement wants it, in the world
      qimul(q1, 0, tG, PB[u] * 4, tG, PB[p] * 4); qmul(q2, 0, rot, u * 4, q1, 0); q1[0] = -rot[p * 4]; q1[1] = -rot[p * 4 + 1]; q1[2] = -rot[p * 4 + 2]; q1[3] = rot[p * 4 + 3]; const e = q3; qmul(e, 0, q2, 0, q1, 0); qlog(v1, 0, e, 0);
      const I = r.I[p], g = GAIN[p] * (0.35 + 0.65 * tn), T = TORQUE[p] * k100 * (0.07 + 0.93 * tn) * h, o = p * 3, uo = u * 3; let jx = I * (v1[0] * g - (ang[o] - ang[uo])) * 0.55, jy = I * (v1[1] * g - (ang[o + 1] - ang[uo + 1])) * 0.55, jz = I * (v1[2] * g - (ang[o + 2] - ang[uo + 2])) * 0.55; const l = Math.hypot(jx, jy, jz); if (l > T) { jx *= T / l; jy *= T / l; jz *= T / l; }
      // ligaments: past the joint's reach it's pushed back whatever the muscles do
      qimul(q1, 0, rot, u * 4, rot, p * 4); qlog(v2, 0, q1, 0); const a = Math.hypot(v2[0], v2[1], v2[2]); let over = a - LIMIT[p];
      if (p === 8 || p === 10) { const back = -0.06 - v2[0]; if (back > 0) { qrot(v2, 0, rot, u * 4, 1, 0, 0); const c = clamp(I * back * 22, 0, 9); jx += v2[0] * c; jy += v2[1] * c; jz += v2[2] * c; over = 0; } }
      if (over > 0 && a > 1e-3) { qrot(v2, 0, rot, u * 4, v2[0] / a, v2[1] / a, v2[2] / a); const wr = (ang[o] - ang[uo]) * v2[0] + (ang[o + 1] - ang[uo + 1]) * v2[1] + (ang[o + 2] - ang[uo + 2]) * v2[2], c = Math.min(I * (over * 26 + Math.max(0, wr) * 0.8), 14); jx -= v2[0] * c; jy -= v2[1] * c; jz -= v2[2] * c; }
      turn(p, jx, jy, jz); turn(u, -jx, -jy, -jz);
    }
    // the turning his trunk wants, to stay as the movement has it
    qrot(v1, 0, rot, 4, 0, 1, 0); qrot(v2, 0, rot, 0, 0, 1, 0); const up = clamp(v1[1] * 0.6 + v2[1] * 0.4, -1, 1); r.tilt = Math.acos(up); r.hipY = pos[1]; const cm = r.cm; let tx = 0, ty = 0, tz = 0;
    // the feet: only what's on the grass can push, and a leg folded right up can't push much
    let c0 = 0, c1 = 0; for (let k = 0; k < 2; k++) { const s = 8 + k * 2, o = s * 3; qrot(v1, 0, rot, s * 4, 0, -0.48 * r.sc, 0.035 * r.sc); const x = pos[o] + v1[0], y = pos[o + 1] + v1[1], z = pos[o + 2] + v1[2], c = clamp((0.125 - y + 0.042 * r.sc) / 0.06, 0, 1) * clamp((Math.hypot(pos[0] - x, pos[1] - y, pos[2] - z) / r.sc - 0.46) / 0.2, 0, 1); r.foot[k * 3] = x; r.foot[k * 3 + 1] = z; r.foot[k * 3 + 2] = c; if (k) c1 = c; else c0 = c; }
    const reach = clamp((pos[1] / r.sc - 0.4) / 0.22, 0, 1), can = r.support * reach * Math.min(1, c0 + c1) * clamp((1.35 - r.tilt) / 0.4, 0, 1); r.feetUnder = can;
    if (r.upright > 0.01) for (let p = 0; p < 2; p++) { const k = PB[p]; q1[0] = -rot[p * 4]; q1[1] = -rot[p * 4 + 1]; q1[2] = -rot[p * 4 + 2]; q1[3] = rot[p * 4 + 3]; const e = q3; qmul(e, 0, tG, k * 4, q1, 0); qlog(v1, 0, e, 0); const I = 2.2 * k100, T = 260 * k100 * r.upright * h, o = p * 3; let x = I * (v1[0] * 9 - ang[o]) * 0.4, y = I * (v1[1] * 9 - ang[o + 1]) * 0.4, z = I * (v1[2] * 9 - ang[o + 2]) * 0.4; const l = Math.hypot(x, y, z); if (l > T) { x *= T / l; y *= T / l; z *= T / l; } turn(p, x, y, z); tx += x / h; ty += y / h; tz += z / h; }
    let mx = 0, my = 0, mz = 0;
    if (can > 0.01) {
      const vy = r.lin[1] * 0.5 + r.lin[4] * 0.5, fy = clamp(m * (9.81 + (r.hipT + 0.02 - pos[1]) * 200 - vy * 14), 0, m * 34 * Math.min(1, 0.7 + 0.3 * (c0 + c1))) * can; let fx = (r.vx - r.cv[0]) * 7 * m, fz = (r.vz - r.cv[2]) * 7 * m; { /* the faster he's going the less his legs can add: pushing on is weak at a sprint, holding back isn't */ const s = Math.hypot(r.cv[0], r.cv[2]); if (s > 0.5) { const ux = r.cv[0] / s, uz = r.cv[2] / s, f = fx * ux + fz * uz, /* (at a sprint a foot is down less than half the time, so each push has to be that much harder) */ most = m * 9.6 * r.str * Math.max(0.12, 1 - s / r.top) * (1 + 1.3 * clamp((s - 4) / 3, 0, 1)); if (f > most) { fx -= ux * (f - most); fz -= uz * (f - most); } } }
      const am = Math.hypot(fx, fz), lim = Math.min(8.8 * r.drive * r.str * m * can, fy * 1.12 * this.mu); if (am > lim) { fx *= lim / am; fz *= lim / am; }
      // where under his feet that push has to come from to turn him the way he wants, and where it can
      const f = r.foot, want = Math.min(1, r.upright * 1.4), w0 = c0 / (c0 + c1), H = cm[1]; let px = cm[0] + (tz * want - H * fx) / Math.max(fy, m * 2), pz = cm[2] + (-H * fz - tx * want) / Math.max(fy, m * 2);
      const ax = f[0], az = f[1], bx = f[3], bz = f[4]; let u = c0 < 0.05 ? 1 : c1 < 0.05 ? 0 : clamp(((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 + 1e-4), 0, 1); u = clamp(u, 1 - w0 - 0.5, 1 - w0 + 0.5); const qx = ax + (bx - ax) * u, qz = az + (bz - az) * u; qrot(v1, 0, rot, 0, 0, 0, 1); const fl = Math.hypot(v1[0], v1[2]) || 1, sx = v1[0] / fl, sz = v1[2] / fl; const dx = px - qx, dz = pz - qz, al = dx * sx + dz * sz, la = dx * sz - dz * sx, a2 = clamp(al, -0.1 * r.sc, 0.17 * r.sc), l2 = clamp(la, -0.055 * r.sc, 0.055 * r.sc); px = qx + sx * a2 + sz * l2; pz = qz + sz * a2 - sx * l2; r.over = Math.hypot(al - a2, la - l2);
      const rx = px - cm[0], rz = pz - cm[2]; mx = -H * fz - rz * fy; mz = rx * fy + H * fx;
      // what the foot can't do, leaning on it does: the push swings toward his weight, as far as the cleats hold
      { const k = 1.05 * r.upright; let gx = fx + ((tz * want - mz) / H) * k, gz = fz - ((tx * want - mx) / H) * k; const l = Math.hypot(gx, gz), L = Math.min(fy * 1.12 * this.mu, 11 * m * can * r.str); if (l > L) { gx *= L / l; gz *= L / l; } fx = gx; fz = gz; mx = -H * fz - rz * fy; mz = rx * fy + H * fx; }
      push(0, fx * h * 0.6, fy * h * 0.62, fz * h * 0.6); push(1, fx * h * 0.4, fy * h * 0.38, fz * h * 0.4);
      my = clamp(ty, -0.12 * fy, 0.12 * fy); const cap = 420 * k100, ml = Math.hypot(mx, mz); if (ml > cap) { mx *= cap / ml; mz *= cap / ml; }
    } else r.over = 0;
    // each foot goes where the step wants it; once it's down with weight on it, it stays there until the step lifts it
    if (!r.limp) for (let k = 0; k < 2; k++) {
      const s = 8 + k * 2, o = s * 3, q = PB[s], tk = k * 3, c = k ? c1 : c0; qrot(v1, 0, tG, q * 4, 0, -0.48 * r.sc, 0.035 * r.sc); const wx = r.tP[q * 3] + v1[0], wy = r.tP[q * 3 + 1] + v1[1], wz = r.tP[q * 3 + 2] + v1[2]; qrot(v2, 0, rot, s * 4, 0, -0.48 * r.sc, 0.035 * r.sc); const x = pos[o] + v2[0], y = pos[o + 1] + v2[1], z = pos[o + 2] + v2[2]; const ux = r.lin[o] + ang[o + 1] * v2[2] - ang[o + 2] * v2[1], uy = r.lin[o + 1] + ang[o + 2] * v2[0] - ang[o] * v2[2], uz = r.lin[o + 2] + ang[o] * v2[1] - ang[o + 1] * v2[0];
      const low = wy < 0.095 * r.sc, d = Math.hypot(wx - r.pin[tk], wz - r.pin[tk + 1]); if (r.pin[tk + 2]) { if (!low || d > 0.42 * r.sc || c < 0.05) r.pin[tk + 2] = 0; } else if (low && c > 0.5 && Math.hypot(wx - x, wz - z) < 0.2) { r.pin[tk] = x; r.pin[tk + 1] = z; r.pin[tk + 2] = 1; }
      const down = r.pin[tk + 2] > 0, gx = down ? r.pin[tk] : wx, gz = down ? r.pin[tk + 1] : wz, bv = down ? 0 : 1, M = 9 * k100 * (0.25 + 0.75 * r.support); let Fx = M * ((gx - x) * 1100 + (r.cv[0] * bv - ux) * 52), Fy = M * ((wy - y) * 1100 + (r.cv[1] - uy) * 52), Fz = M * ((gz - z) * 1100 + (r.cv[2] * bv - uz) * 52); const l = Math.hypot(Fx, Fy, Fz), cap = 950 * k100 * r.support; if (l > cap) { Fx *= cap / l; Fy *= cap / l; Fz *= cap / l; }
      push(s, Fx * h, Fy * h, Fz * h); { const ax = x - com[o], ay = y - com[o + 1], az = z - com[o + 2]; turn(s, (ay * Fz - az * Fy) * h, (az * Fx - ax * Fz) * h, (ax * Fy - ay * Fx) * h); } if (!down) push(0, -Fx * h, -Fy * h, -Fz * h); else push(0, 0, -Fy * h, 0);
    }
    // whatever's left over turns the whole man about his middle: that's how he topples, and in the air nothing turns him at all
    mx -= tx; my -= ty; mz -= tz; const lw = [1, 1, 1, 1, 1, 1, 1, 1 - can * c0, 1 - can * c0, 1 - can * c1, 1 - can * c1]; let Ih = 1.2, Iy = 0.5; for (let p = 0; p < NP; p++) { const o = p * 3, x = pos[o] - cm[0], y = pos[o + 1] - cm[1], z = pos[o + 2] - cm[2], w = MASS[p] * m * lw[p]; Ih += w * (y * y + 0.5 * (x * x + z * z)); Iy += w * (x * x + z * z); } const wx = (mx / Ih) * h, wy = (my / Math.max(Iy, 1.5)) * h, wz = (mz / Ih) * h;
    if (Math.abs(wx) + Math.abs(wy) + Math.abs(wz) > 1e-5) for (let p = 0; p < NP; p++) { const o = p * 3, x = pos[o] - cm[0], y = pos[o + 1] - cm[1], z = pos[o + 2] - cm[2], w = MASS[p] * m * lw[p]; push(p, (wy * z - wz * y) * w, (wz * x - wx * z) * w, (wx * y - wy * x) * w); }
    for (let p = 0; p < NP; p++) { const o = p * 3; if (J[o] || J[o + 1] || J[o + 2]) { vj.x = J[o]; vj.y = J[o + 1]; vj.z = J[o + 2]; b[p].applyImpulse(vj, true); } if (K[o] || K[o + 1] || K[o + 2]) { vj.x = K[o]; vj.y = K[o + 1]; vj.z = K[o + 2]; b[p].applyTorqueImpulse(vj, true); } }
  }
  private hold(h: number) {
    for (const r of this.rags) r.held = 0;
    for (let i = this.grips.length - 1; i >= 0; i--) {
      const g = this.grips[i], a = g.by, c = g.to; if (a.mode !== 2 || c.mode !== 2) { this.grips.splice(i, 1); continue; } g.t += h; const ao = g.hand * 3, co = g.part * 3;
      qrot(v1, 0, a.rot, g.hand * 4, g.ax, g.ay, g.az); qrot(v2, 0, c.rot, g.part * 4, g.lx, g.ly, g.lz); const px = a.pos[ao] + v1[0], py = a.pos[ao + 1] + v1[1], pz = a.pos[ao + 2] + v1[2], qx = c.pos[co] + v2[0], qy = c.pos[co + 1] + v2[1], qz = c.pos[co + 2] + v2[2];
      const wa = a.ang, wc = c.ang, vx = c.lin[co] + wc[co + 1] * v2[2] - wc[co + 2] * v2[1] - (a.lin[ao] + wa[ao + 1] * v1[2] - wa[ao + 2] * v1[1]), vy = c.lin[co + 1] + wc[co + 2] * v2[0] - wc[co] * v2[2] - (a.lin[ao + 1] + wa[ao + 2] * v1[0] - wa[ao] * v1[2]), vz = c.lin[co + 2] + wc[co] * v2[1] - wc[co + 1] * v2[0] - (a.lin[ao + 2] + wa[ao] * v1[1] - wa[ao + 1] * v1[0]);
      let fx = (qx - px) * 5200 + vx * 95, fy = (qy - py) * 5200 + vy * 95, fz = (qz - pz) * 5200 + vz * 95; const f = Math.hypot(fx, fy, fz), d = Math.hypot(qx - px, qy - py, qz - pz); g.strain = f / g.max; if (f > g.max) { fx *= g.max / f; fy *= g.max / f; fz *= g.max / f; }
      if (d > 0.3 * a.sc) { this.grips.splice(i, 1); continue; }
      // the pull goes through the arm into the body behind it, so a hand can't be thrown about by it
      const J = { x: fx * h, y: fy * h, z: fz * h }; a.b[g.hand].applyImpulseAtPoint({ x: J.x * 0.45, y: J.y * 0.45, z: J.z * 0.45 }, { x: px, y: py, z: pz }, true); a.b[1].applyImpulse({ x: J.x * 0.55, y: J.y * 0.55, z: J.z * 0.55 }, true); c.b[g.part].applyImpulseAtPoint({ x: -J.x, y: -J.y, z: -J.z }, { x: qx, y: qy, z: qz }, true); c.held++;
      // the arm shortens: chest and what it holds are pulled together (the same pull on both) until his shoulder is against it
      { const ex = c.com[co] - a.com[3], ey = c.com[co + 1] - a.com[4], ez = c.com[co + 2] - a.com[5], e = Math.hypot(ex, ey, ez) || 1, vr = ((c.lin[co] - a.lin[3]) * ex + (c.lin[co + 1] - a.lin[4]) * ey + (c.lin[co + 2] - a.lin[5]) * ez) / e, S = clamp((e - 0.3 * a.sc) * 5200 + vr * 160, 0, SQUEEZE * a.str * a.tone * clamp(g.t / 0.08, 0, 1)) * h / e; a.b[1].applyImpulse({ x: ex * S, y: ey * S, z: ez * S }, true); c.b[g.part].applyImpulse({ x: -ex * S, y: -ey * S, z: -ez * S }, true); }
    }
  }
  /** what's on the grass: anything but hands and feet */
  private touch(r: Rag) {
    r.ground = 9; r.part = -1; const at = (p: number, x: number, y: number, z: number, rad: number) => { qrot(v1, 0, r.rot, p * 4, x * r.sc, y * r.sc, z * r.sc); const h = r.pos[p * 3 + 1] + v1[1] - rad * r.sc; if (h < r.ground) { r.ground = h; r.part = p; } };
    at(0, 0, 0, 0, 0.125); at(1, 0.1, 0.08, 0, 0.14); at(1, -0.1, 0.08, 0, 0.14); at(2, 0, 0.16, 0.03, 0.145); at(8, 0, -0.01, 0, 0.058); at(10, 0, -0.01, 0, 0.058); at(4, 0.02, 0, 0, 0.05); at(6, -0.02, 0, 0, 0.05); if (r.ground < 0.012) r.low++; else r.low = 0;
  }
  /** the bones of a loose body: the parts give their own, the rest is filled in */
  pose(r: Rag, off: Float32Array, lq: A, P: Float32Array, G: Float32Array) {
    for (let p = 0; p < NP; p++) for (let k = 0; k < 4; k++) G[PB[p] * 4 + k] = r.rot[p * 4 + k];
    qmix(G, B.spine1 * 4, r.rot, 0, r.rot, 4, 0.33); qmix(G, B.spine2 * 4, r.rot, 0, r.rot, 4, 0.67); qmix(G, B.head * 4, r.rot, 4, r.rot, 8, 1.0);
    P[0] = r.pos[0]; P[1] = r.pos[1]; P[2] = r.pos[2]; const own = new Set<number>(PB); own.add(B.spine1); own.add(B.spine2); own.add(B.head);
    for (let i = 1; i < NB; i++) { const u = PAR[i]; if (own.has(i)) { qrot(v1, 0, G, u * 4, off[i * 3] * r.sc, off[i * 3 + 1] * r.sc, off[i * 3 + 2] * r.sc); for (let k = 0; k < 3; k++) P[i * 3 + k] = P[u * 3 + k] + v1[k]; } else kid(off, lq, i, r.sc, P, G); }
  }
}
