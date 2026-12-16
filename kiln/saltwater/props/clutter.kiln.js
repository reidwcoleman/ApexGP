// The street's small things, for detail on the sidewalks: a concrete planter of bougainvillea, a parking meter, a
// mailbox, a street-name post, a cafe table with two chairs, a traffic cone, a bike rack, a potted fan palm.
// Light on triangles (there are hundreds of each); the light ones fly when hit (world/loose.ts).
use('../sw.lib.js');
use('props.lib.js');

// ---- planter: a cast-concrete trough, dark soil, a clipped shrub with pink bougainvillea through it
{
  const r = rand(3), P = [
    box([1.6, 0.55, 0.62], { r: 0.03, rseg: 1 }).at(0, 0.275, 0).mat(...sw('concrete', '#d9d2c5')),
    box([1.68, 0.06, 0.7], { r: 0.02, rseg: 1 }).at(0, 0.56, 0).mat(...sw('concrete', '#cfc7b8')),
    box([1.48, 0.04, 0.5], { r: 0 }).at(0, 0.54, 0).mat(...sw('black', '#2b2118')),
    swClump(0.42, 11, 'hedge').at(-0.42, 0.78, 0),
    swClump(0.46, 12, 'hedge').at(0.36, 0.8, 0.02),
  ];
  const fl = [];
  for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 1.3, y = 0.7 + r() * 0.42, z = (r() - 0.5) * 0.52; fl.push(sphere(0.055, { seg: 5 }).at(x, y, z)); }
  P.push(group(...fl).mat(...sw('flamingo', '#e0338f')));
  swPlace(group(...P), 'planter', 0, 0, { colliders: [[0, 0, 1.68, 0.7, 0, 0.6]] });
}
// ---- parking meter: a pole and a head with a dial window
swPlace(group(
  cyl(0.035, 1.1, { seg: 8, r: 0 }).at(0, 0.55, 0).mat(...sw('darkframe')),
  box([0.2, 0.3, 0.14], { r: 0.04, rseg: 2 }).at(0, 1.25, 0).mat(...sw('pole', '#59616a')),
  box([0.13, 0.09, 0.02], { r: 0 }).at(0, 1.3, 0.072).mat(...sw('glass')),
  box([0.06, 0.02, 0.02], { r: 0 }).at(0, 1.18, 0.072).mat(...sw('black')),
  cyl(0.06, 0.03, { seg: 8, r: 0 }).at(0, 0.015, 0).mat(...sw('darkframe')),
), 'meter', 3, 0, { colliders: [[0, 0, 0.22, 0.16, 0, 1.4]], breakable: 1 });
// ---- mailbox: blue steel box with a domed top, a pull-down slot, on four short legs
swPlace(group(
  box([0.5, 0.68, 0.52], { r: 0.02, rseg: 1 }).at(0, 0.62, 0).mat(...sw('paint', '#22408f')),
  cyl(0.26, 0.5, { seg: 14, r: 0 }).rot(0, 0, 90).scale(1, 0.55, 1).at(0, 0.96, 0).mat(...sw('paint', '#22408f')),
  box([0.34, 0.05, 0.03], { r: 0.01, rseg: 1 }).at(0, 0.9, 0.27).mat(...sw('darkframe')),
  box([0.3, 0.14, 0.01], { r: 0 }).at(0, 0.62, 0.265).mat(...sw('sign', '#e9edf2')),
  ...[[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]].map(([x, z]) => box([0.05, 0.28, 0.05], { r: 0 }).at(x, 0.14, z).mat(...sw('darkframe'))),
), 'mailbox', 5, 0, { colliders: [[0, 0, 0.52, 0.54, 0, 1.15]], breakable: 1 });
// ---- street-name post: two green blades crossed at the top, a one-way arrow below
swPlace(group(
  cyl(0.04, 3.2, { seg: 8, r: 0 }).at(0, 1.6, 0).mat(...sw('pole')),
  box([0.95, 0.2, 0.025], { r: 0 }).at(0.32, 3.05, 0).mat(...sw('sign', '#1f7a4a')),
  box([0.025, 0.2, 0.95], { r: 0 }).at(0, 2.82, 0.32).mat(...sw('sign', '#1f7a4a')),
  box([0.7, 0.24, 0.02], { r: 0 }).at(0.22, 2.4, 0.03).mat(...sw('sign', '#f4f4f0')),
  box([0.46, 0.07, 0.025], { r: 0 }).at(0.18, 2.4, 0.045).mat(...sw('black')),
  cyl(0.07, 0.04, { seg: 8, r: 0 }).at(0, 0.02, 0).mat(...sw('darkframe')),
), 'signpost', 7, 0, { colliders: [[0, 0, 0.12, 0.12, 0, 3.2]], breakable: 1 });
// ---- cafe set: a round marble-topped bistro table and two rattan chairs facing it
{
  const chair = (z, ry) => group(
    box([0.42, 0.04, 0.42], { r: 0.015, rseg: 1 }).at(0, 0.46, 0).mat(...sw('wood', '#b88b5a')),
    box([0.42, 0.42, 0.03], { r: 0.02, rseg: 1 }).rot(-8, 0, 0).at(0, 0.7, -0.2).mat(...sw('wood', '#b88b5a')),
    ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, zz]) => cyl(0.015, 0.46, { seg: 6, r: 0 }).at(x, 0.23, zz).mat(...sw('darkframe'))),
  ).rot(0, ry, 0).at(0, 0, z);
  swPlace(group(
    cyl(0.33, 0.035, { seg: 18, r: 0 }).at(0, 0.74, 0).mat(...sw('terrazzo', '#eeeae2')),
    cyl(0.025, 0.72, { seg: 8, r: 0 }).at(0, 0.37, 0).mat(...sw('darkframe')),
    cyl(0.2, 0.025, { seg: 12, r: 0 }).at(0, 0.012, 0).mat(...sw('darkframe')),
    cyl(0.035, 0.12, { seg: 8, r: 0 }).at(0.1, 0.81, 0.05).mat(...sw('glass')),
    chair(-0.62, 0), chair(0.62, 180),
  ), 'cafe', 9.5, 0, { colliders: [[0, 0, 0.7, 1.7, 0, 0.9]], breakable: 1 });
}
// ---- traffic cone with two reflective bands
swPlace(group(
  box([0.4, 0.035, 0.4], { r: 0.02, rseg: 1 }).at(0, 0.018, 0).mat(...sw('plastic', '#e8501c')),
  cyl(0.15, 0.66, { seg: 12, top: 0.025, r: 0 }).at(0, 0.36, 0).mat(...sw('plastic', '#ff5a1f')),
  cyl(0.112, 0.09, { seg: 12, top: 0.1, r: 0 }).at(0, 0.36, 0).mat(...sw('reflector', '#f2f2f2')),
  cyl(0.075, 0.07, { seg: 12, top: 0.065, r: 0 }).at(0, 0.53, 0).mat(...sw('reflector', '#f2f2f2')),
), 'cone', 12, 0, { colliders: [[0, 0, 0.4, 0.4, 0, 0.7]], breakable: 1 });
// ---- bike rack: three galvanised staples
swPlace(group(
  ...[-0.6, 0, 0.6].map((x) => tube([[x, 0, -0.35], [x, 0.78, -0.35], [x, 0.85, -0.28], [x, 0.85, 0.28], [x, 0.78, 0.35], [x, 0, 0.35]], 0.025, { rseg: 6, tension: 0.2 }).mat(...sw('frame'))),
), 'bikerack', 14, 0, { colliders: [[0, 0, 1.4, 0.75, 0, 0.9]] });
// ---- a potted fan palm: a tall terracotta pot, fronds fanning out of it
{
  const P = [
    lathe([[0, 0], [0.22, 0], [0.3, 0.62], [0.34, 0.66], [0.34, 0.72], [0.29, 0.72], [0, 0.7]], { seg: 14 }).mat(...sw('terracotta', '#b8653c')),
  ];
  const r = rand(5);
  for (let i = 0; i < 9; i++) {
    const az = (i / 9) * 360 + r() * 20, el = 35 + r() * 30;
    P.push(swFrond({ at: [0, 0.7, 0], az, el, len: 0.9 + r() * 0.4, droop: 1.2, leaflet: 0.32, pairs: 9, width: 0.05, fold: 0.4, rib: 0.015 }).mat(...sw('leaf')));
  }
  swPlace(group(...P), 'potpalm', 16, 0, { colliders: [[0, 0, 0.6, 0.6, 0, 0.75]], breakable: 1 });
}
swPropsScene();
