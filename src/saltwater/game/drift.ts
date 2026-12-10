import * as THREE from 'three';
import type { Game } from './game';
import type { Vehicle } from '../entities/vehicle';

/**
 * Drift trials: three open spaces (two on the airport apron, one on the sand at Ocean Beach), each
 * with a drift car waiting at the start. Pull into the orange ring, press E, and you have a minute to
 * score: points come only from sliding, a long slide builds a multiplier, a hit loses the slide.
 * Bronze, silver, gold, and your best kept.
 */

interface Zone { id: string; name: string; x: number; z: number; car: string; paint: number }

const ZONES: Zone[] = [
  { id: 'apron', name: 'Apron Drift', x: -470, z: -1420, car: 'gt', paint: 0xf2f2f2 },
  { id: 'stands', name: 'Stand Sweep', x: -110, z: -1440, car: 'classic', paint: 0xf5b700 },
  { id: 'sand', name: 'Sand Slide', x: 690, z: 120, car: 'rally', paint: 0x1c3f94 },
];
const MEDALS = [
  { name: 'GOLD', at: 16000, pay: 4000, col: '#ffd166' },
  { name: 'SILVER', at: 9000, pay: 1500, col: '#dfe6ee' },
  { name: 'BRONZE', at: 4000, pay: 500, col: '#e0a070' },
];
const SAVE = 'saltwater.drift.v1';

/** bright at the ground, gone at the top */
export function riseTex() {
  const d = new Uint8Array(64 * 4);
  for (let y = 0; y < 64; y++) {
    const v = Math.round(255 * Math.pow(1 - y / 63, 2.2));
    d.set([v, v, v, 255], y * 4);
  }
  const t = new THREE.DataTexture(d, 1, 64);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class Drift {
  private rings: THREE.Mesh[] = [];
  private run: { z: Zone; t: number; score: number; chain: number; slideT: number; idle: number } | null = null;
  private best: Record<string, number> = {};
  private cars = new Map<string, Vehicle>();
  private spawnT = 0;

  constructor(private g: Game) {
    try {
      Object.assign(this.best, JSON.parse(localStorage.getItem(SAVE) ?? '{}'));
    } catch {
      /* none yet */
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0xff9f43, map: riseTex(), transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    for (const z of ZONES) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 3, 48, 1, true), mat);
      m.position.set(z.x, g.groundY(z.x, z.z) + 1.5, z.z);
      g.d.scene.add(m);
      this.rings.push(m);
    }
  }

  get active() {
    return !!this.run;
  }

  /** a drift car waiting at each start (put back when it's gone and you're away) */
  private keepCars() {
    const g = this.g;
    for (const z of ZONES) {
      const v = this.cars.get(z.id);
      if (v && g.allVehicles.includes(v)) continue;
      if (Math.hypot(g.player.pos.x - z.x, g.player.pos.z - z.z) < 120) continue;
      const c = g.spawnCar(z.car, z.x + 9, z.z + 4, Math.PI / 2, z.paint);
      g.parked.push(c);
      this.cars.set(z.id, c);
    }
  }

  update(dt: number) {
    const g = this.g;
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 3;
      this.keepCars();
    }
    const free = !g.missions.active && !g.story.cut && !this.run && !g.extras.racing;
    this.rings.forEach((m, k) => {
      m.visible = free;
      m.position.y = g.groundY(ZONES[k].x, ZONES[k].z) + 1.5 + Math.sin(performance.now() / 450 + k) * 0.12;
    });
    const v = g.inCar;
    if (free && v) {
      for (const z of ZONES) {
        if (Math.hypot(v.pos.x - z.x, v.pos.z - z.z) > 7) continue;
        const b = this.best[z.id];
        g.hud.prompt(`<kbd>E</kbd>${z.name} · drift trial${b ? ` · best ${Math.round(b).toLocaleString()}` : ''}`);
        if (g.input.hit('KeyE')) {
          if (g.police.level > 0) g.hud.toast('Lose the cops first.', 3);
          else this.start(z);
        }
      }
    }
    const r = this.run;
    if (!r) return;
    r.t -= dt;
    if (!v) {
      this.end('You got out.');
      return;
    }
    // sliding: points by speed and angle, a longer slide a bigger multiplier
    if (v.impact > 6 && r.chain > 0) {
      r.chain = 0;
      r.slideT = 0;
      g.hud.toast('<b style="color:#ff6b6b">HIT</b> · the slide is lost', 1.2);
    }
    const sliding = v.slip > 0.4 && v.speed > 7 && !v.airborne;
    if (sliding) {
      r.slideT += dt;
      r.idle = 0;
      r.chain += v.speed * v.slip * dt * 14;
    } else {
      r.idle += dt;
      if (r.idle > 1.1 && r.chain > 0) this.bank(r);
    }
    const mult = this.mult(r.slideT);
    g.hud.timer(Math.max(0, r.t));
    const next = MEDALS.slice().reverse().find((m) => m.at > r.score + r.chain * mult);
    g.hud.objective(`<b>${r.z.name}</b> · <span style="color:#ff9f43">${Math.round(r.score).toLocaleString()}</span>${r.chain > 0 ? ` <span style="opacity:.85">+ ${Math.round(r.chain).toLocaleString()} ×${mult}</span>` : ''}${next ? ` · ${next.name.toLowerCase()} at ${next.at.toLocaleString()}` : ' · gold!'}`);
    if (r.t <= 0) {
      if (r.chain > 0) this.bank(r);
      this.end(null);
    }
  }

  private mult(slideT: number) {
    return Math.min(6, 1 + Math.floor(slideT / 1.6));
  }

  private bank(r: NonNullable<Drift['run']>) {
    r.score += r.chain * this.mult(r.slideT);
    r.chain = 0;
    r.slideT = 0;
    this.g.audio.burst('cash', 0.4);
  }

  private start(z: Zone) {
    this.run = { z, t: 60, score: 0, chain: 0, slideT: 0, idle: 0 };
    this.g.hud.toast(`<b>${z.name}</b> · 60 seconds. Slide: <kbd>Space</kbd> flicks the back out, throttle and counter-steer hold it.`, 5);
    this.g.audio.burst('pass', 0.5);
  }

  private end(why: string | null) {
    const g = this.g;
    const r = this.run!;
    this.run = null;
    g.hud.timer(null);
    g.hud.objective('');
    if (why) {
      g.hud.toast(`Drift trial over: ${why}`, 3);
      return;
    }
    const m = MEDALS.find((x) => r.score >= x.at);
    const best = this.best[r.z.id] ?? 0;
    if (r.score > best) {
      this.best[r.z.id] = r.score;
      try {
        localStorage.setItem(SAVE, JSON.stringify(this.best));
      } catch {
        /* storage blocked */
      }
    }
    if (m) {
      g.money += m.pay;
      g.hud.banner(m.name, `${r.z.name} · ${Math.round(r.score).toLocaleString()} pts · +$${m.pay.toLocaleString()}`, m.col, 4.5);
      g.audio.burst('pass');
    } else g.hud.banner('NO MEDAL', `${Math.round(r.score).toLocaleString()} pts · bronze is ${MEDALS[2].at.toLocaleString()}`, '#aab', 4);
  }

  blips() {
    if (this.run || this.g.missions.active) return [];
    return ZONES.map((z) => ({ x: z.x, z: z.z, kind: 'race' as const, label: 'D' }));
  }
}
