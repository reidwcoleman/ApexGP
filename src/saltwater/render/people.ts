import * as THREE from 'three';

/**
 * People seen from close up, the same for a real person (entities/wounds.ts, human.ts) and for one of the crowd
 * (world/crowd.ts): cloth with folds and a weave, skin that is not one even colour, hair made of strands instead of
 * painted locks; and what makes two people in the same body two people: their hair, their trousers, how tanned they are.
 */

export interface Wear {
  /** trousers (or skirt): colour, and how much of it (0: as the body came) */
  legs: THREE.Vector4;
  hair: THREE.Vector4;
  /** skin, against the body's own */
  skin: number;
  /** how broad */
  girth: number;
}
const lin = (h: number, a: number) => { const c = new THREE.Color(h); return new THREE.Vector4(c.r, c.g, c.b, a); };
const LEGS = [0x20242c, 0x2b3a57, 0x3f5678, 0x6d819c, 0x8a7a5c, 0xa99a7c, 0x4c4a3a, 0x3a3f45, 0x77726a, 0x15161a].map((h) => lin(h, 0.88));
const HAIR = [0x17110d, 0x17110d, 0x221710, 0x2f2016, 0x432c1b, 0x5d3f26, 0x7d5a36, 0xa47f4f, 0x6b3219, 0x5f5c58].map((h) => lin(h, 0.9));
const NONE = new THREE.Vector4(0, 0, 0, 0);
export const ASIS: Wear = { legs: NONE, hair: NONE, skin: 1, girth: 1 };

/** what somebody has on and looks like, from one number (so the crowd's copy and the real one agree) */
export function wearOf(seed: number, plain: boolean, hat = plain): Wear {
  const r = (k: number) => { const x = Math.sin(seed * 913.7 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  return {
    legs: plain || r(1) < 0.3 ? NONE : LEGS[Math.floor(r(2) * LEGS.length)],
    hair: hat ? NONE : HAIR[Math.floor(r(4) * HAIR.length)],
    skin: 0.74 + r(5) * 0.36,
    girth: plain ? 0.97 + r(6) * 0.08 : 0.94 + r(6) * 0.15,
  };
}

/** shirts worn outside the trousers (on anyone else what is below the belt is trousers) */
export const UNTUCKED = new Set(['Female_Adult_01', 'Male_Adult_01', 'Male_Adult_08']);

/** needs apNoise (people/shading.ts NOISE_GLSL) */
export const CLOSE_PARS = /* glsl */ `
vec3 pplBump(vec3 sp, vec3 n, float h) {
  vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
/** how far an octave of this many cycles a metre can still be seen, pixels being this big */
float pplSee(float px, float f) { return 1.0 - smoothstep(0.22, 0.6, px * f); }
/** a shirt worn out hangs below the belt: is this bit of cloth the shirt's? (by its colour, against the shirt's own) */
float pplHem(vec3 a, vec3 shirt, float y, float waist) {
  const vec3 LM = vec3(0.2126, 0.7152, 0.0722);
  float l = dot(a, LM) + 0.015, m = dot(shirt, LM) + 0.015;
  float d = distance(a / l, shirt / m) + abs(log(l / m)) * 0.45;
  return (1.0 - smoothstep(0.45, 0.8, d)) * smoothstep(waist - 0.24, waist - 0.2, y);
}
/** the trousers in another colour, their folds and seams kept */
vec3 pplLegs(vec3 a, sampler2D m, vec2 uv, float k, vec4 legs) {
  const vec3 LM = vec3(0.2126, 0.7152, 0.0722);
  float rel = clamp((dot(a, LM) + 0.006) / (dot(texture2D(m, uv, 4.5).rgb, LM) + 0.006), 0.45, 1.7);
  return mix(a, min(legs.rgb * rel, vec3(0.6)), k * legs.a);
}
/** x: what it does to the colour, y: to the roughness; h: how far it stands up, metres */
vec2 pplClose(vec3 p, float px, float skin, float cloth, out float h) {
  h = 0.0;
  vec2 o = vec2(1.0, 0.0);
  if (cloth > 0.05) {
    // creases lie across a limb and slant as the cloth pulls; two sizes, and the weave when you are near enough
    // (smooth swells, not ridges: the body's own normal map has the sharp ones)
    vec3 q = vec3(p.x * 11.0 + p.y * 6.0, p.y * 19.0 - p.x * 7.0, p.z * 11.0);
    float a = apNoise(q + apNoise(q * 0.6) * 1.4), b = apNoise(q * 2.1 + 7.1);
    float s1 = pplSee(px, 19.0), s2 = pplSee(px, 40.0), s3 = pplSee(px, 300.0);
    h += cloth * (a * 0.0026 * s1 + b * 0.0007 * s2);
    float w = apNoise(vec3(p.x * 240.0, p.y * 560.0, p.z * 240.0)) * 0.5 + apNoise(vec3(p.x * 560.0, p.y * 240.0, p.z * 560.0)) * 0.5;
    h += cloth * (w - 0.5) * 0.00035 * s3;
    o.x *= 1.0 + cloth * ((a - 0.5) * 0.12 * s1 + (w - 0.5) * 0.3 * s3);
    o.y += cloth * 0.06;
  }
  if (skin > 0.05) {
    float a = apNoise(p * 42.0), b = apNoise(p * 130.0 + 3.7), c = apNoise(p * 520.0);
    float s2 = pplSee(px, 130.0), s3 = pplSee(px, 520.0);
    o.x *= 1.0 + skin * ((a - 0.5) * 0.12 + (b - 0.5) * 0.12 * s2);
    o.y += skin * ((b - 0.5) * 0.16 * s2 + (c - 0.5) * 0.1 * s3);
    h += skin * ((b - 0.5) * 0.00022 * s2 + (c - 0.5) * 0.00016 * s3);
  }
  return o;
}
/** most of the hair is painted on the head and only its edge is cards: the painted part in the same colour (c: the middle of the skull) */
vec3 pplScalp(vec3 a, vec3 p, vec3 c, vec3 skin, vec4 hair) {
  const vec3 LM = vec3(0.2126, 0.7152, 0.0722);
  vec3 q = p - c;
  float l = dot(a, LM), on = smoothstep(0.035, 0.055, q.y) + (1.0 - smoothstep(0.0, 0.025, q.z)) * smoothstep(-0.16, -0.12, q.y);
  float k = (1.0 - smoothstep(0.3, 0.55, l / max(dot(skin, LM), 0.02))) * min(1.0, on) * hair.a;
  return mix(a, hair.rgb * mix(1.0, clamp(l / 0.035, 0.4, 1.8), 0.4), k);
}
/** hair is cards laid over a head: lit each by its own face they flash like roof tiles. Lit as the round of the head they lie on, they are hair */
vec3 pplRound(vec3 n, vec3 p, vec3 c, vec3 sp) {
  vec3 q = p - c, o = normalize(vec3(q.x, q.y * 0.85 + 0.02, q.z));
  // (from the rest pose to the view: the two sets of slopes across the screen say how it has turned)
  vec3 ax = dFdx(sp), ay = dFdy(sp), bx = dFdx(p), by = dFdy(p), bn = cross(bx, by), an = cross(ax, ay);
  float lb = dot(bn, bn), la = length(an);
  if (lb < 1e-20 || la < 1e-12) return n;
  vec3 r = ax * dot(cross(by, bn), o) / lb + ay * dot(cross(bn, bx), o) / lb + an / la * dot(bn, o) / sqrt(lb);
  float l = length(r);
  return l < 1e-5 ? n : normalize(mix(n * sign(dot(n, r) + 1e-4), r / l, 0.82));
}
/** hair: the painted locks smoothed out, and strands along them instead (u runs with the strand); another colour if they have one */
vec3 pplHair(vec3 a, sampler2D m, vec2 uv, vec4 hair, float px) {
  const vec3 LM = vec3(0.2126, 0.7152, 0.0722);
  vec3 soft = texture2D(m, uv, 2.2).rgb;
  float l = dot(a, LM), ls = dot(soft, LM), near = 1.0 - smoothstep(0.002, 0.007, px);
  float rel = clamp((l + 0.004) / (ls + 0.004), 0.5, 1.6);
  float st = apNoise(vec3(uv.x * 60.0, uv.y * 420.0, 1.3)) * 0.6 + apNoise(vec3(uv.x * 140.0, uv.y * 900.0, 4.1)) * 0.4;
  vec3 c = mix(a, soft * mix(1.0, rel, 0.5), 0.8);
  vec3 d = hair.rgb * mix(1.0, rel, 0.5);
  c = mix(c, d, hair.a);
  return c * (1.0 + (st - 0.5) * 0.36 * near);
}
`;
