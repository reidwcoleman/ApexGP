// Houses: house_a ranch, house_b cracker cottage, house_c two-storey Mediterranean, house_d mid-century modern.
// Each keeps the old footprint and lot (the front of the lot at z = lotZ, the house front at z = D/2).
const HM = () => ({
  wall: swM('plaster'), siding: swM('siding'), trim: swM('trim'), tile: swM('rooftile'), metal: swM('metalsheet', '#c4cacf'), roof: swM('roof'),
  door: swM('doorpaint'), shut: swM('woodshutter'), cmu: swM('cmu'), conc: swM('concrete'), pav: swM('pavers'), terr: swM('terracotta'),
  hedge: swM('hedge'), gutter: swM('gutter'), dark: swM('darkframe'), cond: swM('condenser'), coral: swM('coral'), stain: swM('stain'),
  wood: swM('wood'), brass: swM('brass'), lamp: swM('lightwarm'), red: swM('chair'), gdoor: { ...swM('garagedoor'), depth: 0.15 }, glass: swM('glass', '#1e2a30'), plaster2: swM('plaster2'),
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
function swGutters(mb, M, x0, z0, x1, z1, y, ov = 0.55) {
  for (const [a, b, c, d] of [[x0, z1, x1, z1 + 0.12], [x0, z0 - 0.12, x1, z0]]) mb.box(M.gutter.key, M.gutter.mat, [a, y - 0.14, b], [c, y, d], 'xXyzZb');
  // down the wall at the corners, with the bend back from the eaves
  for (const x of [x0 + ov + 0.1, x1 - ov - 0.1]) for (const s of [1, -1]) { const w = s > 0 ? z1 - ov + 0.06 : z0 + ov - 0.06, e = s > 0 ? z1 + 0.06 : z0 - 0.06; mb.box(M.gutter.key, M.gutter.mat, [x - 0.045, 0, w - 0.045], [x + 0.045, y - 0.32, w + 0.045], 'xXzZ'); mb.quad(M.gutter.key, M.gutter.mat, [x - 0.045, y - 0.32, w + 0.045 * s], [x + 0.045, y - 0.32, w + 0.045 * s], [x + 0.045, y - 0.12, e], [x - 0.045, y - 0.12, e], [0, -1, s]); }
}
function swCondenser(mb, M, x, z) { mb.box(M.cond.key, M.cond.mat, [x - 0.4, 0, z - 0.4], [x + 0.4, 0.8, z + 0.4]); mb.box(M.dark.key, M.dark.mat, [x - 0.3, 0.801, z - 0.3], [x + 0.3, 0.802, z + 0.3], 'y'); }

// ---- what makes a house a house up close (never in the far version)
/** a window's joinery: a surround proud of the wall, a frame and glazing bars set back in the reveal */
function swWin(mb, F, a, b, v0, v1, M, o = {}) {
  const t = o.t ?? 0.1, m = o.m ?? M.trim, fr = o.frame ?? M.gutter, cols = o.cols ?? 2, rows = o.rows ?? 2, w = 0.028, f0 = -0.15, f1 = -0.09;
  if (o.surround !== false) {
    swProud(mb, F, a - t, a, v0, v1, 0, 0.045, m); swProud(mb, F, b, b + t, v0, v1, 0, 0.045, m);
    swProud(mb, F, a - t - 0.03, b + t + 0.03, v1, v1 + t * 1.25, 0, 0.07, m);
    if (!o.floor) swProud(mb, F, a - t - 0.05, b + t + 0.05, v0 - 0.08, v0, 0, 0.12, m);
  }
  for (const [p, q, r, s2] of [[a, a + 0.055, v0, v1], [b - 0.055, b, v0, v1], [a, b, v0, v0 + 0.055], [a, b, v1 - 0.055, v1]]) swProud(mb, F, p, q, r, s2, f0, f1, fr);
  for (let i = 1; i < cols; i++) { const u = a + ((b - a) * i) / cols; swProud(mb, F, u - w, u + w, v0, v1, f0, f1, fr); }
  for (let j = 1; j < rows; j++) { const v = v0 + ((v1 - v0) * j) / rows; swProud(mb, F, a, b, v - w, v + w, f0, f1 - 0.01, fr); }
}
/** a panelled front door in its frame, with a knob, a step, a lamp beside it and a number */
function swEntry(mb, F, a, b, top, M, o = {}) {
  const d0 = -0.17, d1 = -0.13, w = b - a;
  for (const [p, q, r, s2] of [[a - 0.11, a, 0, top], [b, b + 0.11, 0, top], [a - 0.14, b + 0.14, top, top + 0.14]]) swProud(mb, F, p, q, r, s2, 0, 0.055, M.trim);
  for (const [v0, v1] of [[0.2, 0.95], [1.15, top - 0.2]]) for (const [p, q] of [[a + 0.12, a + w / 2 - 0.05], [a + w / 2 + 0.05, b - 0.12]]) swProud(mb, F, p, q, v0, v1, d0, d1, M.door);
  swProud(mb, F, b - 0.13, b - 0.07, 1.0, 1.08, d0, -0.08, M.brass);
  swProud(mb, F, a + 0.02, b - 0.02, 0, 0.1, d0, -0.145, M.brass);
  const lu = o.lamp ?? b + 0.4;
  swProud(mb, F, lu - 0.05, lu + 0.05, 1.72, 2.06, 0, 0.1, M.dark); swProud(mb, F, lu - 0.085, lu + 0.085, 1.78, 1.98, 0.04, 0.2, M.lamp);
  swProud(mb, F, lu - 0.16, lu + 0.16, 1.36, 1.52, 0, 0.02, M.dark);
}
/** ridge and hip tiles: a little tent along a line */
function swCap(mb, p, q, w, h, m) {
  const dx = q[0] - p[0], dz = q[2] - p[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, up = [0, h, 0];
  for (const s of [1, -1]) mb.quad(m.key, m.mat, [p[0], p[1] + up[1], p[2]], [q[0], q[1] + up[1], q[2]], [q[0] + nx * w * s, q[1] - 0.02, q[2] + nz * w * s], [p[0] + nx * w * s, p[1] - 0.02, p[2] + nz * w * s], [nx * s, 1.2, nz * s]);
}
function swHipCaps(mb, hx, hz, y, h, over, m) {
  const X = hx + over, Z = hz + over, r = Math.max(0, X - Z);
  swCap(mb, [-r, y + h, 0], [r, y + h, 0], 0.16, 0.09, m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) swCap(mb, [sx * X, y + 0.02, sz * Z], [sx * r, y + h, 0], 0.14, 0.08, m);
}
/** on the roof: vent pipes, a turbine, a dish, sometimes a chimney */
function swRoofBits(mb, M, at, o = {}) {
  for (const [x, z] of o.pipes ?? []) mb.box(M.cond.key, M.cond.mat, [x - 0.05, at(x, z) - 0.1, z - 0.05], [x + 0.05, at(x, z) + 0.45, z + 0.05]);
  if (o.turbine) { const [x, z] = o.turbine, y = at(x, z); mb.box(M.cond.key, M.cond.mat, [x - 0.1, y - 0.15, z - 0.1], [x + 0.1, y + 0.25, z + 0.1]); mb.box(M.cond.key, M.cond.mat, [x - 0.18, y + 0.25, z - 0.18], [x + 0.18, y + 0.52, z + 0.18]); }
  if (o.dish) { const [x, z] = o.dish, y = at(x, z); mb.box(M.dark.key, M.dark.mat, [x - 0.025, y - 0.1, z - 0.025], [x + 0.025, y + 0.55, z + 0.025]); mb.box(M.cond.key, M.cond.mat, [x - 0.27, y + 0.4, z + 0.03], [x + 0.27, y + 0.88, z + 0.07]); mb.box(M.dark.key, M.dark.mat, [x - 0.02, y + 0.5, z + 0.07], [x + 0.02, y + 0.54, z + 0.4]); }
  if (o.chimney) { const [x, z, top] = o.chimney; mb.box(M.coral.key, M.coral.mat, [x - 0.42, at(x, z) - 0.5, z - 0.35], [x + 0.42, top, z + 0.35]); mb.box(M.trim.key, M.trim.mat, [x - 0.5, top, z - 0.43], [x + 0.5, top + 0.12, z + 0.43]); mb.box(M.terr.key, M.terr.mat, [x - 0.14, top + 0.12, z - 0.14], [x + 0.14, top + 0.45, z + 0.14]); }
}
/** on a side wall: the meter and its conduit, a hose on its reel, a gable or crawl-space vent, a unit in a window */
function swWallBits(mb, F, M, o = {}) {
  if (o.meter !== undefined) { const u = o.meter; swProud(mb, F, u - 0.14, u + 0.14, 1.25, 1.75, 0, 0.14, M.cond); swProud(mb, F, u - 0.08, u + 0.08, 1.42, 1.6, 0.14, 0.2, M.dark); swProud(mb, F, u - 0.03, u + 0.03, 1.75, o.eave ?? 3.1, 0, 0.06, M.cond); }
  if (o.hose !== undefined) { const u = o.hose; swProud(mb, F, u - 0.2, u + 0.2, 0.5, 0.9, 0.03, 0.16, M.hedge); swProud(mb, F, u - 0.06, u + 0.06, 0.64, 0.76, 0.16, 0.2, M.brass); }
  if (o.ac !== undefined) { const [u, v] = o.ac; swProud(mb, F, u - 0.32, u + 0.32, v, v + 0.4, -0.1, 0.38, M.cond); for (let k = 0; k < 4; k++) swProud(mb, F, u - 0.27, u + 0.27, v + 0.06 + k * 0.08, v + 0.09 + k * 0.08, 0.38, 0.39, M.dark); }
}
/** lived in: a chair, a pot with something in it, a grill */
function swChairB(mb, M, x, z, y, c) { mb.box(c.key, c.mat, [x - 0.27, y + 0.36, z - 0.27], [x + 0.27, y + 0.42, z + 0.27]); mb.box(c.key, c.mat, [x - 0.27, y + 0.42, z - 0.3], [x + 0.27, y + 0.98, z - 0.24]); for (const a of [-0.25, 0.25]) { mb.box(c.key, c.mat, [x + a - 0.03, y, z - 0.25], [x + a + 0.03, y + 0.6, z - 0.2], 'xXzZ'); mb.box(c.key, c.mat, [x + a - 0.03, y, z + 0.2], [x + a + 0.03, y + 0.6, z + 0.25], 'xXzZ'); mb.box(c.key, c.mat, [x + a - 0.05, y + 0.6, z - 0.26], [x + a + 0.05, y + 0.64, z + 0.27]); } }
function swPot(mb, M, x, z, y, h = 0.5) { mb.box(M.terr.key, M.terr.mat, [x - 0.18, y, z - 0.18], [x + 0.18, y + 0.36, z + 0.18]); for (const [a, b, k] of [[0, 0, 1], [0.1, 0.08, 0.75], [-0.09, 0.05, 0.85], [0.02, -0.11, 0.7]]) mb.box(M.hedge.key, M.hedge.mat, [x + a - 0.13, y + 0.36, z + b - 0.13], [x + a + 0.13, y + 0.36 + h * k, z + b + 0.13]); }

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
    if (!lod) {
      swGutters(mb, M, -hx - 0.55, -hz - 0.55, hx + 0.55, hz + 0.55, H); swCondenser(mb, M, hx + 0.6, -hz + 1.6); swHedge(mb, M, -hx + 0.3, hz + 0.3, -hx + 2.7, hz + 1.1, 0.9);
      swWin(mb, Fs.front, 0.9, 2.5, 0.95, 2.4, M, { surround: false, cols: 2, rows: 3 });
      swWin(mb, Fs.front, 4.75, 5.1, 0.3, 2.2, M, { cols: 1, rows: 4, t: 0.06 });
      swEntry(mb, Fs.front, 3.55, 4.6, 2.3, M, { lamp: 3.1 });
      for (const [p, q, r, v] of [[W - 4.72, W - 4.6, 0, 2.35], [W - 1.0, W - 0.88, 0, 2.35], [W - 4.76, W - 0.84, 2.35, 2.52]]) swProud(mb, Fs.front, p, q, r, v, 0, 0.05, M.trim);
      for (let i = 0; i < 4; i++) swProud(mb, Fs.front, W - 4.45 + i * 0.87, W - 3.75 + i * 0.87, 1.85, 2.15, -0.16, -0.135, M.glass);
      for (const [k, F] of [['right', Fs.right], ['left', Fs.left]]) { swWin(mb, F, 1.4, 2.6, 0.95, 2.4, M, { surround: false }); swWin(mb, F, D - 3.2, D - 1.6, 0.95, 2.4, M, { cols: 3 }); swWallBits(mb, F, M, k === 'right' ? { meter: D / 2, hose: 0.8 } : { ac: [D - 2.4, 0.97] }); }
      for (const [a, b, c] of [[1.2, 2.6, 2], [W / 2 - 1.3, W / 2 + 1.3, 3], [W - 2.6, W - 1.2, 2]]) swWin(mb, Fs.back, a, b, 0.95, 2.4, M, { cols: c });
      swHipCaps(mb, hx, hz, H, D * 0.26, 0.55, M.tile);
      const at = (x, z) => H + D * 0.26 * Math.max(0, 1 - Math.max(Math.abs(z) / (hz + 0.55), (Math.abs(x) - 0.8) / (hz + 0.55)));
      swRoofBits(mb, M, at, { pipes: [[2.1, -1.6], [-2.6, -2.2]], turbine: [0.6, -1.1], dish: [-3.6, -1.2] });
      swPot(mb, M, -hx + 3.4, hz + 1.5, 0.22); swChairB(mb, M, -hx + 5.0, hz + 0.75, 0.22, M.red);
    }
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
    if (!lod) {
      swGutters(mb, M, X0, Z0, X1, Z1, zt, over); swCondenser(mb, M, hx + 0.6, -hz + 1.4);
      for (const [a, b] of [[0.8, 2.3], [W - 2.3, W - 0.8]]) swWin(mb, Fs.front, a, b, 0.85, 2.35, M, { surround: false, cols: 2, rows: 4, m: M.gutter });
      swEntry(mb, Fs.front, W / 2 - 0.55, W / 2 + 0.55, 2.25, M, { lamp: W / 2 + 0.95 });
      for (const [k, F] of [['right', Fs.right], ['left', Fs.left], ['back', Fs.back]]) { for (const [a, b] of [[1.2, 2.6], [F.L - 2.6, F.L - 1.2]]) swWin(mb, F, a, b, 0.85, 2.35, M, { rows: 4, m: M.gutter }); swWallBits(mb, F, M, k === 'right' ? { meter: D / 2, hose: 0.6, eave: 2.9 } : k === 'left' ? { ac: [1.9, 0.87] } : {}); }
      // corner boards, rafter tails under the eaves, a louvred vent in each gable
      for (const F of [Fs.front, Fs.right, Fs.left, Fs.back]) { swProud(mb, F, 0, 0.12, 0, H, 0, 0.03, M.gutter); swProud(mb, F, F.L - 0.12, F.L, 0, H, 0, 0.03, M.gutter); }
      for (let x = -hx - 0.2; x <= hx + 0.21; x += 0.8) for (const sz of [-1, 1]) mb.box(M.gutter.key, M.gutter.mat, [x - 0.035, zt - 0.14, sz > 0 ? hz : Z0 + 0.06], [x + 0.035, zt - 0.012, sz > 0 ? Z1 - 0.06 : -hz], 'xXyzZb');
      for (const s of [-1, 1]) { const x = s * hx; for (let k = 0; k < 5; k++) mb.box(M.gutter.key, M.gutter.mat, [Math.min(x, x + s * 0.06), zt + 0.75 + k * 0.13, -0.32], [Math.max(x, x + s * 0.06), zt + 0.83 + k * 0.13, 0.32]); }
      // the metal roof's seams stand up off it
      for (let x = X0 + 0.45; x < X1; x += 0.9) for (const s of [-1, 1]) { const z = s > 0 ? Z1 : Z0; mb.quad(M.metal.key, M.metal.mat, [x - 0.025, zt + 0.05, z], [x + 0.025, zt + 0.05, z], [x + 0.025, zt + rh + 0.05, 0], [x - 0.025, zt + rh + 0.05, 0], [0, 1, s]); for (const e of [-1, 1]) mb.quad(M.metal.key, M.metal.mat, [x + e * 0.025, zt, z], [x + e * 0.025, zt + 0.05, z], [x + e * 0.025, zt + rh + 0.05, 0], [x + e * 0.025, zt + rh, 0], [e, 0, 0]); }
      const at = (x, z) => zt + rh * (1 - Math.abs(z) / (hz + over));
      swRoofBits(mb, M, at, { pipes: [[2.6, -1.7]], turbine: [-1.2, -0.9], chimney: [-3.1, -1.5, zt + rh + 0.5] });
      swChairB(mb, M, -hx + 1.2, hz + 0.75, fl, M.gutter); swChairB(mb, M, -hx + 2.3, hz + 0.75, fl, M.gutter); swPot(mb, M, 0.9, hz + pd - 0.5, fl, 0.6); swPot(mb, M, hx - 0.5, hz + 0.45, fl, 0.8);
    }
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
    if (!lod) {
      swGutters(mb, M, -hx - 0.6, -hz - 0.6, hx + 0.6, hz + 0.6, H, 0.6); swCondenser(mb, M, -hx - 0.6, -hz + 1.6); swHedge(mb, M, -hx + 0.3, hz + 0.35, -hx + 2.8, hz + 1.0, 1.0);
      for (let i = 1; i < 3; i++) swProud(mb, Fs.front, 0.9 + i * 0.533 - 0.03, 0.9 + i * 0.533 + 0.03, 0.9, 2.95, 0.07, 0.1, M.gutter);
      for (const v of [1.5, 2.2]) swProud(mb, Fs.front, 0.9, 2.5, v - 0.025, v + 0.025, 0.07, 0.095, M.gutter);
      swEntry(mb, Fs.front, 3.6, 4.8, 2.35, M, { lamp: 5.3 });
      for (const [a, b] of [[0.9, 2.5], [W - 3.9, W - 1.3]]) swWin(mb, Fs.front, a, b, fh + 0.9, fh + 2.3, M, { surround: false, cols: b - a > 2 ? 4 : 2, rows: 2 });
      swWin(mb, Fs.front, 3.4, 5.0, fh, fh + 2.3, M, { floor: true, cols: 2, rows: 3 });
      for (const [p, q, r, v] of [[W - 4.54, W - 4.4, 0, 2.35], [W - 0.8, W - 0.66, 0, 2.35], [W - 4.58, W - 0.62, 2.35, 2.55]]) swProud(mb, Fs.front, p, q, r, v, 0, 0.06, M.coral);
      for (const [k, F] of [['right', Fs.right], ['left', Fs.left], ['back', Fs.back]]) {
        for (const [a, b] of k === 'back' ? [[1.2, 2.6], [W - 2.6, W - 1.2]] : [[1.4, 2.6], [D - 2.8, D - 1.6]]) for (const v of [0.9, fh + 0.9]) swWin(mb, F, a, b, v, v + 1.4, M, { rows: 3 });
        swWallBits(mb, F, M, k === 'right' ? { meter: D / 2, hose: 0.7, eave: 2.9 } : k === 'left' ? { ac: [2.0, fh + 0.92] } : {});
      }
      // rafter ends under the deep eaves, corner stones, caps along the hips
      for (let x = -hx - 0.3; x <= hx + 0.31; x += 0.75) for (const s of [-1, 1]) mb.box(M.stain.key, M.stain.mat, [x - 0.05, H - 0.16, s > 0 ? hz : -hz - 0.5], [x + 0.05, H - 0.02, s > 0 ? hz + 0.5 : -hz], 'xXyzZb');
      for (let z = -hz - 0.3; z <= hz + 0.31; z += 0.75) for (const s of [-1, 1]) mb.box(M.stain.key, M.stain.mat, [s > 0 ? hx : -hx - 0.5, H - 0.16, z - 0.05], [s > 0 ? hx + 0.5 : -hx, H - 0.02, z + 0.05], 'xXyzZb');
      for (const F of [Fs.front, Fs.right, Fs.left, Fs.back]) for (let k = 0; k < 11; k++) { const w = k % 2 ? 0.28 : 0.46; for (const [a, b] of [[0, w], [F.L - w, F.L]]) swProud(mb, F, a, b, 0.47 + k * 0.5, 0.93 + k * 0.5, 0, 0.03, M.trim); }
      swHipCaps(mb, hx, hz, H, D * 0.24, 0.6, M.tile);
      const at = (x, z) => H + D * 0.24 * Math.max(0, 1 - Math.max(Math.abs(z) / (hz + 0.6), (Math.abs(x) - 0.9) / (hz + 0.6)));
      swRoofBits(mb, M, at, { pipes: [[2.4, -1.5]], chimney: [-2.4, -1.4, H + D * 0.24 + 0.5], dish: [3.3, -0.9] });
      swPot(mb, M, -hx + 3.35, hz + 0.6, 0, 0.9); swPot(mb, M, -hx + 5.05, hz + 0.6, 0, 0.9); swPot(mb, M, -hx + 3.3, hz + 1.0, fh + 0.15, 0.4);
    }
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
    if (!lod) { swHedge(mb, M, -hx + 0.4, 11.3 - 1.3, -hx + 3.5, 11.3 - 0.7, 0.85); swCondenser(mb, M, -hx - 0.6, -hz + 1.4);
      for (let i = 0; i <= 4; i++) swProud(mb, Fs.front, 0.4 + i * 1.05 - (i === 4 ? 0.06 : 0), 0.4 + i * 1.05 + (i === 4 ? 0 : 0.06), 0, 2.75, -0.15, -0.07, M.dark);
      for (const v of [0, 0.75, 2.69]) swProud(mb, Fs.front, 0.4, 4.6, v, v + 0.06, -0.15, -0.08, M.dark);
      swEntry(mb, Fs.front, 5.4, 6.4, 2.75, M, { lamp: 5.0 });
      for (let i = 0; i < 14; i++) swProud(mb, Fs.front, 6.5 + i * 0.205, 6.58 + i * 0.205, 0.02, 2.14, 0.03, 0.06, M.stain);
      swWin(mb, Fs.right, 1.0, D - 1.0, 2.2, 2.8, M, { surround: false, cols: 5, rows: 1, frame: M.dark });
      swWin(mb, Fs.left, 1.0, 3.4, 0.9, 2.4, M, { cols: 2, rows: 1, frame: M.dark });
      swWin(mb, Fs.back, 0.8, W - 0.8, 0, 2.75, M, { surround: false, cols: 5, rows: 1, frame: M.dark });
      swWallBits(mb, Fs.left, M, { meter: D - 1.2, hose: D - 2.2 });
      // beams running out under the roof, a gravel stop round its edge, a skylight and the cooler on top
      for (let x = -hx; x <= hx + 0.01; x += W / 5) mb.box(M.stain.key, M.stain.mat, [x - 0.07, H - 0.2, -hz - over + 0.12], [x + 0.07, H, hz + over - 0.12], 'xXyzZb');
      mb.box(M.cond.key, M.cond.mat, [-hx - over - 0.03, H + 0.3, -hz - over - 0.03], [hx + over + 0.03, H + 0.41, hz + over + 0.03], 'xXyzZ');
      mb.box(M.cond.key, M.cond.mat, [1.4, H + 0.35, -2.4], [2.6, H + 1.15, -1.3]); for (let k = 0; k < 5; k++) mb.box(M.dark.key, M.dark.mat, [1.38, H + 0.5 + k * 0.12, -2.3], [2.62, H + 0.55 + k * 0.12, -1.4], 'xX');
      mb.box(M.gutter.key, M.gutter.mat, [-2.6, H + 0.35, -1.2], [-1.2, H + 0.6, 0.2]); mb.box(M.glass.key, M.glass.mat, [-2.5, H + 0.6, -1.1], [-1.3, H + 0.64, 0.1]);
      swChairB(mb, M, -hx + 1.3, hz + 0.75, 0, M.red); swChairB(mb, M, -hx + 2.5, hz + 0.75, 0, M.red); swPot(mb, M, -hx + 4.3, hz + 0.4, 0, 1.1); swPot(mb, M, 1.9, hz + 0.4, 0, 0.7);
    }
  }
  return [...mb.parts(), ...extra];
}
const LIST = [['house_a', (l) => house('ranch', l)], ['house_b', (l) => house('cracker', l)], ['house_c', (l) => house('med2', l)], ['house_d', (l) => house('mcm', l)]];
