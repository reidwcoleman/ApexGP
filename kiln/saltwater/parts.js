// ---------------------------------------------------------------------------------------------------------------
// Saltwater parts for Kiln (appended to sw.lib.js by tools/saltwater/genlib.mjs). Game coordinates: metres, y up,
// cars face +Z with the axles at z = ±wb/2 and the ground at y = 0.
// ---------------------------------------------------------------------------------------------------------------

/** Smooth curve through keys [[u, v], ...] (monotone cubic: no overshoot between keys). */
function swCurve(keys) {
  const k = keys.slice().sort((a, b) => a[0] - b[0]);
  const n = k.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / Math.max(1e-9, k[i + 1][0] - k[i][0]));
  m[0] = d[0] ?? 0; m[n - 1] = d[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (u) => {
    if (u <= k[0][0]) return k[0][1];
    if (u >= k[n - 1][0]) return k[n - 1][1];
    let i = 0; while (u > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], t = (u - k[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * k[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
const swLerp = (a, b, t) => a + (b - a) * t;
/** A thin flat strip along points (shut lines, trims), offset sideways by +-w/2 in the plane given by `across`. */
function swStrip(pts, w, across) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = across(pts[i], i);
    pos.push([pts[i][0] - a[0] * w / 2, pts[i][1] - a[1] * w / 2, pts[i][2] - a[2] * w / 2], [pts[i][0] + a[0] * w / 2, pts[i][1] + a[1] * w / 2, pts[i][2] + a[2] * w / 2]);
    if (i) { const b = (i - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  return polys(pos, idx, { crease: 80, side: 'double' });
}
const swClamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const swSmooth = (a, b, x) => { const t = swClamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Build a grid's quads into one part per material: quads(i, j) -> material key (or null = hole).
 * P[i][j] = [x, y, z]. Returns { parts: [Part], byKey }.
 */
function swGridParts(P, quadKey, mats, opt = {}) {
  const R = P.length, C = P[0].length, wrap = opt.wrap !== false;
  const groups = new Map();
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < (wrap ? C : C - 1); j++) {
    const key = quadKey(i, j);
    if (key == null) continue;
    if (!groups.has(key)) groups.set(key, { pos: [], map: new Map(), idx: [] });
    const g = groups.get(key);
    const v = (a, b) => { const id = a * C + b; let x = g.map.get(id); if (x === undefined) { x = g.pos.length; g.map.set(id, x); g.pos.push(P[a][b]); } return x; };
    const a = v(i, j), b = v(i, (j + 1) % C), c = v(i + 1, j), d = v(i + 1, (j + 1) % C);
    if (opt.flip) g.idx.push(a, b, c, b, d, c); else g.idx.push(a, c, b, b, c, d);
  }
  const parts = [];
  for (const [key, g] of groups) {
    const p = polys(g.pos, g.idx, { crease: opt.crease ?? 38 });
    const m = mats[key];
    if (m) p.mat(...m);
    parts.push(p);
  }
  return parts;
}

// ---------------------------------------------------------------------------------------------------------------
// Cars
// ---------------------------------------------------------------------------------------------------------------
// Spec (metres; u runs along the car: 0 = front bumper tip, 1 = rear tip):
//   L, W, wb, wr (wheel radius), tw (tyre width), fo (bumper tip to front axle), ride (sill height)
//   top [[u, y]] centre-line height (bumper -> hood -> windshield -> roof -> backlight -> deck -> tail)
//   belt [[u, y]] top of the doors / base of the side glass; bot [[u, y]] underside
//   hw [[u, f]] plan view half-width at the shoulder (fraction of W/2); gw [[u, f]] roof half-width / shoulder
//   ws [u0, u1] windshield base -> top; bl [u0, u1] backlight top -> base; pillars [[u0, u1]] B/C pillars
//   doors [u...] shut lines; hoodLine u; lights {head, ind, tail, rev: {u: [u0, u1], f: [f0, f1]}} (f: 0 sill .. 1 belt)
//   grille {u: [0, u1], f: [f0, f1]}; style: bed [u0, u1], lightbar, taxiSign, spoiler 'lip'|'wing', roofRails, chrome
const SW_SIDE = [0, 0.06, 0.2, 0.42, 0.62, 0.8, 0.93, 1];  // side columns: fractions sill -> belt
const SW_UP = 10;                                          // columns from the belt over to the roof centre
const SW_G = 3;                                            // of which the side glass
const SW_C0 = 5, SW_CB = 5 + SW_SIDE.length - 1;           // half-section index of the sill and of the belt

function swCar(type, S) {
  const L = S.L, W = S.W, hw0 = W / 2, wb = S.wb, wr = S.wr, tw = S.tw ?? 0.24, fo = S.fo ?? (L - wb) / 2;
  const front = wb / 2 + fo;                 // z of the nose tip
  const zc = (u) => front - u * L;           // z of station u
  const uOf = (z) => (front - z) / L;
  const zF = wb / 2, zR = -wb / 2;
  const top = swCurve(S.top), belt = swCurve(S.belt), hwF = swCurve(S.hw), gwF = swCurve(S.gw ?? [[0, 0.86], [1, 0.86]]);
  const ride = S.ride ?? 0.16;
  const bot = swCurve(S.bot ?? [[0, ride + 0.16], [0.07, ride + 0.04], [0.2, ride], [0.8, ride], [0.93, ride + 0.06], [1, ride + 0.18]]);
  const archR = wr + (S.archGap ?? 0.05);
  const wheelX = hw0 - tw / 2 - (S.inset ?? 0.035);
  const tubIn = wheelX - tw / 2 - 0.06;
  const ue0 = S.noseR ?? 0.022, ue1 = S.tailR ?? 0.02; // round-over of the nose and the tail (fractions of L)
  const sMin = S.faceS ?? 0.84;                                // the end faces are flat panels at 84% of the section
  const capS = (x, ue) => (x >= ue ? 1 : sMin + (1 - sMin) * Math.sqrt(Math.max(0, 1 - (1 - x / ue) ** 2)));

  // stations: cosine spacing (dense at the ends) + around the arches and the glass edges
  const us = new Set();
  const N = S.stations ?? 34;
  for (let i = 0; i <= N; i++) us.add(+(0.5 - 0.5 * Math.cos((Math.PI * i) / N)).toFixed(5));
  for (let i = 1; i <= 5; i++) { us.add(+(ue0 * i / 6).toFixed(5)); us.add(+(1 - ue1 * i / 6).toFixed(5)); }
  const addRange = (a, b, n) => { for (let i = 0; i <= n; i++) us.add(+swLerp(a, b, i / n).toFixed(5)); };
  for (const zw of [zF, zR]) addRange(uOf(zw + archR), uOf(zw - archR), 10);
  const edges = [S.ws[0], S.ws[1], S.bl[0], S.bl[1], ...(S.pillars ?? []).flat(), ...(S.extraU ?? [])];
  for (const e of edges) { us.add(+e.toFixed(5)); us.add(+(e - 0.005).toFixed(5)); us.add(+(e + 0.005).toFixed(5)); }
  const U = [...us].filter((u) => u >= 0 && u <= 1).sort((a, b) => a - b);

  // half-section at station u (right side, from the bottom centre round to the top centre)
  function half(u) {
    const z = zc(u);
    const hw = hw0 * hwF(u);
    const yb = bot(u), ybelt = belt(u), ytop = Math.max(top(u), ybelt + 0.02);
    let archY = yb;
    for (const zw of [zF, zR]) { const dz = z - zw; if (Math.abs(dz) < archR) archY = Math.max(archY, wr + Math.sqrt(archR * archR - dz * dz)); }
    archY = Math.min(archY, ybelt - 0.14);
    const pts = [], tag = [];
    const push = (x, y, t) => { pts.push([x, y]); tag.push(t); };
    const xin = Math.min(tubIn, hw * 0.78);
    push(0, yb, 'floor'); push(xin * 0.5, yb, 'floor'); push(xin, yb, 'floor');
    push(xin, archY, 'tub'); push(hw * 0.955, archY, 'tub');
    const tuck = S.tuck ?? 0.045, sh = S.shoulder ?? 0.8, swell = S.swell ?? 0;
    for (let k = 0; k < SW_SIDE.length; k++) {
      const f = SW_SIDE[k], y = swLerp(archY, ybelt, f);
      let x = hw * (1 - tuck * (1 - swClamp(f / 0.3)) ** 2 - (S.belly ?? 0.015) * swSmooth(sh, 1, f) + swell * Math.sin(Math.PI * f));
      if (k === 0) x = hw * 0.955;
      push(x, y, k === 0 ? 'sill' : k === SW_SIDE.length - 1 ? 'belt' : 'side');
    }
    const gh = Math.max(0, ytop - ybelt - (S.crown ?? 0.05));
    const g = swSmooth(0, 0.3, gh);                           // 0 on the hood / deck, 1 under a full greenhouse
    const xg0 = hw * 0.975 - 0.01, xBelt = hw * 0.985 - 0.004;
    const xr = swLerp(xg0, Math.max(0.05, hw * gwF(u)), g);   // roof edge
    // fixed columns: 1..SW_G up the side glass, SW_G+1 the roof rail (pillar line), then across the roof
    for (let k = 1; k <= SW_UP; k++) {
      let x, y, t;
      if (k <= SW_G) {
        const q = k / SW_G;
        x = swLerp(xg0, xr, q) + Math.sin(Math.PI * q) * 0.015 * hw * g; y = ybelt + gh * q; t = 'glass';
      } else {
        const q = k === SW_G + 1 ? 0.1 : 0.1 + (0.9 * (k - SW_G - 1)) / (SW_UP - SW_G - 1);
        const x0 = swLerp(xBelt, xr, g), y0 = ybelt + gh;
        x = x0 * (1 - q); y = y0 + (ytop - y0) * (1 - (1 - q) ** swLerp(3.2, 2.2, g)); t = k === SW_UP ? 'centre' : k === SW_G + 1 ? 'rail' : 'roof';
      }
      push(x, y, t);
    }
    // round the nose and the tail over: scale the section toward its middle
    const s = Math.min(capS(u, ue0), capS(1 - u, ue1));
    const yc = swLerp(yb, Math.min(ytop, ybelt + 0.05), 0.5);
    const sy = Math.pow(s, 0.6);
    const P = pts.map(([x, y]) => [x * s, yc + (y - yc) * sy, z]);
    return { P, tag, z, hw, ybelt, ytop, gh, xr, archY, s };
  }

  const H = U.map(half);
  const nh = H[0].P.length;            // 5 floor/tub + 8 side + 9 up = 22
  const rows = H.map((h) => [...h.P, ...h.P.slice(1, nh - 1).reverse().map(([x, y, z]) => [-x, y, z])]);
  const C = rows[0].length;
  const hc = (j) => (j < nh ? j : C - j);                 // grid column -> half-section column
  const qc = (j) => Math.min(hc(j), hc((j + 1) % C));     // grid quad -> half-section quad (between qc and qc + 1)

  const M = {
    paint: sw('paint', S.color ?? '#8f1c1c'), trim: sw('plastic'), head: sw('light'), tail: sw('lightr'), ind: sw('lighto'),
    rev: sw('lightrev'), grille: sw('mesh'), chrome: sw('chrome'), black: sw('blackgloss'), two: sw('paint2', S.color2 ?? '#f0f0ee'),
  };
  const inR = (v, r) => r && v >= r[0] && v <= r[1];
  const quadKey = (i, j) => {
    const u = (U[i] + U[i + 1]) / 2, c = qc(j), h = H[i];
    if (c < SW_C0) return 'trim';                                    // underside, wheel tubs
    if (c < SW_CB) {                                                 // the side, the front face and the tail face
      const f = (SW_SIDE[c - SW_C0] + SW_SIDE[c - SW_C0 + 1]) / 2;
      const Ls = S.lights ?? {};
      for (const [k, key] of [['head', 'head'], ['ind', 'ind'], ['tail', 'tail'], ['rev', 'rev']]) if (Ls[k] && inR(u, Ls[k].u) && inR(f, Ls[k].f)) return key;
      // a dark bezel around every lamp: reads as a housing with depth
      if (h.s > 0.999 && H[i + 1].s > 0.999) for (const k of ['head', 'tail']) if (Ls[k] && inR(u, [Ls[k].u[0] - 0.008, Ls[k].u[1] + 0.008]) && inR(f, [Ls[k].f[0] - 0.07, Ls[k].f[1] + 0.05])) return 'black';
      if (S.grille && inR(u, S.grille.u) && inR(f, S.grille.f)) return 'grille';
      if (S.rgrille && inR(u, S.rgrille.u) && inR(f, S.rgrille.f)) return 'grille';
      if ((u < (S.bumpers?.[0] ?? 0.07) || u > (S.bumpers?.[1] ?? 0.94)) && f < (S.bumperF ?? 0.3)) return S.chrome ? 'chrome' : 'trim';
      if (S.twoTone && inR(u, S.twoTone.u) && f > (S.twoTone.f ?? 0.12)) return 'two';
      if (f < (S.rocker ?? 0.07)) return 'trim';
      return 'paint';
    }
    // above the belt: c - SW_CB = 0..SW_G-1 side glass, SW_G the roof rail / pillar, beyond it the roof
    const k = c - SW_CB;
    if (S.bed && inR(u, S.bed)) return null;                                          // open pickup bed
    if (S.lights?.headTop && inR(u, S.lights.headTop.u) && k < 2) return 'head';
    if (S.lights?.tailTop && inR(u, S.lights.tailTop.u) && k < 2) return 'tail';
    const gh = Math.min(H[i].gh, H[i + 1].gh);
    if (k > SW_G && inR(u, [S.ws[0] + 0.003, S.ws[1] - 0.003])) return 'glass';      // windshield
    if (k > SW_G && inR(u, [S.bl[0] + 0.003, S.bl[1] - 0.003])) return 'glass';      // backlight
    if (k < SW_G && gh > 0.12) {
      const pillar = (S.pillars ?? []).some((r) => u > r[0] && u < r[1]);
      const sideWin = u > S.ws[1] + (S.aPillar ?? 0.012) && u < S.bl[0] - (S.cPillar ?? 0.03) && !pillar;
      return sideWin ? 'glass' : S.blackPillars ? 'black' : 'paint';
    }
    if (S.blackRoof && k > SW_G && u > S.ws[1] && u < S.bl[0]) return 'black';
    return 'paint';
  };
  const bodyKey = (i, j) => { const k = quadKey(i, j); return k === 'glass' ? null : k; };
  const bodyParts = swGridParts(rows, bodyKey, M);
  const glass = group(...swGridParts(rows, (i, j) => (quadKey(i, j) === 'glass' ? 'g' : null), { g: sw('cglass') }));

  // interior skin (door cards, pillars, headliner) a few cm inside the body, facing in; never behind the glass
  const cab0 = S.ws[0] - 0.01, cab1 = S.bl[1] + 0.01;
  const inner = rows.map((row, i) => row.map(([x, y, z], j) => {
    const t = H[i].tag[hc(j)];
    const d = t === 'roof' || t === 'centre' || t === 'rail' ? 0.035 : 0.05;
    return t === 'roof' || t === 'centre' || t === 'rail' ? [Math.sign(x) * Math.max(0, Math.abs(x) - 0.02), y - d, z] : [Math.sign(x) * Math.max(0, Math.abs(x) - d), y, z];
  }));
  const floorY = bot(0.5) + (S.twoSeat ? 0.08 : 0.17);
  const innerKey = (i, j) => {
    const u = (U[i] + U[i + 1]) / 2;
    if (u < cab0 || u > cab1) return null;
    const c = qc(j);
    if (c < SW_C0 + 2) return null;
    if (quadKey(i, j) === 'glass') return null;
    if (c < SW_CB && rows[i][j][1] < floorY) return null;
    return c < SW_CB ? 'door' : 'roof';
  };
  const interior = swGridParts(inner, innerKey, { door: sw('interior'), roof: sw('headliner') }, { flip: true });
  const zA = zc(S.ws[0]), zB = zc(S.bl[1]);
  const beltM = belt((S.ws[0] + S.bl[1]) / 2);
  const cabinW = hw0 * 2 - 0.22;
  const zDash = zA - 0.08;
  const dash = group(
    box([cabinW, 0.2, 0.42], { r: 0.06, rseg: 1 }).at(0, belt(S.ws[0] + 0.03) - 0.13, zDash - 0.36),
    box([cabinW, 0.5, 0.06], { r: 0.02, rseg: 1 }).at(0, belt(S.ws[0] + 0.03) - 0.42, zDash - 0.16),
    box([0.24, 0.3, 0.6], { r: 0.04, rseg: 1 }).at(0, floorY + 0.15, zDash - 0.5),
  ).mat(...sw('interior'));
  const screen = box([0.26, 0.15, 0.02], { r: 0.01, rseg: 1 }).rot(-20, 0, 0).at(0, belt(S.ws[0] + 0.03) + 0.0, zDash - 0.58).mat(...sw('screen'));
  const floorP = box([cabinW, 0.04, Math.max(0.4, zA - zB)], { r: 0 }).mat(...sw('interior')).at(0, floorY - 0.02, (zA + zB) / 2);
  const seatX = S.seatX ?? 0.37, seatZ = S.seatZ ?? zDash - 0.92;
  // seats sized to the cabin: the headrest stays ~8 cm under the roof (low cars sit you on the floor)
  const roofAt = (z) => Math.min(top(uOf(z)), top(uOf(z - 0.35)));
  const seat = (x, z) => {
    const room = roofAt(z) - floorY - 0.08, k = swClamp(room / 1.03, 0.55, 1);
    return group(
      box([0.5, 0.14 * k, 0.52], { r: 0.05, rseg: 1 }).at(x, floorY + 0.2 * k, z),
      box([0.5, 0.64 * k, 0.13], { r: 0.05, rseg: 1 }).rot(-12 - (1 - k) * 25, 0, 0).at(x, floorY + 0.55 * k, z - 0.3),
      box([0.28, 0.17 * k, 0.09], { r: 0.035, rseg: 1 }).at(x, floorY + 0.94 * k, z - 0.37 - (1 - k) * 0.15),
    ).mat(...sw('leather', S.seatColor ?? '#4a423b'));
  };
  const seats = [seat(seatX, seatZ), seat(-seatX, seatZ)];
  if (!S.twoSeat) {
    const k = swClamp((roofAt(seatZ - 1.1) - floorY - 0.1) / 0.95, 0.5, 1);
    seats.push(group(box([cabinW - 0.12, 0.15, 0.5], { r: 0.05, rseg: 1 }).at(0, floorY + 0.2 * k, seatZ - 0.92), box([cabinW - 0.12, 0.48 * k, 0.13], { r: 0.05, rseg: 1 }).rot(-14, 0, 0).at(0, floorY + 0.46 * k, seatZ - 1.2)).mat(...sw('leather', S.seatColor ?? '#4a423b')));
    if (!S.longRoof) seats.push(box([cabinW, 0.03, 0.42], { r: 0 }).mat(...sw('interior')).at(0, belt(S.bl[1]) - 0.02, zc(S.bl[1]) + 0.2));
  }
  const wheelS = torus(0.18, 0.02, { seg: [28, 6] }).rot(90 - 24, 0, 0).mat(...sw('interior')).at(seatX, beltM - 0.02, zDash - 0.62);
  const column = cyl(0.028, 0.3, { seg: 10, r: 0 }).rot(-66, 0, 0).mat(...sw('interior')).at(seatX, beltM - 0.08, zDash - 0.5);
  const cabin = group(dash, screen, floorP, ...seats, wheelS, column, ...interior);

  // surface point on the side at fraction f (0 sill .. 1 belt) of station u
  const sideAt = (u, f, s = 1, out = 0.003) => {
    const h = half(u); let k = 0;
    while (k < SW_SIDE.length - 2 && SW_SIDE[k + 1] < f) k++;
    const t = swClamp((f - SW_SIDE[k]) / (SW_SIDE[k + 1] - SW_SIDE[k]));
    const a = h.P[SW_C0 + k], b = h.P[SW_C0 + k + 1];
    return [s * (swLerp(a[0], b[0], t) + out), swLerp(a[1], b[1], t), h.z];
  };
  const det = [];
  const groove = (pts, across = () => [0, 0, 1]) => swStrip(pts, 0.006, across).mat(...sw('seam'));
  for (const s of [1, -1]) {
    for (const u of S.doors ?? []) { const pts = []; for (let k = 0; k <= 8; k++) pts.push(sideAt(u, 0.1 + 0.88 * (k / 8), s)); det.push(groove(pts)); }
    // mirror
    const um = S.ws[1] + 0.03, h = half(um);
    const x = s * (h.hw + 0.07), y = h.ybelt + 0.09;
    det.push(group(
      box([0.17, 0.11, 0.1], { r: 0.04, rseg: 1 }).at(x + s * 0.02, y, h.z - 0.03).mat(...M.paint),
      box([0.07, 0.035, 0.05], { r: 0 }).at(x - s * 0.05, y - 0.05, h.z - 0.01).mat(...M.black),
      box([0.004, 0.075, 0.13], { r: 0 }).at(x + s * 0.02, y, h.z - 0.083).mat(...M.chrome),
      box([0.05, 0.02, 0.012], { r: 0 }).at(x + s * 0.08, y - 0.03, h.z + 0.02).mat(...M.ind),
    ));
    // handles
    for (const u of S.handles ?? [S.ws[1] + 0.09]) { const [hx, hy, hz] = sideAt(u, 0.86, s, 0.008); det.push(box([0.025, 0.026, 0.15], { r: 0 }).mat(...(S.chrome ? M.chrome : M.black)).at(hx, hy, hz)); }
  }
  // side character line and a bright (or black) trim along the base of the side glass
  for (const s of [1, -1]) {
    const line = []; for (let u = S.lineU?.[0] ?? 0.07; u <= (S.lineU?.[1] ?? 0.93) + 1e-6; u += 0.02) line.push(sideAt(u, S.lineF ?? 0.66, s, 0.002));
    det.push(swStrip(line, 0.008, () => [0, 1, 0]).mat(...sw('seam')));
    const trim = []; for (let u = S.ws[1] + 0.01; u <= S.bl[0] - 0.012 + 1e-6; u += 0.015) trim.push(sideAt(u, 0.995, s, 0.004));
    det.push(swStrip(trim, 0.018, () => [0, 1, 0]).mat(...(S.chrome || S.chromeTrim ? M.chrome : M.black)));
  }
  if (S.hoodLine) for (const s of [1, -1]) { const h = half(S.hoodLine); const pts = []; for (let k = SW_CB + SW_G; k <= SW_CB + SW_UP; k += 1) { const q = h.P[k]; pts.push([s * q[0], q[1] + 0.003, q[2]]); } det.push(groove(pts, () => [0, 0, 1])); }
  // plates
  const plate = (u, s) => {
    const ri = s > 0 ? 0 : rows.length - 1, h = H[ri];
    const yP = S.plateY ?? swLerp(rows[ri][SW_C0][1], rows[ri][SW_CB][1], s > 0 ? (S.plateF ?? 0.36) : (S.plateRf ?? 0.42));
    const z = rows[ri][0][2] + s * 0.03;
    det.push(box([0.52, 0.12, 0.012], { r: 0 }).mat(...sw('plate')).at(0, yP, z));
    for (let c = 0; c < 8; c++) if (c !== 3) det.push(box([0.032, 0.062, 0.003], { r: 0 }).mat(...sw('plateink')).at(-0.2 + c * 0.057, yP - 0.006, z + s * 0.007));
  };
  plate(0, 1);
  plate(1, -1);
  for (const x of S.exhausts ?? [hw0 * 0.55]) det.push(cyl(0.036, 0.16, { open: true, seg: 14 }).rot(90, 0, 0).mat(...M.chrome).at(x, bot(0.985) + 0.03, zc(1) + 0.07));
  // wipers resting on the glass at the base of the windshield
  { const u = S.ws[0] + 0.018, h = half(u); for (const x of [0.28, -0.3]) det.push(box([0.5, 0.009, 0.014], { r: 0 }).rot(0, 7, 4).mat(...M.black).at(x, top(u) - 0.035 * (Math.abs(x) / 0.3) + 0.012, h.z)); }
  // grille: an inset mesh panel in a surround, and the lower intake
  if (S.grilleBox) {
    const G = S.grilleBox, zf = rows[0][0][2];
    det.push(box([G.w, G.h, 0.03], { r: Math.min(0.03, G.h / 3), rseg: 1 }).mat(...M.grille).at(0, G.y, zf + 0.012));
    det.push(box([G.w + 0.04, G.h + 0.04, 0.02], { r: Math.min(0.035, G.h / 3), rseg: 1 }).mat(...(S.chrome || G.chrome ? M.chrome : M.black)).at(0, G.y, zf + 0.008));
    for (let k = 1; k < (G.bars ?? 0); k++) det.push(box([G.w * 0.96, 0.008, 0.01], { r: 0 }).mat(...M.chrome).at(0, G.y - G.h / 2 + (G.h * k) / G.bars, zf + 0.03));
  }
  if (S.intake) { const I = S.intake; det.push(box([I.w, I.h, 0.03], { r: Math.min(0.03, I.h / 3), rseg: 1 }).mat(...M.grille).at(0, I.y, rows[0][0][2] + 0.026)); }
  const mid = half((S.ws[1] + S.bl[0]) / 2);
  if (S.lightbar) det.push(group(
    box([1.18, 0.05, 0.26], { r: 0.02, rseg: 1 }).mat(...M.black).at(0, mid.ytop + 0.035, mid.z),
    box([0.52, 0.09, 0.22], { r: 0.035, rseg: 1 }).mat(...sw('siren_r')).at(0.3, mid.ytop + 0.1, mid.z),
    box([0.52, 0.09, 0.22], { r: 0.035, rseg: 1 }).mat(...sw('siren_b')).at(-0.3, mid.ytop + 0.1, mid.z),
  ));
  if (S.pushBar) { const h = half(0.004); det.push(group(box([1.0, 0.06, 0.06], { r: 0.02, rseg: 1 }).at(0, h.archY + 0.15, h.z + 0.08), box([1.0, 0.06, 0.06], { r: 0.02, rseg: 1 }).at(0, h.archY + 0.35, h.z + 0.08), box([0.06, 0.45, 0.06], { r: 0.02, rseg: 1 }).at(0.42, h.archY + 0.25, h.z + 0.08), box([0.06, 0.45, 0.06], { r: 0.02, rseg: 1 }).at(-0.42, h.archY + 0.25, h.z + 0.08)).mat(...M.black)); }
  if (S.taxiSign) det.push(group(box([0.56, 0.17, 0.17], { r: 0.035, rseg: 1 }).mat(...sw('light', '#fff3c8')).at(0, mid.ytop + 0.11, mid.z + 0.1), box([0.5, 0.03, 0.13], { r: 0.01, rseg: 1 }).mat(...M.black).at(0, mid.ytop + 0.015, mid.z + 0.1)));
  if (S.bed) {
    const z0 = zc(S.bed[0]), z1 = zc(S.bed[1]) + 0.03, yB = belt((S.bed[0] + S.bed[1]) / 2), d = z0 - z1;
    det.push(group(
      box([hw0 * 2 - 0.2, 0.04, d], { r: 0 }).at(0, yB - 0.45, (z0 + z1) / 2),
      box([0.05, 0.45, d], { r: 0 }).at(hw0 - 0.12, yB - 0.22, (z0 + z1) / 2), box([0.05, 0.45, d], { r: 0 }).at(-(hw0 - 0.12), yB - 0.22, (z0 + z1) / 2),
      box([hw0 * 2 - 0.2, 0.45, 0.05], { r: 0 }).at(0, yB - 0.22, z1), box([hw0 * 2 - 0.2, 0.45, 0.05], { r: 0 }).at(0, yB - 0.22, z0),
    ).mat(...sw('plastic')));
  }
  if (S.spoiler) {
    const h = half(S.spoilerU ?? 0.975);
    const wh = S.wingH ?? 0.17;
    det.push(box([hw0 * 1.7, 0.028, 0.26], { r: 0.012, rseg: 1 }).mat(...(S.spoiler === 'wing' ? M.black : M.paint)).at(0, h.ytop + (S.spoiler === 'wing' ? wh : 0.02), h.z + 0.06));
    if (S.spoiler === 'wing') for (const x of [0.5, -0.5]) det.push(box([0.03, wh, 0.12], { r: 0, rseg: 1 }).mat(...M.black).at(x, h.ytop + wh / 2, h.z + 0.06));
  }
  if (S.roofRails) for (const s of [1, -1]) det.push(box([0.035, 0.035, (S.bl[0] - S.ws[1]) * L * 0.72], { r: 0.012, rseg: 1 }).mat(...M.black).at(s * mid.xr * 0.86, mid.ytop + 0.006, mid.z));
  if (S.spare) det.push(cyl(S.wr * 0.95, 0.24, { seg: 28 }).rot(90, 0, 0).mat(...sw('rubber')).at(0, half(0.99).archY + 0.35, zc(1) - 0.12));

  // ---- the flat end faces and what sits on them ----
  const faces = [];
  for (const [ri, dir] of [[0, 1], [rows.length - 1, -1]]) {
    const ring = rows[ri], h = H[ri];
    const cx = 0, cy = ring.reduce((a, q) => a + q[1], 0) / ring.length, z = ring[0][2];
    const pos = [[cx, cy, z], ...ring], idx = [];
    for (let j = 0; j < ring.length; j++) { const a = 1 + j, b = 1 + ((j + 1) % ring.length); if (dir > 0) idx.push(0, a, b); else idx.push(0, b, a); }
    faces.push(polys(pos, idx, { crease: 20 }).mat(...M.paint));
  }
  // x of the face edge at height y (right half of the end ring)
  const faceEdge = (ri, y) => { const R = rows[ri]; let best = 0; for (let j = 0; j < nh; j++) if (Math.abs(R[j][1] - y) < 0.06) best = Math.max(best, R[j][0]); return best || hw0 * 0.8; };
  const faceY = (ri, f) => { const h = H[ri]; const a = rows[ri][SW_C0][1], b = rows[ri][SW_CB][1]; return swLerp(a, b, f); };
  const lampOnFace = (ri, dir, spec, mat, frame) => {
    const y0 = faceY(ri, spec.f[0]), y1 = faceY(ri, spec.f[1]), y = (y0 + y1) / 2, hh = y1 - y0;
    const w = spec.w ?? 0.38, z = rows[ri][0][2] + dir * 0.006;
    for (const s of [1, -1]) {
      const xe = faceEdge(ri, y) - (spec.edge ?? 0.03), x = s * (xe - w / 2);
      const r = Math.min(hh, w) * (spec.round ?? 0.3);
      if (frame) faces.push(box([w + 0.05, hh + 0.04, 0.02], { r: Math.min(0.02, r), rseg: 1 }).mat(...frame).at(x, y, z - dir * 0.004));
      faces.push(box([w, hh, 0.024], { r: Math.min(0.02, r), rseg: 1 }).mat(...mat).at(x, y, z + dir * 0.004));
      if (spec.inner) faces.push(box([w * spec.inner.w, hh * 0.45, 0.02], { r: 0, rseg: 1 }).mat(...sw(spec.inner.key)).at(x - s * w * (0.5 - spec.inner.w / 2) * 0.9, y - hh * 0.18, z + dir * 0.016));
    }
  };
  const ri0 = 0, ri1 = rows.length - 1;
  const F = S.face ?? {};
  lampOnFace(ri0, 1, F.head ?? { f: [0.6, 0.84], w: 0.36, inner: { key: 'lighto', w: 0.28 } }, M.head, M.black);
  lampOnFace(ri1, -1, F.tail ?? { f: [0.62, 0.88], w: 0.4, inner: { key: 'lightrev', w: 0.25 } }, M.tail, M.black);
  // lower valances and the rear garnish
  for (const [ri, dir, Fv] of [[ri0, 1, F.lowerF ?? 0.28], [ri1, -1, F.lowerR ?? 0.26]]) {
    const y0 = faceY(ri, 0), y1 = faceY(ri, Fv), w = faceEdge(ri, (y0 + y1) / 2) * 2 - 0.04;
    faces.push(box([w, y1 - y0, 0.03], { r: 0.015, rseg: 1 }).mat(...(S.chrome ? M.chrome : M.trim)).at(0, (y0 + y1) / 2, rows[ri][0][2] + dir * 0.01));
  }
  { const f = F.garnish ?? 0.75, y = faceY(ri1, f); const w = faceEdge(ri1, y) * 2 - 0.9; if (w > 0.1) faces.push(box([w, 0.05, 0.02], { r: 0, rseg: 1 }).mat(...(S.chrome ? M.chrome : M.black)).at(0, y, rows[ri1][0][2] - 0.008)); }

  const body = group(...bodyParts, ...faces, cabin, ...det).name(type);
  glass.name(type + '_glass');
  // the exported wheel is the front right one (kiln2swk centres it on its axle); the other three are preview only
  const wheel = swWheel(S.wheel ?? {}, wr, tw).name(type + '_wheel').at(wheelX, wr, zF);
  const meta = {
    wheels: [[-wheelX, -zF], [wheelX, -zF], [-wheelX, -zR], [wheelX, -zR]].map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]),
    wr: +wr.toFixed(3), L: +(L * 0.98).toFixed(3), W: +(W * 0.955).toFixed(3), H: +mid.ytop.toFixed(3), wb,
    // the game stands the driver at seat[2] - 0.45 and the head ends up ~0.82 above seat[2]: keep it under the roof
    seat: [seatX, +(-seatZ).toFixed(3), +Math.min(floorY + 0.2, top(uOf(seatZ - 0.15)) - 1.0).toFixed(3)],
  };
  // preview: wheels at the four corners (not exported)
  for (const [x, y] of meta.wheels) { if (x > 0 && -y > 0) continue; const c = swWheel(S.wheel ?? {}, wr, tw).at(x, wr, -y); if (x < 0) c.rot(0, 180, 0); c.o.userData.noExport = true; }
  return { body, glass, wheel, meta };
}

/** A wheel at the origin, axle along X, outer face toward +X: tyre (lathe profile), spoked rim, disc, caliper. */
function swWheel(o, r, w) {
  const rim = r * (o.rim ?? 0.66);
  const side = (w / 2) * 0.96;
  // tyre profile in (radius, axial) from the inner bead around the tread to the outer bead
  const prof = [];
  const bead = rim + 0.01, sh = r - 0.035;
  for (let k = 0; k <= 2; k++) prof.push([swLerp(bead, sh, k / 2), -side * (0.92 + 0.08 * Math.sin((Math.PI * k) / 2))]);
  for (let k = 1; k <= 5; k++) { const a = -Math.PI / 2 + (Math.PI * k) / 6; prof.push([sh + Math.cos(a) * 0.035 + 0.0, Math.sin(a) * side * 0.98]); }
  for (let k = 2; k >= 0; k--) prof.push([swLerp(bead, sh, k / 2), side * (0.92 + 0.08 * Math.sin((Math.PI * k) / 2))]);
  const tyre = lathe(prof.map(([rr, y]) => [rr, y]), { seg: o.seg ?? 28 }).rot(0, 0, -90).mat(...sw('rubber'));
  // rim: barrel + spoked face
  const barrel = cyl(rim, w * 0.78, { open: true, seg: 24, r: 0 }).rot(0, 0, 90).mat(...sw('disc'));
  const n = o.spokes ?? 5;
  const holes = [];
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2, span = (Math.PI * 2) / n * (o.open ?? 0.62);
    const pts = [];
    for (let q = 0; q <= 4; q++) { const a = a0 + (q / 4) * span; pts.push([Math.cos(a) * rim * 0.86, Math.sin(a) * rim * 0.86]); }
    for (let q = 2; q >= 0; q--) { const a = a0 + span * 0.15 + (q / 2) * span * 0.7; pts.push([Math.cos(a) * rim * 0.38, Math.sin(a) * rim * 0.38]); }
    holes.push(pts);
  }
  const face = extrude({ outer: shapes.circle(rim * 0.97, 30), holes }, 0.035, { bevel: 0 }).rot(0, 90, 0).at(w * 0.33, 0, 0).mat(...sw(o.rimMat ?? 'rim'));
  const hub = cyl(rim * 0.2, 0.04, { seg: 12, r: 0 }).rot(0, 0, 90).at(w * 0.36, 0, 0).mat(...sw(o.rimMat ?? 'rim'));
  const nuts = cyl(0.011, 0.03, { seg: 6, r: 0 }).rot(0, 0, 90).at(w * 0.38, rim * 0.14, 0).radial(o.nuts ?? 5, { axis: 'x' }).mat(...sw('chrome'));
  const disc = cyl(rim * 0.82, 0.026, { seg: 20, r: 0 }).rot(0, 0, 90).at(w * 0.05, 0, 0).mat(...sw('disc'));
  const cal = box([0.06, rim * 0.5, 0.11], { r: 0 }).at(w * 0.13, rim * 0.55, -rim * 0.3).rot(0, 0, 0).mat(...sw(o.caliper ?? 'housing'));
  return group(tyre, barrel, face, hub, nuts, disc, cal);
}
