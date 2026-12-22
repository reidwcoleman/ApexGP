// is what's drawn in the goals the surface the ball hits? every physics triangle of the box against the drawn ones
//   node --experimental-transform-types --no-warnings tools/boost/goalflush.mjs
import { goalSurfaces } from '../../src/boost/sim/shape.ts';
import { goalBox } from '../../src/boost/render/goalbox.ts';
import { Triangle, Vector3 } from 'three';
for (const n of [8]) for (const s of [-1, 1]) {
  const b = goalBox(s, n), T = [];
  for (const g of [b.metal, b.glass]) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) T.push(new Triangle(...[0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, i + k)))); }
  const m = goalSurfaces(s, 8, false).inner, d = [], q = new Vector3(), v = (i) => new Vector3(m.v[i * 3], m.v[i * 3 + 1], m.v[i * 3 + 2]);
  for (let i = 0; i < m.t.length; i += 3) { const [a, c, e] = [0, 1, 2].map((k) => v(m.t[i + k])); if (Math.max(a.z, c.z, e.z) < 0.01) continue; for (const [x, y] of [[.33, .33], [.6, .2], [.2, .6], [.15, .15]]) { const P = a.clone().multiplyScalar(1 - x - y).addScaledVector(c, x).addScaledVector(e, y); let best = 1e9; for (const t of T) best = Math.min(best, t.closestPointToPoint(P, q).distanceTo(P)); d.push(best); } }
  d.sort((a, b) => a - b); console.log(n === 8 ? 'normal' : 'chromebook', s, d.length, 'points; middle', d[d.length >> 1].toFixed(3), 'worst', d.at(-1).toFixed(3), '| triangles', T.length + (b.frame.attributes.position.count + b.strip.attributes.position.count + b.lamp.attributes.position.count) / 3);
}
