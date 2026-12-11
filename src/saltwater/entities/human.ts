import * as THREE from 'three';
import { noFarShadow } from '../world/sky';
import { Person, type Look, type PeopleKit } from '../../people/Humans';
import type { CollisionWorld } from '../physics/collide';

/**
 * A person in the street (the player or a pedestrian): one of the scanned Rocketbox bodies in
 * its own clothes (shirts dyed for variety), walking / jogging / running at the clip's speed,
 * knocked down when hit, and lying still when dead.
 */

export const BODIES_M = ['Male_Adult_01', 'Male_Adult_14', 'Male_Adult_05', 'Male_Adult_08', 'Male_Adult_09', 'Male_Adult_15', 'Delivery_Male_01'];
export const BODIES_F = ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_04', 'Sports_Female_02'];
const SHIRTS = [0xf4a7b9, 0x7fc8c4, 0xffffff, 0xf3e3c3, 0x2457c5, 0xff8a3d, 0x1d2a3a, 0xd8262f, 0x6c5ce7, 0x3a7d44, 0xffd23f, 0xe9e7e2];

export function randomLook(r: () => number, female?: boolean): Look {
  const f = female ?? r() < 0.45;
  const pool = f ? BODIES_F : BODIES_M;
  return {
    female: f,
    body: pool[Math.floor(r() * pool.length)],
    tone: r(),
    hair: 'none',
    hairColor: 0x2a1a10,
    top: 'tshirt',
    topColor: SHIRTS[Math.floor(r() * SHIRTS.length)],
    tint: r() < 0.6 ? 0.5 + r() * 0.4 : 0,
    bottom: 'none',
    bottomColor: 0x333333,
    height: 0.94 + r() * 0.1,
    build: 0.95 + r() * 0.12,
  };
}

export type HumanState = 'idle' | 'walk' | 'run' | 'flee' | 'down' | 'dead' | 'car' | 'aim' | 'cower';

export class Human {
  readonly person: Person;
  readonly root: THREE.Group;
  readonly pos = new THREE.Vector3();
  heading = 0;
  readonly vel = new THREE.Vector2();
  state: HumanState = 'idle';
  health = 100;
  /** knocked down: time left on the ground; fall direction */
  downT = 0;
  private fall = 0;
  private fallAxis = new THREE.Vector3(1, 0, 0);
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
  private tumble = 0;
  private tumbleRate = 0;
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
    this.gibbed = this.bled = this.yeeted = this.airborne = false;
    this.airVy = 0;
    this.tumble = this.tumbleRate = 0;
    this.root.visible = this.visible = true;
    this.life++;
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
    this.root = this.person.root;
    noFarShadow(this.root);
    this.root.userData.human = this;
    this.person.play('idle', { fade: 0, offset: Math.random() });
  }

  get alive() {
    return this.state !== 'dead';
  }

  /** move with a desired velocity (m/s, world xz), collide, animate */
  move(dt: number, want: THREE.Vector2, world: CollisionWorld | null, groundY: (x: number, z: number) => number, accel = 12) {
    if (this.airborne) {
      // through the air: no grip, a little drag
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 0.25));
    } else if (this.state === 'dead' || this.state === 'down' || this.state === 'car') {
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
    if (this.airborne) {
      this.airVy -= 9.8 * dt;
      this.pos.y += this.airVy * dt;
      this.tumble += this.tumbleRate * dt;
      if (this.pos.y <= floor && this.airVy < 0) {
        this.pos.y = floor;
        const hitV = -this.airVy;
        if (hitV > 4.5) {
          // a bounce
          this.airVy = hitV * 0.28;
          this.tumbleRate *= 0.5;
          this.vel.multiplyScalar(0.55);
        } else {
          this.airVy = 0;
          this.airborne = false;
        }
        this.onLand?.(this, hitV);
      }
    } else {
      // kerbs: step up onto sidewalks
      this.pos.y += (floor - this.pos.y) * Math.min(1, dt * 14);
      // settle the last of the tumble to the nearest whole turn
      if (this.tumble !== 0) {
        const tgt = Math.round(this.tumble / (Math.PI * 2)) * Math.PI * 2;
        this.tumble += (tgt - this.tumble) * Math.min(1, dt * 10);
        if (Math.abs(tgt - this.tumble) < 0.01) this.tumble = 0;
      }
    }
    const sp = this.vel.length();
    if (sp > 0.3 && this.state !== 'down' && this.state !== 'dead') {
      const h = Math.atan2(this.vel.x, this.vel.y);
      let d = h - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 10);
    }
    this.animate(dt, sp);
  }

  /** the sidewalk's height under the person (set by the game from the city) */
  kerb = 0;

  private animate(dt: number, sp: number) {
    const p = this.person;
    if (this.state === 'down' || this.state === 'dead') {
      this.fall = Math.min(1, this.fall + dt * 3.2);
      if (this.state === 'down') {
        this.downT -= dt;
        if (this.downT <= 0) {
          this.state = 'idle';
        }
      }
    } else if (this.fall > 0) {
      this.fall = Math.max(0, this.fall - dt * 1.6);
    }
    let clip = 'idle';
    if (this.state === 'cower') clip = 'crouch';
    else if (this.state === 'car') clip = 'sit';
    else if (sp > 4.2) clip = 'run';
    else if (sp > 2.0) clip = 'jog';
    else if (sp > 0.25) clip = 'walk';
    if (this.state === 'dead' || this.state === 'down') clip = 'idle';
    if (clip !== this.clipName) {
      this.clipName = clip;
      p.play(clip, { fade: 0.25 });
    }
    if (clip === 'walk' || clip === 'jog' || clip === 'run') {
      const cs = clip === 'walk' ? 1.01 : clip === 'jog' ? 2.41 : 2.88;
      const a = (p as unknown as { current: THREE.AnimationAction | null }).current;
      if (a) a.timeScale = THREE.MathUtils.clamp(sp / cs, 0.55, 1.8);
    }
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.heading, 0);
    if (this.fall > 0) {
      // tip over about the fall axis (a body falling flat), pivoting at the feet
      const q = new THREE.Quaternion().setFromAxisAngle(this.fallAxis, (this.fall * Math.PI) / 2 * 0.98 + this.tumble);
      this.root.quaternion.premultiply(q);
      this.root.position.y += 0.12 * this.fall;
    }
    if (!this.visible) return;
    this.owed += dt;
    if (this.every > 1 && ++this.tick % this.every) return;
    p.update(Math.min(0.2, this.owed));
    this.owed = 0;
  }

  /** sitting in a car: the seat pose, animated in the car's frame */
  seated(dt: number) {
    if (this.clipName !== 'sit') {
      this.clipName = 'sit';
      this.person.play('sit', { fade: 0.2 });
    }
    this.person.update(dt);
  }

  /** knocked down (hit by a car, punched): falls away from the push */
  knock(dx: number, dz: number, force: number, kill = false) {
    if (this.state === 'dead') return;
    const l = Math.hypot(dx, dz) || 1;
    // fall forward along the push: rotate about the axis perpendicular to it
    this.fallAxis.set(dz / l, 0, -dx / l);
    this.vel.set((dx / l) * force, (dz / l) * force);
    this.health -= kill ? 999 : force * 6;
    if (this.health <= 0) {
      this.state = 'dead';
    } else {
      this.state = 'down';
      this.downT = 2.5 + Math.random() * 2;
    }
  }

  /** thrown up into the air (a car at speed, a blast): up at vy m/s, tumbling */
  launch(vy: number, spin = 6) {
    this.airborne = true;
    this.airVy = Math.max(this.airVy, vy);
    this.pos.y += 0.05;
    this.tumbleRate = spin * (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.6);
  }

  kill(dx = 0, dz = 1) {
    this.knock(dx, dz, 1.5, true);
  }

  dispose() {
    this.root.removeFromParent();
    this.person.dispose();
  }
}
