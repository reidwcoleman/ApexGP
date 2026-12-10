// Port and water: four shipping containers, the stunt ramp, a cabin cruiser and a speedboat (bows +x).
use('../sw.lib.js');
use('props.lib.js');
// ISO 40 ft container: corrugated walls, corner posts and castings, door end with locking bars
const container = (key, x) => {
  const L = 12.19, W = 2.44, H = 2.59, parts = [];
  parts.push(box([W - 0.06, H - 0.1, L - 0.08], { r: 0 }).at(0, H / 2, 0).mat(...sw(key)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(box([0.12, H, 0.12], { r: 0 }).at(sx * (W / 2 - 0.06), H / 2, sz * (L / 2 - 0.06)).mat(...sw(key)));
    for (const y of [0.06, H - 0.06]) parts.push(box([0.17, 0.12, 0.17], { r: 0 }).at(sx * (W / 2 - 0.08), y, sz * (L / 2 - 0.08)).mat(...sw('contdark')));
  }
  for (const y of [0.08, H - 0.08]) for (const sx of [-1, 1]) parts.push(box([0.1, 0.16, L], { r: 0 }).at(sx * (W / 2 - 0.05), y, 0).mat(...sw(key)));
  for (const xx of [-0.85, -0.35, 0.35, 0.85]) parts.push(cyl(0.025, H - 0.3, { seg: 6, r: 0 }).at(xx, H / 2, L / 2 + 0.02).mat(...sw('contdark')));
  parts.push(box([0.02, H - 0.25, 0.02], { r: 0 }).at(0, H / 2, L / 2 + 0.005).mat(...sw('contdark')));
  return swPlace(group(...parts), 'container_' + 'abcd'[['cont_red', 'cont_blue', 'cont_green', 'cont_orange'].indexOf(key)], x);
};
['cont_red', 'cont_blue', 'cont_green', 'cont_orange'].forEach((k, i) => container(k, i * 3.2));
// stunt ramp: a steel wedge rising from 0 at z = -4.5 to 2.2 m at z = +4.5 (the game's ramp physics match this),
// tread-plate deck, open truss sides, a lip at the top
{
  const W = 2.2, rise = (z) => ((z + 4.5) / 9) * 2.2, parts = [];
  parts.push(polys([[-W, 0.0, -4.5], [W, 0.0, -4.5], [-W, 2.2, 4.5], [W, 2.2, 4.5]], [0, 2, 1, 1, 2, 3], { crease: 10 }).mat(...sw('tread')));
  parts.push(polys([[-W, 2.2, 4.5], [W, 2.2, 4.5], [-W, 0, 4.5], [W, 0, 4.5]], [0, 2, 1, 1, 2, 3], { crease: 10 }).mat(...sw('rampframe')));
  for (const x of [-W - 0.06, W + 0.06]) {
    parts.push(swRod([[x, 0.0, -4.5], [x, 2.2, 4.5]], 0.07, { rseg: 4 }).mat(...sw('rampframe')));
    parts.push(swRod([[x, 0.05, -4.5], [x, 0.05, 4.5]], 0.06, { rseg: 4 }).mat(...sw('rampframe')));
    for (const z of [-1.5, 1.5, 4.45]) parts.push(swRod([[x, 0.05, z], [x, rise(z), z]], 0.05, { rseg: 4 }).mat(...sw('rampframe')));
    for (const [z0, z1] of [[-1.5, 1.5], [1.5, 4.45]]) parts.push(swRod([[x, 0.05, z0], [x, rise(z1) - 0.05, z1]], 0.035, { rseg: 4 }).mat(...sw('rampframe')));
  }
  for (let i = 0; i < 7; i++) { const z = -3.8 + i * 1.3; parts.push(box([2 * W, 0.04, 0.05], { r: 0 }).at(0, rise(z) + 0.03, z).rot(-13.75, 0, 0).mat(...sw('yellow'))); }
  parts.push(box([2 * W + 0.2, 0.12, 0.18], { r: 0 }).at(0, 2.2, 4.45).mat(...sw('yellow')));
  swPlace(group(...parts), 'ramp_a', 15);
}
// boats: deep-V hulls (bow +x), the cruiser with a cabin, flybridge top and twin outboards; the runabout with a console
{
  const L = 9.4, B = 3.0, h = swHull(L, B, { freeboard: 1.05, draft: 0.6 }), parts = [...h.parts];
  parts.push(box([3.6, 1.0, 2.2], { r: 0.25, rseg: 1 }).at(0.3, 1.45, 0).mat(...sw('hull')));
  parts.push(box([2.9, 0.42, 2.26], { r: 0.12, rseg: 1 }).at(0.45, 1.62, 0).mat(...sw('boatglass')));
  parts.push(box([1.1, 0.05, 2.1], { r: 0.02, rseg: 1 }).rot(0, 0, -32).at(2.25, 1.62, 0).mat(...sw('boatglass')));
  parts.push(box([2.4, 0.07, 2.5], { r: 0.03, rseg: 1 }).at(-0.6, 2.75, 0).mat(...sw('canvas')));
  for (const z of [-1.15, 1.15]) for (const xx of [-1.7, 0.5]) parts.push(cyl(0.025, 0.85, { seg: 6, r: 0 }).at(xx, 2.3, z).mat(...sw('chrome')));
  parts.push(box([1.8, 0.38, 2.3], { r: 0.15, rseg: 1 }).at(-3.1, 1.08, 0).mat(...sw('cushion')));
  parts.push(box([0.25, 0.55, 2.4], { r: 0.08, rseg: 1 }).at(-4.0, 1.25, 0).mat(...sw('cushion')));
  for (const z of [-0.55, 0.55]) parts.push(box([0.45, 0.85, 0.38], { r: 0.1, rseg: 1 }).at(-4.95, 0.62, z).mat(...sw('motor')), box([0.12, 0.7, 0.1], { r: 0 }).at(-4.95, -0.05, z).mat(...sw('motor')));
  parts.push(swRod([[3.0, 1.45, -1.05], [3.9, 1.5, -0.45], [4.45, 1.55, 0], [3.9, 1.5, 0.45], [3.0, 1.45, 1.05]], 0.025, { rseg: 5 }).mat(...sw('chrome')));
  swPlace(group(...parts), 'boat_a', 30, 0, { ao: false });
}
{
  const L = 6.8, B = 2.35, h = swHull(L, B, { freeboard: 0.8, draft: 0.5, hull: 'hullnavy', deck: 'cushion', deckColor: '#ece6d6', bottom: 'hull' }), parts = [...h.parts];
  parts.push(box([0.85, 0.75, 1.2], { r: 0.12, rseg: 1 }).at(0.3, 1.05, 0).mat(...sw('hull')));
  parts.push(box([0.05, 0.42, 1.3], { r: 0.02, rseg: 1 }).rot(0, 0, -35).at(0.8, 1.5, 0).mat(...sw('boatglass')));
  parts.push(box([1.4, 0.32, 1.8], { r: 0.12, rseg: 1 }).at(-1.8, 0.88, 0).mat(...sw('cushion', '#ece6d6')));
  parts.push(box([0.5, 1.0, 0.42], { r: 0.1, rseg: 1 }).at(-3.55, 0.55, 0).mat(...sw('motor')));
  swPlace(group(...parts), 'boat_b', 42, 0, { ao: false });
}
swPropsScene({ ramp_a: { ...SW_PLACED.ramp_a, ao: { size: 256, maxDist: 1.2 } } });
