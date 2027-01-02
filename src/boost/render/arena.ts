import { rainfall } from './weather.ts';
import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ARENA, PADS } from '../sim/arena.ts';
import { BLUNT, PAD, padEdge, padZ } from './padshape.ts';
import { goalSurfaces, quarter, SHAPE, type Station, type TriMesh, wallLoop } from '../sim/shape.ts';
import { FRAME_W, goalBox } from './goalbox.ts';
import { goalWalls } from './goalwalls.ts';
import { CAUSTIC_GLSL, junglePaintGLSL, PATH_GLSL, placePaintGLSL, templePaintGLSL, villaPaintGLSL } from './places.ts';
import { miamiPaintGLSL, WAVED, WAVES } from './miami.ts';
import { MAPS, TIMES, type MapId, type MapLook, type TimeLook } from './looks.ts';
import { buildSurround, FAR_LIGHT, FAR_SUN, type SurroundView } from './surround.ts';
import { buildSpectacle, type Spectacle } from './spectacle.ts';
import { uWear, uWearOn, WEAR_SPAN } from './wear.ts';
import { GRADE_U } from './grade.ts';
import { buildWorld, GLSL_CITY, setScreenTexture, SHADE_SPAN, WORLD_LIGHT, WORLD_SUN, WORLD_U, type WorldView, useFloor } from './world.ts';

/**
 * The stadium, authored in the simulation's own frame (cm, z up) under one root group that turns it
 * into three's metres / y-up. The pitch (mown stripes, painted lines, team halves) and the shell (the
 * rounded ramps and the glass walls with their hex panels, cut away at the goal mouths) are built from
 * the same shape as the collision distance field: the real game's own measurements, the same in every
 * arena. Then the goals and their nets, the boost pads, the LED boards and (in the city) the LED armour
 * round each goal. Everything beyond the walls is its world (world.ts, surround.ts, spectacle.ts).
 */

const R = ARENA.R;
const BLUE = new THREE.Color(0x1d6dff);
const ORANGE = new THREE.Color(0xff7417);

/** 1 by day, 0 at night: every arena shader reads it, so the switch costs no recompiles */
export const uDay = { value: 1 };
/** the arena's palette (see ArenaTheme), shared by every arena shader */
const TH = {
  uPitchA: { value: new THREE.Color() },
  uPitchB: { value: new THREE.Color() },
  uPattern: { value: 0 },
  uLine: { value: new THREE.Color() },
  uLineGlow: { value: 0 },
  uWall: { value: new THREE.Color() },
  uGlass: { value: new THREE.Color() },
  uSeat: { value: new THREE.Color() },
  uFrost: { value: 0 },
  uTrim: { value: new THREE.Color() },
  /** the clock the wind, the rain and the lights run on */
  uClock: { value: 0 },
  /** the sun, for the shadows the trees, the poles and the stands throw over the pitch (read from the
   * world's shade map): toward it (sim x, y), the tangent of its height, how dark */
  uSunSh: { value: new THREE.Vector4(0, 1, 10, 0) },
  /** the city's arena: the lit dome, the running lights, the deck that mirrors the towers */
  uCityK: { value: 0 },
  uShade: WORLD_U.uShade,
  uCity: WORLD_U.uCity,
  uCityOn: WORLD_U.uCityOn,
  uRoad: WORLD_U.uRoad,
  uNoise: WORLD_U.uNoise,
  uTurf: WORLD_U.uTurf,
  /** rain: how soaked the pitch is (0 dry … 1 a storm's), and the clock its splashes run on */
  uWet: { value: 0 },
  /** what's driven over the turf (see wear.ts) */
  uWear,
  uWearOn,
};
/** the ball (0) and up to 8 cars, in sim cm (w = 1 for the ball): the wall's hex panels light up around them */
export const uNear = { value: Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, -9999, 0)) };

const GLSL_COMMON = /* glsl */ `
${chromebook() ? '#define BB_LEAN' : ''}
uniform float uDay;
uniform vec3 uPitchA, uPitchB, uLine, uWall, uGlass, uSeat, uTrim;
uniform float uPattern, uLineGlow, uFrost, uClock, uCityK, uCityOn;
uniform sampler2D uTurf;
uniform sampler2D uShade, uRoad;
uniform samplerCube uCity;
uniform sampler2D uWear;
uniform float uWearOn;
uniform vec4 uSunSh;
uniform float uWet;
float bbHash(vec2 p){ p = fract(p*vec2(233.34,851.73)); p += dot(p, p+23.45); return fract(p.x*p.y); }
uniform sampler2D uNoise;
${CAUSTIC_GLSL}
#ifdef BB_LEAN
float bbNoise(vec2 p){ return texture2D(uNoise, p / 32.0).r; }
#else
float bbNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(bbHash(i), bbHash(i+vec2(1,0)), u.x), mix(bbHash(i+vec2(0,1)), bbHash(i+vec2(1,1)), u.x), u.y); }
#endif
// distance to the nearest edge of a hexagon grid cell (0 at the edges)
float bbHex(vec2 p){ p = abs(p); vec2 q = vec2(p.x*1.1547, p.y + p.x*0.57735);
  vec2 pi = floor(q), pf = fract(q); float v = mod(pi.x + pi.y, 3.0);
  float ca = step(1., v), cb = step(2., v); vec2 ma = step(pf.xy, pf.yx);
  float e = dot(ma, 1.0 - pf.yx + ca*(pf.x+pf.y-1.0) + cb*(pf.yx-2.0*pf.xy));
  return e; }
// a height's screen-space slope turned into a perturbed normal (three's bump mapping, inlined)
vec3 bbBump(vec3 sp, vec3 sn, vec2 dh, float fd){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(abs(det) * sn - g); }
float bbHexEdge(vec2 p){ vec2 s = vec2(1.0, 1.7320508); vec2 a = mod(p, s) - s*0.5; vec2 b = mod(p - s*0.5, s) - s*0.5;
  vec2 g = dot(a,a) < dot(b,b) ? a : b; g = abs(g); return 0.5 - max(dot(g, normalize(s)), g.x); }
// in the shade of a tree, a pole, a stand? Down the sun's ray from p to the ground, and what the
// world's shade map has there
float bbStandShade(vec3 p){
  if (uSunSh.w <= 0.0) return 0.0;
  vec2 g = (p.xy - uSunSh.xy * (p.z / uSunSh.z)) * 0.01;
  return texture2D(uShade, g / ${(SHADE_SPAN * 2).toFixed(1)} + 0.5).r * uSunSh.w;
}
`;

/**
 * The ramps round the pitch, the way the real game dresses them: pale panels between dark seams above
 * a perforated tread, a line of light between, a dark rail where it meets the wall with a dash of light on every
 * panel. w: along the wall, up it (cm); gives `rc` (the colour) and `re` (its light, for the team's).
 */
const RAMP_GLSL = /* glsl */ `
// (how much of the team's paint is on it here)
float bbPaint = 0.0;
void bbRamp(vec2 w, float n, out vec3 rc, out float re){
  float fx = fwidth(w.x) + 0.01, fz = fwidth(w.y) + 0.01;
  float far = 1.0 - smoothstep(20.0, 70.0, fx);
  float pu = w.x / 512.0, id = floor(pu);
  // (the joints lean the way the real ones do, alternately)
  float lean = (mod(id, 2.0) - 0.5) * 0.0;
  float du = (0.5 - abs(fract(pu + lean) - 0.5)) * 512.0;
  float half2 = abs(fract(pu * 2.0) - 0.5) * 256.0;
  float shade = bbHash(vec2(id, 3.0));
  // pale slabs above, a darker tread below them, a groove with the team's light in it between the two
  float up = smoothstep(118.0 - fz, 118.0 + fz, w.y);
  rc = uWall * (1.06 + 0.06 * shade) * (0.985 + 0.03 * n) * mix(vec3(0.6, 0.62, 0.67), vec3(1.0), up);
  float seam = (1.0 - smoothstep(1.7, 1.7 + fx * 1.2, du)) * far;
  seam = max(seam, (1.0 - smoothstep(1.0, 1.0 + fx, abs(half2 - 128.0))) * (1.0 - up) * far * 0.5);
  float nx = abs(fract(pu) - 0.5) * 512.0;
  float near = 1.0 - smoothstep(1.2, 4.0, fx);
  // each slab a solid thing: its edges bevelled, one side catching the light, the other turned from it
  float side = step(0.5, fract(pu)) * 2.0 - 1.0;
  rc *= 1.0 - 0.12 * side * exp(-max(du - 1.7, 0.0) / 5.0) * far;
  rc *= mix(0.84, 1.0, smoothstep(0.0, 105.0, w.y)) * (0.96 + 0.1 * smoothstep(125.0, 245.0, w.y));
  // the tread: a fine honeycomb of holes, gone to its own grey before it can crawl
  float hole = smoothstep(0.34, 0.26, length((fract(vec2(w.x / 13.0 + 0.5 * mod(floor(w.y / 11.3), 2.0), w.y / 11.3)) - 0.5) * vec2(1.15, 1.0)));
  float band = smoothstep(22.0, 24.0, w.y) * smoothstep(104.0, 102.0, w.y) * step(18.0, du);
  rc *= 1.0 - band * mix(0.14, 0.52 * hole, 1.0 - smoothstep(1.4, 3.6, max(fx, fz)));
  // a hatch in every fourth upper slab, its edge just let in, a bolt at each corner of every one
  float hx = max(nx - 78.0, abs(w.y - 184.0) - 30.0), hk = step(0.75, fract(id * 0.25));
  rc *= 1.0 - hk * far * (0.28 * (1.0 - smoothstep(1.2, 1.2 + fx, abs(hx))) + 0.05 * step(hx, 0.0));
  if (near > 0.0) {
    float bolt = length(vec2(du - 15.0, min(abs(w.y - 134.0), abs(w.y - 234.0))));
    rc *= 1.0 - near * 0.4 * (1.0 - smoothstep(2.4, 2.4 + fx, bolt)) * step(0.6, bolt * 0.5);
  }
  // the team's paint: a run of slanted bars on every other upper slab, each thinner than the last
  {
    float px = (fract(pu * 0.5 + 0.25) - 0.5) * 1024.0 + (w.y - 184.0) * 0.6, q = (px + 150.0) / 60.0, qi = floor(q);
    float bw = 46.0 - 8.0 * qi, in5 = step(0.0, qi) * step(qi, 4.0);
    bbPaint = in5 * (1.0 - smoothstep(bw * 0.5 - fx * 0.5, bw * 0.5 + fx * 0.5, abs(fract(q) - 0.5) * 60.0)) * (1.0 - smoothstep(34.0 - fz * 0.5, 34.0 + fz * 0.5, abs(w.y - 184.0))) * (0.86 + 0.14 * n);
    bbPaint = mix(bbPaint, 0.16, smoothstep(14.0, 40.0, fx)) * step(uPattern, 1.5) + bbPaint * step(3.5, uPattern);
  }
  rc *= 1.0 - 0.55 * seam;
  float groove = 1.0 - smoothstep(4.5, 4.5 + fz, abs(w.y - 118.0));
  rc *= 1.0 - 0.8 * groove;
  float line = (1.0 - smoothstep(2.0, 2.0 + fz, abs(w.y - 118.0))) * smoothstep(12.0, 16.0, du + 40.0 * (1.0 - far));
  if (uPattern > 2.5 && uPattern < 3.5) {
    // (the temple in the mist: dressed stone, course on course, no two blocks alike; its top course worked in a key pattern)
    vec2 bk = w / vec2(118.0, 41.5);
    bk.x += 0.5 * mod(floor(bk.y), 2.0) + 0.17 * bbHash(vec2(floor(bk.y), 1.0));
    vec2 bf = 0.5 - abs(fract(bk) - 0.5), bw_ = vec2(fx / 118.0, fz / 41.5);
    float one = bbHash(floor(bk) + 2.0), mort = min(bf.x * 118.0, bf.y * 41.5);
    float crisp = 1.0 - smoothstep(6.0, 26.0, fx);
    rc = uWall * mix(1.0, 0.74 + 0.5 * one, mix(0.45, 1.0, crisp)) * mix(vec3(1.0), mix(vec3(1.1, 0.95, 0.98), vec3(0.92, 0.98, 1.1), fract(one * 7.0)), 0.7) * (0.86 + 0.28 * n);
    rc *= mix(1.0, mix(0.42, 1.0, smoothstep(1.0, 3.4 + fx, mort)) * (1.0 + 0.16 * (1.0 - smoothstep(3.0, 9.0, bf.y * 41.5)) * step(0.5, fract(bk.y))), crisp);
    rc *= mix(0.8, 1.06, smoothstep(0.0, 240.0, w.y));
    re = 0.0;
  } else if (uPattern < 0.5) {
    // (the coliseum's: a skirt of little glazed tiles, chequered, then blocks of cream stone, ivy come over the top of them)
    bbPaint = line = 0.0;
    vec2 tg = w / 15.5, ti = floor(tg), tf = 0.5 - abs(fract(tg) - 0.5);
    float fine = 1.0 - smoothstep(4.0, 11.0, fx), low_ = 1.0 - smoothstep(148.0 - fz, 148.0 + fz, w.y);
    vec3 tile = mix(vec3(0.9, 0.84, 0.76), vec3(0.58, 0.5, 0.47), mod(ti.x + ti.y, 2.0)) * (0.86 + 0.28 * bbHash(ti)) * mix(0.6, 1.0, smoothstep(0.03, 0.12, min(tf.x, tf.y)));
    tile = mix(vec3(0.72, 0.65, 0.59), tile, fine);
    vec2 bk = (w - vec2(0.0, 148.0)) / vec2(96.0, 51.0);
    bk.x += 0.5 * mod(floor(bk.y), 2.0);
    vec2 bf = 0.5 - abs(fract(bk) - 0.5);
    vec3 blk = vec3(0.98, 0.94, 0.86) * mix(1.0, (0.86 + 0.26 * bbHash(floor(bk) + 2.0)) * mix(0.55, 1.0, smoothstep(1.0, 3.4 + fx, min(bf.x * 96.0, bf.y * 51.0))), 1.0 - smoothstep(8.0, 30.0, fx));
    rc = uWall * mix(blk, tile, low_) * (0.9 + 0.2 * n) * mix(0.82, 1.05, smoothstep(0.0, 240.0, w.y));
    #ifdef BB_LEAN
    rc *= 0.7;
    #endif
    rc = mix(rc, uWall * 0.85, (1.0 - smoothstep(6.0 - fz, 6.0 + fz, abs(w.y - 150.0))));
    float drop = 262.0 - 70.0 * (sin(w.x * 0.0031) + sin(w.x * 0.0077 + 1.0) * 0.7 + sin(w.x * 0.021) * 0.35 - 0.15) - 34.0 * n;
    float ivy = smoothstep(drop - 8.0 - fz, drop + 8.0, w.y + 14.0 * bbHash(floor(w / 9.0)) * fine);
    rc = mix(rc, mix(vec3(0.03, 0.085, 0.018), vec3(0.12, 0.23, 0.045), mix(0.4, bbHash(floor(w / 8.0) + 5.0), fine)), ivy * 0.92);
  } else if (uPattern > 1.5 && uPattern < 2.5) {
    // (the temple's: a stepped fret cut round the upper slabs, moss creeping up from the grass)
    float t3 = abs(fract(w.x / 128.0) - 0.5) * 2.0, fy = (w.y - 134.0) / 96.0;
    float fr_ = step(floor(t3 * 5.0) / 5.0, fy) * step(0.0, fy) * step(fy, 1.0) * far;
    rc *= 1.0 - 0.4 * fr_;
    float ms = smoothstep(0.55, 0.85, n * 0.7 + 0.6 * (1.0 - smoothstep(0.0, 210.0, w.y)));
    rc = mix(rc, vec3(0.07, 0.15, 0.03) * (0.7 + 0.7 * n), ms * 0.3);
  }
  // the kerb at its foot
  rc = mix(rc * 0.55, rc, smoothstep(5.0 - fz, 5.0 + fz, w.y));
  // the rail along the top
  float rail = smoothstep(250.0 - fz, 250.0 + fz, w.y);
  rc = mix(rc, uWall * (uPattern < 0.5 ? 0.85 : 0.16) + 0.008, rail);
  rc *= 1.0 + rail * 1.2 * (1.0 - smoothstep(2.0, 2.0 + fz, abs(w.y - 254.0)));
  float dash = (1.0 - smoothstep(92.0 - fx, 92.0 + fx, nx)) * (1.0 - smoothstep(6.0, 6.0 + fz, abs(w.y - 276.0)));
  re = mix(dash, 0.3 * (1.0 - smoothstep(8.0, 8.0 + fz, abs(w.y - 276.0))), smoothstep(40.0, 120.0, fx));
  re = max(re, line * 0.42);
}
`;

/** the goals' panels: pale, a little cooler than the ramps */
const GOAL_PALE = 'mix(vec3(0.34, 0.35, 0.37), vec3(0.16, 0.17, 0.2), uCityK)';

/** the wall's net: big hexagons in fine bright lines, as the real arenas' (cm across a cell) */
const NET = 560;

/**
 * Real turf is never one printed green: broad patches lean olive or blue-green, and it's worn where
 * the play is (in front of each goal, round the centre spot): paler, yellower, thin to the soil in
 * the worst of it; and its green is a natural one, a little less saturated than paint. Edits `col`
 * at `P` (sim cm); `nz` names the noise function. The mown surface and the blades share it, so they
 * meet without an edge.
 */
const turfToneGLSL = (nz: string) => /* glsl */ `{
    float hz = ${nz}(P * 0.0009 + 31.0);
    // (living grass: yellow-green, not the blue-green of paint; full mode a deeper, less neon green,
    // the way a real pitch looks on a broadcast)
    #ifdef BB_LEAN
    col *= vec3(1.13, 0.9, 0.56);
    #else
    col *= vec3(1.1, 0.9, 0.45);
    #endif
    col *= mix(vec3(1.04, 1.0, 0.9), vec3(0.96, 1.0, 1.02), hz);
    float gy = ${ARENA.Y.toFixed(1)} - abs(P.y);
    float wz = max(1.0 - smoothstep(0.5, 1.15, length(vec2(P.x / 1500.0, (gy - 520.0) / 720.0))), (1.0 - smoothstep(200.0, 950.0, length(P))) * 0.75);
    float tl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // (the wear's patchiness: the turf's own grain, n, already worked out)
    if (wz > 0.23 && gy > 0.0) {
      float worn = clamp((wz * 1.3 - 0.3) * (0.3 + n * 1.1), 0.0, 1.0);
      col = mix(col, col * vec3(1.2, 1.06, 0.62) + tl * vec3(0.06, 0.04, 0.0), smoothstep(0.12, 0.55, worn) * 0.3);
      col = mix(col, tl * vec3(1.05, 0.76, 0.45), smoothstep(0.62, 1.0, worn) * 0.12);
      tl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    }
    #ifdef BB_LEAN
    col = mix(vec3(tl), col, 0.81);
    #else
    col = mix(vec3(tl), col, 0.93);
    #endif
  }`;

/**
 * The park's painted pitch: each goal area filled in its team's colour with darker bars across it, a
 * broad ring round the centre half blue and half orange, and hash bars down the touchlines, all sprayed
 * on grass that's scuffed through here and there. Edits `col` at `P`; `nz` the noise function, `aa` the
 * softness of an edge (cm).
 */
const parkPaintGLSL = (nz: string) => /* glsl */ `if (uPattern > 0.5 && uPattern < 1.5) {
    vec2 bq = vec2(abs(P.x), ${ARENA.Y.toFixed(1)} - abs(P.y));
    float pr = length(P);
    #define BB_E(d) (1.0 - smoothstep(-paa, paa, d))
    float inBox = BB_E(max(bq.x - 1690.0, bq.y - 1040.0)) * step(0.0, bq.y);
    float bars = smoothstep(-paa, paa, abs(fract((bq.x + bq.y) / 520.0) - 0.5) * 520.0 - 150.0);
    float ringP = BB_E(abs(pr - 855.0) - 135.0) * smoothstep(60.0 - paa, 60.0 + paa, abs(P.y));
    // (the hash bars: slanting, from the halfway line to level with each box)
    float hx = abs(P.x) - 3250.0;
    float hash = BB_E(abs(hx) - 300.0) * smoothstep(420.0 - paa, 420.0 + paa, abs(P.y)) * BB_E(abs(P.y) - 3300.0) * smoothstep(-paa, paa, abs(fract((abs(P.y) - hx * 0.9) / 640.0) - 0.5) * 640.0 - 190.0);
    float pk = max(max(inBox * mix(1.0, 0.72, bars), ringP), hash);
    float sc = ${nz}(P * 0.0021 + 3.0) * 0.5 + ${nz}(P * 0.009) * 0.32 + ${nz}(P * 0.05) * 0.18;
    float worn = smoothstep(0.6, 0.72, sc + 0.1 * (1.0 - smoothstep(0.0, 900.0, bq.y)) * step(bq.x, 900.0));
    vec3 pc = P.y < 0.0 ? vec3(0.018, 0.105, 0.52) : vec3(0.66, 0.17, 0.012);
    pc *= mix(1.0, 0.62, bars * inBox);
    float grain = 0.94 + 0.1 * ${nz}(P * 0.09);
    col = mix(col, pc * grain, pk * (0.95 - 0.1 * worn));
  }`;

/** A pitch under snow: swept off it into banks along the walls (wider here and there, piled
 * in the corners), a few small patches left lying all over, and frost on the grass in drifts. The
 * mown surface and the blades work these out the same way (N: their noise function), from P and oct */
const winterGLSL = (N: string) => /* glsl */ `
      float wIn = -(oct + ${R.toFixed(1)});
      float wBankW = 240.0 + 300.0 * ${N}(P * 0.0011) + 160.0 * ${N}(P * 0.006);
      float wBank = 1.0 - smoothstep(wBankW * 0.5, wBankW, wIn);
      // (small patches, a metre or two across, few and far between)
      float wPn = ${N}(P * 0.009) * 0.6 + ${N}(P * 0.035) * 0.28 + ${N}(P * 0.11) * 0.12;
      float wPatch = smoothstep(0.765, 0.80, wPn) * smoothstep(0.45, 0.6, ${N}(P * 0.0013 + 5.0));
      float wFrost = smoothstep(0.4, 0.8, ${N}(P * 0.0022) * 0.6 + ${N}(P * 0.011) * 0.4) * 0.6 + 0.1;
`;

/** Chromebook mode's lighting for the stadium's surfaces: matte (Lambert) under the sky light and the
 * key light, in place of the full physical model's specular, reflections and shadows: the bulk of
 * what each stadium pixel cost. (Metals keep some brightness: with no reflections they went black) */
const LEAN_LIGHTS = /* glsl */ `
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
{
  vec3 bbAlb = BRDF_Lambert( diffuseColor.rgb * ( 1.0 - 0.45 * metalnessFactor ) );
  vec3 bbIrr = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
  bbIrr += getHemisphereLightIrradiance( hemisphereLights[ 0 ], normal );
  #endif
  reflectedLight.indirectDiffuse += bbIrr * bbAlb;
  #if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
    reflectedLight.directDiffuse += directionalLights[ i ].color * saturate( dot( normal, directionalLights[ i ].direction ) ) * bbAlb;
  }
  #pragma unroll_loop_end
  #endif
}
`;
const leanShader = (fs: string) => fs.replace('#include <lights_fragment_begin>', LEAN_LIGHTS).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '');

/** Chromebook mode: every plain standard material under o lit the cheap way (patched ones do it in simPatch) */
function leanLit(o: THREE.Object3D): void {
  if (!chromebook()) return;
  o.traverse((x) => {
    const m = (x as THREE.Mesh).material;
    for (const mm of m ? (Array.isArray(m) ? m : [m]) : []) {
      const sm = mm as THREE.MeshStandardMaterial;
      if (!sm.isMeshStandardMaterial || sm.userData.bbLean || Object.prototype.hasOwnProperty.call(sm, 'onBeforeCompile')) continue;
      sm.userData.bbLean = true;
      sm.onBeforeCompile = (sh) => {
        sh.fragmentShader = leanShader(sh.fragmentShader);
      };
      sm.customProgramCacheKey = () => 'bblean';
      sm.needsUpdate = true;
    }
  });
}

/** shader hooks onto a standard material: vSim = the vertex in simulation coordinates */
function simPatch(mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial, frag: string, uniforms: Record<string, THREE.IUniform> = {}, decl = ''): void {
  // (every patch shares this closure's source, which is three's default program key)
  const key = 'bb' + hashStr(frag + decl) + (chromebook() ? 'L' : '');
  mat.userData.bbLean = true;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uDay }, TH);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSim;\nvarying vec2 vBB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSim = position;\nvBB = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSim;\nvarying vec2 vBB;\n' + GLSL_COMMON + decl)
      .replace('#include <map_fragment>', frag)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += bbEmit;')
      // (a patch that defines BB_WET gives a roughness bbWetR the surface is at most: wet, it shines)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifdef BB_WET\nroughnessFactor = min(roughnessFactor, bbWetR);\n#endif')
      // (the city's deck mirrors the city itself, below: none of the soft image light's sheen on top)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#ifdef BB_WET\nreflectedLight.indirectSpecular *= 1.0 - 0.94 * uCityK;\nreflectedLight.directSpecular *= 1.0 - 0.6 * uCityK;\n#endif')
      // (and standing water shows the light it mirrors cool and grey, not the colours of what's in it)
      .replace('#include <opaque_fragment>', '#ifdef BB_WET\noutgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.9, 0.97, 1.08), bbWetGrey);\n#endif\n#include <opaque_fragment>')
      // (a patch that defines BB_NRM gives a height bbH, in metres, to relief the surface with)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef BB_NRM\nnormal = bbBump(-vViewPosition, normal, vec2(dFdx(bbH), dFdy(bbH)), faceDirection);\n#endif');
    if (chromebook()) sh.fragmentShader = leanShader(sh.fragmentShader);
  };
}

function hashStr(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** something the light sets: a number, a colour or a vector in a uniform, or a pair of functions */
export type LightSlot = { value: unknown } | { get: () => number; set: (v: number) => void };

export interface ArenaView {
  /** Chromebook mode: how much of what only decorates is left out, for a processor that can't keep up (0 nothing,
   * 1 the birds, the petals and the like, 2 the great creatures over the pitch too) */
  setWork: (k: number) => void;
  root: THREE.Group;
  setDay(day: boolean): void;
  setLook(t: TimeLook, map: MapLook): void;
  /** the numbers its light is made of (the sun's own, and where the sun is, apart): see daylight.ts */
  light: { rest: LightSlot[]; sun: LightSlot[] };
  relight(dir: [number, number, number], shade: number, t: TimeLook): void;
  /** lightning lighting the rain (0 none) */
  flash(k: number): void;
  /** 0 low … 2 high: how much grass grows */
  setQuality(q: number): void;
  update(t: number, pads: Float32Array, excite: number, score: [number, number], clock: string): void;
  /** what the LED boards round the bowl say */
  banner(items: BoardItem[]): void;
  /** the menus' showroom: the pitch and the world round it (no walls, goals or pads) */
  showroom(on: boolean): void;
  /** Heatseeker: the goal the ball is hunting (+1 orange's, −1 blue's, 0 none) pulses in the sender's
   * colour, harder the hotter (k 0…1) */
  heatTarget(dir: number, k: number): void;
  /** the world's shade map for the look that's on (call after setLook, before drawing) */
  bake(r: THREE.WebGLRenderer): void;
  /** where the camera is, before each frame (see WorldView.see) */
  see(cam: THREE.Vector3): void;
  /** what moves out in the world: kept out of every captured reflection */
  movers: THREE.Object3D[];
  /** the parts kept out of the deck's mirror: the deck itself, the glass, the weather */
  mirrorHides: THREE.Object3D[];
}

/** the wall's foot all the way round as (x, y, nx, ny) samples, R in from the wall (so x + nx·(R + o) stands
 * o outside it); len = arc length at the wall */
function perimeter(offset: number, step: number, joint: 8 | 4 = 8): { p: number[][]; len: number[]; at: Station[] } {
  const at = wallLoop(step, joint);
  at.push(at[0]);
  const p = at.map((s) => [s.x - s.mx * R, s.y - s.my * R, s.mx, s.my]);
  const len = [0];
  for (let i = 1; i < p.length; i++) {
    const o = R + offset;
    len.push(len[i - 1] + Math.hypot(p[i][0] + p[i][2] * o - p[i - 1][0] - p[i - 1][2] * o, p[i][1] + p[i][3] * o - p[i - 1][1] - p[i - 1][3] * o));
  }
  return { p, len, at };
}

/** the walls between two heights, with the ramp up from the floor and the curve into the ceiling, as the
 * physics has them (sim/shape.ts) */
function shellGeometry(z0: number, z1: number): THREE.BufferGeometry {
  // (Chromebook mode: longer stretches of wall)
  const lean = chromebook();
  const { at, len } = perimeter(0, lean ? 440 : 220, 8);
  const n = 8;
  const q = quarter(n);
  const top = ARENA.Z - SHAPE.R_TOP;
  // the rows up the wall: how far in from it, how high, and which way the surface leans (cos, sin)
  type Row = (r: number) => [number, number, number, number];
  const rows: Row[] = [];
  if (z0 < R) for (let k = n; k >= 0; k--) rows.push((r) => [q[k][0] * r, q[k][1] * r, Math.cos(((k / n) * Math.PI) / 2), -Math.sin(((k / n) * Math.PI) / 2)]);
  const lo = Math.max(z0, R);
  const hi = Math.min(z1, top);
  const m = Math.max(1, Math.round((hi - lo) / (lean ? 900 : 200)));
  for (let k = z0 < R ? 1 : 0; k <= m; k++) rows.push(() => [0, lo + ((hi - lo) * k) / m, 1, 0]);
  if (z1 > top) for (let k = 1; k <= n; k++) rows.push(() => [q[k][0] * SHAPE.R_TOP, ARENA.Z - q[k][1] * SHAPE.R_TOP, Math.cos(((k / n) * Math.PI) / 2), Math.sin(((k / n) * Math.PI) / 2)]);
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  for (const row of rows)
    at.forEach((s, i) => {
      const [u, z, c, sn] = row(s.r);
      pos.push(s.x - s.mx * u, s.y - s.my * u, z);
      nrm.push(-c * s.mx, -c * s.my, -sn);
      uv.push(len[i], z);
    });
  const idx: number[] = [];
  const W = at.length;
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const a = j * W + i;
      idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// (the mouth in the back wall: as wide and tall as the goal plus its rounded posts and crossbar, its
// top corners rounded; sim/shape.ts inMouth)
const GOAL_CUT = /* glsl */ `
  {
    vec2 gq = vec2(abs(vSim.x) - ${(ARENA.GOAL_W - SHAPE.R_EDGE).toFixed(1)}, vSim.z - ${(ARENA.GOAL_H - SHAPE.R_EDGE).toFixed(1)});
    if (abs(vSim.y) > ${(ARENA.Y - R - 25).toFixed(1)} && abs(vSim.x) < ${(ARENA.GOAL_W + SHAPE.BEVEL).toFixed(1)} && vSim.z < ${(ARENA.GOAL_H + SHAPE.BEVEL).toFixed(1)}
      && (gq.x <= 0.0 || gq.y <= 0.0 || length(gq) < ${(SHAPE.R_EDGE + SHAPE.BEVEL).toFixed(1)})) discard;
  }
`;

/** a sim-frame triangle mesh as geometry with smooth normals */
function triGeo(m: TriMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.v, 3));
  g.setIndex(m.t);
  g.computeVertexNormals();
  return g;
}

const GOAL_FLOOR_GLSL = /* glsl */ `
${PATH_GLSL}
vec3 bbGoalFloor(vec2 P, float aa){
  vec2 q = vec2(P.x, abs(P.y) - ${ARENA.Y.toFixed(1)});
  vec2 t = vec2(q.x / 298.7 + 0.5, q.y / 160.0);
  vec2 j = (0.5 - abs(fract(t) - 0.5)) * vec2(298.7, 160.0);
  float s = 1.0 - smoothstep(1.6, 1.6 + aa, min(j.x, j.y));
  vec3 c = ${GOAL_PALE} * (0.92 + 0.1 * bbHash(floor(t)));
  // (a darker band just inside the line)
  c *= mix(0.55, 1.0, smoothstep(0.0, aa, abs(q.y - 58.0) - 9.0));
  return c * (1.0 - 0.7 * s);
}
`;

function pitch(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(ARENA.X * 2, (ARENA.Y + ARENA.GOAL_D) * 2, 8, 10);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  simPatch(
    mat,
    /* glsl */ `
    vec2 P = vSim.xy;
    // outside the octagon and not in a goal: nothing (the ramps cover the edge)
    float oct = max(max(abs(P.x) - ${ARENA.X.toFixed(1)}, abs(P.y) - ${ARENA.Y.toFixed(1)}), (abs(P.x)+abs(P.y) - ${ARENA.CORNER.toFixed(1)})*0.7071);
    bool inGoal = (abs(P.x) < ${ARENA.GOAL_W.toFixed(1)} && abs(P.y) < ${(ARENA.Y + ARENA.GOAL_D).toFixed(1)}) || (abs(P.x) < ${(ARENA.GOAL_W + SHAPE.BEVEL).toFixed(1)} && abs(P.y) < ${(ARENA.Y + SHAPE.BEVEL).toFixed(1)});
    if (oct > 0.0 && !inGoal) discard;
    // the snowy pitch: where the snow lies is worked out once (see pitch(): the bake) and read back:
    // (r) cover, (g) depth shading, (b) frost on the grass, (a) frost round the edges; and in full
    // mode a second map: (r) the wind's ridges, (g) the berms along the lanes, (b) the ripples
    vec4 bbSnow = vec4(0.0);
    vec4 bbSnow2 = vec4(0.5, 0.0, 0.5, 0.0);
    if (uSnowOn > 0.5) {
      vec2 suv = P * vec2(${(0.5 / ARENA.X).toExponential(6)}, ${(0.5 / (ARENA.Y + ARENA.GOAL_D)).toExponential(6)}) + 0.5;
      bbSnow = texture2D(uSnowMap, suv);
      #ifndef BB_LEAN
      bbSnow2 = texture2D(uSnowMap2, suv);
      #endif
    }
    float bbRimFrost = 0.0;
    float side = sign(P.y);
    vec3 team = side < 0.0 ? vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}) : vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)});
    // the turf, mown to the arena's pattern: bands, checks, diamonds or rings (or synthetic panels)
    float synth = step(4.5, uPattern);
    float fw = fwidth(P.y) + fwidth(P.x);
    // mown grass changes shade with the way you look along it (each stripe's blades lie the other way)
    vec3 camSim = vec3(cameraPosition.x * 100.0, -cameraPosition.z * 100.0, cameraPosition.y * 100.0);
    vec3 vd = normalize(vSim - camSim);
    float lean = uPattern < 0.5 || uPattern > 2.5 ? vd.y : (uPattern < 1.5 ? vd.x * 0.6 + vd.y * 0.6 : (vd.x + vd.y) * 0.7071);
    float band;
    vec3 col;
    float bbH = 0.0;
    vec3 bbTf = vec3(1.0);
    float stripeK = 1.0, bbStone = 0.0;
    {
      float pw = 18.0 + fw;
      if (uPattern < 0.5) { vec2 c = abs(fract(P / 384.0) - 0.5) * 384.0 - 96.0; band = 0.5 * (smoothstep(-pw, pw, c.x) + smoothstep(-pw, pw, c.y)); }
      else if (${WAVED}) band = smoothstep(-pw, pw, abs(fract(${WAVES('P')} / 1024.0 + 0.25) - 0.5) * 1024.0 - 256.0);
      else if (uPattern < 1.5) {
        vec2 c = abs(fract(P / 1024.0) - 0.5) * 1024.0 - 256.0;
        band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y));
      } else if (uPattern < 2.5) {
        vec2 d = vec2(P.x + P.y, P.x - P.y) * 0.7071;
        vec2 c = abs(fract(d / 1100.0) - 0.5) * 1100.0 - 275.0;
        band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y));
      } else if (uPattern < 3.5) band = 0.5;
      else band = 0.5 + 0.5 * step(0.5, fract(P.y / 2048.0));
      col = mix(uPitchA, uPitchB, band) * (uTurfBake > 0.5 ? 1.0 : mix(0.85, 1.0, uDay));
      // the turf at every scale: broad patches, clumps, tufts and blades, each octave fading out
      // before it gets smaller than a pixel (so there's grain at every distance and no shimmer)
      float n = bbNoise(P * 0.0035) * 0.4 + bbNoise(P * 0.012) * 0.35 + bbNoise(P * 0.045) * 0.25;
      col *= 0.92 + 0.16 * n;
      if (synth < 0.5) ${turfToneGLSL('bbNoise')}
      #ifndef BB_LEAN
      // (the blades themselves, from a square of real modelled turf: blender/boostturf.py)
      // (or of whatever the deck's made of: blender/boostdeck.py)
      float tiled = max(1.0 - synth, step(5.5, uPattern));
      bbTf = texture2D(uTurf, P / (synth < 0.5 ? 320.0 : 512.0), -0.5).rgb * 3.2;
      if (synth < 0.5) col *= bbTf;
      // the blades' relief for the light (not on the goals' floors)
      bbH = (bbTf.g - 1.0) * (synth > 0.5 ? 0.0022 : 0.004) * tiled * (1.0 - smoothstep(0.8, 3.0, fw)) * (1.0 - step(${ARENA.Y.toFixed(1)}, abs(P.y)) * step(abs(P.x), ${ARENA.GOAL_W.toFixed(1)}));
      #define BB_NRM
      #endif
      // (never cancelling the stripes out: they read from every end, just stronger along the cut)
      if (uTurfBake < 0.5) {
        #ifdef BB_LEAN
        col *= 1.0 + (0.07 + 0.11 * abs(lean)) * (band * 2.0 - 1.0) * (1.0 - synth);
        #else
        // (full mode: the cut as a broadcast shows it: the stripe whose blades lie away from you
        // silvery pale, a little washed out, the one whose blades lie toward you deep and rich)
        float sh = (0.23 + 0.2 * abs(lean)) * (band * 2.0 - 1.0) * (1.0 - synth);
        stripeK = 1.0 + sh;
        col *= stripeK;
        float sl = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, vec3(sl) * vec3(0.96, 1.04, 0.92), max(sh, 0.0) * 0.28);
        col = mix(col, col * vec3(0.94, 1.0, 0.9), max(-sh, 0.0) * 0.8);
        #endif
      }
      // each stripe its own faint shade, and a cooler, bluer cast on the dark ones
      float sid = floor(${WAVES('P')} / 512.0) * step(0.5, uPattern) + floor(P.x / 1024.0) * step(0.5, uPattern) * step(uPattern, 1.5);
      col *= 0.96 + 0.08 * bbHash(vec2(sid, 3.7)) * (1.0 - synth);
      col = mix(col, col * vec3(0.92, 1.0, 1.08), (1.0 - band) * 0.5 * (1.0 - synth));
      // the turf darkens where it runs up under the walls
      col *= mix(0.8, 1.0, smoothstep(0.0, 700.0, -(oct + ${R.toFixed(1)})));
      {
        float paa = fw * 0.7 + 1.5;
        ${parkPaintGLSL('bbNoise')}
        ${junglePaintGLSL('bbNoise', ARENA.Y)}
        ${templePaintGLSL('bbNoise', ARENA.Y)}
        ${villaPaintGLSL('bbNoise')}
        ${miamiPaintGLSL('bbNoise', ARENA.Y)}
      }
      bbH *= 1.0 - bbStone;
      ${placePaintGLSL('bbNoise', ARENA.Y)}
      #ifndef BB_LEAN
      if (uPattern > 5.5) col *= mix(vec3(1.0), bbTf, 0.62);
      #endif
      if (uPattern > 4.5 && uPattern < 5.5) {
        // the city's deck: worn black tarmac in great plates, a grit in it, tyre-dark down the middle
        float gr = bbNoise(P * 0.35) * (1.0 - smoothstep(1.5, 6.0, fw)) + 0.5 * smoothstep(1.5, 6.0, fw);
        col = mix(uPitchA, uPitchB, n) * (0.72 + 0.56 * gr);
        vec2 pq = abs(fract(P / 1024.0 + 0.5) - 0.5) * 1024.0;
        float jt = 1.0 - smoothstep(3.0, 5.0 + fw, min(pq.x, pq.y));
        col *= 1.0 - 0.75 * jt;
        // street paint, scuffed: hazard bars by each goal, chevrons down the wings, a block in the corners
        float paa = fw * 0.7 + 1.5;
        vec2 bq = vec2(abs(P.x), ${ARENA.Y.toFixed(1)} - abs(P.y));
        vec3 tp = P.y < 0.0 ? vec3(0.03, 0.17, 0.7) : vec3(0.78, 0.2, 0.012);
        float sc = bbNoise(P * 0.004 + 9.0) * 0.45 + bbNoise(P * 0.021) * 0.33 + bbNoise(P * 0.11) * 0.22;
        float keep = 1.0 - smoothstep(0.52, 0.64, sc) * 0.16;
        float hz = smoothstep(-paa, paa, abs(bq.x - 1440.0) * -1.0 + 300.0) * smoothstep(-paa, paa, 1090.0 - bq.y) * step(60.0, bq.y);
        float hb = smoothstep(-paa, paa, abs(fract((bq.x + bq.y) / 260.0) - 0.5) * 260.0 - 65.0);
        col = mix(col, tp * 0.85, hz * hb * keep);
        float cr = smoothstep(-paa, paa, abs(P.x) + abs(P.y) - 6450.0) * smoothstep(-paa, paa, 7500.0 - abs(P.x) - abs(P.y));
        float cb = smoothstep(-paa, paa, abs(fract((abs(P.x) - abs(P.y)) / 420.0) - 0.5) * 420.0 - 120.0);
        col = mix(col, vec3(0.3, 0.31, 0.33), cr * cb * keep * 0.75);
        // 加速, "accelerate", down the middle of each half, the right way up for whoever's attacking it
        vec2 k = vec2(P.x * sign(P.y), abs(P.y) - 2620.0);
        k = vec2(k.x / 1050.0 + 0.5, k.y / 2100.0 + 0.5);
        if (k.x > 0.0 && k.x < 1.0 && k.y > 0.0 && k.y < 1.0) {
          float sd = (texture2D(uRoad, k).r - 0.5) * 2.0 * 20.0 * 4.1;
          col = mix(col, tp * 0.9, smoothstep(-paa, paa, sd) * keep);
        }
      }
      #ifdef BB_LEAN
      // (the bake: the turf's colour without the light of day or the view's sheen, and the stripe)
      if (uTurfBake > 0.5 && uTurfBake < 1.5) {
        col = mix(col, col * (0.55 + team * 0.9), smoothstep(800.0, 5000.0, abs(P.y)) * 0.55);
        if (abs(P.y) > ${ARENA.Y.toFixed(1)}) col = bbGoalFloor(P, 5.0);
        gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), band);
        return;
      }
      #endif
    }
    // frost: white round the edges, patchy, and a dusting all over
    if (uFrost > 0.0) {
      float frost;
      if (uSnowOn > 0.5) frost = bbSnow.a;
      else {
        float rim = smoothstep(-1000.0, -150.0, oct);
        float fn = bbNoise(P * 0.004) * 0.6 + bbNoise(P * 0.03) * 0.4;
        frost = uFrost * clamp(rim * (0.2 + 1.1 * fn) + smoothstep(0.78, 0.95, fn) * 0.2, 0.0, 1.0);
      }
      bbRimFrost = frost;
      col = mix(col, vec3(0.62, 0.68, 0.74) * mix(0.6, 1.0, uDay), frost * 0.75);
    }
    // a wash of team colour toward each end
    col = mix(col, col * (0.55 + team * 0.9), smoothstep(800.0, 5000.0, abs(P.y)) * 0.55);
    // lines: crisp painted strips (one distance to the nearest, so the edges stay sharp and even),
    // a soft glow round them
    float aa = fwidth(P.x) * 1.2 + 0.8;
    float lw = 22.0;
    float r = length(P);
    vec2 gb = vec2(abs(P.x), ${ARENA.Y.toFixed(1)} - abs(P.y));
    float box = max(gb.x - 1800.0, gb.y - 1150.0);
    float arc = abs(length(vec2(P.x, abs(P.y) - (${ARENA.Y.toFixed(1)} - 1150.0))) - 900.0);
    float dl = abs(P.y) - lw;
    dl = min(dl, abs(r - 1100.0) - lw);
    dl = min(dl, r - 60.0);
    if (gb.y >= 0.0) dl = min(dl, abs(box) - lw);
    if (abs(P.y) <= ${ARENA.Y.toFixed(1)} - 1150.0) dl = min(dl, arc - lw);
    if (uPattern < 0.5 || (uPattern > 2.5 && uPattern < 3.5)) dl = 1e4;
    #ifndef BB_LEAN
    // (full mode, close in: a painted edge on grass is ragged, blade by blade, not ruled)
    if (abs(dl) < 8.0 && synth < 0.5) dl += (bbNoise(P * vec2(0.55, 0.4) + 7.0) - 0.5) * 3.2 * (1.0 - smoothstep(0.6, 2.5, fw));
    #endif
    float L = 1.0 - smoothstep(-aa, aa, dl);
    float halo = exp(-max(dl, 0.0) / 45.0) * (1.0 - L);
    bbH *= 1.0 - L;
    // the boundary where the ramp starts
    float edge = abs(oct + ${R.toFixed(1)});
    float bnd = 1.0 - smoothstep(lw - aa, lw + aa, edge);
    #ifdef BB_LEAN
    // (the second bake: how far to the nearest line and to the ramp's foot, where water lies, the goals' floor lights)
    if (uTurfBake > 1.5) {
      float low = bbNoise(P * 0.0017 + 4.0) * 0.62 + bbNoise(P * 0.009) * 0.28 + bbNoise(P * 0.04) * 0.1;
      gl_FragColor = vec4(dl / 128.0 + 0.5, low, edge / 128.0, 0.0);
      return;
    }
    #endif
    // the goal line
    float gl = (1.0 - smoothstep(30.0 - aa, 30.0 + aa, abs(abs(P.y) - ${ARENA.Y.toFixed(1)}))) * step(abs(P.x), ${ARENA.GOAL_W.toFixed(1)});
    vec3 lineC = mix(uLine, mix(uLine, team * vec3(1.0, 1.35, 1.0) * 1.15, smoothstep(0.0, 420.0, abs(P.y))), uCityK);
    vec3 cityEm = vec3(0.0);
    // (painted on: a touch of wear, the turf's shading still under it)
    float wear = 1.0, paintK = 1.0;
    if (L > 0.0) {
      wear = 0.9 + 0.1 * bbNoise(P * 0.35);
      // (paint on grass: on the blades, not between them; the grain shows through it close in, and
      // it's a touch off-white, dulled by the turf under it)
      float pg = bbNoise(P * 0.85 + 3.0) * (1.0 - smoothstep(1.0, 3.5, fw));
      wear *= 0.92 + 0.14 * pg;
      paintK = 1.0 - (1.0 - pg) * 0.22 * (1.0 - smoothstep(1.0, 3.5, fw)) * (1.0 - synth);
    }
    #ifdef BB_LEAN
    col = mix(col, lineC * wear * vec3(0.97, 0.98, 0.95), L * mix(0.94, 0.6, uLineGlow) * paintK);
    #else
    // (full mode: real line paint: a touch green from the blades it's sprayed on, the mown stripes
    // showing through it, the light stripe's sheen and the dark one's shade, and a bit of the grass
    // texture; never brighter than chalk)
    vec3 paintC = lineC * wear * vec3(0.86, 0.9, 0.82) * mix(1.0, stripeK, 0.7) * mix(vec3(1.0), 0.6 + 0.4 * bbTf, 1.0 - synth);
    col = mix(col, paintC, L * mix(0.92, 0.6, uLineGlow) * paintK);
    #endif
    col = mix(col, team * 1.2, bnd);
    // the wind: gusts rolling across the pitch, turning the blades' paler backs up as they pass
    // (out past where the blades grow too, so the whole field moves, not just the bit round the car)
    #ifndef BB_LEAN
    float gustS = smoothstep(0.35, 0.85, bbNoise(P * 0.0016 + vec2(uClock * 0.35, uClock * 0.12)));
    float wave = 0.5 + 0.5 * sin(dot(P, vec2(0.85, 0.5)) * 0.0021 - uClock * 2.1 + bbNoise(P * 0.0009) * 5.0);
    col *= 1.0 + (gustS * 0.075 + wave * gustS * 0.05) * (1.0 - synth) * smoothstep(-0.2, 0.6, dot(vd.xy, vec2(0.85, 0.5)) + 0.4);
    #endif
    // what's been driven over it: blades laid flat (a sheen looking along the way they lie, shade
    // against it). The tyres' own marks are strips laid over this: see tracks.ts
    float wearSk = 0.0, wearFl = 0.0;
    if (uWearOn > 0.5) {
      vec4 wr = texture2D(uWear, P / vec2(${WEAR_SPAN[0].toFixed(1)}, ${WEAR_SPAN[1].toFixed(1)}) + 0.5);
      float inPitch = step(abs(P.y), ${ARENA.Y.toFixed(1)}) * step(oct, 0.0);
      float sk = clamp(wr.r, 0.0, 1.0) * inPitch;
      float fl = clamp(wr.g, 0.0, 1.0) * inPitch;
      wearSk = sk;
      wearFl = fl;
      vec2 ld = wr.ba / max(wr.g, 1e-3);
      float al = dot(normalize(vd.xy + 1e-4), ld);
      // (laid blades: pale and silvery looking along the way they lie, dark and green looking
      // against it, like the mower's stripes)
      col *= 1.0 + fl * (0.02 + 0.3 * al) * (1.0 - synth);
      col = mix(col, col * vec3(1.04, 1.03, 0.94), fl * max(al, 0.0) * 0.4 * (1.0 - synth));
    }
    // the pitch under snow. Deeper toward the walls and in long drifts the wind has laid
    // across it, bluer in the hollows; the lines brushed clear for the game (the turf and the paint
    // showing, the snow banked along each lane); packed into grey ruts wherever a tyre or the ball has
    // run, pushed aside down to the turf by a slide; and close in, ice crystals glinting
    float snowK = 0.0;
    float bbSpark = 0.0;
    if (uFrost > 0.5) {
      // the layout: what doesn't change through a match (baked), or worked out here (and for the bake)
      float cover0, dn, wFrostS, ridge, berm, rip, hN;
      if (uSnowOn > 0.5) {
        cover0 = bbSnow.r;
        dn = bbSnow.g;
        wFrostS = bbSnow.b;
        ridge = bbSnow2.r;
        berm = bbSnow2.g;
        rip = bbSnow2.b * 2.0 - 1.0;
        hN = bbSnow2.a * 0.062;
      } else {
        float inField = 1.0 - step(${ARENA.Y.toFixed(1)}, abs(P.y));
        #ifdef BB_LEAN
        // (Chromebook mode: the banks and patches, no ripples, tread or glitter)
        dn = bbNoise(P * 0.0012) * 0.6 + bbNoise(P * 0.005) * 0.4;
        ridge = 0.5;
        #else
        dn = bbNoise(P * 0.0012) * 0.55 + bbNoise(P * 0.005) * 0.3 + bbNoise(P * 0.02) * 0.15;
        ridge = bbNoise(vec2(dot(P, vec2(0.85, 0.5)) * 0.0035, dot(P, vec2(-0.5, 0.85)) * 0.0009));
        #endif
        ${winterGLSL('bbNoise')}
        float dc = dl + lw;
        float laneD = min(dc, edge);
        float lane = 1.0 - smoothstep(38.0, 64.0 + dn * 24.0, laneD);
        berm = smoothstep(55.0, 80.0, laneD) * (1.0 - smoothstep(80.0, 170.0, laneD));
        cover0 = max(wBank, wPatch) * (1.0 - lane) * inField;
        wFrostS = wFrost * inField * (1.0 - L) * (1.0 - synth);
        // wind ripples across the surface, at right angles to the wind
        #ifdef BB_LEAN
        rip = 0.0;
        #else
        rip = sin(dot(P, vec2(0.85, 0.5)) * 0.06 + bbNoise(P * 0.004) * 9.0 + bbNoise(P * 0.02) * 2.0);
        #endif
        // (the dunes' height for the light)
        #ifdef BB_LEAN
        hN = 0.0;
        #else
        hN = bbNoise(P * 0.012) * 0.05 + bbNoise(P * 0.05) * 0.012;
        #endif
        // (the bake: the layout out to the snow maps, none of the rest)
        if (uSnowBake > 0.5) {
          gl_FragColor = uSnowBake < 1.5 ? vec4(cover0, dn, wFrostS, bbRimFrost) : vec4(ridge, berm, rip * 0.5 + 0.5, hN / 0.062);
          return;
        }
      }
      // what the match does to it: packed into ruts, pushed aside by a slide, the rime rubbed off
      float rut = smoothstep(0.04, 0.45, wearFl);
      float bare = smoothstep(0.35, 0.85, wearSk);
      float cover = cover0 * (1.0 - bare * 0.9);
      snowK = smoothstep(0.12, 0.5, cover);
      // frost on the grass: a pale rime, rubbed off where the tyres and the ball have been
      float frost = wFrostS * (1.0 - smoothstep(0.05, 0.4, wearFl) * 0.85);
      col = mix(col, mix(col * 1.1, vec3(0.42, 0.5, 0.52) * mix(0.75, 1.0, uDay), 0.5), frost * 0.55 * (1.0 - snowK));
      #ifdef BB_LEAN
      float tread = 1.0;
      #else
      // (the tread pressed into a rut: only worked out where there is one)
      float tread = rut > 0.0 ? 0.8 + 0.3 * bbNoise(P * 0.3) : 1.0;
      #endif
      vec3 snowC = vec3(0.6, 0.63, 0.68) * (0.78 + 0.34 * dn) * mix(0.8, 1.0, uDay);
      snowC = mix(snowC * vec3(0.7, 0.8, 1.0), snowC, smoothstep(0.2, 0.75, dn + ridge * 0.35));
      snowC *= 1.0 + rip * 0.025 * (1.0 - smoothstep(4.0, 12.0, fw));
      snowC *= 1.0 + berm * 0.07;
      // (a rut: packed, wetter, grey-blue, with the tread pressed into it)
      snowC = mix(snowC, vec3(0.3, 0.34, 0.4) * tread * mix(0.8, 1.0, uDay), rut * 0.75);
      // (round the edge of the snow: wet, darker turf, a little slush)
      vec3 wet = col * vec3(0.7, 0.78, 0.82) + vec3(0.03, 0.035, 0.04);
      col = mix(col, wet, smoothstep(0.0, 0.12, cover) * (1.0 - snowK) * (1.0 - L));
      col = mix(col, snowC, snowK);
      #ifndef BB_LEAN
      // soft dunes and drift edges for the light
      bbH = mix(bbH, (hN + rip * 0.004 * (1.0 - smoothstep(3.0, 9.0, fw)) + berm * 0.03 - rut * 0.012), snowK);
      // glitter: crystals catching the light as the eye moves (only where a cell is bigger than a pixel)
      vec2 gc = floor(P * 0.4);
      float glint = step(0.993, bbHash(gc + floor(vd.xy * 40.0) * 0.173));
      bbSpark = glint * max(snowK, frost * 0.35) * (1.0 - rut) * (1.0 - smoothstep(0.8, 2.0, fw)) * mix(1.6, 2.6, uDay);
      #endif
    }
    // inside the goals: a floor of pale panels between dark joints, a line of the team's across its front
    float gIn = step(${ARENA.Y.toFixed(1)}, abs(P.y)) * step(abs(P.x), ${ARENA.GOAL_W.toFixed(1)});
    float hex = 1.0;
    if (gIn > 0.0) {
      col = mix(col, bbGoalFloor(P, aa), gIn);
    }
    // under the blades (round the camera, where they grow): the darker thatch down among the roots
    float thatch = (1.0 - smoothstep(330.0, 600.0, distance(P, camSim.xy))) * (1.0 - synth) * smoothstep(20.0, 140.0, -(oct + ${R.toFixed(1)})) * step(abs(P.y), ${ARENA.Y.toFixed(1)});
    col = mix(col, col * vec3(0.62, 0.6, 0.48), thatch * 0.55 * (1.0 - snowK));
    // the trees' long shadows from a low sun: out of the direct light, lit by the blue of the sky
    col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vec3(P, 0.0)) * (1.0 - gIn));
    // rain: the turf soaked darker and shining, water lying in the low spots (mirror-smooth, the
    // floodlights in them), and close in, every drop landing: rings spreading in the puddles, a dimple
    // and a fleck of spray on the grass
    float bbWetR = 1.0;
    float bbWetGrey = 0.0;
    #define BB_WET
    if (uWet > 0.0) {
      float wk = uWet * (1.0 - snowK) * (1.0 - L * 0.4);
      // (small and few: in the low spots, thinning out toward their edges)
      float pn = bbNoise(P * 0.0021) * 0.55 + bbNoise(P * 0.009 + 3.0) * 0.3 + bbNoise(P * 0.03 + 7.0) * 0.15;
      float pud = smoothstep(0.69 - uWet * 0.03, 0.74 - uWet * 0.03, pn) * wk * (1.0 - gIn) * (1.0 - L);
      // (blades poking up through it: the water broken up, never one flat sheet)
      pud *= 0.55 + 0.45 * smoothstep(0.3, 0.6, bbNoise(P * 0.11 + 9.0));
      bbWetGrey = pud * 0.85;
      col *= mix(1.0, 0.66, wk);
      col = mix(col, col * 0.62 + vec3(0.004, 0.006, 0.008), pud * 0.8);
      bbWetR = mix(mix(0.85, 0.4, wk), 0.12, pud);
      #ifndef BB_LEAN
      // (only near enough for a drop to be bigger than a pixel)
      float near = 1.0 - smoothstep(2.0, 6.0, fw);
      if (near > 0.0) {
        vec2 cell = floor(P / 46.0);
        vec2 f = P - (cell + 0.5) * 46.0;
        float hR = bbHash(cell);
        float ph = fract(uClock * (0.9 + 0.8 * hR) * (0.7 + uWet * 0.6) + hR * 7.0);
        vec2 off = (vec2(bbHash(cell + 17.0 + floor(uClock * 0.9 + hR * 7.0)), bbHash(cell + 41.0 + floor(uClock * 0.9 + hR * 7.0))) - 0.5) * 22.0;
        float dist = length(f - off);
        float ring = exp(-pow((dist - ph * 21.0) / 2.2, 2.0)) * (1.0 - ph);
        bbH += ring * 0.0024 * near * (0.25 + 0.75 * pud) * uWet;
        col *= 1.0 + ring * near * 0.25 * (1.0 - pud) * uWet;
      }
      #endif
    }
    if (uPattern > 5.5) {
      // light from the surface, wandering over the floor
      col *= 0.94 + 0.34 * bbCaustic(P * 0.01, uClock);
    }
    if (uCityK > 0.5 && gIn < 0.5) {
      // arrows of light let into the deck down each wing, running at the goal they point to
      float ax = abs(abs(P.x) - 3050.0);
      float ay = abs(P.y) + ax * 0.75;
      float inA = (1.0 - smoothstep(210.0 - fw, 210.0 + fw, ax)) * smoothstep(700.0, 720.0, abs(P.y)) * (1.0 - smoothstep(4080.0, 4100.0, abs(P.y)));
      float cell = floor(ay / 480.0);
      float arrow = inA * (1.0 - smoothstep(22.0 - fw, 22.0 + fw * 1.5, abs(fract(ay / 480.0) - 0.5) * 480.0));
      float beat = pow(0.5 + 0.5 * cos((cell * 0.72 - uClock * 3.4)), 8.0);
      cityEm += team * arrow * (0.12 + 2.3 * beat) * (1.0 - snowK);
      // the wet: the towers and the lights upside down in it, sharp in the puddles, smeared on the grit
      #ifdef BB_LEAN
      float pn = bbNoise(P * 0.0017 + 4.0) * 0.68 + bbNoise(P * 0.009) * 0.32;
      #else
      float pn = bbNoise(P * 0.0017 + 4.0) * 0.72 + bbNoise(P * 0.007) * 0.28;
      #endif
      float pud = smoothstep(0.55 - uWet * 0.12, 0.66 - uWet * 0.12, pn) * (1.0 - L) * (1.0 - snowK);
      vec3 w3 = vec3(P.x, 0.0, -P.y) * 0.01;
      vec3 vw = vec3(vd.x, vd.z, -vd.y);
      // (nearly flat when it's only damp, or thin lights came back as scribbles)
      float rp = 0.004 + 0.034 * uWet;
      vec3 nn = normalize(vec3((bbNoise(P * 0.03 + uClock * uWet) - 0.5) * rp, 1.0, (bbNoise(P * 0.03 + 7.0 - uClock * uWet) - 0.5) * rp));
      vec3 rr = reflect(vw, nn);
      float fr = 0.04 + 0.62 * pow(1.0 - clamp(-vw.y, 0.0, 1.0), 4.5);
      float mk = fr * mix(0.2, 1.0, pud) * (1.0 - snowK * 0.92);
      if (uCityOn > 0.5) {
        vec3 bx = vec3(66.0, 80.0, 72.0);
        vec3 mir = vec3(0.0);
        // (three looks up the view, spread upright: grit draws every light out into a tall streak)
        for (int k = 0; k < 3; k++) {
          float fk = float(k) - 1.0;
          vec3 rk = normalize(vec3(rr.x, max(rr.y * (1.0 + fk * mix(0.75, 0.06, pud)) + abs(fk) * 0.015 * (1.0 - pud), 0.004), rr.z));
          vec3 tt = (bx * sign(rk) - w3) / (sign(rk) * max(abs(rk), 1e-3));
          mir += textureLod(uCity, w3 + rk * min(tt.x, min(tt.y, tt.z)) - vec3(0.0, 2.5, 0.0), mix(1.8, 0.0, pud)).rgb;
        }
        // (dark things stay dark in it, lights stay lights)
        mir /= 3.0;
        cityEm += mir * mk * mix(0.35, 1.0, smoothstep(0.02, 0.35, max(mir.r, max(mir.g, mir.b))));
      } else {
        float an = atan(rr.z, rr.x);
        // (streaks of light standing in the wet, thin and few, under where the signs are)
        float sk = pow(bbNoise(vec2(an * 34.0, 3.0)), 5.0) + 0.5 * pow(bbNoise(vec2(an * 71.0, 9.0)), 6.0);
        cityEm += (mix(vec3(1.0, 0.1, 0.52), vec3(0.08, 0.62, 1.0), step(0.5, bbNoise(vec2(an * 34.0, 20.0)))) * sk * 0.8 + vec3(0.03, 0.02, 0.07)) * mk;
      }
      col *= mix(1.0, 0.45, pud);
    }
    diffuseColor.rgb *= col;
    float glowK = mix(1.0, 0.45, uDay);
    #ifdef BB_LEAN
    #define BB_LINE_EMIT 1.0
    #else
    // (full mode: paint doesn't glow; at night the floodlights do the work)
    #define BB_LINE_EMIT 0.35
    #endif
    vec3 bbEmit = vec3(bbSpark) + lineC * L * (mix(0.09, 0.03, uDay) * BB_LINE_EMIT + uLineGlow * mix(1.6, 0.9, uDay)) + lineC * halo * (0.02 * BB_LINE_EMIT + uLineGlow * 0.3) * mix(1.0, 0.45, uDay) + team * glowK * (bnd * 1.6 + gl * 2.4 + gIn * (1.0 - smoothstep(0.0, 0.05, hex)) * 0.5)
      + cityEm;
    `,
    uSnow,
    'uniform float uSnowOn;\nuniform float uSnowBake;\nuniform sampler2D uSnowMap;\nuniform sampler2D uSnowMap2;\nuniform float uTurfBake;\n' + GOAL_FLOOR_GLSL,
  );
  mat.roughness = 0.85;
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  {
    // the snowy pitch's layout baked to textures the first time it's drawn (and again if the look
    // changes): the same shader, run once top-down with uSnowBake set (Chromebook mode: one map at
    // 8 cm a texel; full mode: two at ~5 cm, the ruts, tread, bumps and glitter still live)
    const lean = chromebook();
    const W = lean ? 1024 : 1536;
    const mk = () => new THREE.WebGLRenderTarget(W, Math.round((W * (ARENA.Y + ARENA.GOAL_D)) / ARENA.X), { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const rts = lean ? [mk()] : [mk(), mk()];
    const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blank.needsUpdate = true;
    const maps = () => {
      uSnow.uSnowMap.value = rts[0].texture;
      uSnow.uSnowMap2.value = (rts[1] ?? rts[0]).texture;
    };
    maps();
    let bakedFor = '';
    const bakeScene = new THREE.Scene();
    bakeScene.add(new THREE.Mesh(g, mat));
    const cam = new THREE.OrthographicCamera(-ARENA.X, ARENA.X, ARENA.Y + ARENA.GOAL_D, -(ARENA.Y + ARENA.GOAL_D), -10, 10);
    // Chromebook mode: the pitch itself is a plain shader that reads what this one draws once: the
    // colours, and the lines and puddles as distances (mipmapped, so nothing shimmers far off)
    const turfRT = lean
      ? [0, 1].map(() => new THREE.WebGLRenderTarget(1024, Math.round((1024 * (ARENA.Y + ARENA.GOAL_D)) / ARENA.X), { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }))
      : null;
    let turfFor = '';
    const draw = lean ? leanPitch() : m;
    draw.onBeforeRender = (r, scene) => {
      if (turfRT) {
        leanLight(scene as THREE.Scene);
        const tk = `${TH.uPattern.value}:${TH.uPitchA.value.getHexString()}:${TH.uPitchB.value.getHexString()}`;
        if (tk !== turfFor) {
          turfFor = tk;
          const was = r.getRenderTarget();
          const cc = r.getClearColor(new THREE.Color());
          const ca = r.getClearAlpha();
          r.setClearColor(0x000000, 0);
          turfRT.forEach((rt, k) => {
            uSnow.uTurfBake.value = k + 1;
            r.setRenderTarget(rt);
            r.clear(true, false, false);
            r.render(bakeScene, cam);
          });
          r.setRenderTarget(was);
          r.setClearColor(cc, ca);
          uSnow.uTurfBake.value = 0;
          LP.uTurfMap.value = turfRT[0].texture;
          LP.uFieldMap.value = turfRT[1].texture;
        }
      }
      const key = TH.uFrost.value > 0.5 ? `${TH.uFrost.value}:${TH.uPattern.value}` : '';
      if (key === bakedFor) return;
      bakedFor = key;
      uSnow.uSnowOn.value = 0;
      if (!key) return;
      const was = r.getRenderTarget();
      const cc = r.getClearColor(new THREE.Color());
      const ca = r.getClearAlpha();
      // (the shader can't read a map while drawing into it: WebGL drops the draw)
      uSnow.uSnowMap.value = uSnow.uSnowMap2.value = blank;
      r.setClearColor(0x000000, 0);
      rts.forEach((rt, k) => {
        uSnow.uSnowBake.value = k + 1;
        r.setRenderTarget(rt);
        r.clear(true, false, false);
        r.render(bakeScene, cam);
      });
      r.setRenderTarget(was);
      r.setClearColor(cc, ca);
      uSnow.uSnowBake.value = 0;
      maps();
      uSnow.uSnowOn.value = 1;
    };
    return draw;
  }
}

/** Chromebook mode's pitch: what it reads besides the arena's own */
const LP = {
  uTurfMap: { value: null as THREE.Texture | null },
  uFieldMap: { value: null as THREE.Texture | null },
  /** the light on flat ground: the sky's and the sun's or the floodlights' (one colour: it's all level) */
  uFlat: { value: new THREE.Color(1, 1, 1) },
  /** the sky's half of it, and from the ground, for the ramps */
  uHemiS: { value: new THREE.Color() },
  uHemiG: { value: new THREE.Color() },
  uKeyC: { value: new THREE.Color() },
  uKeyD: { value: new THREE.Vector3(0, 0, 1) },
  uGr: GRADE_U,
};
/** what the tyre tracks read (tracks.ts): the turf, the noise, the snow's layout, the light on flat ground */
export const TRACK_U = { uTurf: TH.uTurf, uNoise: TH.uNoise, uSnowMap: { get value() { return uSnow.uSnowMap.value; } } as THREE.IUniform, uFlat: LP.uFlat, uDay, uGr: GRADE_U };
const tmpC = new THREE.Color();
const tmpD = new THREE.Vector3();
/** the scene's lights boiled down for the plain shaders of Chromebook mode */
export function leanLight(scene: THREE.Scene): void {
  LP.uHemiS.value.setRGB(0, 0, 0);
  LP.uHemiG.value.setRGB(0, 0, 0);
  LP.uKeyC.value.setRGB(0, 0, 0);
  LP.uFlat.value.setRGB(0, 0, 0);
  let best = 0;
  for (const o of scene.children) {
    const l = o as THREE.Light;
    if (!l.isLight || !l.visible) continue;
    const k = l.intensity / Math.PI;
    if ((l as THREE.HemisphereLight).isHemisphereLight) {
      LP.uHemiS.value.add(tmpC.copy(l.color).multiplyScalar(k));
      LP.uHemiG.value.add(tmpC.copy((l as THREE.HemisphereLight).groundColor).multiplyScalar(k));
    } else if (((l as THREE.DirectionalLight).isDirectionalLight || (l as unknown as { isSunLight?: boolean }).isSunLight) && l.intensity > 0) {
      // (the sun of sun.ts shines from where it is to the middle; a plain light at its target)
      const d = l as THREE.DirectionalLight, to = d.target?.position ?? tmpD.set(0, 0, 0);
      tmpD.set(d.position.x - to.x, -(d.position.z - to.z), d.position.y - to.y).normalize();
      // (a low sun scrapes along the ground and leaves it near black: it's given a little more than it's due)
      LP.uFlat.value.add(tmpC.copy(l.color).multiplyScalar(k * Math.max(0.3, tmpD.z)));
      // (the ramps' key light: the strongest there is)
      if (k <= best) continue;
      best = k;
      LP.uKeyD.value.copy(tmpD);
      LP.uKeyC.value.copy(l.color).multiplyScalar(k);
    }
  }
  LP.uFlat.value.add(LP.uHemiS.value);
}

const TEAMS = `vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}), vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)})`;
/** a plain shader for the big surfaces of Chromebook mode, in sim coordinates */
function leanMat(vert: string, frag: string, decl: string, extra: THREE.ShaderMaterialParameters = {}, uniforms: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    fog: true,
    defines: { BB_GRADE: '' },
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uDay, ...TH, ...LP, ...uniforms },
    vertexShader: `varying vec3 vSim; varying vec2 vBB; varying vec3 vL;
      uniform vec3 uHemiS, uHemiG, uKeyC, uKeyD;
      ${decl}
      #include <fog_pars_vertex>
      void main(){ vSim = position; vBB = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        ${vert}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `${GLSL_COMMON}
      varying vec3 vSim; varying vec2 vBB; varying vec3 vL;
      uniform vec3 uFlat;
      ${decl}
      #include <fog_pars_fragment>
      ${frag}`,
    ...extra,
  });
}
const LEAN_TAIL = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>`;

/** Chromebook mode's pitch: cut to the octagon and the goals' floors (nothing thrown away per pixel, so
 * the GPU's early depth test holds), its light one colour, its picture read from the bake */
function leanPitch(): THREE.Mesh {
  const X = ARENA.X, Y = ARENA.Y, C = ARENA.CORNER, G = ARENA.GOAL_W, D = Y + ARENA.GOAL_D;
  const s = new THREE.Shape([[G, -Y], [C - Y, -Y], [X, X - C], [X, C - X], [C - Y, Y], [G, Y], [G, D], [-G, D], [-G, Y], [Y - C, Y], [-X, C - X], [-X, X - C], [Y - C, -Y], [-G, -Y], [-G, -D], [G, -D]].map(([x, y]) => new THREE.Vector2(x, y)));
  const mat = leanMat(
    '',
    /* glsl */ `
    uniform sampler2D uTurfMap, uFieldMap, uSnowMap;
    ${GLSL_CITY}
    void main(){
      vec2 P = vSim.xy;
      vec2 uv = P * vec2(${(0.5 / ARENA.X).toExponential(6)}, ${(0.5 / D).toExponential(6)}) + 0.5;
      vec4 A = texture2D(uTurfMap, uv);
      vec4 B = texture2D(uFieldMap, uv);
      vec3 camSim = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y) * 100.0;
      vec3 vd = normalize(vSim - camSim);
      vec3 team = P.y < 0.0 ? ${TEAMS.replace('), vec3', ') : vec3')};
      vec3 col = A.rgb * A.rgb * mix(0.85, 1.0, uDay);
      float turf = step(uPattern, 4.5), far = step(5.5, uPattern);
      // the mower's stripes turn with the way you look along them
      float al = uPattern < 1.5 ? vd.x * 0.6 + vd.y * 0.6 : vd.y;
      col *= 1.0 + (0.07 + 0.11 * abs(al)) * (A.a * 2.0 - 1.0) * turf;
      // the grain close in, finer than the bake
      // (grass: the blades themselves, one look-up, as sharp as the screen can show; the deck: its grit)
      vec4 gr = turf + far > 0.5 ? texture2D(uTurf, P / (turf > 0.5 ? 320.0 : 512.0), -1.0) : texture2D(uNoise, P * 0.012);
      float inG = step(${Y.toFixed(1)}, abs(P.y));
      vec3 tf = far > 0.5 ? 0.45 + gr.rgb * 1.76 : turf > 0.5 ? 0.12 + gr.rgb * 2.816 : vec3(0.8 + 0.4 * mix(gr.r, gr.g * gr.b * 2.0, 0.5));
      col *= mix(tf, vec3(1.0), inG);
      // the lines, sharp from their distances
      float aa = min(fwidth(P.x) * 1.2 + 0.8, 58.0);
      float dl = (B.r - 0.5) * 128.0;
      float L = 1.0 - smoothstep(-aa, aa, dl);
      float halo = max(0.0, 1.0 - max(dl, 0.0) / 60.0);
      halo *= halo * (1.0 - L);
      float bnd = 1.0 - smoothstep(22.0 - aa, 22.0 + aa, B.b * 128.0);
      float gl = (1.0 - smoothstep(30.0 - aa, 30.0 + aa, abs(abs(P.y) - ${Y.toFixed(1)}))) * step(abs(P.x), ${G.toFixed(1)});
      vec3 lineC = mix(uLine, mix(uLine, team * vec3(1.15, 1.55, 1.15), smoothstep(0.0, 420.0, abs(P.y))), uCityK);
      col = mix(col, lineC * vec3(0.93, 0.94, 0.91) * (turf + far > 0.5 ? 0.62 + 0.36 * tf : vec3(0.95)), L * mix(0.92, 0.6, uLineGlow));
      col = mix(col, team * 1.2, bnd);
      float snowK = 0.0;
      if (uFrost > 0.5) {
        // (the layout under snow is baked too: see pitch())
        vec4 sn = texture2D(uSnowMap, uv);
        col = mix(col, vec3(0.62, 0.68, 0.74) * mix(0.6, 1.0, uDay), sn.a * 0.6 * (1.0 - L));
        float cover = sn.r;
        snowK = smoothstep(0.12, 0.5, cover);
        float frost = sn.b;
        col = mix(col, mix(col * 1.1, vec3(0.42, 0.5, 0.52) * mix(0.75, 1.0, uDay), 0.5), frost * 0.55 * (1.0 - snowK));
        vec3 snowC = vec3(0.6, 0.63, 0.68) * (0.78 + 0.34 * sn.g) * (0.94 + 0.12 * gr.r) * mix(0.8, 1.0, uDay);
        snowC = mix(snowC * vec3(0.7, 0.8, 1.0), snowC, smoothstep(0.2, 0.75, sn.g + 0.175));
        col = mix(col, col * vec3(0.7, 0.78, 0.82) + vec3(0.03, 0.035, 0.04), smoothstep(0.0, 0.12, cover) * (1.0 - snowK) * (1.0 - L));
        col = mix(col, snowC, snowK);
      }
      if (uSunSh.w > 0.0) col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vec3(P, 0.0)) * (1.0 - inG));
      // the wet: water in the low places
      float wk = uWet * (1.0 - snowK) * (1.0 - L * 0.4) * (1.0 - inG);
      col *= mix(1.0, 0.68, wk * turf);
      vec3 em = vec3(0.0);
      if (uPattern > 5.5) {
        // light from the surface, wandering over the floor
        col *= 0.94 + 0.34 * bbCaustic(P * 0.01, uClock);
      } else if (uCityK > 0.5) {
        // arrows of light let into the deck down each wing, running at the goal they point to
        float ax = abs(abs(P.x) - 3050.0);
        float ay = (abs(P.y) + ax * 0.75) / 480.0;
        float inA = step(ax, 210.0) * step(710.0, abs(P.y)) * step(abs(P.y), 4090.0);
        float beat = 0.5 + 0.5 * cos(floor(ay) * 0.72 - uClock * 3.4);
        beat *= beat;
        beat *= beat;
        em = team * inA * (1.0 - smoothstep(22.0 - aa, 22.0 + aa, abs(fract(ay) - 0.5) * 480.0)) * (0.12 + 2.3 * beat * beat);
        // and the city upside down in it: sharp in the puddles, smeared over the grit
        float pud = smoothstep(0.55 - uWet * 0.12, 0.66 - uWet * 0.12, B.g) * (1.0 - L) * (1.0 - inG);
        vec2 rip = (uWet > 0.0 ? texture2D(uNoise, P * 0.0011 + uClock * 0.02).gb - 0.5 : gr.gb - 0.5) * (0.014 + 0.05 * uWet);
        vec3 rr = reflect(vec3(vd.x, vd.z, -vd.y), normalize(vec3(rip.x, 1.0, rip.y)));
        rr.y = max(rr.y, 0.004);
        float q = 1.0 + min(vd.z, 0.0);
        q *= q;
        float mk = (0.05 + 0.66 * q * q) * mix(0.28, 1.0, pud) * (1.0 - snowK * 0.92) * (1.0 - inG);
        // (the goals' lit walls are the brightest thing in it: the box is set to where they stand)
        em += cityIn(vec3(50.0, 60.0, 54.0), vec3(P.x, 0.0, -P.y) * 0.01, rr, mix(2.4, 0.3, pud)) * mk * uCityOn;
        col *= mix(1.0, 0.45, pud);
        em *= 1.0 - snowK;
      } else if (wk > 0.0) {
        // (on grass, the sky in the puddles)
        // (the blades stand up through it)
        float pud = smoothstep(0.6, 0.7, B.g) * wk * (1.0 - L) * (1.0 - 0.75 * smoothstep(0.7, 1.5, tf.g));
        float q = 1.0 + min(vd.z, 0.0);
        em = fogColor * (0.05 + 0.5 * q * q * q) * (pud * 0.8 + 0.12 * wk);
        col *= 1.0 - 0.5 * pud;
      }
      float glowK = mix(1.0, 0.45, uDay);
      em += lineC * (L * (mix(0.09, 0.03, uDay) + uLineGlow * mix(1.6, 0.9, uDay)) + halo * (0.02 + uLineGlow * 0.3) * glowK) + team * glowK * (bnd * 1.6 + gl * 2.4 + B.a * 0.5);
      gl_FragColor = vec4(col * uFlat + em, 1.0);
      ${LEAN_TAIL}
    }`,
    '',
    {},
    { uSnowMap: uSnow.uSnowMap },
  );
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
  // (it hides the most, so it goes first)
  m.renderOrder = -2;
  return m;
}

/** a shell's triangles in two lots: the few round the goals' mouths, where the opening is cut per pixel, and the rest */
function splitMouth(g: THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const P = g.attributes.position, ix = g.index!.array;
  const lot: number[][] = [[], []];
  for (let i = 0; i < ix.length; i += 3) {
    let near = 1e9, y = 1e9, z = 1e9;
    let l = 1e9, r = -1e9;
    for (let k = 0; k < 3; k++) {
      const v = ix[i + k];
      l = Math.min(l, P.getX(v));
      r = Math.max(r, P.getX(v));
      y = Math.min(y, ARENA.Y - Math.abs(P.getY(v)));
      z = Math.min(z, P.getZ(v));
    }
    near = l > 0 ? l : r < 0 ? -r : 0;
    lot[y < R + 25 && near < ARENA.GOAL_W + SHAPE.BEVEL && z < ARENA.GOAL_H + SHAPE.BEVEL ? 0 : 1].push(ix[i], ix[i + 1], ix[i + 2]);
  }
  return lot.map((l) => {
    const o = g.clone();
    o.setIndex(l);
    return o;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
}

/** the honeycomb of the glass as a small tile with mipmaps (lines a constant share of a cell, 1 x √3 cells) */
function combTile(): THREE.DataTexture {
  const w = 256, h = 512;
  const d = new Uint8Array(w * h);
  const s3 = Math.sqrt(3);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / w, y = ((j + 0.5) / h) * s3;
      let best = 9, bx = 0, by = 0;
      for (const [cx, cy] of [[0, 0], [1, 0], [0, s3], [1, s3], [0.5, s3 / 2]]) {
        const q = (x - cx) ** 2 + (y - cy) ** 2;
        if (q < best) [best, bx, by] = [q, Math.abs(x - cx), Math.abs(y - cy)];
      }
      const e = 0.5 - Math.max(bx * 0.5 + (by * s3) / 2, bx);
      d[j * w + i] = Math.round(255 * Math.min(1, Math.max(0, 1.6 - e / 0.0105)));
    }
  const t = new THREE.DataTexture(d, w, h, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Chromebook mode's walls: the padding and the glass, drawn from the pitch's side only */
function leanShell(uT: { value: number }): THREE.Group {
  const grp = new THREE.Group();
  const both = (g: THREE.BufferGeometry, mk: (cut: string) => THREE.ShaderMaterial, order: number) => {
    const parts = splitMouth(g);
    parts.forEach((q, i) => {
      const m = new THREE.Mesh(q, mk(i ? '' : GOAL_CUT));
      m.renderOrder = order;
      grp.add(m);
    });
  };
  both(
    shellGeometry(0, 345),
    (cut) =>
      leanMat(
        'vL = mix(uHemiG, uHemiS, 0.5 + 0.5 * normal.z) + uKeyC * max(dot(normal, uKeyD), 0.0);',
        /* glsl */ `${RAMP_GLSL}
        void main(){
          ${cut}
          float z = vSim.z;
          float tw = smoothstep(-2500.0, 2500.0, vSim.y);
          vec3 team = mix(${TEAMS}, tw);
          float n = bbNoise(vec2(vBB.x, z) * 0.02);
          vec3 col; float dashK;
          bbRamp(vec2(vBB.x, z), n, col, dashK);
          col = mix(col, team * 0.55 * mix(0.5, 1.0, uDay), bbPaint * 0.95) * mix(0.9, 0.95, uDay);
          float drift = uFrost * (1.0 - smoothstep(110.0 + n * 90.0, 230.0 + n * 140.0, z));
          vec3 snowW = vec3(0.6, 0.63, 0.68) * (0.9 + 0.12 * n) * mix(0.8, 1.0, uDay);
          col = mix(col, mix(snowW * vec3(0.78, 0.85, 1.0), snowW, smoothstep(0.2, 0.8, n)), smoothstep(0.0, 0.25, drift) * 0.97);
          if (uSunSh.w > 0.0) col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vSim));
          vec3 em = team * vec3(1.0, 0.72, 1.0) * (smoothstep(14.0, 0.0, abs(z - 330.0)) * 0.9 + dashK * 1.4);
          if (uCityK > 0.5 || (uPattern > 1.5 && uPattern < 4.5)) {
            // (the city, the castle, the temple, the island: a pulse going round the lights)
            float b = 0.5 + 0.5 * sin(vBB.x * 0.0022 - uClock * 2.4);
            b *= b;
            b *= b;
            em += team * vec3(1.0, 0.72, 1.0) * dashK * 1.5 * b * b;
          }
          gl_FragColor = vec4(col * vL + em, 1.0);
          ${LEAN_TAIL}
        }`,
        '',
        { side: THREE.BackSide },
      ),
    -1,
  );
  const comb = { value: combTile() };
  // (the ceiling is in the same mesh: `up` says which)
  const glass = (cut: string) =>
    leanMat(
      // (its sheen toward grazing angles and its slow pulse, a corner at a time: it covers half the screen)
      `float q = 1.0 - min(abs(dot(normalize(normalMatrix * normal), normalize(mvPosition.xyz))), 1.0);
       float up = step(${(ARENA.Z + 0.25).toFixed(2)}, position.z);
       vL = vec3(mix(q * q, 0.2, up), 0.5 + 0.5 * sin(uTime * 1.3 + uv.x * 0.002 - uv.y * 0.003), up);`,
      /* glsl */ `uniform sampler2D uComb; uniform vec4 uNear[9];
        void main(){
          ${cut}
          vec3 team = mix(${TEAMS}, smoothstep(-3000.0, 3000.0, vSim.y));
          vec2 W = vBB;
          float up = vL.z;
          float comb = texture2D(uComb, W / vec2(${NET.toFixed(1)}, ${(NET * Math.sqrt(3)).toFixed(3)})).r;
          // (as in full mode: gone by where the walls meet the roof, and the roof's own begins as softly)
          vec2 rf = abs(vSim.xy);
          if (comb > 0.004) comb *= up > 0.5 ? clamp(max(max(rf.x - ${(ARENA.X - R).toFixed(1)}, rf.y - ${(ARENA.Y - R).toFixed(1)}), (rf.x + rf.y - ${ARENA.CORNER.toFixed(1)}) * 0.7071 + ${R.toFixed(1)}) / -900.0, 0.0, 1.0) : 1.0 - smoothstep(${(ARENA.Z - 900).toFixed(1)}, ${(ARENA.Z - R).toFixed(1)}, vSim.z);
          float fres = vL.x;
          // (round the ball: where it will meet the wall)
          float near = 1.0 - smoothstep(0.0, 620.0, distance(vSim, uNear[0].xyz));
          near *= near;
          float pulse = vL.y;
          float night = mix(1.0, 0.45, uDay);
          float lower = 1.0 - smoothstep(900.0, 1100.0, vSim.z);
          vec3 netC = mix(team, vec3(0.92, 0.95, 1.0), 0.45);
          vec3 col = mix(uGlass, team * 0.35 + 0.03, 0.25 + lower * 0.15) * mix(0.35, 1.0, uDay) + vec3(0.55, 0.62, 0.72) * fres * mix(0.25, 0.8, uDay) * mix(1.0, 0.55, uCityK);
          col = mix(col, netC * (0.75 + 0.35 * pulse * night), comb);
          col += mix(team, vec3(0.9, 0.95, 1.0), 0.2) * near * (0.25 + comb * 0.8);
          float a = 0.07 + lower * 0.05 - 0.02 * up + fres * mix(0.5, 0.3, uCityK);
          a = max(a * mix(0.35, 0.9, uCityK), comb * (0.6 - 0.3 * up)) + near * (0.08 + comb * 0.2);
          gl_FragColor = vec4(col, min(a, 1.0));
          #include <fog_fragment>
        }`,
      'uniform float uTime;',
      { transparent: true, depthWrite: false, side: THREE.BackSide },
      { uComb: comb, uTime: uT, uNear },
    );
  const cg = new THREE.ShapeGeometry(new THREE.Shape(perimeter(0, 1e5).p.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y))));
  cg.translate(0, 0, ARENA.Z + 0.5);
  const cp = cg.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    cg.attributes.uv.setXY(i, cp.getX(i), cp.getY(i));
    cg.attributes.normal.setXYZ(i, 0, 0, -1);
  }
  both(mergeGeometries([shellGeometry(345, ARENA.Z + 1), cg])!, glass, 5);
  grp.userData.uT = uT;
  return grp;
}

/** the snowy pitch's baked layout (see pitch()) */
const uSnow = {
  uSnowOn: { value: 0 },
  uSnowBake: { value: 0 },
  uSnowMap: { value: null as THREE.Texture | null },
  uSnowMap2: { value: null as THREE.Texture | null },
  uTurfBake: { value: 0 },
};

/** real grass: blades of turf grown around the camera (instanced, placed by the shader from a grid
 * that follows the view, each blade fixed to its spot so nothing swims), close in, fading into the
 * mown surface beyond, whose picture is of the same blades. Each blade is a curved strip
 * folded along its midrib (so one half catches the sun and the other falls in shade), lets the sun
 * through when it's behind it, and takes the pitch's own colour (stripes, lines, team wash, frost)
 * with blade-to-blade variety and the odd dry tip. They lean with the mowing (each stripe the other
 * way, which is what makes a cut pitch striped), grow in clumps, bow under gusts that roll across the
 * pitch, lie flat under cars and the ball, and catch the cars' shadows. */
/** the distance (cm) from P to the nearest painted line's edge: negative on the paint */
const LINE_D_GLSL = PATH_GLSL + /* glsl */ `
float bbLineD(vec2 P) {
  float r = length(P);
  vec2 gb = vec2(abs(P.x), ${ARENA.Y.toFixed(1)} - abs(P.y));
  float box = max(gb.x - 1800.0, gb.y - 1150.0);
  float arc = abs(length(vec2(P.x, abs(P.y) - (${ARENA.Y.toFixed(1)} - 1150.0))) - 900.0);
  float dl = abs(P.y) - 22.0;
  dl = min(dl, abs(r - 1100.0) - 22.0);
  dl = min(dl, r - 60.0);
  if (gb.y >= 0.0) dl = min(dl, abs(box) - 22.0);
  if (abs(P.y) <= ${ARENA.Y.toFixed(1)} - 1150.0) dl = min(dl, arc - 22.0);
  // (the coliseum and the temple have no painted lines: their paths are what you steer by)
  return uPattern < 0.5 || (uPattern > 2.5 && uPattern < 3.5) ? 1e4 : dl;
}`;

/** the grass blades' turf colour over the whole pitch, baked once per look (rgb: the colour, its
 * square root; a: paint), so a blade reads it in one fetch instead of working out the noise, the
 * wear, the stripes and the lines at every one of its points */
function bladeBake(): { uBladeMap: { value: THREE.Texture | null }; bake: (r: THREE.WebGLRenderer) => void } {
  const uBladeMap: { value: THREE.Texture | null } = { value: null };
  let rt: THREE.WebGLRenderTarget | null = null;
  let bakedFor = '';
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...TH },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy * vec2(${ARENA.X.toFixed(1)}, ${(ARENA.Y + ARENA.GOAL_D).toFixed(1)}); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uPitchA, uPitchB, uLine;
      uniform float uPattern;
      varying vec2 vP;
      float gh(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(gh(i), gh(i + vec2(1, 0)), u.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), u.x), u.y); }
      ${LINE_D_GLSL}
      void main(){
        vec2 P = vP;
        float pw = 18.0;
        float band;
        if (uPattern < 0.5) { vec2 c = abs(fract(P / 384.0) - 0.5) * 384.0 - 96.0; band = 0.5 * (smoothstep(-pw, pw, c.x) + smoothstep(-pw, pw, c.y)); }
      else if (${WAVED}) band = smoothstep(-pw, pw, abs(fract(${WAVES('P')} / 1024.0 + 0.25) - 0.5) * 1024.0 - 256.0);
        else if (uPattern < 1.5) { vec2 c = abs(fract(P / 1024.0) - 0.5) * 1024.0 - 256.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); }
        else if (uPattern < 2.5) { vec2 d = vec2(P.x + P.y, P.x - P.y) * 0.7071; vec2 c = abs(fract(d / 1100.0) - 0.5) * 1100.0 - 275.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); }
        else band = 0.5;
        vec3 col = mix(uPitchA, uPitchB, band);
        float n = gn(P * 0.0035) * 0.4 + gn(P * 0.012) * 0.35 + gn(P * 0.045) * 0.25;
        col *= 0.84 + 0.32 * n;
        ${turfToneGLSL('gn')}
        // each stripe its own faint shade, and a cooler, bluer cast on the dark ones (as the surface)
        float sid = floor(${WAVES('P')} / 512.0) * step(0.5, uPattern) + floor(P.x / 1024.0) * step(0.5, uPattern) * step(uPattern, 1.5);
        col *= 0.96 + 0.08 * gh(vec2(sid, 3.7));
        col = mix(col, col * vec3(0.92, 1.0, 1.08), (1.0 - band) * 0.5);
        float paa = 5.0;
        ${parkPaintGLSL('gn')}
        ${junglePaintGLSL('gn', ARENA.Y)}
        ${templePaintGLSL('gn', ARENA.Y)}
        float bbStone = 0.0;
        ${villaPaintGLSL('gn')}
        ${miamiPaintGLSL('gn', ARENA.Y)}
        vec3 team = P.y < 0.0 ? vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}) : vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)});
        col = mix(col, col * (0.55 + team * 0.9), smoothstep(800.0, 5000.0, abs(P.y)) * 0.55);
        float L = 1.0 - smoothstep(-2.0, 2.0, bbLineD(P));
        col = mix(col, uLine * 0.85, L * 0.9);
        gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), max(L, bbStone));
      }`,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const bake = (r: THREE.WebGLRenderer) => {
    const key = `${TH.uPattern.value}:${TH.uPitchA.value.getHexString()}:${TH.uPitchB.value.getHexString()}:${TH.uLine.value.getHexString()}`;
    if (key === bakedFor) return;
    bakedFor = key;
    // (8 cm a texel: finer than the blades' patches, and the lines' edges within a blade or two)
    rt ??= new THREE.WebGLRenderTarget(1024, Math.round((1024 * (ARENA.Y + ARENA.GOAL_D)) / ARENA.X), { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const was = r.getRenderTarget();
    r.setRenderTarget(rt);
    r.render(scene, cam);
    r.setRenderTarget(was);
    uBladeMap.value = rt.texture;
  };
  return { uBladeMap, bake };
}

function grass(): { group: THREE.Group; setQuality: (q: number) => void; setOn: (on: boolean) => void } {
  const grp = new THREE.Group();
  // one blade: rows up the blade, each an edge, the midrib and the other edge, then the tip
  // (position: x across −0.5…0.5, y 1 on the midrib, z the way up 0…1)
  // (four rows: a blade a few centimetres tall curves just as well, for a fifth less vertex work)
  const T = [0, 0.3, 0.58, 0.82];
  const pos: number[] = [];
  for (const t of T) {
    const w = 0.5 * (1 - Math.pow(t, 1.6) * 0.82);
    pos.push(-w, 0, t, 0, 1, t, w, 0, t);
  }
  pos.push(0, 0.6, 1);
  const idx: number[] = [];
  for (let r = 0; r < T.length - 1; r++)
    for (let c = 0; c < 2; c++) {
      const a0 = r * 3 + c;
      idx.push(a0, a0 + 1, a0 + 3, a0 + 1, a0 + 4, a0 + 3);
    }
  const tip = T.length * 3;
  const last = (T.length - 1) * 3;
  idx.push(last, last + 1, tip, last + 1, last + 2, tip);
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0), 3));
  bg.setIndex(idx);
  const layers: { mesh: THREE.Mesh; uN: { value: number }; n: number[] }[] = [];
  const uOrigin = { value: new THREE.Vector2() };
  const uCam = { value: new THREE.Vector2() };
  const uCamZ = { value: 100 };
  // the order the blades are drawn in: (x) rows run along x, not y; (y) from the high end down.
  // They don't write depth (so the ambient occlusion, worked out at half size, sees the smooth
  // ground and not a blotch round every blade): drawn far rows first, so the near ones still cover
  const uOrd = { value: new THREE.Vector2() };
  const { uBladeMap, bake } = bladeBake();
  const make = (spacing: number, h: number, w: number, n: number[], far: number, blade: THREE.BufferGeometry) => {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = blade.index;
    geo.setAttribute('position', blade.attributes.position);
    geo.setAttribute('normal', blade.attributes.normal);
    geo.instanceCount = n[2] * n[2];
    const uN = { value: n[2] };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
    mat.depthWrite = false;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uDay, uNear, uOrigin, uCam, uCamZ, uOrd, uN, uBladeMap }, TH);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uDay;
          uniform vec3 uPitchA, uPitchB, uLine;
          uniform float uPattern, uFrost, uClock;
          uniform sampler2D uShade;
          uniform vec4 uSunSh;
          uniform vec4 uNear[9];
          uniform sampler2D uWear;
          uniform float uWearOn;
          uniform vec2 uOrigin, uCam;
          uniform float uCamZ;
          uniform vec2 uOrd;
          uniform sampler2D uBladeMap;
          ${LINE_D_GLSL}
          uniform float uN;
          varying vec3 vGrass;
          varying float vT;
          float gh(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
          float gn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(gh(i), gh(i + vec2(1, 0)), u.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), u.x), u.y); }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `// where this blade grows: its cell in a grid that follows the view, jittered by the cell's hash
          float fid = float(gl_InstanceID);
          float ia = mod(fid, uN), ib = floor(fid / uN);
          ib = uOrd.y > 0.5 ? uN - 1.0 - ib : ib;
          vec2 cell = floor(uOrigin / ${spacing.toFixed(1)}) + (uOrd.x > 0.5 ? vec2(ib, ia) : vec2(ia, ib)) - floor(uN * 0.5);
          vec2 P = (cell + vec2(gh(cell), gh(cell + 17.3))) * ${spacing.toFixed(1)};
          // only on the flat turf: not up the ramps, not in the goals, not on synthetic turf
          float oct = max(max(abs(P.x) - ${ARENA.X.toFixed(1)}, abs(P.y) - ${ARENA.Y.toFixed(1)}), (abs(P.x) + abs(P.y) - ${ARENA.CORNER.toFixed(1)}) * 0.7071);
          float onTurf = smoothstep(20.0, 140.0, -(oct + ${R.toFixed(1)})) * (1.0 - step(4.5, uPattern));
          // how much of a blade there is here: none off the turf or past the fade (and then none of
          // the work below either)
          float dc = distance(P, uCam);
          float k = (1.0 - smoothstep(${(far * 0.55).toFixed(1)}, ${far.toFixed(1)}, dc)) * onTurf;
          vec3 bladePos = vec3(P, -500.0);
          vec3 objectNormal = vec3(0.0, 0.0, 1.0);
          vGrass = vec3(0.0);
          vT = 0.0;
          if (k > 0.002) {
          float ang = gh(cell + 5.1) * 6.2832;
          float rnd = gh(cell + 9.7);
          // the mowing: which stripe this is, the way its blades lie
          float pw = 18.0;
          float band;
          vec2 leanD;
          if (uPattern < 0.5) { vec2 c = abs(fract(P / 384.0) - 0.5) * 384.0 - 96.0; band = 0.5 * (smoothstep(-pw, pw, c.x) + smoothstep(-pw, pw, c.y)); leanD = vec2(0.7071); }
          else if (${WAVED}) { band = smoothstep(-pw, pw, abs(fract(${WAVES('P')} / 1024.0 + 0.25) - 0.5) * 1024.0 - 256.0); leanD = vec2(0.0, 1.0); }
          else if (uPattern < 1.5) { vec2 c = abs(fract(P / 1024.0) - 0.5) * 1024.0 - 256.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); leanD = vec2(0.7071); }
          else if (uPattern < 2.5) { vec2 d = vec2(P.x + P.y, P.x - P.y) * 0.7071; vec2 c = abs(fract(d / 1100.0) - 0.5) * 1100.0 - 275.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); leanD = vec2(1.0, 0.0); }
          else { band = 0.5; leanD = normalize(P + 0.01); }
          // the turf's colour where it grows (pattern, patches, wear, each stripe's tint, the team
          // wash, the painted lines): the same all match, so baked once (bladeBake) and read back
          vec4 tb = textureLod(uBladeMap, P * vec2(${(0.5 / ARENA.X).toExponential(6)}, ${(0.5 / (ARENA.Y + ARENA.GOAL_D)).toExponential(6)}) + 0.5, 0.0);
          vec3 col = tb.rgb * tb.rgb * mix(0.85, 1.0, uDay);
          float L = tb.a;
          // (nothing grows through paving)
          if (uPattern < 0.5) k *= 1.0 - smoothstep(0.1, 0.5, L);
          // the mown stripes as the surface shows them from here (the same sheen and shade), so a
          // blade looks like the turf it grows out of
          vec3 vdB = normalize(vec3(P - uCam, -uCamZ));
          float leanV = uPattern < 0.5 || uPattern > 2.5 ? vdB.y : (uPattern < 1.5 ? vdB.x * 0.6 + vdB.y * 0.6 : (vdB.x + vdB.y) * 0.7071);
          // how much a blade stands out from the turf: fully close in; a few pixels off, only a
          // little (its root shade and its own lean on the light average out into the turf's grain)
          float nearB = 1.0 - smoothstep(200.0, 1100.0, dc);
          // (close in, each blade's own lean on the light is the stripe: the sheen is for further off)
          float shB = (0.23 + 0.2 * abs(leanV)) * (band * 2.0 - 1.0) * (1.0 - 0.7 * nearB);
          col *= 1.0 + shB;
          float slB = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col, vec3(slB) * vec3(0.96, 1.04, 0.92), max(shB, 0.0) * 0.28);
          col = mix(col, col * vec3(0.94, 1.0, 0.9), max(-shB, 0.0) * 0.8);
          // every blade its own green: lighter or darker, yellower or bluer
          col *= (1.0 + (rnd - 0.5) * mix(0.16, 0.32, nearB)) * mix(vec3(1.06, 1.03, 0.88), vec3(0.88, 0.98, 1.06), gh(cell + 2.2)) * (1.0 - L) + L;
          // snow: frost on the blades; none growing up through the banks and the patches of snow
          float buried = 0.0;
          if (uFrost > 0.5) {
            ${winterGLSL('gn')}
            buried = max(wBank, wPatch) * smoothstep(38.0, 64.0, bbLineD(P) + 22.0);
            col = mix(col, mix(col * 1.1, vec3(0.5, 0.58, 0.6) * mix(0.75, 1.0, uDay), 0.5), wFrost * 0.6 * (1.0 - L));
          }
          // the trees' shadows, as on the surface
          if (uSunSh.w > 0.0) col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), textureLod(uShade, P * ${(0.01 / (SHADE_SPAN * 2)).toExponential(6)} + 0.5, 0.0).r * uSunSh.w);
          // the odd dead blade: straw from the tip down
          float dry = step(0.985, gh(cell + 11.1)) * (1.0 - L);
          // how tall: in clumps, shorter toward the fade (so the layer has no border) and on the lines
          float clump = gn(P * 0.05 + 3.0);
          float ht = ${h.toFixed(1)} * (0.55 + 0.75 * rnd) * (0.72 + 0.56 * clump) * k * (1.0 - L * 0.45) * (1.0 - smoothstep(0.15, 0.6, buried));
          float wd = ${w.toFixed(2)} * (0.7 + 0.6 * gh(cell + 4.4)) * (0.4 + 0.6 * k);
          float t = position.z;
          // which way the blade faces: always turned toward the eye (both of its sides look the same)
          vec2 face = vec2(cos(ang), sin(ang));
          if (dot(face, uCam - P) < 0.0) face = -face;
          vec2 across = vec2(-face.y, face.x);
          // lean: with the mowing, each its own way a little, and gusts rolling over the pitch
          vec2 lean = leanD * (band * 2.0 - 1.0) * 0.5 + face * (0.15 + 0.25 * gh(cell + 6.6));
          // the wind: a steady breeze, gusts rolling across the field (the same ones the mown surface
          // shows beyond the blades), the blades swaying on them like springs (the taller, the slower),
          // and a quick flutter at the tips
          vec2 wdir = vec2(0.85, 0.5);
          float gust = smoothstep(0.35, 0.85, gn(P * 0.0016 + vec2(uClock * 0.35, uClock * 0.12)));
          float wave = 0.5 + 0.5 * sin(dot(P, wdir) * 0.0021 - uClock * 2.1 + gn(P * 0.0009) * 5.0);
          float sway = sin(uClock * (2.2 + 1.6 * (1.0 - rnd)) - dot(P, wdir) * 0.004 + rnd * 6.2832);
          float wk = 0.1 + 0.42 * gust + 0.22 * wave * gust;
          lean += wdir * (wk + sway * (0.05 + 0.14 * gust)) + vec2(-wdir.y, wdir.x) * sway * 0.05;
          lean += vec2(sin(uClock * 7.0 + rnd * 40.0), cos(uClock * 6.1 + rnd * 25.0)) * (0.03 + 0.05 * gust);
          // and down flat away from cars and the ball
          float press = 0.0;
          for (int i = 0; i < 9; i++) {
            vec4 q = uNear[i];
            vec2 dv = P - q.xy;
            float rr = q.w > 0.5 ? 95.0 : 105.0;
            float hit = (1.0 - smoothstep(rr * 0.4, rr, length(dv))) * (1.0 - smoothstep(60.0, 160.0, q.z - (q.w > 0.5 ? 93.0 : 17.0)));
            press = max(press, hit);
            // (pressed down more than out: a fan of blades round every car read as a starburst)
            lean += normalize(dv + 0.01) * hit * 0.3;
          }
          // laid flat where a tyre or the ball went over (the way it went), torn short where a tyre slid
          float torn = 0.0;
          float laid = 0.0;
          if (uWearOn > 0.5) {
            vec4 wr = texture(uWear, P / vec2(${WEAR_SPAN[0].toFixed(1)}, ${WEAR_SPAN[1].toFixed(1)}) + 0.5);
            float fl = clamp(wr.g, 0.0, 1.0);
            torn = clamp(wr.r, 0.0, 1.0);
            // (laid blades catch the light like the mown stripes: pale looking along the way they lie,
            // dark against it)
            laid = fl * (0.06 + 0.22 * dot(normalize(P - uCam + 0.01), wr.ba / max(wr.g, 1e-3)));
            press = max(press, fl * 0.9);
            lean += wr.ba * 1.8;
          }
          // the shape: a curve that bows over more toward the tip, a V folded along the midrib
          vec2 bendXY = lean * t * t * ht + face * pow(t, 3.0) * ht * 0.18 * (0.5 + rnd);
          float bendZ = t * ht * (1.0 - 0.25 * min(length(lean), 1.6)) * (1.0 - press * 0.72) * (1.0 - torn * 0.85);
          float fold = position.y * 0.32;
          bladePos = vec3(P + across * position.x * wd + face * fold * wd + bendXY, bendZ + 0.6);
          // lit as the blade (each half of the fold its own way), softened toward the turf's up
          float halfSide = position.x < -0.01 ? -1.0 : (position.x > 0.01 ? 1.0 : 0.0);
          vec3 bn = normalize(vec3(face - across * halfSide * 0.7 - lean * 0.6, 0.35 + t * 0.2));
          objectNormal = normalize(mix(vec3(0.0, 0.0, 1.0), bn, 0.6 * (1.0 - press * 0.7) * (0.2 + 0.8 * nearB)));
          // darker down in the turf, bright and a touch yellow at the tips, straw on a dead blade,
          // lighter where a gust has turned the blades' backs up; into the mown surface's own colour
          // as the blades fade out, so there's no edge
          vec3 tipC = col * vec3(1.08, 1.14, 1.02) + vec3(0.008, 0.014, 0.004);
          // (down in the sward it's shaded by the blades round it: the AO pass doesn't see them, so
          // they darken their own roots, more where they grow thick)
          // (paint soaks right down them: no dark roots showing between, which came out as specks)
          float pale = max(L, smoothstep(0.1, 0.3, max(slB, 0.55 * max(col.r, col.b))));
          vec3 g = mix(col * mix(0.9, 0.3 + 0.12 * clump, nearB * nearB * (1.0 - 0.92 * pale)), mix(col * 1.04, tipC, nearB), smoothstep(0.0, 1.0, t));
          g = mix(g, vec3(0.3, 0.28, 0.16) * (0.6 + 0.4 * uDay), dry * smoothstep(0.3, 0.95, t) * 0.8);
          g *= 1.0 + (gust * 0.1 + wave * gust * 0.06) * t;
          // (trampled grass is darker: crushed, and showing its shaded side)
          g *= (1.0 - press * 0.45 * (1.0 - min(1.0, abs(laid) * 8.0))) * (1.0 + laid);
          g = mix(g, g * vec3(0.66, 0.6, 0.42), smoothstep(0.0, 0.5, torn) * 0.8);
          g = mix(g, vec3(0.15, 0.11, 0.065) * mix(0.55, 1.0, uDay), smoothstep(0.55, 1.0, torn) * 0.5);
          vGrass = mix(col, g, smoothstep(0.0, 0.6, k));
          vT = t;
          }`,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = bladePos;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrass;\nvarying float vT;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vGrass;')
        // (the normal is built to face the eye already: no flipping for back faces)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // light through the blades: with the sun behind them they glow, most at the thin tips
          #if NUM_SUN_LIGHTS > 0
          {
            float through = pow(max(dot(-normalize(vViewPosition), sunLights[0].direction), 0.0), 3.0);
            totalEmissiveRadiance += vGrass * sunLights[0].color * through * (0.15 + 0.5 * vT) * 0.5;
          }
          #endif
          totalEmissiveRadiance += vGrass * vT * vT * 0.06;`,
        );
    };
    mat.customProgramCacheKey = () => 'bbgrass7' + spacing;
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    // (after everything else solid, the coarse layer first)
    m.renderOrder = spacing < 6 ? 6 : 5;
    // (the cars' shadows land close by: only the fine layer takes them)
    m.receiveShadow = spacing < 6;
    m.castShadow = false;
    // the grid follows the camera's footprint, pushed ahead along the view so the blades sit in shot
    m.onBeforeRender = (_r, _s, cam) => {
      bake(_r);
      const cx = cam.position.x * 100;
      const cy = -cam.position.z * 100;
      const d = new THREE.Vector3();
      cam.getWorldDirection(d);
      const f = Math.hypot(d.x, d.z) || 1;
      const ahead = far * 0.45;
      uCam.value.set(cx, cy);
      uCamZ.value = cam.position.y * 100;
      const sx = d.x, sy = -d.z;
      const alongX = Math.abs(sx) > Math.abs(sy);
      uOrd.value.set(alongX ? 1 : 0, (alongX ? sx : sy) > 0 ? 1 : 0);
      uOrigin.value.set(cx + (d.x / f) * ahead, cy - (d.z / f) * ahead);
    };
    grp.add(m);
    layers.push({ mesh: m, uN, n });
  };
  // (spacing cm, blade height, width, grid size at quality 0/1/2, fade-out radius)
  // (further off, the turf's own picture shows its blades: see uTurf)
  make(4, 6.5, 1.5, [110, 160, 240], 600, bg);
  const setQuality = (q: number) => {
    for (const l of layers) {
      const n = l.n[Math.max(0, Math.min(2, q))];
      l.uN.value = n;
      (l.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n * n;
      l.mesh.visible = n > 0;
    }
  };
  setQuality(2);
  return { group: grp, setQuality, setOn: (on) => (grp.visible = on) };
}

function shell(): THREE.Group {
  const grp = new THREE.Group();
  const uT = { value: 0 };
  if (chromebook()) return leanShell(uT);
  // the ramps and the rail the boards stand on
  const lowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, metalness: 0.08, side: THREE.DoubleSide });
  simPatch(
    lowMat,
    /* glsl */ `
    ${GOAL_CUT}
    // (seen from behind, from a camera out past the wall, it isn't there: the real game's walls are one-way)
    if (dot(vNormal, vViewPosition) < 0.0) discard;
    float side = sign(vSim.y);
    vec3 team = side < 0.0 ? vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}) : vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)});
    float tw = smoothstep(-2500.0, 2500.0, vSim.y);
    vec3 teamMix = mix(vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}), vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)}), tw);
    float z = vSim.z;
    float n = bbNoise(vec2(vBB.x, z) * 0.02);
    vec3 col; float dashK;
    bbRamp(vec2(vBB.x, z), n, col, dashK);
    col = mix(col, teamMix * mix(0.5, 0.62, uDay), bbPaint * 0.96);
    // (by day the far walls stand in the blue of the sky's light alone: a little of the sun's back in)
    col *= mix(vec3(0.9) + 1.3 * uCityK, vec3(2.5, 2.1, 1.65), uDay);
    // snow banked up the ramps to the foot of the walls, in drifts, bluer in their shadow
    float drift = uFrost * (1.0 - smoothstep(110.0 + n * 90.0, 230.0 + n * 140.0, z));
    #ifdef BB_LEAN
    vec3 snowW = vec3(0.6, 0.63, 0.68) * (0.9 + 0.12 * n) * mix(0.8, 1.0, uDay);
    #else
    vec3 snowW = vec3(0.6, 0.63, 0.68) * (0.9 + 0.12 * bbNoise(vec2(vBB.x, z) * 0.01)) * mix(0.8, 1.0, uDay);
    #endif
    snowW = mix(snowW * vec3(0.78, 0.85, 1.0), snowW, smoothstep(0.2, 0.8, n));
    col = mix(col, snowW, smoothstep(0.0, 0.25, drift) * 0.97);
    col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vSim));
    diffuseColor.rgb *= col;
    float stripe = smoothstep(14.0, 0.0, abs(z - 330.0)) ;
    vec3 bbEmit = teamMix * (stripe * mix(1.6, 0.9, uDay) + dashK * mix(3.2, 2.4, uDay) * (1.0 + max(uCityK, step(1.5, uPattern) * step(uPattern, 4.5)) * 1.4 * pow(0.5 + 0.5 * sin(vBB.x * 0.0022 - uClock * 2.4), 10.0)));
    `,
    {},
    RAMP_GLSL,
  );
  const low = new THREE.Mesh(shellGeometry(0, 345), lowMat);
  low.receiveShadow = true;
  grp.add(low);
  // the wall: clear air with the real game's net of big hexagons in it, and a sheen toward grazing
  // angles so the surface reads when a car drives on it; it lights up round the ball and the cars.
  // The ceiling is the same.
  const glassFrag = (ceil: boolean) => /* glsl */ `
    ${ceil ? '' : GOAL_CUT}
    // from behind (the camera out past the wall or over the ceiling) the glass is only a faint sheen
    float bbBack = step(${ceil ? '0.0, dot(vNormal, vViewPosition)' : 'dot(vNormal, vViewPosition), 0.0'});
    float tw = smoothstep(-3000.0, 3000.0, vSim.y);
    vec3 team = mix(vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}), vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)}), tw);
    float z = vSim.z;
    vec2 W = ${ceil ? 'vSim.xy' : 'vec2(vBB.x, z)'};
    float fw = max(fwidth(W.x), fwidth(W.y)) + 0.01;
    // the net: big hexagons in fine lines (a hair over a pixel far off, fading before they crowd);
    // a finer honeycomb only shows round the ball and the cars
    float nfw = fw / NET_CELL;
    float net = (1.0 - smoothstep(0.0055, 0.0055 + nfw * 1.3, bbHexEdge(W / NET_CELL))) * (1.0 - smoothstep(0.02, 0.07, nfw) * 0.75);
    // (gone by where the walls meet the roof, whose own begins as softly: they don't line up)
    net *= ${ceil ? `smoothstep(0.0, 900.0, -max(max(abs(vSim.x) - ${(ARENA.X - R).toFixed(1)}, abs(vSim.y) - ${(ARENA.Y - R).toFixed(1)}), (abs(vSim.x) + abs(vSim.y) - ${ARENA.CORNER.toFixed(1)}) * 0.7071 + ${R.toFixed(1)}))` : `1.0 - smoothstep(${(ARENA.Z - 900).toFixed(1)}, ${(ARENA.Z - R).toFixed(1)}, z)`};
    float hs = 95.0;
    float hex = bbHexEdge(W / hs);
    float hfw = fw / hs;
    float hexL = (1.0 - smoothstep(0.0, 0.07 + hfw * 1.2, hex)) * (1.0 - smoothstep(0.04, 0.16, hfw));
    // a surface's grazing sheen (its normal from the screen-space derivatives)
    vec3 gn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    float ndv = abs(dot(gn, normalize(vViewPosition)));
    float fres = pow(1.0 - ndv, 2.0);
    float lower = ${ceil ? '0.0' : '1.0 - smoothstep(900.0, 1100.0, z)'};
    float smudge = bbNoise(W * 0.004) * 0.6 + bbNoise(W * 0.02) * 0.4;
    float near = 0.0;
    for (int i = 0; i < 9; i++) {
      float d = distance(vSim, uNear[i].xyz);
      float r = uNear[i].w > 0.5 ? 620.0 : 460.0;
      near = max(near, (1.0 - smoothstep(0.0, r, d)) * (uNear[i].w > 0.5 ? 1.0 : 0.85));
    }
    float pulse = 0.5 + 0.5 * sin(uTime * 1.3 + W.x * 0.002 - W.y * 0.003);
    vec3 glassC = mix(uGlass, team * 0.35 + 0.03, 0.25 + lower * 0.15);
    vec3 netC = mix(team, vec3(0.92, 0.95, 1.0), 0.45);
    diffuseColor.rgb = mix(glassC * (0.8 + 0.4 * smudge), netC, net);
    float a = ${ceil ? '0.05' : '0.07 + lower * 0.05'} + fres * 0.5 + smudge * 0.03;
    // (open air in the park: hardly there but for its net; the city's dome is lit)
    a *= mix(0.3, 0.9, uCityK);
    a = max(a, net * ${ceil ? '0.3' : '0.62'} * mix(1.0, 0.6, uCityK));
    a += near * near * (0.05 + hexL * 0.3);
    a = mix(a, a * 0.22, bbBack);
    diffuseColor.a = clamp(a, 0.0, 1.0);
    float night = mix(1.0, 0.4, uDay);
    vec3 bbEmit = netC * net * (0.5 + 0.25 * pulse) * night * ${ceil ? '0.4' : '1.0'} * mix(1.0, 0.35, uCityK)
      + mix(team, vec3(0.9, 0.95, 1.0), 0.2) * near * near * (hexL * 0.9 + 0.08);
    bbEmit += mix(team, vec3(0.45, 0.35, 1.0), 0.35) * net * (0.16 + 0.4 * pow(pulse, 6.0)) * uCityK;
    bbEmit *= 1.0 - bbBack * 0.7;
    `;
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.55, specularIntensity: 0.45 });
  simPatch(glassMat, glassFrag(false), { uTime: uT, uNear }, `uniform float uTime;\nuniform vec4 uNear[9];\n#define NET_CELL ${NET.toFixed(1)}`);
  const glass = new THREE.Mesh(shellGeometry(345, ARENA.Z + 1), glassMat);
  glass.renderOrder = 5;
  grp.add(glass);
  // the ceiling: the octagon pulled in by the ramp radius, at the roof
  const ceilMat = glassMat.clone();
  simPatch(ceilMat, glassFrag(true), { uTime: uT, uNear }, `uniform float uTime;\nuniform vec4 uNear[9];\n#define NET_CELL ${NET.toFixed(1)}`);
  const oct = new THREE.Shape(perimeter(0, 1e5).p.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y)));
  const cg = new THREE.ShapeGeometry(oct);
  cg.translate(0, 0, ARENA.Z + 0.5);
  const ceiling = new THREE.Mesh(cg, ceilMat);
  ceiling.renderOrder = 5;
  grp.add(ceiling);
  grp.userData.uT = uT;
  return grp;
}

/**
 * The goal line as a sheet of liquid glass across the mouth, invisible until the ball touches it.
 * While the ball cuts the plane, the surface is drawn where it meets it: a clear lens where the
 * ball's slice is (a slow caustic moving in it), a bright meniscus lip pulled up round the ball with
 * a rainbow fringe and a highlight catching its curve, a soft skirt round that, and ripples running
 * out over the sheet. The slice shrinks as the ball goes over and is gone the moment it counts
 * (the whole ball past the line). Drawn premultiplied: clear glass, bright edges.
 */
const GOAL_PLANE_Y = 5124.25;
function goalPlane(sideSign: number, team: THREE.Color): THREE.Group {
  const W = ARENA.GOAL_W;
  const H = ARENA.GOAL_H;
  const geo = new THREE.PlaneGeometry(2 * W, H, 1, 1);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, sideSign * GOAL_PLANE_Y, H / 2);
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: THREE.DoubleSide,
    uniforms: { uNear, uTeam: { value: team.clone() }, uTime },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec4 uNear[9]; uniform vec3 uTeam; uniform float uTime; varying vec3 vP;
      void main(){
        const float R = 91.25;
        vec3 b = uNear[0].xyz;
        // how far the ball's centre is over the line (negative: still in front of it)
        float d = (b.y - ${(sideSign * GOAL_PLANE_Y).toFixed(2)}) * ${sideSign.toFixed(1)};
        // (only while the ball is touching the plane)
        float touch = 1.0 - smoothstep(R * 0.93, R, abs(d));
        if (touch <= 0.001 || b.z < -9000.0) discard;
        vec2 q = vec2(vP.x - b.x, vP.z - b.z);
        float dist = length(q);
        float r = sqrt(max(R * R - d * d, 0.0));
        float x = dist - r;
        float beyond = step(0.0, x);
        // the lens: the ball's slice, clear with a slow caustic drifting through it
        float inside = 1.0 - smoothstep(-1.5, 1.5, x);
        float caus = pow(0.5 + 0.5 * sin(q.x * 0.1 + uTime * 2.4 + sin(q.y * 0.085 - uTime * 1.7) * 2.2), 7.0);
        // the meniscus: the surface drawn up round the ball, a bright lip with a rainbow fringe
        float lip = exp(-x * x / (2.0 * 6.5 * 6.5));
        vec3 fringe = vec3(exp(-pow((x - 4.0) / 3.2, 2.0)), exp(-pow(x / 3.2, 2.0)), exp(-pow((x + 4.0) / 3.2, 2.0)));
        float skirt = exp(-max(x, 0.0) / 34.0) * beyond;
        // the light catching the curve of the lip (top left), and a fainter one opposite
        vec2 n = q / max(dist, 1e-3);
        float spec = (pow(max(0.0, dot(n, normalize(vec2(-0.55, 0.83)))), 8.0) + 0.35 * pow(max(0.0, dot(n, normalize(vec2(0.6, -0.8)))), 10.0)) * lip;
        // ripples running out over the sheet, fading with distance
        float ph = x * 0.085 - uTime * 8.0;
        float rip = smoothstep(0.9, 1.0, sin(ph)) * exp(-max(x, 0.0) / 85.0) * beyond * smoothstep(6.0, 26.0, x);
        // (and the sheet's own edges: nothing drawn past the mouth's frame)
        float edge = smoothstep(0.0, 30.0, ${W.toFixed(1)} - abs(vP.x)) * smoothstep(0.0, 30.0, vP.z) * smoothstep(0.0, 30.0, ${H.toFixed(1)} - vP.z);
        vec3 tint = mix(vec3(0.78, 0.9, 1.0), uTeam * 0.55 + 0.45, 0.3);
        vec3 col = tint * (0.05 + caus * 0.22) * inside + fringe * 1.5 + vec3(1.0) * spec * 2.6 + tint * skirt * 0.22 + vec3(0.92, 0.97, 1.0) * rip * 0.3;
        float a = clamp(inside * 0.12 + lip * 0.7 + skirt * 0.16 + rip * 0.18 + spec * 0.6, 0.0, 1.0);
        float k = touch * edge;
        gl_FragColor = vec4(col * k, a * k);
      }`,
  });
  const grp = new THREE.Group();
  const sheet = new THREE.Mesh(geo, mat);
  sheet.renderOrder = 9;
  sheet.onBeforeRender = () => {
    uTime.value = performance.now() / 1000;
  };
  grp.add(sheet);
  // (the sheet covers the whole mouth to throw nearly all of itself away: only drawn while the ball is in it;
  // the first frames keep it, so its shader is ready)
  let seen = 0;
  grp.userData.watch = () => {
    if (seen < 40) seen++;
    sheet.visible = seen < 40 || Math.abs(uNear.value[0].y - sideSign * GOAL_PLANE_Y) < 95;
  };
  return grp;
}

function goal(sideSign: number, team: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const W = ARENA.GOAL_W;
  const H = ARENA.GOAL_H;
  const D = ARENA.GOAL_D;
  const Y = ARENA.Y * sideSign;
  const lean = chromebook();
  const end = sideSign as 1 | -1;
  const box = goalBox(end, 8, !lean);
  // seen from outside (a camera riding the back wall beside or behind the goal), whatever stands between
  // it and the pitch goes, like the arena's walls
  const oneWay = /* glsl */ `{
      vec3 cs = vec3(cameraPosition.x * 100.0, -cameraPosition.z * 100.0, cameraPosition.y * 100.0);
      if (abs(cs.y) > ${(ARENA.Y + 5).toFixed(1)}) {
        bool outside = abs(vSim.x) > ${(W - SHAPE.R_EDGE - 1).toFixed(1)} && abs(cs.x) > ${W.toFixed(1)}
          ? abs(cs.x) > abs(vSim.x) && cs.x * vSim.x > 0.0
          : (abs(vSim.y) > ${(ARENA.Y + D - 220).toFixed(1)} && abs(cs.y) > abs(vSim.y) + 1.0) || (vSim.z > ${(H - 80).toFixed(1)} && cs.z > vSim.z + 1.0);
        if (outside) discard;
      }
    }`;
  // (whose goal, by which end it's at: so both can be one draw in Chromebook mode)
  const v3 = (c: THREE.Color) => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
  const tc = `(vSim.y < 0.0 ? ${v3(BLUE)} : ${v3(ORANGE)})`;
  // the ribs, the rails and the panels: pale painted metal, a seam every so often
  const metalM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, metalness: 0.15, side: THREE.DoubleSide });
  const metalF = /* glsl */ `
    ${oneWay}
    bool sideWall = abs(vSim.x) > ${(W - SHAPE.R_EDGE * 0.4).toFixed(1)};
    vec2 pq = sideWall ? vec2(abs(vSim.y) - ${ARENA.Y.toFixed(1)}, vSim.z) : vec2(vSim.x + 149.3, abs(vSim.y) - ${ARENA.Y.toFixed(1)});
    float pf = length(fwidth(pq)) + 0.01;
    float pj = (0.5 - abs(fract(pq.x / (sideWall ? 176.0 : 298.7)) - 0.5)) * (sideWall ? 176.0 : 298.7);
    float js = (1.0 - smoothstep(1.4, 1.4 + pf, pj)) * (1.0 - smoothstep(12.0, 40.0, pf));
    diffuseColor.rgb = ${GOAL_PALE} * 1.12 * (0.93 + 0.1 * bbNoise(pq * 0.03)) * (1.0 - 0.62 * js);
    // the team's light in it: pooled round the rails and low down
    float gl = 1.0 - smoothstep(0.0, 210.0, abs(vSim.z - 290.0));
    vec3 bbEmit = ${tc} * (0.012 + 0.05 * gl * gl) * mix(1.5, 0.7, uDay);
    `;
  simPatch(metalM, metalF);
  // (Chromebook mode has no bloom: as bright as that the orange came out yellow)
  const glow = (k: number) => (lean ? team.clone().multiply(new THREE.Color(1.35, 1, 1.35)) : team.clone().multiplyScalar(k));
  const frameM = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide });
  const strip = new THREE.MeshBasicMaterial({ color: glow(3.0), side: THREE.DoubleSide });
  const edgeM = new THREE.MeshBasicMaterial({ color: glow(2.4), side: THREE.DoubleSide });
  // from behind the back wall (the camera of a car riding it) the frame, its lines and its lamps aren't
  // there: they'd stand between it and the pitch
  const GONE = `if (abs(cameraPosition.z * 100.0) > ${(ARENA.Y + 5).toFixed(1)} && (abs(position.y) < ${(ARENA.Y + 60).toFixed(1)} || abs(cameraPosition.x * 100.0) > ${W.toFixed(1)} && abs(position.x) > ${(W - 3).toFixed(1)} && position.x * cameraPosition.x > 0.0)) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`;
  for (const m of [frameM, strip, edgeM]) {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${GONE}`);
    };
    m.customProgramCacheKey = () => 'bbgone';
  }
  // the windows: clear, with a fine steel mesh in them and a glint at grazing angles
  const glassM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    defines: lean ? { BB_GRADE: '' } : {},
    uniforms: { uDay, uCityK: TH.uCityK, uGr: GRADE_U },
    vertexShader: `varying vec3 vSim; varying vec3 vN; varying vec3 vV; void main(){ vSim = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uDay, uCityK; varying vec3 vSim; varying vec3 vN; varying vec3 vV;
      float hexE(vec2 p){ vec2 s = vec2(1.0, 1.7320508); vec2 a = mod(p, s) - s * 0.5; vec2 b = mod(p - s * 0.5, s) - s * 0.5;
        vec2 g = abs(dot(a, a) < dot(b, b) ? a : b); return 0.5 - max(dot(g, normalize(s)), g.x); }
      void main(){
        ${oneWay}
        vec2 q = abs(vSim.x) > ${(W - 2).toFixed(1)} || abs(vSim.y) < ${(ARENA.Y + 60).toFixed(1)} ? vec2(abs(vSim.y) + vSim.x * step(abs(vSim.y), ${(ARENA.Y + 60).toFixed(1)}), vSim.z) : vec2(vSim.x, vSim.z + abs(vSim.y));
        q /= 26.0;
        float fw = length(fwidth(q));
        float w = 1.0 - smoothstep(0.045, 0.045 + fw, hexE(q));
        w = mix(w, 0.2, smoothstep(0.25, 0.7, fw));
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        f *= f * f;
        vec3 tc = ${tc};
        float lit = mix(0.5, 1.0, uDay);
        vec3 c = mix(vec3(0.03, 0.034, 0.042) + tc * 0.03, (vec3(0.17, 0.18, 0.2) + tc * 0.12) * lit, w) + vec3(0.5, 0.58, 0.7) * f * 0.35 * lit;
        gl_FragColor = vec4(c, 0.14 + 0.5 * w + 0.3 * f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const put = (g0: THREE.BufferGeometry, m0: THREE.Material, solid = false) => {
    const m = new THREE.Mesh(g0, m0);
    m.castShadow = solid;
    m.receiveShadow = solid;
    g.add(m);
    return m;
  };
  const surf = goalSurfaces(end, 8, false);
  const ramps = triGeo(surf.ramps).toNonIndexed();
  const bevel = triGeo(surf.frame).toNonIndexed();
  put(mergeGeometries([box.metal, ramps])!, metalM, true);
  put(mergeGeometries([box.frame, bevel])!, frameM, true);
  put(box.strip, strip);
  put(box.lamp, edgeM);
  put(box.glass, glassM).renderOrder = 4;
  // the inner glow light
  const pl = new THREE.PointLight(team, 6, 14, 2);
  pl.position.set(0, Y + sideSign * (D - 200), H * 0.6);
  // (Chromebook mode: no point lights; each one is a loop in every lit pixel)
  if (!chromebook()) g.add(pl);
  // a goal in this net: every light on the goal strobes in the scorer's colour, then settles back
  const base = { strip: strip.color.clone(), edge: edgeM.color.clone() };
  const tmpC = new THREE.Color();
  const lens = goalPlane(sideSign, team);
  g.add(lens);
  g.userData.watch = lens.userData.watch;
  g.userData.flash = (age: number, scorer: THREE.Color | null, lock = 0, lockCol: THREE.Color | null = null, t = 0) => {
    if (!scorer || age > 3.2) {
      strip.color.copy(base.strip);
      edgeM.color.copy(base.edge);
      pl.color.copy(team);
      pl.intensity = 6;
      // Heatseeker's lock: a warning pulse that quickens with the heat
      if (lock > 0.01 && lockCol) {
        const beat = 0.5 + 0.5 * Math.sin(t * (5 + 9 * lock));
        const k = lock * (0.55 + 0.45 * beat);
        tmpC.copy(lockCol).multiplyScalar(6 * k + 0.6);
        strip.color.lerp(tmpC, Math.min(1, k * 1.8));
        edgeM.color.lerp(tmpC, Math.min(1, k * 1.5));
        pl.color.lerp(lockCol, Math.min(1, k * 2));
        pl.intensity = 6 + 55 * k;
      }
      return;
    }
    // fast strobe that slows and fades, with a hold-on at the start
    const on = age < 0.35 || Math.floor(age * (8 - age * 1.5)) % 2 === 0;
    const fade = 1 - Math.max(0, (age - 2.4) / 0.8);
    const k = on ? 1 : 0.12;
    tmpC.copy(scorer).multiplyScalar(5.5 * k * fade + 0.4);
    strip.color.copy(tmpC).lerp(base.strip, 1 - fade);
    edgeM.color.copy(scorer).multiplyScalar(4 * k * fade + 0.3).lerp(base.edge, 1 - fade);
    pl.color.copy(scorer);
    pl.intensity = 6 + 70 * k * fade;
  };
  // (Chromebook mode: the frame's pieces that share a material drawn as one: 15 draws a goal to ~7)
  if (chromebook()) {
    leanGoal(g, [frameM, strip, edgeM, metalM], glassM);
    g.userData.metalF = metalF;
    g.userData.gone = GONE;
  }
  return g;
}

/** Chromebook mode: a goal's frame and lights as one mesh (gPart: which) with its light at the corners */
function leanGoal(g: THREE.Group, mats: THREE.Material[], glass: THREE.Material): void {
  const parts: THREE.BufferGeometry[] = [];
  for (const o of [...g.children]) {
    const m = o as THREE.Mesh;
    if (!m.isMesh) continue;
    if (m.material === glass) {
      g.userData.glass = m;
      m.removeFromParent();
      continue;
    }
    const k = mats.indexOf(m.material as THREE.Material);
    if (k < 0) continue;
    m.updateMatrix();
    const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'normal') q.deleteAttribute(a);
    q.applyMatrix4(m.matrix);
    q.setAttribute('gPart', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(k), 1));
    parts.push(q);
    m.removeFromParent();
  }
  g.userData.solid = mergeGeometries(parts)!;
  g.userData.lights = [mats[1], mats[2]].map((m) => ({ value: (m as THREE.MeshBasicMaterial).color }));
}
/** Chromebook mode: both goals as two draws, what's solid and the windows (they were six, two of them in a
 * shader as dear as a car's). gPart: 0 the frame, 1 and 2 the blue goal's strip and lamps, 3 the panels, 4 and 5
 * the orange one's lights */
function leanGoals(a: THREE.Group, b: THREE.Group): void {
  const part = (b.userData.solid as THREE.BufferGeometry).attributes.gPart as THREE.BufferAttribute;
  for (let i = 0; i < part.count; i++) {
    const k = part.getX(i);
    if (k === 1 || k === 2) part.setX(i, k + 3);
  }
  const [la, lb] = [a, b].map((g) => g.userData.lights as { value: THREE.Color }[]);
  const mat = leanMat(
    `vec3 cs = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y) * 100.0;
     vec3 to = normalize(cs - position), nn = dot(normal, to) < 0.0 ? -normal : normal;
     vec3 li = mix(uHemiG, uHemiS, 0.5 + 0.5 * nn.z) + uKeyC * max(dot(nn, uKeyD), 0.0);
     float f = 1.0 - abs(dot(normal, to));
     f *= f * f;
     vPart = gPart;
     vL = gPart < 0.5 ? vec3(0.03, 0.033, 0.04) * li + uHemiS * f * 0.12 : gPart < 1.5 ? uLa : gPart < 2.5 ? uLb : gPart < 3.5 ? li + uHemiS * (0.12 + f * 0.5) : gPart < 4.5 ? uLc : uLd;`,
    `varying float vPart;
     void main(){
       if (vPart > 2.5 && vPart < 3.5) {
         vec4 diffuseColor = vec4(1.0);
         ${a.userData.metalF}
         gl_FragColor = vec4(diffuseColor.rgb * vL + bbEmit, 1.0);
       } else gl_FragColor = vec4(vL, 1.0);
       ${LEAN_TAIL}
     }`,
    '',
    { side: THREE.DoubleSide },
    { uLa: la[0], uLb: la[1], uLc: lb[0], uLd: lb[1] },
  );
  mat.vertexShader = mat.vertexShader
    .replace('void main(){', 'attribute float gPart; varying float vPart; uniform vec3 uLa, uLb, uLc, uLd;\nvoid main(){')
    .replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition;\nif (gPart < 2.5 || gPart > 3.5) { ${a.userData.gone} }`);
  a.add(new THREE.Mesh(mergeGeometries([a.userData.solid, b.userData.solid])!, mat));
  const ga = a.userData.glass as THREE.Mesh, gb = b.userData.glass as THREE.Mesh;
  const glass = new THREE.Mesh(mergeGeometries([ga.geometry, gb.geometry])!, ga.material);
  glass.renderOrder = 4;
  a.add(glass);
}

const PAD_HOT = new THREE.Color(1.0, 0.48, 0.05);

/**
 * The boost pads, dressed the way the real game's are. Small: a low three-cornered platform, its sides drawn in, white
 * and grey, ramps down to the grass all round with a line of light along them, a dark drum in the middle with an
 * amber heart, a tray of light at each corner, and thin flame standing off all four. Big: the same on a heavier
 * scale with a ball of amber glass riding on the light over it. Taken, it goes up in a flash and stays dark until
 * it's back. Its shape is padshape.ts's, which whatever crosses it is drawn riding on.
 *
 * All 34 are three draws in either mode and nothing is sent but each one's countdown: what's solid
 * (part: 0 painted or metal, its colour on the corners; 1 a drum's top; 2 a tray of light; 3 the ball; 4 the
 * line of light round its edge), what's flame (5 a curtain, 6 the beam), and the sparks.
 */
function boostPads(): { group: THREE.Group; update: (t: number, padT: ArrayLike<number>) => void } {
  const lean = chromebook();
  const group = new THREE.Group();
  const N = PADS.length;
  const uPad = { value: new Float32Array(N) };
  const uT = { value: 0 };
  type C3 = [number, number, number];
  const WHITE: C3 = [0.62, 0.65, 0.74], GREY: C3 = [0.2, 0.215, 0.27], MID: C3 = [0.36, 0.38, 0.45], DARK: C3 = [0.012, 0.013, 0.017], TREAD: C3 = [0.045, 0.048, 0.06], NONE: C3 = [1, 1, 1];
  interface Lot { pos: number[]; nor: number[]; col: number[]; uv: number[]; part: number[] }
  const lot = (): Lot => ({ pos: [], nor: [], col: [], uv: [], part: [] });
  type P3 = [number, number, number];
  /** a flat piece (three or four corners, anticlockwise from outside), or a curved one given its normals */
  const face = (l: Lot, p: P3[], c: C3 | C3[], part = 0, uv?: [number, number][], n?: P3[]) => {
    const a = new THREE.Vector3(...p[0]), b = new THREE.Vector3(...p[1]), d = new THREE.Vector3(...p[2]);
    const fn = b.sub(a).cross(d.sub(a)).normalize().toArray() as P3;
    for (const k of p.length > 3 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      l.pos.push(...p[k]);
      l.nor.push(...(n ? n[k] : fn));
      l.col.push(...((Array.isArray(c[0]) ? c[k] : c) as C3));
      l.uv.push(...(uv ? uv[k] : ([0, 0] as [number, number])));
      l.part.push(part);
    }
  };
  const TAU = Math.PI * 2;
  /** the angles it's built at: the two ends of each blunt corner, and along the sides between them */
  const SIDE = lean ? 4 : 10;
  const spokes: { a: number; corner: boolean }[] = [];
  for (let k = 0; k < 3; k++) {
    const c = Math.PI / 2 + (k * TAU) / 3, from = c + BLUNT, to = c + TAU / 3 - BLUNT;
    spokes.push({ a: c - BLUNT, corner: true });
    if (!lean) spokes.push({ a: c, corner: true });
    for (let i = 0; i < SIDE; i++) spokes.push({ a: from + ((to - from) * i) / SIDE, corner: false });
  }
  const at = (a: number, r: number, z: number): P3 => [Math.cos(a) * r, Math.sin(a) * r, z];
  const top = (l: Lot, r: number, z: number, part: number, n = lean ? 14 : 36) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU, b = ((k + 1) / n) * TAU;
      face(l, [[0, 0, z], at(a, r, z), at(b, r, z)], NONE, part, [[0, 0], [Math.cos(a), Math.sin(a)], [Math.cos(b), Math.sin(b)]]);
    }
  };
  const make = (big: boolean): { solid: Lot; flame: Lot } => {
    const l = lot(), f = lot();
    const d = PAD[big ? 1 : 0], S = big ? 1.62 : 1, M = spokes.length;
    const up = (a: number, r: number, over = 0): P3 => at(a, r, padZ(d, a, r) + over);
    const well = d.core * 1.16, ring = d.core * 1.34;
    for (let k = 0; k < M; k++) {
      const p = spokes[k], q = spokes[(k + 1) % M], ep = padEdge(d, p.a), eq = padEdge(d, q.a);
      const strip = (r0: number, r1: number, s0: number, s1: number, c: C3, part = 0) =>
        face(l, [up(p.a, r0), up(p.a, s0), up(q.a, s1), up(q.a, r1)], c, part, [[k / M, 0], [k / M, 1], [(k + 1) / M, 1], [(k + 1) / M, 0]]);
      const out = (r: number, e: number) => ring + (e - ring) * r;
      // the drum's sloping lip, the dark well round it, a white ring, then grey between white arms, a white edge
      const in0 = d.core - d.lip;
      strip(in0, in0, d.core, d.core, GREY);
      strip(d.core, d.core, well, well, DARK);
      strip(well, well, ring, ring, WHITE);
      const side = k % (M / 3) - (lean ? 1 : 2), arm = !p.corner && (side <= (lean ? 0 : 1) || side >= SIDE - (lean ? 1 : 2));
      const c = arm ? WHITE : p.corner ? GREY : MID;
      strip(ring, ring, out(0.5, ep), out(0.5, eq), c);
      strip(out(0.5, ep), out(0.5, eq), out(0.86, ep), out(0.86, eq), c);
      strip(out(0.86, ep), out(0.86, eq), ep, eq, WHITE);
      // the ramp down to the grass all round: a line of light along its top, then dark tread
      const w = d.ramp;
      strip(ep, eq, ep + w * 0.14, eq + w * 0.14, TREAD);
      strip(ep + w * 0.14, eq + w * 0.14, ep + w * 0.34, eq + w * 0.34, NONE, 4);
      strip(ep + w * 0.34, eq + w * 0.34, ep + w, eq + w, TREAD);
    }
    // a tray of light let into each corner
    for (let k = 0; k < 3; k++) {
      const c = Math.PI / 2 + (k * TAU) / 3, u: P3 = [Math.cos(c), Math.sin(c), 0], v: P3 = [-Math.sin(c), Math.cos(c), 0];
      const T = (r: number, w: number, z: number): P3 => [u[0] * r + v[0] * w, u[1] * r + v[1] * w, z];
      const r0 = 72 * S, r1 = 97 * S, w0 = 12 * S, w1 = 20 * S, m = 3 * S;
      const z0 = padZ(d, c, r0), z1 = padZ(d, c, r1);
      face(l, [T(r0 - m, -w0 - m, z0 + 1), T(r1 + m, -w1 - m, z1 + 1), T(r1 + m, w1 + m, z1 + 1), T(r0 - m, w0 + m, z0 + 1)], DARK);
      face(l, [T(r0, -w0, z0 + 2), T(r1, -w1, z1 + 2), T(r1, w1, z1 + 2), T(r0, w0, z0 + 2)], NONE, 2, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      const fh = big ? 95 : 46;
      face(f, [T(r1, -w1, z1 + 2), T(r1, w1, z1 + 2), T(r1 + fh * 0.22, w1 + 5, z1 + fh), T(r1 + fh * 0.22, -w1 - 5, z1 + fh)], NONE, 5, [[0, 0], [0.4, 0], [0.4, 1], [0, 1]]);
    }
    // the drum's top, and flame standing off its rim
    const z = d.h + d.drum;
    top(l, d.core - d.lip, z, 1);
    const n = lean ? 10 : 24, R = d.core * (big ? 0.78 : 0.8), h = big ? 120 : 78;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU, b = ((k + 1) / n) * TAU;
      face(f, [at(a, R, z), at(b, R, z), at(b, R * 1.1, z + h), at(a, R * 1.1, z + h)], NONE, 5, [[(k / n) * 2, 0], [((k + 1) / n) * 2, 0], [((k + 1) / n) * 2, 1], [(k / n) * 2, 1]]);
    }
    if (big) {
      // the ball, and the light it rides on
      const g = new THREE.IcosahedronGeometry(47, lean ? 2 : 5), G = g.attributes.position;
      for (let i = 0; i < G.count; i++) {
        const p = new THREE.Vector3().fromBufferAttribute(G, i);
        l.pos.push(...p.toArray());
        l.nor.push(...p.normalize().toArray());
        l.col.push(1, 1, 1);
        l.uv.push(0, 0);
        l.part.push(3);
      }
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU, b = ((k + 1) / 8) * TAU;
        face(f, [at(a, 22, z), at(b, 22, z), at(b, 7, z + 96), at(a, 7, z + 96)], NONE, 6, [[0, 0], [1, 0], [1, 1], [0, 1]], [at(a, 1, 0), at(b, 1, 0), at(b, 1, 0), at(a, 1, 0)]);
      }
    }
    return { solid: l, flame: f };
  };
  const kinds = [make(false), make(true)];
  const join = (which: 'solid' | 'flame'): THREE.BufferGeometry => {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], pad: number[] = [];
    PADS.forEach((p, i) => {
      const l = kinds[p.big ? 1 : 0][which];
      // (a corner of each toward the nearer end)
      const s = p.y < 0 ? -1 : 1;
      for (let k = 0; k < l.part.length; k++) {
        pos.push(l.pos[k * 3] * s, l.pos[k * 3 + 1] * s, l.pos[k * 3 + 2]);
        nor.push(l.nor[k * 3] * s, l.nor[k * 3 + 1] * s, l.nor[k * 3 + 2]);
        pad.push(p.x, p.y, i, l.part[k]);
      }
      for (const v of l.col) col.push(v);
      for (const v of l.uv) uv.push(v);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(nor, (v) => v * 127), 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (which === 'solid') g.setAttribute('aCol', new THREE.BufferAttribute(Uint8Array.from(col, (v) => Math.sqrt(Math.min(1, v)) * 255), 3, true));
    g.setAttribute('aPad', new THREE.Float32BufferAttribute(pad, 4));
    return g;
  };
  const HOT = `vec3(${PAD_HOT.r.toFixed(3)}, ${PAD_HOT.g.toFixed(3)}, ${PAD_HOT.b.toFixed(3)})`;
  const decl = `attribute vec4 aPad; uniform float uPad[${N}]; uniform float uT;`;
  const live = `float wait = uPad[int(aPad.z + 0.5)]; float on = wait <= 0.0 ? 1.0 : 0.0; float part = aPad.w;`;
  // (without the bloom of normal mode the light is drawn a little fuller, and kept from going yellow)
  const solid = leanMat(
    `${live}
     vec3 q = position, n = normal;
     if (part > 2.5 && part < 3.5) q = q * on + vec3(0.0, 0.0, 168.0 + sin(uT * 2.2 + aPad.z) * 6.0);
     mvPosition = modelViewMatrix * vec4(q + vec3(aPad.xy, 0.0), 1.0);
     vec3 li = mix(uHemiG, uHemiS, 0.5 + 0.5 * n.z) + uKeyC * max(dot(n, uKeyD), 0.0);
     vL = part < 0.5 ? aCol * aCol * li : li;
     vP = part > 2.5 && part < 3.5 ? n : vec3(uv, 0.0);
     vV = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y) * 100.0 - (q + vec3(aPad.xy, 0.0));
     vQ = vec3(part, on, aPad.z * 1.7);`,
    /* glsl */ `uniform float uT; varying vec3 vP, vV, vQ;
     void main(){
       vec3 c = vL;
       if (vQ.x > 0.5) {
         float on = vQ.y, t = uT + vQ.z;
         if (vQ.x < 1.5) {
           // the drum's top: dark steel, a ring of light, a heart that breathes
           float r = length(vP.xy);
           float glow = exp(-r * r * 5.0), ring = smoothstep(0.05, 0.015, abs(r - 0.47));
           float w = bbNoise(vP.xy * 3.0 + vec2(t * 0.7, -t * 0.5));
           c = vec3(0.035, 0.033, 0.036) * vL + on * (${HOT} * vec3(1.0, 0.82, 0.6) * (glow * (0.72 + 0.2 * sin(t * 3.0)) + ring * 1.25 + smoothstep(1.0, 0.3, r) * 0.12 * (0.5 + w)) + vec3(0.9, 0.55, 0.12) * exp(-r * r * 30.0) * 0.7);
         } else if (vQ.x < 2.5) {
           // a tray: hot along its lip, the light rolling in it
           float w = bbNoise(vec2(vP.x * 2.4 - t * 0.9, vP.y * 3.0 + vQ.z));
           float e = max(abs(vP.y - 0.5) * 2.0, vP.x);
           c = vec3(0.03) * vL + on * mix(vec3(0.62, 0.13, 0.006), vec3(1.4, 0.68, 0.1), clamp(e * e * e * 0.8 + (w - 0.5) * 1.1, 0.0, 1.0));
         } else if (vQ.x < 3.5) {
           // the ball: amber glass, light turning in it, bright round its rim, a window's glint on top
           vec3 n = normalize(vP), v = normalize(vV);
           float f = 1.0 - max(dot(n, v), 0.0);
           float w = bbNoise(vec2(atan(n.y, n.x) * 2.5 + t * 0.8 + n.z * 2.4, n.z * 3.4 - t * 0.5));
           float deep = smoothstep(-0.9, 0.8, n.z + (w - 0.5) * 1.3);
           c = mix(vec3(0.3, 0.055, 0.002), vec3(1.05, 0.44, 0.03), deep) + ${HOT} * f * f * 1.5;
           vec3 h = normalize(v + vec3(0.2, 0.1, 0.9));
           float s = max(dot(n, h), 0.0);
           s *= s; s *= s; s *= s; s *= s; s *= s;
           c += vec3(1.0, 0.9, 0.7) * s * 0.9;
         } else {
           // the line of light round its edge, a brighter stretch running round it
           float run = fract(vP.x * 3.0 - t * 0.35);
           c = vec3(0.03) * vL + on * mix(vec3(0.85, 0.24, 0.012), vec3(1.5, 0.78, 0.16), smoothstep(0.7, 1.0, run) * 0.8 + 0.2);
         }
         #ifndef BB_LEAN
         c *= 1.0 + 0.45 * on;
         #endif
       }
       gl_FragColor = vec4(c, 1.0);
       ${LEAN_TAIL}
     }`,
    '',
    { side: THREE.DoubleSide, defines: lean ? { BB_GRADE: '' } : {} },
    { uPad, uT },
  );
  solid.vertexShader = solid.vertexShader.replace('void main(){', `${decl} attribute vec3 aCol; varying vec3 vP, vV, vQ;\nvoid main(){`);
  const a = new THREE.Mesh(join('solid'), solid);
  // (before the pitch: the ground under the plates is never drawn)
  a.renderOrder = lean ? -2.5 : 0;
  if (!lean) a.onBeforeRender = (_r, scene) => leanLight(scene as THREE.Scene);
  const flame = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uPad, uT, uNoise: WORLD_U.uNoise },
    vertexShader: `${decl} varying vec4 vU; varying float vFlash;
      void main(){ ${live}
        // (just taken, it all goes up in one tall flash, as the real one does)
        float since = (aPad.z < 5.5 ? 10.0 : 4.0) - wait, gone = (1.0 - on) * step(0.0, since) * max(0.0, 1.0 - since * 2.6);
        float k0 = max(on, step(0.001, gone));
        vFlash = gone;
        vec4 mv = modelViewMatrix * vec4(position * (0.02 + 0.98 * k0) * vec3(vec2(1.0 - 0.25 * gone), 1.0 + 2.2 * (1.0 - gone) * step(0.001, gone) + 0.8 * gone) + vec3(aPad.xy, 0.0), 1.0);
        float k = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz)));
        vU = vec4(uv, part > 5.5 ? 2.0 + k : 0.0, k0 * (aPad.z + 1.0));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform sampler2D uNoise; varying vec4 vU; varying float vFlash;
      void main(){
        float h = vU.y, k;
        if (vU.w < 0.5) discard;
        if (vU.z > 1.5) k = (vU.z - 2.0) * (vU.z - 2.0) * (0.75 - 0.3 * h);
        else {
          // thin flame: licks climbing, torn off toward the top
          vec3 n = texture2D(uNoise, vec2(vU.x * 0.16 + vU.w * 0.13, h * 0.05 - uT * 0.05)).rgb;
          float lick = smoothstep(h * 0.75, h * 0.75 + 0.42, n.r * 0.65 + n.g * 0.5);
          k = (1.0 - h) * (1.0 - h) * (0.2 + 0.85 * lick) + 0.05 * (1.0 - h);
        }
        if (vFlash > 0.0) k *= 2.6 * vFlash;
        gl_FragColor = vec4(mix(vec3(1.0, 0.27, 0.01), vec3(1.0, 0.55, 0.08), k) * k * ${lean ? '0.8' : '1.0'}, 1.0);
      }`,
  });
  const b = new THREE.Mesh(join('flame'), flame);
  b.renderOrder = 8;
  // a few sparks climbing off each
  const pos: number[] = [], seed: number[] = [];
  PADS.forEach((p, k) => {
    for (let i = 0; i < (p.big ? 14 : 5) * (lean ? 1 : 1.6); i++) {
      const t = Math.random() * TAU, r = (p.big ? 90 : 48) * Math.sqrt(Math.random());
      pos.push(p.x + Math.cos(t) * r, p.y + Math.sin(t) * r, 0);
      seed.push(Math.random(), p.big ? 1 : 0, k);
    }
  });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT, uPad },
    vertexShader: `attribute vec3 seed; uniform float uT; uniform float uPad[${N}]; varying float vA;
      void main(){ float h = seed.y > 0.5 ? 300.0 : 120.0; float ph = fract(uT * (seed.y > 0.5 ? 0.45 : 0.7) + seed.x);
        vec3 p = position; p.z = 8.0 + ph * h; p.xy += vec2(sin(uT * 2.0 + seed.x * 30.0), cos(uT * 1.7 + seed.x * 20.0)) * 6.0;
        vA = (1.0 - ph) * smoothstep(0.0, 0.08, ph) * (uPad[int(seed.z + 0.5)] <= 0.0 ? 1.0 : 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((seed.y > 0.5 ? 0.07 : 0.045) * 650.0 / max(0.5, -mv.z), 1.0, 22.0); }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(${HOT} * 1.4 * smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA, 1.0); }`,
  }));
  sparks.renderOrder = 9;
  for (const o of [a, b, sparks]) {
    o.frustumCulled = false;
    group.add(o);
  }
  return {
    group,
    update(t, padT) {
      uT.value = t % 1000;
      for (let i = 0; i < N; i++) uPad.value[i] = padT[i];
    },
  };
}

export type BoardItem = [string, string][];

/** every LED board round the bowl shows the same thing: one canvas, uploaded once when it changes (each
 * board's texture is a clone sharing it, with its own repeat) */
const boardTexs: THREE.Texture[] = [];
let boardSay: (items: BoardItem[]) => void = () => {};
let boardSource: THREE.CanvasTexture | null = null;
function ledBoard(): THREE.CanvasTexture {
  if (boardSource) return boardSource;
  // (one canvas, one texture: drawn again when what the boards say changes: the game's own news, or
  // the arena's standing words until there is some)
  // (Chromebook mode: the canvas at half the sharpness: a quarter of the upload when the news changes)
  const BS = chromebook() ? 1 : 2;
  const c = document.createElement('canvas');
  c.width = 4096 * BS;
  c.height = 64 * BS;
  const CW = 4096;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.scale(BS, BS);
  const board = (items: BoardItem[]) => {
    x.fillStyle = '#05060a';
    x.fillRect(0, 0, CW, 64);
    x.font = 'italic 900 40px "Titillium Web", Arial, sans-serif';
    x.textBaseline = 'middle';
    const width = (it: BoardItem) => it.reduce((a, [t]) => a + x.measureText(t).width, 0);
    let px = 20;
    let k = 0;
    // round and round the list till the board's full (no item cut at the seam)
    while (items.length && k < 200) {
      const it = items[k % items.length];
      if (px + width(it) > CW - 20) break;
      for (const [t, col] of it) {
        x.fillStyle = col;
        x.fillText(t, px, 34);
        px += x.measureText(t).width;
      }
      px += 110;
      // between items: a diamond
      if (px - 55 < CW - 20) {
        x.fillStyle = '#3a4258';
        x.beginPath();
        x.moveTo(px - 55, 22);
        x.lineTo(px - 45, 32);
        x.lineTo(px - 55, 42);
        x.lineTo(px - 65, 32);
        x.closePath();
        x.fill();
      }
      k++;
    }
  };
  const W = '#e8f0ff', B = '#3d8bff', O = '#ff8a2a';
  const standing: BoardItem[] = [[['BOOSTBALL', W]], [['ROCKET-POWERED CAR SOCCER', B]], [['BLUE', B], [' VS ', W], ['ORANGE', O]]];
  let live: BoardItem[] = [];
  let key = '';
  const redraw = () => {
    const k = JSON.stringify(live);
    if (k === key) return false;
    key = k;
    board(live.length ? live : standing);
    return true;
  };
  redraw();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const bump = () => {
    for (const x of boardTexs) x.needsUpdate = true;
  };
  boardSay = (items) => {
    live = items;
    if (redraw()) bump();
  };
  boardSource = t;
  return t;
}

function ledMaterial(uT: { value: number }, uEx: { value: number }, h: number): THREE.MeshBasicMaterial {
  const t = ledBoard().clone();
  boardTexs.push(t);
  const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.6, 1.6, 1.6), side: THREE.DoubleSide });
  /** what the boards say (the game's news); empty: the standing words */
  m.userData.say = (items: BoardItem[]) => boardSay(items);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uT;
    sh.uniforms.uEx = uEx;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vLed;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x += uTime * 0.02;\nvLed = vec3(uv, position.y);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uEx;\nvarying vec3 vLed;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        float u = vLed.x * ${(120 / h).toFixed(4)};
        float v = vLed.y;
        vec3 team = mix(vec3(0.15, 0.45, 1.6), vec3(1.7, 0.6, 0.12), smoothstep(-300.0, 300.0, vLed.z));
        // chevrons pointing along the board, sweeping away from each team's end
        float chev = step(0.55, fract((u + abs(v - 0.5) * 260.0) / 520.0 - uTime * 1.6 * sign(vLed.z + 0.01)));
        vec3 chevC = team * (0.12 + 1.4 * chev);
        // a gold chase: bright bands running round the bowl over a dim glow
        float band = pow(max(0.0, sin(u / 2200.0 * 6.28318 - uTime * 5.0)), 18.0);
        vec3 chaseC = vec3(1.9, 1.3, 0.45) * 1.6 * band + team * 0.06;
        float cyc = mod(uTime, 36.0);
        float mChev = smoothstep(16.0, 17.0, cyc) * (1.0 - smoothstep(24.0, 25.0, cyc));
        float mChase = smoothstep(25.0, 26.0, cyc) * (1.0 - smoothstep(34.0, 35.0, cyc));
        vec3 c = diffuseColor.rgb;
        c = mix(c, chevC, mChev);
        c = mix(c, chaseC, mChase);
        // a goal: the whole ring strobes
        float strobe = step(0.5, fract(uTime * 5.0 + u / 4000.0));
        c = mix(c, team * (0.4 + 1.6 * strobe) + vec3(0.6) * strobe, smoothstep(0.35, 0.7, uEx));
        diffuseColor.rgb = c;
      }`,
    );
  };
  m.customProgramCacheKey = () => 'bbled2' + h;
  // UVs are in cm along the bowl: scale them into board widths (a taller board, bigger letters)
  // (negative: the bowl's arc length runs right to left seen from the pitch)
  m.map!.repeat.set(-120 / (9000 * h) / 2, 1);
  return m;
}

/** a floodlight's shaft through the air: brightest at the lamp, soft at its edges (facing ratio),
 * gone before the pitch, with dust drifting through it. uK is how much shows (night most) */
function beamMaterial(k: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { uK: { value: k }, uT: { value: 0 } },
    vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ vT = uv.y; vN = normalize(normalMatrix*normal); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vec4 mv = viewMatrix*w; vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uK; uniform float uT; varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      float bh(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float bn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(bh(i), bh(i+vec3(1,0,0)), f.x), mix(bh(i+vec3(0,1,0)), bh(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(bh(i+vec3(0,0,1)), bh(i+vec3(1,0,1)), f.x), mix(bh(i+vec3(0,1,1)), bh(i+vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float f = pow(min(abs(dot(normalize(vN), normalize(vV))), 1.0), 2.2);
        float along = pow(clamp(vT, 0.0, 1.0), 1.3);
        // dust and drifting haze in the light
        vec3 q = vW * 0.12 + vec3(uT * 0.05, uT * 0.02, -uT * 0.03);
        float dust = 0.55 + 0.45 * bn(q) + 0.25 * bn(q * 3.1 + 7.0);
        float a = f * along * dust * uK;
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * a, a);
      }`,
  });
}

/** the scoreboards' picture (score, clock, GOAL!), drawn on a canvas; the worlds hang the boards */
function screens(): { tex: THREE.Texture; draw: (s: [number, number], clock: string, t: number, excite: number) => void } {
  // (Chromebook mode: the canvas at half size and no mipmaps: the clock re-uploads it every second,
  // and a full-size upload was a visible hitch on a small GPU)
  const lean = chromebook();
  const SS = lean ? 0.5 : 1;
  const c = document.createElement('canvas');
  c.width = 1024 * SS;
  c.height = 384 * SS;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.scale(SS, SS);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = lean ? 1 : 8;
  if (lean) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  let last = '';
  let prevSc = '';
  let goalT = -99;
  let goalSide = 0;
  const draw = (sc: [number, number], clock: string, t: number, excite: number) => {
    // a goal: the screens flash GOAL! in the scorer's colours for a few seconds
    const sk = `${sc[0]}-${sc[1]}`;
    if (prevSc && sk !== prevSc) {
      goalT = t;
      goalSide = sc[1] > Number(prevSc.split('-')[1]) ? 1 : 0;
    }
    prevSc = sk;
    const flashing = t - goalT < 4.5 && excite > 0.2;
    const key = flashing ? `goal-${Math.floor((t - goalT) * 4)}` : `${sk}-${clock}`;
    if (key === last) return;
    last = key;
    if (flashing) {
      const on = Math.floor((t - goalT) * 4) % 2 === 0;
      x.fillStyle = goalSide ? (on ? '#ff7a10' : '#3a1404') : on ? '#1f6bff' : '#061636';
      x.fillRect(0, 0, 1024, 384);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = on ? '#fff' : goalSide ? '#ffb070' : '#8fb8ff';
      x.font = 'italic 900 230px "Titillium Web", Arial, sans-serif';
      x.fillText('GOAL!', 512, 205);
      tex.needsUpdate = true;
      return;
    }
    x.fillStyle = '#05070c';
    x.fillRect(0, 0, 1024, 384);
    const grd = x.createLinearGradient(0, 0, 1024, 0);
    grd.addColorStop(0, '#0d3ea8');
    grd.addColorStop(0.42, '#0a1530');
    grd.addColorStop(0.58, '#301606');
    grd.addColorStop(1, '#b8500c');
    x.fillStyle = grd;
    x.fillRect(0, 0, 1024, 384);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff';
    x.font = 'italic 900 210px "Titillium Web", Arial, sans-serif';
    x.fillText(String(sc[0]), 170, 200);
    x.fillText(String(sc[1]), 854, 200);
    x.font = '700 120px "Titillium Web", Arial, sans-serif';
    x.fillText(clock, 512, 210);
    x.font = 'italic 900 40px "Titillium Web", Arial, sans-serif';
    x.fillStyle = 'rgba(255,255,255,0.7)';
    x.fillText('BOOSTBALL', 512, 70);
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

/** the centre logo on the pitch */
function centreLogo(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, 1024, 1024);
  x.translate(512, 512);
  x.strokeStyle = 'rgba(235,245,255,0.75)';
  x.lineWidth = 16;
  x.beginPath();
  x.arc(0, 0, 330, 0, Math.PI * 2);
  x.stroke();
  x.font = 'italic 900 150px "Titillium Web", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = 'rgba(235,245,255,0.82)';
  x.fillText('BOOST', 0, -50);
  x.fillText('BALL', 0, 90);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1150, 1150), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.06 }));
  // (Chromebook mode: paint lit as the flat ground is, not the full shader for two triangles)
  if (chromebook()) m.material = leanMat('', `uniform sampler2D uLogo; void main(){ vec4 t = texture2D(uLogo, vBB); gl_FragColor = vec4(t.rgb * (uFlat * 0.95 + 0.06), t.a * 0.55); ${LEAN_TAIL} }`, '', { transparent: true, depthWrite: false }, { uLogo: { value: t } }) as unknown as THREE.MeshStandardMaterial;
  m.position.z = 1.5;
  m.rotation.z = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

/** snow falling: two layers of flakes. One rides with the camera, a box of air some 30 m
 * across wrapped round it (so it's always snowing right in front of the lens: big soft flakes close
 * in, drifting past, streaming by when the car's quick); the other fills the whole bowl, so the far
 * trees and the peaks are seen through it. Each flake falls, flutters, and is carried on the wind
 * and its gusts; all of it in the vertex shader. Lit as the sky lights them, by the floodlights at
 * night (they glitter in the beams). */
function snowfall(uT: { value: number }, lean: boolean): THREE.Group {
  const grp = new THREE.Group();
  const uCam = { value: new THREE.Vector3() };
  const uH = { value: 900 };
  const uAmt = { value: 1 };
  const uWindK = { value: 1 };
  const uBig = { value: 0 };
  const layers: THREE.Points[] = [];
  grp.userData.set = (amt: number, wind: number) => {
    uAmt.value = amt;
    uWindK.value = wind;
    // (only as many flakes drawn as the weather calls for: the seeds run in order, so the first
    // amt of them are the ones that fall)
    // (each layer holds twice the flakes a normal snowfall draws: a blizzard (amt 2) draws them all)
    for (const l of layers) l.geometry.setDrawRange(0, Math.ceil((l.geometry.attributes.seed as THREE.BufferAttribute).count * 0.5 * Math.min(2, amt)));
    uBig.value = amt > 1 ? 1 : 0;
  };
  const layer = (n: number, box: [number, number, number], size: [number, number], near: boolean) => {
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = Math.random();
      pos[i * 3 + 1] = Math.random();
      pos[i * 3 + 2] = Math.random();
      seed[i] = ((i % (n / 2)) + Math.random()) / (n / 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const B = `vec3(${box.map((v) => v.toFixed(1)).join(', ')})`;
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: uT, uDayS: uDay, uCam, uH, uAmt, uWindK, uBig },
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime; uniform vec3 uCam; uniform float uH; uniform float uAmt; uniform float uWindK; uniform float uBig;
        varying float vA; varying float vS;
        void main(){
          vec3 B = ${B};
          if (seed > uAmt) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; vS = 0.0; return; }
          // fall, flutter, the wind and its gusts (sim cm, z up)
          float fall = 85.0 + seed * 70.0;
          float gust = 0.5 + 0.5 * sin(uTime * 0.37 + position.x * 2.0) * sin(uTime * 0.23 + 1.3);
          vec3 drift = vec3(vec2(0.85, 0.5) * (40.0 + 110.0 * gust) * uWindK * uTime, -fall * mix(1.0, 1.6, uWindK - 1.0) * uTime);
          drift.xy += vec2(sin(uTime * (0.7 + seed * 1.1) + seed * 40.0), cos(uTime * (0.6 + seed * 0.9) + seed * 17.0)) * (18.0 + 30.0 * seed);
          ${near
            ? '/* wrapped round the camera: always a full box of air in front of it */ vec3 p = uCam + (fract(position + drift / B - uCam / B) - 0.5) * B;'
            : '/* over the whole bowl, from the pitch to well over the stands */ vec3 p = vec3((fract(position.xy + drift.xy / B.xy) - 0.5) * B.xy, fract(position.z + drift.z / B.z) * B.z);'}
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(-mv.z, 0.05);
          // (a blizzard's flakes clump and blur past: bigger)
          float px = (${size[0].toFixed(2)} + seed * ${(size[1] - size[0]).toFixed(2)}) * (1.0 + uBig * 0.3) * projectionMatrix[1][1] * uH / d;
          // (Chromebook mode: the biggest flakes, the ones right by the lens, capped smaller: a flake's
          // cost is its area, and those few big ones were most of the snow's pixels)
          gl_PointSize = clamp(px, 1.0, ${lean ? '12.0' : '26.0'});
          // (a flake smaller than a pixel is drawn as one, fainter; very near the lens they fade out)
          vA = min(1.0, px * px) * smoothstep(0.25, 1.2, d) ${near ? '* (1.0 - smoothstep(9.0, 15.0, d))' : '* smoothstep(11.0, 16.0, d) * smoothstep(0.0, 200.0, p.z)'};
          vS = seed;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDayS; uniform float uTime;
        varying float vA; varying float vS;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float a = (1.0 - smoothstep(0.35, 1.0, d)) * vA * 0.85;
          // white by day; cool and glinting in the floodlights at night
          vec3 c = mix(vec3(0.75, 0.8, 0.92), vec3(0.98, 0.99, 1.0), uDayS);
          c *= 1.0 + (1.0 - uDayS) * 0.6 * step(0.9, fract(vS * 13.0 + uTime * 0.7));
          gl_FragColor = vec4(c, a);
        }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 6;
    layers.push(pts);
    return pts;
  };
  const near = layer(lean ? 5000 : 26000, [3200, 3200, 2200], [0.03, 0.06], true);
  const far = layer(lean ? 6000 : 52000, [15000, 18000, 4800], [0.07, 0.11], false);
  grp.add(far, near);
  const vs = new THREE.Vector2();
  near.onBeforeRender = (rd, _s, cam) => {
    // (the camera in the sim's frame: cm, z up)
    uCam.value.set(cam.position.x * 100, -cam.position.z * 100, cam.position.y * 100);
    uH.value = rd.getDrawingBufferSize(vs).y * 0.5;
  };
  return grp;
}

/** the LED ribbon round the foot of the glass, facing the pitch (none across the goals' mouths, nor
 * where the city's goal armour stands: past the stretch `clear` cm either side of each goal) */
function ribbon(uT: { value: number }, uEx: { value: number }, z0: number, lh: number, clear: number): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } {
  const { p: per, len } = perimeter(6, chromebook() ? 500 : 250);
  const W = per.length;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= 1; j++)
    for (let i = 0; i < W; i++) {
      const [x, y, nx, ny] = per[i];
      pos.push(x + nx * (R + 6), y + ny * (R + 6), z0 + j * lh);
      uv.push(len[i], j);
    }
  const out = (i: number) => Math.abs(pos[i * 3 + 1]) > ARENA.Y - 400 && Math.abs(pos[i * 3]) < clear;
  for (let i = 0; i < W - 1; i++) if (!out(i) && !out(i + 1)) idx.push(i, i + 1, i + W, i + 1, i + W + 1, i + W);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mat = ledMaterial(uT, uEx, lh);
  // (seen from the pitch only: from a camera out past the glass it isn't there, like the walls)
  mat.side = THREE.BackSide;
  return { mesh: new THREE.Mesh(g, mat), mat };
}

/**
 * The city's goal armour: a curved wall of LED panels standing round each goal just outside the glass,
 * highest over the crossbar and sweeping down round the corners to nothing along the sides. Chevrons
 * run across it toward the goal, the team's score is up over the crossbar, a bright edge runs along its
 * top. One-way like the rest of the walls: from a camera out past it, it isn't there.
 */
function armour(side: 1 | -1, team: THREE.Color, uT: { value: number }, uEx: { value: number }): { mesh: THREE.Mesh; score: (n: number) => void } {
  const { p: per, len } = perimeter(4, 160);
  const n = per.length - 1;
  const total = len[n];
  const o = R + 4;
  // (the arc length where this goal's centre line crosses the wall)
  let c0 = 0;
  for (let i = 0; i < n; i++) {
    const ya = per[i][1], xa = per[i][0] + per[i][2] * o, xb = per[i + 1][0] + per[i + 1][2] * o;
    if (Math.sign(ya) === side && Math.abs(per[i][3]) > 0.99 && xa * xb <= 0 && xa !== xb) c0 = len[i] + ((len[i + 1] - len[i]) * xa) / (xa - xb);
  }
  const REACH = 6400;
  const cols: { x: number; y: number; nx: number; ny: number; u: number }[] = [];
  for (let i = 0; i < n; i++) {
    let u = len[i] - c0;
    if (u > total / 2) u -= total;
    if (u < -total / 2) u += total;
    if (Math.abs(u) <= REACH) cols.push({ x: per[i][0] + per[i][2] * o, y: per[i][1] + per[i][3] * o, nx: per[i][2], ny: per[i][3], u });
  }
  cols.sort((a, b) => a.u - b.u);
  // the outline of its top: a flat crown over the goal, a step down, a long sweep round the corner
  const top = (u: number) => {
    const a = Math.abs(u);
    const ease = (x: number) => x * x * (3 - 2 * x);
    if (a < 1500) return 1420;
    if (a < 2100) return 1420 - 260 * ease((a - 1500) / 600);
    if (a < 3900) return 1160 - 60 * ((a - 2100) / 1800);
    return 1100 - 740 * ease(Math.min(1, (a - 3900) / 2450));
  };
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], tz: number[] = [], idx: number[] = [];
  for (const c of cols)
    for (const k of [0, 1]) {
      const T = top(c.u);
      pos.push(c.x, c.y, k ? T : 345);
      nrm.push(-c.nx, -c.ny, 0);
      uv.push(c.u, k ? T : 345);
      tz.push(T);
    }
  for (let i = 0; i < cols.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTop', new THREE.Float32BufferAttribute(tz, 1));
  g.setIndex(idx);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const tex = new THREE.CanvasTexture(c);
  let shown = -1;
  const score = (v: number) => {
    if (v === shown) return;
    shown = v;
    x.fillStyle = '#000';
    x.fillRect(0, 0, 512, 128);
    x.fillStyle = '#fff';
    x.font = '800 92px "Barlow Condensed", "Titillium Web", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(v), 256, 68);
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const cx = 256 + s * (118 + k * 46);
        x.beginPath();
        x.moveTo(cx + s * 16, 30);
        x.lineTo(cx - s * 12, 64);
        x.lineTo(cx + s * 16, 98);
        x.lineTo(cx + s * 32, 98);
        x.lineTo(cx + s * 4, 64);
        x.lineTo(cx + s * 32, 30);
        x.fill();
      }
    tex.needsUpdate = true;
  };
  score(0);
  const lean = chromebook();
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: lean ? { BB_GRADE: '' } : {},
    // (Chromebook mode: a deeper colour, or without the bloom the orange comes out yellow)
    uniforms: { uTime: uT, uEx, uTeam: { value: lean ? team.clone().multiply(new THREE.Color(0.8, 0.42, 0.8)) : team.clone() }, uScoreT: { value: tex }, uGr: GRADE_U },
    vertexShader: `attribute float aTop; varying vec2 vB; varying float vTop; varying vec3 vN; varying vec3 vV; varying vec3 vS;
      void main(){ vB = uv; vTop = aTop; vS = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uEx; uniform vec3 uTeam; uniform sampler2D uScoreT;
      varying vec2 vB; varying float vTop; varying vec3 vN; varying vec3 vV; varying vec3 vS;
      void main(){
        // (one-way: gone from behind)
        if (dot(vN, vV) < 0.0) discard;
        float a = abs(vB.x), z = vB.y;
        // (clear of the goal's frame)
        if (a < ${(ARENA.GOAL_W + SHAPE.BEVEL + 26).toFixed(1)} && z < ${(ARENA.GOAL_H + SHAPE.BEVEL + 26).toFixed(1)}) discard;
        float fw = max(fwidth(vB.x), fwidth(z)) + 0.01;
        float up = vTop - z;
        // the panels: leaning joints every 5 m or so, dark metal between
        float slant = a + (z - 345.0) * 0.45;
        float pj = abs(fract(slant / 900.0) - 0.5) * 900.0;
        float joint = smoothstep(438.0 - fw, 442.0, pj);
        float rim = min(min(up, z - 345.0), 450.0 - pj);
        float face = smoothstep(26.0, 26.0 + fw, rim);
        // the lights: a grid of diodes, chevrons marching at the goal
        vec2 d = vec2(vB.x, z) / 24.0;
        float dot_ = mix(1.25 * smoothstep(0.5, 0.28, length(fract(d) - 0.5)), 0.6, smoothstep(0.25, 0.8, fw / 24.0));
        float zq = (floor(d.y) + 0.5) * 24.0, aq = (floor(a / 24.0) + 0.5) * 24.0;
        float ch = fract((aq - abs(zq - 760.0) * 0.9) / 620.0 + uTime * 0.55);
        float chev = step(0.52, ch);
        float sweep = 0.35 + 0.65 * smoothstep(0.52, 1.0, ch);
        vec3 deep = uTeam * uTeam * 0.22 + uTeam * 0.05;
        vec3 c = deep + uTeam * chev * sweep * (0.75 + 0.25 * sin(uTime * 2.0));
        // the score over the crossbar
        vec2 s = vec2((vB.x * ${(-side).toFixed(1)}) / 1900.0 + 0.5, (z - 800.0) / 475.0);
        float board = step(0.0, s.x) * step(s.x, 1.0) * step(0.0, s.y) * step(s.y, 1.0);
        float ink = texture2D(uScoreT, s).r * board;
        c = mix(c, deep * 0.35, step(a, 1010.0) * step(770.0, z));
        c = mix(c, mix(uTeam, vec3(1.0), 0.55) * 1.7, ink);
        // a goal: the whole wall strobes
        float st = step(0.5, fract(uTime * 5.0 - a / 2600.0));
        c = mix(c, mix(uTeam, vec3(1.0), 0.1) * (0.2 + 0.95 * st), smoothstep(0.35, 0.7, uEx) * (1.0 - ink));
        c *= dot_ * 1.7;
        vec3 frame = vec3(0.022, 0.025, 0.035) * (1.0 + 1.6 * smoothstep(26.0, 0.0, rim));
        c = mix(frame, c, face * (1.0 - joint));
        // the bright edge along its top and foot
        c += uTeam * 3.4 * (smoothstep(11.0 + fw, 11.0, abs(up - 11.0)) + 0.5 * smoothstep(5.0 + fw, 5.0, abs(z - 352.0)));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { mesh: new THREE.Mesh(g, mat), score };
}

/** the floodlights' shafts, from each mast's lamps toward the middle */
function shafts(from: THREE.Vector3[]): { group: THREE.Group; mat: THREE.ShaderMaterial } {
  const group = new THREE.Group();
  const mat = beamMaterial(0.04);
  const cones = from.map((p) => {
    const q = p.clone().multiplyScalar(100);
    const L = q.length() * 0.8;
    const c = new THREE.ConeGeometry(1500, L, 24, 1, true);
    c.translate(0, -L / 2, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), q.clone().multiplyScalar(-1).normalize()));
    return c.translate(q.x, q.y, q.z);
  });
  const g = cones.length ? mergeGeometries(cones) : null;
  if (g) {
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 8;
    group.add(m);
  }
  return { group, mat };
}

export function buildArena(): ArenaView {
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2;
  root.scale.setScalar(0.01);
  const uT = { value: 0 };
  const uEx = { value: 0 };
  const lean = chromebook();
  const field = pitch();
  root.add(field);
  const turf = grass();
  root.add(turf.group);
  const logo = centreLogo();
  // (named: the menus' showroom hides it under the turntable)
  logo.name = 'centreLogo';
  root.add(logo);
  const sh = shell();
  root.add(sh);
  const goals = { [-1]: goal(-1, BLUE), [1]: goal(1, ORANGE) } as Record<number, THREE.Group>;
  if (lean) leanGoals(goals[-1], goals[1]);
  root.add(goals[-1], goals[1]);
  // which net last took a goal, and when
  let lastScore: [number, number] | null = null;
  let flashSide = 0, flashT = -99, flashCol: THREE.Color | null = null;
  // Heatseeker: the net the ball is after, how hot, and each net's eased glow
  let heatDir = 0, heatHot = 0;
  const heatK: Record<number, number> = { [-1]: 0, [1]: 0 };
  const pd = boostPads();
  root.add(pd.group);
  const scr = screens();
  setScreenTexture(scr.tex);
  // the boards round the glass: all the way round in the park, up to the goal armour in the city (none at the temple)
  const mouth = ARENA.GOAL_W + SHAPE.BEVEL + FRAME_W - 4;
  const boards: Record<MapId, { group: THREE.Group; leds: THREE.Material[] }> = { park: { group: new THREE.Group(), leds: [] }, tokyo: { group: new THREE.Group(), leds: [] }, miami: { group: new THREE.Group(), leds: [] }, temple: { group: new THREE.Group(), leds: [] }, coliseum: { group: new THREE.Group(), leds: [] }, jungle: { group: new THREE.Group(), leds: [] }, reef: { group: new THREE.Group(), leds: [] } };
  for (const [id, clear] of [['park', mouth], ['tokyo', 4400], ['miami', 4400], ['jungle', 4400], ['reef', mouth]] as [MapId, number][]) {
    const b = ribbon(uT, uEx, 345, 104, clear);
    boards[id].group.add(b.mesh);
    boards[id].leds.push(b.mat);
    root.add(boards[id].group);
  }
  const guard = [armour(-1, BLUE, uT, uEx), armour(1, ORANGE, uT, uEx)];
  for (const a of guard) boards.tokyo.group.add(a.mesh);
  // the jungle temple's walls and the island's painted boards, either side of the goals
  {
    const { p, len } = perimeter(4, 160), u = { uTime: uT, uEx, uDay, uFrost: TH.uFrost, uNoise: TH.uNoise, uRoad: TH.uRoad, uGr: GRADE_U };
    for (const id of ['jungle', 'miami'] as const)
      boards[id].group.add(goalWalls(id, BLUE, ORANGE, p, len, R + 4, mouth, u, lean));
  }
  // the world beyond the walls: built on first use, then only shown or hidden
  const worlds = new Map<MapId, { view: WorldView; far: SurroundView | null; show: Spectacle | null; beams: ReturnType<typeof shafts> }>();
  let hidden: [THREE.Object3D, boolean][] | null = null;
  const shellT = sh.userData.uT as { value: number };
  const snow = snowfall(uT, lean);
  snow.visible = false;
  root.add(snow);
  const rain = rainfall(uT, lean);
  rain.group.visible = false;
  root.add(rain.group);
  leanLit(root);
  let curMap: MapLook = MAPS.park;
  let curTime: TimeLook = TIMES.day;
  let boardNow: BoardItem[] = [];
  let settled = false, work = 0;
  const ease = () => {
    const mv = lean ? worlds.get(curMap.id)?.view.group.getObjectByName('movers') : null;
    if (mv) for (const o of mv.children) o.visible = work < (o.userData.grand ? 2 : 1);
  };
  const wx = { amt: 0, storm: 0 };
  const beam = () => worlds.get(curMap.id)?.beams;
  const view: ArenaView = {
    root,
    light: {
      rest: [
        uDay,
        TH.uWet,
        ...WORLD_LIGHT,
        ...FAR_LIGHT,
        { get: () => (beam()?.group.visible ? beam()!.mat.uniforms.uK.value : 0), set: (v) => {
          const b = beam();
          if (!b) return;
          b.group.visible = v > 0.003 && !lean;
          b.mat.uniforms.uK.value = v;
        } },
        { get: () => wx.amt, set: (v) => void (wx.amt = v) },
        { get: () => wx.storm, set: (v) => {
          wx.storm = v;
          rain.group.visible = wx.amt > 0.012;
          if (rain.group.visible) rain.set(wx.amt, v);
        } },
      ],
      sun: [...WORLD_SUN, ...FAR_SUN, { get: () => TH.uSunSh.value.w, set: (v) => void (TH.uSunSh.value.w = v) }],
    },
    relight([kx, ky, kz], shade, t) {
      curTime = t;
      const h = Math.hypot(kx, kz) || 1, v = TH.uSunSh.value;
      v.set(kx / h, -kz / h, Math.max(0.01, ky) / h, v.w);
      worlds.get(curMap.id)?.view.relight([kx, ky, kz], shade);
    },
    setWork(k) {
      work = k;
      ease();
    },
    see: (c) => worlds.get(curMap.id)?.view.see(c),
    movers: [],
    mirrorHides: [field, turf.group, logo, sh, snow, rain.group],
    setDay(day) {
      view.setLook(day ? TIMES.day : TIMES.night, curMap);
    },
    setQuality(q) {
      turf.setQuality(q);
    },
    setLook(t, map) {
      curMap = map;
      turf.setOn(map.theme.pattern < 4.5 && !lean);
      curTime = t;
      uDay.value = t.day;
      const th = map.theme;
      TH.uPitchA.value.setRGB(...th.pitchA);
      TH.uPitchB.value.setRGB(...th.pitchB);
      TH.uPattern.value = th.pattern;
      TH.uLine.value.setRGB(...th.line);
      TH.uLineGlow.value = th.lineGlow;
      TH.uWall.value.setRGB(...th.wall);
      TH.uGlass.value.setRGB(...th.glass);
      TH.uSeat.value.setRGB(...th.seat);
      TH.uFrost.value = th.frost;
      TH.uTrim.value.setRGB(...th.trim);
      TH.uCityK.value = map.city ? 1 : 0;
      useFloor(map.id);
      // (the temple and the coliseum have their own seals there)
      logo.visible = !map.seal;
      {
        // (the key light's direction in three's frame → the sim's: x, −z, y)
        const [kx, ky, kz] = t.keyDir;
        const h = Math.hypot(kx, kz) || 1;
          // (no sun's shadow under the grey of rain or a storm; a castle or a cliff in front of a low sun would
        // put the whole pitch in the dark, so theirs is light)
        const k = (map.city || map.id === 'reef') || t.disc <= 0 ? 0 : t.id === 'morning' ? 0.8 : t.id === 'sunset' ? (map.id === 'park' ? 0.62 : 0.24) : t.id === 'day' ? 0.85 : 0;
        // (fog: hardly a shadow gets through it)
        TH.uSunSh.value.set(kx / h, -kz / h, Math.max(0.01, ky) / h, t.wx === 'fog' ? k * 0.2 : k);
      }
      for (const [id, b] of Object.entries(boards)) b.group.visible = id === map.id;
      for (const l of boards[map.id].leds) l.userData.say(boardNow);
      for (const [id, w] of worlds) for (const g of [w.view.group, w.far?.group, w.show?.group, w.beams.group]) if (g) g.visible = id === map.id;
      let w = worlds.get(map.id);
      if (!w) {
        const v = buildWorld(map.id);
        const gr = v.group.getObjectByName('ground');
        if (gr) view.mirrorHides.push(gr);
        const mv = v.group.getObjectByName('movers');
        if (mv) view.movers.push(mv);
        w = { view: v, far: buildSurround(map, lean), show: lean ? null : buildSpectacle(map), beams: shafts(v.beams) };
        worlds.set(map.id, w);
        for (const g of [v.group, w.far?.group, w.show?.group, w.beams.group]) if (g) root.add(g);
      }
      settled = false;
      ease();
      w.view.setLook(t, map);
      w.far?.setLook(t, t.keyDir);
      // (the floodlights' beams stand out in thick air: solid shafts in fog, bright in the rain;
      // Chromebook mode: none, a lot of see-through overdraw for an integrated GPU)
      w.beams.group.visible = t.floods && !lean;
      w.beams.mat.uniforms.uK.value = (0.06 + 0.5 * (1 - t.day)) * (map.city ? 0.5 : 1) * (({ fog: 1.8, blizzard: 1.6, storm: 1.45, rain: 1.3, snow: 1.2, cloudy: 1.05 } as Record<string, number>)[t.wx ?? ''] ?? 1);
      // the weather: snow (a blizzard's driven sideways on a gale), or rain
      const frosty = map.theme.frost > 0.5;
      snow.visible = frosty;
      const gale = t.wx === 'blizzard';
      (snow.userData.set as (a: number, w: number) => void)(gale ? 1.5 : 0.8, gale ? 2.2 : 0.9);
      const wet = !frosty && (t.wx === 'rain' || t.wx === 'storm');
      rain.group.visible = wet;
      wx.amt = !wet ? 0 : t.wx === 'storm' ? 0.8 : 0.45;
      wx.storm = wet && t.wx === 'storm' ? 1 : 0;
      rain.set(t.wx === 'storm' ? 0.8 : 0.45, wx.storm);
      TH.uWet.value = !wet ? 0 : t.wx === 'storm' ? 1 : 0.8;
    },
    bake(r) {
      worlds.get(curMap.id)?.view.bake(r);
    },
    flash(k) {
      rain.uFlash.value = k;
    },
    heatTarget(dir, k) {
      heatDir = dir;
      heatHot = dir ? 0.6 + 0.4 * k : 0;
    },
    showroom(on) {
      settled = false;
      // (the pitch and the world round it stay; the walls, goals and pads go, then come back as they were)
      const bowl: THREE.Object3D[] = [sh, goals[-1], goals[1], pd.group, snow, rain.group, ...Object.values(boards).map((b) => b.group), ...[...worlds.values()].map((w) => w.beams.group)];
      if (on) {
        if (!hidden) hidden = bowl.map((o) => [o, o.visible] as [THREE.Object3D, boolean]);
        for (const o of bowl) o.visible = false;
      } else if (hidden) {
        for (const [o, v] of hidden) o.visible = v;
        hidden = null;
        // (the look may have changed while the showroom was up, a lobby's arena or weather say:
        // what's shown is put right for the one that's on now)
        view.setLook(curTime, curMap);
      }
    },
    banner(items) {
      boardNow = items;
      for (const b of Object.values(boards)) for (const l of b.leds) l.userData.say(items);
    },
    update(t, padT, excite, score, clock) {
      uT.value = t;
      TH.uClock.value = t;
      const w = worlds.get(curMap.id);
      const fresh = t - flashT < 4.5 && flashSide ? -flashSide : 0;
      w?.view.update(t, excite, fresh);
      w?.show?.update(t, curTime.day);
      if (w) w.beams.mat.uniforms.uT.value = t;
      shellT.value = t;
      uEx.value = excite;
      scr.draw(score, clock, t, excite);
      guard[0].score(score[0]);
      guard[1].score(score[1]);
      if (lastScore && (score[0] > lastScore[0] || score[1] > lastScore[1])) {
        // blue scores in the orange net (+y), orange in the blue one
        const blue = score[0] > lastScore[0];
        flashSide = blue ? 1 : -1;
        flashCol = blue ? BLUE : ORANGE;
        flashT = t;
      }
      lastScore = [score[0], score[1]];
      for (const s of [-1, 1]) {
        goals[s].userData.watch();
        // (the lock eases in and out, so a turn-round fades one net and lights the other)
        heatK[s] += ((s === heatDir ? heatHot : 0) - heatK[s]) * 0.12;
        goals[s].userData.flash(t - flashT, s === flashSide ? flashCol : null, heatK[s], s === 1 ? BLUE : ORANGE, t);
      }
      pd.update(t, padT);
    },
  };
  // (its first look is the game's to set: dressing it as the park here built the park for everyone, even with its
  // files not here yet)
  // Chromebook mode: nothing in here ever moves (what flies, falls or sways is moved by its own shader), so
  // where everything is gets worked out when something is added, not a hundred times a frame
  if (lean) {
    const all = root.updateMatrixWorld.bind(root);
    root.updateMatrixWorld = (force) => {
      if (settled && !force) return;
      settled = true;
      all(force);
    };
  }
  return view;
}
