import * as THREE from 'three';
import { NB } from '../hardcount/motion.ts';
import { F_SKIN, Locks, People, V_BODY, V_HEAD, faceMaps, own, scatter, type Persona } from '../people/people.ts';
import type { Club, Player } from './teams.ts';
/**
 * Draws everybody on the floor in a few calls: three levels of one sculpted human, each player with his own face and build (people.ts), bent by
 * the bones in a texture and dressed in the shader: vest, number, name, trim, shoes, and the sweat that builds up as he tires.
 */
export interface Look { row: number; num: number; name: number; skin: number; who: Persona; /** eight numbers from mood.ts */ face: Float32Array; band: boolean; sleeve: boolean; shoe: number; team: number; sweat: number }
export const MAXC = 32;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
function digits() { const c = mk(1280, 192), g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 192); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 196px ${FONT}`; g.lineJoin = 'round'; for (let i = 0; i < 10; i++) { const x = i * 128 + 64; g.lineWidth = 20; g.strokeStyle = '#0f0'; g.strokeText(String(i), x, 104, 104); g.fillStyle = '#ff0'; g.fillText(String(i), x, 104, 104); } const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }
function names(men: Player[]) { const c = mk(1024, 512), g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 46px ${FONT}`; men.forEach((p, i) => g.fillText(p.name.split(' ').slice(1).join(' ').toUpperCase().split('').join('\u200a'), 128 + 256 * (i % 4), 34 + 64 * Math.floor(i / 4), 244)); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }
/** the club's word across the chest */
function words(clubs: Club[]) { const c = mk(1024, 128), g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 104px ${FONT}`; clubs.forEach((k, i) => g.fillText((i ? k.city : k.name).toUpperCase(), 256 + 512 * i, 68, 490)); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }
const VERT = /* glsl */ `
attribute vec4 aP; attribute vec4 aN; attribute vec4 aB; attribute vec4 aW; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; attribute vec4 iE;
uniform sampler2D uBones, uM1; varying vec4 vC; varying vec4 vD; varying vec4 vE; ${V_HEAD} varying vec3 vR; varying vec3 vRN; varying float vPart; varying vec4 vA; varying vec4 vB; varying vec2 vUv2;
mat4 boneAt(float b, float r) { int y = int(r); int x = int(b) * 3; vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }
`;
const SKIN = /* glsl */ `${V_BODY('iA.x')}
vC = iC; vD = iD; vE = iE; vPart = aN.w; vR = aP.xyz; vRN = aN.xyz / 127.; vA = iA; vB = iB; vUv2 = uv;
mat4 sk = boneAt(aB.x, iA.x) * aW.x + boneAt(aB.y, iA.x) * aW.y + boneAt(aB.z, iA.x) * aW.z + boneAt(aB.w, iA.x) * aW.w;
float gone = 0.; if (vPart == 12. && iC.z < .5) gone = 1.; if (vPart == 11. && iC.w < .5) gone = 1.;
// a thick beard stands off the face
if (vPart == 4. && iC.y > 1.5 && iC.y < 3.5 && vH.y > -.05) bp += bn * textureLod(uM1, vec2(atan(vH.x, vH.z) / 6.2831853 + .5, (vH.y + .05) / .29), 3.).b * (iC.y > 2.5 ? .0065 : .0022);
vec3 rp = gone > .5 ? vec3(0., 1.6, 0.) : bp;
`;
const FRAG = /* glsl */ `
uniform sampler2D uDig, uNames, uWord, uN; uniform vec3 uJ[2], uNum[2], uTrim[2];
varying vec3 vR; varying vec3 vRN; varying float vPart; varying vec4 vA; varying vec4 vB; varying vec4 vC; varying vec4 vD; varying vec4 vE; varying vec2 vUv2;
float gLod;${F_SKIN}
vec2 digit(float n, vec2 q) { if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return vec2(0.); return textureLod(uDig, vec2((n + .06 + q.x * .88) / 10., q.y), gLod).rg; }
vec2 number(float n, vec2 q) { if (n < 9.5) return digit(n, vec2((q.x - .25) * 2., q.y)); return q.x < .5 ? digit(floor(n / 10.), vec2(q.x * 2., q.y)) : digit(mod(n, 10.), vec2(q.x * 2. - 1., q.y)); }
float band(float a, float b, float x) { float w = fwidth(x) + 1e-4; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
float hs(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const PAINT = /* glsl */ `
int T = int(vB.z + .5), P = int(vPart + .5); gLod = clamp(log2(max(length(dFdx(vR)), length(dFdy(vR))) * 1000. + 1e-4), 0., 6.); /* (picked by hand: at the edge of a number the automatic choice is wrong) */ vec3 nt = texture2D(uN, vUv2).xyz; float shade = nt.z, ro = .8, ax = abs(vR.x), sweat = vB.w, sheen = 0.; vec3 col = uJ[T];
if (P == 0) { float f = vRN.z; vec2 d = vec2(0.); float side = band(-.034, .034, vR.z + .012 + .10 * (vR.y - 1.1)) * step(.09, ax) * step(vR.y, 1.3);
  if (f > .12) { d = number(vA.y, vec2((vR.x + .085) / .17, (vR.y - 1.115) / .165)); if (vR.y > 1.292 && vR.y < 1.342 && ax < .125) { float w = textureLod(uWord, vec2((float(T) + (vR.x + .125) / .25) * .5, (vR.y - 1.292) / .05), gLod + 1.).r; col = mix(col, uNum[T], smoothstep(.3, .6, w)); } }
  else if (f < -.12) { d = number(vA.y, vec2((.12 - vR.x) / .24, (vR.y - 1.075) / .23)); if (vR.y > 1.335 && vR.y < 1.382 && ax < .15) { float r = floor(vA.z / 4.), c = mod(vA.z, 4.); float t = textureLod(uNames, vec2((c + (.15 - vR.x) / .3) / 4., 1. - (r + 1. - (vR.y - 1.335) / .047) / 8.), gLod).r; col = mix(col, uNum[T], smoothstep(.3, .6, t)); } }
  col = mix(col, uTrim[T], side * .92); col = mix(col, uTrim[T], smoothstep(.35, .65, d.y)); col = mix(col, uNum[T], smoothstep(.35, .65, d.x)); vec2 m = fract(vec2(vR.x + vR.z, vR.y) * 210.) - .5; float far = clamp(fwidth(vR.y) * 210., 0., 1.); shade *= 1. - .18 * smoothstep(.17, .07, dot(m, m)) * (1. - far); float wet = sweat * smoothstep(.45, .75, ns(vR * 14.) * .5 + .35 * smoothstep(1.05, 1.35, vR.y) + .25 * smoothstep(.1, .0, ax)); col *= 1. - .3 * wet; ro = .82 - .2 * wet; }
else if (P == 1) { float th = atan(vR.z + .036, ax - .10), s = band(-.30, .30, th) * step(.10, ax); col = mix(col, uTrim[T], s); col = mix(col, uTrim[T], band(.955, .985, vR.y)); ro = .7; sheen = .15; }
else if (P == 2) { col = mix(vec3(.86), uTrim[T], band(.235, .25, vR.y)); float rib = .5 + .5 * sin(atan(vR.z + .05, ax - .114) * 46.); shade *= .9 + .1 * rib; ro = .95; }
else if (P == 3) { float a = vB.y; vec3 b = a < .34 ? vec3(.88) : a < .62 ? vec3(.035) : uJ[T] * .9; vec3 c = a < .34 ? uJ[T] : uTrim[T]; float y = vR.y, z = vR.z; col = b; col = mix(col, c, smoothstep(.0, .01, z * .55 - y + .035) * step(.02, ax - .114) * .0 + band(.018, .05, y - z * .32 - .02) * step(z, .06)); col = mix(col, b * .55 + .05, band(.018, .034, abs(fract(z * 34.) - .5) * .06) * step(ax, .137) * step(.093, ax) * step(.045, y) * step(-.0, z) * .8); ro = .42; }
else if (P == 5) { col = mix(vec3(.85), uTrim[T], step(.7, fract(vB.y * 7.3)) * .9); if (vRN.y < -.6) col = vec3(.35, .24, .14); ro = .5; }
else if (P == 4) { col = skinAt(vec4(vC.x, vC.y, vA.w, vB.x), vD.rgb, sweat, ro); shade = .69; }
else if (P == 9) { col = eyeAt(vE.rgb, vB.x, vA.w, ro); shade = .69; }
else if (P == 11) { col = mix(vec3(.03), vec3(.85), step(.5, float(T))); ro = .6; }
else { col = mix(vec3(.88), uTrim[T], step(.5, fract(vB.y * 3.1))); ro = .95; }
shade = clamp(shade * 1.45, 0., 1.); diffuseColor.rgb = col * mix(.5, 1., shade);
`;
export class Crew {
  group = new THREE.Group(); data = new Float32Array(NB * 12 * MAXC); bones: THREE.DataTexture; u: Record<string, THREE.IUniform>; lods: { g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute[]; m: THREE.Mesh }[] = []; people: People; locks: Locks; rest: Float32Array; low: boolean;
  constructor(buf: ArrayBuffer, caps: ArrayBuffer, tex: { n: THREE.Texture }, face: Awaited<ReturnType<typeof faceMaps>>, rest: Float32Array, low: boolean) {
    this.rest = rest; this.low = low; this.bones = new THREE.DataTexture(this.data, NB * 3, MAXC, THREE.RGBAFormat, THREE.FloatType); const two = () => ({ value: [new THREE.Color(), new THREE.Color()] }); this.u = { uBones: { value: this.bones }, uDig: { value: digits() }, uNames: { value: null }, uWord: { value: null }, uN: { value: tex.n }, ...face, uJ: two(), uNum: two(), uTrim: two() };
    this.people = new People(buf, MAXC); this.locks = new Locks(caps, this.bones, this.people.chin, MAXC, low); this.group.add(this.locks.group);
    for (const l of this.people.levels) {
      const g = l.geo, mine = own(l), mat = low ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ envMapIntensity: 1 }), dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.dress(mat, low, false, mine); this.dress(dep, true, true, mine);
      const a = ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG'].map((k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dep; this.group.add(m); this.lods.push({ g, a, m });
    }
  }
  private dress(m: THREE.Material, plain: boolean, depth: boolean, mine: Record<string, THREE.IUniform>) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, mine); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT); if (depth) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', SKIN + 'vec3 transformed = (sk * vec4(rp, 1.)).xyz;'); return; }
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', SKIN + 'vec3 objectNormal = normalize(mat3(sk) * bn);').replace('#include <begin_vertex>', 'vec3 transformed = (sk * vec4(rp, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', PAINT); if (plain) return;
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;').replace('#include <normal_fragment_maps>', `if (P == 4) normal = relief(-vViewPosition, normal, faceDirection); else if (P != 9) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv2), s1 = dFdy(vUv2); vec3 N = normal, a = cross(q1, N), b = cross(N, q0), tt = a * s0.x + b * s1.x, bb = a * s0.y + b * s1.y; float mx = max(dot(tt, tt), dot(bb, bb)), k = mx > 0. ? inversesqrt(mx) : 0.; vec2 e = nt.xy * 2. - 1.; normal = normalize(tt * k * e.x + bb * k * e.y + N * sqrt(max(.05, 1. - dot(e, e)))); }`)
        // light goes a little way into skin and comes out red
        .replace('#include <lights_physical_pars_fragment>', scatter(THREE.ShaderChunk.lights_physical_pars_fragment));
    }; m.customProgramCacheKey = () => `bi-crew-${plain}-${depth}`;
  }
  kits(clubs: [Club, Club], men: Player[]) { clubs.forEach((c, i) => { const U = this.u, set = (k: string, v: string) => (U[k].value as THREE.Color[])[i].set(v); set('uJ', i ? c.away : c.c1); set('uNum', i ? c.c1 : c.c3); set('uTrim', c.c2); }); this.u.uNames.value?.dispose?.(); this.u.uWord.value?.dispose?.(); this.u.uNames.value = names(men); this.u.uWord.value = words(clubs); }
  /** a body's bones into its row: turn and place in the world, less the rest place */
  bone(row: number, P: Float32Array, G: Float32Array, sc: number) {
    const D = this.data, R = this.rest; for (let i = 0; i < NB; i++) { const q = i * 4, x = G[q], y = G[q + 1], z = G[q + 2], w = G[q + 3], o = (row * NB + i) * 12, p = i * 3, a = R[p], b = R[p + 1], c = R[p + 2], m0 = (1 - 2 * (y * y + z * z)) * sc, m1 = 2 * (x * y - z * w) * sc, m2 = 2 * (x * z + y * w) * sc, m3 = 2 * (x * y + z * w) * sc, m4 = (1 - 2 * (x * x + z * z)) * sc, m5 = 2 * (y * z - x * w) * sc, m6 = 2 * (x * z - y * w) * sc, m7 = 2 * (y * z + x * w) * sc, m8 = (1 - 2 * (x * x + y * y)) * sc; D[o] = m0; D[o + 1] = m1; D[o + 2] = m2; D[o + 3] = P[p] - m0 * a - m1 * b - m2 * c; D[o + 4] = m3; D[o + 5] = m4; D[o + 6] = m5; D[o + 7] = P[p + 1] - m3 * a - m4 * b - m5 * c; D[o + 8] = m6; D[o + 9] = m7; D[o + 10] = m8; D[o + 11] = P[p + 2] - m6 * a - m7 * b - m8 * c; }
  }
  draw(list: { l: Look; x: number; z: number }[], cam: THREE.PerspectiveCamera, high = 900) {
    this.locks.begin(cam, high);
    const n = [0, 0, 0], zoom = Math.tan((cam.fov * Math.PI) / 360) * 2.2; for (const { l, x, z } of list) { const d = Math.hypot(x - cam.position.x, cam.position.y - 1, z - cam.position.z) * zoom; let k = d < 11 ? 0 : d < 26 ? 1 : 2; if (this.low) k = d < 4 ? 0 : d < 17 ? 1 : 2; const L = this.lods[k], i = n[k]++; (L.a[0] as THREE.InstancedBufferAttribute).setXYZW(i, l.row, l.num, l.name, l.skin); const w = l.who, c = w.hairCol, e = w.iris; L.a[1].setXYZW(i, w.seed, l.shoe, l.team, l.sweat); L.a[2].setXYZW(i, w.hair ? 0.9 : 0.1, w.beard, l.band ? 1 : 0, l.sleeve ? 1 : 0); L.a[3].setXYZW(i, c.r, c.g, c.b, w.grey); L.a[4].setXYZW(i, e.r, e.g, e.b, 0); const F = l.face; L.a[5].setXYZW(i, F[0], F[1], F[2], F[3]); L.a[6].setXYZW(i, F[4], F[5], F[6], F[7]); this.locks.add(l.row, w, k, true, l.band, F[1]); } this.locks.end(); this.lods.forEach((L, k) => { L.g.instanceCount = n[k]; L.m.visible = n[k] > 0; for (const a of L.a) a.needsUpdate = true; }); this.bones.needsUpdate = true;
  }
}
