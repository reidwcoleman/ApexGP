import * as THREE from 'three';
/** rubber left on the road: a long ribbon of dark quads, the oldest lifted when the newest go down */
const MAX = 2600;
export class Skids {
  mesh: THREE.Mesh; private P = new Float32Array(MAX * 12); private A = new Float32Array(MAX * 12); private n = 0; private last = new Map<string, number[]>(); private g = new THREE.BufferGeometry(); private lo = 1e9; private hi = -1;
  constructor() {
    const I = new Uint32Array(MAX * 6); for (let i = 0; i < MAX; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); const p = new THREE.BufferAttribute(this.P, 3), a = new THREE.BufferAttribute(this.A, 3); p.setUsage(THREE.DynamicDrawUsage); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('position', p); this.g.setAttribute('aK', a); this.g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'in vec3 aK; out vec3 k; out float d; void main() { k = aK; vec4 v = viewMatrix * vec4(position, 1.); d = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: 'in vec3 k; in float d; out vec4 o; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } void main() { float e = 1. - smoothstep(.7, 1., abs(k.x)); float r = .72 + .28 * step(.35, abs(fract(k.x * 2.5) - .5) * 2.) * (1. - smoothstep(20., 50., d)); float s = .8 + .2 * h(floor(vec2(k.x * 5., k.z * 9.))); o = vec4(vec3(1. - k.y * e * r * s * .62 * (1. - smoothstep(90., 170., d))), 1.); }' });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 8;
  }
  /** a wheel at a point, sliding by k (0: not) */
  mark(id: string, x: number, y: number, z: number, rx: number, rz: number, w: number, k: number, up: number[]) {
    const L = this.last.get(id); if (k < .04) { if (L) this.last.delete(id); return; } const h = w / 2, a = [x - rx * h, y + .012 - (rx * up[0] + rz * up[2]) * -h, z - rz * h, x + rx * h, y + .012 + (rx * up[0] + rz * up[2]) * -h, z + rz * h, k, x, z, (L?.[9] ?? 0)];
    if (L) { const d = Math.hypot(x - L[7], z - L[8]); if (d < .22) return; if (d < 3.2) { a[9] = L[9] + d; const i = this.n++ % MAX; this.P.set([L[0], L[1], L[2], L[3], L[4], L[5], a[0], a[1], a[2], a[3], a[4], a[5]], i * 12); this.A.set([-1, L[6], L[9], 1, L[6], L[9], -1, k, a[9], 1, k, a[9]], i * 12); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); } } this.last.set(id, a);
  }
  flush() { if (this.hi < 0) return; for (const n of ['position', 'aK']) { const a = this.g.attributes[n] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(this.lo * 12, (this.hi - this.lo + 1) * 12); a.needsUpdate = true; } this.g.setDrawRange(0, Math.min(this.n, MAX) * 6); this.lo = 1e9; this.hi = -1; }
  clear() { this.n = 0; this.last.clear(); this.g.setDrawRange(0, 0); }
}
