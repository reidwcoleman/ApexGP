import { WORLD_U } from './world.ts';
import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import type { Car } from '../sim/car.ts';
import { GLOWS, type Paint, RIMS, TINTS, TRAIL_DEFS, unpackLoadout, unpackPaint } from '../loadout.ts';
import { carModel, simplified } from './carmodel.ts';
import { nearPad, padHeight } from './padshape.ts';
import { PHOTO_GLSL, PHOTO_U } from './skies.ts';
const LEAN_CAR = chromebook();
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shareCorners } from './weld.ts';

/**
 * A battle car on the pitch, in the simulation's car frame (cm; x forward, y left, z up, the ground
 * at z = −17 or so): the Blender-built body (see carmodel.ts) in team paint under a clear coat, the
 * player's accent in the decal, the wing and the springs, its wheels, lamps, glow and boost jets.
 */

/**
 * What a car sees in its panels. Normal mode: the arena itself, photographed once from its middle into a cube
 * (stage.captureEnv) and looked up where the reflected ray really lands on the walls, so the boards and the goals
 * slide over the paint as the car drives past them. Chromebook mode: the sky's own photograph (one look-up), the
 * line of the stands under it and the pitch below. Both sharp, which is what makes paint look like paint.
 */
export const CAR_SKY = {
  uCarCube: { value: null as THREE.CubeTexture | null },
  uCarOn: { value: 0 },
  uSkyUp: { value: new THREE.Color(0.3, 0.45, 0.8) },
  uSkyLow: { value: new THREE.Color(0.7, 0.8, 0.95) },
  uTurf: { value: new THREE.Color(0.05, 0.09, 0.03) },
};
const SKY_PARS = LEAN_CAR
  ? `${PHOTO_GLSL}
  uniform vec3 uSkyUp, uSkyLow, uTurf; uniform samplerCube uCity; uniform float uCityOn;
  vec3 carSky(vec3 p, vec3 d, float lod){
    vec3 c;
    if (uCityOn > 0.5) c = textureCube(uCity, d).rgb;
    else {
      vec3 up = vec3(d.x, max(d.y, 0.03), d.z);
      c = mix(uSkyLow, uSkyUp, smoothstep(0.0, 0.7, d.y));
      if (uPhoto > 0.001) c = mix(c, photoAt(normalize(up)), uPhoto);
      c = mix(uSkyLow * 0.22, c, smoothstep(0.03, 0.14, d.y));
    }
    return mix(uTurf, min(c, vec3(4.0)), smoothstep(-0.05, 0.015, d.y));
  }`
  : `uniform samplerCube uCarCube; uniform float uCarOn; uniform vec3 uSkyUp, uSkyLow, uTurf;
  vec3 carSky(vec3 p, vec3 d, float lod){
    if (uCarOn < 0.5) return mix(uTurf, mix(uSkyLow, uSkyUp, smoothstep(0.0, 0.7, d.y)), smoothstep(-0.05, 0.02, d.y));
    // (the ray carried on to the bowl's own walls and floor; the sky is as good as endless)
    vec3 b = vec3(d.x > 0.0 ? 41.5 : -41.5, d.y > 0.0 ? 400.0 : 0.0, d.z > 0.0 ? 52.0 : -52.0);
    vec3 k = abs((b - p) / (d + sign(d + vec3(1e-6)) * 1e-4));
    float t = min(k.x, min(k.y, k.z));
    vec3 q = mix(p + d * t - vec3(0.0, 2.5, 0.0), d * 60.0, smoothstep(0.1, 0.5, d.y));
    // (the mip picked by how fast the ray swings over the curve: read at full size a shoulder was all moire)
    vec3 c = texture(uCarCube, q, lod).rgb;
    return min(c, vec3(12.0));
  }`;
const SKY_VERT = '\nvarying vec3 vWp;';
const SKY_VERT2 = '\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;';
/** the uniforms and functions of the above put into a material's program */
function skied(sh: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(sh.uniforms, CAR_SKY, LEAN_CAR ? { ...PHOTO_U, uCity: WORLD_U.uCity, uCityOn: WORLD_U.uCityOn } : {});
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${SKY_VERT}`).replace('#include <begin_vertex>', `#include <begin_vertex>${SKY_VERT2}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${SKY_PARS}`);
}

/** the clear coat: a mirror of the sky and the arena over everything under it, faint looking straight in and
 * full at the edges, as lacquer is */
const COAT = `
  {
    vec3 sv = normalize(vViewPosition);
    vec3 sr = inverseTransformDirection(reflect(-sv, normal), viewMatrix);
    float nv = clamp(dot(normal, sv), 0.0, 1.0);
    float sf = 0.05 + 0.95 * pow(1.0 - nv, 4.6);
    vec3 sk = carSky(vWp, sr, COAT_LOD);
    reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * COAT_BASE + sk * sf * COAT_K * vAo * (0.35 + 0.65 * vAo);
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= 0.0;
    #endif
    // (what the coat sends back never reaches the colour under it)
    reflectedLight.directDiffuse *= 1.0 - sf * 0.8;
    reflectedLight.indirectDiffuse *= 1.0 - sf * 0.8;
  }`;

/** a tyre's face from its spot in the unit wheel (axis y, radius 1): blocks round the tread, a moulded ring, and
 * (normal mode) the maker's name raised on the sidewall; fading out as they get finer than a pixel */
const TYRE = `
  float tyre(vec3 p){
    float r = length(p.xz), a = atan(p.z, p.x) / 6.2831853;
    float k = 1.0 - smoothstep(0.25, 0.8, (fwidth(p.x) + fwidth(p.z)) * 9.0);
    float tread = smoothstep(0.95, 0.975, r);
    float cut = smoothstep(0.36, 0.44, abs(fract(a * 36.0 + abs(p.y) * 1.3) - 0.5));
    float block = 1.0 - 0.6 * cut;
    float ring = (1.0 - smoothstep(0.004, 0.012, abs(r - 0.925))) + (1.0 - smoothstep(0.004, 0.012, abs(r - 0.755)));
    return mix(1.0, mix(1.0 + ring * 0.8, block * 1.25, tread), k);
  }`;
let letterTex: THREE.CanvasTexture | null = null;
/** the sidewall's lettering, twice round */
function letters(): THREE.CanvasTexture {
  if (letterTex) return letterTex;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 2048, 64);
  x.fillStyle = '#fff';
  x.textBaseline = 'middle';
  x.font = '800 50px "Barlow Condensed", Arial, sans-serif';
  x.fillText('BOOSTBALL', 60, 34);
  x.font = '800 30px "Barlow Condensed", Arial, sans-serif';
  x.fillText('GRIP  R18   245/40', 420, 36);
  x.font = '800 50px "Barlow Condensed", Arial, sans-serif';
  x.fillText('BOOSTBALL', 1084, 34);
  x.font = '800 30px "Barlow Condensed", Arial, sans-serif';
  x.fillText('GRIP  R18   245/40', 1444, 36);
  letterTex = new THREE.CanvasTexture(c);
  letterTex.wrapS = THREE.RepeatWrapping;
  letterTex.anisotropy = 4;
  return letterTex;
}

/** the light held out of a part's crevices (each corner carries how open to the sky it is), and, with a coat, the
 * sharp mirror of a lacquered panel over it. coat: how strong; base: how much of the soft reflection under it stays */
function crevices<T extends THREE.MeshStandardMaterial>(m: T, key: string, coat = 0, base = 0.5, lod = 0): T {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r);
    if (coat) skied(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao;\nvarying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = ao;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;').replace(
      '#include <aomap_fragment>',
      `reflectedLight.indirectDiffuse *= vAo;
      reflectedLight.indirectSpecular *= vAo * vAo;
      reflectedLight.directDiffuse *= 0.35 + 0.65 * vAo;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= vAo * vAo;
      #endif${coat ? COAT.replaceAll('COAT_K', coat.toFixed(2)).replaceAll('COAT_BASE', base.toFixed(2)).replaceAll('COAT_LOD', lod.toFixed(1)) : ''}`,
    );
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** glass and clear covers: what's behind shows through, the sky lies over it */
function clear(tint: THREE.Color, body: number, key: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    skied(sh);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{
        vec3 sv = normalize(vViewPosition);
        vec3 sr = inverseTransformDirection(reflect(-sv, normal), viewMatrix);
        float f = 0.05 + 0.95 * pow(1.0 - clamp(dot(normal, sv), 0.0, 1.0), 4.2);
        vec3 sk = carSky(vWp, sr, 0.0);
        float a = clamp(${body.toFixed(2)} + f, 0.0, 1.0);
        // (laid over what's behind it: the tint's own colour, the mirror, the sun's spark)
        gl_FragColor = vec4((diffuseColor.rgb * 0.5 * ${body.toFixed(2)} + sk * f * 1.15 + reflectedLight.directSpecular) / max(a, 0.01), a);
      }`,
    );
  };
  m.customProgramCacheKey = () => key;
  return m;
}

export const TEAM_COLORS = [0x1458ff, 0xff5a0a];
/** 0 by day … 1 at night: lamps, beams and underglow come up with the dark (set with the time) */
export const carNight = { value: 0 };

/** a soft round glow for the lamps' glare */
let glareTex: THREE.CanvasTexture | null = null;
function glare(): THREE.CanvasTexture {
  if (glareTex) return glareTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  // a thin horizontal streak through it
  const s = x.createLinearGradient(0, 0, 128, 0);
  s.addColorStop(0, 'rgba(255,255,255,0)');
  s.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  s.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = s;
  x.fillRect(0, 62, 128, 4);
  glareTex = new THREE.CanvasTexture(c);
  return glareTex;
}

/** a fine hex mesh for the grille */
let meshTex: THREE.CanvasTexture | null = null;
function grilleTex(): THREE.CanvasTexture {
  if (meshTex) return meshTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#16181c';
  x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#020203';
  for (let r = 0; r < 8; r++)
    for (let q = 0; q < 34; q++) {
      const cx = q * 8 + (r % 2) * 4;
      const cy = r * 8 + 4;
      x.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        x.lineTo(cx + Math.cos(a) * 3.2, cy + Math.sin(a) * 3.2);
      }
      x.fill();
    }
  meshTex = new THREE.CanvasTexture(c);
  meshTex.colorSpace = THREE.SRGBColorSpace;
  return meshTex;
}

export { DECALS, FINISHES } from '../loadout.ts';

const TEAM_HUE = [0.625, 0.06];
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));

/**
 * In a match a car must read as its team's at a glance, whatever it's painted. Colours are judged
 * by family: the blue team's runs cyan to violet, the orange team's red through orange to gold.
 *   - The main paint takes a deep, rich shade of the team's own family (one already in it keeps its
 *     hue; anything else, white and black too, turns to the team's colour at its own lightness).
 *   - The accent (and so every stripe, flame, tiger stripe, checker and camo patch drawn in it) and
 *     the rims: one in the other team's family turns to a shade of the team's own; neutrals
 *     (white, silver, black) and in-between colours (green) stay as picked.
 *   - The underglow: one in the other team's family becomes the team's light.
 * The garage and showroom show the paint exactly as picked.
 */
// (each team's family, as hue windows round its colour: the main paint must sit in the narrow one,
// nothing may sit in the other team's wide one)
const OWN = [0.11, 0.03];
const WIDE = [0.17, 0.15];
const inFamily = (h: number, team: number, wide: boolean) => hueGap(h, TEAM_HUE[team]) <= (wide ? WIDE : OWN)[team];

function teamPaint(pt: Paint, look: { accent: number }, team: number): void {
  const hsl = { h: 0, s: 0, l: 0 };
  const th = TEAM_HUE[team] ?? TEAM_HUE[0];
  const foe = 1 - team;
  const loud = () => hsl.s > 0.22 && hsl.l > 0.08 && hsl.l < 0.95;
  if (pt.main >= 0) {
    new THREE.Color(pt.main).getHSL(hsl);
    const h = hsl.s > 0.25 && inFamily(hsl.h, team, false) ? hsl.h : th;
    // (never so dark that orange turns to brown, or blue to black, in a corner of the screen)
    pt.main = new THREE.Color().setHSL(h, Math.max(hsl.s, team === 1 ? 0.9 : 0.75), Math.min(0.58, Math.max(team === 1 ? 0.46 : 0.34, hsl.l))).getHex();
  }
  // a colour in the other team's family turned to a shade of this team's (its lightness kept)
  const toOwn = (c: number): number => {
    new THREE.Color(c).getHSL(hsl);
    if (!loud() || !inFamily(hsl.h, foe, true)) return c;
    return new THREE.Color().setHSL(th, Math.max(0.65, hsl.s), Math.min(0.75, Math.max(0.35, hsl.l))).getHex();
  };
  look.accent = toOwn(look.accent);
  // (rims in the other team's colour follow the accent instead, which is the team's by now)
  const rc = RIMS[pt.rim]?.c;
  if (typeof rc === 'number' && toOwn(rc) !== rc) pt.rim = RIMS.findIndex((r) => r.c === 'accent');
  const g = GLOWS[pt.glow]?.c;
  const gc = g === 'accent' ? look.accent : typeof g === 'number' ? g : null;
  if (gc !== null) {
    new THREE.Color(gc).getHSL(hsl);
    if (loud() && inFamily(hsl.h, foe, true)) pt.glow = GLOWS.findIndex((x) => x.c === 'team');
  }
}

/** the underglow's colour: the one picked, else the team's */
function glowColour(pt: Paint, team: number, acc: THREE.Color): THREE.Color {
  const g = GLOWS[pt.glow]?.c ?? null;
  if (g === 'accent') return acc.clone();
  if (typeof g === 'number') return new THREE.Color(g);
  return new THREE.Color(team === 0 ? 0x2a7bff : 0xff7a1a);
}

const TAIL_ON = new THREE.Color(1.15, 0.014, 0.014);

/** a name plate's height over a near car, cm */
const TAG_H = 42;

/** where else a car could dip into a boost pad: under its middle, nose and tail, and the corners of its roof */
const RIDE_PTS: [number, number, number][] = [[10, 0, -9], [60, 0, -7], [-42, 0, -7], [60, 32, -5], [60, -32, -5], [-42, 32, -5], [-42, -32, -5], [20, 26, 28], [20, -26, 28], [-36, 26, 28], [-36, -26, 28]];
const RIDE_N = [0, 0, 0, 0], RIDE_V = new THREE.Vector3(), RIDE_Q = new THREE.Quaternion(), RIDE_E = new THREE.Euler();

export class CarView {
  readonly group = new THREE.Group();
  private readonly paint: THREE.MeshPhysicalMaterial;
  private wheels: { pivot: THREE.Group; spin: THREE.Group; r: number; front: boolean; z0: number; z: number; v: number }[] = [];
  private flames: THREE.Object3D[] = [];
  /** the jets' colour */
  private readonly jetC: THREE.Color;
  /** the jets' light thrown on the ground behind the car */
  private boostPool: THREE.Mesh;
  private nozzleGlow: THREE.MeshBasicMaterial;
  private spin = 0;
  private steerV = 0;
  /** the antenna: a whip on a spring, thrown back by the car's pulls and knocks (normal mode) */
  private whip: THREE.Group | null = null;
  private readonly whipA = { x: 0, y: 0, vx: 0, vy: 0 };
  private readonly velWas = new THREE.Vector3();
  /** seconds off the ground, and how fast it was coming down: for the landing */
  airT = 0;
  private down = 0;
  /** how hard it has just landed (cm/s, 0: it hasn't), read and cleared by the game */
  landed = 0;
  private tag: THREE.Sprite | null = null;
  readonly team: number;
  boostVis = 0;
  /** the tail lamps' light: running, up hard under the brakes */
  private tailC: THREE.Color;
  private brake = 0;
  readonly loadout: ReturnType<typeof unpackLoadout>;
  /** the rest of the look: main paint, rims, tint, underglow, topper */
  readonly paintLook: Paint;
  /** where the boost jets leave the car (car frame), for the trail */
  readonly jets: THREE.Vector3[] = [];
  /** the height the car's origin rides at on flat ground */
  readonly rest: number;
  /** a soft contact shadow on whatever surface the wheels are on */
  private contact: THREE.Mesh;
  /** team light thrown on the ground under the car */
  private under: THREE.Mesh;
  /** the headlights' beams and the lamps' glare */
  private beams: THREE.ShaderMaterial;
  private glares: THREE.Sprite[] = [];
  /** the shock cone round the nose when supersonic */
  private mach: THREE.Mesh;
  private machK = 0;

  /** color: the accent in the low 24 bits, the decal and finish above them (see carLook) */
  /** teamSafe (every car in a match): the paint kept readable as its team's (see teamPaint) */
  constructor(team: number, color: number, name?: string, paint?: number, teamSafe = true) {
    this.team = team;
    const look = unpackLoadout(color);
    this.loadout = look;
    const pt = unpackPaint(paint);
    if (teamSafe) teamPaint(pt, look, team);
    this.paintLook = pt;
    const { g, rig: R } = carModel(look.body);
    this.rest = -R.ground;
    // (the body in the team's colour unless a main paint of your own is picked)
    const teamC = new THREE.Color(pt.main >= 0 ? pt.main : TEAM_COLORS[team]);
    const accC = new THREE.Color(look.accent);
    // the paint: candy gloss (a saturated base under a mirror clear coat), matte, metallic or pearl
    const fin = [
      { metalness: 0.28, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.0 },
      { metalness: 0.05, roughness: 0.58, clearcoat: 0.15, clearcoatRoughness: 0.5, envMapIntensity: 0.8 },
      { metalness: 0.8, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.5 },
      { metalness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.3, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [250, 700] as [number, number] },
      // satin: a soft sheen, between gloss and matte
      { metalness: 0.3, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 1.2 },
      // chrome: a mirror in the paint's colour
      { metalness: 1, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.4 },
    ];
    const pick = fin[look.finish] ? look.finish : 0;
    // (a metal shows only what it reflects, and Chromebook mode has next to nothing for it to: the orange
    // team's metallic, pearl and chrome cars came out brown)
    if (LEAN_CAR) fin[pick].metalness = Math.min(fin[pick].metalness, 0.3);
    // (the pigment itself is deep: it's the sun on it that's bright. As light as the team's colour on the screen,
    // the blue washed out to lavender in the sun)
    this.paint = new THREE.MeshPhysicalMaterial({ color: teamC.clone().multiplyScalar(look.finish === 1 ? 0.8 : (team === 0 ? 0.66 : 0.78) * (LEAN_CAR ? 1.3 : 1)), ...fin[pick] });
    const uAcc = { value: accC };
    const uTeam = { value: teamC.clone() };
    const uDecal = { value: look.decal };
    const uArchF = { value: new THREE.Vector3(...R.archF) };
    const uArchR = { value: new THREE.Vector3(...R.archR) };
    const uWaist = { value: R.waist };
    const uFlake = { value: look.finish === 1 ? 0 : look.finish === 2 ? 1.6 : 1 };
    this.paint.onBeforeCompile = (sh) => {
      sh.uniforms.uAcc = uAcc;
      sh.uniforms.uTeam = uTeam;
      sh.uniforms.uDecal = uDecal;
      sh.uniforms.uArchF = uArchF;
      sh.uniforms.uArchR = uArchR;
      sh.uniforms.uWaist = uWaist;
      sh.uniforms.uFlake = uFlake;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;\nvObjN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;\nuniform vec3 uAcc;\nuniform vec3 uTeam;\nuniform float uDecal;\nuniform float uFlake;\nuniform vec3 uArchF;\nuniform vec3 uArchR;\nuniform float uWaist;\nfloat bbH(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }\nfloat bbN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(bbH(i), bbH(i + vec2(1.0, 0.0)), u.x), mix(bbH(i + vec2(0.0, 1.0)), bbH(i + vec2(1.0, 1.0)), u.x), u.y); }')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 o = vObj;
          float ay = abs(o.y);
          // (the panels facing the sky, and the ones facing out to the side)
          float top = smoothstep(0.35, 0.55, vObjN.z);
          float flank = smoothstep(0.5, 0.7, abs(vObjN.y)) * step(30.0, ay);
          // twin stripes over the bonnet, roof and deck
          float st = (1.0 - smoothstep(2.3, 2.6, abs(ay - 6.2))) * top;
          // a blade down each flank: from behind the front wheel, rising and widening to the tail
          float sw = o.z - (uWaist - 13.0 - o.x * 0.11);
          float swW = mix(0.9, 3.2, smoothstep(30.0, -30.0, o.x));
          float sws = (1.0 - smoothstep(swW - 0.3, swW, abs(sw))) * flank * step(o.x, 30.0) * step(-16.0, o.x);
          // a thin pinstripe under it
          float pin = (1.0 - smoothstep(0.22, 0.45, abs(sw + swW + 1.4))) * flank * step(o.x, 28.0) * step(-16.0, o.x);
          // an accent lip round each arch
          float hf = uArchF.z > 0.0 ? abs(length(o.xz - uArchF.xy) - uArchF.z) : 99.0;
          float hr = uArchR.z > 0.0 ? abs(length(o.xz - uArchR.xy) - uArchR.z) : 99.0;
          float lip = 0.0;
          float blade = max(sws, pin);
          float dec;
          if (uDecal < 0.5) dec = max(max(st, lip), blade);
          else if (uDecal < 1.5) dec = max(lip, blade);
          else if (uDecal < 2.5) {
            // one wide stripe nose to tail, with thin pinstripes either side
            float w = (1.0 - smoothstep(9.0, 9.4, ay)) + (1.0 - smoothstep(0.4, 0.7, abs(ay - 11.4)));
            dec = max(lip, min(1.0, w) * top);
          } else if (uDecal < 3.5) {
            // two-tone: the upper body in the accent, split along a sharp waistline
            float waist = uWaist + o.x * 0.04;
            dec = max(lip, smoothstep(waist - 0.25, waist + 0.25, o.z));
          } else if (uDecal < 4.5) {
            // hex cells breaking up toward the tail
            vec2 hp = vec2(o.x, o.z + ay * 0.6) / 4.2;
            vec2 hs = vec2(1.0, 1.7320508);
            vec2 a = mod(hp, hs) - hs * 0.5;
            vec2 b2 = mod(hp - hs * 0.5, hs) - hs * 0.5;
            vec2 gh = dot(a, a) < dot(b2, b2) ? a : b2;
            vec2 cellId = hp - gh;
            float hcell = fract(sin(dot(floor(cellId * 2.0), vec2(12.9898, 78.233))) * 43758.5453);
            float fill = step(hcell, smoothstep(30.0, -50.0, o.x) * 1.2 - 0.1);
            float inside = step(0.08, 0.5 - max(dot(abs(gh), normalize(hs)), abs(gh.x)));
            dec = max(lip, fill * inside * step(6.0, o.z));
          } else if (uDecal < 5.5) dec = lip;
          vec3 decC = uAcc;
          if (uDecal > 5.5 && uDecal < 6.5) {
            // flames licking back from the nose over the bonnet and down the flanks, hot at their roots
            float fx = (58.0 - o.x) / 75.0;
            float fy = ay > 30.0 ? o.z * 1.3 : ay * 0.8;
            float lick = 0.5 + 0.22 * sin(fy * 0.42) + 0.14 * sin(fy * 1.1 + 1.7) + 0.08 * sin(fy * 2.3 + 0.4);
            float flame = step(fx, lick) * step(-0.05, fx) * step(1.0, o.z);
            dec = max(lip, flame);
            decC = mix(mix(uAcc, vec3(1.0, 0.82, 0.25), 0.7), uAcc, smoothstep(0.0, 0.45, fx / max(lick, 0.01)));
          } else if (uDecal > 6.5 && uDecal < 7.5) {
            // a chequered band over the bonnet, roof and deck
            float ck = mod(floor(o.x / 5.0) + floor((ay * sign(o.y) + 40.0) / 5.0), 2.0);
            dec = max(lip, ck * top * step(ay, 20.0));
          } else if (uDecal > 7.5 && uDecal < 8.5) {
            // camouflage: blots in the accent and a darker shade of it
            vec2 q = vec2(o.x, o.z + ay * 0.7) / 11.0;
            float n1 = bbN(q) * 0.65 + bbN(q * 2.3 + 7.0) * 0.35;
            float n2 = bbN(q * 1.6 + 3.1) * 0.65 + bbN(q * 3.1 + 1.0) * 0.35;
            dec = max(lip, smoothstep(0.5, 0.53, n1) + smoothstep(0.58, 0.61, n2));
            decC = mix(uAcc, uAcc * 0.42, smoothstep(0.58, 0.61, n2) * (1.0 - smoothstep(0.5, 0.53, n1)));
            dec = min(dec, 1.0);
          } else if (uDecal > 8.5) {
            // tiger stripes raking back along the body
            float tg = sin(o.x * 0.32 + (bbN(vec2(o.z * 0.12, ay * 0.07)) - 0.5) * 6.0 + ay * 0.06);
            dec = max(lip, smoothstep(0.55, 0.72, tg) * step(3.0, o.z));
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, decC, dec);
          // the wheel wells: dark inside each arch
          // (out where the wheels are only: inboard of them the same circle is the tail panel, the bonnet)
          float well = max(step(length(o.xz - uArchF.xy), uArchF.z - 0.5), step(length(o.xz - uArchR.xy), uArchR.z - 0.5)) * step(22.0, ay) * (1.0 - smoothstep(-0.05, 0.1, vObjN.z));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018), well);
          // dark sills along the bottom
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), smoothstep(-8.0, -10.0, o.z));`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          // metallic flake under the clear coat: a fine glitter in the base layer's highlights
          {
            vec3 fc = floor(vObj * 7.0);
            vec3 fr = fract(sin(vec3(dot(fc, vec3(12.9898, 78.233, 37.719)), dot(fc, vec3(39.346, 11.135, 83.155)), dot(fc, vec3(73.156, 52.235, 9.151)))) * 43758.5453) - 0.5;
            // (fading out once a flake is under a pixel, so it never turns to noise)
            normal = normalize(normal + fr * 0.035 * uFlake * (1.0 - smoothstep(0.05, 0.14, length(fwidth(vObj)))));
          }
          // candy depth: the colour deepens and saturates where the panel turns away, glows where it faces you
          {
            float ndv = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
            vec3 deep = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.25));
            diffuseColor.rgb = mix(deep * 0.6, diffuseColor.rgb * 1.1, pow(ndv, 0.7));
          }`,
        );
    };
    // (the coat's mirror: full on gloss, metallic, pearl; soft on satin, hardly there on matte)
    const coat = [1.25, 0.28, 1.3, 1.3, 0.7, 1.1][pick];
    crevices(this.paint, `bbcarpaint7${pick}`, coat, pick === 5 ? 1 : 0.55, pick === 1 ? 5 : pick === 4 ? 3.5 : 0);
    // woven carbon under a clear coat: a twill of tows, each catching the light across its width
    const carbon = new THREE.MeshPhysicalMaterial({ color: 0x1a1c22, roughness: 0.38, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.16, envMapIntensity: 0.9 });
    carbon.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCo;\nvarying vec3 vCn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCo = position;\nvCn = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCo;\nvarying vec3 vCn;\nfloat cWeave;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec3 an = abs(vCn);
            vec2 q = (an.x > an.y && an.x > an.z ? vCo.yz : (an.y > an.z ? vCo.xz : vCo.xy)) * 1.7;
            // (a twill: each tow steps one over from the last, so the weave runs on the diagonal)
            vec2 c = floor(q + vec2(floor(q.y) * 0.5, 0.0));
            vec2 f = fract(q + vec2(floor(q.y) * 0.5, 0.0));
            float dir = mod(c.x + c.y, 2.0);
            float tow = sin((dir < 0.5 ? f.x : f.y) * 3.14159);
            float k = 1.0 - smoothstep(0.35, 0.9, length(fwidth(q)));
            cWeave = mix(0.5, mix(0.45, 1.0, tow) * (dir < 0.5 ? 1.0 : 0.72), k);
            diffuseColor.rgb *= 0.55 + cWeave;
          }`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1.25, 0.75, cWeave);');
    };
    crevices(carbon, 'bbcarbon4', 0.75, 0.6, 1.0);
    // tinted glass over a real cabin, the sky and the arena lying across it
    const glass = clear(new THREE.Color(TINTS[pt.tint]?.c ?? 0x05070c), 0.5, 'bbcarglass4');
    const lensM = clear(new THREE.Color(0xffffff).multiplyScalar(0.05), 0.02, 'bbcarlens1');
    // rubber seals, grilles' surrounds, the cabin: satin black
    const blackM = crevices(new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.7 }), 'bbblack1');
    const accentM = crevices(new THREE.MeshPhysicalMaterial({ color: accC, metalness: look.finish === 2 ? 0.85 : 0.5, roughness: look.finish === 1 ? 0.55 : 0.26, clearcoat: look.finish === 1 ? 0.1 : 1, clearcoatRoughness: 0.14 }), 'bbaccent3', look.finish === 1 ? 0.3 : 1.1);
    // the engine, the bells, the bars: brushed steel, seen inside too
    const metalM = crevices(new THREE.MeshStandardMaterial({ color: 0xb0b6c0, roughness: 0.22, metalness: 1, envMapIntensity: 1.5, side: THREE.DoubleSide }), 'bbmetal2');
    const grilleM = new THREE.MeshStandardMaterial({ map: grilleTex(), roughness: 0.6, metalness: 0.3 });
    grilleM.map!.repeat.set(1, 1);
    const rubberM = new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.78, metalness: 0 });
    rubberM.onBeforeCompile = (sh) => {
      sh.uniforms.tLetters = { value: letters() };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTy = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTy;\nuniform sampler2D tLetters;\n${TYRE}`).replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb *= tyre(vTy);
        {
          float lr = length(vTy.xz), la = atan(vTy.z, vTy.x) / 6.2831853;
          // (read from outside on either side of the car)
          float lt = texture2D(tLetters, vec2(vTy.y > 0.0 ? -la : la, (lr - 0.775) / 0.13)).r * step(0.775, lr) * step(lr, 0.905);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62), lt * 0.85);
        }`,
      );
    };
    const rubber = crevices(rubberM, 'bbrubber4');
    // gunmetal rims (a painted accent shows on the calipers and the centre caps)
    // machined silver rims, a touch of the accent in them: they read as wheels from the chase camera
    // (dark rims went black at any distance)
    const rimDef = RIMS[pt.rim]?.c ?? 0xb4bac4;
    const rimC = rimDef === 'accent' ? accC.clone() : pt.rim === 0 ? new THREE.Color(0xb4bac4).lerp(accC, look.accent === 0xffffff ? 0 : 0.12) : new THREE.Color(rimDef);
    const rimM = crevices(new THREE.MeshPhysicalMaterial({ color: rimC, roughness: 0.27, metalness: 0.9, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 1.5, side: THREE.DoubleSide }), 'bbrim2', 0.8, 0.9);
    // the brakes: a drilled, slotted iron disc, swept bright by the pads; the dark of the wheel behind it
    const discM = new THREE.MeshStandardMaterial({ color: 0x8a8d94, roughness: 0.34, metalness: 0.9, side: THREE.DoubleSide, envMapIntensity: 1.2 });
    discM.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDi;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDi = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDi;').replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float r = length(vDi.xz), a = atan(vDi.z, vDi.x) / 6.2831853;
          float swept = smoothstep(0.255, 0.27, r) * step(-0.08, vDi.y);
          float row = floor((r - 0.28) / 0.07), s = fract(a * 20.0 + row * 0.33) - 0.5;
          float hole = 1.0 - smoothstep(0.011, 0.016, length(vec2(s / 20.0 * 6.2831853 * r, fract((r - 0.28) / 0.07) * 0.07 - 0.035)));
          float fine = 0.92 + 0.08 * sin(r * 620.0);
          diffuseColor.rgb = mix(vec3(0.03), diffuseColor.rgb * fine * (1.0 - 0.9 * hole), swept);
          if (vDi.y < -0.1) diffuseColor.rgb = vec3(0.006);
        }`,
      );
    };
    discM.customProgramCacheKey = () => 'bbdisc1';
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5, metalness: 0.5 });

    const add = (geo: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    // (Chromebook mode: all the cars' paint, then all the rest of them: the same shader drawn in a run)
    const paintMesh = add(g.paint, this.paint);
    paintMesh.renderOrder = LEAN_CAR ? -4 : 0;
    const glassMesh = add(g.glass, glass);
    const carbonMesh = add(g.carbon, carbon);
    add(g.accent, accentM);
    const metalMesh = add(g.metal, metalM);
    const grilleMesh = add(g.grille, grilleM, false);
    const blackMesh = add(g.black, blackM);
    if (!LEAN_CAR) {
      glassMesh.castShadow = false;
      glassMesh.renderOrder = 1;
      add(g.lens, lensM, false).renderOrder = 1;
    }
    const headM = add(g.head, new THREE.MeshBasicMaterial({ color: LEAN_CAR ? new THREE.Color(1.6, 1.65, 1.8) : new THREE.Color(2.6, 2.7, 3.0) }), false);
    // (Chromebook mode has no bloom to spread the light, so a full red there reads as red, not orange)
    const tailM = add(g.tail, new THREE.MeshBasicMaterial({ color: LEAN_CAR ? new THREE.Color(0.95, 0.008, 0.012) : TAIL_ON.clone() }), false);
    this.tailC = (tailM.material as THREE.MeshBasicMaterial).color;
    // boost nozzles and flames
    this.nozzleGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.02, 0.015) });
    // the jet takes the trail's colour
    const jd = TRAIL_DEFS[look.trail]?.jet ?? 'team';
    const jc = jd === 'accent' ? new THREE.Color(look.accent) : typeof jd === 'number' ? new THREE.Color(jd) : null;
    this.jetC = new THREE.Color(jc ?? (team === 0 ? 0x4f9dff : 0xff8a2a));
    for (const sy of [-1, 1]) {
      const [jx, jy, jz] = R.jets[sy < 0 ? 1 : 0];
      // the glow sits deep in the pipe: a dark bore at rest, white-hot when boosting
      add(new THREE.CircleGeometry(4.6, 18).rotateY(-Math.PI / 2).translate(jx + 7, jy, jz), this.nozzleGlow, false);
      this.jets.push(new THREE.Vector3(jx - 2, jy, jz));
      // (its flame: every car's in one draw, see carFlames)
      const fl = new THREE.Object3D();
      fl.position.set(jx + 5, jy, jz);
      this.flames.push(fl);
    }
    {
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uA: { value: 0.7 } },
        vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uA; varying vec2 vU; void main(){ float d = length(vU * vec2(1.0, 1.0)); float k = pow(1.0 - smoothstep(0.25, 1.0, d), 1.6); gl_FragColor = vec4(0.0, 0.0, 0.0, k * uA); }`,
      });
      m.polygonOffset = true;
      m.polygonOffsetFactor = -3;
      this.contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      this.contact.scale.set(150, 104, 1);
      this.contact.position.set(8, 0, R.ground + 0.6);
      this.contact.renderOrder = 2;
      // (Chromebook mode: drawn with every other car's in one instanced call: see carShadows)
      if (LEAN_CAR) this.contact.updateMatrix();
      else this.group.add(this.contact);
    }
    {
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uA: { value: 0 }, uC: { value: glowColour(pt, team, accC) }, uT: { value: 0 } },
        vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uA; uniform vec3 uC; uniform float uT; varying vec2 vU; void main(){ vec2 q = vU * vec2(1.0, 1.25); float d = length(q); float k = pow(max(1.0 - d, 0.0), 2.0) * (0.85 + 0.15 * sin(uT * 3.0)); gl_FragColor = vec4(uC * k * uA * 2.2, k * uA); }`,
      });
      m.polygonOffset = true;
      m.polygonOffsetFactor = -4;
      this.under = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      this.under.scale.set(260, 190, 1);
      this.under.position.set(4, 0, R.ground + 0.9);
      this.under.renderOrder = 3;
      // (Chromebook mode: with the shadows, every car's in one: see carShadows)
      if (LEAN_CAR) this.under.updateMatrix();
      else this.group.add(this.under);
    }
    {
      const m = (this.under.material as THREE.ShaderMaterial).clone();
      m.uniforms.uC = { value: this.jetC };
      this.boostPool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      this.boostPool.scale.set(420, 240, 1);
      this.boostPool.position.set(-150, 0, R.ground + 1.1);
      this.boostPool.renderOrder = 3;
      this.boostPool.visible = false;
      this.group.add(this.boostPool);
    }
    // the lamps: where the head and tail light geometry sits
    const [hx, hy, hz] = R.head;
    const [tx, ty, tz] = R.tail;
    this.beams = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uK: { value: 0 } },
      vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main(){ vL = uv.y; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uK; varying float vL; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); float a = f * pow(clamp(vL, 0.0, 1.0), 1.8) * uK; gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * a, a); }`,
    });
    const glareM = (c: THREE.Color) => new THREE.SpriteMaterial({ map: glare(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const headG = glareM(new THREE.Color(0.75, 0.78, 0.86));
    const tailG = glareM(new THREE.Color(1.8, 0.12, 0.08));
    // (Chromebook mode: no beams or glare sprites: six draws a car)
    for (const sy of chromebook() ? [] : [-1, 1]) {
      // a cone of light reaching forward and a little down
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 70, 520, 16, 1, true), this.beams);
      cone.geometry.rotateZ(Math.PI / 2);
      cone.geometry.translate(260, 0, 0);
      cone.position.set(hx, sy * hy, hz);
      cone.rotation.set(0, 0.12, sy * -0.04);
      cone.renderOrder = 8;
      cone.frustumCulled = false;
      this.group.add(cone);
      const h = new THREE.Sprite(headG);
      h.position.set(hx + 1.5, sy * hy, hz);
      h.scale.setScalar(19);
      h.renderOrder = 12;
      this.group.add(h);
      this.glares.push(h);
      const tl = new THREE.Sprite(tailG);
      tl.position.set(tx - 1.5, sy * ty, tz);
      tl.scale.setScalar(16);
      tl.renderOrder = 12;
      this.group.add(tl);
      this.glares.push(tl);
    }
    // the shock cone: a thin shell swept back from the nose, bright only at its rim
    {
      const cg = new THREE.ConeGeometry(95, 230, 32, 1, true);
      cg.rotateZ(-Math.PI / 2);
      cg.translate(-30, 0, 0);
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uK: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(team === 0 ? 0x9cc8ff : 0xffc89c) } },
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uK; uniform float uT; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
            float along = clamp((85.0 - vP.x) / 230.0, 0.0, 1.0);
            float rip = 0.6 + 0.4 * sin(vP.x * 0.12 + uT * 40.0);
            float a = f * (1.0 - along) * smoothstep(0.0, 0.08, along) * rip * uK;
            gl_FragColor = vec4(uC * a * 1.6, a); }`,
      });
      this.mach = new THREE.Mesh(cg, m);
      this.mach.visible = false;
      this.mach.renderOrder = 9;
      this.mach.frustumCulled = false;
      this.group.add(this.mach);
    }
    // an antenna off the rear deck, leaning back, with a little team-coloured topper
    // (Chromebook mode leaves it off, and each wheel is its tyre and rim only: 14 draws a car fewer)
    const lean = chromebook();
    if (lean) {
      // Chromebook mode: the small fixed parts baked together: the lamps into one unlit mesh, the
      // accents and nozzles into one lit one, the two nozzle glows into one (it still lights up)
      const kids = this.group.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh);
      const of = (m: THREE.Material) => kids.filter((k) => k.material === m);
      // (the lamps and the two nozzle glows in one unlit mesh: the glows' corners carry a weight that
      // takes the boost's light, so they still burn when boosting)
      const glows = of(this.nozzleGlow);
      const lampM = new THREE.MeshBasicMaterial({ vertexColors: true });
      const glowSet = new Map(glows.map((g) => [g, 1]));
      const lamps = bake(this.group, [headM, tailM, ...glows], lampM, true, new Map(glows.map((g) => [g, new THREE.Color(0, 0, 0)])), glowSet);
      // (the glass, the carbon trim and the grille join them, in flat colours: 3 draws fewer)
      const flat = new Map<THREE.Mesh, THREE.Color>([
        [glassMesh, new THREE.Color(0x0b0e16)],
        [carbonMesh, new THREE.Color(0x2b2e36)],
        [grilleMesh, new THREE.Color(0x16181c)],
        [blackMesh, new THREE.Color(0x0c0d10)],
        [metalMesh, new THREE.Color(0x8d949f)],
      ]);
      const trim = bake(this.group, [glassMesh, carbonMesh, grilleMesh, metalMesh, blackMesh, ...of(accentM)], new THREE.MeshBasicMaterial(), true, flat, new Map([glassMesh, carbonMesh, grilleMesh, metalMesh, blackMesh, ...of(accentM)].map((q) => [q, q === glassMesh ? 2 : q === metalMesh ? 3 : -1])));
      this.leanParts = [trim, lamps].filter((m): m is THREE.Mesh => !!m);
    }
    if (!lean) {
      const d = new THREE.Vector3(-Math.sin(0.3), 0, Math.cos(0.3));
      const base = new THREE.Vector3(...R.antenna);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 30, 6), dark);
      rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      rod.position.copy(d).multiplyScalar(15);
      const whip = (this.whip = new THREE.Group());
      whip.position.copy(base);
      whip.add(rod);
      this.group.add(whip);
      // the topper on the antenna: a ball, a cone, a cube, a ring, a star or a little flag
      const tg = [
        new THREE.SphereGeometry(1.7, 18, 12),
        null,
        new THREE.ConeGeometry(2.6, 6, 12).rotateX(0),
        new THREE.BoxGeometry(4, 4, 4),
        new THREE.TorusGeometry(2.8, 0.8, 8, 20),
        new THREE.OctahedronGeometry(3.4, 0),
        new THREE.PlaneGeometry(11, 7).translate(-5.5, 0, 0).rotateX(Math.PI / 2),
      ][pt.topper];
      if (tg) {
        const top = new THREE.Mesh(tg, pt.topper === 6 ? new THREE.MeshStandardMaterial({ color: accC, side: THREE.DoubleSide, roughness: 0.6 }) : accentM);
        top.position.copy(d).multiplyScalar(pt.topper === 6 ? 27 : 30);
        if (pt.topper !== 6) top.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        top.castShadow = true;
        whip.add(top);
      }
    }
    // wheels: the right-hand ones mirrored so every rim's face looks out
    const caliperM = new THREE.MeshPhysicalMaterial({ color: accC.clone().lerp(new THREE.Color(0xff2a1a), look.accent === 0xffffff ? 0.8 : 0), roughness: 0.35, metalness: 0.3, clearcoat: 1 });
    const leanWheelGeos: THREE.BufferGeometry[] = [];
    const leanWheelSizes = Array.from({ length: 5 }, () => new THREE.Vector2(1, 1));
    for (const [wx, wy, wr, z0, w] of R.wheels) {
      const pivot = new THREE.Group();
      const spin = new THREE.Group();
      pivot.position.set(wx, wy, z0);
      const side = Math.sign(wy);
      if (lean) {
        // Chromebook mode: tyre and rim baked together and all four wheels in one mesh, each vertex
        // moved by its wheel's matrix in the vertex shader: one draw for the four
        leanWheelSizes[this.wheels.length]?.set(wr, w);
        const wg = leanWheel(g.tyre, g.rim, g.rimBack, wr, w, side, rimM.color);
        wg.setAttribute('wIdx', new THREE.BufferAttribute(new Float32Array(wg.attributes.position.count).fill(this.wheels.length), 1));
        leanWheelGeos.push(wg);
        pivot.add(spin);
        this.group.add(pivot);
        this.wheels.push({ pivot, spin, r: wr, front: wx > 0, z0, z: z0, v: 0 });
        continue;
      }
      const t = new THREE.Mesh(g.tyre, rubber);
      t.scale.set(wr, w, wr);
      t.castShadow = true;
      const rm = new THREE.Mesh(g.rim, rimM);
      rm.scale.set(wr, w * side, wr);
      const back = new THREE.Mesh(g.rimBack, discM);
      back.scale.set(wr, w * side, wr);
      spin.add(t, rm, back);
      const cp = new THREE.Mesh(g.caliper, caliperM);
      cp.scale.set(wr, w * side, wr);
      pivot.add(spin, cp);
      this.group.add(pivot);
      this.wheels.push({ pivot, spin, r: wr, front: wx > 0, z0, z: z0, v: 0 });
    }
    if (leanWheelGeos.length) {
      const wheels = weld(mergeGeometries(leanWheelGeos)!);
      // and the trim and the lamps with them: a car is its paint and this
      const fill = (g: THREE.BufferGeometry, k: string, v: number) => g.attributes[k] ?? g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
      const parts = [wheels, ...this.leanParts.map((q) => weld(q.geometry))].map((q, i) => {
        const o = q.clone();
        if (i) fill(o, 'wIdx', 4);
        // (0 lit, 1 its own light, 2 a nozzle, lit by the boost, 3 glass, 4 bright metal, 5 rubber)
        const glw = o.attributes.glw as THREE.BufferAttribute | undefined;
        if (glw && i) for (let k = 0; k < glw.count; k++) glw.setX(k, glw.getX(k) + 1);
        fill(o, 'glw', 0);
        for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color', 'wIdx', 'glw'].includes(k)) o.deleteAttribute(k);
        return o;
      });
      for (const q of this.leanParts) q.removeFromParent();
      const all = mergeGeometries(parts)!;
      const m = new THREE.Mesh(all, leanWheelsM(this.wheelMats, { value: this.nozzleGlow.color }, leanWheelSizes));
      // (its corners are placed by the wheels' matrices: a sphere round the whole car to be culled by)
      m.renderOrder = -3;
      all.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 130);
      this.group.add(m);
      this.syncWheels();
      // (what's left of the wheels is only their pose, worked out by syncWheels: nothing to place in the world)
      for (const w of this.wheels) w.pivot.updateMatrixWorld = () => {};
    }
    // Chromebook mode: every mesh's corners shared (the models are triangle soups: a corner that
    // several triangles meet at with the same normal was drawn once per triangle), so the GPU
    // transforms a fraction of the vertices for the same picture
    if (lean) {
      this.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry && !m.geometry.index) m.geometry = weld(m.geometry);
      });
      // and a far version of every big mesh, swapped in when the car is a few dozen pixels tall
      this.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry.index || m.geometry.index.count < 1800 || (m.material as THREE.ShaderMaterial).isShaderMaterial) return;
        const lo = farOf(m.geometry);
        if (m.geometry.boundingSphere) lo.boundingSphere = m.geometry.boundingSphere.clone();
        this.lods.push({ mesh: m, hi: m.geometry, lo });
      });
      // (far off the paint goes in with the rest of the car: one draw, in its own colour, where the shine and
      // the decals would be a pixel or two)
      const rest = this.lods.find((l) => l.hi.attributes.wIdx);
      if (rest) {
        const pg = (this.lods.find((l) => l.mesh === paintMesh)?.lo ?? paintMesh.geometry).clone();
        const n = pg.attributes.position.count, ao = pg.attributes.ao, c = this.paint.color;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b].map((v) => v * (ao ? ao.getX(i) : 1)), i * 3);
        for (const k of Object.keys(pg.attributes)) if (k !== 'position' && k !== 'normal') pg.deleteAttribute(k);
        pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
        pg.setAttribute('wIdx', new THREE.BufferAttribute(new Float32Array(n).fill(4), 1));
        pg.setAttribute('glw', new THREE.BufferAttribute(new Float32Array(n), 1));
        const one = mergeGeometries([rest.lo, pg]);
        if (one) {
          one.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 130);
          rest.lo = one;
          this.farHides = paintMesh;
        }
      }
    }
    if (name) this.setName(name);
  }

  /** Chromebook mode: the small parts on their way into one mesh */
  private leanParts: THREE.Mesh[] = [];
  /** Chromebook mode: the big meshes' near and far geometry, and which is on */
  private lods: { mesh: THREE.Mesh; hi: THREE.BufferGeometry; lo: THREE.BufferGeometry }[] = [];
  private far = false;
  private farHides: THREE.Mesh | null = null;
  /** Chromebook mode: the camera's distance (cm) picks the near or the far car (with some slack, so
   * it doesn't flicker between them at the line) */
  lod(dist: number): void {
    if (!this.lods.length) return;
    const far = this.far ? dist > 1900 : dist > 2300;
    if (far === this.far) return;
    this.far = far;
    for (const l of this.lods) l.mesh.geometry = far ? l.lo : l.hi;
    if (this.farHides) this.farHides.visible = !far;
  }

  /** Chromebook mode: each wheel's pose (in the car) for the one-mesh wheels' shader */
  private readonly wheelMats = Array.from({ length: 5 }, () => new THREE.Matrix4());
  /** how the boost pad under it has the car raised: the body's lift, its slope along and across, each wheel's own */
  private rode = { up: 0, along: 0, across: 0, wheel: [0, 0, 0, 0], on: false };
  /** the points of this car's body that reach a pad first, whichever way up it is: the furthest out every way,
   * and the lowest of its underside (found the first time it's near a pad) */
  private skin: [number, number, number][] | null = null;
  private outermost(): [number, number, number][] {
    const out = [...RIDE_PTS], wheels = new Set<THREE.Object3D>(), all: THREE.Vector3[] = [];
    for (const w of this.wheels) w.pivot.traverse((o) => wheels.add(o));
    this.group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert(), m4 = new THREE.Matrix4();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh, mat = m.material as THREE.ShaderMaterial | undefined;
      if (!m.isMesh || wheels.has(o) || !mat || Array.isArray(mat) || mat.isShaderMaterial || mat.transparent || /wheels/.test(mat.customProgramCacheKey())) return;
      m4.multiplyMatrices(inv, m.matrixWorld);
      const a = m.geometry.attributes.position, step = Math.max(1, Math.floor(a.count / 4000));
      for (let i = 0; i < a.count; i += step) all.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m4));
    });
    const best = (score: (v: THREE.Vector3) => number) => {
      let b: THREE.Vector3 | null = null, k = -Infinity;
      for (const v of all) {
        const q = score(v);
        if (q > k) [b, k] = [v, q];
      }
      if (b && k > -1e6) out.push([b.x, b.y, b.z]);
    };
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) {
      best((v) => v.x * x * 0.6 + v.y * y + v.z * z);
      best((v) => v.x * x * 0.25 + v.y * y * 0.4 + v.z * z * 1.6);
    }
    for (let x = -70; x < 90; x += 20) for (const y of [-26, 0, 26]) for (const up of [-1, 1]) best((v) => (Math.abs(v.x - x) < 10 && Math.abs(v.y - y) < 13 ? v.z * up : -1e7));
    return out.filter((q, i) => out.findIndex((o) => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 1.5) === i);
  }
  /** ride over whatever boost pad is under it (padshape.ts): the wheels climb the ramp and roll across the top,
   * the body lifts and tips with them, and nothing of it is ever in the pad. Call once the car's been placed,
   * its wheels where the suspension has them */
  overPads(dt: number): void {
    const g = this.group, R = this.rode, p = g.position;
    const near = p.z < 130 ? nearPad(p.x, p.y, 90) : null;
    if (!near && !R.on) return;
    const n = Math.min(4, this.wheels.length);
    let up = 0, along = 0, across = 0, sx = 0, sy = 0;
    const need = RIDE_N, level = RIDE_V.set(0, 0, 1).applyQuaternion(g.quaternion).z, upright = level > 0.5;
    /** how deep in the pad a point of the car would be */
    const deep = (x: number, y: number, z: number): number => {
      RIDE_V.set(x, y, z).applyQuaternion(g.quaternion).add(p);
      return Math.max(0, padHeight(RIDE_V.x, RIDE_V.y, near) - Math.max(RIDE_V.z, 0));
    };
    for (let i = 0; i < n; i++) {
      const w = this.wheels[i], q = w.pivot.position;
      need[i] = near && upright ? Math.max(deep(q.x, q.y, q.z - w.r), deep(q.x + w.r * 0.35, q.y, q.z - w.r * 0.937), deep(q.x - w.r * 0.35, q.y, q.z - w.r * 0.937), deep(q.x + w.r * 0.7, q.y, q.z - w.r * 0.714), deep(q.x - w.r * 0.7, q.y, q.z - w.r * 0.714)) : 0;
      up += need[i] / n;
      along += need[i] * q.x;
      across += need[i] * q.y;
      sx += q.x * q.x;
      sy += q.y * q.y;
    }
    along /= sx || 1;
    across /= sy || 1;
    // (the springs take up the quick of it: the body follows a few hundredths of a second behind)
    const k = (to: number, at: number) => at + (to - at) * (1 - Math.exp(-dt * (to > at ? 42 : 22)));
    R.up = k(up, R.up);
    R.along += (along - R.along) * (1 - Math.exp(-dt * 30));
    R.across += (across - R.across) * (1 - Math.exp(-dt * 30));
    // (but a wheel only goes so far up its arch, and the floor, the nose, the tail and the roof stay out of it too)
    let more = 0;
    const plane = (x: number, y: number) => R.up + R.along * x + R.across * y;
    for (let i = 0; i < n; i++) more = Math.max(more, need[i] - 6 - plane(this.wheels[i].pivot.position.x, this.wheels[i].pivot.position.y));
    if (near) {
      // (tipped over, it's a corner that touches: a little to spare for what's between the points looked at)
      const spare = 4.6 * Math.min(1, Math.max(0, (0.97 - level) * 12));
      for (const [x, y, z] of (this.skin ??= this.outermost())) {
        const d = deep(x, y, z);
        if (d > 0) more = Math.max(more, d + spare - plane(x, y));
      }
    }
    if (near && !upright) {
      // (on its roof or its side: it lies on the highest of the pad anywhere under it)
      let low = 1e3, h = 0;
      for (const [x, y, z] of this.skin!) {
        RIDE_V.set(x, y, z).applyQuaternion(g.quaternion).add(p);
        low = Math.min(low, RIDE_V.z);
        h = Math.max(h, padHeight(RIDE_V.x, RIDE_V.y, near), padHeight((RIDE_V.x + p.x) / 2, (RIDE_V.y + p.y) / 2, near));
      }
      more = Math.max(more, h > 0 ? h + 4.2 - Math.max(0, low) - R.up : 0);
    }
    R.up += Math.max(0, more);
    for (let i = 0; i < n; i++) {
      const q = this.wheels[i].pivot.position, d = THREE.MathUtils.clamp(need[i] - plane(q.x, q.y), -7, 7);
      R.wheel[i] = d;
      q.z += d;
    }
    R.on = !!near || R.up > 0.02 || Math.abs(R.along) + Math.abs(R.across) > 1e-4;
    p.z += R.up;
    g.quaternion.multiply(RIDE_Q.setFromEuler(RIDE_E.set(Math.atan(R.across), -Math.atan(R.along), 0)));
  }

  private syncWheels(): void {
    if (!this.wheelMats.length || !chromebook()) return;
    for (let i = 0; i < this.wheels.length && i < 4; i++) {
      const w = this.wheels[i];
      w.pivot.updateMatrix();
      w.spin.updateMatrix();
      this.wheelMats[i].multiplyMatrices(w.pivot.matrix, w.spin.matrix);
    }
  }

  /** reflect this environment (the arena's capture) in the paint, glass and metal */
  setEnv(tex: THREE.Texture | null): void {
    if (LEAN_CAR) return;
    this.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && 'envMap' in m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        m.envMap = tex;
        m.needsUpdate = true;
      }
    });
  }

  /** the name over the car: white on a plate in the team's colour, blue's with round ends, orange's with points */
  setName(name: string): void {
    const c = document.createElement('canvas'), x = c.getContext('2d')!;
    const font = '700 42px "Archivo Narrow", "Arial Narrow", Arial, sans-serif', text = name.toUpperCase();
    x.font = font;
    const H = 64, W = Math.ceil(x.measureText(text).width) + 72, m = 5, e = 24;
    c.width = W;
    c.height = H;
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.beginPath();
    if (this.team === 0) x.roundRect(m, m, W - 2 * m, H - 2 * m, (H - 2 * m) / 2);
    else {
      for (const [px, py] of [[m, H / 2], [m + e, m], [W - m - e, m], [W - m, H / 2], [W - m - e, H - m], [m + e, H - m]]) x.lineTo(px, py);
      x.closePath();
    }
    x.fillStyle = this.team === 0 ? '#1450e6' : '#f2661a';
    x.fill();
    x.lineWidth = 3;
    x.strokeStyle = this.team === 0 ? 'rgba(150,190,255,0.55)' : 'rgba(255,214,180,0.9)';
    x.stroke();
    x.fillStyle = '#fff';
    x.fillText(text, W / 2, H / 2 + 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false }));
    sp.renderOrder = 20;
    // (it shrinks with distance less than the car does, so it can be read from the other goal)
    const at = new THREE.Vector3(), eye = new THREE.Vector3();
    sp.onBeforeRender = (_r, _s, cam) => {
      const d = at.setFromMatrixPosition(sp.matrixWorld).distanceTo(eye.setFromMatrixPosition(cam.matrixWorld));
      const k = (TAG_H * Math.max(1, (d * 100) / 1500) ** 0.8) / 100, m = sp.matrixWorld.elements;
      m[0] = (k * W) / H;
      m[5] = m[10] = k;
      m[1] = m[2] = m[4] = m[6] = m[8] = m[9] = 0;
    };
    sp.position.set(0, 0, 118);
    this.tag = sp;
    this.group.add(sp);
  }

  /** where wheel i meets the ground, in sim cm (the drawn wheel, suspension and all) */
  wheelGround(i: number, out: THREE.Vector3): THREE.Vector3 {
    const w = this.wheels[i];
    out.copy(w.pivot.position);
    out.z -= w.r;
    return out.applyQuaternion(this.group.quaternion).add(this.group.position);
  }

  frontWheel(i: number): boolean {
    return this.wheels[i].front;
  }

  showTag(v: boolean): void {
    if (this.tag) this.tag.visible = v;
  }

  setAccent(c: number): void {
    void c;
  }

  /** pose from the simulated car (positions already smoothed by the caller) */
  update(car: Car, pos: THREE.Vector3, quat: THREE.Quaternion, dt: number, t: number): void {
    this.group.visible = car.alive;
    if (!car.alive) return;
    this.group.position.copy(pos);
    this.group.quaternion.copy(quat);
    const vf = car.vel.dot(car.rot.f);
    this.spin += (vf / 14) * dt;
    this.steerV += (car.input.steer - this.steerV) * (1 - Math.exp(-dt * 16));
    const steer = this.steerV * (0.42 - Math.min(0.3, Math.abs(vf) / 6000));
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      w.spin.rotation.y = this.spin * (14 / w.r);
      if (w.front) w.pivot.rotation.z = -steer * (car.onGround ? 1 : 0.6);
      const comp = car.wheelComp[i];
      if (car.wheelContact[i]) {
        w.z += (w.z0 + Math.min(6, comp) - 1.5 - w.z) * Math.min(1, dt * 25);
        w.v = 0;
      } else this.droop(w, dt);
      w.pivot.position.z = w.z;
    }
    // off the ground and back on it
    const on = car.wheelContact.filter(Boolean).length;
    if (on === 0) {
      this.airT += dt;
      this.down = -car.vel.dot(car.rot.u);
    } else {
      if (on >= 3 && this.airT > 0.22) this.landed = Math.max(0, this.down);
      if (on >= 3) this.airT = 0;
    }
    this.whipStep(car.vel, car.rot.f, car.rot.l, dt);
    this.overPads(dt);
    if (!LEAN_CAR) {
      const on = car.input.throttle < -0.1 && vf > 80 ? 1 : car.input.handbrake && Math.abs(vf) > 80 ? 1 : 0;
      this.brake += (on - this.brake) * Math.min(1, dt * 22);
      this.tailC.copy(TAIL_ON).multiplyScalar(1 + this.brake * 1.9);
    }
    this.syncWheels();
    // the contact shadow fades as the wheels leave the surface
    const down = car.wheelContact.filter(Boolean).length;
    const sm = this.contact.material as THREE.ShaderMaterial;
    // (gone at once when the wheels lift, or it rides up with the car as a grey smear)
    sm.uniforms.uA.value += ((down >= 2 ? 0.72 : 0) - sm.uniforms.uA.value) * Math.min(1, dt * (down >= 2 ? 14 : 60));
    this.contact.visible = sm.uniforms.uA.value > 0.01;
    if (LEAN_CAR) this.group.updateMatrix();
    if (LEAN_CAR && this.contact.visible) shadowPush(tmpM.multiplyMatrices(this.group.matrix, this.contact.matrix), sm.uniforms.uA.value);
    const um = this.under.material as THREE.ShaderMaterial;
    // (at night always; by day too when an underglow is picked, or the body wears a paint of its own:
    // then the team's light under it says whose car it is)
    const glowOn = this.paintLook.glow > 0 || this.paintLook.main >= 0;
    um.uniforms.uA.value += ((down >= 2 ? 0.85 * Math.max(carNight.value, glowOn ? 0.55 : 0) : 0) - um.uniforms.uA.value) * Math.min(1, dt * (down >= 2 ? 8 : 40));
    um.uniforms.uT.value = t;
    this.under.visible = um.uniforms.uA.value > 0.01;
    if (LEAN_CAR && this.under.visible) shadowPush(tmpM.multiplyMatrices(this.group.matrix, this.under.matrix), um.uniforms.uA.value * (0.85 + 0.15 * Math.sin(t * 3)), um.uniforms.uC.value);
    // the jets light up the ground behind the car while it's down on it
    const pm = this.boostPool.material as THREE.ShaderMaterial;
    pm.uniforms.uA.value = this.boostVis * (down >= 2 ? 1 : 0) * (0.5 + 0.6 * carNight.value);
    pm.uniforms.uT.value = t * 6;
    // (Chromebook mode: no pool of jet light on the ground, no shock cone: the streaks show supersonic)
    this.boostPool.visible = pm.uniforms.uA.value > 0.01 && !LEAN_CAR;
    this.lamps();
    // the shock cone grows in as the car goes supersonic
    this.machK += ((car.supersonic ? 1 : 0) - this.machK) * Math.min(1, dt * (car.supersonic ? 6 : 10));
    const mm = this.mach.material as THREE.ShaderMaterial;
    mm.uniforms.uK.value = this.machK * 0.55;
    mm.uniforms.uT.value = t;
    this.mach.visible = this.machK > 0.02 && !LEAN_CAR;
    this.jet(car.boosting, t, dt);
  }

  /** a wheel hanging in the air: dropped on its spring, with a bounce or two in it */
  private droop(w: { z: number; z0: number; v: number }, dt: number): void {
    const h = Math.min(dt, 1 / 30);
    w.v += ((w.z0 - 4.2 - w.z) * 620 - w.v * 17) * h;
    w.z = THREE.MathUtils.clamp(w.z + w.v * h, w.z0 - 7, w.z0 + 5);
  }
  private whipStep(vel: { x: number; y: number; z: number }, f: { x: number; y: number; z: number }, l: { x: number; y: number; z: number }, dt: number): void {
    const g = this.whip;
    if (!g || dt <= 0) return;
    const q = this.whipA, W = this.velWas;
    const ax = (vel.x - W.x) / dt, ay = (vel.y - W.y) / dt, az = (vel.z - W.z) / dt;
    W.set(vel.x, vel.y, vel.z);
    const cap = (v: number) => THREE.MathUtils.clamp(v, -9000, 9000);
    // (and the wind: leant back further the faster it goes)
    const wind = (vel.x * f.x + vel.y * f.y + vel.z * f.z) * 0.00011;
    const fx = -cap(ax * f.x + ay * f.y + az * f.z) * 0.00013 - wind, fy = -cap(ax * l.x + ay * l.y + az * l.z) * 0.00013;
    for (let n = Math.ceil(dt / 0.012), h = Math.min(dt, 0.1) / n; n > 0; n--) {
      q.vx += ((fx - q.x) * 900 - q.vx * 7) * h;
      q.vy += ((fy - q.y) * 900 - q.vy * 7) * h;
      q.x = THREE.MathUtils.clamp(q.x + q.vx * h, -0.9, 0.9);
      q.y = THREE.MathUtils.clamp(q.y + q.vy * h, -0.9, 0.9);
    }
    const a = Math.hypot(q.x, q.y);
    if (a > 1e-4) g.quaternion.setFromAxisAngle(RIDE_V.set(-q.y / a, q.x / a, 0), a);
    else g.quaternion.identity();
  }

  /** on show (the winners' stand): where the caller has put it, off the ground or on it, its jets lit or not */
  show(t: number, dt: number, air: boolean, boost: boolean, vel: { x: number; y: number; z: number }): void {
    for (const w of this.wheels) {
      if (air) this.droop(w, dt);
      else {
        w.z += (w.z0 - w.z) * Math.min(1, dt * 18);
        w.v = 0;
      }
      w.pivot.position.z = w.z;
      if (w.front) w.pivot.rotation.z = 0;
    }
    this.syncWheels();
    const m = this.group.matrixWorld.elements, l = 0.01;
    // (the group's own axes, in the sim's frame: undo the root's turn)
    this.whipStep(vel, { x: m[0] / l, y: -m[2] / l, z: m[1] / l }, { x: m[4] / l, y: -m[6] / l, z: m[5] / l }, dt);
    const sm = this.contact.material as THREE.ShaderMaterial;
    sm.uniforms.uA.value += ((air ? 0 : 0.72) - sm.uniforms.uA.value) * Math.min(1, dt * (air ? 60 : 14));
    this.contact.visible = sm.uniforms.uA.value > 0.01;
    this.lamps();
    if (LEAN_CAR) {
      this.group.updateMatrix();
      if (this.contact.visible) shadowPush(tmpM.multiplyMatrices(this.group.matrix, this.contact.matrix), sm.uniforms.uA.value);
    }
    this.mach.visible = this.under.visible = this.boostPool.visible = false;
    this.jet(boost, t, dt);
  }

  /** a replay's car, placed by the caller: its wheels put back where they were, then over any boost pad */
  replayed(dt: number): void {
    for (const w of this.wheels) w.pivot.position.z = w.z;
    // (the whip off how it's moving on screen: a cut or a jump back in the clip isn't a knock)
    this.airT = 0;
    this.overPads(dt);
    this.syncWheels();
    if (LEAN_CAR) this.group.updateMatrix();
  }

  /** parked (the garage): wheels at rest, the jets lit or not */
  idle(t: number, dt: number, boost: boolean): void {
    const um = this.under.material as THREE.ShaderMaterial;
    // (a glow you only see in the dark: by day it just bleached the grass)
    um.uniforms.uA.value = 0.85 * carNight.value;
    um.uniforms.uT.value = t;
    this.lamps();
    if (LEAN_CAR) {
      this.group.updateMatrix();
      shadowPush(tmpM.multiplyMatrices(this.group.matrix, this.contact.matrix), 0.72);
      if (um.uniforms.uA.value > 0.01) shadowPush(tmpM.multiplyMatrices(this.group.matrix, this.under.matrix), um.uniforms.uA.value, um.uniforms.uC.value);
    }
    this.jet(boost, t, dt);
  }

  /** headlight beams and glare: faint by day, bright at night */
  private lamps(): void {
    const n = carNight.value;
    this.beams.uniforms.uK.value = 0.012 + 0.11 * n;
    for (const g of this.glares) g.material.opacity = 0.35 + 0.65 * n;
  }

  private jet(boosting: boolean, t: number, dt: number): void {
    const k = boosting ? 1 : 0;
    this.boostVis += (k - this.boostVis) * Math.min(1, dt * (k ? 30 : 12));
    if (TRAIL_DEFS[this.loadout.trail]?.jet === 'rainbow') this.jetC.setHSL((t * 0.6) % 1, 1, 0.55);
    if (this.boostVis > 0.02) {
      this.group.updateMatrix();
      for (const f of this.flames) {
        // (a ragged flicker: two beats over each other)
        const L = 74 + 96 * this.boostVis + Math.sin(t * 70 + f.position.y) * 9 + Math.sin(t * 43 + f.position.y * 3) * 7;
        f.scale.set(L, 10.5, 10.5);
        f.updateMatrix();
        flamePush(tmpM.multiplyMatrices(this.group.matrix, f.matrix), this.jetC, this.boostVis);
      }
    }
    this.nozzleGlow.color.setRGB(0.035 + this.boostVis * 6, 0.02 + this.boostVis * 2.9, 0.015 + this.boostVis * 1.3);
  }
}

/** Chromebook mode's wheel: the tyre (dark) and rim (its colour) as one geometry */
function leanWheel(tyre: THREE.BufferGeometry, rim: THREE.BufferGeometry, back: THREE.BufferGeometry, wr: number, w: number, side: number, rimC: THREE.Color): THREE.BufferGeometry {
  const part = (src: THREE.BufferGeometry, sy: number, c: THREE.Color, kind: number) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    const ao = g.attributes.ao;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().makeScale(wr, sy, wr));
    // (mirrored: the winding flips; the material is double-sided)
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b].map((v) => v * (ao ? ao.getX(i) : 1)), i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('glw', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1));
    return g;
  };
  return mergeGeometries([part(tyre, w, new THREE.Color(0x56565e), 5), part(rim, w * side, rimC, 4), part(back, w * side, new THREE.Color(0x131417), 0)])!;
}
/** the four wheels, the trim and the lamps: each vertex placed by its wheel's matrix (uW[wIdx], the last one
 * for what doesn't turn); lamps (glw 1) shine their own colour, the nozzles (2) the boost's */
function leanWheelsM(mats: THREE.Matrix4[], uGlow: { value: THREE.Color }, sizes: THREE.Vector2[]): THREE.MeshStandardMaterial {
  // (double-sided: the mirrored rims' faces are wound the other way once baked)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.57, side: THREE.DoubleSide });
  const uW = { value: mats };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uW = uW;
    sh.uniforms.uGlow = uGlow;
    sh.uniforms.uWh = { value: sizes };
    sh.uniforms.uNight = carNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uW[5];\nattribute float wIdx;\nattribute float glw;\nvarying float vGlw;\nvarying vec3 vTy;\nuniform vec2 uWh[5];')
      .replace('#include <beginnormal_vertex>', 'mat4 bbW = uW[int(wIdx + 0.5)];\nvec3 objectNormal = mat3(bbW) * normal;')
      .replace('#include <begin_vertex>', 'vGlw = glw;\nvec2 bbS = uWh[int(wIdx + 0.5)];\nvTy = position / vec3(bbS.x, bbS.y, bbS.x);\nvec3 transformed = (bbW * vec4(position, 1.0)).xyz;');
    skied(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uGlow;\nuniform float uNight;\nvarying float vGlw;\nvarying vec3 vTy;\n${TYRE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vGlw > 4.5) diffuseColor.rgb *= tyre(vTy);')
      .replace(
        '#include <opaque_fragment>',
        `if (vGlw < 0.5 || vGlw > 4.5) {
          // (trim and tyres: the sky and the turf as a soft light on them)
          vec3 wn = inverseTransformDirection(normal, viewMatrix);
          outgoingLight += vColor.rgb * mix(uTurf, uSkyLow * 0.5, 0.5 + 0.5 * wn.y) * 0.55;
        }
        if (vGlw > 0.5 && vGlw < 2.5) outgoingLight = vGlw > 1.5 ? uGlow : vColor.rgb;
        else if (vGlw > 2.5 && vGlw < 4.5) {
          // the windows and the bright metal: the sky in them
          vec3 sv = normalize(vViewPosition);
          vec3 sr = inverseTransformDirection(reflect(-sv, normal), viewMatrix);
          float f = pow(1.0 - clamp(dot(normal, sv), 0.0, 1.0), 4.2);
          vec3 sk = carSky(vWp, sr, 0.0);
          if (vGlw < 3.5) outgoingLight = vColor.rgb * 0.35 + sk * (0.07 + 0.93 * f);
          else outgoingLight = outgoingLight * 0.45 + vColor.rgb * sk * (0.8 + f);
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'bbwheels10';
  return m;
}

/** bake meshes (their transforms, and their materials' colours per vertex if asked) into one */
function bake(group: THREE.Group, meshes: THREE.Mesh[], mat: THREE.Material, colours: boolean, flat?: Map<THREE.Mesh, THREE.Color>, glow?: Map<THREE.Mesh, number>): THREE.Mesh | null {
  if (meshes.length < 2) return null;
  const geos = meshes.map((m) => {
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const ao = (m.material as THREE.MeshBasicMaterial).isMeshBasicMaterial ? undefined : g.attributes.ao;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(m.matrix);
    if (colours) {
      const c = flat?.get(m) ?? (m.material as THREE.MeshBasicMaterial).color;
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b].map((v) => v * (ao ? ao.getX(i) : 1)), i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    if (glow) g.setAttribute('glw', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(glow.get(m) ?? 0), 1));
    return g;
  });
  const merged = mergeGeometries(geos);
  if (!merged) return null;
  for (const m of meshes) m.removeFromParent();
  const mesh = new THREE.Mesh(merged, mat);
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** a triangle soup with its matching corners merged (cached per geometry: the bodies share theirs) */
const welded = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let w = welded.get(g);
  if (!w) {
    w = shareCorners(g);
    welded.set(g, w);
  }
  return w;
}

// ------------------------------------------------------------------ Chromebook mode's car shadows
const SH_N = 32;
const tmpM = new THREE.Matrix4();
let shBatch: THREE.InstancedMesh | null = null;
let shAlpha: THREE.InstancedBufferAttribute | null = null;
let flBatch: THREE.InstancedMesh | null = null;
let flCol: THREE.InstancedBufferAttribute | null = null;
let flCount = 0;
let shCount = 0;
/** every car's soft contact shadow as one instanced draw (Chromebook mode); add it to the cars' parent */
export function carShadows(): THREE.InstancedMesh {
  if (shBatch) return shBatch;
  const g = new THREE.PlaneGeometry(1, 1);
  shAlpha = new THREE.InstancedBufferAttribute(new Float32Array(SH_N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('ia', shAlpha);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // (shadows darken, the glows under the cars add their light: both at once, premultiplied)
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 ia; varying vec2 vU; varying vec4 vA; void main(){ vU = uv * 2.0 - 1.0; vA = ia; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vU; varying vec4 vA; void main(){
      if (vA.r + vA.g + vA.b > 0.0) { float k = max(1.0 - length(vU * vec2(1.0, 1.25)), 0.0); k *= k * vA.a; gl_FragColor = vec4(vA.rgb * k * k * 2.2, 0.0); }
      else gl_FragColor = vec4(0.0, 0.0, 0.0, pow(1.0 - smoothstep(0.25, 1.0, length(vU)), 1.6) * vA.a); }`,
  });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -3;
  shBatch = new THREE.InstancedMesh(g, m, SH_N);
  shBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shBatch.frustumCulled = false;
  shBatch.renderOrder = 2;
  shBatch.count = 0;
  return shBatch;
}
function shadowPush(m: THREE.Matrix4, a: number, c?: THREE.Color): void {
  if (!shBatch || !shAlpha || shCount >= SH_N) return;
  shBatch.setMatrixAt(shCount, m);
  shAlpha.setXYZW(shCount, c?.r ?? 0, c?.g ?? 0, c?.b ?? 0, a);
  shCount++;
}
/** every car's jets in one instanced draw: a rocket's flame, a hard white core with shock diamonds
 * standing in it, a sheath in the boost's colour tearing off to nothing */
export function carFlames(): THREE.InstancedMesh {
  if (flBatch) return flBatch;
  // (a body turned round the x axis, back from the bell: it swells, then draws out to a point)
  const prof = [[0, 0.5], [-0.05, 0.74], [-0.14, 0.95], [-0.28, 1], [-0.48, 0.82], [-0.7, 0.52], [-0.88, 0.24], [-1, 0.03]];
  const g = new THREE.LatheGeometry(prof.map(([x, r]) => new THREE.Vector2(r, x)), LEAN_CAR ? 12 : 20).rotateZ(-Math.PI / 2);
  flCol = new THREE.InstancedBufferAttribute(new Float32Array(SH_N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('ic', flCol);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uNoise: WORLD_U.uNoise },
    vertexShader: `attribute vec4 ic; varying vec3 vP; varying vec2 vU; varying float vF; varying vec4 vC;
      void main(){ vP = position; vU = uv; vC = ic; mat3 q = mat3(instanceMatrix);
        vec3 n = normalize(normalMatrix * (q * (normal / vec3(dot(q[0], q[0]), dot(q[1], q[1]), dot(q[2], q[2])))));
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vF = abs(dot(n, normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform sampler2D uNoise; varying vec3 vP; varying vec2 vU; varying float vF; varying vec4 vC;
      void main(){ float t = clamp(abs(vP.x), 0.0, 1.0);
        float n = texture2D(uNoise, vec2(vU.x * 8.0, t * 5.0 - uT * 22.0) / 32.0).r * 0.6 + texture2D(uNoise, vec2(vU.x * 16.0, t * 13.0 - uT * 41.0) / 32.0).g * 0.4;
        float d = 0.5 + 0.5 * cos(t * 34.0 - 0.6); d *= d; d *= d;
        float core = smoothstep(0.62, 0.98, vF) * (1.0 - smoothstep(0.1, 0.62, t));
        float sheath = vF * vF * smoothstep(0.0, 0.35, (1.0 - t) - n * 0.55) * (0.35 + 0.8 * n);
        float hot = core * (0.55 + 0.9 * d * (1.0 - t));
        vec3 c = vC.rgb * 2.3 * sheath * (1.0 - t * 0.5) + mix(vC.rgb * 1.6, vec3(2.7, 2.55, 2.4), 0.75) * hot;
        gl_FragColor = vec4(c * vC.a, 1.0); }`,
  });
  flBatch = new THREE.InstancedMesh(g, m, SH_N);
  flBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flBatch.frustumCulled = false;
  flBatch.renderOrder = 9;
  flBatch.count = 0;
  return flBatch;
}
function flamePush(m: THREE.Matrix4, c: THREE.Color, k: number): void {
  if (!flBatch || !flCol || flCount >= SH_N) return;
  flBatch.setMatrixAt(flCount, m);
  flCol.setXYZW(flCount++, c.r, c.g, c.b, k);
}
/** call once a frame before the cars update, and once after */
export function shadowsBegin(): void {
  shCount = flCount = 0;
}
export function shadowsEnd(time = 0): void {
  if (!shBatch || !shAlpha) return;
  // (only what's in use is sent, and nothing drawn when there's nothing)
  const send = (b: THREE.InstancedMesh, a: THREE.InstancedBufferAttribute, n: number) => {
    b.count = n;
    b.visible = n > 0;
    if (!n) return;
    for (const [at, k] of [[b.instanceMatrix, 16], [a, 4]] as const) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, n * k);
      at.needsUpdate = true;
    }
  };
  send(shBatch, shAlpha, shCount);
  if (flBatch && flCol) {
    (flBatch.material as THREE.ShaderMaterial).uniforms.uT.value = time % 100;
    send(flBatch, flCol, flCount);
  }
}

/** a mesh's far version: about a sixth of its triangles (cached per geometry) */
const fars = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function farOf(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let f = fars.get(g);
  if (!f) {
    f = simplified(g.clone(), 0.16, 0.06);
    fars.set(g, f);
  }
  return f;
}
