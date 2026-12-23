import { V3 } from './math.ts';
import { backR, inMouth, JOINT_R, SHAPE } from './shape.ts';

/**
 * The standard pitch, in simulation cm, as the game's rules, camera and drawing read it: its sizes, how
 * far a point is from the nearest surface, the goals, the pads and the spawns. The surface itself, as
 * the physics has it, is sim/shape.ts.
 */

/** Bullet's collision margin on the arena mesh: bodies touch it this far out (the ball rests at
 * 93.15, not at its radius of 91.25); the wheels' raycasts hit the bare surface */
export const ARENA_MARGIN = 1.9;

export const ARENA = {
  X: SHAPE.X,
  Y: SHAPE.Y,
  Z: SHAPE.Z,
  CORNER: SHAPE.CORNER,
  /** the side walls' floor ramp */
  R: SHAPE.R_SIDE,
  GOAL_W: SHAPE.GOAL_W, // half width
  GOAL_H: SHAPE.GOAL_H,
  GOAL_D: SHAPE.GOAL_Y1 - SHAPE.Y,
} as const;

export { inMouth };

// ---- the distance to the nearest surface (the camera's, near enough: within a couple of cm on the curves)
/** the vertical joints as arcs: this radius, touching the wall and the corner panel */
const JR = 896;
const JT = Math.tan(Math.PI / 8) * JR;

/** how far the walls are, seen from above (positive inside) */
function wallFree(ax: number, ay: number): number {
  let d = Math.min(ARENA.X - ax, ARENA.Y - ay, (ARENA.CORNER - ax - ay) / Math.SQRT2);
  // in a joint's arc: between its two radii
  let dx = ax - (ARENA.X - JR);
  let dy = ay - (ARENA.CORNER - ARENA.X - JT);
  if (dx > 0 && dy > 0 && dy < dx) d = Math.min(d, JR - Math.hypot(dx, dy));
  dx = ax - (ARENA.CORNER - ARENA.Y - JT);
  dy = ay - (ARENA.Y - JR);
  if (dx > 0 && dy > 0 && dx < dy) d = Math.min(d, JR - Math.hypot(dx, dy));
  return d;
}

/** the floor ramp's radius by the wall there */
function rampFree(ax: number, ay: number): number {
  if (ax >= 3200 || ay < 4000) return SHAPE.R_SIDE;
  if (ax <= 2560) return backR(ax);
  const t = ((3200 - ax) / 640) * 8;
  const i = Math.min(7, Math.floor(t));
  return JOINT_R[i] + (JOINT_R[i + 1] - JOINT_R[i]) * (t - i);
}

/** inside a concave edge between two faces (free distances a, b) rounded on radius r */
function roundIn(a: number, b: number, r: number): number {
  return a < r && b < r ? r - Math.sqrt((r - a) * (r - a) + (r - b) * (r - b)) : Math.min(a, b);
}

const GW = SHAPE.GOAL_W;
const GH = SHAPE.GOAL_H;
const GY0 = ARENA.Y - ARENA.R - 20; // the goal's opening is felt from here, in front of the back wall's ramp
const FLOOR_K = SHAPE.FLOOR_Z / (SHAPE.FLOOR_Y1 - SHAPE.FLOOR_Y0);
// (the roof's slope, from where it starts down to where the curve over from the back takes it)
const ROOF_K = 0.31977;
const ROOF_C = 1 / Math.hypot(1, ROOF_K);

function goalFree(ax: number, ay: number, z: number): number {
  // in front of the back wall: the opening
  if (ay < ARENA.Y) return Math.min(GW + SHAPE.BEVEL - ax, z, GH + SHAPE.BEVEL - z, ay - GY0);
  const side = GW - ax;
  const floor = z - Math.min(SHAPE.FLOOR_Z, Math.max(0, (ay - SHAPE.FLOOR_Y0) * FLOOR_K));
  const roof = Math.min(GH - z, (GH - Math.max(0, ay - SHAPE.ROOF_Y0) * ROOF_K - z) * ROOF_C);
  const back = SHAPE.GOAL_Y1 - ay;
  const r = SHAPE.R_EDGE;
  // (the mouth's own floor corners belong to the ramp round the post's foot)
  return Math.min(roundIn(side, roof, r), roundIn(side, back, r), roundIn(side, floor, r), roundIn(roof, back, SHAPE.R_IN * 0.7), roundIn(floor, back, SHAPE.R_IN));
}

/** signed distance to the nearest surface, positive in the open air */
export function sdf(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const w = wallFree(ax, ay);
  const a = Math.min(roundIn(w, z, rampFree(ax, ay)), roundIn(w, ARENA.Z - z, SHAPE.R_TOP));
  if (ay < GY0 || ax > GW + 400 || z > GH + 400) return a;
  const g = goalFree(ax, ay, z);
  const u = Math.max(a, g);
  // the posts and the crossbar are corners of the solid that point into the air: the two together would
  // miss them
  if (Math.abs(ay - ARENA.Y) > 400) return u;
  const qx = ax - (GW - SHAPE.R_EDGE);
  const qz = z - (GH - SHAPE.R_EDGE);
  const out = qx > 0 && qz > 0 ? Math.hypot(qx, qz) - SHAPE.R_EDGE : Math.max(ax - GW, z - GH);
  const dd = ay - ARENA.Y;
  if (out <= 0 && dd <= 0) return Math.min(Math.hypot(out, dd), Math.max(z, 0) || z);
  if (dd > 0) return out > 0 ? -Math.min(out, dd) : Math.min(-out, g);
  return Math.max(u, Math.min(-dd, a));
}

const E = 2;
/** outward-from-wall normal (the direction of increasing free distance) */
export function normalAt(x: number, y: number, z: number, out: V3): V3 {
  const dx = sdf(x + E, y, z) - sdf(x - E, y, z);
  const dy = sdf(x, y + E, z) - sdf(x, y - E, z);
  const dz = sdf(x, y, z + E) - sdf(x, y, z - E);
  return out.set(dx, dy, dz).norm();
}

export type Team = 0 | 1; // 0 blue (defends y < 0), 1 orange

/** a goal, exactly as RocketSim (and the real game) score one: the ball's centre past the base
 * threshold (5124.25) plus its radius */
const GOAL_THRESHOLD_Y = 5124.25;
export function inGoal(p: V3, radius: number): Team | -1 {
  if (p.y < -(GOAL_THRESHOLD_Y + radius)) return 0;
  if (p.y > GOAL_THRESHOLD_Y + radius) return 1;
  return -1;
}

export interface Pad {
  x: number;
  y: number;
  big: boolean;
}

const SMALL: [number, number][] = [
  [0, -4240],
  [-1792, -4184],
  [1792, -4184],
  [-940, -3308],
  [940, -3308],
  [0, -2816],
  [-3584, -2484],
  [3584, -2484],
  [-1788, -2300],
  [1788, -2300],
  [-2048, -1036],
  [0, -1024],
  [2048, -1036],
  [-1024, 0],
  [1024, 0],
  [-2048, 1036],
  [0, 1024],
  [2048, 1036],
  [-1788, 2300],
  [1788, 2300],
  [-3584, 2484],
  [3584, 2484],
  [0, 2816],
  [-940, 3308],
  [940, 3308],
  [-1792, 4184],
  [1792, 4184],
  [0, 4240],
];
const BIG: [number, number][] = [
  [-3072, -4096],
  [3072, -4096],
  [-3584, 0],
  [3584, 0],
  [-3072, 4096],
  [3072, 4096],
];
export const PADS: Pad[] = [...BIG.map(([x, y]) => ({ x, y, big: true })), ...SMALL.map(([x, y]) => ({ x, y, big: false }))];

/** kickoff spots for blue (orange is the point reflection); yaw faces the ball */
export const KICKOFFS: { x: number; y: number }[] = [
  { x: -2048, y: -2560 },
  { x: 2048, y: -2560 },
  { x: -256, y: -3840 },
  { x: 256, y: -3840 },
  { x: 0, y: -4608 },
];
/** respawn spots after a demolition (blue side) */
export const RESPAWNS: { x: number; y: number }[] = [
  { x: -2304, y: -4608 },
  { x: 2304, y: -4608 },
  { x: -2688, y: -4608 },
  { x: 2688, y: -4608 },
];
