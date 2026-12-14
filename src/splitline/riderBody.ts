import * as THREE from 'three';
import { fuse } from './geo';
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
  /** seen through the rider's own eyes (the head is folded out of the camera's way) */
  pov?: boolean;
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
    this.bindArmour();
    this.helmet = buildHelmet('#1f5fa8');
    fuse(this.helmet, []);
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
    // (a mesh waits here: bindArmour() makes one skinned mesh per material of them all)
    if ((mesh as THREE.Mesh).isMesh && !Array.isArray((mesh as THREE.Mesh).material)) { this.rigid.push({ bone: this.bi(bone), mesh: mesh as THREE.Mesh }); return; }
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(this.av!.boneInverses[this.bi(bone)]);
    (mesh as THREE.Mesh).frustumCulled = false;
    this.b(bone).add(mesh);
  }

  /** how bloodied the suit is, 0..1 (a crash raises it) */
  blood = bloodU;
  private sprawl: number[] = [];
  /**
   * Thrown from the bike: no rider any more, a body. The limbs flail while it is in the air and tumbling
   * (k 1) and go slack as it comes to rest (k 0), each ending where this crash happened to leave it.
   */
  ragdoll(t: number, k: number, fresh = false) {
    if (!this.mesh || !this.av) return;
    if (fresh || !this.sprawl.length) this.sprawl = Array.from({ length: 16 }, () => Math.random() * 2 - 1);
    const sp = this.sprawl, q = new THREE.Quaternion(), e = new THREE.Euler();
    this.bones.forEach((b, i) => { b.position.copy(this.bindLocal[i].p); b.quaternion.copy(this.bindLocal[i].q); b.scale.set(1, 1, 1); });
    this.b('Head').scale.setScalar(0.45);
    const turn = (name: string, x: number, y: number, z: number) => { const i = this.bi(name); if (i >= 0) this.bones[i].quaternion.multiply(q.setFromEuler(e.set(x, y, z))); };
    const w = (f: number, ph: number) => Math.sin(t * f + ph) * k;
    let n = 0;
    for (const [side, ph] of [['L', 0], ['R', 2.3]] as const) {
      turn(`${side}_UpperArm`, 0.5 * sp[n++] + 0.9 * w(7.1, ph), 0.6 * sp[n++] + 0.8 * w(5.3, ph + 1), 0.5 * sp[n++] + 1.0 * w(6.2, ph + 2));
      turn(`${side}_Forearm`, 0, 0, -(0.35 + 0.3 * sp[n++] + 0.6 * Math.abs(w(8.3, ph))));
      turn(`${side}_Thigh`, 0.25 * sp[n++] + 0.5 * w(4.7, ph + 3), 0.3 * sp[n++] + 0.4 * w(5.9, ph), 0.35 * sp[n++] + 0.7 * w(6.6, ph + 1.5));
      turn(`${side}_Calf`, 0, 0, -(0.3 + 0.3 * Math.abs(sp[n++]) + 0.7 * Math.abs(w(7.4, ph + 0.7))));
    }
    turn('Spine', 0.2 * w(4.1, 0.4), 0.15 * w(5.2, 1.1), 0.25 * w(3.7, 2));
    turn('Spine2', 0.2 * w(5.1, 1.4), 0.2 * w(4.3, 0.2), 0.2 * w(6.3, 0.9));
    turn('Neck', 0.25 * w(6.8, 0.3), 0.3 * w(5.6, 1.8), 0.25 * w(7.7, 2.6));
    this.mesh.updateMatrixWorld(true);
    this.mesh.skeleton.update();
    if (this.helmet) {
      const head = this.b('Head');
      const gq = this.group.getWorldQuaternion(new THREE.Quaternion());
      const hw = head.getWorldQuaternion(new THREE.Quaternion()).multiply(this.bindWorldQ[this.bi('Head')].clone().invert());
      this.helmet.visible = true;
      this.helmet.quaternion.copy(gq.invert().multiply(hw));
      this.helmet.position.copy(this.group.worldToLocal(head.getWorldPosition(new THREE.Vector3()))).add(new THREE.Vector3(0, 0.085, 0.02).applyQuaternion(this.helmet.quaternion));
    }
  }
  /** where the hips are, in the world (the point a thrown body turns about) */
  hips(out: THREE.Vector3) { this.group.updateMatrixWorld(true); return this.b('Pelvis').getWorldPosition(out); }
  private rigid: { bone: number; mesh: THREE.Mesh }[] = [];
  /**
   * The rigid pieces as skinned meshes, one per material, each vertex tied wholly to its piece's bone.
   * Sixty small meshes hung on bones were sixty draw calls; these are five, and they move the same.
   */
  private bindArmour() {
    const sets = new Map<string, { mat: THREE.Material; items: { bone: number; mesh: THREE.Mesh }[] }>();
    for (const it of this.rigid) {
      const m = it.mesh.material as THREE.MeshPhysicalMaterial;
      const key = [m.type, m.color.getHexString(), m.roughness, m.metalness, m.side, m.clearcoat ?? 0, m.clearcoatRoughness ?? 0].join('|');
      let st = sets.get(key);
      if (!st) sets.set(key, (st = { mat: m, items: [] }));
      else if (this.painted.includes(m) && st.mat !== m) this.painted.push(st.mat as THREE.MeshPhysicalMaterial);
      st.items.push(it);
    }
    for (const st of sets.values()) {
      let nv = 0, ni = 0;
      for (const { mesh } of st.items) { const g = mesh.geometry; if (!g.getAttribute('normal')) g.computeVertexNormals(); nv += g.getAttribute('position').count; ni += g.index ? g.index.count : g.getAttribute('position').count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0;
      for (const { bone, mesh } of st.items) {
        const g = mesh.geometry, gp = g.getAttribute('position'), gn = g.getAttribute('normal'), n = gp.count;
        for (let i = 0; i < n; i++) {
          const o = (vo + i) * 3;
          pos[o] = gp.getX(i); pos[o + 1] = gp.getY(i); pos[o + 2] = gp.getZ(i);
          nor[o] = gn.getX(i); nor[o + 1] = gn.getY(i); nor[o + 2] = gn.getZ(i);
          si[(vo + i) * 4] = bone; sw[(vo + i) * 4] = 1;
        }
        const gi = g.index, cnt = gi ? gi.count : n;
        for (let i = 0; i < cnt; i++) idx[io + i] = vo + (gi ? gi.getX(i) : i);
        vo += n; io += cnt;
        g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const sm = new THREE.SkinnedMesh(geo, st.mat);
      sm.frustumCulled = false;
      sm.bind(this.mesh!.skeleton, new THREE.Matrix4());
      this.group.add(sm);
    }
    this.rigid.length = 0;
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
      // each finger armoured over its first two joints, and the gauntlet: a flared cuff over the sleeve with its strap
      {
        const k1 = this.bindPos(`${side}_Finger1`), k4 = this.bindPos(`${side}_Finger4`);
        const across = k4.clone().sub(k1).normalize();
        const fd0 = k1.clone().add(k4).multiplyScalar(0.5).sub(ha).normalize();
        const backDir = new THREE.Vector3(sx, 0, 0); backDir.addScaledVector(fd0, -backDir.dot(fd0)); backDir.addScaledVector(across, -backDir.dot(across)).normalize();
        for (let f = 1; f <= 4; f++) for (const [b0, b1, wd] of [[`${side}_Finger${f}`, `${side}_Finger${f}1`, 0.0165], [`${side}_Finger${f}1`, `${side}_Finger${f}2`, 0.0145]] as const) {
          if (!this.byName.has('Bip01_' + b1)) continue;
          const a = this.bindPos(b0), b = this.bindPos(b1), d = b.clone().sub(a), len = d.length(); d.normalize();
          const sd = new THREE.Vector3().crossVectors(backDir, d).normalize(), up = new THREE.Vector3().crossVectors(d, sd).normalize();
          const g = rbox(wd, len * 0.62, 0.007, 0.003);
          g.applyMatrix4(new THREE.Matrix4().makeBasis(sd, d, up));
          const c = a.clone().addScaledVector(d, len * 0.52).addScaledVector(up, 0.0105);
          g.translate(c.x, c.y, c.z);
          this.fix(b0, new THREE.Mesh(g, f === 1 || f === 2 ? black : paint));
        }
        const wd = fo.clone().sub(ha).normalize();
        const qc = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), wd);
        const leather = new THREE.MeshStandardMaterial({ color: 0xe7e7e3, roughness: 0.55, side: THREE.DoubleSide });
        const cuff = new THREE.CylinderGeometry(0.056, 0.043, 0.085, 22, 1, true); cuff.applyQuaternion(qc);
        const cc = ha.clone().addScaledVector(wd, 0.07); cuff.translate(cc.x, cc.y, cc.z);
        this.fix(`${side}_Forearm`, new THREE.Mesh(cuff, leather));
        const band = new THREE.CylinderGeometry(0.0585, 0.0555, 0.016, 22, 1, true); band.applyQuaternion(qc);
        const bc = ha.clone().addScaledVector(wd, 0.103); band.translate(bc.x, bc.y, bc.z);
        this.fix(`${side}_Forearm`, new THREE.Mesh(band, paint));
        const strap = new THREE.CylinderGeometry(0.0445, 0.043, 0.016, 22, 1, true); strap.applyQuaternion(qc);
        const sc = ha.clone().addScaledVector(wd, 0.03); strap.translate(sc.x, sc.y, sc.z);
        this.fix(`${side}_Forearm`, new THREE.Mesh(strap, black));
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
    // (the avatar's arms are short for a grown rider: 8 % on the upper arm and the forearm)
    for (const sd of ['L', 'R']) { this.b(`${sd}_Forearm`).position.multiplyScalar(1.08); this.b(`${sd}_Hand`).position.multiplyScalar(1.08); }
    this.group.position.set(p.hang * 0.3, 0, 0);
    this.group.updateMatrixWorld(true);
    const P = (x: number, y: number, z: number) => ck.localToWorld(new THREE.Vector3(x, y, z));
    const gq = this.group.getWorldQuaternion(new THREE.Quaternion());
    const D = (v: THREE.Vector3) => v.clone().applyQuaternion(gq);
    const X = D(new THREE.Vector3(1, 0, 0));
    const root = this.b('Pelvis').parent as THREE.Bone; // Bip01
    // the pelvis rolled forward, as it is on a sport bike
    this.rotateWorld(root, new THREE.Quaternion().setFromAxisAngle(X, 0.28 + p.tuck * 0.12));
    // the hips back against the seat's stop
    const hip = this.mesh.worldToLocal(this.b('Pelvis').getWorldPosition(new THREE.Vector3()));
    const seat = this.mesh.worldToLocal(P(p.hang * 0.1, 0.93, -1.18));
    root.position.add(seat.sub(hip));
    root.updateMatrixWorld(true);
    // the back rounds over the tank and brings the head to where the eyes are
    // (the spine carries the base of the neck to a point under and behind the skull, and the neck reaches
    // up and forward from there: the shoulders then sit under the jaw, where a rider leaning on the bars
    // has them. Bending the whole spine to the head instead humped the shoulders up behind the helmet and
    // left the arms 17 cm short of the grips.)
    const headAt = P(p.eye.x, p.eye.y - 0.1, p.eye.z - 0.075);
    const neckL = this.bindPos('Head').distanceTo(this.bindPos('Neck'));
    const nd = new THREE.Vector3(0, -0.82, -0.57).multiplyScalar(neckL);
    const neckAt = P(p.eye.x * 0.7, p.eye.y - 0.1 + nd.y, p.eye.z - 0.075 + nd.z);
    // (the back rounds evenly through its three joints, as far as it takes to bring the neck in to that
    // distance, and the whole of it then swings to the point: one joint taking all the bend creased the suit)
    {
      const sp = [this.b('Spine'), this.b('Spine1'), this.b('Spine2')], neck = this.b('Neck');
      const q0 = sp.map((b) => b.quaternion.clone());
      const base = sp[0].getWorldPosition(new THREE.Vector3());
      const want = neckAt.distanceTo(base);
      const q = new THREE.Quaternion(), np = new THREE.Vector3();
      const curl = (a: number) => {
        q.setFromAxisAngle(X, a);
        sp.forEach((b, i) => b.quaternion.copy(q0[i]));
        sp[0].updateMatrixWorld(true);
        for (const b of sp) this.rotateWorld(b, q);
        return neck.getWorldPosition(np).distanceTo(base);
      };
      // (only a third of the curl that would bring the neck exactly there: the rest of the difference, a few
      // centimetres, the neck takes. The full curl stood the shoulder blades up above the collar like a box.)
      if (curl(0) > want) { let lo = 0, hi = 0.7; for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (curl(m) > want) lo = m; else hi = m; } curl(((lo + hi) / 2) * 0.35); }
      this.aim(sp[0], neck, neckAt);
    }
    this.aim(this.b('Neck'), this.b('Head'), headAt);
    this.rotateWorld(this.b('Spine1'), new THREE.Quaternion().setFromAxisAngle(D(new THREE.Vector3(0, 0, 1)), -p.hang * 0.4));
    // the head up, looking down the road, rolled against the lean
    const hi = this.bi('Head');
    const hq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0, p.headRoll, 'YXZ'));
    this.setWorldQ(this.b('Head'), gq.clone().multiply(hq).multiply(this.bindWorldQ[hi]));
    // the camera is the rider's eyes, and from outside the helmet covers the head: fold it away
    // (only the head: the arms hang off the neck in a Biped rig)
    const headPos = this.b('Head').getWorldPosition(new THREE.Vector3());
    // (from the saddle it is folded right away; seen from outside it only shrinks to sit inside the shell: folded
    // to a point it dragged the collar up into a tent of shards behind the helmet)
    this.b('Head').scale.setScalar(p.pov ? 0.001 : 0.45);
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

const bloodU = { value: 0 };
/** race leathers, boots and gloves drawn over the avatar's own cloth folds (its diffuse luminance and normal map) */
function leathers(av: RbAvatar, col: { value: THREE.Color }) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.25, 0.25, 0.27) });
  m.map = av.map;
  m.normalMap = av.normal;
  m.normalScale.set(1, 1);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCol = col; sh.uniforms.uBlood = bloodU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aZone; varying vec4 vZone; varying vec3 vBind;')
      // leather over armour is thicker than cloth: push the surface out (not the gloves' fingers)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = aZone; vBind = position;\ntransformed += normalize(objectNormal) * 0.007 * (1.0 - aZone.x * 0.8);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vZone; varying vec3 vBind; uniform vec3 uCol; uniform float uBlood; float suitRough = 0.5; float bh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); } float bn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(bh3(i), bh3(i+vec3(1,0,0)), f.x), mix(bh3(i+vec3(0,1,0)), bh3(i+vec3(1,1,0)), f.x), f.y), mix(mix(bh3(i+vec3(0,0,1)), bh3(i+vec3(1,0,1)), f.x), mix(bh3(i+vec3(0,1,1)), bh3(i+vec3(1,1,1)), f.x), f.y), f.z); }')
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
  // blood after a crash: soaking through in patches that spread with every time the body meets the road
  if (uBlood > 0.0) {
    float bn = bn3(vBind * 9.0) * 0.65 + bn3(vBind * 31.0 + 4.0) * 0.35;
    float wet = smoothstep(1.02 - uBlood * 0.8, 1.1 - uBlood * 0.8, bn + 0.12);
    c = mix(c, vec3(0.17, 0.006, 0.006), wet * 0.93);
    rough = mix(rough, 0.22, wet);
  }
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
  const W = 2048, H = 1024;
  return canvasTex(W, H, (c) => {
    const X = (u: number) => u * W, Y = (v: number) => (1 - v) * H;
    c.fillStyle = '#f3f3f0'; c.fillRect(0, 0, W, H);
    // the lower shell in satin black, its edge rising from the chin to a point at the back
    const low = (s: number) => { c.beginPath(); c.moveTo(X(0.5), Y(0)); c.lineTo(X(0.5), Y(0.2)); c.bezierCurveTo(X(0.5 + s * 0.14), Y(0.2), X(0.5 + s * 0.3), Y(0.3), X(0.5 + s * 0.5), Y(0.47)); c.lineTo(X(0.5 + s * 0.5), Y(0)); c.closePath(); };
    for (const s of [-1, 1]) { low(s); c.fillStyle = '#101113'; c.fill(); }
    // a blade of the bike's colour sweeping back from each cheek over the ear, a thin line shadowing it
    for (const s of [-1, 1]) {
      const x = (u: number) => X(0.5 + s * u);
      c.beginPath(); c.moveTo(x(0.06), Y(0.3)); c.bezierCurveTo(x(0.16), Y(0.36), x(0.3), Y(0.5), x(0.5), Y(0.62)); c.lineTo(x(0.5), Y(0.47)); c.bezierCurveTo(x(0.3), Y(0.3), x(0.14), Y(0.2), x(0.0), Y(0.2)); c.closePath();
      c.fillStyle = color; c.fill();
      c.strokeStyle = '#d8b04a'; c.lineWidth = 6; c.beginPath(); c.moveTo(x(0.09), Y(0.345)); c.bezierCurveTo(x(0.19), Y(0.4), x(0.32), Y(0.54), x(0.5), Y(0.655)); c.stroke();
      c.strokeStyle = '#101113'; c.lineWidth = 10; c.beginPath(); c.moveTo(x(0.12), Y(0.39)); c.bezierCurveTo(x(0.22), Y(0.45), x(0.34), Y(0.59), x(0.5), Y(0.7)); c.stroke();
      // a second, slimmer blade high on the crown
      c.beginPath(); c.moveTo(x(0.05), Y(0.78)); c.bezierCurveTo(x(0.18), Y(0.8), x(0.34), Y(0.82), x(0.5), Y(0.86)); c.lineTo(x(0.5), Y(0.79)); c.bezierCurveTo(x(0.34), Y(0.76), x(0.18), Y(0.75), x(0.05), Y(0.755)); c.closePath();
      c.fillStyle = color; c.fill();
      // the maker's mark on the cheek (our own)
      c.save(); c.translate(x(0.17), Y(0.27)); c.fillStyle = '#f3f3f0'; c.font = 'italic 800 44px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.fillText('SPLITLINE', 0, 0); c.restore();
    }
    // the centre stripe over the crown, black with a keyline each side
    c.fillStyle = '#101113'; c.fillRect(X(0.5) - 34, 0, 68, Y(0.56));
    c.fillStyle = color; c.fillRect(X(0.5) - 46, 0, 8, Y(0.56)); c.fillRect(X(0.5) + 38, 0, 8, Y(0.56));
    c.fillStyle = '#101113'; c.fillRect(0, 0, 34, Y(0.5)); c.fillRect(W - 34, 0, 34, Y(0.5));
    // a small flash on the brow
    c.fillStyle = '#f3f3f0'; c.beginPath(); c.moveTo(X(0.5) - 22, Y(0.74)); c.lineTo(X(0.5), Y(0.71)); c.lineTo(X(0.5) + 22, Y(0.74)); c.lineTo(X(0.5), Y(0.725)); c.closePath(); c.fill();
  }, true);
}

/** a full-face race helmet: shell with a chin bar, an eye port with a tinted visor, vents, a spoiler, a neck roll */
export function buildHelmet(color: string) {
  const g = new THREE.Group();
  const shape = (x: number, y: number, z: number): [number, number, number] => {
    // from a unit sphere: longer front to back, flatter on the sides, the chin bar pushed forward and squared, the
    // back drawn out low for the spoiler, cut flat at the neck
    let X = x * 0.128 * (1 - 0.05 * Math.pow(Math.abs(x), 3)), Y = y * 0.143, Z = z * 0.158;
    if (z > 0 && y < 0.06) Z += 0.03 * Math.min(1, (0.06 - y) / 0.42) * Math.pow(z, 0.8);   // chin bar
    if (z > 0.3 && y > 0.36 && y < 0.6) Z += 0.004;                                          // the brow over the eye port
    if (z < 0 && y > -0.35) Z -= 0.02 * (1 - Math.abs(y - 0.1)) * -z;                        // drawn out behind
    if (y < -0.72) Y = -0.72 * 0.143 + (y + 0.72) * 0.143 * 0.25;                            // cut flat at the neck
    return [X, Y, Z];
  };
  const shellG = new THREE.SphereGeometry(1, 72, 56);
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
  const shell = new THREE.MeshPhysicalMaterial({ map: helmetLivery(color), roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.03 });
  g.userData.shell = shell;
  g.add(new THREE.Mesh(shellG, shell));
  /** a patch of the shell's surface, lifted off it: round the head by `half` each side of `turn` (0 the front), from y0 up to y1 */
  const band = (grow: number, y0: number, y1: number, half: number, turn = 0, pinch = 0.45) => {
    const N = 40, M = 10, pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const a = -half + (2 * half * i) / N;
      // narrower toward the sides, as a real aperture is
      const k = Math.cos((a / half) * Math.PI * 0.5);
      const yy = (y0 + y1) / 2 + (j / M - 0.5) * (y1 - y0) * (1 - pinch + pinch * k);
      const r = Math.sqrt(Math.max(0, 1 - yy * yy));
      const [X, Y, Z] = shape(Math.sin(a + turn) * r, yy, Math.cos(a + turn) * r);
      const n = new THREE.Vector3(X, Y * 0.8, Z).normalize();
      pos.push(X + n.x * grow, Y + n.y * grow, Z + n.z * grow);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals();
    return bg;
  };
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.55, side: THREE.DoubleSide });
  const gloss = new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
  // the eye port: a rubber gasket round it, the visor a touch proud of the shell, smoked, with a mirror coat
  g.add(new THREE.Mesh(band(0.0025, -0.13, 0.41, 1.34), new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.75, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(band(0.0055, -0.08, 0.37, 1.26), new THREE.MeshPhysicalMaterial({ color: 0x07090d, metalness: 0.85, roughness: 0.035, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.45, iridescenceIOR: 1.6, iridescenceThicknessRange: [240, 420], envMapIntensity: 1.5, side: THREE.DoubleSide })));
  // vents let into the shell: brow, two on the crown, the chin bar's intake with its mesh, exhausts behind the ears
  g.add(new THREE.Mesh(band(0.003, 0.455, 0.5, 0.2, 0, 0.7), dark));
  for (const sx of [-1, 1]) {
    g.add(new THREE.Mesh(band(0.0045, 0.62, 0.76, 0.13, sx * 0.42, 0.6), gloss));
    g.add(new THREE.Mesh(band(0.0055, 0.66, 0.72, 0.07, sx * 0.42, 0.8), dark));
    g.add(new THREE.Mesh(band(0.0035, -0.3, -0.12, 0.2, sx * 2.35, 0.7), dark));
    // the visor's pivot covers, and the lifting tab at its lower edge
    const piv = new THREE.CylinderGeometry(0.019, 0.021, 0.006, 20); piv.rotateZ(Math.PI / 2); piv.translate(sx * 0.1235, 0.02, 0.03);
    g.add(new THREE.Mesh(piv, gloss));
    const scr = new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10); scr.rotateZ(Math.PI / 2); scr.translate(sx * 0.1245, 0.02, 0.03);
    g.add(new THREE.Mesh(scr, new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.3 })));
  }
  g.add(new THREE.Mesh(band(0.004, -0.4, -0.2, 0.3, 0, 0.5), gloss));
  g.add(new THREE.Mesh(band(0.005, -0.36, -0.25, 0.2, 0, 0.6), new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.8, roughness: 0.5, side: THREE.DoubleSide })));
  { const tab = rbox(0.022, 0.008, 0.006, 0.002); tab.translate(-0.05, -0.014, 0.183); g.add(new THREE.Mesh(tab, dark)); }
  // the spoiler: a lip standing off the back of the shell, its edge turned up
  g.add(new THREE.Mesh(band(0.011, -0.05, 0.3, 0.95, Math.PI, 0.75), gloss));
  g.add(new THREE.Mesh(band(0.019, 0.2, 0.31, 0.8, Math.PI, 0.85), gloss));
  // the base trim and the neck roll
  const trim = new THREE.TorusGeometry(0.098, 0.011, 10, 44); trim.rotateX(Math.PI / 2); trim.scale(1.06, 1, 1.3); trim.translate(0, -0.106, 0.004);
  g.add(new THREE.Mesh(trim, dark));
  const neck = new THREE.CylinderGeometry(0.07, 0.082, 0.12, 24); neck.scale(1, 1, 1.15); neck.translate(0, -0.155, -0.02);
  g.add(new THREE.Mesh(neck, new THREE.MeshStandardMaterial({ color: 0x101011, roughness: 0.92 })));
  g.traverse((o) => { (o as THREE.Mesh).frustumCulled = false; });
  return g;
}
