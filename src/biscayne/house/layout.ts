import L from './layout.json';
/** the measures of the house, and from its own metres to the world's and back (see docs/biscayne/HOUSE.md) */
export { L };
export type P3 = [number, number, number];
export const [AX, AY, AZ] = L.at as P3, YAW = L.yaw, SN = Math.sin(YAW), CS = Math.cos(YAW), FL = L.floor;
export const world = (x: number, y: number, z: number): P3 => [AX + x * CS + z * SN, AY + y, AZ - x * SN + z * CS];
export const local = (x: number, z: number): [number, number] => { const a = x - AX, b = z - AZ; return [a * CS - b * SN, a * SN + b * CS]; };
/** underside of the roof over the room, own metres */ export const under = (x: number) => FL + L.ridge - .5 * Math.abs(x);
/** walls of a room seen from above: strips x0,z0,x1,z1,y0,y1 (own metres), doors left open */
export function walls(): number[][] {
  const [x0, z0, x1, z1] = L.out, t = .11, o: number[][] = [], top = FL + 4, ops = (w: string) => L.openings.filter((q) => q.wall === w && q.sort === 'door');
  const run = (w: string, a: number, b: number, at: (s: number, d: number) => [number, number], d0: number, d1: number, y1 = top) => { let q = a; for (const e of [...ops(w).sort((m, n) => m.c - n.c), null]) { const to = e ? e.c - e.w / 2 : b; if (to > q + .01) { for (const d of [d0, d1]) { const p = at(q, d), r = at(to, d); o.push([p[0], p[1], r[0], r[1], FL - .3, y1]); } for (const s of [q, to]) { const p = at(s, d0), r = at(s, d1); o.push([p[0], p[1], r[0], r[1], FL - .3, y1]); } } q = e ? e.c + e.w / 2 : b; } };
  run('z-', x0, x1, (s, d) => [s, z0 + d], 0, t); run('z+', x0, x1, (s, d) => [s, z1 - d], 0, t); run('x-', z0, z1, (s, d) => [x0 + d, s], 0, t); run('x+', z0, z1, (s, d) => [x1 - d, s], 0, t);
  run('bx', L.bath.z - .1, z1, (s, d) => [L.bath.x + d, s], 0, .1, FL + 2.4); for (const d of [0, .1]) o.push([L.bath.x, L.bath.z - d, x1, L.bath.z - d, FL - .1, FL + 2.4]);
  for (const [a, b, c, d, h] of L.solids) for (const [p, q, r, s] of [[a, b, c, b], [c, b, c, d], [c, d, a, d], [a, d, a, b]]) o.push([p, q, r, s, FL, FL + h]);
  /* railings: porch and stair */ const [px0, pz0, px1] = L.porch, s = L.stair, r = (a: number, b: number, c: number, d: number, y = FL) => o.push([a, b, c, d, y - .1, y + .95]);
  r(px0 + .06, pz0 + .1, px1 - .06, pz0 + .1); r(px0 + .06, pz0 + .1, px0 + .06, z0); r(px1 - .06, pz0 + .1, px1 - .06, s.top); r(x1 + .0, s.top + .02, s.x0 - .02, s.top + .02); const n = 5; for (let i = 0; i < n; i++) for (const x of [s.x1 + .02]) { const a = s.top + (s.foot - s.top) * i / n, b = s.top + (s.foot - s.top) * (i + 1) / n, y = FL * (1 - (i + 1) / n); o.push([x, a, x, b, y - .1, y + FL / n + .95]); }
  return o;
}
/** round things: stilts, dock posts */
export function posts(dock: number[][]): number[][] { const o: number[][] = []; for (const x of L.stilts.x) for (const z of L.stilts.z) o.push([x, z, L.stilts.half * 1.1, -.3, FL - .3]); for (const z of [-6.55, -5.45]) o.push([4.35, z, .09, -.3, FL - .3]); for (const p of dock) o.push([p[0], p[2], .11, p[1] - 3, p[1]]); return o; }
/** what stands under the house and on the lot: x0,z0,x1,z1,height, own metres */
export const CLUTTER: [number, number, number, number, number, boolean?][] = [[-2.7, -1.0, -2.0, .3, .9], [-2.8, .8, -1.85, 1.8, .9], [1.55, 3.5, 2.95, 4.05, 1.2], [-2.8, 3.25, -2.1, 3.95, .95], [-.9, -5.55, .2, -4.45, .7], [3.32, 2.68, 3.78, 3.12, 1.2], [1.05, 1.6, 1.65, 2.3, 1.4], [-6.65, -.95, -4.85, 3.75, 1.1, true], [4.95, 2.9, 5.6, 4.25, .85, true], [1.85, -9.3, 2.85, -8.75, .6, true]];
