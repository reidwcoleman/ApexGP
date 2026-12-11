// The bank you can walk into (and rob): bank_a and its far version (builder in bank.lib.js, game/heist.ts uses it).
use('../sw.lib.js');
use('../props/props.lib.js');
use('bldg.lib.js');
use('bank.lib.js');
const SET = [['bank_a', (lod) => bank('bank_a', lod)]];
swBuildSet(SET, null, { ao: { size: 1024, maxDist: 1.6, samples: 128 } });
SW_PLACED.bank_a.colliders = BANK_COLL;
