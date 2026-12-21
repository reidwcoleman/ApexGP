// The playbook: where everyone lines up and what they run. x is yards past the ball (towards the goal being
// attacked), y is yards from the ball across the field; a route's `out` is away from the ball, `in` back over it.
export type RouteId = 'go' | 'slant' | 'out' | 'dig' | 'post' | 'corner' | 'curl' | 'flat' | 'drag' | 'seam' | 'comeback' | 'wheel' | 'hitch' | 'screen' | 'block';
/** [yards on, yards out]; negative out = back inside. `stop`: sit down at the end and face the passer */
export const ROUTES: Record<RouteId, { pts: [number, number][]; stop?: boolean }> = {
  go: { pts: [[45, 0]] },
  slant: { pts: [[3, 0], [15, -13]] },
  out: { pts: [[9, 0], [9.5, 14]] },
  dig: { pts: [[12, 0], [12.5, -26]] },
  post: { pts: [[13, 0], [42, -14]] },
  corner: { pts: [[12, 0], [30, 14]] },
  curl: { pts: [[12, 0], [9.5, -1.5]], stop: true },
  hitch: { pts: [[6.5, 0], [5.5, -0.5]], stop: true },
  comeback: { pts: [[17, 0], [14, 4]], stop: true },
  flat: { pts: [[0.5, 3], [3.5, 14]] },
  drag: { pts: [[3, -3], [5.5, -32]] },
  seam: { pts: [[8, -1], [42, -2]] },
  wheel: { pts: [[1, 8], [6, 12], [40, 13]] },
  screen: { pts: [[-2.5, 6]], stop: true },
  block: { pts: [] },
};
export interface Play {
  id: string; name: string; kind: 'pass' | 'run'; form: 'spread' | 'trips' | 'tight' | 'ace';
  /** wide top, wide bottom, slot, tight end, back */
  routes: [RouteId, RouteId, RouteId, RouteId, RouteId];
  /** runs: which gap the back aims for, yards across from the ball */
  gap?: number;
  deep: number;
}
const p = (id: string, name: string, form: Play['form'], routes: Play['routes'], deep: number): Play => ({ id, name, kind: 'pass', form, routes, deep });
const r = (id: string, name: string, form: Play['form'], gap: number): Play => ({ id, name, kind: 'run', form, gap, deep: 0, routes: ['block', 'block', 'block', 'block', 'block'] });
export const PLAYS: Play[] = [
  p('porch', 'Porch Light', 'spread', ['curl', 'curl', 'seam', 'hitch', 'flat'], 1),
  p('picket', 'Picket Fence', 'spread', ['slant', 'slant', 'drag', 'curl', 'flat'], 0),
  p('kite', 'Kite String', 'spread', ['go', 'post', 'dig', 'drag', 'block'], 2),
  p('church', 'Church Bell', 'trips', ['post', 'go', 'corner', 'hitch', 'flat'], 2),
  p('creek', 'Creek Bend', 'trips', ['dig', 'out', 'slant', 'flat', 'wheel'], 1),
  p('barn', 'Barn Door', 'trips', ['comeback', 'comeback', 'seam', 'drag', 'flat'], 1),
  p('hay', 'Hay Bale', 'tight', ['hitch', 'hitch', 'flat', 'seam', 'flat'], 0),
  p('rail', 'Rail Yard', 'tight', ['corner', 'slant', 'dig', 'flat', 'wheel'], 1),
  p('owl', 'Night Owl', 'ace', ['go', 'go', 'seam', 'corner', 'flat'], 2),
  p('ferry', 'Ferry Crossing', 'ace', ['drag', 'dig', 'out', 'seam', 'block'], 1),
  p('match', 'Matchstick', 'spread', ['out', 'out', 'slant', 'hitch', 'drag'], 0),
  p('swing', 'Rope Swing', 'trips', ['go', 'hitch', 'drag', 'curl', 'screen'], 0),
];
export const RUNS: Play[] = [
  r('plow', 'Straight Plow', 'tight', 0.9),
  r('gate', 'Side Gate', 'ace', -4.4),
  r('ditch', 'Ditch Road', 'ace', 4.4),
  r('sweepT', 'Long Way Up', 'spread', -11),
  r('sweepB', 'Long Way Down', 'spread', 11),
];
/** wide top, wide bottom, slot, tight end: [yards back, yards across]; back: [back, across] */
export const FORMS: Record<Play['form'], { wide: [number, number][]; back: [number, number] }> = {
  spread: { wide: [[0.6, -20], [0.6, 20], [1.4, -10.5], [0.7, 5.4]], back: [5.2, -2.6] },
  trips: { wide: [[0.6, -20], [0.6, 20], [1.4, 11], [0.7, 6]], back: [5.2, -2.6] },
  tight: { wide: [[0.6, -11], [0.6, 11], [1.4, -6.6], [0.7, 5.2]], back: [7.4, 0] },
  ace: { wide: [[0.6, -19], [0.6, 19], [1.4, 9], [0.7, -5.4]], back: [7.2, 0.4] },
};

export type Job = { t: 'rush' } | { t: 'man'; on: number } | { t: 'zone'; dx: number; y: number; r: number } | { t: 'spy' };
export interface Call { id: string; name: string; note: string; jobs: Job[]; press: boolean }
const rush: Job = { t: 'rush' }, spy: Job = { t: 'spy' };
const man = (on: number): Job => ({ t: 'man', on });
const zone = (dx: number, y: number, rr = 9): Job => ({ t: 'zone', dx, y, r: rr });
// four on the line, three linebackers (top, middle, bottom), two corners (top, bottom), two safeties (slot side, deep).
// man numbers: 0 wide top, 1 wide bottom, 2 slot, 3 tight end, 4 back. zone y is across the field, 0–53.
export const CALLS: Call[] = [
  { id: 'shadow', name: 'Shadow', note: 'Everyone takes a man', press: true, jobs: [rush, rush, rush, rush, man(4), spy, man(3), man(0), man(1), man(2), zone(17, 26.6, 16)] },
  { id: 'umbrella', name: 'Umbrella', note: 'Two deep, five under', press: false, jobs: [rush, rush, rush, rush, zone(8, 16), zone(9, 26.6), zone(8, 37), zone(6, 6), zone(6, 47), zone(17, 14, 14), zone(17, 39, 14)] },
  { id: 'roof', name: 'Tin Roof', note: 'Nothing over the top', press: false, jobs: [rush, rush, rush, rush, zone(8, 13), zone(8, 26.6), zone(8, 40), zone(17, 9, 12), zone(17, 44, 12), zone(11, 33, 10), zone(21, 26.6, 16)] },
  { id: 'kettle', name: 'Kettle Blitz', note: 'Send two extra', press: false, jobs: [rush, rush, rush, rush, rush, man(4), rush, man(0), man(1), man(2), man(3)] },
  { id: 'doors', name: 'Stone Wall', note: 'Stack the run', press: true, jobs: [rush, rush, rush, rush, spy, spy, man(3), man(0), man(1), spy, man(2)] },
  { id: 'fox', name: 'Fox Hole', note: 'One blitzer, zone behind', press: false, jobs: [rush, rush, rush, rush, zone(7, 17), rush, zone(7, 37), zone(8, 7, 10), zone(8, 46, 10), zone(16, 15, 14), zone(16, 38, 14)] },
];
