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
 */

export interface KitUniforms {
  uTime: THREE.IUniform<number>;
  uNight: THREE.IUniform<number>;
  uWind: THREE.IUniform<number>;
  uWet: THREE.IUniform<number>;
}

export const shared: KitUniforms = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uWind: { value: 1 },
  uWet: { value: 0 },
};

export interface KitMatOptions {
  albedo: THREE.DataArrayTexture;
  normal: THREE.DataArrayTexture;
  ao?: THREE.Texture | null;
  instanced?: boolean;
  physical?: boolean;
  /** car state: [head, brake, indL, indR] 0..1 and siren phase */
  car?: boolean;
  /** world-space grime near the ground (buildings) */
  grime?: boolean;
  /** neon / emissive strength multiplier */
  emissive?: number;
}

const COMMON = /* glsl */ `
uniform highp sampler2DArray tAlbedo;
uniform highp sampler2DArray tNormal;
uniform float uTime;
uniform float uNight;
uniform float uWet;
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
float kHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float kHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
`;

export function makeKitMaterial(o: KitMatOptions): THREE.MeshStandardMaterial {
  const M = o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new M({ color: 0xffffff, roughness: 1, metalness: 0 }) as THREE.MeshStandardMaterial;
  if (o.physical) {
    const p = mat as THREE.MeshPhysicalMaterial;
    p.clearcoat = 1;
    p.clearcoatRoughness = 0.06;
  }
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
  };
  mat.userData.kit = uniforms;
  const defs: Record<string, string> = {};
  if (o.instanced) defs.KIT_ITINT = '';
  if (o.grime) defs.KIT_GRIME = '';
  if (o.ao) defs.KIT_AO = '';
  if (o.car) defs.KIT_CAR = '';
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
#ifdef KIT_ITINT
attribute vec3 iTint;
#endif
uniform float uWind;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vKMat = aMat;
vKCol = color;
vKUv = uv;
#ifdef KIT_ITINT
vKTint = pow(iTint, vec3(2.2));
#else
vKTint = uPaint;
#endif
vKSeed = 0.0;
#ifdef USE_INSTANCING
vKSeed = kHash(instanceMatrix[3].xz * 0.137);
#endif
// foliage: sway with height, gusts travelling across the city
if (mod(floor(aMat.z / 8.0), 2.0) > 0.5) {
  vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
#ifdef USE_INSTANCING
  wp0 = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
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
  kwp = modelMatrix * kwp;
  vKWorld = kwp.xyz;
  vec3 kn = objectNormal;
#ifdef USE_INSTANCING
  kn = mat3(instanceMatrix) * kn;
#endif
  vKWorldN = normalize(mat3(modelMatrix) * kn);
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${COMMON}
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
// an interior-mapped room behind a window pane: returns colour (rgb) and light (a)
vec4 kRoom(vec3 worldPos, vec3 N, vec2 uv, float seed, float night) {
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 T = normalize(cross(up, N));
  if (length(cross(up, N)) < 0.1) T = vec3(1.0, 0.0, 0.0);
  vec3 B = cross(N, T);
  vec3 V = normalize(worldPos - cameraPosition);
  vec3 r = vec3(dot(V, T), dot(V, B), -dot(V, N));
  // one room per pane cell: uv.x counts panes across, uv.y 0..1 the storey
  vec2 cell = floor(uv);
  vec2 f = fract(uv);
  vec3 p = vec3(f, 0.0);
  float depth = 1.2;
  vec3 tt = (step(0.0, r) - p) / max(abs(r), 1e-4) * sign(r + 1e-6);
  tt = vec3(r.x > 0.0 ? (1.0 - p.x) / r.x : -p.x / r.x, r.y > 0.0 ? (1.0 - p.y) / r.y : -p.y / r.y, depth / max(r.z, 1e-4));
  float t = min(min(tt.x, tt.y), tt.z);
  vec3 h = p + r * t;
  float rs = kHash3(vec3(cell, seed * 97.0) + floor(worldPos.y / 3.3) * 1.31 + floor(dot(worldPos.xz, T.xz) / 2.0) * 0.71);
  vec3 wallC = mix(vec3(0.62, 0.56, 0.48), vec3(0.5, 0.58, 0.6), step(0.6, rs));
  vec3 col;
  if (t == tt.z) {
    col = wallC * 0.75; // back wall
    // a picture / shelf on the back wall
    float pic = step(0.35, h.x) * step(h.x, 0.65) * step(0.45, h.y) * step(h.y, 0.7);
    col = mix(col, vec3(0.2 + rs * 0.6, 0.25, 0.3 + (1.0 - rs) * 0.4), pic * step(0.3, rs));
  } else if (t == tt.y) {
    col = r.y > 0.0 ? vec3(0.85, 0.84, 0.8) : vec3(0.32, 0.24, 0.18) * (0.8 + 0.4 * rs); // ceiling / floor
  } else {
    col = wallC * 0.9;
  }
  float d = h.z / depth;
  col *= 0.55 + 0.45 * (1.0 - d);
  // lights on at night in most rooms
  float lit = step(0.35, fract(rs * 13.7)) * night;
  // blinds / curtains on some panes
  float blinds = step(0.72, fract(rs * 7.3));
  vec3 blindC = mix(vec3(0.85, 0.82, 0.74), vec3(0.75, 0.6, 0.45), step(0.5, fract(rs * 3.1)));
  float slat = 0.85 + 0.15 * step(0.5, fract(f.y * 18.0));
  float blindCover = blinds * step(1.0 - fract(rs * 5.7) * 0.8, f.y);
  col = mix(col, blindC * slat, blindCover);
  float light = lit * (0.9 + 0.3 * fract(rs * 31.0));
  vec3 lampC = mix(vec3(1.0, 0.78, 0.5), vec3(0.85, 0.9, 1.0), step(0.75, fract(rs * 17.0)));
  return vec4(col * mix(vec3(1.0), lampC * 2.2, lit), light);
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
// the layers were uploaded top row first: flip v so the scans stand upright
vec2 kUvF = vec2(vKUv.x, -vKUv.y);
vec4 kA = texture(tAlbedo, vec3(kUvF, kLayer));
vec4 kN = texture(tNormal, vec3(kUvF, kLayer));
vec3 kTint = pow(vKCol.rgb, vec3(2.2)); // stored gamma-encoded
if (kPaint) kTint *= vKTint;
diffuseColor.rgb = kA.rgb * kTint;
float kAO = 1.0;
#ifdef KIT_AO
kAO = texture2D(aoMap, vAoMapUv).r;
// cavities collect dirt: the baked AO darkens the albedo too
diffuseColor.rgb *= mix(1.0, kAO, 0.45);
#endif
#ifdef KIT_GRIME
if (!kGlass && !kEmit) {
  float g = smoothstep(0.0, 1.6, vKWorld.y);
  float streak = kHash(floor(vKWorld.xz * 2.0 + vKWorld.y * 0.05));
  diffuseColor.rgb *= mix(0.72 + 0.1 * streak, 1.0, g);
  // wet: darker and glossier
  diffuseColor.rgb *= 1.0 - uWet * 0.35 * (1.0 - smoothstep(0.0, 0.5, vKWorldN.y - 0.5));
}
#endif
if (kGlass) diffuseColor.rgb = kTint * 0.35 + vec3(0.004, 0.006, 0.008);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = clamp(kN.b * vKCol.a, 0.02, 1.0);
if (kGlass) roughnessFactor = 0.035;
#ifdef KIT_GRIME
roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.25, uWet * smoothstep(0.6, 0.95, vKWorldN.y));
#endif`,
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vKMat.y / 255.0;\nif (kGlass) metalnessFactor = 0.0;`)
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
  if (grp == 1.0) { on = 0.25 + uLights.x * 1.2; k = 6.0; }
  else if (grp == 2.0) { on = 0.35 + uLights.x * 0.8 + uLights.y * 3.0; k = 2.5; }
  else if (grp == 3.0) { on = 0.1 + max(uLights.z, uLights.w) * 3.0; }
  else if (grp == 5.0) { on = 0.05; }
  else if (grp == 6.0) { on = uSiren < 0.0 ? 0.05 : step(0.5, fract(uSiren * 2.0)) * 6.0; }
  else if (grp == 7.0) { on = uSiren < 0.0 ? 0.05 : (1.0 - step(0.5, fract(uSiren * 2.0))) * 6.0; }
#else
  // neon and lamps: dim by day, full at night, a little flicker on some tubes
  float fl = 1.0 - step(0.985, kHash(vec2(floor(uTime * 12.0), vKSeed * 31.0 + kLayer))) * step(0.7, vKSeed);
  on = mix(0.35, 1.0, uNight) * fl;
  k = 4.0;
#endif
  totalEmissiveRadiance += pow(vKCol.rgb, vec3(2.2)) * on * k * uEmissive;
}
if (kLeaf) {
  // light through the leaves
  totalEmissiveRadiance += diffuseColor.rgb * 0.06 * (1.0 - uNight);
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (kGlass) {
  vec3 Vw = normalize(vKWorld - cameraPosition);
  float fres = pow(1.0 - clamp(dot(-Vw, normalize(vKWorldN)), 0.0, 1.0), 4.0);
  vec4 room = kRoom(vKWorld, normalize(vKWorldN), vKUv, vKSeed, uNight);
  float dayVis = 0.16;
  vec3 interior = room.rgb * mix(dayVis, 0.0, uNight) + room.rgb * room.a * 0.9;
  // far away the rooms turn to noise: fade them, keep the lit ones at night
  float kd = length(vKWorld - cameraPosition);
  float near = 1.0 - smoothstep(70.0, 260.0, kd);
  interior *= mix(room.a * uNight, 1.0, near);
  outgoingLight += interior * (1.0 - fres) * 0.85;
#ifdef USE_ENVMAP
  // coated glazing: a stronger mirror than plain glass's 4 %
  outgoingLight += radiance * 0.28 * (1.0 - fres);
#endif
}
#include <opaque_fragment>`,
      );
    if (o.physical) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat = kCoat ? 1.0 : 0.0;
material.clearcoatRoughness = 0.09;
#endif`,
      );
    }
  };
  return mat;
}

/** transparent glass for cars (and shelters): reflective, tinted, see-through */
export function makeCarGlass(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x0c1418,
    roughness: 0.07,
    metalness: 0.0,
    transparent: true,
    opacity: 0.5,
    envMapIntensity: 1.1,
    specularIntensity: 1,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}
