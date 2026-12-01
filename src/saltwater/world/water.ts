import * as THREE from 'three';
import type { CityMap } from './map';
import { SEA_Y } from './map';
import { shared } from '../render/kitMaterial';

/**
 * The sea and the bay: one big plane with two scrolling procedural normal maps, image-based
 * reflection from the sky's environment, a sun glitter, and colour by depth (a distance-to-
 * shore field from the map: turquoise shallows, a foam line at the edge, deep blue offshore).
 */

function normalTexture(size = 256): THREE.DataTexture {
  // tileable value-noise height -> normal
  const h = new Float32Array(size * size);
  const oct = [[8, 1], [16, 0.5], [32, 0.25], [64, 0.12]];
  const rnd = (x: number, y: number, s: number) => {
    const n = Math.sin((((x % s) + s) % s) * 127.1 + (((y % s) + s) % s) * 311.7 + s * 17.3) * 43758.5453;
    return n - Math.floor(n);
  };
  for (const [f, a] of oct) {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * f, fy = (y / size) * f;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const v = rnd(ix, iy, f) * (1 - sx) * (1 - sy) + rnd(ix + 1, iy, f) * sx * (1 - sy) + rnd(ix, iy + 1, f) * (1 - sx) * sy + rnd(ix + 1, iy + 1, f) * sx * sy;
        h[y * size + x] += v * a;
      }
  }
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const hx = h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)];
      const hy = h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x];
      const nx = -hx * 3, ny = -hy * 3, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      d[i] = ((nx / l) * 0.5 + 0.5) * 255;
      d[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      d[i + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  const t = new THREE.DataTexture(d, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** distance to the nearest land (metres, capped) over the map bounds */
function shoreField(map: CityMap, cell = 4): { tex: THREE.DataTexture; x0: number; z0: number; w: number; h: number } {
  const b = map.bounds;
  const W = Math.ceil((b.x1 - b.x0) / cell), H = Math.ceil((b.z1 - b.z0) / cell);
  const land = new Uint8Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = b.x0 + (i + 0.5) * cell, z = b.z0 + (j + 0.5) * cell;
      land[j * W + i] = map.isLand(x, z) && !(x > map.shoreX - 40 && x < map.shoreX + 10) ? 1 : 0;
    }
  // the beach: the land edge is where the sand meets the sea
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
    vec4 c = texture2D(tCity, (q.xz - uCity.xy) / uCity.zw);
    if (c.a * 255.0 > q.y) return vec4(c.rgb, t);
    t *= 1.16;
    t += 1.5;
  }
  return vec4(0.0);
}
float shoreDist() {
  vec2 uv = (vWW.xz - uShore.xy) / uShore.zw;
  float d = texture2D(tShore, uv).r * 255.0;
  // the beach shelves gently: shallow out to ~120 m off the sand
  float beach = max(0.0, vWW.x - (uBeachX - 41.5));
  d = min(d, mix(255.0, beach * 1.2, step(-560.0, vWW.z) * step(vWW.z, 560.0) * step(uBeachX - 60.0, vWW.x)));
  return d;
}`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `{
  vec2 p = vWW.xz;
  vec3 n1 = texture2D(normalMap, p * 0.035 + vec2(uTime * 0.012, uTime * 0.007)).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(normalMap, p * 0.09 - vec2(uTime * 0.018, -uTime * 0.011)).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(normalMap, p * 0.011 + vec2(-uTime * 0.004, uTime * 0.006)).xyz * 2.0 - 1.0;
  vec3 mapN = normalize(vec3((n1.xy + n2.xy * 0.6 + n3.xy * 1.2) * normalScale, 1.0));
  // world: plane faces +y, its tangent frame is x / -z
  vec3 wn = normalize(vec3(mapN.x, mapN.z, -mapN.y));
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float sd = shoreDist();
// sandy shallows only off the beach; seawalls and docks drop straight into the bay
float beachD = max(0.0, vWW.x - (uBeachX - 41.5)) * step(-560.0, vWW.z) * step(vWW.z, 560.0) + 9999.0 * (1.0 - step(-560.0, vWW.z) * step(vWW.z, 560.0));
beachD = vWW.x > uBeachX - 60.0 ? beachD : 9999.0;
vec3 deep = vec3(0.004, 0.022, 0.034);
vec3 bay = vec3(0.008, 0.04, 0.045);
vec3 mid = vec3(0.006, 0.045, 0.055);
vec3 shallow = vec3(0.045, 0.2, 0.18);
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
      outgoingLight += (fac - skyR) * Fw;
    }
  }
#endif
  float sd2 = shoreDist();
  // foam where the water meets the land, pulsing with the swell
  float swell = sin(vWW.x * 0.25 + vWW.z * 0.05 - uTime * 1.6) * 0.5 + 0.5;
  float n = texture2D(normalMap, vWW.xz * 0.2 + uTime * 0.02).r;
  float foam = smoothstep(1.2 + swell * 2.2, 0.0, sd2) * smoothstep(0.4, 0.7, n + 0.15);
  // a second, broken line of surf further out
  float surf2 = smoothstep(2.0, 0.0, abs(sd2 - (9.0 + swell * 4.0))) * smoothstep(0.55, 0.8, n) * 0.6;
  outgoingLight = mix(outgoingLight, vec3(0.88, 0.93, 0.93) * mix(1.0, 0.2, uNight), clamp(foam * 0.85 + surf2, 0.0, 0.85));
}
#include <opaque_fragment>`,
        );
    };
    this.material = mat;
    const g = new THREE.PlaneGeometry(9000, 9000, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.position.set(200, SEA_Y, 0);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'water';
    // a seabed under it (so the shallows read as sand)
  }
}
