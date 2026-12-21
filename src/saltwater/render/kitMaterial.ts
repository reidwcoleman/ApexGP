import * as THREE from 'three';

/**
 * The one material every Blender-built asset draws with (MeshStandard / MeshPhysical with the
 * shader extended):
 *  - albedo, normal (derivative tangent frame) and roughness from the scanned texture arrays,
 *    picked per vertex by aMat.x (the layer), tinted by the vertex colour
 *  - the baked Cycles AO (uv1) as AO and as grime in the albedo, plus street grime near the
 *    ground
 *  - flag 1 paint: takes the instance tint (iTint) or uPaint
 *  - flag 2 glass: dark reflective glazing with an interior-mapped room behind every pane
 *    (lights on at night, blinds, curtains)
 *  - flag 4 emissive: neon / lamps (light groups for cars: head, brake, indicators, sirens)
 *  - flag 8 foliage: wind sway, softer lighting through the leaves
 *  - flag 16 clearcoat (car paint, chrome) on physical materials
 *  - flag 32 indoors: lit by the ceiling (uIndoor), hardly by the sky
 */

export interface KitUniforms {
  uTime: THREE.IUniform<number>;
  uNight: THREE.IUniform<number>;
  uWind: THREE.IUniform<number>;
  uWet: THREE.IUniform<number>;
  /** what the lamps in a room send back, per unit of albedo */
  uIndoor: THREE.IUniform<THREE.Vector3>;
  /** the buildings as seen from above: paint, and height (world/city.ts heightField), and where that picture lies */
  tCityH: THREE.IUniform<THREE.Texture | null>;
  uCityH: THREE.IUniform<THREE.Vector4>;
}

export const shared: KitUniforms = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uWind: { value: 1 },
  uWet: { value: 0 },
  uIndoor: { value: new THREE.Vector3(1.3, 1.2, 1.04) },
  tCityH: { value: null },
  uCityH: { value: new THREE.Vector4(0, 0, 1, 1) },
};

export interface KitMatOptions {
  albedo: THREE.DataArrayTexture;
  normal: THREE.DataArrayTexture;
  ao?: THREE.Texture | null;
  instanced?: boolean;
  physical?: boolean;
  /** car state: [head, brake, indL, indR] 0..1 and siren phase */
  car?: boolean;
  /** the cars' own textures (one picture a part, not scans that tile), their shade per vertex in uv1.x */
  tex?: boolean;
  /** drawn by a Batch (render/batch.ts): the tint and the lamps come from its table */
  batch?: boolean;
  /** world-space grime near the ground (buildings) */
  grime?: boolean;
  /** neon / emissive strength multiplier */
  emissive?: number;
}

/**
 * Paint jobs (entities/mods.ts): uFinish = finish, livery, half the car's length, its height; uPaint2 the second colour.
 * p is in the car's frame (nose +z), f how edge-on the panel is seen. Shared with the light renderer (lite/twins.ts).
 */
export const CAR_SKIN = /* glsl */ `
uniform vec3 uPaint2;
uniform vec4 uFinish;
vec3 skHue(float h) { return pow(clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0), vec3(1.8)); }
float skH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float skN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(skH(i), skH(i + vec3(1,0,0)), f.x), mix(skH(i + vec3(0,1,0)), skH(i + vec3(1,1,0)), f.x), f.y), mix(mix(skH(i + vec3(0,0,1)), skH(i + vec3(1,0,1)), f.x), mix(skH(i + vec3(0,1,1)), skH(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 carSkin(vec3 c, vec3 p, float up, float f, float t) {
  float fin = floor(uFinish.x + 0.5), lv = floor(uFinish.y + 0.5), L = uFinish.z, H = uFinish.w;
  if (fin == 4.0) c = mix(c, uPaint2, f * f);
  else if (fin == 5.0) c = skHue(0.55 + f * 0.75 + up * 0.12) * 0.55 + 0.01;
  else if (fin == 6.0) c = skHue(t * 0.14 + p.z * 0.13 + p.y * 0.08) * 0.75 + 0.01;
  else if (fin == 3.0) c = mix(vec3(0.82), c, 0.55);
  if (lv < 0.5) return c;
  vec3 c2 = uPaint2;
  float k = 0.0;
  if (lv == 1.0) k = 1.0 - smoothstep(0.10, 0.115, abs(abs(p.x) - 0.17));
  else if (lv == 2.0) {
    // flames licking back from the nose
    float u = (L - p.z) / (2.0 * L);
    float w = p.y * 8.5 + abs(p.x) * 4.0 + sin(p.z * 2.6) * 0.8;
    float len = 0.2 + 0.36 * pow(abs(sin(w)), 1.6) + 0.1 * sin(w * 0.37 + 1.0);
    k = 1.0 - smoothstep(len - 0.012, len, u);
    c2 = mix(uPaint2, vec3(1.0, 0.62, 0.02), smoothstep(len - 0.06, len - 0.16, u));
  } else if (lv == 3.0) k = 1.0 - smoothstep(-0.012, 0.012, p.y - (H * 0.4 + 0.16 * sin(p.z * 0.9 + 0.5)));
  else if (lv == 4.0) k = mod(floor(p.x * 3.4 + 20.0) + floor(p.y * 3.4) + floor(p.z * 3.4 + 40.0), 2.0);
  else if (lv == 5.0) {
    float n = skN(p * 2.3 + 4.0) * 0.65 + skN(p * 5.1) * 0.35;
    k = smoothstep(0.5, 0.52, n);
    c = mix(c, c * 0.28, smoothstep(0.37, 0.35, n));
  } else if (lv == 6.0) {
    float n = sin(p.z * 8.5 + skN(p * vec3(2.0, 2.4, 1.6)) * 7.0 + abs(p.x) * 2.0);
    k = smoothstep(0.35, 0.45, n - skN(p * 3.1) * 0.35);
  } else if (lv == 7.0) {
    // lightning down the sides
    float y = H * 0.46 + (abs(fract(p.z * 0.9) - 0.5) - 0.25) * 0.5 + (skN(vec3(p.z * 5.0, 1.0, 2.0)) - 0.5) * 0.12;
    k = 1.0 - smoothstep(0.045, 0.06, abs(p.y - y));
  }
  return mix(c, c2, clamp(k, 0.0, 1.0));
}`;

const COMMON = /* glsl */ `
uniform highp sampler2DArray tAlbedo;
uniform highp sampler2DArray tNormal;
uniform float uTime;
uniform float uNight;
uniform float uWet;
uniform vec3 uIndoor;
uniform vec3 uPaint;
uniform vec4 uLights;
uniform float uSiren;
uniform float uEmissive;
varying vec4 vKMat;
varying vec4 vKCol;
varying vec2 vKUv;
varying vec3 vKWorld;
varying vec3 vKWorldN;
varying vec3 vKTint;
varying float vKSeed;
#ifdef KIT_TEX
varying float vKAo;
#endif
#ifdef KIT_DENTS
uniform vec4 uDent[6];
uniform vec3 uDentN[6];
varying float vKDent;
varying vec3 vKCar;
#endif
float kHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float kHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float kNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(kHash(i), kHash(i + vec2(1.0, 0.0)), u.x), mix(kHash(i + vec2(0.0, 1.0)), kHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float kFbm(vec2 p) { return kNoise(p) * 0.55 + kNoise(p * 2.07 + 3.1) * 0.3 + kNoise(p * 4.3 + 7.7) * 0.15; }
`;

export function makeKitMaterial(o: KitMatOptions): THREE.MeshStandardMaterial {
  const M = o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new M({ color: 0xffffff, roughness: 1, metalness: 0 }) as THREE.MeshStandardMaterial;
  if (o.physical) {
    const p = mat as THREE.MeshPhysicalMaterial;
    p.clearcoat = 1;
    p.clearcoatRoughness = 0.06;
  }
  // (cars are open underneath and thin: drawn from both sides the shadow is whole and starts at the tyres)
  if (o.car) mat.shadowSide = THREE.DoubleSide;
  if (o.ao) {
    mat.aoMap = o.ao;
    mat.aoMap.channel = 1;
    mat.aoMapIntensity = 1;
  }
  const uniforms = {
    tAlbedo: { value: o.albedo },
    tNormal: { value: o.normal },
    uPaint: { value: new THREE.Color(1, 1, 1) },
    uLights: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSiren: { value: -1 },
    uEmissive: { value: o.emissive ?? 1 },
    // (a car's dents: where (its own frame) and how deep, and which way the metal went; entities/vehicle.ts)
    ...(o.car && !o.instanced ? { uDent: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uDentN: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 1)) }, uPaint2: { value: new THREE.Color(1, 1, 1) }, uFinish: { value: new THREE.Vector4(0, 0, 2.2, 1.4) } } : {}),
  };
  mat.userData.kit = uniforms;
  const defs: Record<string, string> = {};
  if (o.instanced) defs.KIT_ITINT = '';
  if (o.grime) defs.KIT_GRIME = '';
  if (o.ao) defs.KIT_AO = '';
  if (o.car) defs.KIT_CAR = '';
  if (o.tex) defs.KIT_TEX = '';
  if (o.batch) defs.KIT_BATCH = '';
  if (o.car && !o.instanced) defs.KIT_DENTS = '';
  mat.defines = { ...(mat.defines ?? {}), ...defs };
  mat.customProgramCacheKey = () => 'kit' + Object.keys(defs).join(',') + (o.physical ? 'p' : 's');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${COMMON}
attribute vec4 aMat;
attribute vec4 color;
#ifdef KIT_TEX
attribute vec2 uv1;
#endif
#ifdef KIT_BATCH
flat varying float vKLit;
#elif defined(KIT_ITINT)
attribute vec3 iTint;
#endif
uniform float uWind;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
#ifdef KIT_DENTS
// crumpled metal: the skin pushed in round each hit, creased, and its normals broken up with it
vec3 kPush = vec3(0.0);
vKDent = 0.0;
for (int i = 0; i < 6; i++) {
  if (uDent[i].w <= 0.0) continue;
  vec3 dv = position - uDent[i].xyz;
  float kr = 0.42 + uDent[i].w * 1.6;
  float kd = length(dv * vec3(1.0, 1.15, 1.0)) / kr;
  if (kd >= 1.0) continue;
  float ks = 1.0 - kd * kd;
  float kw = sin(position.x * 17.0 + position.y * 23.0) * sin(position.z * 19.0 - position.y * 13.0);
  kPush += uDentN[i] * uDent[i].w * ks * (0.85 + 0.35 * kw);
  objectNormal = normalize(objectNormal + (dv / kr * 0.9 + vec3(kw, 0.0, -kw) * 0.22) * ks * min(1.0, uDent[i].w * 7.0));
  vKDent = max(vKDent, ks * min(1.0, uDent[i].w * 7.0));
}
#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef KIT_DENTS
transformed += kPush;
vKCar = position;
#endif
vKMat = aMat;
vKCol = color;
vKUv = uv;
#ifdef KIT_TEX
vKAo = uv1.x;
#endif
#ifdef KIT_BATCH
vec4 kTab = getBatchingColor(getIndirectIndex(gl_DrawID));
vKTint = kTab.rgb;
vKLit = kTab.a;
#elif defined(KIT_ITINT)
vKTint = pow(iTint, vec3(2.2));
#else
vKTint = uPaint;
#endif
vKSeed = 0.0;
#ifdef USE_INSTANCING
vKSeed = kHash(instanceMatrix[3].xz * 0.137);
#endif
#ifdef USE_BATCHING
vKSeed = kHash(batchingMatrix[3].xz * 0.137);
#endif
// foliage: sway with height, gusts travelling across the city
if (mod(floor(aMat.z / 8.0), 2.0) > 0.5) {
  vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
#ifdef USE_INSTANCING
  wp0 = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
#endif
#ifdef USE_BATCHING
  wp0 = (modelMatrix * batchingMatrix * vec4(position, 1.0)).xyz;
#endif
  float h = max(0.0, position.y - 1.0);
  float gust = 0.6 + 0.4 * sin(uTime * 0.7 + wp0.x * 0.02 + wp0.z * 0.015);
  float sway = h * 0.012 * uWind * gust;
  transformed.x += sin(uTime * 1.7 + wp0.x * 0.3 + wp0.z * 0.2) * sway;
  transformed.z += cos(uTime * 1.3 + wp0.z * 0.3) * sway * 0.7;
  transformed.y += sin(uTime * 3.1 + position.x * 4.0 + position.z * 3.0) * 0.02 * h * 0.08 * uWind;
}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
{
  vec4 kwp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  kwp = instanceMatrix * kwp;
#endif
#ifdef USE_BATCHING
  kwp = batchingMatrix * kwp;
#endif
  kwp = modelMatrix * kwp;
  vKWorld = kwp.xyz;
  vec3 kn = objectNormal;
#ifdef USE_INSTANCING
  kn = mat3(instanceMatrix) * kn;
#endif
#ifdef USE_BATCHING
  kn = mat3(batchingMatrix) * kn;
#endif
  vKWorldN = normalize(mat3(modelMatrix) * kn);
}`,
      );
    // (a batch's table is the paint, not a tint over everything)
    if (o.batch) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${COMMON}
#ifdef KIT_BATCH
flat varying float vKLit;
#endif
#ifdef KIT_DENTS
${CAR_SKIN}
#endif
#ifdef KIT_CAR
uniform sampler2D tCityH;
uniform vec4 uCityH;
/** what stands down the street in this direction: a facade's colour with its windows, and how surely it is there */
vec4 kStreetSeen(vec3 p, vec3 r) {
  if (r.y > 0.85) return vec4(0.0);
  vec3 q = vec3(p.x, max(p.y, 0.6), p.z);
  vec3 d = normalize(vec3(r.x, max(r.y, 0.015), r.z));
  float t = 7.0, sure = 0.0;
  vec3 got = vec3(0.0);
  for (int i = 0; i < 14; i++) {
    vec3 a = q + d * t;
    vec2 cu = (a.xz - uCityH.xy) / uCityH.zw;
    if (cu.x < 0.0 || cu.y < 0.0 || cu.x > 1.0 || cu.y > 1.0) break;
    vec4 c = texture2D(tCityH, cu);
    float top = c.a * 255.0;
    float here = smoothstep(-1.0, 7.0, top - a.y) * step(0.004, c.a) * exp(-t * 0.006) * (1.0 - sure);
    if (here > 0.01) {
      // (what it has gathered is blended, never cut: the edge of the paint's colour is divided back out)
      float along = abs(d.x) > abs(d.z) ? a.z : a.x;
      vec2 g = fract(vec2(along / 3.1, a.y / 3.3));
      float win = smoothstep(0.1, 0.4, g.x) * smoothstep(0.95, 0.65, g.x) * smoothstep(0.15, 0.45, g.y) * smoothstep(0.98, 0.7, g.y);
      vec3 wall = c.r < 0.02 * c.a ? vec3(0.09, 0.13, 0.16) : pow(c.rgb, vec3(2.2)) * 0.62;
      float lit = step(0.62, kHash(floor(vec2(along / 3.1, a.y / 3.3)) + 3.0));
      vec3 day = mix(wall, vec3(0.035, 0.045, 0.055), win * 0.45) * 1.5;
      vec3 dark = wall * 0.03 + vec3(1.0, 0.72, 0.42) * win * lit * 0.5;
      got += mix(day, dark, uNight) * here;
      sure += here;
      if (sure > 0.95) break;
    }
    t = t * 1.2 + 1.6;
  }
  return sure > 0.0 ? vec4(got / sure, sure * 0.8) : vec4(0.0);
}
#endif
mat3 kTBN(vec3 eye_pos, vec3 surf_norm, vec2 uv) {
  vec3 q0 = dFdx(eye_pos); vec3 q1 = dFdy(eye_pos);
  vec2 st0 = dFdx(uv); vec2 st1 = dFdy(uv);
  vec3 q1perp = cross(q1, surf_norm); vec3 q0perp = cross(surf_norm, q0);
  vec3 T = q1perp * st0.x + q0perp * st1.x;
  vec3 B = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return mat3(T * sc, B * sc, surf_norm);
}
// a shop behind its window: five metres of it to a unit, shelves of stock round the walls, a table of it in the middle,
// strip lights in the ceiling. Worked out in metres from the street, so it stays put whatever the panes are.
vec3 kHue(float h, float sat, float v) { return v * mix(vec3(1.0), 0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + h)), sat); }
// a person seen side-on through a window: 0..1 coverage of a silhouette standing at x0 (room units: storey = 1)
float kPerson(vec2 a, float x0, float h) {
  float head = 1.0 - smoothstep(0.03, 0.038, length(vec2((a.x - x0) * 1.3, a.y - h * 0.9)));
  float body = step(abs(a.x - x0), 0.045 - 0.012 * step(a.y, h * 0.42)) * step(a.y, h * 0.8) * step(0.0, a.y);
  float arms = step(abs(a.x - x0), 0.065) * step(h * 0.48, a.y) * step(a.y, h * 0.78);
  return max(head, max(body, arms));
}
vec3 kGoods(vec2 q, float style, float seed) {
  float kind = fract(style * 13.7);
  vec3 wall = mix(mix(vec3(0.66, 0.58, 0.48), vec3(0.74, 0.75, 0.73), step(0.45, fract(style * 5.7))), vec3(0.34, 0.42, 0.4), step(0.82, fract(style * 5.7)));
  if (kind < 0.36) {
    // a corner shop: shelves every 38 cm up to head height, what is on them in runs of the same thing
    if (q.y > 2.15) return wall * 0.7;
    float row = floor(q.y / 0.38), f = fract(q.y / 0.38), run = floor(q.x / 0.62), k = kHash(vec2(run, row + seed * 7.0));
    float w = 0.055 + 0.09 * k, g = fract(q.x / w), h = 0.5 + 0.36 * kHash(vec2(run * 3.0, row + seed));
    vec3 a = kHue(k * 0.9 + style, 0.55, 0.28 + 0.5 * kHash(vec2(run + 4.0, row)));
    a *= 0.82 + 0.25 * smoothstep(0.1, 0.4, g) - 0.2 * smoothstep(0.6, 0.95, g);
    a = mix(a, vec3(0.85, 0.82, 0.75), step(0.3, f / h) * step(f / h, 0.62) * step(0.4, k));
    vec3 c = mix(vec3(0.16, 0.15, 0.14), a, step(f, h) * step(0.06, f));
    return mix(c, vec3(0.5, 0.48, 0.45), step(f, 0.07));
  }
  if (kind < 0.6) {
    // electronics: a wall of televisions, all on, over a counter of phones
    if (q.y > 0.9 && q.y < 2.4) {
      vec2 cell = vec2(floor(q.x / 0.95), floor((q.y - 0.9) / 0.5)), f = vec2(fract(q.x / 0.95), fract((q.y - 0.9) / 0.5));
      if (f.x > 0.06 && f.x < 0.94 && f.y > 0.1 && f.y < 0.9) {
        float ch = kHash(cell + seed + floor(uTime * 0.25 + kHash(cell) * 4.0));
        return kHue(ch + f.y * 0.3, 0.7, 1.1 + 0.4 * kNoise(f * 6.0 + uTime * 0.3)) * (0.75 + 0.25 * step(0.5, fract(f.y * 40.0)));
      }
      return vec3(0.04);
    }
    if (q.y < 0.95 && q.y > 0.85) return vec3(0.75, 0.76, 0.78);
    return q.y < 0.85 ? vec3(0.18, 0.19, 0.21) : wall * 0.6;
  }
  if (kind < 0.7) {
    // clothes: rails at two heights, sleeve after sleeve in a season's few colours
    float lo = step(q.y, 1.25), y0 = mix(1.35, 0.35, lo), y = (q.y - y0) / 0.8, n = floor(q.x / 0.07), k = kHash(vec2(floor(q.x / 0.9) + lo * 5.0, seed)), gap = step(0.25, fract(q.x / 1.9 + lo * 0.37));
    float drop = 0.12 + 0.3 * kHash(vec2(n, lo));
    vec3 a = mix(kHue(style + floor(k * 3.0) * 0.21, 0.5, 0.62), vec3(0.8, 0.78, 0.74), step(0.66, k)) * (0.6 + 0.5 * sin(fract(q.x / 0.07) * 3.14));
    float on = step(drop, y) * step(y, 1.0) * gap;
    vec3 c = mix(wall * 0.9, a, on);
    return mix(c, vec3(0.2), step(abs(q.y - y0 - 0.82), 0.012));
  }
  // a lobby or a cafe: panelled below, plaster above, a picture, a lamp on the wall
  vec3 c = q.y < 1.05 ? mix(vec3(0.3, 0.2, 0.13), vec3(0.16, 0.24, 0.23), step(0.5, fract(style * 3.3))) * (0.8 + 0.2 * step(0.06, fract(q.x / 0.6))) : wall;
  vec2 pc = vec2(abs(fract(q.x / 2.4) - 0.5) * 2.4, q.y - 1.75);
  if (pc.x < 0.5 && abs(pc.y) < 0.38) c = pc.x < 0.45 && abs(pc.y) < 0.33 ? kHue(style + floor(q.x / 2.4) * 0.3, 0.4, 0.35 + 0.3 * kNoise(q * 5.0 + seed)) : vec3(0.1, 0.08, 0.06);
  return c + vec3(1.0, 0.7, 0.36) * 0.7 * exp(-dot(vec2(abs(fract(q.x / 2.4 + 0.5) - 0.5) * 2.4, q.y - 2.1), vec2(abs(fract(q.x / 2.4 + 0.5) - 0.5) * 2.4, q.y - 2.1)) * 9.0);
}
vec3 kShop(vec3 wp, vec3 N, float seed) {
  vec3 T = normalize(vec3(N.z, 0.0, -N.x));
  vec3 V = normalize(wp - cameraPosition);
  vec3 r = vec3(dot(V, T), V.y, -dot(V, N));
  float along = dot(wp, T), W = 5.0, D = 5.5, H = 3.5;
  float unit = floor(along / W), style = kHash(vec2(unit, seed * 57.0 + floor(dot(wp.xz, N.xz) * 0.2)));
  vec3 p = vec3(along - unit * W, clamp(wp.y - 0.15, 0.02, H - 0.02), 0.0);
  vec3 q = vec3(r.x > 0.0 ? (W - p.x) / r.x : -p.x / min(r.x, -1e-4), r.y > 0.0 ? (H - p.y) / max(r.y, 1e-4) : -p.y / min(r.y, -1e-4), D / max(r.z, 1e-3));
  float t = min(q.x, min(q.y, q.z));
  vec3 h = p + r * t;
  vec3 c;
  if (t == q.z) c = kGoods(h.xy, style, unit);
  else if (t == q.x) c = kGoods(vec2(h.z, h.y), style, unit + 3.0) * 0.82;
  else if (r.y > 0.0) {
    // the ceiling, and the lights in it
    float s = step(abs(fract(h.z / 1.8) - 0.5), 0.07) * step(0.15, fract(h.x / W)) * step(fract(h.x / W), 0.85);
    c = mix(vec3(0.7, 0.69, 0.66), vec3(3.4, 3.2, 2.8), s);
  } else {
    vec2 tl = floor(h.xz / 0.5);
    c = mix(vec3(0.46, 0.4, 0.34), vec3(0.62, 0.6, 0.57), mod(tl.x + tl.y, 2.0) * step(0.4, fract(style * 9.1))) * 0.85;
  }
  // people in the shop: at the counter at the back, browsing half way in
  for (int k = 0; k < 2; k++) {
    float z = k == 0 ? 4.6 : 3.2, tz = z / max(r.z, 1e-3);
    if (tz > t || kHash(vec2(unit, seed + float(k) * 3.0)) < 0.45) continue;
    vec2 a = p.xy + r.xy * tz;
    float x0 = k == 0 ? W * (0.3 + 0.4 * kHash(vec2(unit, 5.0))) : W * 0.5 + W * 0.3 * sin(uTime * 0.12 + unit * 3.7);
    if (kPerson(a / 3.3, x0 / 3.3, 0.53) > 0.5) {
      c = kHue(kHash(vec2(unit, float(k) + 8.0)), 0.5, 0.45) * mix(1.0, 0.6, step(a.y, 0.9)) * 0.85;
      if (a.y > 1.5) c = mix(vec3(0.55, 0.4, 0.3), vec3(0.3, 0.22, 0.16), kHash(vec2(unit, 2.0)));
      t = tz;
    }
  }
  // something in the window, and a table half way back
  for (int i = 0; i < 2; i++) {
    float z = i == 0 ? 0.9 : 2.7, tz = z / max(r.z, 1e-3), top = i == 0 ? 1.25 : 0.95;
    if (tz > t) continue;
    vec2 a = p.xy + r.xy * tz;
    if (a.y < top && a.y > 0.0 && a.x > 0.5 && a.x < W - 0.7) {
      float n = floor(a.x / 0.3), ht = top * (0.62 + 0.36 * kHash(vec2(n, unit + float(i)))), e = abs(fract(a.x / 0.3) - 0.5) * 2.0;
      vec3 g = a.y < top * 0.6 ? mix(vec3(0.42, 0.3, 0.2), vec3(0.74, 0.73, 0.7), step(0.5, fract(style * 4.3))) * (0.75 + 0.25 * step(a.y, top * 0.55)) : kHue(style + floor(kHash(vec2(n, unit)) * 3.0) * 0.17, 0.5, 0.6) * (1.0 - 0.35 * e * e);
      if (a.y < top * 0.6 || (a.y < ht && e < 0.82 && kHash(vec2(n, unit + 2.0)) > 0.3)) { c = g; t = tz; break; }
    }
  }
  // falls off towards the back; warm in some, white in others
  float z = p.z + r.z * t;
  return c * mix(1.0, 0.5, clamp(z / D, 0.0, 1.0)) * mix(vec3(1.0, 0.86, 0.68), vec3(0.95, 0.99, 1.0), step(0.55, fract(style * 11.7)));
}
// an interior-mapped room behind a window pane: returns colour (rgb) and light (a).
// The box of the room, then what stands in it, front to back, as flat cut-outs at their depths: offices get desks,
// screens and partitions under panel lights; homes a living room, a bedroom or a kitchen; plants and curtains at the
// glass; and, in a lit room at night, somebody walking about.
vec4 kRoom(vec3 worldPos, vec3 N, vec2 uv, float seed, float night) {
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 T = normalize(cross(up, N));
  if (length(cross(up, N)) < 0.1) T = vec3(1.0, 0.0, 0.0);
  vec3 B = cross(N, T);
  vec3 V = normalize(worldPos - cameraPosition);
  vec3 r = vec3(dot(V, T), dot(V, B), -dot(V, N));
  vec2 cell = floor(uv);
  vec2 f = fract(uv);
  vec3 p = vec3(f, 0.0);
  float depth = 1.35;
  vec3 tt = vec3(r.x > 0.0 ? (1.0 - p.x) / r.x : -p.x / r.x, r.y > 0.0 ? (1.0 - p.y) / r.y : -p.y / r.y, depth / max(r.z, 1e-4));
  float t = min(min(tt.x, tt.y), tt.z);
  vec3 h = p + r * t;
  float rs = kHash3(vec3(cell, seed * 97.0) + floor(worldPos.y / 3.3) * 1.31 + floor(dot(worldPos.xz, T.xz) / 2.0) * 0.71);
  float kind = fract(rs * 5.31);
  bool office = worldPos.y > 13.0 ? fract(rs * 2.7) < 0.8 : kind < 0.1;
  // 0 living room, 1 bedroom, 2 kitchen
  float home = floor(fract(rs * 9.17) * 3.0);
  vec3 wallC = office ? vec3(0.8, 0.8, 0.78) : kHue(fract(rs * 3.9), 0.18 + 0.2 * step(0.7, fract(rs * 2.3)), 0.62 + 0.14 * fract(rs * 6.1));
  vec3 fabric = kHue(fract(rs * 7.7), 0.55, 0.42);
  float litP = mix(0.5, 0.3, smoothstep(14.0, 40.0, worldPos.y));
  float lit = step(1.0 - litP, fract(rs * 13.7)) * night;
  vec3 col;
  if (t == tt.z) {
    col = wallC * 0.78; // back wall
    vec2 q = h.xy;
    if (office) {
      // a whiteboard, a clock, a doorway into the next office
      if (abs(q.x - 0.5) < 0.26 && abs(q.y - 0.55) < 0.14) col = vec3(0.92) - 0.25 * step(0.5, fract((q.x + q.y * 3.0) * 9.0)) * step(abs(q.y - 0.55), 0.06) * 0.4;
      if (length(vec2(q.x - 0.86, q.y - 0.78)) < 0.05) col = vec3(0.95, 0.94, 0.9);
      if (q.x < 0.16 && q.y < 0.72) col = vec3(0.32, 0.3, 0.28);
    } else if (home < 0.5) {
      // pictures over the sofa, a shelf of books
      if (abs(q.x - 0.5) < 0.2 && abs(q.y - 0.62) < 0.13) col = abs(q.x - 0.5) < 0.18 && abs(q.y - 0.62) < 0.11 ? kHue(rs + floor(q.x * 4.0) * 0.2, 0.5, 0.35 + 0.4 * kNoise(q * 9.0 + rs * 20.0)) : vec3(0.12, 0.09, 0.06);
      if (q.x > 0.8 && q.y < 0.8) {
        float sh = fract(q.y / 0.16);
        col = sh < 0.08 ? vec3(0.3, 0.2, 0.12) : kHue(kHash(vec2(floor(q.x * 60.0), floor(q.y / 0.16))), 0.55, 0.3 + 0.3 * kHash(vec2(floor(q.x * 60.0) + 3.0, floor(q.y / 0.16)))) * step(sh, 0.8 + 0.15 * kHash(vec2(floor(q.x * 60.0), 9.0)));
      }
    } else if (home < 1.5) {
      // a padded headboard and a print over it
      if (abs(q.x - 0.42) < 0.32 && q.y < 0.42 && q.y > 0.15) col = fabric * (0.7 + 0.15 * step(0.5, fract(q.x * 8.0)));
      if (abs(q.x - 0.42) < 0.12 && abs(q.y - 0.62) < 0.09) col = kHue(rs * 3.0, 0.35, 0.6);
    } else {
      // kitchen units: cupboards under a worktop, tiles, wall cupboards
      if (q.y < 0.28) col = mix(vec3(0.9, 0.88, 0.84), kHue(rs * 4.0, 0.3, 0.5), step(0.5, fract(rs * 8.3))) * (0.85 + 0.15 * step(0.04, fract(q.x * 3.0)));
      else if (q.y < 0.3) col = vec3(0.25, 0.24, 0.23);
      else if (q.y < 0.48) col = vec3(0.88, 0.9, 0.9) * (0.9 + 0.1 * step(0.08, fract(q.x * 16.0)) * step(0.08, fract(q.y * 16.0)));
      else if (q.y < 0.78) col = mix(vec3(0.92, 0.9, 0.86), kHue(rs * 4.0, 0.3, 0.55), step(0.5, fract(rs * 8.3))) * (0.88 + 0.12 * step(0.04, fract(q.x * 3.0)));
    }
  } else if (t == tt.y) {
    if (r.y > 0.0) {
      col = vec3(0.86, 0.85, 0.82); // ceiling
      // the light in it: office panels in a grid, a round fitting in a home
      float glow = office ? step(abs(fract(h.x * 2.0) - 0.5), 0.2) * step(abs(fract(h.z * 1.2) - 0.5), 0.14) : 1.0 - smoothstep(0.06, 0.09, length(vec2(h.x - 0.5, h.z - depth * 0.5)));
      col = mix(col, vec3(1.0, 0.97, 0.9) * (office ? 1.1 + 0.9 * lit : 1.2 + 2.4 * lit), glow * (0.6 + 0.4 * lit));
    } else {
      // the floor: boards in a home, carpet tiles in an office
      col = office ? vec3(0.34, 0.36, 0.4) * (0.9 + 0.1 * step(0.5, fract(floor(h.x * 3.0) * 0.5 + floor(h.z * 3.0) * 0.5))) : mix(vec3(0.42, 0.28, 0.17), vec3(0.62, 0.48, 0.32), fract(rs * 4.4)) * (0.82 + 0.18 * kHash(vec2(floor(h.x * 7.0), floor(h.z * 1.5 + kHash(vec2(floor(h.x * 7.0), 1.0))))));
    }
  } else {
    col = wallC * 0.9;
    // the side walls: a door in one, a television on the other in the living room
    if (!office && home < 0.5 && r.x < 0.0 && abs(h.z - depth * 0.55) < 0.22 && abs(h.y - 0.36) < 0.1) {
      float flick = 0.6 + 0.4 * kNoise(vec2(uTime * 2.0 + rs * 40.0, 0.0));
      col = abs(h.z - depth * 0.55) < 0.2 && abs(h.y - 0.36) < 0.085 ? mix(vec3(0.03), kHue(fract(uTime * 0.05 + rs), 0.6, 1.4) * flick, lit) : vec3(0.05);
    }
    if (r.x > 0.0 && abs(h.z - depth * 0.7) < 0.12 && h.y < 0.66) col = office ? vec3(0.5, 0.45, 0.4) : vec3(0.45, 0.32, 0.2);
  }
  float d = h.z / depth;
  col *= 0.6 + 0.4 * (1.0 - d);
  // what stands in the room, front to back
  for (int i = 0; i < 6; i++) {
    float zc = office ? (i == 0 ? 0.22 : i == 1 ? 0.42 : i == 2 ? 0.45 : i == 3 ? 0.8 : i == 4 ? 0.55 : 1.0) : (i == 0 ? 0.12 : i == 1 ? 0.4 : i == 2 ? 0.62 : i == 3 ? 0.8 : i == 4 ? 0.5 : 1.0);
    zc *= depth;
    float tz = zc / max(r.z, 1e-3);
    if (tz > t) continue;
    vec2 a = p.xy + r.xy * tz;
    if (a.x < 0.0 || a.x > 1.0 || a.y < 0.0 || a.y > 1.0) continue;
    vec3 c = vec3(-1.0);
    if (office) {
      if (i == 0 && fract(rs * 3.3) > 0.4) {
        // the back of a chair
        float cx = 0.3 + 0.4 * fract(rs * 6.6);
        if (abs(a.x - cx) < 0.07 && a.y > 0.14 && a.y < 0.33) c = vec3(0.08, 0.08, 0.09);
        if (abs(a.x - cx) < 0.012 && a.y < 0.14) c = vec3(0.2);
      } else if (i == 1) {
        // the desk
        if (a.y > 0.215 && a.y < 0.235 && a.x > 0.08 && a.x < 0.92) c = mix(vec3(0.75, 0.72, 0.66), vec3(0.42, 0.3, 0.2), step(0.5, fract(rs * 7.1)));
        if ((abs(a.x - 0.1) < 0.012 || abs(a.x - 0.9) < 0.012) && a.y < 0.215) c = vec3(0.25);
      } else if (i == 2) {
        // two screens on it, lit when somebody is working late
        for (int k = 0; k < 2; k++) {
          float mx = k == 0 ? 0.34 : 0.62;
          if (abs(a.x - mx) < 0.09 && a.y > 0.25 && a.y < 0.37) c = abs(a.x - mx) < 0.08 && a.y > 0.255 && a.y < 0.365 ? mix(vec3(0.05, 0.06, 0.08), vec3(0.55, 0.75, 1.0) * (1.3 + 0.3 * step(0.5, fract(a.y * 30.0))), max(lit, 0.25)) : vec3(0.06);
          if (abs(a.x - mx) < 0.008 && a.y > 0.235 && a.y < 0.25) c = vec3(0.15);
        }
      } else if (i == 3) {
        // a partition between the desks
        if (a.y < 0.36) c = mix(vec3(0.42, 0.46, 0.52), vec3(0.6, 0.6, 0.58), step(0.5, fract(rs * 2.9))) * (0.9 + 0.1 * kNoise(a * 40.0));
        if (abs(a.y - 0.36) < 0.008) c = vec3(0.7);
      }
    } else if (home < 0.5) {
      if (i == 1 && fract(rs * 4.1) > 0.35) {
        // a coffee table
        if (abs(a.x - 0.5) < 0.18 && a.y > 0.11 && a.y < 0.13) c = vec3(0.35, 0.24, 0.15);
        if ((abs(a.x - 0.34) < 0.01 || abs(a.x - 0.66) < 0.01) && a.y < 0.11) c = vec3(0.3, 0.2, 0.12);
        if (abs(a.x - 0.45) < 0.03 && a.y > 0.13 && a.y < 0.17) c = kHue(rs * 9.0, 0.5, 0.6);
      } else if (i == 2) {
        // the sofa: seat, back, arms, cushions
        float x = a.x;
        bool on = (x > 0.12 && x < 0.88 && a.y < 0.14) || (x > 0.14 && x < 0.86 && a.y < 0.27) || ((x < 0.18 && x > 0.12 || x > 0.82 && x < 0.88) && a.y < 0.19);
        if (on) c = fabric * (0.75 + 0.25 * smoothstep(0.0, 0.14, a.y)) * (1.0 - 0.15 * step(abs(fract((x - 0.14) / 0.24) - 0.5), 0.02) * step(0.14, a.y));
        if (abs(x - 0.3) < 0.05 && a.y > 0.13 && a.y < 0.21) c = kHue(rs * 2.1, 0.5, 0.75);
      } else if (i == 3) {
        // a floor lamp in the corner
        if (abs(a.x - 0.9) < 0.006 && a.y < 0.52) c = vec3(0.2);
        if (abs(a.x - 0.9) < 0.05 - (a.y - 0.52) * 0.2 && a.y > 0.52 && a.y < 0.62) c = mix(vec3(0.85, 0.8, 0.7), vec3(2.2, 1.7, 1.1), lit);
      }
    } else if (home < 1.5) {
      if (i == 2) {
        // the bed: frame, duvet, pillows at the head
        if (a.x > 0.1 && a.x < 0.75 && a.y < 0.17) c = a.y < 0.06 ? vec3(0.3, 0.22, 0.15) : fabric * (0.85 + 0.15 * sin(a.x * 40.0));
        if (a.y > 0.15 && a.y < 0.2 && (abs(a.x - 0.27) < 0.1 || abs(a.x - 0.58) < 0.1)) c = vec3(0.92, 0.91, 0.88);
      } else if (i == 3) {
        // a bedside table, its lamp
        if (a.x > 0.8 && a.x < 0.93 && a.y < 0.17) c = vec3(0.4, 0.28, 0.18);
        if (abs(a.x - 0.865) < 0.035 && a.y > 0.2 && a.y < 0.27) c = mix(vec3(0.9, 0.85, 0.75), vec3(2.4, 1.8, 1.0), lit);
        if (abs(a.x - 0.865) < 0.005 && a.y > 0.17 && a.y < 0.2) c = vec3(0.3);
      }
    } else {
      if (i == 1) {
        // a kitchen island, two stools
        if (a.x > 0.2 && a.x < 0.8 && a.y < 0.27) c = a.y > 0.255 ? vec3(0.85, 0.84, 0.82) : mix(vec3(0.25, 0.3, 0.36), vec3(0.85, 0.83, 0.78), step(0.5, fract(rs * 3.7)));
        if ((abs(a.x - 0.3) < 0.04 || abs(a.x - 0.7) < 0.04) && a.y < 0.2 && a.y > 0.18) c = vec3(0.12);
      } else if (i == 4) {
        // pendant lamps on long cords
        for (int k = 0; k < 2; k++) {
          float lx = k == 0 ? 0.36 : 0.64;
          if (abs(a.x - lx) < 0.004 && a.y > 0.68) c = vec3(0.1);
          if (abs(a.x - lx) < 0.05 - (0.68 - a.y) * 0.4 && a.y > 0.6 && a.y < 0.68) c = mix(vec3(0.15, 0.15, 0.16), vec3(2.6, 2.0, 1.2), lit * step(a.y, 0.615));
        }
      }
    }
    // a plant at the glass, in some
    if (i == 0 && !office && fract(rs * 11.3) > 0.55) {
      float px = fract(rs * 17.0) > 0.5 ? 0.12 : 0.86;
      if (abs(a.x - px) < 0.05 && a.y < 0.1) c = vec3(0.55, 0.3, 0.2);
      float leaf = kNoise(a * 26.0 + rs * 9.0) + 0.6 - length(vec2((a.x - px) * 1.4, (a.y - 0.25) * 0.9)) * 6.0;
      if (a.y > 0.08 && a.y < 0.45 && leaf > 0.45) c = vec3(0.16, 0.32, 0.14) * (0.7 + 0.5 * kNoise(a * 60.0));
    }
    // somebody about the room, at night, against the light
    if (i == 4 && lit > 0.5 && fract(rs * 21.0) > 0.62) {
      float x0 = 0.5 + 0.32 * sin(uTime * (0.1 + 0.12 * fract(rs * 5.0)) + rs * 40.0);
      if (kPerson(a, x0, 0.53) > 0.5) c = vec3(0.07, 0.06, 0.06) + fabric * 0.08;
    }
    if (c.x >= 0.0) {
      col = c * (0.7 + 0.3 * (1.0 - zc / depth));
      t = tz;
      break;
    }
  }
  // curtains drawn back to the sides, or blinds part down
  float drape = step(0.45, fract(rs * 7.3));
  float fold = 0.75 + 0.25 * sin(f.x * 70.0 + rs * 9.0);
  vec3 curtC = mix(vec3(0.86, 0.82, 0.74), fabric * 1.3, step(0.5, fract(rs * 3.1)));
  if (!office && drape > 0.5 && (f.x < 0.11 || f.x > 0.89)) col = curtC * fold;
  float blinds = step(0.78, fract(rs * 7.3)) + (office ? step(0.6, fract(rs * 4.4)) : 0.0);
  float slat = 0.85 + 0.15 * step(0.5, fract(f.y * 18.0));
  float blindCover = min(blinds, 1.0) * step(1.0 - fract(rs * 5.7) * 0.8, f.y);
  col = mix(col, vec3(0.86, 0.84, 0.78) * slat, blindCover);
  float light = lit * (0.9 + 0.3 * fract(rs * 31.0));
  vec3 lampC = office ? vec3(0.92, 0.96, 1.0) : mix(vec3(1.0, 0.78, 0.5), vec3(0.95, 0.9, 0.82), step(0.75, fract(rs * 17.0)));
  return vec4(col * mix(vec3(1.0), lampC * (office ? 1.25 : 2.0), lit), light);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float kLayer = floor(vKMat.x + 0.5);
float kFlags = floor(vKMat.z + 0.5);
bool kPaint = mod(kFlags, 2.0) > 0.5;
bool kGlass = mod(floor(kFlags / 2.0), 2.0) > 0.5;
bool kEmit = mod(floor(kFlags / 4.0), 2.0) > 0.5;
bool kLeaf = mod(floor(kFlags / 8.0), 2.0) > 0.5;
bool kCoat = mod(floor(kFlags / 16.0), 2.0) > 0.5;
bool kIndoor = mod(floor(kFlags / 32.0), 2.0) > 0.5;
// the layers were uploaded top row first: flip v so the scans stand upright
vec2 kUvF = vec2(vKUv.x, -vKUv.y);
vec4 kA = texture(tAlbedo, vec3(kUvF, kLayer));
vec4 kN = texture(tNormal, vec3(kUvF, kLayer));
bool kGround = vKWorldN.y > 0.8;
#ifdef KIT_TEX
// grilles, stickers and lettering: the empty parts of the picture are holes
if (mod(floor(kFlags / 64.0), 2.0) > 0.5 && kA.a < 0.45) discard;
#else
if (kLayer > 0.5) {
  // break the tiling: blend in a second, rotated and rescaled read where a slow noise says so
  vec2 wp = kGround ? vKWorld.xz : vec2(dot(vKWorld.xz, normalize(vec2(-vKWorldN.z, vKWorldN.x) + 1e-5)), vKWorld.y);
  float sel = smoothstep(0.35, 0.65, kFbm(wp * 0.045));
  vec2 uv2 = mat2(0.80, -0.6, 0.6, 0.80) * kUvF * 0.83 + vec2(0.37, 0.71);
  vec4 kA2 = texture(tAlbedo, vec3(uv2, kLayer));
  vec4 kN2 = texture(tNormal, vec3(uv2, kLayer));
  kA = mix(kA, kA2, sel * 0.85);
  kN = mix(kN, kN2, sel * 0.85);
  // large-scale tone variation (sun-faded patches, damp patches)
  float macro = kFbm(wp * 0.09 + kLayer * 3.7);
  kA.rgb *= 0.86 + macro * 0.26;
}
#endif
vec3 kTint = pow(vKCol.rgb, vec3(2.2)); // stored gamma-encoded
#ifdef KIT_CAR
// car paint: the chosen colour is the colour (the Blender preview red is not)
if (kPaint) {
  kTint = vKTint;
#ifdef KIT_DENTS
  if (uFinish.x + uFinish.y > 0.5) kTint = carSkin(kTint, vKCar, normalize(vKWorldN).y, 1.0 - clamp(dot(normalize(vKWorldN), normalize(cameraPosition - vKWorld)), 0.0, 1.0), uTime);
#endif
}
#else
if (kPaint) kTint *= vKTint;
#endif
#ifdef KIT_TEX
// (a car with its own paintwork: white leaves it as it is)
if (kFlags > 127.5) kTint *= vKTint;
#endif
diffuseColor.rgb = kA.rgb * kTint;
float kScuff = 0.0;
#ifdef KIT_DENTS
if (vKDent > 0.01 && !kGlass) {
  // the paint rubbed through to grey primer along the creases
  float sc = kNoise(vec2(vKWorld.y * 34.0, (vKWorld.x + vKWorld.z) * 3.0)) * 0.7 + kNoise(vec2(vKWorld.x + vKWorld.z, vKWorld.y) * 11.0) * 0.3;
  kScuff = smoothstep(0.6, 0.85, sc + vKDent * 0.15) * vKDent;
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - vKDent * 0.2), vec3(0.16, 0.16, 0.17), kScuff * 0.75);
}
#endif
float kAO = 1.0;
#ifdef KIT_TEX
kAO = vKAo;
diffuseColor.rgb *= mix(0.55, 1.0, kAO);
#endif
#ifdef KIT_AO
kAO = texture2D(aoMap, vAoMapUv).r;
// cavities collect dirt: the baked AO darkens the albedo too
diffuseColor.rgb *= mix(1.0, kAO, 0.45);
#endif
#ifdef KIT_GRIME
if (kPaint && !kGlass) {
  // painted stucco keeps its colour: pinks, mints and creams, not their greys
  float pl = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = max(mix(vec3(pl), diffuseColor.rgb, 1.45), 0.0) * 1.08;
}
if (!kGlass && !kEmit && !kIndoor) {
  float g = smoothstep(0.0, 1.6, vKWorld.y);
  float streak = kHash(floor(vKWorld.xz * 2.0 + vKWorld.y * 0.05));
  diffuseColor.rgb *= mix(0.82 + 0.06 * streak, 1.0, g);
  if (!kGround) {
    // rain streaks running down the walls: thin vertical noise, stronger under the roofline
    vec2 tw = normalize(vec2(-vKWorldN.z, vKWorldN.x) + 1e-5);
    float along = dot(vKWorld.xz, tw);
    float st = kNoise(vec2(along * 2.3, vKWorld.y * 0.12 + vKSeed * 40.0));
    st = smoothstep(0.55, 0.95, st) * (0.5 + 0.5 * kNoise(vec2(along * 0.4, vKWorld.y * 0.5)));
    diffuseColor.rgb *= 1.0 - st * 0.08;
    // a damp, darker band at the foot of every wall
    diffuseColor.rgb *= mix(0.88, 1.0, smoothstep(0.15, 0.9, vKWorld.y));
  }
  // wet: darker and glossier
  diffuseColor.rgb *= 1.0 - uWet * 0.35 * (1.0 - smoothstep(0.0, 0.5, vKWorldN.y - 0.5));
}
#endif
if (kGlass) diffuseColor.rgb = kTint * 0.35 + vec3(0.004, 0.006, 0.008);
#ifndef KIT_TEX
if (abs(kLayer - 20.0) < 0.5) {
  // sand: wind ripples, darker damp hollows and big soft dunes of tone, so it never reads as a tile
  vec2 sp = vKWorld.xz;
  // pale shell sand: the scan's grain over a light base, not its own brown
  float gr = dot(kA.rgb, vec3(0.33));
  diffuseColor.rgb = vec3(0.70, 0.60, 0.455) * mix(1.0, clamp(gr * 3.4, 0.55, 1.35), 0.45) * mix(vec3(1.0), kTint, 0.35);
  float warp = kFbm(sp * 0.05) * 6.0;
  float rip = sin(dot(sp, vec2(0.8, 2.6)) * 1.7 + warp) * 0.5 + 0.5;
  float dune = kFbm(sp * 0.012 + 4.0);
  diffuseColor.rgb *= (0.9 + rip * 0.1) * (0.82 + dune * 0.3);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.02, 0.94), smoothstep(0.4, 0.8, kFbm(sp * 0.03 + 9.0)));
  // the swash: sand the waves reach is dark and wet, with a ragged tide line of debris
  float wetY = vKWorld.y + (kFbm(sp * 0.08 + 3.0) - 0.5) * 0.12;
  float kWetSand = smoothstep(-0.42, -0.7, wetY);
  diffuseColor.rgb *= mix(1.0, 0.58, kWetSand);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.66, 0.58), smoothstep(0.02, 0.0, abs(wetY + 0.38)) * 0.6);
  // the last of each wave: a thin sheet running up the sand and sliding back, lace at its edge
  float swA = kNoise(vec2(sp.x + sp.y, sp.y - sp.x) * 0.035 + floor(uTime * 0.16) * 3.7);
  float swT = fract(uTime * 0.16), swUp = sin(min(swT * 1.6, 1.0) * 1.5708) * (1.0 - smoothstep(0.55, 1.0, swT));
  float swY = -0.9 + swUp * (0.1 + 0.2 * swA);
  if (vKWorld.y < -0.45 && vKWorld.y < swY) {
    float edge = smoothstep(0.022, 0.0, swY - vKWorld.y) * (0.45 + 0.55 * kNoise(sp * 3.1)), lace = smoothstep(0.52, 0.74, kFbm(sp * 1.7 + uTime * 0.1)) * smoothstep(0.35, 0.55, kFbm(sp * 6.0));
    // (clear over wet sand where it is thin, the sea's own green where it meets it)
    diffuseColor.rgb = mix(diffuseColor.rgb * 0.8, vec3(0.1, 0.36, 0.33), smoothstep(-0.8, -0.93, vKWorld.y) * 0.75);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.9), clamp(edge * 0.8 + lace * 0.6 * swUp, 0.0, 0.85));
  }
}
if (abs(kLayer - 19.0) < 0.5 && kGround) {
  // lawn and sawgrass: off in the distance the averaged scan reads straw-yellow, real grass
  // keeps its green; darker clumps break it up
  float kFar = smoothstep(14.0, 90.0, length(vKWorld - cameraPosition));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.56, 0.82, 0.42), kFar * 0.9);
  diffuseColor.rgb *= vec3(0.92, 1.0, 0.85);
  diffuseColor.rgb *= 0.82 + kFbm(vKWorld.xz * 0.11 + 5.0) * 0.32;
}
if (abs(kLayer - 16.0) < 0.5) {
  // asphalt: oil drips, tar-sealed patches, a lighter sun-bleached surface between them
  float oil = smoothstep(0.62, 0.8, kFbm(vKWorld.xz * 0.6 + 11.0));
  float patchN = step(0.82, kNoise(floor(vKWorld.xz / vec2(4.0, 2.5)) * 0.37));
  diffuseColor.rgb *= (1.0 - oil * 0.35) * (1.0 - patchN * 0.25);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.1, 1.06), kFbm(vKWorld.xz * 0.02) * 0.5);
}
#endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = clamp(kN.b * vKCol.a, 0.02, 1.0);
if (kGlass) roughnessFactor = 0.035;
#ifndef KIT_TEX
if (abs(kLayer - 20.0) < 0.5) roughnessFactor = mix(roughnessFactor, 0.18, smoothstep(-0.45, -0.75, vKWorld.y));
if (abs(kLayer - 20.0) < 0.5 && vKWorld.y < -0.62) roughnessFactor = 0.09;
#endif
// specular anti-aliasing: thin metal trim far away is sub-pixel, so widen its highlight
// instead of letting it sparkle
if (!kGlass && vKMat.y > 128.0) roughnessFactor = max(roughnessFactor, smoothstep(30.0, 220.0, length(vKWorld - cameraPosition)) * 0.65);
#ifdef KIT_GRIME
roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.25, uWet * smoothstep(0.6, 0.95, vKWorldN.y));
#endif`,
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vKMat.y / 255.0;\nif (kGlass) metalnessFactor = 0.0;\n#ifdef KIT_CAR\n// car paint: a coloured, barely metallic base under a mirror clearcoat (a 40% metal base reads grey and dead)\nif (kPaint) { metalnessFactor = 0.08; roughnessFactor = 0.38; }\n#ifdef KIT_DENTS
if (kPaint && uFinish.x > 0.5) {
  // matte; metal flake; chrome; pearl, chameleon and rainbow
  if (uFinish.x < 1.5) { metalnessFactor = 0.0; roughnessFactor = 0.82; }
  else if (uFinish.x < 2.5) { metalnessFactor = 0.62; roughnessFactor = 0.2 + 0.35 * skH(floor(vKCar * 260.0)); }
  else if (uFinish.x < 3.5) { metalnessFactor = 1.0; roughnessFactor = 0.045; }
  else { metalnessFactor = 0.38; roughnessFactor = 0.26; }
}
#endif\n#endif`)
      .replace(
        '#include <normal_fragment_maps>',
        `{
  vec3 kmn = vec3(kN.rg * 2.0 - 1.0, 0.0);
  kmn.y = -kmn.y; // OpenGL normal maps: +g is up the image, i.e. -v here
  kmn.z = sqrt(max(0.0, 1.0 - dot(kmn.xy, kmn.xy)));
  if (kLayer > 0.5 && !kGlass) {
    mat3 tbn = kTBN(-vViewPosition, normal, kUvF);
    normal = normalize(tbn * kmn);
  }
#ifndef KIT_TEX
  if (kGlass) {
    vec2 cell = floor(vKUv) + floor(vKWorld.y / 3.3) * 17.0;
    vec2 j = vec2(kHash(cell + vKSeed * 13.0), kHash(cell.yx + 5.3)) - 0.5;
    mat3 tbn = kTBN(-vViewPosition, normal, vKUv);
    // fades out with distance, where it would only alias into moire
    float jd = 1.0 - smoothstep(25.0, 90.0, length(vKWorld - cameraPosition));
    normal = normalize(normal + (tbn[0] * j.x + tbn[1] * j.y) * 0.035 * jd);
  }
#endif
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (kEmit) {
  float grp = floor(vKMat.w + 0.5);
  float on = 1.0;
  float k = 3.0;
#ifdef KIT_CAR
#ifdef KIT_BATCH
  vec4 kLights = vec4(vKLit, vKLit * 0.35, 0.0, 0.0);
#else
  vec4 kLights = uLights;
#endif
  if (grp == 1.0) { on = 0.02 + kLights.x * 1.4; k = 6.0; }
  else if (grp == 2.0) { on = 0.04 + kLights.x * 1.0 + kLights.y * 3.0; k = 2.5; }
  else if (grp == 3.0) { on = 0.1 + max(kLights.z, kLights.w) * 3.0; }
  else if (grp == 5.0) { on = 0.05; }
  else if (grp == 6.0) { on = uSiren < 0.0 ? 0.05 : step(0.5, fract(uSiren * 2.0)) * 6.0; }
  else if (grp == 7.0) { on = uSiren < 0.0 ? 0.05 : (1.0 - step(0.5, fract(uSiren * 2.0))) * 6.0; }
#else
  // neon and lamps: dim by day, full at night, a little flicker on some tubes
  float fl = 1.0 - step(0.985, kHash(vec2(floor(uTime * 12.0), vKSeed * 31.0 + kLayer))) * step(0.7, vKSeed);
  on = mix(0.35, 1.0, uNight) * fl;
  k = 4.0;
  if (kIndoor) { on = 0.6; }
  else
  // warm-white lamp lenses are off in daylight
  if (vKCol.b < 0.9 && vKCol.g > 0.85 && vKCol.r > 0.95) on = smoothstep(0.3, 0.65, uNight) * 1.4;
#endif
#ifdef KIT_TEX
  // (a lamp is a picture of one: its lens and reflector light up, its black housing does not)
#ifndef KIT_CAR
  k = mix(1.2, 3.2, uNight); // (a ship's worth of cabins, not a lamp: lit at dusk without washing out, bright by night)
#endif
  totalEmissiveRadiance += kA.rgb * kA.rgb * 1.3 * pow(vKCol.rgb, vec3(2.2)) * on * k * uEmissive;
#else
  totalEmissiveRadiance += pow(vKCol.rgb, vec3(2.2)) * on * k * uEmissive;
#endif
}
if (kIndoor && !kEmit) {
  // a lit room: brightest on what faces the ceiling, the corners shaded by the bake
  float kUp = vKWorldN.y;
  totalEmissiveRadiance += diffuseColor.rgb * mix(1.0, 0.55, metalnessFactor) * uIndoor * (kUp > 0.0 ? mix(0.74, 0.95, kUp) : mix(0.74, 0.6, -kUp)) * mix(0.35, 1.0, kAO);
}
if (kLeaf) {
  // light through the leaves
  totalEmissiveRadiance += diffuseColor.rgb * 0.06 * (1.0 - uNight);
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (kIndoor) outgoingLight = max(outgoingLight - reflectedLight.indirectDiffuse * 0.8 - reflectedLight.indirectSpecular * 0.6, vec3(0.0));
if (kGlass) {
  vec3 Vw = normalize(vKWorld - cameraPosition);
  float fres = pow(1.0 - clamp(dot(-Vw, normalize(vKWorldN)), 0.0, 1.0), 4.0);
  // spandrel glass (light group 9): opaque backing behind the glazing, no room, darker
  bool kSpandrel = abs(vKMat.w - 9.0) < 0.5;
#ifdef KIT_TEX
  vec4 room = vec4(0.0); // (a car's windows, not a building's: dark, with the street in them)
#else
  vec4 room = kSpandrel ? vec4(0.0) : kRoom(vKWorld, normalize(vKWorldN), vKUv, vKSeed, uNight);
#endif
  float dayVis = 0.16;
  vec3 interior = room.rgb * mix(dayVis, 0.0, uNight) + room.rgb * room.a * 0.9;
  // far away the rooms turn to noise: fade them, keep the lit ones at night
  float kd = length(vKWorld - cameraPosition);
  float near = 1.0 - smoothstep(70.0, 260.0, kd);
  interior *= mix(room.a * uNight, 1.0, near);
  // on the street: the shop, lit all day and half the night
#ifdef KIT_TEX
  bool kStreet = false;
#else
  bool kStreet = !kSpandrel && vKWorld.y < 4.3 && abs(vKWorldN.y) < 0.3;
#endif
  if (kStreet) {
    float sd = 1.0 - smoothstep(60.0, 110.0, kd);
    vec3 shop = sd > 0.01 ? kShop(vKWorld, normalize(vKWorldN), vKSeed) : vec3(0.0);
    interior = mix(vec3(0.3, 0.27, 0.23), shop, sd) * mix(0.62, 0.85, uNight);
  }
  outgoingLight += interior * (1.0 - fres) * 0.85;
  // what the window really mirrors: below the skyline of the street opposite it sees
  // buildings and road, not sky (opposite wall ~18 m tall, ~26 m away)
  vec3 Rw = reflect(Vw, normalize(vKWorldN));
  float skyline = sin(atan(max(18.0 - vKWorld.y, -10.0) / 26.0));
  float seesSky = smoothstep(skyline - 0.08, skyline + 0.12, Rw.y);
  // keep downtown towers mirror-like high up
  seesSky = max(seesSky, smoothstep(30.0, 60.0, vKWorld.y));
  vec3 spec = reflectedLight.indirectSpecular;
  // coated glass tints what it mirrors: blue, bronze, green towers read apart
  vec3 kGT = kTint / max(max(kTint.r, kTint.g), max(kTint.b, 1e-4));
  outgoingLight += spec * (mix(vec3(1.0), kGT, 0.6) - 1.0);
  if (kStreet) seesSky *= 0.5;
  outgoingLight -= spec * (1.0 - seesSky) * 0.82;
  // a dim, warm-grey street reflection in its place
  outgoingLight += (1.0 - seesSky) * (1.0 - uNight * 0.85) * vec3(0.05, 0.048, 0.045) * (0.4 + fres) * (kStreet ? 0.35 : 1.0);
  {
    // mullions and transoms as a pixel-filtered grid on the pane edges: sharp up close, an even
    // tone far away (thin bars as geometry only shimmer at a distance)
    vec2 fw = max(fwidth(vKUv), vec2(1e-5));
    vec2 dd = abs(fract(vKUv + 0.5) - 0.5) / fw;
    vec2 wpx = vec2(0.045, 0.03) / fw;
    vec2 ln = clamp(wpx * 0.5 + 0.5 - dd, 0.0, 1.0) * min(vec2(1.0), wpx);
    if (kd < 45.0 && !kSpandrel && !kStreet) {
      // up close: the frame itself. A window has a light frame round it and a bar across the middle; how wide that is in
      // the pane's own units comes from how fast it changes over the wall
      vec2 perM = fw / max(length(fwidth(vKWorld)), 1e-5);
      vec2 edge = abs(fract(vKUv + 0.5) - 0.5) / max(perM, vec2(1e-4));
      float mid = abs(fract(vKUv.y) - 0.5) / max(perM.y, 1e-4);
      float px = max(length(fwidth(vKWorld)), 1e-4), frame = 1.0 - smoothstep(0.055, 0.055 + px, min(min(edge.x, edge.y), mid + 0.025));
      float lip = (1.0 - smoothstep(0.055, 0.1 + px, min(min(edge.x, edge.y), mid + 0.025))) * (1.0 - frame);
      float nearF = 1.0 - smoothstep(28.0, 45.0, kd);
      vec3 alu = vec3(0.5, 0.51, 0.5) * (reflectedLight.directDiffuse.g * 0.0 + (1.0 - uNight * 0.93)) * (0.55 + 0.45 * max(dot(normalize(vKWorldN), vec3(0.0, 1.0, 0.0)) + 0.6, 0.0)) * mix(0.5, 1.0, kAO);
      outgoingLight = mix(outgoingLight, alu, frame * nearF);
      outgoingLight *= 1.0 - lip * 0.45 * nearF;
    }
    float bar = max(ln.x, ln.y) * smoothstep(8.0, 30.0, kd);
    outgoingLight = mix(outgoingLight, outgoingLight * 0.4 + vec3(0.025, 0.027, 0.03) * (1.0 - uNight), bar * 0.9);
  }
#ifdef USE_ENVMAP
  // coated glazing: a stronger mirror than plain glass's 4 %
  outgoingLight += radiance * (kSpandrel ? 0.2 : 0.28) * (1.0 - fres) * mix(0.15, 1.0, seesSky);
#endif
  if (kSpandrel) outgoingLight *= 0.82;
}
#include <opaque_fragment>`,
      );
    if (o.tex)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= kAO;
reflectedLight.indirectSpecular *= smoothstep(0.0, 0.8, kAO);
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= smoothstep(0.1, 0.7, kAO);
#endif`,
      );
    if (o.physical) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat = kCoat ? 1.0 : 0.0;
#ifdef KIT_DENTS
if (kPaint && abs(uFinish.x - 1.0) < 0.5) material.clearcoat = 0.0;
#endif
material.clearcoatRoughness = 0.055;
#endif`,
      ).replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#ifdef USE_CLEARCOAT
// waxed paint: the sky in the hood and along the shoulders reads stronger than 4 %
if (kCoat) {
  clearcoatSpecularIndirect *= 1.9 * (1.0 - kScuff * 0.8);
#ifdef KIT_CAR
  // and the street itself: the hotels opposite slide along the doors as you go by
  float kcd = length(vKWorld - cameraPosition);
  if (kcd < 60.0 && uCityH.z > 2.0) {
    vec3 kNw = normalize((vec4(normal, 0.0) * viewMatrix).xyz), kVw = normalize(vKWorld - cameraPosition);
    vec4 seen = kStreetSeen(vKWorld, reflect(kVw, kNw));
    if (seen.a > 0.0) {
      float kF = 0.045 + 0.955 * pow(1.0 - clamp(dot(-kVw, kNw), 0.0, 1.0), 5.0);
      clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, seen.rgb * kF * 1.9 * (1.0 - kScuff * 0.8), seen.a * (1.0 - smoothstep(40.0, 60.0, kcd)));
    }
  }
#endif
}
#endif`,
      );
    }
  };
  return mat;
}

/** transparent glass for cars (and shelters): reflective, tinted, see-through */
export function makeCarGlass(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x05090b,
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    // tinted safety glass: you see into the cabin up close, the sky and the street mirror off it
    opacity: 0.8,
    envMapIntensity: 2.4,
    specularIntensity: 1,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}
