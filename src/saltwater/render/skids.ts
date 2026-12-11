import * as THREE from 'three';

/**
 * Skid marks: every sliding tyre lays a ribbon of rubber on the road, in one mesh of a few thousand quads used round
 * and round (the oldest mark goes when a new one is laid). Each tyre remembers the edge it drew last.
 */

const N = 2600;

const VS = /* glsl */ `
attribute float aK;
varying float vK;
varying vec2 vW;
void main() {
  vK = aK;
  vW = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FS = /* glsl */ `
varying float vK;
varying vec2 vW;
float h(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // (rubber takes on the high stones first)
  float g = 0.65 + 0.35 * h(vW * 45.0);
  gl_FragColor = vec4(vec3(0.012), vK * g);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Skids {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(N * 4 * 3);
  private k = new Float32Array(N * 4);
  private next = 0;
  private used = 0;
  private last = new WeakMap<object, ({ x: number; y: number; z: number; lx: number; lz: number; rx: number; rz: number; k: number } | null)[]>();

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aK', new THREE.BufferAttribute(this.k, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = new Uint16Array(N * 6);
    for (let i = 0; i < N; i++) idx.set([0, 2, 1, 1, 2, 3].map((v) => v + i * 4), i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0.5;
    scene.add(this.mesh);
  }

  /** tyre `i` of `car` is at (x, y, z), moving along (dx, dz); k 0 = rolling clean, 1 = fully locked */
  lay(car: object, i: number, x: number, y: number, z: number, dx: number, dz: number, w: number, k: number) {
    let l = this.last.get(car);
    if (!l) this.last.set(car, (l = [null, null, null, null]));
    if (k < 0.12) {
      l[i] = null;
      return;
    }
    const p = l[i];
    const L = Math.hypot(dx, dz) || 1;
    const nx = (-dz / L) * w * 0.5, nz = (dx / L) * w * 0.5;
    const cur = { x, y, z, lx: x + nx, lz: z + nz, rx: x - nx, rz: z - nz, k: Math.min(0.75, k * 0.8) };
    if (!p) {
      cur.k = 0;
      l[i] = cur;
      return;
    }
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < 0.22) return;
    l[i] = cur;
    if (d > 4) return;
    const n = this.next;
    this.next = (this.next + 1) % N;
    this.used = Math.min(N, this.used + 1);
    const o = n * 12, q = this.pos;
    q[o] = p.lx; q[o + 1] = p.y + 0.02; q[o + 2] = p.lz;
    q[o + 3] = p.rx; q[o + 4] = p.y + 0.02; q[o + 5] = p.rz;
    q[o + 6] = cur.lx; q[o + 7] = y + 0.02; q[o + 8] = cur.lz;
    q[o + 9] = cur.rx; q[o + 10] = y + 0.02; q[o + 11] = cur.rz;
    this.k.set([p.k, p.k, cur.k, cur.k], n * 4);
    const g = this.mesh.geometry;
    const pa = g.attributes.position as THREE.BufferAttribute, ka = g.attributes.aK as THREE.BufferAttribute;
    pa.addUpdateRange(o, 12);
    ka.addUpdateRange(n * 4, 4);
    pa.needsUpdate = ka.needsUpdate = true;
    g.setDrawRange(0, this.used * 6);
  }
}
