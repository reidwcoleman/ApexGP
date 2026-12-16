import { CLOSE_PARS, ASIS, wearOf } from '../render/people';
import { NOISE_GLSL } from '../../people/shading';
import * as THREE from 'three';
import { noFarShadow } from '../world/sky';
import { Person, type Look, type PeopleKit } from '../../people/Humans';
import type { CollisionWorld } from '../physics/collide';
import { Ragdoll } from './ragdoll';
import { Wounds } from './wounds';
import { LITE } from '../lite/lite';
import { PLAIN } from '../world/cast';

export type Part = 'head' | 'armL' | 'armR' | 'legL' | 'legR';
/** the bone each part hangs from: shrunk to nothing, the part is gone */
export const PART_BONE: Record<Part, string> = { head: 'Bip01_Head', armL: 'Bip01_L_Forearm', armR: 'Bip01_R_Forearm', legL: 'Bip01_L_Calf', legR: 'Bip01_R_Calf' };

/**
 * A person in the street (the player or a pedestrian): one of the scanned Rocketbox bodies in
 * its own clothes (shirts dyed for variety), walking / jogging / running at the clip's speed,
 * knocked down when hit, and lying still when dead. Off their feet the body goes limp (ragdoll.ts):
 * it folds, tumbles, slides and comes to rest however it fell, and gets up from there.
 */

/** who the real (close) people can be: the same town as the crowd (world/cast.ts); the light renderer keeps to a few */
export const BODIES_M = ['Male_Adult_01', 'Male_Adult_14', 'Male_Adult_05', 'Male_Adult_08', 'Male_Adult_09', 'Male_Adult_15', 'Delivery_Male_01', ...(LITE ? [] : ['Male_Adult_12', 'Male_Adult_17', 'Male_Adult_04', 'Male_Adult_02', 'Business_Male_05', 'Wood_Male_01'])];
export const BODIES_F = ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_04', 'Sports_Female_02', ...(LITE ? [] : ['Female_Adult_03', 'Female_Adult_17', 'Female_Adult_08', 'Business_Female_01', 'Female_Adult_06'])];
const SHIRTS = [0xf4a7b9, 0x7fc8c4, 0xffffff, 0xf3e3c3, 0x2457c5, 0xff8a3d, 0x1d2a3a, 0xd8262f, 0x6c5ce7, 0x3a7d44, 0xffd23f, 0xe9e7e2];

export function randomLook(r: () => number, female?: boolean): Look {
  const f = female ?? r() < 0.45;
  const pool = f ? BODIES_F : BODIES_M, body = pool[Math.floor(r() * pool.length)];
  return {
    female: f,
    body,
    tone: r(),
    hair: 'none',
    hairColor: 0x2a1a10,
    top: 'tshirt',
    topColor: SHIRTS[Math.floor(r() * SHIRTS.length)],
    tint: r() < 0.6 && !PLAIN.has(body) ? 0.5 + r() * 0.4 : 0,
    bottom: 'none',
    bottomColor: 0x333333,
    height: 0.94 + r() * 0.1,
    build: 0.95 + r() * 0.12,
  };
}

export type HumanState = 'idle' | 'walk' | 'run' | 'flee' | 'down' | 'dead' | 'car' | 'aim' | 'cower';

export class Human {
  readonly person: Person;
  readonly wounds: Wounds;
  readonly root: THREE.Group;
  readonly pos = new THREE.Vector3();
  heading = 0;
  readonly vel = new THREE.Vector2();
  state: HumanState = 'idle';
  health = 100;
  /** knocked down: time left on the ground; fall direction */
  downT = 0;
  private fallAxis = new THREE.Vector3(1, 0, 0);
  /** limp: the body's points while it is off its feet */
  rag: Ragdoll | null = null;
  /** the pose it stood in when it went limp, and (getting up) the pose it lay in */
  private stood: THREE.Quaternion[] = [];
  private lay: THREE.Quaternion[] = [];
  private layQ = new THREE.Quaternion();
  private layP = new THREE.Vector3();
  private riseT = 0;
  private lastV = new THREE.Vector3();
  /** parts that have come off */
  readonly lost = new Set<Part>();
  /** things stuck on the body (wounds, stumps): taken off when it's somebody new */
  readonly stuck: THREE.Object3D[] = [];
  /** held still (frozen solid, blown up like a balloon): no moving, no animation; a knock breaks it */
  frozen = false;
  onShatter: ((h: Human) => void) | null = null;
  private clipName = '';
  readonly radius = 0.35;
  visible = true;
  /** ped AI data */
  ai: unknown = null;
  /** in a vehicle */
  vehicle: unknown = null;
  /** thrown through the air (hit by a car, a blast): vertical speed, and the tumble about the fall axis */
  airVy = 0;
  airborne = false;
  /** called when a thrown body comes down (speed it hit the ground at) */
  onLand: ((h: Human, vy: number) => void) | null = null;
  /** gone to pieces: the body is hidden, the gibs are elsewhere */
  gibbed = false;
  /** bled into a pool already (gore.ts); sent sky-high by the Yeet Cannon */
  bled = false;
  yeeted = false;
  /** bumped each time a pooled body is used again (so old effects let go of it) */
  life = 0;

  /** a recycled body back on its feet: none of the last one's gore */
  revive() {
    this.gibbed = this.bled = this.yeeted = this.airborne = this.frozen = false;
    this.airVy = 0;
    this.onShatter = null;
    this.stiffen();
    this.riseT = 0;
    for (const p of this.lost) this.person.bones[PART_BONE[p]]?.scale.setScalar(1);
    this.lost.clear();
    for (const o of this.stuck) o.removeFromParent();
    this.stuck.length = 0;
    this.wounds.clear();
    this.idleClip = 'idle';
    this.lie = false;
    this.root.scale.setScalar(1);
    this.root.visible = this.visible = true;
    this.life++;
  }

  /** go limp with this much speed (m/s) */
  private limp(vx: number, vy: number, vz: number) {
    if (this.rag || this.state === 'car') return;
    this.lie = false;
    const sk = this.person.skeleton.bones;
    if (this.riseT <= 0) for (let i = 0; i < sk.length; i++) (this.stood[i] ??= new THREE.Quaternion()).copy(sk[i].quaternion);
    this.riseT = 0;
    this.root.position.copy(this.pos);
    if (this.root.quaternion.lengthSq() < 0.5) this.root.quaternion.identity();
    this.rag = new Ragdoll(this.person, new THREE.Vector3(vx, vy, vz));
    this.lastV.set(vx, vy, vz);
  }

  /** out of the limp pose at once */
  private stiffen() {
    if (!this.rag) return;
    const sk = this.person.skeleton.bones;
    for (let i = 0; i < sk.length; i++) if (this.stood[i]) sk[i].quaternion.copy(this.stood[i]);
    this.rag = null;
  }

  /** back on their feet: from where they lie, over most of a second */
  private rise(floor: number) {
    const sk = this.person.skeleton.bones;
    for (let i = 0; i < sk.length; i++) (this.lay[i] ??= new THREE.Quaternion()).copy(sk[i].quaternion);
    this.layQ.copy(this.root.quaternion);
    this.layP.copy(this.root.position);
    const f = this.person.bones.Bip01_Head && this.rag ? this.rag.p[2].clone().sub(this.rag.p[0]) : new THREE.Vector3(0, 0, 1);
    this.heading = Math.atan2(f.x, f.z);
    this.stiffen();
    this.riseT = 0.95;
    this.pos.y = floor;
    this.airborne = false;
    this.airVy = 0;
    this.vel.set(0, 0);
  }

  /** dressed as somebody else: the look's own body was still downloading (story.recast puts it right) */
  readonly standin: boolean = false;

  /** animated every so many frames (a light renderer's far-off people), and the time owed */
  every = 1;
  private owed = 0;
  private tick = Math.floor(Math.random() * 6);

  constructor(kit: PeopleKit, look: Look, cheap = false) {
    if (look.body && !kit.avatars.has(look.body)) {
      const pool = (look.female ? BODIES_F : BODIES_M).filter((n) => kit.avatars.has(n));
      look = { ...look, body: pool[Math.floor(Math.random() * pool.length)], head: undefined };
      this.standin = true;
    }
    this.person = new Person(kit, look, cheap);
    this.wounds = new Wounds(this.person);
    // (out in this sun hair at a kart driver's gloss looks like a helmet)
    this.person.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.name?.startsWith('person-hair')) this.strands(m);
    });
    this.root = this.person.root;
    noFarShadow(this.root);
    this.root.userData.human = this;
    this.person.play('idle', { fade: 0, offset: Math.random() });
  }

  private hairU = { uHairC: { value: new THREE.Vector4() }, uSkull: { value: new THREE.Vector3() } };
  private strands(m: THREE.MeshStandardMaterial) {
    (m.roughness = 0.84), (m.envMapIntensity = 0.5);
    const lm = this.person.asset.lm.pos, hd = lm.Head ?? lm.neck_01;
    this.hairU.uSkull.value.set(0, hd.y + 0.085, hd.z + 0.01);
    const base = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      base.call(m, sh, r);
      Object.assign(sh.uniforms, this.hairU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRestH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestH = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('vec3 q0 = dFdx( - vViewPosition )', 'normal = pplRound(normal, vRestH, uSkull, -vViewPosition);\n  vec3 q0 = dFdx( - vViewPosition )')
        .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nuniform vec4 uHairC;\nuniform vec3 uSkull;\nvarying vec3 vRestH;\n${NOISE_GLSL}\n${CLOSE_PARS}`)
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = pplHair(diffuseColor.rgb, map, vMapUv, uHairC, length(fwidth(vViewPosition)));')
        // (the strands catch the light one by one, so the shine breaks up instead of lying in a band)
        .replace('gHairTint = diffuseColor.rgb * 1.3;\n  gHairShift = 0.0;', 'gHairTint = diffuseColor.rgb * 1.1;\n  gHairShift = (apNoise(vec3(vMapUv.x * 18.0, vMapUv.y * 420.0, 2.0)) - 0.5) * 0.5;');
    };
    m.customProgramCacheKey = () => key + '-sw2';
  }
  /** one number that says what they have on (0: the look's own) */
  seed = 0;
  wear(seed: number, plain: boolean, hat = plain) {
    this.seed = seed;
    const w = seed ? wearOf(seed, plain, hat) : ASIS;
    this.wounds.wear(w);
    this.hairU.uHairC.value.copy(w.hair);
    return w;
  }

  get alive() {
    return this.state !== 'dead';
  }

  /** move with a desired velocity (m/s, world xz), collide, animate */
  move(dt: number, want: THREE.Vector2, world: CollisionWorld | null, groundY: (x: number, z: number) => number, accel = 12) {
    if (this.frozen) {
      this.vel.set(0, 0);
      return;
    }
    if (this.rag) {
      this.flop(dt, world, groundY);
      return;
    }
    if (this.state === 'dead' || this.state === 'down' || this.state === 'car' || this.riseT > 0) {
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 6));
    } else {
      const k = Math.min(1, accel * dt);
      this.vel.x += (want.x - this.vel.x) * k;
      this.vel.y += (want.y - this.vel.y) * k;
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.y * dt;
    if (world && this.state !== 'car') {
      const hit = world.pushCircle(this.pos.x, this.pos.z, this.radius, this.pos.y + 0.2);
      if (hit) {
        this.pos.x += hit.dx;
        this.pos.z += hit.dz;
        const vn = this.vel.x * hit.nx + this.vel.y * hit.nz;
        if (vn < 0) {
          this.vel.x -= vn * hit.nx;
          this.vel.y -= vn * hit.nz;
        }
      }
    }
    const gy = groundY(this.pos.x, this.pos.z);
    const floor = Math.max(gy, this.kerb);
    // kerbs: step up onto sidewalks
    this.pos.y += (floor - this.pos.y) * Math.min(1, dt * 14);
    const sp = this.vel.length();
    if ((sp > 0.3 || this.face !== null) && this.state !== 'down' && this.state !== 'dead') {
      const h = this.face ?? Math.atan2(this.vel.x, this.vel.y);
      let d = h - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 10);
    }
    this.animate(dt, sp);
  }

  /** limp: the ragdoll does the moving; what the game does to vel / airVy in between is a shove to it */
  private flop(dt: number, world: CollisionWorld | null, groundY: (x: number, z: number) => number) {
    const r = this.rag!;
    const lv = this.lastV;
    const dx = this.vel.x - lv.x, dz = this.vel.y - lv.z, dy = this.airVy - lv.y;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-3) r.shove(dx, dy, dz);
    const kerb = this.kerb;
    const floorAt = (x: number, z: number) => {
      const g = groundY(x, z);
      return g < -2 ? -2.2 : Math.max(g, kerb);
    };
    r.step(dt, floorAt, world);
    if (!r.asleep) {
      r.velocity(lv);
      this.vel.set(lv.x, lv.z);
      this.airVy = lv.y;
      const c = r.p[0];
      this.pos.set(c.x, Math.max(r.low, floorAt(c.x, c.z)), c.z);
      const was = this.airborne;
      this.airborne = !r.grounded;
      if (r.hit > 1.2 && (was || r.t < 2)) this.onLand?.(this, r.hit);
      if (this.visible) r.pose();
    } else {
      lv.set(0, 0, 0);
      this.vel.set(0, 0);
      this.airVy = 0;
      this.airborne = false;
    }
    if (this.state === 'down') {
      if (r.grounded) this.downT -= dt;
      if (this.downT <= 0 && this.alive) {
        this.state = 'idle';
        this.rise(Math.max(groundY(this.pos.x, this.pos.z), kerb));
      }
    }
  }

  /** the sidewalk's height under the person (set by the game from the city) */
  kerb = 0;

  /** flat on their back (on a towel): which way their head points is `heading` turned round */
  lie = false;

  /** which way to look whatever way they are going (an officer backing off with a gun on you), or null: where they're headed */
  face: number | null = null;

  /** something to do while standing about (a dance, a cheer) */
  idleClip = 'idle';

  private animate(dt: number, sp: number) {
    const p = this.person;
    if (this.state === 'down' && !this.rag) {
      this.downT -= dt;
      if (this.downT <= 0) this.state = 'idle';
    }
    let clip = this.idleClip;
    if (this.state === 'cower' || this.riseT > 0.3) clip = 'crouch';
    else if (this.state === 'car') clip = 'sit';
    else if (sp > 4.2) clip = 'run';
    else if (sp > 2.0) clip = 'jog';
    else if (sp > 0.25) clip = 'walk';
    if (this.state === 'dead' || this.state === 'down') clip = 'idle';
    if (clip !== this.clipName) {
      this.clipName = clip;
      p.play(clip, { fade: this.riseT > 0.3 ? 0 : 0.25 });
    }
    if (clip === 'walk' || clip === 'jog' || clip === 'run') {
      const cs = clip === 'walk' ? 1.01 : clip === 'jog' ? 2.41 : 2.88;
      const a = (p as unknown as { current: THREE.AnimationAction | null }).current;
      if (a) a.timeScale = THREE.MathUtils.clamp(sp / cs, 0.55, 1.8);
    }
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.heading, 0);
    if (this.lie) {
      this.root.rotation.set(-Math.PI / 2, this.heading, 0, 'YXZ');
      this.root.position.x += Math.sin(this.heading) * 0.9;
      this.root.position.z += Math.cos(this.heading) * 0.9;
      this.root.position.y += 0.11;
    } else if (this.root.rotation.order !== 'XYZ') this.root.rotation.set(0, this.heading, 0, 'XYZ');
    if (this.visible) {
      this.owed += dt;
      if (this.every <= 1 || this.riseT > 0 || !(++this.tick % this.every)) {
        p.update(Math.min(0.2, this.owed));
        this.owed = 0;
      }
    }
    if (this.riseT > 0) {
      // blend from how they lay to how they stand
      this.riseT -= dt;
      const k = THREE.MathUtils.smoothstep(1 - this.riseT / 0.95, 0, 0.85);
      if (k < 1) {
        const sk = p.skeleton.bones;
        for (let i = 0; i < sk.length; i++) if (this.lay[i]) sk[i].quaternion.slerpQuaternions(this.lay[i], _q.copy(sk[i].quaternion), k);
        this.root.quaternion.slerpQuaternions(this.layQ, _q.copy(this.root.quaternion), k);
        this.root.position.lerpVectors(this.layP, this.pos, k);
        this.root.updateMatrixWorld(true);
      }
    }
  }

  /** sitting in a car: the seat pose, animated in the car's frame */
  seated(dt: number) {
    if (this.clipName !== 'sit') {
      this.clipName = 'sit';
      this.person.play('sit', { fade: 0.2 });
    }
    this.person.update(dt);
  }

  /** knocked down (hit by a car, punched): goes limp, pushed that way */
  knock(dx: number, dz: number, force: number, kill = false) {
    if (this.state === 'dead') return;
    if (this.frozen) return this.crack();
    const l = Math.hypot(dx, dz) || 1;
    this.fallAxis.set(dz / l, 0, -dx / l);
    this.health -= kill ? 999 : force * 6;
    const vx = (dx / l) * force, vz = (dz / l) * force;
    // (what the push adds, not what's left of their run)
    if (!this.rag) this.limp(this.vel.x * 0.5, 0, this.vel.y * 0.5);
    this.vel.set(this.lastV.x + vx, this.lastV.z + vz);
    if (this.health <= 0) this.state = 'dead';
    else {
      this.state = 'down';
      this.downT = 1.6 + Math.random() * 1.6;
    }
    // off their feet: the top goes with the push, the feet stay
    this.rag?.spin(this.fallAxis.x * Math.min(5, 1.2 + force * 0.5), (Math.random() - 0.5) * 2, this.fallAxis.z * Math.min(5, 1.2 + force * 0.5));
  }

  /** thrown up into the air (a car at speed, a blast): up at vy m/s, tumbling */
  launch(vy: number, spin = 6) {
    if (this.frozen) return this.crack();
    if (!this.rag) {
      this.limp(this.vel.x, 0, this.vel.y);
      if (this.alive && this.state !== 'down') {
        this.state = 'down';
        this.downT = 2.5;
      }
    }
    this.airborne = true;
    this.airVy = Math.max(this.airVy, vy);
    const s = spin * (0.6 + Math.random() * 0.7);
    this.rag?.spin(this.fallAxis.x * s, (Math.random() - 0.5) * s, this.fallAxis.z * s);
  }

  private crack() {
    this.frozen = false;
    const f = this.onShatter;
    this.onShatter = null;
    f?.(this);
  }

  /** a part comes off: the bone it hangs from shrinks away (gore.ts throws the part itself) */
  sever(part: Part) {
    if (this.lost.has(part)) return false;
    const b = this.person.bones[PART_BONE[part]];
    if (!b) return false;
    b.scale.setScalar(1e-3);
    this.lost.add(part);
    return true;
  }

  kill(dx = 0, dz = 1) {
    this.knock(dx, dz, 1.5, true);
  }

  dispose() {
    for (const o of this.stuck) o.removeFromParent();
    this.root.removeFromParent();
    this.person.dispose();
  }
}

const _q = new THREE.Quaternion();
