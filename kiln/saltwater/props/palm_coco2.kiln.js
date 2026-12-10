// Coconut palm, shorter and leaning the other way.
use('../sw.lib.js');
use('props.lib.js');
const P = { kind: 'coco', height: 8.4, lean: [-3.2, -0.4], curve: 1.7, r0: 0.2, r1: 0.14, flare: 0.13, fronds: 18, frondLen: 4.0, droop: 1.7, elUp: 48, elDown: -22, leaflet: 1.0, pairs: 21, twist: 50 };
swPalm('palm_coco2', P);
swPalm('palm_coco2_lod', { ...P, lod: true }).at(9, 0, 0);
scene({ meta: { kit: 'props', objects: { palm_coco2: { ao: false }, palm_coco2_lod: { ao: false, shift: [9, 0, 0] } } } });
