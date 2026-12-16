import * as THREE from 'three';
import type { CityMap } from './map';
import { SEA_Y } from './map';
import { shared } from '../render/kitMaterial';
import { LITE } from '../lite/lite';
import { liteWater } from '../lite/water';

/**
 * The sea and the bay: one big plane with two scrolling procedural normal maps, image-based
 * reflection from the sky's environment, a sun glitter, and colour by depth (a distance-to-
 * shore field from the map: turquoise shallows, a foam line at the edge, deep blue offshore).
 */

function normalTexture(size = 512): THREE.DataTexture {
  // a patch of sea: a few dozen wave trains running roughly with the wind, each a whole number of times across the
  // tile (so it repeats), shorter ones steeper; alpha = height (for the crests)
  const h = new Float32Array(size * size), gx = new Float32Array(size * size), gy = new Float32Array(size * size);
  const E = new Float32Array(size), G = new Float32Array(size);
  let seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const T = Math.PI * 2;
  for (let k = 0; k < 44; k++) {
    const n = 2 + Math.pow(r(), 1.7) * 34; // waves across the tile
    const th = 0.5 + (r() + r() + r() - 1.5) * 1.5;
    const kx = Math.round(Math.cos(th) * n), ky = Math.round(Math.sin(th) * n);
    const m = Math.hypot(kx, ky);
    if (m < 1) continue;
    const amp = 0.55 / Math.pow(m, 1.15), ph = r() * T;
    // (whole numbers of waves across a power-of-two tile: every phase is one of `size` values, so look them up)
    for (let p = 0; p < size; p++) {
      const a = (p / size) * T + ph;
      // (sharpened crests: e^sin instead of sin)
      E[p] = amp * Math.exp(Math.sin(a) - 1);
      G[p] = E[p] * Math.cos(a);
    }
    const M = size - 1;
    for (let y = 0, i = 0; y < size; y++)
      for (let x = 0; x < size; x++, i++) {
        const p = (kx * x + ky * y) & M;
        h[i] += E[p];
        gx[i] += G[p] * kx;
        gy[i] += G[p] * ky;
      }
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of h) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
  const d = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const nx = -gx[i] * 0.42, ny = -gy[i] * 0.42;
    const l = Math.hypot(nx, ny, 1);
    d[i * 4] = ((nx / l) * 0.5 + 0.5) * 255;
    d[i * 4 + 1] = ((ny / l) * 0.5 + 0.5) * 255;
    d[i * 4 + 2] = ((1 / l) * 0.5 + 0.5) * 255;
    d[i * 4 + 3] = ((h[i] - lo) / (hi - lo)) * 255;
  }
  const t = new THREE.DataTexture(d, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = LITE ? 2 : 8;
  t.needsUpdate = true;
  return t;
}

/** distance to the nearest land (metres, capped) over the map bounds */
function shoreField(map: CityMap, cell = 4): { tex: THREE.DataTexture; x0: number; z0: number; w: number; h: number } {
  const b = map.bounds;
  const W = Math.ceil((b.x1 - b.x0) / cell), H = Math.ceil((b.z1 - b.z0) / cell);
  const land = map.landGrid(b.x0, b.z0, cell, W, H, SEA_Y + 0.05);
  // two-pass chamfer distance
  const INF = 1e9;
  const d = new Float32Array(W * H);
  for (let k = 0; k < W * H; k++) d[k] = land[k] ? 0 : INF;
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= W || j >= H ? INF : d[j * W + i]);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      d[k] = Math.min(d[k], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414);
    }
  for (let j = H - 1; j >= 0; j--)
    for (let i = W - 1; i >= 0; i--) {
      const k = j * W + i;
      d[k] = Math.min(d[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414);
    }
  const out = new Uint8Array(W * H * 4);
  for (let k = 0; k < W * H; k++) {
    const m = Math.min(255, d[k] * cell * 1.0);
    out[k * 4] = m;
    out[k * 4 + 1] = m;
    out[k * 4 + 2] = m;
    out[k * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(out, W, H);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, x0: b.x0, z0: b.z0, w: W * cell, h: H * cell };
}

export class Water {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshPhysicalMaterial;
  constructor(map: CityMap, skyline?: { tex: THREE.DataTexture; x0: number; z0: number; w: number; h: number }) {
    const field = shoreField(map);
    const nt = normalTexture(256);
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x0b3a4a, roughness: 0.05, metalness: 0.0, normalMap: nt, envMapIntensity: 1.9, ior: 1.33, specularIntensity: 1 });
    mat.normalScale.set(0.16, 0.16);
    const uniforms = {
      tShore: { value: field.tex },
      uShore: { value: new THREE.Vector4(field.x0, field.z0, field.w, field.h) },
      uBeachX: { value: map.shoreX },
      tCity: { value: skyline?.tex ?? null },
      uCity: { value: skyline ? new THREE.Vector4(skyline.x0, skyline.z0, skyline.w, skyline.h) : new THREE.Vector4(0, 0, 1, 1) },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms, { uTime: shared.uTime, uNight: shared.uNight });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWW;\nuniform float uTime;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vWW;
uniform float uTime;
uniform float uNight;
uniform sampler2D tShore;
uniform vec4 uShore;
uniform float uBeachX;
uniform sampler2D tCity;
uniform vec4 uCity;
/** march the reflected ray over the skyline height field: rgb = facade colour, a = hit */
vec4 skylineHit(vec3 p, vec3 r) {
  if (r.y <= 0.0) return vec4(0.0);
  float t = 3.0;
  for (int i = 0; i < 30; i++) {
    vec3 q = p + r * t;
    if (q.y > 260.0) break;
    vec2 cu = (q.xz - uCity.xy) / uCity.zw;
    // (off the edge of the map: open sea, nothing stands there)
    if (cu.x < 0.0 || cu.y < 0.0 || cu.x > 1.0 || cu.y > 1.0) break;
    vec4 c = texture2D(tCity, cu);
    // (a low ray starts out under street level: empty ground is not a building)
    if (c.a > 0.004 && c.a * 255.0 > q.y) return vec4(c.rgb, t);
    t *= 1.16;
    t += 1.5;
  }
  return vec4(0.0);
}
float shoreDist() {
  vec2 uv = (vWW.xz - uShore.xy) / uShore.zw;
  float d = texture2D(tShore, uv).r * 255.0;
  // the beach shelves gently: shallow out to ~120 m off the sand
  float beach = max(0.0, vWW.x - (uBeachX - 18.0));
  d = min(d, mix(255.0, beach * 1.2, step(-560.0, vWW.z) * step(vWW.z, 560.0) * step(uBeachX - 60.0, vWW.x)));
  return d;
}`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `{
  // three sizes of the same sea sliding over each other, turned so the tile never shows: a long swell, waves, ripples.
  // Far off the ripples average out and what is left is a rougher mirror (below), not a sparkle of pixels
  vec2 p = vWW.xz;
  float wd = length(vWW - cameraPosition);
  vec2 pa = mat2(0.94, -0.34, 0.34, 0.94) * p, pb = mat2(0.64, 0.77, -0.77, 0.64) * p;
  vec2 n1 = texture2D(normalMap, p * 0.0125 + vec2(uTime * 0.006, uTime * 0.0035)).xy * 2.0 - 1.0;
  vec2 n2 = texture2D(normalMap, pa * 0.047 + vec2(uTime * 0.017, -uTime * 0.006)).xy * 2.0 - 1.0;
  vec2 n3 = texture2D(normalMap, pb * 0.19 + vec2(-uTime * 0.03, uTime * 0.041)).xy * 2.0 - 1.0;
  float nearK = 1.0 - smoothstep(20.0, 160.0, wd);
  // (calmer in the lee of the land)
  float calm = mix(0.45, 1.0, smoothstep(2.0, 60.0, sd));
  vec3 mapN = normalize(vec3((n1 * 0.55 + n2 * 0.75 + n3 * 0.5 * nearK) * 0.36 * calm * mix(0.55, 1.0, nearK), 1.0));
  // world: plane faces +y, its tangent frame is x / -z
  vec3 wn = normalize(vec3(mapN.x, mapN.z, -mapN.y));
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = mix(0.06, 0.26, smoothstep(15.0, 400.0, length(vWW - cameraPosition)));`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float sd = shoreDist();
// sandy shallows only off the beach; seawalls and docks drop straight into the bay
float beachD = max(0.0, vWW.x - (uBeachX - 18.0)) * step(-560.0, vWW.z) * step(vWW.z, 560.0) + 9999.0 * (1.0 - step(-560.0, vWW.z) * step(vWW.z, 560.0));
beachD = vWW.x > uBeachX - 60.0 ? beachD : 9999.0;
vec3 deep = vec3(0.004, 0.022, 0.034);
vec3 bay = vec3(0.008, 0.04, 0.045);
vec3 mid = vec3(0.006, 0.045, 0.055);
vec3 shallow = vec3(0.075, 0.3, 0.26);
vec3 wc = mix(shallow, mid, smoothstep(1.0, 16.0, beachD));
wc = mix(wc, deep, smoothstep(30.0, 160.0, beachD));
// the bay (west of the island): murky green-blue, no turquoise
wc = mix(wc, bay, step(vWW.x, 380.0));
wc = mix(wc, wc * 0.7, smoothstep(0.0, 6.0, sd) * (1.0 - smoothstep(0.0, 1.0, 16.0 - beachD)));
diffuseColor.rgb = wc * mix(1.0, 0.25, uNight);
`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{
#ifdef USE_ENVMAP
  {
    // the city in the water: what the reflected ray meets first, the skyline or the sky
    vec3 Vw = normalize(vWW - cameraPosition);
    vec3 Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    // ripples smear reflections into streaks rather than scattering them: a gentler normal
    vec3 Nr = normalize(mix(vec3(0.0, 1.0, 0.0), Nw, 0.3));
    vec3 Rw = reflect(Vw, Nr);
    vec4 hit = skylineHit(vWW + vec3(0.0, 0.05, 0.0), Rw);
    if (hit.a > 0.0) {
      float nv = clamp(dot(-Vw, Nw), 0.0, 1.0);
      float Fw = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
      vec3 skyR = getIBLRadiance(geometryViewDir, normal, 0.05);
      bool glassy = hit.r < 0.02;
      // facades lit by the day (glass towers mirror the sky), dark with lit windows by night
      vec3 fac = glassy ? skyR * vec3(0.4, 0.45, 0.5) : pow(hit.rgb, vec3(2.2)) * mix(1.7, 0.02, uNight) * (0.6 + 0.4 * (1.0 - uNight));
      float win = step(0.94, fract(sin(dot(floor(Rw.xz * 400.0), vec2(12.9898, 78.233))) * 43758.5453));
      fac += vec3(1.0, 0.75, 0.45) * win * 0.12 * uNight;
      // distance haze: far shores fade into the sky colour
      fac = mix(fac, skyR, 1.0 - exp(-hit.a * 0.0022));
      // (never darker than a third of what was there: less than nothing came out as stripes of odd colours at dusk)
      outgoingLight = max(outgoingLight + (fac - skyR) * Fw, outgoingLight * 0.35);
    }
  }
#endif
  {
    // light through the thin tops of the waves: blue-green glow where they stand up towards you
    vec3 Vs = normalize(cameraPosition - vWW);
    float crest = texture2D(normalMap, (mat2(0.94, -0.34, 0.34, 0.94) * vWW.xz) * 0.047 + vec2(uTime * 0.017, -uTime * 0.006)).a;
    float sss = smoothstep(0.45, 0.95, crest) * pow(1.0 - clamp(Vs.y, 0.0, 1.0), 2.0) * (1.0 - smoothstep(30.0, 220.0, length(vWW - cameraPosition)));
    outgoingLight += vec3(0.01, 0.075, 0.07) * sss * (1.0 - uNight * 0.92);
  }
  float sd2 = shoreDist();
  // foam where the water meets the land, pulsing with the swell
  float swell = sin(vWW.x * 0.25 + vWW.z * 0.05 - uTime * 1.6) * 0.5 + 0.5;
  float n = texture2D(normalMap, vWW.xz * 0.11 + uTime * 0.012).a * 0.6 + texture2D(normalMap, vWW.zx * 0.31 - uTime * 0.02).a * 0.5;
  // off the beach: sets of breakers rolling in, each one steepening, breaking white and running out on the sand
  float bd = max(0.0, vWW.x - (uBeachX - 18.0)) * step(abs(vWW.z), 600.0) + 999.0 * step(600.0, abs(vWW.z));
  if (vWW.x > uBeachX - 60.0 && bd < 46.0) {
    float wob = texture2D(normalMap, vec2(vWW.z * 0.004, uTime * 0.004)).a * 9.0 + sin(vWW.z * 0.021) * 2.5;
    float ph = (bd + wob) / 13.0 + uTime * 0.16, k = fract(ph);
    float set = 0.45 + 0.55 * sin(floor(ph) * 2.4 + vWW.z * 0.011);
    float lace = smoothstep(0.38, 0.72, n);
    // the white lip, and the torn foam it leaves behind it
    float lip = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.05, 0.16, k));
    float trail = (1.0 - smoothstep(0.1, 0.75, k)) * lace * 0.55;
    float near2 = 1.0 - smoothstep(14.0, 40.0, bd);
    float white = clamp((lip * (0.5 + 0.5 * lace) + trail) * near2 * max(set, 0.0), 0.0, 1.0);
    outgoingLight += vec3(0.0, 0.05, 0.05) * smoothstep(0.75, 1.0, k) * near2 * (1.0 - uNight);
    outgoingLight = mix(outgoingLight, vec3(0.9, 0.95, 0.95) * mix(1.0, 0.16, uNight), white * 0.9);
  }
  float foam = smoothstep(1.2 + swell * 2.2, 0.0, sd2) * smoothstep(0.4, 0.7, n + 0.15);
  // a second, broken line of surf further out
  float surf2 = smoothstep(2.0, 0.0, abs(sd2 - (9.0 + swell * 4.0))) * smoothstep(0.55, 0.8, n) * 0.6;
  outgoingLight = mix(outgoingLight, vec3(0.88, 0.93, 0.93) * mix(1.0, 0.2, uNight), clamp(foam * 0.85 + surf2, 0.0, 0.85));
}
#ifdef USE_FOG
// the far sea goes off into the haze instead of ending in a dark line
outgoingLight = mix(outgoingLight, mix(outgoingLight, fogColor, 0.62), smoothstep(250.0, 2600.0, length(vWW - cameraPosition)));
#endif
#include <opaque_fragment>`,
        );
    };
    this.material = mat;
    const g = new THREE.PlaneGeometry(9000, 9000, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(g, LITE ? liteWater(nt, field.tex, uniforms.uShore.value, map.shoreX) : mat);
    // (under the whole city: drawn after it, so only the water you can see is worked out)
    if (LITE) this.mesh.renderOrder = 10;
    this.mesh.position.set(200, SEA_Y, 0);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'water';
    // a seabed under it (so the shallows read as sand)
  }
}
