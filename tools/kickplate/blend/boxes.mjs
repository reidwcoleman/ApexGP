// what stands where, for props.py: each box with the way it faces (its back to the nearest wall) and the part of the place it is in
import { build, roomAt } from '../../../src/kickplate/building.ts';
const b = build();
const boxes = b.boxes.map((q) => {
  const c = [0, 1, 2].map((k) => (q.min[k] + q.max[k]) / 2), r = roomAt(b.rooms, c[0], q.min[1] + 0.3, c[2]), w = q.max[0] - q.min[0], d = q.max[2] - q.min[2];
  let face = w >= d ? 0 : 1;
  if (r) { const s = [q.min[2] - r.z0, q.min[0] - r.x0, r.z1 - q.max[2], r.x1 - q.max[0]].map((v, k) => v + ((k % 2 === 0) === (w >= d - 0.05) ? 0 : 1.5)); face = s.indexOf(Math.min(...s)); }
  if (q.look === 'van') face = 0;
  if (q.look === 'desk' && r) face = (face + 0) % 4;
  return { look: q.look, min: q.min, max: q.max, face, zone: r ? r.name : 'street' };
});
console.log(JSON.stringify({ boxes, rooms: b.rooms, ways: b.openings }));
