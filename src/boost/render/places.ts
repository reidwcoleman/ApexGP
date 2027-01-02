import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chromebook } from '../../core/chromebook';

/**
 * What the jungle, the castle and the sea floor have that the park and the city don't: Coral Deep's water, sky and moving
 * light, Jade Falls's paint, river and mist, Mist Temple's paint and lake, and everything that swims or flies out there. All of it moves in the
 * vertex shader from the clock alone, one draw for each kind of thing, so nothing is worked out or sent across
 * per frame. The models are in blender/boostfar.py.
 */

/** light through water: thin bright lines wandering over whatever's below, from one look at the noise tile.
 * p in metres; needs uNoise */
export const CAUSTIC_GLSL = /* glsl */ `
float bbCaustic(vec2 p, float t){
  vec3 v = texture2D(uNoise, p / 96.0 + vec2(t, -t) * 0.0016).rgb;
  float w = sin(v.r * 17.0 + t * 0.9) + sin(v.g * 15.0 - t * 0.75) + 0.35 * sin(v.b * 21.0 + t * 0.6);
  float c = 1.0 - min(abs(w) * 0.7, 1.0);
  return c * c * c;
}`;

/** the sky under the sea (d: the way you look; h21, n2, fbm, uSun, uSunCol, uZen, uHor, uDisc in scope) */
export const PLACE_SKY = /* glsl */ `
vec3 seaSky(vec3 d){
  float h = d.y;
  vec3 c = mix(uHor, uZen, smoothstep(0.0, 0.95, pow(max(h, 0.0), 0.85)));
  float sd = max(dot(d, uSun), 0.0);
  c += uZen * pow(sd, 5.0) * 0.5;
  // the surface, far overhead: bright lines breaking and joining
  if (h > 0.1) {
    vec2 q = d.xz / h * 2.1 + uTime * 0.02;
    float w = sin(fbm(q) * 19.0 + uTime * 0.5) + sin(fbm(q * 1.4 + 4.0) * 17.0 - uTime * 0.4);
    float k = 1.0 - min(abs(w) * 0.6, 1.0);
    c += vec3(0.45, 1.0, 0.98) * k * k * k * smoothstep(0.12, 0.85, h) * 0.3;
  }
  // shafts of light slanting down through it
  vec3 sv = normalize(uSun + vec3(0.25, 0.0, -0.2));
  vec3 ra = normalize(cross(sv, vec3(0.0, 0.0, 1.0))), rb = cross(ra, sv);
  float an = atan(dot(d, rb), dot(d, ra));
  float sh = pow(n2(vec2(an * 9.0, uTime * 0.05)), 2.5) + 0.6 * pow(n2(vec2(an * 21.0, 3.0 + uTime * 0.07)), 3.0);
  c += vec3(0.12, 0.5, 0.62) * sh * smoothstep(-0.05, 0.35, h) * 0.42;
  // and the murk down where it meets the sea floor
  return c * (0.62 + 0.38 * smoothstep(-0.15, 0.12, h));
}`;

/** how the drowned temple's floor (pattern 6) is painted, worked out once in Chromebook mode (its bake), live in
 * the other. P the spot (cm), oct how far from the wall (negative inside), paa an
 * edge's softness (fw: a pixel's width), n the broad noise, col the answer */
export const placePaintGLSL = (nz: string, Y: number) => /* glsl */ `if (uPattern > 5.5) {
  float paa = fw * 0.7 + 1.5;
  vec2 a_ = abs(P);
  float gy_ = ${Y.toFixed(1)} - a_.y, r_ = length(P);
  float sc_ = ${nz}(P * 0.0042 + 5.0) * 0.45 + ${nz}(P * 0.02) * 0.33 + ${nz}(P * 0.09) * 0.22;
  float worn_ = 1.0 - smoothstep(0.58, 0.7, sc_) * 0.08;
  #define BB_IN(d) (1.0 - smoothstep(-paa, paa, d))
    // sandstone; a glazed border; fish scales of blue-green (and each end's own colour) toward the goals
    col = mix(uPitchA, uPitchB, n * 0.4) * (0.97 + 0.06 * ${nz}(P * 0.03 + 2.0));
    vec3 teal = vec3(0.008, 0.115, 0.125), gold = vec3(0.6, 0.27, 0.035);
    vec3 tm = P.y < 0.0 ? vec3(0.01, 0.07, 0.36) : vec3(0.72, 0.12, 0.008);
    // (the open floor: big squares of warm stone and pale marble set on their corners, a thin line of glaze between, and
    // two gold rules running the length of it)
    vec2 dg = vec2(P.x + P.y, P.x - P.y) / 905.0, df = 0.5 - abs(fract(dg) - 0.5);
    float chk = mod(floor(dg.x) + floor(dg.y), 2.0);
    col *= mix(vec3(1.3, 1.2, 1.04), vec3(0.98, 1.04, 1.02), chk) * mix(0.9, 1.12, chk);
    col = mix(col, teal * 1.5, BB_IN(min(df.x, df.y) * 905.0 - 15.0) * 0.8 * worn_);
    vec2 dm = abs(fract(dg) - 0.5) * 905.0;
    col = mix(col, mix(gold, teal * 1.6, chk), BB_IN(abs(max(dm.x, dm.y) - 150.0) - 11.0) * 0.75 * worn_);
    vec2 q = vec2(P.x, a_.y) / 460.0;
    q.y *= 2.0;
    float j = floor(q.y), of = 0.5 * mod(j, 2.0);
    vec2 f = vec2(fract(q.x + of) - 0.5, fract(q.y) * 0.5);
    float d1 = length(f), jj = j;
    if (d1 > 0.5) { f = vec2(fract(q.x + of + 0.5) - 0.5, 0.5 - f.y); d1 = length(f); jj = j + 1.0; }
    float zone = BB_IN(max(max(a_.x - 1690.0, 1880.0 - a_.y), a_.y - 3900.0)) + BB_IN(max(abs(a_.x - 2950.0) - 700.0, max(900.0 - a_.y, a_.y - 3500.0)));
    zone = min(zone, 1.0);
    float edge_ = 1.0 - smoothstep(0.03, 0.03 + paa / 460.0 * 1.4, abs(d1 - 0.46));
    vec3 sc = mix(teal, tm, smoothstep(1500.0, 2700.0, a_.y)) * (1.0 + 0.3 * smoothstep(0.1, 0.46, d1)) * (0.94 + 0.12 * mod(jj, 2.0));
    sc = mix(sc, vec3(0.72, 0.55, 0.26), edge_ * 0.85);
    col = mix(col, sc, zone * 0.9 * worn_);
    // (each field of scales framed: a band of glaze, then gold)
    float zd = min(max(max(a_.x - 1690.0, 1880.0 - a_.y), a_.y - 3900.0), max(abs(a_.x - 2950.0) - 700.0, max(900.0 - a_.y, a_.y - 3500.0)));
    col = mix(col, teal * 0.8, BB_IN(abs(zd - 24.0) - 26.0) * 0.95);
    col = mix(col, gold, BB_IN(abs(zd - 24.0) - 8.0));
    // the border: deep glaze, a wave running along it, gold either side
    float ed = -oct - 560.0;
    float bd = BB_IN(ed - 300.0);
    float al = a_.x > a_.y * 0.8 ? P.y : P.x;
    float wave = BB_IN(abs(ed - 130.0 - 40.0 * sin(al / 118.0)) - 17.0);
    col = mix(col, teal * 0.8, bd * 0.94);
    col = mix(col, vec3(0.55, 0.66, 0.6), wave * bd * 0.8 * worn_);
    col = mix(col, gold, BB_IN(abs(ed - 318.0) - 15.0));
    // the middle: a sun in the tiles
    float an = atan(P.y, P.x);
    float ray = abs(fract(an * 8.0 / 6.2831853 * 2.0) - 0.5) * 2.0;
    float st = BB_IN(r_ - mix(420.0, 1000.0, ray * ray));
    col = mix(col, teal, BB_IN(r_ - 1078.0) * 0.94);
    col = mix(col, gold * mix(0.75, 1.25, step(0.5, fract(an * 16.0 / 6.2831853))), st * worn_);
    col = mix(col, uPitchB * 0.8, BB_IN(r_ - 380.0));
    col = mix(col, teal, BB_IN(abs(r_ - 300.0) - 26.0));
    col = mix(col, gold, BB_IN(abs(r_ - 1330.0) - 16.0));
}`;

/** the ground beyond the walls (world.ts's own frame: metres, P across and along; octD, lit, air in scope) */
export const GROUND_REEF = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  vec3 nz = texture2D(uNoise, P / 150.0).rgb, ng = texture2D(uNoise, P / 21.0).rgb;
  // the sea floor: rippled sand, weed-dark in patches
  float rp = sin(P.x * 1.5 + P.y * 2.3 + ng.r * 7.0 + nz.g * 9.0);
  vec3 alb = vec3(0.6, 0.52, 0.36) * (0.72 + 0.4 * ng.g) * (1.0 + 0.16 * rp * (1.0 - smoothstep(0.3, 1.2, fw)));
  alb = mix(alb, vec3(0.12, 0.17, 0.1), smoothstep(0.55, 0.75, nz.r) * 0.75);
  vec3 em = vec3(0.0);
  if (o < 24.0) {
    // the terrace: flagstones, a glazed band in the team's colour, gold let in along the edges
    vec3 team = P.y < 0.0 ? vec3(0.015, 0.13, 0.5) : vec3(0.72, 0.18, 0.02);
    vec3 st = vec3(0.52, 0.44, 0.31) * (0.8 + 0.4 * nz.b);
    st = mix(st, team, smoothstep(0.03 + fw, 0.03, abs(o - 2.0) - 0.7) * 0.9);
    st = mix(st, vec3(0.02, 0.2, 0.2), smoothstep(0.03 + fw, 0.03, abs(o - 15.0) - 1.0) * 0.9);
    st = mix(st, vec3(0.62, 0.36, 0.07), smoothstep(0.02 + fw, 0.02, min(abs(abs(o - 2.0) - 0.95), abs(abs(o - 15.0) - 1.3)) - 0.09));
    alb = st * texture2D(uTurf, P / 5.12).rgb * 3.2;
  }
  float r2 = dot(P, P) / 3844.0;
  vec3 c = alb * ((uSunCol * uSunDir.y) * (0.55 + 1.5 * bbCaustic(P, uT)) + uSky + uFlood * 0.4 / (1.0 + r2 * r2) + vec3(0.2, 0.95, 0.85) * texture2D(uShade, P / SPAN2 + 0.5).g * 1.2);
  vec3 q_ = vW - cameraPosition;
  OUT(mix(c, uFogCol, min(1.0 - exp(-length(q_) * uHaze), 0.985)))`;

/** the jungle's painted pitch (pattern 2), sprayed on the grass like the park's: a stepped pyramid in each goal
 * area, a sun stone round the centre, stepped diamonds down the wings. Edits `col` at `P`; paa the softness of
 * an edge (cm) */
export const junglePaintGLSL = (nz: string, Y: number) => /* glsl */ `if (uPattern > 1.5 && uPattern < 2.5) {
    #define BB_J(d) (1.0 - smoothstep(-paa, paa, d))
    vec2 a_ = abs(P);
    float gy = ${Y.toFixed(1)} - a_.y, r_ = length(P);
    vec3 tm = P.y < 0.0 ? vec3(0.018, 0.105, 0.52) : vec3(0.66, 0.17, 0.012);
    vec3 gold = vec3(0.62, 0.36, 0.045), jade = vec3(0.012, 0.21, 0.15);
    // the pyramid: six steps up from the goal line, every other one lighter, a stair down its middle
    float st = floor(gy / 175.0);
    float inP = BB_J(a_.x - (1690.0 - st * 270.0)) * step(0.0, gy) * BB_J(gy - 1050.0);
    vec3 pc = tm * mix(1.0, 0.6, mod(st, 2.0));
    pc = mix(pc, gold, BB_J(a_.x - 190.0) * step(0.5, fract(gy / 87.5)) * 0.9);
    // the sun stone: a ring of steps, half of it each side's, rays outside it
    float an = atan(P.y, P.x) / 6.2831853;
    float tooth = abs(fract(an * 20.0) - 0.5) * 2.0;
    float key = 60.0 * floor(tooth * 3.0);
    float ring_ = BB_J(abs(r_ - 850.0) - 120.0);
    float rays = BB_J(r_ - (1010.0 - key)) * smoothstep(700.0 - paa, 700.0 + paa, r_);
    float core = BB_J(abs(r_ - 420.0) - 45.0) + BB_J(abs(r_ - 250.0) - 60.0) * step(0.5, fract(an * 8.0));
    float sun = max(max(rays, ring_), core) * smoothstep(60.0 - paa, 60.0 + paa, a_.y);
    vec3 sc_ = core > 0.5 ? gold : ring_ > 0.5 ? mix(tm, gold, step(0.5, fract(an * 20.0)) * 0.85) : jade;
    // the wings: stepped diamonds nose to tail
    vec2 w_ = vec2(a_.x - 3150.0, (fract(a_.y / 760.0) - 0.5) * 760.0);
    float dm = (floor(abs(w_.x) / 62.0) + floor(abs(w_.y) / 62.0)) * 62.0;
    float inW = step(480.0, a_.y) * step(a_.y, 3420.0);
    float dia = step(dm, 280.0) * step(125.0, dm) * inW, eye = step(dm, 62.0) * inW;
    float worn = smoothstep(0.6, 0.72, ${nz}(P * 0.0021 + 3.0) * 0.5 + ${nz}(P * 0.009) * 0.32 + ${nz}(P * 0.05) * 0.18);
    float grain = 0.94 + 0.1 * ${nz}(P * 0.09);
    float pk = max(max(inP, sun), max(dia, eye));
    vec3 pp = inP > 0.01 ? pc : sun > 0.01 ? sc_ : eye > 0.5 ? gold : tm;
    col = mix(col, pp * grain, pk * (0.95 - 0.1 * worn));
  }`;

/** Mist Temple's painted pitch (pattern 3): dark turf, two lanes of lighter green winding down it between pale kerbs and
 * a third across the middle, a rose window at the centre in a ring of key pattern (each half its team's), another
 * before each goal, thin team lines swept across. Edits `col` at `P`; paa the softness of an edge (cm) */
export const templePaintGLSL = (nz: string, Y: number) => /* glsl */ `if (uPattern > 2.5 && uPattern < 3.5) {
    #define BB_T(d) (1.0 - smoothstep(-paa, paa, d))
    vec2 a_ = abs(P);
    float gy = ${Y.toFixed(1)} - a_.y, r_ = length(P), an = atan(P.y, P.x);
    vec3 tm = P.y < 0.0 ? vec3(0.02, 0.085, 0.66) : vec3(0.72, 0.13, 0.03);
    vec3 pale = vec3(0.66, 0.5, 0.64), rose = vec3(0.56, 0.06, 0.14), lane = col * vec3(1.5, 1.95, 1.6), deep = col * vec3(0.6, 0.86, 1.02);
    // the field inside the lanes, a deeper blue-green, in broad facets
    float fac = fract(sin(dot(floor(vec2(P.x + P.y * 0.6, P.x - P.y * 0.6) / 1150.0), vec2(12.99, 78.23))) * 437.5);
    col = mix(col, deep, 0.25 + 0.6 * fac);
    // the winding lanes, the same way round from either end
    float q = P.x * sign(P.y);
    float sw = smoothstep(500.0, 1100.0, a_.y);
    float cx = 2350.0 + 820.0 * sin((a_.y - 800.0) * 0.00152) * sign(q) * sw;
    float dl = abs(a_.x - cx) * (0.84 + 0.16 * cos((a_.y - 800.0) * 0.00304));
    // (the lane across the middle, out to the walls)
    float dm = a_.y;
    float inS = dl - 300.0, inM = dm - 250.0, all_ = min(inS, inM);
    col = mix(col, lane, BB_T(all_));
    float kerb = BB_T(abs(inS) - 24.0) * step(0.0, inM) + BB_T(abs(inM) - 17.0) * smoothstep(-paa, paa, inS);
    float hedge = BB_T(abs(inS - 62.0) - 34.0) * step(0.0, inM - 60.0);
    col = mix(col, vec3(0.03, 0.085, 0.035) * (0.5 + 1.1 * ${nz}(P * 0.06)), hedge * 0.85);
    col = mix(col, pale, kerb * 0.92 * (0.86 + 0.14 * step(0.12, fract((a_.y + a_.x * 0.4) / 260.0))));
    col = mix(col, pale * 0.9, BB_T(abs(inM - 150.0) - 9.0) * step(0.5, fract(P.x / 330.0)) * smoothstep(1540.0, 1600.0, r_) * 0.8);
    // team lines: an arc round each goal, a pair swept over from the wings
    vec2 g_ = vec2(P.x, gy);
    float rg = length(g_);
    float tl = BB_T(abs(rg - 2480.0) - 11.0) + BB_T(abs(rg - 2555.0) - 11.0) + BB_T(abs(length(vec2(a_.x - 4700.0, a_.y - 600.0)) - 2900.0) - 11.0) * step(r_, 4200.0);
    col = mix(col, tm, min(tl, 1.0) * 0.85 * (1.0 - BB_T(all_) * 0.6));
    // the seal before each goal: rings, a lattice within
    vec2 s_ = vec2(P.x, gy - 1010.0);
    float rs = length(s_);
    float lat = max(BB_T(abs(abs(fract((s_.x + s_.y) / 190.0) - 0.5) * 190.0 - 60.0) - 15.0), BB_T(abs(abs(fract((s_.x - s_.y) / 190.0) - 0.5) * 190.0 - 60.0) - 15.0));
    float seal = BB_T(rs - 640.0);
    col = mix(col, mix(deep, tm, 0.45), seal * 0.9);
    col = mix(col, tm * 1.25, max(lat * BB_T(rs - 330.0), max(BB_T(abs(rs - 390.0) - 24.0), max(BB_T(abs(rs - 610.0) - 30.0), BB_T(abs(rs - 500.0) - 38.0) * step(0.3, fract(atan(s_.y, s_.x) * 3.8197))))));
    // the middle: navy, the key pattern round it, then pale stone with a lattice of rose
    col = mix(col, deep * vec3(0.7, 0.75, 1.3), BB_T(r_ - 1510.0));
    col = mix(col, pale, BB_T(abs(r_ - 1492.0) - 24.0) * 0.95);
    vec2 k_ = vec2(fract(an * 36.0 / 6.2831853), (r_ - 1165.0) / 225.0);
    if (k_.y > 0.0 && k_.y < 1.0) {
      vec2 c_ = floor(k_ * vec2(6.0, 5.0));
      float on = c_.y < 0.5 ? 1.0 : c_.y < 1.5 ? step(c_.x, 0.5) : c_.y < 2.5 ? step(c_.x, 4.5) * (1.0 - step(0.5, c_.x) * step(c_.x, 1.5)) : c_.y < 3.5 ? step(c_.x, 0.5) + step(3.5, c_.x) * step(c_.x, 4.5) : step(c_.x, 4.5);
      col = mix(col, tm * 1.3, mix(on, 0.6, smoothstep(20.0, 60.0, paa)) * 0.95);
    }
    col = mix(col, tm, BB_T(abs(r_ - 940.0) - 11.0));
    col = mix(col, pale, BB_T(r_ - 640.0));
    float la = max(BB_T(abs(abs(fract(P.x / 170.0) - 0.5) * 170.0 - 42.0) - 13.0), BB_T(abs(abs(fract(P.y / 170.0) - 0.5) * 170.0 - 42.0) - 13.0));
    float spoke = BB_T(abs(abs(fract(an * 8.0 / 6.2831853) - 0.5) * r_ * 0.785) - 16.0);
    col = mix(col, mix(pale * 0.9, rose, la), BB_T(r_ - 300.0));
    col = mix(col, rose, max(max(BB_T(abs(r_ - 320.0) - 20.0), BB_T(abs(r_ - 600.0) - 15.0)), spoke * BB_T(r_ - 590.0) * smoothstep(-paa, paa, r_ - 400.0)));
    col *= 0.93 + 0.14 * ${nz}(P * 0.07);
  }`;

/** the river's course round the ground (metres; negative in the water): a ring, and the pool under the falls */
export const RIVER_GLSL = /* glsl */ `
float riverD(vec2 p){
  float r = abs(length(p * vec2(1.0, 0.9)) - 100.0 - 3.0 * sin(p.x * 0.05) - 2.5 * sin(p.y * 0.07)) - 7.5;
  float pool = (length((p - vec2(0.0, 138.0)) / vec2(70.0, 26.0)) - 1.0) * 26.0;
  return min(r, pool);
}`;
export const GROUND_JUNGLE = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  float r = length(P);
  vec3 nz = texture2D(uNoise, P / 170.0).rgb, ng = texture2D(uNoise, P / 19.0).rgb;
  float near = 1.0 - smoothstep(0.25, 0.9, fw);
  // the forest floor: moss, leaf litter, bare wet earth
  vec3 alb = mix(vec3(0.034, 0.092, 0.016), vec3(0.075, 0.155, 0.024), nz.r * 0.6 + ng.r * 0.4);
  alb = mix(alb, vec3(0.13, 0.082, 0.038) * (0.6 + 0.8 * ng.g), smoothstep(0.5, 0.68, nz.g) * 0.75);
  alb = mix(alb, vec3(0.03, 0.085, 0.018), smoothstep(150.0, 240.0, r));
  // the causeways to the pyramid and to the water, and the terrace round the walls: old flags, moss between
  float way = abs(P.x + 0.8 * sin(P.y * 0.3)) - 5.2;
  float pave = max(smoothstep(12.6, 12.2, o), smoothstep(0.2, -0.2, way) * step(abs(P.y), 165.0));
  if (pave > 0.0) {
    vec2 g = P / 1.7;
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 f = abs(fract(g) - 0.5);
    float jt = smoothstep(0.43 - 0.05 * ng.b, 0.48, max(f.x, f.y)) * near;
    float one = fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 437.5);
    vec3 st = mix(vec3(0.3, 0.285, 0.225), vec3(0.42, 0.4, 0.32), one) * (0.75 + 0.5 * ng.g);
    st = mix(st, vec3(0.06, 0.13, 0.026), max(jt * 0.9, smoothstep(0.5, 0.75, nz.b * 0.5 + ng.r * 0.5) * 0.7));
    vec3 team = P.y < 0.0 ? vec3(0.03, 0.16, 0.72) : vec3(0.86, 0.24, 0.02);
    float al = abs(P.x) > abs(P.y) * 0.8 ? P.y : P.x;
    float stp = floor(abs(fract(al / 2.4) - 0.5) * 6.0) * 0.16;
    st = mix(st, team * (0.6 + 0.5 * ng.r), smoothstep(0.04 + fw, 0.0, abs(o - 1.7) - 0.24 - stp) * 0.8);
    alb = mix(alb, st, pave);
  }
  vec2 sh = max(abs(P.x), abs(P.y)) < SPAN1 ? texture2D(uShade, P / SPAN2 + 0.5).rg : vec2(0.0);
  float r2 = r * r / 3844.0;
  vec3 L = uSunCol * max(uSunDir.y, 0.0) * (1.0 - sh.r * 0.85) + uSky * (1.0 - 0.35 * sh.r) + uFlood * vec3(0.6, 0.58, 0.54) / (1.0 + r2 * r2) + vec3(1.0, 0.56, 0.2) * sh.g * (0.25 + 1.5 * uNight);
  alb *= mix(1.0, 0.62, uWet);
  vec3 c = alb * L;
  vec3 q_ = vW - cameraPosition;
  float d_ = length(q_);
  float up = 1.0 + min(q_.y / d_, 0.0);
  up *= up;
  c += mix(uFogCol, uZen, 0.3) * up * up * uWet * (0.08 + 0.3 * pave);
  float w = riverD(P);
  if (w < 1.6) {
    // the river: green glass over dark stones, pale at its edges, white where the falls come down
    vec2 fl = vec2(P.x - uT * 1.6 * sign(P.x), P.y + uT * 0.8);
    vec3 a = texture2D(uNoise, fl / 46.0).rgb, b = texture2D(uNoise, (P * vec2(1.3, 0.9) - uT * 0.5) / 23.0).rgb;
    float rip = a.r * 0.55 + b.g * 0.45;
    vec3 wc = mix(vec3(0.03, 0.2, 0.15), vec3(0.008, 0.075, 0.075), smoothstep(0.0, -6.0, w)) * (0.75 + 0.5 * rip);
    float fall = min(min(length((P - vec2(0.0, 156.0)) * vec2(0.7, 1.0)), length(P - vec2(66.0, 141.0))), length(P - vec2(-68.0, 139.0)));
    float foam = smoothstep(0.62, 0.78, rip + 0.75 * exp(-max(fall - 9.0, 0.0) * 0.09)) + smoothstep(0.5, 0.62, rip) * smoothstep(-1.3, -0.1, w) * 0.5;
    vec3 wL = uSunCol * max(uSunDir.y, 0.0) + uSky * 1.2;
    vec3 s = wc * wL * 1.5 + mix(uFogCol, uZen, 0.35) * (0.1 + 0.75 * up * up) * (0.7 + 0.6 * b.r) + vec3(0.8, 0.9, 0.88) * min(foam, 1.0) * wL * 0.75;
    c = mix(c * mix(1.0, 0.45, smoothstep(1.6, 0.2, w)), s, smoothstep(0.15, -0.15, w));
  }
  OUT(mix(c, uFogCol, min(1.0 - exp(-d_ * uHaze), 0.96)))`;

/** Mist Temple's: a dark still lake the island stands in (this plane is its surface), and out past the shore nothing but
 * cloud, from above */
export const GROUND_TEMPLE = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float e = length(P / vec2(80.0, 90.0)), r = length(P);
  vec3 q_ = vW - cameraPosition;
  float d_ = length(q_);
  vec3 v = q_ / d_;
  float sunK = pow(max(dot(v, uSunDir), 0.0), 3.0);
  vec3 hazeC = mistAt(v);
  float up = 1.0 + min(v.y, 0.0);
  // the cloud: banks of it, lit on the sun's side, turning over slowly
  vec2 w_ = P + vec2(uT * 0.9, uT * 0.4);
  float n1 = texture2D(uNoise, w_ / 900.0).r, n2 = texture2D(uNoise, w_ / 330.0 + 0.3).g, n3 = texture2D(uNoise, (w_ + uSunDir.xz * vec2(16.0, -16.0)) / 330.0 + 0.3).g;
  // (smoothing out with distance, or the banks line up in rows)
  float soft = exp(-d_ / 420.0);
  vec3 cloud = hazeC * (0.99 + (0.34 * (n1 * 0.5 + n2 * 0.5) - 0.17 + (n2 - n3) * 0.9) * soft);
  vec3 c = cloud;
  float wat = 1.0 - smoothstep(1.28, 1.62, e);
  if (wat > 0.0) {
    vec3 a = texture2D(uNoise, P / 23.0 + uT * vec2(0.008, 0.005)).rgb, b = texture2D(uNoise, P / 7.3 - uT * vec2(0.013, 0.006)).rgb;
    vec3 n = normalize(vec3((a.r - 0.5) * 0.16 + (b.g - 0.5) * 0.1, 1.0, (a.g - 0.5) * 0.16 + (b.b - 0.5) * 0.1));
    vec3 rr = reflect(v, n);
    float fr = 0.05 + 0.95 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
    vec3 L = uSunCol * 0.35 + uSky;
    vec3 wc = vec3(0.075, 0.07, 0.05) * L * (0.75 + 0.5 * a.b);
    // (what stands round it, dark at its foot; the sky over that)
    vec3 sky = mix(vec3(0.07, 0.045, 0.09), mix(hazeC, uZen * 1.3, smoothstep(0.3, 0.9, rr.y)), smoothstep(0.12, 0.42, rr.y + 0.12 * (a.r - 0.5)));
    if (P.x > 30.0) sky = mix(sky, hazeC * 1.1, smoothstep(0.25, 0.0, abs(atan(rr.z, rr.x))) * 0.6);
    c = wc + sky * fr;
    c += uSunCol * pow(max(dot(rr, uSunDir), 0.0), 90.0) * 1.6;
    // the team's lights in the water under its walls and its bridge
    vec3 team = P.y < 0.0 ? vec3(0.03, 0.16, 1.0) : vec3(1.0, 0.2, 0.03);
    float o = octD(P);
    c += team * (exp(-abs(o - 7.5) * 0.35) * 0.16 * smoothstep(20.0, 52.0, abs(P.y)) + exp(-max(1.0 - e, 0.0) * 26.0) * 0.1 * smoothstep(-20.0, 30.0, -P.x + abs(P.y)) * step(e, 1.02)) * (0.6 + 0.8 * b.r);
    // white water where the gorge comes in
    float gf = length((P - vec2(-84.0, 0.0)) * vec2(0.75, 1.0));
    c = mix(c, vec3(0.9, 0.86, 0.95) * L * 1.1, smoothstep(0.62, 0.95, (a.r * 0.5 + b.g * 0.5) * 0.7 + 0.6 * exp(-max(gf - 5.0, 0.0) * 0.14)) * step(gf, 32.0));
    // lily pads in the slack water by the shores, petals come down among them
    float sh_ = smoothstep(0.84, 0.99, e) + 0.8 * exp(-max(o - 7.4, 0.0) * 0.5);
    vec2 g = P / 1.25, cell = floor(g), f = fract(g) - 0.5;
    vec3 h = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
    vec2 f2 = f - (h.xy - 0.5) * 0.36;
    float pad = (1.0 - smoothstep(0.3 * h.z + 0.1, 0.3 * h.z + 0.13 + fwidth(g.x), length(f2))) * step(0.12, abs(atan(f2.y, f2.x) - 1.0 - h.x));
    float raft = smoothstep(0.52, 0.66, texture2D(uNoise, P / 64.0).b + 0.14 * sh_) * min(sh_, 1.0);
    c = mix(c, mix(vec3(0.09, 0.17, 0.05), vec3(0.62, 0.2, 0.36), step(0.86, h.x)) * L * (0.8 + 0.5 * h.y), pad * step(h.y, raft) * (1.0 - smoothstep(0.35, 1.1, fwidth(g.x))) + raft * 0.3 * smoothstep(0.35, 1.1, fwidth(g.x)));
    c = mix(c, hazeC, min(1.0 - exp(-d_ * uHaze), 0.9));
    c = mix(cloud, c, wat);
  }
  OUT(c)`;

type Uni = Record<string, THREE.IUniform>;
interface Way { rx: number; ry: number; z: number; ph: number; w: number; size: number; dr: number; dz: number; col: [number, number, number]; flex: number }

/**
 * Things that go round: each copy on its own ellipse about the ground, nose first, bending as it goes (fish
 * from side to side, whales up and down; flex under -0.5: birds and butterflies, beating their wings).
 */
export function swimmers(group: THREE.Group, model: THREE.BufferGeometry, U: Uni, ways: Way[]): void {
  const few = chromebook() && ways.length * model.attributes.position.count < 6000;
  const g = few ? new THREE.BufferGeometry() : new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(model.attributes)) if (k !== 'uv') g.setAttribute(k, a);
  g.setIndex(model.index);
  const A: number[] = [], B: number[] = [], C: number[] = [];
  for (const w of ways) {
    A.push(w.rx, w.ry, w.z, w.ph);
    B.push(w.w, w.size, w.dr, w.dz);
    C.push(...w.col, w.flex);
  }
  model.computeBoundingBox();
  const len = model.boundingBox!.max.y - model.boundingBox!.min.y;
  if (few) {
    // (every one of them written out, and every kind of them in the same mesh: one draw, not one a kind)
    const n = model.attributes.position.count, ix = model.index ? Array.from(model.index.array) : Array.from({ length: n }, (_, i) => i);
    const copy = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
      const out = new Float32Array(n * a.itemSize * ways.length);
      for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
      for (let w = 1; w < ways.length; w++) out.copyWithin(w * n * a.itemSize, 0, n * a.itemSize);
      return new THREE.BufferAttribute(out, a.itemSize);
    };
    for (const [k, a] of Object.entries(model.attributes)) if (k !== 'uv') g.setAttribute(k, copy(a));
    const each = (from: number[]) => {
      const out = new Float32Array(n * 4 * ways.length);
      for (let w = 0; w < ways.length; w++) for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) out[(w * n + i) * 4 + k] = from[w * 4 + k];
      return new THREE.BufferAttribute(out, 4);
    };
    g.setAttribute('iA', each(A));
    g.setAttribute('iB', each(B));
    g.setAttribute('iC', each(C));
    g.setAttribute('iL', new THREE.BufferAttribute(new Float32Array(n * ways.length).fill(len), 1));
    g.setIndex(ways.flatMap((_, w) => ix.map((i) => i + w * n)));
    const was = group.children.find((o) => o.name === 'flyers') as THREE.Mesh | undefined;
    if (was) {
      was.geometry = mergeGeometries([was.geometry, g])!;
      return;
    }
  } else {
    const gi = g as THREE.InstancedBufferGeometry;
    gi.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4));
    gi.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
    gi.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4));
    gi.instanceCount = ways.length;
  }
  const lean = chromebook();
  const mat = new THREE.ShaderMaterial({
    name: 'world-swimmers',
    defines: { LEN: few ? 'iL' : len.toFixed(3), ...(few ? { FEW: '' } : {}), ...(lean ? { BB_GRADE: '' } : {}) },
    uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec4 aCol, iA, iB, iC; attribute float aId;
      #ifdef FEW
      attribute float iL;
      #endif
      uniform float uT, uHaze; uniform vec3 uSunDir, uSunCol, uSky, uGnd, uFogCol;
      varying vec3 vC;
      void main(){
        float a = iA.w + uT * iB.x, s = sign(iB.x);
        vec3 c = vec3(cos(a) * (iA.x + iB.z), sin(a) * (iA.y + iB.z), iA.z + iB.w + sin(a * 3.0 + iA.w * 5.0) * min(iB.y, 4.0));
        vec3 T = normalize(vec3(-sin(a) * iA.x * s, cos(a) * iA.y * s, 0.0));
        vec3 X = vec3(T.y, -T.x, 0.0);
        vec3 p = position;
        // (the nearer the tail the more it swings)
        float k = clamp(0.35 - p.y / LEN, 0.0, 1.0);
        float sw = sin(uT * (iC.a > 0.0 ? 9.0 : 1.5) + iA.w * 40.0 + p.y / LEN * 5.0) * k * k * LEN * abs(iC.a);
        if (iC.a < -0.5) {
          // (a few beats, then a glide)
          float go = smoothstep(-0.5, 0.2, sin(uT * 0.7 + iA.w * 11.0));
          p.z += abs(p.x) * (0.2 + -iC.a * 0.75 * go * sin(uT * 8.0 / (0.4 + 0.5 * iB.y) + iA.w * 40.0));
        } else if (iC.a > 0.0) p.x += sw; else p.z += sw + abs(p.x) * abs(iC.a) * 0.9 * sin(uT * 1.1 + iA.w * 9.0) * step(0.0, p.y + 4.0);
        p *= iB.y;
        vec4 w = modelMatrix * vec4(c + X * p.x + T * p.y + vec3(0.0, 0.0, p.z), 1.0);
        vec3 n = normalize(mat3(modelMatrix) * (X * normal.x + T * normal.y + vec3(0.0, 0.0, normal.z)));
        vec3 base = aCol.rgb * aCol.rgb * iC.rgb;
        vC = aId > 1023.5 ? base * 3.2 : base * (uSunCol * max(dot(n, uSunDir), 0.0) * 1.2 + mix(uGnd, uSky, 0.5 + 0.5 * n.y) * 1.3);
        float f = min(1.0 - exp(-distance(w.xyz, cameraPosition) * uHaze), 0.97);
        vC = mix(vC, uFogCol, f);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const m = new THREE.Mesh(g, mat);
  if (few) m.name = 'flyers';
  m.frustumCulled = false;
  m.renderOrder = 2;
  group.add(m);
}

/** jellyfish: bells of light opening and closing, their arms trailing */
export function jellies(group: THREE.Group, model: THREE.BufferGeometry, U: Uni, n: number, r: () => number): void {
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(model.attributes)) if (k !== 'aId') g.setAttribute(k, a);
  g.setIndex(model.index);
  const A: number[] = [], B: number[] = [];
  const cols = [[1.0, 0.34, 0.72], [0.36, 0.7, 1.0], [0.72, 0.4, 1.0], [0.25, 1.0, 0.85]];
  for (let i = 0; i < n; i++) {
    const a = ((i + r() * 0.8) / n) * Math.PI * 2, d = 78 + r() * 46;
    A.push(Math.cos(a) * d, Math.sin(a) * (d + 8), 14 + r() * 40, r() * 6.28);
    B.push(...cols[i % 4], 1.2 + r() * 2.2);
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4));
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    name: 'world-jellies',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    defines: chromebook() ? { BB_GRADE: '' } : {},
    uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec4 aCol, iA, iB; uniform float uT, uHaze; varying vec4 vC; varying float vR;
      void main(){
        float ph = iA.w, pu = sin(uT * 1.7 + ph), arm = step(0.5, aCol.r), dn = uv.y;
        vec3 p = position;
        if (arm < 0.5) p *= vec3(vec2(1.0 + 0.16 * pu * (1.0 - dn)), 1.0 - 0.12 * pu);
        else p.xy = p.xy * (1.0 + 0.12 * pu) + vec2(sin(uT * 1.2 + ph + p.z * 0.9), cos(uT * 0.9 + ph + p.z * 0.7)) * 0.05 * -p.z;
        vec3 c = iA.xyz + vec3(sin(uT * 0.11 + ph) * 5.0, cos(uT * 0.09 + ph) * 5.0, sin(uT * 0.23 + ph) * 6.0 - cos(uT * 1.7 + ph) * 0.25);
        vec4 w = modelMatrix * vec4(c + p * iB.w, 1.0);
        vec3 v = cameraPosition - w.xyz;
        float d = length(v);
        float rim = 1.0 - abs(dot(normalize(mat3(modelMatrix) * normal), v / d));
        float k = exp(-d * uHaze * 0.55);
        vec3 col = mix(iB.rgb, vec3(1.0), 0.12);
        vC = arm < 0.5 ? vec4(col * (0.16 + 1.7 * rim * rim + 0.35 * smoothstep(0.25, 0.0, dn)), 0.28) * k : vec4(col * 0.5, 0.15) * k * smoothstep(0.0, 0.45, dn);
        vR = 0.0;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `varying vec4 vC; void main(){ gl_FragColor = vC;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 6;
  group.add(m);
}

/** specks: bubbles hurrying up (rise > 0) in strings from the sea floor */
export function bubbles(group: THREE.Group, U: Uni, n: number, r: () => number): void {
  const pos: number[] = [], seed: number[] = [];
  const vents = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 6.283 + r() * 0.3, d = 70 + r() * 30; return [Math.cos(a) * d, Math.sin(a) * (d + 8)]; });
  for (let i = 0; i < n; i++) {
    const v = vents[i % vents.length];
    pos.push(v[0] + (r() - 0.5) * 2.5, v[1] + (r() - 0.5) * 2.5, 0);
    seed.push(r(), r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: U,
    vertexShader: `attribute vec2 seed; uniform float uT; varying float vA;
      void main(){ float k = fract(uT * (0.06 + 0.05 * seed.y) + seed.x); vec3 p = position; p.z = k * 60.0;
        p.xy += vec2(sin(uT * 2.0 + seed.x * 40.0), cos(uT * 1.7 + seed.y * 40.0)) * (0.3 + k * 1.6);
        vA = smoothstep(0.0, 0.05, k) * (1.0 - k);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((0.35 + 0.5 * seed.y) * 620.0 / max(1.0, -mv.z), 1.5, 26.0); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
      float a = smoothstep(0.55, 0.95, d) * 0.7 + smoothstep(0.35, 0.0, length(gl_PointCoord - vec2(0.36, 0.34))) * 0.9;
      gl_FragColor = vec4(vec3(0.7, 0.97, 1.0), a * vA * 0.8); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 6;
  group.add(m);
}

/** what hangs in the jungle's air: gold dust in the sun by day, fireflies after dark */
export function motes(group: THREE.Group, U: Uni, n: number, r: () => number): void {
  const pos: number[] = [], seed: number[] = [];
  while (pos.length < n * 3) {
    const a = r() * Math.PI * 2, d = 44 + r() * 46, x = Math.cos(a) * d, y = Math.sin(a) * (d + 9);
    if (Math.max(Math.abs(x) - 40.96, Math.abs(y) - 51.2, (Math.abs(x) + Math.abs(y) - 80.64) * 0.7071) < 1.5) continue;
    pos.push(x, y, 0.6 + r() * r() * 12);
    seed.push(r(), r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: U,
    vertexShader: `attribute vec2 seed; uniform float uT, uNight, uWet; varying vec3 vC;
      void main(){ vec3 p = position; float a = uT * (0.25 + 0.3 * seed.y) + seed.x * 40.0;
        p += vec3(sin(a), cos(a * 0.8 + seed.y * 9.0), sin(a * 1.3) * 0.5) * 1.4;
        float on = mix(0.3, smoothstep(0.1, 0.9, sin(uT * (0.9 + seed.y) + seed.x * 60.0)), uNight);
        vC = mix(vec3(1.0, 0.85, 0.5) * 0.45, vec3(0.75, 1.0, 0.22) * 1.6, uNight) * on * (1.0 - uWet);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(mix(0.1, 0.24, uNight) * 620.0 / max(1.0, -mv.z), 1.5, 14.0); }`,
    fragmentShader: `varying vec3 vC; void main(){ float k = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(vC * k * k, 1.0); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 6;
  group.add(m);
}

/** the falls' spray: soft white puffs swelling up from where they land and thinning out (x, y, z, size each) */
export function spray(group: THREE.Group, U: Uni, at: number[][]): void {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(at.flat()), 4));
  g.instanceCount = at.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: U,
    vertexShader: `attribute vec4 iA; uniform float uT, uHaze; varying vec2 vU; varying float vA; varying vec3 vF;
      uniform vec3 uSunCol, uSky, uFogCol;
      void main(){ float s = fract(iA.x * 0.137 + iA.y * 0.071 + iA.w * 0.31), k = fract(uT * 0.07 + s);
        vec4 mv = modelViewMatrix * vec4(iA.xyz + vec3(sin(s * 40.0) * 3.0, -k * 7.0, k * iA.w * 0.8), 1.0);
        mv.xy += position.xy * iA.w * (0.55 + 0.75 * k);
        vU = position.xy; vA = smoothstep(0.0, 0.25, k) * (1.0 - k);
        vF = mix((uSunCol + uSky) * 0.72, uFogCol, 1.0 - exp(mv.z * uHaze));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uT; varying vec2 vU; varying float vA; varying vec3 vF;
      void main(){ float k = max(0.0, 1.0 - dot(vU, vU)); float n = texture2D(uNoise, vU * 0.06 + vec2(uT * 0.004, vA)).r;
        gl_FragColor = vec4(vF, k * k * (0.35 + 0.9 * n) * vA * 0.75);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 6;
  group.add(m);
}
