import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { LAYER } from '../gfx/shadows';
const { attribute, varying, vec3, float, select, mix } = TSL as any;
/** What falls off in a crash: bits of painted plastic, black trim and lamp glass. They fly, tumble, come to lie on the road and stay there until their place is needed. One draw call, none before the first crash */
const MAX = 72; interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; ax: THREE.Vector3; w: number; s: THREE.Vector3; floor: number; still: boolean }
let mesh: THREE.InstancedMesh | null = null, tint: THREE.InstancedBufferAttribute, ctx: Ctx; const bits: (Bit | null)[] = Array(MAX).fill(null); let next = 0, moving = 0; const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), FLAT = new THREE.Quaternion();
function make(c: Ctx) {
  // a snapped plate: five corners, kinked in the middle, both sides
  const c5 = [[-.5, 0, -.3], [-.1, .10, -.5], [.55, .02, -.12], [.18, .13, .42], [-.42, .03, .30]], g = new THREE.BufferGeometry(), p: number[] = []; for (const [a, b, d] of [[0, 3, 1], [1, 3, 2], [0, 4, 3]]) p.push(...c5[a], ...c5[b], ...c5[d]); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('tone', tint);
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), t = varying(attribute('tone', 'vec4')); m.colorNode = t.rgb; m.roughnessNode = select(t.w.greaterThan(.5), float(.08), float(.34)); m.metalnessNode = float(0); m.name = 'car.debris'; void vec3; void mix; mesh = new THREE.InstancedMesh(g, m, MAX); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.layers.set(LAYER.main); mesh.userData.noReflect = true; mesh.name = 'car.debris'; mesh.count = MAX; for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); c.scene.add(mesh);
}
/** a blow of v m/s at (x, y, z), pushing the car along (dx, dz); floor = the road; col = the paint; glass = a lamp broke */
export function scatter(c: Ctx, x: number, y: number, z: number, floor: number, dx: number, dz: number, v: number, col: THREE.Color, glass: boolean) {
  if (!mesh) make(c); ctx = c; const n = Math.min(20, Math.round((v - 5) * .9) + (glass ? 9 : 0)), T = tint.array as Float32Array; for (let i = 0; i < n; i++) { const k = next; next = (next + 1) % MAX; const g = glass && i < 9, black = !g && Math.random() < .5, big = g ? .012 + Math.random() * .03 : .03 + Math.random() ** 2 * .15, a = Math.random() * 6.283, sp = .6 + Math.random() * (1.2 + v * .16), b: Bit = { x: x + (Math.random() - .5) * .7, y: y + (Math.random() - .6) * .3, z: z + (Math.random() - .5) * .7, vx: Math.cos(a) * sp + dx * v * .12, vy: .8 + Math.random() * 2.2, vz: Math.sin(a) * sp + dz * v * .12, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(a, a * 3, a * 7)), ax: new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(), w: 6 + Math.random() * 16, s: new THREE.Vector3(big, big * (g ? .4 : .8), big * (.45 + Math.random() * .7)), floor, still: false };
    bits[k] = b; if (g) T.set([.55, .57, .58, 1], k * 4); else if (black) T.set([.018, .018, .02, 0], k * 4); else T.set([col.r * .9, col.g * .9, col.b * .9, 0], k * 4); } tint.needsUpdate = true; moving = 1;
}
/** once a frame */
export function settle(dt: number) {
  if (!moving || !mesh) return; moving = 0; for (let i = 0; i < MAX; i++) { const b = bits[i]; if (!b || b.still) continue; moving++; b.vy -= 9.81 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.q.premultiply(Q.setFromAxisAngle(b.ax, b.w * dt)); const lie = b.floor + b.s.x * .04 + .004;
    if (b.y < lie && b.vy < 0) { if (b.floor === b.floor) { const g = ctx.ground.at(b.x, b.z, b.floor + .3); if (g && Math.abs(g.y - b.floor) < .6) b.floor = g.y; } b.y = b.floor + b.s.x * .04 + .004; b.vy *= -.28; b.vx *= .55; b.vz *= .55; b.w *= .5; V.set(0, 1, 0).applyQuaternion(b.q); FLAT.setFromUnitVectors(V, new THREE.Vector3(0, V.y < 0 ? -1 : 1, 0)); b.q.premultiply(FLAT); if (Math.abs(b.vy) < .35) b.still = true; }
    mesh.setMatrixAt(i, M.compose(V.set(b.x, b.y, b.z), b.q, b.s)); } mesh.instanceMatrix.needsUpdate = true;
}
