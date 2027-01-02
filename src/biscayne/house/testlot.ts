import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { AX, AY, AZ, YAW } from './layout';
const { float, mix, mx_noise_float, positionWorld, smoothstep, vec3, cameraViewMatrix, vec4 } = TSL as any;
/** `?lot=1`: a plain sandy lot with its bank and a flat bay, to look at the house when the map of the Keys is not there (or not asked for) */
export function testLot(c: Ctx) {
  const g = new THREE.PlaneGeometry(420, 300, 420, 300).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute, idx: number[] = []; void idx; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + 120; p.setZ(i, z); const s = -9 + 1.2 * Math.sin(x * .06) * Math.min(1, Math.max(0, Math.abs(x) - 11) / 20); p.setY(i, z > s ? 0 : -1.3 * ((s - z) / 8) ** 1.15); } g.computeVertexNormals();
  const m = new THREE.MeshStandardNodeMaterial(), P = positionWorld as any, n = (k: number) => mx_noise_float(P.mul(k)), h = n(.35).mul(.5).add(.5), wet = smoothstep(.25, .02, P.y); m.colorNode = mix(mix(vec3(.40, .35, .27), vec3(.10, .115, .045), smoothstep(.45, .7, h.add(n(2.1).mul(.2)))), vec3(.17, .145, .11), wet).mul(n(24).mul(.12).add(n(95).mul(.16)).add(1)); m.roughnessNode = mix(float(.93), float(.5), wet);
  const land = new THREE.Mesh(g, m); land.position.set(AX, AY, AZ); land.rotation.y = YAW; land.receiveShadow = true; c.scene.add(land);
  const w = new THREE.MeshStandardNodeMaterial(), t = TSL.time as any, wv = (k: number, s: number) => mx_noise_float(vec3(P.x.mul(k), P.z.mul(k * 1.6), t.mul(s))); w.colorNode = vec3(.02, .055, .055); w.roughnessNode = float(.12); w.normalNode = (cameraViewMatrix as any).mul(vec4(vec3(wv(1.1, .7).mul(.035).add(wv(4.3, 1.1).mul(.03)), 1, wv(1.3, .8).add(wv(3.9, 1.3)).mul(.035)).normalize(), 0)).xyz; const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), w); sea.position.set(AX, .02, AZ); c.scene.add(sea);
}
