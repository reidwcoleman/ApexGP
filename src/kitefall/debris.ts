import * as THREE from 'three';
import { Geo, type Paint } from './geo.ts';
import { ATMOS, U } from './look.ts';
import type { Solids } from './solids.ts';

/** What a broken wall leaves: planks, blocks and bent sheet that tumble, bounce and lie about a while. And bullet holes. */
interface Bit { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: number; t: number; life: number; rest: boolean; h: number }
const M = new THREE.Matrix4(), S = new THREE.Vector3(), Q = new THREE.Quaternion();
class Heap {
  readonly mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private cap: number;
  private h: number;
  constructor(scene: THREE.Scene, paint: THREE.Material, make: (g: Geo) => void, cap: number, h: number) {
    const g = new Geo();
    make(g);
    const b = g.build();
    b.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(1), 4));
    this.mesh = new THREE.InstancedMesh(b, paint, cap);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.cap = cap;
    this.h = h;
    scene.add(this.mesh);
  }
  toss(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number) {
    if (this.bits.length >= this.cap) this.bits.shift();
    const r = () => Math.random() - 0.5;
    this.bits.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, vy, vz), q: new THREE.Quaternion(r(), r(), r(), r()).normalize(), w: new THREE.Vector3(r() * 16, r() * 16, r() * 16), s, t: 0, life: 3 + Math.random() * 3.5, rest: false, h: this.h * s });
  }
  update(dt: number, solids: Solids) {
    let n = 0;
    this.bits = this.bits.filter((b) => b.t < b.life);
    for (const b of this.bits) {
      b.t += dt;
      if (!b.rest) {
        b.v.y -= 17 * dt;
        b.p.addScaledVector(b.v, dt);
        const l = b.w.length();
        if (l > 0.01) b.q.premultiply(Q.setFromAxisAngle(S.copy(b.w).divideScalar(l), l * dt));
        const f = solids.floorAt(b.p.x, b.p.z, b.p.y + 0.45, 0.05).y + b.h;
        if (b.p.y < f) {
          b.p.y = f;
          const hard = -b.v.y;
          b.v.y = hard > 1.6 ? hard * 0.32 : 0;
          b.v.x *= 0.62;
          b.v.z *= 0.62;
          b.w.multiplyScalar(hard > 1.6 ? 0.55 : 0.12);
          if (hard < 1.6 && b.v.lengthSq() < 0.3) b.rest = true;
        }
      }
      const k = Math.min(1, (b.life - b.t) * 2.5) * b.s;
      this.mesh.setMatrixAt(n++, M.compose(b.p, b.q, S.set(k, k, k)));
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() {
    this.bits = [];
  }
}
export class Debris {
  private heaps: Record<string, Heap[]>;
  private holes: THREE.InstancedMesh;
  private hp: { x: number; y: number; z: number; t: number }[] = [];
  private at = 0;
  private solids: Solids;
  private scale: number;
  constructor(scene: THREE.Scene, paint: THREE.Material, solids: Solids, lean: boolean) {
    this.solids = solids;
    this.scale = lean ? 0.35 : 1;
    const cap = lean ? 40 : 130, W: Paint = { l: 'wood', c: 0xb37a48, turn: true, b: 0.008 }, C: Paint = { l: 'stone', c: 0xe6dcc8, b: 0.03 }, P: Paint = { l: 'ribs', c: 0xc98352, metal: 0.4 };
    this.heaps = {
      wood: [new Heap(scene, paint, (g) => g.box(-0.1, -0.025, -0.55, 0.1, 0.025, 0.55, W), cap, 0.03), new Heap(scene, paint, (g) => g.box(-0.045, -0.02, -0.24, 0.045, 0.02, 0.24, { ...W, c: 0xd9a66c }), cap, 0.025)],
      stone: [new Heap(scene, paint, (g) => g.box(-0.2, -0.13, -0.15, 0.2, 0.13, 0.15, C), cap, 0.12), new Heap(scene, paint, (g) => g.box(-0.08, -0.06, -0.07, 0.08, 0.06, 0.07, C), cap, 0.06)],
      metal: [new Heap(scene, paint, (g) => g.box(-0.34, -0.012, -0.45, 0.34, 0.012, 0.45, P), cap, 0.02), new Heap(scene, paint, (g) => g.box(-0.03, -0.03, -0.3, 0.03, 0.03, 0.3, { l: 'plate', c: 0x9aa6aa, metal: 0.7 }), cap, 0.03)],
    };
    const n = lean ? 50 : 200, q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    this.holes = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...U },
      vertexShader: 'varying vec2 q; varying float h; varying vec3 vW; void main(){ q = position.xy; vec4 w = instanceMatrix * vec4( position, 1.0 ); h = fract( dot( instanceMatrix[ 3 ].xyz, vec3( 3.1, 5.7, 7.3 ) ) ) * 6.283; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 q; varying float h; varying vec3 vW; ${ATMOS} void main(){ float a = atan( q.y, q.x ), d = length( q ), j = sin( a * 5.0 + h ) * 0.12 + sin( a * 9.0 - h * 2.0 ) * 0.08; float core = 1.0 - smoothstep( 0.26, 0.4, d + j * 0.5 ), chip = 1.0 - smoothstep( 0.6, 0.85, d + j ); vec3 c = mix( vec3( 0.75, 0.68, 0.56 ), vec3( 0.03, 0.025, 0.02 ), core ); float al = max( core * 0.95, chip * 0.5 ); if ( al < 0.02 ) discard; gl_FragColor = vec4( kfAir( c * 0.6, vW ), al ); }`,
    }), n);
    this.holes.frustumCulled = false;
    this.holes.count = 0;
    this.holes.renderOrder = 4;
    scene.add(this.holes);
  }
  /** a wall or floor gives way: from where, pushed which way */
  shatter(x: number, y: number, z: number, mat: string, flat: boolean, turned: boolean, px = 0, pz = 0, k = 1) {
    const H = this.heaps[mat] ?? this.heaps.wood;
    for (let n = 0; n < 15 * this.scale * k; n++) {
      const a = (Math.random() - 0.5) * 3.6, u = (Math.random() - 0.5) * 3.6, r = () => Math.random() - 0.5;
      H[n % 5 < 3 ? 0 : 1].toss(x + (flat || !turned ? a : 0), y + (flat ? 0 : Math.random() * 2.8), z + (flat || turned ? u : 0), r() * 4 + px * (2 + Math.random() * 4), 0.5 + Math.random() * 3.2, r() * 4 + pz * (2 + Math.random() * 4), 0.7 + Math.random() * 0.6);
    }
  }
  splinter(x: number, y: number, z: number, nx: number, ny: number, nz: number, mat: string, n = 2) {
    const H = this.heaps[mat];
    if (!H) return;
    for (let i = 0; i < n * this.scale; i++) H[1].toss(x, y, z, nx * 3 + (Math.random() - 0.5) * 3, ny * 2 + 1.5 + Math.random() * 2, nz * 3 + (Math.random() - 0.5) * 3, 0.35 + Math.random() * 0.3);
  }
  hole(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number) {
    const n = this.holes.instanceMatrix.count, i = this.at++ % n;
    Q.setFromUnitVectors(S.set(0, 0, 1), new THREE.Vector3(nx, ny, nz));
    this.holes.setMatrixAt(i, M.compose(new THREE.Vector3(x + nx * 0.006, y + ny * 0.006, z + nz * 0.006), Q, new THREE.Vector3(size, size, size)));
    this.holes.count = Math.min(n, this.at);
    this.holes.instanceMatrix.needsUpdate = true;
    this.hp[i] = { x, y, z, t: 0 };
  }
  /** nothing left for the holes to be in */
  forget(x: number, y: number, z: number) {
    let any = false;
    this.hp.forEach((h, i) => {
      if (h && Math.abs(h.x - x) < 2.2 && Math.abs(h.y - y - 1.6) < 2 && Math.abs(h.z - z) < 2.2) this.holes.setMatrixAt(i, M.makeScale(0, 0, 0)), (any = true);
    });
    if (any) this.holes.instanceMatrix.needsUpdate = true;
  }
  /** one of each in view, so their shaders are ready */
  prime() {
    for (const l of Object.values(this.heaps)) for (const h of l) h.toss(8, 56, 10, 0, 0, 0, 1), h.update(0, this.solids);
    this.hole(8, 56, 10, 0, 1, 0, 0.1);
  }
  update(dt: number) {
    for (const l of Object.values(this.heaps)) for (const h of l) h.update(dt, this.solids);
  }
  clear() {
    for (const l of Object.values(this.heaps)) for (const h of l) h.clear(), h.update(0, this.solids);
    this.holes.count = this.at = 0;
    this.hp = [];
  }
}
