import { FACE, LAYER, type RGB } from './types';
import { Buf, Path, Solid, uvOf } from './geom';
import { crown, deck, hip, soffit } from './fronts';
import type { Style } from './style';
/** The far city: flat walls whose windows the facade shader paints from the same bays and storeys the near fronts are built with.
 *  uv = bay, storey (x256) | col = wall colour, seed | nrm.w = mirror | dat = FACE, layer, window width, window height (share of the bay / storey) | ext = sill share, bay width x16, storey x32, bays | cell = cell x, z, glass tint 3-3-2, chance of light */
export class Mass extends Buf { constructor() { super(true, true); } }
const FACES = { punched: FACE.punched, ribbon: FACE.ribbon, curtain: FACE.curtain, balcony: FACE.balcony, garage: FACE.garage, blank: FACE.blank }, B8 = (v: number) => Math.max(0, Math.min(255, Math.round(v))), t332 = (c: RGB) => (c[0] >> 5 << 5) | (c[1] >> 5 << 2) | (c[2] >> 6);
export function mass(m: Mass, s: Style) {
  const b = s.b, seed = b.seed & 255; m.cc = b.cell; const cellTail = () => { const n = (m.nv - 4) * 4; for (let i = 0; i < 4; i++) { m.cell![n + i * 4 + 2] = t332(s.tint); m.cell![n + i * 4 + 3] = B8(s.lit * 255); } };
  const quad = (p: Path, u0: number, u1: number, y0: number, y1: number, face: number, c: RGB, l: number, bu: (u: number) => number, v0: number, v1: number, w: number, h: number, sill: number, bw: number, fh: number, n: number) => { const a = p.at(u0), e = p.at(u1), dx = e[0] - a[0], dz = e[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L; m.e4 = [B8(sill * 255), B8(bw * 16), B8(fh * 32), Math.min(255, n)]; const V = (q: number[], y: number, u: number, v: number) => m.vert(q[0], y, q[1], nx, 0, nz, s.mirror, c[0], c[1], c[2], seed, bu(u) * 256, v * 256, face, l, B8(w * 255), B8(h * 255)); const i = V(a, y0, u0, v0); V(e, y0, u1, v0); V(e, y1, u1, v1); V(a, y1, u0, v1); m.tri(i, i + 1, i + 2); m.tri(i, i + 2, i + 3); cellTail(); };
  if (s.cap !== 'canopy') for (const r of s.runs) { const p = r.path, c = p.cuts(0, p.L), bu = (u: number) => (r.bays ? (u - r.m) / r.bw : 0), blind = !r.bays || !!r.art || (r.front === 0 && r.gap < 2.2), y0 = b.base + s.gh, w = s.win, wall = s.wall, n = s.nf - (s.gh ? 1 : 0), street = r.front >= 2;
    for (let i = 0; i < c.length - 1; i++) { const u0 = c[i], u1 = c[i + 1], low = s.gh ? b.base - 1.4 : b.base;
      if (s.gh) { const glassy = !blind && (s.grd === 'lobby' || (street && (s.grd === 'shop' || s.grd === 'loggia' || s.grd === 'arcade'))), g = blind || s.grd === 'plain' ? FACE.blank : glassy ? FACE.shop : s.grd === 'garage' ? (r.front === 4 && s.face === 'garage' ? FACE.shop : street && s.face === 'garage' ? FACE.garage : FACE.blank) : FACE.punched; quad(p, u0, u1, low, y0, g, wall.c, wall.l, bu, (low - b.base) / s.gh, 1, glassy ? .9 : Math.min(.9, w.w), glassy ? .66 : Math.min(.7, w.h / s.gh), glassy ? .08 : w.sill / s.gh, r.bw, s.gh, r.bays); }
      const cutK = blind ? 0 : Math.max(0, Math.min(n, Math.ceil((r.low - y0) / s.fh))), yc = y0 + cutK * s.fh; if (cutK > 0) quad(p, u0, u1, y0, yc, FACE.blank, wall.c, wall.l, bu, 0, 1, 0, 0, 0, 1, 1, 0);
      if (n > cutK) quad(p, u0, u1, yc, s.roofY, blind ? FACE.blank : s.plates ? FACE.garage : FACES[s.face], wall.c, wall.l, bu, cutK, n, Math.min(1, w.w), Math.min(1, w.h / s.fh), w.sill / s.fh, r.bw, s.fh, r.bays);
      if (s.par > 0) quad(p, u0, u1, s.roofY, s.top, FACE.blank, wall.c, wall.l, bu, 0, 1, 0, 0, 0, 1, 1, 0); } }
  // roofs and crowns: ordinary painted faces
  const g = new Solid(); if (s.cap === 'hip') hip(g, s); else if (s.cap === 'flat') { deck(g, s); soffit(g, s); } else { g.use(s.roof); const o = { g, w: null, s: null, lamps: [], posts: [] }; void o; } if (s.crown) crown({ g }, s); if (!g.nv) return; const base = m.nv; m.e4 = [0, 16, 32, 0];
  for (let i = 0; i < g.nv; i++) { const k = i * 4, q = i * 3; m.vert(g.pos[q], g.pos[q + 1], g.pos[q + 2], g.nrm[k] / 127, g.nrm[k + 1] / 127, g.nrm[k + 2] / 127, 0, g.col[k], g.col[k + 1], g.col[k + 2], seed, 0, 0, FACE.roof, g.dat[k], g.dat[k + 1], g.dat[k + 2]); } for (let i = 0; i < g.ni; i += 3) m.tri(base + g.idx[i], base + g.idx[i + 1], base + g.idx[i + 2]);
}
void uvOf; void LAYER;
