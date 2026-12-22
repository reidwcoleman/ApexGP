import * as THREE from 'three';
import { get, texture } from './lit';
import { unzip } from './lit';
import { LEAN } from './lean';

/**
 * The driver's arms. One modelled arm (tools/passo/blender/arms.py), its mirror for the other side, nineteen joints each. Both are worked out in
 * the left arm's space; the right one is reflected at the end. A hand is always holding something or on its way to it: the rim (it
 * turns with the wheel, and lets go for a fresh hold when it has gone too far round), or the knob of the gear lever (which moves with the hand).
 */
interface Data { v: number; i: number; c: number[]; s: number; joints: number[][]; parent: number[]; poses: Record<'grip' | 'knob' | 'loose' | 'flick', number[][]>; rim: number[]; knob: number[]; kr: number }
const J = 19, WR = 2, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const HOME = .10, LO = -1.05, HI = 1.35, R = .181;
type Aim = { on: 'rim'; phi: number } | { on: 'knob' };
interface Hand { sg: number; from: THREE.Matrix4; at: Aim; to: Aim | null; t: number; T: number; open: number; bones: THREE.Matrix4[]; W: THREE.Matrix4; q: THREE.Quaternion[]; tap: number; still: number; tense: number }
export interface Doing { dt: number; ang: number; /** the car's gear, -1 reverse */ gear: number; /** seconds to the next change up, as far as anybody can tell */ soon: number; ax: number; ay: number; jolt: number; v: number; t: number }
export class Arms {
  ready = false; geo!: THREE.BufferGeometry; tex: THREE.Texture[] = []; private D!: Data; private head: THREE.Vector3[] = []; private pose: Record<string, THREE.Quaternion[]> = {}; private rim = new THREE.Matrix4(); private knobM = new THREE.Matrix4(); private handA = new THREE.Vector3(); hands: Hand[] = [];
  /** where the lever is: sideways -1..1 across the gate, fore and aft -1..1; and the way it still has to go */
  lever = { x: -1, y: 0, gear: 0, path: [] as [number, number][] }; private since = 9; /** how long the right hand has been back on the wheel */ private home = 9; private wait = 0; private last = 0; private angV = 0; private was = 0; /** set for one frame when the lever drops into a gear */ clunk = 0; knuckles = [new THREE.Vector3(), new THREE.Vector3()];
  async load() {
    const [d, bin, c, n] = await Promise.all([get('cars/arms.json').then((r) => r.json()) as Promise<Data>, unzip('cars/arms.binz'), texture('cars/arms_c.webp', { aniso: 8 }), LEAN ? null : texture('cars/arms_n.webp', { aniso: 8 })]); this.D = d; this.tex = n ? [c, n] : [c, c]; const N = d.v, S = 24, raw = bin.slice(0, N * S), I16 = new Int16Array(raw), P = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = I16[i * 12 + k] / d.s + d.c[k];
    const g = this.geo = new THREE.BufferGeometry(), A = new THREE.InterleavedBuffer(I16, 12), B = new THREE.InterleavedBuffer(new Uint16Array(raw), 12), U = new THREE.InterleavedBuffer(new Uint8Array(raw), 24); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aOct', new THREE.InterleavedBufferAttribute(A, 2, 4, true)); g.setAttribute('aUv', new THREE.InterleavedBufferAttribute(B, 2, 6, true)); g.setAttribute('aJ', new THREE.InterleavedBufferAttribute(U, 4, 16)); g.setAttribute('aW', new THREE.InterleavedBufferAttribute(U, 4, 20, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(N * S, N * S + d.i * 2)), 1));
    this.head = d.joints.map((q) => new THREE.Vector3().fromArray(q)); for (const k in d.poses) this.pose[k] = d.poses[k as 'grip'].map((q) => new THREE.Quaternion().fromArray(q)); this.rim.fromArray(d.rim); this.knobM.fromArray(d.knob); const h = this.head; this.handA.copy(h[6]).sub(h[16]).normalize();
    for (const sg of [1, -1]) this.hands.push({ sg, from: new THREE.Matrix4(), at: { on: 'rim', phi: HOME }, to: null, t: 0, T: 1, open: 0, bones: Array.from({ length: J }, () => new THREE.Matrix4()), W: new THREE.Matrix4(), q: Array.from({ length: J }, () => new THREE.Quaternion()), tap: 3 + sg, still: 0, tense: 0 }); this.ready = true;
  }
  /** back to ten to four, first gear */
  reset() { for (const h of this.hands) { h.at = { on: 'rim', phi: HOME }; h.to = null; h.open = 0; } this.lever.path.length = 0; this.lever.gear = 0; this.since = 9; }
  private gate(g: number): [number, number] { return g <= 0 ? [0, 0] : [((g - 1 >> 1) - 1.5) / 1.5, g & 1 ? 1 : -1]; }
  private m1 = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private p1 = new THREE.Vector3(); private p2 = new THREE.Vector3(); private s1 = new THREE.Vector3(); private q1 = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private spot(h: Hand, a: Aim, ang: number, col: THREE.Matrix4, knob: THREE.Vector3, out: THREE.Matrix4) { // where the hand is when it holds this
    if (a.on === 'knob') return out.makeTranslation(knob.x * h.sg, knob.y, knob.z).multiply(this.knobM); const th = a.phi + ang * h.sg; return out.copy(col).multiply(this.m1.makeRotationZ(th)).multiply(this.m1.makeTranslation(R, 0, 0)).multiply(this.rim);
  }
  private go(h: Hand, to: Aim, T: number) { h.from.copy(h.W); h.to = to; h.t = 0; h.T = T; }
  /** wheel: its middle, in the car; lever: foot x y z and length. Everything the hands decide, then the bones */
  update(o: Doing, wheel: [number, number, number], foot: [number, number, number, number], tilt: number) {
    if (!this.ready) return; const { hands, lever: V } = this, dt = o.dt, right = hands[1]; this.angV += ((o.ang - this.was) / Math.max(dt, 1e-3) - this.angV) * Math.min(1, dt * 14); this.was = o.ang; this.since += dt; this.clunk = 0;
    // ---- the gears. The hand is there before the change if anyone could see it coming; the lever only ever moves in the hand
    const G = o.gear < 0 ? 0 : o.gear; if (G !== this.last) { if (G !== V.gear) this.wait = .55; this.last = G; this.since = 0; } this.wait -= dt; const busy = Math.abs(o.ang) > 1.25 || Math.abs(this.angV) > 5.5, there = right.at.on === 'knob' && !right.to, want = !busy && (G !== V.gear || (o.soon < .42 && this.home > .9) || (this.since < .75) || (o.soon < 1.7 && right.at.on === 'knob')) && o.v > .5;
    this.home = right.at.on === 'rim' && !right.to ? this.home + dt : 0;
    if (want && right.at.on === 'rim' && !right.to) this.go(right, { on: 'knob' }, .27); else if (!want && there && !V.path.length) this.go(right, { on: 'rim', phi: clamp(HOME, LO, HI) - o.ang * right.sg }, .34);
    if (V.gear !== G && !V.path.length && (there || (busy && this.wait < 0) || o.v < .5)) { const [ax, ay] = [V.x, V.y], [bx, by] = this.gate(G); V.path = ax === bx ? [[bx, by]] : [[ax, 0], [bx, 0], [bx, by]]; void ay; V.gear = G; }
    if (V.path.length) { let s = dt * (V.path.length > 1 ? 14 : 11); while (s > 0 && V.path.length) { const [x, y] = V.path[0], dx = (x - V.x) * .8, dy = y - V.y, d = Math.hypot(dx, dy); if (d <= s) { V.x = x; V.y = y; s -= d; V.path.shift(); if (!V.path.length) this.clunk = 1; } else { V.x += (x - V.x) * s / d; V.y += dy * s / d; s = 0; } } }
    const knob = this.p2.set(foot[0] - V.x * .026, foot[1] + foot[3] * .985, foot[2] + V.y * .031).clone(), col = new THREE.Matrix4();
    // ---- the wheel: a hand that has gone too far round lets go and takes a fresh hold, one at a time; on a straight they drift back to where they like to be
    for (const h of hands) { if (h.at.on !== 'rim' || h.to) { h.still = 0; continue; } const o2 = h.sg > 0 ? right : hands[0], th = h.at.phi + o.ang * h.sg, alone = o2.at.on !== 'rim' || !!o2.to; const lo = LO - (alone ? .7 : 0), hi = HI + (alone ? .5 : 0); h.still = Math.abs(th - HOME) > .30 && Math.abs(o.ang) < .35 && Math.abs(this.angV) < .8 ? h.still + dt : 0;
      let to = NaN; if (th > hi) to = LO + .30; else if (th < lo) to = HI - .30; else if (h.still > .7 && !alone) to = HOME; if (!Number.isNaN(to) && !(o2.to && o2.at.on === 'rim')) this.go(h, { on: 'rim', phi: to - (o.ang + this.angV * .16) * h.sg }, h.still > .7 ? .42 : clamp(.30 - Math.abs(this.angV) * .012, .17, .30)); }
    for (const h of hands) {
      col.makeTranslation(wheel[0] * h.sg, wheel[1], wheel[2]).multiply(this.m1.makeRotationX(tilt)); let mix = 0, kn = h.at.on === 'knob' ? 1 : 0;
      if (h.to) { h.t += dt / h.T; const e = ease(h.t), A = this.spot(h, h.at, o.ang, col, knob, this.m2).clone(), B = this.spot(h, h.to, o.ang, col, knob, new THREE.Matrix4()), swap = h.at.on !== h.to.on; A.decompose(this.p1, this.q1, this.s1); const pa = this.p1.clone(), qa = this.q1.clone(); B.decompose(this.p1, this.q2, this.s1);
        const up = Math.sin(Math.PI * clamp(h.t, 0, 1)); /* the hand's own frame sits far from the hand: carry the wrist, then turn about it */ const wa = this.head[WR].clone().applyMatrix4(A), wb = this.head[WR].clone().applyMatrix4(B), w = wa.lerp(wb, e); w.y += up * (swap ? .035 : .018); w.z -= up * (swap ? .035 : .050); w.x += up * (swap ? -.01 : .012); const q = qa.slerp(this.q2, e); void pa; h.W.compose(w.sub(this.p1.copy(this.head[WR]).applyQuaternion(q)), q, this.s1.set(1, 1, 1)); mix = Math.sin(Math.PI * clamp(h.t * 1.02, 0, 1)) ** .7; kn = h.at.on === 'knob' ? 1 - e : h.to.on === 'knob' ? e : 0; if (h.t >= 1) { h.at = h.to; h.to = null; if (h.at.on === 'rim') h.at.phi = clamp(h.at.phi, -9, 9); } }
      else this.spot(h, h.at, o.ang, col, knob, h.W);
      // ---- fingers: hold, let go, hold; tighter when the car leans on them; now and then one of them taps
      h.open += (mix - h.open) * Math.min(1, dt * 40); h.tense += (clamp(Math.abs(o.ay) / 11 + Math.abs(this.angV) * .05, 0, 1) - h.tense) * Math.min(1, dt * 6); h.tap -= dt; if (h.tap < -.75 || h.tense > .45 || h.to) h.tap = 4 + (o.t * 7.3 % 6); const drum = h.tap < 0 ? Math.max(0, Math.sin(-h.tap / .75 * Math.PI * 4)) * .34 : 0, { grip, knob: kp, loose } = this.pose, M = h.bones, P = this.D.parent;
      const breathe = .02 * Math.sin(o.t * 1.3 + h.sg) - .03 * h.tense + clamp(o.jolt * .002, -.03, .03); M[WR].copy(h.W); for (let j = 3; j < J; j++) { const q = h.q[j].copy(grip[j]).slerp(kp[j], kn), f = j > 5; q.slerp(loose[j], clamp(h.open * (f ? .82 : .45) + breathe * (f ? 1 : 0) + (j > 5 && j < 9 ? drum : j > 8 && j < 12 ? drum * .5 : 0), -.12, 1)); const c = this.head[j]; this.m1.makeRotationFromQuaternion(q); this.p1.copy(c).applyQuaternion(q); this.m1.setPosition(c.x - this.p1.x, c.y - this.p1.y, c.z - this.p1.z); M[j].multiplyMatrices(M[P[j]], this.m1); }
      this.reach(h, o); this.knuckles[h.sg > 0 ? 0 : 1].copy(this.head[9]).applyMatrix4(M[WR]).setX(this.p1.copy(this.head[9]).applyMatrix4(M[WR]).x * h.sg);
    }
  }
  /** shoulder to wrist: two bones and an elbow that hangs down and out; the forearm rolls with the hand, as the real ones do */
  private reach(h: Hand, o: Doing) {
    const H = this.head, M = h.bones, w = H[WR].clone().applyMatrix4(h.W), sh = new THREE.Vector3((h.sg > 0 ? .565 : -.165) - clamp(o.ay, -12, 12) * .0016 * h.sg, .860, -.375 - clamp(o.ax, -12, 9) * .0012), d = w.clone().sub(sh), L = d.length(), lu = .300, lf = .272, k = Math.max(1, L / ((lu + lf) * .992)), a = lu * k, b = lf * k; d.divideScalar(L); const x = clamp((a * a - b * b + L * L) / (2 * L), -a, a), y = Math.sqrt(Math.max(0, a * a - x * x)), pole = new THREE.Vector3(.62, -1, -.12); pole.addScaledVector(d, -pole.dot(d)).normalize(); const e = sh.clone().addScaledVector(d, x).addScaledVector(pole, y);
    const put = (m: THREE.Matrix4, r0: THREE.Vector3, r1: THREE.Vector3, s0: THREE.Vector3, n0: THREE.Vector3, n1: THREE.Vector3, sN: THREE.Vector3) => { const dr = r1.clone().sub(r0), lr = dr.length(); dr.divideScalar(lr); const dn = n1.clone().sub(n0), ln = dn.length(); dn.divideScalar(ln); const f = (d2: THREE.Vector3, s: THREE.Vector3) => { const p = s.clone().addScaledVector(d2, -s.dot(d2)).normalize(); return new THREE.Matrix4().makeBasis(d2, p, new THREE.Vector3().crossVectors(d2, p)); }; m.makeTranslation(n0.x, n0.y, n0.z).multiply(f(dn, sN)).multiply(new THREE.Matrix4().makeScale(ln / lr, 1.06, 1.06)).multiply(f(dr, s0).transpose()).multiply(new THREE.Matrix4().makeTranslation(-r0.x, -r0.y, -r0.z)); };
    const side = this.handA.clone().transformDirection(h.W); put(M[1], H[1], H[WR], this.handA, e, w, side); const hr = new THREE.Vector3().crossVectors(H[1].clone().sub(H[0]), H[WR].clone().sub(H[1])), hn = new THREE.Vector3().crossVectors(e.clone().sub(sh), w.clone().sub(e)); put(M[0], H[0], H[1], hr, sh, e, hn);
  }
}
