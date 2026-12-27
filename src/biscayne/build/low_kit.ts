import { LAYER as L, type Paint, type RGB } from './types';
import { Path, type Frame, type Sign, type Solid, type V3 } from './geom';
import { triangles } from './style';
import DC from './low_decals.json';
import { hash } from './low_style';
/** Small parts that hang on low houses: pipes, boxes with machines in them, vents, round-ended ledges, stains and notices (low.webp, mode 4 of the sign material). */
export const D = DC as unknown as Record<string, number[][]>;
const paint = (l: number, c: RGB, g = 0, e = 0): Paint => ({ l, c, e, g });
export const pl = (c: RGB, g = 40, e = 0): Paint => paint(L.plain, c, g, e), STEEL = pl([146, 150, 152], 150), BLACK = pl([34, 36, 38], 80), GREY = pl([158, 161, 160], 50), LOUVRE = paint(L.grille, [206, 205, 198]), PALE = pl([226, 224, 216], 30), HOLE = pl([16, 16, 17], 0), GOLD = pl([255, 214, 150], 0, 190);
/** pieces of the relief picture: u0, v at the top, u1, v at the foot */
export const RELIEF = { frieze: [0, 0, 1, .25], fountain: [0, .25, .5, .75], sunrise: [.5, .25, 1, .75], vent: [0, .76, .487, .995], chevron: [.52, .76, 1, .995] } as const;
/** a round pipe along points, r metres thick */
export function tube(g: Solid, P: V3[], r: number, n = 6) {
  for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; const l = Math.hypot(x, y, z); if (l < 1e-3) continue; x /= l; y /= l; z /= l; const e = i ? r * .7 : 0, h = i < P.length - 2 ? r * .7 : 0; let ux = Math.abs(y) > .9 ? 1 : -z, uy = 0, uz = Math.abs(y) > .9 ? 0 : x; const m = Math.hypot(ux, uz) || 1; ux /= m; uz /= m; const d = ux * x + uz * z; ux -= d * x; uy -= d * y; uz -= d * z; const vx = y * uz - z * uy, vy = z * ux - x * uz, vz = x * uy - y * ux, s = g.nv;
    for (let k = 0; k <= n; k++) { const t = k / n * 6.28318, c = Math.cos(t), q = Math.sin(t), nx = ux * c + vx * q, ny = uy * c + vy * q, nz = uz * c + vz * q; g.p(a[0] - x * e + nx * r, a[1] - y * e + ny * r, a[2] - z * e + nz * r, nx, ny, nz, t * r, 0, 0); g.p(b[0] + x * h + nx * r, b[1] + y * h + ny * r, b[2] + z * h + nz * r, nx, ny, nz, t * r, l, 1); }
    for (let k = 0; k < n; k++) { const q = s + k * 2; g.tri(q, q + 3, q + 1); g.tri(q, q + 2, q + 3); } } }
export const pipe = (g: Solid, f: Frame, P: number[][], r: number, n = 6) => tube(g, P.map((p) => f.at(p[0], p[1], p[2])), r, n);
/** flat round plate on the wall */
export function disc(g: Solid, f: Frame, u: number, y: number, d: number, R: number, n = 12, k = 1) { const c = f.at(u, y, d), s = g.p(c[0], c[1], c[2], f.nx, 0, f.nz, u, y, .5); for (let i = 0; i <= n; i++) { const a = i / n * 6.28318, p = f.at(u + Math.cos(a) * R, y + Math.sin(a) * R * k, d); g.p(p[0], p[1], p[2], f.nx, 0, f.nz, u + Math.cos(a) * R, y + Math.sin(a) * R, .5); } for (let i = 1; i <= n; i++) g.tri(s, s + i, s + i + 1); }
/** a round moulding: outer radius R, w wide, standing h out of the wall */
export function ring(g: Solid, f: Frame, u: number, y: number, d: number, R: number, w: number, h: number, n = 16) { for (let i = 0; i < n; i++) { const a = i / n * 6.28318, b = (i + 1) / n * 6.28318, q = (t: number, r: number, e: number) => f.at(u + Math.cos(t) * r, y + Math.sin(t) * r, d + e), m = R - w; g.quad(q(a, m, h), q(a, R, h), q(b, R, h), q(b, m, h)); g.quad(q(a, R, h), q(a, R, 0), q(b, R, 0), q(b, R, h)); g.quad(q(b, m, h), q(b, m, 0), q(a, m, 0), q(a, m, h)); } }
/** a slab that reaches out of the wall with round corners and a soft edge: brows, canopies */
export function shelf(g: Solid, f: Frame, c: number, hw: number, y: number, th: number, out: number, R: number, n = 4) {
  const p: number[] = [], A = (u: number, d: number) => { const v = f.at(u, 0, d); p.push(v[0], v[2]); }, r = Math.min(R, hw, out); A(c - hw, 0); if (out > r + .01) A(c - hw, out - r); for (let q = out > r + .01 ? 1 : 1; q <= n; q++) { const a = q / n * 1.5708; A(c - hw + r - r * Math.cos(a), out - r + r * Math.sin(a)); } for (let q = hw > r + .01 ? 0 : 1; q <= n; q++) { const a = q / n * 1.5708; A(c + hw - r + r * Math.sin(a), out - r + r * Math.cos(a)); } if (out > r + .01) A(c + hw, 0);
  const w = new Path(p), T = triangles(p), b = Math.min(.03, th * .3); g.shade(.85, 1, .05, .3); w.sweep(g, [-b, y, 0, y + b, 0, y + th - b, -b, y + th], 0, w.L, { shut: false, caps: false }); g.shade(.62, .62); g.flat(p, T, y, false); g.shade(1, 1, .4, .4); g.flat(p, T, y + th); g.shade(); return w; }
/** a picture from low.webp on the wall. `seed` turns it round now and then */
export function mark(s: Sign, f: Frame, r: number[], u0: number, u1: number, y0: number, y1: number, d: number, turn = false, c: RGB = [255, 255, 255], glow = 0) { s.card(f.at(u0, y0, d), f.at(u1, y0, d), f.at(u1, y1, d), f.at(u0, y1, d), turn ? [r[2], r[1], r[0], r[3]] : r, c, glow, 4); }
export const one = <X>(a: readonly X[], h: number): X => a[Math.min(a.length - 1, Math.floor(h * a.length))];
/** wet dirt under an edge: middle, upper end, width, length */
export const drip = (s: Sign, f: Frame, u: number, y: number, w: number, h: number, k: number, d = .006) => mark(s, f, one(D.drip, hash(k, 3)), u - w / 2, u + w / 2, y - h, y, d, hash(k, 4) < .5);
export const rust = (s: Sign, f: Frame, u: number, y: number, w: number, h: number, k: number, d = .007) => mark(s, f, one(D.rust, hash(k, 5)), u - w / 2, u + w / 2, y - h, y, d, hash(k, 6) < .5);
/** a cast relief */
export function relief(g: Solid, f: Frame, r: readonly number[], u0: number, u1: number, y0: number, y1: number, d: number, c: RGB, rep = 1) { g.use(paint(L.relief, c)); const a = f.at(u0, y0, d), b = f.at(u1, y0, d), e = f.at(u1, y1, d), h = f.at(u0, y1, d), x1 = r[0] + (r[2] - r[0]) * rep; g.quad(a, b, e, h, [r[0], r[3], x1, r[3], x1, r[1], r[0], r[1]]); }
/** the box of a cooling machine in or under a window, its louvres to the street */
export function cooler(g: Solid, f: Frame, u: number, y: number, w: number, h: number, d0: number, d1: number, c: RGB) { g.use(pl(c, 30)).shade(.8, 1, .35, .15); f.box(g, u - w / 2, u + w / 2, y, y + h, d0, d1, 30); f.box(g, u - w / 2, u + w / 2, y, y + h, d1 - .02, d1, 1); g.use(LOUVRE); f.box(g, u - w / 2 + .035, u + w * .16, y + .035, y + h - .035, d1, d1 + .008, 1); g.use(pl(c.map((v) => v * .8) as RGB, 30)); f.box(g, u + w * .2, u + w / 2 - .03, y + .05, y + h - .05, d1, d1 + .007, 1); g.use(LOUVRE); for (const e of [-1, 1]) { const q = e < 0 ? 8 : 16; f.box(g, u - w / 2 - .004, u + w / 2 + .004, y + h * .2, y + h * .8, d0 + .06, d1 - .05, q); } g.shade(); }
/** outdoor half of a split machine on two brackets, with the white channel that carries its pipes */
export function split(g: Solid, s: Sign, f: Frame, u: number, y: number, k: number) { const w = .8, h = .56, c: RGB = hash(k, 1) < .7 ? [226, 225, 218] : [205, 203, 192]; g.use(STEEL).shade(); for (const e of [-.26, .26]) { f.box(g, u + e - .02, u + e + .02, y - .05, y, 0, .44, 31); f.box(g, u + e - .02, u + e + .02, y - .34, y, 0, .025, 27); pipe(g, f, [[u + e, y - .32, .02], [u + e, y - .04, .4]], .012, 4); } g.use(pl(c, 40)).shade(.82, 1, .3, .1); f.box(g, u - w / 2, u + w / 2, y, y + h, .10, .42, 63); g.shade(); mark(s, f, D.fan[0], u - w / 2 + .05, u - w / 2 + .05 + h - .08, y + .04, y + h - .04, .425); }
/** clay or metal tubes in a row that let the roof space breathe */
export function holes(g: Solid, f: Frame, u: number, y: number, clay: boolean, k = 3) { const R = clay ? .062 : .045, q = clay ? .19 : .16; for (let i = 0; i < k; i++) { const x = u + (i - (k - 1) / 2) * q; if (clay) { g.use(paint(L.terrazzo, [205, 176, 150])); ring(g, f, x, y, 0, R + .02, .022, .05, 9); } g.use(HOLE); disc(g, f, x, y, .004, R, 9); } }
export const wallTone = (c: RGB, k: number): RGB => c.map((v) => Math.max(0, Math.min(255, v * k))) as RGB;
