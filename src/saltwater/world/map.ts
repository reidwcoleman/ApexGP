import { CAR_SPECS, pickCar } from '../entities/cars';
import { layVenues, type Places } from './venues';
import { layBlocks } from './blocks';
import { layYards, type Wire } from './yards';
import { LITE } from '../lite/lite';
/**
 * Coral Bay: the city's layout, generated deterministically.
 *
 *  x east, z south (north is -z), metres, ground at y = 0, sea at y = SEA_Y.
 *
 *  ┌ port + warehouses ┐
 *  │  downtown towers  │ bay │ the island: avenues, Art Deco strip on Seawall Ave │ beach │ ocean
 *  │  the Calle: shops,│ (two causeways)                                         │
 *  │  motels, houses   │                                                          │
 *  west: Tamarind Blvd, suburbs, mangroves
 */

export const SEA_Y = -0.9;

export interface Road {
  id: number;
  /** axis-aligned: from (x0,z0) to (x1,z1) */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** lanes per direction */
  lanes: number;
  /** carriageway width (kerb to kerb) */
  width: number;
  /** a median strip with palms */
  median: number;
  name: string;
  bridge?: boolean;
  /** sidewalk width each side (0 on bridges: a narrow walkway) */
  walk: number;
  /** a parking lane each side, between the traffic lane and the kerb */
  park: number;
  /** off the grid: one straight piece of an avenue at an angle, or of a curve; it starts and ends at a junction */
  slant?: boolean;
}

/** along a road (from its first end) and across it (+ is to the right of that: +x for a road running south, -z for one running east) */
export function onRoad(rd: Road, x: number, z: number): { s: number; off: number; len: number } {
  const len = Math.hypot(rd.x1 - rd.x0, rd.z1 - rd.z0) || 1, dx = (rd.x1 - rd.x0) / len, dz = (rd.z1 - rd.z0) / len;
  return { s: (x - rd.x0) * dx + (z - rd.z0) * dz, off: (x - rd.x0) * dz - (z - rd.z0) * dx, len };
}
/** is a point on the road (its carriageway, or `more` metres wider), ends included */
export function overRoad(rd: Road, x: number, z: number, more = 0): boolean {
  // (asked a million times while the town is laid: most roads are nowhere near, and a box says so; hw * 1.5 covers the corners of one at an angle)
  const hw = rd.width / 2 + more, R = hw * 1.5 + 0.01, { x0, z0, x1, z1 } = rd;
  if (x0 < x1 ? x < x0 - R || x > x1 + R : x < x1 - R || x > x0 + R) return false;
  if (z0 < z1 ? z < z0 - R || z > z1 + R : z < z1 - R || z > z0 + R) return false;
  const len = Math.hypot(x1 - x0, z1 - z0) || 1, dx = (x1 - x0) / len, dz = (z1 - z0) / len, s = (x - x0) * dx + (z - z0) * dz;
  return Math.abs((x - x0) * dz - (z - z0) * dx) <= hw && s >= -hw && s <= len + hw;
}
/** which of some roads can a point be over, with at most `pad` metres to spare: a lookup by 24 m squares, filled as it is asked */
export function roadNet(roads: Road[], pad: number) {
  const C = 24, cells = new Map<number, Road[]>();
  const near = (x: number, z: number) => {
    const i = Math.floor(x / C), j = Math.floor(z / C), k = (i + 4096) * 8192 + j + 4096;
    let l = cells.get(k);
    if (!l) cells.set(k, (l = roads.filter((rd) => overRoad(rd, (i + 0.5) * C, (j + 0.5) * C, pad + C * 0.75))));
    return l;
  };
  const any = (x: number, z: number, more: number) => {
    const l = near(x, z);
    for (let i = 0; i < l.length; i++) if (overRoad(l[i], x, z, more)) return true;
    return false;
  };
  return { near, any };
}
/** does it run more north-south than east-west (which way its lights and its crossings count) */
export const steep = (rd: Road) => Math.abs(rd.z1 - rd.z0) >= Math.abs(rd.x1 - rd.x0);

export interface ParkedCar {
  type: string;
  x: number;
  z: number;
  rot: number;
  paint: number;
}

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  kind: 'land' | 'sand' | 'park' | 'plaza' | 'lot' | 'swamp' | 'dock' | 'pond' | 'green' | 'apron';
  /** what a 'lot' (or a pocket park) in the middle of a block is (blocks.ts) */
  use?: 'parking' | 'court' | 'pool' | 'garden' | 'park' | 'yard' | 'pitch';
  /** sand: flat to `from`, then sloping into the sea along axis in direction dir */
  slope?: { axis: 'x' | 'z'; from: number; dir: 1 | -1 };
}

export interface Shore {
  pts: [number, number][];
  kind: 'park' | 'plaza';
  box: { x0: number; z0: number; x1: number; z1: number };
}
export const inShore = (q: Shore, x: number, z: number) => {
  if (x < q.box.x0 || x > q.box.x1 || z < q.box.z0 || z > q.box.z1) return false;
  let on = false;
  for (let i = 0, j = q.pts.length - 1; i < q.pts.length; j = i++) {
    const [ax, az] = q.pts[i], [bx, bz] = q.pts[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) on = !on;
  }
  return on;
};

/** a stunt ramp: rises along its yaw (0 = +z) from 0 to h over len */
export interface Ramp {
  x: number;
  z: number;
  rot: number;
  len: number;
  w: number;
  h: number;
}

export interface Lot {
  type: string;
  x: number;
  z: number;
  /** yaw: the building's front (-Y in Blender = +Z in the game) turned to face the street */
  rot: number;
  tint: [number, number, number];
  /** footprint half sizes (after rotation, axis aligned) */
  hw: number;
  hd: number;
  zone: string;
}

export interface PropPlacement {
  type: string;
  x: number;
  z: number;
  rot: number;
  scale?: number;
  /** lift off the ground (stacked containers) */
  y?: number;
}

export interface Node {
  id: number;
  x: number;
  z: number;
  edges: number[];
  /** a signalled junction */
  signal: boolean;
  /** roads meeting here */
  roads: number[];
}

/** a stretch of road between two junctions, both directions */
export interface Edge {
  id: number;
  a: number;
  b: number;
  road: number;
  len: number;
  /** unit direction a -> b */
  dx: number;
  dz: number;
}

export interface CityMap {
  roads: Road[];
  rects: Rect[];
  lots: Lot[];
  props: PropPlacement[];
  /** cars parked along the kerbs */
  parked: ParkedCar[];
  /** the bank's branches (game/heist.ts), island first */
  banks: Lot[];
  nodes: Node[];
  edges: Edge[];
  bounds: { x0: number; z0: number; x1: number; z1: number };
  /** the beach's sea edge */
  shoreX: number;
  /** stunt ramps */
  ramps: Ramp[];
  isLand(x: number, z: number): boolean;
  /** terrain height without ramps: 0 on land, the sand slopes into the sea, -6 in the water */
  heightAt(x: number, z: number): number;
  /** 1 where heightAt > level, over a grid of cell centres */
  landGrid(x0: number, z0: number, cell: number, W: number, H: number, level: number): Uint8Array;
  /** would a boat's hull ground here (land, docks, shallow sand; bridges pass overhead) */
  aground(x: number, z: number): boolean;
  /** edges whose midpoint is within r of (x, z) */
  edgesNear(x: number, z: number, r: number): Edge[];
  /** the nearest junction */
  nearestNode(x: number, z: number): Node;
  /** a route along the roads: junction positions from near (x0, z0) to near (x1, z1) */
  route(x0: number, z0: number, x1: number, z1: number): { x: number; z: number }[];
  roadAt(x: number, z: number): Road | null;
  zoneAt(x: number, z: number): string;
  /** the open corners an avenue at an angle leaves where it cuts through the blocks */
  plazas: { x: number; z: number; r: number; name: string; /** its avenue runs north-east, not south-east: the open corners are the other two */ up?: boolean }[];
  /** land with a shape of its own, on top of the rects (x, z pairs, clockwise seen from above) */
  shores: Shore[];
  /** power lines, pole to pole (yards.ts) */
  wires: Wire[];
  /** what goes on where (venues.ts) */
  places: Places;
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

// --------------------------------------------------------------------------------- zones
const ISLAND = { x0: 360, x1: 640, z0: -600, z1: 600 };
const BEACH = { x0: 640, x1: 735 };
const MAIN = { x0: -720, x1: 150, z0: -820, z1: 640 };
// the bigger county: port yards + the airport to the north, Kingfisher Grove to the south,
// the Glades to the west, and Coquina Key down the Overseas Bridge
const NORTH = { x0: -720, x1: 150, z0: -1740, z1: -820 };
const SOUTH = { x0: -720, x1: 150, z0: 640, z1: 1520 };
const GLADES = { x0: -1760, x1: -720, z0: -760, z1: 900 };
const KEY = { x0: 380, x1: 800, z0: 1580, z1: 1900 };
// across the canal from the Grove: the Sapphire Strip (resorts and casinos on the water) and Los Mangos (the barrio behind it)
const SUR = { x0: -720, x1: 150, z0: 1600, z1: 2420 };
export const REGIONS = { ISLAND, MAIN, NORTH, SOUTH, GLADES, KEY, SUR };

// real Deco-district paint: light, chalky, sun-faded pastels (and plenty of off-white)
const PASTELS: [number, number, number][] = [
  [1.0, 0.88, 0.86], [0.87, 0.96, 0.93], [0.99, 0.95, 0.83], [0.88, 0.93, 0.99], [1.0, 0.9, 0.79], [0.94, 0.9, 0.98], [1, 0.99, 0.95], [0.91, 0.98, 0.88], [0.97, 0.96, 0.92], [1, 0.97, 0.9],
];
const WHITES: [number, number, number][] = [[1, 1, 0.97], [0.97, 0.95, 0.9], [0.93, 0.93, 0.92], [1, 0.97, 0.92]];

/** building footprints (Blender W x D, front at -Y) for placement; must match the kit */
export const FOOT: Record<string, [number, number]> = {
  deco_a: [25, 19.5], deco_b: [21, 17.5], deco_c: [19, 18.5], med_a: [24, 16], mimo_a: [29.5, 15], tower_a: [33, 33], tower_b: [37, 27], tower_c: [29, 29], tower_d: [33, 33], tower_e: [29, 29], tower_f: [37, 27], terminal_a: [168, 90], ctower_a: [26, 16],
  condo_a: [31, 20], shops_a: [31, 15], shops_b: [25, 15], gas_a: [26, 30], house_a: [14, 18.5], house_b: [13, 17.5], motel_a: [46, 18], ware_a: [37, 30], garage_a: [41, 36],
};

const ZONE_TYPES: Record<string, { types: string[]; tints: [number, number, number][]; setback: number; sparse?: number }> = {
  deco: { types: ['deco_a', 'deco_b', 'deco_c', 'deco_a', 'med_a', 'deco_b'], tints: PASTELS, setback: 1.0 },
  island: { types: ['mimo_a', 'med_a', 'shops_b', 'shops_a', 'deco_b', 'mimo_a', 'house_a', 'house_b'], tints: PASTELS, setback: 1.5 },
  downtown: { types: ['tower_a', 'tower_b', 'tower_c', 'condo_a', 'garage_a', 'tower_b', 'tower_a'], tints: WHITES, setback: 2.0 },
  calle: { types: ['shops_a', 'shops_b', 'motel_a', 'gas_a', 'shops_a', 'mimo_a', 'house_a', 'house_b'], tints: PASTELS, setback: 1.5 },
  suburb: { types: ['house_a', 'house_b', 'house_a', 'house_b', 'shops_b', 'gas_a'], tints: PASTELS, setback: 3.0 },
  port: { types: ['ware_a', 'ware_a', 'garage_a', 'ware_a'], tints: WHITES, setback: 4.0 },
  grove: { types: ['house_a', 'house_b', 'med_a', 'shops_b', 'house_a', 'mimo_a', 'deco_c', 'house_b', 'shops_a'], tints: PASTELS, setback: 2.5 },
  estate: { types: ['house_a', 'house_b', 'house_a', 'house_b', 'med_a', 'house_a'], tints: PASTELS, setback: 4.5 },
  glades: { types: ['house_b', 'gas_a', 'house_a', 'motel_a', 'shops_b'], tints: PASTELS, setback: 6, sparse: 0.8 },
  key: { types: ['deco_a', 'deco_b', 'med_a', 'mimo_a', 'shops_b', 'deco_c', 'house_a', 'house_b'], tints: PASTELS, setback: 1.5 },
  airport: { types: ['ware_a', 'garage_a'], tints: WHITES, setback: 6, sparse: 0.5 },
  strip: { types: ['tower_b', 'deco_a', 'tower_e', 'med_a', 'deco_c', 'condo_a', 'tower_a', 'deco_b'], tints: [...PASTELS, ...WHITES], setback: 3.0 },
  mangos: { types: ['house_b', 'house_a', 'shops_a', 'house_b', 'house_a', 'motel_a', 'shops_b', 'house_b', 'gas_a', 'house_b'], tints: PASTELS, setback: 2.0 },
};

function zoneAt(x: number, z: number): string {
  if (x > ISLAND.x0 && x < ISLAND.x1 + 100 && z > ISLAND.z0 && z < ISLAND.z1) return x > 545 ? 'deco' : 'island';
  if (x > KEY.x0 - 30 && x < KEY.x1 + 60 && z > KEY.z0 - 30 && z < KEY.z1 + 90) return 'key';
  if (z > SUR.z0 - 20 && x < SUR.x1 + 20 && x > SUR.x0 - 20) return x > -235 ? 'strip' : 'mangos';
  if (x > MAIN.x1 + 20) return Math.abs(x - 500) < 30 && z > ISLAND.z1 ? 'overseas' : 'bay';
  if (x < MAIN.x0) return 'glades';
  if (z < -1110) return 'airport';
  if (z < -620) return 'port';
  if (z > 650) return x > -300 ? 'grove' : 'estate';
  if (x > -300 && z < -60) return 'downtown';
  if (x > -300) return 'calle';
  if (x > -600) return 'suburb';
  return 'swamp';
}

/** stretches of avenue that are not there any more: a winding street runs in their place (WIND) */
const SHUT = [{ x: -520, z0: -336, z1: 336 }, { x: -400, z0: 560, z1: 1008 }, { x: -70, z0: 0, z1: 336 }, { x: -180, z0: -448, z1: 0 }, { x: 410, z0: -112, z1: 224 }];
const WIND: { name: string; at: [number, number][]; o: Partial<Road> }[] = [
  { name: 'Banyan Way', at: [[-520, -336], [-548, -224], [-496, -112], [-532, 0], [-556, 112], [-500, 224], [-520, 336]], o: { walk: 4, park: 0, width: 8.6 } },
  { name: 'Kingfisher Bend', at: [[-400, 560], [-430, 672], [-376, 784], [-424, 896], [-400, 1008]], o: { walk: 4, park: 0, width: 8.6 } },
  { name: 'Calle Ceiba', at: [[-70, 0], [-98, 112], [-44, 224], [-70, 336]], o: { walk: 5, park: 0, width: 9 } },
  // downtown's long S, through the towers and square across Cordova Way's corner; and the bay side of the island, following the water
  { name: 'Coconut Bend', at: [[-180, -448], [-151, -336], [-180, -224], [-209, -112], [-180, 0]], o: { walk: 5, park: 0, width: 9 } },
  { name: 'Pelican Bend', at: [[410, -112], [388, 0], [431, 112], [410, 224]], o: { walk: 4.5, park: 0, width: 8.6 } },
];

export function buildMap(foot?: Record<string, { min: { x: number; z: number }; max: { x: number; z: number } }>): CityMap {
  const r = rng(20261201);
  const roads: Road[] = [];
  /** the streets as first drawn, whole: the passes that lay the old town go by these, so it comes out as it always has */
  const laid: Road[] = [];
  const add = (x0: number, z0: number, x1: number, z1: number, lanes: number, name: string, o: Partial<Road> = {}) => {
    const park = o.park ?? (lanes === 1 && !o.bridge ? 2.5 : 0);
    const width = o.width ?? lanes * 2 * 3.4 + (o.median ?? 0) + park * 2;
    const one = (a: number, b: number): Road => ({ id: roads.length, x0, z0: a, x1, z1: b, lanes, width, median: o.median ?? 0, name, walk: o.walk ?? 4.0, bridge: o.bridge, park });
    laid.push(one(z0, z1));
    const gone = x0 === x1 && !o.bridge && !o.width ? SHUT.filter((q) => q.x === x0 && q.z0 >= z0 && q.z1 <= z1) : [];
    let from = z0;
    for (const q of gone) { if (q.z0 > from) roads.push(one(from, q.z0)); from = q.z1; }
    if (!gone.length || from < z1) roads.push(one(from, z1));
  };
  // ---- the island
  const iz0 = -560, iz1 = 560;
  add(600, iz0, 600, iz1, 1, 'Seawall Avenue', { walk: 5 });
  add(500, iz0, 500, iz1, 2, 'Marisol Avenue', { median: 4 });
  add(410, iz0, 410, iz1, 1, 'Pelican Avenue');
  for (let z = iz0; z <= iz1; z += 112) add(410, z, 600, z, 1, `${Math.round((z - iz0) / 112) + 1}${['st', 'nd', 'rd'][Math.round((z - iz0) / 112)] ?? 'th'} Street`);
  // (the two streets that end on Pelican Bend reach as far as it has moved; `laid` keeps them as they were)
  for (const rd of roads) if (rd.x0 === 410 && rd.x1 === 600 && (rd.z0 === 0 || rd.z0 === 112)) rd.x0 = rd.z0 ? 431 : 388;
  // ---- causeways
  add(140, -336, 410, -336, 2, 'Sunrise Causeway', { median: 2, walk: 2, bridge: true });
  add(140, 336, 410, 336, 2, 'Heron Causeway', { median: 2, walk: 2, bridge: true });
  // ---- mainland grid
  const xs = [-640, -520, -400, -290, -180, -70, 40, 140];
  const zsMain = [-780, -660, -556, -448, -336, -224, -112, 0, 112, 224, 336, 448, 560];
  for (const x of xs) {
    const big = x === -290 || x === 140;
    const z0 = x < -400 ? -448 : -780;
    add(x, z0, x, 560, big ? 2 : 1, x === -290 ? 'Tamarind Boulevard' : x === 140 ? 'Bayshore Drive' : `${['Cypress', 'Mahogany', 'Gumbo Limbo', 'Tamarind', 'Coconut', 'Poinciana', 'Hibiscus', 'Bayshore'][xs.indexOf(x)]} Avenue`, { median: x === -290 ? 6 : 0 });
  }
  for (const z of zsMain) {
    const x0 = z < -448 ? -290 : -640;
    const big = z === -336 || z === 336 || z === 0;
    add(x0, z, 140, z, big ? 2 : 1, z === 0 ? 'Avenida Sol' : `${Math.abs(Math.round(z / 112))}${z < 0 ? ' North' : ' South'} Street`, { median: big ? 3 : 0 });
  }
  const nOld = laid.length;
  // ---- north: the avenues run on through the port yards to Airport Boulevard
  for (const x of xs) {
    const top = x < -400 ? -448 : -780;
    add(x, -1120, x, top, x === -290 || x === 140 ? 2 : 1, x === -290 ? 'Tamarind Boulevard' : x === 140 ? 'Bayshore Drive' : `${['Cypress', 'Mahogany', 'Gumbo Limbo', 'Tamarind', 'Coconut', 'Poinciana', 'Hibiscus', 'Bayshore'][xs.indexOf(x)]} Avenue`, { median: x === -290 ? 6 : 0 });
  }
  add(-290, -892, 140, -892, 1, 'Dockyard Street');
  add(-290, -1004, 140, -1004, 1, 'Container Row');
  add(-640, -1120, 140, -1120, 2, 'Airport Boulevard', { median: 3 });
  // ---- south: Kingfisher Grove and the estates
  // (the Estates' middle has no straight streets: a lake, and Heron Lake Drive round it, below)
  for (const x of xs) add(x, 560, x, x === -520 ? 1120 : 1456, x === -290 || x === 140 ? 2 : 1, x === -290 ? 'Tamarind Boulevard' : x === 140 ? 'Bayshore Drive' : `${['Cypress', 'Mahogany', 'Gumbo Limbo', 'Tamarind', 'Coconut', 'Poinciana', 'Hibiscus', 'Bayshore'][xs.indexOf(x)]} Avenue`, { median: x === -290 ? 6 : 0 });
  for (let z = 672; z <= 1456; z += 112) {
    const big = z === 1008;
    add(z === 1232 || z === 1344 ? -400 : -640, z, 140, z, big ? 2 : 1, big ? 'Kingfisher Parkway' : `${Math.round((z - 560) / 112)} Grove Street`, { median: big ? 3 : 0 });
  }
  // ---- west: the Glades
  add(-1700, 0, -640, 0, 2, 'Glades Parkway');
  add(-1500, 448, -640, 448, 1, 'Sawgrass Trail', { park: 0 });
  add(-1200, -600, -1200, 800, 1, 'Airboat Road', { park: 0 });
  add(-1600, -520, -1600, 600, 1, 'Gator Run', { park: 0 });
  // ---- the Overseas Bridge to Coquina Key
  add(500, 560, 500, 1600, 1, 'Overseas Bridge', { walk: 1.6, bridge: true });
  add(400, 1600, 780, 1600, 1, 'Coquina Drive');
  add(400, 1740, 780, 1740, 1, 'Lighthouse Road');
  add(400, 1880, 780, 1880, 1, 'Shore Road');
  for (const x of [400, 590, 780]) add(x, 1600, x, 1880, 1, x === 590 ? 'Conch Street' : x === 400 ? 'Bayside Lane' : 'Reef Lane');
  add(500, 1600, 500, 1740, 1, 'Harbor Lane');
  // ---- across the canal: the Sapphire Strip and Los Mangos (built on with their own dice, after the rest: the old town keeps its houses)
  const nSur = laid.length;
  const zsSur = [1680, 1792, 1904, 2016, 2128, 2240, 2352];
  for (const x of [-640, -290, 140]) {
    add(x, 1456, x, 1520, x === -640 ? 1 : 2, x === -290 ? 'Tamarind Boulevard' : x === 140 ? 'Bayshore Drive' : 'Cypress Avenue', { median: x === -640 ? 0 : 3 });
    add(x, 1520, x, 1600, x === -640 ? 1 : 2, x === -290 ? 'Tamarind Bridge' : x === 140 ? 'Strip Bridge' : 'Mangos Bridge', { median: x === -640 ? 0 : 2, walk: 2, bridge: true });
  }
  for (const x of xs) {
    const big = x === -290 || x === 140;
    add(x, 1600, x, 2352, big ? 2 : 1, x === 140 ? 'Sapphire Strip' : x === -290 ? 'Tamarind Boulevard' : `${['Calle Mango', 'Calle Guava', 'Calle Papaya', 'Tamarind', 'Calle Coco', 'Avenida Azul', 'Avenida Perla', 'Sapphire Strip'][xs.indexOf(x)]}`, { median: x === 140 ? 4 : big ? 3 : 0, walk: x === 140 ? 6 : 4 });
  }
  add(-640, 1600, 140, 1600, 1, 'Canal Street', { walk: 5 });
  for (const z of zsSur) {
    const big = z === 1904 || z === 2240;
    add(-640, z, 140, z, big ? 2 : 1, z === 1904 ? 'Sapphire Boulevard' : z === 2240 ? 'Avenida de los Mangos' : `${Math.round((z - 1568) / 112)} Canal Street`, { median: big ? 3 : 0 });
  }
  add(140, 1740, 400, 1740, 2, 'Sapphire Causeway', { median: 2, walk: 2, bridge: true });
  const nSurEnd = laid.length;
  const nGrid = roads.length, nLaid = laid.length;
  // ---- off the grid. Diagonal Sol: from Tamarind Boulevard down through the Calle into the Grove, corner to corner
  const slant = (pts: [number, number][], lanes: number, name: string, o: Partial<Road>) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      add(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], lanes, name, o);
      roads[roads.length - 1].slant = true;
    }
  };
  slant([[-290, 336], [-180, 448], [-70, 560], [40, 672], [140, 784]], 1, 'Diagonal Sol', { walk: 5, park: 0, width: 9 });
  // Cordova Way: the old cart road, older than the grid, up through the towers from Tamarind Boulevard to the bay
  slant([[-290, -112], [-180, -224], [-70, -336], [40, -448], [140, -556]], 1, 'Cordova Way', { walk: 5, park: 0, width: 9 });
  // Paseo Coral: across the island from the bay to the beach
  slant([[410, -112], [500, 0], [600, 112]], 1, 'Paseo Coral', { walk: 5, park: 0, width: 9 });
  // The Crescent: off Bayshore Drive and round the new point, back to it three blocks on
  const bow: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, z = 896 + 448 * t;
    bow.push([i === 0 || i === 12 ? 140 : 140 + 118 * Math.pow(Math.sin(Math.PI * t), 0.8), z]);
  }
  slant(bow, 1, 'The Crescent', { walk: 5, park: 0, width: 9 });
  // the winding streets: square across each street they meet, swinging over in between
  for (const w of WIND) {
    const pts: [number, number][] = [];
    for (let i = 0; i + 1 < w.at.length; i++) {
      const [xa, za] = w.at[i], [xb, zb] = w.at[i + 1];
      for (const k of [0, 2, 3, 4, 5, 6]) pts.push([xa + (xb - xa) * (0.5 - 0.5 * Math.cos((Math.PI * k) / 8)), za + ((zb - za) * k) / 8]);
    }
    pts.push(w.at[w.at.length - 1]);
    slant(pts, 1, w.name, w.o);
  }
  // Heron Lake Drive: round the water, both ways, from Mahogany Avenue down to the last street
  // (each arm leaves its junction at a little under 45 degrees: any flatter and it lies on top of the cross street, its lanes in the other's)
  const arm = [[0, 0], [19, 23], [38, 47], [56, 74], [70, 106], [79, 138]];
  for (const side of [-1, 1]) {
    const ring: [number, number][] = [
      ...arm.map(([x, z]): [number, number] => [-520 + side * x, 1120 + z]),
      [-520 + side * 82, 1288],
      ...arm.slice().reverse().map(([x, z]): [number, number] => [-520 + side * x, 1456 - z]),
    ];
    slant(ring, 1, side < 0 ? 'Heron Lake Drive' : 'East Lake Drive', { walk: 4, park: 0, width: 8.4 });
  }
  const shores: Shore[] = [];
  {
    // the point it runs round: wider than the road by a park and a promenade, its edge never quite regular
    const pts: [number, number][] = [[150, 868]];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      pts.push([154 + 156 * Math.pow(Math.sin(Math.PI * t), 0.62) + 5 * Math.sin(i * 1.1) * Math.sin(Math.PI * t), 868 + 504 * t]);
    }
    pts.push([150, 1372]);
    const xs2 = pts.map((p) => p[0]), zs2 = pts.map((p) => p[1]);
    shores.push({ pts, kind: 'park', box: { x0: Math.min(...xs2), z0: Math.min(...zs2), x1: Math.max(...xs2), z1: Math.max(...zs2) } });
  }
  const plazas: CityMap['plazas'] = [
    { x: -180, z: 448, r: 44, name: 'Plaza de las Palmas' }, { x: -70, z: 560, r: 44, name: 'Plaza Dominó' }, { x: 40, z: 672, r: 42, name: 'Mango Square' },
    { x: -180, z: -224, r: 43, name: 'Exchange Square', up: true }, { x: -70, z: -336, r: 44, name: 'Courthouse Square', up: true }, { x: 40, z: -448, r: 42, name: 'Mercado Norte', up: true },
    { x: 500, z: 0, r: 38, name: 'Plaza Coral' },
  ];
  // ---- junctions: every crossing of two roads (or a T)
  const nodes: Node[] = [];
  const nodeAt = (x: number, z: number) => {
    for (const n of nodes) if (Math.abs(n.x - x) < 0.5 && Math.abs(n.z - z) < 0.5) return n;
    const n: Node = { id: nodes.length, x, z, edges: [], signal: false, roads: [] };
    nodes.push(n);
    return n;
  };
  const pointsOn: number[][] = roads.map(() => []);
  for (let i = 0; i < nGrid; i++) {
    const a = roads[i];
    const av = a.x0 === a.x1;
    for (let j = i + 1; j < nGrid; j++) {
      const b = roads[j];
      const bv = b.x0 === b.x1;
      if (av === bv) continue;
      const v = av ? a : b, h = av ? b : a;
      const x = v.x0, z = h.z0;
      const inV = z >= Math.min(v.z0, v.z1) - 0.1 && z <= Math.max(v.z0, v.z1) + 0.1;
      const inH = x >= Math.min(h.x0, h.x1) - 0.1 && x <= Math.max(h.x0, h.x1) + 0.1;
      if (inV && inH) {
        const n = nodeAt(x, z);
        if (!n.roads.includes(a.id)) n.roads.push(a.id);
        if (!n.roads.includes(b.id)) n.roads.push(b.id);
        pointsOn[i].push(av ? z : x);
        pointsOn[j].push(bv ? z : x);
      }
    }
  }
  // a slanting road that ends part way along a street: a junction there as well (or the two run through each other unaware)
  for (const s of roads) {
    if (!s.slant) continue;
    for (const [x, z] of [[s.x0, s.z0], [s.x1, s.z1]])
      for (let i = 0; i < nGrid; i++) {
        const a = roads[i], av = a.x0 === a.x1;
        if (av ? a.x0 === x && z > Math.min(a.z0, a.z1) && z < Math.max(a.z0, a.z1) : a.z0 === z && x > Math.min(a.x0, a.x1) && x < Math.max(a.x0, a.x1)) pointsOn[i].push(av ? z : x);
      }
  }
  const edges: Edge[] = [];
  for (const rd of roads) {
    if (rd.slant) {
      const A = nodeAt(rd.x0, rd.z0), B = nodeAt(rd.x1, rd.z1), len = Math.hypot(B.x - A.x, B.z - A.z);
      const e: Edge = { id: edges.length, a: A.id, b: B.id, road: rd.id, len, dx: (B.x - A.x) / len, dz: (B.z - A.z) / len };
      edges.push(e);
      for (const n of [A, B]) {
        if (!n.roads.includes(rd.id)) n.roads.push(rd.id);
        n.edges.push(e.id);
      }
      continue;
    }
    const v = rd.x0 === rd.x1;
    const pts = [...new Set([...(pointsOn[rd.id]), v ? rd.z0 : rd.x0, v ? rd.z1 : rd.x1].map((p) => Math.round(p * 10) / 10))].sort((p, q) => p - q);
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = v ? nodeAt(rd.x0, pts[k]) : nodeAt(pts[k], rd.z0);
      const B = v ? nodeAt(rd.x0, pts[k + 1]) : nodeAt(pts[k + 1], rd.z0);
      if (!A.roads.includes(rd.id)) A.roads.push(rd.id);
      if (!B.roads.includes(rd.id)) B.roads.push(rd.id);
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      const e: Edge = { id: edges.length, a: A.id, b: B.id, road: rd.id, len, dx: (B.x - A.x) / len, dz: (B.z - A.z) / len };
      edges.push(e);
      A.edges.push(e.id);
      B.edges.push(e.id);
    }
  }
  for (const n of nodes) n.signal = n.edges.length >= 3 && !n.roads.some((id) => roads[id].bridge && n.edges.length < 4) && n.x > GLADES.x1 - 1;

  // ---- land
  const rects: Rect[] = [];
  rects.push({ x0: MAIN.x0, z0: MAIN.z0, x1: MAIN.x1 + 12, z1: MAIN.z1, kind: 'land' });
  rects.push({ x0: ISLAND.x0 - 12, z0: ISLAND.z0, x1: ISLAND.x1, z1: ISLAND.z1, kind: 'land' });
  rects.push({ x0: BEACH.x0, z0: ISLAND.z0, x1: BEACH.x1, z1: ISLAND.z1, kind: 'sand', slope: { axis: 'x', from: 665, dir: 1 } });
  // the park strip between Seawall Ave and the sand
  rects.push({ x0: 612, z0: ISLAND.z0 + 20, x1: BEACH.x0, z1: ISLAND.z1 - 20, kind: 'park' });
  // marina docks on the bay
  for (let k = 0; k < 6; k++) rects.push({ x0: 152, z0: -60 + k * 30, x1: 205, z1: -57 + k * 30, kind: 'dock' });
  rects.push({ x0: 152, z0: -66, x1: 160, z1: 100, kind: 'dock' });
  // swamp to the west of the suburbs
  rects.push({ x0: MAIN.x0, z0: -448, x1: -660, z1: 560, kind: 'swamp' });
  // the new county
  rects.push({ x0: NORTH.x0, z0: NORTH.z0, x1: NORTH.x1 + 12, z1: NORTH.z1, kind: 'land' });
  rects.push({ x0: SOUTH.x0, z0: SOUTH.z0, x1: SOUTH.x1 + 12, z1: SOUTH.z1, kind: 'land' });
  rects.push({ x0: GLADES.x0, z0: GLADES.z0, x1: GLADES.x1, z1: GLADES.z1, kind: 'swamp' });
  rects.push({ x0: KEY.x0, z0: KEY.z0, x1: KEY.x1, z1: KEY.z1, kind: 'land' });
  rects.push({ x0: SUR.x0, z0: SUR.z0, x1: SUR.x1 + 12, z1: SUR.z1, kind: 'land' });
  // the Strip's beach, south of the last street
  rects.push({ x0: SUR.x0 + 60, z0: SUR.z1, x1: SUR.x1, z1: SUR.z1 + 60, kind: 'sand', slope: { axis: 'z', from: SUR.z1 + 16, dir: 1 } });
  // Parque de los Mangos
  rects.push({ x0: -500, z0: 2030, x1: -410, z1: 2115, kind: 'green' });
  // the key's beach faces south
  rects.push({ x0: KEY.x0 + 20, z0: KEY.z1, x1: KEY.x1, z1: KEY.z1 + 70, kind: 'sand', slope: { axis: 'z', from: KEY.z1 + 18, dir: 1 } });
  // the airport apron (runway, taxiway, stands) between Airport Boulevard and the sea
  rects.push({ x0: -680, z0: -1700, x1: 140, z1: -1140, kind: 'apron' });
  // Kingfisher Park, both sides of Coconut Avenue
  rects.push({ x0: -276, z0: 1018, x1: -190, z1: 1110, kind: 'green' });
  rects.push({ x0: -170, z0: 1018, x1: -80, z1: 1110, kind: 'green' });
  // Glades ponds and channels (on the 40 m ground grid)
  // (each pond is a cluster of grid rects for a ragged outline; all keep clear of the roads)
  for (const [x0, z0, x1, z1] of [
    [-1520, 80, -1280, 400], [-1560, 120, -1520, 360], [-1400, 40, -1280, 80], [-1280, 160, -1240, 320],
    [-1160, -680, -800, -80], [-1120, -720, -920, -680], [-800, -560, -760, -200], [-1000, -80, -880, -40],
    [-1160, 120, -840, 400], [-1120, 40, -960, 120], [-840, 200, -760, 360],
    [-1520, -680, -1280, -80], [-1560, -560, -1520, -240], [-1440, -720, -1320, -680], [-1280, -400, -1240, -160],
    [-1160, 520, -800, 840], [-1000, 480, -880, 520], [-800, 600, -760, 760],
    [-1560, 520, -1280, 840], [-1480, 840, -1320, 880],
    // Heron Lake: rounded off, in 10 m steps (each piece runs a little way into the next: no shoreline between them)
    [-570, 1250, -470, 1330], [-560, 1220, -480, 1254], [-560, 1326, -480, 1360], [-550, 1200, -490, 1224], [-550, 1356, -490, 1380], [-540, 1180, -500, 1204], [-540, 1376, -500, 1400],
  ]) rects.push({ x0, z0, x1, z1, kind: 'pond' });

  const ponds = rects.filter((q) => q.kind === 'pond');
  const bridges = roads.filter((rd) => rd.bridge);
  const onBridge = (x: number, z: number) => {
    for (const rd of bridges) {
      const hw = rd.width / 2 + rd.walk;
      if (rd.x0 === rd.x1) {
        if (z >= rd.z0 - 1 && z <= rd.z1 + 1 && Math.abs(x - rd.x0) <= hw) return true;
      } else if (x >= Math.min(rd.x0, rd.x1) - 1 && x <= Math.max(rd.x0, rd.x1) + 1 && Math.abs(z - rd.z0) <= hw) return true;
    }
    return false;
  };
  const isLand = (x: number, z: number) => {
    for (const q of ponds) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return onBridge(x, z);
    for (const q of rects) if (q.kind !== 'pond' && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) return true;
    for (const q of shores) if (inShore(q, x, z)) return true;
    return onBridge(x, z);
  };
  const sands = rects.filter((q) => q.kind === 'sand' && q.slope);
  const heightAt = (x: number, z: number) => {
    for (const q of sands) {
      const sl = q.slope!;
      const ext = 30;
      const inX = sl.axis === 'x' ? x >= q.x0 && x <= q.x1 + ext : x >= q.x0 && x <= q.x1;
      const inZ = sl.axis === 'z' ? z >= q.z0 && z <= q.z1 + ext : z >= q.z0 && z <= q.z1;
      if (inX && inZ) {
        const t = Math.max(0, ((sl.axis === 'x' ? x : z) - sl.from) * sl.dir);
        // a long easy beach to the waterline (52 m out), then it shelves quickly: waist deep ten metres in
        return 0.02 - Math.min(t, 52) * 0.0177 - Math.max(0, t - 52) * 0.075;
      }
    }
    return isLand(x, z) ? 0 : -6;
  };
  /** heightAt > level over a whole grid of cell centres, filled shape by shape (asking a million points one by one took
   *  a quarter of a second of the load) */
  const landGrid = (x0: number, z0: number, cell: number, W: number, H: number, level: number) => {
    const out = new Uint8Array(W * H);
    const each = (ax: number, az: number, bx: number, bz: number, f: (x: number, z: number, k: number) => void) => {
      const i0 = Math.max(0, Math.floor((ax - x0) / cell - 0.5)), i1 = Math.min(W - 1, Math.ceil((bx - x0) / cell - 0.5));
      const j0 = Math.max(0, Math.floor((az - z0) / cell - 0.5)), j1 = Math.min(H - 1, Math.ceil((bz - z0) / cell - 0.5));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
          f(x, z, j * W + i);
        }
    };
    for (const q of rects) if (q.kind !== 'pond') each(q.x0, q.z0, q.x1, q.z1, (x, z, k) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && (out[k] = 1));
    for (const q of shores) each(q.box.x0, q.box.z0, q.box.x1, q.box.z1, (x, z, k) => out[k] || (out[k] = inShore(q, x, z) ? 1 : 0));
    for (const q of ponds) each(q.x0, q.z0, q.x1, q.z1, (x, z, k) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && (out[k] = 0));
    for (const rd of roads) if (rd.bridge) each(Math.min(rd.x0, rd.x1) - 30, Math.min(rd.z0, rd.z1) - 30, Math.max(rd.x0, rd.x1) + 30, Math.max(rd.z0, rd.z1) + 30, (x, z, k) => out[k] || (out[k] = onBridge(x, z) ? 1 : 0));
    for (const q of sands) each(q.x0 - 1, q.z0 - 1, q.x1 + 31, q.z1 + 31, (x, z, k) => (out[k] = heightAt(x, z) > level ? 1 : 0));
    return out;
  };
  const roadAt = (x: number, z: number) => {
    for (const rd of roads) if (overRoad(rd, x, z)) return rd;
    return null;
  };

  // ---- buildings along every road frontage (main roads first)
  const lots: Lot[] = [];
  const occ: { x0: number; z0: number; x1: number; z1: number }[] = [];
  let roadsFor = laid.slice(0, nOld);
  const free = (x0: number, z0: number, x1: number, z1: number) => {
    for (const o of occ) if (x0 < o.x1 && x1 > o.x0 && z0 < o.z1 && z1 > o.z0) return false;
    // never on a road (+ its sidewalk)
    for (const rd of roadsFor) {
      const v = rd.x0 === rd.x1;
      const hw = rd.width / 2 + rd.walk + 0.5;
      const rx0 = v ? rd.x0 - hw : Math.min(rd.x0, rd.x1) - hw, rx1 = v ? rd.x0 + hw : Math.max(rd.x0, rd.x1) + hw;
      const rz0 = v ? Math.min(rd.z0, rd.z1) - hw : rd.z0 - hw, rz1 = v ? Math.max(rd.z0, rd.z1) + hw : rd.z0 + hw;
      if (x0 < rx1 && x1 > rx0 && z0 < rz1 && z1 > rz0) return false;
    }
    // on land, off the sand and the park
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) if (!isLand(px, pz)) return false;
    for (const q of rects) if ((q.kind === 'sand' || q.kind === 'park' || q.kind === 'swamp' || q.kind === 'green' || q.kind === 'apron' || q.kind === 'pond') && x0 < q.x1 && x1 > q.x0 && z0 < q.z1 && z1 > q.z0) {
      // the Glades are swamp, but a few places stand by its roads
      if (q.kind === 'swamp' && q.x0 === GLADES.x0) continue;
      return false;
    }
    return true;
  };
  const placeAlong = (order: Road[], r: () => number) => {
  for (const rd of order) {
    const v = rd.x0 === rd.x1;
    const L = v ? rd.z1 - rd.z0 : rd.x1 - rd.x0;
    for (const side of [-1, 1]) {
      // Seawall Ave: buildings only on the west side (the beach is east)
      if (rd.name === 'Seawall Avenue' && side > 0) continue;
      let s = 14 + r() * 6;
      while (s < L - 10) {
        const px = v ? rd.x0 : rd.x0 + s;
        const pz = v ? rd.z0 + s : rd.z0;
        const zone = zoneAt(px + (v ? side * 30 : 0), pz + (v ? 0 : side * 30));
        const zt = ZONE_TYPES[zone];
        if (!zt) {
          s += 30;
          continue;
        }
        if (zt.sparse && r() < zt.sparse) {
          s += 40 + r() * 60;
          continue;
        }
        const type = zt.types[Math.floor(r() * zt.types.length)];
        const [W, D] = foot?.[type] ? [foot[type].max.x - foot[type].min.x, foot[type].max.z - foot[type].min.z] : FOOT[type];
        const off = rd.width / 2 + rd.walk + zt.setback + D / 2;
        // front faces the road: building local +Z (front) points from the lot toward the road
        let cx: number, cz: number, rot: number, hw: number, hd: number;
        if (v) {
          cx = rd.x0 + side * off;
          cz = rd.z0 + s + W / 2;
          rot = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          hw = D / 2;
          hd = W / 2;
        } else {
          cx = rd.x0 + s + W / 2;
          cz = rd.z0 + side * off;
          rot = side > 0 ? Math.PI : 0;
          hw = W / 2;
          hd = D / 2;
        }
        if (free(cx - hw, cz - hd, cx + hw, cz + hd)) {
          occ.push({ x0: cx - hw - 0.5, z0: cz - hd - 0.5, x1: cx + hw + 0.5, z1: cz + hd + 0.5 });
          lots.push({ type, x: cx, z: cz, rot, tint: zt.tints[Math.floor(r() * zt.tints.length)], hw, hd, zone });
          s += W + 2 + r() * (zone === 'suburb' ? 6 : 3);
        } else {
          s += 6;
        }
      }
    }
  }
  };
  const byLanes = (a: Road, b: Road) => b.lanes - a.lanes || (a.name.startsWith('Seawall') ? -1 : 1);
  placeAlong(laid.slice(0, nOld).filter((rd) => !rd.bridge).sort(byLanes), r);
  // the new roads: drop the old lots they run through, then build along them
  const grid = laid.slice(0, nLaid);
  roadsFor = grid;
  const r2 = rng(20261202);
  const hitsRoad = (l: Lot) => laid.slice(nOld, nLaid).some((rd) => {
    const v = rd.x0 === rd.x1;
    const hw = rd.width / 2 + rd.walk + 0.5;
    const rx0 = v ? rd.x0 - hw : Math.min(rd.x0, rd.x1) - hw, rx1 = v ? rd.x0 + hw : Math.max(rd.x0, rd.x1) + hw;
    const rz0 = v ? Math.min(rd.z0, rd.z1) - hw : rd.z0 - hw, rz1 = v ? Math.max(rd.z0, rd.z1) + hw : rd.z0 + hw;
    return l.x - l.hw < rx1 && l.x + l.hw > rx0 && l.z - l.hd < rz1 && l.z + l.hd > rz0;
  });
  for (let k = lots.length - 1; k >= 0; k--) if (hitsRoad(lots[k])) {
    lots.splice(k, 1);
    occ.splice(k, 1);
  }
  // the airport: terminal + tower + hangars + parking on the apron's edge, facing the boulevard
  const manual = (type: string, x: number, z: number, rot: number, tint: [number, number, number] = [1, 1, 1]) => {
    const fw = foot?.[type] ? foot[type].max.x - foot[type].min.x : FOOT[type]?.[0] ?? 20;
    const fd = foot?.[type] ? foot[type].max.z - foot[type].min.z : FOOT[type]?.[1] ?? 20;
    const turned = Math.abs(Math.sin(rot)) > 0.5;
    const hw = (turned ? fd : fw) / 2, hd = (turned ? fw : fd) / 2;
    occ.push({ x0: x - hw - 0.5, z0: z - hd - 0.5, x1: x + hw + 0.5, z1: z + hd + 0.5 });
    lots.push({ type, x, z, rot, tint, hw, hd, zone: zoneAt(x, z) });
  };
  manual('terminal_a', -250, -1200, 0, [1, 1, 1]);
  manual('ctower_a', 20, -1190, Math.PI);
  for (const x of [-620, -560, -500]) manual('ware_a', x, -1185, Math.PI, [0.93, 0.93, 0.92]);
  manual('garage_a', -420, -1175, 0);
  const sur = new Set(laid.slice(nSur, nSurEnd));
  // (the Strip's two casinos stand where they always will, before anything else is built there)
  manual('tower_b', 108, 1848, Math.PI / 2, [1, 0.96, 0.9]);
  manual('deco_a', 112, 2072, Math.PI / 2, [1, 0.9, 0.86]);
  placeAlong(laid.slice(nOld, nLaid).filter((rd) => !rd.bridge && !sur.has(rd)).sort(byLanes), r2);
  placeAlong([...sur].filter((rd) => !rd.bridge).sort(byLanes), rng(20261217));
  // skyline variety: half the towers swap for a same-footprint sibling (bronze glass, green glass)
  const r3 = rng(20261204);
  for (const l of lots) {
    if (l.type === 'tower_a' && r3() < 0.5 && (!foot || foot['tower_d'])) l.type = 'tower_d';
    else if (l.type === 'tower_c' && r3() < 0.5 && (!foot || foot['tower_e'])) l.type = 'tower_e';
    else if (l.type === 'tower_b' && r3() < 0.45 && (!foot || foot['tower_f'])) l.type = 'tower_f';
    else if (l.type === 'house_a' && r3() < 0.35 && (!foot || foot['house_c'])) l.type = 'house_c';
    else if (l.type === 'house_b' && r3() < 0.35 && (!foot || foot['house_d'])) l.type = 'house_d';
  }

  // the bank: four corner shops give way to its branches (the same plot, so nothing else moves)
  const banks: Lot[] = [];
  if (!foot || foot['bank_a'])
    for (const [x, z] of [[522, -46], [67, -22], [-150, 358], [71, 1031]]) {
      let b: Lot | null = null;
      for (const l of lots) if (l.type === 'shops_a' && (!b || Math.hypot(l.x - x, l.z - z) < Math.hypot(b.x - x, b.z - z))) b = l;
      if (b) {
        b.type = 'bank_a';
        b.tint = [1, 1, 1];
        banks.push(b);
      }
    }

  // ---- props
  const props: PropPlacement[] = [];
  const P = (type: string, x: number, z: number, rot = 0, scale?: number) => props.push({ type, x, z, rot, scale });
  for (const rd of grid) {
    const v = rd.x0 === rd.x1;
    const L = v ? rd.z1 - rd.z0 : rd.x1 - rd.x0;
    const zone = zoneAt(v ? rd.x0 : (rd.x0 + rd.x1) / 2, v ? (rd.z0 + rd.z1) / 2 : rd.z0);
    const tropical = ['deco', 'island', 'calle', 'downtown', 'grove', 'key', 'overseas', 'airport', 'strip', 'mangos'].includes(zone);
    const wild = zone === 'glades';
    for (let s = 10; s < L - 6; s += rd.bridge ? 40 : 34) {
      for (const side of [-1, 1]) {
        const off = rd.width / 2 + (rd.bridge ? rd.walk - 0.6 : 0.9);
        const x = v ? rd.x0 + side * off : rd.x0 + s;
        const z = v ? rd.z0 + s : rd.z0 + side * off;
        if (nearNode(nodes, x, z, rd.width / 2 + 9)) continue;
        // street light (arm over the road)
        if (wild) {
          // the Glades: a lamp now and then, cabbage palms on the verge
          if (Math.round(s / 34) % 4 === 0 && side > 0) P('streetlight', x, z, v ? Math.PI / 2 : 0);
          else if (r() < 0.45) {
            const px = v ? rd.x0 + side * (off + 3 + r() * 6) : x, pz = v ? z : rd.z0 + side * (off + 3 + r() * 6);
            P(r() < 0.6 ? 'palm_sabal' : 'seagrape', px, pz, r() * 6.28, 0.8 + r() * 0.4);
          }
        } else if ((Math.round(s / 34) + (side > 0 ? 1 : 0)) % 2 === 0 || rd.bridge) {
          const rot = v ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI;
          P('streetlight', x, z, rot);
        } else if (!rd.bridge && tropical) {
          const px = v ? rd.x0 + side * (off + 1.2) : x, pz = v ? z : rd.z0 + side * (off + 1.2);
          P(r() < 0.5 ? 'palm_royal' : r() < 0.5 ? 'palm_coco' : 'palm_sabal', px, pz, r() * 6.28, 0.85 + r() * 0.3);
        }
        if (!rd.bridge && !wild && r() < 0.18) {
          const k = r();
          const t = k < 0.3 ? 'bench' : k < 0.5 ? 'trash' : k < 0.65 ? 'hydrant' : k < 0.78 ? 'newsbox' : k < 0.9 ? 'bollard' : 'busstop';
          const so = rd.width / 2 + rd.walk - (t === 'busstop' ? 1.2 : 1.0);
          const bx = v ? rd.x0 + side * so : rd.x0 + s + 8;
          const bz = v ? rd.z0 + s + 8 : rd.z0 + side * so;
          if (!nearNode(nodes, bx, bz, rd.width / 2 + 8)) P(t, bx, bz, v ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : side > 0 ? Math.PI : 0);
        }
      }
      // palms down the median
      if (rd.median >= 3 && !rd.bridge && !nearNode(nodes, v ? rd.x0 : rd.x0 + s, v ? rd.z0 + s : rd.z0, rd.width / 2 + 6)) {
        P(r() < 0.6 ? 'palm_royal' : 'palm_sabal', v ? rd.x0 : rd.x0 + s + 17, v ? rd.z0 + s + 17 : rd.z0, r() * 6.28, 0.9 + r() * 0.2);
      }
    }
  }
  // the small things on the sidewalks (props/clutter.kiln.js), with their own dice so the rest of the city stays put;
  // the light renderer goes without them (a draw each, on a machine short of draws)
  if (!LITE) {
    const rc = rng(20261211);
    const taken: { x: number; z: number }[] = props.filter((p) => p.type === 'streetlight' || p.type === 'busstop' || p.type === 'bench' || p.type === 'signal' || p.type.startsWith('palm')).map((p) => ({ x: p.x, z: p.z }));
    const clear = (x: number, z: number, d: number) => !taken.some((q) => Math.abs(q.x - x) < d && Math.abs(q.z - z) < d);
    const put = (type: string, x: number, z: number, rot: number, d = 1.6) => {
      if (!clear(x, z, d)) return;
      taken.push({ x, z });
      props.push({ type, x, z, rot });
    };
    for (const rd of grid) {
      if (rd.bridge || rd.walk < 2) continue;
      const v = rd.x0 === rd.x1;
      const L = v ? rd.z1 - rd.z0 : rd.x1 - rd.x0;
      const zone = zoneAt(v ? rd.x0 : (rd.x0 + rd.x1) / 2, v ? (rd.z0 + rd.z1) / 2 : rd.z0);
      if (zone === 'glades' || zone === 'swamp' || zone === 'airport') continue;
      const busy = zone === 'downtown' || zone === 'deco' || zone === 'calle' || zone === 'island';
      for (const side of [-1, 1]) {
        // across the sidewalk: by the kerb, and by the buildings
        const kerb = rd.width / 2 + 0.5, wall = rd.width / 2 + rd.walk - 0.9;
        const at = (s: number, off: number) => (v ? [rd.x0 + side * off, rd.z0 + s] : [rd.x0 + s, rd.z0 + side * off]);
        const face = v ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : side > 0 ? Math.PI : 0;
        const away = v ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI;
        for (let s = 14; s < L - 12; s += 6) {
          const [kx, kz] = at(s, kerb), [wx, wz] = at(s, wall);
          if (nearNode(nodes, kx, kz, rd.width / 2 + 7)) continue;
          const k = rc();
          // by the kerb: meters along the parking, a planter or a post now and then
          if (rd.park && k < (busy ? 0.32 : 0.16)) put('meter', kx, kz, face, 1);
          else if (busy && k > 0.93) put('planter', kx + (v ? side * 0.2 : 0), kz + (v ? 0 : side * 0.2), v ? 0 : Math.PI / 2, 2.4);
          else if (k > 0.89 && k <= 0.93) put('signpost', kx, kz, face);
          const k2 = rc();
          // by the buildings: cafe tables, potted palms, mailboxes, bike racks
          if (busy && k2 < 0.12) put('cafe', wx, wz, v ? 0 : Math.PI / 2, 2.2);
          else if (busy && k2 < 0.2) put('potpalm', wx, wz, rc() * 6.28, 1.4);
          else if (k2 > 0.965) put('mailbox', wx, wz, away);
          else if (busy && k2 > 0.94) put('bikerack', wx, wz, v ? Math.PI / 2 : 0, 2);
          else if (k2 > 0.925 && zone === 'port') put('cone', kx, kz, rc() * 6.28, 0.6);
        }
        // a post on each corner it reaches
        const [cx0, cz0] = at(rd.width / 2 + 7.5, kerb), [cx1, cz1] = at(L - rd.width / 2 - 7.5, kerb);
        if (rc() < 0.7) put('signpost', cx0, cz0, face);
        if (rc() < 0.7) put('signpost', cx1, cz1, face);
      }
    }
    // road works: a few rows of cones on the quieter streets
    for (let i = 0; i < 18; i++) {
      const rd = grid[Math.floor(rc() * nLaid)];
      if (rd.bridge || rd.lanes > 2) continue;
      const v = rd.x0 === rd.x1, L = v ? rd.z1 - rd.z0 : rd.x1 - rd.x0, s0 = 20 + rc() * Math.max(1, L - 60), off = rd.width / 2 - 1.6;
      for (let j = 0; j < 6; j++) {
        const x = v ? rd.x0 + off : rd.x0 + s0 + j * 2.4, z = v ? rd.z0 + s0 + j * 2.4 : rd.z0 + off;
        if (!nearNode(nodes, x, z, rd.width / 2 + 6)) props.push({ type: 'cone', x, z, rot: rc() * 6.28 });
      }
    }
  }
  // parked cars in the parking lanes, nose with the traffic on that side, gaps for hydrants and stops
  const parked: ParkedCar[] = [];
  const blockers = props.filter((p) => p.type === 'hydrant' || p.type === 'busstop' || p.type === 'cone');
  for (const rd of grid) {
    if (!rd.park) continue;
    const v = rd.x0 === rd.x1;
    const L = v ? rd.z1 - rd.z0 : rd.x1 - rd.x0;
    const zone = zoneAt(v ? rd.x0 : (rd.x0 + rd.x1) / 2, v ? (rd.z0 + rd.z1) / 2 : rd.z0);
    const fill = zone === 'swamp' ? 0.15 : zone === 'port' ? 0.3 : zone === 'suburb' ? 0.4 : 0.62;
    for (const side of [-1, 1]) {
      const off = rd.width / 2 - rd.park / 2 - 0.05;
      for (let s = 3.2; s < L - 3; s += 6.4) {
        const x = v ? rd.x0 + side * off : rd.x0 + s;
        const z = v ? rd.z0 + s : rd.z0 + side * off;
        if (nearNode(nodes, x, z, 14)) continue;
        if (blockers.some((b) => Math.abs(b.x - x) < 4.5 && Math.abs(b.z - z) < 4.5)) continue;
        if (r() > fill) continue;
        const type = pickCar(zone, r(), true), paints = CAR_SPECS[type].paints;
        // right-hand traffic: the +side of a vertical (+z) road drives toward -z... nose along its lane
        const dirSign = v ? (side > 0 ? -1 : 1) : side > 0 ? 1 : -1;
        const along = v ? (dirSign > 0 ? 0 : Math.PI) : dirSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        // a little slop in how people park
        const j = (r() - 0.5) * 0.5;
        parked.push({ type, x: x + (v ? (r() - 0.5) * 0.25 : j), z: z + (v ? j : (r() - 0.5) * 0.25), rot: along + (r() - 0.5) * 0.04, paint: paints[Math.floor(r() * paints.length)] });
      }
    }
  }

  // boats moored along the marina piers (piers every 30 m from z -60, running x 152 -> 205)
  for (let pz = -60; pz <= 90; pz += 30) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        if (r() < 0.25) continue;
        // Teo's berth on the first pier stays free
        if (pz === 0 && side > 0 && k === 1) continue;
        const big = r() < 0.5;
        const bx = 172 + k * 16 + r() * 3;
        const bz = pz + 1.5 + side * (big ? 3.4 : 2.9);
        P(big ? 'boat_a' : 'boat_b', bx, bz, (side < 0 ? 0 : Math.PI) + (r() - 0.5) * 0.06);
      }
    }
  }

  // signals at the junctions (one mast per corner, arm reaching over the approach)
  for (const n of nodes) {
    if (!n.signal) continue;
    const ws = n.roads.map((id) => roads[id]).filter((w) => !w.slant);
    if (!ws.length) continue;
    const vw = Math.max(...ws.filter((w) => w.x0 === w.x1).map((w) => w.width), 8);
    const hwid = Math.max(...ws.filter((w) => w.z0 === w.z1).map((w) => w.width), 8);
    const cx = vw / 2 + 1.0, cz = hwid / 2 + 1.0;
    P('signal', n.x + cx, n.z + cz, 0);
    P('signal', n.x - cx, n.z - cz, Math.PI);
    P('signal', n.x - cx, n.z + cz, Math.PI / 2);
    P('signal', n.x + cx, n.z - cz, -Math.PI / 2);
  }
  // the beach: palms in the park strip, umbrellas, loungers, lifeguard huts
  for (let z = ISLAND.z0 + 30; z < ISLAND.z1 - 30; z += 9 + r() * 6) {
    P(r() < 0.7 ? 'palm_coco' : 'palm_coco2', 616 + r() * 22, z, r() * 6.28, 0.85 + r() * 0.35);
    // off the promenade path (x 622-628)
    if (r() < 0.35) P('shrub', r() < 0.5 ? 614 + r() * 6 : 631 + r() * 6, z + 4, r() * 6.28);
  }
  for (let z = ISLAND.z0 + 40; z < ISLAND.z1 - 40; z += 7) {
    if (r() < 0.45) {
      const x = 668 + r() * 40;
      P(r() < 0.5 ? 'umbrella_a' : 'umbrella_b', x, z, r() * 6.28);
      if (r() < 0.8) P('lounger', x - 1.6, z + 0.5, -Math.PI / 2 + (r() - 0.5) * 0.3);
      if (r() < 0.5) P('lounger', x + 1.6, z + 0.5, -Math.PI / 2 + (r() - 0.5) * 0.3);
    }
  }
  for (let z = ISLAND.z0 + 80; z < ISLAND.z1 - 40; z += 160) P('lifeguard', 700, z, -Math.PI / 2);
  // greenery: sea grapes and palms in the gaps, mangroves round the Glades ponds
  const gr = rng(20261203);
  const plantIn = (R: { x0: number; x1: number; z0: number; z1: number }, count: number, rr: () => number) => {
  for (let k = 0; k < count; k++) {
    const r = rr;
    const x = R.x0 + r() * (R.x1 - R.x0);
    const z = R.z0 + r() * (R.z1 - R.z0);
    if (rects.some((q) => (q.kind === 'apron' || q.kind === 'sand') && x > q.x0 - 4 && x < q.x1 + 4 && z > q.z0 - 4 && z < q.z1 + 4)) continue;
    if (roadAt(x, z) || !isLand(x, z)) continue;
    let ok = true;
    for (const o of occ) if (x > o.x0 - 2 && x < o.x1 + 2 && z > o.z0 - 2 && z < o.z1 + 2) ok = false;
    for (const rd of grid) {
      const v = rd.x0 === rd.x1;
      const d = v ? Math.abs(x - rd.x0) : Math.abs(z - rd.z0);
      const inside = v ? z > rd.z0 - 5 && z < rd.z1 + 5 : x > rd.x0 - 5 && x < rd.x1 + 5;
      if (inside && d < rd.width / 2 + rd.walk + 1.5) ok = false;
    }
    if (!ok) continue;
    const zone = zoneAt(x, z);
    if (zone === 'port' && r() < 0.8) continue;
    if (zone === 'glades') {
      P(r() < 0.55 ? 'seagrape' : r() < 0.6 ? 'palm_sabal' : 'shrub', x, z, r() * 6.28, 0.7 + r() * 0.7);
      continue;
    }
    P(zone === 'swamp' ? 'seagrape' : r() < 0.4 ? 'seagrape' : r() < 0.5 ? 'palm_sabal' : 'shrub', x, z, r() * 6.28, 0.8 + r() * 0.5);
  }
  };
  plantIn(MAIN, 420, r);
  plantIn(NORTH, 160, gr);
  plantIn(SOUTH, 620, gr);
  plantIn(KEY, 140, gr);
  plantIn(SUR, 520, rng(20261218));
  plantIn(GLADES, 1100, gr);
  // mangroves crowd the pond banks
  for (const q of ponds) {
    const per = 2 * (q.x1 - q.x0 + q.z1 - q.z0);
    for (let k = 0; k < per / 9; k++) {
      let t = gr() * per;
      let x: number, z: number;
      const w = q.x1 - q.x0, h = q.z1 - q.z0;
      const o = -2 + gr() * 7;
      if (t < w) [x, z] = [q.x0 + t, q.z0 - o];
      else if ((t -= w) < h) [x, z] = [q.x1 + o, q.z0 + t];
      else if ((t -= h) < w) [x, z] = [q.x1 - t, q.z1 + o];
      else [x, z] = [q.x0 - o, q.z1 - (t - w)];
      if (roadAt(x, z) || onBridge(x, z)) continue;
      P(gr() < 0.7 ? 'seagrape' : 'palm_sabal', x, z, gr() * 6.28, 0.7 + gr() * 0.6);
    }
  }
  // Kingfisher Park: shade trees and palms round the lawns
  for (const q of rects.filter((q) => q.kind === 'green')) {
    for (let k = 0; k < 26; k++) {
      const x = q.x0 + 4 + gr() * (q.x1 - q.x0 - 8), z = q.z0 + 4 + gr() * (q.z1 - q.z0 - 8);
      if (Math.abs(x - (q.x0 + q.x1) / 2) < 3 || Math.abs(z - (q.z0 + q.z1) / 2) < 3) continue;
      P(gr() < 0.5 ? 'seagrape' : gr() < 0.5 ? 'palm_royal' : 'palm_coco', x, z, gr() * 6.28, 0.9 + gr() * 0.4);
    }
    for (let x = q.x0 + 8; x < q.x1 - 4; x += 16) P('bench', x, (q.z0 + q.z1) / 2 + 2.2, Math.PI);
  }
  // ---- stunt ramps (off the traffic lanes): rise along rot over len to h
  const ramps: Ramp[] = [];
  const RAMP = { len: 9, w: 4.6, h: 2.2 };
  for (const [x, z, rot] of [
    // the airport runway: flat out
    [-400, -1567, Math.PI / 2], [-80, -1567, -Math.PI / 2], [-560, -1440, Math.PI / 2],
    // Ocean Beach sand, north-south runs
    [653, -420, 0], [653, -40, Math.PI], [653, 330, 0], [653, 470, Math.PI],
    // the park strip on the island
    [620, -260, Math.PI], [620, 140, 0],
    // Kingfisher Park
    [-233, 1064, Math.PI / 2], [-125, 1064, -Math.PI / 2],
    // the Glades: over the channels
    [-1214, -40, Math.PI], [-1214, 488, 0], [-1614, 60, 0],
    // the port yards
    [-160, -948, Math.PI / 2], [60, -1060, -Math.PI / 2],
    // Coquina Key beach
    [470, 1935, Math.PI / 2], [650, 1935, -Math.PI / 2],
    // marina: off the end of a pier into the bay
    [196, 91.5, Math.PI / 2],
    // the airport apron
    [-20, -1300, 0],
  ] as [number, number, number][]) {
    ramps.push({ x, z, rot, ...RAMP });
    P('ramp_a', x, z, rot);
  }
  // the port yards: container stacks on the open ground
  const tryFree = (x: number, z: number, hw: number, hd: number) => {
    if (!isLand(x - hw, z - hd) || !isLand(x + hw, z + hd)) return false;
    for (const o of occ) if (x - hw < o.x1 && x + hw > o.x0 && z - hd < o.z1 && z + hd > o.z0) return false;
    for (const rd of grid) {
      const v = rd.x0 === rd.x1;
      const w = rd.width / 2 + rd.walk + 2;
      const rx0 = v ? rd.x0 - w : Math.min(rd.x0, rd.x1) - w, rx1 = v ? rd.x0 + w : Math.max(rd.x0, rd.x1) + w;
      const rz0 = v ? Math.min(rd.z0, rd.z1) - w : rd.z0 - w, rz1 = v ? Math.max(rd.z0, rd.z1) + w : rd.z0 + w;
      if (x - hw < rx1 && x + hw > rx0 && z - hd < rz1 && z + hd > rz0) return false;
    }
    if (ramps.some((rp) => Math.hypot(rp.x - x, rp.z - z) < 30)) return false;
    return !rects.some((q) => (q.kind === 'apron' || q.kind === 'green') && x - hw < q.x1 && x + hw > q.x0 && z - hd < q.z1 && z + hd > q.z0);
  };
  for (let k = 0; k < 260; k++) {
    const x = -280 + gr() * 410, z = -1100 + gr() * 470;
    if (zoneAt(x, z) !== 'port') continue;
    const rot = gr() < 0.5 ? 0 : Math.PI / 2;
    const turned = rot !== 0;
    // a block of 2 x 3 stacks, each 1-3 high (a container is 12.2 x 2.44 x 2.6)
    const bw = turned ? 3 * 2.6 : 2 * 12.6, bd = turned ? 2 * 12.6 : 3 * 2.6;
    if (!tryFree(x, z, bw / 2 + 1, bd / 2 + 1)) continue;
    occ.push({ x0: x - bw / 2, z0: z - bd / 2, x1: x + bw / 2, z1: z + bd / 2 });
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 3; j++) {
        const n = 1 + Math.floor(gr() * 3);
        const a = (i - 0.5) * 12.6, b = (j - 1) * 2.6;
        const cx = x + (turned ? b : a), cz = z + (turned ? a : b);
        for (let h = 0; h < n; h++) props.push({ type: `container_${'abcd'[Math.floor(gr() * 4)]}`, x: cx, z: cz, rot: rot + Math.PI / 2 + (gr() - 0.5) * 0.02, y: h * 2.6 });
      }
  }
  // the airport: jets at the stands, one at the end of the runway, the beacon
  for (const [x, z, rot, t] of [[-330, -1268, 0, 'jet_a'], [-250, -1268, 0, 'jet_a'], [-170, -1268, 0, 'jet_a'], [-560, -1240, 0.3, 'jet_b'], [-500, -1245, -0.25, 'jet_b'], [90, -1500, -Math.PI / 2, 'jet_a']] as [number, number, number, string][]) P(t, x, z, rot);
  // Coquina Key's lighthouse on the point
  P('lighthouse', KEY.x1 - 14, KEY.z1 + 10, 0);

  {
    const slants = roads.slice(nGrid), over = roadNet(slants, 7).any;
    const cut = <T,>(a: T[], gone: (q: T) => boolean) => { for (let i = a.length - 1; i >= 0; i--) if (gone(a[i])) a.splice(i, 1); };
    const covers = (q: { x0: number; z0: number; x1: number; z1: number }, more: number) => {
      const nx = Math.max(1, Math.ceil((q.x1 - q.x0) / 3)), nz = Math.max(1, Math.ceil((q.z1 - q.z0) / 3));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (over(q.x0 + ((q.x1 - q.x0) * i) / nx, q.z0 + ((q.z1 - q.z0) * j) / nz, more)) return true;
      return false;
    };
    // the avenues that went: their lamps, their parked cars and the houses that faced them go too
    /** is a building's ground (points over it, within `reach` of x, z) taken: by anything standing, a road, a square, the water */
    const taken = (pts: [number, number][], x: number, z: number, reach: number, kerb: number) => {
      const O = occ.filter((o) => o.x0 < x + reach && o.x1 > x - reach && o.z0 < z + reach && o.z1 > z - reach);
      const R = roads.filter((q) => overRoad(q, x, z, q.walk + kerb + reach));
      return pts.some(([px, pz]) => O.some((o) => px > o.x0 && px < o.x1 && pz > o.z0 && pz < o.z1) || R.some((q) => overRoad(q, px, pz, q.walk + kerb)) || plazas.some((q) => Math.hypot(q.x - px, q.z - pz) < q.r * 0.8) || !isLand(px, pz));
    };
    const clearOff = (pts: [number, number][], x: number, z: number, reach: number) =>
      cut(props, (p) => Math.abs(p.x - x) < reach + 3.01 && Math.abs(p.z - z) < reach + 3.01 && p.type !== 'signal' && pts.some(([px, pz]) => Math.hypot(p.x - px, p.z - pz) < 3));
    const shut = SHUT.map((q): Road => ({ ...laid.find((l) => l.x0 === q.x && l.x1 === q.x && l.z0 <= q.z0 && l.z1 >= q.z1)!, z0: q.z0 + 14, z1: q.z1 - 14 }));
    const faced = (x: number, z: number, hd: number) => shut.some((q) => Math.abs(x - q.x0) < 34 && z + hd > q.z0 && z - hd < q.z1);
    const went = lots.filter((l) => !banks.includes(l) && Math.abs(Math.sin(l.rot)) > 0.5 && faced(l.x, l.z, 0));
    cut(lots, (l) => went.includes(l));
    cut(occ, (o) => went.some((l) => Math.abs(l.x - (o.x0 + o.x1) / 2) < 1 && Math.abs(l.z - (o.z0 + o.z1) / 2) < 1));
    cut(props, (p) => p.type !== 'signal' && shut.some((q) => overRoad(q, p.x, p.z, q.walk + 1)));
    cut(parked, (p) => shut.some((q) => overRoad(q, p.x, p.z, 2)));
    const inWay = (q: { x0: number; z0: number; x1: number; z1: number }) => covers(q, 5.6) || plazas.some((p) => Math.hypot(Math.max(q.x0 - p.x, 0, p.x - q.x1), Math.max(q.z0 - p.z, 0, p.z - q.z1)) < p.r * 0.72);
    cut(lots, (l) => !banks.includes(l) && inWay({ x0: l.x - l.hw, z0: l.z - l.hd, x1: l.x + l.hw, z1: l.z + l.hd }));
    cut(occ, (o) => inWay({ x0: o.x0 + 0.5, z0: o.z0 + 0.5, x1: o.x1 - 0.5, z1: o.z1 - 0.5 }) && !banks.some((b) => Math.abs(b.x - (o.x0 + o.x1) / 2) < 1 && Math.abs(b.z - (o.z0 + o.z1) / 2) < 1));
    cut(props, (p) => p.type !== 'signal' && over(p.x, p.z, 5.4));
    cut(parked, (p) => over(p.x, p.z, 7));
    // the lights' poles that stood on the corner it cuts: back to its kerb
    for (const p of props) {
      if (p.type !== 'signal') continue;
      const rd = slants.find((q) => overRoad(q, p.x, p.z, 0.8));
      if (!rd) continue;
      const q = onRoad(rd, p.x, p.z), dx = (rd.x1 - rd.x0) / q.len, dz = (rd.z1 - rd.z0) / q.len, go = (rd.width / 2 + 0.9 - Math.abs(q.off)) * (q.off < 0 ? -1 : 1);
      p.x += dz * go;
      p.z -= dx * go;
    }
    const rs = rng(20261216);
      const corners = (x: number, z: number, hw: number, hd: number, rot: number) => {
        const c = Math.cos(rot), s = Math.sin(rot), out: [number, number][] = [];
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) { const a = (i / 4 - 1) * hw, b = (j / 2 - 1) * hd; out.push([x + a * c + b * s, z - a * s + b * c]); }
        return out;
      };
    {
      // shops and small hotels along the diagonal, turned to face it, wherever a block has the room
      for (const rd of slants.filter((q) => ['Diagonal Sol', 'Cordova Way', 'Paseo Coral'].includes(q.name))) {
        const L = Math.hypot(rd.x1 - rd.x0, rd.z1 - rd.z0), dx = (rd.x1 - rd.x0) / L, dz = (rd.z1 - rd.z0) / L;
        for (const side of [-1, 1])
          for (let s = 26; s < L - 26; s += 3) {
            const type = (rd.name === 'Cordova Way' ? ['condo_a', 'tower_c', 'shops_a', 'deco_c', 'tower_e'] : rd.name === 'Paseo Coral' ? ['deco_b', 'shops_b', 'med_a', 'deco_c', 'shops_a'] : ['shops_b', 'shops_a', 'deco_c', 'shops_b', 'house_b'])[Math.floor(rs() * 5)], k = foot?.[type];
            const W = k ? k.max.x - k.min.x : FOOT[type][0], D = k ? k.max.z - k.min.z : FOOT[type][1], off = rd.width / 2 + rd.walk + 1 + D / 2;
            const x = rd.x0 + dx * s + dz * off * side, z = rd.z0 + dz * s - dx * off * side, rot = Math.atan2(-dz * side, dx * side);
            const pts = corners(x, z, W / 2 + 0.6, D / 2 + 0.4, rot);
            if (taken(pts, x, z, (W + D) / 2 + 2, 0.2)) continue;
            const hw = (Math.abs(dx) * W + Math.abs(dz) * D) / 2, hd = (Math.abs(dz) * W + Math.abs(dx) * D) / 2;
            lots.push({ type, x, z, rot, tint: PASTELS[Math.floor(rs() * PASTELS.length)], hw, hd, zone: zoneAt(x, z) });
            // (kept clear in small squares: a box round a building at an angle would claim half the block)
            for (const [px, pz] of pts) occ.push({ x0: px - 2.6, z0: pz - 2.6, x1: px + 2.6, z1: pz + 2.6 });
            clearOff(pts, x, z, (W + D) / 2 + 2);
            s += W;
          }
      }
    }
    {
      // and along the winding streets and the lake road: houses (shops among them in the Calle), each turned to its own bit of the bend
      const rw = rng(20261219);
      for (const name of [...WIND.map((w) => w.name), 'Heron Lake Drive', 'East Lake Drive']) {
        const part = slants.filter((q) => q.name === name), at: { x: number; z: number; s: number }[] = [{ x: part[0].x0, z: part[0].z0, s: 0 }];
        for (const q of part) { const p = at[at.length - 1]; at.push({ x: q.x1, z: q.z1, s: p.s + Math.hypot(q.x1 - p.x, q.z1 - p.z) }); }
        const total = at[at.length - 1].s, on = (s: number) => { let i = 1; while (i < at.length - 1 && at[i].s < s) i++; const a = at[i - 1], b = at[i], t = (s - a.s) / (b.s - a.s || 1); return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]; };
        for (const side of name === 'Heron Lake Drive' ? [-1] : name === 'East Lake Drive' ? [1] : [-1, 1])
          for (let s = 16; s < total - 16; s += 2.5) {
            const [x0, z0] = on(Math.max(0, s - 7)), [x1, z1] = on(Math.min(total, s + 7)), l = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / l, dz = (z1 - z0) / l, [cx, cz] = on(s);
            const zone = zoneAt(cx + dz * 20 * side, cz - dx * 20 * side), k = rw();
            const type = zone === 'downtown' ? ['condo_a', 'shops_a', 'tower_e', 'deco_c', 'tower_c'][Math.floor(k * 5)] : zone === 'island' || zone === 'deco' ? ['med_a', 'mimo_a', 'deco_b', 'house_a', 'shops_b'][Math.floor(k * 5)] : zone === 'calle' ? ['shops_b', 'house_b', 'house_a', 'shops_a', 'house_c'][Math.floor(k * 5)] : ['house_a', 'house_b', 'house_c', 'house_d', 'house_a', 'house_c'][Math.floor(k * 6)];
            const ft = foot?.[type], W = ft ? ft.max.x - ft.min.x : (FOOT[type] ?? FOOT.house_a)[0], D = ft ? ft.max.z - ft.min.z : (FOOT[type] ?? FOOT.house_a)[1], off = part[0].width / 2 + part[0].walk + 1.6 + D / 2;
            const x = cx + dz * off * side, z = cz - dx * off * side, rot = Math.atan2(-dz * side, dx * side), pts = corners(x, z, W / 2 + 0.6, D / 2 + 0.4, rot);
            if (taken(pts, x, z, (W + D) / 2 + 2, 0.4)) continue;
            lots.push({ type, x, z, rot, tint: PASTELS[Math.floor(rw() * PASTELS.length)], hw: (Math.abs(dx) * W + Math.abs(dz) * D) / 2, hd: (Math.abs(dz) * W + Math.abs(dx) * D) / 2, zone });
            for (const [px, pz] of pts) occ.push({ x0: px - 2.4, z0: pz - 2.4, x1: px + 2.4, z1: pz + 2.4 });
            clearOff(pts, x, z, (W + D) / 2 + 2);
            s += W + 1 + rw() * 5;
          }
      }
    }
    for (const rd of slants) {
      const L = Math.hypot(rd.x1 - rd.x0, rd.z1 - rd.z0), dx = (rd.x1 - rd.x0) / L, dz = (rd.z1 - rd.z0) / L, bow = L < 42 && !/Lake/.test(rd.name), end = bow ? 3 : 16;
      let k = Math.floor(rs() * 2);
      for (let s = end; s < L - end; s += bow ? 11 : 13, k++)
        for (const side of [-1, 1]) {
          const off = rd.width / 2 + 0.9, x = rd.x0 + dx * s + dz * off * side, z = rd.z0 + dz * s - dx * off * side;
          if (!isLand(x, z) || roads.some((g) => !g.slant && overRoad(g, x, z, 1))) continue;
          if ((k + (side > 0 ? 1 : 0)) % 2 === 0) P('streetlight', x, z, Math.atan2(dz * side, -dx * side));
          else P(rd.name === 'The Crescent' ? 'palm_royal' : rs() < 0.6 ? 'palm_royal' : 'palm_sabal', x + dz * 1.1 * side, z - dx * 1.1 * side, rs() * 6.28, 0.9 + rs() * 0.25);
        }
    }
    // the park on the point: palms in loose groups, benches looking at the water
    for (const q of shores)
      for (let i = 0; i < 170; i++) {
        const x = q.box.x0 + rs() * (q.box.x1 - q.box.x0), z = q.box.z0 + rs() * (q.box.z1 - q.box.z0);
        if (!inShore(q, x, z) || !inShore(q, x + 9, z) || x < 166 || roads.some((rd) => overRoad(rd, x, z, rd.walk + 1.5))) continue;
        const k = rs();
        if (k < 0.45) P(k < 0.2 ? 'palm_coco' : 'palm_coco2', x, z, rs() * 6.28, 0.85 + rs() * 0.4);
        else if (k < 0.7) P('seagrape', x, z, rs() * 6.28, 0.7 + rs() * 0.5);
        else if (k < 0.85) P('shrub', x, z, rs() * 6.28);
        else P('bench', x, z, Math.PI / 2);
      }
  }

  const EB = 100;
  const ebuckets = new Map<string, Edge[]>();
  for (const e of edges) {
    const a = nodes[e.a], b = nodes[e.b];
    // a long edge sits in every bucket along it
    const steps = Math.max(1, Math.ceil(e.len / EB));
    const seen = new Set<string>();
    for (let k = 0; k <= steps; k++) {
      const x = a.x + (b.x - a.x) * (k / steps), z = a.z + (b.z - a.z) * (k / steps);
      const key = `${Math.floor(x / EB)},${Math.floor(z / EB)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let l = ebuckets.get(key);
      if (!l) ebuckets.set(key, (l = []));
      l.push(e);
    }
  }
  const edgesNear = (x: number, z: number, rr: number) => {
    const out = new Set<Edge>();
    const i0 = Math.floor((x - rr) / EB), i1 = Math.floor((x + rr) / EB), j0 = Math.floor((z - rr) / EB), j1 = Math.floor((z + rr) / EB);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const e of ebuckets.get(`${i},${j}`) ?? []) out.add(e);
    return [...out];
  };
  const nearestNode = (x: number, z: number) => {
    let best = nodes[0], bd = Infinity;
    for (const n of nodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  };
  const route = (x0: number, z0: number, x1: number, z1: number) => {
    const A = nearestNode(x0, z0), B = nearestNode(x1, z1);
    const dist = new Float64Array(nodes.length).fill(Infinity);
    const prev = new Int32Array(nodes.length).fill(-1);
    const done = new Uint8Array(nodes.length);
    dist[A.id] = 0;
    for (;;) {
      let u = -1, bd = Infinity;
      for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < bd) {
        bd = dist[i];
        u = i;
      }
      if (u < 0 || u === B.id) break;
      done[u] = 1;
      for (const eid of nodes[u].edges) {
        const e = edges[eid];
        const v = e.a === u ? e.b : e.a;
        const nd = dist[u] + e.len;
        if (nd < dist[v]) {
          dist[v] = nd;
          prev[v] = u;
        }
      }
    }
    const out: { x: number; z: number }[] = [];
    for (let v = B.id; v >= 0; v = prev[v]) {
      out.push({ x: nodes[v].x, z: nodes[v].z });
      if (v === A.id) break;
    }
    return out.reverse();
  };
  const map = {
    roads, rects, shores, plazas, lots, banks, props, parked, nodes, edges, edgesNear, nearestNode, route, ramps,
    bounds: { x0: GLADES.x0 - 200, z0: NORTH.z0 - 200, x1: BEACH.x1 + 600, z1: SUR.z1 + 220 },
    shoreX: BEACH.x1,
    isLand, roadAt, zoneAt, heightAt, landGrid,
    aground: (x: number, z: number) => {
      for (const q of ponds) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return false;
      for (const q of rects) {
        if (q.kind === 'pond' || !(x >= q.x0 && x <= q.x1 + (q.kind === 'sand' ? 30 : 0) && z >= q.z0 && z <= q.z1 + (q.kind === 'sand' && q.slope?.axis === 'z' ? 30 : 0))) continue;
        if (q.kind === 'sand') return heightAt(x, z) > SEA_Y - 0.45;
        return true;
      }
      return shores.some((q) => inShore(q, x, z));
    },
  } as CityMap;
  map.places = layVenues(map, rng, occ, LITE);
  if (!LITE) layBlocks(map, map.places, rng, occ, LITE);
  map.wires = layYards(map, rng, occ, LITE);
  return map;
}

function nearNode(nodes: Node[], x: number, z: number, d: number) {
  for (const n of nodes) if (Math.abs(n.x - x) < d && Math.abs(n.z - z) < d) return true;
  return false;
}
