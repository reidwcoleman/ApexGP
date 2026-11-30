// Builds all static city meshes from the CityMap: ground, roads, buildings, props, bridge and docks.
import { decalGeometry, placeDecals, type DecalKind } from './decals';
import * as THREE from 'three';
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, merge, prep } from '../core/geo';
import { Rng, clamp } from '../core/math';
import {
  BEACH,
  SPIT, BRIDGE, CityMap, ISLAND, MAIN, ROAD_HALF, LANE_OFF, SIDEWALK, WATER_Y, bridgeDeckY, groundAt, groundBase, pondShape, regionAt,
  type BuildingSpec, type PropSpec,
} from './map';
import * as T from './textures';
import { addDetail as D } from '../render/detail';
import { addLampLight, bakeLampField, lampHeads as lampHeads_, lampUniforms } from './lamplight';
import { palmKit } from './palms';
import { Grass, moundGeometry, crownGeometry, leafTexture, trunkGeometry, cypressBase, blossomGeometry, hedgeGeometry, placePlants, shrubGeometry, foliageMaterial, foliageGeometry } from './vegetation';
import { furnitureGeometry, placeFurniture, type FurnitureKind, propGeometry } from './furniture';

// ------------------------------------------------------------ simple mesh builder
class MB {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[]) {
    // a-b-c-d counter clockwise when seen from the front
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const [p, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]] as [number[], number[]][]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.uv.push(u[0], u[1]);
    }
  }
  /** horizontal rectangle facing up, world-space uv scaled by rep */
  flat(x0: number, z0: number, x1: number, z1: number, y: number, rep: number) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / rep, -z1 / rep], [x1 / rep, -z1 / rep], [x1 / rep, -z0 / rep], [x0 / rep, -z0 / rep]);
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------ chunking
interface Chunk {
  mesh: THREE.Object3D;
  lod?: THREE.Object3D;
  x: number;
  z: number;
  r: number;
  far: number;
  lodDist: number;
  /** a cheap stand-in drawn only into the shadow map (layer 1), for chunks near enough to be in it */
  shadow?: THREE.InstancedMesh;
}

export class ChunkManager {
  chunks: Chunk[] = [];
  update(cam: THREE.Vector3) {
    for (const c of this.chunks) {
      const d = Math.hypot(cam.x - c.x, cam.z - c.z) - c.r;
      const vis = d < c.far;
      if (c.lod) {
        const near = d < c.lodDist;
        c.mesh.visible = vis && near;
        c.lod.visible = vis && !near;
      } else c.mesh.visible = vis;
      // the sun's shadow box is 70 m either side of you: only chunks reaching into it cast
      if (c.shadow) c.shadow.visible = vis && d < 90;
    }
  }
}

interface Inst {
  m: THREE.Matrix4;
  c?: THREE.Color;
  a?: number[];
}

const CHUNK = 280;

function chunked(
  scene: THREE.Scene, cm: ChunkManager, items: Inst[], geo: THREE.BufferGeometry, mat: THREE.Material,
  opt: { far: number; shadow?: boolean; receive?: boolean; lodGeo?: THREE.BufferGeometry; lodDist?: number; attr?: { name: string; size: number }; shadowGeo?: THREE.BufferGeometry },
) {
  const buckets = new Map<string, Inst[]>();
  const v = new THREE.Vector3();
  for (const it of items) {
    v.setFromMatrixPosition(it.m);
    const k = `${Math.floor(v.x / CHUNK)},${Math.floor(v.z / CHUNK)}`;
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = []));
    b.push(it);
  }
  const out: THREE.InstancedMesh[] = [];
  for (const list of buckets.values()) {
    const make = (g: THREE.BufferGeometry, shared?: THREE.InstancedMesh) => {
      let gg = g;
      if (opt.attr) {
        gg = g.clone();
        const arr = new Float32Array(list.length * opt.attr.size);
        list.forEach((it, i) => it.a && arr.set(it.a, i * opt.attr!.size));
        gg.setAttribute(opt.attr.name, new THREE.InstancedBufferAttribute(arr, opt.attr.size));
      }
      const im = new THREE.InstancedMesh(gg, mat, list.length);
      if (shared) {
        im.instanceMatrix = shared.instanceMatrix;
        if (shared.instanceColor) im.instanceColor = shared.instanceColor;
      } else {
        list.forEach((it, i) => {
          im.setMatrixAt(i, it.m);
          if (it.c) im.setColorAt(i, it.c);
        });
      }
      im.castShadow = !!opt.shadow;
      im.receiveShadow = opt.receive !== false;
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      scene.add(im);
      return im;
    };
    const mesh = make(geo);
    const lod = opt.lodGeo ? make(opt.lodGeo, mesh) : undefined;
    if (lod) lod.castShadow = false;
    // shadows from a cheaper shape: the seen meshes stop casting, a stand-in on layer 1 (which only
    // the sun's shadow camera renders) casts for them
    let shadow: THREE.InstancedMesh | undefined;
    if (opt.shadow && opt.shadowGeo) {
      mesh.castShadow = false;
      shadow = make(opt.shadowGeo, mesh);
      // three's shadow pass tests layers against the main camera, so the camera sees layer 1 too and
      // the stand-in draws nothing on screen: an unlit material with colour and depth writes off that
      // keeps only what shapes the shadow (the leaf alpha cut)
      shadow.material = Array.isArray(mat) ? (mat as THREE.Material[]).map(shadowOnly) : shadowOnly(mat);
      shadow.castShadow = true;
      shadow.receiveShadow = false;
      shadow.layers.set(1);
    }
    const bs = mesh.boundingSphere!;
    cm.chunks.push({ mesh, lod, shadow, x: bs.center.x, z: bs.center.z, r: bs.radius, far: opt.far, lodDist: opt.lodDist ?? 0 });
    out.push(mesh);
  }
  return out;
}

const shadowOnlyCache = new Map<THREE.Material, THREE.Material>();
function shadowOnly(m: THREE.Material): THREE.Material {
  let s = shadowOnlyCache.get(m);
  if (s) return s;
  const src = m as THREE.MeshStandardMaterial;
  s = new THREE.MeshBasicMaterial({ map: src.alphaTest ? src.map : null, alphaTest: src.alphaTest, side: src.side, colorWrite: false, depthWrite: false });
  shadowOnlyCache.set(m, s);
  return s;
}

// ------------------------------------------------------------ building material
export const cityUniforms = {
  uNight: { value: 0 },
  /** the share of windows lit after dark, by the hour: offices, homes, shops */
  uLitOff: { value: 0.35 },
  uLitRes: { value: 0.42 },
  uLitShop: { value: 0.9 },
  uTime: { value: 0 },
  uWind: { value: 1 },
  /** the shop interiors rendered in Blender (tools/palmera/shops.py): an atlas, and whether it's loaded */
  uShops: { value: new THREE.Texture() as THREE.Texture },
  uShopsOn: { value: 0 },
  /** the offices and flats rendered in Blender (tools/palmera/rooms.py) */
  uRooms: { value: new THREE.Texture() as THREE.Texture },
  uRoomsOn: { value: 0 },
  /** shed / warehouse facade bays rendered in Blender (tools/palmera/shed.py): siding | roller door */
  uShed: { value: new THREE.Texture() as THREE.Texture },
  uShedOn: { value: 0 },
};

// the shop atlas: 4 shops x (back wall, wall at x = 0, wall at x = W, floor); until it arrives the
// windows keep their painted interiors
{
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'palmera/';
  new THREE.TextureLoader().load(base + 'shops.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    cityUniforms.uShops.value = t;
    cityUniforms.uShopsOn.value = 1;
  });
  // the upper floors: 2 offices (glass towers) and 2 flats (everything else), same layout
  new THREE.TextureLoader().load(base + 'rooms.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    cityUniforms.uRooms.value = t;
    cityUniforms.uRoomsOn.value = 1;
  });
  new THREE.TextureLoader().load(base + 'shed.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    cityUniforms.uShed.value = t;
    cityUniforms.uShedOn.value = 1;
  });
}

function buildingMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = cityUniforms.uNight;
    sh.uniforms.uLitOff = cityUniforms.uLitOff;
    sh.uniforms.uLitRes = cityUniforms.uLitRes;
    sh.uniforms.uLitShop = cityUniforms.uLitShop;
    sh.uniforms.uTime = cityUniforms.uTime;
    sh.uniforms.uShops = cityUniforms.uShops;
    sh.uniforms.uShopsOn = cityUniforms.uShopsOn;
    sh.uniforms.uRooms = cityUniforms.uRooms;
    sh.uniforms.uRoomsOn = cityUniforms.uRoomsOn;
    sh.uniforms.uShed = cityUniforms.uShed;
    sh.uniforms.uShedOn = cityUniforms.uShedOn;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aStyle;
varying vec3 vBN; varying vec3 vLP; varying vec3 vBS; varying vec2 vStyle; varying vec3 vBW;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 bScale = vec3(1.0);
vec3 bNorm = objectNormal;
vec4 bW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
bScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
bNorm = mat3(instanceMatrix) * objectNormal;
bW = instanceMatrix * bW;
#endif
vBW = (modelMatrix * bW).xyz;
vBN = normalize(bNorm);
vLP = position * bScale;
vBS = bScale;
vStyle = aStyle;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uNight; uniform float uLitOff; uniform float uLitRes; uniform float uLitShop; uniform float uTime; uniform sampler2D uShops; uniform float uShopsOn; uniform sampler2D uRooms; uniform float uRoomsOn; uniform sampler2D uShed; uniform float uShedOn;
varying vec3 vBN; varying vec3 vLP; varying vec3 vBS; varying vec2 vStyle; varying vec3 vBW;
float bhash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
float bvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bhash(vec3(i, 0.0)), bhash(vec3(i + vec2(1.0, 0.0), 0.0)), f.x), mix(bhash(vec3(i + vec2(0.0, 1.0), 0.0)), bhash(vec3(i + vec2(1.0, 1.0), 0.0)), f.x), f.y); }
// a person in a room: a cut-out figure standing at depth zp, centred on x = px, scale sc, legs
// scissoring by amp*sin(w). 0 = missed, 1 = top/arms, 2 = legs, 3 = head
// a figure seen through the window: which part the ray hits (1 top, 2 legs, 3 skin, 4 hair, 5 shoes) and
// a rounded shading for it, lighter in the middle of each limb than at its edge (they were flat cut-outs)
float bPerson(vec3 ro, vec3 rd, float zp, float px, float sc, float w, float amp, float tLim, out float shd) {
  shd = 1.0;
  if (abs(rd.z) < 1e-3) return 0.0;
  float tp = (zp - ro.z) / rd.z;
  if (tp <= 0.0 || tp >= tLim) return 0.0;
  vec3 hp = ro + rd * tp;
  float x = (hp.x - px) / sc, y = hp.y / sc;
  float dx = abs(x);
  float e = length(vec2(x, (y - 1.6) * 0.9)) / 0.105;
  if (e < 1.0) {
    shd = 0.68 + 0.4 * sqrt(1.0 - e * e);
    return (y > 1.615 + dx * dx || (dx > 0.075 && y > 1.57)) ? 4.0 : 3.0;
  }
  if (y > 1.45 && y < 1.53 && dx < 0.045) { shd = 0.75; return 3.0; }
  // torso with sloping shoulders
  float tw = 0.165 - max(0.0, y - 1.34) * 1.25 - max(0.0, 0.95 - y) * 0.3;
  if (y > 0.84 && y < 1.47 && dx < tw) {
    shd = (0.6 + 0.48 * sqrt(max(0.0, 1.0 - (dx / tw) * (dx / tw)))) * (0.88 + 0.2 * (y - 0.84) / 0.63);
    return y < 0.9 ? 2.0 : 1.0;
  }
  // arms hanging a little out from the hips, hands at the end
  float ax = 0.19 + (1.38 - y) * 0.03;
  float ad = abs(dx - ax);
  if (y > 0.82 && y < 1.38 && ad < 0.038) { shd = 0.62 + 0.4 * sqrt(1.0 - (ad / 0.038) * (ad / 0.038)); return y < 0.9 ? 3.0 : 1.0; }
  float sw = sin(w) * amp * (1.0 - y / 0.88);
  float l1 = abs(x - sw), l2 = abs(x + sw);
  float ld = min(l1, l2);
  if (y > 0.0 && y <= 0.88 && ld < 0.062) {
    shd = 0.6 + 0.45 * sqrt(1.0 - (ld / 0.062) * (ld / 0.062));
    return y < 0.06 ? 5.0 : 2.0;
  }
  return 0.0;
}
// a room behind the glass: the ray from the eye carried into a box the size of the window's cell
vec3 bRoom(vec2 pin, vec2 cellSz, float depth, vec3 rd, float seed, float office, out float tHit, out float lampK) {
  vec3 ro = vec3(pin * cellSz, 0.0);
  vec3 bmax = vec3(cellSz, depth);
  vec3 t1 = (vec3(0.0) - ro) / rd, t2 = (bmax - ro) / rd;
  vec3 tf = max(t1, t2);
  float t = min(min(tf.x, tf.y), tf.z);
  vec3 h = ro + rd * t;
  tHit = t;
  // the room's light: a lamp under the ceiling, part way back
  vec3 lp = vec3(cellSz.x * (0.35 + 0.3 * fract(seed * 5.3)), cellSz.y * 0.9, depth * 0.55);
  vec3 dl = h - lp;
  lampK = 1.0 / (1.0 + dot(dl, dl) * 0.32);
  vec3 wall = office > 0.5 ? vec3(0.62, 0.64, 0.66) : mix(vec3(0.78, 0.7, 0.6), vec3(0.62, 0.72, 0.76), step(0.5, fract(seed * 7.1)));
  vec3 col;
  if (t == tf.z) {
    col = wall * 0.85;
    // a picture or a doorway on the back wall
    vec2 q = h.xy / cellSz;
    if (office < 0.5 && abs(q.x - (0.3 + fract(seed * 3.7) * 0.4)) < 0.12 && abs(q.y - 0.55) < 0.12) col = mix(vec3(0.2, 0.3, 0.4), vec3(0.6, 0.35, 0.25), fract(seed * 11.0));
  } else if (t == tf.y) {
    if (rd.y < 0.0) col = office > 0.5 ? vec3(0.32, 0.33, 0.35) : vec3(0.36, 0.24, 0.15) * (0.85 + 0.3 * step(0.5, fract(h.x * 1.5)));
    else {
      col = vec3(0.86, 0.85, 0.82);
      if (office > 0.5) col += vec3(1.2, 1.2, 1.1) * step(abs(fract(h.z * 0.4) - 0.5), 0.12) * step(abs(h.x / cellSz.x - 0.5), 0.3);
    }
  } else {
    col = wall * 0.7;
  }
  // offices and flats modelled and lit in Blender: walls and floor from the rooms atlas (the
  // ceiling stays painted); which of the two kinds by the window's seed
  bool roomAtlas = false;
  if (uRoomsOn > 0.5 && office < 1.5 && !(t == tf.y && rd.y > 0.0)) {
    vec2 uv; float ci;
    if (t == tf.z) { uv = h.xy / cellSz; ci = 0.0; }
    else if (t == tf.x) { uv = vec2(h.z / depth, h.y / cellSz.y); ci = rd.x < 0.0 ? 1.0 : 2.0; }
    else { uv = vec2(h.x / cellSz.x, h.z / depth); ci = 3.0; }
    float row = office > 0.5 ? step(0.5, fract(seed * 4.7)) : 2.0 + step(0.5, fract(seed * 6.1));
    vec2 a = (vec2(ci, 3.0 - row) + clamp(uv, 0.006, 0.994)) / 4.0;
    col = texture2D(uRooms, a).rgb * 1.6;
    roomAtlas = true;
  }
  // furniture silhouettes low in the room (the painted rooms only)
  if (!roomAtlas && office < 1.5 && h.y < cellSz.y * 0.32 && t != tf.y && h.z > depth * 0.35) col *= 0.45;
  // somebody home: about a third of offices and flats have a person in them, a worker standing at a
  // desk or a resident pacing slowly about the room (a silhouette against the lamp at night)
  if (office < 1.5) {
    float sh = bhash(vec3(seed * 23.0, 7.0, 1.0));
    if (sh < 0.36) {
      float k = sh / 0.36;
      float ph = uTime * (0.08 + 0.1 * k) + k * 50.0;
      float u = office > 0.5 ? 0.0 : clamp(sin(ph) * 1.3, -1.0, 1.0);
      float px = cellSz.x * (office > 0.5 ? 0.25 + 0.5 * k : 0.5 + 0.3 * u);
      float sc = min(1.0, cellSz.y / 2.4) * (0.92 + 0.16 * k);
      float pshd;
      float hit = bPerson(ro, rd, depth * (0.3 + 0.35 * k), px, sc, ph * 9.0, office > 0.5 ? 0.0 : 0.15 * smoothstep(0.0, 0.4, 1.0 - abs(u)), t, pshd);
      if (hit > 0.5) {
        vec3 topC = office > 0.5 ? mix(vec3(0.85, 0.86, 0.88), vec3(0.2, 0.24, 0.32), step(0.5, fract(k * 5.3))) : 0.35 + 0.4 * cos(6.2832 * (fract(k * 7.7) + vec3(0.0, 0.33, 0.67)));
        col = hit > 4.5 ? vec3(0.08) : hit > 3.5 ? mix(vec3(0.06, 0.045, 0.035), vec3(0.4, 0.28, 0.15), fract(k * 2.7)) : hit > 2.5 ? mix(vec3(0.8, 0.58, 0.45), vec3(0.34, 0.23, 0.16), fract(k * 3.9)) : hit > 1.5 ? vec3(0.14, 0.15, 0.2) : topC;
        col *= 0.8 * pshd;
      }
    }
  }
  // a shop: one of four kinds, by the window's seed
  if (office > 1.5) {
    float kind = floor(fract(seed * 13.7) * 4.0);
    bool floorHit = t == tf.y && rd.y < 0.0;
    bool wallHit = t != tf.y;
    if (kind < 0.5) {
      // grocery: stocked shelving round the walls, a tiled floor
      if (floorHit) {
        vec2 tl = floor(h.xz * 1.6);
        col = mix(vec3(0.72, 0.72, 0.7), vec3(0.58, 0.6, 0.6), mod(tl.x + tl.y, 2.0));
      } else if (wallHit && h.y < 1.9 && h.y > 0.12) {
        float along = t == tf.z ? h.x : h.z;
        float row = floor(h.y / 0.4);
        float band = fract(h.y / 0.4);
        float slot = fract(along * 6.0);
        float k = bhash(vec3(floor(along * 1.5), row, seed * 31.0));
        float top = 0.45 + 0.3 * bhash(vec3(floor(along * 6.0), row, seed));
        if (band < 0.08) col = vec3(0.78, 0.79, 0.8);
        else if (band > 0.08 + top * 0.72 || slot < 0.1 || slot > 0.92) col = vec3(0.16, 0.17, 0.18);
        else {
          vec3 prod = 0.5 + 0.5 * cos(6.2832 * (k + vec3(0.0, 0.33, 0.67)));
          col = mix(vec3(0.55), prod, 0.5) * 0.85;
          // a pale label band on each pack
          if (abs(band - 0.08 - top * 0.36) < 0.05) col = mix(col, vec3(0.9), 0.6);
        }
      }
    } else if (kind < 1.5) {
      // boutique: white walls, a timber floor, garments on a rail along the side walls
      if (floorHit) col = vec3(0.55, 0.38, 0.24) * (0.85 + 0.2 * step(0.5, fract(h.x * 2.2)));
      else if (wallHit) {
        col = vec3(0.9, 0.88, 0.85);
        float along = t == tf.z ? h.x : h.z;
        if (t != tf.z && h.y > 0.55 && h.y < 1.55) {
          float gi = floor(along * 3.2);
          float gx = fract(along * 3.2);
          float len = 0.55 + 0.4 * bhash(vec3(gi, seed, 2.0));
          if (gx > 0.08 && gx < 0.92 && h.y > 1.55 - len) col = 0.55 + 0.45 * cos(6.2832 * (bhash(vec3(gi, seed, 5.0)) + vec3(0.0, 0.33, 0.67)));
          if (abs(h.y - 1.58) < 0.02) col = vec3(0.6);
        }
      }
    } else if (kind < 2.5) {
      // cafe: warm walls, a dark menu board with chalk lines on the back wall, a wooden floor
      if (floorHit) col = vec3(0.42, 0.28, 0.18) * (0.85 + 0.25 * step(0.5, fract(h.z * 1.8)));
      else if (wallHit) {
        col = mix(vec3(0.82, 0.62, 0.42), vec3(0.62, 0.74, 0.62), step(0.6, fract(seed * 5.9)));
        vec2 q = h.xy / cellSz;
        if (t == tf.z && abs(q.x - 0.5) < 0.3 && h.y > 1.55 && h.y < 2.35) {
          col = vec3(0.08, 0.12, 0.1);
          if (fract(h.y * 7.0) < 0.12 && fract(h.x * 1.7 + floor(h.y * 7.0) * 0.37) < 0.7) col = vec3(0.85);
        }
      }
    } else {
      // electronics: dark walls lined with bright screens
      if (floorHit) col = vec3(0.2, 0.21, 0.23);
      else if (wallHit) {
        col = vec3(0.12, 0.12, 0.14);
        float along = t == tf.z ? h.x : h.z;
        vec2 sc = vec2(fract(along * 1.4), fract((h.y - 0.6) * 1.6));
        if (h.y > 0.6 && h.y < 2.2 && sc.x > 0.1 && sc.x < 0.9 && sc.y > 0.12 && sc.y < 0.88) {
          float k = bhash(vec3(floor(along * 1.4), floor((h.y - 0.6) * 1.6), seed));
          vec3 a = 0.5 + 0.5 * cos(6.2832 * (k + vec3(0.0, 0.33, 0.67)));
          col = mix(a, a.zxy, sc.y) * 2.2;
        }
      }
    }
    // the rooms modelled and lit in Blender: walls and floor from the atlas (the ceiling stays painted)
    if (uShopsOn > 0.5 && !(t == tf.y && rd.y > 0.0)) {
      vec2 uv; float ci;
      if (t == tf.z) { uv = h.xy / cellSz; ci = 0.0; }
      else if (t == tf.x) { uv = vec2(h.z / depth, h.y / cellSz.y); ci = rd.x < 0.0 ? 1.0 : 2.0; }
      else { uv = vec2(h.x / cellSz.x, h.z / depth); ci = 3.0; }
      vec2 a = (vec2(ci, 3.0 - kind) + clamp(uv, 0.006, 0.994)) / 4.0;
      col = texture2D(uShops, a).rgb * 1.6;
    }
    // shoppers (and the cafe's barista): pacing slowly between the shelves, stopping to look
    float tCut = t;
    {
      float sh = bhash(vec3(seed * 17.0, 0.0, 3.0));
      float ph = uTime * (0.16 + 0.12 * sh) + sh * 40.0;
      float u = clamp(sin(ph) * 1.5, -1.0, 1.0);
      float mv = 1.0 - abs(u);
      float px = cellSz.x * (0.5 + 0.36 * u);
      float pshd;
      float hit = sh < 0.3 ? 0.0 : bPerson(ro, rd, depth * (0.62 + 0.1 * sh), px, 0.92 + 0.14 * sh, ph * 9.0, 0.16 * smoothstep(0.0, 0.4, mv), t, pshd);
      if (hit > 0.5) {
        vec3 topC = 0.35 + 0.4 * cos(6.2832 * (fract(sh * 7.3) + vec3(0.0, 0.33, 0.67)));
        col = hit > 4.5 ? vec3(0.08) : hit > 3.5 ? mix(vec3(0.06, 0.045, 0.035), vec3(0.42, 0.3, 0.16), fract(sh * 2.3)) : hit > 2.5 ? mix(vec3(0.85, 0.62, 0.48), vec3(0.36, 0.24, 0.17), fract(sh * 5.1)) : hit > 1.5 ? mix(vec3(0.12, 0.15, 0.24), vec3(0.32, 0.28, 0.22), step(0.5, fract(sh * 3.7))) : topC;
        col *= pshd;
      }
    }
    // cut-outs standing in the room, in front of whatever the ray reached: a mannequin in the boutique
    // window, the counter in the cafe
    if (kind > 0.5 && kind < 2.5 && (kind < 1.5 || uShopsOn < 0.5) && abs(rd.z) > 1e-3) {
      float zp = kind < 1.5 ? depth * 0.18 : depth * 0.5;
      float tp = (zp - ro.z) / rd.z;
      if (tp > 0.0 && tp < t) {
        vec3 hp = ro + rd * tp;
        if (kind < 1.5) {
          // a dressed mannequin in profile: oval head and neck, rounded shoulders, a waist, hips and a dress
          // flaring to the hem, arms hanging at the sides, legs to a dark stand - each part shaded as a
          // round body (it was a ball on a block on a triangle on a pole: a popsicle in every window)
          float mx = cellSz.x * (0.3 + 0.4 * step(0.5, fract(seed * 3.3)));
          float dx = abs(hp.x - mx), y = hp.y;
          float wHead = 0.085 * sqrt(max(0.0, 1.0 - pow((y - 1.66) / 0.11, 2.0)));
          float wNeck = (y > 1.5 && y < 1.58) ? 0.034 : 0.0;
          float shY = 1.45;
          float wBody = 0.0;
          if (y > 1.1 && y <= shY) wBody = mix(0.12, 0.175, smoothstep(1.1, 1.38, y));
          if (y > shY && y < shY + 0.07) wBody = 0.175 * sqrt(max(0.0, 1.0 - pow((y - shY) / 0.07, 2.0)));
          if (y > 0.92 && y <= 1.1) wBody = mix(0.165, 0.12, smoothstep(0.92, 1.1, y));
          float hemY = 0.5 + 0.08 * fract(seed * 4.7);
          float wDress = (y > hemY && y <= 0.92) ? mix(0.235, 0.165, smoothstep(hemY, 0.92, y)) : 0.0;
          float armX = abs(dx - 0.2);
          bool arm = y > 0.88 && y < 1.43 && armX < 0.034 - (1.43 - y) * 0.012;
          bool leg = y > 0.04 && y <= hemY && abs(dx - 0.065) < 0.038 - (hemY - y) * 0.02;
          bool stand = y <= 0.04 && dx < 0.16;
          float w = max(max(wHead, wNeck), max(wBody, wDress));
          bool fig = dx < w || arm || leg || stand;
          if (fig) {
            tCut = tp;
            vec3 skin = vec3(0.86, 0.84, 0.8);
            vec3 cloth = 0.42 + 0.38 * cos(6.2832 * (fract(seed * 9.1) + vec3(0.0, 0.33, 0.67)));
            float ww = arm ? 0.034 : leg ? 0.038 : max(w, 1e-3);
            float r = arm ? armX / ww : leg ? abs(dx - 0.065) / ww : dx / ww;
            float mRnd = 0.55 + 0.45 * sqrt(max(0.0, 1.0 - r * r));
            if (stand) col = vec3(0.12);
            else if (arm || leg || wHead > dx || wNeck > dx) col = skin * mRnd;
            else col = cloth * mRnd * (1.0 - 0.15 * smoothstep(0.05, 0.0, abs(y - 1.1)));
          }
        } else if (hp.y < 1.05 && hp.x > cellSz.x * 0.12 && hp.x < cellSz.x * 0.88) {
          tCut = tp;
          col = vec3(0.36, 0.22, 0.13) * (0.8 + 0.25 * step(0.5, fract(hp.x * 3.0)));
          if (hp.y > 0.98) col = vec3(0.75, 0.73, 0.7);
        }
      }
    }
    // the near shopper, a pace or two inside the window (behind the mannequin, in front of the counter)
    {
      float sh = bhash(vec3(seed * 17.0, 1.0, 3.0));
      if (sh > 0.25) {
        float ph = uTime * (0.13 + 0.1 * sh) + sh * 23.0;
        float u = clamp(sin(ph) * 1.4, -1.0, 1.0);
        float mv = 1.0 - abs(u);
        float px = cellSz.x * (0.5 + 0.32 * u);
        float pshd;
        float hit = bPerson(ro, rd, depth * (0.3 + 0.06 * sh), px, 0.9 + 0.16 * sh, ph * 9.0, 0.16 * smoothstep(0.0, 0.4, mv), tCut, pshd);
        if (hit > 0.5) {
          vec3 topC = 0.35 + 0.4 * cos(6.2832 * (fract(sh * 4.9) + vec3(0.0, 0.33, 0.67)));
          col = hit > 4.5 ? vec3(0.08) : hit > 3.5 ? mix(vec3(0.06, 0.045, 0.035), vec3(0.42, 0.3, 0.16), fract(sh * 3.1)) : hit > 2.5 ? mix(vec3(0.85, 0.62, 0.48), vec3(0.36, 0.24, 0.17), fract(sh * 6.3)) : hit > 1.5 ? mix(vec3(0.12, 0.15, 0.24), vec3(0.55, 0.5, 0.42), step(0.6, fract(sh * 2.9))) : topC;
          col *= pshd;
        }
      }
    }
  }
  return col * mix(1.0, 0.55, clamp(t / (depth * 1.4), 0.0, 1.0));
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 bn = normalize(vBN);
float bStyle = vStyle.x;
float wmask = 0.0; float wlit = 0.0; vec3 bInterior = vec3(0.0); float bFrame = 0.0; float bLamp = 0.0; float bShopG = 0.0; float bCover = 0.0;
vec3 litCol = vec3(1.0, 0.78, 0.5);
if (bn.y > 0.5) {
  // a flat roof is a roof, not the walls' paint: white membrane, grey cap sheet or gravel ballast by
  // building, laid in sheets with lapped seams, ponding stains with a tide mark, grime along the parapet
  // and a scatter of drains; fine detail fades to its average once smaller than a pixel
  float rk = fract(vStyle.y * 5.31);
  vec2 rp = vBW.xz;
  vec3 memb = rk < 0.45 ? vec3(0.74, 0.74, 0.72) : rk < 0.8 ? vec3(0.5, 0.495, 0.48) : vec3(0.46, 0.43, 0.39);
  float fw = fwidth(rp.x) + fwidth(rp.y);
  float fine = 1.0 - smoothstep(0.03, 0.12, fw);
  // gravel and cap-sheet granules
  float grain = bhash(vec3(floor(rp * 22.0), 3.0));
  memb *= mix(1.0, 0.86 + 0.24 * grain, (rk < 0.45 ? 0.25 : 1.0) * fine);
  // sheets 3 m wide along the longer side, end laps every 12 m
  bool alongX = vBS.x > vBS.z;
  float acr = alongX ? vLP.z : vLP.x, alo = alongX ? vLP.x : vLP.z;
  float seamA = 1.0 - smoothstep(0.0, 0.035, abs(fract(acr / 3.0 + 0.5) - 0.5) * 3.0);
  float seamB = 1.0 - smoothstep(0.0, 0.035, abs(fract(alo / 12.0 + 0.5) - 0.5) * 12.0);
  float seams = max(seamA, seamB * 0.7) * (rk < 0.8 ? 1.0 : 0.0) * (1.0 - smoothstep(0.02, 0.06, fw));
  // ponding: low spots where the water sat and dried, ringed with a darker tide mark
  float pn = bvn(rp * 0.11 + vStyle.y * 37.0) * 0.7 + bvn(rp * 0.37 + 5.0) * 0.3;
  float pond = smoothstep(0.6, 0.72, pn);
  float tide = smoothstep(0.52, 0.6, pn) * (1.0 - smoothstep(0.6, 0.66, pn));
  // grime washed to the edges against the parapet, large soft variation over the whole roof
  float e = min(vBS.x * 0.5 - abs(vLP.x), vBS.z * 0.5 - abs(vLP.z));
  float edge = 1.0 - smoothstep(0.0, 1.6, e);
  float macro = 0.9 + 0.14 * bvn(rp * 0.035 + 11.0);
  // drains on a 9 m grid, a dark ring and grate
  vec2 dg = abs(fract(vLP.xz / 9.0) - 0.5) * 9.0;
  float drain = (1.0 - smoothstep(0.16, 0.2, length(dg))) * step(2.0, e) * fine;
  vec3 dirt = vec3(0.36, 0.33, 0.29);
  vec3 rc = memb * macro;
  rc = mix(rc, rc * 0.82, seams);
  rc = mix(rc, mix(rc, dirt, 0.45), pond * 0.6);
  rc = mix(rc, dirt * 0.9, tide * 0.16);
  rc = mix(rc, dirt, edge * 0.35);
  rc = mix(rc, vec3(0.08), drain);
  diffuseColor.rgb = rc;
} else if (bn.y > -0.5 && bStyle < 3.5) {
  bool sideX = abs(bn.x) > 0.5;
  float u = sideX ? vLP.z : vLP.x;
  float halfW = sideX ? vBS.z * 0.5 : vBS.x * 0.5;
  float face = sideX ? sign(bn.x) : 2.0 * sign(bn.z);
  float v = vLP.y;
  vec2 cell = vec2(3.6, 3.2); vec2 fr = vec2(0.55, 0.5); float y0 = 0.8;
  if (bStyle < 0.5) { cell = vec2(3.0, 3.6); fr = vec2(0.9, 0.8); y0 = 0.3; }
  else if (bStyle < 1.5) { cell = vec2(3.4, 3.3); fr = vec2(0.5, 0.56); y0 = 1.2; }
  else if (bStyle < 2.5) { cell = vec2(3.6, 3.0); fr = vec2(0.4, 0.48); y0 = 0.3; }
  // the street floor of shops and hotels: tall shopfronts
  bool shop = (bStyle > 0.5 && bStyle < 1.5 || bStyle > 2.5) && v < 4.2;
  if (shop) { cell = vec2(4.6, 4.4); fr = vec2(0.82, 0.66); y0 = -0.75; }
  bShopG = shop ? 1.0 : 0.0;
  float nCols = max(floor((2.0 * halfW - 1.2) / cell.x), 0.0);
  float off = (2.0 * halfW - nCols * cell.x) * 0.5;
  float uu = (u + halfW - off) / cell.x;
  float vv = (v - y0) / cell.y;
  vec2 f = fract(vec2(uu, vv));
  vec2 id = floor(vec2(uu, vv));
  vec2 hw = fr * 0.5;
  vec2 d = abs(f - 0.5);
  float inCols = step(0.0, uu) * step(uu, nCols) * step(0.0, vv) * step(v, vBS.y - 0.9);
  float inside = step(d.x, hw.x) * step(d.y, hw.y) * inCols;
  // frame: a band just inside the opening; sill: a ledge under it
  float fw = bStyle < 0.5 ? 0.012 : 0.03;
  bFrame = inside * (1.0 - step(d.x, hw.x - fw) * step(d.y, hw.y - fw * 1.3));
  // houses: casing trim round each opening, glazing bars (a cross, or six panes; a few picture
  // windows), and on about half the houses louvred shutters in the house's own colour
  float hTrim = 0.0, hShut = 0.0; vec3 shutCol = vec3(0.0);
  if (bStyle > 1.5 && bStyle < 2.5) {
    vec2 wq0 = (f - (0.5 - hw)) / (2.0 * hw);
    float hk = fract(vStyle.y * 4.13);
    float fwq = fwidth(wq0.x);
    float bw = 0.016;
    float mx = 1.0 - step(bw, abs(wq0.x - 0.5));
    float my = hk < 0.55 ? 1.0 - step(bw, abs(wq0.y - 0.5)) : max(1.0 - step(bw, abs(wq0.y - 0.3333)), 1.0 - step(bw, abs(wq0.y - 0.6667)));
    float mun = max(mx, my) * step(0.14, hk) * inside * (1.0 - smoothstep(0.012, 0.03, fwq));
    bFrame = max(bFrame, mun);
    float out0 = (1.0 - inside) * inCols;
    hTrim = out0 * step(d.x, hw.x + 0.024) * step(d.y, hw.y + 0.026);
    float sk = fract(vStyle.y * 2.71);
    if (sk < 0.55) {
      float sw = hw.x * 0.5;
      float sm = out0 * step(hw.x + 0.03, d.x) * step(d.x, hw.x + 0.03 + sw) * step(d.y, hw.y);
      // slats every 6 cm, a stile round the edge, fading to the average at range
      float slat = 0.8 + 0.2 * step(0.45, fract(f.y * cell.y / 0.06));
      slat = mix(slat, 0.9, smoothstep(0.3, 0.8, fwidth(f.y * cell.y / 0.06)));
      float stile = step(d.x, hw.x + 0.03 + 0.012) + step(hw.x + 0.03 + sw - 0.012, d.x) + step(hw.y - 0.02, d.y);
      int ci = int(floor(fract(vStyle.y * 9.7) * 6.0));
      shutCol = ci == 0 ? vec3(0.13, 0.25, 0.18) : ci == 1 ? vec3(0.12, 0.17, 0.3) : ci == 2 ? vec3(0.1, 0.36, 0.38) : ci == 3 ? vec3(0.9, 0.9, 0.87) : ci == 4 ? vec3(0.62, 0.3, 0.26) : vec3(0.2, 0.21, 0.22);
      shutCol *= stile > 0.5 ? 1.05 : slat;
      hShut = sm;
    }
  }
  // shopfronts: a transom bar across each bay at door height, and in most bays a glass entrance door
  // to one side - its frame and a push bar (the street floor was runs of identical plate glass with
  // no way in)
  if (shop && inside > 0.5) {
    float lx = (f.x - 0.5) * cell.x, ly = (f.y - (0.5 - hw.y)) * cell.y;
    float aa = 1.0 - smoothstep(0.03, 0.08, fwidth(lx));
    float rd = bhash(vec3(id, face * 3.0 + vStyle.y * 17.0 + 5.0));
    float dc = (rd < 0.3 ? -1.0 : rd < 0.6 ? 1.0 : 0.0) * (hw.x * cell.x - 0.75);
    float hasDoor = step(rd, 0.6);
    float transom = step(abs(ly - 2.3), 0.035);
    float jamb = step(abs(abs(lx - dc) - 0.55), 0.035) * step(ly, 2.3) * hasDoor;
    float bar = step(abs(ly - 1.05), 0.022) * step(abs(lx - dc), 0.42) * hasDoor;
    bFrame = max(bFrame, max(transom, max(jamb, bar)) * aa);
  }
  float sill = (1.0 - inside) * inCols * step(d.x, hw.x + 0.03) * step(f.y, 0.5 - hw.y) * step(0.5 - hw.y - 0.035, f.y) * step(0.5, bStyle) * (shop ? 0.0 : 1.0);
  // flats and hotels: the window set back in the wall - an 11 cm reveal of wall inside the opening, the
  // frame at its inner edge (the glass sat flush with the face, a sticker on the stucco)
  float rvB = 0.0, rvTop = 0.0, rvBot = 0.0;
  if (!shop && (bStyle > 0.5 && bStyle < 1.5 || bStyle > 2.5)) {
    float ex = (hw.x - d.x) * cell.x, ey = (hw.y - d.y) * cell.y;
    float rvA = 1.0 - smoothstep(0.012, 0.03, fwidth(u));
    rvB = inside * step(min(ex, ey), 0.11) * rvA;
    rvTop = rvB * step(0.5, f.y) * step(ey, ex);
    rvBot = rvB * step(f.y, 0.5) * step(ey, ex);
    bFrame = mix(bFrame, inside * (1.0 - rvB) * step(min(ex, ey), 0.11 + fw), rvA);
  }
  wmask = inside * (1.0 - bFrame) * (1.0 - rvB);
  float r = bhash(vec3(id, face * 7.0 + vStyle.y * 91.0));
  // by the hour: offices emptying through the evening, homes busiest after dinner and dark by the small
  // hours, shops shut by late evening (a fixed 35-42% left every office tower blazing at 2 am)
  float litP = bStyle < 0.5 ? uLitOff : uLitRes;
  if (shop) litP = uLitShop;
  wlit = step(r, litP) * wmask;
  litCol = r < 0.06 ? vec3(0.55, 0.75, 1.0) : (r < 0.16 ? vec3(1.0, 0.85, 0.6) : vec3(1.0, 0.66, 0.34));
  // the room behind the window
  if (wmask > 0.5) {
    // along the facade the way u runs, so the ray and its entry point agree (rays meet at the eye: straight edges)
    vec3 T = sideX ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 V = normalize(vBW - cameraPosition);
    vec3 rd = vec3(dot(V, T), dot(V, vec3(0.0, 1.0, 0.0)), -dot(V, bn));
    rd.z = max(rd.z, 0.05);
    // the room is 1.6x the opening, the opening centred in its front wall: the entry point in true metres
    vec2 wq = (f - (0.5 - hw)) / (2.0 * hw);
    vec2 pin = 0.5 + (wq - 0.5) / 1.6;
    float tHit;
    float office = shop ? 2.0 : bStyle < 0.5 ? 1.0 : 0.0;
    float lampK;
    vec3 room = bRoom(pin, cell * fr * 1.6, shop ? 8.0 : bStyle < 0.5 ? 6.0 : 4.0, normalize(rd), r, office, tHit, lampK);
    bLamp = lampK;
    // blinds: some windows half shut
    float blind = step(0.55, fract(r * 13.3)) * (0.25 + 0.6 * fract(r * 5.1));
    if (!shop && wq.y > 1.0 - blind) {
      room = mix(vec3(0.85, 0.8, 0.68), vec3(0.6, 0.66, 0.7), step(0.7, fract(r * 3.3))) * (0.7 + 0.12 * step(0.5, fract(wq.y * 18.0)));
      bCover = 1.0;
    } else if (!shop && bStyle > 0.5 && blind < 0.01 && fract(r * 7.7) < 0.5) {
      // curtains drawn back to either side, soft folds catching the light
      float cw = 0.16 + 0.14 * fract(r * 17.3);
      float side = max(step(wq.x, cw), step(1.0 - cw, wq.x));
      if (side > 0.5) {
        int cc = int(floor(fract(r * 29.1) * 5.0));
        vec3 cloth = cc == 0 ? vec3(0.88, 0.85, 0.78) : cc == 1 ? vec3(0.78, 0.7, 0.55) : cc == 2 ? vec3(0.55, 0.62, 0.68) : cc == 3 ? vec3(0.72, 0.5, 0.45) : vec3(0.9, 0.9, 0.88);
        room = cloth * (0.72 + 0.28 * (0.5 + 0.5 * sin(wq.x * 95.0 + r * 9.0)));
        bCover = 1.0;
      }
    }
    bInterior = room;
  }
  vec3 glassCol = bStyle < 0.5 ? vec3(0.06, 0.1, 0.12) : vec3(0.02, 0.025, 0.03);
  // every tower its own glass: blue-green, deep blue, bronze, emerald, graphite, silver
  float gk = fract(vStyle.y * 7.31);
  if (bStyle < 0.5) {
    glassCol = gk < 0.25 ? vec3(0.06, 0.1, 0.12) : gk < 0.42 ? vec3(0.03, 0.06, 0.13) : gk < 0.56 ? vec3(0.11, 0.08, 0.05)
      : gk < 0.68 ? vec3(0.04, 0.1, 0.08) : gk < 0.84 ? vec3(0.04, 0.045, 0.05) : vec3(0.12, 0.14, 0.16);
  }
  vec3 frameCol = bStyle < 0.5 ? vec3(0.55, 0.58, 0.6) : (bStyle < 1.5 ? vec3(0.95, 0.94, 0.9) : vec3(0.92, 0.9, 0.86));
  if (shop) frameCol = vec3(0.12, 0.12, 0.13);
  // towers: mullions and spandrel bands
  if (bStyle < 0.5) {
    float mull = step(0.95, fract(uu * 2.0));
    glassCol = mix(glassCol, vec3(0.3, 0.32, 0.35), mull);
    float band = step(abs(f.y - 0.5), 0.5) * (1.0 - step(abs(f.y - 0.5), hw.y));
    // spandrels: dark tinted glass too, so a tower reads as one sheet of glass from afar
    diffuseColor.rgb = mix(diffuseColor.rgb, glassCol * 1.8 + diffuseColor.rgb * 0.06, band * inCols);
    // a third of the glass towers are all curtain wall: the piers go dark glass as well
    if (fract(vStyle.y * 3.77) < 0.34) diffuseColor.rgb = mix(diffuseColor.rgb, glassCol * 2.1 + vec3(0.02), step(1.0, v) * 0.85);
    wmask = max(wmask, band * inCols * 0.85);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, glassCol, wmask);
  // glass is smooth: no plaster bump on the panes (it sparkled across the room behind)
  #ifdef P_DETAIL
  dOn *= 1.0 - step(0.5, wmask);
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, frameCol, bFrame);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.94, 0.9), hTrim);
  diffuseColor.rgb = mix(diffuseColor.rgb, shutCol, hShut);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.92, 0.88), sill);
  // the opening's reveal: a shadow along the top and one side of each window
  float reveal = inside * (smoothstep(hw.y - 0.07, hw.y, f.y - 0.5) * 0.5 + smoothstep(hw.x - 0.05, hw.x, f.x - 0.5) * 0.3);
  diffuseColor.rgb *= 1.0 - reveal * (1.0 - wmask * 0.6);
  // the reveal in shade: darkest under the lintel, the jambs, the sill-side lightest
  diffuseColor.rgb *= 1.0 - rvB * (rvTop > 0.5 ? 0.5 : rvBot > 0.5 ? 0.12 : 0.3);
  if (bStyle > 0.5 && bStyle < 1.5) {
    float band = step(fract(vv), 0.09) * step(0.0, vv) * (shop ? 0.0 : 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.95, 0.9), band * (1.0 - wmask));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98, 0.97, 0.94), step(vBS.y - 0.9, v));
    float edge = halfW - abs(u);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98), step(edge, 0.6) * step(0.35, edge) * (1.0 - wmask));
  }
  // awnings' shade line and a darker plinth on shops
  if (shop && v > 3.5 && v < 4.2) diffuseColor.rgb *= 0.8;
  if (bStyle > 2.5 && v < 0.7) diffuseColor.rgb *= 0.55;
  // weathering: uneven paint and sun-bleach in big soft patches, dirt splashed up from the pavement
  // (ragged along its top), rain streaks run down from the window sills and from the roof edge, and
  // darker corners where the walls meet; none of it on the glass
  {
    float sd = vStyle.y * 37.0 + face * 5.3;
    float macro = bvn(vec2(u, v) * 0.06 + sd) * 0.6 + bvn(vec2(u, v) * 0.21 + sd * 1.7) * 0.4;
    float tone = mix(0.84, 1.07, macro);
    float gh = 0.8 + 1.5 * bvn(vec2(u * 0.35, sd));
    float ground = 1.0 - smoothstep(0.0, gh, v);
    float underWin = step(abs(f.x - 0.5), hw.x * 0.92) * (1.0 - inside) * step(f.y, 0.5 - hw.y) * inCols * (shop ? 0.0 : 1.0);
    float fall = (0.5 - hw.y) - f.y;
    // thin runs: narrow in u, long in v, each fading out at its own length
    float runs = smoothstep(0.45, 0.85, bvn(vec2(u * 11.0, v * 0.12 + sd))) * (0.6 + 0.4 * bvn(vec2(u * 3.0, sd + 5.0)));
    float streak = underWin * smoothstep(0.15 + 0.6 * bvn(vec2(u * 7.0, sd + 1.0)), 0.0, fall) * runs;
    // runs from the roof edge reach no more than a fifth of the way down (a bungalow isn't striped top to toe)
    float runLen = min(1.2 + 4.0 * bvn(vec2(u * 6.0, sd + 3.0)), vBS.y * 0.2);
    // and they gather where the water does - under a gutter joint, a downspout, a corner - in a few
    // patches along the wall, not an even comb all the way along it (it read as a barcode)
    float runZone = smoothstep(0.5, 0.78, bvn(vec2(u * 0.42, sd + 21.0)));
    float roofRun = smoothstep(runLen, 0.0, vBS.y - v) * smoothstep(0.52, 0.86, bvn(vec2(u * 5.0, v * 0.1 + sd + 9.0))) * runZone;
    float corner = 1.0 - smoothstep(0.0, 1.1, halfW - abs(u));
    float dirt = clamp(ground * 0.55 + streak * 0.5 + roofRun * 0.35 + corner * 0.2, 0.0, 0.8) * (1.0 - wmask);
    // real white paint reflects ~80%: keep the brightest walls from clipping in full sun
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb *= mix(1.0, min(1.0, 0.8 / max(lum, 0.01)), 1.0 - wmask);
    diffuseColor.rgb *= mix(tone, 1.0, wmask);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.36, 0.31), dirt);
    diffuseColor.rgb *= mix(1.0, 1.04, smoothstep(10.0, 40.0, v));
    // a house stands on its slab: the bottom 25 cm is the slab's edge and stem wall in bare grey
    // concrete, stained by the sprinklers and the soil, under a shadowed drip line where the stucco
    // stops (the walls ran straight down into the lawn)
    if (bStyle > 1.5 && bStyle < 2.5) {
      float sh = 0.25 + 0.02 * bvn(vec2(u * 0.8, sd + 2.0));
      float stem = 1.0 - smoothstep(sh - 0.006, sh + 0.006, v);
      vec3 conc = vec3(0.5, 0.49, 0.46) * (0.86 + 0.22 * bvn(vec2(u * 2.3, v * 9.0 + sd)));
      conc *= mix(0.62, 1.0, smoothstep(0.0, 0.16, v));
      diffuseColor.rgb = mix(diffuseColor.rgb, conc, stem * (1.0 - wmask));
      diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.05, 0.0, abs(v - sh - 0.03)) * (1.0 - wmask);
      // nearly half the houses are clad in lap siding rather than stucco: 18 cm boards, each lapped
      // over the one below with a thin shadow under its edge and a face that catches a little more
      // light toward its foot; it fades out before the lines get thinner than a pixel
      if (fract(vStyle.y * 6.71) < 0.45) {
        float bs = (v - sh) / 0.18;
        float sf = fract(bs);
        float sk = (1.0 - smoothstep(0.22, 0.5, fwidth(bs))) * step(sh, v) * (1.0 - wmask) * (1.0 - hTrim) * (1.0 - hShut);
        float lap = mix(0.6, 1.0, smoothstep(0.0, 0.13, sf)) * mix(0.95, 1.04, sf);
        diffuseColor.rgb *= mix(1.0, lap, sk);
      }
    }
  }
} else if (bn.y > -0.5 && bStyle > 3.5 && bStyle < 4.5 && uShedOn > 0.5) {
  // sheds and warehouses (the marina boat sheds, swamp shacks, rooftop plant rooms): corrugated
  // siding in 4 m bays with a clerestory strip, and roller doors in some ground-floor bays of a
  // wide wall - bays modelled and rendered in Blender, tinted by the building's colour
  bool sideX = abs(bn.x) > 0.5;
  float u = sideX ? vLP.z : vLP.x;
  float halfW = sideX ? vBS.z * 0.5 : vBS.x * 0.5;
  float v = vLP.y;
  if (halfW > 1.2) {
    float s = (u + halfW) / 4.0;
    float bay = floor(s), fu = fract(s);
    float storey = floor(v / 4.0), fv = fract(v / 4.0);
    float nb = floor(2.0 * halfW / 4.0);
    float door = (storey < 0.5 && halfW > 4.0 && bay > 0.5 && bay < nb - 0.5 && fract(sin(bay * 12.9898 + vStyle.y * 78.233) * 43758.5453) < 0.55) ? 1.0 : 0.0;
    // a small shed (a swamp shack, a plant room on a roof) gets a door in its first bay on about half
    // its walls - they had none at all, a closed box of siding
    float sFace = sideX ? sign(bn.x) : 2.0 * sign(bn.z);
    if (storey < 0.5 && halfW <= 4.0 && bay < 0.5 && bStyle < 4.2 && fract(sin(sFace * 41.7 + vStyle.y * 91.3) * 43758.5453) < 0.55) door = 1.0;
    vec3 t = texture2D(uShed, vec2((clamp(fu, 0.004, 0.996) + door) * 0.5, clamp(fv, 0.004, 0.996))).rgb;
    // the ribs catch the light a little
    float rib = 0.94 + 0.06 * cos(u / 0.15 * 6.2832);
    diffuseColor.rgb *= t * 1.02 * mix(rib, 1.0, door * step(fv, 0.75));
    // weathered by the salt air: every shed its own faded paint (off-white, sea-green, red oxide, pale
    // blue, grey) bleached in big soft patches; rust run down the ribs from the fixings along each
    // seam and the roof edge; grime kicked up along the foot; the roller doors bare steel. They were
    // clean white boxes
    float pk = fract(vStyle.y * 5.77);
    vec3 pal = pk < 0.3 ? vec3(0.96, 0.95, 0.9) : pk < 0.48 ? vec3(0.6, 0.74, 0.7) : pk < 0.64 ? vec3(0.74, 0.42, 0.33) : pk < 0.82 ? vec3(0.64, 0.72, 0.82) : vec3(0.76, 0.76, 0.74);
    float isDoor = door * step(fv, 0.75);
    diffuseColor.rgb *= mix(pal, vec3(0.62, 0.66, 0.7), isDoor);
    diffuseColor.rgb *= 0.9 + 0.1 * sin(u * 0.43 + v * 0.61 + vStyle.y * 17.0) * sin(u * 0.17 - v * 0.29 + 3.0);
    float ribK = fract(sin(floor(u / 0.3) * 12.9898 + vStyle.y * 41.3) * 43758.5453);
    float below = (1.0 - fv) * 4.0;
    float run = step(0.66, ribK) * (1.0 - smoothstep(0.0, 0.6 + 2.4 * ribK * ribK, below)) * (0.55 + 0.45 * fract(ribK * 7.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.5, 0.34), run * 0.75 * (1.0 - isDoor * 0.5));
    diffuseColor.rgb *= mix(vec3(0.62, 0.6, 0.55), vec3(1.0), smoothstep(0.0, 0.7, v));
    // metal, not stucco: no scanned plaster bump on the siding
    #ifdef P_DETAIL
    dOn = 0.0;
    #endif
  }
  diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(0.0, 2.5, v));
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.04, wmask);
roughnessFactor = mix(roughnessFactor, 0.45, bFrame);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
metalnessFactor = mix(metalnessFactor, bStyle < 0.5 ? 0.62 : 0.0, wmask);
metalnessFactor = mix(metalnessFactor, bStyle < 0.5 ? 0.8 : 0.0, bFrame);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float dayLight = 1.0 - uNight;
  // plate glass mirrors the street: the facades across the way (rows of windows under a ragged roofline),
  // the road below, the sky above, by Fresnel - faint looking straight in, strong along the street.
  // The towers' metallic glass already mirrors the sky map; this is for the shops and flats, whose plain
  // glass showed the room as an open hole
  float bF = 0.0;
  if (wmask > 0.5 && bStyle > 0.5) {
    vec3 bV = normalize(vBW - cameraPosition);
    vec3 bR = reflect(bV, bn);
    float cosT = clamp(dot(-bV, bn), 0.0, 1.0);
    bF = 0.06 + 0.94 * pow(1.0 - cosT, 4.0);
    float az = atan(bR.z, bR.x);
    float roofE = 0.1 + 0.16 * fract(sin(floor(az * 7.0) * 91.7) * 4375.85);
    // the sky in the glass: pale at the horizon, a deeper blue overhead, with a few soft clouds - and
    // a room is far darker than the day outside, so from the street the panes read as dark glass with
    // the sky in them, not milky panels (the rooms used to be lit near as bright as the wall)
    vec3 skyR = mix(vec3(0.6, 0.68, 0.78), vec3(0.24, 0.4, 0.66), clamp(bR.y * 1.8, 0.0, 1.0));
    float cl = sin(az * 9.0 + bR.y * 13.0) * sin(az * 4.0 - bR.y * 21.0 + 1.7);
    skyR = mix(skyR, vec3(0.82, 0.84, 0.86), smoothstep(0.35, 0.8, cl) * 0.55 * step(roofE, bR.y));
    float rows = step(0.5, fract(bR.y * 34.0)) * step(0.35, fract(az * 22.0));
    vec3 facR = mix(vec3(0.5, 0.47, 0.42), vec3(0.16, 0.18, 0.2), rows * 0.8);
    vec3 refl = bR.y < -0.02 ? vec3(0.17, 0.17, 0.18) : bR.y < roofE ? facR : skyR;
    refl *= 0.9;
    // after dark the glass shows the street at night: the lamp-lit pavement where the reflected ray
    // lands, the facades opposite dark but for their lit windows, a near-black sky (it went pure black)
    vec3 reflN = vec3(0.006, 0.008, 0.014);
    if (bR.y < -0.02) {
      vec3 gP = vBW + bR * (max(vBW.y, 0.2) / -bR.y);
      float lp = uLampOn > 0.001 ? texture2D(uLampMap, (gP.xz - uLampBox.xy) / uLampBox.zw).r : 0.0;
      reflN = vec3(0.012) + vec3(1.0, 0.68, 0.4) * lp * 0.55;
    } else if (bR.y < roofE) {
      vec2 wq = vec2(az * 46.0, bR.y * 70.0);
      vec2 wc = floor(wq);
      float win = step(0.45, fract(wq.y)) * step(0.4, fract(wq.x));
      float rr = fract(sin(dot(wc, vec2(12.9898, 78.233))) * 43758.5453);
      float on = step(rr, uLitRes * 0.8) * win;
      reflN = vec3(0.014, 0.014, 0.016) + mix(vec3(1.0, 0.72, 0.42), vec3(0.7, 0.8, 1.0), step(rr, 0.04)) * on * 0.17;
    }
    refl = mix(refl, reflN, uNight);
    totalEmissiveRadiance += refl * bF * 0.85;
  }
  // the room as the daylight shows it - well below the sunlit wall outside, as a room is (lit near as
  // bright as the facade, every window read as an open grey box) - and lamps on in some rooms at night
  totalEmissiveRadiance += bInterior * wmask * (1.0 - bF * 0.85 * dayLight) * (dayLight * (bStyle < 0.5 ? 0.12 : 0.075) + uNight * 0.04);
  // lit rooms at night: the lamp falls off across walls, floor and furniture, so it reads as a room
  totalEmissiveRadiance += bInterior * litCol * wlit * uNight * (0.28 + bLamp * 1.35);
  // blinds and curtains hang just behind the glass in the daylight, far brighter than the room behind
  // them (they shared its dim level and read as dark grey bands)
  totalEmissiveRadiance += bInterior * wmask * bCover * dayLight * (1.0 - bF * 0.85) * 0.32;
  // shops are lit inside all day: by day their displays read through the glass (they shared the flats'
  // dim daylight rooms and every shopfront was a dark grey slab at noon), well under the sunlit street
  totalEmissiveRadiance += bInterior * wmask * bShopG * dayLight * (1.0 - bF * 0.85) * uLitShop * vec3(1.0, 0.97, 0.9) * 0.35;
  // shops shut for the night keep a dim night light on at the back, so the display still reads
  // through the glass instead of a black hole in the shopfront
  totalEmissiveRadiance += bInterior * wmask * (1.0 - wlit) * bShopG * uNight * vec3(0.62, 0.72, 0.9) * 0.1;
}`,
      );
  };
  mat.customProgramCacheKey = () => 'palmera-building-v35';
  return mat;
}

/**
 * Balcony balusters: one alpha-cut panel per railing, a slim painted bar every 12 cm on a bottom rail -
 * the texture repeats along the panel by the instance's length (scale x)
 */
function balusterMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, 32, 128);
  const g = x.createLinearGradient(12, 0, 20, 0);
  g.addColorStop(0, '#cfcbc3');
  g.addColorStop(0.4, '#f7f5f0');
  g.addColorStop(1, '#bdb9b1');
  x.fillStyle = g;
  x.fillRect(12, 0, 8, 128);
  x.fillStyle = '#e6e2da';
  x.fillRect(0, 118, 32, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  const m = addLampLight(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.2 }));
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
#ifdef USE_INSTANCING
  vMapUv.x *= length(instanceMatrix[0].xyz) / 0.12;
#endif`,
    );
    // once the bars are thinner than a pixel the hard cut shimmered (moire up the facade): there the
    // panel goes to a fine screen-door at the bars' average coverage instead
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `{
  float bFar = smoothstep(0.22, 0.55, fwidth(vMapUv.x));
  float bT = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (mix(diffuseColor.a, 0.3, bFar) < mix(0.5, bT, bFar)) discard;
}`,
    );
  };
  const k = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k() + '|balus2';
  return m;
}

/**
 * The dry beach at a larger scale than its scanned texture: broad paler and darker drifts, wind ripples
 * combed across the untouched sand, and trampled stretches pocked with footprints where people walk -
 * it read as one even cream sheet. Ripples and pocks are bent into the normal and fade out before
 * they're smaller than a pixel.
 */
/**
 * Pool water: shallow at the edges and at the shallow end, deepening toward the deep end (pale turquoise
 * to deep blue), a band of dark tiles at the waterline, a lane line on the floor, a soft network of
 * caustics in the shallows, and a smooth surface that mirrors the sky at a glancing angle.
 */
function poolWaterMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0.0, envMapIntensity: 1.1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aPool;\nattribute vec2 aHalf;\nvarying vec2 vPool;\nvarying vec2 vHalf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPool = aPool;\n  vHalf = aHalf;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPool;\nvarying vec2 vHalf;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 q = vPool;
  float edge = min(vHalf.x - abs(q.x), vHalf.y - abs(q.y));
  // the long axis runs shallow end to deep end
  float along = vHalf.x > vHalf.y ? q.x / vHalf.x : q.y / vHalf.y;
  float deep = smoothstep(0.0, 1.4, edge) * mix(0.45, 1.0, smoothstep(-0.3, 0.6, along));
  // (linear: the sRGB turquoise and blue squared)
  vec3 shallow = vec3(0.16, 0.6, 0.68), deepC = vec3(0.01, 0.13, 0.36);
  vec3 c = mix(shallow, deepC, deep);
  // caustics on the floor where it's shallow enough to see them
  vec2 cp = q * 2.1;
  float ca = abs(sin(cp.x + sin(cp.y * 1.3) * 1.2)) * abs(sin(cp.y * 1.1 + sin(cp.x * 0.9) * 1.4));
  c += vec3(0.16, 0.22, 0.2) * pow(1.0 - ca, 6.0) * (1.0 - deep * 0.7);
  // a lane line of dark tiles down the middle of the floor
  float lane = (vHalf.x > vHalf.y ? step(abs(q.y), 0.1) * step(abs(q.x), vHalf.x - 0.9) : step(abs(q.x), 0.1) * step(abs(q.y), vHalf.y - 0.9));
  c = mix(c, c * 0.45, lane * 0.7);
  // the waterline tiles
  c = mix(c, vec3(0.008, 0.04, 0.12), step(edge, 0.16));
  diffuseColor.rgb = c;
}`,
      );
  };
  m.customProgramCacheKey = () => 'palmera-pool-v2';
  return m;
}

function sandDetail<M extends THREE.MeshStandardMaterial>(m: M): M {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSandW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vSandW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSandW;
float sdTram = 0.0;
float sdWet = 0.0;
float sdFilm = 0.0;
float sdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sdH(i), sdH(i + vec2(1.0, 0.0)), f.x), mix(sdH(i + vec2(0.0, 1.0)), sdH(i + vec2(1.0, 1.0)), f.x), f.y); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 sp = vSandW.xz;
  float mac = sdN(sp * 0.04) * 0.6 + sdN(sp * 0.17) * 0.4;
  diffuseColor.rgb *= 0.86 + 0.28 * mac;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.03, 0.99, 0.94), sdN(sp * 0.023 + 5.0));
  sdTram = smoothstep(0.4, 0.6, sdN(sp * 0.07 + 3.1));
  // churned sand is a little darker (its own little shadows)
  diffuseColor.rgb *= 1.0 - 0.08 * sdTram;
  // the swash zone: the last ~10 m down to the sea (at y = ${WATER_Y}) is wet - darker, greyer, packed
  // smooth - with a wandering upper edge, a glossy film where the last wave ran back, and a broken line
  // of washed-up weed and shell at the high-water mark. Dry sand ran bright right into the water.
  float wy = vSandW.y - (${WATER_Y.toFixed(2)});
  float edge = 0.38 + (sdN(sp * 0.09) - 0.5) * 0.12 + (sdN(sp * 0.6) - 0.5) * 0.03;
  sdWet = smoothstep(edge + 0.04, edge - 0.06, wy) * step(-0.6, wy);
  sdFilm = smoothstep(0.12 + (sdN(sp * 0.25 + 7.0) - 0.5) * 0.08, 0.02, wy) * step(-0.6, wy);
  vec3 wetC = diffuseColor.rgb * vec3(0.4, 0.38, 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, wetC, sdWet);
  float wrack = smoothstep(0.035, 0.0, abs(wy - edge - 0.05)) * step(0.45, sdN(sp * 0.8 + 2.0)) * (0.6 + 0.4 * sdN(sp * 6.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.11, 0.07), wrack * 0.7);
  sdTram *= 1.0 - sdWet;
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, mix(0.5, 0.2, sdFilm), max(sdWet, sdFilm));',
      )
      .replace(
        // after every normal map (the detail layer rebuilds the normal from scratch), before the lights
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec2 sp = vSandW.xz;
  // wind ripples: a 22 cm swell, warped, ~6 mm high
  vec2 dir = normalize(vec2(0.8, 0.6));
  float ph = dot(sp, dir) * 28.56 + sdN(sp * 0.35) * 5.0 + sdN(sp * 1.1) * 1.2;
  // (only where each swell spans several pixels: thinner than that, they beat into a diagonal grid)
  // (gone by ~12 px a swell: from 6 px down they still aliased into a diagonal brick pattern mid-distance)
  float rf = 1.0 - smoothstep(0.03, 0.08, fwidth(ph) / 6.2832);
  vec2 g = cos(ph) * dir * 0.28 * rf * (1.0 - sdTram) * (0.55 + 0.45 * sdN(sp * 0.5)) * (1.0 - 0.85 * sdWet);
  // footprints: a dimple in most 38 cm cells of the trampled stretches
  vec2 cp = sp / 0.38;
  vec2 ci = floor(cp);
  vec2 cf = fract(cp) - 0.5 - (vec2(sdH(ci), sdH(ci + 7.3)) - 0.5) * 0.36;
  float d = length(cf);
  // (only close by: further off the cells lined up into a grid that read as paving)
  // (on both axes: looking along the beach the cells shrink in depth long before across, and the rows
  // still lined up into brick courses down the sand)
  vec2 fw = fwidth(cp);
  float pf = 1.0 - smoothstep(0.05, 0.16, max(fw.x, fw.y));
  float pk = sdTram * pf * step(0.62, sdH(ci + 2.1));
  if (d < 0.32) g += (cf / max(d, 1e-3)) * sin(d / 0.32 * 3.1416) * 0.3 * pk;
  normal = normalize(normal + (viewMatrix * vec4(-g.x, 0.0, -g.y, 0.0)).xyz);
}`,
      );
  };
  m.customProgramCacheKey = () => prevKey() + '|sand8';
  return m;
}

/**
 * No lawn is one even green, and it shows most from a distance where the mowing stripes fade: dry
 * straw-coloured patches where the sprinklers don't reach, darker lusher stretches, a mottle. Needs
 * vLawnW (world position) and lnN (value noise) in the fragment shader.
 */
const LAWN_PATCHES = `{
  vec2 lw = vLawnW.xz;
  float mA = lnN(lw / 19.0) * 0.7 + lnN(lw / 5.0 + 3.0) * 0.3, mB = lnN(lw / 6.5 + 11.0), mC = lnN(lw / 43.0 - 5.0);
  vec3 tint = vec3(1.0);
  tint = mix(tint, vec3(1.2, 1.05, 0.58), smoothstep(0.46, 0.66, mA) * 0.8);
  tint = mix(tint, vec3(0.74, 0.88, 0.72), smoothstep(0.42, 0.62, mC) * 0.7);
  // (and at turf's own albedo: the grass texture's green is ~0.32 linear, about twice real lawn's, so in
  // the sun it sat in the tone curve's shoulder as a pale spring lime)
  diffuseColor.rgb *= tint * (0.82 + 0.36 * mB) * vec3(0.55, 0.6, 0.55);
}`;
/** turf barely shines: its blades shadow each other, so the sheen a smooth rough-dielectric model gives a
 *  flat plane at a grazing view (Fresnel near 0.6) never forms - it lifted every lawn seen down a
 *  street to a pale, washed-out lime (a black lawn still came out 35% grey in the sun) */
const LAWN_SPEC = `#include <lights_fragment_end>
  reflectedLight.directSpecular *= 0.12;
  reflectedLight.indirectSpecular *= 0.35;`;
const LAWN_NOISE = `varying vec3 vLawnW;
float lnH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lnN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lnH(i), lnH(i + vec2(1.0, 0.0)), f.x), mix(lnH(i + vec2(0.0, 1.0)), lnH(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/** the yards' own grass (laid over the ground) gets the same patches as the lawn under it */
function lawnPatches<M extends THREE.MeshStandardMaterial>(m: M): M {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLawnW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLawnW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LAWN_NOISE)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + LAWN_PATCHES)
      .replace('#include <lights_fragment_end>', LAWN_SPEC);
  };
  m.customProgramCacheKey = () => 'palmera-yardgrass-v3';
  return m;
}

/**
 * A soft rounded-rectangle shade that darkens what it lies on (dst x (1 - a)): the falloff is worked
 * out in the shader from the quad's own coordinates (a canvas texture's alpha never came through)
 */
function contactShadeMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCs;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCs = position.xz * 2.0;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCs;')
      .replace(
        '#include <opaque_fragment>',
        `{
  vec2 q = abs(vCs);
  float d = pow(pow(q.x, 4.0) + pow(q.y, 4.0), 0.25);
  diffuseColor.a = (1.0 - smoothstep(0.35, 1.0, d)) * 0.5;
}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'palmera-contactshade-v1';
  return m;
}

function swayMaterial(base: THREE.MeshStandardMaterial, height: number): THREE.MeshStandardMaterial {
  base.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = cityUniforms.uTime;
    sh.uniforms.uWind = cityUniforms.uWind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uWind;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float sw = clamp(transformed.y / ${height.toFixed(1)}, 0.0, 1.5); sw *= sw;
vec3 ip = vec3(0.0);
#ifdef USE_INSTANCING
ip = instanceMatrix[3].xyz;
#endif
float ph = ip.x * 0.13 + ip.z * 0.07;
float gust = sin(uTime * 0.6 + ip.x * 0.01) * 0.5 + 0.5;
transformed.x += (sin(uTime * 1.3 + ph) * 0.16 + 0.22 * gust) * sw * uWind;
transformed.z += cos(uTime * 1.05 + ph * 1.3) * 0.12 * sw * uWind;
if (transformed.y > ${(height * 0.85).toFixed(1)}) transformed.y += sin(uTime * 3.2 + ph + transformed.x * 1.7 + transformed.z * 1.3) * 0.07 * length(transformed.xz) * uWind;`,
      );
  };
  base.customProgramCacheKey = () => 'palmera-sway-' + height;
  return base;
}

// ------------------------------------------------------------ prop geometries
const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

export function palmGeometry(detail: boolean): THREE.BufferGeometry {
  const H = 8;
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.15, 0.27, H, detail ? 7 : 4, detail ? 8 : 2, true);
  trunk.translate(0, H / 2, 0);
  const tp = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    tp.setX(i, tp.getX(i) + 0.9 * (y / H) ** 2);
  }
  trunk.computeVertexNormals();
  parts.push(prep(trunk, (_x, y) => C(0.5, 0.4, 0.29).multiplyScalar(0.8 + 0.2 * Math.sin(y * 7))));
  const topX = 0.9;
  const n = detail ? 10 : 6;
  const segs = detail ? 5 : 2;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + (k % 2) * 0.2;
    const lift = (k % 3) * 0.35;
    const ca = Math.cos(a), sa = Math.sin(a);
    const pos: number[] = [];
    const rows: number[][][] = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const r = 0.15 + t * 3.5;
      const y = H + 0.2 + (1.0 + lift) * t - (2.7 + lift) * t * t;
      const w = 0.62 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08)) + 0.04;
      const cx = topX + ca * r, cz = sa * r;
      rows.push([
        [cx - sa * w, y - 0.22 * w, cz + ca * w],
        [cx, y, cz],
        [cx + sa * w, y - 0.22 * w, cz - ca * w],
      ]);
    }
    for (let s = 0; s < segs; s++) {
      for (let j = 0; j < 2; j++) {
        const a0 = rows[s][j], a1 = rows[s][j + 1], b0 = rows[s + 1][j], b1 = rows[s + 1][j + 1];
        pos.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    parts.push(prep(g, (x, _y, z) => {
      const d = Math.hypot(x - topX, z) / 3.6;
      return C(0.2 + 0.18 * d, 0.42 + 0.12 * d, 0.12 + 0.05 * d);
    }));
  }
  if (detail) {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.IcosahedronGeometry(0.16, 0);
      g.translate(topX + Math.cos(i * 2.1) * 0.22, H - 0.1, Math.sin(i * 2.1) * 0.22);
      parts.push(prep(g, 0x5a4a22));
    }
  }
  return merge(parts);
}

function treeGeometry(detail: boolean): THREE.BufferGeometry {
  const parts = [cyl(0.18, 0.28, 3.2, detail ? 6 : 4, 0, 1.6, 0, 0x6b5139)];
  const blobs: [number, number, number, number][] = detail
    ? [[0, 4.3, 0, 2.2], [1.1, 3.8, 0.5, 1.5], [-1.0, 3.9, -0.4, 1.6], [0.2, 5.0, -0.6, 1.4]]
    : [[0, 4.3, 0, 2.5]];
  for (const [x, y, z, r] of blobs) {
    const g = new THREE.IcosahedronGeometry(r, detail ? 1 : 0);
    g.translate(x, y, z);
    parts.push(prep(g, (_x, yy) => C(0.24, 0.42 + 0.06 * (yy - 3), 0.16)));
  }
  return merge(parts);
}

function cypressGeometry(): THREE.BufferGeometry {
  const parts = [cyl(0.2, 0.55, 2, 6, 0, 1, 0, 0x5e5243), cyl(0.12, 0.22, 7, 5, 0, 5, 0, 0x6a5c4b)];
  const blobs: [number, number, number, number, number][] = [[0, 7.5, 0, 2.2, 0.6], [0.8, 6.0, 0.3, 1.6, 0.55], [-0.6, 8.8, -0.2, 1.5, 0.6]];
  for (const [x, y, z, r, sy] of blobs) {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1, sy, 1);
    g.translate(x, y, z);
    parts.push(prep(g, C(0.27, 0.36, 0.2)));
  }
  // hanging moss
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ConeGeometry(0.4, 1.6, 4);
    g.rotateX(Math.PI);
    g.translate(Math.cos(i * 2) * 1.2, 6.0, Math.sin(i * 2) * 1.2);
    parts.push(prep(g, C(0.55, 0.58, 0.5)));
  }
  return merge(parts);
}

function bushGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0);
  g.scale(1.3, 0.8, 1.2);
  g.translate(0, 0.6, 0);
  return merge([prep(g, C(0.3, 0.42, 0.2))]);
}

function lampGeometry(modelledOk = true): THREE.BufferGeometry {
  const modelled = modelledOk ? propGeometry('lamp') : null;
  if (modelled) return modelled;
  return merge([
    cyl(0.09, 0.14, 7.2, 6, 0, 3.6, 0, 0x4a5056),
    box(0.08, 0.08, 1.7, 0, 7.15, 0.8, 0x4a5056),
    box(0.4, 0.15, 0.7, 0, 7.05, 1.6, 0x3a3f44),
    cyl(0.22, 0.26, 0.4, 6, 0, 0.2, 0, 0x3a3f44),
  ]);
}

function umbrellaGeometry(): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(1.5, 0.55, 8, 1, true);
  cone.translate(0, 2.35, 0);
  return merge([cyl(0.03, 0.03, 2.3, 4, 0, 1.15, 0, 0xdddddd), prep(cone, (x, _y, z) => {
    const a = Math.atan2(z, x);
    return Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8 + 0.5) % 2 === 0 ? C(1, 1, 1) : C(0.75, 0.75, 0.75);
  })]);
}

function loungerGeometry(): THREE.BufferGeometry {
  const back = new THREE.BoxGeometry(0.62, 0.06, 0.7);
  // the backrest rises away from the seat
  back.rotateX(0.7);
  back.translate(0, 0.55, -0.9);
  return merge([box(0.62, 0.06, 1.4, 0, 0.32, 0.15, 0xffffff), prep(back, 0xffffff), box(0.05, 0.3, 0.05, 0.27, 0.15, 0.7, 0xcccccc), box(0.05, 0.3, 0.05, -0.27, 0.15, 0.7, 0xcccccc)]);
}

function lifeguardGeometry(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.15, 2.2, 0.15, sx * 1.1, 1.1, sz * 1.1, 0xf5f5f0));
  p.push(box(3, 0.15, 3, 0, 2.25, 0, 0xf5f5f0));
  p.push(box(2.2, 1.8, 2.2, 0, 3.2, 0, 0xffffff));
  const roof = new THREE.ConeGeometry(2.0, 0.9, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 4.55, 0);
  p.push(prep(roof, 0xffffff));
  const ramp = new THREE.BoxGeometry(0.9, 0.08, 3.2);
  ramp.rotateX(0.75);
  ramp.translate(0, 1.15, 2.2);
  p.push(prep(ramp, 0xe8e0d0));
  return merge(p);
}

/**
 * Pitched roofs: barrel clay tiles on reddish roofs, asphalt shingles on the rest - colour and normal
 * maps of 2 m patches modelled and rendered in Blender (tools/palmera/roofs.py -> roofs.webp). Each
 * slope is mapped in world metres along its own ridge (from the face's screen-space normal, as the
 * prism instances are non-uniformly scaled); the gable ends stay plain.
 */
function pitchedRoofMaterial(): THREE.MeshStandardMaterial {
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'palmera/';
  const u = { uRoofTex: { value: new THREE.Texture() as THREE.Texture }, uRoofOn: { value: 0 } };
  new THREE.TextureLoader().load(base + 'roofs.webp', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    u.uRoofTex.value = t;
    u.uRoofOn.value = 1;
  });
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRW;\nvarying vec3 vRL;\nvarying vec3 vRN;\nattribute vec3 aWall;\nvarying vec3 vWall;\nvarying float vRY;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  // the slope's normal per vertex (through the inverse-transpose: the prisms are non-uniformly scaled),
  // and the position measured from the roof's own origin. The frame used to come from screen-space
  // derivatives of absolute world position, too imprecise hundreds of metres out: the tiles and
  // shingles were sampled metres off from pixel to pixel and showed as grit
  mat4 rm = modelMatrix;
  #ifdef USE_INSTANCING
  rm = modelMatrix * instanceMatrix;
  #endif
  vec4 rw = rm * vec4(transformed, 1.0);
  vRW = rw.xyz;
  vRL = rw.xyz - (rm * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vRN = normalize(transpose(inverse(mat3(rm))) * objectNormal);
  vWall = aWall;
  vRY = transformed.y;
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRW; varying vec3 vRL; varying vec3 vRN; varying vec3 vWall; varying float vRY; uniform sampler2D uRoofTex; uniform float uRoofOn;\nvec3 rN; vec3 rT; vec3 rB; vec2 rUv; float rOn; float rCol;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
rN = normalize(vRN);
if (rN.y < 0.0) rN = -rN;
rOn = uRoofOn * step(0.2, rN.y) * step(rN.y, 0.985);
rT = normalize(vec3(-rN.z, 0.0, rN.x) + 1e-5);
rB = normalize(cross(rN, rT));
if (rB.y < 0.0) { rB = -rB; rT = -rT; }
rUv = vec2(dot(vRL, rT), dot(vRL, rB)) / 2.0;
#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
rCol = step(vColor.g * 1.25, vColor.r);
#else
rCol = 1.0;
#endif
if (rOn > 0.5) {
  vec2 cell = (fract(rUv) * 0.484 + 0.008) + vec2(rCol > 0.5 ? 0.0 : 0.5, 0.5);
  vec3 tc = textureGrad(uRoofTex, cell, dFdx(rUv) * 0.484, dFdy(rUv) * 0.484).rgb;
  diffuseColor.rgb *= rCol > 0.5 ? pow(tc, vec3(4.5)) * 1.7 : pow(tc, vec3(2.2)) * 1.25;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
// the triangular gable ends are wall, in the building's colour (after the roof's instance colour is applied)
if (rN.y < 0.2 && dot(vWall, vec3(1.0)) > 0.0) diffuseColor.rgb = vWall * 0.92;
// the soffit (the only flat face): painted board, a little shaded
if (rN.y > 0.985) diffuseColor.rgb = vec3(0.8, 0.79, 0.76);
// the fascia round the eaves: painted trim
if (vRY < -0.002 && rN.y < 0.2) diffuseColor.rgb = vec3(0.9, 0.89, 0.86);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (rOn > 0.5) {
  vec2 cell = (fract(rUv) * 0.484 + 0.008) + vec2(rCol > 0.5 ? 0.0 : 0.5, 0.0);
  vec3 tn = textureGrad(uRoofTex, cell, dFdx(rUv) * 0.484, dFdy(rUv) * 0.484).rgb * 2.0 - 1.0;
  tn.xy *= rCol > 0.5 ? 1.6 : 1.0;
  vec3 wn = normalize(rT * tn.x + rB * tn.y + rN * tn.z);
  normal = normalize(mat3(viewMatrix) * wn);
}`,
      );
  };
  m.customProgramCacheKey = () => 'palmera-roof-v9';
  return m;
}

function roofGeometry(): THREE.BufferGeometry {
  // unit gable prism, ridge along x, base at y=0 (F: the fascia's depth, in roof heights - ~18 cm)
  const F = 0.075;
  const pos = [
    // front slope (z+)
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
    // back slope
    0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
    // gables
    -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
    0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0,
    // soffit: the underside, so the eaves are closed (you saw sky and trees through them from the street),
    // at the foot of the fascia
    -0.5, -F, -0.5, 0.5, -F, -0.5, 0.5, -F, 0.5, -0.5, -F, -0.5, 0.5, -F, 0.5, -0.5, -F, 0.5,
  ];
  // the fascia: a board round the eaves under the edge of the slopes (the roof was a sheet with a
  // knife edge, no thickness to it at all)
  const q = (a: number[], b: number[]) => {
    pos.push(a[0], 0, a[1], b[0], 0, b[1], b[0], -F, b[1], a[0], 0, a[1], b[0], -F, b[1], a[0], -F, a[1]);
  };
  q([0.5, 0.5], [-0.5, 0.5]);
  q([-0.5, -0.5], [0.5, -0.5]);
  q([-0.5, 0.5], [-0.5, -0.5]);
  q([0.5, -0.5], [0.5, 0.5]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------ city
export class City {
  chunks = new ChunkManager();
  lampHeadMat = new THREE.MeshBasicMaterial({ color: 0x999988 });
  poolMat: THREE.MeshBasicMaterial;
  /** a little added light as well, so near-black tarmac under a lamp still picks up a glow */
  poolAddMat: THREE.MeshBasicMaterial;
  /** shop-window light spilling onto the pavement at night */
  spillMat: THREE.MeshBasicMaterial;
  neonMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true });
  signMat = neonSignMaterial();
  shopSignMat = shopSignMaterial();
  palmMats: THREE.MeshStandardMaterial[] = [];
  private beaconMat = new THREE.MeshBasicMaterial({ color: 0xffeeaa });

  constructor(private scene: THREE.Scene, public map: CityMap) {
    // lamp pools light what they fall on (dst x (1 + light)) rather than adding a flat glow over it: added
    // light buried the asphalt where pools overlapped, the middle of a lit junction a flat peach square
    this.poolMat = new THREE.MeshBasicMaterial({ map: T.lampPoolTexture(), color: 0x000000, transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor });
    this.poolAddMat = new THREE.MeshBasicMaterial({ map: this.poolMat.map, color: 0xffbf80, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.spillMat = new THREE.MeshBasicMaterial({ map: spillTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.buildGround();
    this.buildRoads();
    this.buildSidewalks();
    this.buildFlats();
    this.buildBuildings();
    this.buildProps();
    this.buildFurniture();
    this.buildDecals();
    this.buildBridge();
    this.buildDocks();
    this.buildLandmarks();
  }

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, shadow = false, receive = true): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    this.scene.add(m);
    return m;
  }

  private buildGround() {
    const grass = T.grassTexture(), sand = T.sandTexture(), mud = T.mudTexture(), conc = T.concreteTexture();
    const g1 = new MB();
    g1.flat(-480, MAIN.z0, 80, MAIN.z1, 0, 24);
    // the suburbs' lawns are mown: faint light and dark stripes, laid one way or the other per yard
    const lawn = new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 });
    lawn.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLawnW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLawnW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_fragment_end>', LAWN_SPEC)
        .replace(
          '#include <common>',
          '#include <common>\n' + LAWN_NOISE,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
${LAWN_PATCHES}
{
  vec2 lp = vLawnW.xz;
  vec2 yc = floor(lp / vec2(17.0, 15.0));
  float o = fract(sin(dot(yc, vec2(12.9898, 78.233))) * 43758.5453);
  float a = (o < 0.5 ? lp.x : lp.y) / 1.3 + o * 7.0;
  float fa = fwidth(a);
  float st = smoothstep(-fa, fa, sin(a * 3.14159));
  float k = 1.0 - smoothstep(0.15, 0.6, fa);
  diffuseColor.rgb *= mix(1.0, mix(0.86, 1.1, st), k);
}`,
        );
    };
    lawn.customProgramCacheKey = () => 'palmera-lawn-v4';
    this.add(g1.geo(), D(lawn, 'leafy_grass', { scale: 2.5, albedo: 0.9, normal: 0.9, rough: [0.75, 1] }));
    const g2 = new MB();
    g2.flat(80, MAIN.z0, MAIN.x1, MAIN.z1, 0, 8);
    g2.flat(ISLAND.x0, ISLAND.z0, BEACH.x0, ISLAND.z1, 0, 8);
    this.add(g2.geo(), D(new THREE.MeshStandardMaterial({ map: conc, roughness: 0.9, color: 0xf2ece2 }), 'concrete_pavement', { aligned: true, scale: 2, albedo: 0.5, normal: 0.8, rough: [0.6, 0.95] }));
    const g3 = new MB();
    g3.flat(MAIN.x0, MAIN.z0, -480, MAIN.z1, 0, 20);
    // the marsh: wet olive-brown, not lawn - and not one even colour to the horizon: big soft patches of
    // greener growth, sun-dried straw and dark wet ground, mottled finer within (it read as a flat
    // brown plain past the near grass)
    const marsh = new THREE.MeshStandardMaterial({ map: mud, roughness: 0.9, color: 0x9c946a });
    marsh.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vMW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMW = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vMW;
float mhH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mhN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mhH(i), mhH(i + vec2(1, 0)), f.x), mix(mhH(i + vec2(0, 1)), mhH(i + vec2(1, 1)), f.x), f.y); }
float mhF(vec2 p) { return mhN(p) * 0.55 + mhN(p * 2.07 + 3.1) * 0.3 + mhN(p * 4.3 - 1.7) * 0.15; }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
{
  float g = mhF(vMW / 46.0), d = mhF(vMW / 31.0 + 17.0), wt = mhF(vMW / 23.0 - 9.0);
  float fine = mhF(vMW / 5.5);
  vec3 tint = vec3(1.0);
  tint = mix(tint, vec3(0.74, 1.14, 0.66), smoothstep(0.42, 0.66, g));
  tint = mix(tint, vec3(1.36, 1.2, 0.84), smoothstep(0.5, 0.72, d) * 0.9);
  tint = mix(tint, vec3(0.5, 0.52, 0.48), smoothstep(0.56, 0.76, wt) * 0.85);
  diffuseColor.rgb *= tint * (0.84 + 0.32 * fine);
}`,
        );
    };
    marsh.customProgramCacheKey = () => 'palmera-marsh-v2';
    this.add(g3.geo(), D(marsh, 'leafy_grass', { scale: 3, albedo: 0.45, normal: 0.8 }));
    // beach: flat sand then a slope into the sea
    const b = new MB();
    // (the slope's top wanders seaward along the shore - shoreOff - so the strip is cut every 4 m along
    // z and finely across the waterline)
    {
      const xs = [BEACH.x0, ISLAND.x1];
      for (let x = ISLAND.x1 + 2; x < 760; x += 2) xs.push(x);
      xs.push(770, 800, 860);
      const nz = Math.round((ISLAND.z1 - ISLAND.z0) / 4);
      const y = (x: number, z: number) => groundBase(Math.min(x, 859), z) + 0.01;
      for (let i = 0; i < xs.length - 1; i++) {
        const xa = xs[i], xb = xs[i + 1];
        for (let j = 0; j < nz; j++) {
          const za = ISLAND.z0 + ((ISLAND.z1 - ISLAND.z0) * j) / nz, zb = ISLAND.z0 + ((ISLAND.z1 - ISLAND.z0) * (j + 1)) / nz;
          b.quad([xa, y(xa, zb), zb], [xb, y(xb, zb), zb], [xb, y(xb, za), za], [xa, y(xa, za), za], [xa / 16, -zb / 16], [xb / 16, -zb / 16], [xb / 16, -za / 16], [xa / 16, -za / 16]);
        }
      }
    }
    // sand around the island tips
    b.flat(ISLAND.x0, ISLAND.z1 - 1, BEACH.x0, ISLAND.z1, 0.005, 16);
    // the spits at both ends of the beach, sloping away into the sea
    {
      const sx = [BEACH.x0];
      for (let x = BEACH.x0 + 4; x < 760; x += 4) sx.push(x);
      sx.push(770, 800, 830, 859);
      for (const side of [-1, 1]) {
        const edge = side < 0 ? ISLAND.z0 : ISLAND.z1;
        for (let i = 0; i < sx.length - 1; i++)
          for (let j = 0; j < 10; j++) {
            const oa = (j / 10) * SPIT, ob = ((j + 1) / 10) * SPIT - (j === 9 ? 0.01 : 0);
            const za = side < 0 ? edge - ob : edge + oa, zb = side < 0 ? edge - oa : edge + ob;
            const xa = sx[i], xb = sx[i + 1];
            const y = (x: number, z: number) => groundBase(x, z) + 0.01;
            b.quad([xa, y(xa, zb), zb], [xb, y(xb, zb), zb], [xb, y(xb, za), za], [xa, y(xa, za), za], [xa / 16, -zb / 16], [xb / 16, -zb / 16], [xb / 16, -za / 16], [xa / 16, -za / 16]);
          }
      }
    }
    this.add(b.geo(), sandDetail(D(new THREE.MeshStandardMaterial({ map: sand, roughness: 1 }), 'coast_sand_01', { scale: 3, albedo: 0.9, normal: 1.0, rough: [0.8, 1] })));
    // the beach road's edge: a low concrete kerb along the sand (gaps for the beach paths), and sand
    // blown off the beach lying across the outer lane in drifts and fingers. The sand used to meet the
    // asphalt along a ruled line
    {
      const kb: THREE.BufferGeometry[] = [];
      const zs: [number, number][] = [];
      let z = ISLAND.z0 + 2;
      const krng = new Rng(77);
      while (z < ISLAND.z1 - 2) {
        const len = 30 + krng.next() * 40;
        zs.push([z, Math.min(z + len, ISLAND.z1 - 2)]);
        z += len + 3.5;
      }
      for (const [za, zb] of zs) kb.push(box(0.22, 0.16, zb - za, BEACH.x0 + 0.11, 0.08, (za + zb) / 2, 0xd9d3c6));
      const kg = merge(kb);
      const km = new THREE.Mesh(kg, D(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 'concrete_pavement', { scale: 2, albedo: 0.6, normal: 0.6 }));
      km.castShadow = km.receiveShadow = true;
      this.scene.add(km);
      const dr = new MB();
      dr.quad([BEACH.x0 - 3.2, 0.012, ISLAND.z1], [BEACH.x0, 0.012, ISLAND.z1], [BEACH.x0, 0.012, ISLAND.z0], [BEACH.x0 - 3.2, 0.012, ISLAND.z0], [0, -ISLAND.z1 / 41], [1, -ISLAND.z1 / 41], [1, -ISLAND.z0 / 41], [0, -ISLAND.z0 / 41]);
      const dm = new THREE.MeshStandardMaterial({ map: sandDriftTexture(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const dmesh = new THREE.Mesh(dr.geo(), dm);
      dmesh.receiveShadow = true;
      dmesh.renderOrder = 1;
      this.scene.add(dmesh);
    }
    // seawalls
    const sw: THREE.BufferGeometry[] = [];
    const wall = (x0: number, z0: number, x1: number, z1: number) => sw.push(box(Math.max(0.6, x1 - x0), 5, Math.max(0.6, z1 - z0), (x0 + x1) / 2, -2.5, (z0 + z1) / 2, 0xbdb5a6));
    wall(MAIN.x0, MAIN.z0 - 0.3, MAIN.x1, MAIN.z0 + 0.3);
    wall(MAIN.x0, MAIN.z1 - 0.3, MAIN.x1, MAIN.z1 + 0.3);
    wall(MAIN.x0 - 0.3, MAIN.z0, MAIN.x0 + 0.3, MAIN.z1);
    wall(MAIN.x1 - 0.3, MAIN.z0, MAIN.x1 + 0.3, MAIN.z1);
    wall(ISLAND.x0 - 0.3, ISLAND.z0, ISLAND.x0 + 0.3, ISLAND.z1);
    wall(ISLAND.x0, ISLAND.z0 - 0.3, BEACH.x0, ISLAND.z0 + 0.3);
    wall(ISLAND.x0, ISLAND.z1 - 0.3, BEACH.x0, ISLAND.z1 + 0.3);
    // bayfront railing
    // railing with gaps for the causeway and the marina boardwalk
    const gaps: [number, number][] = [[BRIDGE.z - BRIDGE.half - 1, BRIDGE.z + BRIDGE.half + 1], [96, 364]];
    const runs: [number, number][] = [];
    let z0 = MAIN.z0;
    for (const [a, b] of gaps) {
      runs.push([z0, a]);
      z0 = b;
    }
    runs.push([z0, MAIN.z1]);
    // a painted steel seafront railing: posts every 2 m on little base plates, a top rail and a mid rail
    // (it was a post every 4 m under a single bar, in the sea wall's coral stone)
    const rail: THREE.BufferGeometry[] = [];
    const rx = MAIN.x1 - 0.3;
    for (const [a, b] of runs) {
      const n = Math.max(1, Math.round((b - a) / 2));
      for (let i = 0; i <= n; i++) {
        const z = a + ((b - a) * i) / n;
        const y0 = groundAt(rx, z);
        rail.push(box(0.06, 1.06, 0.06, rx, y0 + 0.53, z, 0xeef0ee), box(0.14, 0.02, 0.14, rx, y0 + 0.01, z, 0xd8dbd8));
      }
      const y0 = groundAt(rx, (a + b) / 2);
      rail.push(box(0.07, 0.06, b - a, rx, y0 + 1.06, (a + b) / 2, 0xf4f5f3), box(0.04, 0.04, b - a, rx, y0 + 0.56, (a + b) / 2, 0xeef0ee));
      this.map.colliders.add(MAIN.x1 - 0.5, a, MAIN.x1 - 0.1, b, -0.5, 1.1);
    }
    this.add(merge(rail), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 }), true);
    this.add(merge(sw), D(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 'coral_stone_wall', { aligned: true, scale: 2.5, albedo: 0.8, normal: 1 }));
  }

  private buildRoads() {
    const roadTex = T.roadTexture();
    const roads = new MB(), swamp = new MB(), inter = new MB(), cross = new MB(), bars = new MB(), tact = new MB(), arrows = new MB();
    const m = this.map;
    // at a signalled junction the lane lines stop short: the crossing (ROAD_HALF+0.3 .. +3.3 from the
    // node) and a stop bar across the inbound lane just behind it sit on plain asphalt, not painted through
    const STOP = ROAD_HALF + 4.4;
    for (const e of m.edges) {
      if (e.bridge) continue;
      const A = m.nodes[e.a], B = m.nodes[e.b];
      const y = 0.02;
      const mb = e.swamp ? swamp : roads;
      // a rectangle along the edge: t from A, off across (+ = right of A->B)
      const rect = (into: MB, t0: number, t1: number, o0: number, o1: number, yy: number, uv: (t: number, o: number) => number[]) => {
        const P = (t: number, o: number) => [A.x + e.dx * t - e.dz * o, yy, A.z + e.dz * t + e.dx * o];
        into.quad(P(t0, o0), P(t0, o1), P(t1, o1), P(t1, o0), uv(t0, o0), uv(t0, o1), uv(t1, o1), uv(t1, o0));
      };
      const world = (t: number, o: number) => [(A.x + e.dx * t - e.dz * o) / 12, -(A.z + e.dz * t + e.dx * o) / 12];
      const trim = !e.swamp && e.len > 2 * STOP + 4;
      const ta = trim && A.light ? STOP : ROAD_HALF, tb = e.len - (trim && B.light ? STOP : ROAD_HALF);
      // left = -right; u: 0 at left, 1 at right; v runs with distance from the node so it doesn't jump
      rect(mb, ta, tb, -ROAD_HALF, ROAD_HALF, y, (t, o) => [(o + ROAD_HALF) / (2 * ROAD_HALF), (t - ROAD_HALF) / 24]);
      if (ta > ROAD_HALF) {
        rect(inter, ROAD_HALF, ta, -ROAD_HALF, ROAD_HALF, y, world);
        // traffic into A drives on A's side of the road's right: offsets < 0
        rect(bars, ROAD_HALF + 3.6, ROAD_HALF + 4.05, -ROAD_HALF + 0.35, -0.2, 0.03, (t, o) => [(o + ROAD_HALF - 0.35) / (ROAD_HALF - 0.55), (t - ROAD_HALF - 3.6) / 0.45]);
      }
      // lane arrows painted 8-14 m back from a signalled junction: straight on, or straight-and-left on
      // about a third (head toward the junction, the left branch to the driver's left)
      if (!e.swamp && e.len > 2 * ROAD_HALF + 30) {
        const AL = 6.0, AW = 1.4;
        if (A.light) {
          const t0 = ROAD_HALF + 8, var_ = (e.id * 7 + 1) % 3 === 0 ? 0.5 : 0;
          rect(arrows, t0, t0 + AL, -LANE_OFF - AW / 2, -LANE_OFF + AW / 2, 0.031, (t, o) => [var_ + 0.5 * (-LANE_OFF + AW / 2 - o) / AW, 1 - (t - t0) / AL]);
        }
        if (B.light) {
          const t0 = e.len - ROAD_HALF - 8 - AL, var_ = (e.id * 5 + 2) % 3 === 0 ? 0.5 : 0;
          rect(arrows, t0, t0 + AL, LANE_OFF - AW / 2, LANE_OFF + AW / 2, 0.031, (t, o) => [var_ + 0.5 * (o - (LANE_OFF - AW / 2)) / AW, (t - t0) / AL]);
        }
      }
      if (tb < e.len - ROAD_HALF) {
        rect(inter, tb, e.len - ROAD_HALF, -ROAD_HALF, ROAD_HALF, y, world);
        rect(bars, e.len - ROAD_HALF - 4.05, e.len - ROAD_HALF - 3.6, 0.2, ROAD_HALF - 0.35, 0.03, (t, o) => [(o - 0.2) / (ROAD_HALF - 0.55), (t - e.len + ROAD_HALF + 4.05) / 0.45]);
      }
    }
    for (const n of m.nodes) {
      const h = ROAD_HALF;
      inter.flat(n.x - h, n.z - h, n.x + h, n.z + h, 0.021, 12);
      if (!n.light) continue;
      for (const eid of n.edges) {
        const e = m.edges[eid];
        let dx = e.dx, dz = e.dz;
        if (e.b === n.id) { dx = -dx; dz = -dz; }
        const cx = n.x + dx * (ROAD_HALF + 1.8), cz = n.z + dz * (ROAD_HALF + 1.8);
        const rx = -dz * ROAD_HALF, rz = dx * ROAD_HALF;
        const fx = dx * 1.5, fz = dz * 1.5, y = 0.03;
        cross.quad([cx - rx - fx, y, cz - rz - fz], [cx + rx - fx, y, cz + rz - fz], [cx + rx + fx, y, cz + rz + fz], [cx - rx + fx, y, cz - rz + fz], [0, 0], [1, 0], [1, 1], [0, 1]);
        // the yellow tactile pad on the sidewalk at each end of the crossing: 0.6 m of raised domes across
        // the full width the crossing meets the kerb (the walk met a bare kerb edge)
        for (const sd of [-1, 1]) {
          const ux = -dz, uz = dx, o0 = sd * (ROAD_HALF + 0.08), o1 = sd * (ROAD_HALF + 0.68), gx = dx * 1.2, gz = dz * 1.2;
          // laid on the dropped kerb's slope (it ramps from the road, 0.03 m, up to the walk over 1.3 m)
          const P = (o: number, g: number) => [cx + ux * o + gx * g, 0.03 + (Math.abs(o) - ROAD_HALF) / 1.3 * 0.09 + 0.006, cz + uz * o + gz * g];
          const q = [P(o0, -0.8), P(o1, -0.8), P(o1, 1), P(o0, 1)];
          if (sd > 0) tact.quad(q[0], q[1], q[2], q[3], [0, 0], [1, 0], [1, 1], [0, 1]);
          else tact.quad(q[0], q[3], q[2], q[1], [0, 0], [0, 1], [1, 1], [1, 0]);
        }
      }
    }
    const asph = { scale: 6, albedo: 0.7, normal: 0.9, rough: [0.8, 1.0] as [number, number] };
    // (the street lamps' light lands on the asphalt itself too, not only in the pool decals: the
    // roads stayed near black between lamps a few metres apart)
    this.add(roads.geo(), addLampLight(D(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92  }), 'asphalt_02', asph), 1.3, 2.0));
    this.add(swamp.geo(), D(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 1, color: 0xb8a888 }), 'asphalt_02', asph));
    this.add(inter.geo(), addLampLight(D(new THREE.MeshStandardMaterial({ map: T.intersectionTexture(), roughness: 0.92  }), 'asphalt_02', asph), 1.3, 2.0));
    const cw = this.add(cross.geo(), new THREE.MeshStandardMaterial({ map: T.crosswalkTexture(), transparent: true, roughness: 0.9, depthWrite: false }));
    this.add(tact.geo(), new THREE.MeshStandardMaterial({ map: tactileTexture(), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.add(arrows.geo(), new THREE.MeshStandardMaterial({ map: laneArrowTexture(), transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // storm drains: a cast-iron grate in the gutter near each end of every street, both sides, with the
    // dark intake slot in the kerb face above it
    {
      const grt = new MB(), slot = new MB();
      for (const e of m.edges) {
        if (e.bridge || e.swamp || e.len < 2 * ROAD_HALF + 16) continue;
        const A = m.nodes[e.a];
        const rx = -e.dz, rz = e.dx;
        for (const t of [ROAD_HALF + 5.2, e.len - ROAD_HALF - 5.2]) {
          for (const sd of [-1, 1]) {
            const at = (tt: number, o: number, yy: number) => [A.x + e.dx * tt + rx * o * sd, yy, A.z + e.dz * tt + rz * o * sd];
            const o0 = ROAD_HALF - 0.47, o1 = ROAD_HALF - 0.03, gy = 0.032;
            const q = [at(t - 0.45, o0, gy), at(t + 0.45, o0, gy), at(t + 0.45, o1, gy), at(t - 0.45, o1, gy)];
            // facing up whichever side it is on
            const ny = (q[1][2] - q[0][2]) * (q[3][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[3][2] - q[0][2]);
            if (ny >= 0) grt.quad(q[0], q[1], q[2], q[3], [0, 0], [0, 1], [1, 1], [1, 0]);
            else grt.quad(q[0], q[3], q[2], q[1], [0, 0], [1, 0], [1, 1], [0, 1]);
            // the slot, just proud of the kerb face, facing the road
            const ko = ROAD_HALF - 0.004;
            const w = [at(t - 0.55, ko, 0.025), at(t + 0.55, ko, 0.025), at(t + 0.55, ko, 0.095), at(t - 0.55, ko, 0.095)];
            const ex = w[1][0] - w[0][0], ez = w[1][2] - w[0][2];
            if ((-ez) * (-rx * sd) + ex * (-rz * sd) >= 0) slot.quad(w[0], w[1], w[2], w[3], [0, 0], [1, 0], [1, 1], [0, 1]);
            else slot.quad(w[1], w[0], w[3], w[2], [0, 0], [1, 0], [1, 1], [0, 1]);
          }
        }
      }
      this.add(grt.geo(), addLampLight(new THREE.MeshStandardMaterial({ map: drainGrateTexture(), roughness: 0.55, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 1.3, 2.0));
      this.add(slot.geo(), new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 1 }));
    }
    cw.renderOrder = 1;
    // the stop bars worn like the crossings: scuffed in the lane's wheel tracks, ragged, pitted
    this.add(bars.geo(), new THREE.MeshStandardMaterial({ map: T.stopBarTexture(), transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }

  private buildSidewalks() {
    const mb = new MB(), cornerFill = new MB();
    const y = 0.12;
    const side = (x0: number, z0: number, x1: number, z1: number) => {
      mb.flat(x0, z0, x1, z1, y, 4);
      // curb faces
      mb.quad([x0, 0, z1], [x1, 0, z1], [x1, y, z1], [x0, y, z1], [0, 0], [1, 0], [1, 0.03], [0, 0.03]);
      mb.quad([x1, 0, z0], [x0, 0, z0], [x0, y, z0], [x1, y, z0], [0, 0], [1, 0], [1, 0.03], [0, 0.03]);
      mb.quad([x1, 0, z1], [x1, 0, z0], [x1, y, z0], [x1, y, z1], [0, 0], [1, 0], [1, 0.03], [0, 0.03]);
      mb.quad([x0, 0, z0], [x0, 0, z1], [x0, y, z1], [x0, y, z0], [0, 0], [1, 0], [1, 0.03], [0, 0.03]);
    };
    // the block corners are rounded (1.2 m): a quarter disc of sidewalk with the kerb face following it,
    // and the junction's asphalt filling the corner it leaves - every street corner was a sharp 90 degree
    // box edge
    const R = 1.2, NA = 8;
    const up = (a: number[], b_: number[], c: number[], target: MB, uvk: number) => {
      const ny = (b_[2] - a[2]) * (c[0] - a[0]) - (b_[0] - a[0]) * (c[2] - a[2]);
      const [p1, p2] = ny >= 0 ? [b_, c] : [c, b_];
      target.quad(a, p1, p2, p2, [a[0] / uvk, -a[2] / uvk], [p1[0] / uvk, -p1[2] / uvk], [p2[0] / uvk, -p2[2] / uvk], [p2[0] / uvk, -p2[2] / uvk]);
    };
    const corner = (kx: number, kz: number, sx: number, sz: number) => {
      const cx = kx + sx * R, cz = kz + sz * R;
      const P = (i: number, yy: number) => {
        const t = (i / NA) * Math.PI / 2;
        return [cx - sx * R * Math.cos(t), yy, cz - sz * R * Math.sin(t)];
      };
      for (let i = 0; i < NA; i++) {
        up([cx, y, cz], P(i, y), P(i + 1, y), mb, 4);
        // the kerb face, out from the centre
        const a0 = P(i, 0), a1 = P(i + 1, 0), b1 = P(i + 1, y), b0 = P(i, y);
        const mx = (a0[0] + a1[0]) / 2 - cx, mz = (a0[2] + a1[2]) / 2 - cz;
        const ex = a1[0] - a0[0], ez = a1[2] - a0[2];
        // normal of a0-a1-b1-b0 is (e x up): (-ez, 0, ex) up to sign
        if (-ez * mx + ex * mz > 0) mb.quad(a0, a1, b1, b0, [0, 0], [1, 0], [1, 0.03], [0, 0.03]);
        else mb.quad(a1, a0, b0, b1, [0, 0], [1, 0], [1, 0.03], [0, 0.03]);
        up([kx, 0.021, kz], P(i, 0.021), P(i + 1, 0.021), cornerFill, 12);
      }
    };
    // dropped kerbs: where a crossing meets the sidewalk the kerb ramps down to the road over RAMP m, the
    // cut ends of the slab standing as its returns (every crossing met a full-height kerb). The crossings'
    // ends (see the crossings in the road build: ROAD_HALF + 1.8 out along each street from a lit junction)
    const RAMP = 1.3, RAMP_Y = 0.03;
    const ends: { x: number; z: number; alongX: boolean }[] = [];
    for (const n of this.map.nodes) {
      if (!n.light) continue;
      for (const eid of n.edges) {
        const e = this.map.edges[eid];
        let dx = e.dx, dz = e.dz;
        if (e.b === n.id) { dx = -dx; dz = -dz; }
        if (Math.abs(dx) > 0.99 || Math.abs(dz) > 0.99) {
          const cx = n.x + dx * (ROAD_HALF + 1.8), cz = n.z + dz * (ROAD_HALF + 1.8);
          for (const sd of [-1, 1]) ends.push({ x: cx - dz * ROAD_HALF * sd, z: cz + dx * ROAD_HALF * sd, alongX: Math.abs(dx) > 0.99 });
        }
      }
    }
    const ramp = (ax: number, az: number, bx: number, bz: number, ox: number, oz: number, dep = RAMP) => {
      // a sloped slab from the road edge a-b up to the sidewalk dep m in (o: the inward unit offset)
      const A = [ax, RAMP_Y, az], B = [bx, RAMP_Y, bz], C = [bx + ox * dep, y, bz + oz * dep], D_ = [ax + ox * dep, y, az + oz * dep];
      const ny = (B[2] - A[2]) * (D_[0] - A[0]) - (B[0] - A[0]) * (D_[2] - A[2]);
      if (ny >= 0) mb.quad(A, B, C, D_, [A[0] / 4, -A[2] / 4], [B[0] / 4, -B[2] / 4], [C[0] / 4, -C[2] / 4], [D_[0] / 4, -D_[2] / 4]);
      else mb.quad(A, D_, C, B, [A[0] / 4, -A[2] / 4], [D_[0] / 4, -D_[2] / 4], [C[0] / 4, -C[2] / 4], [B[0] / 4, -B[2] / 4]);
    };
    // a strip along x (road edge at z = edgeZ, the walk inward toward +oz) or along z, split round its ramps
    const stripX = (x0: number, x1: number, edgeZ: number, oz: number) => {
      const cuts = ends.filter((q) => q.alongX && Math.abs(q.z - edgeZ) < 0.6 && q.x + 1.5 > x0 && q.x - 1.5 < x1)
        .map((q) => [Math.max(x0, q.x - 1.5), Math.min(x1, q.x + 1.5)]).sort((p, q) => p[0] - q[0]);
      let at = x0;
      const zIn = edgeZ + oz * SIDEWALK;
      for (const [r0, r1] of cuts) {
        if (r1 - r0 < 0.4 || r0 < at) continue;
        if (r0 > at) side(at, Math.min(edgeZ, zIn), r0, Math.max(edgeZ, zIn));
        const zr = edgeZ + oz * RAMP;
        side(r0, Math.min(zr, zIn), r1, Math.max(zr, zIn));
        ramp(r0, edgeZ, r1, edgeZ, 0, oz);
        at = r1;
      }
      if (x1 > at) side(at, Math.min(edgeZ, zIn), x1, Math.max(edgeZ, zIn));
    };
    const stripZ = (z0: number, z1: number, edgeX: number, ox: number, width = SIDEWALK) => {
      const cuts = ends.filter((q) => !q.alongX && Math.abs(q.x - edgeX) < 0.6 && q.z + 1.5 > z0 && q.z - 1.5 < z1)
        .map((q) => [Math.max(z0, q.z - 1.5), Math.min(z1, q.z + 1.5)]).sort((p, q) => p[0] - q[0]);
      let at = z0;
      const xIn = edgeX + ox * width;
      for (const [r0, r1] of cuts) {
        if (r1 - r0 < 0.4 || r0 < at) continue;
        if (r0 > at) side(Math.min(edgeX, xIn), at, Math.max(edgeX, xIn), r0);
        // (the corner pieces are narrower than the ramp: there it runs the piece's full width)
        const dep = Math.min(RAMP, width);
        const xr = edgeX + ox * dep;
        if (width > dep + 0.01) side(Math.min(xr, xIn), r0, Math.max(xr, xIn), r1);
        ramp(edgeX, r0, edgeX, r1, ox, 0, dep);
        at = r1;
      }
      if (z1 > at) side(Math.min(edgeX, xIn), at, Math.max(edgeX, xIn), z1);
    };
    for (const b of this.map.blocks) {
      const s = SIDEWALK;
      stripX(b.x0 + R, b.x1 - R, b.z0, 1);
      stripX(b.x0 + R, b.x1 - R, b.z1, -1);
      stripZ(b.z0 + R, b.z0 + s, b.x0, 1, R);
      stripZ(b.z0 + R, b.z0 + s, b.x1, -1, R);
      stripZ(b.z1 - s, b.z1 - R, b.x0, 1, R);
      stripZ(b.z1 - s, b.z1 - R, b.x1, -1, R);
      stripZ(b.z0 + s, b.z1 - s, b.x0, 1);
      stripZ(b.z0 + s, b.z1 - s, b.x1, -1);
      corner(b.x0, b.z0, 1, 1);
      corner(b.x1, b.z0, -1, 1);
      corner(b.x0, b.z1, 1, -1);
      corner(b.x1, b.z1, -1, -1);
    }
    this.add(cornerFill.geo(), addLampLight(D(new THREE.MeshStandardMaterial({ map: T.intersectionTexture(), roughness: 0.92 }), 'asphalt_02', { scale: 6, albedo: 0.7, normal: 0.9, rough: [0.8, 1.0] }), 1.3, 2.0));
    // the scan is exposed-aggregate concrete close up: at 2.2 m a tile and 80% of its contrast every
    // sidewalk read as coarse gravel, pebbles centimetres across. At 0.9 m and half the contrast it is
    // a fine-grained poured slab
    this.add(mb.geo(), D(sidewalkWear(new THREE.MeshStandardMaterial({ map: T.concreteTexture(), roughness: 0.88, color: 0xe9e3d8 })), 'concrete_floor_01', { scale: 0.9, albedo: 0.38, normal: 0.55, rough: [0.6, 0.95] }));
  }

  private buildFlats() {
    const kinds: Record<string, { mb: MB; mat: THREE.Material; y: number; rep: number }> = {
      // (the pools themselves are drawn on their own below, with water that has depth to it)
      pool: { mb: new MB(), mat: new THREE.MeshStandardMaterial(), y: 0.07, rep: 4 },
      rim: { mb: new MB(), mat: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.8 }), y: 0.05, rep: 4 },
      pond: { mb: new MB(), mat: pondMaterial(), y: 0.04, rep: 8 },
      court: { mb: new MB(), mat: new THREE.MeshStandardMaterial({ map: T.courtTexture(), roughness: 0.9 }), y: 0.04, rep: 1 },
      lot: { mb: new MB(), mat: addLampLight(D(new THREE.MeshStandardMaterial({ map: T.lotTexture(), roughness: 0.92  }), 'asphalt_02', { scale: 6, albedo: 0.7, normal: 0.9, rough: [0.55, 0.95] }), 1.3, 2.0), y: 0.03, rep: 10 },
      plaza: { mb: new MB(), mat: D(plazaPaving(this.map.flats.find((f) => f.kind === 'plaza')), 'terrazzo_tiles', { aligned: true, scale: 3, albedo: 0.8, normal: 0.6, rough: [0.3, 0.7] }), y: 0.04, rep: 3 },
      grass: { mb: new MB(), mat: D(lawnPatches(new THREE.MeshStandardMaterial({ map: T.grassTexture(), roughness: 0.95 })), 'leafy_grass', { scale: 2.5, albedo: 0.9, normal: 0.9, rough: [0.75, 1] }), y: 0.035, rep: 20 },
    };
    for (const f of this.map.flats) {
      const k = kinds[f.kind];
      const x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
      if (f.kind === 'court') {
        k.mb.quad([x0, k.y, z1], [x1, k.y, z1], [x1, k.y, z0], [x0, k.y, z0], [0, 0], [1, 0], [1, 1], [0, 1]);
      } else if (f.kind === 'pond') {
        // a lumpy oval, not a rectangle
        const N = 32, c = [f.x, k.y, f.z];
        const pt = (i: number) => {
          const a = (i / N) * Math.PI * 2, r = pondShape(f, a);
          return [f.x + Math.cos(a) * (f.w / 2) * r, k.y, f.z - Math.sin(a) * (f.d / 2) * r];
        };
        for (let i = 0; i < N; i++) {
          const p = pt(i), q = pt(i + 1);
          k.mb.quad(c, p, q, q, [0, 0], [0, 0], [0, 0], [0, 0]);
        }
      } else if (f.kind !== 'pool') k.mb.flat(x0, z0, x1, z1, k.y, k.rep);
      if (f.kind === 'pool') kinds.rim.mb.flat(x0 - 0.8, z0 - 0.8, x1 + 0.8, z1 + 0.8, kinds.rim.y, 4);
    }
    for (const k of Object.values(kinds)) if (k.mb.pos.length) this.add(k.mb.geo(), k.mat);
    // precast concrete wheel stops at the head of every lot stall: a bevelled kerb log on two pins, the
    // odd one chipped or shoved askew (the lots were bare paint on asphalt)
    if (this.map.wheelStops.length) {
      const g = new THREE.BoxGeometry(1.8, 0.13, 0.2, 1, 1, 1);
      // a trapezoid section: the top narrower than the base
      const pa = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0) pa.setZ(i, pa.getZ(i) * 0.6);
      g.computeVertexNormals();
      g.translate(0, 0.065 + 0.03, 0);
      const im = new THREE.InstancedMesh(g, addLampLight(new THREE.MeshStandardMaterial({ color: 0xbdb7ac, roughness: 0.9 }), 1.3, 2.0), this.map.wheelStops.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
      const col = new THREE.Color();
      this.map.wheelStops.forEach((w, i) => {
        const hh = Math.sin(w.x * 12.9898 + w.z * 78.233) * 43758.5453;
        const r = hh - Math.floor(hh);
        im.setMatrixAt(i, m4.compose(v.set(w.x + (r - 0.5) * 0.12, 0, w.z), q.setFromAxisAngle(up, (r - 0.5) * (r > 0.85 ? 0.35 : 0.05)), sc));
        im.setColorAt(i, col.setScalar(0.82 + 0.3 * r));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      this.scene.add(im);
    }
    // back-yard pools: each its own quad carrying its position in metres from the pool's centre and its
    // half-size, for water with depth to it (it was one flat sheet of bright cyan)
    {
      const pos: number[] = [], pl: number[] = [], half: number[] = [];
      for (const f of this.map.flats) {
        if (f.kind !== 'pool') continue;
        const hx = f.w / 2, hz = f.d / 2, y = kinds.pool.y;
        const c: [number, number][] = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, -hz], [hx, hz], [-hx, hz]];
        for (const [u, v] of [c[0], c[2], c[1], c[3], c[5], c[4]]) {
          pos.push(f.x + u, y, f.z + v);
          pl.push(u, v);
          half.push(hx, hz);
        }
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
        g.setAttribute('aPool', new THREE.Float32BufferAttribute(pl, 2));
        g.setAttribute('aHalf', new THREE.Float32BufferAttribute(half, 2));
        this.add(g, poolWaterMaterial());
      }
    }
  }

  private buildBuildings() {
    const mat = addLampLight(D(buildingMaterial(), 'white_stucco_02', { scale: 1.2, albedo: 0.5, normal: 0.35, faces: 'side' }));
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const big: Inst[] = [], small: Inst[] = [], roofs: Inst[] = [], neon: Inst[] = [];
    const neonCols = [0xff5fa2, 0x29e0d0, 0xb57bff, 0xffb347, 0x5fd3ff];
    const rng = new Rng(77);
    const q = new THREE.Quaternion();
    // the skyline's landmarks: the two tallest towers twist, the next ones step back and carry spires
    const towers = this.map.buildings.filter((b) => b.style === 0 && b.y0 === 0 && b.h > 30).sort((a, b) => b.h - a.h);
    const twisted = new Set(towers.slice(0, 2));
    const spires: Inst[] = [], beacons: Inst[] = [], pads: Inst[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (const b of this.map.buildings) {
      const col = new THREE.Color(b.color);
      if (twisted.has(b)) {
        this.landmarks.add(b);
        const fl = 3.6, n = Math.floor(b.h / fl);
        const turn = (Math.PI / 2) * (b.seed > 0.5 ? 1 : -1);
        for (let k = 0; k < n; k++) {
          const qa = new THREE.Quaternion().setFromAxisAngle(up, (k / n) * turn);
          big.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, k * fl, b.z), qa, new THREE.Vector3(b.w * 0.86, fl - 0.02, b.d * 0.86)), c: col, a: [0, b.seed + k * 0.013] });
        }
        spires.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, n * fl, b.z), q, new THREE.Vector3(1, 26, 1)), c: new THREE.Color(0xc8ccd0) });
        beacons.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, n * fl + 26.4, b.z), q, new THREE.Vector3(0.7, 0.7, 0.7)) });
        continue;
      }
      if (towers.includes(b) && b.h > 38 && (towers.indexOf(b) < 7 || rng.next() < 0.45)) {
        // setbacks: a base, a narrower middle, a crown
        this.landmarks.add(b);
        const h1 = b.h * 0.66, h2 = b.h * 0.22, h3 = b.h * 0.12;
        big.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.w, h1, b.d)), c: col, a: [0, b.seed] });
        big.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, h1, b.z), q, new THREE.Vector3(b.w * 0.76, h2, b.d * 0.76)), c: col, a: [0, b.seed + 0.31] });
        big.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, h1 + h2, b.z), q, new THREE.Vector3(b.w * 0.5, h3, b.d * 0.5)), c: col.clone().offsetHSL(0, 0, -0.08), a: [0, b.seed + 0.57] });
        // ledges where it steps in
        const lc = col.clone().lerp(new THREE.Color(0xffffff), 0.6);
        this.ledges.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, h1 - 0.3, b.z), q, new THREE.Vector3(b.w + 0.4, 0.5, b.d + 0.4)), c: lc });
        this.ledges.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, h1 + h2 - 0.3, b.z), q, new THREE.Vector3(b.w * 0.76 + 0.4, 0.5, b.d * 0.76 + 0.4)), c: lc });
        if (towers.indexOf(b) < 7) {
          const sh = 10 + rng.next() * 14;
          spires.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.h, b.z), q, new THREE.Vector3(0.8, sh, 0.8)), c: new THREE.Color(0xc8ccd0) });
          beacons.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.h + sh + 0.3, b.z), q, new THREE.Vector3(0.6, 0.6, 0.6)) });
        }
        continue;
      }
      // a pad on the clear part of the roof: none where a setback tier covers it, beside the plant room where there is one
      if (b.style === 0 && b.h > 30 && rng.next() < 0.35) {
        const on = this.map.buildings.find((o) => o !== b && Math.abs(o.y0 - (b.y0 + b.h)) < 0.5 && Math.abs(o.x - b.x) < (b.w + o.w) / 2 && Math.abs(o.z - b.z) < (b.d + o.d) / 2);
        let cx = b.x, cz = b.z, size = Math.min(b.w, b.d) * 0.7;
        if (on && on.w * on.d < 0.15 * b.w * b.d) {
          if (Math.abs(on.x - b.x) >= Math.abs(on.z - b.z)) {
            cx = b.x + Math.sign(b.x - on.x || 1) * b.w * 0.25;
            size = Math.min(b.w * 0.42, b.d * 0.8);
          } else {
            cz = b.z + Math.sign(b.z - on.z || 1) * b.d * 0.25;
            size = Math.min(b.d * 0.42, b.w * 0.8);
          }
        }
        if (!on || on.w * on.d < 0.15 * b.w * b.d) {
          this.helipads.add(b);
          this.padAt.set(b, { x: cx, z: cz });
          pads.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(cx, b.h + 0.06, cz), q, new THREE.Vector3(size, 1, size)) });
        }
      }
      const m = new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y0, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
      // (the swamp shacks marked 4.25: still sheds to the shader, but no roller door - they have a real door and a porch)
      const it: Inst = { m, c: col, a: [b.style === 4 && b.roof && b.y0 > 0.5 && b.h < 5 ? 4.25 : b.style, b.seed] };
      (b.h + b.y0 > 18 || b.style === 0 ? big : small).push(it);
      if (b.roof) this.pushRoof(b, roofs);
      if (b.style === 1 && b.y0 === 0 && b.h > 10) {
        // neon strip on the ocean-facing facade
        const nm = new THREE.Matrix4().compose(new THREE.Vector3(b.x + b.w / 2 + 0.12, b.h - 1.6, b.z), q, new THREE.Vector3(0.15, 0.35, b.d * 0.7));
        neon.push({ m: nm, c: new THREE.Color(rng.pick(neonCols)) });
        const nm2 = new THREE.Matrix4().compose(new THREE.Vector3(b.x + b.w / 2 + 0.12, 4.2, b.z), q, new THREE.Vector3(0.15, 0.25, b.d * 0.9));
        neon.push({ m: nm2, c: new THREE.Color(rng.pick(neonCols)) });
      }
    }
    this.buildBuildingDetail();
    // spires (a slim tapered mast), aircraft-warning lights, helipads
    const spG = new THREE.CylinderGeometry(0.08, 0.6, 1, 8);
    spG.translate(0, 0.5, 0);
    chunked(this.scene, this.chunks, spires, spG, new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.9 }), { far: 2400, shadow: true });
    chunked(this.scene, this.chunks, beacons, new THREE.SphereGeometry(0.5, 8, 6), this.beaconMat, { far: 2600, shadow: false, receive: false });
    const padG = new THREE.CircleGeometry(0.5, 32);
    padG.rotateX(-Math.PI / 2);
    chunked(this.scene, this.chunks, pads, padG, new THREE.MeshStandardMaterial({ map: helipadTexture(), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), { far: 1600, shadow: false });
    const attr = { name: 'aStyle', size: 2 };
    chunked(this.scene, this.chunks, big, geo, mat, { far: 2200, shadow: true, attr });
    chunked(this.scene, this.chunks, small, geo, mat, { far: 750, shadow: true, attr });
    const roofMat = pitchedRoofMaterial();
    chunked(this.scene, this.chunks, roofs, roofGeometry(), roofMat, { far: 700, shadow: true, attr: { name: 'aWall', size: 3 } });
    {
      const gm = addLampLight(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 }));
      // a half-round gutter would do as well; a 7-sided tube reads as one from the street
      const gg = new THREE.CylinderGeometry(0.06, 0.06, 1, 7, 1).rotateZ(Math.PI / 2);
      const pg = new THREE.CylinderGeometry(0.042, 0.042, 1, 7, 1);
      if (this.gutters.length) chunked(this.scene, this.chunks, this.gutters, gg, gm, { far: 260, shadow: true });
      if (this.pipes.length) chunked(this.scene, this.chunks, this.pipes, pg, gm, { far: 220, shadow: true });
    }
    const ng = new THREE.BoxGeometry(1, 1, 1);
    chunked(this.scene, this.chunks, neon, ng, this.neonMat, { far: 1500, shadow: false, receive: false });
  }

  /** what gives a box a building's silhouette: cornices and parapets, balconies, rooftop plant, awnings */
  /** towers reshaped (twisted, set back): no box cornice or parapet on them */
  grass: Grass | null = null;
  private landmarks = new Set<BuildingSpec>();
  readonly helipads = new Set<BuildingSpec>();
  /** where on each helipad roof the pad is painted */
  readonly padAt = new Map<BuildingSpec, { x: number; z: number }>();
  private ledges: Inst[] = [];
  /** glass caps, wedges, lit crown edges built (for tests) */
  crownStats = [0, 0, 0];

  /**
   * Light from the shop windows on the pavement: a soft fan in front of every street-floor shop
   * window (the same 4.6 m bays the facade shader draws), warm mostly, cool for a few, on at night.
   */
  /**
   * A fascia sign over about half the shop bays: the shop's trade lettered on a painted board just
   * above the glass, under the awning line (the shopfronts were glass in bare stucco, a street of
   * anonymous units); lit as the shops are, at night.
   */
  private buildShopSigns() {
    const out: Inst[] = [];
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const b of this.map.buildings) {
      if (b.y0 !== 0 || !(b.style === 1 || b.style === 3) || b.h < 4) continue;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const halfW = nx !== 0 ? b.d / 2 : b.w / 2;
        const nCols = Math.max(Math.floor((2 * halfW - 1.2) / 4.6), 0);
        const off = (2 * halfW - nCols * 4.6) / 2;
        for (let i = 0; i < nCols; i++) {
          const h = Math.abs(Math.sin(b.x * 7.31 + b.z * 19.17 + i * 5.3 + nx * 3 + nz * 13) * 24634.6345) % 1;
          if (h > 0.55) continue;
          const u = -halfW + off + (i + 0.5) * 4.6;
          const x = b.x + nx * (b.w / 2 + 0.035) + (nx !== 0 ? 0 : u), z = b.z + nz * (b.d / 2 + 0.035) + (nx !== 0 ? u : 0);
          q.setFromAxisAngle(up, Math.atan2(nx, nz));
          out.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, 3.2, z), q, new THREE.Vector3(3.7, 0.5, 1)), a: [Math.floor((h / 0.55) * SHOP_NAMES.length) % SHOP_NAMES.length] });
        }
      }
    }
    chunked(this.scene, this.chunks, out, new THREE.PlaneGeometry(1, 1), this.shopSignMat, { far: 260, shadow: false, receive: true, attr: { name: 'aCell', size: 1 } });
  }

  private buildSpill() {
    const out: Inst[] = [];
    const tmp: ReturnType<typeof this.map.colliders.query> = [];
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const warm = [new THREE.Color(0xffc483), new THREE.Color(0xffd9a8), new THREE.Color(0xffb36b)], cool = new THREE.Color(0x9fb4d4);
    for (const b of this.map.buildings) {
      if (b.y0 !== 0 || !(b.style === 1 || b.style === 3) || b.h < 4) continue;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const halfW = nx !== 0 ? b.d / 2 : b.w / 2;
        const nCols = Math.max(Math.floor((2 * halfW - 1.2) / 4.6), 0);
        const off = (2 * halfW - nCols * 4.6) / 2;
        for (let i = 0; i < nCols; i++) {
          const u = -halfW + off + (i + 0.5) * 4.6;
          const fx = b.x + nx * (b.w / 2) + (nx !== 0 ? 0 : u), fz = b.z + nz * (b.d / 2) + (nx !== 0 ? u : 0);
          const x = fx + nx * 1.85, z = fz + nz * 1.85;
          const y = groundAt(x, z);
          if (Math.abs(y - groundAt(fx + nx * 0.4, fz + nz * 0.4)) > 0.3) continue;
          tmp.length = 0;
          if (this.map.colliders.query(x - 0.6, z - 0.6, x + 0.6, z + 0.6, tmp).some((c) => c.y0 < y + 2 && c.y1 > y + 0.3)) continue;
          q.setFromAxisAngle(up, Math.atan2(nx, nz));
          const h = Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233 + i * 3.7 + nx * 5 + nz * 11) * 43758.5453) % 1;
          out.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.17, z), q, new THREE.Vector3(4.4, 1, 3.7)), c: h < 0.15 ? cool : warm[Math.floor(h * 30) % 3] });
        }
      }
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const sm = chunked(this.scene, this.chunks, out, geo, this.spillMat, { far: 240, shadow: false, receive: false });
    sm.forEach((m) => (m.renderOrder = 2));
  }

  private buildBuildingDetail() {
    const trim: Inst[] = [], balc: Inst[] = [], rail: Inst[] = [], balus: Inst[] = [], plant: Inst[] = [], awn: Inst[] = [], signs: Inst[] = [];
    const tanks: Inst[] = [], acs: Inst[] = [], vents: Inst[] = [], masts: Inst[] = [];
    const roofThing = (list: Inst[], x: number, y: number, z: number, yaw: number, s = 1) =>
      list.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s)) });
    const rng = new Rng(4242);
    const q0 = new THREE.Quaternion();
    const put = (list: Inst[], x: number, y: number, z: number, sx: number, sy: number, sz: number, c: THREE.Color, q = q0) =>
      list.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)), c });
    const awnCols = [0x1f8a8a, 0xd8574a, 0x2b5fa8, 0xf2c14e, 0x3f8f5a, 0xe8e2d0, 0xc0477a];
    const white = new THREE.Color(0xf3f0ea), grey = new THREE.Color(0x9a9a96), dark = new THREE.Color(0x5a5c5e);
    const caps: Inst[] = [], wedges: Inst[] = [], crownGlow: Inst[] = [];
    const warmGlow = new THREE.Color(0xfff0d8), screenCol = new THREE.Color(0x56626e);
    for (const l of this.ledges) trim.push(l);
    for (const b of this.map.buildings) {
      if (this.landmarks.has(b)) continue;
      const top = b.y0 + b.h;
      const base = new THREE.Color(b.color);
      const light = base.clone().lerp(white, 0.75);
      // office tower tops vary the skyline: a tall screen wall lit along its top edge, a glass hip
      // cap or a slanted glass wedge (the last two only where nothing stands on the roof)
      let crown = -1;
      if (b.style === 0 && top > 30 && !b.roof && !this.helipads.has(b)) {
        // a cap may go over the roof's plant sheds when it stands taller than them; never over a tier
        const on = this.map.buildings.filter((o) => o !== b && Math.abs(o.y0 - top) < 0.5 && Math.abs(o.x - b.x) < (b.w + o.w) / 2 && Math.abs(o.z - b.z) < (b.d + o.d) / 2);
        const under = (hMax: number) => on.every((o) => o.style === 4 && o.h < hMax && Math.abs(o.x - b.x) + o.w / 2 <= b.w * 0.32 && Math.abs(o.z - b.z) + o.d / 2 <= b.d * 0.32);
        const m = Math.min(b.w, b.d);
        const k = (b.seed * 7.31) % 1;
        crown = k < 0.28 ? 0 : k < 0.6 && under(m * 0.5 * 0.4 - 0.05) ? 1 : k < 0.88 && under(m * 0.45 * 0.4 - 0.05) ? 2 : -1;
      }
      if (crown === 1 || crown === 2) {
        put(trim, b.x, top - 0.25, b.z, b.w + 0.5, 0.42, b.d + 0.5, light);
        const h = Math.min(b.w, b.d) * (crown === 1 ? 0.5 : 0.45);
        if (crown === 1) put(caps, b.x, top, b.z, b.w - 0.4, h, b.d - 0.4, light);
        else {
          const turn = Math.floor(((b.seed * 13.7) % 1) * 4);
          const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (turn * Math.PI) / 2);
          put(wedges, b.x, top, b.z, turn % 2 ? b.d - 0.4 : b.w - 0.4, h, turn % 2 ? b.w - 0.4 : b.d - 0.4, light, qy);
        }
        // a lit band where the glass meets the roof
        put(crownGlow, b.x, top + 0.04, b.z, b.w - 0.2, 0.1, b.d - 0.2, warmGlow);
        continue;
      }
      // the swamp shacks: up on stilts, a porch on the road side (west) with its own lean-to roof, steps
      // down to the grass, a door and two shuttered windows, a stovepipe (they were plain boxes on the grass)
      if (b.style === 4 && b.roof && b.y0 > 0.5 && b.h < 5) {
        const wood = new THREE.Color(0x5a4a3a), deck = new THREE.Color(0x7a6650), dark = new THREE.Color(0x2e261e);
        const x0 = b.x - b.w / 2, y0 = b.y0, hd = b.d / 2;
        for (const px of [x0 + 0.2, b.x, b.x + b.w / 2 - 0.2]) for (const pz of [-hd + 0.2, 0, hd - 0.2]) put(trim, px, y0 / 2, b.z + pz, 0.2, y0, 0.2, wood);
        const pd = 2.2;
        put(trim, x0 - pd / 2, y0 - 0.06, b.z, pd, 0.12, b.d * 0.8, deck);
        for (const pz of [-1, 1]) {
          put(trim, x0 - pd + 0.12, y0 / 2, b.z + pz * (b.d * 0.4 - 0.12), 0.18, y0, 0.18, wood);
          put(trim, x0 - pd + 0.12, y0 + 1.2, b.z + pz * (b.d * 0.4 - 0.12), 0.14, 2.4, 0.14, wood);
        }
        put(trim, x0 - pd / 2 + 0.1, y0 + 2.45, b.z, pd + 0.4, 0.1, b.d * 0.86, new THREE.Color(b.roofColor));
        // a rail along the porch's front, open in the middle for the steps
        for (const pz of [-1, 1]) put(trim, x0 - pd + 0.12, y0 + 0.9, b.z + pz * b.d * 0.24, 0.06, 0.06, b.d * 0.32, wood);
        for (let k = 1; k <= 3; k++) put(trim, x0 - pd - 0.3 * k + 0.15, y0 - (y0 / 4) * k, b.z, 0.3, 0.08, 1.2, deck);
        // door and windows on the west wall
        put(trim, x0 - 0.03, y0 + 1.0, b.z, 0.06, 2.0, 0.92, dark);
        for (const wz of [-1, 1]) {
          put(trim, x0 - 0.04, y0 + 1.55, b.z + wz * 2.1, 0.06, 0.95, 1.0, new THREE.Color(0xd8d0c0));
          put(trim, x0 - 0.06, y0 + 1.55, b.z + wz * 2.1, 0.06, 0.8, 0.85, new THREE.Color(0x1c2226));
          for (const sz of [-1, 1]) put(trim, x0 - 0.05, y0 + 1.55, b.z + wz * 2.1 + sz * 0.72, 0.05, 0.95, 0.4, new THREE.Color(0x4f6b57));
        }
        put(plant, b.x + b.w * 0.25, b.y0 + b.h + 1.3, b.z + hd * 0.4, 0.18, 1.6, 0.18, new THREE.Color(0x3a3a3a));
      }
      if (!b.roof && b.style !== 2) {
        // cornice slab and a parapet round the roof
        // (a slimmer band than it was - 0.42 m deep standing 0.25 m proud - and the parapet over it in the
        // building's own colour under a thin coping: a white parapet on every roof read as a lid)
        put(trim, b.x, top - 0.2, b.z, b.w + 0.26, 0.28, b.d + 0.26, light);
        const t = 0.25, ph = crown === 0 ? 5.5 : b.style === 0 ? 1.4 : 1.0;
        const pc = crown === 0 ? screenCol : base.clone().lerp(white, 0.1);
        if (crown !== 0) {
          const cy = top + ph + 0.035, ct = t + 0.08;
          put(trim, b.x, cy, b.z - b.d / 2 + t / 2, b.w + 0.08, 0.07, ct, light);
          put(trim, b.x, cy, b.z + b.d / 2 - t / 2, b.w + 0.08, 0.07, ct, light);
          put(trim, b.x - b.w / 2 + t / 2, cy, b.z, ct, 0.07, b.d - 2 * t, light);
          put(trim, b.x + b.w / 2 - t / 2, cy, b.z, ct, 0.07, b.d - 2 * t, light);
        }
        if (crown === 0) {
          // the screen's top edge lit at night (a thin frame just proud of the wall)
          const y = top + ph + 0.06;
          put(crownGlow, b.x, y, b.z - b.d / 2 + 0.05, b.w + 0.1, 0.12, 0.14, warmGlow);
          put(crownGlow, b.x, y, b.z + b.d / 2 - 0.05, b.w + 0.1, 0.12, 0.14, warmGlow);
          put(crownGlow, b.x - b.w / 2 + 0.05, y, b.z, 0.14, 0.12, b.d, warmGlow);
          put(crownGlow, b.x + b.w / 2 - 0.05, y, b.z, 0.14, 0.12, b.d, warmGlow);
        }
        // the flats' and hotels' downpipes: square pipes on two opposite corners, from a hopper head under
        // the cornice to a shoe kicked out at the pavement, held by a bracket every 2.4 m, painted a shade
        // darker than the wall (the blocks were bare boxes with nothing to take the roof's water away)
        if ((b.style === 1 || b.style === 3) && b.h < 45 && b.w > 6 && b.d > 6) {
          const pcol = base.clone().multiplyScalar(0.8);
          for (const sd of [-1, 1]) {
            const px = b.x + sd * (b.w / 2 - 0.35), fz = b.z + sd * (b.d / 2 + 0.07);
            const y0 = b.y0 + 0.12, y1 = top - 0.5;
            put(trim, px, (y0 + y1) / 2, fz, 0.1, y1 - y0, 0.1, pcol);
            put(trim, px, y1 + 0.12, b.z + sd * (b.d / 2 + 0.11), 0.24, 0.26, 0.2, pcol);
            put(trim, px, y0 + 0.04, b.z + sd * (b.d / 2 + 0.14), 0.12, 0.08, 0.2, pcol);
            for (let y = y0 + 1.6; y < y1 - 0.4; y += 2.4) put(trim, px, y, b.z + sd * (b.d / 2 + 0.04), 0.15, 0.05, 0.08, pcol);
          }
        }
        put(trim, b.x, top + ph / 2, b.z - b.d / 2 + t / 2, b.w, ph, t, pc);
        put(trim, b.x, top + ph / 2, b.z + b.d / 2 - t / 2, b.w, ph, t, pc);
        put(trim, b.x - b.w / 2 + t / 2, top + ph / 2, b.z, t, ph, b.d - 2 * t, pc);
        put(trim, b.x + b.w / 2 - t / 2, top + ph / 2, b.z, t, ph, b.d - 2 * t, pc);
        // rooftop plant
        if (this.helipads.has(b)) {
          // the pad keeps the roof clear
        } else if (b.style === 0 && b.h > 25) {
          put(plant, b.x + (rng.next() - 0.5) * b.w * 0.2, top + 1.8, b.z + (rng.next() - 0.5) * b.d * 0.2, b.w * 0.42, 3.6, b.d * 0.42, grey);
          if (rng.chance(0.5)) put(plant, b.x, top + 3.6 + 3, b.z, 0.25, 6, 0.25, dark);
          // a bank of condensers round the plant room, and often a mast
          const rx = b.w / 2 - 2.2, rz = b.d / 2 - 2.2;
          for (let i = 0; i < 4; i++) {
            const side = i % 2 ? 1 : -1;
            if (rng.chance(0.5)) roofThing(acs, b.x + side * rx * 0.8, top, b.z + (rng.next() - 0.5) * rz, rng.int(0, 3) * Math.PI / 2);
            else roofThing(acs, b.x + (rng.next() - 0.5) * rx, top, b.z + side * rz * 0.8, rng.int(0, 3) * Math.PI / 2);
          }
          if (rng.chance(0.65)) roofThing(masts, b.x + rx * 0.7 * (rng.chance(0.5) ? 1 : -1), top, b.z + rz * 0.7 * (rng.chance(0.5) ? 1 : -1), 0, 0.8 + rng.next() * 0.7);
        } else if (b.w > 6 && b.d > 6) {
          const n = 1 + Math.floor(rng.next() * 3);
          for (let i = 0; i < n; i++)
            put(plant, b.x + (rng.next() - 0.5) * (b.w - 4), top + 0.55, b.z + (rng.next() - 0.5) * (b.d - 4), 1.4 + rng.next(), 1.1, 1.2 + rng.next(), rng.chance(0.5) ? grey : white);
          // condensers, vent stacks and, on the taller ones, a water tank on legs
          const nAc = Math.min(6, 1 + Math.floor((b.w * b.d) / 90));
          for (let i = 0; i < nAc; i++) roofThing(acs, b.x + (rng.next() - 0.5) * (b.w - 3), top, b.z + (rng.next() - 0.5) * (b.d - 3), rng.int(0, 3) * Math.PI / 2);
          const nV = rng.int(1, 3);
          for (let i = 0; i < nV; i++) roofThing(vents, b.x + (rng.next() - 0.5) * (b.w - 2), top, b.z + (rng.next() - 0.5) * (b.d - 2), 0);
          if (b.h > 12 && rng.chance(0.4)) roofThing(tanks, b.x + (rng.next() - 0.5) * (b.w - 5), top, b.z + (rng.next() - 0.5) * (b.d - 5), rng.next() * 6.28, 0.85 + rng.next() * 0.35);
        }
      }
      // the long faces get the balconies and awnings
      const alongZ = b.d >= b.w;
      const len = alongZ ? b.d : b.w;
      if ((b.style === 1 || b.style === 3) && b.h > 9 && b.y0 === 0 && len > 8) {
        const y0 = b.style === 1 ? 1.2 : 0.8, cy = b.style === 1 ? 3.3 : 3.2;
        const bl = len * (b.style === 1 ? 0.62 : 0.78);
        for (const sgn of [-1, 1]) {
          for (let k = 1; y0 + k * cy < b.h - 2.2; k++) {
            if (b.style === 3 && k === 1) continue; // shops below
            const y = y0 + k * cy - 0.12;
            const off = (alongZ ? b.w : b.d) / 2;
            // a railing you see through: a painted handrail on slim balusters (it was a solid white
            // 95 cm slab, so every balcony read as a plain shelf)
            const rq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongZ ? Math.PI / 2 : 0);
            if (alongZ) {
              put(balc, b.x + sgn * (off + 0.65), y, b.z, 1.3, 0.18, bl, light);
              put(rail, b.x + sgn * (off + 1.26), y + 1.0, b.z, 0.08, 0.06, bl, white);
              for (const e of [-1, 1]) put(rail, b.x + sgn * (off + 1.26), y + 0.55, b.z + e * (bl / 2 - 0.04), 0.06, 0.9, 0.06, white);
              put(balus, b.x + sgn * (off + 1.26), y + 0.54, b.z, bl, 0.92, 1, white, rq);
            } else {
              put(balc, b.x, y, b.z + sgn * (off + 0.65), bl, 0.18, 1.3, light);
              put(rail, b.x, y + 1.0, b.z + sgn * (off + 1.26), bl, 0.06, 0.08, white);
              for (const e of [-1, 1]) put(rail, b.x + e * (bl / 2 - 0.04), y + 0.55, b.z + sgn * (off + 1.26), 0.06, 0.9, 0.06, white);
              put(balus, b.x, y + 0.54, b.z + sgn * (off + 1.26), bl, 0.92, 1, white, rq);
            }
          }
        }
      }
      // deco: eyebrow sunshades over each window row, and a fin up the middle rising past the roof
      if (b.style === 1 && b.y0 === 0 && b.h > 8 && len > 8) {
        const off = (alongZ ? b.w : b.d) / 2;
        const accent = base.clone().offsetHSL(0.02, 0.15, -0.12);
        for (const sgn of [-1, 1]) {
          for (let k = 1; 1.2 + (k + 1) * 3.3 < b.h - 0.8; k++) {
            const y = 1.2 + k * 3.3 + 3.3 * 0.5 + 3.3 * 0.28 + 0.12;
            if (alongZ) put(trim, b.x + sgn * (off + 0.28), y, b.z, 0.56, 0.09, len * 0.96, light);
            else put(trim, b.x, y, b.z + sgn * (off + 0.28), len * 0.96, 0.09, 0.56, light);
          }
          if (len > 14 && rng.chance(0.7)) {
            const fh = b.h + 2.5 + rng.next() * 3;
            if (alongZ) put(trim, b.x + sgn * (off + 0.3), fh / 2, b.z, 0.6, fh, 1.3, accent);
            else put(trim, b.x, fh / 2, b.z + sgn * (off + 0.3), 1.3, fh, 0.6, accent);
            // the hotel's name in neon down the fin
            const sh = Math.min(9, b.h * 0.55), sy = b.h - sh / 2 - 0.6;
            const yaw = alongZ ? (sgn > 0 ? Math.PI / 2 : -Math.PI / 2) : sgn > 0 ? 0 : Math.PI;
            const pos = alongZ ? new THREE.Vector3(b.x + sgn * (off + 0.62), sy, b.z) : new THREE.Vector3(b.x, sy, b.z + sgn * (off + 0.62));
            signs.push({ m: new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1.15, sh, 1)), a: [Math.floor(rng.next() * NEON_NAMES.length)] });
          }
        }
      }
      // apartments: window air conditioners here and there
      if (b.style === 3 && b.y0 === 0 && b.h > 7) {
        const cell = 3.6, cy = 3.2, y0 = 0.8;
        for (const [axisZ, sgn] of [[true, 1], [true, -1], [false, 1], [false, -1]] as [boolean, number][]) {
          const half = (axisZ ? b.d : b.w) / 2, off = (axisZ ? b.w : b.d) / 2;
          const nCols = Math.max(0, Math.floor((2 * half - 1.2) / cell));
          const o = (2 * half - nCols * cell) / 2;
          for (let k = 1; y0 + (k + 1) * cy < b.h - 0.9; k++) {
            for (let i = 0; i < nCols; i++) {
              if (!rng.chance(0.18)) continue;
              const u = -half + o + (i + 0.5) * cell;
              const y = y0 + (k + 0.5) * cy - cy * 0.25 - 0.2;
              if (axisZ) put(plant, b.x + sgn * (off + 0.25), y, b.z + u, 0.5, 0.42, 0.68, white);
              else put(plant, b.x + u, y, b.z + sgn * (off + 0.25), 0.68, 0.42, 0.5, white);
            }
          }
        }
      }
      // shop awnings over the street floor
      if ((b.style === 3 || b.style === 1) && b.y0 === 0 && len > 6) {
        const c = new THREE.Color(rng.pick(awnCols));
        const depth = 1.5 + rng.next() * 0.5;
        for (const sgn of [-1, 1]) {
          // fixed to the wall at the top, sloping out over the pavement (local +z points away from the wall)
          const off = (alongZ ? b.w : b.d) / 2 + 0.02;
          const face = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongZ ? sgn * Math.PI / 2 : sgn > 0 ? 0 : Math.PI);
          if (alongZ) put(awn, b.x + sgn * off, 4.05, b.z, len * 0.9, 1, depth, c, face);
          else put(awn, b.x, 4.05, b.z + sgn * off, len * 0.9, 1, depth, c, face);
        }
      }
    }
    const box1 = new THREE.BoxGeometry(1, 1, 1);
    const stucco = addLampLight(D(new THREE.MeshStandardMaterial({ roughness: 0.85 }), 'white_stucco_02', { scale: 3, albedo: 0.5, normal: 0.7 }));
    chunked(this.scene, this.chunks, trim, box1, stucco, { far: 1400, shadow: true });
    chunked(this.scene, this.chunks, balc, box1, stucco, { far: 600, shadow: true });
    chunked(this.scene, this.chunks, rail, box1, stucco, { far: 450, shadow: true });
    chunked(this.scene, this.chunks, balus, new THREE.PlaneGeometry(1, 1), balusterMaterial(), { far: 320, shadow: false });
    const metal = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.5 });
    chunked(this.scene, this.chunks, plant, box1, metal, { far: 900, shadow: true });
    // tower crowns: glass caps and wedges, and the lit edges
    const glass = crownGlassMaterial();
    this.crownStats = [caps.length, wedges.length, crownGlow.length];
    chunked(this.scene, this.chunks, caps, hipCapGeometry(), glass, { far: 2200, shadow: true });
    chunked(this.scene, this.chunks, wedges, wedgeGeometry(), glass, { far: 2200, shadow: true });
    chunked(this.scene, this.chunks, crownGlow, box1, this.neonMat, { far: 2200, shadow: false, receive: false });
    const kit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 });
    // a city of rooftop AC units (1,500 in view from the suburbs): a plain box at range and for shadows
    const acBox = new THREE.BoxGeometry(1.4, 0.95, 1.0).translate(0, 0.48, 0);
    acBox.setAttribute('color', new THREE.Float32BufferAttribute(new Array(acBox.getAttribute('position').count * 3).fill(0.58), 3));
    chunked(this.scene, this.chunks, acs, roofKitGeometry('ac'), kit, { far: 700, shadow: true, lodGeo: acBox, lodDist: 60, shadowGeo: acBox });
    chunked(this.scene, this.chunks, vents, roofKitGeometry('vent'), kit, { far: 500, shadow: false });
    chunked(this.scene, this.chunks, tanks, roofKitGeometry('tank'), kit, { far: 1100, shadow: true });
    chunked(this.scene, this.chunks, masts, roofKitGeometry('mast'), kit, { far: 1400, shadow: false });
    chunked(this.scene, this.chunks, awn, awningGeometry(), awningMaterial(), { far: 420, shadow: true });
    chunked(this.scene, this.chunks, signs, new THREE.PlaneGeometry(1, 1), this.signMat, { far: 1500, shadow: false, receive: false, attr: { name: 'aCell', size: 1 } });
  }

  private pushRoof(b: BuildingSpec, out: Inst[]) {
    const alongX = b.w >= b.d;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongX ? 0 : Math.PI / 2);
    const sx = (alongX ? b.w : b.d) + 0.6, sz = (alongX ? b.d : b.w) + 1.0;
    m.compose(new THREE.Vector3(b.x, b.y0 + b.h, b.z), q, new THREE.Vector3(sx, Math.min(2.6, sz * 0.3), sz));
    // the gable ends are wall: the building's own colour rides along (linear, like instance colours)
    const wall = new THREE.Color(b.color);
    out.push({ m, c: new THREE.Color(b.roofColor), a: [wall.r, wall.g, wall.b] });
    // gutters under both eaves, and a downpipe from each, on opposite corners: off the end of the gutter,
    // a swan neck back to the wall and down it to the ground (a plain wall meeting a knife-edge roof was
    // most of what made the houses read as boxes)
    if (b.style !== 2) return;
    const roofH = Math.min(2.6, sz * 0.3), top = b.y0 + b.h;
    const gy = top - 0.075 * roofH * 0.55, gz = sz / 2 + 0.03, wz = (alongX ? b.d : b.w) / 2 + 0.05;
    const half = (alongX ? b.w : b.d) / 2;
    const col = new THREE.Color((b.seed * 7.31) % 1 < 0.72 ? 0xe9e6de : 0x4a3d31);
    const v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), qq = new THREE.Quaternion();
    const world = (x: number, y: number, z: number) => v.set(x, y, z).applyQuaternion(q).add(new THREE.Vector3(b.x, 0, b.z)).clone();
    for (const sd of [1, -1]) {
      this.gutters.push({ m: new THREE.Matrix4().compose(world(0, gy, sd * gz), q, new THREE.Vector3(sx, 1, 1)), c: col });
      // the downpipe at one end of this eave (the other eave's at the far end)
      const px = sd * (half - 0.12);
      const a = world(px, gy - 0.04, sd * gz), bb = world(px, gy - 0.42, sd * wz);
      const dir = bb.clone().sub(a);
      qq.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      this.pipes.push({ m: new THREE.Matrix4().compose(a.clone().add(bb).multiplyScalar(0.5), qq, new THREE.Vector3(1, dir.length(), 1)), c: col });
      const foot = world(px, b.y0, sd * wz);
      this.pipes.push({ m: new THREE.Matrix4().compose(foot.clone().setY((b.y0 + gy - 0.42) / 2), new THREE.Quaternion(), new THREE.Vector3(1, gy - 0.42 - b.y0, 1).max(one.clone().multiplyScalar(0.01))), c: col });
    }
  }
  private gutters: Inst[] = [];
  private pipes: Inst[] = [];

  private buildProps() {
    const groups = new Map<PropSpec['kind'], Inst[]>();
    const lampHeads: Inst[] = [], pools: Inst[] = [];
    const lampHeadPts = lampHeads_;
    lampHeadPts.length = 0;
    const lampPts: { x: number; z: number }[] = [];
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const p of this.map.props) {
      const y = groundAt(p.x, p.z);
      q.setFromAxisAngle(up, p.r);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), q, new THREE.Vector3(p.s, p.s, p.s));
      let list = groups.get(p.kind);
      if (!list) groups.set(p.kind, (list = []));
      list.push({ m, c: p.color !== undefined ? new THREE.Color(p.color) : undefined });
      if (p.kind === 'lamp') {
        const hx = p.x + Math.sin(p.r) * 1.6, hz = p.z + Math.cos(p.r) * 1.6;
        lampHeads.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(hx, y + 6.95, hz), q, new THREE.Vector3(0.34, 0.06, 0.6)) });
        lampHeadPts.push(new THREE.Vector3(hx, y + 6.9, hz));
        const px = p.x + Math.sin(p.r) * 2.6, pz = p.z + Math.cos(p.r) * 2.6;
        lampPts.push({ x: px, z: pz });
        const pq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        pools.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(px, groundAt(px, pz) + 0.16, pz), pq, new THREE.Vector3(16, 16, 1)) });
      }
    }
    const std = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });
    const palmMat = swayMaterial(std({ side: THREE.DoubleSide }), 8);
    const palmMatFar = swayMaterial(std({ side: THREE.DoubleSide }), 8);
    this.palmMats.push(palmMat, palmMatFar);
    const palms = groups.get('palm') ?? [];
    // near and far LOD share instance buffers
    const pk = palmKit();
    // what a palm stands in: on a plaza a low round stone planter with mulch in it, on a downtown
    // sidewalk a square cast-iron tree grate (they rose straight out of the paving)
    {
      const rings: Inst[] = [], grates: Inst[] = [];
      for (const p of this.map.props) {
        if (p.kind !== 'palm') continue;
        const y = groundAt(p.x, p.z);
        const onPlaza = this.map.flats.some((f) => f.kind === 'plaza' && Math.abs(p.x - f.x) < f.w / 2 && Math.abs(p.z - f.z) < f.d / 2);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.r), new THREE.Vector3(1, 1, 1));
        if (onPlaza) { rings.push({ m }); continue; }
        // a sidewalk palm: within the sidewalk of some road
        let best = 1e9;
        for (const e of this.map.edges) {
          const A = this.map.nodes[e.a], B = this.map.nodes[e.b];
          const dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.z - A.z) * dz) / l2));
          best = Math.min(best, Math.hypot(p.x - A.x - dx * t, p.z - A.z - dz * t));
        }
        const reg = regionAt(p.x, p.z);
        if (best > ROAD_HALF && best < ROAD_HALF + SIDEWALK + 0.3 && (reg === 'downtown' || reg === 'harbor' || reg === 'marina')) {
          grates.push({ m });
        }
      }
      const paint = (g: THREE.BufferGeometry, c: number) => {
        const col = new THREE.Color(c), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        if (g.getAttribute('uv')) g.deleteAttribute('uv');
        return g.index ? g.toNonIndexed() : g;
      };
      // the cast concrete ring: smooth all the way round (48 sides) with crisp edges between its faces
      // and rounded arrises on top - each band lathed on its own so the shading creases where the
      // profile turns. It used to be 22 flat facets, shaded flat, plainly a polygon up close
      const SEG = 48;
      const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 4) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const t = a0 + ((a1 - a0) * i) / n;
          return new THREE.Vector2(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
        });
      const band = (pts: THREE.Vector2[]) => paint(new THREE.LatheGeometry(pts, SEG), 0xd9d1c2);
      const R0 = 0.8, R1 = 0.97, TOP = 0.36, RR = 0.035;
      const lip = [
        band([new THREE.Vector2(R1, -0.02), new THREE.Vector2(R1 - 0.004, TOP - RR)]),
        band([...arc(R1 - RR, TOP - RR, RR, 0, Math.PI / 2), ...arc(R0 + RR, TOP - RR, RR, Math.PI / 2, Math.PI).slice(0)]),
        band([new THREE.Vector2(R0, TOP - RR), new THREE.Vector2(R0 + 0.004, 0.2)]),
      ];
      const soil = new THREE.CircleGeometry(R0 + 0.01, SEG).rotateX(-Math.PI / 2).translate(0, 0.27, 0);
      const ring = mergeGeometries([...lip, paint(soil, 0x3b2b1d)])!;
      if (rings.length) chunked(this.scene, this.chunks, rings, ring, addLampLight(std({ roughness: 0.85 })), { far: 260, shadow: true });
      if (grates.length) {
        const gm = new THREE.MeshStandardMaterial({ map: T.treeGrateTexture(), roughness: 0.62, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        chunked(this.scene, this.chunks, grates, new THREE.PlaneGeometry(1.4, 1.4).rotateX(-Math.PI / 2).translate(0, 0.008, 0), addLampLight(gm), { far: 200, shadow: false });
      }
    }
    // a signalled junction is lit from its corners: a pool over the middle of the crossing too. Without it
    // the lamps' pools all ended at the junction's edge and the crossing sat in a dark square, its edge
    // reading as a hard line down the road at night
    {
      const pq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      for (const n of this.map.nodes) {
        if (!n.light) continue;
        pools.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(n.x, groundAt(n.x, n.z) + 0.16, n.z), pq, new THREE.Vector3(22, 22, 1)) });
      }
    }
    // the marina's docks and piers lit at night by knee-high bollard lamps along their edges, alternating
    // sides every 11 m: each a dark post with a glowing head, a small pool on the boards, and a light on
    // the hulls moored beside it (the piers were pitch black, the boats black shapes on black water)
    const bollards: Inst[] = [], bollardHeads: Inst[] = [];
    {
      const pq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      const id = new THREE.Quaternion();
      for (const d of this.map.docks) {
        const alongX = d.x1 - d.x0 > d.z1 - d.z0;
        const len = alongX ? d.x1 - d.x0 : d.z1 - d.z0;
        const n = Math.max(1, Math.floor(len / 11));
        for (let i = 0; i <= n; i++) {
          const t = 3 + ((len - 6) * i) / n;
          const side = i % 2 ? 1 : -1;
          const x = alongX ? d.x0 + t : side < 0 ? d.x0 + 0.3 : d.x1 - 0.3;
          const z = alongX ? (side < 0 ? d.z0 + 0.3 : d.z1 - 0.3) : d.z0 + t;
          const y = d.y + 0.08;
          bollards.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.42, z), id, new THREE.Vector3(1, 1, 1)) });
          bollardHeads.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.92, z), id, new THREE.Vector3(1, 1, 1)) });
          lampHeadPts.push(new THREE.Vector3(x, y + 0.92, z));
          lampPts.push({ x, z });
          pools.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.03, z), pq, new THREE.Vector3(6.5, 6.5, 1)) });
        }
      }
    }
    bakeLampField(lampPts);
    const tm = addLampLight(swayMaterial(pk.trunkMat, 8)), fm = addLampLight(swayMaterial(pk.frondMat, 8)), dm = addLampLight(swayMaterial(pk.dryMat, 8));
    this.palmMats.push(tm, fm, dm);
    chunked(this.scene, this.chunks, palms, pk.trunk, tm, { far: 520, shadow: true, lodGeo: pk.trunkLo, lodDist: 140, shadowGeo: pk.trunkLo });
    chunked(this.scene, this.chunks, palms, pk.crown, [fm, dm] as unknown as THREE.Material, { far: 520, shadow: true, lodGeo: pk.crownLo, lodDist: 140, shadowGeo: pk.crownLo });
    void palmMat;
    // broadleaf trees and swamp cypress: branching trunks under canopies of leaf cards
    const leafTex = leafTexture();
    const leafMat = () => addLampLight(swayMaterial(std({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }), 6));
    const tLeaf = leafMat(), cLeaf = leafMat();
    this.palmMats.push(tLeaf, cLeaf);
    const trees = groups.get('tree') ?? [], cyp = groups.get('cypress') ?? [];
    chunked(this.scene, this.chunks, trees, trunkGeometry(2.6, 0.22, 4, 5, 4.2, 2.4), addLampLight(std({ roughness: 0.95 })), { far: 420, shadow: true, shadowGeo: trunkGeometry(2.6, 0.22, 0, 5, 4.2, 2.4) });
    const treeLo = crownGeometry({ cy: 4.5, rx: 2.6, ry: 1.8, cards: 18, size: 2.6, seed: 9, tint: 0xd8ecc0, filler: true });
    chunked(this.scene, this.chunks, trees, crownGeometry({ cy: 4.5, rx: 2.7, ry: 1.9, cards: 70, size: 1.7, seed: 9, tint: 0xd8ecc0, filler: true }), tLeaf, { far: 420, shadow: true, lodGeo: treeLo, lodDist: 110, shadowGeo: treeLo });
    chunked(this.scene, this.chunks, cyp, mergeGeometries([trunkGeometry(5.5, 0.3, 5, 21, 7.2, 1.6, 0x6a5c4b), cypressBase(0.3, 21)])!, addLampLight(std({ roughness: 0.95 })), { far: 420, shadow: true, shadowGeo: trunkGeometry(5.5, 0.3, 0, 21, 7.2, 1.6, 0x6a5c4b) });
    const cypCrown = () => {
      const parts = [crownGeometry({ cy: 6.6, rx: 1.7, ry: 1.6, cards: 34, size: 1.4, seed: 31, tint: 0xc4d4a4, filler: true }), crownGeometry({ cy: 8.6, rx: 1.3, ry: 1.4, cards: 26, size: 1.3, seed: 57, tint: 0xc4d4a4, filler: true })];
      const side = ni(crownGeometry({ cy: 6.0, rx: 1.0, ry: 0.9, cards: 14, size: 1.2, seed: 83, tint: 0xc4d4a4, filler: false }));
      side.translate(1.3, 0, 0.4);
      parts.push(side);
      return mergeGeometries(parts)!;
    };
    chunked(this.scene, this.chunks, cyp, cypCrown(), cLeaf, { far: 420, shadow: true });
    // Spanish moss hanging in grey-green curtains from under the cypress crowns
    const mossMat = addLampLight(swayMaterial(std({ map: mossTexture(), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.95, vertexColors: false }), 6));
    this.palmMats.push(mossMat);
    chunked(this.scene, this.chunks, cyp, mossGeometry(), mossMat, { far: 260, shadow: false });
    void treeGeometry;
    void cypressGeometry;
    const cardMat = foliageMaterial();
    chunked(this.scene, this.chunks, groups.get('bush') ?? [], shrubGeometry(), cardMat ?? std(), { far: 250, shadow: false, lodGeo: cardMat ? foliageGeometry('shrub_lod')! : undefined, lodDist: 45 });
    // shrubs, hedges and flower beds round houses and parks; the grass field
    const pl = placePlants(this.map);
    chunked(this.scene, this.chunks, pl.shrubs, shrubGeometry(), cardMat ?? std({ roughness: 0.9 }), { far: 170, shadow: false, lodGeo: cardMat ? foliageGeometry('shrub_lod')! : bushGeometry(), lodDist: 45 });
    chunked(this.scene, this.chunks, pl.hedges, hedgeGeometry(), cardMat ?? std({ roughness: 0.9 }), { far: 150, shadow: false, lodGeo: cardMat ? foliageGeometry('hedge_lod')! : bushGeometry(), lodDist: 45 });
    chunked(this.scene, this.chunks, pl.mounds, moundGeometry(), cardMat ?? std({ roughness: 0.9 }), { far: 90, shadow: false, lodGeo: cardMat ? foliageGeometry('mound_lod')! : undefined, lodDist: 30 });
    chunked(this.scene, this.chunks, pl.blossoms, blossomGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.7 }), { far: 90, shadow: false });
    this.grass = new Grass(this.scene, this.map);
    chunked(this.scene, this.chunks, groups.get('lamp') ?? [], lampGeometry(), addLampLight(std({ roughness: 0.5, metalness: 0.5 })), { far: 380, shadow: true, shadowGeo: lampGeometry(false) });
    chunked(this.scene, this.chunks, lampHeads, new THREE.BoxGeometry(1, 1, 1), this.lampHeadMat, { far: 600, shadow: false, receive: false });
    if (bollards.length) {
      chunked(this.scene, this.chunks, bollards, new THREE.CylinderGeometry(0.09, 0.11, 0.84, 10), new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.55, metalness: 0.5 }), { far: 220, shadow: true });
      chunked(this.scene, this.chunks, bollardHeads, new THREE.CylinderGeometry(0.1, 0.1, 0.16, 12), this.lampHeadMat, { far: 400, shadow: false, receive: false });
    }
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    const pm = chunked(this.scene, this.chunks, pools, poolGeo, this.poolMat, { far: 260, shadow: false, receive: false });
    pm.forEach((m) => (m.renderOrder = 2));
    chunked(this.scene, this.chunks, pools, poolGeo, this.poolAddMat, { far: 260, shadow: false, receive: false }).forEach((m) => (m.renderOrder = 3));
    this.buildSpill();
    this.buildShopSigns();
    chunked(this.scene, this.chunks, groups.get('umbrella') ?? [], propGeometry('umbrella') ?? umbrellaGeometry(), std({ side: THREE.DoubleSide, roughness: 0.85 }), { far: 300, shadow: true, lodGeo: umbrellaGeometry(), lodDist: 70, shadowGeo: umbrellaGeometry() });
    chunked(this.scene, this.chunks, groups.get('lounger') ?? [], propGeometry('lounger') ?? loungerGeometry(), std({ roughness: 0.5 }), { far: 160, shadow: false, lodGeo: loungerGeometry(), lodDist: 50 });
    // the hut's windows (its near-black parts) are glass, glossy, mirroring the sky and the sea - they
    // were matte black panels with the grain showing
    const towerMat = std({ roughness: 0.6 });
    towerMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
if (max(vColor.r, max(vColor.g, vColor.b)) < 0.08) { roughnessFactor = 0.04; diffuseColor.rgb = vec3(0.012, 0.016, 0.02); }
#endif`,
      ).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
// the hut has windows all round: by day the sky shows through from the far side
if (max(vColor.r, max(vColor.g, vColor.b)) < 0.08) totalEmissiveRadiance += vec3(0.36, 0.42, 0.48) * (1.0 - uNight) * 0.32;
#endif`,
      ).replace('#include <common>', '#include <common>\nuniform float uNight;');
      sh.uniforms.uNight = cityUniforms.uNight;
    };
    towerMat.customProgramCacheKey = () => 'palmera-tower-glass-v2';
    chunked(this.scene, this.chunks, groups.get('tower') ?? [], propGeometry('lifeguard') ?? lifeguardGeometry(), towerMat, { far: 600, shadow: true, lodGeo: lifeguardGeometry(), lodDist: 110 });
  }

  /** manholes, drains, patches and oil on the roads (world/decals.ts; atlas from Blender) */
  private buildDecals() {
    const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'palmera/';
    const tex = new THREE.TextureLoader().load(base + 'decals.webp');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const lists = placeDecals(this.map);
    const look = {
      manhole: { c: 0xffffff, rough: 0.78, metal: 0, a: 1, k: 0.72 }, grate: { c: 0xffffff, rough: 0.8, metal: 0, a: 1, k: 0.8 },
      patch: { c: 0x9a9a9a, rough: 0.9, metal: 0, a: 0.8 }, oil: { c: 0xffffff, rough: 0.4, metal: 0, a: 0.8 },
    } as Record<DecalKind, { c: number; rough: number; metal: number; a: number; k?: number }>;
    for (const k of Object.keys(lists) as DecalKind[]) {
      const m = new THREE.MeshStandardMaterial({ map: tex, color: look[k].c, roughness: look[k].rough, metalness: look[k].metal, opacity: look[k].a, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      if (look[k].k) m.color.multiplyScalar(look[k].k!);
      const meshes = chunked(this.scene, this.chunks, lists[k], decalGeometry(k), m, { far: k === 'oil' || k === 'patch' ? 140 : 110, shadow: false });
      meshes.forEach((x) => (x.renderOrder = 1));
    }
  }

  private buildFurniture() {
    const items = placeFurniture(this.map);
    const by = new Map<FurnitureKind, Inst[]>();
    for (const it of items) {
      let l = by.get(it.kind);
      if (!l) by.set(it.kind, (l = []));
      l.push({ m: it.m });
    }
    const mat = addLampLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }));
    const glassy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 });
    // solid street furniture: you bump into planters, bins, hydrants and news boxes (and can vault them)
    const SOLID: Partial<Record<FurnitureKind, [number, number]>> = { planter: [0.5, 1.0], bin: [0.3, 0.95], hydrant: [0.2, 0.75], news: [0.3, 1.15] };
    const pv = new THREE.Vector3();
    for (const it of items) {
      const sz = SOLID[it.kind];
      if (!sz) continue;
      pv.setFromMatrixPosition(it.m);
      const r = sz[0];
      this.map.colliders.add(pv.x - r, pv.z - r, pv.x + r, pv.z + r, pv.y - 0.2, pv.y + sz[1], true);
    }
    // contact shade: a soft dark patch on the paving under each piece, the size of its own footprint -
    // benches, bins and hydrants stood on the pavement as if pasted on (the sun's shadow falls off to
    // one side; under the thing itself, where no light reaches, nothing darkened)
    {
      const ao: Inst[] = [];
      const off = new THREE.Matrix4().makeTranslation(0, 0.018, 0), sc = new THREE.Matrix4();
      for (const [kind, list] of by) {
        const g = furnitureGeometry(kind);
        g.computeBoundingBox();
        const bb = g.boundingBox!;
        const sx = (bb.max.x - bb.min.x) * 1.25 + 0.3, sz = (bb.max.z - bb.min.z) * 1.25 + 0.3;
        if (!Number.isFinite(sx) || sx > 6 || sz > 6) continue;
        const cx = (bb.max.x + bb.min.x) / 2, cz = (bb.max.z + bb.min.z) / 2;
        for (const it of list) ao.push({ m: it.m.clone().multiply(off).multiply(sc.makeTranslation(cx, 0, cz)).multiply(new THREE.Matrix4().makeScale(sx, 1, sz)) });
      }
      chunked(this.scene, this.chunks, ao, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), contactShadeMaterial(), { far: 160, shadow: false, receive: false });
    }
    for (const [kind, list] of by) {
      chunked(this.scene, this.chunks, list, furnitureGeometry(kind), kind === 'shelter' ? glassy : mat, { far: kind === 'shelter' || kind === 'sign' ? 380 : 220, shadow: true, shadowGeo: propGeometry(kind) ? furnitureGeometry(kind, false) : undefined });
    }
    // the planters' greenery: a leaf-card shrub seated in the soil and a cluster of blossoms on top
    // (the modelled pot is just the pot)
    const cardMat = foliageMaterial();
    const pots = by.get('planter');
    if (pots && cardMat && propGeometry('planter')) {
      const shrubs: Inst[] = [], flowers: Inst[] = [];
      const cols = [0xff5f8f, 0xffd23f, 0xffffff, 0xff7b3a, 0xc77dff, 0xe2496b];
      let s = 77;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      for (const it of pots) {
        q.setFromAxisAngle(up, r() * Math.PI * 2);
        const k = 0.55 + r() * 0.12;
        shrubs.push({ m: it.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, 0.45, 0), q, new THREE.Vector3(k, k * 0.85, k))) });
        if (r() < 0.75) flowers.push({ m: it.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, 0.45 + k * 0.62, 0), q, new THREE.Vector3(0.95, 0.9, 0.95))), c: new THREE.Color(cols[Math.floor(r() * cols.length)]) });
      }
      chunked(this.scene, this.chunks, shrubs, shrubGeometry(), cardMat, { far: 220, shadow: false, lodGeo: foliageGeometry('shrub_lod')!, lodDist: 45 });
      chunked(this.scene, this.chunks, flowers, blossomGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.7 }), { far: 90, shadow: false });
    }
  }

  private buildBridge() {
    const deck = new MB();
    const sides = new MB();
    const x0 = 388 + ROAD_HALF, x1 = 600 - ROAD_HALF;
    const N = 60;
    const z0 = BRIDGE.z - ROAD_HALF, z1 = BRIDGE.z + ROAD_HALF;
    const zw0 = BRIDGE.z - BRIDGE.half, zw1 = BRIDGE.z + BRIDGE.half;
    for (let i = 0; i < N; i++) {
      const xa = x0 + ((x1 - x0) * i) / N, xb = x0 + ((x1 - x0) * (i + 1)) / N;
      const ya = groundAt(xa, BRIDGE.z) + 0.02, yb = groundAt(xb, BRIDGE.z) + 0.02;
      const va = (xa - x0) / 24, vb = (xb - x0) / 24;
      // road surface, u across (0 = north edge)
      deck.quad([xa, ya, z1], [xb, yb, z1], [xb, yb, z0], [xa, ya, z0], [1, va], [1, vb], [0, vb], [0, va]);
      if (xb > BRIDGE.x0 && xa < BRIDGE.x1) {
        const da = Math.max(ya - 1.3, WATER_Y), db = Math.max(yb - 1.3, WATER_Y);
        // walkway strips
        sides.quad([xa, ya + 0.1, zw1], [xb, yb + 0.1, zw1], [xb, yb + 0.1, z1], [xa, ya + 0.1, z1], [0, 0], [1, 0], [1, 1], [0, 1]);
        sides.quad([xa, ya + 0.1, z0], [xb, yb + 0.1, z0], [xb, yb + 0.1, zw0], [xa, ya + 0.1, zw0], [0, 0], [1, 0], [1, 1], [0, 1]);
        // outer faces and underside
        sides.quad([xa, da, zw1], [xb, db, zw1], [xb, yb + 0.1, zw1], [xa, ya + 0.1, zw1], [0, 0], [1, 0], [1, 1], [0, 1]);
        sides.quad([xb, db, zw0], [xa, da, zw0], [xa, ya + 0.1, zw0], [xb, yb + 0.1, zw0], [0, 0], [1, 0], [1, 1], [0, 1]);
        sides.quad([xa, da, zw0], [xb, db, zw0], [xb, db, zw1], [xa, da, zw1], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
    this.add(deck.geo(), D(new THREE.MeshStandardMaterial({ map: T.roadTexture(), roughness: 0.9  }), 'asphalt_02', { scale: 6, albedo: 0.7, normal: 0.9, rough: [0.55, 0.95] }));
    const sideMat = new THREE.MeshStandardMaterial({ map: T.concreteTexture(), color: 0xf3efe8, roughness: 0.8, side: THREE.DoubleSide });
    this.add(sides.geo(), sideMat, true);
    // railings, pillars, pylons
    const parts: THREE.BufferGeometry[] = [];
    for (let x = BRIDGE.x0; x < BRIDGE.x1; x += 2) {
      const y = bridgeDeckY(x + 1);
      const slope = Math.atan2(bridgeDeckY(x + 2) - bridgeDeckY(x), 2);
      for (const s of [-1, 1]) {
        const rail = new THREE.BoxGeometry(2.05, 0.12, 0.12);
        rail.rotateZ(slope);
        rail.translate(x + 1, y + 1.15, BRIDGE.z + s * (BRIDGE.half - 0.2));
        parts.push(prep(rail, 0xffffff));
        parts.push(box(0.1, 1.05, 0.1, x, y + 0.6, BRIDGE.z + s * (BRIDGE.half - 0.2), 0xffffff));
      }
    }
    for (let x = BRIDGE.x0 + 20; x < BRIDGE.x1 - 10; x += 30) {
      const y = bridgeDeckY(x);
      for (const s of [-1, 1]) parts.push(cyl(1.0, 1.2, y + 5.5, 8, x, (y - 6) / 2 - 0.4, BRIDGE.z + s * 4, 0xe7e1d6));
    }
    const px = (BRIDGE.x0 + BRIDGE.x1) / 2, pyTop = bridgeDeckY(px) + 34;
    for (const s of [-1, 1]) {
      const pz = BRIDGE.z + s * (BRIDGE.half + 1.2);
      parts.push(box(1.8, pyTop + 6, 1.8, px, (pyTop - 6) / 2, pz, 0xf7f5f0));
      parts.push(box(2.4, 1.2, 2.4, px, pyTop, pz, 0x29c7c0));
    }
    parts.push(box(1.4, 1.2, BRIDGE.half * 2 + 4, px, pyTop - 4, BRIDGE.z, 0xf7f5f0));
    this.add(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), true);
    // stay cables
    const lines: number[] = [];
    for (const s of [-1, 1]) {
      const pz = BRIDGE.z + s * (BRIDGE.half + 1.2);
      for (let k = 1; k <= 7; k++) {
        for (const dir of [-1, 1]) {
          const cx = px + dir * k * 10;
          lines.push(px, pyTop - 1 - k * 1.5, pz, cx, bridgeDeckY(cx) + 1.2, BRIDGE.z + s * (BRIDGE.half - 0.2));
        }
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const cables = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xf0f0f0 }));
    this.scene.add(cables);
    // aircraft beacons on the pylons
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), this.beaconMat);
      b.position.set(px, pyTop + 1, BRIDGE.z + s * (BRIDGE.half + 1.2));
      this.scene.add(b);
    }
  }

  private buildDocks() {
    // two meshes: decks you walk along z (the boardwalk) and along x (the piers), so the boards can
    // run across each; the piles under them go with the first
    const byAxis: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
    for (const d of this.map.docks) {
      const long = d.x1 - d.x0 > d.z1 - d.z0;
      byAxis[long ? 1 : 0].push(box(d.x1 - d.x0, 0.35, d.z1 - d.z0, (d.x0 + d.x1) / 2, d.y - 0.175, (d.z0 + d.z1) / 2, 0xa98b67));
      const len = long ? d.x1 - d.x0 : d.z1 - d.z0;
      for (let t = 2; t < len; t += 6) {
        for (const s of [0, 1]) {
          const x = long ? d.x0 + t : s ? d.x1 - 0.2 : d.x0 + 0.2;
          const z = long ? (s ? d.z1 - 0.2 : d.z0 + 0.2) : d.z0 + t;
          byAxis[0].push(cyl(0.16, 0.16, 3.6, 5, x, -1.3, z, 0x6f5a43));
        }
      }
    }
    byAxis.forEach((parts, axis) => {
      if (parts.length) this.add(merge(parts), plankMaterial(axis === 0 ? 'z' : 'x'), true);
    });
  }

  private buildLandmarks() {
    // lighthouse at the south tip of Coquina Key
    const parts: THREE.BufferGeometry[] = [];
    const lx = 700, lz = ISLAND.z1 - 14;
    for (let i = 0; i < 6; i++) {
      const r0 = 3.2 - i * 0.3, r1 = 3.2 - (i + 1) * 0.3;
      parts.push(cyl(r1, r0, 4, 12, lx, 2 + i * 4, lz, i % 2 ? 0xd94b4b : 0xfaf8f2));
    }
    parts.push(cyl(1.9, 1.9, 0.4, 12, lx, 24.2, lz, 0x333333));
    parts.push(cyl(1.0, 1.6, 1.2, 8, lx, 27.4, lz, 0xd94b4b));
    this.add(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), true);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.2, 10), this.beaconMat);
    lamp.position.set(lx, 25.6, lz);
    this.scene.add(lamp);
    this.map.colliders.add(lx - 3.2, lz - 3.2, lx + 3.2, lz + 3.2, -1, 30);
    // water tower in Sabal Heights
    const wt: THREE.BufferGeometry[] = [];
    const wx = -280, wz = 210;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wt.push(cyl(0.25, 0.3, 22, 6, wx + sx * 3, 11, wz + sz * 3, 0x9aa5ad));
    wt.push(cyl(5.5, 5.5, 7, 16, wx, 25, wz, 0x8fd3e8));
    const cap = new THREE.ConeGeometry(5.6, 2.5, 16);
    cap.translate(wx, 29.7, wz);
    wt.push(prep(cap, 0x8fd3e8));
    this.add(merge(wt), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), true);
    this.map.colliders.add(wx - 3.5, wz - 3.5, wx + 3.5, wz + 3.5, -1, 30);
  }

  update(cam: THREE.Vector3, night: number, elapsed: number, hour = 21) {
    this.chunks.update(cam);
    this.grass?.update(cam, elapsed);
    cityUniforms.uNight.value = night;
    const tab = (t: [number, number][]) => {
      const h = ((hour % 24) + 24) % 24;
      for (let i = 1; i < t.length; i++) if (h <= t[i][0]) return t[i - 1][1] + ((h - t[i - 1][0]) / (t[i][0] - t[i - 1][0])) * (t[i][1] - t[i - 1][1]);
      return t[t.length - 1][1];
    };
    cityUniforms.uLitOff.value = tab([[0, 0.07], [5, 0.05], [7, 0.2], [17, 0.45], [19, 0.36], [21, 0.18], [23, 0.1], [24, 0.07]]);
    cityUniforms.uLitRes.value = tab([[0, 0.26], [2, 0.12], [4, 0.06], [6, 0.15], [7, 0.3], [9, 0.15], [17, 0.3], [19, 0.55], [21, 0.5], [23, 0.38], [24, 0.26]]);
    cityUniforms.uLitShop.value = tab([[0, 0.15], [7, 0.3], [9, 0.9], [21, 0.85], [22.5, 0.2], [24, 0.15]]);
    cityUniforms.uTime.value = elapsed;
    const k = 0.55 + night * 2.4;
    this.lampHeadMat.color.setRGB(k, k * 0.88, k * 0.66);
    {
      const pk = clamp(night, 0, 1) * 3.6;
      this.poolMat.color.setRGB(pk, pk * 0.7, pk * 0.42);
      this.poolAddMat.opacity = clamp(night * 0.09, 0, 0.09);
    }
    lampUniforms.uLampOn.value = clamp((night - 0.15) / 0.5, 0, 1);
    // dims as the shops shut for the night
    this.spillMat.opacity = clamp(night * 1.0, 0, 1.0) * clamp(cityUniforms.uLitShop.value / 0.85, 0.15, 1);
    this.shopSignMat.emissiveIntensity = clamp(night, 0, 1) * 0.9 * clamp(cityUniforms.uLitShop.value / 0.85, 0.1, 1);
    const n = 0.7 + night * 1.8;
    this.neonMat.color.setRGB(n, n, n);
    const sn = 0.55 + night * 3.2;
    this.signMat.color.setRGB(sn, sn, sn);
    const blink = Math.sin(elapsed * 3) > 0 ? 1 : 0.2;
    const bk = (0.6 + night * 3) * blink;
    this.beaconMat.color.setRGB(bk * 1.0, bk * 0.25, bk * 0.2);
  }
}

// ------------------------------------------------------------ shop fascia signs
const SHOP_NAMES = ['COFFEE', 'BAKERY', 'PHARMACY', 'TACOS', 'SURF SHOP', 'BOOKS', 'DELI', 'NAILS', 'OPTICAL', 'FLORIST', 'GELATO', 'HARDWARE', 'LAUNDRY', 'BARBER', 'PIZZA', 'MARKET'];
const SHOP_STYLES: [string, string, string][] = [
  // board, lettering, font
  ['#1f3a2e', '#f3ead2', 'bold 40px Georgia, serif'],
  ['#f4efe4', '#b2312a', 'bold 42px system-ui, sans-serif'],
  ['#14233d', '#ffffff', '600 40px system-ui, sans-serif'],
  ['#b8452f', '#fff4dc', 'bold 42px system-ui, sans-serif'],
  ['#e9d9b8', '#2a2622', 'italic bold 40px Georgia, serif'],
  ['#2b2b2e', '#f2c14e', 'bold 40px system-ui, sans-serif'],
  ['#ffffff', '#1d5c8f', '800 40px system-ui, sans-serif'],
  ['#6d2a4a', '#f7e6ee', 'bold 40px Georgia, serif'],
];

/** one atlas, 4 x 4 boards of 512 x 64 px (the 3.7 x 0.5 m board's shape), each a trade in its own
 *  paint and lettering; the instances pick their board with aCell */
function shopSignMaterial(): THREE.MeshStandardMaterial {
  const cw = 512, ch = 64;
  const c = document.createElement('canvas');
  c.width = cw * 4;
  c.height = ch * 4;
  const x = c.getContext('2d')!;
  SHOP_NAMES.forEach((name, i) => {
    const [bg, fg, font] = SHOP_STYLES[(i * 5) % SHOP_STYLES.length];
    const ox = (i % 4) * cw, oy = Math.floor(i / 4) * ch;
    x.fillStyle = bg;
    x.fillRect(ox, oy, cw, ch);
    // a thin inset rule and a darker lower lip: a painted board, not a printed sticker
    x.strokeStyle = fg;
    x.globalAlpha = 0.55;
    x.lineWidth = 2;
    x.strokeRect(ox + 7, oy + 6, cw - 14, ch - 12);
    x.globalAlpha = 0.25;
    x.fillStyle = '#000';
    x.fillRect(ox, oy + ch - 4, cw, 4);
    x.globalAlpha = 1;
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = fg;
    const spaced = name.split('').join(String.fromCharCode(8202));
    x.fillText(spaced, ox + cw / 2, oy + ch / 2 + 2, cw - 60);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => {
    const cell = (v: string) => `${v} = (${v} + vec2(mod(aCell, 4.0), 3.0 - floor(aCell / 4.0))) / 4.0;`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${cell('vMapUv')}\n#ifdef USE_EMISSIVEMAP\n${cell('vEmissiveMapUv')}\n#endif`);
  };
  m.customProgramCacheKey = () => 'palmera-shop-sign';
  return m;
}

// ------------------------------------------------------------ neon hotel signs
const NEON_NAMES = ['SEABRIGHT', 'CORALINE', 'AZURA', 'SOLANA', 'LUNA MAR', 'PALMETTO', 'THE VESPER', 'MARISOL', 'TIDEWATER', 'BELLAMAR'];
const NEON_COLS = ['#ff4fa0', '#38e8ff', '#ffd23f', '#b57bff', '#5dff9e', '#ff7a3c'];

/** one atlas: each name lettered top to bottom in its own column, in a neon tube colour */
function neonSignMaterial(): THREE.MeshBasicMaterial {
  const n = NEON_NAMES.length, cw = 96, ch = 1024;
  const c = document.createElement('canvas');
  c.width = cw * n;
  c.height = ch;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0d0f14';
  x.fillRect(0, 0, c.width, ch);
  NEON_NAMES.forEach((name, i) => {
    const col = NEON_COLS[i % NEON_COLS.length];
    const letters = name.replace(/ /g, '').split('');
    const step = (ch - 60) / letters.length;
    x.font = `bold ${Math.min(84, step * 0.92)}px system-ui, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.shadowColor = col;
    x.shadowBlur = 18;
    x.fillStyle = col;
    letters.forEach((l, k) => x.fillText(l, i * cw + cw / 2, 30 + step * (k + 0.5)));
    x.shadowBlur = 0;
    x.fillStyle = '#fffaf0';
    x.font = `bold ${Math.min(84, step * 0.92) * 0.82}px system-ui, sans-serif`;
    letters.forEach((l, k) => x.fillText(l, i * cw + cw / 2, 30 + step * (k + 0.5)));
    x.strokeStyle = col;
    x.lineWidth = 5;
    x.strokeRect(i * cw + 6, 6, cw - 12, ch - 12);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aCell) / ${n}.0;`);
  };
  m.customProgramCacheKey = () => 'palmera-neon-sign';
  return m;
}

function helipadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3a3d40';
  x.beginPath();
  x.arc(128, 128, 126, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#f2c14e';
  x.lineWidth = 10;
  x.beginPath();
  x.arc(128, 128, 104, 0, Math.PI * 2);
  x.stroke();
  x.fillStyle = '#f4f4f0';
  x.fillRect(84, 66, 22, 124);
  x.fillRect(150, 66, 22, 124);
  x.fillRect(100, 117, 56, 22);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * A shop awning in unit space: x across the shopfront (-0.5..0.5), z out from the wall (0..1), the
 * canopy sloping down 0.5 m to a valance whose hem is scalloped in the shader. aPart: 0 canopy,
 * 1 valance, 2 side cheeks (plain colour).
 */
function awningGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], part: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], k: number) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) part.push(k);
  };
  const drop = -0.5, hem = -0.78;
  quad([-0.5, 0, 0], [0.5, 0, 0], [0.5, drop, 1], [-0.5, drop, 1], 0);
  quad([-0.5, drop, 1], [0.5, drop, 1], [0.5, hem, 1], [-0.5, hem, 1], 1);
  for (const x of [-0.5, 0.5]) {
    pos.push(x, 0, 0, x, drop, 1, x, hem, 1);
    pos.push(x, 0, 0, x, hem, 1, x, hem * 0.35, 0.12);
    for (let i = 0; i < 6; i++) part.push(2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.computeVertexNormals();
  return g;
}

/** striped canvas: stripes ~0.45 m wide whatever the awning's length, white over the awning colour */
function awningMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPart;\nvarying float vPart;\nvarying float vU;\nvarying float vY;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vPart = aPart;
vY = position.y;
#ifdef USE_INSTANCING
vU = position.x * length(instanceMatrix[0].xyz);
#else
vU = position.x;
#endif`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPart;\nvarying float vU;\nvarying float vY;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (vPart < 1.5) {
  // the hem: a scallop every stripe
  float s = fract(vU / 0.9);
  if (vPart > 0.5 && vY < -0.66 - 0.12 * sin(s * 3.14159)) discard;
  float stripe = step(0.5, fract(vU / 0.9));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.9, 0.85), stripe);
}
// the underside in its own shade, a touch of light through the canvas
if (!gl_FrontFacing) diffuseColor.rgb *= 0.82;`,
      );
  };
  m.customProgramCacheKey = () => 'palmera-awning-v1';
  return m;
}

/**
 * The plaza's paving laid out like a civic square, not one even field of beige tiles: a border band of
 * darker stone set in from the edge, squares of two stones a shade apart on an 8 m grid, and a
 * little weathering - darker where feet don't scuff it clean.
 */
function plazaPaving(f: { x: number; z: number; w: number; d: number } | undefined): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: T.concreteTexture(), color: 0xf7e2c8, roughness: 0.85 });
  if (!f) return m;
  const box = new THREE.Vector4(f.x, f.z, f.w / 2, f.d / 2);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlaza = { value: box };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPlW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vPlW; uniform vec4 uPlaza;
float plH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float plN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(plH(i), plH(i + vec2(1, 0)), f.x), mix(plH(i + vec2(0, 1)), plH(i + vec2(1, 1)), f.x), f.y); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec2 pl = vPlW - uPlaza.xy;
  float edge = min(uPlaza.z - abs(pl.x), uPlaza.w - abs(pl.y));
  float aa = fwidth(edge) + 0.02;
  float border = smoothstep(0.7 - aa, 0.7 + aa, edge) * (1.0 - smoothstep(1.9 - aa, 1.9 + aa, edge));
  vec2 gq = abs(fract(pl / 8.0 + 0.5) - 0.5) * 8.0;
  float ga = fwidth(gq.x) + fwidth(gq.y) + 0.02;
  float grid = (1.0 - smoothstep(0.12 - ga, 0.12 + ga, min(gq.x, gq.y))) * step(2.5, edge);
  // alternate squares in a second stone, a shade apart (a court's lines read as a court)
  vec2 sq = floor(pl / 8.0 + 0.5);
  float alt = mod(sq.x + sq.y, 2.0) * step(2.5, edge);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.93, 0.92, 0.9), alt);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.62, 0.6), border);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.77, 0.75), grid);
  float wear = plN(pl * 0.09) * 0.6 + plN(pl * 0.31 + 7.0) * 0.4;
  diffuseColor.rgb *= 0.93 + 0.1 * wear;
}`,
      );
  };
  m.customProgramCacheKey = () => 'palmera-plaza-v2';
  return m;
}

/** rooftop clutter, built standing on y = 0 */
function roofKitGeometry(kind: 'ac' | 'vent' | 'tank' | 'mast'): THREE.BufferGeometry {
  const P: THREE.BufferGeometry[] = [];
  if (kind === 'ac') {
    // a condenser: a box on a low frame, a fan in a dark ring on top, grille slats on the face
    P.push(box(1.5, 0.08, 1.1, 0, 0.04, 0, 0x55585c));
    P.push(box(1.4, 0.85, 1.0, 0, 0.5, 0, 0xc9cbcd));
    P.push(cyl(0.4, 0.4, 0.05, 14, 0.25, 0.95, 0, 0x202224));
    P.push(cyl(0.08, 0.08, 0.07, 8, 0.25, 0.97, 0, 0x7a7d80));
    for (let i = 0; i < 5; i++) P.push(box(0.02, 0.6, 0.9, -0.71, 0.5, -0.36 + i * 0.18, 0x8d9094));
  } else if (kind === 'vent') {
    P.push(cyl(0.13, 0.13, 1.1, 10, 0, 0.55, 0, 0x8f9397));
    P.push(cyl(0.02, 0.3, 0.18, 10, 0, 1.2, 0, 0x6c7074));
  } else if (kind === 'tank') {
    // a timber water tank on a steel stand, banded, with a conical lid
    for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) P.push(box(0.14, 2.4, 0.14, x, 1.2, z, 0x3a3d40));
    P.push(box(2.3, 0.12, 2.3, 0, 2.42, 0, 0x3a3d40));
    P.push(cyl(1.15, 1.15, 2.4, 18, 0, 3.68, 0, 0x7d5c3e));
    for (const y of [2.9, 3.6, 4.3]) P.push(cyl(1.17, 1.17, 0.07, 18, 0, y, 0, 0x2a2b2d));
    P.push(cyl(0.05, 1.25, 0.8, 18, 0, 5.28, 0, 0x5b4330));
  } else {
    // a lattice antenna mast with a couple of dishes
    P.push(cyl(0.07, 0.09, 9, 6, 0, 4.5, 0, 0x2c2f33));
    for (let i = 1; i < 6; i++) P.push(box(0.9 - i * 0.1, 0.05, 0.05, 0, i * 1.5, 0, 0x2c2f33));
    P.push(cyl(0.32, 0.05, 0.12, 12, 0.3, 5.5, 0, 0xd8d9da, 'x'));
    P.push(cyl(0.25, 0.05, 0.1, 12, -0.26, 7, 0, 0xd8d9da, 'x'));
    P.push(box(0.12, 0.12, 0.12, 0, 9.05, 0, 0xc81e1e));
  }
  return merge(P);
}

/** a glass hip cap on a unit square base, 1 high: four sloping faces to a short ridge-less flat top */
function hipCapGeometry() {
  const g = new THREE.CylinderGeometry(0.1 * Math.SQRT2, Math.SQRT1_2, 1, 4, 1);
  g.rotateY(Math.PI / 4);
  g.translate(0, 0.5, 0);
  return g.toNonIndexed();
}

/** a wedge on a unit square base: 1 high along +z, sloping down to 0.4 high at the -z edge */
function wedgeGeometry() {
  const a = [-0.5, 0, -0.5], b = [0.5, 0, -0.5], c = [0.5, 0, 0.5], d = [-0.5, 0, 0.5], e = [-0.5, 1, 0.5], f = [0.5, 1, 0.5];
  const a2 = [-0.5, 0.4, -0.5], b2 = [0.5, 0.4, -0.5];
  // the low wall, the slope, the tall face, the two sides (each a quad and the triangle above it), the base
  const tris = [a, b2, b, a, a2, b2, a2, f, b2, a2, e, f, d, c, f, d, f, e, a, d, e, a, e, a2, b, b2, f, b, f, c, a, b, c, a, c, d];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

/** tower crown glass: panes between mullions (by world position), lit warm from inside after dark */
function crownGlassMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x9fb8cc, roughness: 0.1, metalness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = cityUniforms.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 cw4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
cw4 = instanceMatrix * cw4;
#endif
vCW = (modelMatrix * cw4).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCW; uniform float uNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 cwA = abs(fract(vec3(vCW.x / 1.5, vCW.y / 1.25, vCW.z / 1.5)) - 0.5);
vec3 cwN = abs(normalize(cross(dFdx(vCW), dFdy(vCW))));
vec3 cwK = 1.0 - step(0.8, cwN); // no lines along the axis a face looks down
float mull = max(max(step(0.46, cwA.x) * cwK.x, step(0.45, cwA.y) * cwK.y), step(0.46, cwA.z) * cwK.z);
diffuseColor.rgb *= mix(1.0, 0.3, mull);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.6, mull);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float cwRow = fract(sin(dot(floor(vCW.xz / 1.5) + floor(vCW.y / 1.25) * 7.0, vec2(12.9898, 78.233))) * 43758.5453);
totalEmissiveRadiance += vec3(1.0, 0.74, 0.45) * uNight * (1.0 - mull) * (0.08 + 0.32 * step(0.6, cwRow));`);
  };
  m.customProgramCacheKey = () => 'palmera-crownglass-v1';
  return m;
}

/** a window's light thrown on the ground: brightest at the glass (the top edge), widening and fading outward */
function spillTexture(): THREE.CanvasTexture {
  const W = 64, H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) {
    const t = j / (H - 1);
    // soft all round: strongest just out from the glass, gone well before the far edge and the sides
    // (the old falloff left hard-edged slabs of light lying out across the pavement)
    const fall = Math.pow(1 - t, 2.4) * Math.min(1, t * 10 + 0.3);
    for (let i = 0; i < W; i++) {
      const d = Math.abs(i / (W - 1) - 0.5);
      const e = Math.min(1, Math.max(0, (0.5 - d) / (0.2 + 0.14 * t)));
      const side = e * e * (3 - 2 * e);
      const v = Math.round(255 * fall * side);
      const k = (j * W + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = v;
      img.data[k + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  // a falloff, not a picture: read as linear (taken as sRGB it was squared on the way in, and the pool
  // shrank to a thin bright line along the foot of the glass)
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/**
 * Weathered deck boards on a dock's walking surface, laid across the way you walk ('z' = a deck you
 * walk along z): 16 cm boards with dark gaps, staggered butt joints, each board its own shade from
 * warm wood to sun-greyed, a running grain and the odd nail pair. Sides and piles keep their colour.
 */
function plankMaterial(walk: 'x' | 'z'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPW;
float pkH(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float pkN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = pkH(i.x + i.y * 57.0), b = pkH(i.x + 1.0 + i.y * 57.0), c = pkH(i.x + (i.y + 1.0) * 57.0), d = pkH(i.x + 1.0 + (i.y + 1.0) * 57.0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vPW), dFdy(vPW)));
  if (abs(fn.y) > 0.7) {
    float along = ${walk === 'z' ? 'vPW.z' : 'vPW.x'}, across = ${walk === 'z' ? 'vPW.x' : 'vPW.z'};
    float w = 0.16;
    float idx = floor(along / w), f = fract(along / w);
    float h = pkH(idx);
    float run = (across + h * 3.6) / 3.6;
    float seg = floor(run), fs = fract(run);
    float h2 = pkH(idx * 7.13 + seg * 13.7);
    // gaps and joints drawn only while they're wider than a pixel; past that, their average darkening
    float fa = fwidth(along / w), fc = fwidth(run);
    float gapA = smoothstep(0.0, 0.07, f) * smoothstep(1.0, 0.93, f);
    float gapJ = smoothstep(0.0, 0.004, fs) * smoothstep(1.0, 0.996, fs);
    float gap = mix(gapA, 0.88, smoothstep(0.05, 0.25, fa)) * mix(gapJ, 0.995, smoothstep(0.002, 0.01, fc));
    vec3 warm = mix(vec3(0.34, 0.23, 0.14), vec3(0.5, 0.37, 0.24), h2);
    vec3 grey = vec3(0.42, 0.39, 0.35) * (0.85 + 0.3 * h);
    vec3 wood = mix(warm, grey, smoothstep(0.35, 0.8, pkN(vec2(across * 0.3, idx * 0.37)) * 0.7 + h2 * 0.3));
    // grain runs the length of the board: it varies across the board's width, wandering slowly along it
    float grain = 0.92 + 0.08 * sin(f * 26.0 + pkN(vec2(across * 0.7, idx * 3.1)) * 5.0 + h * 40.0) * (1.0 - smoothstep(0.08, 0.3, fa));
    // a pair of nails where each board crosses a joist (every 0.6 m)
    float jx = fract((across + 0.3) / 0.6);
    float nail = (step(abs(jx - 0.5), 0.012) * step(abs(f - 0.28), 0.06) + step(abs(jx - 0.5), 0.012) * step(abs(f - 0.72), 0.06)) * (1.0 - smoothstep(0.004, 0.012, fwidth(across)));
    diffuseColor.rgb = wood * grain * mix(0.18, 1.0, gap) * (1.0 - 0.45 * nail);
  }
}`);
  };
  m.customProgramCacheKey = () => 'palmera-planks3-' + walk;
  return m;
}

/** Spanish moss: clumps of two crossed cards hanging from under a cypress crown (local, trunk at origin) */
function mossGeometry(): THREE.BufferGeometry {
  let r = 7;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const pos: number[] = [], uv: number[] = [], nor: number[] = [];
  const card = (x: number, z: number, top: number, len: number, w: number, a: number) => {
    const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2;
    const P = [[x - dx, top, z - dz], [x + dx, top, z + dz], [x + dx, top - len, z + dz], [x - dx, top - len, z - dz]];
    const U = [[0, 1], [1, 1], [1, 0], [0, 0]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...P[i]);
      uv.push(...U[i]);
      nor.push(-Math.sin(a), 0.3, Math.cos(a));
    }
  };
  // under the lower and upper crown tiers and the side branch (see cypCrown)
  const tiers: [number, number, number, number, number][] = [[0, 0, 5.4, 1.5, 9], [0, 0, 7.6, 1.1, 5], [1.3, 0.4, 5.3, 0.8, 3]];
  for (const [cx, cz, y, rad, n] of tiers) {
    for (let i = 0; i < n; i++) {
      const ang = rnd() * Math.PI * 2, rr = rad * (0.45 + 0.55 * rnd());
      const x = cx + Math.cos(ang) * rr, z = cz + Math.sin(ang) * rr;
      const len = 1.1 + rnd() * 1.6, w = 0.55 + rnd() * 0.4, top = y + rnd() * 0.5;
      const a = rnd() * Math.PI;
      card(x, z, top, len, w, a);
      card(x, z, top, len * 0.9, w * 0.9, a + Math.PI / 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.normalizeNormals();
  // vertex colour for chunked's instance tint path: plain white
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3));
  return g;
}

/** drooping strands, denser and shorter at the top where the clump hangs from the branch */
function mossTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, 128, 256);
  let r = 11;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    let px = 14 + rnd() * 100, py = rnd() * 18;
    const len = 60 + rnd() * 190 * (1 - Math.abs(px - 64) / 90);
    const shade = 150 + Math.floor(rnd() * 55);
    x.strokeStyle = `rgba(${shade + 8},${shade + 18},${shade - 6},${0.75 + rnd() * 0.25})`;
    x.lineWidth = 1 + rnd() * 1.8;
    x.beginPath();
    x.moveTo(px, py);
    const steps = 14;
    for (let k = 0; k < steps; k++) {
      px += (rnd() - 0.5) * 5;
      py += len / steps;
      x.lineTo(px, Math.min(254, py));
    }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Swamp pond water: tea-dark and nearly a mirror, so it shows the sky and the trees round it, broken by
 * fine moving ripples; rafts of duckweed drift on it, matt green with no ripple. (It was a flat grey,
 * half-metal sheet that read as plastic.)
 */
function pondMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x0b0f08, roughness: 0.06, metalness: 0, envMapIntensity: 1.15 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = cityUniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPondW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPondW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPondW; uniform float uT;
float pdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pdH(i), pdH(i + vec2(1.0, 0.0)), f.x), mix(pdH(i + vec2(0.0, 1.0)), pdH(i + vec2(1.0, 1.0)), f.x), f.y); }
float duckweed() { vec2 p = vPondW.xz; return smoothstep(0.6, 0.68, pdN(p * 0.18 + 3.0) * 0.7 + pdN(p * 0.9) * 0.3); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float dw = duckweed();
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.1, 0.02) * (0.8 + 0.4 * pdN(vPondW.xz * 6.0)), dw);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, dw);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec2 p = vPondW.xz;
  float e = 0.15;
  float h0 = pdN(p * 1.3 + vec2(uT * 0.25, uT * 0.12)) + 0.25 * pdN(p * 2.4 - vec2(uT * 0.4, -uT * 0.3));
  float hx = pdN((p + vec2(e, 0.0)) * 1.3 + vec2(uT * 0.25, uT * 0.12)) + 0.25 * pdN((p + vec2(e, 0.0)) * 2.4 - vec2(uT * 0.4, -uT * 0.3));
  float hz = pdN((p + vec2(0.0, e)) * 1.3 + vec2(uT * 0.25, uT * 0.12)) + 0.25 * pdN((p + vec2(0.0, e)) * 2.4 - vec2(uT * 0.4, -uT * 0.3));
  vec3 wn = normalize(vec3(-(hx - h0) / e * 0.035, 1.0, -(hz - h0) / e * 0.035));
  wn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), duckweed()));
  normal = normalize(mat3(viewMatrix) * wn);
}`);
  };
  m.customProgramCacheKey = () => 'palmera-pond-v2';
  return m;
}

/** sand blown onto a road edge: u across (0 = out in the lane, 1 = the kerb), v along (24 m a repeat) */
function sandDriftTexture(): THREE.CanvasTexture {
  const W = 128, H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const rng = new Rng(311);
  // a continuous drift along the kerb, its edge wandering
  for (let j = 0; j < H; j += 2) {
    const reach = 0.2 + 0.13 * Math.sin(j * 0.013) + 0.08 * Math.sin(j * 0.041 + 1.3) + 0.04 * Math.sin(j * 0.17);
    const g = x.createLinearGradient(W, 0, W * (1 - Math.max(0.08, reach)), 0);
    g.addColorStop(0, 'rgba(226,210,178,0.85)');
    g.addColorStop(0.5, 'rgba(222,205,172,0.45)');
    g.addColorStop(1, 'rgba(218,200,168,0)');
    x.fillStyle = g;
    x.fillRect(0, j, W, 2);
  }
  // fingers blown out across the lane and loose grains
  for (let i = 0; i < 26; i++) {
    const j = rng.next() * H, len = W * (0.2 + Math.pow(rng.next(), 1.5) * 0.65), th = 3 + rng.next() * 14;
    const g = x.createLinearGradient(W, 0, W - len, 0);
    g.addColorStop(0, `rgba(224,207,174,${0.15 + rng.next() * 0.3})`);
    g.addColorStop(1, 'rgba(224,207,174,0)');
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(W - len / 2, j, len / 2, th, (rng.next() - 0.5) * 0.7, 0, Math.PI * 2);
    x.fill();
  }
  for (let i = 0; i < 2600; i++) {
    const u = 1 - Math.pow(rng.next(), 2.2);
    x.fillStyle = `rgba(214,198,166,${0.25 + rng.next() * 0.4})`;
    x.fillRect(u * W, rng.next() * H, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** a tactile warning pad: truncated domes on a 5 cm grid in safety yellow, weathered (u 0.6 m across, v 2.4 m along) */
function tactileTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 384;
  const x = c.getContext('2d')!;
  x.fillStyle = '#b8952a';
  x.fillRect(0, 0, 96, 384);
  // 12 x 48 domes
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 48; j++) {
      const px = 4 + i * 8, py = 4 + j * 8;
      const g = x.createRadialGradient(px - 1, py - 1, 0.3, px, py, 3.4);
      g.addColorStop(0, '#f0d25a');
      g.addColorStop(0.7, '#d4b13c');
      g.addColorStop(1, '#8a6e1c');
      x.fillStyle = g;
      x.beginPath();
      x.arc(px, py, 3.2, 0, Math.PI * 2);
      x.fill();
    }
  // grime: the walked middle darker, a few scuffs
  x.globalAlpha = 0.18;
  x.fillStyle = '#3a3226';
  for (let k = 0; k < 40; k++) x.fillRect(Math.random() * 96, Math.random() * 384, 4 + Math.random() * 14, 3 + Math.random() * 10);
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** a kerb inlet's cast-iron grate: bars across the flow on a frame, black water-dark gaps (u across 0.44 m, v along 0.9 m) */
function drainGrateTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3a3835';
  x.fillRect(0, 0, 64, 128);
  x.fillStyle = '#060606';
  for (let y = 10; y < 118; y += 9) x.fillRect(8, y, 48, 5);
  // worn bright edges on the bars, rust at the frame
  x.fillStyle = 'rgba(150,146,140,0.35)';
  for (let y = 15; y < 118; y += 9) x.fillRect(8, y, 48, 1);
  x.strokeStyle = 'rgba(110,70,40,0.45)';
  x.lineWidth = 3;
  x.strokeRect(2, 2, 60, 124);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** worn white lane arrows: straight on (left half) and straight-and-left (right half), head at the top */
function laneArrowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, 256, 512);
  x.fillStyle = '#ecebe4';
  for (const ox of [0, 128]) {
    // the stem and head of the straight arrow
    x.fillRect(ox + 54, 150, 20, 350);
    x.beginPath();
    x.moveTo(ox + 64, 8);
    x.lineTo(ox + 100, 160);
    x.lineTo(ox + 28, 160);
    x.closePath();
    x.fill();
  }
  // the left branch: a curve off the stem to a head pointing left
  x.lineWidth = 18;
  x.strokeStyle = '#ecebe4';
  x.beginPath();
  x.moveTo(128 + 64, 400);
  x.quadraticCurveTo(128 + 64, 280, 128 + 28, 270);
  x.stroke();
  x.beginPath();
  x.moveTo(128 + 2, 266);
  x.lineTo(128 + 36, 236);
  x.lineTo(128 + 36, 300);
  x.closePath();
  x.fill();
  // worn: tyre-scuffed gaps and grime
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) {
    x.globalAlpha = 0.15 + Math.random() * 0.5;
    x.fillRect(Math.random() * 256, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 4);
  }
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** the sidewalks' wear: every slab poured on its own day (a tone of its own, now and then a paler
 *  replacement), a hairline crack across the odd one, faint broad water stains, and sparse flattened
 *  gum - they were one even, spotless grey from kerb to wall */
function sidewalkWear(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSwW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vSwW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vSwW;
float swHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float swNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(swHash(i), swHash(i + vec2(1.0, 0.0)), f.x), mix(swHash(i + vec2(0.0, 1.0)), swHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    // the texture's joints are 4 to a tile: one slab per cell
    vec2 sl = floor(vMapUv * 4.0), sf = fract(vMapUv * 4.0);
    float h = swHash(sl), h2 = fract(h * 91.7);
    float tone = 1.0 + (h - 0.5) * 0.16;
    if (h2 > 0.93) tone *= 1.1;
    if (h2 < 0.06) {
      float d = abs(sf.y - (0.15 + 0.7 * h) - (h - 0.5) * 1.4 * (sf.x - 0.5) - 0.025 * sin(sf.x * 37.0 + h * 20.0));
      tone *= 1.0 - 0.4 * smoothstep(0.012, 0.0, d) * step(0.03, sf.x) * step(sf.x, 0.97);
    }
    float n = swNoise(vSwW.xz * 0.35) * 0.6 + swNoise(vSwW.xz * 1.3) * 0.4;
    tone *= 1.0 - 0.16 * smoothstep(0.5, 0.85, n);
    vec2 gq = vSwW.xz / 0.45, gc = floor(gq), gf = fract(gq) - 0.5;
    float gh = swHash(gc + 17.0);
    vec2 go = vec2(fract(gh * 13.1), fract(gh * 7.7)) - 0.5;
    float gum = step(0.94, gh) * smoothstep(0.065, 0.035, length(gf - go * 0.6));
    diffuseColor.rgb *= tone;
    diffuseColor.rgb *= 1.0 - 0.5 * gum;
  }`);
  };
  m.customProgramCacheKey = () => 'palmera-sidewalk-wear-v2';
  return m;
}
