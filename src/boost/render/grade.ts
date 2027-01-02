import * as THREE from 'three';
import { Effect } from 'postprocessing';

/**
 * Boostball's colour grade, after the filmic tone curve, worked in display space (real-computer mode:
 * a post pass; Chromebook mode: folded into every material's tone mapping, leanToneMappingGLSL):
 *  - haze lifted off: a black point and a filmic S-curve round a mid pivot, the highlights rolled
 *    off rather than clipped
 *  - colour by hue: the turf a deep, rich green (a touch toward emerald, darker in its shadows), skies
 *    and blue team light a deeper blue, the oranges and golds warmer; then vibrance (the dull colours
 *    pushed hardest, so the paint and the LEDs don't clip to flat slabs)
 *  - three-way colour: shadows, mids and highlights each tinted for the time of day (morning gold over
 *    cool blue shade, a clean bright day, sunset amber over violet, night cool and inky with warm lamps)
 *  - a little clarity: midtones lifted where they're already bright, so the lit side of things pops
 * Each look is a preset; switching time of day eases from one to the next.
 */

export interface GradeLook {
  /** black point (display space) */
  black: number;
  /** S-curve strength and its pivot */
  contrast: number;
  pivot: number;
  /** overall saturation, then vibrance on top */
  sat: number;
  vib: number;
  /** hue work: green richness, blue depth, orange warmth */
  green: number;
  blue: number;
  warm: number;
  /** multipliers for the shadows, the mids and the highlights */
  shadow: [number, number, number];
  mid: [number, number, number];
  high: [number, number, number];
  /** exposure in stops before the curve */
  exposure: number;
}

export const GRADES: Record<string, GradeLook> = {
  morning: { black: 0.006, contrast: 0.12, pivot: 0.42, sat: 1.01, vib: 0.16, green: 0.4, blue: 0.14, warm: 0.2, shadow: [0.96, 0.99, 1.05], mid: [1.01, 1.0, 0.985], high: [1.04, 1.01, 0.95], exposure: 0.1 },
  day: { black: 0.009, contrast: 0.17, pivot: 0.45, sat: 1.02, vib: 0.18, green: 0.5, blue: 0.16, warm: 0.15, shadow: [0.965, 0.99, 1.04], mid: [1.0, 1.0, 1.0], high: [1.02, 1.01, 0.985], exposure: -0.04 },
  sunset: { black: 0.006, contrast: 0.13, pivot: 0.4, sat: 1.03, vib: 0.2, green: 0.4, blue: 0.14, warm: 0.3, shadow: [0.97, 0.97, 1.05], mid: [1.02, 1.0, 0.98], high: [1.05, 1.0, 0.93], exposure: 0.08 },
  // rain and storms by day: cool, flatter, the colour pulled back (the lamps and the paint still sing)
  rain: { black: 0.006, contrast: 0.11, pivot: 0.4, sat: 0.89, vib: 0.16, green: 0.36, blue: 0.2, warm: 0.2, shadow: [0.95, 0.98, 1.05], mid: [0.99, 1.0, 1.01], high: [1.0, 1.01, 1.02], exposure: 0.06 },
  storm: { black: 0.008, contrast: 0.14, pivot: 0.37, sat: 0.85, vib: 0.2, green: 0.34, blue: 0.25, warm: 0.25, shadow: [0.91, 0.97, 1.09], mid: [0.98, 1.0, 1.02], high: [1.01, 1.01, 1.03], exposure: 0.08 },
  // overcast: soft, even, the colour a touch quieter but still clean
  cloudy: { black: 0.006, contrast: 0.12, pivot: 0.41, sat: 0.95, vib: 0.16, green: 0.45, blue: 0.16, warm: 0.16, shadow: [0.965, 0.99, 1.03], mid: [1.0, 1.0, 1.0], high: [1.0, 1.0, 1.01], exposure: 0.04 },
  // fog and a blizzard by day: the blacks lifted into the white air, little contrast, the colour drained
  fog: { black: 0.023, contrast: 0.13, pivot: 0.46, sat: 0.81, vib: 0.26, green: 0.36, blue: 0.4, warm: 0.25, shadow: [0.95, 0.98, 1.04], mid: [1.0, 1.0, 1.01], high: [1.0, 1.01, 1.02], exposure: 0.06 },
  blizzard: { black: 0.023, contrast: 0.15, pivot: 0.45, sat: 0.78, vib: 0.26, green: 0.36, blue: 0.5, warm: 0.2, shadow: [0.9, 0.96, 1.1], mid: [0.98, 1.0, 1.03], high: [1.0, 1.01, 1.03], exposure: 0.04 },
  night: { black: 0.011, contrast: 0.17, pivot: 0.36, sat: 1.02, vib: 0.26, green: 0.42, blue: 0.35, warm: 0.35, shadow: [0.9, 0.96, 1.11], mid: [0.99, 1.0, 1.02], high: [1.03, 1.01, 0.975], exposure: 0.04 },
};

/** the grade itself, on a colour already through the filmic curve (linear in, linear out) */
const GRADE_FN = /* glsl */ `
float bbLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// a filmic S round a pivot: steeper through the mids, shoulders that ease into black and white
float bbS(float x, float p, float k) {
  x = clamp(x, 0.0, 1.0);
  float a = 1.0 + k;
  return x < p ? p * pow(x / p, a) : 1.0 - (1.0 - p) * pow((1.0 - x) / (1.0 - p), a);
}

vec3 bbGradeApply(vec3 c, float black, float contrast, float pivot, float sat, float vib, float green, float blue, float warm, vec3 shadowT, vec3 midT, vec3 highT) {
  // display space (an approximate gamma: the grade is a look, not a conversion)
  vec3 p = pow(max(c, 0.0), vec3(1.0 / 2.2));

  // colour by hue, before the curve: how green / blue / orange each pixel is
  float gW = clamp((p.g - max(p.r, p.b)) * 5.0, 0.0, 1.0);
  float bW = clamp((p.b - max(p.r, p.g)) * 4.0, 0.0, 1.0);
  float oW = clamp((p.r - p.b) * 3.0, 0.0, 1.0) * clamp((p.r - p.g) * 5.0 + 0.4, 0.0, 1.0) * step(p.g, p.r);
  // the turf: a natural grass green (a touch toward yellow, not emerald, and not neon), its darks
  // deeper
  p = mix(p, p * vec3(1.02, 0.98, 0.86) * mix(0.9, 1.0, smoothstep(0.1, 0.5, p.g)), gW * green);
  p = mix(p, vec3(dot(p, vec3(0.2126, 0.7152, 0.0722))), gW * green * 0.05);
  // blues: deeper, cleaner
  p = mix(p, p * vec3(0.88, 0.95, 1.06), bW * blue);
  // oranges and golds: warmer, a little brighter
  p = mix(p, p * vec3(1.06, 0.98, 0.88), oW * warm);

  // black point, then the S-curve on the luminance (applied as a ratio: the hue holds)
  p = max(p - black, 0.0) / (1.0 - black);
  float l = bbLuma(p);
  float ls = bbS(l, pivot, contrast);
  // (bright, saturated things keep some of their colour instead of washing to white)
  p *= ls / max(l, 1e-4);
  float over = max(max(p.r, max(p.g, p.b)) - 1.0, 0.0);
  p = mix(p, vec3(bbLuma(p)), clamp(over * 0.5, 0.0, 0.5));
  p = min(p, vec3(1.0));

  // saturation, then vibrance (the dull pushed hardest)
  l = bbLuma(p);
  float mx = max(p.r, max(p.g, p.b));
  float mn = min(p.r, min(p.g, p.b));
  float s = (mx - mn) / max(mx, 1e-4);
  p = max(mix(vec3(l), p, sat + vib * (1.0 - s) * smoothstep(0.02, 0.15, l)), 0.0);

  // three-way colour: the shadows, the mids and the highlights each their own tint
  l = bbLuma(p);
  float wS = 1.0 - smoothstep(0.0, 0.42, l);
  float wH = smoothstep(0.5, 1.0, l);
  float wM = max(0.0, 1.0 - wS - wH);
  p *= shadowT * wS + midT * wM + highT * wH;

  return pow(max(p, 0.0), vec3(2.2));
}
`;

const FRAG = /* glsl */ `
uniform float uBlack;
uniform float uContrast;
uniform float uPivot;
uniform float uSat;
uniform float uVib;
uniform float uGreen;
uniform float uBlue;
uniform float uWarm;
uniform vec3 uShadow;
uniform vec3 uMid;
uniform vec3 uHigh;
uniform float uExposure;
${GRADE_FN}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, 0.0) * exp2(uExposure);
  outputColor = vec4(bbGradeApply(c, uBlack, uContrast, uPivot, uSat, uVib, uGreen, uBlue, uWarm, uShadow, uMid, uHigh), inputColor.a);
}
`;

/** the same grade made cheap for Chromebook mode (it runs in every material, overdraw and all): a
 * square root and a square for the gamma, a cubic for the S-curve (the same steepness at its pivot) */
const GRADE_FAST = /* glsl */ `
vec3 bbGradeFast(vec3 c, float black, float contrast, float pivot, float sat, float vib, float green, float blue, float warm, vec3 shadowT, vec3 midT, vec3 highT) {
  vec3 p = sqrt(max(c, 0.0));
  float gW = clamp((p.g - max(p.r, p.b)) * 5.0, 0.0, 1.0);
  float bW = clamp((p.b - max(p.r, p.g)) * 4.0, 0.0, 1.0);
  float oW = clamp((p.r - p.b) * 3.0, 0.0, 1.0) * clamp((p.r - p.g) * 5.0 + 0.4, 0.0, 1.0) * step(p.g, p.r);
  p *= mix(vec3(1.0), vec3(0.86, 1.04, 0.95), gW * green) * mix(vec3(1.0), vec3(0.88, 0.95, 1.06), bW * blue) * mix(vec3(1.0), vec3(1.06, 0.98, 0.88), oW * warm);
  p = max(p - black, 0.0) / (1.0 - black);
  float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  float x = clamp(l, 0.0, 1.0);
  float ls = x + (contrast / (pivot * (1.0 - pivot))) * x * (1.0 - x) * (x - pivot);
  p = min(p * (clamp(ls, 0.0, 1.0) / max(l, 1e-4)), vec3(1.0));
  l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  float mx = max(p.r, max(p.g, p.b));
  float s = (mx - min(p.r, min(p.g, p.b))) / max(mx, 1e-4);
  p = max(mix(vec3(l), p, sat + vib * (1.0 - s)), 0.0);
  float wS = 1.0 - smoothstep(0.0, 0.42, l);
  float wH = smoothstep(0.5, 1.0, l);
  p *= shadowT * wS + midT * max(0.0, 1.0 - wS - wH) + highT * wH;
  return p * p;
}
`;

/** Chromebook mode's tone mapping: three's ACES curve and then the grade, in every material's own
 * output (no extra full-screen pass). There's no uniform to spare there, so the renderer's exposure
 * carries which time of day's look to use: 1 morning, 2 day, 3 sunset, 4 night (see LEAN_GRADE_IDS) */
export const LEAN_GRADE_IDS = ['morning', 'day', 'sunset', 'night'] as const;
/** the same look as numbers, for the shaders that can carry a uniform of their own (BB_GRADE: the walls, the
 * pitch, the whole world outside): the rest choose between the looks again on every pixel */
export const GRADE_U = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) };
export function setLeanGrade(id: (typeof LEAN_GRADE_IDS)[number], exposure: number): void {
  const g = GRADES[id];
  const [a, b, c, d, e, f] = GRADE_U.value;
  a.set((Math.pow(2, g.exposure) * exposure * (g === GRADES.night ? 0.8 : 1)) / 0.6, g.black, g.contrast, g.pivot);
  b.set(1 + (g.sat - 1) * 0.6, g.vib * 0.45, g.green * 0.5, g.blue);
  c.set(...g.shadow, g.warm);
  d.set(...g.mid, 0);
  e.set(...g.high, 0);
  f.set(0, 0, 0, 0);
}

export function leanToneMappingGLSL(exposure: number): string {
  // (gentler on colour than the post grade: Chromebook mode's flat lighting is already bright and
  // saturated, the turf would go neon; the night a touch darker for the same reason)
  const f = (x: number) => x.toFixed(4);
  const v = (a: [number, number, number]) => `vec3(${a.map(f).join(', ')})`;
  // (between two times of day, a share of each: w is how much of every look, 5 being morning come round again)
  const num = (get: (g: GradeLook) => number) => `dot(w, vec4(${LEAN_GRADE_IDS.map((id) => f(get(GRADES[id]))).join(', ')}))`;
  const col = (get: (g: GradeLook) => [number, number, number]) => `(mat4x3(${LEAN_GRADE_IDS.map((id) => v(get(GRADES[id]))).join(', ')}) * w)`;
  return /* glsl */ `
${GRADE_FAST}
const mat3 ACESIn = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
const mat3 ACESOut = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
#ifdef BB_GRADE
uniform vec4 uGr[6];
vec3 CustomToneMapping( vec3 color ) {
  color = clamp(ACESOut * RRTAndODTFit(ACESIn * (color * uGr[0].x)), 0.0, 1.0);
  return bbGradeFast(color, uGr[0].y, uGr[0].z, uGr[0].w, uGr[1].x, uGr[1].y, uGr[1].z, uGr[1].w, uGr[2].w, uGr[2].rgb, uGr[3].rgb, uGr[4].rgb);
}
#else
vec3 CustomToneMapping( vec3 color ) {
  float k = toneMappingExposure - 1.0;
  vec4 w = max(1.0 - abs(k - vec4(0.0, 1.0, 2.0, 3.0)), 0.0);
  w.x += max(k - 3.0, 0.0);
  float ex = ${num((g) => Math.pow(2, g.exposure) * exposure * (g === GRADES.night ? 0.8 : 1))};
  color *= ex / 0.6;
  color = ACESOut * RRTAndODTFit(ACESIn * color);
  color = clamp(color, 0.0, 1.0);
  return bbGradeFast(color,
    ${num((g) => g.black)}, ${num((g) => g.contrast)}, ${num((g) => g.pivot)},
    ${num((g) => 1 + (g.sat - 1) * 0.6)}, ${num((g) => g.vib * 0.45)},
    ${num((g) => g.green * 0.5)}, ${num((g) => g.blue)}, ${num((g) => g.warm)},
    ${col((g) => g.shadow)}, ${col((g) => g.mid)}, ${col((g) => g.high)});
}
#endif
`;
}

const v3 = (a: [number, number, number]) => new THREE.Vector3(...a);

const KEYS = ['black', 'contrast', 'pivot', 'sat', 'vib', 'green', 'blue', 'warm', 'exposure'] as const;

export class BoostGrade extends Effect {
  private target: GradeLook = GRADES.day;
  private cur: GradeLook = { ...GRADES.day, shadow: [...GRADES.day.shadow], mid: [...GRADES.day.mid], high: [...GRADES.day.high] };

  constructor() {
    const g = GRADES.day;
    super('BoostGrade', FRAG, {
      uniforms: new Map<string, THREE.Uniform>([
        ['uBlack', new THREE.Uniform(g.black)],
        ['uContrast', new THREE.Uniform(g.contrast)],
        ['uPivot', new THREE.Uniform(g.pivot)],
        ['uSat', new THREE.Uniform(g.sat)],
        ['uVib', new THREE.Uniform(g.vib)],
        ['uGreen', new THREE.Uniform(g.green)],
        ['uBlue', new THREE.Uniform(g.blue)],
        ['uWarm', new THREE.Uniform(g.warm)],
        ['uShadow', new THREE.Uniform(v3(g.shadow))],
        ['uMid', new THREE.Uniform(v3(g.mid))],
        ['uHigh', new THREE.Uniform(v3(g.high))],
        ['uExposure', new THREE.Uniform(g.exposure)],
      ]),
    });
  }

  /** the look for a time of day; at once, or eased into over the next second */
  setLook(id: string, now = false): void {
    this.target = GRADES[id] ?? GRADES.day;
    if (now) this.step(1);
  }

  /** a look made of several, each with its share */
  blend(parts: [string, number][]): void {
    const t: GradeLook = { ...GRADES.day, shadow: [0, 0, 0], mid: [0, 0, 0], high: [0, 0, 0] };
    for (const key of KEYS) t[key] = 0;
    for (const [id, w] of parts) {
      const g = GRADES[id] ?? GRADES.day;
      for (const key of KEYS) t[key] += g[key] * w;
      for (const key of ['shadow', 'mid', 'high'] as const) for (let i = 0; i < 3; i++) t[key][i] += g[key][i] * w;
    }
    this.target = t;
  }

  /** ease toward the target look (call every frame) */
  step(k: number): void {
    const c = this.cur;
    const t = this.target;
    const lerp = (a: number, b: number) => a + (b - a) * k;
    for (const key of KEYS) c[key] = lerp(c[key], t[key]);
    for (const key of ['shadow', 'mid', 'high'] as const) for (let i = 0; i < 3; i++) c[key][i] = lerp(c[key][i], t[key][i]);
    const u = this.uniforms;
    u.get('uBlack')!.value = c.black;
    u.get('uContrast')!.value = c.contrast;
    u.get('uPivot')!.value = c.pivot;
    u.get('uSat')!.value = c.sat;
    u.get('uVib')!.value = c.vib;
    u.get('uGreen')!.value = c.green;
    u.get('uBlue')!.value = c.blue;
    u.get('uWarm')!.value = c.warm;
    u.get('uExposure')!.value = c.exposure;
    (u.get('uShadow')!.value as THREE.Vector3).set(...c.shadow);
    (u.get('uMid')!.value as THREE.Vector3).set(...c.mid);
    (u.get('uHigh')!.value as THREE.Vector3).set(...c.high);
  }
}
