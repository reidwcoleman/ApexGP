import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { shared } from '../render/kitMaterial';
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
  { name: 'day', file: 'kloofendal_48d_partly_cloudy_puresky.hdr', hour: 12.5, sun: new THREE.Color(1.0, 0.95, 0.86), sunI: 4.4, hemi: 0.1, env: 0.85, exposure: 0.8, fog: new THREE.Color(0.62, 0.71, 0.82), fogD: 0.00042, night: 0, bg: 1.0 },
  { name: 'golden', file: 'qwantani_late_afternoon_puresky.hdr', hour: 17.0, sun: new THREE.Color(1.0, 0.76, 0.5), sunI: 4.2, hemi: 0.08, env: 0.82, exposure: 0.84, fog: new THREE.Color(0.8, 0.68, 0.55), fogD: 0.00048, night: 0.05, bg: 1.0 },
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
  // wrap: the rotation pushes u past 1, and a clamped photo smears its edge into a seam
  return vec2(fract(a * 0.15915494 + 0.5), asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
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
  /** sky-only environments (for the water, which mirrors the sky, not the street) */
  private skyEnvs: THREE.Texture[] = [];
  /** materials that take the sky-only environment */
  readonly skyMirrors: { mat: THREE.MeshStandardMaterial; k: number }[] = [];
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
    } else scene.add(this.sun, this.sun.target);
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
      const sd = this.sunDirs[this.sunDirs.length - 1];
      // the game's sun on the pavement, in the environment's units
      const sunE = (p.sunI * Math.max(0.15, sd.y)) / Math.max(p.env, 0.05);
      this.envs.push(pm.fromEquirectangular(withGround(t, sunE, p.sun)).texture);
      this.skyEnvs.push(pm.fromEquirectangular(t).texture);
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

  private csmFrame = 0;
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
        this.scene.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
          if (!m) return;
          for (const mm of Array.isArray(m) ? m : [m]) this.withCsm(mm);
        });
      }
    }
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

/**
 * the sky photos are sky only (the lower half is stretched horizon): for image-based light, put a
 * sunlit street under it instead, radiance = albedo * irradiance / pi from that sky's own upper
 * hemisphere, so shaded walls get warm bounce from the pavement rather than blue from below
 */
function withGround(t: THREE.DataTexture, sunE = 0, sunC = new THREE.Color(1, 1, 1)): THREE.DataTexture {
  const img = t.image as { data: Uint16Array; width: number; height: number };
  const { width: W, height: H } = img;
  const src = img.data;
  const out = new Uint16Array(src);
  const f = THREE.DataUtils.fromHalfFloat, h = THREE.DataUtils.toHalfFloat;
  // irradiance on an upward-facing surface
  let er = 0, eg = 0, eb = 0;
  const dPhi = (2 * Math.PI) / W, dTh = Math.PI / H;
  for (let y = 0; y < H / 2; y++) {
    const th = ((y + 0.5) / H) * Math.PI; // from the zenith
    const w = Math.cos(th) * Math.sin(th) * dPhi * dTh;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      er += Math.min(f(src[i]), 2e4) * w;
      eg += Math.min(f(src[i + 1]), 2e4) * w;
      eb += Math.min(f(src[i + 2]), 2e4) * w;
    }
  }
  // warm concrete / asphalt / sand mix
  const alb = [0.24, 0.21, 0.17];
  const g = [(alb[0] * (er + sunE * sunC.r)) / Math.PI, (alb[1] * (eg + sunE * sunC.g)) / Math.PI, (alb[2] * (eb + sunE * sunC.b)) / Math.PI];
  for (let y = Math.floor(H / 2) - 2; y < H; y++) {
    // blend over the first few degrees below the horizon (the street opposite)
    const below = (y + 0.5) / H - 0.5;
    const k = THREE.MathUtils.smoothstep(below, -0.004, 0.03);
    if (k <= 0) continue;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = h(f(src[i + c]) * (1 - k) + g[c] * k);
    }
  }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = t.colorSpace;
  tex.flipY = t.flipY;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** the farthest shadow cascade's camera: small things (props, cars, people) skip it */
let farShadowCam: THREE.Camera | null = null;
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
