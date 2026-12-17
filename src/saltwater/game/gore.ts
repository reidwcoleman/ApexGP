import * as THREE from 'three';
import type { Game } from './game';
import { PART_BONE, type Human, type Part } from '../entities/human';
import { partOf } from '../entities/wounds';
import type { Vehicle } from '../entities/vehicle';
import { Blood, Lens } from '../render/blood';

/**
 * Gore: what a bullet, a blade, a car or a blast does to a person. Every wound soaks through the clothes it is in
 * (entities/wounds.ts) and throws blood that lands: drops on the road where they come down, a spray with runs on the
 * wall behind. A head hit hard enough comes apart, brains and skull and all, and the neck pumps for a few seconds;
 * limbs come off in their own sleeves (cut from the person's own mesh); a big enough hit leaves only pieces. Blood gets
 * on the cars, the tyres, whoever stands close, and the lens.
 */

type Kind = 'guts' | 'meat' | 'brain' | 'skull' | 'bone' | 'eye' | 'ice' | 'rib';
interface Gib { kind: Kind; pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; s: number; t: number; rest: boolean; landed: boolean; stick: number }
interface Limb { group: THREE.Group; pos: THREE.Vector3; vel: THREE.Vector3; spin: THREE.Vector3; t: number; rest: boolean; landed: boolean; r: number; gush: number }
interface Gush { h: Human; life: number; part: Part; t: number; dur: number }

const CAP: Record<Kind, number> = { guts: 90, meat: 220, brain: 160, skull: 110, bone: 80, eye: 24, ice: 160, rib: 60 };
const KINDS = Object.keys(CAP) as Kind[];
const MAX_LIMBS = 26;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();

/** lumpy, coloured by how deep it is: wet meat, fat, marrow */
function lump(geo: THREE.BufferGeometry, amp: number, freq: number, a: number, b: number, seed: number, ridged = false) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3), v = new THREE.Vector3(), A = new THREE.Color(a), B = new THREE.Color(b), c = new THREE.Color();
  const n = (x: number, y: number, z: number) => Math.sin(x * freq + seed) * Math.sin(y * freq * 1.13 + seed * 2.1) + Math.sin(z * freq * 0.91 + seed * 0.7 + x * freq * 0.5) * 0.6;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k0 = n(v.x, v.y, v.z);
    const k = ridged ? 1 - Math.abs(k0) * 1.2 : k0 * 0.6;
    v.multiplyScalar(1 + k * amp);
    p.setXYZ(i, v.x, v.y, v.z);
    c.copy(A).lerp(B, THREE.MathUtils.clamp(0.5 + k * 0.6, 0, 1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function join(parts: THREE.BufferGeometry[]) {
  const n = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const a = new Float32Array(n * 3);
    let o = 0;
    for (const g of parts) {
      a.set(g.attributes[name].array as Float32Array, o);
      o += g.attributes.position.count * 3;
    }
    out.setAttribute(name, new THREE.BufferAttribute(a, 3));
  }
  return out;
}
function smooth(g: THREE.BufferGeometry) {
  // (one normal per place: wet things are smooth)
  const p = g.attributes.position, nrm = g.attributes.normal as THREE.BufferAttribute, at = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i), v = at.get(k) ?? new THREE.Vector3();
    v.x += nrm.getX(i);
    v.y += nrm.getY(i);
    v.z += nrm.getZ(i);
    at.set(k, v);
  }
  for (let i = 0; i < p.count; i++) {
    const v = at.get(key(i))!;
    const l = v.length() || 1;
    nrm.setXYZ(i, v.x / l, v.y / l, v.z / l);
  }
  return g;
}

function gutsGeo() {
  // a few loops of intestine
  let s = 7919;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const pts: THREE.Vector3[] = [];
  let p = new THREE.Vector3();
  const d = new THREE.Vector3(1, 0, 0);
  for (let k = 0; k < 13; k++) {
    pts.push(p.clone());
    d.add(new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5).multiplyScalar(1.9)).normalize();
    p = p.clone().addScaledVector(d, 0.065);
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.023, 7, false);
  g.center();
  return smooth(lump(g, 0.06, 60, 0x7e2a30, 0xb8685e, 3));
}

function gibGeos(): Record<Kind, THREE.BufferGeometry> {
  const bone = (len: number, r: number) => lump(new THREE.CapsuleGeometry(r, len, 3, 7), 0.12, 40, 0xe8dcc4, 0x9c2a22, 5);
  const rib = new THREE.TorusGeometry(0.11, 0.011, 5, 10, 2.1);
  const shell = new THREE.SphereGeometry(0.085, 7, 5, 0, 1.15, 0.7, 0.95);
  const shellIn = new THREE.SphereGeometry(0.076, 7, 5, 0, 1.15, 0.7, 0.95);
  shellIn.index!.array.reverse();
  const skull = join([lump(shell, 0.03, 50, 0xefe4cf, 0xd8bfa2, 1), lump(shellIn, 0.03, 50, 0x8a1a18, 0x5a0a0c, 2)]).translate(-0.045, -0.02, -0.045);
  const iris = lump(new THREE.SphereGeometry(0.0125, 8, 6).translate(0, 0, 0.0025), 0, 1, 0x2c5a6e, 0x2c5a6e, 0);
  const pupil = lump(new THREE.SphereGeometry(0.0068, 6, 5).translate(0, 0, 0.0092), 0, 1, 0x050505, 0x050505, 0);
  const nerve = lump(new THREE.CapsuleGeometry(0.003, 0.03, 2, 5).rotateX(Math.PI / 2).translate(0, 0, -0.026), 0.2, 90, 0xa02222, 0xd06060, 0);
  return {
    guts: gutsGeo(),
    meat: smooth(lump(new THREE.IcosahedronGeometry(0.05, 3).scale(1.45, 0.62, 0.95), 0.5, 66, 0x2e0405, 0x8e2a24, 4)),
    brain: smooth(lump(new THREE.IcosahedronGeometry(0.052, 4).scale(1, 0.8, 1.15), 0.22, 88, 0x5a1a1e, 0xb98078, 2, true)),
    skull,
    bone: smooth(bone(0.15, 0.016)),
    eye: join([lump(new THREE.SphereGeometry(0.0135, 10, 8), 0, 1, 0xf4efe9, 0xf4efe9, 0), iris, pupil, nerve]),
    ice: lump(new THREE.IcosahedronGeometry(0.1, 0).scale(1, 0.6, 0.45), 0.5, 20, 0xbfe6ff, 0xffffff, 6),
    rib: smooth(lump(rib.toNonIndexed(), 0.08, 60, 0xe8dcc4, 0x8c1c18, 7)),
  };
}

/** the yaw that points a spray decal (thrown along its +x) along (dx, dz) */
const yawFor = (dx: number, dz: number) => Math.atan2(-dz, dx);

/** blood splats for the cars' noses (a texture: the panels bend) */
function splatTex(seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  g.fillStyle = '#fff';
  g.translate(64, 64);
  g.beginPath();
  g.arc(-22, 0, 18 + r() * 6, 0, Math.PI * 2);
  g.fill();
  for (let k = 0; k < 30; k++) {
    const a = (r() - 0.5) * 1.2, d = r() * 80;
    const rr = Math.max(1, (1 - d / 80) * 9 * r() + 1);
    g.beginPath();
    g.ellipse(-22 + Math.cos(a) * d, Math.sin(a) * d, rr * 1.8, rr, a, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Gore {
  readonly blood: Blood;
  readonly lens = new Lens();
  private gibs: Gib[] = [];
  private pools = {} as Record<Kind, THREE.InstancedMesh>;
  private limbs: Limb[] = [];
  private gushes: Gush[] = [];
  /** losing blood: health a second */
  private bleeding = new Map<Human, { rate: number; life: number; drip: number }>();
  private wet: THREE.MeshStandardMaterial;
  private stumpGeo: THREE.BufferGeometry;
  private carPlane = new THREE.PlaneGeometry(1, 1);
  private sprayMats: THREE.MeshStandardMaterial[] = [];
  private hooked = new WeakSet<Human>();
  private bloodied = new WeakMap<Vehicle, number>();
  /** cars with blood on their tyres: metres of prints left, and since the last one */
  private tyres = new Map<Vehicle, { left: number; d: number }>();
  /** hits already counted this frame (a body overlapping a car for several frames is hit once) */
  private recent = new WeakMap<Human, number>();
  private now = 0;
  /** how far each body slid since its last smear */
  private smear = new WeakMap<Human, number>();
  private readonly v1 = new THREE.Vector3();

  constructor(private g: Game) {
    this.blood = new Blood(g.d.scene);
    this.wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0, envMapIntensity: 1.1 });
    const geos = gibGeos();
    for (const k of KINDS) {
      const mat = k === 'ice' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.72, envMapIntensity: 1.6 }) : this.wet;
      const im = new THREE.InstancedMesh(geos[k], mat, CAP[k]);
      im.count = 1;
      im.setMatrixAt(0, M.makeScale(0.001, 0.001, 0.001).setPosition(0, -50, 0));
      im.frustumCulled = false;
      im.castShadow = k === 'guts' || k === 'meat';
      im.receiveShadow = true;
      g.d.scene.add(im);
      this.pools[k] = im;
    }
    this.stumpGeo = join([
      smooth(lump(new THREE.IcosahedronGeometry(0.05, 2).scale(1.05, 0.5, 1.05), 0.22, 46, 0x4a0608, 0xb23a30, 9)),
      lump(new THREE.CylinderGeometry(0.014, 0.017, 0.05, 9).translate(0, 0.022, 0), 0.06, 60, 0xefe4cf, 0xc9a48c, 2),
      lump(new THREE.CylinderGeometry(0.007, 0.007, 0.052, 7).translate(0, 0.023, 0), 0, 1, 0x6a0c0c, 0x6a0c0c, 1),
    ]);
    for (let k = 0; k < 4; k++) this.sprayMats.push(new THREE.MeshStandardMaterial({ color: 0x5c050a, roughness: 0.18, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: splatTex(k + 11) }));
  }

  /** meshes to compile up front (no stall the first time somebody is hit) */
  warmables(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [new THREE.Mesh(this.stumpGeo, this.wet), new THREE.Mesh(this.carPlane, this.sprayMats[0])];
    // a severed part draws with the person's own material, unskinned
    const p = this.g.me.person;
    const head = partOf(p, PART_BONE.head);
    if (head) out.push(new THREE.Mesh(head, p.body.material));
    const hair = p.root.getObjectByName('person-hair') as THREE.SkinnedMesh | undefined, hg = partOf(p, PART_BONE.head, true);
    if (hair && hg) out.push(new THREE.Mesh(hg, hair.material));
    return out;
  }

  private floorY(x: number, z: number) {
    const gy = this.g.groundY(x, z);
    if (gy < -2) return -10; // water: nothing stays
    return Math.max(gy, this.g.kerbY(x, z));
  }

  private far(at: THREE.Vector3) {
    return at.distanceTo(this.g.d.camera.position);
  }

  // ------------------------------------------------------------------ blood in the air, and where it lands
  /** a spray of blood: n drops thrown along vel (with a spread); some of them are followed down to where they land */
  spray(at: THREE.Vector3, vel: THREE.Vector3, n: number, spread = 3, size = 0.09) {
    const fx = this.g.fx, dc = this.far(at);
    if (dc > 170) return;
    const thin = dc > 60 ? 0.4 : 1;
    n = Math.round(n * 1.5 * thin);
    size *= 0.5;
    const v = new THREE.Vector3();
    const trace = Math.min(14, Math.ceil(n / 5));
    for (let i = 0; i < n; i++) {
      v.copy(vel);
      v.x += (Math.random() - 0.5) * spread;
      v.y += Math.random() * spread * 0.6;
      v.z += (Math.random() - 0.5) * spread;
      fx.blood(at, v, size * (0.4 + Math.random() * Math.random() * 2.2));
      if (i < trace) this.land(at, v, 0.1 + Math.random() * 0.3 + size * 2);
    }
    for (let i = 0; i < Math.ceil(n / 5); i++) fx.bloodMist(at, vel);
  }

  /** follow one drop: a splash on the wall it meets or the ground it comes down on */
  private land(at: THREE.Vector3, v: THREE.Vector3, size: number) {
    const fy = this.floorY(at.x, at.z);
    if (fy < -5) return;
    const t = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * 9.8 * (at.y - fy)))) / 9.8;
    const sp = Math.hypot(v.x, v.z);
    const L = sp * t * 0.82; // (drag)
    if (sp > 0.5) {
      const hit = this.g.d.city.collide.ray(at.x, Math.max(0.2, at.y), at.z, v.x / sp, 0, v.z / sp, L, (b) => b.kind === 'soft' || b.kind === 'breakable' || b.kind === 'car');
      if (hit.t < L) {
        const tw = hit.t / (sp * 0.9), y = at.y + v.y * tw - 4.9 * tw * tw;
        if (y > fy + 0.05) {
          const p = new THREE.Vector3(at.x + (v.x / sp) * hit.t, y, at.z + (v.z / sp) * hit.t);
          this.blood.after(tw, () => {
            this.blood.wall('burst', p, hit.nx, hit.nz, size * 1.3, { roll: Math.random() * 6 });
            if (Math.random() < 0.35) this.blood.wall('run', p, hit.nx, hit.nz, size * 3 + 0.25, { grow: 3 + Math.random() * 4 });
          });
          return;
        }
      }
    }
    const x = at.x + (v.x / (sp || 1)) * L, z = at.z + (v.z / (sp || 1)) * L;
    const y = this.floorY(x, z);
    if (y < -5) return;
    this.blood.after(t, () => this.blood.floor(Math.random() < 0.4 ? 'drops' : 'burst', x, y, z, size * (1 + Math.random())));
  }

  /** the wall or the ground behind somebody, painted: a big splash and runs */
  private paint(at: THREE.Vector3, dir: THREE.Vector3, size: number, reach = 5) {
    const L = Math.hypot(dir.x, dir.z) || 1;
    const hit = this.g.d.city.collide.ray(at.x, at.y, at.z, dir.x / L, dir.y / L, dir.z / L, reach, (b) => b.kind === 'soft' || b.kind === 'breakable' || b.kind === 'car');
    if (hit.t < reach) {
      const p = new THREE.Vector3(at.x + (dir.x / L) * hit.t, Math.max(0.35, at.y + (dir.y / L) * hit.t), at.z + (dir.z / L) * hit.t);
      const k = size * (1.1 - (hit.t / reach) * 0.4);
      this.blood.wall('burst', p, hit.nx, hit.nz, k * 1.5, { roll: Math.random() * 6 });
      for (let i = 0; i < 3; i++) {
        const q = p.clone().add(new THREE.Vector3(-hit.nz, 0, hit.nx).multiplyScalar((Math.random() - 0.5) * k)).setY(Math.max(0.3, p.y + (Math.random() - 0.5) * k * 0.7));
        this.blood.wall(i ? 'drops' : 'burst', q, hit.nx, hit.nz, k * (0.5 + Math.random() * 0.6), { roll: Math.random() * 6 });
      }
      this.blood.wall('run', p.setY(Math.max(0.5, p.y - k * 0.25)), hit.nx, hit.nz, k * 1.5, { grow: 5 + Math.random() * 4 });
    }
    for (let i = 0; i < 3; i++) {
      const d = 0.8 + i * 0.9 * size + Math.random() * 0.7;
      if (d > hit.t) break;
      const x = at.x + (dir.x / L) * d + (Math.random() - 0.5) * 0.5, z = at.z + (dir.z / L) * d + (Math.random() - 0.5) * 0.5;
      this.splat(x, z, size * (0.8 + Math.random() * 0.7), 'spray', yawFor(dir.x, dir.z) + (Math.random() - 0.5) * 0.4);
    }
  }

  /** a pool (spreading over `grow` seconds) or a splash (thrown along yaw) on the ground */
  splat(x: number, z: number, size: number, kind: 'pool' | 'spray' | 'burst' | 'drops', yaw?: number, grow = 0) {
    const y = this.floorY(x, z);
    if (y < -5) return;
    this.blood.floor(kind, x, y, z, size * 1.25, { dx: yaw === undefined ? undefined : Math.cos(yaw), dz: yaw === undefined ? undefined : -Math.sin(yaw), grow: grow || 0.15 });
  }

  /** it got on the lens (and on you, if you were that close) */
  private close(at: THREE.Vector3, k = 1) {
    const d = this.far(at);
    if (d < 6.5) this.lens.hit(k * (1 - d / 6.5));
    const me = this.g.me;
    if (!this.g.inCar && me.pos.distanceTo(at) < 3.2) me.wounds.splash(0.25 + k * 0.3);
    for (const h of this.g.peds.list) if (h.pos.distanceTo(at) < 2.4) h.wounds.splash(0.3 + k * 0.4);
  }

  /** blood on the front of a car (it hit somebody) */
  private carBlood(v: Vehicle, k: number) {
    const n0 = this.bloodied.get(v) ?? 0;
    const n = Math.min(22 - n0, Math.ceil(k * 6));
    this.tyres.set(v, { left: 34, d: 0 });
    if (n <= 0) return;
    this.bloodied.set(v, n0 + n);
    const H = v.meta.H;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.carPlane, this.sprayMats[Math.floor(Math.random() * this.sprayMats.length)]);
      // the nose: across the bumper and up the grille, and a few on the bonnet's leading edge
      const onTop = Math.random() < 0.35;
      const x = (Math.random() - 0.5) * v.halfW * 1.6;
      if (onTop) {
        m.position.set(x, H * 0.52 + Math.random() * 0.06, v.halfL * (0.78 + Math.random() * 0.12));
        m.rotation.x = -Math.PI / 2 + 0.25;
      } else m.position.set(x, 0.3 + Math.random() * H * 0.3, v.halfL + 0.03);
      m.rotation.z = Math.random() * Math.PI * 2;
      m.scale.setScalar(0.25 + Math.random() * 0.45);
      v.body.add(m);
    }
  }

  // ------------------------------------------------------------------ pieces
  gib(at: THREE.Vector3, vel: THREE.Vector3, kind: Kind, s = 1) {
    const n = this.gibs.reduce((c, b) => c + (b.kind === kind ? 1 : 0), 0);
    if (n >= CAP[kind]) this.gibs.splice(this.gibs.findIndex((b) => b.kind === kind), 1);
    this.gibs.push({ kind, pos: at.clone(), vel: vel.clone(), rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(22), s, t: 0, rest: false, landed: false, stick: 0 });
  }

  private scatter(at: THREE.Vector3, vel: THREE.Vector3, kind: Kind, n: number, sp: number, s0 = 0.6, s1 = 1.2) {
    for (let i = 0; i < n; i++) {
      const v = vel.clone().multiplyScalar(0.35 + Math.random() * 0.75).add(new THREE.Vector3((Math.random() - 0.5) * sp, Math.random() * sp * 0.75, (Math.random() - 0.5) * sp));
      this.gib(at, v, kind, s0 + Math.random() * (s1 - s0));
    }
  }

  /** a part comes off: the stump on the body, the part itself (the person's own) thrown with vel, or nothing left of it */
  sever(h: Human, part: Part, vel: THREE.Vector3, whole = true): boolean {
    if (h.gibbed) return false;
    const P = h.person, name = PART_BONE[part], bone = P.bones[name];
    if (!bone || h.lost.has(part)) return false;
    bone.updateWorldMatrix(true, false);
    const at = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
    const q = new THREE.Quaternion();
    const rest = P.asset.lm.pos[name];
    // how the part is turned now, against how it stood in the rest pose
    const sk = P.skeleton, i = sk.bones.indexOf(bone);
    const turn = new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, sk.boneInverses[i]);
    turn.decompose(this.v1, q, S);
    if (!h.sever(part)) return false;
    const stump = new THREE.Mesh(this.stumpGeo, this.wet);
    stump.position.copy(bone.position);
    const up = this.v1.copy(bone.position).normalize();
    stump.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    stump.scale.setScalar(part === 'head' ? 1.15 : part[0] === 'l' ? 1.15 : 0.9);
    stump.frustumCulled = false;
    bone.parent!.add(stump);
    h.stuck.push(stump);
    if (whole && this.far(at) < 120) {
      const geo = partOf(P, name);
      if (geo) {
        const group = new THREE.Group();
        const m = new THREE.Mesh(geo, P.body.material);
        m.position.copy(rest).negate();
        m.castShadow = true;
        group.add(m);
        const hair = part === 'head' ? (P.root.getObjectByName('person-hair') as THREE.SkinnedMesh | undefined) : undefined;
        const hg = hair ? partOf(P, name, true) : null;
        if (hair && hg) {
          const hm = new THREE.Mesh(hg, hair.material);
          hm.position.copy(m.position);
          group.add(hm);
        }
        const cap = new THREE.Mesh(this.stumpGeo, this.wet);
        // (the cut end faces back where it came from)
        const child = P.asset.lm.pos[part === 'head' ? 'Bip01_Head' : part === 'armL' ? 'Bip01_L_Hand' : part === 'armR' ? 'Bip01_R_Hand' : part === 'legL' ? 'Bip01_L_Foot' : 'Bip01_R_Foot'];
        const out = part === 'head' ? new THREE.Vector3(0, -1, 0) : rest.clone().sub(child).normalize();
        cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
        cap.scale.setScalar(stump.scale.x);
        group.add(cap);
        group.position.copy(at);
        group.quaternion.copy(q);
        group.scale.copy(S);
        group.traverse((o) => (o.frustumCulled = false));
        this.g.d.scene.add(group);
        if (this.limbs.length >= MAX_LIMBS) this.limbs.shift()!.group.removeFromParent();
        this.limbs.push({ group, pos: at.clone(), vel: vel.clone(), spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16), t: 0, rest: false, landed: false, r: part === 'head' ? 0.09 : 0.06, gush: 1.6 });
      }
    }
    this.gushes.push({ h, life: h.life, part, t: 0, dur: part === 'head' ? 5 : 4 });
    if (this.gushes.length > 12) this.gushes.shift();
    this.bleed(h, part === 'head' ? 999 : 26);
    this.hook(h);
    return true;
  }

  /** somebody is bleeding: they lose this much health a second, and leave a trail */
  bleed(h: Human, rate: number) {
    const b = this.bleeding.get(h);
    if (b && b.life === h.life) b.rate = Math.max(b.rate, rate);
    else this.bleeding.set(h, { rate, life: h.life, drip: 0 });
  }

  /** the head comes apart: brains, skull, eyes, everything behind them painted */
  headshot(h: Human, dir: THREE.Vector3, k = 1) {
    if (h.gibbed || h.lost.has('head')) return;
    const P = h.person;
    const at = P.worldOf('Bip01_Head', new THREE.Vector3());
    at.y += 0.08;
    if (!this.sever(h, 'head', dir, false)) return;
    const d = dir.clone().setY(dir.y * 0.4).normalize();
    const v = d.clone().multiplyScalar(5 + k * 4).add(new THREE.Vector3(0, 1.6, 0));
    this.scatter(at, v, 'brain', Math.round(13 + k * 9), 4.5, 0.35, 1.05);
    this.scatter(at, v, 'skull', Math.round(6 + k * 4), 5.5, 0.6, 1.15);
    this.scatter(at, v, 'meat', 6, 4, 0.25, 0.6);
    this.scatter(at, v, 'eye', 2, 3.5, 1, 1);
    this.spray(at, d.clone().multiplyScalar(6 + k * 4), Math.round(46 + k * 26), 4.5, 0.1);
    this.spray(at, new THREE.Vector3(-d.x * 2, 2.2, -d.z * 2), 18, 3, 0.07);
    for (let i = 0; i < 7; i++) this.g.fx.bloodMist(at, v);
    this.paint(at, d, 1.1 + k * 0.5, 7);
    this.g.audio.burst('splat', 1, this.far(at) * 0.35);
    this.close(at, 1);
    h.wounds.splash(0.7);
    h.rag?.impulse(at, d.clone().multiplyScalar(5), 0.5);
  }

  /** a body comes apart: the head and the limbs whole, the rest in pieces, and all the blood there was */
  burst(h: Human, vel: THREE.Vector3, k = 1) {
    if (h.gibbed) return;
    const at = h.pos.clone().setY(h.pos.y + (h.rag ? 0.35 : 1.0));
    if (this.far(at) < 130 && h.visible) {
      for (const part of ['head', 'armL', 'armR', 'legL', 'legR'] as Part[]) {
        if (Math.random() > (part === 'head' ? 0.55 : 0.85)) continue;
        const v = vel.clone().multiplyScalar(0.35 + Math.random() * 0.6).add(new THREE.Vector3((Math.random() - 0.5) * 8, 3 + Math.random() * 6, (Math.random() - 0.5) * 8));
        this.sever(h, part, v);
      }
    }
    h.gibbed = true;
    h.health = 0;
    h.state = 'dead';
    h.root.visible = false;
    h.visible = false;
    this.scatter(at, vel, 'meat', Math.round(20 * k), 8, 0.6, 1.9);
    this.scatter(at, vel, 'guts', Math.round(6 * k), 6, 0.8, 1.3);
    this.scatter(at, vel, 'rib', Math.round(5 * k), 8, 0.8, 1.2);
    this.scatter(at, vel, 'bone', Math.round(5 * k), 8, 0.8, 1.3);
    if (!h.lost.has('head')) {
      this.scatter(at.clone().setY(at.y + 0.5), vel, 'brain', 8, 7, 0.4, 1);
      this.scatter(at.clone().setY(at.y + 0.5), vel, 'skull', 5, 7, 0.7, 1.2);
    }
    this.spray(at, vel.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 3, 0)), 110, 10, 0.12);
    for (let i = 0; i < 8; i++) this.g.fx.bloodMist(at, vel);
    this.splat(h.pos.x, h.pos.z, 2.6, 'burst');
    this.splat(h.pos.x, h.pos.z, 2.6, 'pool', undefined, 3);
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2, d = 0.8 + Math.random() * 3.4;
      this.splat(h.pos.x + Math.cos(a) * d, h.pos.z + Math.sin(a) * d, 0.7 + Math.random() * 1.2, Math.random() < 0.5 ? 'spray' : 'drops', -a);
    }
    if (Math.hypot(vel.x, vel.z) > 2) this.paint(at, vel.clone().normalize(), 1.7, 7);
    this.g.audio.burst('splat', 1, this.far(at) * 0.4);
    this.close(at, 1);
    h.bled = true;
  }

  // ------------------------------------------------------------------ hits
  /** what a shot going in at `from` along `dir` meets: a part that can come off, or the body, and the point where it goes in */
  zone(h: Human, from: THREE.Vector3, dir: THREE.Vector3): { part: Part | 'body'; at: THREE.Vector3 } {
    const P = h.person, v = new THREE.Vector3();
    let part: Part | 'body' = 'body', best = Infinity;
    const at = from.clone().addScaledVector(dir, 0.2);
    if (!P.bones.Bip01_Head) return { part, at };
    const try1 = (p: Part | 'body', bone: string, r: number, up = 0) => {
      if (p !== 'body' && h.lost.has(p)) return;
      const b = P.bones[bone];
      if (!b) return;
      v.setFromMatrixPosition(b.matrixWorld);
      v.y += up;
      v.sub(from);
      const t = v.dot(dir), off = Math.sqrt(Math.max(0, v.lengthSq() - t * t)) / r;
      if (off < 1 && off < best) {
        best = off;
        part = p;
        at.copy(from).addScaledVector(dir, Math.max(0, t - r * 0.6));
      }
    };
    try1('head', 'Bip01_Head', 0.2, h.rag ? 0 : 0.08);
    try1('body', 'Bip01_Spine2', 0.24);
    try1('body', 'Bip01_Spine1', 0.22);
    try1('body', 'Bip01_Pelvis', 0.22);
    for (const [p, b, r] of [['armL', 'Bip01_L_Forearm', 0.15], ['armR', 'Bip01_R_Forearm', 0.15], ['armL', 'Bip01_L_Hand', 0.13], ['armR', 'Bip01_R_Hand', 0.13], ['legL', 'Bip01_L_Calf', 0.2], ['legR', 'Bip01_R_Calf', 0.2], ['legL', 'Bip01_L_Foot', 0.17], ['legR', 'Bip01_R_Foot', 0.17]] as [Part, string, number][]) try1(p, b, r);
    return { part, at };
  }

  /** a car hit somebody at speed sp (m/s): how bad depends on how fast */
  carHit(h: Human, v: { pos: THREE.Vector3; vel: THREE.Vector2; speed: number; yaw: number; halfL: number }, car: Vehicle | null) {
    const last = this.recent.get(h) ?? -9;
    if (this.now - last < 0.5) return;
    this.recent.set(h, this.now);
    const sp = v.speed;
    if (sp < 5) return;
    this.hook(h);
    const dir = new THREE.Vector3(v.vel.x, 0, v.vel.y).normalize();
    const at = h.pos.clone().setY(h.pos.y + 0.9);
    const mine = car && car === this.g.inCar;
    if (mine) this.g.shake = Math.max(this.g.shake, Math.min(0.3, sp * 0.012));
    if (sp > 30 || (sp > 23 && Math.random() < 0.35)) {
      // to pieces
      this.burst(h, dir.clone().multiplyScalar(sp * 0.9), Math.min(1.6, sp / 24));
      if (car) this.carBlood(car, 2.5);
      if (mine) this.lens.hit(0.5);
      return;
    }
    // thrown: up over the bonnet and down the road
    const k = Math.min(1, sp / 25);
    h.vel.set(v.vel.x * (0.75 + k * 0.2), v.vel.y * (0.75 + k * 0.2));
    h.launch(2 + sp * 0.3, 3 + sp * 0.3);
    this.spray(at, dir.clone().multiplyScalar(sp * 0.45).add(new THREE.Vector3(0, 2.5, 0)), Math.round(14 + sp * 2), 4 + sp * 0.12, 0.1);
    this.splat(h.pos.x, h.pos.z, 1 + k * 1.2, 'spray', yawFor(dir.x, dir.z));
    for (let i = 0; i < 2 + sp / 8; i++) h.wounds.add(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.6) * 1.2, (Math.random() - 0.5) * 0.4)), 0.12 + Math.random() * 0.14);
    if (sp > 14) {
      // and something comes off
      const limbs: Part[] = ['legL', 'legR', 'armL', 'armR'];
      const fly = dir.clone().multiplyScalar(sp * 0.7).add(new THREE.Vector3((Math.random() - 0.5) * 4, 4 + Math.random() * 3, (Math.random() - 0.5) * 4));
      if (Math.random() < (sp - 12) / 14) this.sever(h, limbs[Math.floor(Math.random() * 4)], fly);
      if (sp > 19 && Math.random() < 0.4) this.headshot(h, dir, 0.6);
      this.scatter(at, dir.clone().multiplyScalar(sp * 0.6), Math.random() < 0.5 ? 'guts' : 'meat', Math.round(3 + (sp - 14) * 0.7), 4);
    }
    if (car) this.carBlood(car, k);
    this.g.audio.burst('thud', 1, this.far(at) * 0.5);
    if (sp > 12) this.g.audio.burst('splat', 0.7, this.far(at) * 0.5);
  }

  /** a bullet (or a blade) went in at `at`: the wound, what comes out of the back of it, and what it took with it */
  shot(h: Human, at: THREE.Vector3, dir: THREE.Vector3, dmg: number) {
    this.hook(h);
    const k = Math.min(2.5, dmg / 40);
    h.wounds.add(at, 0.07 + k * 0.05);
    const exit = at.clone().addScaledVector(dir, 0.22);
    // out of the back, along the shot; a little out of the front
    this.spray(exit, dir.clone().multiplyScalar(4 + k * 3), Math.round(10 + k * 12), 2.4, 0.08);
    this.spray(at, dir.clone().multiplyScalar(-1.6).setY(1), 5, 1.4, 0.05);
    if (Math.random() < 0.5 + k * 0.2) this.paint(exit, dir, 0.45 + k * 0.32, 4.5);
    if (k > 1) this.scatter(exit, dir.clone().multiplyScalar(5), 'meat', Math.round(k * 2.5), 2.5, 0.15, 0.55);
    if (dmg >= 200) {
      this.scatter(exit, dir.clone().multiplyScalar(8), 'guts', 2, 3, 0.6, 1);
      this.scatter(exit, dir.clone().multiplyScalar(8), 'rib', 2, 3, 0.7, 1);
    }
    h.rag?.impulse(at, dir.clone().multiplyScalar(Math.min(7, 1 + k * 1.6)), 0.4);
    if (h.alive) this.bleed(h, 1.5 + k * 2);
    this.close(at, 0.25 * k);
  }

  /** what the hit does beyond the hole, once the damage is done: a head, a limb */
  wreck(h: Human, part: Part | 'body', dir: THREE.Vector3, dmg: number, blade = false) {
    if (h.gibbed || h.frozen || part === 'body') return;
    const v = dir.clone().multiplyScalar(blade ? 3 : 4 + Math.min(8, dmg / 40)).add(new THREE.Vector3(0, blade ? 3.5 : 2, 0));
    if (part === 'head') {
      if (blade) this.sever(h, 'head', v);
      else if (!h.alive && dmg >= 18) this.headshot(h, dir, Math.min(1.6, dmg / 120));
    } else if (blade || dmg >= 75 || (dmg >= 34 && Math.random() < 0.35)) this.sever(h, part, v);
  }

  /** a blast: close enough and the body comes apart, otherwise it is thrown, and not all of it */
  blast(h: Human, from: THREE.Vector3, k: number) {
    this.hook(h);
    const dir = h.pos.clone().sub(from).setY(0).normalize();
    if (k > 0.5) {
      this.burst(h, dir.multiplyScalar(10 + k * 10).add(new THREE.Vector3(0, 4, 0)), 1.2);
      return;
    }
    const limbs: Part[] = ['legL', 'legR', 'armL', 'armR'];
    for (const part of limbs) if (Math.random() < 0.2 + k * 0.5) this.sever(h, part, dir.clone().multiplyScalar(8).add(new THREE.Vector3((Math.random() - 0.5) * 5, 5 + Math.random() * 4, (Math.random() - 0.5) * 5)));
    h.vel.set(dir.x * (5 + k * 10), dir.z * (5 + k * 10));
    h.launch(4 + k * 10, 5);
    h.wounds.splash(0.8);
    h.wounds.char(0.3 + Math.random() * 0.3);
    this.spray(h.pos.clone().setY(h.pos.y + 1), dir.multiplyScalar(5), 34, 5, 0.1);
  }

  /** the Yeet Cannon: straight up, very high; whatever comes down, comes down hard */
  yeet(h: Human, dir: THREE.Vector3) {
    this.hook(h);
    const wasCop = this.g.police.officers.includes(h);
    h.knock(dir.x, dir.z, 3, true);
    h.vel.set(dir.x * 7, dir.z * 7);
    h.launch(30 + Math.random() * 10, 9);
    h.yeeted = true;
    this.spray(h.pos.clone().setY(h.pos.y + 1), new THREE.Vector3(0, 6, 0), 16, 3, 0.09);
    this.g.police.crime(wasCop ? 0.8 : 0.5, this.g.player.pos);
  }

  /** watch this body land (a thud, a splash of blood) */
  hook(h: Human) {
    if (this.hooked.has(h)) return;
    this.hooked.add(h);
    h.onLand = (b, vy) => {
      if (b.gibbed) return;
      if (vy > 17 || (b.yeeted && vy > 13)) {
        // from that height: it all goes everywhere
        b.yeeted = false;
        this.burst(b, new THREE.Vector3(b.vel.x, 4, b.vel.y), 1.3);
        this.g.shake = Math.max(this.g.shake, Math.max(0, 0.4 - b.pos.distanceTo(this.g.player.pos) / 120));
        return;
      }
      if (vy > 3) {
        if (vy > 7 && b.alive) b.health = 0;
        if (vy > 7) b.state = 'dead';
        if (!b.alive || vy > 5) {
          this.spray(b.pos.clone().setY(b.pos.y + 0.2), new THREE.Vector3(b.vel.x * 0.3, 1.5, b.vel.y * 0.3), Math.round(6 + vy * 3), 3, 0.08);
          this.splat(b.pos.x, b.pos.z, 0.6 + Math.min(1.4, vy * 0.12), 'burst');
        }
        this.g.audio.burst('thud', Math.min(1, vy / 10), b.pos.distanceTo(this.g.d.camera.position) * 0.5);
      }
    };
  }

  // ------------------------------------------------------------------ per frame
  private bodies(dt: number) {
    const g = this.g;
    const P = g.player.pos;
    const others = [...g.police.officers, ...g.story.gangHumans, ...g.gangs.humans];
    const inCar = g.inCar;
    // cars hit the ones peds.ts doesn't watch
    for (const h of others) {
      if (!h.alive || h.airborne || !inCar || inCar.speed < 5) continue;
      if (Math.abs(h.pos.x - inCar.pos.x) > 6 || Math.abs(h.pos.z - inCar.pos.z) > 6) continue;
      const dx = h.pos.x - inCar.pos.x, dz = h.pos.z - inCar.pos.z;
      const fx = Math.sin(inCar.yaw), fz = Math.cos(inCar.yaw);
      const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (Math.abs(along) < inCar.halfL + 0.3 && Math.abs(side) < inCar.halfW + 0.3) {
        const sp = inCar.speed;
        h.knock(inCar.vel.x, inCar.vel.y, Math.min(9, sp * 0.6), sp > 13);
        this.carHit(h, inCar, inCar);
        g.police.crime(g.police.officers.includes(h) ? 0.8 : 0.1, P);
      }
    }
    const still = new THREE.Vector2();
    for (const h of g.police.fallen) h.move(dt, still, g.d.city.collide, g.groundY);
    for (const h of [...g.peds.list, ...others, ...g.police.fallen]) {
      h.wounds.update(dt);
      if (h.gibbed) continue;
      // a body that slides leaves a smear
      if (h.rag && !h.rag.asleep && h.rag.grounded && (this.bleeding.has(h) || !h.alive)) {
        const sp = h.vel.length();
        if (sp > 0.8) {
          const s = (this.smear.get(h) ?? 0) + sp * dt;
          this.smear.set(h, s > 0.35 ? 0 : s);
          if (s > 0.35) this.splat(h.pos.x, h.pos.z, 0.55 + Math.random() * 0.3, 'spray', yawFor(h.vel.x, h.vel.y));
        }
      }
      if (h.alive || h.airborne) continue;
      // driven over: the wheels go through it
      if (inCar && inCar.speed > 3 && Math.abs(h.pos.x - inCar.pos.x) < 4 && Math.abs(h.pos.z - inCar.pos.z) < 4) {
        const dx = h.pos.x - inCar.pos.x, dz = h.pos.z - inCar.pos.z;
        const fx = Math.sin(inCar.yaw), fz = Math.cos(inCar.yaw);
        if (Math.abs(dx * fx + dz * fz) < inCar.halfL && Math.abs(dx * fz - dz * fx) < inCar.halfW) {
          const last = this.recent.get(h) ?? -9;
          if (this.now - last > 0.35) {
            this.recent.set(h, this.now);
            this.tyres.set(inCar, { left: 40, d: 0 });
            if (inCar.speed > 17) this.burst(h, new THREE.Vector3(inCar.vel.x, 0, inCar.vel.y).multiplyScalar(0.4), 0.8);
            else {
              const at = h.pos.clone().setY(h.pos.y + 0.2);
              if (Math.random() < 0.5) this.headshot(h, new THREE.Vector3(fx, 0.2, fz), 0.5);
              this.spray(at, new THREE.Vector3(inCar.vel.x * 0.3, 2, inCar.vel.y * 0.3), 26, 3.5, 0.09);
              this.scatter(at, new THREE.Vector3(inCar.vel.x * 0.3, 1, inCar.vel.y * 0.3), 'guts', 2, 3);
              this.splat(h.pos.x + fx * 1.5, h.pos.z + fz * 1.5, 1.2, 'spray', yawFor(fx, fz));
              h.rag?.shove(inCar.vel.x * 0.2, 1.2, inCar.vel.y * 0.2);
              g.audio.burst('splat', 0.6, 0);
              g.shake = Math.max(g.shake, 0.12);
            }
          }
        }
      }
      if (h.bled || h.vel.lengthSq() > 0.5) continue;
      h.bled = true;
      const c = h.rag ? h.rag.p[1] : h.pos;
      this.splat(c.x, c.z, 1.7 + Math.random() * 0.9, 'pool', undefined, 14 + Math.random() * 8);
      if (h.lost.has('head') && h.rag) this.splat(h.rag.p[2].x, h.rag.p[2].z, 1.5, 'pool', undefined, 9);
    }
  }

  update(dt: number) {
    this.now += dt;
    const g = this.g;
    const P = g.player.pos;
    this.blood.update(dt);
    g.me.wounds.update(dt);
    this.bodies(dt);
    // the wounded: weaker by the second, dripping as they go
    for (const [h, b] of this.bleeding) {
      if (h.life !== b.life || h.gibbed || !h.alive || !h.root.parent) {
        this.bleeding.delete(h);
        continue;
      }
      h.health -= b.rate * dt;
      b.drip -= dt * (0.6 + h.vel.length() * 0.5) * (1 + b.rate * 0.08);
      if (b.drip <= 0) {
        b.drip = 0.28 + Math.random() * 0.3;
        this.splat(h.pos.x + (Math.random() - 0.5) * 0.3, h.pos.z + (Math.random() - 0.5) * 0.3, 0.16 + Math.random() * 0.26 + b.rate * 0.008, Math.random() < 0.5 ? 'drops' : 'burst');
      }
      if (h.health <= 0) {
        h.knock(h.vel.x || Math.random() - 0.5, h.vel.y || Math.random() - 0.5, 0.6, true);
        this.bleeding.delete(h);
      } else if (h.lost.has('legL') || h.lost.has('legR')) {
        if (h.state !== 'down') h.knock(Math.random() - 0.5, Math.random() - 0.5, 0.8);
        h.downT = 3;
        if (h.rag && Math.random() < dt * 3) h.rag.spasm(2.4);
      }
    }
    // arteries: they pump, weaker each time
    for (let i = this.gushes.length - 1; i >= 0; i--) {
      const u = this.gushes[i];
      u.t += dt;
      const bone = u.h.person.bones[PART_BONE[u.part]];
      if (u.t > u.dur || u.h.gibbed || u.h.life !== u.life || !bone || !u.h.root.parent) {
        this.gushes.splice(i, 1);
        continue;
      }
      const at = this.v1.setFromMatrixPosition(bone.matrixWorld).clone();
      const out = at.clone().sub(new THREE.Vector3().setFromMatrixPosition(bone.parent!.matrixWorld)).normalize();
      const beat = Math.max(0, Math.sin(u.t * 9)) ** 2, k = (1 - u.t / u.dur) * (0.25 + beat);
      const n = Math.random() < k * dt * 190 ? 1 + Math.floor(k * 3) : 0;
      for (let j = 0; j < n; j++) {
        const v = out.clone().multiplyScalar(1.2 + k * 4).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.3) * 0.9, (Math.random() - 0.5) * 0.9)).add(new THREE.Vector3(u.h.vel.x, 0, u.h.vel.y));
        g.fx.blood(at, v, 0.035 + Math.random() * 0.05);
        if (Math.random() < 0.22) this.land(at, v, 0.14 + Math.random() * 0.2);
      }
    }
    this.gibStep(dt, P);
    this.limbStep(dt, P);
    // prints off bloody tyres
    for (const [v, t] of this.tyres) {
      const sp = v.speed;
      if (t.left <= 0 || v.pos.distanceTo(P) > 150) {
        this.tyres.delete(v);
        continue;
      }
      if (v.airborne || v.tumble || sp < 0.5) continue;
      t.d += sp * dt;
      t.left -= sp * dt;
      if (t.d < 0.62) continue;
      t.d = 0;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      for (const i of [2, 3]) {
        const [wx, wy] = v.meta.wheels[i];
        const x = v.pos.x + fz * wx - fx * wy, z = v.pos.z - fx * wx - fz * wy, y = this.floorY(x, z);
        if (y > -5) this.blood.floor('tread', x, y, z, 0.74, { dx: fx, dz: fz, wet: 0.7, alpha: Math.min(1, t.left / 26) });
      }
    }
  }

  private gibStep(dt: number, P: THREE.Vector3) {
    const g = this.g;
    const count = {} as Record<Kind, number>;
    for (const k of KINDS) count[k] = 0;
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const b = this.gibs[i];
      b.t += dt;
      const r = (b.kind === 'eye' ? 0.014 : b.kind === 'guts' ? 0.04 : 0.04) * b.s;
      if (b.stick > 0) {
        // stuck to a wall: it slides down, then drops
        b.stick -= dt;
        b.pos.y -= dt * (0.05 + (2.5 - b.stick) * 0.12);
        if (b.stick <= 0) b.vel.set(0, -0.5, 0);
      } else if (!b.rest) {
        b.vel.y -= 9.8 * dt;
        b.pos.addScaledVector(b.vel, dt);
        const fy = this.floorY(b.pos.x, b.pos.z);
        if (fy < -5 && b.pos.y < -0.6) {
          g.fx.splash(b.pos, 0.4);
          this.gibs.splice(i, 1);
          continue;
        }
        const wall = g.d.city.collide.pushCircle(b.pos.x, b.pos.z, r, b.pos.y, (x) => x.kind === 'soft');
        if (wall) {
          b.pos.x += wall.dx;
          b.pos.z += wall.dz;
          const vn = b.vel.x * wall.nx + b.vel.z * wall.nz;
          if (vn < 0) {
            if (b.kind !== 'ice' && -vn > 2.5) {
              this.blood.wall(b.kind === 'brain' || b.kind === 'guts' ? 'burst' : 'drops', b.pos, wall.nx, wall.nz, 0.25 + b.s * 0.3, { roll: Math.random() * 6 });
              if (Math.random() < 0.5) this.blood.wall('run', b.pos, wall.nx, wall.nz, 0.35 + b.s * 0.35, { grow: 4 });
            }
            if ((b.kind === 'brain' || b.kind === 'guts' || b.kind === 'meat') && b.pos.y > 0.4 && Math.random() < 0.6) {
              b.stick = 1 + Math.random() * 3;
              b.vel.set(0, 0, 0);
              b.spin.set(0, 0, 0);
            } else {
              b.vel.x -= 1.4 * vn * wall.nx;
              b.vel.z -= 1.4 * vn * wall.nz;
            }
          }
        }
        if (b.pos.y < fy + r) {
          b.pos.y = fy + r;
          const hit = -b.vel.y;
          if ((!b.landed || hit > 3) && b.kind !== 'ice') {
            b.landed = true;
            if (hit > 1.5 && (b.kind !== 'eye' || Math.random() < 0.3)) this.splat(b.pos.x, b.pos.z, 0.14 + b.s * 0.28 * Math.random() + 0.1, Math.random() < 0.6 ? 'burst' : 'spray', yawFor(b.vel.x, b.vel.z));
          }
          const bouncy = b.kind === 'skull' || b.kind === 'bone' || b.kind === 'ice' || b.kind === 'eye' ? 0.38 : 0.14;
          b.vel.y = hit > 1.6 ? hit * bouncy : 0;
          b.vel.x *= bouncy > 0.2 ? 0.75 : 0.5;
          b.vel.z *= bouncy > 0.2 ? 0.75 : 0.5;
          b.spin.multiplyScalar(0.6);
          if (Math.hypot(b.vel.x, b.vel.z) < 0.25 && hit < 1.6) b.rest = true;
        } else if (b.t < 1.2 && b.kind !== 'ice' && b.kind !== 'eye' && Math.random() < 0.3) g.fx.blood(b.pos, b.vel.clone().multiplyScalar(0.25), 0.03);
        b.rot.x += b.spin.x * dt;
        b.rot.y += b.spin.y * dt;
        b.rot.z += b.spin.z * dt;
      }
      const life = b.kind === 'ice' ? 9 : 55;
      if (b.t > life || Math.abs(b.pos.x - P.x) + Math.abs(b.pos.z - P.z) > 240) {
        this.gibs.splice(i, 1);
        continue;
      }
      const im = this.pools[b.kind], n = count[b.kind]++;
      const s = b.s * Math.min(1, (life - b.t) / 3);
      im.setMatrixAt(n, M.compose(b.pos, Q.setFromEuler(b.rot), S.setScalar(Math.max(0.001, s))));
    }
    for (const k of KINDS) {
      const im = this.pools[k];
      if (im.count || count[k]) im.instanceMatrix.needsUpdate = true;
      im.count = count[k];
    }
  }

  private limbStep(dt: number, P: THREE.Vector3) {
    const g = this.g;
    for (let i = this.limbs.length - 1; i >= 0; i--) {
      const b = this.limbs[i];
      b.t += dt;
      if (!b.rest) {
        b.vel.y -= 9.8 * dt;
        b.pos.addScaledVector(b.vel, dt);
        const fy = this.floorY(b.pos.x, b.pos.z);
        const wall = g.d.city.collide.pushCircle(b.pos.x, b.pos.z, b.r, b.pos.y, (x) => x.kind === 'soft');
        if (wall) {
          b.pos.x += wall.dx;
          b.pos.z += wall.dz;
          const vn = b.vel.x * wall.nx + b.vel.z * wall.nz;
          if (vn < 0) {
            b.vel.x -= 1.4 * vn * wall.nx;
            b.vel.z -= 1.4 * vn * wall.nz;
            if (-vn > 2) this.blood.wall('burst', b.pos, wall.nx, wall.nz, 0.6, { roll: Math.random() * 6 });
          }
        }
        if (fy < -5 ? b.pos.y < -0.8 : b.pos.y < fy + b.r) {
          if (fy < -5) {
            g.fx.splash(b.pos, 1);
            b.t = 999;
          }
          b.pos.y = fy + b.r;
          const hit = -b.vel.y;
          if (hit > 1.5) {
            this.splat(b.pos.x, b.pos.z, 0.45 + Math.random() * 0.4, 'burst');
            if (!b.landed) g.audio.burst('thud', 0.35, b.pos.distanceTo(g.d.camera.position) * 0.6);
          }
          b.landed = true;
          b.vel.y = hit > 1.4 ? hit * 0.3 : 0;
          b.vel.x *= 0.7;
          b.vel.z *= 0.7;
          // (a head rolls)
          b.spin.multiplyScalar(0.62);
          if (Math.hypot(b.vel.x, b.vel.z) < 0.2 && hit < 1.4) {
            b.rest = true;
            this.splat(b.pos.x, b.pos.z, 0.7, 'pool', undefined, 8);
          }
        }
        const a = b.spin.length();
        if (a > 0.01) b.group.quaternion.premultiply(Q.setFromAxisAngle(S.copy(b.spin).divideScalar(a), a * dt));
        b.group.position.copy(b.pos);
      }
      if (b.gush > 0) {
        b.gush -= dt;
        if (Math.random() < dt * 60 * b.gush) g.fx.blood(b.pos, b.vel.clone().multiplyScalar(0.3).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2)), 0.045);
      }
      if (b.t > 60 || b.pos.distanceTo(P) > 240) {
        b.group.removeFromParent();
        this.limbs.splice(i, 1);
      }
    }
  }

  /** everything gone (the world reset) */
  clear() {
    for (const b of this.limbs) b.group.removeFromParent();
    this.limbs.length = this.gibs.length = this.gushes.length = 0;
    this.blood.clear();
  }
}
