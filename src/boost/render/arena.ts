import { rainfall } from './weather.ts';
import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ARENA, CORNER_R, GOAL_BACK_R, GOAL_EDGE_R, GOAL_POST_R, goalSurfaces, GOAL_TOP_R, octCore, PADS, rampR, taperXs, type TriMesh } from '../sim/arena.ts';
import { MAPS, TIMES, type MapId, type MapLook, type TimeLook } from './looks.ts';
import { buildSurround, type SurroundView } from './surround.ts';
import { buildSpectacle, type Spectacle } from './spectacle.ts';
import { uWear, uWearOn, WEAR_SPAN } from './wear.ts';
import { GRADE_U } from './grade.ts';
import { buildWorld, GLSL_CITY, setScreenTexture, SHADE_SPAN, WORLD_U, type WorldView } from './world.ts';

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
  /** rain: how soaked the pitch is (0 dry … 1 a storm's), and the clock its splashes run on */
  uWet: { value: 0 },
  /** what's driven over the turf (see wear.ts) */
  uWear,
  uWearOn,
};
/** the goal housings' structure (coloured with the arena) */
const houseM = new THREE.MeshStandardMaterial({ color: 0x0c0e13, roughness: 0.75, metalness: 0.25 });
/** the ball (0) and up to 8 cars, in sim cm (w = 1 for the ball): the wall's hex panels light up around them */
export const uNear = { value: Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, -9999, 0)) };

const GLSL_COMMON = /* glsl */ `
${chromebook() ? '#define BB_LEAN' : ''}
uniform float uDay;
uniform vec3 uPitchA, uPitchB, uLine, uWall, uGlass, uSeat, uTrim;
uniform float uPattern, uLineGlow, uFrost, uClock, uCityK, uCityOn;
uniform sampler2D uShade, uRoad;
uniform samplerCube uCity;
uniform sampler2D uWear;
uniform float uWearOn;
uniform vec4 uSunSh;
uniform float uWet;
float bbHash(vec2 p){ p = fract(p*vec2(233.34,851.73)); p += dot(p, p+23.45); return fract(p.x*p.y); }
#ifdef BB_LEAN
uniform sampler2D uNoise;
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
    col *= vec3(1.2, 0.97, 0.7);
    #else
    col *= vec3(1.1, 0.9, 0.45);
    #endif
    col *= mix(vec3(1.08, 1.0, 0.8), vec3(0.93, 1.0, 1.06), hz);
    float gy = ${ARENA.Y.toFixed(1)} - abs(P.y);
    float wz = max(1.0 - smoothstep(0.5, 1.15, length(vec2(P.x / 1500.0, (gy - 520.0) / 720.0))), (1.0 - smoothstep(200.0, 950.0, length(P))) * 0.75);
    float tl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // (the wear's patchiness: the turf's own grain, n, already worked out)
    if (wz > 0.23 && gy > 0.0) {
      float worn = clamp((wz * 1.3 - 0.3) * (0.3 + n * 1.1), 0.0, 1.0);
      col = mix(col, col * vec3(1.2, 1.06, 0.62) + tl * vec3(0.06, 0.04, 0.0), smoothstep(0.12, 0.55, worn) * 0.8);
      col = mix(col, tl * vec3(1.05, 0.76, 0.45), smoothstep(0.62, 1.0, worn) * 0.65);
      tl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    }
    #ifdef BB_LEAN
    col = mix(vec3(tl), col, 0.86);
    #else
    col = mix(vec3(tl), col, 0.8);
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
    float grain = 0.78 + 0.4 * ${nz}(P * 0.09);
    col = mix(col, pc * grain, pk * (0.86 - 0.72 * worn));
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

export interface ArenaView {
  root: THREE.Group;
  setDay(day: boolean): void;
  setLook(t: TimeLook, map: MapLook): void;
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

/** the shrunk octagon as a loop of (x, y, nx, ny) samples with fanned corners; len = arc length at the wall */
function perimeter(offset: number, step: number, fan = 4, taper = false): { p: number[][]; len: number[] } {
  // the core octagon, its edges pushed out and its vertices fanned by CORNER_R − R
  const V = octCore();
  const rc = CORNER_R - R;
  fan = Math.max(fan, 8);
  const edgeN = (i: number) => {
    const a = V[i];
    const b = V[(i + 1) % V.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L, L];
  };
  const pts: number[][] = [];
  for (let i = 0; i < V.length; i++) {
    const a = V[i];
    const b = V[(i + 1) % V.length];
    const [nx, ny, L] = edgeN(i);
    const [px, py] = edgeN((i + V.length - 1) % V.length);
    const a0 = Math.atan2(py, px);
    let d = Math.atan2(ny, nx) - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    for (let k = 1; k < fan; k++) {
      const c = Math.cos(a0 + (d * k) / fan);
      const sn = Math.sin(a0 + (d * k) / fan);
      pts.push([a[0] + c * rc, a[1] + sn * rc, c, sn]);
    }
    const n = Math.max(2, Math.ceil(L / step));
    const ts = new Set<number>();
    for (let k = 0; k < n; k++) ts.add(k / n);
    // (the back walls also split through the ramp's taper into the posts: rampR)
    if (taper && Math.abs(ny) > 0.999)
      for (const ux of taperXs(chromebook() ? 5 : 10))
        for (const gx of [-ux, ux]) {
          const t = (gx - a[0]) / (b[0] - a[0]);
          if (t > 0 && t < 1) ts.add(t);
        }
    for (const t of [...ts].sort((p, q) => p - q)) pts.push([a[0] + (b[0] - a[0]) * t + nx * rc, a[1] + (b[1] - a[1]) * t + ny * rc, nx, ny]);
  }
  pts.push(pts[0]);
  const len = [0];
  for (let i = 1; i < pts.length; i++) {
    const o = R + offset;
    len.push(len[i - 1] + Math.hypot(pts[i][0] + pts[i][2] * o - pts[i - 1][0] - pts[i - 1][2] * o, pts[i][1] + pts[i][3] * o - pts[i - 1][1] - pts[i - 1][3] * o));
  }
  return { p: pts, len };
}

/** the rounded shell between two heights, sampled along the profile */
function shellGeometry(z0: number, z1: number): THREE.BufferGeometry {
  // (Chromebook mode: half the columns round the walls, a third of the rows up them)
  const lean = chromebook();
  const { p: per, len } = perimeter(0, lean ? 440 : 220, lean ? 6 : 4, true);
  const prof: [number, number][] = []; // (theta, zc)
  const Z = ARENA.Z;
  const [nb, nw, nt] = lean ? [6, 2, 4] : [12, 10, 10];
  // bottom arc
  for (let k = 0; k <= nb; k++) prof.push([-Math.PI / 2 + (k / nb) * (Math.PI / 2), R]);
  for (let k = 1; k <= nw; k++) prof.push([0, R + ((Z - 2 * R) * k) / nw]);
  for (let k = 1; k <= nt; k++) prof.push([(k / nt) * (Math.PI / 2), Z - R]);
  const zOf = ([th, zc]: [number, number]) => zc + R * Math.sin(th);
  // clip the profile to [z0, z1] (insert the cut points)
  const rows: [number, number][] = [];
  for (let i = 0; i < prof.length; i++) {
    const z = zOf(prof[i]);
    if (z >= z0 - 1e-3 && z <= z1 + 1e-3) rows.push(prof[i]);
    if (i + 1 < prof.length) {
      const zn = zOf(prof[i + 1]);
      for (const zc of [z0, z1]) {
        if ((z < zc && zn > zc) || (z > zc && zn < zc)) {
          const t = (zc - z) / (zn - z);
          rows.push([prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t]);
        }
      }
    }
  }
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  for (let j = 0; j < rows.length; j++) {
    const [th, zc] = rows[j];
    const c = Math.cos(th);
    const s = Math.sin(th);
    // (the floor ramp's rows: by the goals the ramp narrows into each post, rampR)
    const ramp = th <= 0 && zc === R;
    for (let i = 0; i < per.length; i++) {
      const [x, y, nx, ny] = per[i];
      const r = ramp && Math.abs(ny) > 0.999 && Math.abs(Math.abs(y) - (ARENA.Y - R)) < 1 ? rampR(Math.abs(x)) : R;
      const o = R - r + r * c;
      const z = r === R ? zc + R * s : r + r * s;
      pos.push(x + o * nx, y + o * ny, z);
      nrm.push(-c * nx, -c * ny, -s);
      uv.push(len[i], z);
    }
  }
  const idx: number[] = [];
  const W = per.length;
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
// top corners rounded; sim/arena.ts inMouth)
const GOAL_CUT = /* glsl */ `
  {
    vec2 gq = vec2(abs(vSim.x) - ${(ARENA.GOAL_W - GOAL_EDGE_R).toFixed(1)}, vSim.z - ${(ARENA.GOAL_H - GOAL_EDGE_R).toFixed(1)});
    if (abs(vSim.y) > ${(ARENA.Y - R - 25).toFixed(1)} && abs(vSim.x) < ${(ARENA.GOAL_W + GOAL_POST_R).toFixed(1)} && vSim.z < ${(ARENA.GOAL_H + GOAL_POST_R).toFixed(1)}
      && (gq.x <= 0.0 || gq.y <= 0.0 || length(gq) < ${(GOAL_EDGE_R + GOAL_POST_R).toFixed(1)})) discard;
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

function pitch(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(ARENA.X * 2, (ARENA.Y + ARENA.GOAL_D) * 2, 8, 10);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  simPatch(
    mat,
    /* glsl */ `
    vec2 P = vSim.xy;
    // outside the octagon and not in a goal: nothing (the ramps cover the edge)
    float oct = max(max(abs(P.x) - ${ARENA.X.toFixed(1)}, abs(P.y) - ${ARENA.Y.toFixed(1)}), (abs(P.x)+abs(P.y) - ${ARENA.CORNER.toFixed(1)})*0.7071);
    bool inGoal = (abs(P.x) < ${ARENA.GOAL_W.toFixed(1)} && abs(P.y) < ${(ARENA.Y + ARENA.GOAL_D).toFixed(1)}) || (abs(P.x) < ${(ARENA.GOAL_W + GOAL_POST_R).toFixed(1)} && abs(P.y) < ${(ARENA.Y + GOAL_POST_R).toFixed(1)});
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
    float synth = step(3.5, uPattern);
    float fw = fwidth(P.y) + fwidth(P.x);
    // mown grass changes shade with the way you look along it (each stripe's blades lie the other way)
    vec3 camSim = vec3(cameraPosition.x * 100.0, -cameraPosition.z * 100.0, cameraPosition.y * 100.0);
    vec3 vd = normalize(vSim - camSim);
    float lean = uPattern < 0.5 || uPattern > 2.5 ? vd.y : (uPattern < 1.5 ? vd.x * 0.6 + vd.y * 0.6 : (vd.x + vd.y) * 0.7071);
    float band;
    vec3 col;
    float bbH = 0.0;
    float stripeK = 1.0;
    {
      float pw = 18.0 + fw;
      if (uPattern < 0.5) band = smoothstep(-pw, pw, abs(fract(P.y / 1024.0 + 0.25) - 0.5) * 1024.0 - 256.0);
      else if (uPattern < 1.5) {
        vec2 c = abs(fract(P / 1024.0) - 0.5) * 1024.0 - 256.0;
        band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y));
      } else if (uPattern < 2.5) {
        vec2 d = vec2(P.x + P.y, P.x - P.y) * 0.7071;
        vec2 c = abs(fract(d / 1100.0) - 0.5) * 1100.0 - 275.0;
        band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y));
      } else if (uPattern < 3.5) band = smoothstep(-pw, pw, abs(fract(length(P) / 1000.0) - 0.5) * 1000.0 - 250.0);
      else band = 0.5 + 0.5 * step(0.5, fract(P.y / 2048.0));
      col = mix(uPitchA, uPitchB, band) * (uTurfBake > 0.5 ? 1.0 : mix(0.85, 1.0, uDay));
      // the turf at every scale: broad patches, clumps, tufts and blades, each octave fading out
      // before it gets smaller than a pixel (so there's grain at every distance and no shimmer)
      float n = bbNoise(P * 0.0035) * 0.4 + bbNoise(P * 0.012) * 0.35 + bbNoise(P * 0.045) * 0.25;
      col *= mix(0.84 + 0.32 * n, 0.94 + 0.12 * n, synth);
      if (synth < 0.5) ${turfToneGLSL('bbNoise')}
      #ifndef BB_LEAN
      float o1 = (bbNoise(P * 0.21) - 0.5) * (1.0 - smoothstep(4.0, 10.0, fw));
      float o2 = (bbNoise(P * vec2(0.9, 0.7) + 17.0) - 0.5) * (1.0 - smoothstep(1.2, 3.0, fw));
      float o3 = (bbNoise(P * vec2(2.9, 2.2) + 41.0) - 0.5) * (1.0 - smoothstep(0.4, 1.0, fw));
      float blades = (o1 * 0.5 + o2 * 0.8 + o3) * (1.0 - synth);
      col *= 1.0 + blades * 0.28;
      // sunlit tips here and there
      float tip = smoothstep(0.8, 0.95, bbNoise(P * 1.7 + 5.0)) * (1.0 - smoothstep(1.0, 2.5, fw)) * (1.0 - synth);
      col = mix(col, col * vec3(1.14, 1.16, 1.0), tip * 0.35);
      // the blades' relief for the light (not on the goals' floors)
      bbH = blades * 0.0035 * (1.0 - step(${ARENA.Y.toFixed(1)}, abs(P.y)) * step(abs(P.x), ${ARENA.GOAL_W.toFixed(1)}));
      #define BB_NRM
      #endif
      // (never cancelling the stripes out: they read from every end, just stronger along the cut)
      if (uTurfBake < 0.5) {
        #ifdef BB_LEAN
        col *= 1.0 + (0.07 + 0.11 * abs(lean)) * (band * 2.0 - 1.0) * (1.0 - synth);
        #else
        // (full mode: the cut as a broadcast shows it: the stripe whose blades lie away from you
        // silvery pale, a little washed out, the one whose blades lie toward you deep and rich)
        float sh = (0.17 + 0.17 * abs(lean)) * (band * 2.0 - 1.0) * (1.0 - synth);
        stripeK = 1.0 + sh;
        col *= stripeK;
        float sl = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, vec3(sl) * vec3(0.96, 1.04, 0.92), max(sh, 0.0) * 0.6);
        col = mix(col, col * vec3(0.94, 1.0, 0.9), max(-sh, 0.0) * 0.8);
        #endif
      }
      // each stripe its own faint shade, and a cooler, bluer cast on the dark ones
      float sid = floor(P.y / 512.0) + floor(P.x / 1024.0) * step(0.5, uPattern) * step(uPattern, 1.5);
      col *= 0.96 + 0.08 * bbHash(vec2(sid, 3.7)) * (1.0 - synth);
      col = mix(col, col * vec3(0.92, 1.0, 1.08), (1.0 - band) * 0.5 * (1.0 - synth));
      // the turf darkens where it runs up under the walls
      col *= mix(0.8, 1.0, smoothstep(0.0, 700.0, -(oct + ${R.toFixed(1)})));
      {
        float paa = fw * 0.7 + 1.5;
        ${parkPaintGLSL('bbNoise')}
      }
      if (uPattern > 4.5) {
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
        float keep = 1.0 - smoothstep(0.52, 0.64, sc) * 0.88;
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
        if (abs(P.y) > ${ARENA.Y.toFixed(1)}) col = vec3(0.03, 0.035, 0.05) + team * 0.06 * (1.0 - smoothstep(0.0, 0.06, bbHexEdge(P / 140.0)));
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
      float hx = abs(P.y) > ${ARENA.Y.toFixed(1)} ? 1.0 - smoothstep(0.0, 0.05, bbHexEdge(P / 140.0)) : 0.0;
      gl_FragColor = vec4(dl / 128.0 + 0.5, low, edge / 128.0, hx);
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
    vec3 paintC = lineC * wear * vec3(0.86, 0.9, 0.82) * mix(1.0, stripeK, 0.7);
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
    // against it), and where a tyre slid, torn turf, darker and browner, soil in the worst of it
    // (rubber on the synthetic turf)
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
      // (the rest only where a tyre slid: most of the pitch skips it)
      if (sk > 0.002) {
      // (a scuff is lighter round its edge, where the blades are only bruised and lie over pale)
      float bruise = smoothstep(0.02, 0.15, sk) * (1.0 - smoothstep(0.24, 0.5, sk));
      col = mix(col, col * vec3(1.28, 1.2, 0.74), bruise * 0.6 * (1.0 - synth));
      // torn: the blades shredded, yellowed and darker, the thatch showing
      vec3 torn = mix(col * vec3(0.82, 0.64, 0.32), col * 0.45, synth);
      col = mix(col, torn, smoothstep(0.2, 0.5, sk) * 0.9);
      // soil: dug out where a tyre slid hardest, darker and wet at the heart of it, crumbs of it and
      // bits of torn turf lying in it
      float sn = bbNoise(P * 0.3);
      float soilK = smoothstep(0.42, 0.85, sk);
      vec3 soilC = vec3(0.2, 0.14, 0.08) * mix(0.55, 1.0, uDay) * (0.75 + 0.45 * sn);
      soilC = mix(soilC, soilC * vec3(0.62, 0.6, 0.62), smoothstep(0.8, 1.0, sk));
      float crumb = step(0.72, bbNoise(P * 0.9 + 11.0)) * (1.0 - smoothstep(1.0, 3.0, fw));
      soilC = mix(soilC, col * vec3(0.8, 0.85, 0.5), crumb * 0.6);
      vec3 soil = mix(soilC, vec3(0.018), synth);
      col = mix(col, soil, soilK * 0.85 * (1.0 - L * 0.5));
      // (the gouge sits below the turf, its crumbs rough)
      bbH += ((sn - 0.5) * 0.006 - 0.006) * soilK + (bbNoise(P * 0.4) - 0.5) * 0.003 * smoothstep(0.2, 0.6, sk);
      }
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
    // inside the goals: a dark glossy floor with team light
    float gIn = step(${ARENA.Y.toFixed(1)}, abs(P.y)) * step(abs(P.x), ${ARENA.GOAL_W.toFixed(1)});
    float hex = gIn > 0.0 ? bbHexEdge(P / 140.0) : 1.0;
    col = mix(col, vec3(0.03, 0.035, 0.05) + team * 0.06 * (1.0 - smoothstep(0.0, 0.06, hex)), gIn);
    // under the blades (round the camera, where they grow): the darker thatch down among the roots
    float thatch = (1.0 - smoothstep(825.0, 1500.0, distance(P, camSim.xy))) * (1.0 - synth) * smoothstep(20.0, 140.0, -(oct + ${R.toFixed(1)})) * step(abs(P.y), ${ARENA.Y.toFixed(1)});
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
      float pn = bbNoise(P * 0.0017 + 4.0) * 0.6 + bbNoise(P * 0.008) * 0.28 + bbNoise(P * 0.04) * 0.12;
      #endif
      float pud = smoothstep(0.55 - uWet * 0.12, 0.66 - uWet * 0.12, pn) * (1.0 - L) * (1.0 - snowK);
      vec3 w3 = vec3(P.x, 0.0, -P.y) * 0.01;
      vec3 vw = vec3(vd.x, vd.z, -vd.y);
      float rp = 0.012 + 0.03 * uWet;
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
    'uniform float uSnowOn;\nuniform float uSnowBake;\nuniform sampler2D uSnowMap;\nuniform sampler2D uSnowMap2;\nuniform float uTurfBake;\n',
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
const tmpC = new THREE.Color();
/** the scene's lights boiled down for the plain shaders of Chromebook mode */
function leanLight(scene: THREE.Scene): void {
  LP.uHemiS.value.setRGB(0, 0, 0);
  LP.uHemiG.value.setRGB(0, 0, 0);
  LP.uKeyC.value.setRGB(0, 0, 0);
  for (const o of scene.children) {
    const l = o as THREE.Light;
    if (!l.isLight || !l.visible) continue;
    const k = l.intensity / Math.PI;
    if ((l as THREE.HemisphereLight).isHemisphereLight) {
      LP.uHemiS.value.add(tmpC.copy(l.color).multiplyScalar(k));
      LP.uHemiG.value.add(tmpC.copy((l as THREE.HemisphereLight).groundColor).multiplyScalar(k));
    } else if ((l as THREE.DirectionalLight).isDirectionalLight && l.intensity > 0) {
      const d = l as THREE.DirectionalLight;
      LP.uKeyD.value.set(d.position.x - d.target.position.x, -(d.position.z - d.target.position.z), d.position.y - d.target.position.y).normalize();
      LP.uKeyC.value.copy(l.color).multiplyScalar(k);
    }
  }
  // (a low sun scrapes along the ground and leaves it near black: it's given a little more than it's due)
  LP.uFlat.value.copy(LP.uKeyC.value).multiplyScalar(Math.max(0.42, LP.uKeyD.value.z)).add(LP.uHemiS.value);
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
      float turf = 1.0 - uCityK;
      // the mower's stripes turn with the way you look along them
      float al = uPattern < 1.5 ? vd.x * 0.6 + vd.y * 0.6 : vd.y;
      col *= 1.0 + (0.07 + 0.11 * abs(al)) * (A.a * 2.0 - 1.0) * turf;
      // the grain close in, finer than the bake
      vec4 gr = texture2D(uNoise, P * 0.012);
      col *= 0.8 + 0.4 * mix(gr.r, gr.g * gr.b * 2.0, 0.5);
      float inG = step(${Y.toFixed(1)}, abs(P.y));
      // the lines, sharp from their distances
      float aa = min(fwidth(P.x) * 1.2 + 0.8, 58.0);
      float dl = (B.r - 0.5) * 128.0;
      float L = 1.0 - smoothstep(-aa, aa, dl);
      float halo = max(0.0, 1.0 - max(dl, 0.0) / 60.0);
      halo *= halo * (1.0 - L);
      float bnd = 1.0 - smoothstep(22.0 - aa, 22.0 + aa, B.b * 128.0);
      float gl = (1.0 - smoothstep(30.0 - aa, 30.0 + aa, abs(abs(P.y) - ${Y.toFixed(1)}))) * step(abs(P.x), ${G.toFixed(1)});
      vec3 lineC = mix(uLine, mix(uLine, team * vec3(1.15, 1.55, 1.15), smoothstep(0.0, 420.0, abs(P.y))), uCityK);
      col = mix(col, lineC * vec3(0.93, 0.94, 0.91) * (0.86 + 0.18 * gr.g), L * mix(0.92, 0.6, uLineGlow));
      col = mix(col, team * 1.2, bnd);
      float snowK = 0.0;
      // what the match has done to it
      vec4 wr = uWearOn > 0.5 ? texture2D(uWear, P / vec2(${WEAR_SPAN[0].toFixed(1)}, ${WEAR_SPAN[1].toFixed(1)}) + 0.5) * (1.0 - inG) : vec4(0.0);
      float sk = clamp(wr.r, 0.0, 1.0), fl = clamp(wr.g, 0.0, 1.0);
      float lay = dot(vd.xy, wr.ba) / max(wr.g, 1e-3);
      col *= 1.0 + fl * (0.02 + 0.3 * lay) * turf;
      col = mix(col, mix(col * vec3(0.82, 0.64, 0.32), col * 0.45, uCityK), smoothstep(0.2, 0.5, sk) * 0.9);
      col = mix(col, mix(vec3(0.2, 0.14, 0.08) * mix(0.55, 1.0, uDay) * (0.75 + 0.45 * gr.b), vec3(0.018), uCityK), smoothstep(0.42, 0.85, sk) * 0.85 * (1.0 - L * 0.5));
      if (uFrost > 0.5) {
        // (the layout under snow is baked too: see pitch())
        vec4 sn = texture2D(uSnowMap, uv);
        col = mix(col, vec3(0.62, 0.68, 0.74) * mix(0.6, 1.0, uDay), sn.a * 0.6 * (1.0 - L));
        float rut = smoothstep(0.04, 0.45, fl);
        float cover = sn.r * (1.0 - smoothstep(0.35, 0.85, sk) * 0.9);
        snowK = smoothstep(0.12, 0.5, cover);
        float frost = sn.b * (1.0 - smoothstep(0.05, 0.4, fl) * 0.85);
        col = mix(col, mix(col * 1.1, vec3(0.42, 0.5, 0.52) * mix(0.75, 1.0, uDay), 0.5), frost * 0.55 * (1.0 - snowK));
        vec3 snowC = vec3(0.6, 0.63, 0.68) * (0.78 + 0.34 * sn.g) * (0.94 + 0.12 * gr.r) * mix(0.8, 1.0, uDay);
        snowC = mix(snowC * vec3(0.7, 0.8, 1.0), snowC, smoothstep(0.2, 0.75, sn.g + 0.175));
        snowC = mix(snowC, vec3(0.3, 0.34, 0.4) * mix(0.8, 1.0, uDay), rut * 0.75);
        col = mix(col, col * vec3(0.7, 0.78, 0.82) + vec3(0.03, 0.035, 0.04), smoothstep(0.0, 0.12, cover) * (1.0 - snowK) * (1.0 - L));
        col = mix(col, snowC, snowK);
      }
      if (uSunSh.w > 0.0) col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vec3(P, 0.0)) * (1.0 - inG));
      // the wet: water in the low places
      float wk = uWet * (1.0 - snowK) * (1.0 - L * 0.4) * (1.0 - inG);
      col *= mix(1.0, 0.68, wk * turf);
      vec3 em = vec3(0.0);
      if (uCityK > 0.5) {
        // arrows of light let into the deck down each wing, running at the goal they point to
        float ax = abs(abs(P.x) - 3050.0);
        float ay = (abs(P.y) + ax * 0.75) / 480.0;
        float inA = step(ax, 210.0) * step(710.0, abs(P.y)) * step(abs(P.y), 4090.0);
        float beat = 0.5 + 0.5 * cos(floor(ay) * 0.72 - uClock * 3.4);
        beat *= beat;
        beat *= beat;
        em = team * inA * (1.0 - smoothstep(22.0 - aa, 22.0 + aa, abs(fract(ay) - 0.5) * 480.0)) * (0.12 + 2.3 * beat * beat);
        // and the city upside down in it: sharp in the puddles, smeared over the grit
        float pud = smoothstep(0.55 - uWet * 0.12, 0.66 - uWet * 0.12, B.g) * (1.0 - L);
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
        float pud = smoothstep(0.62, 0.68, B.g) * wk * (1.0 - L);
        float q = 1.0 + min(vd.z, 0.0);
        em = fogColor * (0.06 + 0.7 * q * q * q) * (pud * 0.8 + 0.12 * wk);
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
    lot[y < R + 25 && near < ARENA.GOAL_W + GOAL_POST_R && z < ARENA.GOAL_H + GOAL_POST_R ? 0 : 1].push(ix[i], ix[i + 1], ix[i + 2]);
  }
  return lot.map((l) => {
    const o = g.clone();
    o.setIndex(l);
    return o;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
}

/** the honeycomb of the glass as a small tile with mipmaps (lines a constant share of a cell, 1 x √3 cells) */
function combTile(): THREE.DataTexture {
  const w = 128, h = 256;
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
      d[j * w + i] = Math.round(255 * Math.min(1, Math.max(0, 1 - e / 0.032)));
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
        /* glsl */ `void main(){
          ${cut}
          float z = vSim.z;
          float tw = smoothstep(-2500.0, 2500.0, vSim.y);
          vec3 team = mix(${TEAMS}, tw);
          float n = bbNoise(vec2(vBB.x, z) * 0.02);
          vec3 col = mix(uPitchA * 0.62, uWall, smoothstep(30.0, 120.0, z)) * (0.85 + 0.3 * n);
          col *= mix(1.0, mix(2.4, 1.15, smoothstep(0.15, 0.4, max(uWall.r, max(uWall.g, uWall.b)))), uDay);
          float fwx = fwidth(vBB.x);
          float pj = abs(fract(vBB.x / 512.0) - 0.5) * 512.0;
          col *= 1.0 - 0.5 * smoothstep(252.0 - fwx, 256.0, pj) * smoothstep(120.0, 200.0, z) * (1.0 - smoothstep(20.0, 60.0, fwx));
          float bd = smoothstep(205.0, 209.0, z) * (1.0 - smoothstep(262.0, 266.0, z));
          col = mix(col, team * vec3(0.55, 0.6, 0.6), bd * (1.0 - uCityK) * 0.92);
          float drift = uFrost * (1.0 - smoothstep(110.0 + n * 90.0, 230.0 + n * 140.0, z));
          vec3 snowW = vec3(0.6, 0.63, 0.68) * (0.9 + 0.12 * n) * mix(0.8, 1.0, uDay);
          col = mix(col, mix(snowW * vec3(0.78, 0.85, 1.0), snowW, smoothstep(0.2, 0.8, n)), smoothstep(0.0, 0.25, drift) * 0.97);
          if (uSunSh.w > 0.0) col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vSim));
          vec3 em = team * smoothstep(14.0, 0.0, abs(z - 330.0)) * mix(2.2, 1.3, uDay);
          if (uCityK > 0.5) {
            // the city: two rows of light chips round the foot of the glass, a pulse going round them
            float chip = step(0.24, fract(vBB.x / 118.0)) * (smoothstep(236.0, 240.0, z) * (1.0 - smoothstep(262.0, 266.0, z)) + 0.6 * smoothstep(176.0, 179.0, z) * (1.0 - smoothstep(188.0, 191.0, z)));
            chip = mix(chip, 0.6 * smoothstep(170.0, 240.0, z) * (1.0 - smoothstep(262.0, 300.0, z)), smoothstep(30.0, 90.0, fwx));
            float b = 0.5 + 0.5 * sin(vBB.x * 0.0022 - uClock * 2.4);
            b *= b;
            b *= b;
            em += team * chip * (0.9 + 2.6 * b * b);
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
  const glass = (ceil: boolean) => (cut: string) =>
    leanMat(
      'vL = mvPosition.xyz;' + (ceil ? 'vN = normalMatrix * vec3(0.0, 0.0, -1.0);' : 'vN = normalMatrix * normal;'),
      /* glsl */ `uniform sampler2D uComb; uniform float uTime; uniform vec4 uNear[9];
        void main(){
          ${cut}
          vec3 team = mix(${TEAMS}, smoothstep(-3000.0, 3000.0, vSim.y));
          vec2 W = ${ceil ? 'vSim.xy' : 'vec2(vBB.x, vSim.z)'};
          float comb = texture2D(uComb, W / vec2(300.0, 519.615)).r;
          float q = 1.0 - min(abs(dot(normalize(vN), normalize(vL))), 1.0);
          float fres = q * q;
          // (round the ball: where it will meet the wall)
          float near = 1.0 - smoothstep(0.0, 620.0, distance(vSim, uNear[0].xyz));
          near *= near;
          float pulse = 0.5 + 0.5 * sin(uTime * 1.3 + W.x * 0.002 - W.y * 0.003);
          float night = mix(1.0, 0.45, uDay);
          ${
            ceil
              ? 'const float lower = 0.0, frame = 0.0;'
              : `float lower = 1.0 - smoothstep(900.0, 1100.0, W.y);
          float fw = fwidth(W.x) + fwidth(W.y) + 0.01;
          float dF = min(abs(fract(W.x / 1024.0 + 0.5) - 0.5) * 1024.0, abs(W.y - 1000.0));
          float frame = (1.0 - smoothstep(10.0, 10.0 + fw, dF)) * (1.0 - smoothstep(1300.0, 1750.0, W.y));`
          }
          vec3 col = mix(mix(uGlass, team * 0.35 + 0.03, 0.25 + lower * 0.15), mix(vec3(0.1, 0.11, 0.13), uTrim * 0.3, 0.5), frame) * mix(0.35, 1.0, uDay) + vec3(0.55, 0.62, 0.72) * fres * mix(0.25, 0.8, uDay) * mix(1.0, 0.55, uCityK);
          col += team * comb * (0.08 + 0.06 * pulse) * (${ceil ? '0.3' : '0.4 + lower * 0.6'}) * night + mix(team, vec3(0.9, 0.95, 1.0), 0.2) * near * (0.25 + comb * 1.2);
          col += mix(team, vec3(0.45, 0.35, 1.0), 0.35) * comb * 0.25 * uCityK;
          float a = ${ceil ? '0.05' : '0.1 + lower * 0.12'} + fres * mix(0.6, 0.3, uCityK) + comb * 0.03;
          a = mix(a, 0.85, frame) * mix(0.4, 1.0, uCityK) + near * (0.08 + comb * 0.3);
          gl_FragColor = vec4(col, min(a, 1.0));
          #include <fog_fragment>
        }`,
      'varying vec3 vN;',
      { transparent: true, depthWrite: false, side: ceil ? THREE.DoubleSide : THREE.BackSide },
      { uComb: comb, uTime: uT, uNear },
    );
  both(shellGeometry(345, ARENA.Z + 1), glass(false), 5);
  const cg = new THREE.ShapeGeometry(new THREE.Shape(perimeter(0, 1e5, 10).p.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y))));
  cg.translate(0, 0, ARENA.Z + 0.5);
  const ceiling = new THREE.Mesh(cg, glass(true)(''));
  ceiling.renderOrder = 5;
  grp.add(ceiling);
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
 * that follows the view, each blade fixed to its spot so nothing swims). Two layers: fine blades close
 * in, coarser ones further out, both fading into the mown surface beyond. Each blade is a curved strip
 * folded along its midrib (so one half catches the sun and the other falls in shade), lets the sun
 * through when it's behind it, and takes the pitch's own colour (stripes, lines, team wash, frost)
 * with blade-to-blade variety and the odd dry tip. They lean with the mowing (each stripe the other
 * way, which is what makes a cut pitch striped), grow in clumps, bow under gusts that roll across the
 * pitch, lie flat under cars and the ball, and catch the cars' shadows. */
/** the distance (cm) from P to the nearest painted line's edge: negative on the paint */
const LINE_D_GLSL = /* glsl */ `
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
  return dl;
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
        if (uPattern < 0.5) band = smoothstep(-pw, pw, abs(fract(P.y / 1024.0 + 0.25) - 0.5) * 1024.0 - 256.0);
        else if (uPattern < 1.5) { vec2 c = abs(fract(P / 1024.0) - 0.5) * 1024.0 - 256.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); }
        else if (uPattern < 2.5) { vec2 d = vec2(P.x + P.y, P.x - P.y) * 0.7071; vec2 c = abs(fract(d / 1100.0) - 0.5) * 1100.0 - 275.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); }
        else band = smoothstep(-pw, pw, abs(fract(length(P) / 1000.0) - 0.5) * 1000.0 - 250.0);
        vec3 col = mix(uPitchA, uPitchB, band);
        float n = gn(P * 0.0035) * 0.4 + gn(P * 0.012) * 0.35 + gn(P * 0.045) * 0.25;
        col *= 0.84 + 0.32 * n;
        ${turfToneGLSL('gn')}
        // each stripe its own faint shade, and a cooler, bluer cast on the dark ones (as the surface)
        float sid = floor(P.y / 512.0) + floor(P.x / 1024.0) * step(0.5, uPattern) * step(uPattern, 1.5);
        col *= 0.96 + 0.08 * gh(vec2(sid, 3.7));
        col = mix(col, col * vec3(0.92, 1.0, 1.08), (1.0 - band) * 0.5);
        float paa = 5.0;
        ${parkPaintGLSL('gn')}
        vec3 team = P.y < 0.0 ? vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}) : vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)});
        col = mix(col, col * (0.55 + team * 0.9), smoothstep(800.0, 5000.0, abs(P.y)) * 0.55);
        float L = 1.0 - smoothstep(-2.0, 2.0, bbLineD(P));
        col = mix(col, uLine * 0.85, L * 0.9);
        gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), L);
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
  // the far layer's blades are a few pixels tall: a plain tapered strip (7 points, not 16) looks the
  // same there and costs the vertex shader less than half
  const far: number[] = [];
  for (const t of [0, 0.45, 0.78]) {
    const w = 0.5 * (1 - Math.pow(t, 1.6) * 0.82);
    far.push(-w, 0, t, w, 0, t);
  }
  far.push(0, 0, 1);
  const bgFar = new THREE.BufferGeometry();
  bgFar.setAttribute('position', new THREE.Float32BufferAttribute(far, 3));
  bgFar.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(far.length).fill(0), 3));
  bgFar.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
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
          float onTurf = smoothstep(20.0, 140.0, -(oct + ${R.toFixed(1)})) * (1.0 - step(3.5, uPattern));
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
          if (uPattern < 0.5) { band = smoothstep(-pw, pw, abs(fract(P.y / 1024.0 + 0.25) - 0.5) * 1024.0 - 256.0); leanD = vec2(0.0, 1.0); }
          else if (uPattern < 1.5) { vec2 c = abs(fract(P / 1024.0) - 0.5) * 1024.0 - 256.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); leanD = vec2(0.7071); }
          else if (uPattern < 2.5) { vec2 d = vec2(P.x + P.y, P.x - P.y) * 0.7071; vec2 c = abs(fract(d / 1100.0) - 0.5) * 1100.0 - 275.0; band = abs(smoothstep(-pw, pw, c.x) - smoothstep(-pw, pw, c.y)); leanD = vec2(1.0, 0.0); }
          else { band = smoothstep(-pw, pw, abs(fract(length(P) / 1000.0) - 0.5) * 1000.0 - 250.0); leanD = normalize(P + 0.01); }
          // the turf's colour where it grows (pattern, patches, wear, each stripe's tint, the team
          // wash, the painted lines): the same all match, so baked once (bladeBake) and read back
          vec4 tb = textureLod(uBladeMap, P * vec2(${(0.5 / ARENA.X).toExponential(6)}, ${(0.5 / (ARENA.Y + ARENA.GOAL_D)).toExponential(6)}) + 0.5, 0.0);
          vec3 col = tb.rgb * tb.rgb * mix(0.85, 1.0, uDay);
          float L = tb.a;
          // the mown stripes as the surface shows them from here (the same sheen and shade), so a
          // blade looks like the turf it grows out of
          vec3 vdB = normalize(vec3(P - uCam, -uCamZ));
          float leanV = uPattern < 0.5 || uPattern > 2.5 ? vdB.y : (uPattern < 1.5 ? vdB.x * 0.6 + vdB.y * 0.6 : (vdB.x + vdB.y) * 0.7071);
          // how much a blade stands out from the turf: fully close in; a few pixels off, only a
          // little (its root shade and its own lean on the light average out into the turf's grain)
          float nearB = 1.0 - smoothstep(200.0, 1100.0, dc);
          // (close in, each blade's own lean on the light is the stripe: the sheen is for further off)
          float shB = (0.17 + 0.17 * abs(leanV)) * (band * 2.0 - 1.0) * (1.0 - 0.7 * nearB);
          col *= 1.0 + shB;
          float slB = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col, vec3(slB) * vec3(0.96, 1.04, 0.92), max(shB, 0.0) * 0.6);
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
          vec3 g = mix(col * mix(0.9, 0.3 + 0.12 * clump, nearB * nearB), mix(col * 1.04, tipC, nearB), smoothstep(0.0, 1.0, t));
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
          #if NUM_DIR_LIGHTS > 0
          {
            float through = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0);
            totalEmissiveRadiance += vGrass * directionalLights[0].color * through * (0.15 + 0.5 * vT) * 0.5;
          }
          #endif
          totalEmissiveRadiance += vGrass * vT * vT * 0.06;`,
        );
    };
    mat.customProgramCacheKey = () => 'bbgrass6' + spacing;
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
  make(4, 6.5, 1.5, [0, 160, 240], 600, bg);
  make(10, 7.5, 2.4, [120, 190, 250], 1500, bgFar);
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
  // the ramps and the lower walls: dark padded turf with team light
  const lowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.1, side: THREE.DoubleSide });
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
    vec2 q = vec2(vBB.x, z) / 120.0;
    float hex = bbHexEdge(q);
    float n = bbNoise(vec2(vBB.x, z) * 0.02);
    vec3 col = mix(uPitchA * 0.62, uWall, smoothstep(30.0, 120.0, z));
    col *= 0.85 + 0.3 * n;
    col *= 0.85 + 0.15 * smoothstep(0.0, 0.08, hex);
    col *= mix(1.0, mix(2.4, 1.15, smoothstep(0.15, 0.4, max(uWall.r, max(uWall.g, uWall.b)))), uDay);
    // snow banked up the ramps to the foot of the walls, in drifts, bluer in their shadow
    float drift = uFrost * (1.0 - smoothstep(110.0 + n * 90.0, 230.0 + n * 140.0, z));
    #ifdef BB_LEAN
    vec3 snowW = vec3(0.6, 0.63, 0.68) * (0.9 + 0.12 * n) * mix(0.8, 1.0, uDay);
    #else
    vec3 snowW = vec3(0.6, 0.63, 0.68) * (0.9 + 0.12 * bbNoise(vec2(vBB.x, z) * 0.01)) * mix(0.8, 1.0, uDay);
    #endif
    snowW = mix(snowW * vec3(0.78, 0.85, 1.0), snowW, smoothstep(0.2, 0.8, n));
    col = mix(col, snowW, smoothstep(0.0, 0.25, drift) * 0.97);
    // panels a metre and a bit across above the turf, a joint between them
    float fwx = fwidth(vBB.x);
    float pj = abs(fract(vBB.x / 512.0) - 0.5) * 512.0;
    col *= 1.0 - 0.5 * smoothstep(252.0 - fwx, 256.0, pj) * smoothstep(120.0, 200.0, z) * (1.0 - smoothstep(20.0, 60.0, fwx));
    // a band in the team's colour along the top of the padding
    col = mix(col, teamMix * vec3(0.55, 0.6, 0.6), smoothstep(205.0, 209.0, z) * (1.0 - smoothstep(262.0, 266.0, z)) * (1.0 - uCityK) * 0.92);
    col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vSim));
    diffuseColor.rgb *= col;
    float stripe = smoothstep(14.0, 0.0, abs(z - 330.0)) ;
    float seam = 1.0 - smoothstep(0.0, 0.05, hex);
    vec3 bbEmit = teamMix * (stripe * mix(2.2, 1.3, uDay) + seam * 0.08 * smoothstep(80.0, 300.0, z) * (1.0 - uDay));
    // the city: two rows of light chips running round the foot of the glass, a pulse going round them
    if (uCityK > 0.5) {
      float chip = step(0.24, fract(vBB.x / 118.0)) * (smoothstep(236.0, 240.0, z) * (1.0 - smoothstep(262.0, 266.0, z)) + 0.6 * smoothstep(176.0, 179.0, z) * (1.0 - smoothstep(188.0, 191.0, z)));
      chip = mix(chip, 0.6 * smoothstep(170.0, 240.0, z) * (1.0 - smoothstep(262.0, 300.0, z)), smoothstep(30.0, 90.0, fwx));
      bbEmit += teamMix * chip * (0.9 + 2.6 * pow(0.5 + 0.5 * sin(vBB.x * 0.0022 - uClock * 2.4), 10.0));
    }
    `,
  );
  const low = new THREE.Mesh(shellGeometry(0, 345), lowMat);
  low.receiveShadow = true;
  grp.add(low);
  // the glass: tinted panels in dark frames with a fine honeycomb, a frosted lower band, and a sheen
  // toward grazing angles so the surface reads plainly when a car drives on it; the panels light up
  // round the ball and the cars. The ceiling is the same glass, gridded flat.
  const glassFrag = (ceil: boolean) => /* glsl */ `
    ${ceil ? '' : GOAL_CUT}
    // from behind (the camera out past the wall or over the ceiling) the glass is only a faint sheen
    float bbBack = step(${ceil ? '0.0, dot(vNormal, vViewPosition)' : 'dot(vNormal, vViewPosition), 0.0'});
    float tw = smoothstep(-3000.0, 3000.0, vSim.y);
    vec3 team = mix(vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}), vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)}), tw);
    float z = vSim.z;
    vec2 W = ${ceil ? 'vSim.xy' : 'vec2(vBB.x, z)'};
    float fw = max(fwidth(W.x), fwidth(W.y)) + 0.01;
    // frames: mullions every 1024 along the wall, rails at 1000 and 1500 (a grid on the ceiling)
    vec2 cell = abs(fract(W / 1024.0 + 0.5) - 0.5) * 1024.0;
    float dFrame = ${ceil ? '9999.0' : 'min(cell.x, abs(z - 1000.0))'};
    float frame = (1.0 - smoothstep(10.0, 10.0 + fw * 1.5, dFrame)) * ${ceil ? '0.0' : '(1.0 - smoothstep(1300.0, 1750.0, z))'};
    float frameLine = 1.0 - smoothstep(2.5, 2.5 + fw, dFrame);
    // the honeycomb, faded out before it can shimmer
    float hs = 95.0;
    float hex = bbHexEdge(W / hs);
    float hfw = fw / hs;
    float hexL = (1.0 - smoothstep(0.0, 0.07 + hfw * 1.2, hex)) * (1.0 - smoothstep(0.04, 0.16, hfw));
    float hexB = 1.0 - smoothstep(0.0, 0.03 + fw / 300.0, bbHexEdge(W / 300.0));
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
    vec3 frameC = mix(vec3(0.1, 0.11, 0.13), uTrim * 0.3, 0.5);
    vec3 col = mix(glassC * (0.8 + 0.4 * smudge), vec3(0.15, 0.18, 0.23), hexL * 0.5);
    col = mix(col, frameC, frame);
    diffuseColor.rgb = col;
    float a = ${ceil ? '0.05' : '0.1 + lower * 0.12'} + fres * 0.6 + hexL * 0.1 + hexB * 0.03 + smudge * 0.04;
    a = mix(a, 0.85, frame);
    // (open air in the park: hardly there but for a fine net; the city's dome is lit)
    a *= mix(0.34 + frame * 0.2, 1.0, uCityK);
    a += near * near * (0.06 + hexL * 0.3);
    a = mix(a, a * 0.22, bbBack);
    diffuseColor.a = clamp(a, 0.0, 1.0);
    float night = mix(1.0, 0.45, uDay);
    // (the frames: dark metal by day, a team-lit edge at night)
    vec3 bbEmit = team * frameLine * frame * ${ceil ? '0.0' : '0.55'} * night * mix(1.0, 0.2, uDay)
      + team * hexB * (0.08 + 0.06 * pulse) * ${ceil ? '0.3' : '(0.4 + lower * 0.6)'} * night
      + team * hexL * (0.025 + 0.02 * pulse) * night
      + mix(team, vec3(0.9, 0.95, 1.0), 0.2) * near * near * (hexL * 0.9 + 0.08);
    bbEmit += mix(team, vec3(0.45, 0.35, 1.0), 0.35) * hexB * (0.1 + 0.32 * pow(pulse, 6.0)) * uCityK;
    bbEmit *= mix(0.35, 1.0, uCityK) * (1.0 - bbBack * 0.7);
    `;
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.55, specularIntensity: 0.45 });
  simPatch(glassMat, glassFrag(false), { uTime: uT, uNear }, 'uniform float uTime;\nuniform vec4 uNear[9];');
  const glass = new THREE.Mesh(shellGeometry(345, ARENA.Z + 1), glassMat);
  glass.renderOrder = 5;
  grp.add(glass);
  // the ceiling: the octagon pulled in by the ramp radius, at the roof
  const ceilMat = glassMat.clone();
  simPatch(ceilMat, glassFrag(true), { uTime: uT, uNear }, 'uniform float uTime;\nuniform vec4 uNear[9];');
  const oct = new THREE.Shape(perimeter(0, 1e5, 10).p.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y)));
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
  return grp;
}

function goal(sideSign: number, team: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const W = ARENA.GOAL_W;
  const H = ARENA.GOAL_H;
  const D = ARENA.GOAL_D;
  const Y = ARENA.Y * sideSign;
  const by = Y + sideSign * D;
  const surf = goalSurfaces(sideSign as 1 | -1, 16, 8);
  // the frame: the posts and crossbar rounded from the back wall into the goal, polished light
  // grey, and the faces where the floor's ramp stops either side; a team light strip runs round the
  // mouth where the frame meets the goal's walls
  const frameM = new THREE.MeshPhysicalMaterial({ color: 0xf1f3f6, roughness: 0.38, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.9 });
  const strip = new THREE.MeshBasicMaterial({ color: team.clone().multiplyScalar(3.4) });
  for (const part of [surf.frame, surf.ramps]) {
    const m = new THREE.Mesh(triGeo(part), frameM);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  {
    const RS = GOAL_EDGE_R;
    const pts: THREE.Vector3[] = [];
    const yl = Y + sideSign * (GOAL_POST_R + 3);
    for (let k = 0; k <= 4; k++) pts.push(new THREE.Vector3(-(W - 3), yl, 3 + ((H - RS - 3) * k) / 4));
    for (let k = 1; k < 12; k++) {
      const a = Math.PI - (k / 12) * (Math.PI / 2);
      pts.push(new THREE.Vector3(-(W - RS) + (RS - 3) * Math.cos(a), yl, H - RS + (RS - 3) * Math.sin(a)));
    }
    for (let k = 0; k < 12; k++) {
      const a = Math.PI / 2 - (k / 12) * (Math.PI / 2);
      pts.push(new THREE.Vector3(W - RS + (RS - 3) * Math.cos(a), yl, H - RS + (RS - 3) * Math.sin(a)));
    }
    for (let k = 0; k <= 4; k++) pts.push(new THREE.Vector3(W - 3, yl, H - RS - ((H - RS - 3) * k) / 4));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 160, 3.4, 6, false), strip));
  }
  // inside: solid dark panels carrying the net (sides, roof and back), lit by the team light
  const netM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide });
  simPatch(
    netM,
    /* glsl */ `
    // the flat floor is the pitch's own (its dark goal floor): drawing the net here too would fight it
    if (vSim.z < 0.5) discard;
    // seen from outside (a camera riding the back wall beside or behind the goal), the box is
    // see-through, like the arena's walls: any panel whose outer face is toward the camera goes
    {
      vec3 cs = vec3(cameraPosition.x * 100.0, -cameraPosition.z * 100.0, cameraPosition.y * 100.0);
      if (abs(cs.y) > ${(ARENA.Y + 5).toFixed(1)}) {
        bool outside = abs(vSim.x) > ${(W - 2).toFixed(1)}
          ? abs(cs.x) > abs(vSim.x) && cs.x * vSim.x > 0.0
          : (abs(vSim.y) > ${(ARENA.Y + D - 220).toFixed(1)} && abs(cs.y) > abs(vSim.y) + 1.0) || (vSim.z > ${(H - 80).toFixed(1)} && cs.z > vSim.z + 1.0);
        if (outside) discard;
      }
    }
    bool sideWall = abs(vSim.x) > ${(W - 2).toFixed(1)};
    // the curved back unrolled: across, and up the profile (depth plus height)
    vec2 uvb = vec2(vSim.x, vSim.z + abs(vSim.y) - ${ARENA.Y.toFixed(1)});
    vec2 uvn = sideWall ? vSim.yz : uvb;
    // a hex net strung in front of a dark padded panel: the wires catch the light, and their
    // shadow on the panel behind slides with the view (parallax), so the net reads as a net
    vec3 camSim = vec3(cameraPosition.x * 100.0, -cameraPosition.z * 100.0, cameraPosition.y * 100.0);
    vec3 vd = normalize(vSim - camSim);
    vec2 vt = sideWall ? vd.yz / max(0.25, abs(vd.x)) : vec2(vd.x, vd.z) / max(0.25, length(vd.yz));
    float fwn = length(fwidth(uvn)) / 30.0;
    float wire = 1.0 - smoothstep(0.0, 0.05 + fwn, bbHexEdge(uvn / 30.0));
    float shade = 1.0 - smoothstep(0.0, 0.1 + fwn, bbHexEdge((uvn + vt * 30.0) / 30.0));
    // far off the wires average out to a grey sheen instead of shimmering
    float far = smoothstep(0.15, 0.45, fwn);
    wire = mix(wire, 0.28, far);
    shade = mix(shade, 0.3, far);
    // the panel: joints every 2 m, darker in the net's shadow
    vec2 pq = uvn / 220.0;
    float joint = 1.0 - smoothstep(0.0, 0.02, min(abs(fract(pq.x) - 0.5), abs(fract(pq.y) - 0.5)) - 0.47);
    vec3 base = vec3(0.05, 0.055, 0.07) * (1.0 - joint * 0.5) * (1.0 - shade * 0.55);
    // brighter toward the mouth, darker at the back
    float depth = clamp((abs(vSim.y) - ${ARENA.Y.toFixed(1)}) / ${D.toFixed(1)}, 0.0, 1.0);
    diffuseColor.rgb = mix(base, vec3(0.78, 0.8, 0.84), wire * 0.6);
    vec3 tc = vec3(${team.r.toFixed(3)}, ${team.g.toFixed(3)}, ${team.b.toFixed(3)});
    // team light: the wires glow with it, and it pools low in the net
    float low = 1.0 - smoothstep(0.0, 260.0, vSim.z);
    vec3 bbEmit = tc * (wire * (0.2 - depth * 0.09) + 0.02 + low * 0.06 * (1.0 - shade * 0.5));
    `,
  );
  // the box: the floor ramping up into the back wall, the curve over into the roof, the sides joined
  // to both by rounded edges
  {
    const m = new THREE.Mesh(triGeo(surf.inner), netM);
    m.receiveShadow = true;
    g.add(m);
  }
  // team light along the back where it bends
  for (const z of [H - GOAL_TOP_R, GOAL_BACK_R]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2 * (W - GOAL_EDGE_R), 6, 6), strip);
    m.position.set(0, by - sideSign * 3, z);
    g.add(m);
  }
  // the housing round the box: dark structure, so nothing behind (the seats) shows into the goal
  // (outer slabs only: behind the back, outside the sides, over the roof; the mouth stays open)
  // (from behind the back wall the housing isn't drawn: the camera sees through to the pitch)
  const slabM = houseM.clone();
  simPatch(
    slabM,
    /* glsl */ `
    vec3 bbEmit = vec3(0.0);
    if (abs(cameraPosition.z * 100.0) > ${(ARENA.Y + 5).toFixed(1)}) discard;
    `,
  );
  const slab = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), slabM);
    g.add(m);
  };
  const ym = Y + sideSign * (D / 2 + 20);
  const P = GOAL_POST_R;
  // (each set 4 back from the panel it covers, so they never fight over the same depth; clear of the
  // rounded frame)
  slab(W * 2 + 2 * P + 128, 60, H + P + 64, 0, by + sideSign * 34, (H + P + 64) / 2 - 2);
  for (const sx of [-1, 1]) slab(60, D + 20, H + P + 64, sx * (W + P + 34), ym, (H + P + 64) / 2 - 2);
  slab(W * 2 + 2 * P + 128, D + 20, 60, 0, ym, H + P + 34);
  // team light round the housing's top, so it reads as part of the goal from the stands
  const edgeM = new THREE.MeshBasicMaterial({ color: team.clone().multiplyScalar(2.2) });
  const edge = (sx: number, sy: number, x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 14), edgeM);
    m.position.set(x, y, H + P + 66);
    g.add(m);
  };
  edge(W * 2 + 2 * P + 138, 14, 0, Y + sideSign * (D + 30));
  for (const sx of [-1, 1]) edge(14, D + 30, sx * (W + P + 65), ym);
  // the inner glow light
  const pl = new THREE.PointLight(team, 6, 14, 2);
  pl.position.set(0, Y + sideSign * (D - 200), H * 0.6);
  // (Chromebook mode: no point lights; each one is a loop in every lit pixel)
  if (!chromebook()) g.add(pl);
  // a goal in this net: every light on the goal strobes in the scorer's colour, then settles back
  const base = { strip: strip.color.clone(), edge: edgeM.color.clone() };
  const tmpC = new THREE.Color();
  g.add(goalPlane(sideSign, team));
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
    bakeSame(g);
    leanGoal(g, [frameM, slabM, strip, edgeM]);
  }
  return g;
}

/** Chromebook mode: a goal's frame, housing and lights as one mesh (gPart: which) with its light at the corners */
function leanGoal(g: THREE.Group, mats: THREE.Material[]): void {
  const parts: THREE.BufferGeometry[] = [];
  for (const o of [...g.children]) {
    const m = o as THREE.Mesh;
    const k = mats.indexOf(m.material as THREE.Material);
    if (!m.isMesh || k < 0) continue;
    m.updateMatrix();
    const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'normal') q.deleteAttribute(a);
    q.applyMatrix4(m.matrix);
    q.setAttribute('gPart', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(k), 1));
    parts.push(q);
    m.removeFromParent();
  }
  const col = (k: number) => ({ value: (mats[k] as THREE.MeshBasicMaterial).color });
  const mat = leanMat(
    `vec3 cs = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y) * 100.0;
     vec3 li = mix(uHemiG, uHemiS, 0.5 + 0.5 * normal.z) + uKeyC * max(dot(normal, uKeyD), 0.0);
     float f = 1.0 - abs(dot(normal, normalize(cs - position)));
     vL = gPart < 0.5 ? vec3(0.8, 0.83, 0.88) * li + uHemiS * f * f * f * 0.6 : gPart < 1.5 ? uHouse * li : gPart < 2.5 ? uStrip : uEdge;`,
    `void main(){ gl_FragColor = vec4(vL, 1.0); ${LEAN_TAIL} }`,
    '',
    {},
    { uHouse: { value: houseM.color }, uStrip: col(2), uEdge: col(3) },
  );
  mat.vertexShader = mat.vertexShader
    .replace('void main(){', 'attribute float gPart; uniform vec3 uHouse, uStrip, uEdge;\nvoid main(){')
    // (the housing isn't there for a camera behind the goal, which looks through it at the pitch)
    .replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition; if (gPart > 0.5 && gPart < 1.5 && abs(cs.y) > ${(ARENA.Y + 5).toFixed(1)}) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`);
  g.add(new THREE.Mesh(mergeGeometries(parts)!, mat));
}

/** merge the plain meshes under g that share a material (their transforms baked in, relative to g);
 * the materials stay the same objects, so colour changes (the goal flash) still show */
function bakeSame(g: THREE.Group): void {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const by = new Map<THREE.Material, THREE.Mesh[]>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || (m.material as THREE.ShaderMaterial).isShaderMaterial) return;
    (by.get(m.material) ?? by.set(m.material, []).get(m.material)!).push(m);
  });
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const keepUv = !!(mat as THREE.MeshStandardMaterial).map;
    const geos = list.map((m) => {
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && !(keepUv && k === 'uv')) geo.deleteAttribute(k);
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      return geo;
    });
    if (!geos.every((x) => Object.keys(x.attributes).sort().join() === Object.keys(geos[0].attributes).sort().join())) continue;
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list.some((m) => m.castShadow);
    mesh.receiveShadow = list.some((m) => m.receiveShadow);
    mesh.renderOrder = list[0].renderOrder;
    for (const m of list) m.removeFromParent();
    g.add(mesh);
  }
}

const PAD_HOT = new THREE.Color(1.0, 0.6, 0.14);

/** the energy in a pad's recess: rings running outward over a radial grille, filling back up
 * round the dial while the pad recharges (uK 0…1), bright when live */
/** every pad's energy disc in one instanced draw: its refill dial (k), whether it's live (l) and its own phase (p) per instance */
function padDiscMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uC: { value: PAD_HOT } },
    vertexShader: `attribute vec3 iState; varying vec2 vU; varying vec3 vS;
      void main(){ vU = position.xy; vS = iState; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vU; varying vec3 vS;
      void main(){
        float uK = vS.x, uLive = vS.y, t = uT + vS.z;
        float r = length(vU);
        float a = atan(vU.y, vU.x) / 6.2831853 + 0.5;
        // rings running outward, a radial grille, a hot core
        float rings = 0.5 + 0.5 * sin(r * 18.0 - t * 7.0);
        float grille = smoothstep(0.08, 0.0, abs(fract(a * 24.0) - 0.5) - 0.38);
        float core = exp(-r * r * 6.0);
        // recharging: the dial fills clockwise, dim
        float fill = step(a, uK);
        float on = mix(fill * 0.28, 1.0, uLive);
        float k = (0.35 + 0.65 * rings) * (1.0 - grille * 0.55) * smoothstep(1.0, 0.82, r) + core * 1.4 * uLive;
        // a thin bright edge
        k += smoothstep(0.05, 0.0, abs(r - 0.93)) * 1.2;
        gl_FragColor = vec4(uC * k * on * 0.9, 1.0);
      }`,
  });
}

/**
 * The boost pads, every part instanced (2026-12-02, perf): the bases (big, small), the energy discs, the
 * rim lights (big, small), the orbs' cores and shells and the pucks, eight draws for all 34 pads where
 * there were ~4 meshes each. A pad's state (refill, live, brightness) is per instance; a taken orb or
 * puck is scaled to nothing. `update` runs every frame from the arena.
 */
/**
 * Chromebook mode's pads: all 34 of them in three draws and nothing sent but each one's countdown. The
 * plinths, rim lights, orbs and pucks are one mesh (gPart: 0 plinth, 1 rim light, 2 orb, 3 puck), the discs
 * and the orbs' shells another (4, 5), the sparks the third; the shaders do the bobbing, the turning and
 * the going dark.
 */
function leanPads(): ReturnType<typeof pads> {
  const group = new THREE.Group();
  const N = PADS.length;
  const uPad = { value: new Float32Array(N) };
  const uT = { value: 0 };
  const HOT = `vec3(${PAD_HOT.r.toFixed(3)}, ${PAD_HOT.g.toFixed(3)}, ${PAD_HOT.b.toFixed(3)})`;
  const lathe = (R: number, h: number, rr: number) => new THREE.LatheGeometry([[0.001, h - 3], [rr, h], [R - 4, h - 1], [R + 4, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 12).rotateX(Math.PI / 2);
  const rim = (R: number, n: number, z: number) => mergeGeometries(Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return new THREE.PlaneGeometry(R * 0.32, 5).rotateZ(a + Math.PI / 2).translate(Math.cos(a) * R, Math.sin(a) * R, z + 1.5);
  }))!;
  const big = [[lathe(176, 12, 118), 0], [rim(150, 8, 14), 1], [new THREE.IcosahedronGeometry(52, 1), 2]] as const;
  const small = [[lathe(108, 7, 66), 0], [rim(90, 6, 8.8), 1], [new THREE.CylinderGeometry(30, 34, 9, 10).rotateX(Math.PI / 2), 3]] as const;
  const disc = new THREE.CircleGeometry(1, 14);
  const shellG = new THREE.IcosahedronGeometry(64, 1);
  const join = (of: (p: (typeof PADS)[number]) => (readonly [THREE.BufferGeometry, number])[]) =>
    mergeGeometries(PADS.flatMap((p, i) => of(p).map(([g, part]) => {
      const o = g.index ? g.toNonIndexed() : g.clone();
      o.deleteAttribute('uv');
      const n = o.attributes.position.count;
      o.setAttribute('aPad', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, k) => [p.x, p.y, i, part][k % 4]), 4));
      return o;
    })))!;
  const decl = `attribute vec4 aPad; uniform float uPad[${N}]; uniform float uT;`;
  const live = `int bbI = int(aPad.z + 0.5); float wait = uPad[bbI]; float on = wait <= 0.0 ? 1.0 : 0.0; float part = aPad.w; bool isBig = bbI < ${PADS.filter((p) => p.big).length};`;
  const turn = 'float an = uT * sp; mat2 rt = mat2(cos(an), sin(an), -sin(an), cos(an));';
  const solid = leanMat(
    `${live}
     vec3 q = position, n = normal;
     if (part > 1.5) {
       float sp = part < 2.5 ? 0.8 : 1.5; ${turn}
       q.xy = rt * q.xy; n.xy = rt * n.xy;
       q = q * on + vec3(0.0, 0.0, part < 2.5 ? 120.0 + sin(uT * 2.2 + aPad.z) * 10.0 : 24.0 + sin(uT * 3.0 + aPad.z) * 3.0);
     }
     mvPosition = modelViewMatrix * vec4(q + vec3(aPad.xy, 0.0), 1.0);
     vec3 li = mix(uHemiG, uHemiS, 0.5 + 0.5 * n.z) + uKeyC * max(dot(n, uKeyD), 0.0);
     vL = part < 0.5 ? vec3(0.035, 0.041, 0.056) * li * 1.4
       : part < 1.5 ? ${HOT} * (on > 0.5 ? 2.6 + 0.6 * sin(uT * 4.0 + aPad.z) : 0.35)
       : part < 2.5 ? vec3(2.1, 0.9, 0.12) : vec3(1.0, 0.43, 0.05) * li + ${HOT} * 2.6;`,
    `void main(){ gl_FragColor = vec4(vL, 1.0); ${LEAN_TAIL} }`,
    '',
    {},
    { uPad, uT },
  );
  solid.vertexShader = solid.vertexShader.replace('void main(){', `${decl}\nvoid main(){`);
  const a = new THREE.Mesh(join((p) => (p.big ? [...big] : [...small])), solid);
  const add = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPad, uT },
    vertexShader: `${decl} varying vec2 vU; varying vec3 vS; varying float vF; varying vec3 vP;
      void main(){ ${live}
        vec3 q = position; vF = -1.0; vP = position; vU = position.xy;
        vS = vec3(on > 0.5 ? 1.0 : 1.0 - min(1.0, wait / (isBig ? 10.0 : 4.0)), on, aPad.z * 0.37);
        vec3 n = normal;
        if (part < 4.5) { q.xy *= isBig ? 118.0 : 66.0; q.z = isBig ? 9.6 : 4.6; }
        else { float sp = 0.8; ${turn} q.xy = rt * q.xy; n.xy = rt * n.xy; q = q * on + vec3(0.0, 0.0, 120.0 + sin(uT * 2.2 + aPad.z) * 10.0); }
        vec4 mv = modelViewMatrix * vec4(q + vec3(aPad.xy, 0.0), 1.0);
        if (part > 4.5) vF = 1.0 - abs(dot(normalize(normalMatrix * n), normalize(mv.xyz)));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; varying vec2 vU; varying vec3 vS; varying float vF; varying vec3 vP;
      void main(){
        if (vF >= 0.0) {
          vec3 q = normalize(vP) * 3.0;
          float cr = 0.5 + 0.5 * sin(q.x * 3.1 + uT * 3.0) * sin(q.y * 2.7 - uT * 2.3) * sin(q.z * 3.3 + uT * 1.7);
          gl_FragColor = vec4(${HOT} * (vF * vF * 1.8 + smoothstep(0.7, 1.0, cr) * 0.5) * 0.75, 1.0);
          return;
        }
        float r = length(vU), a = atan(vU.y, vU.x) / 6.2831853 + 0.5;
        float rings = 0.5 + 0.5 * sin(r * 18.0 - (uT + vS.z) * 7.0);
        float grille = smoothstep(0.08, 0.0, abs(fract(a * 24.0) - 0.5) - 0.38);
        float k = (0.35 + 0.65 * rings) * (1.0 - grille * 0.55) * smoothstep(1.0, 0.82, r) + exp(-r * r * 6.0) * 1.4 * vS.y + smoothstep(0.05, 0.0, abs(r - 0.93)) * 1.2;
        gl_FragColor = vec4(${HOT} * k * mix(step(a, vS.x) * 0.28, 1.0, vS.y) * 0.9, 1.0);
      }`,
  });
  const b = new THREE.Mesh(join((p) => (p.big ? [[disc, 4], [shellG, 5]] : [[disc, 4]])), add);
  b.renderOrder = 3;
  const pos: number[] = [], seed: number[] = [];
  PADS.forEach((p, k) => {
    for (let i = 0; i < (p.big ? 14 : 6); i++) {
      const t = Math.random() * Math.PI * 2, r = (p.big ? 110 : 60) * Math.sqrt(Math.random());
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
      void main(){ float h = seed.y > 0.5 ? 320.0 : 110.0; float ph = fract(uT * (seed.y > 0.5 ? 0.45 : 0.7) + seed.x);
        vec3 p = position; p.z = ph * h; p.xy += vec2(sin(uT * 2.0 + seed.x * 30.0), cos(uT * 1.7 + seed.x * 20.0)) * 6.0;
        vA = (1.0 - ph) * smoothstep(0.0, 0.08, ph) * (uPad[int(seed.z + 0.5)] <= 0.0 ? 1.0 : 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((seed.y > 0.5 ? 0.08 : 0.055) * 650.0 / max(0.5, -mv.z), 1.0, 24.0); }`,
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

function pads(): { group: THREE.Group; update: (t: number, padT: ArrayLike<number>) => void } {
  const group = new THREE.Group();
  // the bases: a bevelled metal plinth with a recess for the energy disc
  const plinth = (R: number, h: number, rr: number) => {
    const pts = [
      [0.001, h - 3],
      [rr - 2, h - 3],
      [rr, h],
      [rr + 6, h + 1.5],
      [R - 10, h + 1.5],
      [R - 4, h - 1],
      [R, 2],
      [R + 4, 0],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    // (Chromebook mode: a plain three-step profile at a dozen sides)
    const g = chromebook() ? new THREE.LatheGeometry([pts[0], pts[2], pts[5], pts[pts.length - 1]], 12) : new THREE.LatheGeometry(pts, 48);
    g.rotateX(Math.PI / 2);
    return g;
  };
  const baseBig = plinth(176, 12, 118);
  const baseSmall = plinth(108, 7, 66);
  const baseM = new THREE.MeshStandardMaterial({ color: 0x2a2e37, roughness: 0.28, metalness: 0.85 });
  const discG = new THREE.CircleGeometry(1, chromebook() ? 14 : 56);
  // rim lights: a ring of short lit segments round the plinth's shoulder
  const rimSeg = (R: number, n: number, z: number) => {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const seg = new THREE.BoxGeometry(R * 0.32, 4, 2.4);
      seg.rotateZ(a + Math.PI / 2);
      seg.translate(Math.cos(a) * R, Math.sin(a) * R, z);
      parts.push(seg);
    }
    return mergeGeometries(parts);
  };
  const rimBig = rimSeg(150, chromebook() ? 8 : 12, 14);
  const rimSmall = rimSeg(90, chromebook() ? 6 : 8, 8.8);
  // the big orb: a white-hot core in a glowing fresnel shell with a crackle of energy
  const coreM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 0.9, 0.12) });
  const shellM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uC: { value: PAD_HOT } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = 1.0 - abs(dot(vN, vV));
        vec3 q = normalize(vP) * 3.0;
        float crackle = 0.5 + 0.5 * sin(q.x * 3.1 + uT * 3.0) * sin(q.y * 2.7 - uT * 2.3) * sin(q.z * 3.3 + uT * 1.7);
        float k = pow(f, 2.0) * 1.8 + smoothstep(0.7, 1.0, crackle) * 0.5;
        gl_FragColor = vec4(uC * k * 0.75, 1.0); }`,
  });
  // (Chromebook mode: the big pads' orbs and pucks at lower detail)
  const coreG = new THREE.IcosahedronGeometry(52, chromebook() ? 1 : 4);
  const shellG = new THREE.IcosahedronGeometry(64, chromebook() ? 1 : 4);
  // the small pads' puck: a short glowing cylinder hovering over the disc
  const puckG = new THREE.CylinderGeometry(30, 34, 9, chromebook() ? 10 : 32).rotateX(Math.PI / 2);
  const puckM = new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: PAD_HOT, emissiveIntensity: 2.6, roughness: 0.25, metalness: 0.2 });
  const bigs = PADS.filter((p) => p.big), smalls = PADS.filter((p) => !p.big);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  const place = (im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, scale = 1, rz = 0) =>
    im.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(Z, rz), s3.setScalar(scale)));
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
    const im = new THREE.InstancedMesh(g, m, n);
    group.add(im);
    return im;
  };
  // the bases
  const baseB = inst(baseBig, baseM, bigs.length), baseS = inst(baseSmall, baseM, smalls.length);
  baseB.receiveShadow = baseS.receiveShadow = true;
  bigs.forEach((p, i) => place(baseB, i, p.x, p.y, 0));
  smalls.forEach((p, i) => place(baseS, i, p.x, p.y, 0));
  // the discs, all in one
  const dg = discG.clone();
  const state = new THREE.InstancedBufferAttribute(new Float32Array(PADS.length * 3), 3);
  state.setUsage(THREE.DynamicDrawUsage);
  dg.setAttribute('iState', state);
  const discM = padDiscMat();
  const discs = inst(dg, discM, PADS.length);
  discs.renderOrder = 3;
  PADS.forEach((p, k) => place(discs, k, p.x, p.y, p.big ? 9.6 : 4.6, p.big ? 118 : 66));
  // the rim lights: a colour per instance carries each pad's brightness
  const rimM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const rimB = inst(rimBig, rimM, bigs.length), rimS = inst(rimSmall, rimM, smalls.length);
  bigs.forEach((p, i) => place(rimB, i, p.x, p.y, 0));
  smalls.forEach((p, i) => place(rimS, i, p.x, p.y, 0));
  // the orbs (big pads) and the pucks (small)
  const shellI = shellM.clone();
  shellI.vertexShader = shellM.vertexShader.replace('vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal);', 'vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);');
  shellI.uniforms = shellM.uniforms;
  const cores = inst(coreG, coreM, bigs.length), shells = inst(shellG, shellI, bigs.length);
  shells.renderOrder = 8;
  const pucks = inst(puckG, puckM, smalls.length);
  pucks.castShadow = false;
  for (const im of [discs, cores, shells, pucks]) {
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  const col = new THREE.Color();
  const update = (t: number, padT: ArrayLike<number>) => {
    let bi = 0, si = 0;
    for (let k = 0; k < PADS.length; k++) {
      const p = PADS[k];
      const live = padT[k] <= 0;
      // (a big pad takes 10 s to come back, a small one 4)
      const k01 = live ? 1 : 1 - Math.min(1, padT[k] / (p.big ? 10 : 4));
      state.setXYZ(k, k01, live ? 1 : 0, k * 0.37);
      col.copy(PAD_HOT).multiplyScalar(live ? 2.6 + 0.6 * Math.sin(t * 4 + k) : 0.35);
      if (p.big) {
        rimB.setColorAt(bi, col);
        const z = 120 + Math.sin(t * 2.2 + k) * 10;
        place(cores, bi, p.x, p.y, z, live ? 1 : 0, t * 0.8);
        place(shells, bi, p.x, p.y, z, live ? 1 : 0, t * 0.8);
        bi++;
      } else {
        rimS.setColorAt(si, col);
        place(pucks, si, p.x, p.y, 24 + Math.sin(t * 3 + k) * 3, live ? 1 : 0, t * 1.5);
        si++;
      }
    }
    state.needsUpdate = true;
    for (const im of [rimB, rimS]) if (im.instanceColor) im.instanceColor.needsUpdate = true;
    for (const im of [cores, shells, pucks]) im.instanceMatrix.needsUpdate = true;
  };
  update(0, new Array(PADS.length).fill(0));
  // sparks rising off every live pad (one draw: each spark knows its pad and phase)
  const N = 22;
  const pos: number[] = [];
  const seed: number[] = [];
  const live: number[] = [];
  PADS.forEach((p, k) => {
    const n = p.big ? N : 8;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (p.big ? 110 : 60) * Math.sqrt(Math.random());
      pos.push(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 0);
      seed.push(Math.random(), p.big ? 1 : 0, k);
      live.push(1);
    }
  });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
  const sparkLive = new THREE.Float32BufferAttribute(live, 1);
  sg.setAttribute('live', sparkLive);
  const sm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uC: { value: PAD_HOT }, uPx: { value: 1 } },
    vertexShader: `attribute vec3 seed; attribute float live; uniform float uT; uniform float uPx; varying float vA;
      void main(){ float h = seed.y > 0.5 ? 320.0 : 110.0; float ph = fract(uT * (seed.y > 0.5 ? 0.45 : 0.7) + seed.x);
        vec3 p = position; p.z = ph * h; p.xy += vec2(sin(uT * 2.0 + seed.x * 30.0), cos(uT * 1.7 + seed.x * 20.0)) * 6.0;
        vA = (1.0 - ph) * smoothstep(0.0, 0.08, ph) * live;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((seed.y > 0.5 ? 0.08 : 0.055) * 650.0 * uPx / max(0.5, -mv.z), 1.0, 24.0); }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float k = smoothstep(0.5, 0.0, d);
      gl_FragColor = vec4(uC * 1.4 * k * vA, 1.0); }`,
  });
  const sparks = new THREE.Points(sg, sm);
  sparks.frustumCulled = false;
  sparks.renderOrder = 9;
  group.add(sparks);
  return {
    group,
    update(t, padT) {
      for (const m of [shellM, sm, discM]) m.uniforms.uT.value = t;
      update(t, padT);
      const sl = sparkLive.array as Float32Array;
      for (let i = 0; i < sl.length; i++) sl[i] = padT[seed[i * 3 + 2]] <= 0 ? 1 : 0;
      sparkLive.needsUpdate = true;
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
  // (Chromebook mode: the canvas at half resolution: a quarter of the upload when the news changes)
  const BS = chromebook() ? 0.5 : 1;
  const c = document.createElement('canvas');
  c.width = 4096 * BS;
  c.height = 64 * BS;
  const CW = 4096;
  const x = c.getContext('2d')!;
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
  const x = c.getContext('2d')!;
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
  const { p: per, len } = perimeter(6, chromebook() ? 500 : 250, chromebook() ? 8 : 12);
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
  const { p: per, len } = perimeter(4, 160, 10);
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
  const x = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  let shown = -1;
  const score = (v: number) => {
    if (v === shown) return;
    shown = v;
    x.fillStyle = '#000';
    x.fillRect(0, 0, 512, 128);
    x.fillStyle = '#fff';
    x.font = '800 92px "Unbounded", "Titillium Web", Arial, sans-serif';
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
        if (a < ${(ARENA.GOAL_W + GOAL_POST_R + 26).toFixed(1)} && z < ${(ARENA.GOAL_H + GOAL_POST_R + 26).toFixed(1)}) discard;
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
  root.add(goals[-1], goals[1]);
  // which net last took a goal, and when
  let lastScore: [number, number] | null = null;
  let flashSide = 0, flashT = -99, flashCol: THREE.Color | null = null;
  // Heatseeker: the net the ball is after, how hot, and each net's eased glow
  let heatDir = 0, heatHot = 0;
  const heatK: Record<number, number> = { [-1]: 0, [1]: 0 };
  const pd = lean ? leanPads() : pads();
  root.add(pd.group);
  const scr = screens();
  setScreenTexture(scr.tex);
  // the boards round the glass: all the way round in the park, up to the goal armour in the city
  const mouth = ARENA.GOAL_W + GOAL_POST_R + 30;
  const boards: Record<MapId, { group: THREE.Group; leds: THREE.Material[] }> = { park: { group: new THREE.Group(), leds: [] }, tokyo: { group: new THREE.Group(), leds: [] } };
  for (const [id, clear] of [['park', mouth], ['tokyo', 4400]] as [MapId, number][]) {
    const b = ribbon(uT, uEx, 345, 104, clear);
    boards[id].group.add(b.mesh);
    boards[id].leds.push(b.mat);
    root.add(boards[id].group);
  }
  const guard = [armour(-1, BLUE, uT, uEx), armour(1, ORANGE, uT, uEx)];
  for (const a of guard) boards.tokyo.group.add(a.mesh);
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
  const view: ArenaView = {
    root,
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
      turf.setOn(map.theme.pattern < 3.5 && !lean);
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
      TH.uCityK.value = map.id === 'tokyo' ? 1 : 0;
      {
        // (the key light's direction in three's frame → the sim's: x, −z, y)
        const [kx, ky, kz] = t.keyDir;
        const h = Math.hypot(kx, kz) || 1;
        // (no sun's shadow under the grey of rain or a storm)
        const k = map.id !== 'park' || t.disc <= 0 ? 0 : t.id === 'morning' ? 0.8 : t.id === 'sunset' ? 0.62 : t.id === 'day' ? 0.85 : 0;
        TH.uSunSh.value.set(kx / h, -kz / h, Math.max(0.01, ky) / h, k);
      }
      houseM.color.setRGB(...th.trim).multiplyScalar(0.05 + 0.07 * t.day);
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
      w.view.setLook(t, map);
      w.far?.setLook(t, t.keyDir);
      // (the floodlights' beams stand out in thick air: solid shafts in fog, bright in the rain;
      // Chromebook mode: none, a lot of see-through overdraw for an integrated GPU)
      w.beams.group.visible = t.floods && !lean;
      w.beams.mat.uniforms.uK.value = (0.06 + 0.5 * (1 - t.day)) * (map.id === 'tokyo' ? 0.5 : 1) * (({ fog: 1.8, blizzard: 1.6, storm: 1.45, rain: 1.3, snow: 1.2, cloudy: 1.05 } as Record<string, number>)[t.wx ?? ''] ?? 1);
      // the weather: snow (a blizzard's driven sideways on a gale), or rain
      const frosty = map.theme.frost > 0.5;
      snow.visible = frosty;
      const gale = t.wx === 'blizzard';
      (snow.userData.set as (a: number, w: number) => void)(gale ? 1.5 : 0.8, gale ? 2.2 : 0.9);
      const wet = !frosty && (t.wx === 'rain' || t.wx === 'storm');
      rain.group.visible = wet;
      rain.set(t.wx === 'storm' ? 0.8 : 0.45, t.wx === 'storm' ? 1 : 0);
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
        // (the lock eases in and out, so a turn-round fades one net and lights the other)
        heatK[s] += ((s === heatDir ? heatHot : 0) - heatK[s]) * 0.12;
        goals[s].userData.flash(t - flashT, s === flashSide ? flashCol : null, heatK[s], s === 1 ? BLUE : ORANGE, t);
      }
      pd.update(t, padT);
    },
  };
  view.setLook(curTime, curMap);
  return view;
}
