import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
/** What boats leave on the water: a band of churned foam that spreads and thins, with the two long waves of a bow on its sides */
type N = any; const { attribute, clamp, exp, max, positionLocal, smoothstep, texture, varying, vec3, vec4, cameraViewMatrix, normalize } = TSL as any;
const ROWS = 1400, LIFE = 34, STEP = 1.1;
export class Wakes {
  mesh: THREE.Mesh; count = 0; private a = new Float32Array(ROWS * 2 * 4); private b = new Float32Array(ROWS * 2 * 4); private idx = new Uint32Array(ROWS * 6); private at = 0; private last = new Map<number, { x: number; z: number; row: number; run: number }>(); private dirty = false; private geo = new THREE.BufferGeometry();
  constructor(foam: THREE.Texture, private height: (x: number, z: number) => number) {
    this.b.fill(-1e6); this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3)); this.geo.setAttribute('wa', new THREE.BufferAttribute(this.a, 4)); this.geo.setAttribute('wb', new THREE.BufferAttribute(this.b, 4)); this.geo.setIndex(new THREE.BufferAttribute(this.idx, 1));
    const m = new THREE.MeshStandardNodeMaterial(), wa = attribute('wa', 'vec4') as N, wb = attribute('wb', 'vec4') as N; // wa: x, z, side x, side z (metres, signed); wb: born, strength, run, height
    const age = U.time.sub(wb.x).clamp(0, LIFE) as N, wide = age.mul(2.5).mul(wb.y.mul(.6).add(.4)).add(1) as N; m.positionNode = TSL.Fn((_: any, b: any) => { const p = vec3(wa.x.add(wa.z.mul(wide)), wb.w.add(.05), wa.y.add(wa.w.mul(wide))).add(positionLocal.mul(0)).toVar(); if (b.needsPreviousData()) (TSL as any).positionPrevious.assign(p); return p; })() as any;
    const s = varying(attribute('side', 'float')) as N, ag = varying(age) as N, st = varying(wb.y) as N, wd = varying(wide) as N, P = TSL.positionWorld.xz as N, f = (o: number, k: number): N => (texture(foam) as N).sample(P.div(k).add(o)), across = s.mul(wd) as N; // across: in half widths of the boat
    const core = exp(across.mul(.75).pow2().negate().div(ag.mul(.22).add(1))) as N, lace = max(f(.1, 5.1).r, f(.4, 3.3).g).mul(.75).add(f(0, .9).b.mul(.35)) as N, arm = exp(s.abs().sub(.88).mul(wd).div(ag.mul(.05).add(.35)).pow2().negate()) as N;
    const level = core.mul(exp(ag.mul(-.085))).mul(1.15).add(arm.mul(exp(ag.mul(-.16))).mul(.62)) as N; const foamy = smoothstep(level.oneMinus(), level.oneMinus().add(.5), lace) as N; m.colorNode = vec3(.62, .66, .66).mul(f(.2, 1.7).b.mul(.5).add(.7)); m.roughness = .75; m.opacityNode = clamp(foamy.mul(st).mul(smoothstep(LIFE, LIFE * .6, ag)), 0, .9).mul(smoothstep(1, .95, s.abs())); m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; m.normalNode = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
    const side = new Float32Array(ROWS * 2); for (let i = 0; i < ROWS; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; } this.geo.setAttribute('side', new THREE.BufferAttribute(side, 1)); this.mesh = new THREE.Mesh(this.geo, m); this.mesh.name = 'wakes'; this.mesh.visible = false;
  }
  add(id: number, x: number, z: number, dx: number, dz: number, width: number, speed: number, t: number) {
    const o = this.last.get(id), st = Math.min(1, speed / 9); if (st < .08) { this.last.delete(id); return; } const d = o ? Math.hypot(x - o.x, z - o.z) : 0; if (o && d < STEP) return; const L = Math.hypot(dx, dz) || 1, r = this.at, sx = -dz / L * width / 2, sz = dx / L * width / 2, run = o ? o.run + d : 0, h = this.height(x, z);
    for (let k = 0; k < 2; k++) { const q = (r * 2 + k) * 4, s = k ? 1 : -1; this.a.set([x, z, sx * s, sz * s], q); this.b.set([t, st, run, h], q); }
    this.idx.fill(0, r * 6, r * 6 + 6); const nx = (r + 1) % ROWS; this.idx.fill(0, nx * 6, nx * 6 + 6); if (o && d < 12) { const a = o.row * 2, b = r * 2; this.idx.set([a, b, a + 1, a + 1, b, b + 1], r * 6); } this.last.set(id, { x, z, row: r, run }); this.at = nx; this.count = Math.min(ROWS, this.count + 1); this.dirty = true;
  }
  update(_t: number) { if (!this.dirty) return; this.dirty = false; this.mesh.visible = true; for (const n of ['wa', 'wb']) this.geo.getAttribute(n).needsUpdate = true; this.geo.index!.needsUpdate = true; }
}
