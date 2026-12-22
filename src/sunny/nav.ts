import type { Ladder } from './maps.ts';
import type { Solid } from './solid.ts';
import type { V3 } from './data.ts';
/** Where a pair of boots can go: a grid of footholds a unit apart on every level, and the walks, hops, drops and ladders between them. */
export interface Spot { i: number; x: number; y: number; z: number; to: number[]; how: number[]; cost: number[]; edge: number; main: boolean }
export const WALK = 0, HOP = 1, DROP = 2, CLIMB = 3;
export type Packed = number[][];
export class Nav {
  readonly spots: Spot[] = [];
  private readonly at = new Map<number, number[]>();
  private readonly s: Solid;
  constructor(s: Solid) { this.s = s; }
  build(w: number, d: number, ladders: Ladder[], top = 40, inside: (x: number, y: number, z: number) => boolean = () => false): this {
    const s = this.s;
    const W = Math.floor(w / 2), D = Math.floor(d / 2);
    for (let z = -D; z <= D; z++) for (let x = -W; x <= W; x++) {
      let y = top;
      const l: number[] = [];
      for (let k = 0; k < 9; k++) {
        const h = s.ray(x, y, z, 0, -1, 0, y + 1);
        if (!h) break;
        const f = y - h.d;
        y = f - 0.05;
        if (h.ny < 0.66 || f < -0.2 || ([0.2, -0.2] as const).some((e) => inside(x + e, f, z + e) || inside(x + e, f, z - e))) continue;
        // room for an egg here?
        const up = s.ray(x, f + 0.05, z, 0, 1, 0, 1.25);
        if (up) continue;
        const p = { x, y: f + 0.62, z };
        let moved = 0;
        s.push(p, 0.4, (_a, _b, _c, q) => (moved += q));
        if (moved > 0.3) continue;
        l.push(this.spots.length);
        this.spots.push({ i: this.spots.length, x, y: f, z, to: [], how: [], cost: [], edge: 0, main: false });
      }
      if (l.length) this.at.set(this.key(x, z), l);
    }
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (const a of this.spots) for (const [dx, dz] of dirs) {
      const l = this.at.get(this.key(a.x + dx, a.z + dz)), run = Math.hypot(dx, dz);
      if (!l) { a.edge += 1; continue; }
      let any = false;
      for (const j of l) {
        const b = this.spots[j], h = b.y - a.y;
        if (h > 1.36 || h < -9.5) continue;
        const hi = Math.max(a.y, b.y), mid = s.floor((a.x + b.x) / 2, hi, (a.z + b.z) / 2, 0.9, 12), slope = Math.abs(mid - (a.y + b.y) / 2) < 0.3 && Math.abs(h) < 1.15 * run;
        const how = slope || Math.abs(h) < 0.5 ? WALK : h > 0 ? HOP : DROP;
        if (how === DROP && h < -9.4) continue;
        // (not through a floor or a ceiling: the lower of the two has the sky, or at least the higher one's air, above it)
        const lo = h < 0 ? b : a; if (how !== WALK && Math.abs(s.floor(lo.x, hi, lo.z, 0.85, 14) - lo.y) > 0.3) continue;
        // clear at the knee and at the head, from the higher of the two
        const from = how === HOP ? b.y : a.y, k0 = how === WALK ? 0.55 : 0.4;
        const clear = (lift: number) => !s.ray(a.x, from + lift, a.z, dx / run, how === WALK ? h / run : 0, dz / run, run + 0.2);
        if (!clear(k0) || !clear(0.95)) continue;
        if (Math.abs(h) < 0.6) any = true;
        if (Math.abs(mid) === Infinity) continue;
        a.to.push(j); a.how.push(how); a.cost.push(run * (how === WALK ? 1 : how === HOP ? 1.7 : 1.3) + (how === DROP ? 0.3 : 0));
      }
      if (!any) a.edge += 0.5;
    }
    for (const p of ladders) {
      const a = this.near({ x: p.x, y: p.y0, z: p.z }), to = this.near({ x: p.x + p.dx * 1.6, y: p.y1, z: p.z + p.dz * 1.6 });
      if (a && to && Math.abs(a.y - p.y0) < 0.3 && Math.abs(to.y - p.y1) < 0.3) { a.to.push(to.i); a.how.push(CLIMB); a.cost.push(1.5 + (p.y1 - p.y0) * 1.2); }
    }
    // the largest set of places that can all be reached from one another is where the game is played
    const back: number[][] = this.spots.map(() => []);
    for (const a of this.spots) for (const j of a.to) back[j].push(a.i);
    const flood = (from: number, next: (i: number) => number[]) => { const seen = new Set([from]), q = [from]; while (q.length) for (const j of next(q.pop()!)) if (!seen.has(j)) { seen.add(j); q.push(j); } return seen; };
    let best = new Set<number>();
    for (let t = 0; t < 12 && best.size < this.spots.length * 0.5; t++) { const f = Math.floor(((t * 0.618 + 0.13) % 1) * this.spots.length), o = flood(f, (i) => this.spots[i].to), b = flood(f, (i) => back[i]), both = new Set([...o].filter((i) => b.has(i))); if (both.size > best.size) best = both; }
    for (const i of best) this.spots[i].main = true;
    return this.ready();
  }
  private ready(): this { const n = this.spots.length; this.g = new Float32Array(n); this.from = new Int32Array(n); this.via = new Uint8Array(n); this.seen = new Int32Array(n); return this; }
  /** worked out beforehand (tools/sunny/nav.mjs), so a slow machine only has to read it */
  pack(): Packed { return this.spots.map((s) => [s.x, Math.round(s.y * 100), s.z, Math.round(s.edge * 2), s.main ? 1 : 0, ...s.to.flatMap((j, k) => [j, s.how[k], Math.round(s.cost[k] * 100)])]); }
  static from(s: Solid, p: Packed): Nav {
    const n = new Nav(s);
    p.forEach((r, i) => {
      const q: Spot = { i, x: r[0], y: r[1] / 100, z: r[2], edge: r[3] / 2, main: !!r[4], to: [], how: [], cost: [] }, k = n.key(q.x, q.z), l = n.at.get(k);
      for (let j = 5; j < r.length; j += 3) { q.to.push(r[j]); q.how.push(r[j + 1]); q.cost.push(r[j + 2] / 100); }
      n.spots.push(q);
      if (l) l.push(i); else n.at.set(k, [i]);
    });
    return n.ready();
  }
  private key(x: number, z: number) { return (x + 500) * 2000 + z + 500; }
  near(p: V3, main = false): Spot | null {
    const X = Math.round(p.x), Z = Math.round(p.z);
    let best: Spot | null = null, bd = 1e9;
    for (let r = 0; r <= 3; r++) {
      for (let x = X - r; x <= X + r; x++) for (let z = Z - r; z <= Z + r; z++) {
        if (Math.max(Math.abs(x - X), Math.abs(z - Z)) !== r) continue;
        for (const j of this.at.get(this.key(x, z)) ?? []) { const s = this.spots[j], dy = s.y - p.y, d = Math.hypot(s.x - p.x, s.z - p.z) + Math.abs(dy) * (dy > 0.8 ? 4 : 1.5); if (d < bd && (!main || s.main)) { bd = d; best = s; } }
      }
      if (best && bd < r + 0.5) break;
    }
    return best;
  }
  random(rnd: () => number, near?: V3, r = 1e9): Spot {
    for (let k = 0; k < 60; k++) { const s = this.spots[Math.floor(rnd() * this.spots.length)]; if (s.main && s.edge < 1 && (!near || Math.hypot(s.x - near.x, s.z - near.z) < r)) return s; }
    return this.spots.find((s) => s.main)!;
  }
  private g!: Float32Array; private from!: Int32Array; private via!: Uint8Array; private seen!: Int32Array; private run = 0;
  /** the way there: the footholds to pass and how each is reached */
  path(a: V3, b: V3, wary = 1.2): { s: Spot; how: number }[] | null {
    let S = this.near(a), E = this.near(b);
    // (brushing a wall, or behind something: from the nearest place that leads anywhere)
    if (S && !S.main) S = this.near(a, true) ?? S;
    if (E && !E.main) E = this.near(b, true) ?? E;
    if (!S || !E) return null;
    const run = ++this.run, h = (s: Spot) => Math.hypot(s.x - E.x, s.z - E.z) + Math.abs(s.y - E.y) * 0.3, heap: [number, number][] = [];
    const up = (f: number, i: number) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const down = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return t; };
    this.g[S.i] = 0; this.from[S.i] = -1; this.seen[S.i] = run; up(h(S), S.i);
    for (let n = 0; heap.length && n < 9000; n++) {
      const [f, i] = down(), s = this.spots[i];
      if (i === E.i) { const o: { s: Spot; how: number }[] = []; for (let k = i; k >= 0; k = this.from[k]) o.push({ s: this.spots[k], how: this.via[k] }); return o.reverse(); }
      if (f > this.g[i] + h(s) + 0.01) continue;
      for (let k = 0; k < s.to.length; k++) { const j = s.to[k], t = this.spots[j], c = this.g[i] + s.cost[k] + t.edge * 0.25 * wary; if (this.seen[j] === run && this.g[j] <= c) continue; this.seen[j] = run; this.g[j] = c; this.from[j] = i; this.via[j] = s.how[k]; up(c + h(t), j); }
    }
    return null;
  }
}
