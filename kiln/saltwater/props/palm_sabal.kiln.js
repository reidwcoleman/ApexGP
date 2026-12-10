// Sabal (cabbage) palm: Florida's state tree. Rough booted trunk, a round head of fan leaves.
use('../sw.lib.js');
use('props.lib.js');
const P = { kind: 'sabal', height: 6.1, lean: [0.3, -0.2], r0: 0.2, r1: 0.18, flare: 0.06, fronds: 26, frondLen: 3.4, elUp: 75, elDown: -45 };
swPalm('palm_sabal', P);
swPalm('palm_sabal_lod', { ...P, lod: true }).at(7, 0, 0);
scene({ meta: { kit: 'props', objects: { palm_sabal: { ao: false }, palm_sabal_lod: { ao: false, shift: [7, 0, 0] } } } });
