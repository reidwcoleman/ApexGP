import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapLook, TimeLook } from './looks.ts';

/**
 * What stands beyond the park: wooded hills close to, a snow range far off (lower to the east, where the
 * city stands). Neo Tokyo has none: its towers go on till the haze takes them. Authored in the simulation frame (cm, z up) like the rest of the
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

/** a range: forest low down, rock on the steep faces, snow above the snow line */
function terrainMaterial(kind: 'peaks' | 'hills' | 'mesa'): THREE.ShaderMaterial {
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
        vec3 rock = mix(vec3(0.075, 0.07, 0.068), vec3(0.15, 0.14, 0.13), vCol.y);
        vec3 col;
        ${
          kind === 'peaks'
            ? `// crags: the surface's own roughness, finer than the mesh, tilting the light
        float az = atan(vW.z, vW.x);
        vec2 q = vec2(az * 1900.0, vW.y);
        // (ridges and gullies running down the faces, sharp along their crests)
        #define RG(p) (1.0 - abs(2.0 * tn(p) - 1.0))
        vec2 q1 = q * vec2(0.011, 0.0038), q2 = q * vec2(0.034, 0.013) + 7.0;
        float g1 = RG(q1), g2 = RG(q2), g3 = tn(q * 0.075 + 3.0);
        float hx = RG(q1 + vec2(0.07, 0.0)) * 0.55 + RG(q2 + vec2(0.21, 0.0)) * 0.3 - g1 * 0.55 - g2 * 0.3;
        float hy = RG(q2 + vec2(0.0, 0.12)) * 0.4 - g2 * 0.4;
        vec3 across = normalize(vec3(-vW.z, 0.0, vW.x));
        n = normalize(n - across * hx * 2.6 - vec3(0.0, 1.0, 0.0) * hy * 1.6);
        float rough_ = g1 * 0.5 + g2 * 0.3 + g3 * 0.2;
        vec3 rk = mix(vec3(0.045, 0.06, 0.095), vec3(0.15, 0.16, 0.19), rough_);
        col = mix(vec3(0.022, 0.07, 0.045) * (0.8 + 0.5 * g3), rk, smoothstep(0.15, 0.19, rel + (rough_ - 0.5) * 0.12));
        // snow above the line, thick on the ledges, thin on the faces, running down the gullies
        float hold = smoothstep(0.92, 0.45, 1.0 - n.y);
        float snow = smoothstep(uSnowLine - 0.008, uSnowLine + 0.012, rel - (rough_ - 0.5) * 0.3 + (hold - 0.5) * 0.12);
        col = mix(col, vec3(0.95, 0.96, 1.0), snow);`
            : kind === 'mesa'
              ? `// sandstone in strata: red and cream bands on the cliffs, scrub and sand on the flat tops
        float strata = 0.5 + 0.5 * sin(vH * 0.0021 + sin(vH * 0.0007) * 2.0 + vCol.y * 0.6);
        vec3 red = mix(vec3(0.3, 0.085, 0.03), vec3(0.42, 0.14, 0.05), vCol.y);
        vec3 cream = vec3(0.55, 0.36, 0.2);
        col = mix(red, cream, smoothstep(0.55, 0.9, strata) * 0.8);
        col *= 0.8 + 0.25 * smoothstep(0.3, 0.8, strata);
        vec3 top = mix(vec3(0.5, 0.33, 0.17), vec3(0.32, 0.3, 0.13), vCol.y * 0.6);
        col = mix(col, top, smoothstep(0.35, 0.12, slope));`
              : `col = mix(meadow, forest, smoothstep(0.35, 0.6, vCol.y + slope * 0.8));
        col = mix(col, meadow * 1.15, smoothstep(0.75, 0.9, rel) * 0.5);`
        }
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
function woods(geo: THREE.BufferGeometry, count: number, seed: number, size: number, winter = false, detail = 1): THREE.InstancedMesh {
  // a crown: a squashed icosahedron on a short trunk (winter: a pine, three tiers of boughs)
  let crown: THREE.BufferGeometry;
  if (winter) {
    const tiers = [
      [0.95, 1.3, 0.55],
      [0.72, 1.1, 1.25],
      [0.48, 0.95, 1.9],
    ].map(([r, h, z]) => {
      const c = new THREE.ConeGeometry(r, h, 7, 1);
      c.rotateX(Math.PI / 2);
      c.translate(0, 0, z + h / 2);
      return c.toNonIndexed();
    });
    crown = mergeGeometries(tiers)!;
    crown.computeVertexNormals();
  } else {
    crown = new THREE.IcosahedronGeometry(1, detail);
    crown.scale(0.7, 0.7, 1.15);
    crown.translate(0, 0, 1.3);
  }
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
        vec3 c = mix(vec3(0.03, 0.07, 0.022), vec3(0.075, 0.13, 0.035), hv) * (0.7 + 0.45 * vH / 2.5);
        ${winter ? '// snow lying on the boughs (on whatever faces up)\n        c = mix(c * vec3(0.7, 0.85, 0.85), vec3(0.85, 0.89, 0.95), smoothstep(0.25, 0.6, normalize(vN).y) * (0.75 + 0.25 * hv));' : ''}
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

export function buildSurround(map: MapLook, lean = false): SurroundView | null {
  if (map.id !== 'park') return null;
  const group = new THREE.Group();
  // near: a rim of wooded hills, hiding where the meadow ends; far: the snow range
  const near = rangeRing(26000, 60000, 3600, 1.7, 3, lean ? 160 : 360, lean ? 6 : 12);
  group.add(new THREE.Mesh(near, terrainMaterial('hills')));
  group.add(woods(near, lean ? 420 : 2600, 4, lean ? 900 : 620, false, lean ? 0 : 1));
  const far = rangeRing(170000, 400000, 150000, 1.6, 7, lean ? 300 : 900, lean ? 12 : 34, 0, (th) => 1 - 0.82 * Math.exp(-(((th - 0.5) / 0.55) ** 2)));
  group.add(new THREE.Mesh(far, terrainMaterial('peaks')));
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
      U.uHaze.value = (t.day > 0.25 ? 0.00009 + (1 - t.day) * 0.0002 : 0.00022) * (({ fog: 22, blizzard: 20, storm: 8, rain: 5, snow: 3, cloudy: 1.6 } as Record<string, number>)[t.wx ?? ''] ?? 1);
      U.uSnowLine.value = map.snow ? 0.02 : 0.33;
    },
  };
}
