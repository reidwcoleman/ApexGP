// A recording of the real game (RocketSim's rocketsim_test/recordings/*.rlpr.zst, 120 rows a second) as flat
// f32 rows, for rlcheck.mjs and rlwheels.py: [flags, frame, the ball asleep (2) or not (1), for how long it's
// been slow, ball (25), each car (85)]. A body's 25: pos 3, rotation 9 (rows), velocity 3, spin 3, touching the
// world, where 3, the slope there 3. A car's other 60: timers and flags 12, the buttons 8, each wheel's
// contact, slope 3 and spring length, then what the game keeps out of sight: boosting and for how long, the
// flip's torque 3, supersonic and for how long below it, turning itself over / to the right / how long, the
// jump's three, which wheels are on the arena (bits), 0, 0, ticks since it touched the ball (-1 not known), touching a car, 0, 0.
// Beside it <name>.hits.f32, every contact the game had with the arena, 13 each: row, who (0 the ball, 1+ the
// cars), which pair of things it's between (one per piece of the arena), which contact of the pair, where on the arena 3, the slope 3, how far off, friction, bounce.
//   node tools/boost/rldump.mjs <name.rlpr.zst> <folder>/<name>.f32
import fs from 'fs'; import zlib from 'zlib';
const [,, src, out] = process.argv;
const b = zlib.zstdDecompressSync(fs.readFileSync(src), { params: { [zlib.constants.ZSTD_d_windowLogMax]: 31 }, maxOutputLength: 2 ** 31 - 1 });
const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let o = 5; const u32 = () => { o += 4; return dv.getUint32(o - 4, true); };
const ver = u32(); u32(); const nc = u32(); o += 24; const nt = u32();
const CW = 85; const W = 29 + nc * CW; const M = new Float32Array(nt * W); let k = 0; const H = [];
const F = (p) => dv.getFloat32(p, true), U = (p) => b[p], I = (p) => dv.getInt32(p, true), N = (p) => dv.getUint32(p, true);
const phys = (p) => { for (let i = 0; i < 18; i++) M[k++] = F(p + 4 + i * 4); M[k++] = U(p + 76); for (let i = 0; i < 6; i++) M[k++] = F(p + 80 + i * 4); };
/** the contacts with the arena in a row's collision snapshot */
function hits(p, t) {
  if (dv.getUint16(p, true) !== 3) return;
  const req = dv.getUint16(p + 2, true), role = new Map(); p += 88;
  for (let id = 0; id < 6; id++) { if (!(req & (1 << id))) continue;
    const n = N(p + 32); p += 40;
    if (id === 0) p += n * 54; else if (id === 1) for (let a = 0; a < 3; a++) p += 20 + 4 * N(p + 16); else if (id === 2) p += n * 6;
    else if (id === 3) for (let i = 0; i < n; i++, p += 56) role.set(I(p), [U(p + 28), U(p + 29)]);
    else if (id === 4) p += n * 20;
    else for (let i = 0; i < n; i++) { const b0 = I(p + 8), b1 = I(p + 12), np = U(p + 40), m = N(p + 44); p += 48;
      const at = []; let z = 0; for (const s of [12, 12, 12, 12, 12, 4, 12, 16, 4, 12, 16, 24]) { at.push(z); if (m & (1 << at.length - 1)) z += s; }
      const r0 = role.get(b0), r1 = role.get(b1), w = r1?.[0] === 3 ? r0 : r0?.[0] === 3 ? r1 : null, S = w === r0 ? 1 : -1;
      for (let j = 0; j < np; j++, p += z) if (w && (w[0] === 1 || w[0] === 2) && (m & 56) === 56) { const q = p + at[S > 0 ? 3 : 2];
        H.push(t, w[0] === 1 ? 0 : w[1] + 1, i, j, F(q), F(q + 4), F(q + 8), S * F(p + at[4]), S * F(p + at[4] + 4), S * F(p + at[4] + 8), F(p + at[5]), m & 64 ? F(p + at[6]) : -1, m & 64 ? F(p + at[6] + 8) : -1); } } } }
for (let t = 0; t < nt; t++) { k = t * W;
  o += 8; const fl = u32(); u32(); M[k++] = fl; const cp = [];
  for (let c = 0; c < nc; c++) { const n = u32(); cp.push(o); o += n; }
  const n = u32(), bp = o; o += n; const en = u32(), ext = o; o += en;
  M[k++] = dv.getUint32(bp, true); const bx = k; M[k++] = 1; M[k++] = 0; phys(bp);
  for (const p of cp) { phys(p); M[k++] = U(p + 608); M[k++] = U(p + 332); M[k++] = U(p + 333); M[k++] = U(p + 334); M[k++] = F(p + 336); M[k++] = F(p + 340); M[k++] = U(p + 344); M[k++] = U(p + 345); M[k++] = U(p + 346); M[k++] = F(p + 360); M[k++] = F(p + 596); M[k++] = U(p + 364);
    for (let i = 0; i < 5; i++) M[k++] = F(p + 368 + i * 4); for (let i = 0; i < 3; i++) M[k++] = U(p + 388 + i);
    for (let w = 0; w < 4; w++) { const q = p + 392 + w * 48; M[k++] = U(q + 8); M[k++] = F(q + 12); M[k++] = F(q + 16); M[k++] = F(q + 20); M[k++] = F(q); }
    M[k++] = U(p + 588); M[k++] = F(p + 592); for (let i = 0; i < 3; i++) M[k++] = F(p + 348 + i * 4);
    const x = k; k += 13; const lt = I(p + 600); M[x + 11] = lt < 0 || !U(p + 608) ? -1 : I(p) - lt; M[x + 12] = U(p + 584); k = x + 15; }
  // the extension: groups of [id, size, bytes]
  let g = ext + 8; const gm = en >= 8 ? N(ext + 4) : 0;
  for (let id = 0; id < 32; id++) { if (!(gm & (2 ** id))) continue; const sz = N(g + 4); let p = g + 8; g = p + sz;
    if (id === 0) { p += 4; for (let c = 0; c < nc; c++) { const n = N(p), e = p + 4 + n, m = N(p + 4); let q = p + 8, x = t * W + 29 + c * CW + 70; p = e;
      if (m & 1) q += 36; if (m & 2) { M[x] = U(q); M[x + 1] = F(q + 1); q += 5; } if (m & 4) { M[x + 2] = U(q); M[x + 3] = U(q + 1); M[x + 4] = F(q + 2); q += 14; }
      if (m & 8) { M[x + 5] = U(q); M[x + 6] = F(q + 1); M[x + 7] = F(q + 5); q += 9; } if (m & 16) q += 4;
      if (m & 32) for (let w = 0; w < 4; w++) M[x + 8] += U(q + w * 7 + 1) << w; } }
    else if (id === 1) { const m = N(p + 4); let q = p + 8; if (m & 1) q += 36; if (m & 2) q += 36; if (m & 4) { M[bx] = N(q); M[bx + 1] = F(q + 4); } }
    else if (id === 4) hits(p, t); } }
fs.writeFileSync(out, Buffer.from(M.buffer)); fs.writeFileSync(out.replace(/\.f32$/, '.hits.f32'), Buffer.from(Float32Array.from(H).buffer));
console.log(src.split('/').pop(), 'v' + ver, nc, 'cars', nt, 'rows', W, 'wide', H.length / 13, 'contacts', o === b.length ? 'ok' : 'LEFT ' + (b.length - o));
