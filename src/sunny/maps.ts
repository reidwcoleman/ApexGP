import type { V3 } from './data.ts';
/**
 * The arenas, built in code from cells of 2 by 2, storey by storey (cubes: a storey is 2 high too, and an egg fills five eighths of it, as in the games this is one of). One half is laid out; the other is the
 * same turned right round, so neither side has the better of it. The pieces come from Blender (tools/sunny/blend/arena.py).
 *
 *   .  nothing (on the ground: ground)     =  a floor             B  solid, 1 to 4: solid in a colour of its own
 *   h  a low wall (thin, along an edge)     n  a wall to shoot through    p  a post     c  a crate    o  a barrel    t  something pretty
 *   > < ^ v  a ramp, two cells long, going up that way             a  ammo   g  a chilli   N  a nest to hold   P  where the pan is
 * Above the ground everything but . stands on a floor of its own, unless there is something solid under it.
 */
export interface Put { p: string; x: number; z: number; y: number; yaw: number; s: number }
export type MapId = 'castle' | 'roofs' | 'ruins' | 'docks' | 'frost' | 'moon' | 'alley' | 'bridge' | 'cake' | 'farm';
/** x and z: the middle of the cell it stands in; dx and dz: towards what it leans on */
export interface Ladder { x: number; z: number; dx: number; dz: number; y0: number; y1: number }
export interface Sky { top: string; mid: string; low: string; cloud: string; /** night: stars instead of a sun */ stars?: boolean }
export interface MapDef {
  id: MapId; name: string; line: string; theme: string; w: number; d: number; sky: Sky;
  /** within a solid block, where nobody can be */ inside: (x: number, y: number, z: number) => boolean; puts: Put[]; /** only to look at, outside the walls */ far: Put[]; solid: number[][]; ladders: Ladder[]; nests: V3[]; tins: V3[]; hots: V3[]; pan: V3;
  sun: { dir: [number, number, number]; color: string; power: number; sky: string; ground: string; fill: number }; fog: string;
}
export const CELL = 2, STOREY = 2;
const TURN: Record<string, string> = { '>': '<', '<': '>', '^': 'v', v: '^' }, WAY: Record<string, [number, number]> = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const HARD = 'B1234', hard = (c: string | undefined) => !!c && HARD.includes(c);
class Plan {
  readonly g: string[][][]; readonly up: { k: number; c: number; r: number; way: string; n: number }[] = []; readonly W: number; readonly D: number;
  constructor(W: number, D: number, K: number) { this.W = W; this.D = D; this.g = Array.from({ length: K }, () => Array.from({ length: D }, () => Array<string>(W).fill('.'))); }
  put(k: number, c: number, r: number, ch: string) { this.g[k][r][c] = ch; return this; }
  fill(k: number, c0: number, r0: number, c1: number, r1: number, ch: string) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.g[k][r][c] = ch; return this; }
  /** the edge of a rectangle; more than one letter: taken in turn */
  ring(k: number, c0: number, r0: number, c1: number, r1: number, ch: string) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (r === r0 || r === r1 || c === c0 || c === c1) this.g[k][r][c] = ch[(r + c) % ch.length]; return this; }
  many(k: number, ch: string, ...l: [number, number][]) { for (const [c, r] of l) this.g[k][r][c] = ch; return this; }
  /** up from storey k; c and r: its foot. The way over it is left open */
  ramp(k: number, c: number, r: number, way: string) { const [x, z] = WAY[way]; for (const n of [0, 1]) { this.g[k][r + z * n][c + x * n] = way; if (this.g[k + 1]) this.g[k + 1][r + z * n][c + x * n] = '.'; } return this; }
  /** leans the way it is given, n storeys tall */
  ladder(k: number, c: number, r: number, way: string, n = 1) { this.up.push({ k, c, r, way, n }); for (let i = 1; i <= n; i++) if (this.g[k + i]) this.g[k + i][r][c] = '.'; return this; }
  /** the lower half: the upper one turned round */
  twin() { const { W, D } = this; for (const f of this.g) for (let r = D / 2; r < D; r++) for (let c = 0; c < W; c++) { const q = f[D - 1 - r][W - 1 - c]; f[r][c] = TURN[q] ?? q; } for (const u of [...this.up]) this.up.push({ ...u, c: W - 1 - u.c, r: D - 1 - u.r, way: TURN[u.way] }); return this; }
}
function build(theme: string, p: Plan) {
  const { W, D, g: G } = p, puts: Put[] = [], solid: number[][] = [], o = { puts, solid, ladders: [] as Ladder[], nests: [] as V3[], tins: [] as V3[], hots: [] as V3[], pan: { x: 0, y: 0, z: 0 }, w: W * CELL, d: D * CELL, inside: (x: number, y: number, z: number) => { const c = G[Math.floor((y + 0.1) / STOREY)]?.[Math.floor(z / CELL + D / 2)]?.[Math.floor(x / CELL + W / 2)]; return !!c && hard(c); } };
  const X = (c: number) => (c - W / 2 + 0.5) * CELL, Z = (r: number) => (r - D / 2 + 0.5) * CELL, used = new Set<string>(), at = (k: number, r: number, c: number) => G[k]?.[r]?.[c];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => { solid.push([...a, ...b, ...c], [...a, ...c, ...d]); };
  G.forEach((f, k) => f.forEach((row, r) => row.forEach((c, i) => {
    if (c === '.') return;
    const y = k * STOREY, x = X(i), z = Z(r), put = (n: string, yaw = 0, dx = 0, dz = 0, dy = 0) => puts.push({ p: `${theme}_${n}`, x: x + dx, y: y + dy, z: z + dz, yaw, s: 1 }), q = (Math.floor(hash(i, k, r) * 4) * Math.PI) / 2;
    if (k && !hard(at(k - 1, r, i))) put('slab', ((i + r) % 2) * (Math.PI / 2));
    if (hard(c)) {
      const h = STOREY, side = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
      for (const [sx, sz, yaw] of side) {
        const n = at(k, r + sz, i + sx); if (n === undefined || hard(n)) continue;
        const t = hash(i * 3 + sx, k * 5 + 1, r * 3 + sz); put(c !== 'B' ? `c${c}` : t < 0.05 ? (r < D / 2 ? 'flagA' : 'flagB') : t < 0.36 ? 'wall2' : 'wall', yaw);
        // (from the foot, left to right as one looks at it)
        const ax = x + sx - sz, az = z + sz + sx, bx = x + sx + sz, bz = z + sz - sx; quad([ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az]);
      }
      if (!hard(at(k + 1, r, i))) { put('cap', ((i + r) % 2) * (Math.PI / 2), 0, 0, h); quad([x - 1, y + h, z + 1], [x + 1, y + h, z + 1], [x + 1, y + h, z - 1], [x - 1, y + h, z - 1]); }
    } else if (c === 'h') {
      // along an edge: a thin wall on the side that drops away; anywhere else something to duck behind
      const drop = k ? [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]].filter(([sx, sz]) => { const n = at(k, r + sz, i + sx); return n === undefined || (n === '.' && !p.up.some((u) => u.c === i + sx && u.r === r + sz && u.k < k && u.k + u.n >= k)); }) : [];
      if (drop.length) for (const [, , yaw] of drop) put('rail', yaw); else put('half', q);
    } else if (c === 'n') put('window', q, 0, 0, -0.04); else if (c === 'p') put('pillar', q, 0, 0, -0.04); // (a hair lower, or their tops show through the floor above)
    else if (c === 'c') put('crate', q); else if (c === 'o') put('barrel', q); else if (c === 't') put('deco', q);
    if ((c === 't') && at(k + 1, r, i) !== '.' && at(k + 1, r, i) !== undefined) console.warn(`${theme}, storey ${k}, row ${r}, cell ${i}: something pretty has its head in a ceiling`);
    if (c === 'a') o.tins.push({ x, y, z }); else if (c === 'g') o.hots.push({ x, y, z }); else if (c === 'N') o.nests.push({ x, y, z }); else if (c === 'P') o.pan = { x, y, z };
    else if (WAY[c] && !used.has(`${k},${r},${i}`)) {
      const flat = c === '>' || c === '<', [r2, i2] = flat ? [r, i + 1] : [r + 1, i];
      if (at(k, r2, i2) !== c) throw new Error(`${theme}, storey ${k}, row ${r}, cell ${i}: half a ramp`);
      used.add(`${k},${r2},${i2}`); put('ramp', { '>': 0, '^': Math.PI / 2, '<': Math.PI, v: -Math.PI / 2 }[c]!, flat ? 1 : 0, flat ? 0 : 1);
    }
  })));
  for (const u of p.up) {
    const [dx, dz] = WAY[u.way], x = X(u.c), z = Z(u.r), y0 = u.k * STOREY; o.ladders.push({ x, z, dx, dz, y0, y1: y0 + u.n * STOREY });
    for (let i = 0; i < u.n; i++) puts.push({ p: `${theme}_ladder`, x, y: y0 + i * STOREY, z, yaw: Math.atan2(dx, dz), s: 1 });
  }
  return o;
}
/** things outside the walls: n of them round about, between two distances */
function about(theme: string, w: number, d: number, l: [string, number, number, number, number, number][]): Put[] {
  const out: Put[] = [];
  l.forEach(([p, n, near, far, s0, s1], j) => { for (let i = 0; i < n; i++) { const a = ((i + hash(i, j, 3) * 0.7) / n) * Math.PI * 2, k = near + hash(i, j, 9) * (far - near), e = Math.min((w / 2) / Math.max(0.01, Math.abs(Math.cos(a))), (d / 2) / Math.max(0.01, Math.abs(Math.sin(a)))); out.push({ p: `${theme}_${p}`, x: Math.cos(a) * (e + k), z: Math.sin(a) * (e + k), y: 0, yaw: hash(i, j, 5) * 6.28, s: s0 + hash(i, j, 7) * (s1 - s0) }); } });
  return out;
}
type Rest = Omit<MapDef, 'inside' | 'puts' | 'solid' | 'ladders' | 'nests' | 'tins' | 'hots' | 'pan' | 'w' | 'd' | 'far'>;
const map = (o: Rest, p: Plan, far: [string, number, number, number, number, number][]): MapDef => { const a = build(o.theme, p); return { ...o, ...a, far: about(o.theme, a.w, a.d, far) }; };

/** a wall with a passage inside it, four towers, and a keep in the middle that every side has a bridge to */
const castle = () => {
  const p = new Plan(22, 22, 6);
  // the passage, and openings from it into the yard
  p.ring(0, 0, 0, 21, 21, 'B').ring(0, 3, 3, 18, 18, 'BBn').many(0, 'B', [4, 4], [17, 4]).many(0, '.', [7, 3], [8, 3], [12, 3], [13, 3], [3, 8], [3, 9], [18, 6], [18, 7], [18, 9]);
  // along the top of it
  p.ring(1, 0, 0, 21, 21, 'hhB').fill(1, 1, 1, 20, 3, '=').fill(1, 1, 4, 3, 10, '=').fill(1, 18, 4, 20, 10, '=').many(1, 'h', [7, 3], [8, 3], [13, 3], [16, 3], [3, 5], [3, 8], [18, 6], [18, 9]);
  // towers: a room, and a roof to shoot from; the one on the right has a room more
  for (const x of [0, 17]) {
    const I = x > 0, at = (c: number) => (I ? 21 - c : c); p.ring(1, x, 0, x + 4, 4, 'BnB').fill(1, x + 1, 1, x + 3, 3, '=').many(1, '=', [at(4), 2], [at(4), 1], [at(2), 4], [at(1), 4]).fill(2, x, 0, x + 4, 4, '=');
    if (I) p.ring(2, x, 0, x + 4, 4, 'BnB').many(2, '=', [17, 2]).fill(3, x, 0, x + 4, 4, '=').ring(3, x, 0, x + 4, 4, 'hhB').ladder(2, 18, 3, '>').put(3, 19, 1, 'a').put(3, 20, 3, 'N').many(2, '=', [16, 2]).many(2, 'c', [20, 1]); else p.ring(2, 0, 0, 4, 4, 'hhB').put(2, 2, 1, 'g');
    p.ladder(0, at(1), 2, I ? '<' : '>').ladder(1, at(3), 3, '^');
  }
  // a plank from the tall tower to the balcony of the keep
  p.fill(2, 13, 2, 15, 2, '=').fill(2, 13, 3, 13, 6, '=').many(1, 'p', [13, 2]).put(0, 13, 5, 'p').put(1, 13, 5, 'p');
  // the keep: a hall, a room above it with a balcony all round, battlements, and a turret on top of those
  p.ring(0, 8, 8, 13, 13, 'BnB').many(0, '.', [11, 8], [12, 8], [8, 10], [13, 10]).many(0, 'B', [8, 8], [13, 8]).ramp(0, 9, 9, '>');
  p.fill(1, 9, 10, 12, 10, '=').many(1, '=', [11, 9], [12, 9]).ring(1, 8, 8, 13, 13, 'BnB').many(1, '=', [10, 8], [11, 8], [8, 10], [13, 10]).fill(1, 10, 4, 11, 7, '=').fill(1, 4, 10, 7, 10, '=').fill(1, 14, 10, 17, 10, '=').many(1, 'h', [10, 5], [11, 6]).many(0, 'p', [10, 6], [5, 10], [16, 10]);
  p.fill(2, 7, 7, 14, 10, '=').ring(2, 7, 7, 14, 14, 'h=h').ring(2, 8, 8, 13, 13, 'BnB').many(2, '=', [8, 9], [11, 8], [13, 9], [13, 7], [12, 7]).ladder(1, 9, 6, 'v').ramp(1, 12, 10, '<').put(2, 10, 10, '=').put(1, 9, 6, '=').put(2, 9, 6, '.').put(2, 9, 7, '=');
  p.fill(3, 8, 8, 13, 10, '=').ring(3, 8, 8, 13, 13, 'hhB').ladder(2, 9, 10, '^').fill(3, 10, 10, 11, 10, 'B').fill(4, 10, 10, 11, 10, '=').ladder(3, 10, 9, 'v').put(4, 10, 10, 'N').put(3, 12, 9, 'a').put(1, 10, 10, 'P');
  // the yard: stairs to the wall, and things to get behind
  p.ramp(0, 5, 6, '<').ramp(0, 15, 5, '^').put(1, 3, 6, '=').put(1, 15, 3, '=').put(0, 3, 6, 'B').put(0, 15, 3, 'B');
  p.many(0, 'c', [6, 8], [16, 7], [5, 1]).many(0, 'o', [14, 4], [7, 5], [20, 5]).many(0, 'h', [5, 9], [14, 7], [15, 9]).many(0, 't', [6, 5], [17, 9]).many(0, 'a', [10, 5], [1, 8], [16, 2]).many(0, 'g', [20, 9], [4, 7]).many(1, 'c', [6, 1], [19, 8]).many(1, 'a', [2, 8]).put(0, 6, 7, 'N').put(1, 14, 1, 'o');
  return p.twin();
};
/** four layers with tunnels through the lowest, a room in the next, and a cherry nobody has got to yet */
const cake = () => {
  const p = new Plan(20, 20, 6);
  p.ring(0, 0, 0, 19, 19, 'B');
  p.fill(0, 4, 4, 15, 9, 'B').fill(0, 9, 4, 10, 9, '.').fill(0, 4, 9, 15, 9, '.').fill(0, 8, 8, 11, 9, '.').fill(0, 5, 5, 7, 7, '.').many(0, '.', [6, 4], [8, 6], [6, 8]).fill(0, 12, 5, 14, 6, '.').many(0, '.', [15, 5], [11, 6]).many(0, 'p', [8, 8], [11, 8]);
  p.fill(1, 4, 4, 15, 9, '=').ring(1, 6, 6, 13, 13, 'BnB').many(1, '=', [9, 6], [10, 6], [6, 9], [13, 9], [6, 8]).fill(1, 7, 7, 12, 9, '=').many(1, 'h', [4, 4], [7, 4], [11, 4], [15, 7], [4, 8], [15, 4]);
  p.fill(2, 6, 6, 13, 9, '=').fill(2, 8, 8, 11, 9, 'B').many(2, 'h', [6, 9], [8, 6], [11, 6], [13, 8]).fill(3, 8, 8, 11, 9, '=').fill(3, 9, 9, 10, 9, 'B').many(3, 'h', [11, 8]).fill(4, 9, 9, 10, 9, '=').put(4, 9, 9, 'N');
  // up it
  p.ramp(0, 2, 6, '>').ramp(0, 13, 2, 'v').ramp(1, 11, 5, '>').put(2, 13, 5, '=').put(1, 13, 5, 'p').ramp(1, 5, 8, '^').put(2, 5, 6, '=').put(1, 5, 6, 'p').ramp(1, 7, 9, '^').put(2, 7, 7, '=').ladder(0, 9, 8, '^').put(1, 9, 7, '=').ladder(2, 9, 7, 'v').ladder(2, 7, 9, '>').ladder(3, 9, 8, 'v').ladder(0, 3, 9, '>').put(1, 4, 9, '=').many(1, '=', [13, 4], [4, 6]);
  // four little ones round it, on the plate
  for (const x of [1, 17]) { const L = x === 1; p.fill(0, x, 1, x + 1, 2, 'B').fill(1, x, 1, x + 1, 2, '=').put(1, L ? 1 : 18, 1, 'h').ladder(0, L ? 3 : 16, 1, L ? '<' : '>').fill(1, L ? 3 : 15, 2, L ? 4 : 16, 2, '=').put(1, L ? 4 : 15, 3, '='); }
  p.many(0, 'c', [6, 2], [17, 5]).many(0, 'o', [11, 1], [1, 8], [18, 8]).many(0, 'h', [9, 2], [16, 7], [10, 3]).many(0, 't', [8, 2], [2, 4]).many(0, 'a', [6, 6], [13, 5]).many(0, 'g', [2, 8], [14, 6]).put(0, 9, 9, 'P').put(0, 16, 4, 'N').many(1, 'a', [12, 8]).many(1, 'c', [8, 5], [14, 8]).many(1, 'g', [1, 2]).many(2, 'a', [12, 7]).many(1, 'o', [15, 6]);
  p.put(0, 15, 8, 'B');
  return p.twin();
};
/** a barn at either end, a hen house on legs, silos, and a water tower everybody can see */
const farm = () => {
  const p = new Plan(26, 20, 6);
  p.ring(0, 0, 0, 25, 19, '2');
  // the barn: a loft round a hole, stairs in the corner, and a roof with a ridge
  p.ring(0, 2, 2, 10, 8, 'B').many(0, '.', [6, 8], [7, 8], [10, 5], [2, 4]).ring(1, 2, 2, 10, 8, 'BnB').fill(1, 3, 3, 9, 7, '=').fill(1, 6, 5, 8, 6, '.').many(1, 'h', [6, 4], [9, 6]).many(1, '=', [10, 4], [5, 8]).ramp(0, 4, 7, '^');
  p.fill(2, 2, 2, 10, 8, '=').ring(2, 2, 2, 10, 8, 'h=h').fill(2, 4, 5, 8, 5, 'B').fill(3, 4, 5, 8, 5, '=').many(2, '.', [7, 6]).ladder(1, 8, 3, '^').put(2, 8, 2, '=').ladder(2, 3, 5, '>').put(3, 6, 5, 'a').many(2, '=', [10, 6]);
  // out of the loft: down some steps, and over the yard to the hen house
  p.fill(1, 5, 9, 5, 9, '=').fill(1, 11, 4, 16, 4, '=').fill(1, 16, 5, 16, 6, '=').many(0, 'p', [12, 4], [16, 5]).many(1, 'h', [13, 4], [16, 5]);
  // the hen house
  p.many(0, 'p', [17, 6], [20, 6], [23, 6], [17, 8], [20, 8], [23, 8]).fill(1, 17, 6, 23, 8, '=').ring(1, 17, 6, 23, 8, 'BnB').many(1, '=', [17, 7], [17, 6], [22, 6], [20, 8]).fill(2, 17, 6, 23, 8, '=').many(2, 'h', [17, 8], [19, 8], [22, 8], [18, 6]).ramp(0, 15, 7, '>').ladder(0, 21, 9, '^').put(1, 21, 8, '=').put(1, 20, 7, 'N');
  // the silo, as high as anything
  for (const k of [0, 1, 2]) p.fill(k, 20, 2, 22, 4, '1'); p.fill(3, 20, 2, 22, 4, '=').many(3, 'h', [20, 2], [22, 2], [22, 4]).put(3, 21, 2, 'N').ladder(0, 19, 3, '>', 3).put(2, 21, 5, '=').put(1, 22, 5, '=').ladder(2, 21, 5, '^').ladder(1, 22, 5, 'v').put(2, 22, 5, '.');
  // the water tower
  for (const k of [0, 1]) p.many(k, 'p', [10, 8], [15, 8]); p.fill(1, 11, 8, 14, 9, '=').put(1, 13, 7, '=').ramp(0, 13, 5, 'v').fill(2, 10, 7, 15, 9, '=').ring(2, 10, 7, 15, 12, 'h=h').fill(2, 12, 9, 13, 9, '2').fill(3, 12, 9, 13, 9, '=').ladder(1, 11, 9, '^').ladder(0, 12, 6, 'v', 2).put(2, 12, 7, '=').put(2, 13, 7, '=').ladder(2, 12, 8, 'v').put(3, 13, 9, 'N').put(1, 12, 9, 'P').fill(2, 11, 6, 11, 6, '=').put(1, 13, 5, '.').put(1, 13, 6, '.');
  p.put(2, 11, 6, '.');
  p.many(0, 'c', [3, 3], [17, 2], [11, 2], [24, 7]).many(0, 'o', [9, 3], [18, 9], [1, 6]).many(0, 'h', [8, 6], [13, 2], [16, 9], [4, 9], [14, 1], [24, 4]).many(0, 't', [12, 2], [17, 3], [13, 3]).many(0, 'a', [5, 4], [19, 7], [15, 2]).many(0, 'g', [1, 8], [18, 4]).many(1, 'a', [3, 6]).many(1, 'c', [9, 7]).many(2, 'g', [9, 7], [22, 7]);
  return p.twin();
};
/** six buildings round a square: two to go through, two to climb, and planks from roof to roof */
const roofs = () => {
  const p = new Plan(26, 22, 6);
  p.ring(0, 0, 0, 25, 21, 'B').ring(1, 0, 0, 25, 21, 'B').ring(2, 0, 0, 25, 21, 'h');
  // the flats: two floors to clear, stairs inside, a garden on the roof
  p.ring(0, 2, 2, 8, 7, 'BBn').many(0, '.', [5, 7], [8, 4], [2, 5]).ring(1, 2, 2, 8, 7, 'BnB').fill(1, 3, 3, 7, 6, '=').put(1, 8, 5, '=').put(1, 4, 7, '=').fill(2, 2, 2, 8, 7, '=').ring(2, 2, 2, 8, 7, 'h=h=');
  p.ramp(0, 3, 3, '>').ramp(1, 7, 6, '<').many(2, '=', [8, 5], [4, 6], [4, 7], [8, 4]).many(0, 'c', [7, 6]).many(1, 'a', [3, 5]).put(2, 6, 3, 't').put(2, 3, 3, 'g').put(1, 6, 4, 'N').many(1, 'c', [7, 3]);
  // the tall one, up a ladder on either side
  p.fill(0, 12, 1, 16, 5, 'B').fill(1, 12, 1, 16, 5, 'B').fill(2, 13, 2, 15, 4, 'B').fill(2, 12, 1, 16, 1, '=').fill(2, 12, 5, 16, 5, '=').fill(2, 12, 1, 12, 5, '=').fill(2, 16, 1, 16, 5, '=').fill(3, 13, 2, 15, 4, '=').many(3, 'h', [13, 2], [15, 4]).put(3, 14, 3, 'a');
  p.ladder(0, 11, 3, '>', 2).ladder(0, 14, 6, '^', 2).ladder(2, 12, 3, '>').many(2, 'h', [12, 1], [16, 5], [14, 1]);
  // the shop with a terrace
  p.fill(0, 19, 3, 23, 7, 'B').fill(1, 19, 3, 23, 7, '=').ring(1, 19, 3, 23, 7, 'h==').fill(0, 20, 4, 22, 6, '.').many(0, '.', [19, 5], [21, 7]).put(0, 21, 4, 'a').put(1, 21, 4, 'o').fill(1, 21, 5, 22, 6, 'n').fill(2, 21, 5, 22, 6, '=').ladder(1, 20, 6, '>').ladder(0, 18, 4, '>').put(2, 22, 5, 'g');
  // planks
  p.fill(2, 9, 4, 11, 4, '=').put(2, 11, 3, '.').fill(2, 17, 5, 20, 5, '=').put(1, 9, 5, '=').put(1, 9, 6, '=').fill(1, 9, 7, 9, 10, '=').fill(1, 17, 7, 18, 7, '=').fill(1, 17, 8, 17, 10, '=');
  // the square
  p.fill(0, 11, 9, 14, 10, 'B').fill(1, 11, 9, 14, 10, '=').many(1, 'h', [11, 9], [14, 9]).put(1, 12, 10, 'P').fill(1, 10, 10, 10, 10, '=').fill(1, 15, 10, 16, 10, '=').ladder(0, 13, 8, 'v').put(1, 13, 8, '.');
  p.ramp(0, 6, 9, '>').put(1, 8, 9, '=').many(0, 'p', [9, 8], [17, 8], [9, 5]).many(0, 'c', [11, 7], [20, 9], [3, 9]).many(0, 'o', [16, 7], [23, 9], [1, 1]).many(0, 'h', [4, 10], [19, 10], [10, 1], [10, 2]).many(0, 't', [22, 2], [2, 9]).many(0, 'a', [1, 8], [18, 1]).put(0, 21, 10, 'N').put(0, 9, 2, 'g');
  return p.twin();
};
/** a stepped temple with a way through under it, and what is left of the walls round about */
const ruins = () => {
  const p = new Plan(24, 24, 5);
  p.ring(0, 0, 0, 23, 23, 'B').ring(1, 0, 0, 23, 23, 'hB=h');
  // the temple
  p.fill(0, 6, 6, 17, 11, 'B').fill(1, 6, 6, 17, 11, '=').fill(1, 8, 8, 15, 11, 'B').fill(2, 8, 8, 15, 11, '=').fill(2, 10, 10, 13, 11, 'n').fill(2, 11, 11, 12, 11, '=').many(2, '=', [11, 10]).fill(3, 9, 9, 14, 11, '=').ring(3, 9, 9, 14, 14, '=h=').fill(3, 9, 9, 9, 9, 'h');
  p.fill(0, 11, 6, 12, 11, '.').fill(0, 6, 11, 17, 11, '.').fill(0, 9, 9, 10, 11, '.').put(0, 9, 9, 'a').put(0, 14, 10, '.').put(0, 11, 11, 'P');
  p.ramp(0, 8, 4, 'v').ramp(0, 15, 4, 'v').ramp(1, 11, 6, 'v').fill(1, 12, 6, 12, 7, '=').ramp(0, 4, 9, '>').ramp(0, 19, 8, '<').ladder(2, 9, 10, '>').ladder(2, 14, 11, '<').ladder(0, 13, 5, 'v').put(1, 13, 5, '.').ladder(0, 9, 10, '^').put(1, 9, 10, 'B');
  p.up.pop();
  p.put(3, 11, 10, 'N').many(2, 'a', [15, 8]).many(1, 'c', [6, 6], [17, 9]).many(1, 'h', [10, 6], [14, 6], [6, 9], [7, 11]).many(1, 'g', [16, 7]);
  // walls and watch posts
  p.fill(0, 2, 2, 4, 4, 'B').fill(1, 2, 2, 4, 4, '=').many(1, 'h', [2, 2], [4, 4]).ladder(0, 5, 3, '<').put(1, 3, 3, 'g').fill(1, 1, 3, 1, 3, '=');
  p.fill(0, 19, 2, 21, 4, 'n').put(0, 20, 3, 'p').many(0, '.', [19, 3], [20, 4]).fill(1, 19, 2, 21, 4, '=').many(1, 'h', [21, 2], [19, 4]).fill(2, 20, 2, 21, 3, '.').put(1, 20, 3, 'a').ladder(0, 18, 2, '>').fill(1, 22, 2, 22, 2, '=');
  p.fill(1, 5, 2, 9, 2, '=').many(0, 'p', [7, 2], [10, 2], [16, 2]).fill(1, 10, 2, 17, 2, '=').many(1, 'h', [10, 2], [14, 2]).put(1, 18, 2, '.').fill(1, 11, 3, 11, 5, '=').put(0, 11, 4, 'p').fill(1, 16, 1, 18, 1, '=').put(1, 19, 1, '=');
  p.many(0, 'n', [2, 7], [2, 8], [21, 7], [21, 8]).many(0, 'B', [2, 9], [21, 6]).many(0, 'h', [6, 4], [17, 5], [3, 10], [20, 10]).many(0, 'c', [13, 3], [4, 6], [22, 10]).many(0, 'o', [5, 5], [19, 6]).many(0, 't', [1, 6], [13, 1], [22, 5], [9, 3]).many(0, 'a', [1, 10], [15, 2], [21, 9]).put(0, 3, 6, 'N');
  return p.twin();
};
/** stacks of containers, a shed at each end and a crane over all of it */
const docks = () => {
  const p = new Plan(28, 20, 6);
  p.ring(0, 0, 0, 27, 19, 'B').ring(1, 0, 0, 27, 19, 'hh=');
  // the shed: down and up, open on the water side
  p.ring(0, 1, 1, 6, 8, 'B').fill(0, 1, 1, 6, 1, 'B').many(0, '.', [6, 3], [6, 6], [3, 8], [4, 8]).fill(1, 1, 1, 6, 8, '=').ring(1, 1, 1, 6, 8, 'BnB').many(1, '=', [6, 5], [6, 4], [3, 8]).fill(2, 1, 1, 6, 8, '=').many(2, 'h', [6, 1], [6, 8], [1, 8], [3, 1]);
  p.ramp(0, 2, 6, '^').ladder(1, 4, 3, '^').many(0, 'c', [5, 2]).many(0, 'a', [2, 2]).many(1, 'a', [3, 6]).put(0, 4, 4, 'N').many(1, 'c', [2, 3]).put(2, 3, 5, 'g').many(0, 'p', [4, 6]);
  // containers
  p.fill(0, 9, 2, 12, 3, '1').fill(1, 10, 2, 12, 3, '3').fill(2, 10, 2, 12, 3, '=').put(1, 9, 2, '=').put(1, 9, 3, '=');
  p.fill(0, 9, 6, 10, 9, '2').fill(1, 9, 6, 10, 9, '=').many(1, 'h', [9, 9], [10, 6]);
  p.fill(0, 15, 1, 18, 2, '4').fill(1, 15, 1, 18, 2, '=').fill(1, 17, 1, 18, 2, '2').fill(2, 17, 1, 18, 2, '=').put(1, 15, 1, 'h');
  // (one to run through)
  p.fill(0, 13, 6, 17, 6, '3').fill(0, 13, 8, 17, 8, '3').fill(1, 13, 6, 17, 8, '=').many(1, 'h', [15, 6], [17, 8]).put(0, 15, 7, 'a');
  p.fill(0, 21, 2, 22, 5, '1').fill(1, 21, 2, 22, 5, '=').fill(1, 21, 2, 22, 3, '4').fill(2, 21, 2, 22, 3, '=').fill(0, 24, 5, 26, 6, '2').fill(1, 24, 5, 26, 6, '=').put(1, 25, 5, 'c').fill(0, 20, 8, 21, 9, '4').fill(1, 20, 8, 21, 9, '=').fill(1, 22, 9, 25, 9, '=');
  // the crane: four legs and a long beam
  for (const k of [0, 1, 2]) p.many(k, 'p', [12, 5], [15, 5]); p.many(3, '=', [12, 5], [15, 5]);
  p.fill(3, 13, 1, 14, 9, '=').fill(3, 12, 4, 15, 5, '=').many(3, 'h', [13, 1], [14, 6]).put(3, 13, 9, 'N').ladder(2, 12, 4, 'v').put(2, 12, 4, '.').put(3, 12, 4, '.').put(3, 12, 5, '=').put(3, 14, 3, 'a');
  p.many(1, 'p', [12, 5], [15, 5]).many(2, 'p', [12, 5], [15, 5]).fill(2, 12, 4, 12, 4, '=');
  p.put(3, 12, 4, '.');
  // ways up, and planks across
  p.ladder(0, 8, 2, '>').ladder(1, 9, 3, '>').ladder(0, 8, 7, '>').ladder(0, 14, 2, '>').ladder(1, 16, 2, '>').ladder(0, 21, 6, '^').ladder(1, 21, 4, '^').ramp(0, 23, 8, '^').ramp(0, 18, 7, '>');
  p.ramp(0, 12, 6, '<').put(1, 10, 6, '=');
  p.put(1, 20, 7, '=').put(1, 23, 6, '=').fill(1, 7, 5, 8, 5, '=').put(1, 9, 5, '=').fill(1, 11, 7, 12, 7, '=').fill(1, 18, 8, 19, 8, '=').fill(2, 13, 2, 16, 2, '=').put(2, 7, 2, '=').fill(2, 8, 2, 9, 2, '=').fill(2, 19, 2, 20, 2, '=');
  p.many(0, 'c', [11, 5], [19, 4], [7, 9], [24, 3]).many(0, 'o', [7, 1], [20, 1], [12, 9], [23, 2], [18, 5]).many(0, 'h', [16, 4], [17, 4], [11, 9], [25, 8]).many(0, 't', [24, 1], [19, 9]).many(0, 'a', [20, 6], [26, 3]).many(0, 'g', [8, 8], [13, 4]).put(1, 15, 8, 'P');
  return p.twin();
};
/** four small forts in a ring, joined by bridges, round a tower with a way up on every side */
const frost = () => {
  const p = new Plan(24, 24, 5);
  p.ring(0, 0, 0, 23, 23, 'B').ring(1, 0, 0, 23, 23, 'h');
  for (const x of [2, 17]) { const L = x === 2; p.ring(0, x, 2, x + 4, 6, 'BnB').many(0, 'B', [L ? 6 : 17, 4]).many(0, '.', [x + 2, 6], [L ? 2 : 21, 4]).fill(1, x, 2, x + 4, 6, '=').ring(1, x, 2, x + 4, 6, 'h=').many(1, '=', [L ? 6 : 17, 4], [L ? 6 : 17, 3], [x + 2, 6]).ladder(0, L ? 7 : 16, 4, L ? '<' : '>').put(0, x + 2, 4, L ? 'a' : 'g'); }
  p.fill(1, 3, 3, 5, 5, 'B').fill(2, 3, 3, 5, 5, '=').many(2, 'h', [3, 3], [5, 5], [3, 5]).ladder(1, 6, 4, '<').put(2, 4, 4, 'a').put(1, 19, 4, 'c');
  p.ramp(0, 8, 5, '<').ramp(0, 15, 5, '>').many(1, '=', [6, 5], [17, 5]);
  // the bridges
  p.fill(1, 7, 3, 16, 3, '=').many(1, 'h', [9, 3], [14, 3]).fill(1, 11, 4, 12, 7, '=').fill(1, 4, 7, 4, 11, '=').fill(1, 19, 7, 19, 11, '=').many(0, 'p', [9, 3], [14, 3], [11, 5], [12, 5], [4, 9], [19, 9]);
  // the tower
  p.fill(0, 10, 10, 13, 11, 'B').fill(1, 10, 10, 13, 11, 'B').fill(1, 8, 8, 15, 9, '=').fill(1, 8, 10, 9, 11, '=').fill(1, 14, 10, 15, 11, '=').many(1, 'h', [8, 8], [15, 8]).many(0, 'p', [8, 8], [15, 8], [8, 11], [15, 11]);
  p.fill(2, 9, 9, 14, 11, '=').ring(2, 9, 9, 14, 14, 'h=h').fill(2, 11, 11, 12, 11, 'B').fill(3, 10, 10, 13, 11, '=').many(3, 'h', [10, 10], [13, 10]).put(3, 11, 11, 'N').many(2, '=', [11, 10], [10, 11]);
  p.ramp(0, 10, 6, 'v').ramp(0, 13, 6, 'v').ladder(1, 11, 9, 'v').ladder(1, 9, 11, '>').ladder(2, 10, 11, '>').put(1, 14, 9, 'g').put(0, 12, 9, 'P');
  p.many(0, 'c', [9, 5], [16, 7], [6, 10], [21, 8]).many(0, 'o', [14, 5], [2, 8], [18, 10]).many(0, 'h', [8, 6], [7, 9], [16, 9], [21, 10]).many(0, 't', [10, 1], [14, 1], [1, 11]).many(0, 'a', [12, 2], [2, 10], [17, 8]).put(0, 6, 8, 'N');
  return p.twin();
};
/** two mesas with tunnels, a round of catwalks high over the crater, and a station to hide in */
const moon = () => {
  const p = new Plan(26, 22, 5);
  p.ring(0, 0, 0, 25, 21, 'B').ring(1, 0, 0, 25, 21, 'h');
  p.fill(0, 3, 3, 8, 7, 'B').fill(0, 3, 5, 8, 5, '.').fill(1, 3, 3, 8, 7, '=').many(1, 'h', [3, 7], [6, 7], [3, 3], [8, 3]).fill(1, 4, 3, 6, 4, 'B').fill(2, 4, 3, 6, 4, '=').many(2, 'h', [4, 3], [4, 4]).ladder(1, 7, 4, '<').ramp(0, 10, 4, '<').ladder(0, 5, 8, '^').put(0, 5, 5, 'a').put(1, 8, 6, '=').put(1, 4, 6, 'c').put(2, 5, 3, 'g');
  p.fill(0, 17, 2, 22, 4, 'B').fill(1, 17, 2, 22, 4, '=').many(1, 'h', [22, 4], [18, 4]).fill(1, 20, 2, 22, 3, 'B').fill(2, 20, 2, 22, 3, '=').many(2, 'h', [22, 2], [22, 3]).ladder(1, 19, 3, '>').ramp(0, 15, 3, '>').ladder(0, 20, 5, '^').put(2, 21, 2, 'a').put(1, 20, 4, '=');
  // the station
  p.ring(0, 18, 7, 23, 10, 'BBn').many(0, '.', [20, 7], [18, 9], [22, 10]).put(0, 18, 8, 'B').fill(1, 18, 7, 23, 10, '=').ring(1, 18, 7, 23, 10, 'h=h').many(1, '=', [18, 8], [18, 9]).ladder(0, 17, 8, '>').put(0, 21, 8, 'N').put(0, 19, 9, 'a').put(1, 21, 9, 'g');
  // the tower in the middle, and what leads to it up there
  p.fill(0, 11, 9, 14, 10, 'B').fill(1, 11, 9, 14, 10, 'B').fill(2, 10, 8, 15, 10, '=').ring(2, 10, 8, 15, 13, 'h=h').many(2, '=', [11, 8], [13, 8], [12, 9]).fill(2, 12, 10, 13, 10, 'B').fill(3, 11, 9, 14, 10, '=').many(3, 'h', [11, 9], [14, 9]).put(3, 12, 10, 'N').ladder(0, 12, 8, 'v', 2).ladder(2, 11, 10, '>').put(2, 14, 9, 'a');
  p.fill(2, 7, 3, 18, 3, '=').fill(2, 18, 2, 19, 2, '=').put(2, 19, 3, '.').fill(2, 11, 4, 11, 7, '=').many(2, 'h', [9, 3], [14, 3]).put(2, 11, 8, '=');
  for (const k of [0, 1]) p.many(k, 'p', [11, 6], [13, 3], [15, 2].slice(0, 2) as [number, number]);
  p.many(1, '.', [15, 2]).put(0, 15, 2, '.').many(2, '=', [15, 3]);
  // lower down, right round
  p.fill(1, 9, 6, 9, 10, '=').fill(1, 16, 4, 16, 10, '=').many(0, 'p', [9, 9], [16, 7]).many(1, 'h', [9, 8], [16, 6]);
  p.many(0, 'c', [12, 5], [2, 9], [23, 6]).many(0, 'o', [14, 6], [1, 2], [7, 9]).many(0, 'h', [11, 3], [13, 7], [3, 10], [16, 9]).many(0, 't', [13, 1], [24, 1], [1, 7]).many(0, 'a', [9, 1], [24, 5], [4, 9]).put(0, 14, 8, 'g').put(0, 10, 7, 'P');
  return p.twin();
};
/** small and quick: a roof, a house, and hardly any room between them */
const alley = () => {
  const p = new Plan(18, 18, 5);
  p.ring(0, 0, 0, 17, 17, 'B').ring(1, 0, 0, 17, 17, 'B').ring(2, 0, 0, 17, 17, 'h');
  p.fill(0, 1, 1, 5, 4, 'B').fill(1, 1, 1, 5, 4, '=').put(1, 5, 1, 'h').fill(1, 1, 1, 3, 3, 'B').fill(2, 1, 1, 3, 3, '=').put(2, 3, 3, 'h').ladder(1, 4, 2, '<').ramp(0, 7, 3, '<').put(2, 2, 2, 'a').put(1, 2, 4, 'g');
  p.ring(0, 11, 1, 16, 5, 'BBn').many(0, '.', [13, 5], [11, 3]).fill(1, 11, 1, 16, 5, '=').ring(1, 11, 1, 16, 5, 'BnB').many(1, '=', [11, 2], [14, 5]).fill(2, 11, 1, 16, 5, '=').ring(2, 11, 1, 16, 5, 'h=h').many(2, '=', [11, 1], [12, 1]).ramp(0, 15, 4, '^').put(1, 12, 1, 'B').ladder(1, 12, 2, '^').put(0, 12, 4, 'a').put(1, 13, 3, 'N').put(2, 14, 3, 't').put(2, 15, 2, 'g');
  p.fill(2, 4, 1, 10, 1, '=').fill(1, 6, 2, 10, 2, '=').many(1, 'h', [8, 2]).many(0, 'p', [9, 2]);
  p.fill(0, 7, 7, 10, 8, 'B').fill(1, 7, 7, 10, 8, '=').many(1, 'h', [10, 7]).fill(1, 8, 8, 9, 8, 'B').fill(2, 8, 8, 9, 8, '=').put(2, 8, 8, 'N').ladder(1, 7, 8, '>').ramp(0, 8, 5, 'v').ladder(0, 6, 8, '>').put(1, 9, 7, 'P');
  p.fill(1, 3, 5, 3, 8, '=').fill(1, 14, 6, 14, 8, '=').fill(1, 4, 7, 6, 7, '=').fill(1, 11, 7, 13, 7, '=').many(1, 'h', [5, 7], [12, 7]).many(0, 'p', [3, 7], [14, 7]);
  p.many(0, 'c', [5, 6], [12, 7]).many(0, 'o', [1, 6], [16, 7]).many(0, 'h', [9, 4], [2, 8]).many(0, 't', [9, 1]).many(0, 'a', [16, 8], [6, 1]).put(0, 10, 6, 'g');
  return p.twin();
};
/** a long bridge with two holes in it, a fort at either end, and a valley to cross if one would rather not */
const bridge = () => {
  const p = new Plan(32, 16, 5);
  p.ring(0, 0, 0, 31, 15, 'B').ring(1, 0, 0, 31, 15, 'hB=h');
  for (const [a, b, c, d] of [[2, 6, 2, 4], [25, 29, 27, 29]]) p.fill(0, a, 4, b, 7, 'B').fill(1, a, 4, b, 7, '=').fill(1, c, 5, d, 7, 'B').fill(2, c, 5, d, 7, '=');
  p.many(1, 'h', [2, 4], [6, 6], [29, 4], [25, 6]).many(2, 'h', [2, 5], [29, 5], [4, 5], [27, 5]).ladder(1, 5, 6, '<').ladder(1, 26, 6, '>').ramp(0, 8, 5, '<').ramp(0, 23, 5, '>').ladder(0, 4, 3, 'v').ladder(0, 27, 3, 'v').many(2, '=', [4, 6], [27, 6]).put(2, 3, 6, 'a').put(2, 28, 7, 'N');
  // the bridge
  p.fill(2, 5, 7, 26, 7, '=').fill(2, 18, 7, 19, 7, '.').many(2, 'h', [7, 7], [13, 7], [24, 7], [16, 7]);
  for (const c of [9, 15, 21]) p.fill(0, c, 7, c + 1, 7, 'B').fill(1, c, 7, c + 1, 7, 'B');
  p.ladder(0, 10, 6, 'v', 2).ladder(0, 22, 6, 'v', 2).put(2, 15, 7, 'P').put(2, 12, 7, 'g');
  // what stands along the north side
  p.fill(0, 12, 1, 16, 3, 'B').fill(1, 12, 1, 16, 3, '=').many(1, 'h', [12, 3], [16, 1]).ramp(0, 10, 2, '>').ramp(1, 14, 4, 'v').put(2, 14, 6, '=').many(0, 'p', [14, 5]).put(0, 14, 2, '.').put(0, 14, 3, '.').put(0, 14, 1, 'a').put(1, 13, 1, 'a');
  p.fill(0, 20, 1, 22, 3, 'B').fill(1, 20, 1, 22, 3, '=').fill(1, 21, 1, 22, 2, 'B').fill(2, 21, 1, 22, 2, '=').put(2, 22, 1, 'g').many(1, 'h', [22, 3]).ladder(1, 20, 1, '>').fill(1, 17, 2, 19, 2, '=').ladder(0, 21, 4, '^').put(0, 18, 2, 'p');
  p.fill(1, 6, 3, 9, 3, '=').fill(1, 6, 4, 6, 4, '=').many(0, 'p', [8, 3]).fill(1, 9, 1, 9, 3, '=').fill(1, 10, 1, 11, 1, '=').many(1, 'h', [7, 3]);
  p.many(0, 'c', [12, 5], [18, 5], [29, 2], [2, 2]).many(0, 'o', [7, 7], [24, 2], [17, 6]).many(0, 'h', [11, 5], [19, 5], [25, 2], [13, 6]).many(0, 't', [6, 1], [18, 1], [28, 2]).many(0, 'a', [8, 1], [24, 7], [13, 5]).many(0, 'g', [26, 1]).put(0, 18, 7, 'N');
  return p.twin();
};
export const MAPS: Record<MapId, MapDef> = {
  castle: map({ id: 'castle', name: 'Sandcastle', line: 'Walls to walk, towers to climb, and everybody wants the keep.', theme: 'sand', sky: { top: '#2f8fe8', mid: '#7cc4f7', low: '#e9f6ff', cloud: '#ffffff' }, sun: { dir: [0.5, 0.78, 0.38], color: '#fff1d2', power: 3.1, sky: '#fff3dc', ground: '#f0cf96', fill: 1.35 }, fog: '#d9effd' }, castle(), [['palm', 16, 5, 26, 1.6, 2.6], ['shell', 9, 4, 14, 1.4, 3], ['bucket', 3, 8, 14, 5, 7], ['rock', 9, 18, 40, 2, 5]]),
  roofs: map({ id: 'roofs', name: 'Chimney Row', line: 'Up the ladders, over the planks, down through the skylight.', theme: 'brick', sky: { top: '#5a6fd6', mid: '#f3a6a0', low: '#ffe3b0', cloud: '#fff0dc' }, sun: { dir: [-0.62, 0.55, 0.4], color: '#ffd9a0', power: 3.2, sky: '#ece4ff', ground: '#d9ab96', fill: 1.3 }, fog: '#fbd2b4' }, roofs(), [['house', 26, 4, 10, 1.8, 2.6], ['tower', 18, 26, 60, 2.6, 5]]),
  ruins: map({ id: 'ruins', name: 'Lost Temple', line: 'Three ways up the steps and one straight through underneath.', theme: 'ruin', sky: { top: '#2aa3c4', mid: '#8fdcd8', low: '#eafbe6', cloud: '#ffffff' }, sun: { dir: [0.4, 0.8, -0.45], color: '#fff4cf', power: 3.1, sky: '#f0fbec', ground: '#b4cc8c', fill: 1.3 }, fog: '#cdeee0' }, ruins(), [['tree', 44, 3, 18, 1.5, 2.8], ['palm', 16, 4, 12, 1.6, 2.4], ['peak', 11, 46, 80, 4, 8]]),
  docks: map({ id: 'docks', name: 'Crate Harbour', line: 'Containers to hide behind and a crane to rule them from.', theme: 'dock', sky: { top: '#3a86d8', mid: '#9fd0f2', low: '#f4fbff', cloud: '#ffffff' }, sun: { dir: [-0.45, 0.8, -0.38], color: '#fff6e2', power: 3.1, sky: '#eef5ff', ground: '#bcc6ce', fill: 1.3 }, fog: '#d6eaf6' }, docks(), [['ship', 4, 16, 34, 2.4, 3.6], ['buoy', 14, 5, 30, 1.2, 1.8], ['light', 1, 24, 26, 3, 3]]),
  frost: map({ id: 'frost', name: 'Snowed In', line: 'Four little forts, one tall tower and snowmen in the way.', theme: 'ice', sky: { top: '#3f8fdc', mid: '#a5d8f7', low: '#f3fbff', cloud: '#ffffff' }, sun: { dir: [0.5, 0.62, -0.5], color: '#fff3df', power: 3, sky: '#f1f8ff', ground: '#cfe2f2', fill: 1.3 }, fog: '#e6f4fc' }, frost(), [['fir', 50, 3, 22, 1.5, 3], ['cabin', 5, 9, 15, 1.7, 2.2], ['hill', 13, 40, 74, 5, 10]]),
  moon: map({ id: 'moon', name: 'Big Cheese', line: 'Catwalks over a crater. It really is made of it.', theme: 'moon', sky: { top: '#0d1236', mid: '#232a68', low: '#4a4f9c', cloud: '#ffffff', stars: true }, sun: { dir: [-0.5, 0.75, 0.42], color: '#fffaf0', power: 3.2, sky: '#dfe4ff', ground: '#e3b04c', fill: 1.45 }, fog: '#3a4088' }, moon(), [['lump', 34, 4, 40, 0.8, 4], ['rocket', 3, 10, 20, 2.4, 3.2]]),
  alley: map({ id: 'alley', name: 'Back Alley', line: 'Small, quick and hardly any room to miss.', theme: 'brick', sky: { top: '#141b46', mid: '#3a3f86', low: '#a06a9c', cloud: '#ffffff', stars: true }, sun: { dir: [0.45, 0.8, 0.4], color: '#dfe8ff', power: 2.7, sky: '#cdd6ff', ground: '#c59a94', fill: 1.55 }, fog: '#6e5a94' }, alley(), [['house', 20, 3, 8, 1.9, 2.8], ['tower', 18, 22, 56, 2.6, 5]]),
  bridge: map({ id: 'bridge', name: 'Broken Bridge', line: 'The short way has two holes in it.', theme: 'ruin', sky: { top: '#4a74d8', mid: '#ffc48a', low: '#fff0c4', cloud: '#fff4e2' }, sun: { dir: [-0.7, 0.55, 0.32], color: '#ffe0ac', power: 3.3, sky: '#fff0dc', ground: '#b9b67c', fill: 1.25 }, fog: '#ffe2b4' }, bridge(), [['tree', 50, 3, 20, 1.5, 2.9], ['palm', 12, 4, 12, 1.6, 2.4], ['peak', 12, 44, 80, 4, 9]]),
  cake: map({ id: 'cake', name: 'Layer Cake', line: 'Tunnels below, icing above, and one cherry at the very top.', theme: 'cake', sky: { top: '#4aa3ea', mid: '#ffc9dd', low: '#fff3e2', cloud: '#ffffff' }, sun: { dir: [0.42, 0.74, 0.5], color: '#fff2da', power: 3, sky: '#fff0f4', ground: '#f3c9b0', fill: 1.35 }, fog: '#ffe3ea' }, cake(), [['candle', 7, 5, 16, 1, 1.7], ['donut', 7, 4, 15, 1.6, 3], ['berry', 11, 3, 13, 0.9, 1.9], ['mug', 3, 14, 24, 2.4, 3.6]]),
  farm: map({ id: 'farm', name: 'Henhouse Farm', line: 'Barns, silos and a water tower. Mind the hay.', theme: 'farm', sky: { top: '#2f8fe8', mid: '#8fd0f7', low: '#fff6dc', cloud: '#ffffff' }, sun: { dir: [-0.55, 0.68, 0.45], color: '#ffeec2', power: 3.2, sky: '#f4f9ff', ground: '#c9c477', fill: 1.3 }, fog: '#e3f3e6' }, farm(), [['tree', 26, 4, 18, 1.4, 2.4], ['roll', 13, 4, 16, 1, 1.5], ['barn', 3, 12, 22, 1.6, 2.2], ['mill', 3, 7, 15, 1.4, 1.9], ['hill', 12, 42, 78, 4, 9]]),
};
export const MAP_IDS = Object.keys(MAPS) as MapId[];

/** the triangles of a whole place: what stands on it and the ground under it. kit: piece -> flat triangle corners */
export function triangles(m: MapDef, kit: Record<string, number[]>, fence = true): number[][] {
  const out: number[][] = [...m.solid];
  for (const q of m.puts) {
    const t = kit[q.p];
    if (!t) continue;
    const c = Math.cos(q.yaw) * q.s, s = Math.sin(q.yaw) * q.s;
    for (let i = 0; i < t.length; i += 9) { const o: number[] = []; for (let k = 0; k < 9; k += 3) o.push(q.x + t[i + k] * c + t[i + k + 2] * s, q.y + t[i + k + 1] * q.s, q.z - t[i + k] * s + t[i + k + 2] * c); out.push(o); }
  }
  // nobody leaves over the top of the outer wall (it faces inwards: what touches it is pushed back in)
  const X = m.w / 2 - 0.5, Z = m.d / 2 - 0.5, lo = STOREY - 0.05, hi = 26;
  for (const [x0, z0, x1, z1] of [[-X, -Z, X, -Z], [X, -Z, X, Z], [X, Z, -X, Z], [-X, Z, -X, -Z]]) if (fence) out.push([x0, lo, z0, x1, hi, z1, x0, hi, z0], [x0, lo, z0, x1, lo, z1, x1, hi, z1]);
  const a = m.w / 2, b = m.d / 2; out.push([-a, 0, b, a, 0, b, a, 0, -b], [-a, 0, b, a, 0, -b, -a, 0, -b]);
  return out;
}
