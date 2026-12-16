import { rainfall } from './weather.ts';
import * as THREE from 'three';
import { mergeStatic } from '../../core/mergeStatic';
import { chromebook } from '../../core/chromebook';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ARENA, CORNER_R, GOAL_BACK_R, GOAL_EDGE_R, GOAL_POST_R, goalSurfaces, GOAL_TOP_R, octCore, PADS, rampR, taperXs, type TriMesh } from '../sim/arena.ts';
import { MAPS, TIMES, type MapId, type MapLook, type TimeLook } from './looks.ts';
import { buildSurround, type SurroundView } from './surround.ts';
import { buildSpectacle, type Spectacle } from './spectacle.ts';
import { uWear, uWearOn, WEAR_SPAN } from './wear.ts';
import { ultras } from './ultras.ts';

/**
 * The stadium, authored in the simulation's own frame (cm, z up) under one root group that turns it
 * into three's metres / y-up. The pitch (mown stripes, painted lines, team halves) and the shell (the
 * rounded ramps and the glass walls with their hex panels, cut away at the goal mouths) are built from
 * the same shape as the collision distance field. Then the goals and their nets, the boost pads, the
 * stands and the crowd, the light rings, the LED boards and the two screens.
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
  /** caustics thrown over the pitch from the waves above (the sea floor arena), and their clock */
  uCaus: { value: 0 },
  uClock: { value: 0 },
  /** a low sun's shadow of the stands (and the roof) over the pitch: toward the sun (sim x, y), the
   * tangent of its height, how dark; and the rim that casts it (offset out from the wall, its height) */
  uSunSh: { value: new THREE.Vector4(0, 1, 10, 0) },
  uRim: { value: new THREE.Vector2(6600, 4300) },
  /** the canopy over the upper tier is up (its shadow falls across the crowd) */
  uRoofOn: { value: 0 },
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
uniform float uPattern, uLineGlow, uFrost, uCaus, uClock;
uniform sampler2D uWear;
uniform float uWearOn;
uniform vec4 uSunSh;
uniform float uRoofOn;
uniform float uWet;
uniform vec2 uRim;
float bbHash(vec2 p){ p = fract(p*vec2(233.34,851.73)); p += dot(p, p+23.45); return fract(p.x*p.y); }
float bbNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(bbHash(i), bbHash(i+vec2(1,0)), u.x), mix(bbHash(i+vec2(0,1)), bbHash(i+vec2(1,1)), u.x), u.y); }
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
// in the stands' shadow? From p, toward the sun, how far to the rim of the bowl (the octagon pushed
// out by the rim's offset); shaded if the rim stands higher than the sun's ray is by then (soft edge)
float bbStandShade(vec3 p){
  if (uSunSh.w <= 0.0) return 0.0;
  vec2 s = uSunSh.xy;
  float Xb = ${ARENA.X.toFixed(1)} + uRim.x, Yb = ${ARENA.Y.toFixed(1)} + uRim.x;
  float t = 1e6;
  if (abs(s.x) > 1e-4) t = min(t, (sign(s.x) * Xb - p.x) / s.x);
  if (abs(s.y) > 1e-4) t = min(t, (sign(s.y) * Yb - p.y) / s.y);
  vec2 dn = vec2(sign(s.x), sign(s.y)) * 0.7071;
  float den = dot(dn, s);
  if (den > 1e-4) t = min(t, ((${ARENA.CORNER.toFixed(1)} + uRim.x * 1.4142) * 0.7071 - dot(dn, p.xy)) / den);
  float over = (uRim.y - p.z) - max(t, 0.0) * uSunSh.z;
  return smoothstep(-350.0, 350.0, over) * uSunSh.w;
}
// in the roof's shadow? From p (in the stands), up toward the sun to the canopy's height: whether the
// ray comes out under the canopy (between its inner edge and its back), soft at the edge
float bbRoofShade(vec3 p){
  if (uRoofOn < 0.5 || uSunSh.w <= 0.0 || p.z > 6600.0) return 0.0;
  vec2 q = abs(p.xy + uSunSh.xy * (6650.0 - p.z) / uSunSh.z);
  float off = max(max(q.x - ${ARENA.X.toFixed(1)}, q.y - ${ARENA.Y.toFixed(1)}), (q.x + q.y - ${ARENA.CORNER.toFixed(1)}) * 0.7071);
  return smoothstep(5450.0, 5750.0, off) * (1.0 - smoothstep(9600.0, 9900.0, off));
}
// caustics: two drifting layers of a warped sine lattice, bright where the folds bunch up
float bbCaus(vec2 p, float t){ float c = 0.0;
  for (int k = 0; k < 2; k++){ float s = k == 0 ? 1.0 : -1.0;
    vec2 q = p * (k == 0 ? 1.0 : 1.37) + vec2(t * 0.21, -t * 0.17) * s;
    q += 0.6 * vec2(sin(q.y * 1.7 + t * 0.9), sin(q.x * 1.5 - t * 0.8));
    q += 0.35 * vec2(sin(q.y * 3.1 - t * 1.3), sin(q.x * 2.9 + t * 1.1));
    vec2 w = abs(sin(q * 1.9)); c += pow(1.0 - min(w.x, w.y), 7.0); }
  return c * 0.6; }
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

/** Frostpeak's pitch: the snow swept off it into banks along the walls (wider here and there, piled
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
  /** the menus' showroom: only the grass and the scenery and sky past it (no bowl, goals, pads, lights) */
  showroom(on: boolean): void;
  /** Heatseeker: the goal the ball is hunting (+1 orange's, −1 blue's, 0 none) pulses in the sender's
   * colour, harder the hotter (k 0…1) */
  heatTarget(dir: number, k: number): void;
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
    float seamS = 0.0;
    float bbH = 0.0;
    float stripeK = 1.0;
    #ifdef BB_LEAN
    // Chromebook mode: the turf's colour (pattern, patches, each stripe's shade, darker under the
    // walls) is the same all match: baked once (see pitch()) and read back, the day's light and the
    // view's sheen on the stripes put on live
    if (uTurfOn > 0.5) {
      vec4 tb = texture2D(uTurfMap, P * vec2(${(0.5 / ARENA.X).toExponential(6)}, ${(0.5 / (ARENA.Y + ARENA.GOAL_D)).toExponential(6)}) + 0.5);
      band = tb.a;
      col = tb.rgb * tb.rgb * mix(0.85, 1.0, uDay);
      col *= 1.0 + (0.07 + 0.11 * abs(lean)) * (band * 2.0 - 1.0) * (1.0 - synth);
      if (synth > 0.5) {
        float sHex = bbHexEdge(P / 300.0);
        seamS = (1.0 - smoothstep(0.0, 0.025 + fw / 600.0, sHex)) * (1.0 - smoothstep(4.0, 14.0, fw));
      }
    } else
    #endif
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
      // synthetic turf: hex panels with lit seams
      // (only on a synthetic pitch: every other arena skips the hex maths)
      if (synth > 0.5) {
        float sHex = bbHexEdge(P / 300.0);
        seamS = (1.0 - smoothstep(0.0, 0.025 + fw / 600.0, sHex)) * (1.0 - smoothstep(4.0, 14.0, fw));
        col *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.2, sHex));
      }
      #ifdef BB_LEAN
      // (the bake: the turf's colour without the light of day or the view's sheen, and the stripe)
      if (uTurfBake > 0.5) {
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
    // the goal line
    float gl = (1.0 - smoothstep(30.0 - aa, 30.0 + aa, abs(abs(P.y) - ${ARENA.Y.toFixed(1)}))) * step(abs(P.x), ${ARENA.GOAL_W.toFixed(1)});
    vec3 lineC = uLine;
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
    // Frostpeak: the pitch under snow. Deeper toward the walls and in long drifts the wind has laid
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
    // the sea floor arena: the waves' caustics dancing over the turf, a cooler cast
    // (a uniform branch: every other arena skips the work, not just multiplies it by nothing)
    float cz = uCaus > 0.0 ? bbCaus(P / 330.0, uClock) * uCaus * (1.0 - smoothstep(25.0, 90.0, fw)) * (1.0 - gIn) : 0.0;
    col *= 1.0 + cz * 1.25;
    col = mix(col, col * vec3(0.88, 1.04, 1.06), min(uCaus, 1.0) * 0.2);
    // the stands' long shadow from a low sun: out of the direct light, lit by the blue of the sky
    #ifndef BB_LEAN
    col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vec3(P, 0.0)) * (1.0 - gIn));
    #endif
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
    diffuseColor.rgb *= col;
    float glowK = mix(1.0, 0.45, uDay);
    #ifdef BB_LEAN
    #define BB_LINE_EMIT 1.0
    #else
    // (full mode: paint doesn't glow; at night the floodlights do the work)
    #define BB_LINE_EMIT 0.35
    #endif
    vec3 bbEmit = vec3(bbSpark) + lineC * L * (mix(0.09, 0.03, uDay) * BB_LINE_EMIT + uLineGlow * mix(1.6, 0.9, uDay)) + lineC * halo * (0.02 * BB_LINE_EMIT + uLineGlow * 0.3) * mix(1.0, 0.45, uDay) + team * glowK * (bnd * 1.6 + gl * 2.4 + gIn * (1.0 - smoothstep(0.0, 0.05, hex)) * 0.5)
      + mix(lineC, team, 0.5 + 0.5 * sign(P.y) * smoothstep(0.0, 4000.0, abs(P.y))) * seamS * (0.25 + 0.35 * (1.0 - uDay)) * (1.0 - gIn);
    `,
    uSnow,
    'uniform float uSnowOn;\nuniform float uSnowBake;\nuniform sampler2D uSnowMap;\nuniform sampler2D uSnowMap2;\nuniform float uTurfOn;\nuniform float uTurfBake;\nuniform sampler2D uTurfMap;\n',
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
    // Chromebook mode: the turf's colour baked too (mipmapped, so the stripes don't shimmer far off)
    const turfRT = lean
      ? new THREE.WebGLRenderTarget(1024, Math.round((1024 * (ARENA.Y + ARENA.GOAL_D)) / ARENA.X), { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 })
      : null;
    let turfFor = '';
    m.onBeforeRender = (r) => {
      if (turfRT) {
        const tk = `${TH.uPattern.value}:${TH.uPitchA.value.getHexString()}:${TH.uPitchB.value.getHexString()}`;
        if (tk !== turfFor) {
          turfFor = tk;
          const was = r.getRenderTarget();
          const cc = r.getClearColor(new THREE.Color());
          const ca = r.getClearAlpha();
          uSnow.uTurfOn.value = 0;
          uSnow.uTurfBake.value = 1;
          uSnow.uTurfMap.value = blank;
          r.setClearColor(0x000000, 0);
          r.setRenderTarget(turfRT);
          r.clear(true, false, false);
          r.render(bakeScene, cam);
          r.setRenderTarget(was);
          r.setClearColor(cc, ca);
          uSnow.uTurfBake.value = 0;
          uSnow.uTurfMap.value = turfRT.texture;
          uSnow.uTurfOn.value = 1;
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
  }
  return m;
}

/** the snowy pitch's baked layout (see pitch()) */
const uSnow = {
  uSnowOn: { value: 0 },
  uSnowBake: { value: 0 },
  uSnowMap: { value: null as THREE.Texture | null },
  uSnowMap2: { value: null as THREE.Texture | null },
  uTurfOn: { value: 0 },
  uTurfBake: { value: 0 },
  uTurfMap: { value: null as THREE.Texture | null },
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
          uniform float uPattern, uFrost, uCaus, uClock;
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
            return mix(mix(gh(i), gh(i + vec2(1, 0)), u.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), u.x), u.y); }
          float bbCausV(vec2 p, float t){ float c = 0.0;
            for (int k = 0; k < 2; k++){ float s = k == 0 ? 1.0 : -1.0;
              vec2 q = p * (k == 0 ? 1.0 : 1.37) + vec2(t * 0.21, -t * 0.17) * s;
              q += 0.6 * vec2(sin(q.y * 1.7 + t * 0.9), sin(q.x * 1.5 - t * 0.8));
              q += 0.35 * vec2(sin(q.y * 3.1 - t * 1.3), sin(q.x * 2.9 + t * 1.1));
              vec2 w = abs(sin(q * 1.9)); c += pow(1.0 - min(w.x, w.y), 7.0); }
            return c * 0.6; }`,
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
          // Frostpeak: frost on the blades; none growing up through the banks and the patches of snow
          float buried = 0.0;
          if (uFrost > 0.5) {
            ${winterGLSL('gn')}
            buried = max(wBank, wPatch) * smoothstep(38.0, 64.0, bbLineD(P) + 22.0);
            col = mix(col, mix(col * 1.1, vec3(0.5, 0.58, 0.6) * mix(0.75, 1.0, uDay), 0.5), wFrost * 0.6 * (1.0 - L));
          }
          if (uCaus > 0.0) col *= 1.0 + bbCausV(P / 330.0, uClock) * uCaus * 1.25;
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
    vec3 col = mix(uPitchA * 0.62, uWall, smoothstep(40.0, 260.0, z));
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
    if (uCaus > 0.0) col *= 1.0 + bbCaus(vec2(vBB.x, z) / 330.0, uClock) * uCaus * 1.3 * (1.0 - smoothstep(25.0, 90.0, fwidth(vBB.x)));
    #ifndef BB_LEAN
    col *= mix(vec3(1.0), vec3(0.4, 0.46, 0.62), bbStandShade(vSim));
    #endif
    diffuseColor.rgb *= col;
    float stripe = smoothstep(14.0, 0.0, abs(z - 330.0)) ;
    float seam = 1.0 - smoothstep(0.0, 0.05, hex);
    vec3 bbEmit = teamMix * (stripe * mix(2.2, 1.3, uDay) + seam * 0.08 * smoothstep(80.0, 300.0, z) * (1.0 - uDay));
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
    a += near * near * (0.06 + hexL * 0.3);
    a = mix(a, a * 0.22, bbBack);
    diffuseColor.a = clamp(a, 0.0, 1.0);
    float night = mix(1.0, 0.45, uDay);
    // (the frames: dark metal by day, a team-lit edge at night)
    vec3 bbEmit = team * frameLine * frame * ${ceil ? '0.0' : '0.55'} * night * mix(1.0, 0.2, uDay)
      + team * hexB * (0.08 + 0.06 * pulse) * ${ceil ? '0.3' : '(0.4 + lower * 0.6)'} * night
      + team * hexL * (0.025 + 0.02 * pulse) * night
      + mix(team, vec3(0.9, 0.95, 1.0), 0.2) * near * near * (hexL * 0.9 + 0.08);
    bbEmit *= 1.0 - bbBack * 0.7;
    `;
  if (chromebook()) {
    // Chromebook mode: the glass covers most of the screen, so it's drawn unlit: the tint, the frames,
    // the big honeycomb in team light, a sheen toward grazing angles and the panels round the ball and
    // the cars, without the physical lighting, the fine honeycomb or the smudges
    const lg = (ceil: boolean) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: uT, uNear, uDay, ...TH },
        vertexShader: `varying vec3 vSim; varying vec2 vBB; varying vec3 vView;
          #include <fog_pars_vertex>
          void main(){ vSim = position; vBB = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vView = mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
          }`,
        fragmentShader: `${GLSL_COMMON}
          uniform float uTime; uniform vec4 uNear[9];
          varying vec3 vSim; varying vec2 vBB; varying vec3 vView;
          #include <fog_pars_fragment>
          void main(){
            ${ceil ? '' : GOAL_CUT}
            float tw = smoothstep(-3000.0, 3000.0, vSim.y);
            vec3 team = mix(vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}), vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)}), tw);
            float z = vSim.z;
            vec2 W = ${ceil ? 'vSim.xy' : 'vec2(vBB.x, z)'};
            float fw = max(fwidth(W.x), fwidth(W.y)) + 0.01;
            vec2 cell = abs(fract(W / 1024.0 + 0.5) - 0.5) * 1024.0;
            float dFrame = ${ceil ? '9999.0' : 'min(cell.x, abs(z - 1000.0))'};
            float frame = (1.0 - smoothstep(10.0, 10.0 + fw * 1.5, dFrame)) * ${ceil ? '0.0' : '(1.0 - smoothstep(1300.0, 1750.0, z))'};
            float hexB = 1.0 - smoothstep(0.0, 0.03 + fw / 300.0, bbHexEdge(W / 300.0));
            vec3 gn = normalize(cross(dFdx(vView), dFdy(vView)));
            float fres = pow(1.0 - abs(dot(gn, normalize(vView))), 2.0);
            float lower = ${ceil ? '0.0' : '1.0 - smoothstep(900.0, 1100.0, z)'};
            // (round the ball only: a distance per car on every glass pixel was a loop of nine)
            float near = (1.0 - smoothstep(0.0, uNear[0].w > 0.5 ? 620.0 : 460.0, distance(vSim, uNear[0].xyz))) * (uNear[0].w > 0.5 ? 1.0 : 0.85);
            float pulse = 0.5 + 0.5 * sin(uTime * 1.3 + W.x * 0.002 - W.y * 0.003);
            float night = mix(1.0, 0.45, uDay);
            vec3 glassC = mix(uGlass, team * 0.35 + 0.03, 0.25 + lower * 0.15);
            vec3 frameC = mix(vec3(0.1, 0.11, 0.13), uTrim * 0.3, 0.5);
            vec3 col = mix(glassC, frameC, frame) * mix(0.35, 1.0, uDay) + vec3(0.55, 0.62, 0.72) * fres * mix(0.25, 0.8, uDay);
            col += team * hexB * (0.08 + 0.06 * pulse) * ${ceil ? '0.3' : '(0.4 + lower * 0.6)'} * night + mix(team, vec3(0.9, 0.95, 1.0), 0.2) * near * near * 0.25;
            float a = ${ceil ? '0.05' : '0.1 + lower * 0.12'} + fres * 0.6 + hexB * 0.03;
            a = mix(a, 0.85, frame) + near * near * 0.08;
            gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
            #include <fog_fragment>
          }`,
      });
    const glass = new THREE.Mesh(shellGeometry(345, ARENA.Z + 1), lg(false));
    glass.renderOrder = 5;
    grp.add(glass);
    const oct = new THREE.Shape(perimeter(0, 1e5, 10).p.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y)));
    const cg = new THREE.ShapeGeometry(oct);
    cg.translate(0, 0, ARENA.Z + 0.5);
    const ceiling = new THREE.Mesh(cg, lg(true));
    ceiling.renderOrder = 5;
    grp.add(ceiling);
    grp.userData.uT = uT;
    return grp;
  }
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
  if (chromebook()) bakeSame(g);
  return g;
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
function pads(): { group: THREE.Group; sparks: THREE.Points; sparkLive: THREE.BufferAttribute; update: (t: number, padT: ArrayLike<number>) => void } {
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
  group.userData.anim = [shellM, sm, discM];
  return { group, sparks, sparkLive, update };
}

/** stands rising behind the glass: rows of fans drawn in a shader, with a bounce on goals */
/** the stands' rows: how high each riser is, and how far each takes v (the shader's row height) */
const ROW_RISE = 82;
const ROW_H = 85;

function stands(uT: { value: number }, uEx: { value: number }, count: 1 | 2): THREE.Group {
  const grp = new THREE.Group();
  // (Chromebook mode: half as many segments round the bowl)
  const { p: per } = perimeter(0, chromebook() ? 600 : 300, chromebook() ? 8 : 12);
  const tiers: [number, number, number, number][] = [
    // (offset from the wall, z bottom, offset top, z top)
    [700, 120, 3600, 2000],
    [4100, 2600, 6600, 4300],
  ].slice(0, count) as [number, number, number, number][];
  // the back of the bowl: just behind and above the top row (the sky and what's beyond show over it)
  const backO = count === 2 ? 7000 : 3800;
  const backZ = count === 2 ? 4700 : 2200;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  simPatch(
    mat,
    /* glsl */ `
    // (the goals' housings take this space)
    if (abs(vSim.x) < ${(ARENA.GOAL_W + 300).toFixed(1)} && abs(vSim.y) > ${ARENA.Y.toFixed(1)} && vSim.z < ${(ARENA.GOAL_H + 120).toFixed(1)}) discard;
    // u along the bowl, v up the rows: each row a tread (to sit on) and a riser (facing the pitch,
    // where the crowd is drawn: seat backs, bodies, heads)
    float rowH = ${ROW_H.toFixed(1)};
    #ifdef BB_LEAN
    float tread = 0.0;
    #else
    vec3 sn = normalize(cross(dFdx(vSim), dFdy(vSim)));
    float tread = step(0.7, abs(sn.z));
    #endif
    float row = floor(vBB.y / rowH + tread * 0.5);
    float seatW = 62.0;
    // alternate rows sit half a seat over
    float sx = vBB.x / seatW + mod(row, 2.0) * 0.5;
    float seat = floor(sx);
    vec2 f = vec2(fract(sx), fract(vBB.y / rowH));
    float h = bbHash(vec2(seat, row));
    float h2 = bbHash(vec2(seat * 1.7 + 3.1, row * 0.9 + 7.0));
    // sections: a block every 1500 along, split by a stair; a few rows of each tier left as a walkway,
    // and tunnel mouths through it into the concourse
    float block = floor(vBB.x / 1500.0);
    float hb = bbHash(vec2(block, floor(row / 11.0) + 0.5));
    float walk = step(mod(row, 11.0), 0.5) * step(1.0, row);
    float tunnel = walk * step(abs(fract(vBB.x / 1500.0) - 0.5), 0.09) * step(0.35, hb);
    float occupied = step(0.08 + 0.35 * step(hb, 0.12), h) * (1.0 - walk);
    // a Mexican wave now and then: it runs round the bowl for twenty seconds in every forty-five,
    // each section up on its feet (arms up) as it passes
    #ifdef BB_LEAN
    // (Chromebook mode: a still crowd: no wave, no bobbing, plain shapes)
    float wave = 0.0;
    float bob = 0.0;
    float body = step(abs(f.x - 0.5), 0.3) * step(f.y, 0.5) * step(0.1, f.y);
    float head = step(length((f - vec2(0.5, 0.68)) * vec2(1.0, 1.2)), 0.17);
    float person = max(body, head) * occupied * (1.0 - tread);
    #else
    float wph = atan(vSim.y * 0.8, vSim.x);
    float wd = mod(wph - uTime * 0.42 + 3.14159, 6.28318) - 3.14159;
    float wcyc = mod(uTime, 45.0);
    float wave = exp(-wd * wd / 0.05) * smoothstep(0.0, 2.0, wcyc) * (1.0 - smoothstep(18.0, 20.0, wcyc));
    float bob = uExcite * max(0.0, sin(uTime * (7.0 + h2 * 5.0) + h * 30.0)) * 0.3 + 0.03 * sin(uTime * 2.0 + h * 40.0) + wave * (0.32 + 0.08 * h2);
    float body = smoothstep(0.34, 0.26, abs(f.x - 0.5)) * step(f.y, 0.5 + bob) * step(0.1, f.y);
    float head = smoothstep(0.2, 0.14, length((f - vec2(0.5, 0.68 + bob)) * vec2(1.0, 1.2)));
    // (arms thrown up as the wave goes through)
    float arms = wave * step(0.5, h2 + wave * 0.3) * smoothstep(0.1, 0.04, abs(abs(f.x - 0.5) - 0.24)) * step(0.62 + bob * 0.5, f.y) * step(f.y, 0.98);
    float person = max(max(body, head), arms) * occupied * (1.0 - tread);
    #endif
    // each half of the bowl leans to its team's colours, split at halfway
    float tw = smoothstep(-250.0, 250.0, vSim.y);
    vec3 teamC = mix(vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}), vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)}), tw);
    vec3 rnd = vec3(fract(h2 * 7.3), fract(h2 * 3.1), fract(h2 * 5.7));
    vec3 shirt = h2 < 0.3 ? teamC * 0.7 : (h2 < 0.5 ? vec3(0.55, 0.56, 0.58) : (h2 < 0.72 ? vec3(0.045) : mix(vec3(0.25), rnd * 0.5, 0.6)));
    #ifndef BB_LEAN
    // (full mode: real clothes: mostly muted, denim and dark coats among the shirts, every person
    // a little lighter or darker, the back of the row in the shade of the one in front)
    shirt = mix(shirt, vec3(dot(shirt, vec3(0.3, 0.55, 0.15))), 0.3 * step(0.3, h2));
    shirt = mix(shirt, vec3(0.09, 0.12, 0.2), step(0.86, fract(h * 23.0)) * 0.8);
    shirt *= 0.82 + 0.3 * fract(h2 * 41.0);
    #endif
    vec3 skin = mix(vec3(0.85, 0.62, 0.48), vec3(0.3, 0.19, 0.13), fract(h * 13.0));
    // the seats: the arena's colour, picked out in team colour block by block near each end
    vec3 seatC = uSeat * mix(0.7, 1.0, uDay);
    seatC = mix(seatC, teamC * 0.32, step(0.62, hb) * smoothstep(2500.0, 4500.0, abs(vSim.y)));
    // the riser: the seat back, darker toward the tread it meets (the row's own shadow)
    vec3 riser = seatC * (0.5 + 0.5 * smoothstep(0.0, 0.35, f.y));
    vec3 floorC = mix(vec3(0.07, 0.072, 0.08), vec3(0.75, 0.8, 0.86), uFrost * 0.8) * mix(0.55, 1.0, uDay);
    vec3 headC = skin;
    #ifdef BB_LEAN
    if (false) {
    #else
    if (uFrost > 0.5) {
    #endif
      // dressed for the cold: bobble hats (team colours, red, white, stripes), scarves, dark coats
      float hy = f.y - (0.68 + bob);
      float hatOn = step(0.22, fract(h2 * 31.0));
      float hat = step(0.0, hy) * hatOn;
      float pom = smoothstep(0.075, 0.05, length((f - vec2(0.5, 0.88 + bob)) * vec2(1.0, 1.2))) * hatOn;
      float hk = fract(h * 47.0);
      vec3 hatC = hk < 0.45 ? teamC * 0.8 : (hk < 0.65 ? vec3(0.7, 0.06, 0.06) : (hk < 0.82 ? vec3(0.75) : mix(teamC * 0.8, vec3(0.75), step(0.5, fract(f.y * 18.0)))));
      headC = mix(skin, hatC, hat);
      headC = mix(headC, vec3(0.85), pom);
      head = max(head, pom);
      person = max(person, pom * occupied * (1.0 - tread));
      float scarf = step(0.4 + bob, f.y) * step(f.y, 0.5 + bob) * step(0.3, fract(h2 * 17.0));
      shirt = mix(shirt * 0.55 + vec3(0.02, 0.025, 0.035), teamC * 0.75, scarf);
    }
    vec3 col = mix(mix(riser, head > body ? headC : shirt, person), floorC, tread);
    col = mix(col, mix(vec3(0.11, 0.115, 0.13), floorC, uFrost) * mix(0.6, 1.0, uDay), walk * (1.0 - tread));
    col = mix(col, vec3(0.006), tunnel * (1.0 - tread));
    // far away the seats are under a pixel: blend to the average instead of shimmering
    float px = max(fwidth(sx), fwidth(vBB.y / rowH));
    #ifdef BB_LEAN
    float dens = 0.75 + 0.5 * hb;
    #else
    float dens = 0.75 + 0.5 * bbNoise(vBB / vec2(420.0, 260.0)) + 0.2 * (bbNoise(vBB / vec2(90.0, 120.0)) - 0.5);
    #endif
    vec3 crowdAvg = mix(vec3(0.12, 0.12, 0.13), teamC * 0.55, 0.14 + 0.3 * wave) * dens * (1.0 - walk) * (1.0 + wave * 2.2) + vec3(0.1) * walk;
    vec3 avg = mix(seatC, crowdAvg, 0.75 * (1.0 - step(hb, 0.12) * 0.5));
    #ifdef BB_LEAN
    col = mix(col, mix(avg, floorC, tread * 0.6), smoothstep(0.18, 0.55, px));
    #else
    // (full mode: into the average a little sooner, where a person is a few pixels and would only
    // be noise; the rows' shading kept as soft bands)
    col = mix(col, mix(avg, floorC, tread * 0.6) * (0.86 + 0.14 * smoothstep(0.0, 0.5, f.y)), smoothstep(0.12, 0.42, px));
    #endif
    // the roof shades the upper rows by day
    // (kept a step under the pitch, which is where the light and the eye should be)
    #ifdef BB_LEAN
    col *= mix(1.0, 0.92, uDay) * (1.0 - uDay * 0.4 * smoothstep(1800.0, 4300.0, vSim.z));
    #else
    // (under a canopy: its shadow, a hard-ish line across the crowd where the sun gets in under it,
    // the rows in the sun brighter, a soft darkening up into the back rows either way)
    float rsh = bbRoofShade(vSim);
    float rk = uRoofOn * min(1.0, uSunSh.w * 1.3);
    col *= mix(1.0, 0.92, uDay) * (1.0 - uDay * mix(0.4, 0.22, rk) * smoothstep(1800.0, 4300.0, vSim.z));
    col *= mix(1.0, mix(1.12, 0.55, rsh), rk * uDay);
    #endif
    float aisle = step(fract(vBB.x / 1500.0), 0.03);
    col = mix(col, mix(vec3(0.05), uTrim * 0.3, 0.5) * mix(0.6, 1.0, uDay), aisle);
    diffuseColor.rgb *= col;
    // phone lights and camera flashes (more of them in a big moment)
    #ifdef BB_LEAN
    float flash = 0.0;
    #else
    float flash = step(0.9992 - uExcite * 0.003 - wave * 0.01, bbHash(vec2(seat, row) + floor(uTime * 5.0) * 0.37)) * occupied * (1.0 - tread) * (1.0 - smoothstep(0.5, 1.5, px)) * (1.0 - uDay * (1.0 - uExcite));
    #endif
    // a team-coloured light strip along the foot of each walkway, warm step lights up the aisles and
    // the tunnel mouths lit from the concourse (all mostly for the night)
    float night = 1.0 - uDay;
    float wstrip = walk * (1.0 - tread) * smoothstep(0.16, 0.08, f.y) * (1.0 - tunnel);
    float step_ = aisle * (1.0 - tread) * smoothstep(0.3, 0.15, abs(f.y - 0.25)) * smoothstep(0.8, 0.3, px);
    vec3 bbEmit = vec3(1.0) * flash * mix(2.5, 1.2, uDay) + col * 0.1 * night
      + teamC * wstrip * mix(0.5, 2.2, night) * (1.0 + uExcite * 1.5 * step(0.5, fract(uTime * 3.0 + vBB.x / 3000.0)))
      + vec3(1.0, 0.72, 0.38) * step_ * 1.6 * night
      + vec3(1.0, 0.82, 0.55) * tunnel * (1.0 - tread) * mix(0.08, 0.9, night);
    `,
    { uTime: uT, uExcite: uEx },
    'uniform float uTime; uniform float uExcite;',
  );
  // an LED ribbon facing the pitch, offset o from the wall, its top at z0, lh tall: round the pitch at
  // the bottom; up between the tiers (or along the crown of a single tier) a tall fascia
  const leds: THREE.MeshBasicMaterial[] = [];
  const ribbon = (o0: number, z0: number, lh: number) => {
    const W = per.length;
    const lp: number[] = [];
    const luv: number[] = [];
    const li: number[] = [];
    // (u: the arc length along the ribbon itself, so the letters keep their shape round the corners)
    const ul = [0];
    for (let i = 1; i < W; i++) {
      const [ax, ay, anx, any] = per[i - 1];
      const [bx, by, bnx, bny] = per[i];
      const ro = R + o0 - 10;
      ul.push(ul[i - 1] + Math.hypot(bx + bnx * ro - ax - anx * ro, by + bny * ro - ay - any * ro));
    }
    for (let j = 0; j <= 1; j++)
      for (let i = 0; i < W; i++) {
        const [x, y, nx, ny] = per[i];
        lp.push(x + nx * (R + o0 - 10), y + ny * (R + o0 - 10), z0 - lh + j * lh);
        luv.push(ul[i], j);
      }
    // (none of it through the goals: the housings take that space)
    const inGoal = (i: number) => Math.abs(lp[i * 3]) < ARENA.GOAL_W + 300 && Math.abs(lp[i * 3 + 1]) > ARENA.Y && z0 - lh < ARENA.GOAL_H + 120;
    for (let i = 0; i < W - 1; i++) if (!inGoal(i) && !inGoal(i + 1)) li.push(i, i + 1, i + W, i + 1, i + W + 1, i + W);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lg.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
    lg.setIndex(li);
    const lm = ledMaterial(uT, uEx, lh);
    leds.push(lm);
    grp.add(new THREE.Mesh(lg, lm));
  };
  const strings: [number, number][] = [];
  for (const [o0, z0, o1, z1] of tiers) {
    const pos: number[] = [];
    const nrm: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const W = per.length;
    // real rows: a tread to sit on, a riser up to the next (the crowd is drawn on the risers, which
    // face the pitch); each riser one row high in v, so the shader's rows land on them
    const rows = Math.max(4, Math.round((z1 - z0) / ROW_RISE));
    const rise = (z1 - z0) / rows;
    const run = (o1 - o0) / rows;
    // u: arc length along the middle of the tier, so seats keep their size round the corners
    const om = (o0 + o1) / 2;
    const us = [0];
    for (let i = 1; i < W; i++) {
      const [ax, ay, anx, any] = per[i - 1];
      const [bx, by, bnx, bny] = per[i];
      us.push(us[i - 1] + Math.hypot(bx + bnx * (R + om) - ax - anx * (R + om), by + bny * (R + om) - ay - any * (R + om)));
    }
    // a strip round the bowl between two (offset, z) points, its v running v0 → v1
    const strip = (oa: number, za: number, ob: number, zb: number, va: number, vb: number, riser: boolean, tilt?: [number, number]) => {
      const base = pos.length / 3;
      for (const [o, z, v] of [[oa, za, va], [ob, zb, vb]])
        for (let i = 0; i < W; i++) {
          const [x, y, nx, ny] = per[i];
          pos.push(x + nx * (R + o), y + ny * (R + o), z);
          if (tilt) nrm.push(-nx * tilt[0], -ny * tilt[0], tilt[1]);
          else nrm.push(riser ? -nx : 0, riser ? -ny : 0, riser ? 0 : 1);
          uv.push(us[i], v);
        }
      for (let i = 0; i < W - 1; i++) idx.push(base + i, base + i + W, base + i + 1, base + i + 1, base + i + W, base + i + W + 1);
    };
    if (chromebook()) {
      // Chromebook mode: the tier one smooth slope (two triangles a segment, not four a row): the
      // shader draws the rows of seats and people on it by v, all as risers
      const L = Math.hypot(o1 - o0, z1 - z0);
      strip(o0, z0, o1, z1, 0, rows * ROW_H, true, [(z1 - z0) / L, (o1 - o0) / L]);
    } else
      for (let k = 0; k < rows; k++) {
        const o = o0 + k * run;
        const z = z0 + k * rise;
        // (a tread carries its row's v all across; the shader tells treads from risers by their normal)
        strip(o, z, o + run, z, k * ROW_H, k * ROW_H, false);
        strip(o + run, z, o + run, z + rise, k * ROW_H, (k + 1) * ROW_H, true);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    grp.add(m);
    ribbon(o0, z0, z0 > 600 ? 560 : 120);
    // (draped across the front of the board along each tier's foot, and along the tier's top)
    strings.push([o0 - 45, z0 - 15], [o1 - 20, z1 + 70]);
  }
  // fairy lights strung round the bowl (shown for the winter arena)
  const fairy = fairyLights(per, strings, uT);
  fairy.visible = false;
  grp.add(fairy);
  if (count === 1) ribbon(backO - 30, backZ + 380, 420);
  // under the stands: a dark concourse wall so nothing shows through the gaps
  const back: number[] = [];
  const bi: number[] = [];
  const W = per.length;
  for (let j = 0; j <= 1; j++)
    for (let i = 0; i < W; i++) {
      const [x, y, nx, ny] = per[i];
      back.push(x + nx * (R + backO), y + ny * (R + backO), j ? backZ : -200);
    }
  for (let i = 0; i < W - 1; i++) bi.push(i, i + 1, i + W, i + 1, i + W + 1, i + W);
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(back, 3));
  bg.setIndex(bi);
  bg.computeVertexNormals();
  const backM = new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 1, side: THREE.DoubleSide });
  grp.add(new THREE.Mesh(bg, backM));
  // the concourse floor between the glass and the first tier
  const floorM = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.95 });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(26000, 30000), floorM);
  fl.position.z = -6;
  grp.add(fl);
  grp.userData.theme = (day: number, concourse: number, winter = false) => {
    for (const l of leds) l.userData.winter(winter);
    grp.userData.leds = leds;
    fairy.visible = winter;
    backM.color.set(0x0b0d14).lerp(new THREE.Color(concourse), day);
    floorM.color.set(0x090b10).lerp(new THREE.Color(concourse).multiplyScalar(1.1), day);
  };
  return grp;
}

/** strings of fairy lights round the bowl: bulbs every 55 cm, sagging between hangers every 9 m,
 * warm white with red, green, gold and blue among them, twinkling; bright at night, a soft glow by day */
function fairyLights(per: number[][], strings: [number, number][], uT: { value: number }): THREE.Points {
  const pos: number[] = [];
  const col: number[] = [];
  const seed: number[] = [];
  const pal = [
    [1.0, 0.78, 0.45],
    [1.0, 0.78, 0.45],
    [1.0, 0.2, 0.15],
    [0.25, 1.0, 0.35],
    [1.0, 0.7, 0.1],
    [0.3, 0.55, 1.0],
  ];
  for (const [o, z] of strings) {
    let along = 0;
    let n = 0;
    for (let i = 1; i < per.length; i++) {
      const [ax, ay, anx, any] = per[i - 1];
      const [bx, by, bnx, bny] = per[i];
      const A = [ax + anx * (R + o), ay + any * (R + o)];
      const B = [bx + bnx * (R + o), by + bny * (R + o)];
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      for (let d = (55 - (along % 55)) % 55; d < L; d += 55) {
        const t = d / L;
        const a = along + d;
        // (the drape: down between the hangers)
        const sag = Math.sin(((a % 900) / 900) * Math.PI) * 90;
        // (none across the goal ends' lower tier, where the housings sit)
        const x = A[0] + (B[0] - A[0]) * t;
        const y = A[1] + (B[1] - A[1]) * t;
        pos.push(x, y, z - sag);
        const c = pal[n++ % pal.length];
        col.push(c[0], c[1], c[2]);
        seed.push(Math.random());
      }
      along += L;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  const uH = { value: 900 };
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: { uT, uDay, uH },
    vertexShader: `uniform float uT; uniform float uDay; uniform float uH; attribute float seed; varying vec3 vC; varying float vA;
      void main(){
        vC = color;
        float tw = 0.65 + 0.35 * sin(uT * (1.5 + seed * 2.5) + seed * 40.0);
        vA = tw * mix(3.2, 0.9, uDay);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.32 * projectionMatrix[1][1] * uH / -mv.z, 2.0, 18.0);
      }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
        float g = exp(-r * r * 9.0) + exp(-r * r * 2.5) * 0.25;
        gl_FragColor = vec4(mix(vC, vec3(1.0), exp(-r * r * 25.0) * 0.6) * g * vA, 1.0); }`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 7;
  const vs = new THREE.Vector2();
  p.onBeforeRender = (rd) => {
    uH.value = rd.getDrawingBufferSize(vs).y * 0.5;
  };
  return p;
}

/** a scrolling LED board: original sponsor-free slogans, taking turns with a light show (team
 * chevrons sweeping round from each end, a gold chase) and strobing in team colours in a big moment */
/** a line on the LED boards: coloured runs of text set side by side */
export type BoardItem = [string, string][];

/** every LED board round the bowl shows the same thing: one canvas, uploaded once when it changes (each
 * board's texture is a clone sharing it, with its own repeat) */
const boardTexs: THREE.Texture[] = [];
let boardSay: (items: BoardItem[]) => void = () => {};
let boardWinter: (w: boolean) => void = () => {};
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
  const flake = (cx: number) => {
    x.save();
    x.translate(cx, 32);
    x.strokeStyle = '#bfe4ff';
    x.lineWidth = 3;
    x.lineCap = 'round';
    for (let a = 0; a < 3; a++) {
      x.rotate(Math.PI / 3);
      x.beginPath();
      x.moveTo(-16, 0);
      x.lineTo(16, 0);
      for (const e of [-1, 1]) {
        x.moveTo(e * 10, 0);
        x.lineTo(e * 15, -5);
        x.moveTo(e * 10, 0);
        x.lineTo(e * 15, 5);
      }
      x.stroke();
    }
    x.restore();
  };
  const board = (items: BoardItem[], flakes: boolean) => {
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
      // between items: a snowflake on the winter boards, a diamond otherwise
      if (px - 55 < CW - 20) {
        if (flakes) flake(px - 55);
        else {
          x.fillStyle = '#3a4258';
          x.beginPath();
          x.moveTo(px - 55, 22);
          x.lineTo(px - 45, 32);
          x.lineTo(px - 55, 42);
          x.lineTo(px - 65, 32);
          x.closePath();
          x.fill();
        }
      }
      k++;
    }
  };
  const W = '#e8f0ff', B = '#3d8bff', O = '#ff8a2a';
  const standing: BoardItem[] = [[['BOOSTBALL', W]], [['ROCKET-POWERED CAR SOCCER', B]], [['BLUE', B], [' VS ', W], ['ORANGE', O]]];
  // (Frostpeak's boards: the winter cup)
  const standingWinter: BoardItem[] = [[['FROSTPEAK WINTER CUP', '#e8f4ff']], [['BOOSTBALL', '#7cc8ff']], [['BLUE', B], [' VS ', W], ['ORANGE', O]]];
  let live: BoardItem[] = [];
  let isWinter = false;
  let key = '';
  const redraw = () => {
    const k = JSON.stringify([live, isWinter]);
    if (k === key) return false;
    key = k;
    board(live.length ? live : isWinter ? standingWinter : standing, isWinter);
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
  boardWinter = (w) => {
    isWinter = w;
    if (redraw()) bump();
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
  m.userData.winter = (w: boolean) => boardWinter(w);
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

/** light rings over the stands and the beams they throw */
function lights(): THREE.Group {
  const g = new THREE.Group();
  const lampG = new THREE.BoxGeometry(260, 60, 120);
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9, 9.5) });
  const housingM = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.6, metalness: 0.7 });
  const trussM = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.5, metalness: 0.8 });
  const { p: per } = perimeter(0, 900);
  const beamM = beamMaterial(0.035);
  g.userData.beam = beamM;
  const lamps = new THREE.InstancedMesh(lampG, lampM, per.length);
  const housings = new THREE.InstancedMesh(new THREE.BoxGeometry(300, 90, 160), housingM, per.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const off = 6900;
  const dummy = new THREE.Object3D();
  const zL = 6400;
  for (let i = 0; i < per.length; i++) {
    const [x, y, nx, ny] = per[i];
    const px = x + nx * off;
    const py = y + ny * off;
    const dir = new THREE.Vector3(-px, -py, -zL).normalize();
    dummy.position.set(px, py, zL);
    dummy.up.set(0, 0, 1);
    dummy.lookAt(0, 0, 0);
    q.copy(dummy.quaternion);
    m4.compose(new THREE.Vector3(px, py, zL), q, new THREE.Vector3(1, 1, 1));
    lamps.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(px + nx * 40, py + ny * 40, zL + 20), q, new THREE.Vector3(1, 1, 1));
    housings.setMatrixAt(i, m4);
    if (i % 2 === 0) {
      // a beam cone toward the pitch
      const L = Math.hypot(px, py, zL) * 0.75;
      const cone = new THREE.ConeGeometry(800, L, 24, 1, true);
      cone.translate(0, -L / 2, 0);
      const beam = new THREE.Mesh(cone, beamM);
      beam.position.set(px, py, zL);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      beam.renderOrder = 8;
      g.add(beam);
    }
  }
  g.add(lamps, housings);
  g.userData.theme = (t: TimeLook) => {
    lampM.color.setScalar(t.floods ? 9 - 5 * t.day : 1.6).b *= 1.05;
    // (the beams are one merged mesh by now: mergeStatic below)
    // (Chromebook mode: no shafts, a lot of see-through overdraw for an integrated GPU)
    for (const b of g.children) if ((b as THREE.Mesh).material === beamM) b.visible = t.floods && !chromebook();
    beamM.uniforms.uK.value = 0.08 + 0.62 * (1 - t.day);
  };
  // the roof ring and its trusses
  const ringPts: number[] = [];
  for (const [x, y, nx, ny] of perimeter(0, 600).p) ringPts.push(x + nx * (off + 200), y + ny * (off + 200));
  for (let i = 0; i < ringPts.length / 2 - 1; i++) {
    const ax = ringPts[i * 2];
    const ay = ringPts[i * 2 + 1];
    const bx = ringPts[i * 2 + 2];
    const by = ringPts[i * 2 + 3];
    const L = Math.hypot(bx - ax, by - ay);
    for (const z of [zL + 160, zL + 520]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(L + 30, 40, 40), trussM);
      t.position.set((ax + bx) / 2, (ay + by) / 2, z);
      t.rotation.z = Math.atan2(by - ay, bx - ax);
      g.add(t);
    }
  }
  // (every beam one draw, every truss bar one draw: ~70 draws -> 2)
  mergeStatic(g);
  return g;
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

/** open-air floodlights: four masts at the corners, each with a bank of lamps aimed at the centre spot */
function masts(tall: number): THREE.Group {
  const g = new THREE.Group();
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9, 9.5) });
  const steelM = new THREE.MeshStandardMaterial({ color: 0x8a9099, roughness: 0.45, metalness: 0.8 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.6, metalness: 0.7 });
  const beamM = beamMaterial(0.04);
  g.userData.beam = beamM;
  const beams: THREE.Mesh[] = [];
  const cx = ARENA.X + (tall > 6000 ? 6200 : 3400);
  const cy = ARENA.Y + (tall > 6000 ? 4200 : 2200);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const x = sx * cx;
      const y = sy * cy;
      // a tapering lattice column (as a slim box) on a footing
      const col = new THREE.Mesh(new THREE.CylinderGeometry(70, 150, tall, 6), steelM);
      col.rotation.x = Math.PI / 2;
      col.position.set(x, y, tall / 2);
      g.add(col);
      // the head: a grid of lamps in a frame, tilted down at the centre
      const head = new THREE.Group();
      head.position.set(x, y, tall + 300);
      head.up.set(0, 0, 1);
      head.lookAt(0, 0, -tall * 0.4);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1500, 700, 80), darkM);
      frame.position.z = -50;
      head.add(frame);
      const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(150, 110, 40), lampM, 32);
      const m4 = new THREE.Matrix4();
      let k = 0;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) lamps.setMatrixAt(k++, m4.makeTranslation(-610 + c * 175, -240 + r * 160, 10));
      head.add(lamps);
      g.add(head);
      const dir = new THREE.Vector3(-x, -y, -tall).normalize();
      const L = Math.hypot(x, y, tall) * 0.8;
      const cone = new THREE.ConeGeometry(1600, L, 24, 1, true);
      cone.translate(0, -L / 2, 0);
      const beam = new THREE.Mesh(cone, beamM);
      beam.position.set(x, y, tall + 300);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      beam.renderOrder = 8;
      beams.push(beam);
      g.add(beam);
    }
  g.userData.theme = (t: TimeLook) => {
    lampM.color.setScalar(t.floods ? 9 - 5 * t.day : 1.6).b *= 1.05;
    for (const b of beams) b.visible = t.floods && !chromebook();
    beamM.uniforms.uK.value = 0.1 + 0.6 * (1 - t.day);
  };
  return g;
}

/** the roof: a canopy ring over the upper tier, ribbed underneath, open over the pitch */
function roof(): THREE.Mesh {
  const { p: per } = perimeter(0, 400, 10);
  const rings: [number, number][] = [
    [5600, 6650],
    [6400, 6900],
    [8200, 7350],
    [9800, 7500],
  ];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const W = per.length;
  let u = 0;
  const us = [0];
  for (let i = 1; i < W; i++) {
    u += Math.hypot(per[i][0] - per[i - 1][0], per[i][1] - per[i - 1][1]);
    us.push(u);
  }
  rings.forEach(([o, z], j) => {
    for (let i = 0; i < W; i++) {
      const [x, y, nx, ny] = per[i];
      pos.push(x + nx * (R + o), y + ny * (R + o), z);
      uv.push(us[i], j);
    }
  });
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const a = j * W + i;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
  simPatch(
    mat,
    /* glsl */ `
    float rib = smoothstep(0.88, 0.95, abs(fract(vBB.x / 900.0) - 0.5) * 2.0);
    float edge = 1.0 - smoothstep(0.0, 0.08, vBB.y);
    vec3 col = mix(vec3(0.05, 0.055, 0.065), uTrim, uDay);
    col *= 0.75 + 0.25 * rib;
    diffuseColor.rgb *= col;
    float tw = smoothstep(-3000.0, 3000.0, vSim.y);
    vec3 teamC = mix(vec3(${BLUE.r.toFixed(3)}, ${BLUE.g.toFixed(3)}, ${BLUE.b.toFixed(3)}), vec3(${ORANGE.r.toFixed(3)}, ${ORANGE.g.toFixed(3)}, ${ORANGE.b.toFixed(3)}), tw);
    // rows of downlights under the canopy, lit after dark
    float lx = fract(vBB.x / 450.0) - 0.5;
    float ly = fract(vBB.y * 2.0 + 0.25) - 0.5;
    float lamp = smoothstep(0.14, 0.06, length(vec2(lx, ly * 0.5))) * step(0.12, vBB.y);
    vec3 bbEmit = teamC * edge * mix(2.0, 0.8, uDay) + col * 0.12 * uDay + vec3(1.0, 0.93, 0.8) * lamp * (1.0 - uDay) * 2.4;
    `,
  );
  return new THREE.Mesh(g, mat);
}

/** the screens at each end, drawn from a canvas */
function screens(): { group: THREE.Group; draw: (s: [number, number], clock: string, t: number, excite: number) => void } {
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
  const g = new THREE.Group();
  const scrM = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.5), fog: false });
  const frameM = new THREE.MeshStandardMaterial({ color: 0x15171d, roughness: 0.5, metalness: 0.8 });
  for (const s of [-1, 1]) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(4200, 1575), scrM);
    scr.rotation.x = Math.PI / 2;
    if (s < 0) scr.rotation.y = Math.PI;
    scr.position.set(0, s * (ARENA.Y + 5600), 5000);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(4400, 120, 1775), frameM);
    fr.position.set(0, s * (ARENA.Y + 5680), 5000);
    g.add(scr, fr);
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
  return { group: g, draw };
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

/** flags on poles round the rim of the bowl, waving over the top row in the two teams' colours
 * (gold and white over halfway), seen against the sky from every seat */
function flags(uT: { value: number }, count: 1 | 2): THREE.Group {
  const grp = new THREE.Group();
  const { p: per, len } = perimeter(0, 200, 12);
  const backO = count === 2 ? 7000 : 3800;
  const backZ = count === 2 ? 4700 : 2200;
  const pos: number[] = [];
  const col: number[] = [];
  const nrm: number[] = [];
  const fuv: number[] = [];
  const idx: number[] = [];
  const poles: THREE.BufferGeometry[] = [];
  const total = len[len.length - 1];
  const N = Math.round(total / (count === 2 ? 1500 : 1250));
  const FW = 820;
  const FH = 520;
  const top = backZ + 1500;
  let j = 0;
  for (let f = 0; f < N; f++) {
    const at = (f / N) * total;
    while (j < len.length - 2 && len[j + 1] < at) j++;
    const [x0, y0, nx, ny] = per[j];
    const x = x0 + nx * (R + backO + 60);
    const y = y0 + ny * (R + backO + 60);
    // the flag streams along the bowl
    const tx = -ny;
    const ty = nx;
    const c = Math.abs(y) < 1400 ? (f % 2 ? new THREE.Color(1.0, 0.78, 0.15) : new THREE.Color(0.95, 0.96, 1.0)) : y < 0 ? new THREE.Color(0.06, 0.32, 1.0) : new THREE.Color(1.0, 0.36, 0.04);
    const base = pos.length / 3;
    const SX = 10;
    const SZ = 5;
    for (let b = 0; b <= SZ; b++)
      for (let a = 0; a <= SX; a++) {
        const u = a / SX;
        const v = b / SZ;
        pos.push(x + tx * u * FW, y + ty * u * FW, top - FH + v * FH);
        col.push(c.r, c.g, c.b);
        nrm.push(nx, ny, 0);
        fuv.push(u, v, f);
      }
    for (let b = 0; b < SZ; b++)
      for (let a = 0; a < SX; a++) {
        const i = base + b * (SX + 1) + a;
        idx.push(i, i + 1, i + SX + 1, i + 1, i + SX + 2, i + SX + 1);
      }
    const pole = new THREE.CylinderGeometry(9, 14, top - backZ + 120, 6, 1).rotateX(Math.PI / 2).translate(x, y, (top + backZ) / 2 + 20);
    poles.push(pole.deleteAttribute('uv'));
    poles.push(new THREE.SphereGeometry(22, 8, 6).translate(x, y, top + 90).deleteAttribute('uv'));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('fuv', new THREE.Float32BufferAttribute(fuv, 3));
  g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    Object.assign(sh.uniforms, { uDay });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nattribute vec3 fuv;\nvarying vec3 vF;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vF = fuv;
        // a wave running out from the pole, growing toward the free end
        float ph = fuv.z * 1.7;
        float wv = sin(uT * 5.5 + ph - fuv.x * 7.0) * 0.7 + sin(uT * 8.3 + ph * 1.3 - fuv.x * 11.0 + fuv.y * 2.0) * 0.3;
        transformed += normal * wv * fuv.x * 70.0;
        transformed.z -= fuv.x * fuv.x * 60.0;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDay;\nvarying vec3 vF;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // a white chevron and a hem along the edge
        float chev = 1.0 - smoothstep(0.06, 0.09, abs(abs(vF.y - 0.5) * 1.1 - (vF.x - 0.35)));
        float hem = step(vF.y, 0.07) + step(0.93, vF.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95), clamp(chev + hem, 0.0, 1.0) * 0.9);
        // (lit from the stadium at night: never dark against the sky)
        vec3 flagGlow = diffuseColor.rgb * mix(0.35, 0.08, uDay);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += flagGlow;');
  };
  m.customProgramCacheKey = () => 'bbflags';
  const fl = new THREE.Mesh(g, m);
  fl.castShadow = false;
  grp.add(fl);
  const pm = new THREE.Mesh(mergeGeometries(poles), new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.35, metalness: 0.85 }));
  grp.add(pm);
  return grp;
}

/** searchlights behind the stands sweeping the sky in the teams' colours and neon: they come up
 * with the evening and the excitement */
function searchlights(count: 1 | 2): { group: THREE.Group; update: (t: number, day: number, ex: number) => void } {
  const grp = new THREE.Group();
  const backO = count === 2 ? 7400 : 4200;
  const z = count === 2 ? 4900 : 2500;
  const geo = new THREE.CylinderGeometry(1500, 60, 40000, 24, 1, true).translate(0, 20000, 0).rotateX(Math.PI / 2);
  const cols = [new THREE.Color(0.2, 0.5, 1.6), new THREE.Color(1.6, 0.55, 0.12), new THREE.Color(1.3, 0.25, 1.2), new THREE.Color(0.25, 1.3, 1.4)];
  const beams: { m: THREE.Mesh; mat: THREE.ShaderMaterial; ph: number; base: THREE.Vector2 }[] = [];
  const pts: [number, number][] = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.31;
    const ex = Math.cos(a) * (ARENA.X + R + backO);
    const ey = Math.sin(a) * (ARENA.Y + R + backO);
    pts.push([ex, ey]);
  }
  pts.forEach(([x, y], k) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: { uC: { value: cols[(y < 0 ? 0 : 1) + (k % 3 === 2 ? 2 : 0)].clone() }, uK: { value: 0 } },
      vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main(){ vL = position.z / 40000.0; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uK; varying float vL; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float a = (0.25 + f) * pow(1.0 - clamp(vL, 0.0, 1.0), 2.0) * uK; gl_FragColor = vec4(uC * a, a); }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.frustumCulled = false;
    m.renderOrder = 4;
    grp.add(m);
    // a lamp head
    const head = new THREE.Mesh(new THREE.CylinderGeometry(70, 90, 120, 12).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: (mat.uniforms.uC.value as THREE.Color).clone().multiplyScalar(2.5) }));
    head.position.set(x, y, z);
    grp.add(head);
    beams.push({ m, mat, ph: k * 1.7, base: new THREE.Vector2(x, y).normalize() });
  });
  const q = new THREE.Quaternion();
  const d = new THREE.Vector3();
  const up = new THREE.Vector3(0, 0, 1);
  return {
    group: grp,
    update(t, day, ex) {
      const k = (1 - Math.min(1, day * 1.15)) * 0.22 + ex * 0.14 + 0.01;
      for (const b of beams) {
        // lean out over the stands and sweep side to side, crossing overhead now and then
        const sw = Math.sin(t * 0.35 + b.ph) * 0.9;
        const lean = 0.62 + 0.22 * Math.sin(t * 0.23 + b.ph * 1.3);
        const ox = -(b.base.x * Math.cos(sw) - b.base.y * Math.sin(sw));
        const oy = -(b.base.x * Math.sin(sw) + b.base.y * Math.cos(sw));
        d.set(ox * Math.sin(lean), oy * Math.sin(lean), Math.cos(lean)).normalize();
        b.m.quaternion.copy(q.setFromUnitVectors(up, d));
        b.mat.uniforms.uK.value = k;
      }
    },
  };
}

/** snow falling (Frostpeak): two layers of flakes. One rides with the camera, a box of air some 30 m
 * across wrapped round it (so it's always snowing right in front of the lens: big soft flakes close
 * in, drifting past, streaming by when the car's quick); the other fills the whole bowl, so the far
 * stands and the peaks are seen through it. Each flake falls, flutters, and is carried on the wind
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

export function buildArena(): ArenaView {
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2;
  root.scale.setScalar(0.01);
  const uT = { value: 0 };
  const uEx = { value: 0 };
  root.add(pitch());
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
  const pd = pads();
  root.add(pd.group);
  // the dressing that changes with the arena: built on first use, then only shown or hidden
  const standsBy = new Map<number, THREE.Group>();
  const lightsBy = new Map<string, THREE.Group>();
  const surroundBy = new Map<MapId, SurroundView | null>();
  const specBy = new Map<MapId, Spectacle | null>();
  const rf = roof();
  root.add(rf);
  let hidden: [THREE.Object3D, boolean][] | null = null;
  const scr = screens();
  root.add(scr.group);
  const shellT = sh.userData.uT as { value: number };
  const lean = chromebook();
  const snow = snowfall(uT, lean);
  snow.visible = false;
  root.add(snow);
  const rain = rainfall(uT, lean);
  rain.group.visible = false;
  root.add(rain.group);
  leanLit(root);
  let curMap: MapLook = MAPS.apex;
  let curTime: TimeLook = TIMES.day;
  let boardNow: BoardItem[] = [];
  const view: ArenaView = {
    root,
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
      TH.uCaus.value = map.surround === 'ocean' ? (t.day > 0.25 ? 0.5 + 0.5 * t.day : 0.12) : 0;
      {
        // (the key light's direction in three's frame → the sim's: x, −z, y)
        const [kx, ky, kz] = t.keyDir;
        const h = Math.hypot(kx, kz) || 1;
        // (no sun's shadow under the grey of rain or a storm)
        const k = map.surround === 'ocean' || lean || t.disc <= 0 ? 0 : t.id === 'morning' ? 0.9 : t.id === 'sunset' ? 0.55 : t.id === 'day' ? 0.85 : 0;
        TH.uSunSh.value.set(kx / h, -kz / h, Math.max(0.01, ky) / h, k);
        TH.uRim.value.set(...((map.tiers === 2 ? [6600, 4300] : [3600, 2000]) as [number, number]));
        TH.uRoofOn.value = map.roof && map.tiers === 2 ? 1 : 0;
      }
      houseM.color.setRGB(...th.trim).multiplyScalar(0.05 + 0.07 * t.day);
      for (const [n, g] of standsBy) g.visible = n === map.tiers;
      let st = standsBy.get(map.tiers);
      if (!st) {
        st = stands(uT, uEx, map.tiers);
        if (!lean) {
          st.add(flags(uT, map.tiers));
          const sl = searchlights(map.tiers);
          st.add(sl.group);
          st.userData.search = sl.update;
          const ul = ultras();
          st.add(ul.group);
          st.userData.ultras = ul.update;
        }
        standsBy.set(map.tiers, st);
        root.add(st);
        leanLit(st);
      }
      st.userData.theme(t.day, map.concourse, map.theme.frost > 0.5);
      for (const l of (st.userData.leds ?? []) as THREE.Material[]) l.userData.say(boardNow);
      const lk = map.lights === 'ring' ? 'ring' : 'masts' + map.tiers;
      for (const [k, g] of lightsBy) g.visible = k === lk;
      let li = lightsBy.get(lk);
      if (!li) {
        li = map.lights === 'ring' ? lights() : masts(map.tiers === 2 ? 7600 : 4600);
        lightsBy.set(lk, li);
        root.add(li);
        leanLit(li);
      }
      li.userData.theme(t);
      // (the floodlights' beams stand out in thick air: solid shafts in fog, bright in the rain)
      const bm = li.userData.beam as THREE.ShaderMaterial | undefined;
      if (bm) bm.uniforms.uK.value *= ({ fog: 1.8, blizzard: 1.6, storm: 1.45, rain: 1.3, snow: 1.2, cloudy: 1.05 } as Record<string, number>)[t.wx ?? ''] ?? 1;
      rf.visible = map.roof;
      // the weather: snow (Frostpeak always; heavier in its rain, a blizzard in its storms), or rain
      const frosty = map.theme.frost > 0.5;
      snow.visible = frosty;
      const gale = t.wx === 'blizzard' || (frosty && t.wx === 'storm');
      // (a steady fall, a heavier one in Frostpeak's rain, a blizzard in a gale: none of them a white-out)
      (snow.userData.set as (a: number, w: number) => void)(t.wx === 'fog' ? 0.35 : gale ? 1.5 : frosty && t.wx === 'rain' ? 1.15 : 0.8, gale ? 2.2 : frosty && t.wx === 'rain' ? 1.3 : 0.9);
      const wet = !frosty && (t.wx === 'rain' || t.wx === 'storm');
      rain.group.visible = wet;
      rain.set(t.wx === 'storm' ? 0.8 : 0.45, t.wx === 'storm' ? 1 : 0);
      TH.uWet.value = !wet ? 0 : t.wx === 'storm' ? 1 : 0.8;
      for (const [id, sv] of surroundBy) if (sv) sv.group.visible = id === map.id;
      if (!surroundBy.has(map.id)) {
        // (Chromebook mode: the scenery round the stadium stays out; the sky and the haze are enough)
        const sv = lean ? null : buildSurround(map);
        surroundBy.set(map.id, sv);
        if (sv) root.add(sv.group);
      }
      surroundBy.get(map.id)?.setLook(t, t.keyDir);
      for (const [id, sp] of specBy) if (sp) sp.group.visible = id === map.id;
      if (!specBy.has(map.id)) {
        const sp = lean ? null : buildSpectacle(map);
        specBy.set(map.id, sp);
        if (sp) root.add(sp.group);
      }
    },
    flash(k) {
      rain.uFlash.value = k;
    },
    heatTarget(dir, k) {
      heatDir = dir;
      heatHot = dir ? 0.6 + 0.4 * k : 0;
    },
    showroom(on) {
      // (everything but the pitch, its grass and the scenery: hidden, then put back as it was)
      const bowl: THREE.Object3D[] = [sh, goals[-1], goals[1], pd.group, rf, scr.group, snow, rain.group, ...standsBy.values(), ...lightsBy.values(), ...[...specBy.values()].filter((x): x is Spectacle => !!x).map((x) => x.group)];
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
      for (const st of standsBy.values()) for (const l of (st.userData.leds ?? []) as THREE.Material[]) l.userData.say(items);
    },
    update(t, padT, excite, score, clock) {
      uT.value = t;
      TH.uClock.value = t;
      surroundBy.get(curMap.id)?.update?.(t);
      specBy.get(curMap.id)?.update(t, curTime.day);
      standsBy.get(curMap.tiers)?.userData.search?.(t, curTime.day, excite);
      standsBy.get(curMap.tiers)?.userData.ultras?.(t, curTime.day, excite);
      const bm = lightsBy.get(curMap.lights === 'ring' ? 'ring' : 'masts' + curMap.tiers)?.userData.beam as THREE.ShaderMaterial | undefined;
      if (bm) bm.uniforms.uT.value = t;
      shellT.value = t;
      uEx.value = excite;
      scr.draw(score, clock, t, excite);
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
      for (const m of pd.group.userData.anim as THREE.ShaderMaterial[]) m.uniforms.uT.value = t;
      const sl = pd.sparkLive.array as Float32Array;
      const seeds = (pd.sparks.geometry.attributes.seed as THREE.BufferAttribute).array as Float32Array;
      pd.update(t, padT);
      for (let i = 0; i < sl.length; i++) sl[i] = padT[seeds[i * 3 + 2]] <= 0 ? 1 : 0;
      pd.sparkLive.needsUpdate = true;
    },
  };
  view.setLook(curTime, curMap);
  return view;
}
