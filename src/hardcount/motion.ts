import { clamp, qexp, qlog, qmix, qmul, qnorm, qrot, wrap, type A } from './m.ts';
/**
 * Motion matching over the captured database (tools/hardcount/motion.py): several times a second each player looks through every moment
 * of every capture for the one whose feet, speed and coming path fit best, and carries on from there; the jump is taken up by an offset
 * that dies away (inertial blending), so nothing is ever cross-faded.
 */
export const NB = 24;
export const B = { hips: 0, spine1: 1, spine2: 2, chest: 3, neck: 4, head: 5, clavL: 6, uarmL: 7, farmL: 8, handL: 9, fingL: 10, clavR: 11, uarmR: 12, farmR: 13, handR: 14, fingR: 15, thighL: 16, shinL: 17, footL: 18, toeL: 19, thighR: 20, shinR: 21, footR: 22, toeR: 23 } as const;
export const MIR = [0, 1, 2, 3, 4, 5, 11, 12, 13, 14, 15, 6, 7, 8, 9, 10, 20, 21, 22, 23, 16, 17, 18, 19];
export const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 3, 11, 12, 13, 14, 0, 16, 17, 18, 0, 20, 21, 22];
/** file column of each bone (fingers aren't in the captures) */
const COL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, -1, 10, 11, 12, 13, -1, 14, 15, 16, 17, 18, 19, 20, 21];
export interface Clip { n: string; t: string; a: number; l: number; go?: number; /** made here, not captured: leaves the floor, meets it again, feet that hold where they land */ off?: number; land?: number; lock?: boolean; /** goes round and round; its last frame is its first */ loop?: boolean }
/** how much better anything else has to fit before a man at speed leaves the studied stride */
const LIKE = +((globalThis as { LIKE?: number }).LIKE ?? 1.5), NF = 27, T3 = [6, 12, 20];
/** how much each number counts: path, facing, feet, feet's speed, own speed, hip height */
const WT = [1.1, 1.1, 1.2, 1.2, 1.0, 1.0, .9, .9, .9, .9, .7, .7, .75, .45, .75, .75, .45, .75, .42, .3, .42, .42, .3, .42, 1.2, 1.2, 1.0];
export class Motion {
  fps = 30; frames = 0; clips: Clip[] = []; act: Record<string, Clip> = {};
  /** rest offset of every bone from its parent */
  off = new Float32Array(NB * 3);
  hip!: Float32Array; q!: Float32Array; vel!: Float32Array; feet!: Uint8Array;
  // the search table
  n = 0; feat!: Float32Array; eFrame!: Int32Array; eMir!: Uint8Array; eRate!: Float32Array; eStep!: Float32Array; /** 1: a captured fast run, 2: a sprint made here */ eKind!: Uint8Array; mean = new Float32Array(NF); sd = new Float32Array(NF); endOf!: Int32Array; /** which row of the table a frame is (at its own pace), plain then mirrored */ rowOf!: Int32Array;
  constructor(buf: ArrayBuffer, lite = false, more?: (mo: Motion) => void) {
    const jl = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), D = new Int16Array(buf.slice(4 + jl)), W = J.w;
    this.frames = J.frames; this.clips = J.clips; for (const c of this.clips) if (c.t === 'act') this.act[c.n] = c;
    J.bones.forEach((b: [string, number, number[]], i: number) => b[2].forEach((v, k) => (this.off[i * 3 + k] = v)));
    const F = this.frames; this.hip = new Float32Array(F * 3); this.q = new Float32Array(F * NB * 4); this.vel = new Float32Array(F * 3); this.feet = new Uint8Array(F); this.endOf = new Int32Array(F);
    for (let f = 0; f < F; f++) {
      const s = f * W; for (let k = 0; k < 3; k++) { this.hip[f * 3 + k] = D[s + k] / 1000; this.vel[f * 3 + k] = D[s + 91 + k] / 1000; } this.feet[f] = D[s + 94];
      for (let b = 0; b < NB; b++) { const c = COL[b], o = (f * NB + b) * 4; if (c < 0) this.q[o + 3] = 1; else { const i = s + 3 + c * 4; this.q[o] = D[i + 1] / 32767; this.q[o + 1] = D[i + 2] / 32767; this.q[o + 2] = D[i + 3] / 32767; this.q[o + 3] = D[i] / 32767; qnorm(this.q, o); } }
    }
    for (const c of this.clips) for (let f = c.a; f < c.a + c.l; f++) this.endOf[f] = c.a + c.l - 1;
    more?.(this); this.table(lite ? 3 : 2);
  }
  /** the pose at a moment (fractional frame), local turns; hip: x y z against the ground root */
  sample(f: number, mir: number, q: A, hip: A) {
    const a = Math.floor(f), b = Math.min(a + 1, this.endOf[a]), t = f - a, Q = this.q;
    for (let i = 0; i < NB; i++) { const s = mir ? MIR[i] : i, o = i * 4; qmix(q, o, Q, (a * NB + s) * 4, Q, (b * NB + s) * 4, t); if (mir) { q[o + 1] = -q[o + 1]; q[o + 2] = -q[o + 2]; } }
    for (let k = 0; k < 3; k++) hip[k] = this.hip[a * 3 + k] * (1 - t) + this.hip[b * 3 + k] * t; if (mir) hip[0] = -hip[0];
  }
  /** above this speed, straight on, only the sprints made here are used (0: the captures do everything, 2 = sprints left out) */
  own = 0;
  private table(step: number) {
    const F = this.frames, P = new Float32Array(NB * 3), G = new Float32Array(NB * 4), lq = new Float32Array(NB * 4), h = new Float32Array(3), toe = new Float32Array(F * 6), fv = new Float32Array(F * 6);
    for (let f = 0; f < F; f++) { this.sample(f, 0, lq, h); fk(this.off, lq, 0, 0, 0, h, 1, P, G); for (let k = 0; k < 3; k++) { toe[f * 6 + k] = P[B.toeL * 3 + k]; toe[f * 6 + 3 + k] = P[B.toeR * 3 + k]; } }
    for (const c of this.clips) for (let f = c.a; f < c.a + c.l; f++) { const a = Math.max(c.a, f - 1), b = Math.min(c.a + c.l - 1, f + 1); for (let k = 0; k < 6; k++) fv[f * 6 + k] = ((toe[b * 6 + k] - toe[a * 6 + k]) * 30) / Math.max(1, b - a); }
    const rates = [[1, 1], [1.2, 1.06]], ent: number[] = [], kind: number[] = [];
    this.clips.forEach((c) => { if (c.t !== 'loco') return; for (let f = c.a; f < c.a + c.l - 5; f += step) { const v = Math.hypot(this.vel[f * 3], this.vel[f * 3 + 1]); for (let r = 0; r < 2; r++) { if (r && v < 2.6) continue; const mine = c.n.startsWith('sprint'), k = mine ? 2 : this.own && v * rates[r][0] * rates[r][1] > this.own && Math.abs(this.vel[f * 3 + 2]) < 1.6 ? 1 : 0; ent.push(f, 0, r, f, 1, r); kind.push(k, k); } } });
    const n = (this.n = ent.length / 3), X = (this.feat = new Float32Array(n * NF)); this.eFrame = new Int32Array(n); this.eMir = new Uint8Array(n); this.eRate = new Float32Array(n); this.eStep = new Float32Array(n); this.eKind = Uint8Array.from(kind);
    this.rowOf = new Int32Array(F * 2).fill(-1); for (let e = 0; e < n; e++) if (!ent[e * 3 + 2]) this.rowOf[ent[e * 3] * 2 + ent[e * 3 + 1]] = e;
    for (let e = 0; e < n; e++) {
      const f = ent[e * 3], m = ent[e * 3 + 1], [rate, st] = rates[ent[e * 3 + 2]], o = e * NF; this.eFrame[e] = f; this.eMir[e] = m; this.eRate[e] = rate; this.eStep[e] = st;
      // walk the root forward (past the end of a clip it carries on as it was going)
      let x = 0, z = 0, a = 0, at = f, k3 = 0; const end = this.endOf[f], sg = m ? -1 : 1;
      for (let k = 1; k <= T3[2]; k++) {
        const g = Math.min(Math.floor(at), end) * 3, dt = rate / 30, vx = this.vel[g] * st, vz = this.vel[g + 1] * st, c = Math.cos(a), s = Math.sin(a); x += (vx * c + vz * s) * dt; z += (-vx * s + vz * c) * dt; a += this.vel[g + 2] * dt * (at > end ? 0 : 1); at += rate;
        if (k === T3[k3]) { X[o + k3 * 2] = x * sg; X[o + k3 * 2 + 1] = z; X[o + 6 + k3 * 2] = Math.sin(a) * sg; X[o + 7 + k3 * 2] = Math.cos(a); k3++; }
      }
      const L = m ? 3 : 0, R = m ? 0 : 3; for (let k = 0; k < 3; k++) { const s = k ? 1 : sg; X[o + 12 + k] = toe[f * 6 + L + k] * s; X[o + 15 + k] = toe[f * 6 + R + k] * s; X[o + 18 + k] = fv[f * 6 + L + k] * s * rate; X[o + 21 + k] = fv[f * 6 + R + k] * s * rate; }
      X[o + 24] = this.vel[f * 3] * sg * rate * st; X[o + 25] = this.vel[f * 3 + 1] * rate * st; X[o + 26] = this.hip[f * 3 + 1];
    }
    const grp = [0, 0, 2, 2, 4, 4, 6, 6, 6, 6, 6, 6, 12, 12, 12, 12, 12, 12, 18, 18, 18, 18, 18, 18, 24, 24, 26], va = new Float64Array(NF);
    for (let k = 0; k < NF; k++) { let s = 0; for (let e = 0; e < n; e++) s += X[e * NF + k]; this.mean[k] = s / n; let v = 0; for (let e = 0; e < n; e++) v += (X[e * NF + k] - s / n) ** 2; va[k] = v / n; }
    for (let k = 0; k < NF; k++) { let s = 0, c = 0; for (let j = 0; j < NF; j++) if (grp[j] === grp[k]) { s += va[j]; c++; } this.sd[k] = WT[k] / Math.sqrt(s / c); }
    for (let e = 0; e < n; e++) for (let k = 0; k < NF; k++) X[e * NF + k] = (X[e * NF + k] - this.mean[k]) * this.sd[k];
  }
  /** the best moment for a query (raw numbers, normalised here); `hipW` how much the hip height matters */
  find(Q: Float32Array, hipW: number, skip = 0) {
    const X = this.feat, n = this.n; for (let k = 0; k < NF; k++) Q[k] = (Q[k] - this.mean[k]) * this.sd[k]; let best = 1e9, bi = 0;
    const K = this.eKind; for (let e = 0, o = 0; e < n; e++, o += NF) {
      if (skip && K[e] === skip) continue;
      let c = skip === 1 && K[e] === 2 ? -LIKE : 0, d = Q[24] - X[o + 24]; c += d * d; d = Q[25] - X[o + 25]; c += d * d; for (let k = 0; k < 6; k++) { d = Q[k] - X[o + k]; c += d * d; } if (c >= best) continue;
      for (let k = 6; k < 12; k++) { d = Q[k] - X[o + k]; c += d * d; } d = (Q[26] - X[o + 26]) * hipW; c += d * d; if (c >= best) continue; for (let k = 12; k < 24; k++) { d = Q[k] - X[o + k]; c += d * d; } if (c < best) { best = c; bi = e; }
    }
    return { e: bi, cost: best };
  }
  cost(Q: Float32Array, e: number, hipW: number) { let c = 0; const o = e * NF; for (let k = 0; k < NF; k++) { const d = (Q[k] - this.feat[o + k]) * (k === 26 ? hipW : 1); c += d * d; } return c; }
}
/** world places and turns of every bone from local turns */
export function fk(off: Float32Array, lq: A, x: number, z: number, yaw: number, hip: A, sc: number, P: Float32Array, G: Float32Array) {
  const sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2), s = Math.sin(yaw), c = Math.cos(yaw); P[0] = x + (hip[0] * c + hip[2] * s) * sc; P[1] = hip[1] * sc; P[2] = z + (-hip[0] * s + hip[2] * c) * sc;
  const a = lq[0], b = lq[1], d = lq[2], w = lq[3]; G[0] = cy * a + sy * d; G[1] = cy * b + sy * w; G[2] = cy * d - sy * a; G[3] = cy * w - sy * b;
  for (let i = 1; i < NB; i++) kid(off, lq, i, sc, P, G);
}
const T = new Float32Array(4);
export function kid(off: Float32Array, lq: A, i: number, sc: number, P: Float32Array, G: Float32Array) { const p = PAR[i]; qmul(G, i * 4, G, p * 4, lq, i * 4); qrot(T, 0, G, p * 4, off[i * 3] * sc, off[i * 3 + 1] * sc, off[i * 3 + 2] * sc); P[i * 3] = P[p * 3] + T[0]; P[i * 3 + 1] = P[p * 3 + 1] + T[1]; P[i * 3 + 2] = P[p * 3 + 2] + T[2]; }
const Q0 = new Float32Array(NF), qa = new Float32Array(4), qb = new Float32Array(4), ra = new Float32Array(3), tp = new Float32Array(NB * 4), th = new Float32Array(3);
/** what the body is about to do, in its own frame: places and headings 0.2, 0.4 and 0.67 s ahead, and its speed */
export interface Path { x: number[]; z: number[]; a: number[]; vx: number; vz: number }
export class Anim {
  /** seconds between searches */
  static every = 0.11;
  mo: Motion; f = 0; mir = 0; rate = 1; clip: Clip | null = null; clipRate = 1; clipEnd = 0; until = 0; hipW = 0.25; hipY = 0.9; /** somebody's into him: the short, quick strides of the captures, which have a foot down more of the time */ short = false; stance: { q: Float32Array; hip: Float32Array } | null = null;
  /** local turns and hip place now, before anything is laid over */
  q = new Float32Array(NB * 4); hip = new Float32Array(3); private oq = new Float32Array(NB * 3); private ov = new Float32Array(NB * 3); private oh = new Float32Array(3); private pq = new Float32Array(NB * 4); private ph = new Float32Array(3); toes = new Float32Array(12); feet = 0; half = 0.09; /** the same for the back and arms, when they should come across more gently than the legs */ halfUp = 0; /** 0 to 1: how much better another moment has to be before he leaves the one he's in */ stick = 0;
  constructor(mo: Motion) { this.mo = mo; this.f = mo.act.idle.a; mo.sample(this.f, 0, this.q, this.hip); this.pq.set(this.q); this.ph.set(this.hip); for (let i = 0; i < NB; i++) this.q[i * 4 + 3] ||= 1; }
  /** jump somewhere else in the captures and let the difference die away */
  private jump(f: number, mir: number) { this.f = f; this.mir = mir; this.mo.sample(f, mir, tp, th); this.rebase(); }
  private rebase() { for (let i = 0; i < NB; i++) { const o = i * 4; qa[0] = -tp[o]; qa[1] = -tp[o + 1]; qa[2] = -tp[o + 2]; qa[3] = tp[o + 3]; qmul(qb, 0, this.q, o, qa, 0); qlog(this.oq, i * 3, qb, 0); } for (let k = 0; k < 3; k++) this.oh[k] = this.hip[k] - th[k]; }
  play(name: string, rate = 1, mir = 0, from = 0) { const c = this.mo.act[name]; this.clip = c; this.clipRate = rate; this.stance = null; this.jump(c.a + from, mir); }
  stop() { if (this.clip) { this.clip = null; this.until = 0; } }
  hold(s: { q: Float32Array; hip: Float32Array } | null) { if (s === this.stance) return; this.stance = s; this.clip = null; if (s) { tp.set(s.q); th.set(s.hip); this.rebase(); } else { this.until = 0; } }
  /** start again from a pose that came from somewhere else (a body getting up off the grass) */
  from(q: Float32Array, hip: Float32Array) { this.q.set(q); this.hip.set(hip); this.ov.fill(0); if (this.stance) { tp.set(this.stance.q); th.set(this.stance.hip); } else this.mo.sample(this.f, this.mir, tp, th); this.rebase(); }
  query(p: Path) { for (let k = 0; k < 3; k++) { Q0[k * 2] = p.x[k]; Q0[k * 2 + 1] = p.z[k]; Q0[6 + k * 2] = Math.sin(p.a[k]); Q0[7 + k * 2] = Math.cos(p.a[k]); } for (let k = 0; k < 12; k++) Q0[12 + k] = this.toes[k]; Q0[24] = p.vx; Q0[25] = p.vz; Q0[26] = this.hipY; }
  step(dt: number, p: Path | null) {
    const mo = this.mo;
    if (this.clip) { this.f += dt * 30 * this.clipRate; if (this.clip.loop) while (this.f >= this.clip.a + this.clip.l - 1) this.f -= this.clip.l - 1; if (this.f >= this.clip.a + this.clip.l - 1.01) { this.f = this.clip.a + this.clip.l - 1.02; this.clipEnd = 1; } else this.clipEnd = 0; mo.sample(this.f, this.mir, tp, th); { const ft = this.clip.lock ? mo.feet[Math.floor(this.f)] : 0; this.feet = this.mir ? ((ft & 1) << 1) | (ft >> 1) : ft; } }
    else if (this.stance) { tp.set(this.stance.q); th.set(this.stance.hip); this.feet = 3; }
    else {
      this.f += dt * 30 * this.rate; let end = mo.endOf[Math.floor(Math.min(this.f, mo.frames - 1))]; this.until -= dt;
      if (p && (this.until <= 0 || this.f >= end - 1)) {
        this.query(p); const r = mo.find(Q0, this.hipW, mo.own ? (this.short ? 2 : 1) : 0), f = mo.eFrame[r.e]; this.until = Anim.every;
        // staying where it is wins unless the new place is clearly elsewhere
        let stay = false; if (this.stick > 0 && this.f < end - 4) { for (let k = 0; k < 3 && !stay; k++) { const e = mo.rowOf[(Math.floor(this.f) + k) * 2 + this.mir]; if (e >= 0) { stay = r.cost > (1 - this.stick) * mo.cost(Q0, e, this.hipW) - 0.02; break; } } }
        if (stay) { /* carry on */ } else if (!(Math.abs(f - this.f) < 5 && mo.eMir[r.e] === this.mir) || this.f >= end - 1) { this.jump(f, mo.eMir[r.e]); end = mo.endOf[f]; /* the new clip's end: held to the old one, he'd flash a wrong pose for a frame */ }
        if (!stay) this.rate = mo.eRate[r.e];
      }
      mo.sample(Math.min(this.f, end - 0.01), this.mir, tp, th); const ft = mo.feet[Math.floor(this.f)]; this.feet = this.mir ? ((ft & 1) << 1) | (ft >> 1) : ft;
    }
    // offsets die away on a critically damped spring
    const y = 2.77 / this.half, e0 = Math.exp(-y * dt), yu = this.halfUp ? 2.77 / this.halfUp : y, eu = Math.exp(-yu * dt); this.pq.set(this.q); this.ph.set(this.hip);
    for (let i = 0; i < NB; i++) { const o = i * 3, u = i > 0 && i < 16, Y = u ? yu : y, e = u ? eu : e0; for (let k = 0; k < 3; k++) { const x = this.oq[o + k], v = this.ov[o + k], j = v + x * Y; this.oq[o + k] = e * (x + j * dt); this.ov[o + k] = e * (v - j * Y * dt); } qexp(qa, 0, this.oq[o], this.oq[o + 1], this.oq[o + 2]); qmul(this.q, i * 4, qa, 0, tp, i * 4); qnorm(this.q, i * 4); }
    for (let k = 0; k < 3; k++) { this.oh[k] *= e0; this.hip[k] = th[k] + this.oh[k]; }
  }
  /** where the feet are and how they move, in the root's frame (for the next search) */
  mark(P: Float32Array, x: number, z: number, yaw: number, sc: number, dt: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw); for (let k = 0; k < 2; k++) { const b = (k ? B.toeR : B.toeL) * 3, dx = (P[b] - x) / sc, dz = (P[b + 2] - z) / sc, lx = dx * c - dz * s, lz = dx * s + dz * c, ly = P[b + 1] / sc, o = k * 3; ra[0] = lx; ra[1] = ly; ra[2] = lz; for (let j = 0; j < 3; j++) { this.toes[6 + o + j] = clamp((ra[j] - this.toes[o + j]) / dt, -14, 14) * 0.5 + this.toes[6 + o + j] * 0.5; this.toes[o + j] = ra[j]; } }
  }
}
export { wrap };
