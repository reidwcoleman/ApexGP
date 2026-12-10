// Coconut palm: a curved, ringed trunk leaning out, drooping fronds, coconuts.
use('../sw.lib.js');
use('props.lib.js');
const P = { kind: 'coco', height: 10.2, lean: [3.6, 0.3], curve: 2.2, r0: 0.21, r1: 0.15, flare: 0.14, fronds: 19, frondLen: 4.2, droop: 1.6, elUp: 45, elDown: -20, leaflet: 1.05, pairs: 22 };
swPalm('palm_coco', P);
swPalm('palm_coco_lod', { ...P, lod: true }).at(9, 0, 0);
scene({ meta: { kit: 'props', objects: { palm_coco: { ao: false }, palm_coco_lod: { ao: false, shift: [9, 0, 0] } } } });
