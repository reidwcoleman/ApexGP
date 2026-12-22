/**
 * Heatseeker, the real game's rules. RocketSim runs them itself (the arena is in its Heatseeker mode, see
 * RSArena.setMode); this file holds what the rest of the game needs to know about them.
 *
 * - The ball is served into one half: it starts at (±1000, ∓2220) and pops up (650 up, 65 toward that
 *   half's goal). It seeks nothing until someone touches it.
 * - A touch sends it at the goal the toucher's team attacks. Its target speed starts at 2900 and goes
 *   up 85 (to 4600 at most) when a touch turns it round, if a second has passed since the last rise.
 * - Every tick it turns toward a point in that goal and closes on its target speed.
 * - Hitting the back wall round the goal it was after turns it for the other goal, with a kick.
 * - Boost never runs out: cars spawn with 100 and boosting uses none. Kickoff spots are four in a row
 *   on each team's back line (x ±1000 and ±2000, y ∓4620), facing up the field.
 */
export const HEAT = {
  START: 2900,
  MAX: 4600,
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
