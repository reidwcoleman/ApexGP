#!/usr/bin/env node
// Kiln -> Saltwater kits. Builds Kiln scenes (kiln/saltwater/**/*.kiln.js), turns every named part into a kit object
// in the game's own format (public/saltwater/kits/*.swk, read by src/saltwater/assets/kit.ts), and replaces the
// object of the same name in the kit:
//   - materials: mat(...sw('plaster', '#e8d9c4')) tags -> scan layer, tint, roughness, metal, flags, light group
//     (kiln/saltwater/materials.json = the game's material table); untagged materials map to flat colour / glass / glow
//   - UVs: box-projected in metres / the material's tile, walls run horizontally, glass in pane cells
//   - AO: lightmap unwrap (xatlas) + GPU bake in Kiln.app -> kits/ao/<name>_ao.jpg (uv1)
//   - LODs: meshoptimizer simplification sharing the same AO map -> <name>_lod (or the buildings_lod kit)
//   - metadata (car, colliders, light, lamps, breakable, soft) from scene meta, else kept from the old object
// Usage: node tools/saltwater/kiln2swk.mjs kiln/saltwater/cars/sedan.kiln.js [...] [--no-ao] [--dry] [--only name,name]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KILN = process.env.KILN_ROOT ?? path.join(process.env.HOME, 'Kiln');
const kreqResolve = (m) => (globalThis.__kr ??= (awaitless()))(m);
function awaitless() { const { createRequire } = process.getBuiltinModule('node:module'); const r = createRequire(path.join(KILN, 'package.json')); return (m) => 'file://' + r.resolve(m); }
const { gameMeshes, lightmap } = await import(path.join(KILN, 'server/lightmap.mjs'));
const { MeshoptSimplifier } = await import(kreqResolve('meshoptimizer'));
const { createRequire } = await import('node:module');
const kreq = createRequire(path.join(KILN, 'package.json'));
const sharp = kreq('sharp');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KITS = path.join(ROOT, 'public/saltwater/kits');
const TABLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'kiln/saltwater/materials.json'), 'utf8'));
const LAYERS = TABLE.layers;
const PAINT = new Set([...TABLE.paint, 'paint', 'siding']);
const COAT = new Set(['paint', 'paint2', 'chrome', 'blackgloss']);

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only')?.split(',') ?? null;
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--only');

// ---------- swk read / write ----------
function readKit(name) {
  const f = path.join(KITS, name + '.swk');
  if (!fs.existsSync(f)) return { header: { layers: LAYERS, objects: [] }, data: Buffer.alloc(0) };
  const buf = fs.readFileSync(f);
  const hl = buf.readUInt32LE(4);
  return { header: JSON.parse(buf.subarray(8, 8 + hl).toString()), data: buf.subarray(8 + hl) };
}
function writeKit(name, kit, replaced) {
  // replaced: Map name -> { entry (no blocks), arrays: {position,...} }
  const chunks = []; let off = 0;
  const objs = [];
  const push = (entry, arrays) => {
    const blocks = {};
    for (const nm of ['position', 'normal', 'uv', 'uv1', 'color', 'mat', 'index']) {
      const b = Buffer.from(arrays[nm].buffer, arrays[nm].byteOffset, arrays[nm].byteLength);
      const pad = (4 - (b.length % 4)) % 4;
      blocks[nm] = [off, b.length];
      chunks.push(b, Buffer.alloc(pad)); off += b.length + pad;
    }
    objs.push({ ...entry, blocks });
  };
  const seen = new Set();
  for (const o of kit.header.objects) {
    if (replaced.has(o.name)) { const r = replaced.get(o.name); push(r.entry, r.arrays); seen.add(o.name); continue; }
    const arrays = {};
    for (const [nm, [s, l]] of Object.entries(o.blocks)) arrays[nm] = new Uint8Array(kit.data.buffer, kit.data.byteOffset + s, l).slice();
    const { blocks, ...rest } = o;
    push(rest, arrays);
  }
  for (const [n, r] of replaced) if (!seen.has(n)) push(r.entry, r.arrays);
  const header = { ...kit.header, layers: kit.header.layers ?? LAYERS, objects: objs };
  let hj = Buffer.from(JSON.stringify(header));
  hj = Buffer.concat([hj, Buffer.from(' '.repeat((4 - (hj.length % 4)) % 4))]);
  const head = Buffer.alloc(8); head.write('SWK1', 0, 'latin1'); head.writeUInt32LE(hj.length, 4);
  fs.writeFileSync(path.join(KITS, name + '.swk'), Buffer.concat([head, hj, ...chunks]));
}
const kitCache = new Map();
const kitOf = (n) => { if (!kitCache.has(n)) kitCache.set(n, readKit(n)); return kitCache.get(n); };
function oldEntry(name) {
  for (const k of ['cars', 'buildings', 'props', 'buildings_lod']) { const e = kitOf(k).header.objects.find((o) => o.name === name); if (e) return { kit: k, entry: e }; }
  return null;
}

// ---------- materials ----------
const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin2srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function gameMat(m) {
  const g = m.game;
  if (g && g.key) {
    const s = TABLE.specs[g.key];
    if (!s) throw new Error(`unknown Saltwater material "${g.key}"`);
    const tex = g.tex ?? s.tex;
    const layer = tex && LAYERS.includes(tex) ? LAYERS.indexOf(tex) : 0;
    // spec tints are linear (Blender), game tags give sRGB hex (a scan keeps its spec's tint too: hedge is tinted grass)
    const tint = g.color ? hex(g.color) : s.tint.map((c) => Math.round(lin2srgb(Math.max(0, Math.min(1, c))) * 255));
    const rough = Math.min(1, g.rough ?? s.rough);
    const metal = g.metal ?? s.metal;
    const k = g.key;
    // the same rules as blender/saltwater/lib.py export_kit (+ 'led' glows)
    const fl = (PAINT.has(k) ? 1 : 0) | (['glass', 'cglass', 'spandrel'].includes(k) ? 2 : 0) | (/^(neon|light|siren|led)/.test(k) ? 4 : 0) | (/^leaf/.test(k) ? 8 : 0) | (COAT.has(k) ? 16 : 0);
    return { layer, tile: g.tile ?? s.tile, tint, rough, metal, flags: g.flags ?? fl, group: g.group ?? TABLE.lightGroup[k] ?? 0, pane: g.pane ?? null };
  }
  // untagged Kiln material: flat colour, glass when see-through, a glow when emissive
  const glass = m.transmission > 0.3 || m.opacity < 0.95;
  const emit = m.emissive && m.emissiveIntensity > 0.05;
  return { layer: 0, tile: 1, tint: hex(emit ? m.emissive : (m.baseColor ?? m.color)), rough: m.roughness, metal: m.metalness, flags: (glass ? 2 : 0) | (emit ? 4 : 0) | (m.clearcoat > 0.3 ? 16 : 0), group: 0, pane: null };
}

// ---------- geometry ----------
/** Unweld by projection axis and build uv0 (metres / tile; walls run horizontally; glass in pane cells). */
function project(o, mats) {
  const P = o.position, N = o.normal, I = o.index, M = o.mat;
  const outP = [], outN = [], outU = [], outC = [], outM = [], outI = [];
  const map = new Map();
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  for (let t = 0; t < I.length; t += 3) {
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) [a, b, c][k][j] = P[I[t + k] * 3 + j];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const axis = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2;
    const sgn = axis === 0 ? Math.sign(nx) || 1 : axis === 2 ? Math.sign(nz) || 1 : 1;
    for (let k = 0; k < 3; k++) {
      const v = I[t + k], key = v * 3 + axis;
      let j = map.get(key);
      if (j === undefined) {
        j = outP.length / 3; map.set(key, j);
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        const gm = mats[M[v]];
        let u, w;
        if (axis === 1) { u = x; w = -z; } else if (axis === 0) { u = -z * sgn; w = y; } else { u = x * sgn; w = y; }
        if (gm.pane) { u = u / gm.pane[0] + (gm.pane[2] ?? 0); w = w / gm.pane[1] + (gm.pane[3] ?? 0); } else { u /= gm.tile; w /= gm.tile; }
        outP.push(x, y, z); outN.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); outU.push(u, w);
        const vc = o.color ? [o.color[v * 3], o.color[v * 3 + 1], o.color[v * 3 + 2]] : [255, 255, 255];
        outC.push(...gm.tint.map((q, i) => Math.round((q * vc[i]) / 255)), Math.round(gm.rough * 255));
        outM.push(gm.layer, Math.round(gm.metal * 255), gm.flags, gm.group);
      }
      outI.push(j);
    }
  }
  return { position: new Float32Array(outP), normal: new Float32Array(outN), uv: new Float32Array(outU), color: new Uint8Array(outC), mat: new Uint8Array(outM), index: new Uint32Array(outI) };
}

function toArrays(m, uv1) {
  const n = m.position.length / 3;
  const nrm = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) nrm[i * 4 + j] = Math.max(-127, Math.min(127, Math.round(m.normal[i * 3 + j] * 127)));
  const u1 = new Uint16Array(n * 2);
  if (uv1) for (let i = 0; i < n * 2; i++) u1[i] = Math.max(0, Math.min(65535, Math.round(uv1[i] * 65535)));
  return { position: m.position, normal: nrm, uv: m.uv, uv1: u1, color: m.color, mat: m.mat, index: m.index };
}
// buildings keep their original footprint bounds: the city packs buildings along its streets by these, so the
// layout stays exactly as it was (kiln/saltwater/footprints.json, taken from the Blender kits)
const FOOTPRINTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'kiln/saltwater/footprints.json'), 'utf8'));
function keepFoot(name, [lo, hi]) {
  const f = FOOTPRINTS[name];
  if (!f) return [lo, hi];
  return [[f.min[0], lo[1], f.min[2]], [f.max[0], hi[1], f.max[2]]];
}
function bounds(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], P[i + j]); hi[j] = Math.max(hi[j], P[i + j]); }
  return [lo, hi];
}

/** LOD: simplify to `ratio` of the triangles; seams (UV/material splits) are kept; unused vertices dropped. */
async function lod(m, ratio, error = 0.02) {
  await MeshoptSimplifier.ready;
  const target = Math.max(36, Math.floor((m.index.length / 3) * ratio) * 3);
  let maxI = 0; for (const v of m.index) if (v > maxI) maxI = v;
  if (maxI >= m.position.length / 3 || m.position.length % 3) throw new Error(`lod: bad mesh (max index ${maxI}, ${m.position.length / 3} verts, ${m.position.constructor.name} ${m.index.constructor.name})`);
  const [idx] = MeshoptSimplifier.simplify(new Uint32Array(m.index), new Float32Array(m.position), 3, target, error, ['Prune']);
  const used = new Map(), order = [];
  for (const v of idx) if (!used.has(v)) { used.set(v, order.length); order.push(v); }
  const pick = (arr, n) => { const out = new arr.constructor(order.length * n); order.forEach((v, i) => out.set(arr.subarray(v * n, v * n + n), i * n)); return out; };
  return {
    position: pick(m.position, 3), normal: pick(m.normal, 3), uv: pick(m.uv, 2), color: pick(m.color, 4), mat: pick(m.mat, 4),
    uv1: m.uv1 ? pick(m.uv1, 2) : null, index: Uint32Array.from(idx, (v) => used.get(v)),
  };
}

// ---------- main ----------
const touched = new Map(); // kit -> Map(name -> {entry, arrays})
const put = (kit, name, entry, arrays) => { if (!touched.has(kit)) touched.set(kit, new Map()); touched.get(kit).set(name, { entry, arrays }); };
const report = [];
for (const f of files) {
  const file = path.resolve(f);
  const t0 = Date.now();
  const g = await gameMeshes(file);
  const meta = g.meta ?? {};
  const mats = g.materials.map(gameMat);
  for (const o of g.objects) {
    if (only && !only.includes(o.name)) continue;
    const om = { ...(meta.defaults ?? {}), ...(meta.objects?.[o.name] ?? {}) };
    const old = oldEntry(o.name);
    const kit = om.kit ?? meta.kit ?? old?.kit;
    if (!kit) throw new Error(`${o.name}: say which kit it goes in (scene meta kit: 'cars' | 'buildings' | 'props')`);
    // shown beside the main object in the scene (e.g. a far version): move it back to the origin
    if (om.shift) for (let v = 0; v < o.position.length; v += 3) for (let j = 0; j < 3; j++) o.position[v + j] -= om.shift[j];
    // a wheel is modelled in place on the car (front right); the game wants it centred on its axle
    if (/_wheel(_lod)?$/.test(o.name) || om.centre) {
      const [lo, hi] = bounds(o.position); const c = lo.map((v, j) => (v + hi[j]) / 2);
      for (let v = 0; v < o.position.length; v += 3) for (let j = 0; j < 3; j++) o.position[v + j] -= c[j];
    }
    const m = project(o, mats);
    let uv1 = null, aoFile = null, aoInfo = '';
    if (om.ao !== false && !flags.has('--no-ao')) {
      const ao = om.ao ?? {};
      const r = await lightmap({ position: m.position, normal: m.normal, index: m.index, attrs: { uv: [m.uv, 2], color: [m.color, 4], mat: [m.mat, 4] } },
        { size: ao.size ?? 512, samples: ao.samples ?? 96, maxDist: ao.maxDist ?? 1.5, ground: ao.ground === undefined ? 0 : ao.ground, padding: ao.padding ?? 4 });
      Object.assign(m, { position: r.mesh.position, normal: r.mesh.normal, index: r.mesh.index, uv: r.mesh.attrs.uv[0], color: r.mesh.attrs.color[0], mat: r.mesh.attrs.mat[0] });
      uv1 = r.mesh.uv1; m.uv1 = uv1;
      aoFile = `${o.name}_ao.jpg`;
      if (!flags.has('--dry')) await sharp(r.png).greyscale().jpeg({ quality: 90 }).toFile(path.join(KITS, 'ao', aoFile));
      aoInfo = ` ao ${ao.size ?? 512}px ${r.bakeMs} ms (${Math.round(r.coverage * 100)}% texels)`;
    }
    const keep = {};
    for (const k of ['colliders', 'car', 'light', 'lamps', 'breakable', 'soft']) {
      if (om[k] !== undefined) keep[k] = om[k];
      else if (old?.entry[k] !== undefined && om.keepMeta !== false) keep[k] = old.entry[k];
    }
    const [lo, hi] = keepFoot(o.name, bounds(m.position));
    const entry = { name: o.name, verts: m.position.length / 3, tris: m.index.length / 3, min: lo, max: hi, ao: aoFile, ...keep };
    put(kit, o.name, entry, toArrays(m, uv1));
    let lodInfo = '';
    if (om.lod) {
      const L = await lod(m, om.lod.ratio ?? om.lod, om.lod.error ?? 0.02);
      const lname = om.lod.name ?? (kit === 'buildings' ? o.name + '_lod' : o.name.replace(/(_glass|_wheel)?$/, (s) => (s === '_glass' ? '_lod_glass' : s === '_wheel' ? '_wheel_lod' : '_lod')));
      const lkit = om.lod.kit ?? (kit === 'buildings' ? 'buildings_lod' : kit);
      const [l2, h2] = keepFoot(lname, bounds(L.position));
      const lkeep = { ...keep }; if (kit === 'buildings') delete lkeep.colliders;
      // car LODs carry the car meta too (the game reads meta from the full body, but keep the kits consistent)
      put(lkit, lname, { name: lname, verts: L.position.length / 3, tris: L.index.length / 3, min: l2, max: h2, ao: om.lod.ao === false ? null : aoFile, ...lkeep }, toArrays(L, om.lod.ao === false ? null : L.uv1));
      lodInfo = ` + ${lname} ${L.index.length / 3} tris`;
    }
    report.push(`${o.name} -> ${kit}: ${entry.tris} tris (was ${old?.entry.tris ?? 'new'})${aoInfo}${lodInfo}`);
  }
  report.push(`  ${path.basename(file)} in ${((Date.now() - t0) / 1000).toFixed(1)} s${g.warnings?.length ? `; kiln warnings: ${g.warnings.join(' | ')}` : ''}`);
}
if (!flags.has('--dry')) for (const [kit, rep] of touched) writeKit(kit, kitOf(kit), rep);
console.log(report.join('\n'));
console.log(flags.has('--dry') ? '(dry run: kits not written)' : `wrote ${[...touched.keys()].map((k) => k + '.swk').join(', ')}`);
process.exit(0);
