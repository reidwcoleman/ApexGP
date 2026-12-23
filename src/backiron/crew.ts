import * as THREE from 'three';
import { NB } from '../hardcount/motion.ts';
import { F_SKIN, Locks, People, V_BODY, V_HEAD, faceMaps, own, scatter, type Persona } from '../people/people.ts';
import { LONG } from './build.ts';
import type { Club, Player } from './teams.ts';
/**
 * Draws everybody on the floor in a few calls: three levels of one sculpted human, each player with his own face and build (people.ts), bent by
 * the bones in a texture and dressed in the shader: vest, number, name, trim, shoes, and the sweat that builds up as he tires.
 */
export interface Look { row: number; num: number; name: number; skin: number; who: Persona; /** eight numbers from mood.ts */ face: Float32Array; band: boolean; /** tights, sleeves, tape and ink: see WEAR */ wear: number; shoe: number; team: number; sweat: number }
export const MAXC = 40;
/** what he has on over his skin, packed in one number. legs: 0 bare 1 long tights 2 right to the shin 3 left 4 both to the shin 5 trousers; arms: 0 bare 1 left sleeve 2 right 3 both 4 short sleeves 5 long; cloth: 0 black 1 white 2 the kit's colour 3 grey; ink: 0 none to 3 */
export const wear = (legs: number, arms: number, cloth: number, ink: number) => legs + 8 * arms + 64 * cloth + 256 * ink;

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
float gone = 0.; if (vPart == 12. && iC.z < .5) gone = 1.;
// a thick beard stands off the face
if (vPart == 4. && iC.y > 1.5 && iC.y < 3.5 && vH.y > -.05) bp += bn * textureLod(uM1, vec2(atan(vH.x, vH.z) / 6.2831853 + .5, (vH.y + .05) / .29), 3.).b * (iC.y > 2.5 ? .0065 : .0022);
// trouser legs hang off the calf, and the shorts over them close in to make one leg of it
if (vPart == 1. && iE.w > 4.5 && mod(iE.w, 8.) > 4.5) { vec2 lc = vec2(sign(vR.x) * .108, -.040); bp.xz = mix(bp.xz, lc + (bp.xz - lc) * .74, smoothstep(.90, .68, vR.y)); }
if (vPart == 4. && iE.w > 4.5 && mod(iE.w, 8.) > 4.5 && vR.y < .87) bp += bn * (.004 + .020 * smoothstep(.62, .20, vR.y));
vec3 rp = gone > .5 ? vec3(0., 1.6, 0.) : bp;
`, SWAY = 'if (vPart == 1.) { vec3 sw = texelFetch(uBones, ivec2(72, int(iA.x + .5)), 0).xyz; float h = smoothstep(.90, .60, vR.y); transformed += sw * h * h * (.8 + .2 * sin(vR.x * 40. + vR.z * 30.)); } else if (vPart == 0.) { vec3 sw = texelFetch(uBones, ivec2(72, int(iA.x + .5)), 0).xyz; transformed += sw * .28 * smoothstep(1.35, 1.2, vR.y) * smoothstep(1.03, 1.12, vR.y); }';
const FRAG = /* glsl */ `
uniform sampler2D uDig, uNames, uWord, uN; uniform vec3 uJ[4], uNum[4], uTrim[4];
varying vec3 vR; varying vec3 vRN; varying float vPart; varying vec4 vA; varying vec4 vB; varying vec4 vC; varying vec4 vD; varying vec4 vE; varying vec2 vUv2;
float gLod;${F_SKIN}
vec2 digit(float n, vec2 q) { if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return vec2(0.); return textureLod(uDig, vec2((n + .06 + q.x * .88) / 10., q.y), gLod).rg; }
vec2 number(float n, vec2 q) { if (n < 9.5) return digit(n, vec2((q.x - .25) * 2., q.y)); return q.x < .5 ? digit(floor(n / 10.), vec2(q.x * 2., q.y)) : digit(mod(n, 10.), vec2(q.x * 2. - 1., q.y)); }
float band(float a, float b, float x) { float w = fwidth(x) + 1e-4; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
float hs(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const PAINT = /* glsl */ `
int T = int(vB.z + .5), P = int(vPart + .5); gLod = clamp(log2(max(length(dFdx(vR)), length(dFdy(vR))) * 1000. + 1e-4), 0., 6.); /* (picked by hand: at the edge of a number the automatic choice is wrong) */ vec3 nt = texture2D(uN, vUv2).xyz; float shade = P < 2 ? vUv2.x : nt.z, edge = P < 2 ? vUv2.y * .08 : 1., ro = .8, ax = abs(vR.x), sweat = vB.w, sheen = 0.; vec3 col = uJ[T];
if (P == 0) { float f = vRN.z; vec2 d = vec2(0.); float side = band(-.030, .030, vR.z + .040) * step(.09, ax) * step(vR.y, 1.27);
  if (f > .12) { d = number(vA.y, vec2((vR.x + .085) / .17, (vR.y - 1.115) / .165)); if (vR.y > 1.292 && vR.y < 1.342 && ax < .125) { float w = textureLod(uWord, vec2((float(T) + (vR.x + .125) / .25) * .5, (vR.y - 1.292) / .05), gLod + 1.).r; col = mix(col, uNum[T], smoothstep(.3, .6, w)); } }
  else if (f < -.12) { d = number(vA.y, vec2((.12 - vR.x) / .24, (vR.y - 1.075) / .23)); if (vR.y > 1.335 && vR.y < 1.382 && ax < .15) { float r = floor(vA.z / 4.), c = mod(vA.z, 4.); float t = textureLod(uNames, vec2((c + (.15 - vR.x) / .3) / 4., 1. - (r + 1. - (vR.y - 1.335) / .047) / 8.), gLod).r; col = mix(col, uNum[T], smoothstep(.3, .6, t)); } }
  col = mix(col, uTrim[T], side * .92); if (T < 2) { col = mix(col, uTrim[T], band(-1., .0135, edge) * step(1.1, vR.y)); col = mix(col, uNum[T] * .9, band(.0135, .0175, edge) * step(1.1, vR.y)); } col = mix(col, uTrim[T], smoothstep(.35, .65, d.y)); col = mix(col, uNum[T], smoothstep(.35, .65, d.x)); vec2 m = fract(vec2(vR.x + vR.z, vR.y) * 210.) - .5; float far = clamp(fwidth(vR.y) * 210., 0., 1.); shade *= 1. - .18 * smoothstep(.17, .07, dot(m, m)) * (1. - far); float wet = sweat * smoothstep(.45, .75, ns(vR * 14.) * .5 + .35 * smoothstep(1.05, 1.35, vR.y) + .25 * smoothstep(.1, .0, ax)); col *= 1. - .3 * wet; ro = .82 - .2 * wet; }
else if (P == 1) { float flare = .030 + .030 * smoothstep(.80, .60, vR.y), s = band(-flare, flare, vR.z + .040) * step(.10, ax); if (T < 2) { col = mix(col, uTrim[T], s); col = mix(col, uNum[T] * .9, (band(flare, flare + .005, vR.z + .040) + band(-flare - .005, -flare, vR.z + .040)) * step(.10, ax)); col = mix(col, uTrim[T], band(-1., .012, edge)); } if (vR.y > 1.0) shade *= .82 + .18 * abs(sin(vR.x * 260.)); vec2 m = fract(vec2(vR.x + vR.z, vR.y) * 260.) - .5; shade *= 1. - .10 * smoothstep(.17, .07, dot(m, m)) * (1. - clamp(fwidth(vR.y) * 260., 0., 1.)); ro = .72; sheen = .15; }
else if (P == 2) { col = mix(vec3(.86), uTrim[T], band(.235, .25, vR.y)); float rib = .5 + .5 * sin(atan(vR.z + .05, ax - .114) * 46.); shade *= .9 + .1 * rib; ro = .95; }
else if (P == 3) { float a = vB.y; vec3 b = a < .34 ? vec3(.88) : a < .62 ? vec3(.035) : uJ[T] * .9; vec3 c = a < .34 ? uJ[T] : uTrim[T]; float y = vR.y, z = vR.z; col = b; col = mix(col, c, smoothstep(.0, .01, z * .55 - y + .035) * step(.02, ax - .114) * .0 + band(.018, .05, y - z * .32 - .02) * step(z, .06)); col = mix(col, b * .55 + .05, band(.018, .034, abs(fract(z * 34.) - .5) * .06) * step(ax, .137) * step(.093, ax) * step(.045, y) * step(-.0, z) * .8); ro = .42; }
else if (P == 5) { col = mix(vec3(.85), uTrim[T], step(.7, fract(vB.y * 7.3)) * .9); if (vRN.y < -.6) col = vec3(.35, .24, .14); ro = .5; }
else if (P == 4) { col = skinAt(vec4(vC.x, vC.y, vA.w, vB.x), vD.rgb, sweat, ro); shade = .69;
  int W = int(vE.w + .5), legs = W & 7, arms = (W >> 3) & 7, cl = (W >> 6) & 3, ink = W >> 8; float y = vR.y, near = 1. - smoothstep(.002, .006, fwidth(y));
  // ink: line work and filled shapes on the arms, softened by the skin over it
  if (ink > 0 && vH.y < -.05) { float reach = ink == 1 ? step(.30, vR.x) * step(vR.x, .47) : ink == 2 ? step(.24, ax) * step(ax, .50) : step(.20, ax) * step(ax, .67); vec3 q = vR * vec3(26., 30., 30.) + vB.x * 50.; vec3 w = q + 1.6 * vec3(pn(q * .6), pn(q * .6 + 7.), pn(q * .6 + 19.)); float l = abs(pn(w) - .5), a = smoothstep(.055, .025, l) * .8 + smoothstep(.62, .70, pn(w * .55 + 3.)) * .75; a *= smoothstep(.30, .55, pn(vR * 9. + vB.x * 13.)); col = mix(col, col * vec3(.30, .33, .36) + .004, clamp(a, 0., .85) * reach); }
  vec3 k = cl == 0 ? vec3(.022) : cl == 1 ? vec3(.80) : cl == 2 ? uJ[T] : vec3(.30, .31, .33); if (y < .87 && legs == 5) k = vec3(.016, .017, .02); if (y > .87 && arms > 3 && T > 1) k = uJ[T]; float on = 0.; bool rt = vR.x < 0.;
  if (y < .87) { if (legs == 1 || legs == 5) on = 1.; else if ((legs == 2 && rt) || (legs == 3 && !rt) || legs == 4) on = smoothstep(.386, .392, y); }
  if (y > .87) { float collar = step(vH.y, -.062 + .075 * smoothstep(.065, .115, ax)); if (arms == 5) on = collar * step(ax, .705); else if (arms == 4) on = collar * step(ax, .385); else if ((arms & 1) == 1 && !rt || (arms & 2) == 2 && rt) on = band(.335, .690, ax); if (arms < 4 && on < .5) { float tape = fract(vB.x * 7.7); if (tape < .45) { bool one = tape < .15 ? rt : tape < .30 ? !rt : true; if (one) { float b = band(.655, .690, ax); col = mix(col, tape < .22 ? vec3(.82) : tape < .38 ? vec3(.03) : uTrim[T], b); ro = mix(ro, .92, b); gSkin *= 1. - b; } } } }
  if (on > .01) { float wv = .92 + .08 * sin(ax * 900.) * near; col = mix(col, k * wv, on); ro = mix(ro, .68, on); gSkin *= 1. - on; if (legs == 4 || legs == 2 || legs == 3) { float pad = smoothstep(.040, .030, abs(y - .555)) * step(y, .87); shade *= 1. - .25 * pad; } } }
else if (P == 9) { col = eyeAt(vE.rgb, vB.x, vA.w, ro); shade = .69; }
else { col = mix(vec3(.88), uTrim[T], step(.5, fract(vB.y * 3.1))); ro = .95; }
if (P >= 2) shade = clamp(shade * 1.45, 0., 1.); if (T > 1 && P == 3) col = vec3(.02); if (T > 1 && (P == 1 || (P == 0 && vR.y < 1.05))) col = vec3(.016, .017, .02); if (T > 1 && P == 2) col = vec3(.02); diffuseColor.rgb = col * mix(P < 2 ? .22 : .5, 1., shade);
`;
export class Crew {
  group = new THREE.Group(); data = new Float32Array((NB * 3 + 1) * 4 * MAXC); bones: THREE.DataTexture; u: Record<string, THREE.IUniform>; lods: { g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute[]; m: THREE.Mesh }[] = []; people: People; locks: Locks; rest: Float32Array; low: boolean;
  constructor(buf: ArrayBuffer, caps: ArrayBuffer, tex: { n: THREE.Texture }, face: Awaited<ReturnType<typeof faceMaps>>, rest: Float32Array, low: boolean) {
    this.rest = rest; this.low = low; this.bones = new THREE.DataTexture(this.data, NB * 3 + 1, MAXC, THREE.RGBAFormat, THREE.FloatType); const two = () => ({ value: [0, 1, 2, 3].map(() => new THREE.Color()) }); this.u = { uBones: { value: this.bones }, uDig: { value: digits() }, uNames: { value: null }, uWord: { value: null }, uN: { value: tex.n }, ...face, uJ: two(), uNum: two(), uTrim: two() };
    this.people = new People(buf, MAXC); this.locks = new Locks(caps, this.bones, this.people.chin, MAXC, low); this.group.add(this.locks.group);
    for (const l of this.people.levels) {
      const g = l.geo, mine = own(l), mat = low ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ envMapIntensity: 1, side: THREE.DoubleSide }), dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.dress(mat, low, false, mine); this.dress(dep, true, true, mine);
      const a = ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG'].map((k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dep; this.group.add(m); this.lods.push({ g, a, m });
    }
  }
  private dress(m: THREE.Material, plain: boolean, depth: boolean, mine: Record<string, THREE.IUniform>) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, mine); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT); if (depth) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', SKIN + 'vec3 transformed = (sk * vec4(rp, 1.)).xyz;' + SWAY); return; }
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', SKIN + 'vec3 objectNormal = normalize(mat3(sk) * bn);').replace('#include <begin_vertex>', 'vec3 transformed = (sk * vec4(rp, 1.)).xyz;' + SWAY); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', PAINT); if (plain) return;
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;').replace('#include <normal_fragment_maps>', `if (P == 4) normal = relief(-vViewPosition, normal, faceDirection); else if (P == 2 || P == 3 || P == 5 || P == 12) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv2), s1 = dFdy(vUv2); vec3 N = normal, a = cross(q1, N), b = cross(N, q0), tt = a * s0.x + b * s1.x, bb = a * s0.y + b * s1.y; float mx = max(dot(tt, tt), dot(bb, bb)), k = mx > 0. ? inversesqrt(mx) : 0.; vec2 e = nt.xy * 2. - 1.; normal = normalize(tt * k * e.x + bb * k * e.y + N * sqrt(max(.05, 1. - dot(e, e)))); }`)
        // light goes a little way into skin and comes out red
        .replace('#include <lights_physical_pars_fragment>', scatter(THREE.ShaderChunk.lights_physical_pars_fragment));
    }; m.customProgramCacheKey = () => `bi-crew-${plain}-${depth}`;
  }
  kits(clubs: [Club, Club], men: Player[]) { clubs.forEach((c, i) => { const U = this.u, set = (k: string, v: string) => (U[k].value as THREE.Color[])[i].set(v); set('uJ', i ? c.away : c.c1); set('uNum', i ? c.c1 : c.c3); set('uTrim', c.c2); }); { const U = this.u, set = (k: string, i: number, v: string) => (U[k].value as THREE.Color[])[i].set(v); set('uJ', 2, '#8b9095'); set('uNum', 2, '#101113'); set('uTrim', 2, '#101113'); set('uJ', 3, '#15171c'); set('uNum', 3, '#15171c'); set('uTrim', 3, '#22252c'); } this.u.uNames.value?.dispose?.(); this.u.uWord.value?.dispose?.(); this.u.uNames.value = names(men); this.u.uWord.value = words(clubs); }
  /** a body's bones into its row: turn and place in the world, less the rest place */
  bone(row: number, P: Float32Array, G: Float32Array, sc: number, dt = 1 / 60) {
    const D = this.data, R = this.rest, w0 = NB * 12 + 4; for (let i = 0; i < NB; i++) { const q = i * 4, x = G[q], y = G[q + 1], z = G[q + 2], w = G[q + 3], o = row * w0 + i * 12, p = i * 3, a = R[p], b = R[p + 1], c = R[p + 2], h = i === 5 ? LONG.head : i === 4 ? LONG.neck : 1, sx = sc * h * (i === 7 || i === 8 || i === 12 || i === 13 ? LONG.arm : 1), sy = sc * h * (i === 16 || i === 17 || i === 20 || i === 21 ? LONG.leg : 1), sz = sc * h, m0 = (1 - 2 * (y * y + z * z)) * sx, m1 = 2 * (x * y - z * w) * sy, m2 = 2 * (x * z + y * w) * sz, m3 = 2 * (x * y + z * w) * sx, m4 = (1 - 2 * (x * x + z * z)) * sy, m5 = 2 * (y * z - x * w) * sz, m6 = 2 * (x * z - y * w) * sx, m7 = 2 * (y * z + x * w) * sy, m8 = (1 - 2 * (x * x + y * y)) * sz; D[o] = m0; D[o + 1] = m1; D[o + 2] = m2; D[o + 3] = P[p] - m0 * a - m1 * b - m2 * c; D[o + 4] = m3; D[o + 5] = m4; D[o + 6] = m5; D[o + 7] = P[p + 1] - m3 * a - m4 * b - m5 * c; D[o + 8] = m6; D[o + 9] = m7; D[o + 10] = m8; D[o + 11] = P[p + 2] - m6 * a - m7 * b - m8 * c; }
    // loose cloth is late: it swings behind the hips and settles
    if (dt > 0) { const S = this.sway, o = row * 9, e = row * w0 + NB * 12, d = Math.min(dt, 0.04); for (let k = 0; k < 3; k++) { let v = (P[k] - S[o + k]) / d; if (Math.abs(v) > 14) v = S[o + 3 + k]; const a = Math.max(-45, Math.min(45, (v - S[o + 3 + k]) / d)); S[o + k] = P[k]; S[o + 3 + k] += (v - S[o + 3 + k]) * 0.5; let sv = S[o + 6 + k]; const s = D[e + k]; sv += (-a * (k === 1 ? 0.25 : 0.55) - v * (k === 1 ? 0.6 : 2.6) - s * 130 - sv * 13) * d; S[o + 6 + k] = sv; const lim = k === 1 ? 0.03 : 0.055; D[e + k] = Math.max(-lim, Math.min(lim, s + sv * d)); } }
  }
  private sway = new Float32Array(MAXC * 9);
  draw(list: { l: Look; x: number; z: number; /** not in the game: drawn simply unless the camera is right on him */ far?: boolean }[], cam: THREE.PerspectiveCamera, high = 900) {
    this.locks.begin(cam, high);
    const n = [0, 0, 0], zoom = Math.tan((cam.fov * Math.PI) / 360) * 2.2; for (const { l, x, z, far } of list) { const d = Math.hypot(x - cam.position.x, cam.position.y - 1, z - cam.position.z) * zoom; let k = d < 6.2 ? 0 : d < 26 ? 1 : 2; if (this.low) k = d < 4 ? 0 : d < 12 ? 1 : 2; if (far) k = d < 2.2 ? 0 : d < (this.low ? 4.5 : 9.5) ? 1 : 2; const L = this.lods[k], i = n[k]++; (L.a[0] as THREE.InstancedBufferAttribute).setXYZW(i, l.row, l.num, l.name, l.skin); const w = l.who, c = w.hairCol, e = w.iris; L.a[1].setXYZW(i, w.seed, l.shoe, l.team, l.sweat); L.a[2].setXYZW(i, w.hair ? 0.9 : 0.1, w.beard, l.band ? 1 : 0, 0); L.a[3].setXYZW(i, c.r, c.g, c.b, w.grey); L.a[4].setXYZW(i, e.r, e.g, e.b, l.wear); const F = l.face; L.a[5].setXYZW(i, F[0], F[1], F[2], F[3]); L.a[6].setXYZW(i, F[4], F[5], F[6], F[7]); this.locks.add(l.row, w, k, true, l.band, F[1]); } this.locks.end(); this.lods.forEach((L, k) => { L.g.instanceCount = n[k]; L.m.visible = n[k] > 0; for (const a of L.a) a.needsUpdate = true; }); this.bones.needsUpdate = true;
  }
}
