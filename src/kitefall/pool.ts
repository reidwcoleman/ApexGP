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
  /** worn instead by anything going up or knocked about (its tint's fourth number isn't 1) */
  alt?: THREE.Material;
  shadow?: boolean;
}
/** the same shape under another name: its own list of who's wearing what, but one copy of its points between them all */
function share(o: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(o.attributes)) g.setAttribute(k, o.attributes[k]);
  g.setIndex(o.index);
  g.drawRange = { ...o.drawRange };
  g.userData = o.userData;
  g.boundingSphere = o.boundingSphere;
  return g;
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
          const g = share(l.geo);
          g.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
          const m = new THREE.InstancedMesh(g, l.mat as THREE.Material, cap);
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          m.frustumCulled = false;
          m.castShadow = !!l.shadow;
          Pool.stand(m);
          m.receiveShadow = true;
          m.count = 0;
          this.scene.add(m);
          return m;
        }),
      );
  }
  /** a shape that carries a plainer one behind it (world.ts, shaded) is drawn as itself and throws the plain one's shadow */
  private static stand(m: THREE.InstancedMesh) {
    const s = m.geometry.userData.shadow as [number, number] | undefined, g = m.geometry;
    if (!s) return;
    m.onBeforeShadow = () => g.setDrawRange(s[0], s[1]);
    m.onAfterShadow = () => g.setDrawRange(0, s[0]);
  }
  add(m: THREE.Matrix4, r: number, tint: [number, number, number, number] = [1, 1, 1, 1]): Inst {
    const e = m.elements, i: Inst = { x: e[12], y: e[13], z: e[14], r, m: new Float32Array(e), tint, on: true };
    this.items.push(i);
    this.twin?.items.push(i);
    this.dirty = true;
    return i;
  }
  remove(i: Inst) {
    this.dirty = true;
    i.on = false;
    const k = this.items.indexOf(i);
    if (k >= 0) {
      this.items[k] = this.items[this.items.length - 1];
      this.items.pop();
    }
    if (this.twin) { const l = this.twin.items, t = l.indexOf(i); if (t >= 0) (l[t] = l[l.length - 1]), l.pop(); }
  }
  /** something in here was added, taken away or marked since it was last laid out */
  private _dirty = true;
  get dirty() { return this._dirty; }
  set dirty(v: boolean) { this._dirty = v; if (v && this.twin) this.twin._dirty = true; }
  /** where these are drawn once they're too far off for their differences to show: one shape for many pools, from `from` metres out */
  twin: Pool | null = null;
  from = 0;
  private odd: (THREE.InstancedMesh[] | null)[] = [];
  private oddCap = 48;
  private oddly(b: number): THREE.InstancedMesh[] {
    return (this.odd[b] ??= this.lods[b].map((l) => {
      const g = share(l.geo);
      g.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(this.oddCap * 4), 4).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.InstancedMesh(g, (l.alt ?? l.mat) as THREE.Material, this.oddCap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = !!l.shadow;
      Pool.stand(m);
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    }));
  }
  update(cam: THREE.Vector3, planes: THREE.Plane[], scale: number, shadowR: number) {
    this._dirty = false;
    if (this.items.length > this.cap) this.grow(Math.ceil(this.items.length * 1.5));
    const L = this.lods, M = this.meshes, n = new Array(L.length).fill(0), o = new Array(L.length).fill(0), split = !!L[0][0].alt;
    const far = L.map((l) => (l[0].far * scale) ** 2), end = far[far.length - 1], start = this.from ? (this.from * scale - 0.5) ** 2 : -1;
    for (const it of this.items) {
      const dx = it.x - cam.x, dy = it.y - cam.y, dz = it.z - cam.z, d = dx * dx + dy * dy + dz * dz;
      if (d > end || d < start) continue;
      if (d > (shadowR + it.r) ** 2) {
        let out = false;
        for (const p of planes) if (p.normal.x * it.x + p.normal.y * it.y + p.normal.z * it.z + p.constant < -it.r) { out = true; break; }
        if (out) continue;
      }
      let b = 0;
      while (d > far[b]) b++;
      const strange = split && it.tint[3] !== 1 && o[b] < this.oddCap, k = strange ? o[b]++ : n[b]++;
      for (const m of strange ? this.oddly(b) : M[b]) {
        (m.instanceMatrix.array as Float32Array).set(it.m, k * 16);
        (m.geometry.attributes.iTint.array as Float32Array).set(it.tint, k * 4);
      }
    }
    const lay = (ms: THREE.InstancedMesh[], c: number) => {
      for (const m of ms) {
        m.count = c;
        m.visible = c > 0;
        if (!c) continue;
        const a = m.geometry.attributes.iTint as THREE.InstancedBufferAttribute;
        m.instanceMatrix.clearUpdateRanges();
        a.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0, c * 16);
        a.addUpdateRange(0, c * 4);
        m.instanceMatrix.needsUpdate = a.needsUpdate = true;
      }
    };
    M.forEach((ms, b) => lay(ms, n[b]));
    if (split) this.odd.forEach((ms, b) => ms && lay(ms, o[b]));
  }
}
