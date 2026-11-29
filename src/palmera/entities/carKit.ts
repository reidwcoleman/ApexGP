import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { CarSpec, CarType } from './carModels';

/**
 * The car bodies modelled in Blender (public/palmera/cars.glb: body / glass / head lamps / tail
 * lamps per model, front toward +z, ground at y = 0, vertex colours white = paint, dark = trim).
 * Each Palmera class draws from a few of them, scaled to the class's size, so the streets aren't
 * one car repeated.
 */

const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'palmera/';

/** the modelled bodies' own sizes (length, width, height, wheelbase, wheel radius) */
const BODY: Record<string, { L: number; W: number; H: number; wb: number; r: number }> = {
  sedan: { L: 4.85, W: 1.84, H: 1.45, wb: 2.83, r: 0.33 },
  compact: { L: 4.3, W: 1.78, H: 1.46, wb: 2.64, r: 0.31 },
  suv: { L: 4.95, W: 1.98, H: 1.78, wb: 2.95, r: 0.38 },
  gwagon: { L: 4.85, W: 1.98, H: 1.97, wb: 2.89, r: 0.39 },
  pickup: { L: 5.9, W: 2.03, H: 1.95, wb: 3.68, r: 0.42 },
  coupe: { L: 4.52, W: 1.9, H: 1.3, wb: 2.45, r: 0.34 },
  super: { L: 4.62, W: 2.02, H: 1.14, wb: 2.7, r: 0.36 },
  muscle: { L: 4.92, W: 1.96, H: 1.34, wb: 2.86, r: 0.36 },
  police: { L: 5.1, W: 1.9, H: 1.48, wb: 3.05, r: 0.35 },
  policeSuv: { L: 5.05, W: 2.0, H: 1.8, wb: 3.02, r: 0.38 },
  bus: { L: 11.5, W: 2.55, H: 3.1, wb: 6.4, r: 0.5 },
  bike: { L: 2.1, W: 0.8, H: 1.2, wb: 1.4, r: 0.32 },
};

export const VARIANTS: Partial<Record<CarType, string[]>> = {
  sedan: ['sedan', 'compact', 'sedan', 'muscle'],
  sports: ['super', 'coupe', 'muscle'],
  suv: ['suv', 'gwagon'],
  pickup: ['pickup'],
  taxi: ['sedan'],
  police: ['police', 'policeSuv'],
  van: ['van'],
  bus: ['bus'],
  bike: ['bike'],
  ambulance: ['van'],
};

type Parts = { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; heads: THREE.BufferGeometry; tails: THREE.BufferGeometry; trim?: THREE.BufferGeometry };
const kit = new Map<string, Parts>();
/** the decimated distance versions, by the same ids */
const kitLod = new Map<string, Parts>();

/** the car files are meshopt-compressed (gltf-transform meshopt): a loader that can read them */
function carLoader() {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
}

/**
 * Compressed meshes come in as packed integers (positions, normals, colours quantised); the kit
 * transforms and merges geometry in place, which would clamp them - so every attribute goes back to
 * plain floats first.
 */
export function unpacked(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.clone();
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    if (a.array instanceof Float32Array && !a.normalized) continue;
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
  }
  return g;
}

export async function loadCarKit(): Promise<void> {
  try {
    const gl = await carLoader().loadAsync(BASE + 'cars.glb');
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      // _trim: parts modelled separately in Blender (tools/palmera/cars_exhausts.py: the exhaust tips)
      const r = /^car_(\w+?)_(body|glass|heads|tails|trim)$/.exec(o.name);
      if (!m.isMesh || !r) return;
      const g = unpacked(m.geometry);
      g.applyMatrix4(m.matrixWorld);
      if (!kit.has(r[1])) kit.set(r[1], {} as Parts);
      (kit.get(r[1]) as Record<string, THREE.BufferGeometry>)[r[2]] = g;
    });
  } catch (e) {
    console.warn('palmera: cars.glb failed, using the blocky cars', e);
  }
  try {
    const gl = await carLoader().loadAsync(BASE + 'cars_lod.glb');
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      const r = /^car_(\w+?)_(body|glass|heads|tails|trim)$/.exec(o.name);
      if (!m.isMesh || !r) return;
      const g = unpacked(m.geometry);
      g.applyMatrix4(m.matrixWorld);
      if (!kitLod.has(r[1])) kitLod.set(r[1], {} as Parts);
      (kitLod.get(r[1]) as Record<string, THREE.BufferGeometry>)[r[2]] = g;
    });
  } catch (e) {
    console.warn('palmera: cars_lod.glb failed, cars stay full detail at range', e);
  }
  for (const parts of kit.values()) splitSmallParts(parts);
  for (const parts of kitLod.values()) if (parts.body) splitSmallParts(parts);
  // the van's own size, measured
  const van = kit.get('van');
  if (van) {
    van.body.computeBoundingBox();
    const bb = van.body.boundingBox!;
    const L = bb.max.z - bb.min.z;
    BODY.van = { L, W: bb.max.x - bb.min.x, H: bb.max.y, wb: L * 0.58, r: 0.37 };
  }
  kit.set('bus', busParts());
  kit.set('bike', bikeParts());
  // vehicles modelled whole in Blender (tools/palmera/bike.py, bus.py): bodywork, trim, lamps, glass
  // and a wheel of their own; the built versions above stay as the fallback
  await Promise.all([...['bike', 'bus'].map((id) => loadOwnModel(id)), loadInterior(), loadBoat()]);
}

/** the cabin kit from Blender (tools/palmera/interior.py): seats, bench, dash, wheel, console */
const interior = new Map<string, THREE.BufferGeometry>();
async function loadInterior() {
  try {
    const gl = await new GLTFLoader().loadAsync(BASE + 'interior.glb');
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      const r = /^int_(seat|bench|dash|wheel|console)$/.exec(o.name);
      if (!m.isMesh || !r) return;
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      interior.set(r[1], withColor(g, null));
    });
  } catch (e) {
    console.warn('palmera: interior.glb failed, using the box cabins', e);
  }
}

/** a cabin part placed and scaled, its colours multiplied by the trim tint (black parts stay black) */
function cabinPart(name: string, x: number, y: number, z: number, s: [number, number, number], tint: [number, number, number]): THREE.BufferGeometry | null {
  const src = interior.get(name);
  if (!src) return null;
  const g = src.clone();
  g.applyMatrix4(new THREE.Matrix4().makeScale(s[0], s[1], s[2]).setPosition(x, y, z));
  const c = g.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < c.count; i++) {
    const v = c.getX(i);
    // only the near-white fabric and grey plastics take the tint; dials, wheel, screen keep their own
    if (v > 0.3) c.setXYZ(i, c.getX(i) * tint[0], c.getY(i) * tint[1], c.getZ(i) * tint[2]);
  }
  return g;
}

const TRIMS: [number, number, number][] = [[0.075, 0.075, 0.08], [0.42, 0.36, 0.28], [0.26, 0.15, 0.08], [0.16, 0.16, 0.17]];
/** sports two-seaters, the pickup's short cab and the van's cargo box get no rear bench */
const NO_BENCH = new Set(['super', 'coupe', 'pickup', 'van']);

async function loadOwnModel(id: string) {
  try {
    const gl = await new GLTFLoader().loadAsync(BASE + id + '.glb');
    gl.scene.updateMatrixWorld(true);
    const got: Record<string, THREE.BufferGeometry> = {};
    const re = new RegExp('^' + id + '_(body|trim|glass|heads|tails|wheel)$');
    gl.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      const r = re.exec(o.name);
      if (!m.isMesh || !r) return;
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      got[r[1]] = withColor(g, null);
    });
    if (got.body && got.trim && got.wheel) {
      kit.set(id, { body: got.body, trim: got.trim, glass: got.glass ?? got.body.clone(), heads: got.heads, tails: got.tails });
      ownWheel.set(id, got.wheel);
    }
  } catch (e) {
    console.warn('palmera: ' + id + '.glb failed, using the built one', e);
  }
}

const ownWheel = new Map<string, THREE.BufferGeometry>();

let boatGeo: THREE.BufferGeometry | null = null;
/**
 * The runabout modelled in Blender (tools/palmera/boat.py): one geometry in the vehicle's material
 * groups - the topsides in group 0 (the paint), everything else in group 1 (the vertex-coloured detail)
 */
async function loadBoat() {
  try {
    const gl = await new GLTFLoader().loadAsync(BASE + 'boat.glb');
    gl.scene.updateMatrixWorld(true);
    const got: Record<string, THREE.BufferGeometry> = {};
    gl.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      const r = /^boat_(paint|rest)$/.exec(o.name);
      if (!m.isMesh || !r) return;
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      got[r[1]] = withColor(g, null);
    });
    if (!got.paint || !got.rest) return;
    const geo = new THREE.BufferGeometry();
    // red and green running lights either side of the console (group 2, the lamp material: they glow at night)
    const lamp = (x: number, rgb: [number, number, number]) => withColor(new THREE.BoxGeometry(0.1, 0.1, 0.16).translate(x, 1.0, 0.9), rgb);
    const lamps = [lamp(1.0, [0.19, 1, 0.38]), lamp(-1.0, [1, 0.19, 0.19])];
    const parts = [got.paint, got.rest, ...lamps];
    for (const name of ['position', 'normal', 'color']) {
      const arrs = parts.map((g) => g.getAttribute(name).array as Float32Array);
      const out = new Float32Array(arrs.reduce((t, a) => t + a.length, 0));
      let o = 0;
      for (const a of arrs) {
        out.set(a, o);
        o += a.length;
      }
      geo.setAttribute(name, new THREE.BufferAttribute(out, 3));
    }
    const n0 = got.paint.getAttribute('position').count, n1 = got.rest.getAttribute('position').count;
    geo.addGroup(0, n0, 0);
    geo.addGroup(n0, n1, 1);
    geo.addGroup(n0 + n1, lamps.reduce((t, g) => t + g.getAttribute('position').count, 0), 2);
    geo.computeBoundingSphere();
    boatGeo = geo;
  } catch (e) {
    console.warn('palmera: boat.glb failed, using the built boat', e);
  }
}

/** the modelled runabout (groups 0 paint, 1 detail), once loaded */
export function ownBoat(): THREE.BufferGeometry | null {
  return boatGeo;
}

/** a sport bike, built here: tank, fairing and tail in paint; frame, forks, engine, seat in trim */
function bikeParts(): Parts {
  const body: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [], tails: THREE.BufferGeometry[] = [];
  const paint: [number, number, number] = [1, 1, 1], dark: [number, number, number] = [0.07, 0.07, 0.08], metal: [number, number, number] = [0.6, 0.6, 0.62];
  const at = (list: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number], rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateX(rx);
    g.translate(x, y, z);
    list.push(withColor(g, c));
  };
  const seg = (list: THREE.BufferGeometry[], a: THREE.Vector3, b: THREE.Vector3, t: number, c: [number, number, number]) => {
    const d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(t, t, d.length(), 8);
    g.translate(0, d.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(a.x, a.y, a.z);
    list.push(withColor(g, c));
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // bodywork
  at(body, 0.34, 0.24, 0.5, 0, 0.98, 0.12, paint);
  at(body, 0.42, 0.36, 0.3, 0, 1.0, 0.6, paint, -0.35);
  at(body, 0.24, 0.16, 0.62, 0, 0.96, -0.5, paint, 0.18);
  at(body, 0.36, 0.22, 0.5, 0, 0.62, 0.32, paint, -0.4);
  // frame, forks, swingarm, engine, seat, bars, exhaust
  seg(trim, V(0, 1.02, 0.55), V(0, 0.6, -0.2), 0.035, dark);
  for (const s of [-1, 1]) seg(trim, V(s * 0.09, 0.32, 0.7), V(s * 0.09, 1.04, 0.56), 0.028, metal);
  for (const s of [-1, 1]) seg(trim, V(s * 0.1, 0.55, -0.18), V(s * 0.1, 0.32, -0.7), 0.03, dark);
  at(trim, 0.3, 0.34, 0.42, 0, 0.52, 0.02, [0.18, 0.18, 0.2]);
  at(trim, 0.28, 0.08, 0.5, 0, 1.06, -0.24, dark);
  at(trim, 0.68, 0.035, 0.035, 0, 1.16, 0.5, dark);
  seg(trim, V(0.17, 0.4, -0.05), V(0.2, 0.55, -0.78), 0.045, metal);
  // wheel mudguards
  at(trim, 0.14, 0.04, 0.5, 0, 0.68, 0.72, dark, 0.3);
  // windscreen, lamps
  at(glass, 0.3, 0.2, 0.02, 0, 1.25, 0.7, [0.05, 0.06, 0.07], -0.6);
  at(heads, 0.2, 0.1, 0.04, 0, 1.0, 0.77, [1, 0.96, 0.88]);
  at(tails, 0.14, 0.06, 0.03, 0, 0.98, -0.82, [0.85, 0.03, 0.02]);
  return { body: mergeColored(body), trim: mergeColored(trim), glass: mergeColored(glass), heads: mergeColored(heads), tails: mergeColored(tails) };
}

/** a city bus, built here: low floor, a long glass band, a destination sign over the windscreen */
function busParts(): Parts {
  const L = 11.5, W = 2.55, H = 3.1;
  const body: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [], tails: THREE.BufferGeometry[] = [];
  const at = (list: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    list.push(withColor(g, c));
  };
  const paint: [number, number, number] = [1, 1, 1], dark: [number, number, number] = [0.07, 0.07, 0.08], white: [number, number, number] = [0.9, 0.9, 0.89];
  // the painted lower body, with arches over the wheels (axles at +-3.2)
  const yb = 0.3, yt = 1.35, ya = 1.15;
  const seg = (z0: number, z1: number, y0: number) => at(body, W, yt - y0, z1 - z0, 0, (y0 + yt) / 2, (z0 + z1) / 2, paint);
  seg(-L / 2, -4.0, yb);
  seg(-2.4, 2.4, yb);
  seg(4.0, L / 2, yb);
  seg(-4.0, -2.4, ya);
  seg(2.4, 4.0, ya);
  // inside the arches
  for (const z of [3.2, -3.2]) at(trim, W - 0.5, ya - yb, 1.6, 0, (ya + yb) / 2, z, dark);
  // pale upper body, roof and its housings, a dark skirt line
  at(trim, W, 1.7, L - 0.1, 0, yt + 0.85, -0.05, white);
  at(trim, W - 0.1, 0.06, L - 0.3, 0, H - 0.02, 0, [0.82, 0.82, 0.81]);
  at(trim, 1.6, 0.32, 2.6, 0, H + 0.14, -L * 0.25, [0.78, 0.78, 0.78]);
  at(trim, 1.4, 0.26, 1.6, 0, H + 0.12, L * 0.12, [0.78, 0.78, 0.78]);
  at(trim, W + 0.02, 0.08, L, 0, yt, 0, dark);
  // windows: a long band each side with pillars, the door on the right, windscreen, rear window
  for (const s of [-1, 1]) {
    at(glass, 0.04, 1.1, L - 3.4, s * (W / 2 + 0.01), 2.05, -0.8, [0.02, 0.025, 0.03]);
    for (let k = 0; k < 6; k++) at(trim, 0.05, 1.12, 0.1, s * (W / 2 + 0.02), 2.05, -L / 2 + 1.0 + k * 1.62, dark);
  }
  at(glass, 0.05, 2.3, 1.0, -(W / 2 + 0.02), 1.5, L / 2 - 1.4, [0.02, 0.025, 0.03]);
  at(glass, W - 0.15, 1.75, 0.04, 0, 1.8, L / 2 + 0.01, [0.02, 0.025, 0.03]);
  at(glass, W - 0.4, 0.9, 0.04, 0, 2.25, -L / 2 - 0.01, [0.02, 0.025, 0.03]);
  // the destination sign, lamps, bumpers
  at(heads, W - 0.6, 0.28, 0.05, 0, H - 0.3, L / 2 + 0.02, [1, 0.62, 0.12]);
  for (const s of [-1, 1]) {
    at(heads, 0.42, 0.18, 0.05, s * (W / 2 - 0.35), 0.62, L / 2 + 0.03, [1, 0.96, 0.88]);
    at(tails, 0.22, 0.42, 0.05, s * (W / 2 - 0.2), 0.95, -L / 2 - 0.03, [0.85, 0.03, 0.02]);
  }
  at(trim, W, 0.3, 0.2, 0, 0.4, L / 2 + 0.05, dark);
  at(trim, W, 0.3, 0.2, 0, 0.4, -L / 2 - 0.05, dark);
  return { body: mergeColored(body), trim: mergeColored(trim), glass: mergeColored(glass), heads: mergeColored(heads), tails: mergeColored(tails) };
}

export function hasKit(type: CarType): boolean {
  const v = VARIANTS[type];
  return !!v && v.every((id) => kit.has(id));
}

/**
 * The kit bodies carry their number plates and exhaust tips as little boxes inside the body mesh, so
 * they took the paint colour (the exhausts hung under the rear bumper like painted blocks). Move them
 * into the trim: plates off-white, pipes dark metal.
 */
function splitSmallParts(parts: Parts) {
  const g = parts.body.index ? parts.body.toNonIndexed() : parts.body;
  const p = g.getAttribute('position');
  const nt = p.count / 3;
  const parent = new Int32Array(nt);
  for (let t = 0; t < nt; t++) parent[t] = t;
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const owner = new Map<string, number>();
  for (let t = 0; t < nt; t++)
    for (let j = 0; j < 3; j++) {
      const i = t * 3 + j;
      const k = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4);
      const o = owner.get(k);
      if (o === undefined) owner.set(k, t);
      else parent[find(t)] = find(o);
    }
  const comps = new Map<number, { tris: number[]; b: THREE.Box3 }>();
  const v = new THREE.Vector3();
  for (let t = 0; t < nt; t++) {
    const r = find(t);
    let c = comps.get(r);
    if (!c) comps.set(r, (c = { tris: [], b: new THREE.Box3() }));
    c.tris.push(t);
    for (let j = 0; j < 3; j++) c.b.expandByPoint(v.fromBufferAttribute(p, t * 3 + j));
  }
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const plates: number[] = [], pipes: number[] = [], keep: number[] = [];
  const size = new THREE.Vector3(), mid = new THREE.Vector3();
  for (const c of comps.values()) {
    c.b.getSize(size);
    c.b.getCenter(mid);
    const end = Math.abs(mid.z) > Math.max(-bb.min.z, bb.max.z) - 0.2;
    if (c.tris.length <= 24 && end && size.x > 0.3 && size.x < 0.9 && size.z < 0.1) plates.push(...c.tris);
    else if (c.tris.length <= 24 && end && size.x < 0.16 && size.y < 0.16 && c.b.min.y < bb.min.y + 0.2) pipes.push(...c.tris);
    else keep.push(...c.tris);
  }
  if (!plates.length && !pipes.length) return;
  const pick = (tris: number[]) => {
    const out = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) {
      const a = g.getAttribute(name);
      const arr = new Float32Array(tris.length * 3 * a.itemSize);
      tris.forEach((t, k) => {
        for (let j = 0; j < 3; j++) for (let c = 0; c < a.itemSize; c++) arr[(k * 3 + j) * a.itemSize + c] = a.getComponent(t * 3 + j, c);
      });
      out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
    }
    return out;
  };
  parts.body = pick(keep);
  const trim = [];
  if (plates.length) trim.push(withColor(pick(plates), [0.9, 0.9, 0.84]));
  // up into the curve of the rear valance (they sat below it) and a little in
  if (pipes.length) trim.push(withColor(pick(pipes).translate(0, 0.1, 0.05), [0.16, 0.16, 0.17]));
  if (parts.trim) trim.push(withColor(parts.trim, null));
  parts.trim = mergeColored(trim);
}

function withColor(g: THREE.BufferGeometry, rgb: [number, number, number] | null, lampUv = false): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  const n = out.getAttribute('position').count;
  // the lamps' own coordinates from Blender (tools/palmera/cars_lamps.py): across/up 0..1 and size in m
  if (lampUv && out.getAttribute('uv') && out.getAttribute('uv1')) {
    const a = out.getAttribute('uv'), b = out.getAttribute('uv1');
    const l = new Float32Array(n * 4);
    // the glTF exporter stores every v as 1 - v (both sets); undo it so 0 = bottom and the height is the height
    for (let i = 0; i < n; i++) l.set([a.getX(i), 1 - a.getY(i), b.getX(i), 1 - b.getY(i)], i * 4);
    out.setAttribute('lampUv', new THREE.BufferAttribute(l, 4));
  }
  if (rgb || !out.getAttribute('color')) {
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set(rgb ?? [1, 1, 1], i * 3);
    out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  } else {
    // glTF colours may be normalised shorts or have 4 components: make them plain rgb floats
    const src = out.getAttribute('color');
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([src.getX(i), src.getY(i), src.getZ(i)], i * 3);
    out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'color', 'lampUv'].includes(k)) out.deleteAttribute(k);
  return out;
}

/** a wheel: tyre with rounded shoulders and a five-spoke alloy, axis along x, centred */
/** rim styles: twin five-spoke alloy, a ten-spoke for saloons, a pressed steel wheel behind a slotted
 * trim for working vans, pickups and police cars, a dark seven Y-spoke for the sports cars (every car in
 * town had the same twin five-spoke, the one thing that most gave the traffic away as copies) */
export type RimStyle = 'twin' | 'ten' | 'steel' | 'sport';
export function alloyWheel(r: number, w: number, style: RimStyle = 'twin'): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const hw = w / 2;
  // tyre: a lathe of the profile around y, turned to the x axis
  // (two grooves running round the tread)
  const gd = 0.007;
  const prof = [
    new THREE.Vector2(r * 0.7, -hw), new THREE.Vector2(r * 0.93, -hw), new THREE.Vector2(r * 0.99, -hw * 0.8),
    new THREE.Vector2(r, -hw * 0.4), new THREE.Vector2(r, -hw * 0.24), new THREE.Vector2(r - gd, -hw * 0.22), new THREE.Vector2(r - gd, -hw * 0.12),
    new THREE.Vector2(r, -hw * 0.1), new THREE.Vector2(r, hw * 0.1), new THREE.Vector2(r - gd, hw * 0.12), new THREE.Vector2(r - gd, hw * 0.22),
    new THREE.Vector2(r, hw * 0.24), new THREE.Vector2(r, hw * 0.4), new THREE.Vector2(r * 0.99, hw * 0.8),
    new THREE.Vector2(r * 0.93, hw), new THREE.Vector2(r * 0.7, hw),
  ];
  const tyre = new THREE.LatheGeometry(prof, 32);
  // rubber is nearly black (0.035 was a dark grey: a low sun on the sidewall lit it up tan, brighter than
  // the paint beside it)
  parts.push(paint(tyre, [0.017, 0.017, 0.018]));
  // raised lettering on the outer sidewall: two words of block letters round the bead, opposite each
  // other, a shade lighter than the rubber (a tyre read as a plain black ring)
  for (const a0 of [0.4, 0.4 + Math.PI]) {
    let a = a0;
    for (let k = 0; k < 9; k++) {
      const tall = k % 3 === 1 ? 0.024 : 0.03;
      const L = new THREE.BoxGeometry(r * 0.03, 0.004, tall);
      L.translate(0, -hw - 0.001, r * 0.835);
      L.rotateY(a);
      parts.push(paint(L, [0.04, 0.04, 0.042]));
      a += k === 4 ? 0.16 : 0.07;
    }
  }
  // inside the rim: a dark barrel you see through the spokes, and the brake disc in the middle with
  // its hub (there used to be a flat black disc 3 cm behind the spokes, so the wheel read as a white
  // star stuck on a black plate)
  const barrel = new THREE.CylinderGeometry(r * 0.66, r * 0.66, w * 0.9, 28, 1, true);
  parts.push(paint(barrel, [0.05, 0.05, 0.052]));
  // the disc is dull cast iron in the shade of the wheel arch (it was coloured just above the wheel
  // shader's metal threshold, so it shone pale grey and filled every gap between the spokes - the wheel
  // read as a solid grey dish)
  const disc = new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.028, 28);
  parts.push(paint(disc, [0.075, 0.072, 0.07]));
  const bell = new THREE.CylinderGeometry(r * 0.24, r * 0.24, w * 0.6, 14);
  parts.push(paint(bell, [0.08, 0.08, 0.085]));
  // the face is on +x (s = -1 once turned); the inside of the wheel, toward the car, is the dark back of
  // the rim - spokes on both faces meant the far set showed pale grey through every gap
  {
    const back = new THREE.CircleGeometry(r * 0.66, 28);
    back.rotateX(Math.PI / 2);
    back.translate(0, hw * 0.45, 0);
    parts.push(paint(back, [0.03, 0.03, 0.032]));
  }
  for (const s of [-1]) {
    const face = hw - 0.03;
    // the polished lip round the outside of the rim
    const lip = new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.03, 32, 1, true);
    lip.translate(0, s * face, 0);
    parts.push(paint(lip, [0.82, 0.83, 0.85]));
    const lipFace = new THREE.RingGeometry(r * 0.63, r * 0.7, 32);
    lipFace.rotateX(s > 0 ? -Math.PI / 2 : Math.PI / 2);
    lipFace.translate(0, s * (face + 0.015), 0);
    parts.push(paint(lipFace, [0.8, 0.81, 0.83]));
    const spokeCol: [number, number, number] = style === 'sport' ? [0.3, 0.305, 0.32] : [0.7, 0.71, 0.73];
    if (style === 'twin') {
      // five twin spokes, dished: proud at the hub, sinking toward the rim
      for (let k = 0; k < 5; k++)
        for (const t of [-1, 1]) {
          const sp = new THREE.BoxGeometry(r * 0.075, 0.03, r * 0.5);
          sp.rotateX(s * 0.22);
          sp.translate(0, s * (face - 0.008), r * 0.42);
          sp.rotateY((k / 5) * Math.PI * 2 + t * 0.11);
          parts.push(paint(sp, spokeCol));
        }
    } else if (style === 'ten') {
      // ten slim straight spokes, a little dished
      for (let k = 0; k < 10; k++) {
        const sp = new THREE.BoxGeometry(r * 0.05, 0.026, r * 0.5);
        sp.rotateX(s * 0.16);
        sp.translate(0, s * (face - 0.006), r * 0.42);
        sp.rotateY((k / 10) * Math.PI * 2);
        parts.push(paint(sp, spokeCol));
      }
    } else if (style === 'sport') {
      // seven Y-spokes in dark gunmetal: a stem from the hub that forks toward the rim
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const st = new THREE.BoxGeometry(r * 0.07, 0.028, r * 0.24);
        st.rotateX(s * 0.18);
        st.translate(0, s * (face - 0.004), r * 0.3);
        st.rotateY(a);
        parts.push(paint(st, spokeCol));
        for (const t of [-1, 1]) {
          const br = new THREE.BoxGeometry(r * 0.045, 0.026, r * 0.24);
          br.rotateY(t * 0.32);
          br.translate(t * r * 0.035, s * (face - 0.012), r * 0.52);
          br.rotateY(a);
          parts.push(paint(br, spokeCol));
        }
      }
    } else {
      // a pressed steel wheel behind a slotted trim: a near-flat silver dish across the whole rim with a
      // ring of dark cooling slots and a raised centre
      const dish = new THREE.CylinderGeometry(r * 0.62, r * 0.66, 0.02, 32);
      dish.translate(0, s * (face - 0.012), 0);
      parts.push(paint(dish, [0.6, 0.61, 0.63]));
      for (let k = 0; k < 12; k++) {
        const sl = new THREE.BoxGeometry(r * 0.07, 0.004, r * 0.16);
        sl.translate(0, s * (face - 0.001), r * 0.45);
        sl.rotateY((k / 12) * Math.PI * 2);
        parts.push(paint(sl, [0.04, 0.04, 0.045]));
      }
      const ring = new THREE.TorusGeometry(r * 0.32, r * 0.018, 6, 28);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, s * (face + 0.0), 0);
      parts.push(paint(ring, [0.72, 0.73, 0.75]));
    }
    const hub = new THREE.CylinderGeometry(r * 0.2, r * 0.22, 0.05, 16);
    hub.translate(0, s * (face + 0.005), 0);
    parts.push(paint(hub, style === 'sport' ? [0.32, 0.33, 0.345] : [0.68, 0.69, 0.71]));
    // the centre cap and five wheel nuts
    const cap = new THREE.CylinderGeometry(r * 0.09, r * 0.09, 0.02, 12);
    cap.translate(0, s * (face + 0.035), 0);
    parts.push(paint(cap, [0.12, 0.12, 0.13]));
    for (let k = 0; k < 5; k++) {
      const nut = new THREE.CylinderGeometry(r * 0.03, r * 0.03, 0.03, 6);
      nut.translate(r * 0.145 * Math.cos((k / 5) * Math.PI * 2 + 0.31), s * (face + 0.028), r * 0.145 * Math.sin((k / 5) * Math.PI * 2 + 0.31));
      parts.push(paint(nut, [0.55, 0.56, 0.58]));
    }
  }
  const g = mergeColored(parts);
  g.rotateZ(Math.PI / 2);
  return g;
}

function paint(g: THREE.BufferGeometry, rgb: [number, number, number]) {
  return withColor(g, rgb);
}

function mergeColored(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], luv: number[] = [];
  const anyLamp = list.some((g) => !!g.getAttribute('lampUv'));
  for (let g of list) {
    if (g.index) g = g.toNonIndexed();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color'), l = g.getAttribute('lampUv');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.getX(i), c.getY(i), c.getZ(i));
      if (anyLamp) luv.push(l ? l.getX(i) : 0, l ? l.getY(i) : 0, l ? l.getZ(i) : 0, l ? l.getW(i) : 0);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (anyLamp) out.setAttribute('lampUv', new THREE.Float32BufferAttribute(luv, 4));
  out.computeBoundingSphere();
  return out;
}

export interface KitModel {
  /** groups: 0 paint, 1 trim/detail, 2 lamps, 3 glass */
  geo: THREE.BufferGeometry;
  wheels: THREE.Vector3[];
  wheelR: number;
  roofY: number;
  /** where the driver sits (passenger: mirror x) */
  seat: THREE.Vector3;
  /** the tail lamps: height, half-spread and rear face (for the brake/indicator glows) */
  tail: { y: number; x: number; z: number } | null;
  /** a wheel of its own (the Blender motorbike's), else the alloy wheel */
  wheelGeo?: THREE.BufferGeometry;
  /** the decimated version for cars further than ~55 m (same groups) */
  lodGeo?: THREE.BufferGeometry;
}

/** one car geometry from its part groups (0 paint, 1 trim/detail, 2 lamps, 3 glass), scaled to the spec */
function assemble(groups: (THREE.BufferGeometry | null)[], sx: number, sy: number, m4: THREE.Matrix4): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const pos: number[] = [], nor: number[] = [], col: number[] = [], luv: number[] = [];
  let start = 0;
  groups.forEach((g, gi) => {
    if (!g) return;
    const pp = g.getAttribute('position'), nn = g.getAttribute('normal'), cc = g.getAttribute('color'), ll = g.getAttribute('lampUv');
    for (let i = 0; i < pp.count; i++) {
      pos.push(pp.getX(i), pp.getY(i), pp.getZ(i));
      nor.push(nn.getX(i), nn.getY(i), nn.getZ(i));
      col.push(cc.getX(i), cc.getY(i), cc.getZ(i));
      if (ll) luv.push(ll.getX(i), ll.getY(i), ll.getZ(i) * sx, ll.getW(i) * sy);
      else luv.push(0, 0, 0, 0);
    }
    geo.addGroup(start, pp.count, gi);
    start += pp.count;
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('lampUv', new THREE.Float32BufferAttribute(luv, 4));
  geo.applyMatrix4(m4);
  geo.computeBoundingSphere();
  return geo;
}

/** the front bottom edge of the windscreen (model space): the glass's frontmost points, lowest of them */
function screenBase(glass: THREE.BufferGeometry | undefined): { y: number; z: number; hw: number } | null {
  if (!glass) return null;
  const p = glass.getAttribute('position');
  let zMax = -Infinity;
  for (let i = 0; i < p.count; i++) zMax = Math.max(zMax, p.getZ(i));
  let y = Infinity, hw = 0;
  for (let i = 0; i < p.count; i++)
    if (p.getZ(i) > zMax - 0.08) {
      y = Math.min(y, p.getY(i));
      hw = Math.max(hw, Math.abs(p.getX(i)));
    }
  return Number.isFinite(y) ? { y, z: zMax, hw } : null;
}

const cache = new Map<string, KitModel>();

/** 5x7 block letters for painted lettering (rows top to bottom, '1' = ink) */
const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
};

/** calls ink(u, v) for every inked cell of a word in GLYPHS: u across from the word's centre (left to
 *  right as read), v down from its top, both at a cell's centre, for cells px wide */
function eachInk(word: string, px: number, ink: (u: number, v: number) => void) {
  const width = word.length * 6 * px - px;
  for (let li = 0; li < word.length; li++) {
    const g = GLYPHS[word[li]];
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 5; c++) if (g[r][c] === '1') ink(li * 6 * px + c * px + px / 2 - width / 2, r * px + px / 2);
  }
}

export function kitModel(type: CarType, spec: CarSpec, variant: number): KitModel | null {
  const ids = VARIANTS[type];
  if (!ids || !hasKit(type)) return null;
  const id = ids[variant % ids.length];
  const key = type + ':' + id;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = kit.get(id)!, b = BODY[id];
  const sx = spec.wid / b.W, sy = spec.hgt / b.H, sz = spec.len / b.L;
  const m4 = new THREE.Matrix4().makeScale(sx, sy, sz);
  const body = withColor(p.body, null);
  const glass = withColor(p.glass, [0.02, 0.025, 0.03]);
  const heads = withColor(p.heads, [1, 0.96, 0.88], true);
  const tails = withColor(p.tails, [0.85, 0.03, 0.02], true);
  const extra: THREE.BufferGeometry[] = [];
  if (type === 'taxi') {
    // the roof sign: a cream housing lit from inside (it glows with the lamps at night) on a black
    // plinth, TAXI in black on its front and back (it was a blank box, dark from the front)
    const sign = new THREE.BoxGeometry(0.62, 0.2, 0.26);
    // (centred on z = 0: the lamp shader blacks out faces turned toward the car's centre - lamp
    // housings inside the body - and set 15 cm back the sign's front face was one of them)
    sign.translate(0, b.H + 0.135, 0);
    extra.push(withColor(sign, [1, 0.93, 0.7]));
    const ink: [number, number, number] = [0.02, 0.02, 0.02];
    for (const f of [1, -1])
      eachInk('TAXI', 0.021, (u, v) => {
        const q = new THREE.BoxGeometry(0.02, 0.02, 0.006);
        q.translate(f * u, b.H + 0.135 + 0.074 - v, f * 0.132);
        extra.push(withColor(q, ink));
      });
  }
  const lamps = extra.length ? mergeColored([heads, tails, ...extra]) : mergeColored([heads, tails]);
  // a cabin behind the glass: tub, dash, seat backs, headlining (so the see-through glass shows a car, not a hollow shell)
  const cab: THREE.BufferGeometry[] = [];
  const cw = b.W * 0.8;
  // where the windscreen meets the body, from the glass itself: the dash sits under it and the wheel
  // behind it (placed by fixed fractions of the height, the dash came up through the bonnet of the
  // low cars)
  const screen = screenBase(p.glass);
  const belt = screen ? Math.min(b.H * 0.6, screen.y - 0.2) : b.H * 0.6;
  // the cabin's back: the rearmost glass. The tub and headliner were sized by fractions of the car's
  // length, and on the pickup (a long car, a short cab) the headliner stuck out a metre behind the cab
  // over the bed as a grey plank
  p.glass.computeBoundingBox();
  const cabBack = p.glass.boundingBox ? p.glass.boundingBox.min.z + 0.04 : -b.L;
  // a span [z0, z1] clipped at the cabin's back: [centre, length]
  const clipZ = (z0: number, z1: number): [number, number] => {
    const a = Math.max(z0, cabBack);
    return [(a + z1) / 2, Math.max(0.1, z1 - a)];
  };
  const boxAt = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => {
    const q = new THREE.BoxGeometry(w, h, d);
    q.translate(x, y, z);
    cab.push(withColor(q, c));
  };
  if (interior.has('seat') && id !== 'bus' && id !== 'bike') {
    // the modelled cabin: seats low enough that back and headrest clear the headliner (shortened in
    // the low cars), a floor and door cards, dash, wheel on the driver's side (+x), console, bench
    const tint = type === 'taxi' ? TRIMS[1] : type === 'police' ? TRIMS[0] : TRIMS[(id.length * 7 + id.charCodeAt(0)) % TRIMS.length];
    const yC = Math.max(0.42, b.H - 0.98);
    const k = Math.min(1, Math.max(0.6, (b.H - 0.1 - yC) / 0.9));
    const floorY = yC - 0.3 * k;
    const dashZ = screen ? Math.min(b.L * 0.16 - 0.2, screen.z - 0.3) : b.L * 0.16 - 0.2;
    const zF = -b.L * 0.05;
    const [tc, tl] = clipZ(-b.L * 0.27, b.L * 0.15);
    boxAt(cw, 0.06, tl, 0, floorY, tc, [tint[0] * 0.5, tint[1] * 0.5, tint[2] * 0.5]);
    for (const sx of [-1, 1]) boxAt(0.05, belt - 0.03 - floorY, tl, sx * (cw / 2 + 0.02), (belt - 0.03 + floorY) / 2, tc, [tint[0] * 0.7, tint[1] * 0.7, tint[2] * 0.7]);
    const parts = [
      cabinPart('seat', cw * 0.25, yC, zF, [1, k, 1], tint),
      cabinPart('seat', -cw * 0.25, yC, zF, [1, k, 1], tint),
      cabinPart('dash', 0, belt + 0.09, dashZ, [cw / 1.5, 1, 1], tint),
      cabinPart('wheel', cw * 0.25, belt + 0.02, dashZ - 0.12, [1, 1, 1], tint),
      cabinPart('console', 0, yC + 0.02 * k, dashZ, [1, k, 1], tint),
      NO_BENCH.has(id) ? null : cabinPart('bench', 0, yC + 0.02, zF - 0.85, [(cw * 0.88) / 1.3, k, 1], tint),
    ];
    for (const g of parts) if (g) cab.push(g);
  } else {
    boxAt(cw, belt - 0.3, b.L * 0.42, 0, 0.3 + (belt - 0.3) / 2, -b.L * 0.06, [0.05, 0.05, 0.055]);
    boxAt(cw, 0.14, 0.4, 0, belt + 0.02, b.L * 0.16, [0.03, 0.03, 0.032]);
    for (const sx of [-1, 1]) boxAt(cw * 0.38, 0.62, 0.12, sx * cw * 0.25, belt + 0.12, -b.L * 0.05, [0.09, 0.08, 0.075]);
  }
  // headliner: kept inside the roof (it used to poke out through the raked windscreen)
  // (dark: on the SUVs and the pickup it shows through a glass sunroof, and a light one read as a grey panel)
  {
    const [hc, hl] = clipZ(-b.L * 0.2, b.L * 0.02);
    boxAt(cw * 0.8, 0.03, hl, 0, b.H - 0.18, hc, [0.12, 0.12, 0.115]);
  }
  // livery and roof gear: kept out of the cabin's shade (below)
  const livery: THREE.BufferGeometry[] = [];
  if (type === 'taxi') {
    const base = new THREE.BoxGeometry(0.66, 0.035, 0.3);
    base.translate(0, b.H + 0.018, 0);
    livery.push(withColor(base, [0.03, 0.03, 0.03]));
    // a black checker band along both sides at door-handle height, two rows of squares, each square on
    // the body's side as measured at its own station (the flanks curve in toward the ends)
    const pos = p.body.getAttribute('position');
    const yb = b.H * 0.56, sq = 0.05;
    for (let k = 0; k < 44; k++) {
      const zc = -b.L * 0.31 + (k + 0.5) * sq;
      let hw = 0;
      for (let i = 0; i < pos.count; i++)
        if (Math.abs(pos.getY(i) - yb) < 0.06 && Math.abs(pos.getZ(i) - zc) < 0.06) hw = Math.max(hw, Math.abs(pos.getX(i)));
      if (!hw) continue;
      for (let r = 0; r < 2; r++) {
        if ((k + r) % 2) continue;
        for (const sd of [-1, 1]) {
          const q = new THREE.BoxGeometry(0.006, sq, sq);
          q.translate(sd * (hw + 0.003), yb + (r - 0.5) * sq, zc);
          livery.push(withColor(q, [0.03, 0.03, 0.03]));
        }
      }
    }
  }
  if (type === 'ambulance') {
    // a red stripe painted round the lower body, above the wheel arches and under the shoulder line. It
    // was a 3 cm slab hung off the measured width (the mirrors') above the belt, where the box is narrower,
    // and darkened like the cabin: now it sits on the body's own side at that height
    const pos = p.body.getAttribute('position');
    let hw = 0, zMin = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), z = pos.getZ(i);
      if (y > 0.86 && y < 1.02 && Math.abs(z) < b.L * 0.3) hw = Math.max(hw, Math.abs(pos.getX(i)));
      if (y > 0.86 && y < 1.02 && Math.abs(pos.getX(i)) < 0.5) zMin = Math.min(zMin, z);
    }
    if (!hw) hw = b.W / 2;
    if (!Number.isFinite(zMin)) zMin = -b.L / 2;
    const lv = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => {
      const q = new THREE.BoxGeometry(w, h, d);
      q.translate(x, y, z);
      livery.push(withColor(q, c));
    };
    const RED: [number, number, number] = [0.72, 0.05, 0.06];
    for (const sd of [-1, 1]) lv(0.008, 0.15, b.L * 0.7, sd * (hw + 0.003), 0.94, -b.L * 0.09, RED);
    lv(hw * 1.6, 0.15, 0.008, 0, 0.94, zMin - 0.003, RED);
    // AMBULANCE in red block letters along both upper sides, and a blue six-armed star of life behind
    // the cab (it was a white van with a stripe), laid on the side as measured up there; each side reads
    // left to right from outside it
    {
      let hu = 0;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), z = pos.getZ(i);
        if (y > 1.3 && y < 1.6 && Math.abs(z) < b.L * 0.25) hu = Math.max(hu, Math.abs(pos.getX(i)));
      }
      if (hu < 0.5) hu = hw;
      const word = 'AMBULANCE', px = 0.036, yTop = 1.62, zc = -b.L * 0.1;
      const width = word.length * 6 * px - px;
      for (const sd of [-1, 1]) {
        for (let li = 0; li < word.length; li++) {
          const g = GLYPHS[word[li]];
          for (let r = 0; r < 7; r++)
            for (let c = 0; c < 5; c++) {
              if (g[r][c] !== '1') continue;
              const u = li * 6 * px + c * px + px / 2 - width / 2;
              lv(0.006, px * 0.96, px * 0.96, sd * (hu + 0.004), yTop - r * px - px / 2, zc - sd * u, RED);
            }
        }
        // the star of life: three blue bars crossing at 60 degrees
        for (let k = 0; k < 3; k++) {
          const q = new THREE.BoxGeometry(0.006, 0.4, 0.12);
          q.rotateX((k * Math.PI) / 3);
          q.translate(sd * (hu + 0.005), 1.5, zc - width / 2 - 0.4);
          livery.push(withColor(q, [0.06, 0.24, 0.72]));
        }
      }
    }
    // the light bar: a white housing with red lenses at each end
    lv(b.W * 0.62, 0.09, 0.3, 0, b.H + 0.045, b.L * 0.12, [0.88, 0.88, 0.86]);
    for (const sd of [-1, 1]) lv(b.W * 0.14, 0.1, 0.31, sd * b.W * 0.24, b.H + 0.05, b.L * 0.12, [0.8, 0.04, 0.04]);
  }
  // wipers parked along the foot of the windscreen: two black arms, the driver's a little higher where
  // it lies over the passenger's (no car looked like it had any)
  if (screen && id !== 'bus' && id !== 'bike' && screen.hw > 0.3) {
    const L = screen.hw * 0.86;
    for (const [sx, dy] of [[-1, 0], [1, 0.012]] as [number, number][]) {
      const q = new THREE.BoxGeometry(L, 0.018, 0.028);
      q.rotateZ(sx * 0.035);
      q.translate(sx * screen.hw * 0.46, screen.y + 0.035 + dy, screen.z - 0.05);
      cab.push(withColor(q, [0.05, 0.05, 0.055]));
      const piv = new THREE.CylinderGeometry(0.018, 0.022, 0.03, 8);
      piv.translate(sx * screen.hw * 0.86, screen.y + 0.03, screen.z - 0.035);
      cab.push(withColor(piv, [0.05, 0.05, 0.055]));
    }
  }
  // a cabin under a roof is in shade: seen through the glass by day it's dark, not lit like the paint
  // outside (the seats glowed in full sun and the side windows read as open frames)
  if (id !== 'bus' && id !== 'bike')
    for (const g of cab) {
      const c = g.getAttribute('color');
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.42, c.getY(i) * 0.42, c.getZ(i) * 0.42);
    }
  cab.push(...livery);
  const detail = (id === 'bus' || id === 'bike') && p.trim ? p.trim : p.trim ? mergeColored([...cab, p.trim]) : mergeColored(cab);
  const geo = assemble([body, detail, lamps, glass], sx, sy, m4);
  // the distance version (tools/palmera/cars_lod.py): decimated body, glass, lamps and trim, no cabin
  let lodGeo: THREE.BufferGeometry | undefined;
  const lp = kitLod.get(id);
  if (lp && lp.body && lp.glass && lp.heads && lp.tails) {
    const lh = withColor(lp.heads, [1, 0.96, 0.88], true), lt = withColor(lp.tails, [0.85, 0.03, 0.02], true);
    const lamps2 = extra.length ? mergeColored([lh, lt, ...extra.map((g) => g.clone())]) : mergeColored([lh, lt]);
    lodGeo = assemble([withColor(lp.body, null), lp.trim ? mergeColored([lp.trim]) : null, lamps2, withColor(lp.glass, [0.02, 0.025, 0.03])], sx, sy, m4);
  }
  const wx = (b.W / 2 - 0.12) * sx, wz = (b.wb / 2) * sz, r = b.r * sy;
  const wheels = id === 'bike' ? [new THREE.Vector3(0, r, wz), new THREE.Vector3(0, r, -wz)] : [new THREE.Vector3(wx, r, wz), new THREE.Vector3(-wx, r, wz), new THREE.Vector3(wx, r, -wz), new THREE.Vector3(-wx, r, -wz)];
  const seat = id === 'bike' ? new THREE.Vector3(0, 0.58, -0.18) : id === 'bus' ? new THREE.Vector3(0.7, 1.05, b.L / 2 - 1.5) : new THREE.Vector3(b.W * 0.2 * sx, b.H * sy - 1.36, -b.L * 0.07 * sz);
  // where the tail lamps really are (the glows used to sit at a fixed 42% of the height, below them)
  let tail: { y: number; x: number; z: number } | null = null;
  if (p.tails && id !== 'bike') {
    p.tails.computeBoundingBox();
    const tb = p.tails.boundingBox!;
    // (the lamp band near the top of the red parts: the box's middle fell between the lamps and the bumper
    // reflectors, and the brake glows hung on the bumper under the lamps)
    if (Number.isFinite(tb.min.y)) tail = { y: Math.max((tb.min.y + tb.max.y) / 2, tb.max.y - 0.07) * sy, x: Math.max(0.2, (tb.max.x - (tb.max.x - Math.max(0, tb.min.x)) * 0.25) * sx * 0.92), z: tb.min.z * sz };
  }
  const out: KitModel = { geo, wheels, wheelR: r, roofY: b.H * sy, seat, tail, lodGeo };
  const ow = ownWheel.get(id);
  if (ow) out.wheelGeo = ow;
  cache.set(key, out);
  return out;
}
