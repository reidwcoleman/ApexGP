import type { Ctx } from './ctx';
import { ROOT } from './bx';
import { bring } from './packs';
/** Files of the way ahead, asked for long before the ground, the plants or the lamps want them: along the GPS line if one is set, else straight on. The parts themselves only look a second or two ahead, which on a slow line is too late at the end of a causeway, or where the bridge from the Keys comes down into the city.
 *  What is fetched lies in the browser's cache until its part asks for it; nothing is unpacked here */
const STEP = 128, SECONDS = 26, AT_ONCE = 5; let list: { p: Set<string>; t: Set<string> } | null = null, t = 0, last = [0, 0]; const asked = new Set<string>();
/** places the car will come by, nearest first, and how wide the city is wanted there */
function* ahead(c: Ctx): Generator<[number, number, number]> {
  const f = c.focus, v = Math.hypot(f.vx, f.vz), reach = Math.min(2600, Math.max(600, v * SECONDS)), r = c.sys.player?.route as { p?: ArrayLike<number> } | null | undefined, p = r?.p; if (p && p.length > 5) {
    let at = 0, best = 1e9; for (let i = 0; i < p.length; i += 3) { const d = (p[i] - f.x) ** 2 + (p[i + 2] - f.z) ** 2; if (d < best) { best = d; at = i; } } if (best < 160 * 160) { let gone = 0, next = STEP; for (let i = at + 3; i < p.length && gone < reach; i += 3) { gone += Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]); if (gone >= next) { next = gone + STEP; yield [p[i], p[i + 2], 260]; } } return; } }
  if (v < 4) return; for (let s = STEP * 2; s < reach; s += STEP) yield [f.x + f.vx / v * s, f.z + f.vz / v * s, 200 + s * .16]; }
/** `have`: the squares of 256 m there are (sys/ground.ts) */
export function trail(c: Ctx, have: Set<string>, dt: number) {
  if ((t -= dt) > 0 || !document.body.dataset.ready) return; t = .5; if (!list) { list = { p: new Set(), t: new Set() }; void fetch(ROOT + 'props/t/list.json').then((r) => r.json()).then((l) => { for (const s of ['p', 't'] as const) for (const [i, j] of l[s] ?? []) list![s].add(`${i}_${j}`); }).catch(() => {}); return; }
  /* (put somewhere else: the parts load round the new place by themselves) */ const f = c.focus, jump = Math.hypot(f.x - last[0], f.z - last[1]) > 300; last = [f.x, f.z]; if (jump) return; const out: string[] = [], want = (n: string) => { if (asked.has(n)) return; asked.add(n); out.push(n); };
  for (const [x, z, w] of ahead(c)) { const each = (size: number, r: number, f: (k: string, i: number, j: number) => void) => { for (let j = Math.floor((z - r) / size); j <= Math.floor((z + r) / size); j++) for (let i = Math.floor((x - r) / size); i <= Math.floor((x + r) / size); i++) f(`${i}_${j}`, i, j); };
    each(256, w, (k, i, j) => { if (!have.has(k)) return; want(`ground/l_${i >> 3}_${j >> 3}.binz`); want(`geo/g_${k}.binz`); }); each(1024, w, (k) => { if (list!.t.has(k)) want(`props/t/t_${k}.binz`); }); each(512, w * .8, (k) => { if (list!.p.has(k)) want(`props/t/p_${k}.binz`); }); if (out.length >= AT_ONCE) break; }
  if (out.length) bring(out); }
