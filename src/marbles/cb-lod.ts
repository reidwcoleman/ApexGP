import * as THREE from 'three';

/**
 * Chromebook mode: the pieces of a course far from the camera aren't drawn (nor cast shadows). A long race
 * is 400-odd meshes, and a Chromebook's processor pays for each one it draws; at 110 m an obstacle is a
 * few pixels. They're taken out by render layer, not `visible`, which the courses use for their own
 * things (a rocket's jet, a crumbling tile) and which this mustn't fight. Big pieces (the floor of an
 * arena, a backdrop) always stay.
 */
const OFF = 5;
interface Item {
  o: THREE.Object3D;
  /** its bounds' centre, from its own origin (it may move: obstacles swing and slide about their spot) */
  off: THREE.Vector3;
  r: number;
  far: boolean;
}

export class FarCull {
  private items: Item[] = [];
  private tick = 0;
  private readonly v = new THREE.Vector3();

  constructor(
    group: THREE.Object3D,
    readonly reach = 110,
  ) {
    group.updateMatrixWorld(true);
    const box = new THREE.Box3(), s = new THREE.Sphere(), at = new THREE.Vector3();
    for (const o of group.children) {
      box.setFromObject(o);
      if (box.isEmpty()) continue;
      box.getBoundingSphere(s);
      if (s.radius > reach * 0.5) continue;
      o.getWorldPosition(at);
      this.items.push({ o, off: s.center.clone().sub(at), r: s.radius, far: false });
    }
  }

  /** every few frames: what's out of reach of the camera goes, what's come back into it returns; `all`: everything drawn */
  update(cam: THREE.Vector3, all = false) {
    if (!all && this.tick++ % 6) return;
    const v = this.v;
    for (const it of this.items) {
      const e = it.o.matrixWorld.elements;
      v.set(e[12], e[13], e[14]).add(it.off);
      const far = !all && v.distanceTo(cam) - it.r > this.reach;
      if (far === it.far) continue;
      it.far = far;
      it.o.traverse((x) => x.layers.set(far ? OFF : 0));
    }
  }

  dispose() {
    this.update(this.v, true);
    this.items = [];
  }
}
