import * as THREE from 'three';
import { Person, type Look, type PeopleKit } from '../people/Humans.ts';
import type { FoeId, GunId } from './kit.ts';
import { LOW, relight, stuff, type Part } from './look.ts';
import type { Foe } from './sim.ts';
import type { Space, V3 } from './space.ts';

/**
 * The people who come for you. Their legs walk by the shared people's own animations; above the belt it is worked out: the
 * back and head bend to where they look, and both arms reach for the gun. (The limbs and the way a body falls are
 * Kickplate's.) Bodies are made before they are needed and used again.
 */
const LEFT: Record<GunId, [number, number]> = { carbine: [0.045, 0.3], smg: [0.04, 0.235], shotgun: [0.03, 0.32], dmr: [0.03, 0.27], pistol: [-0.03, 0.02], rocket: [0.02, 0.24], katana: [0, 0] };
const J = ['Head', 'neck_01', 'pelvis', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] as const;
const TIES: [number, number, number?][] = [[0, 1], [1, 3], [1, 4], [3, 4], [1, 2], [3, 2], [4, 2], [3, 5], [5, 7], [4, 6], [6, 8], [2, 9], [2, 10], [9, 10], [9, 11], [11, 13], [10, 12], [12, 14], [3, 9], [4, 10], [3, 10], [4, 9], [0, 3, 0.8], [0, 4, 0.8]];
/** what each kind wears. The Broker is the one in white */
const WEAR: Record<FoeId, { bodies: string[]; vest?: number; helmet?: boolean; build?: number; /** somebody else's face; a colour for the clothes */ head?: string; dye?: number }> = {
  suit: { bodies: ['Business_Male_02', 'Business_Male_05'] }, gunner: { bodies: ['Business_Male_06'], vest: 0x2a2624 }, blade: { bodies: ['Male_Adult_10'] }, breacher: { bodies: ['Security_Male_01'], vest: 0x4a3a30, helmet: true },
  sniper: { bodies: ['Male_Adult_03'] }, bruiser: { bodies: ['Business_Male_05'], vest: 0x5a1512, helmet: true, build: 1.16 }, shield: { bodies: ['Security_Male_01'] }, barman: { bodies: ['Pilot_Male_03'] }, broker: { bodies: ['Business_Male_02'], head: 'Business_Male_07', dye: 0xe9dfcc },
};
export const CAST = [...new Set(Object.values(WEAR).flatMap((w) => [...w.bodies, ...(w.head ? [w.head] : [])]))];
const F = new THREE.Frustum(), M4 = new THREE.Matrix4(), S1 = new THREE.Sphere(new THREE.Vector3(), 1.7);
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const dyes = new Map<number, THREE.Material>();
let made = 0;
/** steps a second for a falling body, and what the air leaves of its speed in one */
const RATE = 180, DRAG = 0.994;

export class Body {
  readonly p: Person;
  readonly gun = new THREE.Group();
  readonly kind: FoeId;
  /** whose it is just now (0: nobody's), and since when it has been lying there */
  id = 0; since = 0;
  private held: string | null = null;
  limp: { a: V3; b: V3 }[] | null = null;
  private rest: number[] = [];
  limpT = 0;
  private clip = '';
  private kick = 0;
  private hitK = 0; private readonly hitD = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private fresh = true;
  private low = 0; private thrown = 0; private swing = 0; private owed = 0; private skip = 0;
  private blob: THREE.Mesh | null = null;
  private readonly size: number;
  /** what a bouncer holds up, and the clothes (which light up when somebody is ready to be finished) */
  private plate: THREE.Group | null = null; private plateV = new THREE.Vector3(); private plateT = 0; private readonly skin: THREE.MeshStandardMaterial;

  constructor(kit: PeopleKit, kind: FoeId, size: number, private readonly guns: Map<string, THREE.BufferGeometry>, private readonly mat: THREE.Material, private readonly knife: [THREE.BufferGeometry, THREE.Material][], plate: [THREE.BufferGeometry, THREE.Material][] | null, arms: Map<string, Part>, private readonly s: Space, private readonly scene: THREE.Object3D, wearMat: (c: number) => THREE.Material) {
    this.kind = kind; this.size = size;
    const w = WEAR[kind], n = made++, body = w.bodies[n % w.bodies.length];
    this.p = new Person(kit, { female: false, tone: 0.4, hair: 'none', hairColor: 0x1a1512, top: 'none', topColor: w.dye ?? 0x222222, bottom: 'none', bottomColor: w.dye ?? 0x222222, tint: w.dye ? 1 : 0, body, head: w.head ?? body, build: w.build ?? 1 } as Look, true);
    this.p.root.scale.setScalar(size);
    const lm = this.p.asset.lm, sk = lm.skull, R = lm.skullR;
    if (w.vest !== undefined) { const m = dyes.get(w.vest) ?? wearMat(w.vest); dyes.set(w.vest, m); const on = (k: string, bone: string, f?: (g: THREE.BufferGeometry) => void) => { const g = arms.get(k)!.geo.clone(); f?.(g); this.p.attachProp(g, bone, m); }; on('vest', 'spine_03'); if (w.helmet) on('helmet', 'Head', (g) => g.translate(0, -1.72, -0.028).scale(Math.max(1.02, R.x / 0.092), Math.max(1.02, R.y / 0.081), Math.max(1.02, R.z / 0.116)).translate(sk.x, sk.y, sk.z)); }
    this.p.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (!(x as THREE.ShaderMaterial).isShaderMaterial) relight(x, 0.5); });
    if (LOW.on) { this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blob()); this.blob.renderOrder = 1; scene.add(this.blob); }
    if (plate) { this.plate = new THREE.Group(); for (const [g, m] of plate) { const o = new THREE.Mesh(g, m); o.castShadow = !LOW.on; this.plate.add(o); } scene.add(this.plate); }
    this.skin = this.p.body.material as THREE.MeshStandardMaterial;
    scene.add(this.p.root, this.gun);
    this.hide();
  }
  get free() { return !this.id; }
  take(f: Foe) { this.id = f.id; this.limp = null; this.fresh = true; this.low = this.thrown = this.kick = this.hitK = 0; this.gun.visible = this.p.root.visible = true; this.clip = ''; this.skin.color.setRGB(...(f.gold ? [3.2, 2.0, 0.45] : [1, 1, 1]) as [number, number, number]); this.skin.emissive.setRGB(f.gold ? 0.32 : 0, f.gold ? 0.18 : 0, 0); this.plateT = 0; if (this.plate) this.plate.visible = f.shield > 0; }
  hide() { this.id = 0; this.limp = null; this.p.root.visible = this.gun.visible = false; if (this.plate) this.plate.visible = false; if (this.blob) this.blob.visible = false; }
  shot() { this.kick = 1; }
  /** the shield goes flying */
  disarm(d: V3) { if (this.plate?.visible && !this.plateT) { this.plateT = 1.6; this.plateV.set(d.x * 5 + (Math.random() - 0.5) * 3, 5, d.z * 5 + (Math.random() - 0.5) * 3); } }
  private loose(dt: number) { if (!this.plate || !this.plateT) return; this.plateT -= dt; if (this.plateT <= 0) { this.plate.visible = false; this.plateT = 0; return; } this.plateV.y -= 15 * dt; this.plate.position.addScaledVector(this.plateV, dt); this.plate.rotation.x += dt * 7; this.plate.rotation.z += dt * 4; const f = this.s.floorUnder(this.plate.position.x, this.plate.position.y + 0.5, this.plate.position.z) + 0.1; if (this.plate.position.y < f) { this.plate.position.y = f; this.plateV.multiplyScalar(0.4); this.plateV.y *= -0.8; } }
  hit(d: V3, k: number) { this.hitK = Math.min(1, this.hitK + k); this.hitD.set(d.x, d.y, d.z); }
  slash() { this.swing = 1; }

  /** dir: which way what did it was going */
  fall(dir: V3, hard: number, vel: V3, head: boolean) {
    this.p.root.updateMatrixWorld(true);
    this.limp = J.map((n) => { this.p.bones[n].getWorldPosition(v); return { a: { x: v.x, y: v.y, z: v.z }, b: { x: v.x - vel.x / RATE, y: v.y - vel.y / RATE, z: v.z - vel.z / RATE } }; });
    this.rest = TIES.map(([i, k]) => dist(this.limp![i].a, this.limp![k].a));
    this.limp.forEach((j, i) => { const f = (head ? (i < 2 ? 2 : 0.25) : i < 5 ? 1 : 0.35) * hard * (0.7 + Math.random() * 0.6); j.b.x -= (dir.x * f) / RATE; j.b.y -= (dir.y * f + 0.6) / RATE; j.b.z -= (dir.z * f) / RATE; });
    this.limpT = this.acc = 0; this.skin.emissive.setRGB(0, 0, 0); this.disarm(dir);
  }
  private acc = 0;
  private unseen(x: number, y: number, z: number, cam: THREE.Camera) {
    F.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    S1.center.set(x, y, z);
    return !F.intersectsSphere(S1);
  }
  /** the lying: how long, and gone when it is time */
  lie(dt: number) {
    if (this.blob) this.blob.visible = false;
    this.loose(dt);
    this.flop(dt);
    if (this.limp && (this.limp[2].a.y < -90 || this.limpT > 9)) this.hide();
  }

  update(dt: number, a: Foe, cam: THREE.Camera, now: number) {
    const seen = !this.unseen(a.x, a.y + 0.9, a.z, cam), k = this.size;
    this.p.root.visible = this.gun.visible = true;
    this.loose(dt);
    // ready to be finished: lit up blue, as quick as a heart
    if (a.dazed > 0) { const q = 0.55 + 0.45 * Math.sin(now * 13); this.skin.emissive.setRGB(0.05 * q, 0.75 * q, 1.15 * q); } else if (this.skin.emissive.b > 0) this.skin.emissive.setRGB(a.gold ? 0.32 : 0, a.gold ? 0.18 : 0, 0);
    if (this.blob) { this.blob.visible = seen && a.grounded; this.blob.position.set(a.x, a.y + 0.02, a.z); }
    this.owed += dt;
    // (behind your back, or far off on a slow machine: not every frame. The wet floor and the sun still show them)
    if (!this.fresh && this.skip++ % (seen ? (LOW.on && Math.hypot(a.x - cam.position.x, a.z - cam.position.z) > 12 ? 2 : 1) : LOW.on ? 8 : 3)) return;
    dt = Math.min(0.1, this.owed); this.owed = 0;
    if (this.fresh || this.at.distanceTo(v.set(a.x, a.y, a.z)) > 2) this.at.set(a.x, a.y, a.z);
    this.fresh = false;
    this.at.lerp(v.set(a.x, a.y, a.z), 1 - Math.exp(-dt * 26));
    const sp = Math.hypot(a.vx, a.vz), rope = a.way === 'rope', fwd = -(a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw)), clip = rope || a.flung > 0 || sp < 0.4 ? 'idle' : sp < 3 ? 'walk' : 'run', root = this.p.root;
    if (clip !== this.clip) { this.p.play(clip, { fade: 0.16, offset: Math.random() }); this.clip = clip; }
    root.position.copy(this.at);
    const side = a.vx * Math.cos(a.yaw) - a.vz * Math.sin(a.yaw), turn = sp > 0.4 && a.flung <= 0 ? THREE.MathUtils.clamp(Math.atan2(side, Math.max(0.6, Math.abs(fwd))), -0.8, 0.8) * (fwd < -0.3 ? -1 : 1) : 0;
    this.thrown += ((a.flung > 0 ? 1 : 0) - this.thrown) * (1 - Math.exp(-dt * (a.flung > 0 ? 12 : 5)));
    const back = this.thrown * (fwd < 0 ? -1.25 : 1.1);
    root.rotation.set(back, a.yaw + Math.PI - turn * 0.75, 0, 'YXZ');
    if (this.thrown > 0.02) root.position.y += this.thrown * 0.35;
    this.p.update(dt * (clip === 'walk' ? Math.max(0.6, sp / 1.45) * (fwd < -0.3 ? -1 : 1) : clip === 'run' ? (sp / 4.2) * (fwd < -0.6 ? -1 : 1) : 1));
    const B = this.p.bones, sin = Math.sin(a.yaw), cos = Math.cos(a.yaw), aim = a.wind > 0 || a.left > 0;
    this.low += ((a.dazed > 0 ? 0.5 : aim && sp < 1.5 && a.kind !== 'bruiser' && a.kind !== 'broker' && a.id % 3 === 0 && !rope && !a.shield ? 0.36 : 0) - this.low) * (1 - Math.exp(-dt * 9));
    if (this.low > 0.01) this.squat(this.low, a.yaw - turn * 0.75);
    // a round taken shows: the back gives the way it was going
    this.hitK = Math.max(0, this.hitK - dt * 4.5);
    const give = this.hitK * this.hitK, hf = -(this.hitD.x * sin + this.hitD.z * cos) * give, hs = (this.hitD.x * cos - this.hitD.z * sin) * give, stag = a.dazed > 0 ? 0.75 : a.stag > 0 ? 0.3 : 0;
    for (const [n, w] of [['spine_01', 0.25], ['spine_02', 0.35], ['spine_03', 0.4]] as const) this.twist(n, turn * 0.75 * w + hs * 0.8 * w, -a.pitch * w * 0.6 + (sp > 3 ? 0.1 : 0.04) + hf * 1.1 * w + stag * w * (hf < 0 ? -1 : 1), -hs * 0.5 * w, a.yaw);
    this.twist('Head', 0, -a.pitch * 0.3 + hf * 0.7, 0, a.yaw);
    root.updateMatrixWorld(true);
    if (rope) { this.gun.visible = false; this.reach('r', v.set(this.at.x, this.at.y + 2.05, this.at.z), { x: cos, y: -0.4, z: -sin }); this.reach('l', v.set(this.at.x, this.at.y + 1.85, this.at.z), { x: -cos, y: -0.4, z: sin }); root.updateMatrixWorld(true); return; }
    this.arm(a.gun);
    if (this.plate && a.shield > 0 && !this.plateT) { const w = a.wind > 0 || a.left > 0 ? 0.16 : 0; this.plate.visible = true; this.plate.scale.setScalar(k); this.plate.position.set(this.at.x - sin * 0.56 * k - cos * (0.06 + w), this.at.y + (1.0 - (a.stag > 0 ? 0.3 : 0)) * k, this.at.z - cos * 0.56 * k + sin * (0.06 + w)); this.plate.rotation.set(a.stag > 0 ? 0.5 : 0, a.yaw + Math.PI, 0, 'YXZ'); }
    if (a.dazed > 0) { // the gun hangs, the hands with it
      this.gun.visible = true; this.p.bones.hand_r.getWorldPosition(this.gun.position); this.gun.rotation.set(0.9, a.yaw + Math.PI, 0.3, 'YXZ'); this.gun.updateMatrixWorld(true); return; }
    B.upperarm_r.getWorldPosition(v);
    if (!a.gun) return this.blade(dt, a, now, sin, cos);
    this.kick = Math.max(0, this.kick - dt * 12);
    const calm = !a.sees && !aim ? 1 : 0, low = calm * 0.7 + this.thrown * 0.6, pitch = a.pitch - low, id = a.gun, reach = ((id === 'pistol' ? 0.46 : 0.31) - this.kick * 0.05) * k, rx = cos * -0.09, rz = -sin * -0.09, cp = Math.cos(pitch);
    const f = { x: -sin * cp, y: Math.sin(pitch), z: -cos * cp }, up = (id === 'pistol' ? 0.06 : -0.045) * k;
    this.gun.position.set(v.x + rx + f.x * reach, v.y + up + f.y * reach - low * 0.06, v.z + rz + f.z * reach);
    this.gun.rotation.set(-pitch - this.kick * 0.06, a.yaw + Math.PI, 0, 'YXZ');
    this.gun.updateMatrixWorld(true);
    if (this.thrown > 0.4) return; // (arms go where they like)
    const L = LEFT[id];
    this.reach('r', v.set(0, -0.035, -0.075).applyMatrix4(this.gun.matrixWorld), { x: cos * 0.6 + sin * 0.2, y: -1, z: -sin * 0.6 + cos * 0.2 });
    this.reach('l', a.shield > 0 && this.plate ? v.set(0, 0.04, -0.12).applyMatrix4(this.plate.matrixWorld) : v.set(0.02, L[0] - 0.03, L[1] - 0.05).applyMatrix4(this.gun.matrixWorld), { x: -cos * 0.5, y: -1, z: sin * 0.5 });
    root.updateMatrixWorld(true);
  }
  private arm(g: GunId | null) {
    const key = g ?? 'knife';
    if (key === this.held) return;
    this.held = key; this.gun.clear();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.castShadow = !LOW.on; this.gun.add(o); };
    if (g) { for (const [k, geo] of this.guns) if (k.split('_')[0] === g) add(geo, this.mat); } else { for (const [geo, m] of this.knife) add(geo, m); }
  }
  /** a knife held low and back; up and over when they wind up; across when they come */
  private blade(dt: number, a: Foe, now: number, sin: number, cos: number) {
    this.swing = Math.max(0, this.swing - dt * 4);
    const k = this.size, up = a.wind > 0 ? 1 - a.wind / a.k.wind : 0, cut = a.lunge > 0 ? 1 : this.swing, bob = Math.sin(now * 11) * 0.06 * Math.min(1, a.speed / 5), right = 0.3 - cut * 0.5, high = 1.05 + up * 0.75 + cut * 0.25 + bob, fw = 0.22 - up * 0.2 + cut * 0.55;
    v.set(this.at.x + (cos * right - sin * fw) * k, this.at.y + high * k, this.at.z + (-sin * right - cos * fw) * k);
    this.reach('r', v, { x: cos, y: -0.6, z: -sin });
    this.reach('l', v2.set(this.at.x + (-cos * 0.24 - sin * (0.3 - bob)) * k, this.at.y + (1.12 - bob) * k, this.at.z + (sin * 0.24 - cos * (0.3 - bob)) * k).clone(), { x: -cos, y: -0.7, z: sin });
    this.p.root.updateMatrixWorld(true);
    this.p.bones.hand_r.getWorldPosition(this.gun.position);
    this.gun.position.x += -sin * 0.07; this.gun.position.z += -cos * 0.07;
    this.gun.rotation.set(this.kind === 'barman' ? 0.2 - up * 0.8 : up * -0.7 + cut * 1.5 + 0.5, a.yaw + Math.PI, 0, 'YXZ');
    this.gun.updateMatrixWorld(true);
  }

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

