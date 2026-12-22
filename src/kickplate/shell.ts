import * as THREE from 'three';
import { atlas, PAD, TPM, type Atlas } from './atlas.ts';
import { F1, roomAt, type Building, type Opening, type Room, type Skin } from './building.ts';
import { armMat, LOW as PLAIN, mat, still, type ArmPart, type Mats } from './look.ts';
import { CELL, GONE, hash, HIGH, LOW, SKIN, STUDS, WHOLE, type Panel, type V3 } from './panels.ts';
import { plankAt, PLANKS, type Boards } from './space.ts';

/**
 * The building as it is drawn, made from the same grids it is solid by. Each panel is its own few meshes, one a material,
 * built again when something is knocked out of it. A cell beside a hole gets a torn outline, and the cut shows the white
 * core of the board and the studs behind. Skirtings, rails and cornices run only where there is still wall behind them.
 */

const COLS = new Map<string, THREE.Color>();
const col = (h: string) => { let c = COLS.get(h); if (!c) COLS.set(h, (c = new THREE.Color(h))); return c; };
const GYPSUM = col('#dcd8cd'), PINE = col('#c39a63');
/** the under side of the upper floor, and of the roof */
const CEIL = [F1 - 0.24, 6.2];

/** loose triangles gathered by material, then made into meshes */
export class Soup {
  private readonly m = new Map<string, { p: number[]; n: number[]; c: number[]; l: number[]; i: number[] }>();
  /** any of it has a place in the baked light */
  private lm = false;

  /** a flat polygon (corners in order) facing n; lm: each corner's place in the baked light */
  poly(key: string, pts: V3[], n: V3, c: THREE.Color, lm?: [number, number][]) {
    let b = this.m.get(key);
    if (!b) this.m.set(key, (b = { p: [], n: [], c: [], l: [], i: [] }));
    const at = b.p.length / 3;
    if (lm) this.lm = true;
    pts.forEach((p, k) => {
      b.p.push(p.x, p.y, p.z);
      b.n.push(n.x, n.y, n.z);
      b.c.push(c.r, c.g, c.b);
      // (two is added to a real place: a mesh with none at all reads as nought)
      b.l.push(lm ? lm[k][0] + 2 : 0, lm ? lm[k][1] + 2 : 0);
    });
    // wound so that its front is the way n points
    const [p, q, r] = pts;
    const cx = (q.y - p.y) * (r.z - p.z) - (q.z - p.z) * (r.y - p.y), cy = (q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z), cz = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const ok = cx * n.x + cy * n.y + cz * n.z > 0;
    for (let k = 1; k + 1 < pts.length; k++) ok ? b.i.push(at, at + k, at + k + 1) : b.i.push(at, at + k + 1, at + k);
  }

  box(key: string, a: number[], b: number[], c: THREE.Color) {
    const [x0, y0, z0] = a, [x1, y1, z1] = b;
    const v = (x: number, y: number, z: number) => ({ x, y, z });
    this.poly(key, [v(x0, y0, z0), v(x0, y1, z0), v(x0, y1, z1), v(x0, y0, z1)], v(-1, 0, 0), c);
    this.poly(key, [v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), v(x1, y0, z1)], v(1, 0, 0), c);
    this.poly(key, [v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], v(0, -1, 0), c);
    this.poly(key, [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], v(0, 1, 0), c);
    this.poly(key, [v(x0, y0, z0), v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0)], v(0, 0, -1), c);
    this.poly(key, [v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)], v(0, 0, 1), c);
  }

  /** how far each material's list has got, to know afterwards which part of it was whose */
  marks() { return new Map([...this.m].map(([k, b]) => [k, b.i.length])); }

  meshes(mats: Mats): THREE.Mesh[] {
    return [...this.m].map(([k, b]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      if (this.lm) g.setAttribute('lm', new THREE.Float32BufferAttribute(b.l, 2));
      g.setIndex(b.i);
      const mesh = new THREE.Mesh(g, mats[k] ?? mats.plain);
      mesh.name = k;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }
}

export class Shell {
  readonly group = new THREE.Group();
  private readonly parts: { rev: number; meshes: THREE.Mesh[]; out: boolean }[] = [];
  private readonly cuts: [number[], number[], number[]];
  private readonly planks: { up: number; meshes: THREE.Mesh[] }[] = [];
  private readonly b: Building;
  private readonly mats: Mats;
  readonly at: Atlas;

  constructor(b: Building, mats: Mats, props: Map<string, ArmPart>) {
    this.b = b;
    this.at = atlas(b);
    this.mats = mats;
    const line = (f: (r: Room) => number[]) => [...new Set(b.rooms.flatMap(f))].sort((p, q) => p - q);
    this.cuts = [line((r) => [r.x0, r.x1]), [F1], line((r) => [r.z0, r.z1])];
    this.fixed();
    const own = armMat(false), leaf = armMat(false, THREE.DoubleSide), far = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const water = mat({ vertexColors: true, roughness: 0.08 }), mark = water.onBeforeCompile;
    // (its alpha says: a mirror. air.ts)
    if (!PLAIN.on) { water.onBeforeCompile = (q, r) => { mark.call(water, q, r); q.fragmentShader = q.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.04;'); }; water.customProgramCacheKey = () => 'kp-water'; }
    const by: Record<string, THREE.Material> = { arm: own, leaf, drape: leaf, far, water };
    for (const [name, p] of props) {
      if (name.startsWith('win')) continue; // (hung by the stage, each window its own)
      let ms = p.keys.map((k) => by[k] ?? mats[k] ?? mats.plain);
      if (PLAIN.on) ms = this.fewer(p, ms);
      let m: THREE.Mesh;
      if (p.at) {
        // (materials of their own: one shared with what is drawn singly would change its program over and back every frame)
        ms = ms.map((o) => { const c = o.clone(); c.onBeforeCompile = o.onBeforeCompile; c.customProgramCacheKey = o.customProgramCacheKey; return c; });
        const q = (m = new THREE.InstancedMesh(p.geo, ms, p.at.length)) as THREE.InstancedMesh, M = new THREE.Matrix4();
        p.at.forEach(([x, y, z, k, r], i) => q.setMatrixAt(i, M.makeRotationY(r).scale(new THREE.Vector3(k, k, k)).setPosition(x, y, z)));
        m.frustumCulled = false;
      } else m = new THREE.Mesh(p.geo, ms);
      // (only what is near enough to the building for its shadow to fall on it)
      m.castShadow = !['lake', 'hills', 'terrace'].includes(name);
      m.receiveShadow = true;
      this.group.add(m);
    }
    this.all();
    still(this.group); // (nothing in it ever moves)
  }

  /** on low, what has no grain worth seeing is all one material, and each material's triangles are put side by side: a draw apiece */
  private fewer(p: ArmPart, ms: THREE.Material[]) {
    const same = ms.map((m, k) => (['arm', 'metal', 'cloth', 'plain', 'conc', 'plaster', 'tile'].includes(p.keys[k]) ? this.mats.plain : m)), uniq = [...new Set(same)], ix = p.geo.index!, a = ix.array, out = new (a.constructor as Uint32ArrayConstructor)(a.length), was = p.geo.groups.slice();
    p.geo.clearGroups();
    let at = 0;
    uniq.forEach((m, n) => { const from = at; was.forEach((g) => { if (same[g.materialIndex!] !== m) return; out.set(a.subarray(g.start, g.start + g.count) as Uint32Array, at); at += g.count; }); p.geo.addGroup(from, at - from, n); });
    p.geo.setIndex(new THREE.BufferAttribute(out, 1));
    return uniq;
  }

  /** every wall as it was built, drawn all together: a mesh for each material, and which stretch of it is whose */
  private bulk: { g: THREE.BufferGeometry; full: ArrayLike<number> }[] = [];
  private readonly mine: { n: number; at: number; count: number }[][] = [];
  private all() {
    const s = new Soup(), ends: Map<string, number>[] = [];
    this.b.panels.all.forEach((p, k) => { this.panel(p, s); ends[k] = s.marks(); this.parts[k] = { rev: p.rev, meshes: [], out: false }; });
    const ms = this.keep(s), n = new Map(ms.map((m, i) => [m.name, i]));
    this.bulk = ms.map((m) => ({ g: m.geometry, full: (m.geometry.index!.array as Uint32Array).slice() }));
    ends.forEach((e, k) => { this.mine[k] = [...e].map(([key, to]) => ({ n: n.get(key)!, at: (k ? ends[k - 1].get(key) : 0) ?? 0, count: to - ((k ? ends[k - 1].get(key) : 0) ?? 0) })).filter((r) => r.count); });
  }
  /** a wall comes out of the whole, or goes back into it */
  private out(k: number, out: boolean) {
    if (this.parts[k].out === out) return;
    this.parts[k].out = out;
    for (const { n, at, count } of this.mine[k]) {
      const { g, full } = this.bulk[n], i = g.index!, a = i.array as Uint32Array;
      for (let q = at; q < at + count; q++) a[q] = out ? 0 : full[q];
      i.addUpdateRange(at, count);
      i.needsUpdate = true;
    }
  }
  /** all of it has been put back as it was built */
  whole(boards: Boards[]) {
    this.parts.forEach((q, k) => { this.drop(q.meshes); q.meshes = []; this.out(k, false); q.rev = this.b.panels.all[k].rev; });
    this.update(boards);
  }

  /** there are walls still to be built again */
  behind = false;
  private next = 0;
  private readonly when: number[] = [];
  /** build again whatever has changed, or the first few of them */
  update(boards: Boards[], most = Infinity) {
    const all = this.b.panels.all, now = performance.now();
    let left = most;
    this.behind = false;
    // (a wall somebody is shooting up is built again a few times a second and not for every round, starting from where it left off)
    for (let q = 0; q < all.length; q++) {
      const k = (this.next + q) % all.length, p = all[k], was = this.parts[k];
      if (was.rev === p.rev) continue;
      if (left <= 0 || (most < Infinity && now - (this.when[k] ?? -1e9) < 140)) { this.behind = true; continue; }
      if (--left <= 0) this.next = k + 1;
      this.when[k] = now;
      this.drop(was.meshes);
      this.out(k, true);
      const s = new Soup();
      this.panel(p, s);
      was.rev = p.rev;
      was.meshes = this.keep(s);
    }
    boards.forEach((w, k) => {
      const was = this.planks[k];
      if ((was?.up ?? 0) === w.up) return;
      this.drop(was?.meshes);
      const s = new Soup();
      const o = w.o;
      for (let n = 0; n < PLANKS; n++) if (w.up >> n & 1) {
        const [v0, v1] = plankAt(o, n), j = (hash(n, k, 3) - 0.5) * 0.02;
        const e = 0.08, y0 = v0 + j, y1 = v1 + j, c = PINE.clone().multiplyScalar(0.75 + hash(n, k, 1) * 0.4);
        s.box('wood', o.ax === 0 ? [o.c - 0.02, y0, o.u0 - e] : [o.u0 - e, y0, o.c - 0.02], o.ax === 0 ? [o.c + 0.02, y1, o.u1 + e] : [o.u1 + e, y1, o.c + 0.02], c);
      }
      this.planks[k] = { up: w.up, meshes: this.keep(s) };
    });
  }

  private keep(s: Soup) {
    const m = s.meshes(this.mats);
    if (m.length) this.group.add(...m);
    return m;
  }
  private drop(m?: THREE.Mesh[]) {
    for (const x of m ?? []) {
      this.group.remove(x);
      x.geometry.dispose();
    }
  }

  /** the room one side of a panel looks into, at a spot */
  private into(p: Panel, side: 1 | -1, u: number, v: number): Room | null {
    const q = p.point(u, v, side * (p.t / 2 + 0.2)), y = p.ax === 1 ? p.c + side : q.y;
    const r = roomAt(this.b.rooms, q.x, y, q.z);
    return r && y > 0 && y < 6.2 ? r : null;
  }
  /** what one side of a panel is finished in, at a spot */
  private finish(p: Panel, side: 1 | -1, u: number, v: number): Skin {
    const r = this.into(p, side, u, v), b = this.b;
    if (p.ax === 1) {
      if (side < 0) return r?.over ?? ['ceil', '#e4dfd3'];
      return p.c > 6 ? b.roof : r?.under ?? b.ground;
    }
    if (!r) return b.plinth && v < 0.9 ? b.plinth : b.outside;
    return r.dado && v - r.floor * F1 < r.dado[0] ? r.dado[1] : r.wall;
  }
  /** the heights at which the finish of one side of a wall changes */
  private levels(p: Panel, side: 1 | -1) {
    if (p.ax === 1) return this.cuts[2];
    const out = new Set<number>(this.b.plinth ? [0.9] : []);
    for (let u = p.u0 + 0.25; u < p.u0 + p.nu * CELL; u += 0.5) { const r = this.into(p, side, u, p.v0 + 0.5); if (r?.dado) out.add(r.floor * F1 + r.dado[0]); }
    return [...out].sort((a, c) => a - c);
  }

  private panel(p: Panel, s: Soup) {
    for (const o of this.b.openings) if (o.ax === p.ax && Math.abs(o.c - p.c) < 0.01 && o.u0 >= p.u0 - 1e-6 && o.u1 <= p.u0 + p.nu * CELL + 1e-6 && o.v0 >= p.v0 - 1e-6 && o.v1 <= p.v0 + p.nv * CELL + 1e-6) this.frame(o, p, s);
    const h = p.t / 2;
    const N = (k: number): V3 => (p.ax === 0 ? { x: k, y: 0, z: 0 } : p.ax === 1 ? { x: 0, y: k, z: 0 } : { x: 0, y: 0, z: k });
    const Nu = (k: number): V3 => (p.ax === 0 ? { x: 0, y: 0, z: k } : { x: k, y: 0, z: 0 });
    const Nv = (k: number): V3 => (p.ax === 1 ? { x: 0, y: 0, z: k } : { x: 0, y: k, z: 0 });
    const cu = p.ax === 0 ? this.cuts[2] : this.cuts[0];
    const split = (a: number, b: number, at: number[]) => [a, ...at.filter((c) => c > a + 1e-6 && c < b - 1e-6), b];

    for (const layer of p.kind === 'hard' ? [LOW, HIGH] : [LOW, HIGH]) {
      const g = layer === LOW ? p.low : p.high, side = (layer === LOW ? -1 : 1) as 1 | -1, cv = this.levels(p, side);
      const patch = this.at.at[p.id][layer === LOW ? 0 : 1], lm = (u: number, v: number): [number, number] => (!patch ? [-2, -2] : [(patch.x + PAD + (u - p.u0) * TPM) / this.at.w, (patch.y + PAD + (v - p.v0) * TPM) / this.at.h]);
      const face = side * h, back = p.kind === 'hard' ? 0 : side * (h - SKIN);
      const gone = (i: number, j: number) => i >= 0 && j >= 0 && i < p.nu && j < p.nv && g[j * p.nu + i] === GONE;
      const whole = (i: number, j: number) => i >= 0 && j >= 0 && i < p.nu && j < p.nv && g[j * p.nu + i] === WHOLE;
      // cells with a torn side are drawn one at a time; the rest as big plain rectangles
      const torn: number[] = [];
      for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) {
        if (!whole(i, j)) continue;
        let near = false;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) near ||= gone(i + a, j + b);
        if (near) torn.push(j * p.nu + i);
      }
      const plain = g.slice();
      for (const k of torn) plain[k] = GONE;
      const flat = (u0: number, u1: number, v0: number, v1: number) => {
        const us = split(u0, u1, cu), vs = split(v0, v1, cv);
        for (let a = 0; a + 1 < us.length; a++) for (let b = 0; b + 1 < vs.length; b++) {
          const [key, c] = this.finish(p, side, (us[a] + us[a + 1]) / 2, (vs[b] + vs[b + 1]) / 2);
          s.poly(key, [p.point(us[a], vs[b], face), p.point(us[a + 1], vs[b], face), p.point(us[a + 1], vs[b + 1], face), p.point(us[a], vs[b + 1], face)], N(side), col(c), [lm(us[a], vs[b]), lm(us[a + 1], vs[b]), lm(us[a + 1], vs[b + 1]), lm(us[a], vs[b + 1])]);
        }
        if (p.kind !== 'hard') s.poly('plain', [p.point(u0, v0, back), p.point(u1, v0, back), p.point(u1, v1, back), p.point(u0, v1, back)], N(-side), GYPSUM);
      };
      for (const r of sweep(plain, p.nu, p.nv)) flat(p.u0 + r[0] * CELL, p.u0 + r[2] * CELL, p.v0 + r[1] * CELL, p.v0 + r[3] * CELL);
      // the torn ones: eight points round each, those on the hole's side pushed about (the same for both cells that share one)
      const jig = (gi: number, gj: number): [number, number] => {
        // gi, gj count half cells
        let open = false;
        for (const a of gi % 2 ? [(gi - 1) / 2] : [gi / 2 - 1, gi / 2]) for (const b of gj % 2 ? [(gj - 1) / 2] : [gj / 2 - 1, gj / 2]) open ||= gone(a, b);
        const u = p.u0 + (gi * CELL) / 2, v = p.v0 + (gj * CELL) / 2;
        return open ? [u + (hash(gi, gj, p.id * 7 + layer) - 0.5) * 0.07, v + (hash(gj, gi, p.id * 11 + layer) - 0.5) * 0.07] : [u, v];
      };
      for (const k of torn) {
        const i = k % p.nu, j = (k / p.nu) | 0, a = i * 2, b = j * 2;
        const ring = [[a, b], [a + 1, b], [a + 2, b], [a + 2, b + 1], [a + 2, b + 2], [a + 1, b + 2], [a, b + 2], [a, b + 1]].map(([x, y]) => jig(x, y));
        const mid: [number, number] = [p.u0 + (i + 0.5) * CELL, p.v0 + (j + 0.5) * CELL];
        const [key, c] = this.finish(p, side, ...mid);
        for (let e = 0; e < 8; e++) {
          const q = ring[e], r = ring[(e + 1) % 8];
          s.poly(key, [p.point(...mid, face), p.point(...q, face), p.point(...r, face)], N(side), col(c), [lm(...mid), lm(...q), lm(...r)]);
          s.poly('plain', [p.point(...mid, back), p.point(...q, back), p.point(...r, back)], N(-side), GYPSUM);
        }
        // the thickness of the board where it is broken
        const sides: [number, number, number, V3][] = [[0, i, j - 1, Nv(-1)], [2, i + 1, j, Nu(1)], [4, i, j + 1, Nv(1)], [6, i - 1, j, Nu(-1)]];
        for (const [e, x, y, n] of sides) if (gone(x, y)) for (let m = 0; m < 2; m++) {
          const q = ring[e + m], r = ring[(e + m + 1) % 8];
          s.poly('plain', [p.point(...q, face), p.point(...r, face), p.point(...r, back), p.point(...q, back)], n, GYPSUM);
        }
      }
      // reveals: the way through a doorway or a window, or the panel's own edge
      if (layer === LOW) for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) {
        if (!whole(i, j)) continue;
        for (const [x, y, n] of [[i - 1, j, Nu(-1)], [i + 1, j, Nu(1)], [i, j - 1, Nv(-1)], [i, j + 1, Nv(1)]] as [number, number, V3][]) {
          if (x < 0 || y < 0 || x >= p.nu || y >= p.nv || p.low[y * p.nu + x] !== 2) continue;
          const u = p.u0 + (Math.max(i, x) + (x === i ? -0 : 0)) * CELL, v = p.v0 + Math.max(j, y) * CELL;
          const a: [number, number] = x === i ? [p.u0 + i * CELL, v] : [u, p.v0 + j * CELL], b: [number, number] = x === i ? [p.u0 + (i + 1) * CELL, v] : [u, p.v0 + (j + 1) * CELL];
          s.poly(p.kind === 'hard' ? 'plaster' : 'plain', [p.point(...a, -h), p.point(...b, -h), p.point(...b, h), p.point(...a, h)], n, col(this.b.trim));
        }
      }
      // skirting, rail and cornice, a run at a time where there is still wall behind them
      if (p.ax !== 1) {
        const runs = (v: number, f: (r: Room, u0: number, u1: number) => void) => {
          const j = Math.min(p.nv - 1, Math.max(0, Math.floor((v - p.v0) / CELL + 1e-6)));
          for (let i = 0; i < p.nu; i++) {
            if (!whole(i, j)) continue;
            const r = this.into(p, side, p.u0 + (i + 0.5) * CELL, v);
            let e = i + 1;
            while (e < p.nu && whole(e, j) && !cu.some((c) => Math.abs(p.u0 + e * CELL - c) < 1e-6)) e++;
            if (r) f(r, p.u0 + i * CELL, p.u0 + e * CELL);
            i = e - 1;
          }
        };
        const mould = (u0: number, u1: number, y: number, prof: [number, number][], key: string, c: THREE.Color) => {
          for (let k = 0; k + 1 < prof.length; k++) {
            const [d0, h0] = prof[k], [d1, h1] = prof[k + 1], l = Math.hypot(d1 - d0, h1 - h0) || 1, out = (h1 - h0) / l, up = -(d1 - d0) / l, m = N(side);
            s.poly(key, [p.point(u0, y + h0, face + side * d0), p.point(u1, y + h0, face + side * d0), p.point(u1, y + h1, face + side * d1), p.point(u0, y + h1, face + side * d1)], { x: m.x * out, y: up, z: m.z * out }, c);
          }
          for (const [u, k] of [[u0, -1], [u1, 1]]) s.poly(key, prof.map(([d, q]) => p.point(u, y + q, face + side * d)), Nu(k), c);
        };
        const f = p.v0 > 1 ? 1 : 0;
        runs(p.v0 + 0.05, (r, u0, u1) => { if (r.skirt) mould(u0, u1, f * F1, [[0.022, 0], [0.022, 0.115], [0.016, 0.13], [0.016, 0.14], [0.006, 0.155], [0, 0.16]], r.dado?.[1][0] === 'wood' ? 'wood' : 'plain', col(r.skirt)); });
        runs(CEIL[f] - 0.06, (r, u0, u1) => { if (r.crown) mould(u0, u1, CEIL[f], [[0, -0.15], [0.014, -0.146], [0.014, -0.125], [0.024, -0.115], [0.034, -0.08], [0.06, -0.045], [0.092, -0.03], [0.092, -0.018], [0.104, -0.012], [0.104, 0]], 'plain', col(r.crown)); });
        for (const y of cv) runs(y - 0.02, (r, u0, u1) => { if (r.dado && Math.abs(r.floor * F1 + r.dado[0] - y) < 1e-6) mould(u0, u1, y, [[0, -0.035], [0.012, -0.03], [0.014, -0.012], [0.028, 0], [0.028, 0.012], [0.016, 0.022], [0, 0.026]], r.dado[1][0] === 'wood' ? 'wood' : 'plain', col(r.dado[2])); });
        // panelling under the rail: a raised field in every bay
        for (const y of cv) if (y - f * F1 < 1.3) runs(f * F1 + 0.5, (r, u0, u1) => {
          if (!r.dado || !['wood', 'plain'].includes(r.dado[1][0]) || r.skirt === '' || Math.abs(r.floor * F1 + r.dado[0] - y) > 1e-6) return;
          const lo = f * F1 + 0.24, hi = y - 0.1, n = Math.max(1, Math.round((u1 - u0) / 0.62)), w = (u1 - u0) / n, c = col(r.dado[1][1]);
          if (u1 - u0 < 0.36) return;
          for (let k = 0; k < n; k++) {
            const a = u0 + k * w + 0.07, e = u0 + (k + 1) * w - 0.07, i0 = Math.floor((a - p.u0) / CELL), i1 = Math.floor((e - p.u0) / CELL);
            let ok = true;
            for (let i = i0; i <= i1 && ok; i++) for (const v of [lo, (lo + hi) / 2, hi]) ok &&= whole(i, Math.floor((v - p.v0) / CELL));
            if (!ok) continue;
            // a bead round it, sloping in to the flat
            const o = 0.016, q = 0.02, P = (u: number, v: number, d: number) => p.point(u, v, face + side * d), key = r.dado[1][0];
            for (const [A, B, C, D, m] of [
              [P(a, lo, 0), P(e, lo, 0), P(e - q, lo + q, o), P(a + q, lo + q, o), Nv(-1)], [P(a, hi, 0), P(e, hi, 0), P(e - q, hi - q, o), P(a + q, hi - q, o), Nv(1)],
              [P(a, lo, 0), P(a, hi, 0), P(a + q, hi - q, o), P(a + q, lo + q, o), Nu(-1)], [P(e, lo, 0), P(e, hi, 0), P(e - q, hi - q, o), P(e - q, lo + q, o), Nu(1)],
            ] as [V3, V3, V3, V3, V3][]) { const z = N(side); s.poly(key, [A, B, C, D], { x: m.x * 0.7 + z.x * 0.7, y: m.y * 0.7, z: m.z * 0.7 + z.z * 0.7 }, c); }
            for (const [A, B, C, D, m] of [
              [P(a + q, lo + q, o), P(e - q, lo + q, o), P(e - q * 2, lo + q * 2, 0.003), P(a + q * 2, lo + q * 2, 0.003), Nv(1)], [P(a + q, hi - q, o), P(e - q, hi - q, o), P(e - q * 2, hi - q * 2, 0.003), P(a + q * 2, hi - q * 2, 0.003), Nv(-1)],
              [P(a + q, lo + q, o), P(a + q, hi - q, o), P(a + q * 2, hi - q * 2, 0.003), P(a + q * 2, lo + q * 2, 0.003), Nu(1)], [P(e - q, lo + q, o), P(e - q, hi - q, o), P(e - q * 2, hi - q * 2, 0.003), P(e - q * 2, lo + q * 2, 0.003), Nu(-1)],
            ] as [V3, V3, V3, V3, V3][]) { const z = N(side); s.poly(key, [A, B, C, D], { x: m.x * 0.7 + z.x * 0.7, y: m.y * 0.7, z: m.z * 0.7 + z.z * 0.7 }, c); }
          }
        });
      }
    }
    if (p.kind !== 'hard') for (const r of p.rects(STUDS)) {
      const a = p.point(r.u0, r.v0, -h + SKIN), b = p.point(r.u1, r.v1, h - SKIN);
      const c = PINE.clone().multiplyScalar(0.8 + hash(Math.round(r.u0 * 10), p.id, 1) * 0.3);
      s.box('wood', [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)], [Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)], c);
    }
  }

  /** what never changes: frames, stairs, what stands in the rooms, the street */
  private fixed() {
    const s = new Soup();
    const T = col(this.b.trim), oak = this.b.id === 'lodge';
    const look: Record<string, [string, string]> = { step: ['boards', oak ? '#6d4a2c' : '#7a5434'], rail: ['wood', oak ? '#4a2f1b' : '#5a3a24'], tread: ['metal', '#4c5650'], ironrail: ['metal', '#39413d'], deck: ['planks', '#7a6248'], deckrail: ['wood', '#5a4632'] };
    for (const b of this.b.boxes) {
      if (!(b.look in look)) continue; // (made in Blender)
      const [key, c] = look[b.look];
      const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max, C = col(c);
      if (b.look === 'step') {
        s.box(key, [x0, y1 - 0.035, z0 - 0.025], [x1, y1, z0 + 0.34], C);
        s.box('plain', [x0, y1 - 0.2, z0], [x1, y1 - 0.035, z0 + 0.02], oak ? col('#5c3c22') : T);
        // the string up the open side
        const st = this.b.stair, x = st.wall === 'lo' ? x1 : x0 - 0.03;
        s.box('wood', [x, y1 - 0.3, z0 - 0.03], [x + 0.03, y1 + 0.03, z0 + 0.33], col(look.rail[1]));
      } else if (b.look === 'rail' || b.look === 'ironrail' || b.look === 'deckrail') {
        const alongX = x1 - x0 > z1 - z0, n = Math.max(2, Math.round((alongX ? x1 - x0 : z1 - z0) / 0.12)), r = b.look === 'ironrail' ? 0.009 : 0.016;
        s.box(key, [x0 - 0.012, y1 - 0.055, z0 - 0.012], [x1 + 0.012, y1, z1 + 0.012], C);
        s.box(key, [x0, y0 + 0.07, z0], [x1, y0 + 0.11, z1], C);
        for (let k = 0; k <= n; k++) {
          const f = k / n, x = alongX ? x0 + (x1 - x0) * f : (x0 + x1) / 2, z = alongX ? (z0 + z1) / 2 : z0 + (z1 - z0) * f, e = k === 0 || k === n ? 0.036 : r;
          s.box(key, [x - e, y0, z - e], [x + e, k === 0 || k === n ? y1 + 0.08 : y1 - 0.05, z + e], C);
        }
      } else s.box(key, [x0, y0, z0], [x1, y1, z1], C);
    }
    // the stairwell's cut edge
    const S = this.b.stair;
    for (const [x0, z0, x1, z1] of [[S.x0 - 0.02, S.z0, S.x0, S.z1], [S.x1, S.z0, S.x1 + 0.02, S.z1], [S.x0, S.z0 - 0.02, S.x1, S.z0], [S.x0, S.z1, S.x1, S.z1 + 0.02]])
      s.box('plain', [x0, F1 - 0.25, z0], [x1, F1 + 0.01, z1], T);
    this.keep(s);
  }

  /** the woodwork round a way through: a lining, and an architrave stepped out from the wall on both sides. A length of it is
   *  there only while the wall it is nailed to is */
  private frame(o: Opening, p: Panel, s: Soup) {
    const t = (o.outer ? 0.3 : 0.14) / 2, w = 0.085, c = col(this.b.trim), key = this.b.id === 'lodge' ? 'wood' : 'plain';
    const put = (u0: number, u1: number, v0: number, v1: number, d0: number, d1: number) =>
      s.box(key, o.ax === 0 ? [o.c + d0, v0, u0] : [u0, v0, o.c + d0], o.ax === 0 ? [o.c + d1, v1, u1] : [u1, v1, o.c + d1], c);
    const there = (k: number, u: number, v: number) => { // is there wall at a spot, on one side (0: on either)
      const i = Math.floor((u - p.u0) / CELL + 1e-6), j = Math.floor((v - p.v0) / CELL + 1e-6);
      if (i < 0 || j < 0 || i >= p.nu || j >= p.nv) return true;
      return (k <= 0 && p.low[j * p.nu + i] === WHOLE) || (k >= 0 && p.high[j * p.nu + i] === WHOLE);
    };
    /** the lengths of a run from a to b that have wall by them */
    const runs = (a: number, b: number, ok: (m: number) => boolean) => {
      const out: [number, number][] = [];
      for (let x = a; x < b - 1e-6; ) { const e = Math.min(b, x + CELL), l = out[out.length - 1]; if (ok((x + e) / 2)) { if (l && Math.abs(l[1] - x) < 1e-6) l[1] = e; else out.push([x, e]); } x = e; }
      return out;
    };
    const L = (k: number) => (v: number) => there(k, o.u0 - 0.05, v), R = (k: number) => (v: number) => there(k, o.u1 + 0.05, v), T = (k: number) => (u: number) => there(k, u, o.v1 + 0.05), B = (k: number) => (u: number) => there(k, u, o.v0 - 0.05);
    for (const [a, b] of runs(o.v0, o.v1, L(0))) put(o.u0, o.u0 + 0.02, a, b, -t, t);
    for (const [a, b] of runs(o.v0, o.v1, R(0))) put(o.u1 - 0.02, o.u1, a, b, -t, t);
    for (const [a, b] of runs(o.u0, o.u1, T(0))) put(a, b, o.v1 - 0.02, o.v1, -t, t);
    for (const k of [-1, 1]) {
      const at = (a: number, b: number): [number, number] => (k < 0 ? [-t - b, -t - a] : [t + a, t + b]);
      const foot = o.window ? o.v0 : o.v0 + 0.17, l = runs(foot, o.v1 + w, L(k)), r = runs(foot, o.v1 + w, R(k)), h = runs(o.u0, o.u1, T(k));
      // (mitred: each strip stops where the one across it does)
      for (const [a, b, d] of [[0, w, 0.03], [0.0015, 0.018, 0.035], [w - 0.026, w + 0.0015, 0.041]]) {
        const end = (q: number) => (q > o.v1 + w - 1e-6 ? o.v1 + b : q);
        for (const [y0, y1] of l) if (y0 < o.v1 + b) put(o.u0 - b, o.u0 - a, y0, end(y1), ...at(0, d));
        for (const [y0, y1] of r) if (y0 < o.v1 + b) put(o.u1 + a, o.u1 + b, y0, end(y1), ...at(0, d));
        for (const [x0, x1] of h) put(x0 < o.u0 + 1e-6 ? x0 - a : x0, x1 > o.u1 - 1e-6 ? x1 + a : x1, o.v1 + a, o.v1 + b, ...at(0, d));
      }
      if (!o.window) { if (L(k)(o.v0 + 0.1)) put(o.u0 - w - 0.006, o.u0, o.v0, foot, ...at(0, 0.045)); if (R(k)(o.v0 + 0.1)) put(o.u1, o.u1 + w + 0.006, o.v0, foot, ...at(0, 0.045)); }
      else for (const [x0, x1] of runs(o.u0 - w - 0.03, o.u1 + w + 0.03, B(k))) { put(x0, x1, o.v0 - 0.035, o.v0, ...at(0, 0.06)); put(Math.max(x0, o.u0 - w), Math.min(x1, o.u1 + w), o.v0 - 0.11, o.v0 - 0.035, ...at(0, 0.018)); }
    }
    if (o.window) for (const [x0, x1] of runs(o.u0, o.u1, B(0))) put(x0, x1, o.v0 - 0.035, o.v0, -t, t);
  }
}

/** what is left of a grid as rectangles [i0, j0, i1, j1] in cells */
function sweep(g: Uint8Array, nu: number, nv: number): [number, number, number, number][] {
  const used = new Uint8Array(g.length), out: [number, number, number, number][] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const k = j * nu + i;
    if (g[k] !== WHOLE || used[k]) continue;
    let w = 1, h = 1;
    while (i + w < nu && g[k + w] === WHOLE && !used[k + w]) w++;
    grow: for (; j + h < nv; h++) for (let a = 0; a < w; a++) {
      const n = (j + h) * nu + i + a;
      if (g[n] !== WHOLE || used[n]) break grow;
    }
    for (let b = 0; b < h; b++) used.fill(1, (j + b) * nu + i, (j + b) * nu + i + w);
    out.push([i, j, i + w, j + h]);
  }
  return out;
}
