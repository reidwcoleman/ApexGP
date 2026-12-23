import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import { EXPLOSIONS } from './explosions.ts';
import { type Emit, Particles, SH } from './particles.ts';

/**
 * Everything that flashes, burns, sparks or smokes, out of particles.ts's two pools: the small moves
 * the effects are built from (a flash, a fireball, a shock ring, rays, sparks, a lightning bolt), the
 * match's own (hits, bumps, demolitions, the sound barrier) and the goal explosions (explosions.ts).
 */
const LEAN = chromebook();
/** a hit's sparks, and the ripple it sends through the grass */
const HIT_SPARK = new THREE.Color(2.8, 1.35, 0.35);
const HIT_RIPPLE = new THREE.Color(0.2, 0.26, 0.18);
export { type Emit, SH };

export type V3a = [number, number, number];
/** a random unit vector */
export function rnd3(): V3a {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(1 - u * u);
  return [r * Math.cos(a), r * Math.sin(a), u];
}
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const TEAM = [0x2f7bff, 0xff6a10];
const WHITE = new THREE.Color(1, 1, 1);
/** a colour as light: `k` how bright, `w` how far toward white */
export const light = (c: THREE.Color | number, k = 1, w = 0): THREE.Color => new THREE.Color(c).lerp(WHITE, w).multiplyScalar(k);

/** a colour turned round the wheel by h (0..1), and made fuller */
export function turned(c: THREE.Color, h: number, l = 0): THREE.Color {
  return c.clone().offsetHSL(h, 0.1, l);
}

export interface BeamOpts {
  /** the start's velocity, cm/s, and how many times faster the end goes */
  v?: V3a;
  ends?: number;
  drag?: number;
  delay?: number;
  sh?: number;
}

export class FX {
  readonly group = new THREE.Group();
  /** the floor is grass: a low hit ripples it */
  grass = true;
  private readonly lights = new Particles(LEAN ? 2600 : 6000, false);
  private readonly stuff = new Particles(LEAN ? 1100 : 2600, true);
  /** things that happen a moment later */
  private later: { t: number; fn: () => void }[] = [];
  /** things that go on for a while: called every frame until their time is up */
  private going: { t: number; life: number; fn: (dt: number, t: number) => void }[] = [];

  constructor() {
    this.group.add(this.stuff.mesh, this.lights.mesh);
  }

  /** how many are alive (light, stuff) */
  get counts(): [number, number] {
    return [this.lights.count, this.stuff.count];
  }

  // ---------------------------------------------------------------- the small moves
  /** something that is light */
  spark(e: Emit, always = false): void {
    this.lights.add(e, always);
  }
  /** something that is stuff: a puff of smoke unless it says otherwise */
  smoke(e: Emit, always = false): void {
    this.stuff.add(e.sh === undefined ? { ...e, sh: SH.SMOKE, a: (e.a ?? 1) * 0.75, size: e.size * 1.3, grow: (e.grow ?? 0) * 1.3 } : e, always);
  }
  at(t: number, fn: () => void): void {
    this.later.push({ t, fn });
  }
  during(life: number, fn: (dt: number, t: number) => void): void {
    this.going.push({ t: 0, life, fn });
  }

  /** a spark drawn out along its flight */
  streak(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, life: number, len = 0.045, drag = 1.8, grav = 400, size = 9): void {
    this.lights.add({ x, y, z, vx, vy, vz, r: c.r, g: c.g, b: c.b, life, size, len, drag, grav, sh: SH.SPARK });
  }

  /** a bar of light from a to b */
  beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: THREE.Color, w: number, life: number, o: BeamOpts = {}): void {
    this.lights.add({ x: ax, y: ay, z: az, vx: o.v?.[0], vy: o.v?.[1], vz: o.v?.[2], r: c.r, g: c.g, b: c.b, life, size: w * 2, drag: o.drag, delay: o.delay, span: [bx - ax, by - ay, bz - az], ends: o.ends, sh: o.sh ?? SH.BEAM }, true);
  }

  /** lightning from a to b, jumping about and forking for as long as it lasts */
  bolt(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: THREE.Color, w: number, life: number, delay = 0): void {
    this.lights.add({ x: ax, y: ay, z: az, r: c.r, g: c.g, b: c.b, life, delay, size: w, span: [bx - ax, by - ay, bz - az], sh: SH.BOLT }, true);
  }

  /** a white-hot flash, with a lens streak across it */
  flash(x: number, y: number, z: number, size: number, c: THREE.Color, life = 0.22, streak = 2.2): void {
    this.lights.add({ x, y, z, r: c.r, g: c.g, b: c.b, life, size, grow: size * 1.5, a: 0.75, sh: SH.GLOW }, true);
    this.lights.add({ x, y, z, r: c.r, g: c.g, b: c.b, life: life * 0.7, size: size * 0.5, grow: size, sh: SH.ORB, ph: 0 }, true);
    if (streak) this.lights.add({ x, y, z, r: c.r, g: c.g, b: c.b, life: life * 2, size: size * streak, grow: size, sh: SH.FLARE }, true);
  }

  /** the front of a blast, seen as a shell of light */
  shell(x: number, y: number, z: number, R: number, life: number, c: THREE.Color, delay = 0): void {
    this.lights.add({ x, y, z, r: c.r, g: c.g, b: c.b, life, delay, size: R * 0.2, grow: (R * 1.8) / life, spin: 0.4, sh: SH.SHELL }, true);
  }

  /** a ring of force: over the ground, or across a direction */
  shock(x: number, y: number, z: number, R: number, life: number, c: THREE.Color, n: V3a = [0, 0, 1], delay = 0): void {
    this.lights.add({ x, y, z, r: c.r, g: c.g, b: c.b, life, delay, size: R * 0.15, grow: (R * 1.85) / life, sh: SH.SHOCK, flat: n }, true);
  }

  /** the ground cracked open, light in the cracks */
  crack(x: number, y: number, R: number, life: number, c: THREE.Color, delay = 0): void {
    this.lights.add({ x, y, z: 5, r: c.r, g: c.g, b: c.b, life, delay, size: R * 1.1, grow: (R * 0.9) / life, sh: SH.CRACK, flat: [0, 0, 1] }, true);
  }

  /** a ball of fire in colour c: a heart, and billows thrown out round it that cool to smoke */
  fireball(x: number, y: number, z: number, R: number, c: THREE.Color, n: number, o: { life?: number; dark?: number; dir?: (d: V3a) => V3a; up?: number } = {}): void {
    const life = o.life ?? 1.1;
    this.stuff.add({ x, y, z, r: c.r, g: c.g, b: c.b, life: life * 0.9, size: R * 1.9, grow: (R * 1.1) / life, sh: SH.FIRE, dark: o.dark }, true);
    const N = Math.max(3, Math.round(n * (LEAN ? 0.6 : 1)));
    for (let k = 0; k < N; k++) {
      // (evenly round the ball, so it is a ball)
      const u = 1 - (2 * (k + 0.5)) / N;
      const a = k * 2.39996 + Math.random() * 0.5;
      const q = Math.sqrt(1 - u * u);
      let d: V3a = [q * Math.cos(a), q * Math.sin(a), u];
      if (o.dir) d = o.dir(d);
      const v = R * rnd(2.2, 4.2);
      const s = R * rnd(0.8, 1.35);
      this.stuff.add({ x: x + d[0] * R * 0.25, y: y + d[1] * R * 0.25, z: Math.max(R * 0.2, z + d[2] * R * 0.25), vx: d[0] * v, vy: d[1] * v, vz: d[2] * v + R * (o.up ?? 0.4), r: c.r, g: c.g, b: c.b, life: life * rnd(0.75, 1.25), size: s, grow: (s * 0.9) / life, drag: 3.4, grav: -R * 0.3, spin: rnd(-0.5, 0.5), sh: SH.FIRE, dark: o.dark }, true);
    }
  }

  /** shafts of light out of a point */
  rays(x: number, y: number, z: number, n: number, L: number, w: number, c: THREE.Color, life: number, dir?: (d: V3a) => V3a): void {
    for (let k = 0; k < n; k++) {
      const d = dir ? dir(rnd3()) : rnd3();
      const l = L * rnd(0.5, 1.2);
      this.lights.add({ x, y, z, r: c.r, g: c.g, b: c.b, life: life * rnd(0.6, 1.2), size: w * rnd(0.6, 1.4), grow: w, span: [d[0] * l, d[1] * l, d[2] * l], sh: SH.RAY }, true);
    }
  }

  /** sparks thrown everywhere, drawn out along their flight */
  sparks(x: number, y: number, z: number, n: number, v: number, c: THREE.Color[], life: number, o: { dir?: (d: V3a) => V3a; grav?: number; drag?: number; size?: number; len?: number } = {}): void {
    for (let k = 0; k < n; k++) {
      const d = o.dir ? o.dir(rnd3()) : rnd3();
      const q = v * rnd(0.35, 1.15);
      const col = c[k % c.length];
      this.streak(x, y, z, d[0] * q, d[1] * q, d[2] * q, col, life * rnd(0.55, 1.2), o.len ?? 0.05, o.drag ?? 1.8, o.grav ?? 500, (o.size ?? 12) * 2 * rnd(0.6, 1.4));
    }
  }

  /** embers: small balls of light that drift down and wink out */
  embers(x: number, y: number, z: number, n: number, v: number, c: THREE.Color[], life: number, size: number, o: { dir?: (d: V3a) => V3a; grav?: number; drag?: number; sh?: number } = {}): void {
    for (let k = 0; k < n; k++) {
      const d = o.dir ? o.dir(rnd3()) : rnd3();
      const q = v * rnd(0.2, 1.1);
      const col = c[k % c.length];
      this.lights.add({ x, y, z, vx: d[0] * q, vy: d[1] * q, vz: d[2] * q, r: col.r, g: col.g, b: col.b, life: life * rnd(0.6, 1.3), size: size * rnd(0.6, 1.5), drag: o.drag ?? 2, grav: o.grav ?? 140, sh: o.sh ?? SH.ORB });
    }
  }

  /** dust rolling out over the ground */
  dust(x: number, y: number, n: number, v: number, size: number, r: number, g: number, b: number, life = 1.2): void {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4;
      const q = v * rnd(0.35, 1.2);
      this.smoke({ a: 0.7, x: x + Math.cos(a) * size * 0.4, y: y + Math.sin(a) * size * 0.4, z: size * rnd(0.05, 0.3), vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: v * 0.06, r, g, b, life: life * rnd(0.7, 1.2), size: size * rnd(0.6, 1.2), grow: size * 1.1, drag: 2.8, grav: -20, spin: rnd(-0.6, 0.6) });
    }
  }

  // ---------------------------------------------------------------- the match's
  /** a burst of sparks */
  burst(x: number, y: number, z: number, n: number, speed: number, c: THREE.Color, size: number, life: number, grav = 650): void {
    this.sparks(x, y, z, Math.round(n * 0.45), speed * 1.2, [c], life, { grav, size: size * 0.32, len: 0.05, drag: 1.5 });
    this.embers(x, y, z, Math.round(n * 0.2), speed * 0.8, [c], life, size * 0.7, { grav, drag: 1.5 });
  }

  /**
   * A touch of the ball: power as the game measures it. Sizes from the real game frame by frame: a small
   * warm glow at the contact, a third to a half as wide as the ball, yellow going red and gone in 0.15 s;
   * a few fine sparks; and, low down, a pale ripple running out through the grass.
   */
  impact(x: number, y: number, z: number, power: number): void {
    const k = Math.min(1, power / 3000);
    if (k < 0.12) return;
    this.lights.add({ x, y, z, r: 1.9, g: 0.72, b: 0.1, life: 0.09, size: 40 + 26 * k, sh: SH.GLOW, a: 0.75 }, true);
    this.lights.add({ x, y, z, r: 1.5, g: 0.3, b: 0.05, life: 0.17, size: 52 + 34 * k, sh: SH.GLOW, a: 0.55 }, true);
    this.sparks(x, y, z, Math.round(2 + 9 * k), 500 + 900 * k, [HIT_SPARK], 0.26, { drag: 2.4, size: 4.5, len: 0.04 });
    if (this.grass && z < 230 && k > 0.25) this.shock(x, y, 6, 110 + 130 * k, 0.17, HIT_RIPPLE);
  }

  /** a perfect hit: the same touch at full power, with a pale heart and more sparks thrown on ahead */
  perfect(x: number, y: number, z: number, bx: number, by: number, bz: number): void {
    const l = Math.hypot(bx - x, by - y, bz - z) || 1;
    const d: V3a = [(bx - x) / l, (by - y) / l, (bz - z) / l];
    const ahead = (r: V3a): V3a => {
      const v: V3a = [d[0] * 1.2 + r[0], d[1] * 1.2 + r[1], d[2] * 1.2 + r[2]];
      const m = Math.hypot(...v) || 1;
      return [v[0] / m, v[1] / m, v[2] / m];
    };
    this.lights.add({ x, y, z, r: 2.2, g: 1.2, b: 0.4, life: 0.12, size: 84, grow: 120, sh: SH.GLOW, a: 0.7 }, true);
    this.sparks(x, y, z, 14, 1700, [HIT_SPARK], 0.34, { dir: ahead, drag: 2.2, size: 5.5, len: 0.045 });
  }

  /** breaking the sound barrier: a ring snapping out across the car's way (d unit), a second behind
   * it, a cone of streaks thrown back */
  sonicBoom(x: number, y: number, z: number, d: V3a, tc: THREE.Color): void {
    const pale = light(tc, 2.2, 0.6);
    this.shock(x, y, z, 430, 0.42, pale, d);
    this.shock(x - d[0] * 90, y - d[1] * 90, z - d[2] * 90, 270, 0.34, light(tc, 2.4, 0.2), d, 0.06);
    this.lights.add({ x, y, z, r: pale.r, g: pale.g, b: pale.b, life: 0.16, size: 240, grow: 900, sh: SH.GLOW, a: 0.5 }, true);
    this.sparks(x, y, z, 26, 900, [pale], 0.4, { dir: (r) => [-d[0] * 1.2 + r[0] * 0.6, -d[1] * 1.2 + r[1] * 0.6, -d[2] * 1.2 + r[2] * 0.6], grav: 0, size: 8 });
  }

  /** a car destroyed: a ball of fire, a shock over the ground, burning wreckage trailing smoke */
  demo(x: number, y: number, z: number): void {
    const fire = new THREE.Color(2.6, 0.95, 0.16);
    const hot = new THREE.Color(3, 2.3, 1.3);
    this.flash(x, y, z, 700, hot, 0.2, 2.4);
    this.fireball(x, y, z + 20, 210, fire, 13, { life: 1.15, dark: 0.55, up: 0.9 });
    this.shell(x, y, z, 620, 0.4, hot);
    this.shock(x, y, 6, 900, 0.6, fire);
    this.crack(x, y, 330, 1.6, fire);
    this.sparks(x, y, z, 90, 2300, [hot, fire], 0.8, { grav: 900, size: 11 });
    this.embers(x, y, z, 40, 1300, [fire], 1.1, 22, { grav: 700 });
    this.dust(x, y, 12, 900, 150, 0.3, 0.28, 0.26, 1.4);
    for (let k = 0; k < (LEAN ? 4 : 7); k++) {
      const a = Math.random() * Math.PI * 2;
      this.rocket(x, y, z + 20, Math.cos(a) * rnd(400, 900), Math.sin(a) * rnd(400, 900), rnd(500, 1000), rnd(0.5, 0.9), (px, py, pz) => {
        this.stuff.add({ x: px, y: py, z: pz, r: fire.r, g: fire.g, b: fire.b, life: 0.7, size: 46, grow: 70, sh: SH.FIRE, dark: 0.45 });
      });
    }
  }

  /** something thrown, dropping `trail` behind it 60 times a second, then `end` where it stops */
  rocket(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, trail: (x: number, y: number, z: number, vx: number, vy: number, vz: number) => void, end?: (x: number, y: number, z: number) => void, grav = 1000): void {
    let due = 0;
    let done = false;
    this.during(life, (dt, t) => {
      if (done) return;
      vz -= grav * dt;
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      due += dt;
      if (due >= 1 / 60) {
        due = 0;
        trail(x, y, Math.max(8, z), vx, vy, vz);
      }
      if (z < 10 || t + dt >= life) {
        done = true;
        end?.(x, y, Math.max(8, z));
      }
    });
  }

  // ---------------------------------------------------------------- goals
  /** a goal: the scorer's explosion out of its mouth, and the stadium's own fire and fireworks */
  goal(x: number, y: number, z0: number, team: number, style = 0): void {
    // (from the mouth, thrown out toward the field: the back of the net would hide half of it)
    const sy = Math.sign(y) || 1;
    this.explode(x, sy * Math.min(Math.abs(y), 4950), Math.max(160, Math.min(z0, 520)), team, style, 1.35, sy);
    this.celebrate(team, sy);
  }

  /** an explosion in the open (the garage's preview): `k` scales it */
  preview(x: number, y: number, z: number, team: number, style: number, k: number): void {
    this.explode(x, y, z, team, style, k, 0);
  }

  private explode(x: number, y: number, z: number, team: number, style: number, K: number, sy: number): void {
    const tc = new THREE.Color(TEAM[team] ?? TEAM[0]);
    (EXPLOSIONS[style] ?? EXPLOSIONS[0])({
      fx: this,
      x, y, z, K, tc,
      c: light(tc, 2.3),
      pale: light(tc, 2.3, 0.3),
      hot: light(tc, 2.4, 0.55),
      // (what would go into the back of the net goes out over the field)
      out: (d) => (sy && d[1] * sy > 0 ? [d[0], -d[1] * 0.75, d[2]] : d),
      up: (d) => [d[0], sy && d[1] * sy > 0 ? -d[1] * 0.75 : d[1], Math.abs(d[2])],
      n: (v) => Math.round(v * Math.max(0.4, Math.min(1, K))),
      fz: Math.max(6, z - 300),
      // toward the middle of the pitch
      in: sy ? [0, -sy, 0] : [0, 0, 1],
    });
  }

  /** what the stadium does whatever the explosion: fire roaring up off the goal's housing, paper
   * coming down over that end, fireworks from behind the stands in the scorers' colour */
  private celebrate(team: number, sy: number): void {
    const tc = new THREE.Color(TEAM[team] ?? TEAM[0]);
    const c = light(tc, 2.6);
    const gy = sy * 5300;
    this.during(1.3, (dt) => {
      for (const gx of [-1250, 1250])
        if (Math.random() < dt * 34) {
          this.lights.add({ x: gx + rnd(-30, 30), y: gy + rnd(-30, 30), z: 830, vx: rnd(-90, 90), vy: rnd(-90, 90), vz: rnd(2300, 3200), r: c.r, g: c.g, b: c.b, life: rnd(0.6, 0.9), size: 190, grow: 380, a: 0.6, from: 0.15, drag: 2.1, grav: -300, sh: SH.FIRE, dark: 0 }, true);
          this.streak(gx, gy, 830, rnd(-300, 300), rnd(-300, 300), rnd(2600, 3800), light(tc, 3, 0.5), 0.8, 0.04, 1.2, 700, 13);
        }
    });
    const cc = [tc, new THREE.Color(0xffd34a), WHITE, light(tc, 1, 0.35)];
    for (let k = 0; k < 240; k++) {
      const p = cc[k % cc.length];
      this.stuff.add({ x: rnd(-3500, 3500), y: gy * rnd(0.35, 0.95), z: rnd(2000, 3400), vx: rnd(-150, 150), vy: rnd(-150, 150), vz: -100, r: p.r, g: p.g, b: p.b, life: rnd(4, 6.5), size: rnd(46, 72), drag: 0.9, grav: 330, sh: SH.CONFETTI, delay: Math.random() * 1.6 });
    }
    for (let k = 0; k < (LEAN ? 7 : 12); k++) {
      const a = (k / 12) * Math.PI * 2 + Math.random() * 0.3;
      const bx = Math.cos(a) * 6800, by = Math.sin(a) * 8200;
      this.at(rnd(0.4, 2.6), () => this.firework(bx, by, 1900, -bx * 0.3 + rnd(-200, 200), -by * 0.28 + rnd(-200, 200), rnd(1900, 2600), rnd(0.9, 1.25), k % 3 ? c : light(tc, 3, 0.5), 1.25, k % 4));
    }
  }

  /** a shell: up on a tail of sparks, then a flower of light: 0 a peony, 1 a ring, 2 a willow in gold,
   * 3 a palm whose fronds crackle */
  firework(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color, K: number, kind: number): void {
    const gold = new THREE.Color(2.8, 1.9, 0.6);
    this.rocket(
      x, y, z, vx, vy, vz, life,
      (px, py, pz, a, b, q) => {
        this.streak(px, py, pz, a * 0.25 + rnd(-60, 60), b * 0.25 + rnd(-60, 60), q * 0.25, gold, 0.4, 0.05, 2, 300, 16 * K);
        this.lights.add({ x: px, y: py, z: pz, r: 3, g: 2.8, b: 2.4, life: 0.05, size: 70 * K, sh: SH.STAR }, true);
      },
      (px, py, pz) => {
        const pale = c.clone().lerp(new THREE.Color(3, 3, 3), 0.5);
        this.flash(px, py, pz, 330 * K, c, 0.14, 1.6);
        const n = LEAN ? 26 : 46;
        const ax = rnd3();
        const t = new THREE.Vector3(...ax);
        const e1 = new THREE.Vector3(0.3, 0.5, 0.8).cross(t).normalize();
        const e2 = t.clone().cross(e1);
        for (let k = 0; k < n; k++) {
          const u = 1 - (2 * (k + 0.5)) / n, g = k * 2.39996, q = Math.sqrt(1 - u * u);
          let d: V3a = [q * Math.cos(g), q * Math.sin(g), u];
          if (kind === 1) {
            const w = (k / n) * Math.PI * 2;
            d = [e1.x * Math.cos(w) + e2.x * Math.sin(w), e1.y * Math.cos(w) + e2.y * Math.sin(w), e1.z * Math.cos(w) + e2.z * Math.sin(w)];
          }
          const v = (kind === 2 ? 620 : 1050) * K * rnd(0.9, 1.08);
          const p = kind === 2 ? gold : c;
          this.lights.add({ x: px, y: py, z: pz, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, r: p.r, g: p.g, b: p.b, life: (kind === 2 ? 1.9 : 1.05) * rnd(0.85, 1.15), size: 34 * K, len: kind === 2 ? 0.3 : 0.2, drag: 1.7, grav: kind === 2 ? 330 : 260, sh: SH.SPARK }, true);
        }
        this.embers(px, py, pz, kind === 3 ? 34 : 14, 900 * K, [pale], 1.2, 80 * K, { sh: SH.STAR, grav: 220 });
      },
      700,
    );
  }

  update(dt: number): void {
    for (let k = this.later.length - 1; k >= 0; k--) {
      const l = this.later[k];
      l.t -= dt;
      if (l.t <= 0) {
        this.later.splice(k, 1);
        l.fn();
      }
    }
    for (let k = this.going.length - 1; k >= 0; k--) {
      const g = this.going[k];
      g.fn(dt, g.t);
      g.t += dt;
      if (g.t >= g.life) this.going.splice(k, 1);
    }
    this.lights.update(dt);
    this.stuff.update(dt);
  }
}
