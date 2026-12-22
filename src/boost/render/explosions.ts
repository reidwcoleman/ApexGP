import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import { type FX, light, rnd, rnd3, SH, turned, type V3a } from './fx.ts';

/**
 * The sixteen goal explosions, in the garage's order. Each is a little scene (a beat of warning, the
 * blast, what hangs in the air after) built from the effects' small moves (fx.ts): a few big pictures
 * and some hundreds of sparks the graphics chip flies by itself.
 */
export interface Ex {
  fx: FX;
  x: number;
  y: number;
  z: number;
  /** its scale: 1.35 at a goal, 0.42 in the garage */
  K: number;
  /** the team's colour, and it as light: full, paler, nearly white */
  tc: THREE.Color;
  c: THREE.Color;
  pale: THREE.Color;
  hot: THREE.Color;
  /** a direction turned out of the net; the same, and upward */
  out: (d: V3a) => V3a;
  up: (d: V3a) => V3a;
  /** how many, for this scale */
  n: (v: number) => number;
  /** the floor under it */
  fz: number;
  /** toward the middle of the pitch */
  in: V3a;
}
const LEAN = chromebook();
const TAU = Math.PI * 2;
const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

/** the star falls in on itself, a beat, and blows apart */
function supernova({ fx, x, y, z, K, c, pale, hot, out, n, fz }: Ex): void {
  const T = 0.34;
  for (let k = 0; k < n(150); k++) {
    const d = rnd3();
    const r = rnd(600, 1300) * K;
    const life = T * rnd(0.75, 1);
    fx.streak(x + d[0] * r, y + d[1] * r, Math.max(20, z + d[2] * r), (-d[0] * r) / life, (-d[1] * r) / life, (-d[2] * r) / life, pale, life, 0.09, 0, 0, 16 * K);
  }
  fx.spark({ x, y, z, r: hot.r, g: hot.g, b: hot.b, life: T, size: 900 * K, grow: (-800 * K) / T, sh: SH.STAR }, true);
  fx.at(T, () => {
    fx.flash(x, y, z, 1700 * K, hot, 0.3, 3);
    fx.fireball(x, y, z, 480 * K, c, 18, { life: 1.5, dark: 0.35, dir: out });
    fx.rays(x, y, z, n(20), 3000 * K, 300 * K, pale, 0.65, out);
    fx.shell(x, y, z, 1700 * K, 0.55, hot);
    fx.shell(x, y, z, 3000 * K, 1.0, c, 0.05);
    fx.shock(x, y, fz, 3800 * K, 1.2, pale);
    fx.crack(x, y, 1100 * K, 2.4, c);
    fx.sparks(x, y, z, n(230), 5200 * K, [hot, c, c, pale], 1.0, { dir: out, size: 20 * K, len: 0.06 });
    fx.embers(x, y, z, n(90), 2300 * K, [c, pale], 1.7, 70 * K, { dir: out });
    fx.embers(x, y, z, n(70), 1500 * K, [hot], 2.6, 90 * K, { dir: out, sh: SH.STAR, grav: 40, drag: 2.4 });
  });
}

/** wave after wave of force over the floor, the turf thrown up, plates of energy tumbling away */
function shockwave({ fx, x, y, z, K, c, pale, hot, tc, up, n, fz }: Ex): void {
  const ice = light(tc.clone().lerp(C(0.08, 0.62, 1), 0.7), 2.2);
  fx.flash(x, y, z, 1300 * K, hot, 0.24, 3);
  fx.beam(x, y, fz, x, y, fz + 5200 * K, pale, 170 * K, 0.8);
  fx.beam(x, y, fz, x, y, fz + 5200 * K, ice, 420 * K, 0.6);
  fx.crack(x, y, 1700 * K, 2.6, ice);
  for (let k = 0; k < 5; k++) {
    fx.shock(x, y, fz + 4 + k, (2000 + k * 850) * K, 0.85 + k * 0.12, k % 2 ? ice : c, [0, 0, 1], k * 0.16);
    fx.shell(x, y, z, (900 + k * 520) * K, 0.5, k % 2 ? c : ice, k * 0.16);
    fx.at(k * 0.16, () => fx.dust(x, y, n(14), (1700 + k * 500) * K, 260 * K, 0.27, 0.29, 0.34, 0.9));
  }
  for (let k = 0; k < n(26); k++) {
    const d = up(rnd3());
    const v = rnd(900, 2600) * K;
    const p = k % 3 ? c : ice;
    fx.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v + 700 * K, r: p.r, g: p.g, b: p.b, life: rnd(1.0, 1.8), size: rnd(90, 210) * K, drag: 0.9, grav: 1100, spin: rnd(-5, 5), sh: SH.HEX }, true);
  }
  for (let k = 0; k < n(9); k++) {
    const a = (k / 9) * TAU + rnd(-0.2, 0.2);
    const L = rnd(1300, 2500) * K;
    fx.bolt(x, y, fz + 30, x + Math.cos(a) * L, y + Math.sin(a) * L, fz + 20, ice, 420 * K, 0.3, rnd(0, 0.6));
  }
  fx.sparks(x, y, z, n(170), 4400 * K, [pale, ice, c], 0.8, { dir: up, size: 17 * K });
}

/** a barrage: shell after shell out of the goal, each a flower of its own */
function fireworks({ fx, x, y, z, K, c, hot, up, n }: Ex): void {
  fx.flash(x, y, z, 1100 * K, hot, 0.24, 3);
  fx.fireball(x, y, z, 260 * K, c, 8, { life: 0.8, dark: 0.35 });
  fx.sparks(x, y, z, n(110), 3200 * K, [hot, c], 0.7, { dir: up, size: 16 * K });
  const N = Math.round((LEAN ? 13 : 20) * Math.max(0.55, Math.min(1, K)));
  for (let k = 0; k < N; k++) {
    const d = up(rnd3());
    const v = rnd(1000, 2000) * K;
    const p = k % 3 ? new THREE.Color().setHSL(Math.random(), 1, 0.55).multiplyScalar(2.6) : c;
    fx.at(k * 0.085, () => {
      fx.flash(x, y, z, 260 * K, hot, 0.1, 0);
      fx.firework(x, y, z, d[0] * v, d[1] * v, (d[2] * 0.8 + 0.7) * v, rnd(0.4, 0.8), p, K * 1.15, k % 4);
    });
  }
}

/** a twister climbing to the roof, everything in it swirling, lightning down its sides */
function vortex({ fx, x, y, z, K, c, pale, tc, n, fz }: Ex): void {
  const vio = light(tc.clone().lerp(C(0.32, 0.05, 1), 0.8), 2.3);
  const H = 3000 * K;
  fx.flash(x, y, z, 900 * K, pale, 0.25, 2.4);
  for (let k = 0; k < n(LEAN ? 64 : 90); k++) {
    // (the funnel's wall: cloud and fire, wider as it climbs)
    const t = Math.random();
    const a = Math.random() * TAU;
    const r = (120 + t * t * 900) * K;
    const p = k % 3 ? c : vio;
    const e = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: fz + t * H * 0.75, vz: rnd(500, 1300) * K, r: p.r, g: p.g, b: p.b, life: rnd(1.2, 2.1), size: (190 + t * 380) * K, grow: 150 * K, ox: x, oy: y, ow: 7.5 - t * 3.5, or: 90 * K, delay: t * 0.45 };
    if (k % 3 === 0) fx.smoke({ ...e, size: e.size * 1.15, sh: SH.FIRE, dark: 0.4, from: 0.2 }, true);
    else fx.spark({ ...e, a: 0.3, sh: SH.NEBULA }, true);
  }
  for (let k = 0; k < n(300); k++) {
    const t = Math.random();
    const a = t * TAU * 4 + (k % 3) * (TAU / 3);
    const r = (110 + t * t * 950) * K;
    const p = k % 6 === 0 ? pale : k % 3 ? c : vio;
    fx.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: fz + t * H * 0.6, vz: rnd(700, 2000) * K, r: p.r, g: p.g, b: p.b, life: rnd(1.1, 2.2), size: rnd(26, 60) * K, ox: x, oy: y, ow: 9 - t * 4, or: 110 * K, delay: t * 0.4, sh: k % 5 ? SH.ORB : SH.STAR });
  }
  for (let k = 0; k < 6; k++) {
    fx.spark({ x, y, z: fz + 20 + k * H * 0.13, vz: 420 * K, r: c.r, g: c.g, b: c.b, life: 1.7, size: (500 + k * 260) * K, grow: 420 * K, spin: 6 - k * 0.5, delay: k * 0.09, a: 0.8, flat: [0, 0, 1], sh: SH.SWIRL }, true);
    const a = Math.random() * TAU;
    fx.bolt(x + Math.cos(a) * 700 * K, y + Math.sin(a) * 700 * K, fz + H, x + Math.cos(a + 1) * 200 * K, y + Math.sin(a + 1) * 200 * K, fz, vio, 520 * K, 0.22, 0.25 + k * 0.22);
  }
  fx.shock(x, y, fz, 2600 * K, 1.0, c);
  fx.shock(x, y, fz + 3, 3400 * K, 1.3, vio, [0, 0, 1], 0.5);
  fx.dust(x, y, n(16), 1300 * K, 280 * K, 0.26, 0.26, 0.31, 1.3);
}

/** three cannons, one after another: paper in every colour, ribbons, glitter */
function confetti({ fx, x, y, z, K, c, hot, up, n }: Ex): void {
  const cols = [0xff4060, 0x40c8ff, 0xffe040, 0x50f080, 0xb070ff, 0xffffff, 0xff8a30].map((h) => new THREE.Color(h));
  for (let b = 0; b < 3; b++)
    fx.at(b * 0.24, () => {
      const s = (b - 1) * 0.55;
      fx.flash(x + s * 300 * K, y, z, 620 * K, hot, 0.18, 2);
      fx.shell(x + s * 300 * K, y, z, 900 * K, 0.4, b % 2 ? c : hot);
      for (let k = 0; k < n(210); k++) {
        const r = up(rnd3());
        const v = rnd(1500, 4300) * K;
        const p = cols[k % cols.length];
        fx.smoke({ x: x + s * 300 * K, y, z, vx: (r[0] * 0.65 + s) * v, vy: r[1] * v * 0.8, vz: (r[2] * 0.7 + 0.55) * v, r: p.r, g: p.g, b: p.b, life: rnd(3.4, 5.6), size: rnd(58, 95) * K + 5, drag: 1.9, grav: 640 * Math.max(0.5, K), sh: SH.CONFETTI });
      }
      // ribbons: strings of light that fly out and sag
      for (let k = 0; k < n(16); k++) {
        const r = up(rnd3());
        const v = rnd(1700, 3000) * K;
        const p = light(cols[(k + b) % cols.length], 2);
        fx.spark({ x, y, z, vx: (r[0] * 0.8 + s) * v, vy: r[1] * v, vz: (r[2] * 0.6 + 0.6) * v, r: p.r, g: p.g, b: p.b, life: rnd(1.4, 2.1), size: 26 * K, len: 0.4, drag: 1.4, grav: 900 * K, sh: SH.SPARK }, true);
      }
      fx.dust(x + s * 300 * K, y, n(6), 600 * K, 240 * K, 0.85, 0.86, 0.9, 0.9);
    });
  fx.embers(x, y, z, n(90), 2300 * K, [hot, C(2.8, 2.3, 1)], 2.6, 80 * K, { dir: up, sh: SH.STAR, grav: 160 });
}

/** light whirls in round a dark heart, a beat of nothing, then two blinding jets */
function blackHole({ fx, x, y, z, K, c, pale, hot, tc, out, n, fz }: Ex): void {
  const T = 1.15;
  const amber = light(tc.clone().lerp(C(1, 0.34, 0.05), 0.85), 2.3);
  const vio = light(tc.clone().lerp(C(0.3, 0.04, 1), 0.8), 2.3);
  const tilt: V3a = [0.25, 0.42, 0.87];
  fx.spark({ x, y, z, r: amber.r, g: amber.g, b: amber.b, life: T, size: 1100 * K, grow: 1500 * K, spin: 5, flat: tilt, sh: SH.DISC }, true);
  fx.spark({ x, y, z, r: c.r, g: c.g, b: c.b, life: T, size: 1700 * K, grow: 1700 * K, spin: 3, a: 0.8, flat: tilt, sh: SH.SWIRL }, true);
  // (its light bent up over the top of it)
  fx.spark({ x, y, z, r: hot.r, g: hot.g, b: hot.b, life: T, size: 1010 * K, grow: 90 * K, sh: SH.RING }, true);
  fx.smoke({ x, y, z, r: 0, g: 0, b: 0, life: T + 0.05, size: 1240 * K, grow: 90 * K, sh: SH.ORB }, true);
  for (let k = 0; k < n(330); k++) {
    const r = rnd(500, 1900) * K;
    const a = Math.random() * TAU;
    const p = k % 4 === 0 ? pale : k % 2 ? amber : vio;
    fx.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: Math.max(12, z + rnd(-60, 60) * K), r: p.r, g: p.g, b: p.b, life: T * rnd(0.5, 1), size: rnd(18, 46) * K, ox: x, oy: y, ow: rnd(4, 9), or: (-r / T) * 0.8, sh: SH.ORB });
  }
  fx.at(T, () => {
    fx.flash(x, y, z, 1900 * K, hot, 0.3, 4);
    for (const s of [1, -1]) {
      const L = 4600 * K * s;
      fx.spark({ x, y, z, r: hot.r, g: hot.g, b: hot.b, life: 1.1, size: 360 * K, grow: 500 * K, span: [L * 0.22, L * 0.1, L], sh: SH.RAY }, true);
      fx.beam(x, y, z, x + L * 0.22, y + L * 0.1, z + L, vio, 130 * K, 0.9);
    }
    fx.shock(x, y, z, 2900 * K, 0.9, amber, tilt);
    fx.shock(x, y, fz, 3600 * K, 1.2, vio, [0, 0, 1], 0.08);
    fx.shell(x, y, z, 2600 * K, 0.8, vio);
    fx.fireball(x, y, z, 300 * K, vio, 10, { life: 1.1, dark: 0.12, dir: out });
    fx.sparks(x, y, z, n(230), 5000 * K, [hot, amber, vio], 1.0, { dir: out, size: 18 * K });
    fx.embers(x, y, z, n(80), 1900 * K, [amber, vio], 2.0, 56 * K, { dir: out });
  });
}

/** a black cloud gathers over the goal and strikes it, again and again */
function thunderstorm({ fx, x, y, z, K, c, pale, tc, n, up, fz }: Ex): void {
  const el = light(tc.clone().lerp(C(0.2, 0.42, 1), 0.7), 2.3);
  const top = fz + 2500 * K;
  for (let k = 0; k < n(34); k++) {
    const a = Math.random() * TAU;
    const r = Math.sqrt(Math.random()) * 1300 * K;
    const q = rnd(0.12, 0.26);
    fx.smoke({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.7, z: top + rnd(-160, 260) * K, vx: rnd(-90, 90) * K, vy: rnd(-90, 90) * K, r: q, g: q * 1.05, b: q * 1.25, life: rnd(2.2, 3), size: rnd(620, 1000) * K, grow: 160 * K, sh: SH.SMOKE, a: 0.92 }, true);
  }
  for (let k = 0; k < 9; k++) {
    const t = 0.18 + k * 0.2 + rnd(0, 0.08);
    const main = k === 0 || k === 5 || k === 8;
    const px = main ? x : x + rnd(-1300, 1300) * K;
    const py = main ? y : y + rnd(-700, 700) * K;
    fx.bolt(x + rnd(-500, 500) * K, y + rnd(-300, 300) * K, top, px, py, fz, k % 2 ? el : pale, (main ? 900 : 560) * K, main ? 0.34 : 0.2, t);
    fx.at(t, () => {
      fx.spark({ x, y, z: top, r: el.r, g: el.g, b: el.b, life: 0.18, size: 2600 * K, a: 0.5, sh: SH.GLOW }, true);
      fx.flash(px, py, fz + 30, (main ? 900 : 480) * K, pale, 0.16, main ? 3 : 1.6);
      fx.shock(px, py, fz, (main ? 1900 : 900) * K, 0.55, el);
      fx.crack(px, py, (main ? 700 : 380) * K, 1.5, el);
      fx.sparks(px, py, fz + 20, n(main ? 60 : 24), 2600 * K, [pale, el], 0.6, { dir: up, grav: 1300, size: 14 * K });
      if (main) fx.fireball(px, py, fz + 140 * K, 210 * K, c, 7, { life: 0.9, dark: 0.25 });
    });
  }
}

/** fireballs streak down out of the sky and crater the pitch round the goal */
function meteors({ fx, x, y, z, K, c, hot, tc, n, up, fz, in: dir }: Ex): void {
  const fire = light(turned(tc, tc.b > tc.r ? -0.03 : 0.01), 2.3);
  const hit = (px: number, py: number, k: number) => {
    fx.flash(px, py, fz + 60, 900 * k, hot, 0.2, 2.4);
    fx.fireball(px, py, fz + 130 * k, 270 * k, fire, 9, { life: 1.15, dark: 0.4, up: 1.4 });
    fx.shock(px, py, fz, 1700 * k, 0.75, fire);
    fx.crack(px, py, 620 * k, 2.6, fire);
    fx.sparks(px, py, fz + 20, n(60), 2700 * k, [hot, fire], 0.9, { dir: up, grav: 1500, size: 16 * k });
    fx.dust(px, py, n(9), 1100 * k, 210 * k, 0.34, 0.3, 0.27, 1.3);
    for (let q = 0; q < n(12); q++) {
      const d = up(rnd3());
      const v = rnd(700, 1700) * k;
      fx.smoke({ x: px, y: py, z: fz + 20, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v + 400 * k, r: 0.2, g: 0.16, b: 0.13, life: rnd(0.9, 1.5), size: rnd(20, 50) * k, grav: 1700, spin: rnd(-8, 8), sh: SH.PIXEL });
    }
  };
  fx.flash(x, y, z, 700 * K, hot, 0.2, 2.4);
  fx.fireball(x, y, z, 260 * K, c, 8, { life: 0.9, dark: 0.35 });
  const N = LEAN ? 6 : 8;
  for (let k = 0; k < N; k++) {
    const s = (k === 3 ? 1.5 : rnd(0.7, 1)) * K;
    const px = k === 3 ? x : x + rnd(-1500, 1500) * K;
    const py = k === 3 ? y : y + (dir[1] ? dir[1] * rnd(0, 1500) : rnd(-900, 900)) * K;
    const T = 0.5;
    const H = 3400 * K;
    const vx = rnd(1100, 2300) * K;
    fx.at(0.12 + k * 0.17, () =>
      fx.rocket(
        px - vx * T, py, fz + H, vx, 0, -H / T, T + 0.05,
        (ax, ay, az, bx, by, bz) => {
          for (let q = 0; q < 2; q++) {
            const j = (q / 2) * (1 / 60);
            fx.smoke({ x: ax - bx * j, y: ay - by * j, z: az - bz * j, vx: rnd(-40, 40), vy: rnd(-40, 40), r: fire.r, g: fire.g, b: fire.b, life: rnd(0.45, 0.75), size: 230 * s, grow: 90 * s, sh: SH.FIRE, dark: 0.35, from: 0.15 }, true);
          }
          fx.spark({ x: ax, y: ay, z: az, vx: bx, vy: by, vz: bz, r: hot.r, g: hot.g, b: hot.b, life: 0.05, size: 340 * s, sh: SH.GLOW }, true);
        },
        (ax, ay) => hit(ax, ay, s),
        0,
      ),
    );
  }
}

/** a white-cold blast: spears of ice burst up out of the pitch, flakes drift down after */
function frostNova({ fx, x, y, z, K, pale, tc, out, n, fz }: Ex): void {
  const ice = light(tc.clone().lerp(C(0.16, 0.62, 1), 0.85), 1.9);
  const white = C(1.5, 2.0, 2.3);
  fx.flash(x, y, z, 1400 * K, white, 0.28, 3);
  fx.shell(x, y, z, 1700 * K, 0.6, ice);
  fx.shell(x, y, z, 2700 * K, 0.9, pale, 0.08);
  fx.shock(x, y, fz, 3300 * K, 1.1, ice);
  fx.crack(x, y, 1500 * K, 3, ice);
  const N = n(LEAN ? 34 : 48);
  for (let k = 0; k < N; k++) {
    // (three rings of spears, each leaning out, each a beat later)
    const ring = k % 3;
    const a = (k / N) * TAU * 3 + rnd(-0.1, 0.1);
    const r = (330 + ring * 420 + rnd(-80, 80)) * K;
    const L = (900 - ring * 170 + rnd(-150, 220)) * K;
    const lean = 0.3 + ring * 0.2;
    fx.smoke({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: fz - 10, r: 0.62 + 0.25 * tc.r, g: 0.86, b: 1.05, life: rnd(1.7, 2.3), size: rnd(130, 220) * K, delay: ring * 0.09, span: [Math.cos(a) * L * lean, Math.sin(a) * L * lean, L], a: 0.93, sh: SH.SPIKE }, true);
  }
  for (let k = 0; k < n(16); k++) fx.smoke({ x: x + rnd(-900, 900) * K, y: y + rnd(-900, 900) * K, z: fz + 60 * K, vx: rnd(-500, 500) * K, vy: rnd(-500, 500) * K, vz: 60, r: 0.3, g: 0.46, b: 0.6, life: rnd(1.6, 2.6), size: 420 * K, grow: 260 * K, drag: 1.6, a: 0.32 }, true);
  for (let k = 0; k < n(70); k++) {
    const d = out(rnd3());
    const v = rnd(900, 3600) * K;
    fx.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v + 300 * K, r: ice.r, g: ice.g, b: ice.b, life: rnd(0.7, 1.4), size: rnd(60, 150) * K, len: 0.05, drag: 1.7, grav: 900, sh: SH.SHARD });
  }
  fx.embers(x, y, z + 300 * K, n(90), 2300 * K, [ice, ice, white], 3.6, 110 * K, { dir: out, sh: SH.FLAKE, drag: 1.7, grav: 260 });
  fx.sparks(x, y, z, n(120), 4000 * K, [white, ice], 0.7, { dir: out, size: 15 * K });
}

/** two dragons of fire wind up out of the goal round each other and meet in a roar */
function dragon({ fx, x, y, z, K, c, hot, tc, n, up, fz }: Ex): void {
  const ember = light(turned(tc, tc.b > tc.r ? 0.09 : -0.045), 2.4);
  const T = 1.45;
  fx.flash(x, y, z, 900 * K, hot, 0.2, 2.6);
  fx.shock(x, y, fz, 2000 * K, 0.8, ember);
  let due = 0;
  const at = (t: number, s: number): V3a => {
    const u = t / T;
    const a = s * Math.PI + u * TAU * 1.9;
    const r = Math.sin(Math.min(1, u * 1.04) * Math.PI) * 950 * K + 60 * K;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, fz + 120 * K + u * u * 2500 * K + u * 500 * K];
  };
  fx.during(T, (dt, t) => {
    due += dt;
    const step = LEAN ? 1 / 40 : 1 / 60;
    while (due > step) {
      due -= step;
      const q = Math.max(0, t - due);
      for (const s of [0, 1]) {
        const p = at(q, s);
        const o = at(q + 0.03, s);
        const col = s ? ember : c;
        // the body: fire laid along the path; the head: hotter, jaws of flame drawn out ahead of it
        fx.smoke({ x: p[0], y: p[1], z: p[2], vx: rnd(-50, 50), vy: rnd(-50, 50), vz: rnd(0, 120), r: col.r, g: col.g, b: col.b, life: rnd(0.6, 0.85), size: rnd(230, 330) * K, grow: 120 * K, grav: -160, sh: SH.FIRE, dark: 0.1, from: 0.15 }, true);
        const v = [(o[0] - p[0]) / 0.03, (o[1] - p[1]) / 0.03, (o[2] - p[2]) / 0.03] as V3a;
        fx.spark({ x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2], r: hot.r, g: hot.g, b: hot.b, life: 0.06, size: 380 * K, sh: SH.GLOW }, true);
        for (const e of [-1, 1]) fx.spark({ x: o[0], y: o[1], z: o[2] + e * 40 * K, vx: v[0], vy: v[1], vz: v[2] + e * 500 * K, r: hot.r, g: hot.g, b: hot.b, life: 0.09, size: 150 * K, len: 0.1, sh: SH.SPARK }, true);
        if (Math.random() < 0.6) fx.embers(p[0], p[1], p[2], 1, 700 * K, [ember], 1.3, 40 * K, { grav: 260 });
      }
    }
  });
  fx.at(T, () => {
    const h = at(T, 0);
    fx.flash(h[0], h[1], h[2], 1700 * K, hot, 0.3, 3.4);
    fx.fireball(h[0], h[1], h[2], 480 * K, ember, 16, { life: 1.5, dark: 0.35 });
    fx.shell(h[0], h[1], h[2], 2200 * K, 0.8, ember);
    fx.rays(h[0], h[1], h[2], n(16), 2300 * K, 260 * K, hot, 0.6);
    fx.sparks(h[0], h[1], h[2], n(190), 4200 * K, [hot, ember, c], 1.3, { grav: 900, size: 18 * K });
    fx.embers(h[0], h[1], h[2], n(80), 1800 * K, [ember], 2.4, 50 * K, { dir: up, grav: 300 });
  });
}

/** a spiral galaxy is born over the goal, turns, and scatters */
function galaxy({ fx, x, y, z, K, c, pale, hot, tc, out, n, fz }: Ex): void {
  const pink = light(tc.clone().lerp(C(1, 0.06, 0.5), 0.85), 2.0);
  const blue = light(tc.clone().lerp(C(0.05, 0.22, 1), 0.85), 2.1);
  const T = 2.3;
  const h = z + 500 * K;
  const tilt: V3a = [0.18, 0.5, 0.85];
  fx.flash(x, y, h, 900 * K, hot, 0.3, 3);
  for (const [p, s, w, sp] of [[blue, 700, 1300, 2.0], [pink, 500, 1050, 2.3], [pale, 300, 600, 2.6]] as const)
    fx.spark({ x, y, z: h, r: p.r, g: p.g, b: p.b, life: T, size: s * K, grow: w * K, spin: sp, flat: tilt, sh: SH.SWIRL, ph: 0.1 }, true);
  fx.spark({ x, y, z: h, r: hot.r, g: hot.g, b: hot.b, life: T, size: 520 * K, grow: -60 * K, sh: SH.GLOW }, true);
  for (let k = 0; k < n(LEAN ? 26 : 40); k++) {
    const r = rnd(200, 1500) * K;
    const a = (r / (1500 * K)) * 4 + (k % 2) * Math.PI + rnd(-0.4, 0.4);
    const p = k % 2 ? pink : blue;
    fx.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: h - Math.sin(a) * r * 0.45, r: p.r, g: p.g, b: p.b, life: T * rnd(0.7, 1), size: rnd(260, 560) * K, grow: 160 * K, a: 0.6, ox: x, oy: y, ow: 1.7, or: 160 * K, delay: rnd(0, 0.3), sh: SH.NEBULA }, true);
  }
  for (let k = 0; k < n(260); k++) {
    const u = Math.random();
    const r = (120 + u * 1700) * K;
    const a = u * 4.6 + (k % 2) * Math.PI + rnd(-0.35, 0.35);
    const p = k % 5 === 0 ? hot : k % 2 ? pink : blue;
    fx.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: h - Math.sin(a) * r * 0.45 + rnd(-40, 40) * K, r: p.r, g: p.g, b: p.b, life: T * rnd(0.6, 1.1), size: rnd(26, 74) * K, ox: x, oy: y, ow: 2.6 - u * 1.4, or: 190 * K, delay: u * 0.35, sh: k % 3 ? SH.STAR : SH.ORB });
  }
  fx.shock(x, y, fz, 2500 * K, 1.1, blue);
  fx.at(T * 0.8, () => {
    fx.flash(x, y, h, 1300 * K, hot, 0.3, 4);
    fx.shock(x, y, h, 3000 * K, 1.0, pink, tilt);
    fx.shell(x, y, h, 2200 * K, 0.8, blue);
    fx.sparks(x, y, h, n(160), 3800 * K, [hot, pink, blue, c], 1.2, { dir: out, grav: 200, size: 17 * K });
  });
}

/** a giant flower of light opens, three rows of petals, and sheds blossom */
function bloom({ fx, x, y, z, K, c, pale, hot, tc, up, n, fz }: Ex): void {
  const rose = light(tc.clone().lerp(C(1, 0.09, 0.38), 0.75), 1.8);
  const h = Math.max(fz + 250 * K, z);
  fx.flash(x, y, h, 900 * K, hot, 0.26, 2.4);
  for (let row = 0; row < 3; row++) {
    const N = [5, 8, 11][row];
    const p = [pale, rose, c][row];
    const L = [900, 1450, 1900][row] * K;
    const rise = [1.5, 0.75, 0.22][row];
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU + row * 0.35;
      const m = Math.hypot(1, rise);
      fx.spark({ x, y, z: h, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, vz: 26, r: p.r, g: p.g, b: p.b, life: 2.3 - row * 0.25, size: [520, 700, 820][row] * K, grow: 90 * K, delay: 0.08 + row * 0.2, span: [(Math.cos(a) / m) * L, (Math.sin(a) / m) * L, (rise / m) * L], a: 0.42, sh: SH.PETAL_BIG }, true);
    }
    fx.shell(x, y, h, (900 + row * 700) * K, 0.6, p, row * 0.2);
  }
  fx.spark({ x, y, z: h, r: hot.r, g: hot.g, b: hot.b, life: 2.2, size: 300 * K, a: 0.6, sh: SH.GLOW }, true);
  fx.shock(x, y, fz, 2700 * K, 1.2, rose);
  const pet = light(tc.clone().lerp(C(1, 0.5, 0.7), 0.85), 1);
  for (let k = 0; k < n(150); k++) {
    const d = up(rnd3());
    const v = rnd(700, 2600) * K;
    fx.smoke({ x, y, z: h, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v + 500 * K, r: pet.r, g: pet.g, b: pet.b, life: rnd(3, 5), size: rnd(56, 100) * K + 4, drag: 1.7, grav: 330 * Math.max(0.5, K), delay: rnd(0, 0.5), sh: SH.PETAL });
  }
  fx.embers(x, y, h, n(120), 1900 * K, [C(2.9, 2.3, 0.9), pale], 2.4, 46 * K, { dir: up, grav: -40, drag: 2 });
}

const GLYPH: Record<string, string[]> = {
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
};
/** blocks fly together into GOAL! over the net, hold, then the lot comes down */
function pixelBurst({ fx, x, y, z, K, c, pale, hot, tc, up, n, fz, in: dir }: Ex): void {
  const pal = [tc.clone(), light(tc, 1, 0.4), C(1, 0.88, 0.25), C(0.3, 1, 0.62)];
  fx.flash(x, y, z, 900 * K, hot, 0.2, 2.4);
  for (let k = 0; k < 4; k++) fx.shock(x, y, fz + 3, (900 + k * 600) * K, 0.5 + k * 0.08, k % 2 ? pale : c, [0, 0, 1], k * 0.09);
  // the word: every block slowed by the air so it stops exactly in its place
  const word = 'GOAL!';
  const s = 74 * K;
  const top = Math.max(fz + 1150 * K, z + 620 * K);
  // (read from the pitch: which way is right depends on which goal it is)
  const right = dir[1] ? -dir[1] : 1;
  const hold = 1.5;
  [...word].forEach((ch, li) =>
    GLYPH[ch].forEach((row, ry) =>
      [...row].forEach((on, rx) => {
        if (on === '0') return;
        const tx = x + right * (li * 6 + rx - (word.length * 6 - 2) / 2) * s;
        const tz = top + (6 - ry) * s;
        const p = pal[(li + (ry > 3 ? 1 : 0)) % 2];
        const drag = 7;
        const f = 1 - Math.exp(-drag * hold);
        const e = { x, y, z, r: p.r, g: p.g, b: p.b, size: s * 1.24, sh: SH.PIXEL };
        fx.smoke({ ...e, vx: ((tx - x) * drag) / f, vy: 0, vz: ((tz - z) * drag) / f, drag, life: hold * 1.02 }, true);
        const v = rnd3();
        fx.smoke({ ...e, x: tx, z: tz, vx: v[0] * 700 * K, vy: v[1] * 700 * K, vz: v[2] * 500 * K + 500 * K, spin: rnd(-6, 6), grav: 1700, life: rnd(1.0, 1.6), delay: hold }, true);
      }),
    ),
  );
  fx.at(hold, () => {
    fx.flash(x, y, top + 3 * s, 1100 * K, pale, 0.2, 3);
    fx.shock(x, y, top + 3 * s, 1900 * K, 0.6, c, dir[1] ? [0, 1, 0] : [0, 0, 1]);
  });
  for (let k = 0; k < n(190); k++) {
    // (out on eight ways, in steps, as an old machine would have it)
    const a = (Math.floor(Math.random() * 8) / 8) * TAU;
    const v = Math.ceil(Math.random() * 6) * 560 * K;
    const p = pal[k % 4];
    const d = up([Math.cos(a), Math.sin(a), 0]);
    const e = { x, y, z, vx: d[0] * v, vy: d[1] * v, vz: rnd(100, 1700) * K, life: rnd(0.8, 1.7), size: [40, 64, 92][k % 3] * K, drag: 1.3, grav: 1300 };
    if (k % 2) fx.smoke({ ...e, r: p.r, g: p.g, b: p.b, sh: SH.PIXEL });
    else fx.spark({ ...e, r: p.r * 2.4, g: p.g * 2.4, b: p.b * 2.4, sh: SH.PIXEL });
  }
}

/** the jump to light speed: the stars stretch, the tunnel opens, gone */
function hyperdrive({ fx, x, y, z, K, c, pale, hot, tc, n, fz, in: dir }: Ex): void {
  const star = light(tc.clone().lerp(C(0.4, 0.62, 1), 0.6), 2.3);
  const h = z + 200 * K;
  const T = 0.4;
  const across = (a: number): V3a => (dir[1] ? [Math.cos(a), 0, Math.sin(a)] : [Math.cos(a), Math.sin(a), 0]);
  const fly = (k: number, v: number, delay: number) => {
    const a = Math.random() * TAU;
    const w = across(a);
    const r = rnd(80, 1300) * K;
    const p = k % 3 === 0 ? hot : k % 3 === 1 ? star : c;
    const L = 60 * K;
    fx.spark({ x: x + w[0] * r, y: y + w[1] * r, z: Math.max(12, h + w[2] * r), vx: dir[0] * v + w[0] * v * 0.12, vy: dir[1] * v + w[1] * v * 0.12, vz: dir[2] * v + w[2] * v * 0.12, r: p.r, g: p.g, b: p.b, life: rnd(0.5, 0.9), size: rnd(12, 30) * K, delay, span: [dir[0] * L, dir[1] * L, dir[2] * L], ends: 3.4, sh: SH.BEAM });
  };
  fx.spark({ x, y, z: h, r: star.r, g: star.g, b: star.b, life: T, size: 1500 * K, grow: (-1400 * K) / T, sh: SH.FLARE }, true);
  fx.embers(x, y, h, n(70), 700 * K, [star], T * 1.4, 60 * K, { sh: SH.STAR, grav: 0 });
  for (let k = 0; k < n(190); k++) fly(k, rnd(1700, 3600) * K, T + rnd(0, 0.55));
  fx.at(T, () => {
    fx.flash(x, y, h, 1900 * K, hot, 0.28, 4);
    for (let k = 0; k < 7; k++) {
      const d = k * 0.07;
      fx.spark({ x, y, z: h, vx: dir[0] * 3300 * K, vy: dir[1] * 3300 * K, vz: dir[2] * 3300 * K, r: (k % 2 ? c : star).r, g: (k % 2 ? c : star).g, b: (k % 2 ? c : star).b, life: 0.95, delay: d, size: 300 * K, grow: 2300 * K, drag: 0.5, flat: dir, sh: SH.SHOCK }, true);
    }
    fx.rays(x, y, h, n(18), 3400 * K, 170 * K, star, 0.5, (d) => (dir[1] ? [d[0], dir[1] * Math.abs(d[1]) * 1.4, d[2]] : d));
    fx.shock(x, y, fz, 3000 * K, 0.9, c);
    fx.shell(x, y, h, 1900 * K, 0.6, pale);
  });
}

/** a wall of water thrown up out of the goal, falling back in drops, ripples running out */
function tidal({ fx, x, y, z, K, tc, up, n, fz }: Ex): void {
  const sea = light(tc.clone().lerp(C(0.1, 0.62, 0.95), 0.6), 1.15);
  const foam = C(0.62, 0.8, 0.92);
  const glow = light(tc.clone().lerp(C(0.05, 0.6, 1), 0.7), 1.8);
  fx.flash(x, y, z, 900 * K, light(glow, 1.3, 0.4), 0.24, 2.6);
  for (let k = 0; k < 6; k++) fx.shock(x, y, fz + k, (1300 + k * 560) * K, 1.0 + k * 0.1, k % 2 ? glow : light(glow, 1, 0.4), [0, 0, 1], k * 0.17);
  // the crown: fingers of water rising together and folding outward
  for (let k = 0; k < n(LEAN ? 54 : 84); k++) {
    const a = (k / 84) * TAU * 3 + rnd(-0.1, 0.1);
    const q = k % 3;
    const v = [520, 900, 1350][q] * K;
    const w = [3000, 2400, 1700][q] * K * rnd(0.8, 1.1);
    const d = up([Math.cos(a), Math.sin(a), 0]);
    const p = k % 4 === 0 ? foam : sea;
    fx.smoke({ x: x + d[0] * 160 * K, y: y + d[1] * 160 * K, z: fz + 20, vx: d[0] * v, vy: d[1] * v, vz: w, r: p.r, g: p.g, b: p.b, life: rnd(1.3, 1.9), size: rnd(230, 420) * K, grow: 160 * K, drag: 0.5, grav: 2900 * K, spin: rnd(-1.5, 1.5), a: 0.85, sh: SH.DROP }, true);
  }
  fx.dust(x, y, n(14), 1500 * K, 260 * K, 0.36, 0.5, 0.58, 1.1);
  for (let k = 0; k < n(7); k++) fx.smoke({ x: x + rnd(-250, 250) * K, y: y + rnd(-250, 250) * K, z: fz + 200 * K, vz: rnd(900, 2300) * K, r: 0.38, g: 0.54, b: 0.62, life: rnd(1, 1.6), size: 380 * K, grow: 380 * K, drag: 1.4, grav: 900 * K, a: 0.35 }, true);
  fx.sparks(x, y, fz + 60, n(150), 3300 * K, [glow, light(glow, 1.2, 0.5)], 1.1, { dir: (d) => { const u = up(d); return [u[0] * 0.7, u[1] * 0.7, u[2] * 0.6 + 0.6]; }, grav: 2300 * K, size: 15 * K });
  for (let k = 0; k < n(60); k++) fx.spark({ x: x + rnd(-1000, 1000) * K, y: y + rnd(-1000, 1000) * K, z: fz + rnd(20, 300) * K, vx: rnd(-120, 120), vy: rnd(-120, 120), vz: rnd(200, 700) * K, r: glow.r, g: glow.g, b: glow.b, life: rnd(1.6, 3), size: rnd(50, 170) * K, grav: -120, drag: 0.8, delay: rnd(0.3, 1.1), sh: SH.BUBBLE });
}

/** the machine pays out: a fountain of gold, rays turning behind it */
function jackpot({ fx, x, y, z, K, hot, tc, n, fz }: Ex): void {
  const gold = C(2.9, 1.95, 0.5);
  const tint = light(tc, 2.4, 0.1);
  const h = z + 260 * K;
  fx.flash(x, y, z, 1300 * K, C(3, 2.6, 1.6), 0.28, 3.4);
  fx.fireball(x, y, z, 260 * K, gold, 8, { life: 0.9, dark: 0.1 });
  for (let k = 0; k < 14; k++) {
    // a sunburst standing behind it
    const a = (k / 14) * TAU;
    const L = rnd(1900, 2500) * K;
    fx.spark({ x, y, z: h, r: (k % 2 ? gold : tint).r, g: (k % 2 ? gold : tint).g, b: (k % 2 ? gold : tint).b, life: 1.9, size: 330 * K, span: [Math.cos(a) * L, 0, Math.sin(a) * L], a: 0.75, sh: SH.RAY }, true);
  }
  const N = n(LEAN ? 190 : 300);
  for (let k = 0; k < N; k++) {
    const t = (k / N) * 1.3;
    const a = Math.random() * TAU;
    const w = rnd(150, 1050) * K;
    fx.smoke({ x, y, z: fz + 60, vx: Math.cos(a) * w, vy: Math.sin(a) * w, vz: rnd(2100, 3700) * K, r: 1, g: 0.77, b: 0.24, life: rnd(1.9, 2.8), size: rnd(76, 116) * K + 4, drag: 0.35, grav: 2300 * K, delay: t, sh: SH.COIN }, true);
  }
  for (let k = 0; k < n(90); k++) fx.spark({ x: x + rnd(-900, 900) * K, y: y + rnd(-900, 900) * K, z: fz + rnd(200, 2300) * K, r: 3, g: 2.6, b: 1.5, life: rnd(0.25, 0.5), size: rnd(110, 260) * K, delay: rnd(0.1, 2.2), sh: SH.STAR });
  for (let k = 0; k < 3; k++) fx.shock(x, y, fz + 3, (1600 + k * 700) * K, 0.9, k % 2 ? tint : gold, [0, 0, 1], k * 0.4);
  fx.sparks(x, y, z, n(130), 3700 * K, [gold, hot], 1.1, { dir: (d) => [d[0] * 0.7, d[1] * 0.7, Math.abs(d[2]) + 0.3], grav: 1200, size: 15 * K });
}

export const EXPLOSIONS: ((e: Ex) => void)[] = [supernova, shockwave, fireworks, vortex, confetti, blackHole, thunderstorm, meteors, frostNova, dragon, galaxy, bloom, pixelBurst, hyperdrive, tidal, jackpot];
