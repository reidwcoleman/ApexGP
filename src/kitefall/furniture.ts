import { G, H, rng } from './shared.ts';
import type { Geo, Paint } from './geo.ts';
import type { PropDef } from './propkit.ts';
import { kit } from './kit.ts';
import { HOME } from './homekit.ts';

/**
 * What people live among: furniture that stands with its back to a wall (back at -z, facing +z), things hung on walls
 * and from beams, and the clutter of streets, gardens and fields.
 */
const W = (c = 0x9a6a44, turn = false): Paint => ({ l: 'wood', c, b: 0.014, turn });
const DK = 0x6b4a33, MID = 0x9a6a44, PALE = 0xc99a66, CREAM = 0xf4ead2, RUST = 0xd9573f, SEA = 0x2f8f8a, GOLD = 0xe6b23e, NAVY = 0x2f4f6c;
const IRON: Paint = { l: 'plate', c: 0x434d54, metal: 0.5, b: 0.01 }, BR: Paint = { l: 'plain', c: 0xd99a4a, metal: 0.75, b: 0.008 }, COP: Paint = { l: 'plain', c: 0xc9794a, metal: 0.75, b: 0.01 };
const P = (c: number, glow = 0): Paint => ({ l: 'plain', c, glow }), C = (c: number, b = 0.02): Paint => ({ l: 'cloth', c, b });
const ST = (c = 0xe2dac9, b = 0.03): Paint => ({ l: 'stone', c, b });
const legs = (g: Geo, x: number, z: number, h: number, t = 0.07, c = DK) => { for (const a of [-x, x - t]) for (const b of [-z, z - t]) g.box(a, 0, b, a + t, h, b + t, W(c)); };
const jar = (g: Geo, x: number, y: number, z: number, r: number, h: number, c: number, seg = 8) => g.at(x, y, z).lathe([[0, 0], [r * 0.8, 0], [r, h * 0.35], [r * 0.85, h * 0.7], [r * 0.5, h * 0.85], [r * 0.6, h], [0, h]], seg, P(c)).end();
const candle = (g: Geo, x: number, y: number, z: number) => g.cyl(x, y, z, 0.05, 0.05, 0.02, 8, BR).cyl(x, y + 0.02, z, 0.018, 0.018, 0.13, 6, P(CREAM)).ball(x, y + 0.175, z, [0.012, 0.028, 0.012], 1, P(0xffc46a, 1.6));
const D = (w: number, d: number, h: number, hp = 60, mat: PropDef['mat'] = 'wood', far = 42): Omit<PropDef, 'make'> => ({ col: [[0, 0, 0, 0, w / 2, h, d / 2]], hp, mat, give: Math.round(6 + hp / 7), far, r: Math.max(w, h) * 0.75 });
const SOFT = (r: number, far = 36): Omit<PropDef, 'make'> => ({ col: [], hp: 20, mat: 'wood', give: 4, far, r });

export const FURNITURE: Record<string, PropDef> = {
  bath: {
    make(g, lod) {
      const T: Paint = { l: 'plain', c: 0xffffff, t: 1, b: 0.03 };
      g.box(-0.82, 0.16, -0.36, 0.82, 0.62, -0.28, T).box(-0.82, 0.16, 0.28, 0.82, 0.62, 0.36, T).box(-0.86, 0.16, -0.36, -0.76, 0.62, 0.36, T).box(0.76, 0.16, -0.36, 0.86, 0.62, 0.36, T).box(-0.8, 0.14, -0.32, 0.8, 0.22, 0.32, T).box(-0.76, 0.46, -0.28, 0.76, 0.48, 0.28, { l: 'plain', c: 0x8fdfe6, metal: 0.2 });
      if (lod) return;
      for (const x of [-0.7, 0.7]) for (const z of [-0.26, 0.26]) g.ball(x, 0.08, z, 0.08, 1, BR);
      g.tube([[0.6, 0.6, -0.34, 0.02], [0.6, 0.86, -0.34, 0.02], [0.6, 0.88, -0.2, 0.018], [0.6, 0.82, -0.18, 0.018]], 6, BR);
      for (const [x, y, r] of [[-0.5, 0.5, 0.12], [-0.34, 0.5, 0.09], [-0.55, 0.51, 0.08]]) g.ball(x, y, 0.05, r, 1, P(0xffffff));
    }, ...D(1.75, 0.76, 0.64, 70, 'stone'),
  },
  basin: {
    make(g, lod) {
      const T: Paint = { l: 'plain', c: 0xffffff, t: 1, b: 0.02 };
      g.box(-0.11, 0, -0.12, 0.11, 0.72, 0.1, T).box(-0.33, 0.72, -0.24, 0.33, 0.86, 0.24, T).box(-0.25, 0.84, -0.14, 0.25, 0.865, 0.18, P(0x9fd3da));
      if (lod) return;
      g.tube([[0, 0.86, -0.19, 0.018], [0, 1.02, -0.19, 0.018], [0, 1.02, -0.08, 0.014]], 6, BR).box(-0.28, 1.24, -0.3, 0.28, 1.96, -0.26, W(MID)).box(-0.24, 1.28, -0.265, 0.24, 1.92, -0.25, { l: 'plain', c: 0xcfe6ec, metal: 0.6 });
    }, ...D(0.66, 0.5, 0.9, 50, 'stone'),
  },
  hearth: {
    make(g, lod) {
      g.box(-0.85, 0, -0.25, -0.5, 1.15, 0.25, { l: 'brick', c: 0xffffff, t: 0.5, b: 0.02 }).box(0.5, 0, -0.25, 0.85, 1.15, 0.25, { l: 'brick', c: 0xffffff, t: 0.5, b: 0.02 }).box(-0.85, 1.1, -0.25, 0.85, 1.35, 0.25, { l: 'brick', c: 0xffffff, t: 0.5, b: 0.02 });
      g.box(-0.6, 1.35, -0.25, 0.6, H - 0.02, 0.1, { l: 'plaster', c: 0xf0e2cc }).box(-0.5, 0, -0.25, 0.5, 1.12, -0.18, P(0x2a2220)).box(-0.95, 0, -0.25, 0.95, 0.06, 0.55, ST(0xbdb3a4)).box(-0.95, 1.35, -0.25, 0.95, 1.44, 0.34, W(DK, true));
      for (let n = 0; n < 3; n++) g.at(-0.3 + n * 0.02, 0.12 + (n === 2 ? 0.1 : 0), -0.08 + (n % 2) * 0.16, 0.1 * n, 0, -Math.PI / 2).cyl(0, 0, 0, 0.055, 0.05, 0.6, 7, { l: 'bark', c: 0x6b4a33 }).end();
      for (let n = 0; n < (lod ? 3 : 7); n++) { const x = -0.24 + n * (lod ? 0.22 : 0.08), h = 0.2 + ((n * 5) % 4) * 0.07; g.tube([[x, 0.12, 0, 0.055], [x + 0.02, 0.12 + h * 0.5, 0.01, 0.045], [x - 0.01, 0.12 + h, 0, 0.004]], 5, { l: 'plain', c: n & 1 ? 0xff8a2a : 0xffc24a, glow: 2.2, sway: 0.5 }); }
      if (lod) return;
      candle(g, -0.7, 1.44, 0.1); candle(g, 0.72, 1.44, 0.1); jar(g, -0.35, 1.44, 0.08, 0.07, 0.2, SEA);
      g.box(-0.12, 1.44, 0.02, 0.18, 1.74, 0.16, W(MID)).at(0.03, 1.62, 0.165, 0, Math.PI / 2).cyl(0, 0, 0, 0.1, 0.1, 0.012, 16, P(CREAM)).end();
      for (const x of [0.64, 0.7]) g.tube([[x, 0.06, 0.38, 0.01], [x + 0.02, 0.8, 0.28, 0.01]], 5, IRON);
    }, ...D(1.75, 0.5, H - 0.05, 260, 'stone', 44),
  },
  range: {
    make(g, lod) {
      g.box(-0.6, 0.08, -0.32, 0.6, 0.86, 0.3, IRON).box(-0.64, 0.86, -0.34, 0.64, 0.93, 0.34, { ...IRON, c: 0x2f373c }).cyl(-0.4, 0.93, -0.2, 0.075, 0.075, H - 0.95, 10, IRON);
      g.box(-0.5, 0.36, 0.3, -0.04, 0.76, 0.325, { ...IRON, c: 0x59666c }).box(0.06, 0.2, 0.3, 0.5, 0.76, 0.325, { ...IRON, c: 0x59666c }).box(-0.44, 0.4, 0.32, -0.1, 0.5, 0.33, P(0xff8a2a, 1.4));
      if (lod) return;
      for (const x of [-0.5, 0.5]) for (const z of [-0.25, 0.22]) g.cyl(x, 0, z, 0.03, 0.045, 0.09, 6, IRON);
      g.box(-0.42, 0.68, 0.33, -0.12, 0.7, 0.36, BR).box(0.12, 0.68, 0.33, 0.44, 0.7, 0.36, BR);
      g.at(0.25, 0.93, 0.02).lathe([[0, 0], [0.16, 0], [0.18, 0.04], [0.18, 0.2], [0.15, 0.2], [0.15, 0.14], [0, 0.14]], 14, COP).end().tube([[0.08, 1.11, 0.02, 0.009], [0.25, 1.27, 0.02, 0.009], [0.42, 1.11, 0.02, 0.009]], 5, BR);
      g.at(-0.1, 0.93, 0.12).lathe([[0, 0], [0.11, 0], [0.12, 0.05], [0.1, 0.05], [0, 0.03]], 12, IRON).end().box(-0.11, 0.955, 0.2, -0.09, 0.975, 0.46, IRON);
    }, ...D(1.25, 0.66, 0.93, 160, 'metal'),
  },
  counter: {
    make(g, lod) {
      g.box(-0.9, 0.08, -0.3, 0.9, 0.86, 0.26, { l: 'planks', c: 0xffffff, t: 1 }).box(-0.93, 0.86, -0.32, 0.93, 0.94, 0.32, W(PALE, true)).box(-0.86, 0, -0.26, 0.86, 0.08, 0.2, W(DK));
      if (lod) return;
      for (const x of [-0.86, -0.28, 0.3]) g.box(x, 0.16, 0.26, x + 0.54, 0.8, 0.285, { l: 'wood', c: 0xffffff, t: 1, b: 0.012 }).ball(x + 0.47, 0.5, 0.3, 0.022, 1, BR);
      g.box(-0.8, 0.94, -0.2, -0.3, 0.97, 0.16, W(DK)).ball(-0.55, 1.03, -0.02, [0.19, 0.09, 0.11], 2, P(0xc98a4a)); for (const x of [-0.62, -0.54, -0.46]) g.box(x, 1.1, -0.07, x + 0.02, 1.118, 0.05, P(0xe9c08a));
      for (let n = 0; n < 4; n++) jar(g, 0.05 + n * 0.19, 0.94, -0.18, 0.07, 0.16 + (n % 2) * 0.06, [CREAM, SEA, RUST, GOLD][n]);
      g.at(0.62, 0.94, 0.08).lathe([[0, 0], [0.1, 0], [0.17, 0.09], [0.15, 0.09], [0.08, 0.02], [0, 0.02]], 14, P(0x7fb7be)).end(); for (const [x, z, c] of [[0.58, 0.06, 0xe8604a], [0.68, 0.1, 0xf2a23e], [0.63, 0.0, 0x8fb34a]]) g.ball(x, 1.02, z, 0.05, 1, P(c));
    }, ...D(1.86, 0.64, 0.94, 80),
  },
  dresser: {
    make(g, lod) {
      g.box(-0.75, 0.06, -0.22, 0.75, 0.85, 0.22, { l: 'wood', c: 0xffffff, t: 1, b: 0.012 }).box(-0.79, 0.85, -0.23, 0.79, 0.91, 0.25, W(DK, true)).box(-0.73, 0.91, -0.22, 0.73, 1.95, -0.17, { l: 'planks', c: 0xe0e0e0, t: 1 });
      for (const x of [-0.75, 0.69]) g.box(x, 0.91, -0.22, x + 0.06, 1.95, 0.06, W(MID)); for (const y of [1.25, 1.6, 1.93]) g.box(-0.75, y, -0.22, 0.75, y + 0.04, 0.07, W(MID, true));
      if (lod) return;
      for (const x of [-0.7, 0.03]) g.box(x, 0.6, 0.22, x + 0.67, 0.8, 0.245, W(PALE)).box(x, 0.12, 0.22, x + 0.67, 0.56, 0.245, W(PALE)).ball(x + 0.33, 0.7, 0.26, 0.022, 1, BR).ball(x + (x < 0 ? 0.6 : 0.07), 0.36, 0.26, 0.022, 1, BR);
      for (const [y, n] of [[1.29, 5], [1.64, 5]]) for (let q = 0; q < n; q++) g.at(-0.56 + q * 0.28, y + 0.115, -0.1, 0, 1.32).lathe([[0, 0], [0.06, 0.004], [0.115, 0.018], [0.11, 0.026], [0.05, 0.012], [0, 0.012]], 14, P(q % 2 === (y > 1.5 ? 1 : 0) ? CREAM : 0x7fa9c8)).end();
      jar(g, -0.5, 0.91, 0.05, 0.09, 0.24, NAVY); jar(g, 0.5, 0.91, 0.05, 0.07, 0.18, GOLD); candle(g, 0.1, 0.91, 0.08);
    }, ...D(1.58, 0.48, 1.97, 90),
  },
  wardrobe: {
    make(g, lod) {
      g.box(-0.6, 0.08, -0.28, 0.6, 2.05, 0.26, { l: 'wood', c: 0xffffff, t: 1, b: 0.016 }).box(-0.66, 2.05, -0.3, 0.66, 2.15, 0.32, W(DK, true)).box(-0.63, 0, -0.29, 0.63, 0.1, 0.3, W(DK, true));
      if (lod) return;
      for (const x of [-0.56, 0.02]) g.box(x, 0.16, 0.26, x + 0.54, 1.98, 0.285, W(MID)).box(x + 0.07, 0.24, 0.28, x + 0.47, 0.95, 0.3, W(PALE)).box(x + 0.07, 1.05, 0.28, x + 0.47, 1.9, 0.3, W(PALE));
      for (const x of [-0.06, 0.06]) g.ball(x, 1.0, 0.31, 0.024, 1, BR); g.box(-0.45, 2.15, -0.2, 0.2, 2.38, 0.2, { l: 'cloth', c: 0x8c5a3a, b: 0.03 }).box(-0.3, 2.14, 0.19, -0.24, 2.39, 0.215, BR);
    }, ...D(1.26, 0.6, 2.15, 100),
  },
  desk: {
    make(g, lod) {
      g.box(-0.7, 0.7, -0.33, 0.7, 0.78, 0.33, { l: 'wood', c: 0xffffff, t: 1, b: 0.014, turn: true }).box(-0.68, 0.06, -0.3, -0.28, 0.7, 0.28, W(MID)); legs(g, 0.68, 0.3, 0.7);
      if (lod) return;
      for (const y of [0.1, 0.3, 0.5]) g.box(-0.65, y, 0.28, -0.31, y + 0.17, 0.3, W(PALE)).ball(-0.48, y + 0.085, 0.31, 0.018, 1, BR);
      // a chart of the island, pinned down; a globe; ink
      g.at(0.12, 0.783, 0.02, 0.12).box(-0.36, 0, -0.24, 0.36, 0.006, 0.24, P(0xefe0b8)).box(-0.2, 0.006, -0.12, 0.16, 0.009, 0.13, P(0x9dbb6a)).box(-0.3, 0.006, -0.2, -0.22, 0.009, -0.12, P(RUST)).end().ball(0.44, 0.8, 0.2, 0.025, 1, BR);
      g.cyl(-0.5, 0.78, -0.1, 0.075, 0.06, 0.03, 10, W(DK)).ball(-0.5, 0.95, -0.1, 0.12, 2, P(0x4f9cb0)).tube([[-0.5, 0.81, -0.1, 0.01], [-0.37, 0.95, -0.1, 0.01], [-0.5, 1.09, -0.1, 0.01]], 5, BR); jar(g, 0.56, 0.78, -0.2, 0.04, 0.07, 0x1c2430); g.tube([[0.56, 0.84, -0.2, 0.004], [0.64, 1.04, -0.24, 0.012]], 4, P(CREAM)); candle(g, -0.2, 0.78, -0.22);
    }, ...D(1.4, 0.68, 0.78, 60),
  },
  settle: {
    make(g) {
      g.box(-0.8, 0.12, -0.28, 0.8, 0.4, 0.3, W(MID)).box(-0.8, 0.4, -0.28, 0.8, 1.1, -0.2, { l: 'planks', c: 0xc99a66 }); for (const x of [-0.86, 0.78]) g.box(x, 0, -0.3, x + 0.08, 1.12, -0.18, W(DK)).box(x, 0, 0.2, x + 0.08, 0.66, 0.3, W(DK)).box(x, 0.62, -0.26, x + 0.08, 0.69, 0.32, W(DK));
      g.box(-0.76, 0.4, -0.2, 0.0, 0.55, 0.3, { l: 'cloth', c: 0xffffff, t: 1, b: 0.05 }).box(0.0, 0.4, -0.2, 0.76, 0.55, 0.3, { l: 'cloth', c: 0xffffff, t: 1, b: 0.05 }).at(-0.48, 0.74, -0.06, 0.3, -0.35, 0.2).box(-0.19, -0.19, -0.05, 0.19, 0.19, 0.06, C(GOLD, 0.05)).end().at(0.5, 0.74, -0.06, -0.2, -0.35, -0.15).box(-0.19, -0.19, -0.05, 0.19, 0.19, 0.06, C(CREAM, 0.05)).end();
    }, ...D(1.72, 0.62, 0.7, 50),
  },
  workbench: {
    make(g, lod) {
      g.box(-0.9, 0.78, -0.34, 0.9, 0.9, 0.34, W(PALE, true)).box(-0.8, 0.22, -0.28, 0.8, 0.28, 0.28, { l: 'planks', c: 0xb08a62 }); legs(g, 0.84, 0.3, 0.78, 0.12, MID);
      if (lod) return;
      g.box(0.5, 0.9, 0.14, 0.74, 1.06, 0.4, IRON).box(0.54, 0.96, 0.4, 0.7, 1.06, 0.48, IRON).tube([[0.5, 0.94, 0.5, 0.014], [0.74, 0.94, 0.5, 0.014]], 6, BR);
      g.at(-0.5, 0.91, 0, 0.5).box(-0.3, 0, -0.07, 0.24, 0.012, 0.05, { l: 'plate', c: 0xc9d3d6, metal: 0.7 }).box(0.24, 0, -0.06, 0.4, 0.035, 0.06, W(RUST)).end().at(0.1, 0.92, -0.1, -0.4).box(-0.16, 0, -0.015, 0.16, 0.03, 0.015, W(MID)).box(0.12, -0.01, -0.05, 0.18, 0.045, 0.05, IRON).end();
      for (let n = 0; n < 3; n++) g.at(-0.5 + n * 0.42, 0.28, 0).box(-0.17, 0, -0.2, 0.17, 0.26, 0.2, { l: 'planks', c: [0xc99a66, 0x7fb7be, 0xb98653][n], b: 0.01 }).end();
      for (let n = 0; n < 5; n++) g.ball(-0.1 + n * 0.07, 0.92, 0.2 + (n % 2) * 0.05, 0.02, 1, P(0xe9c88a));
    }, ...D(1.84, 0.7, 0.9, 80),
  },
  clock: {
    make(g) {
      g.box(-0.24, 0, -0.17, 0.24, 0.45, 0.17, W(DK)).box(-0.18, 0.45, -0.14, 0.18, 1.45, 0.13, W(MID)).box(-0.25, 1.45, -0.17, 0.25, 2.0, 0.17, W(DK)).at(0, 2.0, 0, 0, 0, 0).box(-0.28, 0, -0.19, 0.28, 0.06, 0.19, W(MID, true)).end();
      g.at(0, 1.73, 0.17, 0, Math.PI / 2).cyl(0, 0, 0, 0.19, 0.19, 0.015, 20, P(CREAM)).end().box(-0.01, 1.73, 0.186, 0.01, 1.87, 0.195, P(0x20262a)).box(0, 1.72, 0.186, 0.1, 1.74, 0.195, P(0x20262a)).box(-0.1, 0.56, 0.13, 0.1, 1.36, 0.135, P(0x3a2a22)).box(-0.008, 0.8, 0.136, 0.008, 1.34, 0.142, BR).at(0, 0.78, 0.14, 0, Math.PI / 2).cyl(0, 0, 0, 0.06, 0.06, 0.012, 14, BR).end();
    }, ...D(0.54, 0.38, 2.05, 50),
  },
  sacks: {
    make(g) { for (const [x, y, z, s, a] of [[-0.3, 0, 0, 1, 0.2], [0.32, 0, 0.04, 1.05, -0.3], [0.02, 0.42, -0.04, 0.95, 0.9]]) g.at(x, y, z, a, 0, 0, s).ball(0, 0.25, 0, [0.31, 0.26, 0.24], 2, { l: 'cloth', c: 0xd8c39a }, (n) => 1 + Math.abs(n.x * n.z) * 0.25).ball(0, 0.52, 0, [0.07, 0.07, 0.07], 1, { l: 'cloth', c: 0xcdb688 }).box(-0.14, 0.2, 0.232, 0.14, 0.36, 0.242, P(0xb05a3a)).end(); }, ...D(1.15, 0.6, 0.85, 40),
  },
  casks: {
    make(g, lod) {
      g.box(-0.85, 0, -0.3, 0.85, 0.14, -0.18, W(DK, true)).box(-0.85, 0, 0.14, 0.85, 0.14, 0.26, W(DK, true));
      for (const [x, y] of [[-0.44, 0.5], [0.44, 0.5], [0, 1.22]]) g.at(x, y, -0.38, 0, Math.PI / 2).lathe([[0, 0], [0.32, 0], [0.4, 0.38], [0.32, 0.74], [0, 0.74]], lod ? 8 : 16, { l: 'wood', c: 0xffffff, t: 1 }).lathe([[0.36, 0.14], [0.375, 0.14], [0.39, 0.22], [0.38, 0.22]], lod ? 8 : 16, IRON).lathe([[0.38, 0.52], [0.39, 0.52], [0.375, 0.6], [0.36, 0.6]], lod ? 8 : 16, IRON).cyl(0, 0.74, 0.18, 0.03, 0.025, 0.09, 6, BR).end();
    }, ...D(1.7, 0.78, 1.55, 110),
  },
  round: {
    make(g, lod) {
      g.lathe([[0, 0.7], [0.58, 0.7], [0.6, 0.73], [0.58, 0.77], [0, 0.77]], lod ? 10 : 22, { l: 'wood', c: 0xffffff, t: 1 }).lathe([[0.3, 0], [0.28, 0.06], [0.07, 0.14], [0.06, 0.4], [0.09, 0.66], [0.2, 0.7]], 10, W(DK));
      if (lod) return;
      g.lathe([[0, 0.775], [0.34, 0.775], [0.35, 0.78]], 20, { l: 'cloth', c: CREAM }); candle(g, 0, 0.78, 0); g.at(0.3, 0.78, 0.12).lathe([[0, 0], [0.07, 0], [0.12, 0.03], [0.1, 0.03], [0, 0.015]], 12, P(0x7fb7be)).end().at(-0.28, 0.78, -0.16).lathe([[0, 0], [0.035, 0], [0.04, 0.09], [0.033, 0.09], [0.03, 0.02], [0, 0.02]], 10, COP).end().ball(0.3, 0.82, 0.12, [0.06, 0.035, 0.05], 1, P(0xc98a4a));
    }, col: [[3, 0, 0, 0, 0.56, 0.78]], hp: 40, mat: 'wood', give: 10, far: 42, r: 1,
  },
  stool: { make(g) { g.lathe([[0, 0.42], [0.19, 0.42], [0.2, 0.45], [0.18, 0.48], [0, 0.48]], 12, { l: 'wood', c: 0xffffff, t: 1 }); for (let n = 0; n < 3; n++) { const a = n * 2.094; g.tube([[Math.cos(a) * 0.1, 0.43, Math.sin(a) * 0.1, 0.02], [Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18, 0.017]], 6, W(DK)); } }, ...SOFT(0.5) },
  rug: {
    make(g, lod) {
      g.box(-1.2, 0.004, -0.85, 1.2, 0.02, 0.85, { l: 'cloth', c: 0xffffff, t: 1 }).box(-1.08, 0.02, -0.73, 1.08, 0.024, 0.73, C(CREAM, 0)).box(-1.0, 0.024, -0.65, 1.0, 0.028, 0.65, { l: 'cloth', c: 0xffffff, t: 1 });
      if (lod) return;
      for (let n = 0; n < 5; n++) g.at(-0.72 + n * 0.36, 0.028, 0, Math.PI / 4).box(-0.12, 0, -0.12, 0.12, 0.004, 0.12, C(n & 1 ? CREAM : GOLD, 0)).end();
      for (let n = 0; n < 22; n++) for (const s of [-1, 1]) g.box(s * 1.2 - (s < 0 ? 0.07 : 0), 0.005, -0.82 + n * 0.077, s * 1.2 + (s > 0 ? 0.07 : 0), 0.014, -0.79 + n * 0.077, P(CREAM));
    }, ...SOFT(1.5),
  },
  pendant: {
    make(g) {
      g.tube([[0, H - 0.24, 0, 0.012], [0, 2.5, 0, 0.012]], 5, IRON).lathe([[0.02, 2.5], [0.06, 2.48], [0.2, 2.32], [0.21, 2.3], [0.17, 2.3], [0.04, 2.44]], 12, { l: 'plain', c: 0x3f7d76, metal: 0.4 }).ball(0, 2.31, 0, 0.07, 1, P(0xffd08a, 1.8));
    }, ...SOFT(3),
  },
  picture: {
    make(g) {
      g.box(-0.46, 1.28, -0.02, 0.46, 1.96, 0.025, W(PALE, true)).box(-0.4, 1.34, 0.02, 0.4, 1.9, 0.032, P(0x9fcbd6)).box(-0.4, 1.34, 0.032, 0.4, 1.55, 0.035, P(0x2f7f92)).box(-0.4, 1.55, 0.032, 0.4, 1.57, 0.036, P(CREAM));
      g.tri([-0.1, 1.56, 0.037], [0.16, 1.56, 0.037], [0.02, 1.82, 0.037], { l: 'plain', c: 0xffffff, t: 1 }, [[0, 0], [1, 0], [0.5, 1]]).box(-0.14, 1.52, 0.035, 0.2, 1.56, 0.038, P(DK)).ball(0.26, 1.78, 0.03, [0.05, 0.05, 0.008], 1, P(0xffe0a0));
    }, ...SOFT(2),
  },
  ledge: {
    make(g, lod) {
      g.box(-0.6, 1.5, -0.02, 0.6, 1.55, 0.24, W(PALE, true)); for (const x of [-0.45, 0.4]) g.box(x, 1.34, -0.02, x + 0.05, 1.5, 0.16, W(DK));
      if (lod) return;
      const r = rng(21); for (let n = 0; n < 6; n++) jar(g, -0.5 + n * 0.2, 1.55, 0.1, 0.05 + r() * 0.03, 0.12 + r() * 0.14, [RUST, SEA, CREAM, GOLD, NAVY, 0x8c5a9a][n]);
    }, ...SOFT(2),
  },
  pegs: {
    make(g) {
      g.box(-0.6, 1.62, -0.02, 0.6, 1.72, 0.02, W(MID, true)); for (const x of [-0.45, -0.15, 0.15, 0.45]) g.tube([[x, 1.67, 0.02, 0.014], [x, 1.7, 0.1, 0.014]], 5, W(DK));
      g.ball(-0.45, 1.32, 0.11, [0.19, 0.38, 0.09], 2, { l: 'cloth', c: 0xe6b23e }, (n) => 1 + n.y * -0.16).ball(0.15, 1.38, 0.1, [0.15, 0.32, 0.08], 2, { l: 'cloth', c: 0xffffff, t: 1 }, (n) => 1 + n.y * -0.2).at(0.45, 1.6, 0.12, 0, 1.2).lathe([[0.21, 0], [0.22, 0.01], [0.11, 0.02], [0.1, 0.11], [0, 0.13]], 14, { l: 'thatch', c: 0xe6c36e }).end();
    }, ...SOFT(2),
  },
  helm: { make(g) { g.at(0, 1.65, 0.07, 0, Math.PI / 2).lathe([[0.36, -0.03], [0.43, -0.03], [0.43, 0.03], [0.36, 0.03], [0.36, -0.03]], 24, W(MID)).lathe([[0, -0.05], [0.09, -0.05], [0.09, 0.05], [0, 0.06]], 12, BR); for (let n = 0; n < 8; n++) { const a = (n * Math.PI) / 4; g.tube([[Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08, 0.018], [Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46, 0.02], [Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58, 0.014]], 6, W(DK)); } g.end(); }, ...SOFT(2) },
  pot: { make(g) { g.lathe([[0, 0], [0.15, 0], [0.2, 0.28], [0.22, 0.3], [0.2, 0.34], [0.17, 0.3], [0, 0.28]], 12, { l: 'plain', c: 0xffffff, t: 1 }); for (let n = 0; n < 11; n++) { const a = n * 2.4, l = 0.22 + (n % 4) * 0.06, h = 0.55 + (n % 5) * 0.14; g.tube([[0, 0.28, 0, 0.012], [Math.cos(a) * l * 0.5, h * 0.8, Math.sin(a) * l * 0.5, 0.034], [Math.cos(a) * l, h, Math.sin(a) * l, 0.004]], 4, { l: 'plain', c: n % 3 ? 0x5d9550 : 0x83b45e, sway: 0.25 }); } }, ...SOFT(0.9) },
  books: { make(g) { const r = rng(3); let y = 0; for (let n = 0; n < 6; n++) { const h = 0.04 + r() * 0.03; g.at(r() * 0.04, y, r() * 0.04, r() * 0.7).box(-0.15, 0, -0.11, 0.15, h, 0.11, C([RUST, SEA, GOLD, NAVY, CREAM, 0x8c4a5f][n], 0.008)).end(); y += h; } }, ...SOFT(0.4, 24) },

  // ------------------------------------------------------------------------------- the furniture modelled in Blender (tools/kitefall/blender/home.py)
  ...Object.fromEntries(Object.entries(HOME).filter(([, [w]]) => w > 0).map(([n, [w, d, h]]): [string, PropDef] => {
    const make = (g: Geo, lod: number) => void kit(g, n, lod), soft = ['catb', 'pile', 'boots', 'umbr'].includes(n), metal = ['armour', 'motor', 'fridge', 'fcab', 'stoveb', 'arcad'].includes(n), stone = ['hearth2', 'loo', 'shower'].includes(n);
    if (soft) return [n, { make, ...SOFT(0.6, 20) }];
    // (a table's chairs are walked through, as a stool is; so is a stool set at a desk)
    const [cw, cd, cz] = n === 'table6' ? [1.74, 0.86, 0] : n === 'desk2' ? [1.6, 0.76, -0.2] : n === 'vanity' || n === 'sewin' ? [w, 0.5, -0.24] : n === 'piano' ? [1.5, 0.64, -0.2] : [w * 0.96, d * 0.92, 0];
    return [n, { make, col: [[0, 0, 0, cz, cw / 2, n === 'shower' ? 0.1 : n === 'stoveb' ? 1.1 : h, cd / 2]], hp: metal || stone ? 150 : 40 + Math.round(w * d * h * 45), mat: metal ? 'metal' : stone ? 'stone' : 'wood', give: Math.round(8 + w * 9), far: w * h > 1.2 ? 30 : 20, r: Math.max(w, d, h) * 0.75 }];
  })),

  // ------------------------------------------------------------------------------- out of doors
  ...Object.fromEntries(['chimney', 'chimney1', 'chimney2'].map((n, i) => [n, { make: (g: Geo, lod: number) => void kit(g, 'chim' + i, lod), col: [[0, 0, -1, 0, 0.44, 2.6, 0.38]], hp: 160, mat: 'stone', give: 24, far: 420, r: 2.2 } as PropDef])),
  // what's hung on the houses (island.ts, dressUp): looks only, and it goes when the wall does
  ...Object.fromEntries((Object.entries({ cor_timber: 420, cor_brick: 420, cor_stone: 420, cor_board: 420, cor_steel: 420, cor_log: 420, cor_adobe: 420, cor_fort: 420, cor_panel: 420, cor_court: 420, drain: 160, sign_loaf: 130, sign_anchor: 130, sign_boot: 130, vane: 220, finial: 160 }) as [string, number][]).map(([n, far]) => [n, { make: (g: Geo, lod: number) => void kit(g, n, lod), col: [], hp: 90, mat: null, give: 0, far, r: 2 } as PropDef])),
  dormer: { make: (g, lod) => void kit(g, 'dormer', lod), col: [[0, 0, -0.3, 0.8, 0.8, 1.7, 0.85]], hp: 150, mat: 'wood', give: 16, far: 420, r: 2.4 },
  cupola: { make: (g, lod) => void kit(g, 'cupola', lod), col: [[0, 0, -0.4, 0, 0.6, 2.2, 0.6]], hp: 150, mat: 'wood', give: 16, far: 500, r: 2 },
  dry: {
    make(g, lod) {
      if (lod) return void g.box(-1.02, -0.5, -0.26, 1.02, 0.92, 0.26, ST(0xd9d2c0, 0)).box(-1.02, 0.92, -0.2, 1.02, 1.08, 0.2, ST(0xc6bfae, 0));
      const r = rng(17); g.box(-1.0, -0.5, -0.2, 1.0, 0.86, 0.2, ST(0x8d877a, 0));
      for (const s of [-1, 1]) for (let y = -0.15, n = 0; n < 4; n++, y += 0.27) for (let x = -1.02; x < 0.96; ) { const w = Math.min(1.02 - x, 0.22 + r() * 0.3), q = 0.22 + r() * 0.06; g.at(x + w / 2, y + 0.13, 0, (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.08).box(-w / 2 + 0.008, -0.125, s > 0 ? 0.05 : -q, w / 2 - 0.008, 0.125, s > 0 ? q : -0.05, ST([0xe2dac9, 0xcfc7b4, 0xd9cfb8, 0xbdb6a6][Math.floor(r() * 4)], 0.035)).end(); x += w; }
      for (let x = -1.0; x < 0.95; x += 0.17) g.at(x + 0.08, 0.9, 0, 0, 0, (r() - 0.5) * 0.35).box(-0.07, 0, -0.19, 0.07, 0.2 + r() * 0.06, 0.19, ST([0xd2cab8, 0xc2baa8][Math.floor(r() * 2)], 0.03)).end();
      g.ball(-0.4, 1.08, 0.08, [0.2, 0.04, 0.12], 1, { l: 'plain', c: 0x8a9c4a }).ball(0.6, 0.5, 0.27, [0.16, 0.12, 0.04], 1, { l: 'plain', c: 0x7c9446 });
    }, col: [[3, -0.7, -0.5, 0, 0.3, 1.6], [3, 0, -0.5, 0, 0.3, 1.6], [3, 0.7, -0.5, 0, 0.3, 1.6]], hp: 170, mat: 'stone', give: 22, far: 240, r: 1.5,
  },
  hedge: {
    make(g, lod) {
      g.box(-1.02, -0.4, -0.3, 1.02, 1.12, 0.3, { l: 'leaves', c: 0x6b8f43, sway: 0.03 });
      if (lod) return; const r = rng(8); for (let n = 0; n < 60; n++) { const s = n % 3, x = (r() - 0.5) * 2, y = r() * 1.2; g.ball(x, s ? y : 1.1 + r() * 0.07, s ? (s === 1 ? 0.28 : -0.28) : (r() - 0.5) * 0.5, [0.17, 0.12, 0.13], 1, { l: 'leaves', c: [0x7fa64c, 0x67913f, 0x8fb356][n % 3], sway: 0.08 }, undefined, true); }
      for (let n = 0; n < 12; n++) g.ball((r() - 0.5) * 2, 0.3 + r() * 0.9, n & 1 ? 0.4 : -0.4, 0.035, 0, P(n % 3 ? 0xf6d3dc : CREAM));
    }, col: [[3, -0.7, -0.4, 0, 0.34, 1.55], [3, 0, -0.4, 0, 0.34, 1.55], [3, 0.7, -0.4, 0, 0.34, 1.55]], hp: 60, mat: 'wood', give: 8, far: 190, r: 1.5,
  },
  picket: {
    make(g, lod) {
      for (const y of [0.3, 0.72]) g.box(-1, y, -0.03, 1, y + 0.08, 0.01, { l: 'wood', c: 0xffffff, t: 1, turn: true });
      for (let n = 0; n < (lod ? 4 : 10); n++) { const x = lod ? -0.9 + n * 0.5 : -0.95 + n * 0.2, w = lod ? 0.3 : 0.11, y = 0.95 + (n % 3) * 0.02; g.box(x, -0.2, 0.0, x + w, y, 0.035, { l: 'wood', c: 0xffffff, t: 1, b: lod ? 0 : 0.01 }); if (!lod) g.at(x + w / 2, y, 0.0175, 0, 0, Math.PI / 4).box(-0.039, -0.039, -0.0175, 0.039, 0.039, 0.0175, { l: 'wood', c: 0xffffff, t: 1 }).end(); }
      g.box(-1.06, -0.3, -0.07, -0.94, 1.12, 0.05, W(MID));
    }, col: [[3, -0.8, -0.2, 0, 0.12, 1.2], [3, -0.4, -0.2, 0, 0.12, 1.2], [3, 0, -0.2, 0, 0.12, 1.2], [3, 0.4, -0.2, 0, 0.12, 1.2], [3, 0.8, -0.2, 0, 0.12, 1.2]], hp: 35, mat: 'wood', give: 10, far: 130, r: 1.3,
  },
  bench: { make(g) { for (let n = 0; n < 3; n++) g.box(-0.85, 0.42, -0.2 + n * 0.14, 0.85, 0.47, -0.08 + n * 0.14, { l: 'wood', c: 0xffffff, t: 1, turn: true, b: 0.01 }); for (const y of [0.62, 0.78]) g.at(0, y, -0.25, 0, -0.16).box(-0.85, 0, -0.02, 0.85, 0.12, 0.02, { l: 'wood', c: 0xffffff, t: 1, turn: true, b: 0.01 }).end(); for (const x of [-0.72, 0.68]) g.tube([[x, 0, 0.2, 0.026], [x, 0.4, 0.18, 0.026], [x, 0.42, -0.2, 0.026], [x, 0.95, -0.3, 0.02]], 6, IRON).tube([[x, 0.4, -0.18, 0.026], [x, 0, -0.26, 0.026]], 6, IRON); }, ...D(1.7, 0.5, 0.5, 45, 'wood', 95) },
  tub: {
    make(g, lod) {
      g.lathe([[0.3, 0], [0.4, 0.2], [0.4, 0.42], [0.36, 0.44], [0.33, 0.36], [0, 0.36]], lod ? 8 : 14, { l: 'wood', c: 0xffffff, t: 1 }).lathe([[0.395, 0.3], [0.415, 0.3], [0.415, 0.36], [0.395, 0.36]], lod ? 8 : 14, IRON).ball(0, 0.46, 0, [0.38, 0.24, 0.38], 1, { l: 'leaves', c: 0x7c9a44, sway: 0.1 });
      const r = rng(4); for (let n = 0; n < (lod ? 8 : 26); n++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.36; g.ball(Math.cos(a) * q, 0.66 - q * 0.35 + r() * 0.08, Math.sin(a) * q, lod ? 0.07 : 0.05, lod ? 0 : 1, { l: 'plain', c: [RUST, GOLD, CREAM, 0xb05a9a][n % 4], sway: 0.15 }); }
    }, col: [[3, 0, 0, 0, 0.4, 0.45]], hp: 30, mat: 'wood', give: 8, far: 100, r: 0.8,
  },
  well: {
    make(g, lod) {
      g.lathe([[0.95, 0], [0.95, 0.75], [1.02, 0.78], [1.02, 0.9], [0.68, 0.9], [0.68, 0.1], [0, 0.1]], lod ? 10 : 18, ST()); for (const x of [-0.92, 0.8]) g.box(x, 0.8, -0.07, x + 0.12, 2.2, 0.07, W(DK));
      for (const s of [-1, 1]) g.at(0, 2.75, 0, 0, s * 0.75).box(-1.25, -0.04, s > 0 ? 0 : -1.05, 1.25, 0.03, s > 0 ? 1.05 : 0, { l: 'tiles', c: 0xb5573c }).end(); g.at(-0.8, 1.75, 0, 0, 0, -Math.PI / 2).cyl(0, 0, 0, 0.09, 0.09, 1.6, 8, W(MID)).end();
      if (lod) return; g.tube([[0.1, 1.7, 0.08, 0.015], [0.1, 1.15, 0.08, 0.015]], 5, { l: 'thatch', c: 0xd9b777 }).at(0.1, 0.92, 0.08).lathe([[0, 0], [0.12, 0], [0.15, 0.24], [0.13, 0.24], [0.1, 0.03], [0, 0.03]], 10, W(MID)).end().tube([[0.85, 1.75, 0, 0.018], [1.1, 1.75, 0, 0.018], [1.1, 1.5, 0, 0.018], [1.25, 1.5, 0, 0.018]], 5, IRON);
    }, col: [[3, 0, 0, 0, 1, 0.9], [3, -0.86, 0.8, 0, 0.09, 1.4], [3, 0.86, 0.8, 0, 0.09, 1.4]], hp: 220, mat: 'stone', give: 30, far: 170, r: 2,
  },
  signpost: { make(g) { g.box(-0.07, -0.4, -0.07, 0.07, 2.9, 0.07, W(CREAM)).ball(0, 2.95, 0, 0.1, 1, P(RUST)); for (const [y, a, c] of [[2.45, 0, CREAM], [2.1, 2.2, CREAM], [1.75, 4.1, CREAM]]) g.at(0, y, 0, a).box(0.05, 0, -0.03, 1.05, 0.26, 0.03, { l: 'wood', c, turn: true, b: 0.01 }).tri([1.05, 0, 0.03], [1.22, 0.13, 0.03], [1.05, 0.26, 0.03], { l: 'wood', c }, [[0, 0], [0.1, 0.1], [0, 0.2]]).tri([1.05, 0.26, -0.03], [1.22, 0.13, -0.03], [1.05, 0, -0.03], { l: 'wood', c }, [[0, 0], [0.1, 0.1], [0, 0.2]]).box(0.18, 0.09, 0.03, 0.9, 0.17, 0.036, P(0x34454c)).box(0.18, 0.09, -0.036, 0.9, 0.17, -0.03, P(0x34454c)).end(); }, col: [[3, 0, 0, 0, 0.1, 2.9]], hp: 50, mat: 'wood', give: 12, far: 150, r: 2 },
  washing: {
    make(g, lod) {
      for (const x of [-2.4, 2.4]) g.cyl(x, -0.3, 0, 0.05, 0.04, 2.5, 6, W(MID)); g.tube([[-2.4, 2.1, 0, 0.012], [-1.2, 1.97, 0, 0.012], [0, 1.93, 0, 0.012], [1.2, 1.97, 0, 0.012], [2.4, 2.1, 0, 0.012]], 4, { l: 'thatch', c: CREAM });
      const L: [number, number, number, number][] = [[-1.85, 0.8, 0.95, CREAM], [-0.9, 0.5, 0.7, 0x7fb7be], [-0.25, 0.55, 0.65, RUST], [0.45, 0.95, 1.05, 0xf2e6c8], [1.5, 0.45, 0.6, GOLD]];
      for (const [x, w, h, c] of L) for (let n = 0; n < (lod ? 1 : 4); n++) { const q = lod ? h : h / 4, y = 1.96 - n * q; g.quad([x, y - q, 0.02], [x + w, y - q, 0.02], [x + w, y, 0.02], [x, y, 0.02], { l: 'cloth', c, sway: (n + 1) * 0.35 }); g.quad([x + w, y - q, 0.0], [x, y - q, 0.0], [x, y, 0.0], [x + w, y, 0.0], { l: 'cloth', c, sway: (n + 1) * 0.35 }); }
    }, col: [[3, -2.4, 0, 0, 0.07, 2.2], [3, 2.4, 0, 0, 0.07, 2.2]], hp: 30, mat: 'wood', give: 8, far: 120, r: 3,
  },
  bunting: {
    make(g, lod) {
      const n = lod ? 12 : 26, at = (u: number) => [(u - 0.5) * 12, 2.62 - Math.sin(u * Math.PI) * 0.75 + 0.5]; const pts: number[][] = []; for (let k = 0; k <= 12; k++) { const [x, y] = at(k / 12); pts.push([x, y, 0, 0.01]); } g.tube(pts, 4, { l: 'thatch', c: CREAM });
      for (let k = 0; k < n; k++) { const [a, b] = at((k + 0.1) / n), [c, d] = at((k + 0.9) / n), m = (a + c) / 2, p: Paint = { l: 'cloth', c: [RUST, CREAM, SEA, GOLD][k % 4], sway: 0.35 }; g.tri([a, b, 0], [m, b - 0.42, 0.02], [c, d, 0], p, [[0, 0.3], [0.15, 0], [0.3, 0.3]]).tri([c, d, 0], [m, b - 0.42, 0.02], [a, b, 0], p, [[0.3, 0.3], [0.15, 0], [0, 0.3]]); }
    }, col: [], hp: 20, mat: 'wood', give: 2, far: 110, r: 6.5,
  },
  hive: { make(g, lod) { g.box(-0.3, 0, -0.3, 0.3, 0.3, 0.3, W(CREAM)).lathe([[0.34, 0.3], [0.36, 0.42], [0.33, 0.6], [0.24, 0.78], [0.1, 0.9], [0, 0.92]], lod ? 8 : 14, { l: 'thatch', c: 0xe6bd62 }).box(-0.08, 0.32, 0.33, 0.08, 0.42, 0.37, P(0x3a2a1c)); }, ...D(0.7, 0.7, 0.9, 30, 'wood', 90) },
  barrow: { make(g) { g.at(0, 0.45, 0, 0, -0.06).box(-0.32, 0, -0.5, 0.32, 0.05, 0.4, W(MID)).box(-0.36, 0.02, -0.5, -0.3, 0.32, 0.42, { l: 'wood', c: 0xffffff, t: 1 }).box(0.3, 0.02, -0.5, 0.36, 0.32, 0.42, { l: 'wood', c: 0xffffff, t: 1 }).box(-0.32, 0.02, 0.36, 0.32, 0.36, 0.42, { l: 'wood', c: 0xffffff, t: 1 }).end(); for (const x of [-0.3, 0.26]) g.box(x, 0.42, -1.15, x + 0.05, 0.48, 0.75, W(DK)).box(x, 0, -0.42, x + 0.05, 0.44, -0.36, W(DK)); g.at(-0.03, 0.24, 0.72, 0, 0, Math.PI / 2).lathe([[0.17, -0.03], [0.24, -0.03], [0.24, 0.03], [0.17, 0.03], [0.17, -0.03]], 14, W(DK)).box(-0.2, -0.02, -0.02, 0.2, 0.02, 0.02, W(MID)).end(); for (let n = 0; n < 9; n++) g.ball(-0.2 + (n % 3) * 0.2, 0.62 + (n > 5 ? 0.06 : 0), -0.3 + Math.floor(n / 3) * 0.24, 0.12, 1, P([0xe88a3a, 0xd9662f, 0xa9b84a][n % 3])); }, ...D(0.75, 1.5, 0.8, 35, 'wood', 100) },
  churns: { make(g) { for (const [x, z, s] of [[-0.28, 0, 1], [0.3, 0.08, 0.92], [0.02, -0.4, 1.05]]) g.at(x, 0, z, 0, 0, 0, s).lathe([[0, 0], [0.2, 0], [0.22, 0.05], [0.22, 0.5], [0.12, 0.66], [0.12, 0.74], [0.17, 0.78], [0.17, 0.84], [0, 0.86]], 14, { l: 'plate', c: 0xc3cdd0, metal: 0.6 }).end(); }, ...D(0.95, 0.85, 0.85, 50, 'metal', 90) },
  board: { make(g) { for (const s of [-1, 1]) g.at(0, 1.0, 0, 0, s * 0.2).box(-0.32, -1.0, s > 0 ? 0 : -0.03, 0.32, 0.05, s > 0 ? 0.03 : 0, W(MID)).box(-0.26, -0.8, s > 0 ? 0.03 : -0.036, 0.26, -0.05, s > 0 ? 0.036 : -0.03, P(0x2f3f44)).box(-0.18, -0.25, s > 0 ? 0.036 : -0.04, 0.18, -0.18, s > 0 ? 0.04 : -0.036, P(CREAM)).box(-0.2, -0.42, s > 0 ? 0.036 : -0.04, 0.12, -0.37, s > 0 ? 0.04 : -0.036, P(GOLD)).box(-0.2, -0.56, s > 0 ? 0.036 : -0.04, 0.18, -0.51, s > 0 ? 0.04 : -0.036, P(CREAM)).end(); }, ...D(0.66, 0.42, 1, 25, 'wood', 80) },
  scarecrow: { make(g) { g.box(-0.05, -0.3, -0.05, 0.05, 1.75, 0.05, W(MID)).box(-0.8, 1.3, -0.04, 0.8, 1.38, 0.04, W(MID, true)).ball(0, 1.12, 0, [0.28, 0.4, 0.16], 2, { l: 'cloth', c: NAVY }).ball(0, 1.75, 0, 0.18, 2, { l: 'cloth', c: 0xe2c894 }); for (const s of [-1, 1]) g.ball(s * 0.45, 1.3, 0, [0.28, 0.12, 0.11], 1, { l: 'cloth', c: NAVY }).ball(s * 0.82, 1.3, 0, [0.1, 0.08, 0.08], 1, { l: 'thatch', c: 0xe6c36e }, undefined, true).ball(s * 0.065, 1.79, 0.16, 0.022, 1, P(0x2a2220)); g.at(0, 1.86, 0).lathe([[0.34, 0], [0.35, 0.02], [0.16, 0.04], [0.13, 0.24], [0, 0.27]], 14, { l: 'thatch', c: 0xcaa24e }).end(); }, col: [[3, 0, 0, 0, 0.2, 2]], hp: 30, mat: 'wood', give: 8, far: 130, r: 1.6 },
  bloom: {
    make(g, lod) {
      const r = rng(31), n = lod ? 9 : 26; for (let k = 0; k < n; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * 1.15, x = Math.cos(a) * q, z = Math.sin(a) * q, h = 0.34 + r() * 0.26, s = lod ? 0.085 : 0.052 + r() * 0.02, w = (r() - 0.5) * 0.1; if (!lod) g.tube([[x, -0.1, z, 0.008], [x + w, h, z + w, 0.005]], 3, { l: 'plain', c: 0x7a9a44, sway: 0.4 }); g.ball(x + w, h + 0.02, z + w, [s, s * 0.6, s], lod ? 0 : 1, { l: 'plain', c: 0xffffff, t: 1, sway: 0.55 }); if (!lod) g.ball(x + w, h + 0.045, z + w, s * 0.42, 0, { l: 'plain', c: 0xffd24a, sway: 0.55 }); }
    }, col: [], hp: 10, mat: null, give: 0, far: 70, r: 1.4,
  },
};
void G;
