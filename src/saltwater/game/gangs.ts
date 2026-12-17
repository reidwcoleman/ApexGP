import * as THREE from 'three';
import type { Game } from './game';
import { Human, randomLook } from '../entities/human';
import { LITE } from '../lite/lite';
import { cash } from './wallet';

/**
 * The street gangs (free roam): three crews, three turfs each, a few of them on a corner of every turf. They leave you
 * be unless you start it: shoot near them, hurt one, or walk onto their corner with a gun out. Clear a corner and it's a
 * turf war: they come back in waves, and if you're standing when the last one drops the turf is yours, pays you every
 * minute, and gets hit back now and then. Contracts (the phone's Contracts app) are paid hits on their lieutenants.
 */

export interface Crew {
  id: string;
  name: string;
  color: number;
  css: string;
  /** what they shout */
  lines: string[];
}
export const CREWS: Crew[] = [
  { id: 'mangos', name: 'Los Mangos', color: 0x2f9e4a, css: '#3fbf5a', lines: ['¡Oye! Wrong street, hermano.', 'This is Mangos land.', 'Keep walking.'] },
  { id: 'marlin', name: 'The Marlin Crew', color: 0x2257b8, css: '#4f8fff', lines: ['Port’s closed, pal.', 'You lost?', 'Marlin Crew. Move along.'] },
  { id: 'tigres', name: 'Los Tigres', color: 0xe07a12, css: '#f39a3c', lines: ['Tigres run this block.', 'Nice gun. Put it away.', 'Not here, friend.'] },
];

export interface Turf {
  id: string;
  crew: string;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** where they stand about */
  at: { x: number; z: number };
}

export const TURFS: Turf[] = [
  { id: 'mg1', crew: 'mangos', name: 'Calle Guava', x0: -720, z0: 1600, x1: -235, z1: 1880, at: { x: -510, z: 1792 } },
  { id: 'mg2', crew: 'mangos', name: 'Parque de los Mangos', x0: -720, z0: 1880, x1: -235, z1: 2150, at: { x: -400, z: 2016 } },
  { id: 'mg3', crew: 'mangos', name: 'Avenida de los Mangos', x0: -720, z0: 2150, x1: -235, z1: 2420, at: { x: -510, z: 2240 } },
  { id: 'ma1', crew: 'marlin', name: 'Dockyard Street', x0: -720, z0: -960, x1: -340, z1: -620, at: { x: -400, z: -892 } },
  { id: 'ma2', crew: 'marlin', name: 'Container Row', x0: -340, z0: -1100, x1: 150, z1: -940, at: { x: -70, z: -1004 } },
  { id: 'ma3', crew: 'marlin', name: 'The Fish Docks', x0: -340, z0: -940, x1: 150, z1: -680, at: { x: 40, z: -892 } },
  { id: 'tg1', crew: 'tigres', name: 'Calle Ocho', x0: -300, z0: 60, x1: -120, z1: 300, at: { x: -180, z: 224 } },
  { id: 'tg2', crew: 'tigres', name: 'Plaza Dominó', x0: -120, z0: 300, x1: 150, z1: 640, at: { x: 40, z: 448 } },
  { id: 'tg3', crew: 'tigres', name: 'Little Calle', x0: -300, z0: 300, x1: -120, z1: 640, at: { x: -290, z: 448 } },
];

type Gun = 'pistol' | 'smg' | 'carbine';
export interface Member {
  h: Human;
  crew: Crew;
  turf: Turf;
  gun: Gun;
  alert: boolean;
  fireT: number;
  strafe: number;
  home: THREE.Vector2;
  /** a lieutenant with a price on him (contracts) */
  mark?: string;
  /** came for the war, not the corner */
  wave?: boolean;
}

export interface Contract {
  id: string;
  who: string;
  crew: string;
  turf: string;
  pay: number;
  guards: number;
}
const FIRST = ['Ray', 'Tito', 'Manny', 'Junior', 'Big Lou', 'Chuy', 'Dante', 'Rico', 'Smiley', 'Nando', 'Flaco', 'Cuco', 'Moose', 'Paulie', 'Gordo'];
const LAST = ['“The Hook”', 'Vargas', 'Delgado', 'Ruiz', '“Two Times”', 'Costa', 'Ferro', '“Lucky”', 'Bravo', 'Santos'];

export class Gangs {
  readonly members: Member[] = [];
  /** a turf war on: where, which wave, how long between them */
  war: { turf: Turf; wave: number; waves: number; gap: number; defend: boolean; t: number } | null = null;
  /** an attack on one of yours, waiting for you to turn up */
  threat: { turf: Turf; t: number } | null = null;
  contracts: Contract[] = [];
  /** the hit under way */
  job: Contract | null = null;
  private warned = new Map<string, number>();
  private payT = 60;
  private hitT = 600 + Math.random() * 300;
  private v = new THREE.Vector2();
  private r = Math.random;

  constructor(private g: Game) {
    this.deal();
  }

  get humans(): Human[] {
    return this.members.map((m) => m.h);
  }
  crew(id: string) {
    return CREWS.find((c) => c.id === id)!;
  }
  owns(t: Turf | string) {
    return this.g.wallet.turf.includes(typeof t === 'string' ? t : t.id);
  }
  /** what your turf pays a minute */
  get rate() {
    return this.g.wallet.turf.length * 1500;
  }
  turfAt(x: number, z: number) {
    return TURFS.find((t) => x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1) ?? null;
  }
  /** three fresh contracts */
  deal() {
    const pick = <T>(a: T[]) => a[Math.floor(this.r() * a.length)];
    this.contracts = [0, 1, 2].map((i) => {
      const t = pick(TURFS.filter((q) => !this.owns(q)).length ? TURFS.filter((q) => !this.owns(q)) : TURFS), guards = 2 + i + Math.floor(this.r() * 2);
      return { id: `${Date.now()}-${i}`, who: `${pick(FIRST)} ${pick(LAST)}`, crew: t.crew, turf: t.id, pay: 15000 + guards * 9000 + Math.floor(this.r() * 8) * 1000, guards };
    });
  }

  // ------------------------------------------------------------------- people
  private spawn(t: Turf, x: number, z: number, o: { wave?: boolean; mark?: string; gun?: Gun } = {}) {
    const g = this.g, c = this.crew(t.crew), look = randomLook(this.r, false);
    look.topColor = c.color;
    look.tint = 0.85;
    look.bottomColor = 0x15171b;
    const h = new Human(g.d.people, look, LITE);
    h.pos.set(x, g.kerbY(x, z), z);
    h.heading = this.r() * 6.28;
    h.health = o.mark ? 220 : 100;
    g.d.scene.add(h.root);
    const m: Member = { h, crew: c, turf: t, gun: o.gun ?? (o.mark ? 'carbine' : this.r() < 0.3 ? 'smg' : 'pistol'), alert: !!o.wave, fireT: 1 + this.r() * 2, strafe: this.r() < 0.5 ? -1 : 1, home: new THREE.Vector2(x, z), wave: o.wave, mark: o.mark };
    this.members.push(m);
    return m;
  }
  private drop(m: Member) {
    const i = this.members.indexOf(m);
    if (i >= 0) this.members.splice(i, 1);
    this.g.d.scene.remove(m.h.root);
    m.h.dispose();
  }
  /** somewhere on the pavement by the corner */
  private spot(t: Turf, spread = 7) {
    const g = this.g, n = g.d.city.map.nearestNode(t.at.x, t.at.z);
    for (let k = 0; k < 20; k++) {
      const a = this.r() * Math.PI * 2, d = 9 + this.r() * spread, x = n.x + Math.cos(a) * d, z = n.z + Math.sin(a) * d;
      if (g.kerbY(x, z) > 0.1 && !g.d.city.collide.near(x, z, 0.8).length) return { x, z };
    }
    return { x: n.x + 9, z: n.z + 9 };
  }

  /** a noise (a shot) at `at`: crews within r take it personally */
  hear(at: THREE.Vector3, r: number) {
    for (const m of this.members) if (m.h.alive && m.h.pos.distanceTo(at) < r) this.anger(m.turf);
  }
  /** one of them was hit by you */
  struck(h: Human) {
    const m = this.members.find((q) => q.h === h);
    if (m) this.anger(m.turf);
  }
  private anger(t: Turf) {
    for (const m of this.members) if (m.turf === t && m.h.alive) m.alert = true;
  }

  // ------------------------------------------------------------------- the turf war
  private startWar(t: Turf, defend: boolean) {
    const g = this.g;
    this.war = { turf: t, wave: 0, waves: defend ? 2 : 3, gap: 4, defend, t: 0 };
    g.hud.banner(defend ? 'DEFEND YOUR TURF' : 'TURF WAR', `${this.crew(t.crew).name} · ${t.name}`, this.crew(t.crew).css, 4);
    g.audio.burst('thud', 0.6);
  }
  private wave() {
    const g = this.g, w = this.war!, t = w.turf, P = g.player.pos, n = 3 + w.wave + (w.defend ? 0 : 1);
    // from down the street, out of sight if it can be
    const map = g.d.city.map, from = map.nearestNode(t.at.x, t.at.z);
    const ends = from.edges.map((id) => map.edges[id]).map((e) => map.nodes[e.a === from.id ? e.b : e.a]);
    for (let k = 0; k < n; k++) {
      const e = ends[k % Math.max(1, ends.length)] ?? from;
      const x = e.x + (this.r() - 0.5) * 6, z = e.z + (this.r() - 0.5) * 6;
      if (Math.hypot(x - P.x, z - P.z) < 18) continue;
      this.spawn(t, x, z, { wave: true, gun: w.wave >= 2 && k === 0 ? 'carbine' : undefined });
    }
    w.wave++;
    g.hud.toast(`Wave ${w.wave} of ${w.waves}: <b>${this.crew(t.crew).name}</b> coming down the street.`, 4);
  }
  private endWar(won: boolean) {
    const g = this.g, w = this.war!, t = w.turf, wl = g.wallet;
    this.war = null;
    if (won) {
      if (!wl.turf.includes(t.id)) wl.turf.push(t.id);
      wl.save();
      const pay = w.defend ? 5000 : 20000;
      g.pay(pay);
      g.hud.banner(w.defend ? 'TURF HELD' : 'TURF TAKEN', `${t.name} is yours · +${cash(pay)}`, '#7dffb0', 5, true);
      if (wl.tip('turf')) setTimeout(() => g.hud.toast(`Your turf pays you <b>${cash(1500)}</b> a minute each. The crews will try to take it back: get there when they do.`, 8), 5000);
    } else {
      if (w.defend) {
        wl.turf = wl.turf.filter((id) => id !== t.id);
        wl.save();
        g.hud.toast(`${this.crew(t.crew).name} took <b>${t.name}</b> back.`, 5);
      }
    }
  }

  // ------------------------------------------------------------------- contracts
  take(c: Contract) {
    const g = this.g, t = TURFS.find((q) => q.id === c.turf)!;
    this.job = c;
    const s = this.spot(t, 10);
    this.spawn(t, s.x, s.z, { mark: c.who });
    for (let k = 0; k < c.guards; k++) {
      const q = this.spot(t, 6);
      this.spawn(t, q.x, q.z, { gun: k === 0 ? 'smg' : undefined });
    }
    g.extras.waypoint = { x: s.x, z: s.z };
    g.hud.toast(`<b>${c.who}</b> is on ${t.name} with ${c.guards} of ${this.crew(c.crew).name}. On your radar.`, 6);
  }

  update(dt: number) {
    const g = this.g, P = g.player.pos, wl = g.wallet;
    const quiet = !!g.missions.active || !!g.casinos.inside || !!g.homes.inside || g.story.gang.length > 0;
    // your turf pays
    if (wl.turf.length && (this.payT -= dt) <= 0) {
      this.payT = 60;
      g.money += this.rate;
      g.hud.toast(`Street tax from your turf: <b>+${cash(this.rate)}</b>`, 3);
    }
    if (quiet) {
      // a mission (or a room) wants the streets to itself
      if (g.missions.active) for (const m of [...this.members]) this.drop(m);
      if (g.missions.active) (this.war = null), (this.job = null);
      return;
    }
    // the crews on their corners: there while you're near, gone when you're far
    for (const t of TURFS) {
      const d = Math.hypot(t.at.x - P.x, t.at.z - P.z), here = this.members.filter((m) => m.turf === t && !m.wave);
      const want = this.owns(t) ? 0 : LITE ? 3 : 5;
      if (d < 150 && here.length === 0 && want && !(this.war?.turf === t)) for (let k = 0; k < want; k++) {
        const s = this.spot(t);
        this.spawn(t, s.x, s.z);
      }
      if (d > 230 && !(this.war?.turf === t) && !(this.job?.turf === t.id)) for (const m of here) this.drop(m);
    }
    // they come for yours now and then
    if (!this.war && !this.threat && wl.turf.length && (this.hitT -= dt) <= 0) {
      this.hitT = 540 + this.r() * 360;
      const t = TURFS.find((q) => q.id === wl.turf[Math.floor(this.r() * wl.turf.length)])!;
      this.threat = { turf: t, t: 120 };
      g.extras.waypoint = { ...t.at };
      g.hud.toast(`<b>${this.crew(t.crew).name}</b> are moving on <b>${t.name}</b>. Get there in two minutes or lose it.`, 7);
    }
    if (this.threat) {
      const th = this.threat;
      th.t -= dt;
      if (Math.hypot(th.turf.at.x - P.x, th.turf.at.z - P.z) < 60) {
        this.threat = null;
        this.startWar(th.turf, true);
      } else if (th.t <= 0) {
        this.threat = null;
        wl.turf = wl.turf.filter((id) => id !== th.turf.id);
        wl.save();
        g.hud.toast(`Nobody came: <b>${th.turf.name}</b> belongs to ${this.crew(th.turf.crew).name} again.`, 6);
      }
    }
    // the war
    const w = this.war;
    if (w) {
      w.t += dt;
      const left = this.members.filter((m) => m.turf === w.turf && m.h.alive);
      if (g.health <= 0) this.endWar(false);
      else if (Math.hypot(w.turf.at.x - P.x, w.turf.at.z - P.z) > 260) {
        g.hud.toast('You left the fight.', 3);
        this.endWar(false);
      } else if (!left.length) {
        if (w.wave >= w.waves) this.endWar(true);
        else if ((w.gap -= dt) <= 0) (w.gap = 6), this.wave();
      }
    }
    // each one
    const world = g.d.city.collide, hurt = (n: number, from: THREE.Vector3) => g.hurt(n, from);
    for (const m of [...this.members]) {
      const h = m.h, want = this.v.set(0, 0);
      if (!h.alive || h.state === 'down') {
        if (!h.alive && !m.wave && !(m as { counted?: boolean }).counted) {
          (m as { counted?: boolean }).counted = true;
          this.died(m);
        } else if (!h.alive && m.wave && !(m as { counted?: boolean }).counted) (m as { counted?: boolean }).counted = true;
        if (Math.hypot(h.pos.x - P.x, h.pos.z - P.z) > 120) this.drop(m);
        h.kerb = g.kerbY(h.pos.x, h.pos.z);
        h.move(dt, want, world, g.groundY);
        continue;
      }
      const dx = P.x - h.pos.x, dz = P.z - h.pos.z, d = Math.hypot(dx, dz);
      // a gun out on their corner: a warning, then trouble
      if (!m.alert && !g.inCar && d < 11 && g.arsenal.weapon !== 'fists' && g.health > 0) {
        const k = m.turf.id, t0 = this.warned.get(k);
        if (t0 === undefined) {
          this.warned.set(k, 3.5);
          g.say(m.crew.name, m.crew.lines[Math.floor(this.r() * m.crew.lines.length)], 3);
        } else if (t0 - dt <= 0) this.anger(m.turf);
        else this.warned.set(k, t0 - dt);
      } else if (!m.alert && d > 18) this.warned.delete(m.turf.id);
      if (m.alert && g.health > 0) {
        h.heading = Math.atan2(dx, dz);
        const side = new THREE.Vector2(dz, -dx).normalize().multiplyScalar(m.strafe);
        if (d > 24) want.set(dx, dz).normalize().multiplyScalar(3.6);
        else if (d < 7) want.set(dx, dz).normalize().multiplyScalar(-2.2);
        want.addScaledVector(side, 1.5);
        if (this.r() < dt * 0.4) m.strafe *= -1;
        m.fireT -= dt;
        const from = h.pos.clone().setY(h.pos.y + 1.4);
        if (m.fireT <= 0 && d < 46 && g.los(from, P.clone().setY(P.y + 1.2))) {
          m.fireT = (m.gun === 'smg' ? 0.35 : m.gun === 'carbine' ? 0.55 : 0.8) + this.r() * 0.8;
          const p = THREE.MathUtils.clamp(0.36 - d * 0.007 - (g.inCar ? 0.1 : g.me.vel.length() * 0.02), 0.05, 0.42);
          const hit = this.r() < p;
          if (hit) hurt(m.gun === 'carbine' ? 7 : 4, h.pos);
          g.story.onShoot?.(from, P.clone().setY(P.y + 1.1), hit);
        }
      } else {
        const home = new THREE.Vector2(m.home.x - h.pos.x, m.home.y - h.pos.z);
        if (home.length() > 2) want.copy(home).normalize().multiplyScalar(1.1);
        // chatting: turned to the nearest of them
        else {
          const o = this.members.find((q) => q !== m && q.turf === m.turf && q.h.alive && q.h.pos.distanceTo(h.pos) < 5);
          if (o) h.heading += Math.atan2(Math.sin(Math.atan2(o.h.pos.x - h.pos.x, o.h.pos.z - h.pos.z) - h.heading), Math.cos(Math.atan2(o.h.pos.x - h.pos.x, o.h.pos.z - h.pos.z) - h.heading)) * Math.min(1, dt * 2);
        }
      }
      // under a car
      for (const v of [...g.traffic.cars, ...(g.inCar ? [g.inCar] : [])]) {
        if (v.speed < 6 || Math.hypot(v.pos.x - h.pos.x, v.pos.z - h.pos.z) > v.halfW + 0.6) continue;
        h.knock(v.vel.x, v.vel.y, v.speed * 0.6, v.speed > 12);
        if (h.state !== 'dead') h.health -= v.speed * 6;
        if (h.health <= 0) h.kill(v.vel.x, v.vel.y);
        if (v === g.inCar) this.anger(m.turf);
      }
      h.kerb = g.kerbY(h.pos.x, h.pos.z);
      h.move(dt, want, world, g.groundY);
    }
  }

  /** one of a corner crew down: the war starts when the corner is cleared, the contract pays when the mark falls */
  private died(m: Member) {
    const g = this.g;
    if (m.mark && this.job) {
      const c = this.job;
      this.job = null;
      g.pay(c.pay);
      g.hud.banner('CONTRACT DONE', `${c.who} · +${cash(c.pay)}`, '#ffd166', 5, true);
      this.contracts = this.contracts.filter((q) => q.id !== c.id);
      if (this.contracts.length === 0) this.deal();
      g.extras.waypoint = null;
      return;
    }
    const corner = this.members.filter((q) => q.turf === m.turf && !q.wave && q.h.alive && !q.mark);
    if (!corner.length && !this.war && !this.owns(m.turf)) this.startWar(m.turf, false);
  }

  blips(): { x: number; z: number; kind: 'bandit' | 'target' }[] {
    const out: { x: number; z: number; kind: 'bandit' | 'target' }[] = [];
    for (const m of this.members) if (m.h.alive && (m.alert || m.mark)) out.push({ x: m.h.pos.x, z: m.h.pos.z, kind: m.mark ? 'target' : 'bandit' });
    if (this.threat) out.push({ x: this.threat.turf.at.x, z: this.threat.turf.at.z, kind: 'target' });
    return out;
  }
}
