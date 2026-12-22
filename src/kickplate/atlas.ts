import type { Building } from './building.ts';

/**
 * Where each side of each wall and floor has its light written in the building's baked picture (tools/kickplate/blend/
 * bake.py). Worked out the same way by the game and by what bakes it, from the plan alone, so nothing has to be stored.
 */
export const TPM = 26, PAD = 4, AW = 2048;
export interface Patch { x: number; y: number; w: number; h: number }
/** patches by panel, then by side (0 the low one, 1 the high one) */
export interface Atlas { w: number; h: number; at: [Patch | null, Patch | null][] }

export function atlas(b: Building): Atlas {
  const all: (Patch & { p: number; s: number })[] = [];
  b.panels.all.forEach((p, k) => { for (const s of [0, 1]) all.push({ p: k, s, x: 0, y: 0, w: Math.ceil(p.nu * 0.1 * TPM) + PAD * 2, h: Math.ceil(p.nv * 0.1 * TPM) + PAD * 2 }); });
  // the under side of the ground and the top of the roof are never seen
  const skip = (q: { p: number; s: number }) => { const p = b.panels.all[q.p]; return p.ax === 1 && ((p.c < 0 && q.s === 0) || (p.c > 6 && q.s === 1)); };
  let x = 0, y = 0, row = 0;
  for (const q of all.filter((e) => !skip(e)).sort((a, c) => c.h - a.h || c.w - a.w || a.p - c.p || a.s - c.s)) {
    if (x + q.w > AW) { x = 0; y += row; row = 0; }
    q.x = x; q.y = y;
    x += q.w;
    row = Math.max(row, q.h);
  }
  const at = b.panels.all.map(() => [null, null] as [Patch | null, Patch | null]);
  // (what is never seen has no place, and must not be given somebody else's)
  for (const q of all) if (!skip(q)) at[q.p][q.s] = { x: q.x, y: q.y, w: q.w, h: q.h };
  return { w: AW, h: Math.ceil((y + row) / 64) * 64, at };
}
