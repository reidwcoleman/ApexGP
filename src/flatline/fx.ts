import * as THREE from 'three';
import { VENTS } from './level.ts';
import { LOW, stuff, U, type Part } from './look.ts';
import type { Fire, Shot } from './sim.ts';
import type { Space, V3 } from './space.ts';

/** What flies, falls and hangs in the air: glass, sparks, smoke, brass, the marks rounds leave and the rounds themselves. */
/** soft round puffs, lit by a grey that suits indoors; add: bright ones, that only add light */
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

export class Fx {
  readonly group = new THREE.Group();
  private readonly pools: THREE.Mesh[] = []; private poolM: THREE.Material[] = [];
  private readonly rings: { m: THREE.Mesh; t: number; life: number; r: number }[] = []; private readonly spots: THREE.Group[] = []; private readonly cable: THREE.Mesh; private readonly claw = new THREE.Group(); private hookT = 0; private readonly shells: THREE.Group[] = [];
  private readonly smoke = new Puffs(LOW.on ? 130 : 280, false);
  private readonly fire = new Puffs(LOW.on ? 220 : 520, true);
  private readonly glass: Bits; private readonly brass: Bits;
  private readonly holes: THREE.InstancedMesh; private holeN = 0;
  private readonly stains: THREE.InstancedMesh; private stainN = 0;
  private readonly lines: THREE.InstancedMesh; private readonly l: { a: THREE.Vector3; d: THREE.Vector3; len: number; t: number; life: number; w: number; c: THREE.Color; whole?: boolean }[] = [];
  private readonly rounds: THREE.InstancedMesh;
  private readonly lasers: THREE.Mesh[] = [];
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s3 = new THREE.Vector3();
  private flashT = 0; private flashL = 0.1; private flashI = 0;
  constructor(private readonly s: Space, parts: Map<string, Part>, ring: (p: V3) => void) {
    const tri = new THREE.BufferGeometry(), z = 0.03;
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -z, -0.4, 0.55, -z, -0.25, 0.05, -z, 0.6, -0.5, z, -0.4, 0.55, z, -0.25, 0.05, z, 0.6], 3)); tri.setIndex([0, 1, 2, 5, 4, 3, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]); tri.computeVertexNormals();
    this.glass = new Bits(s, LOW.on ? 160 : 520, tri, LOW.on ? new THREE.MeshBasicMaterial({ color: 0x8fb6b0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }) : new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { sky: U.sky, skyK: U.skyK }, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 p, n; void main() { vec4 w = instanceMatrix * vec4( position, 1.0 ); p = w.xyz; n = normalize( mat3( instanceMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 p, n; uniform sampler2D sky; uniform float skyK; void main() { vec3 v = normalize( p - cameraPosition ), r = reflect( v, normalize( n ) ); vec2 q = vec2( atan( r.z, r.x ) * 0.15915494 + 0.5, asin( clamp( abs( r.y ), 0.0, 1.0 ) ) * 0.6366 ); vec3 c = textureLod( sky, q, 2.0 ).rgb; c *= c * skyK; float f = 0.16 + 0.84 * pow( 1.0 - abs( dot( v, n ) ), 3.0 ); gl_FragColor = vec4( min( c, 4.0 ) * f + vec3( 0.015, 0.04, 0.036 ), 1.0 ); }' }), 7);
    const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 7).rotateX(Math.PI / 2); cyl.setAttribute('lm', new THREE.BufferAttribute(new Float32Array(cyl.attributes.position.count * 2).fill(1), 2));
    this.brass = new Bits(s, 40, cyl, stuff('brass', true), 5, ring);
    const plane = new THREE.PlaneGeometry(1, 1), decal = (map: THREE.Texture, n: number, k: number) => { const m = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: k, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: true }), n); m.count = 0; m.frustumCulled = false; m.renderOrder = 1; return m; };
    this.holes = decal(picture(64, (x) => { const g = x.createRadialGradient(32, 32, 1, 32, 32, 30); g.addColorStop(0, 'rgba(4,3,3,1)'); g.addColorStop(0.2, 'rgba(10,8,8,.95)'); g.addColorStop(0.32, 'rgba(70,62,56,.5)'); g.addColorStop(1, 'rgba(40,34,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.strokeStyle = 'rgba(12,10,10,.7)'; for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, l = 12 + Math.random() * 14; x.beginPath(); x.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6); x.lineTo(32 + Math.cos(a + 0.2) * l, 32 + Math.sin(a + 0.2) * l); x.stroke(); } }), 150, 0.95);
    this.stains = decal(picture(128, (x) => { x.fillStyle = 'rgba(58,3,5,.95)'; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, d = Math.random() ** 1.7 * 54, q = (1 - d / 62) * 17 * (0.35 + Math.random() * 0.8); x.beginPath(); x.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, q * 1.25, q, a, 0, 6.3); x.fill(); } }), 60, 0.8);
    this.lines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 220);
    this.lines.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(660), 3);
    this.rounds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 4.2, 1.5) }), 160);
    for (const m of [this.lines, this.rounds]) { m.count = 0; m.frustumCulled = false; m.renderOrder = 4; }
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.2, 0.25), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.renderOrder = 4; m.frustumCulled = false; this.lasers.push(m); }
    // rings that go out over the floor; where rockets are coming down; the hook and its line; rockets on their way
    const hoop = new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2), glow = (c: number[], o: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...(c as [number, number, number])), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(hoop, glow([1, 1, 1], 1)); m.visible = false; m.renderOrder = 4; this.rings.push({ m, t: 1, life: 1, r: 1 }); this.group.add(m); }
    const disc = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2); for (let i = 0; i < 10; i++) { const g = new THREE.Group(); g.add(new THREE.Mesh(hoop, glow([5, 0.1, 0.12], 0.9)), new THREE.Mesh(disc, glow([2.4, 0.04, 0.05], 0.3))); g.visible = false; this.spots.push(g); this.group.add(g); }
    this.cable = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 2.6, 3) })); this.cable.visible = this.claw.visible = false; this.cable.frustumCulled = false;
    const piece = (name: string) => { const g = new THREE.Group(); for (const [k, p] of parts) { const [n, m] = k.split('/'); if (n === name) g.add(new THREE.Mesh(p.geo, stuff(m, true))); } return g; };
    this.claw.add(piece('hook')); this.claw.scale.setScalar(1.7); for (let i = 0; i < 4; i++) { const g = piece('shell'); g.scale.setScalar(1.25); g.visible = false; this.shells.push(g); this.group.add(g); }
    // the floor under a fire, glowing to its very edge
    const pool = (c: string) => new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { time: U.time }, vertexShader: 'varying vec2 q; void main() { q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec2 q; uniform float time; void main() { float l = length( q ), a = atan( q.y, q.x ), e = 0.9 + 0.05 * sin( a * 5.0 + time * 3.0 ) + 0.04 * sin( a * 9.0 - time * 5.0 ); float k = smoothstep( e, e - 0.1, l ) * ( 0.35 + 0.65 * smoothstep( 0.4, 0.95, l ) ); gl_FragColor = vec4( ${c} * k, 1.0 ); }` });
    const hot = pool('vec3( 0.95, 0.12, 0.01 )'), cool = pool('vec3( 0.08, 0.25, 0.95 )'); for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(disc, hot); m.visible = false; m.renderOrder = 3; this.pools.push(m); this.group.add(m); } this.poolM = [hot, cool];
    this.group.add(this.cable, this.claw);
    // ash on the wind
    const n = LOW.on ? 90 : 300, a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const ash = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time },
      vertexShader: 'uniform float time; varying float k; void main() { vec3 b = vec3( 34.0, 12.0, 34.0 ), p = position * b + vec3( time * 1.5, time * 0.35 + sin( time + position.x * 40.0 ) * 0.4, time * -0.8 + sin( time * 0.7 + position.y * 50.0 ) * 0.5 ); p = mod( p - cameraPosition + b * 0.5, b ) - b * 0.5; k = smoothstep( 17.0, 6.0, length( p ) ) * ( 0.4 + 0.6 * sin( time * 3.0 + position.z * 90.0 ) ); vec4 v = viewMatrix * vec4( p + cameraPosition, 1.0 ); gl_Position = projectionMatrix * v; gl_PointSize = clamp( 26.0 / - v.z, 1.0, 7.0 ); }',
      fragmentShader: `varying float k; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( ${LOW.on ? 'vec3( 0.9, 0.4, 0.15 )' : 'vec3( 3.2, 1.1, 0.35 )'} * max( k, 0.0 ) * smoothstep( 1.0, 0.1, r ), 1.0 ); }` }));
    ash.frustumCulled = false; ash.renderOrder = 5;
    this.group.add(this.smoke.pts, this.fire.pts, this.glass.mesh, this.brass.mesh, this.holes, this.stains, this.lines, this.rounds, ...this.lasers, ash);
  }
  clear() { this.smoke.clear(); this.fire.clear(); this.glass.clear(); this.brass.clear(); this.holes.count = this.stains.count = this.lines.count = this.rounds.count = 0; this.holeN = this.stainN = 0; this.l.length = 0; }
  /** one light for guns and blasts alike: the brightest wins */
  light(p: V3, k: number, life: number, c: [number, number, number]) { if (k < this.flashI * Math.max(0, this.flashT / this.flashL)) return; U.flash.value.set(p.x, p.y, p.z, k); U.flashC.value.setRGB(...c); this.flashT = this.flashL = life; this.flashI = k; }

  mark(p: V3, n: V3, m: string, big = false) {
    const metal = ['dark', 'steel', 'brass', 'none'].includes(m);
    if (m !== 'none') {
      const i = this.holeN++ % 150, k = big ? 0.16 : 0.085 + Math.random() * 0.05;
      this.holes.setMatrixAt(i, this.m.compose(this.p.set(p.x + n.x * 0.004, p.y + n.y * 0.004, p.z + n.z * 0.004), this.q.setFromUnitVectors(UP, this.s3.set(n.x, n.y, n.z)), this.s3.set(k, k, k)));
      this.holes.count = Math.min(150, this.holeN); this.holes.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < (metal ? 7 : 4); i++) this.fire.add(p, { x: n.x * 3 + r(2.6), y: n.y * 3 + r(2.6) + 1, z: n.z * 3 + r(2.6) }, 0.035, -0.02, 0.18 + Math.random() * 0.25, [6, 2.6, 0.8], 1, 9, 1.2);
    if (!metal) this.smoke.add(p, { x: n.x * 1.3, y: n.y * 1.3 + 0.3, z: n.z * 1.3 }, 0.1, 0.55, 0.55, [0.2, 0.15, 0.13], 0.4);
  }
  blood(p: V3, d: V3, head: boolean, dead: boolean) {
    const n = (dead ? 9 : 4) + (head ? 5 : 0);
    for (let i = 0; i < n; i++) this.smoke.add(p, { x: d.x * (2 + Math.random() * 4) + r(1.3), y: d.y * 3 + r(1.2) + 0.7, z: d.z * (2 + Math.random() * 4) + r(1.3) }, 0.05 + Math.random() * 0.05, 0.22, 0.32 + Math.random() * 0.25, [0.32, 0.012, 0.018], 0.7, 7, 1.6);
    if (!dead) return;
    const at = { x: p.x + d.x * 0.9, y: p.y, z: p.z + d.z * 0.9 }, f = this.s.floorUnder(at.x, at.y, at.z, 0.02);
    if (f < -2) return;
    const i = this.stainN++ % 60, k = 0.7 + Math.random() * 0.8;
    this.stains.setMatrixAt(i, this.m.compose(this.p.set(at.x, f + 0.006 + (i % 7) * 0.0006, at.z), this.q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.random() * 6.28, 'YXZ')), this.s3.set(k, k, k)));
    this.stains.count = Math.min(60, this.stainN); this.stains.instanceMatrix.needsUpdate = true;
  }
  shatter(a: number[], b: number[], hit: V3, d: V3) {
    const n = LOW.on ? 22 : 64, area = Math.max(b[0] - a[0], b[2] - a[2]) * Math.max(0.3, b[1] - a[1]);
    for (let i = 0; i < Math.min(n * 1.4, n * (0.35 + area * 0.12)); i++) {
      const p = { x: a[0] + Math.random() * (b[0] - a[0]), y: a[1] + Math.random() * (b[1] - a[1]), z: a[2] + Math.random() * (b[2] - a[2]) }, l = Math.hypot(p.x - hit.x, p.y - hit.y, p.z - hit.z), k = 5.5 / (0.7 + l), s = 0.05 + Math.random() ** 2 * 0.24;
      this.glass.add(p, { x: d.x * k + r(1.1), y: d.y * k + r(0.9) + 0.4, z: d.z * k + r(1.1) }, [s, 0.35 * s + 0.06, s * (0.6 + Math.random())], 9);
    }
    for (let i = 0; i < 7; i++) this.smoke.add(hit, { x: d.x * 2 + r(1.4), y: r(1.4), z: d.z * 2 + r(1.4) }, 0.14, 0.7, 0.45, [0.5, 0.42, 0.4], 0.2);
  }
  blast(p: V3, k: number) {
    this.light(p, 34 * k, 0.4, [1, 0.42, 0.12]);
    for (let i = 0; i < 26; i++) this.fire.add({ x: p.x + r(0.4), y: p.y + r(0.3), z: p.z + r(0.4) }, { x: r(8) * k, y: Math.random() * 7 * k, z: r(8) * k }, 0.5 * k, 1.9 * k, 0.28 + Math.random() * 0.25, [5, 1.7, 0.35], 0.75, -2, 4.5);
    for (let i = 0; i < 44; i++) this.fire.add(p, { x: r(15) * k, y: Math.random() * 13 * k, z: r(15) * k }, 0.06, -0.02, 0.5 + Math.random() * 0.7, [9, 3.4, 0.8], 1, 13, 0.9);
    for (let i = 0; i < 16; i++) this.smoke.add({ x: p.x + r(0.8), y: p.y + Math.random(), z: p.z + r(0.8) }, { x: r(3.4), y: 1 + Math.random() * 3, z: r(3.4) }, 0.8 * k, 2.6 * k, 1.3 + Math.random() * 1.1, [0.055, 0.04, 0.038], 0.6, -0.5, 1.9);
  }
  /** a round leaving the player's gun: a line that is gone almost at once */
  line(a: V3, b: V3, own: boolean) {
    const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), len = d.length();
    if (len < 1) return;
    this.l.push({ a: new THREE.Vector3(a.x, a.y, a.z), d: d.divideScalar(len), len, t: 0, life: own ? 0.075 : 0.13, w: own ? 0.013 : 0.02, c: own ? new THREE.Color(6, 3.6, 1.6) : new THREE.Color(2, 5, 6) });
    while (this.l.length > 210) this.l.shift();
  }
  muzzle(p: V3, d: V3, own: boolean, big: number) {
    if (!own) for (let i = 0; i < 3; i++) this.fire.add(p, { x: d.x * 3 + r(), y: d.y * 3 + r(), z: d.z * 3 + r() }, 0.2 * big, 0.12, 0.05, [8, 4, 1.4], 1);
    this.smoke.add(p, { x: d.x * 2 + r(0.3), y: d.y * 2 + 0.4, z: d.z * 2 + r(0.3) }, 0.05, 0.4 * big, 0.4, [0.3, 0.24, 0.2], own ? 0.1 : 0.2);
  }
  shell(p: V3, v: V3, big: boolean) { this.brass.add(p, v, big ? [0.02, 0.02, 0.062] : [0.0095, 0.0095, 0.026], 26); }
  ring(p: V3, r_: number, life: number, c: [number, number, number]) { const q = this.rings.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b)); q.t = 0; q.life = life; q.r = r_; q.m.position.set(p.x, p.y, p.z); (q.m.material as THREE.MeshBasicMaterial).color.setRGB(...c); }
  /** a bolt from one place to another, and a thinner one beside it */
  zap(a: V3, b: V3, k = 1) {
    for (let n = 0; n < (LOW.on ? 1 : 2); n++) {
      const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), q = Math.max(3, Math.min(11, Math.round(l * 1.8))); let p = new THREE.Vector3(a.x, a.y, a.z);
      for (let i = 1; i <= q; i++) { const t = i / q, w = i === q ? 0 : 0.26 * (n ? 1.7 : 1), e = new THREE.Vector3(a.x + (b.x - a.x) * t + r(w), a.y + (b.y - a.y) * t + r(w), a.z + (b.z - a.z) * t + r(w)), d = e.clone().sub(p), len = d.length(); this.l.push({ a: p, d: d.divideScalar(len || 1), len, t: 0, life: 0.2 + Math.random() * 0.1, w: (n ? 0.01 : 0.028) * k, c: new THREE.Color(1.6, 5.5, 9), whole: true }); p = e; }
    }
    this.spark(b, 7, [1.2, 4.5, 8]); this.light(b, 7 * k, 0.16, [0.3, 0.75, 1]);
  }
  flame(f: { x: number; y: number; z: number; r: number; t: number; mine: boolean }, dt: number) { let n = dt * (LOW.on ? 40 : 95); n = Math.min(8, Math.floor(n) + +(Math.random() < n % 1)); for (; n > 0; n--) this.tongue(f); }
  private tongue(f: { x: number; y: number; z: number; r: number; t: number; mine: boolean }) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * f.r, k = Math.min(1, f.t); this.fire.add({ x: f.x + Math.cos(a) * d, y: f.y + 0.08, z: f.z + Math.sin(a) * d }, { x: r(0.4), y: 1.3 + Math.random() * 1.4, z: r(0.4) }, 0.55 * k, -0.6, 0.35 + Math.random() * 0.35, f.mine ? [0.8, 1.6, 4] : [3, 0.75, 0.1], 0.42, -1.4, 1.2); if (Math.random() < 0.12) this.smoke.add({ x: f.x, y: f.y + 1, z: f.z }, { x: r(0.5), y: 1.6, z: r(0.5) }, 0.4, 1.2, 1.1, [0.05, 0.04, 0.04], 0.3, -0.5, 0.8); }
  trail(p: V3, hot: boolean) { this.smoke.add(p, { x: r(0.5), y: 0.5 + r(0.3), z: r(0.5) }, 0.16, 0.8, 0.8, hot ? [0.09, 0.07, 0.07] : [0.4, 0.35, 0.33], 0.4, -0.3, 1); if (hot) this.fire.add(p, { x: r(1), y: r(1), z: r(1) }, 0.5, -0.1, 0.35, [6, 2, 0.4], 0.7); }
  /** off the gunship: smoke, then fire with it. how: 0 hurt, 1 badly, 2 going down */
  plume(p: V3, how: number) { for (let i = 0; i < (how > 1 ? 3 : 1); i++) { this.smoke.add({ x: p.x + r(0.6), y: p.y + r(0.5), z: p.z + r(0.6) }, { x: r(1), y: 1.2 + r(0.6), z: r(1) }, 0.7, 2.6, 1.9, [0.045, 0.035, 0.035], 0.6, -0.4, 0.7); if (how) this.fire.add({ x: p.x + r(0.5), y: p.y + r(0.4), z: p.z + r(0.5) }, { x: r(1.5), y: 1 + r(), z: r(1.5) }, 1.1, -0.3, 0.45, [7, 2.4, 0.5], 0.8); } }
  /** the hook's line, from the player's left hand */
  line_(from: V3 | null, to: V3 | null, dt: number) {
    const on = !!from && !!to; this.cable.visible = this.claw.visible = on; if (!on) { this.hookT = 0; return; }
    this.hookT = Math.min(1, this.hookT + dt * 11); const d = this.s3.set(to!.x - from!.x, to!.y - from!.y, to!.z - from!.z), len = d.length() * this.hookT; d.normalize();
    this.cable.position.set(from!.x, from!.y, from!.z); this.cable.quaternion.setFromUnitVectors(UP, d); this.cable.scale.set(0.01, 0.01, len); this.claw.position.set(from!.x + d.x * len, from!.y + d.y * len, from!.z + d.z * len); this.claw.quaternion.copy(this.cable.quaternion);
  }
  splash(p: V3, v: number) { for (let i = 0; i < 10 + v * 2; i++) this.smoke.add({ x: p.x + r(0.4), y: p.y + 0.05, z: p.z + r(0.4) }, { x: r(1.8), y: 1.5 + Math.random() * (1 + v * 0.35), z: r(1.8) }, 0.07, 0.2, 0.6, [0.4, 0.62, 0.62], 0.5, 9, 0.6); }
  vent(p: V3) { for (let i = 0; i < 26; i++) this.smoke.add({ x: p.x + r(0.7), y: p.y + 0.1, z: p.z + r(0.7) }, { x: r(0.8), y: 7 + Math.random() * 9, z: r(0.8) }, 0.35, 1.3, 0.7 + Math.random() * 0.4, [0.55, 0.62, 0.64], 0.28, -1, 1.7); }
  dust(p: V3, k: number) { for (let i = 0; i < 6 * k; i++) this.smoke.add({ x: p.x + r(0.3), y: p.y + 0.06, z: p.z + r(0.3) }, { x: r(2.2), y: 0.4, z: r(2.2) }, 0.14, 0.6, 0.5, [0.3, 0.23, 0.2], 0.25); }
  spark(p: V3, n: number, c: [number, number, number]) { for (let i = 0; i < n; i++) this.fire.add(p, { x: r(4), y: r(4) + 1.5, z: r(4) }, 0.05, -0.02, 0.35 + Math.random() * 0.4, c, 1, 6, 1.4); }
  private ventT = 0;
  /** eye: a round going by it is drawn small, or it would fill the picture */
  update(dt: number, shots: Shot[], lasers: { a: V3; b: V3; hot: boolean }[], eye: V3, marks: { x: number; y: number; z: number; t: number; r: number }[] = [], fires: Fire[] = []) {
    for (const q of this.rings) { q.t += dt; const f = q.t / q.life; q.m.visible = f < 1; if (f < 1) { const k = q.r * (1 - (1 - f) ** 3); q.m.scale.set(k, 1, k); (q.m.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.9; } }
    this.spots.forEach((g, i) => { const m = marks[i]; g.visible = !!m; if (m) { g.position.set(m.x, m.y + 0.03, m.z); g.children[0].scale.set(m.r, 1, m.r); const k = m.r * Math.max(0.02, 1 - m.t / 1.25); g.children[1].scale.set(k, 1, k); } });
    if (dt) for (const f of fires) this.flame(f, dt);
    this.pools.forEach((m, i) => { const f = fires[i]; m.visible = !!f; if (f) { const k = f.r * Math.min(1, f.t * 1.5); m.position.set(f.x, f.y + 0.025, f.z); m.scale.set(k, 1, k); m.material = this.poolM[f.mine ? 1 : 0]; } });
    let sh = 0; for (const q of shots) if (q.rocket && sh < this.shells.length) { const g = this.shells[sh++]; g.visible = true; g.position.set(q.x, q.y, q.z); g.quaternion.setFromUnitVectors(UP, this.p.set(q.vx, q.vy, q.vz).normalize()); g.rotateZ(q.t * 9); if (dt) { this.trail(q, false); this.fire.add({ x: q.x - q.vx * 0.006, y: q.y - q.vy * 0.006, z: q.z - q.vz * 0.006 }, { x: r(), y: r(), z: r() }, 0.3, -0.1, 0.12, [9, 4, 1], 0.9); } } for (; sh < this.shells.length; sh++) this.shells[sh].visible = false;
    this.smoke.update(dt); this.fire.update(dt); this.glass.update(dt); this.brass.update(dt);
    if ((this.ventT -= dt) < 0) { this.ventT = LOW.on ? 0.3 : 0.12; for (const v of VENTS) this.smoke.add({ x: v.x + r(0.6), y: v.y + 0.1, z: v.z + r(0.6) }, { x: r(0.2), y: 1.6 + Math.random(), z: r(0.2) }, 0.2, 0.9, 1.1, [0.42, 0.5, 0.52], 0.1, -0.4, 0.6); }
    this.flashT -= dt; const k = Math.max(0, this.flashT / this.flashL); U.flash.value.w = this.flashI * k * k; if (k <= 0) this.flashI = 0;
    let n = 0;
    for (const l of this.l) { l.t += dt; const f = l.t / l.life; if (f >= 1) continue; if (n >= 220) break; const from = l.whole ? 0 : l.len * Math.max(0, f * 1.4 - 0.4), to = l.whole ? l.len : l.len * Math.min(1, f * 3 + 0.25); if (to <= from) continue; const w = l.w * (1 - f * 0.6); this.lines.setMatrixAt(n, this.m.compose(this.p.copy(l.a).addScaledVector(l.d, from), this.q.setFromUnitVectors(UP, l.d), this.s3.set(w, w, to - from))); this.lines.setColorAt(n++, l.c.clone().multiplyScalar(1 - f)); }
    for (let i = this.l.length - 1; i >= 0; i--) if (this.l[i].t >= this.l[i].life) this.l.splice(i, 1);
    this.lines.count = n; this.lines.instanceMatrix.needsUpdate = true; this.lines.instanceColor!.needsUpdate = true;
    n = 0;
    for (const s of shots) { if (n >= 160) break; if (s.rocket) continue; const v = Math.hypot(s.vx, s.vy, s.vz), k = Math.min(1, 0.06 + Math.max(0, Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z) - 0.4) / 6); this.rounds.setMatrixAt(n++, this.m.compose(this.p.set(s.x, s.y, s.z), this.q.setFromUnitVectors(UP, this.s3.set(s.vx / v, s.vy / v, s.vz / v)), this.s3.set(0.045 * k, 0.045 * k, (0.2 + v * 0.006) * k))); }
    this.rounds.count = n; this.rounds.instanceMatrix.needsUpdate = true;
    this.lasers.forEach((m, i) => { const l = lasers[i]; m.visible = !!l; if (!l) return; const d = this.s3.set(l.b.x - l.a.x, l.b.y - l.a.y, l.b.z - l.a.z), len = d.length(); m.position.set(l.a.x, l.a.y, l.a.z); m.quaternion.setFromUnitVectors(UP, d.divideScalar(len)); m.scale.set(l.hot ? 0.03 : 0.011, l.hot ? 0.03 : 0.011, len + 3); (m.material as THREE.MeshBasicMaterial).opacity = l.hot ? 1 : 0.6; });
  }
}
