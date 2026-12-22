// The probe light of each building as it is built, as half floats: node tools/kickplate/pack.mjs  ->  public/kickplate/light_<id>.bin
// The game has it at once, and works the rest out behind. (The surfaces and skies come from scans.py, the baked light from blend/bake.py.)
import fs from 'node:fs';
import { build, PLANS } from '../../src/kickplate/building.ts';
import { Space } from '../../src/kickplate/space.ts';
import { Light, COUNT } from '../../src/kickplate/light.ts';
for (const { id } of PLANS) {
  const l = new Light(new Space(build(id)));
  l.trace();
  l.gather(5);
  const half = new Uint16Array(COUNT * 12), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0; i < half.length; i++) {
    f[0] = l.sh[i];
    const s = (u[0] >>> 16) & 0x8000, e = ((u[0] >>> 23) & 255) - 112, m = (u[0] >>> 13) & 1023;
    half[i] = e <= 0 ? s : e > 30 ? s | 0x7bff : s | (e << 10) | m;
  }
  fs.writeFileSync(`public/kickplate/light_${id}.bin`, Buffer.from(half.buffer));
  console.log(`light_${id}.bin`, half.byteLength);
}
