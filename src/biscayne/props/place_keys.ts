import type { Placer } from './place';
/** The rows of keys.binz (blender/props/keys.py) and their models (keys1.py): which colour, what lights, what is solid */
type Each = (n: string, f: (x: number, y: number, z: number, yaw: number, sc: number, seed: number, i: number) => void) => void; type C4 = [number, number, number, number];
const HULL = ['#f1f2f0', '#f1f2f0', '#9fd0cf', '#cfe3d6', '#27486b', '#f0e2b8', '#e9a08c', '#6fa9c4'], SHEET = ['#2f66a5', '#7f8a8c', '#3f6f4e', '#b9b3a1', '#2f66a5', '#8a6f4d'], BOX = ['#e9e8e2', '#22262a', '#e9e8e2', '#5a92a8', '#c9553d', '#d8b13d'], WARM: [number, number, number] = [1, .62, .3];
export function placeKeys(P: Placer, each: Each, lin: (h: string) => [number, number, number]) {
  const of = (l: string[], q: number): C4 => [...lin(l[Math.min(l.length - 1, Math.floor(q * l.length))]), 0] as C4, put = P.put.bind(P);
  each('k_skiff', (x, y, z, a, sc, q) => put('k_skiff', x, y, z, a, sc, of(HULL, q))); each('k_tarp', (x, y, z, a, sc, q) => put('k_tarp', x, y, z, a, sc, of(SHEET, q))); each('k_lift', (x, y, z, a, sc, q) => put('k_lift', x, 0, z, a, sc, of(HULL, q), { solid: false })); each('k_box', (x, y, z, a, sc, q) => put('k_box', x, y, z, a, sc, of(BOX, q)));
  for (const n of ['k_kayaks', 'k_traps', 'k_traps_b', 'k_buoys', 'k_clean', 'k_catch', 'k_tank', 'k_ice', 'k_lp', 'k_picnic', 'k_junk', 'k_rack', 'k_dive', 'k_sign_bait', 'k_sign_diner', 'k_sign_marina', 'k_croc', 'k_mm0', 'k_mm1', 'k_welcome', 'k_lobster', 'k_rail', 'k_rock_a', 'k_rock_b', 'kg_city', 'kg_last', 'kg_keys', 'kg_shut', 'fence_link', 'fence_wood', 'fence_picket', ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => 'k_plank' + i)]) each(n, (x, y, z, a, sc) => put(n, x, y, z, a, sc, [1, 1, 1, 0]));
  for (const n of ['k_line', 'k_rock_c', 'k_pelican', 'k_egret', 'k_rooster', 'k_iguana']) each(n, (x, y, z, a, sc) => put(n, x, y, z, a, sc, [1, 1, 1, 0], { solid: false }));
  each('k_pump', (x, y, z, a, sc) => put('k_pump', x, y, z, a, sc, [1, 1, 1, .2], { lamp: [1, .93, .8], power: 480, reach: 13 })); each('k_sign_gas', (x, y, z, a, sc) => put('k_sign_gas', x, y, z, a, sc, [1, 1, 1, .2], { lamp: [.75, .95, 1], power: 300, reach: 14 })); each('k_sign_motel', (x, y, z, a, sc) => put('k_sign_motel', x, y, z, a, sc, [1, 1, 1, .2], { lamp: [1, .32, .45], power: 420, reach: 16 }));
  each('k_lamp', (x, y, z, a) => put('lamp_cobra', x, y, z, a, 1, [1, .83, .62, 1], { lamp: [1, .83, .62], power: 1750, reach: 36 }));
  each('k_arm', (x, y, z, a, sc) => put('k_arm', x, y, z, a, sc, [...WARM, 1], { lamp: WARM, power: 1100, reach: 28, solid: false }));
}
/** a charter boat with its tower where the berth is long enough: the marina, and here and there on a canal */
placeKeys.boat = (x: number, z: number, v: number) => (x > -2590 && x < -2450 && z > 6260 && z < 6450 ? v > .82 : v > .975);
