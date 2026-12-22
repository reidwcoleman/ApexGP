import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { get, glassy, loadPack, merge, toy, type Model, type Placed, type Toy } from './kit.ts';
import type { MapDef, Put } from './maps.ts';

const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** rays of yellow, for behind the menu's egg */
function sunny() {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const g = c.getContext('2d')!; g.fillStyle = '#ffc21f'; g.fillRect(0, 0, 1600, 900); g.fillStyle = '#ffcd45';
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + 0.1; g.beginPath(); g.moveTo(800, 410); g.arc(800, 410, 1400, a, a + Math.PI / 18); g.fill(); }
  const q = g.createRadialGradient(800, 410, 60, 800, 410, 620); q.addColorStop(0, 'rgba(255,250,224,.95)'); q.addColorStop(0.45, 'rgba(255,238,170,.55)'); q.addColorStop(1, 'rgba(255,214,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 1600, 900);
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
      Object.assign(this.ao.configuration, { aoRadius: 1.5, distanceFalloff: 0.7, intensity: 0.9, halfRes: true, gammaCorrection: false, color: new THREE.Color(0.12, 0.05, 0.03) });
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
    this.mat = toy(this.lite); this.glass = glassy(this.lite);
  }
  /** a sky with clouds, painted once: also what shiny things reflect */
  private heaven(m: MapDef) {
    let t = this.skies.get(m.id); if (t) return t;
    const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, q = g.createLinearGradient(0, 0, 0, H), S = m.sky;
    q.addColorStop(0, S.top); q.addColorStop(0.36, S.mid); q.addColorStop(0.5, S.low); q.addColorStop(0.53, m.fog); q.addColorStop(1, m.fog); g.fillStyle = q; g.fillRect(0, 0, W, H);
    const d = m.sun.dir, l = Math.hypot(...d), sx = (Math.atan2(d[2], d[0]) / (Math.PI * 2) + 0.5) * W, sy = (0.5 - Math.asin(d[1] / l) / Math.PI) * H;
    for (const o of [-W, 0, W]) { const r = g.createRadialGradient(sx + o, sy, 0, sx + o, sy, 260); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(0.09, 'rgba(255,252,225,.95)'); r.addColorStop(0.13, 'rgba(255,240,200,.35)'); r.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = r; g.fillRect(sx + o - 260, sy - 260, 520, 520); }
    for (let i = 0; i < 26; i++) {
      const x = ((i * 0.618) % 1) * W, y = H * (0.3 + rnd(i + 4) * 0.17), w = 45 + rnd(i) * 95, far = (y / H - 0.3) / 0.17, k = 1 - far * 0.45;
      for (const o of [-W, 0, W]) for (const [col, up] of [[m.fog, 9], [S.cloud, 0]] as [string, number][]) { g.fillStyle = col; g.globalAlpha = up ? 0.75 : 0.95; g.beginPath(); for (let j = 0; j < 7; j++) { const X = x + o + (j / 6 - 0.5) * w * 1.7 * k, R = (w * 0.3 * (1 - Math.abs(j / 6 - 0.45)) + rnd(i * 9 + j) * w * 0.12) * k; g.moveTo(X + R, y + up); g.ellipse(X, y + up - R * 0.3, R, R * 0.72, 0, 0, 7); } g.fill(); }
      g.globalAlpha = 1;
    }
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; this.skies.set(m.id, t); return t;
  }
  private warm: THREE.Texture | null = null;
  /** nothing but an egg and a warm yellow behind it: the menu */
  studio(on: boolean) {
    this.world.visible = !on; this.stale = 3; const m = this.map;
    if (on) { this.scene.background = (this.warm ??= sunny()); this.scene.backgroundIntensity = 1; this.scene.fog = null; this.scene.environmentIntensity = 0.9; this.sun.position.set(3, 6.5, 6); this.sun.target.position.set(0, 0.5, 0); this.sun.color.set('#fff3dc'); this.sun.intensity = 2.7; this.fill.color.set('#fff6e0'); this.fill.groundColor.set('#ffb52e'); this.fill.intensity = this.lite ? 2.6 : 1.7; Object.assign(this.sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 20 }); this.sun.shadow.camera.updateProjectionMatrix(); }
    else if (m) this.light(m);
  }
  private light(m: MapDef) {
    const tex = this.heaven(m), s = m.sun, d = new THREE.Vector3(...s.dir).normalize();
    this.scene.background = tex; this.scene.backgroundIntensity = 1;
    if (!this.lite) { let e = this.envs.get(m.id); if (!e) this.envs.set(m.id, (e = this.pm.fromEquirectangular(tex).texture)); this.scene.environment = e; this.scene.environmentIntensity = 0.62; }
    this.sun.position.copy(d).multiplyScalar(90).add(new THREE.Vector3(0, 4, 0)); this.sun.target.position.set(0, 4, 0); this.sun.color.set(s.color); this.sun.intensity = s.power * (this.lite ? 0.95 : 1);
    const c = this.sun.shadow.camera, e = Math.hypot(m.w, m.d) / 2 + 2; Object.assign(c, { left: -e, right: e, top: e * 0.86, bottom: -e * 0.86, near: 5, far: 180 }); c.updateProjectionMatrix();
    this.fill.color.set(s.sky); this.fill.groundColor.set(s.ground); this.fill.intensity = s.fill * (this.lite ? 2.7 : 1.75);
    this.scene.fog = new THREE.Fog(m.fog, 55, 330); this.stale = 3;
  }
  async build(m: MapDef) {
    if (this.map === m) return;
    this.map = m;
    this.world.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const q = o.material as THREE.MeshStandardMaterial; if (q !== this.mat && q !== this.glass) { q.map?.dispose(); q.dispose(); } } });
    this.world.clear();
    const placed = (l: Put[]): Placed[] => l.map((p) => ({ m: this.kit.get(p.p)!, mat: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(p.s, p.s, p.s)) })), put = placed(m.puts);
    const lit = new Uint8Array(await (await get(`light_${m.id}.bin`)).arrayBuffer()); let at = 0;
    if (this.map !== m) return;
    for (const p of put) { const n = p.m.pos.length / 3; p.lit = lit.subarray(at, at + n); at += n; }
    const all = new THREE.Mesh(merge(put)!, this.mat); all.castShadow = all.receiveShadow = true; this.world.add(all);
    const gl = merge(put, true);
    if (gl) { const g = new THREE.Mesh(gl, this.glass); g.receiveShadow = true; g.renderOrder = 2; this.world.add(g); }
    const far = merge(placed(m.far)); if (far) this.world.add(new THREE.Mesh(far, this.mat));
    this.ground(m, lit.subarray(at)); this.light(m);
  }
  /** what is underfoot, and what goes on beyond the walls */
  private ground(m: MapDef, lit: Uint8Array) {
    const g = new THREE.PlaneGeometry(m.w, m.d).rotateX(-Math.PI / 2), top = new THREE.Mesh(g, toy(this.lite, { map: this.top(m, lit), vertex: false, rough: 0.95 })); top.receiveShadow = true; this.world.add(top);
    const disc = (r: number, y: number, col: string, rough = 0.95) => { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), toy(this.lite, { vertex: false, color: col, rough })); o.position.y = y; this.world.add(o); };
    const e = Math.hypot(m.w, m.d) / 2;
    if (m.id === 'castle') { disc(e + 16, -0.05, '#f3d79c'); disc(e + 19, -0.12, '#dff3f0'); disc(400, -0.2, '#3fb4cf', 0.25); }
    else if (m.id === 'docks') disc(400, -0.6, '#3c8fc0', 0.22);
    else disc(400, -0.05, m.id === 'roofs' ? '#a08a94' : '#7fb35c');
  }
  private top(m: MapDef, lit: Uint8Array) {
    const w = m.w, d = m.d, W = this.lite ? 1536 : 3072, H = Math.round((W * d) / w), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!, k = W / w, blot = (x: number, y: number, r: number, a: string, b: string) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }, cell = 2 * k;
    const speck = (n: number, a: string, b: string, z = 0.06) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(rnd(i) * W, rnd(i + 5000) * H, k * z, k * z); } };
    const patches = (n: number, a: string, r = 3) => { const clear = a.replace(/[\d.]+\)$/, '0)'); for (let i = 0; i < n; i++) blot(rnd(i + n) * W, rnd(i + 500 + n) * H, k * (1 + rnd(i + 900) * r), a, clear); };
    const flags = (n: number, cs: string[], gap: string, off = false) => { g.fillStyle = gap; g.fillRect(0, 0, W, H); const s = cell * n, q = k * 0.045; for (let y = 0; y * s < H; y++) for (let x = -1; x * s < W; x++) { g.fillStyle = cs[Math.floor(rnd(x * 7 + y * 131) * cs.length)]; g.beginPath(); g.roundRect(x * s + (off && y % 2 ? s / 2 : 0) + q, y * s + q, s - q * 2, s - q * 2, k * 0.08); g.fill(); } };
    if (m.id === 'castle') { g.fillStyle = '#f2d69b'; g.fillRect(0, 0, W, H); patches(90, 'rgba(222,178,104,.4)'); patches(60, 'rgba(255,240,200,.5)'); g.lineWidth = k * 0.07; for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(206,158,86,.3)'; g.beginPath(); const y = rnd(i) * H, x = rnd(i + 80) * W; for (let j = 0; j < 14; j++) g.lineTo(x + j * k * 0.35, y + Math.sin(j * 0.9 + i) * k * 0.1); g.stroke(); } speck(5000, 'rgba(190,140,70,.35)', 'rgba(255,248,220,.55)'); }
    else if (m.id === 'roofs') { flags(0.5, ['#b9a7a3', '#c4b2ad', '#ae9c9a', '#bfada6'], '#8a7a7e', true); patches(50, 'rgba(110,80,100,.16)'); }
    else if (m.id === 'ruins') { g.fillStyle = '#8cbd5f'; g.fillRect(0, 0, W, H); patches(90, 'rgba(180,212,110,.45)'); patches(60, 'rgba(96,146,74,.4)'); patches(26, 'rgba(196,164,110,.6)', 2.6); for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(74,116,48,.32)' : 'rgba(214,236,150,.4)'; g.fillRect(rnd(i + 3) * W, rnd(i + 6000) * H, k * 0.05, k * 0.16); } for (let i = 0; i < 120; i++) { g.fillStyle = ['#c9ccb6', '#b7bba2', '#d8dac6'][i % 3]; g.beginPath(); g.ellipse(rnd(i + 41) * W, rnd(i + 77) * H, k * (0.25 + rnd(i) * 0.5), k * (0.2 + rnd(i + 3) * 0.35), i, 0, 7); g.fill(); } }
    else { flags(2, ['#a9b2ba', '#b3bcc3', '#a3adb6'], '#838d97'); patches(40, 'rgba(70,84,100,.14)'); g.fillStyle = '#f2b52f'; for (const y of [0.33, 0.67]) for (let x = 0; x < W; x += k * 2.4) g.fillRect(x, H * y, k * 1.4, k * 0.16); }
    // the shade under the walls and the floors above
    const lw = Math.ceil(m.w + 4) * 2, lh = Math.ceil(m.d + 4) * 2, s = document.createElement('canvas'), sg = s.getContext('2d')!, im = sg.createImageData((s.width = lw), (s.height = lh));
    for (let i = 0; i < lw * lh; i++) { const v = (lit[i] / 255) ** 0.8; im.data.set([255 * v, 250 * v ** 1.08, 246 * v ** 1.14, 255], i * 4); }
    sg.putImageData(im, 0, 0); g.globalCompositeOperation = 'multiply'; g.imageSmoothingQuality = 'high'; g.drawImage(s, (w / 2 - lw / 4) * k, (d / 2 - lh / 4) * k, (lw / 2) * k, (lh / 2) * k);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.lite ? 2 : 8; return t;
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
    cam.position.copy(c).add(from); cam.lookAt(c); l.position.set(2, 4, 3); s.add(o, l, new THREE.HemisphereLight(0xffffff, 0xd9b48c, 2)); s.environment = this.scene.environment;
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.r.setRenderTarget(null); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(s, cam);
    const u = this.canvas.toDataURL('image/webp', 0.9); this.r.toneMapping = tm; return u;
  }
}
