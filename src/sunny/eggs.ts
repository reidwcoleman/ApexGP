import * as THREE from 'three';
import { SKINS, skinOf, type GunId, type Look } from './data.ts';
import { merge, toy, type Model, type Toy } from './kit.ts';
import type { Actor } from './match.ts';
import type { Stage } from './stage.ts';
/** The eggs themselves: a painted shell, a hat, and two hands that hold the gun. */
const geo = new Map<string, THREE.BufferGeometry>();
export function part(s: Stage, name: string): THREE.BufferGeometry { let g = geo.get(name); if (!g) geo.set(name, (g = merge([{ m: s.gear.get(name) as Model, mat: new THREE.Matrix4() }])!)); return g; }
const painted = new Map<string, THREE.BufferGeometry>();
/** a gun in other colours: its own are sorted into a few by hue (the shade in the corners is part of them, and stays), the one there is most of first */
export function gunPart(s: Stage, id: GunId, skin: string): THREE.BufferGeometry {
  const base = part(s, id), k = SKINS[skin]; if (!k) return base;
  const key = id + skin, had = painted.get(key); if (had) return had;
  const g = base.clone(), C = g.getAttribute('color') as THREE.BufferAttribute, R = g.getAttribute('rm') as THREE.BufferAttribute, P = g.getAttribute('position'), I = g.getIndex()!, n = C.count, of = new Int8Array(n), L: { r: number; g: number; b: number; w: number; top: number }[] = [], area = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < I.count; i += 3) { const [x, y, z] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; a.fromBufferAttribute(P, x); b.fromBufferAttribute(P, y).sub(a); c.fromBufferAttribute(P, z).sub(a); const w = b.cross(c).length(); area[x] += w; area[y] += w; area[z] += w; }
  for (let i = 0; i < n; i++) {
    const q = [C.getX(i), C.getY(i), C.getZ(i)], m = Math.max(...q, 1e-4);
    if (R.getZ(i) > 0 || (m < 0.045 && R.getY(i) < 0.5)) { of[i] = -1; continue; }
    let j = L.findIndex((e) => Math.hypot(e.r - q[0] / m, e.g - q[1] / m, e.b - q[2] / m) < 0.3); if (j < 0) { j = L.length; L.push({ r: q[0] / m, g: q[1] / m, b: q[2] / m, w: 0, top: 0 }); }
    L[j].w += area[i]; L[j].top = Math.max(L[j].top, m); of[i] = j;
  }
  const rank = L.map((_, i) => i).sort((x, y) => L[y].w - L[x].w), col = k.c.map((h) => new THREE.Color(h)), rm = k.kind === 'metal' ? [0.22, 0.3, 0] : k.kind === 'gloss' ? [0.2, 0, 0] : null;
  for (let i = 0; i < n; i++) { if (of[i] < 0) continue; const r = Math.min(2, rank.indexOf(of[i])), e = L[of[i]], f = Math.max(C.getX(i), C.getY(i), C.getZ(i)) / e.top; C.setXYZ(i, col[r].r * f, col[r].g * f, col[r].b * f); if (k.kind === 'glow') { if (r) R.setXYZ(i, 0.5, 0, 0.55); else R.setXYZ(i, 0.4, 0, 0); } else if (rm && r < 2) R.setXYZ(i, rm[0], rm[1], rm[2]); else if (!rm) R.setXYZ(i, 0.45, 0, 0); }
  painted.set(key, g); return g;
}
export const SHELL_LOW = 0.02, SHELL_TALL = 1.27;
function shell() { const p: THREE.Vector2[] = []; for (let i = 0; i <= 22; i++) { const a = (i / 22) * Math.PI; p.push(new THREE.Vector2(Math.max(1e-4, 0.478 * Math.sin(a) * (1 + 0.2 * Math.cos(a) - 0.03 * Math.cos(2 * a))), SHELL_LOW + (SHELL_TALL / 2) * (1 - Math.cos(a)))); } return new THREE.LatheGeometry(p, 40); }
let SHELL: THREE.BufferGeometry, CRACKS: THREE.Texture;
function prepare() {
  if (SHELL) return;
  SHELL = shell();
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
  else if (l.pattern === 'daisies') for (let i = 0; i < 40; i++) { const x = ((i * 0.618) % 1) * W, y = 40 + R(i * 3 + 50) * 430, w = Math.min(2, wide(y)); for (let k = 0; k < 7; k++) { g.fillStyle = white; g.beginPath(); g.ellipse(x + Math.cos(k * 0.897) * 15 * w, y + Math.sin(k * 0.897) * 15, 10 * w, 9, k * 0.897, 0, 7); g.fill(); } g.fillStyle = '#f2b134'; g.beginPath(); g.ellipse(x, y, 8 * w, 8, 0, 0, 7); g.fill(); }
  else if (l.pattern === 'hearts') for (let i = 0; i < 44; i++) { const x = ((i * 0.618) % 1) * W, y = 40 + R(i * 3 + 50) * 430, w = Math.min(2, wide(y)); g.fillStyle = i % 2 ? '#e0506a' : white; g.save(); g.translate(x, y); g.scale(w, -1); g.beginPath(); g.moveTo(0, 16); g.bezierCurveTo(-26, -4, -14, -20, 0, -8); g.bezierCurveTo(14, -20, 26, -4, 0, 16); g.fill(); g.restore(); }
  else if (l.pattern === 'terrazzo') for (let i = 0; i < 240; i++) { const x = R(i) * W, y = R(i + 70) * H, s = 7 + R(i + 8) * 15, w = Math.min(2, wide(y)); g.fillStyle = ['#d8432f', '#3f78b5', '#f2b134', '#7fa66a', white, B][i % 6]; g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos(k * 1.257 + i) * s * w * (0.6 + R(i * k + 3) * 0.6), y + Math.sin(k * 1.257 + i) * s * (0.6 + R(i + k * 5) * 0.6)); g.fill(); }
  else if (l.pattern === 'gold') for (let i = 0; i < 170; i++) { const x = R(i) * W, y = R(i + 70) * H, s = 6 + R(i + 8) * 30, w = Math.min(2, wide(y)); g.fillStyle = ['#e8b93c', '#ffd970', '#c98f1e'][i % 3]; g.beginPath(); for (let k = 0; k < 7; k++) g.lineTo(x + Math.cos(k * 0.9 + i) * s * w * (0.4 + R(i * k + 3) * 0.7), y + Math.sin(k * 0.9 + i) * s * (0.4 + R(i + k * 5) * 0.7)); g.fill(); }
  else if (l.pattern.startsWith('s_')) emblem(g, l.pattern, dark);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; skins.set(key, t); return t;
}
/** one picture on the front and the same on the back */
function emblem(g: CanvasRenderingContext2D, id: string, dark: boolean) {
  const ink = dark ? '#fff3da' : '#33251f', poly = (n: number, a: number, b: number, t = -Math.PI / 2) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a; g.lineTo(Math.cos(t + (i * Math.PI) / n) * r, Math.sin(t + (i * Math.PI) / n) * r); } g.closePath(); }, dot = (x: number, y: number, a: number, b = a, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
  for (const x of [0, 512, 1024]) {
    g.save(); g.translate(x, 250); g.fillStyle = g.strokeStyle = ink; g.lineWidth = 15; g.lineCap = g.lineJoin = 'round';
    if (id === 's_smile') { dot(-42, -28, 15, 24); dot(42, -28, 15, 24); g.beginPath(); g.arc(0, 0, 74, 0.35, Math.PI - 0.35); g.stroke(); }
    else if (id === 's_star') { g.fillStyle = '#f7b52c'; poly(5, 98, 42); g.fill(); g.stroke(); }
    else if (id === 's_bolt') { g.fillStyle = '#ffd23c'; g.beginPath(); for (const [a, b] of [[22, -100], [-58, 14], [-8, 14], [-26, 100], [60, -22], [10, -22]]) g.lineTo(a, b); g.closePath(); g.fill(); g.stroke(); }
    else if (id === 's_heart') { g.fillStyle = '#e8402f'; g.beginPath(); g.moveTo(0, 84); g.bezierCurveTo(-130, -8, -72, -112, 0, -42); g.bezierCurveTo(72, -112, 130, -8, 0, 84); g.fill(); g.stroke(); }
    else if (id === 's_target') for (const [r, c] of [[92, '#e8402f'], [66, '#fffaf0'], [42, '#e8402f'], [17, '#fffaf0']] as [number, string][]) { g.fillStyle = c; dot(0, 0, r); }
    else if (id === 's_paw') { dot(0, 34, 52, 42); for (const [a, b, r] of [[-66, -14, -0.4], [-25, -56, -0.1], [25, -56, 0.1], [66, -14, 0.4]]) dot(a, b, 19, 27, r); }
    else if (id === 's_dizzy') { for (const e of [-44, 44]) for (const d of [-1, 1]) { g.beginPath(); g.moveTo(e - 22, -26 - 22 * d); g.lineTo(e + 22, -26 + 22 * d); g.stroke(); } g.beginPath(); g.ellipse(0, 50, 24, 28, 0, 0, 7); g.fill(); }
    else if (id === 's_one') { g.fillStyle = '#e8402f'; dot(0, 0, 92); g.fillStyle = '#fffaf0'; g.beginPath(); for (const [a, b] of [[-32, -34], [6, -62], [22, -62], [22, 60], [-10, 60], [-10, -22], [-32, -10]]) g.lineTo(a, b); g.closePath(); g.fill(); }
    else if (id === 's_flame') for (const [k, c] of [[1, '#ef5a24'], [0.62, '#ffc23a']] as [number, string][]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, 88); g.bezierCurveTo(-100 * k, 78, -82 * k, -8 * k, -34 * k, -34 * k + (1 - k) * 60); g.bezierCurveTo(-30 * k, -78 * k + (1 - k) * 60, 14 * k, -70 * k, 6 * k, -108 * k + (1 - k) * 60); g.bezierCurveTo(74 * k, -56 * k, 104 * k, 74, 0, 88); g.fill(); }
    else if (id === 's_fried') { g.fillStyle = '#fffdf6'; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = (i / 40) * Math.PI * 2, r = 86 + Math.sin(t * 3) * 14 + Math.sin(t * 5 + 1) * 8; g.lineTo(Math.cos(t) * r, Math.sin(t) * r * 0.86); } g.fill(); g.lineWidth = 7; g.stroke(); g.fillStyle = '#ffa51e'; dot(8, -4, 38); g.fillStyle = '#ffd98a'; dot(-5, -17, 10); }
    g.restore();
  }
}
function shellMat(lite: boolean, l: Look) {
  const m = toy(lite, { map: paint(l), vertex: false, rough: 0.42 }), u = { uCrack: { value: 0 }, uFlash: { value: 0 }, tCrack: { value: CRACKS } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCrack, uFlash; uniform sampler2D tCrack;').replace('#include <map_fragment>', '#include <map_fragment>\nvec3 ck = texture2D(tCrack, vMapUv).rgb; vec3 lv = smoothstep(vec3(0.12, 0.4, 0.68), vec3(0.2, 0.48, 0.76), vec3(uCrack)); float cr = clamp(dot(ck, lv), 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.02, 0.012), cr * 0.92);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.42, 0.3) * uFlash;'); };
  m.customProgramCacheKey = () => 'shell';
  return { m, u };
}
/** a shell by itself, for the shop */
export function eggOf(s: Stage, l: Look) { prepare(); return new THREE.Mesh(SHELL, shellMat(s.lite, l).m); }
const tints = new Map<string, Toy>();
/** the toys' material in a colour (white pieces take it on) */
export function tint(lite: boolean, c: string) { let m = tints.get(c); if (!m) { tints.set(c, (m = toy(lite))); m.color.set(c); } return m; }
let BLOB: THREE.Material;
export class EggView {
  readonly g = new THREE.Group(); private readonly body = new THREE.Group(); private readonly hold = new THREE.Group(); private readonly hands: THREE.Mesh[]; private shell: ReturnType<typeof shellMat>; private readonly shellMesh: THREE.Mesh; private hat: THREE.Object3D | null = null; private prop: THREE.Object3D | null = null; private readonly pan: THREE.Mesh; private gun: THREE.Mesh | null = null; private gunId = ''; private readonly blob: THREE.Mesh; private walk = 0; private squash = 0; private wasGround = true; private wasVy = 0; flash = 0; private lookKey = ''; private look!: Look; private kick = 0; private swing = 0; private readonly s: Stage;
  constructor(s: Stage, look: Look, team: number) {
    prepare(); this.s = s;
    const sh = <T extends THREE.Object3D>(m: T) => { m.castShadow = true; m.receiveShadow = true; return m; };
    this.shell = shellMat(s.lite, look); this.shellMesh = sh(new THREE.Mesh(SHELL, this.shell.m));
    this.hands = [-1, 1].map(() => sh(new THREE.Mesh(part(s, 'hand'), s.mat))); this.hold.add(...this.hands);
    this.pan = sh(new THREE.Mesh(part(s, 'pan'), s.mat)); this.pan.position.set(0, 0.75, 0.62); this.pan.rotation.set(-1.45, 0, 0.5); this.pan.visible = false;
    this.body.add(this.shellMesh, this.hold, this.pan);
    BLOB ??= new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.4, color: 0x20140c, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.5, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), BLOB); this.blob.renderOrder = 1; this.blob.position.y = 0.05;
    this.g.add(this.body, this.blob); this.dress(look, team);
  }
  dress(l: Look, team: number) {
    const key = JSON.stringify(l) + team;
    if (key === this.lookKey) return;
    this.lookKey = key; this.look = l;
    const c = shellOf(l, team); this.shell = shellMat(this.s.lite, { ...l, color: c }); this.shellMesh.material = this.shell.m; for (const h of this.hands) h.material = tint(this.s.lite, c);
    if (this.hat) this.body.remove(this.hat);
    this.hat = this.prop = null;
    if (l.hat) { const h = new THREE.Mesh(part(this.s, l.hat), this.s.mat); h.castShadow = true; h.scale.setScalar(1.05); h.position.y = { hat_top: 1.23, hat_leaf: 1.27, hat_party: 1.21, hat_ducky: 1.23, hat_cone: 1.19, hat_boat: 1.19, hat_crown: 1.18 }[l.hat] ?? 1.11; h.rotation.set(-0.1, Math.PI, 0); if (l.hat === 'hat_prop') { this.prop = new THREE.Mesh(part(this.s, 'propeller'), this.s.mat); this.prop.position.y = 0.4; h.add(this.prop); } this.hat = h; this.body.add(h); }
  }
  shot() { this.kick = 1; } bonk() { this.swing = 1; }
  update(a: Actor, gun: GunId, dt: number, t: number, pan = false) {
    this.g.visible = a.state !== 'out';
    if (!this.g.visible) return;
    this.g.position.set(a.x, a.y, a.z); this.pan.visible = pan;
    const v = Math.hypot(a.vx, a.vz); this.blob.visible = a.ground;
    this.walk += dt * (a.climb ? Math.abs(a.vy) * 2 : a.ground ? v * 1.75 : 0);
    if (!this.wasGround && a.ground) this.squash = -Math.min(0.24, Math.abs(this.wasVy) * 0.018); else if (this.wasGround && !a.ground && a.vy > 3 && !a.climb) this.squash = 0.2;
    this.wasGround = a.ground; this.wasVy = a.vy; this.squash *= Math.exp(-dt * 9); this.kick *= Math.exp(-dt * 14); this.swing = Math.max(0, this.swing - dt * 3.4); this.flash *= Math.exp(-dt * 11);
    const want = gun + skinOf(this.look, gun);
    if (this.gunId !== want) { this.gunId = want; if (this.gun) this.hold.remove(this.gun); this.gun = new THREE.Mesh(gunPart(this.s, gun, skinOf(this.look, gun)), this.s.mat); this.gun.castShadow = true; this.gun.scale.setScalar(1.14); this.hold.add(this.gun); }
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw), fw = (-a.vx * s - a.vz * c) / 7, rt = (a.vx * c - a.vz * s) / 7, step = Math.min(1, (a.climb ? Math.abs(a.vy) : v) / 4), sw = Math.sin(this.walk);
    // it waddles
    this.body.position.y = Math.abs(sw) * 0.07 * step; this.body.rotation.set(-fw * 0.14 + this.kick * 0.05, a.yaw, -rt * 0.14 + sw * 0.075 * step, 'YXZ'); this.body.scale.set(1 - this.squash * 0.5, 1 + this.squash, 1 - this.squash * 0.5);
    this.hold.position.set(0.35, 0.52 - Math.abs(sw) * 0.03 * step, -0.3 + this.kick * 0.1); this.hold.rotation.set(a.pitch * 0.85 + this.kick * 0.16 + (a.reload > 0 ? -0.55 + Math.sin(t * 13) * 0.12 : 0), this.swing * 1.7 + (a.climb ? 0.7 : 0.06), 0);
    this.hands[0].position.set(0.02, -0.12, 0.03); this.hands[1].position.set(-0.05, -0.02, gun === 'snapper' ? -0.02 : -0.56); this.hands[1].scale.x = -1;
    this.shell.u.uCrack.value = 1 - Math.min(100, a.hp) / 100; this.shell.u.uFlash.value = this.flash + (a.safe > 0 ? 0.12 + 0.1 * Math.sin(t * 14) : 0);
    if (this.prop) this.prop.rotation.y += dt * (4 + v * 5);
  }
}
/** its own colour; in teams the side's, so there is never any doubt */
export const shellOf = (l: Look, team: number) => (team >= 0 ? SIDES[team % 2] : l.color);
const SIDES = ['#f58a35', '#5a97f2'];
