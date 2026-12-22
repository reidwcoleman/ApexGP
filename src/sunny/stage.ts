import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { get, glassy, loadPack, merge, painted, picture, toy, type Model, type Placed, type Toy } from './kit.ts';
import { skin, type MapDef, type Put, type Skin } from './maps.ts';

const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** worn a little, all over: laid on every corner from the side it faces */
function grain(g: THREE.BufferGeometry) { const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); u.set(b > a && b > c ? [p.getX(i) / 2, p.getZ(i) / 2] : a > c ? [p.getZ(i) / 2, p.getY(i) / 2] : [p.getX(i) / 2, p.getY(i) / 2], i * 2); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
/** a morning sky with the sun coming up behind it, for behind the menu's egg */
function sunny() {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const g = c.getContext('2d')!, q = g.createLinearGradient(0, 0, 0, 900); q.addColorStop(0, '#2487d8'); q.addColorStop(0.55, '#74c3f3'); q.addColorStop(1, '#d6f1ff'); g.fillStyle = q; g.fillRect(0, 0, 1600, 900);
  g.fillStyle = 'rgba(255,255,255,.1)'; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.1; g.beginPath(); g.moveTo(800, 400); g.arc(800, 400, 1400, a, a + Math.PI / 16); g.fill(); }
  const s = g.createRadialGradient(800, 400, 40, 800, 400, 560); s.addColorStop(0, 'rgba(255,252,220,.95)'); s.addColorStop(0.42, 'rgba(255,240,180,.5)'); s.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = s; g.fillRect(0, 0, 1600, 900);
  for (const [x, y, k] of [[130, 610, 1.5], [420, 700, 1.1], [1190, 690, 1.2], [1490, 590, 1.6], [330, 170, 0.6], [1130, 130, 0.7], [800, 800, 1.7]]) for (const [col, up] of [['#b9e0f8', 10], ['#ffffff', 0]] as [string, number][]) { g.fillStyle = col; g.beginPath(); for (let j = 0; j < 7; j++) { const X = x + (j / 6 - 0.5) * 230 * k, R = (62 * (1 - Math.abs(j / 6 - 0.45)) + rnd(j + x) * 16) * k; g.moveTo(X + R, y + up); g.ellipse(X, y + up - R * 0.3, R, R * 0.74, 0, 0, 7); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** The picture: the sky, the place and what lies outside its walls, the light, and what is done to the frame at the end. */
export class Stage {
  readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(78, 1, 0.03, 420); readonly r: THREE.WebGLRenderer; readonly sun = new THREE.DirectionalLight(0xffffff, 1); readonly fill = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  kit = new Map<string, Model>(); gear = new Map<string, Model>(); mat!: Toy; private glass!: THREE.Material; private readonly world = new THREE.Group(); private composer: EffectComposer | null = null; private ao: N8AOPostPass | null = null; private readonly skies = new Map<string, THREE.Texture>(); private pm: THREE.PMREMGenerator; private envs = new Map<string, THREE.Texture>(); private n = 0; map: MapDef | null = null;
  /** 0 light, 1 good, 2 best */
  tier: number; readonly lite: boolean;
  constructor(readonly canvas: HTMLCanvasElement, tier: number) {
    this.tier = tier; this.lite = tier === 0;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: this.lite, powerPreference: 'high-performance', stencil: false });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.shadowMap.autoUpdate = false;
    this.pm = new THREE.PMREMGenerator(this.r);
    this.scene.add(this.sun, this.sun.target, this.fill, this.world, this.cam);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sun.shadow.mapSize.setScalar(this.lite ? 1536 : tier > 1 ? 4096 : 2048);
    if (!this.lite) {
      this.composer = new EffectComposer(this.r, { frameBufferType: THREE.HalfFloatType });
      this.composer.addPass(new RenderPass(this.scene, this.cam));
      this.ao = new N8AOPostPass(this.scene, this.cam, 1, 1);
      Object.assign(this.ao.configuration, { aoRadius: 1.5, distanceFalloff: 0.7, intensity: 1.15, halfRes: true, gammaCorrection: false, color: new THREE.Color(0.12, 0.05, 0.03) });
      this.ao.setQualityMode(tier > 1 ? 'Medium' : 'Performance');
      this.composer.addPass(this.ao);
      this.composer.addPass(new EffectPass(this.cam, new BloomEffect({ intensity: 0.45, luminanceThreshold: 1.05, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.65 }), new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), new VignetteEffect({ darkness: 0.3, offset: 0.32 })));
      this.composer.addPass(new EffectPass(this.cam, new SMAAEffect()));
      this.r.toneMapping = THREE.NoToneMapping;
    } else this.r.toneMapping = THREE.NeutralToneMapping;
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  async load(step: (f: number) => void) {
    let n = 0;
    const t = <T>(p: Promise<T>) => p.then((v) => { step(++n / 3); return v; });
    [this.kit, this.gear] = await Promise.all([t(loadPack('kit.bin')), t(loadPack('gear.bin'))]);
    this.prop = toy(this.lite, { map: await picture('tex/worn.webp', 4) }); this.mat = toy(this.lite); this.glass = glassy(this.lite);
  }
  /** the painted sky of a place, all the way round it and under it too: also what shiny things reflect */
  private async heaven(m: MapDef) { let t = this.skies.get(m.sky); if (!t) { t = await picture(`tex/sky_${m.sky}.webp`, 1); t.mapping = THREE.EquirectangularReflectionMapping; this.skies.set(m.sky, t); } return t; }
  private warm: THREE.Texture | null = null;
  private dawn: THREE.Texture | null = null;
  /** what shiny things reflect in the menu and its little pictures */
  private glow() { if (this.lite) return null; return (this.dawn ??= (() => { const s = new THREE.Scene(), b = (c: string, k: number, x: number, y: number, z: number, w: number) => { const o = new THREE.Mesh(new THREE.SphereGeometry(w, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); o.position.set(x, y, z); s.add(o); }; b('#cfe6f7', 1, 0, 0, 0, 40); b('#fff4d8', 5, 9, 14, 12, 6); b('#ffffff', 3, -14, 6, 10, 5); b('#5f8fb8', 1, 0, -30, 0, 22); return this.pm.fromScene(s, 0.03).texture; })()); }
  /** nothing but an egg and the morning behind it: the menu */
  studio(on: boolean) {
    this.world.visible = !on; this.stale = 3; const m = this.map;
    if (on) { this.scene.background = (this.warm ??= sunny()); this.scene.backgroundIntensity = 1; this.scene.fog = null; this.scene.environment = this.glow(); this.scene.environmentIntensity = 0.8; this.sun.position.set(3, 6.5, 6); this.sun.target.position.set(0, 0.5, 0); this.sun.color.set('#fff3dc'); this.sun.intensity = 2.7; this.fill.color.set('#eef8ff'); this.fill.groundColor.set('#8fc4e8'); this.fill.intensity = this.lite ? 2.6 : 1.7; Object.assign(this.sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 20 }); this.sun.shadow.camera.updateProjectionMatrix(); }
    else if (m) this.light(m);
  }
  private light(m: MapDef) {
    const tex = this.skies.get(m.sky)!, s = m.sun, d = new THREE.Vector3(...s.dir).normalize();
    this.scene.background = tex; this.scene.backgroundIntensity = 1;
    if (!this.lite) { let e = this.envs.get(m.sky); if (!e) this.envs.set(m.sky, (e = this.pm.fromEquirectangular(tex).texture)); this.scene.environment = e; this.scene.environmentIntensity = 0.5; }
    this.sun.position.copy(d).multiplyScalar(90).add(new THREE.Vector3(0, 4, 0)); this.sun.target.position.set(0, 4, 0); this.sun.color.set(s.color); this.sun.intensity = s.power * (this.lite ? 1.02 : 1.12);
    const c = this.sun.shadow.camera, e = Math.hypot(m.w, m.d) / 2 + 2; Object.assign(c, { left: -e, right: e, top: e * 0.86, bottom: -e * 0.86, near: 5, far: 180 }); c.updateProjectionMatrix();
    this.fill.color.set(s.sky); this.fill.groundColor.set(s.ground); this.fill.intensity = s.fill * (this.lite ? 2.3 : 1.36);
    this.scene.fog = new THREE.Fog(m.fog, 60, 340); this.stale = 3;
  }
  private prop!: Toy;
  private readonly paints = new Map<string, Toy>();
  /** what walls, floors, yards and containers are painted with */
  private async paint(theme: string, k: number) {
    const f = k === 3 ? 'box_wall' : `${theme}_${['wall', 'floor', 'ground'][k]}`; let m = this.paints.get(f);
    if (!m) this.paints.set(f, (m = painted(this.lite, await picture(`tex/${f}.webp`, this.lite ? 4 : 12), theme === 'ice' ? 0.55 : theme === 'moon' && k === 1 ? 0.5 : 0.92))); return m;
  }
  async build(m: MapDef) {
    if (this.map === m) return;
    this.map = m;
    const [bin, , ...mats] = await Promise.all([get(`light_${m.id}.bin`).then((q) => q.arrayBuffer()), this.heaven(m), ...[0, 1, 2, 3].map((k) => (m.faces.some((q) => q.m === k) ? this.paint(m.theme, k) : null))]), lit = new Uint8Array(bin); let at = 0;
    if (this.map !== m) return;
    this.world.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.world.clear();
    const put = m.puts.map((p: Put): Placed => ({ m: this.kit.get(p.p)!, mat: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(p.s, p.s, p.s)) }));
    for (const p of put) { const n = p.m.pos.length / 3; p.lit = lit.subarray(at, at + n); at += n; }
    const add = (g: THREE.BufferGeometry, q: THREE.Material, cast = true) => { const o = new THREE.Mesh(g, q); o.castShadow = cast; o.receiveShadow = true; this.world.add(o); return o; };
    const all = merge(put); if (all) { grain(all); add(all, this.prop); } const gl = merge(put, true); if (gl) add(gl, this.glass, false).renderOrder = 2;
    skin(m).forEach((q, k) => { const n = q.pos.length / 3, l = lit.subarray(at, at + n); at += n; const w = mats[k]; if (n && w) add(this.dress(q, l, m), w, k !== 2); });
    this.light(m);
  }
  /** the shade worked out beforehand, and the glow of the lamps on the walls round them */
  private dress(q: Skin, lit: Uint8Array, m: MapDef) {
    const n = lit.length, c = new Float32Array(n * 3), R = 3.6, glow = m.theme === 'moon' ? [0.25, 0.75, 1] : ['stone', 'sand', 'ruin'].includes(m.theme) ? [1.15, 0.42, 0.14] : [1, 0.66, 0.26], near = new Map<string, typeof m.lamps>();
    for (const l of m.lamps) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const k = `${Math.floor(l.x / R) + x},${Math.floor(l.z / R) + z}`; near.set(k, [...(near.get(k) ?? []), l]); }
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]], k = (lit[i] / 255) ** 1.25; let g = 0;
      for (const l of near.get(`${Math.floor(x / R)},${Math.floor(z / R)}`) ?? []) { const a = l.x - x, b = l.y - y, d = l.z - z, e = Math.hypot(a, b, d); if (e < R) g += (1 - e / R) ** 2 * Math.max(0, (a * q.nor[i * 3] + b * q.nor[i * 3 + 1] + d * q.nor[i * 3 + 2]) / (e || 1) + 0.25); }
      g = Math.min(1.1, g * 1.5); for (let j = 0; j < 3; j++) c[i * 3 + j] = q.tint[i * 3 + j] * (k ** [1, 1.04, 1.02][j] + g * glow[j]);
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(q.nor, 3)); o.setAttribute('uv', new THREE.BufferAttribute(q.uv, 2)); o.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.setIndex(new THREE.BufferAttribute(q.index, 1)); o.computeBoundingSphere(); return o;
  }
  private k = 1;
  /** fewer pixels, for a machine that cannot keep up */
  soften(k: number) { this.k = k; this.resize(); }
  resize() { this.r.setPixelRatio(Math.min(devicePixelRatio, [0.8, 1, 1.5][this.tier]) * this.k); this.r.setSize(innerWidth, innerHeight, false); this.composer?.setSize(innerWidth, innerHeight, false); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); }
  private stale = 3;
  render() {
    this.n++;
    if (this.stale > 0 || this.tier > 1 || (this.tier === 1 && this.n % 2 === 0)) { this.r.shadowMap.needsUpdate = true; this.stale--; }
    if (this.composer) this.composer.render(); else this.r.render(this.scene, this.cam);
  }
  /** a small picture of something, for the menus */
  shoot(o: THREE.Object3D, w: number, h: number, from: THREE.Vector3, size: number): string {
    const s = new THREE.Scene(), box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), a = w / h, cam = new THREE.OrthographicCamera((-size * a) / 2, (size * a) / 2, size / 2, -size / 2, 0.01, 30), l = new THREE.DirectionalLight(0xfff1dc, 3), tm = this.r.toneMapping;
    cam.position.copy(c).add(from); cam.lookAt(c); l.position.set(2, 4, 3); s.add(o, l, new THREE.HemisphereLight(0xffffff, 0xd9b48c, 2)); s.environment = this.glow(); s.environmentIntensity = 0.8;
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.r.setRenderTarget(null); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(s, cam);
    const u = this.canvas.toDataURL('image/webp', 0.9); this.r.toneMapping = tm; return u;
  }
}
