// Street furniture: streetlight, traffic signal, bench, hydrant, bin, bus stop, bollard, newspaper box.
use('../sw.lib.js');
use('props.lib.js');
// streetlight: tapered octagonal pole on a plinth, a curved arm reaching +z, a cobra-head luminaire at (0, 8.9, 2.85)
swPlace(group(
  cyl(0.24, 0.45, { seg: 8, top: 0.2, r: 0 }).at(0, 0.225, 0).mat(...sw('concrete')),
  cyl(0.13, 8.7, { seg: 8, top: 0.075, r: 0 }).at(0, 4.8, 0).mat(...sw('pole')),
  swRod([[0, 8.6, 0], [0, 9.15, 0.35], [0, 9.2, 1.4], [0, 9.05, 2.6]], 0.045, { rseg: 5, per: 2 }).mat(...sw('pole')),
  box([0.34, 0.14, 0.7], { r: 0 }).at(0, 9.0, 2.85).mat(...sw('pole')),
  box([0.26, 0.03, 0.5], { r: 0.01, rseg: 1 }).at(0, 8.92, 2.85).mat(...sw('lightwarm')),
  box([0.22, 0.35, 0.14], { r: 0 }).at(0, 2.8, 0.14).mat(...sw('darkframe')),
), 'streetlight', 0);
// traffic signal: pole, mast arm along -x, three yellow heads with visors facing +z, a street-name blade
{
  const head = (x) => group(
    box([0.38, 1.12, 0.26], { r: 0 }).at(x, 6.0, 0).mat(...sw('yellow')),
    box([0.5, 1.24, 0.03], { r: 0 }).at(x, 6.0, -0.14).mat(...sw('black')),
    ...[6.35, 6.0, 5.65].map((y) => box([0.3, 0.04, 0.2], { r: 0 }).at(x, y + 0.15, 0.2).mat(...sw('black'))),
    polys([6.35, 6.0, 5.65].flatMap((y) => Array.from({ length: 8 }, (_, i) => [x + Math.cos((i / 8) * Math.PI * 2) * 0.13, y + Math.sin((i / 8) * Math.PI * 2) * 0.13, 0.135])), [0, 8, 16].flatMap((k) => [1, 2, 3, 4, 5, 6].flatMap((i) => [k, k + i, k + i + 1])), { crease: 10 }).mat(...sw('lens')),
  );
  swPlace(group(
    cyl(0.28, 0.4, { seg: 8, top: 0.22, r: 0 }).at(0, 0.2, 0).mat(...sw('concrete')),
    cyl(0.16, 7.0, { seg: 10, top: 0.12, r: 0 }).at(0, 3.6, 0).mat(...sw('polegreen')),
    swRod([[0, 6.7, 0], [-8.6, 6.8, 0]], 0.085, { rseg: 6 }).mat(...sw('polegreen')),
    swRod([[0, 5.6, 0], [-2.2, 6.7, 0]], 0.04, { rseg: 6 }).mat(...sw('polegreen')),
    head(-3), head(-6), head(-8.2),
    box([1.5, 0.3, 0.03], { r: 0 }).at(-1.4, 7.05, 0).mat(...sw('teal')),
    box([0.32, 0.4, 0.18], { r: 0 }).at(0.2, 2.7, 0.1).mat(...sw('black')),
  ), 'signal', 6);
}
// bench: teak slats on cast-iron ends
{
  const slats = [];
  for (let i = 0; i < 4; i++) slats.push(box([1.9, 0.035, 0.09], { r: 0 }).at(0, 0.46, -0.16 + i * 0.105).mat(...sw('wood', '#a57650')));
  for (let i = 0; i < 3; i++) slats.push(box([1.9, 0.09, 0.03], { r: 0 }).rot(-12, 0, 0).at(0, 0.62 + i * 0.12, -0.27 - i * 0.025).mat(...sw('wood', '#a57650')));
  const end = (x) => group(box([0.06, 0.46, 0.06], { r: 0 }).at(x, 0.23, 0.12), box([0.06, 0.88, 0.06], { r: 0 }).rot(-12, 0, 0).at(x, 0.44, -0.22), box([0.06, 0.05, 0.48], { r: 0 }).at(x, 0.43, -0.04), box([0.06, 0.05, 0.22], { r: 0 }).at(x, 0.66, 0.05)).mat(...sw('darkframe'));
  swPlace(group(...slats, end(-0.82), end(0.82)), 'bench', 9);
}
// fire hydrant
swPlace(group(
  lathe([[0.16, 0], [0.16, 0.05], [0.12, 0.07], [0.12, 0.55], [0.15, 0.58], [0.15, 0.62], [0.11, 0.66], [0.09, 0.74], [0.04, 0.8], [0.0, 0.82]], { seg: 12 }).mat(...sw('yellow')),
  cyl(0.055, 0.12, { seg: 8, r: 0 }).rot(0, 0, 90).at(0.15, 0.45, 0).mat(...sw('yellow')),
  cyl(0.055, 0.12, { seg: 8, r: 0 }).rot(0, 0, 90).at(-0.15, 0.45, 0).mat(...sw('yellow')),
  cyl(0.07, 0.1, { seg: 8, r: 0 }).rot(90, 0, 0).at(0, 0.42, 0.15).mat(...sw('yellow')),
  cyl(0.03, 0.05, { seg: 6, r: 0 }).at(0, 0.84, 0).mat(...sw('darkframe')),
), 'hydrant', 11);
// slatted litter bin with a lid
{
  const slats = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; slats.push(box([0.07, 0.86, 0.025], { r: 0 }).rot(0, (-a * 180) / Math.PI, 0).at(Math.cos(a) * 0.28, 0.5, Math.sin(a) * 0.28)); }
  swPlace(group(group(...slats).mat(...sw('polegreen')), cyl(0.26, 0.82, { seg: 12, r: 0 }).at(0, 0.5, 0).mat(...sw('black')), cyl(0.31, 0.08, { seg: 10, r: 0 }).at(0, 0.96, 0).mat(...sw('polegreen')), cone(0.25, 0.14, { seg: 10 }).at(0, 1.06, 0).mat(...sw('polegreen')), cyl(0.3, 0.06, { seg: 12, r: 0 }).at(0, 0.03, 0).mat(...sw('concrete'))), 'trash', 12.5);
}
// bus shelter: posts, a glass back, a tilted roof, a bench, a lit advertising panel at the end
swPlace(group(
  ...[-2.0, 2.0].flatMap((x) => [box([0.08, 2.6, 0.08], { r: 0 }).at(x, 1.3, 0.75), box([0.08, 2.6, 0.08], { r: 0 }).at(x, 1.3, -0.65)]).map((p) => p.mat(...sw('frame'))),
  box([4.2, 0.06, 1.9], { r: 0.02, rseg: 1 }).rot(4, 0, 0).at(0, 2.66, 0.07).mat(...sw('frame')),
  box([4.0, 1.9, 0.02], { r: 0 }).at(0, 1.35, -0.72).mat(...sw('glass')),
  box([3.0, 0.06, 0.4], { r: 0.01, rseg: 1 }).at(0, 0.48, -0.42).mat(...sw('wood', '#a57650')),
  ...[-1.2, 0, 1.2].map((x) => box([0.06, 0.46, 0.06], { r: 0 }).at(x, 0.24, -0.42).mat(...sw('frame'))),
  box([0.16, 2.1, 1.3], { r: 0.02, rseg: 1 }).at(2.08, 1.25, 0.05).mat(...sw('frame')),
  box([0.02, 1.7, 1.1], { r: 0 }).at(2.17, 1.3, 0.05).mat(...sw('neon2', '#d8eef2')),
  box([0.3, 0.3, 0.04], { r: 0 }).at(-2.2, 2.3, 0.78).mat(...sw('sign', '#1f6fb5')),
  box([4.1, 0.08, 0.02], { r: 0 }).at(0, 2.4, -0.72).mat(...sw('frame')),
), 'busstop', 17);
// bollard and newspaper box
swPlace(group(cyl(0.11, 0.86, { seg: 8, top: 0.1, r: 0 }).at(0, 0.43, 0).mat(...sw('darkframe')), cyl(0.12, 0.05, { seg: 10, r: 0 }).at(0, 0.7, 0).mat(...sw('yellow'))), 'bollard', 21);
swPlace(group(
  box([0.48, 0.62, 0.42], { r: 0.02, rseg: 1 }).at(0, 0.62, 0).mat(...sw('red')),
  box([0.4, 0.24, 0.02], { r: 0 }).at(0, 0.78, 0.215).mat(...sw('glass')),
  box([0.36, 0.06, 0.02], { r: 0 }).at(0, 0.55, 0.215).mat(...sw('sign')),
  ...[[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.17], [0.2, 0.17]].map(([x, z]) => box([0.03, 0.32, 0.03], { r: 0 }).at(x, 0.16, z).mat(...sw('darkframe'))),
), 'newsbox', 22.5);
swPropsScene({ streetlight: { ...SW_PLACED.streetlight, ao: { size: 256, maxDist: 0.8 } } });
