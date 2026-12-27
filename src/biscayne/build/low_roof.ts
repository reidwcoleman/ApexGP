import { LAYER as L, type RGB } from './types';
import type { Frame } from './geom';
import type { Style } from './style';
import type { Out } from './fronts';
import { hash } from './low_style';
import { BLACK, GREY, STEEL, pl, tube, wallTone } from './low_kit';
/** Flat roofs of low houses from above: mended bitumen, tar round the edge, ponds that have dried, wires, roof lights, panels. `spot(k, r)` = a free place at least r from everything else */
export function lowRoof(o: Out, s: Style, A: number, spot: (k: number, rad: number) => Frame | null) {
  if (!s.low || s.cap !== 'flat') return; const g = o.g, y = s.roofY, R = (k: number, j = 0) => hash(s.b.seed, 850 + k, j), c = s.roof.c, box = s.runs[0].path.frame(0, Math.min(1, s.runs[0].path.L));
  // tar where the roof turns up into the parapet
  if (s.par > .25) for (const r of s.runs) { const p = r.path, q = p.cuts(0, p.L); g.use({ l: L.membrane, c: wallTone(c, .5) }).shade(.8, .9); for (let i = 0; i < q.length - 1; i++) { const a = p.at(q[i], -.235), b = p.at(q[i + 1], -.235), d = p.at(q[i], -.62), e = p.at(q[i + 1], -.62), h = Math.min(.24, s.par * .5); g.quad([b[0], y, b[1]], [a[0], y, a[1]], [a[0], y + h, a[1]], [b[0], y + h, b[1]]); if (q[i + 1] - q[i] > 1.4) g.quad([a[0], y + .014, a[1]], [b[0], y + .014, b[1]], [e[0], y + .014, e[1]], [d[0], y + .014, d[1]]); } g.shade(); }
  void box; const n = Math.min(9, 2 + Math.floor(A / 70)); for (let i = 0; i < n; i++) { const w = 1 + R(1, i) * 3, d = .5 + R(2, i) * 1.4, f = spot(400 + i, .3), t = R(3, i); if (!f) continue; const m: RGB = t < .45 ? wallTone(c, .58) : t < .75 ? wallTone(c, .8) : [222, 221, 214]; g.use({ l: L.membrane, c: m }); const p = f.at(-w / 2, y + .02, d / 2), q = f.at(w / 2, y + .02, d / 2), e = f.at(w / 2, y + .02, -d / 2), h = f.at(-w / 2, y + .02, -d / 2); g.quad(p, q, e, h); }
  if (A > 90 && R(4) < .45) { const f = spot(420, 1); if (f) { g.use(GREY).shade(.8, 1, .2, .1); f.box(g, -.75, .75, y, y + .28, -.5, .5, 59); g.use(pl([150, 178, 186], 235)); f.box(g, -.68, .68, y + .28, y + .36, -.43, .43, 59); g.shade(); } }
  if (A > 160 && R(5) < .24) { const f = spot(421, 2.6); if (f) for (let i = 0; i < 6; i++) { const u = -3 + (i % 3) * 1.08, d = i < 3 ? -1.5 : .55, a = f.at(u, y + .2, d + 1.6), b = f.at(u + 1.02, y + .2, d + 1.6), e = f.at(u + 1.02, y + .72, d), h = f.at(u, y + .72, d); g.use(pl([24, 32, 52], 225)); g.quad(a, b, e, h); g.use(STEEL); g.quad(b, a, h, e); f.box(g, u + .1, u + .16, y, y + .66, d + .02, d + .08, 57); f.box(g, u + .86, u + .92, y, y + .66, d + .02, d + .08, 57); } }
  if (o.near) { const a = spot(422, .4), b = spot(423, .4); if (a && b) { const P: [number, number, number][] = [[a.x, y + .07, a.z], [a.x, y + .07, b.z], [b.x, y + .07, b.z]]; g.use(STEEL); tube(g, P, .03, 5); } if (R(6) < .3) { const f = spot(424, .5); if (f) { g.use(BLACK); g.post(f.x, f.z, y, y + 3.2, .022, .016, 5); for (let i = 0; i < 4; i++) f.box(g, -.5 + i * .07, .5 - i * .07, y + 2.4 + i * .2, y + 2.42 + i * .2, -.008, .008, 63); } } }
}
