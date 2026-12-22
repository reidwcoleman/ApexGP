import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Geo } from './geo.ts';
import { kitBy } from './kit.ts';

/** Three supercars of our own, modelled in Blender (tools/kitefall/blender/cars.py). The ground is at y 0, the nose at +z, the driver on the left (+x). */
export interface CarKind { name: string; /** axles: front, rear; how far out the wheels stand; their radii */ ax: [number, number]; out: [number, number]; rad: [number, number]; seats: [number, number, number][]; roof: boolean; pipes: [number, number, number][] }
/** how far the middle of a car's body rides above the road */
export const RIDE = 0.52;
const seats = (x: number, z: number, deck: number): [number, number, number][] => [[x, -0.42, z], [-x, -0.42, z], [0.44, deck, -1.32], [-0.44, deck, -1.32]];
export const CARS: CarKind[] = [
  { name: 'Squall', ax: [1.4, -1.36], out: [0.855, 0.89], rad: [0.345, 0.37], seats: seats(0.36, -0.22, 0.2), roof: true, pipes: [[0.13, -0.09, -2.36], [-0.13, -0.09, -2.36]] },
  { name: 'Ember', ax: [1.38, -1.34], out: [0.86, 0.895], rad: [0.345, 0.365], seats: seats(0.35, -0.18, 0.18), roof: true, pipes: [[0.36, -0.12, -2.3], [-0.36, -0.12, -2.3]] },
  { name: 'Meridian', ax: [1.52, -1.38], out: [0.855, 0.885], rad: [0.35, 0.37], seats: seats(0.36, -0.36, 0.2), roof: false, pipes: [[0.5, -0.17, -2.36], [-0.5, -0.17, -2.36]] },
];
const COLOURS = [0xd23322, 0x1d5fc9, 0xf2ae14, 0x14928a, 0xf0ece2, 0xe8621a, 0x6a3fb8, 0x86bd26, 0x23282e, 0xd9468a];
export const kindOf = (id: number) => id % CARS.length;

const geos = new Map<string, { paint: THREE.BufferGeometry; glass: THREE.BufferGeometry | null; rest: THREE.BufferGeometry }>(), mats = new Map<number, THREE.Material>();
let glass: THREE.Material | null = null;
function parts(name: string, lod: number) {
  const key = name + lod, had = geos.get(key);
  if (had) return had;
  const by = kitBy(name, lod), own = (n: string, tone: boolean) => {
    const e = by[n];
    if (!e) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(e.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(e.nor, 3));
    // (the shade baked in its corners)
    if (tone) g.setAttribute('color', new THREE.Float32BufferAttribute(e.shade.flatMap((s) => { const k = Math.min(1, s); return [k, k, k]; }), 3));
    return g;
  };
  const rest = new Geo();
  for (const [n, e] of Object.entries(by)) {
    if (n === 'cpaint' || n === 'cglass') continue;
    const s = e.slot, v0 = rest.pos.length / 3;
    for (let i = 0; i < e.shade.length; i++) rest.vert(e.pos.slice(i * 3, i * 3 + 3), e.nor.slice(i * 3, i * 3 + 3), e.uv[i * 2], e.uv[i * 2 + 1], { l: s.l, c: s.c, metal: s.metal, glow: s.glow }, e.shade[i]), rest.idx.push(v0 + i);
  }
  const g = rest.build();
  g.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 4).fill(1), 4));
  const out = { paint: own('cpaint', true) ?? new THREE.BufferGeometry(), glass: own('cglass', false), rest: g };
  geos.set(key, out);
  return out;
}
/** a car to look at: its body near and far, and four wheels that turn */
const still4: THREE.BufferGeometry[] = [];
function rolling(k: number): THREE.BufferGeometry {
  if (still4[k]) return still4[k];
  const K = CARS[k], w = parts('cw' + (k + 1), 1).rest!, M = new THREE.Matrix4(), four = [[0, 1], [0, -1], [1, 1], [1, -1]].map(([e, s]) => {
    const q = K.rad[e] / 0.36;
    return w.clone().applyMatrix4(M.compose(new THREE.Vector3(s * K.out[e], K.rad[e], K.ax[e]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s > 0 ? 0 : Math.PI), new THREE.Vector3(q, q, q)));
  });
  return (still4[k] = mergeGeometries(four)!);
}
export class CarModel {
  readonly root = new THREE.Group();
  private near = new THREE.Group();
  private far = new THREE.Group();
  private wheels: THREE.Group[] = [];
  private spin = 0;
  constructor(id: number, trim: THREE.Material, lean: boolean) {
    const k = kindOf(id), K = CARS[k], c = COLOURS[(id * 7 + Math.floor(id / 10)) % COLOURS.length];
    let paint = mats.get(c);
    if (!paint) mats.set(c, (paint = lean ? new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.28, metalness: 0.25, envMapIntensity: 1.6 }) : new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, roughness: 0.42, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.7 })));
    glass ??= new THREE.MeshStandardMaterial({ color: 0x0d151b, roughness: 0.06, metalness: 0.4, transparent: true, opacity: 0.66, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2 });
    for (const [g, lod] of [[this.near, 0], [this.far, 1]] as [THREE.Group, number][]) {
      const p = parts('car' + (k + 1), lod), add = (q: THREE.BufferGeometry | null, m: THREE.Material, cast: boolean) => { if (!q) return; const o = new THREE.Mesh(q, m); o.castShadow = cast; o.receiveShadow = true; g.add(o); };
      add(p.paint, paint, true);
      add(p.rest, trim, true);
      add(p.glass, glass, false);
      // (from across a field the wheels are part of the body: one thing to draw instead of five)
      if (lod) { add(rolling(k), trim, false); g.position.y = -RIDE; this.root.add(g); continue; }
      for (const [e, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
        // (the hub turns to steer, the wheel in it to roll)
        const hub = new THREE.Group(), w = new THREE.Mesh(parts('cw' + (k + 1), lod).rest, trim);
        w.castShadow = !lod;
        hub.position.set(s * K.out[e], K.rad[e], K.ax[e]);
        hub.scale.setScalar(K.rad[e] / 0.36);
        hub.userData = { front: !e, s };
        w.rotation.y = s > 0 ? 0 : Math.PI;
        hub.add(w);
        g.add(hub);
        this.wheels.push(hub);
      }
      g.position.y = -RIDE;
      this.root.add(g);
    }
    this.root.rotation.order = 'YXZ';
  }
  /** `along`: metres gone since last time, forwards; `steer`: how hard it's turning */
  update(d: number, along: number, steer: number) {
    this.near.visible = d < 46;
    this.far.visible = !this.near.visible;
    this.spin += along / 0.36;
    if (!this.near.visible) return;
    for (const h of this.wheels) { h.rotation.y = h.userData.front ? steer * 0.24 : 0; h.children[0].rotation.x = this.spin; }
  }
}
