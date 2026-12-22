import * as THREE from 'three';
import { angDiff, clamp, damp, lerp, sstep } from './shared.ts';
import type { Cast } from './cast.ts';
import { WEAPONS, heldGeo, kiteGeo } from './arms.ts';
import { loadAnims, type RbClips } from '../people/rocketbox.ts';
import { DANCES } from './emotes.ts';

/** what the game tells a body about itself each frame */
export interface Pose {
  x: number; y: number; z: number;
  /** ground speed and its heading; where they face and how far up they look */
  vx: number; vz: number; vy: number;
  yaw: number; pitch: number;
  ground: boolean;
  crouch: boolean;
  slide: boolean;
  /** falling from the ferry: 0 no, 1 dive, 2 under the kite */
  air: number;
  aim: boolean;
  held: string;
  tier: number;
  /** 0..1 through the action in hand */
  reload: number;
  swing: number;
  use: number;
  build: boolean;
  swim: boolean;
  emote: string;
  /** on hands and knees */
  down?: boolean;
  /** aboard: 1 at the tiller, 2 on a bench */
  ride?: number;
  /** which way the car they're in points: their knees go that way whatever they look at */
  car?: number;
  rope?: boolean;
  /** 0..1 a blow just landed, and from which way */
  hurt?: number;
  hurtA?: number;
  kneel?: boolean;
  /** 0..1 how close to a wall the barrel is */
  tuck?: number;
}
const UP = new THREE.Vector3(0, 1, 0);
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
let clips: RbClips | null = null;
export async function loadClips() {
  clips = await loadAnims('m');
}
const LOCO = ['idle_breathe', 'walk', 'jog', 'run', 'crouch'] as const;

const M4 = new THREE.Matrix4(), ONE = new THREE.Vector3();
export class Avatar {
  readonly root: THREE.Group;
  readonly b: Record<string, THREE.Bone>;
  readonly meshes: THREE.SkinnedMesh[];
  private mixer: THREE.AnimationMixer;
  private skel: THREE.Skeleton;
  private act = new Map<string, THREE.AnimationAction>();
  private emoteA: THREE.AnimationAction | null = null;
  private emoteK = 0;
  private emoteName = '';
  private jigName = '';
  private jigT = 0;
  private legYaw = 0;
  private bodyYaw = 0;
  private w: Record<string, number> = {};
  private phase = 0;
  readonly hand = new THREE.Group();
  readonly gun: THREE.Mesh;
  readonly kite: THREE.Mesh;
  private heldId = '';
  private kick = 0;
  private aimK = 0;
  private tuckK = 0;
  private crouchK = 0;
  private slideK = 0;
  private airK = 0;
  private diveK = 0;
  private kiteK = 0;
  private downK = 0;
  private sitK = 0;
  private ropeK = 0;
  private hurtK = 0;
  private landK = 0;
  private wasG = true;
  private lastVy = 0;
  private lean = 0;
  private rest: THREE.Vector3;
  private restFoot: number;
  private t = Math.random() * 10;
  private legIK = 0;
  lod = 0;
  readonly muzzle = new THREE.Vector3();
  readonly headAt = new THREE.Vector3();
  /** nothing about them changes in this picture */
  idle = false;
  private posed = false;
  private settled = false;
  private size = 1;
  /** time owed */
  owed = 0;
  footfall: (() => void) | null = null;
  private foot = 0;
  private bones: THREE.Bone[];
  /** what the clips alone gave each bone: the mixer leaves still bones unwritten, so last frame's posing is taken off first */
  private clean: Float32Array;
  private cleanP = new THREE.Vector3();

  constructor(cast: Cast, id: string, paint: THREE.Material, kite?: [number, number]) {
    const o = cast.body(id);
    this.root = o.root;
    this.b = o.bones;
    this.meshes = o.meshes;
    this.skel = o.skeleton;
    // (bones are for posing, not for drawing: the renderer needn't go looking through them)
    o.root.children.forEach((c) => (c as THREE.Bone).isBone && (c.visible = false));
    // (a body that isn't being moved this time keeps the pose it has: neither its bones nor their picture are worked out again)
    const up = this.root.updateMatrixWorld.bind(this.root), sk = o.skeleton, bones = sk.update.bind(sk);
    this.root.updateMatrixWorld = (f?: boolean) => {
      if (this.idle) return;
      if (!this.settled || f || this.root.scale.x !== this.size) return void ((this.settled = false), up(f));
      // (update() left every bone where it belongs: only what hangs from them, and the one body being drawn, have still to hear of it)
      this.settled = false;
      this.hand.updateMatrixWorld(true);
      if (this.kite.visible) this.kite.updateMatrixWorld(true);
      for (const m of this.meshes) if (m.visible) m.updateMatrixWorld(true);
    };
    sk.update = () => { if (!this.idle || !this.posed) (this.posed = true), bones(); };
    this.bones = Object.values(this.b);
    this.clean = new Float32Array(this.bones.length * 4);
    this.bones.forEach((b, i) => b.quaternion.toArray(this.clean, i * 4));
    this.rest = this.b.Bip01.position.clone();
    this.b.Bip01.position.set(0, 0, 0);
    // (bones aren't drawn: hidden, the renderer needn't walk all sixty of them for every body in every picture)
    this.b.Bip01.visible = false;
    this.mixer = new THREE.AnimationMixer(o.root);
    for (const n of LOCO) {
      const a = this.mixer.clipAction(clips!.clips.get(n)!);
      a.play();
      a.setEffectiveWeight(n === 'idle_breathe' ? 1 : 0);
      this.act.set(n, a);
      this.w[n] = n === 'idle_breathe' ? 1 : 0;
    }
    this.gun = new THREE.Mesh(heldGeo('axe'), paint);
    this.gun.castShadow = true;
    this.hand.add(this.gun);
    this.root.add(this.hand);
    this.kite = new THREE.Mesh(kiteGeo(kite?.[0] || o.meta.kite[0], kite?.[0] ? kite[1] : o.meta.kite[1]), paint);
    this.kite.castShadow = true;
    this.kite.visible = false;
    this.root.add(this.kite);
    this.b.Bip01.position.copy(this.rest);
    this.root.updateMatrixWorld(true);
    this.restFoot = Math.min(this.b.L_Toe0.getWorldPosition(A).y, this.b.R_Toe0.getWorldPosition(A).y) - this.root.position.y;
    this.b.Bip01.position.set(0, 0, 0);
  }
  dispose() {
    this.mixer.stopAllAction();
    this.kite.geometry.dispose();
    this.skel.dispose();
    this.root.removeFromParent();
  }
  setLod(l: number) {
    if (l === this.lod) return;
    this.lod = l;
    this.meshes.forEach((m, i) => (m.visible = i === l));
  }
  fire(k: number) {
    this.kick = Math.min(1.5, this.kick + k);
  }

  /** moved along as they are, in the frames between one working out of their limbs and the next */
  glide(x: number, y: number, z: number) {
    const p = this.root.position, dx = x - p.x, dy = y - p.y, dz = z - p.z;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 1e-4) return;
    p.set(x, y, z);
    this.headAt.x += dx; this.headAt.y += dy; this.headAt.z += dz;
    this.muzzle.x += dx; this.muzzle.y += dy; this.muzzle.z += dz;
    // (the bones keep the place they were posed in, and so does the way back from it: only the last step, out into the world, is moved)
    for (const o of [...this.meshes, this.gun, this.kite]) { const e = o.matrixWorld.elements; e[12] += dx; e[13] += dy; e[14] += dz; }
  }
  private wpos(n: string, out: THREE.Vector3) {
    return out.setFromMatrixPosition(this.b[n].matrixWorld);
  }
  private turn(n: string, axis: THREE.Vector3, ang: number) {
    this.nudge(n, axis, ang);
    this.b[n].updateMatrixWorld(true);
  }
  /** the same, leaving whatever hangs from it to be told later: for several in a row down one limb */
  private nudge(n: string, axis: THREE.Vector3, ang: number) {
    const b = this.b[n];
    this.facing(b.parent!, q1);
    q2.setFromAxisAngle(axis, ang);
    q3.copy(q1).invert().multiply(q2).multiply(q1);
    b.quaternion.premultiply(q3);
    b.updateMatrix();
    b.matrixWorld.multiplyMatrices(b.parent!.matrixWorld, b.matrix);
  }
  /** which way a bone faces, from the place it's already known to be in */
  private facing(o: THREE.Object3D, out: THREE.Quaternion) {
    const s = this.root.scale.x;
    if (s === 1) return out.setFromRotationMatrix(o.matrixWorld);
    return out.setFromRotationMatrix(M4.copy(o.matrixWorld).scale(ONE.setScalar(1 / s)));
  }
  private point(n: string, child: string, dir: THREE.Vector3) {
    const b = this.b[n];
    this.wpos(child, D).sub(this.wpos(n, E)).normalize();
    q2.setFromUnitVectors(D, E.copy(dir).normalize());
    this.facing(b.parent!, q1);
    q3.copy(q1).invert().multiply(q2).multiply(q1);
    b.quaternion.premultiply(q3);
    b.updateMatrixWorld(true);
  }
  /** two-bone reach: upper, lower, end to a world point, the joint kept toward `pole` */
  private reach(u: string, l: string, e: string, to: THREE.Vector3, pole: THREE.Vector3) {
    this.wpos(u, A);
    const a = A.distanceTo(this.wpos(l, B)), c = B.distanceTo(this.wpos(e, C));
    const dir = F.copy(to).sub(A), d = clamp(dir.length(), Math.abs(a - c) + 0.01, a + c - 0.004);
    dir.normalize();
    const cs = (a * a + d * d - c * c) / (2 * a * d), sn = Math.sqrt(Math.max(0, 1 - cs * cs));
    const p = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = A.clone().addScaledVector(dir, a * cs).addScaledVector(p, a * sn), end = A.clone().addScaledVector(dir, d);
    this.point(u, l, elbow.clone().sub(A));
    this.point(l, e, end.sub(elbow));
  }
  private grip(s: 'L' | 'R', f: THREE.Vector3, side: THREE.Vector3, curl: number) {
    const H = `${s}_Hand`;
    this.point(H, `${s}_Finger2`, f);
    const a = this.wpos(`${s}_Finger1`, A).clone(), cur = this.wpos(`${s}_Finger4`, B).clone().sub(a);
    cur.addScaledVector(f, -cur.dot(f)).normalize();
    const want = side.clone().addScaledVector(f, -side.dot(f)).normalize();
    this.turn(H, f, Math.atan2(C.crossVectors(cur, want).dot(f), cur.dot(want)));
    if (this.lod > 0) return;
    const ax = want.clone().multiplyScalar(s === 'R' ? -1 : 1);
    for (let k = 1; k < 5; k++) {
      this.turn(`${s}_Finger${k}`, ax, 0.95 * curl);
      this.turn(`${s}_Finger${k}1`, ax, 0.95 * curl);
      this.turn(`${s}_Finger${k}2`, ax, 0.6 * curl);
    }
    this.turn(`${s}_Finger0`, f, (s === 'R' ? -0.8 : 0.3) * curl);
    this.turn(`${s}_Finger01`, ax, 0.4 * curl);
  }

  update(dt: number, p: Pose, full: boolean) {
    this.t += dt;
    const R = this.root, sp = Math.hypot(p.vx, p.vz), mv = p.ground && sp > 0.4 && !p.slide && !p.ride && !p.down;
    R.position.set(p.x, p.y, p.z);
    const gunD = WEAPONS[p.held], armed = !!gunD && !p.build && !p.down && p.ride !== 1 && p.ride !== 3;
    // the chest faces the aim; the legs face the way they run (backing up past a point)
    const fight = armed || p.aim || p.swing > 0 || p.use > 0 || p.build;
    let want = p.yaw;
    let back = 1;
    if (mv && !p.air) {
      const h = Math.atan2(p.vx, p.vz), d = angDiff(h, p.yaw);
      if (Math.abs(d) > 1.95) {
        want = p.yaw + angDiff(h + Math.PI, p.yaw);
        back = -1;
      } else want = p.yaw + d;
    } else if (!fight || Math.abs(angDiff(this.legYaw, p.yaw)) < 0.7) want = p.air ? p.yaw : Math.abs(angDiff(this.legYaw, p.yaw)) > 0.5 || !p.ground ? p.yaw : this.legYaw;
    if (p.ride || p.rope || p.down) want = p.down ? p.yaw : p.ride ? p.car ?? p.yaw : Math.atan2(p.vx, p.vz);
    const dy = angDiff(want, this.legYaw);
    this.legYaw += dy * (1 - Math.exp(-(mv ? 13 : 9) * dt));
    this.lean = damp(this.lean, clamp(dy * 0.5, -0.4, 0.4) * Math.min(1, sp / 6), 8, dt);
    R.rotation.set(0, this.legYaw, 0);
    this.bodyYaw = angDiff(p.yaw, this.legYaw);

    // which stride
    const W: Record<string, number> = { idle_breathe: 0, walk: 0, jog: 0, run: 0, crouch: 0 };
    this.crouchK = damp(this.crouchK, p.crouch && p.ground && !p.slide ? 1 : 0, 12, dt);
    if (!mv) W.idle_breathe = 1;
    else if (sp < 2.6) W.walk = 1;
    else if (sp < 5) {
      W.jog = 1 - sstep(3.6, 5, sp);
      W.run = 1 - W.jog;
    } else W.run = 1;
    const stride = W.walk ? 1.45 : 2.05;
    this.phase = (this.phase + (dt * sp * back) / (W.walk ? 1.5 : lerp(2.5, 4.1, sstep(3, 7.2, sp))) + 10) % 1;
    void stride;
    for (const n of LOCO) {
      const a = this.act.get(n)!;
      this.w[n] = damp(this.w[n], W[n], 12, dt);
      a.setEffectiveWeight(this.w[n] < 0.002 ? 0 : this.w[n]);
      if (n === 'walk' || n === 'jog' || n === 'run') {
        a.timeScale = 0;
        a.time = this.phase * a.getClip().duration;
      } else a.timeScale = 1;
    }
    const em = p.emote && !mv && p.ground ? p.emote : '';
    if (em !== this.emoteName) {
      this.emoteName = em;
      if (em && DANCES[em]) {
        // (a dance worked out in steps: nothing for the mixer to play)
        this.emoteA?.stop();
        this.emoteA = null;
        this.jigName = em;
        this.jigT = this.t;
      } else if (em) {
        this.jigName = '';
        this.emoteA?.stop();
        this.emoteA = this.mixer.clipAction(clips!.clips.get(em) ?? clips!.clips.get('cheer')!);
        this.emoteA.reset().play();
      }
    }
    this.emoteK = damp(this.emoteK, em ? 1 : 0, 9, dt);
    if (this.emoteA) {
      this.emoteA.setEffectiveWeight(this.emoteK * 12 + 1e-5);
      if (!em && this.emoteK < 0.02) (this.emoteA.stop(), (this.emoteA = null));
    }
    this.bones.forEach((b, i) => b.quaternion.fromArray(this.clean, i * 4));
    this.b.Bip01.position.copy(this.cleanP);
    this.mixer.update(dt);
    this.bones.forEach((b, i) => b.quaternion.toArray(this.clean, i * 4));
    this.cleanP.copy(this.b.Bip01.position);
    if (mv) {
      const f = Math.floor(this.phase * 2);
      if (f !== this.foot) (this.foot = f), this.footfall?.();
    }

    // the whole body's attitude
    const root = this.b.Bip01;
    root.position.add(this.rest);
    this.slideK = damp(this.slideK, p.slide ? 1 : 0, 14, dt);
    this.airK = damp(this.airK, !p.ground && !p.air && !p.swim ? 1 : 0, 10, dt);
    this.diveK = damp(this.diveK, p.air === 1 ? 1 : 0, 5, dt);
    this.kiteK = damp(this.kiteK, p.air === 2 ? 1 : 0, 7, dt);
    if (p.ground && !this.wasG) this.landK = clamp(-this.lastVy / 14, 0.15, 1);
    this.wasG = p.ground;
    this.lastVy = p.vy;
    this.landK = damp(this.landK, 0, 9, dt);
    const runK = this.w.run * Math.min(1, sp / 6);
    this.downK = damp(this.downK, p.down ? 1 : 0, 9, dt);
    this.sitK = damp(this.sitK, p.ride ? 1 : 0, 12, dt);
    this.ropeK = damp(this.ropeK, p.rope ? 1 : 0, 12, dt);
    this.hurtK = damp(this.hurtK, 0, 8, dt);
    if (p.hurt) this.hurtK = Math.max(this.hurtK, p.hurt);
    if (p.kneel) this.crouchK = damp(this.crouchK, 1, 9, dt);
    const drop = this.downK * 0.46 + this.sitK * 0.64 + this.crouchK * 0.36 + this.landK * 0.28 + this.slideK * 0.62 + (armed ? 0.035 : 0);
    root.position.y -= drop;
    R.rotation.x = this.diveK * 1.15 * 1 + runK * 0.06 * back - this.slideK * 0.5 + this.kiteK * 0.16;
    R.rotation.z = -this.lean * 0.5;
    R.rotation.order = 'YXZ';
    if (this.slideK > 0.01) R.position.y += 0.05 * this.slideK;
    if (this.diveK > 0.01) R.position.y += 0.5 * this.diveK;
    R.updateMatrixWorld(true);

    const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x), aim = new THREE.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
    const still = 1 - this.emoteK;

    if (this.downK > 0.01) for (const [n, k] of [['Pelvis', 0.5], ['Spine', 0.3], ['Spine1', 0.22], ['Spine2', 0.12]] as const) this.turn(n, new THREE.Vector3(Math.cos(this.legYaw), 0, -Math.sin(this.legYaw)), 1.18 * k * this.downK);
    // legs: bent under a crouch, gathered in a jump, trailing in a dive, hanging under the kite
    const legs = Math.max(drop > 0.03 ? 1 : 0, this.airK, this.diveK, this.kiteK, this.ropeK);
    if (legs > 0.02 && (full || drop > 0.1)) {
      const lf = new THREE.Vector3(Math.sin(this.legYaw), 0, Math.cos(this.legYaw));
      for (const s of ['L', 'R'] as const) {
        const sg = s === 'L' ? 1 : -1;
        const foot = this.wpos(`${s}_Foot`, new THREE.Vector3());
        const lr = new THREE.Vector3(lf.z, 0, -lf.x);
        if (this.downK > 0.3) {
          // knees under, shins along the ground, shuffling
          const go = Math.sin(this.t * 7 + (s === 'L' ? 0 : Math.PI)) * Math.min(1, sp) * 0.14;
          foot.copy(R.position).addScaledVector(lf, -0.62 + go).addScaledVector(lr, sg * 0.13).addScaledVector(UP, 0.1);
          this.reach(`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`, foot, UP.clone().multiplyScalar(-1).addScaledVector(lf, 0.5));
          continue;
        }
        if (this.sitK > 0.3) foot.copy(R.position).addScaledVector(lf, s === 'L' ? 0.68 : 0.6).addScaledVector(lr, sg * 0.13).addScaledVector(UP, 0.72);   // (legs out in front, not through the floor)
        else if (this.slideK > 0.3) foot.copy(R.position).addScaledVector(lf, s === 'L' ? 0.82 : 0.5).addScaledVector(lr, sg * 0.14).addScaledVector(UP, s === 'L' ? 0.12 : 0.1);
        else if (this.diveK < 0.3 && this.kiteK < 0.3 && this.ropeK < 0.3) {
          foot.y += drop * (1 - this.airK);
          if (this.airK > 0.05) {
            const rise = clamp(p.vy / 8, -1, 1);
            const t = A.copy(R.position).addScaledVector(lf, s === 'L' ? 0.28 : -0.2).addScaledVector(lr, sg * 0.13).addScaledVector(UP, (s === 'L' ? 0.42 : 0.2) + rise * 0.08).clone();
            foot.lerp(t, this.airK * 0.85);
          }
        } else if (this.kiteK >= 0.3 || this.ropeK >= 0.3) {
          const sw = Math.sin(this.t * 1.9 + (s === 'L' ? 0 : 1.2)) * 0.07;
          foot.lerp(A.copy(R.position).addScaledVector(lf, -0.1 + sw + (s === 'L' ? 0.12 : -0.12)).addScaledVector(lr, sg * 0.11).addScaledVector(UP, 0.12 + (s === 'L' ? 0.08 : 0)), Math.max(this.kiteK, this.ropeK));
        } else continue;
        this.reach(`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`, foot, lf.clone().addScaledVector(lr, sg * 0.22));
        if (drop > 0.1 && this.airK < 0.3) this.point(`${s}_Foot`, `${s}_Toe0`, B.copy(lf).addScaledVector(UP, -0.72));
      }
    }
    // the spine turns the chest to the aim
    const tw = clamp(this.bodyYaw, -1.5, 1.5) * still * (1 - this.diveK), pt = clamp(p.pitch, -1.1, 1.1) * still * (1 - this.diveK) * (this.kiteK > 0.3 ? 0.2 : 1);
    for (const [n, k] of [['Spine', 0.3], ['Spine1', 0.35], ['Spine2', 0.35]] as const) {
      this.nudge(n, UP, tw * k);
      this.nudge(n, right, pt * k * 0.62 - (this.crouchK * 0.1 + this.slideK * -0.18 + runK * 0.05) * 0.6);
    }
    this.b.Spine.updateMatrixWorld(true);
    // knocked back by a blow, from wherever it came
    if (this.hurtK > 0.01) { const ha = p.hurtA ?? 0, ax = new THREE.Vector3(-Math.cos(ha), 0, Math.sin(ha)); this.turn('Spine1', ax, 0.3 * this.hurtK); this.turn('Head', ax, 0.22 * this.hurtK); }
    this.aimK = damp(this.aimK, p.aim ? 1 : 0, 14, dt);
    this.kick = damp(this.kick, 0, gunD?.kick > 2 ? 8 : 15, dt);
    this.tuckK = damp(this.tuckK, p.tuck ?? 0, 14, dt);

    // the hands
    if (this.heldId !== (p.build ? 'plan' : p.held) + p.tier) {
      this.heldId = (p.build ? 'plan' : p.held) + p.tier;
      this.gun.geometry = heldGeo(p.build ? 'plan' : p.held, p.tier);
    }
    const hang = this.ropeK > 0.3, free = this.emoteK > 0.4 || this.diveK > 0.3 || this.kiteK > 0.3 || p.swim || !!p.down || p.ride === 1 || p.ride === 3 || (hang && !armed) || !!p.kneel;
    this.gun.visible = !free && !!p.held;
    const L = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(this.hand.quaternion);
    if (!free) {
      const sR = this.wpos('R_UpperArm', new THREE.Vector3()), sL = this.wpos('L_UpperArm', new THREE.Vector3()), mid = sR.clone().add(sL).multiplyScalar(0.5), M = new THREE.Matrix4();
      const set = (pos: THREE.Vector3, z: THREE.Vector3, up: THREE.Vector3) => {
        const s = new THREE.Vector3().crossVectors(up, z).normalize(), u = new THREE.Vector3().crossVectors(z, s);
        this.hand.quaternion.setFromRotationMatrix(M.makeBasis(s, u, z));
        this.hand.position.copy(pos);
      };
      if (armed) {
        const bob = mv ? Math.sin(this.phase * Math.PI * 4) * 0.012 : Math.sin(this.t * 1.7) * 0.004, k = this.kick, rl = p.reload > 0 ? Math.sin(Math.min(1, p.reload) * Math.PI) : 0;
        const pos = gunD.kind === 'pistol' ? mid.clone().addScaledVector(aim, 0.5 - k * 0.05).addScaledVector(right, 0.06) : sR.clone().addScaledVector(aim, 0.26 - k * 0.06).addScaledVector(right, lerp(0.12, 0.1, this.aimK));
        // low-ready while running, up at the cheek when aiming or firing
        const ready = clamp(this.aimK + (k > 0.05 ? 1 : 0) + (sp < 6.3 ? 0.82 : 0), 0, 1);
        pos.addScaledVector(UP, lerp(-0.2, gunD.kind === 'pistol' ? -0.05 : -0.085, ready) + lerp(0, 0.035, this.aimK) + bob - rl * 0.04);
        const tk = this.tuckK;
        pos.addScaledVector(aim, -0.12 * tk).addScaledVector(UP, -0.05 * tk);
        const z = aim.clone().multiplyScalar(1 - 0.6 * tk).addScaledVector(UP, (k * 0.1 - (1 - ready) * 0.55) * (1 - tk) + rl * 0.35 + tk * 1.1).addScaledVector(right, -(1 - ready) * 0.5 * (1 - tk) - rl * 0.25).normalize();
        set(pos, z, UP.clone().addScaledVector(right, rl * 0.5));
        const at = (x: number, y: number, zz: number) => L(x, y, zz).add(this.hand.position);
        this.reach('R_UpperArm', 'R_Forearm', 'R_Hand', at(-0.03, -0.03, -0.075), right.clone().multiplyScalar(0.75).addScaledVector(UP, -1));
        const su = gunD.support, m = rl;
        const s = at(su[0] + 0.035, su[1] - 0.06 - m * 0.12, su[2] - 0.07 - m * (su[2] - 0.12));
        this.reach('L_UpperArm', 'L_Forearm', 'L_Hand', s, right.clone().multiplyScalar(-0.5).addScaledVector(UP, -1));
        if (full) {
          this.grip('R', L(0.55, -0.25, 0.8).normalize(), L(0, -1, 0.2), 0.95);
          this.grip('L', L(-0.5, 0.1, 0.85).normalize(), L(0, 0, -1), 0.7);
        }
        this.muzzle.copy(at(...gunD.muzzle));
      } else {
        const sw = p.swing, use = p.use;
        const pos = sR.clone(), z = new THREE.Vector3(), u = UP.clone();
        if (p.build) {
          pos.copy(mid).addScaledVector(fwd, 0.4).addScaledVector(UP, -0.22).addScaledVector(right, 0.05);
          set(pos, fwd.clone().addScaledVector(UP, 0.25).normalize(), UP.clone().addScaledVector(fwd, -0.6));
          this.reach('R_UpperArm', 'R_Forearm', 'R_Hand', pos.clone().addScaledVector(right, 0.2), right.clone().addScaledVector(UP, -1));
          this.reach('L_UpperArm', 'L_Forearm', 'L_Hand', pos.clone().addScaledVector(right, -0.2), right.clone().multiplyScalar(-1).addScaledVector(UP, -1));
        } else if (p.held === 'axe') {
          // wind up over the shoulder, then down and across
          const s = sw > 0 ? 1 - sw : 1, wind = sw > 0 ? Math.sin(Math.min(1, s / 0.36) * Math.PI * 0.5) * (1 - sstep(0.36, 0.5, s)) : 0, hit = sw > 0 ? sstep(0.34, 0.5, s) * (1 - sstep(0.6, 1, s)) : 0;
          const run = mv && sw <= 0 ? Math.sin(this.phase * Math.PI * 2) : 0;
          pos.addScaledVector(right, lerp(lerp(0.12, 0.16, wind), -0.2, hit)).addScaledVector(UP, lerp(lerp(-0.38, 0.14, wind), -0.2, hit)).addScaledVector(fwd, lerp(lerp(0.18 + run * 0.16, -0.02, wind), 0.52, hit));
          z.copy(UP).multiplyScalar(lerp(lerp(0.75, 0.9, wind), -0.25, hit)).addScaledVector(fwd, lerp(lerp(0.65, -0.55, wind), 1, hit)).addScaledVector(right, lerp(0.1, -0.5, hit)).addScaledVector(aim, hit * 0.7).normalize();
          u.copy(fwd).addScaledVector(UP, -0.3).addScaledVector(right, -hit * 0.5);
          if (Math.abs(z.dot(UP)) < 0.6) u.copy(UP).multiplyScalar(-1).addScaledVector(fwd, 0.4);
          set(pos, z, u);
          this.reach('R_UpperArm', 'R_Forearm', 'R_Hand', L(0, 0, -0.06).add(pos), right.clone().addScaledVector(UP, -0.8));
          if (wind + hit > 0.1) this.reach('L_UpperArm', 'L_Forearm', 'L_Hand', L(0.02, 0, 0.12).add(pos), right.clone().multiplyScalar(-0.7).addScaledVector(UP, -1));
          if (full) this.grip('R', L(-0.9, 0.3, 0.2).normalize(), L(0, 0, -1), 1);
          for (const n of ['Spine1', 'Spine2']) this.turn(n, UP, (-wind * 0.35 + hit * 0.45) * 0.5);
        } else {
          const thr = p.use > 0 && (p.held === 'jar' || p.held === 'updraft' || p.held === 'nest');
          const k = use > 0 ? sstep(0, 0.15, use) : 0;
          if (thr) pos.addScaledVector(right, 0.12).addScaledVector(UP, 0.18).addScaledVector(fwd, -0.15);
          else if (p.held === 'wraps' && use > 0) pos.copy(mid).addScaledVector(fwd, 0.34).addScaledVector(UP, -0.18 + Math.sin(this.t * 9) * 0.04).addScaledVector(right, Math.cos(this.t * 9) * 0.06);
          else pos.addScaledVector(fwd, lerp(0.34, 0.2, k)).addScaledVector(UP, lerp(-0.24, 0.17, k)).addScaledVector(right, lerp(0.0, -0.13, k));
          z.copy(fwd);
          set(pos, z, UP.clone().addScaledVector(fwd, -k * (p.held === 'wraps' || thr ? 0 : 1.5)).addScaledVector(right, -0.2).normalize());
          this.reach('R_UpperArm', 'R_Forearm', 'R_Hand', pos.clone().addScaledVector(right, 0.05).addScaledVector(fwd, -0.05), right.clone().addScaledVector(UP, -1));
          if (full) this.grip('R', fwd.clone().addScaledVector(right, -0.6).normalize(), UP.clone().multiplyScalar(-1), 0.7);
          if (p.held === 'wraps' && use > 0) this.reach('L_UpperArm', 'L_Forearm', 'L_Hand', mid.clone().addScaledVector(fwd, 0.3).addScaledVector(UP, -0.22).addScaledVector(right, -0.08), right.clone().multiplyScalar(-1).addScaledVector(UP, -1));
        }
      }
      if (hang) this.reach('L_UpperArm', 'L_Forearm', 'L_Hand', R.position.clone().addScaledVector(UP, 2.12).addScaledVector(fwd, 0.04), right.clone().multiplyScalar(-1));
      // hand space is the root's: undo the body's own turn
      R.getWorldQuaternion(q1).invert();
      this.hand.position.sub(R.position).applyQuaternion(q1);
      this.hand.quaternion.premultiply(q1);
    } else if (this.downK > 0.3) {
      const lf = new THREE.Vector3(Math.sin(this.legYaw), 0, Math.cos(this.legYaw)), lr = new THREE.Vector3(lf.z, 0, -lf.x);
      for (const s of ['L', 'R'] as const) {
        const sg = s === 'L' ? 1 : -1, go = Math.sin(this.t * 7 + (s === 'L' ? Math.PI : 0)) * Math.min(1, sp);
        this.reach(`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, R.position.clone().addScaledVector(lf, 0.52 + go * 0.16).addScaledVector(lr, sg * 0.2).addScaledVector(UP, 0.08 + Math.max(0, go) * 0.06), lr.clone().multiplyScalar(sg).addScaledVector(lf, -0.6));
      }
    } else if (p.ride === 3) {
      // both hands on the wheel, feeding it through the bends
      for (const s of ['L', 'R'] as const) { const sg = s === 'L' ? -1 : 1; this.reach(`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, R.position.clone().addScaledVector(fwd, 0.44).addScaledVector(UP, 0.46 + sg * clamp(this.lean, -0.25, 0.25) * 0.35).addScaledVector(right, sg * 0.15), right.clone().multiplyScalar(sg).addScaledVector(UP, -0.6)); }
    } else if (p.ride === 1) {
      const back = fwd.clone().multiplyScalar(-1);
      this.reach('R_UpperArm', 'R_Forearm', 'R_Hand', R.position.clone().addScaledVector(back, 0.28).addScaledVector(UP, 0.52).addScaledVector(right, 0.1 + clamp(-this.lean, -0.2, 0.2)), right.clone().addScaledVector(UP, -0.5));
      this.reach('L_UpperArm', 'L_Forearm', 'L_Hand', R.position.clone().addScaledVector(fwd, 0.36).addScaledVector(UP, 0.42).addScaledVector(right, -0.16), right.clone().multiplyScalar(-1).addScaledVector(UP, -0.5));
    } else if (p.kneel) {
      for (const s of ['L', 'R'] as const) this.reach(`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, R.position.clone().addScaledVector(fwd, 0.55 + Math.sin(this.t * 6 + (s === 'L' ? 1.6 : 0)) * 0.06).addScaledVector(right, s === 'L' ? -0.14 : 0.14).addScaledVector(UP, 0.48), right.clone().multiplyScalar(s === 'L' ? -1 : 1).addScaledVector(UP, -0.6));
    } else if (hang) {
      for (const s of ['L', 'R'] as const) this.reach(`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, R.position.clone().addScaledVector(UP, 2.12).addScaledVector(right, s === 'L' ? -0.16 : 0.16), right.clone().multiplyScalar(s === 'L' ? -1 : 1));
    } else if (this.kiteK > 0.3 || this.diveK > 0.3) {
      const k = this.kiteK > this.diveK;
      for (const s of ['L', 'R'] as const) {
        const sg = s === 'L' ? -1 : 1, sh = this.wpos(`${s}_UpperArm`, new THREE.Vector3());
        const bf = new THREE.Vector3(0, 0, 1).applyQuaternion(R.quaternion), bu = new THREE.Vector3(0, 1, 0).applyQuaternion(R.quaternion);
        const to = k ? this.kite.getWorldPosition(new THREE.Vector3()).addScaledVector(right, sg * 0.3).addScaledVector(UP, 0.08) : sh.addScaledVector(right, sg * 0.42).addScaledVector(bu, -0.2).addScaledVector(bf, -0.16 + Math.sin(this.t * 13 + sg) * 0.025);
        this.reach(`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, to, right.clone().multiplyScalar(sg).addScaledVector(UP, k ? -0.4 : 0.3));
      }
    }
    // the kite blooms open overhead
    const kv = this.kiteK;
    this.kite.visible = kv > 0.02;
    if (this.kite.visible) {
      const s = sstep(0.02, 0.9, kv) * (1 + Math.sin(Math.min(1, kv) * Math.PI) * 0.12);
      this.kite.scale.set(s, 0.4 + s * 0.6, s);
      this.kite.position.set(0, 2.02 + Math.sin(this.t * 2.3) * 0.02, 0.22);
      this.kite.rotation.set(-0.1 + Math.sin(this.t * 1.7) * 0.03, 0, Math.sin(this.t * 1.3) * 0.04 + this.lean * 0.6);
    }
    if (this.jigName && this.emoteK > 0.01) this.jig(p, this.emoteK);
    else if (this.emoteK <= 0.01) this.jigName = '';
    // the head looks where the eyes do
    if (still > 0.5) {
      const hd = this.wpos('Head', A);
      void hd;
      this.nudge('Head', right, pt * 0.32 + (this.diveK > 0.3 ? 0.9 * this.diveK : 0));
      this.turn('Head', UP, tw * 0.02);
    }
    if (full) this.keepFeet(p);
    this.headAt.setFromMatrixPosition(this.b.Head.matrixWorld).addScaledVector(UP, 0.12);
    this.settled = true;
    this.size = R.scale.x;
  }
  /** one moment of a stepped-out dance, laid over whatever the body was doing */
  private jig(p: Pose, k: number) {
    const q = DANCES[this.jigName](this.t - this.jigT), R = this.root, yaw = p.yaw + (q.spin ?? 0) * k;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x), hop = (q.hop ?? 0) * k;
    if (q.spin) R.rotation.y += q.spin * k;
    R.position.y += hop;
    R.position.addScaledVector(right, (q.sway ?? 0) * k);
    this.b.Bip01.position.y -= (q.bob ?? 0) * k;
    R.updateMatrixWorld(true);
    // the feet first: where they stand (or kick), with the knees left to find their own way
    for (const s of ['L', 'R'] as const) {
      const sg = s === 'R' ? 1 : -1, f = (s === 'L' ? q.fL : q.fR) ?? [0, 0, 0];
      const to = new THREE.Vector3(p.x, p.y + 0.1 + hop + f[1] * k, p.z).addScaledVector(right, sg * (0.12 + f[0] * k)).addScaledVector(fwd, f[2] * k);
      this.reach(`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`, to, fwd.clone().addScaledVector(right, sg * 0.25));
    }
    // then the back: a bend, a lean, a twist, or a ripple going up it
    const sp = ['Spine', 'Spine1', 'Spine2'];
    sp.forEach((n, i) => {
      if (q.twist) this.turn(n, UP, (q.twist * k) / 3);
      if (q.lean) this.turn(n, fwd, (q.lean * k) / 3);
      if (q.bend) this.turn(n, right, (q.bend * k) / 3);
      if (q.roll) this.turn(n, right, q.roll * k * (i - 1) * 0.5);
    });
    if (q.nod) this.turn('Head', right, q.nod * k);
    // and the hands, from the middle of the chest as it now is
    const mid = this.wpos('R_UpperArm', new THREE.Vector3()).add(this.wpos('L_UpperArm', new THREE.Vector3())).multiplyScalar(0.5), cq = this.b.Spine2.getWorldQuaternion(new THREE.Quaternion()), base = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    // (the chest's own lean carries the arms with it)
    const tilt = cq.multiply(R.getWorldQuaternion(new THREE.Quaternion()).invert()), ax = (v: THREE.Vector3) => v.applyQuaternion(tilt);
    void base;
    for (const s of ['L', 'R'] as const) {
      const sg = s === 'R' ? 1 : -1, h = s === 'L' ? q.hL : q.hR, e = (s === 'L' ? q.eL : q.eR) ?? -0.6;
      const off = ax(right.clone().multiplyScalar(sg * h[0]).addScaledVector(UP, h[1]).addScaledVector(fwd, h[2])).multiplyScalar(k);
      const rest = this.wpos(`${s}_Hand`, new THREE.Vector3()).sub(mid).multiplyScalar(1 - k);
      this.reach(`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, mid.clone().add(off).add(rest), right.clone().multiplyScalar(sg).addScaledVector(UP, e).addScaledVector(fwd, -0.3));
    }
  }
  /** nobody floats or sinks: the lower foot meets the ground it is over */
  private keepFeet(p: Pose) {
    if (this.jigName) return;
    if (!p.ground || this.slideK > 0.2 || this.airK > 0.3 || this.downK > 0.1 || this.sitK > 0.1 || this.ropeK > 0.1) return;
    const a = this.wpos('L_Toe0', A).y, b = this.wpos('R_Toe0', B).y, low = Math.min(a, b) - p.y - this.restFoot;
    const d = clamp(-low, -0.06, 0.3);
    this.legIK = d;
    if (Math.abs(d) > 0.004) {
      this.b.Bip01.position.y += d * (this.w.run > 0.5 ? 0.35 : 1);
      this.root.updateMatrixWorld(true);
    }
  }
}
