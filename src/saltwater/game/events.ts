import * as THREE from 'three';
import type { Game } from './game';
import type { Vehicle } from '../entities/vehicle';
import { Human } from '../entities/human';
import { Armed } from './armed';
import { LITE } from '../lite/lite';
import { cash } from './wallet';

/**
 * Things that happen to the city whether you are in on them or not: a police chase comes through, two cars race to the
 * lights, somebody has hit somebody and everyone has got out to shout, a car is on fire and the engine is on its way, a
 * thief runs off with a bag (catch them: there is something in it for you), the Kings are shooting at each other, the
 * lowriders are out. One at a time, near you, every minute or so.
 */
interface Happening {
  kind: string;
  x: number;
  z: number;
  t: number;
  cars: Vehicle[];
  folk: { h: Human; arm?: Armed; run?: boolean; foe?: Human; t?: number }[];
  step(dt: number): boolean;
}

export class Events {
  now: Happening | null = null;
  private wait = 14;
  private last = '';
  /** how often (test hooks turn it up) */
  every = [26, 50];

  constructor(private g: Game) {}

  /** a spot on a street, d metres or so from you, ahead if you are going somewhere */
  private street(d0: number, d1: number) {
    const g = this.g, P = g.player.pos, m = g.d.city.map, es = m.edgesNear(P.x, P.z, d1).filter((e) => e.len > 55 && !m.roads[e.road].bridge);
    const vx = g.inCar?.vel.x ?? 0, vz = g.inCar?.vel.y ?? 0, going = Math.hypot(vx, vz) > 8;
    for (let k = 0; k < 40 && es.length; k++) {
      const e = es[Math.floor(Math.random() * es.length)], s = 24 + Math.random() * (e.len - 48), a = m.nodes[e.a], x = a.x + e.dx * s, z = a.z + e.dz * s, d = Math.hypot(x - P.x, z - P.z);
      if (d < d0 || d > d1 || (going && (x - P.x) * vx + (z - P.z) * vz < 0)) continue;
      return { e, s, x, z, rd: m.roads[e.road] };
    }
    return null;
  }
  private car(type: string, x: number, z: number, yaw: number, paint?: number) {
    const v = this.g.spawnCar(type, x, z, yaw, paint);
    this.now!.cars.push(v);
    return v;
  }
  private person(x: number, z: number, heading: number, top: number, body = ['Male_Adult_01', 'Male_Adult_14', 'Female_Adult_01', 'Male_Adult_05', 'Female_Adult_04'][Math.floor(Math.random() * 5)]) {
    const g = this.g, h = new Human(g.d.people, { female: /^F/.test(body), body, tone: Math.random(), hair: 'none', hairColor: 0x1a1410, top: 'tshirt', topColor: top, tint: 0.6, bottom: 'none', bottomColor: 0x22252b, height: 0.97 + Math.random() * 0.06, build: 1 }, LITE);
    h.heading = heading;
    h.pos.set(x, g.kerbY(x, z), z);
    g.peds.post(x, z, heading, g.kerbY(x, z), h);
    const f = { h } as Happening['folk'][number];
    this.now!.folk.push(f);
    return f;
  }

  begin(kind: string): boolean {
    const g = this.g;
    if (this.now) this.end();
    const far = g.inCar ? 1.5 : 1, at = this.street(kind === 'chase' || kind === 'race' || kind === 'cruise' ? 75 : 38, (kind === 'chase' || kind === 'race' ? 130 : 95) * far);
    if (!at) return false;
    const ux = at.e.dx, uz = at.e.dz, yaw = Math.atan2(ux, uz), P = g.player.pos;
    const ev: Happening = (this.now = { kind, x: at.x, z: at.z, t: 0, cars: [], folk: [], step: () => false });
    const toYou = (P.x - at.x) * ux + (P.z - at.z) * uz > 0 ? 1 : -1;
    if (kind === 'chase' || kind === 'race' || kind === 'cruise') {
      // past you and off the far side
      const go = { x: P.x + ux * toYou * 320, z: P.z + uz * toYou * 320 };
      const n = kind === 'chase' ? 3 : kind === 'race' ? 3 : 4, types = kind === 'chase' ? ['muscle', 'police', 'police'] : kind === 'race' ? ['sports', 'tarpon', 'gt', 'rally'] : ['lowrider', 'lowrider', 'hotrod', 'classic'];
      for (let i = 0; i < n; i++) {
        const back = i * (kind === 'cruise' ? 11 : 15), v = this.car(types[i % types.length], at.x - ux * toYou * back, at.z - uz * toYou * back, yaw + (toYou < 0 ? Math.PI : 0));
        g.routed(v, go, kind === 'cruise' ? 8 : 27 - i * 0.6, kind !== 'cruise');
        if (v.type === 'police') v.siren = v.lights = true;
      }
      if (kind === 'chase') g.hud.toast('Police chase coming through.', 3.5);
      else if (kind === 'race') g.hud.toast('Somebody is racing down the street.', 3.5);
      let honk = 0;
      ev.step = (dt) => {
        const c = ev.cars[0];
        ev.x = c.pos.x;
        ev.z = c.pos.z;
        if (kind === 'chase' && (honk -= dt) < 0) {
          honk = 1.5 + Math.random() * 2.5;
          const d = c.pos.distanceTo(P), k = ev.cars[1];
          if (d < 90 && k.health > 0) g.police.onShoot?.(k.pos.clone().setY(1.3), c.pos.clone().setY(0.9), Math.random() < 0.4);
        }
        return ev.t < 38 && c.pos.distanceTo(g.player.pos) < 330;
      };
      return true;
    }
    const side = (P.x - at.x) * -uz + (P.z - at.z) * ux > 0 ? 1 : -1, lx = -uz * side, lz = ux * side, off = at.rd.width / 2;
    if (kind === 'crash' || kind === 'fire') {
      const a = this.car(kind === 'fire' ? 'van' : 'taxi', at.x + lx * (off - 3), at.z + lz * (off - 3), yaw + 0.7);
      a.damage(kind === 'fire' ? 700 : 480);
      a.hazards = true;
      if (kind === 'crash') {
        const b = this.car('sedan', at.x + lx * (off - 3) + ux * 4.1, at.z + lz * (off - 3) + uz * 4.1, yaw - 0.9);
        b.damage(450);
        b.hazards = true;
        const p = this.person(at.x + lx * (off + 1) + ux * 1.2, at.z + lz * (off + 1) + uz * 1.2, yaw + Math.PI, 0x8a2a2a), q = this.person(at.x + lx * (off + 1) + ux * 2.5, at.z + lz * (off + 1) + uz * 2.5, yaw, 0x2a4a7a);
        p.h.idleClip = 'talk';
        q.h.idleClip = 'cheer3';
        const c = this.car('police', at.x + lx * (off - 2) - ux * 11, at.z + lz * (off - 2) - uz * 11, yaw);
        c.siren = c.lights = true;
      } else {
        const e = this.car('firetruck', at.x + lx * (off - 2.4) - ux * 15, at.z + lz * (off - 2.4) - uz * 15, yaw);
        e.siren = e.lights = true;
        for (let i = 0; i < 2; i++) this.person(at.x + lx * (off - 1.5) - ux * (6 + i * 1.6), at.z + lz * (off - 1.5) - uz * (6 + i * 1.6), yaw, 0xb5851f).h.idleClip = 'work_table';
      }
      // and everybody has stopped to look
      for (let i = 0; i < (LITE ? 3 : 7); i++) {
        const k = -6 + i * 2.1, x = at.x + lx * (off + 3.4 + Math.random()) + ux * k, z = at.z + lz * (off + 3.4 + Math.random()) + uz * k;
        this.person(x, z, Math.atan2(at.x - x, at.z - z), [0xe0483a, 0x2f7fc4, 0xf2c14e, 0x3a8a5a][i % 4]).h.idleClip = ['idle', 'talk', 'listen', 'cheer3'][i % 4];
      }
      let puff = 0;
      ev.step = (dt) => {
        if ((puff -= dt) < 0) {
          puff = LITE ? 0.16 : 0.07;
          const p = a.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.2, (Math.random() - 0.5) * 1.6));
          g.fx.smoke(p, kind === 'fire' ? 0.9 : 0.3);
          if (kind === 'fire') {
            g.fx.fire(p);
            const e = ev.cars[1], from = e.pos.clone().setY(2.6).addScaledVector(new THREE.Vector3(ux, 0, uz), 3.4), to = a.pos.clone().sub(from);
            for (let i = 0; i < 2; i++) g.fx.spray(from, to.clone().multiplyScalar(1.05).setY(2.2 + Math.random() * 0.6), 0.8);
          }
        }
        return ev.t < 75;
      };
      return true;
    }
    if (kind === 'thief') {
      const x = at.x + lx * (off + 2.2), z = at.z + lz * (off + 2.2), v = this.person(x, z, yaw, 0xd88fb0, 'Female_Adult_01'), t = this.person(x + ux * 2, z + uz * 2, yaw, 0x17181b, 'Male_Adult_01');
      v.h.idleClip = 'cheer3';
      const prize = 250 + Math.floor(Math.random() * 12) * 50;
      g.say('Woman', 'Thief! He took my bag! Stop him!', 4);
      // (run on their own two feet, not the pool's)
      const i = g.peds.list.indexOf(t.h);
      let edge = 0;
      void i;
      const dir = new THREE.Vector2(ux * -toYou, uz * -toYou);
      ev.step = (dt) => {
        const h = t.h;
        ev.x = h.pos.x;
        ev.z = h.pos.z;
        if (!h.alive || h.state === 'down') {
          g.dropCash(h.pos.x, h.pos.z, prize);
          g.hud.toast(`You stopped the thief. Walk over the bag: <b>${cash(prize)}</b>.`, 5);
          v.h.idleClip = 'cheer3';
          return false;
        }
        edge -= dt;
        const post = (h.ai as { post?: { x: number; z: number } } | null)?.post;
        if (post) (post.x = h.pos.x + dir.x * 12), (post.z = h.pos.z + dir.y * 12);
        h.vel.set(dir.x * 5.2, dir.y * 5.2);
        return ev.t < 30 && h.pos.distanceTo(g.player.pos) < 140;
      };
      return true;
    }
    if (kind === 'feud') {
      // two lots of them, a car each, and nobody is hitting much
      const side2: [number, number][] = [[-9, 1], [9, -1]];
      side2.forEach(([k, s], t) => {
        const cx = at.x + ux * k + lx * (off - 2) , cz = at.z + uz * k + lz * (off - 2);
        this.car(t ? 'lowrider' : 'suv', cx, cz, yaw + Math.PI / 2, t ? 0x6a2fb0 : 0x101214);
        for (let i = 0; i < 2; i++) {
          const f = this.person(cx + ux * s * -2.6 + lx * (i * 2.2 - 1), cz + uz * s * -2.6 + lz * (i * 2.2 - 1), yaw + (s > 0 ? 0 : Math.PI), t ? 0x6a2fb0 : 0x101214, 'Male_Adult_14');
          f.arm = new Armed(f.h, i ? 'smg' : 'pistol');
          f.t = Math.random() * 2;
        }
      });
      g.hud.toast('Shots fired. Two crews are at it up the street.', 4);
      g.peds.scare(at.x, at.z, 34);
      ev.step = (dt) => {
        const up = ev.folk.filter((f) => f.h.alive && f.h.state !== 'down');
        for (const f of ev.folk) {
          const i = ev.folk.indexOf(f), foes = up.filter((o) => ev.folk.indexOf(o) >> 1 !== i >> 1), foe = foes[0]?.h;
          const aim = foe && f.h.alive ? foe.pos.clone().setY(foe.pos.y + 1.2) : null;
          if (foe) f.h.heading = Math.atan2(foe.pos.x - f.h.pos.x, foe.pos.z - f.h.pos.z);
          f.arm!.pose(dt, g.d.scene, g.arsenal, aim, g.d.camera.position);
          if (!aim || (f.t! -= dt) > 0 || !up.includes(f)) continue;
          f.t = 0.5 + Math.random() * 1.5;
          const hit = Math.random() < 0.16;
          f.arm!.fired();
          g.police.onShoot?.(f.arm!.muzzle(), aim, hit);
          if (hit) {
            foe!.health -= 40;
            if (foe!.health <= 0) foe!.knock(foe!.pos.x - f.h.pos.x, foe!.pos.z - f.h.pos.z, 2, true);
          }
        }
        return ev.t < 45 && up.some((f) => ev.folk.indexOf(f) < 2) && up.some((f) => ev.folk.indexOf(f) > 1);
      };
      return true;
    }
    this.now = null;
    return false;
  }

  /** over: what is left of it goes when you are not looking */
  private old: { cars: Vehicle[]; folk: Happening['folk']; t: number }[] = [];
  end() {
    const e = this.now;
    if (!e) return;
    for (const f of e.folk) f.arm?.dispose();
    for (const v of e.cars) v.siren = v.type === 'police' && e.kind === 'chase' ? v.siren : false;
    this.old.push({ cars: e.cars, folk: e.folk, t: 0 });
    this.now = null;
    this.wait = this.every[0] + Math.random() * (this.every[1] - this.every[0]);
  }
  /** everything at once (a mission is starting) */
  clear() {
    this.end();
    for (const o of this.old) this.sweep(o, true);
    this.old.length = 0;
  }
  private sweep(o: { cars: Vehicle[]; folk: Happening['folk'] }, all = false) {
    const g = this.g, away = (p: THREE.Vector3) => all || (p.distanceTo(g.player.pos) > 70 && !g.d.city.inView(p.x, 1, p.z, 3)) || p.distanceTo(g.player.pos) > 170;
    o.cars = o.cars.filter((v) => {
      if (v === g.inCar || g.crew.mates.some((m) => m.car === v)) return false;
      if (!away(v.pos)) return true;
      g.removeCar(v);
      return false;
    });
    o.folk = o.folk.filter((f) => {
      if (!g.peds.list.includes(f.h)) return false;
      if (!away(f.h.pos)) return true;
      g.peds.despawn(f.h);
      return false;
    });
  }

  update(dt: number) {
    const g = this.g;
    for (let i = this.old.length - 1; i >= 0; i--) {
      const o = this.old[i];
      if ((o.t += dt) < 1) continue;
      o.t = 0;
      this.sweep(o);
      if (!o.cars.length && !o.folk.length) this.old.splice(i, 1);
    }
    if (this.now) {
      this.now.t += dt;
      if (!this.now.step(dt)) this.end();
      return;
    }
    if (g.missions.active || g.banks.job || g.banks.plan || g.police.level > 0 || g.story.cut || g.homes.inside || g.jets.flying || g.extras.racing || g.gather.at || g.apocalypse.active || this.old.length > 2) return;
    if ((this.wait -= dt) > 0) return;
    this.wait = 6;
    const night = g.d.sky.night > 0.5, pool = ['chase', 'crash', 'race', 'thief', 'cruise', 'fire', 'feud', ...(night ? ['race', 'feud', 'chase'] : ['cruise', 'thief', 'crash'])].filter((k) => k !== this.last);
    const k = pool[Math.floor(Math.random() * pool.length)];
    if (this.begin(k)) this.last = k;
  }

  blips(): { x: number; z: number; kind: 'target' }[] {
    return this.now && this.now.kind !== 'cruise' ? [{ x: this.now.x, z: this.now.z, kind: 'target' }] : [];
  }
}
