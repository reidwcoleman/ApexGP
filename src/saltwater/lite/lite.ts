import * as THREE from 'three';
import { onChromeOS } from '../../core/chromebook';
import { shared } from '../render/kitMaterial';

/**
 * The light renderer, for Chromebooks (a two-core Celeron or a phone chip, a tiny graphics unit, 4 GB). The full game
 * draws every pixel with a physical material, image-based light and a stack of whole-screen passes: there it took
 * minutes to build the shaders and ran at 5 fps. Here the same scene is drawn once, straight to the screen:
 *  - every lit material is swapped for a small twin as it is drawn (twins.ts): light worked out per vertex, one
 *    texture read, the tone map and the grade at the end of the same shader
 *  - building and tree shadows are laid flat on the ground in one picture, redrawn as you move (shadow.ts)
 *  - far fewer draws: cars in one piece, shared contact shadows, nearer far versions (the `LITE` switches in the game)
 * The game itself (physics, missions, police, weapons) is the same code.
 */

/** on for ChromeOS. `?lite=1` / `?lite=0` force it. (the site-wide Chromebook switch isn't read here: turned off, the
 *  full renderer simply doesn't run on these machines) */
export const LITE: boolean = (() => {
  const q = new URLSearchParams(location.search);
  if (q.has('lite')) return q.get('lite') !== '0';
  if (q.has('chromebook')) return q.get('chromebook') !== '0';
  return onChromeOS();
})();

/** the light every twin shares (set by sky.ts each frame) */
export const L = {
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
  /** what a surface square to the sun sends back, per unit of albedo */
  uSun: { value: new THREE.Vector3(2, 2, 2) },
  /** the same for the open sky, and for the street's bounce from below */
  uUp: { value: new THREE.Vector3(0.5, 0.6, 0.8) },
  uDown: { value: new THREE.Vector3(0.2, 0.18, 0.15) },
  /** the sky overhead and at the horizon, for what glass and paint mirror */
  uZenith: { value: new THREE.Vector3(0.3, 0.5, 0.9) },
  uHaze: { value: new THREE.Color(0.6, 0.73, 0.88) },
  uHazeD: { value: 0.0004 },
  uNight: { value: 0 },
  uTime: { value: 0 },
  /** the shadow picture and where it lies: centre x, z, half its width (0 = none yet) */
  tShadow: { value: null as THREE.Texture | null },
  uShadow: { value: new THREE.Vector3(0, 0, 0) },
  /** your headlights: where, which way (its length is the brightness); a flash: where, how bright */
  uHeadAt: { value: new THREE.Vector3() },
  uHeadDir: { value: new THREE.Vector3() },
  uFlash: { value: new THREE.Vector4(0, 0, 0, 0) },
  uFlashC: { value: new THREE.Color(1, 0.7, 0.4) },
  /** rooms you can walk into: their light, and the one you are in (its middle and half its size; nothing = far below) */
  uIndoor: shared.uIndoor,
  uRoomAt: { value: new THREE.Vector3(0, -1e4, 0) },
  uRoomR: { value: new THREE.Vector3() },
};

/** the uniforms as GLSL */
export const L_GLSL = /* glsl */ `
uniform vec3 uSunDir, uSun, uUp, uDown, uZenith, uHaze, uHeadAt, uHeadDir, uFlashC, uIndoor, uRoomAt, uRoomR;
uniform vec4 uFlash;
uniform vec3 uShadow;
uniform float uHazeD, uNight, uTime;
uniform sampler2D tShadow;
`;
/** 1 in the sun, 0 in a building's shadow; w: a world position (its height is followed down the sun's ray) */
export const SHADOW_GLSL = /* glsl */ `
float liteSun(vec3 w) {
  if (uShadow.z <= 0.0) return 1.0;
  vec2 q = (w.xz - uSunDir.xz / max(uSunDir.y, 0.1) * max(w.y, 0.0) - uShadow.xy) / uShadow.z;
  vec2 e = abs(q);
  float s = textureLod(tShadow, q * 0.5 + 0.5, 0.0).r;
  return 1.0 - s * (1.0 - smoothstep(0.85, 0.98, max(e.x, e.y)));
}`;
/** headlights and flashes on a surface (both off most of the time) */
export const LAMPS_GLSL = /* glsl */ `
vec3 liteLamps(vec3 w, vec3 n) {
  vec3 o = vec3(0.0);
  float hb = dot(uHeadDir, uHeadDir);
  if (hb > 0.0) {
    vec3 d = w - uHeadAt; float r = length(d) + 0.01; hb = sqrt(hb);
    float c = dot(d / r, uHeadDir / hb);
    o += vec3(1.0, 0.94, 0.82) * hb * smoothstep(0.8, 0.96, c) * (0.25 + 0.75 * max(0.0, -dot(n, d / r))) / (6.0 + r * r * 0.05) * smoothstep(75.0, 35.0, r);
  }
  if (uFlash.w > 0.0) {
    vec3 d = uFlash.xyz - w; float r2 = dot(d, d);
    o += uFlashC * uFlash.w * (0.3 + 0.7 * max(0.0, dot(n, d / sqrt(r2 + 0.01)))) / (1.5 + r2);
  }
  return o;
}`;

/**
 * The film look at the end of every shader here: three's ACES, then the grade the full game has in a pass of its own
 * (render/post.ts: an S-curve, a faint split tone, a little more colour). Replaces three's own chunk, so its materials
 * get it too. Call before any material is built.
 */
export function installGrade() {
  (THREE.ShaderChunk as Record<string, string>).tonemapping_fragment = /* glsl */ `
#if defined( TONE_MAPPING )
{
  vec3 tc = clamp(toneMapping(gl_FragColor.rgb), 0.0, 1.0);
  tc = mix(tc, tc * tc * (3.0 - 2.0 * tc), 0.36);
  float tl = dot(tc, vec3(0.2126, 0.7152, 0.0722));
  tc *= mix(vec3(0.985, 1.0, 1.03), vec3(1.025, 1.0, 0.975), smoothstep(0.15, 0.85, tl));
  gl_FragColor.rgb = clamp(mix(vec3(tl), tc, 1.15), 0.0, 1.0);
}
#endif`;
}
