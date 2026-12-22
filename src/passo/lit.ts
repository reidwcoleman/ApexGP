import * as THREE from 'three';
import { HALF } from './world';
import { LEAN } from './lean';
/** the light everything stands in: one set of uniforms, one set of functions, every material in the game */
export const U = {
  uTime: { value: 0 }, uSunD: { value: new THREE.Vector3(0.4, 0.75, 0.3).normalize() }, uSunC: { value: new THREE.Color() }, uSkyZ: { value: new THREE.Color() }, uSkyH: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() },
  uFogC: { value: new THREE.Color() }, uFog: { value: new THREE.Vector4(0.003, 0.02, 0, 0) }, uCover: { value: null as THREE.Texture | null }, uStrip: { value: null as THREE.Texture | null }, uCloud: { value: null as THREE.Texture | null }, uCloudK: { value: new THREE.Vector4(0.8, 1, 0, 0) },
  uWet: { value: 1 }, uRain: { value: 0 }, uNight: { value: 0 }, uFrame: { value: 0 }, uShadow: { value: null as THREE.Texture | null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, /** the cars' own shadow map, fine and close */ uShadow2: { value: null as THREE.Texture | null }, uShM2: { value: new THREE.Matrix4() }, /** what stands round the car, seen from it */ uEnvOn: { value: 0 },
  uLampP: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uLampD: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uLampC: { value: Array.from({ length: 10 }, () => new THREE.Vector3()) }, uLampN: { value: 0 },
  uCamF: { value: new THREE.Vector2(0.3, 6000) }, uFlood: { value: 0 },
};
/** the little room of mirrors round the car (kept out of U: materials get cloned, a render target cannot be) */
export const ENV = { value: null as THREE.CubeTexture | null };
export const LIT = /* glsl */ `
#define PI 3.14159265
uniform float uTime, uWet, uRain, uNight, uFrame, uShOn; uniform vec3 uSunD, uSunC, uSkyZ, uSkyH, uGnd, uFogC; uniform vec4 uFog, uCloudK;
uniform sampler2D uCover, uStrip, uCloud; uniform highp sampler2DShadow uShadow, uShadow2; uniform mat4 uShM, uShM2;
uniform vec4 uLampP[10], uLampD[10]; uniform vec3 uLampC[10]; uniform int uLampN;
float sat(float x) { return clamp(x, 0., 1.); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p + 5.588238 * uFrame, vec2(.06711056, .00583715)))); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float cover(vec2 xz) { return texture(uCover, xz * ${(1 / (HALF * 2)).toFixed(9)} + .5).r; }
// open sky a point sees, 0..1: little on the wood's floor, all of it above the crowns
float skyVis(vec3 P, float up) { float c = cover(P.xz); return 1. - .80 * c * (1. - smoothstep(4., 25., up)); }
float sunShadow(vec3 P, vec3 N) {
  if (uShOn < .5) return 1.;
  // the cars throw a shadow of their own: sharp where they touch the ground, softer the further it falls
  float car = 1.; { vec3 k = (uShM2 * vec4(P + N * .035 + uSunD * .03, 1.)).xyz; vec2 b = abs(k.xy - .5); if (max(b.x, b.y) < .49 && k.z < 1.) { float t = ign(gl_FragCoord.xy + 11.) * 6.2832, v = 0.; mat2 m = mat2(cos(t), sin(t), -sin(t), cos(t)); for (int i = 0; i < 6; i++) { float q = sqrt((float(i) + .5) / 6.), w = float(i) * 2.4; v += texture(uShadow2, vec3(k.xy + m * vec2(cos(w), sin(w)) * q * .0032, k.z - .0012)); } car = v / 6.; } }
  vec4 q = uShM * vec4(P + N * .06 + uSunD * .05, 1.); vec3 c = q.xyz; vec2 e = abs(c.xy - .5);
  if (max(e.x, e.y) > .496 || c.z > 1.) return .62 * car;
  float a = ign(gl_FragCoord.xy) * 6.2832, s = 0.; vec2 r = vec2(cos(a), sin(a)) * (1.4 / 2048.);
  s += texture(uShadow, vec3(c.xy + r, c.z - .0006)); s += texture(uShadow, vec3(c.xy - r, c.z - .0006)); s += texture(uShadow, vec3(c.xy + vec2(-r.y, r.x) * 2., c.z - .0008)); s += texture(uShadow, vec3(c.xy - vec2(-r.y, r.x) * 2., c.z - .0008));
  return min(car, mix(.62, s * .25, 1. - smoothstep(.42, .496, max(e.x, e.y))));
}
// beyond the shadow map: the crowns' shade as broken patches of light
float dapple(vec3 P, float up) { float c = cover(P.xz) * (1. - smoothstep(6., 24., up)); vec2 q = P.xz - uSunD.xz / max(uSunD.y, .2) * P.y; return mix(1., smoothstep(.52, .74, vn(q * .21) * .6 + vn(q * .7) * .4), sat(c * 1.35)); }
vec3 ambient(vec3 N, float vis) { vec3 up = mix(uSkyH, uSkyZ, sat(N.y * .8 + .3)); return mix(uGnd * (.35 + .65 * vis), up * vis, N.y * .5 + .5); }
// the photographed sky, turned so that its sun stands where the light comes from
vec3 skyAt(vec3 d, float lod) { vec2 uv = vec2(atan(d.z, d.x) / (2. * PI) + .5 + uCloudK.z, clamp(asin(clamp(d.y, -1., 1.)) / (.5 * PI), .004, .996)); vec3 q = textureLod(uCloud, uv, lod).rgb; return q * q * 6. * uCloudK.y; }
vec3 skyCol(vec3 d) { float sd = sat(dot(d, uSunD)); vec3 c = skyAt(d, 0.); return c + uSunC * (.05 * pow(sd, 40.) + 2.2 * smoothstep(.99985, .99996, sd) * uCloudK.w) * step(0., d.y + .02); }
// the road's tunnel of leaves, as a thing that shines sees it: s runs with the road, so reflections stream over the paint
vec3 envCol(vec3 R, float rough, float can, vec3 T, float s, float lat, vec3 gnd) {
  vec3 Rt = cross(T, vec3(0., 1., 0.)); float al = dot(R, T), x = dot(R, Rt), y = R.y, m = max(length(vec2(x, y)), 1e-3); vec2 o = vec2(lat, .8), d = vec2(x, y) / m; float b = dot(o, d), t = -b + sqrt(max(b * b - dot(o, o) + 120., 0.)); vec2 h = o + d * t;
  float ang = atan(h.y, h.x) / PI, ss = (s + al / m * t) / 96.; float lod = rough * 7.; float deep = sat(abs(al / m) * t / 170.);
  vec3 st = textureLod(uStrip, vec2(ss, clamp(ang, .004, .996)), lod).rgb * (uSkyZ + uSkyH) * .62; float open = smoothstep(.0, .5, .5 - abs(ang - .5)) ; st = mix(st, uFogC * 1.15, deep * .85);
  vec3 sk = skyAt(vec3(R.x, max(R.y, .01), R.z), 1. + rough * 7.) + uSunC * .5 * pow(sat(dot(R, uSunD)), mix(260., 8., rough)) ; vec3 up = mix(sk, st, can * smoothstep(-.02, .06, h.y));
  return mix(gnd, up, smoothstep(-.10 - rough * .5, .06 + rough * .5, y));
}
vec3 lamps(vec3 P, vec3 N, float wrap) {
  vec3 L = vec3(0.);
  for (int i = 0; i < 10; i++) { if (i >= uLampN) break; vec3 d = uLampP[i].xyz - P; float r2 = dot(d, d), R = uLampP[i].w; if (r2 > R * R) continue; float r = sqrt(r2); d /= r; float c = dot(-d, uLampD[i].xyz); float spot = uLampD[i].w > 0. ? smoothstep(uLampD[i].w, mix(uLampD[i].w, 1., .75), c) * (uLampD[i].w > .5 ? 1. - .88 * smoothstep(.015, .13, -d.y) : 1.) : smoothstep(-.2, 1., c); float f = sat(1. - r2 / (R * R)); L += uLampC[i] * spot * sat((dot(N, d) + wrap) / (1. + wrap)) * f * f / (1. + r2 * .035); }
  return L;
}
vec3 fogged(vec3 c, vec3 P) {
  vec3 v = P - cameraPosition; float d = length(v); float dy = v.y * uFog.y; float hf = exp(-max(cameraPosition.y - uFog.z, 0.) * uFog.y) * (abs(dy) > 1e-3 ? (1. - exp(-dy)) / dy : 1.);
  float od = uFog.x * d * mix(.55, hf, .6); float f = 1. - exp(-od - pow(uFog.x * d * .35, 3.)); vec3 vd = v / max(d, 1e-3); float sd = sat(dot(vd, uSunD)); vec3 fc = mix(uFogC, skyAt(vec3(vd.x, .035, vd.z), 5.), smoothstep(200., 1600., d) * .8) + uSunC * .045 * pow(sd, 5.);
  return mix(c, fc, f);
}
float ggx(vec3 N, vec3 H, float r) { float a = r * r, a2 = a * a, n = sat(dot(N, H)), d = n * n * (a2 - 1.) + 1.; return a2 / (PI * d * d + 1e-5); }
vec3 safe(vec3 c) { return any(isnan(c)) || any(isinf(c)) ? vec3(.02) : min(c, vec3(60.)); }
`;

/** the same words said short, for the lean way of drawing: noise from a little picture, no shadow map, haze without a sky in it */
const noise = () => { const n = 64, d = new Uint8Array(n * n); let r = 9; for (let i = 0; i < d.length; i++) { r = r * 16807 % 2147483647; d[i] = r >> 8 & 255; } const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.unpackAlignment = 1; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
export const LENS = { uEx: { value: 1 }, uSat: { value: 1 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uFade: { value: 1 }, uNoise: { value: null as THREE.Texture | null }, uHazeC: { value: new THREE.Color() } };
if (LEAN) LENS.uNoise.value = noise();
export const LIT_LEAN = /* glsl */ `
#define PI 3.14159265
#define LEAN
uniform float uTime, uWet, uRain, uNight, uFrame, uShOn; uniform vec3 uSunD, uSunC, uSkyZ, uSkyH, uGnd, uFogC, uHazeC; uniform vec4 uFog, uCloudK; uniform sampler2D uCover, uCloud, uNoise; uniform vec4 uLampP[10], uLampD[10]; uniform vec3 uLampC[10]; uniform int uLampN;
float sat(float x) { return clamp(x, 0., 1.); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { return texture(uNoise, p * .015625).r; }
float cover(vec2 xz) { return texture(uCover, xz * ${(1 / (HALF * 2)).toFixed(9)} + .5).r; }
float skyVis(vec3 P, float up) { return 1. - .80 * cover(P.xz) * (1. - smoothstep(4., 25., up)); }
float sunShadow(vec3 P, vec3 N) { return 1.; }
float dapple(vec3 P, float up) { float c = cover(P.xz) * (1. - smoothstep(6., 24., up)); vec2 q = P.xz - uSunD.xz / max(uSunD.y, .2) * P.y; return mix(1., smoothstep(.44, .66, vn(q * .24)), sat(c * 1.35)); }
vec3 ambient(vec3 N, float vis) { vec3 up = mix(uSkyH, uSkyZ, sat(N.y * .8 + .3)); return mix(uGnd * (.35 + .65 * vis), up * vis, N.y * .5 + .5); }
vec3 skyAt(vec3 d, float lod) { vec2 uv = vec2(atan(d.z, d.x) / (2. * PI) + .5 + uCloudK.z, clamp(asin(clamp(d.y, -1., 1.)) / (.5 * PI), .004, .996)); vec3 q = textureLod(uCloud, uv, lod).rgb; return q * q * 6. * uCloudK.y; }
vec3 skyCol(vec3 d) { float sd = sat(dot(d, uSunD)); return skyAt(d, 0.) + uSunC * (.05 * pow(sd, 40.) + 2.2 * smoothstep(.9997, .9999, sd) * uCloudK.w) * step(0., d.y + .02); }
// what shines sees: the sky as two colours and a sun, trunks and leaves going by where there is a wood
vec3 envCol(vec3 R, float rough, float can, vec3 T, float s, float lat, vec3 gnd) { float y = sat(R.y); vec3 up = mix(uSkyH, uSkyZ, sqrt(y)) * 1.1; up *= .72 + .56 * vn(R.xz / (.25 + y) * 1.9 + 7.); if (can > .05) { float k = vn(vec2(dot(R, T) * 5. + s * .35, y * 7. + lat)); up = mix(up, (uSkyZ + uSkyH) * vec3(.075, .10, .045) * (.4 + 1.6 * k), can * smoothstep(.62, .42, k * .6 + y * .35)); } up += uSunC * .5 * pow(sat(dot(R, uSunD)), mix(220., 8., rough)); return mix(gnd, up, smoothstep(-.10 - rough * .5, .06 + rough * .5, R.y)); }
vec3 lamps(vec3 P, vec3 N, float wrap) { vec3 L = vec3(0.); for (int i = 0; i < 4; i++) { if (i >= uLampN) break; vec3 d = uLampP[i].xyz - P; float r2 = dot(d, d), R = uLampP[i].w; if (r2 > R * R) continue; d *= inversesqrt(r2); float c = dot(-d, uLampD[i].xyz), w = uLampD[i].w; float spot = w > 0. ? smoothstep(w, mix(w, 1., .75), c) * (w > .5 ? 1. - .88 * smoothstep(.015, .13, -d.y) : 1.) : sat(c); float f = sat(1. - r2 / (R * R)); L += uLampC[i] * spot * sat((dot(N, d) + wrap) / (1. + wrap)) * f * f / (1. + r2 * .035); } return L; }
// how much haze lies between the eye and a point
float haze(vec3 P) { float d = distance(P, cameraPosition); float a = uFog.x * d; return (1. - exp(-a * .82 - a * a * .06)) * (1. - .12 * smoothstep(.0025, .0008, uFog.x)); }
vec3 fogged(vec3 c, vec3 P) { return mix(c, uHazeC, haze(P)); }
float ggx(vec3 N, vec3 H, float r) { float a = r * r, a2 = a * a, n = sat(dot(N, H)), d = n * n * (a2 - 1.) + 1.; return a2 / (PI * d * d + 1e-5); }
vec3 safe(vec3 c) { return c; }
`;
// the lens, at the end of every surface: exposure, a film's shoulder, the grade, and into the screen's own numbers
const LENS_FS = /* glsl */ `
uniform float uEx, uSat, uFade; uniform vec3 uLift, uGain;
vec3 lens(vec3 c) { c = min(c, vec3(40.)) * uEx * .72; c = c * (2.35 * c + .045) / (c * (2.30 * c + .62) + .125); c = clamp(c, 0., 1.); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat * 1.04), 0.); c = c * uGain + uLift * (1. - c); return sqrt(c) * (1.06 - .06 * c) * uFade; }
`;
export function mat(o: { vs: string; fs: string; /** the lean way's own, where it has one */ lvs?: string; lfs?: string; u?: Record<string, THREE.IUniform>; side?: THREE.Side; defines?: Record<string, unknown>; transparent?: boolean; blending?: THREE.Blending; depthWrite?: boolean; depthTest?: boolean; name?: string }) {
  if (LEAN) { const fs = o.lfs ?? o.fs, bake = o.defines && ('BAKE' in o.defines || 'SHADOW' in o.defines); return new THREE.ShaderMaterial({ name: o.name, glslVersion: THREE.GLSL3, uniforms: { ...U, ...LENS, ...(o.u ?? {}) }, vertexShader: LIT_LEAN + (o.lvs ?? o.vs), fragmentShader: `precision highp float;\nprecision highp sampler2DArray;\n${LIT_LEAN}\nlayout(location = 0) out vec4 oC;\n${bake ? fs : LENS_FS + fs.replace('void main()', 'void surface()') + '\nvoid main() { surface(); oC.rgb = lens(oC.rgb); }'}`, side: o.side ?? THREE.FrontSide, defines: o.defines ?? {}, transparent: o.transparent ?? false, blending: o.blending ?? THREE.NoBlending, depthWrite: o.depthWrite ?? true, depthTest: o.depthTest ?? true }); }
  return new THREE.ShaderMaterial({ name: o.name, glslVersion: THREE.GLSL3, uniforms: { ...U, ...(o.u ?? {}) }, vertexShader: LIT.replace(/float sunShadow[\s\S]*?\n}\n/, '').replace(/float ign\(vec2 p\)[^\n]*\n/, '') + o.vs, fragmentShader: `precision highp float;\nprecision highp sampler2DArray;\n${LIT}\nlayout(location = 0) out vec4 oC;\n${o.fs}`, side: o.side ?? THREE.FrontSide, defines: o.defines ?? {}, transparent: o.transparent ?? false, blending: o.blending ?? THREE.NoBlending, depthWrite: o.depthWrite ?? true, depthTest: o.depthTest ?? true });
}

const B = import.meta.env.BASE_URL + 'passo/';
export const url = (p: string) => B + p;
/** every file comes through here: a server that stumbles is asked again, four times over about 6 s */
export async function get(p: string): Promise<Response> { for (let k = 0; ; k++) { let why = ''; try { const r = await fetch(url(p), k ? { cache: 'reload' } : undefined); if (r.ok) return r; why = String(r.status); } catch (e) { why = String(e); } if (k >= 4) throw new Error(`${p}: ${why}`); await new Promise((r) => setTimeout(r, 400 * 2 ** k * (.7 + Math.random() * .6))); } }
/** a file that may be packed */
export async function unzip(p: string) { const r = await get(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; }
/** the pictures that have a small copy (tools/passo/lite.py) */
const LITE = /^(forest\/(leaf|ground_\w+|bark_\w+)_c|smoke|sky\/\w+)\.webp$/;
export async function bitmap(p: string, flip = false, width = 0) { if (LEAN && LITE.test(p)) { p = 'lite/' + p; width = 0; } const r = await get(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'none', ...(width ? { resizeWidth: width, resizeQuality: 'medium' as const } : {}) }); }
/** a picture every place uses, fetched once and kept */
const kept = new Map<string, Promise<THREE.Texture>>();
export function shared(p: string, o: { srgb?: boolean; wrap?: boolean; aniso?: number; width?: number } = {}) { let t = kept.get(p); if (!t) { kept.set(p, t = texture(p, o)); t.catch(() => kept.delete(p)); } return t; }
export async function texture(p: string, o: { srgb?: boolean; wrap?: boolean; aniso?: number; width?: number } = {}) { const t = new THREE.Texture(await bitmap(p, false, o.width)); t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = o.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = o.aniso ?? 4; t.premultiplyAlpha = false; t.needsUpdate = true; return t; }
/** several tiles of one size as one array texture */
export async function textureArray(ps: string[], srgb: boolean, aniso = 8, size = 1024) {
  if (LEAN) size = Math.min(size, 512); const data = new Uint8Array(size * size * 4 * Math.max(1, ps.length)); const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true })!;
  if (!ps.length) { const e = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1); e.needsUpdate = true; return e; } const bs = await Promise.all(ps.map((p) => bitmap(p, false, LEAN ? size : 0))); bs.forEach((b, i) => { g.drawImage(b, 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); b.close(); });
  const t = new THREE.DataArrayTexture(data, size, size, ps.length); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
