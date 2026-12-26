import { KIND, type Ctx } from '../ctx';
/** A way on foot over a few dozen metres, for a passenger: round cars, walls, posts and tables, along the pavement rather than the roadway. Squares of half a metre, worked out once when it is needed */
export interface Foot { x: number; y: number; z: number; /** on the roadway */ road: boolean }
export const WALK = new Set<number>([KIND.sidewalk, KIND.paver, KIND.concrete, KIND.path, KIND.wood]), ROAD = new Set<number>([KIND.asphalt, KIND.bridge, KIND.parking]);
const S = .5;
/** nothing solid within r metres of a place (y = the ground there), cars that stand or drive there included */
export function roomy(c: Ctx, x: number, z: number, y: number, r = .32, cars = true): boolean {
  let ok = true; c.solids.near(x, z, r + .8, (x0, z0, x1, z1, y0, y1) => { if (!ok || y1 < y + .25 || y0 > y + 1.7) return; const ux = x1 - x0, uz = z1 - z0, k = Math.max(0, Math.min(1, ((x - x0) * ux + (z - z0) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(x0 + ux * k - x, z0 + uz * k - z) < r) ok = false; }, (a, b, rad, y0, y1) => { if (y1 > y + .25 && y0 < y + 1.7 && Math.hypot(a - x, b - z) < rad + r - .06) ok = false; });
  if (ok && cars) for (const m of c.movers.near(x, z, 9)) { if (m.kind === 'person' || Math.abs(m.y - y) > 2.5) continue; const s = Math.sin(m.yaw), k = Math.cos(m.yaw), dx = x - m.x, dz = z - m.z; if (Math.abs(dx * k - dz * s) < m.hw + r - .04 && Math.abs(dx * s + dz * k) < m.hl + r) return false; } return ok;
}
/** pavement with room to stand, not on the very edge of the kerb */
function stand(c: Ctx, x: number, z: number, y: number, kind: number) { if (!WALK.has(kind)) return false; for (const [a, b] of [[.65, 0], [-.65, 0], [0, .65], [0, -.65]]) { const g = c.ground.at(x + a, z + b, y); if (!g || ROAD.has(g.kind) || g.kind === KIND.curb || Math.abs(g.y - y) > .4) return false; } return roomy(c, x, z, y, .5); }
/** from a to `to`, or (without) to the nearest pavement. null = there is no way within `reach` metres */
export function footpath(c: Ctx, a: { x: number; y: number; z: number }, to: { x: number; z: number } | null, reach = 34): Foot[] | null {
  const n = Math.ceil(reach / S), W = 2 * n + 1, id = (i: number, j: number) => (j + n) * W + i + n, cost = new Map<number, number>(), prev = new Map<number, number>(), at = new Map<number, Foot & { kind: number }>(), done = new Set<number>(), heap: [number, number][] = [];
  const push = (f: number, k: number) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], e = heap.pop()!; if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; for (const q of [2 * i + 1, 2 * i + 2]) if (q < heap.length && heap[q][0] < heap[m][0]) m = q; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  const h = (x: number, z: number) => (to ? Math.hypot(to.x - x, to.z - z) : 0), s0 = id(0, 0), g0 = c.ground.at(a.x, a.z, a.y + .3); if (!g0) return null; at.set(s0, { x: a.x, y: g0.y, z: a.z, road: ROAD.has(g0.kind), kind: g0.kind }); cost.set(s0, 0); push(h(a.x, a.z), s0); let end = -1, steps = 0;
  while (heap.length && steps++ < 9000) {
    const [, k] = pop(); if (done.has(k)) continue; done.add(k); const p = at.get(k)!; if (to ? Math.hypot(to.x - p.x, to.z - p.z) < S * .8 : stand(c, p.x, p.z, p.y, p.kind)) { end = k; break; }
    const i0 = k % W - n, j0 = Math.floor(k / W) - n; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j) continue; const I = i0 + i, J = j0 + j; if (Math.abs(I) > n || Math.abs(J) > n) continue; const q = id(I, J); if (done.has(q)) continue; let t = at.get(q); if (!t) { const x = a.x + I * S, z = a.z + J * S, g = c.ground.at(x, z, p.y + .3); if (!g || g.kind === KIND.water || Math.abs(g.y - p.y) > .42 || (!roomy(c, x, z, g.y) && (I * I + J * J > 4 || !roomy(c, x, z, g.y, .1)))) { done.add(q); continue; } at.set(q, t = { x, y: g.y, z, road: ROAD.has(g.kind), kind: g.kind }); } const w = cost.get(k)! + Math.hypot(i, j) * S * (t.road ? 2 : WALK.has(t.kind) ? 1 : 1.25); if (w < (cost.get(q) ?? 1e9)) { cost.set(q, w); prev.set(q, k); push(w + h(t.x, t.z), q); } }
  }
  if (end < 0) return null; const l: Foot[] = [at.get(end)!]; for (let k = end; prev.has(k);) { k = prev.get(k)!; l.push(at.get(k)!); } l.reverse(); if (to) l.push({ ...l[l.length - 1], x: to.x, z: to.z });
  // straight where the way is clear, instead of from square to square
  const o = [l[0]]; for (let i = 0; i < l.length - 1;) { let j = Math.min(l.length - 1, i + 24); for (; j > i + 1; j--) { const p = l[i], q = l[j], L = Math.hypot(q.x - p.x, q.z - p.z), m = Math.ceil(L / .4); let ok = true, road = 0; for (let r = 1; r < m && ok; r++) { const x = p.x + (q.x - p.x) * r / m, z = p.z + (q.z - p.z) * r / m, g = c.ground.at(x, z, p.y + .3); if (!g || !roomy(c, x, z, g.y)) ok = false; else if (ROAD.has(g.kind)) road += L / m; } if (ok) { let was = 0; for (let r = i + 1; r <= j; r++) if (l[r].road) was += Math.hypot(l[r].x - l[r - 1].x, l[r].z - l[r - 1].z); if (road <= was + .5) break; } } o.push(l[j]); i = j; }
  return o;
}
