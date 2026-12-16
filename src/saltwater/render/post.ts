import * as THREE from 'three';
import { chromebook, chromebookPixelRatio } from '../../core/chromebook';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, SMAAPreset, VignetteEffect, HueSaturationEffect, Effect, EffectAttribute, NoiseEffect, BlendFunction } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { updateVisibleWorld } from '../../core/perf';

/**
 * Two radial blurs in one pass: the world streaking past at speed (from the screen centre), and shafts of sunlight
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
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 col = inputColor.rgb;
  if (strength > 0.001) {
    vec2 dir = uv - vec2(0.5, 0.52);
    float k = strength * smoothstep(0.12, 0.75, length(dir));
    vec3 acc = col;
    for (int i = 1; i < 8; i++) acc += texture2D(inputBuffer, uv - dir * k * float(i) / 7.0).rgb;
    col = acc / 8.0;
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
      { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map<string, THREE.Uniform>([['strength', new THREE.Uniform(0)], ['sun', new THREE.Uniform(new THREE.Vector3())], ['sunCol', new THREE.Uniform(new THREE.Color(1, 0.85, 0.6))]]) },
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
  /** 0..1: how hard the speed blur pulls */
  private speedPass: EffectPass;
  set speedBlur(v: number) {
    (this.speedFx.uniforms.get('strength') as THREE.Uniform).value = v * 0.09;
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
    this.composer.addPass(new EffectPass(camera, this.bloom, this.tone, this.grade, this.sat, vignette, ...(Q.has('nograin') ? [] : [grain])));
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
  /** resolution follows the frame rate, aiming at 60: down a step after a second under 56, back up after
   *  four seconds at 60 (0.55 .. 1 of the base, which is 1x device pixels at most) */
  adapt(fps: number) {
    if (fps < 56) {
      this.lowT++;
      this.highT = 0;
    } else if (fps > 59) {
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
      else this.setScale(Math.max(floor, this.scale - (fps < 40 ? 0.15 : 0.08)));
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
    this.renderer.info.reset();
    this.composer.render(dt);
    for (const o of away) o.visible = true;
  }
}
