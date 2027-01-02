import * as THREE from 'three';
import { MIST_GLSL } from './skies.ts';
import { chromebook } from '../../core/chromebook';
import { GRADE_U } from './grade.ts';
import type { MapId, MapLook, TimeLook } from './looks.ts';
import { crossing, dolphins, GROUND_MIAMI, MIAMI_GLSL, rounds } from './miami.ts';
import { bubbles, CAUSTIC_GLSL, GROUND_COLISEUM, GROUND_JUNGLE, GROUND_REEF, GROUND_TEMPLE, jellies, motes, RIVER_GLSL, spray, swimmers } from './places.ts';
import { spirits, type Spirit } from './spirits.ts';
import { loadRange } from './surround.ts';

/**
 * The worlds round the pitch, modelled in Blender (blender/boostmaps.py, packed to public/boost/<map>.bin):
 * the park, Neo Tokyo, Miami Keys (see miami.ts), and further out (see places.ts) Jade Falls, Mist Temple and Coral Deep. Each thing in the file is one mesh with many places. What stands still is
 * baked into one mesh per kind of surface (a handful of draws for a whole city); the trees, the flags
 * and the crowd, which sway, are drawn instanced. The file's material names say how a surface is shaded (see blender/boostmaps.py),
 * all by one small family of shaders with their own light: the sun and sky of the time of day, the
 * pitch's floodlights spilling out after dark, and in the city the neon on everything. No lights, no
 * shadow maps and no physical materials out here, so Chromebooks draw the same world: there (W_LEAN)
 * the light and the haze are worked out at each corner and only the pictures are looked up per pixel.
 *
 * The city's walls are pictures: seven kinds of facade rendered with their rooms, balconies and pipes
 * (blender/boostfacades.py), as an array of tiles. Each wall is one look-up for the wall and one for its
 * rooms' lamps, and which rooms are lit is drawn by lot for every room of every tower.
 *
 * The ground's shade is drawn once per look: every tree, pole and stand flattened onto the ground along
 * the sun's direction into a map (red), with the pools of light under the lamps (green). The ground
 * reads it, and so does the pitch: the poplars' long shadows fall across the game at dawn and dusk.
 */

export interface WorldView {
  group: THREE.Group;
  setLook(t: TimeLook, map: MapLook): void;
  /** the sun somewhere else, its shadows k dark (the next bake draws them again if they've moved enough to see) */
  relight(dir: [number, number, number], k: number): void;
  /** draw the ground's shade and pools of light for the look that's on (once per look) */
  bake(r: THREE.WebGLRenderer): void;
  /** t seconds, excite 0…1, who scored last (−1 blue, 1 orange, 0 nobody lately) */
  update(t: number, excite: number, scorer: number): void;
  /** where the camera is (three's frame): out past the walls, what's between it and the pitch isn't drawn */
  see(cam: THREE.Vector3): void;
  /** where the floodlights hang (metres, z up) */
  beams: THREE.Vector3[];
}

/** a packed map (tools/boost/pack.mjs): its meshes by part, and where each copy of each stands */
interface Part { mat: string; geo: THREE.BufferGeometry }
interface MapFile { meshes: { name: string; parts: Part[] }[]; nodes: { name: string; mesh: number; at: THREE.Matrix4 }[] }
const FILES = new Map<MapId, ArrayBuffer>();
interface Pics { leaves?: THREE.Texture; signs?: THREE.Texture; road?: THREE.Texture; walls?: THREE.DataArrayTexture; rooms?: THREE.DataArrayTexture }
const TEX: Pics = {};
/** Miami Keys' own, in the same places on their sheets as Neo Tokyo's */
const TEX_MIAMI: Pics = {};
/** what each kind of surface is numbered in Chromebook mode's one mesh (see W_FLAT) */
const LOT: Record<string, number> = { solid: 0, glow: 1, lamp: 2, wall: 3, sign: 4, screen: 5, flow: 6, hedge: 7, win: 8, weed: 9, fall: 10 };
/** half the width of the ground's shade map, metres */
export const SHADE_SPAN = 118;

const blankTex = (r: number, g: number, b: number, a = 255) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const blankCube = (() => {
  const t = new THREE.CubeTexture(Array.from({ length: 6 }, () => blankTex(8, 9, 16)) as unknown as HTMLImageElement[]);
  t.needsUpdate = true;
  return t;
})();

/** what the worlds' shaders share with the pitch's */
export const WORLD_U = {
  /** the ground's shade: (r) how much of the sun is cut off, (g) lamplight */
  uShade: { value: blankTex(0, 0, 0) as THREE.Texture },
  /** the city captured from the middle of the pitch, for the wet deck and the streets to mirror */
  uCity: { value: blankCube as THREE.CubeTexture },
  uCityOn: { value: 0 },
  /** the lettering painted on the deck (distance fields) */
  uRoad: { value: blankTex(0, 0, 0) as THREE.Texture },
  /** four soft noises in one small tile, 32 cells across (what Chromebook mode reads in place of working
   * noise out from hashes: one look-up for some sixty instructions) */
  uNoise: { value: noiseTile() as THREE.Texture },
  /** the grass: each blade's colour as a share of the turf's own, over 3.2 (80: the same) */
  uTurf: { value: blankTex(80, 80, 80) as THREE.Texture },
};

function noiseTile(): THREE.DataTexture {
  const N = 32, K = 8, S = N * K;
  const r = rng(77);
  const d = new Uint8Array(S * S * 4);
  for (let c = 0; c < 4; c++) {
    const g = Array.from({ length: N * N }, r);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const X = x / K, Y = y / K, i = Math.floor(X), j = Math.floor(Y);
        const s = (t: number) => t * t * (3 - 2 * t);
        const u = s(X - i), v = s(Y - j), i1 = (i + 1) % N, j1 = (j + 1) % N;
        const a = g[j * N + i] * (1 - u) + g[j * N + i1] * u, b = g[j1 * N + i] * (1 - u) + g[j1 * N + i1] * u;
        d[(y * S + x) * 4 + c] = Math.round((a * (1 - v) + b * v) * 255);
      }
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** a packed map's bytes back into meshes and places (see tools/boost/pack.mjs) */
export function unpack(buf: ArrayBuffer): MapFile {
  const n = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as {
    meshes: { name: string; parts: { mat: string; v: number; i: number; at: number; p: number[][]; t?: number[][]; n16?: number }[] }[];
    nodes: [string, number, number[], number[], number[]][];
  };
  const base = 4 + n;
  const pad = (k: number) => k + ((4 - (k % 4)) % 4);
  const meshes = head.meshes.map((m) => ({
    name: m.name,
    parts: m.parts.map((e) => {
      let at = base + e.at;
      // (each number is the step from the last, its low bytes together and then its high ones)
      const u16 = (c: number, k: number) => {
        const b = new Uint8Array(buf, at, c * k * 2), out = new Uint16Array(c * k);
        for (let x = 0; x < k; x++) for (let i = 0, was = 0; i < c; i++) out[i * k + x] = was = (was + b[x * 2 * c + i] + (b[(x * 2 + 1) * c + i] << 8)) & 65535;
        at += pad(c * k * 2);
        return out;
      };
      const real = (k: number, [lo, ex]: number[][]) => Float32Array.from(u16(e.v, k), (v, i) => lo[i % k] + (v / 65535) * ex[i % k]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(real(3, e.p), 3));
      if (e.n16) g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(u16(e.v, 3), (v) => v / 32767 - 1), 3));
      else {
        const nor = new Int8Array(e.v * 4), src = new Int8Array(buf, at, e.v * 3);
        for (let i = 0; i < e.v; i++) nor.set([src[i * 3], src[i * 3 + 1], src[i * 3 + 2]], i * 4);
        at += pad(e.v * 3);
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      }
      const uv = e.t ? real(2, e.t) : new Float32Array(e.v * 2);
      // (glTF counts v down from the top; the textures and the facades' metres here count up)
      for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i];
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(buf.slice(at, at + e.v * 4)), 4, true));
      at += e.v * 4;
      g.setIndex(new THREE.BufferAttribute(u16(e.i, 1), 1));
      return { mat: e.mat, geo: g };
    }),
  }));
  const nodes = head.nodes.map(([name, mesh, t, q, z]) => ({ name, mesh, at: new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion(...q), new THREE.Vector3(...z)) }));
  return { meshes, nodes };
}

/** the facades' sheet (seven kinds across, the wall over its rooms' light) as arrays of tiles */
function facades(img: CanvasImageSource & { width: number; height: number }, into: Pics): void {
  const lean = chromebook();
  const w = img.width / 7, h = img.height / 2;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const tile = (i: number, j: number) => {
    x.setTransform(1, 0, 0, -1, 0, h);
    x.drawImage(img, i * w, j * h, w, h, 0, 0, w, h);
    return x.getImageData(0, 0, w, h).data;
  };
  const arr = (rows: number[]) => {
    const d = new Uint8Array(w * h * 4 * 7);
    for (let i = 0; i < 7; i++) {
      const a = tile(i, rows[0]);
      // (Chromebook mode: the rooms' light as one number beside the wall's colour, so a wall is one look-up)
      if (rows.length > 1) {
        const b = tile(i, rows[1]);
        for (let k = 0; k < a.length; k += 4) a[k + 3] = Math.min(255, b[k] * 0.4 + b[k + 1] * 0.45 + b[k + 2] * 0.15);
      }
      d.set(a, i * w * h * 4);
    }
    const t = new THREE.DataArrayTexture(d, w, h, 7);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = lean ? 2 : 8;
    t.needsUpdate = true;
    return t;
  };
  into.walls = arr(lean ? [0, 1] : [0]);
  if (!lean) into.rooms = arr([1]);
}


/** a packed file's bytes (tools/boost/pack.mjs), for unpack */
export async function packed(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${r.status}`);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** what each arena's floor is seen to be made of close up: grass, flagstones (see WORLD_U.uTurf). The
 * flagstones are fetched the first time they're played on */
const FLOORS = new Map<MapId, THREE.Texture>();
let FLOOR_BASE = '';
let floorNow: MapId = 'park';
export function useFloor(id: MapId): void {
  floorNow = id;
  // (grass is the park's, wherever it grows)
  const t = FLOORS.get(id === 'jungle' || id === 'temple' || id === 'coliseum' ? 'park' : id);
  if (t) WORLD_U.uTurf.value = t;
  if (t || id !== 'reef') return;
  void new THREE.TextureLoader().loadAsync(`${FLOOR_BASE}deck_${id}.webp`).then((x) => {
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.anisotropy = chromebook() ? 2 : 8;
    FLOORS.set(id, x);
    if (floorNow === id) WORLD_U.uTurf.value = x;
  }, () => {});
}

// (a world that won't load leaves its pitch under an empty sky rather than no game at all)
const soft = (p: Promise<unknown>, what: string) => p.catch((e) => console.warn(`[boost] ${what} did not load`, e));
const kept = new Map<string, Promise<unknown>>();
const once = (k: string, f: () => Promise<unknown>) => {
  let q = kept.get(k);
  if (!q) kept.set(k, (q = soft(f(), k)));
  return q;
};
const HERE = new Set<MapId>();
export const worldHere = (id: MapId) => HERE.has(id);
/** what an arena is made of: its files, by name */
function filesOf(id: MapId): string[] {
  const lean = chromebook(), city = id === 'miami' ? '_miami' : '';
  const f = [`${id}${lean ? '_low' : ''}.bin`];
  if (id !== 'reef') f.push(`leaves${city}.webp`);
  if (id === 'tokyo' || id === 'miami') f.push(`signs${city}.webp`);
  if (id === 'miami') f.push('road_miami.webp');
  if (id === 'tokyo') f.push(`facades${lean ? '_s' : ''}.webp`);
  if (id === 'park') f.push(...(lean ? ['range_low.bin', 'range_low.webp'] : ['range.bin', 'range.webp', 'range_n.webp']));
  return f;
}
/** fetch an arena: its models and the pictures only it needs (each once). The game sets the look again when it's here */
export async function fetchWorld(id: MapId): Promise<void> {
  const lean = chromebook(), base = FLOOR_BASE;
  const pic = (n: 'leaves' | 'signs' | 'road', city = '') => once(n + city, async () => {
    const t = await new THREE.TextureLoader().loadAsync(`${base}${n}${city}.webp`);
    t.colorSpace = n === 'road' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = lean ? 1 : 4;
    (city ? TEX_MIAMI : TEX)[n] = t;
  });
  const city = id === 'miami' ? '_miami' : '';
  await Promise.all([
    once(id, async () => void FILES.set(id, await packed(`${base}${id}${lean ? '_low' : ''}.bin`))),
    id !== 'reef' && pic('leaves', city),
    (id === 'tokyo' || id === 'miami') && pic('signs', city),
    id === 'miami' && pic('road', city),
    id === 'tokyo' && once('facades', async () => facades(await new THREE.ImageLoader().loadAsync(`${base}facades${lean ? '_s' : ''}.webp`), TEX)),
    id === 'park' && once('the mountains', () => loadRange(base, lean)),
  ]);
  HERE.add(id);
}
/** the other arenas brought into the browser's own store while nothing much is happening, not unpacked: picking one is quick, and none costs anything until then */
export function fetchRest(): void {
  const list = (['tokyo', 'miami', 'coliseum', 'temple', 'jungle', 'reef', 'park'] as MapId[]).filter((m) => !HERE.has(m)).flatMap(filesOf);
  const next = (): void => {
    const f = list.shift();
    if (f) void fetch(FLOOR_BASE + f, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => 0).then(() => setTimeout(next, 250));
  };
  setTimeout(next, 4000);
}

/** the turf, the lettering, and the arenas wanted first (before the arena is built) */
export async function loadWorlds(base: string, first: MapId[]): Promise<void> {
  const lean = chromebook();
  const tl = new THREE.TextureLoader();
  FLOOR_BASE = base;
  await Promise.all([
    ...new Set(first)].map(fetchWorld).concat([
    // (seamless: see blender/boostturf.py)
    once('turf', async () => {
      const t = await tl.loadAsync(`${base}turf.webp`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = lean ? 1 : 8;
      FLOORS.set('park', t);
      WORLD_U.uTurf.value = t;
    }) as Promise<void>,
    once('road', async () => {
      const t = await tl.loadAsync(`${base}road.webp`);
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = lean ? 1 : 4;
      TEX.road = WORLD_U.uRoad.value = t;
    }) as Promise<void>,
  ]));
}

// ------------------------------------------------------------------ the light out here
const U = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color() },
  uSky: { value: new THREE.Color() },
  uGnd: { value: new THREE.Color() },
  uFogCol: { value: new THREE.Color() },
  uZen: { value: new THREE.Color() },
  uHaze: { value: 0.0002 },
  /** mist lying low in the distance (the temple's) */
  uMist: { value: 0 },
  /** how far each end is lit in its team's colour (the coliseum's) */
  uSplit: { value: 0 },
  /** 0 by day … 1 in the dark */
  uNight: { value: 0 },
  /** the floodlights: how much spills off the pitch */
  uFlood: { value: 0 },
  uNeon: { value: 0 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  /** under the sea */
  uSea: { value: 0 },
  uT: { value: 0 },
  uEx: { value: 0 },
  uScorer: { value: 0 },
  uLeaves: { value: blankTex(120, 140, 90) as THREE.Texture },
  uSigns: { value: blankTex(0, 0, 0) as THREE.Texture },
  uScreen: { value: blankTex(0, 0, 0) as THREE.Texture },
  uWalls: { value: null as THREE.DataArrayTexture | null },
  uRooms: { value: null as THREE.DataArrayTexture | null },
  uGr: GRADE_U,
  ...WORLD_U,
};
/** the pictures the arena that's on is made of (both are kept: only which one the shaders read changes) */
function usePics(id: MapId): void {
  const p = id === 'miami' ? TEX_MIAMI : TEX;
  if (p.leaves) U.uLeaves.value = p.leaves;
  if (p.signs) U.uSigns.value = p.signs;
  if (p.walls) U.uWalls.value = p.walls;
  if (p.rooms) U.uRooms.value = p.rooms;
  if (p.road) WORLD_U.uRoad.value = p.road;
}
/** what of it is only numbers, and can stand between two lights (the sun's own apart: see daylight.ts) */
export const WORLD_LIGHT = [U.uSky, U.uGnd, U.uFogCol, U.uZen, U.uHaze, U.uSplit, U.uNight, U.uFlood, U.uWet];
export const WORLD_SUN = [U.uSunCol];
export const setScreenTexture = (t: THREE.Texture) => (U.uScreen.value = t);

/** the coliseum's: each end stands in its team's light, blue and gold */
const SPLIT_GLSL = /* glsl */ `
uniform float uSplit;
vec3 splitAt(vec3 w){ return mix(vec3(1.0), w.z > 0.0 ? vec3(0.5, 0.88, 1.8) : vec3(1.24, 0.97, 0.7), uSplit * smoothstep(2.0, 80.0, abs(w.z))); }`;

const VERT = /* glsl */ `
attribute vec4 aCol;
varying vec4 vCol; varying vec3 vN; varying vec3 vW; varying vec2 vUv2; varying float vId;
uniform float uT; uniform float uEx;
#if !defined(USE_INSTANCING) || defined(W_FLAT)
attribute float aId;
#endif
#ifdef W_LEAN
// (Chromebook mode: the light and the haze at the corners)
uniform vec3 uSunDir, uSunCol, uSky, uGnd, uFogCol;
uniform float uHaze, uNight, uFlood, uNeon, uSnow, uScorer, uMist;
${SPLIT_GLSL}
varying vec3 vL; varying vec4 vF; varying float vKind;
const vec3 CYAN = vec3(0.08, 0.62, 1.0);
const vec3 MAGE = vec3(1.0, 0.1, 0.52);
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
vec3 lightAt(vec3 w, vec3 n, float ao){
  vec3 L = uSunCol * max(dot(n, uSunDir), 0.0) * mix(0.55, 1.0, ao) + mix(uGnd, uSky, 0.5 + 0.5 * n.y) * ao;
  vec3 tp = vec3(0.0, 13.0, 0.0) - w;
  float d = length(tp), q = d / 58.0;
  L += vec3(1.0, 0.97, 0.9) * uFlood * (0.3 + 0.7 * max(dot(n, tp / d), 0.0)) / (1.0 + q * q * q) * ao;
  vec3 ne = mix(CYAN, MAGE, smoothstep(-0.8, 0.8, sin(w.x * 0.03 + 1.0) * 0.6 + n.x * 0.7 + n.z * 0.4));
  return (L + ne * uNeon * (0.22 + 0.62 * exp(-max(w.y, 0.0) / 26.0)) * ao) * splitAt(w);
}
${MIST_GLSL}
vec3 mistAt(vec3 v){ return mistIn(v, uSunDir); }
// (it lies out past the bowl, deep at the peaks' feet, thinning as they rise; a breath of it on the lake)
float mistDepth(vec3 w){ return uMist * (1.5 * max(length(w.xz) - 232.0, 0.0) * exp(-max(w.y + 8.0, 0.0) / 62.0) + 4.0 * exp(-max(w.y, 0.0) / 7.0)); }
vec4 hazeAt(vec3 w, float k){
  vec3 q = w - cameraPosition;
  float d = length(q);
  float f = clamp(1.0 - exp(-d * uHaze * k), 0.0, 0.96);
  float s = max(dot(q / d, uSunDir), 0.0);
  vec3 fc = uFogCol + uSunCol * s * s * s * 0.12 + mix(MAGE, CYAN, 0.5 + 0.5 * sin(atan(q.z, q.x) * 2.0 + 0.6)) * uNeon * 0.17 * exp(-max(w.y, 0.0) / 75.0);
  if (uMist > 0.0) {
    fc = mistAt(q / d);
    f = 1.0 - (1.0 - f) * exp(-mistDepth(w));
  }
  return vec4(fc * f, 1.0 - f);
}
#endif
/** leaves in the sun are a deep green, not lime (blossom, stone and paint are left as they are) */
vec3 leafy(vec3 c, float k){
  float y = clamp((min(c.r, c.g) - c.b) / max(c.g, 1e-3), 0.0, 1.0) * step(c.r, c.g * 1.02) * smoothstep(0.02, 0.09, c.g);
  return c * mix(vec3(1.0), vec3(0.42, 0.63, 0.85), y * k);
}
float hv(float n){ return fract(sin(n * 91.345) * 47453.5453); }
void main(){
  // (colours come as square roots, to keep the dark ones apart in eight bits)
  vCol = vec4(aCol.rgb * aCol.rgb, aCol.a); vUv2 = uv;
  vec3 p = position;
  #ifdef USE_INSTANCING
  mat4 im = instanceMatrix;
  vId = float(gl_InstanceID);
  #else
  mat4 im = mat4(1.0);
  vId = aId;
  #endif
  #ifdef W_FLAT
  // (one mesh for nearly all of it: 0 solid, 1 a light, 2 a floodlight's lamp, 3 a facade, 4 a sign, 5 the
  // scoreboard, 6 streams of traffic, 7 a hedge, 8 glass towers, 9 kelp and fronds, 10 falling water)
  float kind = floor(aId / 1024.0);
  vKind = kind;
  #ifndef USE_INSTANCING
  vId = aId - kind * 1024.0;
  #endif
  #endif
  vec3 n = normal;
  #ifdef W_LEAF
  // a breeze: the crown leans together, each spray flutters on its own
  {
    #ifdef USE_INSTANCING
    vec3 o = im[3].xyz;
    #else
    vec3 o = p;
    #endif
    float g = sin(uT * 0.9 + o.x * 0.09 + o.y * 0.07) * 0.5 + 0.5;
    float h = max(p.z - 2.0, 0.0);
    p.x += (0.004 * h * h * 0.12 + 0.012 * h) * g;
    p.xyz += vec3(sin(uT * 2.3 + p.z * 1.7 + o.x), cos(uT * 1.9 + p.x * 2.1 + o.y), sin(uT * 2.7 + p.y * 2.0)) * 0.035;
  }
  #endif
  #if defined(W_WEED) || (defined(W_FLAT) && !defined(USE_INSTANCING))
  #ifdef W_FLAT
  if (kind > 8.5 && kind < 9.5)
  #endif
  {
    // kelp on the swell: the whole strand leans, the further up the more, a ripple running up it
    float k = vCol.a * vCol.a;
    p.xy += vec2(sin(uT * 0.55 + p.x * 0.03 + vCol.a * 2.2), cos(uT * 0.43 + p.y * 0.035 + vCol.a * 1.8)) * k * 4.6 + vec2(sin(uT * 1.3 + p.z * 0.4), cos(uT * 1.1 + p.z * 0.36)) * vCol.a * 0.45;
  }
  #endif
  #ifdef W_CLOTH
  {
    float k = vCol.a > 0.5 ? uv.x * 0.32 : uv.x * (1.0 - uv.x) * 0.55 + 0.03;
    float ph = uT * 3.1 + uv.x * 4.0 + uv.y * 3.0 + vId * 1.7;
    #ifdef USE_INSTANCING
    p.y += sin(ph) * k;
    #else
    p += n * sin(ph) * k;
    #endif
    n.x -= cos(ph) * k * 1.6;
  }
  #endif
  #ifdef W_PEOPLE
  {
    // on their feet when it kicks off, everyone to their own beat
    float r = hv(vId + 3.0);
    p.z += uEx * abs(sin(uT * (5.0 + r * 4.0) + r * 40.0)) * 0.34 + sin(uT * 1.4 + r * 30.0) * 0.008;
    p.x += sin(uT * 0.8 + r * 20.0) * 0.02 * p.z;
  }
  #endif
  vN = normalize(mat3(modelMatrix) * mat3(im) * n);
  vec4 w = modelMatrix * im * vec4(p, 1.0);
  vW = w.xyz;
  #ifdef W_LEAN
  vF = hazeAt(vW, W_AIR);
  #ifdef W_FLAT
  if (kind < 0.5)
  vL = mix(leafy(vCol.rgb, 0.85), vec3(0.74, 0.78, 0.84), uSnow * smoothstep(0.35, 0.75, vN.y)) * lightAt(vW, vN, mix(0.7, 1.0, smoothstep(0.0, 1.6, vW.y + 0.35)));
  else if (kind > 1.5) {
    if (kind < 2.5) {
      vL = mix(vec3(0.62, 0.66, 0.7), vec3(6.8, 6.8, 6.4), clamp(uFlood * 4.0, 0.0, 1.0));
      vF = vec4(0.0, 0.0, 0.0, 1.0);
    } else if (kind < 3.5) vL = mix(CYAN, MAGE, smoothstep(-0.8, 0.8, sin(vW.x * 0.03 + 1.0) * 0.6 + vN.x * 0.7 + vN.z * 0.4)) * 2.8;
    else if (kind < 6.5) vF = kind > 4.5 && kind < 5.5 ? vec4(0.0, 0.0, 0.0, 1.0) : hazeAt(vW, 0.6);
    else if (kind < 7.5) vL = leafy(vCol.rgb, 0.8) * lightAt(vW, vN, mix(0.45, 1.0, smoothstep(0.0, 1.0, vW.y)));
    else vL = lightAt(vW, vN, 1.0) * (kind > 8.5 && kind < 9.5 ? vCol.rgb * (0.5 + 1.1 * vCol.a) : vec3(1.0));
  } else {
    vF = hazeAt(vW, 0.5);
    float k = 0.92 + 0.08 * sin(uT * 2.0 + vId * 2.1);
    vec3 sc = uScorer < 0.0 ? vec3(0.05, 0.35, 1.0) : vec3(1.0, 0.34, 0.04);
    // (no bloom here to carry the colour: kept under where a tube would bleach white)
    vL = vCol.rgb * mix(vec3(1.0), vCol.rgb, 0.6 * uNight) * (0.18 + vCol.a * mix(1.2, 2.1, uNight)) * k;
    vL = mix(vL, sc * (0.4 + 2.2 * step(0.5, fract(uT * 3.0 - length(vW.xz) * 0.02))) * (0.3 + vCol.a), abs(uScorer) * uNeon * 0.8);
  }
  #elif defined(W_LEAF)
  {
    // (the crown's light: wrapped round it, the sun through the leaves from behind, the city's lamps below)
    float r = h1(vId + 1.0), ao = vCol.a;
    vec3 v = normalize(vW - cameraPosition);
    float wrap = clamp(dot(vN, uSunDir) * 0.65 + 0.35, 0.0, 1.0);
    float s = max(dot(v, uSunDir), 0.0);
    vec3 tp = vec3(0.0, 13.0, 0.0) - vW;
    float d = length(tp), q = d / 58.0;
    vL = uSunCol * wrap * mix(0.35, 1.15, ao) + mix(uGnd, uSky, 0.55 + 0.45 * vN.y) * ao + vec3(1.1, 1.1, 0.6) * uSunCol * s * s * s * 0.5 * ao
      + vec3(1.0, 0.96, 0.86) * uFlood * (0.3 + 0.7 * max(dot(vN, tp / d), 0.0)) / (1.0 + q * q * q) * ao
      + uNeon * (vec3(1.0, 0.42, 0.72) * (1.5 - 0.5 * vN.y) * 0.75 + vec3(0.2, 0.16, 0.3)) * mix(0.45, 1.0, ao);
    float sn = uSnow * smoothstep(0.1, 0.6, vN.y) * 0.85;
    vec3 white = vec3(0.7, 0.74, 0.8) * vL;
    vL *= vCol.rgb * 1.5 * mix(vec3(0.8, 0.95, 0.9), vec3(1.04, 1.0, 0.9), r);
    vL *= leafy(vCol.rgb, 1.0) / max(vCol.rgb, vec3(1e-3));
    vCol = vec4(white, sn);
  }
  #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const COMMON = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSky, uGnd, uFogCol, uZen;
uniform float uHaze, uNight, uFlood, uNeon, uSnow, uWet, uT, uEx, uScorer, uCityOn, uMist;
uniform sampler2D uLeaves, uSigns, uScreen, uShade, uRoad, uNoise, uTurf;
uniform float uSea;
#ifndef W_LEAN
${SPLIT_GLSL}
#endif
${CAUSTIC_GLSL}
uniform sampler2DArray uWalls, uRooms;
uniform samplerCube uCity;
varying vec4 vCol; varying vec3 vN; varying vec3 vW; varying vec2 vUv2; varying float vId;
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
#ifdef BB_LEAN
float vn(vec2 p){ return texture2D(uNoise, p / 32.0).r; }
#else
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), u.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), u.x), u.y); }
#endif
const vec3 CYAN = vec3(0.08, 0.62, 1.0);
const vec3 MAGE = vec3(1.0, 0.1, 0.52);
const vec3 TBLUE = vec3(0.012, 0.15, 1.0);
const vec3 TORNG = vec3(1.0, 0.17, 0.008);
/** leaves in the sun are a deep green, not lime (blossom, stone and paint are left as they are) */
vec3 leafy(vec3 c, float k){
  float y = clamp((min(c.r, c.g) - c.b) / max(c.g, 1e-3), 0.0, 1.0) * step(c.r, c.g * 1.02) * smoothstep(0.02, 0.09, c.g);
  return c * mix(vec3(1.0), vec3(0.42, 0.63, 0.85), y * k);
}
/** a matt surface with a gloss on it, in the light of the hour */
vec3 lit(vec3 alb, vec3 n, float gloss, float ao){
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 L = alb * (uSunCol * ndl * mix(0.55, 1.0, ao) + mix(uGnd, uSky, 0.5 + 0.5 * n.y) * ao);
  // the floodlit pitch lights what stands round it
  vec3 tp = vec3(0.0, 13.0, 0.0) - vW;
  float d = length(tp);
  L += alb * vec3(1.0, 0.97, 0.9) * uFlood * (0.3 + 0.7 * max(dot(n, tp / d), 0.0)) / (1.0 + pow(d / 58.0, 3.0)) * ao;
  // the city's neon: magenta down one side of the street, cyan down the other, strongest low down
  vec3 ne = mix(CYAN, MAGE, smoothstep(-0.8, 0.8, sin(vW.x * 0.03 + 1.0) * 0.6 + n.x * 0.7 + n.z * 0.4));
  L += alb * ne * uNeon * (0.35 + 1.5 * exp(-max(vW.y, 0.0) / 26.0)) * ao;
  #ifndef W_LEAN
  L *= splitAt(vW);
  #endif
  vec3 v = normalize(vW - cameraPosition);
  vec3 r = reflect(v, n);
  float f = 0.04 + 0.96 * pow(1.0 - min(abs(dot(v, n)), 1.0), 5.0);
  vec3 sky = mix(uFogCol, uZen, clamp(r.y * 1.5, 0.0, 1.0)) + ne * uNeon * 0.5;
  L += sky * f * gloss * 0.8 * ao + uSunCol * pow(max(dot(r, uSunDir), 0.0), 20.0 + 160.0 * gloss) * gloss * 1.2;
  return L;
}
${MIST_GLSL}
vec3 mistAt(vec3 v){ return mistIn(v, uSunDir); }
// (it lies out past the bowl, deep at the peaks' feet, thinning as they rise; a breath of it on the lake)
float mistDepth(vec3 w){ return uMist * (1.5 * max(length(w.xz) - 232.0, 0.0) * exp(-max(w.y + 8.0, 0.0) / 62.0) + 4.0 * exp(-max(w.y, 0.0) / 7.0)); }
#ifdef W_LEAN
varying vec3 vL; varying vec4 vF; varying float vKind;
#define air(c, k) ((c) * vF.a + vF.rgb)
#else
vec3 air(vec3 c, float k){
  vec3 q = vW - cameraPosition;
  float d = length(q);
  float f = 1.0 - exp(-d * uHaze * k);
  vec3 fc = uFogCol + uSunCol * pow(max(dot(q / d, uSunDir), 0.0), 6.0) * 0.12;
  // (the city's haze glows from the streets up)
  fc += mix(MAGE, CYAN, 0.5 + 0.5 * sin(atan(q.z, q.x) * 2.0 + 0.6)) * uNeon * 0.17 * exp(-max(vW.y, 0.0) / 75.0);
  if (uMist > 0.0) {
    fc = mistAt(q / d);
    f = 1.0 - (1.0 - f) * exp(-mistDepth(vW));
  }
  return mix(c, fc, clamp(f, 0.0, 0.985));
}
#endif
float octW(vec3 w){ vec2 p = abs(w.xz); return max(max(p.x - 40.96, p.y - 51.2), (p.x + p.y - 80.64) * 0.7071); }
/** the camera rides out behind the walls and over the roof net: whatever stands between it and the pitch isn't drawn
 * (W_CLEAR: only put on while it's out there; a shader that can throw pixels away costs the GPU its early depth test) */
#ifndef W_CLEAR
#define clearView()
#else
void clearView(){
  float co = octW(cameraPosition);
  if (co > -0.6 && distance(cameraPosition, vW) < 16.0 && octW(vW) < co + 1.6) discard;
  if (cameraPosition.y > 20.2 && vW.y > 20.6 && distance(cameraPosition, vW) < 11.0) discard;
}
#endif
/** old masonry (gloss 0.07 says so): courses of blocks, no two alike, dark in the joints */
float stoneAt(float gl, vec3 w, vec3 n){
  if (abs(gl - 0.13) < 0.025) {
    // (0.11: boards, lapped up a wall or laid flat; 0.15: tin, its ribs running down the roof)
    float al = abs(n.x) > abs(n.z) ? w.z : w.x;
    float t = gl < 0.13 ? (abs(n.y) > 0.8 ? w.z / 0.24 : w.y / 0.21) : al / 0.3;
    float wd = fwidth(t), f = fract(t), k = 1.0 - smoothstep(0.25, 0.8, wd);
    if (gl < 0.13) return mix(0.93, (0.88 + 0.18 * h1(floor(t))) * mix(0.55, 1.0, smoothstep(0.0, 0.16 + wd, f)), k);
    return mix(0.95, 0.86 + 0.24 * smoothstep(0.5, 0.2, abs(f - 0.5)) - 0.2 * smoothstep(0.42, 0.5, abs(f - 0.5)), k) * (0.88 + 0.2 * vn(w.xz * 0.9 + w.y));
  }
  if (abs(gl - 0.098) < 0.002) {
    // (little tiles, chequered)
    vec2 t = (abs(n.y) > 0.7 ? w.xz : vec2(abs(n.x) > abs(n.z) ? w.z : w.x, w.y)) / 0.78;
    float wd = max(fwidth(t.x), fwidth(t.y));
    return mix(0.68 + 0.5 * mod(floor(t.x) + floor(t.y), 2.0) + 0.1 * h1(floor(t.x) * 7.0 + floor(t.y)), 0.95, smoothstep(0.35, 1.0, wd));
  }
  bool flag_ = abs(gl - 0.0902) < 0.002;
  if ((abs(gl - 0.07) > 0.003 || abs(n.y) > 0.8) && !flag_) return 1.0;
  vec2 p = flag_ ? vec2(w.x + w.z * 0.5, w.z - w.x * 0.5) * 0.9 / vec2(3.9, 2.2) : vec2(abs(n.x) > abs(n.z) ? w.z : w.x, w.y) / vec2(2.6, 1.25);
  float r = floor(p.y);
  p.x += 0.5 * mod(r, 2.0) + 0.2 * h1(r);
  vec2 f = 0.5 - abs(fract(p) - 0.5), fw = fwidth(p);
  float e = min(f.x * 2.08, f.y), w_ = max(fw.x, fw.y);
  return mix(mix(flag_ ? 0.66 : 0.5, (flag_ ? 0.74 : 0.78) + 0.42 * h2(vec2(floor(p.x), r)), smoothstep(0.02, 0.07 + w_, e)), 0.93, smoothstep(0.3, 0.9, w_));
}
/** wild things, by their gloss: 0.043 dry rock, 0.04 bare rock (beds of it, cracks down it, moss where it's damp or level), 0.03 a far
 * roof of leaves (crowns on crowns, lit on the sun's side). What to multiply the colour by */
vec3 wildAt(float gl, vec3 w, vec3 n){
  if (abs(gl - 0.0355) > 0.0085) return vec3(1.0);
  float al = abs(n.x) > abs(n.z) ? w.z : w.x;
  vec2 s = (abs(n.x) > abs(n.z) ? uSunDir.zy : uSunDir.xy) * 0.9;
  if (gl > 0.0355) {
    vec2 p = vec2(al, w.y);
    vec3 a = texture2D(uNoise, p / vec2(330.0, 190.0)).rgb;
    float warp = a.r * 7.0;
    // the beds: each its own shade, its lip catching the light
    float t = (w.y + warp) / 5.2, f = fract(t), bed = h1(floor(t));
    float k = 0.74 + 0.4 * bed + 0.3 * smoothstep(0.72, 0.95, f) - 0.38 * smoothstep(0.16, 0.0, f);
    // cracks, mostly down it; grain; and the relief of both, from the side the sun's on
    float c0 = texture2D(uNoise, p / vec2(74.0, 260.0) + a.g * 0.05).g, g0 = texture2D(uNoise, p / 41.0).b;
    #ifdef W_LEAN
    float c1 = 0.5 + (a.b - 0.5) * 0.5, g1 = 0.5;
    #else
    float c1 = texture2D(uNoise, (p + s) / vec2(74.0, 260.0) + a.g * 0.05).g, g1 = texture2D(uNoise, (p + s * 0.5) / 41.0).b;
    #endif
    k *= 1.0 - 0.55 * smoothstep(0.1, 0.0, abs(c0 - 0.5)) + clamp((c0 - c1) * 2.2 + (g0 - g1) * 1.3, -0.45, 0.5);
    k *= 0.8 + 0.4 * g0;
    float moss = smoothstep(0.42, 0.72, a.b * 0.55 + g0 * 0.25 + 0.3 * smoothstep(0.55, 0.9, f) + 0.5 * max(n.y, 0.0)) * step(gl, 0.0412);
    return k * mix(mix(vec3(1.08, 1.0, 0.88), vec3(0.9, 0.98, 1.06), bed), vec3(0.34, 0.66, 0.16), moss * 0.75);
  }
  vec2 p = vec2(al, w.y * 1.25 + (abs(n.x) > abs(n.z) ? w.x : w.z) * 0.6);
  float b0 = texture2D(uNoise, p / 46.0).g, c = texture2D(uNoise, p / 15.0).b;
  #ifdef W_LEAN
  float a = b0, b1 = 0.5;
  #else
  float a = texture2D(uNoise, p / 120.0).r, b1 = texture2D(uNoise, (p + s * 0.8) / 46.0).g;
  #endif
  float k = mix(0.5, 1.45, a * 0.35 + b0 * 0.4 + c * 0.35) + clamp((b0 - b1) * 1.8, -0.35, 0.45);
  return k * mix(vec3(0.9, 0.98, 1.05), vec3(1.08, 1.02, 0.86), a);
}
vec3 snowOn(vec3 alb, vec3 n){ return mix(alb, vec3(0.74, 0.78, 0.84), uSnow * smoothstep(0.35, 0.75, n.y)); }
#define OUT(c) gl_FragColor = vec4(c, 1.0); \n
`;
const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

const FRAG: Record<string, string> = {
  solid: /* glsl */ `
    clearView();
    vec3 n = normalize(vN);
    float ao = mix(0.62, 1.0, smoothstep(0.0, 1.6, vW.y + 0.35));
    vec3 alb = snowOn(leafy(vCol.rgb, 0.85) * stoneAt(vCol.a, vW, n) * wildAt(vCol.a, vW, n), n);
    vec3 c = lit(alb, n, vCol.a, ao);
    // (under the sea, the light from the surface wandering over everything)
    if (uSea > 0.5) c += alb * uSunCol * bbCaustic(vW.xz + vW.y * 0.6, uT) * (0.35 + 0.65 * max(n.y, 0.0)) * 1.1;
    OUT(air(c, 1.0))`,
  weed: /* glsl */ `
    vec3 n = normalize(vN);
    vec3 v = normalize(vW - cameraPosition);
    vec3 alb = vCol.rgb * (0.5 + 1.1 * vCol.a);
    vec3 c = alb * (uSunCol * (0.35 + 0.65 * abs(dot(n, uSunDir))) + uSky) + alb * uSunCol * pow(max(dot(v, uSunDir), 0.0), 3.0) * 0.8;
    OUT(air(c, 1.0))`,
  // a waterfall: ropes of white tearing apart as they drop (uv in metres, down from the lip; colour r across it)
  fall: /* glsl */ `
    float x_ = sqrt(vCol.r), dn = vUv2.y;
    float a = texture2D(uNoise, vec2(vUv2.x / 26.0, (dn - uT * 17.0) / 210.0)).r, b = texture2D(uNoise, vec2(vUv2.x / 9.0 + 0.3, (dn - uT * 23.0) / 120.0)).g;
    float k = a * 0.6 + b * 0.4;
    float edge = smoothstep(0.0, 0.16, min(x_, 1.0 - x_) + (k - 0.5) * 0.2);
    vec3 w = mix(vec3(0.1, 0.3, 0.29), vec3(0.93, 0.98, 0.97), clamp(smoothstep(0.3, 0.62, k) + dn * 0.004, 0.0, 1.0));
    OUT(air(mix(vec3(0.05, 0.075, 0.05), w, edge) * (uSunCol * (0.35 + 0.65 * max(dot(normalize(vN), uSunDir), 0.0)) + uSky * 1.1 + uFlood * 0.12), 1.0))`,
  hedge: /* glsl */ `
    vec3 n = normalize(vN);
    vec2 q = vUv2 * 0.8;
    vec4 t = textureGrad(uLeaves, vec2(0.5, 0.0) + (0.02 + 0.96 * fract(q)) * 0.5, dFdx(q) * 0.5, dFdy(q) * 0.5);
    float k = t.a * dot(t.rgb, vec3(0.4, 0.5, 0.1));
    n = normalize(n + (vec3(vn(q * 9.0), vn(q * 9.0 + 7.0), vn(q * 9.0 + 3.0)) - 0.5) * 0.7);
    vec3 alb = leafy(vCol.rgb, 0.8) * mix(0.35, 1.75, k) * mix(0.75, 1.15, vn(vW.xz * 0.6));
    vec3 c = lit(snowOn(alb, normalize(vN)), n, 0.03, mix(0.45, 1.0, smoothstep(0.0, 1.0, vW.y)));
    OUT(air(c, 1.0))`,
  leaf: /* glsl */ `
    vec4 t = texture2D(uLeaves, vUv2);
    // (coverage kept as the sprays shrink into the distance, or far trees thin to twigs)
    float lod = max(0.0, log2(max(length(dFdx(vUv2)), length(dFdy(vUv2))) * 1024.0));
    if (t.a * (1.0 + lod * 0.28) < 0.42) discard;
    vec3 n = normalize(vN);
    float r = h1(vId + 1.0);
    vec3 alb = vCol.rgb * t.rgb * 1.5 * mix(vec3(0.8, 0.95, 0.9), vec3(1.04, 1.0, 0.9), r);
    alb = leafy(alb, 1.0);
    float ao = vCol.a;
    alb = mix(alb, vec3(0.7, 0.74, 0.8), uSnow * smoothstep(0.1, 0.6, n.y) * 0.85);
    vec3 v = normalize(vW - cameraPosition);
    // wrapped light round the crown, and the sun glowing through the leaves from behind
    float ndl = dot(n, uSunDir);
    float wrap = clamp(ndl * 0.65 + 0.35, 0.0, 1.0);
    vec3 c = alb * (uSunCol * wrap * mix(0.35, 1.15, ao) + mix(uGnd, uSky, 0.55 + 0.45 * n.y) * ao);
    c += alb * vec3(1.1, 1.1, 0.6) * uSunCol * pow(max(dot(v, uSunDir), 0.0), 3.0) * 0.5 * ao;
    vec3 tp = vec3(0.0, 13.0, 0.0) - vW; float d = length(tp);
    c += alb * vec3(1.0, 0.96, 0.86) * uFlood * (0.3 + 0.7 * max(dot(n, tp / d), 0.0)) / (1.0 + pow(d / 58.0, 3.0)) * ao;
    // (blossom under the city's lamps: lit from below, glowing a little of its own)
    c += alb * uNeon * (vec3(1.0, 0.62, 0.95) * (1.5 - 0.5 * n.y) * 1.7 + vec3(0.5, 0.45, 0.7)) * mix(0.55, 1.0, ao);
    OUT(air(c, 1.0))`,
  win: /* glsl */ `
    vec3 n = normalize(vN);
    vec3 v = normalize(vW - cameraPosition);
    vec2 q = vUv2;
    float seed = h1(vId * 3.7 + floor(vCol.r * 50.0));
    vec3 c;
    if (vCol.a > 0.8) {
      // a lit room behind glass: shelves, people-high shadows, a brighter ceiling
      float sh = 0.55 + 0.45 * vn(vec2(q.x * 2.3 + seed * 40.0, q.y * 3.1));
      float bar = smoothstep(0.04, 0.08, abs(fract(q.x / 1.6) - 0.5) * 1.6 * 0.5 + 0.02);
      c = vCol.rgb * (0.35 + 0.9 * sh) * mix(0.75, 1.3, smoothstep(0.0, 3.0, mod(q.y, 3.4))) * bar * mix(0.6, 0.75, uNight);
    } else {
      // storeys 3.4 m high; bays by style: broad office glass, small flats, tall fins
      float style = vCol.a;
      vec2 bay = style < 0.2 ? vec2(1.7, 3.4) : style < 0.45 ? vec2(2.4, 3.4) : vec2(1.1, 3.4);
      vec2 g = q / bay;
      vec2 cell = floor(g), f = fract(g);
      vec2 lo = style < 0.2 ? vec2(0.06, 0.24) : style < 0.45 ? vec2(0.27, 0.32) : vec2(0.24, 0.1);
      vec2 hi = 1.0 - lo * vec2(1.0, 0.7);
      vec2 fw = fwidth(g) + 1e-4;
      vec2 e = smoothstep(lo - fw, lo + fw, f) * (1.0 - smoothstep(hi - fw, hi + fw, f));
      float win = e.x * e.y;
      float far = smoothstep(0.35, 1.1, max(fw.x, fw.y));
      float area = (hi.x - lo.x) * (hi.y - lo.y);
      win = mix(win, area, far);
      vec3 base = mix(vCol.rgb * mix(0.75, 1.0, uNeon) , vCol.rgb * 0.5 + 0.12, (1.0 - uNeon) * 0.4);
      c = lit(base * (0.85 + 0.3 * h1(cell.y * 0.31 + seed * 9.0)), n, 0.25, mix(0.55, 1.0, smoothstep(0.0, 14.0, vW.y)));
      // by day the glass is the sky, each pane set a hair differently
      if (uNight < 0.98) {
      vec3 pn = normalize(n + (vec3(h2(cell + 1.0), h2(cell + 5.0), h2(cell + 9.0)) - 0.5) * 0.05 * (1.0 - far));
      vec3 r = reflect(v, pn);
      float fr = 0.12 + 0.88 * pow(1.0 - min(abs(dot(v, pn)), 1.0), 4.0);
      vec3 skyC = mix(uFogCol * 1.05, uZen, smoothstep(-0.05, 0.7, r.y)) * mix(0.8, 1.15, vn(r.xz * 5.0 + r.y * 3.0));
      vec3 glass = mix(vCol.rgb * vec3(0.16, 0.22, 0.27), skyC, clamp(0.35 + fr, 0.0, 1.0));
      glass += uSunCol * pow(max(dot(r, uSunDir), 0.0), 260.0) * 6.0;
      c = mix(c, glass, win * (1.0 - uNight * 0.75));
      } else c = mix(c, uZen * 0.6 + uFogCol * 0.5, win * 0.25);
      // after dark: rooms lit warm and cool, whole floors on in the offices, some with the blinds half down
      float hc = h2(cell + seed * 71.0);
      float flo = h2(vec2(cell.y, seed * 31.0));
      // (offices light by the run of a few bays, flats one by one)
      float run_ = h2(vec2(floor(cell.x / 4.0), cell.y) + seed * 19.0);
      float on = style < 0.2 ? step(0.62, run_ * 0.6 + flo * 0.4 + hc * 0.12) : step(0.68, hc);
      float dens = 0.3;
      vec3 wc = mix(vec3(1.0, 0.68, 0.36), vec3(0.62, 0.82, 1.0), step(0.62, h2(cell * 0.7 + seed * 13.0)));
      wc = mix(wc, mix(MAGE, CYAN, step(0.5, hc)), step(0.93, h2(cell + 3.3)) * uNeon);
      float br = h2(cell + 17.0);
      float room = (0.16 + 1.1 * br * br) * (0.7 + 0.5 * f.y) * step(f.y, 1.0 - 0.5 * step(0.7, h2(cell + 23.0)));
      vec3 lamp = mix(wc * on * room * win, vec3(0.95, 0.75, 0.62) * dens * area * 0.5, far);
      c += lamp * uNight * 0.95;
    }
    OUT(air(c, 1.0))`,
  wall: /* glsl */ `
    // a facade: storeys of 3.43 m, bays of 3 m, tiles of seven by four
    vec3 n = normalize(vN);
    float kind = floor(vCol.a * 8.0 + 0.5);
    vec2 g = vUv2 / vec2(3.0, 3.4285714);
    vec2 cell = floor(g);
    vec3 at = vec3(vUv2 / vec2(12.0, 24.0), kind);
    vec3 t = texture(uWalls, at).rgb;
    vec3 rooms = texture(uRooms, at).rgb;
    float h = h2(cell + vec2(vId * 0.173, vId * 0.391));
    float h3 = h2(cell * 1.7 + vId * 0.231 + 4.0);
    // (offices light by the run, clubs and shops are mostly open, flats one by one)
    float runs = h2(vec2(floor(cell.x / 3.0), cell.y) + vId * 0.117);
    float p = kind < 0.5 ? h : kind < 1.5 ? runs * 0.75 + h * 0.25 : kind > 3.5 && kind < 4.5 ? h * 0.75 : kind > 5.5 ? h * 0.45 : h;
    float on = smoothstep(0.43, 0.41, p);
    vec2 fw = fwidth(g);
    on = mix(on, 0.4, smoothstep(0.5, 1.5, max(fw.x, fw.y)));
    vec3 hue = mix(vec3(1.25, 0.86, 0.5), vec3(0.72, 0.98, 1.3), step(0.7, h3));
    hue = mix(hue, mix(MAGE * 1.7, CYAN * 1.5, step(0.94, h3)), step(0.88, h3));
    if (kind > 3.5) hue = vec3(1.15);
    // (somebody's television)
    float tv = step(0.965, h) + step(0.4, p) * step(p, 0.415);
    float br = 0.55 + 1.5 * h3 * h3;
    rooms *= rooms * 0.7 + 0.5;
    float hy = max(vW.y, 0.0);
    // the wall in the glow of the street, strongest low down, cyan on one side and magenta on the other
    vec3 ne = mix(CYAN, MAGE, smoothstep(-0.8, 0.8, sin(vW.x * 0.03 + 1.0) * 0.6 + n.x * 0.7 + n.z * 0.4));
    vec3 c = t * t * 1.4 + t * 0.35;
    c *= vCol.rgb * (0.95 + ne * (0.6 + 3.2 * exp(-hy / 17.0)) + vec3(0.5, 0.42, 0.8) * exp(-hy / 90.0));
    c += rooms * hue * on * br * 3.4;
    c += rooms * vec3(0.35, 0.6, 1.4) * tv * (0.6 + 0.6 * vn(vec2(uT * 5.0, h * 90.0)));
    // wet glass and steel catching the lights across the street
    vec3 v = normalize(vW - cameraPosition);
    float fr = pow(1.0 - min(abs(dot(v, n)), 1.0), 4.0);
    c += (uFogCol * 1.5 + ne * 0.12) * fr * (0.4 + 0.6 * uWet);
    vec3 sc = uScorer < 0.0 ? vec3(0.05, 0.35, 1.0) : vec3(1.0, 0.34, 0.04);
    c += t * sc * abs(uScorer) * 2.2 * step(0.5, fract(uT * 3.0 - hy * 0.03));
    OUT(air(c, 1.0))`,
  halo: /* glsl */ `
    // a sign's light on the wall behind it
    float d = length(vUv2 - 0.5) * 2.0;
    float k = max(0.0, 1.0 - d);
    gl_FragColor = vec4(vCol.rgb * k * k * 0.42, 1.0);`,
  flow: /* glsl */ `
    // traffic too far off to be cars: lamps running along a line, white coming and red going
    float dir = vCol.a < 0.5 ? 1.0 : -1.0;
    float x = vUv2.x + uT * (dir > 0.0 ? 21.0 : -17.0);
    float cell = floor(x / 7.0);
    float f = fract(x / 7.0) - 0.5;
    float has = step(0.38, h1(cell * 0.713 + dir));
    float lod = smoothstep(1.0, 6.0, fwidth(vUv2.x));
    float lamp = smoothstep(0.1, 0.02, abs(f)) * smoothstep(0.32, 0.12, abs(abs(vUv2.y - 0.5) - 0.28)) + 0.18 * smoothstep(0.5, 0.0, abs(f - 0.12 * dir));
    lamp = mix(lamp * has, 0.13, lod);
    vec3 c = (dir > 0.0 ? vec3(1.0, 0.9, 0.72) : vec3(1.0, 0.06, 0.03)) * lamp * 4.5 + vec3(0.012, 0.012, 0.02);
    OUT(air(c, 0.6))`,
  glow: /* glsl */ `
    clearView();
    float a = vCol.a;
    // (tubes breathe; now and then one stutters)
    float k = 0.92 + 0.08 * sin(uT * 2.0 + vId * 2.1 + vUv2.x * 0.2);
    k *= 1.0 - 0.7 * step(0.985, h2(vec2(vId * 0.37, floor(uT * 9.0)))) * step(0.8, h1(vId + 9.0));
    vec3 c = vCol.rgb * (0.18 + a * mix(1.2, 4.6, uNight)) * k;
    // a goal: every tube in the city beats in the scorer's colour
    vec3 sc = uScorer < 0.0 ? vec3(0.05, 0.35, 1.0) : vec3(1.0, 0.34, 0.04);
    c = mix(c, sc * (0.4 + 4.2 * step(0.5, fract(uT * 3.0 - length(vW.xz) * 0.02))) * (0.3 + a), abs(uScorer) * uNeon * 0.8);
    OUT(air(c, 0.5))`,
  lamp: /* glsl */ `
    float d = length(vUv2 - 0.5) * 2.0;
    vec3 c = mix(vec3(0.62, 0.66, 0.7), vec3(9.0, 9.0, 8.6) * (1.0 - 0.45 * d), clamp(uFlood * 4.0, 0.0, 1.0));
    OUT(c)`,
  sign: /* glsl */ `
    vec3 t = texture2D(uSigns, vUv2).rgb;
    float r = h1(vId * 7.3 + floor(vUv2.x * 8.0));
    float fl = 1.0 - 0.75 * step(0.82, r) * step(0.9, h2(vec2(floor(uT * 12.0), r)));
    vec3 c = t * (1.2 + 1.3 * smoothstep(0.35, 0.95, max(t.r, max(t.g, t.b)))) * fl;
    // (outside the city: painted boards in the light of day, lamps on them after dark)
    if (uNeon < 0.01) c = t * (uSunCol * (0.25 + 0.75 * max(dot(normalize(vN), uSunDir), 0.0)) + uSky + vec3(1.0, 0.85, 0.65) * uNight * 0.75);
    OUT(air(c, 0.6))`,
  cloth: /* glsl */ `
    clearView();
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    vec2 q = vUv2;
    float side = step(0.5, vCol.r);
    vec3 alb = vCol.rgb * 0.62;
    vec3 deep = alb * 0.45;
    // a bolt in the middle, bars top and bottom (both faces read the right way round)
    vec2 e = vec2(gl_FrontFacing ? q.x : 1.0 - q.x, q.y);
    float bolt = smoothstep(0.47, 0.53, texture2D(uRoad, vec2(e.x, 0.5 + (1.0 - clamp((e.y - 0.38) / 0.3, 0.0, 1.0)) * -0.0 + clamp((e.y - 0.36) / 0.3, 0.0, 1.0) * 0.5)).g) * step(0.36, e.y) * step(e.y, 0.66);
    float bars = step(0.86, e.y) * step(e.y, 0.9) + step(0.12, e.y) * step(e.y, 0.16) + step(0.05, e.y) * step(e.y, 0.075);
    float slash = step(0.0, sin((e.x * 1.0 + e.y * 5.0) * 6.28318 * 2.0)) * step(0.18, e.y) * step(e.y, 0.3);
    alb = mix(alb, deep, step(0.7, e.y) * step(e.y, 0.84) * 0.6);
    alb = mix(alb, deep, slash * 0.55);
    alb = mix(alb, vec3(0.86, 0.88, 0.9), clamp(bolt + bars, 0.0, 1.0));
    vec3 c = lit(alb, n, 0.05, 1.0) + alb * uSunCol * max(dot(-n, uSunDir), 0.0) * 0.35;
    OUT(air(c, 1.0))`,
  screen: /* glsl */ `
    vec3 t = texture2D(uScreen, vUv2).rgb;
    OUT(t * mix(1.15, 1.7, uNight))`,
  video: /* glsl */ `
    // the city's big screens: a sun over a running grid, a wall of sound, a name in lights, turn about
    vec2 q = vUv2;
    vec2 px = floor(q * vec2(196.0, 112.0));
    vec2 u = (px + 0.5) / vec2(196.0, 112.0);
    float cyc = mod(uT * 0.125 + vId * 0.37, 3.0);
    vec3 c = vec3(0.0);
    if (cyc < 1.0) {
      vec2 p = (u - vec2(0.5, 0.42)) * vec2(1.75, 1.0);
      c = mix(vec3(0.16, 0.0, 0.3), vec3(0.95, 0.1, 0.45), smoothstep(0.75, 0.0, abs(p.y - 0.05)));
      float s = length(p - vec2(0.0, 0.16));
      float bars = step(0.35, fract((p.y - 0.16) * 14.0 + 0.2)) + step(0.22, p.y);
      c = mix(c, mix(vec3(1.0, 0.2, 0.5), vec3(1.0, 0.85, 0.25), smoothstep(-0.12, 0.42, p.y)), step(s, 0.3) * min(bars, 1.0));
      if (p.y < 0.0) {
        float z = 0.18 / (-p.y + 0.02);
        float gx = abs(fract(p.x * z * 2.2) - 0.5), gy = abs(fract(z * 1.4 + uT * 1.2) - 0.5);
        c = mix(vec3(0.04, 0.0, 0.14), vec3(0.1, 0.9, 1.0), max(smoothstep(0.42, 0.5, gx), smoothstep(0.4, 0.5, gy)) * smoothstep(0.0, 0.1, -p.y));
      }
    } else if (cyc < 2.0) {
      float b = floor(u.x * 28.0);
      float h = 0.12 + 0.78 * pow(vn(vec2(b * 0.7, uT * 3.2)), 1.4) * (0.6 + 0.4 * sin(uT * 4.0 + b));
      float on = step(abs(u.y - 0.5) * 2.0, h) * step(0.18, fract(u.x * 28.0)) * step(0.3, fract(u.y * 26.0));
      c = mix(vec3(0.01, 0.02, 0.07), mix(CYAN, MAGE, u.x), on);
    } else {
      // (a sign off the atlas, blown up, sliding through)
      vec2 s = vec2(fract(u.x * 1.0 + 0.0), u.y);
      float row = 1.0 + mod(floor(vId), 2.0) * 1.0;
      c = texture2D(uSigns, vec2(mod(vId, 4.0) * 0.25, 0.5 - (row + 1.0) * 0.125) + s * vec2(0.25, 0.125)).rgb * 1.25;
      c += vec3(0.1, 0.3, 0.6) * smoothstep(0.05, 0.0, abs(fract(u.x * 0.5 - uT * 0.35) - 0.5));
    }
    vec3 sc = uScorer < 0.0 ? vec3(0.05, 0.35, 1.0) : vec3(1.0, 0.34, 0.04);
    if (abs(uScorer) > 0.5) {
      // (the word GOAL off the signs, in the scorer's colour)
      vec3 gl = texture2D(uSigns, vec2(0.25, 0.0) + (0.06 + u * 0.88) * vec2(0.25, 0.125)).rgb;
      float beat = step(0.5, fract(uT * 2.4));
      c = mix(sc * (0.35 + 0.5 * beat), vec3(1.0), smoothstep(0.35, 0.8, max(gl.r, gl.g)));
    }
    vec2 f = fract(q * vec2(196.0, 112.0)) - 0.5;
    float near = 1.0 - smoothstep(0.3, 0.9, fwidth(q.x) * 196.0);
    c *= mix(1.0, 1.35 * smoothstep(0.52, 0.3, max(abs(f.x), abs(f.y))), near);
    OUT(air(c * 1.35, 0.5))`,
  people: /* glsl */ `
    vec3 n = normalize(vN);
    float r = h1(vId * 1.7 + 2.0), r2 = h1(vId * 2.9 + 11.0);
    vec3 team = mix(vec3(0.03, 0.16, 0.85), vec3(0.95, 0.24, 0.02), step(vW.z, 0.0));
    vec3 sh = r < 0.52 ? team : r < 0.7 ? vec3(0.72, 0.73, 0.75) : r < 0.82 ? vec3(0.05, 0.055, 0.07) : vec3(h1(r2 * 7.0), h1(r2 * 13.0), h1(r2 * 23.0)) * 0.6;
    // (the temple's are eggs, in the team's colour, white, and something between)
    bool egg = vCol.a > 0.6 && vCol.a < 0.8;
    if (egg) sh = r < (uMist > 0.0 ? 0.47 : 0.4) ? team : r < (uMist > 0.0 ? 0.76 : 0.7) ? (uMist > 0.0 ? vec3(0.82, 0.6, 0.74) : vec3(0.78, 0.76, 0.78)) : uMist > 0.0 ? (team.b > team.r ? vec3(0.26, 0.5, 0.74) : vec3(0.85, 0.36, 0.13)) : r < 0.9 ? (team.b > team.r ? vec3(0.24, 0.52, 0.9) : vec3(0.95, 0.5, 0.14)) : mix(team, vec3(0.5, 0.75, 0.72), 0.75);
    vec3 alb = mix(vCol.rgb * mix(0.4, 1.15, r2), sh, step(0.5, vCol.a));
    vec3 c = lit(alb, n, egg ? 0.3 : 0.03, 0.9) + (egg ? sh * 0.16 : vec3(0.0));
    if (vCol.a > 0.2 && vCol.a < 0.4) {
      // light sticks, in every other hand or so
      if (r2 > 0.55) discard;
      c = team * (2.2 + 2.0 * uEx) + 0.25;
    }
    OUT(air(c, 1.0))`,
};

/** Chromebook mode's: a picture looked up and lit by what the corners worked out */
const FLAT = 'gl_FragColor = vec4(vL * vF.a + vF.rgb, 1.0);';
const FRAG_LEAN: Record<string, string> = {
  hedge: /* glsl */ `
    vec4 t = texture2D(uLeaves, vec2(0.52, 0.02) + 0.46 * abs(fract(vUv2 * 0.4) * 2.0 - 1.0));
    OUT(air(vL * mix(0.35, 1.75, t.a * dot(t.rgb, vec3(0.4, 0.5, 0.1))), 1.0))`,
  leaf: /* glsl */ `
    vec4 t = texture2D(uLeaves, vUv2, -0.7);
    if (t.a < 0.36) discard;
    OUT(air(mix(t.rgb * vL, vCol.rgb, vCol.a), 1.0))`,
  wall: /* glsl */ `
    float kind = floor(vCol.a * 8.0 + 0.5);
    vec2 g = vUv2 / vec2(3.0, 3.4285714);
    vec4 t = texture(uWalls, vec3(vUv2 / vec2(12.0, 24.0), kind));
    float h = h2(floor(g) + vec2(vId * 0.173, vId * 0.391));
    vec2 fw = fwidth(g);
    float on = mix(step(h, kind > 5.5 ? 0.85 : kind > 3.5 ? 0.55 : 0.4), 0.42, smoothstep(0.5, 1.5, max(fw.x, fw.y)));
    float hc = fract(h * 57.3);
    vec3 hue = hc < 0.62 ? vec3(1.25, 0.66, 0.26) : hc < 0.86 ? vec3(0.5, 0.85, 1.3) : kind > 3.5 ? vec3(1.5, 0.3, 0.8) : vec3(1.2, 1.0, 0.8);
    float hy = max(vW.y, 0.0);
    vec3 c = (t.rgb * t.rgb * 1.4 + t.rgb * 0.35) * vCol.rgb * (vec3(1.25, 1.15, 1.5) + vL * 1.5 * exp(-hy / 17.0));
    c += hue * (t.a * t.a * on * (0.6 + 1.2 * hc * hc) * 2.2);
    OUT(air(c, 1.0))`,
  win: /* glsl */ `
    // (the park's far skyline: storeys of glass, the sky in it by day, rooms lit by night)
    vec3 n = normalize(vN);
    float style = vCol.a;
    vec2 g = vUv2 / (style < 0.2 ? vec2(1.7, 3.4) : style < 0.45 ? vec2(2.4, 3.4) : vec2(1.1, 3.4));
    vec2 f = abs(fract(g) - 0.5), fw = fwidth(g) + 1e-4;
    float far = smoothstep(0.35, 1.1, max(fw.x, fw.y));
    float win = mix(smoothstep(0.4, 0.36, f.x) * smoothstep(0.38, 0.34, f.y), 0.55, far);
    float h = h2(floor(g) + vId * 3.7);
    vec3 c = vCol.rgb * vL;
    vec3 r = reflect(normalize(vW - cameraPosition), n);
    vec3 glass = mix(uFogCol * 1.05, uZen, smoothstep(-0.05, 0.7, r.y)) * (0.75 + 0.25 * h);
    c = mix(c, mix(vCol.rgb * 0.2, glass, 0.55), win * (1.0 - uNight * 0.75));
    c += mix(vec3(1.0, 0.68, 0.36), vec3(0.62, 0.82, 1.0), step(0.7, fract(h * 31.0))) * mix(step(0.68, h), 0.3, far) * win * uNight * 0.6;
    OUT(air(c, 1.0))`,
};

// (all of them in one, by what each triangle is, so a whole city is one thing to draw)
FRAG_LEAN.flat = `clearView();
  if (vKind < 0.5) { gl_FragColor = vec4(vL * stoneAt(vCol.a, vW, vN) * wildAt(vCol.a, vW, vN) * vF.a + vF.rgb, 1.0); }
  else if (vKind < 2.5 || (vKind > 8.5 && vKind < 9.5)) { ${FLAT} }
  else if (vKind < 3.5) { ${FRAG_LEAN.wall}; }
  else if (vKind < 4.5) { ${FRAG.sign}; }
  else if (vKind < 5.5) { ${FRAG.screen}; }
  else if (vKind < 6.5) { ${FRAG.flow}; }
  else if (vKind < 7.5) { ${FRAG_LEAN.hedge}; }
  else if (vKind > 9.5) { ${FRAG.fall}; }
  else { ${FRAG_LEAN.win}; }`;

/** colour writes for the ground's shade map */
const SHADE_VERT = /* glsl */ `
uniform vec2 uLean; varying vec2 vUv2;
void main(){
  vUv2 = uv;
  #ifdef USE_INSTANCING
  vec4 w = instanceMatrix * vec4(position, 1.0);
  #else
  vec4 w = vec4(position, 1.0);
  #endif
  vec2 g = w.xy - uLean * max(w.z, 0.0);
  gl_Position = vec4(g / ${SHADE_SPAN.toFixed(1)}, 0.0, 1.0);
}`;

export const GLSL_CITY = /* glsl */ `
// the city's mirror: the view of it from mid-pitch, corrected to walls a box b away (half sizes, m)
vec3 cityIn(vec3 b, vec3 w, vec3 r, float lod){
  vec3 t = (b * sign(r) - w) / (sign(r) * max(abs(r), 1e-3));
  vec3 q = w + r * min(t.x, min(t.y, t.z)) - vec3(0.0, 2.5, 0.0);
  return textureLod(uCity, q, lod).rgb;
}
vec3 cityAt(vec3 w, vec3 r, float lod){ return cityIn(vec3(70.0, 74.0, 90.0), w, r, lod); }`;

const GLSL_OCT = /* glsl */ `
float octD(vec2 p){ p = abs(p); return max(max(p.x - 40.96, p.y - 51.2), (p.x + p.y - 80.64) * 0.7071); }
${GLSL_CITY}`;

/** the park's ground: stone paving round the walls, gravel paths, mown lawns running out to the meadow */
const GROUND_PARK = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  float side = step(0.0, P.y);
  float r = length(P);
  // the lawn: mown in broad stripes, clover and daisies in it
  float nb = vn(P * 0.05), nm = vn(P * 0.35), nf = vn(P * 2.1);
  vec3 lawn = mix(vec3(0.052, 0.135, 0.018), vec3(0.1, 0.2, 0.03), nb * 0.65 + nm * 0.35);
  float st = smoothstep(-0.06, 0.06, sin((P.x * 0.6 + P.y * 0.8) * 0.785));
  lawn *= mix(0.86, 1.12, st) * (0.84 + 0.32 * nf * (1.0 - smoothstep(0.4, 1.5, fw)) + 0.16 * smoothstep(0.4, 1.5, fw));
  float dais = step(0.985, h2(floor(P * 5.0))) * step(0.52, nb) * (1.0 - smoothstep(0.08, 0.2, fw));
  lawn = mix(lawn, vec3(0.75, 0.75, 0.68), dais);
  lawn = mix(lawn, vec3(0.07, 0.13, 0.03), smoothstep(150.0, 260.0, r));
  // paths: out from the middle of each side, and a loop round the whole park
  float loop = abs(length(P * vec2(1.0, 0.94)) - 108.0) - 2.2;
  float path = min(min(abs(P.y) - 3.0, abs(P.x) - 3.8), loop);
  path = max(path, r - 230.0);
  vec2 ap = abs(P);
  path = min(path, max(abs(ap.x - ap.y + 10.0) * 0.7071 - 1.8, 0.0 - o));
  float pk = smoothstep(0.12, -0.12, path);
  vec3 gravel = vec3(0.47, 0.4, 0.3) * (0.8 + 0.3 * vn(P * 6.0) * (1.0 - smoothstep(0.15, 0.6, fw)) + 0.12 * nm);
  gravel *= mix(0.72, 1.0, smoothstep(0.0, -0.5, path));
  vec3 alb = mix(lawn, gravel, pk);
  // the paving: big pale flags, joints between them, a band in the team's colour along the wall
  float pave = smoothstep(11.3, 11.15, o);
  vec2 g = P / 1.2;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 f = abs(fract(g) - 0.5);
  float jw = 0.012 + fw * 0.6;
  float joint = smoothstep(0.5 - jw * 1.6, 0.5 - jw * 0.4, max(f.x, f.y)) * (1.0 - smoothstep(0.25, 0.9, fw));
  vec3 stone = mix(vec3(0.5, 0.47, 0.41), vec3(0.6, 0.57, 0.5), h2(floor(g))) * (0.86 + 0.2 * nm);
  stone *= 1.0 - 0.45 * joint;
  vec3 team = mix(vec3(0.03, 0.16, 0.72), vec3(0.86, 0.24, 0.02), side);
  float band = smoothstep(0.05, -0.05, abs(o - 1.5) - 0.45);
  stone = mix(stone, team * (0.8 + 0.3 * nm), band * 0.85);
  stone = mix(stone, vec3(0.32, 0.29, 0.25), smoothstep(0.14, 0.1, abs(o - 11.0)) );
  alb = mix(alb, stone, pave);
  alb = mix(alb, vec3(0.72, 0.76, 0.82) * (0.88 + 0.16 * nm), uSnow * mix(0.94, 0.55, pave));
  alb *= mix(1.0, 0.62, uWet * (1.0 - uSnow));
  vec4 sh = max(abs(P.x), abs(P.y)) < ${(SHADE_SPAN - 1).toFixed(1)} ? texture2D(uShade, P / ${(SHADE_SPAN * 2).toFixed(1)} + 0.5) : vec4(0.0);
  vec3 L = uSunCol * max(uSunDir.y, 0.0) * (1.0 - sh.r * 0.88) + uSky * (1.0 - 0.3 * sh.r) + uFlood * vec3(1.0, 0.97, 0.9) * 0.6 / (1.0 + pow(r / 62.0, 4.0));
  L += vec3(1.0, 0.66, 0.34) * sh.g * uNight * 1.5;
  vec3 c = alb * L;
  vec3 v = normalize(vW - cameraPosition);
  c += mix(uFogCol, uZen, 0.3) * pow(1.0 - max(-v.y, 0.0), 5.0) * uWet * (0.1 + 0.4 * max(pave, pk));
  OUT(air(c, 1.0))`;

/** the city's: a lit deck round the ground, then wet streets, everything mirrored in them */
const GROUND_TOKYO = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  float side = step(0.0, P.y);
  float nm = vn(P * 0.3), nf = vn(P * 3.0), nb = vn(P * 0.06);
  vec3 alb = vec3(0.02, 0.022, 0.03) * (0.7 + 0.6 * nm) * (0.85 + 0.3 * nf);
  vec3 em = vec3(0.0);
  vec3 team = mix(vec3(0.04, 0.35, 1.0), vec3(1.0, 0.32, 0.03), side);
  float deck = smoothstep(14.05, 13.95, o);
  // the deck: dark plates 2.4 m across, seams, and lines of light let into it
  vec2 g = P / 2.4;
  vec2 f = abs(fract(g) - 0.5);
  float seam = smoothstep(0.485 - fw * 0.4, 0.5, max(f.x, f.y)) * (1.0 - smoothstep(0.4, 1.4, fw));
  vec3 plate = mix(vec3(0.03, 0.034, 0.048), vec3(0.05, 0.055, 0.075), h2(floor(g))) * (0.8 + 0.4 * nm);
  plate *= 1.0 - 0.7 * seam;
  alb = mix(alb, plate, deck);
  float aa = fw * 0.7;
  float l1 = smoothstep(0.09 + aa, 0.09 - aa, abs(o - 13.7)), l2 = smoothstep(0.07 + aa, 0.07 - aa, abs(o - 4.2));
  float run = 0.45 + 1.6 * pow(0.5 + 0.5 * sin(atan(P.y, P.x) * 10.0 - uT * 2.6), 6.0);
  em += team * (l1 * 2.2 + l2 * 1.2 * run);
  // the streets: lane paint, crossings opposite each gate
  float st = 1.0 - deck;
  float cross_ = step(abs(P.x), 9.0) * smoothstep(16.0, 16.1, o) * smoothstep(20.1, 20.0, o) * step(0.5, fract(P.x / 1.5));
  float lane = step(abs(fract(P.y / 6.0) - 0.5), 0.25) * smoothstep(0.1 + aa, 0.1 - aa, abs(abs(P.x) - 62.0)) * step(o, 60.0);
  alb = mix(alb, vec3(0.36, 0.37, 0.4) * (0.55 + 0.45 * nf), st * max(cross_, lane) * 0.8);
  alb = mix(alb, vec3(0.6, 0.62, 0.72), uSnow * 0.85);
  vec4 sh = max(abs(P.x), abs(P.y)) < ${(SHADE_SPAN - 1).toFixed(1)} ? texture2D(uShade, P / ${(SHADE_SPAN * 2).toFixed(1)} + 0.5) : vec4(0.0);
  vec3 c = lit(alb, vec3(0.0, 1.0, 0.0), 0.0, 1.0) + alb * vec3(1.0, 0.45, 0.75) * sh.g * 5.0;
  // wet: puddles in the low places, the rest a soft sheen
  vec3 v = normalize(vW - cameraPosition);
  float pud = smoothstep(0.5, 0.62, nb * 0.6 + nm * 0.4 + uWet * 0.12) * (1.0 - deck * 0.6);
  vec3 n = normalize(vec3((vn(P * 1.3 + uT * 0.4 * uWet) - 0.5) * 0.05, 1.0, (vn(P * 1.3 + 9.0) - 0.5) * 0.05));
  vec3 r = reflect(v, n);
  float fr = 0.04 + 0.55 * pow(1.0 - max(-v.y, 0.0), 4.5);
  vec3 mir = uCityOn > 0.5 ? cityAt(vW, r, mix(2.6, 0.5, pud)) * 0.7 : uFogCol;
  c += mir * fr * mix(0.25, 1.0, pud) * (1.0 - uSnow * 0.85);
  OUT(air(c + em, 1.0))`;

function shader(name: string, defs: Record<string, string> = {}, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  const lean = chromebook();
  const ground = name.startsWith('ground');
  const defines: Record<string, string> = { ...defs };
  if (lean) defines.BB_LEAN = defines.BB_GRADE = '';
  if (lean && !ground) {
    defines.W_LEAN = '';
    defines.W_AIR = ['sign', 'flow', 'video'].includes(name) ? '0.6' : '1.0';
  }
  const body = name === 'ground_miami' ? GROUND_MIAMI.replace(/SPAN2/g, (SHADE_SPAN * 2).toFixed(1)).replace(/SPAN1/g, (SHADE_SPAN - 1).toFixed(1)) : name === 'ground_jungle' || name === 'ground_temple' || name === 'ground_coliseum' ? (name === 'ground_temple' ? GROUND_TEMPLE : name === 'ground_coliseum' ? GROUND_COLISEUM : GROUND_JUNGLE).replace(/SPAN2/g, (SHADE_SPAN * 2).toFixed(1)).replace(/SPAN1/g, (SHADE_SPAN - 1).toFixed(1)) : name === 'ground_reef' ? GROUND_REEF.replace(/SPAN2/g, (SHADE_SPAN * 2).toFixed(1)) : name === 'ground_park' ? (lean ? GROUND_PARK_LEAN : GROUND_PARK) : name === 'ground_tokyo' ? (lean ? GROUND_TOKYO_LEAN : GROUND_TOKYO) : ((lean && FRAG_LEAN[name]) || FRAG[name]);
  return new THREE.ShaderMaterial({ name: 'world-' + name, uniforms: U, defines, vertexShader: VERT, fragmentShader: `${COMMON}${ground ? GLSL_OCT : ''}${name === 'ground_jungle' ? RIVER_GLSL : name === 'ground_miami' ? MIAMI_GLSL : ''}\nvoid main(){ ${body} ${TAIL} }`, ...extra });
}

const MATS = new Map<string, THREE.ShaderMaterial>();
const DEFS: Record<string, string> = { leaf: 'W_LEAF', cloth: 'W_CLOTH', people: 'W_PEOPLE', flat: 'W_FLAT', weed: 'W_WEED' };
/** what a surface is drawn with; `clear`: what stands between an outside camera and the pitch left out */
function material(name: string, clear = false): THREE.ShaderMaterial {
  const key = name + (clear ? '|clear' : '');
  let m = MATS.get(key);
  if (!m) {
    const nm = FRAG[name] || FRAG_LEAN[name] ? name : 'solid';
    const defs: Record<string, string> = DEFS[nm] ? { [DEFS[nm]]: '' } : {};
    if (clear) defs.W_CLEAR = '';
    m = shader(nm, defs, nm === 'halo' ? { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : { side: nm === 'leaf' || nm === 'cloth' ? THREE.DoubleSide : THREE.FrontSide });
    MATS.set(key, m);
  }
  return m;
}

/** Chromebook mode's grounds: the same places from two looks at the noise tile, no working out of light on
 * what is flat anyway */
const GROUND_LEAN_AIR = /* glsl */ `
  vec3 q_ = vW - cameraPosition;
  float d_ = length(q_);
  float f_ = min(1.0 - exp(-d_ * uHaze), 0.96);
  vec3 out_ = mix(c, uFogCol + mix(MAGE, CYAN, 0.5 + 0.5 * sin(vW.x * 0.02)) * uNeon * 0.12, f_);
  OUT(out_)`;
const GROUND_TOKYO_LEAN = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  vec4 nz = texture2D(uNoise, P / 106.0);
  float nm = nz.r;
  vec3 team = P.y < 0.0 ? vec3(0.04, 0.35, 1.0) : vec3(1.0, 0.32, 0.03);
  float deck = step(o, 14.0);
  vec2 f = abs(fract(P / 2.4) - 0.5);
  float seam = smoothstep(0.485 - fw * 0.4, 0.5, max(f.x, f.y)) * (1.0 - smoothstep(0.4, 1.4, fw));
  vec3 alb = mix(vec3(0.02, 0.022, 0.03), vec3(0.04, 0.045, 0.062) * (1.0 - 0.7 * seam), deck) * (0.7 + 0.6 * nm);
  float aa = fw * 0.7;
  float l1 = smoothstep(0.09 + aa, 0.09 - aa, abs(o - 13.7)), l2 = smoothstep(0.07 + aa, 0.07 - aa, abs(o - 4.2));
  float run = 0.5 + 0.5 * sin((P.x + P.y) * 0.16 - uT * 2.6);
  vec3 em = team * (l1 * 1.4 + l2 * (0.4 + 1.0 * run * run));
  float cross_ = step(abs(P.x), 9.0) * step(16.0, o) * step(o, 20.0) * step(0.5, fract(P.x / 1.5));
  alb = mix(alb, vec3(0.28, 0.29, 0.31), cross_ * 0.8);
  alb = mix(alb, vec3(0.6, 0.62, 0.72), uSnow * 0.85);
  float r2 = dot(P, P) / 3844.0;
  vec3 c = alb * (uSky + vec3(0.75, 0.35, 0.95) * uNeon * 1.3 + uFlood * 0.55 / (1.0 + r2 * r2));
  if (o < 50.0) c += alb * vec3(1.0, 0.45, 0.75) * texture2D(uShade, P / ${(SHADE_SPAN * 2).toFixed(1)} + 0.5).g * 5.0;
  vec3 v = normalize(vW - cameraPosition);
  float pud = smoothstep(0.5, 0.62, nz.g * 0.6 + nm * 0.4 + uWet * 0.12) * (1.0 - deck * 0.6);
  float g_ = 1.0 + min(v.y, 0.0);
  g_ *= g_;
  c += cityAt(vW, reflect(v, vec3(0.0, 1.0, 0.0)), mix(2.6, 0.5, pud)) * uCityOn * (0.03 + 0.4 * g_ * g_) * mix(0.25, 1.0, pud) * (1.0 - uSnow * 0.85);
  c += em;
  ${GROUND_LEAN_AIR}`;
const GROUND_PARK_LEAN = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  float r = length(P);
  vec4 nz = texture2D(uNoise, P / 200.0), ng = texture2D(uNoise, P / 13.0);
  vec3 lawn = mix(vec3(0.052, 0.135, 0.018), vec3(0.1, 0.2, 0.03), nz.r * 0.65 + ng.r * 0.35);
  lawn *= mix(0.86, 1.12, smoothstep(-0.06, 0.06, sin((P.x * 0.6 + P.y * 0.8) * 0.785))) * (0.88 + 0.24 * ng.g);
  lawn = mix(lawn, vec3(0.07, 0.13, 0.03), smoothstep(150.0, 260.0, r));
  float loop = abs(length(P * vec2(1.0, 0.94)) - 108.0) - 2.2;
  float path = max(min(min(abs(P.y) - 3.0, abs(P.x) - 3.8), loop), r - 230.0);
  vec2 ap = abs(P);
  path = min(path, max(abs(ap.x - ap.y + 10.0) * 0.7071 - 1.8, 0.0 - o));
  float pk = smoothstep(0.12, -0.12, path);
  vec3 alb = mix(lawn, vec3(0.47, 0.4, 0.3) * (0.8 + 0.4 * ng.b) * mix(0.72, 1.0, smoothstep(0.0, -0.5, path)), pk);
  float pave = smoothstep(11.3, 11.15, o);
  vec2 g = P / 1.2;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 f = abs(fract(g) - 0.5);
  float jw = 0.012 + fw * 0.6;
  float joint = smoothstep(0.5 - jw * 1.6, 0.5 - jw * 0.4, max(f.x, f.y)) * (1.0 - smoothstep(0.25, 0.9, fw));
  vec3 stone = vec3(0.55, 0.52, 0.455) * (0.84 + 0.26 * ng.r) * (1.0 - 0.45 * joint);
  stone = mix(stone, (P.y < 0.0 ? vec3(0.03, 0.16, 0.72) : vec3(0.86, 0.24, 0.02)) * (0.8 + 0.3 * ng.r), smoothstep(0.05, -0.05, abs(o - 1.5) - 0.45) * 0.85);
  alb = mix(alb, stone, pave);
  alb = mix(alb, vec3(0.72, 0.76, 0.82) * (0.88 + 0.16 * ng.r), uSnow * mix(0.94, 0.55, pave));
  alb *= mix(1.0, 0.62, uWet * (1.0 - uSnow));
  vec2 sh = max(ap.x, ap.y) < ${(SHADE_SPAN - 1).toFixed(1)} ? texture2D(uShade, P / ${(SHADE_SPAN * 2).toFixed(1)} + 0.5).rg : vec2(0.0);
  float r2 = r * r / 3844.0;
  vec3 c = alb * (uSunCol * max(uSunDir.y, 0.0) * (1.0 - sh.r * 0.88) + uSky * (1.0 - 0.3 * sh.r) + uFlood * vec3(0.6, 0.58, 0.54) / (1.0 + r2 * r2) + vec3(1.0, 0.66, 0.34) * sh.g * uNight * 1.5);
  if (uWet > 0.0) {
    float k = 1.0 + min(normalize(vW - cameraPosition).y, 0.0);
    k *= k;
    c += mix(uFogCol, uZen, 0.3) * k * k * uWet * (0.1 + 0.4 * max(pave, pk));
  }
  ${GROUND_LEAN_AIR}`;

/** many placed meshes as one: positions and normals in place, each copy numbered (aId) so its windows and
 * lights still go their own way */
function bakeAll(list: { geo: THREE.BufferGeometry; at: THREE.Matrix4; id: number }[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const { geo } of list) {
    nv += geo.attributes.position.count;
    ni += geo.index!.count;
  }
  // (packed tight, 32 bytes a corner: a small GPU spends as long fetching them as working on them)
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 4), aid = new Float32Array(nv);
  const idx = new Uint32Array(ni);
  const p = new THREE.Vector3(), nm = new THREE.Matrix3();
  let v = 0, i = 0;
  for (const { geo, at, id } of list) {
    const P = geo.attributes.position, N = geo.attributes.normal, n = P.count;
    nm.getNormalMatrix(at);
    for (let j = 0; j < n; j++) {
      p.fromBufferAttribute(P, j).applyMatrix4(at).toArray(pos, (v + j) * 3);
      p.fromBufferAttribute(N, j).applyMatrix3(nm).normalize().multiplyScalar(127).toArray(nor, (v + j) * 4);
      aid[v + j] = id;
    }
    uv.set(geo.attributes.uv.array as Float32Array, v * 2);
    col.set(geo.attributes.aCol.array as Uint8Array, v * 4);
    const ix = geo.index!.array;
    for (let j = 0; j < ix.length; j++) idx[i++] = ix[j] + v;
    v += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('aId', new THREE.BufferAttribute(aid, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/**
 * Chromebook mode's crowd: each fan a picture on a card turned to the camera, two triangles where the
 * model has a hundred and more, so the stands can be full. The two pictures (one sitting, one up) are taken
 * of the real models the first time (see `take`): shirts are marked in the alpha, to be coloured by fan.
 */
function fans(group: THREE.Group, people: (Part[] | undefined)[], at: THREE.Matrix4[][], eggs = false, big = 1): (r: THREE.WebGLRenderer) => void {
  const rt = new THREE.WebGLRenderTarget(256, 256, { stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const n = at[0].length + at[1].length;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(n * 4);
  let k = 0;
  at.forEach((l, up) => l.forEach((m) => a.set([m.elements[12], m.elements[13], m.elements[14], up], k++ * 4)));
  g.setAttribute('at', new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    name: 'world-fans',
    side: THREE.DoubleSide,
    defines: { W_LEAN: '', W_AIR: '1.0', BB_GRADE: '', ...(eggs ? { EGGS: '' } : {}) },
    uniforms: { ...U, uFans: { value: rt.texture } },
    vertexShader: VERT.slice(VERT.indexOf('#ifdef W_LEAN'), VERT.indexOf('void main(){'))
      .replace('#ifdef W_LEAN', 'attribute vec4 at; uniform float uT, uEx; varying vec2 vU; varying vec3 vS;\n#ifdef W_LEAN') + /* glsl */ `
      void main(){
        float id = float(gl_InstanceID);
        float r = h1(id * 1.7 + 2.0), r2 = h1(id * 2.9 + 11.0);
        vec3 p = at.xyz;
        p.z += uEx * abs(sin(uT * (5.0 + r * 4.0) + r * 40.0)) * 0.34;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vec3 to = normalize(vec3(cameraPosition.x - w.x, 0.0, cameraPosition.z - w.z));
        float size = (0.94 + 0.14 * r2) * ${big.toFixed(2)};
        w.xyz += (vec3(to.z, 0.0, -to.x) * (position.x - 0.5) + vec3(0.0, 2.0 * position.y, 0.0)) * size;
        vU = vec2(((r2 > 0.5 ? position.x : 1.0 - position.x) * 0.96 + 0.02 + 1.0 - at.w) * 0.5, position.y);
        vec3 team = mix(vec3(0.03, 0.16, 0.85), vec3(0.95, 0.24, 0.02), step(w.z, 0.0));
        vec3 sh = r < 0.52 ? team : r < 0.7 ? vec3(0.72, 0.73, 0.75) : r < 0.82 ? vec3(0.05, 0.055, 0.07) : vec3(h1(r2 * 7.0), h1(r2 * 13.0), h1(r2 * 23.0)) * 0.6;
        vL = lightAt(w.xyz, normalize(to + vec3(0.0, 0.6, 0.0)), 0.95);
        #ifdef EGGS
        sh = r < (uMist > 0.0 ? 0.47 : 0.4) ? team : r < (uMist > 0.0 ? 0.76 : 0.7) ? (uMist > 0.0 ? vec3(0.82, 0.6, 0.74) : vec3(0.78, 0.76, 0.78)) : uMist > 0.0 ? (team.b > team.r ? vec3(0.26, 0.5, 0.74) : vec3(0.85, 0.36, 0.13)) : r < 0.9 ? (team.b > team.r ? vec3(0.24, 0.52, 0.9) : vec3(0.95, 0.5, 0.14)) : mix(team, vec3(0.5, 0.75, 0.72), 0.75);
        vL += 0.16;
        #endif
        vS = sh * vL;
        vL *= 0.7 + 0.5 * r2;
        vF = hazeAt(w.xyz, 1.0);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uFans; varying vec2 vU; varying vec3 vL, vS; varying vec4 vF;
      void main(){
        vec4 t = texture2D(uFans, vU, -0.5);
        if (t.a < 0.3) discard;
        gl_FragColor = vec4(t.rgb * t.rgb * mix(vL, vS, smoothstep(0.66, 0.8, t.a)) * vF.a + vF.rgb, 1.0);
        ${TAIL}
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 1;
  m.name = 'fans';
  if (n) group.add(m);
  let took = false;
  return (r) => {
    if (took || !n) return;
    took = true;
    const sc = new THREE.Scene();
    const pm = new THREE.ShaderMaterial({
      vertexShader: 'attribute vec4 aCol; varying vec4 vC; varying vec3 vN; void main(){ vC = aCol; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // (lit softly from above and one side; the shirt white, its share of the light all that's kept)
      fragmentShader: 'varying vec4 vC; varying vec3 vN; void main(){ vec3 n = normalize(vN); float k = 0.62 + 0.3 * n.z + 0.16 * n.x + 0.1 * n.y; bool shirt = vC.a > 0.1; gl_FragColor = vec4((shirt ? vec3(1.0) : vC.rgb) * sqrt(clamp(k, 0.1, 1.0)), shirt ? 1.0 : 0.6); }',
    });
    people.forEach((parts, up) => {
      for (const part of parts ?? []) {
        const x = new THREE.Mesh(part.geo, pm);
        x.position.x = up;
        x.rotation.z = 0.22;
        sc.add(x);
      }
    });
    // (looking at their faces: along −y, z up; x runs the other way round from there, so the seated one is on the right)
    const cam = new THREE.OrthographicCamera(-1.5, 0.5, 2, 0, 0.1, 10);
    cam.up.set(0, 0, 1);
    cam.position.set(0, 5, 0);
    cam.lookAt(0, 0, 0);
    const was = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setClearColor(0x4a4a4a, 0);
    r.setRenderTarget(rt);
    r.clear();
    r.render(sc, cam);
    r.setRenderTarget(was);
    r.setClearColor(cc, ca);
    pm.dispose();
  };
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0;
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

/** a ground that lies above the pitch: everything but the walls' octagon and the goals behind it, out to R */
function sunk(R: number): THREE.BufferGeometry {
  const o = new THREE.Shape().absarc(0, 0, R, 0, Math.PI * 2, false), e = 0.9, X = 40.96 + e, Y = 51.2 + e, K = 80.64 + e * Math.SQRT2, gx = 10.2, gy = 61.2;
  const half: [number, number][] = [[X, X - K], [X, K - X], [K - Y, Y], [gx, Y], [gx, gy], [-gx, gy], [-gx, Y], [Y - K, Y]];
  const hole = new THREE.Path([...half, ...half.map(([x, y]) => [-x, -y] as [number, number])].map(([x, y]) => new THREE.Vector2(x, y)));
  o.holes.push(hole);
  return new THREE.ShapeGeometry(o, 36);
}

/** built once per map, in metres with z up (the arena's root turns and scales it) */
export function buildWorld(id: MapId): WorldView {
  const lean = chromebook();
  /** under the open sky: what stands here throws a shade */
  const open = id === 'park' || id === 'jungle' || id === 'temple' || id === 'miami' || id === 'coliseum';
  /** the fans are eggs */
  const eggs = id === 'temple' || id === 'coliseum';
  const group = new THREE.Group();
  group.name = 'world-' + id;
  // (the root is in centimetres)
  group.scale.setScalar(100);
  const beams: THREE.Vector3[] = [];
  const pools: THREE.Vector3[] = [];
  const rows: THREE.Matrix4[] = [];
  const rail: THREE.Vector3[] = [];
  /** Chromebook mode: a mover's parts as one mesh (see W_FLAT) */
  const one = (parts: Part[]): Part[] => {
    if (!lean || parts.length < 2) return parts;
    const I = new THREE.Matrix4();
    return [{ mat: 'flat', geo: bakeAll(parts.map((q) => ({ geo: q.geo, at: I, id: (LOT[q.mat] ?? 0) * 1024 }))) }];
  };
  /** the pieces moved by hand: the train, the dragons, the flying cars */
  const kit = new Map<string, { geo: THREE.BufferGeometry; mat: string }[]>();
  const casters: THREE.Mesh[] = [];
  usePics(id);
  /** drawn one way with the camera inside the walls, another with it outside (see W_CLEAR) */
  const veils: { m: THREE.Mesh; near: THREE.Material; clear: THREE.Material }[] = [];

  const buf = FILES.get(id);
  if (buf) {
    const file = unpack(buf);
    const sets = new Map<number, THREE.Matrix4[]>();
    for (const o of file.nodes) {
      if (o.mesh < 0) {
        const p = new THREE.Vector3().setFromMatrixPosition(o.at);
        if (o.name.startsWith('beam')) beams.push(p);
        else if (o.name.startsWith('pool')) pools.push(p);
        else if (o.name.startsWith('crowd')) rows.push(o.at);
        else if (/^rail\d\d\d/.test(o.name)) rail[Number(o.name.slice(4, 7))] = p;
        continue;
      }
      const nm = file.meshes[o.mesh].name.replace(/\.\d+$/, '');
      if (['train', 'dragon', 'flyer', 'person_a', 'person_b', 'whale', 'fish', 'jelly', 'macaw', 'macaw2', 'flutter', 'crane', 'serpent', 'dolphin', 'speed', 'seaplane', 'towplane', 'drive', 'pelican'].includes(nm)) {
        kit.set(nm, file.meshes[o.mesh].parts);
        continue;
      }
      if (!sets.has(o.mesh)) sets.set(o.mesh, []);
      sets.get(o.mesh)!.push(o.at);
    }
    // what stands still: every copy of everything with the same surface in the same quarter, one mesh
    // (a quarter behind the camera isn't drawn at all), what's near drawn before what it hides
    const still = new Map<string, Parameters<typeof bakeAll>[0]>();
    const quarter = ({ elements: { 12: x, 13: y } }: THREE.Matrix4) => (Math.hypot(x, y) < 8 ? 'c' : Math.abs(x) * 1.15 > Math.abs(y) ? (x > 0 ? 'e' : 'w') : y > 0 ? 'n' : 's');
    let copy = 0;
    for (const [k, places] of sets) {
      const { name, parts } = file.meshes[k];
      const far = /^(sky|far|lattice|keep|garland)/.test(name);
      const ids = places.map(() => copy++);
      // Chromebook mode: every surface of a kind one mesh, whatever it's part of: a small computer spends
      // longer on being told to draw a thing than on drawing it. (Nearest the pitch first, so what's
      // behind it is dropped by the depth test)
      if (lean) {
        for (const s of parts) {
          const kind = LOT[s.mat] as number | undefined;
          const key = kind === undefined ? s.mat : 'flat';
          if (!still.has(key)) still.set(key, []);
          places.forEach((at, i) => still.get(key)!.push({ geo: s.geo, at, id: (ids[i] % 1024) + (kind ?? 0) * 1024 }));
          if (open && !far && ['solid', 'hedge', 'screen', 'leaf', 'weed'].includes(s.mat)) {
            const im = new THREE.InstancedMesh(s.geo, material(s.mat === 'leaf' ? 'leaf' : 'flat'), places.length);
            places.forEach((x, i) => im.setMatrixAt(i, x));
            casters.push(im);
          }
        }
        continue;
      }
      for (const s of parts) {
        if (s.mat !== 'leaf' && s.mat !== 'cloth') {
          places.forEach((at, i) => {
            // (the skyline apart: it's too far off to throw a shade on the park)
            const key = `${s.mat}|${far ? 'far' : 'near'}|${quarter(at)}`;
            if (!still.has(key)) still.set(key, []);
            still.get(key)!.push({ geo: s.geo, at, id: ids[i] });
          });
          continue;
        }
        const by = new Map<string, THREE.Matrix4[]>();
        for (const at of places) {
          const q = quarter(at);
          if (!by.has(q)) by.set(q, []);
          by.get(q)!.push(at);
        }
        for (const list of by.values()) {
          const im = new THREE.InstancedMesh(s.geo, material(s.mat), list.length);
          list.forEach((x, i) => im.setMatrixAt(i, x));
          im.name = name;
          im.renderOrder = lean ? 3 : 0;
          im.computeBoundingSphere();
          group.add(im);
          // (what's near enough and solid enough to throw a shadow on the ground)
          if (open) casters.push(im);
        }
      }
    }
    for (const [k, list] of still) {
      const [mt, where = 'near'] = k.split('|');
      if (lean) {
        const near = (m: THREE.Matrix4) => Math.max(Math.abs(m.elements[12]) - 41, Math.abs(m.elements[13]) - 51);
        list.sort((a, b) => near(a.at) - near(b.at));
      }
      const m = new THREE.Mesh(bakeAll(list), material(mt));
      m.name = k;
      m.renderOrder = mt === 'leaf' ? 3 : mt === 'halo' ? 1 : where === 'far' ? 5 : mt === 'wall' ? 2 : 1;
      group.add(m);
      if (where === 'near' && (mt === 'solid' || mt === 'glow' || mt === 'flat')) veils.push({ m, near: m.material as THREE.Material, clear: material(mt, true) });
      if (!lean && open && where === 'near' && ['solid', 'hedge', 'screen', 'weed'].includes(mt)) casters.push(m);
    }
    // (so the outside camera's versions are compiled with the rest, not the moment a replay cuts to one)
    for (const mt of lean ? ['flat'] : ['solid', 'glow']) {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), material(mt, true));
      m.visible = false;
      group.add(m);
    }
  }

  let takeFans: ((r: THREE.WebGLRenderer) => void) | null = null;
  // the crowds, a seat every 62 cm along each row (the temple's eggs are broader)
  const people = [kit.get('person_a'), kit.get('person_b')];
  if (people[0]?.length) {
    const r = rng(5);
    const at: THREE.Matrix4[][] = [[], []];
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), turn = new THREE.Quaternion();
    for (const m of rows) {
      m.decompose(v, q, s);
      const gap = id === 'coliseum' ? 1.0 : eggs ? 1.75 : 0.62, n = Math.floor(s.x / gap);
      for (let k = 0; k < n; k++) {
        if (r() > (id === 'coliseum' ? 0.95 : id === 'temple' ? 0.72 : 0.84)) continue;
        const p = new THREE.Vector3((k + 0.5) * gap - s.x / 2 + (r() - 0.5) * (id === 'temple' ? 0.9 : 0.1), 0, 0).applyQuaternion(q).add(v);
        const up = r() < 0.2 ? 1 : 0;
        const z = (id === 'temple' ? 1.3 : id === 'coliseum' ? 1.22 : 1) * (0.92 + r() * 0.16);
        at[up].push(new THREE.Matrix4().compose(p, turn.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (r() - 0.5) * 0.5).multiply(q), new THREE.Vector3(z, z, z)));
      }
    }
    if (lean) takeFans = fans(group, people, at, eggs, id === 'temple' ? 1.3 : id === 'coliseum' ? 1.22 : 1);
    else at.forEach((list, k) => {
      for (const part of people[k] ?? []) {
        if (!list.length) continue;
        const im = new THREE.InstancedMesh(part.geo, material('people'), list.length);
        list.forEach((x, i) => im.setMatrixAt(i, x));
        im.computeBoundingSphere();
        group.add(im);
      }
    });
  }

  // the ground, out to where the hills (or the haze) take over
  {
    // (none under the pitch, where it would only be drawn over)
    const g = id === 'coliseum' ? sunk(2600) : new THREE.RingGeometry(40, id === 'park' || id === 'miami' || id === 'temple' ? 2600 : id === 'reef' ? 430 : 620, 72, 1);
    const n = g.attributes.position.count;
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true));
    g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(n), 1));
    const m = new THREE.Mesh(g, shader('ground_' + id));
    // (the temple's lake lies below its island, the coliseum's plaza above its pitch)
    m.position.z = id === 'temple' ? -2.6 : id === 'coliseum' ? 1.6 : -0.07;
    m.name = 'ground';
    m.renderOrder = 8;
    group.add(m);
  }

  const movers: ((t: number) => void)[] = [];
  if (id === 'tokyo') {
    // (kept together: the mirrors are captured without them, or they'd leave a still ghost in every one)
    const run = new THREE.Group();
    run.name = 'movers';
    group.add(run);
    if (rail.length) movers.push(train(run, one(kit.get('train') ?? []), rail));
    if (kit.has('dragon')) movers.push(dragons(run, kit.get('dragon')![0].geo));
    if (kit.has('flyer')) movers.push(traffic(run, one(kit.get('flyer')!), lean ? 40 : 120));
    movers.push(petals(run, lean ? 160 : 520, new THREE.Color(1.0, 0.55, 0.8)));
    for (const m of movers) m(0);
  }

  if (id === 'miami') {
    const run = new THREE.Group();
    run.name = 'movers';
    group.add(run);
    const put = (n: string, count: number) => one(kit.get(n) ?? []).map((p) => {
      const im = new THREE.InstancedMesh(p.geo, material(p.mat), count);
      im.frustumCulled = false;
      run.add(im);
      return im;
    });
    if (kit.has('dolphin')) dolphins(run, kit.get('dolphin')![0].geo, U, lean);
    movers.push(rounds(put('speed', 2), [
      { x: -10, y: 186, rx: 105, ry: 26, z: 0, w: 0.17, ph: 2.6, size: 1, bank: 0.12, bob: 0.25 },
      { x: 165, y: 40, rx: 28, ry: 90, z: 0, w: -0.2, ph: 0.4, size: 1, bank: 0.14, bob: 0.25 },
    ]));
    movers.push(rounds(put('seaplane', 1), [{ x: 0, y: 30, rx: 120, ry: 150, z: 58, w: 0.16, ph: 0.9, size: 1.5, bank: 0.3, bob: 0.8 }]));
    movers.push(rounds(put('towplane', 1), [{ x: -10, y: 10, rx: 95, ry: 125, z: 47, w: -0.1, ph: 1.2, size: 1.15, bank: 0.0, bob: 0.4 }]));
    if (rail.length) movers.push(crossing(put('drive', lean ? 10 : 22), rail, lean ? 10 : 22));
    if (kit.has('pelican')) {
      // pelicans, in lines, low along the shore and high over the pitch
      const I = new THREE.Matrix4(), ways = [];
      for (const [rx, z, w, ph] of [[60, 31, 0.13, 0.4], [104, 13, -0.09, 2.4], [78, 40, 0.1, 4.0]]) for (let i = 0; i < (lean ? 4 : 7); i++) ways.push({ rx, ry: rx + 14, z, ph: ph - Math.sign(w) * i * 0.052, w, size: 1.9, dr: i * 0.8, dz: Math.sin(i) * 0.5, col: [1, 1, 1] as [number, number, number], flex: -0.6 });
      swimmers(run, bakeAll(kit.get('pelican')!.map((q) => ({ geo: q.geo, at: I, id: 0 }))), U, ways);
    }
    for (const m of movers) m(0);
  }

  if (id === 'jungle' || id === 'reef' || eggs) {
    const run = new THREE.Group();
    run.name = 'movers';
    group.add(run);
    const r = rng(21), I = new THREE.Matrix4();
    const whole = (n: string) => bakeAll((kit.get(n) ?? []).map((q) => ({ geo: q.geo, at: I, id: q.mat === 'glow' ? 1024 : 0 })));
    const any = () => r() * Math.PI * 2;
    if (id === 'coliseum') {
      // doves, round and round over the sails; and what the fountains throw up
      if (kit.has('crane')) {
        const ways = [];
        for (const [rx, z, w, ph] of [[58, 34, 0.13, 0.6], [92, 47, -0.085, 2.9]]) for (let i = 0; i < (lean ? 5 : 11); i++) ways.push({ rx, ry: rx + 8, z, ph: ph - Math.sign(w) * i * 0.03, w, size: 1.35, dr: (r() - 0.5) * 9, dz: (r() - 0.5) * 5, col: [1, 1, 1] as [number, number, number], flex: -1 });
        swimmers(run, whole('crane'), U, ways);
      }
      const at: number[][] = [];
      for (const [x, y, z, s, n] of [[-55, 5, 2.6, 2.6, 2], [-55, -5, 2.6, 2.6, 2], [70, 0, 3.4, 2.2, 2], [75.5, 65, 2.8, 1.8, 1], [75.5, -65, 2.8, 1.8, 1]]) for (let i = 0; i < (lean ? 1 : n); i++) at.push([x + (r() - 0.5) * 2, y + (r() - 0.5) * 2, z + r(), s * (0.8 + r() * 0.5)]);
      spray(run, U, at);
    }
    if (id === 'temple') {
      movers.push(petals(run, lean ? 300 : 900, new THREE.Color(1.0, 0.36, 0.62)));
      motes(run, U, lean ? 60 : 200, r);
      // cranes, in two skeins
      if (kit.has('crane')) {
        const ways = [];
        for (const [rx, z, w, ph] of [[86, 40, 0.075, 0.4], [112, 52, -0.06, 3.3]]) for (let i = 0; i < (lean ? 5 : 9); i++) ways.push({ rx, ry: rx + 14, z, ph: ph - Math.sign(w) * Math.ceil(i / 2) * 0.05, w, size: 1.9, dr: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3.4, dz: 0, col: [1, 1, 1] as [number, number, number], flex: -0.8 });
        swimmers(run, whole('crane'), U, ways);
      }
      // the falls' own mist, at each foot of them
      const at: number[][] = [];
      for (const [x, z, n] of [[-117, 30, 3], [-89, 15, 4], [-57, 4, 5], [-32, 0, 5]]) for (let i = 0; i < (lean ? n / 2 : n); i++) {
        // (down the gorge as boosttemple.py lays it: from the lake's edge, swung a little toward orange)
        const u = x + r() * 5, v = (r() - 0.5) * 17;
        at.push([-61 + u * 0.961 + v * 0.276, 20 - u * 0.276 + v * 0.961, z + 0.5 + r() * 1.5, 5 + r() * 4]);
      }
      spray(run, U, at);
    }
    if (id === 'jungle' && kit.has('serpent')) spirits(run, kit.get('serpent')![0].geo, 'serpent', 92, U, [0, 1].map((team) => ({ team: team as 0 | 1, ph: team * Math.PI, size: 1, rx: 36, ry: 47, z: 37 })));
    if (id === 'jungle' && kit.has('macaw')) {
      const one3: [number, number, number] = [1, 1, 1];
      // macaws in loose flocks, high over the trees and low across the stands
      for (const [k, name] of ['macaw', 'macaw2'].entries()) {
        const ways = [];
        for (let s = 0; s < (lean ? 3 : 4); s++) {
          const rx = 58 + r() * 50, z = 17 + r() * 26, ph = any(), w = (((s + k) % 2 ? 1 : -1) * (8.5 + r() * 3)) / rx;
          for (let i = 0; i < (lean ? 4 : 7); i++) ways.push({ rx, ry: rx + 12, z, ph: ph - Math.sign(w) * i * 0.035, w, size: 1.7 + r() * 0.4, dr: (r() - 0.5) * 9, dz: (r() - 0.5) * 5, col: one3, flex: -1 });
        }
        swimmers(run, whole(name), U, ways);
      }
      swimmers(run, whole('flutter'), U, Array.from({ length: lean ? 14 : 36 }, () => {
        const rx = 45 + r() * 9;
        return { rx, ry: rx + 11, z: 1.4 + r() * 4, ph: any(), w: ((r() < 0.5 ? 1 : -1) * (1.2 + r())) / rx, size: 0.7 + r() * 0.5, dr: 0, dz: 0, col: one3, flex: -1.5 };
      }));
      motes(run, U, lean ? 90 : 300, r);
      movers.push(petals(run, lean ? 50 : 150, new THREE.Color(0.42, 0.5, 0.1)));
      const at: number[][] = [];
      for (const [x, y, w, n] of [[0, 153, 15, 6], [64, 139, 10, 4], [-66, 137, 10, 4]]) for (let i = 0; i < (lean ? n / 2 : n); i++) at.push([x + (r() - 0.5) * w * 1.6, y - r() * 5, 2 + r() * 3, w * (0.7 + r() * 0.5)]);
      spray(run, U, at);
    }
    if (kit.has('whale')) {
      swimmers(run, whole('whale'), U, [
        { rx: 92, ry: 112, z: 58, ph: 0.6, w: 0.052, size: 2.1, dr: 0, dz: 0, col: [1, 1, 1], flex: -0.1 },
        { rx: 92, ry: 112, z: 50, ph: 0.36, w: 0.052, size: 1.0, dr: -7, dz: 0, col: [1.15, 1.15, 1.1], flex: -0.12 },
        { rx: 150, ry: 165, z: 44, ph: 3.6, w: -0.035, size: 2.3, dr: 0, dz: 0, col: [0.9, 1, 1.1], flex: -0.1 },
      ]);
      // schools: each fish keeps its place in its own
      const cols: [number, number, number][] = [[1.0, 0.5, 0.06], [0.95, 0.85, 0.12], [0.25, 0.65, 1.0], [0.8, 0.86, 0.9], [1.0, 0.25, 0.3], [0.45, 0.95, 0.75]];
      const n = lean ? 24 : 70, fish = [];
      for (let s = 0; s < 12; s++) {
        const rx = 76 + r() * 22, z = 9 + (s % 4) * 9 + r() * 6, ph = (s / 12) * 6.283, w = ((s % 2 ? 1 : -1) * (5 + r() * 3)) / rx;
        for (let i = 0; i < n; i++) {
          const a = any(), q = Math.sqrt(r());
          fish.push({ rx, ry: rx + 11, z, ph: ph + Math.cos(a) * q * 0.085, w, size: (lean ? 2.0 : 1.5) * (0.75 + r() * 0.5), dr: Math.sin(a) * q * 4.5, dz: (r() - 0.5) * 6 * (1 - q * 0.5), col: cols[s % 6], flex: 0.22 });
        }
      }
      swimmers(run, whole('fish'), U, fish);
      jellies(run, kit.get('jelly')![0].geo, U, lean ? 14 : 30, r);
      bubbles(run, U, lean ? 160 : 420, r);
    }
    for (const m of movers) m(0);
  }

  // ---- the ground's shade
  const size = lean ? 1024 : 2048;
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: lean ? 2 : 8 });
  const lean2 = { value: new THREE.Vector2() };
  const blend = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide } as const;
  const shK = { value: 1 };
  const shadeM = new THREE.ShaderMaterial({ uniforms: { uLean: lean2, uK: shK }, vertexShader: SHADE_VERT, fragmentShader: 'uniform float uK; void main(){ gl_FragColor = vec4(uK, 0.0, 0.0, 1.0); }', ...blend });
  const shadeL = new THREE.ShaderMaterial({ uniforms: { uLean: lean2, uLeaves: U.uLeaves, uK: shK }, vertexShader: SHADE_VERT, fragmentShader: 'uniform float uK; uniform sampler2D uLeaves; varying vec2 vUv2; void main(){ if (texture2D(uLeaves, vUv2).a < 0.4) discard; gl_FragColor = vec4(0.92 * uK, 0.0, 0.0, 1.0); }', ...blend });
  const poolM = new THREE.ShaderMaterial({
    uniforms: { uLean: { value: new THREE.Vector2() } },
    vertexShader: SHADE_VERT,
    fragmentShader: 'varying vec2 vUv2; void main(){ float d = length(vUv2 - 0.5) * 2.0; float k = max(0.0, 1.0 - d); gl_FragColor = vec4(0.0, k * k * (1.0 + 0.6 * k), 0.0, 1.0); }',
    ...blend,
    blendEquation: THREE.AddEquation,
  });
  const shadeScene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  for (const c of casters) {
    const sm = (c.material as THREE.Material).name === 'world-leaf' ? shadeL : shadeM;
    const inst = c as THREE.InstancedMesh;
    const im = inst.isInstancedMesh ? new THREE.InstancedMesh(c.geometry, sm, inst.count) : new THREE.Mesh(c.geometry, sm);
    if (inst.isInstancedMesh) (im as THREE.InstancedMesh).instanceMatrix = inst.instanceMatrix;
    im.frustumCulled = false;
    shadeScene.add(im);
  }
  if (pools.length) {
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(open ? 13 : 11, open ? 13 : 11), poolM, pools.length);
    pools.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, 0)));
    im.frustumCulled = false;
    im.renderOrder = 2;
    shadeScene.add(im);
  }
  let want = '', have = '';
  const shown = new THREE.Vector3();
  let out = false;

  return {
    group,
    beams,
    setLook(t, map) {
      usePics(id);
      const lit = t.day > 0.25;
      U.uSunDir.value.set(...t.keyDir).normalize();
      const PI = Math.PI;
      // (what the pitch gets from three's lights, for the same surfaces: over π)
      U.uSunCol.value.setRGB(...t.keyCol).multiplyScalar(lit ? (t.keyI / PI) * 1.25 : 0);
      const env = t.envI * 0.42;
      U.uSky.value.setRGB(...t.hemiSky).multiplyScalar(t.hemiI / PI + (lit ? env : env * 0.06));
      U.uGnd.value.setRGB(...t.hemiGround).multiplyScalar(t.hemiI / PI + (lit ? env * 0.8 : env * 0.05));
      if (!lit) U.uSky.value.multiplyScalar(id === 'jungle' ? 2.3 : id === 'temple' || id === 'miami' ? 1.5 : 0.42);
      // (pale stone in full sun: held under where it bleaches)
      if (id === 'coliseum' && lit) {
        U.uSunCol.value.multiplyScalar(0.84);
        U.uSky.value.multiplyScalar(0.56);
        U.uGnd.value.multiplyScalar(0.56);
      }
      U.uFogCol.value.setRGB(...t.fog);
      U.uZen.value.setRGB(...t.zenith);
      const thick = ({ fog: 22, blizzard: 20, storm: 8, rain: 5, snow: 3, cloudy: 1.6 } as Record<string, number>)[t.wx ?? ''] ?? 1;
      U.uHaze.value = id === 'reef' ? 0.0046 : id === 'jungle' ? (lit ? 0.0011 : 0.0014) * (1 + (thick - 1) * 0.4) : id === 'miami' ? (lit ? 0.00038 + (1 - t.day) * 0.0003 : 0.0006) * thick : (map.city ? 0.0021 : lit ? 0.00022 + (1 - t.day) * 0.0003 : 0.0005) * (map.city ? Math.min(thick, 6) * 0.5 + 0.5 : thick);
      U.uSplit.value = id === 'coliseum' ? 0.45 + 0.5 * t.day : 0;
      U.uMist.value = id === 'temple' ? 0.02 : 0;
      if (id === 'temple') U.uHaze.value = 0.00055;
      if (id === 'coliseum') U.uHaze.value = (lit ? 0.0007 : 0.0008) * (1 + (thick - 1) * 0.35);
      U.uNight.value = 1 - Math.min(1, Math.max(0, t.day * 1.5 - 0.25));
      U.uFlood.value = t.floods ? (map.city ? 0.34 : open ? (id === 'park' ? 0.62 : 1.0) * (1 - t.day * 0.85) : 0.3) : 0;
      U.uNeon.value = map.city ? 0.55 : 0;
      U.uSea.value = id === 'reef' ? 1 : 0;
      U.uSnow.value = map.snow;
      U.uWet.value = t.wx === 'rain' || t.wx === 'storm' ? 1 : map.city ? 0.45 : 0;
      const [kx, ky, kz] = t.keyDir;
      // (three's frame to the ground's: x, −z; per metre of height)
      lean2.value.set(kx / Math.max(ky, 0.08), -kz / Math.max(ky, 0.08));
      const sunny = lit && t.disc > 0;
      for (const c of shadeScene.children) if ((c as THREE.Mesh).material !== poolM) c.visible = sunny;
      shK.value = 1;
      shown.set(kx, ky, kz);
      want = `${kx},${ky},${kz},${sunny}`;
      WORLD_U.uShade.value = rt.texture;
    },
    relight([kx, ky, kz], k) {
      U.uSunDir.value.set(kx, ky, kz).normalize();
      const sunny = k > 0.02;
      // (a third of a degree, or a shade's worth of dark: under that nobody sees it move)
      if (shown.dot(U.uSunDir.value) > 0.99998 && Math.abs(shK.value - k) < 0.03 && sunny === shK.value > 0.02) return;
      shown.copy(U.uSunDir.value);
      shK.value = sunny ? k : 0;
      lean2.value.set(kx / Math.max(ky, 0.08), -kz / Math.max(ky, 0.08));
      for (const c of shadeScene.children) if ((c as THREE.Mesh).material !== poolM) c.visible = sunny;
      want = `${kx},${ky},${kz},${k}`;
    },
    bake(r) {
      takeFans?.(r);
      if (have === want) return;
      have = want;
      const was = r.getRenderTarget();
      const cc = r.getClearColor(new THREE.Color());
      const ca = r.getClearAlpha();
      r.setClearColor(0x000000, 1);
      r.setRenderTarget(rt);
      r.clear(true, false, false);
      const ac = r.autoClear;
      r.autoClear = false;
      r.render(shadeScene, cam);
      r.autoClear = ac;
      r.setRenderTarget(was);
      r.setClearColor(cc, ca);
    },
    see(c) {
      const x = Math.abs(c.x), y = Math.abs(c.z);
      const o = Math.max(x - 40.96, y - 51.2, (x + y - 80.64) * 0.7071) > -0.6 || c.y > 20.2;
      if (o === out) return;
      out = o;
      for (const v of veils) v.m.material = o ? v.clear : v.near;
    },
    update(t, excite, scorer) {
      U.uT.value = t;
      U.uEx.value = excite;
      U.uScorer.value = scorer;
      for (const m of movers) m(t);
    },
  };
}


// ------------------------------------------------------------------ the city's movers
/** the monorail: six cars nose to tail, round and round the beam */
function train(group: THREE.Group, parts: { geo: THREE.BufferGeometry; mat: string }[], rail: THREE.Vector3[]): (t: number) => void {
  const path = new THREE.CatmullRomCurve3(rail.filter(Boolean), true, 'centripetal');
  const L = path.getLength();
  const N = 6;
  const ims = parts.map((p) => {
    const im = new THREE.InstancedMesh(p.geo, material(p.mat), N);
    im.frustumCulled = false;
    group.add(im);
    return im;
  });
  const m = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 0, 1);
  return (t) => {
    for (let k = 0; k < N; k++) {
      const s = (((t * 21 - k * 9.75) % L) + L) % L;
      path.getPointAt(((s + 4) % L) / L, a);
      path.getPointAt(((s - 4 + L) % L) / L, b);
      const h = Math.atan2(-(a.x - b.x), a.y - b.y);
      m.compose(a.add(b).multiplyScalar(0.5), q.setFromAxisAngle(up, h), one);
      for (const im of ims) im.setMatrixAt(k, m);
    }
    for (const im of ims) im.instanceMatrix.needsUpdate = true;
  };
}

/**
 * Two dragons of light, one in each team's colour, chasing each other round over the ground. The model
 * lies straight (x runs back from the neck as a share of its length, y and z are metres out from the
 * spine); here every corner is carried onto the path it flies, so the body pours along behind the head.
 */
function dragons(group: THREE.Group, model: THREE.BufferGeometry): (t: number) => void {
  {
    const geo = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(model.attributes)) geo.setAttribute(k, a);
    geo.setIndex(model.index);
    geo.setAttribute('iWho', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1));
    geo.instanceCount = 2;
    const mat = new THREE.ShaderMaterial({
      name: 'world-dragon',
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      defines: chromebook() ? { BB_GRADE: '', BB_LEAN: '' } : {},
      uniforms: { uT: U.uT, uEx: U.uEx, uHaze: U.uHaze, uGr: U.uGr },
      vertexShader: /* glsl */ `
        attribute vec4 aCol; attribute float iWho; uniform float uT; float uPh; varying vec3 uC, uHi; varying vec3 vN; varying vec3 vW; varying vec2 vU; varying float vPart; varying float vS;
        // where the path is at angle a, metres: once round the ground, rising and falling, weaving as it goes
        vec3 way(float a){
          float r = 1.0 + 0.055 * sin(a * 7.0 + uPh);
          return vec3(cos(a) * 36.0 * r, sin(a) * 47.0 * r, 38.0 + 6.0 * sin(a * 2.0 + uPh) + 2.6 * sin(a * 9.0 - uT * 0.9));
        }
        void main(){
          uPh = iWho * 3.14159265;
          uC = iWho < 0.5 ? vec3(0.03, 0.36, 1.0) : vec3(1.0, 0.2, 0.02);
          uHi = iWho < 0.5 ? vec3(0.35, 0.95, 1.0) : vec3(1.0, 0.72, 0.2);
          float s = position.x;
          vPart = aCol.r * aCol.r; vS = s; vU = uv;
          float a = uT * 0.26 + uPh - s * 92.0 / 44.0;
          vec3 c = way(a), T = normalize(way(a + 0.012) - way(a - 0.012));
          // (leaning into the turn)
          vec3 side = normalize(cross(vec3(-cos(a) * 0.45, -sin(a) * 0.45, 1.0), T));
          vec3 up = cross(T, side);
          vec2 q = position.yz;
          // the fins and the whiskers stream and ripple
          if (vPart > 0.6 && vPart < 0.95) q += vec2(sin(uT * 5.0 + s * 90.0 + q.y), cos(uT * 4.0 + s * 70.0)) * 0.16 * length(q);
          vec3 p = c + side * q.x + up * q.y;
          vec3 n = side * normal.y + up * normal.z - T * normal.x;
          vN = normalize(mat3(modelMatrix) * n);
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT, uEx, uHaze; varying vec3 uC, uHi; varying vec3 vN; varying vec3 vW; varying vec2 vU; varying float vPart; varying float vS;
        void main(){
          vec3 v = cameraPosition - vW;
          float d = length(v);
          float rim = 1.0 - min(abs(dot(normalize(vN), v / d)), 1.0);
          rim *= rim;
          vec3 c;
          float a = 0.82;
          if (vPart < 0.1) {
            // scales, each edged in light
            vec2 q = vec2(vU.x * 1.5, vU.y * 14.0);
            q.x += 0.5 * mod(floor(q.y), 2.0);
            vec2 f = fract(q) - vec2(0.0, 0.5);
            float r = length(f * vec2(0.9, 1.05));
            float fade = clamp(1.4 - fwidth(q.x) * 2.0, 0.0, 1.0);
            float sc = mix(0.35, smoothstep(0.55, 0.78, r) + 0.25 * r, fade);
            c = uC * (0.16 + sc * 0.75) + uHi * (sc * sc * 0.35 + rim * 2.0);
          } else if (vPart < 0.35) {
            // the belly: broad bands, paler
            float b = abs(fract(vU.x * 0.9) - 0.5);
            c = mix(uC, uHi, 0.65) * (0.35 + 0.9 * smoothstep(0.34, 0.5, b) + rim * 1.2);
          } else if (vPart < 0.6) c = uHi * (0.9 + rim) + 0.35;
          else if (vPart < 0.8) {
            // mane, ridge and tail: flames, brightest at the tips
            c = mix(uC * 0.7, uHi * 2.6, vU.x * vU.x);
            a = 0.6;
          } else if (vPart < 0.95) c = uHi * 2.0;
          else c = vec3(5.0, 4.6, 3.6);
          // drawn in light: a pulse running back from the head, fine lines climbing it
          c *= 1.0 + 1.6 * smoothstep(0.06, 0.0, abs(fract(vS * 1.0 - uT * 0.35) - 0.5));
          #ifndef BB_LEAN
          c *= 0.82 + 0.18 * sin(vW.y * 11.0 - uT * 7.0);
          #endif
          float k = exp(-d * uHaze * 0.6);
          #ifdef BB_LEAN
          c *= mix(vec3(1.0), uC, 0.35) * 0.62;
          #endif
          gl_FragColor = vec4(c * (0.95 + uEx * 0.8) * k, a * k);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    group.add(m);
  }
  return () => {};
}

/** lanes of flying cars between the towers, white coming, red going */
function traffic(group: THREE.Group, parts: { geo: THREE.BufferGeometry; mat: string }[], n: number): (t: number) => void {
  // lanes: (offset, height, along x or y, direction, speed)
  const lanes: [number, number, 0 | 1, 1 | -1, number][] = [
    [75, 58, 1, 1, 26],
    [80, 63, 1, -1, 30],
    [-75, 61, 1, -1, 28],
    [-80, 56, 1, 1, 24],
    [98, 60, 0, 1, 30],
    [103, 66, 0, -1, 26],
    [-98, 57, 0, -1, 28],
    [-103, 64, 0, 1, 33],
  ];
  const r = rng(12);
  const cars = Array.from({ length: n }, (_, i) => ({ l: lanes[i % lanes.length], s: r() * 640, o: (r() - 0.5) * 2.4, z: (r() - 0.5) * 2.2, k: 0.92 + r() * 0.16 }));
  const ims = parts.map((p) => {
    const im = new THREE.InstancedMesh(p.geo, material(p.mat), n);
    im.frustumCulled = false;
    group.add(im);
    return im;
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1.25, 1.25, 1.25), up = new THREE.Vector3(0, 0, 1);
  return (t) => {
    cars.forEach((c, i) => {
      const [off, z, ax, dir, sp] = c.l;
      const s = (((c.s + t * sp * c.k) % 640) + 640) % 640;
      const a = (s - 320) * dir;
      if (ax) v.set(off + c.o, a, z + c.z);
      else v.set(a, off + c.o, z + c.z);
      m.compose(v, q.setFromAxisAngle(up, ax ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? -Math.PI / 2 : Math.PI / 2), one);
      for (const im of ims) im.setMatrixAt(i, m);
    });
    for (const im of ims) im.instanceMatrix.needsUpdate = true;
  };
}

/** blossom on the wind: petals tumbling across the whole ground */
function petals(group: THREE.Group, n: number, col: THREE.Color): (t: number) => void {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, -0.62, 0.12, 1, 0, 0, 0, 0.62, 0.12], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = rng(8);
  const s = new Float32Array(n * 4);
  for (let i = 0; i < s.length; i++) s[i] = r();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uT: U.uT, uC: { value: col } },
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform float uT; varying float vK;
      void main(){
        float t = uT * (0.7 + 0.6 * seed.w);
        vec3 c = vec3(mod(seed.x * 120.0 + t * 1.9, 120.0) - 60.0, mod(seed.y * 130.0 + t * 1.1, 130.0) - 65.0, mod(seed.z * 24.0 - t * 0.75, 24.0));
        c.xy += vec2(sin(t * 0.9 + seed.y * 40.0), cos(t * 0.7 + seed.x * 40.0)) * 1.3;
        float a = t * 2.2 + seed.x * 30.0, b = t * 1.6 + seed.z * 30.0;
        vec3 p = position * 0.075;
        p.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.yz;
        p.xy = mat2(cos(b), -sin(b), sin(b), cos(b)) * p.xy;
        vK = 0.6 + 0.4 * sin(a);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(c + p, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uC; varying float vK; void main(){ gl_FragColor = vec4(uC * vK, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  group.add(m);
  return () => {};
}
