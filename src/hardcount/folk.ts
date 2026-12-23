import * as THREE from 'three';
import { NB } from './motion.ts';
import type { Club, Player } from './teams.ts';
/**
 * Draws every player in a few calls: three levels of the Blender-built body, bent by the bones in a texture, dressed in the shader from
 * where each point sits on the body (numbers, names, stripes, logos), and dirtied by the falls he's actually had.
 */
export interface Look { /** how far each hand is shut: 0 flat, 1 a fist */ gl?: number; gr?: number; row: number; team: number; num: number; name: number; skin: number; bulk: number; visor: number; dirt: number; sleeve: number; side?: number }
export const MAXF = 72; const ROW = NB * 3 + 1;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = (h: string) => new THREE.Color(h);
/** the clubs' marks, drawn: 1 unit square, facing right */
export function mark(g: CanvasRenderingContext2D, id: string, x: number, y: number, s: number, a: string, b: string) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round'; g.lineCap = 'round'; const p = (pts: number[][], close = true) => { g.beginPath(); pts.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); if (close) g.closePath(); }; const both = (w = 0.05) => { g.fillStyle = a; g.fill(); g.strokeStyle = b; g.lineWidth = w; g.stroke(); };
  if (id === 'tree') { for (const [t, w, h] of [[-0.46, 0.2, 0.34], [-0.24, 0.31, 0.38], [0.02, 0.4, 0.36]]) { p([[0, t], [w, t + h], [-w, t + h]]); both(0.045); } p([[-0.07, 0.38], [0.07, 0.38], [0.07, 0.5], [-0.07, 0.5]]); g.fillStyle = b; g.fill(); }
  else if (id === 'prow') { p([[0.5, -0.32], [0.18, 0.3], [-0.42, 0.3], [-0.5, -0.02], [-0.1, -0.06]]); both(); p([[-0.5, 0.42], [-0.3, 0.34], [-0.1, 0.42], [0.1, 0.34], [0.3, 0.42], [0.46, 0.34]], false); g.lineWidth = 0.07; g.strokeStyle = a; g.stroke(); p([[0.3, -0.02], [0.02, 0.04], [-0.3, 0.04]], false); g.strokeStyle = b; g.lineWidth = 0.05; g.stroke(); }
  else if (id === 'heron') { g.beginPath(); g.moveTo(0.5, -0.3); g.lineTo(0.16, -0.36); g.bezierCurveTo(-0.1, -0.5, -0.2, -0.2, 0.0, -0.04); g.bezierCurveTo(0.1, 0.05, 0.0, 0.1, -0.12, 0.08); g.bezierCurveTo(-0.3, 0.05, -0.42, 0.2, -0.5, 0.42); g.bezierCurveTo(-0.2, 0.36, 0.2, 0.42, 0.2, 0.06); g.bezierCurveTo(0.2, -0.08, 0.06, -0.14, 0.08, -0.22); g.closePath(); both(); g.fillStyle = b; g.beginPath(); g.arc(0.08, -0.31, 0.035, 0, 7); g.fill(); }
  else if (id === 'horns') { g.beginPath(); g.moveTo(-0.5, -0.32); g.bezierCurveTo(-0.46, 0.0, -0.3, 0.06, -0.14, 0.04); g.lineTo(-0.1, 0.4); g.lineTo(0, 0.48); g.lineTo(0.1, 0.4); g.lineTo(0.14, 0.04); g.bezierCurveTo(0.3, 0.06, 0.46, 0.0, 0.5, -0.32); g.bezierCurveTo(0.38, -0.16, 0.24, -0.14, 0.12, -0.14); g.lineTo(-0.12, -0.14); g.bezierCurveTo(-0.24, -0.14, -0.38, -0.16, -0.5, -0.32); g.closePath(); both(); }
  else if (id === 'horn') { p([[-0.5, -0.1], [0.0, -0.13], [0.4, -0.42], [0.4, 0.42], [0.0, 0.13], [-0.5, 0.1]]); both(); for (const q of [-0.3, 0, 0.3]) { p([[0.5, q * 0.7], [0.66, q]], false); g.strokeStyle = a; g.lineWidth = 0.07; g.stroke(); } }
  else if (id === 'comet') { g.beginPath(); g.moveTo(-0.55, 0.28); g.quadraticCurveTo(-0.1, 0.12, 0.14, -0.3); g.quadraticCurveTo(-0.16, -0.12, -0.5, -0.06); g.quadraticCurveTo(-0.1, 0.0, -0.55, 0.28); g.closePath(); both(0.04); g.beginPath(); g.arc(0.24, -0.1, 0.24, 0, 7); both(); }
  else if (id === 'flame') { g.beginPath(); g.moveTo(0.0, 0.48); g.bezierCurveTo(-0.5, 0.42, -0.42, 0.0, -0.18, -0.16); g.bezierCurveTo(-0.16, -0.02, -0.08, 0.0, -0.04, -0.02); g.bezierCurveTo(-0.12, -0.26, 0.02, -0.42, 0.14, -0.52); g.bezierCurveTo(0.1, -0.24, 0.42, -0.1, 0.36, 0.18); g.bezierCurveTo(0.33, 0.36, 0.2, 0.46, 0, 0.48); g.closePath(); both(); }
  else { g.rotate(0.6); p([[-0.05, -0.36], [0.05, -0.36], [0.05, 0.52], [-0.05, 0.52]]); both(0.04); g.beginPath(); g.moveTo(0.05, -0.34); g.quadraticCurveTo(0.4, -0.46, 0.44, -0.2); g.quadraticCurveTo(0.44, 0.02, 0.05, -0.06); g.closePath(); both(0.04); }
  g.restore();
}
function digits() { const c = mk(1280, 192), g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 192); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) { g.save(); g.translate(i * 128 + 64, 102); g.scale(0.92, 1); g.font = '900 190px "Arial Narrow", "Barlow Condensed", Impact, sans-serif'; g.lineJoin = 'miter'; g.lineWidth = 17; g.strokeStyle = '#0f0'; g.strokeText(String(i), 0, 0, 112); g.fillStyle = '#ff0'; g.fillText(String(i), 0, 0, 112); g.restore(); } const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
function names(men: Player[]) { const c = mk(1024, 1024), g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 38px "Barlow Condensed", "Arial Narrow", sans-serif'; men.forEach((p, i) => g.fillText(p.name.toUpperCase().split('').join('\u200a'), 128 + 256 * (i % 4), 32 + 64 * Math.floor(i / 4), 246)); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
function marks(clubs: Club[]) { const c = mk(512, 256), g = c.getContext('2d')!; clubs.forEach((k, i) => mark(g, k.mark, 128 + i * 256, 128, 205, i === 0 || true ? (k.helmet === '#e9eef2' || k.helmet === '#cfd5d6' ? k.c1 : k.c2 === '#1d1a1a' ? k.c1 : k.id === 'boi' ? '#f1ede4' : k.c2) : k.c2, k.id === 'boi' ? k.c1 : k.helmet === '#e9eef2' ? k.c2 : k.c3)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const VERT = /* glsl */ `
attribute vec4 aP; attribute vec4 aN; attribute vec4 aB; attribute vec4 aW; attribute vec4 iA; attribute vec4 iB;
uniform sampler2D uBones; varying vec3 vR; varying vec3 vRN; varying float vPart; varying vec4 vA; varying vec4 vB; varying vec2 vUv2;
mat4 boneAt(float b, float r) { int y = int(r); int x = int(b) * 3; vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }
`;
const SKIN = /* glsl */ `
vec4 hnd = texelFetch(uBones, ivec2(${NB * 3}, int(iA.x)), 0); vec3 rp = aP.xyz, rn = aN.xyz / 127.;
// fingers: bent joint by joint in the rest pose, the little finger a bit further; the thumb comes across the palm
if ((aN.w == 5. || aN.w == 4.) && abs(rp.x) > .74) { float s = sign(rp.x), c = s > 0. ? hnd.x : hnd.y, zz = -rp.z; vec3 q = vec3(rp.x * s, rp.y, rp.z), m = vec3(rn.x * s, rn.y, rn.z); float th = smoothstep(1.437, 1.423, q.y) * smoothstep(.055, .035, zz);
  float k1 = .823 - 7.6 * pow(max(0., zz - .05), 2.), more = 1. + (zz - .05) * 5.; for (int i = 0; i < 3; i++) { float k = i == 0 ? k1 + .066 : i == 1 ? k1 + .035 : k1, w = smoothstep(k - .007, k + .007, rp.x * s) * (1. - th), an = w * c * more * (i == 0 ? .8 : i == 1 ? 1.45 : 1.2), ca = cos(an), sa = sin(an); vec2 d = vec2(q.x - k, q.y - 1.446); q.xy = vec2(k + d.x * ca + d.y * sa, 1.446 - d.x * sa + d.y * ca); m.xy = vec2(m.x * ca + m.y * sa, -m.x * sa + m.y * ca); }
  { float an = th * smoothstep(.742, .775, rp.x * s) * (.25 + c * .75), ca = cos(an), sa = sin(an); vec2 d = vec2(q.y - 1.43, q.z + .026); q.yz = vec2(1.43 + d.x * ca - d.y * sa * .9, -.026 + d.x * sa * .55 + d.y * ca); m.yz = vec2(m.y * ca - m.z * sa, m.y * sa + m.z * ca); }
  rp = vec3(q.x * s, q.yz); rn = vec3(m.x * s, m.yz); }
vPart = aN.w; vR = aP.xyz; vRN = aN.xyz / 127.; vA = iA; vB = iB; vUv2 = uv;
mat4 sk = boneAt(aB.x, iA.x) * aW.x + boneAt(aB.y, iA.x) * aW.y + boneAt(aB.z, iA.x) * aW.z + boneAt(aB.w, iA.x) * aW.w;
float bulk = iB.x; vec3 fat = vec3(0.); { float soft = vPart < 1.5 || vPart == 12. ? 1. : vPart < 2.5 ? .7 : vPart == 4. && vR.y < 1.6 ? .6 : 0.; float mid = smoothstep(.93, 1.1, vR.y) * smoothstep(1.42, 1.2, vR.y); fat = vRN * soft * bulk * (.011 + .058 * mid * smoothstep(-.3, .6, vRN.z + .4 * (1. - abs(vRN.z))) + .012 * smoothstep(.55, .9, vR.y) * smoothstep(1.25, 1., vR.y)); }
bool ref = iB.z > 1.5; if (ref && vPart == 0.) { float up = smoothstep(1.28, 1.44, vR.y); fat = -vRN * (.012 + .022 * up) - vec3(0., .02 * smoothstep(.12, .3, abs(vR.x)), 0.); }
if (vPart == 12.) { sk = boneAt(0., iA.x); fat = vRN * (bulk * .016 - .0085); }
if (ref ? (vPart > 5.5 && vPart < 9.5) : (vPart == 13. || vPart == 14.)) fat = -aP.xyz + vec3(0., 1.6, 0.);
if (vPart == 9. && iB.y < .5) fat = -aP.xyz + vec3(0., 1.7, 0.);
`;
const FRAG = /* glsl */ `
uniform sampler2D uDig, uNames, uMark, uN, uC; uniform vec3 uJ[4], uNum[4], uOut[4], uPant[4], uHel[4], uMask[4], uSock[4], uTrim[4]; uniform float uWet; uniform vec2 uEye;
varying vec3 vR; varying vec3 vRN; varying float vPart; varying vec4 vA; varying vec4 vB; varying vec2 vUv2;
float hsh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hsh(i), hsh(i + vec3(1,0,0)), f.x), mix(hsh(i + vec3(0,1,0)), hsh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hsh(i + vec3(0,0,1)), hsh(i + vec3(1,0,1)), f.x), mix(hsh(i + vec3(0,1,1)), hsh(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec2 gx, gy; // slopes taken before any branch, so there are no stray lines at the edges of the numbers
vec2 digit(float n, vec2 q) { if (q.x < .01 || q.x > .99 || q.y < .02 || q.y > .98) return vec2(0.); return textureGrad(uDig, vec2((n + .06 + q.x * .88) / 10., q.y), gx, gy).rg; }
vec2 number(float n, vec2 q) { if (n < 9.5) return digit(n, vec2((q.x - .25) * 2., q.y)); return q.x < .5 ? digit(floor(n / 10.), vec2(q.x * 2. , q.y)) : digit(mod(n, 10.), vec2(q.x * 2. - 1., q.y)); }
float band(float a, float b, float x) { float w = fwidth(x) + 1e-4; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
`;
const PAINT = /* glsl */ `
int T = int(vB.z + .5), P = int(vPart + .5); vec3 nt = texture2D(uN, vUv2).xyz; float shade = nt.z; vec3 col = uJ[T]; float ro = .78, me = 0.;
vec3 weave = vec3(1.); float ax = abs(vR.x);
if (P == 0) { col = uJ[T]; float front = vRN.z; float n = vA.y;
  // the big numbers, the ones on the shoulders, the name
  vec2 q = front > 0. ? vec2((vR.x + .135) / .27, (vR.y - 1.135) / .235) : vec2((.15 - vR.x) / .30, (vR.y - 1.05) / .27); gx = dFdx(vR.xy); gy = dFdy(vR.xy); gx *= vec2(.65, 3.7); gy *= vec2(.65, 3.7); vec2 d = ax < .16 ? number(n, vec2(front > 0. ? q.x : q.x, q.y)) : vec2(0.);
  if (abs(front) < .12) d = vec2(0.); float s = step(.2, vRN.y) * step(.235, ax) * step(ax, .335); vec2 qs = vec2(vR.x > 0. ? (.02 + vR.z + .045) / .125 : 1. - (.02 + vR.z + .045) / .125, vR.x > 0. ? 1. - (ax - .24) / .088 : 1. - (ax - .24) / .088); if (s > .5) { gx = vec2(dFdx(vR.z), dFdx(vR.x)) * vec2(1.5, 11.); gy = vec2(dFdy(vR.z), dFdy(vR.x)) * vec2(1.5, 11.); d = max(d, number(n, vec2(1. - qs.x, qs.y))); }
  col = mix(col, uOut[T], smoothstep(.35, .65, d.y)); col = mix(col, uNum[T], smoothstep(.35, .65, d.x));
  if (front < 0. && vR.y > 1.332 && vR.y < 1.386 && ax < .17) { vec2 u = vec2((.17 - vR.x) / .34, (vR.y - 1.332) / .054); float r = floor(vA.z / 4.), c = mod(vA.z, 4.); float t = textureGrad(uNames, vec2((c + u.x) / 4., 1. - (r + 1. - u.y) / 16.), dFdx(vR.xy) * vec2(.73, 1.16), dFdy(vR.xy) * vec2(.73, 1.16)).r; col = mix(col, uNum[T], smoothstep(.3, .6, t)); }
  if (T == 2) { col = mix(vec3(.02), vec3(.86), step(.5, fract(vR.x * 13.5 + .25))); if (front < 0. && ax < .075 && abs(vR.y - 1.24) < .08) col = vec3(.03); } else col = mix(col, uTrim[T], band(.338, .352, ax) + band(.359, .3705, ax)); col = mix(col, uTrim[T], step(length(vec2(vR.x / .1, (vR.z + .032) / .11)), 1.04) * step(1.46, vR.y) * (T == 2 ? 0. : 1.));
  // mesh cloth
  vec2 m = fract(vec2(vR.x + vR.z, vR.y) * 230.) - .5; float far = clamp(fwidth(vR.y) * 230., 0., 1.); shade *= 1. - .16 * smoothstep(.16, .06, dot(m, m)) * (1. - far); ro = .82; }
else if (P == 1) { col = uPant[T]; float side = atan(vR.z + .0361, ax - .1141 + 1e-5); col = mix(col, uTrim[T], band(-.17, .17, side) * step(.114, ax)); col = mix(col, uJ[T], band(-.085, .085, side) * step(.114, ax)); if (T == 2) col = vec3(.016); ro = .58; }
else if (P == 2) { col = uSock[T]; col = mix(col, uTrim[T], band(.36, .385, vR.y) + band(.40, .425, vR.y)); if (T == 2) col = vec3(.016); ro = .9; }
else if (P == 3) { col = mix(vec3(.028), vec3(.82), step(.5, fract(vA.w * 7.3))); col = mix(col, uTrim[T], band(.03, .05, vR.z + .3 * vR.y) * .9); ro = .38; }
else if (P == 10) { col = vec3(.75); ro = .5; }
else if (P == 4) { vec3 sk = texture2D(uC, vUv2).rgb; float tone = vA.w; vec3 tint = mix(vec3(1.02, .98, .95), vec3(.40, .265, .19), smoothstep(.25, .95, tone)); tint = mix(tint, vec3(.62, .46, .36), smoothstep(.0, .5, 1. - abs(tone - .5) * 2.) * .8); col = sk * tint; ro = .6 + .12 * ns(vR * 70.) - .2 * uWet; if (ax > .45 && ax < .52 && fract(vA.w * 13.) > .55) { col = vec3(.9); ro = .9; } if (vR.y > 1.69 && vR.z > .06) col *= .9; }
else if (P == 5) { col = mix(uTrim[T], vec3(.9), step(.6, fract(vA.w * 3.7))); col = mix(col, vec3(.05), step(.35, -vRN.y) * .8); ro = .55; if (T == 2) { col = mix(vec3(.62, .42, .31), vec3(.17, .1, .07), smoothstep(.2, .9, vA.w)); ro = .65; } }
else if (P == 6) { col = uHel[T]; float z = -(vR.z); vec2 u = vec2((vR.x > 0. ? 1. : -1.) * vR.z + .0, vR.y - 1.742); vec2 lq = vec2(u.x / .135 + .5, u.y / .115 + .5); if (ax > .06 && lq.x > 0. && lq.x < 1. && lq.y > 0. && lq.y < 1. && T < 2) { vec4 mk = texture2D(uMark, vec2((float(T) + (vR.x > 0. ? lq.x : lq.x)) / 2., lq.y)); col = mix(col, mk.rgb, mk.a); } float up = step(1.755, vR.y); col = mix(col, uTrim[T], band(-.017, .017, vR.x) * up); col = mix(col, uNum[T], band(-.0075, .0075, vR.x) * up); ro = .16; shade = mix(shade, 1., .35); }
else if (P == 7) { col = uMask[T]; ro = .32; me = .25; }
else if (P == 8) { col = vec3(.86); ro = .6; }
else if (P == 9) { col = vec3(.012, .014, .02); ro = .06; me = .4; }
else if (P == 11) { col = vec3(.03); }
else if (P == 12) { col = mix(uTrim[T] * .35, vec3(.02), .8); if (vR.z > 0. && ax < .024) { col = vec3(.55); me = .8; ro = .3; } else ro = .45; }
else if (P == 13) { col = vR.z > .1 && vR.y < 1.745 ? vec3(.8) : vec3(.86); col *= 1. - .5 * band(-.0015, .0015, vR.x) * step(1.75, vR.y); ro = .85; }
else if (P == 14) { float hr = step(1.63, vR.y); col = mix(mix(vec3(.55, .36, .26), vec3(.17, .1, .07), vA.w), vec3(.035, .025, .02), hr); ro = .8; }
else if (P == 15) { vec2 e = vec2(ax - uEye.x, vR.y - uEye.y); float d = length(e); col = mix(vec3(.035, .02, .012), vec3(.78, .76, .74), smoothstep(.0052, .0062, d)); col *= .55; ro = .12; }
// falls leave their mark: green and brown, on what touches the grass
if (P != 9) { float dirt = vB.w; vec3 sp = vR * vec3(17., 13., 17.) + vA.y; float k = ns(sp) * .6 + ns(sp * 2.7) * .4, low = P == 1 ? smoothstep(.2, .0, abs(vR.y - .53)) * .5 + .15 : P == 2 || P == 3 ? .3 : P == 0 ? .1 + .25 * smoothstep(1.2, .95, vR.y) : P == 5 ? .2 : 0.; float a = smoothstep(.78 - dirt * .55 - low * dirt, .92 - dirt * .25, k) * step(.001, dirt); vec3 mud = mix(vec3(.10, .15, .035), vec3(.13, .085, .045), ns(sp * .5 + 7.)); col = mix(col, mud * (.6 + .5 * k), a * (P == 6 || P == 7 ? .35 : .8)); ro = mix(ro, .95, a); }
col *= mix(1., .86, uWet * (P < 3 ? 1. : 0.)); ro = mix(ro, ro * .62, uWet); shade = clamp(shade * 1.5, 0., 1.);
diffuseColor.rgb = col * mix(.5, 1., shade);
`;
export class Folk {
  group = new THREE.Group(); bones: THREE.DataTexture; data: Float32Array; lods: { g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute; m: THREE.Mesh }[] = []; u: Record<string, THREE.IUniform>; near = 13; mid = 34; low: boolean; rest: Float32Array;
  constructor(buf: ArrayBuffer, tex: { n: THREE.Texture; c: THREE.Texture }, rest: Float32Array, low: boolean) {
    this.low = low; this.rest = rest; this.data = new Float32Array(ROW * 4 * MAXF); this.bones = new THREE.DataTexture(this.data, ROW, MAXF, THREE.RGBAFormat, THREE.FloatType); this.bones.needsUpdate = true; const v3 = () => [0, 1, 2, 3].map(() => new THREE.Color());
    this.u = { uBones: { value: this.bones }, uDig: { value: digits() }, uNames: { value: null }, uMark: { value: null }, uN: { value: tex.n }, uC: { value: tex.c }, uWet: { value: 0 }, uEye: { value: new THREE.Vector2(0.0335, 1.6985) }, uJ: { value: v3() }, uNum: { value: v3() }, uOut: { value: v3() }, uPant: { value: v3() }, uHel: { value: v3() }, uMask: { value: v3() }, uSock: { value: v3() }, uTrim: { value: v3() } };
    const jl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), base = 4 + jl; const mat = low ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ envMapIntensity: 1 }); this.dress(mat, low); const dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.dress(dep, true, true);
    let zero = 0; for (const l of H.lods) { const g = new THREE.InstancedBufferGeometry(), at = <T extends ArrayBufferView>(C: new (b: ArrayBuffer, o: number, n: number) => T, k: string) => { const [o, n] = l[k]; return new C(buf, base + o, n); }; const p = at(Int16Array, 'p'), n = p.length / 3, fp = new Float32Array(p.length); for (let i = 0; i < p.length; i++) fp[i] = p[i] / 16000; const nn = at(Int8Array, 'n'), fn = new Float32Array(n * 3); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) fn[i * 3 + k] = nn[i * 4 + k] / 127; if (Math.hypot(fn[i * 3], fn[i * 3 + 1], fn[i * 3 + 2]) < 0.2) { zero++; fn[i * 3 + 1] = 1; } }
      g.setAttribute('position', new THREE.BufferAttribute(fp, 3)); g.setAttribute('normal', new THREE.BufferAttribute(fn, 3)); const p4 = new Float32Array(n * 4); for (let i = 0; i < n; i++) p4.set(fp.subarray(i * 3, i * 3 + 3), i * 4); g.setAttribute('aP', new THREE.BufferAttribute(p4, 4)); g.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(nn), 4)); g.setAttribute('uv', new THREE.BufferAttribute(at(Uint16Array, 'uv'), 2, true)); g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(at(Uint8Array, 'b')), 4)); g.setAttribute('aW', new THREE.BufferAttribute(at(Uint8Array, 'w'), 4, true)); g.setIndex(new THREE.BufferAttribute(at(Uint16Array, 'i'), 1));
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dep; this.group.add(m); this.lods.push({ g, a, b, m }); }
  }
  private dress(m: THREE.Material, plain: boolean, depth = false) {
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT);
      if (depth) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', SKIN + 'vec3 transformed = (sk * vec4(rp + fat, 1.)).xyz;'); return; }
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', SKIN + 'vec3 objectNormal = normalize(mat3(sk) * rn);').replace('#include <begin_vertex>', 'vec3 transformed = (sk * vec4(rp + fat, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', PAINT);
      if (!plain) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = me;').replace('#include <normal_fragment_maps>', `{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv2), s1 = dFdy(vUv2); vec3 N = normal, a = cross(q1, N), b = cross(N, q0); vec3 tt = a * s0.x + b * s1.x, bb = a * s0.y + b * s1.y; float mx = max(dot(tt, tt), dot(bb, bb)); float k = mx > 0. ? inversesqrt(mx) : 0.; vec2 e = (nt.xy * 2. - 1.) * (P == 4 ? .75 : P == 0 ? 1.55 : 1.3); normal = normalize(tt * k * e.x + bb * k * e.y + N * sqrt(max(.05, 1. - dot(e, e)))); }`);
    }; m.customProgramCacheKey = () => 'hcfolk' + plain + depth;
  }
  /** dress the two teams: home in colours, the visitors in white */
  kits(clubs: [Club, Club], men: [Player[], Player[]], home: number) {
    clubs.forEach((c, i) => { const h = i === home, U = this.u, set = (k: string, v: string) => (U[k].value as THREE.Color[])[i].copy(rgb(v)); const lum = (x: string) => { const q = rgb(x); return q.r * 0.3 + q.g * 0.6 + q.b * 0.1; }; set('uJ', h ? c.c1 : c.away); const num = h ? (lum(c.c2) > 0.3 || c.id === 'boi' ? (c.id === 'boi' ? '#f1ede4' : c.c3) : c.c3) : c.c1; set('uNum', num); set('uOut', c.c2); set('uTrim', c.c2); set('uPant', h ? c.pants : lum(c.pants) > 0.35 ? c.pants : c.pants); set('uHel', c.helmet); set('uMask', c.mask); set('uSock', h ? c.c1 : '#f2f2f0'); (U.uJ.value as THREE.Color[])[i + 2].copy((U.uJ.value as THREE.Color[])[i]); for (const k of ['uNum', 'uOut', 'uTrim', 'uPant', 'uHel', 'uMask', 'uSock']) (U[k].value as THREE.Color[])[i + 2].copy((U[k].value as THREE.Color[])[i]); });
    this.u.uNames.value?.dispose?.(); this.u.uMark.value?.dispose?.(); this.u.uNames.value = names([...men[0], ...men[1]]); this.u.uMark.value = marks(clubs);
  }
  /** a body's bones into its row: world turn and place, less the rest place */
  bone(row: number, P: Float32Array, G: Float32Array, sc: number, po = 0, go = 0) {
    const D = this.data, R = this.rest; for (let i = 0; i < NB; i++) { const q = go + i * 4, x = G[q], y = G[q + 1], z = G[q + 2], w = G[q + 3], o = (row * ROW + i * 3) * 4, rx = R[i * 3], ry = R[i * 3 + 1], rz = R[i * 3 + 2]; const m0 = (1 - 2 * (y * y + z * z)) * sc, m1 = 2 * (x * y - z * w) * sc, m2 = 2 * (x * z + y * w) * sc, m3 = 2 * (x * y + z * w) * sc, m4 = (1 - 2 * (x * x + z * z)) * sc, m5 = 2 * (y * z - x * w) * sc, m6 = 2 * (x * z - y * w) * sc, m7 = 2 * (y * z + x * w) * sc, m8 = (1 - 2 * (x * x + y * y)) * sc; const p = po + i * 3; D[o] = m0; D[o + 1] = m1; D[o + 2] = m2; D[o + 3] = P[p] - m0 * rx - m1 * ry - m2 * rz; D[o + 4] = m3; D[o + 5] = m4; D[o + 6] = m5; D[o + 7] = P[p + 1] - m3 * rx - m4 * ry - m5 * rz; D[o + 8] = m6; D[o + 9] = m7; D[o + 10] = m8; D[o + 11] = P[p + 2] - m6 * rx - m7 * ry - m8 * rz; }
  }
  /** who's drawn this frame, and how finely */
  draw(list: { look: Look; x: number; z: number }[], cam: THREE.PerspectiveCamera) {
    const n = [0, 0, 0], z = 1 / Math.tan((cam.fov * Math.PI) / 360) / 2.6; for (const { look: l, x, z: zz } of list) { const d = Math.hypot(x - cam.position.x, zz - cam.position.z, cam.position.y - 1) / z; let k = d < this.near ? 0 : d < this.mid ? 1 : 2; if (this.low && k < 1) k = d < this.near * 0.35 ? 0 : 1; const L = this.lods[k], i = n[k]++ * 4, a = L.a.array as Float32Array, b = L.b.array as Float32Array; { const h = (l.row * ROW + NB * 3) * 4; this.data[h] = l.gl ?? 0.32; this.data[h + 1] = l.gr ?? 0.32; } a[i] = l.row; a[i + 1] = l.num; a[i + 2] = l.name; a[i + 3] = l.skin; b[i] = l.bulk; b[i + 1] = l.visor; b[i + 2] = l.team; b[i + 3] = l.dirt; }
    this.lods.forEach((L, k) => { L.g.instanceCount = n[k]; L.m.visible = n[k] > 0; L.a.needsUpdate = L.b.needsUpdate = true; }); this.bones.needsUpdate = true;
  }
}
export function restOf(off: Float32Array, par: number[]) { const R = new Float32Array(NB * 3); for (let i = 0; i < NB; i++) for (let k = 0; k < 3; k++) R[i * 3 + k] = off[i * 3 + k] + (par[i] >= 0 ? R[par[i] * 3 + k] : 0); return R; }
