import * as THREE from 'three';
import { Effect } from 'postprocessing';

/**
 * Boostball's colour grade (real-computer mode; Chromebook mode has no post chain), after the filmic
 * tone curve, worked in display space:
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
  morning: { black: 0.022, contrast: 0.34, pivot: 0.44, sat: 1.12, vib: 0.36, green: 0.5, blue: 0.4, warm: 0.45, shadow: [0.94, 0.98, 1.07], mid: [1.02, 1.0, 0.97], high: [1.07, 1.01, 0.9], exposure: 0.16 },
  day: { black: 0.03, contrast: 0.36, pivot: 0.45, sat: 1.12, vib: 0.34, green: 0.6, blue: 0.5, warm: 0.35, shadow: [0.93, 0.98, 1.07], mid: [1.0, 1.0, 1.0], high: [1.04, 1.02, 0.96], exposure: 0.02 },
  sunset: { black: 0.025, contrast: 0.36, pivot: 0.42, sat: 1.16, vib: 0.42, green: 0.45, blue: 0.35, warm: 0.7, shadow: [0.97, 0.94, 1.07], mid: [1.04, 0.99, 0.97], high: [1.1, 1.0, 0.86], exposure: 0.18 },
  night: { black: 0.035, contrast: 0.44, pivot: 0.36, sat: 1.12, vib: 0.4, green: 0.5, blue: 0.6, warm: 0.5, shadow: [0.86, 0.94, 1.16], mid: [0.98, 1.0, 1.04], high: [1.05, 1.02, 0.96], exposure: 0.04 },
};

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

float bbLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// a filmic S round a pivot: steeper through the mids, shoulders that ease into black and white
float bbS(float x, float p, float k) {
  x = clamp(x, 0.0, 1.0);
  float a = 1.0 + k;
  return x < p ? p * pow(x / p, a) : 1.0 - (1.0 - p) * pow((1.0 - x) / (1.0 - p), a);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, 0.0) * exp2(uExposure);
  // display space (an approximate gamma: the grade is a look, not a conversion)
  vec3 p = pow(c, vec3(1.0 / 2.2));

  // colour by hue, before the curve: how green / blue / orange each pixel is
  float mx = max(p.r, max(p.g, p.b));
  float mn = min(p.r, min(p.g, p.b));
  float chroma = mx - mn;
  float gW = clamp((p.g - max(p.r, p.b)) * 5.0, 0.0, 1.0);
  float bW = clamp((p.b - max(p.r, p.g)) * 4.0, 0.0, 1.0);
  float oW = clamp((p.r - p.b) * 3.0, 0.0, 1.0) * clamp((p.r - p.g) * 5.0 + 0.4, 0.0, 1.0) * step(p.g, p.r);
  // the turf: richer, a hair toward emerald, its darks deeper
  p = mix(p, p * vec3(0.86, 1.04, 0.95) * mix(0.9, 1.0, smoothstep(0.1, 0.5, p.g)), gW * uGreen);
  // blues: deeper, cleaner
  p = mix(p, p * vec3(0.88, 0.95, 1.06), bW * uBlue);
  // oranges and golds: warmer, a little brighter
  p = mix(p, p * vec3(1.06, 0.98, 0.88), oW * uWarm);

  // black point, then the S-curve on the luminance (applied as a ratio: the hue holds)
  p = max(p - uBlack, 0.0) / (1.0 - uBlack);
  float l = bbLuma(p);
  float ls = bbS(l, uPivot, uContrast);
  // (bright, saturated things keep some of their colour instead of washing to white)
  p *= ls / max(l, 1e-4);
  float over = max(max(p.r, max(p.g, p.b)) - 1.0, 0.0);
  p = mix(p, vec3(bbLuma(p)), clamp(over * 0.5, 0.0, 0.5));
  p = min(p, vec3(1.0));

  // saturation, then vibrance (the dull pushed hardest)
  l = bbLuma(p);
  mx = max(p.r, max(p.g, p.b));
  mn = min(p.r, min(p.g, p.b));
  float s = (mx - mn) / max(mx, 1e-4);
  p = max(mix(vec3(l), p, uSat + uVib * (1.0 - s) * smoothstep(0.02, 0.15, l)), 0.0);

  // three-way colour: the shadows, the mids and the highlights each their own tint
  l = bbLuma(p);
  float wS = 1.0 - smoothstep(0.0, 0.42, l);
  float wH = smoothstep(0.5, 1.0, l);
  float wM = max(0.0, 1.0 - wS - wH);
  p *= uShadow * wS + uMid * wM + uHigh * wH;

  c = pow(max(p, 0.0), vec3(2.2));
  outputColor = vec4(c, inputColor.a);
}
`;

const v3 = (a: [number, number, number]) => new THREE.Vector3(...a);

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

  /** ease toward the target look (call every frame) */
  step(k: number): void {
    const c = this.cur;
    const t = this.target;
    const lerp = (a: number, b: number) => a + (b - a) * k;
    for (const key of ['black', 'contrast', 'pivot', 'sat', 'vib', 'green', 'blue', 'warm', 'exposure'] as const) c[key] = lerp(c[key], t[key]);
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
