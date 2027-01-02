import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BODIES } from '../loadout.ts';
import { packed, unpack } from './world.ts';

/**
 * The battle cars' shapes: blender/boostcars.py models each one hard-surface (in the simulation's car
 * frame: cm; x forward, y left, z up, at its hitbox class's ride height) and writes
 * public/boost/cars.bin, or cars_low.bin for Chromebook mode: meshes named b<body>_<material>, the
 * tyre and three rims (radius 1, width 1, facing +y) and the mounts for the boost and the antenna.
 * Every corner carries how open to the sky it is, so the crevices are dark without a texture.
 */

type P3 = [number, number, number];
interface Spec {
  /** front and rear wheels: x, centre height, drawn radius, centre y, tyre width (= boostcars.py) */
  wf: [number, number, number, number, number];
  wr: [number, number, number, number, number];
  rim: number;
  /** the arches cut in the body: how far past the tyre (0: none, the fenders stand off it) */
  arch: number;
  /** where the two-tone decal splits */
  waist: number;
  /** the lamps' glare: a headlight, a tail light */
  head: P3;
  tail: P3;
}
const SPECS: Spec[] = [
  { wf: [51.25, -2.5, 14.5, 39, 12.5], wr: [-33.8, 0.5, 17.5, 40, 15.5], rim: 0, arch: 0, waist: 21, head: [70.5, 11.5, 6.2], tail: [-55, 21.5, 20.5] },
  { wf: [50.3, -3.1, 14, 40.5, 12.5], wr: [-34.75, -1.6, 15.5, 41.5, 15], rim: 2, arch: 2.6, waist: 17, head: [74, 30, 2.8], tail: [-57, 25, 15] },
  { wf: [50, -4.17, 14.5, 41.5, 12], wr: [-35.4, 0.33, 19, 42.5, 18], rim: 1, arch: 2.2, waist: 15.5, head: [66, 33.5, 10], tail: [-61, 30, 14] },
  { wf: [51.5, -2.86, 15.5, 38.5, 12.5], wr: [-35.75, -1.36, 17, 39.5, 15], rim: 0, arch: 2.2, waist: 13.5, head: [64, 19.6, 6], tail: [-57, 26.5, 12] },
  { wf: [51.25, -2.53, 14.5, 38.5, 12.5], wr: [-34, -0.03, 17, 39.5, 15], rim: 1, arch: 2.4, waist: 21, head: [76, 24, 6], tail: [-53.5, 24.6, 14] },
  { wf: [51.25, -1.81, 17, 37.5, 14], wr: [-33.75, -1.81, 17, 37.5, 15], rim: 2, arch: 2.4, waist: 25, head: [71.5, 26.7, 10.4], tail: [-50, 33.7, 18.5] },
];
// RocketSim's ride height for each hitbox class (where the origin settles on flat ground)
const REST = [17.03, 17.07, 18.67, 18.36, 17.03, 18.81];

const GROUPS = ['paint', 'glass', 'carbon', 'accent', 'metal', 'grille', 'head', 'tail', 'black', 'lens'] as const;
export type CarGeos = Record<(typeof GROUPS)[number] | 'tyre' | 'rim' | 'rimBack' | 'caliper', THREE.BufferGeometry>;
export interface Rig {
  /** wheels in the car frame: x, y, drawn radius, resting centre z, tyre width */
  wheels: [number, number, number, number, number][];
  /** the arches for the paint (x, z, radius; radius 0: none) */
  archF: P3;
  archR: P3;
  waist: number;
  ground: number;
  jets: P3[];
  antenna: P3;
  head: P3;
  tail: P3;
}

/** position, normal and openness only, a corner per triangle's corner */
function prep(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g.clone();
  if (!o.attributes.normal) o.computeVertexNormals();
  for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'ao') o.deleteAttribute(k);
  if (!o.attributes.ao) o.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(o.attributes.position.count).fill(1), 1));
  return o;
}
const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, r = 3) => prep(new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(r, sx / 2.1, sy / 2.1, sz / 2.1)).translate(x, y, z));

const cache = new Map<number, { g: CarGeos; rig: Rig }>();
const LOADED = new Map<string, THREE.BufferGeometry>();
/** the mounts exported as empties: b<k>_jet0 (+y), b<k>_jet1, b<k>_ant */
const MOUNTS = new Map<string, THREE.Vector3>();

/** Chromebook mode: meshoptimizer's simplifier once it's loaded (for the cars far away) */
let SIMPLIFIER: typeof import('meshoptimizer').MeshoptSimplifier | null = null;
/** an indexed geometry cut to about `ratio` of its triangles (unchanged if the simplifier isn't loaded) */
export function simplified(g: THREE.BufferGeometry, ratio: number, error = 0.01): THREE.BufferGeometry {
  const pos = g.attributes.position?.array;
  if (!SIMPLIFIER || !g.index || !(pos instanceof Float32Array) || (g.attributes.position as THREE.BufferAttribute).itemSize !== 3) return g;
  const idx = new Uint32Array(g.index.array);
  const [out] = SIMPLIFIER.simplify(idx, pos, 3, Math.floor((idx.length * ratio) / 3) * 3, error, ['LockBorder']);
  if (out.length >= 3 && out.length < idx.length) g.setIndex(new THREE.BufferAttribute(out, 1));
  return g;
}

/** load the cars (`base`: the folder); without them the game still runs, with plain blocks for bodies */
export async function loadCarBodies(base: string): Promise<void> {
  const lean = chromebook();
  if (lean)
    void import('meshoptimizer')
      .then(async ({ MeshoptSimplifier }) => {
        await MeshoptSimplifier.ready;
        SIMPLIFIER = MeshoptSimplifier;
      })
      .catch((e: unknown) => console.warn('[boost] car simplifier unavailable', e));
  for (let go = 0; go < 3; go++) {
    try {
      const f = unpack(await packed(`${base}cars${lean ? '_low' : ''}.bin`));
      for (const n of f.nodes) if (n.mesh < 0) MOUNTS.set(n.name, new THREE.Vector3().setFromMatrixPosition(n.at));
      for (const m of f.meshes) {
        const g = m.parts[0].geo;
        // (the packer keeps colours as their square roots, and normals with a spare fourth byte)
        const c = g.attributes.aCol, n = g.attributes.normal;
        const ao = new Float32Array(c.count), nor = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) {
          ao[i] = c.getX(i) ** 2;
          nor.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
        }
        g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        LOADED.set(m.name, prep(g));
      }
      cache.clear();
      return;
    } catch (e) {
      console.warn('[boost] cars not loaded', go + 1, e);
      await new Promise((r) => setTimeout(r, 400 * (go + 1)));
    }
  }
}

/** a brake caliper: a block curved over the disc's rear quarter */
function caliper(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1, 14, 2, 3), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    // (round the wheel's axis y: an arc of the disc's edge, its ends and its face eased off)
    const u = p.getX(i) * 2, y = p.getY(i), v = p.getZ(i);
    const a = u * 0.5 + 2.6, r = 0.46 + v * (0.2 - 0.05 * u * u);
    p.setXYZ(i, Math.cos(a) * r, 0.02 + y * (0.24 - 0.06 * u * u), Math.sin(a) * r);
  }
  g.computeVertexNormals();
  return prep(g);
}

/** a part nobody made: one triangle of no size */
const none = () => prep(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)));

export function carModel(body: number): { g: CarGeos; rig: Rig } {
  const b = Math.max(0, Math.min(SPECS.length - 1, body | 0));
  const hit = cache.get(b);
  if (hit) return hit;
  const sp = SPECS[b];
  const rest = REST[BODIES[b].preset];
  const at = (n: string) => LOADED.get(n);
  const part = (k: string) => at(`b${b}_${k}`) ?? none();
  const g = {
    paint: at(`b${b}_paint`) ?? mergeGeometries([box(118, 70, 20, 12, 0, 4), box(56, 56, 16, -4, 0, 20)]),
    glass: part('glass'),
    carbon: part('carbon'),
    accent: part('accent'),
    metal: part('metal'),
    grille: part('grille'),
    head: part('head'),
    tail: part('tail'),
    black: part('black'),
    lens: part('lens'),
    tyre: at('wheel_carbon') ?? prep(new THREE.CylinderGeometry(1, 1, 1, 24)),
    rim: at(`rim${sp.rim}_metal`) ?? prep(new THREE.CylinderGeometry(0.6, 0.6, 1.02, 16)),
    rimBack: at(`rim${sp.rim}_carbon`) ?? none(),
    // (a caliper over the disc's rear quarter: it doesn't spin)
    caliper: caliper(),
  } as CarGeos;
  if (g.grille.attributes.position.count > 3) {
    // the mesh texture, projected flat onto the front
    const p = g.grille.attributes.position;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) uv.set([p.getY(i) * 0.12, p.getZ(i) * 0.12], i * 2);
    g.grille.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const { wf, wr } = sp;
  const w = (q: Spec['wf'], s: number): Rig['wheels'][number] => [q[0], q[3] * s, q[2], q[1], q[4]];
  const m = (k: string, d: P3): P3 => MOUNTS.get(`b${b}_${k}`)?.toArray() ?? d;
  const rig: Rig = {
    wheels: [w(wf, 1), w(wf, -1), w(wr, 1), w(wr, -1)],
    archF: [wf[0], wf[1], sp.arch && wf[2] + sp.arch],
    archR: [wr[0], wr[1], sp.arch && wr[2] + sp.arch],
    waist: sp.waist,
    ground: -rest,
    jets: [m('jet0', [-58, 11, 8]), m('jet1', [-58, -11, 8])],
    antenna: m('ant', [-40, 18, 24]),
    head: sp.head,
    tail: sp.tail,
  };
  const out = { g, rig };
  cache.set(b, out);
  return out;
}
