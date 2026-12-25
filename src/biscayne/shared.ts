import type { Ground, Hit, Lamps, Mover, Movers, Solids } from './ctx';
/** the plain shared services: solids and movers in hash grids, ground from triangles, an event bus */
const C = 16, key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
export function makeSolids(): Solids {
  const groups = new Map<string, { w?: Float32Array; p?: Float32Array; cells: number[] }>(), grid = new Map<number, { k: string; g: { w?: Float32Array; p?: Float32Array }; wi: number[]; pi: number[] }[]>();
  const put = (k: string, g: any, i: number, j: number, wall: boolean, n: number) => { const h = key(i, j); let l = grid.get(h); if (!l) grid.set(h, l = []); let e = l.find((x) => x.g === g); if (!e) { l.push(e = { k, g, wi: [], pi: [] }); g.cells.push(h); } (wall ? e.wi : e.pi).push(n); };
  const S: Solids = {
    addWalls(k, w) { const g = { w, cells: [] as number[] }; groups.set(k, g); for (let n = 0; n < w.length; n += 6) { const x0 = w[n], z0 = w[n + 1], x1 = w[n + 2], z1 = w[n + 3], L = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.ceil(L / (C * .5))); let li = NaN, lj = NaN; for (let s = 0; s <= m; s++) { const i = Math.floor((x0 + (x1 - x0) * s / m) / C), j = Math.floor((z0 + (z1 - z0) * s / m) / C); if (i !== li || j !== lj) { put(k, g, i, j, true, n); li = i; lj = j; } } } },
    addPosts(k, p) { const g = { p, cells: [] as number[] }; groups.set(k, g); for (let n = 0; n < p.length; n += 6) put(k, g, Math.floor(p[n] / C), Math.floor(p[n + 1] / C), false, n); },
    remove(k) { const g = groups.get(k); if (!g) return; groups.delete(k); for (const h of new Set(g.cells)) { const l = grid.get(h); if (l) { const m = l.filter((e) => e.g !== g); m.length ? grid.set(h, m) : grid.delete(h); } } },
    near(x, z, r, wall, post) { for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const l = grid.get(key(i, j)); if (l) for (const e of l) { const w = e.g.w, p = e.g.p; if (w) for (const n of e.wi) wall(w[n], w[n + 1], w[n + 2], w[n + 3], w[n + 4], w[n + 5]); if (p) for (const n of e.pi) if (!Number.isNaN(p[n])) post(p[n], p[n + 1], p[n + 2], p[n + 3], p[n + 4], p[n + 5], e.k, n / 6); } } },
  }; return S;
}
/** movers move all the time, so the grid is rebuilt at the first question of a frame (call `turn()` once a frame) */
export function makeMovers(): Movers & { turn(): void } {
  const all = new Set<Mover>(), grid = new Map<number, Mover[]>(), S = 24; let stale = true;
  const build = () => { grid.clear(); stale = false; for (const m of all) { const h = key(Math.floor(m.x / S), Math.floor(m.z / S)); const l = grid.get(h); l ? l.push(m) : grid.set(h, [m]); } };
  return { all, turn() { stale = true; }, near(x, z, r) { if (stale) build(); const o: Mover[] = []; for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) for (let j = Math.floor((z - r) / S); j <= Math.floor((z + r) / S); j++) { const l = grid.get(key(i, j)); if (l) for (const m of l) if ((m.x - x) ** 2 + (m.z - z) ** 2 < r * r) o.push(m); } return o; } };
}
/** triangles of the ground, tile by tile (world coordinates), asked from above */
export function makeGround(): Ground & { add(k: string, x0: number, z0: number, size: number, pos: Float32Array, idx: Uint32Array | Uint16Array, kind: Uint8Array /* per triangle */): void; remove(k: string): void } {
  const N = 64, tiles = new Map<string, { x0: number; z0: number; s: number; pos: Float32Array; idx: Uint32Array | Uint16Array; kind: Uint8Array; start: Uint32Array; list: Uint32Array }>(), byCell = new Map<number, string>(); let size = 256;
  return {
    add(k, x0, z0, s, pos, idx, kind) { size = s; const cnt = new Uint32Array(N * N + 1), box = (t: number) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let v = 0; v < 3; v++) { const p = idx[t * 3 + v] * 3; a = Math.min(a, pos[p]); b = Math.max(b, pos[p]); c = Math.min(c, pos[p + 2]); d = Math.max(d, pos[p + 2]); } const f = (q: number) => Math.max(0, Math.min(N - 1, Math.floor(q / s * N))); return [f(a - x0), f(b - x0), f(c - z0), f(d - z0)]; };
      const T = idx.length / 3; for (let t = 0; t < T; t++) { const [a, b, c, d] = box(t); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) cnt[j * N + i + 1]++; } for (let i = 0; i < N * N; i++) cnt[i + 1] += cnt[i]; const at = cnt.slice(), list = new Uint32Array(cnt[N * N]); for (let t = 0; t < T; t++) { const [a, b, c, d] = box(t); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) list[at[j * N + i]++] = t; }
      tiles.set(k, { x0, z0, s, pos, idx, kind, start: cnt, list }); byCell.set(key(Math.round(x0 / s), Math.round(z0 / s)), k); },
    remove(k) { const t = tiles.get(k); if (t) { tiles.delete(k); byCell.delete(key(Math.round(t.x0 / t.s), Math.round(t.z0 / t.s))); } },
    loaded(x, z) { return byCell.has(key(Math.floor(x / size), Math.floor(z / size))); },
    at(x, z, near) { const n = byCell.get(key(Math.floor(x / size), Math.floor(z / size))), t = n && tiles.get(n); if (!t) return null; const i = Math.min(N - 1, Math.floor((x - t.x0) / t.s * N)), j = Math.min(N - 1, Math.floor((z - t.z0) / t.s * N)), c = j * N + i, p = t.pos; let best: Hit | null = null, score = 1e9; const top = near === undefined ? 1e9 : near + 1.2;
      for (let q = t.start[c]; q < t.start[c + 1]; q++) { const f = t.list[q], a = t.idx[f * 3] * 3, b = t.idx[f * 3 + 1] * 3, d = t.idx[f * 3 + 2] * 3, ax = p[a], az = p[a + 2], ux = p[b] - ax, uz = p[b + 2] - az, vx = p[d] - ax, vz = p[d + 2] - az, det = ux * vz - uz * vx; if (Math.abs(det) < 1e-9) continue; const wx = x - ax, wz = z - az, s = (wx * vz - wz * vx) / det, r = (ux * wz - uz * wx) / det; if (s < -1e-4 || r < -1e-4 || s + r > 1.0002) continue;
        const uy = p[b + 1] - p[a + 1], vy = p[d + 1] - p[a + 1], y = p[a + 1] + s * uy + r * vy, sc = near === undefined ? -y : y > top ? 1e6 + y - top : top - y; if (sc < score) { score = sc; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1) || 1; best = { y, nx: nx / L, ny: ny / L, nz: nz / L, kind: t.kind[f] }; } }
      return best; },
  };
}
export function makeLamps(): Lamps & { list: Set<any> } { const list = new Set<any>(); return { list, add(l) { const h: any = { on: undefined, night: true, ...l, remove() { list.delete(h); } }; list.add(h); return h; } }; }
