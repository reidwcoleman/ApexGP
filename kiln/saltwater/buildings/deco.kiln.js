// Art Deco beach hotels (deco_a SEAGLASS, deco_b MOONRAY, deco_c TIDEWATER) and their far versions.
// Rounded front corners with ribbon windows and eyebrows, a projecting pylon with fins and a vertical neon name,
// racing stripes, a shopfront ground floor under a marquee, parapet, coping and roof plant.
use('../sw.lib.js');
use('../props/props.lib.js');
use('bldg.lib.js');

function decoHotel(name, W, D, floors, R, sign, accent, seed, lod = false) {
  const rnd = rand(seed), mb = new SwMB(), extra = [];
  const g = 4.4, fh = 3.25, H = g + fh * (floors - 1), par = 1.1, pyw = 5.2, pyo = 0.5;
  const M = {
    wall: swM('plaster'), acc: swM('accent', accent), trim: swM('trim'), roof: swM('roof'), door: swM('doorpaint'),
    cond: swM('condenser'), dark: swM('darkframe'), neon2: swM('neon2'), terr: swM('terrazzo'),
  };
  const hx = W / 2, hz = D / 2;
  // footprint (front +z), rounded front corners
  const arc = (cx, cz, a0, a1, k) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / k; return [cx + Math.cos(a) * R, cz + Math.sin(a) * R]; });
  const kA = lod ? 3 : 6;
  const rightArc = arc(hx - R, hz - R, Math.PI / 2, 0, kA), leftArc = arc(-hx + R, hz - R, Math.PI, Math.PI / 2, kA);
  const pts = [...leftArc.slice(0, -1), [-hx + R, hz], [hx - R, hz], ...rightArc.slice(1), [hx, -hz], [-hx, -hz]];
  const o = { depth: 0.24, sill: lod ? null : M.trim, door: M.door, flat: lod, eyebrow: lod ? null : { ...M.acc, out: 0.55, t: 0.09 } };
  const shopGlass = (F, u0, u1) => swGlassFor(F, u1 - u0, u0, 0, g, '#2a3a40');
  // front face between the corners: shopfronts either side of the entrance, paired windows above, the pylon
  {
    const F = swFace([-hx + R, hz], [hx - R, hz]), L = F.L, uc = L / 2;
    const gr = swGrid(L, floors - 1, g, fh, 2.5, 1.5, 1.55, 0.85, (f, i, n) => Math.abs((i + 0.5) * (L / n) - uc) < pyw / 2 + 0.4);
    const sg1 = shopGlass(F, 0.4, uc - pyw / 2 - 0.3);
    const bands = [{ v0: 0.45, v1: g - 0.9, open: [[0.4, uc - pyw / 2 - 0.3, 'shop'], [uc + pyw / 2 + 0.3, L - 0.4, 'shop'], [uc - 1.1, uc + 1.1, 'shop']], glass: sg1, eyebrow: false }, ...gr.bands];
    swFacade(mb, F, H + par, M.wall, bands, { ...o, glass: swGlassFor(F, gr.pitch, gr.u0, g, fh) });
    // marquee over the entrance with neon edging, a terrazzo step
    swSlab(mb, F, uc - pyw / 2 - 0.6, uc + pyw / 2 + 0.6, g - 0.75, 0.32, 2.4, M.acc);
    if (!lod) { swSlab(mb, F, uc - pyw / 2 - 0.62, uc + pyw / 2 + 0.62, g - 0.62, 0.06, 2.43, M.neon2); swSlab(mb, F, uc - 1.6, uc + 1.6, 0, 0.12, 1.2, M.terr); }
    // the pylon: proud of the facade, rising above the parapet, with side fins and a stepped crown
    const ytop = H + par + 3.6;
    swProud(mb, F, uc - pyw / 2, uc + pyw / 2, g - 0.4, ytop, 0, pyo, M.wall);
    mb.quad(M.wall.key, M.wall.mat, swAt(F, uc - pyw / 2, H + par, 0), swAt(F, uc + pyw / 2, H + par, 0), swAt(F, uc + pyw / 2, ytop, 0), swAt(F, uc - pyw / 2, ytop, 0), F.N.map((x) => -x));
    for (const s of [-1, 1]) swProud(mb, F, uc + s * (pyw / 2 - 0.35) - 0.09, uc + s * (pyw / 2 - 0.35) + 0.09, g + 0.4, ytop + 0.8, pyo, pyo + 0.4, M.acc);
    swProud(mb, F, uc - pyw / 2 + 0.5, uc + pyw / 2 - 0.5, ytop, ytop + 1.2, 0.1, pyo - 0.1, M.wall);
    swProud(mb, F, uc - pyw / 2 + 1.1, uc + pyw / 2 - 1.1, ytop + 1.2, ytop + 2.2, 0.2, pyo - 0.2, M.acc);
    if (!lod) {
      // the name: vertical neon letters on the pylon face between the fins, and a neon band under the crown
      const n = sign.length, top = ytop - 0.4, bot = g + 0.6, step = (top - bot) / n;
      extra.push(...swNeonV(sign, swAt(F, uc, 0)[0], top, swAt(F, uc, 0, pyo)[2], Math.min(1.5, step * 0.82), step));
      swSlab(mb, F, uc - pyw / 2 + 0.45, uc + pyw / 2 - 0.45, ytop - 0.1, 0.12, pyo + 0.06, M.neon2);
    }
    // racing stripes along the top of the front, carried round the corners below
    for (const k of [0, 1, 2]) swSlab(mb, F, 0, uc - pyw / 2, H - 0.3 + k * 0.42, 0.12, 0.05, M.acc), swSlab(mb, F, uc + pyw / 2, L, H - 0.3 + k * 0.42, 0.12, 0.05, M.acc);
  }
  // rounded corners: ribbon windows (one per segment) with continuous eyebrows and stripes
  for (const A of [leftArc, rightArc]) for (let i = 0; i < A.length - 1; i++) {
    const F = swFace(A[i], A[i + 1]), L = F.L, bands = [];
    bands.push({ v0: 0.45, v1: g - 0.9, open: [[0.02, L - 0.02, 'shop']], glass: shopGlass(F, 0.02, L - 0.02), eyebrow: false });
    const ex = 0.4 * Math.tan(Math.PI / 4 / kA) + 0.01;
    for (let f = 0; f < floors - 1; f++) bands.push({ v0: g + f * fh + 0.85, v1: g + f * fh + 2.4, open: [[0.03, L - 0.03]], eyebrowRuns: [[-ex, L + ex]] });
    swFacade(mb, F, H + par, M.wall, bands, { ...o, sill: null, eyebrow: o.eyebrow && { ...o.eyebrow, out: 0.4 }, glass: swGlassFor(F, L, 0.03, g, fh) });
    for (const k of [0, 1, 2]) swSlab(mb, F, -0.01, L + 0.01, H - 0.3 + k * 0.42, 0.12, 0.05, M.acc);
  }
  // sides and back: punched windows, small high windows at the ground floor
  for (const [a, b, back] of [[[hx, hz - R], [hx, -hz], false], [[hx, -hz], [-hx, -hz], true], [[-hx, -hz], [-hx, hz - R], false]]) {
    const F = swFace(a, b), L = F.L;
    const gr = swGrid(L, floors - 1, g, fh, back ? 3.2 : 2.6, 1.3, 1.45, 0.9, () => false, 0.6);
    const gf = swGrid(L, 1, 0, g, back ? 4.5 : 3.4, 1.2, 1.2, 2.2, (f, i, n) => back && i === Math.floor(n / 2), 0.6);
    if (back) gf.bands[0].open.push([L / 2 - 0.6, L / 2 + 0.6, 'door']);
    if (back) gf.bands[0].v0 = 0;
    swFacade(mb, F, H + par, M.wall, [...gf.bands, ...gr.bands], { ...o, eyebrow: back ? null : o.eyebrow, glass: swGlassFor(F, gr.pitch, gr.u0, g, fh) });
    if (!lod) swDress(mb, F, H + par, [...gf.bands, ...gr.bands], { seed: seed * 5 + (back ? 1 : 0), lines: [g - 0.2], surround: back, wall: M.wall, piers: back, meters: back ? 5 : 0, ac: back ? 0.3 : 0.08 });
    if (!back) for (const k of [0, 1, 2]) swSlab(mb, F, 0, Math.min(L, 4.5), H - 0.3 + k * 0.42, 0.12, 0.05, M.acc);
  }
  swRoof(mb, pts, H, par, M.roof, M.trim);
  // roof: a stair bulkhead and plant toward the back
  mb.box(M.wall.key, M.wall.mat, [-2.5, H, -hz + 1.5], [0.5, H + 2.8, -hz + 4.5]);
  mb.box(M.trim.key, M.trim.mat, [-2.65, H + 2.8, -hz + 1.35], [0.65, H + 2.95, -hz + 4.65]);
  if (!lod) swRoofPlant(mb, rnd, 1.5, -hz + 1.5, hx - 2, hz - R - 2, H, M, 4);
  return [...mb.parts(), ...extra];
}

const DECO = [
  ['deco_a', 24, 16, 4, 3.2, 'SEAGLASS', '#9bd6d0', 1],
  ['deco_b', 20, 14, 3, 2.6, 'MOONRAY', '#f6b39b', 2],
  ['deco_c', 18, 15, 5, 2.8, 'TIDEWATER', '#fbd78f', 3],
];
const META = {};
DECO.forEach(([name, W, D, fl, R, sign, acc, seed], i) => {
  const x = i * 40;
  swPlace(group(...decoHotel(name, W, D, fl, R, sign, acc, seed)), name, x, 0, { ao: { size: 1024, maxDist: 2.5 } });
  swPlace(group(...decoHotel(name, W, D, fl, R, sign, acc, seed, true)), name + '_lod', x, -40, { kit: 'buildings_lod', ao: false });
});
scene({ meta: { kit: 'buildings', objects: SW_PLACED } });
