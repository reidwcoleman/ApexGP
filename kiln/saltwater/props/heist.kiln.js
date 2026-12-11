// What the bank jobs need (src/saltwater/game/heist.ts): the round strongroom door and its wheel, the loot (cash on
// trolleys, gold on a pallet), the drill, the bag on your back, a bundle of notes.
use('../sw.lib.js');
use('props.lib.js');
const IN = 32, m = (k, c, o = {}) => sw(k, c, { flags: IN, ...o });
const steel = m('frame', '#c2cbd0', { rough: 0.3, metal: 0.7 }), steelD = m('frame', '#8d989f', { rough: 0.45 }), brass = m('brass', '#e0b95c'), dark = m('darkframe', '#2a2f33'), gold = m('brass', '#ffc94a', { rough: 0.25 });
const notes = m('plastic', '#86b58a', { rough: 0.85 }), notesD = m('plastic', '#6f9f76', { rough: 0.85 }), band = m('plastic', '#f1ead6');

// ---- the door: hinge line at x 0, disc centred at x 1.85, its face looking +z (into the lobby), the plug behind
{
  const R = 1.5, cx = 1.85, P = [];
  P.push(lathe([[0, -0.34], [R - 0.14, -0.34], [R - 0.12, -0.3], [R - 0.12, -0.18], [R - 0.05, -0.16], [R - 0.03, -0.02], [R + 0.14, 0], [R + 0.16, 0.04], [R + 0.16, 0.16], [R + 0.1, 0.2], [R - 0.18, 0.2], [R - 0.22, 0.15], [0, 0.15]], { seg: 48 }).rot(90, 0, 0).at(cx, 0, 0).mat(...steel));
  P.push(torus(R - 0.42, 0.035, { seg: 40, rseg: 6 }).rot(90, 0, 0).at(cx, 0, 0.16).mat(...brass));
  // locking bolts round the plug, rivets on the rim
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; P.push(cyl(0.055, 0.2, { seg: 10, r: 0 }).rot(0, 0, (a * 180) / Math.PI - 90).at(cx + Math.cos(a) * (R - 0.1), Math.sin(a) * (R - 0.1), -0.24).mat(...brass)); }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + 0.13; P.push(sphere(0.035, { seg: 8 }).at(cx + Math.cos(a) * (R - 0.03), Math.sin(a) * (R - 0.03), 0.2).mat(...steelD)); }
  // the lock housing, gauge, plate, the two strap hinges
  P.push(cyl(0.36, 0.1, { seg: 28, r: 0.01 }).rot(90, 0, 0).at(cx, 0, 0.2).mat(...steelD));
  P.push(box([0.46, 0.24, 0.05], { r: 0.01, rseg: 1 }).at(cx, 0.78, 0.17).mat(...dark), box([0.38, 0.15, 0.02], { r: 0 }).at(cx, 0.78, 0.2).mat(...sw('led', '#ff5a3c')));
  P.push(text('CBB', { size: 0.15, depth: 0.03, font: 'serif', align: 'center', seg: 3, bevel: 0 }).at(cx, -0.86, 0.16).mat(...brass));
  for (const y of [-0.75, 0.75]) { P.push(box([1.1, 0.2, 0.12], { r: 0.02, rseg: 1 }).at(0.5, y, 0.22).mat(...steelD), cyl(0.13, 0.36, { seg: 16, r: 0.01 }).at(0, y, 0.14).mat(...steel)); }
  P.push(cyl(0.07, 2.2, { seg: 12, r: 0 }).at(0, 0, 0.14).mat(...steelD));
  const g = group(...P); swPlace(g, 'vault_door', 0);
}
// ---- the wheel: five spokes with brass knobs, spins about z (its centre is the origin)
{
  const P = [torus(0.3, 0.028, { seg: 28, rseg: 8 }).rot(90, 0, 0).mat(...brass), cyl(0.09, 0.14, { seg: 16, r: 0.01 }).rot(90, 0, 0).mat(...steel)];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 360; P.push(group(cyl(0.022, 0.42, { seg: 8, r: 0 }).at(0, 0.21, 0).mat(...steel), sphere(0.05, { seg: 10 }).at(0, 0.44, 0).mat(...brass)).rot(0, 0, a)); }
  swPlace(group(...P), 'vault_wheel', 4.5);
}
// ---- a bundle of notes, and a full load of them for the trolley (its own object, so it can go down)
const bundle = (x, y, z, r, k = 1) => [box([0.3 * k, 0.085, 0.145], { r: 0 }).rot(0, r, 0).at(x, y, z).mat(...(Math.abs(Math.round(x * 100 + z * 70)) % 3 ? notes : notesD)), box([0.07, 0.089, 0.149], { r: 0 }).rot(0, r, 0).at(x, y, z).mat(...band)];
swPlace(group(...bundle(0, 0.045, 0, 0)), 'cash_bundle', 6);
{
  const r = rand(8), P = [];
  for (let l = 0; l < 4; l++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (l < 3 || r() < 0.6) P.push(...bundle(-0.48 + i * 0.32, 0.045 + l * 0.09, -0.24 + j * 0.16, (r() - 0.5) * 7));
  swPlace(group(...P), 'cash_load', 8);
}
// ---- the trolley: a steel deck on castors with a push bar
{
  const P = [box([1.4, 0.06, 0.78], { r: 0.01, rseg: 1 }).at(0, 0.52, 0).mat(...steelD), box([1.3, 0.04, 0.7], { r: 0 }).at(0, 0.2, 0).mat(...steelD)];
  for (const x of [-0.64, 0.64]) for (const z of [-0.34, 0.34]) P.push(box([0.04, 0.4, 0.04], { r: 0 }).at(x, 0.34, z).mat(...dark), cyl(0.07, 0.04, { seg: 12, r: 0 }).rot(0, 0, 90).at(x, 0.07, z).mat(...m('rubber', '#1c1d1f')));
  P.push(tube([[0.68, 0.5, -0.34], [0.76, 0.98, -0.34], [0.76, 0.98, 0.34], [0.68, 0.5, 0.34]], 0.02, { rseg: 6, tension: 0.05 }).mat(...steel));
  swPlace(group(...P), 'cash_cart', 10.5);
}
// ---- gold: bars cross-stacked (the load), on a timber pallet
{
  const bar = (x, y, z, r) => extrude([[-0.045, 0], [0.045, 0], [0.033, 0.055], [-0.033, 0.055]], 0.25, { bevel: 0.004, seg: 1 }).rot(0, r, 0).at(x, y, z).mat(...gold);
  const P = [];
  for (let l = 0; l < 5; l++) for (let i = 0; i < 6 - (l > 2 ? l - 2 : 0); i++) for (let j = 0; j < 2; j++) { const o = (i - (5 - (l > 2 ? l - 2 : 0)) / 2) * 0.105, k = (j - 0.5) * 0.29; P.push(l % 2 ? bar(k, l * 0.058, o, 90) : bar(o, l * 0.058, k, 0)); }
  swPlace(group(...P), 'gold_load', 13);
  const W = []; for (let i = 0; i < 5; i++) W.push(box([0.14, 0.025, 0.9], { r: 0 }).at(-0.38 + i * 0.19, 0.128, 0).mat(...m('wood', '#b98a5c'))); for (const z of [-0.38, 0, 0.38]) W.push(box([0.9, 0.11, 0.1], { r: 0 }).at(0, 0.056, z).mat(...m('wood', '#8d6642')));
  swPlace(group(...W), 'gold_pallet', 15);
}
// ---- the thermal drill: clamps on the door, motor, bit, a cable and a red lamp (bit towards -z)
{
  const P = [box([0.34, 0.3, 0.5], { r: 0.03, rseg: 2 }).at(0, 0, 0.36).mat(...m('yellow', '#f2b21b')), box([0.36, 0.06, 0.52], { r: 0.01, rseg: 1 }).at(0, 0.02, 0.36).mat(...dark), cyl(0.1, 0.2, { seg: 14, r: 0.01 }).rot(90, 0, 0).at(0, 0, 0.05).mat(...steelD), cyl(0.028, 0.3, { seg: 8, top: 0.012, r: 0 }).rot(-90, 0, 0).at(0, 0, -0.14).mat(...steel), box([0.08, 0.05, 0.02], { r: 0 }).at(0.08, 0.1, 0.62).mat(...sw('led', '#ff3a2a'))];
  for (const a of [35, 145, 270]) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); P.push(swRod([[c * 0.12, s * 0.12, 0.3], [c * 0.4, s * 0.4, 0.04]], 0.022, { rseg: 6 }).mat(...steel), cyl(0.07, 0.05, { seg: 12, r: 0 }).rot(90, 0, 0).at(c * 0.4, s * 0.4, 0.02).mat(...dark)); }
  swPlace(group(...P).at(0, 1, 0), 'drill', 17);
}
// ---- the bag: a duffel worn across the back (long axis x, the body side -z)
swPlace(group(
  capsule(0.17, 0.66, { seg: 16 }).rot(0, 0, 90).scale(1, 1.05, 0.85).mat(...sw('canvas', '#23282d')),
  box([0.46, 0.015, 0.03], { r: 0 }).at(0, 0.18, 0).mat(...sw('canvas', '#c9a24b')),
  ...[-0.14, 0.14].map((x) => torus(0.165, 0.014, { seg: 18, rseg: 5 }).rot(0, 0, 90).scale(1, 1.08, 0.9).at(x, 0, 0).mat(...sw('canvas', '#8a3b2c'))),
).at(0, 0.3, 0), 'loot_bag', 19);
swPropsScene({ vault_door: { ...SW_PLACED.vault_door, ao: { size: 512, maxDist: 0.5, ground: false } }, vault_wheel: { ...SW_PLACED.vault_wheel, ao: false }, drill: { ...SW_PLACED.drill, ao: false }, loot_bag: { ...SW_PLACED.loot_bag, ao: false }, cash_bundle: { ...SW_PLACED.cash_bundle, ao: false } });
