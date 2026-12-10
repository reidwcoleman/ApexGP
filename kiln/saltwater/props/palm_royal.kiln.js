// Royal palm: a tall, smooth, grey bottle-shaped trunk, a glossy green crownshaft, a big round crown.
use('../sw.lib.js');
use('props.lib.js');
const P = { kind: 'royal', height: 14.6, lean: [0.15, 0.1], r0: 0.27, r1: 0.2, flare: 0.1, bottle: 0.22, barkColor: '#b9b4ab', fronds: 20, frondLen: 5.6, droop: 1.7, elUp: 60, elDown: -30, leaflet: 1.2, pairs: 24, fold: 0.45 };
swPalm('palm_royal', P);
swPalm('palm_royal_lod', { ...P, lod: true }).at(10, 0, 0);
scene({ meta: { kit: 'props', objects: { palm_royal: { ao: false }, palm_royal_lod: { ao: false, shift: [10, 0, 0] } } } });
