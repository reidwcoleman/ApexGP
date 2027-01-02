import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { nits } from '../gfx/surface';
import type { Fun, Spot } from './fun';
const { float, mix, positionWorld, vec3, mx_noise_float, smoothstep, saturate } = TSL as any;
/** Three painted bars across the lane where a sprint starts (yellow) and, while one is on, where it ends (white). Laid on the ground as it is, a little worn like all road paint */
export class RoadMarks {
  private live = new Map<string, THREE.Mesh>(); private mats: THREE.Material[];
  constructor(private c: Ctx, private fun: Fun) { this.mats = [[.72, .43, .03], [.76, .75, .71]].map((k) => { const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), P = positionWorld, n = mx_noise_float(P.mul(7)).mul(.6).add(mx_noise_float(P.mul(31)).mul(.4)), col = vec3(...(k as [number, number, number])); m.colorNode = mix(col, col.mul(.55), saturate(n.mul(.8).add(.2))) as any; m.roughnessNode = float(.6); m.opacityNode = float(1).sub(smoothstep(.34, .5, n).mul(.8)); m.emissiveNode = col.mul(nits(16)); m.name = 'play.start'; return m; }); }
  update() {
    const F = this.c.focus, want = new Map<string, [Spot, number]>(), run = this.fun.run; if (run) want.set('end', [run.s.to, 1]); else for (const s of this.fun.sprints) if ((s.x - F.x) ** 2 + (s.z - F.z) ** 2 < 160000) want.set(s.id, [s, 0]);
    for (const [k, m] of this.live) if (!want.has(k)) { m.removeFromParent(); m.geometry.dispose(); m.dispatchEvent({ type: 'dispose' } as never); this.live.delete(k); } for (const [k, [s, w]] of want) if (!this.live.has(k) && this.c.ground.loaded(s.x, s.z)) { const g = this.lay(s, w ? 4 : 1.55); if (!g) continue; const m = new THREE.Mesh(g, this.mats[w]); m.receiveShadow = true; m.renderOrder = 1; m.userData.noReflect = true; this.c.scene.add(m); this.live.set(k, m); }
  }
  private lay(s: Spot, half: number) { const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), pos: number[] = [], nor: number[] = [], ix: number[] = [], N = Math.ceil(half * 2 / .4); for (let b = 0; b < 3; b++) for (let i = 0; i <= N; i++) { const l = -half + i * half * 2 / N; for (const e of [0, 1]) { const a = 3 + b * .62 + e * .3, x = s.x + fx * a + fz * l, z = s.z + fz * a - fx * l, h = this.c.ground.at(x, z, s.y + .6); if (!h) return null; pos.push(x, h.y + .014, z); nor.push(h.nx, h.ny, h.nz); } if (i < N) { const o = pos.length / 3 - 2; ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); /* the bars must face up whichever way they were wound */ const a = new THREE.Vector3(pos[3] - pos[0], pos[4] - pos[1], pos[5] - pos[2]), b = new THREE.Vector3(pos[6] - pos[0], pos[7] - pos[1], pos[8] - pos[2]); if (a.cross(b).y < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); } return g; }
}
