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
}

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
  kind: 'land' | 'sand' | 'park' | 'plaza' | 'lot' | 'swamp' | 'dock';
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
  nodes: Node[];
  edges: Edge[];
  bounds: { x0: number; z0: number; x1: number; z1: number };
  /** the beach's sea edge */
  shoreX: number;
  isLand(x: number, z: number): boolean;
  /** edges whose midpoint is within r of (x, z) */
  edgesNear(x: number, z: number, r: number): Edge[];
  /** the nearest junction */
  nearestNode(x: number, z: number): Node;
  /** a route along the roads: junction positions from near (x0, z0) to near (x1, z1) */
  route(x0: number, z0: number, x1: number, z1: number): { x: number; z: number }[];
  roadAt(x: number, z: number): Road | null;
  zoneAt(x: number, z: number): string;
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

// real Deco-district paint: light, chalky, sun-faded pastels (and plenty of off-white)
const PASTELS: [number, number, number][] = [
  [1.0, 0.88, 0.86], [0.87, 0.96, 0.93], [0.99, 0.95, 0.83], [0.88, 0.93, 0.99], [1.0, 0.9, 0.79], [0.94, 0.9, 0.98], [1, 0.99, 0.95], [0.91, 0.98, 0.88], [0.97, 0.96, 0.92], [1, 0.97, 0.9],
];
const WHITES: [number, number, number][] = [[1, 1, 0.97], [0.97, 0.95, 0.9], [0.93, 0.93, 0.92], [1, 0.97, 0.92]];

/** building footprints (Blender W x D, front at -Y) for placement; must match the kit */
export const FOOT: Record<string, [number, number]> = {
  deco_a: [25, 19.5], deco_b: [21, 17.5], deco_c: [19, 18.5], med_a: [24, 16], mimo_a: [29.5, 15], tower_a: [33, 33], tower_b: [37, 27], tower_c: [29, 29],
  condo_a: [31, 20], shops_a: [31, 15], shops_b: [25, 15], gas_a: [26, 30], house_a: [14, 18.5], house_b: [13, 17.5], motel_a: [46, 18], ware_a: [37, 30], garage_a: [41, 36],
};

const ZONE_TYPES: Record<string, { types: string[]; tints: [number, number, number][]; setback: number }> = {
  deco: { types: ['deco_a', 'deco_b', 'deco_c', 'deco_a', 'med_a', 'deco_b'], tints: PASTELS, setback: 1.0 },
  island: { types: ['mimo_a', 'med_a', 'shops_b', 'shops_a', 'deco_b', 'mimo_a', 'house_a', 'house_b'], tints: PASTELS, setback: 1.5 },
  downtown: { types: ['tower_a', 'tower_b', 'tower_c', 'condo_a', 'garage_a', 'tower_b', 'tower_a'], tints: WHITES, setback: 2.0 },
  calle: { types: ['shops_a', 'shops_b', 'motel_a', 'gas_a', 'shops_a', 'mimo_a', 'house_a', 'house_b'], tints: PASTELS, setback: 1.5 },
  suburb: { types: ['house_a', 'house_b', 'house_a', 'house_b', 'shops_b', 'gas_a'], tints: PASTELS, setback: 3.0 },
  port: { types: ['ware_a', 'ware_a', 'garage_a', 'ware_a'], tints: WHITES, setback: 4.0 },
};

function zoneAt(x: number, z: number): string {
  if (x > ISLAND.x0 && x < ISLAND.x1 + 100 && z > ISLAND.z0 && z < ISLAND.z1) return x > 545 ? 'deco' : 'island';
  if (z < -620) return 'port';
  if (x > -300 && z < -60) return 'downtown';
  if (x > -300) return 'calle';
  if (x > -600) return 'suburb';
  return 'swamp';
}

export function buildMap(foot?: Record<string, { min: { x: number; z: number }; max: { x: number; z: number } }>): CityMap {
  const r = rng(20261201);
  const roads: Road[] = [];
  const add = (x0: number, z0: number, x1: number, z1: number, lanes: number, name: string, o: Partial<Road> = {}) => {
    const park = o.park ?? (lanes === 1 && !o.bridge ? 2.5 : 0);
    const width = o.width ?? lanes * 2 * 3.4 + (o.median ?? 0) + park * 2;
    roads.push({ id: roads.length, x0, z0, x1, z1, lanes, width, median: o.median ?? 0, name, walk: o.walk ?? 4.0, bridge: o.bridge, park });
  };
  // ---- the island
  const iz0 = -560, iz1 = 560;
  add(600, iz0, 600, iz1, 1, 'Seawall Avenue', { walk: 5 });
  add(500, iz0, 500, iz1, 2, 'Marisol Avenue', { median: 4 });
  add(410, iz0, 410, iz1, 1, 'Pelican Avenue');
  for (let z = iz0; z <= iz1; z += 112) add(410, z, 600, z, 1, `${Math.round((z - iz0) / 112) + 1}${['st', 'nd', 'rd'][Math.round((z - iz0) / 112)] ?? 'th'} Street`);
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
  // ---- junctions: every crossing of two roads (or a T)
  const nodes: Node[] = [];
  const nodeAt = (x: number, z: number) => {
    for (const n of nodes) if (Math.abs(n.x - x) < 0.5 && Math.abs(n.z - z) < 0.5) return n;
    const n: Node = { id: nodes.length, x, z, edges: [], signal: false, roads: [] };
    nodes.push(n);
    return n;
  };
  const pointsOn: number[][] = roads.map(() => []);
  for (let i = 0; i < roads.length; i++) {
    const a = roads[i];
    const av = a.x0 === a.x1;
    for (let j = i + 1; j < roads.length; j++) {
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
  const edges: Edge[] = [];
  for (const rd of roads) {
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
  for (const n of nodes) n.signal = n.edges.length >= 3 && !n.roads.some((id) => roads[id].bridge && n.edges.length < 4);

  // ---- land
  const rects: Rect[] = [];
  rects.push({ x0: MAIN.x0, z0: MAIN.z0, x1: MAIN.x1 + 12, z1: MAIN.z1, kind: 'land' });
  rects.push({ x0: ISLAND.x0 - 12, z0: ISLAND.z0, x1: ISLAND.x1, z1: ISLAND.z1, kind: 'land' });
  rects.push({ x0: BEACH.x0, z0: ISLAND.z0, x1: BEACH.x1, z1: ISLAND.z1, kind: 'sand' });
  // the park strip between Seawall Ave and the sand
  rects.push({ x0: 612, z0: ISLAND.z0 + 20, x1: BEACH.x0, z1: ISLAND.z1 - 20, kind: 'park' });
  // marina docks on the bay
  for (let k = 0; k < 6; k++) rects.push({ x0: 152, z0: -60 + k * 30, x1: 205, z1: -57 + k * 30, kind: 'dock' });
  rects.push({ x0: 152, z0: -66, x1: 160, z1: 100, kind: 'dock' });
  // swamp to the west of the suburbs
  rects.push({ x0: MAIN.x0, z0: -448, x1: -660, z1: 560, kind: 'swamp' });

  const isLand = (x: number, z: number) => {
    for (const q of rects) if (q.kind !== 'dock' && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) return true;
    for (const q of rects) if (q.kind === 'dock' && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) return true;
    for (const rd of roads) if (rd.bridge && x >= Math.min(rd.x0, rd.x1) - 1 && x <= Math.max(rd.x0, rd.x1) + 1 && Math.abs(z - rd.z0) <= rd.width / 2 + rd.walk) return true;
    return false;
  };
  const roadAt = (x: number, z: number) => {
    for (const rd of roads) {
      const v = rd.x0 === rd.x1;
      const hw = rd.width / 2;
      if (v ? Math.abs(x - rd.x0) <= hw && z >= rd.z0 - hw && z <= rd.z1 + hw : Math.abs(z - rd.z0) <= hw && x >= rd.x0 - hw && x <= rd.x1 + hw) return rd;
    }
    return null;
  };

  // ---- buildings along every road frontage (main roads first)
  const lots: Lot[] = [];
  const occ: { x0: number; z0: number; x1: number; z1: number }[] = [];
  const free = (x0: number, z0: number, x1: number, z1: number) => {
    for (const o of occ) if (x0 < o.x1 && x1 > o.x0 && z0 < o.z1 && z1 > o.z0) return false;
    // never on a road (+ its sidewalk)
    for (const rd of roads) {
      const v = rd.x0 === rd.x1;
      const hw = rd.width / 2 + rd.walk + 0.5;
      const rx0 = v ? rd.x0 - hw : Math.min(rd.x0, rd.x1) - hw, rx1 = v ? rd.x0 + hw : Math.max(rd.x0, rd.x1) + hw;
      const rz0 = v ? Math.min(rd.z0, rd.z1) - hw : rd.z0 - hw, rz1 = v ? Math.max(rd.z0, rd.z1) + hw : rd.z0 + hw;
      if (x0 < rx1 && x1 > rx0 && z0 < rz1 && z1 > rz0) return false;
    }
    // on land, off the sand and the park
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) if (!isLand(px, pz)) return false;
    for (const q of rects) if ((q.kind === 'sand' || q.kind === 'park' || q.kind === 'swamp') && x0 < q.x1 && x1 > q.x0 && z0 < q.z1 && z1 > q.z0) return false;
    return true;
  };
  const order = [...roads].filter((rd) => !rd.bridge).sort((a, b) => b.lanes - a.lanes || (a.name.startsWith('Seawall') ? -1 : 1));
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

  // ---- props
  const props: PropPlacement[] = [];
  const P = (type: string, x: number, z: number, rot = 0, scale?: number) => props.push({ type, x, z, rot, scale });
  for (const rd of roads) {
    const v = rd.x0 === rd.x1;
    const L = v ? rd.z1 - rd.z0 : rd.x1 - rd.x0;
    const zone = zoneAt(v ? rd.x0 : (rd.x0 + rd.x1) / 2, v ? (rd.z0 + rd.z1) / 2 : rd.z0);
    const tropical = zone === 'deco' || zone === 'island' || zone === 'calle' || zone === 'downtown';
    for (let s = 10; s < L - 6; s += rd.bridge ? 40 : 34) {
      for (const side of [-1, 1]) {
        const off = rd.width / 2 + (rd.bridge ? rd.walk - 0.6 : 0.9);
        const x = v ? rd.x0 + side * off : rd.x0 + s;
        const z = v ? rd.z0 + s : rd.z0 + side * off;
        if (nearNode(nodes, x, z, rd.width / 2 + 9)) continue;
        // street light (arm over the road)
        if ((Math.round(s / 34) + (side > 0 ? 1 : 0)) % 2 === 0 || rd.bridge) {
          const rot = v ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI;
          P('streetlight', x, z, rot);
        } else if (!rd.bridge && tropical) {
          const px = v ? rd.x0 + side * (off + 1.2) : x, pz = v ? z : rd.z0 + side * (off + 1.2);
          P(r() < 0.5 ? 'palm_royal' : r() < 0.5 ? 'palm_coco' : 'palm_sabal', px, pz, r() * 6.28, 0.85 + r() * 0.3);
        }
        if (!rd.bridge && r() < 0.18) {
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
  // parked cars in the parking lanes, nose with the traffic on that side, gaps for hydrants and stops
  const parked: ParkedCar[] = [];
  const PARK_TYPES: [string, number, number[]][] = [
    ['sedan', 5, [0x1d2a3a, 0x8a8f96, 0xe9e7e2, 0x6b1f22, 0x24452f, 0x0d0d0f, 0xc7b89a, 0x9aa3ad]],
    ['compact', 3, [0x7fc8c4, 0xf4a7b9, 0xf3e3c3, 0x3a7d44, 0xe9e7e2, 0xff8a3d, 0x8a8f96]],
    ['suv', 3, [0x2f3236, 0xe9e7e2, 0x4d5a3c, 0x1d2a3a, 0x8a8f96, 0x0d0d0f]],
    ['pickup', 2, [0xb3261e, 0xe9e7e2, 0x2f3236, 0x1f4e79, 0x7c6a4f]],
    ['coupe', 1, [0xd8262f, 0xf2f2f2, 0x1a1a1c, 0x2457c5]],
    ['van', 1, [0xf2f2f2, 0xc9c9c9]],
    ['taxi', 0.4, [0xf6c20f]],
  ];
  const wsum = PARK_TYPES.reduce((a, t) => a + t[1], 0);
  const pickType = () => {
    let k = r() * wsum;
    for (const t of PARK_TYPES) if ((k -= t[1]) <= 0) return t;
    return PARK_TYPES[0];
  };
  const blockers = props.filter((p) => p.type === 'hydrant' || p.type === 'busstop');
  for (const rd of roads) {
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
        const [type, , paints] = pickType();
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
    const ws = n.roads.map((id) => roads[id]);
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
  // mainland greenery: sea grapes and palms in the gaps, mangroves at the swamp edge
  for (let k = 0; k < 420; k++) {
    const x = MAIN.x0 + r() * (MAIN.x1 - MAIN.x0);
    const z = MAIN.z0 + r() * (MAIN.z1 - MAIN.z0);
    if (roadAt(x, z) || !isLand(x, z)) continue;
    let ok = true;
    for (const o of occ) if (x > o.x0 - 2 && x < o.x1 + 2 && z > o.z0 - 2 && z < o.z1 + 2) ok = false;
    for (const rd of roads) {
      const v = rd.x0 === rd.x1;
      const d = v ? Math.abs(x - rd.x0) : Math.abs(z - rd.z0);
      const inside = v ? z > rd.z0 - 5 && z < rd.z1 + 5 : x > rd.x0 - 5 && x < rd.x1 + 5;
      if (inside && d < rd.width / 2 + rd.walk + 1.5) ok = false;
    }
    if (!ok) continue;
    const zone = zoneAt(x, z);
    P(zone === 'swamp' ? 'seagrape' : r() < 0.4 ? 'seagrape' : r() < 0.5 ? 'palm_sabal' : 'shrub', x, z, r() * 6.28, 0.8 + r() * 0.5);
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
  return {
    roads, rects, lots, props, parked, nodes, edges, edgesNear, nearestNode, route,
    bounds: { x0: MAIN.x0 - 200, z0: MAIN.z0 - 200, x1: BEACH.x1 + 600, z1: MAIN.z1 + 200 },
    shoreX: BEACH.x1,
    isLand, roadAt, zoneAt,
  };
}

function nearNode(nodes: Node[], x: number, z: number, d: number) {
  for (const n of nodes) if (Math.abs(n.x - x) < d && Math.abs(n.z - z) < d) return true;
  return false;
}
