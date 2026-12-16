#!/usr/bin/env node
// Realistic cars: CC-BY models (kiln/saltwater/cars.sources.json says which, by whom) -> the game's own car format.
//   - each model is turned nose +z, scaled to its real length, its wheels taken off and put on their axles
//   - parts are sorted by name: body paint (recoloured in the game), glass, head/brake/turn lamps, light bar, the rest;
//     what nobody sees with the bonnet and doors shut (engine, inner panels, suspension) is left out
//   - every texture set used goes into one array for all the cars (kits/cartex/*.webp + cartex.json); models share many
//   - ambient occlusion is worked out per vertex (uv1.x), a far version made with meshoptimizer
// The whole cars kit is rebuilt: public/saltwater/kits/cars.swk. Then run: node tools/saltwater/pack.mjs cars cartex lite
// Usage: node tools/saltwater/cars_from_glb.mjs <folder of GLBs> [--only a,b] [--list]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, KITS, sharp, readGlb, shelf, srgb, occlusion, lod, writeKit, writeLayers } from './glb_lib.mjs';

const SRC = JSON.parse(fs.readFileSync(path.join(ROOT, 'kiln/saltwater/cars.sources.json'), 'utf8'));
const dir = process.argv[2];
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const list = process.argv.includes('--list');
const TEX = path.join(KITS, 'cartex');
const { layers, layerOf, texAt, SIZE } = shelf(TEX, 512);

// ------------------------------------------------------------------ wheels that are part of the body mesh
/** pieces of the mesh that are round, upright and standing on the ground become parts called wheel */
function splitWheels(g) {
  const extra = [];
  for (const p of g.parts) {
    if (p.idx.length < 900) continue;
    const id = new Map(), weld = new Int32Array(p.pos.length / 3);
    for (let v = 0; v < weld.length; v++) { const k = `${Math.round(p.pos[v * 3] * 2000)},${Math.round(p.pos[v * 3 + 1] * 2000)},${Math.round(p.pos[v * 3 + 2] * 2000)}`; if (!id.has(k)) id.set(k, id.size); weld[v] = id.get(k); }
    const up = Int32Array.from({ length: id.size }, (_, i) => i), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
    for (let t = 0; t < p.idx.length; t += 3) { const a = find(weld[p.idx[t]]), b = find(weld[p.idx[t + 1]]), c = find(weld[p.idx[t + 2]]); up[b] = a; up[find(c)] = a; }
    const by = new Map();
    for (let t = 0; t < p.idx.length; t += 3) { const k = find(weld[p.idx[t]]); let e = by.get(k); if (!e) by.set(k, (e = { t: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] })); e.t.push(t); for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) { const v = p.pos[p.idx[t + q] * 3 + c]; e.lo[c] = Math.min(e.lo[c], v); e.hi[c] = Math.max(e.hi[c], v); } }
    const tyres = [...by.values()].filter((e) => { const h = e.hi[1] - e.lo[1], d = e.hi[2] - e.lo[2]; return h > 0.5 && h < 1.3 && Math.abs(h - d) < h * 0.06 && e.lo[1] < 0.1 && e.hi[0] - e.lo[0] < 1; });
    if (process.env.DEBUG) console.log([...by.values()].filter((e) => e.hi[1] - e.lo[1] > 0.4 && e.hi[1] - e.lo[1] < 1.6 && e.lo[1] < 0.5).map((e) => [e.t.length, ...e.lo.map((v) => v.toFixed(2)), '|', ...e.hi.map((v) => v.toFixed(2))].join(' ')).join('\n'));
    if (!tyres.length) continue;
    // the two axles furthest apart turn; a third stays with the body
    const zs = tyres.map((e) => (e.lo[2] + e.hi[2]) / 2), far = [Math.min(...zs), Math.max(...zs)];
    const on = tyres.filter((e, i) => far.some((z) => Math.abs(z - zs[i]) < 0.15));
    const inside = (e) => on.some((w) => [0, 1, 2].every((c) => e.lo[c] > w.lo[c] - 0.06 && e.hi[c] < w.hi[c] + 0.06));
    const wt = [], rest = [];
    for (const e of by.values()) for (const t of e.t) (inside(e) ? wt : rest).push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
    p.idx = Uint32Array.from(rest);
    extra.push({ ...p, node: 'wheel', idx: Uint32Array.from(wt) });
  }
  g.parts.push(...extra);
}

// ------------------------------------------------------------------ one car
const DROP = /engine|hood_?inner|bonnet_?inner|inner_?hood|trunk.*inner|suspension|spare_?wheel_hidden|shadow|ground|floor_plane|backdrop/i;
const WHEEL = /wheel|(^|[^a-z])(tires?|tyres?|rims?)([^a-z]|$)|rimstock|rimsport|brake_?dis[ck]/i, NOTWHEEL = /steering|glass_?rim|rim_?(glass|trim)|wheel_?(arch|well|house|cover)|caliper|fender|spare|RIMSTOCK_(?=nothing)/i;
function classify(p, m, spec) {
  const n = p.node + ' ' + (m?.name ?? ''), node = p.node;
  const hit = (k) => spec[k] && new RegExp(spec[k], 'i').test(n);
  if (hit('drop') || (DROP.test(node) && !hit('keep'))) return null;
  if (hit('paint')) return 'paint';
  if (hit('trim')) return 'trim';
  if (hit('glass')) return 'glass';
  if (hit('siren')) return 'siren';
  const glassy = /glass/i.test(m?.name ?? '') && !/light|lamp/i.test(m?.name ?? '') || (m?.alphaMode === 'BLEND' && /glass|window|windshield/i.test(n));
  if (/light_?bar.*glass|lightbar_glass|beacon|siren/i.test(node)) return 'siren';
  if (/reverse?/i.test(node) && /glass|light/i.test(n)) return 'reverse';
  if (/turn|indicator|blinker/i.test(node)) return 'turn';
  if (/stop_?light|brake_?light|tail_?light.*glass|taillight_glass|rear_?light.*glass|light_glass_R/i.test(node)) return 'tail';
  if (/head_?light.*glass|light_glass_F/i.test(node)) return 'headglass';
  if (/head_?light|headlamp/i.test(node)) return 'head';
  if ((glassy || /glass/i.test(m?.name ?? '') && m?.alphaMode === 'BLEND') && !/light|lamp|mirror/i.test(node)) return 'glass';
  if (/body_?colou?r|carpaint|car_paint|(^|_)body(_\d+)?$/i.test(m?.name ?? '')) return 'paint';
  if (/light|optics|lamp/i.test(m?.name ?? '')) return 'lamp';
  return 'trim';
}

const FLAGS = { paint: 1 | 16, trim: 0, head: 4, tail: 4 | 16, turn: 4 | 16, reverse: 4 | 16, siren: 4 | 16, headglass: 16 };
const GROUP = { head: 1, tail: 2, turn: 3, reverse: 5 };

async function build(type, spec) {
  const g = readGlb(path.join(dir, spec.uid + '.glb'));
  if (spec.pick) {
    // one vehicle out of a pack: its body, and the wheels standing near it
    const re = new RegExp(spec.pick, 'i'), body = g.parts.filter((p) => re.test(p.name)), w = body[0].w;
    const mid = (p) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p.pos[i]); hi[i % 3] = Math.max(hi[i % 3], p.pos[i]); } return lo.map((v, k) => (v + hi[k]) / 2); };
    const c = mid(body[0]), k = Math.hypot(w[4], w[5], w[6]);
    g.parts = [...body, ...g.parts.filter((p) => !body.includes(p) && WHEEL.test(p.node) && Math.hypot(mid(p)[0] - c[0], mid(p)[2] - c[2]) < 2400 * k)];
    const a = Math.atan2(w[4], w[6]);
    for (const p of g.parts) for (const q of [p.pos, p.nrm]) for (let i = 0; i < q.length; i += 3) { const x = q[i], z = q[i + 2]; q[i] = x * Math.cos(a) - z * Math.sin(a); q[i + 2] = x * Math.sin(a) + z * Math.cos(a); }
  }
  // ---- upright, nose +z, to scale, on the ground, in the middle
  const box = (ps) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of ps) for (let i = 0; i < p.pos.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], p.pos[i]); hi[k] = Math.max(hi[k], p.pos[i]); } return { lo, hi, c: lo.map((v, k) => (v + hi[k]) / 2), s: lo.map((v, k) => hi[k] - v) }; };
  const all = g.parts.filter((p) => !/shadow|ground|floor_plane|backdrop/i.test(p.node));
  let b = box(all);
  const turn = (deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); for (const p of g.parts) for (const q of [p.pos, p.nrm]) for (let i = 0; i < q.length; i += 3) { const x = q[i], z = q[i + 2]; q[i] = x * c + z * s; q[i + 2] = -x * s + z * c; } };
  if (spec.turn) turn(spec.turn);
  b = box(all);
  if (b.s[0] > b.s[2] * 1.15) turn(90);
  b = box(all);
  const mid = (re) => { const q = g.parts.filter((p) => re.test(p.node)); return q.length ? box(q).c : null; };
  const front = mid(/head_?light|bumper_?f|hood|grill|windshield|wiend/i), rear = mid(/stop_?light|tail_?light|bumper_?r|trunk|exhaust/i);
  if (spec.flip ?? (spec.pick ? true : front && rear ? front[2] < rear[2] : false)) turn(180);
  b = box(all);
  const k = spec.L / b.s[2];
  for (const p of g.parts) for (let i = 0; i < p.pos.length; i += 3) { p.pos[i] = (p.pos[i] - b.c[0]) * k; p.pos[i + 1] = (p.pos[i + 1] - b.lo[1]) * k; p.pos[i + 2] = (p.pos[i + 2] - b.c[2]) * k; }
  b = box(all);
  if (spec.stretch) {
    const { z, by } = spec.stretch;
    for (const p of g.parts) for (let i = 0; i < p.pos.length; i += 3) p.pos[i + 2] += p.pos[i + 2] > z ? by / 2 : -by / 2;
    b = box(all);
  }
  if (spec.round) splitWheels(g);
  // ---- the wheels: whichever parts are round, low and at the corners
  const isWheel = (p) => { const n = p.node + ' ' + (g.mats[p.mat]?.name ?? ''); return spec.wheel ? new RegExp(spec.wheel, 'i').test(n) : WHEEL.test(n) && !NOTWHEEL.test(n); };
  // (a part can hold more than one wheel: split by corner)
  const wheelParts = [];
  for (const p of g.parts.filter(isWheel)) {
    const by = [[], [], [], []];
    for (let t = 0; t < p.idx.length; t += 3) {
      const x = (p.pos[p.idx[t] * 3] + p.pos[p.idx[t + 1] * 3] + p.pos[p.idx[t + 2] * 3]) / 3, z = (p.pos[p.idx[t] * 3 + 2] + p.pos[p.idx[t + 1] * 3 + 2] + p.pos[p.idx[t + 2] * 3 + 2]) / 3;
      by[(x > 0 ? 1 : 0) + (z > 0 ? 0 : 2)].push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
    }
    by.forEach((idx, q) => idx.length && wheelParts.push({ ...p, idx: Uint32Array.from(idx), q }));
  }
  const wb = [0, 1, 2, 3].map((q) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of wheelParts) if (p.q === q) for (const v of p.idx) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p.pos[v * 3 + c]); hi[c] = Math.max(hi[c], p.pos[v * 3 + c]); } return { lo, hi, c: lo.map((v, c) => (v + hi[c]) / 2) }; });
  if (wb.some((w) => !isFinite(w.c[0]))) throw new Error(`${type}: wheels not found (${wheelParts.length} parts)`);
  let wr = (wb[1].hi[1] - wb[1].lo[1]) / 2;
  const low = Math.min(...wb.map((w) => w.lo[1]));
  const fz = (wb[0].c[2] + wb[1].c[2]) / 2, rz = (wb[2].c[2] + wb[3].c[2]) / 2, shift = -(fz + rz) / 2;
  for (const p of g.parts) for (let i = 0; i < p.pos.length; i += 3) { p.pos[i + 1] -= low; p.pos[i + 2] += shift; }
  const half = (fz - rz) / 2, tf = (wb[1].c[0] - wb[0].c[0]) / 2, tr = (wb[3].c[0] - wb[2].c[0]) / 2;
  const L = b.s[2], W = Math.min(b.s[0], (Math.max(tf, tr) + (wb[1].hi[0] - wb[1].lo[0]) / 2) * 2 + 0.12);
  // ---- sort the rest
  const groups = { body: [], glass: [] };
  const wheelSet = new Set(g.parts.filter(isWheel));
  const rep = {};
  for (const p of g.parts) {
    if (wheelSet.has(p)) continue;
    const m = g.mats[p.mat], c = classify(p, m, spec);
    rep[c] = (rep[c] ?? 0) + p.idx.length / 3;
    if (list) console.log('  ', (c ?? 'DROP').padEnd(9), String(p.idx.length / 3).padStart(5), p.node.slice(0, 40), '|', m?.name);
    if (!c) continue;
    if (c === 'lamp') {
      // lamps with nothing in their names: the front ones are headlights, the back ones tail lights
      const fr = [], bk = [];
      for (let t = 0; t < p.idx.length; t += 3) (p.pos[p.idx[t] * 3 + 2] > 0 ? fr : bk).push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
      if (fr.length) groups.body.push({ ...p, idx: Uint32Array.from(fr), kind: 'head' });
      if (bk.length) groups.body.push({ ...p, idx: Uint32Array.from(bk), kind: 'tail' });
      continue;
    }
    groups[c === 'glass' ? 'glass' : 'body'].push({ ...p, kind: c });
  }
  // a lens over a lamp would only hide it; a lens with nothing behind it is the lamp
  if (groups.body.some((p) => p.kind === 'head')) groups.body = groups.body.filter((p) => p.kind !== 'headglass');
  else for (const p of groups.body) if (p.kind === 'headglass') p.kind = 'head';
  if (list) { console.log(type, rep, 'wheels', wheelParts.length, 'wr', wr.toFixed(3), 'size', b.s.map((v) => v.toFixed(2)).join(' x ')); return []; }
  {
    const z = (k) => { let a = 0, n = 0; for (const p of groups.body) if (k.includes(p.kind)) for (const v of p.idx) { a += p.pos[v * 3 + 2]; n++; } return n ? a / n : null; };
    const h = z(['head']), t = z(['tail', 'reverse']);
    if ((h !== null && h < 0) || (t !== null && t > 0)) console.log('  NOSE?', type, 'lamps at', h, 'tail at', t);
  }
  // the car's steering wheel says where the driver sits
  const st = g.parts.filter((p) => /steering_?wheel/i.test(p.node));
  const sw = st.length ? box(st).c : null;
  const H = b.s[1] - low;
  const seat = spec.seat ?? (sw ? [Math.abs(sw[0]), -(sw[2] + shift - 0.46), Math.max(0.05, sw[1] - low - 0.36)] : [0.37, 0.1, H * 0.3]);
  // ---- to the game's vertex layout
  const solid = []; // every triangle, for the occlusion
  for (const p of [...groups.body, ...wheelParts]) for (const v of p.idx) solid.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]);
  const bake = async (ps, o) => {
    const out = { position: [], normal: [], uv: [], uv1: [], color: [], mat: [], index: [] };
    for (const p of ps) {
      const m = g.mats[p.mat] ?? {}, pbr = m.pbrMetallicRoughness ?? {}, tx = p.kind === 'glass' ? { layer: 0 } : await layerOf(g, m, p.kind === 'paint' && !spec.livery);
      const f = pbr.baseColorFactor ?? [1, 1, 1, 1];
      let tint = f.slice(0, 3).map((v) => srgb(Math.max(0, Math.min(1, v))));
      let flags = (FLAGS[p.kind] ?? 0) | (tx.holes && m.alphaMode && m.alphaMode !== 'OPAQUE' ? 64 : 0), group = GROUP[p.kind] ?? 0, layer = tx.layer;
      let rough = (pbr.roughnessFactor ?? 1), metal = pbr.metallicFactor ?? 1;
      if (tx.hasRough) rough = 1;
      if (p.kind === 'paint') {
        // a painted-on livery keeps its own colours; plain paint takes whatever the game gives it
        if (spec.livery) flags = 16 | 128 | (flags & 64);
        tint = spec.livery ? tint : [255, 255, 255];
        rough = 0.35;
        metal = 0.1;
      } else if (p.kind === 'tail') { tint = layer ? tint : [190, 12, 10]; metal = 0; rough = 0.15; }
      else if (p.kind === 'turn') { tint = layer ? tint : [235, 120, 12]; metal = 0; rough = 0.15; }
      else if (p.kind === 'reverse' || p.kind === 'headglass') { metal = 0; rough = 0.1; if (p.kind === 'headglass' && !layer) tint = [205, 210, 214]; }
      else if (p.kind === 'head') { tint = [255, 250, 238]; }
      if (pbr.metallicFactor === undefined && !tx.hasRough && p.kind === 'trim') metal = /chrome/i.test(m.name ?? '') ? 1 : 0.1;
      if (/chrome/i.test(m.name ?? '') && !layer) { tint = [225, 228, 232]; rough = 0.12; metal = 1; flags |= 16; }
      const used = new Map(), base = out.position.length / 3;
      const order = [];
      for (const v of p.idx) if (!used.has(v)) { used.set(v, order.length); order.push(v); }
      for (const v of order) {
        const x = p.pos[v * 3] - o[0], y = p.pos[v * 3 + 1] - o[1], z = p.pos[v * 3 + 2] - o[2];
        out.position.push(x, y, z);
        out.normal.push(p.nrm[v * 3], p.nrm[v * 3 + 1], p.nrm[v * 3 + 2]);
        const u = p.uv[v * 2], w = p.uv[v * 2 + 1];
        out.uv.push(layer ? u : 0.5, layer ? -w : 0.5);
        let mt = metal;
        if (tx.mr) { const px = ((Math.floor(u * SIZE) % SIZE) + SIZE) % SIZE, py = ((Math.floor(w * SIZE) % SIZE) + SIZE) % SIZE; mt = tx.mr[(py * SIZE + px) * 4 + 2] / 255; }
        let gr = group;
        if (p.kind === 'siren') gr = p.pos[v * 3] > 0 ? 6 : 7;
        const tc = p.kind === 'siren' && !layer ? (gr === 6 ? [255, 30, 24] : [30, 80, 255]) : tint;
        out.color.push(...tc, Math.round(Math.min(1, rough) * 255));
        out.mat.push(layer, Math.round(Math.max(0, Math.min(1, mt)) * 255), flags, gr);
      }
      for (const v of p.idx) out.index.push(base + used.get(v));
    }
    return out;
  };
  const ao = (o, at) => {
    const P = Float32Array.from(o.position, (v, i) => v + at[i % 3]);
    const a = occlusion(Float32Array.from(solid), P, o.normal, 0);
    o.uv1 = [];
    for (const v of a) o.uv1.push(Math.round(v * 65535), 0);
  };
  if (spec.big) {
    // a monster: the body up on its springs, the wheels blown up where they stand
    for (const p of [...groups.body, ...groups.glass]) { if (p.up) continue; p.pos = p.pos.slice(); }
    const done = new Set();
    for (const p of [...groups.body, ...groups.glass]) { if (done.has(p.pos)) continue; done.add(p.pos); for (let i = 1; i < p.pos.length; i += 3) p.pos[i] += spec.big.lift; }
  }
  const body = await bake(groups.body, [0, 0, 0]);
  ao(body, [0, 0, 0]);
  const glass = await bake(groups.glass, [0, 0, 0]);
  glass.uv1 = new Array((glass.position.length / 3) * 2).fill(65535);
  for (let i = 0; i < glass.mat.length; i += 4) glass.mat[i + 2] = 2;
  const w1 = wb[1], wc = [w1.c[0], w1.c[1] - low, w1.c[2] + shift];
  const wheel = await bake(wheelParts.filter((p) => p.q === 1).map((p) => ({ ...p, kind: 'trim' })), wc);
  wheel.uv1 = new Array((wheel.position.length / 3) * 2).fill(60000);
  // the bright metal inside the tyre is the rim (group 10): what the garage paints
  {
    const R = wr;
    for (let i = 0; i < wheel.mat.length / 4; i++) {
      const rad = Math.hypot(wheel.position[i * 3 + 1], wheel.position[i * 3 + 2]), t = texAt.get(wheel.mat[i * 4]);
      let l = 0.6;
      if (t) { const px = ((Math.floor(wheel.uv[i * 2] * SIZE) % SIZE) + SIZE) % SIZE, py = ((Math.floor(-wheel.uv[i * 2 + 1] * SIZE) % SIZE) + SIZE) % SIZE, q = (py * SIZE + px) * 4; l = (t[q] + t[q + 1] + t[q + 2]) / 765; }
      if (rad < R * 0.74 && l > 0.22) wheel.mat[i * 4 + 3] = 10;
    }
  }
  if (spec.big) {
    for (let i = 0; i < wheel.position.length; i++) wheel.position[i] *= i % 3 ? spec.big.k : spec.big.k * 0.95;
    wr *= spec.big.k;
  }
  const out = spec.big ? 0.22 : 0;
  const car = { wheels: [[-tf - out, -half], [tf + out, -half], [-tr - out, half], [tr + out, half]].map((q) => q.map((v) => +v.toFixed(3))), wr: +wr.toFixed(3), L: +L.toFixed(3), W: +W.toFixed(3), H: +(H + (spec.big?.lift ?? 0)).toFixed(3), wb: +(half * 2).toFixed(3), seat: seat.map((v) => +v.toFixed(3)) };
  const objs = [{ name: type, o: body, car }, { name: type + '_glass', o: glass }, { name: type + '_wheel', o: wheel }];
  objs.push({ name: type + '_lod', o: lod(body, spec.lod ?? 3600), car }, { name: type + '_lod_glass', o: lod(glass, 260) }, { name: type + '_wheel_lod', o: lod(wheel, 190) });
  console.log(type.padEnd(11), spec.name.padEnd(22), objs.map((q) => q.o.index.length / 3).join(' '), JSON.stringify(car.wheels[1]), 'wr', car.wr, 'H', car.H, 'W', car.W, 'seat', car.seat.join(','));
  return objs;
}
// ------------------------------------------------------------------ the kit
const made = [], raw = [];
for (const [type, spec] of Object.entries(SRC.cars)) {
  if (only && !only.includes(type)) continue;
  try { made.push(...(await build(type, spec))); } catch (e) { console.log('FAIL', type, e.message); }
}
// ---- the two of ours that are kept (modelled in Kiln: no real car looks like them), their one scan added to the array
if (!list && !only) {
  const b = fs.readFileSync(path.join(ROOT, 'kiln/saltwater/cars_kept.swk')), hl = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + hl)), d = b.subarray(8 + hl);
  const leather = layers.length, src = h.layers.indexOf('fabric_leather_02');
  layers.push({ key: 'leather', name: 'leather' });
  for (const s of ['c', 'n']) await sharp(path.join(ROOT, 'public/saltwater/tex', `fabric_leather_02_${s}.webp`)).resize(SIZE, SIZE).webp({ quality: 90 }).toFile(path.join(TEX, `t${String(leather).padStart(2, '0')}_${s}.webp`));
  const arr = (o, k, T) => new T(d.buffer.slice(d.byteOffset + o.blocks[k][0], d.byteOffset + o.blocks[k][0] + o.blocks[k][1]));
  const solids = {};
  for (const o of h.objects) {
    const a = { position: arr(o, 'position', Float32Array), normal: arr(o, 'normal', Int8Array), uv: arr(o, 'uv', Float32Array), uv1: arr(o, 'uv1', Uint16Array), color: arr(o, 'color', Uint8Array), mat: arr(o, 'mat', Uint8Array), index: arr(o, 'index', Uint32Array) }, n = a.position.length / 3;
    for (let i = 0; i < n; i++) if (a.mat[i * 4] === src) a.mat[i * 4] = leather;
    if (/_wheel/.test(o.name)) for (let i = 0; i < n; i++) if ([204, 255, 153].includes(a.mat[i * 4 + 1])) a.mat[i * 4 + 3] = 10;
    if (o.car) {
      const type = o.name.replace('_lod', '');
      if (type === o.name) solids[type] = Float32Array.from(Array.from(a.index).flatMap((v) => [a.position[v * 3], a.position[v * 3 + 1], a.position[v * 3 + 2]]));
      const N = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) N[i * 3 + c] = a.normal[i * 4 + c] / 127;
      const ao = occlusion(solids[type], a.position, N, 0);
      for (let i = 0; i < n; i++) { a.uv1[i * 2] = Math.round(ao[i] * 65535); a.uv1[i * 2 + 1] = 0; }
    } else a.uv1.fill(62000);
    const { blocks, ...meta } = o;
    raw.push({ meta: { ...meta, ao: null }, a });
  }
}
if (!list) {
  writeKit(path.join(KITS, only ? 'cars_test.swk' : 'cars.swk'), layers, made, raw);
  writeLayers(TEX, 'cartex.json', SIZE, layers);
}
