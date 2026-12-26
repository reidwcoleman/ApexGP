import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import { vnoise } from './sim';
/** The live picture behind the title: down from over the sea to the car on Ocean Drive, then slowly round it */
const V = THREE.Vector3, sm = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * t * (t * (t * 6 - 15) + 10); };
export class Title {
  private t = 0; private fly = 7.5; constructor(private c: Ctx, private p: any) {}
  /** short = without the flight (coming back from the garage) */
  start(short = false) { this.t = short ? this.fly : 0; if (short) this.p.cams.cut(); }
  camera(dt: number) {
    this.t += Math.min(dt, .05); const s = this.p.sim, spec = this.p.spec, F = s.F, L = s.L, base = new V(s.x + F[0] * spec.ahead, s.y, s.z + F[2] * spec.ahead), t = Math.max(0, this.t - this.fly), a = .62 + .42 * Math.sin(t * .055), d = 6.7 - .9 * Math.sin(t * .055), h = .82 + .28 * (1 - Math.cos(t * .043)); const at = (az: number, dist: number, up: number) => new V(base.x + (F[0] * Math.cos(az) + L[0] * Math.sin(az)) * dist, base.y + up, base.z + (F[2] * Math.cos(az) + L[2] * Math.sin(az)) * dist);
    const end = at(a, d, h), k = sm(this.t / this.fly), cam = this.c.camera; const from = at(1.15, 230, 92), mid = at(.85, 46, 15), q = 1 - k, pos = from.multiplyScalar(q * q).addScaledVector(mid, 2 * q * k).addScaledVector(end, k * k); pos.x += vnoise(this.t * .5, 1) * .02; pos.y += vnoise(this.t * .6, 9) * .02;
    // the car stands right of the middle: the name is on the left
    const wide = cam.aspect > 1.2 ? 1 : 0, to = base.clone().sub(pos).setY(0).normalize(), aim = base.clone(); aim.y += .62 + .55 * (wide ? 0 : 1) + q * 9; aim.x += to.z * 1.55 * wide * k; aim.z -= to.x * 1.55 * wide * k; cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(aim); const fov = 34 + 16 * q; if (Math.abs(cam.fov - fov) > .01 || cam.near !== .12) { cam.fov = fov; cam.near = .12; cam.updateProjectionMatrix(); }
  }
}
