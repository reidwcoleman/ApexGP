import { ARENA } from './arena.ts';
import { BALL } from './ball.ts';
import type { V3 } from './math.ts';

/**
 * Heatseeker: after every touch the ball locks onto the goal the toucher attacks and flies at it on
 * its own, a little faster each time anyone touches it. A ball that hits the backboard around the
 * goal it was chasing turns round and goes for the other one, hotter still.
 *
 * One function steers the real ball (World, through RocketSim) and the predictor (Ball), so bots
 * and the shot-on-goal check see the same curve the ball really flies.
 */
export const HEAT = {
  /** the pace of the first lock (uu/s) and what each touch or backboard adds, up to MAX */
  START: 1500,
  STEP: 150,
  MAX: 4400,
  /** how fast it turns toward the goal (rad/s); quicker close in, so it doesn't orbit the mouth */
  TURN: 1.2,
  TURN_NEAR: 1.8,
  /** how quickly the speed settles on the target pace (1/s) */
  PACE: 3.2,
  /** it aims at the mouth, a little under the bar, pulled toward the line it's already on (AIM_FX of
   * its x, AIM_FZ of its height): wide or high balls can clip a post or hit the backboard and turn */
  AIM_Z: 300,
  AIM_FX: 0.7,
  AIM_XMAX: 1.2,
  AIM_FZ: 0.8,
  /** heat levels the effects use (hits): warm, hot, white-hot */
  LEVELS: [0, 3, 7, 12] as const,
};

export interface Heat {
  /** the goal it's after: +1 the orange goal (y > 0, blue attacks it), −1 the blue goal, 0 not locked yet */
  dir: number;
  /** the pace it's flying at */
  speed: number;
  /** touches and backboard turns so far this kickoff */
  hits: number;
}

export const freshHeat = (): Heat => ({ dir: 0, speed: 0, hits: 0 });

/** the goal a team's touch sends it at */
export const heatDirFor = (team: number): number => (team === 0 ? 1 : -1);

/** 0…1: how hot it is (for glow, sound, trail) */
export function heatLevel(h: Heat): number {
  if (!h.dir) return 0;
  return Math.min(1, (h.speed - HEAT.START * 0.8) / (HEAT.MAX - HEAT.START * 0.8));
}

/** a touch (or a backboard turn): lock on and speed up */
export function heatHit(h: Heat, dir: number): void {
  h.speed = h.dir === 0 ? HEAT.START : Math.min(HEAT.MAX, h.speed + HEAT.STEP);
  h.dir = dir;
  h.hits++;
}

/**
 * Did the ball just come off the backboard of the goal it was chasing (the end wall around the mouth,
 * not the goal itself)? Then it turns for the other goal. vyBefore/vyAfter are its y speed either side
 * of the bounce.
 */
export function backboard(h: Heat, p: { x: number; y: number; z: number }, vyBefore: number, vyAfter: number): boolean {
  if (!h.dir) return false;
  const along = p.y * h.dir;
  if (along < ARENA.Y - BALL.R - 160) return false;
  // inside the goal: that's a goal, not a backboard
  if (along > ARENA.Y - 40 && Math.abs(p.x) < ARENA.GOAL_W && p.z < ARENA.GOAL_H) return false;
  if (vyBefore * h.dir < 250 || vyAfter * h.dir > 0) return false;
  heatHit(h, -h.dir);
  return true;
}

/** turn the velocity toward the target goal and settle its pace, for dt seconds */
export function seek(h: Heat, p: { x: number; y: number; z: number }, v: V3, dt: number): void {
  if (!h.dir) return;
  const xm = ARENA.GOAL_W * HEAT.AIM_XMAX;
  const tx = Math.max(-xm, Math.min(xm, p.x * HEAT.AIM_FX));
  const ty = h.dir * (ARENA.Y + 300);
  const tz = HEAT.AIM_Z + (Math.min(1400, p.z) - HEAT.AIM_Z) * HEAT.AIM_FZ;
  let dx = tx - p.x;
  let dy = ty - p.y;
  let dz = tz - p.z;
  const dist = Math.hypot(dx, dy, dz) || 1;
  dx /= dist;
  dy /= dist;
  dz /= dist;
  let s = Math.hypot(v.x, v.y, v.z);
  let cx = dx;
  let cy = dy;
  let cz = dz;
  if (s > 1) {
    cx = v.x / s;
    cy = v.y / s;
    cz = v.z / s;
  }
  const cos = Math.max(-1, Math.min(1, cx * dx + cy * dy + cz * dz));
  const ang = Math.acos(cos);
  const near = Math.max(0, 1 - dist / 3000);
  const step = (HEAT.TURN + (HEAT.TURN_NEAR - HEAT.TURN) * near) * dt;
  if (ang > 1e-4) {
    // slerp the heading toward the goal by at most `step`
    const t = Math.min(1, step / ang);
    const sin = Math.sin(ang);
    const a = Math.sin((1 - t) * ang) / sin;
    const b = Math.sin(t * ang) / sin;
    if (Number.isFinite(a) && Number.isFinite(b) && sin > 1e-4) {
      cx = cx * a + dx * b;
      cy = cy * a + dy * b;
      cz = cz * a + dz * b;
    } else {
      // pointing straight away: swing round through the side nearest the goal
      cx = cx * (1 - t) + dx * t;
      cy = cy * (1 - t) + dy * t;
      cz = cz * (1 - t) + dz * t;
    }
    const n = Math.hypot(cx, cy, cz) || 1;
    cx /= n;
    cy /= n;
    cz /= n;
  }
  s += (h.speed - s) * Math.min(1, HEAT.PACE * dt);
  v.x = cx * s;
  v.y = cy * s;
  v.z = cz * s;
}
