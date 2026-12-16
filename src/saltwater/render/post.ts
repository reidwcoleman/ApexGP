import * as THREE from 'three';
import { chromebook, chromebookPixelRatio } from '../../core/chromebook';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, SMAAPreset, VignetteEffect, HueSaturationEffect, Effect, EffectAttribute, NoiseEffect, BlendFunction } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { updateVisibleWorld } from '../../core/perf';

/**
 * Two blurs in one pass: what the camera's own movement smears over a frame (each pixel along the way it really went,
 * worked out from its depth; whatever you are driving stays sharp, it moves with you), and shafts of sunlight
 * (from the sun, wherever it is on or just off the screen: the bright sky between buildings and through palm fronds is
 * smeared out from it, fading with distance, and laid over the picture). Off when neither is wanted.
 */
class SpeedBlurEffect extends Effect {
  constructor() {
    super(
      'SpeedBlur',
      /* glsl */ `
uniform float strength;
uniform vec3 sun;
uniform vec3 sunCol;
uniform mat4 uUnproj;
uniform mat4 uPrev;
uniform vec4 uKeep;
float keepOut(vec2 at) {
  vec4 q = uUnproj * vec4(at * 2.0 - 1.0, readDepth(at) * 2.0 - 1.0, 1.0);
  return smoothstep(uKeep.w, uKeep.w * 1.25, length(q.xyz / q.w - uKeep.xyz));
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec3 col = inputColor.rgb;
  if (strength > 0.001) {
    // where this point was on the screen a frame ago (all relative to the camera: no big numbers to lose digits in)
    vec4 q = uUnproj * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec3 rel = q.xyz / q.w;
    vec4 was = uPrev * vec4(rel, 1.0);
    vec2 vel = was.w > 0.0 ? (uv - (was.xy / was.w * 0.5 + 0.5)) * strength : vec2(0.0);
    float l = length(vel);
    vel *= min(1.0, 0.035 / max(l, 1e-5));
    float mine = smoothstep(uKeep.w, uKeep.w * 1.25, length(rel - uKeep.xyz));
    if (l * mine > 0.0008) {
      vel *= mine;
      float j = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      vec3 acc = col;
      float sum = 1.0;
      for (int i = 0; i < 8; i++) {
        vec2 at = clamp(uv + vel * ((float(i) + 0.5 + j) / 8.0 - 0.5), 0.0, 1.0);
        // (your own car is not smeared into the road behind it)
        float w = keepOut(at);
        acc += texture2D(inputBuffer, at).rgb * w;
        sum += w;
      }
      col = acc / sum;
    }
  }
  if (sun.z > 0.001) {
    // march toward the sun, gathering what is near white (the open sky, the sun's own glare)
    vec2 d = (sun.xy - uv) / 12.0;
    vec2 p = uv + d * fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453);
    float w = 1.0, sum = 0.0;
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      // (a broken pixel upstream, NaN or huge, would be smeared into a line of dots: skipped)
      vec3 c = texture2D(inputBuffer, p).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      bool ok = l == l && l >= 0.0 && l <= 1.5 && p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0;
      glow += ok ? clamp(c, 0.0, 1.0) * smoothstep(0.72, 0.95, l) * w : vec3(0.0);
      sum += w;
      w *= 0.9;
      p += d;
    }
    glow /= sum;
    // strongest looking into the sun, gone a little way off it
    float near = 1.0 - smoothstep(0.0, 0.9, length((uv - sun.xy) * vec2(1.6, 1.0)));
    col += glow * sunCol * sun.z * (0.35 + 0.65 * near);
  }
  outputColor = vec4(col, inputColor.a);
}`,
      { attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH, uniforms: new Map<string, THREE.Uniform>([['uUnproj', new THREE.Uniform(new THREE.Matrix4())], ['uPrev', new THREE.Uniform(new THREE.Matrix4())], ['uKeep', new THREE.Uniform(new THREE.Vector4(0, 0, 0, 0.01))], ['strength', new THREE.Uniform(0)], ['sun', new THREE.Uniform(new THREE.Vector3())], ['sunCol', new THREE.Uniform(new THREE.Color(1, 0.85, 0.6))]]) },
    );
  }
}

/** the grade after tone mapping: an S-curve round mid grey and a faint split tone (cool shadows, warm
 *  highlights), clamped first. (postprocessing's BrightnessContrastEffect above ~0.07 turns the darkest pixels
 *  white and green: ACES leaves them a hair below zero) */
class GradeEffect extends Effect {
  constructor(contrast: number) {
    super(
      'Grade',
      /* glsl */ `
uniform float contrast;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
  // contrast as a smooth S (no clipping at either end)
  vec3 s = c * c * (3.0 - 2.0 * c);
  c = mix(c, s, contrast);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(vec3(0.985, 1.0, 1.03), vec3(1.025, 1.0, 0.975), smoothstep(0.15, 0.85, l));
  outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}`,
      { blendFunction: BlendFunction.SRC, uniforms: new Map([['contrast', new THREE.Uniform(contrast)]]) },
    );
  }
}

/**
 * The air between you and what you look at: damp sea haze, thickest near the water and thinning with height, lit by the
 * sun (bright and warm looking into it, blue looking away). In HDR, before the film look. The sky has its own.
 */
class AirEffect extends Effect {
  constructor() {
    super(
      'Air',
      /* glsl */ `
uniform mat4 uUnproj;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uAir; // density at the sea, 1 / how fast it thins, the camera's height
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  outputColor = inputColor;
  if (depth >= 0.999999) return;
  vec4 q = uUnproj * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 rel = q.xyz / q.w;
  float d = length(rel);
  vec3 v = rel / max(d, 1e-4);
  // the haze along the ray, added up exactly
  float k = v.y * uAir.y * d;
  float od = uAir.x * d * exp(-max(uAir.z, 0.0) * uAir.y) * (abs(k) > 1e-3 ? (1.0 - exp(-k)) / k : 1.0);
  float a = 1.0 - exp(-max(od, 0.0));
  float mu = dot(v, uSunDir), g = 0.72;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.0796;
  vec3 light = uSkyCol * (0.75 + 0.25 * mu * mu) + uSunCol * hg;
  outputColor = vec4(mix(inputColor.rgb, light, a), inputColor.a);
}`,
      { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.SRC, uniforms: new Map<string, THREE.Uniform>([['uUnproj', new THREE.Uniform(new THREE.Matrix4())], ['uSunDir', new THREE.Uniform(new THREE.Vector3(0, 1, 0))], ['uSunCol', new THREE.Uniform(new THREE.Color())], ['uSkyCol', new THREE.Uniform(new THREE.Color())], ['uAir', new THREE.Uniform(new THREE.Vector3(0, 0.02, 2))]]) },
    );
  }
}

const Q_NO_SHAFTS = new URLSearchParams(location.search).has('noshafts');

/**
 * Renderer + post: scene render (HDR half float), screen-space AO for contact shadows under
 * cars and people (the buildings carry baked AO), bloom for neon / lamps / sun glints, AgX
 * tone mapping, a gentle grade, SMAA.
 */
export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  readonly bloom: BloomEffect;
  readonly tone: ToneMappingEffect;
  readonly grade: GradeEffect;
  readonly sat: HueSaturationEffect;
  ao: N8AOPostPass | null = null;
  private speedFx = new SpeedBlurEffect();
  private airFx = new AirEffect();
  /** what stays sharp in the motion blur (your car, or you): its middle and how big it is */
  readonly keep = new THREE.Vector4(0, 0, 0, 0);
  private unproj = new THREE.Matrix4();
  private was = new THREE.Matrix4();
  private wasAt = new THREE.Vector3();
  private turned = new THREE.Matrix4();
  private step = new THREE.Matrix4();
  private moved = false;
  /** 0..1: how hard the speed blur pulls */
  private speedPass: EffectPass;
  set speedBlur(v: number) {
    this.blurK = v;
    this.speedOn = v > 0.01;
    this.speedPass.enabled = this.speedOn || this.shaftsOn;
  }
  private speedOn = false;
  private shaftsOn = false;
  private sunNdc = new THREE.Vector3();
  /** shafts of light from the sun, when it is low enough and on (or near) the screen: `dir` points at the sun, `day` 0..1 */
  sunShafts(dir: THREE.Vector3, day: number, col: THREE.Color) {
    const u = this.speedFx.uniforms.get('sun')!.value as THREE.Vector3;
    const v = this.sunNdc.copy(dir).multiplyScalar(1000).add(this.camera.position).project(this.camera);
    const ahead = this.camera.getWorldDirection(new THREE.Vector3()).dot(dir);
    // in front of you, within a third of a screen of its edge; strongest with the sun low (morning, evening)
    const off = Math.max(Math.abs(v.x), Math.abs(v.y));
    const k = ahead > 0.1 && v.z < 1 ? (1 - THREE.MathUtils.smoothstep(off, 1.0, 1.6)) * day * (0.55 + 0.45 * (1 - THREE.MathUtils.smoothstep(dir.y, 0.15, 0.7))) * THREE.MathUtils.smoothstep(ahead, 0.1, 0.5) : 0;
    u.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, k * 0.75);
    (this.speedFx.uniforms.get('sunCol')!.value as THREE.Color).copy(col);
    this.shaftsOn = k > 0.01 && !Q_NO_SHAFTS;
    if (!this.shaftsOn) u.z = 0;
    this.speedPass.enabled = this.speedOn || this.shaftsOn;
  }
  /** the haze: the sun's and the sky's colour in it, how thick (per metre at sea level) */
  air(dir: THREE.Vector3, sun: THREE.Color, sky: THREE.Color, thick: number) {
    const u = this.airFx.uniforms;
    (u.get('uSunDir')!.value as THREE.Vector3).copy(dir);
    (u.get('uSunCol')!.value as THREE.Color).copy(sun);
    (u.get('uSkyCol')!.value as THREE.Color).copy(sky);
    (u.get('uAir')!.value as THREE.Vector3).set(thick, 0.018, this.camera.position.y);
  }

  /** this frame's and the last frame's view, for the blur and the haze */
  private track(dt: number) {
    const c = this.camera;
    c.updateMatrixWorld();
    this.turned.copy(c.matrixWorldInverse).setPosition(0, 0, 0).premultiply(c.projectionMatrix);
    this.unproj.copy(this.turned).invert();
    (this.airFx.uniforms.get('uUnproj')!.value as THREE.Matrix4).copy(this.unproj);
    const u = this.speedFx.uniforms;
    (u.get('uUnproj')!.value as THREE.Matrix4).copy(this.unproj);
    const dx = c.position.x - this.wasAt.x, dy = c.position.y - this.wasAt.y, dz = c.position.z - this.wasAt.z;
    // (a cut, not a movement: nothing to smear). The shutter is open 1/60 s whatever the frame rate
    const cut = !this.moved || dx * dx + dy * dy + dz * dz > 64;
    (u.get('uPrev')!.value as THREE.Matrix4).copy(cut ? this.turned : this.was).multiply(this.step.makeTranslation(cut ? 0 : dx, cut ? 0 : dy, cut ? 0 : dz));
    (u.get('strength') as THREE.Uniform).value = this.speedOn ? this.blurK * Math.min(1.5, 1 / 60 / Math.max(dt, 1 / 240)) : 0;
    (u.get('uKeep')!.value as THREE.Vector4).set(this.keep.x - c.position.x, this.keep.y - c.position.y, this.keep.z - c.position.z, Math.max(0.01, this.keep.w));
    this.was.copy(this.turned);
    this.wasAt.copy(c.position);
    this.moved = true;
  }
  private blurK = 0;

  private scale = 1;

  constructor(canvas: HTMLCanvasElement, readonly scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera, opts: { ao?: boolean } = {}) {
    const Q = new URLSearchParams(location.search);
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    // (Chromebook mode: no shadow maps; the sky's cascades are left out too: main.ts)
    r.shadowMap.enabled = !chromebook();
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.renderer = r;
    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(scene, camera));
    if (opts.ao) {
      const ao = new N8AOPostPass(scene, camera, 1, 1);
      ao.configuration.aoRadius = 2.4;
      ao.configuration.distanceFalloff = 0.8;
      ao.configuration.intensity = 3.0;
      ao.configuration.halfRes = true;
      ao.configuration.gammaCorrection = false;
      ao.setQualityMode('Low');
      // (perf) not transparency-aware: N8AO turns that on by itself when any material is transparent, and it
      // then walks the scene three times and draws it twice more every frame for the transparent things alone.
      // Off: 14 -> 20 fps on a slow processor; the occlusion under glass and particles is all it changes
      // (the flag alone does nothing while it's already false: it's the auto-detection that turns it on)
      (ao as unknown as { autoDetectTransparency: boolean }).autoDetectTransparency = false;
      ao.configuration.transparencyAware = false;
      this.ao = ao;
      this.composer.addPass(ao as unknown as import('postprocessing').Pass);
    }
    this.bloom = new BloomEffect({ intensity: 0.8, luminanceThreshold: 1.35, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.65 });
    // ACES, then a photographic grade: a touch more contrast, a little less of ACES's own saturation push.
    // (AgX and PBR Neutral were tried 2026-12-04: in this pipeline both blow highlights to white blocks with
    // green speckle, even with the HDR sanitised first; ACES stays clean)
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.grade = new GradeEffect(0.36);
    this.sat = new HueSaturationEffect({ saturation: 0.13 });
    const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.36 });
    // a camera's own grain, kept faint. (Chromatic fringing and an HDR sanitise pass were tried 2026-12-04 and cut:
    // a whole-screen pass each, for 60 fps)
    const grain = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: false });
    grain.blendMode.opacity.value = chromebook() ? 0 : 0.035;
    const smaa = new SMAAEffect({ preset: SMAAPreset.HIGH });
    // (perf) bloom, tone and the whole grade in one pass; the speed blur samples the image again, so it has its
    // own pass, switched off while it isn't blurring anything
    this.composer.addPass(new EffectPass(camera, ...(Q.has('noair') ? [] : [this.airFx]), this.bloom, this.tone, this.grade, this.sat, vignette, ...(Q.has('nograin') ? [] : [grain])));
    this.speedPass = new EffectPass(camera, this.speedFx);
    this.speedPass.enabled = false;
    this.composer.addPass(this.speedPass);
    // (Chromebook mode: no SMAA pass, a whole full-screen pass saved)
    if (!chromebook()) this.composer.addPass(new EffectPass(camera, smaa));
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  set exposure(v: number) {
    this.renderer.toneMappingExposure = v;
    // the AgX effect reads the renderer's exposure
  }

  private lowT = 0;
  private highT = 0;
  /** the picture comes first and 30 a second is the floor: down a step after a second under 32, back up after four
   *  seconds with plenty in hand (0.55 .. 1 of the base) */
  adapt(fps: number) {
    if (fps < 32) {
      this.lowT++;
      this.highT = 0;
    } else if (fps > 42) {
      this.highT++;
      this.lowT = 0;
    } else {
      this.lowT = Math.max(0, this.lowT - 1);
      this.highT = 0;
    }
    const floor = chromebook() ? 0.45 : 0.55;
    if (this.lowT >= 2 && (this.scale > floor || this.ao?.enabled)) {
      this.lowT = 0;
      // the ambient occlusion goes first once the resolution is down a little; a big miss steps down further
      if (this.ao?.enabled && this.scale <= 0.86) this.ao.enabled = false;
      else this.setScale(Math.max(floor, this.scale - (fps < 24 ? 0.15 : 0.08)));
    } else if (this.highT >= 8) {
      this.highT = 0;
      if (this.ao && !this.ao.enabled && this.scale >= 0.94) this.ao.enabled = true;
      else if (this.scale < 1) this.setScale(Math.min(1, this.scale + 0.05));
    }
  }

  /** (resizing empties the canvas: it waits for the start of the next frame, or this one would be shown black) */
  setScale(s: number) {
    this.scale = s;
    this.stale = true;
  }
  private stale = false;
  private away: THREE.Object3D[] = [];

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    // (perf) at most one render pixel per screen point: a Retina screen's 2x (or the old 1.25x) cost 1.6-4x the pixels
    this.renderer.setPixelRatio((chromebook() ? chromebookPixelRatio(0.65) : Math.min(window.devicePixelRatio, 1)) * this.scale);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** build every shader in the scene for the target it is really drawn into (compiled for the screen they would all be
   *  built a second time, in the first frame, with the game frozen) */
  async compile(objects: THREE.Object3D = this.scene) {
    const r = this.renderer;
    const was = r.getRenderTarget();
    r.setRenderTarget(this.composer.inputBuffer);
    const p = r.compileAsync(objects, this.camera, this.scene);
    r.setRenderTarget(was);
    await p;
  }

  render(dt: number) {
    if (this.stale) {
      this.stale = false;
      this.resize();
    }
    // everybody and everything a long way off is left out, and so are the matrices of whatever is hidden
    const cam = this.camera.position, away = this.away;
    away.length = 0;
    for (const o of this.scene.children) {
      const p = o.position;
      if (o.visible && ((o as THREE.Group).isGroup || (o as THREE.Mesh).isMesh) && (p.x !== 0 || p.z !== 0) && o.name !== 'water' && !o.userData.far && (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 800 * 800) {
        o.visible = false;
        away.push(o);
      }
    }
    this.scene.matrixWorldAutoUpdate = false;
    updateVisibleWorld(this.scene);
    this.track(dt);
    this.renderer.info.reset();
    this.composer.render(dt);
    for (const o of away) o.visible = true;
  }
}
