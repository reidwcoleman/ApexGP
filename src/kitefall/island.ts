import { COTTAGES, HOUSES, ROOMS, SHOPS, barn, type Floor, type Plan, type Up } from './plans.ts';
import { HOME } from './homekit.ts';
import { PROPS } from './propkit.ts';
import { raise, type Fall, type Lift, type Pool } from './realms.ts';
import { SIZE, HALF, G, H, CELLS, clamp, lerp, sstep, fbm, ridge, noise, rng, pick, type Rng, K } from './shared.ts';

/**
 * The island of Kitefall, made from a seed: the land (chalk cliffs on the weather side, beaches in the
 * lee, a tarn, the Beacon hill), ten places with their buildings, the roads between them, and where
 * every tree, rock, chest and scrap of loot stands. All of it is data; terrain.ts, pieces.ts and
 * props.ts draw it and solids.ts collides with it.
 */

export const N = SIZE + 1;

export type PieceKind = 'wall' | 'floor' | 'ramp' | 'cone';
export type WallVar = 'solid' | 'window' | 'door' | 'arch' | 'half' | 'crenel' | 'gableL' | 'gableR' | 'shop' | 'rail' | 'railL' | 'railR';
export interface PieceSpec {
  kind: PieceKind;
  /** wall: 0 = across x (faces ±z), 1 = across z (faces ±x). ramp: the way up, 0 +z 1 +x 2 -z 3 -x */
  rot: number;
  i: number;
  j: number;
  k: number;
  skin: string;
  v: string;
  tint: number;
  /** which face of a wall is out of doors: 0 its own front, 1 its back, 2 neither */
  side?: number;
  /** which house it belongs to, and what it wears (ALT in piecekit.ts): looks only */
  b?: number;
  alt?: number;
}
export interface PropSpec {
  t: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
  tint: number;
  /** the build piece it stands on or hangs from: it goes when that does */
  on?: string;
}
export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export interface Poi {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
  kind: string;
}

export const POIS: Poi[] = [
  { id: 'quay', name: 'Maple Meadows', x: 60, z: 690, r: 70, kind: 'hood' },
  { id: 'copper', name: 'Clocktower Square', x: 30, z: 20, r: 92, kind: 'cog' },
  { id: 'mill', name: 'Breezy Barns', x: -400, z: 170, r: 80, kind: 'farm' },
  { id: 'gannet', name: 'Skyway Strip', x: 652, z: 262, r: 74, kind: 'strip' },
  { id: 'tarn', name: 'Lakeside Lane', x: -190, z: 350, r: 66, kind: 'hood' },
  { id: 'kiln', name: 'Molten Mountain', x: 450, z: 190, r: 112, kind: 'forge' },
  { id: 'priory', name: "Titan's Rest", x: -200, z: -420, r: 70, kind: 'colossus' },
  { id: 'pine', name: 'Treetop Town', x: 150, z: -500, r: 84, kind: 'tree' },
  { id: 'slip', name: 'Cargo Canyon', x: 466, z: 574, r: 66, kind: 'cargo' },
  { id: 'frost', name: 'Icicle Castle', x: 480, z: -440, r: 88, kind: 'frost' },
  { id: 'saffron', name: 'Pyramid Sands', x: -540, z: 440, r: 100, kind: 'souk' },
  { id: 'bright', name: 'Skyline City', x: 620, z: -120, r: 74, kind: 'city' },
  { id: 'fair', name: 'Candy Carnival', x: 240, z: 330, r: 78, kind: 'fair' },
  { id: 'petal', name: 'Blossom Gardens', x: -640, z: -30, r: 80, kind: 'court' },
  { id: 'moss', name: 'Mushroom Hollow', x: -500, z: -520, r: 92, kind: 'marsh' },
  { id: 'grey', name: 'Royal Ramparts', x: -40, z: -690, r: 60, kind: 'keep' },
  { id: 'star', name: 'Floating Isles', x: -230, z: -120, r: 80, kind: 'star' },
  { id: 'halcyon', name: 'Reactor Ridge', x: 290, z: -130, r: 76, kind: 'reactor' },
  { id: 'prism', name: 'Crystal Hollow', x: -430, z: -260, r: 66, kind: 'prism' },
  { id: 'topsy', name: 'Topsy Turvy', x: -230, z: 610, r: 66, kind: 'topsy' },
];
/** Places that lie close together go by one name, the best known of them: a town before anywhere, then somewhere with a look of its own. */
export interface Area { name: string; x: number; z: number; big: boolean; of: Poi[] }
const TOWNS = ['cog', 'hood', 'city', 'star', 'forge', 'frost', 'souk', 'marsh', 'tree'], KNOWN = ['fair', 'souk', 'frost', 'keep', 'star', 'court', 'marsh', 'ruin', 'strip', 'cove'];
export const AREAS: Area[] = (() => {
  const rank = (p: Poi) => (TOWNS.includes(p.kind) ? 3 : KNOWN.includes(p.kind) ? 2 : 1), D = (a: Poi, b: Poi) => Math.hypot(a.x - b.x, a.z - b.z);
  const cl = POIS.map((p) => [p]), pairs: [number, Poi, Poi][] = [];
  POIS.forEach((a, i) => POIS.forEach((b, j) => j > i && pairs.push([D(a, b), a, b])));
  // nearest neighbours first; never two towns under one name, never more than three places, never a district too wide to call one place
  for (const [d, a, b] of pairs.sort((p, q) => p[0] - q[0])) {
    if (d > 90) break;
    const A = cl.find((c) => c.includes(a))!, C = cl.find((c) => c.includes(b))!, U = [...A, ...C];
    if (A === C || U.length > 3 || U.filter((p) => rank(p) === 3).length > 1 || U.some((p) => U.some((q) => D(p, q) > 330))) continue;
    cl.splice(cl.indexOf(C), 1);
    A.push(...C);
  }
  return cl.map((c) => {
    c.sort((p, q) => rank(q) - rank(p) || q.r - p.r);
    const w = c.reduce((s, p) => s + p.r, 0);
    return { name: c[0].name, x: c.reduce((s, p) => s + p.x * p.r, 0) / w, z: c.reduce((s, p) => s + p.z * p.r, 0) / w, big: rank(c[0]) === 3, of: c };
  });
})();
/** the named district a spot is in, if it's in one: inside any of its places, or in the ground between them */
export function areaAt(x: number, z: number): Area | null {
  for (const a of AREAS) {
    for (const p of a.of) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (p.r * 1.35) ** 2) return a;
    if (a.of.length > 1 && (a.x - x) ** 2 + (a.z - z) ** 2 < 70 * 70) return a;
  }
  return null;
}
/** where the tarn lies: beside Thornmere, as it always has */
const TARN = [-102, 306];
const ROADS: [string, string][] = [
  ['quay', 'fair'], ['quay', 'tarn'], ['quay', 'topsy'], ['quay', 'slip'], ['fair', 'copper'], ['fair', 'slip'], ['fair', 'kiln'], ['copper', 'tarn'], ['copper', 'mill'], ['copper', 'star'], ['copper', 'halcyon'], ['copper', 'pine'],
  ['tarn', 'mill'], ['tarn', 'topsy'], ['topsy', 'saffron'], ['saffron', 'mill'], ['mill', 'petal'], ['mill', 'star'], ['petal', 'prism'], ['star', 'prism'], ['star', 'priory'], ['prism', 'moss'], ['prism', 'priory'], ['priory', 'moss'], ['priory', 'pine'], ['priory', 'grey'], ['grey', 'pine'],
  ['pine', 'frost'], ['pine', 'halcyon'], ['halcyon', 'bright'], ['halcyon', 'kiln'], ['bright', 'frost'], ['bright', 'gannet'], ['gannet', 'kiln'], ['slip', 'kiln'], ['petal', 'saffron'],
];
/** places laid out on a grid of streets: how far from the middle each street leaves, and the streets' own cells (roads meet them there) */
const GATES: Record<string, [number, number][]> = {
  hood: [[-48, 0], [48, 0], [0, -40], [0, 40]], city: [[-52, -16], [-52, 16], [52, -16], [52, 16], [-16, -52], [16, -52], [-16, 52], [16, 52]], strip: [[-36, 0]],
};
/** the middle of a place's own ground once it's set on the grid, n by m cells of it */
const snap = (p: Poi, n: number, m: number): [number, number] => [(Math.round((p.x + HALF) / G - n / 2) + n / 2) * G - HALF, (Math.round((p.z + HALF) / G - m / 2) + m / 2) * G - HALF];
const SPAN: Record<string, [number, number]> = { hood: [24, 20], city: [26, 26], strip: [18, 30], cargo: [26, 24] };
/** running water: where it rises, what it passes, and where it meets the sea (or the tarn, or the fen) */
const BROOKS: { name: string; sea?: boolean; w: [number, number]; via: [number, number][] }[] = [
  { name: 'Otter Beck', w: [1.7, 3.1], via: [[96, -214], [84, -110], [-66, -72], [-92, 60], [-80, 192]] },
  { name: 'Tarn Water', sea: true, w: [4.4, 6.4], via: [[-62, 258], [-86, 340], [-66, 440], [-70, 610]] },
  { name: 'Frost Burn', w: [1.6, 2.8], via: [[262, -372], [270, -450], [240, -600]] },
  { name: 'Priory Brook', w: [1.5, 2.6], via: [[-196, -288], [-250, -330], [-304, -352]] },
  { name: 'Wester Burn', w: [1.6, 3], via: [[-352, 30], [-400, 72], [-502, 92], [-620, 112]] },
  { name: 'Kiln Stream', w: [1.7, 3.3], via: [[290, -110], [292, -10], [222, 60], [226, 160], [246, 300], [240, 420], [232, 610]] },
];
for (const b of BROOKS) b.via = b.via.map(([x, z]) => (Math.hypot(x + 65, z - 228) < 80 ? [x + 65 + TARN[0], z - 228 + TARN[1]] : [x * K, z * K]));
export interface Stream { name: string; sea: boolean; /** every two metres: where, the water's level, and half its width */ pts: { x: number; z: number; y: number; w: number }[] }
/** ground that isn't green: what it is, where, and how far out it starts to give way and is gone */
export type Land = 'snow' | 'desert' | 'marsh' | 'petal' | 'ash' | 'burn' | 'prism' | 'candy' | 'elder' | 'autumn';
const LANDS: [Land, number, number, number, number][] = [['snow', 480, -430, 200, 275], ['desert', -550, 440, 170, 235], ['marsh', -500, -520, 112, 175], ['petal', -640, -30, 125, 195], ['ash', -230, -120, 58, 96], ['burn', 450, 190, 122, 172], ['prism', -430, -260, 66, 112], ['candy', 240, 330, 84, 122], ['elder', 150, -500, 110, 175], ['autumn', -90, -620, 130, 230]];
const NOLAND: Partial<Record<Land, number>> = Object.freeze({});
const LW = (SIZE >> 4) + 3, LOTS: ((typeof LANDS)[0][] | undefined)[] = [];
for (let b = -1; b < LW - 1; b++) for (let a = -1; a < LW - 1; a++) { const l = LANDS.filter(([, x, z, , r]) => Math.hypot(a * 16 + 8 - HALF - x, b * 16 + 8 - HALF - z) < r + 16 + 12); LOTS.push(l.length ? l : undefined); }

export interface Style {
  walls: string[];
  base?: string;
  roof: string;
  floor: string;
  tints: number[];
  roofTints: number[];
  /** how many of its walls have windows, 0..1 */
  win?: number;
}
const PLASTER = [0xfdf6ea, 0xf6e6c8, 0xbfe0f2, 0xcfe8c8, 0xf9d2b4, 0xf4c6cc, 0xe3e6ea];
const ALIKE: Record<string, string> = { cog: 'town', star: 'hamlet', forge: 'works', colossus: 'ruin', tree: 'lodge', cargo: 'yard', strip: 'depot', reactor: 'city', prism: 'star', topsy: 'hamlet' };
const STYLES: Record<string, Style> = {
  hood: { walls: ['planks', 'plaster', 'planks', 'brick'], roof: 'slate', floor: 'planks', tints: [0xfbfbfa, 0xaed8f0, 0xfbe3a6, 0xc4e3b8, 0xf7c3a8, 0xe3e6ea, 0xf3b6c0], roofTints: [0x46566c, 0x5a4a4a, 0x3f6a86, 0x8a4438] },
  town: { walls: ['plaster', 'brick'], base: 'brick', roof: 'slate', floor: 'planks', tints: PLASTER, roofTints: [0x46566c, 0x8a4438, 0x3f6a86] },
  farm: { walls: ['planks', 'planks', 'plaster'], roof: 'ribs', floor: 'planks', tints: [0xd2423a, 0xfbfbfa, 0xd2423a, 0xfbe3a6], roofTints: [0x8b96a4, 0x6c7684, 0xb5493c] },
  village: { walls: ['plaster', 'planks'], roof: 'slate', floor: 'planks', tints: PLASTER, roofTints: [0x46566c, 0x8a4438] },
  works: { walls: ['brick'], roof: 'ribs', floor: 'stone', tints: [0xc96f52, 0xb9603f, 0xd98a68], roofTints: [0x6f7f86, 0x86959a] },
  lodge: { walls: ['planks'], roof: 'slate', floor: 'planks', tints: [0xb97a48, 0xa5663a, 0xc98d5a], roofTints: [0x3f5a4c, 0x46566c] },
  ruin: { walls: ['brick', 'plaster'], roof: 'slate', floor: 'stone', tints: [0xd9d6cc, 0xcbc9c0], roofTints: [0x606d74] },
  frost: { walls: ['log'], roof: 'thatch', floor: 'planks', tints: [0xb98a5e, 0xa5764c, 0xc99a6c], roofTints: [0xf1f6fb, 0xe6eef6, 0xf8fbff] },
  souk: { walls: ['adobe'], roof: 'tiles', floor: 'stone', tints: [0xe9c893, 0xf0d6a8, 0xe0b27c, 0xf2dfc0, 0xd99a72], roofTints: [0x2f9a94, 0xd9773f], win: 0.5 },
  city: { walls: ['panel', 'glass', 'panel'], base: 'glass', roof: 'ribs', floor: 'stone', tints: [0xe6ebee, 0xc9d6dd, 0xf2ece0, 0x8fb6c9, 0xd9a08a, 0xb6c9b4], roofTints: [0x6f7f86], win: 0.95 },
  fair: { walls: ['planks'], roof: 'tiles', floor: 'planks', tints: [0xd9573f, 0xe6b23e, 0x2f8f8a, 0xf2a0b8], roofTints: [0xe6b23e, 0xd9573f, 0x2f8f8a] },
  court: { walls: ['court'], roof: 'tiles', floor: 'planks', tints: [0xfaf4e8, 0xf4ead8], roofTints: [0x2f5f58, 0x3a6a70, 0x44525c], win: 0.7 },
  marsh: { walls: ['planks', 'raft'], roof: 'thatch', floor: 'planks', tints: [0x8f8a5f, 0x9a7a52, 0x7a8a62], roofTints: [0x8f8a4c, 0xa5954f, 0x7a8a4a] },
  keep: { walls: ['fort'], roof: 'slate', floor: 'stone', tints: [0xd0c9b9, 0xc3bcac], roofTints: [0x5a4a6a, 0x4d6474], win: 0.4 },
  star: { walls: ['panel'], roof: 'ribs', floor: 'stone', tints: [0xe9e4d8, 0xd9dfe2], roofTints: [0x6f7f86], win: 0.6 },
  grange: { walls: ['plaster', 'planks'], roof: 'tiles', floor: 'planks', tints: [0xf2dcb0, 0xe9c48e, 0xf6e8c8, 0xd9a066], roofTints: [0xb5573c, 0xa34a34, 0xc46a44] },
  pit: { walls: ['plaster', 'ribs'], roof: 'ribs', floor: 'stone', tints: [0xbfc4c2, 0xa9b0ae, 0xd2cfc4], roofTints: [0x6f7f86, 0x8a979c, 0xb3683f] },
  cove: { walls: ['planks', 'planks'], roof: 'slate', floor: 'planks', tints: [0xfbfbfa, 0xaed8f0, 0xf7c3a8, 0xc4e3b8], roofTints: [0x46566c, 0x3f6a86] },
  post: { walls: ['log', 'planks'], roof: 'slate', floor: 'planks', tints: [0x8a6444, 0x9c7450, 0xb9b2a2], roofTints: [0x7a3a34, 0x4a5c58] },
  hamlet: { walls: ['planks', 'plaster'], roof: 'slate', floor: 'planks', tints: [0xf2a0b8, 0x9fd4c8, 0xf6d27a, 0xa8c4ee, 0xf4b48a, 0xc9e2a0], roofTints: [0x4f6a9c, 0x2f8f8a, 0xd9573f, 0x8a4fa8] },
  depot: { walls: ['brick', 'panel'], base: 'brick', roof: 'ribs', floor: 'stone', tints: [0xa85c49, 0xd9dfe2, 0xc67b58, 0x8fb6c9], roofTints: [0x55707c, 0x6f7f86], win: 0.6 },
  yard: { walls: ['ribs', 'panel'], roof: 'ribs', floor: 'planks', tints: [0x6c9aa8, 0xd97a4e, 0xe9dcc0], roofTints: [0x8a979c, 0xb5603e] },
};

export class Island {
  readonly h = new Float32Array(N * N);
  /** per metre: path, sand, undergrowth, cobble (0-255) */
  readonly splat = new Uint8Array(SIZE * SIZE * 4);
  /** the ground's own colour, sRGB */
  readonly tone = new Uint8Array(SIZE * SIZE * 4);
  readonly pieces: PieceSpec[] = [];
  readonly props: PropSpec[] = [];
  readonly chests: Spot[] = [];
  readonly loot: Spot[] = [];
  /** columns of wind, water falling off the edge of things, fire lying in the open, where things weigh less, and what stops a body but isn't seen */
  readonly lifts: Lift[] = [];
  readonly falls: Fall[] = [];
  readonly lava: Pool[] = [];
  /** great lamps, sweeping round */
  readonly beams: { x: number; y: number; z: number }[] = [];
  readonly flows: { x: number; y: number; z: number }[][] = [];
  readonly floaty: Pool[] = [];
  readonly blocks: number[][] = [];
  readonly roads: { x: number; z: number }[][] = [];
  readonly streams: Stream[] = [];
  /** water above the sea: its level by the metre, fifty to the metre (-32768: dry) */
  readonly wet = new Int16Array(N * N).fill(-32768);
  /** where a road goes over a stream: the middle, and the way the water runs */
  readonly fords: { /** how far from the road's middle its bank comes down to the water */ off: number; x: number; z: number; y: number; yaw: number; w: number }[] = [];
  private roadD: Float32Array | null = null;
  private cellUse = new Uint8Array(CELLS * CELLS);
  private pads: { x0: number; z0: number; x1: number; z1: number; y: number }[] = [];
  private r: Rng;
  /** smoke goes up from these */
  readonly smokes: Spot[] = [];
  /** every floor of every building: its cells by room letter, the stairs that leave it and the one that arrives */
  readonly rooms: Room[] = [];
  private now = '';
  /** the city's corner cell */
  private town = [-99, -99];
  /** flat roofs: the cells with nothing in the way; pitched ones: where they sit, for chimneys */
  private tops: { i: number; k: number; w: number; d: number; J: number; free: [number, number][]; kind: string }[] = [];
  private pitched: { i: number; k: number; w: number; d: number; J: number; kind: string }[] = [];
  private late: { p: Poi; t: string; a: number; b: number; tints: number[] }[] = [];

  readonly seed: number;

  constructor(seed = 7) {
    this.seed = seed;
    this.r = rng(seed * 7919 + 13);
    this.land();
    this.brooks();
    this.places();
    this.applyPads();
    this.skyfall();
    this.carve();
    this.roadD = null;
    this.paint();
    this.wild();
    this.spread();
    this.homes();
    this.lanes();
    this.services();
    this.doorsteps();
    this.dressUp();
  }

  // ------------------------------------------------------------------------------- the land
  /** how much of each strange country is here, 0..1 */
  lands(x: number, z: number): Partial<Record<Land, number>> {
    // (most of the island is nobody's country: which could be about is known for each sixteen metres)
    const near = LOTS[(((z + HALF) >> 4) + 1) * LW + ((x + HALF) >> 4) + 1];
    if (!near) return NOLAND;
    const o: Partial<Record<Land, number>> = {};
    for (const [k, lx, lz, a, b] of near) {
      const d = Math.hypot(x - lx, z - lz);
      if (d < b + 16) { const w = 1 - sstep(a, b, d + (noise(x / 21, z / 21, 80) - 0.5) * 30); if (w > 0) o[k] = w; }
    }
    return o;
  }
  private rawHeight(x: number, z: number): number {
    const th = Math.atan2(z, x), rr = Math.hypot(x, z), X = x / K, Z = z / K;
    const c = Math.cos(th), s = Math.sin(th);
    // (a longer shore has room for more bays and heads than the old one had)
    const coast = Math.min(609 * K, K * (579 + (noise(c * 1.6 + 5, s * 1.6 + 5, 3) - 0.5) * 52 + (noise(c * 5 + 9, s * 5 + 9, 4) - 0.5) * 34 + (noise(c * 9 + 3, s * 9 + 3, 6) - 0.5) * 16) + (fbm(x / 34, z / 34, 3, 5) - 0.5) * 18);
    const e = coast - rr; // metres inland
    if (e < -34) return lerp(-10.2, -9, sstep(0.42, 0.6, noise(c * 1.9 + 20, s * 1.9 + 20, 8) * 0.55 + (0.5 + 0.5 * (c * 0.55 - s * 0.85)) * 0.55)); // out at sea
    // the weather side (north and east) is cliff; the south and the west are beaches
    const cliff = sstep(0.42, 0.6, noise(c * 1.9 + 20, s * 1.9 + 20, 8) * 0.55 + (0.5 + 0.5 * (c * 0.55 - s * 0.85)) * 0.55);
    const roll = 5 + fbm(x / 170, z / 170, 4, 1) * 18 + (fbm(x / 46, z / 46, 3, 2) - 0.5) * 5;
    const beacon = Math.exp(-((X - 188) ** 2 + (Z + 210) ** 2) / (2 * 90 ** 2));
    const hill = beacon * (52 + ridge(x / 70, z / 70, 4, 6) * 40);
    const prior = Math.exp(-((X + 148) ** 2 + (Z + 300) ** 2) / (2 * 96 ** 2)) * 20;
    const west = Math.exp(-((X + 335) ** 2 + (Z - 12) ** 2) / (2 * 82 ** 2)) * 17;
    // the wider island's own high ground: a tor in the east
    const tor = Math.exp(-((X - 396) ** 2 + (Z - 96) ** 2) / (2 * 52 ** 2)) * (20 + ridge(x / 60, z / 60, 3, 17) * 16);
    let h = roll + hill + prior + west + tor;
    const L = this.lands(x, z);
    // a second white top behind Frostholm; long dunes; the fen, all but level with the sea; the hole the star made
    if (L.snow) h += L.snow * Math.exp(-((X - 278) ** 2 + (Z + 398) ** 2) / (2 * 58 ** 2)) * 30;
    if (L.desert) h = lerp(h, 7 + (1 - Math.abs(Math.sin(x * 0.045 + z * 0.02 + fbm(x / 60, z / 60, 2, 71) * 5))) * 6 + fbm(x / 80, z / 80, 2, 72) * 5, L.desert);
    if (L.ash) { const d = Math.hypot(x - -230, z - -120) + (noise(x / 9, z / 9, 74) - 0.5) * 5; h += 6 * Math.exp(-((d - 60) ** 2) / 130) - 15 * (1 - sstep(12, 56, d)); }
    // the fire hill: a long slope, a rim, and a floor for the lava to lie on
    if (L.burn) {
      const d = Math.hypot(x - 450, z - 190) + (noise(x / 26, z / 26, 75) - 0.5) * 9 * sstep(20, 60, Math.hypot(x - 450, z - 190)), t = clamp((d - 31) / 118);
      const cone = d < 31 ? lerp(56, 71, sstep(20, 31, d)) : 11 + 60 * (1 - t) ** 1.9 + (ridge(x / 34, z / 34, 3, 76) - 0.5) * 7 * Math.sin(t * Math.PI);
      h = lerp(h, cone, L.burn);
    }
    if (L.candy) h = lerp(h, 9 + Math.sin(x * 0.05) * Math.cos(z * 0.05) * 1.6, L.candy * 0.8);
    // Thornmere's tarn, and the flats it drains across
    const tarn = Math.exp(-((x - TARN[0]) ** 2 * 0.8 + (z - TARN[1]) ** 2) / (2 * 31 ** 2));
    h = lerp(h, -4.5, sstep(0.18, 0.72, tarn + (noise(x / 16, z / 16, 31) - 0.5) * 0.12));
    const beach = lerp(-9, h, sstep(-34, 74, e)) - (1 - sstep(30, 90, e)) * 1.2;
    const crag = e < 0 ? lerp(-9, -3, sstep(-26, 0, e)) : lerp(-3, h + 4, sstep(0, 9 + noise(x / 20, z / 20, 12) * 7, e));
    h = lerp(beach, crag, cliff);
    if (L.marsh) h = lerp(h, 0.25 + (fbm(x / 13, z / 13, 3, 73) - 0.5) * 5, L.marsh * sstep(6, 40, e));
    // terraces in the chalk where it is steep and high
    if (h > 24) {
      const st = 6.5, q = h / st, f = q - Math.floor(q);
      h = lerp(h, (Math.floor(q) + sstep(0.35, 0.95, f)) * st, 0.45 * sstep(24, 34, h));
    }
    return h;
  }

  private land() {
    const step = 2, n = SIZE / step + 1;
    const t = new Float32Array(n * n);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) t[b * n + a] = this.rawHeight(a * step - HALF, b * step - HALF);
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const a = Math.min(n - 2, x >> 1), b = Math.min(n - 2, z >> 1), fx = x / 2 - a, fz = z / 2 - b;
        const v = lerp(lerp(t[b * n + a], t[b * n + a + 1], fx), lerp(t[(b + 1) * n + a], t[(b + 1) * n + a + 1], fx), fz);
        this.h[z * N + x] = v;
      }
    // the places stand on easier ground
    for (const p of POIS) {
      if (p.kind === 'star' || p.kind === 'forge') continue;
      const m = this.heightAt(p.x, p.z), R = p.r * 1.5;
      const want = p.kind === 'marsh' ? 0.7 : p.kind === 'cargo' ? Math.max(3.4, Math.min(m, 5)) : p.id === 'quay' ? 6.5 : Math.max(4.2, m);
      this.each(p.x - R, p.z - R, p.x + R, p.z + R, (x, z, i) => {
        const d = Math.hypot(x - p.x, z - p.z);
        const w = (1 - sstep(p.r * 0.72, R, d)) * (this.h[i] < -1 ? 0 : 1);
        const soft = p.kind === 'marsh' ? this.h[i] : want + (this.h[i] - want) * 0.22;
        this.h[i] = lerp(this.h[i], soft, w);
      });
    }
    // roads: a wandering line, smoothed along its length, cut into the hillside
    const by = new Map(POIS.map((p) => [p.id, p]));
    for (const [a, b] of ROADS) {
      const gate = (p: Poi, q: Poi) => { const g = GATES[p.kind]; if (!g) return p; const [cx, cz] = snap(p, ...SPAN[p.kind]), [x, z] = g.map(([dx, dz]) => [cx + dx, cz + dz]).sort((m, n) => Math.hypot(m[0] - q.x, m[1] - q.z) - Math.hypot(n[0] - q.x, n[1] - q.z))[0]; return { ...p, x, z }; };
      const P0 = by.get(a)!, P1 = by.get(b)!, A = gate(P0, P1), B = gate(P1, P0);
      const L = Math.hypot(B.x - A.x, B.z - A.z), n2 = Math.ceil(L / 3), nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L;
      const pts: { x: number; z: number; y: number }[] = [];
      for (let i = 0; i <= n2; i++) {
        const u = i / n2, w = Math.sin(u * Math.PI) * ((noise(u * 2.4, A.x + B.z, 40) - 0.5) * 70);
        let x = lerp(A.x, B.x, u) + nx * w, z = lerp(A.z, B.z, u) + nz * w;
        // round the tarn, not through it
        const dx = x - TARN[0], dz = z - TARN[1], d = Math.hypot(dx, dz);
        if (d < 60 && d > 0.1) {
          x = TARN[0] + (dx / d) * 60;
          z = TARN[1] + (dz / d) * 60;
        }
        pts.push({ x, z, y: Math.max(2.2, this.heightAt(x, z)) });
      }
      for (let k = 0; k < 14; k++) for (let i = 1; i < pts.length - 1; i++) pts[i].y = (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4;
      for (const [P, end] of [[A, 0], [B, 1]] as [Poi, number][]) {
        const keep = P.kind === 'forge' ? 122 : P.kind === 'star' ? 74 : 0;
        while (keep && pts.length > 12 && Math.hypot(pts[end ? pts.length - 1 : 0].x - P.x, pts[end ? pts.length - 1 : 0].z - P.z) < keep) end ? pts.pop() : pts.shift();
      }
      this.roads.push(pts);
    }
    const acc = new Float32Array(N * N), wt = new Float32Array(N * N);
    for (const pts of this.roads as { x: number; z: number; y: number }[][])
      for (let q = 0; q < pts.length - 1; q++)
        for (let f = 0; f < 3; f++) {
          const u = f / 3, px = lerp(pts[q].x, pts[q + 1].x, u), pz = lerp(pts[q].z, pts[q + 1].z, u), py = lerp(pts[q].y, pts[q + 1].y, u);
          this.each(px - 8, pz - 8, px + 8, pz + 8, (x, z, i) => {
            const w = 1 - sstep(2.2, 8, Math.hypot(x - px, z - pz));
            if (w > wt[i]) {
              wt[i] = w;
              acc[i] = py;
            }
          });
        }
    for (let i = 0; i < N * N; i++) if (wt[i] > 0) this.h[i] = lerp(this.h[i], acc[i], wt[i]);
  }

  /**
   * What every house wears. Nothing here changes where anything stands or can be walked: each wall is told which of the kit's parts
   * to put on (one scheme to a house, with the odd bay window or balcony), and corners, drains, signs, dormers and finials are hung on it.
   * Dice come from the house's own number, not the island's, so the layout is what it was.
   */
  private dressUp() {
    const dice = (...n: number[]) => { let h = 2166136261; for (const v of n) h = Math.imul(h ^ (v | 0), 16777619), (h ^= h >>> 13); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
    const at = new Map<string, PieceSpec>(), OUT = new Set(['solid', 'window', 'door', 'arch', 'shop']);
    for (const p of this.pieces) { const q = (p.kind === 'wall' ? `w${p.rot & 1}` : p.kind === 'floor' ? 'f' : 'r') + `,${p.i},${p.j},${p.k}`; if (!at.has(q)) at.set(q, p); }
    const COR: Record<string, string> = { plaster: 'm_corp', brick: 'm_corb', stone: 'm_corp', planks: 'm_cor', ribs: 'cor_steel', log: 'cor_log', raft: 'cor_log', adobe: 'cor_adobe', fort: 'cor_fort', panel: 'cor_panel', glass: 'cor_panel', court: 'cor_court' };
    const nodes = new Map<string, { x: number; z: number; j: number; rot: number; p: PieceSpec; on: string }[]>(), shops = new Set<number>(), piped = new Map<number, string>();
    for (const p of this.pieces) if (p.v === 'shop') shops.add(p.b ?? 0);
    // from a wall's own space (x along it, z out of it) to the ground
    const spot = (p: PieceSpec, x: number, z: number): [number, number, number] => { const X = X2(p.i), Z = X2(p.k), s = p.side === 1; return p.rot & 1 ? (s ? [X + z, Z + G - x, Math.PI / 2] : [X - z, Z + x, -Math.PI / 2]) : s ? [X + G - x, Z - z, Math.PI] : [X + x, Z + z, 0]; };
    for (const p of this.pieces) {
      const b = p.b ?? 0;
      if (p.kind === 'ramp' && (p.v === 'eave' || p.v === 'roof')) {
        const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][p.rot], up = at.get(`r,${p.i + dx},${p.j + 1},${p.k + dz}`), q = `r,${p.i},${p.j},${p.k}`, top = !up || up.kind !== 'ramp', snow = p.tint >= 0xe6eef6;
        p.alt = (top ? 1 : 0) + (snow ? 2 : 0);
        const cx = X2(p.i) + 2, cz = X2(p.k) + 2, a = (p.rot * Math.PI) / 2, on = (x: number, z: number): [number, number] => [cx + x * Math.cos(a) + z * Math.sin(a), cz - x * Math.sin(a) + z * Math.cos(a)];
        const end = [[-dz, -dx], [dz, dx]].map(([x, z]) => at.get(`r,${p.i + x},${p.j},${p.k + z}`)?.rot !== p.rot);
        const mid = !end[0] && !end[1];
        if (p.v === 'eave' && !snow && p.skin !== 'thatch' && (mid ? dice(b, p.i, p.k) < 0.34 : end[0] !== end[1] && dice(b, p.i, p.k) < 0.12) && !this.props.some((c) => c.on === q)) { const [x, z] = on(0, -0.9); this.put2('dormer', x, p.j * H + (1.1 / G) * H + 0.12, z, a, p.tint, q); }
        else if (top && mid && p.rot < 2 && p.skin === 'ribs' && dice(b, 9) < 0.5 && !piped.has(-b - 1)) { piped.set(-b - 1, q); this.put2('cupola', cx + dx * 2, (p.j + 1) * H + 0.05, cz + dz * 2, 0, 0xf3ead8, q); }
        continue;
      }
      if (p.kind !== 'wall' || p.side === 2) continue;
      if (p.v === 'gableL' || p.v === 'gableR') { p.alt = 0; continue; }
      if (!OUT.has(p.v)) continue;
      const w = `w${p.rot & 1}`, on = `${w},${p.i},${p.j},${p.k}`, ground = !at.has(`${w},${p.i},${p.j - 1},${p.k}`) && at.has(`f,${p.i - (p.rot & 1 && p.side === 1 ? 1 : 0)},${p.j},${p.k - (!(p.rot & 1) && p.side === 0 ? 1 : 0)}`);
      const [ox, oz] = spot(p, 2, 1.5), porch = at.has(`f,${Math.floor((ox + HALF) / G)},${p.j},${Math.floor((oz + HALF) / G)}`), accent = Math.floor(dice(b, 1) * 3), d = dice(b, p.i, p.j, p.k, p.rot & 1), clear = !porch;
      let s = 0;
      if (p.v === 'window') {
        const works = p.skin === 'brick' && p.tint !== 0xd9cdb8 && [0xb9694f, 0xa85c49, 0xc67b58].includes(p.tint);
        s = works && dice(b, 2) < 0.7 ? 6 : [0, 1, 4, ground ? 5 : 0, 0][Math.floor(dice(b, 3) * 5)];
        if (!clear) s = s === 6 ? 6 : 4;
        else if (!ground && s !== 6) s = d < 0.16 ? 3 : d < 0.34 ? 2 : s;
        if (p.skin === 'panel' || p.skin === 'glass') s = !ground && clear ? (d < 0.4 ? 1 : 0) : clear && d < 0.4 ? 2 : 0;
      } else if (p.v === 'solid') s = !clear ? Math.floor(dice(b, 4) * 3) : ground && d < 0.45 ? [3, 4, 5, 6][Math.floor(d * 8.8)] : Math.floor(dice(b, 4, d < 0.75 ? 0 : p.i) * 3);
      else if (p.v === 'door') s = porch ? 1 : Math.floor(dice(b, 7) * 3);
      if (['log', 'raft', 'adobe', 'fort', 'panel', 'glass', 'ribs'].includes(p.skin) && p.v === 'solid') s = p.skin === 'fort' ? +(d < 0.35) : p.skin === 'panel' ? +(d < 0.4) : Math.floor(d * 3);
      if (p.v === 'shop') s = Math.floor(dice(b, p.rot & 1, p.side ?? 0) * 4);
      // (only what shows: a wall with nothing painted on it has no accent, and only some sorts have a plinth. Every difference is a draw call)
      const painted = p.v === 'shop' || p.v === 'door' || (p.v === 'window' && s !== 6), house = ['plaster', 'brick', 'stone', 'planks'].includes(p.skin), plinth = (house && p.v !== 'shop') || p.skin === 'ribs' || ((p.skin === 'log' || p.skin === 'raft' || p.skin === 'panel') && p.v === 'solid');
      if ((p.skin === 'court' || p.skin === 'glass') && p.v === 'solid') s = 0;
      p.alt = s + (painted && (house || p.skin === 'log' || p.v === 'shop') ? accent * 8 : 0) + (ground && plinth ? 32 : 0);
      for (const e of [0, 1]) { const x = X2(p.i) + (p.rot & 1 ? 0 : e * G), z = X2(p.k) + (p.rot & 1 ? e * G : 0), n = `${x},${p.j},${z}`; (nodes.get(n) ?? nodes.set(n, []).get(n)!).push({ x, z, j: p.j, rot: p.rot & 1, p, on }); }
    }
    for (const l of nodes.values()) {
      const a = l.find((q) => q.rot === 0), c = l.find((q) => q.rot === 1);
      if (!a || !c || a.p.b !== c.p.b) continue;
      const t = COR[a.p.skin];
      if (t) this.put2(t, a.x, a.j * H, a.z, 0, a.p.tint, a.on);
      // rain comes down one corner of each house, the same corner all the way
      const b = a.p.b ?? 0, n = `${a.x},${a.z}`;
      if (['plaster', 'brick', 'stone', 'planks', 'ribs'].includes(a.p.skin) && (piped.get(b) ?? n) === n) { piped.set(b, n); const e = a.p.i * G - HALF === a.x, x = a.p.side === 1 ? (e ? 3.62 : 0.38) : e ? 0.38 : 3.62, [u, v, yaw] = spot(a.p, x, 0.06); if (a.p.v !== 'shop') this.put2('m_drain', u, a.j * H, v, yaw, 0xffffff, a.on); }
    }
  }
  /** nothing that stops a body is left standing on a doorstep, inside or out */
  private doorsteps() {
    const at: [number, number, number][] = [];
    for (const q of this.pieces) if (q.kind === 'wall' && (q.v === 'door' || q.v === 'arch' || q.v === 'shop')) {
      const x = q.i * G - HALF + (q.rot ? 0 : 2), z = q.k * G - HALF + (q.rot ? 2 : 0);
      for (const d of [-1.9, -1, 1, 1.9]) at.push([x + (q.rot ? d : 0), q.j * H, z + (q.rot ? 0 : d)]);
    }
    const grid = new Map<number, [number, number, number][]>(), key = (x: number, z: number) => Math.floor(x / 4) * 4096 + Math.floor(z / 4);
    for (const p of at) (grid.get(key(p[0], p[2])) ?? grid.set(key(p[0], p[2]), []).get(key(p[0], p[2]))!).push(p);
    const TREE = new Set(['oak', 'pine', 'birch', 'cherry', 'palm', 'mangrove']);
    for (let n = this.props.length - 1; n >= 0; n--) {
      const p = this.props[n], def = PROPS[p.t];
      // (homes() has seen to what stands indoors: every door kept clear, and the whole floor walked)
      if (p.on?.startsWith('f,') || (!TREE.has(p.t) && (!def || !def.col.length || def.r > 2.7 || def.hp > 1e6))) continue;
      const reach = TREE.has(p.t) ? 1.1 : 0.55 + Math.min(1.1, Math.max(...def.col.map((c) => Math.max(Math.abs(c[1]) + c[4], Math.abs(c[3]) + (c[6] ?? c[4])))) * p.s);
      let hit = false;
      for (let a = -4; a <= 4 && !hit; a += 4) for (let b = -4; b <= 4 && !hit; b += 4) for (const d of grid.get(key(p.x + a, p.z + b)) ?? []) if (Math.abs(d[1] - p.y) < 1.6 && Math.hypot(d[0] - p.x, d[2] - p.z) < reach) { hit = true; break; }
      if (hit) this.props.splice(n, 1);
    }
  }
  /** the level of running water here, or -99 */
  waterAt(x: number, z: number): number {
    const v = this.wet[clamp(Math.round(z + HALF), 0, N - 1) * N + clamp(Math.round(x + HALF), 0, N - 1)];
    return v === -32768 ? -99 : v / 50;
  }
  /** within a few strides of a stream's bank (but not in it) */
  private nearWater(x: number, z: number): boolean {
    if (this.waterAt(x, z) > -90) return false;
    for (const [a, b] of [[5, 0], [-5, 0], [0, 5], [0, -5], [3.5, 3.5], [-3.5, 3.5], [3.5, -3.5], [-3.5, -3.5]]) if (this.waterAt(x + a, z + b) > -90) return true;
    return false;
  }
  /** lay the streams out: each wanders between its marks, and falls all the way, never rising */
  private brooks() {
    // how far every bit of ground is from a road, so the water can go under
    const rd = (this.roadD = new Float32Array(N * N).fill(99));
    for (const l of this.roads) for (let q = 0; q < l.length - 1; q++) for (let f = 0; f < 3; f++) {
      const px = lerp(l[q].x, l[q + 1].x, f / 3), pz = lerp(l[q].z, l[q + 1].z, f / 3);
      this.each(px - 7, pz - 7, px + 7, pz + 7, (x, z, i) => { const d = Math.hypot(x - px, z - pz); if (d < rd[i]) rd[i] = d; });
    }
    BROOKS.forEach((B, bn) => {
      let best: Stream['pts'] | null = null, cost = 1e18;
      for (let v = 0; v < (B.sea ? 1 : 10); v++) {
        // a smooth line through the marks, then a meander laid across it
        const V = B.via, line: [number, number][] = [];
        for (let n = 0; n < V.length - 1; n++) {
          const p0 = V[Math.max(0, n - 1)], p1 = V[n], p2 = V[n + 1], p3 = V[Math.min(V.length - 1, n + 2)], L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
          for (let t = 0; t < 1; t += 1 / Math.ceil(L)) { const a = t * t, b = a * t; line.push([0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * a + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * b), 0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * a + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * b)]); }
        }
        line.push(V[V.length - 1]);
        const pts: Stream['pts'] = [];
        let s = 0, last = line[0];
        for (let n = 0; n < line.length; n++) {
          const [x, z] = line[n];
          s += Math.hypot(x - last[0], z - last[1]);
          last = line[n];
          if (pts.length * 2 > s) continue;
          const a = line[Math.max(0, n - 3)], b = line[Math.min(line.length - 1, n + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ends = sstep(0, 26, s) * (B.sea ? 1 : 1), off = ends * (Math.sin(s / 21 + v * 2.1 + bn) * (B.sea ? 7 : 4) + (noise(s / 46, v * 9.7 + bn * 3.3, 90) - 0.5) * (B.sea ? 30 : 34));
          pts.push({ x: x - ((b[1] - a[1]) / l) * off, z: z + ((b[0] - a[0]) / l) * off, y: 0, w: 0 });
        }
        // the ground along it, smoothed; the water keeps below that and only ever goes down
        const g = pts.map((p) => this.heightAt(p.x, p.z)), sm = g.map((_, n) => { let t = 0, c = 0; for (let k = -5; k <= 5; k++) if (g[n + k] !== undefined) (t += g[n + k]), c++; return t / c; });
        let lv = sm[0] - 0.45, c = 0, end = pts.length;
        for (let n = 0; n < pts.length; n++) {
          lv = B.sea ? 0 : Math.min(lv - 0.008, sm[n] - 0.45);
          if (!B.sea && (lv < 0.03 || sm[n] < 0.5)) { end = n; break; }
          pts[n].y = lv;
          pts[n].w = lerp(B.w[0], B.w[1], sstep(0, 1, n / pts.length));
          c += Math.max(0, sm[n] - lv - 1.2) ** 2;
        }
        if (B.sea) { const out = pts.findIndex((p, n) => n > 20 && this.heightAt(p.x, p.z) < -2.5); if (out > 0) end = out; }
        pts.length = end;
        // (a stream that gives out in sight of its spring isn't one)
        if (pts.length > 30 && c - pts.length * 0.5 < cost) (cost = c - pts.length * 0.5), (best = pts);
      }
      if (best) this.streams.push({ name: B.name, sea: !!B.sea, pts: best });
    });
    this.carve();
    // nothing is built in the water, and where a road goes over, it goes over on stone
    for (const S of this.streams) {
      let lastF = -99;
      S.pts.forEach((p, n) => {
        const q = Math.ceil((p.w + 1.5) / G);
        const i = Math.floor((p.x + HALF) / G), k = Math.floor((p.z + HALF) / G);
        for (let b = k - q; b <= k + q; b++) for (let a = i - q; a <= i + q; a++) if (a >= 0 && b >= 0 && a < CELLS && b < CELLS && Math.hypot(a * G - HALF + 2 - p.x, b * G - HALF + 2 - p.z) < p.w + 3.4) this.cellUse[b * CELLS + a] = 1;
        const d = rd[clamp(Math.round(p.z + HALF), 0, N - 1) * N + clamp(Math.round(p.x + HALF), 0, N - 1)];
        if (d < 1.4 && n - lastF > 8 && n > 2 && n < S.pts.length - 3) { lastF = n; const a = S.pts[n - 2], b = S.pts[n + 2]; this.fords.push({ off: Math.max(4.6, 3 + clamp((this.heightAt(p.x, p.z) - p.y) * 1.7, 3.2, 26) * 0.72 - 0.7), x: p.x, z: p.z, y: p.y, yaw: Math.atan2(b.x - a.x, b.z - a.z), w: p.w }); }
      });
    }
  }
  /** cut the beds (again, after anything that levels ground): a bed below the water, banks that rise from it, and a lip where the land falls away */
  private carve() {
    const rd = this.roadD!, D = new Float32Array(N * N).fill(99), LV = new Float32Array(N * N), W = new Float32Array(N * N), SEA = new Uint8Array(N * N);
    // (over deep water a road rides on a bank, and the bank is wide: measure from the road further out there)
    for (const S of this.streams) if (S.sea) for (const l of this.roads) for (const q of l) if (S.pts.some((p) => Math.abs(p.x - q.x) < 12 && Math.abs(p.z - q.z) < 12))
      this.each(q.x - 30, q.z - 30, q.x + 30, q.z + 30, (x, z, i) => { const d = Math.max(0, Math.hypot(x - q.x, z - q.z) - 0.4); if (d < rd[i]) rd[i] = d; });
    for (const S of this.streams) for (const p of S.pts) {
      const R = p.w + (S.sea ? 46 : 24);
      this.each(p.x - R, p.z - R, p.x + R, p.z + R, (x, z, i) => { const d = Math.hypot(x - p.x, z - p.z); if (d < D[i] && d < R) (D[i] = d), (LV[i] = p.y), (W[i] = p.w), (SEA[i] = S.sea ? 1 : 0); });
    }
    for (let i = 0; i < N * N; i++) {
      const d = D[i];
      if (d > 90) continue;
      const L = LV[i], w = W[i], sea = SEA[i], h0 = this.h[i], dep = sea ? 1.7 : 0.6, under = sstep(3.0, 3 + clamp((h0 - L) * 1.7, 3.2, 26), rd[i]);
      let h = h0;
      if (d < w) {
        const bed = L - dep * (1 - sstep(w * 0.4, w, d));
        h = sea ? Math.min(h, bed) : bed;
      } else {
        // (the bank steepens as it goes, so it always climbs out to the land it was cut from: a valley side, never a step with a torn edge)
        const o = d - w, k = Math.max(0, o - (sea ? 14 : 7));
        h = Math.min(h, L + (sea ? 0.25 : 0.2) + o * (sea ? 0.5 : 0.62) + k * k * (sea ? 0.045 : 0.09));
        if (!sea && d < w + 1.8) h = Math.max(h, L + 0.2);
      }
      this.h[i] = lerp(h0, h, under);
      if (!sea && under > 0.5 && d < w + 0.4) this.wet[i] = Math.round(L * 50);
    }
  }

  private each(x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number, i: number) => void) {
    const a = Math.max(0, Math.floor(x0 + HALF)), b = Math.min(N - 1, Math.ceil(x1 + HALF)), c = Math.max(0, Math.floor(z0 + HALF)), d = Math.min(N - 1, Math.ceil(z1 + HALF));
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) f(x - HALF, z - HALF, z * N + x);
  }

  heightAt(x: number, z: number): number {
    const u = clamp(x + HALF, 0, SIZE - 0.001), v = clamp(z + HALF, 0, SIZE - 0.001);
    const a = Math.floor(u), b = Math.floor(v), fx = u - a, fz = v - b, i = b * N + a, h = this.h;
    // (the same two triangles the ground is drawn with)
    return fx + fz < 1 ? h[i] + (h[i + 1] - h[i]) * fx + (h[i + N] - h[i]) * fz : h[i + N + 1] + (h[i + N] - h[i + N + 1]) * (1 - fx) + (h[i + 1] - h[i + N + 1]) * (1 - fz);
  }
  slopeAt(x: number, z: number): number {
    const dx = this.heightAt(x + 1, z) - this.heightAt(x - 1, z), dz = this.heightAt(x, z + 1) - this.heightAt(x, z - 1);
    return Math.hypot(dx, dz) / 2;
  }
  splatAt(x: number, z: number, c: number): number {
    const a = clamp(Math.floor(x + HALF), 0, SIZE - 1), b = clamp(Math.floor(z + HALF), 0, SIZE - 1);
    return this.splat[(b * SIZE + a) * 4 + c] / 255;
  }
  cellFree(x: number, z: number, pad = 0): boolean {
    const i = Math.floor((x + HALF) / G), k = Math.floor((z + HALF) / G);
    for (let b = k - pad; b <= k + pad; b++) for (let a = i - pad; a <= i + pad; a++) if (this.cellUse[clamp(b, 0, CELLS - 1) * CELLS + clamp(a, 0, CELLS - 1)]) return false;
    return true;
  }

  // ------------------------------------------------------------------------------- buildings
  private bid = 0;
  put(kind: PieceKind, i: number, j: number, k: number, rot: number, skin: string, v: string, tint: number, side = 0) {
    this.pieces.push({ kind, i, j, k, rot, skin, v, tint, side, b: this.bid });
  }

  /** find room for a w×d footprint near a place's middle; marks it used */
  private room(p: Poi, w: number, d: number, gap = 1, rmin = 0, rmax = p.r): { i: number; k: number; j: number } | null {
    const r = this.r;
    for (let t = 0; t < 90; t++) {
      const a = r() * Math.PI * 2, q = lerp(rmin, rmax, Math.sqrt(r()) * (0.35 + 0.65 * Math.min(1, t / 50)));
      const i = Math.round((p.x + Math.cos(a) * q + HALF) / G - w / 2), k = Math.round((p.z + Math.sin(a) * q + HALF) / G - d / 2);
      if (!this.fits(i, k, w, d, gap)) continue;
      return this.claim(i, k, w, d);
    }
    return null;
  }
  fits(i: number, k: number, w: number, d: number, gap: number): boolean {
    let lo = 1e9, hi = -1e9;
    for (let b = k - gap; b < k + d + gap; b++)
      for (let a = i - gap; a < i + w + gap; a++) {
        if (a < 2 || b < 2 || a >= CELLS - 2 || b >= CELLS - 2 || this.cellUse[b * CELLS + a]) return false;
        const h = this.heightAt(a * G - HALF + 2, b * G - HALF + 2);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
    return lo > 1.6 && hi - lo < 5;
  }
  private claim(i: number, k: number, w: number, d: number): { i: number; k: number; j: number } {
    let s = 0;
    for (let b = k; b < k + d; b++) for (let a = i; a < i + w; a++) (this.cellUse[b * CELLS + a] = 1), (s += this.heightAt(a * G - HALF + 2, b * G - HALF + 2));
    const j = Math.max(1, Math.round(s / (w * d) / H));
    this.pads.push({ x0: i * G - HALF, z0: k * G - HALF, x1: (i + w) * G - HALF, z1: (k + d) * G - HALF, y: j * H - 0.06 });
    return { i, k, j };
  }

  /** raise a building from a drawn plan (plans.ts), turned to face the street and sometimes mirrored */
  house(at: { i: number; k: number; j: number }, w: number, d: number, floors: number, st: Style, opt: { shop?: boolean; flat?: boolean; open?: boolean; face?: number; /** a flat top nobody goes up to */ lid?: boolean } = {}) {
    const r = this.r, { i, k, j } = at, face = opt.face ?? Math.floor(r() * 4), turned = face > 1, pw = turned ? d : w, pd = turned ? w : d, size = `${pw}x${pd}`;
    const tall = floors > 1 || !!opt.flat;
    this.bid++;
    let plan: Plan;
    if (opt.open) {
      plan = barn(pw, pd, floors > 1 || !!opt.flat);
      floors = plan.floors.length;
      if (opt.flat) plan.floors[floors - 1].up = floors > 1 ? [0, pd - 1, 'back', 0] : [pw - 1, 1, 'back', 0];
    } else {
      const L = [...(opt.shop && SHOPS[size] ? SHOPS[size] : tall ? HOUSES[size] ?? [] : COTTAGES[size] ?? []), ...(tall && !HOUSES[size]?.length ? SHOPS[size] ?? [] : [])];
      // (a plan is used as drawn, or stacked higher if its last floor has a stair going on up)
      const fit = L.filter((q) => { const n = q.floors.length, up = q.floors[Math.min(floors, n) - 1].up; return (floors === 1 && !opt.flat) || (floors <= n ? (opt.flat ? !!up : true) : q.floors[n - 1].up?.[2] === 'back' && (!opt.flat || !!up)) && (floors >= n || !!q.floors[floors - 1]); });
      // (a size nobody drew a plan for is raised as an open hall rather than not at all)
      const any = fit.length ? fit : [...((tall ? HOUSES : COTTAGES)[size] ?? []), ...((tall ? COTTAGES : HOUSES)[size] ?? []), ...(SHOPS[size] ?? [])];
      plan = any.length ? pick(r, any) : barn(pw, pd, tall);
      if (!any.length) floors = plan.floors.length;
    }
    const flip = r() < 0.5, n = plan.floors.length, fl = (f: number): Floor => plan.floors[Math.min(f, n - 1)];
    // a plan's cell or direction, on the ground
    const C = (c: number, q: number): [number, number] => { const u = flip ? pw - 1 - c : c; return face === 0 ? [i + u, k + q] : face === 1 ? [i + w - 1 - u, k + d - 1 - q] : face === 2 ? [i + q, k + d - 1 - u] : [i + w - 1 - q, k + u]; };
    const V = (x: number, z: number): [number, number] => { const [a, b] = C(0, 0), [c, e] = C(x ? (x > 0 ? 1 : -1) : 0, z ? (z > 0 ? 1 : -1) : 0); return [c - a, e - b]; };
    const tint = pick(r, st.tints), rt = pick(r, st.roofTints), up = pick(r, st.walls), base = st.base && r() < 0.75 ? st.base : up, odd = Math.floor(r() * 2);
    const at2 = (f: number, c: number, q: number) => (c < 0 || q < 0 || c >= pw || q >= pd ? '.' : fl(f).g[q][c]), inn = (l: string) => l !== '.' && l !== 'P';
    const wall = (f: number, c: number, q: number, dx: number, dz: number, skin: string, v: string, t: number, inside: boolean) => {
      const [a, b] = C(c, q), [vx, vz] = V(dx, dz);
      // (which way is out: the far side of this edge from the cell it was asked for)
      if (vz) this.put('wall', a, j + f, b + (vz > 0 ? 1 : 0), 0, skin, v, t, inside ? 2 : vz > 0 ? 0 : 1);
      else this.put('wall', a + (vx > 0 ? 1 : 0), j + f, b, 1, skin, v, t, inside ? 2 : vx > 0 ? 1 : 0);
    };
    const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]], step = (u: Up) => DIR[u[3]];
    const stairs = (f: number) => { const u = fl(f).up; return u && (f < floors - 1 || opt.flat) ? u : null; };
    const exit = (u: Up): [number, number] => { const [x, z] = step(u); return u[2] === 'back' ? [u[0] - x, u[1] - z] : [u[0] + x, u[1] + z]; };
    for (let f = 0; f < floors; f++) {
      const F = fl(f), skin = f === 0 ? base : up, t = f === 0 && base === st.base && base !== up ? 0xd9cdb8 : tint, S = stairs(f), from = f ? stairs(f - 1) : null;
      const links = F.link.split(' ').filter(Boolean), link = (a: string, b: string) => links.find((q) => (q[0] === a && q[2] === b) || (q[0] === b && q[2] === a))?.[1] ?? '';
      const cells: Room['cells'] = [];
      for (let q = 0; q < pd; q++) for (let c = 0; c < pw; c++) {
        const l = at2(f, c, q), hole = !!from && from[0] === c && from[1] === q, [a, b] = C(c, q);
        if (l === '.' || l === '*') continue;
        const wet = l === 'K' || l === 'T' || l === 'V' || l === 'U' || l === 'Y';
        if (!hole) this.put('floor', a, j + f, b, 0, f === 0 && st.floor !== 'planks' ? st.floor : l === 'G' || wet ? 'stone' : 'planks', 'solid', l === 'G' ? 0xcfc6b4 : wet ? 0xe9e2d2 : l === 'P' ? 0xb9a78a : 0xc79a66);
        cells.push({ a, b, l, hole, up: !!S && S[0] === c && S[1] === q });
      }
      // inner walls: between two rooms, one door where they're linked, nowhere near a stair's side
      const seams = new Map<string, [number, number, number, number, boolean][]>();
      const onStair = (c: number, q: number) => (!!S && S[0] === c && S[1] === q) || (!!from && from[0] === c && from[1] === q);
      for (let q = 0; q < pd; q++) for (let c = 0; c < pw; c++) for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const l = at2(f, c, q), m = at2(f, c + dx, q + dz);
        if (l === '.' || m === '.' || (l === 'P') !== (m === 'P') && (l === '*' || m === '*')) continue;
        const holeA = !!from && from[0] === c && from[1] === q, holeB = !!from && from[0] === c + dx && from[1] === q + dz;
        if (holeA || holeB) {
          // round a stairwell: open where you step off (or on again), a wall or a rail everywhere else
          const [ex, ez] = exit(from!), ox = holeA ? c + dx : c, oz = holeA ? q + dz : q, o = holeA ? m : l, h = holeA ? l : m, [sx, sz] = step(from!);
          if (o === '*') continue;
          if (ox === ex && oz === ez) {
            if (from![2] === 'back' && !S) { const side = this.lateral(V(sx, sz), from![4] ?? 0), [vx, vz] = V(dx, dz); wall(f, c, q, dx, dz, 'planks', (vz ? side[0] : side[1]) > 0 ? 'railR' : 'railL', 0xb98653, true); void vx; }
            continue;
          }
          if (o !== h) { wall(f, c, q, dx, dz, 'plaster', 'solid', 0xe9dcc3, true); continue; }
          // (the next flight's foot, where stairs go straight on up through the same well)
          if (S && S[2] === 'straight' && ox === S[0] - step(S)[0] && oz === S[1] - step(S)[1]) continue;
          wall(f, c, q, dx, dz, 'planks', 'rail', 0xb98653, true);
          continue;
        }
        if (l === m) continue;
        if (l === '*' || m === '*') { wall(f, c, q, dx, dz, 'planks', 'rail', 0xb98653, true); continue; }
        const key = l < m ? l + m : m + l;
        (seams.get(key) ?? seams.set(key, []).get(key)!).push([c, q, dx, dz, onStair(c, q) || onStair(c + dx, q + dz)]);
      }
      const doors = new Set<string>();
      for (const [key, list] of seams) {
        const how = link(key[0], key[1]), good = list.filter((e) => !e[4]), out = key.includes('P');
        const door = how === '-' ? good[Math.floor(good.length / 2)] : null;
        for (const e of list) {
          const [c, q, dx, dz, stairside] = e;
          if (how === '=' && !stairside) continue;
          if (e === door) doors.add(`${c},${q}`), doors.add(`${c + dx},${q + dz}`);
          const v = e === door ? 'door' : out && !stairside ? 'window' : 'solid';
          if (out) { const flipIt = at2(f, c, q) === 'P'; wall(f, flipIt ? c + dx : c, flipIt ? q + dz : q, flipIt ? -dx : dx, flipIt ? -dz : dz, up, v, tint, false); }
          else wall(f, c, q, dx, dz, 'plaster', v, 0xe9dcc3, true);
        }
      }
      // outer walls: windows line up from floor to floor, the front has the most
      for (let q = 0; q < pd; q++) for (let c = 0; c < pw; c++) for (const [dx, dz, name] of [[0, -1, 'N'], [0, 1, 'S'], [-1, 0, 'W'], [1, 0, 'E']] as [number, number, 'N' | 'S' | 'W' | 'E'][]) {
        if (at2(f, c + dx, q + dz) !== '.') continue;
        const l = at2(f, c, q);
        if (l === '.') continue;
        if (l === 'P') { wall(f, c, q, dx, dz, up, 'half', tint, false); continue; }
        const way = f === 0 ? plan.ways.find((e) => e[0] === c && e[1] === q && e[2] === name) : undefined, along = dx ? q : c, win = st.win ?? 0.62;
        let v = 'solid';
        if (way) (v = way[3] ?? 'door'), doors.add(`${c},${q}`);
        else if (f === 0 && (l === 'W' || l === 'M' || l === 'I') && name === 'N') v = 'shop';
        else if (onStair(c, q) || l === 'T' || l === 'V' || l === 'U') v = l === 'V' && win > 0.8 ? 'window' : 'solid';
        else if (name === 'N' ? win > 0.3 || along % 2 === odd : win > 0.8 || (along + (dx ? 1 : 0)) % 2 === odd) v = 'window';
        wall(f, c, q, dx, dz, skin, v, t, false);
      }
      // the stairs
      if (S) {
        const [a, b] = C(S[0], S[1]), [sx, sz] = step(S), [vx, vz] = V(sx, sz);
        if (S[2] === 'straight') this.put('ramp', a, j + f, b, vz > 0 ? 0 : vx > 0 ? 1 : vz < 0 ? 2 : 3, 'planks', 'stair', 0xb98653);
        else {
          const [lx, lz] = this.lateral([vx, vz], S[4] ?? 0), at4 = (far: boolean, first: boolean) => { const x = vx ? (vx > 0) === far : (lx > 0) === first, z = vz ? (vz > 0) === far : (lz > 0) === first; return (z ? 2 : 0) + (x ? 1 : 0); };
          this.put('ramp', a, j + f, b, 0, 'planks', `s${at4(false, true)}${at4(true, true)}${at4(true, false)}${at4(false, false)}`, 0xb98653);
        }
      }
      const keep = new Set<string>(doors), mark = (c: number, q: number) => keep.add(`${c},${q}`);
      for (const u of [S, from]) if (u) { mark(u[0], u[1]); const [x, z] = step(u); mark(u[0] - x, u[1] - z); }
      if (from) mark(...exit(from));
      const E = new Set([...keep].map((q) => { const [c, e] = q.split(',').map(Number); return C(c, e).join(); }));
      const R: Room = { i, k, w, d, j: j + f, f, cells, kind: this.now, stair: S ? [...C(S[0], S[1]), ...V(step(S)[0], step(S)[1])] : null, well: from ? [...C(from[0], from[1]), ...V(exit(from)[0] - from[0], exit(from)[1] - from[1])] : null, keep: E };
      this.rooms.push(R);
      this.stash(R, f > 0);
    }
    const J = j + floors, top = fl(floors - 1), last = stairs(floors - 1);
    // (a flat roof with no stair up to it is closed over: nothing is left up there that nobody can get to)
    if (opt.lid || (opt.flat && !last)) {
      for (let b = k; b < k + d; b++) for (let a = i; a < i + w; a++) this.put('floor', a, J, b, 0, 'stone', 'solid', 0xe9e4d8);
      return;
    }
    if (opt.flat) {
      const free: [number, number][] = [], ex = last ? exit(last) : [-9, -9], cells: Room['cells'] = [];
      for (let q = 0; q < pd; q++) for (let c = 0; c < pw; c++) {
        const hole = !!last && last[0] === c && last[1] === q, [a, b] = C(c, q);
        cells.push({ a, b, l: 'R', hole, up: false });
        if (!hole) this.put('floor', a, J, b, 0, 'planks', 'solid', 0xb9a78a);
        if (!hole && !(ex[0] === c && ex[1] === q)) free.push([a, b]);
        for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (c + dx < 0 || q + dz < 0 || c + dx >= pw || q + dz >= pd) wall(floors, c, q, dx, dz, up, st === STYLES.keep ? 'crenel' : 'half', tint, false);
        else if (hole && !(c + dx === ex[0] && q + dz === ex[1])) wall(floors, c, q, dx, dz, 'planks', 'rail', 0xb98653, true);
        else if (hole && last![2] === 'back') { const side = this.lateral(V(...(step(last!) as [number, number])), last![4] ?? 0), [, vz] = V(dx, dz); wall(floors, c, q, dx, dz, 'planks', (vz ? side[0] : side[1]) > 0 ? 'railR' : 'railL', 0xb98653, true); }
      }
      this.rooms.push({ i, k, w, d, j: J, f: floors, cells, kind: this.now, stair: null, well: null, keep: new Set(), roof: true });
      this.tops.push({ i, k, w, d, J, free, kind: this.now });
      const far = [...free].sort((a, b) => Math.hypot(b[0] - C(ex[0], ex[1])[0], b[1] - C(ex[0], ex[1])[1]) - Math.hypot(a[0] - C(ex[0], ex[1])[0], a[1] - C(ex[0], ex[1])[1]))[0];
      if (far) this.spot(r() < 0.6 ? this.chests : this.loot, X2(far[0]) + 2, J * H, X2(far[1]) + 2, 0);
      return;
    }
    // the roof sits on whatever of the top floor is indoors
    let i0 = 1e9, i1 = -1e9, k0 = 1e9, k1 = -1e9;
    for (let q = 0; q < pd; q++) for (let c = 0; c < pw; c++) if (inn(top.g[q][c])) { const [a, b] = C(c, q); (i0 = Math.min(i0, a)), (i1 = Math.max(i1, a)), (k0 = Math.min(k0, b)), (k1 = Math.max(k1, b)); }
    const rw = i1 - i0 + 1, rd = k1 - k0 + 1;
    this.roof(i0, k0, rw, rd, J, up, st.roof, tint, rt, floors > 1);
    this.pitched.push({ i: i0, k: k0, w: rw, d: rd, J, kind: this.now });
  }
  /** which way the first half of a double-back stair lies, for someone facing up it */
  private lateral([x, z]: [number, number], flip: number): [number, number] {
    return flip ? [z, -x] : [-z, x];
  }
  private roof(i: number, k: number, w: number, d: number, J: number, up: string, skin: string, tint: number, rt: number, lit: boolean) {
    // a gable along the longer side; widths of two cells meet at a ridge, of three get a flat walk along it
    const along = w <= d ? 0 : 1, span = along === 0 ? w : d, len = along === 0 ? d : w;
    if (span === 1) {
      for (let n = 0; n < len; n++) this.put('cone', along === 0 ? i : i + n, J, along === 0 ? k + n : k, 0, skin, 'roof', rt);
      return;
    }
    const half = Math.floor(span / 2);
    for (let s = 0; s < half; s++)
      for (let n = 0; n < len; n++) {
        const v = s === 0 ? 'eave' : 'roof';
        if (along === 0) this.put('ramp', i + s, J + s, k + n, 1, skin, v, rt), this.put('ramp', i + w - 1 - s, J + s, k + n, 3, skin, v, rt);
        else this.put('ramp', i + n, J + s, k + s, 0, skin, v, rt), this.put('ramp', i + n, J + s, k + d - 1 - s, 2, skin, v, rt);
      }
    for (let s = half; s < span - half; s++) for (let n = 0; n < len; n++) this.put('floor', along === 0 ? i + s : i + n, J + half, along === 0 ? k + n : k + s, 0, skin, 'solid', rt);
    for (const e of [0, 1])
      for (let s = 0; s < span; s++) {
        const m = Math.min(s, span - 1 - s);
        for (let q = 0; q < Math.min(m, half); q++) along === 0 ? this.put('wall', i + s, J + q, e ? k + d : k, 0, up, q === 0 && lit ? 'window' : 'solid', tint, e ? 0 : 1) : this.put('wall', e ? i + w : i, J + q, k + s, 1, up, q === 0 && lit ? 'window' : 'solid', tint, e ? 1 : 0);
        if (m >= half) continue;
        const v = s < span / 2 ? 'gableL' : 'gableR';
        along === 0 ? this.put('wall', i + s, J + m, e ? k + d : k, 0, up, v, tint) : this.put('wall', e ? i + w : i, J + m, k + s, 1, up, v, tint);
      }
  }
  /** chests and loot: never in a doorway or at the foot of the stairs; the good things are upstairs and at the back */
  private stash(R: Room, high: boolean) {
    const r = this.r, y = R.j * H, worth: Record<string, number> = { V: 0.5, A: 0.6, S: 0.34, B: 0.22, C: 0.22, E: 0.26, F: 0.22, P: 0.3, W: 0.2, M: 0.2, G: 0.14, K: 0.12, D: 0.16, L: 0.1, T: 0.1, H: 0, N: 0.24, Q: 0.24, J: 0.3, O: 0.14, I: 0.16, U: 0.42, Y: 0.2 };
    const seen = new Set<string>();
    for (const c of R.cells) {
      if (c.hole || c.up || R.keep.has(`${c.a},${c.b}`)) continue;
      const q = r(), p = (worth[c.l] ?? 0.1) * (high ? 1.35 : 1);
      if (q < p && !seen.has(c.l)) {
        // against an outside wall if it has one, opening into the room
        const e = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]].filter(([x, z]) => !R.cells.some((o) => o.a === c.a + x && o.b === c.b + z));
        const [x, z, yaw] = e.length ? pick(r, e) : [0, 0, 0];
        seen.add(c.l);
        this.spot(this.chests, X2(c.a) + 2 + x * 1.25, y, X2(c.b) + 2 + z * 1.25, yaw);
      } else if (q < p + 0.34) this.spot(this.loot, X2(c.a) + 2, y, X2(c.b) + 2, 0);
    }
  }
  /**
   * The chests evened out: no heap of them anywhere, one at least in every building that has a room for it, and out in the open
   * wherever it would otherwise be a long walk to the next.
   */
  private spread() {
    const r = rng(9241), near = (x: number, z: number, d: number) => { let n = 0; for (const c of this.chests) if ((c.x - x) ** 2 + (c.z - z) ** 2 < d * d) n++; return n; };
    // where they stand thickest, some become something lying on the floor instead
    const keep: Spot[] = [], all = this.chests.splice(0);
    for (const c of all) { let n = 0, tight = false; for (const q of keep) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < 26 && Math.abs(q.y - c.y) < 7) n++; if (d < 7 && Math.abs(q.y - c.y) < 5) tight = true; } n >= 4 || tight ? this.loot.push({ ...c, yaw: 0 }) : keep.push(c); }
    this.chests.push(...keep);
    // indoors
    const homes = new Map<string, Room[]>();
    for (const R of this.rooms) if (!R.roof) { const k = R.i + ',' + R.k; (homes.get(k) ?? homes.set(k, []).get(k)!).push(R); }
    const like: Record<string, number> = { V: 3, U: 3, A: 3, J: 2.4, S: 2.4, Q: 2.2, N: 2, B: 2, C: 2, E: 2, F: 2, Y: 1.6, T: 0.6, H: 0.1 };
    for (const L of homes.values()) {
      const cells = L.reduce((n, R) => n + R.cells.length, 0), x0 = X2(L[0].i), z0 = X2(L[0].k), x1 = x0 + L[0].w * G, z1 = z0 + L[0].d * G, has = this.chests.filter((c) => c.x > x0 && c.x < x1 && c.z > z0 && c.z < z1);
      const want = Math.min(4, 1 + Math.floor(cells / 24)), at: { R: Room; c: Room['cells'][0]; k: number }[] = [];
      for (const R of L) for (const c of R.cells) if (!c.hole && !c.up && c.l !== 'P' && !R.keep.has(`${c.a},${c.b}`)) at.push({ R, c, k: (like[c.l] ?? 1) * (0.5 + r()) + R.f * 0.4 });
      at.sort((a, b) => b.k - a.k);
      for (const { R, c } of at) {
        if (has.length >= want) break;
        const y = R.j * H, x = X2(c.a) + 2, z = X2(c.b) + 2;
        if (has.some((q) => Math.hypot(q.x - x, q.z - z) < (Math.abs(q.y - y) < 1 ? 9 : 5)) || near(x, z, 26) >= (has.length ? 5 : 8)) continue;
        const e = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]].filter(([a, b]) => !R.cells.some((o) => o.a === c.a + a && o.b === c.b + b)), [a, b, yaw] = e.length ? pick(r, e) : [0, 0, 0], s = { x: x + a * 1.25, y, z: z + b * 1.25, yaw };
        for (let n = this.loot.length; n--; ) { const q = this.loot[n]; if (Math.abs(q.y - y) < 1 && Math.abs(q.x - x) < 2 && Math.abs(q.z - z) < 2) this.loot.splice(n, 1); }
        this.chests.push(s), has.push(s);
      }
    }
    // and out of doors, on the driest, flattest spot about
    const grid = new Map<number, PropSpec[]>(), key = (x: number, z: number) => Math.floor((x + HALF) / 8) * 1000 + Math.floor((z + HALF) / 8);
    for (const p of this.props) { const k = key(p.x, p.z); (grid.get(k) ?? grid.set(k, []).get(k)!).push(p); }
    const free = (x: number, z: number) => { for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) for (const p of grid.get(key(x + a, z + b)) ?? []) if (Math.hypot(p.x - x, p.z - z) < (p.t === 'bloom' ? 0.8 : 2.6)) return false; return true; };
    const at: [number, number][] = [];
    for (let x = -HALF + 40; x < HALF - 40; x += 14) for (let z = -HALF + 40; z < HALF - 40; z += 14) at.push([x + (r() - 0.5) * 10, z + (r() - 0.5) * 10]);
    for (let n = at.length; n-- > 1; ) { const k = Math.floor(r() * (n + 1)); [at[n], at[k]] = [at[k], at[n]]; }
    for (const [x, z] of at) {
      const h = this.heightAt(x, z);
      if (h < 1.8 || this.slopeAt(x, z) > 0.42 || !this.cellFree(x, z, 1) || near(x, z, 58) || !free(x, z)) continue;
      const yaw = Math.floor(r() * 4) * (Math.PI / 2), s = Math.sin(yaw), c = Math.cos(yaw);
      this.spot(this.chests, x, h, z, yaw);
      // somebody's things beside it, so it's a find and not a box in a field
      const u = r() < 0.5 ? 1.5 : -1.5, px = x + c * u, pz = z - s * u;
      if (free(px, pz) && Math.abs(this.heightAt(px, pz) - h) < 0.35) this.prop(pick(r, ['crates', 'crate', 'barrel']), px, Math.min(h, this.heightAt(px, pz)) - 0.04, pz, yaw, 1, pick(r, [0xb98653, 0xa9744a, 0x8a5a3c]));
      if (r() < 0.6) { const a = r() * 6.28, lx = x + Math.cos(a) * 4, lz = z + Math.sin(a) * 4; if (this.cellFree(lx, lz, 0) && free(lx, lz)) this.spot(this.loot, lx, this.heightAt(lx, lz), lz, 0); }
    }
    // no realm goes short: whoever lands there should find enough to fight with
    for (const p of POIS) {
      const R = p.r * 1.05, want = Math.round(p.r * 0.34);
      let has = 0; for (const c of this.chests) if (Math.hypot(c.x - p.x, c.z - p.z) < R) has++;
      for (let t = 0; t < 500 && has < want; t++) {
        const a = r() * 6.28, q = R * Math.sqrt(0.02 + 0.98 * r()), x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, h = this.heightAt(x, z);
        if (h < 1.2 || this.slopeAt(x, z) > 0.45 || !(this.cellFree(x, z, 0) || ((p.kind === 'strip' || p.kind === 'cargo' || p.kind === 'hood') && this.roomy(x, z))) || near(x, z, t < 300 ? 15 : 10) || !free(x, z) || this.lifts.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + 1.5) || this.lava.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + 8) || this.flows.some((L) => L.some((e) => Math.hypot(e.x - x, e.z - z) < 4))) continue;
        this.spot(this.chests, x, h, z, Math.floor(r() * 4) * (Math.PI / 2)); has++;
        const lx = x + Math.cos(a) * 5, lz = z + Math.sin(a) * 5; if (this.cellFree(lx, lz, 0) && free(lx, lz)) this.spot(this.loot, lx, this.heightAt(lx, lz), lz, 0);
      }
    }
  }
  spot(list: Spot[], x: number, y: number, z: number, yaw: number) {
    list.push({ x, y, z, yaw });
  }
  private prop(t: string, x: number, y: number | null, z: number, yaw: number, s: number, tint = 0xffffff) {
    this.props.push({ t, x, y: y ?? this.heightAt(x, z), z, yaw, s, tint });
  }

  /** a lookout: a tall house two cells square with a deck on top */
  private tower(at: { i: number; k: number; j: number }, floors: number, st: Style) {
    this.house(at, 2, 2, floors - 1, st, { flat: true });
  }

  private places() {
    const r = this.r;
    for (const p of POIS) {
      const st = STYLES[p.kind] ?? STYLES[ALIKE[p.kind]];
      this.now = p.kind;
      const build = (n: number, w: [number, number], d: [number, number], fl: [number, number], opt: Parameters<Island['house']>[5] & { gap?: number; rmin?: number } = {}) => {
        for (let q = 0; q < n; q++) {
          let a = w[0] + Math.floor(r() * (w[1] - w[0] + 1)), b = d[0] + Math.floor(r() * (d[1] - d[0] + 1));
          if (r() < 0.5) [a, b] = [b, a];
          const at = this.room(p, a, b, opt.gap ?? 1, opt.rmin ?? 10);
          if (!at) continue;
          // the door looks at the square
          const dx = p.x - ((at.i + a / 2) * G - HALF), dz = p.z - ((at.k + b / 2) * G - HALF);
          this.house(at, a, b, fl[0] + Math.floor(r() * (fl[1] - fl[0] + 1)), st, { ...opt, face: opt.face ?? (Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 2 : 3) : dz < 0 ? 0 : 1) });
        }
      };
      if (p.kind === 'town') {
        const c = this.claimAt(p.x, p.z, 4, 4);
        this.prop('fountain', p.x, c.j * H - 0.06, p.z, 0, 1);
        for (const [a, b] of [[-5, -5], [5, 5], [-5, 5], [5, -5]]) this.prop('lamp', p.x + a * 1.2, c.j * H - 0.06, p.z + b * 1.2, 0, 1);
        build(4, [3, 4], [3, 4], [2, 3], { shop: true, rmin: 14 });
        build(3, [3, 3], [4, 5], [3, 3], { flat: true, rmin: 20 });
        build(10, [2, 3], [2, 4], [1, 2], { rmin: 18 });
        for (let q = 0; q < 6; q++) this.scatterProp(p, 'stall', 12, 34, [0xd9573f, 0x2f8f8a, 0xe6b23e]);
        for (let q = 0; q < 3; q++) this.scatterProp(p, 'cart', 12, 60, [0xb98653]);
      } else if (p.kind === 'hood') this.hood(p, st);
      else if (p.kind === 'strip') this.strip(p);
      else if (p.kind === 'cargo') this.cargo(p, build);
      else if (p.kind === 'farm') {
        const m = p.id === 'mill' ? 3 : 1;
        for (const [x, z, s] of [[-34, -26, 1], [30, -34, 1.15], [2, 42, 0.95]]) {
          const at = this.claimAt(p.x + x, p.z + z, 4, 4), y = at.j * H - 0.06;
          this.prop('towermill', p.x + x, y, p.z + z, 0, s, 0xffffff); this.props.push({ t: 'millsail', x: p.x + x, y: y + 18 * s, z: p.z + z + 6.9 * s, yaw: 0, s, tint: 0xffffff });
          this.lifts.push({ x: p.x + x, z: p.z + z, r: 1.6, y0: y, y1: y + 9.6 * s }); this.spot(this.chests, p.x + x + 5 * s, y + 7.4 * s + 0.02, p.z + z + 4 * s, 0); this.spot(this.loot, p.x + x, y + 0.12, p.z + z + 3, 0);
        }
        for (const [x, z] of [[-10, -12], [-2, -14], [-6, -5], [44, 6], [50, 12]]) { const at = this.claimAt(p.x + x, p.z + z, 2, 2); this.prop('silo', p.x + x, at.j * H - 0.06, p.z + z, 0, 1); }
        build(3, [4, 4], [5, 6], [2, 2], { open: true, gap: 2 });
        build(5, [3, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 16; q++) this.scatterProp(p, pick(r, ['hay', 'hay', 'cart', 'crate', 'barrel']), 8, 62, [0xd9b45c]);
      } else if (p.kind in REALMS) {
        raise(this, p, st, r);
        if (p.kind === 'souk') build(5, [3, 4], [3, 4], [2, 3], { flat: true, shop: true, rmin: 52 });
        if (p.kind === 'court') build(6, [3, 4], [3, 3], [1, 1], { rmin: 34 });
        if (p.kind === 'colossus') build(3, [2, 3], [2, 3], [1, 1], { rmin: 48 });
        if (p.kind === 'star') this.fallen = p;
      } else if (p.kind === 'works') {
        build(2, [4, 4], [6, 7], [2, 2], { open: true, flat: true });
        build(3, [3, 4], [3, 4], [1, 2], { flat: true });
        build(3, [2, 2], [2, 3], [1, 1]);
        for (let q = 0; q < 4; q++) {
          const at = this.room(p, 2, 2, 1, 6);
          if (at) this.prop('kiln', (at.i + 1) * G - HALF, at.j * H - 0.06, (at.k + 1) * G - HALF, 0, 1, 0xb9694f);
        }
        for (let q = 0; q < 14; q++) this.scatterProp(p, pick(r, ['bricks', 'crate', 'barrel', 'cart']), 6, 52, [0xb9694f]);
      } else if (p.kind === 'ruin') {
        this.ruin(p, st);
        build(2, [2, 2], [2, 3], [1, 1], { rmin: 30 });
      } else if (p.kind === 'lodge') {
        build(1, [4, 4], [5, 5], [2, 2], { shop: false, gap: 2 });
        build(6, [2, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 3; q++) {
          const at = this.room(p, 2, 2, 2, 24, p.r * 1.2);
          if (at) this.tower(at, 4, st);
        }
        for (let q = 0; q < 8; q++) this.scatterProp(p, pick(r, ['logs', 'crate', 'logs']), 6, 50, [0x9c6b45]);
      } else if (p.kind === 'grange') {
        // a vineyard: the great barn, the press house, the cellars, and a tower to watch the rows from
        build(1, [4, 4], [6, 6], [2, 2], { open: true, gap: 2 });
        build(2, [3, 4], [3, 4], [2, 2], { rmin: 12 });
        build(5, [2, 3], [2, 3], [1, 2], { rmin: 16 });
        { const at = this.room(p, 2, 2, 2, 20, p.r * 1.1); if (at) this.tower(at, 3, st); }
        for (let q = 0; q < 12; q++) this.scatterProp(p, pick(r, ['casks', 'casks', 'barrel', 'cart', 'hay', 'crate']), 8, 56, [0xb98653, 0x9c5a45]);
      } else if (p.kind === 'pit') {
        // a quarry: cutting sheds, the winding towers over the faces, and stone stacked everywhere
        build(2, [4, 5], [5, 6], [1, 1], { open: true, flat: true });
        build(3, [2, 3], [2, 3], [1, 2], { flat: true });
        for (let q = 0; q < 3; q++) { const at = this.room(p, 2, 2, 2, 22, p.r * 1.2); if (at) this.tower(at, 4, st); }
        for (let q = 0; q < 2; q++) { const at = this.room(p, 2, 2, 1, 6); if (at) this.prop('kiln', (at.i + 1) * G - HALF, at.j * H - 0.06, (at.k + 1) * G - HALF, 0, 1, 0xa9b0ae); }
        for (let q = 0; q < 16; q++) this.scatterProp(p, pick(r, ['bricks', 'bricks', 'cart', 'logs', 'crate', 'barrow']), 6, 54, [0xbfc4c2, 0xa9b0ae]);
      } else if (p.kind === 'post') {
        // the gate to the fell: a square keep of logs with a watch tower at every corner of the yard
        build(1, [4, 4], [4, 4], [3, 3], { flat: true, gap: 2 });
        for (let q = 0; q < 4; q++) { const at = this.room(p, 2, 2, 2, 20, p.r * 1.2); if (at) this.tower(at, 5, st); }
        build(4, [2, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 10; q++) this.scatterProp(p, pick(r, ['logs', 'crate', 'logs', 'barrel']), 6, 50, [0x9c6b45]);
      } else if (p.kind === 'hamlet') {
        // every house a different colour, round a green with a fountain
        const c = this.claimAt(p.x, p.z, 3, 3);
        this.prop('fountain', p.x, c.j * H - 0.06, p.z, 0, 0.8);
        for (const [a, b] of [[-4, -4], [4, 4], [-4, 4], [4, -4]]) this.prop('lamp', p.x + a * 1.2, c.j * H - 0.06, p.z + b * 1.2, 0, 1);
        build(3, [3, 3], [3, 4], [2, 2], { shop: true, rmin: 12 });
        build(9, [2, 3], [2, 3], [1, 2], { rmin: 14 });
        for (let q = 0; q < 3; q++) this.scatterProp(p, 'stall', 10, 28, [0xf2a0b8, 0x9fd4c8, 0xf6d27a]);
      } else if (p.kind === 'depot') {
        // warehouses three floors high, with flat roofs to fight across
        build(2, [4, 4], [6, 7], [3, 3], { open: true, flat: true });
        build(3, [3, 4], [3, 4], [2, 3], { flat: true });
        build(3, [2, 2], [2, 3], [1, 1]);
        for (let q = 0; q < 16; q++) this.scatterProp(p, pick(r, ['crate', 'casks', 'sacks', 'barrel', 'cart', 'crate']), 6, 52, [0xb98653, 0xa85c49]);
      } else if (p.kind in NEW) {
        this[NEW[p.kind as keyof typeof NEW]](p, st, build);
      } else {
        build(8, [2, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 5; q++) this.scatterProp(p, pick(r, ['crate', 'barrel', 'hay', 'cart']), 8, 46, [0xb98653]);
      }
    }
    this.now = 'croft';
    // a few lone crofts and watchtowers out between the places
    let made = 0;
    for (let t = 0; t < 1500 && made < 18; t++) {
      const x = (r() - 0.5) * 1075, z = (r() - 0.5) * 1075;
      if (Object.values(this.lands(x, z)).some((v) => v > 0.3) || POIS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 34) || this.heightAt(x, z) < 4) continue;
      const fake: Poi = { id: '', name: '', x, z, r: 4, kind: '' };
      if (r() < 0.25) {
        const at = this.room(fake, 2, 2, 2);
        if (!at) continue;
        this.tower(at, 3, STYLES.lodge);
      } else {
        const w = 2 + (r() < 0.3 ? 1 : 0), at = this.room(fake, w, 2, 2);
        if (!at) continue;
        this.house(at, w, 2, r() < 0.3 ? 2 : 1, pick(r, [STYLES.farm, STYLES.village, STYLES.lodge]));
      }
      made++;
    }
    this.huts();
  }
  /** tiny houses in the middle of nowhere: a room, or a room and a deck, built the way that country builds, each with something in it worth the walk */
  private huts() {
    // (its own luck, so nothing decided before it changes)
    const was = this.r, r = (this.r = rng(this.seed * 523 + 7)), at: [number, number][] = [];
    this.now = 'hut';
    const BY: Partial<Record<Land, Style[]>> = { snow: [STYLES.frost], desert: [STYLES.souk], marsh: [STYLES.marsh], petal: [STYLES.court], candy: [STYLES.hamlet], elder: [STYLES.lodge, STYLES.post], autumn: [STYLES.lodge, STYLES.grange] };
    const road = (x: number, z: number, d: number) => this.roads.some((R) => R.some((q) => Math.abs(q.x - x) < d && Math.abs(q.z - z) < d));
    for (let t = 0; t < 9000 && at.length < 62; t++) {
      const x = (r() - 0.5) * (2 * HALF - 130), z = (r() - 0.5) * (2 * HALF - 130), h = this.heightAt(x, z);
      if (h < 2.6 || POIS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 42) || at.some((q) => Math.hypot(q[0] - x, q[1] - z) < 62) || road(x, z, 9)) continue;
      const L = this.lands(x, z), land = (Object.keys(L) as Land[]).find((k) => (L[k] ?? 0) > 0.4);
      if (land === 'ash' || land === 'burn' || land === 'prism') continue;
      const [w, d] = pick(r, [[1, 1], [1, 1], [1, 2], [2, 1], [2, 2]]), i = Math.floor((x + HALF) / G), k = Math.floor((z + HALF) / G);
      if (!this.fits(i, k, w, d, 1) || this.slopeAt(x, z) > 0.3) continue;
      const st = pick(r, (land && BY[land]) || (h < 6 ? [STYLES.cove, STYLES.hood] : [STYLES.farm, STYLES.village, STYLES.lodge, STYLES.hamlet, STYLES.grange]));
      const n = this.rooms.length, spot = this.claim(i, k, w, d);
      this.house(spot, w, d, 1, st);
      at.push([x, z]);
      // something in the corner that's furthest from the door
      const R = this.rooms[n], one = R.cells.find((c) => c.l === 'Z');
      if (one) {
        const cx = X2(one.a) + 2, cz = X2(one.b) + 2, y = spot.j * H, ways = this.pieces.filter((p) => p.kind === 'wall' && p.v === 'door' && Math.hypot(X2(p.i) + (p.rot & 1 ? 0 : 2) - cx, X2(p.k) + (p.rot & 1 ? 2 : 0) - cz) < 2.1);
        const corner = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [cx + a * 1.15, cz + b * 1.15]).sort((p, q) => { const m = (o: number[]) => Math.min(...ways.map((e) => Math.hypot(X2(e.i) + (e.rot & 1 ? 0 : 2) - o[0], X2(e.k) + (e.rot & 1 ? 2 : 0) - o[1]))); return m(q) - m(p); })[0];
        for (const l of [this.chests, this.loot]) for (let q = l.length; q--; ) if (Math.abs(l[q].y - y) < 1 && Math.abs(l[q].x - cx) < 2 && Math.abs(l[q].z - cz) < 2) l.splice(q, 1);
        this.spot(r() < 0.7 ? this.chests : this.loot, corner[0], y, corner[1], corner[1] > cz ? Math.PI : 0);
      }
      const yard: Poi = { id: '', name: '', x: X2(i) + w * 2, z: X2(k) + d * 2, r: 9, kind: '' };
      for (const q of pick(r, [['logs'], ['crate', 'barrel'], ['hay'], ['crate'], ['barrel'], ['logs', 'crate']])) this.scatterProp(yard, q, 2 + Math.max(w, d) * 2, 5.5 + Math.max(w, d) * 2, [0xb98653]);
    }
    this.r = was;
  }
  // ------------------------------------------------------------------------------- the strange countries' places
  /** Frostholm: log halls deep in snow round a fir hung with lights */
  private frost(p: Poi, st: Style, build: Build) {
    const c = this.claimAt(p.x, p.z, 4, 4);
    this.prop('firtree', p.x, c.j * H - 0.06, p.z, 0, 1);
    build(1, [4, 4], [5, 5], [2, 2], { shop: true, gap: 1, rmin: 16 });
    build(9, [2, 3], [2, 4], [1, 2], { rmin: 14 });
    for (let q = 0; q < 2; q++) { const at = this.room(p, 2, 2, 2, 24, p.r * 1.1); if (at) this.tower(at, 4, st); }
  }
  /** Saffron Bazaar: flat-roofed adobe, domes, and a pool to sit round */
  private souk(p: Poi, _st: Style, build: Build) {
    const c = this.claimAt(p.x, p.z, 4, 4);
    this.prop('oasis', p.x, c.j * H - 0.06, p.z, 0, 1);
    const m = this.room(p, 2, 2, 1, 18);
    if (m) this.prop('minaret', (m.i + 1) * G - HALF, m.j * H - 0.06, (m.k + 1) * G - HALF, 0, 1);
    build(4, [3, 4], [3, 4], [2, 3], { flat: true, shop: true, rmin: 16 });
    build(10, [2, 3], [2, 3], [1, 2], { flat: true, rmin: 14 });
    for (const t of this.tops.filter((q) => q.kind === 'souk' && q.w * q.d >= 9)) { const c = t.free.find(([a, b]) => (a === t.i || a === t.i + t.w - 1) && (b === t.k || b === t.k + t.d - 1) && !this.chests.some((q) => q.y === t.J * H && Math.abs(q.x - X2(a) - 2) < 1 && Math.abs(q.z - X2(b) - 2) < 1) && !this.loot.some((q) => q.y === t.J * H && Math.abs(q.x - X2(a) - 2) < 1 && Math.abs(q.z - X2(b) - 2) < 1)); if (!c) continue; const [i, k] = c; this.props.push({ t: 'dome', x: i * G - HALF + 2, y: t.J * H, z: k * G - HALF + 2, yaw: 0, s: 1, tint: pick(this.r, [0x2f9a94, 0xd9773f, 0x3f7fa8, 0xe6b23e]), on: `f,${i},${t.J},${k}` }); }
  }
  /** Brightwater: a few blocks of town by the sea, laid out square, with a tower in the middle you can see from anywhere */
  private city(p: Poi, st: Style) {
    const r = this.r, n = 26, at = this.claimAt(p.x, p.z, n, n), y = at.j * H - 0.06, X = (a: number) => (at.i + a) * G - HALF, Z = (b: number) => (at.k + b) * G - HALF;
    this.town = [at.i, at.k];
    const road = (a: number) => a === 8 || a === 9 || a === 16 || a === 17;
    for (let b = 0; b < n; b += 2) for (let a = 0; a < n; a += 2) { const u = road(a), v = road(b); this.prop(u && v ? 'crossing' : u || v ? 'street' : 'paving', X(a + 1), y, Z(b + 1), v && !u ? Math.PI / 2 : 0, 1); }
    // glass towers with terraces, and a lift of wind up the outside of each
    const tower = (t: string, a: number, b: number, s: number, ups: [number, number, number, number][], tops: [number, number, number][]) => { this.prop(t, X(a), y + 0.06, Z(b), 0, s); for (const [x, z, y0, y1] of ups) this.lifts.push({ x: X(a) + x * s, z: Z(b) + z * s, r: 1.9, y0: y + y0 * s, y1: y + y1 * s }); for (const [x, z, h] of tops) this.spot(r() < 0.6 ? this.chests : this.loot, X(a) + x * s, y + 0.1 + h * s, Z(b) + z * s, 0); };
    tower('sky1', 13, 13, 0.96, [[14.6, 0, 0, 50], [-10.6, 0, 46, 88], [7.7, 0, 84, 116]], [[10.5, 5, 46], [-10.5, -6, 46], [0, 10.6, 46], [7.6, 4, 84], [-7.6, -3, 84], [4, 4, 112], [5, 0, 0.2]]);
    tower('sky2', 22, 22, 1, [[12.4, 0, 0, 43], [-9.4, 0, 40, 69]], [[0, 9.2, 40], [0, -7.6, 66], [4, 0, 78]]);
    tower('sky3', 4, 22, 0.95, [[15.8, 0, 0, 21], [12.4, 0, 18, 35], [9.4, 0, 32, 49], [6.4, 0, 46, 61]], [[12.6, 6, 18], [-12.6, 0, 18], [9.6, 4, 32], [-6.6, 3, 46], [0, 0, 58]]);
    tower('sky4', 4, 4, 0.9, [[0, 8.8, 0, 47], [18, 0, 0, 59], [-18, 0, 0, 71]], [[0, 0, 45], [11, 0, 56], [-11, 0, 68], [2, 0, 41]]);
    tower('sky2', 22, 4, 0.72, [[12.6, 0, 0, 44]], [[0, 9.2, 40]]);
    this.props.push({ t: 'holo', x: X(13), y: y + 34, z: Z(4), yaw: 0, s: 1.2, tint: 0xffffff }, { t: 'holo', x: X(4), y: y + 30, z: Z(13), yaw: 1, s: 0.9, tint: 0xffffff });
    const lots: [number, number, number, number, number][] = [[1, 11, 5, 4, 4], [11, 1, 4, 5, 3], [11, 19, 4, 5, 6], [19, 11, 5, 4, 5]];
    const glow = [0xff4fa0, 0x35e0ff, 0xffd24a, 0x9a6aff, 0x5aff9a];
    for (const [a, b, w, d, f] of lots) {
      const face = a < 8 ? 3 : a > 16 ? 2 : b < 8 ? 1 : 0, o = { i: at.i + a, k: at.k + b, j: at.j };
      this.house(o, w, d, f, { ...st, walls: [pick(r, st.walls)] }, { flat: true, shop: true, face });
      const J = at.j + f, t = this.tops[this.tops.length - 1], on = (i: number, k: number) => `f,${i},${J},${k}`, clear = t.free.filter(([a, b]) => ![...this.chests, ...this.loot].some((q) => q.y === J * H && Math.abs(q.x - X2(a) - 2) < 2 && Math.abs(q.z - X2(b) - 2) < 2));
      // a sign down the street front, and something on the roof
      const s = face === 3 ? [X(a + w) + 0.2, Z(b + 0.5), 0] : face === 2 ? [X(a) - 0.2, Z(b + 0.5), Math.PI] : face === 1 ? [X(a + 0.5), Z(b + d) + 0.2, -Math.PI / 2] : [X(a + 0.5), Z(b) - 0.2, Math.PI / 2];
      if (f > 2) this.props.push({ t: 'neon', x: s[0], y: (at.j + 1) * H + 0.3, z: s[1], yaw: s[2], s: 1, tint: pick(r, glow), on: `${face > 1 ? 'w1' : 'w0'},${face === 3 ? o.i + w : o.i},${at.j + 1},${face === 1 ? o.k + d : o.k}` });
      const edge = clear.filter(([a, b]) => (a === o.i || a === o.i + w - 1) && b > o.k && b < o.k + d - 1);
      if (edge.length && r() < 0.7) { const [a, b] = pick(r, edge); this.props.push({ t: 'billboard', x: X2(a) + (a === o.i ? 0.9 : 3.1), y: J * H, z: X2(b) + 2, yaw: Math.PI / 2, s: 1, tint: pick(r, [0x2f6f9c, 0x7c3a6a, 0x1f7f86]), on: on(a, b) }); clear.splice(clear.findIndex((q) => q[0] === a && q[1] === b), 1); }
      for (let q = 0; q < 2 && clear.length; q++) { const [a, b] = clear.splice(Math.floor(r() * clear.length), 1)[0]; this.props.push({ t: 'aircon', x: X2(a) + 1.1, y: J * H, z: X2(b) + 2, yaw: 0, s: 1, tint: 0xffffff, on: on(a, b) }); }
    }
    for (const a of [7.6, 18.4]) for (const b of [3, 12, 21]) this.prop('streetlight', X(a), y + 0.06, Z(b), a < 13 ? Math.PI / 2 : -Math.PI / 2, 1), this.prop('streetlight', X(b), y + 0.06, Z(a), a < 13 ? 0 : Math.PI, 1);
    const paint = [0xd9573f, 0xe6b23e, 0x2f8f8a, 0xe9edf0, 0x3f5f9c, 0x8a4a7a];
    for (let q = 0; q < 13; q++) { const u = r() < 0.5, l = pick(r, [8.55, 9.45, 16.55, 17.45]), v = 1 + r() * 24, up = l === 8.55 || l === 16.55; if (Math.abs(v - 9) < 2 || Math.abs(v - 17) < 2) continue; this.prop('auto', u ? X(l) : X(v), y + 0.05, u ? Z(v) : Z(l), (u ? 0 : Math.PI / 2) + (up ? Math.PI : 0), 1, pick(r, paint)); }
    this.prop('bus', X(8.6), y + 0.05, Z(13), Math.PI, 1, 0xd9573f);
  }
  /** Whirligig Fair: the wheel, the roundabout, the big top, the helter-skelter, and things to bounce on */
  private fair(p: Poi, _st: Style, build: Build) {
    const put = (t: string, w: number, d: number, a: number, q: number, yaw = 0) => { const i = Math.round((p.x + Math.cos(a) * q + HALF) / G - w / 2), k = Math.round((p.z + Math.sin(a) * q + HALF) / G - d / 2), at = this.claim(i, k, w, d); this.prop(t, (i + w / 2) * G - HALF, at.j * H - 0.06, (k + d / 2) * G - HALF, yaw, 1); return at; };
    put('carousel', 3, 3, 0, 0);
    put('ferris', 3, 2, -2.2, 25);
    const b = put('bigtop', 5, 5, 0.5, 29, Math.PI);
    this.spot(this.chests, (b.i + 2.5) * G - HALF, b.j * H, (b.k + 2.5) * G - HALF, 0);
    for (const s of [-1, 1]) this.spot(this.loot, (b.i + 2.5) * G - HALF + s * 5, b.j * H, (b.k + 2.5) * G - HALF + 3, 0);
    put('helter', 2, 2, 2.4, 24);
    for (const a of [1.6, -0.6, 3.5, -1.3]) put('bouncer', 1, 1, a, 17 + (a > 0 ? 4 : 0));
    build(4, [2, 3], [2, 2], [1, 1], { shop: true, rmin: 24 });
    for (let q = 0; q < 9; q++) this.scatterProp(p, 'stall', 10, 36, [0xd9573f, 0x2f8f8a, 0xe6b23e]);
    for (const a of [2.0, -0.2]) this.late.push({ p, t: 'gate', a: 34 + a, b: 44, tints: [0xffffff] });
  }
  /** Petal Court: a pagoda in an orchard, with a pond and a red bridge */
  private court(p: Poi, st: Style, build: Build) {
    const at = this.claimAt(p.x, p.z, 3, 3), { i, k, j } = at;
    this.house(at, 3, 3, 4, st);
    for (let f = 1; f < 4; f++) for (let a = 0; a < 3; a++) for (const [x, z, yaw, on] of [[i + a + 0.5, k - 0.02, Math.PI, `w0,${i + a},${j + f},${k}`], [i + a + 0.5, k + 3.02, 0, `w0,${i + a},${j + f},${k + 3}`], [i - 0.02, k + a + 0.5, -Math.PI / 2, `w1,${i},${j + f},${k + a}`], [i + 3.02, k + a + 0.5, Math.PI / 2, `w1,${i + 3},${j + f},${k + a}`]] as [number, number, number, string][]) this.props.push({ t: 'skirt', x: x * G - HALF, y: (j + f) * H, z: z * G - HALF, yaw, s: 1, tint: 0x2f5f58, on });
    const w = this.room(p, 4, 4, 1, 18);
    if (w) this.prop('pond', (w.i + 2) * G - HALF, w.j * H - 0.06, (w.k + 2) * G - HALF, 0, 1);
    build(8, [2, 3], [2, 3], [1, 1], { rmin: 16 });
    for (let q = 0; q < 4; q++) this.scatterProp(p, 'torii', 20, 44, [0xffffff]);
    for (let q = 0; q < 14; q++) this.scatterProp(p, 'stonelamp', 8, 42, [0xffffff]);
    for (let q = 0; q < 20; q++) this.scatterProp(p, 'cherry', 12, 48, [0xf6a8c4, 0xf9c3d6, 0xf08fb2, 0xfde0ea]);
  }
  /** (the old fen village) huts on legs above the fen, with boards between them */
  private marsh(p: Poi, st: Style) {
    const r = this.r, use = (i: number, k: number) => (this.cellUse[k * CELLS + i] = 1), deck = new Set<string>(), huts: { i: number; k: number; w: number; d: number }[] = [], hut = new Set<string>();
    for (let t = 0; t < 400 && huts.length < 9; t++) {
      const w = 2 + (r() < 0.4 ? 1 : 0), d = 2 + (r() < 0.3 ? 1 : 0), a = r() * 6.28, q = Math.sqrt(r()) * p.r * 0.85, i = Math.round((p.x + Math.cos(a) * q + HALF) / G), k = Math.round((p.z + Math.sin(a) * q + HALF) / G);
      let ok = true;
      for (let b = -2; b < d + 2; b++) for (let c = -2; c < w + 2; c++) { const h = this.heightAt((i + c) * G - HALF + 2, (k + b) * G - HALF + 2); if (hut.has(`${i + c},${k + b}`) || h > 2.3) ok = false; }
      if (!ok) continue;
      huts.push({ i, k, w, d });
      for (let b = 0; b < d; b++) for (let c = 0; c < w; c++) hut.add(`${i + c},${k + b}`);
    }
    for (const h of huts) for (let b = -1; b <= h.d; b++) for (let c = -1; c <= h.w; c++) deck.add(`${h.i + c},${h.k + b}`);
    huts.slice(1).forEach((h, n) => { const g = huts[n]; let i = g.i, k = g.k; while (i !== h.i) (i += Math.sign(h.i - i)), deck.add(`${i},${k}`); while (k !== h.k) (k += Math.sign(h.k - k)), deck.add(`${i},${k}`); });
    for (const q of deck) {
      if (hut.has(q)) continue;
      const [i, k] = q.split(',').map(Number);
      use(i, k);
      this.put('floor', i, 1, k, 0, 'planks', 'solid', 0x8f7a52);
      if ((i + k) % 2 === 0) this.prop('pile', i * G - HALF + 0.2, 3.2, k * G - HALF + 0.2, 0, 1, 0x6b5238);
    }
    for (const h of huts) {
      for (let b = 0; b < h.d; b++) for (let c = 0; c < h.w; c++) use(h.i + c, h.k + b);
      for (const [a, b] of [[0, 0], [h.w, 0], [0, h.d], [h.w, h.d]]) this.prop('pile', (h.i + a) * G - HALF, 3.1, (h.k + b) * G - HALF, 0, 1, 0x6b5238);
      this.house({ i: h.i, k: h.k, j: 1 }, h.w, h.d, r() < 0.35 ? 2 : 1, st, {});
      // steps down to the fen from the edge of the boards
      for (const [dx, dz, rot] of [[-2, 0, 1], [h.w + 1, 0, 3], [0, -2, 0], [0, h.d + 1, 2]]) if (!deck.has(`${h.i + dx},${h.k + dz}`)) { this.put('ramp', h.i + dx, 0, h.k + dz, rot, 'planks', 'stair', 0x8f7a52); use(h.i + dx, h.k + dz); break; }
      this.prop('lamp', (h.i - 1) * G - HALF + 0.5, 3.2, (h.k - 1) * G - HALF + 0.5, 0, 1);
    }
    for (let q = 0; q < 10; q++) this.scatterProp(p, 'toadstool', 10, 50, [0xd9573f, 0xe6893e, 0x9a5ab8]);
  }
  /** Greywatch Keep: walls you can walk round, a tower at each corner, and the hall */
  private keep(p: Poi, st: Style) {
    const n = 18, at = this.claimAt(p.x, p.z, n, n), { i, k, j } = at, t = st.tints[0], y = j * H - 0.06, mid = n >> 1;
    const X = (a: number) => (i + a) * G - HALF, Z = (b: number) => (k + b) * G - HALF;
    for (let a = 0; a < n; a++) for (let f = 0; f < 3; f++) {
      const gate = f === 0 && (a === mid || a === mid - 1), v = f === 2 ? 'crenel' : gate ? 'arch' : f === 1 && a % 3 === 1 ? 'window' : 'solid';
      this.put('wall', i + a, j + f, k, 0, 'fort', f === 0 && a === 2 ? 'door' : v === 'arch' ? 'solid' : v, t, 1);
      this.put('wall', i + a, j + f, k + n, 0, 'fort', v, t, 0);
      this.put('wall', i, j + f, k + a, 1, 'fort', v === 'arch' ? 'solid' : v, t, 0);
      this.put('wall', i + n, j + f, k + a, 1, 'fort', v === 'arch' ? 'solid' : v, t, 1);
    }
    // the walk along the top, and two flights up to it
    for (let a = 0; a < n; a++) for (const [x, z] of [[a, 0], [a, n - 1], [0, a], [n - 1, a]]) this.put('floor', i + x, j + 2, k + z, 0, 'stone', 'solid', 0xc9c3b2);
    for (const [x, s] of [[1, 1], [n - 2, 3]]) { const g = s === 1 ? 1 : -1; this.put('ramp', i + x, j, k + n - 2, s, 'stone', 'stair', 0xc9c3b2); this.put('ramp', i + x + g, j + 1, k + n - 2, s, 'stone', 'stair', 0xc9c3b2); this.put('floor', i + x + g * 2, j + 2, k + n - 2, 0, 'stone', 'solid', 0xc9c3b2); }
    for (const a of [0, n]) for (const b of [0, n]) this.prop('turret', X(a), y, Z(b), 0, 1, a === b ? 0x5a4a6a : 0x4d6474);
    this.prop('donjon', X(9), y + 0.02, Z(8), 0, 1);
    this.lifts.push({ x: X(9), z: Z(8), r: 1.9, y0: y, y1: y + 37 });
    for (const [h, q] of [[0, 5.6], [8, 5.6], [16, 7.6], [25, 4], [34, 5.4]]) this.spot(this.chests, X(9) + q, y + h + 0.05, Z(8) - (h === 16 ? 3 : q), 0), this.spot(this.loot, X(9) - q, y + h + 0.05, Z(8) + (h === 16 ? 3 : q), 0);
    // the bailey: a hall and a smithy against the walls, and somewhere to practise
    this.house({ i: i + 2, k: k + 12, j }, 4, 3, 2, st, { face: 2 }); this.house({ i: i + 12, k: k + 12, j }, 4, 3, 2, st, { face: 3 });
    for (const [a, yaw] of [[mid - 1.5, 0], [mid + 1.5, 0]]) this.props.push({ t: 'banner', x: X(a), y: (j + 1) * H, z: Z(n) + 0.2, yaw, s: 1, tint: pick(this.r, [0xd9573f, 0x3f5f9c]), on: `w0,${i + Math.floor(a)},${j + 1},${k + n}` });
    for (const [q, a, b] of [['barrel', 3, 0.6], ['crate', 9, 0.6], ['crate', 15, 0.6], ['barrel', 0.6, 6]] as [string, number, number][]) this.props.push({ t: q, x: X(a), y: (j + 2) * H, z: Z(b), yaw: a < 1 ? -Math.PI / 2 : Math.PI, s: 1, tint: 0xffffff, on: `f,${i + Math.floor(a)},${j + 2},${k + Math.floor(b)}` });
    for (let q = 0; q < 6; q++) this.prop(['dummy', 'dummy', 'barrel', 'crate', 'dummy', 'cart'][q], X(4 + q * 1.9), y + 0.05, Z(15.6 - (q % 2)), 0, 1, 0xb98653);
    for (let q = 0; q < 5; q++) this.scatterProp(p, 'pavilion', 44, 58, [0xd9573f, 0x3f5f9c, 0xe6b23e]);
  }
  /** Starfall: the hole, what fell in it, rocks that won't come down, and somebody's telescope on the rim */
  private star(p: Poi, st: Style) {
    const r = this.r, at = this.claimAt(p.x + 42, p.z + 18, 4, 4);
    this.house(at, 4, 4, 1, st, { lid: true, face: 2 });
    this.props.push({ t: 'stardome', x: (at.i + 2) * G - HALF, y: (at.j + 1) * H, z: (at.k + 2) * G - HALF, yaw: 2.4, s: 1, tint: 0xffffff, on: `f,${at.i + 1},${at.j + 1},${at.k + 1}` });
    this.fallen = p;
    for (let q = 0; q < 9; q++) { const a = q * 0.7, d = 8 + (q % 3) * 7 + r() * 3; this.hover.push({ x: p.x + Math.cos(a) * d, y: 2.5 + q * 1.75, z: p.z + Math.sin(a) * d, s: 0.9 + r() * 0.6 }); }
    for (let q = 0; q < 4; q++) this.spot(this.chests, p.x + Math.cos(q * 1.57 + 0.6) * 10, 0, p.z + Math.sin(q * 1.57 + 0.6) * 10, -(q * 1.57 + 0.6) + Math.PI / 2);
  }
  private fallen: Poi | null = null;
  private hover: { x: number; y: number; z: number; s: number }[] = [];
  /** once the ground has settled: what hangs over the crater and lies in it */
  private skyfall() {
    const p = this.fallen;
    if (!p) return;
    const y = this.heightAt(p.x, p.z);
    this.put2('meteor', p.x, y, p.z, 0.4, 0xffffff);
    for (const c of this.chests) if (Math.abs(c.y) < 0.05) c.y = this.heightAt(c.x, c.z);
    for (const L of this.flows) for (const q of L) q.y = this.heightAt(q.x, q.z) + 0.22;
  }
  claimAt(x: number, z: number, w: number, d: number) {
    return this.claim(Math.round((x + HALF) / G - w / 2), Math.round((z + HALF) / G - d / 2), w, d);
  }
  scatterProp(p: Poi, t: string, a: number, b: number, tints: number[]) {
    this.late.push({ p, t, a, b, tints });
  }
  /** where the lobby stands: a lit stage at the end of a street */
  lobby = { x: 0, y: 0, z: 0 };
  /** the grid a place is laid out on, and how to set things down on it (in cells from its corner) */
  private plot(p: Poi) {
    const [n, m] = SPAN[p.kind], at = this.claimAt(p.x, p.z, n, m), y = at.j * H - 0.06, X = (a: number) => (at.i + a) * G - HALF, Z = (b: number) => (at.k + b) * G - HALF;
    return { at, n, m, y, X, Z, put: (t: string, a: number, b: number, yaw = 0, s = 1, tint = 0xffffff, up = 0) => this.prop(t, X(a), y + up, Z(b), yaw, s, tint) };
  }
  /** a neighbourhood: two streets crossing, pavements, and a house on every lot with its drive, its fence and its tree */
  private hood(p: Poi, st: Style) {
    const r = this.r, { at, n, m, y, X, Z, put } = this.plot(p), Q = Math.PI / 2, U = n / 2, V = m / 2;
    // (the tiles are two cells across and meet at the crossing in the middle)
    for (let a = 0; a <= n; a += 2) put(a === U ? 'crossing' : 'street', a, V, Q);
    for (let b = 0; b <= m; b += 2) if (b !== V) put('street', U, b);
    for (let a = 0; a < n; a++) for (const b of [V - 1.5, V + 1.5]) if (Math.abs(a + 0.5 - U) > 1) put('walk', a + 0.5, b);
    for (let b = 0; b < m; b++) for (const a of [U - 1.5, U + 1.5]) if (Math.abs(b + 0.5 - V) > 2) put('walk', a, b + 0.5);
    const tints = [...st.tints].sort(() => r() - 0.5), roofs = st.roofTints;
    // [cell across, cell down, wide, deep, the way the door looks: 0 -z, 1 +z, 2 -x, 3 +x]
    const lots: [number, number, number, number, number, boolean?][] = [[1, V - 6, 4, 3, 1], [6, V - 6, 3, 3, 1, true], [n - 9, V - 6, 3, 3, 1, true], [n - 5, V - 6, 4, 3, 1], [1, V + 3, 3, 3, 0], [5, V + 3, 4, 3, 0], [n - 9, V + 3, 4, 3, 0], [n - 4, V + 3, 3, 3, 0], [U - 6, 0, 3, 3, 3], [U + 3, 0, 3, 3, 2], [U - 6, m - 3, 3, 3, 3], [U + 3, m - 3, 3, 3, 2]];
    // (nothing of anybody's garden stands in the house behind)
    const clear = (a: number, b: number, e = 0.3) => !lots.some(([x, z, w, d]) => a > x - e && a < x + w + e && b > z - e && b < z + d + e) && Math.abs(a - U) > 2 + e && Math.abs(b - V) > 2 + e;
    lots.forEach(([a, b, w, d, face, shop], q) => {
      const t = tints[q % tints.length];
      this.house({ i: at.i + a, k: at.k + b, j: at.j }, w, d, shop ? 2 : q % 3 === 1 ? 1 : 2, { ...st, walls: [st.walls[q % st.walls.length]], tints: [st.walls[q % st.walls.length] === 'brick' ? [0xc96f52, 0xd98a68][q & 1] : t], roofTints: [roofs[q % roofs.length]] }, { face, shop, flat: shop });
      if (shop) return;
      const front = face === 1 ? 1 : face === 0 ? -1 : 0, side = face === 3 ? 1 : face === 2 ? -1 : 0;
      if (front) {
        // the drive runs beside the door to the pavement; a letter box at its end, a bin by the wall, and white fence between neighbours
        const zf = front > 0 ? b + d : b, dx = q & 1 ? a + w - 0.5 : a + 0.5;
        put('drive', dx, zf + front * 0.5, 0, 0.66); put('mailbox', dx + (q & 1 ? -0.55 : 0.55), zf + front * 0.82, front > 0 ? 0 : Math.PI); if (q % 2) put('wbin', q & 1 ? a + w - 0.1 : a + 0.1, zf + front * 0.15);
        const back = front > 0 ? b - 2 : b + d + 2, near = front > 0 ? b : b + d;
        for (let e = 0; e < 4; e++) for (const fx of [a - 0.35, a + w + 0.35]) if (fx > 0 && fx < n && clear(fx, near + (back - near) * ((e + 0.5) / 4), 0.2)) put('pfence', fx, near + (back - near) * ((e + 0.5) / 4), Q);
        for (let e = 0; e < w * 2; e++) if (clear(a + 0.25 + e * 0.5, back, 0.2)) put('pfence', a + 0.25 + e * 0.5, back, 0);
        if (clear(a + w * 0.5, near + (back - near) * 0.5, 0.45)) put(['tramp', 'hoop', 'bbq', 'bench'][q % 4], a + w * 0.5, near + (back - near) * 0.5, front > 0 ? Math.PI : 0);
      }
      const tx = side ? a + 1.5 : q & 1 ? a - 0.2 : a + w + 0.1, tz = side ? (b ? b - 0.8 : b + d + 0.8) : b + (front > 0 ? d + 0.45 : -0.45);
      if (clear(Math.max(0.5, Math.min(n - 0.5, tx)), Math.max(0.5, Math.min(m - 0.5, tz)), 0.02)) this.prop('oak', X(Math.max(0.5, Math.min(n - 0.5, tx))), y - 0.15, Z(Math.max(0.5, Math.min(m - 0.5, tz))), r() * 6, 0.72 + r() * 0.2, pick(r, [0x6fbf3e, 0x86cc4a, 0x5fae3c]));
    });
    for (let a = 2; a < n; a += 5) if (Math.abs(a - U) > 2) put('streetlight', a, V - 1.12, 0), put('streetlight', a + 2, V + 1.12, Math.PI);
    for (const [a, b, yaw] of [[3.5, V - 0.45, -Q], [n - 6, V + 0.45, Q], [U - 0.45, 3.5, 0], [U + 0.45, m - 5, Math.PI]]) put('auto', a, b, yaw, 1, pick(r, [0xe2433a, 0x2f7fe0, 0xffc61e, 0xf7f8fa, 0x1fb5a8]), 0.05);
    put('hydrant', U - 1.2, V - 1.2); put('bench', U + 2.6, V - 1.75, 0); put('bench', U - 3.4, V + 1.75, Math.PI);
    if (p.id === 'quay') {
      // the lobby's stage, on its own lawn past the end of the street, with the whole neighbourhood behind it
      const q = this.claimAt(X(U), Z(m + 2.5), 6, 4); q.j = at.j; this.pads[this.pads.length - 1].y = y; this.lobby = { x: (q.i + 3) * G - HALF, y: q.j * H - 0.06 + 0.42, z: (q.k + 2) * G - HALF };
      this.prop('stage', this.lobby.x, q.j * H - 0.06, this.lobby.z, 0, 1);
    }
  }
  /** an airstrip: the runway, an apron, two hangars, a tower with a lift up the middle, and a few planes to hide behind */
  private strip(p: Poi) {
    const r = this.r, { at, n, m, y, X, Z, put } = this.plot(p), Q = Math.PI / 2;
    for (let b = 1; b < m; b += 2) for (const a of [n - 3, n - 1]) put('runway', a, b, a === n - 1 ? Math.PI : 0, 1, b === 1 || b === m - 1 ? 0xfffffe : 0xffffff);
    for (let b = 1; b < m; b += 2) for (let a = 1; a < n - 4; a += 2) if (b > 1 && b < m - 1) put('paving', a, b);
    const tx = X(3.5), tz = Z(5); this.prop('ctower', tx, y + 0.05, tz, 0, 1); this.lifts.push({ x: tx, z: tz, r: 1.7, y0: y, y1: y + 32 });
    this.spot(this.chests, tx + 3.6, y + 30.1, tz + 1, 0); this.spot(this.chests, tx - 2.6, y + 0.15, tz + 1.6, 0); this.spot(this.loot, tx - 3.6, y + 30.1, tz - 1, 0); this.spot(this.loot, tx, y + 34.8, tz + 4, 0);
    for (const b of [14, 23]) {
      const hx = X(4), hz = Z(b); this.prop('hangar', hx, y + 0.05, hz, Q, 0.92);
      this.prop('plane', hx - 1, y + 0.14, hz, Q, 0.95); this.spot(this.chests, hx - 8, y + 0.15, hz + 5.4, Q); this.spot(this.loot, hx + 5, y + 0.15, hz - 5.5, 0); this.spot(this.loot, hx - 7, y + 0.15, hz - 5, 0);
      for (const [dx, dz, t] of [[-7.5, -1.5, 'crate'], [-8, 0.2, 'crate'], [7, 6.2, 'barrel'], [7, -6.2, 'barrel']] as [number, number, string][]) this.prop(t, hx + dx, y + 0.12, hz + dz, 0, 1, pick(r, [0xff7a2e, 0x2f7fe0, 0xc9a468]));
    }
    put('plane', 10.5, 18.5, -Q * 0.6, 1, 0xffffff, 0.05); put('plane', n - 2, 9, 0, 1.1, 0xffffff, 0.05);
    for (const [a, b] of [[10, 8], [10.6, 8.2], [10.3, 8.9], [11, 26], [9, 27.4]]) put(r() < 0.5 ? 'crate' : 'barrel', a, b, r() * 3, 1, pick(r, [0xff7a2e, 0x2f7fe0]), 0.05);
    for (const b of [3, 11, 19, 27]) put('streetlight', n - 4.3, b, -Q);
    this.spot(this.chests, X(n - 2) + 2.6, y + 0.05, Z(9), 0); this.spot(this.loot, X(10.5), y + 0.1, Z(20.5), 0);
    void at;
  }
  /** a container yard: rows of them stacked up to four high with alleys between, three cranes over the top, and a shed at each end */
  private cargo(p: Poi, build: Build) {
    const r = this.r, { n, m, y, X, Z, put } = this.plot(p), hue = [0xe2433a, 0x2f7fe0, 0xff8a1e, 0x1fb5a8, 0xf7f8fa, 0xffc61e, 0x5a6b7d];
    for (let b = 1; b < m; b += 2) for (let a = 1; a < n; a += 2) put('paving', a, b);
    for (let row = 0; row < 7; row++) for (let c = 0; c < 9; c++) {
      const a = 1.6 + row * 3.7, b = 1.5 + c * 2.35; if (c === 4 || (row === 3 && c > 2 && c < 6) || r() < 0.16) continue;
      const up = [1, 2, 1, 3, 2, 4, 1, 2][Math.floor(r() * 8)], open = r() < 0.42;
      for (let h = 0; h < up; h++) put(h === 0 && open ? 'cargoO' : 'cargo', a, b, 0, 1, pick(r, hue), 0.1 + h * 3.2);
      if (open && r() < 0.5) this.spot(r() < 0.45 ? this.chests : this.loot, X(a), y + 0.26, Z(b), 0);
      if (r() < 0.34) this.spot(r() < 0.3 ? this.chests : this.loot, X(a), y + 0.14 + up * 3.2, Z(b), 0);
    }
    for (const [a, b, t] of [[5.3, 11.6, 3], [n - 5.2, 12.2, 1], [13, 11.2, 0]]) { put('crane', a, b, t * Math.PI / 2); this.lifts.push({ x: X(a) + 6, z: Z(b) + 6, r: 1.5, y0: y, y1: y + 19 }); this.spot(this.loot, X(a) + 3, y + 16.6, Z(b), 0); }
    for (const [a, b] of [[2, 12], [n - 2, 11], [13, 2], [13, m - 2]]) put('streetlight', a, b, 0);
    build(2, [3, 4], [4, 5], [1, 2], { open: true, rmin: 58 });
  }
  private ruin(p: Poi, st: Style) {
    // the abbey: a roofless nave with arches down both sides, its west front standing three storeys
    const r = this.r, w = 4, d = 9, at = this.claimAt(p.x, p.z, w, d), { i, j, k } = at;
    for (let b = 0; b < d; b++)
      for (let a = 0; a < w; a++) if (r() < 0.86) this.put('floor', i + a, j, k + b, 0, 'stone', 'solid', 0xc9c3b2);
    for (let b = 0; b < d; b++)
      for (const s of [0, w]) {
        const hgt = b < 2 ? 3 : 1 + Math.floor(r() * 2.4);
        for (let f = 0; f < hgt; f++) this.put('wall', i + s, j + f, k + b, 1, 'stone', f === 0 ? (b % 3 === 1 ? 'arch' : 'window') : r() < 0.5 ? 'arch' : 'window', pick(r, st.tints));
      }
    for (let a = 0; a < w; a++) {
      for (let f = 0; f < 3; f++) this.put('wall', i + a, j + f, k, 0, 'stone', f === 0 && (a === 1 || a === 2) ? 'arch' : f === 1 ? 'window' : 'arch', st.tints[0]);
      if (a < 2) this.put('wall', i + a, j, k + d, 0, 'stone', 'window', st.tints[0]);
    }
    this.put('floor', i, j + 1, k, 0, 'stone', 'solid', 0xc9c3b2);
    this.put('floor', i + 3, j + 1, k, 0, 'stone', 'solid', 0xc9c3b2);
    this.put('ramp', i, j, k + 1, 2, 'stone', 'stair', 0xc9c3b2);
    this.spot(this.chests, i * G - HALF + 2, (j + 1) * H, k * G - HALF + 2, 0);
    this.spot(this.chests, (i + 3) * G - HALF + 2, (j + 1) * H, k * G - HALF + 2, 0);
    this.spot(this.chests, (i + 2) * G - HALF, j * H, (k + d - 1) * G - HALF, Math.PI);
    for (let q = 0; q < 5; q++) this.spot(this.loot, (i + 1 + r() * 2) * G - HALF, j * H, (k + 1 + r() * 6) * G - HALF, 0);
    for (let q = 0; q < 16; q++) this.scatterProp(p, pick(r, ['grave', 'grave', 'rubble']), 24, 48, [0xcfc9ba]);
  }

  private applyPads() {
    // every outside door gets a doorstep at its own floor's height, so the ground comes up to meet it
    const floors = this.pads.slice(), inside = (x: number, z: number) => floors.find((p) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1);
    for (const q of this.pieces) if (q.kind === 'wall' && (q.v === 'door' || q.v === 'arch' || q.v === 'shop')) {
      const x = q.i * G - HALF + (q.rot ? 0 : 2), z = q.k * G - HALF + (q.rot ? 2 : 0), y = q.j * H;
      const a = inside(x + (q.rot ? 1.5 : 0), z + (q.rot ? 0 : 1.5)), b = inside(x - (q.rot ? 1.5 : 0), z - (q.rot ? 0 : 1.5));
      if (!!a === !!b || Math.abs((a ?? b)!.y - y) > 0.2) continue;
      const sd = a ? -1 : 1, px = x + (q.rot ? sd * 2.1 : 0), pz = z + (q.rot ? 0 : sd * 2.1);
      if (this.waterAt(px, pz) < -90) this.pads.push({ x0: px - 1.7, z0: pz - 1.7, x1: px + 1.7, z1: pz + 1.7, y: y - 0.04 });
    }
    const acc = new Float32Array(N * N), wt = new Float32Array(N * N), mx = new Float32Array(N * N);
    const own = new Set(floors);
    for (const p of this.pads)
      this.each(p.x0 - 11, p.z0 - 11, p.x1 + 11, p.z1 + 11, (x, z, i) => {
        const dx = Math.max(p.x0 - x, 0, x - p.x1), dz = Math.max(p.z0 - z, 0, z - p.z1), d = Math.hypot(dx, dz);
        const w = 1 - sstep(2, 11, d);
        if (w <= 0) return;
        // (under a house its own floor has the say: with a neighbour close by on another level, the ground used to come up through the kitchen;
        // and before a door the doorstep has it, whoever lives next door)
        const q = d < 0.75 ? (own.has(p) ? 1e8 : 1e6) : w >= 1 ? 1e4 : w * w;
        acc[i] += p.y * q;
        wt[i] += q;
        mx[i] = Math.max(mx[i], w);
      });
    for (let i = 0; i < N * N; i++) if (wt[i] > 0) this.h[i] = lerp(this.h[i], acc[i] / wt[i], mx[i]);
  }

  // ------------------------------------------------------------------------------- ground colour
  private paint() {
    const road = new Float32Array(SIZE * SIZE);
    for (const pts of this.roads)
      for (let q = 0; q < pts.length - 1; q++)
        for (let f = 0; f < 3; f++) {
          const px = lerp(pts[q].x, pts[q + 1].x, f / 3), pz = lerp(pts[q].z, pts[q + 1].z, f / 3);
          for (let z = Math.floor(pz - 7); z <= pz + 7; z++)
            for (let x = Math.floor(px - 7); x <= px + 7; x++) {
              const a = x + HALF, b = z + HALF;
              if (a < 0 || b < 0 || a >= SIZE || b >= SIZE) continue;
              // (how near the middle of the road: even out to either side, so the shader can rule a clean edge and its lines)
              const w = 1 - Math.hypot(x + 0.5 - px, z + 0.5 - pz) / 6.4;
              road[b * SIZE + a] = Math.max(road[b * SIZE + a], w);
            }
        }
    const mix3 = (a: number[], b: number[], t: number) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const lush = [112, 164, 68], gold = [140, 178, 80], deep = [74, 128, 62];
    // inside a place that has its own streets there's no road but those
    const plots = POIS.filter((p) => GATES[p.kind]).map((p) => { const [n, m] = SPAN[p.kind], [x, z] = snap(p, n, m); return [x - n * 2, z - m * 2, x + n * 2, z + m * 2]; });
    // what changes slowly is worked out every four metres and read off between
    const C = 4, W = SIZE / C + 2, slow = (f: (x: number, z: number) => number) => { const g = new Float32Array(W * W); for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) g[b * W + a] = f(a * C - HALF, b * C - HALF); return (x: number, z: number) => { const u = (x + HALF) / C, v = (z + HALF) / C, i = u | 0, k = v | 0, s = u - i, t = v - k, q = k * W + i; return (g[q] * (1 - s) + g[q + 1] * s) * (1 - t) + (g[q + W] * (1 - s) + g[q + W + 1] * s) * t; }; };
    const N1 = slow((x, z) => fbm(x / 90, z / 90, 3, 50)), WOOD = slow((x, z) => this.woodland(x, z)), streets = POIS.filter((p) => p.kind === 'cog');
    for (let b = 0; b < SIZE; b++)
      for (let a = 0; a < SIZE; a++) {
        const x = a - HALF + 0.5, z = b - HALF + 0.5, o = (b * SIZE + a) * 4, hh = this.heightAt(x, z);
        // (out under the sea there's only sand)
        if (hh < -6) { this.splat[o + 1] = 255; this.tone[o] = 112; this.tone[o + 1] = 168; this.tone[o + 2] = 54; continue; }
        const sl = this.slopeAt(x, z);
        const n1 = N1(x, z), n2 = fbm(x / 17, z / 17, 3, 51);
        // forest floor in the woods, heather on the western moor and the shoulders of the Beacon
        const wood = WOOD(x, z);
        let town = 0;
        for (const p of streets) {
          const d = Math.hypot(x - p.x, z - p.z);
          town = Math.max(town, 1 - sstep(p.r * 0.56 - 1, p.r * 0.56 + 1, d));
        }
        // (beaches are for the sea: up a river there's only a strip of it at the water's edge)
        const sand = Math.max(1 - sstep(1.7, 3.1, hh + (n2 - 0.5) * 1.6 + 1.7 * (1 - sstep(610, 730, Math.hypot(x, z)))), 0);
        const near = plots.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1) ? 0 : Math.max(road[b * SIZE + a] * (1 - town), 0), path = sstep(0.4, 0.5, near);
        const brook = this.wet[Math.round(z + HALF) * N + Math.round(x + HALF)] !== -32768 ? 1 : 0;
        this.splat[o] = clamp(near) * 255;
        this.splat[o + 1] = Math.max(sand, brook * 0.85) * 255;
        this.splat[o + 2] = wood * 255 * (1 - sand) * (1 - brook);
        this.splat[o + 3] = town * (1 - sand) * 255;
        let c = mix3(lush, gold, sstep(0.46, 0.66, n1));
        c = mix3(c, deep, wood * 0.8);
        const v0 = 0.97 + n2 * 0.06, L = this.lands(x, z);
        let bare = 1;
        if (L.snow) (c = mix3(c, [238, 243, 250], sstep(0.35, 0.6, L.snow + (n2 - 0.5) * 0.3))), (bare *= 1 - sstep(0.25, 0.55, L.snow));
        if (L.desert) { const k = sstep(0.3, 0.6, L.desert + (n2 - 0.5) * 0.3); (this.splat[o + 1] = Math.max(this.splat[o + 1], k * 255 * (1 - path * 0.6))), (this.splat[o + 2] *= 1 - k), (c = mix3(c, [196, 160, 96], k)), (bare *= 1 - k * 0.97); }
        if (L.marsh) (c = mix3(c, hh < 0.6 ? [96, 132, 84] : [116, 164, 88], L.marsh)), (this.splat[o + 1] *= 1 - L.marsh);
        if (L.petal) c = mix3(c, n1 > 0.53 ? [236, 170, 192] : [132, 186, 88], L.petal * 0.9);
        if (L.ash) (c = mix3(c, [74, 64, 88], L.ash)), (bare *= 1 - L.ash * 0.9), (this.splat[o + 2] *= 1 - L.ash);
        if (L.burn) { const k = sstep(0.25, 0.6, L.burn + (n2 - 0.5) * 0.3), d = Math.hypot(x - 450, z - 190); (c = mix3(c, d < 34 ? [96, 40, 26] : [72, 62, 70], k)), (bare *= 1 - k), (this.splat[o + 2] *= 1 - k); }
        if (L.prism) (c = mix3(c, [104, 112, 190], L.prism)), (bare *= 1 - L.prism * 0.6), (this.splat[o + 2] *= 1 - L.prism);
        if (L.candy) (c = mix3(c, n1 > 0.54 ? [248, 178, 212] : [150, 222, 162], L.candy * 0.92)), (this.splat[o + 2] *= 1 - L.candy);
        if (L.elder) c = mix3(c, [70, 146, 66], L.elder * 0.9);
        if (L.autumn) c = mix3(c, [206, 152, 60], L.autumn * 0.85);
        // the city's own streets, as they show on the map
        const ci = Math.floor((x + HALF) / G) - this.town[0], ck = Math.floor((z + HALF) / G) - this.town[1];
        if (ci >= 0 && ck >= 0 && ci < 26 && ck < 26) { const st = [8, 9, 16, 17].includes(ci) || [8, 9, 16, 17].includes(ck); (c = st ? [66, 73, 82] : [170, 177, 182]), (bare = 0), (this.splat[o] = this.splat[o + 2] = 0); }
        const v = L.snow ? lerp(v0, 1, Math.min(1, L.snow * 2)) : v0;
        this.tone[o] = clamp(c[0] * v, 0, 255);
        this.tone[o + 1] = clamp(c[1] * v, 0, 255);
        this.tone[o + 2] = clamp(c[2] * v, 0, 255);
        // alpha: how much grass grows here
        const rock = sstep(0.62, 0.95, sl);
        if (brook) (this.tone[o] *= 0.62), (this.tone[o + 1] *= 0.68), (this.tone[o + 2] *= 0.66);
        this.tone[o + 3] = (1 - brook) * bare * clamp((1 - path * 1.2) * (1 - sand * 1.4) * (1 - rock) * (1 - town * 0.92) * (0.5 + 0.5 * sstep(0.44, 0.56, n1)) * (1 - wood * 0.45)) * 255;
      }
    for (const p of this.pads)
      this.each(p.x0 - 0.5, p.z0 - 0.5, p.x1 + 0.5, p.z1 + 0.5, (x, z) => {
        const a = Math.floor(x + HALF), b = Math.floor(z + HALF);
        if (a < SIZE && b < SIZE) this.tone[(b * SIZE + a) * 4 + 3] = 0;
      });
  }

  woodland(x: number, z: number): number {
    const pw = Math.exp(-((x / K - 100) ** 2 + (z / K + 362) ** 2) / (2 * 120 ** 2)) * 0.34;
    return sstep(0.56, 0.66, fbm(x / 74, z / 74, 3, 60) + pw);
  }

  // ------------------------------------------------------------------------------- what grows
  private wild() {
    const r = this.r;
    const ok = (x: number, z: number, pad = 1) => this.cellFree(x, z, pad) && this.splatAt(x, z, 0) < 0.42 && this.splatAt(x, z, 3) < 0.4 && !this.lifts.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + 2.6);
    for (const l of this.late) {
      for (let t = 0; t < 30; t++) {
        const a = r() * 6.283, q = lerp(l.a, l.b, r()), x = l.p.x + Math.cos(a) * q, z = l.p.z + Math.sin(a) * q;
        if (!this.cellFree(x, z, 0) || this.heightAt(x, z) < 1.5 || this.slopeAt(x, z) > 0.35) continue;
        if (this.props.some((p) => Math.abs(p.x - x) < 2.4 && Math.abs(p.z - z) < 2.4)) continue;
        this.prop(l.t, x, null, z, Math.floor(r() * 4) * (Math.PI / 2) + (l.t === 'hay' || l.t === 'barrel' ? r() : 0), 1, pick(r, l.tints));
        break;
      }
    }
    // trees on a jittered grid: pines high and north, broadleaf inland, wind-bent birch on the moor
    const leaf = [0x6fb23e, 0x86c04a, 0x5fa03c, 0x9cc84a, 0x79b548], pine = [0x3f8a5a, 0x4b9460, 0x36805c], birch = [0xa9cf52, 0xc4d65a, 0x8fc04a], fall = [0xe08a2e, 0xd9602a, 0xe8b23e, 0xc9482e];
    for (let gz = -HALF + 24; gz < HALF - 24; gz += 7)
      for (let gx = -HALF + 24; gx < HALF - 24; gx += 7) {
        const x = gx + (r() - 0.5) * 6.2, z = gz + (r() - 0.5) * 6.2, h = this.heightAt(x, z);
        const roll = r(), kind = r(), size = r();
        const M = this.lands(x, z), odd = Math.max((M.snow ?? 0) * 0.2, (M.petal ?? 0) * 0.3, (M.marsh ?? 0) * 0.24);
        if ((h < 3 && !M.marsh) || h < -0.8 || this.slopeAt(x, z) > 0.62) continue;
        const w = this.woodland(x, z);
        // (thicker in the woods, a scatter everywhere else, and a line of them along the water)
        const bank = this.nearWater(x, z) ? 0.3 : 0;
        if (roll > 0.045 + w * 0.66 + odd + bank || !ok(x, z)) continue;
        const north = sstep(60, -220, z / K) * 0.75 + sstep(18, 40, h) * 0.5, L = this.lands(x, z);
        if ((L.desert ?? 0) > 0.35 || (L.ash ?? 0) > 0.2) continue;
        if ((L.snow ?? 0) > 0.4) { this.prop('pine', x, h - 0.15, z, r() * 6.28, 0.85 + size * 0.8, pick(r, [0xdbe8f0, 0xc3d8e2, 0x8fb5b0])); continue; }
        if ((L.petal ?? 0) > 0.3) { this.prop('cherry', x, h - 0.1, z, r() * 6.28, 0.9 + size * 0.5, pick(r, [0xf6a8c4, 0xf9c3d6, 0xf08fb2, 0xfde0ea])); continue; }
        if ((L.marsh ?? 0) > 0.3) { if (size > 0.5) this.prop('mangrove', x, h, z, r() * 6.28, 0.85 + size * 0.4, 0xffffff); continue; }
        if ((L.burn ?? 0) > 0.2 || (L.prism ?? 0) > 0.45) continue;
        if ((L.candy ?? 0) > 0.35) { if (size > 0.45) this.prop(kind < 0.5 ? 'cherry' : 'oak', x, h - 0.1, z, r() * 6.28, 0.8 + size * 0.4, pick(r, [0xffb0d4, 0x9fe6cf, 0xc9b0ff, 0xffe08a])); continue; }
        if ((L.elder ?? 0) > 0.35) { this.prop(kind < 0.55 ? 'pine' : 'oak', x, h - 0.15, z, r() * 6.28, 1.15 + size * 0.95, pick(r, [0x2f8a4c, 0x3f9a55, 0x57ad4a])); continue; }
        if ((L.autumn ?? 0) > 0.35) { this.prop(kind < 0.3 ? 'birch' : 'oak', x, h - 0.15, z, r() * 6.28, 0.8 + size * 0.7, pick(r, fall)); continue; }
        if (kind < north) this.prop('pine', x, h - 0.15, z, r() * 6.28, 0.8 + size * 0.75, pick(r, pine));
        else if (kind > 0.8) this.prop('birch', x, h - 0.1, z, r() * 6.28, 0.8 + size * 0.5, pick(r, birch));
        else this.prop('oak', x, h - 0.15, z, r() * 6.28, 0.75 + size * 0.65, pick(r, leaf));
      }
    for (let t = 0; t < 3600; t++) {
      const x = (r() - 0.5) * 1200, z = (r() - 0.5) * 1200, h = this.heightAt(x, z), q = r(), sl = this.slopeAt(x, z), L = this.lands(x, z);
      if ((L.marsh ?? 0) > 0.4 && h < 0.5 && h > -1.1 && q < 0.75) { this.prop(h < -0.15 ? 'lilies' : 'reeds', x, h < -0.15 ? 0 : h, z, r() * 6, 0.8 + r() * 0.6); continue; }
      if (h < 0.4 || (!ok(x, z, 1) && !((L.desert ?? 0) > 0.4 && this.cellFree(x, z, 1)))) continue;
      if ((L.desert ?? 0) > 0.4) { if (q < 0.22) this.prop('cactus', x, h - 0.1, z, r() * 6, 0.7 + r() * 0.7); else if (q < 0.4) this.prop('rock', x, h - 0.25, z, Math.floor(r() * 4) * 1.5708, 0.6 + r() * 1.8, pick(r, [0xe0b27c, 0xd99a72])); else if (q < 0.5) this.prop('palm', x, h - 0.15, z, r() * 6.28, 0.9 + r() * 0.4, 0x86a648); continue; }
      if ((L.snow ?? 0) > 0.45 && q < 0.5) { if (q < 0.14) this.prop('icicle', x, h, z, r() * 6, 0.7 + r() * 0.7); else if (q < 0.3) this.prop('bush', x, h - 0.1, z, r() * 6.28, 0.7 + r() * 0.6, 0xdfeaf2); continue; }
      if ((L.ash ?? 0) > 0.3) { if (q < 0.7) this.prop('shard', x, h, z, r() * 6, 0.5 + r() * 0.8, pick(r, [0xb48aff, 0x8a7aff, 0xe08aff])); continue; }
      if ((L.burn ?? 0) > 0.35) { if (q < 0.3 && sl < 0.8) this.prop('rock', x, h - 0.3, z, Math.floor(r() * 4) * 1.5708, 0.7 + r() * 2.2, pick(r, [0x5a5058, 0x6a5e66, 0x4a4248])); continue; }
      if ((L.prism ?? 0) > 0.35) { if (q < 0.4) this.prop('shard', x, h, z, r() * 6, 0.5 + r() * 1.1, pick(r, [0x46e0d2, 0xe46cf0, 0x6b8cff])); continue; }
      if ((L.marsh ?? 0) > 0.4 && q < 0.2) { this.prop('toadstool', x, h, z, r() * 6, 0.35 + r() * 0.9, pick(r, [0xd9573f, 0xe6893e, 0x9a5ab8])); continue; }
      if (q < 0.42) {
        if (h > 3 && sl < 0.6) this.prop('bush', x, h - 0.1, z, r() * 6.28, 0.7 + r() * 0.8, pick(r, [0x6fb23e, 0x86c04a, 0x5fa03c]));
      } else if (q < 0.5 + sl * 0.3) this.prop('rock', x, h - 0.25, z, Math.floor(r() * 4) * 1.5708, 0.6 + r() * r() * 2.2, pick(r, [0xe8e2d4, 0xd9d2c4, 0xcfcabf]));
      else if (q < 0.7 && h < 3.2 && h > 1.4) this.prop('palm', x, h - 0.15, z, r() * 6.28, 0.8 + r() * 0.5, 0x86a648);
    }
    // loot lying about, and chests tucked behind rocks
    for (let t = 0; t < 1400 * K * K && this.loot.length < 760 * K * K; t++) {
      const p = pick(r, POIS), a = r() * 6.28, q = r() * p.r * 1.15, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q;
      if (this.cellFree(x, z, 0) && this.heightAt(x, z) > 1.8) this.spot(this.loot, x, this.heightAt(x, z), z, 0);
    }
    for (let t = 0; t < 400 && t < 68 * K * K; t++) {
      const x = (r() - 0.5) * 1050 * K, z = (r() - 0.5) * 1050 * K, h = this.heightAt(x, z);
      if (h > 3 && this.slopeAt(x, z) < 0.4 && ok(x, z)) this.spot(this.chests, x, h, z, r() * 6.28);
    }
  }

  // ------------------------------------------------------------------------------- homes
  private readonly r2 = rng(4711);
  /** linings, floors, curtains and what hangs: seen but not touched, and gone when the wall or floor they're on goes */
  readonly trims: PropSpec[] = [];
  /** every floor of every house gets a purpose, and furniture against the walls it really has */
  private homes() {
    const r = this.r2, at = new Map<string, PieceSpec>();
    for (const p of this.pieces) { const q = (p.kind === 'wall' ? `w${p.rot & 1}` : p.kind === 'floor' ? 'f' : 'r') + `,${p.i},${p.j},${p.k}`; if (!at.has(q)) at.set(q, p); }
    const wood = [0xb98653, 0xa9744a, 0xc99a66, 0x8a5a3c, 0x7a4a34], cloth = [0xb8483a, 0x2f6f7c, 0xc98a2a, 0x4f6a8c, 0x7c4a6a, 0x5c7a4a, 0xc9705a, 0x3f7d6a];
    const paper = [0xc3dad0, 0xf0d9b8, 0xd6c2da, 0xb4cde0, 0xf2cfba, 0xd8dcaa, 0xe6ae96, 0x9cc2b8, 0xeacd86, 0xb9c4a0], joinery = [0x4f8a80, 0x3c5f86, 0xefe4cc, 0x7a9a62, 0xb8604e, 0xd9b35a, 0x8fb6c0];
    const SIZES: Record<string, [number, number]> = { hearth: [1.9, 0.5], range: [1.28, 0.66], counter: [1.86, 0.64], dresser: [1.58, 0.48], wardrobe: [1.32, 0.6], desk: [1.4, 0.68], settle: [1.72, 0.62], workbench: [1.84, 0.7], clock: [0.56, 0.38], sacks: [1.2, 0.66], casks: [1.7, 0.78], shelf: [1.8, 0.46], bed: [1.3, 2.1], pot: [0.5, 0.5], bath: [1.75, 0.82], basin: [0.7, 0.5], pegs: [1.2, 0.2], ...Object.fromEntries(Object.entries(HOME).filter(([, q]) => q[0]).map(([n, q]) => [n, [q[0], q[1]]])) };
    // (what would stand in front of a window)
    const TALL = new Set(['hearth', 'dresser', 'wardrobe', 'clock', 'shelf', 'casks', ...Object.entries(HOME).filter(([n, q]) => q[2] > 1.06 && !['sinku', 'desk2', 'lampf', 'plantb', 'globe', 'scope', 'easel', 'mannq'].includes(n)).map(([n]) => n)]);
    const FAB = new Set(['settle', 'pot', 'bed', 'sofa', 'armch', 'bench', 'stoolb', 'bed4', 'bunk', 'screenf', 'divan', 'mannq', 'rail', 'umbr', 'washt', 'toyb', 'loo', 'shower']), JOIN = new Set(['sinku', 'cupw', 'isle', 'larder', 'counter', 'fridge', 'fcab', 'arcad', 'dollh', 'dispc', 'till', 'barc', 'barb']);
    // what belongs together: how near the second likes to be to the first
    const PAIR: Record<string, [string[], number]> = { bedsd: [['bed', 'bed4'], 1.15], armch: [['sofa', 'hearth2', 'hearth', 'stoveb', 'telly'], 2.2], lampf: [['sofa', 'armch', 'desk2'], 1.4], mannq: [['sewin', 'rail', 'mannq'], 1.4], fcab: [['desk2', 'fcab'], 1.2], bookc: [['bookc'], 1.8], barb: [['barb'], 1.9], shelv2: [['shelv2'], 1.8], larder: [['larder'], 1.8], fridge: [['range', 'sinku', 'counter'], 1.4], wardrobe: [['bed', 'bed4'], 2.4], pile: [['bookc', 'desk', 'armch'], 1.2], umbr: [['bench'], 1], boots: [['bench', 'wardrobe'], 1] };
    const LINED = new Set(['plaster', 'planks', 'brick', 'stone', 'ribs', 'panel']), HOLES = new Set(['solid', 'window', 'door', 'arch', 'shop']), house = new Map<string, { pub: string; paint: number; join: number; oak: number }>();
    const trim = (t: string, x: number, y: number, z: number, yaw: number, tint: number, on: string) => void this.trims.push({ t, x, y, z, yaw, s: 1, tint, on });
    for (const R of this.rooms) {
      if (R.roof) continue;
      const y = R.j * H, busy: number[][] = [], first = this.props.length, X = X2, fab = pick(r, cloth), hk = R.i + ',' + R.k, HS = house.get(hk) ?? house.set(hk, { pub: r() < 0.5 ? 'A' : 'B', paint: pick(r, paper), join: pick(r, joinery), oak: pick(r, wood) }).get(hk)!, oak = HS.oak;
      const open = (x: number, z: number, a: number, b: number) => !busy.some((q) => Math.abs(q[0] - x) < q[2] + a + 0.04 && Math.abs(q[1] - z) < q[3] + b + 0.04);
      // kept clear: the stair, the foot of it and its head, both sides of every doorway, chests and loot
      for (const u of [R.stair, R.well]) if (u) busy.push([X(u[0]) + 2, X(u[1]) + 2, 2, 2]);
      if (R.stair) busy.push([X(R.stair[0]) + 2 - R.stair[2] * 2.9, X(R.stair[1]) + 2 - R.stair[3] * 2.9, R.stair[2] ? 0.9 : 2, R.stair[3] ? 0.9 : 2]);
      if (R.well) busy.push([X(R.well[0]) + 2 + R.well[2] * 2.9, X(R.well[1]) + 2 + R.well[3] * 2.9, R.well[2] ? 0.9 : 2, R.well[3] ? 0.9 : 2]);
      const inside = (q: Spot) => Math.abs(q.y - y) < 1 && q.x > X(R.i) && q.x < X(R.i + R.w) && q.z > X(R.k) && q.z < X(R.k + R.d);
      for (const q of this.chests) if (inside(q)) busy.push([q.x, q.z, 0.75, 0.75], [q.x + Math.sin(q.yaw) * 1.1, q.z + Math.cos(q.yaw) * 1.1, 0.6, 0.6]);
      const lying = this.loot.filter(inside).map((q) => ({ q, b: [q.x, q.z, 0.6, 0.6] }));
      for (const e of lying) busy.push(e.b);
      const J = R.j, sides = (a: number, b: number) => [[0, 0, 0, 1, `w0,${a},${J},${b}`], [0, 1, 0, -1, `w0,${a},${J},${b + 1}`], [1, 0, 1, 0, `w1,${a},${J},${b}`], [1, 1, -1, 0, `w1,${a + 1},${J},${b}`]].map(([rot, far, nx, nz, on]) => ({ q: at.get(on as string), x: rot ? X(a + (far as number)) : X(a) + 2, z: rot ? X(b) + 2 : X(b + (far as number)), nx: nx as number, nz: nz as number, yaw: Math.atan2(nx as number, nz as number), on: on as string }));
      const ways: [number, number][] = [];
      for (const c of R.cells) for (const s of sides(c.a, c.b)) if (s.q && (s.q.v === 'door' || s.q.v === 'arch')) { const l = s.q.v === 'door' ? 0.95 : 1.6; busy.push([s.x + s.nx * 0.8, s.z + s.nz * 0.8, s.nx ? 0.8 : l, s.nx ? l : 0.8]); ways.push([s.x + s.nx * 0.9, s.z + s.nz * 0.9]); }
      if (R.stair) ways.push([X(R.stair[0]) + 2 - R.stair[2] * 2.7, X(R.stair[1]) + 2 - R.stair[3] * 2.7]);
      if (R.well) ways.push([X(R.well[0]) + 2 + R.well[2] * 2.7, X(R.well[1]) + 2 + R.well[3] * 2.7]);
      const rooms = new Map<string, Room['cells']>();
      for (const c of R.cells) if (!c.hole && !c.up) (rooms.get(c.l) ?? rooms.set(c.l, []).get(c.l)!).push(c);
      const suite = new Map<string, { kit: (typeof ROOMS)[string][number]; paint: number }>();
      for (const l of new Set(R.cells.map((c) => c.l))) { const K = ROOMS[l]; if (!K) continue; const own = K.filter((q) => q.in?.includes(R.kind)), any = K.filter((q) => !q.in && !q.not?.includes(R.kind)), from = own.length && (r() < 0.7 || !any.length) ? own : any.length ? any : K; suite.set(l, { kit: pick(r, from), paint: 'LHD'.includes(l) ? HS.paint : pick(r, paper) }); }
      // the walls lined and the floors laid, room by room
      for (const c of R.cells) {
        const q = suite.get(c.l);
        if (!q) continue;
        // (rooms that open into one another are papered alike)
        const lin = q.kit.lin && ('LHD'.includes(c.l) ? HS.pub : q.kit.lin[(R.i * 3 + R.j + c.l.charCodeAt(0)) % q.kit.lin.length]);
        for (const s of sides(c.a, c.b)) if (s.q && HOLES.has(s.q.v)) {
          if (lin && LINED.has(s.q.skin)) trim(`lin${lin}_${s.q.v}`, s.x, y, s.z, s.yaw, q.paint, s.on);
          if (s.q.v === 'window' && !c.hole && !c.up && 'LDBCEFNSQOJ'.includes(c.l)) trim('curt', s.x, y, s.z, s.yaw, fab, s.on);
        }
        if (q.kit.fl && !c.hole && (q.kit.fl !== 'flP' || HS.pub === 'A')) trim(q.kit.fl, X(c.a) + 2, y, X(c.b) + 2, ((c.a + c.b) & 1) * (q.kit.fl === 'flP' ? Math.PI / 2 : 0), q.kit.fl === 'flC' ? fab : q.kit.fl === 'flT' ? pick(r, [HS.join]) : 0xffffff, `f,${c.a},${J},${c.b}`);
      }
      const rugs: [number, number][] = [];
      for (const [l, cells] of rooms) {
        const su = suite.get(l);
        if (!su) continue;
        const kit = su.kit;
        const slots: { x: number; z: number; nx: number; nz: number; yaw: number; on: string; solid: boolean; fl: string; u: number }[] = [], done: { t: string; x: number; z: number }[] = [], mine = this.props.length, held = busy.length;
        for (const c of cells) for (const s of sides(c.a, c.b)) if (s.q && (s.q.v === 'solid' || s.q.v === 'window' || s.q.v === 'shop')) for (const u of [-1, 1]) slots.push({ x: s.x, z: s.z, nx: s.nx, nz: s.nz, yaw: s.yaw, on: s.on, solid: s.q.v === 'solid', fl: `f,${c.a},${J},${c.b}`, u });
        const place = (t: string): boolean => {
          const [sw, sd] = SIZES[t], gap = t === 'bed' || t === 'bed4' || t === 'bunk' ? 0.2 : 0.24, v = gap + sd / 2;
          let best: (typeof slots)[0] | null = null, bx = 0, bz = 0, bs = -1e9;
          for (const s of slots) {
            if (TALL.has(t) && !s.solid) continue;
            if (t === 'bed' && !s.solid && r() < 0.6) continue;
            const o = s.u * (2 - 0.14 - sw / 2 - (t === 'bed' ? 0 : 0.04)) * (sw < 1 ? 0.9 : 1), x = s.x + s.nx * v + (s.nx ? 0 : o), z = s.z + s.nz * v + (s.nx ? o : 0);
            if (!open(x, z, s.nx ? sd / 2 : sw / 2, s.nx ? sw / 2 : sd / 2)) continue;
            // what belongs together stands together: counters by the stove, seats where they face the fire
            let k = r() * 2;
            for (const q of done) {
              const D = Math.hypot(q.x - x, q.z - z), kitchen = (w: string) => w === 'range' || w === 'counter' || w === 'sinku';
              if (kitchen(t) && kitchen(q.t)) k += D < 2.3 ? 4 : -D * 0.3;
              const pr = PAIR[t];
              if (pr?.[0].includes(q.t)) k += 4 - Math.abs(D - pr[1]) * 1.6;
              if ((t === 'settle' || t === 'sofa' || t === 'divan') && (q.t === 'hearth' || q.t === 'hearth2' || q.t === 'telly' || q.t === 'stoveb')) { const f = (q.x - x) * s.nx + (q.z - z) * s.nz; k += f > 0.8 ? 4 - Math.abs(D - 3) : -2; }
              if (t === 'wardrobe' && q.t === 'bed') k += D < 3.2 ? 1.5 : 0;
              if (t === q.t && (t === 'bed' || t === 'shelf')) k += s.nx * 0 + (D < 3 ? 1.5 : 0);
            }
            if (k > bs) (bs = k), (best = s), (bx = x), (bz = z);
          }
          if (!best) return false;
          busy.push([bx, bz, best.nx ? sd / 2 : sw / 2, best.nx ? sw / 2 : sd / 2]);
          done.push({ t, x: bx, z: bz });
          const tint = (w: string) => (w === 'hearth2' ? su.paint : FAB.has(w) ? fab : JOIN.has(w) ? HS.join : w === 'hearth' ? 0xb9694f : w === 'bath' || w === 'basin' ? 0xf4f1ea : oak);
          this.put2(t, bx, y, bz, best.yaw, tint(t), best.fl);
          // something to put a cup down on, in front of whoever sits there
          if (t === 'sofa' || t === 'divan') {
            const w = t === 'sofa' ? 'coffee' : 'lowt', [cw, cd] = SIZES[w], x = bx + best.nx * (sd / 2 + 0.42 + cd / 2), z = bz + best.nz * (sd / 2 + 0.42 + cd / 2), hx = best.nx ? cd / 2 : cw / 2, hz = best.nx ? cw / 2 : cd / 2;
            if (open(x, z, hx, hz) && cells.some((c) => x - hx > X(c.a) + 0.3 && x + hx < X(c.a) + 3.7 && z - hz > X(c.b) + 0.3 && z + hz < X(c.b) + 3.7)) { busy.push([x, z, hx, hz]); done.push({ t: w, x, z }); this.put2(w, x, y, z, best.yaw, oak, `f,${Math.floor((x + HALF) / G)},${J},${Math.floor((z + HALF) / G)}`); rug(x, z, best.yaw, best.fl); }
          }
          return true;
        };
        // the middle: a table laid for four, a counter, a billiard table, where there's room to walk all the way round; or a rug
        const rug = (x: number, z: number, yaw: number, on: string) => { if (rugs.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.75)) return; rugs.push([x, z]); trim('rug', x, y + 0.016, z, yaw, pick(r, cloth), on); };
        const want = [...(kit.mid ?? [])].filter((t) => t !== 'rug'), most = Math.max(1, Math.round(cells.length / ('WMIO'.includes(l) ? 1.7 : 3)));
        let set = 0, slot = 0;
        const middle = () => { for (const c of cells) {
          const x = X(c.a) + 2, z = X(c.b) + 2, fl = `f,${c.a},${J},${c.b}`, over = `f,${c.a},${J + 1},${c.b}`;
          let laid = '';
          for (let k = 0; k < want.length && set < most && !laid; k++) {
            const t = want[(slot + k) % want.length], [w, d] = t === 'round' ? [2.2, 2.2] : t === 'table6' ? [1.8, 1.9] : SIZES[t], q = r() < 0.5;
            for (const side of [q, !q]) {
              const hx = (side ? d : w) / 2, hz = (side ? w : d) / 2;
              // (what's lying there is moved to the side of it)
              const under = lying.filter((e) => Math.abs(e.b[0] - x) < hx + 0.9 && Math.abs(e.b[1] - z) < hz + 0.9), was = under.map((e) => [...e.b]);
              for (const e of under) e.b[0] = 1e6;
              if (laid || !open(x, z, hx + 0.3, hz + 0.3)) { under.forEach((e, n) => (e.b[0] = was[n][0])); continue; }
              under.forEach((e, n) => { const [ox, oz] = hx < hz ? [n & 1 ? -hx - 0.45 : hx + 0.45, 0] : [0, n & 1 ? -hz - 0.45 : hz + 0.45]; e.q.x = e.b[0] = x + ox; e.q.z = e.b[1] = z + oz; e.b[2] = e.b[3] = 0.4; });
              laid = t; set++; slot++;
              busy.push([x, z, hx, hz]); done.push({ t, x, z });
              this.put2(t, x, y, z, side ? Math.PI / 2 : 0, JOIN.has(t) ? HS.join : FAB.has(t) ? fab : oak, fl);
              if (t === 'round') { const a = r() * 6.28; for (const e of [0, 2.1, 4.2]) this.put2(r() < 0.5 ? 'stool' : 'chair', x + Math.sin(a + e) * 0.86, y, z + Math.cos(a + e) * 0.86, a + e + Math.PI, oak, fl); }
              if (t === 'barc' || t === 'isle') for (const e of [-0.55, 0.05, 0.6]) this.put2('stoolb', x + (side ? 0.68 : e), y, z + (side ? e : 0.68), 0, fab, fl);
              if (t !== 'billi') rug(x, z, side ? Math.PI / 2 : 0, fl);
            }
          }
          if (!laid && kit.mid?.includes('rug') && r() < 0.8) rug(x, z, r() < 0.5 ? 0 : Math.PI / 2, fl);
          if (at.has(over) && kit.ceil && (laid || cells.length < 3 || r() < 0.7)) { const t = laid === 'isle' && kit.ceil.includes('rackp') ? 'rackp' : pick(r, kit.ceil.filter((w) => w !== 'rackp')); if (t) trim(t, x, y, z, 0, 0xffffff, over); }
        } };
        // (it needs the room, so where there is a middle it goes in first)
        const early = want.length > 0 && (cells.length > 1 || 'DIWMQ'.includes(l));
        if (early) middle();
        for (const t of kit.must) place(t);
        for (let turn = 0; turn < (cells.length > 5 ? 2 : 1); turn++) for (let n = 0; n < Math.min(cells.length * 2 + 2, kit.may.length); n++) if (r() < 0.78) place(kit.may[n]);
        if (!early) middle();
        // if it can't be walked through any more, out it goes again, the last thing in first
        while (this.props.length > mine && !this.passes(R, at, first, ways)) { this.props.pop(); if (busy.length > held) busy.length = Math.max(held, busy.length - 1); if (this.props.length === mine) busy.length = held; }
        // on the walls between: nothing behind a wardrobe, cupboards over the worktops
        const tall = this.props.slice(mine).filter((p) => TALL.has(p.t)), low = this.props.slice(mine).filter((p) => p.t === 'sinku' || p.t === 'counter' || p.t === 'range');
        let hung = Math.floor(r() * 4);
        if (kit.wall) for (const c of cells) for (const s of sides(c.a, c.b)) {
          if (s.q?.v !== 'solid' || r() < 0.12) continue;
          const by = (p: PropSpec) => Math.abs((p.x - s.x) * s.nx + (p.z - s.z) * s.nz) < 0.8, off = (p: PropSpec) => (s.nx ? p.z - s.z : p.x - s.x), T = tall.filter(by).map(off).filter((o) => Math.abs(o) < 2.4), work = low.find((p) => by(p) && Math.abs(off(p)) < 1.6 && p.t !== 'range');
          let t = kit.wall[hung++ % kit.wall.length], o = 0;
          if (t === 'cupw') { if (!work) t = kit.wall.find((w) => w !== 'cupw') ?? 'ledge'; else o = off(work); }
          const half = t === 'garl' ? 1.7 : t === 'board' || t === 'cupw' || t === 'toolw' ? 0.95 : 0.72;
          if (T.some((q) => Math.abs(q - o) < half + 0.75)) { const free = [-1.1, 1.1].find((q) => half < 0.8 && T.every((e) => Math.abs(e - q) > half + 0.8)); if (free === undefined) continue; o = free; }
          trim(t, s.x + s.nx * 0.19 + (s.nx ? 0 : o), y + (t === 'picture' || t === 'helm' ? 0.12 : 0), s.z + s.nz * 0.19 + (s.nx ? o : 0), s.yaw, t === 'cupw' ? HS.join : t === 'shelfb' || t === 'ledge' ? oak : fab, s.on);
        }
      }
      // whatever lies on the floor lies where somebody can get to it
      this.passes(R, at, first, ways);
      const ok = this.walks.get(R)!.last!, nx = R.w * 8, nz = R.d * 8;
      for (const { q } of lying) {
        let best = 1e9, bx = q.x, bz = q.z;
        for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) if (ok[b * nx + a] === 2 && +(ok[b * nx + a + 1] === 2) + +(ok[b * nx + a - 1] === 2) + +(ok[(b + 1) * nx + a] === 2) + +(ok[(b - 1) * nx + a] === 2) > 2) { const x = X(R.i) + (a + 0.5) * 0.5, z = X(R.k) + (b + 0.5) * 0.5, d = Math.hypot(x - q.x, z - q.z); if (d < best) (best = d), (bx = x), (bz = z); }
        if (best > 0.4 && best < 1e9) (q.x = bx), (q.z = bz);
      }
    }
    // chimneys on the pitched roofs, near one end of the ridge
    for (const R of this.pitched) {
      const along = R.w <= R.d ? 0 : 1, span = along ? R.d : R.w, len = along ? R.w : R.d, half = Math.floor(span / 2), J = R.J;
      if (span < 2 || ['ruin', 'souk', 'city', 'court', 'star', 'fair'].includes(R.kind)) continue;
      const e = r() < 0.5 ? 0 : len - 1, s = half - 1, i = along ? R.i + e : R.i + s, k = along ? R.k + s : R.k + e, on = `r,${i},${J + s},${k}`;
      if (!at.has(on) || at.get(on)!.kind !== 'ramp') continue;
      const u = X2(along ? k : i) + G - 1.15, v = X2(along ? i : k) + 2, y = (J + s) * H + ((G - 1.15) / G) * H, x = along ? v : u, z = along ? u : v;
      this.put2(['chimney', 'chimney1', 'chimney2'][(R.i * 7 + R.k * 13) % 3], x, y + 0.55, z, along ? Math.PI / 2 : 0, pick(r, [0xb9694f, 0xa85c49, 0xd9cdb8]), on);
      if (r() < 0.7) this.smokes.push({ x, y: y + 2.5, z, yaw: 0 });
    }
  }
  /** a storey as the walk test sees it, made once: which half metres are floor, and which steps from one to the next a wall stops (bit 1: +x, bit 2: +z) */
  private walks = new WeakMap<Room, { floor: Uint8Array; stop: Uint8Array; boxes: Spot[]; /** (2: walked to, last time it was tried) */ last?: Uint8Array }>();
  private walk(R: Room, at: Map<string, PieceSpec>) {
    let W = this.walks.get(R);
    if (W) return W;
    const nx = R.w * 8, nz = R.d * 8, J = R.j, floor = new Uint8Array(nx * nz), stop = new Uint8Array(nx * nz);
    for (const c of R.cells) if (!c.hole && !c.up) for (let b = 0; b < 8; b++) floor.fill(1, ((c.b - R.k) * 8 + b) * nx + (c.a - R.i) * 8, ((c.b - R.k) * 8 + b) * nx + (c.a - R.i) * 8 + 8);
    // (a door is passed only in the middle, an arch nearly anywhere)
    const shut = (q: PieceSpec | undefined, u: number) => !!q && (q.v === 'door' ? u < 3 || u > 4 : q.v === 'arch' ? u < 1 || u > 6 : true);
    for (let c = 0; c < R.d; c++) for (let a = 0; a < R.w; a++) {
      const e = a + 1 < R.w ? at.get(`w1,${R.i + a + 1},${J},${R.k + c}`) : undefined, s = c + 1 < R.d ? at.get(`w0,${R.i + a},${J},${R.k + c + 1}`) : undefined;
      for (let u = 0; u < 8; u++) { if (shut(e, u)) stop[(c * 8 + u) * nx + a * 8 + 7] |= 1; if (shut(s, u)) stop[(c * 8 + 7) * nx + a * 8 + u] |= 2; }
    }
    // (nobody walks with a shoulder in the wall)
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
      const q = b * nx + a;
      if (!a || !b || a === nx - 1 || b === nz - 1) floor[q] = 0;
      if (stop[q] & 1) floor[q] = floor[q + 1] = 0;
      if (stop[q] & 2) floor[q] = floor[q + nx] = 0;
    }
    W = { floor, stop, boxes: this.chests.filter((p) => Math.abs(p.y - J * H) < 1 && p.x > X2(R.i) && p.x < X2(R.i + R.w) && p.z > X2(R.k) && p.z < X2(R.k + R.d)) };
    this.walks.set(R, W);
    return W;
  }
  /** can somebody walk from every door, stair and bit of floor on this storey to every other */
  private passes(R: Room, at: Map<string, PieceSpec>, first: number, ways: [number, number][]): boolean {
    const Q = 0.5, nx = R.w * 8, nz = R.d * 8, X0 = X2(R.i), Z0 = X2(R.k), J = R.j, W = this.walk(R, at), { floor, stop, boxes } = W, ok = (W.last = floor.slice());
    const block = (x: number, z: number, hx: number, hz: number) => {
      const a0 = Math.max(0, Math.ceil((x - hx - X0) / Q - 0.5)), a1 = Math.min(nx - 1, Math.floor((x + hx - X0) / Q - 0.5)), b1 = Math.min(nz - 1, Math.floor((z + hz - Z0) / Q - 0.5));
      if (a1 >= a0) for (let b = Math.max(0, Math.ceil((z - hz - Z0) / Q - 0.5)); b <= b1; b++) ok.fill(0, b * nx + a0, b * nx + a1 + 1);
    };
    for (const p of boxes) block(p.x, p.z, 0.8, 0.8);
    for (let n = first; n < this.props.length; n++) {
      const p = this.props[n], col = PROPS[p.t].col[0];
      if (!col || !p.on?.startsWith('f,') || Math.abs(p.y - J * H) > 0.1) continue;
      const c = Math.cos(p.yaw), sn = Math.sin(p.yaw), [k, ox, , oz, rx, , rz] = col, turned = Math.abs(sn) > 0.7, hx = k === 3 ? rx : turned ? rz ?? rx : rx, hz = k === 3 ? rx : turned ? rx : rz ?? rx;
      block(p.x + ox * c + oz * sn, p.z + oz * c - ox * sn, hx + 0.5, hz + 0.5);
    }
    let n = 0;
    for (let q = 0; q < ok.length; q++) n += ok[q];
    const near = (x: number, z: number) => { for (let d = 0; d < 3; d++) for (let b = -d; b <= d; b++) for (let a = -d; a <= d; a++) { const u = Math.floor((x - X0) / Q) + a, v = Math.floor((z - Z0) / Q) + b; if (u >= 0 && v >= 0 && u < nx && v < nz && ok[v * nx + u]) return v * nx + u; } return -1; };
    const s = ways.length ? near(ways[0][0], ways[0][1]) : ok.indexOf(1);
    if (s < 0) return false;
    const go = [s];
    ok[s] = 2;
    let got = 1;
    const to = (q: number) => { if (ok[q] === 1) (ok[q] = 2), got++, go.push(q); };
    while (go.length) {
      const q = go.pop()!, a = q % nx, b = (q / nx) | 0;
      if (a + 1 < nx && !(stop[q] & 1)) to(q + 1);
      if (a > 0 && !(stop[q - 1] & 1)) to(q - 1);
      if (b + 1 < nz && !(stop[q] & 2)) to(q + nx);
      if (b > 0 && !(stop[q - nx] & 2)) to(q - nx);
    }
    // and somewhere to stand in the middle of each cell, not just a sliver by the wall
    for (const c of R.cells) if (!c.hole && !c.up) { let some = 0; for (let b = 1; b < 7; b++) for (let a = 1; a < 7; a++) if (ok[((c.b - R.k) * 8 + b) * nx + (c.a - R.i) * 8 + a] === 2) some++; if (some < 2) return false; }
    // (both sides of a stairwell can belong to one storey and still meet only by way of another: those rooms are judged by their own doors)
    return got >= n * 0.93 && ways.every(([x, z]) => { const q = near(x, z); return q >= 0 && ok[q] === 2; });
  }
  private put2(t: string, x: number, y: number, z: number, yaw: number, tint: number, on?: string) {
    this.props.push({ t, x, y, z, yaw, s: 1, tint, on });
  }

  /** shops, workbenches, fires to sit by, casks of tonic, strongboxes and where their captains stand, and what can be picked and eaten */
  readonly forage: { x: number; y: number; z: number; k: 'apple' | 'cap' | 'coco' }[] = [];
  readonly holds: { poi: number; box: Spot; at: Spot[] }[] = [];
  private services() {
    const r = this.r2, hit = (x: number, z: number, R: number) => this.props.some((p) => Math.abs(p.x - x) < R + 2.2 && Math.abs(p.z - z) < R + 2.2 && p.t !== 'bloom' && p.t !== 'street' && p.t !== 'paving' && p.t !== 'crossing' && p.t !== 'walk' && p.t !== 'runway');
    // (nobody sets up in the middle of a street)
    const way = this.props.filter((p) => p.t === 'street' || p.t === 'crossing' || p.t === 'runway'), inRoad = (x: number, z: number) => this.splatAt(x, z, 0) > 0.4 || way.some((p) => Math.abs(p.x - x) < 4.9 && Math.abs(p.z - z) < 4.9);
    const free = (p: Poi, a: number, b: number, R: number): [number, number] | null => {
      for (let t = 0; t < 160; t++) { const an = r() * 6.28, q = lerp(a, b, r()), x = p.x + Math.cos(an) * q, z = p.z + Math.sin(an) * q; if ((p.kind === 'city' || p.kind === 'keep' || SPAN[p.kind] ? this.roomy(x, z) : this.cellFree(x, z, 0)) && this.heightAt(x, z) > 0.5 && this.slopeAt(x, z) < 0.25 && !inRoad(x, z) && !hit(x, z, R)) return [x, z]; }
      return null;
    };
    const set = (t: string, at: [number, number] | null, p: Poi) => at && this.put2(t, at[0], this.heightAt(at[0], at[1]), at[1], Math.round(Math.atan2(p.x - at[0], p.z - at[1]) / (Math.PI / 2)) * (Math.PI / 2), 0xffffff);
    POIS.forEach((p, n) => {
      const big = p.r > 54;
      for (let q = 0; q < (big ? 2 : 1); q++) set('vendor', free(p, 8, p.r * 0.8, 1), p);
      set('anvil', free(p, 8, p.r * 0.85, 1.4), p);
      for (let q = 0; q < 2; q++) set('campfire', free(p, 8, p.r, 0.8), p);
      for (let q = 0; q < 3; q++) set('tonics', free(p, 5, p.r, 0.5), p);
      if (['keep', 'city', 'souk', 'frost'].includes(p.kind)) {
        const b = free(p, 6, 17, 1.2) ?? free(p, 6, 40, 1.2);
        if (!b) return;
        const at: Spot[] = [];
        for (let t = 0; t < 400 && at.length < 3; t++) { const a = r() * 6.28, q = 2.5 + r() * 9, x = b[0] + Math.cos(a) * q, z = b[1] + Math.sin(a) * q; if ((p.kind === 'city' || p.kind === 'keep' || SPAN[p.kind] ? this.roomy(x, z) : this.cellFree(x, z, 0)) && !hit(x, z, 0) && this.slopeAt(x, z) < 0.3) at.push({ x, y: this.heightAt(x, z), z, yaw: a }); }
        this.holds.push({ poi: n, box: { x: b[0], y: this.heightAt(b[0], b[1]), z: b[1], yaw: r() * 6.28 }, at });
      }
    });
    for (const p of this.props) {
      if (this.forage.length > 290) break;
      if ((p.t !== 'oak' && p.t !== 'palm' && p.t !== 'pine' && p.t !== 'mangrove') || r() > (p.t === 'oak' ? 0.16 : p.t === 'palm' ? 0.6 : 0.1)) continue;
      for (let n = 0; n < 1 + r() * 2.4; n++) { const a = r() * 6.28, q = 1.1 + r() * 1.6, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q; if (this.heightAt(x, z) > 0.3 && this.slopeAt(x, z) < 0.5) this.forage.push({ x, y: this.heightAt(x, z), z, k: p.t === 'oak' ? 'apple' : p.t === 'palm' ? 'coco' : 'cap' }); }
    }
  }
  /** (inside a place whose whole ground is spoken for) is there no building in this cell */
  private roomy(x: number, z: number) {
    const i = Math.floor((x + HALF) / G), k = Math.floor((z + HALF) / G);
    return !this.rooms.some((q) => i >= q.i - 1 && i <= q.i + q.w && k >= q.k - 1 && k <= q.k + q.d) && !this.pieces.some((q) => q.i === i && q.k === k);
  }

  // ------------------------------------------------------------------------------- lanes, gardens and fields
  private lanes() {
    const r = this.r2, taken = new Map<string, number[][]>(), key = (x: number, z: number) => `${Math.floor(x / 12)},${Math.floor(z / 12)}`;
    for (const p of this.props) { const q = key(p.x, p.z); (taken.get(q) ?? taken.set(q, []).get(q)!).push([p.x, p.z, p.t === 'oak' || p.t === 'pine' ? 1 : p.t === 'rock' ? p.s : 0.9]); }
    const free = (x: number, z: number, R: number) => {
      for (const s of [...this.chests, ...this.loot]) if (Math.abs(s.x - x) < R + 1 && Math.abs(s.z - z) < R + 1) return false;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of taken.get(key(x + a * 12, z + b * 12)) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < R + q[2]) return false;
      return true;
    };
    const add = (t: string, x: number, z: number, yaw: number, tint = 0xffffff, R = 0.8, y?: number) => { const q = key(x, z); (taken.get(q) ?? taken.set(q, []).get(q)!).push([x, z, R]); this.put2(t, x, y ?? this.heightAt(x, z), z, yaw, tint); };
    const road = (x: number, z: number) => this.splatAt(x, z, 0) > 0.5;
    for (const p of POIS) {
      const town = p.kind === 'cog', grow = p.kind === 'farm' || p.kind === 'lodge' || p.kind === 'grange' || p.kind === 'post' || p.kind === 'cove';
      // the vines, in rows across the slope on the sunny side
      if (p.kind === 'grange') for (let row = -7; row <= 7; row++) for (let n = 0; n < 26; n++) {
        const x = p.x + p.r * 0.55 + n * 2.1, z = p.z + row * 3.4 + (n % 2) * 0.15, h = this.heightAt(x, z);
        if (h < 2 || !this.cellFree(x, z, 0) || this.slopeAt(x, z) > 0.3 || road(x, z) || !free(x, z, 0.5)) continue;
        (taken.get(key(x, z)) ?? taken.set(key(x, z), []).get(key(x, z))!).push([x, z, 0.5]);
        this.prop('bush', x, h - 0.12, z, r() * 6.28, 0.62 + r() * 0.14, n % 7 === 3 ? 0x8a4f93 : pick(r, [0x6f9a46, 0x7fa03c, 0x5f8a4a]));
      }
      if (p.kind === 'hood' || p.kind === 'strip' || p.kind === 'cargo') continue;
      const OWN: Record<string, string[]> = { cog: ['bench', 'tub', 'wbin'], forge: ['crate', 'barrel'], reactor: ['crate', 'barrel', 'auto'], prism: ['shard'], colossus: ['rubble'], tree: ['logs', 'toadstool'], topsy: ['tub', 'bench'], frost: ['snowman', 'icicle', 'crate'], souk: ['urns', 'shade', 'cactus'], city: ['auto', 'hydrant', 'bench', 'tub'], fair: ['stall', 'balloons', 'bench', 'tub'], court: ['stonelamp', 'bench', 'bloom'], marsh: ['toadstool'], keep: ['pavilion', 'crate', 'bench'], star: ['shard'] };
      const bits = OWN[p.kind] ?? ['hay', 'tub', 'bench', 'crate'];
      for (let n = 0, t = 0; n < (town ? 18 : 13) && t < 600; t++) {
        const a = r() * 6.28, q = 8 + r() * p.r * 0.95, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, k = pick(r, bits), R = k === 'washing' || k === 'shade' || k === 'pavilion' ? 2.9 : k === 'auto' ? 2 : 1;
        if (!this.cellFree(x, z, 0) || this.slopeAt(x, z) > 0.22 || this.heightAt(x, z) < (p.kind === 'marsh' ? 0.3 : 1.8) || !free(x, z, R) || (!town && road(x, z))) continue;
        add(k, x, z, (Math.floor(r() * 4) * Math.PI) / 2, pick(r, k === 'auto' || k === 'pavilion' || k === 'shade' || k === 'toadstool' ? [0xd9573f, 0xe6b23e, 0x2f8f8a, 0x4f6a9c] : k === 'shard' ? [0xb48aff, 0x8a7aff] : [0xb98653, 0xa9744a, 0x8fb0a8, 0xc9705a]), R);
        n++;
      }
    }
    // where a road goes over running water: a stone face on either side, with the stream coming out of its arch
    for (const f of this.fords) for (const sd of [-1, 1]) this.prop('culvert', f.x + Math.sin(f.yaw) * sd * f.off, f.y - 0.1, f.z + Math.cos(f.yaw) * sd * f.off, f.yaw + (sd > 0 ? 0 : Math.PI), Math.max(1, f.w / 2.4));
    // a run of hedge or white fence along a road now and then, with gaps to go through
    const line = (t: string, pts: { x: number; z: number }[], tint: number) => {
      let last: { x: number; z: number } | null = null, n = 0;
      for (const p of pts) {
        if (!last) { last = p; continue; }
        const L = Math.hypot(p.x - last.x, p.z - last.z);
        if (L < 1.97) continue;
        const x = (p.x + last.x) / 2, z = (p.z + last.z) / 2, ha = this.heightAt(last.x, last.z), hb = this.heightAt(p.x, p.z);
        if (++n % 11 > 1 && this.cellFree(x, z, 0) && !road(x, z) && free(x, z, 0.5) && Math.min(ha, hb) > 2 && Math.abs(ha - hb) < 0.9 && this.splatAt(x, z, 3) < 0.5) this.put2(t, x, (ha + hb) / 2 - 0.04, z, Math.atan2(-(p.z - last.z), p.x - last.x), tint);
        last = p;
      }
    };
    for (const l of this.roads)
      for (const s of [-1, 1])
        for (let q = 4; q < l.length - 12; ) {
          const n = 8 + Math.floor(r() * 16), t = pick(r, ['hedge', 'pfence']);
          if (r() < 0.15) {
            const off = s * (5 + r() * 1.5), pts: { x: number; z: number }[] = [];
            for (let e = q; e < Math.min(l.length - 2, q + n); e++) { const a = l[e], b = l[e + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; for (let f = 0; f < 6; f++) pts.push({ x: lerp(a.x, b.x, f / 6) - ((b.z - a.z) / L) * off, z: lerp(a.z, b.z, f / 6) + ((b.x - a.x) / L) * off }); }
            line(t, pts, 0xffffff);
          }
          q += n + 3;
        }
    // gardens: a fence round the back of a house here and there, and what grows in it
    for (const R of this.rooms) {
      if (R.f || r() > 0.5 || R.kind === 'hood' || R.kind === 'strip' || R.kind === 'cargo' || R.kind === 'town' || R.kind === 'works' || R.kind === 'yard' || R.kind === 'ruin' || ['souk', 'city', 'fair', 'court', 'marsh', 'keep', 'star', 'frost'].includes(R.kind)) continue;
      const s = r() < 0.5 ? 1 : -1, x0 = X2(R.i), x1 = X2(R.i + R.w), z0 = s > 0 ? X2(R.k + R.d) : X2(R.k), z1 = z0 + s * (6 + Math.floor(r() * 3) * 2), t = r() < 0.7 ? 'pfence' : 'hedge', tint = 0xffffff;
      const run = (ax: number, az: number, bx: number, bz: number) => { const n = Math.round(Math.hypot(bx - ax, bz - az) * 2), l: { x: number; z: number }[] = []; for (let q = 0; q <= n; q++) l.push({ x: lerp(ax, bx, q / n), z: lerp(az, bz, q / n) }); line(t, l, tint); };
      run(x0, z0 + s * 0.4, x0, z1); run(x0, z1, x1, z1); run(x1, z1, x1, z0 + s * 0.4);
      for (let n = 0; n < 7; n++) { const x = lerp(x0 + 1, x1 - 1, r()), z = lerp(z0 + s * 1.2, z1 - s, r()); if (this.cellFree(x, z, 0) && free(x, z, 0.4)) add('bloom', x, z, r() * 6, pick(r, [0xe8604a, 0xf2c14e, 0xf6d3dc, 0xb070c8]), 0.7); }
    }
    // things to steer by: stacks standing off the shore, rings of old stones on the high ground, and a few oaks older than the towns
    for (let n = 0; n < 26; n++) {
      const a = (n / 26) * 6.283 + r() * 0.2, c = Math.cos(a), sn = Math.sin(a);
      let d = HALF * 0.55;
      while (d < HALF - 30 && this.heightAt(c * d, sn * d) > -2.4) d += 3;
      d += 8 + r() * 30;
      const x = c * d, z = sn * d;
      if (Math.abs(x) > HALF - 16 || Math.abs(z) > HALF - 16 || this.heightAt(x, z) > -2) continue;
      const big = 1.9 + r() * 1.5;
      this.prop('stack' + (1 + (Math.abs(Math.round(x)) % 3)), x, -3.5 - r() * 2, z, r() * 6.28, big * 0.8);
      if (r() < 0.6) this.prop('stack' + (1 + (Math.abs(Math.round(z)) % 3)), x + (14 + r() * 8) * (r() < 0.5 ? 1 : -1), -4.5, z + (r() - 0.5) * 22, r() * 6.28, 0.8 + r() * 0.6);
    }
    { const far = (x: number, z: number, d: number) => POIS.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + d), rings: number[][] = [], oaks: number[][] = [];
      for (let t = 0; t < 6000 && rings.length < 5; t++) {
        const x = (r() - 0.5) * SIZE * 0.8, z = (r() - 0.5) * SIZE * 0.8, h = this.heightAt(x, z);
        if (h < 14 || this.slopeAt(x, z) > 0.16 || !far(x, z, 50) || rings.some((q) => Math.hypot(q[0] - x, q[1] - z) < 300) || Object.keys(this.lands(x, z)).length) continue;
        let ok2 = true; for (let n = 0; n < 9 && ok2; n++) { const a = (n / 9) * 6.283; ok2 = this.cellFree(x + Math.cos(a) * 8.5, z + Math.sin(a) * 8.5, 0) && Math.abs(this.heightAt(x + Math.cos(a) * 8.5, z + Math.sin(a) * 8.5) - h) < 1.6; }
        if (!ok2) continue;
        rings.push([x, z]);
        for (let n = 0; n < 9; n++) { const a = (n / 9) * 6.283, u = x + Math.cos(a) * 8.5, v = z + Math.sin(a) * 8.5; if (n !== 4) this.prop('menhir', u, this.heightAt(u, v) - 0.4, v, a + 1.57, 1.35 + r() * 0.6, pick(r, [0xe8e2d4, 0xd9d2c4, 0xcfcabf])); }
        this.spot(this.chests, x, h, z, r() * 6.28);
      }
      for (let t = 0; t < 6000 && oaks.length < 8; t++) {
        const x = (r() - 0.5) * SIZE * 0.78, z = (r() - 0.5) * SIZE * 0.78, h = this.heightAt(x, z);
        if (h < 5 || h > 26 || this.slopeAt(x, z) > 0.14 || !far(x, z, 40) || this.woodland(x, z) > 0.35 || !this.cellFree(x, z, 1) || Object.keys(this.lands(x, z)).length || [...oaks, ...rings].some((q) => Math.hypot(q[0] - x, q[1] - z) < 220)) continue;
        oaks.push([x, z]);
        this.prop('oak', x, h - 0.3, z, r() * 6.28, 2.3 + r() * 0.5, pick(r, [0x7fa03c, 0x95a83e, 0x6f9a46]));
      }
    }
    // wildflowers, in drifts
    for (let n = 0, t = 0; n < 46 * K * K && t < 3000; t++) {
      const x = (r() - 0.5) * 1125 * K, z = (r() - 0.5) * 1125 * K, c = pick(r, [0xe8503a, 0xf6f0e0, 0xf2c14e, 0xb888e0, 0x7fa8e8, 0xf4a8c0]);
      if (this.woodland(x, z) > 0.4 || this.heightAt(x, z) < 3.4 || Object.values(this.lands(x, z)).some((v) => v > 0.25)) continue;
      n++;
      for (let q = 0; q < 9; q++) { const a = r() * 6.28, l = r() * 9, u = x + Math.cos(a) * l, v = z + Math.sin(a) * l; if (this.cellFree(u, v, 0) && !road(u, v) && this.slopeAt(u, v) < 0.4 && this.splatAt(u, v, 3) < 0.3 && this.heightAt(u, v) > 3) this.put2('bloom', u, this.heightAt(u, v), v, r() * 6.28, r() < 0.85 ? c : 0xf6f0e0); }
    }
  }
}
const X2 = (a: number) => a * G - HALF;
export interface Room {
  i: number; k: number; w: number; d: number; j: number; f: number;
  cells: { a: number; b: number; l: string; /** over the stairs from below */ hole: boolean; /** where the next stairs stand */ up: boolean }[];
  kind: string;
  /** the stairs up from here: cell, and the way you face to climb them */
  stair: number[] | null;
  /** the stairs that arrive: their cell, and which way you step off */
  well: number[] | null;
  /** cells with a door or the end of a stair in them */
  keep: Set<string>;
  roof?: boolean;
}
type Build = (n: number, w: [number, number], d: [number, number], fl: [number, number], opt?: { shop?: boolean; flat?: boolean; open?: boolean; face?: number; gap?: number; rmin?: number }) => void;
/** which places are laid out by a method of their own */
const REALMS = { cog: 1, star: 1, frost: 1, tree: 1, marsh: 1, souk: 1, court: 1, forge: 1, fair: 1, colossus: 1, reactor: 1, prism: 1, topsy: 1 };
const NEW = { frost: 'frost', souk: 'souk', city: 'city', fair: 'fair', court: 'court', marsh: 'marsh', keep: 'keep', star: 'star' } as const;
