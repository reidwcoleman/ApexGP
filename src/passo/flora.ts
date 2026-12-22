import * as THREE from 'three';
import { outlines, known, placed, type Shape } from './hits';
import { U, mat, shared, get, unzip } from './lit';
import { World, hash, HALF, smooth, ROAD_W, VERGE, vnoise, LAKE } from './world';
import type { Pick } from './places';
import { LEAN } from './lean';
import { FLORA_LVS, FLORA_LFS, IMP_LVS, IMP_LFS } from './leanfs';

/** the wood: every tree a Blender tree; three levels of detail, then cards photographed from the trees themselves at load */
interface Lod { off: number; v: number; i: number }
export interface Proto { hit?: Shape[]; id: string; kind: 'tree' | 'bush' | 'low' | 'rock'; h: number; r: number; lods: Lod[]; geo: THREE.BufferGeometry[] }
export const FADE = LEAN ? { a: 0, b: 21, c: 58 } : { a: 26, b: 62, c: 118 };
const CH = 64, IMP = 128;

export const FLORA_VS = /* glsl */ `
in vec4 aNor, aX; in vec2 aUv; in vec4 iA, iB;
out vec3 vP, vN; out vec2 vUv; out vec4 vX; out float vUp; out vec3 vTint; out float vFade; out vec3 vL;
uniform float uWind; uniform vec3 uTA, uTB;
#ifdef SHADOW
uniform mat4 uShVP;
#endif
void main() {
  float c = cos(iB.x), s = sin(iB.x); vec3 p = position * iA.w; p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); vec3 n = vec3(aNor.x * c + aNor.z * s, aNor.y, -aNor.x * s + aNor.z * c);
  vL = position; float ph = aX.z * 6.283 + iB.x * 3., sw = aX.y; vec2 w = vec2(sin(uTime * 1.1 + ph + iA.x * .05), cos(uTime * .9 + ph * 1.3 + iA.z * .05)) * uWind; p.xz += w * sw * .16 * iA.w; p.y += sin(uTime * 2.6 + ph * 2.) * sw * .05 * uWind;
  if (aX.x < .002) p += n * sin(uTime * 5.5 + ph * 5. + position.x * 3.) * .018 * uWind;
  vUp = p.y; vP = p + iA.xyz; vN = n; vUv = aUv * 32.; vX = vec4(aX.x * 255., aNor.w, aX.w, iB.y);
  float d = distance(vP.xz * 0. + iA.xz, cameraPosition.xz); vFade = iB.z > 0. ? sat((d - iB.z) / 6. + .5) : 1.; vFade *= iB.w > 0. ? 1. + sat((d - iB.w) / 6. + .5) : 1.; // <1 coming in, >1 going out
  float r = fract(iB.y * 7.31); vTint = mix(vec3(.80, .86, .82), vec3(1.16, 1.08, .92), iB.y) * (.84 + .34 * r) * mix(uTA, uTB, fract(iB.y * 5.17 + .3 * aX.w));
  #ifdef SHADOW
  gl_Position = uShVP * vec4(vP, 1.);
  #else
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  #endif
}`;
const FLORA_FS = /* glsl */ `
in vec3 vP, vN; in vec2 vUv; in vec4 vX; in float vUp; in vec3 vTint; in float vFade; in vec3 vL;
uniform sampler2D uLeaf, uLeafN; uniform sampler2DArray uBarkC, uBarkN, uGroundC; uniform float uMoss, uCactus;
#ifdef BAKE
layout(location = 1) out vec4 oN;
#endif
void main() {
  #ifndef BAKE
  float dn = ign(gl_FragCoord.xy); if (vFade <= 1. ? dn > vFade : dn < vFade - 1.) discard;
  #endif
  int k = int(vX.x + .5); vec3 alb, N = normalize(vN); float ao = vX.y, tr = 0., gl = 0.; vec3 V = normalize(cameraPosition - vP);
  if (k == 0) {
    vec4 t = texture(uLeaf, vUv); vec2 g = vUv * 2048.; float lod = max(0., .5 * log2(max(dot(dFdx(g), dFdx(g)), dot(dFdy(g), dFdy(g))))); if (t.a * (1. + lod * .10) < .42) discard;
    alb = t.rgb * vTint * (.72 + .4 * vX.z) * vec3(.92, .86, .95); vec3 q = texture(uLeafN, vUv).xyz * 2. - 1.; vec3 T = normalize(cross(N, vec3(.01, 1., .02))); N = normalize(N + (T * q.x + cross(N, T) * q.y) * .75); tr = 1.; gl = .05;
  } else if (k < 3) {
    vec2 uv = vUv * vec2(1., .9); alb = texture(uBarkC, vec3(uv, float(k - 1))).rgb; vec3 q = texture(uBarkN, vec3(uv, float(k - 1))).xyz * 2. - 1.; vec3 T = normalize(cross(vec3(0., 1., 0.), N)); N = normalize(N + (T * q.x + cross(N, T) * q.y) * .9);
    float ms = smoothstep(.45, .75, vn(vP.xz * 1.5 + vP.y * .9) + .55 * exp(-vUp * .7) + .15 * N.z); alb = mix(alb, vec3(.045, .075, .018) * (.7 + .6 * vn(vP.xy * 40.)), ms * .85 * uMoss); alb *= mix(1., .62, uWet); gl = .10 * uWet;
  } else if (k == 3 && uCactus > .5) { alb = vec3(.20, .22, .13) * vTint * (.75 + .5 * vn(vL.xz * 30. + vL.y * 2.)) * (.7 + .3 * vn(vL.xy * 60.)); gl = .04;
  } else if (k == 3) {
    vec3 w = pow(abs(N), vec3(4.)); w /= w.x + w.y + w.z; vec3 q = vP * .45; alb = texture(uGroundC, vec3(q.zy, 2.)).rgb * w.x + texture(uGroundC, vec3(q.xz, 2.)).rgb * w.y + texture(uGroundC, vec3(q.xy, 2.)).rgb * w.z; float ms = uMoss * smoothstep(.35, .8, N.y * .6 + vn(vP.xz * 2.3) * .7 - .25); alb = mix(alb, vec3(.05, .085, .018) * (.65 + .7 * vn(vP.xz * 45.)), ms * .9) * mix(1., .65, uWet); gl = .12 * uWet;
  } else { float r = length(vUv - .5) * 2.; alb = mix(vec3(.30, .21, .12), vec3(.22, .14, .075), .5 + .5 * sin(r * 60. + vn(vUv * 9.) * 3.)) * .8; }
  #ifdef BAKE
  oC = vec4(sqrt(alb), 1.); oN = vec4(N * .5 + .5, ao); return;
  #endif
  if (!gl_FrontFacing && k > 0) N = -N;
  float vis = skyVis(vP, vUp + 1.5); vec3 amb = ambient(N, vis) * ao; float sh = uSunC.r > .001 ? sunShadow(vP, k == 0 ? vec3(0.) : N) * (uShOn > .5 ? 1. : dapple(vP, vUp)) : 0.;
  float nl = dot(N, uSunD); vec3 L = amb + uSunC * sh * (k == 0 ? sat(nl * .75 + .25) * .62 : sat(nl)) * (.45 + .55 * ao) + lamps(vP, N, .4); vec3 c = alb * L;
  if (tr > 0.) { float b = pow(sat(dot(-V, uSunD)), 5.); c += alb * vec3(1.25, 1.35, .60) * uSunC * sh * (.09 + .7 * b) * (.4 + .6 * ao) + alb * vec3(1.2, 1.25, .6) * uSkyZ * vis * .10; }
  float fr = pow(1. - sat(dot(N, V)), 5.); c += (uSkyH * vis * ao) * gl * (.25 + fr * 1.6);
  oC = vec4(safe(fogged(c, vP)), 1.);
}`;
const IMP_VS = /* glsl */ `
in vec4 iA, iB; out vec3 vP; out vec2 vUv, vQ; out vec4 vF; out vec3 vTint; out float vUp, vFade; out mat3 vR; uniform vec4 uBox[7]; uniform vec3 uIA[7], uIB[7]; uniform float uFar;
void main() {
  int pr = int(iB.z + .5); vec4 b = uBox[pr]; vec3 toC = cameraPosition - iA.xyz; float d = length(toC.xz); vec2 f = toC.xz / max(d, .01); vec3 x = vec3(f.y, 0., -f.x);
  vec2 q = position.xy; vec3 p = iA.xyz + (x * q.x * b.x + vec3(0., q.y * b.y - b.z, 0.)) * iA.w; vP = p; vUp = q.y * b.y * iA.w;
  float a = (atan(f.x, f.y) - iB.x) / 6.2831853 * 8.; a = mod(a, 8.); float i0 = floor(a), t = a - i0; vF = vec4(i0, mod(i0 + 1., 8.), t, float(pr)); vQ = vec2(q.x + .5, q.y); vUv = q;
  vFade = sat((d - iB.w) / 6. + .5) * (1. - smoothstep(uFar - 60., uFar, d)); float r = fract(iB.y * 7.31); vTint = mix(vec3(.80, .86, .82), vec3(1.16, 1.08, .92), iB.y) * (.84 + .34 * r) * mix(uIA[pr], uIB[pr], fract(iB.y * 5.17 + .15));
  float c = cos(iB.x), s = sin(iB.x); vR = mat3(c, 0., -s, 0., 1., 0., s, 0., c); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  if (d < iB.w - 6. || d > uFar) gl_Position = vec4(2., 2., 2., 1.);
}`;
const IMP_FS = /* glsl */ `
in vec3 vP; in vec2 vUv, vQ; in vec4 vF; in vec3 vTint; in float vUp, vFade; in mat3 vR; uniform sampler2D uImpC, uImpN; uniform float uRows;
void main() {
  float dn = ign(gl_FragCoord.xy); if (dn > vFade) discard; float fr = fract(dn * 7.7) < vF.z ? vF.y : vF.x; vec2 uv = (vec2(fr, vF.w) + vec2(vQ.x, vQ.y)) / vec2(8., uRows);
  vec2 g = vQ * vec2(256., 384.); float lod = clamp(.5 * log2(max(dot(dFdx(g), dFdx(g)), dot(dFdy(g), dFdy(g)))) - .4, 0., 3.2); vec4 t = textureLod(uImpC, uv, lod); if (t.a < .42 + .06 * lod * (dn - .3)) discard; vec3 alb = t.rgb / max(t.a, .05); alb *= alb * vTint; vec4 nn = textureLod(uImpN, uv, lod) / max(t.a, .05); vec3 N = normalize(vR * (nn.xyz * 2. - 1.)); float ao = nn.a;
  float vis = skyVis(vP, vUp + 1.5); vec3 amb = ambient(N, vis) * ao; float sh = dapple(vP, vUp) * .8; vec3 V = normalize(cameraPosition - vP); float b = pow(sat(dot(-V, uSunD)), 5.);
  vec3 c = alb * (amb + uSunC * sh * sat(dot(N, uSunD) * .75 + .25) * .62 * (.45 + .55 * ao)) + alb * vec3(1.25, 1.35, .60) * uSunC * sh * (.08 + .55 * b) * ao + alb * vec3(1.2, 1.25, .6) * uSkyZ * vis * .10;
  oC = vec4(safe(fogged(c, vP)), 1.);
}`;

interface Tree { x: number; y: number; z: number; s: number; r: number; t: number; p: number }
class Batch {
  mesh: THREE.Mesh; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute; n = 0; g: THREE.InstancedBufferGeometry;
  constructor(geo: THREE.BufferGeometry, m: THREE.Material, public max: number) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
  }
  add(t: Tree, near: number, far: number) { if (this.n >= this.max) return; const i = this.n++ * 4, A = this.a.array as Float32Array, B = this.b.array as Float32Array; A[i] = t.x; A[i + 1] = t.y; A[i + 2] = t.z; A[i + 3] = t.s; B[i] = t.r; B[i + 1] = t.t; B[i + 2] = near; B[i + 3] = far; }
  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.a.clearUpdateRanges(); this.b.clearUpdateRanges(); this.a.addUpdateRange(0, this.n * 4); this.b.addUpdateRange(0, this.n * 4); this.a.needsUpdate = this.b.needsUpdate = true; } this.n = 0; }
}

export class Flora {
  group = new THREE.Group(); casters = new THREE.Group(); protos: Proto[] = []; mat!: THREE.ShaderMaterial; impMat!: THREE.ShaderMaterial; shMat!: THREE.ShaderMaterial; far = 640; lowR = 46; near = 1;
  private bat: Batch[][] = []; private cast: Batch[] = []; private chunks = new Map<number, Tree[]>(); private lows = new Map<number, Tree[]>(); private imps = new Map<number, THREE.Mesh | null>(); private trees: number[] = []; private mats: THREE.ShaderMaterial[] = []; private by = new Map<string, number>(); uShVP = { value: new THREE.Matrix4() }; impC!: THREE.Texture; impN!: THREE.Texture; imprt: THREE.WebGLRenderTarget | null = null; ready = false; wind = { value: 1 };
  constructor(private w: World) {}

  async load(tex: { groundC: THREE.Texture; barkC: THREE.Texture; barkN: THREE.Texture }) {
    const G = this.w.place.green, need = G ? [...new Set([...G.edge, ...G.wood, ...G.bush, ...G.low].map((q) => q[0]))].concat(G.rock ? ['rock_a', 'rock_b', 'rock_c'] : []) : null; const [bin0, info0, bin1, info1, leaf, leafN] = await Promise.all([unzip('forest/flora.binz'), get('forest/flora.json').then((r) => r.json()), need ? unzip('forest/plants.binz') : null, need ? get('forest/plants.json').then((r) => r.json()) : [], shared('forest/leaf_c.webp', LEAN ? { srgb: true, aniso: 1, width: 1024 } : { srgb: true, aniso: 4 }), LEAN ? null : shared('forest/leaf_n.webp', { aniso: 2 })]);
    const u = { uLeaf: { value: leaf }, uLeafN: { value: leafN }, uBarkC: { value: tex.barkC }, uBarkN: { value: tex.barkN }, uGroundC: { value: tex.groundC }, uWind: this.wind, uShVP: this.uShVP, uTA: { value: new THREE.Vector3(1, 1, 1) }, uTB: { value: new THREE.Vector3(1, 1, 1) }, uMoss: { value: !G || this.w.place.id === 'spa' ? 1 : this.w.place.kind === 'road' ? 0 : .3 }, uCactus: { value: 0 } };
    const all: [Proto, ArrayBuffer][] = [...(info0 as Proto[]).map((p) => [p, bin0] as [Proto, ArrayBuffer]), ...(info1 as Proto[]).map((p) => [p, bin1!] as [Proto, ArrayBuffer])].filter(([p]) => !need || need.includes(p.id)).sort((a, b) => need ? (a[0].kind === 'tree' ? 0 : 1) - (b[0].kind === 'tree' ? 0 : 1) : 0);
    this.mat = mat({ name: 'flora', vs: FLORA_VS, fs: FLORA_FS, lvs: FLORA_LVS, lfs: FLORA_LFS, u, side: THREE.DoubleSide });
    this.shMat = mat({ name: 'floraShadow', vs: FLORA_VS, fs: `in vec2 vUv; in vec4 vX; uniform sampler2D uLeaf; void main() { if (vX.x < .5 && textureLod(uLeaf, vUv, 1.5).a < .38) discard; oC = vec4(1.); }`, u, side: THREE.DoubleSide, defines: { SHADOW: 1 } });
    for (const [p, bin] of all) {
      const tn = G?.tint?.[p.id], cact = p.id.startsWith('saguaro'); let mat0 = this.mat; if (tn || cact) { mat0 = this.mat.clone(); mat0.uniforms = { ...this.mat.uniforms, uTA: { value: new THREE.Vector3(...(tn?.[0] ?? [1, 1, 1])) }, uTB: { value: new THREE.Vector3(...(tn?.[1] ?? [1, 1, 1])) }, uCactus: { value: cact ? 1 : 0 } }; } this.mats.push(mat0);
      p.geo = p.lods.map((l, li) => { if (LEAN && !li && p.lods.length > 2) return null as unknown as THREE.BufferGeometry; /* never shown there */
        const N = l.v, dv = new DataView(bin, l.off); const P = new Float32Array(N * 3), n = new Int8Array(N * 4), uv = new Uint16Array(N * 2), x = new Uint8Array(N * 4); const nu = new Uint8Array(n.buffer);
        for (let i = 0; i < N; i++) { const o = i * 20; for (let k = 0; k < 3; k++) { P[i * 3 + k] = dv.getInt16(o + k * 2, true) / 1000; n[i * 4 + k] = dv.getInt8(o + 8 + k); } nu[i * 4 + 3] = dv.getUint8(o + 11) >> 1; uv[i * 2] = dv.getUint16(o + 12, true); uv[i * 2 + 1] = dv.getUint16(o + 14, true); for (let k = 0; k < 4; k++) x[i * 4 + k] = dv.getUint8(o + 16 + k); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aNor', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aX', new THREE.BufferAttribute(x, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, l.off + N * 20, l.i), 1)); return g;
      });
      if (p.kind === 'tree' || p.kind === 'rock') { const g = p.geo[Math.min(1, p.geo.length - 1)], X = g.attributes.aX.array, tree = p.kind === 'tree', all2 = known(p.id, () => outlines(g.attributes.position.array, g.index!.array, tree ? .30 : .16, 1.1, tree ? (v) => X[v * 4] >= 1 : undefined)); /* low twigs are no trunk */ p.hit = tree ? all2.filter((q) => Math.hypot(q.cx, q.cz) < .9 && q.r < 1.3).sort((a, b) => Math.hypot(a.cx, a.cz) - Math.hypot(b.cx, b.cz)).slice(0, 4) : all2; }
      if (!p.geo[0]) p.geo[0] = p.geo[1]; const i = this.protos.push(p) - 1; this.by.set(p.id, i); if (p.kind === 'tree') this.trees.push(i); const cap = p.kind === 'low' ? 2600 : p.kind === 'tree' ? 420 : 320;
      const bs = p.geo.map((g) => { const b = new Batch(g, mat0, cap); this.group.add(b.mesh); return b; }); this.bat.push(bs); const c = new Batch(p.geo[p.geo.length - 1], this.shMat, 420); this.cast.push(c); if (p.kind !== 'low') this.casters.add(c.mesh);
    }
  }

  /** photograph each tree from eight sides: the cards that stand in for it far off */
  bake(r: THREE.WebGLRenderer) {
    const n = this.trees.length, W = LEAN ? 128 : 256, H = LEAN ? 192 : 384; const rt = new THREE.WebGLRenderTarget(W * 8, H * n, { count: LEAN ? 1 : 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, samples: 0 });
     const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(); const box: THREE.Vector4[] = [];
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); const w0 = this.wind.value; this.wind.value = 0; const auto = r.autoClear; r.autoClear = false;
    this.trees.forEach((ti, row) => {
      const p = this.protos[ti]; const m = LEAN ? mat({ name: 'bake', vs: '', fs: '', lvs: FLORA_LVS, lfs: FLORA_LFS, side: THREE.DoubleSide, defines: { BAKE: 1 } }) : this.mat.clone(); m.uniforms = { ...this.mats[ti].uniforms, uTA: { value: new THREE.Vector3(1, 1, 1) }, uTB: { value: new THREE.Vector3(1, 1, 1) } }; m.defines = { BAKE: 1 }; const b = new Batch(p.geo[LEAN ? 1 : 0], m, 1); b.add({ x: 0, y: 0, z: 0, s: 1, r: 0, t: 0.5, p: 0 }, 0, 0); b.done(); s.add(b.mesh); const hw = p.r * 1.32, hh = p.h * 1.04 + 0.6; box.push(new THREE.Vector4(hw * 2, hh, 0.6, 0));
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; cam.left = -hw; cam.right = hw; cam.bottom = -0.6; cam.top = hh - 0.6; cam.near = 0; cam.far = 80; cam.position.set(Math.sin(a) * 40, 0, Math.cos(a) * 40); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); rt.viewport.set(k * W, row * H, W, H); r.setRenderTarget(rt); r.render(s, cam); }
      s.remove(b.mesh); m.dispose();
    });
    r.setRenderTarget(null); r.autoClear = auto; this.wind.value = w0; while (box.length < 7) box.push(box[0]); this.imprt = rt; this.impC = rt.textures[0]; this.impN = rt.textures[LEAN ? 0 : 1];
    this.impMat = mat({ name: 'impostor', vs: IMP_VS, fs: IMP_FS, lvs: IMP_LVS, lfs: IMP_LFS, side: THREE.DoubleSide, u: { uImpC: { value: this.impC }, uImpN: { value: this.impN }, uBox: { value: box }, uRows: { value: n }, uIA: { value: Array.from({ length: 7 }, (_, i) => new THREE.Vector3().copy(this.mats[this.trees[i] ?? this.trees[0]].uniforms.uTA.value)) }, uIB: { value: Array.from({ length: 7 }, (_, i) => new THREE.Vector3().copy(this.mats[this.trees[i] ?? this.trees[0]].uniforms.uTB.value)) }, uFar: { value: this.far } } }); this.ready = true;
  }

  private pick(x: number, z: number, h: number, d: number, r: number) { const con = smooth(-0.25, 0.4, vnoise(x / 140 + 9, z / 140) + (h - 190) / 190) * 0.8 + 0.12; if (r < con * (d < 17 ? 0.75 : 1)) return r * 7 % 1 < 0.45 ? 4 : r * 7 % 1 < 0.85 ? 5 : 6; const q = r * 13 % 1; return d < 18 ? (q < 0.42 ? 2 : q < 0.75 ? 3 : 0) : (q < 0.4 ? 0 : q < 0.8 ? 1 : 3); }
  private from(L: Pick, q: number) { let t = 0; for (const [, w] of L) t += w; q *= t; for (const [id, w] of L) { q -= w; if (q <= 0) return this.by.get(id)!; } return this.by.get(L[0][0])!; }
  /** the same for the other places, from their own list of plants */
  private chunk2(i: number, j: number, l: Tree[]) {
    const w = this.w, G = w.place.green!, x0 = i * CH - HALF, z0 = j * CH - HALF, m = Math.max(3, Math.round(CH / G.grid)), rk = [this.by.get('rock_a')!, this.by.get('rock_b')!, this.by.get('rock_c')!];
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
      const u = i * 1000 + a, v = j * 1000 + b, r1 = hash(u, v), r2 = hash(u + 7, v - 3), r3 = hash(u - 5, v + 11), r4 = hash(u - 19, v + 5), x = x0 + (a + .08 + r1 * .84) * CH / m, z = z0 + (b + .08 + r2 * .84) * CH / m, d = w.dist(x, z); if (d < G.clear) continue; const y = w.nature(x, z); if (y < w.water + 1.4 || this.keep?.(x, z)) continue;
      const f = w.wood(x, z), sl = Math.hypot(w.nature(x + 3, z) - w.nature(x - 3, z), w.nature(x, z + 3) - w.nature(x, z - 3)) / 6;
      if (r3 < f * .92 && sl < .8) l.push({ x, y: y - .12 - sl * .25, z, s: .74 + hash(u + 31, v + 17) * .46, r: r4 * 43.7 % 6.283, t: r1 * 17 % 1, p: this.from(d < G.clear + 16 ? G.edge : G.wood, r4) });
      else if (r2 * 31 % 1 < G.bushP && sl < 1) l.push({ x, y: y - .1, z, s: .6 + r1 * .8, r: r2 * 6.283, t: r1, p: this.from(G.bush, r4) });
      if (G.rock && r1 * 31 % 1 < G.rock * (1 + sl * 6)) l.push({ x: x + 1.7, y: w.nature(x + 1.7, z + 1.1) - .12, z: z + 1.1, s: .6 + r2 * 1.1, r: r3 * 6.283, t: r2, p: rk[r3 < .5 ? 0 : r3 < .85 ? 1 : 2] });
    }
    return l;
  }
  /** places something else stands on */
  keep: ((x: number, z: number) => boolean) | null = null;
  /** the trees (and bushes and boulders) of one 64 m square */
  chunk(i: number, j: number): Tree[] {
    const key = i * 4096 + j; let l = this.chunks.get(key); if (l) return l; l = []; this.chunks.set(key, l); const w = this.w, x0 = i * CH - HALF, z0 = j * CH - HALF, C = 5.4, m = Math.round(CH / C);
    if (x0 < -HALF || z0 < -HALF || x0 >= HALF || z0 >= HALF) return l; if (w.place.green) return this.chunk2(i, j, l);
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
      const u = i * 1000 + a, v = j * 1000 + b, r1 = hash(u, v), r2 = hash(u + 7, v - 3), r3 = hash(u - 5, v + 11), x = x0 + (a + 0.12 + r1 * 0.76) * CH / m, z = z0 + (b + 0.12 + r2 * 0.76) * CH / m, d = w.dist(x, z); if (d < 9.2) continue;
      const f = w.wood(x, z), y = w.nature(x, z); if (y < LAKE.y + 0.7 && Math.hypot(x - LAKE.x, z - LAKE.z) < 520) continue; const sl = Math.hypot(w.nature(x + 3, z) - w.nature(x - 3, z), w.nature(x, z + 3) - w.nature(x, z - 3)) / 6;
      if (f > 0.05 && r3 < f * (d < 13 ? 0.62 : 0.9) && sl < 1.15) { const h = hash(u + 31, v + 17); l.push({ x, y: y - 0.15 - sl * 0.25, z, s: 0.78 + h * 0.42, r: h * 43.7 % 6.283, t: r1 * 17 % 1, p: this.pick(x, z, y, d, hash(u - 19, v + 5)) }); }
      else if (d > 10 && d < 60 && r3 > 0.45 && f > 0.1) l.push({ x, y: y - 0.1, z, s: 0.7 + r1 * 0.7, r: r2 * 6.283, t: r1, p: r1 < 0.55 ? 7 : 8 });
      if (r1 * 31 % 1 < 0.05 + sl * 0.22 && d > 10.5) l.push({ x: x + 1.7, y: w.nature(x + 1.7, z + 1.1) - 0.12, z: z + 1.1, s: 0.6 + r2 * 0.8, r: r3 * 6.283, t: r2, p: r3 < 0.5 ? 15 : r3 < 0.85 ? 16 : 17 });
      if (f > 0.5 && r2 * 57 % 1 < 0.018) l.push({ x: x - 1.5, y: w.nature(x - 1.5, z) - 0.05, z, s: 0.8 + r1 * 0.5, r: r1 * 6.283, t: r2, p: r1 < 0.5 ? 18 : 19 });
    }
    return l;
  }
  private low(i: number, j: number): Tree[] {
    const key = i * 8192 + j; let l = this.lows.get(key); if (l) return l; l = []; this.lows.set(key, l); if (this.lows.size > 900) this.lows.delete(this.lows.keys().next().value!); const w = this.w, S = 16, x0 = i * S - HALF, z0 = j * S - HALF, m = 14, G = w.place.green;
    if (G) { const near = w.place.kind === 'road' ? ROAD_W + w.place.wall[0] + 1.3 : VERGE - 1; for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) { const u = i * 100 + a, v = j * 100 + b, r1 = hash(u + 3, v), r2 = hash(u, v + 9), r3 = hash(u + 13, v - 7), x = x0 + (a + r1) * S / m, z = z0 + (b + r2) * S / m, d = w.dist(x, z); if (d < near || r3 > G.lowP * (.55 + .9 * smooth(-.4, .4, vnoise(x / 7, z / 7)))) continue; const y = w.height(x, z); if (y < w.water + 1.2 || this.keep?.(x, z)) continue; l.push({ x, y: y - .03, z, s: .65 + r1 * .7, r: r2 * 6.283, t: r3 * 7 % 1, p: this.from(G.low, r2 * 13 % 1) }); } return l; }
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
      const u = i * 100 + a, v = j * 100 + b, r1 = hash(u + 3, v), r2 = hash(u, v + 9), r3 = hash(u + 13, v - 7), x = x0 + (a + r1) * S / m, z = z0 + (b + r2) * S / m, d = w.dist(x, z); if (d < ROAD_W + 1.15 || w.nature(x, z) < LAKE.y + 0.3) continue; const f = w.wood(x, z), pat = vnoise(x / 7, z / 7);
      let p = -1; if (d < 12) p = r3 < 0.62 ? (r3 < 0.32 ? 11 : 12) : r3 < 0.72 ? 13 : r3 < 0.79 ? 14 : r3 < 0.90 && d > 8.5 ? 10 : -1; else if (f > 0.35) p = pat + r3 * 0.9 > 0.62 ? (r3 < 0.6 ? 9 : 10) : r3 < 0.06 ? 13 : r3 < 0.12 && pat < 0 ? 11 : -1; else p = r3 < 0.62 ? 11 : r3 < 0.88 ? 12 : r3 < 0.93 ? 14 : -1; if (p < 0) continue;
      l.push({ x, y: w.height(x, z) - 0.03, z, s: (0.65 + r1 * 0.7) * (d < 8 ? 0.62 : f < 0.3 ? 0.72 : 1), r: r2 * 6.283, t: r3, p });
    }
    return l;
  }
  private impChunk(i: number, j: number) {
    const L: Tree[] = []; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (const t of this.chunk(i * 2 + a, j * 2 + b)) if (this.protos[t.p].kind === 'tree') L.push(t); if (!L.length) return null;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4); let y0 = 1e9, y1 = -1e9;
    L.forEach((t, k) => { A.set([t.x, t.y, t.z, t.s], k * 4); B.set([t.r, t.t, this.trees.indexOf(t.p), FADE.c], k * 4); y0 = Math.min(y0, t.y); y1 = Math.max(y1, t.y); }); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = L.length;
    const cx = (i + .5) * IMP - HALF, cz = (j + .5) * IMP - HALF; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (y0 + y1) / 2 + 12, cz), Math.hypot(IMP * .72, (y1 - y0) / 2 + 20)); const m = new THREE.Mesh(g, this.impMat); m.matrixAutoUpdate = false; m.userData.imp = 1; this.group.add(m); return m;
  }
  /** trees within reach of a point: what a car can hit */
  /** the trunks and stones within reach, each as the outline it has where it stands */
  hits(x: number, z: number, reach: number, fn: (q: number[], t: Tree) => void) { const R = reach + 1.6, a = Math.floor((x + HALF - R) / CH), b = Math.floor((x + HALF + R) / CH), c = Math.floor((z + HALF - R) / CH), d = Math.floor((z + HALF + R) / CH); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const t of this.chunk(i, j)) { const p = this.protos[t.p]; if (!p.hit || (p.kind === 'rock' && p.h * t.s < .34)) continue; if (Math.abs(t.x - x) > R || Math.abs(t.z - z) > R) continue; for (const h of p.hit) fn(placed(h.p, t.x, t.z, t.r, t.s), t); } }

  dispose() { for (const m of this.imps.values()) m?.geometry.dispose(); for (const l of this.bat) for (const b of l) b.g.dispose(); for (const b of this.cast) b.g.dispose(); this.imprt?.dispose(); for (const m of [...this.mats, this.mat, this.shMat, this.impMat]) m.dispose(); }
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sp = new THREE.Sphere(); private budget = 0;
  /** the trees drawn whole, near the eye (the far ones are cards) */ get nearby() { return this.bat.flat().map((b) => b.mesh); }
  /** a second, narrow view (the mirror's) whose trees are wanted too, at their plainest */
  rear: THREE.PerspectiveCamera | null = null; private fr2 = new THREE.Frustum();
  update(cam: THREE.PerspectiveCamera, shadow: boolean, prime = false) {
    if (!this.ready) return; const px = cam.position.x, pz = cam.position.z; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const rc = this.rear; if (rc) this.fr2.setFromProjectionMatrix(this.pm.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse)); const k = this.near, a = FADE.a * k, b = FADE.b * k, R = FADE.c + 7;
    const cf = cam.matrixWorld.elements, cl = Math.hypot(cf[8], cf[10]) || 1, ax = px - cf[8] / cl * 52, az = pz - cf[10] / cl * 52; const c0 = Math.floor((px + HALF - R) / CH), c1 = Math.floor((px + HALF + R) / CH), d0 = Math.floor((pz + HALF - R) / CH), d1 = Math.floor((pz + HALF + R) / CH), sx = U.uSunD.value.x / Math.max(U.uSunD.value.y, 0.25) * 12, sz = U.uSunD.value.z / Math.max(U.uSunD.value.y, 0.25) * 12;
    for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) for (const t of this.chunk(i, j)) {
      const dx = t.x - px, dz = t.z - pz, d2 = dx * dx + dz * dz; if (d2 > R * R) continue; const p = this.protos[t.p], d = Math.sqrt(d2), B = this.bat[t.p], tree = p.kind === 'tree';
      if (shadow && p.kind !== 'low') { const ex = t.x - ax - sx, ez = t.z - az - sz; if (ex * ex + ez * ez < 92 * 92) this.cast[t.p].add(t, 0, 0); }
      if (!tree && d > 95) continue; this.sp.center.set(t.x, t.y + p.h * t.s * .5, t.z); this.sp.radius = Math.max(p.h * .55, p.r) * t.s + 1; if (!this.fr.intersectsSphere(this.sp)) { if (rc && tree && this.fr2.intersectsSphere(this.sp)) B[2].add(t, 0, FADE.c); continue; }
      if (tree || B.length > 2) { if (d < a + 3) B[0].add(t, 0, a); if (d > a - 3 && d < b + 3) B[1].add(t, a, b); if (d > b - 3) B[2].add(t, b, tree ? FADE.c : 90); } else { if (d < a + 3) B[0].add(t, 0, a); if (d > a - 3) B[1].add(t, a, 88); }
    }
    const r = this.lowR, e0 = Math.floor((px + HALF - r) / 16), e1 = Math.floor((px + HALF + r) / 16), f0 = Math.floor((pz + HALF - r) / 16), f1 = Math.floor((pz + HALF + r) / 16);
    if (r > 0) for (let i = e0; i <= e1; i++) for (let j = f0; j <= f1; j++) { this.sp.center.set((i + .5) * 16 - HALF, cam.position.y - 2, (j + .5) * 16 - HALF); this.sp.radius = 18; if (!this.fr.intersectsSphere(this.sp)) continue; for (const t of this.low(i, j)) { const dx = t.x - px, dz = t.z - pz, d2 = dx * dx + dz * dz; if (d2 > r * r) continue; const B = this.bat[t.p]; if (d2 < 21 * 21) B[0].add(t, 0, 18); if (d2 > 15 * 15) B[1].add(t, 18, r - 4); } }
    for (const l of this.bat) for (const q of l) q.done(); for (const q of this.cast) q.done();
    // cards: build a square or two a frame, drop those left behind
    this.budget = prime ? 1e9 : 1; const m = Math.ceil(this.far / IMP), ci = Math.floor((px + HALF) / IMP), cj = Math.floor((pz + HALF) / IMP);
    for (let q = 0; q <= m && this.budget > 0; q++) for (let i = -q; i <= q && this.budget > 0; i++) for (let j = -q; j <= q; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== q) continue; const key = (ci + i) * 4096 + cj + j; if (!this.imps.has(key)) { if (Math.hypot(i, j) * IMP > this.far + 90) continue; this.imps.set(key, this.impChunk(ci + i, cj + j)); if (--this.budget <= 0) break; } }
    if (this.imps.size > 260) for (const [key, me] of this.imps) { const i = Math.floor(key / 4096) - ci, j = key - Math.floor(key / 4096) * 4096 - cj; if (Math.max(Math.abs(i), Math.abs(j)) > m + 2) { if (me) { this.group.remove(me); me.geometry.dispose(); } this.imps.delete(key); } }
    if (this.chunks.size > 1500) { for (const key of this.chunks.keys()) { const i = Math.floor(key / 4096), j = key - i * 4096; if (Math.hypot(i * CH - HALF - px, j * CH - HALF - pz) > this.far + 500) this.chunks.delete(key); } }
  }
}
