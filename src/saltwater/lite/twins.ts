import * as THREE from 'three';
import { L, L_GLSL, SHADOW_GLSL, LAMPS_GLSL } from './lite';
import { shared, CAR_SKIN } from '../render/kitMaterial';

/**
 * Small stand-ins for the game's materials, made the first time each is drawn and then kept. They hold on to the
 * original's own uniforms and colours, so the game goes on painting, denting and lighting the original as ever.
 */

const END = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// --------------------------------------------------------------------------------- the kits (city, props, cars)
const KIT_VS = /* glsl */ `
${L_GLSL}
uniform vec3 uPaint;
attribute vec4 aMat;
attribute vec4 color;
#ifdef KIT_ITINT
attribute vec3 iTint;
#endif
#ifdef KIT_TEX
attribute vec2 uv1;
varying float vAo;
#endif
#ifdef KIT_AO
attribute vec2 uv1;
varying vec2 vAo;
#endif
varying vec2 vUvK;
varying vec3 vCol;
varying vec3 vW;
varying vec3 vN;
/** sun, sky share, layer, light group */
varying vec4 vL;
flat varying ivec2 vK;
${SHADOW_GLSL}
#ifdef KIT_DENTS
uniform vec4 uDent[6];
uniform vec3 uDentN[6];
varying vec3 vCar;
#endif
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
#ifdef KIT_DENTS
  vCar = position;
  // crumpled metal: the skin pushed in round each hit
  if (uDent[0].w > 0.0) for (int i = 0; i < 6; i++) {
    if (uDent[i].w <= 0.0) continue;
    vec3 dv = position - uDent[i].xyz;
    float kr = 0.42 + uDent[i].w * 1.6, kd = length(dv) / kr;
    if (kd >= 1.0) continue;
    float ks = 1.0 - kd * kd, kw = sin(position.x * 17.0 + position.y * 23.0) * sin(position.z * 19.0 - position.y * 13.0);
    p.xyz += uDentN[i] * uDent[i].w * ks * (0.85 + 0.35 * kw);
    n = normalize(n + (dv / kr * 0.9 + vec3(kw, 0.0, -kw) * 0.22) * ks * min(1.0, uDent[i].w * 7.0));
  }
#endif
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
  n = mat3(instanceMatrix) * n;
#endif
  p = modelMatrix * p;
  n = normalize(mat3(modelMatrix) * n);
  int flags = int(aMat.z + 0.5);
  if ((flags & 8) != 0) {
    // (a breeze)
    float h = max(0.0, position.y - 1.0) * 0.012;
    p.x += sin(uTime * 1.7 + p.x * 0.3 + p.z * 0.2) * h;
    p.z += cos(uTime * 1.3 + p.z * 0.3) * h * 0.7;
  }
  vW = p.xyz;
  vN = n;
  vUvK = vec2(uv.x, -uv.y);
#ifdef KIT_AO
  vAo = uv1;
#endif
#ifdef KIT_TEX
  vAo = uv1.x;
#endif
  vK = ivec2(flags, int(aMat.w + 0.5));
  vCol = pow(color.rgb, vec3(2.2)) * ((flags & 8) != 0 ? vec3(0.62, 0.66, 0.72) : vec3(1.0));
#ifdef KIT_ITINT
  vec3 tint = pow(iTint, vec3(2.2));
#else
  vec3 tint = uPaint;
#endif
#ifdef KIT_CAR
  if ((flags & 1) != 0) vCol = tint;
  else if ((flags & 128) != 0) vCol *= tint;
#else
  if ((flags & 1) != 0) {
    vCol *= tint;
#ifdef KIT_GRIME
    vCol = max(mix(vec3(dot(vCol, vec3(0.2126, 0.7152, 0.0722))), vCol, 1.35), 0.0) * 1.06;
#endif
  }
#endif
  float ndl = dot(n, uSunDir);
  // (leaves let the light through)
  vL.x = (flags & 8) != 0 ? 0.35 + 0.65 * abs(ndl) : max(ndl, 0.0);
#ifdef KIT_CAR
  vL.x *= liteSun(p.xyz);
#endif
  vL.y = n.y * 0.5 + 0.5;
  vL.z = aMat.x;
  vL.w = color.a;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

const KIT_FS = /* glsl */ `
precision highp sampler2DArray;
${L_GLSL}
uniform sampler2DArray tAlbedo;
uniform vec4 uLights;
uniform float uSiren;
#ifdef KIT_AO
uniform sampler2D aoMap;
varying vec2 vAo;
#endif
#ifdef KIT_TEX
varying float vAo;
#endif
varying vec2 vUvK;
varying vec3 vCol;
varying vec3 vW;
varying vec3 vN;
varying vec4 vL;
flat varying ivec2 vK;
${SHADOW_GLSL}
${LAMPS_GLSL}
#ifdef KIT_DENTS
varying vec3 vCar;
${CAR_SKIN}
#endif
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec3 skyAt(float y) { return mix(uHaze, uZenith * 1.1, smoothstep(-0.25, 0.4, y)); }
void main() {
  int fl = vK.x;
  vec3 V = vW - cameraPosition;
  float dist = length(V);
  vec3 c;
  float sun = vL.x;
  vec3 light = uSun * sun + mix(uDown, uUp, vL.y);
  // indoors: the lamps in the ceiling, not the sky
  if ((fl & 32) != 0) light = uIndoor * (vL.y > 0.5 ? mix(0.74, 0.95, vL.y * 2.0 - 1.0) : mix(0.6, 0.74, vL.y * 2.0));
  if (uHeadDir.x + uHeadDir.z != 0.0 || uFlash.w > 0.0) light += liteLamps(vW, vN);
  if ((fl & 2) != 0) {
    // glazing: a tinted mirror of the sky and the street, a room here and there behind it, mullions between the panes
    V /= dist;
    vec3 R = reflect(V, vN);
    float f = 1.0 - clamp(-dot(V, vN), 0.0, 1.0);
    f *= f;
    vec3 tint = vCol / max(max(vCol.r, vCol.g), max(vCol.b, 1e-3));
#ifdef KIT_CAR
    c = vec3(0.012, 0.015, 0.018) + skyAt(R.y) * (R.y > 0.0 ? 0.16 + 0.5 * f * f : 0.03);
#else
    vec2 cell = floor(vUvK) + floor(vW.y / 3.3) * 17.0 + floor(dot(vW.xz, vec2(0.11, 0.13)));
    float r = h2(cell);
    float sees = smoothstep(-0.05, 0.25, R.y + (vW.y - 18.0) * 0.012);
    float near = 1.0 - smoothstep(60.0, 220.0, dist);
    vec3 street = mix(uDown, uUp, 0.5) * 0.3;
    c = mix(street, skyAt(R.y) * mix(vec3(1.0), tint, 0.6) * (0.3 + 0.6 * f * f), sees) + vCol * 0.02;
    if (vK.y != 9) {
      c += (1.0 - uNight) * light * vec3(0.5, 0.45, 0.38) * mix(0.05, 0.05 + 0.1 * step(0.7, r), near) * (1.0 - f);
      c += uNight * uNight * step(0.62 + 0.14 * (1.0 - near), fract(r * 13.7)) * mix(vec3(1.0, 0.62, 0.3), vec3(0.7, 0.8, 1.0), step(0.75, fract(r * 7.1))) * (0.35 + 0.5 * r);
    }
    // a shop behind the glass at street level: its back wall, with stock on the shelves
    if (vW.y < 4.3 && abs(vN.y) < 0.3 && dist < 95.0) {
      vec3 T = vec3(vN.z, 0.0, -vN.x);
      vec2 q = vec2(dot(vW, T), vW.y) + vec2(dot(V, T), V.y) * (3.4 / max(-dot(V, vN), 0.2));
      float unit = floor(dot(vW, T) / 5.0), st = h2(vec2(unit, 3.7));
      vec2 g = vec2(floor(q.x / 0.46), floor(q.y / 0.42));
      float k = h2(g + unit * 7.0);
      vec3 wall = mix(vec3(0.62, 0.54, 0.44), vec3(0.66, 0.68, 0.66), step(0.5, st)), shop = wall;
      vec3 item = (0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + k + st))) * 0.45 + 0.14;
      if (q.y < 2.2 && q.y > 0.2) shop = fract(q.y / 0.42) < 0.12 ? wall * 0.5 : k > 0.16 && fract(q.y / 0.42) < 0.5 + k * 0.4 ? item : wall * 0.45;
      else if (q.y >= 3.3) shop = fract(q.y * 0.6) < 0.2 ? vec3(1.3, 1.25, 1.1) : vec3(0.6);
      else if (q.y <= 0.2) shop = wall * 0.5;
      c = mix(c, shop * mix(0.5, 0.75, uNight) + c * 0.35, (1.0 - f) * (1.0 - smoothstep(60.0, 95.0, dist)));
    }
    vec2 fw = max(fwidth(vUvK), vec2(1e-5));
    vec2 ln = clamp(vec2(0.0225, 0.015) / fw + 0.5 - abs(fract(vUvK + 0.5) - 0.5) / fw, 0.0, 1.0) * min(vec2(1.0), vec2(0.045, 0.03) / fw);
    c *= 1.0 - 0.6 * max(ln.x, ln.y);
#endif
  } else if ((fl & 4) != 0) {
    float on = 1.0, k = 3.0;
    int g = vK.y;
#ifdef KIT_CAR
    if (g == 1) { on = 0.05 + uLights.x * 1.4; k = 5.0; }
    else if (g == 2) { on = 0.08 + uLights.x + uLights.y * 3.0; k = 2.5; }
    else if (g == 3) on = 0.12 + max(uLights.z, uLights.w) * 3.0;
    else if (g == 5) on = 0.05;
    else if (g == 6) on = uSiren < 0.0 ? 0.05 : step(0.5, fract(uSiren * 2.0)) * 6.0;
    else if (g == 7) on = uSiren < 0.0 ? 0.05 : (1.0 - step(0.5, fract(uSiren * 2.0))) * 6.0;
#else
    k = 3.2;
    on = mix(0.35, 1.0, uNight);
    if ((fl & 32) != 0) on = 0.6;
    else if (vCol.b < 0.8 && vCol.g > 0.7 && vCol.r > 0.9) on = smoothstep(0.3, 0.65, uNight) * 1.4;
#endif
#ifdef KIT_TEX
    vec3 lens = texture(tAlbedo, vec3(vUvK, floor(vL.z + 0.5))).rgb;
    c = vCol * lens * (lens * 1.3 * on * k + light * 0.8);
#else
    c = vCol * (on * k + light * 0.25);
#endif
  } else {
#ifdef KIT_TEX
    vec4 a4 = texture(tAlbedo, vec3(vUvK, floor(vL.z + 0.5)));
    if ((fl & 64) != 0 && a4.a < 0.45) discard;
    vec3 a = a4.rgb * mix(0.5, 1.0, vAo);
    light = uSun * sun + (light - uSun * sun) * vAo;
#else
    vec3 a = texture(tAlbedo, vec3(vUvK, floor(vL.z + 0.5))).rgb;
#endif
    vec3 pc = vCol;
#ifdef KIT_DENTS
    if ((fl & 1) != 0 && uFinish.x + uFinish.y > 0.5) pc = carSkin(pc, vCar, normalize(vN).y, 1.0 - clamp(-dot(V / dist, normalize(vN)), 0.0, 1.0), uTime);
#endif
    c = a * pc;
#ifdef KIT_AO
    float ao = texture2D(aoMap, vAo).r;
    c *= mix(1.0, ao, 0.45);
    light = (fl & 32) != 0 ? light * mix(0.35, 1.0, ao) : uSun * sun + (light - uSun * sun) * ao;
#endif
#ifdef KIT_GRIME
    if ((fl & 32) == 0) c *= mix(0.85, 1.0, smoothstep(0.0, 1.4, vW.y));
#endif
    c *= light;
#ifdef KIT_CAR
    if ((fl & 16) != 0) {
      // the clearcoat: sky along the shoulders and in the bonnet, the sun as a spark
      V /= dist;
      vec3 N = normalize(vN);
      vec3 R = reflect(V, N);
      float f = 1.0 - clamp(-dot(V, N), 0.0, 1.0);
      f *= f;
      float coat = 1.0;
#ifdef KIT_DENTS
      if ((fl & 1) != 0 && uFinish.x > 0.5) {
        if (uFinish.x < 1.5) coat = 0.0;
        else if (uFinish.x > 2.5 && uFinish.x < 3.5) c = mix(c, pc * (skyAt(R.y) * smoothstep(-0.15, 0.1, R.y) + 0.06) * 1.5, 0.85);
      }
#endif
      c += coat * skyAt(R.y) * step(0.0, R.y) * (0.05 + 0.5 * f * f) * (0.35 + 0.65 * vL.y);
      float s = max(dot(R, uSunDir), 0.0);
      s *= s; s *= s; s *= s; s *= s; s *= s;
      c += coat * uSun * s * s * 0.9 * step(0.05, vL.x);
    }
#endif
  }
  float fog = dist * uHazeD;
  c = mix(uHaze, c, exp(-fog * fog));
  gl_FragColor = vec4(c, 1.0);
  ${END}
}`;

/**
 * The ground, by itself: half of every picture, so it has the shortest shader here (nothing about windows, lamps, dents
 * or rooms), and what changes slowly across it (haze, the patches in the lawn) is worked out as cheaply as it can be.
 */
const GROUND_FS = /* glsl */ `
precision highp sampler2DArray;
${L_GLSL}
uniform sampler2DArray tAlbedo;
varying vec2 vUvK;
varying vec3 vCol;
varying vec3 vW;
varying vec3 vN;
varying vec4 vL;
flat varying ivec2 vK;
${SHADOW_GLSL}
${LAMPS_GLSL}
void main() {
  vec3 V = vW - cameraPosition;
  float d2 = dot(V, V);
  vec3 c = texture(tAlbedo, vec3(vUvK, floor(vL.z + 0.5))).rgb;
  vec3 light = uSun * (vL.x * liteSun(vW)) + mix(uDown, uUp, vL.y);
  if (uHeadDir.x + uHeadDir.z != 0.0 || uFlash.w > 0.0) light += liteLamps(vW, vN);
  // the tile never shows: light and dark patches, far bigger than it and never in step with it
  float patchy = sin(vW.x * 0.23 + 1.7 * sin(vW.z * 0.11)) * sin(vW.z * 0.19 + 1.3 * sin(vW.x * 0.083));
  if (vL.z > 19.5 && vL.z < 20.5) {
    // pale shell sand, darker where the waves reach
    float gr = dot(c, vec3(0.33)), dist = sqrt(d2);
    c = vec3(0.70, 0.60, 0.455) * mix(1.0, clamp(gr * 3.4, 0.55, 1.35), 0.45);
    c *= 0.94 + 0.06 * sin(dot(vW.xz, vec2(0.8, 2.6)) * 1.7 + sin(vW.x * 0.21) * 3.0) * smoothstep(60.0, 12.0, dist);
    c *= mix(1.0, 0.55, smoothstep(-0.42, -0.7, vW.y));
    c *= mix(vec3(1.0), vCol, 0.35);
  } else {
    c *= vCol * (1.0 + 0.11 * patchy);
    if (vL.z > 18.5 && vL.z < 19.5) c *= vec3(0.78, 0.92, 1.05) * mix(vec3(1.0), vec3(0.56, 0.82, 0.42), clamp(d2 * 0.00014, 0.0, 0.9));
  }
  c *= light;
  c = mix(uHaze, c, exp(-d2 * uHazeD * uHazeD));
  gl_FragColor = vec4(c, 1.0);
  ${END}
}`;

type KitU = Record<string, THREE.IUniform>;
const ONE = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
ONE.needsUpdate = true;
L.tShadow.value = ONE;

function kitTwin(m: THREE.MeshStandardMaterial): THREE.ShaderMaterial {
  const u = m.userData.kit as KitU, d = m.defines ?? {};
  const defs: Record<string, string> = {};
  for (const k of ['KIT_ITINT', 'KIT_GRIME', 'KIT_AO', 'KIT_CAR', 'KIT_DENTS', 'KIT_TEX']) if (k in d) defs[k] = '';
  const t = new THREE.ShaderMaterial({
    vertexShader: KIT_VS,
    fragmentShader: m.userData.ground ? GROUND_FS : KIT_FS,
    defines: defs,
    uniforms: { ...L, uTime: shared.uTime, uNight: shared.uNight, tAlbedo: u.tAlbedo, uPaint: u.uPaint, uLights: u.uLights, uSiren: u.uSiren, aoMap: { value: m.aoMap }, ...(u.uDent ? { uDent: u.uDent, uDentN: u.uDentN, uPaint2: u.uPaint2, uFinish: u.uFinish } : {}) },
    glslVersion: null,
  });
  // (its layers are drawn from the top down: where two are too close to tell apart, the one already there stays)
  if (m.userData.ground) t.depthFunc = THREE.LessDepth;
  return t;
}

// --------------------------------------------------------------------------------- three's own lit materials
const LIT_PARS = /* glsl */ `
${L_GLSL}
varying vec3 vLit;
${SHADOW_GLSL}
${LAMPS_GLSL}`;
const LIT_VS = /* glsl */ `
{
  vec3 ln = objectNormal;
  #ifdef USE_INSTANCING
  ln = mat3(instanceMatrix) * ln;
  #endif
  ln = normalize(mat3(modelMatrix) * ln);
  vec4 lw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  lw = instanceMatrix * lw;
  #endif
  lw = modelMatrix * lw;
  #ifdef DOUBLE_SIDED
  float lnd = abs(dot(ln, uSunDir)) * 0.8 + 0.1;
  #else
  float lnd = max(dot(ln, uSunDir), 0.0);
  #endif
  vLit = uSun * lnd * liteSun(lw.xyz) + mix(uDown, uUp, ln.y * 0.5 + 0.5);
  // (people in a lit room)
  vec3 rm = abs(lw.xyz - uRoomAt) - uRoomR;
  if (max(rm.x, max(rm.y, rm.z)) < 0.0) vLit = uIndoor * (0.8 + 0.2 * ln.y);
  if (uHeadDir.x + uHeadDir.z != 0.0 || uFlash.w > 0.0) vLit += liteLamps(lw.xyz, ln);
}`;

/** light at the vertices on three's plainest material (which brings its own skinning, maps, alpha and fog) */
function light(t: THREE.MeshBasicMaterial, uniforms: KitU, extra?: (sh: THREE.WebGLProgramParametersWithUniforms) => void, key = '') {
  t.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, L, { uTime: shared.uTime, uNight: shared.uNight }, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${LIT_PARS}`)
      .replace(/#if defined \( USE_ENVMAP \) \|\| defined \( USE_SKINNING \)([\s\S]*?)#endif/, '$1')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${LIT_VS}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLit;\nuniform vec3 uGlow;\nuniform float uGlowK;')
      .replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', 'vec3 outgoingLight = reflectedLight.indirectDiffuse * vLit + uGlow * uGlowK;');
    extra?.(sh);
  };
  t.customProgramCacheKey = () => 'lite' + key;
}

const HURT = /* glsl */ `
if (uWound[0].w + uSplash + uIce + uChar > 0.0) {
  float n = fract(sin(dot(floor(vRest * 46.0), vec3(12.99, 78.23, 37.7))) * 43758.5), b = 0.0;
  for (int i = 0; i < 8; i++) {
    if (uWound[i].w <= 0.0) continue;
    vec3 d = vRest - uWound[i].xyz;
    if (d.y < 0.0) d.y *= 0.62;
    b = max(b, 1.0 - smoothstep(0.7, 1.0, length(d) / uWound[i].w + n * 0.25));
  }
  b = max(b, step(1.0 - uSplash * 0.4, n) * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.004, 0.006), b * 0.94);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.8, 0.95), uIce * 0.75);
  diffuseColor.rgb *= 1.0 - uChar * 0.9;
}`;

type Std = THREE.MeshStandardMaterial;
function stdTwin(m: Std): THREE.MeshBasicMaterial {
  const cloth = m.userData.cloth as KitU | undefined;
  /** blood, ice and soot on them (entities/wounds.ts) */
  const hurt = m.userData.wounds as KitU | undefined;
  const t = new THREE.MeshBasicMaterial({ map: m.map, vertexColors: m.vertexColors, alphaMap: m.alphaMap });
  t.color = m.color; // (the same object: the game's changes show)
  const u = { uGlow: { value: m.emissive ?? new THREE.Color(0) }, uGlowK: { value: 0 } };
  t.userData.glow = u.uGlowK;
  if (cloth)
    light(
      t,
      { ...u, ...cloth, ...hurt },
      (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float aPart;\nflat varying float vPart;\nvarying float vRy;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart;\nvRy = position.y;' + (hurt ? '\nvRest = position;' : ''));
        if (hurt) sh.vertexShader = sh.vertexShader.replace('varying float vRy;', 'varying float vRy;\nvarying vec3 vRest;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
uniform sampler2D uHeadMap, uMask;
uniform float uMode, uTint;
uniform vec4 uL0, uK;
uniform vec3 uTopC, uBotC, uShoeC, uGloveC, uShirtMean;
flat varying float vPart;
varying float vRy;`)
          .replace('#include <map_fragment>', `
{
  // (body and head are the two halves of one sheet)
  vec3 a = texture2D(map, vMapUv).rgb, hd = texture2D(uHeadMap, vMapUv).rgb;
  bool half1 = vMapUv.x < 0.5;
  if (!half1) a = hd;
  const vec3 LM = vec3(0.2126, 0.7152, 0.0722);
  float lm = dot(a, LM);
  if (half1 && uMode > 0.5) {
    float cloth = texture2D(uMask, vMapUv).r;
    if (uMode < 1.5) {
      float shirt = cloth * step(0.5, vPart) * step(vPart, 4.5) * step(uL0.z - 0.08, vRy);
      float rel = clamp((lm + 0.01) / (dot(uShirtMean, LM) + 0.01), 0.35, 1.6);
      a = mix(a, min(uTopC * mix(1.0, rel, 0.55), vec3(0.6)), shirt * uTint);
    } else {
      float det = 0.75 + 0.6 * clamp(lm * 2.0, 0.0, 0.6);
      vec3 d = vPart > 7.5 ? uShoeC : vPart > 5.5 ? uBotC : uTopC;
      if (vPart > 4.5 && vPart < 5.5) { if (uK.y > 0.5) a = uGloveC * det; }
      else if (vPart > 0.5) a = mix(a, d * det, vPart > 7.5 ? 0.8 : max(cloth, (vPart > 1.5 && vPart < 2.5) || vPart > 5.5 ? 0.85 : 0.0));
    }
  }
  float wl = dot(a, LM);
  if (half1) a *= min(1.0, 0.5 / max(wl, 1e-3));
  diffuseColor.rgb *= a;
}${hurt ? HURT : ''}`);
        if (hurt) sh.fragmentShader = sh.fragmentShader.replace('varying float vRy;', 'varying float vRy;\nvarying vec3 vRest;\nuniform vec4 uWound[8];\nuniform float uSplash, uIce, uChar;');
      },
      hurt ? 'hurt' : 'person',
    );
  else light(t, u);
  return t;
}

// --------------------------------------------------------------------------------- the swap
const twins = new WeakMap<THREE.Material, THREE.Material>();
const COPY = ['transparent', 'blending', 'side', 'depthTest', 'depthWrite', 'alphaTest', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'toneMapped', 'fog', 'name'] as const;

/** the small stand-in for a material (itself, if it was never lit) */
export function twin(m: THREE.Material): THREE.Material {
  let t = twins.get(m);
  if (!t) {
    const std = m as Std & { isMeshStandardMaterial?: boolean; isMeshLambertMaterial?: boolean; isMeshPhongMaterial?: boolean };
    if (m.userData.twin) t = (m.userData.twin as () => THREE.Material)();
    else if (m.userData.kit) t = kitTwin(std);
    else if (std.isMeshStandardMaterial || std.isMeshLambertMaterial || std.isMeshPhongMaterial) t = stdTwin(std);
    else t = m;
    if (t !== m) {
      for (const k of COPY) if ((m as unknown as Record<string, unknown>)[k] !== undefined && !(k === 'fog' && (m.userData.kit || m.userData.twin))) (t as unknown as Record<string, unknown>)[k] = (m as unknown as Record<string, unknown>)[k];
      const made = t;
      m.addEventListener('dispose', function gone() {
        m.removeEventListener('dispose', gone);
        made.dispose();
        twins.delete(m);
      });
    }
    twins.set(m, t);
  }
  if (t !== m) {
    // what the game changes as it goes
    t.opacity = m.opacity;
    if (t.side !== m.side) t.side = m.side;
    const g = t.userData.glow as THREE.IUniform<number> | undefined;
    if (g) g.value = (m as Std).emissiveIntensity ?? 0;
  }
  return t;
}

/**
 * A shader met for the first time in the middle of the game (a new gun, the first explosion) would stop everything
 * while the driver builds it: a third of a second on a fast Mac, far longer on a Chromebook. So such a thing is left out
 * of the picture for the few frames its shader takes to build on the side, and the game goes on.
 */
export class Shaders {
  /** from here on nothing waits (while the loading screen is up, waiting is fine) */
  live = false;
  private known = new WeakMap<THREE.Material, Set<number>>();
  private wait: { o: THREE.Object3D; m: THREE.Material; kind: number }[] = [];
  private building: { m: THREE.Material; kind: number; t: number }[] = [];
  constructor(private r: THREE.WebGLRenderer) {}
  /** may it be drawn? */
  ok(o: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material): boolean {
    const q = o as THREE.InstancedMesh & { isSkinnedMesh?: boolean; isPoints?: boolean };
    // (what makes three build another version of the same material)
    const c = g.attributes.color as THREE.BufferAttribute | undefined, kind = (q.isInstancedMesh ? 1 : 0) | (q.isSkinnedMesh ? 2 : 0) | (q.instanceColor ? 4 : 0) | (c ? (c.itemSize === 4 ? 16 : 8) : 0) | (g.morphAttributes.position ? 32 : 0) | (q.isPoints ? 64 : 0);
    let s = this.known.get(m);
    if (s?.has(kind)) return true;
    if (!s) this.known.set(m, (s = new Set()));
    if (!this.live) return s.add(kind), true;
    if (!this.wait.some((w) => w.m === m && w.kind === kind) && !this.building.some((w) => w.m === m && w.kind === kind)) this.wait.push({ o, m, kind });
    return false;
  }
  /** once a frame, after the picture: start what is waiting (one a frame), let in what is done */
  tick(camera: THREE.Camera, scene: THREE.Scene) {
    const w = this.wait.shift();
    if (w) {
      // (the thing alone, without what hangs on it, in the material it is drawn with)
      const o = Object.create(w.o, { material: { value: w.m, writable: true }, children: { value: [] }, visible: { value: true } }) as THREE.Object3D;
      this.r.compile(o, camera, scene);
      this.building.push({ m: w.m, kind: w.kind, t: performance.now() });
    }
    if (!this.building.length) return;
    const props = (this.r as unknown as { properties: { get(m: THREE.Material): { programs?: Map<string, { isReady(): boolean }> } } }).properties;
    this.building = this.building.filter((b) => {
      const ps = props.get(b.m).programs;
      if (ps && performance.now() - b.t < 4000 && [...ps.values()].some((p) => !p.isReady())) return true;
      this.known.get(b.m)?.add(b.kind);
      return false;
    });
  }
}

/** every draw of this renderer goes through the twins */
export function drawTwins(r: THREE.WebGLRenderer, shaders: Shaders) {
  const draw = r.renderBufferDirect;
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const im = object as THREE.InstancedMesh;
    if (im.isInstancedMesh && im.count === 0) return;
    const t = twin(material);
    if (!shaders.ok(object, geometry, t)) return;
    return draw.call(this, camera, scene, geometry, t, object, group);
  };
}
