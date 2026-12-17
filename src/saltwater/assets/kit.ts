import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { LITE } from '../lite/lite';
import { grab, drop, picture, inFrame, type PackFile } from './grab';

/**
 * The kits (cars, buildings, props): modelled in Kiln, converted by tools/saltwater/kiln2swk.mjs and packed for the
 * web by tools/saltwater/pack.mjs. Every object's vertices come quantised and meshopt-compressed in one stream
 * (position, uv, uv1, colour (tint, roughness), mat (layer, metal, flags, light group), normal), with its baked AO
 * beside it. The full car bodies arrive behind the game: until then each car's far version stands in for it.
 * Textures: the scanned sets in two array textures (albedo; normal xy + roughness), one layer per set, first at
 * 512, then at 1024 when those have arrived.
 */

export interface KitObject {
  name: string;
  geometry: THREE.BufferGeometry;
  min: THREE.Vector3;
  max: THREE.Vector3;
  ao: THREE.Texture | null;
  /** [cx, cy, w, d, rot, h] in Blender coords (y north = -z in the game) */
  colliders?: number[][];
  car?: { wheels: number[][]; wr: number; L: number; W: number; H: number; wb: number; seat: number[] };
  light?: number[][];
  lamps?: number[][];
  breakable?: number;
  soft?: number;
  /** seen from both sides */
  two?: number;
  /** one of the imported pieces (sets pack): drawn with their textures */
  set?: boolean;
  tris: number;
  /** geometries that borrow this one's attributes (shareGeometry): they change with it */
  sharers?: THREE.BufferGeometry[];
}

export interface Kit {
  layers: string[];
  objects: Map<string, KitObject>;
}

interface Packed {
  name: string;
  tris: number;
  min: number[];
  max: number[];
  mesh?: { verts: number; idx: number; lo: number[]; ext: number; ul: number[]; us: number[]; v: [number, number]; i: [number, number] };
  ao?: [number, number] | null;
  standin?: string;
  hasAo?: boolean;
  colliders?: number[][];
  car?: KitObject['car'];
  light?: number[][];
  lamps?: number[][];
  breakable?: number;
  soft?: number;
  two?: number;
}
type Header = { kits: Record<string, { layers: string[]; objects: Packed[] }> };

const STRIDE = 28;

/** decode a packed mesh into a geometry (replacing whatever attributes it had) */
function decode(f: PackFile, o: Packed, g: THREE.BufferGeometry) {
  const m = o.mesh!;
  const n = m.verts;
  const raw = new Uint8Array(n * STRIDE);
  MeshoptDecoder.decodeVertexBuffer(raw, n, STRIDE, f.bytes(m.v));
  const idx = new Uint32Array(m.idx);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), m.idx, 4, f.bytes(m.i));
  const u16 = new Uint16Array(raw.buffer), u32 = new Uint32Array(raw.buffer);
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), uv1 = new Uint16Array(n * 2);
  const col = new Uint32Array(n), mat = new Uint32Array(n), nrm = new Uint32Array(n);
  const ps = m.ext / 65535, us = m.us[0] / 65535, vs = m.us[1] / 65535;
  for (let i = 0, a = 0, b = 0; i < n; i++, a += 14, b += 7) {
    pos[i * 3] = m.lo[0] + u16[a] * ps;
    pos[i * 3 + 1] = m.lo[1] + u16[a + 1] * ps;
    pos[i * 3 + 2] = m.lo[2] + u16[a + 2] * ps;
    uv[i * 2] = m.ul[0] + u16[a + 4] * us;
    uv[i * 2 + 1] = m.ul[1] + u16[a + 5] * vs;
    uv1[i * 2] = u16[a + 6];
    uv1[i * 2 + 1] = u16[a + 7];
    col[i] = u32[b + 4];
    mat[i] = u32[b + 5];
    nrm[i] = u32[b + 6];
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nrm.buffer), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col.buffer), 4, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(mat.buffer), 4, false));
  // (16-bit indices where they fit: half the index memory)
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(idx) : idx, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

function borrow(g: THREE.BufferGeometry, from: THREE.BufferGeometry) {
  for (const [k, a] of Object.entries(from.attributes)) g.setAttribute(k, a);
  g.setIndex(from.index);
  g.boundingBox = from.boundingBox;
  g.boundingSphere = from.boundingSphere;
}

/** a geometry of its own (for per-instance attributes) on an object's vertices; it follows when the full body arrives */
export function shareGeometry(ko: KitObject): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  borrow(g, ko.geometry);
  (ko.sharers ??= []).push(g);
  return g;
}

const aoTexture = () => {
  const t = new THREE.Texture();
  t.flipY = false; // (the bitmap is turned as it is decoded)
  t.format = THREE.RedFormat;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
};

async function aoImage(t: THREE.Texture, f: PackFile, at: [number, number]) {
  const bmp = await picture(f, at, true);
  t.dispose();
  t.image = bmp;
  t.needsUpdate = true;
}

/** the kits in a pack */
export async function loadKits(pack: string, keep = false): Promise<Record<string, Kit>> {
  const [f] = await Promise.all([grab(pack), MeshoptDecoder.ready]);
  const out: Record<string, Kit> = {};
  const jobs: Promise<void>[] = [];
  for (const [kname, k] of Object.entries((f.header as unknown as Header).kits)) {
    const kit: Kit = (out[kname] = { layers: k.layers, objects: new Map() });
    for (const o of k.objects) {
      const geometry = new THREE.BufferGeometry();
      if (o.mesh) decode(f, o, geometry);
      const ko: KitObject = {
        name: o.name, geometry, min: new THREE.Vector3().fromArray(o.min), max: new THREE.Vector3().fromArray(o.max), ao: null,
        colliders: o.colliders, car: o.car, light: o.light, lamps: o.lamps, breakable: o.breakable, soft: o.soft, two: o.two, set: kname === 'sets', tris: o.tris,
      };
      if (o.ao) jobs.push(aoImage((ko.ao = aoTexture()), f, o.ao));
      else if (o.hasAo) {
        // unoccluded until its own bake is here
        ko.ao = aoTexture();
        ko.ao.image = WHITE.image;
        (ko.ao as unknown as { isDataTexture: boolean }).isDataTexture = true;
        ko.ao.format = THREE.RGBAFormat;
        ko.ao.needsUpdate = true;
      }
      kit.objects.set(o.name, ko);
    }
    for (const o of k.objects) if (o.standin && kit.objects.has(o.standin)) borrow(kit.objects.get(o.name)!.geometry, kit.objects.get(o.standin)!.geometry);
  }
  // (a building's far version is in a kit of its own)
  if (out.buildings && out.buildings_lod) for (const [n, o] of out.buildings.objects) if (!o.geometry.index) borrow(o.geometry, out.buildings_lod.objects.get(n + '_lod')!.geometry);
  await Promise.all(jobs);
  if (!keep) drop(pack);
  return out;
}

/** the people's short indices, by name: one the light renderer draws everybody with, and a shorter one for the crowd far off */
export async function litePeople(name: string, part: 'skin' | 'hair' | 'skin2' | 'hair2'): Promise<THREE.BufferAttribute | null> {
  const [f] = await Promise.all([grab('folk', true), MeshoptDecoder.ready]);
  const e = (f.header as unknown as { people: Record<string, Record<string, { verts: number; idx: number; i: [number, number] }>> }).people[name]?.[part];
  if (!e) return null;
  const idx = new Uint32Array(e.idx);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), e.idx, 4, f.bytes(e.i));
  const a = new THREE.BufferAttribute(Uint16Array.from(idx), 1);
  a.name = String(e.verts); // (how many vertices it was made for)
  return a;
}

/** (the light renderer) the cars as they start: each its small far version, whole, until the better ones are here */
export function smallCars(cars: Kit, far: Kit) {
  const none = new THREE.BufferGeometry(), v = (T: typeof Float32Array | typeof Uint8Array | typeof Int8Array | typeof Uint16Array, n: number, norm = false) => new THREE.BufferAttribute(new T(3 * n), n, norm);
  for (const [k, a] of [['position', v(Float32Array, 3)], ['normal', v(Int8Array, 4, true)], ['uv', v(Float32Array, 2)], ['uv1', v(Uint16Array, 2, true)], ['color', v(Uint8Array, 4, true)], ['aMat', v(Uint8Array, 4)]] as const) none.setAttribute(k, a);
  none.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1));
  none.computeBoundingBox();
  none.computeBoundingSphere();
  for (const [type, ko] of [...cars.objects]) {
    const small = far.objects.get(type + '_far')!;
    cars.objects.set(type + '_far', small);
    borrow(ko.geometry, small.geometry);
    for (const part of ['_lod', '_lod_glass', '_wheel_lod', '_glass', '_wheel']) {
      const geometry = new THREE.BufferGeometry();
      borrow(geometry, part === '_lod' ? small.geometry : none);
      cars.objects.set(type + part, { name: type + part, geometry, min: ko.min, max: ko.max, ao: null, tris: 0 });
    }
  }
}
/** and the better ones, a car a frame; `ready` is told of each */
export async function nearCars(cars: Kit, ready: (type: string) => void) {
  const [f] = await Promise.all([grab('cars_lite'), MeshoptDecoder.ready]);
  const by = new Map<string, Packed[]>();
  for (const o of (f.header as unknown as Header).kits.cars.objects) {
    const type = o.name.split('_')[0];
    by.set(type, [...(by.get(type) ?? []), o]);
  }
  for (const [type, parts] of by) {
    await inFrame();
    // (whichever of its parts this car hasn't got stay empty)
    for (const o of parts) {
      const ko = cars.objects.get(o.name);
      if (ko) decode(f, o, ko.geometry);
    }
    ready(type);
  }
  drop('cars_lite');
}

/** one car's full body, when it is wanted (the light renderer: only the car you drive is drawn in full) */
const had = new Map<string, Promise<void>>();
export function loadBody(cars: Kit, type: string): Promise<void> {
  let p = had.get(type);
  if (!p) {
    p = (async () => {
      const [f] = await Promise.all([grab('car_' + type), MeshoptDecoder.ready]);
      for (const o of (f.header as unknown as Header).kits.cars.objects) {
        const ko = cars.objects.get(o.name);
        if (ko) await body(f, o, ko);
      }
      drop('car_' + type);
    })().catch(() => void had.delete(type)); // (the far version goes on standing in)
    had.set(type, p);
  }
  return p;
}

async function body(f: PackFile, o: Packed, ko: KitObject) {
  const bmp = o.ao ? await picture(f, o.ao, true) : null;
  await inFrame();
  decode(f, o, ko.geometry);
  for (const s of ko.sharers ?? []) borrow(s, ko.geometry);
  if (bmp && ko.ao) {
    const t = ko.ao;
    t.dispose();
    (t as unknown as { isDataTexture: boolean }).isDataTexture = false;
    t.format = THREE.RedFormat;
    t.image = bmp;
    t.generateMipmaps = true;
    t.needsUpdate = true;
  }
}

/** the full car bodies (or the light renderer's full buildings): each replaces its stand-in wherever it is drawn, one a frame so the game never hitches */
export async function loadBodies(kit: Kit, pack = 'bodies') {
  const [f] = await Promise.all([grab(pack), MeshoptDecoder.ready]);
  for (const o of Object.values((f.header as unknown as Header).kits)[0].objects) {
    const ko = kit.objects.get(o.name);
    if (ko) await body(f, o, ko);
  }
  drop(pack);
}

/** a 1×1 white AO for objects without a bake */
export const WHITE = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

/**
 * The scans as two array textures, written straight into video memory from the decoded images (no copy through a
 * canvas and an array: that was most of a second and 200 MB). `sharpen` swaps in the 1024 set when it has arrived.
 */
export class Scans {
  readonly albedo = new THREE.ExternalTexture() as unknown as THREE.DataArrayTexture;
  readonly normal = new THREE.ExternalTexture() as unknown as THREE.DataArrayTexture;

  /** the cars' own set (made and loaded beside this one) */
  cars!: Scans;
  /** and the street furniture's */
  sets!: Scans;

  constructor(private renderer: THREE.WebGLRenderer) {}

  async load(pack: string, gentle = false) {
    const f = await grab(pack);
    const h = f.header as unknown as { size: number; nsize?: number; layers: string[]; c: [number, number][]; n?: [number, number][] };
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const state = this.renderer.state;
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const make = (srgb: boolean, size = h.size) => {
      const t = gl.createTexture()!;
      state.activeTexture(gl.TEXTURE0);
      state.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(size)) + 1, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, h.layers.length);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(LITE ? 2 : 8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    };
    const pair: [WebGLTexture, [number, number][]][] = [[make(true), h.c]];
    if (h.n) pair.push([make(false, h.nsize), h.n]); // (the light renderer's pack has colour alone)
    const put = (t: WebGLTexture, i: number, bmp: ImageBitmap) => {
      state.activeTexture(gl.TEXTURE0);
      state.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, bmp.width, bmp.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      bmp.close();
    };
    if (gentle)
      for (const [t, at] of pair)
        for (let i = 0; i < at.length; i++) {
          const bmp = await picture(f, at[i]);
          await inFrame();
          put(t, i, bmp);
        }
    else await Promise.all(pair.flatMap(([t, at]) => at.map(async (a, i) => put(t, i, await picture(f, a)))));
    for (const [t] of pair) {
      if (gentle) await inFrame();
      state.activeTexture(gl.TEXTURE0);
      state.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      }
    const ext = [this.albedo, this.normal] as unknown as THREE.ExternalTexture[];
    ext.slice(0, pair.length).forEach((e, i) => {
      const old = e.sourceTexture as WebGLTexture | null;
      e.sourceTexture = pair[i][0];
      if (old) gl.deleteTexture(old);
    });
    drop(pack);
  }
}
