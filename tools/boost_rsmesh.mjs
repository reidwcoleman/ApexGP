// Builds src/boost/sim/rs/arena.bin, the collision meshes RocketSim loads (its .cmf format, in bullet
// units = uu / 50), from sim/shape.ts: the shell and each goal. RocketSim makes the floor, the ceiling
// and the flat of the side walls itself, as endless planes, so those stay out of the meshes.
//   node --experimental-transform-types --no-warnings tools/boost_rsmesh.mjs [folder for loose .cmf files]
import { mkdirSync, writeFileSync } from 'node:fs';
import { goalSurfaces, shellMesh } from '../src/boost/sim/shape.ts';

const shell = shellMesh();
const goals = [-1, 1].map((s) => {
  const g = { v: [], t: [] };
  for (const m of Object.values(goalSurfaces(s, 8, false))) {
    const o = g.v.length / 3;
    g.v.push(...m.v);
    for (const i of m.t) g.t.push(i + o);
  }
  return g;
});

// ---- the files: [int32 bytes][cmf] each
function cmf(m) {
  // (weld what the parts share: the physics finds which edges are inside a surface by shared corners)
  const key = new Map();
  const v = [];
  const at = [];
  for (let i = 0; i < m.v.length; i += 3) {
    const p = [m.v[i], m.v[i + 1], m.v[i + 2]].map((c) => Math.fround(Math.round(c * 1000) / 1000 / 50));
    const k = p.join();
    if (!key.has(k)) {
      key.set(k, v.length / 3);
      v.push(...p);
    }
    at.push(key.get(k));
  }
  const t = [];
  for (let i = 0; i < m.t.length; i += 3) {
    const [a, b, c] = [at[m.t[i]], at[m.t[i + 1]], at[m.t[i + 2]]];
    if (a !== b && b !== c && a !== c) t.push(a, b, c);
  }
  const dv = new DataView(new ArrayBuffer(8 + t.length * 4 + v.length * 4));
  dv.setInt32(0, t.length / 3, true);
  dv.setInt32(4, v.length / 3, true);
  let o = 8;
  for (const i of t) dv.setInt32(o, i, true), (o += 4);
  for (const c of v) dv.setFloat32(o, c, true), (o += 4);
  return new Uint8Array(dv.buffer);
}
const files = [shell, ...goals].map(cmf);
const out = new Uint8Array(files.reduce((n, f) => n + 4 + f.length, 0));
let o = 0;
for (const f of files) {
  new DataView(out.buffer).setInt32(o, f.length, true);
  out.set(f, o + 4);
  o += 4 + f.length;
}
writeFileSync(new URL('../src/boost/sim/rs/arena.bin', import.meta.url), out);
console.log(`shell ${shell.t.length / 3} tris, goals ${goals.map((g) => g.t.length / 3).join('+')} tris, ${(out.length / 1024).toFixed(0)} KB`);
const dir = process.argv[2];
if (dir) {
  mkdirSync(`${dir}/soccar`, { recursive: true });
  files.forEach((f, i) => writeFileSync(`${dir}/soccar/mesh_${i}.cmf`, f));
}
