// Shared by cars_from_glb.mjs and sets_from_glb.mjs: reading GLBs, one texture array for many models, ambient occlusion
// per vertex, far versions, writing a kit.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const KITS = path.join(ROOT, 'public/saltwater/kits');
const kreq = createRequire(path.join(process.env.KILN_ROOT ?? path.join(process.env.HOME, 'Kiln'), 'package.json'));
export const sharp = kreq('sharp');
const { MeshoptSimplifier } = await import('file://' + kreq.resolve('meshoptimizer'));
await MeshoptSimplifier.ready;

// ------------------------------------------------------------------ reading a GLB
export function readGlb(file) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(28 + jl);
  const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], C = T[a.componentType], s = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const B = C.BYTES_PER_ELEMENT, st = v.byteStride ?? B * s, o0 = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out = new Float64Array(a.count * s), dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    const k = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1;
    for (let q = 0; q < a.count; q++) for (let c = 0; c < s; c++) out[q * s + c] = dv[get](o0 + q * st + c * B, true) / k;
    return out;
  };
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const local = (n) => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
  };
  const parts = [];
  const walk = (i, m, trail) => {
    const n = j.nodes[i], w = mul(m, local(n)), name = `${trail}/${n.name ?? ''}`;
    if (n.mesh !== undefined)
      for (const p of j.meshes[n.mesh].primitives) {
        if ((p.mode ?? 4) !== 4) continue;
        const P = acc(p.attributes.POSITION), N = p.attributes.NORMAL !== undefined ? acc(p.attributes.NORMAL) : null, U = p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : new Float64Array((P.length / 3) * 2);
        const I = p.indices !== undefined ? acc(p.indices) : Float64Array.from({ length: P.length / 3 }, (_, k) => k);
        const det = w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9]) + w[8] * (w[1] * w[6] - w[2] * w[5]);
        const pos = new Float32Array(P.length), nrm = new Float32Array(P.length);
        for (let v = 0; v < P.length; v += 3) {
          const [x, y, z] = [P[v], P[v + 1], P[v + 2]];
          for (let r = 0; r < 3; r++) pos[v + r] = w[r] * x + w[4 + r] * y + w[8 + r] * z + w[12 + r];
          if (N) {
            const q = [0, 1, 2].map((r) => w[r] * N[v] + w[4 + r] * N[v + 1] + w[8 + r] * N[v + 2]), l = Math.hypot(...q) || 1;
            for (let r = 0; r < 3; r++) nrm[v + r] = q[r] / l;
          }
        }
        const idx = Uint32Array.from(I);
        if (det < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
        if (!N) flat(pos, nrm, idx);
        parts.push({ name, node: n.name ?? '', mat: p.material ?? -1, pos, nrm, uv: Float32Array.from(U), idx, w });
      }
    for (const c of n.children ?? []) walk(c, w, name);
  };
  for (const r of j.scenes[j.scene ?? 0].nodes) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], '');
  const image = (t) => {
    if (!t) return null;
    const im = j.images[j.textures[t.index].source], v = j.bufferViews[im.bufferView];
    return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  };
  // (the older specular / glossiness materials, put the metal / rough way)
  for (const m of j.materials ?? []) {
    const q = m.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (q) m.pbrMetallicRoughness = { baseColorFactor: q.diffuseFactor, baseColorTexture: q.diffuseTexture, metallicFactor: 0, roughnessFactor: 1 - (q.glossinessFactor ?? 0.5) * 0.6 };
  }
  return { parts, mats: j.materials ?? [], image };
}
function flat(P, N, I) {
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += n[k];
  }
  for (let v = 0; v < N.length; v += 3) { const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; for (let k = 0; k < 3; k++) N[v + k] /= l; }
}

// ------------------------------------------------------------------ one texture array for every model in a kit
export const srgb = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
export function shelf(TEX, SIZE = 512) {
fs.mkdirSync(TEX, { recursive: true });
const layers = [{ key: 'flat' }]; // layer 0: plain white
const hash = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10);
/** the layer for a material's textures (made once), its mean metalness, whether its colour is white enough to be paint */
const texOf = new Map(), thumbs = [], texAt = new Map();
async function layerOf(g, m, paint = false) {
  const pbr = m.pbrMetallicRoughness ?? {};
  const c = g.image(pbr.baseColorTexture), n = g.image(m.normalTexture), r = g.image(pbr.metallicRoughnessTexture);
  if (!c && !n && !r) return { layer: 0, metal: null, mr: null };
  const key = [c, n, r].map((b) => (b ? hash(b) : '-')).join('_') + (paint ? 'p' : '');
  if (texOf.has(key)) return texOf.get(key);
  // the same picture saved again for another car (they share a parts shelf) is the same layer
  const small = async (b) => (b ? await sharp(b).resize(20, 20, { fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer() : null);
  const tn = [await small(c), await small(n), await small(r)];
  for (const q of thumbs) {
    if (q.paint !== paint) continue;
    const d = tn.map((b, i) => (!b && !q.tn[i] ? 0 : !b || !q.tn[i] ? 99 : b.reduce((z, v, k) => z + Math.abs(v - q.tn[i][k]), 0) / b.length));
    if (d[0] < 2.5 && d[1] < 2.5 && d[2] < 6) { texOf.set(key, q.out); return q.out; }
  }
  const raw = async (b, ch) => (await sharp(b).resize(SIZE, SIZE, { fit: 'fill' }).toColourspace('srgb').ensureAlpha().raw().toBuffer());
  const C = c ? await raw(c) : null, N = n ? await raw(n) : null, R = r ? await raw(r) : null;
  if (paint && C) {
    // the game chooses the colour: keep only the light and dark of the picture, its usual tone as white
    const l = []; for (let i = 0; i < SIZE * SIZE; i += 7) l.push(C[i * 4] * 0.3 + C[i * 4 + 1] * 0.59 + C[i * 4 + 2] * 0.11);
    l.sort((a, b) => a - b);
    const mid = Math.max(24, l[Math.floor(l.length * 0.55)]);
    for (let i = 0; i < SIZE * SIZE; i++) { const v = Math.min(255, Math.max(90, ((C[i * 4] * 0.3 + C[i * 4 + 1] * 0.59 + C[i * 4 + 2] * 0.11) / mid) * 250)); C[i * 4] = C[i * 4 + 1] = C[i * 4 + 2] = v; C[i * 4 + 3] = 255; }
  }
  let holes = 0;
  if (C) for (let i = 0; i < SIZE * SIZE; i++) if (C[i * 4 + 3] < 120) holes++;
  const nb = Buffer.alloc(SIZE * SIZE * 3);
  for (let i = 0; i < SIZE * SIZE; i++) {
    nb[i * 3] = N ? N[i * 4] : 128;
    nb[i * 3 + 1] = N ? N[i * 4 + 1] : 128;
    nb[i * 3 + 2] = R ? Math.max(8, R[i * 4 + 1]) : 255;
  }
  const i = layers.length, name = `t${String(i).padStart(2, '0')}`;
  const cb = C ? sharp(C, { raw: { width: SIZE, height: SIZE, channels: 4 } }) : sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#fff' } });
  await cb.webp({ quality: 90, alphaQuality: 90 }).toFile(path.join(TEX, name + '_c.webp'));
  await sharp(nb, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(TEX, name + '_n.webp'));
  layers.push({ key, name: m.name });
  // metalness stays with the vertices: the map is read where each vertex is
  const out = { layer: i, mr: R, hasRough: !!R, C, holes: holes > 200 };
  texOf.set(key, out);
  if (C) texAt.set(i, C);
  thumbs.push({ tn, paint, out });
  return out;
}
return { layers, layerOf, texAt, SIZE };
}

// ------------------------------------------------------------------ ambient occlusion per vertex
export function occlusion(tris, P, N, ground) {
  // a grid of triangles, and rays marched through it
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], tris[i]); hi[k] = Math.max(hi[k], tris[i]); }
  const cell = Math.max(0.1, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 30), D = lo.map((v, k) => Math.max(1, Math.ceil((hi[k] - v) / cell) + 1)), grid = new Map();
  const at = (x, y, z) => x + D[0] * (y + D[1] * z);
  for (let t = 0; t < tris.length / 9; t++) {
    const a = [0, 1, 2].map((k) => Math.floor((Math.min(tris[t * 9 + k], tris[t * 9 + 3 + k], tris[t * 9 + 6 + k]) - lo[k]) / cell)), b = [0, 1, 2].map((k) => Math.floor((Math.max(tris[t * 9 + k], tris[t * 9 + 3 + k], tris[t * 9 + 6 + k]) - lo[k]) / cell));
    for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) { const q = at(x, y, z); let l = grid.get(q); if (!l) grid.set(q, (l = [])); l.push(t); }
  }
  const hitTri = (t, o, d, max) => {
    const a = t * 9, e1 = [tris[a + 3] - tris[a], tris[a + 4] - tris[a + 1], tris[a + 5] - tris[a + 2]], e2 = [tris[a + 6] - tris[a], tris[a + 7] - tris[a + 1], tris[a + 8] - tris[a + 2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-9) return false;
    const s = [o[0] - tris[a], o[1] - tris[a + 1], o[2] - tris[a + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
    if (u < 0 || u > 1) return false;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) return false;
    const f = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    return f > 1e-3 && f < max;
  };
  const RAYS = 26, REACH = Math.max(0.5, Math.min(1.3, cell * 8)), dirs = Array.from({ length: RAYS }, (_, i) => { const z = (i + 0.5) / RAYS, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), z]; });
  const out = new Float32Array(P.length / 3), seen = new Map();
  for (let v = 0; v < out.length; v++) {
    const n = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], p = [P[v * 3] + n[0] * 0.012, P[v * 3 + 1] + n[1] * 0.012, P[v * 3 + 2] + n[2] * 0.012];
    const key = `${p.map((q) => Math.round(q * 60)).join()},${n.map((q) => Math.round(q * 3)).join()}`;
    if (seen.has(key)) { out[v] = seen.get(key); continue; }
    const t = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], a = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], al = Math.hypot(...a), ax = a.map((q) => q / al), bx = [n[1] * ax[2] - n[2] * ax[1], n[2] * ax[0] - n[0] * ax[2], n[0] * ax[1] - n[1] * ax[0]];
    let open = 0, sum = 0;
    for (const [dx, dy, dz] of dirs) {
      const d = [0, 1, 2].map((k) => ax[k] * dx + bx[k] * dy + n[k] * dz), w = dz;
      sum += w;
      if (d[1] < -0.02) { const g = (ground - p[1]) / d[1]; if (g < REACH) { open += w * 0.35 * Math.min(1, g / REACH); continue; } }
      // through the grid
      let hit = false;
      const tested = new Set();
      for (let s = 0; s <= REACH && !hit; s += cell * 0.6) {
        const c = [0, 1, 2].map((k) => Math.floor((p[k] + d[k] * s - lo[k]) / cell));
        if (c.some((q, k) => q < 0 || q >= D[k])) break;
        for (const tr of grid.get(at(...c)) ?? []) { if (tested.has(tr)) continue; tested.add(tr); if (hitTri(tr, p, d, REACH)) { hit = true; break; } }
      }
      if (!hit) open += w;
    }
    const k = Math.min(1, (open / sum) * 1.12);
    seen.set(key, k);
    out[v] = k;
  }
  return out;
}

export function lod(m, tris) {
  const n = m.position.length / 3, at = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) at[i * 7 + c] = m.normal[i * 3 + c]; at[i * 7 + 3] = m.mat[i * 4] / 4; at[i * 7 + 4] = m.mat[i * 4 + 2] / 8; at[i * 7 + 5] = m.uv[i * 2]; at[i * 7 + 6] = m.uv[i * 2 + 1]; }
  const target = Math.min(m.index.length, tris * 3);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(m.index), Float32Array.from(m.position), 3, at, 7, [0.3, 0.3, 0.3, 1, 1, 0.4, 0.4], null, target, 0.06, ['Prune', 'Permissive']);
  const used = new Map(), order = [];
  for (const v of idx) if (!used.has(v)) { used.set(v, order.length); order.push(v); }
  const pick = (a, s) => order.flatMap((v) => Array.from(a.slice(v * s, v * s + s)));
  return { position: pick(m.position, 3), normal: pick(m.normal, 3), uv: pick(m.uv, 2), uv1: pick(m.uv1, 2), color: pick(m.color, 4), mat: pick(m.mat, 4), index: Array.from(idx, (v) => used.get(v)) };
}

// ------------------------------------------------------------------ writing a kit
/** objects: [{ name, o: { position, normal, uv, uv1, color, mat, index }, ...meta }] */
export function writeKit(file, layers, list, raw = []) {
  const objects = [], chunks = [];
  let off = 0;
  const add = (meta, a) => {
    const blocks = {};
    for (const [k, v] of Object.entries(a)) {
      const b = Buffer.from(v.buffer, v.byteOffset, v.byteLength), pad = (4 - (b.length % 4)) % 4;
      blocks[k] = [off, b.length];
      chunks.push(b, Buffer.alloc(pad));
      off += b.length + pad;
    }
    objects.push({ ...meta, blocks });
  };
  for (const { name, o, ...meta } of list) {
    const n = o.position.length / 3, N = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) N[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, o.normal[i * 3 + c])) * 127);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < o.position.length; i++) { const k = i % 3; min[k] = Math.min(min[k], o.position[i]); max[k] = Math.max(max[k], o.position[i]); }
    add({ name, verts: n, tris: o.index.length / 3, min, max, ao: null, ...meta }, { position: Float32Array.from(o.position), normal: N, uv: Float32Array.from(o.uv), uv1: Uint16Array.from(o.uv1), color: Uint8Array.from(o.color), mat: Uint8Array.from(o.mat), index: Uint32Array.from(o.index) });
  }
  for (const { meta, a } of raw) add(meta, a);
  let hj = Buffer.from(JSON.stringify({ layers: layers.map((l) => l.key), objects }));
  hj = Buffer.concat([hj, Buffer.from(' '.repeat((4 - (hj.length % 4)) % 4))]);
  const head = Buffer.alloc(8);
  head.write('SWK1', 0, 'latin1');
  head.writeUInt32LE(hj.length, 4);
  fs.writeFileSync(file, Buffer.concat([head, hj, ...chunks]));
  console.log(path.relative(ROOT, file), (fs.statSync(file).size / 1e6).toFixed(1), 'MB,', layers.length, 'texture layers');
}
export function writeLayers(TEX, name, SIZE, layers) {
  fs.writeFileSync(path.join(TEX, name), JSON.stringify({ size: SIZE, layers: layers.map((l, i) => ({ name: l.name ?? 'flat', file: i ? `t${String(i).padStart(2, '0')}` : null })) }, null, 1));
}
