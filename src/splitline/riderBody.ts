import * as THREE from 'three';
import { loadAvatar, type RbAvatar } from '../people/rocketbox';
import { canvasTex, rbox } from './cockpit';

/**
 * The rider: a Microsoft Rocketbox avatar (MIT, public/models/rocketbox; a clothed figure with boots
 * and gloves) wearing one-piece race leathers, posed on the bike every frame the way a rider sits a
 * superbike: hips back against the seat stop with the pelvis rolled forward, the back rounded over the
 * tank, the head up where the first-person camera is, elbows bent and low, knees in against the tank,
 * the balls of the feet on the pegs with the heels up. The arms reach the grips by two-bone IK (they
 * follow the bars), the fingers wrap the grips and two cover the brake lever.
 *
 * The suit is drawn in the shader from the body's bind pose (crisp panels in the bike's colour, white
 * and black, stretch panels, a boot and glove design) over the avatar's own cloth folds; the body is
 * thickened a little, as leather with armour is. Rigid pieces ride on the bones: an aero hump, shoulder
 * and elbow cups, knee sliders, and a full-face helmet.
 *
 * Everything is in the cockpit's frame (+z forward, y up, origin on the ground under the steering head).
 */

const AVATAR = 'Gardener_Male_01';

export interface RiderPose {
  /** grips' centres (cockpit frame), right then left, already moved by the steering */
  grips: [THREE.Vector3, THREE.Vector3];
  /** where the eyes are (cockpit frame) and the head's roll into the turn */
  eye: THREE.Vector3;
  headRoll: number;
  tuck: number;
  /** throttle twist 0..1 (the right wrist rolls back) */
  throttle: number;
  /** brake lever pull 0..1 (two fingers on the lever) */
  brake: number;
  /** the rider's lean off the bike's centre-line in a turn (m, + left) */
  hang: number;
}

export class RiderBody {
  group = new THREE.Group();
  mesh: THREE.SkinnedMesh | null = null;
  helmet: THREE.Group | null = null;
  private bones: THREE.Bone[] = [];
  private byName = new Map<string, THREE.Bone>();
  private av: RbAvatar | null = null;
  private bindLocal: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  private bindWorldQ: THREE.Quaternion[] = [];
  private suit: THREE.MeshPhysicalMaterial | null = null;
  private colU = { value: new THREE.Color('#1f5fa8') };
  private painted: THREE.MeshPhysicalMaterial[] = [];
  private helmetShell: THREE.MeshPhysicalMaterial | null = null;

  async load() {
    const av = await loadAvatar(AVATAR);
    this.av = av;
    const bones = av.names.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
    av.parents.forEach((p, i) => { if (p >= 0) bones[p].add(bones[i]); });
    av.local.forEach((l, i) => { bones[i].position.copy(l.p); bones[i].quaternion.copy(l.q); });
    this.bones = bones;
    bones.forEach((b) => this.byName.set(b.name, b));
    this.bindLocal = av.local.map((l) => ({ p: l.p.clone(), q: l.q.clone() }));
    this.bindWorldQ = av.bindW.map((m) => new THREE.Quaternion().setFromRotationMatrix(m));
    this.paintZones(av);
    const mat = leathers(av, this.colU);
    this.suit = mat;
    const mesh = new THREE.SkinnedMesh(av.skin, mat);
    mesh.frustumCulled = false;
    const roots = bones.filter((b, i) => av.parents[i] < 0);
    for (const r of roots) mesh.add(r);
    mesh.bind(new THREE.Skeleton(bones, av.boneInverses.map((m) => m.clone())), new THREE.Matrix4());
    this.mesh = mesh;
    this.group.add(mesh);
    this.armour();
    this.helmet = buildHelmet('#1f5fa8');
    this.helmetShell = this.helmet.userData.shell as THREE.MeshPhysicalMaterial;
    this.group.add(this.helmet);
  }

  setColor(hex: string) {
    this.colU.value.set(hex);
    for (const m of this.painted) m.color.set(hex);
    if (this.helmetShell) { this.helmetShell.map?.dispose(); this.helmetShell.map = helmetLivery(hex); this.helmetShell.needsUpdate = true; }
  }

  private b(n: string) { return this.byName.get('Bip01_' + n)!; }
  private bi(n: string) { return this.av!.names.indexOf('Bip01_' + n); }
  private bindPos(n: string) { return new THREE.Vector3().setFromMatrixPosition(this.av!.bindW[this.bi(n)]); }

  /** fix a rigid piece, modelled in the bind pose, to a bone */
  private fix(bone: string, mesh: THREE.Object3D) {
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(this.av!.boneInverses[this.bi(bone)]);
    (mesh as THREE.Mesh).frustumCulled = false;
    this.b(bone).add(mesh);
  }

  /** the hard parts of a race suit */
  private armour() {
    const paint = new THREE.MeshPhysicalMaterial({ color: this.colU.value.clone(), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.painted.push(paint);
    const black = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0d, roughness: 0.35, clearcoat: 0.6 });
    const ti = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.32 });
    const nylon = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.6 });
    // aero hump: a teardrop from between the shoulder blades down the back
    {
      const sp = this.bindPos('Spine2'), nk = this.bindPos('Neck');
      const g = new THREE.SphereGeometry(1, 32, 24);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const taper = 1 - 0.5 * Math.max(0, -y);             // narrower toward the waist
        const crest = 1 - 0.55 * Math.max(0, y);             // and falling away toward the neck
        p.setXYZ(i, x * 0.085 * taper, y * 0.16, (z < 0 ? z * 0.042 * crest * (1 - 0.45 * Math.max(0, -y)) : z * 0.015));
      }
      g.computeVertexNormals();
      g.translate(0, (sp.y + nk.y) / 2 - 0.1, Math.min(sp.z, nk.z) - 0.085);
      this.fix('Spine2', new THREE.Mesh(g, paint));
      const stripe = new THREE.Mesh(g.clone().scale(0.38, 1.0, 1.0).translate(0, 0, -0.004), black);
      this.fix('Spine2', stripe);
    }
    for (const [side, sx] of [['L', 1], ['R', -1]] as const) {
      const up = this.bindPos(`${side}_UpperArm`), fo = this.bindPos(`${side}_Forearm`), ha = this.bindPos(`${side}_Hand`);
      const armDir = fo.clone().sub(up).normalize();
      // shoulder cup: a titanium cap over the point of the shoulder
      {
        const g = new THREE.SphereGeometry(0.062, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
        g.scale(1, 0.5, 1.15);
        const out = new THREE.Vector3(sx * 0.75, 0.66, 0).normalize();
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out));
        const c = up.clone().addScaledVector(armDir, 0.015).addScaledVector(out, 0.052);
        g.translate(c.x, c.y, c.z);
        this.fix(`${side}_UpperArm`, new THREE.Mesh(g, ti));
      }
      // glove armour: a carbon guard across the knuckles, a slider on the heel of the hand
      {
        const k1 = this.bindPos(`${side}_Finger1`), k4 = this.bindPos(`${side}_Finger4`);
        const across = k4.clone().sub(k1); const w = across.length(); across.normalize();
        const fd = k1.clone().add(k4).multiplyScalar(0.5).sub(ha).normalize();
        const backDir = new THREE.Vector3(sx, 0, 0); backDir.addScaledVector(fd, -backDir.dot(fd)); backDir.addScaledVector(across, -backDir.dot(across)).normalize();
        const g = rbox(w + 0.026, 0.03, 0.012, 0.006);
        const basis = new THREE.Matrix4().makeBasis(across, new THREE.Vector3().crossVectors(backDir, across).normalize(), backDir);
        g.applyMatrix4(basis);
        const c = k1.clone().add(k4).multiplyScalar(0.5).addScaledVector(backDir, 0.02).addScaledVector(fd, -0.004);
        g.translate(c.x, c.y, c.z);
        this.fix(`${side}_Hand`, new THREE.Mesh(g, black));
        // one ridge per knuckle on top of the guard
        for (let f = 0; f < 4; f++) {
          const kp = k1.clone().lerp(k4, f / 3).addScaledVector(backDir, 0.027).addScaledVector(fd, -0.004);
          const r = new THREE.SphereGeometry(0.0085, 10, 8); r.scale(1, 1.3, 0.6); r.applyMatrix4(basis); r.translate(kp.x, kp.y, kp.z);
          this.fix(`${side}_Hand`, new THREE.Mesh(r, black));
        }
      }
      // elbow slider on the point of the elbow
      {
        const g = rbox(0.05, 0.075, 0.016, 0.012);
        const back = new THREE.Vector3(sx * 0.35, 0.1, -0.93).normalize();
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), back));
        const c = fo.clone().addScaledVector(back, 0.056).addScaledVector(ha.clone().sub(fo).normalize(), 0.01);
        g.translate(c.x, c.y, c.z);
        this.fix(`${side}_Forearm`, new THREE.Mesh(g, nylon));
      }
      // knee slider: a puck on the outside of the knee, on the shin's top
      {
        const kn = this.bindPos(`${side}_Calf`);
        const g = rbox(0.07, 0.11, 0.022, 0.016);
        const out = new THREE.Vector3(sx * 0.72, 0, 0.69).normalize();
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), out));
        const c = kn.clone().addScaledVector(out, 0.07); c.y -= 0.035;
        g.translate(c.x, c.y, c.z);
        this.fix(`${side}_Calf`, new THREE.Mesh(g, nylon));
        // shin plate down the front of the boot, and a heel cup
        const an = this.bindPos(`${side}_Foot`);
        const shin = rbox(0.06, 0.2, 0.014, 0.012);
        const c2 = new THREE.Vector3(an.x, an.y + 0.2, an.z + 0.062);
        shin.rotateX(-0.06); shin.translate(c2.x, c2.y, c2.z);
        this.fix(`${side}_Calf`, new THREE.Mesh(shin, paint));
        const heel = new THREE.SphereGeometry(0.045, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
        heel.rotateX(-Math.PI / 2); heel.scale(1, 1.3, 0.7); heel.translate(an.x, an.y - 0.02, an.z - 0.045);
        this.fix(`${side}_Foot`, new THREE.Mesh(heel, black));
        // toe slider
        const toe = rbox(0.03, 0.012, 0.05, 0.005); toe.translate(an.x + sx * 0.045, an.y - 0.075, an.z + 0.12);
        this.fix(`${side}_Foot`, new THREE.Mesh(toe, ti));
      }
    }
  }

  /** per vertex: (glove, boot, on an arm, how far down the arm 0 shoulder .. 1 wrist), from the skin weights and the bind pose */
  private paintZones(av: RbAvatar) {
    const g = av.skin;
    const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    const z = new Float32Array(pos.count * 4);
    const idx = (n: string) => av.names.indexOf('Bip01_' + n);
    const handB = new Set<number>(), foreB = new Set<number>(), upperB = new Set<number>(), footB = new Set<number>(), calfB = new Set<number>();
    for (const sd of ['L', 'R']) {
      av.names.forEach((n, i) => {
        if (n.startsWith(`Bip01_${sd}_Finger`) || n === `Bip01_${sd}_Hand`) handB.add(i);
        if (n.startsWith(`Bip01_${sd}_Toe`) || n === `Bip01_${sd}_Foot`) footB.add(i);
      });
      foreB.add(idx(`${sd}_Forearm`)); upperB.add(idx(`${sd}_UpperArm`)); calfB.add(idx(`${sd}_Calf`));
    }
    const v = new THREE.Vector3();
    const B: Record<string, THREE.Vector3> = {};
    for (const sd of ['L', 'R']) { for (const n of ['Hand', 'Forearm', 'UpperArm', 'Calf', 'Foot']) B[`${sd}_${n}`] = this.bindPos(`${sd}_${n}`); B[`${sd}_F1`] = this.bindPos(`${sd}_Finger1`); }
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      let wh = 0, wf = 0, wu = 0, wft = 0, wc = 0;
      for (let c = 0; c < 4; c++) {
        const b = si.getComponent(i, c), w = sw.getComponent(i, c);
        if (handB.has(b)) wh += w; else if (foreB.has(b)) wf += w; else if (upperB.has(b)) wu += w; else if (footB.has(b)) wft += w; else if (calfB.has(b)) wc += w;
      }
      const sd = v.x >= 0 ? 'L' : 'R';
      const hand = B[`${sd}_Hand`], fore = B[`${sd}_Forearm`], up = B[`${sd}_UpperArm`], calf = B[`${sd}_Calf`], foot = B[`${sd}_Foot`];
      const along = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a); return v.clone().sub(a).dot(d) / d.lengthSq(); };
      const tF = along(fore, hand), tU = along(up, fore), tC = along(calf, foot);
      const glove = Math.min(1, wh + (wf > 0.3 && tF > 0.7 ? 1 : 0));
      const boot = Math.min(1, wft + (wc > 0.3 && tC > 0.42 ? 1 : 0));
      const arm = wh + wf + wu > 0.5 ? 1 : 0;
      const armT = wf + wh > wu ? 0.5 + 0.5 * THREE.MathUtils.clamp(tF, 0, 1) : 0.5 * THREE.MathUtils.clamp(tU, 0, 1);
      // the back of the hand (the metacarpals, away from the palm): white on a race glove; carried as armT above 1
      let back = 0;
      if (wh > 0.5) {
        let wHandOnly = 0;
        for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === idx(`${sd}_Hand`)) wHandOnly += sw.getComponent(i, c);
        const sx = v.x >= 0 ? 1 : -1;
        const f1 = B[`${sd}_F1`];
        const fd = f1.clone().sub(hand).normalize();
        const backDir = new THREE.Vector3(sx, 0, 0); backDir.addScaledVector(fd, -backDir.dot(fd)).normalize();
        void wHandOnly;
        back = v.clone().sub(hand).dot(backDir) > 0.003 ? 1 : 0;
      }
      z[i * 4] = glove; z[i * 4 + 1] = boot; z[i * 4 + 2] = arm; z[i * 4 + 3] = arm ? (wh > 0.5 ? 1 + 0.5 * back : Math.min(armT, 0.999)) : 0;
    }
    g.setAttribute('aZone', new THREE.BufferAttribute(z, 4));
  }

  private Qa = new THREE.Quaternion();
  private Qb = new THREE.Quaternion();

  /** rotate `bone` (in world terms) by q, keeping its children's local transforms */
  private rotateWorld(bone: THREE.Bone, q: THREE.Quaternion) {
    const parentQ = (bone.parent as THREE.Object3D).getWorldQuaternion(this.Qa);
    const worldQ = bone.getWorldQuaternion(this.Qb);
    worldQ.premultiply(q);
    bone.quaternion.copy(parentQ.invert().multiply(worldQ));
    bone.updateMatrixWorld(true);
  }
  private setWorldQ(bone: THREE.Bone, q: THREE.Quaternion) {
    const parentQ = (bone.parent as THREE.Object3D).getWorldQuaternion(this.Qa);
    bone.quaternion.copy(parentQ.invert().multiply(q));
    bone.updateMatrixWorld(true);
  }
  private aim(bone: THREE.Bone, child: THREE.Bone, target: THREE.Vector3) {
    const a = bone.getWorldPosition(new THREE.Vector3());
    const c = child.getWorldPosition(new THREE.Vector3());
    const cur = c.sub(a).normalize();
    const want = target.clone().sub(a).normalize();
    this.rotateWorld(bone, new THREE.Quaternion().setFromUnitVectors(cur, want));
  }
  /** two-bone IK: upper → mid → end reaches target, the middle joint bending toward pole */
  private ik(upper: THREE.Bone, mid: THREE.Bone, end: THREE.Bone, target: THREE.Vector3, pole: THREE.Vector3) {
    const a = upper.getWorldPosition(new THREE.Vector3());
    const b = mid.getWorldPosition(new THREE.Vector3());
    const c = end.getWorldPosition(new THREE.Vector3());
    const lab = a.distanceTo(b), lbc = b.distanceTo(c);
    const at = target.clone().sub(a);
    const dist = THREE.MathUtils.clamp(at.length(), Math.abs(lab - lbc) + 1e-3, lab + lbc - 1e-3);
    const dir = at.normalize();
    const cosA = (lab * lab + dist * dist - lbc * lbc) / (2 * lab * dist);
    const pd = pole.clone().sub(a);
    pd.addScaledVector(dir, -pd.dot(dir)).normalize();
    const elbow = a.clone().addScaledVector(dir, lab * cosA).addScaledVector(pd, lab * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
    this.aim(upper, mid, elbow);
    this.aim(mid, end, a.clone().addScaledVector(dir, dist));
  }
  /** curl a finger's three joints by `ang` radians about an axis given in the hand's bind frame */
  private curl(prefix: string, side: 'L' | 'R', angs: number[], axisBind: THREE.Vector3) {
    const names = [`${side}_${prefix}`, `${side}_${prefix}1`, `${side}_${prefix}2`];
    names.forEach((n, j) => {
      const bone = this.byName.get('Bip01_' + n);
      if (!bone) return;
      const i = this.bones.indexOf(bone);
      // the axis in this bone's own bind frame
      const ax = axisBind.clone().applyQuaternion(this.bindWorldQ[i].clone().invert()).normalize();
      bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(ax, angs[j]));
    });
  }


  pose(p: RiderPose) {
    if (!this.mesh || !this.av) return;
    const ck = this.group.parent as THREE.Object3D;
    // reset to the bind pose
    this.bones.forEach((b, i) => { b.position.copy(this.bindLocal[i].p); b.quaternion.copy(this.bindLocal[i].q); b.scale.set(1, 1, 1); });
    this.group.position.set(p.hang * 0.3, 0, 0);
    this.group.updateMatrixWorld(true);
    const P = (x: number, y: number, z: number) => ck.localToWorld(new THREE.Vector3(x, y, z));
    const gq = this.group.getWorldQuaternion(new THREE.Quaternion());
    const D = (v: THREE.Vector3) => v.clone().applyQuaternion(gq);
    const X = D(new THREE.Vector3(1, 0, 0));
    const root = this.b('Pelvis').parent as THREE.Bone; // Bip01
    // the pelvis rolled forward, as it is on a sport bike
    this.rotateWorld(root, new THREE.Quaternion().setFromAxisAngle(X, 0.5 + p.tuck * 0.12));
    // the hips back against the seat's stop
    const hip = this.mesh.worldToLocal(this.b('Pelvis').getWorldPosition(new THREE.Vector3()));
    const seat = this.mesh.worldToLocal(P(p.hang * 0.1, 0.955, -1.0));
    root.position.add(seat.sub(hip));
    root.updateMatrixWorld(true);
    // the back rounds over the tank and brings the head to where the eyes are
    const headAt = P(p.eye.x, p.eye.y - 0.1, p.eye.z - 0.075);
    this.ik(this.b('Spine'), this.b('Spine2'), this.b('Head'), headAt, P(0, 2.2, -1.6));
    this.rotateWorld(this.b('Spine1'), new THREE.Quaternion().setFromAxisAngle(D(new THREE.Vector3(0, 0, 1)), -p.hang * 0.4));
    // the head up, looking down the road, rolled against the lean
    const hi = this.bi('Head');
    const hq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0, p.headRoll, 'YXZ'));
    this.setWorldQ(this.b('Head'), gq.clone().multiply(hq).multiply(this.bindWorldQ[hi]));
    // the camera is the rider's eyes, and from outside the helmet covers the head: fold it away
    // (only the head: the arms hang off the neck in a Biped rig)
    const headPos = this.b('Head').getWorldPosition(new THREE.Vector3());
    this.b('Head').scale.setScalar(0.001);
    this.b('Head').updateMatrixWorld(true);
    // arms to the grips, elbows bent, out and low
    for (const [side, gi, sx] of [['R', 0, -1], ['L', 1, 1]] as const) {
      const g = p.grips[gi];
      const hand = this.b(`${side}_Hand`);
      this.ik(this.b(`${side}_UpperArm`), this.b(`${side}_Forearm`), hand, P(g.x - sx * 0.035, g.y + 0.045, g.z - 0.075), P(sx * 0.9, 0.55, -0.55));
      // the hand over the grip: fingers forward and down round it, the palm on top
      const fDir = new THREE.Vector3(-sx * 0.3, -0.45, 0.84).normalize();
      const palm = new THREE.Vector3(-sx * 0.35, -0.9, -0.3);
      palm.addScaledVector(fDir, -palm.dot(fDir)).normalize();
      if (side === 'R' && p.throttle > 0) { const tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -p.throttle * 0.35); fDir.applyQuaternion(tq); palm.applyQuaternion(tq); }
      // the bind pose (an A-pose): fingers down and out, the palm toward the thigh
      const bindF = this.bindPos(`${side}_Finger1`).sub(this.bindPos(`${side}_Hand`)).normalize();
      const bindP = new THREE.Vector3(-sx, 0, 0); bindP.addScaledVector(bindF, -bindP.dot(bindF)).normalize();
      const mWant = new THREE.Matrix4().makeBasis(fDir, palm, new THREE.Vector3().crossVectors(fDir, palm));
      const mBind = new THREE.Matrix4().makeBasis(bindF, bindP, new THREE.Vector3().crossVectors(bindF, bindP));
      const R = new THREE.Quaternion().setFromRotationMatrix(mWant.multiply(mBind.transpose()));
      this.setWorldQ(hand, gq.clone().multiply(R).multiply(this.bindWorldQ[this.bi(`${side}_Hand`)]));
      // fingers round the grip; two on the brake lever when braking
      const axis = new THREE.Vector3().crossVectors(bindF, bindP).normalize();
      const lever = side === 'R' ? p.brake : 0;
      for (const [f, k] of [['Finger1', 1 - lever], ['Finger2', 1 - lever * 0.8], ['Finger3', 1], ['Finger4', 1]] as const) {
        const a = 0.35 + 0.65 * k;
        this.curl(f, side, [0.75 * a, 1.1 * a, 0.8 * a], axis);
      }
      this.curl('Finger0', side, [0.3, 0.45, 0.35], axis);
      hand.updateMatrixWorld(true);
    }
    // legs: knees forward and in against the tank, the balls of the feet on the pegs, heels up
    for (const [side, sx] of [['R', -1], ['L', 1]] as const) {
      const foot = this.b(`${side}_Foot`);
      this.ik(this.b(`${side}_Thigh`), this.b(`${side}_Calf`), foot, P(sx * 0.205, 0.475, -0.955), P(sx * 0.42, 0.9, 0.6));
      const fq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, -sx * 0.1, 0, 'YXZ'));
      this.setWorldQ(foot, gq.clone().multiply(fq).multiply(this.bindWorldQ[this.bi(`${side}_Foot`)]));
    }
    this.mesh.skeleton.update();
    if (this.helmet) {
      const gqi = gq.clone().invert();
      this.helmet.quaternion.copy(gqi.multiply(gq.clone().multiply(hq)));
      this.helmet.position.copy(this.group.worldToLocal(headPos)).add(new THREE.Vector3(0, 0.085, 0.02).applyQuaternion(this.helmet.quaternion));
    }
  }
}

/** race leathers, boots and gloves drawn over the avatar's own cloth folds (its diffuse luminance and normal map) */
function leathers(av: RbAvatar, col: { value: THREE.Color }) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.25, 0.25, 0.27) });
  m.map = av.map;
  m.normalMap = av.normal;
  m.normalScale.set(1, 1);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCol = col;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aZone; varying vec4 vZone; varying vec3 vBind;')
      // leather over armour is thicker than cloth: push the surface out (not the gloves' fingers)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = aZone; vBind = position;\ntransformed += normalize(objectNormal) * 0.007 * (1.0 - aZone.x * 0.8);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vZone; varying vec3 vBind; uniform vec3 uCol; float suitRough = 0.5;')
      .replace('#include <map_fragment>', `
{
  vec4 tx = texture2D(map, vMapUv);
  float lum = dot(tx.rgb, vec3(0.299, 0.587, 0.114));
  // the cloth's folds, whatever colour the cloth was
  float ref = mix(mix(0.13, 0.45, vZone.x), 0.07, vZone.y);
  float fold = clamp(0.55 + 0.5 * lum / ref, 0.6, 1.25);
  vec3 K = vec3(0.022, 0.023, 0.026), W = vec3(0.78, 0.78, 0.76), C = uCol;
  vec3 p = vBind; float ax = abs(p.x);
  vec3 c = K; float rough = 0.5;
  if (vZone.z > 0.5) {
    // arms: colour off the shoulder, a white band, black forearms with a colour flash
    float t = vZone.w;
    c = mix(C, K, smoothstep(0.30, 0.31, t));
    c = mix(c, W, smoothstep(0.31, 0.32, t) * (1.0 - smoothstep(0.40, 0.41, t)));
    c = mix(c, C, smoothstep(0.62, 0.63, t) * (1.0 - smoothstep(0.70, 0.71, t)) * 0.9);
  } else if (p.y > 0.92) {
    // torso: a colour yoke across the chest and shoulders, a white line under it, black below
    float yoke = 1.3 + 0.1 * ax + 0.05 * step(p.z, 0.0);
    c = mix(K, C, smoothstep(yoke, yoke + 0.006, p.y));
    c = mix(c, W, smoothstep(yoke - 0.035, yoke - 0.029, p.y) * (1.0 - smoothstep(yoke - 0.006, yoke, p.y)));
    // stretch panels down the flanks
    float flank = smoothstep(0.125, 0.135, ax) * (1.0 - smoothstep(yoke - 0.05, yoke - 0.04, p.y));
    c = mix(c, K * 1.6, flank); rough = mix(rough, 0.8, flank);
    // a white panel across the small of the back with a colour bar over it
    float lumbar = step(p.z, -0.01) * (1.0 - smoothstep(0.115, 0.12, ax));
    c = mix(c, W, lumbar * smoothstep(1.0, 1.005, p.y) * (1.0 - smoothstep(1.085, 1.09, p.y)));
    c = mix(c, C, lumbar * smoothstep(1.1, 1.105, p.y) * (1.0 - smoothstep(1.13, 1.135, p.y)));
    // the zip
    c = mix(c, K * 0.6, step(0.0, p.z) * (1.0 - smoothstep(0.004, 0.006, ax)));
  } else {
    // legs: black, a colour panel down the outside of the thigh edged in white, an accordion over the knee
    float outer = smoothstep(0.135, 0.14, ax) * smoothstep(0.52, 0.53, p.y) * (1.0 - smoothstep(0.86, 0.87, p.y));
    float edge = smoothstep(0.122, 0.127, ax) * smoothstep(0.508, 0.513, p.y) * (1.0 - smoothstep(0.872, 0.878, p.y));
    c = mix(c, W, edge); c = mix(c, C, outer);
    float acc = smoothstep(0.50, 0.51, p.y) * (1.0 - smoothstep(0.58, 0.59, p.y)) * step(0.0, p.z) * (1.0 - smoothstep(0.12, 0.13, ax));
    c = mix(c, K * (0.9 + 0.9 * step(0.5, fract(p.y * 110.0))), acc); rough = mix(rough, 0.75, acc);
  }
  // boots: black, a white instep and a colour band at the top
  vec3 boot = K * 1.2;
  boot = mix(boot, W, smoothstep(0.285, 0.29, p.y) * (1.0 - smoothstep(0.315, 0.32, p.y)));
  boot = mix(boot, C, smoothstep(0.05, 0.055, ax - 0.09) * smoothstep(0.1, 0.105, p.y) * (1.0 - smoothstep(0.27, 0.275, p.y)) * step(p.z, 0.03));
  c = mix(c, boot, vZone.y); rough = mix(rough, 0.38, vZone.y);
  // gloves: black palms and fingers, white over the back of the hand, a colour cuff
  // gloves: black leather fingers and palm, white over the back of the hand, a white gauntlet with a colour band
  vec3 glove = K * 1.5;
  glove = mix(glove, W, smoothstep(1.2, 1.3, vZone.w));
  float gaunt = 1.0 - smoothstep(0.995, 1.0, vZone.w);
  glove = mix(glove, W, gaunt);
  glove = mix(glove, C, gaunt * smoothstep(0.9, 0.905, vZone.w) * (1.0 - smoothstep(0.94, 0.945, vZone.w)));
  glove = mix(glove, K, gaunt * (1.0 - smoothstep(0.865, 0.87, vZone.w)));
  c = mix(c, glove, vZone.x); rough = mix(rough, 0.45, vZone.x);
  diffuseColor.rgb = c * fold;
  suitRough = rough;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = suitRough;')
      .replace('#include <normal_fragment_maps>', `
{
  vec3 t = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
  vec3 mapN = vec3(t.xy, sqrt(max(0.0, 1.0 - dot(t.xy, t.xy))));
  mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);
}`);
  };
  return m;
}

/** the helmet's paint, in (u round the head with the front at 0.5, v up) */
function helmetLivery(color: string) {
  return canvasTex(1024, 512, (c) => {
    c.fillStyle = '#f1f1ef'; c.fillRect(0, 0, 1024, 512);
    // a centre stripe over the crown, flashes sweeping back along the sides
    c.fillStyle = color; c.fillRect(472, 0, 80, 512); c.fillRect(0, 0, 40, 512); c.fillRect(984, 0, 40, 512);
    for (const s of [-1, 1]) {
      c.beginPath();
      const x0 = 512 + s * 90;
      c.moveTo(x0, 330); c.bezierCurveTo(x0 + s * 120, 300, x0 + s * 260, 230, x0 + s * 400, 250);
      c.lineTo(x0 + s * 400, 330); c.bezierCurveTo(x0 + s * 260, 320, x0 + s * 120, 380, x0, 400); c.closePath(); c.fill();
    }
    c.fillStyle = '#0d0e10'; c.fillRect(464, 0, 8, 512); c.fillRect(552, 0, 8, 512);
    c.fillRect(0, 470, 1024, 42);
  }, true);
}

/** a full-face race helmet: shell with a chin bar, an eye port with a tinted visor, vents, a spoiler, a neck roll */
export function buildHelmet(color: string) {
  const g = new THREE.Group();
  const shape = (x: number, y: number, z: number): [number, number, number] => {
    // from a unit sphere: longer front to back, a flat-ish base, the chin bar pushed forward, the back swept
    let X = x * 0.128, Y = y * 0.142, Z = z * 0.152;
    if (z > 0 && y < 0.05) Z += 0.022 * Math.min(1, (0.05 - y) / 0.5) * z;     // chin bar
    if (z < 0 && y > -0.3) Z -= 0.014 * (1 - Math.abs(y)) * -z;                // swept back
    if (y < -0.72) Y = -0.72 * 0.142 + (y + 0.72) * 0.142 * 0.25;              // cut flat at the neck
    return [X, Y, Z];
  };
  const shellG = new THREE.SphereGeometry(1, 64, 48);
  {
    const p = shellG.getAttribute('position'), uv = shellG.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const [X, Y, Z] = shape(x, y, z);
      p.setXYZ(i, X, Y, Z);
      uv.setXY(i, Math.atan2(x, z) / (Math.PI * 2) + 0.5, y * 0.5 + 0.5);
    }
    shellG.computeVertexNormals();
  }
  const shell = new THREE.MeshPhysicalMaterial({ map: helmetLivery(color), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 });
  g.userData.shell = shell;
  g.add(new THREE.Mesh(shellG, shell));
  // the eye port: a band across the front, the visor a touch proud of the shell with a dark gasket round it
  const band = (grow: number, y0: number, y1: number, half: number) => {
    const N = 40, M = 10, pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const a = -half + (2 * half * i) / N;
      // narrower toward the sides, as a real aperture is
      const k = Math.cos((a / half) * Math.PI * 0.5);
      const yy = (y0 + y1) / 2 + (j / M - 0.5) * (y1 - y0) * (0.55 + 0.45 * k);
      const r = Math.sqrt(Math.max(0, 1 - yy * yy));
      const [X, Y, Z] = shape(Math.sin(a) * r, yy, Math.cos(a) * r);
      const n = new THREE.Vector3(X, Y * 0.8, Z).normalize();
      pos.push(X + n.x * grow, Y + n.y * grow, Z + n.z * grow);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals();
    return bg;
  };
  g.add(new THREE.Mesh(band(0.0025, -0.12, 0.4, 1.32), new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.7, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(band(0.005, -0.07, 0.36, 1.24), new THREE.MeshPhysicalMaterial({ color: 0x0b0d12, metalness: 0.7, roughness: 0.04, clearcoat: 1, iridescence: 0.7, iridescenceIOR: 1.7, iridescenceThicknessRange: [200, 500], side: THREE.DoubleSide })));
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.6 });
  // visor pivots, chin and crown vents, the rear spoiler, the base trim and a neck roll
  for (const sx of [-1, 1]) {
    const piv = new THREE.CylinderGeometry(0.014, 0.014, 0.006, 16); piv.rotateZ(Math.PI / 2); piv.translate(sx * 0.126, 0.02, 0.028);
    g.add(new THREE.Mesh(piv, dark));
    const cv = rbox(0.03, 0.01, 0.012, 0.004); cv.rotateY(sx * 0.5); cv.translate(sx * 0.045, -0.068, 0.158);
    g.add(new THREE.Mesh(cv, dark));
    const tv = rbox(0.016, 0.008, 0.04, 0.003); tv.rotateX(-0.5); tv.translate(sx * 0.04, 0.128, 0.06);
    g.add(new THREE.Mesh(tv, dark));
  }
  const sp = rbox(0.15, 0.012, 0.075, 0.006); sp.rotateX(0.32); sp.translate(0, 0.07, -0.158);
  g.add(new THREE.Mesh(sp, dark));
  const fin = rbox(0.008, 0.03, 0.11, 0.003); fin.rotateX(0.5); fin.translate(0, 0.1, -0.125);
  g.add(new THREE.Mesh(fin, dark));
  const trim = new THREE.TorusGeometry(0.098, 0.012, 10, 40); trim.rotateX(Math.PI / 2); trim.scale(1.05, 1, 1.22); trim.translate(0, -0.105, 0.004);
  g.add(new THREE.Mesh(trim, dark));
  const neck = new THREE.CylinderGeometry(0.066, 0.075, 0.11, 24); neck.translate(0, -0.15, -0.02);
  g.add(new THREE.Mesh(neck, new THREE.MeshStandardMaterial({ color: 0x101011, roughness: 0.9 })));
  g.traverse((o) => { (o as THREE.Mesh).frustumCulled = false; });
  return g;
}
