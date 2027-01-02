import { FACE, LAYER as L, ROOM, type Paint, type RGB } from './types';
import { Frame, type Room, type Solid } from './geom';
import { awning as canvas, block, door as doorLeaf, glaze, lamp, reveal, way } from './fronts';
import { D, disc, mark, pipe, pl, rust, split } from './low_kit';
import { LINE, below, mixc, skinned, tbox, weather } from './keys_age';
import { shopfront, type Hole } from './keys_shop';
import { hash } from './low_style';
import { CAFE_BOARD, SKIN, edgeOf, shopWall } from './keys_look';
import BOARDS from './keys_boards.json';
import { painted, plan, posts, wall, type Item, type K } from './keys_home';
/** THE KEYS, the trades: what a shop, a works or a hall shows to the road and what it shows behind (keys_home.ts calls this at all three distances).
 *  A road wall is cut into businesses of 7 m and more, each in its own of four colours, with its own door, its name on a board a metre high and one of: a canvas or tin awning, a roller door, a picture painted on the wall, a porch roof.
 *  Behind and at the sides the windows are of several sorts, with a service door, stains under the sills, a cooling machine or a meter, and on a long wall the name or a picture painted large. */
export const isTrade = (q: K) => q.k.kind === 'shop' || q.k.kind === 'works' || q.k.kind === 'racks';
/** which walls of the plan are shown to customers: 1 the front and whatever a street runs past, 2 the longest other wall that looks over open ground (a yard or a lot: cars pull in there too), 0 a back or a side */
export function roadWalls(q: K): number[] {
  const p = q.s.poly, n = p.length / 2; let best = -1, sc = 0;
  const o: number[] = [...Array(n).keys()].map((i) => { const f = edgeOf(p, i); if (i === q.k.front) return f.L > 3 ? 1 : 0; const m = f.at(f.L / 2, 0, 0), [front, gap] = q.s.info(m[0], m[2]); if (front >= 2 && gap > 3.5 && f.L >= 5.2) return 1; if (gap >= 30 && f.L >= 10 && f.L + gap * .01 > sc && q.k.story !== 'luna') { sc = f.L + gap * .01; best = i; } return 0; });
  if (best >= 0) o[best] = 2;
  return o;
}
const times = (c: RGB, k: number): RGB => [Math.min(246, c[0] * k), Math.min(246, c[1] * k), Math.min(246, c[2] * k)];
const DIRT: RGB = [92, 80, 62];
/** paint of doors and their casings: deep, so that a door is seen from across the road */
const DOORS: RGB[] = [[42, 78, 90], [112, 66, 58], [48, 62, 90], [62, 92, 68], [228, 224, 212]];
/** canvas of awnings and the second colour of their stripes, long in the sun */
const CLOTH: [RGB, RGB][] = [[[168, 108, 94], [226, 218, 198]], [[70, 108, 110], [226, 218, 198]], [[62, 76, 104], [214, 212, 204]], [[172, 146, 100], [232, 224, 196]], [[86, 112, 88], [222, 216, 192]]];
const TIN: RGB[] = [[150, 96, 82], [206, 206, 196], [92, 120, 122], [164, 166, 160]];
/** a flat shape on a wall: corners (along, up), counter-clockwise, convex */
function shape(g: Solid, f: Frame, d: number, P: [number, number][]) { const n0 = g.nv; for (const [u, y] of P) { const c = f.at(u, y, d); g.p(c[0], c[1], c[2], f.nx, 0, f.nz, u, y, .9); } for (let i = 1; i + 1 < P.length; i++) g.tri(n0, n0 + i, n0 + i + 1); }
/** a picture painted on the wall, u0..u1 by y0..y1: 0 a marlin leaping, 1 palms against the evening, 2 an anchor, 3 a light on its rock. Painters' flat colours, chalked by the sun */
export function mural(q: K, f: Frame, u0: number, u1: number, y0: number, y1: number, sort: number, d = .008) {
  const { g } = q, W = u1 - u0, H = y1 - y0, P = (a: number, b: number): [number, number] => [u0 + a * W, y0 + b * H], paint = (c: RGB) => g.use(pl(c, 8)).shade(.95, 1, .12, .03);
  /* any polygon that can be fanned from its first corner, in metres on the wall; turned about if it was given the other way round */
  const flat = (c: RGB, layer: number, pts: [number, number][]) => { paint(c); let A = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; A += a[0] * b[1] - b[0] * a[1]; } shape(g, f, d + layer * .0022, A < 0 ? [...pts].reverse() : pts); };
  const at = (c: RGB, layer: number, pts: [number, number][]) => flat(c, layer, pts.map(([a, b]) => P(a, b))), disk = (c: RGB, layer: number, x: number, y: number, r: number, squash = 1) => flat(c, layer, [...Array(14).keys()].map((i) => { const t = i / 14 * Math.PI * 2; return [x + Math.cos(t) * r, y + Math.sin(t) * r * squash] as [number, number]; })), box = (c: RGB, layer: number, a0: number, b0: number, a1: number, b1: number) => at(c, layer, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
  const sun = (c: RGB, layer: number, a: number, b: number, r: number) => { const [x, y] = P(a, b); disk(c, layer, x, y, r * H); };
  box([228, 220, 198], 0, -.022, -.04, 1.022, 1.04); // the white border
  if (q.l === 0) { /* from half a kilometre: its two main colours */ const [sky, low] = ([[[162, 192, 190], [62, 106, 114]], [[210, 180, 134], [108, 100, 92]], [[50, 82, 100], [66, 94, 108]], [[160, 190, 200], [66, 106, 118]]] as [RGB, RGB][])[sort]; box(sky, 1, 0, .34, 1, 1); box(low, 1, 0, 0, 1, .34); }
  else if (sort === 0) {
    box([162, 192, 190], 1, 0, 0, 1, 1); sun([226, 196, 130], 2, .82, .76, .13); box([70, 112, 118], 3, 0, 0, 1, .36); box([54, 92, 104], 4, 0, 0, 1, .14);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) { const a = (i + (row % 2) * .55 + .15) / 5.4, b = .3 - row * .09; at([160, 190, 186], 5, [[a, b], [a + .05, b + .028], [a + .12, b], [a + .05, b + .008]]); }
    const [cx, cy] = P(.52, .6), S = Math.min(W * .4, H * .62), ca = Math.cos(-.32), sa = Math.sin(-.32), M = (a: number, b: number): [number, number] => [cx + (a * ca - b * sa) * S, cy + (a * sa + b * ca) * S], fish = (c: RGB, l: number, pts: [number, number][]) => flat(c, l, pts.map(([a, b]) => M(a, b))), blue: RGB = [36, 60, 90], deep: RGB = [30, 44, 66];
    fish(deep, 6, [[-.44, .12], [.32, .11], [.04, .2]]); fish(deep, 6, [[-.44, .12], [.04, .2], [-.3, .5]]); fish(deep, 6, [[-.44, .12], [-.3, .5], [-.46, .3]]); // the sail of the back
    fish(deep, 6, [[.72, .02], [.88, .02], [1.06, .38]]); fish(deep, 6, [[.72, -.01], [1.06, -.36], [.88, .01]]); // the sickle of the tail
    fish(blue, 7, [[-.66, .02], [-.42, -.16], [.1, -.18], [.55, -.082], [.8, -.022], [.8, .04], [.45, .106], [0, .19], [-.4, .15]]);
    fish([200, 204, 196], 8, [[-.6, -.012], [-.42, -.152], [.1, -.17], [.5, -.085], [.02, -.04], [-.4, -.035]]);
    fish(blue, 9, [[-.62, .055], [-1.3, .075], [-.62, -.025]]); fish(deep, 9, [[-.3, -.08], [-.02, -.38], [-.13, -.08]]); // bill and fin
    for (let i = 0; i < 6; i++) { const a = -.34 + i * .17; fish([96, 134, 160], 9, [[a, .08], [a + .03, -.035], [a + .055, -.03], [a + .025, .085]]); }
    const [ex, ey] = M(-.49, .035); disk([226, 222, 206], 10, ex, ey, .05 * S); disk(deep, 11, ex - .008 * S, ey, .024 * S);
    for (let i = 0; i < 9; i++) { const [x, y] = P(.56 + ((i * 7) % 9) * .032, .34 + ((i * 5) % 7) * .022); disk([214, 224, 218], 12, x, y, .018 + (i % 3) * .012); }
  } else if (sort === 1) {
    box([214, 190, 134], 1, 0, .6, 1, 1); box([204, 150, 122], 2, 0, .36, 1, .63); box([160, 108, 104], 3, 0, .18, 1, .39); sun([232, 212, 168], 2, .55, .6, .18); box([76, 118, 122], 4, 0, .1, 1, .24); box([54, 92, 100], 5, 0, .1, 1, .14);
    for (let i = 0; i < 5; i++) { const b = .15 + i * .018, w = .11 - i * .014; box([226, 190, 140], 6, .55 - w, b, .55 + w, b + .007); }
    at([126, 104, 76], 7, [[0, 0], [1, 0], [1, .09], [.7, .13], [.42, .1], [.2, .14], [0, .1]]);
    for (const [x, t, lean, big] of [[.15, .76, .06, 1], [.27, .56, -.05, .72], [.83, .68, -.07, .9]]) { const trunk: RGB = [66, 56, 40], leaf: RGB = [50, 72, 46];
      for (let n = 0; n < 4; n++) { const t0 = n / 4, t1 = (n + 1) / 4, bend = (v: number) => x + lean * v * v, w = (v: number) => .02 - v * .009; at(trunk, 8, [[bend(t0) - w(t0), .1 + (t - .1) * t0], [bend(t0) + w(t0), .1 + (t - .1) * t0], [bend(t1) + w(t1), .1 + (t - .1) * t1], [bend(t1) - w(t1), .1 + (t - .1) * t1]]); }
      const [hx, hy] = P(x + lean, t), L = H * .3 * big;
      for (const [n, ang] of [3.45, 2.75, 2.1, 1.45, .85, .25, -.4].entries()) { const c = Math.cos(ang), sn = Math.sin(ang), mx = hx + c * L * .55, my = hy + sn * L * .55 + L * .14, ex = hx + c * L * 1.05, ey = hy + sn * L * 1.05 - L * (.2 + Math.abs(c) * .18), w = L * .13; flat(n % 2 ? [62, 86, 50] : leaf, 9 + (n % 2), [[hx, hy], [mx, my - w], [mx, my + w * .6]]); flat(n % 2 ? [62, 86, 50] : leaf, 9 + (n % 2), [[mx, my - w], [ex, ey], [mx, my + w * .6]]); }
      for (const dx of [-.04, .045]) disk([96, 74, 44], 11, hx + dx * H * .5, hy - .03 * H, .028 * H); }
  } else if (sort === 2) {
    const sea: RGB = [50, 82, 100], cream: RGB = [222, 214, 190], Wr = H / W, A = (a: number, b: number): [number, number] => [.5 + a * Wr, b];
    box(sea, 1, 0, 0, 1, 1); sun(cream, 2, .5, .8, .1); sun(sea, 3, .5, .8, .05); box(cream, 2, .5 - .035 * Wr, .2, .5 + .035 * Wr, .72); box(cream, 2, .5 - .2 * Wr, .6, .5 + .2 * Wr, .66);
    at(cream, 2, [A(-.34, .42), A(-.22, .3), A(0, .17), A(0, .26), A(-.14, .34)]); at(cream, 2, [A(0, .17), A(.22, .3), A(.34, .42), A(.14, .34), A(0, .26)]); at(cream, 3, [A(-.42, .34), A(-.28, .36), A(-.32, .48)]); at(cream, 3, [A(.28, .36), A(.42, .34), A(.32, .48)]);
    for (const b of [.07, .93]) box([196, 160, 108], 2, .04, b - .018, .96, b + .018);
    if (W > H * 1.5) for (const s of [-1, 1]) { const [x, y] = P(.5 + s * .34, .5); disk([196, 98, 76], 2, x, y, H * .19); disk(cream, 3, x, y, H * .12); disk(sea, 4, x, y, H * .075); }
  } else {
    box([150, 184, 196], 1, 0, .3, 1, 1); box([190, 208, 206], 2, 0, .3, 1, .46); box([66, 106, 118], 3, 0, 0, 1, .32);
    for (const [a, b, r] of [[.14, .78, .1], [.2, .8, .13], [.27, .77, .09], [.72, .86, .08], [.78, .87, .11]]) { const [x, y] = P(a, b); disk([222, 220, 208], 2, x, y, r * H, .6); }
    const [ix, iy] = P(.6, .24); disk([122, 108, 86], 4, ix, iy, Math.min(W * .26, H * .6), .2);
    const Wr = H / W, T = (h: number) => .075 - (h - .25) * .06, seg = (c: RGB, l: number, b0: number, b1: number) => at(c, l, [[.6 - T(b0) * Wr, b0], [.6 + T(b0) * Wr, b0], [.6 + T(b1) * Wr, b1], [.6 - T(b1) * Wr, b1]]);
    seg([226, 220, 204], 5, .27, .74); seg([160, 70, 56], 6, .36, .45); seg([160, 70, 56], 6, .57, .65);
    box([52, 56, 60], 6, .6 - .05 * Wr, .74, .6 + .05 * Wr, .83); box([232, 208, 140], 7, .6 - .028 * Wr, .755, .6 + .028 * Wr, .815); at([160, 70, 56], 7, [[.6 - .068 * Wr, .83], [.6 + .068 * Wr, .83], [.6, .92]]);
    for (let i = 0; i < 7; i++) { const a = .05 + i * .13 + (i % 2) * .03, b = .06 + ((i * 3) % 4) * .05; at([188, 208, 206], 8, [[a, b], [a + .05, b + .02], [a + .1, b], [a + .05, b + .006]]); }
  }
  g.shade();
}
/** a name board at least .9 m high: a rim in the colour of its letters, a lamp on a bent arm over it. `no` of keys_boards.py, `d` = how far its back stands off the frame */
export function nameBoard(q: K, f: Frame, c: number, y: number, w: number, d: number, no: number, lamps = true) {
  const { g } = q, h = w / 5, r = Math.floor(no % 21 / 3), x = no % 3, e = [x / 3 + .001, (r * 102.4 + 1.2) / 768, x / 3 + .3323, (r * 102.4 + 101) / 768], [ground, ink] = BOARDS[no] as RGB[];
  /* the cafe leaves a light on its name (one lamp: the story comes here) */ if (no === CAFE_BOARD && q.l === 1 && q.o) lamp(q.o, f, c, y + h + .25, d + .7, [255, 196, 130], 45, 4.5);
  if (q.l === 0) { g.use(pl(ground, 10)).shade(.95, 1, .05, .05); f.face(g, c - w / 2, c + w / 2, y, y + h, d + .02); g.use(pl(mixc(ground, ink, .8), 10)); f.face(g, c - w * .36, c + w * .42, y + h * .36, y + h * .72, d + .025); g.shade(); return; }
  g.use(pl(ink, 20)).shade(.9, 1, .2, .2); f.box(g, c - w / 2 - .07, c + w / 2 + .07, y - .07, y + h + .07, d, d + .05, 63); g.shade();
  q.o!.s.card(f.at(c - w / 2, y, d + .058), f.at(c + w / 2, y, d + .058), f.at(c + w / 2, y + h, d + .058), f.at(c - w / 2, y + h, d + .058), e, [255, 255, 255], 0, 3, 0, 12 + Math.floor(no / 21));
  if (q.l === 2) { rust(q.o!.s, f, c - w * .46, y - .07, .09, .5, no + 3, d < .1 ? .012 : d); if (lamps) for (const u of [c - w * .28, c + w * .28]) { g.use(pl([60, 62, 62], 50)).shade(); pipe(g, f, [[u, y + h + .07, d + .02], [u, y + h + .27, d + .1], [u, y + h + .25, d + .42], [u, y + h + .18, d + .47]], .016, 4); f.box(g, u - .09, u + .09, y + h + .11, y + h + .18, d + .39, d + .56, 63); g.use({ l: L.plain, c: [255, 214, 160], e: 120 }); f.box(g, u - .06, u + .06, y + h + .105, y + h + .11, d + .42, d + .53, 4); } g.shade(); }
}
/** tongues of dirty water down a wall from y, between a and b: narrow, unevenly long, dark where they start and faint where they end (cut geometry: a printed stain reads as a net from close by) */
function tongues(q: K, f: Frame, a: number, b: number, y: number, n: number, long: number, c: RGB, key: number, d = .0055) {
  const { g, k } = q, F = k.floor, dark = mixc(times(c, .7), DIRT, .3), low = (col: RGB, at: number): RGB => (at < LINE ? below(col) : col);
  for (let i = 0; i < n; i++) { const h = hash(key, i + 2, 51), at = hash(key, i + 2, 53), u = a + (b - a) * (n < 4 ? (i === 0 ? at * .12 : i === 1 ? 1 - at * .12 : .25 + at * .5) : (i + at) / n), len = Math.min(y - F - .1, .14 + h * h * long + k.neg * .2), w = .016 + hash(key, i + 2, 52) * .034, lean = (at - .5) * .03; if (len < .1) continue;
    const ym = y - len * .5, um = u + lean * .5; g.use(pl(low(mixc(c, dark, .34), ym), 6)).shade(1, 1, .05, .05); g.quad(f.at(um - w * .55, ym, d), f.at(um + w * .55, ym, d), f.at(u + w, y, d), f.at(u - w, y, d));
    g.use(pl(low(mixc(c, dark, .17), y - len), 6)); g.quad(f.at(u + lean - .006, y - len, d), f.at(u + lean + .006, y - len, d), f.at(um + w * .55, ym, d), f.at(um - w * .55, ym, d)); }
  g.shade();
}
/** what runs down from under a sill: a line of wet dirt, then one to three tongues of it, longer on a house let go */
function stains(q: K, f: Frame, a: number, b: number, sy: number, c: RGB, key: number) {
  const { g, k } = q, y = sy - .065, wet = mixc(c, mixc(times(c, .7), DIRT, .3), .3);
  if (y - k.floor < .2) return;
  g.use(pl(y < LINE ? below(wet) : wet, 6)).shade(1, 1, .1, .1); f.face(g, a + .02, b - .02, y - .03, y, .0047);
  tongues(q, f, a + .05, b - .05, y, 1 + Math.floor(hash(key, 3, 50) * 2.6), .75, c, key);
}
type Feature = 'canvas' | 'roller' | 'mural' | 'shed' | 'porch' | 'luna';
interface Gap { a: number; b: number; y0: number; y1: number; t: 'w' | 'door' | 'roll' }
const roomOf = (q: K, w: number, key: number): Room => { const R = hash(key, 3, 55); return { w: Math.max(2.4, w + 1), h: 2.6, d: 6, pic: [ROOM.market, ROOM.souvenir, ROOM.cafe, ROOM.boutique, ROOM.market][Math.floor(hash(key, 4, 55) * 5)], kind: 0, seed: Math.floor(R * 255), tint: [196, 208, 204] as RGB, f0: .16, /* some have shut for the night */ lit: hash(key, 6, 55) < .65 ? .8 : .1, warp: R } as Room; };
/** a roller door of ribbed metal, `open` = how far it stands up; behind an open one the dark of the store */
function roller(q: K, f: Frame, a: number, b: number, F: number, y1: number, open: number, c: RGB, key: number) {
  const { g, k, o } = q;
  if (q.l === 1) return;
  if (q.l === 0) { g.use(pl([40, 42, 44], 10)).shade(.5, .6); f.face(g, a, b, F, F + open, .025); g.use({ l: L.shutter, c }).shade(.75, 1, .3, .1); f.face(g, a, b, F + open, y1, .03); g.use(k.trim); f.box(g, a - .1, b + .1, y1, y1 + .26, 0, .14, 31); g.shade(); return; }
  g.use(pl([70, 66, 60], 10)).shade(.5, .8, .4, .2); reveal(g, f, a, b, F, y1, -.85, false); g.use(pl([52, 50, 46], 6)).shade(.35, .5); f.face(g, a, b, F, y1, -.85);
  if (open > .5) for (let j = 0; j < 4; j++) { const u = a + .15 + j * (b - a - .7) / 4, h = .3 + hash(key, j, 56) * .6, w = .35 + hash(key, j, 57) * .3; g.use({ l: L.wood, c: [146, 126, 100] }).shade(.45, .7, .3, .2); f.box(g, u, Math.min(b - .05, u + w), F, F + h, -.75, -.3, 31); }
  for (let y = F + open, j = 0; y < y1 - .01; y += .11, j++) { g.use({ l: L.plain, c: times(c, j % 2 ? .92 : 1.04), g: 60 }).shade(j % 2 ? .8 : 1, 1, .1 + (y - F < .5 ? .4 : 0), .1); f.box(g, a, b, y, Math.min(y1, y + .108), -.075, j % 2 ? -.05 : -.04, 7); }
  g.use(pl([104, 104, 100], 80)).shade(.8, 1, .4, .2); f.box(g, a, b, F + open - .03, F + open + .06, -.075, -.02, 39); for (const u of [a - .06, b - .02]) f.box(g, u, u + .08, F, y1, -.01, .06, 31); g.use(k.trim).shade(.75, 1, .2, .2); f.box(g, a - .1, b + .1, y1 - .02, y1 + .27, 0, .17, 63); g.shade();
  if (o) { rust(o.s, f, b - .25, y1 - .02, .18, .7, key + 1, .175); if (open < .5) rust(o.s, f, (a + b) / 2, F + .5, b - a - .4, .45, key + 2, -.035); }
}
/** an awning of corrugated tin on two arms */
function shed(q: K, f: Frame, a: number, b: number, y: number, deep: number, c: RGB, key: number) {
  const { g } = q, rise = .34, sag = hash(key, 5, 58) * .08;
  g.use({ l: L.plain | SKIN.metal, c, g: 70 }).shade(1, .95, .2, .3); g.quad(f.at(a, y, deep), f.at(b, y - sag, deep), f.at(b, y + rise, .02), f.at(a, y + rise, .02)); g.use({ l: L.plain, c: times(c, .7), g: 30 }).shade(.55, .55); g.quad(f.at(b, y - sag - .025, deep), f.at(a, y - .025, deep), f.at(a, y + rise - .03, .02), f.at(b, y + rise - .03, .02)); g.use({ l: L.plain, c: times(c, .9), g: 60 }).shade(.9, 1, .2, .2); g.quad(f.at(a, y - .07, deep + .005), f.at(b, y - sag - .07, deep + .005), f.at(b, y - sag + .005, deep + .005), f.at(a, y + .005, deep + .005));
  g.use(pl([150, 152, 150], 90)).shade(); for (const u of [a + .12, b - .12]) pipe(g, f, [[u, y - .55, .02], [u, y - .05, deep - .12]], .018, 4); g.shade();
}
/** one business on a road wall */
function unit(q: K, f: Frame, PF: Frame, i: number, j: number, a0: number, a1: number, F: number, fl2: number, feature: Feature, tone: number, name: number, key: number) {
  const { g, k, s, o } = q, E = k.eave, W = a1 - a0, near = q.l === 2, R = (n: number) => hash(key, n, 59), works = k.kind !== 'shop', racks = k.kind === 'racks', porch = k.porch === i, flat = k.ridge === -2, eaveWise = k.ridge === -1 || k.ridge >= 0 && k.ridge % 2 === i % 2;
  const P0 = k.story === 'luna' ? k.wall : racks ? k.wall : shopWall(tone, k.story === 'cafe' ? .2 : R(1), works), P = weather(P0, f), dc = DOORS[(tone + j + 1 + Math.floor(R(2) * 2)) % (tone % 4 === 3 ? 5 : 4)], door: Paint = { l: L.plain, c: dc, g: 60 }, casing: Paint = { l: L.plain, c: R(3) < .45 ? dc : [232, 228, 214], g: 40 };
  const band: Paint | null = !porch && !racks && k.story !== 'luna' && tone % 4 !== 3 && R(4) < .55 ? { ...P, c: times(P.c, .68) } : null, BH = .6;
  // ---- the openings
  const gaps: Gap[] = [], m = .32, DH = 2.22; let artA = 0, artB = 0, awnA = a0 + .18, awnB = a1 - .18;
  const window_ = (a: number, b: number, sill = .72, top = 2.28) => { if (b - a > .45) gaps.push({ a, b, y0: F + sill, y1: F + top, t: 'w' }); }, windows = (a: number, b: number, sill = .72) => { const s0 = b - a; if (s0 < .9) return; const n = Math.max(1, Math.round(s0 / 2.7)), w = Math.min(2.4, s0 / n - .28); for (let v = 0; v < n; v++) { const c = a + s0 * (v + .5) / n; window_(c - w / 2, c + w / 2, sill); } }, doorAt = (c: number, w: number) => gaps.push({ a: c - w / 2, b: c + w / 2, y0: F, y1: F + DH, t: 'door' });
  if (k.story === 'cafe') { /* the things before it stand at .34, .47 and .67 of its length (keys.py): the doors between them; no two windows alike */ const L0 = f.L, c1 = L0 * .2, c2 = L0 * .575; doorAt(c1, 1.15); doorAt(c2, 1.8); window_(L0 * .045, L0 * .132); window_(L0 * .238, L0 * .292, 1.02); window_(L0 * .322, L0 * .414); window_(L0 * .436, L0 * .52); window_(L0 * .63, L0 * .682, 1.02); window_(L0 * .702, L0 * .81, .62, 2.3); artA = L0 * .842; artB = L0 * .968; }
  else if (feature === 'luna') { /* the store's own board hangs over the middle, 3.1 m wide (keys1.py k_lunaboard) */ const c = a0 + W * .47; doorAt(c, 1.12); window_(a0 + .55, c - 1.75, .85, 2.2); window_(c + 1.75, a1 - .55, .85, 2.2); }
  else if (feature === 'roller') { const dw = 1.05, rw = Math.max(1.7, Math.min(racks ? 4.6 : 3.0, W - dw - 2 * m - .4)), rh = racks ? Math.min(6.2, E - F - 2.5) : Math.min(2.75, E - F - 1.05), left = R(5) < .5, spare = W - 2 * m - rw - dw - .4, pad = m + Math.max(0, spare) * R(6) * .5, ra = left ? a0 + pad : a1 - pad - rw; gaps.push({ a: ra, b: ra + rw, y0: F, y1: F + rh, t: 'roll' }); const dc0 = left ? ra + rw + .4 + dw / 2 : ra - .4 - dw / 2; doorAt(dc0, dw); if (left) windows(dc0 + dw / 2 + .45, a1 - m, 1.1); else windows(a0 + m, dc0 - dw / 2 - .45, 1.1); }
  else if (feature === 'mural') { const dw = 1.1, aw = Math.max(1.8, Math.min(4.2, W - dw - 2 * m - .6)), left = R(5) < .5; artA = left ? a0 + m + .1 : a1 - m - .1 - aw; artB = artA + aw; const dc0 = left ? artB + .45 + dw / 2 : artA - .45 - dw / 2; doorAt(dc0, dw); if (left) windows(dc0 + dw / 2 + .4, a1 - m); else windows(a0 + m, dc0 - dw / 2 - .4); awnA = dc0 - dw / 2 - .3; awnB = left ? a1 - .25 : dc0 + dw / 2 + .3; if (!left) awnA = a0 + .25; }
  else { const dw = W > 6.6 && R(7) < .45 ? 1.75 : 1.1, at = R(8), c = at < .34 ? a0 + m + dw / 2 + .15 : at < .67 ? (a0 + a1) / 2 : a1 - m - dw / 2 - .15; doorAt(c, dw); windows(a0 + m, c - dw / 2 - .34); windows(c + dw / 2 + .34, a1 - m); }
  gaps.sort((p, r) => p.a - r.a);
  // ---- the wall round them
  const cover = (a: number, b: number, y0: number, y1: number) => { if (b - a < .01 || y1 - y0 < .01) return; if (near) { if (band && y0 < F + BH - .01) { skinned(q, f, a, b, y0, Math.min(y1, F + BH), band); skinned(q, f, a, b, Math.max(y0, F + BH), y1, P); } else skinned(q, f, a, b, y0, y1, P); } else painted(q, f, a, b, y0, y1, 0, 0, 0, 0, P); };
  const top = fl2 ? F + fl2 : E;
  if (q.l !== 1) { let u = a0; for (const e of gaps) { cover(u, e.a, F, top);
      if (q.l === 0 && e.t === 'w') painted(q, f, e.a, e.b, F, top, 1, e.b - e.a, e.y1 - e.y0, e.y0 - F, P, FACE.shop); else { cover(e.a, e.b, F, e.y0); cover(e.a, e.b, e.y1, top); if (q.l === 0) { painted(q, f, e.a, e.b, e.y0, e.y1, 0, 0, 0, 0, P); if (e.t === 'door') { g.use(pl(dc, 20)).shade(.7, .9, .2, .1); f.face(g, e.a, e.b, e.y0, e.y1, .03); g.use(pl([62, 76, 80], 40)); f.face(g, e.a + .18, e.b - .18, e.y0 + 1.0, e.y1 - .18, .035); g.shade(); } } }
      u = e.b; } cover(u, a1, F, top);
    if (band && q.l === 0) { let v = a0; g.use(band).shade(.85, 1); for (const e of [...gaps.filter((e) => e.y0 < F + BH), { a: a1, b: a1 } as Gap]) { if (e.a - v > .05) f.face(g, v, e.a, F, F + BH, .012); v = e.b; } g.shade(); } }
  if (near) { g.shade(); const trim = weather(k.trim, f);
    for (const [n, e] of gaps.entries()) { const id = key * 3 + n;
      if (e.t === 'roll') { roller(q, f, e.a, e.b, F, e.y1, racks && R(9) < .5 ? (e.y1 - F) * .62 : R(9) < .3 ? 1.5 + R(10) * .8 : 0, racks || R(11) < .55 ? [196, 196, 186] : times(dc, 1.25), id); continue; }
      g.use({ ...P, l: P.l & 31 }).shade(); reveal(g, f, e.a, e.b, e.y0, e.y1, -.1, e.t === 'w');
      const c = e.t === 'door' ? .11 : .085, cp = e.t === 'door' ? casing : trim; tbox(q, f, e.a - c, e.a, e.y0, e.y1 + c, 0, .045, 25, cp); tbox(q, f, e.b, e.b + c, e.y0, e.y1 + c, 0, .045, 25, cp); tbox(q, f, e.a, e.b, e.y1, e.y1 + c, 0, .045, 5, cp); if (e.t === 'w') tbox(q, f, e.a - c - .03, e.b + c + .03, e.y0 - .065, e.y0, -.03, .085, 31, trim); g.shade();
      if (!o) continue; const rm = roomOf(q, e.b - e.a, id);
      if (e.t === 'w') { glaze(o, s, f, e.a, e.b, e.y0, e.y1, -.09, rm, e.a, e.y0, { v: Math.max(1, Math.round((e.b - e.a) / 1.1)), paint: pl(R(12) < .6 ? [222, 222, 214] : [96, 100, 100], 90), bar: .05 }); stains(q, f, e.a, e.b, e.y0, (band && e.y0 < F + BH + .2 ? band : P).c, id); }
      else { doorLeaf(o, s, f, e.a, e.b, F + .02, DH - .02, -.09, door, true, { ...rm, lit: (rm.lit ?? 0) * .3 }, e.a, F); g.use({ l: L.concrete, c: below([184, 178, 164]) }).shade(.7, .95, .4, .2); f.box(g, e.a - .12, e.b + .12, F - .14, F + .02, 0, .36, 27); g.shade(); } }
    if (o) { const sub = new Frame(f.at(a0, 0, 0)[0], f.at(a0, 0, 0)[2], f.at(a1, 0, 0)[0], f.at(a1, 0, 0)[2]), holes: Hole[] = gaps.map((e) => ({ c: (e.a + e.b) / 2 - a0, w: e.b - e.a, h: e.y1 - e.y0, sill: e.y0 - F, t: e.t === 'w' ? 'w' as const : 'd' as const })); if (artB > artA) holes.push({ c: (artA + artB) / 2 - a0, w: artB - artA + .2, h: 2.2, sill: .6, t: 'd' }); shopfront({ ...q, k: { ...k, wall: P0, band: null } }, sub, holes, band ? BH : 0); } }
  // ---- what is above the ground floor: rooms upstairs
  if (fl2 && q.l !== 1) { const n = Math.max(1, Math.floor((W - .4) / 2.5)), bw = W / n, y0 = F + fl2, sill = .75, h = Math.min(1.25, E - y0 - sill - .35); let u = a0; for (let v = 0; v < n; v++) { const c = a0 + bw * (v + .5), a = c - .6, b = c + .6; if (q.l === 0) { painted(q, f, u, a, y0, E, 0, 0, 0, 0, P); painted(q, f, a, b, y0, E, 1, 1.2, h, sill, P); } else { skinned(q, f, u, a, y0, E, P); skinned(q, f, a, b, y0, y0 + sill, P); skinned(q, f, a, b, y0 + sill + h, E, P); g.use({ ...P, l: P.l & 31 }); reveal(g, f, a, b, y0 + sill, y0 + sill + h, -.09); tbox(q, f, a - .08, b + .08, y0 + sill - .065, y0 + sill, -.03, .075, 31, trim0(q, f)); tbox(q, f, a, b, y0 + sill + h, y0 + sill + h + .09, 0, .035, 5, trim0(q, f)); g.shade(); if (o) { glaze(o, s, f, a, b, y0 + sill, y0 + sill + h, -.09, roomOf(q, 1.2, key + v), a, y0 + sill, { v: 2, paint: pl([222, 222, 214], 90), bar: .045 }); stains(q, f, a, b, y0 + sill, P.c, key + v * 5 + 40); if (R(20 + v) < .3) split(g, o.s, f, Math.min(a1 - .5, b + .55), y0 + .2, key + v); } } u = b; } if (q.l === 0) painted(q, f, u, a1, y0, E, 0, 0, 0, 0, P); else { skinned(q, f, u, a1, y0, E, P); g.shade(); } }
  // ---- the picture, the cover over door and windows
  if (artB > artA && q.l !== 1) mural(q, f, artA, artB, F + .72, Math.min(F + 2.72, E - .45), k.story === 'cafe' ? 1 : (j + i + Math.floor(hash(Math.round(s.b.cx), Math.round(s.b.cz), 13) * 4)) % 4, .012);
  const cloth = CLOTH[(tone + j + Math.floor(R(14) * 3)) % 5];
  if (o && q.l && !porch) {
    if (feature === 'canvas') { if (k.story === 'cafe') { const red = pl([164, 98, 84], 0), cream = pl([232, 222, 196], 0); for (const [p0, p1, y, h, deep] of [[.035, .4, 2.38, .5, 1.25], [.505, .66, 2.5, .62, 1.7], [.69, .828, 2.34, .46, 1.0]]) canvas(o, f, f.L * p0, f.L * p1, F + y, h, deep, red, cream, true); } else if (R(15) < .68) canvas(o, f, awnA, awnB, F + 2.38, .55, 1.2, pl(cloth[0], 0), pl(cloth[1], 0), R(16) < .75); else shed(q, f, awnA, awnB, F + 2.45, 1.15, TIN[Math.floor(R(17) * 4)], key); }
    else if (feature === 'mural') canvas(o, f, awnA, Math.min(awnB, awnA + 2.6), F + 2.38, .42, .75, pl(cloth[0], 0), pl(cloth[1], 0), true);
    else if (feature === 'roller') { const e = gaps.find((e) => e.t === 'door'); if (e) shed(q, f, e.a - .3, e.b + .3, F + 2.42, .7, TIN[Math.floor(R(17) * 4)], key); }
    else if (feature === 'luna') for (const e of gaps) if (e.t === 'w') shed(q, f, e.a - .12, e.b + .12, F + 2.26, .6, [206, 206, 196], key + Math.round(e.a)); }
  if (feature === 'shed' && q.l !== 1) { /* a porch roof of its own on two posts */ const a = a0 + .14, b = a1 - .14, deep = 1.7, hi = F + 3.02, lo = F + 2.62, c = TIN[(j + Math.floor(R(18) * 4)) % 4];
    g.use({ l: L.plain | SKIN.metal, c, g: 70 }).shade(1, 1, .25, .25); g.quad(f.at(a, lo, deep), f.at(b, lo, deep), f.at(b, hi, .02), f.at(a, hi, .02)); g.use({ l: L.plain | SKIN.plank, c: [214, 208, 192] }).shade(.55, .55); g.quad(f.at(b, lo - .09, deep), f.at(a, lo - .09, deep), f.at(a, hi - .09, .02), f.at(b, hi - .09, .02)); g.use(casing).shade(.9, 1, .2, .2); g.quad(f.at(a, lo - .14, deep + .004), f.at(b, lo - .14, deep + .004), f.at(b, lo + .004, deep + .004), f.at(a, lo + .004, deep + .004)); g.shade();
    for (const u of [a + .06, b - .06]) { const c0 = f.at(u, 0, deep - .08); posts(q, c0[0], c0[2], q.B - .1, lo - .09, .12, { ...casing, l: L.plain }, f); } }
  // ---- the parapet in front of a flat roof, the name
  const nb = name >= 0 && feature !== 'luna'; if (!nb) return;
  const bw = racks ? Math.min(W - .5, 8.5) : k.story ? Math.min(Math.max(6.25, W * (.7 + R(41) * .2)), 7.4) : 6.25, bw2 = f.L < 4.8 ? 4.8 : Math.max(bw, 6.25), /* (1.25 m high, so that its name reads at 80 m; on a narrower front it sticks out at both ends) */ bh = bw2 / 5, drop = porch ? R(43) * .22 : 0, c = bw2 > f.L - .08 ? f.L / 2 : Math.max(bw2 / 2 + .04, Math.min(f.L - bw2 / 2 - .04, k.story === 'cafe' ? f.L * .5 : (a0 + a1) / 2));
  const roof = fl2 ? E : F + (feature === 'canvas' ? 2.98 : feature === 'shed' ? 3.08 : feature === 'mural' ? Math.min(2.8, E - F - .4) : feature === 'roller' ? Math.min(racks ? 6.2 : 2.75, E - F - 1.05) + .32 : 2.5);
  if (flat) { let hp = [.28, .8, 1.15, .52][(Math.floor(R(19) * 4) + j) % 4]; const y = Math.max(fl2 ? E - .55 : roof + .08, E + hp - bh - .14); hp = Math.max(hp, y + bh + .13 - E);
    if (q.l !== 1) { g.use(P).shade(.95, 1, .1, .25); f.box(g, a0 + .01, a1 - .01, E - .02, E + hp, -.16, .004, 63); g.use(casing).shade(1, 1, .3, .4); f.box(g, a0 - .02, a1 + .02, E + hp, E + hp + .08, -.2, .06, 31); g.shade(); if (near) tongues(q, f, a0 + .2, a1 - .2, E + hp - .03, Math.round(W * .8), .55, P.c, key + 3, .008); }
    nameBoard(q, f, c, y, bw2, .012, name, !racks); }
  else if (eaveWise) { const y = racks ? E - bh - .5 : Math.max(roof + .08, E - .62 - drop); nameBoard(q, PF, c, y, bw2, k.over + .1, name, false); if (near && !racks) { g.use(pl([84, 82, 76], 40)).shade(); for (const u of [c - bw2 * .4, c + bw2 * .4]) PF.box(g, u - .03, u + .03, Math.min(y, E - .2), Math.min(y, E - .2) + .06, 0, k.over + .1, 63); g.shade(); } }
  else { const Y = (u: number) => E + .1 + Math.max(0, Math.min(u, f.L - u)) * k.pitch - .1, room = Math.min(Y(c - bw2 / 2 + .25), Y(c + bw2 / 2 - .25)), y = racks ? E - bh - .5 : Math.max(roof + .08, Math.min(E - .5, room - bh)); nameBoard(q, f, c, y, bw2, .075, name, !racks); }
}
const trim0 = (q: K, f: Frame) => weather(q.k.trim, f);
const FEATURES: Feature[] = ['canvas', 'roller', 'mural', 'shed'];
/** the whole of a road wall, floor to eave; `f` the wall itself (inside the porch where there is one) */
export function roadFront(q: K, f: Frame, i: number, yard = false) {
  const { g, k, s, o } = q, p = s.poly, PF = edgeOf(p, i), F = k.floor, E = k.eave, Lw = f.L, near = q.l === 2, id = Math.round(PF.x * 7 + PF.z * 13) + i * 31, R = (n: number) => hash(id, n, 60), porch = k.porch === i;
  const no = (j: number) => { if (k.story) return k.board; if (k.kind !== 'shop') { const L0 = k.kind === 'racks' ? [7, 11, 29, 1, 0] : [16, 7, 29, 36, 10, 19, 28, 25]; return L0[(Math.floor(hash(Math.round(s.b.cx), Math.round(s.b.cz), 61) * L0.length) + i + j * 2) % L0.length]; } const base = k.board >= 0 ? k.board : Math.floor(hash(Math.round(s.b.cx), Math.round(s.b.cz), 61) * 42), n = (base + (i === k.front ? 0 : 13 + i * 5) + j * 11) % 42; return n === CAFE_BOARD ? n + 1 : n; };
  if (k.motel) { const fh = (E - F) / k.nf; for (let fl = 0; fl < k.nf; fl++) wall(q, f, F + fl * fh, F + (fl + 1) * fh, plan(q, Lw, i * 100 + fl, 1), k.wall, fl); if (o && q.l && !porch) shed(q, f, .2, Lw - .2, F + 2.45, 1.1, TIN[Math.floor(R(1) * 4)], id); if (i === k.front) nameBoard(q, PF, Lw / 2, E - .5, Math.min(6, Lw - .2), k.ridge === -2 ? .012 : k.over + .1, 41); return; }
  gable(q, PF, i, false);
  const n = k.story ? 1 : Math.max(1, Math.min(6, Math.floor(Lw / (k.kind === 'racks' ? 9 : 6.6)))), W = [...Array(n).keys()].map((j) => .76 + hash(id, j, 62) * .48), sum = W.reduce((a, b) => a + b, 0), fl2 = k.nf > 1 && k.kind === 'shop' ? (E - F) / k.nf : 0;
  const first = Math.floor(R(2) * 4), bounds = [0]; for (let j = 0; j < n; j++) bounds.push(j === n - 1 ? Lw : bounds[j] + Lw * W[j] / sum);
  for (let j = 0; j < n; j++) {
    const feature: Feature = k.story === 'cafe' ? 'canvas' : k.story === 'luna' ? 'luna' : k.kind === 'racks' ? 'roller' : k.kind === 'works' ? (j % 2 && n > 1 ? 'mural' : 'roller') : porch ? (n > 1 && (first + j) % 3 === 1 ? 'roller' : (first + j) % 3 === 2 ? 'mural' : 'porch') : FEATURES[(first + j) % (fl2 ? 3 : 4)];
    unit(q, f, PF, i, j, bounds[j], bounds[j + 1], F, fl2, yard && feature === 'shed' ? 'canvas' : feature, k.tone + j + (i === k.front ? 0 : 1), no(j), id * 7 + j * 131);
  }
  // ---- the posts of trim between one business and the next, a downpipe, the meters, a lamp by the door
  if (q.l !== 1 && k.story !== 'luna') { const t = weather(k.trim, f); for (const [j, u] of bounds.entries()) { const a = Math.max(-.02, u - .1), b = Math.min(Lw + .02, u + .1); if (near) tbox(q, f, a, b, F - .02, E, 0, .07, 25, t); else { g.use(t).shade(.85, 1); f.face(g, a, b, F, E, .045); } if (near && j === 1 && o) { g.use(pl([186, 188, 184], 60)).shade(.8, 1, .3, .2); pipe(g, f, [[u + .02, E - .08, .12], [u - .01, E - .5, .13], [u, F + .4, .13], [u, F + .16, .34]], .045, 6); g.shade(); rust(o.s, f, u, F + 1.3, .2, 1.0, id, .011); } } g.shade(); }
  if (near && o) { const u = R(3) < .5 ? .28 : Lw - .28; g.use(pl([160, 163, 160], 50)).shade(.85, 1, .2, .15); f.box(g, u - .14, u + .14, F + 1.15, F + 1.6, .07, .2, 31); disc(g, f, u, F + 1.72, .21, .09, 10); pipe(g, f, [[u, F + 1.8, .1], [u, E - .06, .1]], .02, 5); mark(o.s, f, D.dial[0], u - .085, u + .085, F + 1.63, F + 1.8, .215); g.shade(); rust(o.s, f, u - .05, F + 1.15, .08, .45, id + 3); }
  if (i === k.front && k.lamp && o && q.l) { const u = Math.min(Lw - .5, Math.max(.5, bounds[n > 1 ? 1 : 0] + .2)), y = porch ? E - .5 : F + 2.5; g.use({ l: L.plain, c: [255, 190, 118], e: 200 }).shade(); f.box(g, u - .06, u + .06, y, y + .16, .08, .2, 63); g.use(pl([40, 40, 40], 60)); f.box(g, u - .07, u + .07, y + .16, y + .2, 0, .22, 63); g.shade(); if (!near) { lamp(o, f, u, y, .3, [255, 190, 118], 190, 12); if (porch && Lw > 9) lamp(o, f, Lw * .15, F + 2.5, 1, [255, 190, 118], 110, 10); } }
}
/** service doors: grey, rust red, blue grey, cream; a house's deep door looks like a hole in these long walls */
const SERVICE: RGB[] = [[142, 150, 150], [128, 82, 66], [92, 116, 126], [190, 184, 166]];
export const behind = (q: K, i: number): K => ({ ...q, k: { ...q.k, door: { l: L.plain, c: SERVICE[(q.k.tone + i) % 4], g: 40 } } });
/** how a long wall is shared out: bays of about three metres; one or two for a shutter, two together for paint */
function bays(q: K, f: Frame) {
  const Lw = f.L, n = Math.max(1, Math.floor((Lw - .3) / 3.05)), bw = Lw / n, R = (v: number) => hash(Math.round(f.x * 3), Math.round(f.z * 3), v), paint = Lw >= 11 && n >= 3 ? 1 + Math.floor(R(65) * Math.max(1, n - 2)) % Math.max(1, n - 2) : -1, roll: number[] = [];
  const free = [...Array(n).keys()].filter((i) => paint < 0 || i < paint || i > paint + 1);
  if (Lw >= 9 && q.k.story !== 'luna') for (let m = 0; m < (Lw >= 24 ? 2 : 1) && free.length > 1; m++) roll.push(free.splice(Math.floor(R(67 + m) * free.length), 1)[0]);
  return { n, bw, paint, roll };
}
/** the windows and doors of a wall that is not on a road: sorts mixed, never two alike side by side, unevenly set, a service door on every wall long enough */
export function backItems(q: K, f: Frame, key: number): Item[] {
  const Lw = f.L; if (Lw < 1.7 || q.k.story === 'luna' && Lw < 4) return []; const R = (i: number, n: number) => hash(key * 7 + Math.round(f.x + f.z), i, n), { n, bw, paint, roll } = bays(q, f), o: Item[] = [];
  let last = -1, doors = 0;
  for (let i = 0; i < n; i++) { if (paint >= 0 && (i === paint || i === paint + 1) || roll.includes(i)) continue; let v = Math.floor(R(i, 63) * 6); if (v === last) v = (v + 1) % 6; last = v; const c = bw * (i + .5) + (R(i, 64) - .5) * Math.max(0, bw - 1.9);
    if (v === 0 && bw > 1.4) o.push({ c, w: .95, h: .6, sill: 1.72, t: 'w' }); else if (v === 1 && bw > 1.7) o.push({ c, w: 1.2 + R(i, 68) * .3, h: 1.1, sill: .98, t: 'w' }); else if (v === 2 && bw > 1.3) { o.push({ c, w: .95, h: 2.08, sill: .02, t: 'd' }); doors++; } else if (v === 4 && bw > 2.3) { o.push({ c: c - .5, w: .64, h: .48, sill: 1.85, t: 'w' }, { c: c + .5, w: .64, h: .48, sill: 1.85, t: 'w' }); } }
  if (!doors && Lw >= 5.5 && o.length) { const i = Math.floor(o.length / 2); o[i] = { c: o[i].c, w: .95, h: 2.08, sill: .02, t: 'd' }; }
  return o;
}
/** the triangle over a gable end: a louvre under the ridge, and on a big blank one the name painted where the whole lot can read it */
export function gable(q: K, f: Frame, i: number, named: boolean) {
  const { g, k, s } = q, E = k.eave, Lw = f.L; if (k.ridge < 0 || k.ridge % 2 === i % 2) return false;
  const rise = Lw / 2 * k.pitch; if (rise < 1.15) return false;
  if (q.l) { const y = E + rise - .92, u = Lw / 2; g.use(pl([40, 42, 42], 10)).shade(.6, .7); f.face(g, u - .36, u + .36, y, y + .5, .03); g.use(weather(k.trim, f)).shade(.8, 1, .2, .2); f.box(g, u - .42, u - .36, y - .06, y + .56, .02, .08, 31); f.box(g, u + .36, u + .42, y - .06, y + .56, .02, .08, 31); f.box(g, u - .36, u + .36, y + .5, y + .56, .02, .08, 7); for (let v = y - .06; v < y + .45; v += .11) f.box(g, u - .36, u + .36, v, v + .045, .02, .075, 7); g.shade(); }
  if (!named || k.story) return false;
  const w = Math.min(9, Lw * .3, (rise - .55) / (k.pitch / 2 + .2) * .5 * 2), h = w / 5; if (w < 4.6 || .3 + h > (Lw - w) / 2 * k.pitch) return false;
  nameBoard(q, f, Lw / 2, E + .3, w, .075, k.board >= 0 ? k.board : Math.floor(hash(Math.round(s.b.cx), Math.round(s.b.cz), 61) * 8) * 2 + 1, false);
  return true;
}
/** what hangs on such a wall (all storeys at once) */
export function backWall(q: K, f: Frame, items: Item[], i: number, blind: boolean) {
  const { g, k, s, o } = q, F = k.floor, E = k.eave, near = q.l === 2, key = i * 97 + Math.round(f.x * 3 + f.z * 5), R = (n: number, j = 0) => hash(key + j * 13, n, 66), Lw = f.L; if (Lw < 2) return;
  const P = weather(k.wall, f), dc = SERVICE[(k.tone + i) % 4], { bw, paint: pb, roll } = bays(q, f);
  const titled = gable(q, f, i, true);
  for (const [j, e] of items.entries()) { const a = e.c - e.w / 2, b = e.c + e.w / 2, sy = F + e.sill;
    if (e.t === 'd') { if (q.l === 0) { g.use(pl(dc, 20)).shade(.7, .9, .2, .1); f.face(g, a, b, F, sy + e.h, .03); g.shade(); } else if (near && o) { if (R(30, j) < .7) shed(q, f, a - .25, b + .25, sy + e.h + .16, .55, TIN[Math.floor(R(31, j) * 4)], key + j); g.use({ l: L.concrete, c: below([176, 170, 156]) }).shade(.7, .95, .4, .2); f.box(g, a - .15, b + .15, q.B - .05, F + .02, 0, .5, 27); g.shade(); rust(o.s, f, b - .12, F + .5, .12, .45, key + j, -.04); } continue; }
    if (!near) continue; stains(q, f, a, b, sy, P.c, key + j);
    if (e.sill > 1.5) { /* bars */ g.use(pl([92, 90, 84], 50)).shade(.8, 1, .3, .2); for (let u = a + .09; u < b - .04; u += .15) f.box(g, u - .009, u + .009, sy - .02, sy + e.h + .02, .0, .018, 25); f.box(g, a - .03, b + .03, sy + e.h * .3, sy + e.h * .3 + .02, .012, .024, 7); g.shade(); if (o) rust(o.s, f, a + .12, sy - .07, .09, .5, key + j, .0095); } }
  // ---- the shutters of the store behind, let down and mounted on the face of the wall
  for (const [m, at] of roll.entries()) { const c = bw * (at + .5), w = Math.min(bw - .25, 2.3 + R(32, m) * .9), a = c - w / 2, b = c + w / 2, y = Math.min(F + 2.75, E - .5), col: RGB = [[182, 182, 172], [92, 112, 122], [150, 100, 80], [176, 170, 150]][Math.floor(R(33, m) * 4)] as RGB;
    if (!near) { g.use({ l: L.shutter, c: col }).shade(.75, 1, .3, .1); f.face(g, a, b, F, y, .03); g.use(pl([104, 104, 100], 40)); f.box(g, a - .08, b + .08, y, y + .28, 0, .2, 31); g.shade(); continue; }
    for (let v = F + .02, n = 0; v < y - .01; v += .11, n++) { g.use({ l: L.plain, c: times(col, n % 2 ? .92 : 1.04), g: 60 }).shade(n % 2 ? .8 : 1, 1, v - F < .5 ? .5 : .12, .1); f.box(g, a, b, v, Math.min(y, v + .108), .004, n % 2 ? .028 : .038, 7); }
    g.use(pl([108, 108, 102], 70)).shade(.8, 1, .35, .2); for (const u of [a - .09, b + .01]) f.box(g, u, u + .08, F, y, 0, .065, 31); f.box(g, a - .1, b + .1, y, y + .28, 0, .22, 63); f.box(g, a, b, F + .02, F + .1, .03, .055, 39); g.use({ l: L.concrete, c: below([170, 164, 150]) }).shade(.8, .95, .4, .2); f.box(g, a - .2, b + .2, q.B - .06, F + .01, 0, .75, 27); g.shade();
    if (o) { rust(o.s, f, a + .12, y, .12, .8, key + m, .04); rust(o.s, f, c, F + .5, w - .3, .46, key + m + 1, .042); } }
  // ---- a darker band along the foot, where the last painter had a second tin
  if (q.l && k.kind === 'shop' && k.tone % 4 !== 3 && hash(Math.round(s.b.cx), 7, 69) < .6) { const top = F + .86; let u = 0; g.use({ ...P, c: times(P.c, .7) }).shade(.85, 1, .25, .05); for (const e of [...items.filter((e) => e.t === 'd'), ...roll.map((at) => ({ c: bw * (at + .5), w: bw - .1 })), { c: Lw + .09, w: .18 }].sort((p, r) => p.c - r.c)) { const a = e.c - e.w / 2 - .09; if (a - u > .05) f.face(g, u, a, F, top, .006); u = Math.max(u, e.c + e.w / 2 + .09); } g.shade(); }
  // ---- the meters all together in one place, a cooling machine or two wherever the last man found room
  const free: number[] = []; { let u = .2; for (const e of [...[...items.map((e) => e.t === 'd' ? { ...e, w: e.w + .55 } : e), ...roll.map((at) => ({ c: bw * (at + .5), w: bw - .05 } as Item))].sort((p, r) => p.c - r.c), { c: Lw - .2, w: 0 } as Item]) { const a = e.c - e.w / 2 - .1; for (let v = u + .55; v <= a - .55 + 1e-6; v += .7 + R(40, free.length) * 1.3) free.push(v); u = Math.max(u, e.c + e.w / 2 + .1); } }
  const spots = free.filter((u) => pb < 0 || u < bw * pb - .2 || u > bw * (pb + 2) + .2), take = (n: number) => { if (!spots.length) return -1; const u = spots.splice(Math.floor(R(1, n) * spots.length), 1)[0]; for (let v = spots.length - 1; v >= 0; v--) if (Math.abs(spots[v] - u) < 1.1) spots.splice(v, 1); return u; };
  /* a round building is made of many short walls: each cannot have its own set */ const short = Lw < 4.5;
  if (near && o && (!short || R(12) < .14)) {
    let um = take(0); const room = um >= 0, many = room && Lw > 14 ? 2 + Math.floor(R(6) * 2) : 1, ym = room ? F + 1.05 + R(7) * .2 : Math.min(F + 2.45, E - .8); if (!room) um = R(5) < .5 ? .35 : Lw - .35;
    for (let m = 0; m < many; m++) { const u = um + (m - (many - 1) / 2) * .34, hh = .36 + R(8, m) * .14; g.use(pl(m % 2 ? [140, 144, 142] : [166, 168, 162], 50)).shade(.85, 1, .2, .2); f.box(g, u - .13, u + .13, ym, ym + hh, 0, .13, 31); f.box(g, u - .11, u + .11, ym + hh + .04, ym + hh + .26, 0, .09, 31); disc(g, f, u, ym + hh + .15, .09, .08, 10); pipe(g, f, [[u + .05, ym + hh + .28, .04], [u + .05, E - .06, .04]], .018, 5); mark(o.s, f, D.dial[0], u - .07, u + .07, ym + hh + .08, ym + hh + .22, .098); g.shade(); rust(o.s, f, u - .06, ym, .08, .5, key + m); }
    if (room) { pipe(g.use(pl([150, 152, 150], 60)).shade(), f, [[um, ym, .05], [um, q.B + .1, .05]], .024, 5); g.shade(); }
    const cool = Math.max(1, Math.min(3, Math.round(Lw / 11)));
    for (let m = 0; m < cool; m++) { if (m > 0 && R(2, m) < .25) continue; const u = take(m + 1), y = F + [.3, 1.9, 2.3][Math.floor(R(3, m) * 3)]; if (u < 0) break; split(g, o.s, f, u, Math.min(y, E - .8), key + m); tongues(q, f, u - .3, u + .3, Math.min(y, E - .8) - .04, 2, .7, P.c, key + m + 11, .006); rust(o.s, f, u + .26, Math.min(y, E - .8) - .03, .1, .6, key + m + 2); }
  }
  if (near && o && R(4) < (short ? .12 : .75)) { const u = R(5) < .5 ? .2 : Lw - .2; g.use(pl([188, 190, 186], 50)).shade(.8, 1, .35, .2); pipe(g, f, [[u, E - .06, .09], [u, q.B + .34, .09], [u, q.B + .12, .3]], .042, 6); g.shade(); rust(o.s, f, u, q.B + 1.1, .2, .9, key + 9); }
  // ---- the long blank of the wall: the name or a picture, painted large
  if (pb >= 0 && !blind) { const c = bw * (pb + 1), w = Math.min(6.2, bw * 2 - .5);
    if (R(9) < .35 || k.board < 0 || titled) { if (q.l !== 1) mural(q, f, c - Math.min(2.3, w / 2), c + Math.min(2.3, w / 2), F + .85, Math.min(F + 3.0, E - .45), Math.floor(R(10) * 4), .014); }
    else { const no = k.board, hh = w / 5, y = F + Math.min(1.5, E - F - hh - .5), r = Math.floor(no % 21 / 3), x = no % 3, uv = [x / 3 + .001, (r * 102.4 + 1.2) / 768, x / 3 + .3323, (r * 102.4 + 101) / 768];
      if (q.l === 0) { g.use(pl((BOARDS[no] as RGB[])[0], 8)).shade(.9, 1, .1, .1); f.face(g, c - w / 2, c + w / 2, y, y + hh, .012); g.shade(); } else o!.s.card(f.at(c - w / 2, y, .016), f.at(c + w / 2, y, .016), f.at(c + w / 2, y + hh, .016), f.at(c - w / 2, y + hh, .016), uv, [255, 255, 255], 0, 3, 0, 12 + Math.floor(no / 21));
      if (near && o) { for (const [m, at] of [-.46, .44].entries()) rust(o.s, f, c + w * at, y - .01, .08, .3 + R(8, m) * .4, key + m, .014); } } }
  // ---- the tall boat store carries the yard's name high on its longest sides, where it is read from across the water
  if (k.kind === 'racks' && !blind && E - F > 5.5 && Lw >= 14 && [...Array(s.poly.length / 2).keys()].filter((j) => j !== k.front).sort((a, b) => edgeOf(s.poly, b).L - edgeOf(s.poly, a).L).indexOf(i) < 3) { const w = Math.min(9.5, Lw * .46), L0 = [7, 29]; nameBoard(q, f, Lw * (i % 2 ? .58 : .44), E - w / 5 - 1.15, w, .05, L0[i % 2], false); }
  void block; void way; void LINE; void s;
}
