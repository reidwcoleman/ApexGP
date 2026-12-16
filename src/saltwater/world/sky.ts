import * as THREE from 'three';
import { grab, drop, picture, inFrame, skyPack } from '../assets/grab';
import { shared } from '../render/kitMaterial';
import { LITE, L } from '../lite/lite';
import { CSM } from 'three/examples/jsm/csm/CSM.js';

// three's own lighting preamble, saved before the CSM addon swaps the chunk for its older copy
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_fragment_begin;
/**
 * the CSM addon's chunk predates the DFG lookup (material.dfg) and multi-scatter terms, which
 * zeroes every environment reflection: keep three's preamble and only take the addon's light loops
 */
function patchCsmChunk() {
  const csm = THREE.ShaderChunk.lights_fragment_begin;
  const key = 'IncidentLight directLight;';
  const a = LIGHTS_BEGIN.indexOf(key), b = csm.indexOf(key);
  if (a < 0 || b < 0 || csm === LIGHTS_BEGIN) return;
  (THREE.ShaderChunk as Record<string, string>).lights_fragment_begin = LIGHTS_BEGIN.slice(0, a) + csm.slice(b);
}

/**
 * Time of day from four photographed skies (Poly Haven CC0): a background dome that
 * crossfades between them, the matching PMREM environment for image-based light, and a sun
 * (directional light + shadows) placed where each photo's sun is. Fog takes the horizon.
 */

interface Preset {
  name: string;
  file: string;
  /** hour this look is centred on */
  hour: number;
  sun: THREE.Color;
  sunI: number;
  hemi: number;
  env: number;
  exposure: number;
  fog: THREE.Color;
  fogD: number;
  night: number;
  /** background brightness and cast; the light along the horizon (warmest towards the sun) */
  bg: number;
  tint: THREE.Color;
  glow: THREE.Color;
  glowK: number;
}

const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const PRESETS: Preset[] = [
  { name: 'day', file: 'kloofendal_48d_partly_cloudy_puresky.hdr', hour: 12.5, sun: C(1.0, 0.94, 0.83), sunI: 6.2, hemi: 0.08, env: 0.72, exposure: 0.86, fog: C(0.6, 0.73, 0.88), fogD: 0.00036, night: 0, bg: 1.12, tint: C(0.96, 1.0, 1.05), glow: C(0.5, 0.62, 0.75), glowK: 0.12 },
  { name: 'golden', file: 'qwantani_late_afternoon_puresky.hdr', hour: 17.0, sun: C(1.0, 0.66, 0.34), sunI: 6.4, hemi: 0.08, env: 0.74, exposure: 0.9, fog: C(0.93, 0.64, 0.42), fogD: 0.00052, night: 0.05, bg: 1.0, tint: C(1.12, 0.96, 0.82), glow: C(1.0, 0.5, 0.2), glowK: 0.85 },
  { name: 'dusk', file: 'qwantani_dusk_2_puresky.hdr', hour: 19.2, sun: C(1.0, 0.42, 0.3), sunI: 1.1, hemi: 0.2, env: 0.66, exposure: 1.12, fog: C(0.42, 0.22, 0.34), fogD: 0.0007, night: 0.7, bg: 0.72, tint: C(1.05, 0.82, 1.06), glow: C(1.0, 0.28, 0.3), glowK: 0.75 },
  { name: 'night', file: 'qwantani_moonrise_puresky.hdr', hour: 23.0, sun: C(0.5, 0.64, 1.0), sunI: 0.5, hemi: 0.6, env: 0.3, exposure: 1.18, fog: C(0.03, 0.028, 0.062), fogD: 0.00085, night: 1, bg: 0.075, tint: C(0.62, 0.78, 1.25), glow: C(0.16, 0.07, 0.17), glowK: 0.55 },
];
// the cycle: night (until 5) -> dusk-as-dawn (6.3) -> day -> golden -> dusk -> night
// az: where the sun (moon) should stand, as atan2(z, x) in the game (x east, z south): east 0,
// south pi/2, west pi. Each photo is turned so its sun lands there.
const KEYS: { hour: number; p: number; az: number }[] = [
  { hour: 0, p: 3, az: 0.5 }, { hour: 4.6, p: 3, az: 0.2 }, { hour: 6.3, p: 2, az: -0.15 }, { hour: 8.2, p: 0, az: 0.6 }, { hour: 15.0, p: 0, az: 2.0 },
  { hour: 17.0, p: 1, az: 2.75 }, { hour: 18.6, p: 1, az: 2.95 }, { hour: 19.6, p: 2, az: 3.05 }, { hour: 21.0, p: 3, az: 0.4 }, { hour: 24, p: 3, az: 0.5 },
];

const GLOW = new THREE.Color();
const domeVS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const domeFS = /* glsl */ `
uniform sampler2D tA;
uniform sampler2D tB;
uniform float uMix;
uniform float uBgA;
uniform float uBgB;
uniform float uRotA;
uniform float uRotB;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunDisc;
uniform vec3 uFog;
uniform vec3 uTintA, uTintB, uGlow;
uniform vec3 uPhotoA, uPhotoB;
varying vec3 vDir;
/** the photo without its own sun (there is one sun, drawn below, wherever the hour puts it) */
vec3 unsun(vec3 c, vec3 d, vec3 sun) {
  float s = smoothstep(0.93, 0.995, dot(d, sun));
  float l = max(c.r, max(c.g, c.b));
  return c * mix(1.0, min(1.0, 1.35 / max(l, 1e-3)), s);
}
vec2 equi(vec3 d, float rot) {
  float a = atan(d.z, d.x) + rot;
  // wrap: the rotation pushes u past 1, and a clamped photo smears its edge into a seam
  return vec2(fract(a * 0.15915494 + 0.5), asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 dd = vec3(d.x, max(d.y, 0.002), d.z);
  vec3 nd = normalize(dd);
  vec3 a = unsun(texture2D(tA, equi(nd, uRotA)).rgb, nd, uPhotoA) * uBgA * uTintA;
  vec3 b = unsun(texture2D(tB, equi(nd, uRotB)).rgb, nd, uPhotoB) * uBgB * uTintB;
  vec3 c = mix(a, b, uMix);
  // the horizon: haze lit by the sun, strongest under it
  vec2 hd = normalize(d.xz + 1e-5), hs = normalize(uSunDir.xz + 1e-5);
  float toward = 0.5 + 0.5 * dot(hd, hs);
  c += uGlow * exp(-max(d.y, 0.0) * 7.0) * (0.22 + 0.78 * toward * toward);
  // below the horizon: the haze colour
  c = mix(c, uFog, smoothstep(0.02, -0.08, d.y));
  // keep the photo's sun from blowing out, then add our own disc
  c = min(c, vec3(30.0));
  float s = dot(d, uSunDir);
  c += uSunCol * (smoothstep(0.99985, 0.99995, s) * 40.0 + pow(max(s, 0.0), 900.0) * 3.0 + pow(max(s, 0.0), 90.0) * 0.5 + pow(max(s, 0.0), 14.0) * 0.12) * uSunDisc;
  gl_FragColor = vec4(c, 1.0);
}`;

// the light renderer's dome: the photo read straight off the sphere's own map (no arctangents), drawn last, so only
// the sky you can see is worked out
const liteVS = /* glsl */ `
varying vec3 vDir;
varying vec2 vAt;
void main() {
  vDir = position / 4000.0;
  vAt = vec2(1.0 - uv.x, uv.y);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const liteFS = /* glsl */ `
uniform sampler2D tA, tB;
uniform float uMix, uBgA, uBgB, uRotA, uRotB, uSunDisc;
uniform vec3 uSunDir, uSunCol, uFog, uTintA, uTintB, uGlow, uPhotoA, uPhotoB;
varying vec3 vDir;
varying vec2 vAt;
vec3 unsun(vec3 c, vec3 d, vec3 sun) {
  float s = smoothstep(0.93, 0.995, dot(d, sun));
  return c * mix(1.0, min(1.0, 1.35 / max(max(c.r, max(c.g, c.b)), 1e-3)), s);
}
void main() {
  vec3 d = normalize(vDir);
  vec2 at = vec2(vAt.x, max(vAt.y, 0.501));
  vec3 c = unsun(texture2D(tA, at + vec2(uRotA * 0.15915494, 0.0)).rgb, d, uPhotoA) * uBgA * uTintA;
  if (uMix > 0.004) c = mix(c, unsun(texture2D(tB, at + vec2(uRotB * 0.15915494, 0.0)).rgb, d, uPhotoB) * uBgB * uTintB, uMix);
  float toward = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5));
  c += uGlow * exp(-max(d.y, 0.0) * 7.0) * (0.22 + 0.78 * toward * toward);
  c = mix(c, uFog, smoothstep(0.02, -0.08, d.y));
  float s = max(dot(d, uSunDir), 0.0);
  if (s > 0.6) c += uSunCol * (smoothstep(0.99985, 0.99995, s) * 40.0 + pow(s, 90.0) * 0.6 + pow(s, 14.0) * 0.12) * uSunDisc;
  gl_FragColor = vec4(min(c, vec3(30.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  hour = 16.2;
  /** game hours per real second */
  rate = 1 / 120;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly dome: THREE.Mesh;
  private textures: THREE.Texture[] = [];
  private envs: THREE.Texture[] = [];
  /** sky-only environments (for the water, which mirrors the sky, not the street) */
  private skyEnvs: THREE.Texture[] = [];
  /** materials that take the sky-only environment */
  readonly skyMirrors: { mat: THREE.MeshStandardMaterial; k: number }[] = [];
  private sunDirs: THREE.Vector3[] = [];
  /** (the light renderer) each sky's light: the sun's, from above, off the ground; and the colour overhead */
  private lights: { sun: THREE.Vector3; up: THREE.Vector3; down: THREE.Vector3; zenith: THREE.Vector3 }[] = [];
  private envIndex = -1;
  readonly uniforms = {
    tA: { value: null as THREE.Texture | null },
    tB: { value: null as THREE.Texture | null },
    uMix: { value: 0 },
    uBgA: { value: 1 },
    uBgB: { value: 1 },
    uRotA: { value: 0 },
    uRotB: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(1, 1, 1) },
    uSunDisc: { value: 1 },
    uFog: { value: new THREE.Color() },
    uTintA: { value: new THREE.Color() },
    uTintB: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uPhotoA: { value: new THREE.Vector3(0, 1, 0) },
    uPhotoB: { value: new THREE.Vector3(0, 1, 0) },
  };
  exposure = 1;
  night = 0;
  readonly sunDir = new THREE.Vector3(0.4, 0.8, 0.3);

  /** cascaded sun shadows: crisp near the camera, still there across the street and the block */
  csm: CSM | null = null;
  private csmMats = new WeakSet<THREE.Material>();
  private csmScanT = 0;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, camera?: THREE.PerspectiveCamera) {
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = !camera;
    const sh = this.sun.shadow;
    sh.mapSize.set(4096, 4096);
    const S = 110;
    sh.camera.left = -S;
    sh.camera.right = S;
    sh.camera.top = S;
    sh.camera.bottom = -S;
    sh.camera.near = 1;
    sh.camera.far = 900;
    sh.bias = -0.00025;
    sh.normalBias = 0.04;
    if (camera) {
      this.csm = new CSM({
        camera,
        parent: scene,
        cascades: 3,
        maxFar: 450,
        mode: 'practical',
        shadowMapSize: 2048,
        lightDirection: new THREE.Vector3(-0.4, -0.8, -0.3).normalize(),
        lightIntensity: 3,
        lightNear: 1,
        lightFar: 1400,
        lightMargin: 220,
        shadowBias: -0.00012,
      });
      this.csm.fade = true;
      patchCsmChunk();
      // far cascades have metre-sized texels: push their lookups off the surface further
      this.csm.lights.forEach((l, i) => (l.shadow.normalBias = [0.04, 0.12, 0.35][i] ?? 0.35));
      farShadowCam = this.csm.lights[this.csm.lights.length - 1].shadow.camera;
    } else if (!LITE) scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x6b5a48, 0.3);
    if (!LITE) scene.add(this.hemi);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 48, 24),
      new THREE.ShaderMaterial({ vertexShader: LITE ? liteVS : domeVS, fragmentShader: LITE ? liteFS : domeFS, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = LITE ? 20 : -10;
    scene.add(this.dome);
    scene.fog = new THREE.FogExp2(0x9fb0c0, 0.0006);
  }

  /** the skies this hour needs first; the others come in behind the game (`rest`) */
  async load() {
    const [a, b] = this.blend(this.hour);
    await Promise.all([...new Set([a, b])].map((i) => this.loadPreset(i)));
    this.update(0);
  }
  async rest() {
    for (let i = 0; i < PRESETS.length; i++) if (!this.textures[i]) await this.loadPreset(i);
  }

  private async loadPreset(i: number) {
    const p = PRESETS[i];
    const name = skyPack(p.file);
    const f = await grab(name);
    const h = f.header as unknown as SkyHeader;
    const pic = await picture(f, h.pic, true);
    await inFrame();
    const sky = new THREE.Vector3().fromArray(h.dir).normalize();
    // the game's sun on the pavement, in the environment's units
    const sunE = (p.sunI * Math.max(0.15, sky.y)) / Math.max(p.env, 0.05);
    const gainBytes = f.bytes(h.gain);
    if (LITE) {
      // the picture for the dome, and the light it gives as three colours: no light maps to build
      const { photo } = unpackSky(this.renderer, h, pic, new Uint16Array(gainBytes.slice().buffer), sunE, p.sun, true);
      const c = [p.sun.r, p.sun.g, p.sun.b], k = p.env / Math.PI, hk = p.hemi / Math.PI;
      const open = h.irr.map((v, i) => Math.max(0, v - h.sun[i] * Math.max(0, sky.y)));
      const al = [0.24, 0.21, 0.17];
      this.lights[i] = {
        sun: new THREE.Vector3(...c.map((v, i) => (v * p.sunI) / Math.PI + h.sun[i] * k * 0.35)),
        // (a little over: what the full game gets from light bouncing between the buildings)
        up: new THREE.Vector3(...open.map((v, i) => v * k * 1.5 + [0.52, 0.66, 1][i] * hk)),
        down: new THREE.Vector3(...open.map((v, i) => al[i] * (v + sunE * c[i]) * k * 1.3 + [0.15, 0.1, 0.065][i] * hk)),
        zenith: new THREE.Vector3(...open.map((v, i) => (v / Math.PI) * p.env * [p.tint.r, p.tint.g, p.tint.b][i])),
      };
      this.sunDirs[i] = sky;
      this.textures[i] = photo.texture;
      drop(name);
      return;
    }
    const { photo, street, open } = unpackSky(this.renderer, h, pic, new Uint16Array(gainBytes.slice().buffer), sunE, p.sun);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.envs[i] = pm.fromEquirectangular(street.texture).texture;
    this.skyEnvs[i] = pm.fromEquirectangular(open.texture).texture;
    pm.dispose();
    street.dispose();
    open.dispose();
    this.sunDirs[i] = sky;
    this.textures[i] = photo.texture;
    drop(name);
  }

  /** the look at an hour: two presets and the mix between them */
  private blend(h: number): [number, number, number, number, number, number] {
    for (let i = 0; i + 1 < KEYS.length; i++) {
      const a = KEYS[i], b = KEYS[i + 1];
      if (h >= a.hour && h <= b.hour) {
        const t = (h - a.hour) / Math.max(1e-6, b.hour - a.hour);
        const s = t * t * (3 - 2 * t);
        // the sun's azimuth moves continuously; each photo keeps the azimuth of its key
        return [a.p, b.p, a.p === b.p ? 0 : s, a.az + (b.az - a.az) * t, a.az, b.az];
      }
    }
    return [3, 3, 0, 0.5, 0.5, 0.5];
  }

  private csmFrame = 0;
  update(dt: number, focus?: THREE.Vector3) {
    this.hour = (this.hour + dt * this.rate) % 24;
    let [ia, ib, t, az, azA, azB] = this.blend(this.hour);
    // (a sky still on its way: hold the one there is)
    if (!this.textures[ia] && !this.textures[ib]) {
      const any = this.textures.findIndex((x) => !!x);
      if (any < 0) return;
      ia = ib = any;
      t = 0;
    } else if (!this.textures[ia]) {
      ia = ib;
      azA = azB;
    } else if (!this.textures[ib]) {
      ib = ia;
      azB = azA;
    }
    const A = PRESETS[ia], B = PRESETS[ib];
    const u = this.uniforms;
    u.tA.value = this.textures[ia];
    u.tB.value = this.textures[ib];
    u.uMix.value = t;
    u.uBgA.value = A.bg;
    u.uBgB.value = B.bg;
    // sun: from the photos (east-west turned so the sun sets over the bay to the west)
    const sa = this.sunDirs[ia], sb = this.sunDirs[ib];
    const phiA = Math.atan2(sa.z, sa.x), phiB = Math.atan2(sb.z, sb.x);
    // (both photos turn with the sun: a degree every few seconds, like drifting cloud)
    u.uRotA.value = phiA - az;
    u.uRotB.value = phiB - az;
    void azA;
    void azB;
    u.uPhotoA.value.set(Math.cos(az) * Math.hypot(sa.x, sa.z), sa.y, Math.sin(az) * Math.hypot(sa.x, sa.z));
    u.uPhotoB.value.set(Math.cos(az) * Math.hypot(sb.x, sb.z), sb.y, Math.sin(az) * Math.hypot(sb.x, sb.z));
    u.uTintA.value.copy(A.tint);
    u.uTintB.value.copy(B.tint);
    u.uGlow.value.copy(A.glow).multiplyScalar(A.glowK * (1 - t)).add(GLOW.copy(B.glow).multiplyScalar(B.glowK * t));
    const el = Math.max(0.06, Math.asin(sa.y) * (1 - t) + Math.asin(sb.y) * t);
    this.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    u.uSunDir.value.copy(this.sunDir);
    u.uSunCol.value.copy(A.sun).lerp(B.sun, t);
    u.uSunDisc.value = 1 - (A.night * (1 - t) + B.night * t);
    const fog = A.fog.clone().lerp(B.fog, t);
    u.uFog.value.copy(fog);
    (this.scene.fog as THREE.FogExp2).color.copy(fog);
    (this.scene.fog as THREE.FogExp2).density = A.fogD + (B.fogD - A.fogD) * t;
    this.sun.color.copy(A.sun).lerp(B.sun, t);
    this.sun.intensity = A.sunI + (B.sunI - A.sunI) * t;
    if (this.csm) {
      this.csm.lightDirection.copy(this.sunDir).negate();
      for (const l of this.csm.lights) {
        l.color.copy(this.sun.color);
        l.intensity = this.sun.intensity;
      }
      this.csm.update();
      // (perf) the near cascade is drawn every frame, the middle one every second frame and the far one every
      // fourth, never on the same frame: the three were ~520 draws a frame, most of the frame's. A cascade
      // not drawn keeps its map and the matrix it was drawn with, so its shadows stay where they belong;
      // something moving in the far ones is a frame or three behind, metres from the camera
      const n = ++this.csmFrame;
      this.csm.lights.forEach((l, i) => {
        l.shadow.autoUpdate = false;
        l.shadow.needsUpdate = n < 4 || i === 0 || (i === 1 && n % 2 === 1) || (i >= 2 && n % 4 === 2);
      });
      // every material in the scene takes the cascades (people and cars arrive later)
      this.csmScanT -= dt;
      if (this.csmScanT <= 0) {
        this.csmScanT = 0.5;
        this.prime();
      }
    }
    // shade is lit by what is round it: the open sky from above, the sunlit street from below
    const low = 1 - THREE.MathUtils.smoothstep(this.sunDir.y, 0.15, 0.7), dayK = 1 - (A.night * (1 - t) + B.night * t);
    this.hemi.color.setRGB(0.5 + 0.12 * low, 0.68, 1.0);
    this.hemi.groundColor.copy(this.sun.color).multiplyScalar(0.5);
    this.hemi.intensity = A.hemi + (B.hemi - A.hemi) * t + dayK * (0.3 + 0.75 * low);
    this.exposure = A.exposure + (B.exposure - A.exposure) * t;
    this.night = A.night + (B.night - A.night) * t;
    shared.uNight.value = this.night;
    if (LITE) {
      const a = this.lights[ia], b = this.lights[ib];
      L.uSunDir.value.copy(this.sunDir);
      L.uSun.value.lerpVectors(a.sun, b.sun, t);
      L.uUp.value.lerpVectors(a.up, b.up, t);
      L.uDown.value.lerpVectors(a.down, b.down, t);
      L.uZenith.value.lerpVectors(a.zenith, b.zenith, t);
      L.uHaze.value.copy(fog);
      L.uHazeD.value = (this.scene.fog as THREE.FogExp2).density;
      return;
    }
    // environment: the nearer preset's PMREM
    const ei = t < 0.5 ? ia : ib;
    if (ei !== this.envIndex) {
      this.envIndex = ei;
      this.scene.environment = this.envs[ei];
    }
    // turn the environment light with its photo (three rotates the lookup by this euler)
    this.scene.environmentRotation.y = ei === ia ? u.uRotA.value : u.uRotB.value;
    this.scene.environmentIntensity = A.env + (B.env - A.env) * t;
    for (const m of this.skyMirrors) {
      if (m.mat.envMap !== this.skyEnvs[ei]) {
        m.mat.envMap = this.skyEnvs[ei];
        m.mat.needsUpdate = true;
      }
      m.mat.envMapRotation.y = this.scene.environmentRotation.y;
      m.mat.envMapIntensity = m.k * this.scene.environmentIntensity;
    }
    // shadow camera follows the focus, snapped to texels to stop shimmering
    if (focus && !this.csm) {
      const S = this.sun.shadow.camera.right * 2;
      const texel = S / this.sun.shadow.mapSize.x;
      const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
      this.sun.target.position.set(fx, 0, fz);
      this.sun.position.set(fx + this.sunDir.x * 400, this.sunDir.y * 400, fz + this.sunDir.z * 400);
      this.sun.target.updateMatrixWorld();
    }
  }

  private hazeSun = new THREE.Color();
  private hazeSky = new THREE.Color();
  /** the light in the air (render/post.ts): thicker and warmer with the sun low, thin and blue at noon */
  haze(pipe: { air(dir: THREE.Vector3, sun: THREE.Color, sky: THREE.Color, thick: number): void }) {
    const low = 1 - THREE.MathUtils.smoothstep(this.sunDir.y, 0.1, 0.75), day = 1 - this.night;
    this.hazeSun.copy(this.sun.color).multiplyScalar(this.sun.intensity * (0.16 + 0.2 * low) * day);
    this.hazeSky.copy((this.scene.fog as THREE.FogExp2).color).multiplyScalar(0.72 + 0.18 * day);
    pipe.air(this.sunDir, this.hazeSun, this.hazeSky, 0.00042 + 0.00075 * low * day + 0.0003 * this.night);
  }

  /** give everything in the scene its shadow cascades now (before the shaders are compiled, not after) */
  prime(root: THREE.Object3D = this.scene) {
    if (!this.csm) return;
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (m) for (const mm of Array.isArray(m) ? m : [m]) this.withCsm(mm);
    });
  }

  /** chain the CSM shader hook after the material's own */
  withCsm(m: THREE.Material) {
    if (!this.csm || this.csmMats.has(m) || m.userData.noCsm) return;
    if (!(m instanceof THREE.MeshStandardMaterial) && !(m instanceof THREE.MeshPhysicalMaterial)) return;
    this.csmMats.add(m);
    const prev = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey.bind(m);
    this.csm.setupMaterial(m);
    const csmHook = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      csmHook.call(m, sh, r);
    };
    m.customProgramCacheKey = () => prevKey() + '|csm';
    m.needsUpdate = true;
  }

  get hourLabel() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}

interface SkyHeader {
  w: number;
  h: number;
  gw: number;
  gh: number;
  pic: [number, number];
  gain: [number, number];
  /** towards the sun; the light on level ground; the sun's own energy above what the picture keeps */
  dir: number[];
  irr: number[];
  sun: number[];
}

/**
 * A packed sky back to HDR, on the GPU: the 8-bit picture times its small HDR map, dithered so the gradients don't
 * band. Three versions: the photo (the dome), and for the image-based light the photo with its sun put back, over
 * the open sky alone and over a sunlit street: the photos are sky only (the lower half is stretched horizon), so
 * for the street radiance = albedo * irradiance / pi from that sky's own upper hemisphere, and shaded walls get warm
 * bounce from the pavement rather than blue from below.
 */
function unpackSky(r: THREE.WebGLRenderer, h: SkyHeader, pic: ImageBitmap, gain: Uint16Array<ArrayBuffer>, sunE: number, sunC: THREE.Color, only = false) {
  const tPic = new THREE.Texture(pic as unknown as HTMLImageElement);
  tPic.flipY = false;
  tPic.generateMipmaps = false;
  tPic.minFilter = tPic.magFilter = THREE.LinearFilter;
  tPic.needsUpdate = true;
  const tGain = new THREE.DataTexture(gain, h.gw, h.gh, THREE.RGBAFormat, THREE.HalfFloatType);
  tGain.minFilter = tGain.magFilter = THREE.LinearFilter;
  tGain.wrapS = THREE.RepeatWrapping;
  tGain.needsUpdate = true;
  // warm concrete / asphalt / sand mix
  const ground = new THREE.Vector3(...[0.24, 0.21, 0.17].map((al, c) => (al * (h.irr[c] + sunE * [sunC.r, sunC.g, sunC.b][c])) / Math.PI));
  const mat = new THREE.ShaderMaterial({
    uniforms: { tPic: { value: tPic }, tGain: { value: tGain }, uGround: { value: ground }, uDir: { value: new THREE.Vector3().fromArray(h.dir) }, uSun: { value: new THREE.Vector3().fromArray(h.sun) }, uMode: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
varying vec2 vUv;
uniform sampler2D tPic, tGain;
uniform vec3 uGround, uDir, uSun;
uniform int uMode;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = texture2D(tPic, vUv).rgb;
  c = max(c + (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 17.3) - 1.0) / 255.0, 0.0);
  c = c * c * texture2D(tGain, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  if (uMode > 0) {
    float phi = (vUv.x - 0.5) * 6.2831853, th = (vUv.y - 0.5) * 3.14159265;
    vec3 d = vec3(cos(phi) * cos(th), sin(th), sin(phi) * cos(th));
    // the sun: its energy over a disc a couple of degrees wide (solid angle 2 pi (1 - cos r))
    float edge = cos(0.02);
    if (dot(d, uDir) > edge) c += uSun / (6.2831853 * (1.0 - edge));
    if (uMode == 1) c = mix(c, uGround, smoothstep(-0.004, 0.03, 0.5 - vUv.y));
  }
  gl_FragColor = vec4(c, 1.0);
}`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const cam = new THREE.Camera();
  const scene = new THREE.Scene();
  scene.add(quad);
  const was = r.getRenderTarget();
  const draw = (mode: number, w: number, hh: number) => {
    const rt = new THREE.WebGLRenderTarget(w, hh, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, wrapS: only ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping });
    rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    mat.uniforms.uMode.value = mode;
    r.setRenderTarget(rt);
    r.render(scene, cam);
    return rt;
  };
  const photo = draw(0, h.w, h.h);
  const out = only ? { photo, street: photo, open: photo } : { photo, street: draw(1, h.w, h.h), open: draw(2, h.w, h.h) };
  r.setRenderTarget(was);
  tPic.dispose();
  pic.close();
  tGain.dispose();
  quad.geometry.dispose();
  mat.dispose();
  return out;
}

/** the farthest shadow cascade's camera: small things (props, cars, people) skip it */
let farShadowCam: THREE.Camera | null = null;
export const isFarShadow = (c: THREE.Camera) => c === farShadowCam;
const SKIP = Symbol('skipFar');
/** keep an object (and everything under it) out of the far shadow cascade: a few pixels there,
 * and drawn again for each cascade otherwise */
export function noFarShadow(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh & { [SKIP]?: number };
    if (!(m as THREE.Mesh).isMesh || m.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow) return;
    m.onBeforeShadow = (_r, _s, _c, sc, geo) => {
      if (sc !== farShadowCam) return;
      const im = m as unknown as THREE.InstancedMesh;
      if (im.isInstancedMesh) {
        m[SKIP] = im.count;
        im.count = 0;
      } else {
        m[SKIP] = geo.drawRange.count;
        geo.drawRange.count = 0;
      }
    };
    m.onAfterShadow = (_r, _s, _c, sc, geo) => {
      if (sc !== farShadowCam || m[SKIP] === undefined) return;
      const im = m as unknown as THREE.InstancedMesh;
      if (im.isInstancedMesh) im.count = m[SKIP]!;
      else geo.drawRange.count = m[SKIP]!;
      m[SKIP] = undefined;
    };
  });
}
