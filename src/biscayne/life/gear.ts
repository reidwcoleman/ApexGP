import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { loadBx } from '../bx';
import { U } from '../uniforms';
import { LAYER } from '../gfx/shadows';
const { attribute, vec3, vec4, float, Fn, sin, cos, select, mix, positionPrevious, cameraViewMatrix, normalize, max, varying } = TSL as any;
/** What people have with them: dogs on leashes, rented scooters, longboards, umbrellas (tools/biscayne/life/gear.py). A few dozen at most, one draw for each sort and level; legs and wheels turn in the vertex shader. */
export type GearKind = 'labrador' | 'terrier' | 'scooter' | 'board' | 'umbrella';
export interface Gear { /** turn = the angle of the wheels, or where the dog is in its stride (rad); swing = how far the legs go, 0..1 */ set(x: number, y: number, z: number, yaw: number, turn?: number, swing?: number, lean?: number): void; remove(): void; kind: GearKind }
interface Leash { set(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void; remove(): void }
const CAP = 64, W = 16; interface One { d: Float32Array; first: boolean }
const LEASH = 14;
export class GearBox {
  private sorts = new Map<string, { near: THREE.Mesh; far: THREE.Mesh | null; list: One[] }>(); private leash!: { mesh: THREE.Mesh; list: Float32Array[] }; private group = new THREE.Group();
  async init(c: Ctx) {
    const bx = await loadBx('life/gear.binz'), mat = this.material(); this.group.name = 'gear'; c.scene.add(this.group);
    const geo = (k: string) => { const a = bx.a, n = a[k + 'p'].length / 3, m = a[k + 'm'] as Uint8Array, g = new THREE.InstancedBufferGeometry(), P = a[k + 'p'] as Float32Array, s = k.startsWith('terrier') ? .62 : 1, leg = k.startsWith('terrier') ? .72 : 1, piv = new Float32Array(n * 4); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(padded(a[k + 'n'] as Int8Array), 4, true)); g.setAttribute('tone', new THREE.BufferAttribute(a[k + 'c'] as Uint8Array, 4, true)); g.setAttribute('part', new THREE.BufferAttribute(m, 4, true)); g.setIndex(new THREE.BufferAttribute(a[k + 'i'] as Uint32Array, 1));
      // hinges: hip y, z and knee y, z of the leg (or the axle of the wheel)
      for (let i = 0; i < n; i++) { const p = m[i * 4]; const v = p === 0 ? [0, 0, 0, 0] : p <= 2 ? [.40 * leg * s, .19 * s, .20 * leg * s, .17 * s] : p <= 4 ? [.41 * leg * s, -.26 * s, .24 * leg * s, -.25 * s] : p === 5 ? [.45 * s, .30 * s, 0, 0] : p === 6 ? [.50 * leg * s, -.36 * s, 0, 0] : k.startsWith('scooter') ? [.108, p === 7 ? .41 : -.33, 0, 0] : [.035, p === 7 ? .30 : -.30, 0, 0]; piv.set(v, i * 4); }
      g.setAttribute('hinge', new THREE.BufferAttribute(piv, 4)); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * W), W); ib.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((q, i) => g.setAttribute(q, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = 0; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; mesh.name = 'gear.' + k; mesh.layers.set(LAYER.main); this.group.add(mesh); return mesh; };
    for (const k of ['labrador', 'terrier', 'scooter', 'board', 'umbrella']) this.sorts.set(k, { near: geo(k + '0'), far: bx.a[k + '1p'] ? geo(k + '1') : null, list: [] });
    // the leash: a thin strap that hangs a little
    { const n = 9, m = 4, p: number[] = [], ix: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) p.push(i / (n - 1), Math.cos(j / m * 6.283), Math.sin(j / m * 6.283)); for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; ix.push(a, b, b + m, a, b + m, a + m); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(LEASH * 8), 8); ib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = 0; const mt = new THREE.MeshStandardNodeMaterial({ color: 0x20242c, roughness: .7 }), a = attribute('iA', 'vec4'), b = attribute('iB', 'vec4'), q = attribute('position', 'vec3'), t = q.x, sag = t.mul(t.oneMinus()).mul(4).mul(b.w); mt.positionNode = vec3(mix(a.x, b.x, t).add(q.y.mul(.005)), mix(a.y, b.y, t).sub(sag).add(q.z.mul(.005)), mix(a.z, b.z, t).add(q.y.mul(.005))); mt.normalNode = cameraViewMatrix.mul(vec4(vec3(0, 1, 0), 0)).xyz; const mesh = new THREE.Mesh(g, mt); mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'gear.leash'; mesh.layers.set(LAYER.main); this.group.add(mesh); this.leash = { mesh, list: [] }; }
  }
  private material() {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), C = attribute('iC', 'vec4'), D = attribute('iD', 'vec4'), pt = attribute('part', 'vec4'), h = attribute('hinge', 'vec4'), tone = attribute('tone', 'vec4'), id = pt.x.mul(255).add(.5).floor(), w = pt.y;
    const about = (p: any, y: any, z: any, a: any) => { const c = cos(a), s = sin(a), py = p.y.sub(y), pz = p.z.sub(z); return vec3(p.x, py.mul(c).sub(pz.mul(s)).add(y), py.mul(s).add(pz.mul(c)).add(z)); };
    const pose = (p0: any, turn: any, swing: any) => { // legs trot in diagonal pairs; the lower leg folds while it swings forward
      const off = select(id.equal(1).or(id.equal(4)), float(0), float(Math.PI)), ph = turn.add(off), leg = id.greaterThan(.5).and(id.lessThan(4.5)), bent = about(p0, h.z, h.w, max(cos(ph), 0).mul(swing).mul(.95).mul(select(p0.y.lessThan(h.z), h.z.sub(p0.y).div(max(h.z, .02)).mul(1.6).clamp(0, 1), float(0)))), leged = about(bent, h.x, h.y, sin(ph).mul(swing).mul(-.52).mul(w));
      const nod = about(p0, h.x, h.y, sin(turn.mul(2)).mul(swing).mul(.05).add(.02).mul(w)), wag = p0.add(vec3(sin(U.time.mul(11).add(C.w.mul(40))).mul(w).mul(.07), 0, 0)), wheel = about(p0, h.x, h.y, turn);
      return select(leg, leged, select(id.equal(5), nod, select(id.equal(6), wag, select(id.greaterThan(6.5), wheel, p0)))).add(vec3(0, sin(turn.mul(2)).mul(swing).mul(.007), 0)); };
    const place = (p: any, at: any, lean: any) => { const cl = cos(lean), sl = sin(lean), x = p.x.mul(cl).sub(p.y.mul(sl)), y = p.x.mul(sl).add(p.y.mul(cl)), c = cos(at.w), s = sin(at.w); return vec3(x.mul(c).add(p.z.mul(s)).add(at.x), y.add(at.y), p.z.mul(c).sub(x.mul(s)).add(at.z)); };
    m.positionNode = Fn(() => { const p = attribute('position', 'vec3'); positionPrevious.assign(place(pose(p, D.w, B.y), vec4(D.x, D.y, D.z, B.w), B.z)); return place(pose(p, B.x, B.y), A, B.z); })();
    const n = attribute('normal', 'vec4').xyz, c = cos(A.w), s = sin(A.w), nw = varying(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s)))); m.normalNode = normalize(cameraViewMatrix.mul(vec4(nw, 0)).xyz).mul(select((TSL as any).frontFacing, float(1), float(-1)));
    m.colorNode = varying(tone.xyz.pow(vec3(2.2)).mul(mix(vec3(1), C.xyz, pt.z))); m.roughnessNode = varying(tone.w); m.metalnessNode = float(0); m.name = 'gear'; return m;
  }
  /** tint = sRGB colour of the collar, the scooter's stem, the wheels, the canopy, or (for dogs) of the coat as `coat` */
  add(kind: GearKind, tint: number, seed = Math.random()): Gear {
    const S = this.sorts.get(kind)!, d = new Float32Array(W), o: One = { d, first: true }, c = new THREE.Color(tint); d.set([c.r, c.g, c.b, seed], 8); if (S.list.length < CAP) S.list.push(o); d[1] = -900;
    return { kind, set(x, y, z, yaw, turn = 0, swing = 0, lean = 0) { if (o.first) { d[12] = x; d[13] = y; d[14] = z; d[15] = turn; d[7] = yaw; o.first = false; } else { d[12] = d[0]; d[13] = d[1]; d[14] = d[2]; d[15] = d[4]; d[7] = d[3]; } d[0] = x; d[1] = y; d[2] = z; d[3] = yaw; d[4] = turn; d[5] = swing; d[6] = lean; }, remove() { const i = S.list.indexOf(o); if (i >= 0) S.list.splice(i, 1); } };
  }
  line(): Leash { const d = new Float32Array(8), L = this.leash.list; if (L.length < LEASH) L.push(d); return { set(ax, ay, az, bx, by, bz) { d[0] = ax; d[1] = ay; d[2] = az; d[4] = bx; d[5] = by; d[6] = bz; d[7] = Math.max(.015, .34 - Math.hypot(ax - bx, ay - by, az - bz) * .24); }, remove() { const i = L.indexOf(d); if (i >= 0) L.splice(i, 1); } }; }
  update(cam: THREE.Vector3) {
    const put = (m: THREE.Mesh, l: Float32Array[], w: number) => { const g = m.geometry as THREE.InstancedBufferGeometry, b = (g.getAttribute('iA') as THREE.InterleavedBufferAttribute).data, a = b.array as Float32Array; l.forEach((d, i) => a.set(d, i * w)); m.visible = l.length > 0; g.instanceCount = l.length; if (l.length) { b.clearUpdateRanges(); b.addUpdateRange(0, l.length * w); b.needsUpdate = true; } };
    for (const S of this.sorts.values()) { const n: Float32Array[] = [], f: Float32Array[] = []; for (const o of S.list) { const k = Math.hypot(o.d[0] - cam.x, o.d[2] - cam.z); if (k > 130 || o.first) continue; (S.far && k > 13 ? f : n).push(o.d); } put(S.near, n, W); if (S.far) put(S.far, f, W); } put(this.leash.mesh, this.leash.list.filter((d) => Math.hypot(d[0] - cam.x, d[2] - cam.z) < 45), 8);
  }
}
/** the graphics chip wants four numbers a corner */ function padded(a: Int8Array): Int8Array { const n = a.length / 3, o = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 4 + k] = a[i * 3 + k]; return o; }
