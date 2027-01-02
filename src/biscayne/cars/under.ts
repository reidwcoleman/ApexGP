import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Many } from './fleet';
import { LAYER } from '../gfx/shadows';
const { Fn, attribute, cos, positionGeometry, sin, varying, vec3, abs, exp, float, length, max, min, smoothstep, vec2 } = TSL as any;
/** How dark the road is under a car, 0..1: the sky does not get there. No shadow map shows it (it is not the sun's shadow: it is there in the shade of a house, in rain and at night too), and the shade worked out from the picture is too faint and too soft for the last hand's breadth. Without it cars float.
 *  p = place on the road in the car's frame (x across, z ahead, metres); half = half width and half length of the body; ahead = middle of the body before the origin;
 *  axle = half the wheelbase; track = half the track (front, rear); tyre = half width of the tyre (front, rear); clear = height of the sill over the road */
export const underCar = Fn(([p, half, ahead, axle, track, tyre, clear]: any) => {
  const b = vec2(p.x, p.y.sub(ahead)), q = abs(b).sub(half.sub(.30)), d = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(.30); // to the outline (a box with round corners), < 0 = under the car
  const under = smoothstep(clear.mul(.9), clear.mul(-2.2), d).mul(.70), round = exp(d.max(0).div(clear.mul(-1.6))).mul(.15); // under the floor, and what the side of the car takes from the road beside it
  const f = p.y.greaterThan(0), T = f.select(track.x, track.y), W = f.select(tyre.x, tyre.y), w = vec2(abs(p.x).sub(T).abs(), abs(abs(p.y).sub(axle))), t = length(vec2(max(w.x.sub(W.mul(.82)), 0).div(.045), max(w.y.sub(.055), 0).div(.12))); // the flat of the tyre and the wedge before and behind it
  return max(under.add(round), smoothstep(1.5, .0, t).mul(.96)).min(.96); });
/** a sheet on the road that carries it, for one car. `up` is its height over the car's origin, `on` 0..1 */
export function underSheet(s: { half: [number, number]; ahead: number; axle: number; track: [number, number]; tyre: [number, number]; clear?: number }, on: any) {
  const w = s.half[0] * 2 + .9, l = s.half[1] * 2 + .9, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x000000 }), P = varying(positionGeometry.xz), edge = max(abs(P.x).div(w / 2), abs(P.y.sub(s.ahead)).div(l / 2));
  m.opacityNode = underCar(P, vec2(...s.half), float(s.ahead), float(s.axle), vec2(...s.track), vec2(...s.tyre), float(s.clear ?? .12)).mul(smoothstep(1, .8, edge)).mul(on) as any; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.lights = false; m.name = 'car.under';
  const x = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, 0, s.ahead), m); x.name = 'under'; x.renderOrder = 1; x.userData.noReflect = true; return x;
}
/** the same for all other cars near the eye: one draw. Reads the fleet's own rows (x y z yaw, pitch roll ...), so nothing in fleet.ts knows of it */
export class UnderMany {
  private at: THREE.InstancedBufferAttribute[]; private g = new THREE.InstancedBufferGeometry(); mesh: THREE.Mesh;
  constructor(private f: Many, into: THREE.Object3D, private cap = 72, private far = 75) {
    const q = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); for (const [n, a] of Object.entries(q.attributes)) this.g.setAttribute(n, a); this.g.setIndex(q.index); this.at = [0, 1, 2, 3].map((i) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('u' + i, a); return a; }); this.g.instanceCount = 0;
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => attribute('u' + i, 'vec4') as any), p = positionGeometry, x = p.x.mul(c.x.add(.45)), z = p.z.mul(c.y.add(.45)).add(c.z), S = sin(a.w), C = cos(a.w), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x000000 }), P = varying(vec2(x, z)), C_ = varying(c), D_ = varying(d), k = varying(b.z), edge = varying(vec2(p.x, p.z));
    m.positionNode = vec3(a.x.add(x.mul(C)).add(z.mul(S)), a.y.add(.010).sub(z.mul(b.x)).add(x.mul(b.y)), a.z.sub(x.mul(S)).add(z.mul(C))); m.opacityNode = underCar(P, C_.xy, C_.z, C_.w, D_.xy, D_.zw, varying(b.w)).mul(smoothstep(1, .8, max(abs(edge.x), abs(edge.y)))).mul(k) as any; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.lights = false; m.name = 'car.under.all';
    const o = this.mesh = new THREE.Mesh(this.g, m); o.name = 'fleet.under'; o.frustumCulled = false; o.renderOrder = 1; o.userData.noReflect = true; o.layers.set(LAYER.main); into.add(o);
  }
  update(eye: THREE.Vector3, ahead: THREE.Vector3) {
    if (!this.f.solid) { this.mesh.visible = false; return; } /* (no shade under cars whose program is still being built) */ const D = this.f.data, R = D.length / 1024 /* (numbers per car: CAP in fleet.ts) */, [A, B, C, E] = this.at.map((a) => a.array as Float32Array); let n = 0;
    for (const k of this.f.cars) { if (!k || n >= this.cap) continue; const o = k.i * R, x = D[o] - eye.x, z = D[o + 2] - eye.z, d = Math.hypot(x, z); if (d > this.far || (d > 9 && x * ahead.x + z * ahead.z < 0)) continue; const s = k.spec; if (s.engine === 'bike') continue; const i = n++ * 4, y = Math.abs(D[o + 1] - eye.y) > 60 ? 0 : 1;
      A[i] = D[o]; A[i + 1] = D[o + 1]; A[i + 2] = D[o + 2]; A[i + 3] = D[o + 3]; B[i] = Math.sin(D[o + 4]); B[i + 1] = Math.sin(D[o + 5]); B[i + 2] = y * Math.min(1, (this.far - d) / 15) * Math.max(0, 1 - 2 * Math.max(0, Math.abs(D[o + 5]) - .3)); B[i + 3] = Math.max(.15, s.wheelR[0] * .5);
      C[i] = Math.max(s.track[0] + s.tyreW[0], s.track[1] + s.tyreW[1]) / 2; C[i + 1] = s.length / 2 - .06; C[i + 2] = s.ahead; C[i + 3] = s.wheelbase / 2; E[i] = s.track[0] / 2; E[i + 1] = s.track[1] / 2; E[i + 2] = s.tyreW[0] / 2; E[i + 3] = s.tyreW[1] / 2; }
    this.g.instanceCount = n; this.mesh.visible = n > 0; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = n > 0; }
  }
}
