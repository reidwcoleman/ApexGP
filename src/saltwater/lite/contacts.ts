import * as THREE from 'three';
import { contactGeo, contactMat } from '../entities/vehicle';

/** the soft dark under every car and person near you, in one draw */
export class Contacts {
  private static N = 96;
  readonly mesh = new THREE.InstancedMesh(contactGeo(), contactMat(), Contacts.N);
  private n = 0;
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  start() {
    this.n = 0;
  }
  add(x: number, y: number, z: number, yaw: number, w: number, l: number) {
    if (this.n >= Contacts.N) return;
    const a = this.mesh.instanceMatrix.array as Float32Array, o = this.n++ * 16, c = Math.cos(yaw), s = Math.sin(yaw);
    a[o] = c * w; a[o + 1] = 0; a[o + 2] = -s * w; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = s * l; a[o + 9] = 0; a[o + 10] = c * l; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }
  done() {
    this.mesh.count = this.n;
    const im = this.mesh.instanceMatrix;
    im.clearUpdateRanges();
    im.addUpdateRange(0, this.n * 16);
    im.needsUpdate = true;
  }
}
