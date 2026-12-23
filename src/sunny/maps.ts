import type { V3 } from './data.ts';
/**
 * The arenas: forts of solid blocks that float in the sky. A block is a cube of 2; every place is drawn from above as so many blocks high
 * (a digit a cell), then tunnels are cut through it, bridges laid over it (which make arches of themselves), and stairs, ladders and things
 * to hide behind put on it. One half is laid out; the other is the same turned right round, so neither side has the better of it.
 * Walls and floors are worked out here and wear painted pictures (tools/sunny/paint.py); crates, banners, lanterns and ladders are
 * models from Blender (tools/sunny/blend/arena.py).
 */
export interface Put { p: string; x: number; z: number; y: number; yaw: number; s: number }
export type MapId = 'castle' | 'roofs' | 'ruins' | 'docks' | 'frost' | 'moon' | 'alley' | 'bridge' | 'cake' | 'farm';
/** x and z: the middle of the cell it stands in; dx and dz: towards what it leans on */
export interface Ladder { x: number; z: number; dx: number; dz: number; y0: number; y1: number }
export const WALL = 0, FLOOR = 1, YARD = 2, BOX = 3;
/** a flat piece of wall or floor: four corners, seen from the front lower left, lower right, upper right, upper left; which way it faces (and its far edge, when it is part of something round) */
export interface Face { m: number; p: number[]; n: [number, number, number]; n2?: [number, number, number]; /** and how far along the wall it begins */ u?: number; /** how many bits across and up, for the light */ a: number; b: number; c: [number, number, number] }
export interface MapDef {
  id: MapId; name: string; line: string; theme: string; w: number; d: number; sky: string;
  /** within a solid block, where nobody can be */ inside: (x: number, y: number, z: number) => boolean; puts: Put[]; faces: Face[]; solid: number[][]; ladders: Ladder[]; /** every flight: the middle of its cell, which way is up, and where it starts */ stairs: { x: number; z: number; dx: number; dz: number; y0: number }[]; lamps: V3[]; nests: V3[]; tins: V3[]; hots: V3[]; pan: V3;
  sun: { dir: [number, number, number]; color: string; power: number; sky: string; ground: string; fill: number }; fog: string;
}
export const CELL = 2, STOREY = 2;
const TURN: Record<string, string> = { '>': '<', '<': '>', '^': 'v', v: '^' }, WAY: Record<string, [number, number]> = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
const hash = (a: number, b: number, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
/** solid: a block; one with its free corners rounded off (a little, or all the way); a shipping container */
const hard = (c: string | undefined) => c !== undefined && 'BDO1234'.includes(c);
const TINT: Record<string, [number, number, number]> = { 1: [0.86, 0.3, 0.22], 2: [0.26, 0.52, 0.8], 3: [0.93, 0.68, 0.2], 4: [0.3, 0.62, 0.45] };
type Up = { k: number; c: number; r: number; way: string; n: number };
class Fort {
  readonly rows: string[]; readonly W: number; readonly D: number; readonly g: string[][][]; readonly up: Up[] = []; private readonly plain = new Set<string>(); /** what does not fit where it was put: tools/sunny/nav.mjs stops at any */ readonly bad: string[] = []; trim = 0.42;
  constructor(rows: string[], K = 7) {
    this.rows = rows;
    this.W = rows[0].length; this.D = rows.length * 2;
    rows.forEach((q, r) => { if (q.length !== this.W) this.bad.push(`row ${r} is ${q.length} long, not ${this.W}`); });
    this.g = Array.from({ length: K }, (_, k) => Array.from({ length: this.D }, (_, r) => Array.from({ length: this.W }, (_, c) => { const h = this.h(c, r); return h < 0 ? (k ? '.' : ' ') : k < h ? 'B' : '.'; })));
  }
  /** how many blocks high it was drawn; -1: nothing there at all */
  h(c: number, r: number) { const q = this.rows[r]?.[c]; return q === undefined || q === ' ' ? -1 : +q; }
  /** the lowest place to stand that is open to the sky */
  top(c: number, r: number) { let k = this.g.length - 1; while (k > 0 && !hard(this.g[k - 1][r][c])) k--; return k; }
  private each(c0: number, r0: number, c1: number, r1: number, f: (c: number, r: number) => void) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) f(c, r); return this; }
  /** a way through, at storey k */
  cut(k: number, c0: number, r0: number, c1 = c0, r1 = r0) { return this.each(c0, r0, c1, r1, (c, r) => { this.g[k][r][c] = '.'; }); }
  /** blocks at storey k, whatever is under them */
  lay(k: number, c0: number, r0: number, c1 = c0, r1 = r0, ch = 'B') { return this.each(c0, r0, c1, r1, (c, r) => { this.g[k][r][c] = ch; this.plain.add(`${c},${r}`); }); }
  readonly tall = new Set<string>();
  /** one block of what is there goes on up, to n high: something to steer by, with banners on it */
  tower(n: number, ...l: [number, number][]) { for (const [c, r] of l) { for (let k = this.top(c, r); k < n; k++) this.g[k][r][c] = 'B'; this.g[n][r][c] = 'm'; this.tall.add(`${c},${r}`); this.plain.add(`${c},${r}`); } return this; }
  /** the free corners of these are rounded, from the ground up */
  round(ch: 'D' | 'O', ...l: [number, number][]) { for (const [c, r] of l) for (const f of this.g) if (f[r][c] === 'B') f[r][c] = ch; return this; }
  /** stairs: they stand in the lower cell, and go up that way by a block */
  stair(way: string, ...l: [number, number, number?][]) {
    for (const [c, r, at] of l) { const [x, z] = WAY[way], k = at ?? this.top(c, r), t = hard(this.g[k][r + z]?.[c + x]) ? (hard(this.g[k + 1]?.[r + z]?.[c + x]) ? 'run into a wall' : hard(this.g[k + 1]?.[r]?.[c]) ? 'have a roof on them' : hard(this.g[k][r - z]?.[c - x]) ? 'start at a wall' : hard(this.g[k][r][c]) ? 'are inside a block' : '') : 'lead nowhere'; if (t) { this.bad.push(`stairs ${way} at ${c}, ${r}, storey ${k}, ${t}`); continue; } this.g[k][r][c] = way; this.plain.add(`${c},${r}`).add(`${c + x},${r + z}`).add(`${c - x},${r - z}`); }
    return this;
  }
  /** from storey k (or the top) up to whatever is beside it that way; a shaft is cut where there is something above */
  ladder(way: string, ...l: [number, number, number?][]) {
    for (const [c, r, at] of l) { const [x, z] = WAY[way], k = at ?? this.top(c, r); let n = 0; while (hard(this.g[k + n]?.[r + z]?.[c + x])) n++; if (!n) { this.bad.push(`ladder ${way} at ${c}, ${r}, storey ${k}, leans on nothing`); continue; } for (let i = 0; i <= n; i++) if (this.g[k + i]) this.g[k + i][r][c] = '.'; this.up.push({ k, c, r, way, n }); this.plain.add(`${c},${r}`).add(`${c + x},${r + z}`); }
    return this;
  }
  /** something on top of what is there, or at storey k */
  on(ch: string, ...l: [number, number, number?][]) { for (const [c, r, at] of l) { const k = at ?? this.top(c, r); const t = this.g[k][r][c]; if ((t !== '.' && t !== 'm') || this.up.some((u) => u.c === c && u.r === r) || (k && !hard(this.g[k - 1][r][c]))) { this.bad.push(`${ch} at ${c}, ${r}, storey ${k}: ${t === '.' ? 'a ladder or nothing under it' : `a ${t}`}`); continue; } this.g[k][r][c] = ch; this.plain.add(`${c},${r}`); } return this; }
  /** small cubes along the edges up high, where there is room to go round them */
  private edges() {
    const { W, D } = this; for (let r = 0; r < D / 2; r++) for (let c = 0; c < W; c++) {
      const k = this.top(c, r); if (k < 2 || this.plain.has(`${c},${r}`) || this.g[k][r][c] !== '.' || (c + r) % 2 || hash(c, r, k) > this.trim) continue;
      const at = (x: number, z: number) => { const R = r + z, C = c + x; return C < 0 || C >= W || R < 0 || R >= D ? -9 : R >= D / 2 ? this.top(W - 1 - C, D - 1 - R) : this.top(C, R); }, n = [[1, 0], [-1, 0], [0, 1], [0, -1]], low = n.filter(([x, z]) => at(x, z) <= k - 1).length, same = n.filter(([x, z]) => at(x, z) === k).length;
      const go = ([x, z]: number[]) => { let R = r + z, C = c + x; if (C < 0 || C >= W || R < 0 || R >= D) return false; if (R >= D / 2) { R = D - 1 - R; C = W - 1 - C; } return this.top(C, R) === k && '.agNP<>^v'.includes(this.g[k][R][C]); }, [e, w, s, o] = n.map(go); if ((e && w && !s && !o) || (s && o && !e && !w)) continue;
      if (low && same >= 2 && !(low === 2 && same === 2 && at(1, 0) === at(-1, 0))) this.g[k][r][c] = 'm';
    }
  }
  /** the lower half: the upper one turned round */
  twin() { this.edges(); const { W, D } = this; for (const t of [...this.tall]) { const [c, r] = t.split(',').map(Number); this.tall.add(`${W - 1 - c},${D - 1 - r}`); } for (const f of this.g) for (let r = D / 2; r < D; r++) for (let c = 0; c < W; c++) { const q = f[D - 1 - r][W - 1 - c]; f[r][c] = TURN[q] ?? q; } for (const u of [...this.up]) this.up.push({ ...u, c: W - 1 - u.c, r: D - 1 - u.r, way: TURN[u.way] }); this.feet(); return this; }
  /** there has to be room to stand at the foot of every flight, or another flight that comes up to it */
  private feet() { this.g.forEach((f, k) => { for (let r = 0; r < this.D / 2; r++) for (let c = 0; c < this.W; c++) { const w = WAY[f[r][c]]; if (!w) continue; const [x, z] = [c - w[0], r - w[1]], q = f[z]?.[x] ?? ' ', u = this.g[k - 1]?.[z]?.[x]; if ('BDO1234 hco'.includes(q) || WAY[q] || (k && !hard(u) && u !== f[r][c])) this.bad.push(`stairs ${f[r][c]} at ${c}, ${r}, storey ${k}, start in the air`); const e = this.g[k + 1]?.[r + w[1]]?.[c + w[0]] ?? '.'; if (e !== f[r][c] && !'.agNP'.includes(e)) this.bad.push(`stairs ${f[r][c]} at ${c}, ${r}, storey ${k}, end against a ${e}`); } }); }
}
function build(theme: string, p: Fort) {
  const { W, D, g: G } = p, puts: Put[] = [], faces: Face[] = [], solid: number[][] = [], o = { puts, faces, solid, ladders: [] as Ladder[], stairs: [] as MapDef['stairs'], lamps: [] as V3[], nests: [] as V3[], tins: [] as V3[], hots: [] as V3[], pan: { x: 0, y: 0, z: 0 }, w: W * CELL, d: D * CELL, inside: (x: number, y: number, z: number) => { const c = G[Math.floor((y + 0.1) / STOREY)]?.[Math.floor(z / CELL + D / 2)]?.[Math.floor(x / CELL + W / 2)]; return !!c && hard(c); } };
  const X = (c: number) => (c - W / 2 + 0.5) * CELL, Z = (r: number) => (r - D / 2 + 0.5) * CELL, at = (k: number, r: number, c: number) => G[k]?.[r]?.[c], ONE: [number, number, number] = [1, 1, 1], S = STOREY;
  type N = [number, number, number];
  const bump = (q: number[]) => solid.push([...q.slice(0, 9)], [...q.slice(0, 3), ...q.slice(6, 12)]);
  const quad = (m: number, q: number[], n: N, a: number, b: number, c: N = ONE, hit = true, n2?: N) => { faces.push({ m, p: q, n, n2, a, b, c }); if (hit) bump(q); };
  /** an upright one, along the ground from a to b (left to right as one looks at it) */
  const up = (m: number, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, c: N = ONE, hit = true, a = 0, n?: N, n2?: N) => { const l = Math.hypot(bx - ax, bz - az) || 1; quad(m, [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az], n ?? [-(bz - az) / l, 0, (bx - ax) / l], a || Math.max(1, Math.round(l * 2)), Math.max(1, Math.round((y1 - y0) * 2)), c, hit, n2); };
  const flat = (m: number, x0: number, z0: number, x1: number, z1: number, y: number, c: N = ONE, hit = true, down = false) => quad(m, down ? [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1] : [x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0], [0, down ? -1 : 1, 0], Math.max(1, Math.round((x1 - x0) * 2)), Math.max(1, Math.round((z1 - z0) * 2)), c, hit);
  /** a box with a wall's sides and a floor's top */
  const box = (m: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: N = ONE, hit = true, top = FLOOR) => { up(m, x0, z1, x1, z1, y0, y1, c, hit); up(m, x1, z1, x1, z0, y0, y1, c, hit); up(m, x1, z0, x0, z0, y0, y1, c, hit); up(m, x0, z0, x0, z1, y0, y1, c, hit); flat(top, x0, z0, x1, z1, y1, c, hit); };
  const DIRS: [number, number, number][] = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
  /** how far each corner of a block is rounded: when there is nothing on either side of it (stairs neither), nor across it */
  const cuts = (k: number, r: number, i: number) => { const c = at(k, r, i), R = c === 'D' ? 1 : c === 'O' ? 2 : 0; return [0, 1, 2, 3].map((j) => { const a = DIRS[j], b = DIRS[(j + 1) % 4]; const no = (c2: string | undefined) => !hard(c2) && !WAY[c2 ?? '']; return R && no(at(k, r + a[1], i + a[0])) && no(at(k, r + b[1], i + b[0])) && !hard(at(k, r + a[1] + b[1], i + a[0] + b[0])) ? R : 0; }); };
  const hue = theme === 'dock' ? 1 : 0;
  G.forEach((f, k) => f.forEach((row, r) => row.forEach((c, i) => {
    const y = k * S, x = X(i), z = Z(r), below = at(k - 1, r, i), above = at(k + 1, r, i), put = (n: string, yaw = 0, dx = 0, dz = 0, dy = 0) => puts.push({ p: `${theme}_${n}`, x: x + dx, y: y + dy, z: z + dz, yaw, s: 1 }), q = (Math.floor(hash(i, k, r) * 4) * Math.PI) / 2;
    if (hard(c)) {
      const m = '1234'.includes(c) ? BOX : WALL, t = m === BOX ? TINT[c] : ONE, free = DIRS.map(([sx, sz]) => { const n = at(k, r + sz, i + sx); return !hard(n); }), R = c === 'D' ? 1 : c === 'O' ? 2 : 0;
      const cut = cuts(k, r, i), lid = !hard(above), lip = lid && m === WALL ? 0.13 : 0;
      DIRS.forEach(([sx, sz, yaw], j) => {
        if (!free[j]) return; const l = cut[(j + 3) % 4], s = cut[j], out = at(k, r + sz, i + sx) === undefined;
        // (from its foot, left to right as one looks at it: the left end is towards the side before this one)
        const px = sz, pz = -sx, ax = x + sx - px * (1 - l), az = z + sz - pz * (1 - l), bx = x + sx + px * (1 - s), bz = z + sz + pz * (1 - s);
        const flight = WAY[at(k, r + sz, i + sx) ?? ''], joins = !!flight && flight[0] === -sx && flight[1] === -sz; // (stairs that end here are its edge)
        if (l + s < 2) {
          up(m, ax, az, bx, bz, y, y + S - (joins ? 0 : lip), t); if (lip && !joins) { const e = 0.05, el = l || !free[(j + 3) % 4] ? 0 : e, es = s || !free[(j + 1) % 4] ? 0 : e, h = y + S - lip, [lx, lz, rx, rz] = [ax - px * el, az - pz * el, bx + px * es, bz + pz * es]; // (round a square corner the two of them meet)
            up(FLOOR, lx + sx * e, lz + sz * e, rx + sx * e, rz + sz * e, h, y + S, [0.92, 0.92, 0.92], false); bump([ax, h, az, bx, h, bz, bx, y + S, bz, ax, y + S, az]);
            quad(FLOOR, [ax + sx * e, y + S, az + sz * e, rx + sx * e, y + S, rz + sz * e, rx, y + S, rz, ax, y + S, az], [0, 1, 0], 4, 1, ONE, false); faces[faces.length - 1].u = 0.03; quad(FLOOR, [ax, h, az, rx, h, rz, rx + sx * e, h, rz + sz * e, ax + sx * e, h, az + sz * e], [0, -1, 0], 2, 1, [0.6, 0.6, 0.6], false); }
          // banners near the top of what is high, lanterns where people walk
          if (m === WALL && !out && !l && !s) { const n = hash(i * 3 + sx, k * 5 + 1, r * 3 + sz), foot = hard(at(k - 1, r + sz, i + sx)) || !k, open = !hard(at(k + 1, r + sz, i + sx)), stair = WAY[at(k, r + sz, i + sx) ?? ''] || p.up.some((u) => u.c === i + sx && u.r === r + sz); if (!stair && open && lid && k && (n < 0.1 || p.tall.has(`${i},${r}`))) put(r < D / 2 ? 'flagA' : 'flagB', yaw); else if (!stair && foot && at(k, r + sz, i + sx) === '.' && n > (open ? 0.92 : 0.8)) { put('lamp', yaw); o.lamps.push({ x: x + sx * 1.3, y: y + 1.35, z: z + sz * 1.3 }); } }
        }
        if (s) { // round the corner to the next side
          const [ux, uz] = DIRS[(j + 1) % 4], ox = x + sx * (1 - s) + ux * (1 - s), oz = z + sz * (1 - s) + uz * (1 - s), n = s > 1 ? 6 : 4, e = (a: number): N => [sx * Math.cos(a) + ux * Math.sin(a), 0, sz * Math.cos(a) + uz * Math.sin(a)];
          for (let v = 0; v < n; v++) { const a = e(((v / n) * Math.PI) / 2), b = e((((v + 1) / n) * Math.PI) / 2), P = (d: N, w = 0): [number, number] => [ox + d[0] * (s + w), oz + d[2] * (s + w)]; const u0 = ((ox + sx * s) * sz - (oz + sz * s) * sx + ((v / n) * Math.PI * s) / 2) / 8; up(m, ...P(a), ...P(b), y, y + S - lip, t, true, 1, a, b); faces[faces.length - 1].u = u0; if (lip) { up(FLOOR, ...P(a, 0.05), ...P(b, 0.05), y + S - lip, y + S, [0.92, 0.92, 0.92], false, 1, a, b); faces[faces.length - 1].u = u0; const [q0, q1] = [P(a), P(b)], [w0, w1] = [P(a, 0.05), P(b, 0.05)]; bump([q0[0], y + S - lip, q0[1], q1[0], y + S - lip, q1[1], q1[0], y + S, q1[1], q0[0], y + S, q0[1]]); quad(FLOOR, [w0[0], y + S, w0[1], w1[0], y + S, w1[1], ox, y + S, oz, ox, y + S, oz], [0, 1, 0], 2, 3, ONE); quad(FLOOR, [q0[0], y + S - lip, q0[1], q1[0], y + S - lip, q1[1], w1[0], y + S - lip, w1[1], w0[0], y + S - lip, w0[1]], [0, -1, 0], 1, 1, [0.6, 0.6, 0.6], false); } else if (lid) quad(m, [...P(a), 0, ...P(b), 0, ox, oz, 0, ox, oz, 0].reduce((l2: number[], _v, w, src) => (w % 3 === 0 ? [...l2, src[w], y + S, src[w + 1]] : l2), []), [0, 1, 0], 1, 2, t); }
        }
      });
      if (lid) {
        const top = m === BOX ? BOX : FLOOR;
        if (!cut.some(Boolean)) flat(top, x - 1, z - 1, x + 1, z + 1, y + S, t);
        else if (R === 1) for (const [ex, ez] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const j = cut.findIndex((v, w) => v && DIRS[w][0] + DIRS[(w + 1) % 4][0] === (ex ? -1 : 1) && DIRS[w][1] + DIRS[(w + 1) % 4][1] === (ez ? -1 : 1)); if (j < 0) flat(top, x + ex, z + ez, x + ex + 1, z + ez + 1, y + S, t); }
      }
      // where only the block above is rounded there is a bit of floor beside it, and where only this one is, the other hangs over
      if (hard(above)) { const up2 = cuts(k + 1, r, i); for (let j = 0; j < 4; j++) if (!up2[j] !== !cut[j]) { const w = Math.max(up2[j], cut[j]), dx = DIRS[j][0] + DIRS[(j + 1) % 4][0], dz = DIRS[j][1] + DIRS[(j + 1) % 4][1], [x0, x1] = dx > 0 ? [x + 1 - w, x + 1] : [x - 1, x - 1 + w], [z0, z1] = dz > 0 ? [z + 1 - w, z + 1] : [z - 1, z - 1 + w]; flat(up2[j] ? FLOOR : WALL, x0, z0, x1, z1, y + S, up2[j] ? ONE : [0.8, 0.8, 0.8], true, !up2[j]); } }
      // (over a passage a rounded corner leaves its bit of floor)
      if (k && !hard(below)) cut.forEach((w, j) => { if (!w) return; const dx = DIRS[j][0] + DIRS[(j + 1) % 4][0], dz = DIRS[j][1] + DIRS[(j + 1) % 4][1], [x0, x1] = dx > 0 ? [x + 1 - w, x + 1] : [x - 1, x - 1 + w], [z0, z1] = dz > 0 ? [z + 1 - w, z + 1] : [z - 1, z - 1 + w]; flat(FLOOR, x0, z0, x1, z1, y - 0.004); });
      if (!k && R) flat(YARD, x - 1, z - 1, x + 1, z + 1, 0);
      if (k && !hard(below)) {
        flat(m === BOX ? BOX : WALL, x - 1, z - 1, x + 1, z + 1, y - (cut.some(Boolean) ? 0.008 : 0), m === BOX ? t : [0.8, 0.8, 0.8], true, true);
        // the way in under it is an arch: where it comes out into the open, against whatever it rests on
        if (m === WALL) for (const [sx, sz] of DIRS) { const n = at(k - 1, r + sz, i + sx), over = at(k, r + sz, i + sx); if (hard(n) || (hard(over) && over !== undefined)) continue; for (const w of [-1, 1]) { const tx = sz * w, tz = -sx * w; const j = [0, 1, 2, 3].find((q) => DIRS[q][0] + DIRS[(q + 1) % 4][0] === sx - tx && DIRS[q][1] + DIRS[(q + 1) % 4][1] === sz - tz)!; if (hard(at(k - 1, r + tz, i + tx)) && !cuts(k - 1, r + tz, i + tx)[j] && !WAY[below ?? '']) arch(x, y - S, z, sx, sz, tx, tz); } }
      }
      if (!k) for (const [sx, sz] of DIRS) skirt(i, r, x, z, sx, sz);
      return;
    }
    if (!k && c !== ' ') { flat(hard(above) ? FLOOR : YARD, x - 1, z - 1, x + 1, z + 1, 0); for (const [sx, sz] of DIRS) skirt(i, r, x, z, sx, sz); }
    if (c === '.' || c === ' ') return;
    if (k && !hard(below)) { p.bad.push(`${c} at ${i}, ${r}, storey ${k}, stands on nothing`); return; }
    if (c === 'h') box(WALL, x - 1, y, z - 1, x + 1, y + 0.84, z + 1);
    else if (c === 'm') { const a = 0.5 + hash(i, r, 5) * 0.05, h = 0.8 + hash(r, i, 6) * 0.08; box(hue ? WALL : FLOOR, x - a, y, z - a, x + a, y + h, z + a, [1.12, 1.12, 1.12]); }
    else if (c === 'c') put('crate', q); else if (c === 'o') put('barrel', q); else if (c === 't') put('deco', hash(i, r, 4) * 6.28); else if (c === 'k') put('rock', hash(i, r, 4) * 6.28);
    else if (c === 'a') o.tins.push({ x, y, z }); else if (c === 'g') o.hots.push({ x, y, z }); else if (c === 'N') o.nests.push({ x, y, z }); else if (c === 'P') o.pan = { x, y, z };
    else if (WAY[c]) {
      // five broad steps; one bumps into a smooth slope
      o.stairs.push({ x, z, dx: WAY[c][0], dz: WAY[c][1], y0: y });
      const [dx, dz] = WAY[c], n = 5, L = (a: number, b: number): [number, number] => [x + dx * a - dz * b, z + dz * a + dx * b];
      for (let v = 0; v < n; v++) {
        const a = -1 + (2 * v) / n, h0 = y + (S * v) / n, h1 = y + (S * (v + 1)) / n, e = 0.05, [ax, az] = L(a, 1), [bx, bz] = L(a, -1), [cx, cz] = L(a + 2 / n, -1), [ex, ez] = L(a + 2 / n, 1), [fx, fz] = L(a - e, 1), [gx, gz] = L(a - e, -1), [hx, hz] = L(1, 1), [jx, jz] = L(1, -1);
        up(WALL, bx, bz, ax, az, h0 - (v ? 0.01 : 0), h1 - 0.09, [0.9, 0.9, 0.9], false, 4); up(FLOOR, gx, gz, fx, fz, h1 - 0.09, h1 - 0.004, [1.1, 1.1, 1.1], false, 4); quad(FLOOR, [bx, h1 - 0.09, bz, ax, h1 - 0.09, az, fx, h1 - 0.09, fz, gx, h1 - 0.09, gz], [0, -1, 0], 4, 1, [0.6, 0.6, 0.6], false); quad(FLOOR, [gx, h1 - 0.004, gz, fx, h1 - 0.004, fz, ex, h1 - 0.004, ez, cx, h1 - 0.004, cz], [0, 1, 0], 4, 1, [1.12, 1.12, 1.12], false);
        for (const [q0, q1, nb] of [[[ax, az], [hx, hz], 1], [[jx, jz], [bx, bz], -1]] as [number[], number[], number][]) if (!hard(at(k, r + dx * nb, i - dz * nb))) { up(WALL, q0[0], q0[1], q1[0], q1[1], h0, h1, ONE, false, 2); const [u, w] = nb > 0 ? [[fx, fz], [ax, az]] : [[bx, bz], [gx, gz]]; up(FLOOR, u[0], u[1], w[0], w[1], h1 - 0.09, h1 - 0.004, [1.05, 1.05, 1.05], false, 1); }
      }
      const [ax, az] = L(-1, 1), [bx, bz] = L(-1, -1), [cx, cz] = L(1, -1), [ex, ez] = L(1, 1); solid.push([bx, y, bz, ax, y, az, ex, y + S, ez], [bx, y, bz, ex, y + S, ez, cx, y + S, cz], [ax, y, az, ex, y, ez, ex, y + S, ez], [cx, y, cz, bx, y, bz, cx, y + S, cz]); if (!hard(at(k, r + dz, i + dx))) bump([ex, y, ez, cx, y, cz, cx, y + S, cz, ex, y + S, ez]);
    }
  })));
  /** down the outside, into nothing */
  function skirt(i: number, r: number, x: number, z: number, sx: number, sz: number) { const n = at(0, r + sz, i + sx); if (n !== undefined && n !== ' ') return; const px = sz, pz = -sx; for (let v = 1; v < 5; v++) up(WALL, x + sx - px, z + sz - pz, x + sx + px, z + sz + pz, -v * S, (1 - v) * S, [1.1 - v * 0.14, 1.1 - v * 0.13, 1.12 - v * 0.11], v === 1, 1); }
  /** half an arch: from the side at t, over to the middle, half a unit thick, with a ring of stones of its own */
  function arch(x: number, y: number, z: number, sx: number, sz: number, tx: number, tz: number) {
    const n = 6, T = 0.7, W = 0.2, P = (a: number, d: number): [number, number] => [x + tx * a + sx * d, z + tz * a + sz * d], flip = sz * tx - sx * tz > 0, at = (a: number, r: number): [number, number] => [Math.cos(a) * r, 1 + Math.sin(a) * (r - 0.02)];
    const face = (q: [number, number][], d: number, m: number, c: N, hit = false, away = false) => { const w = q.map(([a, h]) => { const e = P(a, d); return [e[0], y + h, e[1]]; }), l = flip !== away ? w : [w[1], w[0], w[3], w[2]]; quad(m, l.flat(), away ? [-sx, 0, -sz] : [sx, 0, sz], 1, 1, c, hit); };
    const under = ([u0, h0]: [number, number], [u1, h1]: [number, number], nn: N, c: N) => { const A = P(u0, 1.06), B = P(u1, 1.06), A2 = P(u0, 1 - T), B2 = P(u1, 1 - T), l = [[A[0], y + h0, A[1]], [B[0], y + h1, B[1]], [B2[0], y + h1, B2[1]], [A2[0], y + h0, A2[1]]]; quad(FLOOR, (flip ? l : [l[1], l[0], l[3], l[2]]).flat(), nn, 1, 1, c, true); };
    under([1, 1], [1 - W, 1], [0, -1, 0], [0.62, 0.62, 0.62]); face([[1 - W, 1], [1, 1], [1, 2], [1 - W, 2]], 1 - T, WALL, [0.8, 0.8, 0.8], true, true);
    { const [A, B] = [P(0, 1 - T), P(0, 1.045)], h = 2 - W - 0.02, l = [[A[0], y + h, A[1]], [B[0], y + h, B[1]], [B[0], y + 2, B[1]], [A[0], y + 2, A[1]]]; quad(FLOOR, (flip ? l : [l[1], l[0], l[3], l[2]]).flat(), [-tx, 0, -tz], 1, 1, [0.8, 0.8, 0.8], false); } // (its end, where there is no other half to meet)
    for (let v = 0; v < n; v++) {
      const g = Math.PI / 2 / n, a0 = v * g, a1 = a0 + g, e = 0.022, c = 1.02 + ((v * 5) % 4) * 0.07, o0 = at(a0, 1), o1 = at(a1, 1), i0 = at(a0, 1 - W), i1 = at(a1, 1 - W);
      face([o1, o0, [o0[0], 2], [o1[0], 2]], 1, WALL, ONE, true); face([i1, i0, o0, o1], 1.045, FLOOR, [0.32, 0.31, 0.32], true); { const A = P(o0[0], 1), B = P(o1[0], 1), A2 = P(o0[0], 1.045), B2 = P(o1[0], 1.045), l = [[A[0], y + o0[1], A[1]], [B[0], y + o1[1], B[1]], [B2[0], y + o1[1], B2[1]], [A2[0], y + o0[1], A2[1]]]; quad(FLOOR, (flip ? l : [l[1], l[0], l[3], l[2]]).flat(), [tx * Math.cos(a0 + g / 2), Math.sin(a0 + g / 2), tz * Math.cos(a0 + g / 2)], 1, 1, [0.6, 0.6, 0.6], false); } face([at(a1 - e, 1 - W + 0.012), at(a0 + e, 1 - W + 0.012), at(a0 + e, 0.985), at(a1 - e, 0.985)], 1.062, FLOOR, [c, c, c]);
      under(i0, i1, [-tx * Math.cos(a0 + g / 2), -Math.sin(a0 + g / 2), -tz * Math.cos(a0 + g / 2)], [c * 0.8, c * 0.8, c * 0.8]); face([i1, i0, [i0[0], 2], [i1[0], 2]], 1 - T, WALL, [0.8, 0.8, 0.8], true, true);
    }
  }
  for (const u of p.up) {
    const [dx, dz] = WAY[u.way], x = X(u.c), z = Z(u.r), y0 = u.k * STOREY; o.ladders.push({ x, z, dx, dz, y0, y1: y0 + u.n * STOREY });
    for (let i = 0; i < u.n; i++) puts.push({ p: `${theme}_ladder`, x, y: y0 + i * STOREY, z, yaw: Math.atan2(dx, dz), s: 1 });
  }
  return o;
}
type Rest = Pick<MapDef, 'id' | 'name' | 'line' | 'theme' | 'sky' | 'sun' | 'fog'>;
/** everything that does not fit, by map */
export const WRONG: string[] = [];
const map = (o: Rest, p: Fort): MapDef => { const q = { ...o, ...build(o.theme, p) }; WRONG.push(...p.bad.map((t) => `${o.id}: ${t}`)); return q; };

/** a broad wall with a passage inside it, terraces down to the yard, and a keep in the middle that a bridge goes to */
const castle = () => new Fort([
  '3332222222222222224444',
  '3332222222222222224444',
  '3322222222222222222444',
  '2221111100000111112244',
  '2221100000000000112222',
  '2221000000000000011222',
  '2220000000000000001222',
  '2220000022222200000222',
  '2220000122222210000222',
  '2221000122222210001222',
  '2221000122442210001222'])
  .round('D', [3, 1], [2, 2], [18, 2], [19, 3], [8, 7], [13, 7], [7, 3], [13, 3], [4, 4], [16, 4]).round('O', [10, 10])
  .lay(1, 10, 3, 10, 6).lay(1, 3, 10, 7, 10)
  .cut(0, 1, 1, 20, 1).cut(0, 1, 2, 1, 10).cut(0, 20, 2, 20, 10).cut(0, 2, 6).cut(0, 19, 7).cut(0, 11, 2).cut(0, 5, 2, 5, 3).cut(0, 8, 9, 13, 9).cut(0, 10, 7, 10, 10).cut(0, 7, 9).cut(0, 14, 9)
  .stair('<', [8, 3]).stair('>', [12, 3], [6, 8], [7, 8]).stair('^', [4, 3]).ladder('<', [3, 0]).ladder('>', [17, 1], [9, 10], [1, 5, 0]).ladder('<', [20, 5, 0]).stair('^', [16, 3, 1])
  .tower(4, [0, 5], [21, 7])
  .on('N', [11, 10], [5, 7], [20, 1]).on('P', [10, 8, 0]).on('a', [11, 1], [4, 6], [16, 6], [8, 2], [12, 8], [1, 8, 0]).on('g', [1, 1], [18, 9], [20, 3, 0])
  .on('c', [6, 5], [15, 8]).on('o', [14, 5], [4, 9]).on('k', [12, 5], [4, 5]).on('t', [9, 4], [17, 7]).on('h', [9, 5], [13, 6], [1, 9]).twin();
/** four roofs with alleys between, planks of brick from one to the next, and a tall one to rule from */
const roofs = () => new Fort([
  '222222200333333000222222',
  '222222200333333001222222',
  '222332200333333001222332',
  '222332200222222000222332',
  '222222211222222000222222',
  '111111100000000000111222',
  '100000000000000000000122',
  '100022220000001110000001',
  '000022220002201110022000',
  '000022220002200000022000'])
  .round('D', [9, 0], [14, 0], [4, 7], [7, 7], [11, 8], [12, 8]).lay(1, 7, 1, 8, 1).lay(1, 15, 3, 17, 3).lay(1, 5, 5, 5, 6).lay(1, 8, 8, 10, 8).lay(1, 20, 5, 20, 7)
  .cut(0, 0, 3, 6, 3).cut(0, 2, 4, 2, 5).cut(0, 11, 0, 11, 4).cut(0, 9, 1, 14, 1).cut(0, 18, 3, 23, 3).cut(0, 22, 4, 22, 6).cut(0, 4, 8, 7, 8)
  .stair('<', [1, 6], [7, 4]).stair('^', [18, 6], [8, 5], [11, 3]).stair('>', [16, 1], [13, 7]).ladder('^', [12, 1, 0]).ladder('>', [8, 3], [2, 2], [10, 9]).ladder('<', [8, 9]).stair('v', [17, 2, 1]).stair('>', [4, 5, 1]).stair('>', [19, 5, 1]).ladder('>', [20, 2])
  .tower(4, [0, 0], [23, 2])
  .on('N', [13, 1], [6, 8], [21, 2]).on('P', [10, 6]).on('a', [1, 1], [15, 6], [22, 1], [1, 8], [10, 3], [4, 3, 0]).on('g', [3, 3], [11, 1, 0], [23, 5])
  .on('c', [3, 8], [16, 5], [12, 6]).on('o', [2, 7], [22, 8], [16, 0]).on('t', [0, 1], [13, 4], [15, 8]).on('h', [9, 7], [18, 8], [10, 5]).twin();
/** a stepped temple with a way in on every side, two floors of passages, and a gatehouse facing it */
const ruins = () => new Fort([
  '220000000000000000000222',
  '221000001111110000001222',
  '211000001222210000000112',
  '000000001222210000000000',
  '000000000000000000000000',
  '000001111111111111100000',
  '110001111111111111100011',
  '210001122222222221100012',
  '210001122222222221100012',
  '110001122333333221100011',
  '000001122333333221100000',
  '000001122334433221100000'])
  .round('D', [5, 5], [18, 5], [7, 7], [16, 7], [8, 1], [13, 1]).lay(1, 9, 4, 9, 6)
  .cut(0, 5, 9, 18, 9).cut(0, 14, 5, 14, 8).cut(1, 10, 7, 10, 10).cut(1, 7, 11, 16, 11).cut(0, 10, 1, 10, 3).cut(0, 22, 1, 23, 1).cut(0, 21, 1)
  .stair('v', [6, 4], [7, 4], [15, 4], [16, 4], [11, 6], [12, 6], [11, 8]).stair('>', [4, 10], [6, 10], [8, 10], [10, 11], [7, 1]).stair('<', [14, 3], [3, 2], [2, 7]).ladder('>', [21, 8]).stair('<', [1, 2, 1]).stair('>', [8, 5, 1]).stair('>', [22, 2, 1]).ladder('v', [0, 6, 1]).stair('^', [21, 3])
  .tower(4, [0, 0], [23, 0])
  .on('N', [11, 11], [11, 3], [3, 5]).on('P', [12, 9, 0]).on('a', [10, 2, 0], [6, 7], [17, 8], [2, 10], [20, 4], [10, 8, 1]).on('g', [22, 0], [8, 9, 0], [0, 8])
  .on('c', [5, 3], [17, 3], [15, 6]).on('o', [16, 2], [3, 9]).on('k', [3, 3], [19, 5], [2, 4]).on('t', [4, 6], [17, 1], [20, 10], [6, 0]).on('h', [20, 6], [5, 7], [7, 8]).twin();
/** two piers and the containers stacked between them */
const docks = () => new Fort([
  '22222200000000000000111111',
  '22222200000000000000122221',
  '22222200000000000000122221',
  '22222100000000000000111111',
  '11111100000000000000000000',
  '11100000000000000000000000',
  '00000000000000000000000011',
  '00000000000000000000000011',
  '00000000000000000000000011',
  '11000000000000000000000011'])
  .lay(0, 8, 1, 11, 2, '1').lay(1, 9, 1, 11, 2, '3').lay(0, 14, 0, 15, 3, '2').lay(1, 14, 1, 15, 2, '4').lay(0, 8, 5, 9, 8, '3').lay(0, 11, 5, 14, 5, '1').lay(0, 11, 7, 14, 7, '4').lay(1, 12, 5, 13, 7, '2').lay(0, 16, 5, 19, 6, '4').lay(1, 16, 5, 17, 6, '1').lay(0, 21, 6, 22, 9, '2').lay(1, 21, 8, 22, 9, '3')
  .lay(1, 6, 1, 8, 1).lay(1, 12, 2, 13, 2).lay(1, 16, 2, 20, 2)
  .cut(0, 0, 1, 5, 1).cut(0, 1, 2, 1, 5).cut(0, 20, 2, 25, 2).cut(0, 24, 0, 24, 3)
  .stair('<', [6, 4], [3, 5]).stair('>', [19, 0]).stair('v', [24, 5]).ladder('<', [12, 1]).ladder('^', [8, 3]).ladder('v', [8, 4], [18, 4], [21, 7]).ladder('>', [13, 3], [15, 6], [10, 7], [20, 7], [10, 5], [8, 2]).stair('v', [20, 1, 1]).stair('^', [5, 3, 1]).ladder('>', [11, 5, 1])
  .tower(4, [0, 0])
  .on('N', [13, 6], [17, 9], [3, 1]).on('P', [12, 9]).on('a', [2, 0], [18, 1], [23, 4], [6, 8], [13, 4], [3, 1, 0]).on('g', [10, 1], [24, 1, 0], [18, 6])
  .on('c', [17, 3], [6, 6], [10, 9]).on('o', [13, 0], [20, 9], [4, 8], [16, 8]).on('t', [7, 3], [19, 8]).on('h', [18, 8], [5, 7], [11, 3], [22, 1]).twin();
/** three forts of ice joined by arches, round a bigger one */
const frost = () => new Fort([
  '1111110000000000111111',
  '1222210000000000122221',
  '1233210011111100122221',
  '1233210012222100123321',
  '1222210012222100123321',
  '1111110011111100122221',
  '0000000000000000111111',
  '0000001111111111000000',
  '1110001222222221000111',
  '1210001223333221000121',
  '1210001223443221000121'])
  .round('D', [1, 1], [4, 1], [9, 3], [12, 3], [17, 1], [20, 1], [7, 8], [14, 8], [6, 7], [15, 7]).lay(1, 5, 4, 8, 4).lay(1, 13, 4, 16, 4).lay(1, 11, 5, 11, 7)
  .cut(0, 6, 9, 15, 9).cut(0, 9, 7, 9, 10).cut(0, 0, 2, 5, 2).cut(0, 2, 0, 2, 5).cut(0, 12, 2, 12, 5).cut(0, 16, 1, 21, 1).cut(0, 20, 2, 20, 6)
  .stair('<', [3, 9]).stair('^', [3, 6], [18, 7]).stair('>', [7, 3], [15, 2], [5, 8], [17, 4]).stair('v', [7, 6], [14, 6]).ladder('>', [9, 10]).ladder('^', [11, 9, 0]).stair('>', [7, 2, 0]).ladder('<', [5, 1, 1]).stair('v', [16, 3, 1]).stair('v', [13, 3, 1]).stair('>', [10, 5, 1]).ladder('v', [1, 8, 1]).ladder('>', [1, 3, 2]).stair('>', [8, 10, 2])
  .tower(4, [1, 4], [20, 1])
  .on('N', [10, 3], [18, 9], [11, 10]).on('P', [13, 7]).on('a', [2, 4], [19, 2], [5, 6], [12, 4, 0], [14, 9], [2, 2, 0]).on('g', [20, 3, 0], [13, 9, 0], [0, 10])
  .on('c', [8, 1], [16, 7], [4, 7]).on('o', [13, 1], [4, 10], [20, 7]).on('t', [7, 0], [14, 1], [1, 7]).on('h', [10, 1], [17, 9], [12, 6]).twin();
/** a cheese with nothing round it: mind the edge */
const moon = () => new Fort([
  '2222      1111    333322',
  '222211111111111111333322',
  '222211112222221111333322',
  '221100000222200000112222',
  '111000000000000000011222',
  ' 11000000000000000000111',
  '  10000    00    0000111',
  '  10000 22222222 0000111',
  '1111000 22333322 0001122',
  '222100002234432200001222'])
  .round('D', [18, 0], [18, 2], [8, 7], [15, 7], [3, 2]).lay(1, 10, 4, 10, 6).lay(1, 13, 3, 19, 3)
  .cut(0, 1, 1, 17, 1).cut(0, 6, 2).cut(0, 16, 2).cut(0, 10, 2, 10, 3).cut(0, 21, 1, 21, 4).cut(0, 19, 4, 20, 4).cut(0, 18, 1, 20, 1).cut(0, 8, 9, 15, 9).cut(0, 12, 7, 12, 8)
  .stair('<', [3, 5], [4, 8], [14, 2], [2, 3]).stair('^', [5, 3], [21, 3]).stair('>', [20, 5], [19, 8], [21, 8], [9, 8]).ladder('v', [11, 6]).ladder('^', [8, 9, 0]).stair('^', [4, 3, 0]).ladder('>', [7, 2, 1]).stair('v', [2, 8, 1]).ladder('v', [12, 8, 3]).ladder('^', [7, 3, 0])
  .tower(4, [0, 2])
  .on('N', [11, 9], [20, 1], [2, 2]).on('P', [12, 5]).on('a', [1, 0], [12, 1], [22, 6], [5, 6], [14, 9, 0], [22, 9]).on('g', [11, 1, 0], [19, 0], [5, 9])
  .on('c', [7, 4], [18, 6]).on('o', [14, 5], [4, 7], [23, 3]).on('t', [22, 1], [2, 4], [18, 9]).on('h', [8, 5], [16, 5], [19, 7]).twin();
/** small and quick: two houses, an arch, and hardly any room between */
const alley = () => new Fort([
  '2222220000333333',
  '2222220000333333',
  '2233220011333333',
  '2233221001222222',
  '1122220000002222',
  '1000000000000111',
  '1000012222100001',
  '0000012332100000'])
  .round('D', [5, 0], [10, 0], [10, 1], [6, 6], [9, 6], [5, 4], [12, 4]).lay(1, 6, 4, 11, 4).lay(1, 7, 5)
  .cut(0, 0, 1, 5, 1).cut(0, 2, 2, 2, 4).cut(0, 10, 1, 15, 1).cut(0, 13, 2, 13, 5).cut(0, 5, 7, 10, 7)
  .stair('<', [7, 3], [1, 5]).stair('^', [0, 4], [14, 5], [14, 6]).stair('v', [7, 6], [9, 3]).ladder('<', [6, 3, 1]).ladder('^', [13, 1, 0]).ladder('>', [1, 2]).stair('v', [9, 1, 0]).stair('^', [5, 7, 0])
  .tower(4, [0, 0], [15, 3])
  .on('N', [14, 2], [4, 1], [8, 7]).on('P', [9, 5]).on('a', [1, 0], [8, 0], [15, 4], [2, 6], [12, 1, 0]).on('g', [3, 3], [7, 7, 0])
  .on('c', [3, 6], [8, 1]).on('o', [6, 0], [15, 7]).on('t', [0, 7]).on('h', [11, 6], [6, 2]).twin();
/** two forts and one long way over between them, with pieces of it missing */
const bridge = () => new Fort([
  '333222      1111      223333',
  '3332221100001111000011223333',
  '3222211100001221000011122222',
  '2222110000001221000000112222',
  '2222100000000000000000012222',
  '222210000  000000  000012222',
  '3332100      00      0012333',
  '3333200      00      0023333'])
  .round('D', [2, 0], [2, 1], [24, 0], [12, 1], [15, 1], [25, 6], [2, 6]).lay(1, 5, 7, 9, 7).lay(1, 12, 7, 22, 7).lay(0, 13, 7, 14, 7).lay(1, 14, 4, 14, 6).lay(0, 6, 7).lay(0, 21, 7)
  .cut(0, 1, 1, 1, 7).cut(0, 1, 3, 5, 3).cut(0, 22, 3, 26, 3).cut(0, 26, 1, 26, 7).cut(0, 13, 0, 13, 3).cut(0, 12, 1, 15, 1)
  .stair('<', [8, 1], [5, 4], [16, 3], [5, 2], [3, 0]).stair('>', [11, 2], [22, 4], [19, 1], [22, 2]).stair('^', [24, 2]).ladder('>', [1, 4, 0]).ladder('v', [6, 6], [21, 6]).ladder('<', [26, 4, 0]).ladder('>', [12, 3, 1]).ladder('>', [23, 5, 1]).stair('v', [4, 6, 1]).ladder('v', [23, 6, 1]).ladder('<', [4, 7, 2]).stair('v', [24, 6, 2])
  .tower(4, [0, 4], [27, 3])
  .on('N', [14, 2], [1, 7], [15, 5]).on('P', [13, 7]).on('a', [1, 2], [13, 4], [25, 3], [9, 3], [26, 2, 0], [19, 4]).on('g', [0, 5], [14, 1, 0], [27, 0])
  .on('c', [7, 4], [18, 2], [10, 1]).on('o', [17, 4], [7, 2], [21, 5]).on('k', [8, 3], [16, 1], [11, 4]).on('t', [20, 3], [8, 5]).on('h', [12, 5], [9, 2]).twin();
/** four layers, rounded as a cake should be, with tunnels in the lowest two */
const cake = () => new Fort([
  '11110000000000001111',
  '12210000000000001221',
  '12210000111100001221',
  '11110011111111001111',
  '00000111111111100000',
  '00001111222211110000',
  '00011112222221111000',
  '00011122233222111000',
  '00111222333322211100',
  '00111222344322211100'])
  .round('D', [0, 0], [3, 0], [0, 3], [3, 3], [16, 0], [19, 0], [16, 3], [19, 3], [1, 1], [2, 1], [17, 1], [18, 1], [8, 2], [11, 2], [6, 3], [13, 3], [5, 4], [14, 4], [4, 5], [15, 5], [3, 6], [16, 6], [2, 8], [17, 8], [8, 5], [11, 5], [7, 6], [12, 6], [6, 7], [13, 7], [5, 8], [14, 8], [9, 7], [10, 7], [8, 8], [11, 8]).round('O', [9, 9], [10, 9])
  .cut(0, 2, 8, 17, 8).cut(0, 7, 3, 7, 7).cut(0, 12, 3, 12, 7).cut(1, 6, 7, 13, 7).cut(1, 11, 5, 11, 6).lay(1, 3, 1, 4, 1).lay(1, 4, 1, 7, 1).lay(1, 7, 1, 7, 4)
  .stair('v', [9, 1], [10, 1], [9, 4], [10, 4], [9, 6], [9, 8]).stair('>', [1, 9], [15, 2], [4, 9], [7, 9]).stair('<', [4, 2]).ladder('>', [7, 7, 0]).ladder('<', [7, 5, 0]).stair('v', [3, 5, 0]).stair('v', [16, 5, 0]).ladder('^', [3, 2, 1]).ladder('^', [17, 3, 1])
  .on('N', [10, 9], [2, 2], [14, 1]).on('P', [10, 8, 0]).on('a', [18, 1], [8, 4], [15, 7], [4, 8, 0], [1, 6], [12, 9]).on('g', [0, 1], [12, 4, 0], [11, 5])
  .on('c', [6, 0], [17, 5], [13, 5]).on('o', [2, 5], [12, 0], [4, 6]).on('t', [5, 3], [18, 7], [14, 3]).on('h', [11, 1], [13, 0], [18, 9]).twin();
/** a barn to go in and out of, a hen house, a silo with a view */
const farm = () => new Fort([
  '00000000000000000000000000',
  '01222222210000000000440000',
  '01233333210000000000440000',
  '01233333210000011110000000',
  '01222222210000012211111000',
  '00111111100000012222221000',
  '00000000000000011111111000',
  '00000000000000000000000000',
  '11100000001111110000000000',
  '12100000001122110000000000'])
  .round('O', [20, 1], [21, 1], [20, 2], [21, 2]).lay(1, 9, 4, 15, 4)
  .cut(0, 3, 2, 7, 3).cut(1, 3, 2, 7, 3).cut(0, 5, 4, 5, 5).cut(0, 8, 3, 9, 3).cut(1, 2, 3).cut(0, 20, 4, 20, 6).cut(0, 16, 5, 22, 5).cut(0, 10, 9, 15, 9).cut(0, 12, 8)
  .stair('<', [10, 2], [3, 9], [2, 9]).stair('^', [4, 6], [19, 7]).stair('>', [14, 6], [9, 8]).ladder('v', [5, 1]).ladder('v', [13, 8]).ladder('>', [19, 1]).ladder('<', [3, 3, 0]).stair('^', [1, 5, 0]).ladder('<', [9, 1, 1]).ladder('>', [1, 2, 1]).stair('v', [18, 4, 1]).ladder('^', [6, 5, 1]).stair('^', [15, 5, 1]).stair('<', [16, 8])
  .on('N', [21, 2], [6, 2], [12, 9]).on('P', [13, 7]).on('a', [4, 2, 0], [7, 4], [16, 5], [24, 3], [7, 8], [18, 5, 0]).on('g', [2, 5], [20, 1], [22, 5])
  .on('c', [12, 2], [23, 7], [6, 7]).on('o', [11, 5], [17, 1], [2, 7]).on('t', [23, 1], [13, 0], [5, 9], [24, 8]).on('h', [14, 1], [12, 6], [19, 9], [7, 3, 0], [9, 7]).twin();

const day = (dir: [number, number, number], color: string, power: number, sky: string, ground: string, fill: number) => ({ dir, color, power, sky, ground, fill });
export const MAPS: Record<MapId, MapDef> = {
  castle: map({ id: 'castle', name: 'Sandstone Keep', line: 'A passage in the wall, terraces in the yard, and everybody wants the keep.', theme: 'sand', sky: 'clear', sun: day([0.4, 0.8, -0.45], '#fff0d2', 2.5, '#eaf4ff', '#b89a6a', 1.5), fog: '#b8d4e6' }, castle()),
  roofs: map({ id: 'roofs', name: 'Chimney Row', line: 'Up the steps, over the arches, down through the skylight.', theme: 'brick', sky: 'dusk', sun: day([-0.62, 0.62, 0.4], '#ffe8cc', 2.5, '#f2e6ee', '#94808a', 1.6), fog: '#c79a90' }, roofs()),
  ruins: map({ id: 'ruins', name: 'Lost Temple', line: 'Four ways up it, and two floors of passages inside.', theme: 'ruin', sky: 'storm', sun: day([0.5, 0.78, 0.38], '#fff6dc', 2.5, '#e6f2f0', '#7f9068', 1.55), fog: '#9fb6be' }, ruins()),
  docks: map({ id: 'docks', name: 'Crate Harbour', line: 'Two piers, and containers all the way between.', theme: 'dock', sky: 'storm', sun: day([-0.45, 0.8, -0.38], '#fff6e6', 2.5, '#e6eef6', '#8a8f94', 1.55), fog: '#9fb0bb' }, docks()),
  frost: map({ id: 'frost', name: 'Snowed In', line: 'Three forts of ice, joined by arches, round a bigger one.', theme: 'ice', sky: 'clear', sun: day([0.5, 0.7, -0.5], '#fff4e0', 2.3, '#eef6ff', '#a9c0d6', 1.5), fog: '#cfe0ec' }, frost()),
  moon: map({ id: 'moon', name: 'Big Cheese', line: 'There is nothing round it. Mind the edge.', theme: 'moon', sky: 'space', sun: day([-0.5, 0.75, 0.42], '#fff8e8', 2.7, '#ccd4ff', '#a07838', 1.45), fog: '#12163a' }, moon()),
  alley: map({ id: 'alley', name: 'Back Alley', line: 'Small, quick and hardly any room to miss.', theme: 'brick', sky: 'night', sun: day([0.45, 0.75, 0.4], '#dde4ff', 2.3, '#c4cdf4', '#8a7884', 2.1), fog: '#20264c' }, alley()),
  bridge: map({ id: 'bridge', name: 'Broken Bridge', line: 'The short way has pieces missing, and a long drop under it.', theme: 'stone', sky: 'storm', sun: day([0.5, 0.78, 0.38], '#fff4de', 2.5, '#e6eef4', '#82827c', 1.55), fog: '#97a8b4' }, bridge()),
  cake: map({ id: 'cake', name: 'Layer Cake', line: 'Tunnels below, icing above, and somebody always at the top.', theme: 'cake', sky: 'candy', sun: day([0.42, 0.74, 0.5], '#fff2dc', 2.4, '#fff0f6', '#d8a890', 1.5), fog: '#f6d6de' }, cake()),
  farm: map({ id: 'farm', name: 'Henhouse Farm', line: 'In at the barn door, out at the loft, up the silo.', theme: 'farm', sky: 'clear', sun: day([-0.5, 0.72, -0.45], '#fff0cc', 2.6, '#eaf4ff', '#a09a60', 1.5), fog: '#bcd6e2' }, farm()),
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
  // nobody leaves over the edge of it all (it faces inwards: what touches it is pushed back in); only where there are holes can one fall
  const X = m.w / 2 - 0.02, Z = m.d / 2 - 0.02, lo = -0.5, hi = 28;
  for (const [x0, z0, x1, z1] of [[-X, -Z, X, -Z], [X, -Z, X, Z], [X, Z, -X, Z], [-X, Z, -X, -Z]]) if (fence) out.push([x0, lo, z0, x1, hi, z1, x0, hi, z0], [x0, lo, z0, x1, lo, z1, x1, hi, z1]);
  return out;
}
/** a place's walls and floors cut up small, so that light can be laid on every corner: the same for the tool that works the light out and for the game */
export interface Skin { pos: Float32Array; nor: Float32Array; uv: Float32Array; tint: Float32Array; index: Uint32Array }
export function skin(m: MapDef): Skin[] {
  return [WALL, FLOOR, YARD, BOX].map((mat) => {
    const L = m.faces.filter((f) => f.m === mat); let nv = 0, ni = 0; for (const f of L) { nv += (f.a + 1) * (f.b + 1); ni += f.a * f.b * 6; }
    const s: Skin = { pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), tint: new Float32Array(nv * 3), index: new Uint32Array(ni) }; let v = 0, t = 0;
    for (const f of L) {
      const { p, a, b, n, n2, u: along } = f, v0 = v, turn = n2 ? Math.hypot(p[3] - p[0], p[5] - p[2]) / 8 : 0, flatly = Math.abs(n[1]) > 0.7 && !n2, l = Math.hypot(p[3] - p[0], p[5] - p[2]) || 1, ux = (p[3] - p[0]) / l, uz = (p[5] - p[2]) / l;
      for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) {
        const u = i / a, w = j / b, q = [0, 1, 2].map((k) => (p[k] * (1 - u) + p[3 + k] * u) * (1 - w) + (p[9 + k] * (1 - u) + p[6 + k] * u) * w), N = n2 ? n.map((e, k) => e * (1 - u) + n2[k] * u) : n, d = Math.hypot(N[0], N[1], N[2]) || 1;
        s.pos.set(q, v * 3); s.nor.set([N[0] / d, N[1] / d, N[2] / d], v * 3); s.tint.set(f.c, v * 3);
        s.uv.set(mat === YARD ? [q[0] / 16, -q[2] / 16] : flatly ? (mat === FLOOR ? [q[0] / 8 + (along ?? 0), -q[2] / 8 + (along ?? 0)] : [q[0] / 8, -q[2] / 4]) : n2 ? [(along ?? 0) + turn * u, mat === FLOOR ? q[1] / 8 + 0.02 : q[1] / 4] : [(q[0] * ux + q[2] * uz) / 8, mat === FLOOR ? q[1] / 8 + 0.02 : q[1] / 4], v * 2); v++;
      }
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const o = v0 + j * (a + 1) + i; s.index.set([o, o + 1, o + a + 2, o, o + a + 2, o + a + 1], t); t += 6; }
    }
    return s;
  });
}
