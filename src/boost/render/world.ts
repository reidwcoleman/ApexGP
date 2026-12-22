import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import type { MapId, MapLook, TimeLook } from './looks.ts';

/**
 * The two worlds round the pitch, modelled in Blender (blender/boostmaps.py → public/boost/<map>.glb):
 * the park and Neo Tokyo. Each thing in the file is one mesh with many places. What stands still is
 * baked into one mesh per kind of surface (a handful of draws for a whole city); the trees, the flags
 * and the crowd, which sway, are drawn instanced. The file's material names say how a surface is shaded (see blender/boostmaps.py),
 * all by one small family of shaders with their own light: the sun and sky of the time of day, the
 * pitch's floodlights spilling out after dark, and in the city the neon on everything. No lights, no
 * shadow maps and no physical materials out here, so Chromebooks draw the same world.
 *
 * The ground's shade is drawn once per look: every tree, pole and stand flattened onto the ground along
 * the sun's direction into a map (red), with the pools of light under the lamps (green). The ground
 * reads it, and so does the pitch: the poplars' long shadows fall across the game at dawn and dusk.
 */

export interface WorldView {
  group: THREE.Group;
  setLook(t: TimeLook, map: MapLook): void;
  /** draw the ground's shade and pools of light for the look that's on (once per look) */
  bake(r: THREE.WebGLRenderer): void;
  /** t seconds, excite 0…1, who scored last (−1 blue, 1 orange, 0 nobody lately) */
  update(t: number, excite: number, scorer: number): void;
  /** where the floodlights hang (metres, z up) */
  beams: THREE.Vector3[];
}

type Gltf = { scene: THREE.Object3D };
const FILES = new Map<MapId, Gltf>();
const TEX: { leaves?: THREE.Texture; signs?: THREE.Texture; road?: THREE.Texture } = {};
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
};

/** fetch the worlds and their textures (once, before the arena is built) */
export async function loadWorlds(base: string): Promise<void> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gl = new GLTFLoader();
  const tl = new THREE.TextureLoader();
  const tex = async (n: 'leaves' | 'signs' | 'road', srgb: boolean) => {
    const t = await tl.loadAsync(`${base}${n}.webp`);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = chromebook() ? 1 : 4;
    TEX[n] = t;
  };
  // (a world that won't load leaves its pitch under an empty sky rather than no game at all)
  const soft = (p: Promise<unknown>, what: string) => p.catch((e) => console.warn(`[boost] ${what} did not load`, e));
  await Promise.all([
    ...(['park', 'tokyo'] as MapId[]).map((m) => soft(gl.loadAsync(`${base}${m}.glb`).then((g) => FILES.set(m, g)), m)),
    soft(tex('leaves', true), 'leaves'),
    soft(tex('signs', true), 'signs'),
    soft(tex('road', false), 'road'),
  ]);
  if (TEX.road) WORLD_U.uRoad.value = TEX.road;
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
  /** 0 by day … 1 in the dark */
  uNight: { value: 0 },
  /** the floodlights: how much spills off the pitch */
  uFlood: { value: 0 },
  uNeon: { value: 0 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uT: { value: 0 },
  uEx: { value: 0 },
  uScorer: { value: 0 },
  uLeaves: { value: blankTex(120, 140, 90) as THREE.Texture },
  uSigns: { value: blankTex(0, 0, 0) as THREE.Texture },
  uScreen: { value: blankTex(0, 0, 0) as THREE.Texture },
  ...WORLD_U,
};
export const setScreenTexture = (t: THREE.Texture) => (U.uScreen.value = t);

const VERT = /* glsl */ `
attribute vec4 aCol;
varying vec4 vCol; varying vec3 vN; varying vec3 vW; varying vec2 vUv2; varying float vId;
uniform float uT; uniform float uEx;
#ifndef USE_INSTANCING
attribute float aId;
#endif
float hv(float n){ return fract(sin(n * 91.345) * 47453.5453); }
void main(){
  vCol = aCol; vUv2 = uv;
  vec3 p = position;
  #ifdef USE_INSTANCING
  mat4 im = instanceMatrix;
  vId = float(gl_InstanceID);
  #else
  mat4 im = mat4(1.0);
  vId = aId;
  #endif
  vec3 n = normal;
  #ifdef W_LEAF
  // a breeze: the crown leans together, each spray flutters on its own
  {
    vec3 o = im[3].xyz;
    float g = sin(uT * 0.9 + o.x * 0.09 + o.y * 0.07) * 0.5 + 0.5;
    float h = max(p.z - 2.0, 0.0);
    p.x += (0.004 * h * h * 0.12 + 0.012 * h) * g;
    p.xyz += vec3(sin(uT * 2.3 + p.z * 1.7 + o.x), cos(uT * 1.9 + p.x * 2.1 + o.y), sin(uT * 2.7 + p.y * 2.0)) * 0.035;
  }
  #endif
  #ifdef W_CLOTH
  {
    float k = vCol.a > 0.5 ? uv.x * 0.32 : uv.x * (1.0 - uv.x) * 0.55 + 0.03;
    float ph = uT * 3.1 + uv.x * 4.0 + uv.y * 3.0 + vId * 1.7;
    p.y += sin(ph) * k;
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
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const COMMON = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSky, uGnd, uFogCol, uZen;
uniform float uHaze, uNight, uFlood, uNeon, uSnow, uWet, uT, uEx, uScorer, uCityOn;
uniform sampler2D uLeaves, uSigns, uScreen, uShade, uRoad;
uniform samplerCube uCity;
varying vec4 vCol; varying vec3 vN; varying vec3 vW; varying vec2 vUv2; varying float vId;
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), u.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), u.x), u.y); }
const vec3 CYAN = vec3(0.08, 0.62, 1.0);
const vec3 MAGE = vec3(1.0, 0.1, 0.52);
const vec3 TBLUE = vec3(0.012, 0.15, 1.0);
const vec3 TORNG = vec3(1.0, 0.17, 0.008);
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
  vec3 v = normalize(vW - cameraPosition);
  vec3 r = reflect(v, n);
  float f = 0.04 + 0.96 * pow(1.0 - min(abs(dot(v, n)), 1.0), 5.0);
  vec3 sky = mix(uFogCol, uZen, clamp(r.y * 1.5, 0.0, 1.0)) + ne * uNeon * 0.5;
  L += sky * f * gloss * 0.8 * ao + uSunCol * pow(max(dot(r, uSunDir), 0.0), 20.0 + 160.0 * gloss) * gloss * 1.2;
  return L;
}
vec3 air(vec3 c, float k){
  vec3 q = vW - cameraPosition;
  float d = length(q);
  float f = 1.0 - exp(-d * uHaze * k);
  vec3 fc = uFogCol + uSunCol * pow(max(dot(q / d, uSunDir), 0.0), 6.0) * 0.12;
  // (the city's haze glows from the streets up)
  fc += mix(MAGE, CYAN, 0.5 + 0.5 * sin(atan(q.z, q.x) * 2.0 + 0.6)) * uNeon * 0.09 * exp(-max(vW.y, 0.0) / 60.0);
  return mix(c, fc, clamp(f, 0.0, 0.96));
}
float octW(vec3 w){ vec2 p = abs(w.xz); return max(max(p.x - 40.96, p.y - 51.2), (p.x + p.y - 80.64) * 0.7071); }
/** the camera rides out behind the walls and over the roof net: whatever stands between it and the pitch isn't drawn */
void clearView(){
  float co = octW(cameraPosition);
  if (co > -0.6 && distance(cameraPosition, vW) < 16.0 && octW(vW) < co + 1.6) discard;
  if (cameraPosition.y > 20.2 && vW.y > 20.6 && distance(cameraPosition, vW) < 11.0) discard;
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
    vec3 c = lit(snowOn(vCol.rgb, n), n, vCol.a, ao);
    OUT(air(c, 1.0))`,
  hedge: /* glsl */ `
    vec3 n = normalize(vN);
    vec2 q = vUv2 * 0.8;
    vec4 t = textureGrad(uLeaves, vec2(0.5, 0.0) + (0.02 + 0.96 * fract(q)) * 0.5, dFdx(q) * 0.5, dFdy(q) * 0.5);
    float k = t.a * dot(t.rgb, vec3(0.4, 0.5, 0.1));
    n = normalize(n + (vec3(vn(q * 9.0), vn(q * 9.0 + 7.0), vn(q * 9.0 + 3.0)) - 0.5) * 0.7);
    vec3 alb = vCol.rgb * mix(0.35, 1.75, k) * mix(0.75, 1.15, vn(vW.xz * 0.6));
    vec3 c = lit(snowOn(alb, normalize(vN)), n, 0.03, mix(0.45, 1.0, smoothstep(0.0, 1.0, vW.y)));
    OUT(air(c, 1.0))`,
  leaf: /* glsl */ `
    vec4 t = texture2D(uLeaves, vUv2);
    // (coverage kept as the sprays shrink into the distance, or far trees thin to twigs)
    float lod = max(0.0, log2(max(length(dFdx(vUv2)), length(dFdy(vUv2))) * 1024.0));
    if (t.a * (1.0 + lod * 0.28) < 0.42) discard;
    vec3 n = normalize(vN);
    float r = h1(vId + 1.0);
    vec3 alb = vCol.rgb * t.rgb * 1.75 * mix(vec3(0.86, 0.95, 0.85), vec3(1.14, 1.04, 0.9), r);
    float ao = vCol.a;
    alb = mix(alb, vec3(0.7, 0.74, 0.8), uSnow * smoothstep(0.1, 0.6, n.y) * 0.85);
    vec3 v = normalize(vW - cameraPosition);
    // wrapped light round the crown, and the sun glowing through the leaves from behind
    float ndl = dot(n, uSunDir);
    float wrap = clamp(ndl * 0.65 + 0.35, 0.0, 1.0);
    vec3 c = alb * (uSunCol * wrap * mix(0.35, 1.15, ao) + mix(uGnd, uSky, 0.55 + 0.45 * n.y) * ao);
    c += alb * vec3(1.15, 1.1, 0.5) * uSunCol * pow(max(dot(v, uSunDir), 0.0), 3.0) * 0.8 * ao;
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
    vec3 v = normalize(vW - cameraPosition);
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
    vec3 alb = mix(vCol.rgb * mix(0.4, 1.15, r2), sh, step(0.5, vCol.a));
    vec3 c = lit(alb, n, 0.03, 0.9);
    if (vCol.a > 0.2 && vCol.a < 0.4) {
      // light sticks, in every other hand or so
      if (r2 > 0.55) discard;
      c = team * (2.2 + 2.0 * uEx) + 0.25;
    }
    OUT(air(c, 1.0))`,
};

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

const GLSL_OCT = /* glsl */ `
float octD(vec2 p){ p = abs(p); return max(max(p.x - 40.96, p.y - 51.2), (p.x + p.y - 80.64) * 0.7071); }
vec3 cityAt(vec3 w, vec3 r, float lod){
  // (the street's mirror: the view of the city from mid-pitch, corrected to walls 70 m off)
  vec3 b = vec3(70.0, 90.0, 74.0);
  vec3 t = (b * sign(r) - w) / (sign(r) * max(abs(r), 1e-3));
  vec3 q = w + r * min(t.x, min(t.y, t.z)) - vec3(0.0, 2.5, 0.0);
  return textureLod(uCity, vec3(-q.x, q.y, q.z), lod).rgb;
}`;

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
  vec3 mir;
  if (uCityOn > 0.5) mir = cityAt(vW, r, mix(2.6, 0.5, pud)) * 0.7;
  else {
    // (no mirror on a small GPU: soft streaks of neon standing in the wet instead)
    float a = atan(r.z, r.x);
    mir = mix(MAGE, CYAN, step(0.5, vn(vec2(a * 40.0, 20.0)))) * pow(vn(vec2(a * 40.0, 3.0)), 5.0) * 0.8 + uFogCol;
  }
  c += mir * fr * mix(0.25, 1.0, pud) * (1.0 - uSnow * 0.85);
  OUT(air(c + em, 1.0))`;

function shader(name: string, defs: Record<string, string> = {}, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: 'world-' + name,
    uniforms: U,
    defines: defs,
    vertexShader: VERT,
    fragmentShader: `${COMMON}${name.startsWith('ground') ? GLSL_OCT : ''}\nvoid main(){ ${name === 'ground_park' ? GROUND_PARK : name === 'ground_tokyo' ? GROUND_TOKYO : FRAG[name]} ${TAIL} }`,
    ...extra,
  });
  return m;
}

const MATS = new Map<string, THREE.ShaderMaterial>();
function material(name: string): THREE.ShaderMaterial {
  let m = MATS.get(name);
  if (!m) {
    const defs: Record<string, string> = name === 'leaf' ? { W_LEAF: '' } : name === 'cloth' ? { W_CLOTH: '' } : name === 'people' ? { W_PEOPLE: '' } : {};
    m = shader(FRAG[name] ? name : 'solid', defs, { side: name === 'leaf' || name === 'cloth' ? THREE.DoubleSide : THREE.FrontSide });
    MATS.set(name, m);
  }
  return m;
}

/** a mesh's colours as four floats under our own name (three reads `color` its own way) */
function prepare(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.attributes.color as THREE.BufferAttribute | undefined;
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    a[i * 4] = c ? c.getX(i) : 0.5;
    a[i * 4 + 1] = c ? c.getY(i) : 0.5;
    a[i * 4 + 2] = c ? c.getZ(i) : 0.5;
    a[i * 4 + 3] = c && c.itemSize > 3 ? c.getW(i) : 0.3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.attributes.position);
  out.setAttribute('normal', g.attributes.normal);
  // (glTF counts v down from the top; the textures and the facades' metres here count up)
  const uv = new Float32Array(n * 2);
  const u = g.attributes.uv as THREE.BufferAttribute | undefined;
  if (u) for (let i = 0; i < n; i++) uv.set([u.getX(i), 1 - u.getY(i)], i * 2);
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aCol', new THREE.BufferAttribute(a, 4));
  out.setIndex(g.index);
  return out;
}

/** many placed meshes as one: positions and normals in place, each copy numbered (aId) so its windows and
 * lights still go their own way */
function bakeAll(list: { geo: THREE.BufferGeometry; at: THREE.Matrix4 }[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const { geo } of list) {
    nv += geo.attributes.position.count;
    ni += geo.index ? geo.index.count : geo.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 4), aid = new Float32Array(nv);
  const idx = new Uint32Array(ni);
  const p = new THREE.Vector3(), nm = new THREE.Matrix3();
  let v = 0, i = 0;
  list.forEach(({ geo, at }, k) => {
    const P = geo.attributes.position, N = geo.attributes.normal, n = P.count;
    nm.getNormalMatrix(at);
    for (let j = 0; j < n; j++) {
      p.fromBufferAttribute(P, j).applyMatrix4(at).toArray(pos, (v + j) * 3);
      p.fromBufferAttribute(N, j).applyMatrix3(nm).normalize().toArray(nor, (v + j) * 3);
      aid[v + j] = k;
    }
    uv.set(geo.attributes.uv.array as Float32Array, v * 2);
    col.set(geo.attributes.aCol.array as Float32Array, v * 4);
    if (geo.index) for (let j = 0; j < geo.index.count; j++) idx[i++] = geo.index.getX(j) + v;
    else for (let j = 0; j < n; j++) idx[i++] = v + j;
    v += n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  g.setAttribute('aId', new THREE.BufferAttribute(aid, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** Chromebook mode: a crown on half its leaf cards, each drawn bigger to cover for the one that's gone */
function thin(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ix = g.index;
  if (!ix) return g;
  const P = (g.attributes.position as THREE.BufferAttribute).clone();
  const keep: number[] = [];
  const c = new THREE.Vector3(), p = new THREE.Vector3();
  for (let q = 0; q + 5 < ix.count; q += 12) {
    const four = [...new Set([0, 1, 2, 3, 4, 5].map((k) => ix.getX(q + k)))];
    c.set(0, 0, 0);
    for (const k of four) c.add(p.fromBufferAttribute(P, k));
    c.multiplyScalar(1 / four.length);
    for (const k of four) {
      p.fromBufferAttribute(P, k).sub(c).multiplyScalar(1.38).add(c);
      P.setXYZ(k, p.x, p.y, p.z);
    }
    for (let k = 0; k < 6; k++) keep.push(ix.getX(q + k));
  }
  g.setAttribute('position', P);
  g.setIndex(keep);
  return g;
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0;
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

/** built once per map, in metres with z up (the arena's root turns and scales it) */
export function buildWorld(id: MapId): WorldView {
  const lean = chromebook();
  const group = new THREE.Group();
  group.name = 'world-' + id;
  // (the root is in centimetres)
  group.scale.setScalar(100);
  const beams: THREE.Vector3[] = [];
  const pools: THREE.Vector3[] = [];
  const rows: THREE.Matrix4[] = [];
  const rail: THREE.Vector3[] = [];
  /** the pieces moved by hand: the train, the koi, the flying cars */
  const kit = new Map<string, { geo: THREE.BufferGeometry; mat: string }[]>();
  const casters: THREE.Mesh[] = [];
  if (TEX.leaves) U.uLeaves.value = TEX.leaves;
  if (TEX.signs) U.uSigns.value = TEX.signs;

  const file = FILES.get(id);
  if (file) {
    file.scene.updateMatrixWorld(true);
    const sets = new Map<string, { geo: THREE.BufferGeometry; mat: string; at: THREE.Matrix4[]; name: string }>();
    file.scene.traverse((o) => {
      const own = o.name.replace(/[._]?\d+$/, '');
      if (!(o as THREE.Mesh).isMesh) {
        const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
        if (o.name.startsWith('beam')) beams.push(p);
        else if (o.name.startsWith('pool')) pools.push(p);
        else if (o.name.startsWith('crowd')) rows.push(o.matrixWorld.clone());
        else if (/^rail\d\d\d/.test(o.name) && !o.children.length) rail[Number(o.name.slice(4, 7))] = p;
        return;
      }
      const m = o as THREE.Mesh;
      // (a mesh with several materials comes in as a group of parts: the group has the thing's name)
      const parent = m.parent && m.parent !== file.scene ? m.parent.name : o.name;
      const nm = parent.startsWith('d_') || own.startsWith('d_') ? 'd_' : parent;
      if (lean && nm === 'd_') return;
      const mt = (m.material as THREE.Material).name.replace(/\.\d+$/, '');
      const base = parent.replace(/^d_/, '');
      for (const k of ['train', 'koi', 'flyer', 'person_a', 'person_b'])
        if (base.startsWith(k)) {
          if (!kit.has(k)) kit.set(k, []);
          kit.get(k)!.push({ geo: prepare(m.geometry), mat: mt });
          return;
        }
      const key = m.geometry.uuid;
      let s = sets.get(key);
      if (!s) sets.set(key, (s = { geo: m.geometry, mat: mt, at: [], name: base }));
      s.at.push(m.matrixWorld.clone());
    });
    // what stands still: every copy of everything with the same surface, one mesh
    const still = new Map<string, { geo: THREE.BufferGeometry; at: THREE.Matrix4 }[]>();
    for (const s of sets.values()) {
      if (s.mat !== 'leaf' && s.mat !== 'cloth') {
        // (the skyline apart: it's too far off to throw a shade on the park)
        const k = s.mat + (/^sky/.test(s.name) ? '|far' : '');
        if (!still.has(k)) still.set(k, []);
        const geo = prepare(s.geo);
        for (const at of s.at) still.get(k)!.push({ geo, at });
        continue;
      }
      const im = new THREE.InstancedMesh(lean && s.mat === 'leaf' ? thin(prepare(s.geo)) : prepare(s.geo), material(s.mat), s.at.length);
      s.at.forEach((x, i) => im.setMatrixAt(i, x));
      im.name = s.name;
      im.computeBoundingSphere();
      group.add(im);
      // (what's near enough and solid enough to throw a shadow on the ground)
      if (id === 'park') casters.push(im);
    }
    for (const [k, list] of still) {
      const m = new THREE.Mesh(bakeAll(list), material(k.split('|')[0]));
      m.name = k;
      group.add(m);
      if (id === 'park' && ['solid', 'hedge', 'screen'].includes(k)) casters.push(m);
    }
  }

  // the crowds, a seat every 62 cm along each row
  const people = [kit.get('person_a'), kit.get('person_b')];
  if (people[0]?.length) {
    const r = rng(5);
    const at: THREE.Matrix4[][] = [[], []];
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), turn = new THREE.Quaternion();
    for (const m of rows) {
      m.decompose(v, q, s);
      const n = Math.floor(s.x / 0.62);
      for (let k = 0; k < n; k++) {
        if (r() > (lean ? 0.2 : 0.84)) continue;
        const p = new THREE.Vector3((k + 0.5) * 0.62 - s.x / 2 + (r() - 0.5) * 0.1, 0, 0).applyQuaternion(q).add(v);
        const up = r() < 0.2 ? 1 : 0;
        const z = 0.92 + r() * 0.16;
        at[up].push(new THREE.Matrix4().compose(p, turn.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (r() - 0.5) * 0.5).multiply(q), new THREE.Vector3(z, z, z)));
      }
    }
    at.forEach((list, k) => {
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
    const g = new THREE.CircleGeometry(id === 'park' ? 2600 : 620, 72);
    const n = g.attributes.position.count;
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(n), 1));
    const m = new THREE.Mesh(g, shader(id === 'park' ? 'ground_park' : 'ground_tokyo'));
    m.position.z = -0.07;
    m.name = 'ground';
    group.add(m);
  }

  const movers: ((t: number) => void)[] = [];
  if (id === 'tokyo') {
    // (kept together: the mirrors are captured without them, or they'd leave a still ghost in every one)
    const run = new THREE.Group();
    run.name = 'movers';
    group.add(run);
    if (rail.length) movers.push(train(run, kit.get('train') ?? [], rail));
    if (kit.has('koi')) movers.push(koi(run, kit.get('koi')![0].geo));
    if (kit.has('flyer')) movers.push(traffic(run, kit.get('flyer')!, lean ? 40 : 120));
    movers.push(petals(run, lean ? 160 : 520, new THREE.Color(1.0, 0.55, 0.8)));
    for (const m of movers) m(0);
  }

  // ---- the ground's shade
  const size = lean ? 1024 : 2048;
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: lean ? 2 : 8 });
  const lean2 = { value: new THREE.Vector2() };
  const blend = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide } as const;
  const shadeM = new THREE.ShaderMaterial({ uniforms: { uLean: lean2 }, vertexShader: SHADE_VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }', ...blend });
  const shadeL = new THREE.ShaderMaterial({ uniforms: { uLean: lean2, uLeaves: U.uLeaves }, vertexShader: SHADE_VERT, fragmentShader: 'uniform sampler2D uLeaves; varying vec2 vUv2; void main(){ if (texture2D(uLeaves, vUv2).a < 0.4) discard; gl_FragColor = vec4(0.92, 0.0, 0.0, 1.0); }', ...blend });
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
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(id === 'park' ? 13 : 11, id === 'park' ? 13 : 11), poolM, pools.length);
    pools.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, 0)));
    im.frustumCulled = false;
    im.renderOrder = 2;
    shadeScene.add(im);
  }
  let want = '', have = '';

  return {
    group,
    beams,
    setLook(t, map) {
      const lit = t.day > 0.25;
      U.uSunDir.value.set(...t.keyDir).normalize();
      const PI = Math.PI;
      // (what the pitch gets from three's lights, for the same surfaces: over π)
      U.uSunCol.value.setRGB(...t.keyCol).multiplyScalar(lit ? (t.keyI / PI) * 1.25 : 0);
      const env = t.envI * 0.42;
      U.uSky.value.setRGB(...t.hemiSky).multiplyScalar(t.hemiI / PI + (lit ? env : env * 0.06));
      U.uGnd.value.setRGB(...t.hemiGround).multiplyScalar(t.hemiI / PI + (lit ? env * 0.8 : env * 0.05));
      if (!lit) U.uSky.value.multiplyScalar(0.42);
      U.uFogCol.value.setRGB(...t.fog);
      U.uZen.value.setRGB(...t.zenith);
      const thick = ({ fog: 22, blizzard: 20, storm: 8, rain: 5, snow: 3, cloudy: 1.6 } as Record<string, number>)[t.wx ?? ''] ?? 1;
      U.uHaze.value = (id === 'tokyo' ? 0.0021 : lit ? 0.00022 + (1 - t.day) * 0.0003 : 0.0005) * (id === 'tokyo' ? Math.min(thick, 6) * 0.5 + 0.5 : thick);
      U.uNight.value = 1 - Math.min(1, Math.max(0, t.day * 1.5 - 0.25));
      U.uFlood.value = t.floods ? (id === 'tokyo' ? 0.34 : 0.62 * (1 - t.day * 0.85)) : 0;
      U.uNeon.value = id === 'tokyo' ? 0.55 : 0;
      U.uSnow.value = map.snow;
      U.uWet.value = t.wx === 'rain' || t.wx === 'storm' ? 1 : id === 'tokyo' ? 0.45 : 0;
      const [kx, ky, kz] = t.keyDir;
      // (three's frame to the ground's: x, −z; per metre of height)
      lean2.value.set(kx / Math.max(ky, 0.08), -kz / Math.max(ky, 0.08));
      const sunny = lit && t.disc > 0;
      for (const c of shadeScene.children) if ((c as THREE.Mesh).material !== poolM) c.visible = sunny;
      want = `${kx},${ky},${kz},${sunny}`;
      WORLD_U.uShade.value = rt.texture;
    },
    bake(r) {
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

/** two great koi in light, one in each team's colour, circling each other over the ground */
function koi(group: THREE.Group, geo: THREE.BufferGeometry): (t: number) => void {
  const fish = [new THREE.Color(0.05, 0.42, 1.0), new THREE.Color(1.0, 0.33, 0.05)].map((c, i) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: U.uT, uEx: U.uEx, uC: { value: c }, uPh: { value: i * 2.4 }, uHaze: U.uHaze },
      vertexShader: /* glsl */ `
        attribute vec4 aCol; uniform float uT, uPh; varying vec3 vN; varying vec3 vW; varying vec2 vU; varying vec3 vC; varying vec3 vP;
        void main(){
          vec3 p = position; vC = aCol.rgb; vU = uv; vP = p;
          // a wave down the body, widest at the tail; the fins row
          float s = 0.42 - p.x;
          float ph = uT * 2.3 + uPh - s * 5.2;
          float amp = 0.012 + 0.13 * s * s;
          p.y += sin(ph) * amp;
          if (vC.r > 0.7 && vC.r < 0.9) p.z += sin(uT * 1.9 + p.x * 8.0 + uPh) * abs(p.y) * 0.18;
          vec3 n = normal; n.x += cos(ph) * amp * 5.2 * sign(n.y) * 0.6;
          vN = normalize(mat3(modelMatrix) * n);
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT, uEx, uHaze; uniform vec3 uC; varying vec3 vN; varying vec3 vW; varying vec2 vU; varying vec3 vC; varying vec3 vP;
        float h2(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
          return mix(mix(h2(i), h2(i+vec2(1,0)), u.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), u.x), u.y); }
        void main(){
          vec3 v = normalize(cameraPosition - vW);
          float rim = pow(1.0 - min(abs(dot(normalize(vN), v)), 1.0), 1.8);
          vec3 c;
          float a;
          if (vC.r < 0.1) {
            // the body: overlapping scales edged in light, white patches down the back
            vec2 q = vec2(vU.x * 30.0, vU.y * 22.0);
            q.x += 0.5 * mod(floor(q.y), 2.0);
            vec2 f = fract(q) - vec2(0.1, 0.5);
            float sc = smoothstep(0.5, 0.62, length(f * vec2(0.8, 1.0))) * step(0.16, vU.x);
            float patch_ = smoothstep(0.5, 0.58, vn(vec2(vP.x * 7.0 + uC.r * 9.0, vP.y * 5.0 + 3.0))) * smoothstep(-0.02, 0.05, vP.z);
            vec3 base = mix(uC, vec3(1.0, 0.93, 0.9), patch_ * 0.75);
            c = base * (0.2 + sc * 0.55 + rim * 2.3 + patch_ * 0.35);
          } else if (vC.r < 0.5) c = vec3(3.0);
          else {
            // fins and tail: rays running out, bright along the edge
            float ray = 0.35 + 0.65 * pow(abs(sin(vU.y * 60.0)), 3.0);
            c = uC * (0.25 + ray * 0.6 + smoothstep(0.75, 1.0, vU.x) * 1.8);
          }
          // drawn in light: scan lines climbing it, a flicker now and then
          float line = 0.72 + 0.28 * sin(vW.y * 9.0 - uT * 7.0);
          float fl = 0.93 + 0.07 * sin(uT * 23.0) - 0.35 * step(0.985, h2(vec2(floor(uT * 14.0), 1.0)));
          float sweep = 1.0 + 1.3 * smoothstep(0.05, 0.0, abs(fract(vP.x * 0.8 + uT * 0.22) - 0.5));
          float d = length(cameraPosition - vW);
          gl_FragColor = vec4(c * line * fl * sweep * (0.8 + uEx * 0.9) * exp(-d * uHaze * 0.5), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = 7;
    m.scale.setScalar(38);
    group.add(m);
    return m;
  });
  const p = (t: number, i: number, o: THREE.Vector3) => {
    const a = t * 0.16 + i * Math.PI;
    return o.set(Math.cos(a) * 40, Math.sin(a) * 52, 40 + Math.sin(a * 2 + i) * 6);
  };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), m4 = new THREE.Matrix4();
  return (t) => {
    fish.forEach((f, i) => {
      p(t, i, A);
      p(t + 0.4, i, B);
      X.copy(B).sub(A).normalize();
      // (leaning into the turn)
      Z.set(-A.x * 0.006, -A.y * 0.006, 1).normalize();
      Y.crossVectors(Z, X).normalize();
      Z.crossVectors(X, Y);
      f.position.copy(A);
      f.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
    });
  };
}

/** lanes of flying cars between the towers, white coming, red going */
function traffic(group: THREE.Group, parts: { geo: THREE.BufferGeometry; mat: string }[], n: number): (t: number) => void {
  // lanes: (offset, height, along x or y, direction, speed)
  const lanes: [number, number, 0 | 1, 1 | -1, number][] = [
    [104, 34, 1, 1, 26],
    [111, 37, 1, -1, 30],
    [-104, 44, 1, -1, 28],
    [-112, 47, 1, 1, 24],
    [126, 52, 0, 1, 30],
    [134, 55, 0, -1, 26],
    [-128, 40, 0, -1, 28],
    [-136, 62, 0, 1, 33],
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
