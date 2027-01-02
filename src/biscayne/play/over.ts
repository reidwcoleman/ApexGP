import type { Ctx } from '../ctx';
import { CELL, ck, ROW, type Kind } from '../props/scatter';
/** What hangs over the pavement and is no wall: parasols, awnings, boards over shops, low crowns of trees. Cars and people pass under it; the camera must not hang in it.
 *  A volume = middle, direction, half sizes across it, lower and upper edge */
export interface Vol { x: number; z: number; ux: number; uz: number; a: number; b: number; y0: number; y1: number; /** melts away before the eye by itself (props/mats.ts) */ melts: boolean }
/** where the cloth begins, by kind of thing: half width, lower edge, upper edge (metres at size 1) */
const HANG: Record<string, [number, number, number]> = { umbrella_cafe: [1.5, 2.12, 2.95], umbrella_beach: [1.1, 1.8, 2.5], tree_seagrape: [2.1, 1.9, 4.9], tree_oak_a: [5.6, 3.6, 10.5], tree_oak_b: [4.6, 3.1, 9], tree_gumbo: [4.4, 3.7, 11.5], tree_fig: [8, 4.2, 13] };
const V: Vol[] = [], pool: Vol[] = [];
const put = (x: number, z: number, ux: number, uz: number, a: number, b: number, y0: number, y1: number, melts: boolean) => { const v = pool[V.length] ??= {} as Vol; v.x = x; v.z = z; v.ux = ux; v.uz = uz; v.a = a; v.b = b; v.y0 = y0; v.y1 = y1; v.melts = melts; V.push(v); };
/** all of it within r metres; the list is used again by the next call */
export function hanging(c: Ctx, x: number, z: number, r: number): Vol[] {
  V.length = 0; const S = c.sys.props?.scatter as { cells: Map<number, [Kind, Int32Array][]> } | undefined, R = r + 8;
  if (S) for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) for (const [k, l] of S.cells.get(ck(i, j)) ?? []) { const h = HANG[k.name]; if (!h) continue; for (const n of l) { if (!k.on[n]) continue; const o = n * ROW, a = k.rows, s = a[o + 3], w = h[0] * s; if (Math.abs(a[o] - x) > r + w || Math.abs(a[o + 2] - z) > r + w) continue; put(a[o], a[o + 2], 1, 0, w, w, a[o + 1] + h[1] * s, a[o + 1] + h[2] * s, true); } }
  for (const a of (c.sys.buildings?.over as Map<number, number[]> | undefined)?.values() ?? []) for (let i = 0; i < a.length; i += 8) { if (Math.abs(a[i] - x) > r + a[i + 4] + 2 || Math.abs(a[i + 1] - z) > r + a[i + 4] + 2) continue; const d = a[i + 5] / 2; /* (out of the wall = (-uz, ux), see Frame) */ put(a[i] - a[i + 3] * d, a[i + 1] + a[i + 2] * d, a[i + 2], a[i + 3], a[i + 4], d, a[i + 6], a[i + 7], false); }
  return V;
}
type P3 = { x: number; y: number; z: number };
/** the sight line from a (at the car) to b (the eye): `y` = how high the eye may be to look under all that hangs there (99 = nothing in the way), `t` = share of the way before the first of it.
 *  `lowest` = the eye may not be lower than this; what cannot be looked under shuts the way. `eyeOnly` = canvas between car and eye does not matter (it melts), only the eye itself must be out of it */
export function under(c: Ctx, a: P3, b: P3, lowest: number, pad = .45, eyeOnly = false): { y: number; t: number } {
  const o = { y: 99, t: 1 }, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < .2) return o;
  for (const v of hanging(c, (a.x + b.x) / 2, (a.z + b.z) / 2, L / 2 + pad)) {
    const px = a.x - v.x, pz = a.z - v.z, u = px * v.ux + pz * v.uz, w = -px * v.uz + pz * v.ux, du = dx * v.ux + dz * v.uz, dw = -dx * v.uz + dz * v.ux; let t0 = 0, t1 = 1;
    for (const [p, q] of [[-du, u + v.a + pad], [du, v.a + pad - u], [-dw, w + v.b + pad], [dw, v.b + pad - w]]) { if (Math.abs(p) < 1e-9) { if (q < 0) t1 = -1; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } }
    if (t1 <= t0 || (eyeOnly && v.melts && t1 < 1)) continue; const h = b.y - a.y, ya = a.y + h * t0, yb = a.y + h * t1; if (Math.max(ya, yb) < v.y0 - .25 || Math.min(ya, yb) > v.y1 + .25) continue; if (a.y > v.y0 - .1) continue; /* (the car itself is up there) */
    const y = a.y + (v.y0 - .3 - a.y) / Math.max(t1, .2); if (y >= lowest) o.y = Math.min(o.y, y); else o.t = Math.min(o.t, Math.max(.3, t0));
  }
  return o;
}
