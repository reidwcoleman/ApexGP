// what Blender builds from: node tools/flatline/dump.mjs OUT.json
import fs from 'node:fs';
import * as L from '../../src/flatline/level.ts';
fs.writeFileSync(process.argv[2], JSON.stringify(L));
console.log(L.BOXES.length, 'boxes', L.PANES.length, 'panes', L.PROPS.length, 'props');
