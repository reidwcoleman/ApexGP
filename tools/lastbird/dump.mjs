// what Blender builds from: node tools/lastbird/dump.mjs OUT.json
import fs from 'node:fs';
import * as L from '../../src/lastbird/level.ts';
const hull = []; for (let z = L.BOW; z <= L.STERN; z += 1) hull.push([z, L.beam(z), L.beamLow(z)]);
fs.writeFileSync(process.argv[2], JSON.stringify({ ...L, HULL: hull }));
console.log(L.BOXES.length, 'boxes', L.CRATES.length, 'containers', L.PROPS.length, 'props', L.FLIGHTS.length, 'flights', L.LAMPS.length, 'lamps');
