import * as THREE from 'three';
import { VisorEffect } from './weather';
import { N8AOPostPass } from 'n8ao';
import {
  EffectComposer, RenderPass, EffectPass, Effect, EffectAttribute, BloomEffect, ToneMappingEffect, ToneMappingMode,
  VignetteEffect, NoiseEffect, BlendFunction, ChromaticAberrationEffect, FXAAEffect,
} from 'postprocessing';

/**
 * The lens. A per-pixel camera motion blur (each pixel's world point reprojected into the last frame,
 * camera-relative so it holds 100 km down the road; traffic is blurred by its own motion, not the
 * road's, and the rider's own bike stays sharp), bloom for the lamps, then a film grade: the drained,
 * cool, low-key look of a phone filming a highway at dusk, grain and a soft vignette.
 */

const MB_FRAG = /* glsl */ `
uniform mat4 uInvProj; uniform mat4 uInvViewRot; uniform mat4 uPrevViewRotProj;
uniform vec3 uCamDelta; uniform float uScale; uniform float uNear; uniform float uNearDepth; uniform vec3 uGroundRel; uniform vec3 uGroundN;
uniform vec4 uCarA[MB_CARS]; uniform vec4 uCarB[MB_CARS]; uniform vec3 uCarD[MB_CARS]; uniform int uCars;
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 vp = uInvProj * clip; vp /= vp.w;
  float dist = -vp.z;
  if (depth >= 1.0) vp.xyz = normalize(vp.xyz) * 4000.0;   // the sky: only the camera's turning
  vec3 rel = (uInvViewRot * vec4(vp.xyz, 0.0)).xyz;      // world offset from the camera
  bool nearRoad = false;
  if (depth < 1.0 && dist < uNear) {
    // close to the eye: the rider's own bike (it moves with the eye, so it stays sharp) unless it lies
    // on the road's plane, which is the road rushing by under a leaned-over bike
    if (dot(rel - uGroundRel, uGroundN) > 0.1) { outputColor = inputColor; return; }
    nearRoad = true;
  }
  vec3 prevRel = rel + uCamDelta;                          // from last frame's camera
  if (depth < 1.0) {
    for (int i = 0; i < MB_CARS; i++) {
      if (i >= uCars) break;
      vec3 a = uCarA[i].xyz, b = uCarB[i].xyz;
      vec3 ab = b - a; float t = clamp(dot(rel - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
      if (length(rel - (a + ab * t)) < uCarA[i].w) { prevRel -= uCarD[i]; break; }
    }
  } else prevRel = rel;
  vec4 pc = uPrevViewRotProj * vec4(prevRel, 1.0);
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  vec2 vel = (uv - puv) * uScale;
  float len = length(vel);
  float maxL = 0.13;
  if (len > maxL) vel *= maxL / len;
  if (len < 0.0006) { outputColor = inputColor; return; }
  vec3 acc = inputColor.rgb; float w = 1.0;
  float jit = fract(sin(dot(uv * 913.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  for (int i = 1; i <= MB_TAPS; i++) {
    float t = (float(i) + jit) / float(MB_TAPS) - 0.5;
    vec2 suv = clamp(uv - vel * t, 0.001, 0.999);
    // never gather the rider's own bike into the world behind it
    if (!nearRoad && readDepth(suv) < uNearDepth) continue;
    acc += texture2D(inputBuffer, suv).rgb;
    w += 1.0;
  }
  outputColor = vec4(acc / w, inputColor.a);
}`;

/** an action camera's lens: barrel distortion (the centre magnified, the edges gathered in) and a little colour fringing toward the corners */
const LENS_FRAG = /* glsl */ `
uniform float uK, uCA, uAspect;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 d = uv - 0.5; d.x *= uAspect;
  float r2 = dot(d, d);
  float rc2 = 0.25 + 0.25 * uAspect * uAspect;
  vec2 dd = d * (1.0 + uK * r2) / (1.0 + uK * rc2);
  dd.x /= uAspect;
  float ca = uCA * r2;
  vec2 ur = clamp(dd * (1.0 - ca) + 0.5, 0.001, 0.999), ug = clamp(dd + 0.5, 0.001, 0.999), ub = clamp(dd * (1.0 + ca) + 0.5, 0.001, 0.999);
  outputColor = vec4(texture2D(inputBuffer, ur).r, texture2D(inputBuffer, ug).g, texture2D(inputBuffer, ub).b, inputColor.a);
}`;
export class LensEffect extends Effect {
  constructor() {
    super('Lens', LENS_FRAG, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map<string, THREE.Uniform>([['uK', new THREE.Uniform(0.2)], ['uCA', new THREE.Uniform(0.003)], ['uAspect', new THREE.Uniform(1.78)]]) });
  }
}

export class MotionBlurEffect extends Effect {
  cars: number;
  /** taps: samples along each pixel's path; cars: how many moving cars it can tell from the road */
  constructor(taps = 12, cars = 12) {
    super('MotionBlur', MB_FRAG, {
      attributes: EffectAttribute.DEPTH,
      defines: new Map<string, string>([['MB_TAPS', String(taps)], ['MB_CARS', String(cars)]]),
      uniforms: new Map<string, THREE.Uniform>([
        ['uInvProj', new THREE.Uniform(new THREE.Matrix4())],
        ['uInvViewRot', new THREE.Uniform(new THREE.Matrix4())],
        ['uPrevViewRotProj', new THREE.Uniform(new THREE.Matrix4())],
        ['uCamDelta', new THREE.Uniform(new THREE.Vector3())],
        ['uScale', new THREE.Uniform(1)],
        ['uNear', new THREE.Uniform(1.1)],
        ['uNearDepth', new THREE.Uniform(0)],
        ['uGroundRel', new THREE.Uniform(new THREE.Vector3(0, -1.2, 0))],
        ['uGroundN', new THREE.Uniform(new THREE.Vector3(0, 1, 0))],
        ['uCarA', new THREE.Uniform(Array.from({ length: cars }, () => new THREE.Vector4()))],
        ['uCarB', new THREE.Uniform(Array.from({ length: cars }, () => new THREE.Vector4()))],
        ['uCarD', new THREE.Uniform(Array.from({ length: cars }, () => new THREE.Vector3()))],
        ['uCars', new THREE.Uniform(0)],
      ]),
    });
    this.cars = cars;
  }
}

const GRADE_FRAG = /* glsl */ `
uniform float uSat; uniform float uContrast; uniform vec3 uLift; uniform vec3 uGain; uniform float uFade;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  // split tone: cool shadows, neutral-warm highlights
  c = mix(c * vec3(0.93, 0.98, 1.05), c * vec3(1.02, 1.0, 0.97), smoothstep(0.1, 0.7, l));
  c = (c - 0.42) * uContrast + 0.42;
  c = c * uGain + uLift * (1.0 - c);
  c = mix(c, vec3(0.0), uFade);
  outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}`;

export class GradeEffect extends Effect {
  constructor() {
    super('Grade', GRADE_FRAG, {
      uniforms: new Map<string, THREE.Uniform>([
        ['uSat', new THREE.Uniform(0.6)], ['uContrast', new THREE.Uniform(1.1)],
        ['uLift', new THREE.Uniform(new THREE.Vector3())], ['uGain', new THREE.Uniform(new THREE.Vector3(1, 1, 1))], ['uFade', new THREE.Uniform(0)],
      ]),
    });
  }
}

export class ExposureEffect extends Effect {
  constructor() {
    super('Exposure', 'uniform float uExp; void mainImage(const in vec4 c, const in vec2 uv, out vec4 o){ o = vec4(c.rgb * uExp, c.a); }', {
      uniforms: new Map<string, THREE.Uniform>([['uExp', new THREE.Uniform(1)]]),
    });
  }
}

export interface PostOpts { msaa: number; blur: boolean; lite: boolean }

export class Post {
  composer: EffectComposer;
  mb: MotionBlurEffect | null = null;
  bloom: BloomEffect;
  grade: GradeEffect;
  exposure = new ExposureEffect();
  ca: ChromaticAberrationEffect | null = null;
  vignette: VignetteEffect;
  noise: NoiseEffect | null = null;
  private prevPos = new THREE.Vector3();
  private prevRotProj = new THREE.Matrix4();
  private havePrev = false;
  blurStrength = 1;
  ao: N8AOPostPass | null = null;
  lens: LensEffect | null = null;
  visorPass: EffectPass | null = null;
  /** the blur's own pass (Chromebook mode switches it with the frame rate) */
  mbPass: EffectPass | null = null;
  private lastAA: EffectPass | null = null;
  private lastPlain: EffectPass | null = null;
  /** Chromebook mode: which of its two last passes draws the screen */
  setAA(on: boolean) {
    if (!this.lastAA || !this.lastPlain) return;
    this.lastAA.enabled = this.lastAA.renderToScreen = on;
    this.lastPlain.enabled = this.lastPlain.renderToScreen = !on;
  }
  /** the road under the rider (a point and its normal, world), so the blur can tell road from bike near the eye */
  groundP = new THREE.Vector3();
  groundN = new THREE.Vector3(0, 1, 0);
  visor = new VisorEffect();

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, private camera: THREE.PerspectiveCamera, o: PostOpts) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: o.msaa });
    this.composer.addPass(new RenderPass(scene, camera));
    if (!o.lite) {
      // ambient occlusion: the dark where a tyre meets the road, under cars, in the creases of the bike
      const ao = new N8AOPostPass(scene, camera, 1, 1);
      ao.configuration.aoRadius = 0.7;
      ao.configuration.distanceFalloff = 0.6;
      ao.configuration.intensity = 2.6;
      ao.configuration.gammaCorrection = false;
      ao.configuration.halfRes = true;
      ao.configuration.depthAwareUpsampling = true;
      ao.configuration.color = new THREE.Color(0x05060a);
      ao.setQualityMode('Performance');
      ao.configuration.aoSamples = 5; ao.configuration.denoiseSamples = 2; ao.configuration.denoiseRadius = 8;
      ao.autoDetectTransparency = false;
      ao.configuration.transparencyAware = false;
      this.ao = ao;
      this.composer.addPass(ao);
    }
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.9, luminanceSmoothing: 0.7, intensity: 0.9, radius: 0.72, levels: o.lite ? 4 : 8 });
    this.grade = new GradeEffect();
    this.vignette = new VignetteEffect({ offset: 0.3, darkness: 0.42 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
    if (o.blur) {
      // (Chromebook mode: a third of the samples, and only the four nearest cars told from the road)
      this.mb = o.lite ? new MotionBlurEffect(6, 4) : new MotionBlurEffect();
      this.mbPass = new EffectPass(camera, this.mb);
      this.composer.addPass(this.mbPass);
    }
    const effects: Effect[] = [this.exposure, this.bloom, tone, this.grade, this.vignette];
    if (!o.lite) {
      this.noise = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: false });
      this.noise.blendMode.opacity.value = 0.075;
      effects.push(this.noise);
      this.composer.addPass(new EffectPass(camera, ...effects));
      this.visorPass = new EffectPass(camera, this.visor);
      this.composer.addPass(this.visorPass);
      this.lens = new LensEffect();
      this.composer.addPass(new EffectPass(camera, this.lens));
    } else {
      // The water on the visor goes BEFORE the last pass here. The last pass is the one that draws to the
      // screen, and the visor's pass is switched off in the dry: as the last pass that left nothing drawing
      // to the screen at all (a black picture whenever it wasn't raining).
      this.visorPass = new EffectPass(camera, this.visor);
      this.visorPass.enabled = false;
      this.composer.addPass(this.visorPass);
      // (which pass draws the screen is set by hand below; the composer had handed it to each pass as it was added)
      for (const p of this.composer.passes) p.renderToScreen = false;
      // Two last passes, one of them on at a time: with anti-aliasing (a dozen taps a pixel) and without.
      // (The anti-aliasing reads the picture itself, so it has to come first in its pass: placed last it
      // replaces everything before it, and the frame came out with no exposure, bloom, tone curve or grade.)
      this.composer.autoRenderToScreen = false;
      this.lastAA = new EffectPass(camera, new FXAAEffect(), ...effects);
      this.lastPlain = new EffectPass(camera, ...effects);
      this.composer.addPass(this.lastAA);
      this.composer.addPass(this.lastPlain);
      this.setAA(false);
    }
  }

  /** samples per pixel of the scene's own buffer (4, 2 or 0) */
  get msaa() { return this.composer.multisampling; }
  set msaa(n: number) { if (this.composer.multisampling !== n) this.composer.multisampling = n; }

  setSize(w: number, h: number) { this.composer.setSize(w, h); if (this.lens) this.lens.uniforms.get('uAspect')!.value = w / h; }
  /** how strongly the lens bends the picture (first person: an action camera; chase: nearly rectilinear) */
  setLens(k: number) { if (this.lens) this.lens.uniforms.get('uK')!.value = k; }

  /** 0..1: at speed the picture closes in at the corners and the lens fringes harder (tunnel vision) */
  setSpeed(k: number) {
    this.vignette.darkness = 0.42 + 0.26 * k;
    this.vignette.offset = 0.3 - 0.07 * k;
    if (this.lens) this.lens.uniforms.get('uCA')!.value = 0.003 + 0.005 * k;
  }

  setExposure(e: number) { this.exposure.uniforms.get('uExp')!.value = e; }

  cut() { this.havePrev = false; }

  /** feed the blur: cars near the camera as capsules with their per-frame displacement */
  prepare(dt: number, cars: { a: THREE.Vector3; b: THREE.Vector3; r: number; disp: THREE.Vector3 }[]) {
    if (!this.mb || (this.mbPass && !this.mbPass.enabled)) { this.havePrev = false; return; }
    const cam = this.camera;
    cam.updateMatrixWorld();
    const u = this.mb.uniforms;
    const pos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    const rot = new THREE.Matrix4().extractRotation(cam.matrixWorld);
    const viewRot = rot.clone().transpose();
    const rotProj = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, viewRot);
    (u.get('uInvProj')!.value as THREE.Matrix4).copy(cam.projectionMatrixInverse);
    const nz = new THREE.Vector4(0, 0, -1.1, 1).applyMatrix4(cam.projectionMatrix);
    u.get('uNearDepth')!.value = (nz.z / nz.w) * 0.5 + 0.5;
    (u.get('uInvViewRot')!.value as THREE.Matrix4).copy(rot);
    if (!this.havePrev) { this.prevPos.copy(pos); this.prevRotProj.copy(rotProj); this.havePrev = true; }
    (u.get('uPrevViewRotProj')!.value as THREE.Matrix4).copy(this.prevRotProj);
    (u.get('uCamDelta')!.value as THREE.Vector3).copy(pos).sub(this.prevPos);
    (u.get('uGroundRel')!.value as THREE.Vector3).copy(this.groundP).sub(pos);
    (u.get('uGroundN')!.value as THREE.Vector3).copy(this.groundN);
    u.get('uScale')!.value = this.blurStrength * Math.min(2.5, (1 / 60) / Math.max(dt, 1e-3)) * 1.5;
    const A = u.get('uCarA')!.value as THREE.Vector4[], B = u.get('uCarB')!.value as THREE.Vector4[], D = u.get('uCarD')!.value as THREE.Vector3[];
    const n = Math.min(this.mb.cars, cars.length);
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      A[i].set(c.a.x - pos.x, c.a.y - pos.y, c.a.z - pos.z, c.r);
      B[i].set(c.b.x - pos.x, c.b.y - pos.y, c.b.z - pos.z, 0);
      D[i].copy(c.disp);
    }
    u.get('uCars')!.value = n;
    this.prevPos.copy(pos);
    this.prevRotProj.copy(rotProj);
  }

  render(dt: number) { this.composer.render(dt); }
}
