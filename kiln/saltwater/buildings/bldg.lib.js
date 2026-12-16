// Saltwater buildings for Kiln. Game frame: metres, y up, the street front faces +z, footprint centred on the origin.
//
// Walls are built as plain quads straight from a facade plan (a "mesh builder"): the wall around each opening,
// four reveal quads giving the window its depth, and the glass set back in the opening. That is ~12 triangles per
// window with real depth, far cheaper than boolean walls or framed window models. Glass gets per-window pane UVs
// (one interior-mapped room per window, see kitMaterial.ts kRoom) through the `pane` game tag.

/** Collects quads per material, then becomes one polys() part per material. */
class SwMB {
  constructor() { this.m = new Map(); }
  _b(key, mat) { let b = this.m.get(key); if (!b) this.m.set(key, (b = { mat, pos: [], idx: [] })); return b; }
  /** a quad a,b,c,d (any winding): turned to face `want` */
  quad(key, mat, a, b, c, d, want) {
    const B = this._b(key, mat);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const k = B.pos.length;
    B.pos.push(a, b, c, d);
    if (!want || n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0) B.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    else B.idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  tri(key, mat, a, b, c, want) {
    const B = this._b(key, mat), k = B.pos.length;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    B.pos.push(a, b, c);
    if (!want || n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0) B.idx.push(k, k + 1, k + 2); else B.idx.push(k, k + 2, k + 1);
  }
  /** an axis-aligned box from min/max corners, only the faces listed (default all but the bottom) */
  box(key, mat, lo, hi, faces = 'xXyzZ') {
    const [x0, y0, z0] = lo, [x1, y1, z1] = hi;
    if (faces.includes('Y') || faces.includes('y')) this.quad(key, mat, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
    if (faces.includes('b')) this.quad(key, mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    if (faces.includes('x')) this.quad(key, mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    if (faces.includes('X')) this.quad(key, mat, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0]);
    if (faces.includes('z')) this.quad(key, mat, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
    if (faces.includes('Z')) this.quad(key, mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  }
  parts() { return [...this.m.values()].filter((b) => b.idx.length).map((b) => polys(b.pos, b.idx, { crease: 35 }).mat(...b.mat)); }
}

/** A face of a footprint from p0 to p1 ([x, z]), outward to the right of travel seen from above... (front: -W/2 -> +W/2 at +z). */
function swFace(p0, p1, y0 = 0) {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz), U = [dx / L, 0, dz / L];
  return { o: [p0[0], y0, p0[1]], U, N: [-U[2], 0, U[0]], L };
}
/** point on a face: u along it, v up from its base, d outward (negative = into the wall) */
function swAt(F, u, v, d = 0) { return [F.o[0] + F.U[0] * u + F.N[0] * d, F.o[1] + v, F.o[2] + F.U[2] * u + F.N[2] * d]; }
/** the converter's horizontal uv for a point on a face with normal N (kiln2swk project()) */
function swUconv(P, N) { const ax = Math.abs(N[0]), az = Math.abs(N[2]); return ax >= az ? -P[2] * (Math.sign(N[0]) || 1) : P[0] * (Math.sign(N[2]) || 1); }
/** a glass material whose interior-mapped rooms line up with windows `pitch` apart starting at u0, storeys fh from y0 */
function swGlassFor(F, pitch, u0, y0, fh, color, key = 'glass') {
  const a = swUconv(swAt(F, u0, 0), F.N), b = swUconv(swAt(F, u0 + 1, 0), F.N), du = b - a || 1;
  const pw = pitch * du, off = -a / pw, offV = -(F.o[1] + y0) / fh;
  const r = (x) => Math.round(x * 1000) / 1000;
  const pane = [r(pw), r(fh), r(off - Math.floor(off)), r(offV - Math.floor(offV))];
  return { key: key + ':' + pane.join(','), mat: sw(key, color, { pane }) };
}

/**
 * Build one facade.
 *   F: swFace(...)   H: wall height
 *   wall: { key, mat }          bands: [{ v0, v1, open: [[u0, u1, kind?]], glass?: {key,mat} }] (kind 'door' | 'dark')
 *   o: { depth, sill: {key,mat}|null, eyebrow: {out, t, key, mat}|null, glass: {key,mat}, door: {key,mat} }
 */
function swFacade(mb, F, H, wall, bands, o = {}) {
  const depth = o.depth ?? 0.22, W = wall;
  const B = bands.slice().sort((a, b) => a.v0 - b.v0);
  let cur = 0;
  const wq = (u0, u1, v0, v1) => { if (u1 - u0 > 1e-4 && v1 - v0 > 1e-4) mb.quad(W.key, W.mat, swAt(F, u0, v0), swAt(F, u1, v0), swAt(F, u1, v1), swAt(F, u0, v1), F.N); };
  for (const b of B) {
    wq(0, F.L, cur, b.v0);
    const op = b.open.slice().sort((p, q) => p[0] - q[0]);
    let x = 0;
    for (const [u0, u1, kind, ov0, ov1] of op) {
      wq(x, u0, b.v0, b.v1);
      // an opening shorter than its band: wall below and above it, then cut it at its own heights
      if (ov0 !== undefined || ov1 !== undefined) {
        const lo = ov0 ?? b.v0, hi = ov1 ?? b.v1;
        wq(u0, u1, b.v0, lo); wq(u0, u1, hi, b.v1);
        swFacadeOpening(mb, F, u0, u1, lo, hi, kind, b, o, W, depth);
        x = u1; continue;
      }
      if (o.flat) { const g = kind && typeof kind === 'object' ? kind : kind === 'door' ? o.door : b.glass ?? o.glass; mb.quad(g.key, g.mat, swAt(F, u0, b.v0), swAt(F, u1, b.v0), swAt(F, u1, b.v1), swAt(F, u0, b.v1), F.N); x = u1; continue; }
      const d = kind === 'shop' ? (o.shopDepth ?? 0.35) : kind && typeof kind === 'object' ? (kind.depth ?? 0.12) : depth;
      const rv = o.reveal ?? W;
      const negU = F.U.map((c) => -c);
      mb.quad(rv.key, rv.mat, swAt(F, u0, b.v0), swAt(F, u0, b.v0, -d), swAt(F, u0, b.v1, -d), swAt(F, u0, b.v1), F.U);
      mb.quad(rv.key, rv.mat, swAt(F, u1, b.v0), swAt(F, u1, b.v0, -d), swAt(F, u1, b.v1, -d), swAt(F, u1, b.v1), negU);
      mb.quad(rv.key, rv.mat, swAt(F, u0, b.v0), swAt(F, u1, b.v0), swAt(F, u1, b.v0, -d), swAt(F, u0, b.v0, -d), [0, 1, 0]);
      mb.quad(rv.key, rv.mat, swAt(F, u0, b.v1), swAt(F, u1, b.v1), swAt(F, u1, b.v1, -d), swAt(F, u0, b.v1, -d), [0, -1, 0]);
      const g = kind && typeof kind === 'object' ? kind : kind === 'door' ? o.door : kind === 'dark' ? o.dark ?? o.door : b.glass ?? o.glass;
      mb.quad(g.key, g.mat, swAt(F, u0, b.v0, -d), swAt(F, u1, b.v0, -d), swAt(F, u1, b.v1, -d), swAt(F, u0, b.v1, -d), F.N);
      // a slim frame line across tall glass (a transom), and a sill under windows
      if (o.sill && !kind && b.v0 > 0.3 && !b.noSill) {
        const s = o.sill, so = 0.07, e = 0.05;
        mb.quad(s.key, s.mat, swAt(F, u0 - e, b.v0), swAt(F, u1 + e, b.v0), swAt(F, u1 + e, b.v0, so), swAt(F, u0 - e, b.v0, so), [0, 1, 0]);
        mb.quad(s.key, s.mat, swAt(F, u0 - e, b.v0 - 0.07, so), swAt(F, u1 + e, b.v0 - 0.07, so), swAt(F, u1 + e, b.v0, so), swAt(F, u0 - e, b.v0, so), F.N);
      }
      x = u1;
    }
    wq(x, F.L, b.v0, b.v1);
    // eyebrow: a thin slab over the openings of this band (deco), one run per opening group
    if (o.eyebrow && b.eyebrow !== false && op.length) {
      const e = o.eyebrow, y = b.v1 + (e.gap ?? 0.12);
      const runs = b.eyebrowRuns ?? op.map(([u0, u1]) => [u0 - 0.15, u1 + 0.15]);
      for (const [a0, a1] of runs) swSlab(mb, F, a0, a1, y, e.t ?? 0.1, e.out ?? 0.55, e);
    }
    cur = b.v1;
  }
  wq(0, F.L, cur, H);
}
/** a thin slab projecting from a face (eyebrows, canopies, balconies, cornices): top, bottom, front and two ends */
function swSlab(mb, F, u0, u1, y, t, out, m, d0 = 0) {
  const k = m.key, M = m.mat, negU = F.U.map((c) => -c);
  mb.quad(k, M, swAt(F, u0, y + t, d0), swAt(F, u1, y + t, d0), swAt(F, u1, y + t, out), swAt(F, u0, y + t, out), [0, 1, 0]);
  mb.quad(k, M, swAt(F, u0, y, d0), swAt(F, u1, y, d0), swAt(F, u1, y, out), swAt(F, u0, y, out), [0, -1, 0]);
  mb.quad(k, M, swAt(F, u0, y, out), swAt(F, u1, y, out), swAt(F, u1, y + t, out), swAt(F, u0, y + t, out), F.N);
  mb.quad(k, M, swAt(F, u0, y, d0), swAt(F, u0, y, out), swAt(F, u0, y + t, out), swAt(F, u0, y + t, d0), negU);
  mb.quad(k, M, swAt(F, u1, y, d0), swAt(F, u1, y, out), swAt(F, u1, y + t, out), swAt(F, u1, y + t, d0), F.U);
}
/** a box standing proud of a face (pylons, fins, piers): u0..u1 along, v0..v1 up, d0..d1 out */
function swProud(mb, F, u0, u1, v0, v1, d0, d1, m, top = true) {
  const k = m.key, M = m.mat, negU = F.U.map((c) => -c);
  mb.quad(k, M, swAt(F, u0, v0, d1), swAt(F, u1, v0, d1), swAt(F, u1, v1, d1), swAt(F, u0, v1, d1), F.N);
  mb.quad(k, M, swAt(F, u0, v0, d0), swAt(F, u0, v0, d1), swAt(F, u0, v1, d1), swAt(F, u0, v1, d0), negU);
  mb.quad(k, M, swAt(F, u1, v0, d0), swAt(F, u1, v0, d1), swAt(F, u1, v1, d1), swAt(F, u1, v1, d0), F.U);
  if (top) mb.quad(k, M, swAt(F, u0, v1, d0), swAt(F, u1, v1, d0), swAt(F, u1, v1, d1), swAt(F, u0, v1, d1), [0, 1, 0]);
  if (v0 > 0.01) mb.quad(k, M, swAt(F, u0, v0, d0), swAt(F, u1, v0, d0), swAt(F, u1, v0, d1), swAt(F, u0, v0, d1), [0, -1, 0]);
}
/** a parapet's inside face, a flat roof and coping along a closed footprint (points ccw as swFace expects) */
function swRoof(mb, pts, H, par, roof, cap, t = 0.25) {
  // roof deck: fan from the centroid (footprints are convex)
  const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ia = [a[0] + (c[0] - a[0]) * 0.0, a[1]], ib = b;
    mb.tri(roof.key, roof.mat, [c[0], H, c[1]], [ia[0], H, ia[1]], [ib[0], H, ib[1]], [0, 1, 0]);
    if (par > 0) {
      const F = swFace(a, b, 0), L = F.L;
      mb.quad(roof.key === 'roof' ? cap.key : roof.key, roof.key === 'roof' ? cap.mat : roof.mat, swAt(F, 0, H, -t), swAt(F, L, H, -t), swAt(F, L, H + par, -t), swAt(F, 0, H + par, -t), F.N.map((x) => -x));
      // coping: a lip over the outer face and the top of the wall
      mb.quad(cap.key, cap.mat, swAt(F, -0.05, H + par, 0.06), swAt(F, L + 0.05, H + par, 0.06), swAt(F, L + 0.05, H + par, -t - 0.02), swAt(F, -0.05, H + par, -t - 0.02), [0, 1, 0]);
      mb.quad(cap.key, cap.mat, swAt(F, -0.05, H + par - 0.14, 0.06), swAt(F, L + 0.05, H + par - 0.14, 0.06), swAt(F, L + 0.05, H + par, 0.06), swAt(F, -0.05, H + par, 0.06), F.N);
      mb.quad(cap.key, cap.mat, swAt(F, -0.05, H + par - 0.14, 0), swAt(F, L + 0.05, H + par - 0.14, 0), swAt(F, L + 0.05, H + par - 0.14, 0.06), swAt(F, -0.05, H + par - 0.14, 0.06), [0, -1, 0]);
    }
  }
}
/** rooftop plant: AC units, a stair bulkhead, a water tank, vents */
function swRoofPlant(mb, rnd, x0, z0, x1, z1, y, M, n = 4) {
  for (let i = 0; i < n; i++) {
    const x = swLerp(x0, x1, rnd()), z = swLerp(z0, z1, rnd()), w = 1.0 + rnd() * 0.6;
    mb.box(M.cond.key, M.cond.mat, [x - w / 2, y, z - 0.55], [x + w / 2, y + 0.95, z + 0.55]);
    mb.quad(M.dark.key, M.dark.mat, [x - w * 0.35, y + 0.951, z - 0.4], [x + w * 0.35, y + 0.951, z - 0.4], [x + w * 0.35, y + 0.951, z + 0.4], [x - w * 0.35, y + 0.951, z + 0.4], [0, 1, 0]);
  }
}
/** the materials a building uses, as {key, mat} pairs (the key keeps builder buckets apart per colour) */
function swM(key, color, o) { return { key: key + (color ?? '') + (o ? JSON.stringify(o) : ''), mat: sw(key, color, o) }; }
/** vertical neon letters down a pylon face, each centred at x, from yTop down */
function swNeonV(word, x, yTop, z, size, step, o = {}) {
  const P = [];
  [...word].forEach((ch, i) => { if (ch !== ' ') P.push(text(ch, { size, depth: o.depth ?? 0.12, font: 'din', align: 'center', seg: 3, bevel: 0 }).at(x, yTop - (i + 1) * step, z).mat(...sw(o.key ?? 'neon', o.color))); });
  return P;
}
/** horizontal sign letters */
function swSignText(word, x, y, z, size, o = {}) {
  return (o.serif ? text(word, { size, depth: o.depth ?? 0.06, font: 'serif', align: 'center', spacing: o.spacing, seg: 3, bevel: 0 }) : text(word, { size, depth: o.depth ?? 0.06, font: 'din', align: 'center', spacing: o.spacing, seg: 3, bevel: 0 })).rot(0, o.ry ?? 0, 0).at(x, y, z).mat(...sw(o.key ?? 'neon', o.color));
}

/** a grid of punched windows along a face: windows `ww` wide, centred in `bay` metre bays, on floors from g */
function swGrid(L, floors, g, fh, bay, ww, wh, sill, skip = () => false, margin = 0) {
  const n = Math.max(1, Math.floor((L - 2 * margin) / bay)), m0 = (L - n * bay) / 2;
  const bands = [];
  for (let f = 0; f < floors; f++) {
    const v0 = g + f * fh + sill, open = [];
    for (let i = 0; i < n; i++) if (!skip(f, i, n)) { const c = m0 + (i + 0.5) * bay; open.push([c - ww / 2, c + ww / 2]); }
    bands.push({ v0, v1: v0 + wh, open });
  }
  return { bands, pitch: bay, u0: m0 + bay / 2 - ww / 2 };
}

/**
 * A plain side or back wall, dressed (never in the far version): a surround round each window, a base course, a line at
 * each floor, shallow piers between the windows, a rainwater pipe at each end from a scupper head, a cooler hung out of
 * some of the windows, meters, louvres, and at a back door a steel frame and a lamp. Nothing stands out past 0.45 m.
 */
function swDress(mb, F, H, bands, o = {}) {
  const r = rand(o.seed ?? 7), T = swM('trim'), P = swM('concrete'), C = swM('condenser'), K = swM('darkframe'), G = swM('gutter'), L = F.L;
  const open = bands.flatMap((b) => b.open.map(([a, c, k]) => ({ a, c, k, v0: b.v0, v1: b.v1 }))), doors = open.filter((q) => q.k === 'door'), wins = open.filter((q) => !q.k);
  // base course, broken at the doors
  let u = 0;
  for (const q of [...doors].sort((p, q2) => p.a - q2.a)) { if (q.a - 0.12 > u) swProud(mb, F, u, q.a - 0.12, 0, 0.5, 0, 0.05, P); u = q.c + 0.12; }
  if (L - u > 0.1) swProud(mb, F, u, L, 0, 0.5, 0, 0.05, P);
  for (const v of o.lines ?? []) swProud(mb, F, 0, L, v, v + 0.16, 0, 0.07, T);
  for (const q of wins) {
    if (o.surround !== false) { for (const [a, c] of [[q.a - 0.1, q.a], [q.c, q.c + 0.1]]) swProud(mb, F, a, c, q.v0, q.v1, 0, 0.045, T); swProud(mb, F, q.a - 0.16, q.c + 0.16, q.v1, q.v1 + 0.15, 0, 0.075, T); }
    if (r() < (o.ac ?? 0.16) && q.v1 - q.v0 < 2) {
      const m = (q.a + q.c) / 2, w = Math.min(0.33, (q.c - q.a) / 2 - 0.05), v = q.v0 + 0.02;
      swProud(mb, F, m - w, m + w, v, v + 0.42, -0.12, 0.4, C);
      for (let k = 0; k < 4; k++) swProud(mb, F, m - w + 0.05, m + w - 0.05, v + 0.07 + k * 0.085, v + 0.1 + k * 0.085, 0.4, 0.41, K, false);
    }
  }
  // piers, in the gaps the windows leave all the way up
  if (o.piers !== false) for (let x = 2.4; x < L - 2; x += o.pier ?? 4.6) {
    let at = null;
    for (const d of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) if (!open.some((q) => x + d > q.a - 0.42 && x + d < q.c + 0.42)) { at = x + d; break; }
    if (at !== null) swProud(mb, F, at - 0.17, at + 0.17, 0.5, H - 0.35, 0, 0.055, o.wall ?? T);
  }
  for (const x of [0.42, L - 0.42]) if (!open.some((q) => x > q.a - 0.25 && x < q.c + 0.25)) { swProud(mb, F, x - 0.055, x + 0.055, 0.1, H - 0.75, 0.02, 0.13, G, false); swProud(mb, F, x - 0.17, x + 0.17, H - 0.78, H - 0.45, 0, 0.2, G); for (const v of [1.4, H * 0.55]) swProud(mb, F, x - 0.09, x + 0.09, v, v + 0.05, 0, 0.14, G); }
  for (const q of doors) {
    for (const [a, c, v0, v1] of [[q.a - 0.08, q.a, 0, q.v1], [q.c, q.c + 0.08, 0, q.v1], [q.a - 0.08, q.c + 0.08, q.v1, q.v1 + 0.09]]) swProud(mb, F, a, c, v0, v1, 0, 0.04, K);
    const m = (q.a + q.c) / 2;
    swProud(mb, F, m - 0.14, m + 0.14, q.v1 + 0.3, q.v1 + 0.46, 0, 0.2, K); swProud(mb, F, m - 0.1, m + 0.1, q.v1 + 0.26, q.v1 + 0.31, 0.03, 0.18, swM('lightwarm'));
  }
  for (const v of o.louvres ?? []) for (let x = 2.2; x < L - 1.5; x += 3.7) { swProud(mb, F, x, x + 0.9, v, v + 0.6, 0, 0.05, C); for (let k = 0; k < 5; k++) swProud(mb, F, x + 0.06, x + 0.84, v + 0.07 + k * 0.1, v + 0.11 + k * 0.1, 0.05, 0.06, K, false); }
  // meters and the conduit up from them; a louvre or two high up
  if (o.meters) { const n = o.meters, x0 = Math.min(L - 0.5 * n - 0.6, 1.1); if (!open.some((q) => q.v0 < 1.9 && q.c > x0 - 0.2 && q.a < x0 + n * 0.45)) { for (let i = 0; i < n; i++) { swProud(mb, F, x0 + i * 0.42, x0 + 0.32 + i * 0.42, 1.15, 1.65, 0, 0.15, C); swProud(mb, F, x0 + 0.08 + i * 0.42, x0 + 0.24 + i * 0.42, 1.35, 1.52, 0.15, 0.21, K); } swProud(mb, F, x0 - 0.05, x0 + n * 0.42, 1.75, 1.83, 0, 0.08, C); swProud(mb, F, x0, x0 + 0.06, 1.83, H - 0.5, 0, 0.07, C); } }
}

/** a hipped roof over [x0,x1]x[z0,z1] at height y (eaves `over` beyond the walls), ridge along the longer side */
function swHip(mb, x0, z0, x1, z1, y, h, over, roof, fascia) {
  x0 -= over; x1 += over; z0 -= over; z1 += over;
  const alongX = x1 - x0 >= z1 - z0, r = (alongX ? z1 - z0 : x1 - x0) / 2, Y = y + h;
  const k = roof.key, M = roof.mat;
  if (alongX) {
    const zc = (z0 + z1) / 2, a = [x0 + r, Y, zc], b = [x1 - r, Y, zc];
    mb.quad(k, M, [x0, y, z1], [x1, y, z1], b, a, [0, 1, 1]);
    mb.quad(k, M, [x1, y, z0], [x0, y, z0], a, b, [0, 1, -1]);
    mb.tri(k, M, [x0, y, z0], [x0, y, z1], a, [-1, 1, 0]);
    mb.tri(k, M, [x1, y, z1], [x1, y, z0], b, [1, 1, 0]);
  } else {
    const xc = (x0 + x1) / 2, a = [xc, Y, z0 + r], b = [xc, Y, z1 - r];
    mb.quad(k, M, [x1, y, z0], [x1, y, z1], b, a, [1, 1, 0]);
    mb.quad(k, M, [x0, y, z1], [x0, y, z0], a, b, [-1, 1, 0]);
    mb.tri(k, M, [x0, y, z0], [x1, y, z0], a, [0, 1, -1]);
    mb.tri(k, M, [x1, y, z1], [x0, y, z1], b, [0, 1, 1]);
  }
  // fascia boards and the soffit under the eaves
  const t = 0.22, f = fascia;
  mb.quad(f.key, f.mat, [x0, y - t, z1], [x1, y - t, z1], [x1, y, z1], [x0, y, z1], [0, 0, 1]);
  mb.quad(f.key, f.mat, [x0, y - t, z0], [x1, y - t, z0], [x1, y, z0], [x0, y, z0], [0, 0, -1]);
  mb.quad(f.key, f.mat, [x0, y - t, z0], [x0, y - t, z1], [x0, y, z1], [x0, y, z0], [-1, 0, 0]);
  mb.quad(f.key, f.mat, [x1, y - t, z0], [x1, y - t, z1], [x1, y, z1], [x1, y, z0], [1, 0, 0]);
  mb.quad(f.key, f.mat, [x0, y - t, z0], [x1, y - t, z0], [x1, y - t, z1], [x0, y - t, z1], [0, -1, 0]);
}
/** a railing along a face: posts every `step`, a top rail and a mid rail, standing at height y, `out` from the wall */
function swRailF(mb, F, u0, u1, y, out, m, o = {}) {
  const h = o.h ?? 1.0, step = o.step ?? 1.5, w = o.w ?? 0.04;
  swSlab(mb, F, u0, u1, y + h - w, w, out + w / 2, m, out - w / 2);
  if (o.mid !== false) swSlab(mb, F, u0, u1, y + 0.12, w * 0.8, out + w / 2, m, out - w / 2);
  const n = Math.max(1, Math.round((u1 - u0) / step));
  for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; swProud(mb, F, u - w / 2, u + w / 2, y, y + h - w, out - w / 2, out + w / 2, m, false); }
  if (o.bars) for (let u = u0 + o.bars; u < u1 - 0.05; u += o.bars) swProud(mb, F, u - 0.012, u + 0.012, y + 0.12, y + h - w, out - 0.012, out + 0.012, m, false);
}
/** an arched opening's head: the wall between the semicircle and the band top, the curved soffit, and the glass fan */
function swArchHead(mb, F, u0, u1, vs, vtop, depth, wall, glass, seg = 6) {
  const r = (u1 - u0) / 2, c = (u0 + u1) / 2;
  let prev = null;
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI - (Math.PI * i) / seg, u = c + Math.cos(a) * r, v = vs + Math.sin(a) * r;
    if (prev) {
      const [pu, pv] = prev;
      mb.quad(wall.key, wall.mat, swAt(F, pu, pv), swAt(F, u, v), swAt(F, u, vtop), swAt(F, pu, vtop), F.N);
      mb.quad(wall.key, wall.mat, swAt(F, pu, pv), swAt(F, u, v), swAt(F, u, v, -depth), swAt(F, pu, pv, -depth), [0, -1, 0]);
    }
    prev = [u, v];
  }
}
/** a striped canvas awning over an opening: sloped top and a valance, in alternating colours */
function swAwning(mb, F, u0, u1, y, out, drop, c1, c2, stripes = 6) {
  for (let i = 0; i < stripes; i++) {
    const a = u0 + ((u1 - u0) * i) / stripes, b = u0 + ((u1 - u0) * (i + 1)) / stripes, m = i % 2 ? c2 : c1;
    mb.quad(m.key, m.mat, swAt(F, a, y, 0), swAt(F, b, y, 0), swAt(F, b, y - drop, out), swAt(F, a, y - drop, out), [F.N[0], 1, F.N[2]]);
    mb.quad(m.key, m.mat, swAt(F, a, y - drop - 0.3, out), swAt(F, b, y - drop - 0.3, out), swAt(F, b, y - drop, out), swAt(F, a, y - drop, out), F.N);
  }
  const negU = F.U.map((x) => -x);
  mb.tri(c1.key, c1.mat, swAt(F, u0, y, 0), swAt(F, u0, y - drop, out), swAt(F, u0, y - drop - 0.3, out), negU);
  mb.tri(c1.key, c1.mat, swAt(F, u1, y, 0), swAt(F, u1, y - drop, out), swAt(F, u1, y - drop - 0.3, out), F.U);
}
/** the four faces of a rectangular block (front +z first), as swFace objects */
function swRectFaces(x0, z0, x1, z1, y0 = 0) {
  return { front: swFace([x0, z1], [x1, z1], y0), right: swFace([x1, z1], [x1, z0], y0), back: swFace([x1, z0], [x0, z0], y0), left: swFace([x0, z0], [x0, z1], y0) };
}
function swRectPts(x0, z0, x1, z1) { return [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]; }

/** lay out a set of [name, (lod) => parts] builders: each full version at x = i * gap, far versions behind */
function swBuildSet(list, only, o = {}) {
  const gap = o.gap ?? 55;
  list.filter(([n]) => !only || n === only).forEach(([name, fn], i) => {
    const x = i * gap;
    swPlace(group(...fn(false)), name, x, 0, { ao: o.ao ?? { size: 1024, maxDist: 2.5 } });
    if (!only || o.lod) swPlace(group(...fn(true)), name + '_lod', x, -(o.lodGap ?? 45), { kit: 'buildings_lod', ao: false });
  });
  scene({ meta: { kit: 'buildings', objects: SW_PLACED } });
}

/** one opening of a facade (reveals, glass, sill) at its own heights: used for openings shorter than their band */
function swFacadeOpening(mb, F, u0, u1, v0, v1, kind, b, o, W, depth) {
  const g = kind && typeof kind === 'object' ? kind : kind === 'door' ? o.door : b.glass ?? o.glass;
  if (o.flat) { mb.quad(g.key, g.mat, swAt(F, u0, v0), swAt(F, u1, v0), swAt(F, u1, v1), swAt(F, u0, v1), F.N); return; }
  const d = kind && typeof kind === 'object' ? kind.depth ?? 0.12 : depth, rv = o.reveal ?? W, negU = F.U.map((c) => -c);
  mb.quad(rv.key, rv.mat, swAt(F, u0, v0), swAt(F, u0, v0, -d), swAt(F, u0, v1, -d), swAt(F, u0, v1), F.U);
  mb.quad(rv.key, rv.mat, swAt(F, u1, v0), swAt(F, u1, v0, -d), swAt(F, u1, v1, -d), swAt(F, u1, v1), negU);
  mb.quad(rv.key, rv.mat, swAt(F, u0, v0), swAt(F, u1, v0), swAt(F, u1, v0, -d), swAt(F, u0, v0, -d), [0, 1, 0]);
  mb.quad(rv.key, rv.mat, swAt(F, u0, v1), swAt(F, u1, v1), swAt(F, u1, v1, -d), swAt(F, u0, v1, -d), [0, -1, 0]);
  mb.quad(g.key, g.mat, swAt(F, u0, v0, -d), swAt(F, u1, v0, -d), swAt(F, u1, v1, -d), swAt(F, u0, v1, -d), F.N);
  if (o.sill && !kind && v0 > 0.3) {
    const s = o.sill, so = 0.07, e = 0.05;
    mb.quad(s.key, s.mat, swAt(F, u0 - e, v0), swAt(F, u1 + e, v0), swAt(F, u1 + e, v0, so), swAt(F, u0 - e, v0, so), [0, 1, 0]);
    mb.quad(s.key, s.mat, swAt(F, u0 - e, v0 - 0.07, so), swAt(F, u1 + e, v0 - 0.07, so), swAt(F, u1 + e, v0, so), swAt(F, u0 - e, v0, so), F.N);
  }
}

/** a glazed curtain wall: each storey a spandrel band then vision glass (flush), optional proud fins every `fin` m */
function swCurtain(mb, F, y0, floors, fh, glass, span, o = {}) {
  const bands = [];
  for (let f = 0; f < floors; f++) bands.push({ v0: y0 + f * fh + (o.sp ?? 0.9), v1: y0 + (f + 1) * fh, open: [[0, F.L]] });
  const g = swGlassFor(F, o.pane ?? 1.5, 0, y0 - (F.o[1] ?? 0), fh, glass.color, glass.key ?? 'glass');
  // the wall below y0 is someone else's (podium): build only from y0 by using a face raised to y0
  const Fr = { ...F, o: [F.o[0], F.o[1] + y0, F.o[2]] };
  swFacade(mb, Fr, floors * fh, span, bands.map((b) => ({ ...b, v0: b.v0 - y0, v1: b.v1 - y0 })), { flat: true, glass: g });
  if (o.fin) { const n = Math.round(F.L / o.fin); for (let i = 1; i < n; i++) { const u = (F.L * i) / n; swProud(mb, Fr, u - 0.08, u + 0.08, 0, floors * fh, 0, o.finOut ?? 0.45, o.finM ?? span, true); } }
}
