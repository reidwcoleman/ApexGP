import * as THREE from 'three';
import { mat } from './lit';

/** fire out of the pipes when the spark is cut at the red line, on a hard change up and off the throttle: a hot blue root, an orange tongue, gone in a tenth of a second. Also the glow a flame throws */
const N = 8;
export class Flames {
  mesh: THREE.Mesh; private A = new Float32Array(N * 4); private B = new Float32Array(N * 4); private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private k = 0; private seed = 0; /** how bright just now, 0..1 */ lit = 0;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(this.A, 4); this.b = new THREE.InstancedBufferAttribute(this.B, 4); for (const x of [this.a, this.b]) x.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', this.a); g.setAttribute('iD', this.b); g.instanceCount = N;
    this.mesh = new THREE.Mesh(g, mat({ name: 'flame', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, side: THREE.DoubleSide, vs: 'in vec4 iP, iD; out vec2 q; out vec2 k; void main() { vec3 d = iD.xyz, c = normalize(cross(d, cameraPosition - iP.xyz)); q = position.xy; k = vec2(iP.w, iD.w); vec3 p = iP.xyz + d * (position.y * 1.15 - .08) + c * position.x * .10 * (.7 + .6 * iP.w); gl_Position = iP.w > 0. ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.); }',
      fs: 'in vec2 q, k; void main() { float n = vn(vec2(q.x * 2.4 + k.y * 19., q.y * 3.6 - uTime * 26. + k.y * 7.)), w = (1. - q.y) * .62 + .16 * sin(q.y * 3.1), e = 1. - abs(q.x + (n - .5) * .7 * q.y) / max(w, .02); float a = smoothstep(.0, .75, e) * smoothstep(1., .35, q.y + (n - .5) * .5) * smoothstep(0., .06, q.y); vec3 c = mix(vec3(1.4, .42, .06), vec3(1.7, 1.15, .55), smoothstep(.35, 1., e) * (1. - q.y * .6)); c = mix(vec3(.25, .45, 1.6), c, smoothstep(.04, .26, q.y)); oC = vec4(c * a * k.x * 9., 1.); }' })); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 8;
  }
  /** a bang of strength 0..1 */
  bang(s: number) { this.k = Math.max(this.k, s); this.seed = Math.random(); }
  /** the pipes in the car (x left, y up, z forward), the car's matrix */
  update(dt: number, pipes: number[][], M: THREE.Matrix4) { const e = M.elements; this.k = Math.max(0, this.k - dt * 9); this.lit = this.k; for (let i = 0; i < N; i++) { const p = pipes[i]; if (!p || this.k <= 0) { this.A[i * 4 + 3] = 0; continue; } const L = (.32 + .42 * this.k) * (.75 + .5 * ((this.seed * 7.3 + i * .37) % 1)); for (let q = 0; q < 3; q++) { this.A[i * 4 + q] = e[q] * p[0] + e[4 + q] * p[1] + e[8 + q] * p[2] + e[12 + q]; this.B[i * 4 + q] = (-e[8 + q] + e[4 + q] * .10) * L; } this.A[i * 4 + 3] = this.k; this.B[i * 4 + 3] = (this.seed + i * .31) % 1; } this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.visible = this.k > 0; }
}
