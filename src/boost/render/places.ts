import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';

/**
 * What the two far-off arenas have that the park and the city don't: Starhaven's sky (a ringed giant, nebula,
 * stars) and deck, Coral Deep's water, sea floor and moving light, and everything that swims, flies or turns
 * out there. All of it moves in the vertex shader from the clock alone, one draw for each kind of thing, so
 * nothing is worked out or sent across per frame. The models are in blender/boostfar.py.
 */

/** which sky and ground: 0 the open air, 1 orbit, 2 under the sea */
export type Place = 0 | 1 | 2;

/** light through water: thin bright lines wandering over whatever's below, from one look at the noise tile.
 * p in metres; needs uNoise */
export const CAUSTIC_GLSL = /* glsl */ `
float bbCaustic(vec2 p, float t){
  vec3 v = texture2D(uNoise, p / 96.0 + vec2(t, -t) * 0.0016).rgb;
  float w = sin(v.r * 17.0 + t * 0.9) + sin(v.g * 15.0 - t * 0.75) + 0.35 * sin(v.b * 21.0 + t * 0.6);
  float c = 1.0 - min(abs(w) * 0.7, 1.0);
  return c * c * c;
}`;

/** the two skies (d: the way you look; h21, n2, fbm, uSun, uSunCol, uZen, uHor, uDisc in scope) */
export const PLACE_SKY = /* glsl */ `
vec3 starLayer(vec3 d, float k, float r, float cut){
  vec3 a = abs(d);
  vec2 q; float f;
  if (a.x > a.y && a.x > a.z) { q = d.yz / a.x; f = d.x > 0.0 ? 1.0 : 2.0; }
  else if (a.y > a.z) { q = d.xz / a.y; f = d.y > 0.0 ? 3.0 : 4.0; }
  else { q = d.xy / a.z; f = d.z > 0.0 ? 5.0 : 6.0; }
  q *= k;
  vec2 id = floor(q) + f * 91.0;
  vec2 at = 0.25 + 0.5 * vec2(h21(id + 3.7), h21(id + 9.2));
  float has = h21(id);
  float b = max(0.0, has - cut) / (1.0 - cut);
  float m = length(fract(q) - at) / (r * k);
  vec3 tint = mix(vec3(0.62, 0.78, 1.0), vec3(1.0, 0.82, 0.62), h21(id + 1.3));
  return tint * (1.0 - smoothstep(0.35, 1.0, m)) * b * b;
}
vec3 orbitSky(vec3 d){
  // the nebula: a band of violet and teal cloud with dark lanes in it
  float w1 = fbm(d.xz * 2.6 + d.y * 1.7), w2 = fbm(d.zy * 3.3 - d.x * 2.3 + 9.0);
  float b = dot(d, normalize(vec3(-0.42, 0.72, 0.38))) + (w1 - 0.5) * 0.55;
  float band = exp(-b * b * 9.0);
  vec3 c = vec3(0.0035, 0.0045, 0.013);
  c += mix(vec3(0.3, 0.07, 0.5), vec3(0.02, 0.28, 0.42), smoothstep(0.38, 0.62, w2)) * band * w1 * w1 * 1.5;
  c += vec3(0.85, 0.32, 0.3) * band * pow(max(w1 * w2 * 3.2 - 0.62, 0.0), 1.5) * 0.7;
  c *= 1.0 - 0.75 * band * smoothstep(0.5, 0.68, fbm(d.xy * 5.0 + d.z * 4.0 + 3.0));
  c += starLayer(d, 20.0, 0.003, 0.62) * 2.4 + starLayer(d.zxy, 48.0, 0.0017, 0.55) * (0.35 + band);
  // the giant: bands and storms, its near side in the sun, air glowing round its rim, rings about it
  vec3 C = normalize(vec3(0.56, 0.25, -0.79));
  vec3 ax = normalize(vec3(0.36, 0.88, 0.3));
  vec3 u = normalize(cross(ax, C)), v = cross(ax, u);
  const float R = 0.43;
  float tc = dot(d, C);
  float h = sqrt(max(1.0 - tc * tc, 0.0));
  float hit = 9.0;
  if (tc > 0.0) {
    vec3 out_ = normalize(d * tc - C + 1e-5);
    float lit = smoothstep(-0.45, 0.7, dot(out_, uSun));
    c += vec3(0.24, 0.62, 1.0) * exp(-max(h - R, 0.0) * 30.0) * (0.04 + 0.5 * lit) * step(R, h);
    if (h < R + 0.004) {
      float t = tc - sqrt(max(R * R - h * h, 0.0));
      hit = h < R ? t : 9.0;
      vec3 n = normalize(d * t - C);
      float lat = dot(n, ax);
      vec2 s = vec2(dot(n, u), dot(n, v));
      float wob = fbm(s * 3.2 + lat * 6.0) - 0.5;
      float y = lat + wob * 0.07;
      float bands = 0.5 + 0.5 * sin(y * 23.0 + 1.6 * sin(y * 9.0));
      vec3 g = mix(vec3(0.72, 0.26, 0.13), vec3(1.0, 0.78, 0.54), bands);
      g = mix(g, vec3(0.16, 0.44, 0.52), smoothstep(0.55, 0.9, 0.5 + 0.5 * sin(y * 11.0 + 2.2)) * 0.75);
      g *= 0.8 + 0.4 * n2(vec2(y * 95.0, s.x * 2.6 + wob * 4.0));
      vec2 st = (vec2(s.x + 0.24, (lat + 0.26) * 1.9)) * 5.0;
      float eye = length(st);
      g = mix(g, mix(vec3(1.0, 0.9, 0.78), vec3(0.8, 0.2, 0.08), smoothstep(0.1, 0.8, eye + 0.18 * sin(atan(st.y, st.x) * 2.0 + eye * 9.0))), 1.0 - smoothstep(0.62, 0.9, eye));
      float ndl = dot(n, uSun);
      float day = smoothstep(-0.12, 0.55, ndl);
      float rim = pow(1.0 - max(dot(n, -d), 0.0), 3.2);
      g = g * (0.012 + 1.05 * day) + vec3(0.25, 0.65, 1.0) * rim * (0.05 + 0.95 * day);
      c = mix(c, g, 1.0 - smoothstep(R - 0.002, R + 0.002, h));
    }
  }
  float tr = dot(C, ax) / (abs(dot(d, ax)) < 1e-4 ? 1e-4 : dot(d, ax));
  if (tr > 0.0 && tr < hit) {
    vec3 p = d * tr - C;
    float r = length(p) / R;
    float a = smoothstep(1.3, 1.36, r) * (1.0 - smoothstep(1.96, 2.04, r)) * (0.16 + 0.78 * n2(vec2(r * 34.0, 1.5))) * (1.0 - 0.85 * smoothstep(0.045, 0.02, abs(r - 1.83)));
    float al = dot(p, uSun);
    float dark = al < 0.0 ? 1.0 - smoothstep(R * 0.96, R * 1.03, length(p - uSun * al)) : 0.0;
    c = mix(c, vec3(0.95, 0.76, 0.6) * (0.55 + 0.35 * n2(vec2(r * 80.0, 4.0))) * (1.0 - 0.95 * dark), a * 0.72);
  }
  // a small grey moon the other way
  vec3 M = normalize(vec3(-0.5, 0.36, 0.79));
  float mc = dot(d, M), mh = sqrt(max(1.0 - mc * mc, 0.0));
  if (mc > 0.0 && mh < 0.075) {
    vec3 n = normalize(d * (mc - sqrt(max(0.0056 - mh * mh, 0.0))) - M);
    float cr = fbm(n.xy * 5.0 + n.z * 3.0);
    c = mix(c, vec3(0.62, 0.6, 0.6) * (0.35 + 1.1 * cr) * (0.02 + max(dot(n, uSun), 0.0) * 1.2), 1.0 - smoothstep(0.072, 0.075, mh));
  }
  // the sun: small, white and hard
  float sd = max(dot(d, uSun), 0.0);
  c += uSunCol * (pow(sd, 6000.0) * uDisc + pow(sd, 700.0) * 0.9 + pow(sd, 40.0) * 0.12);
  return c;
}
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

/** how the decks are painted, worked out once in Chromebook mode (its bake), live in the other: 6 the
 * station's, 7 the drowned temple's. P the spot (cm), oct how far from the wall (negative inside), paa an
 * edge's softness (fw: a pixel's width), n the broad noise, col the answer */
export const placePaintGLSL = (nz: string, Y: number) => /* glsl */ `if (uPattern > 5.5) {
  float paa = fw * 0.7 + 1.5;
  vec2 a_ = abs(P);
  float gy_ = ${Y.toFixed(1)} - a_.y, r_ = length(P);
  float sc_ = ${nz}(P * 0.0042 + 5.0) * 0.45 + ${nz}(P * 0.02) * 0.33 + ${nz}(P * 0.09) * 0.22;
  float worn_ = 1.0 - smoothstep(0.58, 0.7, sc_) * 0.55;
  #define BB_IN(d) (1.0 - smoothstep(-paa, paa, d))
  if (uPattern < 6.5) {
    // pale plates in two tones, a graphite apron round the edge, broken rings about the middle
    vec2 pl = floor(P / 1024.0);
    float ck = mod(pl.x + pl.y, 2.0);
    col = mix(uPitchA, uPitchB, ck * 0.75) * (0.93 + 0.14 * n);
    vec3 dk = uPitchB * vec3(0.3, 0.32, 0.36);
    vec3 tm = P.y < 0.0 ? vec3(0.025, 0.16, 0.78) : vec3(0.92, 0.23, 0.012);
    col = mix(col, dk, BB_IN(-(oct + 860.0)) * 0.92);
    col = mix(col, tm, BB_IN(abs(oct + 900.0) - 17.0));
    float an = atan(P.y, P.x) / 6.2831853;
    float seg = BB_IN((0.42 - abs(fract(an * 12.0) - 0.5)) * -1.0 * r_ * 0.52);
    float ring = BB_IN(abs(r_ - 1370.0) - 130.0) * (1.0 - seg);
    col = mix(col, dk, ring * 0.92);
    col = mix(col, tm, BB_IN(abs(r_ - 1560.0) - 14.0) * step(120.0, a_.y));
    col = mix(col, dk, BB_IN(r_ - 560.0) * 0.9);
    // great arrowheads down the middle of each half, pointing home
    float ar = (a_.y + a_.x * 0.62 - 2150.0) / 520.0;
    float inA = BB_IN(a_.x - 980.0) * step(0.0, ar) * step(ar, 3.0);
    float ah = BB_IN((abs(fract(ar) - 0.5) - 0.24) * 440.0) * inA;
    col = mix(col, tm * mix(0.5, 1.0, floor(ar) * 0.5), ah * 0.9 * worn_);
    // the wings: a dark lane, stencilled ticks along it
    float wx = a_.x - 3050.0;
    float lane = BB_IN(abs(wx) - 300.0) * BB_IN(a_.y - 3560.0) * smoothstep(560.0, 560.0 + paa, a_.y);
    col = mix(col, dk, lane * 0.88);
    float tk = BB_IN((abs(fract(P.y / 256.0) - 0.5) - 0.05) * 256.0) * BB_IN(abs(abs(wx) - 262.0) - 26.0) * lane;
    col = mix(col, vec3(0.62, 0.66, 0.7), tk);
  } else {
    // sandstone; a glazed border; fish scales of blue-green (and each end's own colour) toward the goals
    col = mix(uPitchA, uPitchB, n * 0.8) * (0.9 + 0.2 * ${nz}(P * 0.03 + 2.0));
    vec3 teal = vec3(0.008, 0.115, 0.125), gold = vec3(0.6, 0.27, 0.035);
    vec3 tm = P.y < 0.0 ? vec3(0.01, 0.07, 0.36) : vec3(0.72, 0.12, 0.008);
    vec2 q = vec2(P.x, a_.y) / 460.0;
    q.y *= 2.0;
    float j = floor(q.y), of = 0.5 * mod(j, 2.0);
    vec2 f = vec2(fract(q.x + of) - 0.5, fract(q.y) * 0.5);
    float d1 = length(f), jj = j;
    if (d1 > 0.5) { f = vec2(fract(q.x + of + 0.5) - 0.5, 0.5 - f.y); d1 = length(f); jj = j + 1.0; }
    float zone = BB_IN(max(max(a_.x - 1690.0, 1880.0 - a_.y), a_.y - 3900.0)) + BB_IN(max(abs(a_.x - 2950.0) - 700.0, max(900.0 - a_.y, a_.y - 3500.0)));
    zone = min(zone, 1.0);
    float edge_ = 1.0 - smoothstep(0.03, 0.03 + paa / 460.0 * 1.4, abs(d1 - 0.46));
    vec3 sc = mix(teal, tm, smoothstep(1500.0, 2700.0, a_.y)) * (0.75 + 0.9 * smoothstep(0.1, 0.46, d1)) * (0.85 + 0.3 * mod(jj, 2.0));
    sc = mix(sc, gold, edge_ * 0.75);
    col = mix(col, sc, zone * 0.9 * worn_);
    // the border: deep glaze, a wave running along it, gold either side
    float ed = -oct - 560.0;
    float bd = BB_IN(ed - 300.0);
    float al = a_.x > a_.y * 0.8 ? P.y : P.x;
    float wave = BB_IN(abs(ed - 130.0 - 62.0 * sin(al / 74.0)) - 24.0);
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
  }
}`;

/** the grounds beyond the walls (world.ts's own frame: metres, P across and along; octD, lit, air in scope) */
export const GROUND_ORBIT = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  vec3 team = P.y < 0.0 ? vec3(0.04, 0.35, 1.0) : vec3(1.0, 0.32, 0.03);
  vec3 tf = texture2D(uTurf, P / 10.24).rgb * 3.2;
  float nm = texture2D(uNoise, P / 106.0).r;
  vec3 alb = vec3(0.4, 0.425, 0.46) * (0.88 + 0.24 * nm);
  alb = mix(alb, vec3(0.075, 0.085, 0.1), max(step(o, 2.4), step(abs(o - 15.0), 0.9)));
  alb = mix(alb, team * 0.7, smoothstep(0.05 + fw, 0.05, abs(o - 2.9) - 0.16));
  alb *= tf;
  float aa = fw * 0.7;
  float run = 0.5 + 0.5 * sin((P.x + P.y) * 0.16 - uT * 2.2);
  vec3 em = team * (smoothstep(0.07 + aa, 0.07 - aa, abs(o - 1.2)) * (0.6 + 1.2 * run * run)) + vec3(0.25, 0.8, 1.0) * smoothstep(0.08 + aa, 0.08 - aa, abs(o - 21.6)) * 1.3;
  float r2 = dot(P, P) / 3844.0;
  vec3 c = alb * (uSunCol * max(uSunDir.y, 0.0) + uSky + uFlood * 0.55 / (1.0 + r2 * r2) + vec3(0.5, 0.85, 1.0) * texture2D(uShade, P / SPAN2 + 0.5).g * 0.8);
  OUT(c + em)`;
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

type Uni = Record<string, THREE.IUniform>;
interface Way { rx: number; ry: number; z: number; ph: number; w: number; size: number; dr: number; dz: number; col: [number, number, number]; flex: number }

/**
 * Things that go round: each copy on its own ellipse about the ground, nose first, bending as it goes (fish
 * from side to side, whales up and down, ships not at all).
 */
export function swimmers(group: THREE.Group, model: THREE.BufferGeometry, U: Uni, ways: Way[]): void {
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(model.attributes)) if (k !== 'uv') g.setAttribute(k, a);
  g.setIndex(model.index);
  const A: number[] = [], B: number[] = [], C: number[] = [];
  for (const w of ways) {
    A.push(w.rx, w.ry, w.z, w.ph);
    B.push(w.w, w.size, w.dr, w.dz);
    C.push(...w.col, w.flex);
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4));
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
  g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4));
  g.instanceCount = ways.length;
  model.computeBoundingBox();
  const len = model.boundingBox!.max.y - model.boundingBox!.min.y;
  const lean = chromebook();
  const mat = new THREE.ShaderMaterial({
    name: 'world-swimmers',
    defines: { LEN: len.toFixed(3), ...(lean ? { BB_GRADE: '' } : {}) },
    uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec4 aCol, iA, iB, iC; attribute float aId;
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
        if (iC.a > 0.0) p.x += sw; else p.z += sw + abs(p.x) * abs(iC.a) * 0.9 * sin(uT * 1.1 + iA.w * 9.0) * step(0.0, p.y + 4.0);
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

/** the sheet of light in the jump gate */
export function gateLight(U: Uni, r: number): THREE.Mesh {
  const g = new THREE.CircleGeometry(r, 48).rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: U,
    vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uT; varying vec2 vU;
      void main(){ float r = length(vU); float a = atan(vU.y, vU.x) / 6.2831853;
        vec3 n = texture2D(uNoise, vec2(a * 0.75 + r * 0.22 - uT * 0.006, r * 0.42 - uT * 0.03)).rgb;
        float k = smoothstep(0.3, 1.0, r) * (0.25 + 1.1 * n.r * n.r) + pow(max(n.g * n.b * 3.0 - 0.75, 0.0), 2.0) * 1.1 + pow(r, 14.0) * 1.2;
        gl_FragColor = vec4(mix(vec3(0.05, 0.28, 1.0), vec3(0.45, 0.95, 1.0), k * 0.6) * k * 0.62, 1.0); }`,
  }));
  m.renderOrder = 6;
  return m;
}
