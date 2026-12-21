// Kickplate's materials and first light, written to public/kickplate:
//   node tools/kickplate/pack.mjs [--src ~/ApexGP/assets-src/lf/tex] [--light]   (--light: only the light)
// Scans are Poly Haven's (CC0). Each becomes a colour map and one with the normal's x, y and the roughness in r, g, b.
// The colours are divided by their own mean in the shader, so a scan gives the grain and the room gives the colour.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Light, COUNT } from '../../src/kickplate/light.ts';

const args = process.argv.slice(2);
const src = args.includes('--src') ? args[args.indexOf('--src') + 1] : path.join(os.homedir(), 'ApexGP/assets-src/lf/tex');
const out = path.resolve('public/kickplate');
fs.mkdirSync(out, { recursive: true });
/** key: [scan, metres a tile covers] */
export const SCANS = {
  brick: ['factory_brick', 2.2], plaster: ['painted_plaster_wall', 2.4], ceil: ['clay_plaster', 3], boards: ['old_wood_floor', 2.2], parquet: ['herringbone_parquet', 1.6],
  tile: ['long_white_tiles', 1.6], slab: ['marble_tiles', 2.4], conc: ['concrete_floor_worn_001', 3], wood: ['dark_wooden_planks', 1.6], metal: ['green_metal_rust', 1.8], asphalt: ['asphalt_02', 3], cloth: ['rough_linen', 0.8],
};
if (!args.includes('--light')) {
  const py = `
import sys, json
from PIL import Image
import numpy as np
src, out, scans = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
info = {}
for key, (name, size) in scans.items():
    d = Image.open(f'{src}/{name}_diff.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
    n = np.asarray(Image.open(f'{src}/{name}_nor.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS))
    a = np.asarray(Image.open(f'{src}/{name}_arm.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS))
    d.save(f'{out}/{key}_c.webp', quality=80, method=6)
    Image.fromarray(np.dstack([n[..., 0], n[..., 1], a[..., 1]]).astype('uint8')).save(f'{out}/{key}_n.webp', quality=84, method=6)
    c = np.asarray(d).astype('float64') / 255
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    info[key] = {'size': size, 'mean': [round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)]}
json.dump(info, open(f'{out}/materials.json', 'w'))
print(json.dumps(info))
`;
  console.log(execFileSync('python3', ['-c', py, src, out, JSON.stringify(SCANS)]).toString().slice(0, 900));
}
// the light in the building as it is built, as half floats: the game has it at once, and works the rest out behind
const l = new Light(new Space(build()));
l.trace();
l.gather(5);
const half = new Uint16Array(COUNT * 12), f = new Float32Array(1), u = new Uint32Array(f.buffer);
for (let i = 0; i < half.length; i++) {
  f[0] = l.sh[i];
  const s = (u[0] >>> 16) & 0x8000, e = ((u[0] >>> 23) & 255) - 112, m = (u[0] >>> 13) & 1023;
  half[i] = e <= 0 ? s : e > 30 ? s | 0x7bff : s | (e << 10) | m;
}
fs.writeFileSync(path.join(out, 'light.bin'), Buffer.from(half.buffer));
console.log('light.bin', half.byteLength);
