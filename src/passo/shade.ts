import * as THREE from 'three';
import { U } from './lit';
/** the lean way's shade under the cars: one soft card each, laid on whatever they stand on, slid away from the sun as a shadow is */
const N = 8;
export class Shade {
  mesh: THREE.Mesh; private A: THREE.InstancedBufferAttribute[]; private g = new THREE.InstancedBufferGeometry();
  constructor() {
    const g = this.g; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); this.A = [0, 1, 2].map(() => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }); this.A.forEach((a, i) => g.setAttribute(`iM${i}`, a)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shade', glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, uniforms: { uSunD: U.uSunD, uSunC: U.uSunC },
      vertexShader: 'in vec4 iM0, iM1, iM2; out vec2 q; out vec4 k; uniform vec3 uSunD, uSunC; void main() { vec3 L = iM0.xyz, F = iM1.xyz, O = iM2.xyz; vec3 up = normalize(cross(F, L)); vec2 s = -vec2(dot(uSunD, L), dot(uSunD, F)) / max(dot(uSunD, up), .28); float on = clamp(uSunC.r * .6, 0., 1.) * iM1.w; q = position.xz * vec2(3.4, 5.0) + s * .45; k = vec4(s, on, iM0.w); vec3 w = O + L * q.x + F * q.y + up * .035; k.w = iM0.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
      fragmentShader: 'in vec2 q; in vec4 k; out vec4 o; float b(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; } void main() { float under = smoothstep(.55, -.35, b(q, vec2(.92, k.w), .3)); float thrown = max(smoothstep(.10, -.12, b(q - k.xy * .42, vec2(.90, k.w - .06), .5)), smoothstep(.14, -.10, b(q - k.xy * 1.02 + vec2(0., .35), vec2(.62, 1.05), .4))); float a = 1. - (1. - under * .80) * (1. - thrown * .52 * k.z); o = vec4(vec3(1. - a), 1.); }' })); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 9;
  }
  /** each car: its matrix, half its length, how much daylight reaches it, how near the ground it is (0 in the air) */
  set(L: { m: THREE.Matrix4; half: number; sun: number; down: number }[]) { const n = Math.min(N, L.length); for (let i = 0; i < n; i++) { const e = L[i].m.elements, k = L[i].down; (this.A[0].array as Float32Array).set([e[0], e[1], e[2], L[i].half * (.3 + .7 * k)], i * 4); (this.A[1].array as Float32Array).set([e[8], e[9], e[10], L[i].sun * k], i * 4); (this.A[2].array as Float32Array).set([e[12], e[13], e[14], 0], i * 4); } this.g.instanceCount = n; for (const a of this.A) a.needsUpdate = true; }
}
