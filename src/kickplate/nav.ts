import type { V3 } from './panels.ts';
import { F1 } from './building.ts';
import { CROUCH, Space, STAND, STEP, type Body } from './space.ts';

/**
 * Where a computer player can walk: half-metre squares on every floor, joined where a body gets from one to the next. It
 * is made by walking a body about, so it is right by construction, and mended round a hole when a wall comes down.
 */
export interface Node { i: number; x: number; y: number; z: number; low: boolean; next: { to: number; cost: number; how: 'walk' | 'drop' | 'climb' | 'rope' }[]; by: number[] }
const G = 0.5;

export class Nav {
  readonly nodes: Node[] = [];
  private readonly at = new Map<string, number[]>();
  private readonly s: Space;

  constructor(s: Space, from: V3[]) {
    this.s = s;
    const q: number[] = [];
    for (const p of from) q.push(this.node(Math.round(p.x / G) * G, p.y, Math.round(p.z / G) * G)!.i);
    while (q.length) for (const n of this.link(this.nodes[q.pop()!])) q.push(n);
    this.windows();
    this.ropes();
    for (let k = 0; k < this.nodes.length; k++) if (!this.nodes[k].next.length) this.link(this.nodes[k]);
  }

  private key(x: number, z: number) { return `${Math.round(x / G)},${Math.round(z / G)}`; }
  private find(x: number, y: number, z: number, dy = 0.25) {
    for (const i of this.at.get(this.key(x, z)) ?? []) if (Math.abs(this.nodes[i].y - y) < dy) return this.nodes[i];
    return null;
  }
  private node(x: number, y: number, z: number): Node | null {
    const old = this.find(x, y, z);
    if (old) return old;
    if (x < -9 || x > 33 || z < -14 || z > 26) return null;
    const tall = this.s.fits(x, y, z, STAND, 0.25);
    if (!tall && !this.s.fits(x, y, z, CROUCH, 0.25)) return null;
    const n: Node = { i: this.nodes.length, x, y, z, low: !tall, next: [], by: [] };
    this.nodes.push(n);
    const k = this.key(x, z);
    this.at.set(k, [...(this.at.get(k) ?? []), n.i]);
    return n;
  }

  /** work out where a square leads; returns squares never seen before */
  private link(n: Node): number[] {
    const fresh: number[] = [], s = this.s;
    n.next = [];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = n.x + dx * G, z = n.z + dz * G;
      for (const h of n.low ? [CROUCH] : [STAND, CROUCH]) {
        const m: Body = { x: n.x, y: n.y, z: n.z, vx: 0, vy: 0, vz: 0, h, grounded: true };
        for (let k = 0; k < 9; k++) {
          m.vx = (x - m.x) * 20;
          m.vz = (z - m.z) * 20;
          const v = Math.hypot(m.vx, m.vz);
          if (v > 5) { m.vx *= 5 / v; m.vz *= 5 / v; }
          s.move(m, 1 / 40);
        }
        if (Math.hypot(m.x - x, m.z - z) > 0.12) continue;
        // over an edge: down to whatever is below
        let fell = false;
        for (let k = 0; k < 40 && !m.grounded; k++) { m.vx = m.vz = 0; s.move(m, 1 / 40); fell = true; }
        if (n.y - m.y > STEP + 0.05) fell = true;
        if (Math.abs(m.y - n.y) > 0.6 && !fell) break;
        const had = this.nodes.length;
        const to = this.node(x, m.y, z);
        if (!to) continue;
        if (this.nodes.length > had) fresh.push(to.i);
        n.next.push({ to: to.i, cost: fell ? 2 : h === CROUCH ? 0.9 : G, how: fell ? 'drop' : 'walk' });
        break;
      }
    }
    return fresh;
  }

  /** windows are climbed */
  private windows() {
    const s = this.s;
    for (const o of s.b.openings) {
      if (!o.window || o.v0 > 2) continue;
      const u = Math.round((o.u0 + o.u1) / 2 / G) * G;
      const side = (k: number) => (o.ax === 0 ? this.find(Math.round(o.c / G) * G + k, 0, u, 0.4) : this.find(u, 0, Math.round(o.c / G) * G + k, 0.4));
      const a = side(-0.5), b = side(0.5);
      if (!a || !b) continue;
      this.join(a, b, 3, 'climb');
      this.join(b, a, 3, 'climb');
    }
  }
  private join(a: Node, b: Node, cost: number, how: 'climb' | 'rope') { if (!a.next.some((e) => e.to === b.i && e.how === how)) a.next.push({ to: b.i, cost, how }); }
  /** and the windows above are come at on a rope, from the ground under them */
  private ropes() {
    const s = this.s, { W, D } = s.b;
    for (const o of s.b.openings) {
      if (!o.window || !o.outer || o.v0 < 2) continue;
      const u = Math.round((o.u0 + o.u1) / 2 / G) * G, out = o.c < 1 ? -1 : 1, base = o.ax === 0 ? (out < 0 ? 0 : W) : out < 0 ? 0 : D;
      const at = (w: number, y: number, dy: number) => (o.ax === 0 ? this.find(base + w * out, y, u, dy) : this.find(u, y, base + w * out, dy));
      const a = at(1, 0, 0.3) ?? at(0.5, 0, 0.3), b = at(-1, F1, 0.4) ?? at(-0.5, F1, 0.4);
      if (!a || !b) continue;
      const w = base + out * 0.52;
      if ([0.35, 1.4, 2.4, F1].some((y) => !s.fits(o.ax === 0 ? w : u, y, o.ax === 0 ? u : w, 1.4))) continue;
      this.join(a, b, 9, 'rope');
    }
  }

  /** a wall has come down here: the squares round it are walked again. later: a few at a time, by `work` */
  mend(p: V3, r: number, later = false) {
    for (const n of this.nodes) if (Math.hypot(n.x - p.x, n.z - p.z) < r + 1 && Math.abs(n.y - p.y) < 3.4) this.due.add(n.i);
    if (!later) this.work(1e9);
  }
  private readonly due = new Set<number>();
  /** so many of the squares still to be walked again */
  work(n: number) {
    if (!this.due.size) return;
    for (const i of this.due) { if (n-- <= 0) return; this.due.delete(i); for (const k of this.link(this.nodes[i])) this.due.add(k); }
    this.windows();
    this.ropes();
  }

  nearest(p: V3, dy = 0.8): Node | null {
    let best: Node | null = null, bd = 1e9;
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const i of this.at.get(this.key(p.x + a * G, p.z + b * G)) ?? []) {
      const n = this.nodes[i], d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3;
      if (Math.abs(n.y - p.y) < dy && d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** what the last search wrote down, square by square: used again and again, and marked with which search it belongs to */
  private g = new Float64Array(0); private from = new Int32Array(0); private mark = new Uint32Array(0); private shut = new Uint32Array(0); private run = 0;

  /** the cheapest way (A*), or [] if there is none. extra: what a step costs besides its length */
  path(a: Node, b: Node, extra?: (from: Node, to: Node) => number): Node[] {
    if (this.g.length < this.nodes.length) { const n = this.nodes.length + 512; this.g = new Float64Array(n); this.from = new Int32Array(n); this.mark = new Uint32Array(n); this.shut = new Uint32Array(n); this.run = 0; }
    const { g, from, mark, shut } = this, run = ++this.run;
    g[a.i] = 0; from[a.i] = -1; mark[a.i] = run;
    const heap: [number, number][] = [[0, a.i]];
    const h = (n: Node) => (Math.abs(n.x - b.x) + Math.abs(n.z - b.z)) * 0.95 + Math.abs(n.y - b.y);
    const push = (e: [number, number]) => {
      let i = heap.push(e) - 1;
      while (i && heap[(i - 1) >> 1][0] > e[0]) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; }
      heap[i] = e;
    };
    const pop = () => {
      const top = heap[0], e = heap.pop()!;
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= e[0]) break;
          heap[i] = heap[c];
          i = c;
        }
        heap[i] = e;
      }
      return top;
    };
    while (heap.length) {
      const k = pop()[1];
      if (k === b.i) {
        const out = [b];
        for (let c = from[k]; c >= 0; c = from[c]) out.push(this.nodes[c]);
        return out.reverse();
      }
      if (shut[k] === run) continue;
      shut[k] = run;
      const n = this.nodes[k];
      for (const e of n.next) {
        if (shut[e.to] === run) continue;
        const to = this.nodes[e.to], c = g[k] + e.cost + (extra?.(n, to) ?? 0);
        if (mark[e.to] !== run || c < g[e.to]) { g[e.to] = c; from[e.to] = k; mark[e.to] = run; push([c + h(to), e.to]); }
      }
    }
    return [];
  }
}
