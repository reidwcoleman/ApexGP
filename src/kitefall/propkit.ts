import { noise, rng } from './shared.ts';
import { Geo, type Paint } from './geo.ts';
import { lantern } from './piecekit.ts';
import { FURNITURE } from './furniture.ts';
import { REALM_PROPS } from './realms.ts';
import { LANDMARKS } from './landmarks.ts';

/** Everything that stands on the island that isn't a build piece: what it looks like, what stops you, what it yields. */
export interface PropDef {
  make: (g: Geo, lod: number) => void;
  /** colliders: [kind, x, y0, z, rx, h, rz?] in its own space (kind 0 box half-sizes, 3 cylinder radius) */
  col: number[][];
  hp: number;
  mat: 'wood' | 'stone' | 'metal' | null;
  give: number;
  far: number;
  r: number;
  shade?: [number, number];
}
const W = (c = 0xffffff, t = 1, turn = false): Paint => ({ l: 'wood', c, t, b: 0.02, turn });
const IRON: Paint = { l: 'plate', c: 0x54606a, metal: 0.5, b: 0.01 };
const COP: Paint = { l: 'plain', c: 0xc9794a, metal: 0.75, b: 0.015 };
const ST = (c = 0xe2dac9): Paint => ({ l: 'stone', c, b: 0.04 });

function rock(g: Geo, seed: number, lod: number) {
  const f = (o: number) => (n: { x: number; y: number; z: number }) => {
    const a = noise(n.x * 1.7 + seed + o, n.y * 1.7 + n.z * 1.3 + 9, 5), b = noise(n.x * 4 + 7 + seed, n.z * 4 + n.y * 3, 6);
    // facets: quantise the radius so planes form
    return 0.62 + Math.round((a * 0.7 + b * 0.18) * 7) / 7;
  };
  g.ball(0, 0.35, 0, [0.95, 0.85, 0.85], lod ? 1 : 3, { l: 'strata', c: 0xffffff, t: 1 }, f(0), !lod);
  if (!lod) g.ball(0.7, 0.12, 0.45, [0.5, 0.42, 0.45], 2, { l: 'strata', c: 0xf2ede2, t: 1 }, f(3), true), g.ball(-0.65, 0.1, -0.35, [0.42, 0.34, 0.5], 2, { l: 'strata', c: 0xe9e3d6, t: 1 }, f(5), true);
}

export const PROPS: Record<string, PropDef> = {
  ...FURNITURE,
  ...REALM_PROPS,
  // a board of a hanging bridge, and its ropes
  plankb: { make(g, lod) { g.box(-1.2, -0.12, -0.34, 1.2, 0, 0.34, { l: 'planks', c: 0x9b6a42, b: lod ? 0 : 0.02 }); if (!lod) for (const x of [-1.15, 1.15]) g.box(x - 0.03, 0.9, -0.42, x + 0.03, 0.98, 0.42, { l: 'cloth', c: 0xc9a46a }).box(x - 0.025, 0, -0.03, x + 0.025, 0.94, 0.03, { l: 'cloth', c: 0xc9a46a }); }, col: [], hp: 1e9, mat: null, give: 0, far: 420, r: 1.6 },
  ...LANDMARKS,
  crate: {
    make(g, lod) {
      g.box(-0.5, 0.02, -0.5, 0.5, 1.0, 0.5, { l: 'planks', c: 0xffffff, t: 1 });
      if (lod) return;
      const e = 0.54, w = 0.1;
      for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(s * e - (s > 0 ? w : 0), 0, t * e - (t > 0 ? w : 0), s * e + (s < 0 ? w : 0), 1.03, t * e + (t < 0 ? w : 0), W(0x8a6141, 0));
      for (const y of [0, 0.93]) for (const s of [-1, 1]) g.box(-e, y, s * e - (s > 0 ? w : 0), e, y + w, s * e + (s < 0 ? w : 0), W(0x9a6f4a, 0, true)), g.box(s * e - (s > 0 ? w : 0), y, -e, s * e + (s < 0 ? w : 0), y + w, e, W(0x9a6f4a, 0, true));
      for (const s of [0, 1, 2, 3]) g.at(0, 0.5, 0, (s * Math.PI) / 2).at(0, 0, 0.515, 0, 0, 0.78).box(-0.6, -0.05, -0.01, 0.6, 0.05, 0.02, W(0x8a6141, 0, true)).end().end();
    },
    col: [[0, 0, 0, 0, 0.53, 1.02, 0.53]], hp: 60, mat: 'wood', give: 14, far: 130, r: 0.9,
  },
  barrel: {
    make(g, lod) {
      g.lathe([[0.34, 0], [0.42, 0.28], [0.44, 0.5], [0.42, 0.72], [0.34, 1.0]], lod ? 8 : 16, { l: 'wood', c: 0xffffff, t: 1 });
      g.lathe([[0.34, 1.0], [0.3, 1.0], [0.3, 0.95], [0, 0.95]], lod ? 8 : 16, { l: 'wood', c: 0xe0e0e0, t: 1 });
      for (const y of [0.16, 0.7]) g.lathe([[0.405, y], [0.43, y], [0.445, y + 0.1], [0.42, y + 0.1]], lod ? 8 : 16, COP);
    },
    col: [[3, 0, 0, 0, 0.42, 1]], hp: 50, mat: 'wood', give: 12, far: 120, r: 0.8,
  },
  shelf: {
    make(g, lod) {
      g.box(-0.9, 0, -0.22, -0.82, 2, 0.22, W()).box(0.82, 0, -0.22, 0.9, 2, 0.22, W()).box(-0.82, 0, -0.22, 0.82, 1.98, -0.17, { l: 'planks', c: 0xd8d8d8, t: 1 });
      for (const y of [0.1, 0.72, 1.34, 1.92]) g.box(-0.82, y, -0.2, 0.82, y + 0.06, 0.22, W(0xffffff, 1, true));
      if (lod) return;
      const r = rng(5), C = [0xd9573f, 0x2f8f8a, 0xe6b23e, 0xf4ead2, 0x5a6b8c, 0x8c4a5f];
      for (const y of [0.16, 0.78, 1.4]) {
        let x = -0.76;
        while (x < 0.7) {
          const q = r(), w = 0.05 + r() * 0.06, h = 0.28 + r() * 0.16, c = C[Math.floor(r() * 6)];
          if (q < 0.7) g.box(x, y, -0.14, x + w, y + h, 0.12, { l: 'cloth', c, b: 0.01 }), (x += w + 0.008);
          else g.lathe([[0.02, 0], [0.08, 0.02], [0.095, 0.14], [0.05, 0.24], [0.06, 0.28]].map(([a, b]) => [a, b + y]), 8, { l: 'plain', c }), g.at(0, 0, 0).end(), (x += 0.26);
        }
      }
    },
    col: [[0, 0, 0, 0, 0.9, 2, 0.24]], hp: 70, mat: 'wood', give: 16, far: 45, r: 1.4,
  },
  table: {
    make(g, lod) {
      g.box(-0.85, 0.72, -0.5, 0.85, 0.82, 0.5, W(0xffffff, 1, true));
      for (const x of [-0.75, 0.65]) for (const z of [-0.42, 0.32]) g.box(x, 0, z, x + 0.1, 0.72, z + 0.1, W());
      if (lod) return;
      g.box(-0.75, 0.6, -0.4, 0.75, 0.72, -0.35, W(0xe0e0e0, 1, true)).box(-0.75, 0.6, 0.35, 0.75, 0.72, 0.4, W(0xe0e0e0, 1, true));
      g.lathe([[0.14, 0.82], [0.17, 0.84], [0.16, 0.86], [0, 0.85]], 12, { l: 'plain', c: 0xf4ead2 });
      g.at(0.4, 0, -0.1).lathe([[0.06, 0.82], [0.08, 0.9], [0.05, 1.02], [0.055, 1.06]], 10, { l: 'plain', c: 0x2f8f8a }).end();
    },
    col: [[0, 0, 0, 0, 0.85, 0.82, 0.5]], hp: 50, mat: 'wood', give: 12, far: 45, r: 1.1,
  },
  chair: {
    make(g) {
      g.box(-0.24, 0.42, -0.24, 0.24, 0.48, 0.24, W()).box(-0.24, 0.48, -0.24, 0.24, 1.0, -0.19, W());
      for (const x of [-0.23, 0.17]) for (const z of [-0.23, 0.17]) g.box(x, 0, z, x + 0.06, 0.42, z + 0.06, W());
    },
    col: [[3, 0, 0, 0, 0.26, 0.5]], hp: 30, mat: 'wood', give: 8, far: 40, r: 0.7,
  },
  bed: {
    make(g) {
      g.box(-0.6, 0.12, -1.0, 0.6, 0.36, 1.0, W()).box(-0.64, 0, -1.04, 0.64, 1.0, -0.96, W(0xffffff, 1, true)).box(-0.64, 0, 0.96, 0.64, 0.6, 1.04, W(0xffffff, 1, true));
      g.box(-0.56, 0.36, -0.94, 0.56, 0.56, 0.94, { l: 'cloth', c: 0xf4ead2, b: 0.06 }).box(-0.59, 0.4, -0.35, 0.59, 0.6, 0.95, { l: 'cloth', c: 0xc2554a, b: 0.06 }).box(-0.4, 0.55, -0.88, 0.4, 0.7, -0.52, { l: 'cloth', c: 0xffffff, b: 0.06 });
    },
    col: [[0, 0, 0, 0, 0.62, 0.6, 1.02]], hp: 60, mat: 'wood', give: 14, far: 45, r: 1.3,
  },
  net: {
    make(g) {
      for (const x of [-0.8, 0.8]) g.cyl(x, 0, 0, 0.06, 0.05, 1.7, 6, { l: 'bark', c: 0x9a6a42 });
      g.box(-0.8, 1.6, -0.04, 0.8, 1.68, 0.04, W(0x9a6a42, 0, true)).box(-0.75, 0.3, -0.02, 0.75, 1.6, 0.02, { l: 'thatch', c: 0x6f9a8c });
      for (let n = 0; n < 5; n++) g.ball(-0.6 + n * 0.3, 0.35 + (n & 1) * 0.1, 0.06, 0.09, 1, { l: 'plain', c: n & 1 ? 0xe8604a : 0xf4ead2 });
    },
    col: [[0, 0, 0, 0, 0.85, 1.68, 0.08]], hp: 40, mat: 'wood', give: 10, far: 90, r: 1.1,
  },
  stall: {
    make(g, lod) {
      for (const x of [-1.3, 1.22]) for (const z of [-0.8, 0.72]) g.box(x, 0, z, x + 0.08, z < 0 ? 2.5 : 2.15, z + 0.08, W(0x8a6141, 0));
      g.box(-1.3, 0, 0.2, 1.3, 0.85, 0.8, { l: 'planks', c: 0xb98653 }).box(-1.4, 0.85, 0.1, 1.4, 0.93, 0.9, W(0xc99a66, 0, true));
      for (let n = 0; n < 7; n++) g.at(-1.4 + n * 0.4, 2.55, -0.85, 0, 0.2).box(0, 0, 0, 0.4, 0.04, 1.9, { l: 'cloth', c: n & 1 ? 0xf4ead2 : 0xffffff, t: n & 1 ? 0 : 1 }).box(0, -0.2, 1.87, 0.4, 0.04, 1.9, { l: 'cloth', c: n & 1 ? 0xf4ead2 : 0xffffff, t: n & 1 ? 0 : 1 }).end();
      if (lod) return;
      for (let n = 0; n < 4; n++) {
        g.box(-1.2 + n * 0.62, 0.93, 0.2, -0.68 + n * 0.62, 1.08, 0.78, W(0x9a6f4a, 0));
        for (let q = 0; q < 8; q++) g.ball(-1.1 + n * 0.62 + (q % 3) * 0.15, 1.12, 0.3 + Math.floor(q / 3) * 0.16, 0.085, 1, { l: 'plain', c: [0xe8604a, 0xf2a23e, 0x8fb34a, 0xb05a9a][n] });
      }
    },
    col: [[0, 0, 0, 0.5, 1.4, 0.95, 0.4], [3, -1.26, 0, -0.76, 0.06, 2.4], [3, 1.26, 0, -0.76, 0.06, 2.4]], hp: 90, mat: 'wood', give: 18, far: 130, r: 2,
  },
  cart: {
    make(g, lod) {
      g.box(-0.6, 0.6, -1.1, 0.6, 0.7, 1.0, W(0xffffff, 1)).box(-0.66, 0.7, -1.1, -0.58, 1.1, 1.0, { l: 'planks', c: 0xffffff, t: 1 }).box(0.58, 0.7, -1.1, 0.66, 1.1, 1.0, { l: 'planks', c: 0xffffff, t: 1 }).box(-0.6, 0.7, -1.14, 0.6, 1.1, -1.06, W(0xffffff, 1, true));
      for (const x of [-0.45, 0.38]) g.at(x, 0.62, 0.9, 0, 0.12).box(0, 0, 0, 0.07, 0.08, 1.4, W(0x8a6141, 0)).end();
      for (const x of [-0.76, 0.7]) {
        g.at(x, 0.5, -0.1, 0, 0, Math.PI / 2);
        g.lathe([[0.42, -0.04], [0.5, -0.04], [0.5, 0.04], [0.42, 0.04], [0.42, -0.04]], lod ? 8 : 18, W(0x6b4a33, 0)).lathe([[0, -0.07], [0.1, -0.07], [0.1, 0.07], [0, 0.07]], 8, COP);
        if (!lod) for (let n = 0; n < 4; n++) g.at(0, 0, 0, (n * Math.PI) / 4).box(-0.44, -0.025, -0.03, 0.44, 0.025, 0.03, W(0x8a6141, 0, true)).end();
        g.end();
      }
      g.ball(0, 0.85, -0.2, [0.5, 0.36, 0.7], 2, { l: 'thatch', c: 0xe0bd68 });
    },
    col: [[0, 0, 0, 0, 0.8, 1.15, 1.1]], hp: 80, mat: 'wood', give: 18, far: 130, r: 2,
  },
  hay: {
    make(g, lod) {
      g.at(0, 0.75, 0, 0, 0, Math.PI / 2).lathe([[0, -0.62], [0.68, -0.62], [0.75, -0.55], [0.75, 0.55], [0.68, 0.62], [0, 0.62]], lod ? 10 : 20, { l: 'thatch', c: 0xe6c36e });
      for (const y of [-0.3, 0.3]) g.lathe([[0.752, y - 0.03], [0.77, y], [0.752, y + 0.03]], lod ? 10 : 20, { l: 'plain', c: 0xb98a4a });
      g.end();
    },
    col: [[0, 0, 0, 0, 0.62, 1.45, 0.68]], hp: 70, mat: 'wood', give: 16, far: 160, r: 1.3,
  },
  boat: {
    make(g, lod) {
      const n = lod ? 6 : 12, sec = (u: number) => [Math.sin(Math.min(1, u * 1.25 + 0.18) * Math.PI * 0.5) * Math.cos(Math.max(0, u - 0.62) * 3.6), 0.55 + (u - 0.5) ** 2 * 1.1];
      for (const s of [-1, 1])
        for (let i = 0; i < n; i++) {
          const a = i / n, b = (i + 1) / n, A = sec(a), B = sec(b), za = a * 3.6 - 1.8, zb = b * 3.6 - 1.8;
          const r = [[0.05, 0.12], [0.5, 0.2], [0.72, A[1]]], q = [[0.05, 0.12], [0.5, 0.2], [0.72, B[1]]];
          for (let k = 0; k < 2; k++) {
            const P = [[s * r[k][0] * A[0], r[k][1], za], [s * q[k][0] * B[0], q[k][1], zb], [s * q[k + 1][0] * B[0], q[k + 1][1], zb], [s * r[k + 1][0] * A[0], r[k + 1][1], za]];
            const c = k ? 0xffffff : 0xf4ead2, pa: Paint = { l: 'planks', c: k ? 0x2f7f86 : c }, pi: Paint = { l: 'planks', c: 0xc99a66 };
            s > 0 ? g.quad(P[1], P[0], P[3], P[2], pa) : g.quad(P[0], P[1], P[2], P[3], pa);
            s > 0 ? g.quad(P[0], P[1], P[2], P[3], pi) : g.quad(P[1], P[0], P[3], P[2], pi);
          }
        }
      for (const z of [-0.9, 0.2, 1.1]) g.box(-0.55, 0.42, z, 0.55, 0.48, z + 0.24, W(0xc99a66, 0, true));
    },
    col: [[0, 0, 0, 0, 0.7, 0.6, 1.6]], hp: 90, mat: 'wood', give: 20, far: 170, r: 2.2,
  },
  rubble: { make(g, lod) { const r = rng(9); for (let n = 0; n < (lod ? 4 : 11); n++) g.at((r() - 0.5) * 2, r() * 0.25, (r() - 0.5) * 2, r() * 6, r() * 0.5, r() * 0.5).box(-0.3, 0, -0.2, 0.3 + r() * 0.2, 0.36, 0.22, { ...ST(), t: 1 }).end(); }, col: [[0, 0, 0, 0, 0.9, 0.5, 0.9]], hp: 110, mat: 'stone', give: 20, far: 110, r: 1.6 },
  grave: { make(g) { g.box(-0.34, 0, -0.08, 0.34, 0.8, 0.08, { ...ST(), l: 'plaster', t: 1 }); g.at(0, 0.8, 0, 0, Math.PI / 2).cyl(0, -0.08, 0, 0.34, 0.34, 0.16, 14, { l: 'plaster', c: 0xffffff, t: 1 }).end(); g.box(-0.45, -0.1, -0.2, 0.45, 0.08, 0.2, { ...ST(), t: 1 }); }, col: [[0, 0, 0, 0, 0.36, 1.1, 0.1]], hp: 70, mat: 'stone', give: 12, far: 90, r: 0.9 },
  logs: {
    make(g, lod) {
      const L = [[-0.55, 0.26], [0, 0.26], [0.55, 0.26], [-0.28, 0.72], [0.28, 0.72], [0, 1.16]];
      for (const [x, y] of L) g.at(x, y, -1.3, 0, Math.PI / 2).cyl(0, 0, 0, 0.27, 0.25, 2.6, lod ? 6 : 10, { l: 'bark', c: 0xffffff, t: 1 }).end(), g.at(x, y, 1.302, 0, Math.PI / 2).cyl(0, 0, 0, 0.22, 0.22, 0.01, lod ? 6 : 10, { l: 'wood', c: 0xe8c08a }).end();
    },
    col: [[0, 0, 0, 0, 0.8, 0.95, 1.3]], hp: 120, mat: 'wood', give: 26, far: 140, r: 1.9,
  },
  bricks: { make(g, lod) { g.box(-0.7, 0, -0.5, 0.7, 0.14, 0.5, W(0x9a6f4a, 0, true)); g.box(-0.62, 0.14, -0.44, 0.62, 0.95, 0.44, { l: 'brick', c: 0xffffff, t: 1, b: lod ? 0 : 0.03 }); if (!lod) g.at(0.1, 0.95, 0, 0.3).box(-0.3, 0, -0.2, 0.25, 0.14, 0.2, { l: 'brick', c: 0xffffff, t: 1, b: 0.02 }).end(); }, col: [[0, 0, 0, 0, 0.66, 1, 0.48]], hp: 120, mat: 'stone', give: 24, far: 120, r: 1.2 },
  pile: { make(g) { g.cyl(0, -9, 0, 0.2, 0.17, 10.0, 9, { l: 'bark', c: 0xffffff, t: 1 }); g.cyl(0, 0.55, 0, 0.2, 0.2, 0.14, 9, { l: 'thatch', c: 0xe0c080 }); }, col: [[3, 0, -6, 0, 0.18, 7]], hp: 200, mat: 'wood', give: 20, far: 200, r: 5 },
  lamp: {
    make(g) {
      g.lathe([[0.2, 0], [0.2, 0.2], [0.09, 0.34], [0.065, 0.5], [0.055, 2.6], [0.1, 2.66], [0.1, 2.72], [0, 2.74]], 10, { l: 'plain', c: 0x3f6d68, metal: 0.35 });
      g.box(-0.03, 2.5, -0.55, 0.03, 2.56, 0.02, IRON);
      lantern(g, 0, 2.02, -0.5);
    },
    col: [[3, 0, 0, 0, 0.1, 2.7]], hp: 120, mat: 'metal', give: 18, far: 160, r: 2,
  },
  fountain: {
    make(g, lod) {
      const s = lod ? 12 : 28;
      g.lathe([[2.5, 0], [2.6, 0.1], [2.6, 0.55], [2.7, 0.62], [2.7, 0.75], [2.3, 0.75], [2.3, 0.4], [0, 0.4]], s, ST(0xe9e1d0));
      g.lathe([[2.3, 0.6], [0, 0.6]], s, { l: 'plain', c: 0x3fa7b5, metal: 0.4 });
      g.lathe([[0.5, 0.4], [0.4, 0.7], [0.28, 1.5], [0.45, 1.75], [1.15, 1.95], [1.2, 2.05], [0.2, 2.0], [0.16, 2.7], [0.3, 2.9], [0, 3.0]], lod ? 8 : 18, { l: 'plain', c: 0x5fae98, metal: 0.4 });
      // a copper kite on the top
      for (const s2 of [0, 1]) g.at(0, 3.0, 0, s2 * Math.PI, 0.3).tri([0, 0, 0], [0.55, 0.7, 0], [0, 1.7, 0], COP, [[0, 0], [1, 1], [0, 2]]), g.tri([0, 0, 0], [0, 1.7, 0], [-0.55, 0.7, 0], COP, [[0, 0], [0, 2], [1, 1]]), g.end();
    },
    col: [[3, 0, 0, 0, 2.65, 0.75], [3, 0, 0, 0, 0.5, 3]], hp: 900, mat: 'stone', give: 40, far: 260, r: 4,
  },
  ferryboat: {
    make(g, lod) {
      const n = lod ? 8 : 18, hw = (u: number) => 2.1 * Math.min(1, Math.sin(Math.min(1, u * 2.4 + 0.25) * Math.PI * 0.5)) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, u - 0.55) ** 2 * 4.6));
      for (const s of [-1, 1])
        for (let i = 0; i < n; i++) {
          const a = i / n, b = (i + 1) / n, za = a * 15 - 7.5, zb = b * 15 - 7.5, ya = 1.5 + Math.max(0, a - 0.5) * 2, yb = 1.5 + Math.max(0, b - 0.5) * 2;
          const rows: [number, number, number, number][] = [[0.15, 0.9, -1.2, 0xb5573c], [0.9, 1, 0.1, 0x2f6f7c], [1, 1, 0.75, 0xf4ead2]];
          for (const [k0, k1, y0, c] of rows) {
            const y1a = c === 0xf4ead2 ? ya : c === 0xb5573c ? 0.1 : 0.75, y1b = c === 0xf4ead2 ? yb : y1a;
            const P = [[s * hw(a) * k0, y0, za], [s * hw(b) * k0, y0, zb], [s * hw(b) * k1, y1b, zb], [s * hw(a) * k1, y1a, za]];
            const p: Paint = { l: 'planks', c };
            s > 0 ? g.quad(P[1], P[0], P[3], P[2], p) : g.quad(P[0], P[1], P[2], P[3], p);
          }
          g.quad([0, 1.05, za], [0, 1.05, zb], [hw(b) * 0.98, 1.05, zb], [hw(a) * 0.98, 1.05, za], { l: 'planks', c: 0xc99a66, turn: true }, undefined, 1, [0, 1, 0]);
          g.quad([0, 1.05, zb], [0, 1.05, za], [-hw(a) * 0.98, 1.05, za], [-hw(b) * 0.98, 1.05, zb], { l: 'planks', c: 0xc99a66, turn: true }, undefined, 1, [0, 1, 0]);
        }
      g.box(-1.2, 1.05, -5.5, 1.2, 3.2, -2.2, { l: 'planks', c: 0xf4ead2, b: 0.04 }).box(-1.4, 3.2, -5.8, 1.4, 3.36, -1.9, { l: 'ribs', c: 0xc5523e, b: 0.03 });
      for (const z of [-4.9, -3.5]) g.box(-1.23, 2.0, z, 1.23, 2.7, z + 0.8, { l: 'plain', c: 0x2c3e46, metal: 0.5 });
      g.cyl(0, 1.05, 1.2, 0.16, 0.09, 8.5, 8, { l: 'bark', c: 0xb98653 });
      g.tri([0.02, 2.2, 1.0], [0.02, 9.2, 1.1], [0.5, 2.4, -2.0], { l: 'cloth', c: 0xe98a4d }, [[0, 0], [0, 7], [3, 0]]);
      g.tri([0.0, 2.2, 1.0], [0.48, 2.4, -2.0], [0.0, 9.2, 1.1], { l: 'cloth', c: 0xe98a4d }, [[0, 0], [3, 0], [0, 7]]);
    },
    col: [[0, 0, -1, 0, 1.9, 2.05, 6.8], [0, 0, 1, -3.85, 1.25, 2.4, 1.7]], hp: 2000, mat: 'wood', give: 20, far: 400, r: 9,
  },
  mill: {
    make(g, lod) {
      const s = lod ? 10 : 24;
      g.lathe([[2.9, 0], [2.95, 0.5], [2.7, 0.6], [2.35, 5], [2.05, 8.4]], s, { l: 'plaster', c: 0xffffff, t: 1 });
      g.lathe([[2.98, 0], [3.02, 0.9], [2.8, 0.95]], s, ST());
      g.lathe([[2.3, 8.35], [2.35, 8.5], [1.9, 9.3], [1.0, 10.1], [0, 10.4]], s, { l: 'planks', c: 0xb5573c });
      g.lathe([[2.4, 4.2], [3.3, 4.2], [3.3, 4.36], [2.4, 4.36]], s, W(0xb98653, 0));
      if (!lod) for (let n = 0; n < 12; n++) g.at(0, 4.36, 0, (n * Math.PI) / 6).box(3.15, 0, -0.04, 3.23, 0.9, 0.04, W(0x9a6f4a, 0)).at(3.19, 0.85, 0, 0).box(-0.04, 0, -0.9, 0.04, 0.07, 0.9, W(0x9a6f4a, 0)).end().end();
      g.box(-0.6, 0, 2.6, 0.6, 2.2, 3.0, W(0x2f7f86, 0)).box(-0.75, 2.2, 2.5, 0.75, 2.4, 3.1, W(0x8a6141, 0, true));
      for (const y of [3, 6]) for (const a of [0, 2.1, 4.2]) g.at(0, y, 0, a).box(-0.4, 0, 2.3, 0.4, 0.9, 2.62, { l: 'plain', c: 0x2c3e46, metal: 0.4 }).end();
      g.at(0, 8.9, 2.0, 0, Math.PI / 2).cyl(0, 0, 0, 0.22, 0.18, 1.0, 10, W(0x6b4a33, 0)).end();
    },
    col: [[3, 0, 0, 0, 2.75, 9.6], [3, 0, 4.2, 0, 3.3, 0.16]], hp: 2500, mat: 'stone', give: 24, far: 900, r: 11, shade: [3, 10],
  },
  lighthouse: {
    make(g, lod) {
      const s = lod ? 12 : 28, band = (i: number): Paint => ({ l: 'plaster', c: i % 2 ? 0xc5523e : 0xf7f1e6 });
      g.lathe([[4.2, 0], [4.2, 1.2], [3.7, 1.3]], s, ST());
      const R = (y: number) => 3.1 - y * 0.058;
      for (let n = 0; n < 5; n++) g.lathe([[R(n * 4), 1.2 + n * 4], [R(n * 4 + 4), 5.2 + n * 4]], s, band(n));
      g.lathe([[2.0, 21.2], [3.0, 21.5], [3.0, 21.8], [0, 21.8]], s, ST());
      for (let n = 0; n < (lod ? 6 : 14); n++) g.at(0, 21.8, 0, (n * Math.PI * 2) / (lod ? 6 : 14)).box(2.8, 0, -0.04, 2.88, 1.0, 0.04, COP).end();
      g.lathe([[2.8, 22.75], [2.9, 22.8], [2.8, 22.85]], s, COP);
      g.lathe([[1.35, 21.8], [1.35, 24.2]], 10, { l: 'plain', c: 0x9fd0d4, metal: 0.5 }).lathe([[0.5, 22.2], [0.7, 23], [0.5, 23.8]], 10, { l: 'plain', c: 0xffd98a, glow: 2 });
      for (let n = 0; n < 5; n++) g.at(0, 21.8, 0, (n * Math.PI * 2) / 5).box(1.3, 0, -0.06, 1.42, 2.4, 0.06, COP).end();
      g.lathe([[1.8, 24.2], [1.7, 24.4], [0.9, 25.4], [0.15, 26], [0, 27]], 14, { l: 'ribs', c: 0xc5523e });
      g.box(-0.8, 1.2, 2.8, 0.8, 3.6, 3.35, W(0x2f7f86, 0));
    },
    col: [[3, 0, 0, 0, 4.2, 1.2], [3, 0, 0, 0, 2.95, 21.8]], hp: 5000, mat: 'stone', give: 30, far: 1200, r: 16, shade: [3.2, 26],
  },
  kiln: {
    make(g, lod) {
      const s = lod ? 10 : 24;
      g.lathe([[3.4, 0], [3.5, 0.5], [3.3, 0.6], [3.2, 2.6], [2.5, 5], [1.3, 7.2], [0.95, 9.6], [1.1, 9.8], [1.1, 10.1], [0.8, 10.1], [0.7, 9]], s, { l: 'brick', c: 0xffffff, t: 1 });
      for (const y of [1.5, 3.4, 8.6]) g.lathe([[3.28 - (y > 2 ? (y > 5 ? 2.2 : 0.38) : 0), y], [3.34 - (y > 2 ? (y > 5 ? 2.2 : 0.38) : 0), y + 0.09], [3.24 - (y > 2 ? (y > 5 ? 2.2 : 0.38) : 0), y + 0.18]], s, IRON);
      for (const a of [0, 2.1, 4.2]) g.at(0, 0, 0, a).box(-0.7, 0, 2.9, 0.7, 1.7, 3.55, { l: 'stone', c: 0xd6cdbb, b: 0.05 }).box(-0.45, 0, 3.45, 0.45, 1.3, 3.58, { l: 'plain', c: 0xff8a3c, glow: 0.8 }).end();
    },
    col: [[3, 0, 0, 0, 3.4, 2.8], [3, 0, 0, 0, 2.4, 5.2], [3, 0, 0, 0, 1.2, 10]], hp: 2500, mat: 'stone', give: 30, far: 800, r: 11, shade: [3, 8],
  },
  hull: {
    make(g, lod) {
      // a great ship on the stocks, half planked: ribs bare at the bow
      const n = lod ? 10 : 22, L = 30, hw = (u: number) => 4.6 * Math.sin(Math.min(1, u * 1.7 + 0.12) * Math.PI * 0.5) * Math.sqrt(Math.max(0.01, 1 - Math.max(0, u - 0.5) ** 2 * 3.7));
      const prof = [[0.05, 0.6], [0.55, 1.1], [0.85, 2.4], [1, 4.4], [0.96, 6.2]];
      const P = (u: number, k: number, s: number, o = 0) => [s * (hw(u) * prof[k][0] - o), prof[k][1] + (u > 0.75 ? (u - 0.75) ** 2 * 14 * prof[k][0] : 0) + (u < 0.15 ? (0.15 - u) * 4 * prof[k][0] : 0), u * L - L / 2];
      for (const s of [-1, 1])
        for (let i = 0; i < n; i++)
          for (let k = 0; k < 4; k++) {
            if (i / n > 0.6 && k > 0 && !(i / n < 0.72 && k < 2)) continue;
            if (k === 1 && i > 2 && i < (lod ? 4 : 6) && s > 0) continue;
            const a = i / n, b = (i + 1) / n, p: Paint = { l: 'planks', c: k < 2 ? 0x8d4a3c : k === 2 ? 0xc99a66 : 0xd9b27c };
            const q = [P(a, k, s), P(b, k, s), P(b, k + 1, s), P(a, k + 1, s)], w = [P(a, k, s, 0.12), P(b, k, s, 0.12), P(b, k + 1, s, 0.12), P(a, k + 1, s, 0.12)];
            s > 0 ? (g.quad(q[1], q[0], q[3], q[2], p), g.quad(w[0], w[1], w[2], w[3], { l: 'planks', c: 0xb98653 })) : (g.quad(q[0], q[1], q[2], q[3], p), g.quad(w[1], w[0], w[3], w[2], { l: 'planks', c: 0xb98653 }));
          }
      for (let i = 1; i < (lod ? 9 : 19); i++) {
        const u = i / (lod ? 9 : 19);
        for (const s of [-1, 1]) g.tube(prof.map((_, k) => [...P(u, k, s, 0.2), 0.15]), 6, { l: 'wood', c: 0x9a6f4a });
      }
      g.box(-0.2, 0.3, -L / 2 - 0.4, 0.2, 0.75, L / 2 + 0.2, W(0x6b4a33, 0));
      g.box(-3.8, 2.45, -11.5, 3.8, 2.65, 3.5, { l: 'planks', c: 0xc99a66, turn: true });
      for (let z = -12; z < 13; z += 4) for (const s of [-1, 1]) g.at(s * 5.3, 0, z, 0, 0, s * 0.28).box(-0.12, 0, -0.12, 0.12, 4.4, 0.12, W(0xa9744a, 0)).end(), g.box(-1.2, 0, z - 0.25, 1.2, 0.32, z + 0.25, W(0x8a6141, 0, true));
      g.cyl(0, 2.6, -2, 0.3, 0.2, 13, 10, { l: 'bark', c: 0xb98653 });
    },
    col: [[0, 0, 2.45, -4, 3.8, 0.2, 7.5], [0, -4.3, 1.2, -4, 0.25, 5, 9], [0, 4.3, 2.65, -4, 0.25, 3.5, 9], [0, 0, 0, 0, 0.3, 0.75, 15], [3, 0, 2.6, -2, 0.3, 13], [0, 0, 1.2, -13.4, 4, 5, 0.25]], hp: 4000, mat: 'wood', give: 30, far: 700, r: 18, shade: [4, 6],
  },
  culvert: { make: (g) => { const S: Paint = { l: 'stone', c: 0xb9b2a4, b: 0.04 }; g.box(-3.1, -1.2, -0.5, -1.5, 1.25, 0.5, S).box(1.5, -1.2, -0.5, 3.1, 1.25, 0.5, S).box(-1.5, 0.55, -0.5, 1.5, 1.25, 0.5, S).box(-3.3, 1.25, -0.62, 3.3, 1.5, 0.62, { l: 'stone', c: 0xd3ccbd, b: 0.03 }); for (const x of [-1.5, 1.5]) g.at(x, 0.55, 0, 0, 0, x > 0 ? 0.5 : -0.5).box(-0.22, -0.3, -0.56, 0.22, 0.3, 0.56, { l: 'stone', c: 0xd3ccbd, b: 0.03 }).end(); g.box(-1.5, -1.2, -0.42, 1.5, 0.56, -0.2, { l: 'plain', c: 0x141c20 }); }, col: [], hp: 1e9, mat: null, give: 0, far: 240, r: 3.4 },
  rock: { make: (g, lod) => rock(g, 3, lod), col: [[3, 0, 0, 0, 0.82, 1.02]], hp: 180, mat: 'stone', give: 30, far: 260, r: 1.6 },
  rock2: { make: (g, lod) => rock(g, 11, lod), col: [[3, 0, 0, 0, 0.82, 1.02]], hp: 180, mat: 'stone', give: 30, far: 260, r: 1.6 },
};

/** trunks and crowns: returns [trunk geometry, leaf cards] */
export interface TreeDef {
  trunk: (g: Geo, lod: number) => void;
  /** crown balls: x, y, z, r */
  crown: number[][];
  /** how the cards hang: 0 round, 1 pine skirts, 2 palm fronds */
  form: number;
  cards: number;
  size: number;
  hp: number;
  colR: number;
  colH: number;
  shade: [number, number, number];
}
export const TREES: Record<string, TreeDef> = {
  oak: {
    trunk(g, lod) {
      const p: Paint = { l: 'bark', c: 0x8c6a50 }, s = lod ? 5 : 10;
      g.tube([[0, -0.5, 0, 0.55], [0.02, 0.15, 0, 0.36], [0.1, 1.4, 0.05, 0.27], [0.05, 2.7, -0.05, 0.22], [-0.1, 4.2, 0, 0.13]], s, p, false);
      if (lod) return;
      g.tube([[0.07, 2.0, 0, 0.15], [0.9, 3.0, 0.3, 0.1], [1.5, 3.9, 0.4, 0.04]], 6, p, false).tube([[0.05, 2.4, 0, 0.14], [-0.8, 3.4, -0.5, 0.09], [-1.3, 4.2, -0.6, 0.04]], 6, p, false).tube([[0.05, 2.6, 0, 0.12], [0.1, 3.6, 0.9, 0.07], [0.1, 4.3, 1.2, 0.03]], 6, p, false);
      for (let n = 0; n < 5; n++) { const a = n * 1.26; g.tube([[Math.cos(a) * 0.2, 0.5, Math.sin(a) * 0.2, 0.14], [Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55, 0.1], [Math.cos(a) * 0.95, -0.3, Math.sin(a) * 0.95, 0.04]], 5, p, false); }
    },
    crown: [[0, 5.2, 0, 1.75], [1.45, 4.5, 0.45, 1.25], [-1.35, 4.7, -0.6, 1.3], [0.1, 4.5, 1.4, 1.2], [0.3, 4.6, -1.35, 1.15], [0.2, 6.3, 0.1, 1.15]],
    form: 0, cards: 120, size: 1.45, hp: 160, colR: 0.36, colH: 4, shade: [2.6, 6.6, 1],
  },
  birch: {
    trunk(g, lod) {
      const p: Paint = { l: 'bark', c: 0xe9e2d4 }, s = lod ? 5 : 8;
      // leaning away from the weather
      g.tube([[0, -0.4, 0, 0.26], [0.04, 0.3, 0, 0.18], [0.3, 2, 0.1, 0.14], [0.85, 4, 0.25, 0.1], [1.5, 5.8, 0.35, 0.04]], s, p, false);
      if (lod) return;
      g.tube([[0.5, 2.8, 0.15, 0.08], [0.2, 3.8, 0.8, 0.04], [0.1, 4.4, 1.1, 0.02]], 5, p, false).tube([[0.7, 3.4, 0.2, 0.07], [1.5, 4.2, -0.4, 0.04], [1.9, 4.7, -0.6, 0.02]], 5, p, false);
    },
    crown: [[1.1, 5.0, 0.3, 1.05], [1.75, 5.7, 0.4, 0.9], [0.35, 4.3, 0.8, 0.75], [1.9, 4.7, -0.45, 0.75], [0.9, 3.9, -0.3, 0.6]],
    form: 0, cards: 80, size: 1.05, hp: 110, colR: 0.2, colH: 4, shade: [1.7, 6, 0.7],
  },
  pine: {
    trunk(g, lod) {
      g.tube([[0, -0.5, 0, 0.42], [0, 0.2, 0, 0.28], [0.05, 4, 0.02, 0.18], [0, 9, 0, 0.04]], lod ? 5 : 9, { l: 'bark', c: 0x7a5640 }, false);
    },
    crown: [[0, 1.7, 0, 2.3], [0, 2.5, 0, 2.2], [0, 3.3, 0, 2.0], [0, 4.1, 0, 1.8], [0, 4.9, 0, 1.6], [0, 5.7, 0, 1.38], [0, 6.5, 0, 1.15], [0, 7.2, 0, 0.92], [0, 7.9, 0, 0.7], [0, 8.6, 0, 0.45]],
    form: 1, cards: 132, size: 1.5, hp: 150, colR: 0.3, colH: 6, shade: [2.1, 7.5, 1],
  },
  cherry: {
    trunk(g, lod) {
      const p: Paint = { l: 'bark', c: 0x6b4a44 }, s = lod ? 5 : 9;
      g.tube([[0, -0.5, 0, 0.4], [0.1, 0.5, 0, 0.26], [-0.15, 1.6, 0.1, 0.2], [0.2, 2.8, 0, 0.14], [0.5, 4, 0, 0.06]], s, p, false);
      if (!lod) g.tube([[-0.1, 1.5, 0.1, 0.13], [-1.1, 2.4, 0.4, 0.08], [-1.8, 3.1, 0.3, 0.03]], 6, p, false).tube([[0.05, 2.1, 0, 0.11], [0.5, 2.9, -0.9, 0.07], [0.6, 3.5, -1.5, 0.03]], 6, p, false);
    },
    crown: [[0.5, 4.2, 0, 1.5], [-1.6, 3.5, 0.3, 1.15], [0.7, 3.7, -1.4, 1.15], [1.7, 3.6, 0.5, 1.1], [-0.3, 3.9, 1.3, 1.1]],
    form: 0, cards: 110, size: 1.25, hp: 120, colR: 0.26, colH: 3, shade: [2.5, 4.8, 0.9],
  },
  palm: {
    trunk(g, lod) {
      const pts: number[][] = [];
      for (let n = 0; n <= 10; n++) { const u = n / 10; pts.push([u * u * 1.5, -0.4 + u * 6.2, 0, 0.24 - u * 0.1 + (lod ? 0 : (n & 1) * 0.015)]); }
      g.tube(pts, lod ? 5 : 9, { l: 'bark', c: 0xb59272 }, false);
      if (!lod) for (let n = 0; n < 4; n++) g.ball(1.5 + Math.cos(n * 1.6) * 0.2, 5.6, Math.sin(n * 1.6) * 0.2, 0.15, 1, { l: 'plain', c: 0x8a5a36 });
    },
    crown: [[1.5, 5.85, 0, 2.3]], form: 2, cards: 13, size: 2.7, hp: 120, colR: 0.24, colH: 5, shade: [2.1, 6, 0.7],
  },
  bush: { trunk(g) { g.cyl(0, -0.2, 0, 0.08, 0.04, 0.5, 4, { l: 'bark', c: 0x7a5640 }); }, crown: [[0, 0.42, 0, 0.62], [0.5, 0.34, 0.2, 0.42], [-0.42, 0.32, -0.25, 0.45]], form: 0, cards: 34, size: 0.72, hp: 30, colR: 0, colH: 0, shade: [0.9, 0.9, 0.5] },
};
