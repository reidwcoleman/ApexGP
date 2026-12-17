import * as THREE from 'three';
import type { Game } from './game';
import type { Vehicle } from '../entities/vehicle';
import { Human } from '../entities/human';
import { Armed, type Kind } from './armed';

/**
 * The people on your side: for a bank job or a mission two or three of them keep up with you, hold a room, shoot back
 * at whoever is shooting at you, and pile into the car when you drive.
 */
export interface MateSpec {
  id: string;
  name: string;
  body: string;
  top: number;
  tone: number;
  female?: boolean;
  gun: Kind;
  /** what they bring to a job, in a few words */
  good: string;
}

export const MATES: MateSpec[] = [
  { id: 'rosa', name: 'Rosa', body: 'Female_Adult_04', female: true, top: 0x1b1d22, tone: 0.5, gun: 'smg', good: 'Steady hands. The drill goes a third faster' },
  { id: 'deke', name: 'Deke', body: 'Male_Adult_14', top: 0x22262c, tone: 0.75, gun: 'carbine', good: 'Used to be a marine. Keeps the police back' },
  { id: 'moth', name: 'Moth', body: 'Male_Adult_01', top: 0x2b3038, tone: 0.25, gun: 'pistol', good: 'Carries a second bag' },
];

interface Mate {
  spec: MateSpec;
  h: Human;
  arm: Armed;
  fireT: number;
  car: Vehicle | null;
  /** told to stand here */
  post: { x: number; z: number; face?: { x: number; z: number } } | null;
  hurt: number;
  stuck: number;
  /** told there is no seat for them in this car */
  told?: boolean;
  aim: THREE.Vector3 | null;
  /** shooting at somebody */
  foe: boolean;
}

export class Crew {
  readonly mates: Mate[] = [];
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();

  constructor(private g: Game) {}

  has(id: string) {
    return this.mates.some((m) => m.spec.id === id);
  }

  /** they turn up beside you */
  hire(ids: string[], at: { x: number; z: number }) {
    ids.forEach((id, i) => {
      const spec = MATES.find((m) => m.id === id);
      if (!spec || this.has(id)) return;
      const h = new Human(this.g.d.people, { female: !!spec.female, body: spec.body, tone: spec.tone, hair: 'none', hairColor: 0x1a1410, top: 'tshirt', topColor: spec.top, tint: 0.85, bottom: 'none', bottomColor: 0x16181c, height: 1, build: 1 });
      const a = this.g.me.heading + Math.PI + (i - (ids.length - 1) / 2) * 0.8;
      const x = at.x + Math.sin(a) * 2, z = at.z + Math.cos(a) * 2;
      h.pos.set(x, this.g.kerbY(x, z), z);
      h.heading = this.g.me.heading;
      h.health = 400;
      this.g.d.scene.add(h.root);
      this.mates.push({ spec, h, arm: new Armed(h, spec.gun), fireT: 0.5 + i * 0.4, car: null, post: null, hurt: 0, stuck: 0, aim: null, foe: false });
    });
  }

  dismiss() {
    for (const m of this.mates) {
      m.arm.dispose();
      m.h.dispose();
    }
    this.mates.length = 0;
  }

  post(id: string, at: { x: number; z: number; face?: { x: number; z: number } } | null) {
    const m = this.mates.find((q) => q.spec.id === id);
    if (m) m.post = at;
  }

  say(id: string, line: string, secs = 3.2) {
    const m = this.mates.find((q) => q.spec.id === id) ?? this.mates[0];
    if (m) this.g.say(m.spec.name, line, secs);
  }
  any(): string | null {
    return this.mates.length ? this.mates[Math.floor(Math.random() * this.mates.length)].spec.id : null;
  }
  get aboard() {
    return this.mates.every((m) => m.car && m.car === this.g.inCar);
  }

  private seat(m: Mate, car: Vehicle, k: number) {
    m.car = car;
    m.told = false;
    m.arm.dispose();
    m.h.state = 'car';
    car.body.add(m.h.root);
    // beside you, then the two behind
    car.seatAt(k + 1, m.h.root.position);
    m.h.root.rotation.set(0, 0, 0);
  }
  private unseat(m: Mate, k: number) {
    const car = m.car!;
    m.car = null;
    this.g.d.scene.add(m.h.root);
    m.h.root.rotation.set(0, 0, 0);
    const s = k === 2 ? 1 : -1, fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), back = k ? -0.9 : 0.2;
    m.h.pos.set(car.pos.x + fz * 1.7 * s + fx * back, 0, car.pos.z - fx * 1.7 * s + fz * back);
    m.h.state = 'idle';
  }

  update(dt: number) {
    if (!this.mates.length) return;
    const g = this.g, me = g.player.pos, scene = g.d.scene, cam = g.d.camera.position;
    const foes = [...g.police.officers, ...g.story.gang.filter((q) => q.alert).map((q) => q.h), ...g.gangs.members.filter((q) => q.alert).map((q) => q.h)].filter((h) => h.alive && h.state !== 'down');
    this.mates.forEach((m, k) => {
      const h = m.h;
      if (m.car) {
        h.seated(dt);
        if (g.inCar !== m.car) return this.unseat(m, k);
        // out of the window at whoever is behind
        m.fireT -= dt;
        if (m.fireT <= 0) {
          m.fireT = 0.9 + Math.random() * 1.2;
          const c = g.police.cops.filter((q) => q.state === 'chase' && q.car.health > 0 && q.car.pos.distanceTo(me) < 34).sort((a, b) => a.car.pos.distanceTo(me) - b.car.pos.distanceTo(me))[0];
          if (c && g.los(me, c.car.pos)) {
            const from = m.car.pos.clone().add(new THREE.Vector3(0, 1.15, 0)), hit = Math.random() < 0.5;
            g.police.onShoot?.(from, c.car.pos.clone().setY(c.car.pos.y + 0.9), hit);
            if (hit) {
              c.car.health -= 70;
              if (Math.random() < (m.spec.id === 'deke' ? 0.16 : 0.08)) g.police.hitCrew(c.car);
            }
          }
        }
        return;
      }
      // into the car with you
      if (g.inCar) {
        const d = h.pos.distanceTo(g.inCar.pos);
        m.stuck += dt;
        // (a two-seater takes you and one of them: the rest are told so, and wait)
        if (k + 2 > g.inCar.seats) {
          if (!m.told) (m.told = true), g.hud.toast(`${m.spec.name} needs a back seat. This one only takes two.`, 4);
        } else if (d < 3.6 || m.stuck > 5 || (g.inCar.speed > 5 && m.stuck > 0.8)) {
          m.stuck = 0;
          return this.seat(m, g.inCar, k);
        }
      }
      // ---- who to shoot at
      let foe: Human | null = null, fd = 42;
      for (const f of foes) {
        const d = f.pos.distanceTo(h.pos);
        if (d < fd && g.los(h.pos, f.pos)) (fd = d), (foe = f);
      }
      const want = new THREE.Vector2();
      // (no seat for them: they wait at the kerb beside it, never in the middle of the car)
      const left = g.inCar && k + 2 > g.inCar.seats, c = g.inCar;
      const to = left && c ? this.v.set(c.pos.x + Math.cos(c.yaw) * (c.halfW + 1.3), 0, c.pos.z - Math.sin(c.yaw) * (c.halfW + 1.3)).addScaledVector(this.v2.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)), -1.2 * k) : c ? c.pos : m.post ? this.v.set(m.post.x, 0, m.post.z) : me;
      const lead = m.post || c ? 0.5 : 2.4 + k * 0.9, dx = to.x - h.pos.x, dz = to.z - h.pos.z, d = Math.hypot(dx, dz);
      const via = g.banks.through(h.pos, to);
      if (via) want.set(via.x - h.pos.x, via.z - h.pos.z).setLength(4.4);
      else if (d > lead) want.set(dx, dz).setLength(d > 9 || g.inCar ? 5.4 : d > 4 ? 3.4 : 1.6);
      // (apart from each other)
      for (const o of this.mates) if (o !== m && !o.car) {
        const q = h.pos.distanceTo(o.h.pos);
        if (q < 1.1 && q > 0.01) want.x += ((h.pos.x - o.h.pos.x) / q) * 1.2, (want.y += ((h.pos.z - o.h.pos.z) / q) * 1.2);
      }
      if (d > 55 && !m.post) {
        // left behind: round the corner and there again
        const a = g.camYaw, x = me.x + Math.sin(a) * 9 + (k - 1), z = me.z + Math.cos(a) * 9;
        h.pos.set(x, g.kerbY(x, z), z);
      }
      if (want.lengthSq() > 0.1) h.heading = turn(h.heading, Math.atan2(want.x, want.y), dt * 9);
      m.aim = null;
      m.foe = !!foe;
      if (foe) {
        h.heading = turn(h.heading, Math.atan2(foe.pos.x - h.pos.x, foe.pos.z - h.pos.z), dt * 12);
        m.aim = this.v.copy(foe.pos).setY(foe.pos.y + 1.25).clone();
        want.multiplyScalar(0.6);
        if ((m.fireT -= dt) <= 0) {
          m.fireT = (m.spec.id === 'deke' ? 0.5 : 0.8) + Math.random() * 0.7;
          const hit = Math.random() < (m.spec.id === 'deke' ? 0.5 : 0.32) - fd * 0.004;
          m.arm.fired();
          g.police.onShoot?.(m.arm.muzzle(), m.aim.clone(), hit);
          if (hit) {
            foe.health -= 38;
            const ux = (foe.pos.x - h.pos.x) / fd, uz = (foe.pos.z - h.pos.z) / fd;
            if (foe.health <= 0) foe.knock(ux, uz, 3, true);
            else foe.vel.set(ux, uz);
          }
        }
      } else if (m.post?.face && d < 1) {
        h.heading = turn(h.heading, Math.atan2(m.post.face.x - h.pos.x, m.post.face.z - h.pos.z), dt * 8);
        m.aim = new THREE.Vector3(m.post.face.x, h.pos.y + 1.2, m.post.face.z);
      }
      h.kerb = g.kerbY(h.pos.x, h.pos.z);
      h.move(dt, want, g.d.city.collide, g.groundY);
      m.arm.pose(dt, scene, g.arsenal, m.aim, cam);
    });
  }
}

export function turn(a: number, to: number, k: number) {
  const d = Math.atan2(Math.sin(to - a), Math.cos(to - a));
  return a + THREE.MathUtils.clamp(d, -k, k);
}
