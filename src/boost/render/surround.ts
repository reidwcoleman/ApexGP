import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { packed, WORLD_U } from './world.ts';
import { GRADE_U } from './grade.ts';
import type { MapLook, TimeLook } from './looks.ts';

/**
 * What stands beyond the park: wooded hills close to, and far off a real range of mountains, the Tetons, from the
 * U.S. Geological Survey's elevations and air photographs (public domain; tools/boost/range.py), bent round the
 * park (lower to the east, where the city stands). Neo Tokyo has none: its towers go on till the haze takes them. Authored in the simulation frame (cm, z up) like the rest of the
 * arena. Lit by their own small shader rather than the stadium's lights, so at night a range is a
 * moonlit silhouette, not a mountain in the floodlights, and each layer fades into its own air.
 */

export interface SurroundView {
  group: THREE.Group;
  setLook(t: TimeLook, keyDirThree: [number, number, number]): void;
}

// a shared set of uniforms for every surround material
const U = {
  uSunDir: { value: new THREE.Vector3(0, 0, 1) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.4, 0.45, 0.55) },
  uFogCol: { value: new THREE.Color(0.7, 0.75, 0.85) },
  uHaze: { value: 0.00035 },
  uNight: { value: 0 },
  uSnowLine: { value: 0.6 },
};

/** see WORLD_LIGHT */
export const FAR_LIGHT = [U.uAmb, U.uFogCol, U.uHaze, U.uSnowLine];
export const FAR_SUN = [U.uSunCol];
export const FAR_DIR = U.uSunDir;

// ------------------------------------------------------------------ noise
function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise1(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i + seed * 57.3) * (1 - u) + hash1(i + 1 + seed * 57.3) * u;
}
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
/** ridged multifractal along an angle (periodic: sampled on a circle) */
function ridge(theta: number, scale: number, seed: number): number {
  let v = 0;
  let a = 0.55;
  let f = scale;
  for (let k = 0; k < 5; k++) {
    const x = Math.cos(theta) * f + seed * 13.1;
    const y = Math.sin(theta) * f + seed * 7.7;
    const n = 1 - Math.abs(noise2(x, y) * 2 - 1);
    v += n * n * a;
    a *= 0.5;
    f *= 2.1;
  }
  return v;
}

// ------------------------------------------------------------------ shading
const LIT_VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vH;
void main(){
  vCol = color;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vH = position.z;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// (the root turns sim cm into three metres, so world positions here are three's)
const LIT_COMMON = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFogCol; uniform float uHaze; uniform float uNight; uniform float uSnowLine;
float th2(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(th2(i), th2(i+vec2(1,0)), u.x), mix(th2(i+vec2(0,1)), th2(i+vec2(1,1)), u.x), u.y); }
vec3 shade(vec3 albedo, vec3 n){
  float ndl = max(dot(n, uSunDir), 0.0);
  float sky = 0.55 + 0.45 * n.y;
  return albedo * (uSunCol * ndl + uAmb * sky);
}
vec3 air(vec3 c, vec3 w){
  float d = length(w - cameraPosition);
  float f = 1.0 - exp(-d * uHaze);
  // the air picks up a little of the sun's colour toward it
  vec3 v = normalize(w - cameraPosition);
  vec3 fc = uFogCol + uSunCol * pow(max(dot(v, uSunDir), 0.0), 6.0) * 0.12;
  return mix(c, fc, clamp(f, 0.0, 0.94));
}`;

/** the near hills: meadow and forest */
function hillMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: LIT_VERT,
    fragmentShader: /* glsl */ `
      ${LIT_COMMON}
      varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vH;
      void main(){
        vec3 n = normalize(vN);
        // vCol: x = relative height 0…1, y = a per-vertex random, z = how far out (0 near … 1 far)
        float rel = vCol.x;
        float slope = 1.0 - n.y;
        vec3 forest = mix(vec3(0.03, 0.06, 0.03), vec3(0.05, 0.085, 0.035), vCol.y);
        vec3 meadow = mix(vec3(0.12, 0.2, 0.05), vec3(0.17, 0.24, 0.07), vCol.y);
        vec3 col;
        col = mix(meadow, forest, smoothstep(0.35, 0.6, vCol.y + slope * 0.8));
        col = mix(col, meadow * 1.15, smoothstep(0.75, 0.9, rel) * 0.5);
        vec3 c = shade(col, n);
        gl_FragColor = vec4(air(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** a polar heightfield ring between r0 and r1 (cm) */
function rangeRing(r0: number, r1: number, peak: number, scale: number, seed: number, segs = 720, rows = 22, terrace = 0, tall: (th: number) => number = () => 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let hmax = 1;
  const hs: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      // the range rises from its front edge, peaks a third of the way in, falls off behind
      const prof = Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.8;
      const rg = ridge(th + t * 0.35, scale, seed) + 0.25 * ridge(th * 1.7 - t, scale * 2.3, seed + 5);
      const local = 0.7 + 0.6 * noise2(Math.cos(th) * 9 + t * 3, Math.sin(th) * 9 + seed);
      let h = peak * prof * rg * local * tall(th > Math.PI ? th - Math.PI * 2 : th);
      // mesas: flat benches broken by cliffs
      if (terrace > 0) {
        const k = h / terrace;
        const f = k - Math.floor(k);
        h = (Math.floor(k) + Math.min(1, Math.max(0, (f - 0.72) / 0.28)) ** 2) * terrace;
      }
      hs.push(h);
      hmax = Math.max(hmax, h);
    }
  }
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const r = r0 + (r1 - r0) * t;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const h = hs[j * (segs + 1) + i];
      pos.push(Math.cos(th) * r, Math.sin(th) * r, h - 600);
      col.push(h / hmax, hash1(i * 7.1 + j * 13.3 + seed), t);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i;
      const b = a + segs + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** low-poly trees scattered over a heightfield ring (instanced: one draw) */
function woods(geo: THREE.BufferGeometry, count: number, seed: number, size: number, lean: boolean): THREE.InstancedMesh {
  // a spruce: three tiers of boughs
  const tiers = (lean ? [[0.6, 2.0, 0.4], [0.36, 2.0, 1.55]] : [[0.62, 1.7, 0.4], [0.46, 1.5, 1.3], [0.28, 1.3, 2.25]]).map(([r, h, z]) => {
    const c = new THREE.ConeGeometry(r, h, lean ? 5 : 7, 1, true);
    c.rotateX(Math.PI / 2);
    c.translate(0, 0, z + h / 2);
    return c;
  });
  const crown = mergeGeometries(tiers)!;
  const n = crown.attributes.position.count;
  const col: number[] = [];
  for (let i = 0; i < n; i++) col.push(0.5, 0.5, 0);
  crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vH; varying float vId;
      void main(){
        vCol = color;
        vId = float(gl_InstanceID);
        mat4 m = modelMatrix * instanceMatrix;
        vN = normalize(mat3(m) * normal);
        vec4 w = m * vec4(position, 1.0);
        vW = w.xyz;
        vH = position.z;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${LIT_COMMON}
      varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vH; varying float vId;
      void main(){
        float hv = fract(sin(vId * 12.9898) * 43758.5453);
        vec3 c = mix(vec3(0.016, 0.04, 0.018), vec3(0.04, 0.075, 0.026), hv) * (0.7 + 0.45 * vH / 2.5);
// snow lying on the boughs, in winter
        c = mix(c, vec3(0.8, 0.84, 0.9), step(uSnowLine, 0.2) * smoothstep(0.25, 0.6, normalize(vN).y) * 0.8);
        gl_FragColor = vec4(air(shade(c, normalize(vN)), vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const inst = new THREE.InstancedMesh(crown, mat, count);
  const p = geo.attributes.position;
  const c = geo.attributes.color;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let k = 0;
  let tries = 0;
  while (k < count && tries < count * 20) {
    tries++;
    const i = Math.floor(hash1(tries * 3.7 + seed) * p.count);
    // on the lower, gentler ground, in clumps
    if (c.getX(i) > 0.8) continue;
    const x = p.getX(i) + (hash1(tries * 1.3) - 0.5) * 2200;
    const y = p.getY(i) + (hash1(tries * 2.9) - 0.5) * 2200;
    if (noise2(x / 9000, y / 9000) < 0.42) continue;
    const s = size * (0.7 + 0.6 * hash1(tries * 5.1));
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), hash1(tries) * 6.28);
    m4.compose(new THREE.Vector3(x, y, p.getZ(i) - 200), q, new THREE.Vector3(s, s, s));
    inst.setMatrixAt(k++, m4);
  }
  inst.count = k;
  inst.frustumCulled = false;
  return inst;
}

/** the range's heights (metres over the valley floor, across it and then away) and its pictures */
let RANGE: { w: number; d: number; h: Float32Array; pic: THREE.Texture; slopes: THREE.Texture | null } | null = null;
export async function loadRange(base: string, lean: boolean): Promise<void> {
  const tl = new THREE.TextureLoader(), low = lean ? '_low' : '';
  const [buf, pic, slopes] = await Promise.all([packed(`${base}range${low}.bin`), tl.loadAsync(`${base}range${low}.webp`), lean ? null : tl.loadAsync(`${base}range_n.webp`)]);
  const v = new DataView(buf), w = v.getUint32(0, true), d = v.getUint32(4, true), n = w * d, b = new Uint8Array(buf, 8);
  const h = new Float32Array(n);
  for (let j = 0; j < d; j++) for (let i = 0, was = 0; i < w; i++) {
    const k = j * w + i;
    was = (was + b[k] + (b[n + k] << 8)) & 65535;
    h[k] = (was / 65535) * 2200;
  }
  pic.colorSpace = THREE.SRGBColorSpace;
  for (const t of [pic, slopes]) if (t) {
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.anisotropy = lean ? 2 : 8;
  }
  RANGE = { w, d, h, pic, slopes };
}

/** a metre here is ten there; and the heights drawn up a little, as a long lens does */
const SMALL = 0.1, TALL = 1.7;
/** how far off its valley edge is (m), and how deep it is */
const FAR = 235, DEEP = 1400;
/** how tall the range stands at each point of the compass (0 east, a quarter turn to orange's end): low where the city is, lower behind blue */
const tallAt = (th: number) => {
  const e = Math.atan2(Math.sin(th - 0.42), Math.cos(th - 0.42)) / 0.5;
  return (1 - 0.86 * Math.exp(-e * e)) * (0.8 + 0.2 * Math.sin(th));
};

/** half the ring: the range as it stands behind orange's end (0), or turned round behind blue's (1) */
function range(half: 0 | 1): THREE.Mesh {
  const { w, d, h, pic, slopes } = RANGE!;
  const pos = new Float32Array(w * d * 3), nor = new Float32Array(w * d * 3), uv = new Float32Array(w * d * 2), idx = new Uint32Array((w - 1) * (d - 1) * 6);
  // (seen from the middle its south end is on the left: angles run the other way)
  const at = (i: number) => (half + 1 - i / (w - 1)) * Math.PI;
  for (let j = 0, k = 0; j < d; j++)
    for (let i = 0; i < w; i++, k++) {
      const th = at(i), r = FAR + (j / (d - 1)) * DEEP, c = Math.cos(th), s = Math.sin(th);
      // (the last of it comes down behind the skyline, so its far edge never shows)
      pos.set([c * r * 100, s * r * 100, (h[k] * SMALL * TALL * tallAt(th) - 9) * 100], k * 3);
      const x0 = h[k - (i ? 1 : 0)], x1 = h[k + (i < w - 1 ? 1 : 0)], y0 = h[k - (j ? w : 0)], y1 = h[k + (j < d - 1 ? w : 0)];
      const gx = ((x1 - x0) / (2 * (31968 / w))) * TALL, gy = ((y1 - y0) / (2 * ((DEEP * 10) / d))) * TALL, l = Math.hypot(gx, gy, 1);
      // (across the range to the right is the way the angle falls: (s, −c); away from the park is (c, s))
      nor.set([(-gx * s - gy * c) / l, (gx * c - gy * s) / l, 1 / l], k * 3);
      uv.set([half ? 2 - i / (w - 1) : i / (w - 1), 1 - j / (d - 1)], k * 2);
    }
  // (behind blue's end it runs back the other way, so the two halves meet where each began)
  if (half) for (let j = 0; j < d; j++) {
    const a = j * w;
    for (let i = 0; i < w >> 1; i++) for (const [arr, n] of [[pos, 3], [nor, 3], [uv, 2]] as const) for (let c = 0; c < n; c++) {
      const p = (a + i) * n + c, q = (a + w - 1 - i) * n + c, t = arr[p];
      arr[p] = arr[q];
      arr[q] = t;
    }
  }
  let o = 0;
  for (let j = 0; j < d - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = j * w + i, b = a + w;
    idx.set([a, a + 1, b, a + 1, b + 1, b], o);
    o += 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (!slopes) {
    // Chromebook mode: the light, the haze and where the snow lies worked out at the corners; a pixel is its picture
    // (already greyed and deepened: see range.py) and one look at the noise
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      defines: { BB_GRADE: '' },
      uniforms: { ...U, tPic: { value: pic }, uNoise: WORLD_U.uNoise, uGr: GRADE_U },
      vertexShader: /* glsl */ `
        uniform vec3 uSunDir, uSunCol, uAmb, uFogCol; uniform float uHaze, uSnowLine;
        varying vec3 vL; varying vec3 vF; varying vec3 vA; varying vec2 vT; varying float vS;
        void main(){
          vT = uv;
          vec3 n = normalize(mat3(modelMatrix) * normal);
          vec4 w = modelMatrix * vec4(position, 1.0);
          vL = uSunCol * max(dot(n, uSunDir), 0.0) + uAmb * (0.55 + 0.45 * n.y);
          float e = w.y / 410.0;
          vS = (e + (n.y - 0.62) * 0.62 - uSnowLine - 0.14) / 0.16;
          vec3 q = w.xyz - cameraPosition;
          float d = length(q);
          vec3 f = clamp((1.0 - exp(-d * uHaze * vec3(0.72, 0.95, 1.35))) * mix(1.25, 0.8, smoothstep(0.0, 0.7, e)), 0.0, 0.97);
          float s = max(dot(q / d, uSunDir), 0.0); s *= s * s;
          vA = (uFogCol + uSunCol * s * s * 0.1) * f;
          vF = 1.0 - f;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tPic, uNoise;
        varying vec3 vL; varying vec3 vF; varying vec3 vA; varying vec2 vT; varying float vS;
        void main(){
          vec2 k = texture2D(uNoise, vT * vec2(23.0, 12.0)).rg;
          float snow = clamp(vS + (k.r * 0.6 + k.g * 0.4 - 0.5) * 2.6, 0.0, 1.0);
          vec3 c = texture2D(tPic, vT).rgb * 0.6;
          // (the rock's own light and dark still shows through the snow, or a white mountain has no shape)
          gl_FragColor = vec4(mix(c, vec3(0.86, 0.89, 0.94) * (0.52 + 1.5 * min(c.g, 0.32)), snow) * vL * vF + vA, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = 7;
    return m;
  }
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: { SLOPES: '' },
    uniforms: { ...U, tPic: { value: pic }, tSlopes: { value: slopes }, uNoise: WORLD_U.uNoise },
    vertexShader: 'varying vec3 vN; varying vec3 vW; varying vec2 vT; void main(){ vT = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      ${LIT_COMMON}
      uniform sampler2D tPic, tSlopes, uNoise;
      varying vec3 vN; varying vec3 vW; varying vec2 vT;
      void main(){
        vec3 n = normalize(vN);
        #ifdef SLOPES
        {
          // the real slopes, finer than the mesh, on the mesh's own directions round the ring
          vec2 q = (texture2D(tSlopes, vT).xy * 2.0 - 1.0);
          vec3 away = normalize(vec3(vW.x, 0.0, vW.z));
          vec3 right = vec3(-away.z, 0.0, away.x) * (vT.x > 1.0 ? -1.0 : 1.0);
          float up = sqrt(max(1.0 - dot(q, q), 0.02));
          n = normalize(mix(n, normalize(right * q.x * ${TALL} + away * q.y * ${TALL} + vec3(0.0, up, 0.0)), 0.85));
        }
        #endif
        vec3 col = texture2D(tPic, vT).rgb * 0.6;
        float g = dot(col, vec3(0.3, 0.5, 0.2));
        // granite greyer and the forest deeper than the photograph's summer noon has them
        float green = smoothstep(0.0, 0.05, col.g - max(col.r, col.b));
        col = mix(mix(vec3(g), col, 0.55), col * vec3(0.55, 0.72, 0.6), green * 0.8);
        // last winter's snow: on the high ledges, not on the walls, broken up along the gullies
        float e = vW.y / 410.0;
        float br = texture2D(uNoise, vT * vec2(11.0, 6.0)).r * 0.55 + texture2D(uNoise, vT * vec2(37.0, 19.0)).g * 0.45;
        float snow = smoothstep(uSnowLine, uSnowLine + 0.16, e + (br - 0.5) * 0.42 + (n.y - 0.62) * 0.62);
        col = mix(col, vec3(0.86, 0.89, 0.94), snow);
        vec3 c = shade(col, n);
        // the air over the distance: blue first in the shade, the sky's own colour at the last
        float d = length(vW - cameraPosition);
        vec3 f = 1.0 - exp(-d * uHaze * vec3(0.72, 0.95, 1.35));
        vec3 v = normalize(vW - cameraPosition);
        // (thicker low down, over the valley)
        f = clamp(f * mix(1.25, 0.8, smoothstep(0.0, 0.7, e)), 0.0, 0.97);
        gl_FragColor = vec4(mix(c, uFogCol + uSunCol * pow(max(dot(v, uSunDir), 0.0), 6.0) * 0.1, f), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 7;
  return m;
}

export function buildSurround(map: MapLook, lean = false): SurroundView | null {
  if (map.id !== 'park') return null;
  const group = new THREE.Group();
  // near: a rim of wooded hills, hiding where the meadow ends; far: the snow range
  const near = rangeRing(26000, 60000, 3600, 1.7, 3, lean ? 160 : 360, lean ? 6 : 12);
  group.add(new THREE.Mesh(near, hillMaterial()));
  group.add(woods(near, lean ? 420 : 3000, 4, lean ? 900 : 640, lean));
  // (no pictures of it, no range: the hills are enough)
  if (RANGE) group.add(range(0), range(1));
  return {
    group,
    setLook(t, k) {
      // three's frame → the sim frame these shaders light in (world = three: the root's transform is
      // applied to positions and normals, so the light stays in three's frame)
      // (a sun straight overhead lights every slope the same: the range keeps a mid-morning one)
      if (k[1] > 0.75 && t.day > 0.25) U.uSunDir.value.set(0.72, 0.5, 0.48).normalize();
      else U.uSunDir.value.set(k[0], k[1], k[2]).normalize();
      const sun = t.day > 0.25 ? t.keyI * 0.62 : 0.1;
      // (night: the moon, cold and dim)
      U.uSunCol.value.setRGB(...(t.day > 0.25 ? t.keyCol : ([0.5, 0.6, 0.9] as [number, number, number]))).multiplyScalar(sun);
      U.uAmb.value.setRGB(...t.hemiSky).multiplyScalar(t.hemiI * (t.day > 0.25 ? 0.85 : 0.12));
      U.uFogCol.value.setRGB(...t.fog);
      U.uHaze.value = (t.day > 0.25 ? 0.00042 + (1 - t.day) * 0.0004 : 0.0009) * (({ fog: 22, blizzard: 20, storm: 8, rain: 5, snow: 3, cloudy: 1.6 } as Record<string, number>)[t.wx ?? ''] ?? 1);
      // (the weather's own say: the arena it was first built in may have been under snow, and stayed white)
      U.uSnowLine.value = t.wx === 'snow' || t.wx === 'blizzard' ? 0.1 : 0.5;
    },
  };
}
