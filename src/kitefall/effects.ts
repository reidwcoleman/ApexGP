import * as THREE from 'three';
import { U } from './look.ts';
import type { Island } from './island.ts';

/** What moves by itself in the great places: wind you can see, water going over an edge, and fire. */
const AIR = `uniform vec4 uFog; uniform vec3 uFogCol; uniform float uTime; varying vec3 vW; varying vec2 vU; varying float vK;
  float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  float haze() { float d = distance( vW, cameraPosition ); return exp( - pow( d * uFog.x, 1.35 ) ); }`;
const VERT = 'attribute vec2 aU; attribute float aK; varying vec3 vW; varying vec2 vU; varying float vK; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vU = aU; vK = aK; gl_Position = projectionMatrix * viewMatrix * w; }';
class Sheet {
  pos: number[] = []; uv: number[] = []; k: number[] = []; idx: number[] = [];
  v(x: number, y: number, z: number, u: number, w: number, k = 1) { this.pos.push(x, y, z); this.uv.push(u, w); this.k.push(k); return this.k.length - 1; }
  mesh(frag: string, o: Partial<THREE.ShaderMaterialParameters>) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U as unknown as Record<string, THREE.IUniform>, vertexShader: VERT, fragmentShader: AIR + frag, side: THREE.DoubleSide, ...o }));
    m.frustumCulled = false;
    return m;
  }
}
export class Effects {
  readonly group = new THREE.Group();
  private lamp?: { x: number; y: number; z: number };
  private turn?: THREE.Mesh;
  /** others that come and go the same way */
  more: THREE.Mesh[] = [];
  private spots = new Map<THREE.Mesh, THREE.Sphere[]>();
  /** (the lighter mode) one of a kind is one mesh, however many places it's in: drawn only when one of those places could be in the picture */
  sift(f: THREE.Frustum, eye: THREE.Vector3, slack: number) {
    for (const o of [...(this.group.children as THREE.Mesh[]), ...this.more]) {
      let l = this.spots.get(o);
      if (!l) {
        this.spots.set(o, (l = []));
        const p = o.geometry.getAttribute('position'), by = new Map<number, THREE.Box3>(), v = new THREE.Vector3();
        if (o === this.turn) l.push(new THREE.Sphere(o.position.clone(), 200));
        else for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          const k = Math.floor(v.x / 64) * 4096 + Math.floor(v.z / 64);
          let b = by.get(k);
          if (!b) by.set(k, (b = new THREE.Box3()));
          b.expandByPoint(v);
        }
        // (a triangle can reach across into the next square)
        for (const b of by.values()) { const s = b.getBoundingSphere(new THREE.Sphere()); s.radius += 40; l.push(s); }
      }
      o.visible = l.some((s) => {
        const give = -s.radius - eye.distanceTo(s.center) * slack;
        return f.planes.every((q) => q.distanceToPoint(s.center) >= give);
      });
    }
  }
  update(t: number) { if (this.turn) this.turn.rotation.y = t * 0.45; }
  constructor(I: Island) {
    if (I.lifts.length) {
      const s = new Sheet(), n = 18;
      for (const v of I.lifts) for (const [k, q] of [[1, 1], [0.55, 0.6]]) for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, h = v.y1 - v.y0, R = v.r * q, e = [s.v(v.x + Math.cos(a) * R, v.y0, v.z + Math.sin(a) * R, i / n, 0, h * k), s.v(v.x + Math.cos(b) * R, v.y0, v.z + Math.sin(b) * R, (i + 1) / n, 0, h * k), s.v(v.x + Math.cos(b) * R * 1.12, v.y1, v.z + Math.sin(b) * R * 1.12, (i + 1) / n, h, h * k), s.v(v.x + Math.cos(a) * R * 1.12, v.y1, v.z + Math.sin(a) * R * 1.12, i / n, h, h * k)];
        s.idx.push(e[0], e[1], e[2], e[0], e[2], e[3]);
      }
      this.group.add(s.mesh(`void main() {
        float a = vU.x * 6.2832, y = vU.y, up = y - uTime * 13.0;
        float band = vn( vec2( cos( a + y * 0.22 ) * 2.2 + sin( a + y * 0.22 ) * 2.2 + 7.0, up * 0.16 ) ), thread = smoothstep( 0.62, 0.9, vn( vec2( fract( vU.x + y * 0.035 ) * 14.0, up * 0.07 ) ) );
        float ends = smoothstep( 0.0, 1.6, y ) * smoothstep( 0.0, 5.0, max( vK, 8.0 ) - y );
        float foot = exp( - y * 0.7 ) * ( 0.6 + 0.4 * sin( uTime * 5.0 - y * 4.0 ) );
        float A = ( band * band * 0.2 + thread * 0.6 ) * ends + foot * 0.5;
        gl_FragColor = vec4( vec3( 0.55, 1.35, 1.5 ) * A * haze(), 1.0 ); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    }
    if (I.beams.length) {
      const s = new Sheet(), n = 10, L = 190;
      for (const q of I.beams) for (const e of [0, Math.PI]) { const a: number[] = [], b: number[] = []; for (let i = 0; i <= n; i++) { const t = (i / n) * 6.2832; a.push(s.v(0, Math.sin(t) * 0.8, Math.cos(t) * 0.8, e, 0)); b.push(s.v(L, Math.sin(t) * 11 - 5, Math.cos(t) * 11, e, 1)); } for (let i = 0; i < n; i++) s.idx.push(a[i], a[i + 1], b[i + 1], a[i], b[i + 1], b[i]); this.lamp = q; }
      const m = s.mesh(`void main() { float k = 1.0 - vU.y; gl_FragColor = vec4( vec3( 1.5, 1.2, 0.62 ) * k * k * 0.17 * haze(), 1.0 ); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const p = s.pos, half = p.length / 2; for (let i = half; i < p.length; i += 3) (p[i] = -p[i]), (p[i + 2] = -p[i + 2]);
      m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      m.position.set(this.lamp!.x, this.lamp!.y, this.lamp!.z);
      this.turn = m;
      this.group.add(m);
    }
    if (I.falls.length) {
      const s = new Sheet();
      for (const f of I.falls) {
        const c = Math.cos(f.yaw), n = Math.sin(f.yaw), rows = 14; let last: number[] = [];
        for (let j = 0; j <= rows; j++) { const u = j / rows, y = f.y1 + (f.y0 - f.y1) * u, out = 0.6 + 3.2 * Math.sqrt(u), w = f.w * (0.5 + u * 0.45), row: number[] = []; for (let i = 0; i <= 4; i++) { const e = (i / 4 - 0.5) * 2; row.push(s.v(f.x + n * (out + (1 - e * e) * 0.6) + c * e * w, y, f.z + c * (out + (1 - e * e) * 0.6) - n * e * w, e, (f.y1 - y) * 1, u)); } if (j) for (let i = 0; i < 4; i++) s.idx.push(last[i], last[i + 1], row[i + 1], last[i], row[i + 1], row[i]); last = row; }
      }
      this.group.add(s.mesh(`void main() {
        float y = vU.y, run = y * 0.5 - uTime * 7.0, n = vn( vec2( vU.x * 5.0, run * 0.5 ) ) * 0.6 + vn( vec2( vU.x * 13.0, run * 1.3 ) ) * 0.4;
        float edge = 1.0 - smoothstep( 0.65, 1.0, abs( vU.x ) + ( n - 0.5 ) * 0.5 ), A = edge * ( 0.45 + n * 0.6 ) * ( 1.0 - vK * vK * 0.75 );
        vec3 c = mix( vec3( 0.3, 0.62, 0.86 ), vec3( 1.05, 1.15, 1.2 ), smoothstep( 0.4, 0.75, n ) );
        gl_FragColor = vec4( mix( uFogCol, c, haze() ), A ); }`, { transparent: true, depthWrite: false }));
    }
    if (I.lava.length) {
      const s = new Sheet(), n = 48;
      for (const q of I.lava) { const m = s.v(q.x, q.y, q.z, q.x, q.z, 1), ring: number[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; ring.push(s.v(q.x + Math.cos(a) * (q.r + 5), q.y, q.z + Math.sin(a) * (q.r + 5), q.x + Math.cos(a) * (q.r + 5), q.z + Math.sin(a) * (q.r + 5), 1)); } for (let i = 0; i < n; i++) s.idx.push(m, ring[(i + 1) % n], ring[i]); }
      for (const L of I.flows) {
        let a = -1, run = 0;
        for (let i = 0; i < L.length; i++) {
          const p = L[Math.max(0, i - 1)], q = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, w = (1.9 + Math.sin(i * 1.7) * 0.5) * (1 - 0.35 * (i / L.length)), nx = ((q.z - p.z) / l) * w, nz = (-(q.x - p.x) / l) * w, at = (d: number) => Math.max(L[i].y, I.heightAt(L[i].x + nx * d, L[i].z + nz * d) + 0.2);
          run += i ? Math.hypot(L[i].x - L[i - 1].x, L[i].z - L[i - 1].z) : 0;
          const b = s.v(L[i].x - nx, at(-1), L[i].z - nz, -w, -run, 0); s.v(L[i].x + nx, at(1), L[i].z + nz, w, -run, 0);
          if (a >= 0) s.idx.push(a, a + 1, b + 1, a, b + 1, b);
          a = b;
        }
      }
      this.group.add(s.mesh(`void main() {
        vec2 p = vU * 0.16 + ( vK > 0.5 ? vec2( uTime * 0.05, uTime * 0.03 ) : vec2( 0.0, uTime * 0.28 ) );
        float n = vn( p * 1.6 + vn( p * 2.0 + uTime * 0.06 ) * 1.4 ) * 0.62 + vn( p * 5.0 - uTime * 0.05 ) * 0.38, crust = smoothstep( 0.42, 0.62, n );
        vec3 hot = mix( vec3( 7.5, 2.1, 0.22 ), vec3( 9.0, 4.6, 0.8 ), smoothstep( 0.4, 0.2, n ) ), c = mix( hot, vec3( 0.34, 0.07, 0.04 ), crust );
        gl_FragColor = vec4( mix( uFogCol, c, max( haze(), 0.35 ) ), 1.0 ); }`, {}));
    }
  }
}
