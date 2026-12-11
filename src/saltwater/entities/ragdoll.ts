import * as THREE from 'three';
import type { Person } from '../../people/Humans';
import type { CollisionWorld } from '../physics/collide';

/**
 * A limp body: fifteen points (hips, chest, head, shoulders, elbows, hands, knees, feet) held together by sticks,
 * falling, folding and sliding about under gravity, with the skeleton posed onto them. Verlet, so a shove is just a
 * change of where a point was; a body that has stopped moving costs nothing until something touches it again.
 *
 * The frame it keeps the torso in: up = hips to shoulders, side = right shoulder to left, so the whole person turns
 * with the chest and the arms, legs and head are swung onto their own points with Person.aim.
 */

export const P_HIP = 0, P_CHEST = 1, P_HEAD = 2, P_SL = 3, P_EL = 4, P_HL = 5, P_SR = 6, P_ER = 7, P_HR = 8, P_TL = 9, P_KL = 10, P_FL = 11, P_TR = 12, P_KR = 13, P_FR = 14;
const N = 15;
const BONES = [
  'Bip01_Pelvis', 'Bip01_Spine2', 'Bip01_Head',
  'Bip01_L_UpperArm', 'Bip01_L_Forearm', 'Bip01_L_Hand',
  'Bip01_R_UpperArm', 'Bip01_R_Forearm', 'Bip01_R_Hand',
  'Bip01_L_Thigh', 'Bip01_L_Calf', 'Bip01_L_Foot',
  'Bip01_R_Thigh', 'Bip01_R_Calf', 'Bip01_R_Foot',
];
/** how fat the body is at each point (its distance from the floor lying down) */
const R = [0.13, 0.14, 0.11, 0.1, 0.06, 0.05, 0.1, 0.06, 0.05, 0.11, 0.08, 0.06, 0.11, 0.08, 0.06];
/** the sticks: the torso is a stiff box, the limbs hang off it */
const STICKS: [number, number][] = [
  [P_HIP, P_CHEST], [P_CHEST, P_HEAD], [P_SL, P_SR], [P_TL, P_TR], [P_SL, P_CHEST], [P_SR, P_CHEST], [P_TL, P_HIP], [P_TR, P_HIP],
  [P_SL, P_TL], [P_SR, P_TR], [P_SL, P_TR], [P_SR, P_TL], [P_CHEST, P_TL], [P_CHEST, P_TR], [P_HEAD, P_SL], [P_HEAD, P_SR],
  [P_SL, P_EL], [P_EL, P_HL], [P_SR, P_ER], [P_ER, P_HR], [P_TL, P_KL], [P_KL, P_FL], [P_TR, P_KR], [P_KR, P_FR],
];
/** joints that don't fold flat: [a, b, the least distance as a share of the straight limb] */
const FOLDS: [number, number, number, number][] = [
  [P_SL, P_HL, P_EL, 0.42], [P_SR, P_HR, P_ER, 0.42], [P_TL, P_FL, P_KL, 0.45], [P_TR, P_FR, P_KR, 0.45], [P_HEAD, P_HIP, P_CHEST, 0.8], [P_CHEST, P_KL, P_TL, 0.5], [P_CHEST, P_KR, P_TR, 0.5],
];
const G = 9.8;
const H = 1 / 90;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion();

export class Ragdoll {
  readonly p: THREE.Vector3[] = [];
  private old: THREE.Vector3[] = [];
  private len: number[] = [];
  private foldMin: number[] = [];
  /** the root's turn relative to the torso frame, when it went limp */
  private rootRel = new THREE.Quaternion();
  private rootOff = new THREE.Vector3();
  private acc = 0;
  private still = 0;
  asleep = false;
  /** seconds limp */
  t = 0;
  /** how hard the body hit the floor this step (m/s down), 0 if it didn't */
  hit = 0;
  /** touching the floor with anything */
  grounded = false;
  private lastVy = 0;
  /** gravity (0 while something holds it up) */
  grav = 1;
  private scale: number;

  constructor(private person: Person, vel: THREE.Vector3) {
    const root = person.root;
    root.updateMatrixWorld(true);
    this.scale = person.root.getWorldScale(v1).y;
    for (let i = 0; i < N; i++) {
      const b = person.bones[BONES[i]];
      const at = b ? b.getWorldPosition(new THREE.Vector3()) : root.position.clone();
      // (the head's point is the middle of the skull, not the top of the neck)
      if (i === P_HEAD) at.y += 0.1;
      this.p.push(at);
      this.old.push(at.clone().addScaledVector(vel, -H));
    }
    for (const [a, b] of STICKS) this.len.push(Math.max(0.02, this.p[a].distanceTo(this.p[b])));
    for (const [a, b, m, k] of FOLDS) this.foldMin.push((this.p[a].distanceTo(this.p[m]) + this.p[m].distanceTo(this.p[b])) * k);
    this.frame(q1);
    this.rootRel.copy(q1).invert().multiply(root.quaternion);
    this.rootOff.copy(root.position).sub(this.p[P_HIP]).applyQuaternion(q1.invert());
  }

  /** the torso's orientation as a quaternion (x = the body's left, y = up the spine, z = out of the chest) */
  private frame(out: THREE.Quaternion) {
    const p = this.p;
    up.copy(p[P_SL]).add(p[P_SR]).multiplyScalar(0.5).sub(v1.copy(p[P_TL]).add(p[P_TR]).multiplyScalar(0.5)).normalize();
    side.copy(p[P_SL]).sub(p[P_SR]).add(v1.copy(p[P_TL]).sub(p[P_TR]));
    side.addScaledVector(up, -side.dot(up));
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    fwd.crossVectors(side, up);
    out.setFromRotationMatrix(m4.makeBasis(side, up, fwd));
    return out;
  }

  /** a push (change of speed, m/s) on the whole body */
  shove(dx: number, dy: number, dz: number) {
    if (!dx && !dy && !dz) return;
    this.wake();
    for (const o of this.old) {
      o.x -= dx * H;
      o.y -= dy * H;
      o.z -= dz * H;
    }
  }

  /** a hit at one place: the points near it take most of it, so a head snaps back and a leg is kicked out */
  impulse(at: THREE.Vector3, dv: THREE.Vector3, r = 0.45) {
    this.wake();
    for (let i = 0; i < N; i++) {
      const k = Math.max(0.12, 1 - this.p[i].distanceTo(at) / r);
      this.old[i].addScaledVector(dv, -H * k);
    }
  }

  /** set it spinning about an axis through the middle (rad/s) */
  spin(ax: number, ay: number, az: number) {
    this.wake();
    const c = v3.set(0, 0, 0);
    for (const q of this.p) c.add(q);
    c.multiplyScalar(1 / N);
    for (let i = 0; i < N; i++) {
      v1.copy(this.p[i]).sub(c);
      v2.set(ax, ay, az).cross(v1);
      this.old[i].addScaledVector(v2, -H);
    }
  }

  /** twitching: every limb jerks its own way */
  spasm(k: number) {
    this.wake();
    for (const i of [P_HEAD, P_EL, P_HL, P_ER, P_HR, P_KL, P_FL, P_KR, P_FR]) {
      this.old[i].x -= (Math.random() - 0.5) * k * H;
      this.old[i].y -= (Math.random() - 0.2) * k * H;
      this.old[i].z -= (Math.random() - 0.5) * k * H;
    }
  }

  /** carry the whole body somewhere (nothing left of its speed) */
  moveTo(x: number, y: number, z: number) {
    this.wake();
    const c = this.p[P_HIP];
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    for (let i = 0; i < N; i++) {
      this.p[i].x += dx;
      this.p[i].y += dy;
      this.p[i].z += dz;
      this.old[i].copy(this.p[i]);
    }
  }

  wake() {
    this.asleep = false;
    this.still = 0;
  }

  /** the body's mean velocity (m/s) */
  velocity(out: THREE.Vector3) {
    out.set(0, 0, 0);
    for (let i = 0; i < N; i++) out.add(this.p[i]).sub(this.old[i]);
    return out.multiplyScalar(1 / (N * H));
  }

  step(dt: number, floorAt: (x: number, z: number) => number, world: CollisionWorld | null) {
    this.t += dt;
    this.hit = 0;
    if (this.asleep) return;
    const p = this.p, old = this.old;
    this.acc = Math.min(this.acc + dt, 0.07);
    // the floor under each end of it (a body across a kerb bends over it)
    const fHip = floorAt(p[P_HIP].x, p[P_HIP].z), fHead = floorAt(p[P_HEAD].x, p[P_HEAD].z), fFeet = floorAt((p[P_FL].x + p[P_FR].x) / 2, (p[P_FL].z + p[P_FR].z) / 2);
    const floorOf = (i: number) => (i === P_HIP || i === P_TL || i === P_TR || i === P_CHEST ? fHip : i === P_HEAD || (i >= P_SL && i <= P_HR) ? fHead : fFeet);
    while (this.acc >= H) {
      this.acc -= H;
      let vy = 0;
      for (let i = 0; i < N; i++) {
        const a = p[i], o = old[i];
        let vx = (a.x - o.x) * 0.9992, vyy = (a.y - o.y) * 0.9992, vz = (a.z - o.z) * 0.9992;
        const sp = Math.hypot(vx, vyy, vz), cap = 90 * H;
        if (sp > cap) {
          const k = cap / sp;
          vx *= k;
          vyy *= k;
          vz *= k;
        }
        o.copy(a);
        a.x += vx;
        a.y += vyy - G * this.grav * H * H;
        a.z += vz;
        vy += vyy / H / N;
      }
      this.lastVy = vy;
      for (let it = 0; it < 7; it++) {
        for (let k = 0; k < STICKS.length; k++) {
          const a = p[STICKS[k][0]], b = p[STICKS[k][1]];
          v1.copy(b).sub(a);
          const d = v1.length() || 1e-5;
          v1.multiplyScalar(((d - this.len[k]) / d) * 0.5);
          a.add(v1);
          b.sub(v1);
        }
        for (let k = 0; k < FOLDS.length; k++) {
          const a = p[FOLDS[k][0]], b = p[FOLDS[k][1]];
          v1.copy(b).sub(a);
          const d = v1.length() || 1e-5;
          if (d >= this.foldMin[k]) continue;
          v1.multiplyScalar(((d - this.foldMin[k]) / d) * 0.5);
          a.add(v1);
          b.sub(v1);
        }
        // the floor: nothing goes through it, and it drags
        let touch = false;
        for (let i = 0; i < N; i++) {
          const f = floorOf(i) + R[i];
          if (p[i].y < f) {
            p[i].y = f;
            touch = true;
            if (it === 6) {
              old[i].x += (p[i].x - old[i].x) * 0.12;
              old[i].z += (p[i].z - old[i].z) * 0.12;
              if (old[i].y > p[i].y) old[i].y = p[i].y + (old[i].y - p[i].y) * 0.22 * -1;
            }
          }
        }
        if (it === 6) {
          if (touch && !this.grounded) this.hit = Math.max(this.hit, -vy);
          this.grounded = touch;
        }
      }
      // knees bend forwards and elbows back
      this.frame(q1);
      fwd.set(0, 0, 1).applyQuaternion(q1);
      for (const [a, m, b, s] of [[P_TL, P_KL, P_FL, 1], [P_TR, P_KR, P_FR, 1], [P_SL, P_EL, P_HL, -1], [P_SR, P_ER, P_HR, -1]] as const) {
        v1.copy(p[a]).add(p[b]).multiplyScalar(0.5);
        const off = v2.copy(p[m]).sub(v1).dot(fwd) * s;
        if (off < 0) p[m].addScaledVector(fwd, -off * 0.25 * s);
      }
    }
    // walls
    if (world) {
      for (const i of [P_HEAD, P_HIP, P_FL, P_FR, P_HL, P_HR]) {
        const w = world.pushCircle(p[i].x, p[i].z, R[i] + 0.04, p[i].y, (b) => b.kind === 'soft');
        if (!w) continue;
        p[i].x += w.dx;
        p[i].z += w.dz;
        const vn = (p[i].x - old[i].x) * w.nx + (p[i].z - old[i].z) * w.nz;
        if (vn < 0) {
          old[i].x += vn * w.nx;
          old[i].z += vn * w.nz;
        }
      }
    }
    // settled: leave it alone
    let m = 0;
    for (let i = 0; i < N; i++) m = Math.max(m, p[i].distanceToSquared(old[i]));
    this.still = this.grounded && m < (0.22 * H) ** 2 * 4 ? this.still + dt : 0;
    if (this.still > 0.7 || (this.grounded && this.t > 9 && m < (1.2 * H) ** 2)) {
      this.asleep = true;
      for (let i = 0; i < N; i++) old[i].copy(p[i]);
    }
  }

  /** the skeleton onto the points */
  pose() {
    const P = this.person, p = this.p;
    this.frame(q1);
    P.root.quaternion.copy(q1).multiply(this.rootRel);
    P.root.position.copy(this.rootOff).applyQuaternion(q1).add(p[P_HIP]);
    P.root.updateMatrixWorld(true);
    const aim = (bone: string, child: string, a: number, b: number) => {
      v3.copy(p[b]).sub(p[a]);
      if (v3.lengthSq() > 1e-6) P.aim(bone, child, v3);
    };
    // (the neck carries the head; the skull itself goes with it)
    if (P.bones.Bip01_Neck) {
      v3.copy(p[P_HEAD]).sub(p[P_CHEST]);
      P.aim('Bip01_Neck', 'Bip01_Head', v3, 0.8);
    }
    aim('Bip01_L_UpperArm', 'Bip01_L_Forearm', P_SL, P_EL);
    aim('Bip01_L_Forearm', 'Bip01_L_Hand', P_EL, P_HL);
    aim('Bip01_R_UpperArm', 'Bip01_R_Forearm', P_SR, P_ER);
    aim('Bip01_R_Forearm', 'Bip01_R_Hand', P_ER, P_HR);
    aim('Bip01_L_Thigh', 'Bip01_L_Calf', P_TL, P_KL);
    aim('Bip01_L_Calf', 'Bip01_L_Foot', P_KL, P_FL);
    aim('Bip01_R_Thigh', 'Bip01_R_Calf', P_TR, P_KR);
    aim('Bip01_R_Calf', 'Bip01_R_Foot', P_KR, P_FR);
  }

  /** the lowest point's height */
  get low() {
    let y = Infinity;
    for (let i = 0; i < N; i++) y = Math.min(y, this.p[i].y - R[i]);
    return y;
  }
}
