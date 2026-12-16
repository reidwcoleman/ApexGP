// Low-rise: med_a (Mediterranean revival hotel), mimo_a (MiMo apartments), shops_a / shops_b, motel_a; far versions.

const MAT = () => ({
  wall: swM('plaster'), trim: swM('trim'), roof: swM('roof'), tile: swM('rooftile'), coral: swM('coral'), door: swM('doorpaint'),
  dark: swM('darkframe'), cond: swM('condenser'), iron: swM('darkframe'), shut: swM('woodshutter'), terr: swM('terrazzo'),
  sign: swM('sign'), neon: swM('neon'), neon2: swM('neon2'), frame: swM('frame'), cmu: swM('cmu'), conc: swM('concrete'),
});

// ---------------------------------------------------------------- Mediterranean revival hotel
function medHotel(name, lod) {
  const M = MAT(), mb = new SwMB(), extra = [], W = 22, D = 14, g = 4.0, fh = 3.3, floors = 3, H = g + fh * (floors - 1);
  const Fs = swRectFaces(-W / 2, -D / 2, W / 2, D / 2), o = { depth: 0.3, sill: lod ? null : M.trim, door: M.door, flat: lod };
  // front: a coral-stone arcade of 5 arches, French windows with iron balconies above
  {
    const F = Fs.front, na = 5, aw = 3.0, pitch = W / na, vs = 2.15, vtop = vs + aw / 2 + 0.2;
    const arches = Array.from({ length: na }, (_, i) => { const c = (i + 0.5) * pitch; return [c - aw / 2, c + aw / 2]; });
    const up = swGrid(W, floors - 1, g, fh, pitch, 1.3, 2.3, 0.15, (f, i) => (i + 0.5) * pitch > 16.0);
    const gl = swGlassFor(F, pitch, arches[0][0], 0, g, '#26343a');
    swFacade(mb, F, g, M.coral, [{ v0: 0.0, v1: vtop, open: arches.map(([a, b], i) => [a, b, i === 2 ? undefined : undefined]), glass: gl }], { ...o, sill: null, depth: 0.45 });
    if (!lod) arches.forEach(([a, b]) => swArchHead(mb, F, a, b, vs, vtop, 0.45, M.coral, gl));
    const F2 = swFace([-W / 2, D / 2], [W / 2, D / 2], g);
    swFacade(mb, F2, H - g, M.wall, up.bands.map((b) => ({ ...b, v0: b.v0 - g, v1: b.v1 - g })), { ...o, glass: swGlassFor(F2, pitch, up.u0, 0, fh) });
    swSlab(mb, F, 0, W, g - 0.2, 0.2, 0.18, M.trim);                                   // string course over the arcade
    if (!lod) for (let f = 0; f < floors - 1; f++) for (const [a, b] of up.bands[f].open) {
      const y = g + f * fh;
      swSlab(mb, F, a - 0.45, b + 0.45, y, 0.14, 0.85, M.trim);                          // balcony slab
      swRailF(mb, F, a - 0.4, b + 0.4, y + 0.14, 0.8, M.iron, { h: 0.95, step: 0.6, bars: 0.12 });
      swProud(mb, F, a - 0.62, a - 0.06, up.bands[f].v0, up.bands[f].v1, 0, 0.05, M.shut);   // shutters
      swProud(mb, F, b + 0.06, b + 0.62, up.bands[f].v0, up.bands[f].v1, 0, 0.05, M.shut);
    }
    if (!lod) extra.push(swSignText('Casa Luna', 0, vtop + 0.02 - 0.5, D / 2 + 0.05, 0.4, { serif: true, key: 'darkframe' }));
  }
  // sides and back: punched windows with shutters
  for (const [k, F] of [['right', Fs.right], ['back', Fs.back], ['left', Fs.left]]) {
    const gr = swGrid(F.L, floors, 0, k === 'back' ? fh + 0.35 : fh + 0.35, 3.0, 1.1, 1.5, 1.1, () => false, 0.8);
    swFacade(mb, F, H, M.wall, gr.bands, { ...o, glass: swGlassFor(F, gr.pitch, gr.u0, 0, fh + 0.35) });
    if (!lod) swDress(mb, F, H, gr.bands, { seed: 3 + k.length, lines: [fh + 0.2], surround: k === 'back', piers: false, meters: k === 'back' ? 4 : 0 });
    if (!lod && k !== 'back') for (const b of gr.bands) for (const [a, c] of b.open) { swProud(mb, F, a - 0.55, a - 0.05, b.v0, b.v1, 0, 0.05, M.shut); swProud(mb, F, c + 0.05, c + 0.55, b.v0, b.v1, 0, 0.05, M.shut); }
  }
  swHip(mb, -W / 2, -D / 2, W / 2, D / 2, H, 3.2, 0.7, M.tile, M.trim);
  // the stair tower at the front right corner, taller, with its own little hip roof and an arched belvedere
  {
    const x0 = 6.3, x1 = 10.7, z0 = 2.9, z1 = 7.3, h = 14.2, T = swRectFaces(x0, z0, x1, z1);
    for (const F of [T.front, T.right, T.left, T.back]) {
      const bands = [{ v0: h - 2.6, v1: h - 1.0, open: [[F.L / 2 - 0.7, F.L / 2 + 0.7]] }];
      swFacade(mb, F, h, M.wall, bands, { ...o, sill: null, glass: swGlassFor(F, 1.4, F.L / 2 - 0.7, 0, 3.3) });
    }
    swHip(mb, x0, z0, x1, z1, h, 1.6, 0.45, M.tile, M.trim);
  }
  return [...mb.parts(), ...extra];
}

// ---------------------------------------------------------------- MiMo apartments
function mimoApts(name, lod) {
  const M = MAT(), mb = new SwMB(), extra = [], W = 28, D = 12, floors = 4, fh = 3.1, H = floors * fh, acc = swM('accent', '#8cc9d4');
  const Fs = swRectFaces(-W / 2, -D / 2, W / 2, D / 2), o = { depth: 0.25, sill: null, door: M.door, flat: lod };
  const sx = -W / 2 + 4.2;                                                               // the stair tower (breeze block) takes the left end
  // front: floor-to-ceiling sliders behind continuous cantilevered balconies with pipe rails
  {
    const F = Fs.front, bays = 6, bw = (W - 4.2) / bays, bands = [];
    for (let f = 0; f < floors; f++) bands.push({ v0: f * fh + 0.12, v1: f * fh + 2.5, open: Array.from({ length: bays }, (_, i) => [4.2 + i * bw + 0.35, 4.2 + (i + 1) * bw - 0.35, f === 0 && i === 2 ? 'door' : undefined]) });
    swFacade(mb, F, H + 0.6, M.wall, bands, { ...o, glass: swGlassFor(F, bw, 4.55, 0, fh) });
    swProud(mb, F, 0, 4.2, 0, H + 2.2, 0, 0.6, M.cmu);                                   // breeze-block stair screen
    if (!lod) for (let i = 1; i < 9; i++) swProud(mb, F, 0, 4.2, (H + 2.2) * i / 9 - 0.05, (H + 2.2) * i / 9 + 0.05, 0.6, 0.66, M.trim, true);
    for (let f = 1; f < floors; f++) {
      swSlab(mb, F, 4.2, W, f * fh - 0.15, 0.18, 1.6, M.trim);
      if (!lod) swRailF(mb, F, 4.3, W - 0.1, f * fh + 0.03, 1.55, acc, { h: 1.0, step: 2.0, mid: true });
    }
    // a thin floating roof slab oversailing the front
    swSlab(mb, F, -0.4, W + 0.4, H + 0.6, 0.25, 2.0, M.trim);
    if (!lod) extra.push(swSignText('The Bayview', -W / 2 + 2.1, H + 1.0, D / 2 + 0.75, 0.5, { key: 'neon2' }).rot(0, 0, 90));
  }
  for (const [k, F] of [['right', Fs.right], ['back', Fs.back], ['left', Fs.left]]) {
    const gr = swGrid(F.L, floors, 0, fh, k === 'back' ? 3.0 : 3.4, 1.4, 1.3, 1.0, () => false, 0.6);
    swFacade(mb, F, H + 0.6, M.wall, gr.bands, { ...o, sill: lod ? null : M.trim, glass: swGlassFor(F, gr.pitch, gr.u0, 0, fh) });
    if (!lod) swDress(mb, F, H + 0.6, gr.bands, { seed: 11 + k.length, lines: [1, 2, 3].map((f) => f * fh - 0.08), piers: false, meters: k === 'back' ? 5 : 0, ac: k === 'back' ? 0 : 0.22 });
    if (!lod && k === 'back') for (const b of gr.bands) for (const [a, c] of b.open.filter((_, i) => i % 3 === 1)) mb.box(M.cond.key, M.cond.mat, swAt(F, a + 0.3, b.v0 - 0.05, 0).map((v, i) => (i === 1 ? v : v)), swAt(F, a + 1.0, b.v0 + 0.4, 0.5));
  }
  swRoof(mb, swRectPts(-W / 2, -D / 2, W / 2, D / 2), H + 0.6, 0.0, M.roof, M.trim);
  if (!lod) swRoofPlant(mb, rand(5), -6, -4, 10, 3, H + 0.6, M, 5);
  return [...mb.parts(), ...extra];
}

// ---------------------------------------------------------------- shop strips
const SHOP_NAMES = ['CAFE CUBANO', 'SURF SHOP', 'BAIT & TACKLE', 'LAUNDRY', 'PHARMACY', 'DELI'];
const AWN = ['awn_red', 'awn_green', 'awn_blue', 'awn_yellow'];
function shopStrip(name, units, uw, two, seed, lod) {
  const M = MAT(), mb = new SwMB(), extra = [], D = 14, W = units * uw, g = 4.6, H = two ? 9.2 : 6.0, par = two ? 0.6 : 1.5;
  const Fs = swRectFaces(-W / 2, -D / 2, W / 2, D / 2), o = { depth: 0.3, sill: lod ? null : M.trim, door: M.door, flat: lod };
  const F = Fs.front, bands = [{ v0: 0.5, v1: g - 1.3, open: [] }];
  for (let i = 0; i < units; i++) { const a = i * uw; bands[0].open.push([a + 0.5, a + uw * 0.62, 'shop'], [a + uw * 0.66, a + uw - 0.5, 'shop']); }
  if (two) { const up = swGrid(W, 1, g, H - g, uw / 2, 1.3, 1.5, 0.9); bands.push(...up.bands); }
  swFacade(mb, F, H + par, M.wall, bands, { ...o, glass: swGlassFor(F, uw, 0.5, 0, g, '#2a3a40') });
  for (let i = 0; i < units; i++) {
    const a = i * uw, aw1 = swM(AWN[(i + seed) % 4]), aw2 = swM('canvas');
    // pilasters between shops, a fascia sign band, a striped awning
    swProud(mb, F, a - 0.25, a + 0.25, 0, H + par - 0.2, 0, 0.18, M.trim);
    swProud(mb, F, a + 0.4, a + uw - 0.4, g - 1.15, g - 0.15, 0, 0.12, M.sign);
    if (!lod) {
      swAwning(mb, F, a + 0.5, a + uw - 0.5, g - 1.25, 1.4, 0.55, aw1, aw2, 6);
      const c = swAt(F, a + uw / 2, 0, 0.12);
      extra.push(swSignText(SHOP_NAMES[(i + seed) % SHOP_NAMES.length], c[0], g - 0.92, c[2] + 0.03, 0.5, { key: i % 2 ? 'neon2' : 'neon', depth: 0.05 }));
    }
  }
  swProud(mb, F, W - 0.25, W + 0.05, 0, H + par - 0.2, 0, 0.18, M.trim);
  for (const [k, Fk] of [['right', Fs.right], ['back', Fs.back], ['left', Fs.left]]) {
    const gr = swGrid(Fk.L, two ? 2 : 1, 0, two ? g : H, 4.0, 1.0, 1.0, two ? 2.0 : 2.4, () => false, 1.0);
    if (k === 'back') gr.bands[0].open.push(...Array.from({ length: units }, (_, i) => [Fk.L - (i + 0.5) * uw - 0.5, Fk.L - (i + 0.5) * uw + 0.5, 'door']));
    gr.bands[0].v0 = k === 'back' ? 0 : gr.bands[0].v0;
    if (!lod) swDress(mb, Fk, H + par, k === 'back' ? [{ v0: 0, v1: 2.2, open: Array.from({ length: units }, (_, i) => [Fk.L - (i + 0.5) * uw - 0.5, Fk.L - (i + 0.5) * uw + 0.5, 'door']) }] : gr.bands, { seed: seed + k.length, wall: M.wall, lines: [H - 0.1, ...(two ? [g - 0.1] : [])], meters: k === 'back' ? units : 0, ac: 0, louvres: k === 'back' ? [H - 1.3, ...(two ? [g - 1.1] : [])] : [] });
    swFacade(mb, Fk, H + par, M.wall, k === 'back' ? [{ v0: 0, v1: 2.2, open: Array.from({ length: units }, (_, i) => [Fk.L - (i + 0.5) * uw - 0.5, Fk.L - (i + 0.5) * uw + 0.5, 'door']) }] : gr.bands, { ...o, glass: swGlassFor(Fk, gr.pitch, gr.u0, 0, g) });
  }
  swRoof(mb, swRectPts(-W / 2, -D / 2, W / 2, D / 2), H, par, M.roof, M.trim);
  if (!lod) swRoofPlant(mb, rand(seed), -W / 2 + 2, -D / 2 + 2, W / 2 - 2, D / 2 - 3, H, M, units);
  return [...mb.parts(), ...extra];
}

// ---------------------------------------------------------------- motel
function motel(name, lod) {
  const M = MAT(), mb = new SwMB(), extra = [], W = 34, D = 10, fh = 3.0, H = 6.3, acc = swM('accent', '#5fb4c4');
  const Fs = swRectFaces(-W / 2, -D / 2, W / 2, D / 2), o = { depth: 0.2, sill: lod ? null : M.trim, door: M.door, flat: lod };
  // rooms facing the lot (front): a door and a window per room on both floors, an open walkway above
  {
    const F = Fs.front, rooms = 10, rw = W / rooms, bands = [];
    for (let f = 0; f < 2; f++) {
      const y = f * fh, open = [];
      for (let i = 0; i < rooms; i++) { const a = i * rw; open.push([a + 0.35, a + 1.25, 'door'], [a + 1.6, a + rw - 0.35]); }
      bands.push({ v0: y + 0.05, v1: y + 2.15, open: open.map((p) => (p[2] ? p : [p[0], p[1]])).map((p) => p[2] ? p : p) });
    }
    // windows sit higher than the doors: split each band's windows up
    for (const b of bands) b.open = b.open.map((p) => p);
    swFacade(mb, F, H, M.wall, bands, { ...o, sill: null, glass: swGlassFor(F, rw, 1.6, 0, fh) });
    swSlab(mb, F, -1.5, W, fh - 0.1, 0.22, 1.8, M.trim);                                 // walkway
    if (!lod) {
      swRailF(mb, F, -1.5, W, fh + 0.12, 1.75, acc, { h: 1.0, step: rw, bars: 0.14 });
      for (let i = 0; i <= rooms; i += 2) swProud(mb, F, i * rw - 0.1, i * rw + 0.1, 0, fh - 0.1, 1.6, 1.8, M.trim);   // posts
      swSlab(mb, F, -1.5, W, H - 0.05, 0.2, 1.9, M.trim);                                // roof overhang
    }
    // the stair at the left end
    mb.box(M.trim.key, M.trim.mat, [-W / 2 - 1.5, 0, D / 2 - 6], [-W / 2, 0.15, D / 2 + 1.8]);
    for (let s = 0; s < (lod ? 0 : 10); s++) mb.box(M.conc.key, M.conc.mat, [-W / 2 - 1.45, s * 0.29, D / 2 - 5.5 + s * 0.32], [-W / 2 - 0.05, s * 0.29 + 0.29, D / 2 - 5.2 + s * 0.32], 'yZx');
  }
  for (const F of [Fs.right, Fs.back, Fs.left]) {
    const gr = swGrid(F.L, 2, 0, fh, 3.4, 0.9, 0.7, 1.6, () => false, 0.4);
    if (!lod) swDress(mb, F, H, gr.bands, { seed: 17 + Math.round(F.N[0]), lines: [fh - 0.1], ac: 0.3, wall: M.wall, meters: F === Fs.back ? 6 : 0 });
    swFacade(mb, F, H, M.wall, gr.bands, { ...o, glass: swGlassFor(F, gr.pitch, gr.u0, 0, fh) });
  }
  swRoof(mb, swRectPts(-W / 2, -D / 2, W / 2, D / 2), H, 0.5, M.roof, M.trim);
  // the office: a glass-fronted box at x 17.5..24.5, z -0.5..6.5, a butterfly-ish flat roof
  {
    const T = swRectFaces(17.5, -0.5, 24.5, 6.5);
    swFacade(mb, T.front, 4.4, M.wall, [{ v0: 0.4, v1: 3.2, open: [[0.4, 3.0, 'shop'], [4.0, 6.6, 'shop'], [3.15, 3.85, 'door']] }], { ...o, glass: swGlassFor(T.front, 2.6, 0.4, 0, 4.4, '#2a3a40') });
    for (const F of [T.right, T.back, T.left]) swFacade(mb, F, 4.4, M.wall, [{ v0: 1.2, v1: 2.6, open: [[F.L / 2 - 1.2, F.L / 2 + 1.2]] }], { ...o, glass: swGlassFor(F, 2.4, F.L / 2 - 1.2, 0, 4.4) });
    swRoof(mb, swRectPts(17.5, -0.5, 24.5, 6.5), 4.4, 0, M.roof, M.trim);
    swSlab(mb, T.front, -0.6, 7.6, 4.2, 0.2, 1.4, acc);
    if (!lod) extra.push(swSignText('OFFICE', 21, 3.35, 6.62, 0.36, { key: 'neon2' }));
  }
  // the roadside sign: a tall pole and a big board with the name in neon, VACANCY below
  {
    const x = 27, z = 9.5;
    mb.box(M.frame.key, M.frame.mat, [x - 0.2, 0, z - 0.2], [x + 0.2, 7.2, z + 0.2], 'xXzZ');
    mb.box(acc.key, acc.mat, [x - 2.6, 7.2, z - 0.25], [x + 2.6, 10.3, z + 0.25], 'xXyzZb');
    mb.box(M.sign.key, M.sign.mat, [x - 1.5, 5.9, z - 0.15], [x + 1.5, 6.9, z + 0.15], 'xXyzZb');
    if (!lod) {
      extra.push(swSignText('PELICAN', x, 8.75, z + 0.27, 0.8, { key: 'neon' }), swSignText('MOTEL', x, 7.6, z + 0.27, 0.7, { key: 'neon2' }), swSignText('VACANCY', x, 6.15, z + 0.17, 0.45, { key: 'neon' }));
      extra.push(swSignText('PELICAN', x, 8.75, z - 0.27, 0.8, { key: 'neon', ry: 180 }), swSignText('MOTEL', x, 7.6, z - 0.27, 0.7, { key: 'neon2', ry: 180 }));
    }
  }
  return [...mb.parts(), ...extra];
}

const LIST = [
  ['med_a', (l) => medHotel('med_a', l)],
  ['mimo_a', (l) => mimoApts('mimo_a', l)],
  ['shops_a', (l) => shopStrip('shops_a', 4, 7.5, false, 0, l)],
  ['shops_b', (l) => shopStrip('shops_b', 3, 8.0, true, 2, l)],
  ['motel_a', (l) => motel('motel_a', l)],
];
