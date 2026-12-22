import { rng } from './shared.ts';
import * as THREE from 'three';
import { Geo, type Paint } from './geo.ts';
import { PROPS } from './propkit.ts';
import { kiteGeo } from './arms.ts';

const ink = (g: Geo) => {
  const b = g.build();
  b.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(b.getAttribute('position').count * 4).fill(1), 4));
  return b;
};
const BR: Paint = { l: 'plain', c: 0xd99a4a, metal: 0.75, b: 0.012 }, WD: Paint = { l: 'wood', c: 0x9c6238, b: 0.02, turn: true };
/** a sea chest: the box, and the lid hung from its back edge */
export function chestGeo(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const g = new Geo(), l = new Geo();
  g.box(-0.55, 0.04, -0.34, 0.55, 0.5, 0.34, WD);
  for (const x of [-0.56, -0.06, 0.44]) g.box(x, 0.02, -0.36, x + 0.12, 0.52, 0.36, BR);
  g.box(-0.48, 0.49, -0.27, 0.48, 0.505, 0.27, { l: 'plain', c: 0xffd27a, glow: 1.5 }).box(-0.1, 0.34, 0.34, 0.1, 0.52, 0.39, BR).box(-0.57, 0, -0.37, 0.57, 0.07, 0.37, { ...WD, c: 0x6b4330 });
  l.at(0, 0, 0.34, 0, 0, Math.PI / 2).at(0, 0, 0).end().end();
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, P = (t: number, x: number, r = 0.34) => [x, Math.sin(t) * r * 0.85, 0.34 - Math.cos(t) * r * 1.0 + 0];
    l.quad(P(a, -0.55), P(b, -0.55), P(b, 0.55), P(a, 0.55), { l: 'wood', c: i % 2 ? 0x9c6238 : 0xae7244 });
    for (const x of [-0.56, -0.06, 0.44]) l.quad(P(a, x, 0.36), P(b, x, 0.36), P(b, x + 0.12, 0.36), P(a, x + 0.12, 0.36), BR);
    for (const s of [-1, 1]) l.tri([s * 0.55, 0, 0.34], s > 0 ? P(b, 0.55) : P(a, -0.55), s > 0 ? P(a, 0.55) : P(b, -0.55), WD, [[0, 0], [0.1, 0.3], [0.3, 0.1]]);
  }
  l.box(-0.55, -0.02, 0.0, 0.55, 0.03, 0.68, { ...WD, c: 0x6b4330 }).box(-0.07, -0.08, 0.66, 0.07, 0.12, 0.72, BR);
  return [ink(g), ink(l)];
}
/** a captain's strongbox: iron, banded, with a keyhole you can see across a room; the box and its lid */
export function strongGeo(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const g = new Geo(), l = new Geo(), I: Paint = { l: 'plate', c: 0x4a555d, metal: 0.55, b: 0.02 }, Y: Paint = { l: 'plain', c: 0xf2b63a, metal: 0.7, b: 0.012 };
  g.box(-0.7, 0.04, -0.42, 0.7, 0.62, 0.42, I).box(-0.6, 0.6, -0.34, 0.6, 0.63, 0.34, { l: 'plain', c: 0xffd27a, glow: 1.8 }).box(-0.16, 0.22, 0.4, 0.16, 0.56, 0.46, Y).cyl(0, 0.3, 0.45, 0.05, 0.05, 0.1, 8, { l: 'plain', c: 0xff5a3a, glow: 1.8 });
  for (const x of [-0.72, -0.4, 0.3, 0.62]) g.box(x, 0, -0.44, x + 0.1, 0.63, 0.44, Y);
  l.box(-0.72, 0, -0.02, 0.72, 0.16, 0.84, I).box(-0.6, 0.16, 0.08, 0.6, 0.24, 0.74, I);
  for (const x of [-0.4, 0.3]) l.box(x, -0.01, -0.03, x + 0.1, 0.26, 0.86, Y);
  return [ink(g), ink(l)];
}
/** what somebody in a Walking Bush looks like */
export function bushGeo(): THREE.BufferGeometry {
  const g = new Geo();
  const r = rng(21), on = (f: (x: number, y: number, z: number) => void, n: number, k: number) => { for (let q = 0; q < n; q++) { const e = 1 - ((q + 0.5) / n) * 1.75, a = q * 2.39996, c = Math.sqrt(Math.max(0, 1 - e * e)), l = k * (0.86 + r() * 0.24); f(Math.cos(a) * c * 0.78 * l, 0.85 + e * 0.86 * l, Math.sin(a) * c * 0.78 * l); } };
  g.ball(0, 0.8, 0, [0.72, 0.8, 0.72], 2, { l: 'leaves', c: 0x4f7a34 });
  on((x, y, z) => { const s = 0.17 + r() * 0.12; g.ball(x, y, z, [s, s * 0.85, s], 1, { l: 'leaves', c: [0x6f9a46, 0x83ab52, 0x5f8a3e, 0x769f48][Math.floor(r() * 4)], sway: 0.1 }, undefined, true); }, 78, 1);
  on((x, y, z) => r() < 0.4 && g.ball(x, y, z, 0.055, 0, { l: 'plain', c: 0xe86a9a }), 30, 1.22);
  return ink(g);
}
export function crateGeo(): THREE.BufferGeometry {
  const g = new Geo();
  g.box(-0.75, 0, -0.75, 0.75, 1.3, 0.75, { l: 'planks', c: 0x2f7f86 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(s * 0.72 - 0.08, 0, t * 0.72 - 0.08, s * 0.72 + 0.08, 1.36, t * 0.72 + 0.08, BR);
  for (const y of [0, 1.24]) g.box(-0.8, y, -0.8, 0.8, y + 0.12, 0.8, { ...BR, c: 0xf2b63a });
  for (let s = 0; s < 4; s++) g.at(0, 0.65, 0, (s * Math.PI) / 2).at(0, 0, 0.76, 0, 0, Math.PI / 4).box(-0.26, -0.26, -0.02, 0.26, 0.26, 0.02, { l: 'plain', c: 0xffd27a, glow: 0.7 }).end().end();
  return ink(g);
}
const stuff = new Map<string, THREE.BufferGeometry>();
/** (one of each: every log on the ground is the same log) */
export function stuffGeo(kind: string): THREE.BufferGeometry {
  let q = stuff.get(kind);
  if (!q) stuff.set(kind, (q = makeStuff(kind)));
  return q;
}
function makeStuff(kind: string): THREE.BufferGeometry {
  const g = new Geo();
  if (kind === 'pennant') g.box(-0.02, 0, -0.02, 0.02, 1.25, 0.02, BR).box(0.02, 0.75, -0.01, 0.66, 1.2, 0.01, { l: 'cloth', c: 0xff6b35, glow: 0.6, sway: 0.4 });
  else if (kind === 'wood') for (const [x, y] of [[-0.1, 0.07], [0.1, 0.07], [0, 0.2]]) g.at(x, y, -0.28, 0, Math.PI / 2).cyl(0, 0, 0, 0.085, 0.08, 0.56, 8, { l: 'bark', c: 0xa9744a }).end().at(x, y, 0.281, 0, Math.PI / 2).cyl(0, 0, 0, 0.07, 0.07, 0.005, 8, { l: 'wood', c: 0xe8c08a }).end();
  else if (kind === 'stone') for (const [x, y, z] of [[-0.13, 0, -0.1], [0.13, 0, 0.02], [0, 0.17, 0], [-0.06, 0, 0.2]]) g.box(x - 0.13, y, z - 0.09, x + 0.13, y + 0.16, z + 0.09, { l: 'stone', c: 0xe9e1d0, b: 0.02 });
  else if (kind === 'metal') for (let n = 0; n < 4; n++) g.at(0, n * 0.05, 0, n * 0.3).box(-0.2, 0, -0.14, 0.2, 0.04, 0.14, { l: 'plate', c: 0xc9794a, metal: 0.7, b: 0.01 }).end();
  else if (kind === 'gold') for (let n = 0; n < 7; n++) g.at(((n * 5) % 7) * 0.05 - 0.15, 0.02 + (n % 3) * 0.035, ((n * 3) % 7) * 0.045 - 0.13, n, (n % 3) * 0.2).cyl(0, 0, 0, 0.085, 0.085, 0.022, 12, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.25 }).end();
  else if (kind === 'apple') g.lathe([[0, 0], [0.08, 0.0], [0.15, 0.08], [0.15, 0.18], [0.08, 0.25], [0, 0.22]], 14, { l: 'plain', c: 0xe0432e, glow: 0.12 }).tube([[0, 0.22, 0, 0.012], [0.03, 0.31, 0, 0.008]], 5, WD).ball(0.07, 0.3, 0, [0.06, 0.015, 0.035], 1, { l: 'plain', c: 0x7fb04a });
  else if (kind === 'cap') g.tube([[0, 0, 0, 0.05], [0, 0.16, 0, 0.04]], 8, { l: 'plain', c: 0xf4ead2 }).lathe([[0.04, 0.13], [0.17, 0.12], [0.15, 0.2], [0.07, 0.26], [0, 0.27]], 14, { l: 'plain', c: 0x3a8ce8, glow: 0.55 }).ball(0.07, 0.235, 0.03, 0.025, 1, { l: 'plain', c: 0xe9f4ff, glow: 0.8 });
  else if (kind === 'coco') g.ball(0, 0.15, 0, 0.16, 2, { l: 'bark', c: 0x8a5a36 }).ball(0.05, 0.27, 0.06, 0.025, 1, { l: 'plain', c: 0x3a2418 });
  else if (kind === 'key') g.at(0, 0.45, 0, 0, Math.PI / 2).lathe([[0.1, -0.02], [0.15, -0.02], [0.15, 0.02], [0.1, 0.02], [0.1, -0.02]], 16, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 }).end().box(-0.022, 0, -0.018, 0.022, 0.32, 0.018, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 }).box(0.02, 0.02, -0.015, 0.12, 0.06, 0.015, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 }).box(0.02, 0.11, -0.015, 0.09, 0.15, 0.015, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 });
  else {
    const c = kind === 'light' ? 0x4f8f6a : kind === 'shell' ? 0xc5523e : kind === 'heavy' ? 0x3f6f9c : 0x8a5a9c;
    g.box(-0.17, 0, -0.1, 0.17, 0.2, 0.1, { l: 'wood', c, b: 0.014 }).box(-0.18, 0.15, -0.11, 0.18, 0.18, 0.11, BR).box(-0.02, 0.12, 0.1, 0.02, 0.19, 0.12, BR);
    for (let n = 0; n < 3; n++) g.cyl(-0.09 + n * 0.09, 0.2, 0, 0.022, 0.012, 0.08, 8, BR);
  }
  return ink(g);
}
/** the sky-ferry: a fat little ship slung under a train of great box kites */
export function ferry(paint: THREE.Material): THREE.Group {
  const o = new THREE.Group(), g = new Geo();
  PROPS.ferryboat.make(g, 0);
  g.box(-2.0, 1.0, -2.0, -1.9, 1.9, 4.6, { l: 'wood', c: 0xd9b27c }).box(1.9, 1.0, -2.0, 2.0, 1.9, 4.6, { l: 'wood', c: 0xd9b27c });
  for (const s of [-1, 1]) for (const z of [-5, 0, 5]) g.tube([[s * 1.6, 1.6, z, 0.05], [s * 1.2, 11, z + 1.5, 0.04]], 5, { l: 'thatch', c: 0xd9b777 });
  for (const z of [-5, 1.5, 8])
    for (const y of [11, 13.2]) {
      for (const s of [0, 1, 2, 3]) g.at(0, y, z, 0, 0, (s * Math.PI) / 2 + Math.PI / 4).box(-2.1, 2.05, -1.7, 2.1, 2.1, 1.7, { l: 'cloth', c: s % 2 ? 0xe8693a : 0xf4ead2, sway: 0.03 }).end();
    }
  for (let n = 0; n < 9; n++) g.ball(-1.9 + (n % 2) * 3.8, 1.2, -1.5 + n * 0.7, 0.26, 1, { l: 'cloth', c: 0xd9b777 });
  const m = new THREE.Mesh(ink(g), paint);
  m.scale.setScalar(1.5);
  o.add(m);
  for (const s of [-1, 1]) {
    const k = new THREE.Mesh(kiteGeo(s > 0 ? 0x1f8a8c : 0xe8693a, 0xf4ead2), paint);
    k.scale.setScalar(4.4);
    k.position.set(s * 10.5, 13, -5);
    k.rotation.z = s * -0.18;
    o.add(k);
  }
  return o;
}
