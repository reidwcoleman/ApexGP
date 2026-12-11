// Topside: one climber's movement (the person's and the bots' alike), stepped at a fixed 120 Hz.
import { type Course, type Plat, platX, platVx, blinkState, laserOn, windAt } from './course.ts';

export const STEP = 1 / 120;
export const G = 2600;
export const JUMP_V = 900;
export const BOUNCE_V = 1480;
export const RUN = 330;
export const HALF = 15; // half width
export const TALL = 38;

export interface Pad { left: boolean; right: boolean; jump: boolean }

export interface Body {
  x: number; y: number; // feet, centre
  vx: number; vy: number;
  ground: Plat | null;
  coyote: number;
  buffer: number;
  stun: number;
  face: 1 | -1;
  wasJump: boolean;
  /** highest point reached (most negative y) */
  best: number;
  /** squash/stretch, landing dust etc. */
  land: number;
  airT: number;
  fallFrom: number;
  /** the last platform landed on (bounce pads included) */
  last: Plat | null;
  /** in a jump (not a bounce): letting go of jump cuts it short */
  jumping: boolean;
}

export type Event = 'jump' | 'land' | 'bounce' | 'zap' | 'crumble' | 'bigfall';

/** per-player crumble state: when each crumbling platform was first stood on */
export class Crumbles {
  touched = new Map<number, number>();
  /** seconds a crumbling platform holds you, then how long until it's back */
  static HOLD = 0.45;
  static BACK = 3.2;
  state(p: Plat, t: number): { solid: boolean; shake: number; gone: number } {
    if (p.kind !== 'crumble') return { solid: true, shake: 0, gone: 0 };
    const at = this.touched.get(p.id);
    if (at === undefined) return { solid: true, shake: 0, gone: 0 };
    const u = t - at;
    if (u < Crumbles.HOLD) return { solid: true, shake: u / Crumbles.HOLD, gone: 0 };
    if (u < Crumbles.HOLD + Crumbles.BACK) return { solid: false, shake: 0, gone: u - Crumbles.HOLD };
    this.touched.delete(p.id);
    return { solid: true, shake: 0, gone: 0 };
  }
}

export function newBody(x: number): Body {
  return { x, y: 0, vx: 0, vy: 0, ground: null, coyote: 0, buffer: 0, stun: 0, face: 1, wasJump: false, best: 0, land: 0, airT: 0, fallFrom: 0, last: null, jumping: false };
}

export function solidAt(p: Plat, t: number, cr: Crumbles): boolean {
  return blinkState(p, t).solid && cr.state(p, t).solid;
}

export function step(b: Body, pad: Pad, c: Course, t: number, cr: Crumbles, ev: (e: Event) => void) {
  const dt = STEP;
  let { left, right, jump } = pad;
  if (b.stun > 0) { b.stun -= dt; left = right = jump = false; }
  const pressed = jump && !b.wasJump;
  b.wasJump = jump;
  const g = b.ground;
  const ice = g?.kind === 'ice';
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  if (dir) b.face = dir as 1 | -1;

  // run
  if (g) {
    const acc = ice ? 1100 : 5200;
    const max = ice ? 400 : RUN;
    if (dir) {
      const was = Math.abs(b.vx);
      b.vx += dir * acc * dt;
      // (faster than a run, from a bounce or the wind, eases back down)
      if (Math.abs(b.vx) > max) b.vx = Math.sign(b.vx) * Math.max(max, was - 2400 * dt);
    } else {
      const dec = (ice ? 260 : 4400) * dt;
      b.vx = Math.abs(b.vx) <= dec ? 0 : b.vx - Math.sign(b.vx) * dec;
    }
  } else {
    if (dir) {
      const was = Math.abs(b.vx);
      b.vx += dir * 3000 * dt;
      if (Math.abs(b.vx) > RUN) b.vx = Math.sign(b.vx) * Math.max(RUN, was - 1800 * dt);
    } else b.vx *= 1 - 1.6 * dt;
    b.vx += windAt(c, b.y, t) * dt;
  }

  // jump (with a short grace after walking off an edge, and a short memory of an early press)
  if (pressed) b.buffer = 0.13;
  if (b.buffer > 0) b.buffer -= dt;
  if (b.buffer > 0 && (g || b.coyote > 0)) {
    b.vy = -JUMP_V;
    b.jumping = true;
    b.ground = null; b.coyote = 0; b.buffer = 0;
    ev('jump');
  }
  if (b.coyote > 0) b.coyote -= dt;

  // gravity: a held jump goes higher
  if (!b.ground) {
    b.vy += G * dt;
    if (b.vy < 0 && !jump && b.jumping) b.vy += G * 1.3 * dt;
    if (b.vy > 1500) b.vy = 1500;
  }

  // what you're standing on carries you
  if (b.ground) {
    b.x += platVx(b.ground, t) * dt;
    if (b.ground.belt) b.x += b.ground.belt * dt;
  }

  const prevY = b.y;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.x < HALF + 4) { b.x = HALF + 4; b.vx = 0; }
  if (b.x > c.W - HALF - 4) { b.x = c.W - HALF - 4; b.vx = 0; }

  // landing on a platform from above (they're one-way: you pass up through them)
  if (b.vy >= 0 && !b.ground) {
    let hit: Plat | null = null;
    for (const p of c.plats) {
      if (p.y < prevY - 1 || p.y > b.y + 0.01) continue;
      if (hit && p.y >= hit.y) continue;
      const px = platX(p, t);
      if (b.x + HALF * 0.8 < px || b.x - HALF * 0.8 > px + p.w) continue;
      if (!solidAt(p, t, cr)) continue;
      hit = p;
    }
    if (hit) {
      b.y = hit.y;
      const fell = b.y - b.fallFrom;
      b.vy = 0;
      b.ground = hit;
      b.last = hit;
      b.jumping = false;
      b.land = Math.min(1, 0.35 + b.airT * 0.9);
      if (hit.kind === 'crumble' && !cr.touched.has(hit.id)) { cr.touched.set(hit.id, t); ev('crumble'); }
      if (hit.kind === 'bounce') {
        b.vy = -BOUNCE_V; b.ground = null; ev('bounce');
      } else ev(fell > 600 ? 'bigfall' : 'land');
      b.airT = 0;
    }
  } else if (b.ground) {
    const p = b.ground;
    const px = platX(p, t);
    if (b.x + HALF * 0.8 < px || b.x - HALF * 0.8 > px + p.w || !solidAt(p, t, cr)) {
      b.ground = null;
      b.coyote = 0.09;
    } else b.y = p.y;
  }
  if (!b.ground) {
    b.fallFrom = b.airT === 0 ? b.y : Math.min(b.fallFrom, b.y);
    b.airT += dt;
  }
  if (b.land > 0) b.land = Math.max(0, b.land - dt * 4);

  // lasers knock you off
  if (b.stun <= 0) {
    for (const l of c.lasers) {
      if (Math.abs(l.y - (b.y - TALL / 2)) > TALL / 2 + 3) continue;
      if (b.x + HALF < l.x || b.x - HALF > l.x + l.w) continue;
      if (!laserOn(l, t).on) continue;
      b.stun = 0.55;
      b.vy = Math.max(b.vy, 260);
      b.vx = -b.vx * 0.4 + (b.x < l.x + l.w / 2 ? -60 : 60);
      b.ground = null;
      ev('zap');
      break;
    }
  }
  if (b.y < b.best) b.best = b.y;
}
