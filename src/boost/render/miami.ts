/**
 * Neon Miami's own shaders and movers: what's different about it from Neo Tokyo, whose city it's otherwise built
 * like (world.ts). The model is blender/boostmiami.py; its walls, signs and pictures are *_miami.webp.
 */
import * as THREE from 'three';
import { GRADE_U } from './grade.ts';

/** where the sun stands: straight past the orange goal, a hand over the sea (three's frame), and how big (radians) */
const SUN_EL = 0.37, SUN_R = 0.27;
const SUN = `vec3(0.0, ${Math.sin(SUN_EL).toFixed(5)}, ${(-Math.cos(SUN_EL)).toFixed(5)})`;

/** the sky's colours at sundown, and the sun itself: huge, gold to rose, cut through by bars that widen to its foot */
export const sunsetGLSL = (lean: boolean) => /* glsl */ `
vec3 duskSky(vec3 d, vec3 zen){
  float hp = max(d.y, 0.0);
  float to = 0.5 - 0.5 * d.z / max(length(d.xz), 1e-3);
  to *= to;
  vec3 low = mix(vec3(0.24, 0.035, 0.2), vec3(1.0, 0.24, 0.1), to);
  vec3 mid = mix(vec3(0.075, 0.018, 0.15), vec3(0.4, 0.035, 0.24), to);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.26, hp));
  return mix(c, zen, smoothstep(0.14, 0.85, hp));
}
vec3 duskSun(vec3 d, vec3 c, float k){
  vec3 s = ${SUN};
  float m = dot(d, s);
  if (m < 0.0) return c;
  vec2 q = vec2(d.x, dot(d, vec3(0.0, s.z, -s.y)) * -1.0) / ${Math.sin(SUN_R).toFixed(4)};
  float r = length(q), fw = fwidth(r) + 0.002;
  // (bars across the lower part, thin at first, broad at the bottom, sliding slowly down)
  float v = 0.12 - q.y, bar = 1.0;
  if (v > 0.0) {
    float f = abs(fract(v * 6.2) - 0.5) * 2.0;
    float w = 0.16 + 0.5 * v;
    bar = smoothstep(w - fw * 7.0, w + fw * 7.0, f);
  }
  // (Chromebook mode's sky goes to the screen as it is; the other's through the film curve and the bloom)
  ${lean ? 'vec3 a = vec3(1.0, 0.07, 0.36), b = vec3(1.0, 0.36, 0.1), e = vec3(1.0, 0.8, 0.26);' : 'vec3 a = vec3(0.8, 0.008, 0.2), b = vec3(0.86, 0.11, 0.035), e = vec3(0.95, 0.46, 0.07);'}
  vec3 disc = mix(mix(a, b, smoothstep(-0.75, 0.15, q.y)), e, smoothstep(0.05, 0.95, q.y));
  c += vec3(1.0, 0.2, 0.22) * exp(-max(r - 1.0, 0.0) * 2.6) * 0.2 * k;
  return mix(c, disc * 1.12, smoothstep(1.0 + fw, 1.0 - fw, r) * bar * k);
}
`;

/** the paint on the deck: a sunset laid flat before each goal, its bars thinning toward the middle; terrazzo waves in the
 * corners; the sun behind two palms down the middle of each half, the right way up for whoever's attacking it */
export const DECK_MIAMI = (Y: number) => /* glsl */ `
          float paa = fw * 0.7 + 1.5;
          vec2 bq = vec2(abs(P.x), ${Y.toFixed(1)} - abs(P.y));
          vec3 tp = P.y < 0.0 ? vec3(0.03, 0.2, 0.75) : vec3(0.82, 0.2, 0.014);
          vec3 tq = P.y < 0.0 ? vec3(0.02, 0.5, 0.52) : vec3(0.78, 0.045, 0.24);
          float sc = bbNoise(P * 0.004 + 9.0) * 0.45 + bbNoise(P * 0.021) * 0.33 + bbNoise(P * 0.11) * 0.22;
          float keep = 1.0 - smoothstep(0.55, 0.68, sc) * 0.8;
          float along = clamp(bq.y / 1150.0, 0.0, 1.0);
          float sb = smoothstep(-0.03, 0.03, 0.46 - 0.42 * along - abs(fract(bq.y / 230.0) - 0.5));
          float inB = smoothstep(-paa, paa, 1780.0 - bq.x) * smoothstep(-paa, paa, 1130.0 - bq.y) * step(0.0, bq.y);
          col = mix(col, mix(tp, tq, along) * 0.8, inB * sb * keep);
          float cr = smoothstep(-paa, paa, abs(P.x) + abs(P.y) - 6250.0);
          float wv = sin((abs(P.x) - abs(P.y)) * 0.0085) * 105.0;
          float wb = smoothstep(-paa, paa, abs(fract((abs(P.x) + abs(P.y) + wv) / 360.0) - 0.5) * 360.0 - 92.0);
          col = mix(col, mix(vec3(0.36, 0.2, 0.3), vec3(0.06, 0.3, 0.3), step(0.0, P.x * P.y)), cr * wb * keep * 0.75);
          vec2 k = vec2(P.x * sign(P.y), abs(P.y) - 2560.0);
          k = vec2(k.x / 1200.0 + 0.5, k.y / 2400.0 + 0.5);
          if (k.x > 0.0 && k.x < 1.0 && k.y > 0.0 && k.y < 1.0) {
            float sd = (texture2D(uRoad, k).r - 0.5) * 2.0 * 20.0 * 4.7;
            col = mix(col, mix(tq, tp, smoothstep(0.3, 0.85, k.y)) * 0.95, smoothstep(-paa, paa, sd) * keep);
          }`;

/** a grid of light let into the deck (P in cm; f: the width of a pixel there), a wave running out along it to each goal */
export const GRID_MIAMI = (f: string) => /* glsl */ `gridLight(P, team, ${f}, uClock)`;
export const GRID_GLSL = /* glsl */ `
vec3 gridLight(vec2 P, vec3 team, float fw, float t){
  vec2 g = abs(fract(P / 512.0 + 0.5) - 0.5) * 512.0;
  float w = 3.0, d = min(g.x, g.y);
  float ln = (1.0 - smoothstep(w, w + fw * 1.3 + 1.0, d)) * clamp(9.0 / (fw + 3.0), 0.0, 1.0);
  float gl = max(0.0, 1.0 - d / 70.0);
  float r = abs(P.y) + abs(P.x) * 0.22;
  float beat = 0.5 + 0.5 * cos(r * 0.0021 - t * 1.9);
  beat *= beat;
  beat *= beat;
  vec3 c = mix(vec3(1.0, 0.12, 0.5), team, smoothstep(300.0, 3600.0, abs(P.y)) * 0.75);
  #ifdef BB_LEAN
  c *= 0.62;
  #endif
  return c * (ln * (0.42 + 1.9 * beat) + gl * gl * (0.012 + 0.09 * beat));
}
`;

/** the walls of light either side of the goals: the team's sunset, its sun half down behind the crossbar, palms and
 * flamingos standing along the front of it, the sea running at their feet (a, z: along and up, cm; c: the colour) */
export const WALL_MIAMI = /* glsl */ `{
          vec2 dq = (floor(d) + 0.5) * 24.0;
          float up_ = clamp((dq.y - 345.0) / 900.0, 0.0, 1.0);
          vec3 hot = mix(uTeam, vec3(1.0), 0.32), dp = uTeam * uTeam * 0.3 + uTeam * 0.03;
          c = mix(uTeam * 0.62, dp, smoothstep(0.0, 0.85, up_));
          // the sun, its bars sliding down it
          vec2 sq = vec2(dq.x, dq.y - 560.0);
          float sr = length(sq) / 1180.0;
          float bar_ = step(0.28 + 0.4 * clamp(1.0 - sq.y / 700.0, 0.0, 1.0), abs(fract(sq.y / 128.0 + uTime * 0.12) - 0.5) * 2.0);
          c = mix(c, mix(uTeam, hot, clamp(sq.y / 800.0, 0.0, 1.0)) * 1.05, step(sr, 1.0) * bar_);
          // rays turning slowly behind everything
          float an = atan(sq.y + 260.0, sq.x);
          c += uTeam * 0.16 * step(0.5, fract(an * 3.8197 + uTime * 0.05)) * step(1.0, sr);
          // palms and flamingos by turns, dark against it
          float cell = floor(vB.x / 760.0);
          // (the figures themselves ruled finer than the lamps, so they read as what they are)
          vec2 e = vec2(fract(vB.x / 760.0) - 0.5, z - 372.0);
          float odd = mod(cell, 2.0);
          float tall = odd > 0.5 ? 620.0 : 1120.0 + 130.0 * sin(cell * 2.4);
          e = vec2(e.x * 1520.0 / tall + 0.5, e.y / tall);
          e.x += 0.03 * sin(uTime * 0.9 + cell) * e.y * (1.0 - odd);
          if (cell < 0.0) e.x = 1.0 - e.x;
          vec4 pic = texture2D(uRoad, clamp(e, 0.0, 1.0));
          float in_ = step(0.0, e.x) * step(e.x, 1.0) * step(0.0, e.y) * step(e.y, 1.0) * step(1450.0, abs(dq.x));
          float fig = smoothstep(0.47, 0.53, odd > 0.5 ? pic.b : pic.g) * in_;
          float rimF = smoothstep(0.34, 0.47, odd > 0.5 ? pic.b : pic.g) * in_ * (1.0 - fig);
          c = mix(c, uTeam * uTeam * 0.03, fig);
          c = mix(c, hot * 1.25, rimF);
          // the sea
          float sea = step(dq.y, 415.0 + 22.0 * sin(dq.x * 0.011 + uTime * 1.6));
          c = mix(c, mix(uTeam, hot, step(0.55, fract(dq.x / 300.0 + sin(dq.y * 0.04) - uTime * 0.25))) * 0.8, sea * (1.0 - fig * 0.6));
        }`;

const COAST = /* glsl */ `
  float ax_ = abs(P.x);
  float shore = 113.0 + 3.0 * sin(P.x * 0.045) + 1.5 * sin(P.x * 0.13 + 2.0);
  float land = max(shore - P.y, (ax_ - 116.0 - max(P.y - 40.0, 0.0) * 0.95) * 0.7);`;

/** the ground: a wave-patterned promenade round the walls, wet streets, planks, sand, then the sea with the sun in it */
export const GROUND_MIAMI = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  float side = step(0.0, P.y);
  ${COAST}
  vec3 v = normalize(vW - cameraPosition);
  vec3 c;
  vec3 em = vec3(0.0);
  if (land < 0.0) {
    // the sea: dark, the low sky's colours in it, the sun drawn out into a road of light
    float far_ = smoothstep(0.4, 4.0, fw);
    vec2 rp = vec2(vn(P * vec2(0.22, 0.6) + vec2(uT * 0.3, uT * 0.5)) - 0.5, vn(P * vec2(0.5, 1.4) - vec2(uT * 0.4, 0.0)) - 0.5) + (vn(P * vec2(0.9, 2.6) + uT * 0.8) - 0.5) * 0.6;
    vec3 n = normalize(vec3(rp.x * 0.1, 1.0, rp.y * 0.2 + 0.04));
    vec3 r = reflect(v, n);
    r.y = abs(r.y);
    float fr = 0.06 + 0.94 * pow(1.0 - max(-v.y, 0.0), 4.0);
    float to = 0.5 - 0.5 * r.z / max(length(r.xz), 1e-3);
    to *= to;
    vec3 sky = mix(mix(vec3(0.05, 0.04, 0.2), vec3(0.62, 0.1, 0.16), to * to), mix(vec3(0.01, 0.03, 0.1), vec3(0.09, 0.02, 0.16), to), smoothstep(0.02, 0.32, r.y));
    c = vec3(0.003, 0.034, 0.052) * (0.7 + 0.8 * vn(P * vec2(0.3, 1.1) + uT * 0.3)) + sky * fr * 0.6;
    float gx = abs(r.x) / (0.3 + 0.1 * far_);
    float road = max(0.0, 1.0 - gx * gx) * smoothstep(0.75, 0.3, r.y);
    float spark = mix(smoothstep(0.42, 0.62, vn(P * vec2(0.35, 1.5) + vec2(0.0, -uT * 0.9)) + rp.y * 0.5), 0.45, far_);
    em += mix(vec3(1.0, 0.16, 0.24), vec3(1.0, 0.5, 0.14), spark) * road * spark * 1.15 * fr;
    // surf along the sand
    float sf = land + 1.4 * sin(uT * 0.5 + P.x * 0.06) + 2.2 * (vn(P * 0.4 + uT * 0.15) - 0.5);
    c = mix(c, vec3(0.42, 0.3, 0.4), smoothstep(-2.4, -0.6, sf) * smoothstep(0.35, 0.7, vn(P * vec2(0.7, 1.6) + uT * 0.35) + 0.2 * smoothstep(-1.4, 0.0, sf)));
    OUT(air(c + em, 0.3))
  } else {
  float nm = vn(P * 0.3), nf = vn(P * 3.0), nb = vn(P * 0.06);
  vec3 alb = vec3(0.024, 0.02, 0.03) * (0.7 + 0.6 * nm) * (0.85 + 0.3 * nf);
  vec3 team = mix(vec3(0.04, 0.35, 1.0), vec3(1.0, 0.32, 0.03), side);
  float deck = smoothstep(14.05, 13.95, o);
  // the promenade: black and rose stones laid in long waves round the ground, a line of light either side
  float al = ax_ * 1.28 > abs(P.y) ? P.y : P.x;
  float wv = fract((o + 0.85 * sin(al * 0.62)) / 2.6);
  float ed = fw * 0.5 + 0.02;
  float wa = smoothstep(0.5 - ed, 0.5 + ed, abs(wv - 0.5) * 2.0);
  wa = mix(wa, 0.5, smoothstep(0.8, 2.4, fw));
  vec2 st = abs(fract(P / 0.3) - 0.5);
  float grout = smoothstep(0.42, 0.5, max(st.x, st.y)) * (1.0 - smoothstep(0.05, 0.16, fw));
  vec3 stone = mix(vec3(0.03, 0.02, 0.036), vec3(0.2, 0.12, 0.17), wa) * (0.75 + 0.5 * nm) * (1.0 - 0.5 * grout);
  alb = mix(alb, stone, deck);
  float aa = fw * 0.7;
  float l1 = smoothstep(0.09 + aa, 0.09 - aa, abs(o - 13.7)), l2 = smoothstep(0.07 + aa, 0.07 - aa, abs(o - 4.2));
  float run = 0.45 + 1.6 * pow(0.5 + 0.5 * sin(atan(P.y, P.x) * 10.0 - uT * 2.6), 6.0);
  em += team * (l1 * 2.2 + l2 * 1.2 * run);
  float street = 1.0 - deck;
  // lanes and crossings; pavements under the hotels
  float road = street * smoothstep(66.0, 65.9, ax_) * step(P.y, 65.4);
  float dash_ = step(0.5, fract(al / 6.0)) * smoothstep(0.1 + aa, 0.1 - aa, abs(o - 17.0));
  float zeb = smoothstep(14.9, 15.0, o) * smoothstep(19.1, 19.0, o) * step(0.5, fract(al / 1.3)) * step(abs(abs(P.y) - 30.0), 3.2) * step(50.0, ax_);
  alb = mix(alb, mix(vec3(0.7, 0.45, 0.12), vec3(0.42, 0.38, 0.42), zeb) * (0.5 + 0.5 * nf), road * max(dash_, zeb) * 0.8);
  alb = mix(alb, vec3(0.11, 0.075, 0.1) * (0.8 + 0.4 * nm), street * smoothstep(66.0, 66.1, ax_) * step(P.y, 90.0));
  // out to the sea: planks, then sand, damp and dark toward the water
  float bw = smoothstep(65.4, 65.6, P.y) * street;
  float pl = abs(fract(P.y / 0.32) - 0.5);
  vec3 plank = vec3(0.15, 0.088, 0.062) * (0.75 + 0.5 * h1(floor(P.y / 0.32))) * (1.0 - 0.7 * smoothstep(0.42, 0.5, pl) * (1.0 - smoothstep(0.05, 0.2, fw)));
  float rip = vn(P * vec2(0.5, 2.6)) * 0.5 + vn(P * vec2(2.0, 7.0)) * 0.5 * (1.0 - smoothstep(0.1, 0.4, fw));
  vec3 sand = mix(vec3(0.34, 0.215, 0.17), vec3(0.1, 0.06, 0.07), smoothstep(7.0, 0.5, land)) * (0.72 + 0.5 * rip);
  alb = mix(alb, mix(plank, sand, smoothstep(83.4, 84.2, P.y + 0.6 * vn(P * 0.9))), bw);
  alb = mix(alb, vec3(0.6, 0.58, 0.68), uSnow * 0.85);
  vec4 sh = max(ax_, abs(P.y)) < SPAN1 ? texture2D(uShade, P / SPAN2 + 0.5) : vec4(0.0);
  c = lit(alb, vec3(0.0, 1.0, 0.0), 0.0, 1.0) + alb * vec3(1.0, 0.4, 0.6) * sh.g * 5.0;
  c += alb * vec3(1.0, 0.3, 0.3) * 0.5 * bw;
  float pud = smoothstep(0.5, 0.62, nb * 0.6 + nm * 0.4 + uWet * 0.12) * (1.0 - deck * 0.6);
  vec3 n = normalize(vec3((vn(P * 1.3 + uT * 0.4 * uWet) - 0.5) * 0.05, 1.0, (vn(P * 1.3 + 9.0) - 0.5) * 0.05));
  vec3 r = reflect(v, n);
  float fr = 0.04 + 0.55 * pow(1.0 - max(-v.y, 0.0), 4.5);
  vec3 mir = uCityOn > 0.5 ? cityAt(vW, r, mix(2.6, 0.5, pud)) * 0.7 : uFogCol;
  c += mir * fr * mix(0.25, 1.0, pud) * (1.0 - uSnow * 0.85) * (1.0 - bw * 0.75);
  OUT(air(c + em, 1.0))
  }`;

/** Chromebook mode's: the same place from the noise tile (the haze is put on after: world.ts, GROUND_LEAN_AIR) */
export const GROUND_MIAMI_LEAN = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  ${COAST}
  vec3 v = normalize(vW - cameraPosition);
  float g_ = 1.0 + min(v.y, 0.0);
  g_ *= g_;
  vec3 c;
  if (land < 0.0) {
    vec4 w = texture2D(uNoise, P * vec2(0.011, 0.034) + vec2(uT * 0.004, -uT * 0.016));
    vec4 w2 = texture2D(uNoise, P * vec2(0.03, 0.09) - vec2(uT * 0.01, uT * 0.02));
    float to = 0.5 - 0.5 * v.z / max(length(v.xz), 1e-3);
    to *= to;
    c = vec3(0.004, 0.022, 0.034) + mix(vec3(0.03, 0.03, 0.14), vec3(0.36, 0.05, 0.12), to * to) * g_ * (0.55 + 0.5 * w.r) + vec3(0.0, 0.03, 0.045) * w2.r;
    float gx = (v.x + (w2.g - 0.5) * 0.16) / 0.3;
    float spark = smoothstep(0.38, 0.62, w.g * 0.5 + w2.r * 0.5);
    c += mix(vec3(0.9, 0.12, 0.2), vec3(1.0, 0.42, 0.12), spark) * max(0.0, 1.0 - gx * gx) * step(v.z, 0.0) * g_ * spark * 0.95;
    c = mix(c, vec3(0.34, 0.24, 0.32), smoothstep(-3.2, -0.8, land + 1.4 * sin(uT * 0.5 + P.x * 0.06)) * smoothstep(0.4, 0.62, w2.b));
  } else {
    vec4 nz = texture2D(uNoise, P / 106.0);
    float nm = nz.r;
    vec3 team = P.y < 0.0 ? vec3(0.04, 0.35, 1.0) : vec3(1.0, 0.32, 0.03);
    float deck = step(o, 14.0), street = 1.0 - deck;
    float al = ax_ * 1.28 > abs(P.y) ? P.y : P.x;
    float ed = fw * 0.5 + 0.02;
    float wa = smoothstep(0.5 - ed, 0.5 + ed, abs(fract((o + 0.85 * sin(al * 0.62)) / 2.6) - 0.5) * 2.0);
    wa = mix(wa, 0.5, smoothstep(0.8, 2.4, fw));
    vec3 alb = mix(vec3(0.022, 0.018, 0.028), mix(vec3(0.028, 0.02, 0.034), vec3(0.17, 0.1, 0.15), wa), deck) * (0.7 + 0.6 * nm);
    float aa = fw * 0.7;
    float l1 = smoothstep(0.09 + aa, 0.09 - aa, abs(o - 13.7)), l2 = smoothstep(0.07 + aa, 0.07 - aa, abs(o - 4.2));
    float run = 0.5 + 0.5 * sin((P.x + P.y) * 0.16 - uT * 2.6);
    vec3 em = team * (l1 * 1.4 + l2 * (0.4 + 1.0 * run * run));
    float bw = step(65.5, P.y) * street;
    float dash_ = step(0.5, fract(al / 6.0)) * smoothstep(0.1 + aa, 0.1 - aa, abs(o - 17.0)) * street * step(ax_, 66.0) * (1.0 - bw);
    alb = mix(alb, vec3(0.4, 0.26, 0.08), dash_ * 0.8);
    alb = mix(alb, vec3(0.09, 0.062, 0.085) * (0.8 + 0.4 * nm), street * step(66.0, ax_));
    vec3 sand = mix(vec3(0.3, 0.19, 0.15), vec3(0.09, 0.055, 0.065), smoothstep(7.0, 0.5, land)) * (0.6 + 0.7 * texture2D(uNoise, P * vec2(0.02, 0.09)).g);
    vec3 plank = vec3(0.13, 0.077, 0.055) * (0.75 + 0.5 * h1(floor(P.y / 0.32)));
    alb = mix(alb, mix(mix(plank, vec3(0.13, 0.077, 0.055), smoothstep(0.1, 0.4, fw)), sand, step(84.0, P.y + nm)), bw);
    alb = mix(alb, vec3(0.6, 0.58, 0.68), uSnow * 0.85);
    float r2 = dot(P, P) / 3844.0;
    c = alb * (uSky + vec3(0.95, 0.35, 0.7) * uNeon * 1.3 + vec3(0.5, 0.15, 0.15) * bw + uFlood * 0.55 / (1.0 + r2 * r2));
    if (o < 50.0) c += alb * vec3(1.0, 0.4, 0.6) * texture2D(uShade, P / SPAN2 + 0.5).g * 5.0;
    float pud = smoothstep(0.5, 0.62, nz.g * 0.6 + nm * 0.4 + uWet * 0.12) * (1.0 - deck * 0.6);
    if (bw < 0.5) c += cityAt(vW, reflect(v, vec3(0.0, 1.0, 0.0)), mix(2.6, 0.5, pud)) * uCityOn * (0.03 + 0.4 * g_ * g_) * mix(0.25, 1.0, pud) * (1.0 - uSnow * 0.85);
    c += em;
  }`;

// ------------------------------------------------------------------ what moves
/**
 * Dolphins of light, a pod in each team's colour across the ground from the other, leaping as they go. Modelled
 * straight like Neo Tokyo's dragons (x a share of the length back from the nose; y, z metres out from the spine;
 * colour r: 0 body, 0.7 fin, 1 eye) and bent here along the leaps they make. Drawn as a computer of 1985 would
 * have: a dark skin ruled in bright lines.
 */
export function dolphins(group: THREE.Group, model: THREE.BufferGeometry, U: Record<string, THREE.IUniform>, lean: boolean): void {
  const LEN = 16;
  const geo = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(model.attributes)) if (k !== 'aId') geo.setAttribute(k, a);
  geo.setIndex(model.index);
  const a: number[] = [], b: number[] = [];
  const pod = lean ? [[0, 1.6, 0, 0], [0.42, 1.0, 7, 0.5], [0.72, 0.85, -5, 1.2]] : [[0, 1.6, 0, 0], [0.4, 1.05, 7, 0.5], [0.58, 0.9, -6, 1.3], [0.9, 1.0, 3, 2.2], [1.12, 0.75, -4, 2.9]];
  for (const team of [0, 1]) for (const [back, size, out, off] of pod) {
    a.push(team, team * Math.PI - back, size, 36);
    b.push(31 + out, 42 + out, off, 0);
  }
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
  geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
  geo.instanceCount = a.length / 4;
  const mat = new THREE.ShaderMaterial({
    name: 'world-dolphin',
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    defines: lean ? { BB_GRADE: '', BB_LEAN: '' } : {},
    uniforms: { uT: U.uT, uEx: U.uEx, uHaze: U.uHaze, uGr: GRADE_U },
    vertexShader: /* glsl */ `
      attribute vec4 aCol, iA, iB; uniform float uT;
      varying vec3 vN, vW; varying vec2 vU; varying vec3 vP;
      vec3 way(float a){ return vec3(cos(a) * iB.x, sin(a) * iB.y, iA.w + 8.5 * sin(a * 5.0 + iB.z)); }
      void main(){
        float s = position.x, k = iA.z, R = 0.5 * (iB.x + iB.y);
        float part = aCol.r * aCol.r;
        vP = vec3(part, s, iA.x); vU = uv;
        float a = uT * 0.3 + iA.y - s * ${LEN.toFixed(1)} * k / R;
        vec3 c = way(a), T = normalize(way(a + 0.01) - way(a - 0.01));
        vec3 side = normalize(cross(vec3(-cos(a) * 0.35, -sin(a) * 0.35, 1.0), T)), up = cross(T, side);
        // (the tail beats up and down, as a dolphin's does)
        c += up * sin(uT * 4.2 - s * 3.6 + iA.y * 3.0) * s * s * 1.5 * k;
        vec3 p = c + (side * position.y + up * position.z) * k;
        vN = mat3(modelMatrix) * (side * normal.y + up * normal.z - T * normal.x);
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT, uEx, uHaze; varying vec3 vN, vW; varying vec2 vU; varying vec3 vP;
      void main(){
        vec3 v = cameraPosition - vW;
        float d = length(v);
        float rim = 1.0 - min(abs(dot(normalize(vN), v / d)), 1.0);
        rim *= rim;
        vec3 uC = mix(vec3(0.02, 0.34, 1.0), vec3(1.0, 0.16, 0.1), vP.z), uHi = mix(vec3(0.2, 1.0, 0.95), vec3(1.0, 0.62, 0.22), vP.z);
        vec3 c;
        float al = 0.86;
        if (vP.x < 0.1) {
          vec2 q = vec2(vU.x * 1.1, vU.y * 16.0), f = abs(fract(q) - 0.5), fw = fwidth(q);
          vec2 l = smoothstep(0.5 - 0.05 - fw, vec2(0.5) - 0.02, f) * clamp(1.4 - fw * 2.2, 0.0, 1.0);
          float belly = smoothstep(0.1, -0.6, sin(vU.y * 6.2831853));
          c = uC * (0.13 + 0.3 * belly) + uHi * (max(l.x, l.y) * 0.75 + belly * 0.16 + rim * 1.7);
        } else if (vP.x < 0.8) c = mix(uC * 0.45, uHi * 1.5, smoothstep(0.1, 1.0, vU.x) * 0.6 + smoothstep(0.7, 1.0, abs(vU.y - 0.5) * 2.0) * 0.6) + uHi * rim * 0.5;
        else c = vec3(4.0, 3.8, 3.4);
        c *= 1.0 + 1.5 * smoothstep(0.1, 0.0, abs(fract(vP.y * 0.8 - uT * 0.5) - 0.5));
        #ifdef BB_LEAN
        c *= mix(vec3(1.0), uC, 0.3) * 0.66;
        #endif
        float k = exp(-d * uHaze * 0.6);
        gl_FragColor = vec4(c * (0.95 + uEx * 0.8) * k, al * k);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 4;
  m.userData.grand = true;
  group.add(m);
}

/** the big wheel on the pier, turning */
export function wheel(ims: THREE.InstancedMesh[], at: THREE.Vector3): (t: number) => void {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  return (t) => {
    m.compose(at, q.setFromAxisAngle(y, t * 0.09), one);
    for (const im of ims) {
      im.setMatrixAt(0, m);
      im.instanceMatrix.needsUpdate = true;
    }
  };
}

/** the airship, going round over the hotels */
export function blimp(ims: THREE.InstancedMesh[]): (t: number) => void {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), s = new THREE.Vector3(1.15, 1.15, 1.15), p = new THREE.Vector3();
  return (t) => {
    const a = 0.9 + t * 0.028;
    p.set(Math.cos(a) * 96, Math.sin(a) * 118, 76 + 2.5 * Math.sin(t * 0.21));
    m.compose(p, q.setFromAxisAngle(z, Math.atan2(Math.sin(a) * 96, Math.cos(a) * 118)  + Math.PI * 0), s);
    for (const im of ims) {
      im.setMatrixAt(0, m);
      im.instanceMatrix.needsUpdate = true;
    }
  };
}
