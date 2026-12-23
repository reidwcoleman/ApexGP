import { B, NB, type Motion } from '../hardcount/motion.ts';
import { Body, limb } from '../hardcount/body.ts';
import { setHand } from './moves.ts';
import { clamp, lerp, qexp, qmul, qrot, smooth, wrap } from '../hardcount/m.ts';
import { BALL_R, G, HALF_L, HALF_W, type Ball, type V3 } from './ball.ts';
import type { Player } from './teams.ts';
/**
 * Somebody on the floor. The legs and trunk come from captured basketball (the shared Body: grip, push, motion matching); this adds the
 * hands and the ball. A dribble is real: the hand pushes the ball, the floor sends it back, and between the two nobody has hold of it.
 */
export type Act = 'none' | 'shot' | 'finish' | 'dunk' | 'fake' | 'contest' | 'pass' | 'catch' | 'down' | 'free' | 'rest';
export type Move = 'cross' | 'legs' | 'behind' | 'spin' | 'hesi';
const o3 = [0, 0, 0], tv = new Float64Array(12), KEEP = new Float32Array(8);
export class Man extends Body {
  team = 0; p: Player; act: Act = 'none'; actT = 0; actV = 0;
  /** the hand on the ball, 1 left or -1 right (as the bones have it), and which half of a dribble this is */
  hand = -1; phase: 'ride' | 'push' | 'fly' = 'ride'; phT = 0; flyT = 0.5; live = false; picked = false; rideY = 0.9; mv: Move | null = null; mvN = 0; mvCd = 0; from: V3 = [0, 0, 0];
  /** off balance: seconds left of not being able to push properly */
  off = 0; /** how he feels about it: -1 to 1, and whether he's yelling */ joy = 0; shout = 0; stealT = 0; stealCd = 0; screen = false; box: Man | null = null; reach: V3 | null = null; reachW = 0; guard = 0; up = 0; landT = 0;
  constructor(id: number, p: Player, team: number, mo: Motion) { super(id, p.b, mo); this.p = p; this.team = team; this.elbow = 0.1; }
  /** where a hand is now: the palm, not the wrist */
  palm(h: number, o: number[] = [0, 0, 0]) { return this.at(o, h > 0 ? B.handL : B.handR, h * 0.085, -0.03, 0.01); }
  get air() { return this.hop > 0.01; }
  /** highest he gets off the floor, flat-footed or on the run, m */
  leap(run: number) { return (0.46 + 0.42 * this.p.s.hops + 0.1 * clamp(run / 5, 0, 1)) * (1 - 0.12 * this.tired); }
  jump(h: number) { if (this.hop > 0) return; this.hopV = Math.sqrt(2 * G * h); this.hop = 0.001; }
  /** how high his fingers go standing still */
  get stand() { return this.b.h * 1.31; }
  // how he holds himself: hips no higher than, feet no closer than, back bent, weight over one side; asked for afresh every step
  hipTo = 9; wide = 0; bend = 0; sway = 0; private sinkV = 0; private wideV = 0; private bendV = 0; private swayV = 0;
  /** which way each palm faces and its fingers point (0 left, 1 right), and how surely */
  pn = [[0, 0, 0], [0, 0, 0]]; pf = [[0, 0, 0], [0, 0, 0]]; pT = [0, 0]; private pW = [0, 0]; curl = [0.3, 0.3];
  /** the hand that finishes, and the pace of the move he's in */
  sh = -1; private pace = 1; private flew = false; private due = '';
  /** one of the set moves, from the feet up */
  move_(name: string, rate: number, mir = 0, from = 0) { this.an.play(name, rate, mir, from); this.pace = rate; this.flew = false; this.sh = mir ? 1 : -1; }
  /** and one from the waist up, over whatever the legs are doing; waits its turn if he's busy */
  lay(name: string, rate = 1, from = 0, mir = 0) { if (this.an.clip) { this.due = name; return; } const c = this.mo.act[name]; this.over = { a: c.a, f: c.a + from, end: c.a + c.l - 2, rate, w: 0, go: 0, done: false, yaw: 0, free: true, mir }; }
  /** point a palm (n) and its fingers (f), in the world */
  aim(h: number, n: number[], f: number[], w = 1, curl = 0.25) { const i = h > 0 ? 0 : 1; this.pn[i] = n; this.pf[i] = f; this.pT[i] = w; this.curl[i] = curl; }
  /** where a ball sits in this hand */
  inHand(h: number, o: number[] = [0, 0, 0]) { return this.at(o, h > 0 ? B.handL : B.handR, h * 0.095, -(BALL_R + 0.02) / this.sc, 0); }
  override animate(dt: number, rx = this.x, rz = this.z, vx = this.vx, vz = this.vz) {
    // in the air, the move is paced so that he lands when it lands
    const c = this.an.clip; if (this.hop > 0) this.flew = true;
    if (c?.off !== undefined && c.land !== undefined) { const f = this.an.f - c.a; let r = this.pace; if (this.hop > 0 && f >= c.off - 1 && !(this.act === 'shot' && f < c.go!)) { const T = (this.hopV + Math.sqrt(Math.max(0, this.hopV * this.hopV + 19.62 * this.hop))) / 9.81; r = clamp((c.land - f) / Math.max(0.02, 30 * T), 0.15, 3); } else if (this.flew && this.hop <= 0 && f < c.land) r = 4; this.an.clipRate = r; }
    if (this.due && !c) { const n = this.due; this.due = ''; this.lay(n); }
    super.animate(dt, rx, rz, vx, vz); this.palms(dt);
  }
  private palms(dt: number) { for (let i = 0; i < 2; i++) { this.pW[i] += (this.pT[i] - this.pW[i]) * Math.min(1, dt * 13); this.pT[i] = 0; if (this.pW[i] > 0.03) setHand(this.mo.off, this.lq, this.P, this.G, this.sc, i ? -1 : 1, this.pn[i], this.pf[i], this.pW[i], this.curl[i]); } }
  /** sit into it: hips down, feet apart, chest over the ball. The feet stay where the captures put them, or a little wider */
  protected override settle(dt: number) {
    const { P, G, sc } = this, free = this.an.clip || this.an.stance || this.hop > 0 || this.spin > 0 ? 0 : 1, k = free * (1 - 0.7 * smooth(3.2, 6.2, this.speed)), c = Math.cos(this.yaw), s = Math.sin(this.yaw), e = Math.min(1, dt * 7), aL = B.footL * 3, aR = B.footR * 3, side = (P[aL] - P[aR]) * c - (P[aL + 2] - P[aR + 2]) * s;
    this.sinkV += (k * clamp(P[1] - this.hipTo * sc, 0, 0.2) - this.sinkV) * e; this.wideV += (k * clamp((this.wide * sc - side) / 2, 0, 0.17) - this.wideV) * Math.min(1, dt * 5); this.bendV += (k * this.bend - this.bendV) * e; this.swayV += (k * this.sway - this.swayV) * Math.min(1, dt * 9); const d = this.sinkV, w = this.wideV, b = this.bendV, q = this.swayV; if (d + w + Math.abs(b) + Math.abs(q) < 0.006) return;
    const F = [P[aL], P[aL + 1], P[aL + 2], P[aR], P[aR + 1], P[aR + 2]]; KEEP.set(G.subarray(B.footL * 4, B.footL * 4 + 4), 0); KEEP.set(G.subarray(B.footR * 4, B.footR * 4 + 4), 4); for (let i = 0; i < NB; i++) { P[i * 3] += c * q; P[i * 3 + 1] -= d; P[i * 3 + 2] -= s * q; }
    if (Math.abs(b) > 0.01) { qexp(tv, 0, c * b, 0, -s * b); for (let i = 1; i < 16; i++) { const j = i * 3; qrot(tv, 4, tv, 0, P[j] - P[0], P[j + 1] - P[1], P[j + 2] - P[2]); for (let m = 0; m < 3; m++) P[j + m] = P[m] + tv[4 + m]; qmul(tv, 8, tv, 0, G, i * 4); for (let m = 0; m < 4; m++) G[i * 4 + m] = tv[8 + m]; } qexp(tv, 0, -c * b * 0.75, 0, s * b * 0.75); qmul(tv, 8, tv, 0, G, B.head * 4); for (let m = 0; m < 4; m++) G[B.head * 4 + m] = tv[8 + m]; }
    for (const [t, o, sd] of [[B.thighL, 0, 1], [B.thighR, 3, -1]]) { G.set(KEEP.subarray(o ? 4 : 0, o ? 8 : 4), (t + 2) * 4); limb(this.mo.off, this.lq, P, G, sc, t, 0, F[o] + c * w * sd, F[o + 1], F[o + 2] - s * w * sd, s + c * sd * (0.2 + w * 3), 0.05, c - s * sd * (0.2 + w * 3), 1); }
  }
  begin(a: Act) { this.act = a; this.actT = 0; }
  end() { this.act = 'none'; this.actT = 0; this.an.stop(); this.root = false; this.hlT = this.hrT = 0; }
  /** the ball place he wants his dribbling hand to be when it comes up: beside the hip, away from whoever guards him */
  spot(h: number, t: number, o: V3): V3 { const y = this.yaw + this.yawV * t * 0.5, c = Math.cos(y), s = Math.sin(y), sp = this.speed, m = this.mv, sx = h * (0.31 + 0.012 * Math.min(sp, 4) + this.wideV * 0.4) * this.sc, fw = (m === 'behind' ? -0.2 : m === 'legs' ? 0.03 : 0.15 + 0.034 * Math.min(sp, 7)) * this.sc, x = this.x + this.vx * t, z = this.z + this.vz * t; o[0] = clamp(x + sx * c + fw * s, -HALF_L + 0.14, HALF_L - 0.14); o[1] = this.rideY; o[2] = clamp(z - sx * s + fw * c, -HALF_W + 0.14, HALF_W - 0.14); return o; }
  /** start (or carry on) with the ball on the hand */
  take(b: Ball) { this.live = true; this.picked = false; this.phase = 'ride'; this.phT = 0; this.from = [...b.p]; }
  /** one step of a live dribble. Returns false if the ball got away from the hand */
  dribble(b: Ball, dt: number): boolean {
    this.phT += dt; const low = this.crouch < 0.8 || (!!this.mv && this.mv !== 'hesi'), want = clamp((this.mv && this.mv !== 'hesi' && this.mv !== 'spin' ? 0.68 : low ? 0.80 : 0.91 + 0.012 * this.speed) * this.sc, 0.58, 1.14); this.rideY += (want - this.rideY) * Math.min(1, dt * 7);
    if (this.phase === 'fly') { // nobody has it: down, off the floor, and back up to the hand
      const near = this.phT / this.flyT, s = this.spot(this.hand, Math.max(0, this.flyT - this.phT), [0, 0, 0]); if (near > 0.35) { const k = smooth(0.45, 0.85, near); this.onTop(this.hand, lerp(s[0], b.p[0], k), Math.max(b.p[1], this.rideY - 0.04), lerp(s[2], b.p[2], k)); } else this.onTop(this.hand, s[0], this.rideY - 0.1 * (1 - near / 0.35), s[2]);
      // on the way up the fingers are already round it: they can draw it in, within reason, when he has turned or stopped since the push
      const left = this.flyT - this.phT; if (near > 0.45 && b.v[1] > -0.2) { const T = Math.max(0.07, left), q = this.spot(this.hand, Math.max(0, left), [0, 0, 0]), wx = (q[0] - b.p[0]) / T - b.v[0], wz = (q[2] - b.p[2]) / T - b.v[2], l = Math.hypot(wx, wz) || 1, k = Math.min(1, (34 * dt) / l); b.v[0] += wx * k; b.v[2] += wz * k; }
      if (this.phT > this.flyT * 0.6 && b.v[1] >= -0.2 && (b.p[1] >= this.rideY - 0.05 || b.v[1] < 0.35)) { const d = Math.hypot(b.p[0] - this.x, b.p[2] - this.z); if (d > 1.25 * this.sc || b.p[1] < 0.2) { if (this.phT > this.flyT + 0.45) return d < 1.7 && b.p[1] < 1.4 ? (this.take(b), true) : false; } else { this.phase = 'ride'; this.phT = 0; this.from = [...b.p]; } }
      if (this.phT > this.flyT + 0.5) { if (Math.hypot(b.p[0] - this.x, b.p[2] - this.z) > 1.7) return false; this.take(b); } return true;
    }
    // on the hand: it gives with the ball, then pushes it down again
    const T = this.mv ? 0.07 : 0.13, u = clamp(this.phT / T, 0, 1), s = this.spot(this.hand, 0, [0, 0, 0]), k = smooth(0, 1, u), px = lerp(this.from[0] + this.vx * this.phT, s[0], k), pz = lerp(this.from[2] + this.vz * this.phT, s[2], k), py = lerp(this.from[1], this.rideY, k) + 0.045 * Math.sin(u * Math.PI); b.v = [this.vx, 0, this.vz]; b.p = [px, py, pz];
    // never farther from the shoulder than his arm is long: a ball out there is drawn in
    { const j = (this.hand > 0 ? B.uarmL : B.uarmR) * 3, sx = this.P[j] + this.vx * dt, sy = this.P[j + 1], sz = this.P[j + 2] + this.vz * dt, d = Math.hypot(px - sx, py - sy, pz - sz), r = 0.56 * this.sc; if (d > r) { const w = (r / d) * k + 1 - k; b.p = [sx + (px - sx) * w, Math.max(0.35, sy + (py - sy) * w), sz + (pz - sz) * w]; } }
    this.onTop(this.hand, b.p[0], b.p[1], b.p[2]);
    if (u >= 1) this.push(b); return true;
  }
  /** push it at the floor so that it comes back up under a hand (this one, or the other) */
  push(b: Ball) {
    const m = this.mv, to = m && m !== 'hesi' ? -this.hand : this.hand, y0 = b.p[1] - BALL_R, up = this.rideY - BALL_R, e = 0.80, vb = Math.sqrt(2 * G * (up + 0.03)) / e, vd = -Math.sqrt(Math.max(0.6, vb * vb - 2 * G * y0)), t1 = (vb + vd) / G, t2 = (vb * e - Math.sqrt(Math.max(0, (vb * e) ** 2 - 2 * G * up))) / G; this.flyT = t1 + t2;
    const s = this.spot(to, this.flyT, [0, 0, 0]), vx = (s[0] - b.p[0]) / this.flyT, vz = (s[2] - b.p[2]) / this.flyT; // rolling spin, so the floor takes nothing off its way along
    b.v = [vx, vd, vz]; b.w = [vz / BALL_R, 0, -vx / BALL_R]; this.hand = to; this.phase = 'fly'; this.phT = 0; if (m) { this.mvN -= 1; if (this.mvN <= 0) this.mv = null; }
  }
  handTo(h: number, p: number[]) { const a = h > 0 ? this.hl : this.hr; a[0] = p[0]; a[1] = p[1]; a[2] = p[2]; if (h > 0) this.hlT = 1; else this.hrT = 1; }
  /** palm on top of the ball: the wrist sits a little behind and above it */
  onTop(h: number, x: number, y: number, z: number) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.handTo(h, [x - s * 0.075, y + BALL_R + 0.035, z - c * 0.075]); if (h > 0) this.hlW = Math.max(this.hlW, 0.75); else this.hrW = Math.max(this.hrW, 0.75); this.aim(h, [s * 0.12, -1, c * 0.12], [s, this.phase === 'fly' && this.phT < 0.12 ? -0.75 : -0.12, c], 1, 0.22); }
  /** both hands round a held ball */
  cup(b: Ball) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), r = BALL_R + 0.025, k = 0.075; for (const h of [1, -1]) { this.handTo(h, [b.p[0] + h * c * r - s * k, b.p[1] - 0.02, b.p[2] - h * s * r - c * k]); this.aim(h, [-h * c + s * 0.25, 0.05, h * s + c * 0.25], [s * 0.95 + h * c * 0.05, 0.35, c * 0.95 - h * s * 0.05], 1, 0.15); } }
  /** where a held ball sits: in front of the chest, on the side away from trouble */
  hold(o: V3, side = 0, y = 1.12, out = 0.34): V3 { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.sc; o[0] = this.x + (side * c + out * s) * k; o[1] = y * k + this.hop; o[2] = this.z + (-side * s + out * c) * k; return o; }
  toward(x: number, z: number) { return Math.atan2(x - this.x, z - this.z); }
  facing(x: number, z: number) { return Math.cos(wrap(this.toward(x, z) - this.yaw)); }
  dist(x: number, z: number) { return Math.hypot(x - this.x, z - this.z); }
}
export { NB, o3 };
