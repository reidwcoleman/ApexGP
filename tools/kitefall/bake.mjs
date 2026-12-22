// works out Kitefall's island and packs it into public/kitefall/isle-<hash>.bin; the build runs it (vite.config.ts) and it prints the file's name
import { createHash } from 'node:crypto'; import fs from 'node:fs'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const say = console.log; console.log = console.error;
const { Island } = await import('../../src/kitefall/island.ts'), { pack, unpack } = await import('../../src/kitefall/isle.ts');
const I = new Island(7), raw = pack(I), back = unpack(raw), dir = fileURLToPath(new URL('../../public/kitefall/', import.meta.url));
// (what comes out must be what went in)
for (let i = 0; i < I.h.length; i += 7) if (Math.abs(I.h[i] - back.h[i]) > 0.0045) throw new Error('heights ' + i);
for (const k of ['props', 'pieces', 'trims', 'chests', 'loot', 'rooms', 'lifts']) if (I[k].length !== back[k].length) throw new Error(k);
for (let i = 0; i < I.splat.length; i += 11) if (I.splat[i] !== back.splat[i] || Math.abs(I.tone[i] - back.tone[i]) > 1) throw new Error('ground ' + i);
const gz = zlib.gzipSync(raw, { level: 9 }), name = `isle-${createHash('sha1').update(raw).digest('hex').slice(0, 10)}.bin`;
for (const f of fs.readdirSync(dir)) if (/^isle-.*\.bin$/.test(f)) fs.rmSync(dir + f);
fs.writeFileSync(dir + name, gz);
console.error(`island: ${(gz.length / 1024) | 0} KB`);
say(name);
