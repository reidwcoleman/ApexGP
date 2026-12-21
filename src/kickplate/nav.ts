import type { V3 } from './panels.ts';
import { CROUCH, Space, STAND, STEP, type Body } from './space.ts';

/**
 * Where a computer player can walk: half-metre squares on every floor, joined where a body gets from one to the next. It
 * is made by walking a body about, so it is right by construction, and mended round a hole when a wall comes down.
 */
export interface Node { i: number; x: number; y: number; z: number; low: boolean; next: { to: number; cost: number; how: 'walk' | 'drop' | 'climb' }[]; by: number[] }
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
      a.next.push({ to: b.i, cost: 3, how: 'climb' });
      b.next.push({ to: a.i, cost: 3, how: 'climb' });
    }
  }

  /** a wall has come down here: the squares round it are walked again */
  mend(p: V3, r: number) {
    const near = this.nodes.filter((n) => Math.hypot(n.x - p.x, n.z - p.z) < r + 1 && Math.abs(n.y - p.y) < 3.4);
    const q: number[] = [];
    for (const n of near) q.push(...this.link(n));
    while (q.length) for (const k of this.link(this.nodes[q.pop()!])) q.push(k);
    this.windows();
  }

  nearest(p: V3, dy = 0.8): Node | null {
    let best: Node | null = null, bd = 1e9;
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const i of this.at.get(this.key(p.x + a * G, p.z + b * G)) ?? []) {
      const n = this.nodes[i], d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3;
      if (Math.abs(n.y - p.y) < dy && d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** the cheapest way (A*), or [] if there is none. extra: what a step costs besides its length */
  path(a: Node, b: Node, extra?: (from: Node, to: Node) => number): Node[] {
    const g = new Map<number, number>([[a.i, 0]]), from = new Map<number, number>(), done = new Set<number>();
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
        for (let c = k; from.has(c); ) { c = from.get(c)!; out.push(this.nodes[c]); }
        return out.reverse();
      }
      if (done.has(k)) continue;
      done.add(k);
      const n = this.nodes[k];
      for (const e of n.next) {
        const to = this.nodes[e.to], c = g.get(k)! + e.cost + (extra?.(n, to) ?? 0);
        if (c < (g.get(e.to) ?? 1e9)) { g.set(e.to, c); from.set(e.to, k); push([c + h(to), e.to]); }
      }
    }
    return [];
  }
}
