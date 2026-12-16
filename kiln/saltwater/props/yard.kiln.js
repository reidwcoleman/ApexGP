// What stands between the houses and the road: shade trees (a live oak, wide and low, hung with moss; a flame tree in
// flower), clipped hedge, three fences (board, picket, chain-link), a timber power pole with its transformer, bins.
// Everything here is placed by the hundred (world/yards.ts), so each has few triangles and the trees a far version.
use('../sw.lib.js');
use('props.lib.js');

/** sprays of leaves through a flattened ball: each a kinked, pointed pair of blades, thickest on top and outside */
function swSpray(c, R, n, size, flat, seed, key, low = -0.45) {
  const r = rand(seed), pos = [], idx = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, y = low + r() * (1 - low), e = Math.sqrt(Math.max(0, 1 - y * y)), d = R * (0.45 + 0.6 * Math.sqrt(r()));
    const p = [c[0] + Math.cos(a) * e * d * 1.18, c[1] + y * d * flat, c[2] + Math.sin(a) * e * d * 1.18], s = size * (0.65 + r() * 0.7);
    const b = a + (r() - 0.5) * 2.4, tilt = -0.35 + r() * 0.75, T = [Math.cos(b) * Math.cos(tilt) * s, Math.sin(tilt) * s, Math.sin(b) * Math.cos(tilt) * s], W = [-Math.sin(b) * s * 0.3, (r() - 0.5) * s * 0.25, Math.cos(b) * s * 0.3];
    const k = pos.length, at = (t, w, h) => [p[0] + T[0] * t + W[0] * w, p[1] + T[1] * t + W[1] * w + h, p[2] + T[2] * t + W[2] * w];
    pos.push(at(-0.5, 0, 0), at(0.02, 1, -s * 0.1), at(0.55, 0, -s * 0.06), at(0.02, -1, -s * 0.1));
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return polys(pos, idx, { crease: 89, side: 'double' }).mat(...sw(key));
}

// ---- trees: a short thick trunk, limbs that reach out and up, leaf clumps along them
const tree = (lod, o) => {
  const r = rand(o.seed), p = [], crowns = [];
  p.push(swRod([[0, -0.1, 0], [0.06, o.fork * 0.5, 0.03], [0, o.fork, 0]], o.r, { rseg: lod ? 5 : 9 }).mat(...sw('bark2', o.bark)));
  const n = lod ? 4 : o.limbs;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.7, L = o.reach * (0.72 + r() * 0.4), up = o.rise * (0.65 + r() * 0.6);
    const at = (t, k) => [Math.cos(a + k) * L * t, o.fork + up * Math.pow(t, o.lift), Math.sin(a + k) * L * t];
    const path = [[0, o.fork - 0.25, 0], at(0.33, 0.1), at(0.66, -0.12), at(1, 0.05)];
    p.push(swRod(path, o.r * 0.48, { rseg: lod ? 3 : 5 }).mat(...sw('bark2', o.bark)));
    crowns.push([path[3], 1.05], [path[2].map((v, k) => v + (k === 1 ? 0.55 : 0)), 0.95]);
  }
  crowns.push([[0.2, o.fork + o.rise * 1.15, -0.1], 1.25]);
  crowns.forEach(([c, k], i) => {
    const R = o.leaf * k * (0.85 + r() * 0.3);
    // nothing but leaves: dark ones all through the middle and underneath, lighter ones over the top and out to a ragged edge
    if (lod) p.push(swSpray(c, R * 0.8, 26, 1.4, o.flat, 60 + i + o.seed, 'leaf3', -1), swSpray(c, R * 1.12, 26, 1.1, o.flat, 90 + i + o.seed, i % 2 ? 'leaf' : 'leaf2', -0.5));
    else p.push(
      swSpray(c, R * 0.62, o.leaves, 0.82, o.flat, 60 + i + o.seed, 'leaf3', -1),
      swSpray(c, R * 1.0, o.leaves, 0.68, o.flat, 90 + i + o.seed, i % 3 ? 'leaf3' : 'leaf', -0.8),
      swSpray(c, R * 1.2, Math.round(o.leaves * 1.3), 0.5, o.flat, 120 + i + o.seed, i % 2 ? 'leaf' : 'leaf2', -0.35),
    );
    if (o.flower) { const fl = []; for (let q = 0; q < (lod ? 4 : 14); q++) { const a = r() * 6.28, e = 0.15 + r() * 1.1, s = R * 1.02; fl.push(sphere(lod ? 0.34 : 0.19, { seg: 4 }).scale(1, 0.55, 1).at(c[0] + Math.cos(a) * Math.cos(e) * s * 1.12, c[1] + Math.sin(e) * s * o.flat, c[2] + Math.sin(a) * Math.cos(e) * s * 1.12)); } p.push(group(...fl).mat(...sw('flamingo', o.flower))); }
  });
  return group(...p);
};
const OAK = { seed: 5, fork: 2.1, r: 0.34, limbs: 7, reach: 3.7, rise: 2.5, lift: 0.75, leaf: 1.5, leaves: 58, flat: 0.8, bark: '#6f665a' };
const FLAME = { seed: 23, fork: 2.6, r: 0.22, limbs: 5, reach: 3.3, rise: 1.9, lift: 0.6, leaf: 1.4, leaves: 52, flat: 0.5, bark: '#8f8676', flower: '#e2391b' };
swPlace(tree(false, OAK), 'oak', 0, 0, { colliders: [[0, 0, 0.7, 0.7, 0, 4]] });
swPlace(tree(true, OAK), 'oak_lod', 14);
swPlace(tree(false, FLAME), 'flametree', 28, 0, { colliders: [[0, 0, 0.5, 0.5, 0, 4]] });
swPlace(tree(true, FLAME), 'flametree_lod', 42);

// ---- hedge: 3 m of it, clipped, never quite square
{
  const h = (lod) => { const r = rand(9), p = [box([3.04, 1.16, 0.72], { r: lod ? 0 : 0.1, rseg: 1 }).at(0, 0.58, 0).mat(...sw('hedge'))]; if (!lod) for (let i = 0; i < 7; i++) p.push(swLeaves([-1.3 + i * 0.43, 0.72 + r() * 0.2, 0], 0.46, 16, 0.12, 80 + i, i % 2 ? 'leaf' : 'leaf2')); return group(...p); };
  swPlace(h(false), 'hedgerow', 54, 0, { colliders: [[0, 0, 3, 0.7, 0, 1.15]], soft: 1 });
  swPlace(h(true), 'hedgerow_lod', 60);
}
// ---- fences, 2.4 m a panel with the post at its left end
{
  const post = (w, h, m) => box([w, h, w], { r: 0 }).at(-1.2, h / 2, 0).mat(...m);
  const r = rand(4), B = [post(0.11, 1.95, sw('stain'))];
  for (const y of [0.4, 1.5]) B.push(box([2.4, 0.09, 0.05], { r: 0 }).at(0, y, -0.05).mat(...sw('stain')));
  for (let i = 0; i < 12; i++) B.push(box([0.185, 1.78 + r() * 0.05, 0.022], { r: 0 }).rot(0, 0, (r() - 0.5) * 0.8).at(-1.1 + i * 0.2, 0.93, 0).mat(...sw('wood', i % 4 === 1 ? '#a08a72' : '#b59d82')));
  swPlace(group(...B), 'fence_board', 66, 0, { colliders: [[0, 0, 2.4, 0.12, 0, 1.85]], breakable: 1 });
  const K = [post(0.1, 1.12, sw('gutter'))];
  for (const y of [0.3, 0.78]) K.push(box([2.4, 0.07, 0.035], { r: 0 }).at(0, y, -0.03).mat(...sw('gutter')));
  for (let i = 0; i < 15; i++) K.push(box([0.085, 0.92, 0.02], { r: 0 }).at(-1.06 + i * 0.16, 0.54, 0).mat(...sw('gutter')));
  swPlace(group(...K), 'fence_picket', 70, 0, { colliders: [[0, 0, 2.4, 0.1, 0, 1]], breakable: 1 });
  // chain-link: wires crossing, far enough apart to read as mesh from the pavement
  const C = [cyl(0.03, 1.6, { seg: 6, r: 0 }).at(-1.2, 0.8, 0).mat(...sw('pole')), cyl(0.02, 2.4, { seg: 5, r: 0 }).rot(0, 0, 90).at(0, 1.5, 0).mat(...sw('pole'))];
  for (let i = -7; i < 12; i++) for (const s of [1, -1]) {
    const x0 = Math.max(-1.2, -1.2 + i * 0.2), y0 = 0.06 + (x0 - (-1.2 + i * 0.2)), x1 = Math.min(1.2, -1.2 + i * 0.2 + 1.42), y1 = 0.06 + (x1 - (-1.2 + i * 0.2)), L = Math.hypot(x1 - x0, y1 - y0);
    if (x1 - x0 < 0.05) continue;
    C.push(box([L, 0.012, 0.004], { r: 0 }).rot(0, 0, 45).at((x0 + x1) / 2, (y0 + y1) / 2, 0).scale(s, 1, 1).mat(...sw('pole', '#aab0b4')));
  }
  swPlace(group(...C), 'fence_link', 74, 0, { colliders: [[0, 0, 2.4, 0.08, 0, 1.55]], breakable: 1 });
}
// ---- the power pole: creosoted timber, a crossarm with insulators, a transformer can, a street lamp on a curved arm (+z)
{
  const P = [
    cyl(0.17, 10.4, { seg: 9, r: 0, top: 0.12 }).at(0, 5.2, 0).mat(...sw('wood', '#6b5846')),
    box([2.3, 0.13, 0.11], { r: 0 }).at(0, 9.6, 0.14).mat(...sw('wood', '#75624f')),
    box([1.5, 0.11, 0.1], { r: 0 }).at(0, 8.5, 0.14).mat(...sw('wood', '#75624f')),
    cyl(0.27, 0.95, { seg: 12, r: 0.04 }).at(0.42, 7.5, 0).mat(...sw('condenser', '#9aa09f')),
    box([0.3, 0.06, 0.1], { r: 0 }).at(0.2, 7.75, 0).mat(...sw('darkframe')),
    cyl(0.05, 0.22, { seg: 6, r: 0 }).at(0.42, 8.08, 0).mat(...sw('ceramic')),
    box([0.22, 0.4, 0.12], { r: 0.02, rseg: 1 }).at(0, 1.7, 0.2).mat(...sw('condenser')),
    cyl(0.025, 5.6, { seg: 5, r: 0 }).at(0.1, 4.5, 0.15).mat(...sw('darkframe')),
  ];
  for (const x of [-1.05, -0.55, 0.55, 1.05]) P.push(cyl(0.045, 0.2, { seg: 6, r: 0 }).at(x, 9.76, 0.14).mat(...sw('ceramic')));
  swPlace(group(...P), 'utilpole', 80, 0, { colliders: [[0, 0, 0.36, 0.36, 0, 10]] });
}
// ---- two wheelie bins at the kerb: one for rubbish, one for recycling
{
  const bin = (x, c, lid, ry) => group(
    box([0.5, 0.85, 0.6], { r: 0.04, rseg: 1 }).at(0, 0.53, 0).mat(...sw('plastic', c)), box([0.56, 0.06, 0.68], { r: 0.02, rseg: 1 }).rot(3, 0, 0).at(0, 0.99, 0.01).mat(...sw('plastic', lid)),
    cyl(0.02, 0.44, { seg: 6, r: 0 }).rot(0, 0, 90).at(0, 0.95, -0.36).mat(...sw('black')), ...[-0.24, 0.24].map((q) => cyl(0.11, 0.05, { seg: 10, r: 0 }).rot(0, 0, 90).at(q, 0.11, -0.26).mat(...sw('rubber'))),
  ).rot(0, ry, 0).at(x, 0, 0);
  swPlace(group(bin(-0.36, '#2f4a35', '#253b2a', 4), bin(0.36, '#2a4d7c', '#d9b51f', -6)), 'bins', 84, 0, { colliders: [[0, 0, 1.3, 0.66, 0, 1]], breakable: 1 });
}
const na = (n) => [n, { ...SW_PLACED[n], ao: false }];
swPropsScene(Object.fromEntries(Object.keys(SW_PLACED).map(na)));
