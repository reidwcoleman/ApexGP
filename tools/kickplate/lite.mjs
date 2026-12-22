// Kickplate's models again, for machines like Chromebooks: the same shapes in a fifth to a tenth of the triangles.
//   node tools/kickplate/lite.mjs [arms] [gear] [tannery] [lodge] [folk] [scans]     all of them if none is named
// Reads what Blender packed and writes arms_low, gear_low and props_<id>_low. Run it after any of blend/build.sh. `folk`
// is the people's own bodies (it takes them out of the running game: a dev server on 5194) and writes folk_low.bin.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptSimplifier as S } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
await S.ready;
const DIR = new URL('../../public/kickplate/', import.meta.url).pathname, want = process.argv.slice(2), on = (k) => !want.length || want.includes(k);

/** a packed file as plain arrays, a part at a time */
function read(name) {
  const info = JSON.parse(fs.readFileSync(`${DIR}${name}.json`)), z = zlib.gunzipSync(fs.readFileSync(`${DIR}${name}.binz`)), bin = z.buffer.slice(z.byteOffset, z.byteOffset + z.length), out = {};
  for (const [k, q] of Object.entries(info)) {
    const p = new Uint16Array(bin, q.p, q.n * 4), pos = new Float32Array(q.n * 3);
    for (let i = 0; i < q.n; i++) for (let r = 0; r < 3; r++) pos[i * 3 + r] = q.lo[r] + (p[i * 4 + r] / 65535) * (q.hi[r] - q.lo[r]);
    out[k] = { pos, nor: new Int8Array(bin, q.nor, q.n * 4), col: new Uint8Array(bin, q.c, q.n * 4), rm: new Uint8Array(bin, q.r, q.n * 4), idx: new Uint32Array(q.wide ? new Uint32Array(bin, q.idx, q.i) : new Uint16Array(bin, q.idx, q.i)), g: q.g, at: q.at };
  }
  return out;
}
/** fewer triangles: no point further than `err` metres from where the surface was, and no fewer than `min` of what there were */
function fewer(m, idx, err, min, w = 0.12) {
  const n = m.pos.length / 3, at = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) { at[i * 6 + r] = m.nor[i * 4 + r] / 127; at[i * 6 + 3 + r] = m.col[i * 4 + r] / 255; }
  const scale = S.getScale(m.pos, 3), target = Math.max(12, Math.floor((idx.length * min) / 3) * 3);
  return idx.length < 40 ? idx : S.simplifyWithAttributes(idx, m.pos, 3, at, 6, [w, w, w, w, w, w], null, target, err / scale, ['Permissive', 'Prune'])[0];
}
/** leaves are loose cards: some of them go, and the rest grow to fill the gaps */
function thin(m, idx, keep) {
  const to = new Map(), find = (a) => { while (to.has(a)) a = to.get(a); return a; }, at = new Map();
  const key = (i) => `${m.pos[i * 3].toFixed(4)},${m.pos[i * 3 + 1].toFixed(4)},${m.pos[i * 3 + 2].toFixed(4)}`;
  const id = (i) => { const k = key(i); if (!at.has(k)) at.set(k, i); return find(at.get(k)); };
  for (let t = 0; t < idx.length; t += 3) { const a = id(idx[t]); for (const j of [1, 2]) { const b = id(idx[t + j]), r = find(a); if (b !== r) to.set(b, r); } }
  const cards = new Map();
  for (let t = 0; t < idx.length; t += 3) { const r = id(idx[t]); if (!cards.has(r)) cards.set(r, []); cards.get(r).push(idx[t], idx[t + 1], idx[t + 2]); }
  const out = [], grow = Math.min(1.3, 1 / Math.sqrt(keep));
  let k = 0;
  for (const c of cards.values()) {
    if ((k = (k + 0.6180339887) % 1) > keep) continue;
    const vs = [...new Set(c)], mid = [0, 1, 2].map((r) => vs.reduce((s, v) => s + m.pos[v * 3 + r], 0) / vs.length);
    for (const v of vs) for (let r = 0; r < 3; r++) m.pos[v * 3 + r] = mid[r] + (m.pos[v * 3 + r] - mid[r]) * grow;
    out.push(...c);
  }
  return new Uint32Array(out);
}
/** write parts: { name: { m, groups: [[key, idx], ...] } } */
function write(name, parts) {
  const out = [], info = {}; let at = 0, tris = 0;
  const put = (a) => { const pad = (4 - (at % 4)) % 4; out.push(Buffer.alloc(pad), Buffer.from(a.buffer, a.byteOffset, a.byteLength)); const o = at + pad; at = o + a.byteLength; return o; };
  for (const [k, { m, groups }] of Object.entries(parts)) {
    // only the corners still in use, in the order they are drawn in
    const now = new Map(), idx = [], g = [];
    for (const [key, ix] of groups) { g.push([key, idx.length, ix.length]); for (const i of ix) { if (!now.has(i)) now.set(i, now.size); idx.push(now.get(i)); } }
    const n = now.size, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], p = new Uint16Array(n * 4), nor = new Int8Array(n * 4), c = new Uint8Array(n * 4), rm = new Uint8Array(n * 4);
    for (const i of now.keys()) for (let r = 0; r < 3; r++) { lo[r] = Math.min(lo[r], m.pos[i * 3 + r]); hi[r] = Math.max(hi[r], m.pos[i * 3 + r]); }
    for (const [i, j] of now) for (let r = 0; r < 4; r++) { if (r < 3) p[j * 4 + r] = Math.round(((m.pos[i * 3 + r] - lo[r]) / Math.max(1e-9, hi[r] - lo[r])) * 65535); nor[j * 4 + r] = m.nor[i * 4 + r]; c[j * 4 + r] = m.col[i * 4 + r]; rm[j * 4 + r] = m.rm[i * 4 + r]; }
    const wide = n > 65535;
    info[k] = { n, i: idx.length, wide, lo: lo.map((v) => +v.toFixed(5)), hi: hi.map((v) => +v.toFixed(5)), p: put(p), nor: put(nor), c: put(c), r: put(rm), idx: put(wide ? new Uint32Array(idx) : new Uint16Array(idx)), ...(m.g ? { g } : {}), ...(m.at ? { at: m.at } : {}) };
    tris += (idx.length / 3) * (m.at?.length ?? 1);
    console.log(`  ${k.padEnd(16)} ${String(m.idx.length / 3).padStart(6)} -> ${idx.length / 3}${m.at ? ` x${m.at.length}` : ''}`);
  }
  const z = zlib.gzipSync(Buffer.concat(out), { level: 9 });
  fs.writeFileSync(`${DIR}${name}.binz`, z);
  fs.writeFileSync(`${DIR}${name}.json`, JSON.stringify(info));
  console.log(`${name}: ${Math.round(tris)} triangles as drawn, ${Math.round(z.length / 1024)} KB`);
}
const join = (list) => { const m = { pos: [], nor: [], col: [], rm: [], idx: [] }; for (const q of list) { const b = m.pos.length / 3; for (const k of ['pos', 'nor', 'col', 'rm']) for (const v of q[k]) m[k].push(v); for (const i of q.idx) m.idx.push(i + b); } return { pos: new Float32Array(m.pos), nor: new Int8Array(m.nor), col: new Uint8Array(m.col), rm: new Uint8Array(m.rm), idx: new Uint32Array(m.idx) }; };

if (on('arms')) {
  const A = read('arms'), L = read('arms_lite'), parts = {}, one = (m, err, min) => ({ m, groups: [['arm', fewer(m, m.idx, err, min)]] });
  for (const [k, m] of Object.entries(A)) {
    // what others wear: seen from two metres or more. What they hold in their own hands: close, so finer
    const worn = { helmet: [0.006, 0.07], vest: [0.007, 0.08], belt: [0.006, 0.1], holster: [0.006, 0.1] }[k];
    parts[k] = worn ? one(m, ...worn) : one(m, k.startsWith('hand') ? 0.0012 : 0.0006, 0.16);
  }
  for (const g of ['carbine', 'smg', 'shotgun', 'dmr', 'pistol']) { const m = join(Object.entries(L).filter(([k]) => k.split('_')[0] === g).map((e) => e[1])); parts[`far_${g}`] = one(m, 0.005, 0.05); }
  write('arms_low', parts);
}
if (on('gear')) { const parts = {}; for (const [k, m] of Object.entries(read('gear'))) parts[k] = { m, groups: [['arm', fewer(m, m.idx, { barb: 0.004, safe: 0.003, cover: 0.003, reader: 0.001, leg: 0.0015 }[k] ?? 0.002, 0.14)]] }; write('gear_low', parts); }
for (const id of ['tannery', 'lodge']) if (on(id)) {
  const parts = {}, OUT = { terrace: 0.07, cars: 0.03, trees: 0.05, grounds: 0.05, street: 0.03, hills: 0.4, lake: 0.2, lodge_out: 0.03 };
  for (const [k, m] of Object.entries(read(`props_${id}_lite`))) {
    m.g ??= [['arm', 0, m.idx.length]];
    const tree = k.startsWith('pine') || k === 'trees', err = OUT[k] ?? (tree ? 0.06 : 0.011);
    parts[k] = { m, groups: m.g.map(([key, at, n]) => { const ix = m.idx.slice(at, at + n); return [key, key === 'leaf' ? thin(m, ix, k.startsWith('pine') ? 0.36 : k === 'trees' ? 0.4 : 0.5) : key === 'far' ? ix : fewer(m, ix, err, 0.05, k in OUT || tree ? 0.03 : 0.08)]; }).filter((g) => g[1].length) };
  }
  write(`props_${id}_low`, parts);
}
if (on('scans')) { // the surfaces' pictures at half the size, for as little to fetch and a quarter to hold
  const { execFileSync } = await import('node:child_process');
  console.log(execFileSync('python3', ['-c', `
import glob, os
from PIL import Image
os.makedirs('${DIR}low', exist_ok=True); n = 0
for f in glob.glob('${DIR}*_c.webp'):
    q = Image.open(f).convert('RGB'); w, h = q.size; o = '${DIR}low/' + os.path.basename(f)[:-7] + '.webp'
    q.resize((max(256, w // 2), max(256, h // 2)), Image.LANCZOS).save(o, quality=80, method=6); n += os.path.getsize(o)
print('scans:', n // 1024, 'KB')`]).toString().trim());
}
if (on('folk')) {
  const { chromium } = await import('playwright-core'), { CHROME, ANGLE } = await import('../chrome.mjs');
  const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage();
  await p.goto('http://localhost:5194/kickplate.html?chromebook=0'); await p.waitForFunction(() => window.__kp, null, { timeout: 200000 });
  const got = await p.evaluate(() => { const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, out = {}; for (const q of __kp.play.spare.values()) { const a = q.p.asset, g = a.geometry, f = (k) => { const t = g.getAttribute(k), v = new Float32Array(t.count * t.itemSize); for (let i = 0; i < t.count; i++) for (let c = 0; c < t.itemSize; c++) v[i * t.itemSize + c] = t.getComponent(i, c); return b64(v); }; out[a.key] ??= { pos: f('position'), nor: f('normal'), uv: f('uv'), idx: b64(new Uint32Array(g.index ? g.index.array : Array.from({ length: g.getAttribute('position').count }, (_, i) => i))) }; } return out; });
  await b.close();
  const F = (s) => { const q = Buffer.from(s, 'base64'); return q.buffer.slice(q.byteOffset, q.byteOffset + q.length); }, info = {}, out = []; let at = 0;
  for (const [k, q] of Object.entries(got)) {
    const pos = new Float32Array(F(q.pos)), nor = new Float32Array(F(q.nor)), uv = new Float32Array(F(q.uv)), idx = new Uint32Array(F(q.idx)), n = pos.length / 3, a = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) { a.set(nor.subarray(i * 3, i * 3 + 3), i * 5); a.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
    // (its face counts for more than the rest of it)
    const [r, e] = S.simplifyWithAttributes(idx, pos, 3, a, 5, [0.15, 0.15, 0.15, 0.6, 0.6], null, 1500 * 3, 0.02, ['Prune']);
    const u = new Uint16Array(r); info[k] = { n, at, i: u.length }; out.push(Buffer.from(u.buffer)); at += u.byteLength;
    console.log(`  ${k}: ${idx.length / 3} -> ${r.length / 3} (${(e * S.getScale(pos, 3) * 1000).toFixed(0)} mm), ${n} corners`);
  }
  fs.writeFileSync(`${DIR}folk_low.bin`, Buffer.concat(out)); fs.writeFileSync(`${DIR}folk_low.json`, JSON.stringify(info));
}
