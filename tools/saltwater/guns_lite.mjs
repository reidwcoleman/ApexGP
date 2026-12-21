#!/usr/bin/env node
// The scanned guns for the light renderer: public/saltwater/guns.glb (4.7 MB, twelve big textures) -> guns_lite.glb with
// the colour textures alone at 512 and at most 1500 triangles a part. Run after guns.glb changes.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const kreq = createRequire(path.join(process.env.KILN_ROOT ?? path.join(process.env.HOME, 'Kiln'), 'package.json'));
const { MeshoptSimplifier: S } = await import('file://' + kreq.resolve('meshoptimizer'));
await S.ready;
const sharp = kreq('sharp');
const src = fs.readFileSync(path.join(ROOT, 'public/saltwater/guns.glb')), jl = src.readUInt32LE(12), j = JSON.parse(src.subarray(20, 20 + jl)), bin = src.subarray(28 + jl);
const TY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SZ = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const blobs = [], views = [], accessors = [];
let off = 0;
const view = (buf, target) => { const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength), pad = (4 - (b.length % 4)) % 4; blobs.push(b, Buffer.alloc(pad)); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); off += b.length + pad; return views.length - 1; };
const read = (i) => { // packed, in the accessor's own type
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TY[a.componentType], s = SZ[a.type], B = T.BYTES_PER_ELEMENT, st = v.byteStride ?? B * s, out = new T(a.count * s), o0 = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  for (let q = 0; q < a.count; q++) Buffer.from(out.buffer, q * s * B, s * B).set(bin.subarray(o0 + q * st, o0 + q * st + s * B));
  return { a, out, s };
};
let was = 0, now = 0;
for (const m of j.meshes) for (const p of m.primitives) {
  const pos = read(p.attributes.POSITION), idx = Uint32Array.from(read(p.indices).out), n = pos.a.count;
  const P = Float32Array.from(pos.out), k = pos.a.normalized || pos.a.componentType !== 5126 ? 1 / Math.max(...P.map(Math.abs), 1e-9) : 1;
  const N = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null, U = p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null;
  const nk = N ? (N.a.componentType === 5120 ? 127 : N.a.componentType === 5122 ? 32767 : 1) : 1, uk = U ? (U.a.componentType === 5123 && U.a.normalized ? 65535 : 1) : 1;
  const at = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) at.set([N ? N.out[i * N.s] / nk : 0, N ? N.out[i * N.s + 1] / nk : 0, N ? N.out[i * N.s + 2] / nk : 0, U ? U.out[i * 2] / uk : 0, U ? U.out[i * 2 + 1] / uk : 0], i * 5);
  let ix = S.simplifyWithAttributes(idx, P.map((v) => v * k), 3, at, 5, [0.2, 0.2, 0.2, 1, 1], null, Math.min(idx.length, /^carbine/.test(m.name ?? '') ? 13500 : 6000), 0.025, [])[0];
  was += idx.length / 3; now += ix.length / 3;
  const [remap, used] = S.compactMesh((ix = Uint32Array.from(ix)));
  for (const [name, ai] of Object.entries(p.attributes)) {
    if (!['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0'].includes(name)) { delete p.attributes[name]; continue; }
    const r = read(ai), B = r.out.BYTES_PER_ELEMENT, row = Math.ceil((r.s * B) / 4) * 4, o = new Uint8Array(used * row), ob = new Uint8Array(r.out.buffer);
    for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) o.set(ob.subarray(i * r.s * B, (i + 1) * r.s * B), remap[i] * row);
    const bv = view(o, 34962);
    if (row !== r.s * B) views[bv].byteStride = row;
    const { bufferView, byteOffset, count, sparse, ...rest } = r.a;
    accessors.push({ ...rest, bufferView: bv, count: used });
    p.attributes[name] = accessors.length - 1;
  }
  accessors.push({ bufferView: view(Uint16Array.from(ix), 34963), componentType: 5123, count: ix.length, type: 'SCALAR' });
  p.indices = accessors.length - 1;
}
const images = [], textures = [];
for (const m of j.materials) {
  const t = m.pbrMetallicRoughness?.baseColorTexture;
  for (const k of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete m[k];
  if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.metallicRoughnessTexture;
  if (!t) continue;
  const tx = j.textures[t.index], v = j.bufferViews[j.images[tx.extensions?.EXT_texture_webp?.source ?? tx.source].bufferView];
  const img = await sharp(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)).resize(512, 512).webp({ quality: 72, effort: 6 }).toBuffer();
  images.push({ bufferView: view(img), mimeType: 'image/webp' });
  textures.push({ ...(j.samplers ? { sampler: tx.sampler } : {}), extensions: { EXT_texture_webp: { source: images.length - 1 } } });
  t.index = textures.length - 1;
}
const data = Buffer.concat(blobs);
Object.assign(j, { accessors, bufferViews: views, images, textures, buffers: [{ byteLength: data.length }] });
let hj = Buffer.from(JSON.stringify(j));
hj = Buffer.concat([hj, Buffer.from(' '.repeat((4 - (hj.length % 4)) % 4))]);
const h = Buffer.alloc(20), h2 = Buffer.alloc(8);
h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + hj.length + data.length, 8); h.writeUInt32LE(hj.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
h2.writeUInt32LE(data.length, 0); h2.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(path.join(ROOT, 'public/saltwater/guns_lite.glb'), Buffer.concat([h, hj, h2, data]));
console.log(`guns_lite.glb ${((28 + hj.length + data.length) / 1e6).toFixed(2)} MB, ${was} -> ${now} triangles, ${images.length} textures`);
