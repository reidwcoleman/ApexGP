import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { glassy, loadPack, merge, toy, url, type Model, type Placed, type Toy } from './kit.ts';
import { TRAIN, outline, rail, type MapDef } from './maps.ts';

const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** The picture: the room round the table, what stands on it, the light, and what is done to the frame at the end. */
export class Stage {
  readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(78, 1, 0.03, 260); readonly r: THREE.WebGLRenderer; readonly sun = new THREE.DirectionalLight(0xffffff, 1); readonly fill = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  kit = new Map<string, Model>(); gear = new Map<string, Model>(); mat!: Toy; private glass!: THREE.Material; private readonly world = new THREE.Group(); private composer: EffectComposer | null = null; private ao: N8AOPostPass | null = null; private cars: THREE.Object3D[] = []; private readonly rooms = new Map<string, THREE.Texture>(); private pm: THREE.PMREMGenerator; private envs = new Map<string, THREE.Texture>(); private n = 0; map: MapDef | null = null;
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
      Object.assign(this.ao.configuration, { aoRadius: 1.5, distanceFalloff: 0.7, intensity: 1.5, halfRes: true, gammaCorrection: false, color: new THREE.Color(0.12, 0.05, 0.03) });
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
    if (!t) { t = await new THREE.TextureLoader().loadAsync(url(`${id}.webp`)); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; this.rooms.set(id, t); }
    return t;
  }
  async build(m: MapDef) {
    if (this.map === m) return;
    this.map = m;
    this.world.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const q = o.material as THREE.MeshStandardMaterial; if (q !== this.mat && q !== this.glass) { q.map?.dispose(); q.dispose(); } } });
    this.world.clear(); this.cars = [];
    const put: Placed[] = m.puts.filter((p) => this.kit.has(p.p) && p.s > 0.01).map((p) => ({ m: this.kit.get(p.p)!, mat: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(p.s, p.s, p.s)) }));
    const nest = this.gear.get('nest')!;
    for (const n of m.nests) put.push({ m: nest, mat: new THREE.Matrix4().makeTranslation(n.x, n.y + 0.02, n.z) });
    const all = new THREE.Mesh(merge(put)!, this.mat); all.castShadow = all.receiveShadow = true; this.world.add(all);
    const gl = merge(put, true);
    if (gl) { const g = new THREE.Mesh(gl, this.glass); g.receiveShadow = true; g.renderOrder = 2; this.world.add(g); }
    if (m.id !== 'fridge') this.table(m);
    if (m.train) for (const [k, p] of ['engine', 'wagon_logs', 'wagon_open'].entries()) { const o = new THREE.Mesh(merge([{ m: this.kit.get(p)!, mat: k ? new THREE.Matrix4() : new THREE.Matrix4().makeRotationY(Math.PI) }])!, this.mat); o.castShadow = o.receiveShadow = true; this.cars.push(o); this.world.add(o); }
    const tex = await this.room(m.room);
    this.scene.background = tex; this.scene.backgroundIntensity = m.room === 'night' ? 1.7 : 1.15; this.scene.backgroundRotation.y = m.turn;
    if (!this.lite) { let e = this.envs.get(m.room); if (!e) this.envs.set(m.room, (e = this.pm.fromEquirectangular(tex).texture)); this.scene.environment = e; this.scene.environmentIntensity = m.room === 'night' ? 4 : 1.15; this.scene.environmentRotation.y = m.turn; }
    const s = m.sun, d = new THREE.Vector3(...s.dir).normalize(), cy = m.id === 'fridge' ? 13 : 2;
    this.sun.position.copy(d).multiplyScalar(70).add(new THREE.Vector3(0, cy, 0)); this.sun.target.position.set(0, cy, 0); this.sun.color.set(s.color); this.sun.intensity = s.power * (this.lite ? 0.95 : 1);
    const c = this.sun.shadow.camera, e = Math.hypot(m.w, m.d) / 2 + 2; Object.assign(c, { left: -e, right: e, top: e * 0.86, bottom: -e * 0.86, near: 5, far: 140 }); c.updateProjectionMatrix();
    this.fill.color.set(s.sky); this.fill.groundColor.set(s.ground); this.fill.intensity = s.fill * (this.lite ? 2.9 : 2.1);
    this.scene.fog = m.id === 'fridge' ? null : new THREE.Fog(s && m.fog, 60, 210);
    this.stale = 3;
  }
  /** the table top, its cloth or its boards, and what hangs over the side */
  private table(m: MapDef) {
    const o = outline(m), shape = new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ShapeGeometry(shape, 4).rotateX(-Math.PI / 2), uv = g.getAttribute('uv') as THREE.BufferAttribute, p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / m.w + 0.5, 0.5 - p.getZ(i) / m.d);
    const map = this.top(m), top = new THREE.Mesh(g, toy(this.lite, { map, vertex: false, rough: m.id === 'bench' ? 0.7 : 0.92 }));
    top.receiveShadow = true; this.world.add(top);
    const cloth = m.id === 'brunch', deep = cloth ? 7 : 1.6, pos: number[] = [], uvs: number[] = [], ix: number[] = [], pts: [number, number][] = [];
    for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6)); for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    const rows = cloth ? 6 : 1;
    pts.forEach(([x, z], i) => { const l = Math.hypot(x, z), f = i * 0.6; for (let r = 0; r <= rows; r++) { const t = r / rows, w = cloth ? 1 + (t * (0.55 + 0.5 * Math.sin(f * 0.8) + 0.25 * Math.sin(f * 1.9 + 1))) / l : 1; pos.push(x * w, -deep * t * (cloth ? 1 + 0.03 * Math.sin(f * 0.5) : 1), z * w); uvs.push(f / 4, t * (deep / 4)); } });
    for (let i = 0; i < pts.length; i++) for (let r = 0; r < rows; r++) { const a = i * (rows + 1) + r, b = ((i + 1) % pts.length) * (rows + 1) + r; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); s.setIndex(ix); s.computeVertexNormals();
    const side = toy(this.lite, { vertex: false, color: cloth ? '#f3e2c6' : m.id === 'trains' ? '#7a4a2c' : '#9c6b3f', rough: 0.85 }); side.side = THREE.DoubleSide;
    const sk = new THREE.Mesh(s, side); sk.receiveShadow = true; this.world.add(sk);
  }
  private top(m: MapDef) {
    const W = this.lite ? 1536 : 3072, H = Math.round((W * m.d) / m.w), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!, k = W / m.w, X = (x: number) => (x + m.w / 2) * k, Z = (z: number) => (z + m.d / 2) * k;
    if (m.id === 'brunch') {
      g.fillStyle = '#f8ecd8'; g.fillRect(0, 0, W, H);
      const s = 1.55 * k; g.fillStyle = 'rgba(214,92,66,.30)';
      for (let x = 0; x < W; x += s * 2) g.fillRect(x, 0, s, H);
      for (let y = 0; y < H; y += s * 2) g.fillRect(0, y, W, s);
      const mat = (x: number, z: number, w: number, d: number, col: string, a: number) => { g.save(); g.translate(X(x), Z(z)); g.rotate(a); g.fillStyle = 'rgba(80,40,20,.22)'; g.beginPath(); g.roundRect((-w / 2) * k + 4, (-d / 2) * k + 6, w * k, d * k, k * 0.6); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect((-w / 2) * k, (-d / 2) * k, w * k, d * k, k * 0.6); g.fill(); g.strokeStyle = 'rgba(255,246,226,.75)'; g.lineWidth = k * 0.12; g.setLineDash([k * 0.4, k * 0.3]); g.beginPath(); g.roundRect((-w / 2 + 0.5) * k, (-d / 2 + 0.5) * k, (w - 1) * k, (d - 1) * k, k * 0.4); g.stroke(); g.setLineDash([]); g.restore(); };
      for (const q of [1, -1]) { mat(-24.5 * q, 0, 10, 13, q > 0 ? '#e08a4a' : '#5b86b8', 0); mat(-5 * q, 15.2 * q, 11, 8, '#7ea67e', 0.05); mat(-17.6 * q, -16 * q, 9.5, 8.4, '#e6b84f', -0.06); }
      mat(0, 0, 13, 11, '#d9708a', 0);
      g.strokeStyle = 'rgba(200,70,50,.75)'; g.lineWidth = k * 0.35; g.strokeRect(k * 1.2, k * 1.2, W - k * 2.4, H - k * 2.4);
      for (let i = 0; i < 900; i++) { g.fillStyle = ['#b9803f', '#8d5727', '#d9a765'][i % 3]; const x = rnd(i) * W, y = rnd(i + 7000) * H, r = k * (0.03 + rnd(i + 99) * 0.07); g.beginPath(); g.ellipse(x, y, r, r * 0.7, i, 0, 7); g.fill(); }
      const ring = (x: number, z: number, r: number) => { g.strokeStyle = 'rgba(120,70,30,.28)'; g.lineWidth = k * 0.16; g.beginPath(); g.arc(X(x), Z(z), r * k, 0.4, 6); g.stroke(); }; ring(-14, 8, 1.4); ring(9, 5.5, 1.4); ring(20, -12, 1.4);
    } else if (m.id === 'trains') {
      g.fillStyle = '#86a860'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 260; i++) { const x = rnd(i) * W, y = rnd(i + 500) * H, r = k * (1.5 + rnd(i + 900) * 4), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, i % 2 ? 'rgba(168,196,110,.34)' : 'rgba(88,130,70,.30)'); q.addColorStop(1, 'rgba(120,160,90,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      const road = (w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w * k; g.lineCap = g.lineJoin = 'round'; for (const q of [1, -1]) { g.beginPath(); g.moveTo(X(-28 * q), Z(0)); g.lineTo(X(-22 * q), Z(0)); g.quadraticCurveTo(X(-19.4 * q), Z(0), X(-19.6 * q), Z(5 * q)); g.quadraticCurveTo(X(-19 * q), Z(9 * q), X(-23 * q), Z(17 * q)); g.moveTo(X(-19.5 * q), Z(0)); g.lineTo(X(-9 * q), Z(0)); g.moveTo(X(-19.6 * q), Z(5 * q)); g.quadraticCurveTo(X(-17 * q), Z(14.6 * q), X(0), Z(14.4 * q)); g.stroke(); } };
      road(3.4, '#c9b184'); road(3, '#dcc698'); g.setLineDash([k * 0.8, k * 0.8]); road(0.14, '#fff4d6'); g.setLineDash([]);
      g.strokeStyle = '#a89c8a'; g.lineWidth = k * 3.1; g.beginPath(); g.roundRect(X(-17), Z(-11), 34 * k, 22 * k, 6 * k); g.stroke();
      for (let i = 0; i < 9000; i++) { const s = rnd(i) * (2 * 56), x = s < 56 ? rnd(i + 3) * W : rnd(i + 3) * W, y = rnd(i + 5) * H; g.fillStyle = i % 2 ? 'rgba(60,90,45,.35)' : 'rgba(205,225,150,.35)'; g.fillRect(x, y, k * 0.06, k * 0.14); }
      for (let i = 0; i < 240; i++) { g.fillStyle = ['#fff', '#ffd95e', '#f59ab0'][i % 3]; g.beginPath(); g.arc(rnd(i + 41) * W, rnd(i + 77) * H, k * 0.08, 0, 7); g.fill(); }
    } else {
      const n = 9, h = H / n;
      for (let i = 0; i < n; i++) {
        const l = 46 + rnd(i) * 9; g.fillStyle = `hsl(${27 + rnd(i + 3) * 5} 42% ${l}%)`; g.fillRect(0, i * h, W, h);
        for (let j = 0; j < 70; j++) { const y = i * h + rnd(i * 91 + j) * h, a = rnd(i * 37 + j) * 0.18; g.strokeStyle = j % 3 ? `rgba(80,44,20,${a})` : `rgba(255,214,160,${a})`; g.lineWidth = 1 + rnd(j) * k * 0.06; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += W / 14) g.lineTo(x, y + Math.sin(x * 0.004 + j + i * 5) * k * 0.14); g.stroke(); }
        for (let j = 0; j < 2; j++) { const x = rnd(i * 7 + j) * W, y = (i + 0.3 + rnd(i + j * 3) * 0.4) * h; for (let r = 5; r > 0; r--) { g.strokeStyle = `rgba(70,36,16,${0.5 - r * 0.07})`; g.lineWidth = k * 0.06; g.beginPath(); g.ellipse(x, y, r * k * 0.16, r * k * 0.09, 0, 0, 7); g.stroke(); } }
        g.fillStyle = 'rgba(45,22,10,.75)'; g.fillRect(0, i * h - k * 0.05, W, k * 0.1);
        for (const x of [0.012, 0.5, 0.988]) for (const y of [0.25, 0.75]) { g.fillStyle = '#5a5550'; g.beginPath(); g.arc(x * W, (i + y) * h, k * 0.11, 0, 7); g.fill(); }
      }
      for (let i = 0; i < 26; i++) { const x = rnd(i + 11) * W, y = rnd(i + 23) * H, r = k * (0.8 + rnd(i) * 2.2), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(58,36,20,.42)'); q.addColorStop(1, 'rgba(58,36,20,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < 1500; i++) { const c0 = Math.floor(rnd(i) * 26), a = rnd(i + 5) * 6.3, d = rnd(i + 9) * 2.4 * k; g.fillStyle = i % 4 ? '#3f2a1a' : '#6a4a2e'; g.beginPath(); g.arc(rnd(c0 + 11) * W + Math.cos(a) * d, rnd(c0 + 23) * H + Math.sin(a) * d, k * (0.03 + rnd(i + 2) * 0.07), 0, 7); g.fill(); }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.lite ? 2 : 8; return t;
  }
  private k = 1;
  /** fewer pixels, for a machine that cannot keep up */
  soften(k: number) { this.k = k; this.resize(); }
  resize() { this.r.setPixelRatio(Math.min(devicePixelRatio, [0.8, 1, 1.5][this.tier]) * this.k); this.r.setSize(innerWidth, innerHeight, false); this.composer?.setSize(innerWidth, innerHeight, false); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); }
  private stale = 3;
  /** the train goes round by the match's clock */
  train(t: number) { this.cars.forEach((c, i) => { const p = rail(t * TRAIN.v + TRAIN.cars[i]); c.position.set(p.x, 0.18, p.z); c.rotation.y = p.yaw; }); }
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
