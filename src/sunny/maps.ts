import type { V3 } from './data.ts';
/**
 * The arenas. Each is drawn here, storey by storey, in cells of 2 by 2 (a storey is 3 high), top half only: the bottom half is the
 * same turned right round, so neither side has the better of it. The pieces come from Blender (tools/sunny/blend/arena.py).
 *
 *   .  nothing (on the ground: ground)     =  a floor             B  a wall      h  a low wall     n  a wall to shoot through
 *   p  a post    c  a crate    o  a barrel    t  something pretty   >> << ^ v  a ramp, two cells long, going up that way
 *   1  where a side comes in (its twin is the other side's)   a  ammo   +  a plaster   N  a nest (for the chicks' game)   J  a jelly
 * Above the ground everything but . stands on a floor of its own, unless there is a wall under it.
 */
export interface Put { p: string; x: number; z: number; y: number; yaw: number; s: number }
export type MapId = 'keep' | 'lane' | 'blocks' | 'yard';
export interface Pad { x: number; y: number; z: number; r: number; to: V3; top: number }
export interface MapDef {
  id: MapId; name: string; line: string; room: string; theme: string; w: number; d: number; round: number;
  puts: Put[]; nests: V3[]; tins: V3[]; plasters: V3[]; pads: Pad[]; spawns: [V3[], V3[]];
  sun: { dir: [number, number, number]; color: string; power: number; sky: string; ground: string; fill: number }; fog: string; turn: number;
}
export const CELL = 2, STOREY = 3;
const TURN: Record<string, string> = { '>': '<', '<': '>', '^': 'v', v: '^', 1: '2' };
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** the drawing made into things that stand about */
function arena(theme: string, floors: string[][], often = 0.3, jelly?: V3) {
  const W = floors[0][0].length, H = floors[0].length * 2, G = floors.map((f, k) => {
    f.forEach((r, i) => { if (r.length !== W || f.length * 2 !== H) throw new Error(`${theme}, storey ${k}, row ${i}: ${r.length} cells, not ${W}`); });
    return [...f, ...[...f].reverse().map((r) => [...r].reverse().map((c) => TURN[c] ?? c).join(''))].map((r) => [...r]);
  });
  const puts: Put[] = [], out = { puts, nests: [] as V3[], tins: [] as V3[], plasters: [] as V3[], pads: [] as Pad[], spawns: [[], []] as [V3[], V3[]], w: W * CELL + 0.6, d: H * CELL + 0.6 };
  const X = (c: number) => (c - W / 2 + 0.5) * CELL, Z = (r: number) => (r - H / 2 + 0.5) * CELL, used = new Set<string>();
  G.forEach((g, k) => g.forEach((row, r) => row.forEach((c, i) => {
    const y = k * STOREY, x = X(i), z = Z(r), put = (p: string, yaw = 0, dx = 0, dz = 0) => puts.push({ p: `${theme}_${p}`, x: x + dx, y, z: z + dz, yaw, s: 1 }), q = (Math.floor(hash(i, k, r) * 4) * Math.PI) / 2;
    if (c === '.' ) return;
    if (k && c !== '.' && G[k - 1][r][i] !== 'B') put('slab', ((i + r) % 2) * Math.PI / 2);
    if (c === 'B') put(hash(r, i, k + 3) < often ? 'block2' : 'block', q);
    else if (c === 'h') put('half', q); else if (c === 'n') put('window', q); else if (c === 'p') put('pillar', q);
    else if (c === 'c') put('crate', hash(i, r, 5) * 0.5 - 0.25 + q); else if (c === 'o') put('barrel', q); else if (c === 't') put('deco', q);
    else if (c === 'a') out.tins.push({ x, y, z }); else if (c === '+') out.plasters.push({ x, y, z }); else if (c === 'N') out.nests.push({ x, y, z }); else if (c === '1' || c === '2') out.spawns[+c - 1].push({ x, y, z });
    else if (c === 'J' && jelly) { const s = r < H / 2 ? 1 : -1, to = { x: x + jelly.x * s, y: jelly.y, z: z + jelly.z * s }; put('pad'); out.pads.push({ x, y: y + 0.5, z, r: 0.75, to, top: jelly.y + 2.2 }); }
    else if ('><^v'.includes(c) && !used.has(`${k},${r},${i}`)) {
      const across = c === '>' || c === '<', [r2, i2] = across ? [r, i + 1] : [r + 1, i];
      if (G[k][r2]?.[i2] !== c) throw new Error(`${theme}, storey ${k}, row ${r}, cell ${i}: half a ramp`);
      used.add(`${k},${r2},${i2}`); put('ramp', { '>': 0, '^': Math.PI / 2, '<': Math.PI, v: -Math.PI / 2 }[c]!, across ? 1 : 0, across ? 0 : 1);
    }
  })));
  return out;
}
const map = (o: Omit<MapDef, 'puts' | 'nests' | 'tins' | 'plasters' | 'pads' | 'spawns' | 'w' | 'd' | 'turn'>, a: ReturnType<typeof arena>): MapDef => ({ ...o, turn: 0, ...a });

/** a keep of three storeys in the middle, balconies along two walls, a bridge from each */
const keep = map({
  id: 'keep', name: 'Cardboard Keep', line: 'Three storeys of boxes. Hold the top, or come up from under it.', room: 'attic', theme: 'card', round: 0.4,
  sun: { dir: [0.45, 0.82, 0.4], color: '#ffedd6', power: 2.9, sky: '#eaf1fb', ground: '#c9a98c', fill: 1 }, fog: '#c7a48a',
}, arena('card', [[
  'BBBBBBBBBBBBBBBBBBBBBB',
  'B...>>p..+.....p...a.B',
  'B1....c.p.....p..o..tB',
  'B.1.h.......h.....BB.B',
  'B......o........h..B.B',
  'BBnB..h...........BnBB',
  'B..B..B.Bn..nB.h..B..B',
  'B+...^..n....n.....1.B',
  'B1.h.^....<<..B..c.1.B',
], [
  '......................',
  '......=a===h=====.....',
  '......h==h===h==h.....',
  '..........==..........',
  '..........==..........',
  '.====.....==..........',
  '.h===...h=..=h....===.',
  '.===....h>>==h....===.',
  '.==h....==..==....h=N.',
], [
  '......................',
  '......................',
  '......................',
  '......................',
  '......................',
  '......................',
  '...........==h........',
  '...........=+=........',
  '......................',
]], 0.22));

/** two houses a side with a street between, a cake to climb in the middle, wafers from roof to roof */
const lane = map({
  id: 'lane', name: 'Gingerbread Lane', line: 'Houses to clear, roofs to cross, jelly to bounce on.', room: 'kitchen', theme: 'candy', round: 2.4,
  sun: { dir: [-0.5, 0.78, 0.42], color: '#fff2dc', power: 2.8, sky: '#fff4f0', ground: '#e0bfae', fill: 1 }, fog: '#f2dcc6',
}, arena('candy', [[
  'BBBBBBBBBBBBBBBBBBBBBBBB',
  'B1..t......a.......t..1B',
  'B1.BnB.nB....+.BnBBnB..B',
  'B.1B....B..cc..n....B..B',
  'B..n.>>........B.<<.n.JB',
  'B..B..B.B..h...B.B..B..B',
  'B.o......h....o.....c..B',
  'B..h.J..>>BBBB....h..1.B',
], [
  '........................',
  '........................',
  '...hhnhhh......hhnhhh...',
  '...n===============an...',
  '...h=..==......==..=h...',
  '...hh=hhh......hhh=hh...',
  '........................',
  '..........=hN=..........',
]], 0.4, { x: 0, y: 3, z: -4 }));

/** a square walk one storey up round a sunken court, with a tower in the middle and one at each of two corners */
const blocks = map({
  id: 'blocks', name: 'Blockhouse', line: 'A walk all the way round, a court below, a tower in the middle.', room: 'attic', theme: 'toy', round: 1.2,
  sun: { dir: [-0.4, 0.84, 0.38], color: '#fff3e2', power: 2.8, sky: '#edf3ff', ground: '#c7b3a4', fill: 1.05 }, fog: '#cdb09c',
}, arena('toy', [[
  'BBBBBBBBBBBBBBBBBBBB',
  'B1.1...h....o...+..B',
  'B.1.......c......t.B',
  'B1....h.......h....B',
  'B.>>B..nB..Bn..B...B',
  'B...n..........n.o.B',
  'B.h.B..h....^..B...B',
  'B...n.......^..n..hB',
  'B.o......o......h..B',
  'B+....a..BB........B',
], [
  '....................',
  '....................',
  '....................',
  '....................',
  '....==h=>>==h==h....',
  '....============....',
  '....=h........==....',
  '....h=........==....',
  '....=a........=h....',
  '....=====N....==....',
], [
  '....................',
  '....................',
  '....................',
  '..........h==h......',
  '..........==+h......',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
]], 0.45));

/** long and narrow: a catwalk down each side, a deck in the middle, and a high perch over it all */
const yard = map({
  id: 'yard', name: 'Potting Yard', line: 'Long lanes for a steady hand, a catwalk for a quick one.', room: 'shed', theme: 'yard', round: 0.4,
  sun: { dir: [0.62, 0.6, 0.45], color: '#ffe0b4', power: 3.1, sky: '#fff3e0', ground: '#b7b48e', fill: 1 }, fog: '#e9c896',
}, arena('yard', [[
  'BBBBBBBBBBBBBBBBBBBBBBBB',
  'B...BB..o......>>BBB..1B',
  'B.1.BB.....h.....BBB.1.B',
  'B..1.p...p...p.+..n...1B',
  'BB^..nBBn....B......o.BB',
  'B.^..B......tB..h.B...aB',
  'B+......>>BBBB.........B',
], [
  '........................',
  '....=h...........=a=....',
  '....=N...........===....',
  '.h======>>h===========..',
  '............=...........',
  '............=...........',
  '..........h==h..........',
], [
  '........................',
  '........................',
  '........................',
  '..........==h...........',
  '..........==............',
  '..........==............',
  '..........h+hh..........',
]], 0.72));
export const MAPS: Record<MapId, MapDef> = { keep, lane, blocks, yard };
export const MAP_IDS = Object.keys(MAPS) as MapId[];

/** the triangles of a whole place: what stands on it and the ground under it. kit: piece -> flat triangle corners */
export function triangles(m: MapDef, kit: Record<string, number[]>): number[][] {
  const out: number[][] = [];
  for (const q of m.puts) {
    const t = kit[q.p];
    if (!t) continue;
    const c = Math.cos(q.yaw) * q.s, s = Math.sin(q.yaw) * q.s;
    for (let i = 0; i < t.length; i += 9) { const o: number[] = []; for (let k = 0; k < 9; k += 3) o.push(q.x + t[i + k] * c + t[i + k + 2] * s, q.y + t[i + k + 1] * q.s, q.z - t[i + k] * s + t[i + k + 2] * c); out.push(o); }
  }
  // nobody leaves over the top of the outer wall
  const X = m.w / 2 - 0.3, Z = m.d / 2 - 0.3, lo = STOREY - 0.05, hi = 16;
  for (const [x0, z0, x1, z1] of [[-X, -Z, X, -Z], [X, -Z, X, Z], [X, Z, -X, Z], [-X, Z, -X, -Z]]) out.push([x0, lo, z0, x0, hi, z0, x1, hi, z1], [x0, lo, z0, x1, hi, z1, x1, lo, z1]);
  const o = outline(m), n = o.length;
  for (let i = 0; i < n; i++) { const a = o[i], b = o[(i + 1) % n]; out.push([0, 0, 0, b[0], 0, b[1], a[0], 0, a[1]]); }
  return out;
}
/** the edge of the table, going round so that it faces up */
export function outline(m: MapDef): [number, number][] {
  const w = m.w / 2 + 1.2, d = m.d / 2 + 1.2, r = Math.max(m.round, 0.01), o: [number, number][] = [], n = 6;
  for (const [cx, cz, a0] of [[w - r, d - r, 0], [-w + r, d - r, 1], [-w + r, -d + r, 2], [w - r, -d + r, 3]]) for (let i = 0; i <= n; i++) { const a = ((a0 + i / n) * Math.PI) / 2; o.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return o;
}
