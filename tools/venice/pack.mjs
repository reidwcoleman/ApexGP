// Squeezes the city's corners and faces (meshopt, then gzip).
import fs from 'node:fs'; import zlib from 'node:zlib'; import { MeshoptEncoder as E } from 'meshoptimizer';
const PL = process.env.PLACE ?? 'venice'; await E.ready; const B = new URL(`../../assets-src/${PL}/build/`, import.meta.url), O = new URL(`../../public/${PL}/`, import.meta.url), J = JSON.parse(fs.readFileSync(new URL('city.json', O))), v = fs.readFileSync(new URL('city.v', B)), i = fs.readFileSync(new URL('city.i', B)), S = 28, out = []; let at = 0;
const put = (u) => { const q = [at, u.length]; out.push(Buffer.from(u)); at += u.length; return q; };
for (const c of J.chunks) {
  const n = c.v[1], src = new Uint8Array(v.buffer, v.byteOffset + c.v[0] * S, n * S), ix = new Uint32Array(i.buffer.slice(i.byteOffset + c.i[0] * 4, i.byteOffset + (c.i[0] + c.i[1]) * 4));
  // the order that draws well: first the faces every machine draws, then the small ones
  const [remap] = E.reorderMesh(ix.slice(0, c.i[2]), true, true), lo = ix.slice(0, c.i[2]), hi = ix.slice(c.i[2]); const map = new Uint32Array(n).fill(0xffffffff); let k = 0; const seq = (a) => { for (const q of a) if (map[q] === 0xffffffff) map[q] = k++; }; seq(lo); c.n = k; seq(hi);
  const dst = new Uint8Array(n * S); for (let q = 0; q < n; q++) dst.set(src.subarray(q * S, q * S + S), map[q] * S); const I = new Uint32Array(ix.length); for (let q = 0; q < ix.length; q++) I[q] = map[ix[q]];
  c.vb = put(E.encodeVertexBuffer(dst, n, S)); c.ib = put(E.encodeIndexBuffer(new Uint8Array(I.buffer), I.length, 4));
}
const raw = Buffer.concat(out), z = zlib.gzipSync(raw, { level: 9 }); fs.writeFileSync(new URL('city.binz', O), z); fs.writeFileSync(new URL('city.json', O), JSON.stringify(J));
fs.writeFileSync(new URL('water.binz', O), zlib.gzipSync(Buffer.concat([fs.readFileSync(new URL('water.f', B)), fs.readFileSync(new URL('water.i', B))]), { level: 9 })); console.log('raw', (v.length + i.length) >> 20, 'MB  meshopt', raw.length >> 20, 'MB  gz', (z.length / 1048576).toFixed(1), 'MB');
