import * as THREE from 'three';
import { BloomEffect, BlendFunction, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { TAAPass } from '../../marbles/post-taa.ts';
import { lampHeads, lampUniforms } from '../world/lamplight';

/**
 * The camera: HDR render → contact AO (where walls meet pavement, under cars and awnings) →
 * temporal AA (window grids, railings and palm fronds stop crawling) → bloom (sun glints, neon,
 * headlights) → AgX → a warm coastal grade, a lens's falloff and a little grain.
 */
class GradeEffect extends Effect {
  constructor() {
    super(
      'PalmeraGrade',
      /* glsl */ `
      uniform float uTime;
      uniform float uNight;
      uniform float uGold;
      float gh( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
      void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
        vec3 c = inputColor.rgb;
        float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
        // warm highlights, teal shadows (less of both at night, where the lamps already do it)
        float k = 1.0 - uNight * 0.6;
        // (kept subtle: a strong teal in the shadows turned every shaded road navy by late afternoon)
        c += ( vec3( 1.0, 0.92, 0.8 ) - 1.0 ) * 0.22 * k * smoothstep( 0.4, 1.0, l );
        // (as a tint, not an offset: subtracting a fixed amount of red took all of it out of deep shade -
        // a shaded road came out navy blue)
        c *= mix( vec3( 1.0 ), vec3( 0.95, 0.99, 1.02 ), 0.3 * k * ( 1.0 - smoothstep( 0.0, 0.45, l ) ) );
        // golden hour: the low sun's light pushed warm through the midtones and highlights, the shade a
        // touch cooler and the colour a little richer (AgX had muted the orange sun to cream)
        float gm = smoothstep( 0.22, 0.68, l );
        c *= mix( vec3( 1.0 ), mix( vec3( 0.94, 0.98, 1.06 ), vec3( 1.15, 0.98, 0.78 ), gm ), uGold );
        c = mix( vec3( l ), c, 1.09 + 0.1 * uGold );
        // contrast about mid-grey, eased off in the deepest shade (it pushed everything under ~3% to black)
        // (night keeps its deep blacks)
        c = mix( c, ( c - 0.5 ) * 1.12 + 0.5, max( smoothstep( 0.03, 0.25, l ), uNight ) );
        float g = gh( uv * vec2( 1931.0, 1171.0 ) + fract( uTime * 13.7 ) * 97.0 ) - 0.5;
        c += g * 0.01;
        outputColor = vec4( clamp( c, 0.0, 1.0 ), inputColor.a );
      }`,
      { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uTime', new THREE.Uniform(0)], ['uNight', new THREE.Uniform(0)], ['uGold', new THREE.Uniform(0)]]) },
    );
  }
  set(t: number, night: number, gold = 0) {
    this.uniforms.get('uTime')!.value = t;
    this.uniforms.get('uNight')!.value = night;
    this.uniforms.get('uGold')!.value = gold;
  }
}

class ExposureEffect extends Effect {
  constructor() {
    super('PalmeraExposure', /* glsl */ `
      uniform float uExposure;
      void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) { outputColor = vec4( inputColor.rgb * uExposure, inputColor.a ); }`,
      { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uExposure', new THREE.Uniform(1)]]) });
  }
  set value(v: number) {
    this.uniforms.get('uExposure')!.value = v;
  }
}

/**
 * Light shafts: from each pixel march toward the sun on screen and count the open sky (depth at the
 * far plane) along the way; sunlight is added in proportion, so rays fan out through palm fronds and
 * between towers. Strongest with a low sun in front of you.
 */
class ShaftsEffect extends Effect {
  constructor() {
    super(
      'PalmeraShafts',
      /* glsl */ `
      uniform vec2 uSun;
      uniform vec3 uSunCol;
      uniform float uStrength;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        if (uStrength <= 0.001) { outputColor = inputColor; return; }
        vec2 d = uSun - uv;
        // far from the sun the shafts fade to nothing: skip the 36-tap march there (most of the screen)
        float fall = exp(-length(d * vec2(1.0, 0.6)) * 1.6);
        if (fall * uStrength < 0.012) { outputColor = inputColor; return; }
        const int N = 36;
        vec2 st = d / float(N) * 0.9;
        // interleaved gradient noise, not white noise: its error spreads into a fine even dither instead
        // of the sparkling grain white noise left in the shafts (TAA runs before this pass, so nothing
        // averages it away)
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        vec2 p = uv + st * j;
        vec3 acc = vec3(0.0);
        float w = 1.0, wsum = 0.0, skyN = 0.0;
        for (int i = 0; i < N; i++) {
          p += st;
          vec2 q = clamp(p, vec2(0.001), vec2(0.999));
          float sky = step(1500.0, -getViewZ(readDepth(q)));
          vec3 c = texture2D(inputBuffer, q).rgb;
          // the brighter the sky there (the glow round the sun), the more it carries
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          acc += (c * smoothstep(0.0, 1.0, lum) + uSunCol * 1.6) * sky * w;
          skyN += sky;
          wsum += w;
          w *= 0.965;
        }
        acc /= wsum;
        vec3 add = acc * mix(vec3(1.0), uSunCol, 0.6) * fall * uStrength;
        // shafts are light broken up by things in the way; where the march toward the sun is open sky all
        // the way there's nothing to break it up and the sum only laid a flat milky veil over the view
        float f = skyN / float(N);
        add *= mix(0.3, 1.0, clamp(4.0 * f * (1.0 - f) + (1.0 - f), 0.0, 1.0));
        // the shafts show in the air in front of things, not as a glow on open sky
        float vz = -getViewZ(depth);
        add *= mix(1.0, 0.35, step(1500.0, vz));
        // and the light scattered toward you grows with the depth of air in front of the surface: a house
        // 40 m off keeps its contrast, the skyline a kilometre away softens (the whole street used to go
        // a flat milky beige facing a low sun)
        add *= mix(0.18, 1.0, 1.0 - exp(-vz / 140.0));
        // (and a street 10-40 m off still went milky toward a low afternoon sun: there's barely any air
        // between you and it - most of the veil belongs to the far blocks and the skyline)
        add *= mix(0.3, 1.0, smoothstep(15.0, 160.0, vz));
        outputColor = vec4(inputColor.rgb + add, inputColor.a);
      }`,
      {
        attributes: EffectAttribute.DEPTH,
        uniforms: new Map<string, THREE.Uniform>([
          ['uSun', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
          ['uSunCol', new THREE.Uniform(new THREE.Color(1, 0.8, 0.5))],
          ['uStrength', new THREE.Uniform(0)],
        ]),
      },
    );
  }
  private readonly v = new THREE.Vector3();
  set(camera: THREE.PerspectiveCamera, sunDir: THREE.Vector3, sunCol: THREE.Color, day: number, sunset: number) {
    const v = this.v.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
    const camFwd = new THREE.Vector3();
    camera.getWorldDirection(camFwd);
    const facing = THREE.MathUtils.smoothstep(camFwd.dot(sunDir), 0.05, 0.6);
    const onScreen = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(v.x), Math.abs(v.y)), 1.1, 1.9);
    (this.uniforms.get('uSun')!.value as THREE.Vector2).set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    (this.uniforms.get('uSunCol')!.value as THREE.Color).copy(sunCol);
    const lowSun = THREE.MathUtils.smoothstep(sunDir.y, -0.02, 0.06) * (1 - THREE.MathUtils.smoothstep(sunDir.y, 0.12, 0.45));
    // shafts are a ground-level thing, broken up by buildings; from a roof or a helicopter they'd lay a
    // milky veil over the whole city, so they fade out with height
    const high = 1 / (1 + Math.max(0, camera.position.y - 15) / 20);
    this.uniforms.get('uStrength')!.value = 0.95 * day * facing * onScreen * (0.35 + 0.65 * Math.max(lowSun, sunset)) * high;
  }
}

/**
 * Wet ground reflections: on a rainy street every ground pixel reflects the view ray off the road
 * (flat, normal up), marches it through the depth buffer and picks up whatever it meets: lit windows,
 * neon, lamps and headlights smear across the tarmac. Puddles reflect fully, the rest of the road
 * a little; Fresnel makes it strongest at a glancing angle.
 */
class WetReflectEffect extends Effect {
  constructor() {
    super(
      'PalmeraWet',
      /* glsl */ `
      uniform float uWet;
      uniform float uT;
      uniform mat4 uProj;
      uniform mat4 uProjInv;
      uniform mat4 uView;
      uniform mat4 uViewInv;
      uniform vec3 uLamps[24];
      uniform int uLampN;
      uniform float uLampOn;
      float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
      // after dark, the lit city mirrored in the harbour as long streaks running down the water toward you:
      // ripples tilt each glint's reflection up or down, so one window or lamp is smeared vertically over a
      // band of the water below it. Gathered straight up the screen from the reflection angle of flat
      // water toward the horizon, keeping only what's brighter than the night sky; a glint pattern drawn
      // out across the view breaks each streak into flecks. (The water up close used to be plain black
      // with the whole skyline lit beyond it.)
      vec3 nightStreaks(vec3 wp, vec3 V, vec3 cam, float j) {
        float e0 = max(-V.y, 0.0);
        vec2 hd = normalize(V.xz);
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          float e = max(0.0015, e0 - 0.22 + 0.25 * (float(i) + j) / 12.0);
          vec4 cs = uProj * uView * vec4(cam + normalize(vec3(hd.x, e, hd.y)) * 600.0, 1.0);
          if (cs.w <= 0.0) continue;
          vec2 suv = cs.xy / cs.w * 0.5 + 0.5;
          if (suv.y > 0.999 || suv.x < 0.0 || suv.x > 1.0) continue;
          acc += max(texture2D(inputBuffer, suv).rgb - 0.16, 0.0);
        }
        vec2 q = vec2(dot(wp.xz, vec2(-hd.y, hd.x)) * 0.55, dot(wp.xz, hd) * 5.0);
        float glint = smoothstep(0.35, 0.85, wn(q)) * 1.6 + 0.15;
        return min(acc / 12.0 * 5.0, vec3(1.2)) * glint * uLampOn;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        outputColor = inputColor;
        float vz = -getViewZ(depth);
        if (vz > 300.0) return;
        vec4 cp = uProjInv * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec3 vp = cp.xyz / cp.w;
        vec3 wp = (uViewInv * vec4(vp, 1.0)).xyz;
        // the sea, rain or shine: the boats, piers and waterfront mirrored in it (it only ever mirrored
        // the sky, so every hull sat on plain bright water)
        bool seaAny = abs(wp.y + 0.8) < 0.12;
        bool sea = seaAny && vz < 200.0;
        if (seaAny && uLampOn > 0.01) {
          vec3 cam0 = (uViewInv * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float jj = fract(wh(floor(uv * resolution)) + uT * 0.618034);
          outputColor.rgb += nightStreaks(wp, normalize(wp - cam0), cam0, jj) * (1.0 - smoothstep(220.0, 300.0, vz));
          if (!sea) return;
        }
        if (vz > 260.0) return;
        float wetK = sea ? 1.0 : uWet;
        if (wetK < 0.02) return;
        if (!sea) {
          if (wp.y > 0.3 || wp.y < -0.3) return;
          // not the beach, not lawns: tarmac, paving and concrete
          if (wp.x > 676.0) return;
          if (inputColor.g > inputColor.r * 1.12 && inputColor.g > inputColor.b * 1.1) return;
        }
        vec3 cam = (uViewInv * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 V = normalize(wp - cam);
        // a touch of ripple so the reflection isn't a perfect mirror (more on the open water)
        vec2 rp = wp.xz * (sea ? 1.4 : 3.0);
        float rk = sea ? 0.11 : 0.05;
        vec3 N = normalize(vec3((wn(rp) - 0.5) * rk, 1.0, (wn(rp + 9.1) - 0.5) * rk));
        vec3 R = reflect(V, N);
        float pud = sea ? 1.0 : mix(0.4, 1.0, smoothstep(0.52, 0.7, wn(wp.xz * 0.12 + 7.0)));
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-V, vec3(0.0, 1.0, 0.0)), 0.0), 5.0);
        // the street lamps mirrored in the wet road: each lamp head is a glossy highlight, narrow across
        // and drawn out toward you (a rough wet surface spreads a reflection along the view, not across
        // it) - worked out from where the lamps are, so they show whether or not the head is on screen
        vec3 lampAdd = vec3(0.0);
        if (uLampOn > 0.01 && uLampN > 0) {
          // a calmer surface for the lamps than for the SSR: the full ripple bent their narrow highlight
          // into wriggling snakes near the camera
          vec3 Rl = reflect(V, normalize(vec3(N.x * 0.3, 1.0, N.z * 0.3)));
          vec3 T = normalize(cross(Rl, vec3(0.0, 1.0, 0.0)));
          vec3 B = cross(T, Rl);
          float acc = 0.0;
          for (int i = 0; i < 24; i++) {
            if (i >= uLampN) break;
            vec3 L = uLamps[i] - wp;
            float dl = length(L);
            vec3 Ld = L / dl;
            if (dot(Ld, Rl) < 0.85) continue;
            float a = dot(Ld, T), b = dot(Ld, B);
            acc += exp(-a * a / 0.00028 - b * b / 0.008) * (1.0 - smoothstep(90.0, 150.0, dl));
          }
          lampAdd = vec3(1.0, 0.72, 0.42) * acc * uLampOn * wetK * pud * (0.2 + 0.8 * fres) * 1.8 * (1.0 - smoothstep(150.0, 260.0, vz));
        }
        float t = 0.4;
        float j = fract(wh(floor(uv * resolution)) + uT * 0.618034);
        vec3 hit = vec3(0.0);
        float found = 0.0;
        for (int i = 0; i < 26; i++) {
          vec3 sp = wp + R * t * (1.0 + j * 0.25);
          vec4 cs = uProj * uView * vec4(sp, 1.0);
          if (cs.w <= 0.0) break;
          vec2 suv = cs.xy / cs.w * 0.5 + 0.5;
          if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) break;
          float sz = -getViewZ(readDepth(suv));
          float dz = cs.w - sz;
          if (dz > 0.05 && dz < 0.6 + t * 0.12) {
            // refine between the last miss and this hit
            float a = t / 1.28, b = t;
            for (int k = 0; k < 5; k++) {
              float m = (a + b) * 0.5;
              vec4 mc = uProj * uView * vec4(wp + R * m * (1.0 + j * 0.25), 1.0);
              vec2 muv = mc.xy / mc.w * 0.5 + 0.5;
              if (mc.w - -getViewZ(readDepth(muv)) > 0.0) { b = m; suv = muv; } else a = m;
            }
            hit = texture2D(inputBuffer, suv).rgb;
            // fade toward the screen edges, where the reflected thing would be cut off
            vec2 e = smoothstep(vec2(0.0), vec2(0.08), suv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - suv);
            found = e.x * e.y * (1.0 - float(i) / 26.0 * 0.5);
            break;
          }
          t *= 1.28;
        }
        float k = clamp(fres * 1.4, 0.0, 1.0) * wetK * pud * found * (1.0 - smoothstep(150.0, 260.0, vz));
        // water: a reflection about as strong as the sky's in it already, so a hull mirrors as a darker or
        // brighter shape in the water rather than a second picture pasted on
        if (sea) k = clamp(0.12 + fres * 1.1, 0.0, 0.8) * found * (1.0 - smoothstep(120.0, 200.0, vz));
        outputColor = vec4(mix(outputColor.rgb, hit, k * 0.85) + hit * k * 0.15 + lampAdd, inputColor.a);
      }`,
      {
        attributes: EffectAttribute.DEPTH,
        uniforms: new Map<string, THREE.Uniform>([
          ['uWet', new THREE.Uniform(0)],
          ['uT', new THREE.Uniform(0)],
          ['uProj', new THREE.Uniform(new THREE.Matrix4())],
          ['uProjInv', new THREE.Uniform(new THREE.Matrix4())],
          ['uView', new THREE.Uniform(new THREE.Matrix4())],
          ['uViewInv', new THREE.Uniform(new THREE.Matrix4())],
          ['uLamps', new THREE.Uniform(Array.from({ length: 24 }, () => new THREE.Vector3()))],
          ['uLampN', new THREE.Uniform(0)],
          ['uLampOn', lampUniforms.uLampOn as unknown as THREE.Uniform],
        ]),
      },
    );
  }
  private frame = 0;
  private lampAt = new THREE.Vector3(1e9, 0, 0);
  set(camera: THREE.PerspectiveCamera, wet: number) {
    this.uniforms.get('uWet')!.value = wet;
    // the 24 lamps nearest the camera, re-picked when it has moved 8 m
    if (lampHeads.length && camera.position.distanceToSquared(this.lampAt) > 64) {
      this.lampAt.copy(camera.position);
      const c = camera.position;
      const near = lampHeads
        .map((l) => ({ l, d: (l.x - c.x) ** 2 + (l.z - c.z) ** 2 }))
        .filter((o) => o.d < 150 * 150)
        .sort((a, b) => a.d - b.d)
        .slice(0, 24);
      const arr = this.uniforms.get('uLamps')!.value as THREE.Vector3[];
      near.forEach((o, i) => arr[i].copy(o.l));
      this.uniforms.get('uLampN')!.value = near.length;
    }
    this.uniforms.get('uT')!.value = this.frame++ % 64;
    (this.uniforms.get('uProj')!.value as THREE.Matrix4).copy(camera.projectionMatrix);
    (this.uniforms.get('uProjInv')!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (this.uniforms.get('uView')!.value as THREE.Matrix4).copy(camera.matrixWorldInverse);
    (this.uniforms.get('uViewInv')!.value as THREE.Matrix4).copy(camera.matrixWorld);
  }
}

/**
 * Speed blur: at high speed in a car the picture streaks toward the middle of the screen, more at
 * the edges than the centre, so the road ahead stays sharp. Off (an early return) below the threshold.
 */
class SpeedBlurEffect extends Effect {
  constructor() {
    super(
      'PalmeraSpeedBlur',
      /* glsl */ `
      uniform float uAmount;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        if (uAmount <= 0.001) { outputColor = inputColor; return; }
        vec2 d = vec2(0.5, 0.52) - uv;
        float r = length(d * vec2(1.6, 1.0));
        float m = smoothstep(0.18, 0.75, r) * uAmount;
        if (m <= 0.002) { outputColor = inputColor; return; }
        const int N = 10;
        vec2 st = d * m * 0.07 / float(N);
        float j = fract(sin(dot(uv * 711.3, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 p = uv + st * j;
        vec3 acc = inputColor.rgb;
        for (int i = 0; i < N; i++) {
          p += st;
          acc += texture2D(inputBuffer, p).rgb;
        }
        outputColor = vec4(acc / float(N + 1), inputColor.a);
      }`,
      { uniforms: new Map<string, THREE.Uniform>([['uAmount', new THREE.Uniform(0)]]) },
    );
  }
  set(amount: number) {
    this.uniforms.get('uAmount')!.value = amount;
  }
}

export class Post {
  readonly speedBlur = new SpeedBlurEffect();
  readonly wetRefl = new WetReflectEffect();
  readonly shafts = new ShaftsEffect();
  readonly exposure = new ExposureEffect();
  readonly composer: EffectComposer;
  readonly ao: N8AOPostPass;
  readonly taa: TAAPass;
  readonly grade = new GradeEffect();
  readonly bloom: BloomEffect;
  private readonly size = new THREE.Vector2();
  wet = 0;

  constructor(readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera) {
    const c = (this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 }));
    c.addPass(new RenderPass(scene, camera));
    const ao = (this.ao = new N8AOPostPass(scene, camera, 1, 1));
    ao.configuration.aoRadius = 1.6;
    ao.configuration.distanceFalloff = 1.0;
    ao.configuration.intensity = 2.2;
    ao.configuration.gammaCorrection = false;
    ao.configuration.halfRes = true;
    ao.configuration.depthAwareUpsampling = true;
    ao.configuration.color = new THREE.Color(0x0b0a09);
    ao.setQualityMode('Performance');
    (ao as unknown as { autoDetectTransparency: boolean }).autoDetectTransparency = false;
    ao.configuration.transparencyAware = false;
    c.addPass(ao);
    c.addPass((this.taa = new TAAPass()));
    this.bloom = new BloomEffect({ mipmapBlur: true, levels: 6, luminanceThreshold: 2.2, luminanceSmoothing: 0.6, intensity: 0.45, radius: 0.6 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    c.addPass(new EffectPass(camera, this.speedBlur, this.wetRefl, this.shafts, this.exposure, this.bloom, tone, this.grade, new VignetteEffect({ darkness: 0.34, offset: 0.3 })));
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }

  render(t: number, night: number, exposure: number, gold = 0) {
    this.grade.set(t, night, gold);
    this.exposure.value = exposure;
    this.camera.updateMatrixWorld();
    this.wetRefl.set(this.camera, this.wet);
    this.renderer.getDrawingBufferSize(this.size);
    this.taa.begin(this.camera, this.size.x, this.size.y, []);
    this.composer.render();
    this.taa.end(this.camera);
  }

  /** a camera cut: drop the history so nothing ghosts */
  reset() {
    this.taa.reset();
  }
}
