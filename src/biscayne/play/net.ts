/** The lanes of the city as a graph: nearest lane, shortest way, a line to draw or follow. No three.js here: tools/biscayne/drive_test.mjs uses it too */
export interface NetData { lp: Float32Array; ls: Uint32Array; kind: Uint8Array; speed: Float32Array; left: Int32Array; right: Int32Array; road: Uint16Array; cls: Uint8Array; width: Float32Array; ns: Uint32Array; nx: Uint32Array; sig: Int32Array; stop: Uint8Array }
export interface Near { lane: number; /** index of the point before it, share of the way to the next */ i: number; k: number; x: number; y: number; z: number; yaw: number; d: number; /** metres right of the lane's middle */ off: number }
export interface Way { /** x, y, z of points */ p: number[]; lanes: number[]; length: number }
const C = 32, key = (i: number, j: number) => (i + 512) * 1024 + j + 512;
export class Net {
  n: number; len: Float32Array; private grid = new Map<number, number[]>();
  private loops: Set<number>;
  /** loops = lanes that turn round at the edge of the map: no way leads through them */
  constructor(public a: NetData, public names: string[] = [], loops: number[] = []) { this.loops = new Set(loops);
    const { lp, ls } = a; this.n = ls.length - 1; this.len = new Float32Array(this.n);
    for (let l = 0; l < this.n; l++) for (let i = ls[l]; i < ls[l + 1] - 1; i++) { const x = lp[i * 3], z = lp[i * 3 + 2], u = lp[i * 3 + 3], w = lp[i * 3 + 5]; this.len[l] += Math.hypot(u - x, w - z); const c = key(Math.floor((x + u) / 2 / C), Math.floor((z + w) / 2 / C)); const g = this.grid.get(c); if (g) g.push(l, i); else this.grid.set(c, [l, i]); }
  }
  /** the lane under a place. yaw: prefer lanes going that way; y: prefer that height (bridges) */
  near(x: number, z: number, y?: number, yaw?: number, reach = 40, ok?: (lane: number) => boolean): Near | null {
    const { lp } = this.a, r = Math.ceil(reach / C); let best: Near | null = null, score = 1e9; const ci = Math.floor(x / C), cj = Math.floor(z / C);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) { const g = this.grid.get(key(i, j)); if (g) for (let q = 0; q < g.length; q += 2) { const l = g[q], n = g[q + 1] * 3; if (ok && !ok(l)) continue; const ax = lp[n], az = lp[n + 2], ux = lp[n + 3] - ax, uz = lp[n + 5] - az, L2 = ux * ux + uz * uz || 1, k = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / L2)), px = ax + ux * k, pz = az + uz * k, d = Math.hypot(x - px, z - pz); if (d > reach) continue; const py = lp[n + 1] + (lp[n + 4] - lp[n + 1]) * k, yw = Math.atan2(ux, uz); let s = d; if (y !== undefined) s += Math.max(0, Math.abs(py - y) - 1) * 12; if (yaw !== undefined) s += (1 - Math.cos(yw - yaw)) * 6; if (s < score) { score = s; best = { lane: l, i: g[q + 1], k, x: px, y: py, z: pz, yaw: yw, d, off: -(x - px) * Math.cos(yw) + (z - pz) * Math.sin(yw) }; } } }
    return best;
  }
  name(l: number) { return this.names[this.a.road[l]] ?? ''; }
  /** the quickest way along the lanes; changing lane costs a little. null: there is none */
  way(from: Near, to: Near, limit = 200000): Way | null {
    const { a } = this, { ls, lp, ns, nx, speed, left, right } = a, tx = to.x, tz = to.z, cost = new Map<number, number>(), prev = new Map<number, number>(), heap: [number, number][] = []; const put = (f: number, l: number) => { heap.push([f, l]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, take = () => { const t = heap[0], e = heap.pop()!; if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    const h = (l: number) => { const e = (ls[l + 1] - 1) * 3; return Math.hypot(lp[e] - tx, lp[e + 2] - tz) / 28; }, done = new Set<number>(); cost.set(from.lane, 0); put(h(from.lane), from.lane); let steps = 0;
    while (heap.length && steps++ < limit) {
      const [, l] = take(); if (done.has(l)) continue; done.add(l);
      if (l === to.lane && (l !== from.lane || to.i >= from.i)) { const lanes = [l]; let q = l; while (prev.has(q)) { q = prev.get(q)!; lanes.push(q); if (q === from.lane) break; } lanes.reverse(); return this.line(lanes, from, to); }
      const c = cost.get(l)!, here = this.len[l] / Math.max(4, speed[l]), go = (m: number, w: number) => { if (m < 0 || this.loops.has(m) || (done.has(m) && m !== to.lane)) return; const k = c + w; if (k < (cost.get(m) ?? 1e9)) { cost.set(m, k); prev.set(m, l); put(k + h(m), m); } };
      for (let i = ns[l]; i < ns[l + 1]; i++) go(nx[i], here + (a.sig[l] >= 0 ? 4 : a.stop[l] ? 3 : 0)); go(left[l], 1.5); go(right[l], 1.5);
    }
    return null;
  }
  private line(lanes: number[], from: Near, to: Near): Way {
    const { lp, ls, left, right } = this.a, p: number[] = [from.x, from.y, from.z]; let at = from.i + 1, share = 0; const add = (i: number) => { const n = p.length; if (Math.hypot(lp[i * 3] - p[n - 3], lp[i * 3 + 2] - p[n - 1]) > .3) p.push(lp[i * 3], lp[i * 3 + 1], lp[i * 3 + 2]); };
    lanes.forEach((l, q) => { const next = lanes[q + 1], side = next !== undefined && (next === left[l] || next === right[l]), a = ls[l], b = ls[l + 1]; if (q) at = a + Math.round(share * (b - a - 1)); const end = next === undefined ? to.i + 1 : side ? Math.min(b, at + Math.max(1, Math.ceil((b - at) * .3))) : b; for (let i = at; i < end; i++) add(i); share = side ? Math.min(1, (end - a + 4) / Math.max(1, b - a)) : 0; });
    p.push(to.x, to.y, to.z); let length = 0; for (let i = 3; i < p.length; i += 3) length += Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]); return { p, lanes, length };
  }
  /** a wander along the lanes, `metres` long, choosing among the ways on with `pick` (0..1) */
  wander(from: Near, metres: number, pick: () => number = Math.random): Way {
    const lanes = [from.lane]; let L = this.len[from.lane]; while (L < metres) { const l = lanes[lanes.length - 1], n = this.a.ns[l + 1] - this.a.ns[l]; if (!n) break; let best = -1, s = -99; for (let i = 0; i < n; i++) { const m = this.a.nx[this.a.ns[l] + i], v = pick() + (lanes.includes(m) ? -1 : 0) + (this.a.cls[m] < 5 ? .5 : 0) - (this.loops.has(m) ? 3 : 0); if (v > s) { s = v; best = m; } } lanes.push(best); L += this.len[best]; }
    const l = lanes[lanes.length - 1], e = this.a.ls[l + 1] - 2, q = e * 3, lp = this.a.lp; return this.line(lanes, from, { lane: l, i: e, k: 1, x: lp[q + 3], y: lp[q + 4], z: lp[q + 5], yaw: 0, d: 0, off: 0 });
  }
}
