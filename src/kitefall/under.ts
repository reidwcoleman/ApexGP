import * as THREE from 'three';
import { SUN } from './look.ts';

/**
 * What people and cars throw on the ground, where there's no shadow map (the lighter mode): a soft dark shape lying away from the sun, and a darker one right
 * under them. All of them in one draw.
 */
const MOST = 96;
export class Under {
  readonly mesh: THREE.InstancedMesh;
  private k: THREE.InstancedBufferAttribute;
  private n = 0;
  private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3(); private M = new THREE.Matrix4();
  constructor() {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('k', this.k);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: 'attribute vec2 k; varying vec2 vU; varying vec2 vK; void main() { vU = position.xz; vK = k; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying vec2 vU; varying vec2 vK; void main() { vec2 a = pow( abs( vU ), vec2( vK.y ) ); float d = pow( a.x + a.y, 1.0 / vK.y ); gl_FragColor = vec4( 0.015, 0.03, 0.06, vK.x * ( 1.0 - smoothstep( 0.35, 1.0, d ) ) ); }',
    }), MOST);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 2;
  }
  begin() { this.n = 0; }
  /** a shape on the ground at x, y, z: half as wide as w and as long as l, lying along (dx, dz); nx, ny, nz is which way the ground faces */
  private put(x: number, y: number, z: number, dx: number, dz: number, w: number, l: number, nx: number, ny: number, nz: number, dark: number, box: number) {
    if (this.n >= MOST || dark < 0.02) return;
    const { X, Y, Z, M } = this;
    Y.set(nx, ny, nz).normalize();
    Z.set(dx, 0, dz).addScaledVector(Y, -(dx * Y.x + dz * Y.z)).normalize();
    X.crossVectors(Y, Z).multiplyScalar(w);
    M.makeBasis(X, Y, Z.multiplyScalar(l)).setPosition(x + nx * 0.035, y + 0.035, z + nz * 0.035);
    this.mesh.setMatrixAt(this.n, M);
    this.k.setXY(this.n++, dark, box);
  }
  /** somebody so tall, their feet so far above the ground; sun: how much of it reaches them there */
  body(x: number, y: number, z: number, n: [number, number, number], tall: number, up: number, sun: number, near: boolean) {
    const fade = Math.max(0, 1 - up / 7), h = Math.hypot(SUN.x, SUN.z) || 1, dx = -SUN.x / h, dz = -SUN.z / h, run = Math.min(3.2, (h / Math.max(0.2, SUN.y)) * tall), far = (up * h) / Math.max(0.2, SUN.y);
    this.put(x + dx * (run * 0.45 + far), y, z + dz * (run * 0.45 + far), dx, dz, 0.4, run * 0.62, ...n, 0.66 * sun * fade, 2);
    if (near && up < 1.5) this.put(x, y, z, dx, dz, 0.42, 0.42, ...n, 0.5 * (1 - up / 1.5), 2);
  }
  car(x: number, y: number, z: number, yaw: number, n: [number, number, number], wide: number, long: number, sun: number) {
    const h = Math.hypot(SUN.x, SUN.z) || 1, off = Math.min(1.2, (h / Math.max(0.2, SUN.y)) * 0.6) * sun;
    this.put(x - (SUN.x / h) * off, y, z - (SUN.z / h) * off, Math.sin(yaw), Math.cos(yaw), wide * 0.72, long * 0.6, ...n, 0.4 + 0.22 * sun, 4);
  }
  done() {
    this.mesh.count = this.n;
    if (!this.n) return;
    this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16); this.mesh.instanceMatrix.needsUpdate = true;
    this.k.clearUpdateRanges(); this.k.addUpdateRange(0, this.n * 2); this.k.needsUpdate = true;
  }
}
