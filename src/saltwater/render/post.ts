import * as THREE from 'three';
import { chromebook, chromebookPixelRatio } from '../../core/chromebook';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, SMAAPreset, VignetteEffect, BrightnessContrastEffect, HueSaturationEffect, Effect, EffectAttribute } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

/** a radial blur from the screen centre that grows with speed (the world streaking past) */
class SpeedBlurEffect extends Effect {
  constructor() {
    super(
      'SpeedBlur',
      /* glsl */ `
uniform float strength;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (strength < 0.001) { outputColor = inputColor; return; }
  vec2 dir = uv - vec2(0.5, 0.52);
  float k = strength * smoothstep(0.12, 0.75, length(dir));
  vec3 acc = inputColor.rgb;
  for (int i = 1; i < 8; i++) acc += texture2D(inputBuffer, uv - dir * k * float(i) / 7.0).rgb;
  outputColor = vec4(acc / 8.0, inputColor.a);
}`,
      { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['strength', new THREE.Uniform(0)]]) },
    );
  }
}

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
  readonly grade: BrightnessContrastEffect;
  readonly sat: HueSaturationEffect;
  ao: N8AOPostPass | null = null;
  private speedFx = new SpeedBlurEffect();
  /** 0..1: how hard the speed blur pulls */
  set speedBlur(v: number) {
    (this.speedFx.uniforms.get('strength') as THREE.Uniform).value = v * 0.09;
  }
  private scale = 1;

  constructor(canvas: HTMLCanvasElement, readonly scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera, opts: { ao?: boolean } = {}) {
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
    this.bloom = new BloomEffect({ intensity: 0.75, luminanceThreshold: 1.5, luminanceSmoothing: 0.35, mipmapBlur: true, radius: 0.65 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.grade = new BrightnessContrastEffect({ brightness: 0.0, contrast: 0.07 });
    this.sat = new HueSaturationEffect({ saturation: 0.06 });
    const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.42 });
    const smaa = new SMAAEffect({ preset: SMAAPreset.HIGH });
    this.composer.addPass(new EffectPass(camera, this.bloom, this.tone));
    this.composer.addPass(new EffectPass(camera, this.grade, this.sat, vignette, this.speedFx));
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
  /** resolution follows the frame rate (0.6 .. 1 of native, capped at 1x device pixels) */
  adapt(fps: number) {
    if (fps < 48) {
      this.lowT++;
      this.highT = 0;
    } else if (fps > 58) {
      this.highT++;
      this.lowT = 0;
    } else {
      this.lowT = this.highT = 0;
    }
    const floor = chromebook() ? 0.45 : 0.6;
    if (this.lowT >= 3 && this.scale > floor) {
      this.lowT = 0;
      this.setScale(Math.max(floor, this.scale - 0.1));
    } else if (this.highT >= 8 && this.scale < 1) {
      this.highT = 0;
      this.setScale(Math.min(1, this.scale + 0.1));
    }
  }

  setScale(s: number) {
    this.scale = s;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio((chromebook() ? chromebookPixelRatio(0.65) : Math.min(window.devicePixelRatio, 1.25)) * this.scale);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(dt: number) {
    this.renderer.info.reset();
    this.composer.render(dt);
  }
}
