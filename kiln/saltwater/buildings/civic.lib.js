// Civic and commercial: gas_a, ware_a, garage_a, terminal_a, ctower_a (game frame: front +z).
const CM = () => ({
  wall: swM('plaster'), trim: swM('trim'), roof: swM('roof'), conc: swM('concrete'), clad: swM('cladding'), metal: swM('metal'),
  corr: swM('corrugated', '#c9ccc8'), shutter: swM('shutter'), dark: swM('darkframe'), door: swM('doorpaint'), sign: swM('sign'),
  glass: swM('glass', '#22323a'), span: swM('spandrel'), cond: swM('condenser'), black: swM('black'), yellow: swM('yellow'),
  red: swM('accent', '#e5483a'), white: swM('trim', '#f1f1ee'), tyre: swM('rubber'), jw: swM('jetwin2'),
});

function gasStation(lod) {
  const M = CM(), mb = new SwMB(), extra = [];
  // forecourt slab, three pump islands under a canopy on six columns, the store behind, a price sign
  mb.box(M.conc.key, M.conc.mat, [-13, 0, -6], [13.9, 0.04, 12.4], 'y');
  for (const x of [-7, 0, 7]) {
    mb.box(M.conc.key, M.conc.mat, [x - 0.95, 0, 0.2], [x + 0.95, 0.2, 7.8]);
    for (const z of [2.3, 5.7]) {
      mb.box(M.white.key, M.white.mat, [x - 0.4, 0.2, z - 0.28], [x + 0.4, 1.9, z + 0.28]);
      mb.box(M.red.key, M.red.mat, [x - 0.41, 1.45, z - 0.29], [x + 0.41, 1.9, z + 0.29], 'xXyzZ');
      if (!lod) for (const s of [-1, 1]) mb.box(M.black.key, M.black.mat, [x - 0.25, 0.9, z + s * 0.29], [x + 0.25, 1.25, z + s * 0.3], s > 0 ? 'Z' : 'z');
    }
    for (const z of [1.4, 6.6]) mb.box(M.white.key, M.white.mat, [x - 0.3, 0.2, z - 0.3], [x + 0.3, 5.4, z + 0.3], 'xXzZ');
  }
  mb.box(M.white.key, M.white.mat, [-10.5, 5.4, -0.8], [10.5, 6.2, 8.8], 'xXyzZb');
  for (const [a, b, c, d] of [[-10.55, 5.35, 8.8, 8.85], [-10.55, 5.35, -0.85, -0.8]]) mb.box(M.red.key, M.red.mat, [a, b, c], [-a, 6.25, d], c > 0 ? 'Z' : 'z');
  for (const x of [-10.55, 10.5]) mb.box(M.red.key, M.red.mat, [x, 5.35, -0.85], [x + 0.05, 6.25, 8.85], x < 0 ? 'x' : 'X');
  if (!lod) {
    extra.push(swSignText('SUNFUEL', 0, 5.5, 8.9, 0.6, { key: 'neon' }));
    // canopy downlights
    for (const x of [-7, 0, 7]) for (const z of [1, 4, 7]) mb.box(M.conc.key, swM('lightwarm').mat, [x - 0.5, 5.38, z - 0.3], [x + 0.5, 5.4, z + 0.3], 'b');
  }
  // the store: glass front with a door, a fascia sign, an ice chest
  {
    const Fs = swRectFaces(-9, -16, 9, -6), o = { depth: 0.25, door: M.door, flat: lod };
    swFacade(mb, Fs.front, 6.1, M.wall, [{ v0: 0.4, v1: 3.2, open: [[1, 7.6, 'shop'], [8.2, 9.8, 'door'], [10.4, 17, 'shop']] }], { ...o, shopDepth: 0.3, glass: swGlassFor(Fs.front, 6.6, 1, 0, 6.1, '#2a3a40') });
    for (const F of [Fs.right, Fs.back, Fs.left]) swFacade(mb, F, 6.1, M.wall, [{ v0: 0, v1: 2.2, open: F === Fs.back ? [[F.L / 2 - 0.5, F.L / 2 + 0.5, 'door']] : [] }], o);
    swProud(mb, Fs.front, -0.2, 18.2, 3.6, 5.2, 0, 0.3, M.red);
    swRoof(mb, swRectPts(-9, -16, 9, -6), 6.1, 0.0, M.roof, M.trim);
    if (!lod) { extra.push(swSignText('MART', 0, 4.0, -5.65, 0.9, { key: 'neon2' })); mb.box(M.white.key, M.white.mat, [-8.6, 0, -5.9], [-6.6, 1.1, -5.1]); swRoofPlant(mb, rand(13), -6, -14, 6, -8, 6.1, M, 3); }
  }
  // the price sign on a pole at the corner of the lot
  mb.box(M.metal.key, M.metal.mat, [12.6, 0, 11.1], [12.9, 4.4, 11.4], 'xXzZ');
  mb.box(M.red.key, M.red.mat, [11.4, 4.4, 11.0], [14.1, 7.4, 11.5]);
  if (!lod) for (const s of [1, -1]) { extra.push(swSignText('SUNFUEL', 12.75, 6.7, 11.25 + s * 0.27, 0.42, { key: 'neon2', ry: s > 0 ? 0 : 180 })); for (let i = 0; i < 2; i++) extra.push(swSignText(['3.49', '3.89'][i], 12.75, 5.6 - i * 0.7, 11.25 + s * 0.27, 0.45, { key: 'neon', ry: s > 0 ? 0 : 180 })); }
  return [...mb.parts(), ...extra];
}

function warehouse(lod) {
  const M = CM(), mb = new SwMB(), extra = [], W = 36, D = 24, hx = W / 2, hz = D / 2, H = 9.0, ridge = 11.0;
  const Fs = swRectFaces(-hx, -hz, hx, hz), o = { depth: 0.2, door: M.door, flat: lod };
  // corrugated walls on a concrete base, roll-up doors at the dock, a strip of high windows
  const ro = { ...M.shutter, depth: 0.25 };
  swFacade(mb, Fs.front, H, M.corr, [{ v0: 1.2, v1: 5.6, open: [-12, -4, 4, 12].map((c) => [hx + c - 2, hx + c + 2, ro]) }, { v0: 7.0, v1: 7.9, open: Array.from({ length: 8 }, (_, i) => [2 + i * 4.3, 4.6 + i * 4.3]) }], { ...o, glass: swGlassFor(Fs.front, 4.3, 2, 0, 9, '#2a3438') });
  for (const F of [Fs.right, Fs.back, Fs.left]) swFacade(mb, F, H, M.corr, [{ v0: 7.0, v1: 7.9, open: Array.from({ length: Math.floor(F.L / 5) }, (_, i) => [1.5 + i * 5, 3.9 + i * 5]) }, ...(F === Fs.right ? [{ v0: 0, v1: 2.3, open: [[3, 4.1, 'door']] }] : [])], { ...o, glass: swGlassFor(F, 5, 1.5, 0, 9, '#2a3438') });
  mb.box(M.conc.key, M.conc.mat, [-hx - 0.05, 0, -hz - 0.05], [hx + 0.05, 1.2, hz + 0.05], 'xXzZ');
  // low-pitched gable roof with gable infill
  const ov = 0.5;
  mb.quad(M.metal.key, M.metal.mat, [-hx - ov, H, hz + ov], [hx + ov, H, hz + ov], [hx + ov, ridge, 0], [-hx - ov, ridge, 0], [0, 1, 1]);
  mb.quad(M.metal.key, M.metal.mat, [hx + ov, H, -hz - ov], [-hx - ov, H, -hz - ov], [-hx - ov, ridge, 0], [hx + ov, ridge, 0], [0, 1, -1]);
  mb.quad(M.trim.key, M.trim.mat, [-hx - ov, H - 0.02, -hz - ov], [hx + ov, H - 0.02, -hz - ov], [hx + ov, H - 0.02, hz + ov], [-hx - ov, H - 0.02, hz + ov], [0, -1, 0]);
  for (const s of [-1, 1]) mb.tri(M.corr.key, M.corr.mat, [s * hx, H, -hz], [s * hx, H, hz], [s * hx, ridge - (ridge - H) * (ov / (hz + ov)), 0], [s, 0, 0]);
  // the loading dock along the front, with bumpers and a canopy over the doors
  mb.box(M.conc.key, M.conc.mat, [-hx + 1, 0, hz], [hx - 1, 1.2, hz + 3]);
  if (!lod) for (const c of [-12, -4, 4, 12]) for (const s of [-1, 1]) mb.box(M.black.key, M.black.mat, [c + s * 1.7 - 0.15, 0.4, hz + 3], [c + s * 1.7 + 0.15, 1.1, hz + 3.15]);
  swSlab(mb, Fs.front, 0.5, W - 0.5, 6.0, 0.2, 2.8, M.metal);
  if (!lod) extra.push(swSignText('HARBOR COLD STORAGE', 0, 8.0, hz + 0.08, 0.75, { key: 'sign', depth: 0.08 }));
  if (!lod) swRoofPlant(mb, rand(19), -12, -8, 12, 8, ridge - 0.3, M, 0);
  return [...mb.parts(), ...extra];
}

function parkingGarage(lod) {
  const M = CM(), mb = new SwMB(), extra = [], W = 40, D = 30, hx = W / 2, hz = D / 2, levels = 5, fh = 3.3;
  // open decks: slab top, underside, a deep edge beam (parapet), columns on a grid inside
  for (let l = 0; l <= levels; l++) {
    const y = l * fh;
    if (l > 0) {
      mb.box(M.conc.key, M.conc.mat, [-hx, y - 0.3, -hz], [hx, y, hz], 'yb');
      // the edge beam: an upstand 1.05 m tall, outer face proud, inner face, top
      for (const [F, inw] of Object.entries(swRectFaces(-hx, -hz, hx, hz)).map(([k, F]) => [F, k])) {
        mb.quad(M.conc.key, M.conc.mat, swAt(F, 0, y - 0.35), swAt(F, F.L, y - 0.35), swAt(F, F.L, y + 1.05), swAt(F, 0, y + 1.05), F.N);
        mb.quad(M.conc.key, M.conc.mat, swAt(F, 0, y, -0.25), swAt(F, F.L, y, -0.25), swAt(F, F.L, y + 1.05, -0.25), swAt(F, 0, y + 1.05, -0.25), F.N.map((x) => -x));
        mb.quad(M.trim.key, M.trim.mat, swAt(F, 0, y + 1.05), swAt(F, F.L, y + 1.05), swAt(F, F.L, y + 1.05, -0.25), swAt(F, 0, y + 1.05, -0.25), [0, 1, 0]);
        mb.quad(M.conc.key, M.conc.mat, swAt(F, 0, y - 0.35), swAt(F, F.L, y - 0.35), swAt(F, F.L, y - 0.35, -0.25), swAt(F, 0, y - 0.35, -0.25), [0, -1, 0]);
      }
    } else mb.box(M.conc.key, M.conc.mat, [-hx, 0, -hz], [hx, 0.05, hz], 'y');
    if (l < levels) for (let i = 0; i <= 5; i++) for (let j = 0; j <= 3; j++) {
      const x = -hx + 0.6 + (i * (W - 1.2)) / 5, z = -hz + 0.6 + (j * (D - 1.2)) / 3;
      if (lod && i % 5 && j % 3) continue;
      mb.box(M.conc.key, M.conc.mat, [x - 0.3, y, z - 0.3], [x + 0.3, y + fh - 0.3, z + 0.3], 'xXzZ');
    }
  }
  // yellow stair and lift tower at the front right, with a PARK sign
  const T = swRectFaces(14, 15, 20, 19);
  for (const F of Object.values(T)) swFacade(mb, F, 18.5, M.yellow, [{ v0: 0, v1: 2.3, open: F === T.front ? [[2.4, 3.6, 'door']] : [] }, ...Array.from({ length: 5 }, (_, i) => ({ v0: 3.3 * i + 3.0, v1: 3.3 * i + 4.6, open: F === T.front || F === T.right ? [[1.2, F.L - 1.2]] : [] }))], { depth: 0.2, door: M.door, flat: lod, glass: swGlassFor(F, F.L - 2.4, 1.2, 0, 3.3) });
  swRoof(mb, swRectPts(14, 15, 20, 19), 18.5, 0.0, M.roof, M.trim);
  if (!lod) extra.push(swSignText('P', 17, 14.5, 19.1, 2.2, { key: 'neon2', depth: 0.15 }), swSignText('PARK', 0, 0.9 + fh, hz + 0.05, 0.8, { key: 'neon', depth: 0.06 }));
  return [...mb.parts(), ...extra];
}

function terminal(lod) {
  const M = CM(), mb = new SwMB(), extra = [], W = 160, D = 44, hx = W / 2, hz = D / 2, H = 15;
  const Fs = swRectFaces(-hx, -hz, hx, hz);
  mb.box(M.clad.key, M.clad.mat, [-hx - 0.3, 0, -hz - 0.3], [hx + 0.3, 0.6, hz + 0.3], 'xXyzZ');
  for (const F of Object.values(Fs)) swCurtain(mb, F, 0.6, 3, (H - 0.6) / 3, { color: '#2b4048' }, M.span, { sp: 0.7, pane: 2.0, fin: lod ? 0 : 8, finOut: 0.6, finM: M.white });
  // entrance portals at the curb
  for (const x of [-50, 0, 50]) { mb.box(M.dark.key, M.dark.mat, [x - 7, 0, hz], [x + 7, 4.2, hz + 0.5]); mb.box(M.glass.key, M.glass.mat, [x - 6.5, 0, hz + 0.5], [x + 6.5, 3.8, hz + 0.52], 'Z'); }
  // the wave roof: swelling across its depth, oversailing the curb (front) by 14 m
  const z0 = hz + 14, z1 = -hz - 6, n = lod ? 6 : 14, zr = (z) => H + 0.8 + 2.6 * Math.sin((Math.PI * (z - z0)) / (z1 - z0));
  for (let k = 0; k < n; k++) {
    const a = z0 + ((z1 - z0) * k) / n, b = z0 + ((z1 - z0) * (k + 1)) / n;
    mb.quad(M.roof.key, M.roof.mat, [-hx - 4, zr(a), a], [hx + 4, zr(a), a], [hx + 4, zr(b), b], [-hx - 4, zr(b), b], [0, 1, 0]);
    mb.quad(M.white.key, M.white.mat, [-hx - 4, zr(a) - 0.6, a], [hx + 4, zr(a) - 0.6, a], [hx + 4, zr(b) - 0.6, b], [-hx - 4, zr(b) - 0.6, b], [0, -1, 0]);
    for (const s of [-1, 1]) mb.quad(M.white.key, M.white.mat, [s * (hx + 4), zr(a) - 0.6, a], [s * (hx + 4), zr(b) - 0.6, b], [s * (hx + 4), zr(b), b], [s * (hx + 4), zr(a), a], [s, 0, 0]);
  }
  for (const [z, s] of [[z0, 1], [z1, -1]]) mb.quad(M.white.key, M.white.mat, [-hx - 4, zr(z) - 3, z], [hx + 4, zr(z) - 3, z], [hx + 4, zr(z), z], [-hx - 4, zr(z), z], [0, 0, s]);
  if (!lod) extra.push(swSignText('CORAL BAY INTERNATIONAL', 0, zr(z0) - 2.55, z0 + 0.06, 2.1, { key: 'neon2', depth: 0.12 }));
  for (let x = -hx; x <= hx; x += 20) mb.box(M.white.key, M.white.mat, [x - 0.3, 0, z0 - 2.3], [x + 0.3, zr(z0 - 2) - 0.6, z0 - 1.7], 'xXzZ');
  mb.box(M.metal.key, M.metal.mat, [-30, zr(0) - 0.2, -4], [30, zr(0) + 1.6, 4]);
  // jet bridges out from the airside wall (-z)
  for (const x of [-80, 0, 80]) {
    const y0 = -hz, y1 = -hz - 24, zb = 4.2;
    mb.box(M.metal.key, M.metal.mat, [x - 1.6, zb, y1], [x + 1.6, zb + 3.0, y0], 'xXyzZb');
    if (!lod) for (const s of [-1, 1]) mb.quad(M.jw.key, M.jw.mat, [x + s * 1.61, zb + 1.5, y1 + 1], [x + s * 1.61, zb + 1.5, y0], [x + s * 1.61, zb + 2.3, y0], [x + s * 1.61, zb + 2.3, y1 + 1], [s, 0, 0]);
    mb.box(M.dark.key, M.dark.mat, [x - 2.2, zb - 0.2, y1 - 2.0], [x + 2.2, zb + 3.4, y1 + 1], 'xXyzZb');
    for (const s of [-1, 1]) { mb.box(M.dark.key, M.dark.mat, [x + s * 1.2 - 0.2, 0.6, y1 + 4.6], [x + s * 1.2 + 0.2, zb, y1 + 5], 'xXzZ'); mb.box(M.black.key, M.black.mat, [x + s * 1.2 - 0.45, 0, y1 + 4.35], [x + s * 1.2 + 0.45, 0.6, y1 + 5.25]); }
    mb.box(M.clad.key, M.clad.mat, [x - 0.5, 0, y0 - 9], [x + 0.5, zb, y0 - 8], 'xXzZ');
  }
  return [...mb.parts(), ...extra];
}

function controlTower(lod) {
  const M = CM(), mb = new SwMB(), extra = [], bw = 26, bd = 16;
  const Fs = swRectFaces(-bw / 2, -bd / 2, bw / 2, bd / 2), o = { depth: 0.22, sill: lod ? null : M.trim, door: M.door, flat: lod };
  for (const F of Object.values(Fs)) { const gr = swGrid(F.L, 2, 0, 4.0, 3.0, 2.2, 1.6, 1.1); swFacade(mb, F, 8.8, M.clad, gr.bands, { ...o, glass: swGlassFor(F, gr.pitch, gr.u0, 0, 4.0) }); }
  swRoof(mb, swRectPts(-bw / 2, -bd / 2, bw / 2, bd / 2), 8.0, 0.8, M.roof, M.trim);
  const tx = bw / 2 - 5, seg = lod ? 10 : 16;
  extra.push(cyl(3.4, 32, { seg, top: 2.8, r: 0 }).at(tx, 8 + 16, 0).mat(...sw('concrete')));
  for (let k = 0; !lod && k < 10; k++) mb.box(M.jw.key, M.jw.mat, [tx - 0.4, 10 + k * 3, 3.25 - 0.02 * k], [tx + 0.4, 12 + k * 3, 3.32 - 0.02 * k], 'Z');
  extra.push(cyl(2.8, 1.5, { seg, top: 4.4, r: 0 }).at(tx, 40.75, 0).mat(...sw('concrete')));
  extra.push(cyl(4.4, 0.3, { seg, r: 0 }).at(tx, 41.35, 0).mat(...sw('trim')));
  extra.push(cyl(4.4, 4.5, { seg, top: 5.4, r: 0 }).at(tx, 43.75, 0).mat(...sw('glass', '#1c3038')));
  extra.push(cyl(5.8, 0.6, { seg, r: 0 }).at(tx, 46.3, 0).mat(...sw('trim')));
  extra.push(cyl(3.2, 1.6, { seg, r: 0 }).at(tx, 47.4, 0).mat(...sw('cladding')));
  extra.push(cyl(0.12, 6, { seg: 6, r: 0 }).at(tx, 51.2, 0).mat(...sw('metal')));
  extra.push(sphere(0.9, { seg: 10 }).at(tx + 1.6, 49.6, -1.2).mat(...sw('sign')));
  extra.push(cyl(0.25, 0.4, { seg: 8, r: 0 }).at(tx, 54.4, 0).mat(...sw('neon')));
  if (!lod) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; extra.push(swRod([[tx + 4.42 * Math.cos(a), 41.5, 4.42 * Math.sin(a)], [tx + 5.42 * Math.cos(a), 46, 5.42 * Math.sin(a)]], 0.06, { rseg: 4 }).mat(...sw('darkframe'))); }
  return [...mb.parts(), ...extra];
}
const CIVIC_LIST = [['gas_a', gasStation], ['ware_a', warehouse], ['garage_a', parkingGarage], ['terminal_a', terminal], ['ctower_a', controlTower]];
