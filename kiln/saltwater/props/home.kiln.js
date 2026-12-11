// The inside of a home you own (src/saltwater/game/homes.ts): one open room 13 x 8.5 m, a glass wall and a balcony on
// +z (the game hangs it over the bay, facing the city), kitchen back left, lounge by the glass, bed on the right.
// Floor y 0, front door at (-4.6, -4.25), bed (4.4, -1.9), wardrobe (1.4, -3.9), the money table (-1.2, 1.5).
use('../sw.lib.js');
use('props.lib.js');
const IN = 32, M = (k, c, o = {}) => sw(k, c, { flags: IN, ...o });
const P = [], add = (p) => (P.push(p), p);
const b = (lo, hi, m, r = 0) => add(box([hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], r ? { r, rseg: 2 } : { r: 0 }).at((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2).mat(...m));
const wall = M('plaster', '#f4ece0'), feat = M('accent', '#1f5560'), oak = M('wood', '#c99b6b'), oakD = M('wood', '#7c5234'), slab = M('sign', '#e8e2d8', { rough: 0.3 }), dark = M('darkframe', '#2a2d31'), brass = M('brass', '#d9b35e'), white = M('plastic', '#eeeae2'), sofaM = M('canvas', '#d7694f'), sofaD = M('canvas', '#b9513a'), linen = M('canvas', '#efe7d8'), teal = M('canvas', '#2f7f78'), must = M('canvas', '#e0a13c'), rug = M('canvas', '#e9d9bf'), rugB = M('canvas', '#c9694e'), ceil = M('plaster2', '#f7f3ea'), steel = M('frame', '#b9c2c7', { rough: 0.35 }), leaf = M('leaf', '#4d8a3e'), pot = M('pot', '#d19468'), glow = sw('neon2', '#ffe2b0', { flags: IN + 4 }), tv = sw('neon2', '#4f9fd0', { flags: IN + 4 });
const X = 6.5, Z = 4.25, H = 3.0;
// shell: boards, ceiling, three walls; the glass side is only frames (the view is the point)
b([-X, -0.1, -Z], [X, 0, Z], oak); b([-X, H, -Z], [X, H + 0.1, Z + 0.4], ceil);
b([-X - 0.1, 0, -Z], [-X, H, Z], wall); b([X, 0, -Z], [X + 0.1, H, Z], feat); b([-X, 0, -Z - 0.1], [X, H, -Z], wall);
for (const s of [-1, 1]) b([s > 0 ? X - 0.03 : -X, 0, -Z], [s > 0 ? X : -X + 0.03, 0.12, Z], white);
b([-X, 0, -Z], [X, 0.12, -Z + 0.03], white);
for (let i = 0; i <= 5; i++) { const x = -X + (i * 13) / 5; if (i !== 2) b([x - 0.035, 0, Z - 0.05], [x + 0.035, H, Z + 0.05], dark); }
b([-X, H - 0.14, Z - 0.05], [X, H, Z + 0.05], dark); b([-X, 0, Z - 0.05], [-X + 5.2, 0.05, Z + 0.05], dark); b([-X + 7.8, 0, Z - 0.05], [X, 0.05, Z + 0.05], dark);
// the balcony: decking, a glass rail with a timber cap, two loungers, a planter
b([-X - 0.1, -0.16, Z], [X + 0.1, -0.02, 6.3], M('wood', '#a77c56'));
for (let i = 0; i <= 6; i++) { const x = -X + (i * 13) / 6; b([x - 0.025, 0, 6.18], [x + 0.025, 1.02, 6.23], steel); }
b([-X, 1.02, 6.14], [X, 1.07, 6.27], oakD); b([-X, 0.1, 6.19], [X, 0.13, 6.22], steel); for (const y of [0.35, 0.57, 0.8]) b([-X, y, 6.195], [X, y + 0.012, 6.215], steel);
for (const x of [2.6, 4.6]) { b([x - 0.35, 0.22, 4.7], [x + 0.35, 0.32, 5.9], linen, 0.03); add(box([0.7, 0.09, 0.8], { r: 0.03, rseg: 2 }).rot(48, 0, 0).at(x, 0.55, 4.62).mat(...linen)); for (const [a, c] of [[-0.3, 4.75], [0.3, 4.75], [-0.3, 5.85], [0.3, 5.85]]) b([x + a - 0.025, 0, c - 0.025], [x + a + 0.025, 0.22, c + 0.025], oakD); }
// the front door, a coat rail
b([-5.12, 0, -Z], [-4.08, 2.14, -Z + 0.05], dark); b([-5.05, 0, -Z + 0.05], [-4.15, 2.08, -Z + 0.09], feat); add(sphere(0.04, { seg: 10 }).at(-4.28, 1.02, -Z + 0.15).mat(...brass)); b([-3.9, 1.7, -Z], [-3.2, 1.76, -Z + 0.04], oakD);
// the kitchen: a run along the left wall, an island with stools
b([-X, 0.1, -3.2], [-5.86, 0.9, 1.0], feat); b([-X, 0.9, -3.24], [-5.82, 0.95, 1.04], slab); b([-X, 0, -3.15], [-5.95, 0.1, 0.95], dark);
for (let i = 1; i < 6; i++) b([-5.862, 0.14, -3.2 + i * 0.7 - 0.006], [-5.855, 0.87, -3.2 + i * 0.7 + 0.006], dark);
for (let i = 0; i < 6; i++) b([-5.858, 0.76, -3.0 + i * 0.7], [-5.83, 0.78, -2.7 + i * 0.7], brass);
b([-X, 1.55, -3.2], [-6.1, 2.35, -0.4], oakD); b([-X, 0.95, -3.2], [-X + 0.02, 1.55, 1.0], M('sign', '#a9d3cc', { rough: 0.3 }));
b([-X, 0.1, -4.2], [-5.75, 2.1, -3.3], steel, 0.02); b([-5.75, 0.3, -3.42], [-5.71, 1.9, -3.38], dark);
b([-6.35, 0.951, -0.3], [-5.95, 0.96, 0.4], dark); add(tube([[-6.4, 0.95, -1.6], [-6.4, 1.25, -1.6], [-6.18, 1.28, -1.6], [-6.16, 1.15, -1.6]], 0.016, { rseg: 6 }).mat(...brass)); b([-6.35, 0.951, -1.95], [-5.98, 0.957, -1.3], steel);
b([-4.6, 0, -2.2], [-3.7, 0.92, 0.2], oakD); b([-4.75, 0.92, -2.3], [-3.55, 0.97, 0.3], slab);
for (const z of [-1.7, -1.0, -0.3]) add(group(cyl(0.18, 0.05, { seg: 14, r: 0.01 }).at(-3.15, 0.68, z).mat(...sofaM), cyl(0.02, 0.66, { seg: 6, r: 0 }).at(-3.15, 0.33, z).mat(...dark), cyl(0.17, 0.02, { seg: 14, r: 0 }).at(-3.15, 0.01, z).mat(...dark)));
for (const z of [-1.6, -0.4]) { add(cyl(0.006, 0.9, { seg: 5, r: 0 }).at(-4.15, 2.55, z).mat(...dark)); add(sphere(0.13, { seg: 14 }).at(-4.15, 2.02, z).mat(...glow)); }
add(sphere(0.2, { seg: 14 }).scale(1, 0.4, 1).at(-4.1, 1.03, -1.1).mat(...pot)); for (const [x, z, c] of [[-4.18, -1.14, must], [-4.03, -1.04, sofaM], [-4.12, -1.0, must]]) add(sphere(0.055, { seg: 8 }).at(x, 1.1, z).mat(...c));
// the lounge: a corner sofa facing the glass, a rug, the low table the money goes on, a lamp, the television
b([-3.2, 0.004, 0.2], [1.2, 0.016, 3.5], rugB); b([-3.05, 0.016, 0.35], [1.05, 0.02, 3.35], rug);
b([-2.7, 0.12, -0.35], [0.5, 0.42, 0.55], sofaM, 0.05); b([-2.7, 0.42, -0.4], [0.5, 0.82, -0.1], sofaD, 0.07); b([-2.9, 0.12, -0.4], [-2.66, 0.6, 0.55], sofaD, 0.06); b([0.46, 0.12, -0.4], [0.7, 0.6, 0.55], sofaD, 0.06);
for (const [x, c, r] of [[-2.3, teal, 14], [-1.8, must, -10], [0.1, teal, -16]]) add(box([0.44, 0.4, 0.13], { r: 0.05, rseg: 2 }).rot(-18, r, 0).at(x, 0.62, 0.05).mat(...c));
for (const x of [-1.9, -1.1, -0.3]) b([x - 0.39, 0.42, -0.08], [x + 0.39, 0.5, 0.52], sofaM, 0.04);
b([-2.0, 0.36, 1.05], [-0.4, 0.42, 1.95], oakD, 0.015); for (const [x, z] of [[-1.9, 1.13], [-0.5, 1.13], [-1.9, 1.87], [-0.5, 1.87]]) b([x - 0.025, 0, z - 0.025], [x + 0.025, 0.36, z + 0.025], dark);
b([1.0, 0, 1.6], [1.5, 0.42, 3.5], oakD); b([1.2, 0.46, 1.75], [1.25, 1.5, 3.35], dark); b([1.19, 0.5, 1.79], [1.2, 1.46, 3.31], tv); b([1.15, 0.42, 2.4], [1.35, 0.47, 2.7], dark);
add(cyl(0.16, 0.03, { seg: 14, r: 0 }).at(-3.4, 0.015, 0.1).mat(...brass)); add(tube([[-3.4, 0, 0.1], [-3.4, 1.6, 0.1], [-3.15, 1.86, 0.25], [-2.95, 1.72, 0.38]], 0.014, { rseg: 6 }).mat(...brass)); add(sphere(0.14, { seg: 14 }).at(-2.93, 1.62, 0.4).mat(...glow));
// the bed: oak frame and headboard against the teal wall, linen, a throw, bedside tables, lamps
b([4.0, 0.1, -2.95], [X - 0.08, 0.34, -0.85], oakD, 0.02); b([4.04, 0.34, -2.88], [X - 0.12, 0.58, -0.92], linen, 0.06); b([3.98, 0.4, -2.9], [5.0, 0.615, -0.9], teal, 0.05); b([X - 0.1, 0.1, -3.05], [X - 0.02, 1.25, -0.75], oakD, 0.02);
for (const z of [-2.4, -1.4]) add(box([0.45, 0.16, 0.8], { r: 0.07, rseg: 3 }).rot(0, 0, 14).at(6.02, 0.68, z).mat(...white));
for (const z of [-3.5, -0.4]) { b([5.95, 0, z - 0.24], [X - 0.04, 0.5, z + 0.24], oakD, 0.015); add(cyl(0.06, 0.22, { seg: 12, r: 0.01 }).at(6.2, 0.61, z).mat(...brass)); add(cyl(0.15, 0.2, { seg: 14, top: 0.11, r: 0, open: true }).at(6.2, 0.82, z).mat(...glow)); }
b([3.2, 0.004, -3.3], [5.4, 0.014, -0.4], M('canvas', '#d9c7a8'));
// the wardrobe, a mirror, a desk with the laptop
b([0.5, 0, -Z], [2.5, 2.3, -3.62], oakD); for (const x of [1.17, 1.83]) b([x - 0.005, 0.06, -3.622], [x + 0.005, 2.25, -3.615], dark); for (const x of [1.05, 1.29, 1.95]) b([x - 0.01, 0.95, -3.62], [x + 0.01, 1.25, -3.59], brass);
b([2.75, 0.3, -Z], [3.45, 2.1, -Z + 0.05], brass); b([2.8, 0.35, -Z + 0.05], [3.4, 2.05, -Z + 0.056], M('frame', '#dfe9ec', { rough: 0.05, metal: 0.9 }));
b([-2.4, 0.72, -Z], [-0.6, 0.76, -3.6], oak); for (const x of [-2.35, -0.65]) b([x - 0.02, 0, -3.66], [x + 0.02, 0.72, -3.62], dark); b([-1.75, 0.76, -4.0], [-1.35, 0.775, -3.72], steel); add(box([0.4, 0.26, 0.012], { r: 0 }).rot(-14, 0, 0).at(-1.55, 0.9, -4.02).mat(...tv));
add(group(box([0.46, 0.05, 0.46], { r: 0.02, rseg: 2 }).at(-1.5, 0.46, -3.2).mat(...must), box([0.46, 0.45, 0.05], { r: 0.02, rseg: 2 }).at(-1.5, 0.78, -2.98).mat(...must), ...[[-1.7, -3.4], [-1.3, -3.4], [-1.7, -3.0], [-1.3, -3.0]].map(([x, z]) => cyl(0.014, 0.45, { seg: 6, r: 0 }).at(x, 0.225, z).mat(...dark))));
// pictures, plants
for (const [x0, x1, y0, y1, c] of [[-2.3, -1.5, 1.35, 2.35, '#d9825a'], [-1.35, -0.7, 1.35, 1.85, '#4f9aa8'], [-1.35, -0.7, 1.98, 2.35, '#e3b04b']]) { b([x0, y0, -Z], [x1, y1, -Z + 0.035], oakD); b([x0 + 0.05, y0 + 0.05, -Z + 0.035], [x1 - 0.05, y1 - 0.05, -Z + 0.04], M('sign', c)); }
add(cyl(0.32, 0.02, { seg: 24, r: 0 }).rot(90, 0, 0).at(-1.9, 1.95, -Z + 0.045).mat(...M('sign', '#f3e3c3')));
const r = rand(3);
for (const [x, z, k] of [[-6.0, 3.6, 1.25], [6.0, 3.6, 1.1], [-5.9, 5.6, 0.9], [3.6, 5.95, 0.5]]) {
  add(cyl(0.2 * k, 0.42 * k, { seg: 12, top: 0.26 * k, r: 0 }).at(x, 0.21 * k, z).mat(...pot));
  const pos = [], idx = [];
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + r() * 0.4, L = (0.5 + r() * 0.35) * k, c = Math.cos(a), s = Math.sin(a), n = pos.length, up = (0.6 + r() * 0.7) * k, y = 0.4 * k; pos.push([x - s * 0.02, y, z + c * 0.02], [x + s * 0.02, y, z - c * 0.02], [x + c * L * 0.5 + s * 0.12 * k, y + up, z + s * L * 0.5 - c * 0.12 * k], [x + c * L * 0.5 - s * 0.12 * k, y + up, z + s * L * 0.5 + c * 0.12 * k], [x + c * L, y + up * 0.75, z + s * L]); idx.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 3, n + 2, n + 4, n, n + 2, n + 1, n, n + 3, n + 2, n + 3, n + 4, n + 2); }
  add(polys(pos, idx, { crease: 30 }).mat(...leaf));
}
group(...P).name('home_in');
camera({ from: [-4.6, 1.9, -3.6], at: [1.5, 0.9, 2.2], fov: 78 });
// [x, -z, width, depth, turn, height]
scene({ meta: { kit: 'props', objects: { home_in: { ao: { size: 1024, maxDist: 1.2, samples: 128 }, colliders: [
  [0, 4.35, 13.4, 0.3, 0, 3], [-6.6, 0, 0.3, 13, 0, 3], [6.6, 0, 0.3, 13, 0, 3], [-4.0, -4.25, 5.1, 0.12, 0, 3], [3.95, -4.25, 5.2, 0.12, 0, 3], [0, -6.25, 13.4, 0.2, 0, 1.1],
  [-6.2, 1.1, 0.8, 4.3, 0, 0.95], [-6.1, 3.75, 0.8, 0.95, 0, 2.1], [-4.15, 1.0, 1.2, 2.6, 0, 0.97], [-1.1, -0.1, 3.6, 0.95, 0, 0.8], [-1.2, -1.5, 1.6, 0.9, 0, 0.42], [1.25, -2.55, 0.5, 1.9, 0, 1.5],
  [5.25, 1.9, 2.5, 2.2, 0, 0.6], [1.5, 3.95, 2, 0.7, 0, 2.3], [-1.5, 3.9, 1.8, 0.7, 0, 0.76], [6.2, 3.5, 0.6, 0.5, 0, 0.5], [6.2, 0.4, 0.6, 0.5, 0, 0.5], [2.6, -5.3, 0.7, 1.4, 0, 0.5], [4.6, -5.3, 0.7, 1.4, 0, 0.5],
] } } } });
