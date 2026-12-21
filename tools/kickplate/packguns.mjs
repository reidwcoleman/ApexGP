// Kickplate's guns and hands from Kiln's GLBs into one small file: public/kickplate/arms.bin + arms.json
//   node tools/kickplate/packguns.mjs guns.glb hands.glb [--ratio 0.4]
// Every named part becomes one mesh: positions (16 bit within its box), normals (8 bit), a colour with roughness, metalness.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { MeshoptSimplifier } = await import(pathToFileURL(path.join(os.homedir(), 'Kiln/node_modules/meshoptimizer/index.js')).href);
await MeshoptSimplifier.ready;
const a = process.argv.slice(2), k = a.indexOf('--ratio'), ratio = k < 0 ? 0.4 : Number(a.splice(k, 2)[1]);
const mul = (p, q) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let n = 0; n < 4; n++) o[c * 4 + r] += p[n * 4 + r] * q[c * 4 + n]; return o; };
const trs = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], [i, j, l] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, i, j, l, 1];
};
const parts = new Map();
for (const f of a) {
  const b = fs.readFileSync(f), jl = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(28 + jl);
  const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const read = (i) => {
    const c = g.accessors[i], v = g.bufferViews[c.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[c.type], A = T[c.componentType], s = A.BYTES_PER_ELEMENT, st = v.byteStride || n * s, o = (v.byteOffset ?? 0) + (c.byteOffset ?? 0);
    const out = new Float64Array(c.count * n), d = new DataView(bin.buffer, bin.byteOffset), get = { 1: A === Int8Array ? 'getInt8' : 'getUint8', 2: A === Int16Array ? 'getInt16' : 'getUint16', 4: A === Float32Array ? 'getFloat32' : 'getUint32' }[s];
    const div = c.normalized ? { 1: A === Int8Array ? 127 : 255, 2: A === Int16Array ? 32767 : 65535, 4: 1 }[s] : 1;
    for (let q = 0; q < c.count; q++) for (let r = 0; r < n; r++) out[q * n + r] = d[get](o + q * st + r * s, true) / div;
    return { a: out, n };
  };
  const walk = (i, m, name) => {
    const n = g.nodes[i], M = mul(m, trs(n)), own = /^(carbine|smg|shotgun|dmr|pistol|hand)(_\w+)?$/.test(n.name ?? '') ? n.name : name;
    if (n.mesh !== undefined && own) for (const p of g.meshes[n.mesh].primitives) {
      const P = read(p.attributes.POSITION).a, N = read(p.attributes.NORMAL).a, C = p.attributes.COLOR_0 !== undefined ? read(p.attributes.COLOR_0) : null, I = p.indices !== undefined ? read(p.indices).a : Float64Array.from({ length: P.length / 3 }, (_, q) => q);
      const mm = g.materials?.[p.material] ?? {}, mt = mm.pbrMetallicRoughness ?? {};
      // Kiln paints its colour into a texture; what it was asked for is in the material's name
      const hex = /-([0-9a-f]{6})$/.exec(mm.name ?? '')?.[1], lin = (h) => { const v = parseInt(h, 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const col = hex ? [0, 2, 4].map((k) => lin(hex.slice(k, k + 2))) : /brass/.test(mm.name) ? [0.62, 0.4, 0.13] : mt.baseColorFactor ?? [1, 1, 1, 1];
      if (/^steel|brass/.test(mm.name)) { mt.roughnessFactor = 0.38; mt.metallicFactor = 1; } else { mt.metallicFactor = 0; mt.roughnessFactor = /tan|walnut/.test(mm.name) ? 0.55 : /rubber|fabric/.test(mm.name) ? 0.9 : /29404a/.test(mm.name) ? 0.1 : 0.62; }
      let pos = new Float32Array(P.length), nor = new Float32Array(P.length);
      for (let q = 0; q < P.length; q += 3) {
        for (let r = 0; r < 3; r++) { pos[q + r] = M[r] * P[q] + M[4 + r] * P[q + 1] + M[8 + r] * P[q + 2] + M[12 + r]; nor[q + r] = M[r] * N[q] + M[4 + r] * N[q + 1] + M[8 + r] * N[q + 2]; }
        const l = Math.hypot(nor[q], nor[q + 1], nor[q + 2]) || 1; nor[q] /= l; nor[q + 1] /= l; nor[q + 2] /= l;
      }
      const e = parts.get(own) ?? parts.set(own, []).get(own);
      // (joined where they are the same point with the same normal, so there is something to thin out)
      const key = new Map(), map = new Uint32Array(P.length / 3), keep = [];
      for (let q = 0; q < map.length; q++) { const s = [0, 1, 2].map((r) => Math.round(pos[q * 3 + r] * 2e4)).join() + '|' + [0, 1, 2].map((r) => Math.round(nor[q * 3 + r] * 12)).join(); let v = key.get(s); if (v === undefined) { v = keep.length; key.set(s, v); keep.push(q); } map[q] = v; }
      const pick = (x, n2) => Float32Array.from(keep.flatMap((q) => Array.from({ length: n2 }, (_, r) => x[q * n2 + r])));
      const idx = Uint32Array.from(I, (q) => map[q]); pos = pick(pos, 3); nor = pick(nor, 3);
      const cc = C ? pick(C.a, C.n) : null, target = Math.max(36, Math.floor((idx.length * ratio) / 3) * 3);
      const [out] = idx.length > 240 ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nor, 3, [0.4, 0.4, 0.4], null, target, 0.006, []) : [idx];
      e.push({ pos, nor, idx: out, col, cc, cn: C?.n, rough: mt.roughnessFactor ?? 1, metal: mt.metallicFactor ?? 1, tex: !!mt.baseColorTexture });
    }
    for (const c of n.children ?? []) walk(c, M, own);
  };
  for (const r of g.scenes[g.scene ?? 0].nodes) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], null);
}
const out = [], info = {};
let at = 0;
const put = (b) => { const pad = (4 - (at % 4)) % 4; if (pad) { out.push(Buffer.alloc(pad)); at += pad; } const o = at; out.push(b); at += b.length; return o; };
let tris = 0;
for (const [name, list] of parts) {
  const P = [], N = [], C = [], R = [], I = [];
  for (const m of list) {
    const used = new Map();
    for (const q of m.idx) { let v = used.get(q); if (v === undefined) { v = P.length / 3; used.set(q, v); for (let r = 0; r < 3; r++) { P.push(m.pos[q * 3 + r]); N.push(m.nor[q * 3 + r]); C.push(m.col[r] * (m.cc ? m.cc[q * m.cn + r] : 1)); } R.push(m.rough, m.metal); } I.push(v); }
  }
  // (each gun was built beside the last: back to its own middle)
  const base = name.split('_')[0], ox = { carbine: 0, smg: 0.5, shotgun: 1, dmr: 1.5, pistol: 2, hand: name === 'hand_l' ? 0.4 : 0 }[base];
  for (let q = 0; q < P.length; q += 3) P[q] -= ox;
  const lo = [0, 1, 2].map((r) => { let v = 1e9; for (let q = r; q < P.length; q += 3) v = Math.min(v, P[q]); return v; }), hi = [0, 1, 2].map((r) => { let v = -1e9; for (let q = r; q < P.length; q += 3) v = Math.max(v, P[q]); return v; });
  const n = P.length / 3, p16 = new Uint16Array(n * 4), n8 = new Int8Array(n * 4), c8 = new Uint8Array(n * 4), r8 = new Uint8Array(n * 4);
  for (let q = 0; q < n; q++) { for (let r = 0; r < 3; r++) { p16[q * 4 + r] = Math.round(((P[q * 3 + r] - lo[r]) / (hi[r] - lo[r] || 1)) * 65535); n8[q * 4 + r] = Math.round(N[q * 3 + r] * 127); c8[q * 4 + r] = Math.round(Math.sqrt(Math.min(1, Math.max(0, C[q * 3 + r]))) * 255); } r8[q * 4] = Math.round(R[q * 2] * 255); r8[q * 4 + 1] = Math.round(R[q * 2 + 1] * 255); }
  const i = n < 65536 ? new Uint16Array(I) : new Uint32Array(I), B = (x) => Buffer.from(x.buffer);
  info[name] = { n, i: I.length, wide: n >= 65536, lo, hi, p: put(B(p16)), nor: put(B(n8)), c: put(B(c8)), r: put(B(r8)), idx: put(B(i)) };
  tris += I.length / 3;
  console.log(name.padEnd(14), `${I.length / 3} triangles`, lo.map((v) => v.toFixed(3)).join(' '), 'to', hi.map((v) => v.toFixed(3)).join(' '), list.some((m) => m.tex) ? '(had a texture: its mean colour used)' : '');
}
fs.writeFileSync('public/kickplate/arms.bin', Buffer.concat(out));
fs.writeFileSync('public/kickplate/arms.json', JSON.stringify(info));
console.log(`${tris} triangles, ${(at / 1024).toFixed(0)} KB`);
