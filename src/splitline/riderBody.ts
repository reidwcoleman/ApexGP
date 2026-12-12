import * as THREE from 'three';
import { loadAvatar, type RbAvatar } from '../people/rocketbox';

/**
 * The rider: a Microsoft Rocketbox avatar (MIT, public/models/rocketbox) in one-piece race leathers and
 * gloves, posed on the bike every frame. The body sits on the seat tucked over the tank; the arms reach
 * the grips by two-bone IK (they follow the bars as they steer); the hands turn palm-down round the
 * grips and the fingers curl over them; the legs reach the pegs with the knees against the tank. The head
 * is folded away (the camera is the rider's eyes).
 *
 * Everything is in the cockpit's frame (Kiln's: +z forward, y up, origin on the ground under the
 * steering head).
 */

const AVATAR = 'Sports_Male_01';

export interface RiderPose {
  /** grips' centres (cockpit frame), right then left, already moved by the steering */
  grips: [THREE.Vector3, THREE.Vector3];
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
  private bones: THREE.Bone[] = [];
  private byName = new Map<string, THREE.Bone>();
  private av: RbAvatar | null = null;
  private bindLocal: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  private bindWorldQ: THREE.Quaternion[] = [];
  /** a helmet that follows the head bone (the head itself stays folded away) */
  helmet: THREE.Object3D | null = null;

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
    const mat = leathers(av);
    const mesh = new THREE.SkinnedMesh(av.skin, mat);
    mesh.frustumCulled = false;
    const roots = bones.filter((b, i) => av.parents[i] < 0);
    for (const r of roots) mesh.add(r);
    mesh.bind(new THREE.Skeleton(bones, av.boneInverses.map((m) => m.clone())), new THREE.Matrix4());
    this.mesh = mesh;
    this.group.add(mesh);
  }

  private b(n: string) { return this.byName.get('Bip01_' + n)!; }

  private bindPos(n: string) { return new THREE.Vector3().setFromMatrixPosition(this.av!.bindW[this.av!.names.indexOf('Bip01_' + n)]); }

  /** per vertex: (glove, knuckle armour, white panel, blue accent), from the skin weights and the bind pose */
  private paintZones(av: RbAvatar) {
    const g = av.skin;
    const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    const z = new Float32Array(pos.count * 4);
    const idx = (n: string) => av.names.indexOf('Bip01_' + n);
    const handB = new Set<number>(), foreB = new Set<number>(), upperB = new Set<number>(), clavB = new Set<number>();
    for (const sd of ['L', 'R']) {
      av.names.forEach((n, i) => { if (n.startsWith(`Bip01_${sd}_Finger`) || n === `Bip01_${sd}_Hand`) handB.add(i); });
      foreB.add(idx(`${sd}_Forearm`)); upperB.add(idx(`${sd}_UpperArm`)); clavB.add(idx(`${sd}_Clavicle`));
    }
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      let wh = 0, wf = 0, wu = 0, wc = 0;
      for (let c = 0; c < 4; c++) {
        const b = si.getComponent(i, c), w = sw.getComponent(i, c);
        if (handB.has(b)) wh += w; else if (foreB.has(b)) wf += w; else if (upperB.has(b)) wu += w; else if (clavB.has(b)) wc += w;
      }
      const sd = v.x >= 0 ? 'L' : 'R', sx = v.x >= 0 ? 1 : -1;
      const hand = this.bindPos(`${sd}_Hand`), fore = this.bindPos(`${sd}_Forearm`), up = this.bindPos(`${sd}_UpperArm`), f1 = this.bindPos(`${sd}_Finger1`);
      // along the forearm (0 elbow .. 1 wrist): the gauntlet covers the last third
      const fa = hand.clone().sub(fore);
      const t = v.clone().sub(fore).dot(fa) / fa.lengthSq();
      const glove = Math.min(1, wh + (wf > 0.3 && t > 0.7 ? 1 : 0));
      // the back of the hand (away from the palm, which faces the body in the bind pose) over the knuckles
      const palmN = new THREE.Vector3(-sx, 0, 0);
      const fd = f1.clone().sub(hand).normalize();
      palmN.addScaledVector(fd, -palmN.dot(fd)).normalize();
      const rel = v.clone().sub(hand);
      const along = rel.dot(fd);
      const knuckle = wh > 0.5 && rel.dot(palmN) < -0.012 && along > 0.03 && along < 0.085 ? 1 : 0;
      const cuff = wf > 0.3 && t > 0.7 && t < 0.8 ? 1 : 0;
      // the outside of the arm (up and out in the A-pose) carries a white stripe
      const armDir = (wf > wu ? hand.clone().sub(fore) : fore.clone().sub(up)).normalize();
      const base = wf > wu ? fore : up;
      const out = new THREE.Vector3(sx * 0.7, 0.7, 0); out.addScaledVector(armDir, -out.dot(armDir)).normalize();
      const radial = v.clone().sub(base); radial.addScaledVector(armDir, -radial.dot(armDir));
      const stripe = (wf + wu) > 0.5 && glove < 0.5 && radial.normalize().dot(out) > 0.93 ? 1 : 0;
      const shoulder = (wc + wu) > 0.5 && v.y > 1.47 && Math.abs(v.x) > 0.13 && glove < 0.5 ? 1 : 0;
      z[i * 4] = glove; z[i * 4 + 1] = Math.max(knuckle, cuff); z[i * 4 + 2] = shoulder; z[i * 4 + 3] = stripe;
    }
    g.setAttribute('aZone', new THREE.BufferAttribute(z, 4));
  }

  private V = new THREE.Vector3();
  private W = new THREE.Vector3();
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
    if (!this.mesh) return;
    const ck = this.group.parent as THREE.Object3D;
    // reset to the bind pose
    this.bones.forEach((b, i) => { b.position.copy(this.bindLocal[i].p); b.quaternion.copy(this.bindLocal[i].q); b.scale.set(1, 1, 1); });
    this.group.position.set(p.hang * 0.3, 0, 0);
    this.group.updateMatrixWorld(true);
    const P = (x: number, y: number, z: number) => ck.localToWorld(new THREE.Vector3(x, y, z));
    const gq = this.group.getWorldQuaternion(new THREE.Quaternion());
    const D = (v: THREE.Vector3) => v.clone().applyQuaternion(gq);
    const root = this.b('Pelvis').parent as THREE.Bone; // Bip01
    // the hips on the seat
    const hip = this.mesh.worldToLocal(this.b('Pelvis').getWorldPosition(new THREE.Vector3()));
    const seat = this.mesh.worldToLocal(P(p.hang * 0.12, 0.9, -0.93));
    root.position.add(seat.sub(hip));
    root.updateMatrixWorld(true);
    // bend forward over the tank: aim the spine so the base of the neck sits just under and behind the eyes
    const X = D(new THREE.Vector3(1, 0, 0));
    this.aim(this.b('Spine'), this.b('Neck'), P(p.hang * 0.25, 1.05 - p.tuck * 0.05, -0.62 + p.tuck * 0.03));
    // a rounded back: a little more curl up top, the head up
    this.rotateWorld(this.b('Spine2'), new THREE.Quaternion().setFromAxisAngle(X, 0.12));
    this.rotateWorld(this.b('Neck'), new THREE.Quaternion().setFromAxisAngle(X, -0.5));
    this.rotateWorld(this.b('Spine1'), new THREE.Quaternion().setFromAxisAngle(D(new THREE.Vector3(0, 0, 1)), -p.hang * 0.4));
    // the head is the camera: fold it away (only the head: the arms hang off the neck in a Biped rig)
    this.b('Head').scale.setScalar(0.001);
    this.b('Head').updateMatrixWorld(true);
    // arms to the grips, elbows out and down
    for (const [side, gi, sx] of [['R', 0, -1], ['L', 1, 1]] as const) {
      const g = p.grips[gi];
      const wrist = P(g.x - sx * 0.035, g.y + 0.045, g.z - 0.075);
      const pole = P(sx * 0.7, 0.5, -0.4);
      this.ik(this.b(`${side}_UpperArm`), this.b(`${side}_Forearm`), this.b(`${side}_Hand`), wrist, pole);
      // the hand: fingers forward and down over the grip, palm down and in (bind T-pose: fingers along
      // ±x, palm down)
      const hand = this.b(`${side}_Hand`);
      const hi = this.bones.indexOf(hand);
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
      this.setWorldQ(hand, gq.clone().multiply(R).multiply(this.bindWorldQ[hi]));
      // fingers round the grip; two on the brake lever when braking
      const axis = new THREE.Vector3().crossVectors(bindF, bindP).normalize();
      const lever = side === 'R' ? p.brake : 0;
      for (const [f, k] of [['Finger1', 1 - lever], ['Finger2', 1 - lever * 0.8], ['Finger3', 1], ['Finger4', 1]] as const) {
        const a = 1.1 * k + 0.25 * (1 - k);
        this.curl(f, side, [a * 0.75, a * 1.1, a * 0.8], axis);
      }
      this.curl('Finger0', side, [0.3, 0.45, 0.35], axis);
      hand.updateMatrixWorld(true);
    }
    // legs: feet on the pegs, knees forward and in against the tank
    for (const [side, sx] of [['R', -1], ['L', 1]] as const) {
      this.ik(this.b(`${side}_Thigh`), this.b(`${side}_Calf`), this.b(`${side}_Foot`), P(sx * 0.215, 0.39, -0.87), P(sx * 0.27, 0.75, 0.35));
    }
    this.mesh.skeleton.update();
    if (this.helmet && this.av) {
      const hi = this.av.names.indexOf('Bip01_Head');
      const head = this.b('Head');
      const gqi = this.group.getWorldQuaternion(new THREE.Quaternion()).invert();
      const qRel = gqi.multiply(head.getWorldQuaternion(new THREE.Quaternion())).multiply(this.bindWorldQ[hi].clone().invert());
      const hp = this.group.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
      this.helmet.quaternion.copy(qRel);
      this.helmet.position.copy(hp).add(new THREE.Vector3(0, 0.085, 0.025).applyQuaternion(qRel));
    }
  }
}

/** one-piece leathers (black with white panels) and white gloves with dark knuckle armour, over the
 *  avatar's own folds (its diffuse luminance + normal map) */
function leathers(av: RbAvatar) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4, sheen: 0.15, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.2, 0.2, 0.22) });
  m.map = av.map;
  m.normalMap = av.normal;
  m.normalScale.set(1, 1);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aZone; varying vec4 vZone;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = aZone;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vZone;')
      .replace('#include <map_fragment>', `
{
  vec4 tx = texture2D(map, vMapUv);
  float lum = dot(tx.rgb, vec3(0.299, 0.587, 0.114));
  float fold = clamp(0.62 + lum * 1.1, 0.65, 1.2);
  vec3 c = vec3(0.03, 0.031, 0.034);                                   // black leather
  c = mix(c, vec3(0.8, 0.8, 0.79), vZone.z);                           // white panels
  c = mix(c, vec3(0.04, 0.13, 0.42), vZone.w);                         // a blue stripe down the arms
  vec3 gl = mix(vec3(0.84, 0.84, 0.82), vec3(0.04, 0.04, 0.045), vZone.y); // white gloves, black armour + cuff
  c = mix(c, gl, vZone.x);
  diffuseColor.rgb = c * fold;
}`)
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
