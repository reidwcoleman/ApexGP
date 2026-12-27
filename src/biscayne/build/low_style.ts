import { LAYER as L, TYPE as T, hex, type RGB } from './types';
import type { Run, Style } from './style';
import TIGHT from './low_tight.json';
/** What sets one low house (up to about eight storeys) apart from the next, beyond its colours: who lives there, how the entrance is dressed, awnings, shutters, bars, machines, corner windows.
 *  Everything comes from the seed and the place, so that every distance builds the same house. Used by low_walls, low_front, low_roof. */
export const hash = (a: number, b: number, c = 0) => { let h = Math.imul(a + 17, 374761393) ^ Math.imul(b + 31, 668265263) ^ Math.imul(c + 7, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export interface LowLook {
  /** 0 a painted hotel on the beach, 1 a back street nobody looks after */ poor: number;
  /** share of windows with a cooling machine; true = through the wall below the sill */ ac: number; through: boolean;
  /** over the windows: 0 nothing, 1 aluminium awnings, 2 cloth hoods */ awn: 0 | 1 | 2; awnC: RGB;
  /** folding storm shutters beside the windows */ storm: boolean; /** bars before the lowest windows: 0 none, 1 straight, 2 with diamonds */ bars: 0 | 1 | 2;
  /** a painted foot of the wall, metres high (0 = none) */ foot: number; footC: RGB;
  /** the middle of the front: -1 none, 0 glass blocks, 1 coloured field with two fluted tubes, 2 steps round the door, 3 coral stone and portholes, 4 Spanish */ front: number;
  /** top of the wall to the street: 0 straight, 1 steps up in the middle, 2 Spanish curve with tiles */ crest: 0 | 1 | 2;
  /** three small air holes in a row under the roof */ holes: boolean; /** machine boxes with pipes on the side walls */ split: number; stairs: boolean;
  /** a lane runs right along the wall: nothing may stand before it (tools/biscayne/facade/onlane.mjs write) */ tight: boolean;
}
const NEAR_LANE = new Set(TIGHT as number[]);
const LOW: Set<number> = new Set([T.deco_hotel, T.med_revival, T.mimo, T.walkup, T.shopfront, T.house, T.villa, T.warehouse, T.civic, T.hotel_slab]);
const POOR: Record<number, number> = { 0: .05, 1: .34, 2: .25, 3: .1, 4: .1, 6: 0, 7: .05, 8: .45, 9: .2, 10: .3, 11: .1, 12: .85, 13: .7, 14: .5, 15: .68 };
export function low(s: Style): LowLook | null { return s.low ?? null; }
const D90 = (a: Run, b: Run) => { const p = a.path, q = b.path, n = p.n, ax = p.p[n * 2 - 2] - p.p[n * 2 - 4], az = p.p[n * 2 - 1] - p.p[n * 2 - 3], bx = q.p[2] - q.p[0], bz = q.p[3] - q.p[1], k = Math.hypot(ax, az) * Math.hypot(bx, bz) || 1; return { c: (ax * bx + az * bz) / k, turn: (az * bx - ax * bz) / k, join: Math.hypot(p.p[n * 2 - 2] - q.p[0], p.p[n * 2 - 1] - q.p[1]) < .05 }; };
/** last step of describe() */
export function lowLook(s: Style, own: boolean): void {
  const b = s.b, t = b.type, R = (k: number) => hash(b.seed, 700 + k, b.i & 255); if (!s.ground || b.h > 29 || !LOW.has(t) || s.tw) return;
  const poor = Math.max(0, Math.min(1, (POOR[b.zone] ?? .4) + (R(0) - .5) * .4)), flat = t === T.walkup || t === T.house, beach = b.zone <= 3, villa = t === T.villa || t === T.civic;
  const k: LowLook = s.low = { poor, ac: villa ? 0 : t === T.warehouse ? .1 : t === T.deco_hotel || t === T.mimo || t === T.hotel_slab ? (b.zone === 0 ? .06 : .3) : .26 + poor * .34, through: R(1) < (t === T.med_revival ? .3 : .6), awn: 0, awnC: [240, 238, 230], storm: !villa && s.win.kind !== 'arch' && R(2) < (flat ? .3 : .14), bars: 0, foot: 0, footC: [120, 116, 110], front: -1, crest: 0, holes: false, split: villa ? .1 : .16 + poor * .3, stairs: false, tight: NEAR_LANE.has(b.i) };
  if (flat || (t === T.med_revival && s.win.kind !== 'arch') || (t === T.mimo && !own)) { const h = R(3); if (h < (flat ? .30 : .2)) k.awn = 1; else if (h < (flat ? .36 : .42)) k.awn = 2; } if (s.win.kind === 'shutter' || s.brow) k.awn = k.awn && R(4) < .5 && s.win.kind !== 'shutter' ? k.awn : 0; if (k.awn) s.brow = false;
  k.awnC = k.awn === 1 ? (R(5) < .55 ? [240, 239, 233] : hex(['#7fa79a', '#c9a27a', '#8fa9bd', '#b9b29f'][Math.floor(R(6) * 4)])) : (R(5) < .5 ? s.accent.c : hex(['#2d5f4e', '#7c2f35', '#2c3f63', '#b08a3e'][Math.floor(R(6) * 4)]));
  if (!villa && poor > .42 && R(7) < .72) k.bars = R(8) < .6 ? 1 : 2; if (!villa && t !== T.warehouse && R(9) < (t === T.shopfront ? .5 : .34)) { k.foot = .42 + Math.floor(R(10) * 3) * .06; k.footC = R(11) < .4 ? (s.wall.c.map((v) => v * .72) as RGB) : R(11) < .7 ? hex(['#6d6a66', '#8c4a35', '#5f6f72', '#7a6a58'][Math.floor(R(12) * 4)]) : s.accent.c; }
  // rough plaster on Spanish houses and old flats
  if (s.wall.l !== L.brick && ((t === T.med_revival && R(13) < .7) || (!beach && flat && R(13) < .42) || (beach && t === T.walkup && s.cap === 'hip' && R(13) < .6))) { const same = s.pier.l === s.wall.l; s.wall = { ...s.wall, l: L.rough }; s.pier = same ? { ...s.pier, l: L.rough } : s.pier; }
  if (s.cap === 'flat' && s.par > .3) { k.holes = !villa && t !== T.warehouse && R(14) < .7; if (!own && t !== T.villa && R(15) < (t === T.walkup ? .55 : t === T.shopfront ? .45 : 0)) k.crest = s.wall.l === L.rough || (!beach && R(16) < .6) ? 2 : 1; }
  // flats and hotels without a sign tower get a dressed entrance
  if (!s.feat && !own && s.cap === 'flat' && (t === T.walkup || t === T.mimo || t === T.deco_hotel || t === T.med_revival) && s.grd === 'flats' && s.nf > 1) { let at = -1, sc = 0; s.runs.forEach((q, i) => { const v = q.front >= 2 && q.bays >= 2 && q.path.straight && !q.art ? q.front * 10 + q.path.L * .3 : 0; if (v > sc) { sc = v; at = i; } }); if (at >= 0) { k.front = s.wall.l === L.rough || t === T.med_revival ? 4 : Math.floor(R(17) * 4); s.feat = { run: at, bay: Math.floor(s.runs[at].bays / 2), kind: 'tower' }; if (k.crest === 1) k.crest = 0; } }
  k.stairs = !beach || b.zone === 1 ? (t === T.walkup || t === T.shopfront || t === T.med_revival || t === T.deco_hotel) && s.nf >= 3 && s.bal !== 'gallery' && R(18) < .5 : false;
  // corners that catch the light, and windows that go round them
  const n = s.runs.length, soft = b.h < 29; for (let i = 0; i < n && n > 1; i++) { const a = s.runs[i], q = s.runs[(i + 1) % n], c = D90(a, q); if (!c.join || c.turn < .3) continue; if (soft) { a.path.soft1 = q.path.soft0 = true; const e = (r: Run, end: boolean) => { const p = r.path, j = end ? p.n - 2 : 0, dx = p.p[j * 2 + 2] - p.p[j * 2], dz = p.p[j * 2 + 3] - p.p[j * 2 + 1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; }, u = e(a, true), v = e(q, false), x = u[0] + v[0], z = u[1] + v[1], l = Math.hypot(x, z) || 1; a.path.bend1 = q.path.bend0 = [x / l, z / l]; }
    if (own || !(t === T.walkup || t === T.mimo || t === T.deco_hotel) || s.face !== 'punched' || !(s.win.kind === 'sash' || s.win.kind === 'band') || Math.abs(c.c) > .1 || hash(b.seed, 731) > .62) continue; const ok = (r: Run) => r.path.straight && r.bays >= 2 && !r.art && r.low < 0 && (r.front > 0 || r.gap > 3) && r.path.L > 5; if (!ok(a) || !ok(q) || Math.max(a.front, q.front) < 1) continue; a.cb = q.ca = true; }
  for (const r of s.runs) if (r.ca || r.cb) { r.m = 0; r.bw = r.path.L / r.bays; if (s.feat && s.runs[s.feat.run] === r) { if (r.bays < 3) { r.ca = r.cb = false; } else s.feat.bay = Math.max(1, Math.min(r.bays - 2, s.feat.bay)); } }
  for (let i = 0; i < n; i++) { const a = s.runs[i], q = s.runs[(i + 1) % n]; if (n < 2 || !a.cb !== !q.ca) { a.cb = false; q.ca = false; } }
}
/** where the middle of the opening in bay i lies, from the start of the wall; q = half its width */
export const winAt = (r: Run, i: number, q: number) => (i === 0 && r.ca ? q : i === r.bays - 1 && r.cb ? r.path.L - q : r.m + (i + .5) * r.bw);
