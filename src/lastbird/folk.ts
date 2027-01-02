import * as THREE from 'three';
import { Person, type Look, type PeopleKit } from '../people/Humans.ts';
import type { GunId, Kind } from './kit.ts';
import { LOW, relight, type Part } from './look.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Foe } from './sim.ts';
import type { Space, V3 } from './space.ts';

/**
 * The crew. Their legs walk by the shared people's own animations; above the belt it is worked out: the back and head bend to
 * where they look, and both arms reach for the gun. (The limbs and the way a body falls are Kickplate's.) Bodies are made
 * before they are needed and used again.
 */
const LEFT: Record<GunId, [number, number]> = { ar: [0.045, 0.3], ak: [0.04, 0.25], smg: [0.02, 0.2], shotgun: [0.03, 0.32], sniper: [0.03, 0.3], pistol: [-0.03, 0.02], dmr: [0.035, 0.3], lmg: [0.025, 0.27] };
const J = ['Head', 'neck_01', 'pelvis', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] as const;
const TIES: [number, number, number?][] = [[0, 1], [1, 3], [1, 4], [3, 4], [1, 2], [3, 2], [4, 2], [3, 5], [5, 7], [4, 6], [6, 8], [2, 9], [2, 10], [9, 10], [9, 11], [11, 13], [10, 12], [12, 14], [3, 9], [4, 10], [3, 10], [4, 9], [0, 3, 0.8], [0, 4, 0.8]];
/** who is who: the plain crew in black or olive, those who rush in grey; the heavy with a helmet and more to him; the captain in a shirt */
const WEAR: Record<Kind, { bodies: string[]; helmet?: number; vest?: number; build?: number; tone?: [number, number, number] }> = {
  rifle: { bodies: ['Military_Male_04', 'Military_Male_03'], vest: 0x39322a }, rusher: { bodies: ['Military_Male_03'], tone: [0.62, 0.64, 0.7] }, breacher: { bodies: ['Military_Male_01'], helmet: 0x3a3d36, vest: 0x2b2f27 }, sniper: { bodies: ['Military_Male_04'], tone: [0.85, 0.95, 0.78] }, heavy: { bodies: ['Military_Male_01'], helmet: 0x1d1f22, vest: 0x1e2023, build: 1.13, tone: [0.55, 0.57, 0.64] }, captain: { bodies: ['Military_Male_03'], build: 1.04, tone: [1.7, 1.5, 1.2] },
};
export const CAST = [...new Set(Object.values(WEAR).flatMap((w) => w.bodies))];
const F = new THREE.Frustum(), M4 = new THREE.Matrix4(), S1 = new THREE.Sphere(new THREE.Vector3(), 1.7);
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
let made = 0;
/** the same people in fewer triangles, near and far (small computers; filled in by play.ts) */
export const SLIM = new Map<string, { verts: number; near: Uint16Array; far: Uint16Array; made?: [THREE.BufferGeometry, THREE.BufferGeometry] }>();
function slim(name: string, g: THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry] | null {
  const q = SLIM.get(name); if (!q || q.verts !== g.attributes.position.count) return null;
  return (q.made ??= [q.near, q.far].map((i) => { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) o.setAttribute(k, g.attributes[k]); o.setIndex(new THREE.BufferAttribute(i, 1)); o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere; return o; }) as [THREE.BufferGeometry, THREE.BufferGeometry]);
}
/** the dark under each of them, all drawn at once (small computers, which have no shadows that move) */
let spots: THREE.InstancedMesh | null = null;
const joined = new Map<string, THREE.BufferGeometry>();
/** a gun and its sight as one piece */
export function wholeGun(guns: Map<string, THREE.BufferGeometry>, g: string, sight: string, y: number, z: number): THREE.BufferGeometry {
  const key = `${g}|${sight}|${y}|${z}`; let o = joined.get(key); if (!o) { const all = [...guns].filter(([k]) => k.split('_')[0] === g || k === sight).map(([k, q]) => (k === sight ? q.clone().translate(0, y, z) : q)); o = all.length > 1 ? mergeGeometries(all)! : all[0]; joined.set(key, o); } return o;
}
/** how high a chest the vest was cut for */ const VESTY = 1.3;
/** steps a second for a falling body, and what the air leaves of its speed in one */
const RATE = 180, DRAG = 0.994, DOWN = 0.47;

export class Body {
  readonly p: Person; readonly gun = new THREE.Group(); readonly kind: Kind;
  /** whose it is just now (0: nobody's) */ id = 0; private held: string | null = null;
  limp: { a: V3; b: V3 }[] | null = null; private rest: number[] = []; limpT = 0; private clip = ''; private kick = 0; private hitK = 0; private readonly hitD = new THREE.Vector3(); private readonly at = new THREE.Vector3(); private fresh = true; private low = 0; private owed = 0; private skip = 0; private calmK = 0;
  private slim: [THREE.BufferGeometry, THREE.BufferGeometry] | null = null; private spot = -1; private lit = false; private readonly size: number; private readonly skin: THREE.MeshStandardMaterial; private readonly guns: Map<string, THREE.BufferGeometry>; private readonly mat: THREE.Material; private readonly s: Space;
  constructor(kit: PeopleKit, kind: Kind, size: number, guns: Map<string, THREE.BufferGeometry>, mat: THREE.Material, gear: { helmet?: THREE.BufferGeometry; vest?: THREE.BufferGeometry }, s: Space, scene: THREE.Object3D, wear: (c: number) => THREE.Material) {
    this.kind = kind; this.size = size; this.guns = guns; this.mat = mat; this.s = s; const w = WEAR[kind], body = w.bodies[made++ % w.bodies.length];
    this.p = new Person(kit, { female: false, tone: 0.4, hair: 'none', hairColor: 0x1a1512, top: 'none', topColor: 0x222222, bottom: 'none', bottomColor: 0x222222, tint: 0, body, head: body, build: w.build ?? 1 } as Look, true); this.p.root.scale.setScalar(size);
    const lm = this.p.asset.lm, sk = lm.skull, R = lm.skullR;
    const helmet = gear.helmet, odd = made % 3; if (w.helmet !== undefined && helmet) this.p.attachProp(helmet.clone().translate(0, -1.72, -0.028).scale(Math.max(1.04, R.x / 0.092), Math.max(1.04, R.y / 0.081), Math.max(1.04, R.z / 0.116)).translate(sk.x, sk.y, sk.z), 'Head', wear(w.helmet));
    if (w.vest !== undefined && gear.vest && !(kind === 'rifle' && odd === 2)) { const c = new THREE.Vector3(0, 1.3, -0.02); this.p.attachProp(gear.vest.clone().translate(-c.x, -c.y, -c.z).scale(1.07, 1.03, 1.14).translate(c.x, c.y + lm.pos.spine_03.y - VESTY, c.z), 'spine_03', wear(w.vest)); }
    this.p.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (!(x as THREE.ShaderMaterial).isShaderMaterial) relight(x, 0.5); });
    if (LOW.on) { this.spot = made - 1; if (!spots) { spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blob(), 40); spots.frustumCulled = false; spots.renderOrder = 1; spots.userData.still = true; for (let i = 0; i < 40; i++) spots.setMatrixAt(i, M4.makeScale(0, 0, 0)); } scene.add(spots); }
    if (LOW.on) { this.p.body.material = relight(new THREE.MeshLambertMaterial({ map: this.p.asset.body.map }), 0.5); this.slim = slim(body, this.p.body.geometry); if (this.slim) this.p.body.geometry = this.slim[0]; }
    this.skin = this.p.body.material as THREE.MeshStandardMaterial; this.p.root.userData.still = this.gun.userData.still = true;
    { const k = this.p.body.skeleton, up = k.update.bind(k); k.update = () => { if (this.moved) { this.moved = false; up(); } }; }   // (a pose that has not changed need not be sent again)
    this.skin.color.setRGB(...(w.tone ?? [1.1, 1.1, 1.1]) as [number, number, number]); scene.add(this.p.root, this.gun); this.hide();
  }
  get free() { return !this.id; }
  take(f: Foe) { this.id = f.id; this.limp = null; this.fresh = true; this.low = this.kick = this.hitK = 0; this.gun.visible = this.p.root.visible = true; this.clip = ''; }
  hide() { this.id = 0; this.limp = null; this.p.root.visible = this.gun.visible = false; this.under(0, 0, 0, false); }
  shot() { this.kick = 1; }
  hit(d: V3, k: number) { this.hitK = Math.min(1, this.hitK + k); this.hitD.set(d.x, d.y, d.z); }
  /** dir: which way what did it was going */
  fall(dir: V3, hard: number, vel: V3, head: boolean) {
    this.p.root.updateMatrixWorld(true);
    this.limp = J.map((n) => { this.p.bones[n].getWorldPosition(v); return { a: { x: v.x, y: v.y, z: v.z }, b: { x: v.x - vel.x / RATE, y: v.y - vel.y / RATE, z: v.z - vel.z / RATE } }; }); this.rest = TIES.map(([i, k]) => dist(this.limp![i].a, this.limp![k].a));
    this.limp.forEach((j, i) => { const f = (head ? (i < 2 ? 2 : 0.25) : i < 5 ? 1 : 0.35) * hard * (0.7 + Math.random() * 0.6); j.b.x -= (dir.x * f) / RATE; j.b.y -= (dir.y * f + 0.6) / RATE; j.b.z -= (dir.z * f) / RATE; }); this.limpT = this.acc = 0;
  }
  private acc = 0; private moved = true;
  private unseen(x: number, y: number, z: number, cam: THREE.Camera) { F.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); S1.center.set(x, y, z); return !F.intersectsSphere(S1); }
  private under(x: number, y: number, z: number, on: boolean) { if (!spots || this.spot < 0 || this.spot >= 40 || (!on && !this.lit)) return; this.lit = on; spots.setMatrixAt(this.spot, on ? M4.makeTranslation(x, y, z) : M4.makeScale(0, 0, 0)); spots.instanceMatrix.needsUpdate = true; }
  /** the lying: how long, and gone when it is time */
  lie(dt: number) { this.under(0, 0, 0, false); this.flop(dt); if (this.limpT < 3.4) { this.moved = true; this.p.root.updateMatrixWorld(true); this.gun.updateMatrixWorld(true); } if (this.limp && (this.limp[2].a.y < -90 || this.limpT > 22)) this.hide(); }
  /** tilt: how far the deck leans under them */
  update(dt: number, a: Foe, cam: THREE.Camera) {
    const seen = !this.unseen(a.x, a.y + 0.9, a.z, cam), k = this.size, far = Math.hypot(a.x - cam.position.x, a.z - cam.position.z); this.p.root.visible = this.gun.visible = true;
    this.under(a.x, a.y + 0.02, a.z, seen && a.grounded); this.owed += dt;
    // (behind your back, or far off: not every frame)
    if (!this.fresh && this.skip++ % (seen ? (LOW.on ? (far > 34 ? 4 : far > 20 ? 3 : far > 9 ? 2 : 1) * (LOW.busy && far > 6 ? 2 : 1) : far > 55 ? 3 : 1) : LOW.on ? 10 : 4)) return; this.moved = true; if (this.slim) this.p.body.geometry = this.slim[far > 15 ? 1 : 0];
    dt = Math.min(0.1, this.owed); this.owed = 0; if (this.fresh || this.at.distanceTo(v.set(a.x, a.y, a.z)) > 2) this.at.set(a.x, a.y, a.z); this.fresh = false; this.at.x += (a.x - this.at.x) * (1 - Math.exp(-dt * 26)); this.at.z += (a.z - this.at.z) * (1 - Math.exp(-dt * 26)); this.at.y += (a.y - this.at.y) * (1 - Math.exp(-dt * 13));
    const sp = Math.hypot(a.vx, a.vz), fwd = -(a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw)), clip = sp < 0.4 ? 'idle' : sp < 3 ? 'walk' : 'run', root = this.p.root; if (clip !== this.clip) { this.p.play(clip, { fade: 0.16, offset: Math.random() }); this.clip = clip; }
    root.position.copy(this.at); const side = a.vx * Math.cos(a.yaw) - a.vz * Math.sin(a.yaw), turn = sp > 0.4 ? THREE.MathUtils.clamp(Math.atan2(side, Math.max(0.6, Math.abs(fwd))), -0.8, 0.8) * (fwd < -0.3 ? -1 : 1) : 0; root.rotation.set(0, a.yaw + Math.PI - turn * 0.75, 0, 'YXZ');
    this.p.update(dt * (clip === 'walk' ? Math.max(0.6, sp / 1.45) * (fwd < -0.3 ? -1 : 1) : clip === 'run' ? (sp / 4.2) * (fwd < -0.6 ? -1 : 1) : 1));
    const B = this.p.bones, sin = Math.sin(a.yaw), cos = Math.cos(a.yaw); this.low += (a.low * DOWN - this.low) * (1 - Math.exp(-dt * 16)); if (this.low > 0.01) this.squat(this.low, a.yaw - turn * 0.75);
    // a round taken shows: the back gives the way it was going
    this.hitK = Math.max(0, this.hitK - dt * 4.5); const give = this.hitK * this.hitK, hf = -(this.hitD.x * sin + this.hitD.z * cos) * give, hs = (this.hitD.x * cos - this.hitD.z * sin) * give, stag = a.stag > 0 ? 0.3 : 0;
    for (const [n, w] of [['spine_01', 0.25], ['spine_02', 0.35], ['spine_03', 0.4]] as const) this.twist(n, turn * 0.75 * w + hs * 0.8 * w, -a.pitch * w * 0.6 + (sp > 3 ? 0.16 : 0.07) + this.low * 0.25 * w + hf * 1.1 * w + stag * w * (hf < 0 ? -1 : 1), -hs * 0.5 * w, a.yaw); this.twist('Head', 0, -a.pitch * 0.3 + hf * 0.7, 0, a.yaw);
    root.updateMatrixWorld(true); this.arm(a.gun); B.upperarm_r.getWorldPosition(v); this.kick = Math.max(0, this.kick - dt * 12); this.calmK += ((a.mode === 'calm' ? 1 : sp > 4 && a.left <= 0 ? 0.55 : 0) - this.calmK) * (1 - Math.exp(-dt * 7));
    const low = this.calmK * 0.72, pitch = a.pitch - low, id = a.gun, reach = ((id === 'pistol' ? 0.46 : 0.31) - this.kick * 0.05) * k, rx = cos * -0.09, rz = -sin * -0.09, cp = Math.cos(pitch), f = { x: -sin * cp, y: Math.sin(pitch), z: -cos * cp }, up = (id === 'pistol' ? 0.06 : -0.045) * k;
    this.gun.position.set(v.x + rx + f.x * reach, v.y + up + f.y * reach - low * 0.06, v.z + rz + f.z * reach); this.gun.rotation.set(-pitch - this.kick * 0.06, a.yaw + Math.PI + this.calmK * 0.5, 0, 'YXZ'); this.gun.updateMatrixWorld(true);
    const L = LEFT[id]; this.reach('r', v.set(0, -0.035, -0.075).applyMatrix4(this.gun.matrixWorld), { x: cos * 0.6 + sin * 0.2, y: -1, z: -sin * 0.6 + cos * 0.2 }); this.reach('l', v.set(0.02, L[0] - 0.03, L[1] - 0.05).applyMatrix4(this.gun.matrixWorld), { x: -cos * 0.5, y: -1, z: sin * 0.5 }); root.updateMatrixWorld(true);
  }
  private arm(g: GunId) { if (g === this.held) return; this.held = g; this.gun.clear(); const o = new THREE.Mesh(wholeGun(this.guns, g, g === 'ak' || g === 'ar' || g === 'smg' || g === 'lmg' ? 's_dot' : g === 'sniper' ? 's_scope' : '', g === 'sniper' ? 0.1065 : g === 'lmg' ? 0.1215 : 0.1, 0.02), this.mat); o.castShadow = !LOW.on; this.gun.add(o); }

  /** turn a bone about the way the person faces: round (yaw), forward (pitch) and to the side (roll) */
  private twist(n: string, y: number, x: number, z: number, yaw: number) {
    const b = this.p.bones[n];
    if (!b) return;
    q2.setFromAxisAngle(v2.set(0, 1, 0), yaw + Math.PI);
    q.setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    q.premultiply(q2).multiply(q2.invert());
    b.parent!.getWorldQuaternion(q3);
    b.quaternion.premultiply(q3.clone().invert().multiply(q).multiply(q3));
    b.updateMatrixWorld(true);
  }
  /** down on bent knees: the hips come down, the feet stay where they were, one a step ahead of the other */
  private squat(d: number, yaw: number) {
    const B = this.p.bones, root = this.p.root, k = d / 0.46, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    root.updateMatrixWorld(true);
    const feet = (['l', 'r'] as const).map((s) => { const f = B[`foot_${s}`]; return { s, p: f.getWorldPosition(new THREE.Vector3()), q: f.getWorldQuaternion(new THREE.Quaternion()) }; });
    root.position.y -= d;
    root.updateMatrixWorld(true);
    for (const { s, p, q: was } of feet) {
      const e = (s === 'l' ? 0.2 : -0.24) * k, w = (s === 'l' ? -1 : 1) * 0.05 * k;
      p.x += fx * e - fz * w; p.z += fz * e + fx * w;
      if (s === 'r') p.y += 0.07 * k;
      this.limb(`thigh_${s}`, `calf_${s}`, `foot_${s}`, p, { x: fx - fz * w * 6, y: s === 'l' ? 0.5 : -0.5, z: fz + fx * w * 6 });
      const f = B[`foot_${s}`];
      f.parent!.getWorldQuaternion(q3).invert();
      f.quaternion.copy(q3.multiply(was));
      if (s === 'r') this.twist('foot_r', 0, 0.6 * k, 0, yaw);
      f.updateMatrixWorld(true);
    }
  }

  /** lay a bone along a direction (from it to the bone it carries) */
  private point(n: string, child: string, d: THREE.Vector3) {
    const b = this.p.bones[n], c = this.p.bones[child];
    b.getWorldQuaternion(q);
    v2.copy(c.position).normalize().applyQuaternion(q);
    q.premultiply(q2.setFromUnitVectors(v2, d));
    b.parent!.getWorldQuaternion(q3).invert();
    b.quaternion.copy(q3.multiply(q));
    b.updateMatrixWorld(true);
  }
  private reach(s: 'l' | 'r', to: THREE.Vector3, pole: V3) { this.limb(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, to, pole); }
  /** an arm or a leg brought to a place, its joint towards the pole */
  private limb(A: string, E: string, H: string, to: THREE.Vector3, pole: V3) {
    const B = this.p.bones, t = to.clone(), a = B[A].getWorldPosition(new THREE.Vector3()), e = B[E].getWorldPosition(new THREE.Vector3()), h = B[H].getWorldPosition(new THREE.Vector3());
    const l1 = a.distanceTo(e), l2 = e.distanceTo(h), d = t.clone().sub(a), l = Math.min(d.length(), (l1 + l2) * 0.995);
    d.normalize();
    const k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), o = Math.sqrt(Math.max(0, l1 * l1 - k * k)), p = new THREE.Vector3(pole.x, pole.y, pole.z);
    p.addScaledVector(d, -p.dot(d)).normalize();
    const elbow = a.clone().addScaledVector(d, k).addScaledVector(p, o), end = a.clone().addScaledVector(d, l);
    this.point(A, E, elbow.clone().sub(a).normalize());
    this.point(E, H, end.sub(elbow).normalize());
  }

  private flop(dt: number) {
    if ((this.limpT += dt) > 3.2 && this.limp![2].a.y > -2) return;
    // (always the same step, however slowly the world is going: a joint's speed is how far it went in the last one)
    this.acc = Math.min(0.06, this.acc + dt);
    const L = this.limp!, h = 1 / RATE, n = Math.floor(this.acc * RATE);
    this.acc -= n * h;
    for (let k = 0; k < n; k++) {
      for (const j of L) {
        const vx = (j.a.x - j.b.x) * DRAG, vy = (j.a.y - j.b.y) * DRAG - 15 * h * h, vz = (j.a.z - j.b.z) * DRAG;
        j.b = { ...j.a };
        this.shift(j, vx, vy, vz);
      }
      for (let i = 0; i < 6; i++) TIES.forEach(([p, r, slack], t) => {
        const a = L[p].a, b = L[r].a, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6;
        let want = this.rest[t];
        if (slack) { if (d >= want * slack) return; want *= slack; }
        const f = ((d - want) / d) * 0.5;
        a.x += dx * f; a.y += dy * f; a.z += dz * f; b.x -= dx * f; b.y -= dy * f; b.z -= dz * f;
      });
      for (const j of L) { const f = this.s.floorUnder(j.a.x, j.a.y + 0.14, j.a.z, 0.02) + 0.07; if (j.a.y < f) { j.a.y = f; j.b.y = f; /* (put back on the floor, not thrown off it) */ j.b.x += (j.a.x - j.b.x) * 0.35; j.b.z += (j.a.z - j.b.z) * 0.35; } }
    }
    // the skeleton along them
    const at = (i: number) => new THREE.Vector3(L[i].a.x, L[i].a.y, L[i].a.z), B = this.p.bones, root = this.p.root;
    const pel = at(2), neck = at(1), up = neck.clone().sub(pel).normalize(), across = at(3).sub(at(4)).normalize(), f = across.clone().cross(up).normalize();
    // (built facing +z with the left at +x)
    const m = new THREE.Matrix4().makeBasis(up.clone().cross(f).normalize(), up, f);
    if (this.clip !== 'limp') { this.p.play('idle', { fade: 0 }); this.p.mixer.update(0); this.p.mixer.stopAllAction(); this.clip = 'limp'; }
    root.quaternion.setFromRotationMatrix(m);
    root.updateMatrixWorld(true);
    root.position.add(pel.sub(B.pelvis.getWorldPosition(v)));
    root.updateMatrixWorld(true);
    for (const [a, c, i, k] of [['thigh_l', 'calf_l', 9, 11], ['calf_l', 'foot_l', 11, 13], ['thigh_r', 'calf_r', 10, 12], ['calf_r', 'foot_r', 12, 14], ['upperarm_l', 'lowerarm_l', 3, 5], ['lowerarm_l', 'hand_l', 5, 7], ['upperarm_r', 'lowerarm_r', 4, 6], ['lowerarm_r', 'hand_r', 6, 8], ['neck_01', 'Head', 1, 0]] as const) this.point(a, c, at(k).sub(at(i)).normalize());
    // the gun has been let go of
    if (this.limpT < 1.5 && this.gun.visible) { const y = this.s.floorUnder(this.gun.position.x, this.gun.position.y, this.gun.position.z, 0.05) + 0.03; this.gun.position.y = Math.max(y, this.gun.position.y - this.limpT * 9.8 * dt); this.gun.rotation.z += (Math.PI / 2 - this.gun.rotation.z) * Math.min(1, dt * 6); this.gun.rotation.x *= Math.exp(-dt * 6); }
    root.updateMatrixWorld(true);
    this.gun.updateMatrixWorld(true);
  }
  /** a joint moved, stopped by what is in the way */
  private shift(j: { a: V3; b: V3 }, x: number, y: number, z: number) {
    const l = Math.hypot(x, y, z);
    if (l < 1e-6) return;
    const h = this.s.ray(j.a, { x: x / l, y: y / l, z: z / l }, l + 0.06);
    if (h) { const k = (x * h.n.x + y * h.n.y + z * h.n.z); x = (x - h.n.x * k) * 0.7; y = (y - h.n.y * k) * 0.7; z = (z - h.n.z * k) * 0.7; const m = Math.hypot(x, y, z); if (m < 1e-6 || this.s.ray(j.a, { x: x / m, y: y / m, z: z / m }, m + 0.04)) return; }
    j.a.x += x; j.a.y += y; j.a.z += z;
  }
  head(out: THREE.Vector3) { return this.p.bones.Head.getWorldPosition(out); }
  chest(out: THREE.Vector3) { return this.p.bones.spine_03.getWorldPosition(out); }
}
let BLOB: THREE.Material | null = null;
function blob() {
  if (BLOB) return BLOB;
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = c.height = 64;
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(0.45, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return (BLOB = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

