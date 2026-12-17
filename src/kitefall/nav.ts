import { HALF, clamp } from './shared.ts';
import type { Solids } from './solids.ts';

/**
 * Ways through the island for the bots: A* over a one-metre lattice that is made up as it goes, from the same
 * solids a body collides with, so doors, stairs, ramps somebody built and holes somebody blew all count. Searches
 * share a small budget each frame.
 */
export interface Pt { x: number; y: number; z: number }
const D: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
const CAP = 620;
export class Search {
  done = false;
  ok = false;
  path: Pt[] = [];
  to: Pt;
  private x: number[] = []; private y: number[] = []; private z: number[] = [];
  private g: number[] = []; private f: number[] = []; private from: number[] = []; private shut: boolean[] = [];
  private at = new Map<number, number>();
  private heap: number[] = [];
  private best = 0; private bestH = 1e9;
  private n = 0;
  private S: Solids;
  constructor(S: Solids, a: Pt, to: Pt) {
    this.S = S;
    this.to = to;
    this.node(Math.round(a.x), a.y, Math.round(a.z), 0, -1);
  }
  private h(x: number, y: number, z: number) {
    const a = Math.abs(x - this.to.x), b = Math.abs(z - this.to.z);
    return Math.max(a, b) + 0.414 * Math.min(a, b) + Math.abs(y - this.to.y) * 1.3;
  }
  private node(x: number, y: number, z: number, g: number, from: number) {
    const k = ((x + HALF) * HALF * 2 + z + HALF) * 512 + clamp(Math.round(y * 2) + 20, 0, 511), was = this.at.get(k), h = this.h(x, y, z);
    if (was !== undefined) {
      if (this.shut[was] || this.g[was] <= g) return;
      this.g[was] = g;
      this.f[was] = g + h * 1.12;
      this.from[was] = from;
      this.push(was);
      return;
    }
    const i = this.x.length;
    this.x.push(x); this.y.push(y); this.z.push(z); this.g.push(g); this.f.push(g + h * 1.12); this.from.push(from); this.shut.push(false);
    this.at.set(k, i);
    if (h < this.bestH) (this.bestH = h), (this.best = i);
    this.push(i);
  }
  private push(i: number) {
    const H = this.heap, f = this.f;
    let c = H.push(i) - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (f[H[p]] <= f[H[c]]) break;
      [H[p], H[c]] = [H[c], H[p]];
      c = p;
    }
  }
  private pop(): number {
    const H = this.heap, f = this.f, top = H[0], last = H.pop()!;
    if (H.length) {
      H[0] = last;
      for (let p = 0; ;) {
        let c = p * 2 + 1;
        if (c >= H.length) break;
        if (c + 1 < H.length && f[H[c + 1]] < f[H[c]]) c++;
        if (f[H[p]] <= f[H[c]]) break;
        [H[p], H[c]] = [H[c], H[p]];
        p = c;
      }
    }
    return top;
  }
  step(): void {
    const S = this.S;
    while (this.heap.length) {
      const i = this.pop();
      if (this.shut[i]) continue;
      this.shut[i] = true;
      const x = this.x[i], y = this.y[i], z = this.z[i];
      if (Math.abs(x - this.to.x) < 1.05 && Math.abs(z - this.to.z) < 1.05 && Math.abs(y - this.to.y) < 1.5) return this.finish(i, true);
      if (++this.n > CAP) return this.finish(this.best, false);
      for (const [dx, dz, l] of D) {
        const nx = x + dx, nz = z + dz;
        if (Math.abs(nx) > HALF - 6 || Math.abs(nz) > HALF - 6) continue;
        let ny = S.floorAt(nx, nz, y + 0.95, 0.12).y, c = l;
        if (ny > y + 0.65) c += 0.3;
        if (S.clear(nx, ny, nz, 0.3, 1.6, true)) {
          const d = ny - y;
          if (d < -9) continue;
          if (d < -1) c += 0.5 - d * 0.25;
        } else {
          if (dx && dz) continue;
          ny = S.floorAt(nx, nz, y + 2.25, 0.12).y;
          if (ny < y + 0.6 || !S.clear(nx, ny, nz, 0.3, 1.6, true) || !S.clear(x, ny, z, 0.2, 1.1, true)) continue;
          c += 2.6;
        }
        if (ny < -0.9) (c *= 2.6), (ny = -1.1);
        this.node(nx, ny, nz, this.g[i] + c, i);
      }
      return;
    }
    this.finish(this.best, false);
  }
  private finish(i: number, ok: boolean) {
    this.done = true;
    this.ok = ok;
    for (let k = i; k >= 0; k = this.from[k]) this.path.push({ x: this.x[k], y: this.y[k], z: this.z[k] });
    this.path.reverse();
    if (ok) this.path.push(this.to);
    this.at.clear();
    this.heap = [];
  }
}
export class Nav {
  private q: Search[] = [];
  private S: Solids;
  constructor(S: Solids) {
    this.S = S;
  }
  find(a: Pt, to: Pt): Search {
    const s = new Search(this.S, a, to);
    this.q.push(s);
    return s;
  }
  step(n: number) {
    while (n-- > 0 && this.q.length) {
      this.q[0].step();
      if (this.q[0].done) this.q.shift();
      // take turns, so one long search doesn't hold up the rest
      else if (n % 24 === 0 && this.q.length > 1) this.q.push(this.q.shift()!);
    }
  }
  get waiting() {
    return this.q.length;
  }
}
