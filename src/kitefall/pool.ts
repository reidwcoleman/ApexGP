import * as THREE from 'three';

/**
 * Instances sorted every few frames: near ones (any side, for their shadows) and those ahead go into
 * the detailed mesh or the plain one by distance; the rest cost nothing.
 */
export interface Inst {
  x: number; y: number; z: number; r: number;
  m: Float32Array;
  tint: [number, number, number, number];
  on: boolean;
}
export interface Lod {
  geo: THREE.BufferGeometry;
  mat: THREE.Material | THREE.Material[];
  /** used out to here */
  far: number;
  shadow?: boolean;
}
export class Pool {
  readonly items: Inst[] = [];
  readonly meshes: THREE.InstancedMesh[][] = [];
  private cap = 0;
  private lods: Lod[][];
  private scene: THREE.Object3D;
  /** lods: for each distance band, the meshes drawn (trunk, leaves…) */
  constructor(scene: THREE.Object3D, lods: Lod[][], cap: number) {
    this.scene = scene;
    this.lods = lods;
    this.grow(cap);
  }
  private grow(cap: number) {
    this.cap = cap;
    for (const L of this.meshes) for (const m of L) m.removeFromParent(), m.dispose();
    this.meshes.length = 0;
    for (const L of this.lods)
      this.meshes.push(
        L.map((l) => {
          const g = l.geo.clone();
          g.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
          const m = new THREE.InstancedMesh(g, l.mat as THREE.Material, cap);
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          m.frustumCulled = false;
          m.castShadow = !!l.shadow;
          m.receiveShadow = true;
          m.count = 0;
          this.scene.add(m);
          return m;
        }),
      );
  }
  add(m: THREE.Matrix4, r: number, tint: [number, number, number, number] = [1, 1, 1, 1]): Inst {
    const e = m.elements, i: Inst = { x: e[12], y: e[13], z: e[14], r, m: new Float32Array(e), tint, on: true };
    this.items.push(i);
    return i;
  }
  remove(i: Inst) {
    i.on = false;
    const k = this.items.indexOf(i);
    if (k >= 0) {
      this.items[k] = this.items[this.items.length - 1];
      this.items.pop();
    }
  }
  update(cam: THREE.Vector3, planes: THREE.Plane[], scale: number, shadowR: number) {
    if (this.items.length > this.cap) this.grow(Math.ceil(this.items.length * 1.5));
    const L = this.lods, M = this.meshes, n = new Array(L.length).fill(0);
    const far = L.map((l) => (l[0].far * scale) ** 2), end = far[far.length - 1];
    for (const it of this.items) {
      const dx = it.x - cam.x, dy = it.y - cam.y, dz = it.z - cam.z, d = dx * dx + dy * dy + dz * dz;
      if (d > end) continue;
      if (d > (shadowR + it.r) ** 2) {
        let out = false;
        for (const p of planes) if (p.normal.x * it.x + p.normal.y * it.y + p.normal.z * it.z + p.constant < -it.r) { out = true; break; }
        if (out) continue;
      }
      let b = 0;
      while (d > far[b]) b++;
      const k = n[b]++;
      for (const m of M[b]) {
        (m.instanceMatrix.array as Float32Array).set(it.m, k * 16);
        (m.geometry.attributes.iTint.array as Float32Array).set(it.tint, k * 4);
      }
    }
    M.forEach((ms, b) => {
      for (const m of ms) {
        m.count = n[b];
        m.visible = n[b] > 0;
        if (!n[b]) continue;
        const a = m.geometry.attributes.iTint as THREE.InstancedBufferAttribute;
        m.instanceMatrix.clearUpdateRanges();
        a.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0, n[b] * 16);
        a.addUpdateRange(0, n[b] * 4);
        m.instanceMatrix.needsUpdate = a.needsUpdate = true;
      }
    });
  }
}
