import { G, H, type LayerName } from './shared.ts';
import { Geo, type Paint } from './geo.ts';
import { kit, type Palette } from './kit.ts';
import { SLANT, floorRects, pathOf, steps, tilesOut, wallRects } from './structure.ts';

/** The shape of every build piece, in its cell's own space (a wall runs along +x from the corner; a ramp climbs +z). */
const OAK = 0x6b4a33, OAK2 = 0x8a6141, PALE = 0xe9dcc3, STONE = 0xd6cdbb, VERD = 0x5fae98, COPPER = 0xc9794a, ROPE = 0xd9b777, SAIL = 0xf4ead2;
interface Style {
  l: LayerName;
  c: number;
  t: number;
  trim: number;
  trimL: LayerName;
  th: number;
  metal?: number;
}
const STY: Record<string, Style> = {
  plaster: { l: 'plaster', c: 0xffffff, t: 1, trim: OAK, trimL: 'wood', th: 0.075 },
  planks: { l: 'planks', c: 0xffffff, t: 1, trim: 0xf3ead8, trimL: 'wood', th: 0.085 },
  brick: { l: 'brick', c: 0xffffff, t: 1, trim: STONE, trimL: 'stone', th: 0.1 },
  stone: { l: 'stone', c: 0xffffff, t: 1, trim: 0xe6dfd0, trimL: 'stone', th: 0.12 },
  ribs: { l: 'ribs', c: 0xffffff, t: 1, trim: 0x59666c, trimL: 'plate', th: 0.06, metal: 0.35 },
};

/** what `alt` (PieceSpec) says about a piece of a house: which dress it wears, which of three accent colours, and where it stands */
export const ALT = { style: 7, accent: 8, ground: 32, ridge: 1, snow: 2 };
/** shutters, shopfronts and awnings in one of three schemes to a skin: main, lighter, the awning's stripe */
const ACC: Record<string, [number, number, number][]> = {
  plaster: [[0x4f8a80, 0x68a89c, 0xd9573f], [0x9c4a3c, 0xb8604e, 0x2f8f8a], [0x3c5f86, 0x5479a4, 0xe6b23e]],
  brick: [[0x2f5f58, 0x457f76, 0xd9573f], [0x27415c, 0x3d5f82, 0xe6b23e], [0x6b3a34, 0x8a5048, 0x4f8a80]],
  stone: [[0x5c7a4a, 0x7a9a62, 0xd9573f], [0x4f8a80, 0x68a89c, 0xe0893a], [0x8a4a3c, 0xa8604e, 0x27415c]],
  planks: [[0x3f6f78, 0x568c96, 0xd9573f], [0xb8503c, 0xd0684f, 0x3c5f86], [0xd09a3a, 0xe4b458, 0x2f8f8a]],
};
/** the outside of a house wall: the kit's parts, chosen to suit what it's built of */
function facade(g: Geo, skin: string, v: string, lod: number, alt: number): Geo {
  const st = alt & ALT.style, a = (ACC[skin] ?? ACC.plaster)[((alt >> 3) & 3) % 3], ground = !!(alt & ALT.ground), P: Palette = { acc: { c: a[0] }, acc2: { c: a[1] }, stripe: { c: a[2] } };
  const K = (n: string, pal: Palette = P) => kit(g, n, lod, pal), way = v === 'door' || v === 'arch' ? '_' + v : '', lamp = (x: number, y: number) => { g.at(x, y, skin === 'adobe' || skin === 'fort' ? 0.09 : 0); K('lamp'); g.end(); };
  const vines = () => { if (st === 3) K('ivy'); else if (st === 4) K('trellis'); else if (st === 5) K('rose'); else if (st === 6) K('niche'); };
  if (v === 'shop') K('shopfront'), K('shopname' + (st & 3)), K('awn_shop');
  if (skin === 'plaster') {
    if (v === 'solid') K('tim_solid' + (st < 3 ? st : 0)), vines();
    else K('tim_' + v);
    if (v === 'arch') K('arch_cap');
    if (ground) K('stone_base' + way);
  } else if (skin === 'brick') {
    if (v === 'solid') K('brick_solid' + (st < 3 ? st : 0)), vines();
    else if (v !== 'arch' && v !== 'shop') K('brick_' + v);
    if (v === 'arch') K('arch_brick');
    if (v !== 'shop') K('brick_top');
    if (ground && v !== 'shop') K('brick_base' + way);
  } else if (skin === 'stone') {
    if (v === 'solid') K('stone_solid' + (st & 1)), vines();
    else if (v !== 'shop') K('stone_' + v);
    if (v === 'arch') K('arch_stone');
    if (v !== 'shop') K('stone_top');
    if (ground && v !== 'shop') K('stone_base' + way);
  } else if (skin === 'planks') {
    K('clap_' + v);
    if (v === 'solid') vines();
    if (v === 'arch') K('arch_cap', { wall: { l: 'wood', c: 0xffffff, t: 1 }, cap: { l: 'wood', c: 0xf3ead8 } });
    if (v !== 'shop') K('clap_top');
    if (ground && v !== 'shop') K('clap_base' + way);
  } else if (skin === 'ribs') {
    if (v === 'solid') K('sheet_solid' + (st & 1)); else K('sheet_' + v);
    if (ground) K('clap_base' + way);
  } else if (skin === 'log' || skin === 'raft') {
    if (skin === 'log') K('log_top');
    if (v === 'solid' && st === 1 && ground) K('log_solid1');
    if (v === 'solid' && st === 2) K('log_solid0');
  } else if (skin === 'adobe') {
    K('ad_top');
    if (v === 'solid') K('ad_solid' + (st & 1));
    if (v === 'window') K('ad_window');
    if (v === 'door') K('ad_door'), lamp(3.55, 1.75);
    return g;
  } else if (skin === 'fort') {
    K('ft_top');
    if (v !== 'shop') K('ft_' + v);
    if (v === 'solid' && st === 1) K('ft_flag');
    if (v === 'door') lamp(3.4, 1.8);
    return g;
  } else if (skin === 'court') {
    K('ct_top');
    if (v === 'solid') K('ct_solid0');
    if (v === 'window') K('ct_window');
    return g;
  } else {
    K((skin === 'glass' ? 'gl_' : 'pn_') + v);
    if (v === 'window') K('win_deep'), st === 1 ? K('pn_balc') : st === 2 ? K('awn_small') : g;
    if (v === 'solid' && st === 1 && !ground) K('pn_ac');
    if (v === 'door') lamp(3.5, 1.8);
    return g;
  }
  if (v === 'window') {
    // (logs stand proud of where a flat wall's face would be)
    if (skin === 'log' || skin === 'raft') g.at(0, 0, 0.1);
    const boards = skin === 'planks' || skin === 'log' || skin === 'raft', masonry = skin === 'brick' || skin === 'stone';
    if (skin === 'ribs' || st === 6) K('win_steel');
    else if (st === 3) K('oriel', { ...P, verd: { l: 'plain', c: 0xffffff, t: 0.55 } });
    else {
      K(masonry && st !== 1 && st !== 4 ? 'win_stone' : 'win_wood');
      if (st === 0) K('fbox'), masonry ? g : K('shut_louvre');
      if (st === 1) K('shut_panel'), skin === 'brick' ? K('eyebrow') : K('fbox2');
      if (st === 2) K('juliet'), boards || masonry ? g : K('shut_louvre');
      if (st === 4) K('shut_board'), skin !== 'plaster' && skin !== 'log' ? K('ped') : g;
      if (st === 5) K('awn_small'), K('fbox2');
    }
    if (skin === 'log' || skin === 'raft') g.end();
  }
  if (v === 'door') {
    K(skin === 'brick' || skin === 'stone' ? 'door_stone' : 'door_wood');
    if (skin === 'ribs' || skin === 'raft') K('canopy');
    else K(['hood_tile', 'canopy', skin === 'log' ? 'hood_tile' : 'portico'][st % 3], { ...P, roof: { l: 'plain', c: a[0] } });
    lamp(3.55, 1.8);
  }
  return g;
}
export function pieceGeo(kind: string, skin: string, v: string, lod: number, side = 0, alt = -1): Geo {
  const g = new Geo();
  if (kind === 'wall' && side === 1 && !v.startsWith('gable')) g.at(G, 0, 0, Math.PI);
  if (kind === 'leaf') return leaf(g, skin, +v, lod);
  if (kind === 'wall' && v.startsWith('rail')) return rail(g, v, lod);
  if (kind === 'wall') return skin[0] === 'b' && skin !== 'brick' ? playerWall(g, skin, v, lod) : houseWall(g, STY[skin] ?? STY.plaster, skin, v, lod, side === 2, alt);
  if (kind === 'floor') return floor(g, skin, v, lod);
  if (kind === 'ramp' && pathOf(v)) return turning(g, skin, pathOf(v)!, v[0] === 's', lod);
  if (kind === 'cone' && v[0] === 'c') return pulled(g, skin, +v.slice(1), lod);
  if (kind === 'ramp') return v === 'stair' ? stair(g, skin, lod) : skin[0] === 'b' ? playerRamp(g, skin, lod) : roof(g, skin, v === 'eave', lod, alt);
  return cone(g, skin, lod);
}

function panel(g: Geo, v: string, th: number, p: Paint) {
  if (v === 'gableL' || v === 'gableR') {
    const L = v === 'gableL', a = L ? [0, 0] : [0, H], b = [G, 0], c = L ? [G, H] : [G, 0];
    const pts = L ? [[0, 0], b, c] : [[0, 0], [G, 0], a];
    for (const s of [1, -1]) {
      const q = pts.map((k) => [k[0], k[1], s * th]);
      s > 0 ? g.tri(q[0], q[1], q[2], p, pts) : g.tri(q[0], q[2], q[1], p, [pts[0], pts[2], pts[1]]);
    }
    return;
  }
  for (const r of wallRects(v)) g.box(r[0], r[1], -th, r[2], r[3], th, p);
}

/** the walls of the strange countries: each keeps the same openings, and dresses them its own way */
function farWall(g: Geo, skin: string, v: string, lod: number, indoors: boolean, alt = -1): Geo {
  const kitted = alt >= 0 && !indoors && ['solid', 'window', 'door', 'arch', 'shop'].includes(v);
  const th = { log: 0.1, raft: 0.1, adobe: 0.16, panel: 0.1, glass: 0.05, court: 0.07, fort: 0.17 }[skin] ?? 0.1, gab = v.startsWith('gable'), low = v === 'half' || v === 'crenel', top = low ? 1 : H, b = lod ? 0 : 0.02;
  const t = 1, box = (l: LayerName, c: number, o: Partial<Paint> = {}): Paint => ({ l, c, b, ...o });
  const frame = (p: Paint, d: number) => {
    if (v === 'window') g.box(1.15, 0.92, -d, 2.85, 1.04, d, p).box(1.15, 2.22, -d, 2.85, 2.34, d, p).box(1.15, 1.04, -d, 1.27, 2.22, d, p).box(2.73, 1.04, -d, 2.85, 2.22, d, p);
    if (v === 'door') g.box(1.18, 0, -d, 1.32, 2.45, d, p).box(2.68, 0, -d, 2.82, 2.45, d, p).box(1.1, 2.43, -d - 0.02, 2.9, 2.6, d + 0.02, p);
    if (v === 'shop') g.box(0.28, 0.66, -d, 3.72, 0.78, d + 0.06, p).box(0.28, 2.38, -d, 3.72, 2.5, d, p).box(0.28, 0.78, -d, 0.38, 2.4, d, p).box(3.62, 0.78, -d, 3.72, 2.4, d, p);
    if (v === 'arch') g.box(0.36, 0, -d, 0.5, 2.7, d, p).box(3.5, 0, -d, 3.64, 2.7, d, p).box(0.36, 2.66, -d, 3.64, 2.82, d, p);
  };
  if (skin === 'log' || skin === 'raft') {
    const snow = P0(skin === 'log' ? 0xf3f7fb : 0x6b7a3c), trim = skin === 'log' ? 0xe9ddc4 : 0xc9a66a;
    if (gab || lod) panel(g, v, 0.14, { l: 'planks', c: 0xffffff, t });
    if (gab) return g;
    if (!lod) for (const r of wallRects(v)) { const n = Math.max(1, Math.round((r[3] - r[1]) / 0.36)), h = (r[3] - r[1]) / n; for (let q = 0; q < n; q++) g.at(r[0], r[1] + (q + 0.5) * h, 0, 0, 0, -Math.PI / 2).cyl(0, 0, 0, h * 0.54, h * 0.54, r[2] - r[0], 8, { l: 'bark', c: q & 1 ? 0xffffff : 0xe9e9e9, t }).end(); }
    frame(box('wood', trim), 0.24);
    if (kitted) { for (const x of [0, G]) g.cyl(x, 0, 0, 0.17, 0.17, top, 5, { l: 'bark', c: 0x8a6141 }); return facade(g, skin, v, lod, alt); }
    for (const x of [0, G]) g.cyl(x, 0, 0, 0.2, 0.2, top, lod ? 5 : 9, { l: 'bark', c: 0x8a6141 });
    if (!low && !indoors) { g.box(0, H - 0.1, 0.1, G, H + 0.02, 0.34, snow); if (v === 'window') g.box(1.1, 1.04, 0.14, 2.9, 1.12, 0.36, snow).box(1.96, 1.04, -0.03, 2.04, 2.22, 0.03, box('wood', trim)).box(1.27, 1.04, -0.01, 2.73, 1.3, 0.01, P0(0xffd08a, 0.5)); if (v === 'door') lantern(g, 3.25, 2.1, 0.34); }
  } else if (skin === 'adobe') {
    panel(g, v, th, { l: 'plaster', c: 0xffffff, t, b: 0 });
    if (gab) return g;
    if (low) return g.box(-0.1, 0.94, -0.24, G + 0.1, 1.14, 0.24, { l: 'plaster', c: 0xfff2dc, t, b: lod ? 0 : 0.08 });
    if (kitted && v === 'half') return g;
    frame(box('wood', 0x2f8f8a), kitted ? 0.12 : 0.21);
    if (kitted) { if (v === 'shop') for (let n = 0; n < 8; n++) g.at(0.2 + n * 0.45, 2.66, 0.14, 0, 0.45).box(0, 0, 0, 0.45, 0.035, 1.4, { l: 'cloth', c: n & 1 ? 0xf4ead2 : 0xe0893a, sway: 0.03 }).end(); return facade(g, skin, v, lod, alt); }
    if (!indoors) {
      for (let n = 0; n < 5; n++) g.at(0.4 + n * 0.8, H - 0.5, 0, 0, Math.PI / 2).cyl(0, 0, 0, 0.075, 0.075, 0.5, lod ? 4 : 7, { l: 'bark', c: 0x8a6141 }).end();
      g.box(0, 0, 0.1, G, 0.3, 0.2, { l: 'plaster', c: 0xb9855a });
      if (v === 'window' && !lod) { for (let n = 1; n < 6; n++) g.box(1.27 + n * 0.243 - 0.02, 1.04, 0.05, 1.27 + n * 0.243 + 0.02, 2.22, 0.09, box('wood', 0x8a5a3c, { b: 0 })); for (let n = 1; n < 4; n++) g.box(1.27, 1.04 + n * 0.295 - 0.02, 0.04, 2.73, 1.04 + n * 0.295 + 0.02, 0.08, box('wood', 0x8a5a3c, { b: 0 })); }
      if (v === 'solid') for (const x of [1, 3]) g.box(x - 0.2, 1.3, 0.14, x + 0.2, 1.7, 0.18, P0(0x2f8f8a)).box(x - 0.1, 1.4, 0.175, x + 0.1, 1.6, 0.19, P0(0xe6b23e));
      if (v === 'shop') for (let n = 0; n < 8; n++) g.at(0.2 + n * 0.45, 2.66, 0.14, 0, 0.45).box(0, 0, 0, 0.45, 0.035, 1.4, { l: 'cloth', c: n & 1 ? 0xf4ead2 : 0xe0893a, sway: 0.03 }).end();
      if (v === 'door') lantern(g, 3.25, 2.1, 0.3);
    }
  } else if (skin === 'court') {
    const R = box('wood', 0xa8322a), RH: Paint = { ...R, turn: true };
    panel(g, v, th, { l: 'plaster', c: 0xffffff, t });
    if (gab) return g.box(0, -0.02, -0.12, G, 0.14, 0.12, RH);
    for (const x of [0.11, G - 0.11]) g.cyl(x, 0, 0, 0.13, 0.12, top, lod ? 5 : 9, R);
    g.box(0.2, top - 0.24, -0.1, G - 0.2, top - 0.04, 0.1, RH);
    if (low) return g;
    if (v !== 'door' && v !== 'arch') g.box(0.2, 0, -0.1, G - 0.2, 0.8, 0.1, box('planks', 0x6b4a33));
    frame(R, 0.13);
    if (v === 'window' && !lod) for (let n = 1; n < 9; n++) g.box(1.27 + n * 0.162 - 0.014, 1.04, -0.03, 1.27 + n * 0.162 + 0.014, 2.22, 0.03, box('wood', 0x6b2a22, { b: 0 }));
    if (v === 'solid') g.box(1.93, 0.8, -0.09, 2.07, H - 0.24, 0.09, R);
    if (kitted) facade(g, skin, v, lod, alt);
    if (!indoors && (v === 'door' || v === 'window')) for (const x of v === 'door' ? [0.75, 3.25] : [2]) g.at(x, v === 'door' ? 1.95 : 2.42, 0.32).lathe([[0.06, 0], [0.16, 0.08], [0.18, 0.2], [0.16, 0.32], [0.06, 0.4]], lod ? 6 : 10, P0(0xff5a3a, 1.1)).cyl(0, 0.4, 0, 0.01, 0.01, 0.2, 4, P0(0x2c343b)).end();
  } else if (skin === 'fort') {
    panel(g, v, th, { l: 'stone', c: 0xffffff, t });
    if (gab) return g;
    const C = box('stone', 0xe9e2d2, { b: lod ? 0 : 0.04 });
    if (v === 'crenel') return g.box(-0.05, 0.84, -0.26, G + 0.05, 1.0, 0.26, C).box(-0.02, 1.72, -0.24, 1.14, 1.86, 0.24, C).box(2.06, 1.72, -0.24, 3.24, 1.86, 0.24, C);
    if (low) return g.box(-0.05, 0.95, -0.24, G + 0.05, 1.1, 0.24, C);
    g.box(0, H - 0.2, -0.24, G, H - 0.02, 0.24, C).box(0, 0, -0.26, G, 0.34, 0.26, C);
    if (v === 'arch' || v === 'door') g.box(v === 'arch' ? 0.45 : 1.3, 0, -0.27, v === 'arch' ? 3.55 : 2.7, 0.36, 0.27, box('stone', 0x8d877a, { b: 0 }));
    if (kitted) { frame(C, 0.23); if (v === 'window') for (const x of [1.7, 2.0, 2.3]) g.box(x - 0.03, 1.04, -0.03, x + 0.03, 2.22, 0.03, box('plate', 0x3d464c, { metal: 0.5, b: 0 })); return facade(g, skin, v, lod, alt); }
    if (!lod) for (const x of [0, G]) for (let n = 0; n < 5; n++) g.box(x === 0 ? 0 : G - (n & 1 ? 0.35 : 0.5), 0.36 + n * 0.53, -0.21, x === 0 ? (n & 1 ? 0.35 : 0.5) : G, 0.86 + n * 0.53, 0.21, C);
    frame(C, 0.23);
    if (v === 'solid') g.box(1.92, 1.1, -0.185, 2.08, 2.3, 0.185, P0(0x24282c)).box(1.75, 1.62, -0.18, 2.25, 1.74, 0.18, P0(0x24282c));
    if (v === 'window') for (const x of [1.7, 2.0, 2.3]) g.box(x - 0.03, 1.04, -0.03, x + 0.03, 2.22, 0.03, box('plate', 0x3d464c, { metal: 0.5, b: 0 }));
    if (!indoors && v === 'door') lantern(g, 3.3, 2.1, 0.36);
  } else {
    // the city's: pale panels with dark bands, or glass from floor to floor
    const gl = skin === 'glass', K = P0(gl ? 0xe6ecef : 0x39424c);
    panel(g, v, th, gl ? { l: 'plate', c: 0xffffff, t, metal: 0.55 } : { l: 'plaster', c: 0xffffff, t });
    if (gab) return g;
    if (low) return g.box(-0.02, 0.96, -0.12, G + 0.02, 1.08, 0.12, K);
    g.box(0, H - 0.24, -0.14, G, H, 0.14, K).box(0, 0, -0.13, G, 0.12, 0.13, K);
    if (gl) for (const x of [0, 1, 3, G]) g.box(x - 0.04, 0.12, -0.1, x + 0.04, H - 0.24, 0.1, K); else for (const x of [0.06, G - 0.06]) g.box(x - 0.06, 0.12, -0.12, x + 0.06, H - 0.24, 0.12, P0(0xd9dfe2));
    frame(K, 0.15);
    if (kitted) facade(g, skin, v, lod, alt);
    else if (v === 'window') g.box(1.97, 1.04, -0.03, 2.03, 2.22, 0.03, K);
    if (!indoors) {
      g.box(0, H - 0.16, 0.14, G, H - 0.09, 0.165, { l: 'plain', c: 0xffffff, t, glow: 0.9 });
      if (v === 'shop' || v === 'door') g.box(0.3, 2.62, 0.12, 3.7, 2.92, 0.34, P0(0x1c2430)).box(0.5, 2.69, 0.34, 3.5, 2.85, 0.36, P0([0x35e0ff, 0xff7ad0][v === 'door' ? 1 : 0], 1.7));
      if (v === 'shop') g.box(0.1, 2.5, 0.1, 3.9, 2.58, 1.1, K);
    }
  }
  return g;
}
const P0 = (c: number, glow = 0): Paint => ({ l: 'plain', c, glow });

function houseWall(g: Geo, s: Style, skin: string, v: string, lod: number, indoors = false, alt = -1): Geo {
  if (['log', 'raft', 'adobe', 'panel', 'glass', 'court', 'fort'].includes(skin)) return farWall(g, skin, v, lod, indoors, alt);
  const P: Paint = { l: s.l, c: s.c, t: s.t, metal: s.metal };
  panel(g, v, s.th, P);
  if (alt >= 0 && !indoors) {
    if (v === 'gableL' || v === 'gableR') return kit(g, v, lod);
    if (['solid', 'window', 'door', 'arch', 'shop'].includes(v)) {
      // a skirting and a picture rail for whoever's inside
      if (!lod) for (const r of wallRects(v)) if (r[1] === 0 && r[3] > 0.9) g.box(r[0], 0, -s.th - 0.02, r[2], 0.14, -s.th, { l: 'wood', c: OAK2, turn: true });
      return facade(g, skin, v, lod, alt);
    }
  }
  if (lod) {
    if (v === 'gableL' || v === 'gableR') return g;
    const T: Paint = { l: 'plain', c: s.trim };
    if (v === 'half') return g.box(-0.05, 1.0, -0.17, G + 0.05, 1.1, 0.17, T);
    g.box(0, H - 0.18, -0.13, G, H, 0.13, T);
    if (skin === 'plaster') g.box(0, 0, -0.12, 0.14, H, 0.12, T), g.box(G - 0.14, 0, -0.12, G, H, 0.12, T);
    const F: Paint = { l: 'plain', c: skin === 'plaster' ? OAK2 : 0xf3ead8 };
    if (v === 'window') {
      g.box(1.2, 1.02, -0.02, 2.8, 2.25, 0.02, { l: 'plain', c: 0x35464f });
      g.box(1.17, 0.94, -0.14, 2.83, 1.06, 0.18, F).box(1.17, 2.22, -0.14, 2.83, 2.34, 0.14, F).box(1.17, 1.05, -0.14, 1.28, 2.22, 0.14, F).box(2.72, 1.05, -0.14, 2.83, 2.22, 0.14, F).box(1.96, 1.05, 0.02, 2.04, 2.22, 0.05, F).box(1.28, 1.59, 0.02, 2.72, 1.67, 0.05, F);
      if (skin !== 'stone' && skin !== 'ribs') {
        const S: Paint = { l: 'plain', c: skin === 'planks' ? 0x467782 : 0x568f86 };
        g.box(0.5, 1.0, 0.1, 1.12, 2.28, 0.18, S).box(2.88, 1.0, 0.1, 3.5, 2.28, 0.18, S).box(1.3, 0.72, 0.13, 2.7, 0.93, 0.4, { l: 'plain', c: OAK2 });
        for (let n = 0; n < 3; n++) g.box(1.36 + n * 0.45, 0.92, 0.18, 1.74 + n * 0.45, 1.08, 0.38, { l: 'plain', c: [0xe8604a, 0x6f9d3f, 0xf2c14e][n] });
      }
    } else if (v === 'door' && !indoors) {
      g.box(1.18, 0, -0.17, 1.32, 2.45, 0.17, F).box(2.68, 0, -0.17, 2.82, 2.45, 0.17, F).box(1.14, 2.42, -0.19, 2.86, 2.62, 0.19, F);
      g.at(2, 2.66, 0.1, 0, 0.35).box(-1.0, 0, 0, 1.0, 0.07, 0.72, { l: 'plain', c: VERD }).end().box(3.18, 2.14, 0.2, 3.32, 2.4, 0.36, { l: 'plain', c: 0xffc46a, glow: 1 });
    } else if (v === 'shop') {
      for (let n = 0; n < 8; n++) g.at(0.2 + n * 0.45, 2.62, 0.12, 0, 0.5).box(0, 0, 0, 0.45, 0.035, 1.15, { l: 'plain', c: n & 1 ? 0xf4ead2 : 0xd9573f }).end();
      g.box(0.5, 2.72, 0.12, 3.5, 3.08, 0.19, { l: 'plain', c: 0x2f4f58 }).box(0.9, 2.83, 0.18, 3.1, 2.98, 0.21, { l: 'plain', c: 0xe8c069 });
    } else if (v === 'solid' && skin === 'plaster') {
      g.box(1.93, 0.17, -0.11, 2.07, H - 0.2, 0.11, T);
      for (const q of [0, 1]) { const x0 = q ? 3.85 : 0.15, x1 = q ? 2.07 : 1.93; g.at(x0, 0.2, 0, 0, 0, Math.atan2(H - 0.4, x1 - x0)).box(0, -0.055, -0.1, Math.hypot(H - 0.4, x1 - x0), 0.055, 0.1, T).end(); }
    }
    if (skin === 'brick' || skin === 'stone') for (const x of [0, G - 0.28]) g.box(x, 0.2, -0.14, x + 0.28, H - 0.2, 0.14, T);
    return g;
  }
  const T: Paint = { l: s.trimL, c: s.trim, b: 0.018 }, TV: Paint = { ...T, turn: false }, TH: Paint = { ...T, turn: true };
  const gab = v === 'gableL' || v === 'gableR';
  if (gab) {
    const L = v === 'gableL', len = Math.hypot(G, H), a = Math.atan2(H, G);
    g.at(L ? 0 : G, 0, 0, L ? 0 : Math.PI, 0, a).box(0, -0.2, -0.14, len, 0.02, 0.14, TH).end();
    g.box(0, -0.02, -0.13, G, 0.16, 0.13, TH);
    if (skin === 'plaster' || skin === 'planks') g.box(L ? G - 0.1 : 0, 0, -0.12, L ? G : 0.1, H - 0.12, 0.12, TV), g.box(1.95, 0, -0.11, 2.07, H / 2 - 0.1, 0.11, TV);
    return g;
  }
  const d = 0.125;
  if (skin === 'plaster') {
    const tp = v === 'half' ? 1 : H;
    g.box(0, 0, -d, 0.15, tp, d, TV).box(G - 0.15, 0, -d, G, tp, d, TV).box(0.15, tp - 0.2, -d, G - 0.15, tp, d, TH);
    if (v !== 'door' && v !== 'arch' && v !== 'shop') g.box(0.15, 0, -d, G - 0.15, 0.17, d, TH);
    if (v === 'solid') {
      g.box(1.93, 0.17, -d * 0.95, 2.07, H - 0.2, d * 0.95, TV);
      for (const q of [0, 1]) {
        const x0 = q ? 3.85 : 0.15, x1 = q ? 2.07 : 1.93, a = Math.atan2(H - 0.4, x1 - x0), len = Math.hypot(H - 0.4, x1 - x0);
        g.at(x0, 0.2, 0, 0, 0, a).box(0, -0.055, -d * 0.85, len, 0.055, d * 0.85, TH).end();
      }
    } else if (v === 'window') g.box(1.1, 0.17, -d * 0.95, 1.22, 0.95, d * 0.95, TV).box(2.78, 0.17, -d * 0.95, 2.9, 0.95, d * 0.95, TV);
  } else if (skin === 'planks') {
    const tp = v === 'half' ? 1 : H;
    g.box(0, 0, -d, 0.13, tp, d, TV).box(G - 0.13, 0, -d, G, tp, d, TV).box(0.13, tp - 0.16, -d, G - 0.13, tp, d, TH);
    if (v !== 'door' && v !== 'arch') g.box(0.13, 0, -d, G - 0.13, 0.12, d, { l: 'stone', c: STONE, b: 0.02 });
  } else if (skin === 'brick' || skin === 'stone') {
    const C: Paint = { l: s.trimL, c: s.trim, b: 0.03 };
    if (v !== 'half') g.box(0, H - 0.2, -d - 0.04, G, H - 0.02, d + 0.04, C);
    if (v !== 'door' && v !== 'arch') g.box(0, 0, -d - 0.03, G, 0.24, d + 0.03, C);
    if (v !== 'half') for (const x of [0, G]) for (let n = 0; n < 5; n++) g.box(x === 0 ? 0 : G - (n & 1 ? 0.2 : 0.3), 0.26 + n * 0.54, -d - 0.015, x === 0 ? (n & 1 ? 0.2 : 0.3) : G, 0.74 + n * 0.54, d + 0.015, C);
  } else {
    const tp = v === 'half' ? 1 : H;
    g.box(0, 0, -d, 0.1, tp, d, T).box(G - 0.1, 0, -d, G, tp, d, T).box(0.1, tp - 0.12, -d, G - 0.1, tp, d, T);
    if (v === 'solid') g.box(0.1, 1.5, -d * 0.8, G - 0.1, 1.62, d * 0.8, T);
  }
  const W: Paint = { l: 'wood', c: skin === 'plaster' ? OAK2 : 0xf3ead8, b: 0.015 }, WH: Paint = { ...W, turn: true };
  if (v === 'half') g.box(-0.05, 1.0, -0.17, G + 0.05, 1.1, 0.17, { ...WH, b: 0.025 });
  if (v === 'window') {
    const f = 0.16;
    g.box(1.17, 0.94, -f, 2.83, 1.05, f + 0.06, WH).box(1.17, 2.22, -f, 2.83, 2.34, f, WH).box(1.17, 1.05, -f, 1.28, 2.22, f, W).box(2.72, 1.05, -f, 2.83, 2.22, f, W);
    g.box(1.97, 1.05, -0.035, 2.03, 2.22, 0.035, W).box(1.28, 1.6, -0.035, 2.72, 1.66, 0.035, WH);
    if (skin !== 'stone' && skin !== 'ribs' && !indoors) {
      // shutters folded back against the wall, louvred
      const S: Paint = { l: 'wood', c: skin === 'planks' ? 0x3f6f78 : 0x4f8a80, b: 0.012 };
      for (const x of [0.5, 2.88]) {
        g.box(x, 1.0, 0.11, x + 0.62, 2.28, 0.165, S);
        for (let n = 0; n < 6; n++) g.box(x + 0.07, 1.1 + n * 0.19, 0.16, x + 0.55, 1.2 + n * 0.19, 0.195, { ...S, c: skin === 'planks' ? 0x4c828c : 0x5f9d92 });
      }
      // a window box in flower
      g.box(1.3, 0.72, 0.13, 2.7, 0.95, 0.42, { l: 'wood', c: OAK2, b: 0.015, turn: true });
      for (let n = 0; n < 9; n++) g.ball(1.4 + n * 0.15, 1.0 + (n % 3) * 0.035, 0.28 + ((n * 7) % 3) * 0.04 - 0.04, 0.085, 1, { l: 'plain', c: [0xe8604a, 0x6f9d3f, 0xf2c14e][n % 3], sway: 0.15 });
    }
  }
  if (v === 'door') {
    const f = 0.17;
    g.box(1.18, 0, -f, 1.32, 2.45, f, W).box(2.68, 0, -f, 2.82, 2.45, f, W).box(1.14, 2.42, -f - 0.02, 2.86, 2.62, f + 0.02, WH);
    if (indoors) return g;
    // a little lead hood over the step, and a lantern
    g.at(2, 2.66, 0.1, 0, 0.35).box(-1.0, 0, 0, 1.0, 0.07, 0.72, { l: 'ribs', c: VERD, b: 0.01, metal: 0.2 }).end();
    for (const x of [1.15, 2.77]) g.at(x + 0.04, 2.35, 0.14, 0, 0.75).box(-0.04, 0, 0, 0.04, 0.07, 0.62, W).end();
    g.box(1.2, -0.02, 0.1, 2.8, 0.08, 0.62, { l: 'stone', c: STONE, b: 0.03 });
    lantern(g, 3.25, 2.1, 0.28);
  }
  if (v === 'arch' && skin !== 'ribs') {
    const C: Paint = { l: s.trimL, c: s.trim, b: 0.02 }, R = 1.55;
    for (let n = 0; n < 9; n++) {
      const a = (n / 9) * Math.PI, b = ((n + 1) / 9) * Math.PI, m = (a + b) / 2;
      g.at(2 + Math.cos(m) * R, 1.16 + Math.sin(m) * R, 0, 0, 0, m - Math.PI / 2).box(-0.28, -0.12, -0.17, 0.28, 0.18, 0.17, C).end();
    }
  }
  if (v === 'shop') {
    g.box(0.3, 0.66, -0.2, G - 0.3, 0.78, 0.3, WH);
    for (const x of [0.35, 1.45, 2.5, 3.6]) g.box(x - 0.04, 0.78, -0.04, x + 0.04, 2.4, 0.04, W);
    // a striped awning
    for (let n = 0; n < 8; n++) g.at(0.2 + n * 0.45, 2.62, 0.12, 0, 0.5).box(0, 0, 0, 0.45, 0.035, 1.15, { l: 'cloth', c: n & 1 ? 0xf4ead2 : 0xd9573f }).box(0, -0.2, 1.12, 0.45, 0.035, 1.15, { l: 'cloth', c: n & 1 ? 0xf4ead2 : 0xd9573f }).end();
    g.box(0.5, 2.72, 0.12, 3.5, 3.08, 0.19, { l: 'wood', c: 0x2f4f58, b: 0.02, turn: true });
    for (let n = 0; n < 7; n++) g.box(0.9 + n * 0.33, 2.83, 0.18, 1.08 + n * 0.33, 2.98, 0.21, { l: 'plain', c: 0xe8c069, metal: 0.5 });
  }
  return g;
}

export function lantern(g: Geo, x: number, y: number, z: number) {
  const M: Paint = { l: 'plate', c: 0x4a3a30, metal: 0.4, b: 0.01 };
  g.box(x - 0.1, y + 0.3, z - 0.1, x + 0.1, y + 0.35, z + 0.1, M).box(x - 0.1, y, z - 0.1, x + 0.1, y + 0.04, z + 0.1, M).box(x - 0.07, y + 0.04, z - 0.07, x + 0.07, y + 0.3, z + 0.07, { l: 'plain', c: 0xffc46a, glow: 1 });
  g.box(x - 0.02, y + 0.35, z - 0.28, x + 0.02, y + 0.4, z + 0.02, M);
}

/** a balustrade round a stairwell or along a loft: a whole side, or half of one */
function rail(g: Geo, v: string, lod: number): Geo {
  const a = v === 'railR' ? G / 2 : 0, b = v === 'railL' ? G / 2 : G, R: Paint = { l: 'wood', c: OAK2, b: lod ? 0 : 0.02, turn: true }, S: Paint = { l: 'wood', c: 0xf0e6d2, b: 0 };
  g.box(a, 0.92, -0.05, b, 1.02, 0.05, R);
  if (lod) return g.box(a, 0.02, -0.01, b, 0.92, 0.01, { l: 'planks', c: 0xe6d8bd });
  g.box(a, 0.08, -0.03, b, 0.15, 0.03, R);
  for (const x of [a, b]) g.box(x - 0.06, 0, -0.06, x + 0.06, 1.12, 0.06, { ...R, turn: false }).ball(x, 1.16, 0, 0.07, 1, { l: 'wood', c: OAK2 });
  for (let x = a + 0.25; x < b - 0.1; x += 0.25) g.box(x - 0.018, 0.15, -0.018, x + 0.018, 0.92, 0.018, S);
  return g;
}
/** a door's leaf, hung at the origin and reaching along +x */
function leaf(g: Geo, skin: string, w: number, lod: number): Geo {
  const h = skin[0] === 'b' ? (H * 2) / 3 - 0.02 : 2.42, B: Paint = skin === 'bmetal' ? { l: 'plate', c: VERD, metal: 0.5, b: 0.015 } : { l: 'planks', c: skin === 'bwood' ? 0xc48b50 : skin === 'bstone' ? 0xb98a5c : 0xffffff, t: skin[0] === 'b' ? 0 : 1, b: lod ? 0 : 0.015 };
  g.box(0.02, 0.02, -0.035, w - 0.02, h, 0.035, B);
  if (lod) return g;
  const E: Paint = { l: 'wood', c: skin === 'bmetal' ? COPPER : OAK, b: 0.01, turn: true };
  for (const y of [0.3, h / 2, h - 0.35]) g.box(0.05, y, -0.05, w - 0.05, y + 0.12, 0.05, E);
  for (const s of [-1, 1]) g.ball(w - 0.14, 1.06, s * 0.085, 0.045, 1, { l: 'plain', c: 0xd99a4a, metal: 0.75 });
  for (const y of [0.36, h - 0.29]) g.box(-0.02, y - 0.05, -0.055, 0.22, y + 0.05, 0.055, { l: 'plate', c: 0x434d54, metal: 0.5 });
  return g;
}
/** stairs that turn or run half the width: flights and landings, as treads (a house's) or a sloped deck (a player's) */
function turning(g: Geo, skin: string, q: number[], house: boolean, lod: number): Geo {
  const W = G / 2, SLH = Math.hypot(W, H / 2), wd = skin === 'bwood' || house, st = skin === 'bstone';
  const D: Paint = house ? { l: 'wood', c: 0xffffff, t: 1, b: lod ? 0 : 0.015, turn: true } : wd ? { l: lod ? 'planks' : 'wood', c: 0xd29a5c, t: 1, b: lod ? 0 : 0.02, turn: true } : st ? { l: 'stone', c: 0xe9e1d0, t: 1, b: lod ? 0 : 0.03 } : { l: 'plate', c: COPPER, t: 1, metal: 0.7, b: lod ? 0 : 0.015 };
  const E: Paint = wd ? { l: 'wood', c: OAK2, b: 0.015 } : st ? { l: 'plaster', c: 0xd2c8b4, b: 0.02 } : { l: 'plain', c: VERD, metal: 0.35, b: 0.02 };
  for (const f of steps(q)) {
    const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
    if (f.d < 0) {
      g.box(f.x0, f.y1 - 0.12, f.z0, f.x1, f.y1, f.z1, D);
      if (!lod) for (const x of [f.x0 + 0.07, f.x1 - 0.19]) for (const z of [f.z0 + 0.07, f.z1 - 0.19]) g.box(x, 0, z, x + 0.12, f.y1 - 0.1, z + 0.12, E);
      continue;
    }
    g.at(cx, f.y0, cz, (f.d * Math.PI) / 2).at(-W / 2, 0, -W / 2);
    if (house && !lod) {
      for (let n = 0; n < 5; n++) { const y = ((n + 1) / 5) * (H / 2) - 0.11, z = (n / 5) * W; g.box(0.1, y - 0.07, z - 0.02, W - 0.1, y, z + W / 5 + 0.02, D); }
      g.at(0, 0, 0, 0, -SA);
      for (const x of [0.02, W - 0.12]) g.box(x, -0.28, 0.02, x + 0.1, 0.08, SLH - 0.02, E);
      g.end();
    } else {
      g.at(0, 0, 0, 0, -SA);
      if (lod) g.box(0, -0.12, 0, W, 0, SLH, D);
      else {
        for (let n = 0; n < 5; n++) g.box(0.02, -0.1, (n * SLH) / 5 + 0.012, W - 0.02, -(n % 2) * 0.01, ((n + 1) * SLH) / 5 - 0.012, D);
        for (const x of [0.06, W - 0.2]) g.box(x, -0.24, 0, x + 0.14, -0.1, SLH, E);
      }
      g.end();
    }
    g.end().end();
  }
  return g;
}
/** a roof with corners pulled up level with its peak */
function pulled(g: Geo, skin: string, m: number, lod: number): Geo {
  const h = H * 0.55, P: Paint = { l: skin === 'bwood' ? 'planks' : skin === 'bstone' ? 'stone' : 'plate', c: skin === 'bwood' ? 0xd29a5c : skin === 'bstone' ? 0xe9e1d0 : COPPER, t: 1, metal: skin === 'bmetal' ? 0.7 : 0 }, U: Paint = { l: 'planks', c: 0xb98a5c };
  const k = (x: number, z: number) => !!(m & (1 << (x + z * 2))), y = (a: number, b: number) => (a === 1 && b === 1 ? 1 : a === 1 ? +(k(0, b >> 1) && k(1, b >> 1)) : b === 1 ? +(k(a >> 1, 0) && k(a >> 1, 1)) : +k(a >> 1, b >> 1)) * h, V = (a: number, b: number, d = 0) => [a * 2, y(a, b) - d, b * 2];
  for (const a of [0, 1]) for (const b of [0, 1]) {
    // split each quarter along the line from the middle to the corner
    const A = V(a, b), B = V(a + 1, b), C = V(a + 1, b + 1), D = V(a, b + 1), mid = a === b, uv = [[0, 0], [2, 0], [2, 2]];
    for (const [p, q, r] of mid ? [[A, C, B], [A, D, C]] : [[A, D, B], [B, D, C]]) { g.tri(p, q, r, P, uv); const lo = (v: number[]) => [v[0], v[1] - 0.12, v[2]]; g.tri(lo(p), lo(r), lo(q), U, uv); }
  }
  if (lod) return g;
  const E: Paint = { l: 'wood', c: OAK2, b: 0.01 };
  for (const [p, q] of [[V(0, 0), V(1, 0)], [V(1, 0), V(2, 0)], [V(0, 2), V(1, 2)], [V(1, 2), V(2, 2)], [V(0, 0), V(0, 1)], [V(0, 1), V(0, 2)], [V(2, 0), V(2, 1)], [V(2, 1), V(2, 2)]]) g.tube([[p[0], p[1] - 0.04, p[2], 0.07], [q[0], q[1] - 0.04, q[2], 0.07]], 6, E);
  return g;
}
/** the triangle left where a wall is cut on the slant, with a rail along the cut */
function slanted(g: Geo, skin: string, v: string, th: number, lod: number) {
  const s = v[0] === 'm' ? SLANT.get(+v.slice(1)) : undefined;
  if (!s) return false;
  const [r, t, n] = s, w = (G / 3) * n, h = (H / 3) * n, x0 = r ? G - w : 0, y0 = t ? H - h : 0;
  const a = [r ? x0 : x0, t ? (r ? y0 + h : y0) : r ? y0 : y0 + h], b = [x0 + w, t ? (r ? y0 : y0 + h) : r ? y0 + h : y0], c = [r ? x0 : x0 + w, t ? y0 : y0 + h];
  const P: Paint = skin === 'bwood' ? { l: 'planks', c: 0xd29a5c, t: 1 } : skin === 'bstone' ? { l: 'stone', c: 0xe9e1d0, t: 1 } : { l: 'plate', c: COPPER, t: 1, metal: 0.75 };
  const pts = [a, b, c], turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? pts : [a, c, b], back = [turn[0], turn[2], turn[1]];
  g.tri([...turn[0], th], [...turn[1], th], [...turn[2], th], P, turn).tri([...back[0], -th], [...back[1], -th], [...back[2], -th], P, back);
  g.at(a[0], a[1], 0, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])).box(0, -0.06, -0.15, Math.hypot(w, h), 0.06, 0.15, { l: 'wood', c: skin === 'bmetal' ? 0x4f9c8c : OAK2, b: lod ? 0 : 0.02, turn: true }).end();
  return true;
}
function playerWall(g: Geo, skin: string, v: string, lod: number): Geo {
  const slant = slanted(g, skin, v, skin === 'bstone' ? 0.12 : 0.07, lod), rects = v === 'gableL' || v === 'gableR' ? wallRects('solid') : slant ? wallRects(v).slice(0, SLANT.get(+v.slice(1))![2] < 3 ? 2 : 0) : wallRects(v);
  if (skin === 'bwood') {
    // ship's timber: planks lashed across two masts, gaps between them
    const P: Paint = { l: 'wood', c: 0xd29a5c, t: 1, b: lod ? 0 : 0.022, turn: true };
    if (lod) {
      for (const r of rects) g.box(r[0], r[1], -0.07, r[2], r[3], 0.07, { ...P, l: 'planks', turn: false });
      return g;
    }
    for (const r of rects) {
      const n = Math.max(1, Math.round((r[3] - r[1]) / 0.4)), h = (r[3] - r[1]) / n;
      for (let q = 0; q < n; q++) {
        const w = ((q * 7 + r[0] * 3) % 5) * 0.012;
        g.box(r[0] + w, r[1] + q * h + 0.014, -0.06 - w * 0.4, r[2] - w, r[1] + (q + 1) * h - 0.014, 0.055 + w * 0.4, { ...P, c: [0xd29a5c, 0xc48b50, 0xdca868][(q + Math.round(r[0])) % 3] });
      }
    }
    const gone = slant ? 511 : v[0] === 'm' ? tilesOut(v) : 0, high = (c: number) => (v === 'half' ? 1 : gone & (64 << c) ? (gone & (8 << c) ? (gone & (1 << c) ? 0 : H / 3) : (H * 2) / 3) : H);
    for (const x of [0.12, G - 0.12]) if (high(x < 2 ? 0 : 2)) g.cyl(x, 0, 0, 0.12, 0.11, high(x < 2 ? 0 : 2), 8, { l: 'bark', c: 0x9a6a42 });
    if (v !== 'half' && !gone) for (const x of [0.12, G - 0.12]) for (const y of [0.5, 2.7]) g.cyl(x, y, 0, 0.145, 0.145, 0.16, 8, { l: 'thatch', c: ROPE });
    if (v === 'solid') {
      const a = Math.atan2(H - 0.5, G - 0.3);
      g.at(0.15, 0.25, 0.09, 0, 0, a).box(0, -0.08, -0.02, Math.hypot(G - 0.3, H - 0.5), 0.08, 0.05, { ...P, c: 0xb47c46 }).end();
    }
  } else if (skin === 'bstone') {
    const P: Paint = { l: 'stone', c: 0xe9e1d0, t: 1 };
    if (lod) {
      for (const r of rects) g.box(r[0], r[1], -0.12, r[2], r[3], 0.12, P);
      return g;
    }
    for (const r of rects) {
      const n = Math.max(1, Math.round((r[3] - r[1]) / 0.53)), h = (r[3] - r[1]) / n;
      for (let q = 0; q < n; q++) {
        let x = r[0], k = 0;
        const off = q & 1 ? 0.45 : 0.9;
        while (x < r[2] - 0.02) {
          const e = Math.min(r[2], x + (k === 0 ? off : 0.9)), z = 0.12 + ((q * 5 + k * 3) % 4) * 0.012;
          g.box(x + 0.006, r[1] + q * h + 0.006, -z, e - 0.006, r[1] + (q + 1) * h - 0.006, z, { ...P, b: 0.035, c: [0xe9e1d0, 0xdcd3c0, 0xf1eadb][(q + k) % 3] });
          x = e;
          k++;
        }
      }
    }
    if (v === 'solid') for (const y of [0.8, 2.4]) for (const x of [1, 3]) g.box(x - 0.16, y - 0.05, -0.18, x + 0.16, y + 0.05, 0.18, { l: 'plate', c: COPPER, metal: 0.7, b: 0.015 });
  } else {
    const P: Paint = { l: 'plate', c: COPPER, t: 1, metal: 0.75 }, F: Paint = { l: 'plain', c: VERD, metal: 0.35, b: lod ? 0 : 0.025 };
    for (const r of rects) g.box(r[0], r[1], -0.07, r[2], r[3], 0.07, P);
    const top = v === 'half' ? 1 : H;
    if (slant) return g;
    g.box(0, 0, -0.13, 0.16, top, 0.13, F).box(G - 0.16, 0, -0.13, G, top, 0.13, F).box(0.16, top - 0.16, -0.13, G - 0.16, top, 0.13, F);
    if (v === 'solid' || v === 'window' || v === 'half' || (v[0] === 'm' && !(tilesOut(v) & 7))) g.box(0.16, 0, -0.13, G - 0.16, 0.16, 0.13, F);
    if (lod) return g;
    if (v === 'solid') {
      g.box(1.92, 0.16, -0.11, 2.08, H - 0.16, 0.11, F).box(0.16, 1.52, -0.11, G - 0.16, 1.68, 0.11, F);
      for (const x of [0.3, 1.78, 2.22, 3.7]) for (const y of [0.3, 1.4, 1.8, 2.9]) for (const s of [1, -1]) g.ball(x, y, s * 0.07, [0.045, 0.045, 0.03], 1, { l: 'plain', c: 0xe3a06c, metal: 0.8 });
    }
  }
  if (!lod) {
    const E: Paint = { l: 'wood', c: skin === 'bmetal' ? 0x4f9c8c : OAK2, b: 0.02 };
    if (v === 'window') g.box(1.15, 0.94, -0.17, 2.85, 1.04, 0.17, { ...E, turn: true }).box(1.15, 2.2, -0.15, 2.85, 2.3, 0.15, { ...E, turn: true });
    if (v === 'door') g.box(1.2, 0, -0.15, 1.32, 2.5, 0.15, E).box(2.68, 0, -0.15, 2.8, 2.5, 0.15, E).box(1.2, 2.4, -0.15, 2.8, 2.52, 0.15, { ...E, turn: true });
    if (v === 'half') g.box(0, 0.98, -0.16, G, 1.08, 0.16, { ...E, turn: true });
    // a frame round whatever was knocked out
    if (v[0] === 'm' && !slant) {
      const m = tilesOut(v), a = G / 3, b = H / 3, out = (c: number, r: number) => c >= 0 && c < 3 && r >= 0 && r < 3 && !!(m & (1 << (r * 3 + c)));
      for (let r = 0; r < 3; r++) for (let c = 1; c < 3; c++) if (out(c - 1, r) !== out(c, r)) g.box(c * a - 0.06, r * b, -0.15, c * a + 0.06, (r + 1) * b, 0.15, E);
      for (let r = 1; r < 3; r++) for (let c = 0; c < 3; c++) if (out(c, r - 1) !== out(c, r)) g.box(c * a - 0.06, r * b - 0.06, -0.17, (c + 1) * a + 0.06, r * b + 0.06, 0.17, { ...E, turn: true });
    }
  }
  return g;
}

/** a floor with tiles out: what's left of it, planked, flagged or plated, with a lip round the hole */
function holed(g: Geo, skin: string, v: string, lod: number): Geo {
  const P: Paint = skin === 'bwood' ? { l: 'planks', c: 0xd29a5c, t: 1 } : skin === 'bstone' ? { l: 'cobble', c: 0xe9e1d0, t: 1 } : { l: 'plate', c: COPPER, t: 1, metal: 0.7 };
  const E: Paint = skin === 'bmetal' ? { l: 'plain', c: VERD, metal: 0.35, b: 0.02 } : skin === 'bstone' ? { l: 'plaster', c: 0xd2c8b4, b: 0.03 } : { l: 'wood', c: OAK2, b: 0.02 };
  for (const [a, b, c, d] of floorRects(v)) {
    g.box(a, -0.16, b, c, 0, d, P);
    if (lod) continue;
    for (const x of [a, c]) if (x > 0 && x < G) g.box(x - 0.07, -0.22, b, x + 0.07, 0.015, d, E);
    for (const z of [b, d]) if (z > 0 && z < G) g.box(a, -0.22, z - 0.07, c, 0.015, z + 0.07, { ...E, turn: true });
  }
  return g;
}
function floor(g: Geo, skin: string, v: string, lod: number): Geo {
  if (v[0] === 'q') return holed(g, skin, v, lod);
  const t = skin[0] === 'b' && skin !== 'brick' ? 1 : 1;
  if (skin === 'planks' || skin === 'bwood') {
    const c = skin === 'bwood' ? 0xd29a5c : 0xffffff;
    if (lod) return g.box(0, -0.16, 0, G, 0, G, { l: 'planks', c, t });
    for (let n = 0; n < 8; n++) g.box(0, -0.07, n * 0.5 + 0.004, G, -((n * 3) % 4) * 0.004, (n + 1) * 0.5 - 0.004, { l: 'wood', c: skin === 'bwood' ? [0xd29a5c, 0xc48b50, 0xdca868][n % 3] : [0xffffff, 0xeeeeee, 0xf8f8f8, 0xe6e6e6][n % 4], t, turn: true, b: 0.014 });
    for (const x of [0.12, 2, G - 0.12]) g.box(x - 0.09, -0.22, 0, x + 0.09, -0.07, G, { l: 'wood', c: OAK, b: 0.015 });
  } else if (skin === 'stone' || skin === 'bstone') {
    if (lod) return g.box(0, -0.2, 0, G, 0, G, { l: 'cobble', c: 0xe9e1d0, t });
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) g.box((a * G) / 3 + 0.008, -0.2, (b * G) / 3 + 0.008, ((a + 1) * G) / 3 - 0.008, -((a * 2 + b) % 3) * 0.006, ((b + 1) * G) / 3 - 0.008, { l: 'plaster', c: [0xffffff, 0xf0ece4, 0xe4ded2][(a + b * 2) % 3], t, b: 0.025 });
  } else if (skin === 'bmetal') {
    g.box(0.1, -0.12, 0.1, G - 0.1, -0.01, G - 0.1, { l: 'plate', c: COPPER, t, metal: 0.7 });
    const F: Paint = { l: 'plain', c: VERD, metal: 0.35, b: lod ? 0 : 0.02 };
    g.box(0, -0.2, 0, 0.14, 0, G, F).box(G - 0.14, -0.2, 0, G, 0, G, F).box(0.14, -0.2, 0, G - 0.14, 0, 0.14, F).box(0.14, -0.2, G - 0.14, G - 0.14, 0, G, F);
  } else {
    const L = (skin === 'plaster' || skin === 'brick' ? 'cobble' : skin) as LayerName;
    g.box(0, -0.18, 0, G, 0, G, { l: L, c: 0xffffff, t, metal: L === 'ribs' ? 0.3 : 0 });
  }
  return g;
}

const SL = Math.hypot(G, H), SA = Math.atan2(H, G);
function roof(g: Geo, skin: string, eave: boolean, lod: number, alt = -1): Geo {
  if (alt >= 0) {
    const th = skin === 'thatch', under: Paint = { l: 'planks', c: 0xb98a5c, turn: true }, e = eave ? 0.55 : 0;
    g.at(0, 0, 0, 0, -SA);
    kit(g, `rf_${th ? 'thatch' : skin === 'ribs' ? 'ribs' : skin === 'slate' ? 'slate' : 'tiles'}${eave ? '_eave' : ''}`, lod);
    if (!lod) { g.box(0, -0.1, -e, G, -0.02, SL, under); for (const x of [0.3, 1.45, 2.55, 3.7]) g.box(x - 0.06, -0.26, eave ? 0.5 : 0, x + 0.06, -0.1, SL - 0.1, { l: 'wood', c: OAK, b: 0.012 }); }
    if (eave && alt & ALT.snow) kit(g, 'rf_snow', lod);
    g.end();
    if (alt & ALT.ridge) { g.at(0, H + 0.08, G); kit(g, th ? 'ridge_thatch' : skin === 'slate' ? 'ridge_crest' : 'ridge_tiles', lod); g.end(); }
    return g;
  }
  const L = skin as LayerName, ext = eave ? 0.55 : 0, m = L === 'ribs' ? 0.25 : 0;
  const th = skin === 'thatch' ? 0.3 : 0.12;
  // slope frame: z runs up the slope, y out of it
  g.at(0, 0, 0, 0, -SA);
  if (skin === 'tiles' || skin === 'slate') {
    const n = lod ? 1 : 7, h = (SL + ext) / n;
    for (let q = 0; q < n; q++) {
      const z0 = -ext + q * h;
      if (lod) g.box(0, -0.06, z0, G, 0.08, z0 + h, { l: L, c: 0xffffff, t: 1 });
      else g.at(0, 0.02, z0, 0, 0.05).box(0, -0.06, 0, G, 0.075, h + 0.06, { l: L, c: q & 1 ? 0xffffff : 0xf0f0f0, t: 1, b: 0.02 }).end();
    }
  } else g.box(0, -0.06, -ext, G, th, SL + (skin === 'thatch' ? 0.1 : 0.02), { l: L, c: 0xffffff, t: 1, b: lod ? 0 : skin === 'thatch' ? 0.1 : 0.02, metal: m, turn: L === 'ribs' });
  if (L === 'ribs' && !lod) for (let x = 0; x <= 4; x++) g.box(Math.max(0, x - 0.04), th, -ext, Math.min(G, x + 0.04), th + 0.06, SL, { l: 'plain', c: 0xffffff, t: 1, metal: m, b: 0.012 });
  if (!lod) {
    g.box(0, -0.12, -ext, G, -0.06, SL, { l: 'planks', c: 0xb98a5c, turn: true });
    for (const x of [0.3, 1.45, 2.55, 3.7]) g.box(x - 0.06, -0.26, -ext * 0.85, x + 0.06, -0.12, SL - 0.1, { l: 'wood', c: OAK, b: 0.012 });
    if (eave) g.box(0, -0.2, -ext - 0.05, G, th + 0.02, -ext + 0.03, { l: 'wood', c: 0xf0e6d2, b: 0.015, turn: true });
  }
  g.end();
  // the ridge
  g.at(0, H + 0.06, G, 0, 0, -Math.PI / 2).cyl(0, 0, 0, skin === 'thatch' ? 0.3 : 0.14, skin === 'thatch' ? 0.3 : 0.14, G, lod ? 5 : 8, { l: skin === 'thatch' ? 'thatch' : 'plaster', c: 0xe6e6e6, t: 1 }).end();
  return g;
}
function stair(g: Geo, skin: string, lod: number): Geo {
  const n = 10, st = skin === 'stone', T: Paint = { l: st ? 'stone' : 'wood', c: 0xffffff, t: 1, b: lod ? 0 : 0.02, turn: true };
  if (lod) {
    g.at(0, 0, 0, 0, -SA).box(0.1, -0.15, 0, G - 0.1, 0.02, SL, { ...T, b: 0 }).end();
    return g;
  }
  for (let q = 0; q < n; q++) {
    const y = ((q + 1) / n) * H - H / n / 2 + 0.05, z = (q / n) * G;
    g.box(0.16, st ? y - 0.32 : y - 0.07, z - 0.03, G - 0.16, y, z + G / n + 0.02, T);
  }
  g.at(0, 0, 0, 0, -SA);
  for (const x of [0.05, G - 0.19]) g.box(x, -0.3, 0.05, x + 0.14, 0.12, SL - 0.05, { l: st ? 'stone' : 'wood', c: st ? 0xe6dfd0 : OAK2, b: 0.02 });
  g.end();
  return g;
}
function playerRamp(g: Geo, skin: string, lod: number): Geo {
  const W = skin === 'bwood', S = skin === 'bstone';
  g.at(0, 0, 0, 0, -SA);
  if (lod) g.box(0, -0.12, 0, G, 0, SL, { l: W ? 'planks' : S ? 'stone' : 'plate', c: W ? 0xd29a5c : S ? 0xe9e1d0 : COPPER, t: 1, turn: true, metal: W || S ? 0 : 0.7 });
  else {
    const n = W ? 11 : S ? 6 : 5, h = SL / n;
    for (let q = 0; q < n; q++)
      g.box(0.02, -0.11, q * h + 0.014, G - 0.02, -(q % 2) * 0.012, (q + 1) * h - 0.014, W ? { l: 'wood', c: [0xd29a5c, 0xc48b50, 0xdca868][q % 3], t: 1, turn: true, b: 0.02 } : S ? { l: 'plaster', c: [0xf1eadb, 0xe2d9c8][q % 2], t: 1, b: 0.03 } : { l: 'plate', c: COPPER, t: 1, metal: 0.75, b: 0.02 });
    for (const x of [0.08, G - 0.26]) g.box(x, -0.3, 0, x + 0.18, -0.1, SL, W ? { l: 'bark', c: 0x9a6a42, b: 0.03 } : S ? { l: 'plate', c: COPPER, metal: 0.6, b: 0.02 } : { l: 'plain', c: VERD, metal: 0.35, b: 0.02 });
    if (W) for (const x of [0.17, G - 0.17]) for (const z of [0.6, 2.5, 4.4]) g.box(x - 0.12, -0.33, z, x + 0.12, 0.015, z + 0.14, { l: 'thatch', c: ROPE, b: 0.02 });
  }
  g.end();
  return g;
}
function cone(g: Geo, skin: string, lod: number): Geo {
  const b = skin[0] === 'b', h = b ? H * 0.55 : H, e = b ? 0 : 0.4, y0 = b ? 0 : (-e / (G / 2)) * h;
  const p: Paint = b ? { l: skin === 'bwood' ? 'planks' : skin === 'bstone' ? 'stone' : 'plate', c: skin === 'bwood' ? 0xd29a5c : skin === 'bstone' ? 0xe9e1d0 : COPPER, t: 1, metal: skin === 'bmetal' ? 0.7 : 0 } : { l: skin as LayerName, c: 0xffffff, t: 1, metal: skin === 'ribs' ? 0.25 : 0 };
  const c = [G / 2, h, G / 2], q = [[-e, y0, -e], [G + e, y0, -e], [G + e, y0, G + e], [-e, y0, G + e]];
  const W = G + e * 2, S = Math.hypot(W / 2, h - y0);
  for (let n = 0; n < 4; n++) {
    const a = q[(n + 1) % 4], d = q[n];
    g.tri(a, d, c, p, [[0, 0], [W, 0], [W / 2, S]]);
    g.tri(d.map((v, i) => (i === 1 ? v - 0.1 : v)), a.map((v, i) => (i === 1 ? v - 0.1 : v)), [c[0], c[1] - 0.1, c[2]], { l: 'planks', c: 0xb98a5c }, [[0, 0], [W, 0], [W / 2, S]]);
    g.quad([d[0], d[1] - 0.1, d[2]], d, a, [a[0], a[1] - 0.1, a[2]], { l: 'wood', c: b ? OAK2 : 0xf0e6d2 });
  }
  if (!lod) {
    g.ball(G / 2, h + 0.1, G / 2, 0.16, 1, { l: 'plain', c: b ? ROPE : COPPER, metal: b ? 0 : 0.6 });
    if (!b) g.cyl(G / 2, h + 0.1, G / 2, 0.035, 0.02, 1.1, 5, { l: 'plain', c: COPPER, metal: 0.6 }).box(G / 2, h + 0.75, G / 2 - 0.015, G / 2 + 0.55, h + 1.05, G / 2 + 0.015, { l: 'cloth', c: 0xe8604a, sway: 0.5 });
  }
  return g;
}
void SAIL;
void PALE;
