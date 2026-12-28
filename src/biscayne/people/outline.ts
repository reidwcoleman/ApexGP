import type { Ctx, Mover } from '../ctx';
import type { CarSpec } from '../cars/api';
import type { Hard } from './ragdoll';
/** The side view of every sort of car as a few points: [metres ahead of the middle of its body, height over the road], nose first. That is what a body meets. */
function lines(s: { kind?: string; id?: string; length: number; height: number }): number[] {
  const L = s.length / 2, h = s.height, id = s.id ?? '';
  if (id === 'mule') return [L, .62, L - .12, 1.10, L - .40, 1.17, L - 1.55, 1.21, L - 1.98, h - .10, L - 2.15, h, L - 2.95, h - .02, L - 3.05, 1.19, -L, 1.19];
  if (s.kind === 'hero') return id === 'brisa' ? [L, .46, L - .2, .64, L - .9, .82, L - 1.75, .93, L - 2.45, h - .02, L - 2.9, h, -L + .7, .92, -L, .84] : [L, .36, L - .22, .52, L - .85, .74, L - 1.55, .89, L - 2.4, h - .02, L - 2.9, h, -L + .9, .99, -L, .86];
  if (/scooter|motorbike/.test(id)) return [L, .7, L - .3, .95, 0, 1.05, -L, .8];
  if (/bus|boxtruck/.test(id)) return [L, h * .7, L - .12, h * .97, L - .4, h, -L, h];
  if (/van$/.test(id) && h > 2.1) return [L, .95, L - .25, 1.15, L - .75, 1.4, L - 1.3, h - .1, L - 1.8, h, -L, h];
  if (h > 1.65) return id === 'pickup' ? [L, .8, L - .2, 1.05, L - 1.35, 1.18, L - 2.05, h - .05, L - 3.1, h, L - 3.35, 1.2, -L, 1.2] : [L, .74, L - .2, .98, L - 1.3, 1.12, L - 2.05, h - .06, L - 2.6, h, -L + .3, h - .08, -L, h * .6];
  return [L, .52, L - .2, .70, L - 1.3, .92, L - 2.15, h - .03, L - 2.7, h, -L + 1.35, h - .08, -L + .75, .98, -L, .9];
}
const known = new Map<string, number[]>();
/** cars near a place, with their outlines */
export function carsNear(c: Ctx) { return (x: number, z: number, r: number): Hard[] => { const out: Hard[] = []; for (const m of c.movers.near(x, z, r)) { if (m.kind === 'person') continue; const s: CarSpec | undefined = m.kind === 'player' ? c.sys.player?.spec : m.tag?.spec, k = s?.id ?? `${m.hl.toFixed(1)}`; let t = known.get(k); if (!t) known.set(k, t = lines(s ?? { length: m.hl * 2, height: 1.46 })); out.push({ m, top: t }); } return out; }; }
