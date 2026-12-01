import * as THREE from 'three';

/**
 * Loads the Blender-built kits (blender/saltwater/lib.py export_kit): one binary per kit with
 * every object's vertex block (position f32, normal i8, uv f32, uv1 u16, colour rgba u8 (tint,
 * roughness), mat u8 (layer, metal, flags, light group)) and its index block, plus a JSON
 * header with bounds, the baked AO image and colliders. Textures: the scanned sets packed into
 * two array textures (albedo; normal xy + roughness), one layer per set.
 */

const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'saltwater/';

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
  tris: number;
}

export interface Kit {
  layers: string[];
  objects: Map<string, KitObject>;
}

interface Header {
  layers: string[];
  objects: {
    name: string;
    verts: number;
    tris: number;
    blocks: Record<string, [number, number]>;
    min: number[];
    max: number[];
    ao: string | null;
    colliders?: number[][];
    car?: KitObject['car'];
    light?: number[][];
    lamps?: number[][];
    breakable?: number;
    soft?: number;
  }[];
}

const texLoader = new THREE.TextureLoader();

export async function loadKit(name: string, onProgress?: (f: number) => void): Promise<Kit> {
  const res = await fetch(BASE + `kits/${name}.swk`);
  const buf = await res.arrayBuffer();
  onProgress?.(0.5);
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'SWK1') throw new Error('bad kit ' + name);
  const hl = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))) as Header;
  const data = 8 + hl;
  const kit: Kit = { layers: header.layers, objects: new Map() };
  const aoLoads: Promise<void>[] = [];
  for (const o of header.objects) {
    const b = o.blocks;
    const g = new THREE.BufferGeometry();
    const at = (k: string) => [data + b[k][0], b[k][1]] as const;
    let [off, len] = at('position');
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, off, len / 4), 3));
    [off, len] = at('normal');
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, off, len), 4, true));
    [off, len] = at('uv');
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, off, len / 4), 2));
    [off, len] = at('uv1');
    g.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(buf, off, len / 2), 2, true));
    [off, len] = at('color');
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf, off, len), 4, true));
    [off, len] = at('mat');
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(buf, off, len), 4, false));
    [off, len] = at('index');
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, off, len / 4), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const ko: KitObject = {
      name: o.name,
      geometry: g,
      min: new THREE.Vector3().fromArray(o.min),
      max: new THREE.Vector3().fromArray(o.max),
      ao: null,
      colliders: o.colliders,
      car: o.car,
      light: o.light,
      lamps: o.lamps,
      breakable: o.breakable,
      soft: o.soft,
      tris: o.tris,
    };
    if (o.ao) {
      aoLoads.push(
        texLoader.loadAsync(BASE + 'kits/ao/' + o.ao).then((t) => {
          t.colorSpace = THREE.NoColorSpace;
          // Blender's UV origin is the image's bottom-left: keep three's default flipY
          t.anisotropy = 4;
          ko.ao = t;
        }),
      );
    }
    kit.objects.set(o.name, ko);
  }
  await Promise.all(aoLoads);
  onProgress?.(1);
  return kit;
}

/** a 1×1 white AO for objects without a bake */
export const WHITE = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

/**
 * Loads every layer's albedo and normal/roughness image into two DataArrayTextures (mipmapped,
 * repeat-wrapped). Layer order follows the kit's `layers` list.
 */
export async function loadLayers(layers: string[], size = 1024, onProgress?: (f: number) => void) {
  const n = layers.length;
  const albedo = new Uint8Array(size * size * 4 * n);
  const nrm = new Uint8Array(size * size * 4 * n);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  let done = 0;
  const load = async (url: string) => {
    const r = await fetch(url);
    const blob = await r.blob();
    return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  };
  const jobs = layers.map(async (name, i) => {
    const [c, nm] = await Promise.all([load(BASE + `tex/${name}_c.webp`), load(BASE + `tex/${name}_n.webp`)]);
    return { i, c, nm };
  });
  for (const j of jobs) {
    const { i, c, nm } = await j;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(c, 0, 0, size, size);
    albedo.set(ctx.getImageData(0, 0, size, size).data, i * size * size * 4);
    ctx.drawImage(nm, 0, 0, size, size);
    nrm.set(ctx.getImageData(0, 0, size, size).data, i * size * size * 4);
    c.close();
    nm.close();
    done++;
    onProgress?.(done / n);
  }
  const mk = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataArrayTexture(data, size, size, n);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { albedo: mk(albedo, true), normal: mk(nrm, false) };
}
