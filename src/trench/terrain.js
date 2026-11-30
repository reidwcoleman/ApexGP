// One height function per level: a winding canyon floor cut into terraced sandstone.
// Everything (mesh, physics, AI, bolts) samples it.
import * as THREE from 'three';

// ---- value/gradient noise ------------------------------------------------
const P = new Uint8Array(512);
{
  let s = 1337;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) { const g = h & 7; const u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v); }
export function noise2(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
  x -= Math.floor(x); y -= Math.floor(y);
  const u = fade(x), v = fade(y);
  const a = P[X] + Y, b = P[X + 1] + Y;
  const l1 = grad(P[a], x, y) + u * (grad(P[b], x - 1, y) - grad(P[a], x, y));
  const l2 = grad(P[a + 1], x, y - 1) + u * (grad(P[b + 1], x - 1, y - 1) - grad(P[a + 1], x, y - 1));
  return (l1 + v * (l2 - l1)) * 0.25;
}
export function fbm(x, y, o = 4) {
  let s = 0, a = 1, f = 1, n = 0;
  for (let i = 0; i < o; i++) { s += a * noise2(x * f, y * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }

// ---- level terrain --------------------------------------------------------
export class Terrain {
  constructor(def) {
    this.def = def;
    this.path = def.path.map(([x, z]) => new THREE.Vector2(x, z));
    this.wallH = def.wallH ?? 34;
    this.width = def.width ?? 13;
    this.basins = def.basins ?? [];
    this.pads = def.pads ?? []; // flat spots {x,z,r,h?}
  }
  pathDist(x, z) {
    let best = 1e9, bt = 0;
    const p = this.path;
    for (let i = 0; i < p.length - 1; i++) {
      const ax = p[i].x, az = p[i].y, bx = p[i + 1].x, bz = p[i + 1].y;
      const dx = bx - ax, dz = bz - az;
      const L = dx * dx + dz * dz;
      let t = ((x - ax) * dx + (z - az) * dz) / L;
      t = Math.max(0, Math.min(1, t));
      const ex = ax + dx * t - x, ez = az + dz * t - z;
      const d = ex * ex + ez * ez;
      if (d < best) { best = d; bt = i + t; }
    }
    return [Math.sqrt(best), bt];
  }
  // signed distance from the open floor (negative = on the floor)
  open(x, z) {
    const [dp] = this.pathDist(x, z);
    let d = dp - (this.width + 5 * fbm(x * 0.017 + 3, z * 0.017, 3) * 2);
    for (const b of this.basins) d = smin(d, Math.hypot(x - b.x, z - b.z) - b.r - 6 * fbm(x * 0.03, z * 0.03 + 7, 2), 16);
    return d;
  }
  height(x, z) {
    const d = this.open(x, z);
    const dune = 1.1 * fbm(x * 0.025, z * 0.025, 3) + 0.35 * Math.sin(x * 0.11 + z * 0.05 + fbm(x * 0.05, z * 0.05) * 3);
    let floor = dune + (this.def.tilt ? this.def.tilt(x, z) : 0);
    if (d <= 0) return this._pads(x, z, floor);
    // terraced sandstone walls
    const k = Math.min(1, d / 10);
    let rise = this.wallH * (1 - Math.exp(-d / 13));
    const step = 5.5 + 1.5 * noise2(x * 0.01, z * 0.01);
    const t = rise / step;
    const ft = Math.floor(t);
    rise = step * (ft + smooth(0.72, 1.0, t - ft));
    // gullies + broken ledges
    rise += 3.2 * fbm(x * 0.07, z * 0.07, 5) * k + 2.5 * Math.abs(noise2(x * 0.045 + z * 0.01, z * 0.045)) * k;
    // craggy breakup: ridged noise at boulder scale
    rise += 2.4 * (1 - Math.abs(noise2(x * 0.16, z * 0.16))) * k * smooth(4, 14, d) + 1.2 * noise2(x * 0.35, z * 0.35) * k;
    // far mesas and buttes
    if (d > 70) rise += 26 * smooth(70, 160, d) * Math.max(0, fbm(x * 0.004 + 9, z * 0.004, 3) * 2 + 0.2);
    return this._pads(x, z, floor + rise * smooth(0, 3, d) + floor * 0);
  }
  _pads(x, z, h) {
    for (const p of this.pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r + 8) h = THREE.MathUtils.lerp(p.h ?? 0, h, smooth(p.r, p.r + 8, d));
    }
    return h;
  }
  normal(x, z, out = new THREE.Vector3()) {
    const e = 0.6;
    const hx = this.height(x + e, z) - this.height(x - e, z);
    const hz = this.height(x, z + e) - this.height(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }
  // march a segment against the heightfield; returns t in [0,1] or -1
  segHit(a, b) {
    const L = a.distanceTo(b);
    const n = Math.max(2, Math.ceil(L / 0.8));
    let prevT = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      if (y < this.height(x, z)) {
        // refine
        let lo = prevT, hi = t;
        for (let k = 0; k < 6; k++) {
          const m = (lo + hi) / 2;
          const mx = a.x + (b.x - a.x) * m, my = a.y + (b.y - a.y) * m, mz = a.z + (b.z - a.z) * m;
          if (my < this.height(mx, mz)) hi = m; else lo = m;
        }
        return hi;
      }
      prevT = t;
    }
    return -1;
  }
}

// ---- mesh + material --------------------------------------------------------
export function buildTerrainMesh(T, tex, opts = {}) {
  const b = T.def.bounds;
  const group = new THREE.Group();
  const near = gridMesh(T, b.x0, b.z0, b.x1, b.z1, opts.res ?? 2.0, 0);
  const mat = terrainMaterial(tex, T.def.palette);
  const m = new THREE.Mesh(near, mat);
  m.receiveShadow = true;
  m.castShadow = true;
  group.add(m);
  // far ring: big, coarse, slightly sunk so it never pokes through
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  const far = gridMesh(T, cx - 2200, cz - 2200, cx + 2200, cz + 2200, 36, -2.5, b);
  const fm = new THREE.Mesh(far, mat);
  fm.receiveShadow = true;
  group.add(fm);
  return group;
}

function gridMesh(T, x0, z0, x1, z1, res, dy, hole) {
  const nx = Math.ceil((x1 - x0) / res), nz = Math.ceil((z1 - z0) / res);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  let k = 0;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + (i / nx) * (x1 - x0), z = z0 + (j / nz) * (z1 - z0);
    pos[k++] = x; pos[k++] = T.height(x, z) + dy; pos[k++] = z;
  }
  const idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (hole) {
      const xa = x0 + (i / nx) * (x1 - x0), za = z0 + (j / nz) * (z1 - z0);
      const xb = x0 + ((i + 1) / nx) * (x1 - x0), zb = z0 + ((j + 1) / nz) * (z1 - z0);
      if (xa > hole.x0 + 4 && xb < hole.x1 - 4 && za > hole.z0 + 4 && zb < hole.z1 - 4) continue;
    }
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // cliffs are long sliver triangles whose vertex normals flicker; blur the normals over the grid
  // (the triplanar normal map puts the fine detail back)
  const nrm = g.attributes.normal.array, W = nx + 1;
  for (let pass = 0; pass < 2; pass++) {
    const src = nrm.slice();
    for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) {
      let x = 0, y = 0, z = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const k = ((j + dj) * W + i + di) * 3, w = di === 0 && dj === 0 ? 2 : 1;
        x += src[k] * w; y += src[k + 1] * w; z += src[k + 2] * w;
      }
      const L = Math.hypot(x, y, z) || 1, k = (j * W + i) * 3;
      nrm[k] = x / L; nrm[k + 1] = y / L; nrm[k + 2] = z / L;
    }
  }
  return g;
}

export function terrainMaterial(tex, palette = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  const U = {
    sandMap: { value: tex.sand }, sandNor: { value: tex.sandNor }, rockMap: { value: tex.rock }, rockNor: { value: tex.rockNor },
    sandTint: { value: new THREE.Color(palette.sand ?? 0xd7a06a) },
    rockA: { value: new THREE.Color(palette.rockA ?? 0xb0643a) },
    rockB: { value: new THREE.Color(palette.rockB ?? 0xe0b083) },
    rockC: { value: new THREE.Color(palette.rockC ?? 0x7a3f24) },
    uStrata: { value: palette.strata ?? 1 },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wp4 = vec4(transformed,1.0); vec3 wn3 = objectNormal;\n#ifdef USE_INSTANCING\n wp4 = instanceMatrix * wp4; wn3 = mat3(instanceMatrix) * wn3;\n#endif\n vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn3);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
uniform sampler2D sandMap, sandNor, rockMap, rockNor;
uniform vec3 sandTint, rockA, rockB, rockC; uniform float uStrata;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
vec3 triRock(vec3 p, vec3 n){
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x+w.y+w.z);
  vec3 a = texture2D(rockMap, p.zy*0.11).rgb, b = texture2D(rockMap, p.xz*0.11).rgb, c = texture2D(rockMap, p.xy*0.11).rgb;
  return a*w.x + b*w.y + c*w.z;
}
float h31(vec3 p){ p = fract(p*0.1031); p += dot(p, p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }
float rockH(vec3 p){
  float n = vn3(p * 0.35) * 0.9 + vn3(p * 1.1) * 0.35 + vn3(p * 3.3) * 0.1;
  float strata = abs(fract(p.y * 0.55 + vn3(p * 0.08) * 1.5) - 0.5) * 0.7;
  return n + strata * uStrata;
}
float gSlope; float gSand;`)
      .replace('#include <map_fragment>', `
  vec3 N = normalize(vWN);
  float big = vn(vWP.xz*0.02)*0.6 + vn(vWP.xz*0.11)*0.4;
  float sandAmt = smoothstep(0.78, 0.92, N.y + (big-0.5)*0.18);
  vec3 sandC = texture2D(sandMap, vWP.xz*0.16).rgb;
  sandC = mix(sandC, texture2D(sandMap, vWP.xz*0.023).rgb, 0.5);
  float sl = dot(sandC, vec3(0.333));
  sandC = sandTint * (0.55 + 0.9*sl) * (0.9 + 0.2*big);
  vec3 r = triRock(vWP, N);
  float rl = dot(r, vec3(0.333));
  float band = sin(vWP.y*1.3 + vn(vWP.xz*0.05)*5.0)*0.5+0.5;
  float band2 = sin(vWP.y*0.37 + 1.7)*0.5+0.5;
  vec3 strata = mix(mix(rockA, rockB, band*0.55+0.2), rockC, smoothstep(0.7,1.0,band2)*0.45);
  strata *= 0.8 + 0.4*vn(vWP.xz*0.07 + vWP.y*0.05);
  vec3 rockCol = strata * (0.2 + 1.6*rl);
  vec3 col = mix(rockCol, sandC, sandAmt);
  // sand drifts collect at the foot of walls
  diffuseColor.rgb *= col;
  gSlope = 1.0 - sandAmt; gSand = sandAmt;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.82, 0.97, gSand);`)
      .replace('#include <normal_fragment_maps>', `
  {
    // triplanar rock normals (no stretching on cliff faces), planar sand ripples on the floor
    vec3 Nw = normalize(vWN);
    // procedural rock relief: 3D noise + horizontal strata, bumped via finite differences
    vec3 e = vec3(0.12, 0.0, 0.0);
    vec3 gr = vec3(rockH(vWP + e.xyy) - rockH(vWP - e.xyy), rockH(vWP + e.yxy) - rockH(vWP - e.yxy), rockH(vWP + e.yyx) - rockH(vWP - e.yyx)) / 0.24;
    vec3 rockW = normalize(Nw - (gr - Nw * dot(gr, Nw)) * 0.55);
    vec3 ts = texture2D(sandNor, vWP.xz * 0.16).xyz * 2.0 - 1.0;
    vec3 sandW = normalize(Nw + vec3(ts.x, 0.0, ts.y) * 0.9);
    vec3 nW = normalize(mix(rockW, sandW, gSand));
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  }`);
  };
  mat.customProgramCacheKey = () => 'terrain3';
  return mat;
}
