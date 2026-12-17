#!/usr/bin/env node
// Packs Saltwater's assets for the web: the kits, AO bakes, scans and skies in public/saltwater/{kits,tex,sky} (the
// sources) -> a few small, content-hashed files in public/saltwater/pack + src/saltwater/assets/pack.gen.ts (the list).
//   city    buildings, their far versions, props, with AO        needed to start
//   cars    far versions, glass and wheels of every car          needed to start (stand in for the bodies)
//   bodies  the full car bodies with AO                          streams in behind the game
//   tex_lo / tex_hi   the scans at 512 / 1024                    start / behind the game
//   sky_*   one HDR sky each: 8-bit detail x a tiny HDR map + the sun's energy apart
// A pack is gzip('SWP1', u32 header length, JSON header, blobs). Geometry: quantised, vertex-cache ordered, meshopt.
// Run after any change to the kits, scans or skies:  node tools/saltwater/pack.mjs [city cars tex sky]   (default: all)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const kreq = createRequire(path.join(process.env.KILN_ROOT ?? path.join(process.env.HOME, 'Kiln'), 'package.json'));
const { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } = await import('file://' + kreq.resolve('meshoptimizer'));
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const sharp = kreq('sharp');
const SW = path.join(ROOT, 'public/saltwater');
const OUT = path.join(SW, 'pack');
const GEN = path.join(ROOT, 'src/saltwater/assets/pack.gen.ts');
fs.mkdirSync(OUT, { recursive: true });
const want = process.argv.slice(2);
const doing = (k) => !want.length || want.includes(k);

let list = {};
try { list = JSON.parse(fs.readFileSync(GEN, 'utf8').match(/= (\{[\s\S]*?\}) as/)[1]); } catch { /* first run */ }

class Pack {
  blobs = [];
  off = 0;
  add(b) {
    const buf = Buffer.from(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength);
    const at = [this.off, buf.length];
    const pad = (4 - (buf.length % 4)) % 4;
    this.blobs.push(buf, Buffer.alloc(pad));
    this.off += buf.length + pad;
    return at;
  }
  write(name, header) {
    let hj = Buffer.from(JSON.stringify(header));
    hj = Buffer.concat([hj, Buffer.from(' '.repeat((4 - (hj.length % 4)) % 4))]);
    const head = Buffer.alloc(8);
    head.write('SWP1', 0, 'latin1');
    head.writeUInt32LE(hj.length, 4);
    const raw = Buffer.concat([head, hj, ...this.blobs]);
    const gz = zlib.gzipSync(raw, { level: 9 });
    const file = `${name}.${crypto.createHash('sha1').update(gz).digest('hex').slice(0, 10)}.swp`;
    for (const f of fs.readdirSync(OUT)) if (f.startsWith(name + '.')) fs.rmSync(path.join(OUT, f));
    fs.writeFileSync(path.join(OUT, file), gz);
    list[name] = [file, gz.length];
    console.log(`${name.padEnd(12)} ${(gz.length / 1e6).toFixed(2)} MB`);
  }
}

// ---------- kits ----------
function readKit(name) {
  const buf = fs.readFileSync(path.join(SW, 'kits', name + '.swk'));
  const hl = buf.readUInt32LE(4);
  return { header: JSON.parse(buf.subarray(8, 8 + hl).toString()), data: buf.subarray(8 + hl) };
}
const STRIDE = 28;
const KINDS = { position: Float32Array, normal: Int8Array, uv: Float32Array, uv1: Uint16Array, color: Uint8Array, mat: Uint8Array, index: Uint32Array };
const arrays = (kit, o) => Object.fromEntries(Object.entries(KINDS).map(([n, T]) => { const [s, l] = o.blocks[n]; return [n, new T(kit.data.buffer.slice(kit.data.byteOffset + s, kit.data.byteOffset + s + l))]; }));
const mesh = (pack, kit, o) => meshOf(pack, arrays(kit, o));
function meshOf(pack, { position: P, normal: N, uv: U, uv1: U1, color: C, mat: M, index: idx }) {
  const n = P.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], ul = [Infinity, Infinity], uh = [-Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  for (let i = 0; i < U.length; i++) { ul[i % 2] = Math.min(ul[i % 2], U[i]); uh[i % 2] = Math.max(uh[i % 2], U[i]); }
  const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const us = [uh[0] - ul[0] || 1, uh[1] - ul[1] || 1];
  const [remap, used] = MeshoptEncoder.reorderMesh(idx, true, true);
  const b = new Uint8Array(used * STRIDE), dv = new DataView(b.buffer);
  for (let i = 0; i < n; i++) {
    const j = remap[i];
    if (j === 0xffffffff) continue;
    const q = j * STRIDE;
    for (let c = 0; c < 3; c++) dv.setUint16(q + c * 2, Math.round(((P[i * 3 + c] - lo[c]) / ext) * 65535), true);
    for (let c = 0; c < 2; c++) { dv.setUint16(q + 8 + c * 2, Math.round(((U[i * 2 + c] - ul[c]) / us[c]) * 65535), true); dv.setUint16(q + 12 + c * 2, U1[i * 2 + c], true); }
    for (let c = 0; c < 4; c++) { dv.setUint8(q + 16 + c, C[i * 4 + c]); dv.setUint8(q + 20 + c, M[i * 4 + c]); dv.setInt8(q + 24 + c, N[i * 4 + c]); }
  }
  return {
    verts: used, idx: idx.length, lo, ext, ul, us,
    v: pack.add(MeshoptEncoder.encodeVertexBuffer(b, used, STRIDE)),
    i: pack.add(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4)),
  };
}
async function object(pack, kit, o, withAo = true) {
  const { blocks, verts, ao, ...meta } = o;
  const e = { ...meta, mesh: mesh(pack, kit, o), ao: null };
  if (ao && withAo) e.ao = pack.add(await sharp(path.join(SW, 'kits/ao', ao)).greyscale().webp({ quality: 62, effort: 6 }).toBuffer());
  return e;
}

const fewer = (idx, pos, attrs, size, weights, tris, err) => MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, size, weights, null, Math.min(idx.length, tris * 3), err, ['Prune'])[0];
if (doing('city')) {
  const pack = new Pack(), kits = {};
  for (const k of ['buildings', 'props', 'buildings_lod']) {
    const kit = readKit(k);
    kits[k] = { layers: kit.header.layers, objects: [] };
    for (const o of kit.header.objects) kits[k].objects.push(await object(pack, kit, o));
  }
  pack.write('city', { kits });
}
// city_lite / blds: the same city for the light renderer, the full buildings apart (their far versions stand in for them
//                   until they are here)
const LITE_SKIP = new Set(['planter', 'meter', 'mailbox', 'signpost', 'cafe', 'cone', 'bikerack', 'potpalm', 'oak', 'oak_lod', 'flametree', 'flametree_lod', 'hedgerow', 'hedgerow_lod', 'fence_board', 'fence_picket', 'fence_link', 'utilpole', 'bins']);
if (doing('city') || doing('lite')) {
  const a = new Pack(), b = new Pack(), kits = {}, full = [];
  for (const k of ['buildings', 'props', 'buildings_lod']) {
    const kit = readKit(k);
    kits[k] = { layers: kit.header.layers, objects: [] };
    for (const o of kit.header.objects) {
      // (the sidewalk clutter of props/clutter.kiln.js is the full renderer's alone)
      if (k === 'props' && LITE_SKIP.has(o.name)) continue;
      if (k !== 'buildings') { kits[k].objects.push(await object(a, kit, o)); continue; }
      const { blocks, verts, ao, ...meta } = o;
      kits[k].objects.push({ ...meta, standin: o.name + '_lod', hasAo: !!ao });
      full.push(await object(b, kit, o));
    }
  }
  a.write('city_lite', { kits });
  b.write('blds', { kits: { buildings: { layers: kits.buildings.layers, objects: full } } });
}
if (doing('cars')) {
  const kit = readKit('cars');
  const a = new Pack(), b = new Pack(), first = [], bodies = [];
  for (const o of kit.header.objects) {
    const full = !/_(lod|glass|wheel)/.test(o.name) && kit.header.objects.some((q) => q.name === o.name + '_lod');
    if (full) {
      const { blocks, verts, ao, ...meta } = o;
      first.push({ ...meta, standin: o.name + '_lod', hasAo: !!ao }); // its far version stands in until the body is here
      bodies.push(await object(b, kit, o));
    } else first.push(await object(a, kit, o));
  }
  a.write('cars', { kits: { cars: { layers: kit.header.layers, objects: first } } });
  b.write('bodies', { kits: { cars: { layers: kit.header.layers, objects: bodies } } });
}

// ---------- the light renderer's own (src/saltwater/lite) ----------
const slim = (kit, o, tris, err, flags = []) => {
  const a = arrays(kit, o), n = a.position.length / 3, at = new Float32Array(n * 8);
  if (a.index.length / 3 <= tris) return a;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) (at[i * 8 + c] = a.normal[i * 4 + c] / 127), (at[i * 8 + 3 + c] = a.color[i * 4 + c] / 255);
    at[i * 8 + 6] = a.mat[i * 4 + 2] / 16;
    at[i * 8 + 7] = a.mat[i * 4] / 8;
  }
  return { ...a, index: MeshoptSimplifier.simplifyWithAttributes(a.index, a.position, 3, at, 8, [0.2, 0.2, 0.2, 0.4, 0.4, 0.4, 1, 1], null, tris * 3, err, flags)[0] };
};
// lite: every car as one small mesh for the rows along the kerb and the traffic further off (body, dark windows, wheels
//       on), and a short index for each person's mesh (the same vertices, far fewer triangles)
if (doing('lite')) {
  const pack = new Pack(), kit = readKit('cars'), by = new Map(kit.header.objects.map((o) => [o.name, o])), objects = [];
  for (const o of kit.header.objects) {
    if (!o.car || !by.has(o.name + '_lod')) continue;
    // (each part made simpler by itself: all in one, the windows and the wheels were the first to go)
    const parts = [{ a: slim(kit, by.get(o.name + '_lod'), 1150, 0.05, ['Permissive']) }];
    if (by.has(o.name + '_lod_glass')) parts.push({ a: slim(kit, by.get(o.name + '_lod_glass'), 90, 0.03, ['Permissive']), glass: true });
    const wheel = slim(kit, by.get(o.name + '_wheel_lod'), 56, 0.2, ['Permissive']);
    for (const [x, y] of o.car.wheels) parts.push({ a: wheel, at: [x, o.car.wr, -y], turn: x < 0 });
    const out = { position: [], normal: [], uv: [], uv1: [], color: [], mat: [], index: [] };
    for (const { a, glass, at, turn } of parts) {
      const base = out.position.length / 3, n = a.position.length / 3, f = turn ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const p = [a.position[i * 3], a.position[i * 3 + 1], a.position[i * 3 + 2]];
        out.position.push(...(at ? [p[0] * f + at[0], p[1] + at[1], p[2] * f + at[2]] : p));
        out.normal.push(a.normal[i * 4] * f, a.normal[i * 4 + 1], a.normal[i * 4 + 2] * f, 0);
        out.uv.push(a.uv[i * 2], a.uv[i * 2 + 1]);
        out.uv1.push(glass ? 65535 : a.uv1[i * 2], 0);
        out.color.push(...a.color.subarray(i * 4, i * 4 + 4));
        out.mat.push(...(glass ? [0, 0, 2, 0] : a.mat.subarray(i * 4, i * 4 + 4)));
      }
      for (const i of a.index) out.index.push(i + base);
    }
    const d = Object.fromEntries(Object.entries(KINDS).map(([k, T]) => [k, T.from(out[k])]));
    objects.push({ name: o.name + '_far', tris: d.index.length / 3, min: o.min, max: o.max, mesh: meshOf(pack, d), ao: null });
  }
  console.log('far cars:', objects.map((o) => o.tris).join(' '));
  // (with each car's measurements: it starts on the small ones alone)
  const metas = kit.header.objects.filter((o) => o.car && by.has(o.name + '_lod')).map(({ blocks, verts, ao, ...meta }) => ({ ...meta, hasAo: !!ao }));
  pack.write('lite', { kits: { far: { layers: kit.header.layers, objects }, cars: { layers: kit.header.layers, objects: metas } } });

  // cars_lite: what stands near you, lighter than the full game's far versions; it comes in behind the game.
  // car_<type>: one car's whole body, its glass and its wheel, fetched when you get in it
  const near = new Pack(), nearO = [];
  let n0 = 0, n1 = 0, b0 = 0, b1 = 0;
  for (const m of metas) {
    for (const [k, tris] of [['_lod', 2300], ['_lod_glass', 160], ['_wheel_lod', 200]]) {
      const o = by.get(m.name + k);
      if (!o) continue;
      const a = slim(kit, o, tris, 0.02);
      if (k === '_lod') (n0 += o.blocks.index[1] / 12), (n1 += a.index.length / 3);
      const { blocks, verts, ao, ...meta } = o;
      nearO.push({ ...meta, mesh: meshOf(near, a), ao: null });
    }
    const one = new Pack(), oneO = [];
    for (const [k, tris] of [['', 9000], ['_glass', 400], ['_wheel', 700]]) {
      const o = by.get(m.name + k);
      if (!o) continue;
      const a = slim(kit, o, tris, 0.01);
      if (!k) (b0 += o.blocks.index[1] / 12), (b1 += a.index.length / 3);
      const { blocks, verts, ao, ...meta } = o, e = { ...meta, mesh: meshOf(one, a), ao: null };
      if (ao && !k) e.ao = one.add(await sharp(path.join(SW, 'kits/ao', ao)).greyscale().webp({ quality: 62, effort: 6 }).toBuffer());
      oneO.push(e);
    }
    one.write('car_' + m.name, { kits: { cars: { layers: kit.header.layers, objects: oneO } } });
  }
  console.log(`near cars ${n0 | 0} -> ${n1 | 0} triangles, bodies ${b0 | 0} -> ${b1 | 0}`);
  near.write('cars_lite', { kits: { cars: { layers: kit.header.layers, objects: nearO } } });
}

// folk: short indices for the people's meshes (the crowd, src/saltwater/world/crowd.ts; the light renderer's everybody)
if (doing('folk')) {
  const pack = new Pack(), people = {};
  // people: vertices as they are in the avatar's GLB
  const PEOPLE = ['Sports_Male_01', 'Sports_Male_02', 'Male_Adult_07', 'Male_Adult_10', 'Male_Adult_12', 'Gardener_Male_01', 'Pilot_Female_02', 'Male_Adult_01', 'Male_Adult_14', 'Male_Adult_05', 'Male_Adult_08', 'Male_Adult_09', 'Male_Adult_15', 'Male_Adult_16', 'Delivery_Male_01', 'Female_Adult_01', 'Female_Adult_02', 'Female_Adult_04', 'Sports_Female_02', 'Pilot_Male_03', 'Business_Female_01', 'Business_Female_02', 'Business_Male_02', 'Business_Male_05', 'Business_Male_06', 'Business_Male_07', 'Chef_Female_01', 'Construction_Male_03', 'Construction_Male_07', 'Construction_Female_01', 'Medical_Female_01', 'Security_Male_01', 'Sports_Male_04', 'Sports_Female_01', 'Wood_Male_01', 'Female_Adult_03', 'Female_Adult_05', 'Female_Adult_06', 'Female_Adult_08', 'Female_Adult_13', 'Female_Adult_17', 'Female_Party_02', 'Male_Adult_02', 'Male_Adult_03', 'Male_Adult_04', 'Male_Adult_13', 'Male_Adult_17'];
  for (const name of PEOPLE) {
    const glb = fs.readFileSync(path.join(ROOT, 'public/models/rocketbox', name + '.glb')), jl = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + jl)), bin = glb.subarray(28 + jl);
    const read = (i) => {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], s = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
      const out = new Float64Array(a.count * s), B = T.BYTES_PER_ELEMENT, st = v.byteStride ?? B * s, k = a.normalized ? { 1: T === Int8Array ? 127 : 255, 2: T === Int16Array ? 32767 : 65535 }[B] : 1;
      for (let q = 0; q < a.count; q++) for (let c = 0; c < s; c++) out[q * s + c] = new T(bin.buffer.slice(bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + q * st + c * B, bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + q * st + c * B + B))[0] / k;
      return out;
    };
    people[name] = {};
    for (const m of j.meshes) for (const pr of m.primitives) {
      const hair = j.materials?.[pr.material]?.name === 'hair';
      const P = Float32Array.from(read(pr.attributes.POSITION)), N = read(pr.attributes.NORMAL), U = read(pr.attributes.TEXCOORD_0), idx = Uint32Array.from(read(pr.indices)), n = P.length / 3, at = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1]], i * 5);
      for (const [sfx, tris, err] of [['', hair ? 420 : 1500, 0.05], ['2', hair ? 130 : 520, 0.2]]) {
        const o = Uint32Array.from(fewer(idx, P, at, 5, [0.3, 0.3, 0.3, 1, 1], tris, err));
        people[name][(hair ? 'hair' : 'skin') + sfx] = { verts: n, from: idx.length, idx: o.length, i: pack.add(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(o.buffer), o.length, 4)) };
      }
    }
    console.log(name, Object.entries(people[name]).map(([k, v]) => `${k} ${v.from / 3} -> ${v.idx / 3}`).join(', '));
  }
  pack.write('folk', { people });
}

// ---------- scans ----------
if (doing('tex')) {
  const layers = readKit('buildings').header.layers;
  for (const [name, size, qc, qn] of [['tex_lo', 512, 62, 62], ['tex_hi', 1024, 78, 80]]) {
    const pack = new Pack(), c = [], n = [];
    for (const l of layers)
      for (const [s, arr, q] of [['c', c, qc], ['n', n, qn]]) arr.push(pack.add(await sharp(path.join(SW, 'tex', `${l}_${s}.webp`)).resize(size, size).webp({ quality: q, effort: 6, smartSubsample: s === 'n' }).toBuffer()));
    pack.write(name, { size, layers, c, n });
  }
}
// sets: the city's furniture (tools/saltwater/sets_from_glb.mjs); sets_lite: its far versions, for the light renderer
if (doing('sets')) {
  const kit = readKit('sets');
  for (const lite of [false, true]) {
    const pack = new Pack(), objects = [];
    for (const o of kit.header.objects) {
      const far = kit.header.objects.find((q) => q.name === o.name + '_lod');
      if (!lite) objects.push(await object(pack, kit, o));
      else if (!/_lod$/.test(o.name)) objects.push({ ...(await object(pack, kit, far ?? o)), ...(({ name, colliders, two, breakable, min, max }) => ({ name, colliders, two, breakable, min, max }))(o) });
    }
    pack.write(lite ? 'sets_lite' : 'sets', { kits: { sets: { layers: kit.header.layers, objects } } });
  }
}
// cartex: the cars' own textures (tools/saltwater/cars_from_glb.mjs), colour at 512, the rest at 256; cartex_lite: colour alone
for (const kind of ['cartex', 'settex']) if (doing(kind)) {
  const list = JSON.parse(fs.readFileSync(path.join(SW, `kits/${kind}/${kind}.json`), 'utf8')).layers, dir = path.join(SW, 'kits', kind);
  const blank = (size, bg) => sharp({ create: { width: size, height: size, channels: 3, background: bg } });
  for (const [name, size, nsize] of kind === 'cartex' ? [['cartex', 512, 256], ['cartex_lite', 256, 0]] : [['settex', 320, 128], ['settex_lite', 128, 0]]) {
    const pack = new Pack(), c = [], n = [];
    for (const l of list) {
      c.push(pack.add(await (l.file ? sharp(path.join(dir, l.file + '_c.webp')).resize(size, size) : blank(size, '#ffffff')).webp({ quality: size > 300 ? 72 : 66, alphaQuality: 70, effort: 6 }).toBuffer()));
      if (nsize) n.push(pack.add(await (l.file ? sharp(path.join(dir, l.file + '_n.webp')).resize(nsize, nsize) : blank(nsize, { r: 128, g: 128, b: 255 })).webp({ quality: 74, effort: 6, smartSubsample: true }).toBuffer()));
    }
    pack.write(name, { size, nsize: nsize || undefined, layers: list.map((l) => l.name), c, ...(nsize ? { n } : {}) });
  }
}
// tex_lite: colour alone, for the light renderer (src/saltwater/lite)
if (doing('tex') || doing('tex_lite')) {
  const layers = readKit('buildings').header.layers, pack = new Pack(), c = [];
  for (const l of layers) c.push(pack.add(await sharp(path.join(SW, 'tex', `${l}_c.webp`)).resize(512, 512).webp({ quality: 66, effort: 6 }).toBuffer()));
  pack.write('tex_lite', { size: 512, layers, c });
}

// ---------- skies ----------
function readHdr(file) {
  const b = fs.readFileSync(file);
  let p = 0;
  const line = () => { let s = ''; while (b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s; };
  let l; do l = line(); while (!/^-Y/.test(l));
  const [, h, w] = l.match(/-Y (\d+) \+X (\d+)/).map(Number);
  const out = new Float32Array(w * h * 3), row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (b[p] !== 2 || b[p + 1] !== 2) throw new Error('old-style RLE');
    p += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[p++]; if (n > 128) { n -= 128; const v = b[p++]; while (n--) row[x++ * 4 + c] = v; } else while (n--) row[x++ * 4 + c] = b[p++]; }
    for (let x = 0; x < w; x++) { const f = 2 ** (row[x * 4 + 3] - 136); for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = row[x * 4 + c] * f; }
  }
  return { w, h, d: out };
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const half = (v) => { f32[0] = Math.min(v, 65000); const x = u32[0], e = ((x >> 23) & 255) - 112; return e <= 0 ? 0 : (e << 10) | ((x >> 13) & 1023); };
if (doing('sky')) {
  const CLAMP = 40, GW = 128, GH = 64;
  for (const f of fs.readdirSync(path.join(SW, 'sky')).filter((f) => f.endsWith('.hdr'))) {
    const { w, h, d } = readHdr(path.join(SW, 'sky', f));
    // where the sun is, the energy of it above what the picture keeps, and the light falling on level ground
    let best = -1, bx = 0, by = 0;
    const irr = [0, 0, 0], sun = [0, 0, 0];
    for (let y = 0; y < h; y++) {
      const th = ((y + 0.5) / h) * Math.PI, sa = Math.sin(th) * ((2 * Math.PI) / w) * (Math.PI / h);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        const lum = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
        if (y < h / 2 && lum > best) { best = lum; bx = x; by = y; }
        for (let c = 0; c < 3; c++) {
          const v = Math.min(d[i + c], 2e4);
          if (y < h / 2) irr[c] += v * Math.cos(th) * sa;
          if (v > CLAMP) sun[c] += (v - CLAMP) * sa;
          d[i + c] = Math.min(v, CLAMP);
        }
      }
    }
    const phi = ((bx + 0.5) / w - 0.5) * 2 * Math.PI, el = (0.5 - (by + 0.5) / h) * Math.PI;
    const dir = [Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)];
    // the tiny HDR map: each cell the brightest thing in it and its neighbours, so between cells it never drops under the picture
    const cw = w / GW, ch = h / GH, mx = new Float32Array(GW * GH * 3), gain = new Float32Array(GW * GH * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const g = (Math.floor(y / ch) * GW + Math.floor(x / cw)) * 3, i = (y * w + x) * 3; for (let c = 0; c < 3; c++) mx[g + c] = Math.max(mx[g + c], d[i + c]); }
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) for (let c = 0; c < 3; c++) { let v = 1e-4; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) v = Math.max(v, mx[(Math.min(GH - 1, Math.max(0, y + a)) * GW + ((x + b + GW) % GW)) * 3 + c]); gain[(y * GW + x) * 3 + c] = v; }
    const px = Buffer.alloc(w * h * 3), gh = new Uint16Array(GW * GH * 4);
    for (let i = 0; i < GW * GH; i++) { for (let c = 0; c < 3; c++) gh[i * 4 + c] = half(gain[i * 3 + c]); gh[i * 4 + 3] = 15360; }
    for (let y = 0; y < h; y++) {
      const gy = Math.min(GH - 1, Math.max(0, (y + 0.5) / ch - 0.5)), y0 = Math.floor(gy), y1 = Math.min(GH - 1, y0 + 1), ty = gy - y0;
      for (let x = 0; x < w; x++) {
        const gx = (x + 0.5) / cw - 0.5, x0 = (Math.floor(gx) + GW) % GW, x1 = (x0 + 1) % GW, tx = gx - Math.floor(gx), i = (y * w + x) * 3;
        for (let c = 0; c < 3; c++) {
          const g = (gain[(y0 * GW + x0) * 3 + c] * (1 - tx) + gain[(y0 * GW + x1) * 3 + c] * tx) * (1 - ty) + (gain[(y1 * GW + x0) * 3 + c] * (1 - tx) + gain[(y1 * GW + x1) * 3 + c] * tx) * ty;
          px[i + c] = Math.round(Math.sqrt(Math.min(1, d[i + c] / g)) * 255);
        }
      }
    }
    const pack = new Pack();
    const name = 'sky_' + f.replace(/_puresky\.hdr$/, '').replace(/[^a-z0-9]+/g, '_');
    const pic = pack.add(await sharp(px, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 86, effort: 6, smartSubsample: true }).toBuffer());
    pack.write(name, { w, h, gw: GW, gh: GH, pic, gain: pack.add(new Uint8Array(gh.buffer)), dir, irr, sun });
  }
}

fs.writeFileSync(GEN, `// written by tools/saltwater/pack.mjs: the packed assets, [file, bytes]\nexport const PACKS = ${JSON.stringify(list, null, 2)} as unknown as Record<string, [string, number]>;\n`);
console.log('total', (Object.values(list).reduce((a, v) => a + v[1], 0) / 1e6).toFixed(1), 'MB');
