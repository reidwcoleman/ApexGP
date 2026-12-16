import * as THREE from 'three';
import type { PeopleKit, Look } from '../../people/Humans';
import { Human } from '../entities/human';
import type { Vehicle } from '../entities/vehicle';
import type { CollisionWorld } from '../physics/collide';

/**
 * The story's people and staging: the named cast standing where the story needs them (and
 * riding in your car), the Harbor Kings' gunmen, and cutscenes (letterboxed camera shots with
 * lines of dialogue, skippable).
 */

export interface Character {
  name: string;
  look: Look;
}

const look = (body: string, female: boolean, topColor: number, tone: number, height = 1): Look => ({
  female,
  body,
  tone,
  hair: 'none',
  hairColor: 0x2a1a10,
  top: 'tshirt',
  topColor,
  tint: 0.75,
  bottom: 'none',
  bottomColor: 0x222222,
  height,
  build: 1,
});

export const CAST: Record<string, Character> = {
  dahlia: { name: 'Dahlia', look: look('Female_Adult_02', true, 0x1d2a3a, 0.45, 1.02) },
  teo: { name: 'Teo', look: look('Male_Adult_09', false, 0xe9e7e2, 0.7) },
  bram: { name: 'Bram', look: look('Male_Adult_15', false, 0xd8262f, 0.3, 1.04) },
  silas: { name: 'Silas Crane', look: look('Male_Adult_05', false, 0x101214, 0.2, 1.05) },
  clerk: { name: 'Motel clerk', look: look('Male_Adult_01', false, 0xf3e3c3, 0.5) },
  guest: { name: 'The guest', look: look('Male_Adult_14', false, 0xffffff, 0.15) },
};

const GANG_BODIES = ['Male_Adult_08', 'Male_Adult_14', 'Male_Adult_01', 'Male_Adult_15', 'Delivery_Male_01'];
const GANG_SHIRTS = [0x101214, 0x1d2a3a, 0x2f3236, 0x0d0d0f];

export interface Shot {
  cam: [number, number, number];
  at: [number, number, number];
  /** the camera drifts to here over the shot */
  to?: [number, number, number];
  secs: number;
  who?: string;
  line?: string;
}

interface Actor {
  h: Human;
  car: Vehicle | null;
  walkTo: THREE.Vector2 | null;
}

export interface Gunman {
  h: Human;
  fireT: number;
  alert: boolean;
  home: THREE.Vector2;
  strafe: number;
  boss: boolean;
  /** how sure they are that somebody is there, 0..1 (only while they are unaware: `unaware`) */
  wary?: number;
  /** where they walk to and fro */
  beat?: THREE.Vector2;
}

export class Director {
  readonly actors = new Map<string, Actor>();
  readonly gang: Gunman[] = [];
  /** they don't know you are coming: they see only what is in front of them, and hear (hear()) */
  unaware = false;
  /** somebody has raised the alarm */
  get alarm() {
    return this.gang.some((g) => g.alert);
  }
  /** a noise at `at` that carries r metres */
  hear(at: THREE.Vector3, r: number) {
    for (const g of this.gang) if (g.h.alive && !g.alert && g.h.pos.distanceTo(at) < r) g.alert = true;
  }
  /** the cutscene playing, if any */
  cut: { shots: Shot[]; i: number; t: number; said: number } | null = null;
  private bars: HTMLDivElement;
  private r = Math.random;
  /** a gunman fires: (from, at, hit) */
  onShoot: ((from: THREE.Vector3, at: THREE.Vector3, hit: boolean) => void) | null = null;

  constructor(
    private kit: PeopleKit,
    private scene: THREE.Scene,
    private world: CollisionWorld,
    private groundY: (x: number, z: number) => number,
    private kerbY: (x: number, z: number) => number,
  ) {
    this.bars = document.createElement('div');
    this.bars.innerHTML = `<style>
      .sw-bars { position: fixed; inset: 0; pointer-events: none; z-index: 12; opacity: 0; transition: opacity .5s; }
      .sw-bars.on { opacity: 1; }
      .sw-bars::before, .sw-bars::after { content: ''; position: absolute; left: 0; right: 0; height: 13vh; background: #000; }
      .sw-bars::before { top: 0; } .sw-bars::after { bottom: 0; }
      .sw-bars .skip { position: absolute; z-index: 1; right: 22px; bottom: calc(13vh + 12px); font: 600 13px/1 Barlow, sans-serif; color: #fff; opacity: .6; letter-spacing: .08em; }
      .sw-bars .sub { position: absolute; z-index: 1; left: 50%; bottom: 3.4vh; transform: translateX(-50%); width: min(1100px, 90vw); text-align: center; color: #fff; font: 500 clamp(17px, 1.9vw, 25px)/1.3 Barlow, sans-serif; text-shadow: 0 2px 6px #000; }
      .sw-bars .sub b { color: #ffd166; font-weight: 800; margin-right: .4em; }
    </style><div class="sw-bars"><div class="skip">SPACE to skip</div><div class="sub"></div></div>`;
    document.body.appendChild(this.bars);
  }

  // ----------------------------------------------------------------- cast
  /** put a named character in the world (or move them if they're already there) */
  place(id: string, x: number, z: number, heading = 0): Human {
    let a = this.actors.get(id);
    if (!a) {
      const c = CAST[id];
      const h = new Human(this.kit, c.look);
      this.scene.add(h.root);
      a = { h, car: null, walkTo: null };
      this.actors.set(id, a);
    }
    this.unseat(id);
    a.h.pos.set(x, this.kerbY(x, z), z);
    a.h.heading = heading;
    a.h.state = 'idle';
    a.walkTo = null;
    return a.h;
  }

  remove(id: string) {
    const a = this.actors.get(id);
    if (!a) return;
    a.h.dispose();
    this.actors.delete(id);
  }

  /** everybody has loaded: whoever was played by a stand-in gets their own face */
  recast() {
    for (const [id, a] of this.actors) {
      if (!a.h.standin) continue;
      const { pos, heading, state } = a.h;
      const car = a.car;
      const at = pos.clone();
      a.h.dispose();
      this.actors.delete(id);
      this.place(id, at.x, at.z, heading).state = state;
      if (car) this.seat(id, car);
    }
  }

  actor(id: string): Human | null {
    return this.actors.get(id)?.h ?? null;
  }

  /** walk a character to a point */
  walk(id: string, x: number, z: number) {
    const a = this.actors.get(id);
    if (a && !a.car) a.walkTo = new THREE.Vector2(x, z);
  }

  /** ride in a car's passenger seat */
  seat(id: string, car: Vehicle) {
    const a = this.actors.get(id);
    if (!a) return;
    a.car = car;
    a.walkTo = null;
    a.h.state = 'car';
    car.body.add(a.h.root);
    car.seatLocal(a.h.root.position);
    a.h.root.position.x = -a.h.root.position.x;
    a.h.root.rotation.set(0, 0, 0);
  }

  unseat(id: string) {
    const a = this.actors.get(id);
    if (!a || !a.car) return;
    const car = a.car;
    a.car = null;
    this.scene.add(a.h.root);
    a.h.root.rotation.set(0, 0, 0);
    // out of the passenger door
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    a.h.pos.set(car.pos.x - fz * 1.6, 0, car.pos.z + fx * 1.6);
    a.h.state = 'idle';
  }

  seatedIn(id: string): Vehicle | null {
    return this.actors.get(id)?.car ?? null;
  }

  // ----------------------------------------------------------------- the gang
  /** gunmen at these spots; the first is the boss when boss is set */
  spawnGang(spots: { x: number; z: number }[], boss = false, unaware = false) {
    this.unaware = unaware;
    spots.forEach((p, k) => {
      const isBoss = boss && k === 0;
      const lk = isBoss ? CAST.silas.look : look(GANG_BODIES[k % GANG_BODIES.length], false, GANG_SHIRTS[k % GANG_SHIRTS.length], this.r(), 0.98 + this.r() * 0.06);
      const h = new Human(this.kit, lk);
      h.pos.set(p.x, this.kerbY(p.x, p.z), p.z);
      h.heading = this.r() * 6.28;
      h.health = isBoss ? 260 : 100;
      this.scene.add(h.root);
      this.gang.push({ h, fireT: 1 + this.r() * 2, alert: false, home: new THREE.Vector2(p.x, p.z), strafe: this.r() < 0.5 ? -1 : 1, boss: isBoss });
    });
  }

  get gangAlive() {
    return this.gang.filter((g) => g.h.alive).length;
  }

  get bossAlive() {
    return this.gang.some((g) => g.boss && g.h.alive);
  }

  clearGang() {
    for (const g of this.gang) g.h.dispose();
    this.gang.length = 0;
    this.unaware = false;
  }

  get gangHumans(): Human[] {
    return this.gang.map((g) => g.h);
  }

  // ----------------------------------------------------------------- cutscenes
  play(shots: Shot[]) {
    this.cut = { shots, i: 0, t: 0, said: -1 };
    this.bars.querySelector('.sw-bars')!.classList.add('on');
  }

  skip() {
    this.cut = null;
    this.bars.querySelector('.sw-bars')!.classList.remove('on');
    this.subtitle('', '');
  }

  subtitle(who: string, line: string) {
    const el = this.bars.querySelector('.sub') as HTMLDivElement;
    el.innerHTML = line ? `${who ? `<b>${who}</b>` : ''}${line}` : '';
  }

  /** advance the cutscene and place the camera; returns the line to show when a new one starts */
  updateCut(dt: number, cam: THREE.PerspectiveCamera): { who: string; line: string; secs: number } | null {
    const c = this.cut;
    if (!c) return null;
    c.t += dt;
    let shot = c.shots[c.i];
    while (shot && c.t >= shot.secs) {
      c.t -= shot.secs;
      c.i++;
      shot = c.shots[c.i];
    }
    if (!shot) {
      this.skip();
      return null;
    }
    const k = THREE.MathUtils.smoothstep(c.t / shot.secs, 0, 1);
    const from = new THREE.Vector3(...shot.cam);
    const to = shot.to ? new THREE.Vector3(...shot.to) : from;
    cam.position.lerpVectors(from, to, k);
    cam.lookAt(...shot.at);
    if (c.said !== c.i) {
      c.said = c.i;
      this.subtitle(shot.who ?? '', shot.line ?? '');
      if (shot.line) return { who: shot.who ?? '', line: shot.line, secs: shot.secs };
    }
    return null;
  }

  // ----------------------------------------------------------------- update
  update(dt: number, player: { pos: THREE.Vector3; inCar: Vehicle | null; alive: boolean; speed: number }, los: (a: THREE.Vector3, b: THREE.Vector3) => boolean, hurt: (n: number, from: THREE.Vector3) => void, vehicles: Vehicle[]) {
    // the cast: idle, walk, ride
    for (const a of this.actors.values()) {
      const h = a.h;
      if (a.car) {
        h.seated(dt);
        continue;
      }
      const want = new THREE.Vector2();
      if (a.walkTo) {
        const d = new THREE.Vector2(a.walkTo.x - h.pos.x, a.walkTo.y - h.pos.z);
        if (d.length() < 0.6) a.walkTo = null;
        else want.copy(d).normalize().multiplyScalar(1.5);
      } else if (h.alive && player.alive && h.pos.distanceTo(player.pos) < 6 && !player.inCar) {
        // turn to face you when you're close
        h.heading += Math.atan2(Math.sin(Math.atan2(player.pos.x - h.pos.x, player.pos.z - h.pos.z) - h.heading), Math.cos(Math.atan2(player.pos.x - h.pos.x, player.pos.z - h.pos.z) - h.heading)) * Math.min(1, dt * 3);
      }
      h.kerb = this.kerbY(h.pos.x, h.pos.z);
      h.move(dt, want, this.world, this.groundY);
    }
    // the gang
    const P = player.pos;
    for (const g of this.gang) {
      const h = g.h;
      const w = new THREE.Vector2();
      if (h.alive && h.state !== 'down') {
        const to = new THREE.Vector2(P.x - h.pos.x, P.z - h.pos.z);
        const d = to.length();
        if (!g.alert && this.unaware && player.alive) {
          // what he is facing, near enough, and for long enough; a man on the ground in plain view will do it too
          const fx = Math.sin(h.heading), fz = Math.cos(h.heading), ahead = (to.x * fx + to.y * fz) / (d || 1);
          const sees = (d < 3.2 || (d < 26 && ahead > 0.5)) && los(h.pos, P);
          g.wary = THREE.MathUtils.clamp((g.wary ?? 0) + (sees ? dt * (player.speed > 4 ? 1.7 : 0.8) * (d < 9 ? 2.6 : 1) : -dt * 0.3), 0, 1);
          if (g.wary >= 1) g.alert = true;
          for (const o of this.gang) {
            if (o.h.alive || g.alert) continue;
            const bx = o.h.pos.x - h.pos.x, bz = o.h.pos.z - h.pos.z, bd = Math.hypot(bx, bz);
            if (bd < 13 && (bx * fx + bz * fz) / (bd || 1) > 0.5 && los(h.pos, o.h.pos)) g.alert = true;
          }
        } else if (!g.alert && player.alive && d < 50 && los(h.pos, P)) g.alert = true;
        if (g.alert) {
          // raise the others nearby
          for (const o of this.gang) if (!o.alert && o.h.pos.distanceTo(h.pos) < 35) o.alert = true;
          h.heading = Math.atan2(to.x, to.y);
          // close in to a firing distance, then sidestep
          const side = new THREE.Vector2(to.y, -to.x).normalize().multiplyScalar(g.strafe);
          if (d > 22) w.copy(to).normalize().multiplyScalar(3.4);
          else if (d < 8) w.copy(to).normalize().multiplyScalar(-2.4);
          w.addScaledVector(side, 1.6);
          if (this.r() < dt * 0.4) g.strafe *= -1;
          g.fireT -= dt;
          if (g.fireT <= 0 && player.alive && d < 48 && los(h.pos, P)) {
            g.fireT = (g.boss ? 0.45 : 0.75) + this.r() * 0.9;
            const hitChance = THREE.MathUtils.clamp(0.42 - d * 0.008 - player.speed * 0.025, 0.05, 0.48);
            const hit = this.r() < hitChance;
            if (hit) hurt(g.boss ? 8 : 5, h.pos);
            this.onShoot?.(h.pos.clone().setY(h.pos.y + 1.4), P.clone().setY(P.y + 1.1), hit);
          }
        } else {
          // waiting about: drift around home (or, standing guard, up and down a few steps of it)
          if (this.unaware) {
            g.fireT -= dt;
            if (!g.beat && g.fireT <= 0) g.beat = new THREE.Vector2(g.home.x + (this.r() - 0.5) * 7, g.home.y + (this.r() - 0.5) * 7);
            if (g.beat) {
              const b = new THREE.Vector2(g.beat.x - h.pos.x, g.beat.y - h.pos.z);
              if (b.length() > 0.5 && g.fireT > -6) w.copy(b).normalize().multiplyScalar(1.05);
              else (g.beat = undefined), (g.fireT = 2.5 + this.r() * 4);
            }
          }
          const home = new THREE.Vector2(g.home.x - h.pos.x, g.home.y - h.pos.z);
          if (!this.unaware && home.length() > 3) w.copy(home).normalize().multiplyScalar(1.1);
        }
        // run over
        for (const v of vehicles) {
          if (v.speed < 6) continue;
          if (Math.hypot(v.pos.x - h.pos.x, v.pos.z - h.pos.z) < v.halfW + 0.6) {
            h.knock(v.vel.x, v.vel.y, v.speed * 0.6, v.speed > 12);
            if (h.state !== 'dead') h.health -= v.speed * 6;
            if (h.health <= 0) h.kill(v.vel.x, v.vel.y);
          }
        }
      }
      h.kerb = this.kerbY(h.pos.x, h.pos.z);
      h.move(dt, w, this.world, this.groundY);
    }
  }

  /** everything the story put in the world goes away */
  clearAll() {
    this.clearGang();
    for (const id of [...this.actors.keys()]) this.remove(id);
    this.skip();
  }
}
