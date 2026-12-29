import { LAYER as L, type Paint, type RGB } from './types';
import type { Frame } from './geom';
import { hash } from './low_style';
import type { K } from './keys_home';
/** THE KEYS, what years and water have done to what people built (keys_home.ts).
 *  THE LINE: a storm surge stood here some years ago. Everything low still carries its mark at one height of the world, level while the ground is not: a thin line of silt, soft above, hard below, broken up; under it everything is a little greyer and dirtier. The same numbers stand in the other parts of the Keys. */
export const LINE = 2.2, SILT: RGB = [118, 101, 82], DUST: RGB = [203, 192, 168];
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const below = (c: RGB): RGB => [c[0] * .86, c[1] * .843, c[2] * .81];
/** the south side bleaches, the north side stays damp and turns a little green */
export function weather(p: Paint, f: Frame): Paint { if (f.nz > .35) { const g = (p.c[0] + p.c[1] + p.c[2]) / 3; return { ...p, c: mixc(p.c, [g, g, g], .14 * f.nz).map((v) => Math.min(246, v * (1 + .06 * f.nz))) as RGB }; } return f.nz < -.35 ? { ...p, c: mixc(p.c, [112, 118, 98], .11 * -f.nz) } : p; }
/** a piece of wall from a to b, weathered from the ground up: coral dust thrown up by the rain (.3 m), the line at 2.20, greyer under it */
export function skinned(q: K, f: Frame, a: number, b: number, y0: number, y1: number, p: Paint, d = 0) {
  if (b - a < .005 || y1 - y0 < .005) return; const { g, B } = q, ao = (y: number) => y < B + .9 ? .84 + .16 * Math.max(0, (y - B) / .9) : 1;
  const put = (u0: number, u1: number, v0: number, v1: number, c: RGB) => { g.use({ ...p, c }).shade(ao(v0), ao(v1), v0 < B + .35 ? .07 : .02, .02); f.face(g, u0, u1, v0, v1, d); };
  if (y0 >= LINE + .06 && y0 >= B + .45) { put(a, b, y0, y1, p.c); return; }
  const sx = Math.round(f.x * 7), sz = Math.round(f.z * 7), stone = p.l === L.concrete;
  for (let i = Math.floor(a / 1.5); i * 1.5 < b - .005; i++) { const u0 = Math.max(a, i * 1.5), u1 = Math.min(b, i * 1.5 + 1.5), h = hash(sx + i, sz, 1), h2 = hash(sx + i, sz, 2), h3 = hash(sx + i, sz, 3), ly = LINE + (h - .5) * .03, sp = B + .27 + (h2 - .5) * .13;
    const ys = [y0, sp, ly - .012, ly + .018, ly + .055, y1].filter((y) => y >= y0 && y <= y1).sort((m, n) => m - n);
    for (let j = 0; j + 1 < ys.length; j++) { const v0 = ys[j], v1 = ys[j + 1]; if (v1 - v0 < .003) continue; const m = (v0 + v1) / 2; let c = m < ly - .012 ? below(p.c) : m < ly + .018 ? (h3 < .14 ? below(p.c) : mixc(below(p.c), SILT, .45 + (h3 - .57) * .24)) : m < ly + .055 ? mixc(p.c, SILT, h3 < .14 ? 0 : .13) : p.c; if (m < sp) c = mixc(c, DUST, stone ? .2 : .34); put(u0, u1, v0, v1, c); } } }
/** a box that may stand in the water of that year: the part below the line is greyer */
export function tbox(q: K, f: Frame, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, faces: number, p: Paint) {
  const { g } = q; if (y0 < LINE && y1 > LINE) { g.use({ ...p, c: below(p.c) }).shade(.9, 1, .2, .08); f.box(g, u0, u1, y0, LINE, d0, d1, faces & ~2); g.use(p).shade(.95, 1, .08, .1); f.box(g, u0, u1, LINE, y1, d0, d1, faces & ~4); } else { g.use(y1 <= LINE ? { ...p, c: below(p.c) } : p).shade(.93, 1, .12, .1); f.box(g, u0, u1, y0, y1, d0, d1, faces); } }
