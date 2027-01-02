import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { KIND } from '../ctx';
import { U } from '../uniforms';
import { LAYER } from '../gfx/shadows';
import type { Kit } from './kit';
import { skidMat } from './mats';
const { attribute, smoothstep } = TSL as any;
/** Strips that sliding or rolling wheels leave: one ring of quads for the whole world, the oldest are overwritten */
const N = 5000, STEP = .28, LIFE = 100;
interface Trail { x: number; y: number; z: number; lx: number; lz: number; rx: number; rz: number; s: number; run: number; sand: boolean; asked: number }
export class Skids {
  private pos = new Float32Array(N * 12); private info = new Float32Array(N * 16); private born = new Float32Array(N * 4).fill(-1e6); private at = 0; private trails = new Map<number, Trail>(); private geo = new THREE.BufferGeometry(); private mesh: THREE.Mesh; private from = N; private to = -1; count = 0;
  constructor(private c: Ctx, kit: Kit, parent: THREE.Object3D) {
    const I = new Uint32Array(N * 6); for (let i = 0; i < N; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('skid', new THREE.BufferAttribute(this.info, 4)); this.geo.setAttribute('born', new THREE.BufferAttribute(this.born, 1)); this.geo.setIndex(new THREE.BufferAttribute(I, 1)); this.geo.setDrawRange(0, 0);
    const m = skidMat(kit); (m as any).opacityNode = (m as any).opacityNode.mul(smoothstep(LIFE, LIFE * .7, U.time.sub(attribute('born', 'float')))); m.side = THREE.DoubleSide; this.mesh = new THREE.Mesh(this.geo, m); this.mesh.name = 'skid marks'; this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.main); this.mesh.receiveShadow = true; this.mesh.renderOrder = 3; parent.add(this.mesh);
  }
  add(id: number, x: number, y: number, z: number, dx: number, dz: number, width: number, strength: number) {
    const o = this.trails.get(id); if (strength < .03) { if (o) this.trails.delete(id); return; } const L = Math.hypot(dx, dz) || 1, nx = -dz / L * width / 2, nz = dx / L * width / 2;
    if (!o || Math.hypot(x - o.x, z - o.z) > 4) { this.trails.set(id, { x, y, z, lx: x - nx, lz: z - nz, rx: x + nx, rz: z + nz, s: strength, run: 0, sand: this.sandy(x, y, z), asked: 0 }); return; }
    const d = Math.hypot(x - o.x, z - o.z); if (d < STEP) return; if ((o.asked += d) > 1.2) { o.asked = 0; o.sand = this.sandy(x, y, z); }
    // across the way it really went, so that the strip of a sideways slide is as broad as the tyre is long
    const q = this.at, p = q * 12, i = q * 16, up = .013, now = U.time.value as number, s = strength; this.pos.set([o.lx, o.y + up, o.lz, o.rx, o.y + up, o.rz, x - nx, y + up, z - nz, x + nx, y + up, z + nz], p); const k = o.sand ? 1 : 0; this.info.set([o.s, -1, o.run, k, o.s, 1, o.run, k, s, -1, o.run + d, k, s, 1, o.run + d, k], i); this.born.fill(now, q * 4, q * 4 + 4);
    o.x = x; o.y = y; o.z = z; o.lx = x - nx; o.lz = z - nz; o.rx = x + nx; o.rz = z + nz; o.s = s; o.run += d; this.from = Math.min(this.from, q); this.to = Math.max(this.to, q); this.at = (q + 1) % N; this.count = Math.min(N, this.count + 1); if (this.at === 0) this.flush();
  }
  private sandy(x: number, y: number, z: number) { const k = this.c.ground.at(x, z, y)?.kind; return k === KIND.sand || k === KIND.wetsand || k === KIND.dirt || k === KIND.grass; }
  private flush() { if (this.to < this.from) return; const n = this.to - this.from + 1; for (const [a, s] of [['position', 12], ['skid', 16], ['born', 4]] as const) { const b = this.geo.getAttribute(a) as THREE.BufferAttribute; b.clearUpdateRanges(); b.addUpdateRange(this.from * s, n * s); b.needsUpdate = true; } this.from = N; this.to = -1; this.geo.setDrawRange(0, this.count * 6); }
  update(_dt: number) { this.flush(); this.mesh.visible = this.count > 0; }
}
