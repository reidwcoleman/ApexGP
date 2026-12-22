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
  /** the square it was filed under */
  lot?: number;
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
/** a shelf for things that never move: it holds everything, but shows the renderer only what's drawn, so the rest costs nothing at all */
export class Still extends THREE.Group {
  private all = new Set<THREE.Object3D>();
  stale = true;
  add(...o: THREE.Object3D[]): this { for (const m of o) (m.parent = this), this.all.add(m); this.stale = true; return this; }
  remove(...o: THREE.Object3D[]): this { for (const m of o) this.all.delete(m), (m.parent = null); this.stale = true; return this; }
  updateMatrixWorld() { /* (nothing on it moves) */ }
  updateWorldMatrix() { /* (nor does it) */ }
  sift() {
    if (!this.stale) return;
    this.stale = false;
    this.children.length = 0;
    for (const m of this.all) if (m.visible) this.children.push(m);
  }
}
/** what stands in one square of the island: gone past in a single step when it's behind you or too far */
interface Lot { d: number; whole: boolean; x: number; y: number; z: number; r: number; y0: number; y1: number; big: number; items: Inst[] }
const LOT = 96;
export class Pool {
  private lots = new Map<number, Lot>();
  private lotOf(i: Inst) { return Math.floor((i.x + 2048) / LOT) * 4096 + Math.floor((i.z + 2048) / LOT); }
  private enter(i: Inst) {
    const k = (i.lot = this.lotOf(i));
    let l = this.lots.get(k);
    if (!l) this.lots.set(k, (l = { d: 0, whole: false, x: (Math.floor((i.x + 2048) / LOT) + 0.5) * LOT - 2048, y: i.y, z: (Math.floor((i.z + 2048) / LOT) + 0.5) * LOT - 2048, r: 0, y0: i.y, y1: i.y, big: 0, items: [] }));
    l.items.push(i);
    l.y0 = Math.min(l.y0, i.y); l.y1 = Math.max(l.y1, i.y); l.big = Math.max(l.big, i.r);
    l.y = (l.y0 + l.y1) / 2; l.r = Math.hypot(LOT * 0.7072, (l.y1 - l.y0) / 2) + l.big;
    this.size++;
  }
  private leave(i: Inst) {
    const l = this.lots.get(i.lot!), k = l ? l.items.indexOf(i) : -1;
    if (k < 0) return;
    l!.items[k] = l!.items[l!.items.length - 1];
    l!.items.pop();
    this.size--;
  }
  /** it stands somewhere else now: say so, or it's looked for where it was */
  move(i: Inst, x: number, y: number, z: number) {
    if (i.on) this.leave(i), this.twin?.leave(i);
    (i.x = x), (i.y = y), (i.z = z);
    if (i.on) this.enter(i), this.twin?.enter(i);
    this.dirty = true;
  }
  /** put back something taken away */
  back(i: Inst) { i.on = true; this.enter(i); this.twin?.enter(i); this.dirty = true; }
  private size = 0;
  private static seen: Lot[] = [];
  /** a little more than the picture's edge is kept ready (radians), so a glance aside needn't lay everything out again */
  static slack = 0.09;
  /** how far off its last shape is still drawn */
  get reach() { return this.lods[this.lods.length - 1][0].far; }
  /** (while something near is cut away: what's worn in place of what) */
  static wear = new Map<THREE.Material, THREE.Material>();
  dress() { for (const L of [...this.meshes, ...this.odd]) if (L) for (const m of L) { const o = (m.userData.own ??= m.material) as THREE.Material; m.material = Pool.wear.get(o) ?? o; } }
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
          m.visible = false;
          m.userData.own = l.mat;
          m.material = Pool.wear.get(l.mat as THREE.Material) ?? (l.mat as THREE.Material);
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
    this.enter(i);
    this.twin?.enter(i);
    this.dirty = true;
    return i;
  }
  remove(i: Inst) {
    this.dirty = true;
    i.on = false;
    this.leave(i);
    this.twin?.leave(i);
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
    if (this.size > this.cap) this.grow(Math.ceil(this.size * 1.5));
    const L = this.lods, M = this.meshes, n = new Array(L.length).fill(0), o = new Array(L.length).fill(0), split = !!L[0][0].alt;
    const far = L.map((l) => (l[0].far * scale) ** 2), end = far[far.length - 1], start = this.from ? (this.from * scale - 0.5) ** 2 : -1;
    const reach = scale * L[L.length - 1][0].far, inner = this.from ? this.from * scale - 0.5 : 0;
    const seen = Pool.seen;
    seen.length = 0;
    for (const l of this.lots.values()) {
     if (!l.items.length) continue;
     const D = Math.hypot(l.x - cam.x, l.y - cam.y, l.z - cam.z);
     if (D - l.r > reach || D + l.r < inner) continue;
     let whole = true;
     if (D > shadowR + l.r) {
       let out = false;
       for (const p of planes) { const e = p.normal.x * l.x + p.normal.y * l.y + p.normal.z * l.z + p.constant; if (e < -l.r - D * Pool.slack) { out = true; break; } if (e < l.r) whole = false; }
       if (out) continue;
     } else whole = false;
     (l.d = D - l.r), (l.whole = whole), seen.push(l);
    }
    // the nearest first: what they hide is then never painted
    if (seen.length > 1) seen.sort((a, b) => a.d - b.d);
    for (const { items, whole } of seen) {
     for (const it of items) {
      const dx = it.x - cam.x, dy = it.y - cam.y, dz = it.z - cam.z, d = dx * dx + dy * dy + dz * dz;
      if (d > end || d < start) continue;
      if (!whole && d > (shadowR + it.r) ** 2) {
        let out = false;
        const give = -it.r - Math.sqrt(d) * Pool.slack;
        for (const p of planes) if (p.normal.x * it.x + p.normal.y * it.y + p.normal.z * it.z + p.constant < give) { out = true; break; }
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
    }
    const lay = (ms: THREE.InstancedMesh[], c: number) => {
      for (const m of ms) {
        m.count = c;
        if (m.visible !== c > 0) (m.visible = c > 0), ((m.parent as Still).stale = true);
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
