import { SPECS as CARS, type CarSpec, type HeroId } from '../cars/api';
import type { Spec } from './sim';
/** How each supercar drives. Sizes, gears and power come from cars/api.ts; what is here was set until the stopwatch agreed with road tests of cars of the same sort
 *  (tools/biscayne/drive_test.mjs prints the comparison):  Fulgor = a 4WD V12 flagship, Marea = a mid-engined twin-turbo V8, Brisa = a front-engined V8 grand tourer */
const NA = [0.4, 0.6, 0.74, 0.85, 0.94, 0.99, 1, 0.98, 0.93, 0.84], TURBO = [0.35, 0.62, 0.92, 1, 1, 1, 0.98, 0.93, 0.85, 0.74], BIG = [0.55, 0.82, 0.96, 1, 1, 0.98, 0.95, 0.9, 0.83, 0.74], /** a tired carburettor V8: all it has it has low down */ LAZY = [0.72, 0.93, 1, 1, 0.97, 0.91, 0.83, 0.74, 0.64, 0.52];
/** share of the torque on paper that gets to the clutch */
const PULL: Record<HeroId, number> = { fulgor: 0.86, marea: 0.9, brisa: 1.13, mule: 1.06 };
type Feel = Omit<Spec, 'mass' | 'hp' | 'top' | 'redline' | 'nm' | 'gears' | 'final' | 'wb' | 'ax' | 'track' | 'wr' | 'nose' | 'h' | 'len' | 'cda'>;
const FEEL: Record<HeroId, Feel> = {
  fulgor: { grip: 1.2, curve: NA, turbo: 0, lag: 0.1, inertia: 0.13, reverse: 3.4, shift: 0.05, front: 0.33, lsd: [80, 0.3], centre: 420, hz: [2.15, 2.25], zeta: 0.44, arb: [24000, 17000], mu: [1.24, 1.27], peakA: [0.112, 0.1], peakK: 0.105, cl: [-0.3, -0.62], brake: 1.03, bias: 0.6, steer: 0.6, long: 1.06, spin: 1.42, fade: 0.15 },
  marea: { grip: 1.2, curve: TURBO, turbo: 0.4, lag: 0.22, inertia: 0.11, reverse: 3.4, shift: 0.05, front: 0, lsd: [95, 0.38], centre: 0, hz: [2.05, 2.2], zeta: 0.44, arb: [22000, 15500], mu: [1.27, 1.34], peakA: [0.112, 0.1], peakK: 0.108, cl: [-0.26, -0.55], brake: 1.04, bias: 0.59, steer: 0.6, long: 1.1, spin: 1.34, fade: 0.15 },
  /* (measured against road tests of half-ton trucks of the time: 0-60 in 11 s, quarter mile 18 s, .68 g on cross-ply tyres, 190 ft from 60 mph) */ mule: { grip: .82, curve: LAZY, turbo: 0, lag: .14, inertia: .26, reverse: 3.2, shift: .28, front: 0, lsd: [14, .06], centre: 0, hz: [1.18, 1.32], zeta: .22, arb: [9000, 0], mu: [.72, .755], peakA: [.165, .15], peakK: .15, cl: [0, 0], brake: .80, bias: .60, steer: .64, long: .98, spin: 1.9, fade: .75 },
  brisa: { grip: 1.1, curve: BIG, turbo: 0.12, lag: 0.25, inertia: 0.16, reverse: 3.4, shift: 0.08, front: 0, lsd: [90, 0.32], centre: 0, hz: [1.75, 1.8], zeta: 0.4, arb: [22000, 13500], mu: [1.13, 1.21], peakA: [0.122, 0.104], peakK: 0.115, cl: [-0.06, -0.2], brake: 1, bias: 0.62, steer: 0.6, long: 1.13, spin: 1.62, fade: 0.4 },
};
export function specOf(id: HeroId): Spec {
  const c: CarSpec = CARS[id], f = FEEL[id];
  return { ...f, mass: c.mass, hp: Math.round(c.power[0] * 1.341), top: c.topSpeed, redline: c.redline, nm: c.torque[0] * PULL[id], gears: c.gears, final: c.final, wb: c.wheelbase, ax: 0, track: [c.track[0] / 2, c.track[1] / 2], wr: c.wheelR, nose: c.front, h: c.cg, len: c.length, cda: c.cda };
}
