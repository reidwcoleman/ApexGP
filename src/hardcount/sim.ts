import type RAPIER_T from '@dimforge/rapier3d-compat';
import { Ball, type Post } from './ball.ts';
import { Body, limb, stances, type Build, type Stance } from './body.ts';
import { Rng, clamp, lerp, qrot, smooth } from './m.ts';
import { B, type Motion } from './motion.ts';
import { Bodies, CAPS, NP, PB, type Rag } from './ragdoll.ts';
/** Everybody on the grass and the ball: running, blocking, hitting, falling, getting up. Knows nothing of the rules. */
export interface Block { a: Ath; b: Ath; t: number; shed: number; win: number }
export interface Bump { a: Ath; b: Ath | null; v: number; x: number; y: number; z: number; kind: 'pads' | 'helmet' | 'ground' }
export class Ath extends Body {
  team = 0; tk = 0.7; hold = 0.7; brk = 0.7; aim: Ath | null = null; wrapT = 0; hitT = 0; by: Ath | null = null; touched = false; blk: Block | null = null; free = 0; restT = 0; want = 1; stun = 0; pow = 0; stiff: Ath | null = null; stiffT = 0; calm = 0; lev = 1; canRise = true; dive = 0; fell = 0; /** how much he met him head on: 1, from in front; 0, from the side or behind */ square = 0; /** how long somebody's been hanging on him */ dragT = 0;
  held() { return this.rag.held > 0; }
  /** both arms over the ball */
  cover() { const h = this.carry > 0 ? this.hr : this.hl; this.at(h, B.chest, this.carry * 0.09, -0.08, 0.29); if (this.carry > 0) this.hrT = 1; else this.hlT = 1; }
}
/** hips apart when two men are locked up: chests an arm's length off, both leaning in */
export const GAP = 1.06;
/** how long until he can be on him, if the runner carries on at v */
export function meet(a: { x: number; z: number; speed: number; b: Build }, c: { x: number; z: number }, v: ArrayLike<number>) { const s = Math.max(5, a.speed, a.b.spd * 0.75); let T = 0; for (let i = 0; i < 4; i++) T = Math.min(0.8, Math.max(0, Math.hypot(c.x + v[0] * T - a.x, c.z + v[1] * T - a.z) - 0.6) / s); return T; }
const WEAR = +((globalThis as { WEAR?: number }).WEAR ?? 0.26), HANG = +((globalThis as { HANG?: number }).HANG ?? 3.6), TRIP = +((globalThis as { TRIP?: number }).TRIP ?? 0.6), /** how much of his speed a held man's own feet take off him, landing ahead of his weight */ BRAKE = +((globalThis as { BRAKE?: number }).BRAKE ?? 0.7), W = 0.31, o3 = [0, 0, 0], p3 = [0, 0, 0], T3 = new Float64Array(3);
export class Sim {
  mo: Motion; phys: Bodies; all: Ath[] = []; ath: Ath[] = []; ball = new Ball(); rng = new Rng(7); st: Record<string, Stance>; blocks: Block[] = []; bumps: Bump[] = []; t = 0; mu = 1; posts: Post[] = []; dead = false; dyn = 0;
  constructor(R: typeof RAPIER_T, mo: Motion) { this.mo = mo; this.phys = new Bodies(R, mo.off); this.st = stances(mo.off); }
  add(b: Build, team: number) { const a = new Ath(this.all.length, b, this.mo); a.team = team; a.rag = this.phys.add(a.id, b.m, a.sc, b.str); a.rag.top = b.spd * 1.06; this.all.push(a); this.ath.push(a); a.animate(1 / 60); return a; }
  /** who's on the field */
  field(l: Ath[]) { for (const a of this.ath) if (!l.includes(a)) { if (a.rag.mode === 2) this.phys.settle(a.rag); this.phys.follow(a.rag, false); } this.ath = l; }
  /** put a body in the physics' hands */
  loose(a: Ath, dt = 1 / 60) {
    if (a.mode === 'hit') return true; const r = a.rag; r.tP.set(a.P); r.tG.set(a.G); if (!this.phys.loose(r, a.pP, a.pG, dt, a.vx, a.vz)) return false; if (a.an.clip || a.an.stance) { a.an.stop(); a.an.hold(null); } a.mode = 'hit'; a.hitT = 0; a.dragT = 0; a.wrapT = 0; a.restT = 0; a.calm = 0; a.fell = 0; this.unblock(a); a.want = 1; return true;
  }
  unblock(a: Ath) { if (a.blk) { const b = a.blk; b.a.blk = null; b.b.blk = null; this.blocks = this.blocks.filter((x) => x !== b); } }
  /** the last strides before a hit, as it's taught and as it looks on film: hips sink, back flat, head up, both arms drawn back by the hips, then thrown forward */
  load(a: Ath, c: Ath) {
    const dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1, close = Math.max(1, -((c.vx - a.vx) * dx + (c.vz - a.vz) * dz) / l), T = (l - 0.95) / close, w = T < 0.42 && l < 3.6 ? smooth(0.42, 0.16, T) : 0; a.hlT = a.hrT = 0; a.spine = 0.5 * w; if (w < 0.05) return; a.crouch = lerp(a.crouch, 0.74, w); a.crouchW = lerp(a.crouchW, 0.9, w); const k = smooth(0.1, 0.02, T);
    for (const [h, s] of [[a.hl, 1], [a.hr, -1]] as const) a.at(h, B.chest, s * lerp(0.36, 0.3, k), lerp(-0.34, -0.22, k), lerp(-0.14, 0.42, k)); a.hlT = a.hrT = w * 0.95;
  }
  /** two of them into each other: both go to the physics */
  clash(a: Ath, c: Ath) {
    const nx = c.x - a.x, nz = c.z - a.z, d = Math.hypot(nx, nz) || 1, close = ((a.vx - c.vx) * nx + (a.vz - c.vz) * nz) / d, was = c.mode; const la = this.loose(a), lc = this.loose(c); if (!la || !lc) return false;
    a.aim = c; a.by = null; a.square = clamp(-(a.vx * c.vx + a.vz * c.vz) / (Math.hypot(a.vx, a.vz) * Math.hypot(c.vx, c.vz) + 1), 0, 1); c.by = a; c.touched = true; if (was !== 'hit') { c.rag.support = 1; } this.bumps.push({ a, b: c, v: Math.max(1, close), x: (a.x + c.x) / 2, y: 1.15, z: (a.z + c.z) / 2, kind: close > 5.5 && this.rng.chance(0.5) ? 'helmet' : 'pads' }); return true;
  }
  step(dt: number) {
    this.t += dt; this.bumps.length = 0; const A_ = this.ath; for (const a of A_) { a.grip = this.mu; if (a.free > 0) a.free -= dt; if (a.churn > 0 && !a.blk) a.churn = Math.max(0, a.churn - dt * 5); if (a.stun > 0) { a.stun -= dt; a.wx *= 0.3; a.wz *= 0.3; } if (a.mode === 'up') a.move(dt); }
    this.shove(dt);
    for (const a of A_) {
      if (a.mode === 'hit') { this.fight(a, dt); a.pP.set(a.P); a.pG.set(a.G); const r = a.rag, P = a.P, G = a.G; const keepP = P.slice(), keepG = G.slice(); a.animate(dt, r.pos[0], r.pos[2], clamp(r.cv[0], -9, 9), clamp(r.cv[2], -9, 9)); this.step2(a, P, G); r.tP.set(P); r.tG.set(G); r.hipT = a.an.hip[1] * a.sc * (a.aim ? /* under him, then up through him */ lerp(0.8, lerp(0.74, 0.96, a.square), smooth(0.02, 0.25, a.wrapT)) : 0.97); P.set(keepP); G.set(keepG); }
      else { a.animate(dt); a.rag.tP.set(a.P); a.rag.tG.set(a.G); if (a.mode === 'rise') { a.an.half = Math.max(0.09, a.an.half - dt * 0.2); if (a.an.clipEnd || a.an.f - a.an.clip!.a > a.an.clip!.l * 0.9) { a.an.stop(); a.mode = 'up'; a.face = null; a.an.half = 0.12; a.canRise = true; } } else a.an.half += (0.09 - a.an.half) * dt * 3; }
    }
    // shapes for loose bodies to run into, only near them
    let any = 0; for (const a of A_) if (a.mode === 'hit') any++; this.dyn = any; for (const a of A_) if (a.mode !== 'hit') { let near = false; if (any) for (const c of A_) if (c.mode === 'hit' && (c.rag.pos[0] - a.x) ** 2 + (c.rag.pos[2] - a.z) ** 2 < 5.5) { near = true; break; } this.phys.follow(a.rag, near); }
    if (any) { this.phys.mu = this.mu; this.phys.step(dt); for (const h of this.phys.hits) this.knock(h.a, h.b, h.v, h.pa, h.pb, h.x, h.y, h.z); }
    for (const a of A_) if (a.mode === 'hit') { this.phys.pose(a.rag, this.mo.off, a.lq, a.P, a.G); const r = a.rag; a.x = r.pos[0]; a.z = r.pos[2]; a.vx = r.cv[0]; a.vz = r.cv[2]; this.after(a, dt); }
    this.ball.step(dt, this.posts);
  }
  /** the step that saves him: the foot in the air goes to where his weight is heading */
  private step2(a: Ath, P: Float32Array, G: Float32Array) {
    const r = a.rag; if (a.fell || a.dive || r.support < 0.08 || r.tilt > 1.2) return; const L = B.footL * 3, R_ = B.footR * 3, c = Math.cos(a.yaw), s = Math.sin(a.yaw), sp = Math.hypot(r.cv[0], r.cv[2]), slow = smooth(4.5, 0.8, sp), tau = 0.3;
    // running, the capture already steps right for his speed: only the difference matters. Slow, his feet belong under his weight
    const mxf = (P[L] + P[R_]) / 2 + s * 0.05 * a.sc, mzf = (P[L + 2] + P[R_ + 2]) / 2 + c * 0.05 * a.sc; let ex = lerp((r.cm[0] - r.pos[0]) * 1.1 + (r.cv[0] - r.vx) * 0.14, r.cm[0] + (r.cv[0] - r.vx * 0.6) * tau * 0.7 - mxf, slow), ez = lerp((r.cm[2] - r.pos[2]) * 1.1 + (r.cv[2] - r.vz) * 0.14, r.cm[2] + (r.cv[2] - r.vz * 0.6) * tau * 0.7 - mzf, slow); const l = Math.hypot(ex, ez), k = Math.min(1, (0.5 * a.sc) / (l || 1)); if (l < 0.015) return; ex *= k; ez *= k; const lUp = P[L + 1] > P[R_ + 1], big = smooth(0.1, 0.28, l);
    for (const [th, sw, sd] of [[B.thighL, lUp, 1], [B.thighR, !lUp, -1]] as [number, boolean, number][]) { const f = (th + 2) * 3, w = sw ? 1 : lerp(0.25, 0.75, slow); limb(this.mo.off, a.lq, P, G, a.sc, th, 0, P[f] + ex * w, P[f + 1] + (sw ? 0.07 * big * slow : 0), P[f + 2] + ez * w, s + c * sd * 0.12, 0.05, c - s * sd * 0.12, 1); }
  }
  private knock(ra: Rag, rb: Rag | null, v: number, pa: number, pb: number, x: number, y: number, z: number) {
    const a = this.all[ra.id], b = rb ? this.all[rb.id] : null;
    // no hit is worth more than the speed they come together at: two bodies wedged against each other press hard without any blow
    { const sp = (r: Rag, q: Ath, i: number, k: number) => (r.mode === 2 ? r.was[i * 3 + k] : k === 0 ? q.vx : k === 2 ? q.vz : 0); let c = 0; for (let k = 0; k < 3; k++) c += (sp(ra, a, pa, k) - (rb && b ? sp(rb, b, pb, k) : 0)) ** 2; v = Math.min(v, Math.sqrt(c) * 1.05); if (v < 0.5) return; }
    if (this.bumps.length < 24) this.bumps.push({ a, b, v, x, y, z, kind: !b ? 'ground' : pa === 2 || pb === 2 ? 'helmet' : 'pads' });
    if (b && a.team !== b.team) for (const [q, o] of [[a, b], [b, a]] as const) if (q.mode === 'hit' && !q.aim && !q.fell) { const st = 0.55 + 0.75 * q.brk + q.pow * 0.4, k = clamp((v * o.b.m) / q.b.m - 0.5, 0, 6); q.rag.support = Math.max(0, q.rag.support - (0.085 * k) / st); q.rag.upright = Math.max(0.05, q.rag.upright - (0.1 * k) / st); }
    if (!b) return; const s = a.mode === 'hit' ? b : a, by = s === b ? a : b; // somebody on his feet that a loose body ran into: a good knock takes him down too
    if ((s.mode === 'up' || (s.mode === 'rise' && s.canRise && v > 1.5)) && by.mode === 'hit') { const p = s === b ? pb : pa, legs = p >= 7, m = by.b.m / s.b.m; if (v * m > (legs ? 1.5 : 2.6) && s.hop <= 0) { if (this.loose(s)) { s.aim = null; s.rag.support = legs ? 0.45 : 0.85; s.rag.upright = legs ? 0.5 : 0.9; s.by = by; if (by.team !== s.team) s.touched = true; } } else { s.jolt((by.vx - s.vx) * 0.35 * m, (by.vz - s.vz) * 0.35 * m); s.vx += clamp(by.vx - s.vx, -1, 1) * 0.12 * m; s.vz += clamp(by.vz - s.vz, -1, 1) * 0.12 * m; } }
    else if (b.team !== a.team) { a.touched = b.touched = true; }
  }
  /** men on their feet can't be in the same place; opponents push */
  private shove(dt: number) {
    const A_ = this.ath; for (let i = 0; i < A_.length; i++) for (let j = i + 1; j < A_.length; j++) {
      const a = A_[i], b = A_[j]; if (a.mode !== 'up' || b.mode !== 'up') continue; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, foe = a.team !== b.team, bl = a.blk && a.blk === b.blk, R_ = bl ? GAP + 0.04 : foe ? 0.62 : 0.56; if (d2 > R_ * R_ || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, ma = a.b.m, mb = b.b.m, M = ma + mb, pen = (R_ - d) * (bl ? 0.7 : foe ? 0.35 : 0.2); a.x -= nx * pen * (mb / M); a.z -= nz * pen * (mb / M); b.x += nx * pen * (ma / M); b.z += nz * pen * (ma / M);
      const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (vn < 0) { const J = (-vn * ma * mb) / M * (foe ? 1 : 0.6); a.vx -= (nx * J) / ma; a.vz -= (nz * J) / ma; b.vx += (nx * J) / mb; b.vz += (nz * J) / mb; if (vn < -0.8) { const k = Math.min(3.5, -vn) * (bl ? 0.35 : 0.8); a.jolt(-nx * k * (mb / M) * 2, -nz * k * (mb / M) * 2); b.jolt(nx * k * (ma / M) * 2, nz * k * (ma / M) * 2); } if (foe && vn < -2.2 && !bl) this.bumps.push({ a, b, v: -vn, x: (a.x + b.x) / 2, y: 1.2, z: (a.z + b.z) / 2, kind: 'pads' }); }
    }
    for (let i = this.blocks.length - 1; i >= 0; i--) this.wrestle(this.blocks[i], dt);
  }
  /** hands on: a blocker takes up a rusher */
  engage(a: Ath, b: Ath) {
    if (a.blk || b.blk || a.mode !== 'up' || b.mode !== 'up' || b.free > 0) return false; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, cl = ((a.vx - b.vx) * dx + (a.vz - b.vz) * dz) / d; const k = { a, b, t: 0, shed: 0, win: 0 }; a.blk = b.blk = k; this.blocks.push(k); if (cl > 1.5) this.bumps.push({ a, b, v: cl, x: (a.x + b.x) / 2, y: 1.2, z: (a.z + b.z) / 2, kind: 'pads' });
    // a big collision with a lighter or slower man puts him on his back
    const pa = a.b.m * a.b.str * Math.max(0, (a.vx * dx + a.vz * dz) / d), pb = b.b.m * b.b.str * Math.max(0, -(b.vx * dx + b.vz * dz) / d); if (cl > 4.2) { const lose = pa > pb ? b : a, r = Math.max(pa, pb) / (Math.min(pa, pb) + 160); if (r > 1.35 && this.rng.chance(0.42 * smooth(1.3, 3, r) + 0.12)) { const w = lose === a ? b : a; this.loose(lose); lose.rag.support = 0.3; lose.rag.upright = 0.35; lose.by = w; const J = w.b.m * 0.9; lose.rag.b[1].applyImpulse({ x: (lose.x - w.x) / d * J, y: 8, z: (lose.z - w.z) / d * J }, true); w.slow = 0.25; return true; } }
    return true;
  }
  private wrestle(k: Block, dt: number) {
    const { a, b } = k; k.t += dt; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d; if (d > 1.55 || a.mode !== 'up' || b.mode !== 'up') { this.unblock(a); if (a.mode === 'up') { a.hlT = a.hrT = 0; a.spine = 0; } if (b.mode === 'up') { b.hlT = b.hrT = 0; b.spine = 0; } return; }
    // legs against legs: the push each can make, and who has the angle
    const fa = a.b.m * a.b.str * a.hold * 6.2 * a.lev * clamp(1.1 - a.tired * 0.4, 0.5, 1.1), fb = b.b.m * b.b.str * b.brk * 6.0 * clamp(1.1 - b.tired * 0.4, 0.5, 1.1), M = a.b.m + b.b.m, wa = Math.hypot(a.wx, a.wz) > 0.5 ? 1 : 0.7, wb = b.free > 0 ? 0 : 1, net = ((fa * wa - fb * wb) / M) * dt * (a.lev > 1.1 ? 0.95 : 0.5); a.vx += nx * net; a.vz += nz * net; b.vx += nx * net; b.vz += nz * net;
    // the grip on his pads drags him with the blocker sideways, as long as it lasts
    const tx = -nz, tz = nx, vt = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz, hold = k.shed > 0 ? 0 : clamp(vt, -1, 1) * 4.6 * a.hold * a.b.str * dt; b.vx -= tx * hold; b.vz -= tz * hold; a.vx += tx * hold * 0.7; a.vz += tz * hold * 0.7;
    const dr = Math.exp(-dt * 1.6); a.vx *= dr; a.vz *= dr; b.vx *= dr; b.vz *= dr; if (d > GAP) { const pull = (d - GAP) * 5 * dt; a.vx += nx * pull; a.vz += nz * pull; }
    if (k.shed > 0) { k.shed -= dt; if (k.shed <= 0) { this.unblock(a); b.free = 1.1; a.stun = 0.35; a.hlT = a.hrT = b.hlT = b.hrT = 0; a.spine = b.spine = 0; return; } } else { const e = (b.brk * b.b.str) / (a.hold * a.b.str), rate = (1.8 / a.lev ** 6.5) * e ** 3 * smooth(0.6, 2.4, k.t) + (Math.abs(vt) > 1.6 ? 0.5 * e : 0); if (this.rng.chance(rate * dt)) k.shed = 0.28; }
    // hands to pads
    const lo = 0.02; for (const [p, q] of [[a, b], [b, a]] as const) { q.at(o3, B.chest, -0.13, lo, 0.19); q.at(p3, B.chest, 0.13, lo, 0.19); const l = p.hl, r = p.hr; l[0] = o3[0]; l[1] = o3[1]; l[2] = o3[2]; r[0] = p3[0]; r[1] = p3[1]; r[2] = p3[2]; const sh = k.shed > 0 && p === b; p.hlT = sh ? 0.3 : 0.95; p.hrT = 0.95; if (sh) { r[1] += 0.45; } p.spine = 0; p.churn = 1; { const s = p === a ? 1 : -1, w = 0.05 + 0.1 * clamp(-s * (a.vx * nx + a.vz * nz), -1, 1); /* the one giving ground leans in harder */ p.brace[0] = nx * s * w; p.brace[1] = nz * s * w; } p.crouch = 0.78; p.crouchW = 0.7; p.face = Math.atan2(q.x - p.x, q.z - p.z); }
  }
  /** a loose body still playing: what its muscles are after */
  private fight(a: Ath, dt: number) {
    const r = a.rag; a.hitT += dt; const up = !a.fell; r.vx = a.wx; r.vz = a.wz;
    if (a.aim && a.aim.mode === 'hit' && up && !this.dead) {
      // the tackler: shoulder in, arms round, then his weight
      const c = a.aim, cr = c.rag, k = this.phys.grips.filter((g) => g.by === r).length, dx = cr.pos[3] - r.pos[3], dz = cr.pos[5] - r.pos[5], d = Math.hypot(dx, dz) || 1; a.wrapT += k ? dt : 0; const low = a.dive ? 0.35 : 0;
      /* from in front he runs his feet through him; from the side or behind he closes, then sits down on him and lets his weight do it */ const wr = smooth(0, 0.14, a.wrapT), hang = k ? lerp(1 - wr, 0.9, a.square) : 1, go = k ? lerp(1.0, 2.6, a.square) : 3.4; r.vx = cr.cv[0] * hang + (dx / d) * go; r.vz = cr.cv[2] * hang + (dz / d) * go; a.spine = lerp(0.62, 0.42, k ? wr : 0) + low; a.face = Math.atan2(dx, dz); a.elbow = 0.3; const sx = dz / d, sz = -dx / d, y = cr.pos[1] + 0.12 - low * 0.8; for (const [h, s] of [[a.hl, 1], [a.hr, -1]] as const) { const cl = smooth(0.75, 0.42, d), w = k > 1 ? 0.06 : lerp(0.27, 0.13, cl), in_ = k > 1 ? 0.22 : lerp(0.02, 0.23, cl); /* wide on the way in, then shut behind him */ h[0] = cr.pos[0] + sx * s * w + (dx / d) * in_; h[1] = y + s * 0.03; h[2] = cr.pos[2] + sz * s * w + (dz / d) * in_; } a.hlT = a.hrT = 1; if (a.hitT < 0.3) a.hlW = a.hrW = 1; r.arms = a.hitT < 0.3 ? 2.4 : 1.7;
      if (k < 2 && a.hitT < 1.1) for (const hand of [4, 6]) { const q = hand === 4 ? 0.3 : -0.3; qrot(T3, 0, r.rot, hand * 4, q * r.sc, 0, 0); const hx = r.pos[hand * 3] + T3[0], hy = r.pos[hand * 3 + 1] + T3[1], hz = r.pos[hand * 3 + 2] + T3[2]; let best = 0.33, bp = -1, bx = 0, by = 0, bz = 0; for (const p of [0, 1, 7, 9, 8, 10]) for (const cc of CAPS[p]) { // nearest point on the capsule
              qrot(T3, 0, cr.rot, p * 4, cc[0] * cr.sc, cc[1] * cr.sc, cc[2] * cr.sc); const ax = cr.pos[p * 3] + T3[0], ay = cr.pos[p * 3 + 1] + T3[1], az = cr.pos[p * 3 + 2] + T3[2]; qrot(T3, 0, cr.rot, p * 4, (cc[3] - cc[0]) * cr.sc, (cc[4] - cc[1]) * cr.sc, (cc[5] - cc[2]) * cr.sc); const l = T3[0] ** 2 + T3[1] ** 2 + T3[2] ** 2 + 1e-6, t = clamp(((hx - ax) * T3[0] + (hy - ay) * T3[1] + (hz - az) * T3[2]) / l, 0, 1); let nx = hx - ax - T3[0] * t, ny = hy - ay - T3[1] * t, nz = hz - az - T3[2] * t; const e = Math.hypot(nx, ny, nz) || 1e-4, g = e - cc[6] * cr.sc; if (g < best) { best = g; bp = p; const s = (cc[6] * cr.sc) / e; bx = ax + T3[0] * t + nx * s; by = ay + T3[1] * t + ny * s; bz = az + T3[2] * t + nz * s; } }
            if (bp >= 0) { const rel = Math.hypot(r.cv[0] - cr.cv[0], r.cv[2] - cr.cv[2]), sure = a.tk * (1 - 0.06 * Math.max(0, rel - 2)) * (c.stiff === a ? 0.35 : 1) * (c.spin > 0 ? 0.3 : 1) * (1 - 0.35 * c.pow); if (this.rng.chance(sure * 34 * dt)) this.phys.grab(r, hand, cr, bp, bx, by, bz, (520 + 760 * a.tk) * a.b.str * (0.75 + 0.5 * this.rng.next())); } }
      r.support = k ? Math.max(lerp(0.14, 0.4, a.square), r.support - dt * (1.5 + 0.7 * k) * lerp(1, 0.35, a.square)) : r.support - dt * 0.55; r.upright = k ? Math.max(0.12, r.upright - dt * lerp(1.8, 0.9, a.square)) : r.upright; r.drive = 1.25; r.tone = 1; if (!k && a.hitT > 0.6) r.tone = Math.max(0.35, r.tone - dt * 1.4);
    } else if (up) {
      // hit: he fights to stay on his feet while his balance lasts
      const h = r.held, g0 = h ? this.phys.grips.find((g) => g.to === r) : undefined, hb = g0 ? this.all[g0.by.id] : null; /* (a hand may have let go since the count was made) */ { a.dragT = hb && hb.square < 0.4 ? a.dragT + dt : Math.max(0, a.dragT - dt * 2); const k = 1 - BRAKE * smooth(0.02, 0.4, a.dragT); r.vx *= k; r.vz *= k; } r.arms = 1; if (a.carry && !a.stiff) { a.cover(); r.arms = 1.3; } const st = 0.35 + 0.9 * a.brk; r.support = clamp(r.support - dt * (h ? ((WEAR * h * h ** 0.2) / st) * (0.7 + 0.1 * Math.hypot(r.cv[0], r.cv[2])) * (this.phys.grips.some((g) => g.to === r && g.part >= 7) ? 1.7 : 1) * /* somebody off his feet and hanging on: he's dragging him */ (this.phys.grips.some((g) => g.to === r && (g.by.support < 0.2 || g.by.limp)) ? HANG : 1) * /* held from behind or the side at speed, he can't bring his legs through */ (hb && hb.square < 0.4 ? 1 + TRIP * Math.max(0, Math.hypot(r.cv[0], r.cv[2]) - 4.5) : 1) : -0.22) - dt * 0.9 * smooth(0.5, 1.1, r.tilt), 0, 1); { /* driven back by a man running through him, he can't get his feet under himself again */ const by = this.phys.grips.find((g) => g.to === r), q = by ? this.all[by.by.id] : null, back = q && q.square > 0.4 ? smooth(1.2, -1.2, r.cv[0] * Math.sin(a.yaw) + r.cv[2] * Math.cos(a.yaw)) * q.square : 0; r.upright = clamp(r.upright - dt * (h ? (WEAR * 0.8 * h) / st + back * 2.6 : -0.25), 0.05, 1); r.support = Math.max(0, r.support - dt * back * 1.1); } r.drive = clamp(0.72 - 0.13 * h + a.pow * 0.25, 0.3, 1.0) * a.want; r.tone = 1; if (a.dive) { /* he left his feet: they can't hold him up again */ r.support = 0; r.upright = Math.min(r.upright, 0.12); }
    }
    if (this.dead) { r.support = Math.max(0, r.support - dt * (r.held ? 1.1 : 0)); if (r.held === 0 && !a.fell && r.tilt < 0.7) { r.support = Math.min(1, r.support + dt * 2); r.upright = 1; } a.wx *= 0.94; a.wz *= 0.94; }
    if (r.ground < 0.02 || r.tilt > 1.25) { a.fell += dt; }
    r.limp = a.fell > 0 || a.dive > 0 || r.support < 0.05; if (a.fell) { a.restT += dt; r.support = Math.max(0, r.support - dt * 6); r.upright = Math.max(0, r.upright - dt * 6); r.tone = Math.max(0.13, r.tone - dt * 2.2); a.hlT = a.hrT = 0; a.spine *= 0.95; if (a.hitT > 0.5 && a.restT > 0.35) for (const g of this.phys.grips) if (g.by === r) g.max *= Math.exp(-dt * (this.dead ? 5 : 1.2)); a.stiff = null; }
  }
  private after(a: Ath, dt: number) {
    const r = a.rag, s = Math.hypot(r.cv[0], r.cv[1], r.cv[2]); if (!a.fell) {
      const mine = this.phys.grips.some((g) => g.by === r), ok = !a.dive && r.held === 0 && !mine && r.tilt < 0.6 && r.pos[1] > 0.72 * a.sc && a.hitT > 0.25; a.calm = ok ? a.calm + dt : 0; if (a.calm > (a.aim ? 0.3 : 0.24)) { this.stand(a); } return; }
    if (s < 0.55 && r.ground < 0.09) a.calm += dt; else a.calm = Math.max(0, a.calm - dt); if (a.calm > (this.dead ? 0.55 : 0.12) && a.canRise && (r.held === 0 || a.calm > 1.2)) { const over = this.ath.some((c) => c !== a && c.mode === 'hit' && Math.hypot(c.x - a.x, c.z - a.z) < 0.7 && c.rag.pos[4] > r.pos[4] + 0.12); if (!over || a.calm > 1.7) { this.phys.settle(r); a.aim = null; a.fell = 0; a.dive = 0; a.pow = 0; a.rise(this.dead ? 1.25 + (a.id % 5) * 0.08 : 2.3); } }
  }
  /** kept his feet: back to running */
  stand(a: Ath) { const r = a.rag; this.phys.settle(r); a.mode = 'up'; a.aim = null; a.stiff = null; a.dive = 0; a.hlT = a.hrT = 0; a.spine = 0; a.elbow = 0; a.vx = r.cv[0]; a.vz = r.cv[2]; const c = Math.cos(a.yaw), s = Math.sin(a.yaw), h = a.an.hip; a.x = a.P[0] - (h[0] * c + h[2] * s) * a.sc * 0.6; a.z = a.P[2] - (-h[0] * s + h[2] * c) * a.sc * 0.6; a.an.half = 0.16; a.adopt(); a.free = 0.5; }
  /** leave the feet, stretched out */
  leap(a: Ath, dx: number, dz: number, v: number, up: number) { if (!this.loose(a)) return; const r = a.rag; for (let p = 0; p < NP; p++) { const l = r.b[p].linvel(); r.b[p].setLinvel({ x: l.x * 0.4 + dx * v * 0.75, y: up, z: l.z * 0.4 + dz * v * 0.75 }, true); } const k = 1.5; r.b[0].setAngvel({ x: dz * k, y: 0, z: -dx * k }, true); r.b[1].setAngvel({ x: dz * k * 1.6, y: 0, z: -dx * k * 1.6 }, true); r.support = 0; r.upright = 0.15; a.dive = 1; a.spine = 0.3; const y = 0.75; a.hl[0] = a.x + dx * 1.6; a.hl[1] = y; a.hl[2] = a.z + dz * 1.6; a.hr[0] = a.hl[0]; a.hr[1] = y; a.hr[2] = a.hl[2]; a.hlT = a.hrT = 1; }
  /** clear the field for the next play */
  reset() { for (const a of this.ath) { if (a.rag.mode === 2) this.phys.settle(a.rag); this.unblock(a); a.mode = 'up'; a.aim = null; a.by = null; a.touched = false; a.fell = 0; a.over = null; a.root = false; a.spin = 0; a.hlT = a.hrT = a.hlW = a.hrW = 0; a.spine = a.side = 0; a.elbow = 0; a.carry = 0; a.free = 0; a.stun = 0; a.slow = 0; a.pow = 0; a.stiff = null; a.stiffT = 0; a.dive = 0; a.hop = a.hopV = 0; a.want = 1; a.face = null; a.look = null; a.effort = 1; a.canRise = true; a.an.stop(); a.an.hold(null); a.over = null; a.churn = 0; a.crouch = 0.93; a.crouchW = 0.12; } this.phys.grips.length = 0; this.blocks.length = 0; this.dead = false; }
}
export { W, PB };
