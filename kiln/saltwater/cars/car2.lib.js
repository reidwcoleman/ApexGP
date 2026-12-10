// Saltwater cars, second generation: a subdivision-surface body.
//
// Each car is a coarse control cage (rings of 16 points along the car, from the nose to the tail; the end rings are
// collapsed onto the centre plane so the body closes), smoothed with two levels of Catmull-Clark subdivision.
// Creases (sill, shoulder line, base of the glass, roof rail, cowl, deck edge) keep the crisp character lines real
// cars have; everything else comes out as smooth, reflective panels. Wheel arches are cut into the cage. Lamps, grille,
// plates and shut lines are projected onto the finished surface by raycasting, so they follow its curvature.
// Game frame: metres, y up, the car faces +z, axles at z = +-wb/2.

/** Catmull-Clark on a grid of rings: P[i][j] (rows open at the ends, columns wrap). Creases by row and column
 *  (sharpness per level: 1 = crisp then softened, 2+ = sharp). Returns the subdivided grid. */
function swCCGrid(P, rowS, colS, levels) {
  const avg = (...q) => { const r = [0, 0, 0]; for (const p of q) { r[0] += p[0]; r[1] += p[1]; r[2] += p[2]; } return r.map((v) => v / q.length); };
  const lin = (a, b, wa, wb) => [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
  for (let L = 0; L < levels; L++) {
    const R = P.length, C = P[0].length, w = (j) => (j + C) % C;
    const bnd = (i) => i === 0 || i === R - 1;
    const rs = (i) => bnd(i) || rowS[i] > 0, cs = (j) => colS[j] > 0;
    const F = [];
    for (let i = 0; i < R - 1; i++) { F.push([]); for (let j = 0; j < C; j++) F[i].push(avg(P[i][j], P[i][w(j + 1)], P[i + 1][j], P[i + 1][w(j + 1)])); }
    const N = [];
    for (let i = 0; i < 2 * R - 1; i++) N.push(new Array(2 * C));
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const p = P[i][j];
      // vertex
      let v;
      const rS = rs(i), cS = cs(j) && !bnd(i);
      if (rS && cS) v = p;
      else if (rS) v = [0, 1, 2].map((k) => (P[i][w(j - 1)][k] + P[i][w(j + 1)][k] + 6 * p[k]) / 8);
      else if (cS) v = [0, 1, 2].map((k) => (P[i - 1][j][k] + P[i + 1][j][k] + 6 * p[k]) / 8);
      else {
        const Q = avg(F[i - 1][w(j - 1)], F[i - 1][j], F[i][w(j - 1)], F[i][j]);
        const Rm = avg(P[i - 1][j], P[i + 1][j], P[i][w(j - 1)], P[i][w(j + 1)]).map((x, k) => (x + p[k]) / 2);
        v = [0, 1, 2].map((k) => (Q[k] + 2 * Rm[k] + p[k]) / 4);
      }
      N[2 * i][2 * j] = v;
      // edge around the ring (row i, j -> j+1)
      const q = P[i][w(j + 1)];
      N[2 * i][2 * j + 1] = rS ? avg(p, q) : avg(p, q, F[i - 1][j], F[i][j]);
      // edge along the car (column j, i -> i+1)
      if (i < R - 1) N[2 * i + 1][2 * j] = cs(j) ? avg(p, P[i + 1][j]) : avg(p, P[i + 1][j], F[i][w(j - 1)], F[i][j]);
      if (i < R - 1) N[2 * i + 1][2 * j + 1] = F[i][j];
    }
    const nr = [], nc = [];
    for (let i = 0; i < R; i++) { nr.push(Math.max(0, rowS[i] - 1)); if (i < R - 1) nr.push(0); }
    for (let j = 0; j < C; j++) nc.push(Math.max(0, colS[j] - 1), 0);
    P = N; rowS = nr; colS = nc;
  }
  return P;
}

/** Ray casting against a triangle soup, binned on the plane across the ray axis. */
function swRaycaster(tris) {
  const bins = [new Map(), new Map(), new Map()], cell = 0.08;
  const ax = [[1, 2], [0, 2], [0, 1]];                        // for a ray along x, bin by (y, z) etc.
  tris.forEach((t, id) => {
    for (let a = 0; a < 3; a++) {
      const [p, q] = ax[a];
      const lo = [Math.min(t[0][p], t[1][p], t[2][p]), Math.min(t[0][q], t[1][q], t[2][q])];
      const hi = [Math.max(t[0][p], t[1][p], t[2][p]), Math.max(t[0][q], t[1][q], t[2][q])];
      for (let x = Math.floor(lo[0] / cell); x <= Math.floor(hi[0] / cell); x++) for (let y = Math.floor(lo[1] / cell); y <= Math.floor(hi[1] / cell); y++) {
        const k = x * 100003 + y; let l = bins[a].get(k); if (!l) bins[a].set(k, (l = [])); l.push(id);
      }
    }
  });
  /** first hit along axis a (0 x, 1 y, 2 z) in direction d (+1/-1) from point o; returns the coordinate or null */
  return (o, a, d) => {
    const [p, q] = ax[a];
    const l = bins[a].get(Math.floor(o[p] / cell) * 100003 + Math.floor(o[q] / cell));
    if (!l) return null;
    let best = null;
    for (const id of l) {
      const [A, B, Cc] = tris[id];
      // barycentric in the (p, q) plane
      const v0p = B[p] - A[p], v0q = B[q] - A[q], v1p = Cc[p] - A[p], v1q = Cc[q] - A[q], v2p = o[p] - A[p], v2q = o[q] - A[q];
      const den = v0p * v1q - v1p * v0q;
      if (Math.abs(den) < 1e-12) continue;
      const s = (v2p * v1q - v1p * v2q) / den, t = (v0p * v2q - v2p * v0q) / den;
      if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
      const h = A[a] + s * (B[a] - A[a]) + t * (Cc[a] - A[a]);
      if (best === null || (d < 0 ? h > best : h < best)) best = h;
    }
    return best;
  };
}

/** A decal: a rounded-rect grid in the plane across axis `a`, centred at (cp, cq), size (wp, wq), corner radius r,
 *  projected onto the body along a (from the side d points away from), lifted `lift` off the surface. */
function swDecal(cast, a, d, cp, cq, wp, wq, lift, o = {}) {
  const np = o.np ?? 6, nq = o.nq ?? 4, r = Math.min(o.r ?? 0, wp / 2, wq / 2);
  const ax = [[1, 2], [0, 2], [0, 1]][a], [p, q] = ax;
  const pos = [], idx = [];
  const far = d * 50;
  for (let i = 0; i <= np; i++) for (let k = 0; k <= nq; k++) {
    let s = i / np - 0.5, t = k / nq - 0.5;
    // pull the corners in: a superellipse-ish rounded rectangle
    if (r > 0) { const ex = Math.max(0, Math.abs(s) * wp - (wp / 2 - r)), ey = Math.max(0, Math.abs(t) * wq - (wq / 2 - r)); if (ex > 0 && ey > 0) { const l = Math.hypot(ex, ey), f = r / Math.max(r, l); s = Math.sign(s) * ((wp / 2 - r) + ex * f) / wp; t = Math.sign(t) * ((wq / 2 - r) + ey * f) / wq; } }
    const P = [0, 0, 0]; P[p] = cp + s * wp + (o.skew ? o.skew * (t + 0.5) * wq : 0); P[q] = cq + t * wq; P[a] = far;
    let h = cast(P, a, -d);
    if (h === null) h = o.fallback ?? null;
    if (h === null) return null;
    P[a] = h + d * lift; pos.push(P);
  }
  for (let i = 0; i < np; i++) for (let k = 0; k < nq; k++) {
    const A = i * (nq + 1) + k, B = A + nq + 1;
    idx.push(A, B, B + 1, A, B + 1, A + 1);
  }
  // face it outward (along d on axis a)
  const e1 = pos[nq + 1].map((v, m) => v - pos[0][m]), e2 = pos[1].map((v, m) => v - pos[0][m]);
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (n[a] * d < 0) for (let k = 0; k < idx.length; k += 3) { const tmp = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = tmp; }
  return polys(pos, idx, { crease: 60 });
}

function swCar2(type, S) {
  const L = S.L, W = S.W, hw0 = W / 2, wb = S.wb, wr = S.wr, tw = S.tw ?? 0.24, fo = S.fo ?? (L - wb) / 2;
  const front = wb / 2 + fo, zc = (u) => front - u * L, uOf = (z) => (front - z) / L;
  const zF = wb / 2, zR = -wb / 2;
  const top = swCurve(S.top), belt = swCurve(S.belt), hwF = swCurve(S.hw), gwF = swCurve(S.gw ?? [[0, 0.86], [1, 0.86]]);
  const ride = S.ride ?? 0.16;
  const bot = swCurve(S.bot ?? [[0, ride + 0.12], [0.04, ride + 0.05], [0.14, ride], [0.86, ride], [0.95, ride + 0.06], [1, ride + 0.16]]);
  const archR = wr + (S.archGap ?? 0.045);
  const wheelX = hw0 - tw / 2 - (S.inset ?? 0.03);
  const tubIn = wheelX - tw / 2 - 0.08;
  const boxy = S.boxy ?? 0;                                   // 0 smooth modern .. 1 slab-sided (vans, jeeps)

  // ---- stations: the ends, the arches (five rings across each), the glass edges and pillars
  const us = [0, 0.006, 0.03, 0.075, 0.5, 0.925, 0.97, 0.994, 1];
  for (const zw of [zF, zR]) for (const k of [-1.18, -1, -0.62, 0, 0.62, 1, 1.18]) us.push(uOf(zw - k * archR));
  const glassU = [S.ws[0], S.ws[1], S.ws[1] + (S.aPillar ?? 0.014), S.bl[0] - (S.cPillar ?? 0.03), S.bl[0], S.bl[1], ...(S.pillars ?? []).flat()];
  us.push(...glassU, (S.ws[1] + S.bl[0]) / 2);
  if (S.bed) us.push(S.bed[0], S.bed[0] + 0.01, S.bed[1] - 0.01, S.bed[1]);
  const U = [...new Set(us.map((u) => +swClamp(u).toFixed(4)))].sort((a, b) => a - b).filter((u, i, a) => i === 0 || u - a[i - 1] > 0.0045 || u === 1);
  if (U[U.length - 1] !== 1) U.push(1);
  const rowCrease = U.map((u) => (Math.abs(u - S.ws[0]) < 1e-3 ? 1 : Math.abs(u - S.bl[1]) < 1e-3 && !S.longRoof ? 1 : Math.abs(u - 0.03) < 1e-3 || Math.abs(u - 0.97) < 1e-3 ? (S.endSharp ?? 2) : 0));

  // ---- one ring: 9 points up the right side (bottom centre .. top centre), mirrored
  const HALF = 9;
  function ring(u) {
    const z = zc(u), end = u <= 0 || u >= 1;
    const hw = hw0 * hwF(u);
    const yb = bot(u), yBelt = belt(u), yTop = Math.max(top(u), yBelt + 0.02);
    let archY = -1;
    for (const zw of [zF, zR]) { const dz = Math.abs(z - zw); if (dz < archR * 1.001) archY = Math.max(archY, wr + Math.sqrt(Math.max(0, archR * archR - dz * dz))); }
    const inArch = archY > 0;
    archY = Math.min(archY, yBelt - 0.16);
    const gh = Math.max(0, yTop - yBelt - (S.crown ?? 0.05)), g = swSmooth(0, 0.3, gh);
    const shoulderY = Math.max(yb + 0.24, yBelt - (S.shoulderDrop ?? 0.11));
    const tuck = (S.tuck ?? 0.05) * (1 - boxy);
    const P = [];
    P.push([0, yb]);
    P.push(inArch ? [Math.min(tubIn, hw * 0.8), archY - 0.03] : [Math.min(tubIn, hw * 0.8), yb]);
    let y2 = yb + 0.07, y3 = swLerp(yb + 0.07, shoulderY, 0.45), y4 = shoulderY;
    if (inArch) { y2 = Math.max(y2, archY); y3 = Math.max(y3, y2 + 0.05); y4 = Math.max(y4, y3 + 0.05); }
    P.push([hw * (1 - tuck * 0.7), y2]);
    P.push([hw * (1 - tuck * 0.12), y3]);
    P.push([hw, y4]);
    P.push([hw * (0.985 - 0.012 * (1 - boxy)), yBelt]);
    // the greenhouse: tumblehome up to the roof rail
    const xr = swLerp(hw * 0.93, Math.max(0.05, hw * gwF(u)), g);
    P.push([xr, yBelt + gh * g + (1 - g) * 0.015]);
    P.push([xr * (0.56 + 0.2 * boxy), swLerp(yBelt + gh * g, yTop, 0.86 + 0.1 * boxy)]);
    P.push([0, yTop]);
    // the ends close onto the centre plane
    const sx = end ? 0 : 1;
    // the fascia: the bumper face stands most forward at ~30% of the height, the chin tucks under, the hood edge rolls back
    const ew = u < 0.08 ? 1 - u / 0.08 : u > 0.92 ? -(1 - (1 - u) / 0.08) : 0;
    const prof = (t) => (S.chin ?? 0.06) * Math.pow(swClamp(1 - t / 0.3), 2) + (S.rake ?? 0.1) * Math.pow(swClamp((t - 0.3) / 0.7), 1.5);
    return { P: P.map(([x, y]) => [x * sx, y, z - ew * prof(swClamp((y - yb) / Math.max(0.1, yTop - yb)))]), z, hw, yBelt, yTop, gh, xr, yb, archY: inArch ? archY : null };
  }
  const H = U.map(ring);
  const cage = H.map((h) => [...h.P, ...h.P.slice(1, HALF - 1).reverse().map(([x, y, z]) => [-x, y, z])]);
  const C = cage[0].length;                                      // 16
  const hc = (j) => (j < HALF ? j : C - j);
  // column creases: sill (1), shoulder line, base of the glass (2), roof rail (1)
  const colSharp = [0, 2, 2, S.bumperSharp ?? 1, S.shoulderSharp ?? 2, 2, 2, boxy, 0];
  const colCrease = Array.from({ length: C }, (_, j) => colSharp[hc(j)]);
  const LV = 2, k4 = 1 << LV;
  const G = swCCGrid(cage, rowCrease, colCrease, LV);
  const GR = G.length, GC = G[0].length;

  // ---- tag every cage face; the fine faces inherit
  const inR = (v, r) => r && v >= r[0] && v <= r[1];
  const tagCage = (i, j) => {
    const u = (U[i] + U[i + 1]) / 2, q = Math.min(hc(j), hc((j + 1) % C));
    const arch = H[i].archY !== null && H[i + 1].archY !== null;
    if (q === 0) return arch ? 'tub' : null;                         // the flat underside: one panel below instead
    if (q === 1) return arch ? 'tub' : 'under';
    if (q <= 4) {
      if (S.twoTone && inR(u, S.twoTone.u) && q >= 3) return 'two';
      return 'paint';
    }
    if (S.bed && u > S.bed[0] + 0.001 && u < S.bed[1] - 0.001 && q >= 5) return null;
    const gh = Math.min(H[i].gh, H[i + 1].gh);
    if (q === 5) {
      if (gh > 0.12 && u > S.ws[0] + (S.aFoot ?? 0.03) && u < S.bl[0] - 0.001) {
        if ((S.pillars ?? []).some((r) => u > r[0] && u < r[1])) return S.blackPillars === false ? 'paint' : 'black';
        if (u > S.bl[0] - (S.cPillar ?? 0.03)) return 'paint';
        return 'glass';
      }
      return 'paint';
    }
    if (inR(u, [S.ws[0], S.ws[1]]) || inR(u, [S.bl[0], S.bl[1]])) return 'glass';
    if (S.blackRoof && u > S.ws[1] && u < S.bl[0]) return 'black';
    return 'paint';
  };
  const M = {
    paint: sw('paint', S.color ?? '#8f1c1c'), two: sw('paint2', S.color2 ?? '#f0f0ee'), black: sw('blackgloss'), under: sw('plastic', '#1b1c1e'), tub: sw('plastic', '#101112'),
    chrome: sw('chrome'), trim: sw('plastic'), mesh: sw('mesh'), seam: sw('seam'),
  };
  const groups = new Map(), tris = [];
  for (let i = 0; i < GR - 1; i++) for (let j = 0; j < GC; j++) {
    const key = tagCage(Math.floor(i / k4), Math.floor(j / k4));
    if (key == null) continue;
    let g = groups.get(key); if (!g) groups.set(key, (g = { pos: [], idx: [] }));
    const a = G[i][j], b = G[i + 1][j], c = G[i + 1][(j + 1) % GC], d = G[i][(j + 1) % GC], n = g.pos.length;
    g.pos.push(a, b, c, d); g.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    if (key !== 'glass') tris.push([a, b, c], [a, c, d]);
  }
  const part = (key, mat) => { const g = groups.get(key); return g ? polys(g.pos, g.idx, { crease: 50 }).mat(...mat) : null; };
  const bodyParts = ['paint', 'two', 'black', 'under', 'tub'].map((k) => part(k, M[k])).filter(Boolean);
  // the floor pan: one flat panel between the sills (the subdivided underside is never seen)
  { const zf = zc(0.06), zr2 = zc(0.94), y = ride + 0.01, x = tubIn * 0.98; bodyParts.push(polys([[-x, y, zf], [x, y, zf], [x, y, zr2], [-x, y, zr2]], [0, 2, 1, 0, 3, 2], { crease: 10 }).mat(...M.under)); }
  const glass = group(part('glass', sw('cglass')) ?? box([0.01, 0.01, 0.01]));
  const cast = swRaycaster(tris);
  const det = [];

  // surface helpers: x of the right side at (y, z); y of the top at (x, z); z of the nose / tail face at (x, y)
  const sideX = (y, z) => cast([5, y, z], 0, -1);
  const topY = (x, z) => cast([x, 9, z], 1, -1);
  const noseZ = (x, y) => cast([x, y, 20], 2, -1), tailZ = (x, y) => cast([x, y, -20], 2, 1);
  const mid = ring((S.ws[1] + S.bl[0]) / 2);
  const yNose = (f) => swLerp(bot(0.02), top(0.02), f), yTail = (f) => swLerp(bot(0.98), top(0.98), f);

  // ---- front: headlamps (housing, reflectors, projector, LED brow, indicator), grille, intake, plate
  const Fh = S.face?.head ?? {};
  const hY = Fh.f ? yNose((Fh.f[0] + Fh.f[1]) / 2) : yNose(Fh.y ?? 0.7), hH = Fh.f ? Math.max(0.07, (yNose(Fh.f[1]) - yNose(Fh.f[0])) * 0.8) : Fh.h ?? 0.13, hW = Fh.w ?? W * 0.2, hX = hw0 * hwF(0.03) - hW / 2 - (Fh.edge ?? 0.06);
  for (const s of [1, -1]) {
    const cx = s * hX;
    const add = (p, mat) => { if (p) det.push(p.mat(...mat)); };
    add(swDecal(cast, 2, 1, cx, hY, hW + 0.03, hH + 0.03, 0.004, { r: hH * (Fh.round ?? 0.35), skew: (Fh.slant ?? 0.04) * s }), M.black);
    add(swDecal(cast, 2, 1, cx - s * hW * 0.18, hY - hH * 0.05, hW * 0.3, hH * 0.62, 0.009, { r: hH * 0.3, np: 4, nq: 4 }), M.chrome);
    add(swDecal(cast, 2, 1, cx + s * hW * 0.18, hY - hH * 0.05, hW * 0.3, hH * 0.62, 0.009, { r: hH * 0.3, np: 4, nq: 4 }), M.chrome);
    add(swDecal(cast, 2, 1, cx + s * hW * 0.18, hY - hH * 0.05, hW * 0.12, hH * 0.32, 0.013, { r: hH * 0.16, np: 3, nq: 3 }), sw('light'));
    add(swDecal(cast, 2, 1, cx, hY + hH * 0.38, hW * 0.92, hH * 0.13, 0.012, { r: 0.01, np: 6, nq: 1, skew: (Fh.slant ?? 0.04) * s * 0.3 }), sw('led'));
    add(swDecal(cast, 2, 1, cx + s * (hW * 0.44), hY - hH * 0.1, hW * 0.1, hH * 0.55, 0.012, { np: 2, nq: 3 }), sw('lighto'));
    // fog lamp low in the bumper
    if (!S.noFog) add(swDecal(cast, 2, 1, s * hw0 * 0.68, yNose(0.24), 0.12, 0.06, 0.006, { r: 0.025, np: 3, nq: 2 }), sw('housing'));
  }
  if (S.grilleBox !== null) {
    const Gb = S.grilleBox ?? {}, gw = Gb.w ?? W * 0.36, gh2 = Gb.h ?? 0.13, gy = Gb.y ?? yNose(0.55);
    const surround = S.chrome || Gb.chrome ? M.chrome : M.black;
    const p1 = swDecal(cast, 2, 1, 0, gy, gw + 0.05, gh2 + 0.05, 0.005, { r: Math.min(0.04, gh2 / 2.5), np: 8, nq: 3 }); if (p1) det.push(p1.mat(...surround));
    const p2 = swDecal(cast, 2, 1, 0, gy, gw, gh2, 0.01, { r: Math.min(0.03, gh2 / 3), np: 8, nq: 3 }); if (p2) det.push(p2.mat(...M.mesh));
    for (let k = 1; k < (Gb.bars ?? 0); k++) { const p = swDecal(cast, 2, 1, 0, gy - gh2 / 2 + (gh2 * k) / Gb.bars, gw * 0.96, 0.012, 0.016, { np: 8, nq: 1 }); if (p) det.push(p.mat(...M.chrome)); }
  }
  { const p = swDecal(cast, 2, 1, 0, yNose(S.intakeF ?? 0.22), W * (S.intakeW ?? 0.5), S.intakeH ?? 0.1, 0.006, { r: 0.035, np: 8, nq: 2 }); if (p) det.push(p.mat(...M.mesh)); }
  const plate = (dir) => {
    const y = dir > 0 ? yNose(S.plateF ?? 0.38) : yTail(S.plateRf ?? 0.42), z0 = dir > 0 ? noseZ(0, y) : tailZ(0, y);
    if (z0 === null) return;
    const z = z0 + dir * 0.012;
    det.push(box([0.52, 0.12, 0.008], { r: 0.008, rseg: 1 }).mat(...sw('plate')).at(0, y, z));
    for (let c = 0; c < 7; c++) if (c !== 3) det.push(box([0.034, 0.058, 0.002], { r: 0 }).mat(...sw('darkframe')).at(-0.165 + c * 0.055, y - 0.008, z + dir * 0.005));
    det.push(box([0.3, 0.012, 0.002], { r: 0 }).mat(...sw('plateink')).at(0, y + 0.04, z + dir * 0.005));
  };
  plate(1); plate(-1);

  // ---- rear: tail lamps (dark lens, lit LED strips, reverse and indicator), the garnish, a diffuser, exhausts
  const Ft = S.face?.tail ?? {};
  const tY = Ft.f ? yTail((Ft.f[0] + Ft.f[1]) / 2) : yTail(Ft.y ?? 0.72), tH = Ft.f ? Math.max(0.07, (yTail(Ft.f[1]) - yTail(Ft.f[0])) * 0.8) : Ft.h ?? 0.12, tWd = Ft.w ?? W * 0.22, tX = hw0 * hwF(0.97) - tWd / 2 - (Ft.edge ?? 0.05);
  for (const s of [1, -1]) {
    const cx = s * tX, add = (p, mat) => { if (p) det.push(p.mat(...mat)); };
    add(swDecal(cast, 2, -1, cx, tY, tWd + 0.02, tH + 0.02, 0.004, { r: tH * 0.25 }), M.black);
    add(swDecal(cast, 2, -1, cx, tY, tWd, tH, 0.008, { r: tH * 0.25 }), sw('lensred'));
    add(swDecal(cast, 2, -1, cx, tY + tH * 0.28, tWd * 0.9, tH * 0.16, 0.012, { np: 6, nq: 1 }), sw('lightr'));
    add(swDecal(cast, 2, -1, cx, tY - tH * 0.12, tWd * 0.9, tH * 0.12, 0.012, { np: 6, nq: 1 }), sw('lightr'));
    add(swDecal(cast, 2, -1, cx - s * tWd * 0.32, tY - tH * 0.3, tWd * 0.22, tH * 0.2, 0.012, { np: 2, nq: 1 }), sw('lightrev'));
    add(swDecal(cast, 2, -1, cx + s * tWd * 0.36, tY - tH * 0.3, tWd * 0.16, tH * 0.2, 0.012, { np: 2, nq: 1 }), sw('lighto'));
  }
  if (Ft.bar) { const p = swDecal(cast, 2, -1, 0, tY + tH * 0.28, (tX - tWd / 2) * 2 + 0.02, tH * 0.12, 0.011, { np: 10, nq: 1 }); if (p) det.push(p.mat(...sw('lightr'))); }
  else { const p = swDecal(cast, 2, -1, 0, tY, Math.max(0.1, (tX - tWd / 2) * 2 - 0.04), 0.04, 0.006, { np: 8, nq: 1 }); if (p) det.push(p.mat(...(S.chrome ? M.chrome : M.black))); }
  { const p = swDecal(cast, 2, -1, 0, yTail(0.12), W * 0.62, 0.12, 0.005, { r: 0.02, np: 8, nq: 2 }); if (p) det.push(p.mat(...M.under)); }
  for (const x of S.exhausts ?? [hw0 * 0.55]) { const y = bot(0.99) + 0.05, z = tailZ(x, y + 0.08) ?? zc(1); det.push(cyl(0.038, 0.18, { open: true, seg: 14 }).rot(90, 0, 0).mat(...M.chrome).at(x, y, z + 0.02)); }

  // ---- sides: door shut lines, handles, mirrors, a black trim along the base of the side glass
  const groove = (pts) => swStrip(pts, 0.008, () => [0, 0, 1]).mat(...M.seam);
  const grooveX = (pts) => swStrip(pts, 0.009, () => [0, 0, 1]).mat(...M.seam);
  const doorTop = (u) => belt(u) - 0.015, doorBot = (u) => bot(u) + 0.08;
  for (const s of [1, -1]) {
    for (const u of S.doors ?? []) {
      const z = zc(u), pts = [];
      for (let k = 0; k <= 26; k++) { const y = swLerp(doorBot(u), doorTop(u), k / 26), x = Math.max(sideX(y, z) ?? -1, sideX(y, z + 0.004) ?? -1, sideX(y, z - 0.004) ?? -1); if (x > 0) pts.push([s * (x + 0.0045), y, z]); }
      if (pts.length > 3) det.push(groove(pts));
    }
    for (const u of S.handles ?? [S.ws[1] + 0.08]) {
      const z = zc(u), y = belt(u) - 0.1, x = sideX(y, z);
      if (x !== null) det.push(box([0.025, 0.028, 0.16], { r: 0.01, rseg: 1 }).mat(...(S.chrome ? M.chrome : M.paint)).at(s * (x + 0.012), y, z), box([0.004, 0.035, 0.18], { r: 0 }).mat(...M.black).at(s * (x + 0.002), y, z));
    }
    // mirror on a black sail at the front of the side glass
    {
      const u = S.ws[1] + 0.02, z = zc(u), y = belt(u) + 0.07, x = sideX(belt(u) - 0.02, z) ?? hw0;
      det.push(box([0.07, 0.07, 0.11], { r: 0.02, rseg: 1 }).mat(...M.black).at(s * (x + 0.02), belt(u) + 0.02, z - 0.02));
      det.push(sphere(0.1, { seg: 10 }).scale(1.05, 0.62, 0.55).mat(...M.paint).at(s * (x + 0.12), y, z - 0.04));
      det.push(box([0.006, 0.09, 0.16], { r: 0.01, rseg: 1 }).mat(...sw('chrome')).at(s * (x + 0.12), y, z - 0.095));
      det.push(box([0.08, 0.012, 0.012], { r: 0 }).mat(...sw('lighto')).at(s * (x + 0.15), y - 0.035, z + 0.005));
    }
    // window base trim: along the belt between the pillars
    {
      const pts = [];
      for (let u = S.ws[1] + 0.006; u <= S.bl[0] - 0.006 + 1e-6; u += 0.012) { const z = zc(u), y = belt(u) + 0.004, x = sideX(belt(u) - 0.004, z); if (x !== null) pts.push([s * (x + 0.006), y, z]); }
      if (pts.length > 2) det.push(swStrip(pts, 0.02, () => [0, 1, 0]).mat(...(S.chrome || S.chromeTrim ? M.chrome : M.black)));
    }
    // a black rocker strip along the sill
    {
      const pts = [];
      for (let u = 0.2; u <= 0.8; u += 0.02) { const z = zc(u); if (H.some((h) => h.archY !== null && Math.abs(h.z - z) < archR * 1.05)) continue; const y = bot(u) + 0.1, x = sideX(y, z); if (x !== null) pts.push([s * (x + 0.007), y, z]); }
      if (pts.length > 2) det.push(swStrip(pts, 0.07, () => [0, 1, 0]).mat(...M.under));
    }
  }
  // A-pillars: slim strips along the roof rail between the windshield and the side glass
  for (const s of [1, -1]) {
    const jj = s > 0 ? 6 * k4 : GC - 6 * k4, pts = [];
    for (let i = 0; i < GR; i++) { const ci = Math.min(U.length - 2, Math.floor(i / k4)), u = U[ci] + (U[ci + 1] - U[ci]) * ((i % k4) / k4); if (u < S.ws[0] + 0.01 || u > S.ws[1] + 0.012) continue; const rr = ring(u); if (rr.gh < 0.14) continue; const p = G[i][jj]; pts.push([p[0] + s * 0.004, p[1] + 0.004, p[2]]); }
    if (pts.length > 2) det.push(swStrip(pts, S.aWidth ?? 0.075, (p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)], r2 = pts[Math.max(0, i - 1)]; const t = [q[0] - r2[0], q[1] - r2[1], q[2] - r2[2]]; const n = [s, 0.6, 0]; const c = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]; const l = Math.hypot(...c) || 1; return c.map((v) => v / l); }).mat(...(S.blackPillars ? M.black : M.paint)));
  }
  // hood shut line, wipers, cowl
  if (S.hoodLine) { const z = zc(S.hoodLine), pts = []; for (let x = -hw0 * 0.86; x <= hw0 * 0.86 + 1e-6; x += hw0 * 0.04) { const y = Math.max(topY(x, z) ?? -1, topY(x, z + 0.005) ?? -1, topY(x, z - 0.005) ?? -1); if (y > 0) pts.push([x, y + 0.005, z]); } if (pts.length > 2) det.push(grooveX(pts)); }
  { const z = zc(S.ws[0]) - 0.06; for (const x of [0.32, -0.28]) { const y = topY(x, z); if (y !== null) det.push(box([0.55, 0.012, 0.016], { r: 0 }).rot(0, 6, 5).mat(...M.black).at(x, y + 0.01, z)); } }

  // ---- style extras
  if (S.lightbar) det.push(group(box([1.18, 0.05, 0.26], { r: 0.02, rseg: 1 }).mat(...M.black).at(0, mid.yTop + 0.03, mid.z), box([0.52, 0.09, 0.22], { r: 0.035, rseg: 1 }).mat(...sw('siren_r')).at(0.3, mid.yTop + 0.1, mid.z), box([0.52, 0.09, 0.22], { r: 0.035, rseg: 1 }).mat(...sw('siren_b')).at(-0.3, mid.yTop + 0.1, mid.z)));
  if (S.pushBar) { const z = (noseZ(0, yNose(0.5)) ?? front) + 0.08, y0 = yNose(0.25); det.push(group(box([1.0, 0.06, 0.06], { r: 0.02, rseg: 1 }).at(0, y0 + 0.12, z), box([1.0, 0.06, 0.06], { r: 0.02, rseg: 1 }).at(0, y0 + 0.32, z), box([0.06, 0.45, 0.06], { r: 0.02, rseg: 1 }).at(0.42, y0 + 0.22, z), box([0.06, 0.45, 0.06], { r: 0.02, rseg: 1 }).at(-0.42, y0 + 0.22, z)).mat(...M.black)); }
  if (S.taxiSign) det.push(group(box([0.56, 0.17, 0.17], { r: 0.035, rseg: 1 }).mat(...sw('light', '#fff3c8')).at(0, mid.yTop + 0.1, mid.z + 0.1), box([0.5, 0.03, 0.13], { r: 0.01, rseg: 1 }).mat(...M.black).at(0, mid.yTop + 0.01, mid.z + 0.1)));
  if (S.bed) {
    const z0 = zc(S.bed[0]), z1 = zc(S.bed[1]), yB = belt((S.bed[0] + S.bed[1]) / 2), d = z0 - z1, iw = hw0 * 2 - 0.16;
    det.push(group(
      box([iw, 0.03, d], { r: 0 }).at(0, yB - 0.48, (z0 + z1) / 2),
      box([0.04, 0.5, d], { r: 0 }).at(iw / 2, yB - 0.24, (z0 + z1) / 2), box([0.04, 0.5, d], { r: 0 }).at(-iw / 2, yB - 0.24, (z0 + z1) / 2),
      box([iw, 0.5, 0.04], { r: 0 }).at(0, yB - 0.24, z1 + 0.02), box([iw, 0.5, 0.04], { r: 0 }).at(0, yB - 0.24, z0 - 0.02),
    ).mat(...sw('plastic', '#2a2b2d')));
    det.push(box([hw0 * 2 - 0.02, 0.035, 0.06], { r: 0.012, rseg: 1 }).mat(...M.black).at(0, yB + 0.005, z1 + 0.03));
    for (const s of [1, -1]) det.push(box([0.06, 0.035, d], { r: 0.012, rseg: 1 }).mat(...M.black).at(s * (hw0 - 0.03), yB + 0.005, (z0 + z1) / 2));
  }
  if (S.spoiler) {
    const u = S.spoilerU ?? 0.975, z = zc(u), y = topY(0, z) ?? top(u), wh = S.wingH ?? 0.17;
    if (S.spoiler === 'wing') {
      det.push(box([hw0 * 1.72, 0.03, 0.28], { r: 0.012, rseg: 1 }).rot(-6, 0, 0).mat(...M.black).at(0, y + wh, z + 0.04));
      for (const s of [1, -1]) det.push(box([0.02, 0.16, 0.36], { r: 0.008, rseg: 1 }).mat(...M.black).at(s * hw0 * 0.86, y + wh, z + 0.04), box([0.03, wh, 0.1], { r: 0 }).mat(...M.black).at(s * 0.48, y + wh / 2, z + 0.04));
    } else det.push(box([hw0 * 1.6, 0.025, 0.2], { r: 0.01, rseg: 1 }).rot(-8, 0, 0).mat(...M.paint).at(0, y + 0.02, z + 0.04));
  }
  if (S.roofRails) for (const s of [1, -1]) det.push(box([0.035, 0.04, (S.bl[0] - S.ws[1]) * L * 0.74], { r: 0.012, rseg: 1 }).mat(...M.black).at(s * mid.xr * 0.82, mid.yTop + 0.012, mid.z));
  if (S.spare) det.push(cyl(wr * 0.95, 0.24, { seg: 28 }).rot(90, 0, 0).mat(...sw('rubber')).at(0, bot(1) + 0.55, (tailZ(0, bot(1) + 0.55) ?? zc(1)) - 0.14));

  // ---- the cabin: door cards and headliner (the body skin moved in), dash, seats, steering wheel
  const cab0 = S.ws[0] - 0.005, cab1 = S.bl[1] + 0.005, inPos = [], inIdx = [], roofPos = [], roofIdx = [];
  for (let i = 0; i < GR - 2; i += 2) for (let j = 0; j < GC; j += 2) {
    const ci = Math.floor(i / k4), cj = Math.floor(j / k4), u = (U[ci] + U[ci + 1]) / 2;
    if (u < cab0 || u > cab1) continue;
    const q = Math.min(hc(cj), hc((cj + 1) % C)), t = tagCage(ci, cj);
    if (q < 2 || t === 'glass' || t === null) continue;
    const inset = (p) => { const x = p[0], d = q >= 6 ? 0.035 : 0.05; return q >= 6 ? [Math.sign(x) * Math.max(0, Math.abs(x) - 0.02), p[1] - d, p[2]] : [Math.sign(x) * Math.max(0, Math.abs(x) - d), p[1], p[2]]; };
    const a = inset(G[i][j]), b = inset(G[i + 2][j]), c = inset(G[i + 2][(j + 2) % GC]), d = inset(G[i][(j + 2) % GC]);
    const [P, I] = q >= 6 ? [roofPos, roofIdx] : [inPos, inIdx];
    const n = P.length; P.push(a, b, c, d); I.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  const floorY = bot(0.5) + (S.twoSeat ? 0.1 : 0.18);
  const cabinParts = [];
  if (inIdx.length) cabinParts.push(polys(inPos, inIdx, { crease: 50 }).mat(...sw('interior')));
  if (roofIdx.length) cabinParts.push(polys(roofPos, roofIdx, { crease: 50 }).mat(...sw('headliner')));
  const zA = zc(S.ws[0]), zB = zc(S.bl[1]), cabinW = hw0 * 2 - 0.24, zDash = zA - 0.06;
  const dashY = belt(S.ws[0] + 0.03) - 0.1;
  cabinParts.push(group(
    box([cabinW, 0.16, 0.46], { r: 0.06, rseg: 1 }).at(0, dashY - 0.02, zDash - 0.36),
    box([cabinW, 0.42, 0.06], { r: 0.02, rseg: 1 }).at(0, dashY - 0.3, zDash - 0.16),
    box([0.24, 0.28, 0.62], { r: 0.04, rseg: 1 }).at(0, floorY + 0.14, zDash - 0.56),
  ).mat(...sw('interior')));
  cabinParts.push(box([0.3, 0.17, 0.02], { r: 0.01, rseg: 1 }).rot(-18, 0, 0).at(0, dashY + 0.07, zDash - 0.56).mat(...sw('screen')));
  cabinParts.push(box([cabinW, 0.03, Math.max(0.4, zA - zB)], { r: 0 }).mat(...sw('interior', '#1d1d1f')).at(0, floorY - 0.015, (zA + zB) / 2));
  const seatX = S.seatX ?? 0.37, seatZ = S.seatZ ?? zDash - 0.95;
  const roofAt = (z) => Math.min(top(uOf(z)), top(uOf(z - 0.35)));
  const seat = (x, z) => {
    const room = roofAt(z) - floorY - 0.08, k = swClamp(room / 1.03, 0.55, 1);
    return group(
      box([0.5, 0.14 * k, 0.52], { r: 0.06, rseg: 2 }).at(x, floorY + 0.2 * k, z),
      box([0.5, 0.62 * k, 0.14], { r: 0.06, rseg: 2 }).rot(-12 - (1 - k) * 25, 0, 0).at(x, floorY + 0.55 * k, z - 0.3),
      box([0.27, 0.17 * k, 0.1], { r: 0.04, rseg: 2 }).at(x, floorY + 0.93 * k, z - 0.37 - (1 - k) * 0.15),
    ).mat(...sw('leather', S.seatColor ?? '#3a332d'));
  };
  cabinParts.push(seat(seatX, seatZ), seat(-seatX, seatZ));
  if (!S.twoSeat) {
    const k = swClamp((roofAt(seatZ - 1.1) - floorY - 0.1) / 0.95, 0.5, 1);
    cabinParts.push(group(box([cabinW - 0.12, 0.15, 0.5], { r: 0.06, rseg: 2 }).at(0, floorY + 0.2 * k, seatZ - 0.92), box([cabinW - 0.12, 0.46 * k, 0.14], { r: 0.06, rseg: 2 }).rot(-14, 0, 0).at(0, floorY + 0.46 * k, seatZ - 1.2)).mat(...sw('leather', S.seatColor ?? '#3a332d')));
  }
  const beltM = belt((S.ws[0] + S.bl[1]) / 2);
  cabinParts.push(torus(0.18, 0.02, { seg: [24, 6] }).rot(66, 0, 0).mat(...sw('interior', '#151517')).at(seatX, beltM - 0.03, zDash - 0.62));
  cabinParts.push(cyl(0.028, 0.3, { seg: 8, r: 0 }).rot(-66, 0, 0).mat(...sw('interior', '#151517')).at(seatX, beltM - 0.09, zDash - 0.5));

  const body = group(...bodyParts, ...det, ...cabinParts).name(type);
  glass.name(type + '_glass');
  const wheel = swWheel2(S.wheel ?? {}, wr, tw).name(type + '_wheel').at(wheelX, wr, zF);
  const meta = {
    wheels: [[-wheelX, -zF], [wheelX, -zF], [-wheelX, -zR], [wheelX, -zR]].map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]),
    wr: +wr.toFixed(3), L: +(L * 0.98).toFixed(3), W: +(W * 0.955).toFixed(3), H: +mid.yTop.toFixed(3), wb,
    seat: [seatX, +(-seatZ).toFixed(3), +Math.min(floorY + 0.2, top(uOf(seatZ - 0.15)) - 1.0).toFixed(3)],
  };
  if (S.preview !== false) for (const [x, y] of meta.wheels) { if (x > 0 && -y > 0) continue; const c = swWheel2(S.wheel ?? {}, wr, tw).at(x, wr, -y); if (x < 0) c.rot(0, 180, 0); c.o.userData.noExport = true; }
  return { body, glass, wheel, meta, wheelX, zF, zR };
}

/** A wheel at the origin, axle along X, outer face toward +X: a rounded tyre with a sidewall, a polished rim lip,
 *  deep spokes that dish in toward the hub, a dark barrel, the brake disc and caliper behind. */
function swWheel2(o, r, w) {
  const rim = r * (o.rim ?? 0.68), side = w / 2;
  // tyre: inner bead -> sidewall bulge -> rounded shoulder -> tread -> back
  const prof = [];
  const sec = r - rim;
  const sw0 = [[rim + 0.006, -side * 0.9], [rim + sec * 0.35, -side * 1.0], [rim + sec * 0.72, -side * 0.99], [r - 0.02, -side * 0.9], [r - 0.004, -side * 0.72], [r, -side * 0.35], [r, 0]];
  for (const p of sw0) prof.push(p);
  for (const p of sw0.slice(0, -1).reverse()) prof.push([p[0], -p[1]]);
  const tyre = lathe(prof, { seg: o.seg ?? 32 }).rot(0, 0, -90).mat(...sw('rubber', '#141414'));
  // rim: the barrel (dark inside), the polished lip, a dished spoke face
  const barrel = cyl(rim * 0.995, w * 0.8, { open: true, seg: 28, r: 0 }).rot(0, 0, 90).mat(...sw('blackgloss'));
  const lip = torus(rim * 0.985, 0.012, { seg: [30, 5] }).rot(0, 90, 0).at(w * 0.38, 0, 0).mat(...sw(o.lipMat ?? 'chrome'));
  const n = o.spokes ?? 5, sMat = sw(o.rimMat ?? 'rim', o.rimColor ?? '#9ba0a6', { rough: 0.3, metal: 0.8 });
  const spokes = [];
  const sw2 = Math.max(0.62, o.open ?? 0.62);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, wOut = ((Math.PI * 2 * rim * 0.94) / n) * (1 - sw2) , wIn = Math.max(0.022, wOut * 0.75);
    // a tapered spoke from the hub (recessed) to the lip, as a lofted bar
    const p0 = [w * 0.3, Math.cos(a) * rim * 0.22, Math.sin(a) * rim * 0.22], p1 = [w * 0.37, Math.cos(a) * rim * 0.95, Math.sin(a) * rim * 0.95];
    const tdir = [Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2)];
    const q = (p, wd, th) => [[p[0] + th, p[1] + tdir[0] * wd / 2, p[2] + tdir[1] * wd / 2], [p[0] + th, p[1] - tdir[0] * wd / 2, p[2] - tdir[1] * wd / 2], [p[0] - th, p[1] - tdir[0] * wd / 2, p[2] - tdir[1] * wd / 2], [p[0] - th, p[1] + tdir[0] * wd / 2, p[2] + tdir[1] * wd / 2]];
    const A = q(p0, wIn, 0.022), B = q(p1, wOut, 0.016);
    const fi = [0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4];
    spokes.push(polys([...A, ...B], [...fi, ...fi.map((_, m) => fi[m - (m % 3) + [0, 2, 1][m % 3]])], { crease: 40 }));
  }
  const face = group(...spokes).mat(...sMat);
  const hub = cyl(rim * 0.24, 0.05, { seg: 14, r: 0 }).rot(0, 0, 90).at(w * 0.3, 0, 0).mat(...sMat);
  const cap = cyl(rim * 0.1, 0.012, { seg: 12, r: 0 }).rot(0, 0, 90).at(w * 0.33, 0, 0).mat(...sw('blackgloss'));
  const nuts = cyl(0.011, 0.025, { seg: 6, r: 0 }).rot(0, 0, 90).at(w * 0.335, rim * 0.16, 0).radial(o.nuts ?? 5, { axis: 'x' }).mat(...sw('chrome'));
  const disc = cyl(rim * 0.8, 0.028, { seg: 24, r: 0 }).rot(0, 0, 90).at(-w * 0.02, 0, 0).mat(...sw('disc', '#5b5d60'));
  const cal = box([0.07, rim * 0.48, 0.12], { r: 0.015, rseg: 1 }).at(w * 0.08, rim * 0.52, -rim * 0.32).mat(...sw(o.caliper ?? 'housing'));
  return group(tyre, barrel, lip, face, hub, cap, nuts, disc, cal);
}
