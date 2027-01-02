import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import { ROOT } from '../bx';
import { LAYER } from '../gfx/shadows';
/** Boats under way: a handful around the player, on rounds that maps.py laid through open water (boats.json). The hulls are those of the props (blender/props/boats.py); a boat that is left behind takes over a place ahead */
const KINDS = [['boat_console', 3, 8.6, 2.6, [9, 13]], ['boat_bow', 2, 6.6, 2.4, [8, 12]], ['yacht_m', 2, 22, 5.6, [5, 8]]] as [string, number, number, number, [number, number]][], ROW = 12, NEAR = 170, FAR = 1500;
const HULL = [[.9, .905, .905], [.86, .87, .88], [.007, .017, .047], [.21, .012, .012], [.005, .044, .061]];
interface Boat { id: number; k: number; row: number; loop: number; s: number; dir: number; v: number; off: number; x: number; z: number; far: boolean; seed: number }
export class Boats {
  private loops: Float32Array[] = []; private boats: Boat[] = []; private meshes: { m: THREE.Mesh; b: THREE.InstancedInterleavedBuffer }[] = []; private up = false;
  constructor(private c: Ctx, private height: (x: number, z: number) => number, private wake: (id: number, x: number, z: number, dx: number, dz: number, w: number, v: number) => void) { fetch(ROOT + 'ground/boats.json').then((r) => r.json()).then((j) => { this.loops = j.loops.map((l: number[]) => Float32Array.from(l)); }).catch(() => {}); }
  /** the props come later than the water: made when their hulls are there */
  private make() { const P = this.c.sys.props?.placer; if (!P?.kinds?.size) return; /* (their models are asked for now, with all others they come when one is near) */ { let all = true; for (const [n] of KINDS) { const k = P.kind(n); if (k && !k.levels.length) { all = false; this.c.sys.props.stream?.want(k); } } if (!all) return; } this.up = true; let id = 0;
    for (const [i, [name, n]] of KINDS.entries()) { const K = P.kinds.get(name) ?? P.kind(name), lod = K?.model?.lods, L = lod?.[1] ?? lod?.[0]; if (!L) { this.meshes.push(null as any); continue; }
      const g = new THREE.InstancedBufferGeometry(), src = L.geo as THREE.BufferGeometry; g.setIndex(src.index); for (const a in src.attributes) if (!/^i[AQC]$/.test(a)) g.setAttribute(a, src.attributes[a]); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * ROW), ROW, 1); b.setUsage(THREE.DynamicDrawUsage); ['iA', 'iQ', 'iC'].forEach((a, q) => g.setAttribute(a, new THREE.InterleavedBufferAttribute(b, 4, q * 4))); g.instanceCount = n;
      const m = new THREE.Mesh(g, K.levels[0].mesh.material); m.userData.fade = new THREE.Vector4(-2, -1, 1e5, 1.1e5); m.userData.bob = .004; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = 10; m.layers.set(LAYER.main); m.name = 'boats ' + name; this.c.scene.add(m); this.meshes.push({ m, b });
      for (let q = 0; q < n; q++) this.boats.push({ id: 9000 + id++, k: i, row: q, loop: -1, s: 0, dir: 1, v: 8, off: 0, x: 1e9, z: 1e9, far: true, seed: Math.random() }); } }
  private at(l: Float32Array, s: number, o: number[]) { const n = l.length / 2, u = ((s / 24) % n + n) % n, i = Math.floor(u), f = u - i, a = i * 2, b = ((i + 1) % n) * 2; o[0] = l[a] + (l[b] - l[a]) * f; o[1] = l[a + 1] + (l[b + 1] - l[a + 1]) * f; }
  private place(b: Boat, first: boolean) { const F = this.c.focus; for (let t = 0; t < 24; t++) { const i = Math.floor(Math.random() * this.loops.length), l = this.loops[i], k = Math.floor(Math.random() * l.length / 2), d = Math.hypot(l[k * 2] - F.x, l[k * 2 + 1] - F.z); if (d > FAR * .92 || d < (first ? NEAR : FAR * .5)) continue; const [lo, hi] = KINDS[b.k][4]; b.loop = i; b.s = k * 24; b.dir = Math.random() < .5 ? -1 : 1; b.v = lo + Math.random() * (hi - lo); b.off = (Math.random() - .5) * 16; b.far = false; return; } b.loop = -1; }
  private p = [0, 0]; private q = [0, 0]; private e = new THREE.Euler(0, 0, 0, 'YXZ'); private u = new THREE.Quaternion();
  update(dt: number) {
    if (!this.up) { if (this.loops.length) this.make(); return; } const F = this.c.focus;
    for (const b of this.boats) { const M = this.meshes[b.k], A = M.b.array as Float32Array, o = b.row * ROW; if (b.loop < 0) { this.place(b, b.x > 1e8); if (b.loop < 0) { A[o + 1] = -60; continue; } }
      b.s += b.dir * b.v * dt; const l = this.loops[b.loop], p = this.p, q = this.q; this.at(l, b.s, p); this.at(l, b.s + b.dir * 9, q); let dx = q[0] - p[0], dz = q[1] - p[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const x = p[0] - dz * b.off * b.dir, z = p[1] + dx * b.off * b.dir; b.x = x; b.z = z; const d = Math.hypot(x - F.x, z - F.z); if (d > FAR) { b.loop = -1; A[o + 1] = -60; continue; }
      const len = KINDS[b.k][2], h = this.height(x, z), h1 = this.height(x + dx * len * .4, z + dz * len * .4), plane = b.k < 2 ? .055 : .012; this.e.set(-(Math.atan2(h1 - h, len * .4) * .6 + plane), Math.atan2(dx, dz), Math.sin(b.s * .11 + b.seed * 9) * .02); this.u.setFromEuler(this.e); const c = HULL[Math.floor(b.seed * HULL.length)]; A[o] = x; A[o + 1] = h * .6 + (b.k < 2 ? .06 : 0); A[o + 2] = z; A[o + 3] = 1; A[o + 4] = this.u.x; A[o + 5] = this.u.y; A[o + 6] = this.u.z; A[o + 7] = this.u.w; A[o + 8] = c[0]; A[o + 9] = c[1]; A[o + 10] = c[2]; A[o + 11] = b.seed;
      this.wake(b.id, x - dx * len * .32, z - dz * len * .32, dx, dz, KINDS[b.k][3], b.v); }
    for (const M of this.meshes) if (M) M.b.needsUpdate = true;
  }
  get count() { return this.boats.filter((b) => b.loop >= 0).length; }
}
