import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { build, type Building } from './building.ts';
import { SUN, SUN_C } from './light.ts';
import type { Blow } from './light.worker.ts';
import { light, loadMats, loadPack, setLight, url, type Mats } from './look.ts';
import { Shell } from './shell.ts';
import { Space } from './space.ts';

/** The picture: the renderer, the sun, the sky, the building, and what is done to the frame at the end. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(72, 1, 0.04, 220);
  readonly r: THREE.WebGLRenderer;
  readonly b: Building = build();
  readonly space = new Space(this.b);
  mats!: Mats;
  shell!: Shell;
  readonly sun = new THREE.DirectionalLight(new THREE.Color(...SUN_C), 1);
  private composer!: EffectComposer;
  private ao!: N8AOPostPass;
  private worker: Worker | null = null;
  /** 0 low, 1 medium, 2 high */
  tier = 2;

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.toneMapping = THREE.NoToneMapping;
  }

  async load(step: (f: number) => void) {
    let n = 0;
    const tick = () => step(Math.min(0.9, ++n / 26));
    const [mats, props, lit] = await Promise.all([loadMats(Math.min(8, this.r.capabilities.getMaxAnisotropy()), tick), loadPack('props'), fetch(url('light.bin')).then((q) => q.arrayBuffer())]);
    this.mats = mats;
    setLight(new Uint16Array(lit));
    this.shell = new Shell(this.b, mats, props);
    this.scene.add(this.shell.group);

    const s = this.sun;
    s.position.set(11 + SUN.x * 45, 2 + SUN.y * 45, 7 + SUN.z * 45);
    s.target.position.set(11, 2, 7);
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    Object.assign(s.shadow.camera, { left: -19, right: 19, top: 14, bottom: -14, near: 5, far: 85 });
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.025;
    this.scene.add(s, s.target);
    this.sky();
    this.lamps();
    this.glass();

    this.composer = new EffectComposer(this.r, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.cam));
    this.ao = new N8AOPostPass(this.scene, this.cam, 1, 1);
    Object.assign(this.ao.configuration, { aoRadius: 0.55, distanceFalloff: 0.5, intensity: 1.8, halfRes: true, gammaCorrection: false });
    this.ao.setQualityMode('Medium');
    this.composer.addPass(this.ao);
    const bloom = new BloomEffect({ intensity: 0.5, luminanceThreshold: 2.2, luminanceSmoothing: 0.6, mipmapBlur: true, radius: 0.7 });
    this.composer.addPass(new EffectPass(this.cam, bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new VignetteEffect({ darkness: 0.36, offset: 0.3 })));
    this.composer.addPass(new EffectPass(this.cam, new SMAAEffect()));
    this.r.toneMappingExposure = 0.92;
    this.quality();
    addEventListener('resize', () => this.resize());

    this.worker = new Worker(new URL('./light.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<Uint16Array>) => setLight(e.data);
    step(1);
  }

  /** the picture setting has changed */
  quality() {
    this.stale = true;
    this.ao.enabled = this.tier > 0;
    this.ao.setQualityMode(this.tier > 1 ? 'Medium' : 'Performance');
    this.sun.shadow.mapSize.setScalar(this.tier > 0 ? 2048 : 1024);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.resize();
  }
  resize() {
    const k = [0.75, 1, 1.5][this.tier];
    this.r.setPixelRatio(Math.min(devicePixelRatio, k));
    this.r.setSize(innerWidth, innerHeight, false);
    this.composer?.setSize(innerWidth, innerHeight, false);
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.updateProjectionMatrix();
  }

  /** walls have been hit: draw them again, and have the light looked at again */
  broke(b: Blow[]) {
    this.shell.update(this.space.boards);
    this.stale = true;
    this.worker?.postMessage(b);
  }
  relight() { this.worker?.postMessage('reset'); }

  private tick = 0;
  render() {
    // the sun's shadows are drawn again every few frames, on low only when a wall has changed; and low goes straight to the screen
    const every = [0, 4, 2][this.tier];
    if (this.stale || (every && this.tick++ % every === 0)) { this.r.shadowMap.needsUpdate = true; this.stale = false; }
    if (this.tier > 0) this.composer.render();
    else { this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); this.r.toneMapping = THREE.NoToneMapping; }
  }
  private stale = true;
  /** make every shader ready for the way the frame is really drawn (on low straight to the screen, else into the effects' own picture) */
  async ready() {
    if (this.tier > 0) this.r.setRenderTarget(this.composer.inputBuffer); else this.r.toneMapping = THREE.ACESFilmicToneMapping;
    await this.r.compileAsync(this.scene, this.cam);
    this.r.setRenderTarget(null);
    this.r.toneMapping = THREE.NoToneMapping;
    this.stale = true;
    this.render();
  }

  private sky() {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: new THREE.Vector3(SUN.x, SUN.y, SUN.z) } },
      vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `
        varying vec3 d; uniform vec3 sun;
        float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
        void main() {
          vec3 v = normalize( d );
          float u = max( v.y, 0.0 );
          vec3 c = mix( vec3( 1.75, 1.6, 1.45 ), vec3( 0.32, 0.62, 1.3 ), sqrt( u ) );
          vec2 q = v.xz / ( u + 0.14 ) * 1.4;
          float f = n( q ) * 0.5 + n( q * 2.1 + 3.0 ) * 0.27 + n( q * 4.3 ) * 0.14 + n( q * 9.0 ) * 0.09;
          c = mix( c, vec3( 2.3, 2.15, 2.0 ), smoothstep( 0.48, 0.78, f ) * smoothstep( 0.02, 0.2, u ) * 0.8 );
          float s = max( dot( v, sun ), 0.0 );
          c += vec3( 1.0, 0.78, 0.5 ) * ( pow( s, 24.0 ) * 1.6 + pow( s, 900.0 ) * 60.0 );
          gl_FragColor = vec4( c, 1.0 );
        }`,
    });
    const o = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m);
    o.frustumCulled = false;
    o.renderOrder = -1;
    this.scene.add(o);
  }

  private lamps() {
    const cord = light(new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.7 }));
    const shade = light(new THREE.MeshStandardMaterial({ color: 0x3f5147, roughness: 0.4, side: THREE.DoubleSide }));
    for (const l of this.b.lamps) {
      const on = new THREE.MeshBasicMaterial({ color: new THREE.Color(l.r, l.g, l.b).multiplyScalar(l.look === 'tube' ? 0.9 : 1.6) });
      const g = new THREE.Group();
      g.position.set(l.x, l.y, l.z);
      if (l.look === 'tube') {
        const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 1.15, 4, 10).rotateZ(Math.PI / 2), on);
        const c = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.05, 0.1), light(new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.5 })));
        c.position.y = 0.06;
        g.add(t, c);
      } else {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), on);
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), cord);
        c.position.y = 0.3;
        g.add(bulb, c);
        if (l.look === 'shade') {
          const h = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 0.16, 28, 1, true), shade);
          h.position.y = 0.06;
          g.add(h);
        }
      }
      this.scene.add(g);
    }
  }

  readonly panes = new Map<number, THREE.Mesh>();
  private glass() {
    const m = new THREE.MeshStandardMaterial({ color: 0xbfd0cc, roughness: 0.06, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    light(m);
    for (const o of this.b.openings) {
      if (!o.window) continue;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(o.u1 - o.u0, o.v1 - o.v0), m);
      p.position.set(o.ax === 0 ? o.c : (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c);
      if (o.ax === 0) p.rotation.y = Math.PI / 2;
      this.panes.set(o.id, p);
      this.scene.add(p);
    }
  }
}
