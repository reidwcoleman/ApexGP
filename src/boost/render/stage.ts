import { PLACE_SKY } from './places.ts';
import * as THREE from 'three';
import { BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, FXAAEffect, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { chromebook } from '../../core/chromebook';
import { BoostGrade, GRADE_U, LEAN_GRADE_IDS, leanToneMappingGLSL, setLeanGrade } from './grade.ts';
import { MAPS, TIMES, type MapLook, type TimeLook } from './looks.ts';
import type { LightSlot } from './arena.ts';
import { fieldSpan, fieldSun } from './sun.ts';
import { fetchSky, hangSky, PHOTO_GLSL, PHOTO_U, DYE_GLSL, MIST_GLSL } from './skies.ts';

/**
 * The renderer and the night: a floodlit stadium under a deep sky. One key light (high, from the
 * light rings, the only shadow caster so the ball's shadow sits straight under it like the real
 * game's), sky and pitch bounce, an image light baked from a little scene of the floodlight banks so
 * the paint and the ball pick up long highlights, then bloom, a filmic curve, the grade.
 *
 * Quality: ?gfx=high|medium|low pins it; integrated GPUs start on medium; otherwise the resolution
 * scale follows the frame rate.
 *
 * Safety: the first pass clamps the scene to finite values (Direct3D turns pow() of a hair-negative
 * base into NaN, and bloom smears one NaN pixel over the whole screen), a lost context is waited out,
 * and a watchdog that finds the frame pure black falls back to a plain render without post.
 */

/** max/min return the other operand for NaN on D3D11 and desktop GL, so this flushes NaN and inf */
class SanitizeEffect extends Effect {
  constructor() {
    super('SanitizeEffect', 'void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){ outputColor = vec4(min(max(inputColor.rgb, vec3(0.0)), vec3(64.0)), clamp(inputColor.a, 0.0, 1.0)); }');
  }
}

/** the lens: a radial streak toward the edges at speed, a faint colour fringe toward the corners, and a
 * grain under it all so gradients (sky, glows, fog) never band */
class LensEffect extends Effect {
  constructor() {
    super(
      'LensEffect',
      `uniform float uSpeed; uniform float uTime;
      float lh(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec2 d = uv - 0.5;
        float r = length(d);
        vec3 c = inputColor.rgb;
        // contrast-adaptive sharpening: each pixel pushed away from its four neighbours, less where
        // the neighbourhood already has contrast (so edges crisp up without ringing, flats stay flat)
        {
          vec3 n0 = texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb;
          vec3 n1 = texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb;
          vec3 n2 = texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb;
          vec3 n3 = texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb;
          vec3 mn = min(c, min(min(n0, n1), min(n2, n3)));
          vec3 mx = max(c, max(max(n0, n1), max(n2, n3)));
          vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));
          vec3 w = -amp * 0.07;
          c = clamp((c + (n0 + n1 + n2 + n3) * w) / (1.0 + 4.0 * w), 0.0, 64.0);
        }
        if (uSpeed > 0.01) {
          float k = uSpeed * 0.022 * smoothstep(0.25, 0.8, r);
          vec3 acc = c;
          for (int i = 1; i < 7; i++) acc += texture2D(inputBuffer, uv - d * k * float(i) / 6.0).rgb;
          c = acc / 7.0;
        }
        float ca = 0.0018 * smoothstep(0.35, 0.85, r);
        if (ca > 0.0) {
          c.r = mix(c.r, texture2D(inputBuffer, uv - d * ca).r, 0.85);
          c.b = mix(c.b, texture2D(inputBuffer, uv + d * ca).b, 0.85);
        }
        c += (lh(uv * 1000.0 + fract(uTime) * 61.0) - 0.5) / 160.0;
        outputColor = vec4(c, inputColor.a);
      }`,
      { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['uSpeed', new THREE.Uniform(0)], ['uTime', new THREE.Uniform(0)]]) },
    );
  }
}

/** the air in the bowl: on top of the sky's own thin fog, a haze that builds over the first hundred
 * metres and then stops (so the far stands sit back behind a little air, the way they do on a
 * broadcast, while the scenery out past the stadium keeps its own, lighter fog) */
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    fogFactor = max( fogFactor, 0.075 * ( 1.0 - exp( - vFogDepth / 85.0 ) ) );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;

export const S = 0.01; // cm → m
export const KEY_DIR = new THREE.Vector3(0.25, 1, 0.35).normalize();

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  readonly key: THREE.DirectionalLight;
  readonly bloom: BloomEffect;
  readonly lens = new LensEffect();
  /** the colour grade, per time of day (real-computer mode) */
  readonly grade = new BoostGrade();
  private graded = false;
  /** looks set only to be read (daylight.ts): no image light made for them */
  quiet = false;
  /** 0…1: how fast the camera's car is going (the lens streaks at supersonic) */
  speed = 0;
  ao: N8AOPostPass | null = null;
  readonly gpu: string;
  /** the context is gone (driver reset); nothing renders until it's back */
  lost = false;
  onRestored: (() => void) | null = null;
  /** the photograph for the look that's on has arrived: set the look again */
  onSky: (() => void) | null = null;
  /** post disabled after the watchdog saw a black frame */
  safe = false;
  /** the game says the camera should be looking at something lit */
  expectLit = false;
  private blackRuns = 0;
  private hemi: THREE.HemisphereLight;
  private fill: THREE.DirectionalLight;
  private skyU = {
    uTime: { value: 0 },
    uSun: { value: KEY_DIR.clone() },
    uZen: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uSunCol: { value: new THREE.Color() },
    uDisc: { value: 1 },
    uCloud: { value: 0.5 },
    uCloudLit: { value: new THREE.Color() },
    uCloudShade: { value: new THREE.Color() },
    uStars: { value: 0 },
    /** Chromebook mode: how much of the lift by day the sky takes (none at night, none under the sea) */
    uLift: { value: 0 },
    /** 1 under the sea (see places.ts) */
    uPlace: { value: 0 },
    /** a dome of light over a city (night) */
    uCity: { value: 0 },
    /** night: the moon, the band of the galaxy, curtains of aurora */
    uMoon: { value: new THREE.Vector3(-0.45, 0.55, -0.7).normalize() },
    uAurora: { value: 0 },
    /** low sun: rays fanning out through the clouds */
    uRays: { value: 0 },
    /** rain or a storm: the low grey deck over everything (0…1), and how wild (the wind, the scud) */
    uDeck: { value: 0 },
    uStorm: { value: 0 },
    /** fog, a white-out: the sky itself lost in the air (0…1) */
    uMist: { value: 0 },
    /** lightning: the sky lit (0…), the bolt (how bright, where round the horizon, its shape) */
    uFlash: { value: 0 },
    uBoltK: { value: 0 },
    uBoltAz: { value: 0 },
    uBoltSeed: { value: 0 },
    ...PHOTO_U,
  };
  /** the sky light's own level, before any lightning */
  private hemiBase = 0.5;
  private skyMat!: THREE.ShaderMaterial;
  /** Chromebook mode's sky, as the screen shows it */
  private leanSky: THREE.ShaderMaterial | null = null;
  private envCache = new Map<string, THREE.Texture>();
  day = true;
  look: TimeLook = TIMES.day;
  map: MapLook = MAPS.park;
  private checkT = 0;
  readonly flash: THREE.PointLight;
  quality: 0 | 1 | 2 = 2;
  /** Chromebook mode: drawn straight to the screen (no post chain at all), at well under the panel's
   * resolution, without shadows, point lights or clearcoat */
  readonly lean = chromebook();
  /** Chromebook mode on a low-end Intel GPU (see WEAK_GPU): no multisampling, a lower resolution floor */
  readonly weakGpu: boolean;
  private leanT = 0;
  autoQuality = true;
  scale = 1;
  /** the scale last stored for next time (Chromebook mode) */
  private savedScale = 1;
  private slow = 0;
  private fast = 0;
  private frameAvg = 16;
  private settling = 5;
  /** drawn at a menu's easy pace: says nothing about how fast this machine is */
  easy = false;
  /** Chromebook mode, when it's the processor that can't keep up and not the GPU (fewer pixels would change
   * nothing): how much decoration to leave out, 0–2 (see ArenaView.setWork). It only goes up, until the next arena */
  work = 0;
  private busy = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    // (Chromebook mode draws straight to the screen, so the screen's own multisampling smooths its
    // edges: far cheaper than a post pass, and what keeps the lower resolution from looking grainy)
    // (but not on the low-end Intel chips most school Chromebooks have: there multisampling costs a
    // whole extra helping of memory traffic, which is what those GPUs run out of first)
    this.weakGpu = chromebook() && WEAK_GPU.test(probeGpu());
    // (Chromebook mode starts at the resolution this machine settled on last time, so a slow GPU
    // isn't stepped down a notch at a time through the first seconds of every match)
    if (chromebook()) {
      try {
        const v = Number(localStorage.getItem(SCALE_KEY));
        if (v >= 0.6 && v < 1) this.scale = this.savedScale = Math.round(v * 10) / 10;
      } catch {
        /* no storage: start sharp */
      }
    }
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: chromebook() && !this.weakGpu, powerPreference: 'high-performance', stencil: false, depth: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // (Chromebook mode: no shadow maps at all, the single biggest pass after the pixels themselves)
    r.shadowMap.enabled = !chromebook();
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    // (checking every program for errors makes the browser wait on the GPU for each one: development only)
    r.debug.checkShaderErrors = import.meta.env.DEV;
    const gl = r.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    if (/intel|mali|adreno|powervr|swiftshader|llvmpipe|microsoft basic/i.test(this.gpu)) this.quality = 1;
    // (Chromebook mode: the low preset: no AO, FXAA, short grass, fewer pixels: resize below)
    if (chromebook()) this.quality = 0;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      console.warn('[boost] WebGL context lost');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      console.warn('[boost] WebGL context restored');
      this.resize();
      this.onRestored?.();
    });
    const q = new URLSearchParams(location.search).get('gfx');
    if (q === 'low' || q === 'medium' || q === 'high') {
      this.quality = q === 'low' ? 0 : q === 'medium' ? 1 : 2;
      this.autoQuality = false;
      this.scale = 1;
    }

    this.camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 5000);
    const sc = this.scene;
    sc.fog = new THREE.FogExp2(0x0a1430, 0.0026);
    sc.environmentIntensity = 0.75;

    this.hemi = new THREE.HemisphereLight(0x8fb4ff, 0x1d3a16, 0.55);
    sc.add(this.hemi);
    // (Chromebook mode throws no shadows: a plain light. Else the sun with its two shadow maps: see sun.ts)
    const key = (this.key = this.lean ? new THREE.DirectionalLight(0xf2f5ff, 2.6) : fieldSun(this.quality === 2 ? 2048 : 1536));
    key.position.copy(KEY_DIR).multiplyScalar(120);
    sc.add(key);
    // a warm fill from the opposite light ring (no shadows)
    const fill = (this.fill = new THREE.DirectionalLight(0xffe2c4, 0.7));
    fill.position.set(-30, 60, -50);
    sc.add(fill);
    // the goal flash
    this.flash = new THREE.PointLight(0xffffff, 0, 60, 1.6);
    if (!this.lean) sc.add(this.flash);

    sc.add(this.sky());

    const comp = (this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 }));
    if (this.lean) {
      // Chromebook mode: no post chain, so the grade rides in every material's tone mapping (the ACES
      // curve then the time of day's look, for a few instructions a pixel and no extra pass); the
      // exposure uniform says which look (leanToneMappingGLSL)
      THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', leanToneMappingGLSL(1.05));
      r.toneMapping = THREE.CustomToneMapping;
      r.toneMappingExposure = 2;
    }
    comp.addPass(new RenderPass(sc, this.camera));
    // ambient occlusion: the car's arches and underside, the seams of the stands, contact with the pitch
    if (this.quality > 0 && !this.lean) {
      const ao = (this.ao = new N8AOPostPass(sc, this.camera, 1, 1));
      ao.configuration.aoRadius = 0.9;
      ao.configuration.distanceFalloff = 0.6;
      ao.configuration.intensity = 2.2;
      ao.configuration.gammaCorrection = false;
      // (half resolution with depth-aware upsampling: looks the same, a fraction of the cost)
      ao.configuration.halfRes = true;
      ao.configuration.depthAwareUpsampling = true;
      ao.configuration.color = new THREE.Color(0x05070c);
      ao.setQualityMode(this.quality === 2 ? 'Medium' : 'Performance');
      // (the particles, glass and nets are far from any crease)
      (ao as unknown as { autoDetectTransparency: boolean }).autoDetectTransparency = false;
      ao.configuration.transparencyAware = false;
      comp.addPass(ao);
    }
    this.bloom = new BloomEffect({ intensity: 1.15, luminanceThreshold: 0.78, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.72, levels: this.quality === 2 ? 8 : 5 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const grade = this.grade;
    const vig = new VignetteEffect({ offset: 0.3, darkness: 0.2 });
    // SMAA (three passes) on real GPUs, FXAA (one) on integrated ones
    const aa = this.quality === 2 ? new SMAAEffect({ preset: SMAAPreset.HIGH }) : new FXAAEffect();
    comp.addPass(new EffectPass(this.camera, new SanitizeEffect()));
    // the AA samples its input, so it leads the merged pass
    comp.addPass(new EffectPass(this.camera, aa, this.bloom, tone, grade, vig));
    comp.addPass(new EffectPass(this.camera, this.lens));
    // (no look yet: the game sets the first one, and a look costs an image light)
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** a time of day (and the arena, for the image light and the city glow) */
  setLook(t: TimeLook, map: MapLook = this.map): void {
    this.look = t;
    this.rolling = false;
    this.settling = Math.max(this.settling, this.lean ? 1.5 : 4);
    // (rain and storms get their own grade by day: cooler, flatter, a little desaturated)
    // (and overcast, fog and a blizzard theirs)
    this.grade.setLook(gradeOf(t), !this.graded);
    if (this.lean) {
      const k = Math.max(0, LEAN_GRADE_IDS.indexOf(t.id as (typeof LEAN_GRADE_IDS)[number]));
      this.renderer.toneMappingExposure = k + 1;
      // (the city a stop up: there's no bloom here to lift it)
      setLeanGrade(LEAN_GRADE_IDS[k], map.city ? 1.75 : map.place ? 1.15 : t.id === 'sunset' ? 1.32 : 1.05);
    }
    this.graded = true;
    this.map = map;
    this.day = t.day > 0.5;
    const sc = this.scene;
    const u = this.skyU;
    u.uSun.value.set(...(t.sunAt ?? t.keyDir));
    u.uZen.value.setRGB(...t.zenith);
    u.uHor.value.setRGB(...t.horizon);
    u.uGlow.value.setRGB(...t.glow);
    u.uSunCol.value.setRGB(...t.sunCol);
    u.uDisc.value = t.disc;
    u.uCloud.value = t.cloud;
    u.uCloudLit.value.setRGB(...t.cloudLit);
    u.uCloudShade.value.setRGB(...t.cloudShade);
    u.uStars.value = t.stars * (map.city ? 0.35 : 1);
    u.uLift.value = map.city || map.id === 'reef' ? 0 : 1 - Math.min(1, t.stars);
    u.uCity.value = map.city ? 1 : 0;
    u.uAurora.value = t.id === 'night' ? (map.city ? 0 : 0.6) : 0;
    u.uRays.value = t.disc <= 0 ? 0 : t.id === 'sunset' ? 1 : t.id === 'morning' ? 0.6 : 0;
    u.uDeck.value = t.wx === 'storm' || t.wx === 'blizzard' ? 1 : t.wx === 'rain' ? 0.85 : t.wx === 'cloudy' ? 0.92 : 0;
    u.uStorm.value = t.wx === 'storm' ? 1 : t.wx === 'blizzard' ? 0.7 : 0;
    u.uMist.value = t.wx === 'fog' ? 0.85 : t.wx === 'blizzard' ? 0.55 : 0;
    u.uPlace.value = map.place ?? 0;
    // (its photograph: up at once if it's here, else fetched, and the light made again when it comes)
    if (!hangSky(t) && t.sky) void fetchSky(t.sky.id).then((x) => x && this.look === t && this.onSky?.());
    if (this.skyCube) {
      this.skyCube.dirty = true;
    }
    const fog = sc.fog as THREE.FogExp2;
    fog.color.setRGB(...t.fog);
    fog.density = t.fogDensity;
    this.hemi.color.setRGB(...t.hemiSky);
    this.hemi.groundColor.setRGB(...t.hemiGround);
    this.hemi.intensity = t.hemiI;
    this.key.color.setRGB(...t.keyCol);
    this.key.intensity = t.keyI;
    // the shadow camera stays on the pitch whichever way the light comes from
    this.key.position.set(...t.keyDir).multiplyScalar(150);
    if (!this.lean) fieldSpan(this.key, Math.max(64, 64 / Math.max(0.35, t.keyDir[1])));
    this.fill.color.setRGB(...t.fillCol);
    this.fill.intensity = t.fillI;
    this.bloom.intensity = t.bloom;
    this.bloom.luminanceMaterial.threshold = t.bloomThreshold;
    if (!this.lean && !this.quiet) sc.environment = this.envFor(t, map);
    sc.environmentIntensity = t.envI;
    // (Chromebook mode: no image light on the stadium: its lookups on every lit pixel of the pitch, the
    // stands and the walls are the biggest cost left. The sky light takes its share instead; the cars
    // keep their own reflections of the arena)
    if (this.lean) {
      sc.environment = null;
      // (and no fill light: its share goes to the sky light, one light fewer on every pixel)
      this.hemi.intensity = t.hemiI + t.envI * 0.95 + t.fillI * 0.5;
      // (rain and storms: no image light's sheen off the wet to lift them, so more from the sky)
      const lift: Partial<Record<string, number>> = { storm: 1.35, rain: 1.15, cloudy: 1.05, fog: 1.05, blizzard: 1.1 };
      this.hemi.intensity *= lift[t.wx ?? ''] ?? 1;
      this.fill.intensity = 0;
      this.fill.visible = false;
    }
    this.hemiBase = this.hemi.intensity;
    this.lightning(0, 0, 0);
  }

  /** lightning: k lights the whole sky and everything under it (0 none), bolt draws the strike at
   * azimuth az (three's frame, round the horizon) */
  lightning(k: number, bolt: number, az: number, seed = 0): void {
    const u = this.skyU;
    u.uFlash.value = k;
    u.uBoltK.value = bolt;
    u.uBoltAz.value = az;
    if (seed) u.uBoltSeed.value = seed;
    this.hemi.intensity = this.hemiBase * (1 + k * 3.5) + k * 0.6;
  }

  /** reflections of the real stadium: the arena rendered from above the centre spot into a cube,
   * prefiltered for roughness. Cars and the ball reflect this, so their paint carries the actual
   * stands, lights, pitch and sky of the arena they're in (cached per arena and time) */
  private capCache = new Map<string, THREE.Texture>();
  private rawCache = new Map<string, THREE.CubeTexture>();
  /** the same capture, sharp (normal mode: what a clear coat mirrors) */
  raw: THREE.CubeTexture | null = null;
  captureEnv(hide: THREE.Object3D[]): THREE.Texture | null {
    // (Chromebook mode: none at all. The cars mirror the sky's own photograph, one look-up in their shader (car.ts),
    // so no soft copies of it are made while loading nor read on every pixel of them)
    if (this.lean) return null;
    const k = this.look.id + (this.look.wx ?? '') + '/' + this.map.id + PHOTO_U.uPhoto.value;
    const hit = this.capCache.get(k);
    this.raw = this.rawCache.get(k) ?? null;
    if (hit) return hit;
    const rt = new THREE.WebGLCubeRenderTarget(this.quality === 2 ? 1024 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cam = new THREE.CubeCamera(0.5, 6000, rt);
    cam.position.set(0, 2.5, 0);
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    // (no fog in the capture: reflections up close are sharp. Thinned to nothing rather than taken
    // away, so every material keeps the program it already has instead of compiling a fogless one)
    const fog = this.scene.fog as THREE.FogExp2;
    const dens = fog.density;
    fog.density = 0;
    cam.update(this.renderer, this.scene);
    fog.density = dens;
    hide.forEach((o, i) => (o.visible = was[i]));
    const pm = new THREE.PMREMGenerator(this.renderer);
    const env = pm.fromCubemap(rt.texture).texture;
    pm.dispose();
    this.rawCache.set(k, rt.texture);
    this.raw = rt.texture;
    this.capCache.set(k, env);
    return env;
  }

  // ---- a light on the move (daylight.ts)
  /** the numbers its light is made of, and the sun's (colour times strength) */
  light(): { rest: LightSlot[]; sun: LightSlot[] } {
    const u = this.skyU, fog = this.scene.fog as THREE.FogExp2, bl = this.bloom, lm = bl.luminanceMaterial, sc = this.scene, h = this.hemi, f = this.fill, key = this.key;
    const num = <T extends object>(o: T, k: keyof T): LightSlot => ({ get: () => o[k] as number, set: (v) => void ((o[k] as number) = v) });
    const lit = (i: 'r' | 'g' | 'b'): LightSlot => ({ get: () => key.color[i] * key.intensity, set: (v) => void (this.keyRGB[i] = v) });
    return {
      rest: [
        u.uZen, u.uHor, u.uGlow, u.uSunCol, u.uCloud, u.uCloudLit, u.uCloudShade, u.uStars, u.uLift, u.uAurora, u.uRays, u.uDeck, u.uStorm, u.uMist, PHOTO_U.uPhotoWind,
        { value: fog.color }, num(fog, 'density'), { value: h.color }, { value: h.groundColor },
        { get: () => this.hemiBase, set: (v) => void (this.hemiBase = h.intensity = v) },
        { value: f.color }, num(f, 'intensity'), num(sc, 'environmentIntensity'), num(bl, 'intensity'), num(lm, 'threshold'),
        ...(this.lean ? GRADE_U.value.map((v) => ({ value: v })) : []),
      ],
      sun: [u.uDisc, lit('r'), lit('g'), lit('b')],
    };
  }
  private keyRGB = new THREE.Color();
  /** the light as it stands now: where it comes from, where the sun's seen, whose grade (each with its share) */
  relight(t: TimeLook, dir: [number, number, number], sun: THREE.Vector3, grade: [TimeLook, number][], turn: number): void {
    this.look = t;
    this.skyU.uSun.value.copy(sun);
    const c = this.keyRGB, k = Math.max(c.r, c.g, c.b, 1e-4);
    this.key.color.setRGB(c.r / k, c.g / k, c.b / k);
    this.key.intensity = k;
    this.key.position.set(...dir).multiplyScalar(150);
    if (this.lean) this.renderer.toneMappingExposure = turn;
    else {
      fieldSpan(this.key, Math.max(64, 64 / Math.max(0.35, dir[1])));
      this.grade.blend(grade.map(([g, w]) => [gradeOf(g), w]));
    }
  }
  /** what's seen in the paint and the glass, brought up to date while the light moves: a face of the cube a frame,
   * then its soft copies, then the image light, so that no one frame has to do it all. True when a round's done */
  private moving: { cube: THREE.WebGLCubeRenderTarget; cam: THREE.CubeCamera; pm: THREE.PMREMGenerator; soft: THREE.WebGLRenderTarget | null; env: THREE.WebGLRenderTarget | null; step: number } | null = null;
  recapture(hide: () => THREE.Object3D[]): boolean {
    if (this.lean) return false;
    const r = this.renderer;
    if (!this.moving) {
      const cube = new THREE.WebGLCubeRenderTarget(this.quality === 2 ? 1024 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      const cam = new THREE.CubeCamera(0.5, 6000, cube);
      cam.position.set(0, 2.5, 0);
      this.moving = { cube, cam, pm: new THREE.PMREMGenerator(r), soft: null, env: null, step: 0 };
    }
    const m = this.moving;
    const face = (i: number) => {
      const off = hide(), was = off.map((o) => o.visible), fog = this.scene.fog as THREE.FogExp2, dens = fog.density, sh = r.shadowMap.autoUpdate, prev = r.getRenderTarget();
      if (m.cam.coordinateSystem !== r.coordinateSystem) {
        m.cam.coordinateSystem = r.coordinateSystem;
        m.cam.updateCoordinateSystem();
      }
      m.cam.updateMatrixWorld();
      off.forEach((o) => (o.visible = false));
      fog.density = 0;
      r.shadowMap.autoUpdate = false;
      // (its mips once, when the last face is in)
      m.cube.texture.generateMipmaps = i === 5;
      r.setRenderTarget(m.cube, i);
      r.render(this.scene, m.cam.children[i] as THREE.Camera);
      r.setRenderTarget(prev);
      r.shadowMap.autoUpdate = sh;
      fog.density = dens;
      off.forEach((o, k) => (o.visible = was[k]));
    };
    const soften = () => {
      m.soft = m.pm.fromCubemap(m.cube.texture, m.soft);
    };
    const light = () => {
      const old = m.env;
      m.env = this.envMap(this.look, this.map, m.pm);
      this.scene.environment = m.env.texture;
      old?.dispose();
    };
    if (m.step < 6) face(m.step);
    else if (m.step === 6) soften();
    else light();
    m.step = (m.step + 1) % 8;
    // (only ever a whole one shown)
    if (m.step === 0) this.raw = m.cube.texture;
    return m.step === 0;
  }
  /** one round of it with nothing to show for it, so its programs are there when a match needs them */
  warmMoving(hide: () => THREE.Object3D[]): void {
    if (this.lean) return;
    const raw = this.raw, env = this.scene.environment;
    for (let k = 0; k < 8; k++) this.recapture(hide);
    this.raw = raw;
    this.scene.environment = env;
  }
  get movingEnv(): THREE.Texture | null {
    return this.moving?.soft?.texture ?? null;
  }

  /** the city seen from the middle of the pitch, in a cube with every mip: what the wet deck and the
   * streets mirror (captured again whenever its light changes) */
  private mirrorRT: THREE.WebGLCubeRenderTarget | null = null;
  captureMirror(hide: THREE.Object3D[]): THREE.CubeTexture {
    // (Chromebook mode keeps its sky as a picture, redrawn as a frame begins: brought up to date first, or the wet
    // deck mirrored the arena before this one's, a noon sky in a city at night)
    this.skyFaces();
    const rt = (this.mirrorRT ??= new THREE.WebGLCubeRenderTarget(this.lean ? 256 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
    const cam = new THREE.CubeCamera(0.5, 3000, rt);
    cam.position.set(0, 2.5, 0);
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const fog = this.scene.fog as THREE.FogExp2;
    const dens = fog.density;
    fog.density *= 0.5;
    cam.update(this.renderer, this.scene);
    fog.density = dens;
    hide.forEach((o, i) => (o.visible = was[i]));
    return rt.texture;
  }

  /** compile what `obj` needs (as if drawn in `into`) on the GPU's own threads. Everything is drawn
   * into the post chain's buffers, never straight to the canvas, and a program for a buffer differs
   * from one for the screen (linear output): so compile with a buffer bound, or it's all compiled
   * again, synchronously, on the first frame */
  compile(obj: THREE.Object3D, into: THREE.Scene | null = null): Promise<unknown> {
    const r = this.renderer;
    const was = r.getRenderTarget();
    // (Chromebook mode draws to the screen itself: compile for that)
    r.setRenderTarget(this.lean ? null : this.composer.inputBuffer);
    const p = r.compileAsync(obj, this.camera, into);
    r.setRenderTarget(was);
    // (three asks after a program for as long as it isn't ready: one thrown away meanwhile, by an arena changed
    // twice in a moment, would never be. Nobody waits longer than this)
    return Promise.race([p, new Promise((ok) => setTimeout(ok, 20000))]);
  }

  /** the old two-way switch */
  setDay(day: boolean): void {
    this.setLook(day ? TIMES.day : TIMES.night);
  }

  private envFor(t: TimeLook, map: MapLook): THREE.Texture {
    const k = t.id + (t.wx ?? '') + '/' + map.id + PHOTO_U.uPhoto.value;
    let e = this.envCache.get(k);
    if (!e) {
      e = this.envMap(t, map).texture;
      this.envCache.set(k, e);
    }
    return e;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // (Chromebook mode: the screen's own pixels (never over 1280 across), multisampled, so nothing is
    // scaled up and nothing looks grainy; the scale below lowers it only when the GPU itself is
    // what's slow, never for a busy CPU, which a lower resolution can't help)
    const pr = this.lean
      ? Math.min(Math.min(window.devicePixelRatio, 1), 1280 / Math.max(1, w)) * this.scale
      : Math.min(window.devicePixelRatio, this.quality === 2 ? 2 : 1) * this.scale * (this.quality === 0 ? 0.7 : 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** horizontal field of view in degrees (the real game's camera setting is horizontal) */
  setHFov(deg: number): void {
    const a = this.camera.aspect;
    const v = 2 * Math.atan(Math.tan((deg * Math.PI) / 360) / a);
    this.camera.fov = Math.max(36, Math.min(100, (v * 180) / Math.PI));
    this.camera.updateProjectionMatrix();
  }

  /** the scale has changed: the canvas takes its new size as the next frame begins (resizing wipes it,
   * so doing it after a frame was drawn showed that frame black) */
  private stale = false;
  render(dt: number): void {
    if (this.lost) return;
    if (this.stale) {
      this.stale = false;
      this.resize();
    }
    this.skyU.uTime.value += dt;
    (this.lens.uniforms.get('uSpeed') as THREE.Uniform).value = this.speed;
    (this.lens.uniforms.get('uTime') as THREE.Uniform).value = this.skyU.uTime.value;
    if (this.lean) {
      this.leanMaterials(dt);
      this.gpuBegin();
      this.skyFaces();
      this.renderer.render(this.scene, this.camera);
      this.gpuEnd();
    } else if (this.safe) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.render(this.scene, this.camera);
    } else {
      this.grade.step(Math.min(1, dt * 2.5));
      this.composer.render(dt);
    }
    this.watch(dt);
    // (the first seconds of an arena are its programs and pictures going over to the card, not its pace: judged
    // from them, every menu came up at half its resolution)
    if (this.easy || (this.settling -= dt) > 0) return;
    // (a frame over 100 ms is a hitch or a throttled background window, not the GPU's pace)
    if (!this.autoQuality || dt > 0.1) return;
    this.frameAvg += (dt * 1000 - this.frameAvg) * 0.05;
    // Chromebook mode with the GPU's own timer: judge by how long the GPU takes to draw a frame, so a
    // slow CPU (bots, physics) never costs sharpness; without the timer, by the frame time
    const gpu = this.lean && this.gpuMs > 0;
    const slowNow = gpu ? this.gpuMs > 12.5 : this.frameAvg > 21;
    const fastNow = gpu ? this.gpuMs < 7.5 : this.frameAvg < 15;
    // (far too slow, under about 33 fps: step down twice as soon)
    const verySlow = gpu ? this.gpuMs > 20 : this.frameAvg > 30;
    if (slowNow) {
      this.slow += verySlow ? dt * 2 : dt;
      this.fast = 0;
    } else if (fastNow) {
      this.fast += dt;
      this.slow = 0;
    }
    // (four seconds of it, one after another: a hitch isn't a slow machine)
    if (gpu && this.work < 2) {
      if (this.frameAvg > 19.5 && !slowNow) this.busy += dt;
      else this.busy = Math.max(0, this.busy - dt * 2);
      if (this.busy > 4) {
        this.busy = 0;
        this.work++;
      }
    }
    const floor = chromebook() ? (gpu || this.weakGpu ? 0.6 : 0.75) : 0.55;
    if (this.slow > 1.5 && this.scale > floor) {
      this.scale = Math.max(floor, this.scale - 0.1);
      this.slow = 0;
      this.stale = true;
    } else if (this.fast > 4 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.1);
      this.fast = 0;
      this.stale = true;
    }
    if (this.lean && this.scale !== this.savedScale) {
      this.savedScale = this.scale;
      try {
        localStorage.setItem(SCALE_KEY, this.scale.toFixed(1));
      } catch {
        /* no storage */
      }
    }
  }

  /** the GPU's time per frame (ms, smoothed; 0 until the timer has reported), Chromebook mode only */
  gpuMs = 0;
  /** the last frame's GPU time, unsmoothed (ms) */
  gpuLast = 0;
  private gpuExt: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null | undefined;
  private gpuQ: WebGLQuery[] = [];
  private gpuCur: WebGLQuery | null = null;
  private gpuN = 0;
  private gpuBegin(): void {
    // (one frame in twelve: the timing itself costs the browser's drawing process a pass of its own)
    if (this.gpuN++ % 12) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (this.gpuExt === undefined) this.gpuExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!this.gpuExt || this.gpuQ.length > 4) return;
    this.gpuCur = gl.createQuery();
    if (this.gpuCur) gl.beginQuery(this.gpuExt.TIME_ELAPSED_EXT, this.gpuCur);
  }
  private gpuEnd(): void {
    const ext = this.gpuExt;
    if (!ext) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (this.gpuCur) {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      this.gpuQ.push(this.gpuCur);
      this.gpuCur = null;
    }
    // (results come back a frame or two later; a disjoint one is thrown away)
    while (this.gpuQ.length && gl.getQueryParameter(this.gpuQ[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.gpuQ.shift()!;
      const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
      if (gl.getParameter(ext.GPU_DISJOINT_EXT) || !(ms > 0)) continue;
      this.gpuLast = ms;
      this.gpuMs = this.gpuMs ? this.gpuMs + (ms - this.gpuMs) * 0.35 : ms;
    }
  }

  /**
   * Everything drawn once, small and out of sight, before it's wanted: `field` and `extra` with every hidden,
   * empty or out-of-view piece of them. Compiling the programs isn't the end of it: a driver finishes each one,
   * and sends its shape and pictures over, at its first draw, and those firsts came in the middle of play (half a
   * second in all at 6x slower). The next frame is drawn over it before anything is shown.
   */
  drawOnce(field: THREE.Object3D, extra: THREE.Object3D): void {
    if (this.lost) return;
    const r = this.renderer, undo: (() => void)[] = [];
    const show = (o: THREE.Object3D) => {
      const m = o as THREE.InstancedMesh, was = [o.visible, o.frustumCulled] as const;
      o.visible = true;
      o.frustumCulled = false;
      undo.push(() => ([o.visible, o.frustumCulled] = was));
      if (m.isInstancedMesh && m.count === 0) {
        m.count = 1;
        undo.push(() => (m.count = 0));
      }
      const g = m.geometry as unknown as THREE.InstancedBufferGeometry | undefined;
      if (g?.isInstancedBufferGeometry && g.instanceCount === 0) {
        g.instanceCount = 1;
        undo.push(() => (g.instanceCount = 0));
      }
    };
    const size = r.getSize(new THREE.Vector2()), home = extra.parent;
    this.scene.add(extra);
    field.traverse(show);
    extra.traverse(show);
    try {
      r.setViewport(0, 0, 8, 8);
      r.render(this.scene, this.camera);
    } finally {
      r.setViewport(0, 0, size.x, size.y);
      for (const f of undo.reverse()) f();
      this.scene.remove(extra);
      home?.add(extra);
    }
  }

  /** the new cars' materials made ready for Chromebook mode now, not at the next look round (which would have
   * compiled them a second time, in play) */
  leanNow(): void {
    if (!this.lean) return;
    this.leanT = 0;
    this.leanMaterials(0);
  }

  /** Chromebook mode: every clearcoated material in the scene loses the second specular layer (cars
   * and goal frames are added as matches start, so this looks again every couple of seconds) */
  private leanMaterials(dt: number): void {
    this.leanT -= dt;
    if (this.leanT > 0) return;
    this.leanT = 2;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const x of Array.isArray(m) ? m : [m]) {
        const p = x as THREE.MeshPhysicalMaterial;
        // (materials whose patched shaders read the clearcoat themselves keep it: userData.keepCoat)
        if (p.isMeshPhysicalMaterial && !p.userData.keepCoat && (p.clearcoat > 0 || p.sheen > 0)) {
          p.clearcoat = 0;
          p.sheen = 0;
          p.needsUpdate = true;
        }
      }
    });
  }

  /** once a second read three pixels of the finished frame; pure black three times running = broken post */
  /** the watchdog's readback: three pixels copied into a buffer on the GPU and fenced, read a second
   * later once the copy is done (a plain readPixels waits for the GPU to finish the frame: a hitch
   * every second) */
  private probe: { buf: WebGLBuffer; sync: WebGLSync | null } | null = null;
  /** lit frames the watchdog has seen: once a driver has shown a few, the post chain works on it and
   * the checks stop (any readback, even fenced, stalls Chrome's pipeline: a hitch each time) */
  private litSeen = 0;
  private watch(dt: number): void {
    // (Chromebook mode has no post chain to go wrong, and each look at the picture stops it for up to a quarter second)
    if (this.lean) return;
    this.checkT += dt;
    if (this.safe || this.checkT < 1 || this.litSeen >= 4) return;
    this.checkT = 0;
    if (!this.expectLit) {
      this.blackRuns = 0;
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!this.probe) {
      const buf = gl.createBuffer();
      if (!buf) return;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, 12, gl.STREAM_READ);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.probe = { buf, sync: null };
    }
    const pr = this.probe;
    // last second's pixels, if the GPU has them by now
    if (pr.sync) {
      if (gl.getSyncParameter(pr.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
      gl.deleteSync(pr.sync);
      pr.sync = null;
      const px = new Uint8Array(12);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pr.buf);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      let sum = 0;
      for (let k = 0; k < 3; k++) sum += px[k * 4] + px[k * 4 + 1] + px[k * 4 + 2];
      this.blackRuns = sum < 4 ? this.blackRuns + 1 : 0;
      if (sum >= 4) this.litSeen++;
      if (this.blackRuns >= 3) {
        this.safe = true;
        console.warn('[boost] black frames from the post chain; falling back to a plain render');
        return;
      }
    }
    // and ask for this frame's (into a new buffer: rewriting a fenced one throws away Chrome's copy)
    gl.deleteBuffer(pr.buf);
    const nb = gl.createBuffer();
    if (!nb) return;
    pr.buf = nb;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, nb);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 12, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pr.buf);
    [[0.5, 0.3], [0.2, 0.25], [0.8, 0.25]].forEach(([fx, fy], k) => gl.readPixels(Math.floor(w * fx), Math.floor(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, k * 4));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    pr.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }

  /** the image light: this sky, the stands as a band round the horizon, floodlights when on, the pitch */
  private envWas: THREE.Scene | null = null;
  private envMap(t: TimeLook, map: MapLook, pm0: THREE.PMREMGenerator | null = null): THREE.WebGLRenderTarget {
    const es = new THREE.Scene();
    // (Chromebook mode under a photograph: the screen's own light sky, not the drawn one's long shader)
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.leanSky && PHOTO_U.uPhoto.value ? this.leanSky : this.skyMat));
    const dk = t.day;
    const city = !!map.city, place = map.place ?? 0;
    const wall = (y: number, h: number, r: number, c: THREE.Color, a0 = 0, a1 = Math.PI * 2) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32, 1, true, a0, a1), new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }));
      m.position.y = y;
      es.add(m);
    };
    if (city) {
      // the towers: dark, their windows and signs a broken wall of coloured light
      wall(9, 30, 44, new THREE.Color(0.02, 0.018, 0.05));
      const pal = [new THREE.Color(0.1, 1.6, 2.6), new THREE.Color(2.6, 0.3, 1.5), new THREE.Color(2.4, 1.3, 0.4), new THREE.Color(1.0, 0.5, 2.8)];
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + Math.sin(i * 7.3) * 0.1;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4 + (i % 3), 5 + ((i * 5) % 7) * 1.6), new THREE.MeshBasicMaterial({ color: pal[i % 4], side: THREE.DoubleSide }));
        m.position.set(Math.cos(a) * 41, 5 + ((i * 7) % 5) * 3, Math.sin(a) * 41);
        m.lookAt(0, 2, 0);
        es.add(m);
      }
    } else if (place) {
      // the stands and the dome's ribs: a dark band, pale uprights standing in it
      wall(2, 10, 44, new THREE.Color(0.02, 0.12, 0.14));
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 26), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.6, 0.55), side: THREE.DoubleSide }));
        m.position.set(Math.cos(a) * 41, 10, Math.sin(a) * 41);
        m.lookAt(0, 6, 0);
        es.add(m);
      }
    } else {
      // the trees: a dark green band round the horizon, the sky straight over them
      wall(2, 10, 44, new THREE.Color(0.01, 0.016, 0.014).lerp(new THREE.Color(map.snow ? 0x8c9096 : 0x3d5426), dk));
    }
    // each end's team colour, and the lit boards round the foot of the glass: long bright lines the
    // clear coat catches as crisp highlight bands
    wall(-0.6, 2.4, 43, new THREE.Color(0.05, 0.12, 0.42).multiplyScalar(city ? 3 : 0.35 + 0.65 * dk), -Math.PI / 2, Math.PI);
    wall(-0.6, 2.4, 43, new THREE.Color(0.45, 0.16, 0.03).multiplyScalar(city ? 3 : 0.35 + 0.65 * dk), Math.PI / 2, Math.PI);
    wall(-1.2, 0.5, 42.5, new THREE.Color(2.2, 2.4, 3.0));
    // big soft panels high up (the open sky's brightest part)
    const soft = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.65, 1.8).multiplyScalar(0.6 + 0.6 * dk), side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), soft);
      m.position.set(Math.cos(a) * 30, 30, Math.sin(a) * 30);
      m.lookAt(0, 0, 0);
      es.add(m);
    }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(48, 32), new THREE.MeshBasicMaterial({ color: city ? new THREE.Color(0.02, 0.02, 0.035) : place ? new THREE.Color(0.18, 0.2, 0.15) : new THREE.Color(0x0f2a12).lerp(new THREE.Color(0x2e5a1c), dk) }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -4;
    es.add(floor);
    if (t.floods) {
      const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 6.4).multiplyScalar(1 - 0.6 * dk) });
      for (let i = 0; i < 4; i++) {
        const a = ((i + 0.5) / 4) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), lamp);
        m.position.set(Math.cos(a) * 40, 30, Math.sin(a) * 40);
        m.lookAt(0, 0, 0);
        es.add(m);
      }
    }
    const pm = pm0 ?? new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(es, 0.02);
    if (!pm0) pm.dispose();
    // (the last one's let go only now: with nothing using them, its programs would be made again every time)
    this.envWas?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      if ((m.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) (m.material as THREE.Material).dispose();
    });
    this.envWas = es;
    return rt;
  }

  /** the sky for any time: a gradient dome with a horizon glow, the sun, drifting cumulus, stars */
  private sky(): THREE.Mesh {
    const m = (this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyU,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }',
      // (Chromebook mode draws this into a cube once and keeps it, so it can afford all of it: see skyFaces)
      fragmentShader: `
        uniform float uTime; uniform vec3 uSun; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uGlow; uniform vec3 uSunCol;
        uniform float uDisc; uniform float uCloud; uniform vec3 uCloudLit; uniform vec3 uCloudShade; uniform float uStars; uniform float uCity; uniform vec3 uMoon; uniform float uAurora; uniform float uRays;
        uniform float uDeck; uniform float uStorm; uniform float uMist; uniform float uFlash; uniform float uBoltK; uniform float uBoltAz; uniform float uBoltSeed; uniform float uPlace;
        varying vec3 vP;
        float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
        float fbm(vec2 p){
          #ifdef BB_CUBE
          // (a sky that has to be redrawn as it rolls past: two octaves; one that's kept gets all of them)
          if (uDeck >= 0.05) return n2(p) * 0.62 + n2(p * 2.03 + 7.1) * 0.38;
          #endif
          float a = 0.5, v = 0.0; for (int k = 0; k < 5; k++){ v += a*n2(p); p = p*2.03 + 7.1; a *= 0.5; } return v; }
        ${PLACE_SKY}
        ${PHOTO_GLSL}
        void main(){ vec3 d = normalize(vP); float h = d.y;
          if (uPlace > 0.5) {
            vec3 c = seaSky(d);
            #ifdef BB_CUBE
            // (kept as it will be shown: Chromebook mode's sky goes straight to the screen)
            c = pow(1.0 - exp(-c * 1.5), vec3(0.4545));
            // (blacks kept black: a square of itself mixed back in low down)
            c *= mix(c, vec3(1.0), smoothstep(0.05, 0.6, max(c.r, max(c.g, c.b))) * 0.8);
            c = max(mix(vec3(dot(c, vec3(0.21, 0.72, 0.07))), c, 1.35), 0.0);
            #endif
            gl_FragColor = vec4(c, 0.0);
            return;
          }
          float hp = max(h, 0.0);
          float sd = max(dot(d, uSun), 0.0);
          float az = atan(d.z, d.x);
          float cl = 0.6;
          vec3 c;
          #ifdef BB_CUBE
          // (the kept sky is the drawn one only: Chromebook mode puts the photograph's share over it itself)
          const float ph = 0.0; const vec3 pc = vec3(0.0);
          #else
          float ph = uPhoto; vec3 pc = vec3(0.0);
          if (ph > 0.001) {
            // a photographed sky (skies.ts), and the sun in it, which no photograph can hold
            pc = photoSky(d, uTime);
            pc += uSunCol * (pow(sd, 1600.0) * uDisc + pow(sd, 220.0) * min(uDisc, 1.0) * 0.55);
          }
          #endif
          if (ph > 0.999) c = pc;
          else {
          // the dome: zenith to horizon, the glow lying on the horizon (strongest toward the sun)
          c = mix(uHor, uZen, smoothstep(0.0, 0.6, pow(hp, 0.8)));
          float toward = pow(max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), normalize(vec3(uSun.x, 0.0, uSun.z) + 1e-4)), 0.0), 3.0);
          c += uGlow * exp(-hp * 7.0) * (0.25 + 0.75 * toward) * 0.55;
          // a city's light dome
          c += mix(vec3(0.42, 0.08, 0.34), vec3(0.08, 0.2, 0.5), 0.5 + 0.5 * sin(atan(d.z, d.x) * 2.0 + 0.6)) * (exp(-hp * 4.2) * 0.62 + exp(-hp * 14.0) * 0.5) * uCity;
          if (uCity > 0.5) {
            // a great moon hung low beside the tower, rose at its foot, cloud drawn across it
            vec3 mv = normalize(vec3(0.34, 0.4, -0.86));
            float mk = dot(d, mv);
            vec3 ml = d - mv * mk;
            float md = length(ml);
            float cr = n2(ml.xy * 26.0 + 5.0) * 0.6 + n2(ml.xy * 60.0) * 0.4;
            float veil = smoothstep(0.35, 0.75, n2(vec2(d.x * 5.0 + uTime * 0.004, h * 26.0)) * 0.7 + n2(vec2(d.x * 13.0, h * 60.0)) * 0.3) * 0.75;
            vec3 mc = mix(vec3(0.95, 0.42, 0.62), vec3(1.0, 0.9, 0.86), smoothstep(-0.11, 0.1, ml.y)) * (0.62 + 0.4 * cr);
            float dk = 1.0 - uDeck;
            c = mix(c, mc * 0.95, step(0.0, mk) * smoothstep(0.121, 0.118, md) * (1.0 - veil) * dk);
            c += vec3(0.62, 0.22, 0.5) * step(0.0, mk) * exp(-max(md - 0.118, 0.0) * 9.0) * 0.16 * dk;
          }
          // the sun's halo and disc
          c += uSunCol * (pow(sd, 8.0) * 0.45 + pow(sd, 64.0) * 0.5);
          // stars
          vec2 sp = vec2(atan(d.z,d.x)*120., h*240.);
          vec2 id = floor(sp); vec2 f = fract(sp)-0.5;
          float st = step(0.985, h21(id)) * (1.0 - smoothstep(0.0, 0.2, length(f))) * smoothstep(0.05,0.4,h);
          c += vec3(0.9,0.95,1.0) * st * (0.4 + 0.6*h21(id+3.1)) * uStars;
          // the galaxy: a dusty band of light across the night, with dark lanes through it
          #ifdef BB_LEAN
          if (false) {
          #else
          if (uStars > 0.01) {
          #endif
            vec3 gp = normalize(vec3(0.35, 0.55, 0.76));
            float band = exp(-pow(dot(d, gp) / 0.16, 2.0));
            float dust = fbm(vec2(atan(d.z, d.x) * 6.0, d.y * 9.0) + 3.0);
            float lane = smoothstep(0.35, 0.65, fbm(vec2(atan(d.z, d.x) * 14.0, d.y * 22.0) + 11.0));
            c += vec3(0.55, 0.5, 0.75) * band * (0.25 + 0.75 * dust) * (1.0 - 0.6 * lane) * 0.09 * uStars * smoothstep(0.0, 0.3, h);
            // a denser scatter of faint stars inside the band
            vec2 sp2 = vec2(atan(d.z, d.x) * 260.0, h * 520.0);
            float st2 = step(0.975, h21(floor(sp2) + 7.0)) * (1.0 - smoothstep(0.0, 0.3, length(fract(sp2) - 0.5)));
            c += vec3(0.8, 0.85, 1.0) * st2 * band * 0.5 * uStars;
            // the moon: a cratered disc with a soft halo
            float md = dot(d, uMoon);
            float disc = smoothstep(0.99955, 0.99968, md);
            vec3 mloc = d - uMoon * md;
            float crat = fbm(mloc.xy * 900.0 + mloc.z * 300.0);
            c = mix(c, vec3(0.95, 0.94, 0.88) * (0.75 + 0.35 * crat) * 1.6, disc * uStars * step(uCity, 0.5));
            c += vec3(0.5, 0.6, 0.85) * (pow(max(md, 0.0), 900.0) * 0.6 + pow(max(md, 0.0), 40.0) * 0.06) * uStars * step(uCity, 0.5);
            // a shooting star now and then (not in the kept sky)
            #ifndef BB_CUBE
            float sid = floor(uTime / 7.0);
            float sk = fract(uTime / 7.0);
            vec3 s0 = normalize(vec3(h21(vec2(sid, 1.0)) - 0.5, 0.5 + 0.4 * h21(vec2(sid, 2.0)), h21(vec2(sid, 3.0)) - 0.5));
            vec3 s1 = normalize(s0 + vec3(0.25, -0.12, 0.1));
            vec3 sh = normalize(mix(s0, s1, sk * 3.0));
            vec3 seg = s1 - s0;
            float along = clamp(dot(d - s0, seg) / dot(seg, seg), 0.0, sk * 3.0);
            float sdist = length(d - (s0 + seg * along));
            c += vec3(1.0) * (1.0 - smoothstep(0.0, 0.0025, sdist)) * smoothstep(sk * 3.0 - 0.5, sk * 3.0, along) * step(sk, 0.33) * uStars * 0.8;
            #endif
          }
          // aurora: curtains of green and violet light rippling across the north of the sky
          #ifdef BB_LEAN
          if (false) {
          #else
          if (uAurora > 0.01 && h > 0.0) {
          #endif
            vec3 aur = vec3(0.0);
            for (int k = 0; k < 3; k++) {
              float fk = float(k);
              vec2 ap = d.xz / (h + 0.25) * (1.4 + fk * 0.35);
              float x = ap.x * 1.2 + sin(ap.y * 1.7 + uTime * 0.12 + fk) * 0.6 + n2(vec2(ap.y * 2.0, uTime * 0.05 + fk)) * 0.8;
              float curtain = exp(-pow((ap.y + 0.9 - fk * 0.35 + sin(x * 1.3 + uTime * 0.2) * 0.25) / 0.18, 2.0));
              float rays = 0.45 + 0.55 * pow(n2(vec2(x * 9.0, uTime * 0.4 + fk * 5.0)), 2.0);
              aur += mix(vec3(0.1, 1.0, 0.45), vec3(0.6, 0.25, 1.0), smoothstep(0.15, 0.6, h + fk * 0.08)) * curtain * rays;
            }
            c += aur * uAurora * 0.32 * smoothstep(0.03, 0.25, h) * (1.0 - smoothstep(0.75, 0.95, h));
          }
          // a thin high veil of cirrus, combed out by the wind (fair weather)
          #ifndef BB_LEAN
          if (uDeck < 0.99 && h > 0.0) {
            vec2 hc = d.xz / max(h + 0.3, 0.05) * vec2(0.7, 2.6) + vec2(uTime * 0.003, 0.0);
            float ci = smoothstep(0.52, 0.86, fbm(hc * 1.3 + 20.0)) * smoothstep(0.05, 0.35, h) * (1.0 - uDeck) * 0.32;
            c = mix(c, uCloudLit * 1.04 + uSunCol * pow(sd, 4.0) * 0.35, ci);
          }
          #endif
          // cumulus, drifting: each puff lit on the side toward the sun and shaded through its body
          // (a second look a little sunward: denser there means this side's in its own shade), flat
          // dark bases, the thin edges near the sun silver
          float wind = uTime * (0.006 + uStorm * 0.03);
          vec2 cp = d.xz / max(h + 0.12, 0.05) * 1.6 + vec2(wind, wind * 0.33);
          float thr = mix(0.7, 0.36, uCloud);
          float dens = fbm(cp);
          cl = smoothstep(thr, thr + 0.2, dens) * smoothstep(0.01, 0.2, h);
          #ifdef BB_LEAN
          float lightK = smoothstep(0.3, 0.75, fbm(cp + vec2(0.35, 0.2)));
          #else
          vec2 sdir = normalize(uSun.xz + 1e-4) * 0.11;
          float lightK = clamp(0.6 + (dens - fbm(cp + sdir)) * 5.0, 0.0, 1.0);
          #endif
          float body = smoothstep(thr, thr + 0.42, dens);
          vec3 cloudC = mix(uCloudShade, uCloudLit, lightK) * mix(1.06, 0.8, body);
          cloudC *= 1.0 + pow(sd, 5.0) * 0.8;
          // (edges near the sun glow with it)
          cloudC += uSunCol * (pow(sd, 14.0) * (1.0 - cl) * 1.5 + pow(sd, 5.0) * cl * (1.0 - cl) * 2.2);
          c = mix(c, cloudC, cl * 0.94);
          c += uSunCol * pow(sd, 1600.0) * uDisc * (1.0 - cl * 0.85);
          // rain, a storm: a low grey deck over all of it, rolling past (fast and ragged in a storm),
          // darker scud under it, the far sky lost in the rain
          if (uDeck > 0.01) {
            vec2 dp = d.xz / max(h + 0.08, 0.04) * 0.85 + vec2(uTime * (0.012 + 0.05 * uStorm), uTime * 0.004);
            float dd = fbm(dp);
            #ifdef BB_CUBE
            float dd2 = dd;
            float scud = 0.0;
            #else
            float dd2 = fbm(dp * 2.3 + 5.0 + uTime * 0.01);
            float scud = smoothstep(0.48, 0.74, fbm(dp * 1.6 + vec2(uTime * (0.03 + 0.08 * uStorm), 2.0)));
            #endif
            vec3 deckC = mix(uCloudShade, uCloudLit, smoothstep(0.25, 0.78, dd * 0.65 + dd2 * 0.35));
            deckC = mix(deckC, uCloudShade * 0.55, scud * (0.45 + 0.3 * uStorm));
            // (the rain hanging under it in veils toward the horizon)
            float veil = (0.6 + 0.4 * n2(vec2(az * 9.0, uTime * 0.04))) * (1.0 - smoothstep(0.0, 0.25, h));
            deckC = mix(deckC, uHor, veil * 0.5);
            c = mix(c, deckC, uDeck * smoothstep(-0.08, 0.1, h));
          }
          c = mix(c, pc, ph);
          }
          #ifndef BB_CUBE
          ${SKY_BOLT}
          #endif
          // rays fanning out from a low sun through the gaps in the clouds
          if (uRays > 0.01 && ph < 0.999) {
            vec3 sv = normalize(uSun);
            vec3 ra = normalize(cross(sv, vec3(0.0, 1.0, 0.0)));
            vec3 rb = cross(ra, sv);
            vec3 dl = d - sv * dot(d, sv);
            float ang = atan(dot(dl, rb), dot(dl, ra));
            float beams = pow(n2(vec2(ang * 9.0, 0.5 + uTime * 0.02)), 3.0) * 1.4 + pow(n2(vec2(ang * 23.0, 3.0)), 4.0);
            float near = pow(sd, 3.0) * (1.0 - pow(sd, 400.0));
            c += uSunCol * beams * near * uRays * (1.0 - ph) * 0.35 * smoothstep(-0.05, 0.1, h);
          }
          // fog: the sky lost in the air (all of it at the horizon, most of it overhead), the sun a
          // soft glow through it
          if (uMist > 0.001) {
            c = mix(c, uHor * (1.0 + 0.12 * smoothstep(0.0, 0.8, h)), uMist * (1.0 - 0.3 * smoothstep(0.05, 0.9, h)));
            c += uSunCol * (pow(sd, 1600.0) * uDisc * 0.5 + pow(sd, 30.0) * 0.35 * step(0.5, uDisc)) * uMist;
          }
          // below the horizon: the ground's shade
          c = mix(c, uHor * 0.35, smoothstep(0.0, -0.15, h));
          #ifdef BB_CUBE
          gl_FragColor = vec4(c, cl);
          #else
          gl_FragColor = vec4(c, 1.);
          #endif
          }`,
    }));
    const geo = new THREE.SphereGeometry(900, 48, 24);
    let s = new THREE.Mesh(geo, m);
    if (this.lean) {
      // Chromebook mode: the sky (noise for the clouds, the deck, the stars, on every pixel of it) is
      // drawn into a small cube, a strip a frame, and the screen's sky is one look-up into that; the
      // lightning stays live on top (the cube's alpha is the cloud cover it lights)
      const rt = new THREE.WebGLCubeRenderTarget(SKY_CUBE, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      const cm = m.clone();
      cm.uniforms = this.skyU;
      cm.defines = { BB_CUBE: '' };
      const cs = new THREE.Scene();
      const cmesh = new THREE.Mesh(geo, cm);
      cmesh.frustumCulled = false;
      cs.add(cmesh);
      const cc = new THREE.CubeCamera(1, 2000, rt);
      cc.coordinateSystem = this.renderer.coordinateSystem;
      cc.updateCoordinateSystem();
      cc.updateMatrixWorld(true);
      this.skyCube = { rt, scene: cs, cams: cc.children as THREE.PerspectiveCamera[], face: 0, dirty: true };
      s = new THREE.Mesh(
        geo,
        (this.leanSky = new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          defines: { BB_GRADE: '' },
          uniforms: { ...this.skyU, tSky: { value: rt.texture }, uGr: GRADE_U },
          // (where to look in the photograph worked out at the dome's corners: it's a straight line between them)
          vertexShader: `varying vec3 vP; varying vec2 vPh, vPh2; uniform vec4 uPhotoSun, uPhotoSun2;
            vec2 at(vec4 sun){
              float e = max((uv.y - 0.5) * 3.14159265, -0.069);
              e = e < sun.w ? e * sun.y / sun.w : sun.y + (e - sun.w) * (1.5708 - sun.y) / (1.5708 - sun.w);
              return vec2(0.5 - uv.x - sun.z + sun.x, 1.0 - (1.5708 - e) / 1.6406);
            }
            void main(){ vP = position;
              vPh = at(uPhotoSun); vPh2 = at(uPhotoSun2);
              vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
          fragmentShader: `${MIST_GLSL}${DYE_GLSL}
            uniform sampler2D tPhoto, tPhoto2; uniform float uPhoto, uPhotoMix; uniform vec3 uPhotoGain, uPhotoGain2; uniform vec4 uPhotoSun; varying vec2 vPh, vPh2;
            uniform float uMist; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uDisc;
            uniform samplerCube tSky; uniform float uCity; uniform float uLift; uniform float uDeck; uniform float uFlash; uniform float uBoltK; uniform float uBoltAz; uniform float uBoltSeed;
            varying vec3 vP;
            float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
            float n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
              return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
            void main(){ vec3 d = normalize(vP); float h = d.y;
              vec3 shot = vec3(0.0);
              if (uPhoto > 0.001) {
                // (a photograph: read straight off, no cube between)
                vec3 c = texture2D(tPhoto, vPh).rgb;
                c *= c * uPhotoGain;
                if (uPhotoMix > 0.001) { vec3 b = texture2D(tPhoto2, vPh2).rgb; c = mix(c, b * b * uPhotoGain2, uPhotoMix); }
                if (uPhotoDye > 0.5) c = dyed(c, d, uPhotoSun);
                float sd = max(dot(d, uSun), 0.0), cl = 0.6;
                c = mix(c, uHor, uMist * (1.0 - 0.3 * smoothstep(0.05, 0.9, h)));
                c += uSunCol * (pow(sd, 1600.0) * uDisc + pow(sd, 90.0) * min(uDisc, 1.0) * 0.45);
                float az = atan(d.z, d.x);
                ${SKY_BOLT}
                gl_FragColor = vec4(c, 1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                if (uPhoto > 0.999) return;
                shot = gl_FragColor.rgb;
              }
              vec4 sk = textureCube(tSky, d); vec3 c = sk.rgb * (1.0 + 1.1 * uCity); float cl = sk.a;
              // (Chromebook mode's grade has no haze or bloom over it: by day the blue came out hard and dark)
              // (only the blue of it: cloud and rain stay grey, or they came out green)
              c = mix(c, mix(c, vec3(dot(c, vec3(0.3, 0.45, 0.25))), 0.1) * mix(vec3(1.32), vec3(1.25, 1.75, 1.2), smoothstep(0.16, 0.5, (c.b - c.r) / max(c.b, 1e-3))), uLift);
              float az = atan(d.z, d.x);
              ${SKY_BOLT}
              gl_FragColor = vec4(mix(c, shot, uPhoto), 1.); }`,
        })),
      );
    }
    // (drawn after everything opaque: it sits at the far plane, so the depth test skips every pixel the
    // stadium already covers; drawn first, it shaded the whole screen only to be painted over)
    s.renderOrder = 100;
    s.frustumCulled = false;
    // (always round whoever's looking: from up in the stands the sun would otherwise hang degrees off its light)
    s.onBeforeRender = (_r, _s, cam) => void s.matrixWorld.copyPosition(cam.matrixWorld);
    return s;
  }

  /** Chromebook mode's sky cube: brought up to date a strip every few frames, all of it in two seconds (the
   * whole cube at once when the look changes) */
  private skyCube: { rt: THREE.WebGLCubeRenderTarget; scene: THREE.Scene; cams: THREE.PerspectiveCamera[]; face: number; dirty: boolean } | null = null;
  private skyN = 0;
  /** the light is moving and the drawn sky is (or is about to be) in it: its cube kept up with it */
  rolling = false;
  private skyFaces(): void {
    const sc = this.skyCube;
    if (!sc || (PHOTO_U.uPhoto.value > 0.999 && !this.rolling)) return;
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const rt = sc.rt;
    const h = rt.width / SKY_STRIPS;
    if (sc.dirty) {
      rt.scissorTest = false;
      for (let f = 0; f < 6; f++) {
        r.setRenderTarget(rt, f);
        r.render(sc.scene, sc.cams[f]);
      }
      sc.dirty = false;
    } else {
      // (fair weather's clouds hang still: they'd take minutes to cross the sky, and not a pass is spent on them)
      if (!this.rolling && this.skyU.uDeck.value < 0.05 && this.skyU.uAurora.value < 0.01) return;
      // (not every frame: each strip is a pass of its own, which costs the browser more than the strip does)
      if (this.skyN++ % (this.skyU.uStorm.value > 0 ? 4 : 8)) return;
      rt.scissorTest = true;
      rt.scissor.set(0, (sc.face % SKY_STRIPS) * h, rt.width, h);
      const f = Math.floor(sc.face / SKY_STRIPS);
      r.setRenderTarget(rt, f);
      r.render(sc.scene, sc.cams[f]);
      sc.face = (sc.face + 1) % (6 * SKY_STRIPS);
    }
    r.setRenderTarget(prev);
  }
}

/** whose grade a light has: its weather's by day, else its time's */
const gradeOf = (t: TimeLook): string => (t.wx === 'rain' || t.wx === 'storm' || t.wx === 'cloudy' || t.wx === 'fog' || t.wx === 'blizzard' ? (t.day > 0.2 ? t.wx : 'night') : t.id);

/** where Chromebook mode keeps the resolution scale it settled on */
const SCALE_KEY = 'boost.lean.scale';

/** Chromebook mode's sky cube, texels a face (a face spans 90°: about a third of the screen's sharpness,
 * plenty for clouds, haze and a moon), and the strips each is redrawn in */
const SKY_CUBE = 448;
const SKY_STRIPS = 4;

/** lightning in the sky (needs d, h, az, cl: the cloud cover there, and the sky uniforms): the cloud lit from
 * inside, brightest round the strike, and the bolt itself, a forked line from the deck down behind the stands */
const SKY_BOLT = /* glsl */ `
  if (uFlash > 0.001 || uBoltK > 0.001) {
    float da = mod(az - uBoltAz + 3.14159265, 6.2831853) - 3.14159265;
    float near = exp(-da * da * 3.0);
    c += vec3(0.62, 0.66, 0.86) * uFlash * (0.25 + 0.75 * near) * (0.4 + 0.8 * cl + 0.6 * uDeck) * smoothstep(-0.05, 0.2, h);
    float top = 0.5 + 0.18 * h21(vec2(uBoltSeed, 1.0));
    float hh = clamp(h / top, 0.0, 1.0);
    // (a jagged walk down: big kinks, then small ones)
    float off = (n2(vec2(h * 14.0, uBoltSeed)) - 0.5) * 0.12 + (n2(vec2(h * 60.0, uBoltSeed + 3.0)) - 0.5) * 0.03 + (n2(vec2(h * 220.0, uBoltSeed + 6.0)) - 0.5) * 0.008 + (hh - 0.5) * 0.1 * (h21(vec2(uBoltSeed, 2.0)) - 0.5);
    float x = da - off;
    float inH = step(h, top) * smoothstep(-0.03, 0.0, h);
    float bolt = (exp(-x * x / 0.000014) * 7.0 + exp(-x * x / 0.0012) * 0.7) * inH;
    // (a fork off to one side, part of the way down)
    float fy = top * (0.5 + 0.25 * h21(vec2(uBoltSeed, 4.0)));
    float fx = x - (fy - h) * (0.35 + 0.3 * h21(vec2(uBoltSeed, 5.0))) * sign(h21(vec2(uBoltSeed, 8.0)) - 0.5) - (n2(vec2(h * 70.0, uBoltSeed + 9.0)) - 0.5) * 0.03;
    float fork = (exp(-fx * fx / 0.000008) * 4.0 + exp(-fx * fx / 0.0006) * 0.3) * step(h, fy) * step(fy - 0.2, h);
    c += vec3(0.82, 0.86, 1.0) * (bolt + fork) * uBoltK;
  }
`;

/** the low-end Intel graphics in budget Chromebooks (Celeron/Pentium: Braswell, Apollo Lake, Gemini
 * Lake, Jasper Lake), by the renderer string ANGLE reports */
const WEAK_GPU = /\b(U?HD Graphics (40[05]|50[05]|60[05]))\b|\((JSL|GLK|APL|BSW|BYT)\b|Gemini ?Lake|Apollo ?Lake|Jasper ?Lake|Braswell|Bay ?Trail/i;
/** the GPU's name, from a throwaway context (the renderer's own context has to be made knowing it) */
function probeGpu(): string {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return '';
    const d = gl.getExtension('WEBGL_debug_renderer_info');
    const name = d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/** sim (cm, z up) → three (m, y up) */
export function toThree(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(x * S, z * S, -y * S);
}
