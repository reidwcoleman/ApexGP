import { G, H, HALF, clamp } from './shared.ts';
import { BOX, CONE, RAMP, type Solid, type Solids } from './solids.ts';
import type { PieceKind, PieceSpec } from './island.ts';

/**
 * Every wall, floor, ramp and roof on the island, the village's and the players' alike, on one grid.
 * Pieces hold each other up: they join along the grid's edges, and whatever is no longer joined to
 * anything touching the earth comes down a moment after its support goes.
 */
export type Mat = 'wood' | 'stone' | 'metal';
export const MAT: Record<Mat, { hp: number; start: number; time: number; skin: string; name: string }> = {
  // (what the three are worth where the idea comes from: weak and quick, middling, strong and slow)
  wood: { hp: 150, start: 90, time: 4, skin: 'bwood', name: 'Timber' },
  stone: { hp: 300, start: 99, time: 12, skin: 'bstone', name: 'Chalk' },
  metal: { hp: 500, start: 110, time: 20, skin: 'bmetal', name: 'Copper' },
};
export interface Piece extends PieceSpec {
  id: number;
  key: string;
  hp: number;
  max: number;
  /** being put up: 0..1 */
  up: number;
  rate: number;
  mat: Mat;
  owner: number;
  solids: Solid[];
  edges: string[];
  dead: boolean;
  /** the render side's slot */
  slot: unknown;
  hitT: number;
  static: boolean;
  /** a doorway's leaf: open? (undefined: nobody has touched it) */
  open?: boolean;
  /** stands off the ground: carried down into it */
  foot?: boolean;
}

const YIELD: Record<string, Mat> = { plaster: 'wood', planks: 'wood', thatch: 'wood', tiles: 'stone', slate: 'stone', brick: 'stone', stone: 'stone', ribs: 'metal', bwood: 'wood', bstone: 'stone', bmetal: 'metal', log: 'wood', raft: 'wood', adobe: 'stone', panel: 'stone', glass: 'metal', court: 'wood', fort: 'stone' };

export const keyOf = (kind: PieceKind, i: number, j: number, k: number, rot: number) => (kind === 'wall' ? `w${rot & 1}` : kind === 'floor' ? 'f' : 'r') + `,${i},${j},${k}`;

export class Structure {
  readonly map = new Map<string, Piece>();
  readonly byId = new Map<number, Piece>();
  private edges = new Map<string, Set<Piece>>();
  private next = 1;
  private falling: { p: Piece; t: number }[] = [];
  private rising = new Set<Piece>();
  /** the villages' own pieces that have come down, to stand again next match */
  private lost: Piece[] = [];
  onAdd: (p: Piece) => void = () => {};
  onChange: (p: Piece) => void = () => {};
  onGone: (p: Piece, fell: boolean) => void = () => {};
  /** only the host decides what falls */
  lead = true;
  solids: Solids;

  constructor(solids: Solids) {
    this.solids = solids;
  }

  seed(list: PieceSpec[]) {
    for (const s of list) {
      const key = keyOf(s.kind, s.i, s.j, s.k, s.rot);
      if (this.map.has(key)) continue;
      const mat = YIELD[s.skin] ?? 'wood';
      const hp = mat === 'wood' ? 180 : mat === 'stone' ? 320 : 380;
      this.insert({ ...s, id: this.next++, key, hp, max: hp, up: 1, rate: 0, mat, owner: -1, solids: [], edges: [], dead: false, slot: null, hitT: -9, static: true });
    }
    this.next = 100000;
  }

  place(kind: PieceKind, i: number, j: number, k: number, rot: number, mat: Mat, owner: number, v = 'solid', id?: number): Piece | null {
    const key = keyOf(kind, i, j, k, rot);
    if (this.map.has(key)) return null;
    const M = MAT[mat];
    const p: Piece = { kind, i, j, k, rot: v[0] === 'p' ? 0 : rot, skin: M.skin, v, tint: 0xffffff, id: id ?? this.next++, key, hp: M.start, max: M.hp, up: 0, rate: 1 / M.time, mat, owner, solids: [], edges: [], dead: false, slot: null, hitT: -9, static: false };
    if (kind === 'wall' && !this.map.has(keyOf('wall', i, j - 1, k, rot))) {
      const x = i * G - HALF, z = k * G - HALF, I = this.solids.isl, lo = Math.min(I.heightAt(x, z), rot & 1 ? I.heightAt(x, z + G) : I.heightAt(x + G, z), rot & 1 ? I.heightAt(x, z + G / 2) : I.heightAt(x + G / 2, z));
      p.foot = this.grounded(p) && lo < j * H - 0.05;
    }
    this.insert(p);
    this.rising.add(p);
    return p;
  }
  private insert(p: Piece) {
    this.map.set(p.key, p);
    this.byId.set(p.id, p);
    p.edges = edgesOf(p);
    for (const e of p.edges) (this.edges.get(e) ?? this.edges.set(e, new Set()).get(e)!).add(p);
    this.solidify(p);
    this.onAdd(p);
  }
  /** an edit: tiles knocked out of a wall (`m` + nine bits) or a floor (`q` + four), or a ramp turned (`r` + which way) */
  setVariant(p: Piece, v: string) {
    if (p.dead || !fits(p.kind, v)) return;
    this.onGone(p, false);
    for (const s of p.solids) this.solids.remove(s);
    p.solids = [];
    p.open = undefined;
    if (p.kind === 'ramp') {
      for (const e of p.edges) if (this.edges.get(e)?.delete(p) && !this.edges.get(e)!.size) this.edges.delete(e);
      if (v[0] === 'r') (p.rot = +v[1]), (p.v = 'solid');
      else (p.rot = 0), (p.v = v);
      p.edges = edgesOf(p);
      for (const e of p.edges) (this.edges.get(e) ?? this.edges.set(e, new Set()).get(e)!).add(p);
    } else p.v = v;
    this.solidify(p);
    this.onAdd(p);
    if (p.kind === 'ramp' && this.lead) this.settle(new Set([p]));
  }

  private solidify(p: Piece) {
    const x = p.i * G - HALF, y = p.j * H, z = p.k * G - HALF, S = this.solids;
    const t = 0.11;
    if (p.kind === 'floor') for (const r of floorRects(p.v)) p.solids.push(S.add(BOX, x + r[0], y - 0.2, z + r[1], x + r[2], y, z + r[3], p));
    else if (p.kind === 'ramp' && pathOf(p.v)) for (const q of steps(pathOf(p.v)!)) p.solids.push(q.d < 0 ? S.add(BOX, x + q.x0, y + q.y1 - 0.2, z + q.z0, x + q.x1, y + q.y1, z + q.z1, p) : S.add(RAMP, x + q.x0, y + q.y0, z + q.z0, x + q.x1, y + q.y1, z + q.z1, p, q.d));
    else if (p.kind === 'ramp') p.solids.push(S.add(RAMP, x, y, z, x + G, y + H, z + G, p, p.rot));
    else if (p.kind === 'cone') { const c = S.add(CONE, x, y, z, x + G, y + (p.v === 'roof' ? H : H * 0.55), z + G, p); if (p.v[0] === 'c') c.m = +p.v.slice(1); p.solids.push(c); }
    else {
      const w = (u0: number, v0: number, u1: number, v1: number) => p.solids.push(p.rot === 0 ? S.add(BOX, x + u0, y + v0, z - t, x + u1, y + v1, z + t, p) : S.add(BOX, x - t, y + v0, z + u0, x + t, y + v1, z + u1, p));
      for (const r of wallRects(p.v)) w(r[0], r[1], r[2], r[3]);
      const l = p.open ? null : leafOf(p);
      if (l) w(l[0], l[1], l[2], l[3]), (p.solids[p.solids.length - 1].door = true);
      if (p.foot) w(0, -1.7, G, 0);
    }
  }

  /** open a door, or shut it */
  swing(p: Piece, open: boolean) {
    if (p.dead || !leafOf(p) || !!p.open === open) return;
    for (const s of p.solids) this.solids.remove(s);
    p.solids = [];
    p.open = open;
    this.solidify(p);
    this.onDoor(p);
  }
  onDoor: (p: Piece) => void = () => {};

  get(kind: PieceKind, i: number, j: number, k: number, rot: number) {
    return this.map.get(keyOf(kind, i, j, k, rot));
  }
  /** could something be put here: is it joined to the earth or to another piece */
  supported(kind: PieceKind, i: number, j: number, k: number, rot: number): boolean {
    const s = { kind, i, j, k, rot } as PieceSpec;
    if (this.grounded(s)) return true;
    for (const e of edgesOf(s)) if (this.edges.get(e)?.size) return true;
    return false;
  }
  private grounded(p: PieceSpec): boolean {
    const x = p.i * G - HALF, z = p.k * G - HALF, y = p.j * H, I = this.solids.isl;
    // (the earth, or anything that's as good as earth: a landmark's own floors, the islands in the air)
    const firm = (a: number, b: number) => { const f = this.solids.floorAt(x + a, z + b, y + 1.9, 0.05); return !!f.s && f.y > y - 1.5 && ((f.s.ref as { max?: number } | null)?.max ?? 1e9) > 1e6; };
    const at = (a: number, b: number) => I.heightAt(x + a, z + b) > y - (p.kind === 'wall' ? 1.5 : 0.85) || firm(a, b);
    if (p.kind === 'wall') return p.rot === 0 ? at(0, 0) || at(G, 0) || at(G / 2, 0) : at(0, 0) || at(0, G) || at(0, G / 2);
    return at(0, 0) || at(G, 0) || at(0, G) || at(G, G) || at(G / 2, G / 2);
  }

  damage(p: Piece, d: number, now: number): boolean {
    if (p.dead) return false;
    p.hp -= d;
    p.hitT = now;
    if (p.hp <= 0) {
      if (this.lead) this.destroy(p, false);
      return true;
    }
    this.onChange(p);
    return false;
  }
  mend(p: Piece) {
    if (p.dead) return;
    p.hp = p.max;
    this.onChange(p);
  }
  destroy(p: Piece, fell: boolean) {
    if (p.dead) return;
    p.dead = true;
    if (p.static) this.lost.push(p);
    this.map.delete(p.key);
    this.byId.delete(p.id);
    this.rising.delete(p);
    for (const s of p.solids) this.solids.remove(s);
    const touch = new Set<Piece>();
    for (const e of p.edges) {
      const S = this.edges.get(e);
      if (!S) continue;
      S.delete(p);
      if (!S.size) this.edges.delete(e);
      else for (const q of S) touch.add(q);
    }
    this.onGone(p, fell);
    if (this.lead) this.settle(touch);
  }
  /** after a loss: does each neighbour still reach the earth */
  private settle(from: Set<Piece>) {
    const safe = new Set<Piece>();
    for (const s of from) {
      if (s.dead || safe.has(s)) continue;
      const seen = new Set<Piece>([s]), q = [s];
      let held = false;
      while (q.length && !held) {
        const p = q.pop()!;
        if (safe.has(p) || this.grounded(p) || (p.static && p.j <= 1)) {
          held = true;
          break;
        }
        for (const e of p.edges) for (const n of this.edges.get(e) ?? []) if (!n.dead && !seen.has(n)) seen.add(n), q.push(n);
      }
      if (held) for (const p of seen) safe.add(p);
      else {
        let n = 0;
        for (const p of seen) if (!this.falling.some((f) => f.p === p)) this.falling.push({ p, t: 0.12 + Math.min(1.6, (n++ / 8) * 0.12) + p.j * 0.02 });
      }
    }
  }

  /** everything as it was before anyone landed */
  reset() {
    const lead = this.lead;
    this.lead = false;
    this.falling = [];
    for (const p of [...this.map.values()]) {
      if (!p.static) this.destroy(p, true);
      else {
        if (p.hp < p.max) (p.hp = p.max), this.onChange(p);
        if (p.open) this.swing(p, false);
      }
    }
    for (const p of this.lost) if (p.dead && !this.map.has(p.key)) (p.dead = false), (p.open = undefined), (p.hp = p.max), (p.solids = []), this.insert(p);
    this.lost = [];
    this.next = 100000;
    this.lead = lead;
  }

  update(dt: number) {
    for (const p of this.rising) {
      const d = Math.min(dt * p.rate, 1 - p.up);
      p.up += d;
      p.hp = Math.min(p.max, p.hp + d * (p.max - MAT[p.mat].start));
      if (p.up >= 1 - 1e-6) {
        p.up = 1;
        this.rising.delete(p);
      }
      this.onChange(p);
    }
    if (this.falling.length) {
      const due = this.falling.filter((f) => (f.t -= dt) <= 0);
      if (due.length) {
        this.falling = this.falling.filter((f) => f.t > 0);
        for (const f of due) this.destroy(f.p, true);
      }
    }
  }
}

/** is this a shape that kind of piece can be given */
export function fits(kind: PieceKind, v: string): boolean {
  if (kind === 'ramp') return /^r[0-3]$/.test(v) || (v[0] === 'p' && !!pathOf(v)) || v === 'solid';
  if (kind === 'cone') return v === 'solid' || (/^c\d+$/.test(v) && +v.slice(1) > 0 && +v.slice(1) < 16);
  if (v === 'solid') return kind === 'wall' || kind === 'floor';
  if (kind === 'floor') return /^q\d+$/.test(v) && +v.slice(1) > 0 && +v.slice(1) < 15;
  return kind === 'wall' && (v === 'door' || v === 'window' || v === 'half' || (/^m\d+$/.test(v) && +v.slice(1) > 0 && +v.slice(1) < 511));
}
/** which tiles are out, as bits: three rows of three from the bottom left, or two of two */
export const tilesOut = (v: string): number => (v[0] === 'm' || v[0] === 'q' || /^c\d/.test(v) ? +v.slice(1) || 0 : v === 'door' ? 18 : v === 'window' ? 16 : v === 'half' ? 504 : 0);
/** what's left of an n by n sheet with some tiles out, in as few rectangles as rows allow */
export function left(mask: number, n: number, w: number, h: number): number[][] {
  const out: number[][] = [], a = w / n, b = h / n;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (mask & (1 << (r * n + c))) continue;
      let e = c;
      while (e + 1 < n && !(mask & (1 << (r * n + e + 1)))) e++;
      const q = out.find((o) => o[0] === c * a && o[2] === (e + 1) * a && o[3] === r * b);
      if (q) q[3] = (r + 1) * b;
      else out.push([c * a, r * b, (e + 1) * a, (r + 1) * b]);
      c = e;
    }
  return out;
}
/** stairs that turn: the quarters of the cell they climb through, in order (0 x0z0, 1 x1z0, 2 x0z1, 3 x1z1) */
export function pathOf(v: string): number[] | null {
  if (!/^[ps][0-3]{2,4}$/.test(v)) return null;
  const q = [...v.slice(1)].map(Number);
  for (let n = 1; n < q.length; n++) if (![1, 2].includes(q[n] ^ q[n - 1]) || q.indexOf(q[n]) !== n) return null;
  return q;
}
export interface Flight { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; /** the way up, or -1 for a landing */ d: number }
/** that path as flights and landings */
export function steps(q: number[]): Flight[] {
  const W = G / 2, way = (a: number, b: number) => ((b & 1) - (a & 1) ? ((b & 1) > (a & 1) ? 1 : 3) : b >> 1 > a >> 1 ? 0 : 2), flat = q.length === 4 ? [1, 2] : q.length === 3 ? [1] : [], out: Flight[] = [];
  let y = 0;
  q.forEach((c, n) => {
    const x0 = (c & 1) * W, z0 = (c >> 1) * W, f = flat.includes(n), up = f ? 0 : H / 2;
    out.push({ x0, z0, x1: x0 + W, z1: z0 + W, y0: y, y1: y + up, d: f ? -1 : n < q.length - 1 && !(n === q.length - 1) ? way(c, q[n + 1]) : way(q[n - 1], c) });
    y += up;
  });
  return out;
}
/** walls cut on the slant: a corner's three tiles gone, or six. [corner's side (0 left, 1 right), top?, how many tiles along] */
export const SLANT = new Map<number, [number, number, number]>();
for (const r of [0, 1]) for (const t of [0, 1]) for (const n of [2, 3]) {
  let m = 0;
  for (let a = 0; a < n; a++) for (let b = 0; a + b < n; b++) m |= 1 << ((t ? 2 - b : b) * 3 + (r ? 2 - a : a));
  SLANT.set(m, [r, t, n]);
}
/** where a wall has a doorway: [left, foot, right, head] of the leaf, if it has one */
export function leafOf(p: Pick<PieceSpec, 'kind' | 'v' | 'side' | 'skin'>): number[] | null {
  if (p.kind !== 'wall') return null;
  if (p.v === 'door') return p.skin[0] === 'b' && p.skin !== 'brick' ? [G / 3, 0, (G * 2) / 3, (H * 2) / 3] : p.side === 2 ? null : [1.3, 0, 2.7, 2.45];
  if (p.v[0] !== 'm') return null;
  const m = +p.v.slice(1);
  for (let c = 0; c < 3; c++) if ((m & (73 << c)) === 9 << c && !(c > 0 && m & (1 << (c - 1))) && !(c < 2 && m & (2 << c))) return [(c * G) / 3, 0, ((c + 1) * G) / 3, (H * 2) / 3];
  return null;
}
export const floorRects = (v: string) => (v[0] === 'q' ? left(+v.slice(1), 2, G, G) : [[0, 0, G, G]]);
/** a wall's solid rectangles (along, up), metres */
export function wallRects(v: string): number[][] {
  const T = G;
  if (v[0] === 'm') {
    const s = SLANT.get(+v.slice(1));
    if (!s) return left(+v.slice(1), 3, G, H);
    // the square the slant crosses, as narrow steps under (or over) the line; the rest whole
    const [r, t, n] = s, w = (G / 3) * n, h = (H / 3) * n, x0 = r ? G - w : 0, y0 = t ? H - h : 0, out: number[][] = [], K = n * 2;
    if (n < 3) out.push(t ? [0, 0, G, y0] : [0, h, G, H], r ? [0, y0, x0, y0 + h] : [w, y0, G, y0 + h]);
    for (let k = 0; k < K; k++) { const u = (k + 0.5) / K, f = (r ? 1 - u : u) * h, a = x0 + (w * k) / K; out.push(t ? [a, y0, a + w / K, y0 + f] : [a, y0 + h - f, a + w / K, y0 + h]); }
    return out;
  }
  switch (v) {
    case 'window': return [[0, 0, T, 1.0], [0, 2.25, T, H], [0, 1.0, 1.25, 2.25], [2.75, 1.0, T, 2.25]];
    case 'door': return [[0, 0, 1.3, H], [2.7, 0, T, H], [1.3, 2.45, 2.7, H]];
    case 'arch': return [[0, 0, 0.45, H], [T - 0.45, 0, T, H], [0.45, 2.7, T - 0.45, H]];
    case 'shop': return [[0, 0, T, 0.75], [0, 2.4, T, H], [0, 0.75, 0.35, 2.4], [T - 0.35, 0.75, T, 2.4]];
    case 'half': case 'rail': return [[0, 0, T, 1.0]];
    case 'railL': return [[0, 0, T / 2, 1.0]];
    case 'railR': return [[T / 2, 0, T, 1.0]];
    case 'crenel': return [[0, 0, T, 0.9], [0, 0.9, 1.1, 1.75], [2.1, 0.9, 3.2, 1.75]];
    case 'gableL': return [0, 1, 2, 3].map((n) => [n, 0, n + 1, ((n + 0.5) / 4) * H]);
    case 'gableR': return [0, 1, 2, 3].map((n) => [n, 0, n + 1, (1 - (n + 0.5) / 4) * H]);
    default: return [[0, 0, T, H]];
  }
}

function edgesOf(p: Pick<PieceSpec, 'kind' | 'i' | 'j' | 'k' | 'rot'> & { v?: string }): string[] {
  const { i, j, k } = p, X = (a: number, b: number, c: number) => `x${a},${b},${c}`, Z = (a: number, b: number, c: number) => `z${a},${b},${c}`, Y = (a: number, b: number, c: number) => `y${a},${b},${c}`;
  if (p.kind === 'wall') return p.rot === 0 ? [X(i, j, k), X(i, j + 1, k), Y(i, j, k), Y(i + 1, j, k)] : [Z(i, j, k), Z(i, j + 1, k), Y(i, j, k), Y(i, j, k + 1)];
  if (p.kind === 'floor' || p.kind === 'cone') return [X(i, j, k), X(i, j, k + 1), Z(i, j, k), Z(i + 1, j, k)];
  if (p.v && pathOf(p.v)) return [0, 1].flatMap((u) => [X(i, j + u, k), X(i, j + u, k + 1), Z(i, j + u, k), Z(i + 1, j + u, k)]);
  const lo = [X(i, j, k), Z(i, j, k), X(i, j, k + 1), Z(i + 1, j, k)][p.rot], hi = [X(i, j + 1, k + 1), Z(i + 1, j + 1, k), X(i, j + 1, k), Z(i, j + 1, k)][p.rot];
  return p.rot & 1 ? [lo, hi, X(i, j, k), X(i, j, k + 1)] : [lo, hi, Z(i, j, k), Z(i + 1, j, k)];
}
void clamp;
