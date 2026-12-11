// Coral Bay Bank: a walk-in branch on a shops_a plot (30 x 14 m). A coral-stone front with a portico; inside, the
// lobby with its counter, and the strongroom behind a round opening (the door itself is a prop, props/heist.kiln.js:
// vault_door, hung on hinge (7.15, 1.35, -0.8)). The numbers here are used by src/saltwater/game/heist.ts.
//   floor y 0.15 · lobby x -14.7..14.7, z -1..6.7 · counter x -13..-3, z 0.6 · strongroom x 3.6..14.5, z -6.6..-1.4
const IN = 32; // the "indoors" flag: lit by the ceiling, not the sun
const inM = (key, color, o = {}) => swM(key, color, { flags: IN, ...o });
const BANK = { fy: 0.15, ceil: 4.7, H: 6.2, par: 1.1, door: [9, 1.35, 1.5] };

function bank(name, lod) {
  const mb = new SwMB(), extra = [], W = 30, D = 14, { fy, ceil, H, par } = BANK;
  const M = { wall: swM('accent', '#f0c3a2'), trim: swM('accent', '#fff6e6'), roof: swM('roof'), dark: swM('darkframe'), glass: 'glass', brass: swM('brass'), cond: swM('condenser'), sign: swM('sign', '#14343c'), door: swM('doorpaint'), frame: swM('frame') };
  const Fs = swRectFaces(-W / 2, -D / 2, W / 2, D / 2), o = { depth: 0.28, sill: lod ? null : M.trim, door: M.door, flat: lod };
  const F = Fs.front, G = swGlassFor(F, 3.6, 1.2, 0, 4.2, '#24414a');
  // ---- outside: six tall windows either side of a 3 m wide way in
  const wins = [[1.2, 3.6], [4.8, 7.2], [8.4, 10.8], [19.2, 21.6], [22.8, 25.2], [26.4, 28.8]];
  const hole = { key: 'hole', mat: M.dark.mat };
  swFacade(mb, F, H + par, M.wall, [{ v0: 0, v1: 3.35, open: [...wins.map(([a, b]) => [a, b, undefined, 0.8, 4.2 - 0.85]), [13.5, 16.5, lod ? 'door' : hole]] }], { ...o, glass: G });
  if (!lod) mb.m.delete('hole');                                                       // (the way in stays open)
  // the portico: four fluted piers, a deep entablature with the name, steps
  const px = [9.6 - 0.2, 12.4, 17.0, 20.0 - 0.0].map((u) => u);
  for (const u of [11.3, 12.9, 17.1, 18.7]) {
    const c = swAt(F, u, 0, 0.75);
    if (lod) swProud(mb, F, u - 0.36, u + 0.36, 0, 4.3, 0.4, 1.1, M.trim);
    else {
      extra.push(cyl(0.34, 3.72, { seg: 12, top: 0.29, r: 0 }).at(c[0], 2.22, c[2]).mat(...M.trim.mat));
      swProud(mb, F, u - 0.46, u + 0.46, 0.0, 0.36, 0.3, 1.22, M.trim);
      swProud(mb, F, u - 0.44, u + 0.44, 4.04, 4.3, 0.3, 1.2, M.trim);
    }
  }
  swProud(mb, F, 10.6, 19.4, 4.3, 5.6, 0, 1.32, M.wall);
  swSlab(mb, F, 10.4, 19.6, 5.6, 0.2, 1.5, M.trim);
  swSlab(mb, F, 10.45, 19.55, 4.3, 0.12, 1.42, M.trim);
  if (!lod) {
    extra.push(swSignText('CORAL BAY BANK', 0, 4.66, D / 2 + 1.33, 0.62, { serif: true, key: 'brass', depth: 0.08 }));
    for (const u of [10.95, 19.05]) { const c = swAt(F, u, 0, 0.1); extra.push(sphere(0.17, { seg: 10 }).at(c[0], 3.1, c[2] + 0.12).mat(...sw('lightwarm'))); }
  }
  // bronze frames and transoms on the windows, a brass-lettered plaque, planters
  if (!lod) for (const [a, b] of wins) {
    const f = swM('darkframe', '#6b5230');
    for (const [u0, u1, v0, v1] of [[a, b, 0.8, 0.9], [a, b, 3.25, 3.35], [a, a + 0.1, 0.8, 3.35], [b - 0.1, b, 0.8, 3.35], [(a + b) / 2 - 0.05, (a + b) / 2 + 0.05, 0.8, 3.35], [a, b, 2.5, 2.58]]) swProud(mb, F, u0, u1, v0, v1, -0.27, -0.16, f, false);
    swProud(mb, F, a - 0.14, b + 0.14, 3.35, 3.62, 0, 0.1, M.trim);
  }
  // quoins, plinth, cornice
  for (const [a, b] of [[0, 0.8], [29.2, 30]]) swProud(mb, F, a, b, 0, H + par - 0.2, 0, 0.12, M.trim);
  swProud(mb, F, 0.8, 10.6, 0, 0.7, 0, 0.1, M.trim);
  swProud(mb, F, 19.4, 29.2, 0, 0.7, 0, 0.1, M.trim);
  for (const Fk of [Fs.front, Fs.right, Fs.back, Fs.left]) { swSlab(mb, Fk, -0.18, Fk.L + 0.18, H - 0.2, 0.28, 0.24, M.trim); swSlab(mb, Fk, -0.1, Fk.L + 0.1, H + par - 0.02, 0.14, 0.16, M.trim); }
  for (const [k, Fk] of [['right', Fs.right], ['back', Fs.back], ['left', Fs.left]]) {
    const gr = swGrid(Fk.L, 1, 0, H, k === 'back' ? 5 : 4.2, 1.2, 1.4, 2.6, () => false, 1.2);
    swFacade(mb, Fk, H + par, M.wall, gr.bands, { ...o, glass: swGlassFor(Fk, gr.pitch, gr.u0, 0, 4.2, '#24414a') });
  }
  swRoof(mb, swRectPts(-W / 2, -D / 2, W / 2, D / 2), H, par, M.roof, M.trim);
  if (!lod) swRoofPlant(mb, rand(11), -W / 2 + 2, -D / 2 + 2, W / 2 - 2, D / 2 - 3, H, { ...M, conc: swM('concrete') }, 4);
  if (lod) return mb.parts();

  // ================================================================= inside
  const floor = inM('terrazzo', '#e9e2d4', { tex: 'marble_tiles', rough: 0.35 }), wall = inM('plaster', '#f3e9d8'), wain = inM('accent', '#1f5a60'), ceilM = inM('plaster2', '#f4f0e6');
  const wood = inM('wood', '#8a5a36'), top = inM('terrazzo', '#dcd5c8', { rough: 0.3 }), brass = inM('brass', '#d8b15a'), steel = inM('frame', '#b4bec4', { rough: 0.45 }), steelD = inM('frame', '#8b969d', { rough: 0.5 }), dark = inM('darkframe', '#2a2f33');
  const lite = swM('neon2', '#fff3dc', { flags: IN + 4 }), cloth = inM('canvas', '#c9503f'), green = inM('canvas', '#2f7f78'), screen = swM('neon2', '#7fd6e6', { flags: IN + 4 }), leaf = inM('leaf', '#4f8a3c'), pot = inM('pot', '#c98b62'), paper = inM('plastic', '#efeae0');
  const q = (m, a, b, c, d, w) => mb.quad(m.key, m.mat, a, b, c, d, w);
  const bx = (m, lo, hi, f) => mb.box(m.key, m.mat, lo, hi, f);
  const xL = -14.7, xR = 14.7, zF = 6.65, zB = -1.0, oB = -2.6;
  // floor (cut where the strongroom's own begins), ceiling
  // (cream and sand squares, 1.4 m)
  const tileA = inM('sign', '#efe7d9', { rough: 0.3 }), tileB = inM('sign', '#d3c3aa', { rough: 0.3 });
  for (let i = 0; i < 21; i++) for (let j = 0; j < 7; j++) {
    const x0 = xL + i * 1.4, x1 = x0 + 1.4, z1 = zF + 0.4 - j * 1.4, z0 = Math.max(oB, z1 - 1.4);
    if (x0 > 2.9 && z1 < zB + 0.1) continue;
    q((i + j) % 2 ? tileA : tileB, [x0, fy, z1], [x1, fy, z1], [x1, fy, z0], [x0, fy, z0], [0, 1, 0]);
  }
  q(floor, [-1.6, fy, 7.4], [1.6, fy, 7.4], [1.6, fy, zF], [-1.6, fy, zF], [0, 1, 0]);
  q(wain, [-13.2, fy + 0.006, 5.6], [13.2, fy + 0.006, 5.6], [13.2, fy + 0.006, 5.45], [-13.2, fy + 0.006, 5.45], [0, 1, 0]);
  q(wain, [-13.2, fy + 0.006, 1.95], [13.2, fy + 0.006, 1.95], [13.2, fy + 0.006, 1.8], [-13.2, fy + 0.006, 1.8], [0, 1, 0]);
  q(ceilM, [xL, ceil, zF], [xR, ceil, zF], [xR, ceil, oB], [xL, ceil, oB], [0, -1, 0]);
  // coffers with lit panels
  for (const x of [-11, -5.5, 0, 5.5, 11]) {
    bx(lite, [x - 1.5, ceil - 0.05, 2.0], [x + 1.5, ceil - 0.02, 4.6], 'xXbzZ');
    for (const [a, b, c, d] of [[x - 1.62, 1.88, x + 1.62, 2.0], [x - 1.62, 4.6, x + 1.62, 4.72]]) bx(brass, [a, ceil - 0.1, b], [c, ceil, d], 'xXbzZ');
  }
  // walls: plaster over a teal wainscot with a brass rail
  const wallIn = (a, b, n) => { // a, b: [x, z]
    const p = (pt, y) => [pt[0], y, pt[1]], e = n.map((v) => v * 0.04);
    const r = (m, y0, y1, k) => q(m, [a[0] + e[0] * k, y0, a[1] + e[2] * k], [b[0] + e[0] * k, y0, b[1] + e[2] * k], [b[0] + e[0] * k, y1, b[1] + e[2] * k], [a[0] + e[0] * k, y1, a[1] + e[2] * k], n);
    r(wall, 1.25, ceil, 0); r(wain, fy, 1.2, 0.5); r(brass, 1.2, 1.26, 1); r(brass, fy, fy + 0.12, 1);
  };
  wallIn([xL, zF], [xL, oB], [1, 0, 0]);
  wallIn([xR, zF], [xR, zB], [-1, 0, 0]);
  wallIn([xL, oB], [3, oB], [0, 0, 1]);
  wallIn([3, oB], [3, zB], [-1, 0, 0]);
  // the front wall from inside: solid below and between the windows, the daylight as tall pale panels
  wallIn([xL, zF], [-1.55, zF], [0, 0, -1]); wallIn([1.55, zF], [xR, zF], [0, 0, -1]);
  q(wall, [-1.55, 3.35, zF], [1.55, 3.35, zF], [1.55, ceil, zF], [-1.55, ceil, zF], [0, 0, -1]);
  for (const s of [-1, 1]) q(wood, [s * 1.5, 0, 6.6], [s * 1.5, 0, 7.02], [s * 1.5, 3.35, 7.02], [s * 1.5, 3.35, 6.6], [-s, 0, 0]);
  q(wood, [-1.5, 3.35, 6.6], [1.5, 3.35, 6.6], [1.5, 3.35, 7.02], [-1.5, 3.35, 7.02], [0, -1, 0]);
  for (const [u0, u1] of wins) {
    const a = u0 - 15, b = u1 - 15, z = zF - 0.05;
    q(swM('neon2', '#cfe6ea'), [a, 1.4, z], [b, 1.4, z], [b, 3.6, z], [a, 3.6, z], [0, 0, -1]);
    for (const [x0, x1, y0, y1] of [[a - 0.08, b + 0.08, 1.3, 1.4], [a - 0.08, b + 0.08, 3.6, 3.7], [a - 0.08, a, 1.4, 3.6], [b, b + 0.08, 1.4, 3.6], [(a + b) / 2 - 0.03, (a + b) / 2 + 0.03, 1.4, 3.6], [a, b, 2.85, 2.91]]) bx(dark, [x0, y0, z - 0.06], [x1, y1, z], 'xXybz');
  }
  // the counter: timber with a stone top, brass stanchions and glass-green desk lamps, three positions
  bx(wood, [-13, fy, 0.3], [-3, 1.1, 0.95]); bx(top, [-13.15, 1.1, 0.15], [-2.85, 1.18, 1.1], 'xXyzZb');
  bx(brass, [-13.02, fy, 0.95], [-2.98, fy + 0.12, 0.98], 'xXyZ');
  for (let i = 0; i < 9; i++) bx(dark, [-12.6 + i * 1.1, 0.35, 0.95], [-11.75 + i * 1.1, 0.95, 0.965], 'xXyZb');
  bx(wood, [-3.65, fy, -2.6], [-3.0, 1.1, 0.3]); bx(top, [-3.8, 1.1, -2.6], [-2.85, 1.18, 0.3], 'xXyzZb');   // the return, shut at the wall
  for (const x of [-11.3, -8, -4.7]) {
    for (const d of [-1.1, 1.1]) bx(brass, [x + d - 0.02, 1.18, 0.55], [x + d + 0.02, 2.2, 0.59]);
    bx(brass, [x - 1.12, 2.2, 0.53], [x + 1.12, 2.25, 0.61], 'xXybzZ');
    bx(dark, [x - 0.75, 1.18, 0.35], [x - 0.3, 1.21, 0.6]); bx(dark, [x - 0.8, 1.26, 0.42], [x - 0.25, 1.62, 0.46], 'xXybzZ');
    q(screen, [x - 0.78, 1.28, 0.415], [x - 0.27, 1.28, 0.415], [x - 0.27, 1.6, 0.415], [x - 0.78, 1.6, 0.415], [0, 0, -1]);
    bx(paper, [x + 0.2, 1.18, 0.7], [x + 0.42, 1.2, 1.0]);
    extra.push(text(String([-11.3, -8, -4.7].indexOf(x) + 1), { size: 0.22, depth: 0.03, font: 'din', align: 'center', seg: 3, bevel: 0 }).at(x, 2.3, 0.58).mat(...brass.mat));
  }
  // behind it: a wall of pigeonholes and the name in brass
  bx(wood, [-13, fy, oB], [-4.6, 2.5, oB + 0.35], 'xXyZ');
  for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) q(dark, [-12.8 + i * 0.68, 0.35 + j * 0.53, oB + 0.352], [-12.25 + i * 0.68, 0.35 + j * 0.53, oB + 0.352], [-12.25 + i * 0.68, 0.78 + j * 0.53, oB + 0.352], [-12.8 + i * 0.68, 0.78 + j * 0.53, oB + 0.352], [0, 0, 1]);
  extra.push(swSignText('CORAL BAY BANK', -8.8, 3.1, oB + 0.05, 0.52, { serif: true, key: 'brass' }).mat(...brass.mat));
  // the waiting side: a rug, two sofas, a low table, palms in pots, a writing desk, the queue
  q(green, [-1.6, fy + 0.012, 6.2], [1.6, fy + 0.012, 6.2], [1.6, fy + 0.012, 2.4], [-1.6, fy + 0.012, 2.4], [0, 1, 0]);
  const sofa = (x, z, w, d, back) => {
    bx(cloth, [x - w / 2, 0.3, z - d / 2], [x + w / 2, 0.62, z + d / 2], 'xXyzZ');
    if (back === 'X') bx(cloth, [x + w / 2 - 0.2, 0.3, z - d / 2], [x + w / 2, 1.05, z + d / 2]);
    if (back === 'Z') bx(cloth, [x - w / 2, 0.3, z + d / 2 - 0.2], [x + w / 2, 1.05, z + d / 2]);
    for (const [a, b] of [[x - w / 2 + 0.1, z - d / 2 + 0.1], [x + w / 2 - 0.16, z - d / 2 + 0.1], [x - w / 2 + 0.1, z + d / 2 - 0.16], [x + w / 2 - 0.16, z + d / 2 - 0.16]]) bx(dark, [a, fy, b], [a + 0.06, 0.3, b + 0.06], 'xXzZ');
  };
  sofa(14.1, 3.6, 0.9, 2.6, 'X'); sofa(10.6, 6.0, 2.6, 0.9, 'Z');
  bx(wood, [10.4, 0.48, 3.2], [11.9, 0.54, 4.2], 'xXyzZb'); for (const [a, b] of [[10.5, 3.3], [11.74, 3.3], [10.5, 4.04], [11.74, 4.04]]) bx(brass, [a, fy, b], [a + 0.05, 0.48, b + 0.05], 'xXzZ');
  bx(paper, [10.8, 0.54, 3.5], [11.1, 0.56, 3.9]);
  for (const [x, z] of [[13.9, 6.0], [-13.9, 6.0], [-2.3, 6.1], [2.3, 6.1]]) {
    extra.push(cyl(0.26, 0.5, { seg: 10, top: 0.32, r: 0 }).at(x, fy + 0.25, z).mat(...pot.mat));
    const r = rand(Math.round(x * 10 + z)), pos = [], idx = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + r() * 0.4, L = 0.55 + r() * 0.35, c = Math.cos(a), s = Math.sin(a), k = pos.length, up = 0.9 + r() * 0.75;
      pos.push([x - s * 0.02, 0.6, z + c * 0.02], [x + s * 0.02, 0.6, z - c * 0.02], [x + c * L * 0.55 + s * 0.11, 0.6 + up, z + s * L * 0.55 - c * 0.11], [x + c * L * 0.55 - s * 0.11, 0.6 + up, z + s * L * 0.55 + c * 0.11], [x + c * L, 0.6 + up * 0.82, z + s * L]);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 3, k + 2, k + 4, k, k + 2, k + 1, k, k + 3, k + 2, k + 3, k + 4, k + 2);
    }
    extra.push(polys(pos, idx, { crease: 30 }).mat(...leaf.mat));
  }
  for (const [x, z] of [[-11, 3.2], [-8, 3.2], [-5, 3.2]]) { extra.push(cyl(0.16, 0.04, { seg: 10, r: 0 }).at(x, fy + 0.02, z).mat(...brass.mat), cyl(0.025, 0.95, { seg: 6, r: 0 }).at(x, fy + 0.48, z).mat(...brass.mat), sphere(0.05, { seg: 8 }).at(x, fy + 0.98, z).mat(...brass.mat)); }
  for (const x of [-9.5, -6.5]) extra.push(tube([[x - 1.5, 1.02, 3.2], [x, 0.78, 3.2], [x + 1.5, 1.02, 3.2]], 0.022, { rseg: 5 }).mat(...cloth.mat));
  bx(wood, [-14.6, 0.8, 2.6], [-13.9, 0.86, 4.6], 'xXyzZb'); bx(dark, [-14.5, fy, 2.7], [-14.4, 0.8, 4.5]);
  // a clock over the way in, pictures
  extra.push(cyl(0.42, 0.06, { seg: 20, r: 0 }).rot(90, 0, 0).at(0, 4.02, zF - 0.04).mat(...brass.mat), cyl(0.37, 0.065, { seg: 20, r: 0 }).rot(90, 0, 0).at(0, 4.02, zF - 0.045).mat(...paper.mat));
  bx(dark, [-0.015, 4.0, zF - 0.1], [0.015, 4.3, zF - 0.085], 'xXyzb'); bx(dark, [0, 4.0, zF - 0.1], [0.2, 4.03, zF - 0.085], 'xXyzb');
  for (const [z, c] of [[1.2, '#d98a5a'], [4.6, '#4f9aa8']]) { bx(brass, [-14.66, 1.7, z - 0.8], [-14.62, 2.9, z + 0.8]); q(inM('sign', c), [-14.615, 1.76, z - 0.74], [-14.615, 1.76, z + 0.74], [-14.615, 2.84, z + 0.74], [-14.615, 2.84, z - 0.74], [1, 0, 0]); }

  // ---------------------------------------------------------------- the strongroom wall and its round opening
  {
    const [cx, cy, R] = BANK.door, z = zB, n = 28, ring = (r, zz) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, Math.max(fy, cy + Math.sin(a) * r), zz]; });
    // the wall around it: from the circle out to a rectangle
    const x0 = 3, x1 = xR, rect = (p) => { const dx = p[0] - cx, dy = p[1] - cy, k = Math.min(dx > 0 ? (x1 - cx) / dx : dx < 0 ? (x0 - cx) / dx : 1e9, dy > 0 ? (ceil - cy) / dy : dy < 0 ? (fy - cy) / dy : 1e9); return [cx + dx * k, cy + dy * k, z]; };
    const corners = [[x1, ceil], [x0, ceil], [x0, fy], [x1, fy]];
    const inner = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * 1.72, Math.max(fy, cy + Math.sin(a) * 1.72), z]; });
    for (let i = 0; i < n; i++) {
      const a = inner[i], b = inner[(i + 1) % n], A = a[1] <= fy ? [a[0], fy, z] : rect(a), B = b[1] <= fy ? [b[0], fy, z] : rect(b);
      if (a[1] <= fy && b[1] <= fy) continue;
      q(wall, a, b, B, A, [0, 0, 1]);
      for (const c of corners) { const on = (P, Q) => (Math.abs(P[0] - c[0]) < 1e-6) !== (Math.abs(Q[0] - c[0]) < 1e-6) && (Math.abs(P[1] - c[1]) < 1e-6 || Math.abs(Q[1] - c[1]) < 1e-6 || true) && Math.min(P[0], Q[0]) - 1e-6 <= c[0] && Math.max(P[0], Q[0]) + 1e-6 >= c[0] && Math.min(P[1], Q[1]) - 1e-6 <= c[1] && Math.max(P[1], Q[1]) + 1e-6 >= c[1]; if (on(A, B)) mb.tri(wall.key, wall.mat, A, B, [c[0], c[1], z], [0, 0, 1]); }
    }
    // the steel frame: a proud ring, the tunnel through the 0.45 m wall
    const out = ring(1.8, z + 0.16), mid = ring(R + 0.02, z + 0.16), back = ring(R - 0.05, z - 0.45), base = ring(1.8, z);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, up = [(mid[i][0] - cx), (mid[i][1] - cy), 0];
      if (out[i][1] <= fy && out[j][1] <= fy) continue;
      q(steel, mid[i], mid[j], out[j], out[i], [0, 0, 1]); q(steel, out[i], out[j], base[j], base[i], up);
      q(steelD, mid[i], mid[j], back[j], back[i], up.map((v) => -v));
    }
    q(steelD, [cx - 1.1, fy + 0.004, z + 0.3], [cx + 1.1, fy + 0.004, z + 0.3], [cx + 1.1, fy + 0.004, z - 0.5], [cx - 1.1, fy + 0.004, z - 0.5], [0, 1, 0]);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.1, y = cy + Math.sin(a) * 1.63; if (y > fy + 0.1) extra.push(cyl(0.035, 0.05, { seg: 6, r: 0 }).rot(90, 0, 0).at(cx + Math.cos(a) * 1.63, y, z + 0.18).mat(...dark.mat)); }
    extra.push(text('STRONGROOM', { size: 0.26, depth: 0.04, font: 'serif', align: 'center', seg: 3, bevel: 0 }).at(cx, 3.42, z + 0.02).mat(...brass.mat));
    // the keypad beside it
    bx(dark, [11.35, 1.15, z], [11.7, 1.7, z + 0.08], 'xXybZ'); q(screen, [11.4, 1.52, z + 0.085], [11.65, 1.52, z + 0.085], [11.65, 1.65, z + 0.085], [11.4, 1.65, z + 0.085], [0, 0, 1]);
    for (let i = 0; i < 9; i++) bx(paper, [11.42 + (i % 3) * 0.085, 1.2 + Math.floor(i / 3) * 0.095, z + 0.08], [11.48 + (i % 3) * 0.085, 1.27 + Math.floor(i / 3) * 0.095, z + 0.095], 'xXybZ');
  }
  // ---------------------------------------------------------------- the strongroom
  {
    const a = 3.6, b = 14.5, z0 = -6.6, z1 = -1.45, c = 3.5, cx = BANK.door[0];
    for (let x = a; x < b - 0.1; x += 1.09) q(dark, [x, fy + 0.003, z1], [x + 0.025, fy + 0.003, z1], [x + 0.025, fy + 0.003, z0], [x, fy + 0.003, z0], [0, 1, 0]);
    for (let z = z1 - 1.2; z > z0; z -= 1.2) q(dark, [a, fy + 0.003, z], [b, fy + 0.003, z], [b, fy + 0.003, z - 0.025], [a, fy + 0.003, z - 0.025], [0, 1, 0]);
    q(inM('frame', '#a7b2b8', { rough: 0.5, metal: 0.3 }), [a, fy, z1 + 0.02], [b, fy, z1 + 0.02], [b, fy, z0], [a, fy, z0], [0, 1, 0]);
    q(steel, [a, c, z1], [b, c, z1], [b, c, z0], [a, c, z0], [0, -1, 0]);
    for (const x of [6, 9, 12]) bx(swM('neon2', '#e8f4ff', { flags: IN + 4 }), [x - 0.9, c - 0.04, -4.2], [x + 0.9, c - 0.02, -3.9], 'xXbzZ');
    q(steel, [a, fy, z1], [a, fy, z0], [a, c, z0], [a, c, z1], [1, 0, 0]);
    q(steel, [b, fy, z1], [b, fy, z0], [b, c, z0], [b, c, z1], [-1, 0, 0]);
    q(steel, [a, fy, z0], [b, fy, z0], [b, c, z0], [a, c, z0], [0, 0, 1]);
    for (let x = a + 1.2; x < b; x += 1.2) { q(dark, [x, 0.2, z0 + 0.004], [x + 0.02, 0.2, z0 + 0.004], [x + 0.02, c, z0 + 0.004], [x, c, z0 + 0.004], [0, 0, 1]); q(dark, [x, c - 0.004, z1], [x + 0.02, c - 0.004, z1], [x + 0.02, c - 0.004, z0], [x, c - 0.004, z0], [0, -1, 0]); }
    // the wall with the opening, from inside
    const R = 1.42, n = 20, cy = BANK.door[1];
    q(steel, [a, fy, z1], [cx - R, fy, z1], [cx - R, c, z1], [a, c, z1], [0, 0, -1]); q(steel, [cx + R, fy, z1], [b, fy, z1], [b, c, z1], [cx + R, c, z1], [0, 0, -1]);
    for (let i = 0; i < n; i++) { const t = (k) => (k / n) * Math.PI, p = (k) => [cx + Math.cos(t(k)) * R, cy + Math.sin(t(k)) * R, z1]; const u = p(i), v = p(i + 1); q(steel, u, v, [v[0], c, z1], [u[0], c, z1], [0, 0, -1]); }
    // deposit boxes: the back wall and the right-hand wall, small ones over big ones
    const box = inM('brass', '#c9a860', { rough: 0.5 }), boxD = inM('frame', '#8f9aa1');
    const boxes = (P, w, h, n0, n1, y0, m) => { for (let i = 0; i < n0; i++) for (let j = 0; j < n1; j++) P(i * w, y0 + j * h, w, h, (i * 7 + j * 3) % 5 === 0 ? boxD : m); };
    const backW = (u, v, w, h, m) => { bx(m, [4.2 + u + 0.02, v + 0.015, z0], [4.2 + u + w - 0.02, v + h - 0.015, z0 + 0.05], 'xXybZ'); bx(dark, [4.2 + u + w * 0.44, v + h * 0.4, z0 + 0.05], [4.2 + u + w * 0.56, v + h * 0.55, z0 + 0.065], 'xXybZ'); };
    boxes(backW, 0.64, 0.36, 15, 2, 0.35, boxD); boxes(backW, 0.48, 0.22, 20, 6, 1.15, box);
    const rightW = (u, v, w, h, m) => bx(m, [b - 0.05, v + 0.015, -6.0 + u + 0.02], [b, v + h - 0.015, -6.0 + u + w - 0.02], 'xybzZ');
    boxes(rightW, 0.5, 0.26, 8, 8, 0.4, box);
    // shelves down the left
    for (const y of [0.55, 1.15, 1.75]) bx(steelD, [a, y, -6.2], [a + 0.55, y + 0.04, -2.2], 'xXybzZ');
    for (const z of [-6.2, -4.2, -2.24]) bx(dark, [a + 0.5, fy, z], [a + 0.55, 2.2, z + 0.05], 'xXzZy');
    const r = rand(4), cash = inM('plastic', '#7fae84', { rough: 0.8 }), band = inM('plastic', '#f0ead8');
    for (const y of [0.59, 1.19, 1.79]) for (let i = 0; i < 9; i++) if (r() < 0.8) { const z = -6.0 + i * 0.42, h = 0.1 + Math.floor(r() * 3) * 0.09; bx(cash, [a + 0.08, y, z], [a + 0.46, y + h, z + 0.32]); bx(band, [a + 0.07, y, z + 0.13], [a + 0.47, y + h + 0.004, z + 0.19]); }
  }
  return [...mb.parts(), ...extra];
}
// walls as colliders: [x, -z, width, depth, turn, height]. The portico's piers, the front either side of the way in, the
// sides, the offices behind (solid), the strongroom's walls with the opening, counter, sofas.
const BANK_COLL = [
  [-8.25, -6.85, 13.5, 0.4, 0, 7], [8.25, -6.85, 13.5, 0.4, 0, 7], [-14.87, 0, 0.35, 14, 0, 7], [14.87, 0, 0.35, 14, 0, 7],
  [-5.9, 4.8, 17.9, 4.35, 0, 7], [0, 6.9, 30, 0.35, 0, 7], [3.3, 3.9, 0.6, 5.8, 0, 7], [5.35, 1.22, 4.75, 0.46, 0, 7], [12.6, 1.22, 4.6, 0.46, 0, 7],
  [-8, -0.62, 10.2, 0.8, 0, 1.18], [-3.3, 1.15, 0.8, 2.9, 0, 1.18], [14.1, -3.6, 0.9, 2.6, 0, 0.9], [10.6, -6.0, 2.6, 0.9, 0, 0.9], [11.15, -3.7, 1.5, 1, 0, 0.5],
  [-3.7, -7.75, 0.7, 0.7, 0, 4.3], [-2.1, -7.75, 0.7, 0.7, 0, 4.3], [2.1, -7.75, 0.7, 0.7, 0, 4.3], [3.7, -7.75, 0.7, 0.7, 0, 4.3],
  [3.85, 4.2, 0.5, 4, 0, 2.2], [-14.25, -3.6, 0.7, 2, 0, 0.85],
];
