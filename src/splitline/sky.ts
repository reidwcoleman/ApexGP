import * as THREE from 'three';

/**
 * Skies and light: real captured skies (Poly Haven HDRIs, CC0) converted into log-encoded WebP:
 * `<id>_sky.webp` (4096 wide, the upper 56 % of the sphere: the background) and `<id>_env.webp`
 * (1024 x 512, the whole sphere: image-based light and reflections). A value v (0..1) per channel
 * decodes to radiance (2^(v R) - 1) / K (skies.json). The same sky lights the cars, the road's sheen,
 * the fog and the trees, so everything sits in one light.
 */
export type TimeId = 'dusk' | 'night' | 'overcast' | 'golden';

export interface Look {
  sky: string;
  /** brightness of the sky (the HDRI is scaled so its median sky = this) */
  skyLevel: number;
  /** where the sun / bright patch sits: degrees right of straight ahead at the start */
  sunAz: number;
  sunI: number; sunTint: string;
  envI: number;
  exposure: number;
  fogD: number; fogTint: string;
  lamps: number; headlight: number; carLights: number; wet: number;
  grade: { sat: number; contrast: number; lift: [number, number, number]; gain: [number, number, number] };
  treeTint: string; groundCol: string; bloom: number;
}

export const LOOKS: Record<TimeId, Look> = {
  dusk: {
    sky: 'beach_parking', skyLevel: 0.55, sunAz: 14, sunI: 0.35, sunTint: '#ffd2a8', envI: 1.0,
    exposure: 1.25, fogD: 0.00105, fogTint: '#ffffff',
    lamps: 0.55, headlight: 0.5, carLights: 1, wet: 0.35,
    grade: { sat: 1.1, contrast: 1.08, lift: [0.004, 0.005, 0.012], gain: [1.03, 1.0, 0.97] },
    treeTint: '#7f8a6c', groundCol: '#5c6346', bloom: 1.05,
  },
  overcast: {
    sky: 'belfast_open_field', skyLevel: 1.1, sunAz: -30, sunI: 0.5, sunTint: '#fff4e6', envI: 1.0,
    exposure: 0.95, fogD: 0.0008, fogTint: '#ffffff',
    lamps: 0, headlight: 0, carLights: 0.4, wet: 0.08,
    grade: { sat: 1.12, contrast: 1.06, lift: [0, 0.002, 0.006], gain: [1.02, 1.0, 0.98] },
    treeTint: '#8f9c74', groundCol: '#6d7a4b', bloom: 0.6,
  },
  golden: {
    sky: 'kloppenheim_06', skyLevel: 0.9, sunAz: -18, sunI: 3.2, sunTint: '#ffbe85', envI: 0.9,
    exposure: 0.95, fogD: 0.0008, fogTint: '#ffe8d0',
    lamps: 0, headlight: 0, carLights: 0.8, wet: 0,
    grade: { sat: 1.08, contrast: 1.1, lift: [0.008, 0.004, 0.0], gain: [1.04, 1.0, 0.93] },
    treeTint: '#8a8c62', groundCol: '#7a7448', bloom: 1.0,
  },
  night: {
    sky: 'kloppenheim_02', skyLevel: 0.05, sunAz: 30, sunI: 0.04, sunTint: '#a8b8d8', envI: 1.0,
    exposure: 1.6, fogD: 0.0012, fogTint: '#ffffff',
    lamps: 1, headlight: 1, carLights: 1.4, wet: 0.55,
    grade: { sat: 1.0, contrast: 1.08, lift: [0.0, 0.003, 0.008], gain: [1.0, 0.98, 0.95] },
    treeTint: '#5d6656', groundCol: '#3a4030', bloom: 1.3,
  },
};

interface SkyMeta { K: number; R: number; horizon: number[]; sky: number; sunPix: number[]; sunLum: number; h: number }

export interface SkyLight {
  envTex: THREE.Texture;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  fog: THREE.Color;
  /** average upper-hemisphere radiance (lights the impostor trees) */
  ambient: THREE.Color;
}

const B = import.meta.env.BASE_URL;
let manifest: Record<string, SkyMeta> | null = null;
const imgCache = new Map<string, Promise<ImageBitmap>>();
const bitmap = (url: string) => {
  if (!imgCache.has(url)) imgCache.set(url, fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
  return imgCache.get(url)!;
};
const envCache = new Map<string, SkyLight>();

export class Sky {
  mesh: THREE.Mesh;
  u: { [k: string]: THREE.IUniform };
  private texCache = new Map<string, THREE.Texture>();
  constructor() {
    this.u = {
      uTex: { value: null }, uK: { value: 1 }, uR: { value: 12 }, uScale: { value: 1 }, uShift: { value: 0 }, uH: { value: 0.56 },
      uFog: { value: new THREE.Color() }, uHaze: { value: 0.35 }, uTime: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform float uK, uR, uScale, uShift, uH, uHaze; uniform vec3 uFog;
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float u = fract(atan(d.z, d.x) * 0.15915494 + 0.5 + uShift);
          float th = acos(clamp(d.y, -1.0, 1.0)) / 3.14159265;
          vec3 e = texture2D(uTex, vec2(u, 1.0 - min(th / uH, 0.999))).rgb;
          vec3 L = (exp2(e * uR) - 1.0) / uK * uScale;
          // the land in the photo, below its horizon, gives way to our own haze
          float below = smoothstep(0.0, -0.045, d.y);
          float near = 1.0 - smoothstep(0.0, 0.1, d.y);
          L = mix(L, uFog, clamp(below + near * uHaze, 0.0, 1.0));
          gl_FragColor = vec4(L, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  /** load and apply a look's sky; returns the light it casts */
  async load(look: Look, pmrem: THREE.PMREMGenerator): Promise<SkyLight> {
    if (!manifest) manifest = await (await fetch(`${B}splitline/sky/skies.json`)).json();
    const m = manifest![look.sky];
    const W = 4096;
    // turn the sky so its bright side sits look.sunAz degrees right of the road ahead
    const uSun = (m.sunPix[0] + 0.5) / W;
    const az = THREE.MathUtils.degToRad(look.sunAz);
    const uWant = Math.atan2(-Math.cos(az), Math.sin(az)) / (2 * Math.PI) + 0.5;
    const shift = uSun - uWant;
    const scale = look.skyLevel / m.sky;
    let tex = this.texCache.get(look.sky);
    if (!tex) {
      const skyBmp = await bitmap(`${B}splitline/sky/${look.sky}_sky.webp`);
      tex = new THREE.Texture(skyBmp);
      tex.colorSpace = THREE.NoColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.flipY = true;
      tex.needsUpdate = true;
      this.texCache.set(look.sky, tex);
    }
    this.u.uTex.value = tex;
    this.u.uK.value = m.K; this.u.uR.value = m.R; this.u.uScale.value = scale; this.u.uShift.value = shift; this.u.uH.value = m.h;
    const key = `${look.sky}|${scale}|${shift}|${look.sunTint}|${look.fogTint}`;
    let light = envCache.get(key);
    if (!light) {
      const envBmp = await bitmap(`${B}splitline/sky/${look.sky}_env.webp`);
      const ew = envBmp.width, eh = envBmp.height;
      const c = document.createElement('canvas'); c.width = ew; c.height = eh;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(envBmp, 0, 0);
      const px = g.getImageData(0, 0, ew, eh).data;
      const data = new Float32Array(ew * eh * 4);
      const off = Math.round(shift * ew);
      const lut = new Float32Array(256);
      for (let i = 0; i < 256; i++) lut[i] = ((Math.pow(2, (i / 255) * m.R) - 1) / m.K) * scale;
      const amb = new THREE.Color(0, 0, 0); let an = 0;
      for (let y = 0; y < eh; y++)
        for (let x = 0; x < ew; x++) {
          const sx = (((x + off) % ew) + ew) % ew;
          const si = (y * ew + sx) * 4, di = ((eh - 1 - y) * ew + x) * 4;
          data[di] = lut[px[si]]; data[di + 1] = lut[px[si + 1]]; data[di + 2] = lut[px[si + 2]]; data[di + 3] = 1;
          if (y < eh * 0.45 && (x & 7) === 0 && (y & 3) === 0) { amb.r += data[di]; amb.g += data[di + 1]; amb.b += data[di + 2]; an++; }
        }
      amb.multiplyScalar(1 / an);
      const dt = new THREE.DataTexture(data, ew, eh, THREE.RGBAFormat, THREE.FloatType);
      dt.mapping = THREE.EquirectangularReflectionMapping;
      dt.colorSpace = THREE.LinearSRGBColorSpace;
      dt.magFilter = THREE.LinearFilter; dt.minFilter = THREE.LinearFilter;
      dt.needsUpdate = true;
      const rt = pmrem.fromEquirectangular(dt);
      dt.dispose();
      const th = ((m.sunPix[1] + 0.5) / 2048) * Math.PI;
      const phi = ((m.sunPix[0] + 0.5) / W - shift - 0.5) * 2 * Math.PI;
      const sunDir = new THREE.Vector3(Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
      sunDir.y = Math.max(sunDir.y, 0.07);
      sunDir.normalize();
      const fog = new THREE.Color(m.horizon[0], m.horizon[1], m.horizon[2]).multiplyScalar(scale).multiply(new THREE.Color(look.fogTint));
      light = { envTex: rt.texture, sunDir, sunColor: new THREE.Color(look.sunTint), fog, ambient: amb };
      envCache.set(key, light);
    }
    this.u.uFog.value.copy(light.fog);
    return light;
  }
}
