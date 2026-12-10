#!/usr/bin/env node
// Old kit objects -> GLB (tinted flat colours), to load into Kiln as a reference: model('/path/x.glb').
// Usage: node tools/saltwater/swk2glb.mjs <kit> <name>[,name] <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [kitName, names, outDir] = process.argv.slice(2);
const buf = fs.readFileSync(path.join(ROOT, 'public/saltwater/kits', kitName + '.swk'));
const hl = buf.readUInt32LE(4);
const header = JSON.parse(buf.subarray(8, 8 + hl).toString());
const data = 8 + hl;
fs.mkdirSync(outDir, { recursive: true });
for (const name of names.split(',')) {
  const o = header.objects.find((x) => x.name === name);
  if (!o) { console.error('no object', name); continue; }
  const blk = (k, T) => { const [s, l] = o.blocks[k]; return new T(buf.buffer.slice(buf.byteOffset + data + s, buf.byteOffset + data + s + l)); };
  const P = blk('position', Float32Array), N8 = blk('normal', Int8Array), C = blk('color', Uint8Array), I = blk('index', Uint32Array);
  const n = P.length / 3;
  const N = new Float32Array(n * 3), COL = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    let x = N8[i * 4] / 127, y = N8[i * 4 + 1] / 127, z = N8[i * 4 + 2] / 127; const l = Math.hypot(x, y, z) || 1;
    N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
    for (let j = 0; j < 3; j++) COL[i * 4 + j] = Math.pow(C[i * 4 + j] / 255, 2.2);
    COL[i * 4 + 3] = 1;
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], P[i * 3 + j]); hi[j] = Math.max(hi[j], P[i * 3 + j]); }
  const parts = [P, N, COL, I].map((a) => Buffer.from(a.buffer));
  let off = 0; const views = parts.map((p) => { const v = { buffer: 0, byteOffset: off, byteLength: p.length }; off += p.length; return v; });
  const gltf = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], roughnessFactor: 0.8, metallicFactor: 0 }, doubleSided: true }],
    buffers: [{ byteLength: off }], bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min: lo, max: hi },
      { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: n, type: 'VEC4' },
      { bufferView: 3, componentType: 5125, count: I.length, type: 'SCALAR' },
    ],
  };
  let js = Buffer.from(JSON.stringify(gltf)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(parts);
  const head = Buffer.alloc(12); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const ch = (b, t) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.write(t, 4, 'latin1'); return Buffer.concat([h, b]); };
  fs.writeFileSync(path.join(outDir, name + '.glb'), Buffer.concat([head, ch(js, 'JSON'), ch(bin, 'BIN\0')]));
  console.log(`${name}: ${o.tris} tris, size ${hi.map((h, j) => (h - lo[j]).toFixed(2)).join(' x ')} m, min ${lo.map((v) => v.toFixed(2))} max ${hi.map((v) => v.toFixed(2))}${o.car ? ' car ' + JSON.stringify(o.car) : ''}${o.colliders ? ' colliders ' + o.colliders.length : ''}`);
}
