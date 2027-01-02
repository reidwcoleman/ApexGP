import type { Ctx } from './ctx';
/** What comes first while one drives: every part that puts pieces of the city up as they are needed (houses, ground, plants) asks here, so that they agree.
 *  The order is what one sees soonest: near before far, before the eye rather than behind it, along the way the car goes rather than beside it. */
type Box = readonly [number, number, number, number]; /* x0, x1, z0, z1 */
export const away = (b: Box, x: number, z: number) => Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[2] - z, 0, z - b[3]));
/** how far a box counts as being, in metres: least of now and in two seconds; behind the eye it counts twice as far (but never what is within 60 m: one can turn round at any time) */
export function rank(c: Ctx, b: Box): number {
  const f = c.focus, now = away(b, f.x, f.z), soon = away(b, f.x + f.vx * 2, f.z + f.vz * 2), d = Math.min(now, soon + 12); if (now < 60) return d;
  const m = c.camera.matrixWorld.elements, dx = Math.max(b[0], Math.min(b[1], f.x)) - f.x, dz = Math.max(b[2], Math.min(b[3], f.z)) - f.z, front = -(dx * m[8] + dz * m[10]) / (Math.hypot(dx, dz) || 1); return front < -.2 ? d * 2 : d;
}
/** Time for putting things up, shared by all parts: main.ts opens it anew each frame; whoever has work asks `room()` before each piece and stops when there is none. One piece a frame always goes, or nothing would ever arrive on a slow machine */
let end = 0, gone = 0; export const flow = { /** ms a frame */ ms: 2.5, open(ms = 2.5): void { end = performance.now() + ms; gone = 0; }, room(): boolean { return gone++ === 0 || performance.now() < end; } };
