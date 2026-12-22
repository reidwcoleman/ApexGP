// A building for Blender: node tools/kickplate/blend/plan.mjs tannery|lodge DIR
// writes DIR/plan.json (what stands where, which way it faces, the ways, the lamps, the sun) and DIR/shell.bin/.json: the
// walls, floors and woodwork just as the game draws them, each corner with its place in the baked light
import fs from 'node:fs';
import * as THREE from 'three';
import { build, roomAt } from '../../../src/kickplate/building.ts';
import { Shell } from '../../../src/kickplate/shell.ts';
const [id, dir] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const b = build(id);
const boxes = b.boxes.map((q) => {
  const c = [0, 1, 2].map((k) => (q.min[k] + q.max[k]) / 2), r = roomAt(b.rooms, c[0], q.min[1] + 0.3, c[2]), w = q.max[0] - q.min[0], d = q.max[2] - q.min[2];
  let face = w >= d ? 0 : 1;
  if (r) { const s = [q.min[2] - r.z0, q.min[0] - r.x0, r.z1 - q.max[2], r.x1 - q.max[0]].map((v, k) => v + ((k % 2 === 0) === (w >= d - 0.05) ? 0 : 1.5)); face = s.indexOf(Math.min(...s)); }
  if (q.look === 'van') face = 0;
  // the lodge's great room looks at its fire
  if (id === 'lodge' && r?.name === 'great' && ['sofa', 'armchair'].includes(q.look)) face = q.look === 'sofa' ? 3 : 0;
  return { look: q.look, min: q.min, max: q.max, face, zone: r ? r.name : 'grounds' };
});
fs.writeFileSync(`${dir}/plan.json`, JSON.stringify({ id, W: b.W, D: b.D, trim: b.trim, boxes, rooms: b.rooms, ways: b.openings, lamps: b.lamps, sun: b.sun, sunC: b.sunC, skyUp: b.skyUp, skyLow: b.skyLow }));
const M = new THREE.MeshBasicMaterial(), shell = new Shell(b, new Proxy({}, { get: () => M }), new Map());
const P = [], C = [], L = [], I = [];
shell.group.traverse((m) => {
  if (!m.isMesh) return;
  const g = m.geometry, p = g.getAttribute('position'), at = P.length / 3, lm = g.getAttribute('lm'), c = g.getAttribute('color');
  P.push(...p.array); C.push(...c.array); if (lm) L.push(...lm.array); else for (let i = 0; i < p.count; i++) L.push(0, 0);
  for (const i of g.index.array) I.push(at + i);
});
const out = [new Float32Array(P), new Float32Array(C), new Float32Array(L), new Uint32Array(I)].map((a) => Buffer.from(a.buffer));
fs.writeFileSync(`${dir}/shell.bin`, Buffer.concat(out));
fs.writeFileSync(`${dir}/shell.json`, JSON.stringify({ n: P.length / 3, i: I.length, w: shell.at.w, h: shell.at.h }));
console.log(id, P.length / 3, 'corners', I.length / 3, 'triangles', shell.at.w, 'x', shell.at.h);
