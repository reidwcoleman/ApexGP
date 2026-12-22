import * as THREE from 'three';
import type { GunId, V3 } from './data.ts';
import type { Stage } from './stage.ts';
/** Everything that flies about for a moment: bits of shell, feathers, pepper, popcorn, jam; and the streak a shot leaves. */
const MAX = 700, TR = 70, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), E3 = new THREE.Euler(), C = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1);
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; g: number; drag: number; spin: number; flat: number; floor: number }
const R = () => Math.random() * 2 - 1;
/** a jagged bit of eggshell: a patch of something round, seen from both sides */
function shard() {
  const n = 7, p: number[] = [0, 0.05, 0], ix: number[] = [], r = [1, 0.62, 0.95, 0.7, 1.05, 0.58, 0.85]; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = r[i] * 0.5; p.push(Math.cos(a) * q, 0.05 - q * q * 0.75, Math.sin(a) * q); ix.push(0, 1 + ((i + 1) % n), 1 + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** big pieces, few of them, that tumble, bounce and lie about for a moment */
class Lumps {
  readonly mesh: THREE.InstancedMesh; private readonly l: { p: THREE.Vector3; v: THREE.Vector3; a: THREE.Euler; w: THREE.Vector3; s: number; t: number; life: number; floor: number; soft: number }[] = []; private next = 0;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, readonly n: number, private readonly round: boolean) {
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) { this.l.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Euler(), w: new THREE.Vector3(), s: 0, t: 1, life: 0, floor: -99, soft: 0 }); this.mesh.setColorAt(i, C.set('#fff')); this.mesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
  }
  add(p: V3, v: V3, col: string, s: number, life: number, floor: number) { const i = this.next++ % this.n, q = this.l[i]; q.p.set(p.x, p.y, p.z); q.v.set(v.x, v.y, v.z); q.a.set(R() * 3, R() * 3, R() * 3); q.w.set(R() * 9, R() * 9, R() * 9); Object.assign(q, { s, t: 0, life, floor, soft: 0 }); this.mesh.setColorAt(i, C.set(col)); this.mesh.instanceColor!.needsUpdate = true; }
  update(dt: number) {
    this.l.forEach((q, i) => {
      if (!q.s) return; q.t += dt; if (q.t >= q.life) { q.s = 0; this.mesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); return; }
      q.v.y -= 17 * dt; q.p.addScaledVector(q.v, dt); const low = q.floor + (this.round ? q.s * 0.42 : 0.05);
      if (q.p.y < low && q.v.y < 0) { q.p.y = low; q.soft = this.round ? 1 : 0; q.v.y *= this.round ? -0.18 : -0.3; if (Math.abs(q.v.y) < 0.7) q.v.y = 0; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.35); if (!this.round && q.v.y === 0) { q.a.x *= 0.7; q.a.z *= 0.7; } }
      q.a.x += q.w.x * dt; q.a.y += q.w.y * dt; q.a.z += q.w.z * dt; q.soft *= Math.exp(-dt * 7); const f = q.s * Math.min(1, (q.life - q.t) * 3.5), y = this.round ? 1 - q.soft * 0.45 : 1, w = this.round ? 1 + q.soft * 0.3 : 1;
      this.mesh.setMatrixAt(i, M4.compose(q.p, this.round ? Q.identity() : Q.setFromEuler(q.a), S3.set(f * w, f * y, f * w)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.l.forEach((q, i) => { q.s = 0; this.mesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); }); }
}
export class Fx {
  private readonly bits: Bit[] = []; private readonly mesh: THREE.InstancedMesh; private next = 0; private readonly tr: THREE.InstancedMesh; private readonly lines: { a: THREE.Vector3; d: THREE.Vector3; l: number; t: number; v: number; w: number }[] = []; private nl = 0; private readonly balls: { m: THREE.Mesh; t: number; r: number; life: number }[] = []; private readonly pud: { m: THREE.Mesh; t: number; life: number }[] = []; private readonly s: Stage; readonly light = new THREE.PointLight(0xffa04a, 0, 14, 1.6);
  private readonly shells: Lumps; private readonly yolks: Lumps;
  constructor(s: Stage) {
    this.s = s;
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial(), MAX); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX; i++) { this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 0, s: 0, g: 0, drag: 0, spin: 0, flat: 1, floor: -99 }); this.mesh.setColorAt(i, C.set('#fff')); this.mesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
    this.tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8 }), TR); this.tr.frustumCulled = false;
    for (let i = 0; i < TR; i++) { this.lines.push({ a: new THREE.Vector3(), d: new THREE.Vector3(), l: 0, t: 9, v: 1, w: 0 }); this.tr.setMatrixAt(i, M4.makeScale(0, 0, 0)); this.tr.setColorAt(i, C.set('#fff')); }
    this.shells = new Lumps(shard(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), 150, false); this.yolks = new Lumps(new THREE.SphereGeometry(0.5, 14, 10), new THREE.MeshLambertMaterial({ emissive: '#6a3a00' }), 48, true);
    s.scene.add(this.mesh, this.tr, this.light, this.shells.mesh, this.yolks.mesh);
  }
  bit(p: V3, v: V3, col: string, s: number, life: number, g = 16, drag = 0.6, flat = 1, floor = -99) { const i = this.next++ % MAX, b = this.bits[i]; Object.assign(b, { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, t: 0, life, s, g, drag, spin: Math.random() * 9, flat, floor }); this.mesh.setColorAt(i, C.set(col)); this.mesh.instanceColor!.needsUpdate = true; }
  burst(p: V3, n: number, cols: string[], v: number, s: number, life: number, o: { up?: number; g?: number; drag?: number; flat?: number; n?: V3 } = {}) { for (let i = 0; i < (this.s.lite ? n * 0.6 : n); i++) this.bit(p, { x: R() * v + (o.n?.x ?? 0) * v, y: R() * v + (o.up ?? 0) + (o.n?.y ?? 0) * v, z: R() * v + (o.n?.z ?? 0) * v }, cols[i % cols.length], s * (0.5 + Math.random()), life * (0.6 + Math.random() * 0.8), o.g, o.drag, o.flat, p.y - 0.6); }
  streak(a: V3, b: V3, gun: GunId) {
    const col = { spudder: '#e9c98a', mill: '#5b4a3c', popper: '#fff1c0', skewer: '#f6dfae', corker: '#e4bd86', triple: '#f2c27a', jammer: '#c0304a', snapper: '#6fb2ee' }[gun], w = { spudder: 0.07, mill: 0.045, popper: 0.06, skewer: 0.04, corker: 0.075, triple: 0.065, jammer: 0.05, snapper: 0.04 }[gun], i = this.nl++ % TR, L = this.lines[i];
    L.a.set(a.x, a.y, a.z); L.d.set(b.x - a.x, b.y - a.y, b.z - a.z); L.l = L.d.length(); if (L.l < 0.5) return; L.d.divideScalar(L.l); L.t = 0; L.v = gun === 'skewer' ? 260 : 105; L.w = w; this.tr.setColorAt(i, C.set(col)); this.tr.instanceColor!.needsUpdate = true;
  }
  puff(p: V3, gun: GunId, d: V3) { const c = { spudder: ['#e8d2a0', '#fff'], mill: ['#3b332c', '#7a6b58'], popper: ['#fff6da', '#ffe39a', '#fff'], skewer: ['#e3bd84', '#fff'], corker: ['#fff', '#dff4e4'], triple: ['#f2c27a', '#fff'], jammer: ['#d23b56', '#fff'], snapper: ['#bfe0ff'] }[gun]; this.burst(p, gun === 'popper' ? 14 : gun === 'snapper' ? 2 : 4, c, gun === 'popper' ? 3 : 1.4, gun === 'popper' ? 0.11 : 0.07, 0.35, { n: { x: d.x * 2, y: d.y * 2, z: d.z * 2 }, g: 3, drag: 3 }); }
  hitWall(p: V3, gun: GunId) { this.burst(p, gun === 'popper' ? 2 : 5, { spudder: ['#f0dca6', '#c99a5b'], mill: ['#2d2a26', '#5a5046'], popper: ['#fff6da', '#ffe39a'], skewer: ['#e3bd84', '#fff1d6'], corker: ['#d9ad78', '#fff'], triple: ['#e0a458', '#f7dcae'], jammer: ['#a01832'], snapper: ['#6fb2ee', '#fff'] }[gun], 2.4, 0.075, 0.5, { up: 1.5 }); }
  chips(p: V3, col: string, n: number) { this.burst(p, n, [col, '#fffaf0', col], 3, 0.1, 0.7, { up: 2, flat: 0.25 }); }
  /** an egg goes: its shell in big pieces every way, and what was in it after them */
  shatter(p: V3, col: string) {
    const q = { x: p.x, y: p.y + 0.6, z: p.z }, f = this.floor({ ...p, y: p.y + 0.3 }), low = f > p.y - 6 ? f : p.y - 9, n = this.s.lite ? 12 : 18;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random(), u = Math.random() * 2 - 0.7, k = 2.2 + Math.random() * 3.4; this.shells.add({ x: q.x + Math.cos(a) * 0.35, y: q.y + u * 0.4, z: q.z + Math.sin(a) * 0.35 }, { x: Math.cos(a) * k, y: 2.4 + u * 2 + Math.random() * 2.4, z: Math.sin(a) * k }, i % 4 ? col : '#fff6e6', 0.3 + Math.random() * 0.36, 1.5 + Math.random() * 0.9, low); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + Math.random(), k = 0.5 + Math.random() * 2.1; this.yolks.add({ x: q.x + Math.cos(a) * 0.12, y: q.y + 0.1, z: q.z + Math.sin(a) * 0.12 }, { x: Math.cos(a) * k, y: 2.6 + Math.random() * 3, z: Math.sin(a) * k }, i % 3 ? '#ffb81c' : '#ffcf3d', 0.24 + Math.random() * 0.34, 1 + Math.random() * 0.5, low); }
    this.burst(q, 14, [col, '#fffaf0', '#ffc94a'], 5, 0.11, 1, { up: 3.4 }); this.ball(q, 1.15, '#fff4d0', 0.16);
  }
  /** what an egg leaves on the floor */
  splat(p: V3, g: THREE.BufferGeometry, mat: THREE.Material) { const f = this.floor({ ...p, y: p.y + 0.3 }); if (f < p.y - 3.5) return; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.position.set(p.x, f + 0.045 + Math.random() * 0.01, p.z); m.rotation.y = Math.random() * 6; m.scale.setScalar(0.1); this.s.scene.add(m); this.pud.push({ m, t: 0, life: 14 }); if (this.pud.length > 18) this.pud[0].life = Math.min(this.pud[0].life, this.pud[0].t + 0.6); }
  feathers(p: V3) { this.burst({ x: p.x, y: p.y + 0.4, z: p.z }, 20, ['#ffd84a', '#ffe88a', '#fff3b8'], 3.2, 0.17, 1.9, { up: 2.4, g: 2.6, drag: 2.6, flat: 0.16 }); }
  boom(p: V3, what: 'jam' | 'chilli') {
    const jam = what === 'jam', c = jam ? ['#a01832', '#d23b56', '#6e0f22'] : ['#ff7a1e', '#ffd24a', '#e0251c', '#5a3a30'];
    this.burst({ ...p, y: p.y + 0.2 }, 46, c, jam ? 6 : 8, jam ? 0.26 : 0.22, 0.95, { up: jam ? 4 : 3, g: jam ? 20 : 9, drag: jam ? 0.6 : 2 }); this.ball(p, jam ? 2.6 : 3.6, jam ? '#d23b56' : '#ffb03a', 0.28); this.light.position.set(p.x, p.y + 1, p.z); this.light.color.set(jam ? '#ff5a78' : '#ff9a3a'); this.light.intensity = 90;
    if (jam) { const f = this.floor(p); if (f > p.y - 2) { const m = new THREE.Mesh(PUD, JAM); m.position.set(p.x, f + 0.07 + Math.random() * 0.012, p.z); m.rotation.y = Math.random() * 6; m.scale.setScalar(0.1); this.s.scene.add(m); this.pud.push({ m, t: 0, life: 6 }); } }
  }
  floor: (p: V3) => number = () => -99;
  private ball(p: V3, r: number, col: string, life: number) { const m = new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false })); m.position.set(p.x, p.y, p.z); this.s.scene.add(m); this.balls.push({ m, t: 0, r, life }); }
  clear() { this.shells.clear(); this.yolks.clear(); for (const p of this.pud) this.s.scene.remove(p.m); this.pud.length = 0; }
  update(dt: number) {
    this.shells.update(dt); this.yolks.update(dt);
    for (let i = 0; i < MAX; i++) {
      const b = this.bits[i];
      if (b.t >= b.life) { if (b.s) { b.s = 0; this.mesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); } continue; }
      b.t += dt; const k = Math.exp(-dt * b.drag); b.vx *= k; b.vz *= k; b.vy = b.vy * k - b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < b.floor && b.vy < 0) { b.y = b.floor; b.vy *= -0.35; b.vx *= 0.6; b.vz *= 0.6; }
      const f = b.s * Math.min(1, (1 - b.t / b.life) * 2.5), a = b.spin + b.t * 7;
      this.mesh.setMatrixAt(i, M4.compose(P3.set(b.x, b.y, b.z), Q.setFromEuler(E3.set(a, a * 0.7, 0)), S3.set(f, f * b.flat, f)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.lines.forEach((L, i) => { if (L.w === 0) return; L.t += dt; const head = Math.min(L.l, L.t * L.v + 2), tail = Math.max(0, L.t * L.v - Math.min(4, L.l * 0.6)); if (tail >= L.l) { L.w = 0; this.tr.setMatrixAt(i, M4.makeScale(0, 0, 0)); return; } const l = Math.max(0.01, head - tail); this.tr.setMatrixAt(i, M4.compose(P3.copy(L.a).addScaledVector(L.d, tail + l / 2), Q.setFromUnitVectors(Z, L.d), S3.set(L.w, L.w, l))); });
    this.tr.instanceMatrix.needsUpdate = true;
    for (let i = this.balls.length - 1; i >= 0; i--) { const b = this.balls[i]; b.t += dt; const f = b.t / b.life; if (f >= 1) { this.s.scene.remove(b.m); (b.m.material as THREE.Material).dispose(); this.balls.splice(i, 1); continue; } b.m.scale.setScalar(b.r * (1 - (1 - f) ** 3)); (b.m.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - f) ** 1.5; }
    for (let i = this.pud.length - 1; i >= 0; i--) { const p = this.pud[i]; p.t += dt; p.m.scale.setScalar(Math.min(1, p.t * 6) * Math.max(0, Math.min(1, (p.life - p.t) * 1.5)) || 0.001); if (p.t > p.life) { this.s.scene.remove(p.m); this.pud.splice(i, 1); } }
    this.light.intensity *= Math.exp(-dt * 11);
  }
}
const BALL = new THREE.SphereGeometry(1, 20, 14), JAM = new THREE.MeshLambertMaterial({ color: '#b01c3a', emissive: '#3a0610' });
const PUD = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, r = 1.05 + Math.sin(a * 5) * 0.16 + Math.sin(a * 9 + 1) * 0.1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.03, bevelSegments: 2 }).rotateX(-Math.PI / 2); })();
