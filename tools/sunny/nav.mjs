// Work out where bots can walk on every map, for the game to read. node tools/sunny/nav.mjs  (after any change to the maps or the kit)
import fs from 'node:fs';
import { ground } from '../../src/sunny/match.ts';
import { MAP_IDS } from '../../src/sunny/maps.ts';
const kit = JSON.parse(fs.readFileSync('public/sunny/kit.json')), o = {};
for (const id of MAP_IDS) { const n = ground(id, kit).nav; o[id] = n.pack(); console.log(id, n.spots.length, 'footholds'); }
fs.writeFileSync('public/sunny/nav.json', JSON.stringify(o)); console.log(Math.round(fs.statSync('public/sunny/nav.json').size / 1024), 'KB');
