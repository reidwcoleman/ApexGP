import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { U } from '../uniforms';
import { dither, dotWide } from './mats';
const { Fn, attribute, cross, float, length, max, mix, min, normalize, positionPrevious, varying, vec3 } = TSL as any;
/** overhead wires: each span a sagging ribbon that turns to the eye. Never thinner than a dot: what is missing in width is taken from its strength */
export class Wires {
  private buf: THREE.InstancedInterleavedBuffer; private geo: THREE.InstancedBufferGeometry; private mesh: THREE.Mesh; private at = new THREE.Vector2(1e9, 0);
  constructor(private c: Ctx, parent: THREE.Object3D) {
    const S = 9, P: number[] = [], I: number[] = []; for (let i = 0; i < S; i++) { P.push(i / (S - 1), -1, 0, i / (S - 1), 1, 0); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); } const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3)); g.setIndex(I); this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(2600 * 6), 6, 1); this.buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('wA', new THREE.InterleavedBufferAttribute(this.buf, 3, 0)); g.setAttribute('wB', new THREE.InterleavedBufferAttribute(this.buf, 3, 3)); g.instanceCount = 0;
    const m = new THREE.MeshStandardNodeMaterial(); m.side = THREE.DoubleSide; const p = attribute('position', 'vec3'), A = attribute('wA', 'vec3'), B = attribute('wB', 'vec3'), L = length(B.sub(A)), mid = mix(A, B, p.x).sub(vec3(0, p.x.mul(float(1).sub(p.x)).mul(4).mul(L.mul(.017)), 0)), eye = U.eye.sub(mid), d = length(eye), /* a dot and a half of the picture that is really drawn (it is smaller than the screen's): with one dot they were dashes in the sky */ least = d.mul(dotWide).mul(.72), w = max(float(.009), least); m.positionNode = Fn((_: any, b: any) => { const q = mid.add(normalize(cross(B.sub(A), eye)).mul(p.y).mul(w)); if (b.needsPreviousData()) positionPrevious.assign(q); return q; })();
    m.colorNode = vec3(.022, .021, .02); m.roughnessNode = float(.7); m.maskNode = varying(min(1, float(.009).div(least)).mul(.85).add(.15)).greaterThan(dither()); this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'wires'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; parent.add(this.mesh);
  }
  private rows = new Map<string, Float32Array>(); /** the wires of a piece of the city (stream.ts) */ add(key: string, r: Float32Array) { this.rows.set(key, r); this.at.x = 1e9; } drop(key: string) { if (this.rows.delete(key)) this.at.x = 1e9; }
  update() { const x = this.c.camera.position.x, z = this.c.camera.position.z; if (Math.hypot(x - this.at.x, z - this.at.y) < 20) return; this.at.set(x, z); const o = this.buf.array as Float32Array, cap = o.length / 6; let n = 0; for (const r of this.rows.values()) for (let i = 0; i < r.length && n < cap; i += 6) if (Math.abs(r[i] - x) < 260 && Math.abs(r[i + 2] - z) < 260) { for (let q = 0; q < 6; q++) o[n * 6 + q] = r[i + q]; n++; } this.geo.instanceCount = n; this.mesh.visible = n > 0; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, Math.max(1, n) * 6); this.buf.needsUpdate = true; }
}
