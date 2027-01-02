import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import type { V3 } from '../sim/math.ts';
import { type FX, light, rnd, SH, type V3a } from './fx.ts';
import { RK, type RibbonStyle } from './trail.ts';

/**
 * The sixteen boosts, in the garage's order: each a ribbon laid from the bells (its look: ribbonOf)
 * and what comes off it (shed), at so many a second whatever the frame rate, spread along the way the
 * car came so a fast one leaves no gaps.
 */
const RATE = chromebook() ? 0.7 : 1;
/** how bright a lit billow of the standard boost is (normal mode's film curve takes some off) */
const FULL = chromebook() ? 1.0 : 1.35;
const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const HOT = C(2.8, 2.6, 2.3);
const TEAM_LIGHT = [C(0.3, 0.9, 2.9), C(2.9, 0.85, 0.16)];

const styles = new Map<string, RibbonStyle>();
/** the ribbon a boost lays: colours, how long it hangs, how wide at the bell and at its end */
export function ribbonOf(trail: number, team: number, accent: number): RibbonStyle {
  const key = `${trail},${team},${accent}`;
  let st = styles.get(key);
  if (!st) styles.set(key, (st = ribbon(trail, team, accent)));
  return st;
}
function ribbon(trail: number, team: number, accent: number): RibbonStyle {
  const R = (kind: number, head: THREE.Color, body: THREE.Color, life: number, w0: number, w1: number): RibbonStyle => ({ head, body, life, w0, w1, kind });
  const tl = TEAM_LIGHT[team] ?? TEAM_LIGHT[0];
  switch (trail) {
    case 1: return R(RK.PLASMA, light(accent, 2.6, 0.5), light(accent, 2.3, 0.06), 0.42, 11, 20);
    case 2: return R(RK.RAINBOW, HOT, HOT, 0.65, 12, 26);
    case 3: return R(RK.LIGHTNING, C(2.4, 2.8, 3.3), C(0.45, 1.15, 3.1), 0.26, 13, 26);
    case 4: return R(RK.FIRE, C(3, 2.2, 0.9), C(2.7, 0.75, 0.08), 0.4, 14, 40);
    case 5: return R(RK.ENERGY, C(3, 2.6, 1.6), C(1.7, 1.15, 0.4), 0.6, 7, 16);
    case 6: return R(RK.FROST, C(2.6, 3, 3.2), C(0.7, 1.8, 3), 0.5, 11, 24);
    case 7: return R(RK.OOZE, C(1.7, 3, 0.6), C(0.35, 1.7, 0.08), 0.5, 13, 27);
    case 8: return R(RK.NEON, C(0.3, 2.5, 3), C(3, 0.4, 2.3), 0.6, 13, 18);
    case 9: return R(RK.VOID, C(2.3, 1.4, 3.2), C(1.2, 0.3, 3), 0.55, 15, 32);
    case 10: return R(RK.ENERGY, C(3, 2.4, 2.6), C(2.6, 0.85, 1.5), 0.5, 8, 20);
    case 11: return R(RK.ENERGY, C(3, 3, 3.2), C(0.75, 1.5, 3), 1.05, 13, 52);
    case 12: return R(RK.ENERGY, C(2.3, 3, 3.2), C(0.4, 1.9, 2.6), 0.4, 8, 15);
    case 13: return R(RK.ENERGY, C(3.2, 2.7, 1.5), C(2.9, 1.75, 0.28), 0.45, 9, 22);
    case 14: return R(RK.PIXEL, C(0.4, 3, 1.2), C(0.25, 2.2, 2.6), 0.55, 13, 20);
    case 15: return R(RK.ENERGY, C(2.8, 3, 3.2), C(1.0, 1.4, 3.2), 0.8, 6, 12);
    // (a hot heart to the flame at the bell; the flame itself is billows, see shed)
    default: return R(RK.FIRE, C(2.6, 2.0, 0.9), C(2.2, 0.9, 0.1), 0.16, 10, 20);
  }
}

export interface Jet {
  fx: FX;
  /** the bells, and halfway between them */
  noz: THREE.Vector3[];
  mid: THREE.Vector3;
  /** out of the bells, and the car's own speed */
  back: THREE.Vector3;
  vel: V3;
  team: number;
  accent: number;
  dt: number;
  time: number;
  /** how many (1), and how long they last (1) */
  parts: number;
  lk: number;
}

/** what comes off the trail this frame */
export function shed(trail: number, j: Jet): void {
  const { fx, back, vel, mid, dt, lk } = j;
  const jit = (a: number) => (Math.random() - 0.5) * a;
  /** f at every bell, `hz` times a second, somewhere along the way it came this frame */
  const each = (hz: number, f: (x: number, y: number, z: number) => void) => {
    const q = hz * dt * j.parts * RATE;
    for (const p of j.noz)
      for (let k = Math.floor(q + Math.random()); k > 0; k--) {
        const u = Math.random() * dt;
        f(p.x - vel.x * u, p.y - vel.y * u, Math.max(4, p.z - vel.z * u));
      }
  };
  /** thrown back out of the bell at `sp`, spread by `s`, keeping some of the car's own way */
  const off = (x: number, y: number, z: number, sp: number, s: number, carry = 0.15) => ({ x, y, z, vx: vel.x * carry + back.x * sp + jit(s), vy: vel.y * carry + back.y * sp + jit(s), vz: vel.z * carry + back.z * sp + jit(s) });
  const col = (c: THREE.Color) => ({ r: c.r, g: c.g, b: c.b });
  const flame = (hz: number, c: THREE.Color, size: number, grow: number, life: number, o: { solid?: boolean; dark?: number; a?: number; grav?: number } = {}) =>
    each(hz, (x, y, z) => {
      const e = { ...off(x, y, z, 380, 90), ...col(c), life: life * rnd(0.8, 1.2) * lk, size: size * rnd(0.8, 1.2), grow, drag: 3.2, grav: o.grav ?? -90, spin: rnd(-2, 2), a: o.a, dark: o.dark ?? 0, from: 0.18, sh: SH.FIRE };
      if (o.solid) fx.smoke(e, true);
      else fx.spark(e, true);
    });
  const mist = (hz: number, c: THREE.Color, size: number, grow: number, life: number, a: number) => each(hz, (x, y, z) => fx.spark({ ...off(x, y, z, 160, 60, 0.06), ...col(c), a, life: life * lk, size, grow, drag: 3, spin: rnd(-1, 1), sh: SH.NEBULA }, true));
  /** a ring left standing in the air across the way */
  const hoop = (hz: number, sh: number, c: THREE.Color, size: number, grow: number, life: number, spin = 0) => {
    if (Math.random() < hz * dt * j.parts) fx.spark({ x: mid.x, y: mid.y, z: mid.z, vx: vel.x * 0.05, vy: vel.y * 0.05, vz: vel.z * 0.05, ...col(c), life: life * lk, size, grow, spin, flat: [back.x, back.y, back.z], sh }, true);
  };
  const streaks = (hz: number, c: THREE.Color, sp: number, s: number, life: number, size: number, grav = 300) => each(hz, (x, y, z) => { const o = off(x, y, z, sp, s, 0.25); fx.streak(x, y, z, o.vx, o.vy, o.vz, c, life * lk, 0.035, 2.4, grav, size); });

  switch (trail) {
    case 1: {
      // plasma: charge crackling between the bells and the air behind, knots of it flung off
      const a = light(j.accent, 2.5, 0.15);
      each(15, (x, y, z) => { const L = rnd(120, 280); fx.bolt(x, y, z, x + back.x * L + jit(130), y + back.y * L + jit(130), Math.max(4, z + back.z * L + jit(110)), a, 46, 0.09); });
      each(22, (x, y, z) => fx.spark({ ...off(x, y, z, 480, 170), ...col(a), life: rnd(0.22, 0.4) * lk, size: rnd(14, 26), drag: 3.4, sh: SH.ORB }));
      mist(9, light(j.accent, 1.8), 46, 120, 0.4, 0.5);
      break;
    }
    case 2:
      // rainbow: stars in whatever colour the bands are at
      each(26, (x, y, z) => fx.spark({ ...off(x, y, z, 220, 190), ...col(C(0, 0, 0).setHSL((j.time * 0.7 + rnd(0, 0.25)) % 1, 1, 0.56).multiplyScalar(2.6)), life: rnd(0.5, 0.9) * lk, size: rnd(26, 50), drag: 3.2, sh: SH.STAR }));
      break;
    case 3: {
      // lightning: it forks off the back of the car and strikes the floor when it's near
      const blue = C(0.7, 1.5, 3.2);
      each(13, (x, y, z) => { const L = rnd(260, 560); fx.bolt(x, y, z, x + back.x * L + jit(320), y + back.y * L + jit(320), Math.max(4, z + back.z * L + jit(240)), blue, L * 0.2, 0.1); });
      if (mid.z < 450 && Math.random() < 5 * dt) {
        const gx = mid.x + back.x * 160 + jit(260), gy = mid.y + back.y * 160 + jit(260);
        fx.bolt(mid.x, mid.y, mid.z, gx, gy, 4, blue, 80, 0.13);
        fx.crack(gx, gy, 85, 0.6, blue);
        fx.sparks(gx, gy, 8, 7, 700, [C(2.4, 2.8, 3.2)], 0.4, { grav: 1200, size: 7, dir: (d): V3a => [d[0], d[1], Math.abs(d[2])] });
      }
      streaks(16, C(2.3, 2.7, 3.2), 600, 800, 0.22, 6);
      break;
    }
    case 4:
      // inferno: billows of real fire that roll up and go to smoke, embers falling away
      flame(30, C(2.8, 0.85, 0.1), 50, 190, 0.55, { solid: true, dark: 0.32, grav: -260 });
      streaks(24, C(3, 1.5, 0.35), 700, 700, 0.55, 7, 500);
      break;
    case 5:
      // stardust: stars left hanging where the car was, a haze of gold round them
      each(34, (x, y, z) => { const w = Math.random() < 0.4; fx.spark({ x: x + jit(70), y: y + jit(70), z: Math.max(5, z + jit(60)), vx: vel.x * 0.04 + jit(50), vy: vel.y * 0.04 + jit(50), vz: jit(40), r: 3.1, g: w ? 3 : 2.3, b: w ? 2.9 : 1, life: rnd(0.8, 1.6) * lk, size: rnd(24, 62), drag: 3, grav: 26, sh: SH.STAR }); });
      mist(9, C(1.5, 1.05, 0.45), 60, 110, 0.7, 0.45);
      break;
    case 6:
      // frost: snowflakes shed off the beam, splinters of ice, cold rolling down
      each(17, (x, y, z) => fx.spark({ ...off(x, y, z, 220, 220), r: 2.3, g: 2.8, b: 3.2, life: rnd(1, 1.7) * lk, size: rnd(24, 44), drag: 2.4, grav: 150, spin: rnd(-2, 2), sh: SH.FLAKE }));
      each(12, (x, y, z) => fx.spark({ ...off(x, y, z, 600, 420), r: 1.3, g: 2.2, b: 3, life: rnd(0.35, 0.6) * lk, size: 16, len: 0.045, drag: 1.6, grav: 700, sh: SH.SHARD }));
      each(9, (x, y, z) => fx.smoke({ ...off(x, y, z, 130, 90), r: 0.72, g: 0.86, b: 0.97, a: 0.42, life: 0.7 * lk, size: 40, grow: 130, drag: 2.4, grav: 60 }));
      break;
    case 7:
      // toxic: gobs of it falling, bubbles rising off, a sick green vapour
      each(15, (x, y, z) => fx.smoke({ ...off(x, y, z, 260, 200, 0.25), r: 0.42, g: 1.15, b: 0.1, life: rnd(0.6, 1.0) * lk, size: rnd(26, 46), drag: 0.9, grav: 950, spin: rnd(-3, 3), sh: SH.DROP }));
      each(17, (x, y, z) => fx.spark({ ...off(x, y, z, 180, 170), r: 1, g: 2.8, b: 0.4, life: rnd(0.6, 1.2) * lk, size: rnd(16, 40), drag: 2.4, grav: -150, sh: SH.BUBBLE }));
      mist(10, C(0.35, 1.3, 0.08), 56, 130, 0.6, 0.6);
      break;
    case 8:
      // neon: lit frames left standing in the air, pink and blue by turns
      hoop(15, SH.HEX, Math.floor(j.time * 15) % 2 ? C(2.9, 0.4, 2.3) : C(0.3, 2.4, 2.9), 66, 90, 0.5);
      streaks(10, C(2.9, 0.6, 2.5), 700, 100, 0.25, 7, 0);
      streaks(10, C(0.4, 2.5, 2.9), 700, 100, 0.25, 7, 0);
      break;
    case 9:
      // void: holes torn in the air behind, light wound into them
      hoop(10, SH.SWIRL, C(1.5, 0.45, 3), 210, -170, 0.6, 9);
      each(13, (x, y, z) => fx.smoke({ ...off(x, y, z, 190, 60, 0.05), r: 0.015, g: 0, b: 0.03, life: 0.5 * lk, size: 54, grow: 50, drag: 3, a: 0.9, sh: SH.GLOW }));
      each(22, (x, y, z) => { const a = Math.random() * 6.283, r = rnd(60, 140), cx = x + back.x * 150, cy = y + back.y * 150; fx.spark({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z: Math.max(5, z + jit(120)), vx: vel.x * 0.05, vy: vel.y * 0.05, r: 1.6, g: 0.6, b: 3.2, life: 0.42 * lk, size: rnd(12, 24), ox: cx, oy: cy, ow: 8, or: -r / 0.42, sh: SH.ORB }); });
      break;
    case 10:
      // sakura: petals fluttering off on the wind, a blush in the air
      each(24, (x, y, z) => { const w = Math.random() < 0.35; fx.smoke({ ...off(x, y, z, 240, 300), r: 1, g: w ? 0.9 : 0.62, b: w ? 0.95 : 0.78, life: rnd(1.5, 2.6) * lk, size: rnd(20, 38), drag: 2, grav: 170, sh: SH.PETAL }); });
      mist(8, C(1.7, 0.6, 1.05), 54, 120, 0.6, 0.42);
      break;
    case 11:
      // comet: fine ice peeling off a long tail
      each(34, (x, y, z) => fx.spark({ ...off(x, y, z, 120, 150), r: 1.5, g: 2, b: 2.9, life: rnd(0.8, 1.7) * lk, size: rnd(9, 22), drag: 1.7, sh: SH.ORB }));
      streaks(14, C(2.1, 2.6, 3.2), 420, 160, 0.5, 9, 0);
      mist(12, C(0.45, 0.9, 1.9), 70, 190, 0.9, 0.5);
      break;
    case 12:
      // bubbles: they wobble up out of the bells, shining, and pop
      each(27, (x, y, z) => { const b = Math.random(); fx.spark({ ...off(x, y, z, 200, 260), r: 1.1 + b, g: 2.3, b: 2.8, life: rnd(0.8, 1.7) * lk, size: rnd(18, 64), drag: 2.2, grav: -170, sh: SH.BUBBLE }); });
      each(8, (x, y, z) => fx.smoke({ ...off(x, y, z, 350, 260), r: 0.75, g: 0.95, b: 1.05, life: 0.5 * lk, size: 22, drag: 1, grav: 900, a: 0.8, sh: SH.DROP }));
      break;
    case 13:
      // gold rush: coins tossed out, tumbling as they fall, glints round them
      each(13, (x, y, z) => fx.smoke({ ...off(x, y, z, 220, 260, 0.2), vz: rnd(180, 420), r: 1, g: 0.77, b: 0.24, life: rnd(0.9, 1.4) * lk, size: rnd(24, 34), drag: 0.8, grav: 1000, sh: SH.COIN }));
      each(17, (x, y, z) => fx.spark({ ...off(x, y, z, 280, 280), r: 3.1, g: 2.5, b: 1.1, life: rnd(0.3, 0.7) * lk, size: rnd(26, 60), drag: 3, sh: SH.STAR }));
      break;
    case 14: {
      // pixel: hard blocks stepping off the back, half of them lit
      const pal = [C(0.16, 1, 0.48), C(0.12, 0.85, 1), C(1, 0.88, 0.16)];
      each(15, (x, y, z) => fx.smoke({ ...off(x, y, z, 300, 220), ...col(pal[Math.floor(Math.random() * 3)]), life: rnd(0.5, 0.9) * lk, size: [14, 20, 28][Math.floor(Math.random() * 3)], drag: 2.2, grav: 420, sh: SH.PIXEL }));
      each(15, (x, y, z) => fx.spark({ ...off(x, y, z, 380, 160), ...col(light(pal[Math.floor(Math.random() * 3)], 2.5)), life: rnd(0.3, 0.6) * lk, size: [10, 16, 22][Math.floor(Math.random() * 3)], drag: 2.4, sh: SH.PIXEL }));
      break;
    }
    case 15:
      // hyperspace: starlight stretched into long lines, rings the car has jumped through
      each(15, (x, y, z) => { const v = rnd(900, 1900); const L = rnd(60, 200); const c = Math.random() < 0.4 ? C(2.8, 2.9, 3.2) : C(1.1, 1.5, 3.2); fx.beam(x + jit(130), y + jit(130), Math.max(8, z + jit(110)), x + back.x * L, y + back.y * L, z + back.z * L, c, rnd(2.5, 5), 0.3 * lk, { v: [back.x * v * 0.4, back.y * v * 0.4, back.z * v * 0.4], ends: 2.5 }); });
      hoop(6, SH.SHOCK, C(1.1, 1.6, 3.1), 60, 420, 0.5);
      break;
    default: {
      // standard: thick yellow fire rolling out of the bells in billows, swelling as it's left behind,
      // orange where it cools, sparks thrown off it
      // (billows lit in yellow, so close they run together, over a white-hot heart at the bells)
      // (real flame first, tearing apart as it leaves the bell; the billow round it thin enough to see the car and
      // the fire through, yellow at its heart and orange where it has cooled)
      each(20, (x, y, z) => { const w = Math.random(); fx.smoke({ ...off(x, y, z, 320, 70, 0.08), r: FULL, g: FULL * (0.4 + 0.2 * w), b: FULL * (0.03 + 0.04 * w), a: 0.55, life: rnd(0.36, 0.54) * lk, size: rnd(30, 44), grow: rnd(170, 250), drag: 3.2, grav: -50, spin: rnd(-2, 2), sh: SH.SMOKE }, true); });
      each(30, (x, y, z) => fx.smoke({ ...off(x, y, z, 420, 60, 0.26), r: 3, g: rnd(1.25, 1.8), b: 0.28, life: rnd(0.24, 0.38) * lk, size: rnd(22, 32), grow: rnd(110, 190), drag: 3.0, grav: -60, spin: rnd(-2.4, 2.4), dark: 0.06, from: 0.32, sh: SH.FIRE }, true));
      streaks(20, C(3, 2.0, 0.5), 620, 620, 0.45, 5, 260);
    }
  }
}
