// Airport and headland: the airliner (jet_a), the business jet (jet_b), the lighthouse with its keeper's house.
// Jets face +z (nose), tail at -z, wheels on the ground.
use('../sw.lib.js');
use('props.lib.js');
/** A jet from a few dimensions. */
function swJet(J) {
  const P = [];
  const { L, z0, R, cy } = J;                                // length, tail z, fuselage radius, centreline height
  const zN = z0 + L;
  // fuselage: nose cone, constant barrel, an upswept tail cone
  P.push(loft([
    { at: [0, cy - R * 0.15, z0], size: [R * 0.2, R * 0.25] },
    { at: [0, cy + R * 0.45, z0 + L * 0.06], size: [R * 0.9, R * 0.8] },
    { at: [0, cy + R * 0.2, z0 + L * 0.16], size: [R * 1.7, R * 1.6] },
    { at: [0, cy, z0 + L * 0.27], size: [R * 2, R * 2] },
    { at: [0, cy, zN - L * 0.12], size: [R * 2, R * 2] },
    { at: [0, cy - R * 0.08, zN - L * 0.05], size: [R * 1.7, R * 1.75] },
    { at: [0, cy - R * 0.2, zN - L * 0.015], size: [R * 0.8, R * 0.9] },
    { at: [0, cy - R * 0.25, zN], size: [R * 0.05, R * 0.05] },
  ], { axis: 'z', seg: 18, steps: 4, p: 2 }).mat(...sw('livery')));
  // cheat line and belly stripe (thin skins just outside the barrel)
  for (const [key, a0, a1] of [['jetcoral', -0.18, -0.05], ['jetteal', -0.32, -0.22]]) for (const sd of [1, -1]) {
    const pos = [], idx = [], za = z0 + L * 0.2, zb = zN - L * 0.08, n = 6;
    for (let i = 0; i <= n; i++) { const z = za + ((zb - za) * i) / n; for (const a of [a0, a1]) pos.push([sd * Math.cos(a) * (R + 0.012), cy + Math.sin(a) * (R + 0.012), z]); }
    for (let i = 0; i < n; i++) { const k = i * 2; idx.push(...(sd < 0 ? [k, k + 2, k + 1, k + 1, k + 2, k + 3] : [k, k + 1, k + 2, k + 1, k + 3, k + 2])); }
    P.push(polys(pos, idx, { crease: 40 }).mat(...sw(key)));
  }
  // cabin windows: one dark quad each, and the cockpit glazing
  {
    const pos = [], idx = [], wy = cy + R * 0.28, wx = Math.sqrt(R * R - (R * 0.28) ** 2) + 0.015;
    for (let z = z0 + L * 0.24; z < zN - L * 0.14; z += J.pitch) for (const sd of [1, -1]) {
      const k = pos.length; pos.push([sd * wx, wy - 0.17, z], [sd * wx, wy - 0.17, z + 0.26], [sd * wx, wy + 0.17, z + 0.26], [sd * wx, wy + 0.17, z]);
      idx.push(...(sd < 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
    }
    P.push(polys(pos, idx, { crease: 10 }).mat(...sw('jetwin')));
    // cockpit glazing: a band wrapping over the nose between two stations (section sizes as in the loft above)
    const sec = (z) => {
      const K = [[zN - L * 0.12, 2, 2, 0], [zN - L * 0.05, 1.7, 1.75, -0.08], [zN - L * 0.015, 0.8, 0.9, -0.2]];
      let i = z < K[1][0] ? 0 : 1; const t = (z - K[i][0]) / (K[i + 1][0] - K[i][0]);
      return [0, 1, 2, 3].map((j) => (j === 0 ? z : K[i][j] + (K[i + 1][j] - K[i][j]) * t));
    };
    const gp = [], gi = [], za = zN - L * 0.042, zb = zN - L * 0.026, m = 8;
    for (const z of [za, zb]) { const [, w, h, c] = sec(z); for (let j = 0; j <= m; j++) { const th = (0.1 + (0.8 * j) / m) * Math.PI; gp.push([Math.cos(th) * (w * R / 2 + 0.1), cy + c * R + Math.sin(th) * (h * R / 2 + 0.1), z]); } }
    for (let j = 0; j < m; j++) gi.push(j, j + m + 1, j + 1, j + 1, j + m + 1, j + m + 2);
    P.push(polys(gp, gi, { crease: 60, side: 'double' }).mat(...sw('jetwin', '#0c1418', { rough: 0.35 })));
  }
  // wings (low, swept, with dihedral), tailplane, fin: lofted lens sections along their span
  const wing = (span, rootZ, rootC, tipZ, tipC, y0, y1, t0, t1, key) => loft([
    { at: [-span, y1, tipZ], size: [tipC, t1] }, { at: [0, y0, rootZ], size: [rootC, t0] }, { at: [span, y1, tipZ], size: [tipC, t1] },
  ], { axis: 'x', seg: 10, steps: 1, p: 1.6 }).mat(...sw(key));
  P.push(wing(J.span / 2, J.wingZ, J.wingC, J.wingZ - J.span * 0.2, J.wingC * 0.28, J.wingY, J.wingY + J.span * 0.035, 0.5, 0.14, 'livery'));
  for (const sd of [1, -1]) P.push(box([0.12, J.span * 0.045, J.wingC * 0.22], { r: 0 }).rot(0, 0, sd * -12).at(sd * J.span / 2, J.wingY + J.span * 0.035 + J.span * 0.02, J.wingZ - J.span * 0.2 - 0.2).mat(...sw('jetcoral')));
  P.push(wing(J.tailSpan / 2, J.tailZ, J.tailC, J.tailZ - J.tailSpan * 0.28, J.tailC * 0.4, J.tailY, J.tailY + 0.25, 0.28, 0.1, 'livery'));
  P.push(loft([{ at: [0, J.finY0, J.finZ], size: [0.4, J.finC] }, { at: [0, J.finY1, J.finZ - (J.finY1 - J.finY0) * 0.75], size: [0.14, J.finC * 0.45] }], { axis: 'y', seg: 10, steps: 1, p: 1.6 }).mat(...sw('jetteal')));
  // engines: nacelles (lathe along z) with a dark fan face, on pylons (under the wing or on the rear fuselage)
  for (const [ex, ey, ez] of J.engines) {
    const r = J.engR, l = J.engL;
    P.push(lathe([[r * 0.92, 0], [r, l * 0.08], [r, l * 0.6], [r * 0.82, l * 0.92], [r * 0.55, l]], { seg: 14 }).rot(-90, 0, 0).at(ex, ey, ez + l / 2).mat(...sw('nacelle')));
    P.push(cyl(r * 0.88, 0.05, { seg: 14, r: 0 }).rot(90, 0, 0).at(ex, ey, ez + l / 2 - 0.08).mat(...sw('motor')));
    P.push(cone(r * 0.25, r * 0.5, { seg: 8 }).rot(90, 0, 0).at(ex, ey, ez + l / 2 - 0.3).mat(...sw('nacelle')));
    if (J.pylon === 'wing') P.push(box([0.25, J.wingY - ey - r * 0.3, l * 0.7], { r: 0 }).at(ex, (J.wingY + ey + r) / 2 - 0.05, ez - l * 0.05).mat(...sw('livery')));
    else P.push(box([Math.abs(ex) - R * 0.6, 0.25, l * 0.5], { r: 0 }).at(ex / 2 + Math.sign(ex) * R * 0.3, ey, ez).mat(...sw('livery')));
  }
  // landing gear: nose leg and two mains, each with tyres
  const gear = (x, z, n, legH) => {
    P.push(cyl(0.09, legH, { seg: 6, r: 0 }).at(x, legH / 2 + J.tyreR * 0.6, z).mat(...sw('belly')));
    for (let i = 0; i < n; i++) P.push(cyl(J.tyreR, J.tyreW, { seg: 12, r: 0.03 }).rot(0, 0, 90).at(x + (i - (n - 1) / 2) * (J.tyreW + 0.08), J.tyreR, z).mat(...sw('tyre')));
  };
  gear(0, zN - L * 0.12, 2, cy - R - J.tyreR * 0.4);
  for (const sd of [1, -1]) gear(sd * J.mainX, J.mainZ, 2, cy - R * 0.7 - J.tyreR * 0.4);
  // belly fairing
  P.push(box([R * 1.6, R * 0.5, L * 0.22], { r: R * 0.24, rseg: 1 }).at(0, cy - R * 0.78, J.wingZ - J.wingC * 0.1).mat(...sw('belly')));
  return group(...P);
}
swPlace(swJet({ L: 38.2, z0: -19.4, R: 1.98, cy: 3.57, pitch: 0.52, span: 34.2, wingZ: -0.5, wingC: 7.2, wingY: 2.45,
  tailSpan: 12.8, tailZ: -15.6, tailC: 3.6, tailY: 4.5, finY0: 5.0, finY1: 11.75, finZ: -14.2, finC: 5.6,
  engines: [[-5.6, 1.62, -1.2], [5.6, 1.62, -1.2]], engR: 1.0, engL: 4.4, pylon: 'wing', tyreR: 0.56, tyreW: 0.36, mainX: 3.0, mainZ: -3.2 }), 'jet_a', 0);
swPlace(swJet({ L: 21.0, z0: -11.1, R: 1.05, cy: 1.88, pitch: 0.75, span: 17.0, wingZ: 0.4, wingC: 3.4, wingY: 1.05,
  tailSpan: 6.2, tailZ: -9.4, tailC: 1.8, tailY: 5.75, finY0: 2.4, finY1: 5.9, finZ: -7.2, finC: 3.0,
  engines: [[-1.95, 2.55, -6.1], [1.95, 2.55, -6.1]], engR: 0.52, engL: 2.6, pylon: 'body', tyreR: 0.3, tyreW: 0.18, mainX: 1.5, mainZ: -0.8 }), 'jet_b', 30);
// lighthouse: banded tapering tower, gallery with a railing, a glazed lantern room with a dome, the keeper's house
{
  const P = [], H = 25.5, r0 = 3.2, r1 = 2.1, rr = (y) => swLerp(r0, r1, y / H);
  P.push(cyl(3.4, 1.0, { seg: 20, r: 0 }).at(0, 0.5, 0).mat(...sw('stone')));
  const bands = 6;
  for (let i = 0; i < bands; i++) { const ya = 1 + ((H - 1) * i) / bands, yb = 1 + ((H - 1) * (i + 1)) / bands; P.push(lathe([[rr(ya), 0], [rr(yb), yb - ya]], { seg: 20 }).at(0, ya, 0).mat(...sw(i % 2 ? 'lhred' : 'lhwhite'))); }
  P.push(cyl(r1 + 0.75, 0.3, { seg: 20, r: 0 }).at(0, H + 0.15, 0).mat(...sw('lhwhite')));
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; P.push(box([0.05, 1.0, 0.05], { r: 0 }).at(Math.cos(a) * (r1 + 0.65), H + 0.8, Math.sin(a) * (r1 + 0.65)).mat(...sw('lantern'))); }
  P.push(swRod(Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return [Math.cos(a) * (r1 + 0.65), H + 1.3, Math.sin(a) * (r1 + 0.65)]; }), 0.04, { per: 1 }).mat(...sw('lantern')));
  P.push(cyl(1.5, 0.4, { seg: 12, r: 0 }).at(0, H + 0.5, 0).mat(...sw('lantern')));
  P.push(cyl(1.45, 2.1, { seg: 12, r: 0 }).at(0, H + 1.75, 0).mat(...sw('glass')));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; P.push(box([0.06, 2.1, 0.06], { r: 0 }).at(Math.cos(a) * 1.47, H + 1.75, Math.sin(a) * 1.47).mat(...sw('lantern'))); }
  P.push(cyl(0.6, 1.0, { seg: 10, r: 0 }).at(0, H + 1.6, 0).mat(...sw('lightbeam')));
  P.push(lathe([[1.65, 0], [1.4, 0.5], [0.8, 1.05], [0.15, 1.3], [0.0, 1.32]], { seg: 14 }).at(0, H + 2.8, 0).mat(...sw('lantern')));
  P.push(cyl(0.05, 0.6, { seg: 6, r: 0 }).at(0, H + 4.35, 0).mat(...sw('lantern')));
  // keeper's house to +x: stucco walls, a hipped tile roof, windows, a door; joined to the tower by a short link
  P.push(box([7.0, 2.9, 5.0], { r: 0.03, rseg: 1 }).at(8.5, 1.45, 0).mat(...sw('lhwhite')));
  P.push(loft([{ at: [8.5, 2.85, 0], size: [7.8, 5.8], p: 12 }, { at: [8.5, 4.6, 0], size: [3.2, 0.3], p: 12 }], { axis: 'y', seg: 16, steps: 1 }).mat(...sw('rooftile')));
  P.push(box([2.2, 2.4, 2.6], { r: 0.03, rseg: 1 }).at(4.2, 1.2, 0).mat(...sw('lhwhite')));
  for (const x of [6.4, 10.6]) for (const sd of [1, -1]) P.push(box([1.1, 1.2, 0.06], { r: 0 }).at(x, 1.7, sd * 2.52).mat(...sw('glass')), box([1.3, 0.1, 0.12], { r: 0 }).at(x, 1.05, sd * 2.54).mat(...sw('lhred')));
  P.push(box([1.0, 2.1, 0.06], { r: 0 }).at(8.5, 1.05, 2.52).mat(...sw('lhred')));
  P.push(box([0.6, 1.6, 0.6], { r: 0 }).at(10.6, 4.0, 0.8).mat(...sw('lhwhite')));
  swPlace(group(...P), 'lighthouse', 60, 0, { ao: { size: 512, maxDist: 2.5 } });
}
swPropsScene();
