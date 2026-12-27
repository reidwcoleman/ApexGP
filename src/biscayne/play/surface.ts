import { KIND, type Ground } from '../ctx';
import type { Foot, Surface } from './sim';
import { poolAt } from '../ground/pool';
/** Miami as the wheels feel it: KIND -> how loose, how deep, how much grip, how uneven */
const hard = (grip: number, bumps = 1): [number, number, number, number] => [0, 0, grip, bumps];
const FEEL: Record<number, [number, number, number, number]> = {
  [KIND.asphalt]: hard(1), [KIND.concrete]: hard(.98, .8), [KIND.sidewalk]: hard(.94, 1.5), [KIND.curb]: hard(.92), [KIND.parking]: hard(.97, 1.3), [KIND.paver]: hard(.92, 2.2), [KIND.bridge]: hard(.99, .8), [KIND.wood]: hard(.8, 2.6), [KIND.path]: hard(.9, 1.4),
  [KIND.grass]: [.85, .32, .64, 1], [KIND.median]: [.85, .32, .64, 1], [KIND.dirt]: [.7, .12, .78, 1.6], [KIND.sand]: [1, .9, .72, 1.3], [KIND.wetsand]: [.8, .4, .8, .8], [KIND.water]: [1, 1, .6, 0],
};
export const SEA = -5;
/** `known(x, z)` = there is land data for this place (loaded or not): beyond it is open water */
export function citySurface(g: Ground, known: (x: number, z: number) => boolean, /** how wet the streets are: standing water carries the tyre a little */ wet: () => number = () => 0): Surface {
  const F: Foot = { y: 0, soft: 0, deep: 0, grip: 1, bumps: 1, kind: 0 };
  return { foot(x, z, near) {
    const h = g.at(x, z, near); if (!h || h.y > near + 2.5) { const wait = !g.loaded(x, z) && known(x, z); F.y = wait ? near : SEA; F.soft = wait ? 0 : 1; F.deep = wait ? 0 : 1; F.grip = wait ? 1 : .3; F.bumps = 0; F.kind = wait ? KIND.asphalt : KIND.water; return { ...F }; }
    const f = FEEL[h.kind] ?? FEEL[0]; const w = wet(); return { y: h.y, soft: f[0], deep: f[1], grip: w > .15 && f[0] === 0 ? f[2] * (1 - .14 * poolAt(x, z, w)) : f[2], bumps: f[3], kind: h.kind };
  } };
}
/** a flat pad, for tests: height and kind as functions */
export const pad = (height: (x: number, z: number) => number = () => 0, kind: (x: number, z: number) => number = () => 0): Surface => ({ foot(x, z) { const k = kind(x, z), f = FEEL[k]; return { y: height(x, z), soft: f[0], deep: f[1], grip: f[2], bumps: f[3], kind: k }; } });
