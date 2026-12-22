import * as THREE from 'three';
import { TEAMS, type GunId, type Look } from './data.ts';
import { merge, toy, type Model, type Toy } from './kit.ts';
import type { Actor } from './match.ts';
import type { Stage } from './stage.ts';
/** The eggs themselves: a painted shell with a face, boots, gloves and a hat; and the chick that comes out of it. */
const geo = new Map<string, THREE.BufferGeometry>();
export function part(s: Stage, name: string): THREE.BufferGeometry { let g = geo.get(name); if (!g) geo.set(name, (g = merge([{ m: s.gear.get(name) as Model, mat: new THREE.Matrix4() }])!)); return g; }
export const SHELL_LOW = 0.09, SHELL_TALL = 1.07;
function shell() { const p: THREE.Vector2[] = []; for (let i = 0; i <= 22; i++) { const a = (i / 22) * Math.PI; p.push(new THREE.Vector2(Math.max(1e-4, 0.435 * Math.sin(a) * (1 + 0.15 * Math.cos(a))), SHELL_LOW + (SHELL_TALL / 2) * (1 - Math.cos(a)))); } return new THREE.LatheGeometry(p, 32); }
let SHELL: THREE.BufferGeometry, BAND: THREE.BufferGeometry, FACE: THREE.BufferGeometry, BROW: THREE.BufferGeometry, CRACKS: THREE.Texture;
const radius = (y: number) => { const c = 1 - (y - SHELL_LOW) / (SHELL_TALL / 2), a = Math.acos(THREE.MathUtils.clamp(c, -1, 1)); return 0.435 * Math.sin(a) * (1 + 0.15 * c); };
function plain(list: [THREE.BufferGeometry, string, number][]): THREE.BufferGeometry {
  // little pieces of one colour each, as one mesh with the toys' corners
  const models = list.map(([g, c, rough]) => { const n = g.toNonIndexed(), k = n.getAttribute('position').count, q = new THREE.Color(c), col = new Float32Array(k * 3), rm = new Float32Array(k * 3); for (let i = 0; i < k; i++) { q.toArray(col, i * 3); rm.set([rough, 0, 0], i * 3); } return { m: { pos: n.getAttribute('position').array as Float32Array, nor: n.getAttribute('normal').array as Float32Array, col, rm, index: Uint32Array.from({ length: k }, (_, i) => i), glass: new Uint32Array(0), lo: [], hi: [] }, mat: new THREE.Matrix4() }; });
  return merge(models)!;
}
function prepare() {
  if (SHELL) return;
  SHELL = shell();
  const b: THREE.Vector2[] = []; for (let i = 0; i <= 6; i++) { const y = 0.3 + i * 0.022; b.push(new THREE.Vector2(radius(y) + 0.012 + 0.008 * Math.sin((i / 6) * Math.PI), y)); }
  BAND = new THREE.LatheGeometry(b, 32);
  const eye = (s: number): [THREE.BufferGeometry, string, number][] => { const y = 0.72, z = -radius(y) - 0.004, x = s * 0.135, put = (g: THREE.BufferGeometry, dz: number, dx = 0, dy = 0) => g.rotateY(s * -0.32).translate(x + dx, y + dy, z + 0.03 + dz); return [[put(new THREE.SphereGeometry(0.098, 18, 12).scale(1, 1.22, 0.34), 0), '#fffdf6', 0.25], [put(new THREE.SphereGeometry(0.054, 14, 10).scale(1, 1.2, 0.36), -0.026, s * -0.012, -0.006), '#241f2b', 0.15], [put(new THREE.SphereGeometry(0.017, 8, 6), -0.045, 0.012, 0.028), '#ffffff', 0.1]]; };
  const smile = new THREE.TorusGeometry(0.06, 0.014, 6, 14, Math.PI * 0.8).rotateZ(Math.PI * 1.1).rotateY(Math.PI).translate(0, 0.585, -radius(0.55) - 0.012);
  const cheek = (s: number): [THREE.BufferGeometry, string, number] => [new THREE.SphereGeometry(0.045, 10, 8).scale(1, 0.7, 0.25).rotateY(s * -0.6).translate(s * 0.245, 0.585, -Math.sqrt(radius(0.585) ** 2 - 0.245 ** 2) - 0.002), '#f58a86', 0.8];
  FACE = plain([...eye(1), ...eye(-1), [smile, '#5b2a22', 0.6], cheek(1), cheek(-1)]);
  BROW = plain([[new THREE.CapsuleGeometry(0.016, 0.1, 4, 8).rotateZ(Math.PI / 2), '#4a2f22', 0.8]]);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.lineCap = 'round';
  // cracks: three lots, each in its own colour, the worse the later
  let seed = 5; const r = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
  g.globalCompositeOperation = 'lighter';
  const line = (x: number, y: number, a: number, len: number, w: number, col: string) => { while (len > 0) { const s = 14 + r() * 20, X = x + Math.cos(a) * s, Y = y + Math.sin(a) * s * 0.9; g.strokeStyle = col; g.lineWidth = w; for (const o of [-1024, 0, 1024]) { g.beginPath(); g.moveTo(x + o, y); g.lineTo(X + o, Y); g.stroke(); } x = X; y = Y; len -= s; a += (r() - 0.5) * 1.9; w = Math.max(2, w * 0.93); if (r() < 0.28) line(x, y, a + (r() < 0.5 ? 1 : -1) * (0.7 + r() * 0.6), len * 0.5, w * 0.7, col); } };
  for (let k = 0; k < 12; k++) line(r() * 1024, 90 + r() * 300, r() * 6.3, 130 + r() * 110, 7, ['#f00', '#0f0', '#00f'][k % 3]);
  CRACKS = new THREE.CanvasTexture(c); CRACKS.wrapS = THREE.RepeatWrapping;
}
const skins = new Map<string, THREE.Texture>();
/** the paint on a shell: u goes round it (the face is at u = 0.5), v up it */
export function paint(l: Look): THREE.Texture {
  const key = l.color + l.pattern, had = skins.get(key);
  if (had) return had;
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!, base = new THREE.Color(l.color), hsl = { h: 0, s: 0, l: 0 }; base.getHSL(hsl, THREE.SRGBColorSpace);
  const dark = hsl.l < 0.45, ink = (d: number, h = 0) => `hsl(${((hsl.h + h) % 1) * 360} ${Math.min(90, hsl.s * 100 + 12)}% ${THREE.MathUtils.clamp(hsl.l * 100 + (dark ? d : -d), 8, 96)}%)`, R = (n: number) => { const s = Math.sin(n * 78.233 + 12.9) * 43758.5453; return s - Math.floor(s); };
  g.fillStyle = l.color; g.fillRect(0, 0, W, H);
  // (narrower toward the ends of the egg, so shapes are drawn wider there)
  const wide = (y: number) => 1 / Math.max(0.25, Math.sin((y / H) * Math.PI)), A = ink(20), B = ink(34, 0.08), white = dark ? '#fff3da' : '#fffdf6';
  if (l.pattern === 'plain') for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(120,80,50,${0.05 + R(i) * 0.08})`; const y = R(i + 50) * H; g.beginPath(); g.ellipse(R(i + 9) * W, y, (1 + R(i) * 2) * wide(y), 1 + R(i) * 2, 0, 0, 7); g.fill(); }
  else if (l.pattern === 'freckles') for (let i = 0; i < 260; i++) { g.fillStyle = i % 3 ? A : B; const y = R(i + 50) * H, s = 2 + R(i * 3) ** 3 * 11; g.beginPath(); g.ellipse(R(i + 9) * W, y, s * wide(y), s, 0, 0, 7); g.fill(); }
  else if (l.pattern === 'stripes') for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? A : white; g.fillRect(0, i * 58 + 12, W, 26); }
  else if (l.pattern === 'dots') for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { const y = 34 + j * 64; g.fillStyle = (i + j) % 3 ? white : B; g.beginPath(); g.ellipse((i + (j % 2) / 2) * 64, y, 15 * Math.min(2, wide(y)), 16, 0, 0, 7); g.fill(); }
  else if (l.pattern === 'zigzag' || l.pattern === 'waves') for (let j = 0; j < 7; j++) { g.strokeStyle = [A, white, B][j % 3]; g.lineWidth = 17; g.lineJoin = 'miter'; g.beginPath(); for (let x = -32; x <= W + 32; x += l.pattern === 'waves' ? 8 : 32) g.lineTo(x, 40 + j * 72 + (l.pattern === 'waves' ? Math.sin((x / W) * Math.PI * 16) * 14 : ((x / 32) & 1) * 30)); g.stroke(); }
  else if (l.pattern === 'gingham') { g.globalAlpha = 0.5; g.fillStyle = A; for (let i = 0; i < 16; i++) g.fillRect(i * 64, 0, 32, H); for (let j = 0; j < 9; j++) g.fillRect(0, j * 58, W, 29); g.globalAlpha = 1; }
  else if (l.pattern === 'daisies') for (let i = 0; i < 40; i++) { const x = ((i * 0.618) % 1) * W, y = 40 + ((i * 0.377) % 1) * 430, w = Math.min(2, wide(y)); for (let k = 0; k < 7; k++) { g.fillStyle = white; g.beginPath(); g.ellipse(x + Math.cos(k * 0.897) * 15 * w, y + Math.sin(k * 0.897) * 15, 10 * w, 9, k * 0.897, 0, 7); g.fill(); } g.fillStyle = '#f2b134'; g.beginPath(); g.ellipse(x, y, 8 * w, 8, 0, 0, 7); g.fill(); }
  else if (l.pattern === 'hearts') for (let i = 0; i < 44; i++) { const x = ((i * 0.618) % 1) * W, y = 40 + ((i * 0.377) % 1) * 430, w = Math.min(2, wide(y)); g.fillStyle = i % 2 ? '#e0506a' : white; g.save(); g.translate(x, y); g.scale(w, -1); g.beginPath(); g.moveTo(0, 16); g.bezierCurveTo(-26, -4, -14, -20, 0, -8); g.bezierCurveTo(14, -20, 26, -4, 0, 16); g.fill(); g.restore(); }
  else if (l.pattern === 'terrazzo') for (let i = 0; i < 240; i++) { const x = R(i) * W, y = R(i + 70) * H, s = 7 + R(i + 8) * 15, w = Math.min(2, wide(y)); g.fillStyle = ['#d8432f', '#3f78b5', '#f2b134', '#7fa66a', white, B][i % 6]; g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos(k * 1.257 + i) * s * w * (0.6 + R(i * k + 3) * 0.6), y + Math.sin(k * 1.257 + i) * s * (0.6 + R(i + k * 5) * 0.6)); g.fill(); }
  else if (l.pattern === 'gold') for (let i = 0; i < 170; i++) { const x = R(i) * W, y = R(i + 70) * H, s = 6 + R(i + 8) * 30, w = Math.min(2, wide(y)); g.fillStyle = ['#e8b93c', '#ffd970', '#c98f1e'][i % 3]; g.beginPath(); for (let k = 0; k < 7; k++) g.lineTo(x + Math.cos(k * 0.9 + i) * s * w * (0.4 + R(i * k + 3) * 0.7), y + Math.sin(k * 0.9 + i) * s * (0.4 + R(i + k * 5) * 0.7)); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; skins.set(key, t); return t;
}
function shellMat(lite: boolean, l: Look) {
  const m = toy(lite, { map: paint(l), vertex: false, rough: 0.42 }), u = { uCrack: { value: 0 }, uFlash: { value: 0 }, tCrack: { value: CRACKS } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCrack, uFlash; uniform sampler2D tCrack;').replace('#include <map_fragment>', '#include <map_fragment>\nvec3 ck = texture2D(tCrack, vMapUv).rgb; vec3 lv = smoothstep(vec3(0.12, 0.4, 0.68), vec3(0.2, 0.48, 0.76), vec3(uCrack)); float cr = clamp(dot(ck, lv), 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.02, 0.012), cr * 0.92);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.42, 0.3) * uFlash;'); };
  m.customProgramCacheKey = () => 'shell';
  return { m, u };
}
const tints = new Map<string, Toy>();
/** the toys' material in a colour (white pieces take it on) */
export function tint(lite: boolean, c: string) { let m = tints.get(c); if (!m) { tints.set(c, (m = toy(lite))); m.color.set(c); } return m; }
let BLOB: THREE.Material;
export class EggView {
  readonly g = new THREE.Group(); private readonly body = new THREE.Group(); private readonly chick = new THREE.Group(); private readonly hold = new THREE.Group(); private readonly boots: THREE.Mesh[]; private readonly hands: THREE.Mesh[]; private readonly wings: THREE.Mesh[] = []; private readonly feet: THREE.Mesh[] = []; private readonly brows: THREE.Mesh[]; private shell: ReturnType<typeof shellMat>; private readonly shellMesh: THREE.Mesh; private hat: THREE.Object3D | null = null; private prop: THREE.Object3D | null = null; private readonly band: THREE.Mesh; private gun: THREE.Mesh | null = null; private gunId = ''; private readonly blob: THREE.Mesh; private walk = 0; private squash = 0; private wasGround = true; private wasVy = 0; flash = 0; private spin = 0; private lookKey = ''; private kick = 0; private swing = 0; private readonly s: Stage;
  readonly muzzle = new THREE.Vector3();
  constructor(s: Stage, look: Look, team: number) {
    prepare(); this.s = s;
    const sh = <T extends THREE.Object3D>(m: T) => { m.castShadow = true; m.receiveShadow = true; return m; }, mesh = (n: string, m: THREE.Material = s.mat) => sh(new THREE.Mesh(part(s, n), m));
    this.shell = shellMat(s.lite, look); this.shellMesh = sh(new THREE.Mesh(SHELL, this.shell.m)); this.shellMesh.rotation.y = 0;
    const face = new THREE.Mesh(FACE, s.mat); this.brows = [-1, 1].map((x) => { const b = new THREE.Mesh(BROW, s.mat); b.position.set(x * 0.14, 0.885, -radius(0.87) - 0.02); return b; });
    this.band = new THREE.Mesh(BAND, tint(s.lite, TEAMS[Math.max(0, team) % 2].color)); this.band.material = toy(s.lite, { vertex: false, color: TEAMS[Math.max(0, team) % 2].color, rough: 0.7 }); this.band.visible = team >= 0;
    this.boots = [-1, 1].map(() => mesh('boot')); this.hands = [-1, 1].map(() => mesh('hand')); this.body.add(this.shellMesh, face, this.band, ...this.brows, this.hold);
    this.hold.add(...this.hands);
    BLOB ??= new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.42, color: 0x2a1408, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.5, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), BLOB); this.blob.renderOrder = 1;
    const cb = mesh('chick'); cb.rotation.y = Math.PI; const cap = mesh('shellcap'); cap.position.set(0, 0.31, 0.02); cap.rotation.x = 0.12;
    this.wings = [-1, 1].map((x) => { const w = mesh('chick_wing'); w.position.set(x * 0.21, 0.37, 0); return w; }); this.feet = [-1, 1].map((x) => { const f = mesh('chick_foot'); f.rotation.y = Math.PI; f.position.set(x * 0.09, 0, 0); return f; });
    this.chick.add(cb, cap, ...this.wings, ...this.feet); this.chick.scale.setScalar(1.25);
    this.g.add(this.body, this.chick, this.blob, ...this.boots);
    this.dress(look, team);
  }
  dress(l: Look, team: number) {
    const key = JSON.stringify(l) + team;
    if (key === this.lookKey) return;
    this.lookKey = key;
    this.shell = shellMat(this.s.lite, l); this.shellMesh.material = this.shell.m;
    const c = team >= 0 ? TEAMS[team % 2].color : l.boots;
    for (const b of this.boots) b.material = tint(this.s.lite, c);
    for (const h of this.hands) h.material = tint(this.s.lite, team >= 0 ? c : '#fff6e6');
    this.band.visible = team >= 0; if (team >= 0) (this.band.material as Toy).color.set(c);
    if (this.hat) this.body.remove(this.hat);
    this.hat = this.prop = null;
    if (l.hat) { const h = new THREE.Mesh(part(this.s, l.hat), this.s.mat); h.castShadow = true; h.position.y = l.hat === 'hat_top' || l.hat === 'hat_leaf' || l.hat === 'hat_party' || l.hat === 'hat_ducky' || l.hat === 'hat_cone' || l.hat === 'hat_boat' ? 1.08 : l.hat === 'hat_crown' ? 1.06 : 1.0; h.rotation.x = -0.1; if (l.hat === 'hat_boat' || l.hat === 'hat_cone') h.position.y = 1.05; h.rotation.y = Math.PI; if (l.hat === 'hat_prop') { this.prop = new THREE.Mesh(part(this.s, 'propeller'), this.s.mat); this.prop.position.y = 0.4; h.add(this.prop); } this.hat = h; this.body.add(h); }
  }
  shot() { this.kick = 1; } bonk() { this.swing = 1; }
  update(a: Actor, gun: GunId, dt: number, t: number) {
    this.g.visible = a.state !== 'out';
    if (!this.g.visible) return;
    this.g.position.set(a.x, a.y, a.z);
    const egg = a.state === 'egg', v = Math.hypot(a.vx, a.vz);
    this.body.visible = egg; this.chick.visible = !egg; for (const b of this.boots) b.visible = egg;
    const f = this.s.map ? 0.03 : 0; this.blob.position.y = f; this.blob.scale.setScalar(egg ? 1 : 0.65); this.blob.visible = a.ground;
    this.walk += dt * (a.ground ? v * 1.75 : 3);
    if (!this.wasGround && a.ground) this.squash = -Math.min(0.24, Math.abs(this.wasVy) * 0.018); else if (this.wasGround && !a.ground && a.vy > 3) this.squash = 0.2;
    this.wasGround = a.ground; this.wasVy = a.vy; this.squash *= Math.exp(-dt * 9); this.kick *= Math.exp(-dt * 14); this.swing = Math.max(0, this.swing - dt * 3.4); this.flash *= Math.exp(-dt * 11);
    if (!egg) { this.chick.rotation.y = a.yaw; const q = Math.sin(this.walk * 2.6); this.chick.position.y = Math.abs(q) * 0.09 * Math.min(1, v / 3); this.chick.rotation.z = q * 0.13 * Math.min(1, v / 3); this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.35 + Math.abs(Math.sin(t * 24 + i)) * (a.ground ? 0.5 : 1.3)))); this.feet.forEach((w, i) => { w.position.z = Math.sin(this.walk * 2.6 + i * Math.PI) * 0.12; w.position.y = Math.max(0, Math.cos(this.walk * 2.6 + i * Math.PI)) * 0.06; }); return; }
    if (this.gunId !== gun) { this.gunId = gun; if (this.gun) this.hold.remove(this.gun); this.gun = new THREE.Mesh(part(this.s, gun), this.s.mat); this.gun.castShadow = true; this.hold.add(this.gun); }
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw), fw = (-a.vx * s - a.vz * c) / 7, rt = (a.vx * c - a.vz * s) / 7, step = Math.min(1, v / 4), sw = Math.sin(this.walk);
    this.body.rotation.set(0, a.yaw, 0, 'YXZ'); this.body.position.y = Math.abs(sw) * 0.055 * step + 0.02;
    if (a.roll > 0) { this.spin += dt * 13; const d = Math.atan2(-a.vx, -a.vz); this.body.rotation.set(0, d, 0, 'YXZ'); this.body.rotation.x = -this.spin; const y = 0.56; this.body.position.set(Math.sin(d) * -Math.sin(-this.spin) * y * -1, 0.44 - Math.cos(this.spin) * y, Math.cos(d) * -Math.sin(-this.spin) * y * -1); for (const b of this.boots) b.visible = false; this.hold.visible = false; }
    else { this.spin = 0; this.body.position.x = this.body.position.z = 0; this.hold.visible = true; this.body.rotation.x = -fw * 0.13 + this.kick * 0.05; this.body.rotation.z = -rt * 0.13 + sw * 0.05 * step; }
    this.body.scale.set(1 - this.squash * 0.5, 1 + this.squash, 1 - this.squash * 0.5);
    this.boots.forEach((b, i) => { const p = this.walk + i * Math.PI, side = i ? 1 : -1, z = Math.sin(p) * 0.2 * step, up = a.ground ? Math.max(0, Math.cos(p)) * 0.13 * step : 0.06 + i * 0.07, dx = rt * z, dz = -fw * z; b.position.set(side * 0.155 * c + dx * c + dz * s, up, -side * 0.155 * s - dx * s + dz * c); b.rotation.set(a.ground ? -Math.sin(p) * 0.35 * step : 0.4, a.yaw + Math.PI, 0, 'YXZ'); b.rotation.y = a.yaw + Math.PI; });
    this.hold.position.set(0.3, 0.5, -0.22); this.hold.rotation.set(a.pitch * 0.85 + this.kick * 0.16 + (a.reload > 0 ? -0.55 + Math.sin(t * 13) * 0.12 : 0), this.swing * 1.7, 0); this.hold.position.z += this.kick * 0.09;
    if (this.gun) { this.gun.position.set(0, 0, 0); this.gun.scale.setScalar(0.82); }
    this.hands[0].position.set(0.02, -0.08, 0.02); this.hands[1].position.set(-0.09, 0.0, gun === 'snapper' ? -0.02 : -0.42); this.hands[1].scale.x = -1;
    const mad = a.aim || this.kick > 0.05 ? 1 : 0; this.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (mad ? 0.42 : -0.12); b.position.y = mad ? 0.86 : 0.89; });
    this.shell.u.uCrack.value = 1 - Math.min(100, a.hp) / 100; this.shell.u.uFlash.value = this.flash + (a.safe > 0 && a.state === 'egg' ? 0.12 + 0.1 * Math.sin(t * 14) : 0);
    if (this.prop) this.prop.rotation.y += dt * (4 + v * 5);
  }
}
/** the goose, who has somewhere to be */
export class GooseView {
  readonly g = new THREE.Group(); private readonly neck: THREE.Mesh; private readonly wings: THREE.Mesh[]; private readonly feet: THREE.Mesh[]; private walk = 0; private was = new THREE.Vector3(); private v = 0; readonly ring: THREE.Mesh;
  constructor(s: Stage) {
    const m = (n: string) => { const o = new THREE.Mesh(part(s, n), s.mat); o.castShadow = o.receiveShadow = true; return o; }, b = m('goose'), in_ = new THREE.Group();
    this.neck = m('goose_neck'); this.neck.position.set(0, 1.62, 0.85); this.wings = [-1, 1].map((x) => { const w = m('goose_wing'); w.position.set(x * 0.8, 1.6, -0.1); return w; }); this.feet = [-1, 1].map((x) => { const f = m('goose_foot'); f.position.set(x * 0.34, 0, 0); return f; });
    in_.add(b, this.neck, ...this.wings, ...this.feet); in_.rotation.y = Math.PI; in_.scale.setScalar(0.95);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(6.2, 6.5, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })); this.ring.position.y = 0.07;
    this.g.add(in_, this.ring);
  }
  update(q: { x: number; y: number; z: number; yaw: number; mood: number }, holder: number, dt: number, t: number) {
    this.g.position.set(q.x, q.y, q.z); const d = Math.hypot(q.x - this.was.x, q.z - this.was.z); this.was.set(q.x, q.y, q.z); this.v += ((d < 2 ? d / Math.max(dt, 1e-3) : 0) - this.v) * Math.min(1, dt * 8); this.walk += dt * this.v * 2.2;
    const st = Math.min(1, this.v / 1.5); this.g.children[0].rotation.y = q.yaw + Math.PI; this.g.children[0].rotation.z = Math.sin(this.walk) * 0.07 * st;
    this.neck.rotation.x = Math.sin(this.walk * 2) * 0.09 * st + (q.mood > 0 ? 0.6 : Math.sin(t * 0.7) * 0.1); this.neck.rotation.y = st < 0.2 ? Math.sin(t * 0.9) * 0.7 : 0;
    this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (q.mood > 0 ? 0.7 + Math.sin(t * 26) * 0.6 : 0.06))); this.feet.forEach((f, i) => { f.position.z = Math.sin(this.walk + i * Math.PI) * 0.35 * st; f.position.y = Math.max(0, Math.cos(this.walk + i * Math.PI)) * 0.2 * st; });
    (this.ring.material as THREE.MeshBasicMaterial).color.set(holder >= 0 ? TEAMS[holder].color : '#fff6e2');
  }
}
