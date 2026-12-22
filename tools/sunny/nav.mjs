// What is worked out beforehand for every map, for the game to read: where bots can walk, and how much light reaches each corner of the walls.
// node tools/sunny/nav.mjs   (after any change to the maps or the pieces; the maps are done side by side)
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { ground } from '../../src/sunny/match.ts';
import { MAP_IDS, WRONG, skin, triangles } from '../../src/sunny/maps.ts';
import { Solid } from '../../src/sunny/solid.ts';
const one = process.argv[2]; if (WRONG.length) { console.log(`these do not fit where they are:\n${WRONG.join('\n')}`); process.exit(1); }
if (!one) {
  const L = [...MAP_IDS], ok = []; await Promise.all(Array.from({ length: 4 }, async () => { for (let id; (id = L.shift()); ) ok.push(await new Promise((r) => spawn(process.execPath, [process.argv[1], id], { stdio: 'inherit' }).on('exit', (c) => r(c === 0)))); }));
  if (ok.includes(false)) process.exit(1);
let kb = 0; for (const id of MAP_IDS) kb += fs.statSync(`public/sunny/nav_${id}.json`).size / 1024; console.log(Math.round(kb), 'KB of paths'); process.exit(0);
}
const kit = JSON.parse(fs.readFileSync('public/sunny/kit.json')), o = {}, B = fs.readFileSync('public/sunny/kit.bin'), hl = B.readUInt32LE(0), head = JSON.parse(B.subarray(4, 4 + hl)), P = {};
for (const [k, h] of Object.entries(head)) { let at = 4 + hl + h.at; const pos = [], nor = []; for (let i = 0; i < h.nv * 3; i++) pos.push(h.lo[i % 3] + (B.readUInt16LE(at + i * 2) / 65535) * (h.hi[i % 3] - h.lo[i % 3])); at += h.nv * 6 + (h.nv % 2 ? 2 : 0) + h.ni * (h.big ? 4 : 2); for (let i = 0; i < h.nv * 3; i++) nor.push((B[at + i] - 128) / 127); P[k] = { pos, nor }; }
const D = Array.from({ length: 14 }, (_, i) => { const z = (i + 0.5) / 14, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [Math.cos(a) * r, Math.sin(a) * r, z]; }), FAR = 5;
const light = (s, x, y, z, a, b, c) => { const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; let ux = Math.abs(b) < 0.9 ? 0 : 1, uy = Math.abs(b) < 0.9 ? 1 : 0, tx = uy * c, ty = -ux * c, tz = ux * b - uy * a; const q = Math.hypot(tx, ty, tz) || 1; tx /= q; ty /= q; tz /= q; const vx = b * tz - c * ty, vy = c * tx - a * tz, vz = a * ty - b * tx; let h = 0; for (const [p, r, w] of D) { const e = s.ray(x + a * 0.06, y + b * 0.06, z + c * 0.06, tx * p + vx * r + a * w, ty * p + vy * r + b * w, tz * p + vz * r + c * w, FAR); if (e) h += 1 - (e.d / FAR) * 0.9; } return Math.round(255 * (1 - 0.6 * Math.min(1, (h / D.length) * 1.08))); };
for (const id of [one]) {
  const g = ground(id, kit), air = new Solid(triangles(g.map, kit, false)), t = performance.now(), out = []; o[id] = g.nav.pack();
  for (const q of g.map.puts) { const m = P[q.p], c = Math.cos(q.yaw), s = Math.sin(q.yaw), seen = new Map(); for (let i = 0; i < m.pos.length; i += 3) { const [x, y, z] = m.pos.slice(i, i + 3), [a, b, d] = m.nor.slice(i, i + 3), k = [x, y, z].map((v) => Math.round(v * 6)).join() + [a, b, d].map((v) => Math.round(v * 2)).join(); let v = seen.get(k); if (v === undefined) seen.set(k, (v = light(air, q.x + x * c + z * s, q.y + y, q.z - x * s + z * c, a * c + d * s, b, -a * s + d * c))); out.push(v); } }
  // and the walls and floors, corner by corner; two that meet in a place and face one way are worked out once (a little inside the face, so as not to look out from within its neighbour)
  const mid = new Map(); for (const q of skin(g.map)) for (let i = 0; i < q.pos.length; i += 3) { const [x, y, z] = q.pos.subarray(i, i + 3), [a, b, c] = q.nor.subarray(i, i + 3), k = `${Math.round(x * 16)},${Math.round(y * 16)},${Math.round(z * 16)},${Math.round(a * 4)},${Math.round(b * 4)},${Math.round(c * 4)}`; let v = mid.get(k); if (v === undefined) mid.set(k, (v = light(air, x, y, z, a, b, c))); out.push(v); }
  fs.writeFileSync(`public/sunny/light_${id}.bin`, Uint8Array.from(out)); console.log(`${id}: ${g.map.puts.length} pieces, ${g.nav.spots.length} footholds, ${Math.round(out.length / 1024)} KB of light in ${Math.round(performance.now() - t)} ms`);
}
fs.writeFileSync(`public/sunny/nav_${one}.json`, JSON.stringify(o[one]));
