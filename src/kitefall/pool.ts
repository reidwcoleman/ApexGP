import * as THREE from 'three';
import type { Slab, Swift } from './swift.ts';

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
  /** a stand-in for when it's a few points high in the picture: not used through a scope */
  faint?: boolean;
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
/** one square of the island, looked at once a picture for everything that stands in it: how far off, and how far inside the edges of the view */
interface Cell { x: number; y: number; z: number; d: number; least: number; slack: number; /** the widest of what's in it, whether it shows, and every pool's share of it */ r: number; on: boolean; /** (by the pools' turns) */ lots: Lot[][] }
/** what one pool has in one square: gone past in a single step when it's behind you or too far */
interface Lot { cell: Cell; pool: Pool; d: number; whole: boolean; r: number; dev: number; big: number; items: Inst[]; /** (the lighter mode) everything in it as the chip wants it, ready to be copied in one go; null when something changed */ block: Float32Array | null; odd: boolean }
/** how wide the squares are (the lighter mode has smaller ones, and shows or hides them whole) */
let LOT = 96;
let made = 0;
export class Pool {
  /** (the lighter mode's own way of drawing: swift.ts) */
  static swift: Swift | null = null;
  static begin(s: Swift | null) { (Pool.swift = s), (LOT = s ? 48 : 96), Pool.cells.clear(); }
  private static cells = new Map<number, Cell>();
  /** look over the squares, before any pool is laid out */
  static look(cam: THREE.Vector3, planes: THREE.Plane[]) {
    for (const c of Pool.cells.values()) {
      const D = (c.d = Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z));
      let e = 1e9;
      for (const p of planes) { const n = p.normal, q = n.x * c.x + n.y * c.y + n.z * c.z + p.constant; if (q < e) e = q; }
      c.least = e;
      c.slack = D * Pool.slack;
    }
  }
  private lots = new Map<number, Lot>();
  private lotOf(i: Inst) { return Math.floor((i.x + 2048) / LOT) * 4096 + Math.floor((i.z + 2048) / LOT); }
  private enter(i: Inst) {
    const k = (i.lot = this.lotOf(i));
    let l = this.lots.get(k);
    if (!l) {
      let c = Pool.cells.get(k);
      if (!c) Pool.cells.set(k, (c = { x: (Math.floor((i.x + 2048) / LOT) + 0.5) * LOT - 2048, y: i.y, z: (Math.floor((i.z + 2048) / LOT) + 0.5) * LOT - 2048, d: 0, least: 0, slack: 0, r: 0, on: false, lots: [[], [], [], [], [], []] })), (Pool.unseen = true);
      this.lots.set(k, (l = { cell: c, pool: this, d: 0, whole: false, r: 0, dev: 0, big: 0, items: [], block: null, odd: false }));
      c.lots[this.turn].push(l);
    }
    l.items.push(i);
    l.dev = Math.max(l.dev, Math.abs(i.y - l.cell.y)); l.big = Math.max(l.big, i.r);
    l.r = Math.hypot(LOT * 0.7072, l.dev) + l.big;
    if (l.r > l.cell.r) (l.cell.r = l.r), (Pool.unseen = true);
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
  /** the shadow map's patch of the world, as the sun sees it: two directions across the light, its middle along them, and half its width (with room to move before the next laying out) */
  static patch = { x: new THREE.Vector3(), y: new THREE.Vector3(), a: 0, b: 0, half: 0 };
  /** (while something near is cut away: what's worn in place of what) */
  static wear = new Map<THREE.Material, THREE.Material>();
  dress() { if (Pool.swift) return; for (const L of [...this.meshes, ...this.odd]) if (L) for (const m of L) { const o = (m.userData.own ??= m.material) as THREE.Material; m.material = Pool.wear.get(o) ?? o; } }
  readonly meshes: THREE.InstancedMesh[][] = [];
  /** the same, in the lighter mode: for each distance band, then the ones going up or knocked about */
  private slabs: Slab[][] = [];
  private oddSlabs: (Slab[] | null)[] = [];
  /** what it looks like at a distance band, for whoever wants one of their own */
  shapes(b: number) { return this.lods[Math.min(b, this.lods.length - 1)].map((l) => ({ geometry: l.geo, material: l.mat })); }
  private cap = 0;
  private lods: Lod[][];
  private scene: THREE.Object3D;
  /** lods: for each distance band, the meshes drawn (trunk, leaves…) */
  constructor(scene: THREE.Object3D, lods: Lod[][], cap: number) {
    this.scene = scene;
    this.lods = lods;
    const S = Pool.swift;
    if (S) (this.cap = 1e9), (this.slabs = lods.map((L) => L.map((l) => S.slab(l.geo, l.mat as THREE.Material, Math.min(cap, 16)))));
    else this.grow(cap);
  }
  /** have the chip take in a shape it hasn't been shown yet: drawn for one picture as a single thing of no size at all. True if there was one */
  prime(): boolean {
    for (const L of this.meshes) for (const m of L) {
      if (m.count || m.userData.up) continue;
      (m.userData.up = true), (m.count = 1), (m.visible = true), ((m.parent as Still).stale = true);
      Pool.shown.push(m);
      return true;
    }
    return false;
  }
  private static shown: THREE.InstancedMesh[] = [];
  static hush() {
    // (unless it's been laid out for good since)
    for (const m of Pool.shown) if (m.count === 1 && m.instanceMatrix.array[15] === 0) (m.count = 0), (m.visible = false), ((m.parent as Still).stale = true);
    Pool.shown.length = 0;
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
    // (and of all that's laid out, nearest first, only as many as could reach the shadow map: it covers the ground round about, not the island)
    let all = 0;
    m.onBeforeShadow = () => { all = m.count; m.count = Math.min(all, (m.userData.casts as number | undefined) ?? all); if (s) g.setDrawRange(s[0], s[1]); };
    m.onAfterShadow = () => { m.count = all; if (s) g.setDrawRange(0, s[0]); };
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
  /** (the lighter mode) the squares that show, nearest first, as of the last survey, and where the eye was then */
  private static order: Cell[] = [];
  private static eye = new THREE.Vector3();
  private static ahead = new THREE.Vector3();
  private static cone = 0;
  static unseen = true;
  /** which squares are worth going through at all: asked once for every pool together */
  static survey(cam: THREE.Vector3, planes: THREE.Plane[], far: number, view: THREE.PerspectiveCamera) {
    // the round cone that holds the whole picture, corners and all, and a little over for how far it may turn before the next survey
    const h = Math.tan((view.fov * Math.PI) / 360), e0 = view.matrixWorld.elements, l0 = Math.hypot(e0[8], e0[9], e0[10]);
    Pool.cone = Math.cos(Math.min(1.5, Math.atan((h * Math.hypot(1, view.aspect)) / view.zoom) + Pool.slack));
    Pool.ahead.set(-e0[8] / l0, -e0[9] / l0, -e0[10] / l0);
    const O = Pool.order;
    O.length = 0;
    Pool.unseen = false;
    Pool.eye.copy(cam);
    Pool.close = view.fov < 44;
    for (const c of Pool.cells.values()) {
      const dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z, D = Math.sqrt(dx * dx + dy * dy + dz * dz);
      c.on = false;
      if (D - c.r > far) continue;
      const slack = D * Pool.slack;
      let e = 1e9;
      for (const p of planes) { const n = p.normal, q = n.x * c.x + n.y * c.y + n.z * c.z + p.constant; if (q < e) { e = q; if (D > c.r && e < -c.r - slack) break; } }
      if (D > c.r && e < -c.r - slack) continue;
      (c.d = D), (c.least = e), (c.slack = slack), (c.on = true);
      O.push(c);
    }
    O.sort((a, b) => a.d - b.d);
  }
  /** the pools are laid out again a few in each picture, in six lots: which one this is in */
  readonly turn = made++ % 6;
  private due = false;
  /** lay these pools out again: whole squares at a time wherever one is all at the same distance band, one by one only where it isn't */
  static relay(pools: Pool[], turn: number, scale: (p: Pool) => number) {
    for (const p of pools) p.start(scale(p));
    if (turn >= 0) { for (const c of Pool.order) for (const l of c.lots[turn]) if (l.pool.due) l.pool.take(l); }
    else for (const p of pools) {
      const seen = Pool.seen;
      seen.length = 0;
      for (const l of p.lots.values()) if (l.cell.on) seen.push(l);
      if (seen.length > 1) seen.sort((a, b) => a.cell.d - b.cell.d);
      for (const l of seen) p.take(l);
    }
    for (const p of pools) p.finish();
  }
  private start(scale: number) {
    const L = this.lods, B = L.length;
    if (this._dirty) for (const l of this.lots.values()) l.block = null;
    this._dirty = false;
    this.due = true;
    for (let b = 0; b < B; b++) (this.nn[b] = this.oo[b] = 0), (this.ff[b] = L[b][0].far * scale);
    if (Pool.close) for (let b = B - 2; b >= 0; b--) if (L[b + 1][0].faint) this.ff[b] = this.ff[b + 1];
    this.inner = this.from ? this.from * scale - 0.5 : 0;
  }
  /** (looking through a scope) */
  private static close = false;
  private take(l: Lot) {
    const { items, cell: c } = l, far = this.ff, B = far.length, reach = far[B - 1], lo = Math.max(0, c.d - l.r), hi = c.d + l.r, inner = this.inner;
    if (lo > reach || !items.length || hi < inner || (c.d > l.r && c.least < -l.r - c.slack)) return;
    const n = this.nn, split = !!this.lods[0][0].alt;
    if (!l.block) {
      const e = (l.block = new Float32Array(items.length * 20));
      l.odd = false;
      for (let k = 0; k < items.length; k++) { const it = items[k]; e.set(it.m, k * 20); e.set(it.tint, k * 20 + 16); if (it.tint[3] !== 1) l.odd = true; }
    }
    let b = 0;
    while (b < B - 1 && lo > far[b]) b++;
    const near = lo < 60 && c.least < l.r;
    // (a square goes over to its stand-ins all at once: from there nobody can tell, and nothing in it has to be asked how far off it is)
    let top = far[b];
    if (hi > top && b + 1 < B && this.lods[b + 1][0].faint) { if (c.d > top) b++; top = far[b + (c.d > top ? 0 : 1)]; }
    if (!near && hi <= top && lo >= inner && !(split && l.odd)) {
      for (const m of this.slabs[b]) m.lay(n[b], l.block);
      n[b] += items.length;
      return;
    }
    const S = Pool.swift!, L = this.lods, o = this.oo, cam = Pool.eye, { x: fx, y: fy, z: fz } = Pool.ahead, cone = Pool.cone, end = reach * reach, start = this.from ? inner * inner : -1;
    for (let k = 0; k < items.length; k++) {
      const it = items[k], dx = it.x - cam.x, dy = it.y - cam.y, dz = it.z - cam.z, d = dx * dx + dy * dy + dz * dz;
      if (d > end || d < start) continue;
      if (near) {
        // (one sum instead of five: is it within the cone, give or take its own size)
        if (dx * fx + dy * fy + dz * fz < Math.sqrt(d) * cone - it.r * 1.5) continue;
      }
      let q = 0;
      while (q < B - 1 && d > far[q] * far[q]) q++;
      if (split && it.tint[3] !== 1) { for (const m of (this.oddSlabs[q] ??= L[q].map((v) => S.slab(v.geo, (v.alt ?? v.mat) as THREE.Material, 8)))) m.put(o[q], it.m, it.tint); o[q]++; }
      else { for (const m of this.slabs[q]) m.put(n[q], it.m, it.tint); n[q]++; }
    }
  }
  private finish() {
    this.due = false;
    for (let b = 0; b < this.lods.length; b++) {
      for (const m of this.slabs[b]) (m.count = this.nn[b]), (m.fresh = true);
      const O = this.oddSlabs[b];
      if (O) for (const m of O) (m.count = this.oo[b]), (m.fresh = true);
    }
  }
  private nn: number[] = [];
  private oo: number[] = [];
  private ff: number[] = [];
  private inner = 0;
  update(cam: THREE.Vector3, planes: THREE.Plane[], scale: number, shadowR: number) {
    this._dirty = false;
    if (this.size > this.cap) this.grow(Math.ceil(this.size * 1.5));
    const L = this.lods, M = this.meshes, n = new Array(L.length).fill(0), o = new Array(L.length).fill(0), split = !!L[0][0].alt;
    const far = L.map((l) => (l[0].far * scale) ** 2), end = far[far.length - 1], start = this.from ? (this.from * scale - 0.5) ** 2 : -1;
    const reach = scale * L[L.length - 1][0].far, inner = this.from ? this.from * scale - 0.5 : 0;
    const seen = Pool.seen, S = Pool.patch, X = S.x, Y = S.y, casts = new Array(L.length).fill(0);
    seen.length = 0;
    for (const l of this.lots.values()) {
     const c = l.cell, D = c.d;
     if (D - l.r > reach || !l.items.length || D + l.r < inner) continue;
     let whole = false;
     if (D > shadowR + l.r) {
       if (c.least < -l.r - c.slack) continue;
       whole = c.least >= l.r;
     }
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
      if (!strange && d < 90000 && Math.abs(it.x * X.x + it.y * X.y + it.z * X.z - S.a) < S.half + it.r && Math.abs(it.x * Y.x + it.y * Y.y + it.z * Y.z - S.b) < S.half + it.r) casts[b] = k + 1;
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
    M.forEach((ms, b) => { lay(ms, n[b]); ms.forEach((m, i) => { m.userData.casts = casts[b]; m.castShadow = !!L[b][i].shadow && casts[b] > 0; }); });
    if (split) this.odd.forEach((ms, b) => ms && lay(ms, o[b]));
  }
}
