// Beach: striped umbrellas, loungers, the lifeguard tower, a lawn flamingo.
use('../sw.lib.js');
use('props.lib.js');
// umbrella: 8 striped panels around a pole, a little finial
const umbrella = (a, b) => {
  const parts = [cyl(0.025, 2.35, { seg: 6, r: 0 }).at(0, 1.175, 0).mat(...sw('frame'))];
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2, R = 1.3, top = [0, 2.35, 0];
    const p0 = [Math.cos(a0) * R, 1.88, Math.sin(a0) * R], p1 = [Math.cos(a1) * R, 1.88, Math.sin(a1) * R];
    const m = [Math.cos((a0 + a1) / 2) * R * 0.98, 1.82, Math.sin((a0 + a1) / 2) * R * 0.98];
    parts.push(polys([top, p0, m, p1], [0, 2, 1, 0, 3, 2], { crease: 30, side: 'double' }).mat(...sw(i % 2 ? a : b)));
    parts.push(polys([p0, m, [p0[0], 1.8, p0[2]], [m[0], 1.74, m[2]]], [0, 2, 1, 1, 2, 3], { side: 'double' }).mat(...sw(i % 2 ? a : b)));
  }
  parts.push(sphere(0.05, { seg: 6 }).at(0, 2.38, 0).mat(...sw('frame')));
  return group(...parts);
};
swPlace(umbrella('stripe1', 'stripe2'), 'umbrella_a', 0);
swPlace(umbrella('teal', 'stripe2'), 'umbrella_b', 3);
// lounger: aluminium frame, a raised back, a cushion
swPlace(group(
  box([0.6, 0.06, 1.25], { r: 0.02, rseg: 1 }).at(0, 0.36, -0.3).mat(...sw('cushion', '#e9e2cf')),
  box([0.6, 0.06, 0.72], { r: 0.02, rseg: 1 }).rot(-38, 0, 0).at(0, 0.58, 0.55).mat(...sw('cushion', '#e9e2cf')),
  ...[[-0.28, -0.9], [0.28, -0.9], [-0.28, 0.6], [0.28, 0.6]].map(([x, z]) => box([0.03, 0.33, 0.03], { r: 0 }).at(x, 0.165, z).mat(...sw('frame'))),
  box([0.03, 0.03, 1.6], { r: 0 }).at(0.3, 0.32, -0.15).mat(...sw('frame')), box([0.03, 0.03, 1.6], { r: 0 }).at(-0.3, 0.32, -0.15).mat(...sw('frame')),
), 'lounger', 6);
// lifeguard tower: a pastel hut on stilts, a ramp down to the sand, shutters, a striped roof and a flag
{
  const hut = [];
  for (const [x, z] of [[-1.5, -1.3], [1.5, -1.3], [-1.5, 1.3], [1.5, 1.3]]) hut.push(box([0.2, 2.6, 0.2], { r: 0 }).at(x, 1.3, z).mat(...sw('wood', '#d8d0c0')));
  hut.push(box([3.4, 0.15, 3.0], { r: 0 }).at(0, 2.65, 0).mat(...sw('wood', '#d8d0c0')));
  hut.push(box([3.0, 2.0, 2.6], { r: 0.03, rseg: 1 }).at(0, 3.72, 0).mat(...sw('teal')));
  hut.push(box([2.3, 0.9, 0.04], { r: 0 }).at(0, 4.05, 1.31).mat(...sw('glass')), box([0.04, 0.9, 1.6], { r: 0 }).at(1.51, 4.05, 0).mat(...sw('glass')), box([0.04, 0.9, 1.6], { r: 0 }).at(-1.51, 4.05, 0).mat(...sw('glass')));
  hut.push(box([0.9, 1.6, 0.05], { r: 0 }).at(0.8, 3.5, -1.31).mat(...sw('yellow')));
  for (let i = 0; i < 6; i++) hut.push(box([3.5, 0.1, 3.1], { r: 0 }).at(0, 4.82 + i * 0.1, 0).scale(1 - i * 0.1, 1, 1 - i * 0.1).mat(...sw(i % 2 ? 'stripe1' : 'stripe2')));
  hut.push(box([3.4, 0.06, 0.1], { r: 0 }).at(0, 3.25, 1.5).mat(...sw('wood', '#d8d0c0')));
  for (const x of [-1.6, 1.6]) hut.push(box([0.06, 0.9, 0.06], { r: 0 }).at(x, 3.15, 1.5).mat(...sw('wood', '#d8d0c0')));
  hut.push(box([4.1, 0.08, 1.0], { r: 0 }).rot(0, 0, -38).at(3.25, 1.3, 0.2).mat(...sw('wood', '#cfc5b2')));
  hut.push(cyl(0.03, 2.2, { seg: 6, r: 0 }).at(-1.3, 6.1, -1.1).mat(...sw('frame')), box([0.7, 0.42, 0.01], { r: 0 }).at(-0.95, 6.95, -1.1).mat(...sw('red')));
  swPlace(group(...hut), 'lifeguard', 11);
}
// lawn flamingo
swPlace(group(
  sphere(0.13, { seg: 10 }).scale(0.75, 0.62, 1.3).at(0, 0.62, -0.02).mat(...sw('flamingo')),
  swRod([[0, 0.66, 0.12], [0, 0.82, 0.2], [0, 0.95, 0.12], [0, 0.99, 0.2]], 0.022, { rseg: 6 }).mat(...sw('flamingo')),
  sphere(0.042, { seg: 8 }).at(0, 1.0, 0.22).mat(...sw('flamingo')),
  cone(0.016, 0.08, { seg: 6 }).rot(90, 0, 0).at(0, 0.99, 0.29).mat(...sw('black')),
  cyl(0.006, 0.55, { seg: 4, r: 0 }).at(0.03, 0.27, 0).mat(...sw('flamingo')), cyl(0.006, 0.55, { seg: 4, r: 0 }).at(-0.03, 0.27, 0).mat(...sw('flamingo')),
), 'flamingo', 16);
swPropsScene({ lifeguard: { ...SW_PLACED.lifeguard, ao: { size: 256, maxDist: 1 } } });
