// A Blender export made small for shipping: positions and texture coordinates to 16 bits over each mesh's
// own box, normals and colours to 8, the lot gzipped. src/boost/render/world.ts (unpack) reads it.
//   node tools/boost/pack.mjs park|tokyo|cars|cars_low     blender/out/<name>.glb -> public/boost/<name>.bin
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const root = new URL('../../', import.meta.url).pathname;
/** an export, or a set of them (cars.w.glb, cars.0.glb ...) as one */
function open(map) {
  const dir = `${root}blender/out/`;
  const set = readdirSync(dir).filter((f) => f.startsWith(`${map}.`) && /\.[w0-9]\.glb$/.test(f)).sort().reverse();
  return (set.length ? set : [`${map}.glb`]).map((f) => {
    const b = readFileSync(dir + f), jl = b.readUInt32LE(12), bin = b.subarray(20 + jl + 8);
    const j = JSON.parse(b.subarray(20, 20 + jl).toString());
    const read = (i) => {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView];
      const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
      const [T, max] = { 5126: ['readFloatLE', 0], 5123: ['readUInt16LE', 65535], 5121: ['readUInt8', 255], 5125: ['readUInt32LE', 0] }[a.componentType];
      const sz = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType];
      const st = v.byteStride || n * sz, o = (v.byteOffset || 0) + (a.byteOffset || 0);
      const out = new Float64Array(a.count * n);
      for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = bin[T](o + k * st + c * sz) / (a.normalized && max ? max : 1);
      return { d: out, n, count: a.count };
    };
    return { j, read, size: b.length };
  });
}

for (const map of process.argv.slice(2)) {
  const from = open(map);
  const j = { meshes: [], nodes: [] };
  for (const f of from) {
    const at = j.meshes.length;
    for (const m of f.j.meshes) j.meshes.push({ ...m, read: f.read, mats: f.j.materials });
    for (const n of f.j.nodes) j.nodes.push(n.mesh === undefined ? n : { ...n, mesh: n.mesh + at });
  }
  const chunks = [];
  let at = 0;
  const put = (ta) => {
    const u = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength);
    const pad = Buffer.alloc((4 - (u.length % 4)) % 4);
    chunks.push(u, pad);
    at += u.length + pad.length;
  };
  // (each number's low bytes kept together, then its high bytes: gzip likes it far better)
  const u16 = (arr, n) => {
    const c = arr.length / n, out = new Uint8Array(arr.length * 2);
    for (let k = 0; k < n; k++) {
      let was = 0;
      for (let i = 0; i < c; i++) {
        const v = arr[i * n + k], d = (v - was) & 65535;
        was = v;
        out[(k * 2) * c + i] = d & 255;
        out[(k * 2 + 1) * c + i] = d >> 8;
      }
    }
    return out;
  };
  const range = ({ d, n }) => {
    const lo = Array(n).fill(1e9), hi = Array(n).fill(-1e9);
    d.forEach((v, i) => ((lo[i % n] = Math.min(lo[i % n], v)), (hi[i % n] = Math.max(hi[i % n], v))));
    return [lo, hi.map((h, i) => h - lo[i] || 1)];
  };
  const meshes = j.meshes.map((m) =>
    m.primitives.map((p) => {
      const read = m.read;
      const P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL);
      const T = p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null;
      const C = p.attributes.COLOR_0 !== undefined ? read(p.attributes.COLOR_0) : null;
      const I = read(p.indices);
      if (P.count > 65535) throw new Error(`${m.name}: too many vertices for 16-bit indices`);
      const q = ({ d, n }, [lo, ex]) => u16(Uint16Array.from(d, (v, i) => Math.round(((v - lo[i % n]) / ex[i % n]) * 65535)), n);
      const e = { mat: (m.mats?.[p.material]?.name ?? '').replace(/\.\d+$/, ''), v: P.count, i: I.count, at };
      e.p = range(P);
      put(q(P, e.p));
      // (the cars': in 16 bits: their mirror finish drew every step of 8-bit ones as a contour line)
      if (map.startsWith('cars')) {
        e.n16 = 1;
        put(u16(Uint16Array.from(N.d, (v) => Math.round((v + 1) * 32767)), 3));
      } else put(Int8Array.from(N.d, (v) => Math.round(v * 127)));
      if (T) {
        e.t = range(T);
        put(q(T, e.t));
      }
      const c = new Uint8Array(P.count * 4);
      for (let k = 0; k < P.count; k++)
        for (let x = 0; x < 4; x++) {
          const v = C ? (x < C.n ? C.d[k * C.n + x] : 0.3) : x < 3 ? 0.5 : 0.3;
          c[k * 4 + x] = Math.round(Math.min(1, x < 3 ? Math.sqrt(Math.max(0, v)) : v) * 255);
        }
      put(c);
      put(u16(Uint16Array.from(I.d), 1));
      return e;
    }),
  );
  if (j.nodes.some((n) => n.children)) throw new Error('nested nodes: apply the transforms first');
  const f = (v) => +v.toFixed(4);
  const nodes = j.nodes.map((n) => [n.name, n.mesh ?? -1, (n.translation ?? [0, 0, 0]).map(f), (n.rotation ?? [0, 0, 0, 1]).map((v) => +v.toFixed(5)), (n.scale ?? [1, 1, 1]).map(f)]);
  let head = Buffer.from(JSON.stringify({ meshes: meshes.map((parts, i) => ({ name: j.meshes[i].name, parts })), nodes }));
  head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
  const n = Buffer.alloc(4);
  n.writeUInt32LE(head.length);
  const out = gzipSync(Buffer.concat([n, head, ...chunks]), { level: 9 });
  writeFileSync(`${root}public/boost/${map}.bin`, out);
  console.log(`${map}: ${(from.reduce((a, f) => a + f.size, 0) / 1024) | 0} KB glb -> ${(out.length / 1024) | 0} KB`);
}
