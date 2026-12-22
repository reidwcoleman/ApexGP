// A recording of the real game (RocketSim's rocketsim_test/recordings/*.rlpr.zst, 120 rows a second) as flat
// f32 rows, for rlcheck.mjs and rlwheels.py: [flags, frame, 0, 0, ball (25), each car (65)]. A body's 25: pos 3,
// rotation 9 (rows), velocity 3, spin 3, touching the world, where 3, the slope there 3. A car's other 40:
// timers and flags 12, the buttons 8, each wheel's contact, slope 3 and spring length.
//   node tools/boost/rldump.mjs <name.rlpr.zst> <folder>/<name>.f32
import fs from 'fs'; import zlib from 'zlib';
const [,, src, out] = process.argv;
const b = zlib.zstdDecompressSync(fs.readFileSync(src), { params: { [zlib.constants.ZSTD_d_windowLogMax]: 31 }, maxOutputLength: 2 ** 31 - 1 });
const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let o = 5; const u32 = () => { o += 4; return dv.getUint32(o - 4, true); };
const ver = u32(); u32(); const nc = u32(); o += 24; const nt = u32();
const CW = 25 + 12 + 8 + 4 * 5; // phys 25, flags/timers 12, controls 8, wheels 4*(has,n3,susp)
const W = 4 + 25 + nc * CW; const M = new Float32Array(nt * W); let k = 0;
const F = (p) => dv.getFloat32(p, true), U = (p) => b[p];
const phys = (p) => { for (let i = 0; i < 18; i++) M[k++] = F(p + 4 + i * 4); M[k++] = U(p + 76); for (let i = 0; i < 6; i++) M[k++] = F(p + 80 + i * 4); };
for (let t = 0; t < nt; t++) { k = t * W;
  o += 8; const fl = u32(); u32(); M[k++] = fl; const cp = [];
  for (let c = 0; c < nc; c++) { const n = u32(); cp.push(o); o += n; }
  const n = u32(), bp = o; o += n; const en = u32(); o += en;
  M[k++] = dv.getUint32(bp, true); M[k++] = 0; M[k++] = 0; phys(bp);
  for (const p of cp) { phys(p); M[k++] = U(p + 608); M[k++] = U(p + 332); M[k++] = U(p + 333); M[k++] = U(p + 334); M[k++] = F(p + 336); M[k++] = F(p + 340); M[k++] = U(p + 344); M[k++] = U(p + 345); M[k++] = U(p + 346); M[k++] = F(p + 360); M[k++] = F(p + 596); M[k++] = U(p + 364);
    for (let i = 0; i < 5; i++) M[k++] = F(p + 368 + i * 4); for (let i = 0; i < 3; i++) M[k++] = U(p + 388 + i);
    for (let w = 0; w < 4; w++) { const q = p + 392 + w * 48; M[k++] = U(q + 8); M[k++] = F(q + 12); M[k++] = F(q + 16); M[k++] = F(q + 20); M[k++] = F(q); } } }
fs.writeFileSync(out, Buffer.from(M.buffer)); console.log(src.split('/').pop(), 'v' + ver, nc, 'cars', nt, 'rows', W, 'wide', o === b.length ? 'ok' : 'LEFT ' + (b.length - o));
