import * as THREE from 'three';
import { mat, U } from './lit';
import { LEAN } from './lean';
import { World, ROAD_W, KERB, LAKE, HALF } from './world';
import { ROAD_LVS, ROAD_LFS, LAKE_LFS } from './leanfs';

/**
 * Wet asphalt and still water. Drawn after everything solid, reading the frame so far: each pixel sends a ray off the
 * water film and looks for what it hits on the screen (cars, rails, signs, trees); what it misses comes from the leafy tunnel.
 */
const SSR = /* glsl */ `
uniform sampler2D uColor; uniform highp sampler2D uDepth; uniform mat4 uProj, uProjI; uniform vec2 uRes, uCamF; uniform int uSteps;
float linZ(float d) { return uCamF.x * uCamF.y / (uCamF.y - d * (uCamF.y - uCamF.x)); }
vec4 trace(vec3 P, vec3 R, float jit) {
  vec3 o = (viewMatrix * vec4(P, 1.)).xyz, d = mat3(viewMatrix) * R; float t = .25 + jit * .3, pt = 0., n = float(uSteps), g = pow(130. / .5, 1. / n), st = .28; vec2 uv; 
  for (int i = 0; i < 40; i++) { if (i >= uSteps) break;
    vec3 q = o + d * t; if (q.z > -uCamF.x) return vec4(0.); vec4 c = uProj * vec4(q, 1.); uv = c.xy / c.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
    float z = linZ(textureLod(uDepth, uv, 0.).r), dz = -q.z - z;
    if (dz > 0. && dz < .6 + st * 1.7 + t * .02) {
      float a = pt, b = t; for (int k = 0; k < 5; k++) { float m = (a + b) * .5; vec3 e = o + d * m; vec4 f = uProj * vec4(e, 1.); vec2 u2 = f.xy / f.w * .5 + .5; if (-e.z > linZ(textureLod(uDepth, u2, 0.).r)) { b = m; uv = u2; } else a = m; }
      vec2 e = min(uv, 1. - uv); return vec4(textureLod(uColor, uv, 0.).rgb, smoothstep(0., .07, e.x) * smoothstep(0., .05, e.y) * (1. - smoothstep(90., 130., t)));
    }
    pt = t; st *= g; t += st * (.75 + jit * .5);
  }
  return vec4(0.);
}
vec3 noiseN(vec2 p, float rough) { float a = ign(gl_FragCoord.xy) * 6.2832, b = fract(ign(gl_FragCoord.yx + 17.) * 3.7); float r = rough * rough * sqrt(b / max(1. - b, .06)); return vec3(cos(a) * r, 0., sin(a) * r); }
vec2 ripple(vec2 p, float t) { vec2 g = vec2(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 3.1 : 4.7) + float(k) * 9.3, c = floor(q); float h = h21(c), ph = fract(t * (1.1 + h * .5) + h * 7.); vec2 o = q - c - .5 - (vec2(h21(c + 3.1), h21(c + 7.7)) - .5) * .5; float r = length(o), w = sin((r - ph * .42) * 60.) * smoothstep(.10, .0, abs(r - ph * .42)) * (1. - ph); g += o / max(r, .01) * w; } return g; }
`;
const ROAD_FS = /* glsl */ `
in vec3 vP, vG; in vec4 vR, vK; uniform sampler2DArray uGroundC, uGroundN; uniform float uCan, uTrk, uHalf, uStart, uLen, uFlood; uniform vec3 uKa, uKb, uDust; uniform vec4 uCarO[8]; uniform vec4 uCarA[8]; uniform int uCarN;
${SSR}
float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
// black lines left by others: pairs of them, laid down out of a slide or under brakes, each stretch of road its own
float marks(float d, float s, float line, float amt) { float m = 0.; for (int k = 0; k < 2; k++) { float L = k == 0 ? 41. : 67., c = floor(s / L); for (int j = 0; j < 2; j++) { float id = c - float(j), h = h21(vec2(id, float(k) * 7. + 3.)); if (h > amt) continue; float h2 = h21(vec2(id + 9., 5.)), h3 = h21(vec2(id, 21.)), t = (s - id * L) / (L * (.55 + .9 * h2)); if (t < 0. || t > 1.) continue; float o = d - line - (h3 - .5) * 3.4 - (h2 - .5) * 5. * t * t, w = .10 + .05 * h3, gap = .77 + .06 * h2, e = abs(abs(o) - gap); m = max(m, smoothstep(w + .03, w - .02, e) * smoothstep(0., .12, t) * smoothstep(1., .55, t) * (.45 + .55 * h3) * (.75 + .25 * step(.0, sin(d * 90.)))); } } return m; }
void main() {
  float d = vR.x, s = vR.y; vec3 T = normalize(vec3(vR.z, 0., vR.w)), Rt = vec3(-T.z, 0., T.x), Ng = normalize(vG); float dc = distance(vP, cameraPosition), a = abs(d);
  vec2 p = vP.xz; float det = 1. - smoothstep(14., 70., dc); vec3 tx = texture(uGroundC, vec3(p * .667, 4.)).rgb, tn = texture(uGroundN, vec3(p * .667, 4.)).xyz; vec3 tx2 = texture(uGroundC, vec3(p.yx * .21, 4.)).rgb;
  float m1 = vn(p * .11), m2 = vn(p * .7), m3 = vn(vec2(d * 1.6, s * .045)), m4 = vn(p * 2.9); vec3 c = mix(tx, tx2, .35) * (1.35 + .55 * m1);
  float rut = 0., pnt = 0., patchy = 0., kb = 0.; vec3 kc = vec3(0.);
  if (uTrk > .5) {
    // a circuit: one even mat, laid in long lanes; rubber where the cars run, marbles beside it, dust at the edges
    c *= 1.05; float lj = abs(fract((d + uHalf) / 4.1) - .5) * 4.1; c *= 1. - .22 * smoothstep(.03, .008, abs(lj - 2.05)) * det; float o = d - vK.x, run = exp(-o * o / 3.6), tq = (abs(o) - .80) / .36, two = exp(-tq * tq); float br = .55 + .45 * m3; rut = run * .5; c *= 1. - run * (.20 + .16 * two) * br; c *= 1. + .10 * smoothstep(2.2, 3.6, abs(o)); float dust = smoothstep(uHalf - 2.4, uHalf, a) * (.35 + .65 * m1) * (1. - run); c = mix(c, uDust, dust * .30);
    if (dc < 130.) { float mk = marks(d, s, vK.x, .62) * step(a, uHalf + .1) * (1. - smoothstep(90., 130., dc)); c *= 1. - .62 * mk; /* the mat has been cut and laid again here and there; fine cracks sealed with tar */ float pc = step(.84, h21(vec2(floor(s / 31.), 4.))) * smoothstep(.03, .0, box(vec2(mod(s, 31.) - 15., d - (h21(vec2(floor(s / 31.), 6.)) - .5) * 6.), vec2(5. + 6. * h21(vec2(floor(s / 31.), 8.)), 1.9))); c *= 1. - .16 * pc; float ck = abs(vn(vec2(s * .21, d * .9) + m4 * .2) - .5); c *= 1. - .5 * smoothstep(.010, .003, ck) * smoothstep(.52, .68, m1) * det; c *= 1. + .30 * (h21(floor(p * 95.)) - .5) * (1. - smoothstep(4., 13., dc)); }
    float aa = max(fwidth(d), .004), ph = max(fwidth(s), .01); pnt = smoothstep(.09 + aa, .09, abs(a - uHalf + .16)); float q = s - uStart; q -= uLen * floor(q / uLen + .5);
    // the line, and boxes for the grid
    pnt = max(pnt, smoothstep(.28 + ph, .28, abs(q)) * step(a, uHalf - .3)); float gq = mod(-q, 16.), sd = d > 0. ? 1. : -1., gb = sd > 0. ? gq : mod(-q + 8., 16.); if (q < -1. && q > -110.) pnt = max(pnt, max(smoothstep(.07 + ph, .07, abs(gb - 8.)) * step(abs(a - 3.0), 1.35), smoothstep(.06 + aa, .06, abs(abs(a - 3.0) - 1.32)) * step(8., gb) * step(gb, 9.6)));
    pnt *= smoothstep(.05, .40, m4 * .5 + m2 * .35 + tn.z * .35) * (1. - .35 * run); c = mix(c, vec3(.66, .66, .63) * (.85 + .2 * m2), pnt);
    // kerbs: painted concrete, worn to grey where wheels ride them
    kb = smoothstep(uHalf - .005, uHalf + .005, a); if (kb > 0.) { float st = smoothstep(-ph, ph, abs(mod(s, 3.) - 1.5) - .75); kc = mix(uKa, uKb, st) * (.80 + .3 * m4) * (.75 + .25 * smoothstep(0., .25, abs(fract(s / .7) - .5))); kc = mix(kc, tx * 1.6, smoothstep(.62, .85, m2 * .6 + m4 * .4) * .5 + .25 * smoothstep(uHalf + .5, uHalf, a)); c = kc; pnt = 1.; }
  } else {
  // two lanes of wheel tracks, polished and slightly sunk; tar-sealed cracks; an old repair here and there
  float lane = abs(a - 2.55), rq = (lane - .82) / .34; rut = exp(-rq * rq); c *= 1. + .16 * rut - .10 * smoothstep(.35, .0, abs(lane)) ; float jt = abs(d + .02 + .03 * m2) ; c *= 1. - .5 * smoothstep(.02, .006, jt);
  patchy = step(.80, h21(vec2(floor(s / 23.), step(0., d) + 3.))) * smoothstep(.02, .0, box(vec2(mod(s, 23.) - 11., a - 2.6), vec2(4. + 5. * h21(vec2(floor(s / 23.), 9.)), 1.7))); c = mix(c, c * .62, patchy); if (dc < 70.) c *= 1. - .5 * marks(d, s, sign(d) * 2.3, .22) * (1. - smoothstep(45., 70., dc)); float ck = abs(vn(vec2(s * .28, d * 1.1) + m4 * .16) - .5); c *= 1. - .55 * smoothstep(.012, .003, ck) * smoothstep(.55, .7, m1) * det;
  // paint
  float aa = max(fwidth(d), .004), edge = smoothstep(.075 + aa, .075, abs(a - 5.02)) * (1. - vK.z * step(0., d) ) * (1. - vK.w * step(d, 0.)); float ds = mod(s, 9.); float ph = max(fwidth(s), .01); float cen = smoothstep(.065 + aa, .065, a) * smoothstep(0., ph, ds) * smoothstep(4.2 + ph, 4.2, ds) * (1. - max(vK.z, vK.w)); float wear = smoothstep(.12, .55, m4 * .5 + m2 * .35 + tn.z * .35); pnt = max(edge, cen) * vK.y * wear; c = mix(c, vec3(.60, .60, .57) * (.8 + .3 * m2), pnt); }
  // the film of water: the tracks and hollows hold it, the crown sheds it
  float low = .32 * rut + .55 * smoothstep(.38, .72, m1 * .55 + m3 * .55) + .32 * smoothstep(4.4, 5.6, a) - .10 * smoothstep(1.1, 0., a) + (m2 - .5) * .35; float pud = uWet * smoothstep(.50, .86, low + uRain * .06); float film = uWet * (.45 + .55 * smoothstep(.1, .6, low));
  if (kb > 0.) { pud *= .2; film *= .7; } c *= mix(1., .52, film); vec2 mn = (tn.xy * 2. - 1.) * det * (1. - pud * .96) * mix(1., .5, film); vec3 N = normalize(Ng + (vec3(mn.x, 0., -mn.y)) * .55); if (uRain > .02) { vec2 rp = ripple(p, uTime) * uRain * (1. - smoothstep(6., 26., dc)) * (.35 + .65 * pud); N = normalize(N + vec3(rp.x, 0., rp.y) * .22); }
  float rough = mix(mix(.62, .27 - .08 * m2, film), .035, pud); vec3 V = normalize(cameraPosition - vP); float nv = sat(dot(N, V)); 
  // the cars' own shade on the road
  float occ = 1.; for (int i = 0; i < 8; i++) { if (i >= uCarN) break; vec2 q = p - uCarO[i].xy; vec2 l = vec2(dot(q, vec2(uCarO[i].w, -uCarO[i].z)), dot(q, vec2(uCarO[i].z, uCarO[i].w))); float bd = box(l, uCarA[i].xy - .25); occ *= mix(1., smoothstep(-.35, .95, bd) * .93 + .07, uCarA[i].z); }
  vec3 o0 = vec3(0.); float vis = skyVis(vP, 0.); float sh = uSunC.r > .001 ? (uShOn > .5 && dc < 95. ? sunShadow(vP, Ng) : dapple(vP, 0.)) : 0.; if (uWet < .01) { vec3 H = normalize(V + uSunD); o0 = uSunC * sh * ggx(N, H, .55) * .018 + mix(uSkyH, uSkyZ, .5) * vis * pow(1. - nv, 5.) * .16; } vec3 L = (ambient(N, vis) + uSunC * sh * sat(dot(N, uSunD))) * occ + lamps(vP, N, .1); vec3 o = c * L + o0 * occ;
  if (uWet > .01) {
    vec3 Nr = normalize(N + noiseN(p, rough * .85)); vec3 R = reflect(-V, Nr); R.y = max(R.y, .012); R = normalize(R); float f = (.022 + .978 * pow(1. - nv, 5.)) ; f *= mix(.80, 1., pud) * film / (1. + rough * .9 * (1. - nv)); f = min(f, .88); vec3 env = envCol(R, rough, uCan * smoothstep(.15, .5, cover(p) + .1), T, s, d, uGnd * .4) * mix(1., occ, .7); vec4 h = trace(vP + Ng * .02, R, ign(gl_FragCoord.xy + 31.)); env = mix(env, h.rgb, h.a); o = mix(o, env, f);
    o += uSunC * sh * occ * ggx(N, normalize(V + uSunD), max(rough, .12)) * .05 * film;
    vec3 Hl; for (int i = 0; i < 10; i++) { if (i >= uLampN) break; vec3 dl = uLampP[i].xyz - vP; float r2 = dot(dl, dl); if (r2 > uLampP[i].w * uLampP[i].w * 4.) continue; dl = normalize(dl); o += uLampC[i] * ggx(N, normalize(V + dl), max(rough, .16)) * .010 * film / (1. + r2 * .02) * (uLampD[i].w > 0. ? smoothstep(uLampD[i].w, 1., dot(-dl, uLampD[i].xyz)) : 0.); }
  }
  oC = vec4(safe(fogged(o, vP)), 1.);
}`;
const LAKE_FS = /* glsl */ `
in vec3 vP; uniform float uCan, uSea;
${SSR}
float hgt(vec2 p, float t) { float h = 0., a = 1.; mat2 m = mat2(.8, .6, -.6, .8); for (int i = 0; i < 4; i++) { p = m * p * 1.9 + 3.1; h += a * abs(vn(p + t * (.6 + float(i) * .25)) - .5); a *= .52; } return h; }
void main() {
  vec2 p = vP.xz; float dc = distance(vP, cameraPosition), k = 1. - smoothstep(60., 900., dc); vec2 g;
  if (uSea > .5) { float e = .5, t = uTime * .55, s1 = .16; float h0 = hgt(p * s1, t); g = -vec2(hgt((p + vec2(e, 0.)) * s1, t) - h0, hgt((p + vec2(0., e)) * s1, t) - h0) * 1.5 + (vec2(vn(p * 1.7 + uTime * 1.2), vn(p * 1.7 - uTime + 9.)) - .5) * .12 * k; g *= .35 + .65 * k; }
  else g = (vec2(vn(p * .55 + uTime * .5) - vn(p * .55 + vec2(.6, 0.) + uTime * .5), vn(p * .6 - uTime * .4) - vn(p * .6 + vec2(0., .6) - uTime * .4)) * .08 + (vec2(vn(p * 2.4 + uTime), vn(p * 2.4 - uTime + 9.)) - .5) * .035) * k;
  vec3 N = normalize(vec3(g.x, 1., g.y)); if (uRain > .02) { vec2 r = ripple(p, uTime) * uRain * (1. - smoothstep(8., 40., dc)) * .2; N = normalize(N + vec3(r.x, 0., r.y)); }
  vec3 V = normalize(cameraPosition - vP), R = reflect(-V, N); R.y = max(R.y, .01); float f = .02 + .98 * pow(1. - sat(dot(N, V)), 5.); if (uSea > .5) f = min(f, .62); vec3 sk = skyCol(normalize(R)); vec3 e, b;
  if (uSea > .5) {
    e = skyAt(normalize(R), 2.) + uSunC * (.55 * pow(sat(dot(normalize(R), uSunD)), 220.) + .05 * pow(sat(dot(normalize(R), uSunD)), 18.)); vec2 sc = gl_FragCoord.xy / uRes; float zv = -(viewMatrix * vec4(vP, 1.)).z, dep = max(0., linZ(textureLod(uDepth, sc, 0.).r) - zv) * abs(V.y) ; vec3 lit = (uSkyZ + uSkyH) * .5 + uSunC * .16 * sat(uSunD.y + .1);
    b = mix(vec3(.105, .17, .145), vec3(.006, .042, .060), 1. - exp(-dep * .30)) * lit; float line = dep + .9 * (vn(p * .22 + uTime * .12) - .5) + .35 * sin(uTime * .7 + vn(p * .03) * 9.); float fm = smoothstep(.95, .1, line) * smoothstep(.30, .62, vn(p * 1.1 + uTime * .2) * .6 + vn(p * 3.7) * .4); fm = max(fm, .55 * smoothstep(.80, .90, vn(p * vec2(.09, .05) + uTime * .06) * .55 + vn(p * .7) * .45) * k); o_foam(b, f, fm, lit); }
  else { float ang = R.y; sk = mix(mix(vec3(.02, .035, .02) * (uSkyH + uSkyZ), uFogC, .45), sk, smoothstep(.05, .26, ang + (vn(vec2(atan(R.x, R.z) * 26., 1.)) - .5) * .14)); vec4 h = trace(vP, normalize(R), ign(gl_FragCoord.xy)); e = mix(sk, h.rgb, h.a); b = vec3(.010, .026, .024) * (uSkyZ + uSkyH) + uSunC * .004; }
  oC = vec4(safe(fogged(mix(b, e, f), vP)), 1.);
}`.replace('void main() {', 'void o_foam(inout vec3 b, inout float f, float fm, vec3 lit) { b = mix(b, vec3(.62, .66, .66) * lit, fm); f *= 1. - fm * .9; }\nvoid main() {');

export class RoadMesh {
  group = new THREE.Group(); mat: THREE.ShaderMaterial; lake: THREE.ShaderMaterial; u: Record<string, THREE.IUniform>;
  constructor(w: World, tex: { groundC: THREE.Texture; groundN: THREE.Texture }) {
    const u = this.u = { uColor: { value: null }, uDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjI: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uCamF: { value: new THREE.Vector2(.3, 6000) }, uSteps: { value: 26 }, uCan: { value: 1 }, uGroundC: { value: tex.groundC }, uGroundN: { value: tex.groundN }, uCarO: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uCarA: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uCarN: { value: 0 }, uTrk: { value: w.single ? 1 : 0 }, uHalf: { value: ROAD_W }, uStart: { value: w.roads[0].start ?? 0 }, uLen: { value: w.roads[0].len }, uSea: { value: w.single ? 1 : 0 }, uFlood: U.uFlood, uKa: { value: new THREE.Color(w.roads[0].track?.kerb[0] ?? '#c8261e') }, uKb: { value: new THREE.Color(w.roads[0].track?.kerb[1] ?? '#ecece8') }, uDust: { value: new THREE.Vector3(...({ desert: [.30, .22, .14], sand: [.30, .23, .15], red: [.30, .115, .06] } as Record<string, number[]>)[w.place.ground[3]] ?? [.12, .11, .09]) } };
    this.mat = mat({ name: 'road', u, vs: `in vec4 aR, aK; in vec3 aG; out vec3 vP, vG; out vec4 vR, vK; void main() { vP = position; vG = aG; vR = aR; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fs: ROAD_FS, lvs: ROAD_LVS, lfs: ROAD_LFS });
    this.lake = mat({ name: 'lake', u, vs: `out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fs: LAKE_FS, lfs: LAKE_LFS });
    const KD = w.single ? [.06, .45, KERB] : [], DS = [...KD.map((k) => -ROAD_W - k).reverse(), -ROAD_W, -3.4, 0, 3.4, ROAD_W, ...KD.map((k) => ROAD_W + k)], nd = DS.length;
    for (const r of w.roads) {
      // where another road is joining: its edge line stops, and the lower-numbered road's asphalt lies on top
      const jl = new Float32Array(r.n), jr = new Float32Array(r.n), sink = new Float32Array(r.n), line = new Float32Array(r.n).fill(1);
      for (let i = 0; i < r.n; i++) { const h = w.near(r.x[i], r.z[i], 14, -1, r.id); if (!h) continue; const a = Math.abs(h.d); if (r.id > h.road.id) { sink[i] = a < 12 ? .022 : 0; line[i] = a > 10.8 ? 1 : 0; } else if (a < 12.4 && a > .5) { const px = -h.tz * -h.d, pz = h.tx * -h.d; const side = px * -r.tz[i] + pz * r.tx[i]; side > 0 ? jr[i] = 1 : jl[i] = 1; } }
      const C = LEAN ? 180 : 60; for (let a = 0; a < r.n - (r.closed ? 0 : 1); a += C) {
        const m0 = Math.min(C, (r.closed ? r.n : r.n - 1) - a) + 1, P: number[] = [], R: number[] = [], K: number[] = [], G: number[] = [], I: number[] = [];
        for (let k = 0; k < m0; k++) { const i = (a + k) % r.n, gi = r.closed ? (i + 2) % r.n : Math.min(r.n - 1, i + 2), gj = r.closed ? (i + r.n - 2) % r.n : Math.max(0, i - 2), gr = (r.y[gi] - r.y[gj]) / 8, s = (a + k) * (r.closed ? r.len / r.n : r.len / (r.n - 1)); for (let q = 0; q < nd; q++) { const d = DS[q]; const over = Math.abs(d) - ROAD_W, kf = over > .01 ? r.kerb![d > 0 ? 1 : 0][i] : 0; P.push(r.x[i] - r.tz[i] * d, r.y[i] + w.section(d, r.bank[i]) - sink[i] + (over > .01 ? (kf > .02 ? kf * (over < .1 ? .008 : over < .6 ? .05 : .055) : -.12) : 0), r.z[i] + r.tx[i] * d); R.push(d, s, r.tx[i], r.tz[i]); K.push(r.line ? r.line[i] : r.bank[i], line[i], jr[i], jl[i]); G.push(-r.tx[i] * gr + r.tz[i] * r.bank[i], 1, -r.tz[i] * gr - r.tx[i] * r.bank[i]); if (k < m0 - 1 && q < nd - 1) { const v = k * nd + q; I.push(v, v + 1, v + nd, v + 1, v + nd + 1, v + nd); } } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setAttribute('aG', new THREE.Float32BufferAttribute(G, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.mat); m.matrixAutoUpdate = false; m.renderOrder = r.id; this.group.add(m);
      }
    }
    if (w.single && w.water < -1e8) return; const g = w.single ? new THREE.PlaneGeometry(14000, 14000, 1, 1) : new THREE.PlaneGeometry(1000, 1100, 1, 1); g.rotateX(-Math.PI / 2); if (w.single) g.translate(0, w.water, 0); else g.translate(Math.min(LAKE.x, HALF - 440), LAKE.y, LAKE.z); const m = new THREE.Mesh(g, this.lake); this.group.add(m);
  }
}
