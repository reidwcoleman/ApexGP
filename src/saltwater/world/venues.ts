import type { CityMap, Lot, ParkedCar, PropPlacement, Road } from './map';
import type { Spot, CrowdClip } from './crowd';

/**
 * What goes on in Coral Bay, and where: the fair and the concert on the beach, volleyball, sunbathers, tiki bars, café
 * terraces, food trucks and streateries in the parking lanes, domino tables and the market on the Calle, queues outside
 * the clubs, buskers with a crowd round them, building sites, the cruise ship, barbecues in the parks and gardens,
 * the mess behind the shops. All of it is props (the pieces: kiln/saltwater/sets.sources.json) and spots (places the
 * crowd fills: crowd.ts), laid out on top of the finished map with dice of its own, so nothing that was there moves.
 */

export interface Places {
  spots: Spot[];
  /** things with moving parts, or drawn by life.ts: the big wheel, nets, towels, stages */
  fair: { x: number; z: number; rot: number };
  nets: { x: number; z: number; rot: number; len: number }[];
  towels: { x: number; z: number; y: number; rot: number; hue: number }[];
  /** somewhere with music: how far it carries, when it plays, what */
  music: { x: number; z: number; r: number; hours: [number, number]; kind: 'club' | 'latin' | 'busker' | 'fair' }[];
  /** lights on a stage or a dance floor after dark */
  stages: { x: number; z: number; rot: number }[];
  /** strings of bulbs, from post to post */
  bulbs: { x0: number; z0: number; x1: number; z1: number; h: number }[];
  /** names worth putting on the map and saying out loud */
  named: { name: string; x: number; z: number; r: number; line: string }[];
  /** flat walls for a mural: middle of the wall, facing, size */
  walls: { x: number; z: number; rot: number; w: number; h: number }[];
}

type Busy = { x: number; z: number; r: number };

export function layVenues(m: CityMap, rng: (seed: number) => () => number, occ: { x0: number; z0: number; x1: number; z1: number }[], lite: boolean): Places {
  const r = rng(20261215);
  const P: Places = { spots: [], fair: { x: 0, z: 0, rot: 0 }, nets: [], towels: [], music: [], stages: [], bulbs: [], named: [], walls: [] };
  const props = m.props;
  const busy: Busy[] = [];
  const free = (x: number, z: number, d: number) => !busy.some((b) => Math.abs(b.x - x) < b.r + d + 0.01 && Math.hypot(b.x - x, b.z - z) < b.r + d);
  const take = (x: number, z: number, d: number) => void busy.push({ x, z, r: d });
  const put = (type: string, x: number, z: number, rot = 0, o: Partial<PropPlacement> = {}) => void props.push({ type, x, z, rot, ...o });
  /** anything already standing here makes way */
  const clear = (x: number, z: number, d: number, keep = /signal|ramp|jet|light$/) => {
    for (let i = props.length - 1; i >= 0; i--) if (Math.abs(props[i].x - x) < d + 0.01 && Math.abs(props[i].z - z) < d + 0.01 && Math.hypot(props[i].x - x, props[i].z - z) < d && !keep.test(props[i].type)) props.splice(i, 1);
  };
  const clearBox = (x0: number, z0: number, x1: number, z1: number, keep = /signal|ramp|jet|streetlight/) => {
    for (let i = props.length - 1; i >= 0; i--) { const p = props[i]; if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && !keep.test(p.type)) props.splice(i, 1); }
  };
  const ground = (x: number, z: number) => Math.max(Math.min(m.heightAt(x, z), 0.2), -1.9);
  const spot = (x: number, z: number, h: number, clip: CrowdClip, o: Partial<Spot> = {}): Spot => {
    const s: Spot = { x, z, y: o.y ?? ground(x, z), h, clip, ...o };
    P.spots.push(s);
    return s;
  };
  const toward = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  /** people standing about watching something */
  const ring = (x: number, z: number, d0: number, d1: number, n: number, clips: CrowdClip[], o: Partial<Spot> = {}, from = 0, arc = Math.PI * 2) => {
    for (let i = 0; i < n; i++) {
      const a = from + ((i + 0.2 + r() * 0.6) / n) * arc, d = d0 + r() * (d1 - d0), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      spot(px, pz, toward(px, pz, x, z) + (r() - 0.5) * 0.4, pick(clips), o);
    }
  };
  /** a table with people round it (the chairs are part of the model) */
  const table = (type: string, x: number, z: number, rot: number, seats: [number, number][], n: number, o: Partial<Spot> = {}) => {
    put(type, x, z, rot);
    const c = Math.cos(rot), s = Math.sin(rot), y = o.y;
    for (const [lx, lz] of [...seats].sort(() => r() - 0.5).slice(0, n)) {
      const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      spot(px, pz, toward(px, pz, x, z), 'sit', { ...o, y });
    }
  };
  const SEATS: Record<string, [number, number][]> = {
    metaltable: [[0.62, 0], [-0.62, 0], [0, 0.66], [0, -0.66]],
    bistro: [[0.36, 0.5], [-0.36, 0.5], [0.36, -0.5], [-0.36, -0.5]],
    patio: [[0.92, 0], [-0.92, 0]],
    beachtable: [[0.72, 0.3]],
    picnic: [[-1.45, 0.5], [-0.8, 0.5], [-1.45, -0.5], [-0.8, -0.5], [0.8, 0.5], [1.45, 0.5], [0.8, -0.5], [1.45, -0.5]],
  };

  // =================================================================== Ocean Beach
  const BZ = 70;
  {
    // the fair: the big wheel, with the carts and stalls on the grass by it
    const x = 676, z = BZ;
    clearBox(652, BZ - 30, 712, BZ + 32);
    clearBox(612, BZ - 26, 642, BZ + 26, /signal|ramp/);
    P.fair = { x, z, rot: Math.PI / 2 };
    put('ferris_base', x, z, Math.PI / 2);
    take(x, z, 14);
    P.named.push({ name: 'Ocean Beach Fair', x: 650, z: BZ, r: 60, line: 'The big wheel runs till two' });
    const stalls: [string, number, number, number][] = [
      ['icetruck', 635, BZ - 14, -Math.PI / 2], ['hotdog', 633, BZ - 4, -Math.PI / 2], ['fruitstall', 634.5, BZ + 4, -Math.PI / 2], ['coffeecart', 634, BZ + 12, -Math.PI / 2], ['pizzatruck', 635, BZ + 20, -Math.PI / 2],
      ['icecart', 617, BZ - 8, Math.PI / 2], ['lumpia', 617, BZ + 8, Math.PI / 2],
    ];
    for (const [t, sx, sz, rot] of stalls) {
      put(t, sx, sz, rot);
      take(sx, sz, 4);
      // whoever is serving, and the queue
      const out = sx > 625 ? -1 : 1;
      if (!/truck/.test(t)) spot(sx - out * 1.5, sz + 0.3, out > 0 ? Math.PI / 2 : -Math.PI / 2, 'work_table', { hours: [9, 2] });
      for (let i = 0; i < 4; i++) spot(sx + out * (2.6 + i * 0.95) + (r() - 0.5) * 0.3, sz + 0.5 + (r() - 0.5) * 0.5, out > 0 ? -Math.PI / 2 : Math.PI / 2, i && r() < 0.5 ? 'talk' : 'idle', { hours: [10, 1] });
    }
    // looking up at the wheel, waiting to get on
    for (let i = 0; i < 9; i++) spot(664.4 - i * 0.9, BZ - 4.4 + (i % 2) * 0.45, Math.PI / 2, pick(['idle', 'talk', 'listen']), { hours: [11, 2] });
    ring(652, BZ + 9, 0.8, 1.7, 5, ['talk', 'listen', 'cheer3'], { hours: [11, 2] });
    for (let i = 0; i < 6; i++) { const tx = 646 + (i % 2) * 4.4, tz = BZ - 20 + Math.floor(i / 2) * 5.2; put('beachtable', tx, tz, r() * 6.28); take(tx, tz, 2); if (r() < 0.8) ring(tx, tz, 1, 1.35, 3, ['talk', 'listen', 'idle'], { hours: [10, 24] }); }
    for (let k = -3; k < 3; k++) P.bulbs.push({ x0: 613, z0: BZ + k * 8 + 4, x1: 641, z1: BZ + k * 8 + 4, h: 4.6 });
    for (let k = -3; k < 3; k++) P.bulbs.push({ x0: 641, z0: BZ + k * 8 + 4, x1: 641, z1: BZ + k * 8 + 12, h: 4.6 });
    P.music.push({ x: 668, z: BZ, r: 60, hours: [10, 2], kind: 'fair' });
  }
  {
    // the concert: a stage on the sand with its back to the sea, and everybody in front of it
    const x = 692, z = -168;
    clearBox(652, z - 24, 704, z + 24);
    put('stage', x, z, -Math.PI / 2);
    take(x, z, 12);
    P.stages.push({ x, z, rot: -Math.PI / 2 });
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) put('speaker', x - 5.2, z + s * (8.4 + k * 1.1), -Math.PI / 2, { scale: 1.7 });
    put('djbooth', x - 0.6, z, -Math.PI / 2, { y: 0 });
    const on: Partial<Spot> = { hours: [13, 4], y: 1.15 };
    spot(x + 0.6, z, -Math.PI / 2, 'dance', on);
    for (const dz of [-4, 4]) spot(x - 1.6, z + dz, -Math.PI / 2, 'dance', { ...on, who: 'woman' });
    for (let i = 0; i < (lite ? 16 : 64); i++) {
      const d = 3 + Math.sqrt(r()) * 17, a = (r() - 0.5) * 1.9, px = x - 4.6 - Math.cos(a) * d, pz = z + Math.sin(a) * d;
      spot(px, pz, toward(px, pz, x, z) + (r() - 0.5) * 0.3, pick(['dance', 'dance', 'dance', 'cheer3', 'cheer3', 'talk', 'idle']), { hours: [13, 4] });
    }
    P.named.push({ name: 'Sandbar Sessions', x: 668, z, r: 45, line: 'Live on the beach all night' });
    P.music.push({ x: x - 4, z, r: 110, hours: [13, 4], kind: 'club' });
    for (const s of [-1, 1]) { put('tikibar', 660, z + s * 25, s > 0 ? Math.PI : 0); take(660, z + s * 25, 5); bar(660, z + s * 25, s > 0 ? Math.PI : 0); }
  }
  /** round a tiki bar: somebody serving, somebody on most of the stools */
  function bar(x: number, z: number, rot: number) {
    const c = Math.cos(rot), s = Math.sin(rot), at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
    const [bx, bz] = at(0, -0.2);
    spot(bx, bz, rot, 'work', { hours: [10, 4] });
    for (let i = 0; i < 7; i++) {
      const [px, pz] = at(-2.4 + i * 0.8, 2.15 + (i % 2) * 0.5);
      if (r() < 0.75) spot(px, pz, toward(px, pz, ...at(-2.4 + i * 0.8, 0)), pick(['talk', 'listen', 'idle']), { hours: [10, 4] });
    }
    P.music.push({ x, z, r: 26, hours: [11, 3], kind: 'latin' });
  }
  for (const z of [-420, -300, 190, 300, 420]) {
    const x = 651;
    if (!free(x, z, 8)) continue;
    clear(x, z, 7);
    put('tikibar', x, z, -Math.PI / 2);
    take(x, z, 6);
    bar(x, z, -Math.PI / 2);
    for (const [dx, dz] of [[-3, -7], [2, -8], [-3, 7], [3, 8]]) { put('beachtable', x + dx, z + dz, r() * 6.28); take(x + dx, z + dz, 1.6); ring(x + dx, z + dz, 1, 1.4, 1 + Math.floor(r() * 3), ['talk', 'listen', 'idle'], { hours: [10, 23] }); }
    for (let k = 0; k < 3; k++) P.bulbs.push({ x0: x - 4.5, z0: z - 9 + k * 9, x1: x + 4.5, z1: z - 9 + k * 9, h: 3.8 });
  }
  // volleyball
  for (const z of [-372, -250, -232, 130, 250, 268, 380]) {
    const x = 664;
    if (!free(x, z, 9)) continue;
    clearBox(x - 10, z - 6, x + 10, z + 6);
    P.nets.push({ x, z, rot: 0, len: 8.4 });
    take(x, z, 9);
    for (const s of [-1, 1]) for (const [dx, dz] of [[2.4, -2.4], [2.6, 2.2], [6, 0.4]]) spot(x + s * dx, z + dz * s, s > 0 ? -Math.PI / 2 : Math.PI / 2, pick(['cheer3', 'jog', 'cheer3', 'idle']), { hours: [8, 20] });
    ring(x, z + 6.6, 0.2, 1.4, 3, ['talk', 'cheer3', 'listen'], { hours: [8, 20] });
  }
  // the loungers and umbrellas have people; towels in between, coolers, balls, boards stuck in the sand
  for (const p of [...props]) {
    if (p.type !== 'lounger' || p.x < 640) continue;
    if (r() < 0.62) spot(p.x - 0.15, p.z, p.rot, 'sit', { hours: [8, 19], y: ground(p.x, p.z) + 0.02 });
  }
  for (let i = 0; i < (lite ? 60 : 210); i++) {
    const x = 654 + r() * 50, z = -520 + r() * 1040;
    if (!free(x, z, 2.4) || props.some((p) => Math.abs(p.x - x) < 2 && Math.abs(p.z - z) < 2 && p.x > 640)) continue;
    take(x, z, 1.5);
    const n = r() < 0.5 ? 2 : 1, rot = -Math.PI / 2 + (r() - 0.5) * 0.7;
    for (let k = 0; k < n; k++) {
      const tx = x + Math.cos(rot) * 0 + (k ? 0.1 : 0), tz = z + k * 1.15, y = ground(tx, tz);
      P.towels.push({ x: tx, z: tz, y, rot, hue: r() });
      const q = r();
      if (q < 0.72) spot(tx - Math.sin(rot) * 0.9, tz - Math.cos(rot) * 0.9, rot + Math.PI, 'idle', { lie: true, hours: [9, 19], y });
      else if (q < 0.86) spot(tx, tz, rot, 'crouch', { hours: [9, 19], y });
    }
    if (r() < 0.16) put('cooler', x + 1.4, z - 0.9, r() * 6.28);
    if (r() < 0.12) put('beachball', x - 1.2, z + 2.2, r() * 6.28);
    if (r() < 0.1) put('surfboards', x + 0.6, z - 1.6, -Math.PI / 2 + (r() - 0.5));
  }
  // in and out of the water's edge, and along it
  for (let z = -520; z < 520; z += lite ? 60 : 22) if (r() < 0.8) { const x = 722 + r() * 8; spot(x, z, Math.PI / 2 + (r() - 0.5), pick(['idle', 'cheer3', 'talk', 'idle']), { hours: [8, 19] }); }
  for (let z = -520; z < 480; z += lite ? 130 : 62) spot(708, z, 0, 'walk', { to: { x: 706 + r() * 5, z: z + 55 }, pace: r() < 0.4 ? 2.7 : 1.2, hours: [6, 21] });
  // the promenade: runners, walkers, both ways, dawn till late
  for (let z = -530; z < 500; z += lite ? 60 : 17) {
    const jogs = r() < 0.38, x = 622.6 + r() * 4.6;
    spot(x, z, 0, 'walk', { to: { x: 622.6 + r() * 4.6, z: z + 46 + r() * 30 }, pace: jogs ? 2.5 + r() * 0.6 : 1.1 + r() * 0.4, hours: jogs ? [5.5, 22] : [7, 25 - 24 + 1], y: 0.02, ...(jogs ? { who: r() < 0.5 ? 'woman' : 'man' } : {}) });
  }
  for (let z = -500; z < 500; z += lite ? 90 : 34) {
    if (!free(618, z, 3)) continue;
    const k = r();
    if (k < 0.3) { put('picnic', 618, z, Math.PI / 2 + (r() - 0.5) * 0.3); take(618, z, 3); for (const [lx, lz] of SEATS.picnic.filter(() => r() < 0.4)) { const px = 618 + lz, pz = z - lx; spot(px, pz, toward(px, pz, 618, pz), 'sit', { hours: [9, 20], y: 0 }); } }
    else if (k < 0.55) { take(633, z, 3); ring(634, z, 0.8, 1.4, 3 + Math.floor(r() * 3), ['talk', 'listen', 'cheer3', 'idle'], { hours: [8, 23], y: 0 }); }
    else if (k < 0.7) { put('cocopalm', 633, z, r() * 6.28); take(633, z, 2); }
    else if (k < 0.85) { put('banana', 632 + r() * 5, z, r() * 6.28, { scale: 0.8 + r() * 0.4 }); put('monstera', 630.5 + r() * 2, z + 1.8, r() * 6.28); }
  }
  {
    // Muscle Beach: the racks by the path at 4th Street
    const x = 632, z = -224;
    clear(x, z, 12);
    take(x, z, 11);
    for (let i = 0; i < 4; i++) { put('benchpress', x - 3 + (i % 2) * 5, z - 5 + Math.floor(i / 2) * 5, Math.PI / 2); spot(x - 1.6 + (i % 2) * 5, z - 5 + Math.floor(i / 2) * 5, -Math.PI / 2, pick(['work', 'crouch', 'cheer3']), { who: 'man', hours: [6, 22], y: 0 }); }
    for (let i = 0; i < 5; i++) spot(x - 4 + i * 2, z + 5, Math.PI, pick(['crouch', 'cheer3', 'jog', 'work']), { hours: [6, 21], y: 0, who: i % 2 ? 'man' : 'woman' });
    ring(x - 6.5, z, 0.8, 1.8, 4, ['talk', 'listen', 'cheer3'], { hours: [8, 22], y: 0 });
    P.named.push({ name: 'Iron Sands Gym', x, z, r: 14, line: 'Free weights, free sunburn' });
  }
  // the huts the lifeguards sit in, the real kind
  for (const p of props) if (p.type === 'lifeguard') (p.type = 'lifetower'), (p.rot = Math.PI / 2), spot(p.x + 1.4, p.z, Math.PI / 2, 'idle', { hours: [8, 19], y: 2.6 });

  // =================================================================== the streets
  /** the kerb lane between s0 and s0 + len on a side of a road, emptied of cars and street furniture */
  const along = (rd: Road, side: number, s: number, off: number): [number, number] => (rd.x0 === rd.x1 ? [rd.x0 + side * off, Math.min(rd.z0, rd.z1) + s] : [Math.min(rd.x0, rd.x1) + s, rd.z0 + side * off]);
  const roadLen = (rd: Road) => Math.max(Math.abs(rd.x1 - rd.x0), Math.abs(rd.z1 - rd.z0));
  /** facing the pavement from the road (+) or the road from the pavement (-) */
  const faceOut = (rd: Road, side: number) => (rd.x0 === rd.x1 ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI);
  const nearJunction = (rd: Road, side: number, s: number, d: number) => { const [x, z] = along(rd, side, s, 0); return m.nodes.some((n) => Math.abs(n.x - x) < d + 0.01 && Math.hypot(n.x - x, n.z - z) < d); };
  const hush = (x: number, z: number, d: number) => {
    for (let i = m.parked.length - 1; i >= 0; i--) if (Math.abs(m.parked[i].x - x) < d + 0.01 && Math.abs(m.parked[i].z - z) < d + 0.01 && Math.hypot(m.parked[i].x - x, m.parked[i].z - z) < d) m.parked.splice(i, 1);
  };
  const lane = (rd: Road, side: number, s: number, len: number): boolean => {
    for (let k = 0; k <= len; k += 3) {
      if (nearJunction(rd, side, s + k, 16)) return false;
      const [x, z] = along(rd, side, s + k, rd.width / 2 - 1.2);
      if (!free(x, z, 3)) return false;
    }
    for (let k = 0; k <= len; k += 2) { const [x, z] = along(rd, side, s + k, rd.width / 2 - 1.2); hush(x, z, 4.2); clear(x, z, 2); }
    const [mx, mz] = along(rd, side, s + len / 2, rd.width / 2 - 1.2);
    take(mx, mz, len / 2 + 1);
    return true;
  };
  /** a truck or a cart in the parking lane, serving the pavement */
  const foodTruck = (rd: Road, side: number, s: number) => {
    const t = pick(['icetruck', 'pizzatruck', 'lumpia', 'hotdog', 'coffeecart', 'fruitstall']), big = /truck/.test(t);
    if (!lane(rd, side, s, big ? 8 : 4)) return false;
    const [x, z] = along(rd, side, s + (big ? 4 : 2), rd.width / 2 - 1.25), out = faceOut(rd, side);
    put(t, x, z, out + (big ? (t === 'icetruck' ? 0 : 0) : 0));
    for (let i = 0; i < 4 + Math.floor(r() * 3); i++) {
      const [px, pz] = along(rd, side, s + (big ? 3.4 : 1.9) + i * 0.95, rd.width / 2 + 1.1 + (r() - 0.5) * 0.4);
      spot(px, pz, i ? (rd.x0 === rd.x1 ? Math.PI : -Math.PI / 2) + (r() - 0.5) * 0.5 : out + Math.PI, i === 0 ? 'talk' : pick(['idle', 'listen', 'talk', 'idle']), { hours: [10, 2], y: 0.15 });
    }
    return true;
  };
  /** tables out in the parking lane with planters round them, like everywhere since the pandemic */
  const streatery = (rd: Road, side: number, s: number) => {
    const n = 3, len = n * 3.1 + 1.5;
    if (!lane(rd, side, s, len)) return false;
    const v = rd.x0 === rd.x1;
    for (let i = 0; i < n; i++) {
      const [x, z] = along(rd, side, s + 2 + i * 3.1, rd.width / 2 - 1.2);
      if (lite) { spot(x, z, r() * 6, 'talk', { hours: [9, 1] }); continue; }
      const t = pick(['patio', 'metaltable', 'bistro', 'patio']);
      table(t, x, z, t === 'bistro' ? (v ? Math.PI / 2 : 0) : r() * 6.28, SEATS[t], t === 'patio' ? 2 : 2 + Math.floor(r() * 3), { hours: [8, 1], y: 0 });
    }
    for (const e of [0, len - 0.3]) { const [x, z] = along(rd, side, s + e, rd.width / 2 - 1.2); if (!lite) { put('urn', x, z, 0, { scale: 0.8 }); put(pick(['dieffen', 'monstera']), x, z, r() * 6.28, { y: 0.62, scale: 0.62 }); } }
    for (let i = 0; i <= 4; i++) { const [x, z] = along(rd, side, s + (i / 4) * len, rd.width / 2 - 2.45); if (!lite) put('bollard', x, z); }
    const [wx, wz] = along(rd, side, s + len / 2, rd.width / 2 + 0.6);
    spot(wx, wz, faceOut(rd, side) + Math.PI, 'work_table', { hours: [8, 1], y: 0.15 });
    const a = along(rd, side, s + 0.3, rd.width / 2 - 2.4), b = along(rd, side, s + len - 0.3, rd.width / 2 - 2.4), c = along(rd, side, s + 0.3, rd.width / 2 + 0.2), d = along(rd, side, s + len - 0.3, rd.width / 2 + 0.2);
    P.bulbs.push({ x0: a[0], z0: a[1], x1: b[0], z1: b[1], h: 2.9 }, { x0: c[0], z0: c[1], x1: d[0], z1: d[1], h: 2.9 });
    return true;
  };
  /** somebody playing on the pavement, with a half circle round them */
  const busker = (rd: Road, side: number, s: number) => {
    if (nearJunction(rd, side, s, 15)) return;
    const [x, z] = along(rd, side, s, rd.width / 2 + rd.walk - 0.9);
    if (!free(x, z, 3)) return;
    take(x, z, 3.5);
    clear(x, z, 2.6);
    const out = faceOut(rd, side) + Math.PI;
    put('conga', x + Math.sin(out) * 0.5, z + Math.cos(out) * 0.5, 0);
    put('speaker', x + Math.cos(out) * 1.3, z - Math.sin(out) * 1.3, out, { scale: 0.6 });
    spot(x, z, out, 'work_table', { hours: [11, 1], y: 0.15 });
    spot(x - Math.cos(out) * 0.9, z + Math.sin(out) * 0.9, out, 'dance', { hours: [11, 1], y: 0.15 });
    ring(x, z, 2.1, 3, 7, ['listen', 'idle', 'cheer3', 'talk', 'dance'], { hours: [11, 1], y: 0.15 }, out - 1.1, 2.2);
    P.music.push({ x, z, r: 24, hours: [11, 1], kind: 'busker' });
  };
  for (const rd of m.roads) {
    if (rd.bridge || rd.slant || rd.walk < 3) continue;
    const L = roadLen(rd), mid = along(rd, 1, L / 2, 0), zone = m.zoneAt(mid[0], mid[1]);
    const lively = ({ deco: 1, calle: 1, island: 0.7, downtown: 0.8, grove: 0.35, key: 0.5 } as Record<string, number>)[zone] ?? 0;
    for (const side of [-1, 1]) {
      const beachSide = rd.name === 'Seawall Avenue' && side > 0;
      for (let s = 22 + r() * 18; s < L - 26; s += 24 + r() * 30) {
        const [x, z] = along(rd, side, s, rd.width / 2 + 1);
        const zn = m.zoneAt(x, z), live = zn === zone ? lively : ({ deco: 1, calle: 1, downtown: 0.8, island: 0.7 } as Record<string, number>)[zn] ?? 0.2 * lively;
        if (!m.isLand(x, z) || r() > live) continue;
        const k = r();
        if (rd.park && k < 0.3) foodTruck(rd, side, s);
        else if (rd.park && k < 0.62 && !beachSide) streatery(rd, side, s);
        else if (k < 0.72) busker(rd, side, s);
        else if (k < 0.86) {
          // people who have stopped to talk
          const [px, pz] = along(rd, side, s, rd.width / 2 + 1.8);
          if (free(px, pz, 2)) ring(px, pz, 0.55, 0.85, 2 + Math.floor(r() * 3), ['talk', 'listen', 'talk', 'idle'], { y: 0.15, hours: [7, 24] });
        } else if (!lite) {
          // scooters and bikes left by the kerb
          const t = pick(['scooter', 'bike', 'trike', 'motorbike', 'scooter']), n = t === 'motorbike' ? 1 : 2 + Math.floor(r() * 3);
          for (let i = 0; i < n; i++) { const [px, pz] = along(rd, side, s + i * 0.85, rd.width / 2 + 1.0); put(t, px, pz, faceOut(rd, side) + (/bike/.test(t) && t !== 'motorbike' ? Math.PI / 2 : 0) + (r() - 0.5) * 0.2); }
        }
      }
      if (!lite && lively > 0.3) for (let s = 30 + r() * 30; s < L - 20; s += 70 + r() * 60) {
        const [x, z] = along(rd, side, s, rd.width / 2 + rd.walk - 0.55);
        if (!m.isLand(x, z) || !free(x, z, 1.5) || nearJunction(rd, side, s, 14)) continue;
        put(pick(['payphone', 'atm', 'urn', 'payphone']), x, z, faceOut(rd, side) + Math.PI);
        take(x, z, 1);
      }
      // waiting for the bus
      for (const b of props) if (b.type === 'busstop' && Math.abs((rd.x0 === rd.x1 ? b.x - rd.x0 : b.z - rd.z0) - side * (rd.width / 2 + rd.walk - 1.2)) < 0.3) {
        const out = faceOut(rd, side) + Math.PI;
        for (let i = 0; i < 4; i++) if (r() < 0.7) spot(b.x + Math.sin(out) * (0.9 + (i % 2) * 0.5) + Math.cos(out) * (i - 1.5) * 0.9, b.z + Math.cos(out) * (0.9 + (i % 2) * 0.5) - Math.sin(out) * (i - 1.5) * 0.9, out, pick(['idle', 'idle', 'listen', 'talk']), { y: 0.15, hours: [6, 24] });
      }
    }
  }

  // ---- in front of the shops, the hotels and the clubs
  const front = (l: Lot, lx: number, lz: number): [number, number] => { const c = Math.cos(l.rot), s = Math.sin(l.rot), d = Math.abs(Math.sin(l.rot)) > 0.5 ? l.hw : l.hd; return [l.x + lx * c + (d + lz) * s, l.z - lx * s + (d + lz) * c]; };
  const halfW = (l: Lot) => (Math.abs(Math.sin(l.rot)) > 0.5 ? l.hd : l.hw);
  const halfD = (l: Lot) => (Math.abs(Math.sin(l.rot)) > 0.5 ? l.hw : l.hd);
  let clubs = 0;
  const CLUBS = ['Club Marea', 'Neon Tide', 'La Sirena', 'The Undertow', 'Cielo', 'Basement 305'];
  for (const l of m.lots) {
    const w = halfW(l);
    if (/^(deco|med|mimo)/.test(l.type) && (l.zone === 'deco' || l.zone === 'island')) {
      const club = clubs < CLUBS.length && l.zone === 'deco' && r() < 0.16;
      if (club) {
        // the queue along the wall after dark, the door, the ones who have had enough air
        const [dx, dz] = front(l, 0, 1.2);
        P.named.push({ name: CLUBS[clubs++], x: dx, z: dz, r: 20, line: 'Queue to the left. No shorts.' });
        for (const s of [-0.9, 0.9]) { const [x, z] = front(l, s, 0.8); spot(x, z, l.rot, 'idle', { hours: [20, 4], y: 0.15, who: 'man', tint: 0x0c0c0e }); }
        for (let i = 0; i < 14; i++) { const [x, z] = front(l, 2.2 + i * 0.72, 0.9 + (i % 2) * 0.35); if (2.2 + i * 0.72 < w) spot(x, z, l.rot - Math.PI / 2 + (r() - 0.5) * 0.6, pick(['idle', 'talk', 'listen', 'dance']), { hours: [20, 4], y: 0.15 }); }
        const [ox, oz] = front(l, -4, 2);
        ring(ox, oz, 0.7, 1.3, 5, ['talk', 'cheer3', 'dance', 'listen'], { hours: [20, 4], y: 0.15 });
        P.music.push({ x: dx, z: dz, r: 34, hours: [20, 5], kind: 'club' });
        P.stages.push({ x: dx, z: dz, rot: l.rot });
      } else if (!lite && r() < 0.55) {
        // a terrace on its step
        for (let i = -1; i <= 1; i++) {
          const [x, z] = front(l, i * Math.min(5, w * 0.55) + (i === 0 ? 2.4 : 0), 1.6);
          if (!free(x, z, 1.6) || m.roadAt(x, z)) continue;
          take(x, z, 1.5);
          clear(x, z, 1.5);
          const t = pick(['metaltable', 'patio', 'bistro']);
          table(t, x, z, t === 'bistro' ? l.rot : r() * 6.28, SEATS[t], 2, { hours: [8, 24], y: 0.15 });
        }
      }
    } else if (/^shops/.test(l.type)) {
      // window shoppers, and somebody having a smoke
      for (let i = 0; i < 3; i++) if (r() < 0.6) { const [x, z] = front(l, (r() - 0.5) * w * 1.7, 0.9); if (free(x, z, 0.5)) spot(x, z, l.rot + (r() < 0.6 ? Math.PI : 0) + (r() - 0.5) * 0.5, pick(['idle', 'idle', 'talk', 'listen']), { hours: [9, 22], y: 0.15 }); }
      if (!lite) {
        // round the back: bins and bags
        const c = Math.cos(l.rot), s = Math.sin(l.rot), d = halfD(l) + 1.6, bx = l.x - d * s + (r() - 0.5) * 6 * c, bz = l.z - d * c - (r() - 0.5) * 6 * s;
        if (!m.roadAt(bx, bz) && !occ.some((o) => bx > o.x0 && bx < o.x1 && bz > o.z0 && bz < o.z1) && m.isLand(bx, bz)) { put('dumpster', bx, bz, l.rot + Math.PI); put('bags', bx + c * 3.1, bz - s * 3.1, r() * 6.28); if (r() < 0.5) put('pallets', bx - c * 4, bz + s * 4, r() * 6.28); }
      }
    } else if (l.type === 'motel_a' && !lite) {
      const [x, z] = front(l, w - 1.5, 3.5);
      if (!m.roadAt(x, z)) put('motelsign', x, z, l.rot);
    } else if (/^house/.test(l.type)) {
      const k = r(), [x, z] = front(l, (r() < 0.5 ? -1 : 1) * (w - 1.8), 1.4);
      if (k < 0.16 && !lite) {
        // a barbecue on the lawn
        put('grill', x, z, l.rot);
        spot(x + Math.sin(l.rot) * 0.9, z + Math.cos(l.rot) * 0.9, l.rot + Math.PI, 'work_table', { hours: [11, 21], y: 0 });
        ring(x + Math.sin(l.rot) * 2.8, z + Math.cos(l.rot) * 2.8, 0.7, 1.2, 4, ['talk', 'listen', 'cheer3', 'dance'], { hours: [11, 21], y: 0 });
      } else if (k < 0.3) spot(x, z, l.rot + (r() - 0.5), pick(['work', 'crouch', 'idle', 'talk']), { hours: [7, 20], y: 0, who: r() < 0.5 ? 'worker' : undefined });
      else if (k < 0.42 && !lite) put('banana', x, z, r() * 6.28, { scale: 0.7 + r() * 0.5 });
    }
  }

  // =================================================================== the Calle: the market, and dominoes in the shade
  {
    const rd = m.roads.find((q) => q.name === 'Avenida Sol');
    if (rd) {
      for (const [s0, side] of [[0, 0]] as const) void s0, void side;
      const L = roadLen(rd), x0 = Math.min(rd.x0, rd.x1);
      let n = 0;
      for (let s = -170 - x0; s < L - 30 && n < 10; s += 9) {
        const side = n % 2 ? 1 : -1, [x, z] = along(rd, side, s, rd.width / 2 + rd.walk - 1.0);
        if (nearJunction(rd, side, s, 20) || !free(x, z, 3)) continue;
        clear(x, z, 3);
        take(x, z, 3.4);
        n++;
        if (n % 3) {
          put('fruitstall', x, z, faceOut(rd, side) + Math.PI);
          const out = faceOut(rd, side) + Math.PI;
          for (let i = 0; i < 4; i++) spot(x + Math.sin(out) * (1.9 + r() * 0.5) + Math.cos(out) * (i - 1.5) * 0.9, z + Math.cos(out) * (1.9 + r() * 0.5) - Math.sin(out) * (i - 1.5) * 0.9, out + Math.PI + (r() - 0.5) * 0.6, pick(['idle', 'talk', 'listen', 'work_table']), { hours: [8, 20], y: 0.15 });
        } else table('metaltable', x, z, 0, SEATS.metaltable, 4, { hours: [9, 23], y: 0.15 }), ring(x, z, 1.5, 1.9, 3, ['listen', 'idle', 'talk'], { hours: [9, 23], y: 0.15 });
      }
      P.named.push({ name: 'Mercado Sol', x: -120, z: 0, r: 60, line: 'Mangoes, gossip and dominoes' });
      P.music.push({ x: -120, z: 0, r: 70, hours: [9, 23], kind: 'latin' });
    }
  }

  // =================================================================== the squares on Diagonal Sol
  // each has two open corners (the avenue takes the other two), and a life of its own from breakfast until late
  m.plazas.forEach((q, n) => {
    const G = 0.01, y = { y: G };
    for (const side of [1, -1]) {
      const cx = q.x + 21 * side, cz = q.z + (q.up ? 21 : -21) * side;
      if (!m.isLand(cx, cz)) continue;
      clear(cx, cz, 13);
      hush(cx, cz, 11);
      take(cx, cz, 15);
      const kind = (n * 2 + (side > 0 ? 0 : 1)) % 4;
      if (kind === 0) {
        // dominoes under the palms: the same men every day, and whoever wants to argue with them
        for (const [dx, dz] of [[-4.5, -3.5], [4, -4], [-3.8, 4], [4.4, 3.6]]) {
          table('metaltable', cx + dx, cz + dz, 0, SEATS.metaltable, 4, { hours: [8, 23], who: 'man', ...y });
          ring(cx + dx, cz + dz, 1.5, 2, 2, ['listen', 'talk', 'idle'], { hours: [9, 22], ...y });
        }
        put('coffeecart', cx, cz, side > 0 ? Math.PI : 0);
        spot(cx + 1.4, cz, Math.PI / 2, 'work_table', { hours: [6, 22], ...y });
        P.music.push({ x: cx, z: cz, r: 34, hours: [9, 23], kind: 'latin' });
      } else if (kind === 1) {
        // the band, and a dance floor of pavers in front of it once the sun is off it
        put('speaker', cx - 4.2, cz - 4.5, 0);
        put('speaker', cx + 4.2, cz - 4.5, 0);
        for (const dx of [-1.8, 0, 1.8]) put('conga', cx + dx, cz - 4.6, 0), spot(cx + dx, cz - 5.3, 0, 'work_table', { hours: [17, 1], ...y });
        for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 5; spot(cx + Math.sin(a) * d, cz + 1.4 + Math.cos(a) * d * 0.8, r() * 6.28, 'dance', { hours: [18, 1], who: i % 2 ? 'woman' : 'man', ...y }); }
        ring(cx, cz + 1, 7, 9, 14, ['cheer3', 'talk', 'listen', 'idle'], { hours: [17, 1], ...y }, -1.9, 3.8);
        P.music.push({ x: cx, z: cz, r: 60, hours: [17, 1], kind: 'latin' });
        P.stages.push({ x: cx, z: cz, rot: 0 });
      } else if (kind === 2) {
        // the fountain: grandparents on the rim, everybody's meeting place
        put('fountain', cx, cz, 0);
        ring(cx, cz, 3.2, 4.2, 9, ['talk', 'idle', 'listen'], { hours: [7, 24], ...y });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + 0.5, bx = cx + Math.sin(a) * 8.4, bz = cz + Math.cos(a) * 8.4; put('bench', bx, bz, a + Math.PI); if (r() < 0.7) spot(bx, bz, a + Math.PI, 'sit', { hours: [7, 23], ...y }); }
      } else {
        // the Saturday market that forgot to go home
        for (let i = 0; i < 6; i++) {
          const sx = cx - 6 + (i % 3) * 6, sz = cz + (i < 3 ? -4.5 : 4.5), face = i < 3 ? 0 : Math.PI;
          put(i % 3 === 1 ? 'lumpia' : 'fruitstall', sx, sz, face);
          const f = i < 3 ? 1 : -1;
          spot(sx, sz - f * 1.2, face, 'work_table', { hours: [7, 20], ...y });
          for (let k = 0; k < 3; k++) spot(sx - 1 + k, sz + f * (1.9 + r() * 0.6), face + Math.PI + (r() - 0.5) * 0.7, pick(['idle', 'talk', 'listen', 'work_table']), { hours: [8, 20], ...y });
        }
      }
      for (const [dx, dz] of [[-9.5, -9.5], [9.5, 9.5], [-9.5 * side, (q.up ? -9.5 : 9.5) * side]]) if (!m.roadAt(cx + dx, cz + dz)) put(dx > 0 ? 'palm_royal' : 'palm_coco', cx + dx, cz + dz, r() * 6.28);
      for (const k of [-1, 0, 1]) P.bulbs.push({ x0: cx - 9, z0: cz + k * 5, x1: cx + 9, z1: cz + k * 5, h: 4.4 });
    }
    P.named.push({ name: q.name, x: q.x, z: q.z, r: 42, line: ['Meet me at the fountain', 'Nobody here has ever lost a game', 'Bring your own bag', 'Everyone is late for something', 'Order, order', 'Ask what came in this morning', 'Halfway to the beach'][n] ?? '' });
  });

  // =================================================================== the parks
  const greens = m.rects.filter((q) => q.kind === 'green');
  if (greens[0]) {
    const q = greens[0], cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
    const px = q.x0 + 17, pz = q.z0 + 16;
    clear(px, pz, 11);
    put('playground', px, pz, 0);
    for (let i = 0; i < 7; i++) spot(px + 8.5, pz - 6 + i * 2, -Math.PI / 2 + (r() - 0.5), pick(['talk', 'listen', 'idle', 'cheer3']), { hours: [8, 20], y: 0 });
    for (let i = 0; i < 5; i++) {
      const x = q.x1 - 12 - (i % 2) * 9, z = q.z0 + 12 + i * 7;
      if (Math.abs(x - cx) < 5 || Math.abs(z - cz) < 5) continue;
      clear(x, z, 3);
      put('picnic', x, z, r() * 0.5);
      for (const [lx, lz] of SEATS.picnic.filter(() => r() < 0.6)) spot(x + lx, z + lz, lz > 0 ? Math.PI : 0, 'sit', { hours: [10, 20], y: 0 });
      if (i % 2) put('grill', x + 4, z, Math.PI / 2), spot(x + 4.9, z, -Math.PI / 2, 'work_table', { hours: [10, 20], y: 0 });
    }
    // a yoga class on the lawn
    const yx = q.x0 + 18, yz = q.z1 - 18;
    clear(yx, yz, 12);
    spot(yx, yz - 5, 0, 'cheer3', { hours: [6, 12], y: 0, who: 'woman' });
    for (let i = 0; i < 15; i++) { const x = yx - 4.4 + (i % 5) * 2.2, z = yz - 1 + Math.floor(i / 5) * 2.3; P.towels.push({ x, z, y: 0.01, rot: 0, hue: 0.5 + (i % 5) * 0.08 }); spot(x, z, Math.PI, i % 3 ? 'crouch' : 'cheer3', { hours: [6, 12], y: 0.01, who: i % 4 ? 'woman' : 'man' }); }
    put('fountain', cx, cz, 0);
    ring(cx, cz, 3.2, 4.4, 8, ['talk', 'idle', 'listen'], { hours: [8, 23], y: 0 });
    P.named.push({ name: 'Kingfisher Park', x: cx, z: cz, r: 45, line: 'Keep off the herons' });
  }
  if (greens[1]) {
    const q = greens[1], cx = q.x0 + 20, cz = q.z0 + 24;
    clear(cx, cz, 17);
    // a half court each way
    put('hoop', cx, cz - 12, 0);
    put('hoop', cx, cz + 12, Math.PI);
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 2 + r() * 6; spot(cx + Math.sin(a) * d * 0.7, cz + Math.cos(a) * d, r() * 6.28, pick(['jog', 'cheer3', 'run', 'idle', 'jog']), { hours: [9, 23], y: 0, who: 'man' }); }
    for (let i = 0; i < 6; i++) spot(cx + 9, cz - 5 + i * 1.9, -Math.PI / 2, pick(['cheer3', 'talk', 'listen', 'idle']), { hours: [9, 23], y: 0 });
    put('miniramp', q.x1 - 14, q.z0 + 20, 0);
    ring(q.x1 - 14, q.z0 + 27, 0.6, 2.4, 6, ['talk', 'cheer3', 'idle', 'listen'], { hours: [10, 23], y: 0 });
    put('ring', q.x0 + 22, q.z1 - 18, 0);
    for (const s of [-1, 1]) spot(q.x0 + 22 + s * 0.8, q.z1 - 18, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'work', { hours: [15, 23], y: 0.9, who: 'man' });
    ring(q.x0 + 22, q.z1 - 18, 4.6, 6.4, 14, ['cheer3', 'cheer3', 'talk', 'idle'], { hours: [15, 23], y: 0 });
    P.music.push({ x: cx, z: cz, r: 40, hours: [12, 23], kind: 'club' });
  }

  // =================================================================== building sites
  let sites = 0;
  for (let k = 0; k < 400 && sites < 5; k++) {
    const x = -270 + r() * 400, z = -590 + r() * 500, h = 11;
    if (m.zoneAt(x, z) !== 'downtown' || !free(x, z, 30)) continue;
    let ok = true;
    for (const o of occ) if (x - h < o.x1 && x + h > o.x0 && z - h < o.z1 && z + h > o.z0) ok = false;
    for (const rd of m.roads) { if (rd.slant) continue; const v = rd.x0 === rd.x1, d = v ? Math.abs(x - rd.x0) : Math.abs(z - rd.z0); if (d < rd.width / 2 + rd.walk + h && (v ? z > Math.min(rd.z0, rd.z1) - h && z < Math.max(rd.z0, rd.z1) + h : x > Math.min(rd.x0, rd.x1) - h && x < Math.max(rd.x0, rd.x1) + h)) ok = false; }
    if (!ok) continue;
    sites++;
    clearBox(x - h, z - h, x + h, z + h);
    take(x, z, h);
    occ.push({ x0: x - h, z0: z - h, x1: x + h, z1: z + h });
    put('towercrane', x - 4, z - 4, r() * 6.28);
    put('scaffold', x + 4, z + 5, 0);
    put('scaffold', x + 4, z + 8, 0);
    if (!lite) { put('pallets', x - 5, z + 6, r() * 6.28); put('pallets', x - 7.5, z + 4, r() * 6.28); put('forklift', x + 7, z - 3, r() * 6.28); put('cargo', x + 4, z - 8, 0); put('oiltank', x - 8, z + 8, 0); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 3 + r() * 7; spot(x + Math.sin(a) * d, z + Math.cos(a) * d, r() * 6.28, pick(['work', 'work_table', 'talk', 'crouch', 'listen']), { hours: [6, 19], y: 0, who: 'worker' }); }
    for (let i = 0; i < 4; i++) put('jersey_sign', x - 7 + i * 4.6, z + h + 0.2, Math.PI / 2);
  }
  // road works: men looking into a hole
  if (!lite) for (let k = 0, n = 0; k < 90 && n < 12; k++) {
    const rd = pick(m.roads.filter((q) => !q.bridge && !q.slant && q.park)), L = roadLen(rd), side = r() < 0.5 ? 1 : -1, s = 30 + r() * Math.max(1, L - 70);
    if (!['calle', 'suburb', 'grove', 'island', 'downtown', 'estate'].includes(m.zoneAt(...along(rd, side, s, 0))) || !lane(rd, side, s, 12)) continue;
    n++;
    for (let i = 0; i < 4; i++) { const [x, z] = along(rd, side, s + i * 3.6, rd.width / 2 - 2.6); put(i % 2 ? 'drum' : 'jersey', x, z, rd.x0 === rd.x1 ? 0 : Math.PI / 2); }
    const [sx, sz] = along(rd, side, s - 4, rd.width / 2 - 1.4);
    put('roadsign_warn', sx, sz, rd.x0 === rd.x1 ? 0 : Math.PI / 2);
    for (let i = 0; i < 4; i++) { const [x, z] = along(rd, side, s + 2 + i * 1.9, rd.width / 2 - 1.1); spot(x, z, r() * 6.28, pick(['work', 'idle', 'talk', 'crouch']), { hours: [7, 18], y: 0, who: 'worker' }); }
  }

  // =================================================================== on the water
  if (!lite || r() < 2) {
    put('cruise', 196, -905, 0);
    P.named.push({ name: 'Port of Coral Bay', x: 120, z: -900, r: 120, line: 'The Caribbean Duchess sails at eight' });
    for (const [x, z, rot] of [[222, -22, Math.PI / 2], [228, 34, Math.PI / 2], [226, 74, Math.PI / 2], [345, -130, 0.1], [344, 160, 3.1]]) if (!m.isLand(x, z)) put('yacht', x, z, rot);
    for (let i = 0; i < 26; i++) {
      const bay = i < 12, x = bay ? 190 + r() * 130 : 790 + r() * 420, z = bay ? -280 + r() * 560 : -560 + r() * 1300;
      if (m.isLand(x, z) || m.isLand(x + 12, z) || m.isLand(x - 12, z) || Math.abs(Math.abs(z) - 336) < 24 || !free(x, z, 16)) continue;
      take(x, z, 8);
      put(i % 4 === 3 ? 'fisher' : 'sailboat', x, z, r() * 6.28);
    }
    for (let i = 0; i < 8; i++) { const x = 420 + i * 44, z = 1965 + r() * 40; if (!m.isLand(x, z)) put(r() < 0.5 ? 'fisher' : 'rowboat', x, z, r() * 6.28); }
  }
  // dockers, and what they shift
  for (let i = 0; i < (lite ? 10 : 34); i++) {
    const x = -260 + r() * 390, z = -1080 + r() * 440;
    if (m.roadAt(x, z) || !m.isLand(x, z) || occ.some((o) => x > o.x0 - 1 && x < o.x1 + 1 && z > o.z0 - 1 && z < o.z1 + 1)) continue;
    const k = r();
    if (k < 0.3 && !lite) put('forklift', x, z, r() * 6.28), spot(x + 1.6, z, r() * 6.28, 'talk', { hours: [5, 22], y: 0, who: 'worker' });
    else if (k < 0.5 && !lite) put('pallets', x, z, r() * 6.28);
    else if (k < 0.6 && !lite) put('chemtank', x, z, r() * 6.28);
    else ring(x, z, 0.7, 1.2, 3, ['work', 'talk', 'listen', 'work_table'], { hours: [5, 22], y: 0, who: 'worker' });
  }
  // the airport: people with a plane to catch
  for (let i = 0; i < (lite ? 8 : 46); i++) spot(-326 + r() * 152, -1150.5 + r() * 4.5, r() * 6.28, pick(['idle', 'talk', 'listen', 'idle']), { hours: [4, 24], y: 0.02 });

  // =================================================================== green things in the gaps
  if (!lite) for (const l of m.lots) {
    if (!/^(deco|med|mimo|house|condo|motel)/.test(l.type)) continue;
    const w = halfW(l);
    for (const s of [-1, 1]) {
      if (r() > 0.55) continue;
      const [x, z] = front(l, s * (w - 0.7), 0.75);
      if (m.roadAt(x, z) || !free(x, z, 0.9)) continue;
      put(pick(['monstera', 'dieffen', 'monstera', 'dieffen']), x, z, r() * 6.28, { scale: 0.8 + r() * 0.5 });
    }
  }
  // nobody sits where the chair has since been cleared away
  {
    const seats = props.filter((p) => /metaltable|patio|bistro|picnic|beachtable|lounger|bench|beachchair/.test(p.type));
    P.spots = P.spots.filter((s) => s.clip !== 'sit' || seats.some((p) => Math.abs(p.x - s.x) < 1.9 && Math.abs(p.z - s.z) < 1.9));
  }
  // (the old planters' shrubs: real leaves instead)
  for (const p of props) if (p.type === 'planter') (p.type = r() < 0.5 ? 'monstera' : 'dieffen'), (p.rot = r() * 6.28);
  // ---- flat side walls big enough for a mural
  for (const l of m.lots) {
    if (!/^(shops|ware)/.test(l.type)) continue;
    if (!['calle', 'island', 'port', 'downtown', 'grove'].includes(l.zone)) continue;
    const c = Math.cos(l.rot), s = Math.sin(l.rot), w = halfW(l), d = halfD(l);
    for (const q of [-1, 1]) P.walls.push({ x: l.x + q * w * c, z: l.z - q * w * s, rot: l.rot + (q * Math.PI) / 2, w: d * 2, h: /ware/.test(l.type) ? 8 : 6 });
  }
  void ({} as ParkedCar);
  return P;
}
