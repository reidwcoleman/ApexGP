/**
 * The MV Meridian Star, 190 metres of her, as one list. The physics, the ways the crew find about her and the Blender model
 * (tools/lastbird/blend/ship.py) all come from here. Metres; y up, the main deck at 0 and the sea at -8; the bow towards
 * -z, starboard +x.
 *
 * From the bow: forecastle, foredeck with the way up from the hold, hatch 1, a crane, hatch 2, a crane, half a hatch 3, the
 * house with the bridge on top, the funnel, and the landing deck out over the stern.
 */
export type Vec = [number, number, number];
/** only: 'see' is not solid; 'feel' is not drawn. m 'rail' and 'clip' stop people and let bullets and eyes through */
export interface Box { a: Vec; b: Vec; m: string; only?: 'see' | 'feel'; c?: number }
export interface Crate { x: number; y: number; z: number; c: number; /** which ends stand open: 1 the bow end, 2 the stern end */ open: number; len: number }
export interface Flight { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; /** the way it climbs */ to: '+x' | '-x' | '+z' | '-z'; }
export interface Prop { k: string; at: Vec; turn: number; s?: number; c?: number }
export interface Lamp { at: Vec; c: 'sodium' | 'white' | 'red' | 'cold'; w: number; k: 'bulkhead' | 'tube' | 'flood' | 'bare' }
export interface Gate { id: string; a: Vec; b: Vec; m: string }

export const SEA = -8, BOW = -100, STERN = 86, HATCH = 1.6, HELI = { x: 0, y: 6, z: 69, r: 13 };
/** half her breadth at the deck, and at the water */
export const beam = (z: number) => (z < -66 ? 15 * Math.max(0.02, 1 - Math.pow(Math.min(1, (-66 - z) / 34), 2.3)) : z > 70 ? 15 - ((z - 70) / 16) ** 2 * 1.6 : 15);
export const beamLow = (z: number) => (z < -56 ? 14.9 * Math.max(0, 1 - Math.pow(Math.min(1, (-56 - z) / 38), 1.7)) : z > 52 ? 14.9 * (1 - Math.pow(Math.min(1, (z - 52) / 40), 2) * 0.55) : 14.9);

export const BOXES: Box[] = [], FLIGHTS: Flight[] = [], CRATES: Crate[] = [], PROPS: Prop[] = [], LAMPS: Lamp[] = [], GATES: Gate[] = [], PANES: { a: Vec; b: Vec }[] = [];
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: string, only?: 'see' | 'feel', c?: number) => BOXES.push({ a: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], b: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], m, only, c });
/** a wall along x or z with doorways in it: each [from, to, height] */
const wall = (along: 'x' | 'z', at: number, from: number, to: number, y: number, h: number, m: string, doors: [number, number, number?][] = [], t = 0.16) => {
  const put = (p: number, q: number, y0: number, y1: number) => q - p > 0.01 && (along === 'x' ? box(p, q, y0, y1, at - t / 2, at + t / 2, m) : box(at - t / 2, at + t / 2, y0, y1, p, q, m));
  let p = from;
  for (const [a, b, dh = 2.15] of [...doors].sort((u, v) => u[0] - v[0])) { put(p, a, y, y + h); put(a, b, y + dh, y + h); PROPS.push({ k: 'frame', at: along === 'x' ? [(a + b) / 2, y, at] : [at, y, (a + b) / 2], turn: along === 'x' ? 0 : 1, s: b - a, c: dh }); p = b; }
  put(p, to, y, y + h);
};
/** steps: solid treads, drawn as a ship's stair */
const flight = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, to: Flight['to']) => {
  FLIGHTS.push({ x0, x1, z0, z1, y0, y1, to });
  const n = Math.round((y1 - y0) / 0.25);
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, top = y0 + ((y1 - y0) * (i + 1)) / n, lo = Math.max(y0, top - 0.5);
    if (to === '+x') box(x0 + (x1 - x0) * a, x0 + (x1 - x0) * b, lo, top, z0, z1, 'tread', 'feel'); else if (to === '-x') box(x1 - (x1 - x0) * b, x1 - (x1 - x0) * a, lo, top, z0, z1, 'tread', 'feel');
    else if (to === '+z') box(x0, x1, lo, top, z0 + (z1 - z0) * a, z0 + (z1 - z0) * b, 'tread', 'feel'); else box(x0, x1, lo, top, z1 - (z1 - z0) * b, z1 - (z1 - z0) * a, 'tread', 'feel'); }
};
/** three bars and posts */
const rail = (x0: number, z0: number, x1: number, z1: number, y: number) => { box(Math.min(x0, x1) - 0.03, Math.max(x0, x1) + 0.03, y, y + 1.08, Math.min(z0, z1) - 0.03, Math.max(z0, z1) + 0.03, 'rail', 'feel'); PROPS.push({ k: 'rail', at: [x0, y, z0], turn: 0, s: x1 - x0, c: z1 - z0 }); };
const lamp = (x: number, y: number, z: number, c: Lamp['c'], w: number, k: Lamp['k'] = 'bulkhead') => LAMPS.push({ at: [x, y, z], c, w: w * (k === 'flood' ? (y < -1 ? 9 : 4) : k === 'tube' ? 4 : 5), k });
const prop = (k: string, x: number, y: number, z: number, turn = 0, c?: number, s?: number) => PROPS.push({ k, at: [x, y, z], turn, c, s });
/** something to get behind: drawn as a prop, solid as a box */
const thing = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0, c?: number) => { const [p, q] = turn % 2 ? [d, w] : [w, d]; box(x - p / 2, x + p / 2, y, y + h, z - q / 2, z + q / 2, k === 'pallet' || k === 'woodbox' ? 'wood' : 'dark', 'feel'); prop(k, x, y, z, turn, c); };

// -------------------------------------------------------------------------------- containers
export const CW = 2.44, CH = 2.59, CL = 12.19;
/** a stack of them; the lowest may stand open */
const stack = (x: number, y: number, z: number, n: number, seed: number, open = 0, len = CL) => { for (let i = 0; i < n; i++) CRATES.push({ x, y: y + i * CH, z, c: (seed * 7 + i * 5 + Math.round(x * 3) + 90) % 9, open: i ? 0 : open, len }); };
const row = (i: number) => -10 + i * 2.5;

// -------------------------------------------------------------------------------- the hull and the main deck
for (let z = BOW; z < STERN; z += 2) { // kept aboard: nobody goes over the side by accident
  const w = Math.min(beam(z), beam(z + 2)) - 0.12, y = z < -78 ? 2.6 : 0;
  for (const s of [-1, 1]) { box(s * w, s * (w + 0.5), y, y + 1.1, z, z + 2, 'bulwark', 'feel'); box(s * w, s * (w + 0.6), y + 1.1, y + 9, z, z + 2, 'clip', 'feel'); }
}
const D = -0.35;
box(-15, 15, -13, -12, -68, -42, 'holdf');                                                 // the floor of the hold
box(-15, 15, D, 0, -78, -74, 'deck'); box(-15, -4, D, 0, -74, -68, 'deck'); box(4, 15, D, 0, -74, -68, 'deck');
for (const s of [-1, 1]) { box(s * 12, s * 15, D, 0, -68, 46, 'deck'); }
box(-12, 12, D, 0, -42, -36, 'deck'); box(-12, 12, D, 0, -10, -4, 'deck'); box(-12, 12, D, 0, 8.5, 12, 'deck'); box(-12, 12, D, 0, 12, 34, 'floor'); box(-12, 12, D, 0, 34, 46, 'deck'); box(-15, 15, D, 0, 46, STERN, 'deck');
box(-15, 15, 2.25, 2.6, BOW, -78, 'deck'); box(-15, -9.4, 0, 2.25, -78.16, -78, 'white'); box(-7.6, 7.6, 0, 2.25, -78.16, -78, 'white'); box(9.4, 15, 0, 2.25, -78.16, -78, 'white');
// hatches: the coaming, and the covers people walk on
for (const [z0, z1] of [[-68, -42], [-36, -10], [-4, 8.5]]) { box(-12, 12, 1.25, HATCH, z0, z1, 'hatch'); for (const s of [-1, 1]) box(s * 11.85, s * 12, 0, 1.25, z0, z1, 'coam'); box(-12, 12, 0, 1.25, z0, z0 + 0.15, 'coam'); box(-12, 12, 0, 1.25, z1 - 0.15, z1, 'coam'); }

// -------------------------------------------------------------------------------- the hold
box(-12.3, -12, -12, 1.25, -68, -42, 'holdw'); box(12, 12.3, -12, 1.25, -68, -42, 'holdw'); box(-12.3, 12.3, -12, 1.25, -42, -41.7, 'holdw');
wall('x', -68.1, -12.3, -1, -12, 13.25, 'holdw', [], 0.3); wall('x', -68.1, 1, 12.3, -12, 13.25, 'holdw', [], 0.3); box(-1, 1, -12, -6, -68.25, -67.95, 'holdw'); box(-1, 1, -3.8, 1.25, -68.25, -67.95, 'holdw'); prop('frame', 0, -6, -68.1, 0, 2.2, 2);
const B1 = -48.5, B0 = -62.9, SL = 6.06;   // (the short ones forward leave a place to fight in between)
stack(-9.9, -12, B1, 2, 3, 1); stack(-5, -12, B1, 2, 1); stack(0, -12, B1, 1, 8); stack(5, -12, B1, 2, 5); stack(9.9, -12, B1, 3, 2);
stack(-9.9, -12, B0, 3, 6, 0, SL); stack(-5, -12, B0, 1, 4, 3, SL); stack(0, -12, B0, 2, 7, 0, SL); stack(5, -12, B0, 1, 0, 0, SL);
thing('woodbox', -7.2, -12, -57.6, 1.2, 1.2, 1.2); thing('woodbox', 2.2, -12, -57.2, 1.3, 1.3, 1.3, 0); thing('barrels', -2.8, -12, -56.4, 1.3, 1.1, 1.3); thing('pallet', 6.6, -12, -56.6, 1.3, 1.25, 1.2, 0, 1); thing('woodbox', 2.4, -12, -45, 1.1, 1.1, 1.1); thing('pallet', -2.5, -12, -49, 1.2, 1.25, 1.3, 1, 2); thing('barrels', 7.5, -12, -49, 1.3, 1.1, 1.3); thing('woodbox', 2.3, -12, -62.6, 1.2, 1.2, 1.2, 1); thing('woodbox', -2.5, -12, -64, 1.1, 1.1, 1.1);
// up the starboard side to the gallery, and along it to the door
flight(8.9, 10.9, -65.2, -59.2, -12, -6, '-z');
box(-12, 12, -6.15, -6, -68, -66, 'grate'); box(8.7, 12, -6.15, -6, -66, -65.2, 'grate'); rail(-12, -66, 8.7, -66, -6); rail(8.7, -66, 8.7, -65.2, -6); rail(10.95, -65.2, 12, -65.2, -6);
box(10.9, 12, -6.15, -6, -65.2, -44, 'grate'); rail(10.9, -65.1, 10.9, -44, -6); rail(10.9, -44, 12, -44, -6);
for (const [x, z] of [[-7.5, -49], [-2.5, -55], [2.5, -48], [7.5, -55], [-7.5, -62], [2.5, -63]]) lamp(x, -2.6, z, 'sodium', 300, 'flood');
lamp(-9.9, -9.7, -46, 'white', 26, 'bare'); lamp(0, -3.4, -67.6, 'red', 40);

// the way up: a stair in a house of its own on the foredeck
box(-4, 4, -6.35, -6, -74, -68.2, 'floor'); box(-4.16, -4, -6, 3, -74, -68, 'white'); box(-4, 4, -6, 3, -74.16, -74, 'white'); wall('z', 4.08, -74, -68, 0, 3, 'white', [[-71.6, -70.2]]); box(4, 4.16, -6, 0, -74, -68, 'white'); box(-4, 4, 1.25, 3, -68.16, -68, 'white'); box(-4.2, 4.2, 3, 3.15, -74.2, -67.9, 'white');
flight(-0.1, 2.8, -74, -72.6, -6, -3, '-x'); box(-4, -0.1, -3.15, -3, -74, -72.6, 'grate'); box(-4, -2.4, -3.15, -3, -72.6, -69.6, 'grate'); flight(-2.4, 0.6, -71.2, -69.7, -3, 0, '+x'); box(0.6, 4, -0.15, 0, -72.4, -68.2, 'grate'); rail(-0.1, -72.55, -2.4, -72.55, -3); rail(-2.4, -71.25, 0.6, -71.25, -3); rail(0.6, -72.4, 4, -72.4, 0); rail(0.6, -72.4, 0.6, -71.3, 0); rail(0.6, -69.6, 0.6, -68.2, 0);
lamp(-3.7, -3.9, -71, 'cold', 34); lamp(3.7, -1.2, -71, 'cold', 30); lamp(0, 2.7, -71, 'cold', 30, 'tube');

// -------------------------------------------------------------------------------- forecastle and foredeck
flight(7.6, 9.4, -78, -75.4, 0, 2.6, '-z'); flight(-9.4, -7.6, -78, -75.4, 0, 2.6, '-z'); rail(-7.6, -78, 7.6, -78, 2.6); rail(-13, -78, -9.4, -78, 2.6); rail(9.4, -78, 13, -78, 2.6);
for (const s of [-1, 1]) { thing('windlass', s * 3.6, 2.6, -85, 2.6, 1.5, 2.4, 0); thing('bollard', s * 7.4, 2.6, -81.5, 0.6, 0.75, 1.6); thing('vent', s * 9.5, 0, -73, 0.9, 1.5, 0.9); thing('winch', s * 9, 0, -71, 1.5, 1.2, 2, 1); }
thing('foremast', 0, 2.6, -80, 1.2, 1.2, 1.2); thing('woodbox', 6.3, 0, -75.6, 1.2, 1.2, 1.2); thing('pallet', -6.4, 0, -75.3, 1.3, 1.25, 1.2); thing('reel', 11.9, 0, -75.8, 1.5, 1.5, 1.0); thing('woodbox', -11.6, 0, -76, 1.2, 1.2, 1.2); thing('pallet', 6.7, 0, -69.6, 1.3, 1.25, 1.2, 1, 1);

// -------------------------------------------------------------------------------- the cargo on deck
const up = (x0: number, x1: number, z: number, to: '+z' | '-z') => flight(x0, x1, to === '+z' ? z - 1.7 : z, to === '+z' ? z : z + 1.7, 0, HATCH, to);
up(-7.9, -6.3, -68.2, '+z'); up(7.9, 9.3, -68.2, '+z'); up(-5.8, -4.2, -42, '-z'); up(4.2, 5.8, -42, '-z'); up(-8.3, -6.7, -36, '+z'); up(6.7, 8.3, -36, '+z'); up(-5.8, -4.2, -10, '-z'); up(7.8, 9.4, -10, '-z'); up(-5.8, -4.2, -4, '+z'); up(1.8, 3.4, -4, '+z'); up(-5.8, -4.2, 8.5, '-z'); up(4.2, 5.8, 8.5, '-z');
const bay = (z: number, h: (number | [number, number])[], seed: number) => h.forEach((n, i) => { const [k, o] = Array.isArray(n) ? n : [n, 0]; if (k) stack(row(i), HATCH, z, k, seed + i * 3, o); });
bay(-61.5, [3, 0, 2, 1, [2, 3], 3, 2, 0, 2], 2);
bay(-48.3, [3, 2, 0, [1, 3], 3, 0, 1, 2, 3], 5);
bay(-29.4, [2, 0, 1, 0, 0, 0, 3, 0, 3], 1);
bay(-16.2, [3, 0, [2, 3], 0, 2, 1, 0, [1, 3], 2], 4);
bay(2.4, [2, 0, 0, 1, 0, 0, 1, 0, 2], 8);
const Y = HATCH;
for (const [x, z, k] of [[-7.5, -57, 0], [7.5, -63, 1], [-5, -50.5, 1], [2.5, -46, 0], [-2.5, -33, 1], [0, -28, 0], [2.6, -33.6, 0], [-7.4, -27, 1], [7.5, -31, 0], [7.4, -24.4, 1], [-1.6, -24.2, 1], [-7.5, -17, 0], [-2.6, -18.5, 1], [5, -14.6, 0], [-5.4, 3.5, 1], [0.2, 1, 0], [2.5, 4.5, 1], [-7.4, -0.5, 0], [7.5, 2.5, 1]] as [number, number, number][]) k ? thing('pallet', x, Y, z, 1.3, 1.25, 1.2, Math.round(x + z) & 1, (Math.round(x * z) & 3)) : thing('woodbox', x, Y, z, 1.2, 1.2, 1.2, Math.round(z) & 1);
thing('forklift', -4.6, Y, -28.6, 1.3, 2.1, 2.6, 0); thing('woodbox', 3.4, Y, -22.6, 1.5, 1.5, 1.5); thing('woodbox', 4.6, Y, -22.8, 1.0, 1.0, 1.0);
// the cranes, and round the foot of the after one a stair to its platform
for (const z of [-39, -7]) { box(-1.5, 1.5, 0, 9, z - 1.5, z + 1.5, 'crane', 'feel'); prop('crane', 0, 0, z, 0, z < -20 ? 0 : 1); }
box(-4, 4, 7.45, 7.6, -10.6, -3.4, 'grate'); for (const [a, b, c, d] of [[-4, -10.6, 4, -10.6], [-4, -3.4, 2.2, -3.4], [-4, -10.6, -4, -3.4], [4, -10.6, 4, -5]]) rail(a, b, c, d, 7.6);
flight(4.05, 5.45, -8.75, -5.1, 0, 3.8, '+z'); box(2.4, 5.45, 3.65, 3.8, -5.1, -3.4, 'grate'); rail(5.45, -5.1, 5.45, -3.4, 3.8); rail(2.4, -3.4, 5.45, -3.4, 3.8);
flight(-1.4, 2.4, -4.9, -3.5, 3.8, 7.6, '-x');
for (const b of [...BOXES]) if (b.m === 'grate' && b.b[1] === 7.6 && b.a[0] === -4) { b.b[2] = -5; box(-4, -1.4, 7.45, 7.6, -5, -3.4, 'grate'); } // (room over the stair)
rail(-1.4, -5, 4, -5, 7.6); rail(-1.4, -3.4, -1.4, -3.5, 7.6);
for (const [x, z] of [[6.2, -40.4], [-6.4, -37.8], [-7.2, -6.2], [6.9, -7.4]]) thing('pallet', x, 0, z, 1.3, 1.25, 1.2, 1, Math.round(z) & 3);
thing('winch', 10.8, 0, -39.6, 1.5, 1.2, 2); thing('winch', -7.6, 0, -40.2, 1.5, 1.2, 2); thing('barrels', 10.6, 0, -6, 1.3, 1.1, 1.3); thing('woodbox', -10.4, 0, -40, 1.2, 1.2, 1.2); thing('woodbox', -3.6, 0, 10, 1.2, 1.2, 1.2); thing('pallet', 3.4, 0, 10.2, 1.3, 1.25, 1.2); thing('woodbox', 9.4, 0, 10, 1.1, 1.1, 1.1); thing('barrels', -9.6, 0, 10.2, 1.3, 1.1, 1.3);
for (const s of [-1, 1]) for (const z of [-64, -45, -33, -12, 0]) thing(z % 2 ? 'vent' : 'hosebox', s * 14.25, 0, z, 0.7, 1.3, 0.8, s > 0 ? 3 : 1);
// the side decks are blocked here and there by cargo that has come adrift, so the way aft is through the stacks
for (const [s, z] of [[-1, -50], [1, -58.5], [-1, -17], [1, -27]]) { stack(s * 13.4, 0, z, 1, Math.round(-z), 0, 6.06); box(s * 12, s * 15, 2.59, 7, z - 0.5, z + 0.5, 'clip', 'feel'); }
for (const z of [-38, -6]) for (const s of [-1, 1]) lamp(s * 1.7, 6.8, z, 'white', 260, 'flood');

// -------------------------------------------------------------------------------- the house: crew's deck
const H0 = 12, H1 = 34, W = 11, F = 3;
wall('x', H0, -W, W, 0, F, 'white', [[-7, -5.7], [4, 5.2]], 0.2); wall('z', -W, H0, H1, 0, F, 'white', [[24.4, 25.7]], 0.2); wall('z', W, H0, H1, 0, F, 'white', [[16, 17.3]], 0.2); wall('x', H1, -W, W, 0, F, 'white', [[3.8, 5]], 0.2);
wall('z', 3.1, H0, 22, 0, F - 0.15, 'lining', [[18.6, 20]]); wall('z', 5.7, H0, 22, 0, F - 0.15, 'lining', [[14.4, 15.7]]); wall('x', 22, -W, 3.1, 0, F - 0.15, 'lining', [[-9.6, -8.3]]); box(-7, -1, 0, 1.05, 21.7, 22.3, 'steel'); for (const b of BOXES.filter((q) => q.m === 'lining' && q.a[2] < 22 && q.b[2] > 22 && q.a[0] > -9 && q.a[0] < -8)) { b.b[0] = -7; }
box(-7, -1, 2.1, F - 0.15, 21.92, 22.08, 'lining'); box(-1, 3.1, 0, F - 0.15, 21.92, 22.08, 'lining');   // the serving hatch
wall('x', 28.4, -W, 3.1, 0, F - 0.15, 'lining', [[-9.6, -8.3]]); wall('z', 3.1, 22, H1, 0, F - 0.15, 'lining', [[24.8, 26.2], [30, 31.3]]); wall('x', 22, 5.7, W, 0, F - 0.15, 'lining'); wall('z', 5.7, 22, H1, 0, F - 0.15, 'lining', [[31.6, 33.2]]);
// (stairs to the cabins: starboard after corner, up towards the bow and back)
flight(5.9, 7.6, 27.6, 30.6, 0, 1.5, '-z'); box(5.8, 10.9, 1.35, 1.5, 25.6, 27.6, 'grate'); flight(9.2, 10.9, 27.6, 29.1, 1.5, 3, '+z'); rail(7.65, 27.6, 7.65, 30.6, 0); 
for (const [x, z] of [[-8, 15], [-8, 18.5], [-4, 15], [-4, 18.5], [0.2, 15], [0.2, 18.5]]) thing('messtable', x, 0, z, 1.9, 0.78, 0.9);
thing('counter', -4, 0, 24.6, 4, 0.92, 0.9); thing('counter', -4, 0, 27.8, 7, 0.92, 0.8, 0, 1); thing('fridge', 1.9, 0, 27.6, 1.5, 2, 1.1); thing('fridge', -10.2, 0, 23.1, 1, 2, 1.0); thing('lockers', 8.3, 0, 21.5, 4.6, 1.95, 0.55, 0); thing('bench', 8.3, 0, 18, 2.6, 0.48, 0.5); thing('lockers', 10.6, 0, 19.2, 2.6, 1.95, 0.5, 1); thing('armory', 8.3, 0, 12.6, 3, 2, 0.6);
thing('washer', -10.2, 0, 31.4, 0.9, 1.1, 2.2); thing('woodbox', -4, 0, 31.4, 1.1, 1.1, 1.1); thing('pallet', -0.6, 0, 32.4, 1.3, 1.25, 1.2); thing('fridge', 4.4, 0, 12.9, 0.01, 0.01, 0.01);
for (const [x, z] of [[-7, 16.8], [-1.5, 16.8], [4.4, 17], [4.4, 27], [-5, 25.6], [8.3, 17], [-5, 31], [8.3, 26.4]]) lamp(x, F - 0.22, z, 'cold', x === 8.3 && z < 20 ? 60 : 75, 'tube');

// ---- cabins
box(-W, W, F - 0.15, F, H0, 27.6, 'floor'); box(-W, 5.8, F - 0.15, F, 27.6, H1, 'floor'); box(5.8, 9.1, F - 0.15, F, 30.9, H1, 'floor'); box(9.1, W, F - 0.15, F, 29.1, H1, 'floor'); box(7.7, 9.1, F - 0.15, F, 27.6, 30.9, 'floor');
for (const b of BOXES.filter((q) => q.m === 'floor' && q.a[1] === F - 0.15 && q.b[2] === 27.6 && q.b[0] === W)) { b.b[2] = 25.6; box(-W, 5.8, F - 0.15, F, 25.6, 27.6, 'floor'); box(W - 0.1, W, F - 0.15, F, 25.6, 29.1, 'floor'); }
rail(5.8, 25.6, 10.9, 25.6, F); rail(5.8, 30.9, 7.7, 30.9, F); rail(9.1, 27.6, 9.1, 29.1, F); rail(7.7, 27.6, 9.1, 27.6, F); rail(7.7, 27.6, 7.7, 30.9, F);
wall('x', H0, -W, W, F, F, 'white', [], 0.2); wall('z', -W, H0, H1, F, F, 'white', [], 0.2); wall('z', W, H0, H1, F, F, 'white', [[14.2, 15.5]], 0.2); wall('x', H1, -W, W, F, F, 'white', [], 0.2);
wall('z', 5.7, H0, 25.4, F, F - 0.15, 'lining', [[18, 19.3]]); wall('z', 3.1, H0, 30, F, F - 0.15, 'lining', [[14, 15.2], [20, 21.2], [26.4, 27.6]]); wall('x', 30, -W, 3.1, F, F - 0.15, 'lining', [[-6, -4.8]]);
for (const z of [17.8, 23.8]) wall('x', z, -W, 3.1, F, F - 0.15, 'lining', z < 20 ? [[-9, -7.8]] : []);
wall('x', 21.9, 5.7, W, F, F - 0.15, 'lining', [[7.4, 8.8]]);
for (const z of [12.9, 18.7, 24.7]) { thing('bunk', -9.6, F, z + 0.4, 2.0, 1.7, 0.95, 0); thing('desk', -2.2, F, z, 1.5, 0.78, 0.7); thing('lockers', 0.8, F, z + 0.1, 1.8, 1.95, 0.5); }
thing('messtable', -4, F, 21.4, 1.9, 0.78, 0.9); thing('desk', -6, F, 29.3, 1.5, 0.78, 0.7); thing('racks', 10.3, F, 17.6, 2.4, 2, 0.8, 1); thing('racks', 8, F, 13, 2.4, 2, 0.8, 0); thing('desk', 8.2, F, 21.2, 1.5, 0.78, 0.7); thing('woodbox', 5.05, F, 23.6, 1, 1, 1); thing('woodbox', -8, F, 32.4, 1.1, 1.1, 1.1);
for (const [x, z, c] of [[4.4, 15, 'red'], [4.4, 22.6, 'red'], [-4, 15, 'cold'], [-4, 20.8, 'cold'], [-4, 27, 'cold'], [8.4, 16.8, 'cold'], [-2, 32, 'red'], [8.4, 23.4, 'red']] as [number, number, Lamp['c']][]) lamp(x, 2 * F - 0.24, z, c, c === 'red' ? 20 : 55, c === 'red' ? 'bulkhead' : 'tube');

// ---- officers' deck: shut, but for the gallery down the starboard side that climbs to the bridge
box(-W, W, 2 * F - 0.15, 2 * F, H0, H1, 'floor'); for (const [x0, x1, z0, z1] of [[-W, W, H0 - 0.1, H0 + 0.1], [-W, W, H1 - 0.1, H1 + 0.1], [-W - 0.1, -W + 0.1, H0, H1], [W - 0.1, W + 0.1, H0, H1]]) box(x0, x1, 2 * F, 3 * F, z0, z1, 'white');
for (const y of [F, 2 * F]) { box(W + 0.1, 14, y - 0.15, y, H0, H1, 'deck'); rail(14, H0, 14, H1, y); rail(W + 0.1, H0, 14, H0, y); box(-14, -W - 0.1, y - 0.15, y, H0, H1, 'deck'); rail(-14, H0, -14, H1, y); rail(-14, H0, -W - 0.1, H0, y); }
const hole = (y: number, z0: number, z1: number) => { for (const b of BOXES.filter((q) => q.m === 'deck' && q.b[1] === y && q.a[0] > 11 && q.b[0] === 14)) { b.a[0] = 11.1; b.b[0] = 12.5; box(12.5, 14, y - 0.15, y, H0, z0, 'deck'); box(12.5, 14, y - 0.15, y, z1, H1, 'deck'); } };
hole(2 * F, 22, 25); rail(12.5, 22, 12.5, 25, 2 * F); rail(12.5, 25, 14, 25, 2 * F);
flight(12.6, 13.9, 22, 25, F, 2 * F, '-z'); flight(12.6, 13.9, 17, 20, 2 * F, 3 * F, '-z');
rail(12.5, 17, 12.5, 20, 2 * F);
thing('woodbox', 11.8, 2 * F, 26, 1, 1, 1); thing('hosebox', 11.5, F, 27, 0.7, 1.3, 0.8, 1); thing('raft', 13.2, F, 31, 1.3, 1.1, 1.8, 0); thing('raft', -13.2, F, 31, 1.3, 1.1, 1.8, 0);
for (const y of [2.6, 5.6]) for (const z of [14, 22.5, 30]) lamp(11.2, y, z, 'white', 22);

// ---- the bridge
const B = 3 * F, BT = B + 3;
box(-W, W, B - 0.15, B, H0, 22.5, 'floor'); box(-W, W, B - 0.15, B, 22.5, H1, 'deck');
for (const s of [-1, 1]) { const [x0, x1] = s > 0 ? [W, 15.4] : [-15.4, -W]; box(x0, x1, B - 0.15, B, H0, 17, 'deck'); rail(s * 15.4, H0, s * 15.4, 17, B); box(x0, x1, B, B + 1.12, H0 - 0.08, H0 + 0.08, 'white'); s < 0 ? rail(-15.4, 17, -W, 17, B) : rail(14, 17, 15.4, 17, B); }
rail(11.1, 17, 12.5, 17, B);
wall('x', H0, -W, W, B, 1.05, 'white', [], 0.2); box(-W, W, BT - 0.55, BT, H0 - 0.1, H0 + 0.1, 'white'); box(-W - 0.3, W + 0.3, BT, BT + 0.18, H0 - 0.5, 22.8, 'white');
for (let i = 0; i < 9; i++) { const x = -W + (i * 2 * W) / 8; box(x - 0.07, x + 0.07, B + 1.05, BT - 0.55, H0 - 0.08, H0 + 0.08, 'white'); if (i < 8) PANES.push({ a: [x + 0.07, B + 1.05, H0 - 0.02], b: [x + (2 * W) / 8 - 0.07, BT - 0.55, H0 + 0.02] }); }
for (const s of [-1, 1]) { const d: [number, number][] = s > 0 ? [[14.6, 16]] : [[14.6, 16]]; wall('z', s * W, H0, 17, B, 3, 'white', d, 0.2); wall('z', s * W, 17, 22.5, B, 1.05, 'white', [], 0.2); box(s * W - 0.1, s * W + 0.1, BT - 0.55, BT, 17, 22.5, 'white'); PANES.push({ a: [s * W - 0.02, B + 1.05, 17.1], b: [s * W + 0.02, BT - 0.55, 22.4] }); }
wall('x', 22.5, -W, W, B, 3, 'white', [[-4.6, -3.3]], 0.2);
GATES.push({ id: 'bridge', a: [W - 0.06, B, 14.6], b: [W + 0.06, B + 2.15, 16], m: 'door' }, { id: 'aft', a: [-4.6, B, 22.44], b: [-3.3, B + 2.15, 22.56], m: 'door' });
thing('console', 0, B, 13.3, 9, 1.15, 0.9); thing('helm', 0, B, 15.6, 1, 1.15, 0.7); thing('chart', -6.5, B, 19, 2.6, 0.95, 1.5); thing('racks', 7, B, 21.9, 3, 2, 0.8); thing('chair', 3.4, B, 15.4, 0.7, 1.1, 0.7); thing('chair', -3.4, B, 15.4, 0.7, 1.1, 0.7); thing('counter', 4, B, 19, 2.4, 0.92, 0.8);
for (const [x, z] of [[-6, 17], [0, 17], [6, 17]]) lamp(x, BT - 0.08, z, 'red', 20, 'tube');
// behind it: open deck, the mast, and down by the funnel to the stern
prop('mast', 0, BT + 0.18, 18, 0); thing('vent', -8, B, 26, 1.1, 1.6, 1.1); thing('aircon', 4.5, B, 27, 2.2, 1.3, 1.4); thing('aircon', -1, B, 30.6, 2.2, 1.3, 1.4, 1); thing('woodbox', 8.5, B, 31, 1.1, 1.1, 1.1); thing('dome', 8, B, 25, 1.6, 2, 1.6);
rail(-W, 22.6, -W, H1, B); rail(W, 22.6, W, H1, B); rail(-W, H1, 5.4, H1, B); rail(7, H1, W, H1, B);
flight(5.45, 6.95, H1, 37, 6, 9, '-z');

// -------------------------------------------------------------------------------- the funnel deck, and the way to the landing deck
box(-9, 9, 5.85, 6, H1, 48, 'deck'); wall('z', -7, H1, 46, 0, 5.85, 'white'); wall('z', 7, H1, 46, 0, 5.85, 'white'); wall('x', 46, -7, 7, 0, 5.85, 'white');
box(-2.6, 2.6, 6, 15, 37.5, 43.5, 'funnel', 'feel'); prop('funnel', 0, 6, 40.5); rail(-9, H1 + 0.2, -9, 48, 6); rail(9, H1 + 0.2, 9, 48, 6); rail(-9, 48, -1.7, 48, 6); rail(1.7, 48, 9, 48, 6);
for (const [k, x, z, w, h, d] of [['vent', -6, 37, 1.1, 1.6, 1.1], ['vent', 6.2, 41, 1.1, 1.6, 1.1], ['aircon', -5.6, 44.6, 2.2, 1.3, 1.4], ['woodbox', 4.6, 45.6, 1.2, 1.2, 1.2], ['pallet', -3.8, 39, 1.3, 1.25, 1.2], ['barrels', 7.6, 46.6, 1.3, 1.1, 1.3]] as [string, number, number, number, number, number][]) thing(k, x, 6, z, w, h, d);
box(-1.7, 1.7, 5.85, 6, 48, 57, 'grate'); rail(-1.7, 48, -1.7, 56.6, 6); rail(1.7, 48, 1.7, 56.6, 6);
for (const [x, z] of [[-6.8, 36], [6.8, 36], [-2.7, 44], [2.7, 44]]) lamp(x, 8.4, z, 'white', 50);

// ---- the landing deck: eight sides, cut into strips
const oct = (t: number) => { const a = Math.abs(t), r = HELI.r, k = r * Math.tan(Math.PI / 8); return a <= k ? r : r - (a - k); };
for (let i = -13; i < 13; i++) { const w = Math.min(oct(i), oct(i + 1)); box(-w, w, 5.6, 6, HELI.z + i, HELI.z + i + 1, 'pad', 'feel'); for (const s of [-1, 1]) if (i < 7 || i > 10) box(s * w, s * (w + 1.2), 6, 9.5, HELI.z + i, HELI.z + i + 1, 'clip', 'feel'); }
for (const b of BOXES.filter((q) => q.m === 'pad')) void b;
box(-13, 13, 6, 9.5, HELI.z + 13, HELI.z + 14, 'clip', 'feel'); box(-5.4, -1.7, 6, 9.5, HELI.z - 13.6, HELI.z - 13, 'clip', 'feel'); box(1.7, 5.4, 6, 9.5, HELI.z - 13.6, HELI.z - 13, 'clip', 'feel');
prop('helideck', HELI.x, HELI.y, HELI.z);
// stairs up to it from the mooring deck, both sides, and things to get behind
for (const s of [-1, 1]) { const q = (a: number, b: number) => (s > 0 ? [a, b] : [-b, -a]) as [number, number]; flight(...q(11.2, 12.6), 77.6, 83.6, 0, 6, '-z'); const [p0, p1] = q(8, 12.6); box(p0, p1, 5.85, 6, 75.9, 77.6, 'grate'); rail(s * 12.65, 75.9, s * 12.65, 77.6, 6); }
thing('fuel', -9.4, 6, 62.6, 2.2, 1.6, 1.3, 0); thing('pallet', 8.6, 6, 62.4, 1.3, 1.25, 1.2); thing('woodbox', 9.8, 6, 63.8, 1.2, 1.2, 1.2); thing('woodbox', -10.4, 6, 73, 1.2, 1.2, 1.2); thing('pallet', -9.6, 6, 74.6, 1.3, 1.25, 1.2, 0, 2); thing('fuel', 7.2, 6, 78.4, 2.2, 1.6, 1.3, 0); thing('pallet', -5.6, 6, 79.6, 1.3, 1.25, 1.2, 1, 1); thing('woodbox', 0.6, 6, 80.3, 1.2, 1.2, 1.2); thing('pallet', -4.6, 6, 58.4, 1.3, 1.25, 1.2, 1, 3); thing('woodbox', 4.9, 6, 58, 1.2, 1.2, 1.2);
// (the helicopter, as far as anybody walking into it can tell)
export const BIRD = { x: 0, y: 6, z: 69.5, yaw: 0.0 };
box(-1.05, 1.05, 6.5, 8.6, 67.4, 73.2, 'hull', 'feel'); box(-0.25, 0.25, 7.7, 8.5, 63.2, 67.4, 'hull', 'feel');

// -------------------------------------------------------------------------------- the mooring deck under it
for (const s of [-1, 1]) { thing('winch', s * 6, 0, 64, 1.5, 1.2, 2); thing('winch', s * 6, 0, 76, 1.5, 1.2, 2, 1); thing('bollard', s * 11.5, 0, 69, 0.6, 0.75, 1.6); thing('reel', s * 9.4, 0, 56, 1.5, 1.5, 1.0); box(s * 9 - 0.3, s * 9 + 0.3, 0, 5.6, 61.7, 62.3, 'dark', 'feel'); box(s * 9 - 0.3, s * 9 + 0.3, 0, 5.6, 75.7, 76.3, 'dark', 'feel'); lamp(s * 6, 5.1, 62, 'white', 70); lamp(s * 6, 5.1, 76, 'white', 70); prop('boat', s * 12.4, 4.4, 41.5, 0); thing('hosebox', s * 7.6, 0, 50, 0.7, 1.3, 0.8, s > 0 ? 1 : 3); }
thing('woodbox', 0, 0, 58, 1.2, 1.2, 1.2); thing('pallet', 2.4, 0, 70, 1.3, 1.25, 1.2); thing('woodbox', -3, 0, 72, 1.2, 1.2, 1.2);

// -------------------------------------------------------------------------------- gear lying and hanging about (dress.ts): what, where, which way it faces; or the way to the wall it hangs on
export const DRESS: [string, number, number, number, number, ('+x' | '-x' | '+z' | '-z')?][] = [
  // where he wakes, and the hold
  ['carton', -10.78, -11.86, -47.3, 0.1], ['carton', -10.8, -11.52, -47.32, 0.5], ['carton', -10.76, -11.86, -47.95, 0], ['chest', -9.0, -11.86, -50.4, 1.57], ['jacket', -9.9, -10.5, -49.2, 0.04, '-x'], ['can', -10.8, -11.86, -51.6, 1.3], ['ammo', -9.0, -11.4, -50.2, 1.4],
  ['barrel', 1.0, -12, -56.1, 0], ['barrel', 1.66, -12, -55.8, 1], ['can', 1.1, -12, -55.5, 0.6], ['crate', -7.3, -10.8, -57.6, 0.3], ['ext', 11.72, -6, -52, -1.57], ['buoy', 10.9, -4.5, -56, 0, '+x'], ['chest', 4.9, -12, -44.6 - 11.4, 0.1],
  // the way up, and the foredeck
  ['ext', 3.72, 0, -69.0, -1.57], ['jacket', 2, 1.6, -69.2, 0, '+z'], ['buoy', -5.6, 1.55, -70.4, 0, '+x'], ['buoy', -3.4, 1.35, -76.4, 0, '-z'], ['buoy', 3.4, 1.35, -76.4, 0, '-z'], ['ext', 5.2, 0, -77.72, 0], ['barrel', -12.7, 0, -73.6, 0], ['barrel', -12.5, 0, -72.9, 2], ['can', -12.1, 0, -73.4, 2.1], ['ammo', 6.2, 1.2, -75.5, 0.4],
  // the first hatch: inside the boxes that stand open
  ['chest', -0.84, 1.74, -62.6, 1.57], ['chest', -0.84, 2.2, -62.56, 1.6], ['carton', 0.92, 1.74, -59, 0.2], ['carton', 0.9, 2.08, -59.05, 1.8], ['jacket', 0, 3.1, -60.6, 0, '+x'], ['chest', -3.34, 1.74, -49.6, 1.57], ['carton', -1.58, 1.74, -45.6, 0], ['carton', -1.6, 1.74, -46.25, 0.3], ['can', -3.4, 1.74, -46.2, 1.4], ['ammo', -7.4, 2.8, -56.9, 0.9],
  // between the hatches
  ['barrel', 11.3, 0, -41.5, 0], ['barrel', 11.25, 0, -37.2, 1.2], ['can', 10.75, 0, -37.1, 0.4], ['crate', -10.4, 1.2, -40, 0.1], ['barrel', -11.3, 0, -37.0, 1], ['ext', 1.8, 0, -38.2, 1.57], ['ext', -1.8, 0, -6.4, -1.57],
  // the second
  ['chest', -5.84, 1.74, -18, 1.57], ['carton', -4.1, 1.74, -14, 0.1], ['carton', -4.1, 2.08, -14, 0.8], ['jacket', -5, 3.1, -15.4, 0, '-x'], ['chest', 8.34, 1.74, -17.6, 1.57], ['can', 6.7, 1.74, -14.2, 1.6], ['ammo', -7.4, 2.8, -17, 0.3], ['ammo', 0.1, 2.8, -28, 1.2],
  // in front of the house, and its ground floor
  ['buoy', -9.2, 1.6, 10.4, 0, '+z'], ['buoy', 7.4, 1.6, 10.4, 0, '+z'], ['ext', 2.4, 0, 11.7, 3.14], ['barrel', -11.2, 0, 11.4, 0], ['ext', 3.42, 0, 16.6, 1.57], ['jacket', 4.4, 1.55, 20.6, 0.03, '+x'], ['jacket', 4.4, 1.55, 21.35, -0.03, '+x'], ['buoy', 4.4, 1.6, 23.5, 0, '+x'], ['ext', 5.38, 0, 29.4, -1.57], ['ext', -10.68, 0, 20.8, 1.57], ['carton', -5.4, 0.92, 24.6, 0.3], ['carton', -3, 0.92, 24.6, 1.5],
  ['carton', -6.6, 0, 33.5, 0], ['carton', -6.1, 0, 33.5, 0.2], ['carton', -6.35, 0.34, 33.5, 1.5], ['crate', -2.3, 0, 33.4, 1.57], ['chest', 10.55, 0, 15.2, 1.57], ['ammo', 8.6, 0.48, 18, 1.5], ['ammo', 7.9, 0.48, 18, 1.7],
  // the cabins, the gallery, the bridge
  ['ext', 3.42, 3, 18.6, 1.57], ['jacket', 4.4, 4.55, 16.4, 0, '+x'], ['jacket', 4.4, 4.55, 17.15, 0, '+x'], ['buoy', 4.4, 4.6, 23.2, 0, '-x'], ['carton', 5.3, 3, 24.6, 0.2], ['chest', -3.4, 3, 33.5, 0], ['buoy', 12.5, 4.5, 28.4, 0, '-x'], ['buoy', 13, 7.5, 21, 0, '-x'],
  ['ext', 9.6, 9, 22.1, 3.14], ['jacket', -7.6, 10.6, 20.6, 0, '+z'], ['jacket', -6.85, 10.6, 20.6, 0, '+z'], ['ext', -5.4, 9, 22.12, 3.14], ['buoy', 2, 10.5, 24, 0, '-z'], ['can', 9.5, 9, 31.1, 0.3], ['can', 9.55, 9, 30.8, 0.4], ['ext', -2.6, 9, 22.9, 0],
  // the funnel deck, the landing deck and under it
  ['barrel', -8.2, 6, 47.2, 0], ['barrel', -7.5, 6, 47.3, 1], ['can', -7.9, 6, 46.7, 0.5], ['ext', 2.9, 6, 42.6, 1.57], ['can', -7.9, 6, 62.9, 0.9], ['can', -7.5, 6, 62.7, 1.3], ['chest', 11.2, 6, 69.5, 1.57], ['chest', 9.9, 7.2, 63.8, 0.5], ['barrel', -11.3, 6, 74.2, 0], ['ext', 4.9, 6, 59, 2.4], ['ammo', -10.3, 7.2, 73, 0.4], ['chest', 0.6, 7.2, 80.3, 0.2],
  ['buoy', -4.4, 1.6, 48, 0, '-z'], ['buoy', 4.4, 1.6, 48, 0, '-z'], ['ext', 1.2, 0, 46.35, 0], ['barrel', 5.2, 0, 57, 0], ['barrel', 5.9, 0, 57.2, 1], ['crate', 0, 1.2, 58, 0.2], ['carton', -3, 1.2, 72, 0.4],
];
for (const [k, x, y, z, turn, way] of DRESS) { const d = { barrel: [0.62, 0.93, 0.62], chest: [1.22, 0.46, 0.52], carton: [0.38, 0.34, 0.5], crate: [0.52, 0.46, 1.16] }[k]; if (!d || way) continue; const c = Math.abs(Math.cos(turn)), q = Math.abs(Math.sin(turn)), w = (d[0] * c + d[2] * q) / 2, l = (d[0] * q + d[2] * c) / 2; box(x - w, x + w, y, y + d[1], z - l, z + l, k === 'barrel' ? 'steel' : 'wood', 'feel'); }

// -------------------------------------------------------------------------------- containers as solids
const T = 0.06;
for (const c of CRATES) { const x0 = c.x - CW / 2, x1 = c.x + CW / 2, z0 = c.z - c.len / 2, z1 = c.z + c.len / 2;
  if (!c.open) { box(x0, x1, c.y, c.y + CH, z0, z1, 'cont', 'feel'); continue; }
  box(x0, x0 + T, c.y, c.y + CH, z0, z1, 'cont', 'feel'); box(x1 - T, x1, c.y, c.y + CH, z0, z1, 'cont', 'feel'); box(x0, x1, c.y + CH - 0.12, c.y + CH, z0, z1, 'cont', 'feel'); box(x0, x1, c.y, c.y + 0.14, z0, z1, 'wood', 'feel');
  if (!(c.open & 1)) box(x0, x1, c.y, c.y + CH, z0, z0 + T, 'cont', 'feel'); if (!(c.open & 2)) box(x0, x1, c.y, c.y + CH, z1 - T, z1, 'cont', 'feel'); }

// (a work lamp in every container one can walk through)
for (const c of CRATES) if (c.open && !LAMPS.some((l) => Math.abs(l.at[0] - c.x) < CW / 2 && Math.abs(l.at[2] - c.z) < c.len / 2 && l.at[1] > c.y && l.at[1] < c.y + CH)) for (const k of c.len > 8 ? [-0.24, 0.24] : [0]) lamp(c.x, c.y + CH - 0.34, c.z + k * c.len, 'white', 17, 'bare');

/** where the light is known for what moves: a grid of points */
export const GRID = { x: -15.5, y: -11.5, z: -99, gap: 1.5, nx: 22, ny: 18, nz: 124 };
/** where the prisoner wakes, facing the open end of a container */
export const START = { x: -9.9, y: -11.86, z: -45.2, yaw: 0 };

// -------------------------------------------------------------------------------- what can be taken, and what goes up
/** red drums of fuel: shoot one and see */
export const DRUMS: Vec[] = [[-7.4, -12, -55.9], [4.4, -12, -57.4], [-11, 0, -70.5], [8.6, 0, -76.6], [-2.6, HATCH, -44.4], [4.9, HATCH, -58.6], [3.2, 0, -37], [-3.1, 0, -41], [-5.2, HATCH, -24.6], [5.1, HATCH, -30.4], [0.9, HATCH, -12], [-7.6, 0, -8.6], [-2.6, HATCH, 7.2], [5.2, HATCH, -1.2], [-9, 9, 30], [7.6, 6, 37], [-11.2, 6, 66.6], [10.6, 6, 73.6], [3.4, 6, 57.6], [-1.6, 6, 80.6]];
export const AMMO: [number, number, number, number][] = [[3.4, -6, -68.6, 0], [1.2, 0, -68.7, 0], [-3.2, 0, -42.0 + 3.4, 1], [2.6, HATCH, -20.6, 1], [-3.4, 7.6, -9.9, 0], [-6.9, 0, 9.4, 0], [10.4, 0, 13.2, 0], [10.2, F, 14.9, 1], [12, 2 * F, 27.4, 1], [-10, B, 21.8, 0], [5.6, 6, 47.2, 0], [-8, 6, 60.6, 1], [8.9, 6, 77, 1]];
/** a gun laid out on its case, with the sight that is on it */
export const CASES: { at: Vec; turn: number; gun: string; optic: string }[] = [
  { at: [2.9, 0, -68.9], turn: 0, gun: 'ar', optic: 'dot' }, { at: [-5.0, -11.86, B0 + 0.4], turn: 0, gun: 'smg', optic: 'holo' }, { at: [9.4, 0, -36.9 - 1.2], turn: 1, gun: 'shotgun', optic: 'holo' }, { at: [2.6, 7.6, -9.7], turn: 0, gun: 'sniper', optic: 'scope' },
  { at: [-7.5, HATCH, -27.6 + 3.4], turn: 0, gun: 'dmr', optic: 'prism' }, { at: [7, 0, 13.4], turn: 0, gun: 'smg', optic: 'dot' }, { at: [9.6, 0, 13.4], turn: 0, gun: 'shotgun', optic: 'dot' }, { at: [-3.9, 6, 46.6], turn: 0, gun: 'lmg', optic: 'holo' }, { at: [-6.2, 6, 61], turn: 1, gun: 'sniper', optic: 'scope' }];
/** papers left lying about: five of them */
export const INTEL: Vec[] = [[-5, -11.86, -64.6], [0, 2.6, -91], [-7.3, 0.78 + 2 * 0, 18.5], [-2.2, F + 0.78, 24.7], [-6.5, B + 0.95, 19]];
