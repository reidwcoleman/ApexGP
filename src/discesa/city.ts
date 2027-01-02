/** Venice as it is drawn: the pieces built in Blender, their baked light, and the one shader that paints all of it. */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { PLACES, type Place } from './place';
/** where the files of this place are, and what it is made of */
export const here: { p: Place } = { p: PLACES.venice };
export const gun = async (f: string, base = here.p.base): Promise<ArrayBuffer> => { const r = await fetch(base + f); if (!r.ok) throw new Error(f + ' ' + r.status); return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };
export const json = async (f: string, base = here.p.base) => (await fetch(base + f)).json();
const bmp = async (f: string, flip = true) => createImageBitmap(await (await fetch(here.p.base + f)).blob(), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
interface Chunk { c: number[]; s: number; v: number[]; i: number[]; b: number[]; vb: number[]; ib: number[] }
export interface CityMeta { chunks: Chunk[]; nv: number; ni: number; mats: string[]; pages: number; scale: number; pow: number; sun: number[]; sunE: number[] }
/** layers of pictures as one texture, sent to the card as they arrive */
export async function layers(r: THREE.WebGLRenderer, files: string[], size: number, fmt: 'rgb' | 'srgb' | 'r', aniso: number, repeat = true, mips = true, flip = true): Promise<THREE.DataArrayTexture> {
  const gl = r.getContext() as WebGL2RenderingContext, tex = gl.createTexture()!, n = files.length, inner = fmt === 'srgb' ? gl.SRGB8_ALPHA8 : fmt === 'r' ? gl.R8 : gl.RGBA8, f = fmt === 'r' ? gl.RED : gl.RGBA, L = mips ? Math.log2(size) + 1 : 1;
  const images = files.map((q) => bmp(q, flip)), bind = () => { r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D_ARRAY, tex, undefined as never); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); };
  bind(); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, L, inner, size, size, n);
  for (let i = 0; i < n; i++) { const im = await images[i]; bind(); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, f, gl.UNSIGNED_BYTE, im); im.close(); }
  bind(); const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, w); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  const ex = gl.getExtension('EXT_texture_filter_anisotropic'); if (ex && mips && aniso > 1) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(ex.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  if (mips) gl.generateMipmap(gl.TEXTURE_2D_ARRAY); r.state.unbindTexture();
  const t = new THREE.DataArrayTexture(); (r.properties.get(t) as { __webglTexture: WebGLTexture; __webglInit: boolean }).__webglTexture = tex; (r.properties.get(t) as { __webglInit: boolean }).__webglInit = true; return t;
}
/** soft random blotches that tile: four kinds in one picture */
export function noiseTex(n = 256): THREE.DataTexture {
  const d = new Uint8Array(n * n * 4); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let c = 0; c < 4; c++) {
    const o = new Float32Array(n * n); let amp = 1, cells = [4, 8, 16, 32][c], tot = 0;
    for (let k = 0; k < 5 && cells < n; k++, amp *= .55, cells *= 2) {
      const g = Float32Array.from({ length: cells * cells }, rnd), q = n / cells; tot += amp;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = x / q, fy = y / q, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const X = (ix + 1) % cells, Y = (iy + 1) % cells; o[y * n + x] += amp * ((g[iy * cells + ix] * (1 - u) + g[iy * cells + X] * u) * (1 - v) + (g[Y * cells + ix] * (1 - u) + g[Y * cells + X] * u) * v); }
    }
    let lo = 1e9, hi = -1e9; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < n * n; i++) d[i * 4 + c] = (o[i] - lo) / (hi - lo) * 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** what every shader in the scene needs to know */
export const U: Record<string, THREE.IUniform> = {
  tA: { value: null }, tN: { value: null }, tL: { value: null }, tS: { value: null }, tNoise: { value: null }, tSky: { value: null }, uSun: { value: new THREE.Vector3() }, uSunE: { value: new THREE.Vector3() }, uSkyR: { value: 0 }, uSkyS: { value: 9 }, uCover: { value: .54 }, uDec: { value: new THREE.Vector2(5, 2.4) },
  uTime: { value: 0 }, tSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, uFoot: { value: new THREE.Vector4(0, -99, 0, 0) }, uHaze: { value: new THREE.Vector2() }, uFog: { value: new THREE.Vector4(.589, .703, .855, .00075) },
};
export const SKYFN = /* glsl */`
uniform sampler2D tSky; uniform float uSkyR, uSkyS, uCover; uniform vec3 uSun, uSunE; uniform vec4 uFog; uniform vec2 uHaze;
vec3 skyAt(vec3 d, float lod) { float e = asin(clamp(d.y, -1., 1.)) / 3.14159265; float a = atan(-d.z, d.x) + uSkyR; vec2 uv = vec2(.5 - a / 6.2831853, 1. - min((.5 - e) / uCover, .985)); vec3 c = textureLod(tSky, uv, lod).rgb; return c * c * uSkyS; }
vec3 lift(vec3 a) { a = max(a, vec3(0.)); float l = dot(a, vec3(.3, .55, .15)); a = mix(vec3(l) * vec3(1.02, 1., .965), a, .52); return (a + vec3(.0065, .006, .0055)) * pow((l + .02) / .42, -.31); }
vec3 fogged(vec3 c, vec3 p, vec3 eye) { float d = distance(p, eye); d = max(0., d - uHaze.x) * (1. + clamp((eye.y - p.y) * uHaze.y, 0., 2.2)); float k = 1. - exp(-d * uFog.w); return mix(c, uFog.rgb, uHaze.x > 0. ? k * .70 : k); }`;
const VS = /* glsl */`
in vec4 aP; in vec4 aN; in vec2 aUv; in vec2 aLm; in vec4 aL; in vec4 aT;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec2 uDec; uniform float uTime;
centroid out vec3 vP, vN; centroid out vec2 vUv; centroid out vec3 vLm; centroid out vec4 vT, vC; flat out int vM;
void main() { vec4 w = modelMatrix * vec4(aP.xyz, 1.); if (aP.w > 21.5 && aP.w < 22.5) { float a = uTime * 1.6 + w.x * .9 + w.z * .7; w.xyz += vec3(sin(a), .5 * sin(a * 1.37 + w.y), cos(a * .83)) * (.007 + .006 * sin(uTime * .37 + w.x * .1)); } vP = w.xyz; vN = aN.xyz; vUv = aUv / 256.; vLm = vec3(aLm, aN.w * 127.); vC = vec4(pow(aL.rgb, vec3(uDec.y)) * uDec.x, aL.a); vT = vec4(pow(aT.rgb, vec3(2.2)), aT.a); vM = int(aP.w + .5); gl_Position = projectionMatrix * viewMatrix * w; }`;
/** canyon country: beds of sandstone, one colour on another, with sand, gravel and scrub lying where it is flat enough; and the trail, beaten smooth */
const DESERT = (hi: boolean) => /* glsl */`
  if (m >= 23) {
    vec4 n1 = texture(tNoise, vP.xz * .0061), n2 = texture(tNoise, vP.xz * .043), n3 = texture(tNoise, vP.xz * .29 + .4); float hh = vP.y + (n1.r - .5) * 10. + (n2.g - .5) * 1.4;
    vec4 b1 = texture(tNoise, vec2(.37, hh * .0092)), b2 = texture(tNoise, vec2(.71, hh * .053)), b3 = texture(tNoise, vec2(.13, hh * .31)); vec3 st = mix(vec3(.40, .135, .062), vec3(.60, .29, .145), smoothstep(.3, .7, b1.r)); st = mix(st, vec3(.74, .56, .39), smoothstep(.60, .70, b1.g) * .8); st = mix(st, vec3(.25, .085, .05), smoothstep(.56, .72, b2.b) * .6); st *= .84 + .34 * b3.g; st = mix(vec3(dot(st, vec3(.3, .55, .15))) * vec3(1.06, 1., .92), st, .80);
    if (m == 24) { float ly = floor(vT.a * 255. + .5); vec2 ru = vUv / 32.; vec3 c = texture(tA, vec3(ru, ly)).rgb; float l = dot(c, vec3(.33)); alb = mix(c * vT.rgb * 1.75, st * l * 5.2, .5); tn = nor(texture(tN, vec3(ru, ly))); tn.xy *= 1.25; ro = .9; alb = mix(alb, vec3(.42, .215, .115) * (.8 + .4 * n3.g), smoothstep(.72, .95, N.y + (n3.b - .5) * .3) * .55); }
    else {
      own = true; float flat_ = smoothstep(.60, .84, N.y + (n2.b - .5) * .16 + (n3.r - .5) * .10), near = 1. / (1. + dist * .02); vec3 aN2 = abs(N); vec2 cx = vec2(vP.z, vP.y), cz = vec2(vP.x, vP.y); float wx = smoothstep(.35, .65, aN2.x / (aN2.x + aN2.z + 1e-4));
      vec3 PX = dFdx(vP), PY = dFdy(vP); vec2 gx1 = PX.zy, gx2 = PY.zy, gz1 = PX.xy, gz2 = PY.xy, gy1 = PX.xz, gy2 = PY.xz;      // (slopes taken before the forks, so that each pixel can skip what it does not show)
#define TX(t, u, s, l, a, b) textureGrad(t, vec3((u) / s, l), a / s, b / s)
      // the walls
      vec3 ca = vec3(0.), cn = vec3(0.); if (flat_ < .995) {
        wx = smoothstep(.42, .58, wx); vec3 a = vec3(0.), dd = vec3(0.); vec2 t1 = vec2(0.);
        if (wx > .01) { a += wx * TX(tA, cx, 7.4, 4., gx1, gx2).rgb; t1 += wx * nor(TX(tN, cx, 7.4, 4., gx1, gx2)).xy * 1.5; ${hi ? 'dd += wx * TX(tA, cx, 2.1, 5., gx1, gx2).rgb; t1 += wx * nor(TX(tN, cx, 2.1, 5., gx1, gx2)).xy * .8;' : ''} }
        if (wx < .99) { float w1 = 1. - wx; a += w1 * TX(tA, cz, 7.4, 4., gz1, gz2).rgb; t1 += w1 * nor(TX(tN, cz, 7.4, 4., gz1, gz2)).xy * 1.5; ${hi ? 'dd += w1 * TX(tA, cz, 2.1, 5., gz1, gz2).rgb; t1 += w1 * nor(TX(tN, cz, 2.1, 5., gz1, gz2)).xy * .8;' : ''} }
        float l = dot(a, vec3(.33)) * 6.2, l2 = ${hi ? 'dot(dd, vec3(.33)) * 5.6' : '1.'}; ca = mix(st * l, a * vec3(2.2, 1.9, 1.9), .34) * mix(1., l2, .55); float vs = texture(tNoise, vec2((vP.x + vP.z) * .045, vP.y * .006)).g; ca *= mix(1., .52, smoothstep(.55, .78, vs) * .8);      // (dark streaks where the water runs down)
        cn = vec3(0., t1.y, 0.) + mix(vec3(t1.x, 0., 0.), vec3(0., 0., t1.x), wx); }
      // the ground
      vec3 ga = vec3(0.); vec2 gt = vec2(0.); if (flat_ > .005) { vec2 w = vP.xz; vec3 s0 = TX(tA, w, 2.3, 0., gy1, gy2).rgb, g0 = TX(tA, w, 1.9, 2., gy1, gy2).rgb; vec4 sn = TX(tN, w, 2.3, 0., gy1, gy2), gn = TX(tN, w, 1.9, 2., gy1, gy2); float verge = step(.25, vT.a) * smoothstep(.75, .45, vT.a), gr = max(smoothstep(.40, .62, n2.r * .6 + n3.b * .4), verge * .9), sl = smoothstep(.985, .93, N.y);
      ga = mix(s0 * vec3(1.95, 1.80, 1.55), g0 * vec3(1.72, 1.66, 1.52), gr); gt = mix(nor(sn).xy, nor(gn).xy * 1.2, gr); ga = mix(ga, st * dot(ga, vec3(.33)) * 4.4, .24);
      float sk_ = smoothstep(.50, .66, n1.b * .5 + n2.a * .3 + sl * .35); if (sk_ > .01) { vec3 r0 = TX(tA, w, 4.3, 3., gy1, gy2).rgb; vec3 rn = nor(TX(tN, w, 4.3, 3., gy1, gy2)); ga = mix(ga, st * dot(r0, vec3(.33)) * 2.6, sk_ * .85); gt = mix(gt, rn.xy * 1.3, sk_); }      // bare slickrock
      ga = mix(ga, vec3(.25, .225, .115), smoothstep(.36, .62, n1.g * .55 + n2.r * .45) * .62 * smoothstep(6., 110., dist) * (1. - sk_ * .5));      // scrub, from far off
      { float sp_ = texture(tNoise, vP.xz * .19).b * .6 + texture(tNoise, vP.xz * .47 + .3).a * .4; ga = mix(ga, vec3(.155, .150, .078), smoothstep(.58, .66, sp_ + (n1.g - .5) * .22) * smoothstep(60., 170., dist) * .75 * (1. - sk_ * .7)); }
      float tr = smoothstep(.36, .86, vT.a + (n3.g - .5) * .3) * step(.25, vT.a); if (tr > .01) {      // the trail: fine dust over hard earth, cut by tyres
        vec3 t0 = TX(tA, w, 1.7, 1., gy1, gy2).rgb; vec2 tq = nor(TX(tN, w, 1.7, 1., gy1, gy2)).xy; vec3 ta = mix(t0 * vec3(2.55, 2.85, 2.95), vec3(.60, .43, .30), .55) * (.84 + .3 * n3.r); float s = vUv.y, d = vUv.x, wob = (texture(tNoise, vec2(.2, s * .011)).g - .5) * 1.3, w2 = (texture(tNoise, vec2(.6, s * .009)).b - .5) * 1.9, w3 = (texture(tNoise, vec2(.8, s * .013)).a - .5) * 2.3;
        vec3 q1 = vec3(d - wob, d - w2, d - w3) / vec3(.085, .07, .06), cut = exp(-q1 * q1); float ru2 = max(cut.x, max(cut.y * .8, cut.z * .6)) * near, knob = smoothstep(.25, .6, abs(fract(s * 21. + abs(d - wob) * 9.) - .5) * 2.); ta *= 1. - ru2 * (.13 + .10 * knob); { float st2 = texture(tNoise, vec2(d * .33, s * .006)).r * .6 + texture(tNoise, vec2(d * .9 + .3, s * .014)).g * .4; ta *= .80 + .42 * smoothstep(.3, .7, st2); }      // (worn in long streaks the way everybody rides)
        vec3 al = vec3(uv.x); ga = mix(ga, ta, tr * .92); gt = mix(gt, tq * .8 + vec2(0.), tr); gt.x += ru2 * (q1.x * cut.x + q1.y * cut.y) * -.10 * tr; }
      }
      vec3 gn3 = vec3(gt.x, 0., gt.y); alb = mix(ca, ga, flat_) * vT.rgb; wn = normalize(N + mix(cn, gn3, flat_) * (.35 + .65 * near)); ro = .93; float cr = smoothstep(.56, .70, texture(tNoise, vP.xz * .11).a) * flat_; alb *= 1. - .16 * cr;
    }
  }`;
const FS = (hi: boolean) => /* glsl */`
precision highp float; precision highp sampler2DArray; precision highp int;
uniform sampler2DArray tA, tN, tL, tS; uniform sampler2D tNoise, tSh; uniform vec2 uDec; uniform vec3 cameraPosition; uniform float uTime, uShOn; uniform mat4 uShM; uniform vec4 uFoot;
${SKYFN}
centroid in vec3 vP, vN; centroid in vec2 vUv; centroid in vec3 vLm; centroid in vec4 vT, vC; flat in int vM; out vec4 oC;
vec3 nor(vec4 q) { vec2 n = q.xy * 2. - 1.; return vec3(n, sqrt(max(.04, 1. - dot(n, n)))); }
void main() {
  vec3 N = normalize(vN), V = cameraPosition - vP; float dist = length(V); V /= dist; if (dot(N, V) < 0. && (vM == ${17} || vM == ${18})) N = -N;
  vec3 amb; float sun; if (vLm.z > -.5) { amb = pow(texture(tL, vLm).rgb, vec3(uDec.y)) * uDec.x; sun = texture(tS, vLm).r; } else { amb = vC.rgb; sun = vC.a; }
  amb = lift(amb); vec2 q = abs(N.y) > .6 ? vP.xz : vec2(vP.x * -N.z + vP.z * N.x, vP.y); vec3 alb = vec3(.5), tn = vec3(0., 0., 1.), glow = vec3(0.); float cut = 1.; vec3 edge = vec3(0.); float ro = .8, mirror = 0., metal = 0., lift = 0.; int m = vM; vec2 uv = vUv; vec4 nz = texture(tNoise, q * .037); vec3 wn = N; bool own = false;
  if (m <= 1 || m == 19) {            // rendered walls, worn back to the brick
    float f = .42 * texture(tNoise, q * .021).r + .28 * texture(tNoise, q * .063 + .3).g + .2 * texture(tNoise, q * .19).b + .10 * texture(tNoise, q * .47 + .1).a, damp = smoothstep(3.4, .1, q.y + nz.r * 1.8), thr = (m == 1 ? .62 : .23) + vT.a * .2 + damp * .22;
    float w = fwidth(f) + .006, on = smoothstep(thr - w, thr + w, f); vec4 bn = texture(tN, vec3(uv / 1.6, 2.)), pn = texture(tN, vec3(uv / 2., 0.)); vec3 br = texture(tA, vec3(uv / 1.6, 2.)).rgb * mix(vec3(1.), vT.rgb, m == 1 ? 1. : 0.), pl = texture(tA, vec3(uv / 2., 0.)).rgb;
    float wear = texture(tA, vec3(uv / 5.3 + .2, 1.)).g, run = texture(tNoise, vec2(q.x * .33, q.y * .017)).g, patchy = texture(tNoise, q * .011 + .6).r;
    vec3 col = mix(vec3(dot(vT.rgb, vec3(.3, .55, .15))), vT.rgb, .74); if (m == 1) col = vec3(.60, .51, .42); float fix_ = smoothstep(.70, .715, texture(tNoise, q * .034 + .77).b + (nz.a - .5) * .08); col = mix(col, vec3(.40, .385, .36), fix_ * .85); pl *= col * 1.5; pl = mix(pl, vec3(dot(pl, vec3(.33))) * vec3(1.05, 1., .92), .35 * smoothstep(.45, .8, patchy)); pl *= .62 + .75 * wear; pl *= mix(.76, 1.05, smoothstep(.12, .62, run));
    vec3 under = texture(tA, vec3(uv / 2., 1.)).rgb * vec3(.62, .57, .5); float th = thr + .035 + .02 * nz.g; pl = mix(under, pl, smoothstep(th - w, th + w, f)); br *= mix(1., .45, smoothstep(thr - .05, thr - .004, f)); br = mix(br, vec3(.6, .57, .52), .55 * smoothstep(.55, .8, nz.b) * damp);
    br = mix(vec3(dot(br, vec3(.33))), br, .8); alb = mix(br, pl, on); tn = mix(nor(bn), nor(pn), on); tn.xy *= mix(1.5, 1.25, on);
    // the broken edge of the render stands a finger's width proud of the bricks: it catches the light above and throws a shadow below
    { vec3 dx = dFdx(vP), dy = dFdy(vP), px = cross(dy, N), py = cross(N, dx); vec3 g = (dFdx(f) * px + dFdy(f) * py) / max(abs(dot(dx, px)), 1e-9); float band = smoothstep(thr + .030, thr + .006, f) * smoothstep(thr - .012, thr + .004, f) / (1. + dist * .09); edge = -g / max(length(g), 1e-4) * band * .95; alb *= 1. - .5 * smoothstep(thr - .035, thr - .002, f) * (1. - on) / (1. + dist * .05); } ro = mix(.92, .86, on); alb *= mix(1., .5, damp * smoothstep(.9, .0, q.y + nz.g * .5)); if (q.y < 1.1) alb = mix(alb, alb * vec3(.68, .78, .55), smoothstep(.9, .0, q.y) * smoothstep(.45, .7, nz.a));
  } else if (m == 2) { vec3 c = texture(tA, vec3(uv / 1.6 + nz.rg * .1, 3.)).rgb; c = mix(vec3(dot(c, vec3(.33))) * vec3(1.02, 1., .95), c, .14); alb = c * mix(vec3(dot(vT.rgb, vec3(.33))) * vec3(1.03, 1., .94), vT.rgb, vT.g > .2 ? .12 : 1.) * 1.32; float soot = smoothstep(.42, .75, .6 * texture(tNoise, vec2(q.x * .9, q.y * .06)).g + .4 * nz.b); alb *= mix(vec3(1.), vec3(.42, .41, .39), soot * .6); alb *= mix(.74, 1.06, smoothstep(.1, .6, .6 * texture(tNoise, vec2(q.x * .21, q.y * .05)).b + .4 * nz.g)); tn = nor(texture(tN, vec3(uv / 1.6, 3.))); tn.xy *= .7; ro = .62; }
  else if (m == 3) {                  // the paving, polished by feet and never quite dry
    vec4 nr = texture(tN, vec3(uv / 3.2, 4.)); vec3 c = texture(tA, vec3(uv / 3.2, 4.)).rgb; float big = texture(tNoise, vP.xz * .013).r, wet = smoothstep(.58, .74, .6 * texture(tNoise, vP.xz * .031).g + .4 * big + (.5 - nr.b) * .12);
    alb = c * mix(1.3, 1.95, vT.a) * (.8 + .45 * texture(tNoise, vP.xz * .07).r); tn = nor(nr); ro = nr.b * .95 + .06; alb *= mix(1., .5, wet); ro = mix(ro, .1, wet); tn = normalize(mix(tn, vec3(0., 0., 1.), wet * .75)); mirror = wet;
  } else if (m == 4) { vec4 nr = texture(tN, vec3(uv / 3.2, 5.)); alb = texture(tA, vec3(uv / 3.2, 5.)).rgb * vT.rgb; float o = texture(tNoise, vP.xz * .03).r; alb = mix(alb, alb * vec3(.55, .56, .5), smoothstep(.45, .75, o)); alb = mix(alb, vec3(.36, .33, .24) * .6, .55 * smoothstep(.62, .8, texture(tNoise, vP.xz * .17).g)); tn = nor(nr); tn.xy *= 1.35; ro = .9; }
  else if (m == 5) { vec4 nr = texture(tN, vec3(uv / 1.9, 6.)); alb = texture(tA, vec3(uv / 1.9, 6.)).rgb * vT.rgb * .95; tn = nor(nr); ro = nr.b; float scuff = texture(tNoise, uv * vec2(.35, .05)).g; alb = mix(alb, vec3(dot(alb, vec3(.35, .5, .15))) * vec3(1.03, .97, .88), .5); alb *= .62 + .55 * scuff; alb = mix(alb, vec3(.05, .048, .045), .55 * smoothstep(.60, .78, texture(tNoise, vP.xz * .09).b) + .25 * smoothstep(.55, .7, texture(tNoise, vP.xz * .41).a)); }
  else if (m == 6) { vec4 nr = texture(tN, vec3(uv / 1.6, 7.)); vec2 sh = abs(fract(uv / vec2(1.22, 2.44)) - .5); float seam = max(smoothstep(.492, .497, sh.x), smoothstep(.4955, .4985, sh.y)); alb = texture(tA, vec3(uv / 1.6, 7.)).rgb * vT.rgb * 1.15; alb *= .75 + .45 * texture(tNoise, uv * .21).r; alb = mix(alb, vec3(.1), .5 * smoothstep(.6, .85, texture(tNoise, uv * vec2(.11, .04)).b)); alb *= 1. - .8 * seam; tn = nor(nr); ro = .62; }
  else if (m == 7) { vec4 nr = texture(tN, vec3(uv / 1.3, 8.)); vec3 c = texture(tA, vec3(uv / 1.3, 8.)).rgb; float ch = smoothstep(.02, .12, max(c.r - c.b, 0.)); alb = mix(vT.rgb * dot(c, vec3(.34)) * 1.75, c * .5, ch * .7 * smoothstep(.02, .12, dot(vT.rgb, vec3(.34)))); float red = smoothstep(.3, .5, vT.r - vT.g); alb = mix(alb, mix(vec3(.30, .235, .165), vec3(.10), nz.g), red * smoothstep(.60, .66, .5 * texture(tNoise, vP.xz * .83 + vP.y).a + .5 * nz.b + .06)); alb = mix(alb, alb * vec3(.8, .84, .86), red * .6); if (vT.a > .3) { float sl = vP.y / .058, k = 1. / (1. + fwidth(sl) * 2.5), y = fract(sl); alb *= mix(.82, mix(.42, 1.12, smoothstep(.0, .3, y)), k); tn = normalize(vec3(tn.x, tn.y * .4 + (.35 - y) * .8 * k, 1.)); } alb *= .75 + .4 * nz.g; tn = nor(nr); ro = .55; }
  else if (m == 8) { vec4 nr = texture(tN, vec3(uv / 1.7, 9.)); alb = texture(tA, vec3(uv / 1.7, 9.)).rgb * vT.rgb * 1.2; tn = nor(nr); ro = .7; }
  else if (m == 9 || m == 21) { alb = vT.rgb * (.7 + .5 * nz.b); alb = mix(alb, texture(tA, vec3(q, 10.)).rgb * .5, .35 * smoothstep(.5, .7, nz.a)); ro = .45; metal = .35; }
  else if (m == 10) { float s = vT.a; vec2 g = uv; vec3 dk = vec3(.018, .019, .021) * (1. + 2. * fract(s * 7.)); float cur = step(.45, s); float fold = .7 + .3 * sin(g.x * 60. + 4. * sin(g.x * 9.)); float open = .16 + .3 * fract(s * 13.); vec3 lace = vec3(.42, .4, .36) * fold; alb = mix(dk, lace, cur * smoothstep(open, open + .02, abs(fract(g.x / 1.02) - .5) * 1.0)); ro = .06; mirror = 1.; tn = normalize(vec3((nz.rg - .5) * .03, 1.)); amb *= .8; if (vT.r < .3) { vec2 b = abs(fract(uv / vec2(.47, .44) + .5) - .5) * vec2(.47, .44), w2 = fwidth(uv) * .7; float bar = max(1. - smoothstep(.022, .022 + w2.x + .003, b.x), 1. - smoothstep(.014, .014 + w2.y + .003, b.y)); alb = mix(alb, vec3(.52, .49, .43), bar); mirror *= 1. - bar; ro = mix(ro, .6, bar); amb /= mix(1., .8, bar); } }
  else if (m == 11) { alb = vT.rgb; if (vT.a > .4) alb = mix(alb, vec3(.8, .77, .7), step(.5, fract(uv.x * 3.4))); alb *= .82 + .3 * nz.g; ro = .95; lift = .35; }
  else if (m == 12) { alb = texture(tA, vec3(uv / 1.5, 11.)).rgb * vT.rgb * 1.3; tn = nor(texture(tN, vec3(uv / 1.5, 11.))); ro = .5; }
  else if (m == 13) { vec3 T = normalize(vec3(-N.z, 0., N.x)); vec2 o = vec2(dot(V, T), V.y) / max(.35, dot(V, N)) * -.055; vec3 c = texture(tA, vec3(uv + o, 13. + floor(vT.a * 255. + .5))).rgb; alb = vec3(.01); float g = dot(c, vec3(.33)); c = mix(vec3(g), c, .8); glow = c * c * .5 + c * .14; mirror = 1.; ro = .04; }
  else if (m == 14) { alb = texture(tA, vec3(uv, 13. + floor(vT.a * 255. + .5))).rgb * vT.rgb * (.86 + .2 * nz.g); ro = .5; vec2 wq = vec2(vP.x + vP.z, vP.y); vec4 w1 = texture(tNoise, wq * vec2(.33, .12)), w2 = texture(tNoise, wq * vec2(.9, .5) + .4); tn = normalize(vec3((w1.g - .5) * .75 + (w2.g - .5) * .3, (w1.b - .5) * .4 + (w2.b - .5) * .25, 1.)); alb *= mix(.62, 1., smoothstep(.0, .22, abs(vP.y - .1) + nz.b * .12)); }
  else if (m == 15) { vec2 c = floor(uv * 9.); alb = vT.rgb * (.5 + .75 * fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5)); metal = 1.; ro = .28; } else if (m == 16) { alb = vT.rgb * (.7 + .6 * nz.g); ro = .6; }
  else if (m == 17) { alb = vT.rgb; } else if (m == 18) { vec2 e = uv * 2. - 1.; if (dot(e, e) + .35 * sin(atan(e.y, e.x) * 5.) > .82) discard; alb = vT.rgb * (.65 + .6 * uv.y); ro = .7; lift = .5; }
  else if (m == 20) { alb = vT.rgb; ro = .15; glow = vT.rgb * .25; mirror = .6; }
  else if (m == 22) { float ly = floor(vT.a * 255. + .5); vec4 c = texture(tA, vec3(uv, 13. + ly)); float a = (c.a - .42) / max(fwidth(c.a), .02) + .5; if (a < .3) discard; cut = clamp(a, 0., 1.); alb = c.rgb * vT.rgb * 1.28; vec4 nr = texture(tN, vec3(uv, ${here.p.plantN}. + ly)); tn = nor(nr); tn.xy *= 1.2; ro = .52; lift = .42; }
${here.p.id === 'desert' ? DESERT(hi) : ''}
  // the slope of the surface under the light
  vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 du = dFdx(vUv), dv = dFdy(vUv); vec3 px = cross(dy, N), py = cross(N, dx), T = px * du.x + py * dv.x, B = px * du.y + py * dv.y; float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); float fade = 1. / (1. + dist * .035);
  vec3 n = own ? wn : normalize(T * iv * tn.x * fade + B * iv * tn.y * fade + N * tn.z + edge);
  if (uShOn > .5) { vec4 s = uShM * vec4(vP, 1.); vec3 c = s.xyz * .5 + .5; if (all(greaterThan(c, vec3(0.))) && all(lessThan(c, vec3(1.)))) { float k = 0.; vec2 tx = vec2(1. / 1024.); ${hi ? 'for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) k += step(texture(tSh, c.xy + vec2(i, j) * tx * 1.3).r + .0005, c.z); k /= 9.;' : 'k = step(texture(tSh, c.xy).r + .0005, c.z);'} vec2 e = abs(c.xy - .5) * 2.; sun *= 1. - k * smoothstep(1., .85, max(e.x, e.y)); } }
  { float d = length(vP.xz - uFoot.xz), h = abs(vP.y - uFoot.y); amb *= 1. - uFoot.w * .55 * smoothstep(.62, .0, d) * smoothstep(.5, 0., h); }
  float ng = max(dot(N, uSun), .0), nl = max(dot(n, uSun), 0.), sv = ng > .02 ? min(sun / max(ng, .06), 1.2) : 0.; vec3 sl = uSunE * sv * nl;
  float bend = 1. + .55 * dot(n - N, normalize(vec3(uSun.x, 1.6, uSun.z))); vec3 dif = amb * max(bend, .2) + sl + uSunE * sun * lift * .25; if (lift > 0.) dif += amb * lift * .3;
  // what it mirrors: the strip of sky overhead, and the walls below it
  vec3 R = reflect(-V, n); float nv = max(dot(n, V), 1e-3), la = dot(amb, vec3(.3, .55, .15)), open = smoothstep(.14, .6, la); vec3 F0 = mix(vec3(.04), alb, metal), F = F0 + (max(vec3(1. - ro), F0) - F0) * pow(1. - nv, 5.); vec3 sk = skyAt(vec3(R.x, max(R.y, .02), R.z), 1. + ro * 6.5), wl = amb * vec3(.62, .5, .4) * .8;
  float up = smoothstep(mix(.42, -.02, open), mix(.85, .2, open), R.y); vec3 rf = mix(wl, sk * mix(.35, 1., open), up); float gl = (1. - ro * ro * .92); vec3 spec = rf * F * gl * mix(1., 1.5, mirror); vec3 H = normalize(uSun + V); float a = max(ro * ro, .004), nh = max(dot(n, H), 0.), dn = nh * nh * (a * a - 1.) + 1., D = min(a * a / (3.14159 * dn * dn), 60.); if (mirror < .5) spec *= mix(.2, 1., smoothstep(.02, .32, la)); spec += uSunE * 3.14159 * sv * nl * D * F * .25 / max(nl + nv - nl * nv, .1);
  vec3 c = alb * (1. - metal * .8) * dif + spec + glow; c = min(c, vec3(7.)); oC = vec4(fogged(c, vP, cameraPosition), cut);
}`;
export class City {
  meta!: CityMeta; group = new THREE.Group(); mat!: THREE.RawShaderMaterial; parts: THREE.Mesh[] = []; pvs: number[][] | null = null; private shown = -1; private low = false; private at = new THREE.Vector3(1e6, 0, 0);
  async load(r: THREE.WebGLRenderer, low: boolean, aniso: number, tick: (f: number) => void) {
    const [meta, raw, sky] = await Promise.all([json('city.json') as Promise<CityMeta>, gun('city.binz'), json('sky.json'), MeshoptDecoder.ready]); this.meta = meta; this.low = low; tick(.35); const NV = meta.nv, NI = meta.ni, src = new Uint8Array(raw);
    const P = new Int16Array(NV * 4), N = new Int8Array(NV * 4), T = new Int16Array(NV * 2), L = new Uint16Array(NV * 2), C = new Uint8Array(NV * 4), K = new Uint8Array(NV * 4), I = new Uint32Array(NI);
    for (const c of meta.chunks) {
      const n = c.v[1], o = c.v[0], b = new Uint8Array(n * 28); MeshoptDecoder.decodeVertexBuffer(b, n, 28, src.subarray(c.vb[0], c.vb[0] + c.vb[1])); const s = new Int16Array(b.buffer), us = new Uint16Array(b.buffer), i8 = new Int8Array(b.buffer);
      for (let i = 0; i < n; i++) { const v = (o + i) * 4, w = i * 14, y = i * 28; P[v] = s[w]; P[v + 1] = s[w + 1]; P[v + 2] = s[w + 2]; P[v + 3] = s[w + 3]; N[v] = i8[y + 8]; N[v + 1] = i8[y + 9]; N[v + 2] = i8[y + 10]; N[v + 3] = i8[y + 11]; T[v / 2] = s[w + 6]; T[v / 2 + 1] = s[w + 7]; L[v / 2] = us[w + 8]; L[v / 2 + 1] = us[w + 9]; for (let k = 0; k < 4; k++) { C[v + k] = b[y + 20 + k]; K[v + k] = b[y + 24 + k]; } }
      const ix = new Uint8Array(c.i[1] * 4); MeshoptDecoder.decodeIndexBuffer(ix, c.i[1], 4, src.subarray(c.ib[0], c.ib[0] + c.ib[1])); const q = new Uint32Array(ix.buffer); for (let i = 0; i < q.length; i++) I[c.i[0] + i] = q[i] + o;
    }
    const at = { aP: new THREE.BufferAttribute(P, 4), aN: new THREE.BufferAttribute(N, 4, true), aUv: new THREE.BufferAttribute(T, 2), aLm: new THREE.BufferAttribute(L, 2, true), aL: new THREE.BufferAttribute(C, 4, true), aT: new THREE.BufferAttribute(K, 4, true) }, ib = new THREE.BufferAttribute(I, 1); tick(.5);
    const SURF = here.p.surf, PICS = here.p.pics, BUMP = [...SURF, 'plantsA', 'plantsB'], d = low ? 'low/' : '', sz = low ? 512 : 1024, lm = low ? '_low' : '', ls = low ? 1024 : 2048, pg = [...Array(meta.pages).keys()], tl = new THREE.TextureLoader();
    const [tA, tN, tL, tS, tSky] = await Promise.all([layers(r, [...SURF, ...PICS].map((s) => `t/${d}${s}_c.webp`), sz, 'srgb', aniso), layers(r, BUMP.map((s) => `t/${d}${s}_n.webp`), sz, 'rgb', low ? 1 : Math.min(aniso, 4)), layers(r, pg.map((k) => `lm${k}${lm}.webp`), ls, 'rgb', 1, false, false, false), layers(r, pg.map((k) => `sun${k}${lm}.webp`), ls, 'r', 1, false, false, false), tl.loadAsync(here.p.base + (low ? 'sky_low.webp' : 'sky.webp'))]);
    tSky.wrapS = THREE.RepeatWrapping; tSky.minFilter = THREE.LinearMipmapLinearFilter; tSky.colorSpace = THREE.NoColorSpace; tSky.needsUpdate = true; tick(.8);
    U.uFog.value.fromArray(here.p.fog); if (here.p.dust) U.uHaze.value.set(25, 1 / 160); U.tA.value = tA; U.tN.value = tN; U.tL.value = tL; U.tS.value = tS; U.tSky.value = tSky; U.tNoise.value = noiseTex(); U.uSun.value.fromArray(meta.sun); U.uSunE.value.fromArray(meta.sunE); U.uDec.value.set(meta.scale, meta.pow ? 1 / meta.pow : 2.4); U.uSkyS.value = sky.scale; U.uCover.value = sky.cover; U.uSkyR.value = (.5 - sky.u) * Math.PI * 2 - Math.atan2(-meta.sun[2], meta.sun[0]);
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS(!low), uniforms: U }); this.mat.alphaToCoverage = true;
    for (const c of meta.chunks) {
      const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k as keyof typeof at]); g.setIndex(ib); g.setDrawRange(c.i[0], low ? c.i[2] : c.i[1]); const b = c.b; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 / c.s);
      const m = new THREE.Mesh(g, this.mat); m.position.fromArray(c.c); m.scale.setScalar(c.s); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); m.matrixWorldAutoUpdate = false; this.parts.push(m); this.group.add(m);
    }
  }
  /** only the pieces that can be seen from this stretch of the course */
  view(s: number, at?: THREE.Vector3) { if (at && !this.low && this.at.distanceToSquared(at) > 16) { this.at.copy(at); this.parts.forEach((m, i) => { const c = this.meta.chunks[i], d = Math.hypot(c.c[0] - at.x, c.c[2] - at.z) - 17; m.geometry.setDrawRange(c.i[0], d > 48 ? c.i[2] : c.i[1]); }); } if (!this.pvs) return; const k = Math.max(0, Math.min(this.pvs.length - 1, Math.floor(s / 4))); if (k === this.shown) return; this.shown = k; const on = new Set(this.pvs[k]); this.parts.forEach((m, i) => { m.visible = on.has(i); }); }
}
export function skyDome(): THREE.Mesh {
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'in vec3 position; uniform mat4 viewMatrix, projectionMatrix; out vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `precision highp float; ${SKYFN} in vec3 vD; out vec4 oC; void main() { vec3 d = normalize(vD); vec3 c = skyAt(vec3(d.x, max(d.y, -.06), d.z), 0.); ${here.p.far > 3000 ? 'c = mix(c, uFog.rgb * 1.04, smoothstep(.055, -.004, d.y));' : ''} float k = dot(d, uSun); c += uSunE * (smoothstep(.99986, .99993, k) * 160. + pow(max(k, 0.), 900.) * 1.4 + pow(max(k, 0.), 60.) * .12); oC = vec4(c, 1.); }` });
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), m); o.frustumCulled = false; o.renderOrder = 10; return o;
}
