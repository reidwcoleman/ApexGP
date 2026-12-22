import type { V3 } from './data.ts';
/** The four places. Everything stands where it is written here; its shape comes from the kit made in Blender. */
export interface Put { p: string; x: number; z: number; y: number; yaw: number; s: number }
export type MapId = 'brunch' | 'trains' | 'bench' | 'fridge';
export interface Pad { x: number; y: number; z: number; r: number; to: V3; top: number }
export interface MapDef {
  id: MapId; name: string; line: string; room: string; w: number; d: number; round: number;
  puts: Put[]; nests: V3[]; tins: V3[]; plasters: V3[]; pads: Pad[]; spawns: [V3[], V3[]];
  sun: { dir: [number, number, number]; color: string; power: number; sky: string; ground: string; fill: number }; fog: string; look: number; turn: number; train?: boolean;
}
type Row = [string, number, number, number?, number?, number?];
const P = ([p, x, z, yaw = 0, y = 0, s = 1]: Row): Put => ({ p, x, z, y, yaw: (yaw * Math.PI) / 180, s });
/** each thing, and its twin on the other side of the middle (the same, or another) */
const twin = (rows: [...Row][], as: Record<string, string> = {}) => rows.flatMap((r) => { const a = P(r as Row); return [a, { ...a, p: as[a.p] ?? a.p, x: -a.x, z: -a.z, yaw: a.yaw + Math.PI }]; });
const v = (x: number, z: number, y = 0): V3 => ({ x, y, z });
const both = (l: V3[]) => l.flatMap((q) => [q, v(-q.x, -q.z, q.y)]);
const sides = (l: V3[]): [V3[], V3[]] => [l, l.map((q) => v(-q.x, -q.z, q.y))];

const brunch: MapDef = {
  id: 'brunch', name: 'Sunday Brunch', line: 'A table laid for a dozen. Mind the edge.', room: 'kitchen', w: 62, d: 42, round: 3, look: 1.05, turn: 0,
  puts: [
    P(['cakestand', 0, 0]), P(['ramp_menu', 0, 8.1]), P(['ramp_menu', 0, -8.1, 180]),
    ...twin([
      ['eggcarton', -27, 0, 90], ['cereal', -18.8, 5.4, 78], ['loafboard', -13, -10, 180], ['baguette', -5.75, -6.35, -50, 2.24, 0.7], ['toaster', -12.2, 12, 8], ['jam', -17.6, 12.2], ['sugar', -19.6, 14.6, 20],
      ['mug', -8.2, 3.6, 200], ['pancakes', -4.8, 15.4], ['fruitbowl', -24.8, -14.4], ['salt', -10.4, -2.2], ['pepper', -12.2, -0.9], ['syrup', -19.4, -4.6, 60], ['napkins', -24.6, 11.6, 65], ['milk', -6.4, -17, 20],
      ['orange', -21.6, 8.8], ['cbowl', -17.6, -16.4], ['vase', -28, 17.8], ['butter', -13.8, 5.2, 100], ['cutlery', -27.4, -7.4, 4], ['apple', -28, 6.4], ['toast', -15.4, 1, 25], ['honey', 2.6, 18.2],
    ], { cereal: 'cereal_blue', mug: 'mug_blue', orange: 'apple', apple: 'orange', jam: 'honey', honey: 'jam' }),
  ],
  nests: [...both([v(-9.4, 8), v(-22.4, -8.6)]), v(0, 0, 3.3)], tins: both([v(-16, -5), v(-9.6, 17.6), v(-13, -10, 3.6)]), plasters: both([v(-23.4, 4), v(-1.6, -12.8), v(-12.2, 12, 4.9)]), pads: [],
  spawns: sides([v(-24, -3), v(-24, 0), v(-24, 3), v(-21, -1.5), v(-21, 1.5), v(-27, -11), v(-22, 16.4)]),
  sun: { dir: [-0.42, 0.72, -0.55], color: '#fff0d8', power: 2.7, sky: '#fdf6ec', ground: '#d8c0a8', fill: 0.95 }, fog: '#f2dcb8',
};
const trains: MapDef = {
  id: 'trains', name: 'Rainy Day Railway', line: 'Blocks, books and a train that will not stop.', room: 'attic', w: 66, d: 46, round: 1, look: 1.1, turn: 0, train: true,
  puts: [
    P(['track', 0, 0]), P(['hill', 0, -11]), P(['station', 0, 17.2, 180]),
    P(['archway', 0, -2.4]), P(['archway', 0, 2.4]), P(['plank', -2.4, 0, 90, 4.8]), P(['plank_red', 0, 0, 90, 4.8]), P(['plank', 2.4, 0, 90, 4.8]),
    ...twin([
      ['block_a', 4.85, 2.4], ['block_b', 4.85, 2.4, 90, 2.4], ['bookramp', 9.6, 2.4, 180], ['roof', 2.4, -2.9, 0, 6, 0.5], ['block_c', -6.5, 5.6, 25], ['dice', -11.8, 4.6, 30], ['drum', 9.4, -5.2],
      ['shoebox', -28, 0, 90], ['book_red', -20.8, 13.4, 12], ['book_blue', -20.6, 13.2, -14, 1.2, 0.92], ['book_green', -20.9, 13.5, 30, 2.3, 0.8], ['toytree', -23, 8.4], ['toytree', -21.2, 6.6, 0, 0, 0.8], ['toytree', -24.6, 6.2, 0, 0, 1.15],
      ['suitcase', -13, 20.4, 4], ['crayon', -20.6, -6.4, 70], ['block_d', -21.2, -10.6, 15], ['block_a', -23.8, -10.2, 50], ['block_c', -22.4, -10.4, 32, 2.4], ['pillar', -20.2, 0], ['toytree', -9.4, 15.4, 0, 0, 0.9], ['wagon_open', -29.4, 14.4, 80], ['dice', -13.8, 14.2, 60, 0, 1.2],
    ], { block_a: 'block_d', shoebox: 'shoebox', wagon_open: 'wagon_logs' }),
    P(['teddy', -27.4, -17.4, 42]), P(['robot', 27.6, 17.6, 222]), P(['rulerramp', -10.3, -14]),
  ],
  nests: [...both([v(-12, -1.2), v(-24.6, 17.6)]), v(0, 0, 6)], tins: both([v(-9, 8), v(-26, -6.6), v(-4.85, -2.4, 4.8)]), plasters: [...both([v(-17.4, 17.2), v(-24, 3.8)]), v(0, -11, 5.3), v(0, -11, 0.3)],
  pads: both([v(9.4, -5.2)]).map((q) => ({ ...q, y: 2.25, r: 2.9, to: v(Math.sign(q.x) * 1.4, Math.sign(q.z) * 1, 6), top: 9.2 })),
  spawns: sides([v(-28, -1.5), v(-28, 1.5), v(-25, 0), v(-23, -3), v(-23, 3), v(-25.4, -13), v(-16, 17.4)]),
  sun: { dir: [0.35, 0.8, -0.45], color: '#ffe8cf', power: 2.6, sky: '#e6eefb', ground: '#b89a84', fill: 1.05 }, fog: '#c39a7a',
};
const bench: MapDef = {
  id: 'bench', name: 'The Potting Bench', line: 'Golden hour in the greenhouse. The mushrooms are bouncy.', room: 'shed', w: 62, d: 38, round: 0.6, look: 1.05, turn: 0,
  puts: [
    P(['crate', -9.6, 0, 90]), P(['crate', 9.6, 0, 90]), P(['plankbridge', 0, 0, 0, 4.15]), P(['pot_tunnel', 0, 0, 90]),
    ...twin([
      ['soilbag', -9.6, 5.5, 0], ['brickramp', -15.7, 5.5, 180], ['seedtray', -20.4, -6.8, 84], ['wateringcan', -12, -11.6, 195], ['pot_cactus', -4.6, -8.8], ['pot_leafy', -17.8, 14.4], ['gnome', -27.2, -14.6, 45], ['packet_sun', -15.6, 1.2, 74], ['packet_pop', -23.4, 2.8, 100],
      ['stack', -4.6, 14.6], ['pot_small', -7.8, 12.2], ['twine', -2.6, 8.4], ['mushroom', -4.6, -15.2], ['birdhouse', -27.6, 14.2, 62], ['lantern', -22.6, 11.2], ['trowel', -15.2, -4.4, 250], ['glove', -22.6, -13, 30], ['brick', -26.4, 3.4, 90], ['brick', -26.4, -3.4, 90], ['brick', -26.4, 3.4, 80, 1.6], ['pot_plain', 3.4, 4.4, 0, 0, 0.9], ['brick', -12.4, 16.2, 14],
    ], { packet_sun: 'packet_pop', packet_pop: 'packet_sun', gnome: 'pot_leafy' }),
  ],
  nests: [...both([v(-15, 9.8), v(-17.4, -14.8)]), v(0, 0, 4.55)], tins: both([v(-9.6, 0, 4.15), v(-24.8, 0), v(-1.6, -12.4)]), plasters: [...both([v(-9.6, 13.4), v(-9.8, -7)]), v(0, 0, 0.6)],
  pads: both([v(-4.6, -15.2)]).map((q) => ({ ...q, y: 2.45, r: 2.4, to: v(Math.sign(q.x) * 9.6, Math.sign(q.z) * 1.4, 4.15), top: 8.5 })),
  spawns: sides([v(-28.4, -2), v(-28.4, 2), v(-24, -3), v(-24, -0.6), v(-20.4, -1.4), v(-28.4, 8.4), v(-28.6, -8)]),
  sun: { dir: [0.74, 0.46, 0.36], color: '#ffd39c', power: 3.2, sky: '#fff0dc', ground: '#b0ad84', fill: 0.95 }, fog: '#e9c08a',
};
const L1 = 9.2, L2 = 18.4;
const fridge: MapDef = {
  id: 'fridge', name: 'Midnight Fridge', line: 'Three shelves, one light, no door. Take the jelly up.', room: 'night', w: 46, d: 26, round: 0, look: 1.1, turn: Math.PI,
  puts: [
    P(['fridge', 0, 0]),
    // the bottom: leftovers
    P(['tub', -5, -6, 10]), P(['melon', 6, -5]), P(['pizzabox', 15.8, 5.4, 12]), P(['pizzabox', 15.6, 5.6, -8, 1.32, 0.92]), P(['lettuce', -20, -9]), P(['cheeseramp', 2.8, 5.6, 0]), P(['cheese', 9.4, 5.6, 180, 0, 1]), P(['can_red', -8.4, 5.4]), P(['can_green', -5.6, 7]), P(['jelly', -17, 4]), P(['celery', 17, -8.6, 20]), P(['ice', -11.6, -3]), P(['ice', -10.2, -5.8, 30]), P(['jelly', 1, -9.4]), P(['ketchup', 12.6, -10]), P(['ice', -21, 0]), P(['butter', 20, -3.4, 90]),
    // the middle: breakfast
    P(['eggcarton', 0, -9.6, 0, L1]), P(['milk', -8.4, 3, 15, L1]), P(['milk', -5, 4.4, -20, L1]), P(['jelly', 15, -3, 0, L1]), P(['pickles', 6.6, 6, 0, L1]), P(['jam', 9.4, 4.6, 0, L1]), P(['butter', 3, 2.4, 20, L1]), P(['tub', 18.4, 8, 95, L1]), P(['cola', -20.4, -9.6, 0, L1]), P(['cola', -17, -10.2, 90, L1]), P(['carrot', -10.6, -4.6, 60, L1]), P(['can_red', 7.6, -5, 40, L1]), P(['cheeseramp', -4.6, -3.6, 180, L1, 0.8]), P(['honey', 21, 2.6, 0, L1]), P(['orange', -20.6, 10.4, 0, L1]), P(['apple', 1.4, 9.4, 0, L1]),
    // the top: treats
    P(['cakestand', -6, 0, 0, L2]), P(['ramp_menu', 2.1, 0, 90, L2]), P(['pizzabox', -18, -6, 6, L2]), P(['melon', 5.6, 8.4, 0, L2]), P(['cola', 6.6, -9.6, 0, L2]), P(['can_green', -14.4, 7.4, 0, L2]), P(['can_red', -17, 8.4, 30, L2]), P(['tub', -6.6, -9.4, 4, L2]), P(['ketchup', 21, -8.4, 0, L2]), P(['cheese', 17.6, 7.4, 160, L2]), P(['lettuce', -20.6, 3, 0, L2, 0.9]), P(['ice', 9, 2.6, 25, L2]), P(['jam', -13, 0.4, 0, L2]),
  ],
  nests: [v(8.4, 1), v(-15.4, -7.4), v(-13, 9.6, L1), v(12.4, -9.6, L1), v(-6, 0, L2 + 3.3), v(12.6, 4.4, L2)], tins: [v(-1, 1), v(18, 0.6), v(-1.4, 6.6, L1), v(-18, -4, L1), v(3.6, -5.6, L2), v(-11.6, -5.6, L2)], plasters: [v(9.6, 5.6, 3.2), v(-20.6, 9.4), v(12.4, 9.4, L1), v(-14, -4.6, L1), v(-18, -6, L2 + 1.32), v(8, 6, L2)],
  pads: [{ ...v(-17, 4), y: 2.05, r: 2.2, to: v(-10.8, 4.6, L1), top: L1 + 2.4 }, { ...v(1, -9.4), y: 2.05, r: 2.2, to: v(6, -5, 3.7), top: 6.5 }, { ...v(15, -3), y: L1 + 2.05, r: 2.2, to: v(8.6, -2.4, L2), top: L2 + 2.4 }],
  spawns: [[v(-13, 10), v(-20, 11), v(-16, -3), v(-15, -10.6), v(-13, 11, L1), v(-17, 11, L1), v(-13, -8, L1)], [v(20, 0.4), v(10, 10.6), v(12, 0.4), v(21, -11), v(21, -9, L1), v(11, 10, L1), v(16, 3.4, L1)]],
  sun: { dir: [0.22, 0.5, 0.84], color: '#f4f8ff', power: 2.3, sky: '#f0f8ff', ground: '#b9cbe0', fill: 1.15 }, fog: '#4a6288',
};
export const MAPS: Record<MapId, MapDef> = { brunch, trains, bench, fridge };
export const MAP_IDS = Object.keys(MAPS) as MapId[];

/** the triangles of a whole place: what stands on it and the table under it. kit: prop -> flat triangle corners */
export function triangles(m: MapDef, kit: Record<string, number[]>): number[][] {
  const out: number[][] = [];
  for (const q of m.puts) {
    const t = kit[q.p];
    if (!t || q.s < 0.01) continue;
    const c = Math.cos(q.yaw) * q.s, s = Math.sin(q.yaw) * q.s;
    for (let i = 0; i < t.length; i += 9) { const o: number[] = []; for (let k = 0; k < 9; k += 3) o.push(q.x + t[i + k] * c + t[i + k + 2] * s, q.y + t[i + k + 1] * q.s, q.z - t[i + k] * s + t[i + k + 2] * c); out.push(o); }
  }
  if (m.id !== 'fridge') {
    // the table top, its corners cut the way they look
    const o = outline(m), n = o.length;
    for (let i = 0; i < n; i++) { const a = o[i], b = o[(i + 1) % n]; out.push([0, 0, 0, b[0], 0, b[1], a[0], 0, a[1]]); for (const t of [[a[0], 0, a[1], b[0], 0, b[1], b[0], -1.2, b[1]], [a[0], 0, a[1], b[0], -1.2, b[1], a[0], -1.2, a[1]]]) out.push(t); }
  }
  return out;
}
/** the edge of the table, going round so that it faces up */
export function outline(m: MapDef): [number, number][] {
  const w = m.w / 2, d = m.d / 2, r = Math.max(m.round, 0.01), o: [number, number][] = [], n = 6;
  for (const [cx, cz, a0] of [[w - r, d - r, 0], [-w + r, d - r, 1], [-w + r, -d + r, 2], [w - r, -d + r, 3]]) for (let i = 0; i <= n; i++) { const a = ((a0 + i / n) * Math.PI) / 2; o.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return o;
}
/** where the train is, s along its oval (34 by 22, corners of 6) */
export const LOOP = 2 * (22 + 10) + 2 * Math.PI * 6;
export function rail(s: number): { x: number; z: number; yaw: number } {
  s = ((s % LOOP) + LOOP) % LOOP;
  const q = Math.PI * 3, parts: [number, number, number, number, number][] = [[-11, 11, 1, 0, 22], [17, 5, 0, -1, 10], [11, -11, -1, 0, 22], [-17, -5, 0, 1, 10]];
  const mid = [[11, 5], [11, -5], [-11, -5], [-11, 5]];
  for (let i = 0; i < 4; i++) {
    const [x, z, dx, dz, l] = parts[i];
    if (s < l) return { x: x + dx * s, z: z + dz * s, yaw: Math.atan2(-dz, dx) };
    s -= l;
    if (s < q) { const t = s / 6, a = Math.PI / 2 - i * (Math.PI / 2) - t; return { x: mid[i][0] + Math.cos(a) * 6, z: mid[i][1] + Math.sin(a) * 6, yaw: Math.atan2(Math.cos(a), Math.sin(a)) }; }
    s -= q;
  }
  return { x: 0, z: 0, yaw: 0 };
}
export const TRAIN = { v: 7.5, cars: [0, -6.6, -12.6] };
