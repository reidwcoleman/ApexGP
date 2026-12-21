import * as THREE from 'three';
import type { Game } from './game';
import { cash } from './wallet';

/**
 * Holding up a shop: any unit in a parade of shops, a gun out, E at its door. The clerk empties the till while you
 * stand there with it on them (seven seconds, and the alarm goes off half way), and then the police are on their way.
 * A shop you've done keeps its door shut to you for a few minutes.
 */

interface Door {
  x: number;
  z: number;
  yaw: number;
  /** what the till holds, by the part of town */
  rich: number;
}

export class Holdups {
  private doors: Door[] = [];
  private done = new Map<Door, number>();
  /** the one under way */
  job: { d: Door; t: number; alarm: boolean } | null = null;
  private v = new THREE.Vector3();

  constructor(private g: Game) {
    const units: Record<string, number[]> = { shops_a: [-11.6, -3.9, 3.9, 11.6], shops_b: [-8.3, 0, 8.3] };
    for (const l of g.d.city.map.lots) {
      const u = units[l.type];
      if (!u) continue;
      const f = g.front(l, 1.6), c = Math.cos(l.rot), s = Math.sin(l.rot);
      const rich = l.zone === 'deco' || l.zone === 'strip' || l.zone === 'island' ? 2 : l.zone === 'downtown' ? 1.6 : 1;
      for (const o of u) this.doors.push({ x: f.x + c * o, z: f.z - s * o, yaw: l.rot, rich });
    }
  }

  private near(x: number, z: number) {
    for (const d of this.doors) if (Math.abs(d.x - x) < 2 && Math.abs(d.z - z) < 2 && Math.hypot(d.x - x, d.z - z) < 1.8) return d;
    return null;
  }

  foot(): string | null {
    const g = this.g, P = g.me.pos;
    if (this.job) return `Emptying the till… ${Math.min(100, Math.round((this.job.t / 7) * 100))}%`;
    if (g.missions.active || g.arsenal.spec.fire === 'melee') return null;
    const d = this.near(P.x, P.z);
    if (!d) return null;
    if ((this.done.get(d) ?? 0) > 0) return 'The shutters are down. Come back later';
    if (g.input.hit('KeyE')) {
      this.job = { d, t: 0, alarm: false };
      g.say('Clerk', ['Okay, okay! Don’t shoot!', 'Take it, take it, just go!', '¡Tranquilo! It’s all in the drawer!'][Math.floor(Math.random() * 3)], 3);
      g.peds.scare(d.x, d.z, 25);
    }
    return '<kbd>E</kbd>Hold up the shop';
  }

  update(dt: number) {
    for (const [d, t] of this.done) if (t - dt <= 0) this.done.delete(d);
    else this.done.set(d, t - dt);
    const j = this.job, g = this.g;
    if (!j) return;
    const P = g.me.pos, far = Math.hypot(P.x - j.d.x, P.z - j.d.z);
    j.t += dt;
    if (far > 6 || g.inCar || g.health <= 0) {
      this.job = null;
      g.hud.toast('You walked out with nothing.', 3);
      return;
    }
    if (j.t > 3.5 && !j.alarm) {
      j.alarm = true;
      g.audio.burst('thud', 0.5);
      g.say('Clerk', 'The alarm’s gone off, you know that, right?', 3);
      g.police.crime(1, this.v.set(j.d.x, 0, j.d.z));
    }
    if (j.t >= 7) {
      const n = Math.round((400 + Math.random() * 1800) * j.d.rich / 10) * 10;
      this.job = null;
      this.done.set(j.d, 300);
      g.pay(n);
      g.hud.banner('HOLDUP', `+${cash(n)} from the till`, '#ffd166', 3);
      g.police.crime(1.4, this.v.set(j.d.x, 0, j.d.z));
    }
  }
}
