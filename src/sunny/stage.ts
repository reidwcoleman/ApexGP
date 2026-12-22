import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { get, glassy, loadPack, merge, toy, url, type Model, type Placed, type Toy } from './kit.ts';
import { outline, type MapDef } from './maps.ts';

const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** The picture: the room round the table, what stands on it, the light, and what is done to the frame at the end. */
export class Stage {
  readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(78, 1, 0.03, 260); readonly r: THREE.WebGLRenderer; readonly sun = new THREE.DirectionalLight(0xffffff, 1); readonly fill = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  kit = new Map<string, Model>(); gear = new Map<string, Model>(); mat!: Toy; private glass!: THREE.Material; private readonly world = new THREE.Group(); private composer: EffectComposer | null = null; private ao: N8AOPostPass | null = null; private readonly rooms = new Map<string, THREE.Texture>(); private pm: THREE.PMREMGenerator; private envs = new Map<string, THREE.Texture>(); private n = 0; map: MapDef | null = null;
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
  private async room(id: string) {
    let t = this.rooms.get(id);
    if (!t) { const src = URL.createObjectURL(await (await get(`${id}.webp`)).blob()); t = await new THREE.TextureLoader().loadAsync(src); URL.revokeObjectURL(src); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; this.rooms.set(id, t); }
    return t;
  }
  async build(m: MapDef) {
    if (this.map === m) return;
    this.map = m;
    this.world.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const q = o.material as THREE.MeshStandardMaterial; if (q !== this.mat && q !== this.glass) { q.map?.dispose(); q.dispose(); } } });
    this.world.clear();
    const put: Placed[] = m.puts.map((p) => ({ m: this.kit.get(p.p)!, mat: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(p.s, p.s, p.s)) }));
    const lit = new Uint8Array(await (await get(`light_${m.id}.bin`)).arrayBuffer()); let at = 0;
    if (this.map !== m) return;
    for (const p of put) { const n = p.m.pos.length / 3; p.lit = lit.subarray(at, at + n); at += n; }
    this.nests = new THREE.Group(); for (const n of m.nests) { const o = new THREE.Mesh(merge([{ m: this.gear.get('nest')!, mat: new THREE.Matrix4() }])!, this.mat); o.position.set(n.x, n.y + 0.02, n.z); o.castShadow = o.receiveShadow = true; this.nests.add(o); } this.nests.visible = this.withNests; this.world.add(this.nests);
    const all = new THREE.Mesh(merge(put)!, this.mat); all.castShadow = all.receiveShadow = true; this.world.add(all);
    const gl = merge(put, true);
    if (gl) { const g = new THREE.Mesh(gl, this.glass); g.receiveShadow = true; g.renderOrder = 2; this.world.add(g); }
    this.table(m, lit.subarray(at));
    const tex = await this.room(m.room);
    this.scene.background = tex; this.scene.backgroundIntensity = m.room === 'night' ? 1.7 : 1.15; this.scene.backgroundRotation.y = m.turn;
    if (!this.lite) { let e = this.envs.get(m.room); if (!e) this.envs.set(m.room, (e = this.pm.fromEquirectangular(tex).texture)); this.scene.environment = e; this.scene.environmentIntensity = m.room === 'night' ? 4 : 1.15; this.scene.environmentRotation.y = m.turn; }
    const s = m.sun, d = new THREE.Vector3(...s.dir).normalize(), cy = 2;
    this.sun.position.copy(d).multiplyScalar(70).add(new THREE.Vector3(0, cy, 0)); this.sun.target.position.set(0, cy, 0); this.sun.color.set(s.color); this.sun.intensity = s.power * (this.lite ? 0.95 : 1);
    const c = this.sun.shadow.camera, e = Math.hypot(m.w, m.d) / 2 + 2; Object.assign(c, { left: -e, right: e, top: e * 0.86, bottom: -e * 0.86, near: 5, far: 140 }); c.updateProjectionMatrix();
    this.fill.color.set(s.sky); this.fill.groundColor.set(s.ground); this.fill.intensity = s.fill * (this.lite ? 2.9 : 2.1);
    this.scene.fog = new THREE.Fog(m.fog, 60, 210);
    this.stale = 3;
  }
  /** the table top, its cloth or its boards, and what hangs over the side */
  private withNests = false; private nests: THREE.Group | null = null;
  /** the nests are only there when there are chicks to need them */
  hatching(on: boolean) { this.withNests = on; if (this.nests) this.nests.visible = on; this.stale = 3; }
  private table(m: MapDef, lit: Uint8Array) {
    const o = outline(m), shape = new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ShapeGeometry(shape, 4).rotateX(-Math.PI / 2), uv = g.getAttribute('uv') as THREE.BufferAttribute, p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (m.w + 2.4) + 0.5, 0.5 - p.getZ(i) / (m.d + 2.4));
    const map = this.top(m, lit), top = new THREE.Mesh(g, toy(this.lite, { map, vertex: false, rough: 0.9 }));
    top.receiveShadow = true; this.world.add(top);
    const cloth = m.id === 'lane', deep = cloth ? 7 : 1.6, pos: number[] = [], uvs: number[] = [], ix: number[] = [], pts: [number, number][] = [];
    for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6)); for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    const rows = cloth ? 6 : 1;
    pts.forEach(([x, z], i) => { const l = Math.hypot(x, z), f = i * 0.6; for (let r = 0; r <= rows; r++) { const t = r / rows, w = cloth ? 1 + (t * (0.55 + 0.5 * Math.sin(f * 0.8) + 0.25 * Math.sin(f * 1.9 + 1))) / l : 1; pos.push(x * w, -deep * t * (cloth ? 1 + 0.03 * Math.sin(f * 0.5) : 1), z * w); uvs.push(f / 4, t * (deep / 4)); } });
    for (let i = 0; i < pts.length; i++) for (let r = 0; r < rows; r++) { const a = i * (rows + 1) + r, b = ((i + 1) % pts.length) * (rows + 1) + r; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); s.setIndex(ix); s.computeVertexNormals();
    const side = toy(this.lite, { vertex: false, color: cloth ? '#f3e2c6' : m.id === 'blocks' ? '#6f8fb8' : '#9c6b3f', rough: 0.85 }); side.side = THREE.DoubleSide;
    const sk = new THREE.Mesh(s, side); sk.receiveShadow = true; this.world.add(sk);
  }
  private top(m: MapDef, lit: Uint8Array) {
    const w = m.w + 2.4, d = m.d + 2.4, W = this.lite ? 1536 : 3072, H = Math.round((W * d) / w), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!, k = W / w, blot = (x: number, y: number, r: number, a: string, b: string) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }, ox = 1.2 * k, cell = 2 * k;
    if (m.id === 'keep') {
      const n = Math.round(d / 2.1), h = H / n;
      for (let i = 0; i < n; i++) {
        g.fillStyle = `hsl(${30 + rnd(i + 3) * 5} 38% ${66 + rnd(i) * 7}%)`; g.fillRect(0, i * h, W, h);
        for (let j = 0; j < 46; j++) { const y = i * h + rnd(i * 91 + j) * h; g.strokeStyle = `rgba(110,66,34,${rnd(i * 37 + j) * 0.14})`; g.lineWidth = 1 + rnd(j) * k * 0.05; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += W / 12) g.lineTo(x, y + Math.sin(x * 0.004 + j + i * 5) * k * 0.12); g.stroke(); }
        g.fillStyle = 'rgba(80,44,22,.55)'; g.fillRect(0, i * h - k * 0.04, W, k * 0.08); for (let j = 0; j < 3; j++) g.fillRect(((j + rnd(i * 5)) / 3) * W, i * h, k * 0.07, h);
      }
      for (const [r, col] of [[9.4, '#b5463a'], [8.7, '#f0dfbd'], [8.2, '#c9584a'], [5.4, '#f0dfbd'], [5, '#4f7f95']] as [number, string][]) { g.fillStyle = col; g.beginPath(); g.ellipse(W / 2, H / 2, r * k, r * k * 0.86, 0, 0, 7); g.fill(); }
    } else if (m.id === 'lane') {
      for (let y = 0; y * cell < H; y++) for (let x = 0; x * cell < W; x++) { g.fillStyle = (x + y) % 2 ? '#fbf1e2' : '#cfe8da'; g.fillRect(x * cell + ox - cell, y * cell + ox - cell, cell, cell); }
      g.strokeStyle = 'rgba(190,150,120,.35)'; g.lineWidth = k * 0.05; for (let x = ox; x < W; x += cell) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = ox; y < H; y += cell) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let i = 0; i < 900; i++) { g.save(); g.translate(rnd(i) * W, rnd(i + 7000) * H); g.rotate(i); g.fillStyle = ['#e8607a', '#f2b134', '#5b9bd0', '#7fa66a'][i % 4]; g.beginPath(); g.roundRect(-k * 0.12, -k * 0.035, k * 0.24, k * 0.07, k * 0.03); g.fill(); g.restore(); }
    } else if (m.id === 'blocks') {
      const s = cell * 2, col = ['#a9cdea', '#f4dfa0', '#b9dcb4', '#f0bdb2'], knob = (x: number, y: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, k * 0.42, 0, 7); g.fill(); };
      for (let y = -1; y * s < H; y++) for (let x = -1; x * s < W; x++) { g.fillStyle = col[(x + y * 2 + 8) % 4]; g.fillRect(x * s + ox, y * s + ox, s, s); }
      for (let y = -1; y * s < H; y++) for (let x = -1; x * s < W; x++) { const f = col[(x + y * 2 + 8) % 4], X = x * s + ox, Y = y * s + ox; for (const q of [0.27, 0.73]) { knob(X + s + k * 0.22, Y + s * q, f); knob(X + s * q, Y + s + k * 0.22, f); } }
      for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.18)' : 'rgba(70,70,110,.08)'; g.fillRect(rnd(i) * W, rnd(i + 5) * H, k * 0.06, k * 0.06); }
    } else {
      g.fillStyle = '#a3c077'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 160; i++) blot(rnd(i) * W, rnd(i + 500) * H, k * (1.5 + rnd(i + 900) * 3.5), i % 2 ? 'rgba(196,216,140,.4)' : 'rgba(110,150,84,.32)', 'rgba(150,180,110,0)');
      for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(80,115,55,.3)' : 'rgba(220,236,165,.35)'; g.fillRect(rnd(i + 3) * W, rnd(i + 5) * H, k * 0.05, k * 0.15); }
      for (let i = 0; i < 90; i++) { const q = i / 90, x = q * W + Math.sin(i * 3) * k * 0.4, y = (i % 3 === 0 ? 0.5 : i % 3 === 1 ? 0.24 : 0.76) * H + Math.sin(q * 9 + i) * k * 1.1; g.fillStyle = 'rgba(90,70,40,.25)'; g.beginPath(); g.ellipse(x + 4, y + 5, k * 0.72, k * 0.56, i, 0, 7); g.fill(); g.fillStyle = ['#d9cfb8', '#c9beA6', '#e3dac6'][i % 3]; g.beginPath(); g.ellipse(x, y, k * 0.72, k * 0.56, i, 0, 7); g.fill(); }
      for (let i = 0; i < 160; i++) { g.fillStyle = ['#fff', '#ffd95e', '#f59ab0'][i % 3]; g.beginPath(); g.arc(rnd(i + 41) * W, rnd(i + 77) * H, k * 0.08, 0, 7); g.fill(); }
    }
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
