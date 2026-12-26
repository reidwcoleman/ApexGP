import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ROOT, unzip } from '../bx';
import { detailTile } from './detail';
const { attribute, uniformArray, vec2, vec3, vec4, float, Fn, positionPrevious, texture, mix, transformNormalToView, normalize, varying, int, saturate, uv } = TSL as any;
/** The driver's arms in first person (from this owner's Passo Nero, tools/passo/blender/arms.py; the hand model: "First Person arms" by bumstrum, CC BY 4.0).
 *  One modelled arm, its mirror for the other side, nineteen joints each. A hand holds the rim and turns with it, lets go for a fresh hold when it has gone too far round. Everything is worked out in the left arm's space, in the cabin's frame. */
interface Data { v: number; i: number; c: number[]; s: number; joints: number[][]; parent: number[]; poses: Record<string, number[][]>; rim: number[] }
const J = 19, WR = 2, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const HOME = .10, LO = -1.05, HI = 1.35, R = .181;
interface Hand { sg: number; from: THREE.Matrix4; phi: number; to: number | null; t: number; T: number; open: number; bones: THREE.Matrix4[]; old: THREE.Matrix4[]; W: THREE.Matrix4; q: THREE.Quaternion[]; tap: number; still: number; tense: number }
let shared: Promise<{ geo: THREE.BufferGeometry; D: Data; tex: THREE.Texture[] }> | undefined;
const pic = (n: string, srgb: boolean) => new THREE.TextureLoader().loadAsync(ROOT + 'cars/' + n).then((t) => { t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; });
export function loadArms() {
  return shared ??= (async () => {
    const [D, bin, c, n] = await Promise.all([fetch(ROOT + 'cars/arms.json').then((r) => r.json()) as Promise<Data>, fetch(ROOT + 'cars/arms.binz').then(unzip), pic('arms_c.webp', true), pic('arms_n.webp', false)]); const N = D.v, S = 24, raw = bin.slice(0, N * S), I = new Int16Array(raw), U = new Uint16Array(raw), B = new Uint8Array(raw);
    const P = new Float32Array(N * 3), O = new Int16Array(N * 4), T = new Uint16Array(N * 2), A = new Uint8Array(N * 4), W = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = I[i * 12 + k] / D.s + D.c[k]; let x = I[i * 12 + 4] / 32767, y = I[i * 12 + 5] / 32767; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); } const l = 32767 / Math.hypot(x, y, z); O[i * 4] = x * l; O[i * 4 + 1] = y * l; O[i * 4 + 2] = z * l; T[i * 2] = U[i * 12 + 6]; T[i * 2 + 1] = U[i * 12 + 7]; for (let k = 0; k < 4; k++) { A[i * 4 + k] = B[i * S + 16 + k]; W[i * 4 + k] = B[i * S + 20 + k]; } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(O, 4, true)); geo.setAttribute('uv', new THREE.BufferAttribute(T, 2, true)); geo.setAttribute('joint', new THREE.BufferAttribute(A, 4, true)); geo.setAttribute('weight', new THREE.BufferAttribute(W, 4, true)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(N * S, N * S + D.i * 2)), 1)); return { geo, D, tex: [c, n] };
  })();
}
export class Arms {
  ready = false; meshes: THREE.Mesh[] = []; hands: Hand[] = []; private D!: Data; private head: THREE.Vector3[] = []; private pose: Record<string, THREE.Quaternion[]> = {}; private rim = new THREE.Matrix4(); private handA = new THREE.Vector3(); private angV = 0; private was = 0;
  async load(into: THREE.Object3D) {
    const { geo, D, tex } = await loadArms(); this.D = D; this.head = D.joints.map((q) => new THREE.Vector3().fromArray(q)); for (const k in D.poses) this.pose[k] = D.poses[k].map((q) => new THREE.Quaternion().fromArray(q)); this.rim.fromArray(D.rim); this.handA.copy(this.head[6]).sub(this.head[16]).normalize();
    for (const sg of [1, -1]) {
      const mk = () => Array.from({ length: J }, () => new THREE.Matrix4()), h: Hand = { sg, from: new THREE.Matrix4(), phi: HOME, to: null, t: 0, T: 1, open: 0, bones: mk(), old: mk(), W: new THREE.Matrix4(), q: Array.from({ length: J }, () => new THREE.Quaternion()), tap: 3 + sg, still: 0, tense: 0 }; this.hands.push(h);
      const B = uniformArray(h.bones as any, 'mat4') as any, O = uniformArray(h.old as any, 'mat4') as any, j = attribute('joint', 'vec4').mul(255).add(.5), w = attribute('weight', 'vec4'), skin = (M: any, p: any) => M.element(int(j.x)).mul(p).mul(w.x).add(M.element(int(j.y)).mul(p).mul(w.y)).add(M.element(int(j.z)).mul(p).mul(w.z)).add(M.element(int(j.w)).mul(p).mul(w.w)).xyz;
      const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide }); m.positionNode = Fn(() => { const p = vec4(attribute('position', 'vec3'), 1); positionPrevious.assign(skin(O, p)); return skin(B, p); })(); const n = varying(skin(B, vec4(attribute('normal', 'vec3'), 0))); const w0 = uv().mul(vec2(5, 9)), w1 = uv().mul(vec2(26, 26)), D = (q: any) => texture(detailTile(), q), fold = vec3(D(w0.add(vec2(.006, 0))).b.sub(D(w0).b), D(w0.add(vec2(0, .006))).b.sub(D(w0).b), 0).mul(1.5).add(vec3(D(w1).rg.sub(.502), 0).mul(.55)); m.normalNode = transformNormalToView(normalize(normalize(n).add(fold)));
      const up = varying(attribute('joint', 'vec4').x.mul(255).lessThan(1.5).select(w.x, 0).add(attribute('joint', 'vec4').y.mul(255).lessThan(1.5).select(w.y, 0))), c = texture(tex[0], uv()), lum = c.r.add(c.g).add(c.b).div(3), flesh = saturate(c.r.sub(c.b.mul(1.35)).mul(9)), cloth = saturate(up.mul(5).sub(2)); // linen sleeves, thin black driving gloves, bare fingers
      m.colorNode = mix(mix(c.rgb.mul(1.3).add(.010), vec3(.50, .53, .55).mul(lum.mul(9).add(.42).min(1.1)), cloth), c.rgb.mul(vec3(.72, .60, .54)), flesh); m.roughnessNode = mix(mix(float(.52), float(.92), cloth), float(.46), flesh); m.name = 'car.arms'; void tex[1];
      const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.scale.x = sg; mesh.receiveShadow = true; mesh.name = 'arm'; into.add(mesh); this.meshes.push(mesh);
    } this.ready = true;
  }
  reset() { for (const h of this.hands) { h.phi = HOME; h.to = null; h.open = 0; } }
  private m1 = new THREE.Matrix4(); private p1 = new THREE.Vector3(); private s1 = new THREE.Vector3(); private q1 = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private spot(h: Hand, phi: number, ang: number, col: THREE.Matrix4, out: THREE.Matrix4) { return out.copy(col).multiply(this.m1.makeRotationZ(phi + ang * h.sg)).multiply(this.m1.makeTranslation(R, 0, 0)).multiply(this.rim); }
  /** ang = the hand wheel, + = to the right (driver's view); wheel = its middle in the cabin */
  update(dt: number, t: number, ang: number, ay: number, wheel: number[], tilt: number) {
    if (!this.ready) return; const { hands } = this; this.angV += ((ang - this.was) / Math.max(dt, 1e-3) - this.angV) * Math.min(1, dt * 14); this.was = ang; const col = new THREE.Matrix4();
    for (const h of hands) { h.bones.forEach((b, i) => h.old[i].copy(b)); if (h.to !== null) { h.still = 0; continue; } const o2 = h.sg > 0 ? hands[1] : hands[0], th = h.phi + ang * h.sg, alone = o2.to !== null, lo = LO - (alone ? .7 : 0), hi = HI + (alone ? .5 : 0); h.still = Math.abs(th - HOME) > .30 && Math.abs(ang) < .35 && Math.abs(this.angV) < .8 ? h.still + dt : 0;
      let to = NaN; if (th > hi) to = LO + .30; else if (th < lo) to = HI - .30; else if (h.still > .7 && !alone) to = HOME; if (!Number.isNaN(to) && !alone) { h.from.copy(h.W); h.to = to - (ang + this.angV * .16) * h.sg; h.t = 0; h.T = h.still > .7 ? .42 : clamp(.30 - Math.abs(this.angV) * .012, .17, .30); } }
    for (const h of hands) {
      col.makeTranslation(wheel[0] * h.sg, wheel[1], wheel[2]).multiply(this.m1.makeRotationX(tilt)); let let_go = 0;
      if (h.to !== null) { h.t += dt / h.T; const e = ease(h.t), A = this.spot(h, h.phi, ang, col, new THREE.Matrix4()), B = this.spot(h, h.to, ang, col, new THREE.Matrix4()); A.decompose(this.p1, this.q1, this.s1); const qa = this.q1.clone(); B.decompose(this.p1, this.q2, this.s1);
        const up = Math.sin(Math.PI * clamp(h.t, 0, 1)), wa = this.head[WR].clone().applyMatrix4(A), wb = this.head[WR].clone().applyMatrix4(B), w = wa.lerp(wb, e); w.y += up * .018; w.z -= up * .05; w.x += up * .012; const q = qa.slerp(this.q2, e); h.W.compose(w.sub(this.p1.copy(this.head[WR]).applyQuaternion(q)), q, this.s1.set(1, 1, 1)); let_go = Math.sin(Math.PI * clamp(h.t * 1.02, 0, 1)) ** .7; if (h.t >= 1) { h.phi = clamp(h.to, -9, 9); h.to = null; } }
      else this.spot(h, h.phi, ang, col, h.W);
      h.open += (let_go - h.open) * Math.min(1, dt * 40); h.tense += (clamp(Math.abs(ay) / 11 + Math.abs(this.angV) * .05, 0, 1) - h.tense) * Math.min(1, dt * 6); h.tap -= dt; if (h.tap < -.75 || h.tense > .45 || h.to !== null) h.tap = 4 + (t * 7.3 % 6); const drum = h.tap < 0 ? Math.max(0, Math.sin(-h.tap / .75 * Math.PI * 4)) * .34 : 0, { grip, loose } = this.pose, M = h.bones, P = this.D.parent;
      const breathe = .02 * Math.sin(t * 1.3 + h.sg) - .03 * h.tense; M[WR].copy(h.W); for (let j = 3; j < J; j++) { const q = h.q[j].copy(grip[j]), f = j > 5; q.slerp(loose[j], clamp(h.open * (f ? .82 : .45) + breathe * (f ? 1 : 0) + (j > 5 && j < 9 ? drum : j > 8 && j < 12 ? drum * .5 : 0), -.12, 1)); const c = this.head[j]; this.m1.makeRotationFromQuaternion(q); this.p1.copy(c).applyQuaternion(q); this.m1.setPosition(c.x - this.p1.x, c.y - this.p1.y, c.z - this.p1.z); M[j].multiplyMatrices(M[P[j]], this.m1); }
      this.reach(h, ay);
    }
  }
  /** shoulder to wrist: two bones and an elbow that hangs down and out; the forearm rolls with the hand */
  private reach(h: Hand, ay: number) {
    const H = this.head, M = h.bones, w = H[WR].clone().applyMatrix4(h.W), sh = new THREE.Vector3((h.sg > 0 ? .565 : -.165) - clamp(ay, -12, 12) * .0016 * h.sg, .860, -.375), d = w.clone().sub(sh), L = d.length(), lu = .300, lf = .272, k = Math.max(1, L / ((lu + lf) * .992)), a = lu * k, b = lf * k; d.divideScalar(L); const x = clamp((a * a - b * b + L * L) / (2 * L), -a, a), y = Math.sqrt(Math.max(0, a * a - x * x)), pole = new THREE.Vector3(.62, -1, -.12); pole.addScaledVector(d, -pole.dot(d)).normalize(); const e = sh.clone().addScaledVector(d, x).addScaledVector(pole, y);
    const put = (m: THREE.Matrix4, r0: THREE.Vector3, r1: THREE.Vector3, s0: THREE.Vector3, n0: THREE.Vector3, n1: THREE.Vector3, sN: THREE.Vector3) => { const dr = r1.clone().sub(r0), lr = dr.length(); dr.divideScalar(lr); const dn = n1.clone().sub(n0), ln = dn.length(); dn.divideScalar(ln); const f = (d2: THREE.Vector3, s: THREE.Vector3) => { const p = s.clone().addScaledVector(d2, -s.dot(d2)).normalize(); return new THREE.Matrix4().makeBasis(d2, p, new THREE.Vector3().crossVectors(d2, p)); }; m.makeTranslation(n0.x, n0.y, n0.z).multiply(f(dn, sN)).multiply(new THREE.Matrix4().makeScale(ln / lr, 1.06, 1.06)).multiply(f(dr, s0).transpose()).multiply(new THREE.Matrix4().makeTranslation(-r0.x, -r0.y, -r0.z)); };
    const side = this.handA.clone().transformDirection(h.W); put(M[1], H[1], H[WR], this.handA, e, w, side); const hr = new THREE.Vector3().crossVectors(H[1].clone().sub(H[0]), H[WR].clone().sub(H[1])), hn = new THREE.Vector3().crossVectors(e.clone().sub(sh), w.clone().sub(e)); put(M[0], H[0], H[1], hr, sh, e, hn);
  }
}
