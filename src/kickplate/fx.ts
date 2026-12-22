import * as THREE from 'three';
import { hash, type V3 } from './panels.ts';
import { LOW, mat } from './look.ts';
import type { Space } from './space.ts';

/**
 * What flies, falls and hangs in the air: chunks of board and splinters that tumble, land and stay, brass, marks where
 * rounds hit, dust, sparks and smoke. Chunks are stopped by the same walls and floors as everybody else, and fall
 * through the same holes.
 */
interface Chunk { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; w: THREE.Vector3; s: THREE.Vector3; rest: boolean; still: number; free: boolean }
class Chunks {
  readonly mesh: THREE.InstancedMesh;
  private readonly max: number;
  /** some of them are still moving */
  private busy = false;
  private readonly c: (Chunk | null)[] = [];
  private at = 0;
  private readonly m = new THREE.Matrix4();
  private readonly dq = new THREE.Quaternion();
  private readonly s: Space;
  constructor(s: Space, n: number, geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.s = s;
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = !LOW.on;
    this.max = n;
    this.clear();
  }
  // (only as many are drawn as have been thrown about so far)
  clear() { this.c.length = 0; this.at = 0; this.mesh.count = 0; this.mesh.visible = this.busy = false; }
  /** something came away under them: whatever lay there falls again */
  wake(p: V3, r: number) { for (const c of this.c) if (c?.rest && Math.hypot(c.x - p.x, c.z - p.z) < r) { c.rest = false; c.still = 0; this.busy = true; } }
  add(p: V3, v: V3, s: [number, number, number], col: THREE.Color, spin = 14) {
    const i = this.at++ % this.max, r = () => Math.random() - 0.5;
    this.c[i] = { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), w: new THREE.Vector3(r(), r(), r()).multiplyScalar(spin), s: new THREE.Vector3(...s), rest: false, still: 0, free: true };
    this.busy = this.mesh.visible = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.mesh.setMatrixAt(i, this.m.makeTranslation(p.x, p.y, p.z).scale(new THREE.Vector3(...s)));
    this.mesh.setColorAt(i, col);
    this.mesh.instanceColor!.needsUpdate = true;
  }
  private turn = 0;
  update(dt: number) {
    if (!this.busy) return;
    let any = false;
    const every = LOW.on ? 3 : 1;
    this.turn++;
    this.c.forEach((c, i) => {
      if (!c || c.rest) return;
      any = true;
      c.vy -= 9.8 * dt;
      const v = Math.hypot(c.vx, c.vy, c.vz), d = v * dt * every;
      // (on low each of them looks where it is going one frame in three, as far on as the next three take it)
      if (every > 1 && (this.turn + i) % every) { if (c.free) { c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; } }
      else if (d > 1e-5) {
        const h = this.s.ray(c, { x: c.vx / v, y: c.vy / v, z: c.vz / v }, d + 0.015 * every);
        c.free = !h;
        if (h) {
          const n = h.n, k = c.vx * n.x + c.vy * n.y + c.vz * n.z, b = 1.28;
          c.vx = (c.vx - n.x * k * b) * 0.62; c.vy = (c.vy - n.y * k * b) * 0.62; c.vz = (c.vz - n.z * k * b) * 0.62;
          c.w.multiplyScalar(0.55);
          if (n.y > 0.5) {
            // settling: it lies down flat on whichever face is nearest
            const up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.q), t = new THREE.Vector3(0, Math.sign(up.y) || 1, 0);
            c.q.premultiply(this.dq.setFromUnitVectors(up, t).slerp(new THREE.Quaternion(), 0.45));
            if (Math.hypot(c.vx, c.vy, c.vz) < 0.55 && ++c.still > 3) { c.rest = true; c.y += Math.max(0, c.s.y / 2 - 0.012); }
          }
        } else { c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; }
      }
      const w = c.w.length();
      if (w > 0.01) c.q.premultiply(this.dq.setFromAxisAngle(c.w.clone().divideScalar(w), w * dt));
      if (c.y < -4) { this.c[i] = null; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); return; }
      this.mesh.setMatrixAt(i, this.m.compose(new THREE.Vector3(c.x, c.y, c.z), c.q, c.s));
    });
    this.busy = any;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** soft round puffs, lit by a grey that suits indoors; add: bright ones, that only add light */
class Puffs {
  readonly pts: THREE.Points;
  private readonly p: Float32Array; private readonly c: Float32Array; private readonly z: Float32Array;
  private readonly d: { v: V3; life: number; t: number; s: number; grow: number; a: number; g: number; drag: number }[] = [];
  private at = 0;
  constructor(readonly n: number, add: boolean) {
    this.p = new Float32Array(n * 3).fill(-99); this.c = new Float32Array(n * 4); this.z = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.z, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 700 } },
      vertexShader: 'attribute vec4 col; attribute float size; varying vec4 c; varying float s; uniform float h; void main() { c = col; s = position.x * 7.0 + position.z * 3.0; vec4 v = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * v; gl_PointSize = min( 900.0, size * h / max( 0.1, - v.z ) ); }',
      fragmentShader: `varying vec4 c; varying float s;
        float h( vec2 p ) { return fract( sin( dot( p, vec2( 12.98, 78.23 ) ) ) * 43758.5 ); }
        float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
        void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot( q, q ); if ( r > 1.0 ) discard; float e = ${add ? '1.0' : 'n( q * 2.2 + floor( s ) ) * 0.7 + n( q * 5.0 ) * 0.4 + 0.2'}; gl_FragColor = vec4( c.rgb, c.a * ( 1.0 - r ) * ( 1.0 - r ) * e ); }`,
    }));
    this.pts.frustumCulled = false;
    this.pts.renderOrder = add ? 6 : 5;
  }
  add(p: V3, v: V3, s: number, grow: number, life: number, col: [number, number, number], a: number, g = 0, drag = 2.5) {
    const i = this.at++ % this.n;
    this.p.set([p.x, p.y, p.z], i * 3); this.c.set([...col, a], i * 4); this.z[i] = s;
    this.d[i] = { v: { ...v }, life, t: 0, s, grow, a, g, drag };
  }
  clear() { this.d.length = 0; this.c.fill(0); this.p.fill(-99); this.update(0); }
  private live = false;
  update(dt: number) {
    let any = false, top = 0;
    for (let i = 0; i < this.d.length; i++) {
      const d = this.d[i];
      if (!d || d.t >= d.life) continue;
      any = true;
      top = i + 1;
      d.t += dt;
      if (d.t >= d.life) { this.c[i * 4 + 3] = 0; this.p[i * 3 + 1] = -99; continue; }
      const k = Math.exp(-d.drag * dt);
      d.v.x *= k; d.v.z *= k; d.v.y = d.v.y * k - d.g * dt;
      this.p[i * 3] += d.v.x * dt; this.p[i * 3 + 1] += d.v.y * dt; this.p[i * 3 + 2] += d.v.z * dt;
      const f = d.t / d.life;
      this.z[i] = d.s + d.grow * Math.sqrt(f);
      this.c[i * 4 + 3] = d.a * (f < 0.08 ? f / 0.08 : 1 - f) ;
    }
    this.pts.visible = any;
    this.pts.geometry.setDrawRange(0, top);
    // (nothing in the air: nothing to send)
    if (any || this.live) for (const a of Object.values(this.pts.geometry.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
    this.live = any;
  }
}

const r = (k = 1) => (Math.random() - 0.5) * 2 * k;
const PLASTER = new THREE.Color('#d9d4c8'), PINE = new THREE.Color('#b98f58'), BRASS = new THREE.Color('#c79a45');

export class Fx {
  readonly group = new THREE.Group();
  private readonly bits: Chunks; private readonly sticks: Chunks; private readonly brass: Chunks;
  readonly puff = new Puffs(LOW.on ? 260 : 900, false); readonly glow = new Puffs(LOW.on ? 160 : 420, true);
  private readonly marks: THREE.InstancedMesh; private markN = 0;
  private readonly m = new THREE.Matrix4();
  private readonly bang = new THREE.PointLight(0xffc27a, 0, 13, 2);
  private bangT = 0;
  private readonly s: Space;

  constructor(s: Space) {
    this.s = s;
    const lit = () => mat({ roughness: 0.95 });
    // a snapped-off bit of board: seven corners, no two sides alike
    const ring = [0.62, 0.3, 0.55, 0.42, 0.68, 0.34, 0.5].map((d, k) => new THREE.Vector2(Math.cos(k * 0.898) * d, Math.sin(k * 0.898) * d));
    const slab = new THREE.ExtrudeGeometry(new THREE.Shape(ring), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateX(Math.PI / 2);
    slab.computeVertexNormals();
    this.bits = new Chunks(s, LOW.on ? 150 : 700, LOW.on ? new THREE.BoxGeometry(1, 1, 1) : slab, lit());
    this.sticks = new Chunks(s, LOW.on ? 50 : 160, new THREE.BoxGeometry(1, 1, 1), lit());
    this.brass = new Chunks(s, LOW.on ? 40 : 160, new THREE.CylinderGeometry(0.5, 0.5, 1, LOW.on ? 5 : 8), mat({ roughness: 0.35, metalness: 0.9 }));
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const x = c.getContext('2d')!;
    // two marks side by side: a hole, and a splash of blood
    for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283, l = 20 + hash(k, 1, 1) * 24; x.strokeStyle = `rgba(60,55,48,${0.1 + hash(k, 2, 2) * 0.25})`; x.lineWidth = 1 + hash(k, 3, 3) * 2; x.beginPath(); x.moveTo(64 + Math.cos(a) * 10, 64 + Math.sin(a) * 10); x.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); x.stroke(); }
    const g = x.createRadialGradient(64, 64, 3, 64, 64, 34);
    g.addColorStop(0, 'rgba(8,7,6,1)'); g.addColorStop(0.32, 'rgba(14,12,10,1)'); g.addColorStop(0.42, 'rgba(150,142,128,.8)'); g.addColorStop(1, 'rgba(150,142,128,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 90; k++) { const a = hash(k, 5, 1) * 6.283, d = hash(k, 6, 1) ** 1.7 * 58, z = 1 + (1 - d / 60) * 9 * hash(k, 7, 1); x.fillStyle = `rgba(${70 + hash(k, 8, 1) * 30},6,5,.9)`; x.beginPath(); x.ellipse(192 + Math.cos(a) * d, 64 + Math.sin(a) * d, z, z * 0.8, a, 0, 6.283); x.fill(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const mm = mat({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.8 });
    const was = mm.onBeforeCompile;
    mm.onBeforeCompile = (q, w) => { was.call(mm, q, w); q.vertexShader = q.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = vMapUv.x * 0.5 + ( length( instanceMatrix[2].xyz ) > 1.5 ? 0.5 : 0.0 );'); };
    mm.customProgramCacheKey = () => 'kp-mark';
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mm, 500);
    this.marks.frustumCulled = false;
    this.marks.receiveShadow = true;
    this.group.add(this.bits.mesh, this.sticks.mesh, this.brass.mesh, this.marks, this.puff.pts, this.glow.pts, this.bang);
    this.clear();
  }

  clear() {
    for (const c of [this.bits, this.sticks, this.brass]) c.clear();
    this.marks.count = 0;
    this.markN = 0;
    this.bangT = this.bang.intensity = 0;
    this.puff.clear();
    this.glow.clear();
  }

  mark(p: V3, n: V3, size: number, blood = false) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n.x, n.y, n.z)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * 6.28));
    this.m.compose(new THREE.Vector3(p.x + n.x * 0.004, p.y + n.y * 0.004, p.z + n.z * 0.004), q, new THREE.Vector3(size, size, blood ? 2 : 1));
    this.marks.setMatrixAt(this.markN++ % 500, this.m);
    this.marks.count = Math.min(500, this.markN);
    this.marks.instanceMatrix.needsUpdate = true;
  }

  hit(p: V3, n: V3, surf: string) {
    if (surf === 'air') return;
    this.mark(p, n, surf === 'plaster' ? 0.085 : surf === 'metal' ? 0.04 : 0.06);
    const out = (k: number) => ({ x: n.x * k + r(k * 0.45), y: n.y * k + r(k * 0.45) + 0.3, z: n.z * k + r(k * 0.45) });
    const dust: [number, number, number] = surf === 'plaster' ? [0.72, 0.7, 0.65] : surf === 'wood' ? [0.42, 0.32, 0.2] : [0.45, 0.42, 0.38];
    if (surf === 'metal' || (surf === 'stone' && Math.random() < 0.5)) for (let k = 0; k < 7; k++) this.glow.add(p, out(2 + Math.random() * 4), 0.012, 0, 0.12 + Math.random() * 0.2, [9, 5.5, 2], 1, 7, 1);
    if (surf !== 'metal') for (let k = 0; k < 3; k++) this.puff.add(p, out(0.6 + Math.random()), 0.07, 0.42, 0.7 + Math.random() * 0.8, dust, 0.36, -0.05, 3);
    for (let k = 0; k < (surf === 'plaster' ? 4 : 2); k++) { const z = 0.008 + Math.random() * 0.016; (surf === 'wood' ? this.sticks : this.bits).add({ x: p.x + n.x * 0.02, y: p.y + n.y * 0.02, z: p.z + n.z * 0.02 }, out(1 + Math.random() * 2), surf === 'wood' ? [z * 0.4, z * 0.4, z * 3] : [z, z * 0.5, z], surf === 'wood' ? PINE : surf === 'plaster' ? PLASTER : new THREE.Color(...dust)); }
  }
  blood(p: V3, d: V3) {
    for (let k = 0; k < 6; k++) this.puff.add(p, { x: d.x * 1.6 + r(0.7), y: d.y + r(0.6), z: d.z * 1.6 + r(0.7) }, 0.04, 0.2, 0.32, [0.16, 0.01, 0.01], 0.55, 1.5, 3);
    const h = this.s.ray({ x: p.x + d.x * 0.3, y: p.y, z: p.z + d.z * 0.3 }, d, 2.6);
    if (h) this.mark({ x: p.x + d.x * (h.t + 0.3), y: p.y + d.y * h.t, z: p.z + d.z * (h.t + 0.3) }, h.n, 0.3 + Math.random() * 0.35, true);
    else this.mark({ x: p.x + r(0.3), y: this.s.floorUnder(p.x, p.y, p.z, 0.05), z: p.z + r(0.3) }, { x: 0, y: 1, z: 0 }, 0.4, true);
  }
  shell(p: V3, right: V3) { this.brass.add(p, { x: right.x * (1.6 + Math.random()) + r(0.3), y: 1.4 + Math.random() * 0.8, z: right.z * (1.6 + Math.random()) + r(0.3) }, [0.007, 0.02, 0.007], BRASS, 40); }
  tracer(a: V3, b: V3) { const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.min(12, Math.floor(l / 1.6)); for (let k = 1; k < n; k++) { const f = (k + Math.random()) / n; this.glow.add({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }, { x: 0, y: 0, z: 0 }, 0.012, 0, 0.05, [3, 2.2, 1.2], 0.7); } }

  /** a piece has come out of a wall or a floor: what it was made of falls out of the hole */
  broke(p: V3, ax: number, rad: number, push: number) {
    const big = rad > 0.2, n = big ? Math.round((60 + rad * 90) * (LOW.on ? 0.3 : 1)) : LOW.on ? 1 : 4;
    this.bits.wake(p, rad + 1); this.sticks.wake(p, rad + 1); this.brass.wake(p, rad + 1);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * rad, u = Math.cos(a) * d, v = Math.sin(a) * d, s = Math.random() < 0.5 ? 1 : -1, z = big ? 0.025 + Math.random() ** 2.4 * 0.12 : 0.02 + Math.random() * 0.04, f = push * (0.3 + Math.random());
      const at = ax === 0 ? { x: p.x + s * 0.09, y: p.y + v, z: p.z + u } : ax === 1 ? { x: p.x + u, y: p.y + s * 0.14, z: p.z + v } : { x: p.x + u, y: p.y + v, z: p.z + s * 0.09 };
      const vel = { x: (ax === 0 ? s * f : u * push * 0.8) + r(0.4), y: (ax === 1 ? -Math.abs(f) * 0.5 : v * push * 0.5) + r(0.6) + 0.5, z: (ax === 2 ? s * f : (ax === 0 ? u : v) * push * 0.8) + r(0.4) };
      if (big && k % 7 === 0) this.sticks.add(at, vel, [0.045 * Math.random() + 0.012, 0.03, 0.1 + Math.random() * 0.3], PINE, 9);
      else this.bits.add(at, vel, [z * (0.6 + Math.random() * 0.8), 0.013, z * (0.5 + Math.random() * 0.9)], PLASTER.clone().multiplyScalar(0.8 + Math.random() * 0.25), 12);
    }
    for (let k = 0; k < (big ? (LOW.on ? 9 : 34) : LOW.on ? 1 : 2); k++) this.puff.add({ x: p.x + r(rad * 0.7), y: p.y + r(rad * 0.7), z: p.z + r(rad * 0.7) }, { x: r(push * 0.7) + (ax === 0 ? r(push) : 0), y: r(0.7), z: r(push * 0.7) + (ax === 2 ? r(push) : 0) }, big ? 0.35 : 0.08, big ? 1.5 : 0.4, big ? 2.4 + Math.random() * 3.4 : 0.9, [0.6, 0.58, 0.53], big ? 0.34 : 0.25, 0.03, 2.2);
  }
  planks(p: V3, ax: number, w: number, n: number, push: number) {
    for (let k = 0; k < n; k++) for (let i = 0; i < 2; i++) { const s = Math.random() < 0.5 ? 1 : -1, l = w * (0.3 + Math.random() * 0.35), y = p.y - 0.9 + (k / Math.max(1, n)) * 1.9; this.sticks.add({ x: p.x + (ax === 0 ? s * 0.1 : r(w * 0.3)), y, z: p.z + (ax === 0 ? r(w * 0.3) : s * 0.1) }, { x: (ax === 0 ? s * push : r(0.8)) , y: Math.random() * 1.5, z: ax === 0 ? r(0.8) : s * push }, ax === 0 ? [0.035, 0.2, l] : [l, 0.2, 0.035], PINE, 5); }
  }
  explode(p: V3, rad: number) {
    this.bangT = 0.16;
    this.bang.position.set(p.x, p.y + 0.3, p.z);
    for (let k = 0; k < 16; k++) this.glow.add(p, { x: r(5), y: r(4), z: r(5) }, 0.3, 0.9 * rad, 0.1 + Math.random() * 0.08, [14, 7, 2.4], 0.9, 0, 6);
    for (let k = 0; k < (LOW.on ? 14 : 40); k++) this.glow.add(p, { x: r(11), y: r(8) + 2, z: r(11) }, 0.016, 0, 0.2 + Math.random() * 0.5, [10, 5, 1.6], 1, 9, 1);
    for (let k = 0; k < (LOW.on ? 9 : 26); k++) this.puff.add(p, { x: r(3.4), y: Math.random() * 1.6, z: r(3.4) }, 0.4, 1.8, 2.5 + Math.random() * 3, [0.3, 0.29, 0.27], 0.4, -0.05, 2.4);
  }
  /** a stun grenade: all light */
  burst(p: V3) { this.bangT = 0.16; this.bang.position.set(p.x, p.y + 0.3, p.z); for (let k = 0; k < 6; k++) this.glow.add(p, { x: r(1), y: r(1), z: r(1) }, 0.9, 2.4, 0.09, [20, 21, 24], 1, 0, 4); for (let k = 0; k < 26; k++) this.glow.add(p, { x: r(12), y: r(9) + 2, z: r(12) }, 0.014, 0, 0.15 + Math.random() * 0.3, [11, 11, 12], 1, 9, 1); for (let k = 0; k < 10; k++) this.puff.add(p, { x: r(1.6), y: Math.random(), z: r(1.6) }, 0.3, 1.1, 1.4 + Math.random(), [0.7, 0.7, 0.7], 0.3, -0.05, 2.4); }
  /** a smoke canister, each frame it is going: how long it has been, how long it goes */
  gas(p: V3, t: number, life: number, dt: number) {
    const n = (t < 1.6 ? 90 : t < life - 3.5 ? 26 : 0) * (LOW.on ? 0.4 : 1);
    for (let k = Math.random(); k < n * dt; k++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * Math.min(1.7, 0.4 + t * 1.4), g = 0.62 + Math.random() * 0.08; this.puff.add({ x: p.x + Math.cos(a) * d, y: p.y + 0.2 + Math.random() * 1.7 * Math.min(1, 0.3 + t), z: p.z + Math.sin(a) * d }, { x: Math.cos(a) * 0.5, y: 0.12, z: Math.sin(a) * 0.5 }, 0.9, 0.9, 3.4 + Math.random() * 1.4, [g, g, g * 1.01], 0.85, 0, 1.5); }
  }
  flash(p: V3) { this.bangT = Math.max(this.bangT, 0.03); this.bang.position.set(p.x, p.y, p.z); }

  update(dt: number, h: number) {
    for (const c of [this.bits, this.sticks, this.brass]) c.update(dt);
    (this.puff.pts.material as THREE.ShaderMaterial).uniforms.h.value = (this.glow.pts.material as THREE.ShaderMaterial).uniforms.h.value = h;
    this.puff.update(dt);
    this.glow.update(dt);
    this.bangT = Math.max(0, this.bangT - dt);
    this.bang.intensity = this.bangT > 0.04 ? 340 * (this.bangT / 0.16) : this.bangT > 0 ? 16 : 0;
  }
}
