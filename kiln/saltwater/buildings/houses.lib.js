// Houses: house_a ranch, house_b cracker cottage, house_c two-storey Mediterranean, house_d mid-century modern.
// Each keeps the old footprint and lot (the front of the lot at z = lotZ, the house front at z = D/2).
const HM = () => ({
  wall: swM('plaster'), siding: swM('siding'), trim: swM('trim'), tile: swM('rooftile'), metal: swM('metalsheet', '#c4cacf'), roof: swM('roof'),
  door: swM('doorpaint'), shut: swM('woodshutter'), cmu: swM('cmu'), conc: swM('concrete'), pav: swM('pavers'), terr: swM('terracotta'),
  hedge: swM('hedge'), gutter: swM('gutter'), dark: swM('darkframe'), cond: swM('condenser'), coral: swM('coral'), stain: swM('stain'),
  wood: swM('wood'), gdoor: { ...swM('garagedoor'), depth: 0.15 }, glass: swM('glass', '#1e2a30'), plaster2: swM('plaster2'),
});
function swShutters(mb, F, a, b, v0, v1, M) { swProud(mb, F, a - 0.55, a - 0.05, v0, v1, 0, 0.05, M.shut); swProud(mb, F, b + 0.05, b + 0.55, v0, v1, 0, 0.05, M.shut); }
function swYard(mb, M, o) {
  const { hx, hz, lotX0, lotX1, lotZ, drive, path, wall = true, gap } = o;
  if (drive) mb.box(M.conc.key, M.conc.mat, [drive[0], 0, hz], [drive[1], 0.03, lotZ - 0.3], 'y');
  if (path) mb.box(M.pav.key, M.pav.mat, [path[0], 0, hz], [path[1], 0.035, lotZ - 0.4], 'y');
  if (wall) {
    const z = lotZ - 0.35, x1 = drive ? drive[0] - 0.25 : lotX1 - 0.3, segs = gap ? [[lotX0 + 0.3, gap[0]], [gap[1], x1]] : [[lotX0 + 0.3, x1]];
    for (const [a, b] of segs) if (b - a > 0.2) {
      mb.box(M.cmu.key, M.cmu.mat, [a, 0, z - 0.12], [b, 0.8, z + 0.12]);
      mb.box(M.trim.key, M.trim.mat, [a - 0.04, 0.8, z - 0.16], [b + 0.04, 0.88, z + 0.16]);
      for (const x of [a, b]) mb.box(M.cmu.key, M.cmu.mat, [x - 0.22, 0, z - 0.22], [x + 0.22, 1.1, z + 0.22]), mb.box(M.trim.key, M.trim.mat, [x - 0.26, 1.1, z - 0.26], [x + 0.26, 1.18, z + 0.26]);
    }
  }
  // mailbox on a post by the drive
  if (drive) { mb.box(M.wood.key, M.wood.mat, [drive[0] - 0.55, 0, lotZ - 0.8], [drive[0] - 0.47, 1.0, lotZ - 0.72], 'xXzZ'); mb.box(M.dark.key, M.dark.mat, [drive[0] - 0.62, 1.0, lotZ - 0.98], [drive[0] - 0.4, 1.22, lotZ - 0.52]); }
}
function swHedge(mb, M, x0, z0, x1, z1, h) { mb.box(M.hedge.key, M.hedge.mat, [x0, 0, z0], [x1, h, z1]); }
function swGutters(mb, M, x0, z0, x1, z1, y) {
  for (const [a, b, c, d] of [[x0, z1, x1, z1 + 0.12], [x0, z0 - 0.12, x1, z0]]) mb.box(M.gutter.key, M.gutter.mat, [a, y - 0.14, b], [c, y, d], 'xXyzZb');
  for (const [x, z] of [[x0 + 0.1, z1 + 0.06], [x1 - 0.1, z1 + 0.06]]) mb.box(M.gutter.key, M.gutter.mat, [x - 0.05, 0, z - 0.05], [x + 0.05, y - 0.1, z + 0.05], 'xXzZ');
}
function swCondenser(mb, M, x, z) { mb.box(M.cond.key, M.cond.mat, [x - 0.4, 0, z - 0.4], [x + 0.4, 0.8, z + 0.4]); mb.box(M.dark.key, M.dark.mat, [x - 0.3, 0.801, z - 0.3], [x + 0.3, 0.802, z + 0.3], 'y'); }

function house(kind, lod) {
  const M = HM(), mb = new SwMB(), extra = [];
  const o = { depth: 0.18, sill: lod ? null : M.trim, door: M.door, flat: lod, glass: M.glass };
  if (kind === 'ranch') {
    const W = 11.2, D = 9.6, H = 3.2, hx = W / 2, hz = D / 2, Fs = swRectFaces(-hx, -hz, hx, hz);
    const gl = (F) => swGlassFor(F, 1.6, 0.9, 0, 3.2, '#1e2a30');
    swFacade(mb, Fs.front, H, M.wall, [{ v0: 0, v1: 2.4, open: [[0.9, 2.5, undefined, 0.95, 2.4], [3.55, 4.6, 'door', 0, 2.3], [4.75, 5.1, undefined, 0.3, 2.2], [W - 4.6, W - 1.0, M.gdoor, 0, 2.35]] }], { ...o, glass: gl(Fs.front) });
    // the window sits higher than the door band: re-cut it as its own band is simpler as a proud frame
    for (const [k, F] of [['right', Fs.right], ['left', Fs.left], ['back', Fs.back]]) {
      const open = k === 'back' ? [[1.2, 2.6], [W / 2 - 1.3, W / 2 + 1.3], [W - 2.6, W - 1.2]] : [[1.4, 2.6], [D - 3.2, D - 1.6]];
      swFacade(mb, F, H, M.wall, [{ v0: 0.95, v1: 2.4, open }], { ...o, glass: gl(F) });
      if (!lod && k !== 'back') swShutters(mb, F, 1.4, 2.6, 0.95, 2.4, M);
    }
    if (!lod) swShutters(mb, Fs.front, 0.9, 2.5, 0.95, 2.4, M);
    mb.box(M.trim.key, M.trim.mat, [-hx - 0.04, 0, -hz - 0.04], [hx + 0.04, 0.35, hz + 0.04], 'xXzZ');
    // entry porch on two columns under a little hip roof
    mb.box(M.terr.key, M.terr.mat, [-hx + 2.9, 0, hz], [-hx + 5.6, 0.22, hz + 2.1]);
    for (const x of [-hx + 3.05, -hx + 5.45]) mb.box(M.trim.key, M.trim.mat, [x - 0.12, 0.22, hz + 1.83], [x + 0.12, 2.85, hz + 2.07], 'xXzZ');
    swHip(mb, -hx + 2.9, hz - 0.2, -hx + 5.6, hz + 1.95, 2.85, 0.8, 0.25, M.tile, M.trim);
    swHip(mb, -hx, -hz, hx, hz, H, D * 0.26, 0.55, M.tile, M.trim);
    if (!lod) { swGutters(mb, M, -hx - 0.55, -hz - 0.55, hx + 0.55, hz + 0.55, H); swCondenser(mb, M, hx + 0.6, -hz + 1.6); swHedge(mb, M, -hx + 0.3, hz + 0.3, -hx + 2.7, hz + 1.1, 0.9); }
    swYard(mb, M, { hx, hz, lotX0: -6.6, lotX1: 6.6, lotZ: 12.0, drive: [W / 2 - 4.7, W / 2 - 0.9], path: [-hx + 3.6, -hx + 4.8], gap: [-hx + 3.5, -hx + 4.9] });
  } else if (kind === 'cracker') {
    const W = 10, D = 8.6, H = 3.0, fl = 0.6, hx = W / 2, hz = D / 2, Fs = swRectFaces(-hx, -hz, hx, hz, fl), pd = 2.2;
    const gl = (F) => swGlassFor(F, 1.5, 0.8, fl, 3.0, '#1e2a30');
    swFacade(mb, Fs.front, H, M.siding, [{ v0: 0, v1: 2.35, open: [[0.8, 2.3, undefined, 0.85], [W / 2 - 0.55, W / 2 + 0.55, 'door', 0, 2.25], [W - 2.3, W - 0.8, undefined, 0.85]] }], { ...o, glass: gl(Fs.front) });
    for (const F of [Fs.right, Fs.left, Fs.back]) swFacade(mb, F, H, M.siding, [{ v0: 0.85, v1: 2.35, open: [[1.2, 2.6], [F.L - 2.6, F.L - 1.2]] }], { ...o, glass: gl(F) });
    if (!lod) for (const [a, b] of [[0.8, 2.3], [W - 2.3, W - 0.8]]) swShutters(mb, Fs.front, a, b, 0.85, 2.35, M);
    mb.box(M.cmu.key, M.cmu.mat, [-hx, 0, -hz], [hx, fl, hz], 'xXzZ');
    // the porch: a deck on block piers, posts, a railing, steps and a shed roof
    mb.box(M.cmu.key, M.cmu.mat, [-hx - 0.2, 0, hz], [hx + 0.2, fl - 0.06, hz + pd], 'xXzZ');
    mb.box(M.wood.key, M.wood.mat, [-hx - 0.25, fl - 0.06, hz], [hx + 0.25, fl, hz + pd + 0.05]);
    for (let k = 0; k < 3; k++) mb.box(M.wood.key, M.wood.mat, [-0.7, 0, hz + pd + 0.35 * k], [0.7, fl - 0.2 * (k + 1), hz + pd + 0.35 * (k + 1)]);
    for (const x of [-hx, -hx / 2 - 0.5, -0.95, 0.95, hx / 2 + 0.5, hx]) mb.box(M.gutter.key, M.gutter.mat, [x - 0.09, fl, hz + pd - 0.23], [x + 0.09, fl + 2.3, hz + pd - 0.05], 'xXzZ');
    const FP = swFace([-hx, hz + pd - 0.14], [hx, hz + pd - 0.14], fl);
    if (!lod) { swRailF(mb, FP, 0, hx - 0.95, 0.06, 0, M.gutter, { h: 0.85, step: 1.2, bars: 0.14 }); swRailF(mb, FP, hx + 0.95, W, 0.06, 0, M.gutter, { h: 0.85, step: 1.2, bars: 0.14 }); }
    const zr = fl + 2.6;
    mb.quad(M.metal.key, M.metal.mat, [-hx - 0.3, zr - 0.25, hz + pd + 0.3], [hx + 0.3, zr - 0.25, hz + pd + 0.3], [hx + 0.3, zr + 0.45, hz], [-hx - 0.3, zr + 0.45, hz], [0, 1, 0.3]);
    mb.quad(M.gutter.key, M.gutter.mat, [-hx - 0.3, zr - 0.27, hz + pd + 0.3], [hx + 0.3, zr - 0.27, hz + pd + 0.3], [hx + 0.3, zr + 0.43, hz], [-hx - 0.3, zr + 0.43, hz], [0, -1, 0]);
    // the main gable roof (standing seam), siding gable ends with a vent
    const over = 0.45, rh = 2.4, X0 = -hx - over, X1 = hx + over, Z0 = -hz - over, Z1 = hz + over, zt = fl + H;
    mb.quad(M.metal.key, M.metal.mat, [X0, zt, Z1], [X1, zt, Z1], [X1, zt + rh, 0], [X0, zt + rh, 0], [0, 1, 1]);
    mb.quad(M.metal.key, M.metal.mat, [X1, zt, Z0], [X0, zt, Z0], [X0, zt + rh, 0], [X1, zt + rh, 0], [0, 1, -1]);
    mb.quad(M.gutter.key, M.gutter.mat, [X0, zt - 0.01, Z0], [X1, zt - 0.01, Z0], [X1, zt - 0.01, Z1], [X0, zt - 0.01, Z1], [0, -1, 0]);
    for (const [x, s] of [[-hx, -1], [hx, 1]]) mb.tri(M.siding.key, M.siding.mat, [x, zt, -hz], [x, zt, hz], [x, zt + rh * (hz / (hz + over)), 0], [s, 0, 0]);
    mb.box(M.metal.key, M.metal.mat, [X0, zt + rh - 0.02, -0.1], [X1, zt + rh + 0.1, 0.1], 'xXyzZ');
    if (!lod) { swGutters(mb, M, X0, Z0, X1, Z1, zt); swCondenser(mb, M, hx + 0.6, -hz + 1.4); }
    // a picket fence along the front of the lot
    const z = 11.3 - 0.35;
    for (const [a, b] of [[-6.1 + 0.3, -0.8], [0.8, 6.1 - 0.3]]) {
      for (const y of [0.25, 0.75]) mb.box(M.gutter.key, M.gutter.mat, [a, y, z], [b, y + 0.07, z + 0.04]);
      if (!lod) for (let x = a; x < b; x += 0.14) mb.box(M.gutter.key, M.gutter.mat, [x - 0.035, 0, z - 0.02], [x + 0.035, 0.95, z + 0.02], 'xXyZ');
    }
    mb.box(M.pav.key, M.pav.mat, [-0.6, 0, hz + pd + 1.05], [0.6, 0.035, 11.3 - 0.4], 'y');
    if (!lod) swHedge(mb, M, -hx + 0.2, hz + pd + 0.4, -1.0, hz + pd + 1.0, 0.7);
  } else if (kind === 'med2') {
    const W = 10.6, D = 8.8, fh = 3.1, H = fh * 2, hx = W / 2, hz = D / 2, Fs = swRectFaces(-hx, -hz, hx, hz);
    const gl = (F, u0) => swGlassFor(F, 1.6, u0, 0, fh, '#1e2a30');
    swFacade(mb, Fs.front, H, M.wall, [
      { v0: 0, v1: 2.35, open: [[3.6, 4.8, 'door'], [W - 4.4, W - 0.8, M.gdoor]] },
      { v0: fh + 0.0, v1: fh + 2.3, open: [[0.9, 2.5, undefined, fh + 0.9], [3.4, 5.0], [W - 3.9, W - 1.3, undefined, fh + 0.9]], noSill: true },
    ], { ...o, glass: gl(Fs.front, 0.9) });
    // the arched ground-floor window at the left, as a proud frame with the glass in a reveal
    swProud(mb, Fs.front, 0.8, 2.6, 0.8, 3.05, 0, 0.06, M.trim);
    swProud(mb, Fs.front, 0.9, 2.5, 0.9, 2.95, 0.06, 0.07, M.glass);
    for (const [k, F] of [['right', Fs.right], ['left', Fs.left], ['back', Fs.back]]) {
      const open = (z) => (k === 'back' ? [[1.2, 2.6], [W - 2.6, W - 1.2]] : [[1.4, 2.6], [D - 2.8, D - 1.6]]);
      swFacade(mb, F, H, M.wall, [{ v0: 0.9, v1: 2.3, open: open(0) }, { v0: fh + 0.9, v1: fh + 2.3, open: open(1) }], { ...o, glass: gl(F, 1.4) });
      swSlab(mb, F, -0.1, F.L + 0.1, fh - 0.12, 0.22, 0.1, M.trim);
    }
    swSlab(mb, Fs.front, -0.1, W + 0.1, fh - 0.12, 0.22, 0.1, M.trim);
    if (!lod) for (const [a, b] of [[0.9, 2.5], [W - 3.9, W - 1.3]]) swShutters(mb, Fs.front, a, b, fh, fh + 2.3, M);
    mb.box(M.coral.key, M.coral.mat, [-hx - 0.05, 0, -hz - 0.05], [hx + 0.05, 0.45, hz + 0.05], 'xXzZ');
    // the balcony over the entry on two columns, with turned balusters (thin posts)
    swSlab(mb, Fs.front, 3.0, 5.4, fh - 0.05, 0.2, 1.3, M.trim);
    if (!lod) swRailF(mb, Fs.front, 3.05, 5.35, fh + 0.15, 1.2, M.trim, { h: 0.85, step: 2.3, bars: 0.18, w: 0.08 });
    for (const x of [-hx + 3.05, -hx + 5.35]) mb.box(M.trim.key, M.trim.mat, [x - 0.12, 0, hz + 1.08], [x + 0.12, fh - 0.05, hz + 1.32], 'xXzZ');
    swHip(mb, -hx, -hz, hx, hz, H, D * 0.24, 0.6, M.tile, M.trim);
    if (!lod) { swGutters(mb, M, -hx - 0.6, -hz - 0.6, hx + 0.6, hz + 0.6, H); swCondenser(mb, M, -hx - 0.6, -hz + 1.6); swHedge(mb, M, -hx + 0.3, hz + 0.35, -hx + 2.8, hz + 1.0, 1.0); }
    swYard(mb, M, { hx, hz, lotX0: -6.6, lotX1: 6.6, lotZ: 12.0, drive: [W / 2 - 4.5, W / 2 - 0.7], path: [-hx + 3.6, -hx + 4.8], gap: [-hx + 3.5, -hx + 4.9] });
  } else {
    // mid-century modern: a flat roof floating over glass walls, a breeze-block screen, a carport
    const W = 9.4, D = 7.8, H = 3.1, hx = W / 2, hz = D / 2, Fs = swRectFaces(-hx, -hz, hx, hz);
    const gl = (F, u0, p) => swGlassFor(F, p, u0, 0, H, '#1a252b');
    swFacade(mb, Fs.front, H, M.wall, [{ v0: 0, v1: 2.75, open: [[0.4, 4.6], [5.4, 6.4, 'door']] }], { ...o, sill: null, glass: gl(Fs.front, 0.4, 1.05) });
    swProud(mb, Fs.front, 6.45, W - 0.05, 0, 2.15, 0, 0.03, M.stain);
    swFacade(mb, Fs.right, H, M.wall, [{ v0: 2.2, v1: 2.8, open: [[1.0, D - 1.0]] }], { ...o, sill: null, glass: gl(Fs.right, 1.0, 1.15) });
    swFacade(mb, Fs.left, H, M.wall, [{ v0: 0.9, v1: 2.4, open: [[1.0, 3.4]] }], { ...o, glass: gl(Fs.left, 1.0, 1.2) });
    swFacade(mb, Fs.back, H, M.wall, [{ v0: 0, v1: 2.75, open: [[0.8, W - 0.8]] }], { ...o, sill: null, glass: gl(Fs.back, 0.8, 1.56) });
    const over = 1.1;
    mb.box(M.gutter.key, M.gutter.mat, [-hx - over, H, -hz - over], [hx + over, H + 0.35, hz + over], 'xXyzZb');
    // the breeze-block screen in front of the living room: a lattice of thin slats
    {
      const x0 = -hx + 0.3, x1 = -hx + 3.9, z = hz + 1.6;
      mb.box(M.plaster2.key, M.plaster2.mat, [x0 - 0.05, 0, z - 0.15], [x1 + 0.05, 0.3, z + 0.15]);
      const cols = lod ? 3 : 9, rows = lod ? 2 : 6;
      for (let i = 0; i <= cols; i++) { const x = x0 + ((x1 - x0) * i) / cols; mb.box(M.plaster2.key, M.plaster2.mat, [x - 0.035, 0.3, z - 0.1], [x + 0.035, 2.7, z + 0.1], 'xXzZ'); }
      for (let j = 0; j <= rows; j++) { const y = 0.3 + (2.4 * j) / rows; mb.box(M.plaster2.key, M.plaster2.mat, [x0, y - 0.035, z - 0.1], [x1, y + 0.035, z + 0.1]); }
    }
    // carport: a thin slab on two posts
    const cx0 = hx - 4.3, cx1 = 6.1 - 0.15, cz1 = 11.3 - 0.6;
    mb.box(M.gutter.key, M.gutter.mat, [cx0, 2.6, hz + over], [cx1, 2.8, cz1], 'xXyzZb');
    for (const x of [cx0 + 0.15, cx1 - 0.15]) mb.box(M.dark.key, M.dark.mat, [x - 0.06, 0, cz1 - 0.21], [x + 0.06, 2.6, cz1 - 0.09], 'xXzZ');
    mb.box(M.conc.key, M.conc.mat, [cx0 + 0.2, 0, hz], [cx1 - 0.2, 0.03, 11.3 - 0.3], 'y');
    mb.box(M.terr.key, M.terr.mat, [-hx + 4.1, 0, hz], [-hx + 5.2, 0.035, 11.3 - 0.4], 'y');
    mb.box(M.cmu.key, M.cmu.mat, [-hx + 0.3, 0, 11.3 - 1.4], [-hx + 3.6, 0.45, 11.3 - 0.6]);
    if (!lod) { swHedge(mb, M, -hx + 0.4, 11.3 - 1.3, -hx + 3.5, 11.3 - 0.7, 0.85); swCondenser(mb, M, -hx - 0.6, -hz + 1.4); }
  }
  return [...mb.parts(), ...extra];
}
const LIST = [['house_a', (l) => house('ranch', l)], ['house_b', (l) => house('cracker', l)], ['house_c', (l) => house('med2', l)], ['house_d', (l) => house('mcm', l)]];
