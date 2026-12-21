import * as THREE from 'three';
import { mat, U } from './lit';
import { World, HALF, GRID, CELL, VERGE, ROAD_W, smooth, fbm, vnoise, type Road } from './world';

/** ground material: forest floor, moss and grass, rock, gravel; blended by slope, wood and the road's edge; wet */
const GROUND_FS = /* glsl */ `
in vec3 vP, vN; in vec2 vG; uniform sampler2DArray uGroundC, uGroundN;
vec4 tap(sampler2DArray t, vec2 uv, float l) { return texture(t, vec3(uv, l)); }
void layer(vec2 xz, float l, float k, out vec3 c, out vec3 n) { vec2 u = xz * k; vec4 a = tap(uGroundC, u, l), b = tap(uGroundC, vec2(-u.y, u.x) * .37 + 3.3, l); float m = smoothstep(.35, .65, vn(xz * .23 + l * 7.)); c = mix(a.rgb, b.rgb, m); vec3 p = tap(uGroundN, u, l).xyz, q = tap(uGroundN, vec2(-u.y, u.x) * .37 + 3.3, l).xyz; q.xy = vec2(q.y, 1. - q.x); n = mix(p, q, m); }
void main() {
  vec3 N = normalize(vN); float d = vG.x, wood = cover(vP.xz), dc = distance(vP, cameraPosition), far = smoothstep(60., 260., dc); vec3 c, n, c1, n1;
  layer(vP.xz, 0., .42, c, n); layer(vP.xz, 1., .5, c1, n1); float pat = vn(vP.xz * .31) * .6 + vn(vP.xz * 1.3) * .4;
  float moss = sat(smoothstep(.62, .30, wood) + smoothstep(12.5, 8.5, d) * .95 + smoothstep(.50, .78, pat) * .75); moss = smoothstep(.0, 1., moss + (n1.z - n.z) * .5); c = mix(c, c1, moss); n = mix(n, n1, moss);
  float steep = smoothstep(.80, .62, N.y + (pat - .5) * .16); if (steep > .01) { vec3 w = pow(abs(N), vec3(3.)); w /= w.x + w.z + .001; vec3 rc = tap(uGroundC, vP.zy * .2, 2.).rgb * w.x + tap(uGroundC, vP.xy * .2, 2.).rgb * w.z; c = mix(c, rc, steep); n = mix(n, tap(uGroundN, vP.zy * .2, 2.).xyz, steep * .6); }
  float grav = smoothstep(8.1, 6.5, d + (pat - .5) * 2.6); if (grav > .01) { vec3 gc, gn; layer(vP.xz, 3., 1.15, gc, gn); grav = smoothstep(.2, .8, grav + (gn.z - n.z) * .6); c = mix(c, gc * vec3(.62, .58, .52), grav); n = mix(n, gn, grav); }
  vec2 b = (n.xy * 2. - 1.) * mix(1.25, .3, far); N = normalize(N + vec3(b.x, 0., -b.y));
  // from afar the ground under the wood is its canopy
  float can = smoothstep(420., 640., dc) * wood; c = mix(c, vec3(.032, .058, .022) * (.55 + .9 * vn(vP.xz * .16)), can); float hi = smoothstep(330., 420., vP.y + 40. * vn(vP.xz * .02)); c = mix(c, vec3(.23, .215, .195) * (.7 + .6 * vn(vP.xz * .05 + vP.y * .06)), hi * far);
  float pud = uWet * smoothstep(.42, .30, n.z) * (1. - steep) * .5; c *= mix(1., .56, uWet * (1. - can)); float vis = skyVis(vP, 0.); float ao = .55 + .45 * n.z;
  float sh = uSunC.r > .001 ? (uShOn > .5 && dc < 90. ? sunShadow(vP, N) : dapple(vP, 0.)) : 0.; vec3 V = normalize(cameraPosition - vP); vec3 L = ambient(N, vis) * ao + uSunC * sh * sat(dot(N, uSunD)) + lamps(vP, N, .2);
  float f = pow(1. - sat(dot(N, V)), 5.); vec3 o = c * L + mix(uSkyH, uSkyZ, .5) * vis * (.02 + .5 * f) * (.10 + pud) * uWet + uSunC * sh * ggx(N, normalize(V + uSunD), .42) * .03 * uWet;
  oC = vec4(safe(fogged(o, vP)), 1.);
}`;
const GROUND_VS = /* glsl */ `in vec2 aG; in vec3 aN; out vec3 vP, vN; out vec2 vG; void main() { vP = position; vN = aN; vG = aG; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;

export class Terrain {
  group = new THREE.Group(); mat: THREE.ShaderMaterial; private tiles = new Map<number, { lod: number; m: THREE.Mesh }>(); far = 1500;
  constructor(private w: World, tex: { groundC: THREE.Texture; groundN: THREE.Texture }) {
    this.mat = mat({ name: 'ground', vs: GROUND_VS, fs: GROUND_FS, u: { uGroundC: { value: tex.groundC }, uGroundN: { value: tex.groundN } } }); this.cover(); this.horizon();
  }
  private cover() {
    // the wood's shade, softened; the road's strip open enough for a ribbon of sky
    const N = GRID - 1, a = new Float32Array(N * N); for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const k = v * GRID + u; a[v * N + u] = this.w.F[k] * (0.60 + 0.40 * smooth(5, 15, this.w.D[k])); }
    const blur = (src: Float32Array, dx: number, dz: number) => { const o = new Float32Array(N * N); for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { let s = 0; for (let q = -2; q <= 2; q++) s += src[Math.max(0, Math.min(N - 1, v + q * dz)) * N + Math.max(0, Math.min(N - 1, u + q * dx))]; o[v * N + u] = s / 5; } return o; };
    const b = blur(blur(a, 1, 0), 0, 1), d = new Uint8Array(N * N); for (let i = 0; i < d.length; i++) d[i] = b[i] * 255; const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.unpackAlignment = 1; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uCover.value = t;
  }
  private geo(X: number[], Z: number[], hf: (x: number, z: number) => number, skirt: number) {
    const nx = X.length, nz = Z.length, V = (nx + 2) * (nz + 2), P = new Float32Array(V * 3), Nn = new Float32Array(V * 3), G = new Float32Array(V * 2), I: number[] = [];
    for (let j = 0; j < nz + 2; j++) for (let i = 0; i < nx + 2; i++) { const ii = Math.max(0, Math.min(nx - 1, i - 1)), jj = Math.max(0, Math.min(nz - 1, j - 1)), x = X[ii], z = Z[jj], k = j * (nx + 2) + i, edge = i === 0 || j === 0 || i === nx + 1 || j === nz + 1; P.set([x, hf(x, z) - (edge ? skirt : 0), z], k * 3); const e = Math.max(2, (X[1] - X[0]) * .7), a = this.w.nature(x + e, z) - this.w.nature(x - e, z), b = this.w.nature(x, z + e) - this.w.nature(x, z - e), l = Math.hypot(a, 2 * e, b); Nn.set([-a / l, 2 * e / l, -b / l], k * 3); G.set([this.w.dist(x, z), 0], k * 2); }
    for (let j = 0; j < nz + 1; j++) for (let i = 0; i < nx + 1; i++) { const k = j * (nx + 2) + i, q = k + nx + 2; I.push(k, q, k + 1, k + 1, q, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('aG', new THREE.BufferAttribute(G, 2)); g.setIndex(V > 65535 ? I : new THREE.BufferAttribute(new Uint16Array(I), 1)); g.computeBoundingSphere(); return g;
  }
  private tile(i: number, j: number, lod: number) {
    const S = 128, st = [4, 8, 16, 32][lod], n = S / st + 1, X = Array.from({ length: n }, (_, k) => i * S - HALF + k * st), Z = Array.from({ length: n }, (_, k) => j * S - HALF + k * st); const w = this.w;
    // under the road the ground steps out of the way; the verge ribbon covers the gap
    const hf = (x: number, z: number) => w.nature(x, z) - (lod < 2 ? 1.5 * smooth(VERGE - 0.5, VERGE - 4.5, w.dist(x, z)) : 3.5 * smooth(VERGE + st, VERGE, w.dist(x, z))); const m = new THREE.Mesh(this.geo(X, Z, hf, st), this.mat); m.matrixAutoUpdate = false; m.receiveShadow = false; return m;
  }
  private horizon() {
    // the ranges beyond the map: pale rock walls over dark woods
    const A = 900, R = [2030, 2090, 2160, 2250, 2350, 2460, 2580, 2700, 2830, 2960, 3100, 3240, 3380, 3530, 3680, 3840, 4000, 4180, 4380, 4600, 4900, 5300], P: number[] = [], Nn: number[] = [], G: number[] = [], I: number[] = []; const h = (x: number, z: number) => { const r = Math.pow(x ** 8 + z ** 8, 1 / 8), e = this.w.nature(Math.max(-HALF, Math.min(HALF, x)), Math.max(-HALF, Math.min(HALF, z))), k = smooth(2040, 3900, r); const rid = 1 - Math.abs(fbm(x / 1500 + 5, z / 1500, 5)) * 1.7; return e * (1 - k) + (300 + 860 * Math.max(0, rid) ** 2 + 150 * (1 - 2 * Math.abs(fbm(x / 420, z / 420, 4))) + 50 * fbm(x / 110, z / 110, 3)) * k; };
    for (let j = 0; j < R.length; j++) for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = R[j] / Math.pow(Math.abs(c) ** 8 + Math.abs(s) ** 8, 1 / 8), x = c * q, z = s * q, e = 40; P.push(x, h(x, z) - (j ? 0 : 6), z); const dx = h(x + e, z) - h(x - e, z), dz = h(x, z + e) - h(x, z - e), l = Math.hypot(dx, 2 * e, dz); Nn.push(-dx / l, 2 * e / l, -dz / l); G.push(300, 0); if (j < R.length - 1 && i < A) { const k = j * (A + 1) + i; I.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(G, 2)); g.setIndex(I); const m = new THREE.Mesh(g, this.mat.clone()); (m.material as THREE.ShaderMaterial).uniforms = this.mat.uniforms; (m.material as THREE.ShaderMaterial).side = THREE.DoubleSide; m.frustumCulled = false; this.group.add(m);
  }
  update(px: number, pz: number, prime = false) {
    let budget = prime ? 1e9 : 2; for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) {
      const dx = Math.max(0, Math.abs((i + .5) * 128 - HALF - px) - 64), dz = Math.max(0, Math.abs((j + .5) * 128 - HALF - pz) - 64), d = Math.hypot(dx, dz), lod = d < 130 ? 0 : d < 330 ? 1 : d < 800 ? 2 : 3, k = i * 32 + j, t = this.tiles.get(k); if (t && (t.lod === lod || Math.abs(t.lod - lod) === 1 && d > 30 && budget <= 0)) continue; if (budget <= 0) { if (t || lod > 1) continue; } budget--;
      const m = this.tile(i, j, lod); this.group.add(m); if (t) { this.group.remove(t.m); t.m.geometry.dispose(); } this.tiles.set(k, { lod, m }); }
  }
}

/** the verges: a strip each side from the asphalt's edge out to where the hillside takes over */
export function verges(w: World, m: THREE.Material) {
  const g = new THREE.Group(), DS = [ROAD_W - 0.12, ROAD_W + 0.5, ROAD_W + 1.5, 8.6, 10.4, VERGE - 0.4, VERGE + 2.2];
  for (const r of w.roads) for (let a = 0; a < r.n - (r.closed ? 0 : 1); a += 60) for (const sg of [-1, 1]) {
    const m0 = Math.min(60, (r.closed ? r.n : r.n - 1) - a) + 1, P: number[] = [], Nn: number[] = [], G: number[] = [], I: number[] = [], nd = DS.length;
    for (let k = 0; k < m0; k++) { const i = (a + k) % r.n; for (let q = 0; q < nd; q++) { const d = DS[q] * sg, x = r.x[i] - r.tz[i] * d, z = r.z[i] + r.tx[i] * d; const o = w.near(x, z, VERGE + 4), last = q === nd - 1; let y = last ? w.nature(x, z) - 1.2 : w.height(x, z, o); if (q === 0) y = r.y[i] + w.section(d, r.bank[i]) - 0.03; if (o && Math.abs(o.d) < ROAD_W && q > 0) y = o.y - 0.12 - (q > 1 ? .3 : 0); P.push(x, y, z); G.push(o ? Math.abs(o.d) : w.dist(x, z), 0); const e = .8, hx = w.height(x + e, z) - w.height(x - e, z), hz = w.height(x, z + e) - w.height(x, z - e), l = Math.hypot(hx, 2 * e, hz); Nn.push(-hx / l, 2 * e / l, -hz / l); if (k < m0 - 1 && q < nd - 1) { const v = k * nd + q; sg > 0 ? I.push(v, v + 1, v + nd, v + 1, v + nd + 1, v + nd) : I.push(v, v + nd, v + 1, v + 1, v + nd, v + nd + 1); } } }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('aN', new THREE.Float32BufferAttribute(Nn, 3)); ge.setAttribute('aG', new THREE.Float32BufferAttribute(G, 2)); ge.setIndex(I); ge.computeBoundingSphere(); const me = new THREE.Mesh(ge, m); me.matrixAutoUpdate = false; g.add(me);
  }
  return g;
}
export { vnoise, type Road };
