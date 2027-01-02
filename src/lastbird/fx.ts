import * as THREE from 'three';
import { DRUMS } from './level.ts';
import { LOW, relight, SUN, U } from './look.ts';
import type { Drop, Nade } from './sim.ts';
import type { Space, V3 } from './space.ts';

/** What flies, falls and hangs in the air: sparks, smoke, spray, brass, the marks rounds leave and the rounds themselves. */
/** soft round puffs; bright ones only add light */
class Puffs {
  readonly pts: THREE.Points;
  private readonly p: Float32Array; private readonly c: Float32Array; private readonly z: Float32Array;
  private readonly d: { v: V3; life: number; t: number; s: number; grow: number; a: number; g: number; drag: number }[] = [];
  private at = 0;
  constructor(readonly n: number, private readonly bright: boolean) {
    const add = bright;
    this.p = new Float32Array(n * 3).fill(-99); this.c = new Float32Array(n * 4); this.z = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.z, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 700 } },
      vertexShader: 'attribute vec4 col; attribute float size; varying vec4 c; varying float s; uniform float h; void main() { c = col; float nr = - ( modelViewMatrix * vec4( position, 1.0 ) ).z; c.a *= smoothstep( 0.25, 1.3, nr ); s = position.x * 7.0 + position.z * 3.0; vec4 v = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * v; gl_PointSize = min( 900.0, size * h / max( 0.1, - v.z ) ); }',
      fragmentShader: `varying vec4 c; varying float s;
        float h( vec2 p ) { return fract( sin( dot( p, vec2( 12.98, 78.23 ) ) ) * 43758.5 ); }
        float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
        void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot( q, q ); if ( r > 1.0 ) discard; float e = ${add ? '1.0' : 'n( q * 2.2 + floor( s ) ) * 0.7 + n( q * 5.0 ) * 0.4 + 0.2'}; gl_FragColor = vec4( c.rgb, c.a * ( 1.0 - r ) * ( 1.0 - r ) * e ); }`,
    }));
    this.pts.frustumCulled = false;
    this.pts.renderOrder = add ? 6 : 5;
  }
  add(p: V3, v: V3, s: number, grow: number, life: number, col: [number, number, number], a: number, g = 0, drag = 2.5) {
    // (low draws straight to the screen, where brighter than white only loses its colour)
    if (LOW.on && this.bright) { const m = Math.max(1, ...col); col = [col[0] / m, col[1] / m, col[2] / m]; a *= 0.7; }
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
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; w: THREE.Vector3; s: THREE.Vector3; t: number; rest: boolean }
/** small solid things that tumble and lie where they land */
class Bits {
  readonly mesh: THREE.InstancedMesh;
  private readonly b: (Bit | null)[] = [];
  private at = 0; private busy = false;
  private readonly m = new THREE.Matrix4(); private readonly dq = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly ax = new THREE.Vector3();
  constructor(private readonly s: Space, readonly n: number, geo: THREE.BufferGeometry, mat: THREE.Material, private readonly life: number, private readonly ring: ((p: V3) => void) | null = null) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = false;
  }
  add(p: V3, v: V3, s: [number, number, number], spin: number) {
    const i = this.at++ % this.n;
    this.b[i] = { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r(3), r(3), r(3))), w: new THREE.Vector3(r(), r(), r()).multiplyScalar(spin), s: new THREE.Vector3(...s), t: 0, rest: false };
    this.mesh.count = Math.max(this.mesh.count, i + 1); this.busy = true;
  }
  clear() { this.b.length = 0; this.at = 0; this.mesh.count = 0; }
  update(dt: number) {
    if (!this.busy) return;
    let any = false;
    for (let i = 0; i < this.b.length; i++) {
      const c = this.b[i];
      if (!c) continue;
      c.t += dt;
      const fade = Math.min(1, (this.life - c.t) * 2);
      if (fade <= 0 || c.y < -60) { this.b[i] = null; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); any = true; continue; }
      any = true;
      if (c.rest) { if (fade < 1) this.mesh.setMatrixAt(i, this.m.compose(this.p.set(c.x, c.y, c.z), c.q, this.ax.copy(c.s).multiplyScalar(fade))); continue; }
      c.vy -= 13 * dt;
      const f = this.s.floorUnder(c.x, c.y + 0.12, c.z, 0.01) + 0.012;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.y < f) { c.y = f; if (c.vy < -1.6) { if (this.ring && c.vy < -2.5) this.ring(c); c.vy *= -0.28; c.vx *= 0.5; c.vz *= 0.5; c.w.multiplyScalar(0.6); } else { c.rest = true; c.q.setFromEuler(new THREE.Euler(r(0.05), r(3), r(0.05))); } }
      const w = c.w.length(); if (w > 0.01 && !c.rest) c.q.premultiply(this.dq.setFromAxisAngle(this.ax.copy(c.w).divideScalar(w), w * dt));
      this.mesh.setMatrixAt(i, this.m.compose(this.p.set(c.x, c.y, c.z), c.q, c.s));
    }
    this.busy = any; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const picture = (n: number, f: (x: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const UP = new THREE.Vector3(0, 0, 1);
/** what a surface throws off when it is hit */
const METAL = new Set(['cont', 'white', 'paint', 'dark', 'deck', 'coam', 'hatch', 'holdw', 'holdf', 'steel', 'tread', 'grate', 'crane', 'funnel', 'hull', 'bulwark', 'pad', 'drum', 'door', 'lining']);

export class Fx {
  readonly group = new THREE.Group(); readonly shared = new THREE.Group();
  private readonly smoke = new Puffs(LOW.on ? 150 : 420, false); private readonly fire = new Puffs(LOW.on ? 220 : 560, true); private readonly glass: Bits; private readonly brass: Bits; private readonly shells: Bits; private readonly chips: Bits;
  private readonly holes: THREE.InstancedMesh; private holeN = 0; private readonly stains: THREE.InstancedMesh; private stainN = 0; private readonly lines: THREE.InstancedMesh; private readonly l: { a: THREE.Vector3; d: THREE.Vector3; len: number; t: number; life: number; w: number; c: THREE.Color }[] = [];
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s3 = new THREE.Vector3(); private flashT = 0; private flashL = 0.1; private flashI = 0; private f2T = 0; private f2L = 1; private f2I = 0;
  private readonly drums: THREE.InstancedMesh[] = []; private readonly burning: { at: V3; k: number; t: number }[] = []; private puffT = 0; private readonly rain: THREE.LineSegments; private readonly glints: THREE.Sprite[] = [];
  constructor(private readonly s: Space, private readonly stuffs: { gear: THREE.Material }, ring: (p: V3) => void) {
    const tri = new THREE.BufferGeometry(), z = 0.03; tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -z, -0.4, 0.55, -z, -0.25, 0.05, -z, 0.6, -0.5, z, -0.4, 0.55, z, -0.25, 0.05, z, 0.6], 3)); tri.setIndex([0, 1, 2, 5, 4, 3, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]); tri.computeVertexNormals();
    this.glass = new Bits(s, LOW.on ? 120 : 420, tri, new THREE.MeshBasicMaterial({ color: 0x9fb4b4, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }), 7);
    const tone = (g: THREE.BufferGeometry, c: [number, number, number]) => { const n = g.attributes.position.count; g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 < 3 ? Math.sqrt(c[i % 4]) : 0)), 4)); g.setAttribute('lm', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g; };
    this.brass = new Bits(s, 40, new THREE.LatheGeometry([[0, -0.5], [0.5, -0.5], [0.5, -0.46], [0.42, -0.44], [0.42, -0.41], [0.5, -0.39], [0.47, 0.18], [0.33, 0.3], [0.33, 0.5], [0.27, 0.5], [0.27, 0.34]].map(([x, y]) => new THREE.Vector2(x, y)), LOW.on ? 8 : 14).rotateX(Math.PI / 2), relight(LOW.on ? new THREE.MeshLambertMaterial({ color: new THREE.Color(0.5, 0.31, 0.1) }) : new THREE.MeshStandardMaterial({ color: new THREE.Color(0.68, 0.45, 0.17), metalness: 1, roughness: 0.3 }), 0, true), 6, ring); this.shells = new Bits(s, 14, tone(new THREE.LatheGeometry([[0, -0.5], [0.54, -0.5], [0.54, -0.46], [0.49, -0.45], [0.49, -0.2], [0.485, -0.199], [0.47, -0.05], [0.47, 0.5], [0.4, 0.5], [0.4, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 12).rotateX(Math.PI / 2), [0.35, 0.03, 0.02]), stuffs.gear, 7, ring); { const g = this.shells.mesh.geometry, q = g.attributes.position, t = g.attributes.tint; if (t) for (let i = 0; i < q.count; i++) if (q.getZ(i) < -0.1) t.setXYZ(i, 0.5, 0.33, 0.1); } this.chips = new Bits(s, LOW.on ? 40 : 120, tone(new THREE.TetrahedronGeometry(0.6).toNonIndexed(), [0.16, 0.13, 0.1]), stuffs.gear, 3);
    const plane = new THREE.PlaneGeometry(1, 1), decal = (map: THREE.Texture, n: number, k: number) => { const m = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: k, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n); m.count = 0; m.frustumCulled = false; m.renderOrder = 1; return m; };
    // a hole in plate: black, a bright lip of bare steel, scorched paint round it
    this.holes = decal(picture(64, (x) => { const g = x.createRadialGradient(32, 32, 1, 32, 32, 30); g.addColorStop(0, 'rgba(2,2,2,1)'); g.addColorStop(0.17, 'rgba(6,6,6,1)'); g.addColorStop(0.22, 'rgba(150,146,138,.95)'); g.addColorStop(0.34, 'rgba(92,86,80,.75)'); g.addColorStop(0.46, 'rgba(30,26,24,.5)'); g.addColorStop(1, 'rgba(24,20,18,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }), 180, 0.95);
    this.stains = decal(picture(128, (x) => { x.fillStyle = 'rgba(46,4,5,.95)'; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, d = Math.random() ** 1.7 * 54, q = (1 - d / 62) * 17 * (0.35 + Math.random() * 0.8); x.beginPath(); x.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, q * 1.25, q, a, 0, 6.3); x.fill(); } }), 50, 0.72);
    this.lines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 200); this.lines.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600), 3); this.lines.count = 0; this.lines.frustumCulled = false; this.lines.renderOrder = 4;
    // drums of fuel
    const pr = [[0, 0], [0.28, 0], [0.285, 0.02], [0.28, 0.04], [0.28, 0.27], [0.292, 0.29], [0.28, 0.31], [0.28, 0.57], [0.292, 0.59], [0.28, 0.61], [0.28, 0.84], [0.285, 0.86], [0.28, 0.88], [0.26, 0.87], [0, 0.87]].map(([a, b]) => new THREE.Vector2(a, b)), dg = tone(new THREE.LatheGeometry(pr, 20), [0.42, 0.028, 0.02]), t = dg.attributes.tint as THREE.BufferAttribute, dp = dg.attributes.position; for (let i = 0; i < t.count; i++) { t.setW(i, 0.5); const y = dp.getY(i); if (y > 0.36 && y < 0.55) void 0; }
    const band = tone(new THREE.CylinderGeometry(0.2835, 0.2835, 0.16, 20, 1, true).translate(0, 0.44, 0), [0.6, 0.55, 0.42]); for (const g of [dg, band]) { const m = new THREE.InstancedMesh(g, stuffs.gear, DRUMS.length); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.drums.push(m); this.shared.add(m); } this.mend();
    // rain and spray on the wind, never under a roof
    const n = LOW.on ? 350 : 1300, a = new Float32Array(n * 6), rg = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), w = Math.random(); a.set([x, y, w, x, y, w], i * 6); } rg.setAttribute('position', new THREE.BufferAttribute(a, 3)); rg.setAttribute('e', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2), 1));
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time, shS: U.shS, k: { value: 1 }, sun: { value: SUN } }, vertexShader: 'attribute float e; uniform float time, k; uniform vec3 sun; varying float a; void main() { vec3 b = vec3( 22.0, 14.0, 22.0 ), v = vec3( -5.5, -15.0, 4.5 ) * ( 0.85 + 0.3 * fract( position.x * 91.0 ) ), p = position * b + v * time; p = mod( p - cameraPosition + b * 0.5, b ) - b * 0.5 + cameraPosition; float l = length( p - cameraPosition ); p -= v * 0.016 * e; float s = max( 0.0, dot( normalize( p - cameraPosition ), sun ) ); a = k * ( 1.0 - e * 0.7 ) * smoothstep( 0.6, 2.0, l ) * ( 0.05 + 0.3 * pow( s, 4.0 ) ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }', fragmentShader: 'varying float a; void main() { if ( a < 0.003 ) discard; gl_FragColor = vec4( vec3( 0.8, 0.82, 0.85 ) * a, 1.0 ); }' })); this.rain.frustumCulled = false; this.rain.renderOrder = 5;
    const gt = picture(64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.15, 'rgba(255,250,235,.9)'); g.addColorStop(1, 'rgba(255,230,190,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(0, 31, 64, 2); }); for (let i = 0; i < 6; i++) { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: new THREE.Color(6, 5.4, 4.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); q.visible = false; q.renderOrder = 6; this.glints.push(q); this.shared.add(q); }
    this.group.add(this.glass.mesh, this.brass.mesh, this.shells.mesh, this.chips.mesh, this.holes, this.stains, this.lines, this.smoke.pts, this.fire.pts, this.rain, this.shared);
  }
  /** the drums as scanned, rather than as drawn here */
  drumLook(g: THREE.BufferGeometry, m: THREE.Material) { this.drums[0].geometry = g; this.drums[0].material = m; this.drums[1].visible = false; }
  mend() { DRUMS.forEach(([x, y, z], i) => { for (const m of this.drums) m.setMatrixAt(i, this.s.drums[i].on ? this.m.makeRotationY(i * 1.7).setPosition(x, y, z) : this.m.makeScale(0, 0, 0)); }); for (const m of this.drums) m.instanceMatrix.needsUpdate = true; }
  clear() { this.smoke.clear(); this.fire.clear(); for (const b of [this.glass, this.brass, this.shells, this.chips]) b.clear(); this.holes.count = this.holeN = this.stains.count = this.stainN = 0; this.l.length = 0; this.burning.length = 0; for (const f of U.fires.value) f.w = 0; this.mend(); }
  /** a light that goes out again. big: a second one, for blasts, that reaches further */
  light(p: V3, k: number, life: number, c: [number, number, number], big = false) { if (big) { U.flash2.value.set(p.x, p.y, p.z, k); U.flash2C.value.setRGB(...c); this.f2I = k; this.f2T = this.f2L = life; } else { U.flash.value.set(p.x, p.y, p.z, k); U.flashC.value.setRGB(...c); this.flashI = k; this.flashT = this.flashL = life; } }
  line(a: V3, b: V3, mine: boolean) { const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), len = d.length(); if (len < 1.5) return; d.divideScalar(len); this.l.push({ a: new THREE.Vector3(a.x, a.y, a.z), d, len, t: 0, life: len / (mine ? 420 : 210), w: mine ? 0.008 : 0.012, c: mine ? new THREE.Color(2.2, 1.5, 0.8) : new THREE.Color(6, 2.7, 1) }); if (this.l.length > 190) this.l.shift(); }
  spark(p: V3, n: number, c: [number, number, number], d: V3 | null = null, sp = 4.5) { for (let i = 0; i < n; i++) this.fire.add(p, { x: (d?.x ?? 0) * sp * 0.6 + r(sp * 0.55), y: (d?.y ?? 0) * sp * 0.6 + r(sp * 0.5) + 1, z: (d?.z ?? 0) * sp * 0.6 + r(sp * 0.55) }, 0.022 + Math.random() * 0.02, -0.01, 0.18 + Math.random() * 0.4, c, 1, 12, 1.2); }
  muzzle(p: V3, d: V3, mine: boolean, big: number) { for (let i = 0; i < 2 * big; i++) this.smoke.add(p, { x: d.x * 1.6 + r(0.3), y: d.y * 1.6 + 0.35, z: d.z * 1.6 + r(0.3) }, 0.05, 0.42 * big, 0.5 + Math.random() * 0.4, [0.5, 0.49, 0.47], 0.1); if (!mine) { for (let i = 0; i < 3; i++) this.fire.add({ x: p.x + d.x * i * 0.08, y: p.y + d.y * i * 0.08, z: p.z + d.z * i * 0.08 }, { x: d.x, y: d.y, z: d.z }, 0.34 - i * 0.08, 0.05, 0.05, [7, 4, 1.7], 0.9); } }
  mark(at: V3, n: V3, m: string) {
    if (m === 'rail') return; const metal = METAL.has(m), q = this.holeN++ % 180; this.holes.count = Math.max(this.holes.count, q + 1); const s = 0.07 + Math.random() * 0.03; this.q.setFromUnitVectors(UP, this.p.set(n.x, n.y, n.z)); this.holes.setMatrixAt(q, this.m.compose(this.p.set(at.x + n.x * 0.004, at.y + n.y * 0.004, at.z + n.z * 0.004), this.q, this.s3.set(s, s, 1))); this.holes.instanceMatrix.needsUpdate = true;
    if (metal) { this.spark(at, 5 + Math.random() * 5, [9, 5.4, 2.2], n, 5.5); this.fire.add(at, { x: 0, y: 0, z: 0 }, 0.13, 0.02, 0.05, [5, 3, 1.4], 0.7); } else for (let i = 0; i < 5; i++) this.chips.add(at, { x: n.x * 2 + r(1.4), y: n.y * 2 + 1.5 + r(1), z: n.z * 2 + r(1.4) }, [0.03, 0.02, 0.05], 20); for (let i = 0; i < 2; i++) this.smoke.add(at, { x: n.x * 1.3 + r(0.3), y: n.y * 1.3 + 0.3, z: n.z * 1.3 + r(0.3) }, 0.05, 0.38, 0.55, metal ? [0.42, 0.4, 0.38] : [0.45, 0.38, 0.3], 0.2);
  }
  blood(at: V3, d: V3, much: boolean) { for (let i = 0; i < (much ? 9 : 5); i++) this.smoke.add(at, { x: d.x * 1.6 + r(0.8), y: d.y * 1.6 + 0.4 + r(0.6), z: d.z * 1.6 + r(0.8) }, 0.05, 0.26, 0.28 + Math.random() * 0.2, [0.2, 0.012, 0.012], 0.55, 3); if (much) { const h = this.s.ray(at, { x: d.x * 0.7, y: -0.72, z: d.z * 0.7 }, 3.4); if (h) { const q = this.stainN++ % 50, s = 0.35 + Math.random() * 0.5; this.stains.count = Math.max(this.stains.count, q + 1); this.q.setFromUnitVectors(UP, this.p.set(h.n.x, h.n.y, h.n.z)); this.stains.setMatrixAt(q, this.m.compose(this.p.set(h.x + h.n.x * 0.006, h.y + h.n.y * 0.006, h.z + h.n.z * 0.006), this.q, this.s3.set(s, s, 1))); this.stains.instanceMatrix.needsUpdate = true; } } }
  shell(p: V3, v: V3, kind: 'brass' | 'shell', k = 1) { if (kind === 'shell') this.shells.add(p, v, [0.021, 0.021, 0.062], 16); else this.brass.add(p, v, [0.0095 * k, 0.0095 * k, 0.043 * k], 22); }
  shatter(a: readonly number[], b: readonly number[], at: V3, d: V3) { const n = LOW.on ? 26 : 90; for (let i = 0; i < n; i++) { const x = a[0] + (b[0] - a[0]) * Math.random(), y = a[1] + (b[1] - a[1]) * Math.random(), z = a[2] + (b[2] - a[2]) * Math.random(), l = Math.hypot(x - at.x, y - at.y, z - at.z), k = 3.4 / (1 + l * 1.3), s = 0.04 + Math.random() * 0.11; this.glass.add({ x, y, z }, { x: d.x * k * 2 + r(1), y: d.y * k + r(1), z: d.z * k * 2 + r(1) }, [s, s, s], 9); } }
  blast(p: V3, k: number) {
    this.light({ x: p.x, y: p.y + 0.5, z: p.z }, 26 * k, 0.5, [1, 0.55, 0.22], true); this.fire.add(p, { x: 0, y: 0.5, z: 0 }, 2.6 * k, 2.4 * k, 0.11, [9, 6.5, 3.6], 0.9);
    for (let i = 0; i < (LOW.on ? 12 : 26); i++) this.fire.add({ x: p.x + r(0.4 * k), y: p.y + r(0.3) + 0.3, z: p.z + r(0.4 * k) }, { x: r(5 * k), y: 1 + Math.random() * 4.4 * k, z: r(5 * k) }, 0.7 * k, 1.5 * k, 0.28 + Math.random() * 0.4, [4.6, 1.7, 0.42], 0.75, -1, 4);
    for (let i = 0; i < (LOW.on ? 12 : 26); i++) { const q = 0.06 + Math.random() * 0.1; this.smoke.add({ x: p.x + r(0.8 * k), y: p.y + 0.3 + Math.random() * 0.7, z: p.z + r(0.8 * k) }, { x: r(4.2 * k) - 0.7, y: 1.2 + Math.random() * 3.4, z: r(4.2 * k) + 0.6 }, 0.9 * k, 3 * k, 1.5 + Math.random() * 1.8, [q, q * 0.95, q * 0.9], 0.62, -0.5, 2.4); }
    this.spark(p, LOW.on ? 16 : 44, [9, 4.2, 1.3], null, 15 * Math.sqrt(k)); for (let i = 0; i < 12; i++) this.chips.add(p, { x: r(8), y: 3 + Math.random() * 6, z: r(8) }, [0.05, 0.03, 0.09], 20);
  }
  /** something that goes on burning */
  burn(at: V3, k: number, t = 1e9) { this.burning.push({ at, k, t }); if (this.burning.length > 6) this.burning.shift(); }
  dust(p: V3, n: number) { for (let i = 0; i < n * 4; i++) this.smoke.add({ x: p.x + r(0.3), y: p.y + 0.05, z: p.z + r(0.3) }, { x: r(1.6), y: 0.25, z: r(1.6) }, 0.1, 0.5, 0.5, [0.42, 0.42, 0.41], 0.13); }
  exhaust(p: V3, k: number) { const q = 0.05 + Math.random() * 0.05; this.smoke.add(p, { x: -1.6 + r(0.4), y: 1.5 * k, z: 2.6 + r(0.4) }, 0.9, 4.4, 3.4, [q, q, q], 0.3 * k, -0.25, 0.3); }
  /** how hard it rains on the eye: nothing under a roof */
  wet(k: number) { (this.rain.material as THREE.ShaderMaterial).uniforms.k.value = k; this.rain.visible = k > 0.02; }
  glint(at: (V3 & { k: number })[]) { this.glints.forEach((g, i) => { const a = at[i]; g.visible = !!a && a.k > 0.02; if (a) { g.position.set(a.x, a.y, a.z); g.scale.setScalar(0.5 + a.k * 1.7); g.material.opacity = Math.min(1, a.k * 1.2); g.material.rotation += 0.02; } }); }
  update(dt: number) {
    this.flashT -= dt; U.flash.value.w = this.flashT > 0 ? this.flashI * (this.flashT / this.flashL) : 0; this.f2T -= dt; U.flash2.value.w = this.f2T > 0 ? this.f2I * (this.f2T / this.f2L) ** 1.6 : 0;
    this.puffT += dt; const go = this.puffT > 0.05; if (go) this.puffT = 0; for (const b of this.burning) b.t -= dt; for (let i = this.burning.length - 1; i >= 0; i--) if (this.burning[i].t <= 0) this.burning.splice(i, 1);
    for (let i = 0; i < 4; i++) { const b = this.burning[this.burning.length - 1 - i], f = U.fires.value[i]; if (b) f.set(b.at.x, b.at.y + 1.2, b.at.z, b.k * 9 * (0.75 + Math.random() * 0.4)); else f.w = 0; }
    if (go && dt) for (const b of this.burning) { const n = LOW.on ? 1 : 2; for (let i = 0; i < n; i++) this.fire.add({ x: b.at.x + r(b.k * 0.7), y: b.at.y + 0.15, z: b.at.z + r(b.k * 0.7) }, { x: -0.5 + r(0.4), y: 2.1 * Math.sqrt(b.k) + Math.random() * 1.6, z: 0.5 + r(0.4) }, 0.55 * b.k, 0.5 * b.k, 0.5 + Math.random() * 0.35, [3.6, 1.25, 0.28], 0.6, -2.2, 1); if (Math.random() < 0.55) { const q = 0.03 + Math.random() * 0.05; this.smoke.add({ x: b.at.x + r(b.k * 0.5), y: b.at.y + 1.6 * b.k, z: b.at.z + r(b.k * 0.5) }, { x: -1.3, y: 2.8, z: 1.5 }, 1.1 * b.k, 5.5 * b.k, 3.6 + Math.random() * 1.5, [q, q, q], 0.55, -0.25, 0.35); } if (Math.random() < 0.3) this.spark({ x: b.at.x, y: b.at.y + 1, z: b.at.z }, 1, [6, 2.4, 0.7], { x: -0.3, y: 1, z: 0.3 }, 4); }
    for (const b of [this.glass, this.brass, this.shells, this.chips]) b.update(dt); this.smoke.update(dt); this.fire.update(dt);
    let n = 0; for (let i = this.l.length - 1; i >= 0; i--) { const q = this.l[i]; q.t += dt; if (q.t > q.life + 0.02) { this.l.splice(i, 1); continue; } const h = Math.min(q.len, (q.t / q.life) * q.len + 5), t = Math.max(0.5, h - 11); if (h <= t || n >= 200) continue; this.q.setFromUnitVectors(UP, q.d); this.m.compose(this.p.copy(q.a).addScaledVector(q.d, t), this.q, this.s3.set(q.w, q.w, h - t)); this.lines.setMatrixAt(n, this.m); this.lines.setColorAt(n++, q.c); }
    this.lines.count = n; if (n) { this.lines.instanceMatrix.needsUpdate = true; this.lines.instanceColor!.needsUpdate = true; }
  }
}
export type { Drop, Nade };
