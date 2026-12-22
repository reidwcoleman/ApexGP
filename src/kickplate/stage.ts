import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { Air, Film } from './air.ts';
import { build, type Building, type PlanId } from './building.ts';
import type { Blow, Told } from './light.worker.ts';
import { armMat, level, light, lightWork, LIT, loadMats, loadPack, LOW, mat, restore, setLight, still, url, type ArmPart, type Mats } from './look.ts';
import { Shell } from './shell.ts';
import { Space } from './space.ts';

/** a machine that could not keep up even with the smallest picture last time: no smoothing of edges (which can only be chosen
 *  as the page loads), and it starts small */
const WEAK = { on: (() => { try { return localStorage.getItem('kickplate.weak') === '1'; } catch { return false; } })() };
/** what the bake says about itself: what its pictures' whites stand for, and where each room's corners start in the list */
interface Baked { light: number; glow: number; at: Record<string, [number, number]> }

/** The picture: the renderer, the sun, the sky, the building, and what is done to the frame at the end. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(72, 1, 0.04, 260);
  readonly r: THREE.WebGLRenderer;
  b: Building = build('tannery');
  readonly space = new Space(this.b);
  private readonly mats: Mats = {};
  shell!: Shell;
  readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  private composer!: EffectComposer;
  private ao!: N8AOPostPass;
  private readonly air = new Air();
  private worker: Worker | null = null;
  /** 0 low, 1 medium, 2 high */
  tier = 2;
  /** everything that belongs to the building that is up */
  private readonly local = new THREE.Group();
  private skyT: THREE.Texture | null = null;
  private readonly skyM: THREE.ShaderMaterial;
  private fires: THREE.ShaderMaterial[] = [];
  /** the picture is drawn this many times smaller than it might be, to keep up (low only) */
  private ease = WEAK.on ? 0.8 : 1;

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: LOW.on && !WEAK.on, powerPreference: 'high-performance', stencil: false, depth: true });
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.toneMapping = THREE.NoToneMapping;
    this.skyM = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: null }, k: { value: 1 }, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, low: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `varying vec3 d; uniform sampler2D map; uniform float k; uniform vec3 sun, sunC, low;
        void main() {
          vec3 v = normalize( d ); vec2 q = vec2( atan( v.z, v.x ) * 0.15915494 + 0.5, 1.0 - ( 0.5 - asin( clamp( v.y, -1.0, 1.0 ) ) * 0.31830989 ) / 0.54 );
          vec3 c = textureLod( map, q, 0.0 ).rgb; c *= c * k;
          c = mix( c, low, smoothstep( 0.03, -0.04, v.y ) );
          float s = max( dot( v, sun ), 0.0 ); c += sunC * ( pow( s, 1800.0 ) * 6.0 + pow( s, 40.0 ) * 0.05 ) * smoothstep( -0.03, 0.02, v.y );
          gl_FragColor = vec4( c, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const o = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.skyM);
    o.frustumCulled = false;
    o.renderOrder = -1;
    this.scene.matrixAutoUpdate = false;
    this.scene.add(o, still(this.local), this.sun, this.sun.target);
  }

  async load(plan: PlanId, step: (f: number) => void) {
    const s = this.sun;
    s.castShadow = true;
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.035;
    s.shadow.radius = 0.7;
    this.worker = new Worker(new URL('./light.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<{ plan: PlanId; h: Uint16Array }>) => { if (e.data.plan === this.b.id && this.broken) setLight(e.data.h, false, LOW.on); };
    await this.use(plan, step);

    this.composer = new EffectComposer(this.r, { frameBufferType: THREE.HalfFloatType });
    if (!LOW.on) {
      this.composer.addPass(new RenderPass(this.scene, this.cam));
      this.composer.addPass(new EffectPass(this.cam, this.air));
      this.ao = new N8AOPostPass(this.scene, this.cam, 1, 1);
      Object.assign(this.ao.configuration, { aoRadius: 0.4, distanceFalloff: 0.4, intensity: 1.5, halfRes: true, gammaCorrection: false });
      (this.ao as unknown as { autoDetectTransparency: boolean }).autoDetectTransparency = false; // (it walked everything there is, every frame, to look for some)
      this.composer.addPass(this.ao);
      const bloom = new BloomEffect({ intensity: 0.55, luminanceThreshold: 1.6, luminanceSmoothing: 0.7, mipmapBlur: true, radius: 0.72 });
      this.composer.addPass(new EffectPass(this.cam, bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX })));
      this.composer.addPass(new EffectPass(this.cam, new SMAAEffect()));
      this.composer.addPass(new EffectPass(this.cam, new Film()));
    }
    this.quality();
    addEventListener('resize', () => this.resize());
    step(1);
  }

  /** put another building up in place of the one there is */
  async use(plan: PlanId, step: (f: number) => void = () => {}) {
    const b = build(plan), low = LOW.on;
    const keys = new Set<string>([b.outside[0], b.ground[0], b.roof[0], ...(b.plinth ? [b.plinth[0]] : []), 'plaster', 'ceil', 'wood', 'boards', 'metal', 'cloth', 'conc', 'plain', 'planks', ...(plan === 'lodge' ? ['grass', 'earth', 'gravel', 'flags', 'stone', 'slate'] : ['slab', 'cobble', 'brick2', 'slate'])]);
    for (const r of b.rooms) for (const k of [r.under, r.wall, r.over, r.dado?.[1]]) if (k) keys.add(k[0]);
    let n = 0;
    const all = keys.size * (low ? 1 : 2) + 6, tick = () => step(Math.min(0.95, ++n / all));
    const got = <T>(p: Promise<T>) => p.then((v) => { tick(); return v; });
    const L = new THREE.TextureLoader();
    const [, props, lit, info, picture, glow, skyT, skies] = await Promise.all([
      loadMats(keys, this.mats, low ? 2 : Math.min(8, this.r.capabilities.getMaxAnisotropy()), tick),
      got(loadPack(`props_${plan}${low ? '_low' : ''}`)),
      got(fetch(url(`light_${plan}.bin`)).then((q) => q.arrayBuffer())),
      fetch(url(`bake_${plan}.json`)).then((q) => q.json() as Promise<Baked>),
      got(L.loadAsync(url(`light_${plan}.webp`))),
      low ? null : got(fetch(url(`glow_${plan}.binz`)).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())),
      got(L.loadAsync(url(`sky_${plan}.webp`))),
      fetch(url('skies.json')).then((q) => q.json() as Promise<Record<PlanId, number>>),
    ]);
    this.clear();
    this.b = b;
    this.space.use(b);
    this.broken = false;
    // ---- the light
    setLight(new Uint16Array(lit), true);
    picture.colorSpace = THREE.NoColorSpace;
    picture.minFilter = THREE.LinearFilter;
    picture.generateMipmaps = false;
    LIT.kpMap.value?.dispose();
    LIT.kpMap.value = picture;
    LIT.kpMapK.value = info.light;
    LIT.kpGlowK.value = info.glow;
    this.worker?.postMessage({ plan, low: LOW.on } satisfies Told);
    // ---- the sun and the sky
    const s = this.sun, u = b.sun, cx = b.W / 2, cz = b.D / 2;
    s.color.setRGB(...b.sunC);
    s.position.set(cx + u.x * 45, 2 + u.y * 45, cz + u.z * 45);
    s.target.position.set(cx, 2, cz);
    s.target.updateMatrixWorld();
    s.updateMatrixWorld();
    Object.assign(s.shadow.camera, { left: -21, right: 21, top: 15, bottom: -15, near: 4, far: 92 });
    s.shadow.camera.updateProjectionMatrix();
    skyT.colorSpace = THREE.NoColorSpace;
    skyT.wrapS = THREE.RepeatWrapping;
    skyT.minFilter = THREE.LinearFilter;
    skyT.generateMipmaps = false;
    this.skyT?.dispose();
    this.skyT = skyT;
    const U = this.skyM.uniforms, hz = new THREE.Color(...b.skyLow).multiplyScalar(plan === 'lodge' ? 0.55 : 0.8);
    U.map.value = skyT; U.k.value = skies[plan]; U.sun.value.set(u.x, u.y, u.z); U.sunC.value.set(...b.sunC); U.low.value.copy(hz);
    this.scene.fog = new THREE.Fog(hz, 24, plan === 'lodge' ? 330 : 420);
    this.air.set('sky', skyT); this.air.set('skyK', skies[plan]); this.air.set('sunD', new THREE.Vector3(u.x, u.y, u.z)); this.air.set('sunC', new THREE.Vector3(...b.sunC)); this.air.set('size', new THREE.Vector3(b.W, 6.2, b.D)); this.air.set('haze', plan === 'lodge' ? 0.007 : 0.0035);
    // ---- the building and what is in it
    if (glow) for (const [name, p] of props) { const q = info.at[name]; if (q) p.geo.setAttribute('gl', new THREE.BufferAttribute(new Uint8Array(glow, q[0] * 3, q[1] * 3), 3, true)); }
    this.shell = new Shell(b, this.mats, props);
    this.local.add(this.shell.group);
    this.lamps();
    this.glass(props);
    this.local.updateMatrixWorld(true);
    this.stale = true;
  }
  private clear() {
    this.local.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.local.clear();
    this.panes.clear();
    this.fires = [];
  }

  /** the picture setting has changed */
  quality() {
    this.stale = true;
    if (!LOW.on) this.ao.setQualityMode(this.tier > 1 ? 'Medium' : 'Performance');
    this.sun.shadow.mapSize.setScalar(this.tier > 0 ? 2048 : 1024);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.air.set('sunS', null);
    this.resize();
  }
  resize() {
    const k = [0.9 * this.ease, 1, 1.5][this.tier];
    this.r.setPixelRatio(Math.min(devicePixelRatio, k));
    this.r.setSize(innerWidth, innerHeight, false);
    this.composer?.setSize(innerWidth, innerHeight, false);
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.updateProjectionMatrix();
  }

  private broken = false;
  /** walls have been hit: draw them again, and have the light looked at again */
  broke(b: Blow[]) {
    this.broken = true;
    this.shell.update(this.space.boards, LOW.on ? 1 : Infinity);
    this.stale = true;
    this.worker?.postMessage(b satisfies Told);
  }
  /** the building is whole again */
  relight() {
    if (this.broken) restore();
    this.broken = false;
    this.worker?.postMessage('reset' satisfies Told);
  }

  private tick = 0;
  /** when the sun's shadows were last drawn: on low, not again for a while however many walls come down */
  private shadeAt = -1e9;
  private stale = true;
  private eyes = 1;
  private slow = 0; private seen = 0; private last = 0;
  render() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    if (LOW.on) lightWork();
    if (this.shell.behind) { this.shell.update(this.space.boards, 1); this.stale = true; }
    // the eye gets used to the light it stands in, a second or so behind
    const p = this.cam.position, e = level(p.x, p.y, p.z) * 0.6 + level(p.x - this.cam.matrixWorld.elements[8] * 2.5, p.y, p.z - this.cam.matrixWorld.elements[10] * 2.5) * 0.4;
    const want = Math.min(1.9, Math.max(0.72, (0.62 / (e + 0.08)) ** 0.42));
    this.eyes += (want - this.eyes) * (1 - Math.exp(-dt * (want < this.eyes ? 2.6 : 1.1)));
    this.r.toneMappingExposure = this.eyes * (this.b.id === 'lodge' ? 1.05 : 0.92);
    for (const f of this.fires) f.uniforms.t.value = now / 1000;
    // the sun's shadows are drawn again every few frames, on low only when a wall has changed; and low goes straight to the screen
    const every = [0, 4, 2][this.tier];
    if ((this.stale && (!LOW.on || now - this.shadeAt > 700)) || (every && this.tick++ % every === 0)) { this.shadeAt = now; this.r.shadowMap.needsUpdate = true; this.stale = false; }
    if (!LOW.on) { this.air.look(this.cam, this.sun); this.composer.render(); }
    else { this.r.toneMapping = THREE.AgXToneMapping; this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); this.r.toneMapping = THREE.NoToneMapping; this.pace(now); }
    this.last = now;
  }
  /** on low: a machine that cannot keep up gets a smaller picture, a step at a time, and a bigger one again if it can. If a
   *  smaller one is no quicker then it is not the picture that is slow, and it goes back to being sharp */
  private before = 0; private rest = 0; private poor = 0;
  private pace(now: number) {
    const ms = now - this.last;
    if (ms > 250 || document.hidden) return;
    this.slow += ms;
    if (++this.seen < 45) return;
    const mean = this.slow / this.seen, was = this.ease;
    this.slow = this.seen = 0;
    if (this.rest-- > 0) return;
    if (this.before && mean > this.before * 0.93) { this.ease = Math.min(1.1, this.ease / 0.86); this.rest = 30; this.before = 0; }
    else if (mean > 21) { this.before = mean; this.ease = Math.max(0.55, this.ease * 0.86); if (this.ease === was) { this.before = 0; if (LOW.on && !WEAK.on && ++this.poor > 2) { WEAK.on = true; try { localStorage.setItem('kickplate.weak', '1'); } catch { /* no matter */ } } } }
    else { this.before = 0; if (mean < 17.4) this.ease = Math.min(1.1, this.ease * 1.05); }
    if (Math.abs(this.ease - was) > 0.02) this.resize();
  }
  /** make every shader ready for the way the frame is really drawn (on low straight to the screen, else into the effects' own picture) */
  async ready() {
    if (!LOW.on) this.r.setRenderTarget(this.composer.inputBuffer); else this.r.toneMapping = THREE.AgXToneMapping;
    await this.r.compileAsync(this.scene, this.cam);
    this.r.setRenderTarget(null);
    this.r.toneMapping = THREE.NoToneMapping;
    this.stale = true;
    this.render();
  }

  /** the lamps' fittings are modelled; what glows is here */
  private lamps() {
    const M = new THREE.Matrix4(), C = new THREE.Color();
    for (const l of this.b.lamps) if (l.look === 'fire') this.fire(l.x, l.y, l.z);
    for (const [tube, list] of [[true, this.b.lamps.filter((l) => l.look === 'tube')], [false, this.b.lamps.filter((l) => l.look !== 'tube' && l.look !== 'fire')]] as const) {
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(tube ? new THREE.CapsuleGeometry(0.016, 1.17, 4, 10).rotateZ(Math.PI / 2) : new THREE.SphereGeometry(0.034, 18, 14).scale(1, 1.15, 1), new THREE.MeshBasicMaterial({ fog: false }), list.length);
      list.forEach((l, i) => { m.setMatrixAt(i, M.makeTranslation(l.x, l.y, l.z)); m.setColorAt(i, C.setRGB(l.r, l.g, l.b).multiplyScalar(tube ? 0.55 : l.look === 'bulb' ? 1.3 : 1.1)); });
      this.local.add(m);
    }
  }
  private fire(x: number, y: number, z: number) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */ `varying vec2 q; uniform float t;
        float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
        void main() {
          vec2 p = vec2( q.x * 2.0 - 1.0, q.y ); float a = n( vec2( p.x * 2.6, p.y * 2.2 - t * 1.9 ) ) + 0.5 * n( vec2( p.x * 6.0, p.y * 4.5 - t * 3.4 ) ) + 0.25 * n( vec2( p.x * 13.0, p.y * 9.0 - t * 5.0 ) );
          float f = a * 0.75 + 0.42 - p.y * 1.25 - abs( p.x ) * ( 0.55 + p.y * 0.8 ); f = clamp( f * 1.5, 0.0, 1.0 ) * smoothstep( 0.0, 0.06, p.y );
          gl_FragColor = vec4( mix( vec3( 3.2, 0.5, 0.05 ), vec3( 9.0, 5.0, 1.6 ), f * f ) * f, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    for (const [dx, a] of [[0, 0], [-0.06, 0.5], [-0.1, -0.45]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.62).rotateY(Math.PI / 2 + a), m); p.position.set(x - 0.4 + dx, y + 0.1, z); p.renderOrder = 4; this.local.add(p); }
    this.fires.push(m);
  }

  /** each window: its sashes and the glass in them, gone together when it is broken. All of a size are drawn at once */
  readonly panes = new Map<number, Pane>();
  private glass(props: Map<string, ArmPart>) {
    const m = LOW.on ? mat({ color: 0x9fb0ac, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }) : light(new THREE.MeshStandardMaterial({ color: 0x9fb0ac, roughness: 0.05, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })), wood = armMat(false);
    m.forceSinglePass = true;
    const size = new Map<string, Building['openings']>();
    for (const o of this.b.openings) if (o.window) { const w = Math.round((o.u1 - o.u0) * 100) / 100, k = `${Number.isInteger(w) ? w.toFixed(1) : w}`; size.set(k, [...(size.get(k) ?? []), o]); }
    for (const [k, list] of size) {
      const sash = props.get('win' + k), o0 = list[0], ms: THREE.InstancedMesh[] = [new THREE.InstancedMesh(new THREE.PlaneGeometry(o0.u1 - o0.u0, o0.v1 - o0.v0), m, list.length)];
      if (sash) { const f = new THREE.InstancedMesh(sash.geo, wood, list.length); f.castShadow = f.receiveShadow = true; ms.push(f); }
      this.local.add(...ms);
      list.forEach((o, i) => {
        const at = new THREE.Vector3(o.ax === 0 ? o.c : (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c);
        // (the latch is on the inside)
        this.panes.set(o.id, new Pane(ms, i, new THREE.Matrix4().makeRotationY(o.ax === 0 ? (o.c < 1 ? Math.PI / 2 : -Math.PI / 2) : o.c < 1 ? 0 : Math.PI).setPosition(at), at));
      });
    }
  }
}

/** one window among those drawn with it */
class Pane {
  private on = true;
  private readonly ms: THREE.InstancedMesh[]; private readonly i: number; private readonly m: THREE.Matrix4;
  readonly position: THREE.Vector3;
  get rotation() { return new THREE.Euler().setFromRotationMatrix(this.m, 'YXZ'); }
  constructor(ms: THREE.InstancedMesh[], i: number, m: THREE.Matrix4, at: THREE.Vector3) { this.ms = ms; this.i = i; this.m = m; this.position = at; for (const q of ms) q.setMatrixAt(i, m); }
  get visible() { return this.on; }
  set visible(v: boolean) { if (v === this.on) return; this.on = v; for (const q of this.ms) { q.setMatrixAt(this.i, v ? this.m : new THREE.Matrix4().makeScale(0, 0, 0)); q.instanceMatrix.needsUpdate = true; } }
}
