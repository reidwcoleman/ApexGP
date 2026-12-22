import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { get, glassy, loadPack, merge, toy, type Model, type Placed, type Toy } from './kit.ts';
import type { MapDef, Put } from './maps.ts';

const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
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
    this.mat = toy(this.lite); this.glass = glassy(this.lite);
  }
  /** a sky with clouds, painted once: also what shiny things reflect */
  private heaven(m: MapDef) {
    let t = this.skies.get(m.id); if (t) return t;
    const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, q = g.createLinearGradient(0, 0, 0, H), S = m.sky;
    q.addColorStop(0, S.top); q.addColorStop(0.36, S.mid); q.addColorStop(0.5, S.low); q.addColorStop(0.53, m.fog); q.addColorStop(1, m.fog); g.fillStyle = q; g.fillRect(0, 0, W, H);
    if (S.stars) this.moons(g, m, W, H);
    if (S.stars) { for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,${220 + Math.floor(rnd(i) * 35)},${0.35 + rnd(i + 7) * 0.65})`; const y = rnd(i + 40) * H * 0.5, z = 0.7 + rnd(i + 90) ** 5 * 2.6; g.beginPath(); g.ellipse(rnd(i + 3) * W, y, z / Math.max(0.3, Math.sin((y / H) * Math.PI)), z, 0, 0, 7); g.fill(); } }
    const d = m.sun.dir, l = Math.hypot(...d), sx = (Math.atan2(d[2], d[0]) / (Math.PI * 2) + 0.5) * W, sy = (0.5 - Math.asin(d[1] / l) / Math.PI) * H;
    if (!S.stars) for (const o of [-W, 0, W]) { const r = g.createRadialGradient(sx + o, sy, 0, sx + o, sy, 260); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(0.09, 'rgba(255,252,225,.95)'); r.addColorStop(0.13, 'rgba(255,240,200,.35)'); r.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = r; g.fillRect(sx + o - 260, sy - 260, 520, 520); }
    for (let i = 0; i < (S.stars ? 0 : 19); i++) {
      const x = ((i * 0.618) % 1) * W, y = H * (0.3 + rnd(i + 4) * 0.17), w = 45 + rnd(i) * 95, far = (y / H - 0.3) / 0.17, k = 1 - far * 0.45;
      for (const o of [-W, 0, W]) for (const [col, up] of [[m.fog, 9], [S.cloud, 0]] as [string, number][]) { g.fillStyle = col; g.globalAlpha = up ? 0.75 : 0.95; g.beginPath(); for (let j = 0; j < 7; j++) { const X = x + o + (j / 6 - 0.5) * w * 1.7 * k, R = (w * 0.3 * (1 - Math.abs(j / 6 - 0.45)) + rnd(i * 9 + j) * w * 0.12) * k; g.moveTo(X + R, y + up); g.ellipse(X, y + up - R * 0.3, R, R * 0.72, 0, 0, 7); } g.fill(); }
      g.globalAlpha = 1;
    }
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; this.skies.set(m.id, t); return t;
  }
  /** what hangs in the sky at night: over the cheese the earth, over the roofs a big moon */
  private moons(g: CanvasRenderingContext2D, m: MapDef, W: number, H: number) {
    const x = W * 0.3, y = H * 0.31, R = 74, earth = m.theme === 'moon'; g.save(); const h = g.createRadialGradient(x, y, R, x, y, R * 2.4); h.addColorStop(0, earth ? 'rgba(130,190,255,.45)' : 'rgba(255,244,200,.45)'); h.addColorStop(1, 'rgba(130,190,255,0)'); g.fillStyle = h; g.fillRect(x - R * 3, y - R * 3, R * 6, R * 6);
    g.beginPath(); g.arc(x, y, R, 0, 7); g.clip(); g.fillStyle = earth ? '#3b8fe6' : '#fff3c8'; g.fillRect(x - R, y - R, R * 2, R * 2); g.fillStyle = earth ? '#58b868' : '#ecd99c'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(x + (rnd(i) - 0.5) * R * 1.8, y + (rnd(i + 9) - 0.5) * R * 1.8, R * (0.1 + rnd(i + 5) * 0.28), R * (0.08 + rnd(i + 2) * 0.2), i, 0, 7); g.fill(); }
    if (earth) { g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(x + (rnd(i + 30) - 0.5) * R * 1.7, y + (rnd(i + 60) - 0.5) * R * 1.8, R * 0.34, R * 0.06, 0.2, 0, 7); g.fill(); } }
    g.fillStyle = 'rgba(10,14,50,.35)'; g.beginPath(); g.rect(x - R, y - R, R * 2, R * 2); g.arc(x - R * 0.35, y - R * 0.25, R * 1.12, 0, 7, true); g.fill(); g.restore();
  }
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
    const tex = this.heaven(m), s = m.sun, d = new THREE.Vector3(...s.dir).normalize();
    this.scene.background = tex; this.scene.backgroundIntensity = 1;
    if (!this.lite) { let e = this.envs.get(m.id); if (!e) this.envs.set(m.id, (e = this.pm.fromEquirectangular(tex).texture)); this.scene.environment = e; this.scene.environmentIntensity = 0.5; }
    this.sun.position.copy(d).multiplyScalar(90).add(new THREE.Vector3(0, 4, 0)); this.sun.target.position.set(0, 4, 0); this.sun.color.set(s.color); this.sun.intensity = s.power * (this.lite ? 1.02 : 1.12);
    const c = this.sun.shadow.camera, e = Math.hypot(m.w, m.d) / 2 + 2; Object.assign(c, { left: -e, right: e, top: e * 0.86, bottom: -e * 0.86, near: 5, far: 180 }); c.updateProjectionMatrix();
    this.fill.color.set(s.sky); this.fill.groundColor.set(s.ground); this.fill.intensity = s.fill * (this.lite ? 2.3 : 1.36);
    this.scene.fog = new THREE.Fog(m.fog, 90, 420); this.stale = 3;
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
    if (m.theme === 'sand') { disc(e + 16, -0.05, '#f3d79c'); disc(e + 19, -0.12, '#dff3f0'); disc(400, -0.2, '#3fb4cf', 0.25); }
    else if (m.theme === 'dock') disc(400, -0.6, '#3c8fc0', 0.22);
    else if (m.theme === 'cake') this.cloth(e, disc);
    else disc(400, -0.05, { brick: '#a08a94', ruin: '#7fb35c', ice: '#eaf5fc', moon: '#eab23c', farm: '#8cc45c' }[m.theme] ?? '#7fb35c');
  }
  /** a plate, on a checked tablecloth */
  private cloth(e: number, disc: (r: number, y: number, col: string, rough?: number) => void) {
    disc(e + 3.4, -0.04, '#ffffff', 0.3); disc(e + 2.2, -0.03, '#ff9cc0', 0.3); disc(e + 1.7, -0.02, '#fffaf4', 0.3);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#fff6f8'; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(240,98,146,.42)'; g.fillRect(0, 0, 64, 128); g.fillRect(0, 0, 128, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(100, 100); t.anisotropy = this.lite ? 2 : 8; const o = new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2), toy(this.lite, { vertex: false, map: t })); o.position.y = -0.14; o.receiveShadow = false; this.world.add(o);
  }
  private top(m: MapDef, lit: Uint8Array) {
    const w = m.w, d = m.d, W = this.lite ? 1536 : 3072, H = Math.round((W * d) / w), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!, k = W / w, blot = (x: number, y: number, r: number, a: string, b: string) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }, cell = 2 * k;
    const speck = (n: number, a: string, b: string, z = 0.06) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(rnd(i) * W, rnd(i + 5000) * H, k * z, k * z); } };
    const patches = (n: number, a: string, r = 3) => { const clear = a.replace(/[\d.]+\)$/, '0)'); for (let i = 0; i < n; i++) blot(rnd(i + n) * W, rnd(i + 500 + n) * H, k * (1 + rnd(i + 900) * r), a, clear); };
    const flags = (n: number, cs: string[], gap: string, off = false) => { g.fillStyle = gap; g.fillRect(0, 0, W, H); const s = cell * n, q = k * 0.045; for (let y = 0; y * s < H; y++) for (let x = -1; x * s < W; x++) { g.fillStyle = cs[Math.floor(rnd(x * 7 + y * 131) * cs.length)]; g.beginPath(); g.roundRect(x * s + (off && y % 2 ? s / 2 : 0) + q, y * s + q, s - q * 2, s - q * 2, k * 0.08); g.fill(); } };
    if (m.theme === 'sand') { g.fillStyle = '#f2d69b'; g.fillRect(0, 0, W, H); patches(90, 'rgba(222,178,104,.4)'); patches(60, 'rgba(255,240,200,.5)'); g.lineWidth = k * 0.07; for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(206,158,86,.3)'; g.beginPath(); const y = rnd(i) * H, x = rnd(i + 80) * W; for (let j = 0; j < 14; j++) g.lineTo(x + j * k * 0.35, y + Math.sin(j * 0.9 + i) * k * 0.1); g.stroke(); } speck(5000, 'rgba(190,140,70,.35)', 'rgba(255,248,220,.55)'); }
    else if (m.theme === 'ice') { g.fillStyle = '#eef7fd'; g.fillRect(0, 0, W, H); patches(80, 'rgba(190,220,240,.45)'); patches(50, 'rgba(255,255,255,.8)'); for (let i = 0; i < 7; i++) { const x = rnd(i + 11) * W, y = rnd(i + 31) * H, R = k * (2 + rnd(i) * 1.6); for (const [q, c] of [[1.08, '#ffffff'], [1, '#a9dcf5'], [0.8, '#bfe7fa']] as [number, string][]) { g.fillStyle = c; g.beginPath(); for (let j = 0; j <= 24; j++) { const t = (j / 24) * Math.PI * 2, r = R * q * (1 + Math.sin(t * 3 + i) * 0.12); g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r * 0.8); } g.fill(); } } speck(5000, 'rgba(160,200,228,.4)', 'rgba(255,255,255,.9)'); }
    else if (m.theme === 'moon') { g.fillStyle = '#ffcf52'; g.fillRect(0, 0, W, H); patches(70, 'rgba(240,176,48,.45)'); patches(50, 'rgba(255,228,140,.5)'); for (let i = 0; i < 70; i++) { const x = rnd(i + 11) * W, y = rnd(i + 311) * H, R = k * (0.3 + rnd(i) ** 2 * 1.5); for (const [q, c, o] of [[1.16, 'rgba(255,234,160,.9)', -0.05], [1, '#e8a92e', 0], [0.82, '#f2b83c', 0.09]] as [number, string, number][]) { g.fillStyle = c; g.beginPath(); g.arc(x + R * o, y + R * o, R * q, 0, 7); g.fill(); } } }
    else if (m.theme === 'brick') { flags(0.5, ['#b9a7a3', '#c4b2ad', '#ae9c9a', '#bfada6'], '#8a7a7e', true); patches(50, 'rgba(110,80,100,.16)'); }
    else if (m.theme === 'ruin') { g.fillStyle = '#8cbd5f'; g.fillRect(0, 0, W, H); patches(90, 'rgba(180,212,110,.45)'); patches(60, 'rgba(96,146,74,.4)'); patches(26, 'rgba(196,164,110,.6)', 2.6); for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(74,116,48,.32)' : 'rgba(214,236,150,.4)'; g.fillRect(rnd(i + 3) * W, rnd(i + 6000) * H, k * 0.05, k * 0.16); } for (let i = 0; i < 120; i++) { g.fillStyle = ['#c9ccb6', '#b7bba2', '#d8dac6'][i % 3]; g.beginPath(); g.ellipse(rnd(i + 41) * W, rnd(i + 77) * H, k * (0.25 + rnd(i) * 0.5), k * (0.2 + rnd(i + 3) * 0.35), i, 0, 7); g.fill(); } }
    else if (m.theme === 'cake') { g.fillStyle = '#fff8f0'; g.fillRect(0, 0, W, H); patches(40, 'rgba(255,205,220,.4)'); for (let i = 0; i < 34; i++) { const x = rnd(i + 21) * W, y = rnd(i + 121) * H, R = k * (0.35 + rnd(i) * 0.9); g.fillStyle = ['#ffb3cf', '#fff', '#ffe2a6', '#bff0df'][i % 4]; g.beginPath(); for (let j = 0; j <= 20; j++) { const t = (j / 20) * Math.PI * 2, q = R * (1 + Math.sin(t * 4 + i) * 0.16); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.fill(); } for (let i = 0; i < 520; i++) { g.save(); g.translate(rnd(i + 5) * W, rnd(i + 705) * H); g.rotate(rnd(i) * 7); g.fillStyle = ['#ff5b8a', '#ffd23c', '#5bc8f2', '#8ad65a', '#b57bf0'][i % 5]; g.beginPath(); g.roundRect(-k * 0.11, -k * 0.03, k * 0.22, k * 0.06, k * 0.03); g.fill(); g.restore(); } }
    else if (m.theme === 'farm') { g.fillStyle = '#9ccc62'; g.fillRect(0, 0, W, H); patches(80, 'rgba(190,220,110,.45)'); patches(50, 'rgba(110,160,74,.35)'); g.lineCap = g.lineJoin = 'round'; for (const [q, c] of [[3.4, 'rgba(206,164,104,.55)'], [2.6, '#d6ab70'], [1.5, '#e0b981']] as [number, string][]) { g.strokeStyle = c; g.lineWidth = k * q; g.beginPath(); for (let j = 0; j <= 40; j++) { const t = j / 40; g.lineTo((0.06 + t * 0.88) * W, (0.5 + Math.sin(t * Math.PI * 2) * 0.2) * H); } g.stroke(); g.beginPath(); g.moveTo(W * 0.27, H * 0.46); g.lineTo(W * 0.27, H * 0.7); g.moveTo(W * 0.73, H * 0.54); g.lineTo(W * 0.73, H * 0.3); g.stroke(); } for (let i = 0; i < 8000; i++) { g.fillStyle = i % 2 ? 'rgba(84,130,52,.3)' : 'rgba(226,240,150,.4)'; g.fillRect(rnd(i + 3) * W, rnd(i + 6000) * H, k * 0.05, k * 0.15); } for (let i = 0; i < 500; i++) { g.save(); g.translate(rnd(i + 45) * W, rnd(i + 845) * H); g.rotate(rnd(i) * 7); g.fillStyle = 'rgba(240,203,90,.85)'; g.fillRect(-k * 0.16, -k * 0.015, k * 0.32, k * 0.03); g.restore(); } }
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
    cam.position.copy(c).add(from); cam.lookAt(c); l.position.set(2, 4, 3); s.add(o, l, new THREE.HemisphereLight(0xffffff, 0xd9b48c, 2)); s.environment = this.glow(); s.environmentIntensity = 0.8;
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.r.setRenderTarget(null); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(s, cam);
    const u = this.canvas.toDataURL('image/webp', 0.9); this.r.toneMapping = tm; return u;
  }
}
