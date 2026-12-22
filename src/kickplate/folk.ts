import * as THREE from 'three';
import { Person, type Look, type PeopleKit } from '../people/Humans.ts';
import type { GunId } from './arms.ts';
import { armMat, LOW, mat as lit, relight, still, type ArmPart } from './look.ts';
import { lighten } from './folk.low.ts';
import type { Actor } from './match.ts';
import type { V3 } from './panels.ts';
import type { Space } from './space.ts';

/**
 * The people as others see them. The legs walk by the shared people's own animations; everything above the belt is worked
 * out: the back and head bend to where they look, and both arms reach for the gun. Shot, a body goes limp: joints on
 * strings that fall, fold and catch on whatever is there, and the skeleton is laid along them.
 */
const ALL_HEADS = ['Sports_Male_01', 'Male_Adult_07', 'Male_Adult_10', 'Male_Adult_12', 'Pilot_Female_01', 'Sports_Male_02', 'Pilot_Female_02', 'Gardener_Male_01'];
/** whose faces they have: four of them are enough on low, where every one is another picture to fetch and hold */
export const FACES = () => (LOW.on ? ['Sports_Male_01', 'Male_Adult_07', 'Male_Adult_10', 'Gardener_Male_01'] : ALL_HEADS);
const LEFT: Record<GunId, [number, number]> = { carbine: [0.045, 0.3], smg: [0.04, 0.235], shotgun: [0.03, 0.32], dmr: [0.03, 0.27], pistol: [-0.03, 0.02] };
const J = ['Head', 'neck_01', 'pelvis', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] as const;
const TIES: [number, number, number?][] = [[0, 1], [1, 3], [1, 4], [3, 4], [1, 2], [3, 2], [4, 2], [3, 5], [5, 7], [4, 6], [6, 8], [2, 9], [2, 10], [9, 10], [9, 11], [11, 13], [10, 12], [12, 14], [3, 9], [4, 10], [3, 10], [4, 9], [0, 3, 0.8], [0, 4, 0.8]];

const KIT: THREE.MeshStandardMaterial[] = [], BAND: THREE.MeshStandardMaterial[] = [];
const F = new THREE.Frustum(), M4 = new THREE.Matrix4(), S1 = new THREE.Sphere(new THREE.Vector3(), 1.7);
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

export class Body {
  readonly p: Person;
  readonly gun = new THREE.Group();
  private readonly guns = new Map<string, THREE.Mesh>();
  private held: GunId | null = null;
  private limp: { a: V3; b: V3 }[] | null = null;
  private rest: number[] = [];
  private limpT = 0;
  private clip = '';
  private kick = 0;
  private readonly at = new THREE.Vector3();
  private fresh = true;
  readonly tag: THREE.Sprite;

  constructor(kit: PeopleKit, a: Actor, arms: Map<string, ArmPart>, lite: Map<string, ArmPart>, mat: THREE.Material, private readonly s: Space, private readonly scene: THREE.Object3D, side: 0 | 1) {
    const look = { female: false, tone: 0.4, hair: 'buzzed', hairColor: 0x222222, top: 'jacket', topColor: side ? 0x4d3f35 : 0x4a5648, top2: side ? 0x382d27 : 0x3a4439, accent: 0x222222, bottom: 'trousers', bottomColor: side ? 0x2c2a2a : 0x3b3f38, shoeColor: 0x1b1a19, gloves: 0x24231f, head: FACES()[a.id % FACES().length] } as Look;
    this.p = new Person(kit, look, LOW.on);
    const lm = this.p.asset.lm, sk = lm.skull, R = lm.skullR;
    // a helmet over the skull, a vest with what it carries, a belt and a holster, dyed for the side; and a band on the arm
    const dye = (KIT[side] ??= armMat(false)), strap = (BAND[side] ??= lit({ color: side ? 0xa14b2c : 0x3f6f9a, roughness: 0.9 }));
    dye.color.set(side ? 0x6b5a4b : 0x6d7a63);
    const wear = (n: string, bone: string, f?: (g: THREE.BufferGeometry) => void) => { const g = arms.get(n)!.geo.clone(); f?.(g); this.p.attachProp(g, bone, dye); };
    if (LOW.on) lighten(this.p, arms, side); else {
    wear('helmet', 'Head', (g) => g.translate(0, -1.72, -0.028).scale(Math.max(0.97, R.x / 0.094), Math.max(0.98, R.y / 0.083), Math.max(0.97, R.z / 0.119)).translate(sk.x, sk.y, sk.z));
    wear('vest', 'spine_03');
    wear('belt', 'pelvis');
    wear('holster', 'thigh_r');
    for (const [b, k] of [['upperarm_l', 1], ['upperarm_r', -1]] as const) { const e = lm.pos[b]; if (e) this.p.attachProp(new THREE.CylinderGeometry(0.066, 0.064, 0.05, 18, 1, true).rotateZ(Math.PI / 2).translate(e.x + k * Math.min(0.13, (lm.elbowX - lm.shoulderX) * 0.45), e.y, e.z), b, strap); }
    }
    this.p.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (x !== dye && x !== strap && !(x as THREE.ShaderMaterial).isShaderMaterial) relight(x); });
    for (const [k, g] of lite) { const m = new THREE.Mesh(g.geo, mat); m.castShadow = m.receiveShadow = true; this.guns.set(k, m); }
    this.tag = label(a.name, side ? '#e08a63' : '#7fb2dd');
    // (worked out by hand where they change: thirty joints a head, once a frame and not twice)
    still(this.p.root); still(this.gun);
    if (LOW.on) { this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blob()); this.blob.renderOrder = 1; }
    this.show();
  }
  private big = false;
  /** where shadows are not cast (low), a soft dark patch on the floor keeps their feet on it */
  private blob: THREE.Mesh | null = null;
  private show() { this.scene.add(this.p.root, this.gun, this.tag); if (this.blob) this.scene.add(this.blob); }

  shot() { this.kick = 1; }

  /** dir: which way the round that did it was going */
  fall(dir: V3, hard: number, vel: V3) {
    this.p.root.updateMatrixWorld(true);
    this.limp = J.map((n) => { this.p.bones[n].getWorldPosition(v); return { a: { x: v.x, y: v.y, z: v.z }, b: { x: v.x - vel.x / 60, y: v.y - vel.y / 60, z: v.z - vel.z / 60 } }; });
    this.rest = TIES.map(([i, k]) => dist(this.limp![i].a, this.limp![k].a));
    this.limp.forEach((j, i) => { const f = (i < 5 ? 1 : 0.35) * hard * (0.7 + Math.random() * 0.6); j.b.x -= dir.x * f / 60; j.b.y -= (dir.y * f + 0.4) / 60; j.b.z -= dir.z * f / 60; });
    this.limpT = 0;
    this.laid = 0;
    if (this.cord) this.cord.visible = false;
    this.tag.visible = false;
  }
  /** gone, and nothing left lying where they were */
  vanish() { this.limp = null; this.hide(); }
  stand() { this.limp = null; this.fresh = true; this.gun.visible = this.p.root.visible = true; }
  wake() { if (this.limp) this.limpT = Math.min(this.limpT, 2); }

  /** out of sight altogether: not drawn, and only walked along */
  private unseen(a: Actor, cam: THREE.Camera) {
    F.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    S1.center.set(a.b.x, a.b.y + 0.9, a.b.z);
    return !F.intersectsSphere(S1);
  }

  update(dt: number, a: Actor, cam: THREE.Camera, friend: boolean) {
    if (!a.alive && !this.limp) return this.hide(); // (not in it just now)
    if (this.limp) { if (this.blob) this.blob.visible = false; this.p.root.visible = this.gun.visible = this.limpT < 2 || !this.unseen(a, cam); return this.flop(dt); }
    const b = a.b, seen = !this.unseen(a, cam);
    this.p.root.visible = this.gun.visible = seen;
    if (this.blob) { this.blob.visible = seen; if (seen) { this.blob.position.set(b.x, this.s.floorUnder(b.x, b.y + 0.3, b.z, 0.1) + 0.03, b.z); const k = a.crouch ? 1.25 : 1; this.blob.scale.set(k, 1, k); } }
    if (!seen && !this.fresh && this.skip++ % 8) { // nobody can see how they stand: only where they are
      this.at.set(b.x, b.y, b.z);
      this.tag.visible = false;
      this.gun.position.set(b.x - Math.sin(a.yaw) * 0.4, b.y + b.h * 0.8, b.z - Math.cos(a.yaw) * 0.4);
      this.gun.updateMatrixWorld(true);
      return;
    }
    // on low, somebody well off is moved every other frame
    this.owed += dt;
    if (LOW.on && !this.fresh && this.skip++ % 2 && (b.x - cam.position.x) ** 2 + (b.z - cam.position.z) ** 2 > 64) return;
    dt = this.owed;
    this.owed = 0;
    const sp = Math.hypot(b.vx, b.vz);
    // (what comes over a line comes in steps: eased)
    if (this.fresh || this.at.distanceTo(v.set(b.x, b.y, b.z)) > 1.6) this.at.set(b.x, b.y, b.z);
    this.fresh = false;
    if (this.big !== a.boss) { this.big = a.boss; this.p.root.scale.setScalar(a.boss ? 1.35 : 1); this.gun.scale.setScalar(a.boss ? 1.35 : 1); }
    this.at.lerp(v.set(b.x, b.y, b.z), 1 - Math.exp(-dt * 22));
    const fwd = -(b.vx * Math.sin(a.yaw) + b.vz * Math.cos(a.yaw)), clip = sp < 0.35 ? 'idle' : sp < 3.3 ? 'walk' : 'run';
    if (clip !== this.clip) { this.p.play(clip, { fade: 0.18, offset: Math.random() }); this.clip = clip; }
    const root = this.p.root;
    root.position.copy(this.at);
    // sideways and back: the hips turn towards the way they go, no further than a person's do
    const side = b.vx * Math.cos(a.yaw) - b.vz * Math.sin(a.yaw), turn = sp > 0.4 ? THREE.MathUtils.clamp(Math.atan2(side, Math.max(0.6, Math.abs(fwd))), -0.8, 0.8) * (fwd < -0.3 ? -1 : 1) : 0;
    // (somebody just got up from the floor is brought upright again)
    this.laid = a.down > 0 ? this.laid : Math.max(0, this.laid - dt * 2.4);
    root.rotation.set(this.laid * this.laid * 1.2, a.yaw + Math.PI - turn * 0.75, 0, 'YXZ');
    if (a.down > 0) return this.lie(dt, a, sp, friend, cam);
    this.p.update(dt * (clip === 'walk' ? Math.max(0.6, sp / 1.45) * (fwd < -0.3 ? -1 : 1) : clip === 'run' ? sp / 4.2 : 1));
    const B = this.p.bones, sin = Math.sin(a.yaw), cos = Math.cos(a.yaw);
    this.low += ((a.crouch ? 0.46 : a.rope ? 0.3 : 0) - this.low) * (1 - Math.exp(-dt * 10));
    if (this.low > 0.01) this.squat(this.low, a.yaw - turn * 0.75);
    // the back: turned to face the way they look, bent with it, tipped by a lean
    for (const [n, k] of [['spine_01', 0.25], ['spine_02', 0.35], ['spine_03', 0.4]] as const) this.twist(n, turn * 0.75 * k, -a.pitch * k * 0.6 + (sp > 3.3 ? 0.06 : 0.04), -a.lean * 0.42 * k, a.yaw);
    B.Head && this.twist('Head', 0, -a.pitch * 0.3, a.lean * 0.12, a.yaw);
    root.updateMatrixWorld(true);
    // the gun, from the right shoulder along the way they look
    const id = a.guns[a.held], low = (a.run && sp > 3.3) || a.job || a.away ? 1 : 0;
    if (id !== this.held) { this.gun.clear(); for (const [k, m] of this.guns) if (k.split('_')[0] === id) this.gun.add(m); this.held = id; }
    this.kick = Math.max(0, this.kick - dt * 12);
    B.upperarm_r.getWorldPosition(v);
    const pitch = a.pitch - low * 0.75, reach = (id === 'pistol' ? 0.46 : 0.31) - this.kick * 0.04, rx = cos * -0.09, rz = -sin * -0.09, cp = Math.cos(pitch);
    const f = { x: -sin * cp, y: Math.sin(pitch), z: -cos * cp }, up = id === 'pistol' ? 0.06 : -0.045;
    this.gun.position.set(v.x + rx + f.x * reach, v.y + up + f.y * reach - low * 0.06, v.z + rz + f.z * reach);
    this.gun.rotation.set(-pitch, a.yaw + Math.PI, a.lean * -0.2, 'YXZ');
    this.gun.updateMatrixWorld(true);
    const L = LEFT[id], down = a.reload > 0 ? Math.sin(Math.min(1, a.reload) * Math.PI) * 0.16 : 0;
    this.reach('r', v.set(0, -0.035, -0.075).applyMatrix4(this.gun.matrixWorld), { x: cos * 0.6 + sin * 0.2, y: -1, z: -sin * 0.6 + cos * 0.2 });
    this.reach('l', v.set(0.02, L[0] - 0.03 - down, L[1] - 0.05 - down).applyMatrix4(this.gun.matrixWorld), { x: -cos * 0.5, y: -1, z: sin * 0.5 });
    this.hang(a);
    // whose it is: over a friend's head
    this.tag.visible = friend;
    this.tag.position.set(this.at.x, this.at.y + b.h + 0.34, this.at.z);
    const d = this.tag.position.distanceTo(cam.position);
    this.tag.scale.set(0.055 * d, 0.0138 * d, 1).multiplyScalar(2.5);
  }

  /** the rope they are on, from the belt up over the edge of the roof */
  private cord: THREE.Mesh | null = null;
  private hang(a: Actor) {
    if (!a.rope) { if (this.cord) this.cord.visible = false; return; }
    if (!this.cord) { this.cord = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 7).translate(0, 0.5, 0), lit({ color: 0x3a3f36, roughness: 0.95 })); this.cord.castShadow = true; this.scene.add(this.cord); }
    this.cord.visible = this.p.root.visible;
    this.cord.position.set(this.at.x - Math.sin(a.yaw) * 0.16, this.at.y + 1, this.at.z - Math.cos(a.yaw) * 0.16);
    this.cord.scale.set(1, Math.max(0.1, 6.5 - this.cord.position.y), 1);
  }
  private laid = 0;
  /** shot down but not dead: on their front, dragging themselves along by one arm */
  private lie(dt: number, a: Actor, sp: number, friend: boolean, cam: THREE.Camera) {
    this.laid = Math.min(1, this.laid + dt * 2.6);
    const k = this.laid * this.laid * (3 - 2 * this.laid), root = this.p.root, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), B = this.p.bones, t = performance.now() / 1000 + a.id;
    this.p.update(dt * 0.35);
    this.low = 0;
    if (this.cord) this.cord.visible = false;
    root.rotation.set(k * 1.52, a.yaw + Math.PI, 0, 'YXZ');
    root.position.set(this.at.x - fx * 1.42 * k, this.at.y + 0.13 * k, this.at.z - fz * 1.42 * k);
    root.updateMatrixWorld(true);
    this.twist('spine_02', 0, -0.22 * k, 0, a.yaw);
    this.twist('neck_01', 0, -0.4 * k, Math.sin(t * 0.8) * 0.12, a.yaw);
    const pull = sp > 0.15 ? Math.sin(t * 4.4) : 0;
    if (k > 0.6) {
      this.reach('r', v.set(this.at.x + fx * (0.32 + pull * 0.16) - fz * -0.2, this.at.y + 0.08, this.at.z + fz * (0.32 + pull * 0.16) + fx * -0.2), { x: -fz, y: 0.3, z: fx });
      this.reach('l', v.set(this.at.x - fx * 0.42 - fz * 0.02, this.at.y + 0.1, this.at.z - fz * 0.42 + fx * 0.02), { x: fz, y: 0.4, z: -fx });
      if (sp > 0.15) { this.twist('thigh_l', 0, pull * 0.35, 0, a.yaw); this.twist('thigh_r', 0, -pull * 0.35, 0, a.yaw); }
    }
    root.updateMatrixWorld(true);
    this.gun.visible = false;
    this.tag.visible = friend;
    this.tag.position.set(this.at.x, this.at.y + 0.75, this.at.z);
    const d = this.tag.position.distanceTo(cam.position);
    this.tag.scale.set(0.055 * d, 0.0138 * d, 1).multiplyScalar(2.5);
  }
  /** not drawn at all: the player's own, while they are looking out of it */
  hide() { this.p.root.visible = this.gun.visible = this.tag.visible = false; if (this.blob) this.blob.visible = false; if (this.cord) this.cord.visible = false; this.fresh = true; }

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
  private low = 0;
  private skip = 0;
  private owed = 0;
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
    if ((this.limpT += dt) > 6) return;
    const L = this.limp!, n = Math.max(1, Math.round(dt * 120)), h = Math.min(1 / 60, dt / n);
    for (let k = 0; k < n; k++) {
      for (const j of L) {
        const vx = (j.a.x - j.b.x) * 0.992, vy = (j.a.y - j.b.y) * 0.992 - 9.8 * h * h, vz = (j.a.z - j.b.z) * 0.992;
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
      for (const j of L) { const f = this.s.floorUnder(j.a.x, j.a.y + 0.25, j.a.z, 0.02) + 0.07; if (j.a.y < f) { j.a.y = f; j.b.x += (j.a.x - j.b.x) * 0.35; j.b.z += (j.a.z - j.b.z) * 0.35; } }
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
    if (this.limpT < 1.5) { const y = this.s.floorUnder(this.gun.position.x, this.gun.position.y, this.gun.position.z, 0.05) + 0.03; this.gun.position.y = Math.max(y, this.gun.position.y - this.limpT * 9.8 * dt); this.gun.rotation.z += (Math.PI / 2 - this.gun.rotation.z) * Math.min(1, dt * 6); this.gun.rotation.x *= Math.exp(-dt * 6); }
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
  remove() { this.scene.remove(this.p.root, this.gun, this.tag); if (this.blob) this.scene.remove(this.blob); if (this.cord) { this.scene.remove(this.cord); this.cord = null; } }
  /** somebody else is this one now */
  rename(a: Actor) {
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
    this.tag.material = label(a.name, a.team ? '#e08a63' : '#7fb2dd').material;
  }
  /** the same body for somebody in another match */
  again(a: Actor, side: 0 | 1) {
    void side;
    this.rename(a);
    this.held = null;
    this.low = 0;
    this.show();
    this.stand();
  }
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

const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function label(text: string, color: string) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d')!;
  x.font = '600 34px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  x.textAlign = 'center';
  x.shadowColor = 'rgba(0,0,0,.8)';
  x.shadowBlur = 6;
  x.fillStyle = color;
  x.fillText(text, 128, 32);
  x.fillRect(122, 46, 12, 5);
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, opacity: 0.85 }));
}
