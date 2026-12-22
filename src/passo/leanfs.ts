/** the lean way's own shaders (see lean.ts): one or two pictures a surface, light worked out at the corners wherever nobody would tell */
export const CAR_HEAD = /* glsl */ `
in vec3 vP, vN, vL, vW; in vec4 vC; in vec2 vUv; flat in int vM; in float vA, vD, vHot; uniform vec4 uLost, uDim; uniform int uPiece; uniform sampler2D uSkin, uPlates; uniform vec3 uPaint, uPaint2; uniform vec4 uRoad, uState, uFinish; uniform float uCan, uSee, uCut, uTR; uniform mat4 uCar;
int partOf(vec3 p) { float r = (vn(p.xy * 9. + p.z * 5.) - .5) * .07; if (p.z > uDim.x - .40 + r && p.y < .575 + r) return 0; if (p.z < uDim.y + .36 + r && p.y < .60 + r) return 1; if (abs(p.x) > uDim.z - .045 && p.y > .80 && p.y < 1.16 && p.z > .12 && p.z < 1.05) return p.x > 0. ? 2 : 3; return -1; }
void main() {
  #ifndef WHEEL
  if (uPiece >= 0) { if (partOf(vL) != uPiece) discard; } else if (uLost.x + uLost.y + uLost.z + uLost.w > .5) { int q = partOf(vL); if (q >= 0 && uLost[q] > .5) discard; }
  if (uCut > .5 && vL.z < .86) discard;
  #endif
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), Ng = N; if (!gl_FrontFacing) N = -N; vec3 T = vec3(uRoad.z, 0., uRoad.w); float vis = skyVis(vP, vL.y + .4), ao = vA, near = 0.; int k = vM; vec3 c = vec3(.02), em = vec3(0.); float rough = .5, coat = 0., met = 0., gap = 1.; bool glass = false; float nv = sat(dot(N, V));
  if (k == 0) { c = mix(uPaint2, uPaint, nv * sqrt(nv)); met = uFinish.x * .55; rough = uFinish.y; coat = 1.; float gr = smoothstep(.55, .14, vL.y) * .5 * uWet * vn(vL.zy * vec2(9., 14.)); c = mix(c, vec3(.075, .066, .055), gr); coat -= gr; }
`;
export const CAR_TAIL = /* glsl */ `
  if (vD > .012) { float a = vn(vL.zy * vec2(3.1, 21.) + vL.x * 6.), g = vn(vL.xz * 26. + vL.y * 19.), d = sat(vD * 1.15);
    if (glass) { if (d > .62 + .3 * g) discard; vec2 q = floor((abs(Ng.x) > .6 ? vL.zy : vL.xy) * 34.); if (h21(q) < d * 1.1) { glass = false; c = vec3(.5); coat = .5; } }
    else if (k == 6 || k == 7 || k == 13 || k == 14 || k == 15 || k == 22) { float dead = smoothstep(.22, .42, d); em *= 1. - dead; c *= 1. - .6 * dead; coat *= 1. - .7 * dead; }
    else if (k == 0 || k == 1 || k == 10 || k == 12 || k >= 19) { float s1 = smoothstep(1.0 - d * .62, 1.1 - d * .52, a * .72 + g * .4), s2 = smoothstep(1.12 - d * .42, 1.22 - d * .36, a * .6 + g * .55); c = mix(mix(c, k == 0 ? vec3(.26) : vec3(.05), s1 * .9), vec3(.24), s2 * (k == 0 ? 1. : .3)); coat *= 1. - .92 * max(s1, s2); c *= 1. - .35 * smoothstep(.35, .95, d) * g; N = normalize(N + mat3(uCar) * vec3(0., g - .5, a - .5) * .35 * d); } }
  vec3 R = reflect(-V, N), gnd = (uGnd * .5 + uSkyH * .10) * (.4 + .6 * vis); float f5 = 1. - nv; f5 *= f5 * f5 * f5 * f5; float sh = uSunC.r > .001 ? dapple(vP, vL.y) : 0.; vec3 e = envCol(R, coat > 0. || glass ? .05 : max(rough, .15), uCan, T, uRoad.x + vL.z, uRoad.y - vL.x, gnd), H = normalize(V + uSunD);
  if (glass) { oC = vec4(fogged(vec3(.006, .007, .008) * (uSkyZ.g + .2) + e * (.045 + .955 * f5) * 1.5 + uSunC * sh * ggx(N, H, .1) * .05, vP), 1.); return; }
  vec3 L = ambient(N, vis) * ao + uSunC * sh * sat(dot(N, uSunD)) + lamps(vP, N, .1), Fm = mix(vec3(.04), c, met), o = c * (1. - met * .8) * L + e * Fm * (met > .5 ? 1. : .55) * smoothstep(0., .5, ao);
  if (coat > 0.) { float f = (.055 + .82 * f5) * coat; o = o * (1. - f) + e * f * smoothstep(0., .5, ao) + uSunC * sh * ggx(N, H, .11) * .07 * coat; }
  oC = vec4(fogged(o + em, vP), 1.);
}`;
export const FLORA_LVS = /* glsl */ `
in vec4 aNor, aX; in vec2 aUv; in vec4 iA, iB; out vec2 vUv; out vec3 vLit, vP; out float vHz; flat out int vK; uniform float uWind; uniform vec3 uTA, uTB;
void main() {
  float d = distance(iA.xz, cameraPosition.xz); if ((iB.z > 0. && d < iB.z) || (iB.w > 0. && d > iB.w)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float c = cos(iB.x), s = sin(iB.x); vec3 p = position * iA.w; p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); vec3 n = vec3(aNor.x * c + aNor.z * s, aNor.y, -aNor.x * s + aNor.z * c); float ph = aX.z * 6.283 + iB.x * 3.; p.xz += vec2(sin(uTime * 1.1 + ph), cos(uTime * .9 + ph * 1.3)) * uWind * aX.y * .16 * iA.w;
  vP = p + iA.xyz; vUv = aUv * 32.; int k = int(aX.x * 255. + .5); vK = k; float r = fract(iB.y * 7.31), ao = aNor.w; vec3 tint = mix(vec3(.80, .86, .82), vec3(1.16, 1.08, .92), iB.y) * (.84 + .34 * r) * mix(uTA, uTB, fract(iB.y * 5.17 + .3 * aX.w));
  #ifdef BAKE
  vLit = vec3(ao * (.62 + .38 * n.y)) * (k == 0 ? (.72 + .4 * aX.z) * vec3(.92, .86, .95) : vec3(1.)); vHz = 0.;
  #else
  vec3 N = normalize(n); float vis = skyVis(vP, p.y + 1.5), sh = uSunC.r > .001 ? dapple(vP, p.y) : 0., nl = dot(N, uSunD); vec3 L = ambient(N, vis) * ao + lamps(vP, N, .4);
  if (k == 0) { vec3 V = normalize(cameraPosition - vP); float b = sat(dot(-V, uSunD)); b *= b * b * b; L += uSunC * sh * sat(nl * .75 + .25) * .62 * (.45 + .55 * ao); L += vec3(1.25, 1.35, .60) * uSunC * sh * (.09 + .6 * b) * (.4 + .6 * ao) + vec3(1.2, 1.25, .6) * uSkyZ * vis * .10; L *= tint * (.72 + .4 * aX.z) * vec3(.92, .86, .95); }
  else L += uSunC * sh * sat(nl) * (.45 + .55 * ao); vLit = L; vHz = haze(vP);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
export const FLORA_LFS = /* glsl */ `
in vec2 vUv; in vec3 vLit, vP; in float vHz; flat in int vK; uniform sampler2D uLeaf; uniform sampler2DArray uBarkC, uGroundC; uniform float uMoss, uCactus;
void main() { vec3 a; if (vK == 0) { vec4 t = texture(uLeaf, vUv); if (t.a < .36) discard; a = t.rgb; } else if (vK < 3) a = texture(uBarkC, vec3(vUv * vec2(1., .9), float(vK - 1))).rgb * mix(1., .62, uWet); else if (vK == 3 && uCactus > .5) a = vec3(.20, .22, .13) * (.75 + .5 * vn(vP.xz * 30. + vP.y * 2.)); else if (vK == 3) { a = texture(uGroundC, vec3(vP.xz * .45 + vP.y * .3, 2.)).rgb; a = mix(a, vec3(.05, .085, .018), uMoss * .7 * smoothstep(.4, .75, vn(vP.xz * 2.3))) * mix(1., .65, uWet); } else a = vec3(.21, .14, .08);
  #ifdef BAKE
  oC = vec4(sqrt(a * vLit), 1.);
  #else
  oC = vec4(mix(a * vLit, uHazeC, vHz), 1.);
  #endif
}`;
export const IMP_LVS = /* glsl */ `
in vec4 iA, iB; out vec2 vUv, vQ; out vec3 vLit; out float vHz; uniform vec4 uBox[7]; uniform vec3 uIA[7], uIB[7]; uniform float uFar, uRows;
void main() { vec3 toC = cameraPosition - iA.xyz; float d = length(toC.xz); if (d < iB.w || d > uFar) { gl_Position = vec4(2., 2., 2., 1.); return; }
  int pr = int(iB.z + .5); vec4 b = uBox[pr]; vec2 f = toC.xz / max(d, .01), q = position.xy; vec3 x = vec3(f.y, 0., -f.x), p = iA.xyz + (x * q.x * b.x + vec3(0., q.y * b.y - b.z, 0.)) * iA.w; float a = mod((atan(f.x, f.y) - iB.x) / 6.2831853 * 8. + .5, 8.); vQ = vec2(q.x + .5, q.y); vUv = (vec2(floor(a), float(pr)) + vQ) / vec2(8., uRows);
  float up = q.y * b.y * iA.w, vis = skyVis(p, up + 1.5), sh = dapple(p, up) * .8, bk = sat(dot(normalize(p - cameraPosition), uSunD)), r = fract(iB.y * 7.31); bk *= bk * bk * bk; vec3 N = normalize(vec3(f.x, .7, f.y)); vec3 tint = mix(vec3(.80, .86, .82), vec3(1.16, 1.08, .92), iB.y) * (.84 + .34 * r) * mix(uIA[pr], uIB[pr], fract(iB.y * 5.17 + .15));
  vLit = tint * 1.2 * (ambient(N, vis) + uSunC * sh * (sat(dot(N, uSunD) * .75 + .25) * .62 + .07 + .5 * bk) + uSkyZ * vis * .10); vHz = haze(p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export const IMP_LFS = /* glsl */ `
in vec2 vUv, vQ; in vec3 vLit; in float vHz; uniform sampler2D uImpC;
void main() { vec4 t = texture(uImpC, vUv, -.6); if (t.a < .40) discard; vec3 a = t.rgb / max(t.a, .05); oC = vec4(mix(a * a * vLit, uHazeC, vHz), 1.); }`;
export const PROPS_LIGHT = /* glsl */ `{ vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0. && vK.x < 11.5) N = -N; float vis = skyVis(vP, 2.), sh = uSunC.r > .001 ? dapple(vP, 2.) : 0.; vLit = ambient(N, vis) * vK.y + uSunC * sh * sat(vK.x > 11.5 ? dot(N, uSunD) * .6 + .4 : dot(N, uSunD)) + lamps(vP, N, .1); vec3 R = reflect(-V, N); float f = 1. - sat(dot(N, V)); f *= f * f * f * f; vEnv = vec4(mix(mix(uGnd * .5, uSkyH, smoothstep(-.3, .3, R.y)), uSkyZ, sat(R.y)) * (vis * .85 + .1), f); vHz = haze(vP); vDc = distance(vP, cameraPosition); } gl_Position =`;
export const PROPS_LFS = /* glsl */ `
in vec3 vP, vN, vC, vLit; in vec2 vUv, vK; in vec4 vEnv; in float vHz, vDc; uniform sampler2D uSigns, uCrowd; uniform sampler2DArray uGroundC; uniform float uGoL;
void main() { int k = int(vK.x + .5);
  if (k == 10) { if (abs(fract(vUv.y / 1.03) - .5) < .485) { if (vDc > 13.) discard; vec2 f = abs(fract(vec2(vUv.x + vUv.y, vUv.x - vUv.y) / .15) - .5); if (max(f.x, f.y) < .45) discard; } }
  vec3 c = vC * vC, em = vec3(0.); float met = 0., gl = .15;
  if (k == 12) { float sd = vC.r * 17.3 + vC.g * 5.1, st = step(.45, vUv.y), on = step(.5, fract(uTime * mix(.13 + .10 * vC.b, .8 + 1.3 * vC.b, st) + sd)); vec4 t = texture(uCrowd, vec2(vUv.x, vUv.y + .25 * on)); if (t.a < .42) discard; c = t.rgb * (.55 + .55 * fract(vC * vec3(7.1, 9.7, 12.3))) * 1.05; gl = 0.; }
  else if (k == 1 || k == 10) { met = 1.; c *= .72 + .5 * vn(vP.xz * 3. + vP.y * 5.); } else if (k == 2 || k == 3) { if (k == 3) c = texture(uSigns, vUv).rgb * .62; em = c * uNight * .35; }
  else if (k == 4) gl = 1.2; else if (k == 5) em = c * mix(.55, 6., uNight); else if (k == 11) { em = c * 5. * uGoL; c *= .15; } else if (k == 6) c *= texture(uGroundC, vec3(vUv * 32. - 16., 2.)).rgb * 5.2; else if (k == 7) c *= .68 + .62 * vn((vUv * 32. - 16.) * vec2(9., 60.)); else if (k == 8) { vec2 q = (vUv * 32. - 16.) * vec2(14., 10.); c *= (.7 + .6 * h21(floor(q))) * (.55 + .45 * smoothstep(0., .22, fract(q.y))); }
  if (k != 4 && k != 5) c *= mix(1., .72, uWet); vec3 o = c * vLit * (met > .5 ? .5 : 1.) + vEnv.rgb * (met > .5 ? c * 1.2 : vec3((.04 + .9 * vEnv.w) * gl)) * vK.y + em; oC = vec4(mix(o, uHazeC, vHz), 1.); }`;
export const ROAD_LVS = /* glsl */ `in vec4 aR, aK; in vec3 aG; out vec3 vP; out vec4 vR, vK, vAmb; out vec3 vSun; void main() { vP = position; vR = aR; vK = aK; vec3 N = normalize(aG); vAmb = vec4(ambient(N, skyVis(vP, 0.)), haze(vP)); vSun = uSunC * sat(dot(N, uSunD)); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const ROAD_LFS = /* glsl */ `
in vec3 vP, vSun; in vec4 vR, vK, vAmb; uniform sampler2DArray uGroundC; uniform float uCan, uTrk, uHalf, uStart, uLen; uniform vec3 uKa, uKb, uDust;
float mark(float d, float s, float line, float amt) { float id = floor(s / 53.), h = h21(vec2(id, 3.)); if (h > amt) return 0.; float h2 = h21(vec2(id + 9., 5.)), t = (s - id * 53.) / 53., o = d - line - (h - .3) * 4. - (h2 - .5) * 5. * t * t, e = abs(abs(o) - .8); return smoothstep(.15, .09, e) * smoothstep(0., .12, t) * smoothstep(1., .55, t) * (.45 + .55 * h2); }
void main() {
  float d = vR.x, s = vR.y, a = abs(d), dc = distance(vP, cameraPosition); vec2 p = vP.xz; vec3 c = texture(uGroundC, vec3(p * .5, 4.)).rgb; float m1 = vn(p * .11), m2 = vn(p * .9 + 5.), m3 = vn(vec2(d * 1.6, s * .045)); c *= 1.35 + .55 * m1; float pnt = 0., rut = 0., film = 0., pud = 0., aa = max(fwidth(d), .004), ph = max(fwidth(s), .01);
  if (uTrk > .5) { float o = d - vK.x, run = exp(-o * o / 3.6); c *= 1.05 - run * .24 * (.55 + .45 * m3); c = mix(c, uDust, smoothstep(uHalf - 2.4, uHalf, a) * (.35 + .65 * m1) * (1. - run) * .3); if (dc < 90.) { c *= 1. - .55 * mark(d, s, vK.x, .62) * step(a, uHalf + .1); c *= 1. - .2 * smoothstep(.05, .02, abs(abs(fract((d + uHalf) / 4.1) - .5) * 4.1 - 2.05)) * smoothstep(60., 20., dc); }
    pnt = smoothstep(.09 + aa, .09, abs(a - uHalf + .16)); float q = s - uStart; q -= uLen * floor(q / uLen + .5); if (q < 1. && q > -112.) { pnt = max(pnt, smoothstep(.28 + ph, .28, abs(q)) * step(a, uHalf - .3)); float gb = d > 0. ? mod(-q, 16.) : mod(-q + 8., 16.); if (q < -1.) pnt = max(pnt, max(smoothstep(.07 + ph, .07, abs(gb - 8.)) * step(abs(a - 3.0), 1.35), smoothstep(.06 + aa, .06, abs(abs(a - 3.0) - 1.32)) * step(8., gb) * step(gb, 9.6))); }
    c = mix(c, vec3(.60) * (.85 + .2 * m2), pnt * (.75 + .25 * m2)); if (a > uHalf) { float st = smoothstep(-ph, ph, abs(mod(s, 3.) - 1.5) - .75); c = mix(uKa, uKb, st) * (.62 + .4 * m2); rut = -.4; } }
  else { float lane = (abs(a - 2.55) - .82) / .34; rut = exp(-lane * lane); c *= 1. + .16 * rut; c *= 1. - .45 * smoothstep(.03, .01, abs(d + .02)); float ds = mod(s, 9.); pnt = max(smoothstep(.075 + aa, .075, abs(a - 5.02)) * (1. - vK.z * step(0., d)) * (1. - vK.w * step(d, 0.)), smoothstep(.065 + aa, .065, a) * smoothstep(0., ph, ds) * smoothstep(4.2 + ph, 4.2, ds) * (1. - max(vK.z, vK.w))) * vK.y; c = mix(c, vec3(.58) * (.8 + .3 * m2), pnt * smoothstep(.1, .5, m2 + .15)); if (dc < 70.) c *= 1. - .4 * mark(d, s, sign(d) * 2.3, .22); }
  float low = .32 * rut + .55 * smoothstep(.38, .72, m1 * .55 + m3 * .55) + .32 * smoothstep(4.4, 5.6, a) + (m2 - .5) * .35; if (uWet > .01) { pud = uWet * smoothstep(.50, .86, low + uRain * .06); film = uWet * (.45 + .55 * smoothstep(.1, .6, low)); c *= mix(1., .52, film); }
  float sh = uSunC.r > .001 ? dapple(vP, 0.) : 0.; vec3 V = (cameraPosition - vP) / max(dc, .01), N = vec3(0., 1., 0.), o = c * (vAmb.rgb + vSun * sh + lamps(vP, N, .1)); float nv = sat(V.y), f = 1. - nv; f *= f * f * f * f;
  if (uWet > .01) { vec2 w = (vec2(m2, vn(p * 2.3 + 9.)) - .5) * mix(.16, .03, pud); vec3 R = normalize(vec3(-V.x + w.x, V.y, -V.z + w.y)); float k = min((.03 + .97 * f) * mix(.55, 1., pud) * film, .8); o = mix(o, envCol(R, mix(.4, .1, pud), uCan * cover(p), vec3(vR.z, 0., vR.w), s, d, uGnd * .4), k); o += uSunC * sh * ggx(normalize(N + vec3(w.x, 0., w.y)), normalize(V + uSunD), .16) * .05 * film; for (int i = 0; i < 4; i++) { if (i >= uLampN) break; vec3 dl = uLampP[i].xyz - vP; float r2 = dot(dl, dl); if (r2 > 4000.) continue; o += uLampC[i] * ggx(N, normalize(V + normalize(dl)), .2) * .012 * film / (1. + r2 * .02) * (uLampD[i].w > 0. ? smoothstep(uLampD[i].w, 1., dot(-normalize(dl), uLampD[i].xyz)) : 0.); } }
  else o += (uSunC * sh * ggx(N, normalize(V + uSunD), .55) * .018 + uSkyH * f * .10);
  oC = vec4(mix(o, uHazeC, vAmb.a), 1.);
}`;
export const LAKE_LFS = /* glsl */ `in vec3 vP; uniform float uSea;
void main() { vec2 p = vP.xz; vec3 v = cameraPosition - vP; float dc = length(v), k = 1. - smoothstep(60., 900., dc); v /= dc; vec2 g = (vec2(vn(p * .16 + uTime * .3) + .5 * vn(p * .6 - uTime * .5), vn(p * .17 + 9. - uTime * .25) + .5 * vn(p * .63 + uTime * .45)) - .75) * mix(.10, .30, uSea) * (.35 + .65 * k); vec3 N = normalize(vec3(g.x, 1., g.y)), R = reflect(-v, N); R.y = max(R.y, .01); float f = 1. - sat(dot(N, v)); f = .02 + .8 * f * f * f * f * f; vec3 e = mix(uSkyH, uSkyZ, sqrt(R.y)) + uSunC * (.55 * pow(sat(dot(R, uSunD)), 180.) + .05 * pow(sat(dot(R, uSunD)), 18.)), b = (uSea > .5 ? vec3(.010, .050, .068) : vec3(.010, .026, .024)) * (uSkyZ + uSkyH); oC = vec4(fogged(mix(b, e, f), vP), 1.); }`;
export const GROUND_LVS = /* glsl */ `in vec4 aG; in vec3 aN; out vec3 vP, vN; out vec4 vG, vAmb; out vec3 vSun; void main() { vP = position; vN = aN; vG = aG; vec3 N = normalize(aN); vAmb = vec4(ambient(N, skyVis(vP, 0.)) + lamps(vP, N, .2), haze(vP)); vSun = uSunC * sat(dot(N, uSunD)); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const GROUND_LFS = /* glsl */ `
in vec3 vP, vN, vSun; in vec4 vG, vAmb; uniform sampler2DArray uGroundC; uniform vec3 uT0, uT1, uT2, uHigh, uCano; uniform vec4 uMix; uniform float uTrk, uFlood, uSea;
void main() {
  vec2 p = vP.xz; float d = vG.x, wood = cover(p), dc = distance(vP, cameraPosition), far = smoothstep(60., 260., dc), big = vn(p * .035), pat = vn(p * .5); vec3 c; float mv = 1.;
  if (uTrk > .5 && vG.y > .5) { c = texture(uGroundC, vec3(p * .6, 3.)).rgb * 1.35; } else if (uTrk > .5 && vG.z > .5) { c = texture(uGroundC, vec3(p * .5, 4.)).rgb * (1.5 + .5 * big); }
  else { float moss = sat(smoothstep(.62, .30, wood) + smoothstep(12.5, 8.5, d) * .95 * (1. - uTrk) + smoothstep(.50, .78, pat) * .75); moss = mix(moss, smoothstep(.22, .78, pat * .35 + big * .65), uMix.x); c = moss > .5 ? texture(uGroundC, vec3(p * .45, 1.)).rgb * uT1 : texture(uGroundC, vec3(p * .40, 0.)).rgb * uT0; c *= mix(1., .72 + .56 * big, max(uTrk, uMix.x));
    if (uMix.y > .01 && d > 45.) { vec2 g = floor(vec2(p.x / 236., p.y / 290.) + .5); float k = h21(g); c *= mix(vec3(1.), k < .35 ? vec3(1.) : k < .55 ? vec3(1.35, 1.12, .8) : k < .72 ? vec3(3.0, 1.95, 1.2) : k < .86 ? vec3(.75, .92, .8) : vec3(1.9, 1.15, 1.1), smoothstep(45., 75., d) * uMix.y); }
    if (uTrk > .5) c *= 1. + vG.w * (step(.5, fract(dot(p, vec2(.71, .71)) * .11)) * .20 - .10) * (1. - far * .6); else if (d < 8.1) c = mix(c, texture(uGroundC, vec3(p * .9, 3.)).rgb * vec3(.62, .58, .52), smoothstep(8.1, 6.5, d + (pat - .5) * 2.6)); }
  float steep = smoothstep(.80 + uMix.z, .62 + uMix.z, vN.y + (pat - .5) * .16); if (steep > .01) { vec2 w = abs(vN.x) > abs(vN.z) ? vP.zy : vP.xy; vec3 rc = texture(uGroundC, vec3(w * mix(.2, .043, far), 2.)).rgb * uT2 * (.75 + .5 * vn(vec2(vP.y * .22, (vP.x + vP.z) * .006))); c = mix(c, rc, steep); }
  if (dc > 300.) { c = mix(c, uCano * (.55 + .9 * mix(pat, big, .5)), smoothstep(300., 460., dc) * wood); c = mix(c, uHigh * (.7 + .6 * big), smoothstep(uMix.w, uMix.w * 1.27, vP.y + 40. * big) * far * (uHigh.r > .5 ? smoothstep(.30, .72, vN.y) : 1.)); }
  c *= (1. - .45 * smoothstep(uSea + 1.1, uSea + .25, vP.y)) * mix(1., .60, uWet); float sh = uSunC.r > .001 ? dapple(vP, 0.) * mix(1., smoothstep(150., 34., d) * .97 + .03, uFlood) : 0.; oC = vec4(mix(c * (vAmb.rgb + vSun * sh), uHazeC, vAmb.a), 1.);
}`;
export const PUFF_LVS = /* glsl */ `in vec4 iP, iQ; in float iT; out vec2 vQ, vA, vB; out vec3 vCol, vSun; out float vK, vF; flat out float vWet; uniform vec3 uDust;
void main() { vec4 v = viewMatrix * vec4(iP.xyz, 1.); float c = cos(iQ.y), s = sin(iQ.y); vec2 q = mat2(c, s, -s, c) * position.xy; v.xy += q * iP.w; float z = -v.z; vQ = position.xy; gl_Position = projectionMatrix * v; vK = iQ.x * smoothstep(.6, 2.6, z); vWet = iQ.w; float f = iT * 14.99, i = floor(f), n = floor(iQ.z * 3.999) * 16.; vF = f - i; vA = vec2(mod(n + i, 8.), floor((n + i) / 8.)); vB = vec2(mod(n + min(i + 1., 15.), 8.), floor((n + min(i + 1., 15.)) / 8.));
  vec3 P = iP.xyz; float vis = skyVis(P, 1.5), sh = dapple(P, 1.); vec3 V = normalize(P - cameraPosition), l = mat3(viewMatrix) * uSunD; vSun = vec3(l.x * c + l.y * s, -l.x * s + l.y * c, l.z); vec3 a = iQ.w > 2.5 ? uDust * 2.1 : vec3(.84); float th = sat(dot(V, uSunD)); th *= th * th; vCol = mix(uSkyH, uSkyZ, .4) * vis * .80 + lamps(P, vec3(0., 1., 0.), 1.) * .2 + uSunC * sh * (iQ.w > .5 ? .30 + .5 * th : .06 + .4 * th); vCol = mix(iQ.w > .5 ? vCol * a : vCol, uHazeC, haze(P)); }`;
export const PUFF_LFS = /* glsl */ `in vec2 vQ, vA, vB; in vec3 vCol, vSun; in float vK, vF; flat in float vWet; uniform sampler2D uPuff;
void main() { if (vWet > .5) { vec2 q = clamp(vQ * .5 + .5, .012, .988); q.y = 1. - q.y; vec4 t = mix(textureLod(uPuff, (vA + q) / 8., 0.), textureLod(uPuff, (vB + q) / 8., 0.), vF); float a = vK * t.a; if (a < .01) discard; float lit = .62 + .5 * (t.r - .5) * vSun.x + .55 * (t.g - .35) * max(vSun.y, .45); oC = vec4(vCol * lit * 1.25, a); } else { float r = dot(vQ, vQ); if (r > 1.) discard; r = 1. - r; oC = vec4(vCol, vK * r * r * (.55 + .9 * vn(vQ * 1.6 + vA * 3.))); } }`;
/** the cabin: the strips' light worked out at the corners */
export const CABIN_FS = /* glsl */ `
in vec3 vP, vN, vL, vQ, vRoom; in vec4 vC; in vec2 vUv; in float vA; flat in int vM; uniform mat4 uCar; uniform sampler2D uDials, uScreen, uLeather, uIcons, uArmC; uniform float uGlow, uCan, uRev, uFlash, uIll, uWake; uniform vec4 uRoad; uniform vec3 uAmbA;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; int k = vM; float ao = vA, w = uIll * smoothstep(0., .22, uWake * 1.9 - length(vec3(vL.x, (vL.y - .8) * .7, (vL.z - .42) * .9))); vec3 c = vC.rgb, em = vec3(0.); float gl = .3; mat3 R3 = mat3(uCar);
  if (k == 25) { vec2 u = abs(vQ.y) > abs(vQ.x) ? vQ.xz : vQ.zy; float t = texture(uLeather, u * 5.).z; c *= .45 + 1.1 * t; } else if (k == 27) gl = 0.; else if (k == 28) { c = vec3(.006); em = texture(uDials, vUv).rgb; em *= em * uGlow; } else if (k == 29) { c = vec3(.004); em = texture(uScreen, vUv).rgb; em *= em * uGlow * .85; } else if (k == 30) { oC = vec4(envCol(reflect(-V, N), .1, uCan, vec3(uRoad.z, 0., uRoad.w), uRoad.x, uRoad.y, uGnd * .3), 1.); return; }
  else if (k == 34) { c = vec3(.30) * vC.r; em = uAmbA * w * (vC.r > .6 ? 2.6 : .55); } else if (k == 35) { float t = texture(uIcons, vUv).r; c = mix(vec3(.010), vC.rgb, t); em = mix(vec3(1., .93, .84), uAmbA * .8 + .25, .35) * t * t * w * .95; }
  else if (k == 36) { float i = vC.r, on = step(i + .001, uRev) * (1. - uFlash * step(.5, fract(uTime * 11.))); vec3 h = i < .38 ? vec3(.05, 1., .18) : i < .72 ? vec3(1., .50, .02) : vec3(1., .03, .02); h = mix(h, vec3(.12, .30, 1.), uFlash); c = vec3(.02); em = h * on * mix(9., 3.4, uIll); }
  else if (k == 40) { c = texture(uArmC, vUv).rgb; c *= c; float skin = smoothstep(.02, .09, c.r - c.b), sl = max(1. - smoothstep(.565, .575, vUv.x + (vUv.y < .3 ? 1. : 0.)), smoothstep(.80, .92, vC.r)) * (1. - skin), lum = dot(c, vec3(.3333)), lt = texture(uLeather, vUv * 9.).z; c = mix(mix(vec3(.0125) + c * 1.2, vec3(.050, .0205, .0095) * (.5 + 24. * lum) * (.6 + .7 * lt), sl), c * vec3(.62, .47, .40), skin); }
  else if (k == 1) { c = vec3(.007); gl = 1.; } else if (k == 2) c = vec3(.018); else if (k == 5) c = vec3(.012); else if (k == 3) { c = vec3(.35); gl = 1.; } else if (k == 4) c = vec3(.05); else if (k == 19) { vec2 q = floor(vQ.xz * 260.); c = vec3(.010 + .012 * step(2., mod(q.x + q.y, 4.))); gl = 1.; }
  vec3 fwd = R3[2], up = R3[1], side = R3[0]; float vis = skyVis(vP, 1.5), open = mix(.30, .95, smoothstep(-.6, .75, vL.z)), w1 = dot(N, fwd * .755 + up * .655) * .5 + .5; vec3 sky = mix(uSkyH, uSkyZ, .5) * vis, L = (sky * (w1 * w1 * w1 * 9. * open + abs(dot(N, side)) * .55 + .275) + uGnd * .6) * (.10 + .90 * ao * ao);
  if (uSunC.r > .3) { vec3 sl = uSunD * R3; float t = (1.20 - vL.y) / max(sl.y, .05); vec2 q = vL.xz + sl.xz * t; float roof = step(abs(q.x), .57) * step(q.y, .17) * step(-1.15, q.y), t2 = (.93 - vL.y) / max(sl.y, .05); float s = (1. - roof) * (vL.y < .93 ? step(abs(vL.x + sl.x * max(t2, 0.)), .70) * step(vL.z + sl.z * max(t2, 0.), .83) : 1.) * dapple(vP, 1.5); L += uSunC * s * sat(dot(N, uSunD)) * smoothstep(.25, .7, ao); }
  vec3 room = min(vRoom, vec3(1.2)) * (k == 19 ? .45 : .8); L += room * (.25 + .75 * ao); if (k == 40) L += (vec3(.55, .46, .40) + uAmbA * .22) * w * pow(sat(N.y * .40 + dot(N, fwd) * .35 + .42), 1.7);
  if (k == 27 && vL.y > 1.13 && dot(N, up) < -.35) { vec2 q = vL.xz * 46., id = floor(q); float r = h21(id + 3.7); vec2 o = vec2(h21(id + 11.), h21(id + 23.)) * .7 + .15; em += step(.66, r) * smoothstep(.16, .04, length(fract(q) - o)) * (.35 + 1.3 * r * r) * w * 1.5; }
  float f = 1. - sat(dot(N, V)); f *= f * f * f * f; vec3 R = reflect(-V, N); float seen = sat(dot(R, fwd) * .7 + dot(R, up) * .5 + .15) * open * ao; vec3 e = mix(uSkyH, uSkyZ, .5) * vis * (.10 + 2.1 * seen * seen); oC = vec4(c * L + (e + room * .4) * (.03 + .5 * f) * gl + em, 1.);
}`;
/** rain on the windscreen from the driver's seat: beads that catch the light, wiped away in an arc */
export const WETGLASS_VS = 'uniform mat4 uCar; out vec2 g; void main() { g = vec2(.64 - uv.x * 1.28, uv.y * .69); gl_Position = projectionMatrix * viewMatrix * uCar * vec4(position, 1.); }';
export const WETGLASS_FS = /* glsl */ `in vec2 g; uniform vec4 uW; uniform float uAmt; void main() { float best = 60.; vec2 d; for (int i = 0; i < 2; i++) { d = g - vec2(i == 0 ? .52 : -.12, .012); float r = length(d); if (r < .05 || r > .61) continue; float f = (3.14159 - atan(d.y, d.x)) / 1.75; if (f < 0. || f > 1.) continue; float c = uW.z * acos(clamp(1. - 2. * f, -1., 1.)) / 6.28318; best = min(best, min(mod(uW.x - c, uW.y), mod(uW.x - uW.z + c, uW.y))); }
  vec2 u = g * vec2(74., 46.), c = floor(u), f = fract(u) - .5; float a = h21(c), b = h21(c + 7.7); if (h21(c + 3.1) > .30 + .5 * uAmt || best < b * 1.7) discard; vec2 q = f - (vec2(a, b) - .5) * .5; float R = .12 + .26 * a * a, l = length(q); if (l > R) discard; q /= R; float hi = smoothstep(.45, .1, length(q - vec2(-.3, .45))), lo = smoothstep(.55, 1., l / R); oC = vec4(mix(uSkyH, uSkyZ, .5) * (hi * 1.1 + .10) + uLampC[0] * .004 * float(uLampN > 0), .12 + .5 * hi + .30 * lo); }`;
