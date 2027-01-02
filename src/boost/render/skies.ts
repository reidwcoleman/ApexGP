import * as THREE from 'three';
import type { MapLook, TimeLook } from './looks.ts';

/**
 * The photographed skies: Poly Haven's pure skies (CC0; tools/boost/skies.py packs them), one for each
 * kind of light there is out of doors. A sky lights everything under it: the dome, the image light, the
 * colour of the haze and how high the sun stands all come from the same photograph, so they agree.
 * The city, the sea floor and the night keep their own drawn skies (stage.ts).
 */

export type SkyId = 'day' | 'keys' | 'morning' | 'sunset' | 'gold' | 'cloudy' | 'rain' | 'snow';
type C3 = [number, number, number];

/** measured from each photograph (tools/boost/skies.py): where the sun is in it (degrees up, degrees across the
 * picture), its brightest stored value and the colours low down and overhead, against the whole sky's mean */
const SHOT: Record<SkyId, { el: number; az: number; top: number; hor: C3; zen: C3 }> = {
  day: { el: 47.9, az: 214.2, top: 6.18, hor: [0.94, 1.011, 1.231], zen: [0.99, 1.088, 1.418] },
  keys: { el: 28.3, az: 215.0, top: 8.27, hor: [1.538, 1.951, 2.46], zen: [0.12, 0.219, 0.513] },
  morning: { el: 12.8, az: 229.5, top: 7.45, hor: [1.179, 1.531, 1.798], zen: [0.302, 0.343, 0.489] },
  sunset: { el: 2.3, az: 217.5, top: 13.46, hor: [1.429, 0.962, 0.695], zen: [0.568, 0.62, 0.973] },
  gold: { el: 7.6, az: 216.0, top: 6.17, hor: [0.926, 0.974, 0.826], zen: [0.245, 0.473, 0.704] },
  cloudy: { el: 23.0, az: 209.6, top: 3.7, hor: [0.541, 0.575, 0.646], zen: [0.765, 0.878, 1.098] },
  rain: { el: 34.6, az: 168.8, top: 3.07, hor: [0.631, 0.589, 0.547], zen: [1.451, 1.44, 1.452] },
  snow: { el: 46.8, az: 225.0, top: 6.56, hor: [0.553, 0.611, 0.729], zen: [1.053, 1.075, 1.158] },
};

/** which sky, and how bright (the whole sky's mean, as the scene's light) */
export interface SkyPick { id: SkyId; gain: C3; dye?: boolean }

/** the photograph over an arena in a light, if there is one for it */
export function skyFor(t: TimeLook, map: MapLook): SkyPick | null {
  if (map.city || map.place || t.id === 'night') return null;
  const wx = t.wx ?? 'clear';
  const dusk = t.id === 'sunset', dawn = t.id === 'morning';
  // (under cloud, the time of day is only in how bright it is and a little warmth)
  const warm: C3 = dusk ? [1.12, 0.92, 0.86] : dawn ? [1.05, 0.99, 0.95] : [1, 1, 1];
  const g = (k: number, c: C3 = [1, 1, 1]): C3 => [k * c[0], k * c[1], k * c[2]];
  const dim = dusk ? 0.62 : dawn ? 0.86 : 1;
  if (wx === 'cloudy') return { id: 'cloudy', gain: g(0.66 * dim, warm) };
  if (wx === 'rain') return { id: 'rain', gain: g(0.44 * dim, [warm[0] * 0.97, warm[1], warm[2] * 1.06]) };
  if (wx === 'storm') return { id: 'rain', gain: g(0.19 * dim, [0.9, 0.98, 1.14]) };
  if (wx === 'snow' || wx === 'blizzard') return dusk ? { id: 'sunset', gain: g(0.5) } : { id: 'snow', gain: g(0.6 * dim, warm) };
  if (map.id === 'temple') return { id: 'sunset', gain: [0.34, 0.34, 0.34], dye: true };
  if (dusk) return map.id === 'miami' ? { id: 'sunset', gain: g(0.34) } : { id: 'gold', gain: g(0.27, [1.1, 0.98, 0.94]) };
  if (dawn) return { id: 'morning', gain: g(0.4) };
  // (the Keys under fair-weather cloud too: a bare sky left half the picture empty)
  return { id: 'day', gain: map.id === 'coliseum' ? g(0.52, [0.84, 1.0, 1.12]) : map.id === 'miami' ? g(0.52, [0.97, 1, 1.05]) : g(0.5) };
}

const mix = (a: C3, b: C3, k: number): C3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** a light made to agree with the photograph over it: the haze takes the sky's own colour low down, what glass and
 * paint reflect takes the colour overhead */
export function underSky(t: TimeLook, map: MapLook): TimeLook {
  const p = skyFor(t, map);
  // (the temple's air is its own colour, and its sky is tinted to it)
  if (p && map.id === 'temple') return { ...t, sky: p };
  if (!p) return { ...t, sky: undefined };
  const s = SHOT[p.id];
  const by = (c: C3): C3 => [c[0] * p.gain[0], c[1] * p.gain[1], c[2] * p.gain[2]];
  // (thick air has its own colour: fog, a blizzard and rain keep most of theirs)
  const k = t.wx === 'fog' || t.wx === 'blizzard' ? 0.1 : t.wx === 'rain' || t.wx === 'storm' ? 0.45 : 0.75;
  // (no sky's horizon is so bright that the far trees turn white in it)
  const hor = by(s.hor).map((v) => Math.min(v, 0.92)) as C3;
  return { ...t, sky: p, horizon: mix(t.horizon, hor, k), fog: mix(t.fog, hor, k), zenith: mix(t.zenith, by(s.zen), k) };
}

/** what the sky's shader reads (stage.ts puts these in with its own) */
export const PHOTO_U = {
  tPhoto: { value: null as THREE.Texture | null },
  /** 1 with a photograph up, 0 under a drawn sky, between the two as one gives way to the other */
  uPhoto: { value: 0 },
  uPhotoGain: { value: new THREE.Vector3(1, 1, 1) },
  /** 1: its colours are the temple's (dyed, below) */
  uPhotoDye: { value: 0 },
  /** where the sun is in the picture (turns, radians up) and in the game (turns, radians up) */
  uPhotoSun: { value: new THREE.Vector4() },
  /** a second photograph, and how far over to it the sky has gone (see daylight.ts) */
  tPhoto2: { value: null as THREE.Texture | null },
  uPhotoGain2: { value: new THREE.Vector3(1, 1, 1) },
  uPhotoSun2: { value: new THREE.Vector4() },
  uPhotoMix: { value: 0 },
  /** how far the cloud drifts */
  uPhotoWind: { value: 0 },
};

/** Mist Temple's air: violet, going to coral toward the sun (v where you look, s the sun) */
export const MIST_GLSL = /* glsl */ `
vec3 mistIn(vec3 v, vec3 s){
  float k = clamp(dot(normalize(vec3(v.x, 0.0, v.z) + 1e-4), normalize(vec3(s.x, 0.0, s.z))) * 0.5 + 0.5, 0.0, 1.0);
  return mix(vec3(0.13, 0.095, 0.34), vec3(0.52, 0.17, 0.35), k * k * k) + vec3(0.12, 0.035, 0.03) * pow(k, 24.0);
}`;
/** a sky's clouds kept and its colours changed for the temple's: plum, rose and coral by how bright they are, duller
 * away from the sun, going down into the mist */
export const DYE_GLSL = /* glsl */ `
uniform float uPhotoDye;
vec3 dyed(vec3 c, vec3 d, vec4 sun){
  float turn = sun.z;
  float l = dot(c, vec3(0.35, 0.45, 0.2));
  vec3 s = vec3(cos(turn * 6.2831853), 0.0, sin(turn * 6.2831853));
  float k = clamp(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), s) * 0.5 + 0.5, 0.0, 1.0);
  vec3 q = mix(vec3(0.15, 0.07, 0.19), vec3(0.43, 0.13, 0.235), smoothstep(0.07, 0.36, l));
  q = mix(q, vec3(0.62, 0.19, 0.285), smoothstep(0.3, 1.0, l));
  q *= mix(vec3(0.62, 0.72, 1.05), vec3(1.0), smoothstep(0.05, 0.75, k)) * mix(vec3(1.0), vec3(0.66, 0.62, 0.9), smoothstep(0.2, 0.95, d.y));
  q = mix(mistIn(d, s) * 1.06, q, smoothstep(-0.01, 0.2, d.y));
  // (the sun itself: a clean pale disc a little above the cloud)
  float sd = dot(d, normalize(vec3(s.x, tan(sun.w), s.z)));
  q += vec3(0.4, 0.13, 0.12) * pow(max(sd, 0.0), 420.0);
  return mix(q, vec3(1.25, 1.0, 0.98), smoothstep(0.99896, 0.99912, sd) * smoothstep(-0.012, 0.006, d.y));
}`;

export const PHOTO_GLSL = MIST_GLSL + DYE_GLSL + /* glsl */ `
uniform sampler2D tPhoto, tPhoto2; uniform float uPhoto, uPhotoMix; uniform vec3 uPhotoGain, uPhotoGain2; uniform vec4 uPhotoSun, uPhotoSun2; uniform float uPhotoWind;
vec2 photoUv(vec3 d, vec4 sun){
  float e = asin(clamp(d.y, -0.069, 1.0));
  // (the picture stretched up or down until its sun stands where the game's does)
  e = e < sun.w ? e * sun.y / sun.w : sun.y + (e - sun.w) * (1.5708 - sun.y) / (1.5708 - sun.w);
  return vec2(atan(d.z, d.x) / 6.2831853 - sun.z + sun.x, 1.0 - (1.5708 - e) / 1.6406);
}
vec3 photoAt(vec3 d){
  vec3 c = vec3(0.0);
  if (uPhotoMix < 0.999) { c = texture2D(tPhoto, photoUv(d, uPhotoSun)).rgb; c *= c * uPhotoGain; }
  if (uPhotoMix > 0.001) { vec3 b = texture2D(tPhoto2, photoUv(d, uPhotoSun2)).rgb; c = mix(c, b * b * uPhotoGain2, uPhotoMix); }
  return uPhotoDye > 0.5 ? dyed(c, d, uPhotoSun) : c;
}
vec3 photoSky(vec3 d, float t){
  #ifndef BB_CUBE
  // the cloud rolls over: two looks at it, each carried along by the wind for a while and then faded out for the
  // other to start again (not round the sun, which stays where it is)
  float still = smoothstep(0.75, 0.97, dot(d, vec3(cos(uPhotoSun.z * 6.2831853) * cos(uPhotoSun.w), sin(uPhotoSun.w), sin(uPhotoSun.z * 6.2831853) * cos(uPhotoSun.w))));
  float k = uPhotoWind * smoothstep(0.02, 0.3, d.y);
  if (k > 0.0) {
    float a = fract(t / 90.0), b = fract(a + 0.5);
    vec3 w = vec3(0.86, 0.0, 0.5) * k * (d.y + 0.15) * (1.0 - still);
    return mix(photoAt(normalize(d + w * (b - 0.5))), photoAt(normalize(d + w * (a - 0.5))), 1.0 - abs(a * 2.0 - 1.0));
  }
  #endif
  return photoAt(d);
}`;

const kept = new Map<SkyId, Promise<THREE.Texture | null>>();
const ready = new Map<SkyId, THREE.Texture>();
/** a sky's picture: fetched the first time it's wanted */
export function fetchSky(id: SkyId): Promise<THREE.Texture | null> {
  let p = kept.get(id);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}boost/sky_${id}.webp`).then(
      (t) => {
        t.wrapS = THREE.RepeatWrapping;
        t.generateMipmaps = false;
        t.minFilter = t.magFilter = THREE.LinearFilter;
        ready.set(id, t);
        return t;
      },
      () => {
        // (no picture, no harm: the drawn sky stays up; asked for again next time)
        kept.delete(id);
        return null;
      },
    );
    kept.set(id, p);
  }
  return p;
}

/** put a light's photograph up if it's here (true), or take it down (false: the drawn sky shows) */
export function hangSky(t: TimeLook): boolean {
  const p = t.sky, tex = p && ready.get(p.id);
  PHOTO_U.uPhoto.value = tex ? 1 : 0;
  PHOTO_U.uPhotoMix.value = 0;
  if (!p || !tex) return false;
  const s = SHOT[p.id], k = s.top;
  PHOTO_U.tPhoto.value = tex;
  PHOTO_U.uPhotoDye.value = p.dye ? 1 : 0;
  PHOTO_U.uPhotoGain.value.set(p.gain[0] * k, p.gain[1] * k, p.gain[2] * k);
  const [x, y, z] = (t.sunAt ?? t.keyDir);
  // (an overcast sky's sun is nowhere in particular: the picture isn't stretched for it)
  const flat = p.id === 'cloudy' || p.id === 'rain' || p.id === 'snow';
  const el = (s.el * Math.PI) / 180;
  PHOTO_U.uPhotoSun.value.set(s.az / 360, el, Math.atan2(z, x) / (Math.PI * 2), flat ? el : Math.max(0.03, Math.asin(y)));
  PHOTO_U.uPhotoWind.value = t.wx === 'storm' ? 0.5 : t.wx === 'rain' ? 0.22 : t.wx === 'cloudy' ? 0.14 : 0.06;
  return true;
}

/** is a light's photograph here yet (true too for a light that has none) */
export const skyHere = (t: TimeLook): boolean => !t.sky || ready.has(t.sky.id);

/**
 * The sky on its way from one light to another: up to two photographs, or one and the drawn sky, each with its
 * share; the sun stands at `sun` in all of them, so there's only ever one of it.
 */
export function mixSky(parts: { look: TimeLook; w: number }[], sun: THREE.Vector3): void {
  const ids: { id: SkyId; w: number; g: C3 }[] = [];
  let drawn = 0;
  for (const { look, w } of parts) {
    if (w <= 0) continue;
    const p = look.sky;
    if (!p || !ready.has(p.id)) { drawn += w; continue; }
    let e = ids.find((q) => q.id === p.id);
    if (!e) ids.push((e = { id: p.id, w: 0, g: [0, 0, 0] }));
    e.w += w;
    for (let i = 0; i < 3; i++) e.g[i] += p.gain[i] * w;
  }
  const P = PHOTO_U, turn = Math.atan2(sun.z, sun.x) / (Math.PI * 2), up = Math.max(0.03, Math.asin(Math.max(-1, Math.min(1, sun.y))));
  const put = (e: { id: SkyId; w: number; g: C3 }, tex: { value: THREE.Texture | null }, gain: THREE.Vector3, at: THREE.Vector4) => {
    const s = SHOT[e.id], k = s.top / e.w, el = (s.el * Math.PI) / 180;
    tex.value = ready.get(e.id)!;
    gain.set(e.g[0] * k, e.g[1] * k, e.g[2] * k);
    at.set(s.az / 360, el, turn, e.id === 'cloudy' || e.id === 'rain' || e.id === 'snow' ? el : up);
  };
  const [a, b] = ids;
  if (a) put(a, P.tPhoto, P.uPhotoGain.value, P.uPhotoSun.value);
  if (b) put(b, P.tPhoto2, P.uPhotoGain2.value, P.uPhotoSun2.value);
  P.uPhotoMix.value = a && b ? b.w / (a.w + b.w) : 0;
  P.uPhotoDye.value = 0;
  const all = drawn + (a?.w ?? 0) + (b?.w ?? 0);
  P.uPhoto.value = all > 0 ? 1 - drawn / all : 0;
}
