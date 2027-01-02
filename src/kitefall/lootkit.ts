import { rng } from './shared.ts';
import * as THREE from 'three';
import { Geo, type Paint } from './geo.ts';
import { kit } from './kit.ts';

const ink = (g: Geo) => {
  const b = g.build();
  b.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(b.getAttribute('position').count * 4).fill(1), 4));
  return b;
};
const WD: Paint = { l: 'wood', c: 0x8a5a36, b: 0.02, turn: true }, BR: Paint = { l: 'plain', c: 0x4b5564, metal: 0.35, b: 0.012 };
/** a loot chest: the case, and the lid hung from its back edge */
export function chestGeo(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  return [ink(kit(new Geo(), 'l_box', 0)), ink(kit(new Geo(), 'l_lid', 0))];
}
/** a boss's vault: steel, banded, with a keyhole you can see across a room; the box and its lid */
export function strongGeo(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const g = new Geo(), l = new Geo(), I: Paint = { l: 'plate', c: 0x4a555d, metal: 0.55, b: 0.02 }, Y: Paint = { l: 'plain', c: 0xf2b63a, metal: 0.7, b: 0.012 };
  g.box(-0.7, 0.04, -0.42, 0.7, 0.62, 0.42, I).box(-0.6, 0.6, -0.34, 0.6, 0.63, 0.34, { l: 'plain', c: 0xffd27a, glow: 1.8 }).box(-0.16, 0.22, 0.4, 0.16, 0.56, 0.46, Y).cyl(0, 0.3, 0.45, 0.05, 0.05, 0.1, 8, { l: 'plain', c: 0xff5a3a, glow: 1.8 });
  for (const x of [-0.72, -0.4, 0.3, 0.62]) g.box(x, 0, -0.44, x + 0.1, 0.63, 0.44, Y);
  l.box(-0.72, 0, -0.02, 0.72, 0.16, 0.84, I).box(-0.6, 0.16, 0.08, 0.6, 0.24, 0.74, I);
  for (const x of [-0.4, 0.3]) l.box(x, -0.01, -0.03, x + 0.1, 0.26, 0.86, Y);
  return [ink(g), ink(l)];
}
/** what somebody in a Bush Suit looks like */
export function bushGeo(): THREE.BufferGeometry {
  const g = new Geo();
  const r = rng(21), on = (f: (x: number, y: number, z: number) => void, n: number, k: number) => { for (let q = 0; q < n; q++) { const e = 1 - ((q + 0.5) / n) * 1.75, a = q * 2.39996, c = Math.sqrt(Math.max(0, 1 - e * e)), l = k * (0.86 + r() * 0.24); f(Math.cos(a) * c * 0.78 * l, 0.85 + e * 0.86 * l, Math.sin(a) * c * 0.78 * l); } };
  g.ball(0, 0.8, 0, [0.72, 0.8, 0.72], 2, { l: 'leaves', c: 0x4f7a34 });
  on((x, y, z) => { const s = 0.17 + r() * 0.12; g.ball(x, y, z, [s, s * 0.85, s], 1, { l: 'leaves', c: [0x6f9a46, 0x83ab52, 0x5f8a3e, 0x769f48][Math.floor(r() * 4)], sway: 0.1 }, undefined, true); }, 78, 1);
  on((x, y, z) => r() < 0.4 && g.ball(x, y, z, 0.055, 0, { l: 'plain', c: 0xe86a9a }), 30, 1.22);
  return ink(g);
}
/** what comes down under a glider */
export function crateGeo(): THREE.BufferGeometry {
  return ink(kit(new Geo(), 'l_drop', 0));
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
  // somebody's tag: whoever carries it to a beacon brings them back
  if (kind === 'pennant') g.at(0, 0.5, 0, 0, 0, Math.PI / 4).box(-0.3, -0.3, -0.03, 0.3, 0.3, 0.03, { l: 'plain', c: 0xff7a2e, glow: 0.8, b: 0.02 }).box(-0.2, -0.2, -0.045, 0.2, 0.2, 0.045, { l: 'plain', c: 0xf7f8fa, glow: 0.3 }).end().cyl(0, 0, 0, 0.16, 0.16, 0.03, 12, { l: 'plain', c: 0x2f8dff, glow: 1 });
  else if (kind === 'wood') for (const [x, y] of [[-0.1, 0.07], [0.1, 0.07], [0, 0.2]]) g.at(x, y, -0.28, 0, Math.PI / 2).cyl(0, 0, 0, 0.085, 0.08, 0.56, 8, { l: 'bark', c: 0xa9744a }).end().at(x, y, 0.281, 0, Math.PI / 2).cyl(0, 0, 0, 0.07, 0.07, 0.005, 8, { l: 'wood', c: 0xe8c08a }).end();
  else if (kind === 'stone') for (const [x, y, z] of [[-0.13, 0, -0.1], [0.13, 0, 0.02], [0, 0.17, 0], [-0.06, 0, 0.2]]) g.box(x - 0.13, y, z - 0.09, x + 0.13, y + 0.16, z + 0.09, { l: 'stone', c: 0xc6ccd4, b: 0.02 });
  else if (kind === 'metal') for (let n = 0; n < 4; n++) g.at(0, n * 0.06, 0, n * 0.3).box(-0.2, 0, -0.14, 0.2, 0.05, 0.14, { l: 'plain', c: n & 1 ? 0x8a98aa : 0xaab6c6, metal: 0.5, b: 0.01 }).end();
  else if (kind === 'gold') for (const [x, y, a] of [[-0.11, 0, 0], [0.11, 0, 0.08], [0, 0.1, 0.35]]) g.at(x, y, 0, a).box(-0.085, 0, -0.17, 0.085, 0.09, 0.17, { l: 'plain', c: 0xffc63a, metal: 0.6, glow: 0.25, b: 0.022 }).end();
  else if (kind === 'apple') g.lathe([[0, 0], [0.08, 0.0], [0.15, 0.08], [0.15, 0.18], [0.08, 0.25], [0, 0.22]], 14, { l: 'plain', c: 0xe0432e, glow: 0.12 }).tube([[0, 0.22, 0, 0.012], [0.03, 0.31, 0, 0.008]], 5, WD).ball(0.07, 0.3, 0, [0.06, 0.015, 0.035], 1, { l: 'plain', c: 0x7fb04a });
  else if (kind === 'cap') g.tube([[0, 0, 0, 0.05], [0, 0.16, 0, 0.04]], 8, { l: 'plain', c: 0xf4ead2 }).lathe([[0.04, 0.13], [0.17, 0.12], [0.15, 0.2], [0.07, 0.26], [0, 0.27]], 14, { l: 'plain', c: 0x3a8ce8, glow: 0.55 }).ball(0.07, 0.235, 0.03, 0.025, 1, { l: 'plain', c: 0xe9f4ff, glow: 0.8 });
  else if (kind === 'coco') g.ball(0, 0.15, 0, 0.16, 2, { l: 'bark', c: 0x8a5a36 }).ball(0.05, 0.27, 0.06, 0.025, 1, { l: 'plain', c: 0x3a2418 });
  else if (kind === 'key') g.at(0, 0.45, 0, 0, Math.PI / 2).lathe([[0.1, -0.02], [0.15, -0.02], [0.15, 0.02], [0.1, 0.02], [0.1, -0.02]], 16, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 }).end().box(-0.022, 0, -0.018, 0.022, 0.32, 0.018, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 }).box(0.02, 0.02, -0.015, 0.12, 0.06, 0.015, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 }).box(0.02, 0.11, -0.015, 0.09, 0.15, 0.015, { l: 'plain', c: 0xf2b63a, metal: 0.7, glow: 0.5 });
  else {
    const c = kind === 'light' ? 0xffc61e : kind === 'shell' ? 0xe8402f : kind === 'heavy' ? 0x2f8dff : kind === 'pot' ? 0x6b7a48 : 0x8a5cff;
    g.box(-0.18, 0, -0.11, 0.18, 0.19, 0.11, { l: 'plain', c: 0x39424f, b: 0.018 }).box(-0.185, 0.05, -0.115, 0.185, 0.12, 0.115, { l: 'plain', c, b: 0.006 }).box(-0.16, 0.19, -0.09, 0.16, 0.2, 0.09, { l: 'plain', c: 0x1c2027 });
    for (let n = 0; n < 4; n++) g.cyl(-0.105 + n * 0.07, 0.19, 0, 0.022, 0.012, 0.09, 8, { l: 'plain', c: kind === 'shell' ? 0xe8402f : 0xe0b048, metal: 0.5 });
  }
  return ink(g);
}
/** the airship everybody jumps from. (Its keel is where the game puts it; it hangs under its own envelope) */
export function airship(paint: THREE.Material): THREE.Group {
  const o = new THREE.Group(), m = new THREE.Mesh(ink(kit(new Geo(), 'airship', 0)), paint);
  m.scale.setScalar(0.62);
  o.add(m);
  return o;
}
