import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { shared } from '../render/kitMaterial';

/**
 * Time of day from four photographed skies (Poly Haven CC0): a background dome that
 * crossfades between them, the matching PMREM environment for image-based light, and a sun
 * (directional light + shadows) placed where each photo's sun is. Fog takes the horizon.
 */

const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'saltwater/sky/';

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
  /** background brightness */
  bg: number;
}

const PRESETS: Preset[] = [
  { name: 'day', file: 'kloofendal_48d_partly_cloudy_puresky.hdr', hour: 12.5, sun: new THREE.Color(1.0, 0.96, 0.9), sunI: 3.4, hemi: 0.35, env: 0.95, exposure: 1.0, fog: new THREE.Color(0.66, 0.74, 0.84), fogD: 0.00055, night: 0, bg: 1.0 },
  { name: 'golden', file: 'qwantani_late_afternoon_puresky.hdr', hour: 17.0, sun: new THREE.Color(1.0, 0.8, 0.58), sunI: 3.0, hemi: 0.3, env: 1.0, exposure: 1.05, fog: new THREE.Color(0.82, 0.72, 0.6), fogD: 0.0006, night: 0.05, bg: 1.0 },
  { name: 'dusk', file: 'qwantani_dusk_2_puresky.hdr', hour: 19.2, sun: new THREE.Color(1.0, 0.55, 0.35), sunI: 0.9, hemi: 0.12, env: 0.55, exposure: 1.15, fog: new THREE.Color(0.32, 0.24, 0.3), fogD: 0.0007, night: 0.7, bg: 0.8 },
  { name: 'night', file: 'qwantani_moonrise_puresky.hdr', hour: 23.0, sun: new THREE.Color(0.5, 0.62, 1.0), sunI: 0.22, hemi: 0.04, env: 0.12, exposure: 1.0, fog: new THREE.Color(0.025, 0.03, 0.055), fogD: 0.0009, night: 1, bg: 0.35 },
];
// the cycle: night (until 5) -> dusk-as-dawn (6.3) -> day -> golden -> dusk -> night
// az: where the sun (moon) should stand, as atan2(z, x) in the game (x east, z south): east 0,
// south pi/2, west pi. Each photo is turned so its sun lands there.
const KEYS: { hour: number; p: number; az: number }[] = [
  { hour: 0, p: 3, az: 0.5 }, { hour: 4.6, p: 3, az: 0.2 }, { hour: 6.3, p: 2, az: -0.15 }, { hour: 8.2, p: 0, az: 0.6 }, { hour: 15.0, p: 0, az: 2.0 },
  { hour: 17.0, p: 1, az: 2.75 }, { hour: 18.6, p: 1, az: 2.95 }, { hour: 19.6, p: 2, az: 3.05 }, { hour: 21.0, p: 3, az: 0.4 }, { hour: 24, p: 3, az: 0.5 },
];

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
varying vec3 vDir;
vec2 equi(vec3 d, float rot) {
  float a = atan(d.z, d.x) + rot;
  return vec2(a * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 dd = vec3(d.x, max(d.y, 0.002), d.z);
  vec3 a = texture2D(tA, equi(normalize(dd), uRotA)).rgb * uBgA;
  vec3 b = texture2D(tB, equi(normalize(dd), uRotB)).rgb * uBgB;
  vec3 c = mix(a, b, uMix);
  // below the horizon: the haze colour
  c = mix(c, uFog, smoothstep(0.02, -0.08, d.y));
  // keep the photo's sun from blowing out, then add our own disc
  c = min(c, vec3(30.0));
  float s = dot(d, uSunDir);
  c += uSunCol * (smoothstep(0.99985, 0.99995, s) * 40.0 + pow(max(s, 0.0), 900.0) * 3.0) * uSunDisc;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Sky {
  hour = 16.2;
  /** game hours per real second */
  rate = 1 / 120;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly dome: THREE.Mesh;
  private textures: THREE.DataTexture[] = [];
  private envs: THREE.Texture[] = [];
  private sunDirs: THREE.Vector3[] = [];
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
  };
  exposure = 1;
  night = 0;
  readonly sunDir = new THREE.Vector3(0.4, 0.8, 0.3);

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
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
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x6b5a48, 0.3);
    scene.add(this.hemi);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 48, 24),
      new THREE.ShaderMaterial({ vertexShader: domeVS, fragmentShader: domeFS, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);
    scene.fog = new THREE.FogExp2(0x9fb0c0, 0.0006);
  }

  async load(onProgress?: (f: number) => void) {
    const loader = new HDRLoader();
    loader.setDataType(THREE.HalfFloatType);
    const pm = new THREE.PMREMGenerator(this.renderer);
    let done = 0;
    for (const p of PRESETS) {
      const t = await loader.loadAsync(BASE + p.file);
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      this.textures.push(t);
      this.sunDirs.push(findSun(t));
      this.envs.push(pm.fromEquirectangular(t).texture);
      done++;
      onProgress?.(done / PRESETS.length);
    }
    pm.dispose();
    this.update(0);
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

  update(dt: number, focus?: THREE.Vector3) {
    this.hour = (this.hour + dt * this.rate) % 24;
    const [ia, ib, t, az, azA, azB] = this.blend(this.hour);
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
    u.uRotA.value = phiA - azA;
    u.uRotB.value = phiB - azB;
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
    this.hemi.intensity = A.hemi + (B.hemi - A.hemi) * t;
    this.exposure = A.exposure + (B.exposure - A.exposure) * t;
    this.night = A.night + (B.night - A.night) * t;
    shared.uNight.value = this.night;
    // environment: the nearer preset's PMREM
    const ei = t < 0.5 ? ia : ib;
    if (ei !== this.envIndex) {
      this.envIndex = ei;
      this.scene.environment = this.envs[ei];
    }
    // turn the environment light with its photo (three rotates the lookup by this euler)
    this.scene.environmentRotation.y = ei === ia ? u.uRotA.value : u.uRotB.value;
    this.scene.environmentIntensity = A.env + (B.env - A.env) * t;
    // shadow camera follows the focus, snapped to texels to stop shimmering
    if (focus) {
      const S = this.sun.shadow.camera.right * 2;
      const texel = S / this.sun.shadow.mapSize.x;
      const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
      this.sun.target.position.set(fx, 0, fz);
      this.sun.position.set(fx + this.sunDir.x * 400, this.sunDir.y * 400, fz + this.sunDir.z * 400);
      this.sun.target.updateMatrixWorld();
    }
  }

  get hourLabel() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}

/** the direction of the brightest region of an equirect HDR (its sun) */
function findSun(t: THREE.DataTexture): THREE.Vector3 {
  const { width: W, height: H, data } = t.image as { width: number; height: number; data: Uint16Array | Float32Array };
  const half = data instanceof Uint16Array;
  const f = (i: number) => (half ? THREE.DataUtils.fromHalfFloat((data as Uint16Array)[i]) : (data as Float32Array)[i]);
  let best = -1, bx = 0, by = 0;
  const step = 2;
  for (let y = 0; y < H / 2; y += step)
    for (let x = 0; x < W; x += step) {
      const i = (y * W + x) * 4;
      const l = f(i) * 0.2126 + f(i + 1) * 0.7152 + f(i + 2) * 0.0722;
      if (l > best) {
        best = l;
        bx = x;
        by = y;
      }
    }
  const u = (bx + 0.5) / W;
  const v = 1 - (by + 0.5) / H;
  const phi = (u - 0.5) * Math.PI * 2;
  const theta = (v - 0.5) * Math.PI;
  return new THREE.Vector3(Math.cos(phi) * Math.cos(theta), Math.sin(theta), Math.sin(phi) * Math.cos(theta)).normalize();
}
