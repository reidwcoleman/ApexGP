// Towers: tower_a..f (curtain-wall office towers on a podium, with setbacks, fins and a crown) and condo_a (oval
// residential tower with wraparound white balconies). Glass tints are the old palettes (linear -> sRGB hex).
const lin2hex = (c) => '#' + c.map((v) => { const x = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(255 * Math.min(1, Math.max(0, x))).toString(16).padStart(2, '0'); }).join('');
function glassTower(o, lod) {
  const M = CM(), mb = new SwMB(), extra = [], fh = 3.6, ph = 5.0, podium = o.podium ?? 2, P = ph * podium;
  const glass = lin2hex(o.glass), span = swM('spandrel'), steel = swM('metal'), white = swM('trim', '#f0efea');
  // podium: shopfront glass between white piers, a canopy over the entrance
  {
    const pw = o.W + 6, pd = o.D + 6, Fs = swRectFaces(-pw / 2, -pd / 2, pw / 2, pd / 2);
    for (const F of Object.values(Fs)) {
      const n = Math.max(2, Math.round(F.L / 6)), bw = F.L / n, bands = [];
      for (let p = 0; p < podium; p++) bands.push({ v0: p * ph + (p ? 0.9 : 0.3), v1: (p + 1) * ph - 0.6, open: Array.from({ length: n }, (_, i) => [i * bw + 0.5, (i + 1) * bw - 0.5, p ? undefined : 'shop']) });
      swFacade(mb, F, P + 0.8, white, bands, { depth: 0.3, shopDepth: 0.45, flat: lod, glass: swGlassFor(F, bw, 0.5, 0, ph, '#25343b') });
    }
    swRoof(mb, swRectPts(-pw / 2, -pd / 2, pw / 2, pd / 2), P, 0.8, M.roof, M.trim);
    swSlab(mb, Fs.front, pw / 2 - 6, pw / 2 + 6, ph - 0.9, 0.35, 3.5, M.dark);
    if (!lod) swRoofPlant(mb, rand(o.seed), -pw / 2 + 1.5, -pd / 2 + 1.5, -o.W / 2 - 0.5, pd / 2 - 1.5, P, M, 3);
  }
  // the shaft: storeys of curtain wall, shrinking at each setback
  const marks = [0, ...(o.setbacks ?? []).map(([f]) => Math.round(f * o.floors)), o.floors];
  let sc = 1;
  for (let s = 0; s < marks.length - 1; s++) {
    if (s > 0) sc = o.setbacks[s - 1][1];
    const w = o.W * sc, d = o.D * sc, y0 = P + marks[s] * fh, nf = marks[s + 1] - marks[s];
    const Fs = swRectFaces(-w / 2, -d / 2, w / 2, d / 2);
    for (const F of Object.values(Fs)) swCurtain(mb, F, y0, nf, fh, { color: glass }, span, { sp: 1.0, pane: 1.5, fin: o.fins && !lod ? 3.0 : 0, finOut: 0.35, finM: steel });
    // corner piers and a terrace slab at each setback
    for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) mb.box(white.key, white.mat, [x - 0.35, y0, z - 0.35], [x + 0.35, y0 + nf * fh + 0.6, z + 0.35], 'xXyzZ');
    const top = y0 + nf * fh;
    swRoof(mb, swRectPts(-w / 2, -d / 2, w / 2, d / 2), top, 0.9, M.roof, white);
    if (s < marks.length - 2 && !lod) swRoofPlant(mb, rand(o.seed + s), -w / 2 + 1, -d / 2 + 1, w / 2 - 1, -d / 2 + 2.5, top, M, 3);
    if (s === marks.length - 2) {
      // the crown: a tall open frame of slim posts and rails around the roof, an antenna with a red light
      if (o.crown !== false) {
        const Ft = swRectFaces(-w / 2, -d / 2, w / 2, d / 2, top + 0.9);
        if (!lod) for (const F of Object.values(Ft)) swRailF(mb, F, 0, F.L, 0, 0, steel, { h: 4.5, step: 3.0, w: 0.18 });
        mb.box(steel.key, steel.mat, [-1.5, top, -1.5], [1.5, top + 3.2, 1.5]);
      }
      const ah = o.antenna ?? 14;
      mb.box(steel.key, steel.mat, [-0.25, top, -0.25], [0.25, top + ah, 0.25], 'xXyzZ');
      mb.box(swM('lightr').key, swM('lightr').mat, [-0.35, top + ah, -0.35], [0.35, top + ah + 0.5, 0.35]);
    }
  }
  return [...mb.parts(), ...extra];
}

function condoTower(lod) {
  const M = CM(), mb = new SwMB(), extra = [], a = 14.25, b = 8.83, floors = 26, fh = 3.4, g = 4.0, seg = lod ? 16 : 28;
  const white = swM('gutter', '#f2f1ec'), glass = '#2a4652';
  const ring = (ra, rb, y) => Array.from({ length: seg }, (_, i) => { const t = (i / seg) * Math.PI * 2; return [Math.cos(t) * ra, y, Math.sin(t) * rb]; });
  // lobby: a glass drum under the first slab
  // glass: one tall strip per segment, set back behind the balconies (rooms per storey through pane UVs)
  const ia = a - 1.6, ib = b - 1.6;
  for (let i = 0; i < seg; i++) {
    const t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
    const p0 = [Math.cos(t0) * ia, Math.sin(t0) * ib], p1 = [Math.cos(t1) * ia, Math.sin(t1) * ib];
    // faces go clockwise seen from above so their normals point out
    const F = swFace(p1, p0);
    const gm = swGlassFor(F, F.L, 0, g, fh, glass);
    mb.quad(gm.key, gm.mat, swAt(F, 0, 0), swAt(F, F.L, 0), swAt(F, F.L, g + floors * fh), swAt(F, 0, g + floors * fh), F.N);
  }
  // each floor: a slab ring out to the balcony edge with a solid white upstand
  for (let f = 1; f <= floors; f++) {
    const y = g + (f - 1) * fh, O = ring(a, b, y), I = ring(ia, ib, y);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg, up = (p) => [p[0], p[1] + 1.1, p[2]], dn = (p) => [p[0], p[1] - 0.25, p[2]];
      const n = [O[i][0] + O[j][0], 0, O[i][2] + O[j][2]];
      mb.quad(white.key, white.mat, dn(O[i]), dn(O[j]), up(O[j]), up(O[i]), n);                 // outer face of slab + upstand
      mb.quad(white.key, white.mat, dn(I[i]), dn(I[j]), dn(O[j]), dn(O[i]), [0, -1, 0]);         // soffit
      mb.quad(white.key, white.mat, up(I[i]).map((v, k) => (k === 1 ? y : v)), up(I[j]).map((v, k) => (k === 1 ? y : v)), [O[j][0] * 0.98, y, O[j][2] * 0.98], [O[i][0] * 0.98, y, O[i][2] * 0.98], [0, 1, 0]);
      if (!lod) mb.quad(white.key, white.mat, up(O[i]), up(O[j]), [O[j][0] * 0.985, y + 1.1, O[j][2] * 0.985], [O[i][0] * 0.985, y + 1.1, O[i][2] * 0.985], [0, 1, 0]);
    }
  }
  // roof crown: a white drum with the name, a dark band
  const top = g + floors * fh, C = ring(ia, ib, top);
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; mb.quad(white.key, white.mat, C[i], C[j], [C[j][0], top + 3.5, C[j][2]], [C[i][0], top + 3.5, C[i][2]], [C[i][0] + C[j][0], 0, C[i][2] + C[j][2]]); mb.tri(M.roof.key, M.roof.mat, [0, top + 3.5, 0], [C[i][0], top + 3.5, C[i][2]], [C[j][0], top + 3.5, C[j][2]], [0, 1, 0]); }
  if (!lod) extra.push(swSignText('AZURA', 0, top + 1.0, ib + 0.05, 2.0, { key: 'neon2', depth: 0.15 }));
  // lobby canopy at the front
  mb.box(white.key, white.mat, [-5, 3.6, ib], [5, 3.9, b + 3.5]);
  return [...mb.parts(), ...extra];
}

const TOWERS = {
  tower_a: { W: 26, D: 26, floors: 32, glass: [0.04, 0.08, 0.1], seed: 7, setbacks: [[0.62, 0.8], [0.85, 0.6]], fins: true, crown: true, podium: 2 },
  tower_b: { W: 30, D: 20, floors: 22, glass: [0.05, 0.07, 0.06], seed: 8, setbacks: [[0.7, 0.75]], fins: false, podium: 2 },
  tower_c: { W: 22, D: 22, floors: 42, glass: [0.03, 0.05, 0.09], seed: 9, setbacks: [[0.5, 0.85], [0.8, 0.65], [0.92, 0.45]], fins: true, podium: 1 },
  tower_d: { W: 26, D: 26, floors: 36, glass: [0.1, 0.07, 0.045], seed: 12, setbacks: [[0.55, 0.82]], fins: true, crown: false, podium: 2 },
  tower_e: { W: 22, D: 22, floors: 50, glass: [0.03, 0.09, 0.075], seed: 13, setbacks: [[0.7, 0.75], [0.9, 0.5]], fins: true, podium: 1 },
  tower_f: { W: 30, D: 20, floors: 30, glass: [0.12, 0.085, 0.04], seed: 14, setbacks: [[0.8, 0.8]], fins: false, podium: 2 },
};
const LIST = [...Object.entries(TOWERS).map(([n, o]) => [n, (l) => glassTower(o, l)]), ['condo_a', condoTower]];
