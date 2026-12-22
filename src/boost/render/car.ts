import { WORLD_U } from './world.ts';
import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import type { Car } from '../sim/car.ts';
import { GLOWS, type Paint, RIMS, TINTS, TRAIL_DEFS, unpackLoadout, unpackPaint } from '../loadout.ts';
import { carModel, simplified } from './carmodel.ts';
const LEAN_CAR = chromebook();
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A battle car built from code, in the simulation's car frame (cm; x forward, y left, z up, the
 * ground at z = −17). An original body in the arena game's proportions: a compact tub filling the
 * hitbox, fenders swelling over chunky wheels with slim arch lips and dark wells, a tall cabin with a
 * steep screen and big glass, a short nose, a ducktail spoiler and twin boost nozzles. Every panel is
 * a lofted superellipse so the paint carries smooth reflections; team paint under a clear coat with
 * the player's accent in the stripes, swoosh, spoiler and rims.
 */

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

/** a slick's tread for the bump map: three circumferential grooves and fine sipes, a raised
 * lettering band on the sidewall (the lathe's v runs across the tyre) */
let treadTex: THREE.CanvasTexture | null = null;
function tread(): THREE.CanvasTexture {
  if (treadTex) return treadTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#000';
  for (const v of [0.4, 0.5, 0.6]) x.fillRect(0, v * 256 - 2, 512, 4);
  x.fillStyle = '#777';
  for (let i = 0; i < 64; i++) {
    const u = (i / 64) * 512;
    x.fillRect(u, 0.33 * 256, 2, 0.06 * 256);
    x.fillRect(u + 4, 0.61 * 256, 2, 0.06 * 256);
  }
  // sidewall rings
  x.fillStyle = '#bbb';
  for (const v of [0.12, 0.88]) x.fillRect(0, v * 256 - 3, 512, 6);
  treadTex = new THREE.CanvasTexture(c);
  treadTex.wrapS = THREE.RepeatWrapping;
  treadTex.anisotropy = 4;
  return treadTex;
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
const OWN = [0.11, 0.07];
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
    pt.main = new THREE.Color().setHSL(h, Math.max(hsl.s, 0.7), Math.min(0.58, Math.max(0.2, hsl.l))).getHex();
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

export class CarView {
  readonly group = new THREE.Group();
  private readonly paint: THREE.MeshPhysicalMaterial;
  private wheels: { pivot: THREE.Group; spin: THREE.Group; r: number; front: boolean; z0: number }[] = [];
  private flames: THREE.Mesh[] = [];
  private flameMat: THREE.ShaderMaterial;
  private coreMat: THREE.ShaderMaterial;
  private cores: THREE.Mesh[] = [];
  private haloMat: THREE.ShaderMaterial;
  private halos: THREE.Mesh[] = [];
  /** the jets' light thrown on the ground behind the car */
  private boostPool: THREE.Mesh;
  private nozzleGlow: THREE.MeshBasicMaterial;
  private spin = 0;
  private tag: THREE.Sprite | null = null;
  readonly team: number;
  boostVis = 0;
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
      { metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2 },
      { metalness: 0.05, roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.6, envMapIntensity: 0.7 },
      { metalness: 0.88, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 2.2 },
      { metalness: 0.4, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.9, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [250, 700] as [number, number] },
      // satin: a soft sheen, between gloss and matte
      { metalness: 0.3, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, envMapIntensity: 1.2 },
      // chrome: a mirror in the paint's colour
      { metalness: 1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.8 },
    ][look.finish] ?? { metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2 };
    this.paint = new THREE.MeshPhysicalMaterial({ color: teamC, ...fin });
    const uAcc = { value: accC };
    const uTeam = { value: teamC.clone() };
    const uDecal = { value: look.decal };
    const uArchF = { value: new THREE.Vector3(...R.archF) };
    const uArchR = { value: new THREE.Vector3(...R.archR) };
    const uWk = { value: R.wk };
    const uFlake = { value: look.finish === 1 ? 0 : look.finish === 2 ? 1.6 : 1 };
    this.paint.onBeforeCompile = (sh) => {
      sh.uniforms.uAcc = uAcc;
      sh.uniforms.uTeam = uTeam;
      sh.uniforms.uDecal = uDecal;
      sh.uniforms.uArchF = uArchF;
      sh.uniforms.uArchR = uArchR;
      sh.uniforms.uWk = uWk;
      sh.uniforms.uFlake = uFlake;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nuniform vec3 uAcc;\nuniform vec3 uTeam;\nuniform float uDecal;\nuniform float uFlake;\nuniform vec3 uArchF;\nuniform vec3 uArchR;\nuniform float uWk;\nfloat bbH(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }\nfloat bbN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(bbH(i), bbH(i + vec2(1.0, 0.0)), u.x), mix(bbH(i + vec2(0.0, 1.0)), bbH(i + vec2(1.0, 1.0)), u.x), u.y); }')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 o = vObj;
          float ay = abs(o.y) / uWk;
          // twin stripes over the hood, the scoop, roof and deck (not on the side bodies)
          float st = (1.0 - smoothstep(2.0, 2.5, abs(ay - 5.6))) * step(14.0, o.z) * step(ay, 20.0);
          // a blade down each flank: from behind the front arch, rising and widening to the tail
          float sw = o.z - (9.0 - o.x * 0.11);
          float swW = mix(0.9, 3.8, smoothstep(30.0, -40.0, o.x));
          float sws = (1.0 - smoothstep(swW - 0.4, swW, abs(sw))) * step(36.0, ay) * step(o.x, 33.0) * step(-52.0, o.x);
          // a thin pinstripe under it
          float pin = (1.0 - smoothstep(0.22, 0.5, abs(sw + swW + 1.5))) * step(36.0, ay) * step(o.x, 30.0) * step(-50.0, o.x);
          // an accent lip round each arch
          float hf = abs(length(o.xz - uArchF.xy) - uArchF.z);
          float hr = abs(length(o.xz - uArchR.xy) - uArchR.z);
          float lip = (1.0 - smoothstep(0.55, 0.85, min(hf, hr))) * step(38.5, ay);
          float onArch = step(min(hf, hr), 3.5);
          float blade = max(sws, pin) * (1.0 - onArch);
          float dec;
          if (uDecal < 0.5) dec = max(max(st, lip), blade);
          else if (uDecal < 1.5) dec = max(lip, blade);
          else if (uDecal < 2.5) {
            // one wide stripe nose to tail, with thin pinstripes either side
            float w = (1.0 - smoothstep(7.0, 7.5, ay)) + (1.0 - smoothstep(0.3, 0.6, abs(ay - 9.2)));
            dec = max(lip, min(1.0, w) * step(14.0, o.z) * step(ay, 20.0));
          } else if (uDecal < 3.5) {
            // two-tone: the upper body in the accent, split along a sharp waistline
            float waist = 20.0 + o.x * 0.04;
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
            dec = max(lip, ck * step(14.0, o.z) * step(ay, 16.0));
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
          // panel seams: the hood's edges, the doors
          float seam = (1.0 - smoothstep(0.12, 0.3, abs(ay - 21.5))) * step(38.0, o.x) * step(o.x, 72.0) * step(12.0, o.z);
          seam = max(seam, (1.0 - smoothstep(0.12, 0.3, abs(o.x + 12.0))) * step(33.0, ay) * step(4.0, o.z));
          seam = max(seam, (1.0 - smoothstep(0.12, 0.3, abs(o.x - 30.0))) * step(33.0, ay) * step(4.0, o.z) * step(o.z, 20.0));
          diffuseColor.rgb *= 1.0 - seam * 0.7;
          // the wheel wells: dark inside each arch
          // (out where the wheels are only: inboard of them the same circle is the tail panel, the bonnet)
          float well = max(step(length(o.xz - uArchF.xy), uArchF.z - 0.5), step(length(o.xz - uArchR.xy), uArchR.z - 0.5)) * step(22.0, ay);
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
            normal = normalize(normal + fr * 0.07 * uFlake * (1.0 - smoothstep(0.05, 0.14, length(fwidth(vObj)))));
          }
          // candy depth: the colour deepens and saturates where the panel turns away, glows where it faces you
          {
            float ndv = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
            vec3 deep = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.35));
            diffuseColor.rgb = mix(deep * 0.7, diffuseColor.rgb * 1.12, pow(ndv, 0.6));
          }`,
        );
    };
    this.paint.customProgramCacheKey = () => 'bbcarpaint' + (look.finish === 3 ? 'i' : '');
    // woven carbon under a clear coat: a twill of tows, each catching the light across its width
    const carbon = new THREE.MeshPhysicalMaterial({ color: 0x1a1c22, roughness: 0.38, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.2 });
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
    carbon.customProgramCacheKey = () => 'bbcarbon';
    // tinted glass: dark looking straight in, the stadium in it toward the edges (as glass does)
    // (one reflective layer only: a clear coat on top doubled the stands' stripes in it)
    // The arena's capture is mostly the stands' stripes, which made the windows read as blinds: the
    // glass takes a little of it, and its own sky (bright overhead, falling to dark below the horizon,
    // a soft streak across) by fresnel, the way a windscreen catches the roof lights
    const glass = new THREE.MeshPhysicalMaterial({ color: TINTS[pt.tint]?.c ?? 0x05070c, roughness: 0.06, metalness: 0.1, envMapIntensity: 0.45, specularIntensity: 1 });
    glass.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = carNight;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            vec3 vv = normalize(vViewPosition);
            vec3 rv = inverseTransformDirection(reflect(-vv, normal), viewMatrix);
            float fr = 0.06 + 0.94 * pow(1.0 - clamp(dot(normal, vv), 0.0, 1.0), 4.0);
            vec3 sky = mix(vec3(0.5, 0.62, 0.8), vec3(0.08, 0.1, 0.18), uNight);
            vec3 below = vec3(0.012, 0.014, 0.02);
            vec3 refl = mix(below, sky, smoothstep(-0.05, 0.35, rv.y));
            refl += vec3(1.0) * smoothstep(0.985, 1.0, 1.0 - abs(rv.y - 0.32)) * 0.6 * (1.0 - uNight * 0.5);
            totalEmissiveRadiance += refl * fr * 0.9;
          }`,
        );
    };
    glass.customProgramCacheKey = () => 'bbcarglass';
    const accentM = new THREE.MeshPhysicalMaterial({ color: accC, metalness: look.finish === 2 ? 0.85 : 0.5, roughness: look.finish === 1 ? 0.55 : 0.26, clearcoat: look.finish === 1 ? 0.1 : 1, clearcoatRoughness: 0.05 });
    const grilleM = new THREE.MeshStandardMaterial({ map: grilleTex(), roughness: 0.6, metalness: 0.3 });
    grilleM.map!.repeat.set(1, 1);
    const rubber = new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.8, metalness: 0, bumpMap: tread(), bumpScale: 2.2 });
    // gunmetal rims (a painted accent shows on the calipers and the centre caps)
    // machined silver rims, a touch of the accent in them: they read as wheels from the chase camera
    // (dark rims went black at any distance)
    const rimDef = RIMS[pt.rim]?.c ?? 0xb4bac4;
    const rimC = rimDef === 'accent' ? accC.clone() : pt.rim === 0 ? new THREE.Color(0xb4bac4).lerp(accC, look.accent === 0xffffff ? 0 : 0.12) : new THREE.Color(rimDef);
    const rimM = new THREE.MeshPhysicalMaterial({ color: rimC, roughness: 0.24, metalness: 0.92, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 1.7 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.12, metalness: 1, envMapIntensity: 2 });
    const discM = new THREE.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.45, metalness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5, metalness: 0.5 });
    // the exhaust pipes: brushed metal, seen inside too
    const nozzleM = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.18, metalness: 1, envMapIntensity: 1.6, side: THREE.DoubleSide });

    const add = (geo: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    // (Chromebook mode: all the cars' paint, then all the rest of them: the same shader drawn in a run)
    add(g.paint, this.paint).renderOrder = LEAN_CAR ? -4 : 0;
    const glassMesh = add(g.glass, glass);
    const carbonMesh = add(g.carbon, carbon);
    add(g.accent, accentM);
    const grilleMesh = add(g.grille, grilleM, false);
    const headM = add(g.head, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5.6) }), false);
    const tailM = add(g.tail, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.025, 0.02) }), false);
    // boost nozzles and flames
    this.nozzleGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.02, 0.015) });
    this.flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(team === 0 ? 0x4f9dff : 0xff8a2a) }, uK: { value: 0 }, uHot: { value: 0 }, uSoft: { value: 0 } },
      vertexShader: `varying vec3 vP; varying vec2 vU; varying vec3 vN; varying vec3 vV;
        void main(){ vP = position; vU = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      // a jet of flame: white-hot at the nozzle cooling into the trail's colour, a row of shock
      // diamonds, turbulence flowing back along it, a ragged flickering tail; bright through its
      // middle and soft at its edges (so the cone reads as a body of light, not a shell)
      fragmentShader: `uniform float uT; uniform vec3 uC; uniform float uK; uniform float uHot; uniform float uSoft; varying vec3 vP; varying vec2 vU; varying vec3 vN; varying vec3 vV;
        float fh(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        float fn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(fh(i), fh(i + vec2(1, 0)), u.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), u.x), u.y); }
        void main(){
          float t = clamp(-vP.x, 0.0, 1.0);
          float face = abs(dot(normalize(vN), normalize(vV)));
          float body = pow(face, mix(1.1, 3.0, uSoft));
          float n = fn(vec2(vU.x * 9.0, t * 7.0 - uT * 24.0)) * 0.6 + fn(vec2(vU.x * 19.0, t * 15.0 - uT * 43.0)) * 0.4;
          float diam = 1.0 + 0.7 * pow(0.5 + 0.5 * cos(t * 31.0), 4.0) * (1.0 - t) * (1.0 - uSoft);
          float tail = pow(1.0 - t, mix(1.25, 2.3, uHot));
          float rag = smoothstep(0.0, 0.3, (1.0 - t) - n * 0.35);
          float a = body * diam * tail * rag * (0.55 + 0.7 * n) * uK * mix(1.0, 0.32, uSoft);
          vec3 hot = vec3(2.1, 1.95, 1.7);
          vec3 c = mix(hot, uC * 1.9, smoothstep(0.0, 0.42, t + (1.0 - face) * 0.35 - uHot * 0.45));
          c = mix(c, uC * 0.85, smoothstep(0.55, 1.0, t));
          gl_FragColor = vec4(c * a * mix(2.4, 3.6, uHot), a);
        }`,
    });
    // the jet takes the trail's colour
    const jd = TRAIL_DEFS[look.trail]?.jet ?? 'team';
    const jc = jd === 'accent' ? new THREE.Color(look.accent) : typeof jd === 'number' ? new THREE.Color(jd) : null;
    if (jc) (this.flameMat.uniforms.uC.value as THREE.Color).copy(jc);
    // a short white-hot core inside each jet, and a soft wide glow round it
    this.coreMat = this.flameMat.clone();
    this.coreMat.uniforms.uHot.value = 1;
    this.haloMat = this.flameMat.clone();
    this.haloMat.uniforms.uSoft.value = 1;
    this.haloMat.uniforms.uC = this.flameMat.uniforms.uC;
    for (const sy of [-1, 1]) {
      const nz = add(g.nozzle, nozzleM, false);
      const [jx, jy, jz] = R.jets[sy < 0 ? 1 : 0];
      nz.position.set(jx, jy, jz);
      // the glow sits deep in the pipe: a dark bore at rest, white-hot when boosting
      add(new THREE.CircleGeometry(4.2, 18).rotateY(-Math.PI / 2).translate(jx + 3, jy, jz), this.nozzleGlow, false);
      this.jets.push(new THREE.Vector3(jx - 6, jy, jz));
      const fl = new THREE.Mesh(g.flame, this.flameMat);
      fl.position.set(jx - 3, jy, jz);
      fl.scale.set(60, 5.4, 5.4);
      fl.renderOrder = 9;
      fl.frustumCulled = false;
      // (Chromebook mode: every car's jets in one: see carFlames)
      if (!LEAN_CAR) this.group.add(fl);
      this.flames.push(fl);
      // (Chromebook mode: no soft halo round the jet: two draws a car while boosting)
      if (!chromebook()) {
        const halo = new THREE.Mesh(g.flame, this.haloMat);
        halo.position.set(jx - 1, jy, jz);
        halo.renderOrder = 8;
        halo.frustumCulled = false;
        this.group.add(halo);
        this.halos.push(halo);
      }
      // (Chromebook mode: the jet's own white-hot root does without a second core)
      if (!chromebook()) {
        const core = new THREE.Mesh(g.flame, this.coreMat);
        core.position.set(jx - 1, jy, jz);
        core.renderOrder = 10;
        core.frustumCulled = false;
        this.group.add(core);
        this.cores.push(core);
      }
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
      m.uniforms.uC = this.flameMat.uniforms.uC;
      this.boostPool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      this.boostPool.scale.set(420, 240, 1);
      this.boostPool.position.set(-150, 0, R.ground + 1.1);
      this.boostPool.renderOrder = 3;
      this.boostPool.visible = false;
      this.group.add(this.boostPool);
    }
    // the lamps: where the head and tail light geometry sits
    g.head.computeBoundingBox();
    g.tail.computeBoundingBox();
    const hb = g.head.boundingBox!;
    const tb = g.tail.boundingBox!;
    const hy = Math.max(8, hb.max.y * 0.78);
    const hz = (hb.min.z + hb.max.z) / 2;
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
    const headG = glareM(new THREE.Color(1.6, 1.65, 1.8));
    const tailG = glareM(new THREE.Color(1.8, 0.12, 0.08));
    // (Chromebook mode: no beams or glare sprites: six draws a car)
    for (const sy of chromebook() ? [] : [-1, 1]) {
      // a cone of light reaching forward and a little down
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 70, 520, 16, 1, true), this.beams);
      cone.geometry.rotateZ(Math.PI / 2);
      cone.geometry.translate(260, 0, 0);
      cone.position.set(hb.max.x - 1, sy * hy, hz);
      cone.rotation.set(0, 0.12, sy * -0.04);
      cone.renderOrder = 8;
      cone.frustumCulled = false;
      this.group.add(cone);
      const h = new THREE.Sprite(headG);
      h.position.set(hb.max.x + 1.5, sy * hy, hz);
      h.scale.setScalar(22);
      h.renderOrder = 12;
      this.group.add(h);
      this.glares.push(h);
      const tl = new THREE.Sprite(tailG);
      tl.position.set(tb.min.x - 1.5, sy * Math.max(8, tb.max.y * 0.8), (tb.min.z + tb.max.z) / 2);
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
      const glowSet = new Set(glows);
      const lamps = bake(this.group, [headM, tailM, ...glows], lampM, true, new Map(glows.map((g) => [g, new THREE.Color(0, 0, 0)])), glowSet);
      // (the glass, the carbon trim and the grille join them, in flat colours: 3 draws fewer)
      const flat = new Map<THREE.Mesh, THREE.Color>([
        [glassMesh, new THREE.Color(0x0b0e16)],
        [carbonMesh, new THREE.Color(0x1a1c22)],
        [grilleMesh, new THREE.Color(0x202228)],
      ]);
      const trim = bake(this.group, [glassMesh, carbonMesh, grilleMesh, ...of(accentM), ...of(nozzleM)], new THREE.MeshBasicMaterial(), true, flat);
      this.leanParts = [trim, lamps].filter((m): m is THREE.Mesh => !!m);
    }
    if (!lean) {
      const d = new THREE.Vector3(-Math.sin(0.3), 0, Math.cos(0.3));
      const base = new THREE.Vector3(...R.antenna);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 30, 6), dark);
      rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      rod.position.copy(base).addScaledVector(d, 15);
      this.group.add(rod);
      // the topper on the antenna: a ball, a cone, a cube, a ring, a star or a little flag
      const tg = [
        new THREE.SphereGeometry(2.4, 14, 10),
        null,
        new THREE.ConeGeometry(2.6, 6, 12).rotateX(0),
        new THREE.BoxGeometry(4, 4, 4),
        new THREE.TorusGeometry(2.8, 0.8, 8, 20),
        new THREE.OctahedronGeometry(3.4, 0),
        new THREE.PlaneGeometry(11, 7).translate(-5.5, 0, 0).rotateX(Math.PI / 2),
      ][pt.topper];
      if (tg) {
        const top = new THREE.Mesh(tg, pt.topper === 6 ? new THREE.MeshStandardMaterial({ color: accC, side: THREE.DoubleSide, roughness: 0.6 }) : accentM);
        top.position.copy(base).addScaledVector(d, pt.topper === 6 ? 27 : 30);
        if (pt.topper !== 6) top.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        top.castShadow = true;
        this.group.add(top);
      }
    }
    // wheels: the right-hand ones mirrored so every rim's face looks out
    const caliperM = new THREE.MeshPhysicalMaterial({ color: accC.clone().lerp(new THREE.Color(0xff2a1a), look.accent === 0xffffff ? 0.8 : 0), roughness: 0.35, metalness: 0.3, clearcoat: 1 });
    const leanWheelGeos: THREE.BufferGeometry[] = [];
    for (const [wx, wy, wr, z0, w] of R.wheels) {
      const pivot = new THREE.Group();
      const spin = new THREE.Group();
      pivot.position.set(wx, wy, z0);
      const side = Math.sign(wy);
      if (lean) {
        // Chromebook mode: tyre and rim baked together and all four wheels in one mesh, each vertex
        // moved by its wheel's matrix in the vertex shader: one draw for the four
        const wg = leanWheel(g.tyre, g.rim, wr, w, side, rimM.color);
        wg.setAttribute('wIdx', new THREE.BufferAttribute(new Float32Array(wg.attributes.position.count).fill(this.wheels.length), 1));
        leanWheelGeos.push(wg);
        pivot.add(spin);
        this.group.add(pivot);
        this.wheels.push({ pivot, spin, r: wr, front: wx > 0, z0 });
        continue;
      }
      const t = new THREE.Mesh(g.tyre, rubber);
      t.scale.set(wr, w, wr);
      t.castShadow = true;
      const rm = new THREE.Mesh(g.rim, rimM);
      rm.scale.set(wr, w * side, wr);
      const lip = new THREE.Mesh(g.rimLip, chrome);
      lip.scale.set(wr, w * side, wr);
      spin.add(t, rm);
      pivot.add(spin);
      if (!lean) {
        spin.add(lip);
        const dc = new THREE.Mesh(g.disc, discM);
        dc.scale.set(wr, w * side, wr);
        const cp = new THREE.Mesh(g.caliper, caliperM);
        cp.scale.set(wr, w * side, wr);
        pivot.add(dc, cp);
      }
      this.group.add(pivot);
      this.wheels.push({ pivot, spin, r: wr, front: wx > 0, z0 });
    }
    if (leanWheelGeos.length) {
      // (welded, then cut to half its triangles: four detailed rims are most of a car's vertices)
      const wheels = simplified(weld(mergeGeometries(leanWheelGeos)!), 0.4, 0.03);
      // and the trim and the lamps with them: a car is its paint and this
      const fill = (g: THREE.BufferGeometry, k: string, v: number) => g.attributes[k] ?? g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
      const parts = [wheels, ...this.leanParts.map((q) => weld(q.geometry))].map((q, i) => {
        const o = q.clone();
        if (i) fill(o, 'wIdx', 4);
        // (0 lit, 1 its own light, 2 a nozzle, lit by the boost)
        const glw = o.attributes.glw as THREE.BufferAttribute | undefined;
        if (glw) for (let k = 0; k < glw.count; k++) glw.setX(k, glw.getX(k) + 1);
        fill(o, 'glw', 0);
        for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color', 'wIdx', 'glw'].includes(k)) o.deleteAttribute(k);
        return o;
      });
      for (const q of this.leanParts) q.removeFromParent();
      const all = mergeGeometries(parts)!;
      const m = new THREE.Mesh(all, leanWheelsM(this.wheelMats, { value: this.nozzleGlow.color }));
      // (its corners are placed by the wheels' matrices: a sphere round the whole car to be culled by)
      m.renderOrder = -3;
      all.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 130);
      this.group.add(m);
      this.syncWheels();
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
    }
    if (name) this.setName(name);
  }

  /** Chromebook mode: the small parts on their way into one mesh */
  private leanParts: THREE.Mesh[] = [];
  /** Chromebook mode: the big meshes' near and far geometry, and which is on */
  private lods: { mesh: THREE.Mesh; hi: THREE.BufferGeometry; lo: THREE.BufferGeometry }[] = [];
  private far = false;
  /** Chromebook mode: the camera's distance (cm) picks the near or the far car (with some slack, so
   * it doesn't flicker between them at the line) */
  lod(dist: number): void {
    if (!this.lods.length) return;
    const far = this.far ? dist > 1900 : dist > 2300;
    if (far === this.far) return;
    this.far = far;
    for (const l of this.lods) l.mesh.geometry = far ? l.lo : l.hi;
  }

  /** Chromebook mode: each wheel's pose (in the car) for the one-mesh wheels' shader */
  private readonly wheelMats = Array.from({ length: 5 }, () => new THREE.Matrix4());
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
    this.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && 'envMap' in m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        m.envMap = tex;
        m.needsUpdate = true;
      }
    });
  }

  setName(name: string): void {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const x = c.getContext('2d')!;
    x.font = 'italic 900 56px "Titillium Web", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineWidth = 10;
    x.strokeStyle = 'rgba(0,0,0,0.75)';
    x.strokeText(name.toUpperCase(), 256, 50);
    x.fillStyle = this.team === 0 ? '#7fb6ff' : '#ffb27a';
    x.fillText(name.toUpperCase(), 256, 50);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false }));
    sp.scale.set(160, 30, 1);
    sp.position.set(0, 0, 110);
    sp.renderOrder = 20;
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
    const steer = car.input.steer * (0.42 - Math.min(0.3, Math.abs(vf) / 6000));
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      w.spin.rotation.y = this.spin * (14 / w.r);
      if (w.front) w.pivot.rotation.z = -steer * (car.onGround ? 1 : 0.6);
      const comp = car.wheelComp[i];
      const target = w.z0 + (car.wheelContact[i] ? Math.min(6, comp) - 1.5 : -3.5);
      w.pivot.position.z += (target - w.pivot.position.z) * Math.min(1, dt * 25);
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
    this.flameMat.uniforms.uT.value = t;
    this.flameMat.uniforms.uK.value = this.boostVis;
    if (TRAIL_DEFS[this.loadout.trail]?.jet === 'rainbow') (this.flameMat.uniforms.uC.value as THREE.Color).setHSL((t * 0.6) % 1, 1, 0.55);
    this.coreMat.uniforms.uT.value = t;
    this.coreMat.uniforms.uK.value = this.boostVis;
    for (const f of this.cores) {
      f.visible = this.boostVis > 0.02;
      f.scale.set(26 + 20 * this.boostVis + Math.sin(t * 90 + f.position.y) * 4, 3.6, 3.6);
    }
    this.haloMat.uniforms.uT.value = t;
    this.haloMat.uniforms.uK.value = this.boostVis;
    for (const f of this.halos) {
      f.visible = this.boostVis > 0.02;
      f.scale.set(80 + 100 * this.boostVis + Math.sin(t * 50 + f.position.y) * 9, 15 + 5 * this.boostVis, 15 + 5 * this.boostVis);
    }
    for (const f of this.flames) {
      f.visible = this.boostVis > 0.02;
      // (a ragged flicker: two beats over each other)
      const L = 70 + 105 * this.boostVis + Math.sin(t * 70 + f.position.y) * 10 + Math.sin(t * 43 + f.position.y * 3) * 7;
      f.scale.set(L, 6 + 2.4 * this.boostVis, 6 + 2.4 * this.boostVis);
      if (LEAN_CAR && f.visible) {
        f.updateMatrix();
        flamePush(tmpM.multiplyMatrices(this.group.matrix, f.matrix), this.flameMat.uniforms.uC.value as THREE.Color, this.boostVis);
      }
    }
    this.nozzleGlow.color.setRGB(0.035 + this.boostVis * 6, 0.02 + this.boostVis * 2.9, 0.015 + this.boostVis * 1.3);
  }
}

/** Chromebook mode's wheel: the tyre (dark) and rim (its colour) as one geometry */
function leanWheel(tyre: THREE.BufferGeometry, rim: THREE.BufferGeometry, wr: number, w: number, side: number, rimC: THREE.Color): THREE.BufferGeometry {
  const part = (src: THREE.BufferGeometry, sy: number, c: THREE.Color) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().makeScale(wr, sy, wr));
    // (mirrored: the winding flips; the material is double-sided)
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  return mergeGeometries([part(tyre, w, new THREE.Color(0x1c1c1f)), part(rim, w * side, rimC)])!;
}
/** the four wheels, the trim and the lamps: each vertex placed by its wheel's matrix (uW[wIdx], the last one
 * for what doesn't turn); lamps (glw 1) shine their own colour, the nozzles (2) the boost's */
function leanWheelsM(mats: THREE.Matrix4[], uGlow: { value: THREE.Color }): THREE.MeshStandardMaterial {
  // (double-sided: the mirrored rims' faces are wound the other way once baked)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.57, side: THREE.DoubleSide });
  const uW = { value: mats };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uW = uW;
    sh.uniforms.uGlow = uGlow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uW[5];\nattribute float wIdx;\nattribute float glw;\nvarying float vGlw;')
      .replace('#include <beginnormal_vertex>', 'mat4 bbW = uW[int(wIdx + 0.5)];\nvec3 objectNormal = mat3(bbW) * normal;')
      .replace('#include <begin_vertex>', 'vGlw = glw;\nvec3 transformed = (bbW * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGlow;\nvarying float vGlw;')
      .replace('#include <opaque_fragment>', 'if (vGlw > 0.5) outgoingLight = vGlw > 1.5 ? uGlow : vColor.rgb;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'bbwheels5';
  return m;
}

/** bake meshes (their transforms, and their materials' colours per vertex if asked) into one */
function bake(group: THREE.Group, meshes: THREE.Mesh[], mat: THREE.Material, colours: boolean, flat?: Map<THREE.Mesh, THREE.Color>, glow?: Set<THREE.Mesh>): THREE.Mesh | null {
  if (meshes.length < 2) return null;
  const geos = meshes.map((m) => {
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(m.matrix);
    if (colours) {
      const c = flat?.get(m) ?? (m.material as THREE.MeshBasicMaterial).color;
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    if (glow) g.setAttribute('glw', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(glow.has(m) ? 1 : 0), 1));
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
    w = mergeVertices(g, 1e-3);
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
/** Chromebook mode's jets: every car's flames in one instanced draw */
export function carFlames(): THREE.InstancedMesh {
  if (flBatch) return flBatch;
  const g = new THREE.ConeGeometry(1, 1, 12, 4, true).rotateZ(Math.PI / 2).translate(-0.5, 0, 0);
  flCol = new THREE.InstancedBufferAttribute(new Float32Array(SH_N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('ic', flCol);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uNoise: WORLD_U.uNoise },
    vertexShader: `attribute vec4 ic; varying vec3 vP; varying vec2 vU; varying float vF; varying vec4 vC;
      void main(){ vP = position; vU = uv; vC = ic; mat3 q = mat3(instanceMatrix);
        vec3 n = normalize(normalMatrix * (q * (normal / vec3(dot(q[0], q[0]), dot(q[1], q[1]), dot(q[2], q[2])))));
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vF = abs(dot(n, normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    // (the full jet's: white-hot at the nozzle, shock diamonds, a ragged tail, its flicker read from the noise tile)
    fragmentShader: `uniform float uT; uniform sampler2D uNoise; varying vec3 vP; varying vec2 vU; varying float vF; varying vec4 vC;
      void main(){ float t = clamp(-vP.x, 0.0, 1.0);
        float n = texture2D(uNoise, vec2(vU.x * 9.0, t * 7.0 - uT * 24.0) / 32.0).r * 0.6 + texture2D(uNoise, vec2(vU.x * 19.0, t * 15.0 - uT * 43.0) / 32.0).g * 0.4;
        float d = 0.5 + 0.5 * cos(t * 31.0); d *= d;
        float a = vF * (1.0 + 0.7 * d * d * (1.0 - t)) * pow(1.0 - t, 1.25) * smoothstep(0.0, 0.3, (1.0 - t) - n * 0.35) * (0.55 + 0.7 * n) * vC.a;
        vec3 c = mix(vec3(2.1, 1.95, 1.7), vC.rgb * 1.9, smoothstep(0.0, 0.42, t + (1.0 - vF) * 0.35));
        c = mix(c, vC.rgb * 0.85, smoothstep(0.55, 1.0, t));
        gl_FragColor = vec4(c * a * 2.4, a); }`,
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
