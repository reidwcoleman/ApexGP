import * as THREE from 'three';
import { Avatar, type Pose } from './avatar.ts';
import type { Cast } from './cast.ts';
import type { Slab, Swift } from './swift.ts';
import { heldGeo, kiteGeo } from './arms.ts';
import { LAYER } from './shared.ts';

/**
 * Everybody in sight who isn't one of the nearest few, for the lighter mode. A body with bones is dear to draw, but anyone who can shoot you has to be
 * there to be seen: so each skin is caught once in a dozen attitudes, and those are drawn with the scenery, many at a time.
 */
export type Stance = 'stand' | 'aim' | 'run0' | 'run1' | 'run2' | 'run3' | 'crouch' | 'jump' | 'dive' | 'kite' | 'down' | 'sit';
const BASE: Pose = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, ground: true, crouch: false, slide: false, air: 0, aim: false, held: 'kestrel', tier: 1, reload: 0, swing: 0, use: 0, build: false, swim: false, emote: '' };
const run = (): Partial<Pose> => ({ vz: 6 });
const STANCES: Record<Stance, Partial<Pose>> = {
  stand: {}, aim: { aim: true }, run0: run(), run1: run(), run2: run(), run3: run(), crouch: { crouch: true }, jump: { ground: false, vy: 3 },
  dive: { ground: false, air: 1, vy: -20 }, kite: { ground: false, air: 2, vy: -5 }, down: { down: true, held: '' }, sit: { ride: 2 },
};
export const STANCE = Object.keys(STANCES) as Stance[];
interface Still { slab: Slab; hand: THREE.Matrix4; kite: THREE.Matrix4 }
const A = new THREE.Matrix4(), B = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), WHITE = [1, 1, 1, 1];
export class Crowd {
  private cast: Cast; private swift: Swift; private near: THREE.Material; private far: THREE.Material;
  private men = new Map<string, Still>();
  private shared = new Map<string, Record<string, THREE.BufferAttribute>>();
  private things = new Map<string, Slab>();
  private used = new Set<Slab>();
  private jobs: [string, Stance][] = [];
  private asked = new Set<string>();
  private sitter: { skin: string; av: Avatar } | null = null;
  private baked = false;
  constructor(cast: Cast, swift: Swift, near: THREE.Material, far: THREE.Material) { (this.cast = cast), (this.swift = swift), (this.near = near), (this.far = far); }
  private key(skin: string) { return this.cast.has(skin) ? skin : skin + '?'; }
  /** these will be about: have them caught, a little at a time (work) */
  expect(skins: string[]) {
    for (const s of new Set(skins)) if (!this.asked.has(this.key(s))) { this.asked.add(this.key(s)); for (const k of STANCE) this.jobs.push([s, k]); }
  }
  /** one more of them; false when there's nothing left to do */
  work(): boolean {
    const j = this.jobs.shift();
    if (!j) { this.sitter?.av.dispose(); this.sitter = null; return false; }
    this.catch(j[0], j[1]);
    return true;
  }
  private catch(skin: string, stance: Stance): Still {
    const id = this.key(skin), k = id + '|' + stance, was = this.men.get(k);
    if (was) return was;
    if (this.sitter?.skin !== id) { this.sitter?.av.dispose(); this.sitter = { skin: id, av: new Avatar(this.cast, skin, this.near) }; }
    const av = this.sitter!.av, n = stance.startsWith('run') ? +stance[3] : -1, pose = { ...BASE, ...STANCES[stance] };
    // (three long moments: whatever eases from one attitude to another has got there)
    for (let i = 0; i < 3; i++) { if (n >= 0) (av as unknown as { phase: number }).phase = (n / 4 + 10 - (0.9 * 6) / 4.1 + 10) % 1; av.update(0.9, pose, false); }
    av.root.updateMatrixWorld(true);
    const mesh = av.meshes[2], g = mesh.geometry, sk = mesh.skeleton, p = g.getAttribute('position'), nr = g.getAttribute('normal'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), N = p.count;
    const M = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements), pos = new Float32Array(N * 3), nor = new Int8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = nr.getX(i), v = nr.getY(i), w = nr.getZ(i);
      let X = 0, Y = 0, Z = 0, U = 0, V = 0, W = 0, all = 0;
      for (let c = 0; c < 4; c++) {
        const t = sw.getComponent(i, c);
        if (t < 0.01) continue;
        const m = M[si.getComponent(i, c)];
        all += t;
        X += t * (m[0] * x + m[4] * y + m[8] * z + m[12]); Y += t * (m[1] * x + m[5] * y + m[9] * z + m[13]); Z += t * (m[2] * x + m[6] * y + m[10] * z + m[14]);
        U += t * (m[0] * u + m[4] * v + m[8] * w); V += t * (m[1] * u + m[5] * v + m[9] * w); W += t * (m[2] * u + m[6] * v + m[10] * w);
      }
      const l = Math.hypot(U, V, W) || 1;
      pos[i * 3] = X / all; pos[i * 3 + 1] = Y / all; pos[i * 3 + 2] = Z / all;
      nor[i * 4] = (U / l) * 127; nor[i * 4 + 1] = (V / l) * 127; nor[i * 4 + 2] = (W / l) * 127;
    }
    let same = this.shared.get(id);
    if (!same) {
      const c = g.getAttribute('aSkin'), col = new Uint8Array(N * 4), mat = new Uint16Array(N * 4), H = THREE.DataUtils.toHalfFloat;
      for (let i = 0; i < N; i++) { for (let q = 0; q < 3; q++) col[i * 4 + q] = Math.round(c.getComponent(i, q) * 255); mat[i * 4] = H(LAYER.plain); mat[i * 4 + 2] = H(0.06); }
      this.shared.set(id, (same = { uv: new THREE.BufferAttribute(new Float32Array(N * 2), 2), aCol: new THREE.BufferAttribute(col, 4, true), aMat: new THREE.Float16BufferAttribute(mat, 4) }));
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    for (const a of Object.keys(same)) o.setAttribute(a, same[a]);
    o.setIndex(g.index);
    const r: Still = { slab: this.swift.slab(o, this.far, 4), hand: av.gun.matrixWorld.clone(), kite: av.kite.matrixWorld.clone() };
    this.men.set(k, r);
    return r;
  }
  begin() {
    for (const s of this.used) s.count = 0;
    this.used.clear();
    this.baked = false;
  }
  private put(s: Slab, m: THREE.Matrix4) { s.put(s.count++, m.elements as unknown as Float32Array, WHITE); s.fresh = true; this.used.add(s); }
  private thing(k: string, make: () => THREE.BufferGeometry): Slab {
    let s = this.things.get(k);
    if (!s) this.things.set(k, (s = this.swift.slab(make(), this.far, 4)));
    return s;
  }
  /** one of them, where they are; what they're carrying, and the kite they're under */
  draw(skin: string, stance: Stance, x: number, y: number, z: number, yaw: number, scale: number, held: string, tier: number, kite: [number, number]) {
    const id = this.key(skin);
    let m = this.men.get(id + '|' + stance);
    if (!m) {
      // (not caught yet: one is done on the spot, and the rest make do with how they stand)
      if (!this.baked) (this.baked = true), (m = this.catch(skin, stance)); else m = this.men.get(id + '|stand') ?? this.catch(skin, 'stand');
    }
    A.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.setScalar(scale));
    this.put(m.slab, A);
    if (stance === 'kite') this.put(this.thing('kite' + kite, () => kiteGeo(kite[0], kite[1])), B.multiplyMatrices(A, m.kite));
    else if (held && stance !== 'dive' && stance !== 'down') this.put(this.thing(held + tier, () => heldGeo(held, tier)), B.multiplyMatrices(A, m.hand));
  }
}
