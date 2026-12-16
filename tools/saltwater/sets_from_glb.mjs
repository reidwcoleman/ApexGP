#!/usr/bin/env node
// The city's furniture: CC-BY models (kiln/saltwater/sets.sources.json says which, by whom, how big) -> a kit the game
// draws like any other prop, with the textures of them all in one array. Same ways as cars_from_glb.mjs.
// Then run: node tools/saltwater/pack.mjs sets settex
// Usage: node tools/saltwater/sets_from_glb.mjs <folder of GLBs> [--only a,b]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, KITS, readGlb, shelf, srgb, occlusion, lod, writeKit, writeLayers } from './glb_lib.mjs';

const SRC = JSON.parse(fs.readFileSync(path.join(ROOT, 'kiln/saltwater/sets.sources.json'), 'utf8'));
const dir = process.argv[2], only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const TEX = path.join(KITS, 'settex');
const { layers, layerOf, SIZE } = shelf(TEX, 512);
const cache = new Map();
const made = [];
for (const [type, s] of Object.entries(SRC.sets)) {
  if (only && !only.includes(type)) continue;
  if (!cache.has(s.uid)) cache.set(s.uid, readGlb(path.join(dir, s.uid + '.glb')));
  const g = cache.get(s.uid), re = (k) => (s[k] ? new RegExp(s[k], 'i') : null);
  const name = (p) => p.name + ' ' + (g.mats[p.mat]?.name ?? '');
  // (its own copies: a pack's pieces share the file)
  let parts = g.parts.filter((p) => (!re('pick') || re('pick').test(name(p))) && !(re('drop') && re('drop').test(name(p)))).map((p) => ({ ...p, pos: p.pos.slice(), nrm: p.nrm.slice() }));
  if (s.within) {
    // one thing out of a mesh of many: the triangles in this box (the file's own units)
    const [a, b] = s.within;
    parts = parts.map((p) => { const idx = []; for (let t = 0; t < p.idx.length; t += 3) if ([0, 1, 2].every((q) => { const v = p.idx[t + q] * 3; return [0, 1, 2].every((c) => p.pos[v + c] >= a[c] && p.pos[v + c] <= b[c]); })) idx.push(p.idx[t], p.idx[t + 1], p.idx[t + 2]); return { ...p, idx: Uint32Array.from(idx) }; }).filter((p) => p.idx.length);
  }
  if (!parts.length) { console.log('FAIL', type, 'no parts'); continue; }
  const box = () => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of parts) for (const v of p.idx) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p.pos[v * 3 + c]); hi[c] = Math.max(hi[c], p.pos[v * 3 + c]); } return { lo, hi, s: lo.map((v, c) => hi[c] - v) }; };
  if (s.turn) { const a = (s.turn * Math.PI) / 180, c = Math.cos(a), q = Math.sin(a); for (const p of parts) for (const A of [p.pos, p.nrm]) for (let i = 0; i < A.length; i += 3) { const x = A[i], z = A[i + 2]; A[i] = x * c + z * q; A[i + 2] = -x * q + z * c; } }
  let b = box();
  const k = s.H ? s.H / b.s[1] : s.L ? s.L / Math.max(b.s[0], b.s[2]) : s.K;
  const mx = s.keep ? 0 : (b.lo[0] + b.hi[0]) / 2, mz = s.keep ? 0 : (b.lo[2] + b.hi[2]) / 2, my = s.hub ? (b.lo[1] + b.hi[1]) / 2 : b.lo[1];
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) { p.pos[i] = (p.pos[i] - mx) * k; p.pos[i + 1] = (p.pos[i + 1] - my) * k + (s.up ?? 0); p.pos[i + 2] = (p.pos[i + 2] - mz) * k; }
  b = box();
  const o = { position: [], normal: [], uv: [], uv1: [], color: [], mat: [], index: [] };
  for (const p of parts) {
    const m = g.mats[p.mat] ?? {}, pbr = m.pbrMetallicRoughness ?? {}, tx = await layerOf(g, m), n = m.name ?? '';
    const f = pbr.baseColorFactor ?? [1, 1, 1, 1], glass = re('glass')?.test(name(p)) || (m.alphaMode === 'BLEND' && !pbr.baseColorTexture && f[3] < 0.7);
    let tint = f.slice(0, 3).map((v) => srgb(Math.max(0, Math.min(1, v)))), rough = tx.hasRough ? 1 : (pbr.roughnessFactor ?? 0.8), metal = tx.mr ? null : (pbr.metallicFactor ?? (pbr.metallicRoughnessTexture ? 1 : 0.0));
    if (s.tint) for (const [q, c] of Object.entries(s.tint)) if (new RegExp(q, 'i').test(n)) tint = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    let flags = tx.holes && m.alphaMode && m.alphaMode !== 'OPAQUE' ? 64 : 0, layer = tx.layer;
    if (s.leafy) flags |= 64 | 8;
    if (re('glow')?.test(name(p))) flags |= 4;
    if (re('paint')?.test(name(p))) flags |= 1;
    if (glass) { layer = 0; tint = [26, 34, 38]; rough = 0.08; metal = 0.2; }
    const used = new Map(), base = o.position.length / 3;
    for (const v of p.idx) if (!used.has(v)) {
      used.set(v, used.size);
      o.position.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]);
      o.normal.push(p.nrm[v * 3], p.nrm[v * 3 + 1], p.nrm[v * 3 + 2]);
      const u = p.uv[v * 2], w = p.uv[v * 2 + 1];
      o.uv.push(layer ? u : 0.5, layer ? -w : 0.5);
      let mt = metal ?? 0;
      if (tx.mr && !glass) { const px = ((Math.floor(u * SIZE) % SIZE) + SIZE) % SIZE, py = ((Math.floor(w * SIZE) % SIZE) + SIZE) % SIZE; mt = (tx.mr[(py * SIZE + px) * 4 + 2] / 255) * (pbr.metallicFactor ?? 1); }
      o.color.push(...tint, Math.round(Math.max(0.05, Math.min(1, rough)) * 255));
      o.mat.push(layer, Math.round(Math.max(0, Math.min(1, mt)) * 255), flags, 0);
    }
    for (const v of p.idx) o.index.push(base + used.get(v));
  }
  o.uv1 = new Array((o.position.length / 3) * 2).fill(0);
  const tris = o.index.length / 3, full = tris > (s.tris ?? 9000) ? lod(o, s.tris ?? 9000) : o;
  const solid = new Float32Array(full.index.length * 3);
  full.index.forEach((v, i) => { for (let c = 0; c < 3; c++) solid[i * 3 + c] = full.position[v * 3 + c]; });
  full.uv1 = [];
  if (s.leafy || Math.max(...b.s) > 20) for (let i = 0; i < full.position.length / 3; i++) full.uv1.push(60000, 0);
  else for (const v of occlusion(solid, Float32Array.from(full.position), full.normal, s.hub ? -1e3 : 0)) full.uv1.push(Math.round(v * 65535), 0);
  const far = tris > 500 ? lod(full, s.far ?? Math.max(220, Math.min(900, Math.round(tris * 0.12)))) : null;
  const col = s.solid === false ? {} : { colliders: s.boxes ?? [[0, 0, +(b.s[0] * 0.92).toFixed(2), +(b.s[2] * 0.92).toFixed(2), 0, +b.s[1].toFixed(2)]] };
  made.push({ name: type, o: full, ...col, ...(s.two || s.leafy ? { two: 1 } : {}), ...(s.breakable ? { breakable: 1 } : {}) });
  if (far) made.push({ name: type + '_lod', o: far });
  console.log(type.padEnd(13), `${tris} -> ${full.index.length / 3} / ${far ? far.index.length / 3 : '-'}`, b.s.map((v) => v.toFixed(2)).join(' x '));
}
writeKit(path.join(KITS, only ? 'sets_test.swk' : 'sets.swk'), layers, made);
writeLayers(TEX, 'settex.json', SIZE, layers);
