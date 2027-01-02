import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';

/**
 * A demolished car coming apart: panels in its own colours and its four wheels thrown out of the blast, tumbling,
 * bouncing off the floor and the walls, and gone in a couple of seconds. Two draws for all of them, and none at all
 * while nothing's flying.
 */
const PANELS = 72, TYRES = 12, LIFE = 2.3;
interface Bit { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: THREE.Vector3; t: number; r: number }

export class Wreck {
  readonly group = new THREE.Group();
  private bits: Bit[][] = [[], []];
  private at = [0, 0];
  private ims: THREE.InstancedMesh[];
  private live = false;
  constructor() {
    const lean = chromebook();
    const mat = (rough: number, metal: number) => (lean ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal }));
    // (a panel: a plate with a fold in it)
    const plate = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1), a = plate.attributes.position;
    for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i)) < 0.01) a.setZ(i, a.getZ(i) + 1.6);
    plate.computeVertexNormals();
    const tyre = new THREE.CylinderGeometry(1, 1, 1, lean ? 10 : 20);
    this.ims = [new THREE.InstancedMesh(plate, mat(0.5, 0.05), PANELS), new THREE.InstancedMesh(tyre, mat(0.85, 0), TYRES)];
    for (const im of this.ims) {
      im.frustumCulled = false;
      im.castShadow = !lean;
      im.count = 0;
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      this.group.add(im);
    }
  }
  /** a car gone up at (x, y, z), carried along at `vel` */
  burst(x: number, y: number, z: number, vel: { x: number; y: number; z: number }, main: THREE.Color, accent: THREE.Color): void {
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const dark = new THREE.Color(0x15161a), lean = chromebook();
    const put = (k: number, s: THREE.Vector3, c: THREE.Color, r: number) => {
      const max = k ? TYRES : PANELS, i = this.at[k]++ % max, a = rnd(0, Math.PI * 2), out = rnd(350, 1250);
      this.bits[k][i] = {
        p: new THREE.Vector3(x + rnd(-45, 45), y + rnd(-30, 30), Math.max(20, z) + rnd(0, 30)),
        v: new THREE.Vector3(Math.cos(a) * out + vel.x * 0.45, Math.sin(a) * out + vel.y * 0.45, rnd(350, 1150) + vel.z * 0.3),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))),
        w: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(6, 19)),
        s, t: rnd(0, 0.35), r,
      };
      this.ims[k].setColorAt(i, c);
      this.ims[k].instanceColor!.needsUpdate = true;
    };
    for (let i = 0; i < (lean ? 14 : 24); i++) put(0, new THREE.Vector3(rnd(18, 46), rnd(14, 32), rnd(1.2, 2.4)), i % 4 === 0 ? dark : i % 5 === 0 ? accent : main, 5);
    for (let i = 0; i < 4; i++) put(1, new THREE.Vector3(14, 11, 14), dark, 13);
    this.live = true;
  }
  update(dt: number): void {
    if (!this.live) return;
    this.live = false;
    const M = new THREE.Matrix4(), dq = new THREE.Quaternion(), ax = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let k = 0; k < 2; k++) {
      const im = this.ims[k], B = this.bits[k];
      let any = false;
      for (let i = 0; i < B.length; i++) {
        const b = B[i];
        b.t += dt;
        const left = LIFE - b.t;
        if (left > 0) {
          any = true;
          b.v.z -= 1400 * dt;
          b.p.addScaledVector(b.v, dt);
          if (b.p.z < b.r && b.v.z < 0) {
            b.p.z = b.r;
            b.v.z *= k ? -0.52 : -0.36;
            b.v.x *= 0.72;
            b.v.y *= 0.72;
            b.w.multiplyScalar(0.6);
          }
          if (Math.abs(b.p.x) > 4060) b.v.x = -Math.sign(b.p.x) * Math.abs(b.v.x) * 0.5;
          if (Math.abs(b.p.y) > 5080) b.v.y = -Math.sign(b.p.y) * Math.abs(b.v.y) * 0.5;
          const a = b.w.length() * dt;
          if (a > 1e-5) b.q.premultiply(dq.setFromAxisAngle(ax.copy(b.w).normalize(), a));
        }
        // (shrunk away at the last, not blinked out)
        M.compose(b.p, b.q, sc.copy(b.s).multiplyScalar(Math.max(0, Math.min(1, left / 0.35))));
        im.setMatrixAt(i, M);
      }
      im.count = any ? B.length : 0;
      im.instanceMatrix.needsUpdate = any;
      if (!any) {
        B.length = 0;
        this.at[k] = 0;
      }
      this.live ||= any;
    }
  }
}
