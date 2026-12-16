import { overRoad, type CityMap, type Lot } from './map';

/**
 * Where people live, between the house and the road: fenced back yards with a shade tree in them, hedges along some of
 * the fronts, bins at the kerb, trees down the residential streets, and the power lines from pole to pole that every
 * street off the beach has. Laid out over the finished map with dice of its own (the pieces: kiln/saltwater/props/yard.kiln.js).
 */

export interface Wire { x0: number; z0: number; x1: number; z1: number; /** which way the crossarms point */ ax: number; az: number }

const HOMES = /^house_/;
const LEAFY: Record<string, number> = { suburb: 0.8, grove: 0.85, estate: 0.95, island: 0.35, calle: 0.3, key: 0.35 };
const POLES = new Set(['calle', 'suburb', 'grove', 'port', 'estate', 'key']);

export function layYards(m: CityMap, rng: (seed: number) => () => number, occ: { x0: number; z0: number; x1: number; z1: number }[], lite: boolean): Wire[] {
  const wires: Wire[] = [];
  if (lite) return wires;
  const r = rng(20261217);
  // what stands where, in 12 m squares (there are sixteen thousand props: never walk the list)
  const C = 12, near = new Map<number, { x: number; z: number; r: number }[]>(), key = (x: number, z: number) => (Math.floor(x / C) + 2048) * 4096 + Math.floor(z / C) + 2048;
  const note = (x: number, z: number, rad: number) => { const k = key(x, z), l = near.get(k); if (l) l.push({ x, z, r: rad }); else near.set(k, [{ x, z, r: rad }]); };
  const boxes = new Map<number, typeof occ>();
  for (const o of occ) for (let x = Math.floor(o.x0 / C); x <= Math.floor(o.x1 / C); x++) for (let z = Math.floor(o.z0 / C); z <= Math.floor(o.z1 / C); z++) { const k = (x + 2048) * 4096 + z + 2048, l = boxes.get(k); if (l) l.push(o); else boxes.set(k, [o]); }
  for (const p of m.props) note(p.x, p.z, /^(palm|seagrape|streetlight|signal)/.test(p.type) ? 1 : /table|patio|bistro|truck|stall|playground|fountain|crane|scaffold/.test(p.type) ? 3 : 0.7);
  for (const s of m.places.spots) note(s.x, s.z, 0.9);
  const roadsNear = new Map<number, typeof m.roads>();
  const roads = (x: number, z: number) => {
    const k = key(x, z);
    let l = roadsNear.get(k);
    if (!l) roadsNear.set(k, (l = m.roads.filter((rd) => overRoad(rd, (Math.floor(x / C) + 0.5) * C, (Math.floor(z / C) + 0.5) * C, rd.walk + C + 4))));
    return l;
  };
  /** room for something this big here: off the roads and pavements (`walk` metres into them allowed), clear of walls and of everything else */
  const room = (x: number, z: number, rad: number, wall = rad, walk = 0) => {
    if (!m.isLand(x, z) || roads(x, z).some((rd) => overRoad(rd, x, z, rd.walk - walk + rad * 0.5))) return false;
    for (const o of boxes.get(key(x, z)) ?? []) if (x > o.x0 - wall && x < o.x1 + wall && z > o.z0 - wall && z < o.z1 + wall) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of near.get(key(x + i * C, z + j * C)) ?? []) if (Math.hypot(q.x - x, q.z - z) < q.r + rad) return false;
    return !m.plazas.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + rad) && !m.rects.some((q) => (q.kind === 'sand' || q.kind === 'apron' || q.kind === 'pond' || q.kind === 'lot' || q.kind === 'dock' || q.kind === 'green' || q.kind === 'park') && x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1);
  };
  const put = (type: string, x: number, z: number, rot: number, rad: number, scale?: number) => {
    m.props.push({ type, x, z, rot, ...(scale ? { scale } : {}) });
    note(x, z, rad);
  };
  const local = (l: Lot, lx: number, lz: number): [number, number] => { const c = Math.cos(l.rot), s = Math.sin(l.rot); return [l.x + lx * c + lz * s, l.z - lx * s + lz * c]; };

  for (const l of m.lots) {
    if (!HOMES.test(l.type)) continue;
    const turned = Math.abs(Math.sin(l.rot)) > 0.5, w = turned ? l.hd : l.hw, d = turned ? l.hw : l.hd, zone = l.zone;
    const kind = zone === 'calle' ? (r() < 0.6 ? 'fence_link' : 'fence_board') : zone === 'estate' ? 'hedgerow' : r() < 0.66 ? 'fence_board' : r() < 0.5 ? 'hedgerow' : 'fence_picket';
    const step = kind === 'hedgerow' ? 3 : 2.4, deep = 8 + Math.floor(r() * 3) * step, back = -(d + deep);
    const panel = (lx: number, lz: number, turn: number) => {
      const [x, z] = local(l, lx, lz);
      // (a neighbour's fence already there does for both)
      if (room(x, z, 0.5, 0.35)) put(kind, x, z, l.rot + turn, 0.55);
    };
    if (r() < 0.82) {
      for (let q = step / 2; q < deep; q += step) for (const side of [-1, 1]) panel(side * (w + 0.55), -d - q + 0.6, Math.PI / 2);
      for (let q = -w - 0.55 + step / 2; q < w + 0.6; q += step) panel(q, back, 0);
    }
    // the yard: somewhere to sit in the shade
    const [tx, tz] = local(l, (r() - 0.5) * w, -d - deep * (0.45 + r() * 0.2));
    if (r() < (LEAFY[zone] ?? 0.2) && room(tx, tz, 2.2, 2.6)) put(r() < 0.72 ? 'oak' : 'flametree', tx, tz, r() * 6.28, 2.4, 0.85 + r() * 0.4);
    // along the front: a low hedge either side of the path
    if (zone === 'estate' || r() < 0.22) for (const side of [-1, 1]) { const [x, z] = local(l, side * (w - 1.7), d - 0.4); if (room(x, z, 0.8, -1)) put('hedgerow', x, z, l.rot, 1, 0.8); }
    if (r() < 0.45) { const [x, z] = local(l, (r() < 0.5 ? -1 : 1) * (w - 0.8), d + 1.4); if (room(x, z, 0.5, 0.2, 1.6)) put('bins', x, z, l.rot + (r() - 0.5) * 0.3, 0.8); }
  }

  for (const rd of m.roads) {
    if (rd.bridge || rd.walk < 3) continue;
    const L = Math.hypot(rd.x1 - rd.x0, rd.z1 - rd.z0), dx = (rd.x1 - rd.x0) / L, dz = (rd.z1 - rd.z0) / L;
    const at = (s: number, off: number): [number, number] => [rd.x0 + dx * s + dz * off, rd.z0 + dz * s - dx * off];
    const junction = (s: number, d: number) => { const [x, z] = at(s, 0); return m.nodes.some((n) => Math.abs(n.x - x) < d && Math.abs(n.z - z) < d); };
    // street trees, in from the pavement
    for (const side of [-1, 1]) for (let s = 12 + r() * 8; s < L - 10; s += 13 + r() * 9) {
      const [x, z] = at(s, side * (rd.width / 2 + rd.walk + 1.9));
      const leafy = LEAFY[m.zoneAt(x, z)] ?? 0;
      if (r() > leafy * 0.8 || junction(s, 13) || !room(x, z, 1.6, 1.9)) continue;
      put(r() < 0.75 ? 'oak' : 'flametree', x, z, r() * 6.28, 2.2, 0.8 + r() * 0.4);
    }
    // the power line down one side, its wires from pole to pole
    if (rd.slant) continue;
    let last: [number, number] | null = null;
    for (let s = 15; s < L - 8; s += 1) {
      const [x, z] = at(s, -(rd.width / 2 + rd.walk - 0.45));
      if (!POLES.has(m.zoneAt(x, z)) || junction(s, 11)) { if (!POLES.has(m.zoneAt(x, z))) last = null; continue; }
      const gone = last ? Math.hypot(last[0] - x, last[1] - z) : 99;
      if (gone < 31) continue;
      if (!room(x, z, 0.35, 0.3, 1.2)) continue;
      put('utilpole', x, z, Math.atan2(dx, dz) + (r() - 0.5) * 0.03, 0.5);
      if (last && gone < 62) wires.push({ x0: last[0], z0: last[1], x1: x, z1: z, ax: dz, az: -dx });
      last = [x, z];
    }
  }
  return wires;
}
