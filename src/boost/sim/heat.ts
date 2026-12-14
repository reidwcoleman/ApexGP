import type { V3 } from './math.ts';

/**
 * Heatseeker, the real game's rules (RocketSim's RLConst::Heatseeker and Ball.cpp, measured from the
 * game). The real ball is steered inside RocketSim itself (the arena runs in its HEATSEEKER mode, see
 * RSArena.setMode); this file holds the same numbers and a port of the steering for the predictor
 * (bots, the shot-on-goal check) and the effects.
 *
 * - The ball is served into one half: it starts at (±1000, ∓2220) and pops up (650 up, 65 toward that
 *   half's goal). It seeks nothing until someone touches it.
 * - A touch sends it at the goal the toucher's team attacks. Its target speed starts at 2900 and goes
 *   up 85 (to 4600 at most) when a touch turns it round, if a second has passed since the last rise.
 * - Every tick its heading turns toward a point in that goal (x 0, y ±5120, z 320): yaw by 1.45 and
 *   pitch by 0.78 of the difference, times its speed / 4600, times the tick; the pitch held within
 *   ±7000/32768 π; the angles rounded the way Unreal 3's rotators round. Its speed closes 30% of the
 *   gap to the target speed every tick.
 * - Hitting the back wall round the goal it was after (within 300 of the end wall, the wall's normal
 *   facing back up the field) turns it for the other goal, with a kick of a third of its speed, 30%
 *   of it straight up.
 * - Boost never runs out: cars spawn with 100 and boosting uses none. Kickoff spots are four in a row
 *   on each team's back line (x ±1000 and ±2000, y ∓4620), facing up the field.
 */
export const HEAT = {
  START: 2900,
  STEP: 85,
  MIN_SPEEDUP_INTERVAL: 1,
  TARGET_Y: 5120,
  TARGET_Z: 320,
  HORIZONTAL_BLEND: 1.45,
  VERTICAL_BLEND: 0.78,
  SPEED_BLEND: 0.3,
  MAX_TURN_PITCH: (7000 * Math.PI) / (1 << 15),
  MAX: 4600,
  WALL_Y_THRESH: 300,
  WALL_NORMAL: 0.5,
  WALL_FORCE: 1 / 3,
  WALL_UP: 0.3,
  /** the serve, for blue's half (orange's: y flipped), in our frame (RocketSim's x is our −x) */
  BALL_START: { x: 1000, y: -2220, z: 92.75 },
  BALL_START_VEL: { x: 0, y: -65, z: 650 },
  /** where a team's keeper spawns (ours, not the game's: in front of its own goal, facing up the field;
   * blue's, orange's flipped) */
  KEEPER: { x: 0, y: -4900 },
  /** kickoff spots for blue (orange's: x and y flipped), facing +y */
  SPOTS: [
    { x: -1000, y: -4620 },
    { x: 1000, y: -4620 },
    { x: -2000, y: -4620 },
    { x: 2000, y: -4620 },
  ],
};

export interface Heat {
  /** the goal it's after: +1 the orange goal (y > 0, blue attacks it), −1 the blue goal, 0 none yet */
  dir: number;
  /** the target speed it's closing on */
  speed: number;
  /** seconds since its target speed last went up */
  t: number;
  /** how many times it has locked on or turned this kickoff (ours, for the effects) */
  hits: number;
}

export const freshHeat = (): Heat => ({ dir: 0, speed: HEAT.START, t: 0, hits: 0 });

/** 0…1: how hot it is, from the kickoff pace to the top speed (for glow, sound, trail) */
export function heatLevel(h: Heat): number {
  if (!h.dir) return 0;
  return Math.max(0, Math.min(1, (h.speed - HEAT.START) / (HEAT.MAX - HEAT.START)));
}

// ---- RocketSim's angle maths (Math/MathTypes.cpp, Math.cpp), in its own frame
const TO_INTS = (1 << 15) / Math.PI;
const BACK_TO_RADIANS = (1 / TO_INTS) * 4;
const EPS = 1.1920929e-7;
function wrap(v: number, m: number): number {
  let r = v % (m * 2);
  if (r > m) r -= m * 2;
  else if (r < -m) r += m * 2;
  return r;
}
/** Unreal 3's rotator rounding (truncate to 16-bit units, drop the low two bits) */
function roundUE3(a: number): number {
  return ((Math.trunc(a * TO_INTS) >> 2) & 0x3fff) * BACK_TO_RADIANS;
}
function yawPitch(x: number, y: number, z: number): [number, number] {
  if (Math.abs(y) > EPS || Math.abs(x) > EPS) return [Math.atan2(y, x), -Math.atan2(-z, Math.hypot(x, y))];
  return [0, z > EPS ? Math.PI / 2 : z < -EPS ? -Math.PI / 2 : 0];
}

/** one tick of the seeking (before the physics, as RocketSim does it); p and v in our frame */
export function seek(h: Heat, p: { x: number; y: number; z: number }, v: V3, dt: number): void {
  if (!h.dir) return;
  // (worked in RocketSim's frame: x mirrored; the target is at x 0, so the ball's mirrored x is −p.x)
  const [vYaw, vPitch] = yawPitch(-v.x, v.y, v.z);
  const [gYaw, gPitch] = yawPitch(p.x, HEAT.TARGET_Y * h.dir - p.y, HEAT.TARGET_Z - p.z);
  const dYaw = wrap(gYaw - vYaw, Math.PI);
  const dPitch = wrap(gPitch - vPitch, Math.PI / 2);
  const sp = Math.hypot(v.x, v.y, v.z);
  const f = (sp / HEAT.MAX) * dt;
  let yaw = wrap(vYaw + dYaw * f * HEAT.HORIZONTAL_BLEND, Math.PI);
  let pitch = wrap(vPitch + dPitch * f * HEAT.VERTICAL_BLEND, Math.PI / 2);
  pitch = Math.max(-HEAT.MAX_TURN_PITCH, Math.min(HEAT.MAX_TURN_PITCH, pitch));
  yaw = roundUE3(yaw);
  pitch = roundUE3(pitch);
  const ns = sp + (h.speed - sp) * HEAT.SPEED_BLEND;
  const cp = Math.cos(-pitch);
  v.x = -(cp * Math.cos(yaw) * ns);
  v.y = cp * Math.sin(yaw) * ns;
  v.z = -Math.sin(-pitch) * ns;
  h.t += dt;
}

/** a bounce off the arena (n the surface normal, our frame): the back wall round the goal it was
 * after turns it round with a kick toward the other one. True when it turned. */
export function wallBounce(h: Heat, p: { x: number; y: number; z: number }, n: { y: number }, v: V3): boolean {
  if (!h.dir) return false;
  if (n.y * h.dir > -HEAT.WALL_NORMAL || p.y * h.dir < HEAT.TARGET_Y - HEAT.WALL_Y_THRESH) return false;
  h.dir = -h.dir;
  h.hits++;
  let dx = -p.x;
  let dy = HEAT.TARGET_Y * h.dir - p.y;
  let dz = HEAT.TARGET_Z - p.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  dx /= l;
  dy /= l;
  dz /= l;
  const k = Math.hypot(v.x, v.y, v.z) * HEAT.WALL_FORCE;
  v.x += dx * (1 - HEAT.WALL_UP) * k;
  v.y += dy * (1 - HEAT.WALL_UP) * k;
  v.z += (dz * (1 - HEAT.WALL_UP) + HEAT.WALL_UP) * k;
  return true;
}
