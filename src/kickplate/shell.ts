import * as THREE from 'three';
import { F1, roomAt, STAIR, type Building, type Opening, type Room } from './building.ts';
import type { Key, Mats } from './look.ts';
import { CELL, GONE, hash, HIGH, LOW, SKIN, STUDS, STUD_W, WHOLE, type Panel, type V3 } from './panels.ts';
import { plankAt, PLANKS, type Boards } from './space.ts';

/**
 * The building as it is drawn, made from the same grids it is solid by. Each panel is its own few meshes, one a material,
 * built again when something is knocked out of it. A cell beside a hole gets a torn outline, and the cut shows the white
 * core of the board and the studs behind.
 */

const col = (h: string) => new THREE.Color(h);
const WHITE = col('#e9e5da'), GYPSUM = col('#dcd8cd'), PINE = col('#c39a63'), TRIM = col('#d9d3c2'), DARKWOOD = col('#4a3020'), BRICK = col('#8e4c36');

/** loose triangles gathered by material, then made into meshes */
export class Soup {
  private readonly m = new Map<string, { p: number[]; n: number[]; c: number[]; i: number[] }>();

  /** a flat polygon (corners in order) facing n */
  poly(key: string, pts: V3[], n: V3, c: THREE.Color) {
    let b = this.m.get(key);
    if (!b) this.m.set(key, (b = { p: [], n: [], c: [], i: [] }));
    const at = b.p.length / 3;
    for (const p of pts) {
      b.p.push(p.x, p.y, p.z);
      b.n.push(n.x, n.y, n.z);
      b.c.push(c.r, c.g, c.b);
    }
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

  meshes(mats: Mats): THREE.Mesh[] {
    return [...this.m].map(([k, b]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      const mesh = new THREE.Mesh(g, mats[k as Key]);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }
}

const FLOORS: Record<string, [Key, THREE.Color]> = {
  saleroom: ['parquet', col('#8a5a34')], kitchen: ['slab', col('#8f8a7c')], hall: ['slab', col('#756c5e')], office: ['cloth', col('#4d5a5e')], strongroom: ['conc', col('#8b867c')], loading: ['conc', col('#7d786e')],
  bathroom: ['slab', col('#a9b3b0')], archive: ['boards', col('#7c5a3a')], bedroom: ['cloth', col('#7d6f6a')],
};
const CORRIDOR: [Key, THREE.Color] = ['boards', col('#86603c')];

export class Shell {
  readonly group = new THREE.Group();
  private readonly parts: { rev: number; meshes: THREE.Mesh[] }[] = [];
  private readonly cuts: [number[], number[], number[]];
  private readonly planks: { up: number; meshes: THREE.Mesh[] }[] = [];
  private readonly b: Building;
  private readonly mats: Mats;

  constructor(b: Building, mats: Mats) {
    this.b = b;
    this.mats = mats;
    const line = (f: (r: Room) => number[]) => [...new Set(b.rooms.flatMap(f))].sort((p, q) => p - q);
    this.cuts = [line((r) => [r.x0, r.x1]), [F1], line((r) => [r.z0, r.z1])];
    this.fixed();
    this.update([]);
  }

  /** build again whatever has changed */
  update(boards: Boards[]) {
    this.b.panels.all.forEach((p, k) => {
      const was = this.parts[k];
      if (was && was.rev === p.rev) return;
      this.drop(was?.meshes);
      const s = new Soup();
      this.panel(p, s);
      this.parts[k] = { rev: p.rev, meshes: this.keep(s) };
    });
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

  /** what one side of a panel is finished in, at a spot */
  private finish(p: Panel, side: 1 | -1, u: number, v: number): [Key, THREE.Color] {
    const q = p.point(u, v, side * (p.t / 2 + 0.2));
    const r = roomAt(this.b.rooms, q.x, p.ax === 1 ? p.c + side * 1 : q.y, q.z);
    const inside = r && q.y > 0 && q.y < 6.2;
    if (p.ax === 1) {
      if (side < 0) return ['ceil', WHITE];
      if (p.c < 0) return inside ? (FLOORS[r!.name] ?? CORRIDOR) : ['asphalt', col('#5d5a55')];
      return p.c > 6 ? ['asphalt', col('#54514c')] : (FLOORS[r?.name ?? ''] ?? CORRIDOR);
    }
    if (!inside) return ['brick', BRICK];
    if (r!.name === 'kitchen' || r!.name === 'bathroom') return ['tile', col(r!.tint)];
    if (r!.name === 'loading') return ['brick', col('#a59d8d')];
    return ['plaster', col(r!.tint)];
  }

  private panel(p: Panel, s: Soup) {
    const h = p.t / 2;
    const N = (k: number): V3 => (p.ax === 0 ? { x: k, y: 0, z: 0 } : p.ax === 1 ? { x: 0, y: k, z: 0 } : { x: 0, y: 0, z: k });
    const Nu = (k: number): V3 => (p.ax === 0 ? { x: 0, y: 0, z: k } : { x: k, y: 0, z: 0 });
    const Nv = (k: number): V3 => (p.ax === 1 ? { x: 0, y: 0, z: k } : { x: 0, y: k, z: 0 });
    const cu = p.ax === 0 ? this.cuts[2] : this.cuts[0], cv = p.ax === 1 ? this.cuts[2] : [];
    const split = (a: number, b: number, at: number[]) => [a, ...at.filter((c) => c > a + 1e-6 && c < b - 1e-6), b];

    for (const layer of p.kind === 'hard' ? [LOW, HIGH] : [LOW, HIGH]) {
      const g = layer === LOW ? p.low : p.high, side = (layer === LOW ? -1 : 1) as 1 | -1;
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
          s.poly(key, [p.point(us[a], vs[b], face), p.point(us[a + 1], vs[b], face), p.point(us[a + 1], vs[b + 1], face), p.point(us[a], vs[b + 1], face)], N(side), c);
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
          s.poly(key, [p.point(...mid, face), p.point(...q, face), p.point(...r, face)], N(side), c);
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
          s.poly(p.kind === 'hard' ? 'plaster' : 'plain', [p.point(...a, -h), p.point(...b, -h), p.point(...b, h), p.point(...a, h)], n, TRIM);
        }
      }
      // the skirting, where there is still wall behind it
      if (p.ax !== 1) for (let i = 0; i < p.nu; i++) {
        if (!whole(i, 0)) continue;
        let e = i;
        while (e < p.nu && whole(e, 0) && !(e > i && cu.some((c) => Math.abs(p.u0 + e * CELL - c) < 1e-6))) e++;
        const [key] = this.finish(p, side, p.u0 + ((i + e) / 2) * CELL, p.v0 + 0.05);
        if (key === 'plaster') {
          const a = p.point(p.u0 + i * CELL, p.v0, face), b = p.point(p.u0 + e * CELL, p.v0 + 0.14, face + side * 0.018);
          s.box('plain', [Math.min(a.x, b.x), a.y, Math.min(a.z, b.z)], [Math.max(a.x, b.x), b.y, Math.max(a.z, b.z)], TRIM);
        }
        i = e - 1;
      }
    }
    if (p.kind !== 'hard') for (const r of p.rects(STUDS)) {
      const a = p.point(r.u0, r.v0, -h + SKIN), b = p.point(r.u1, r.v1, h - SKIN);
      const c = PINE.clone().multiplyScalar(0.8 + hash(Math.round(r.u0 * 10), p.id, 1) * 0.3);
      s.box('wood', [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)], [Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)], c);
    }
    void STUD_W;
  }

  /** what never changes: frames, stairs, what stands in the rooms, the street */
  private fixed() {
    const s = new Soup();
    for (const o of this.b.openings) this.frame(o, s);
    const look: Record<string, [Key | 'plain', string]> = {
      step: ['boards', '#7a5434'], rail: ['wood', '#5a3a24'], tread: ['metal', '#4c5650'], ironrail: ['metal', '#39413d'], rostrum: ['wood', '#4e2f1d'], table: ['wood', '#6a4327'], wardrobe: ['wood', '#573522'],
      crate: ['wood', '#a67f4e'], counter: ['wood', '#8d9488'], fridge: ['plain', '#d5d6d2'], desk: ['wood', '#5b3a24'], bookcase: ['wood', '#6a4a30'], cabinet: ['metal', '#59655f'], safe: ['metal', '#2f3a35'],
      rack: ['metal', '#6c7470'], plinth: ['plain', '#cfcabd'], boxes: ['cloth', '#a98a5f'], sofa: ['cloth', '#5d6b52'], bed: ['cloth', '#b9b2a4'], bath: ['plain', '#e3e3dd'], basin: ['plain', '#e3e3dd'],
      van: ['plain', '#b8bcb9'], planter: ['conc', '#8f897c'], skip: ['metal', '#b08a2e'],
    };
    for (const b of this.b.boxes) {
      const [key, c] = look[b.look] ?? ['plain', '#999999'];
      const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max, C = col(c);
      if (b.look === 'step') {
        s.box(key, [x0, y1 - 0.04, z0 - 0.02], [x1, y1, z0 + 0.34], C);
        s.box('plain', [x0, y1 - 0.2, z0], [x1, y1 - 0.04, z0 + 0.02], TRIM);
      } else if (b.look === 'tread') {
        s.box(key, [x0, y0, z0], [x1, y1, z1], C);
      } else if (b.look === 'rail' || b.look === 'ironrail') {
        const alongX = x1 - x0 > z1 - z0, n = Math.max(2, Math.round((alongX ? x1 - x0 : z1 - z0) / 0.12));
        s.box(key, [x0, y1 - 0.06, z0], [x1, y1, z1], C);
        for (let k = 0; k <= n; k++) {
          const f = k / n, x = alongX ? x0 + (x1 - x0) * f : (x0 + x1) / 2, z = alongX ? (z0 + z1) / 2 : z0 + (z1 - z0) * f;
          s.box(key, [x - 0.014, y0, z - 0.014], [x + 0.014, y1 - 0.05, z + 0.014], C);
        }
      } else if (b.look === 'table' || b.look === 'desk') {
        s.box(key, [x0, y1 - 0.05, z0], [x1, y1, z1], C);
        for (const x of [x0 + 0.04, x1 - 0.1]) for (const z of [z0 + 0.04, z1 - 0.1]) s.box(key, [x, y0, z], [x + 0.06, y1 - 0.05, z + 0.06], C);
        s.box(key, [x0 + 0.06, y1 - 0.2, z0 + 0.06], [x1 - 0.06, y1 - 0.05, z1 - 0.06], C);
      } else if (b.look === 'rack' || b.look === 'bookcase') {
        const n = 4, back = b.look === 'bookcase';
        for (let k = 0; k <= n; k++) {
          const y = y0 + 0.08 + ((y1 - y0 - 0.12) * k) / n;
          s.box(key, [x0, y, z0], [x1, y + 0.03, z1], C);
          if (k < n) this.stock(s, x0 + 0.04, y + 0.03, z0 + 0.04, x1 - 0.04, y + (y1 - y0) / n - 0.08, z1 - 0.04, k, back);
        }
        for (const x of [x0, x1 - 0.035]) for (const z of [z0, z1 - 0.035]) s.box(key, [x, y0, z], [x + 0.035, y1, z + 0.035], C);
      } else s.box(key, [x0, y0, z0], [x1, y1, z1], C);
    }
    // the stairwell's cut edge
    for (const [x0, z0, x1, z1] of [[STAIR.x0 - 0.02, STAIR.z0, STAIR.x0, STAIR.z1], [STAIR.x1, STAIR.z0, STAIR.x1 + 0.02, STAIR.z1], [STAIR.x0, STAIR.z0 - 0.02, STAIR.x1, STAIR.z0], [STAIR.x0, STAIR.z1, STAIR.x1, STAIR.z1 + 0.02]])
      s.box('plain', [x0, F1 - 0.25, z0], [x1, F1 + 0.01, z1], TRIM);
    // the street, its kerb, the yard's wall and the houses over the road
    s.poly('asphalt', [{ x: -40, y: -0.01, z: -40 }, { x: 62, y: -0.01, z: -40 }, { x: 62, y: -0.01, z: 55 }, { x: -40, y: -0.01, z: 55 }], { x: 0, y: 1, z: 0 }, col('#5d5a55'));
    s.box('conc', [-14, -0.01, -3], [40, 0.02, -0.15], col('#8f897c'));
    s.box('brick', [-14, 0, 27], [40, 2.6, 27.3], BRICK);
    this.terrace(s, 0, -19, -1, -37, 62, 1);
    this.terrace(s, 0, 36, 1, -37, 62, 2);
    this.terrace(s, 1, -21, -1, -19, 36, 3);
    this.terrace(s, 1, 43, 1, -19, 36, 4);
    // the auction house itself: a course of stone at the first floor, a cornice, and pots on the roof
    const stone = col('#cbbfa6');
    for (const [y0, y1, d] of [[3.02, 3.16, 0.05], [6.16, 6.34, 0.12], [6.34, 6.46, 0.22]]) {
      s.box('conc', [-0.15 - d, y0, -0.15 - d], [22.15 + d, y1, -0.15], stone); s.box('conc', [-0.15 - d, y0, 15.15], [22.15 + d, y1, 15.15 + d], stone);
      s.box('conc', [-0.15 - d, y0, -0.15], [-0.15, y1, 15.15], stone); s.box('conc', [22.15, y0, -0.15], [22.15 + d, y1, 15.15], stone);
    }
    for (const [x, z] of [[5, 4], [16.5, 11]]) { s.box('brick', [x, 6.2, z], [x + 1.5, 7.9, z + 0.7], BRICK); s.box('conc', [x - 0.06, 7.9, z - 0.06], [x + 1.56, 8.02, z + 0.76], stone); }
    this.keep(s);
  }

  /** a row of houses facing in: ax 0 along x with its front at z = c, 1 along z with its front at x = c; out: which way is behind it */
  private terrace(s: Soup, ax: 0 | 1, c: number, out: 1 | -1, a: number, b: number, seed: number) {
    const put = (key: string, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, k: THREE.Color) => {
      const p = c + out * d0, q = c + out * d1, lo = Math.min(p, q), hi = Math.max(p, q);
      s.box(key, ax === 0 ? [u0, y0, lo] : [lo, y0, u0], ax === 0 ? [u1, y1, hi] : [hi, y1, u1], k);
    };
    const trim = col('#cfc6b2'), glass = col('#1d2429'), doors = ['#2e4a3f', '#5b2a24', '#2b3a52', '#4b4438'];
    let u = a, n = 0;
    while (u < b - 4) {
      const w = Math.min(b - u, 6.4 + Math.floor(hash(n, seed, 1) * 3) * 1.6), floors = 2 + (hash(n, seed, 2) > 0.45 ? 1 : 0), top = floors * 3.1 + 0.5, bays = Math.round(w / 2.1);
      put('brick', u, u + w, 0, top, 0, 9, BRICK.clone().lerp(col(hash(n, seed, 3) > 0.5 ? '#b59a7c' : '#6d4538'), hash(n, seed, 4) * 0.8));
      put('conc', u, u + w, top - 0.28, top, -0.18, 0.02, trim);
      put('conc', u, u + w, 0, 0.45, -0.05, 0.02, col('#8f897c'));
      put('brick', u + 0.5, u + 1.9, top, top + 1.3, 3, 3.8, BRICK);
      put('metal', u + 0.08, u + 0.18, 0, top - 0.3, -0.12, -0.02, col('#26292b'));
      const door = Math.floor(hash(n, seed, 5) * bays);
      for (let f = 0; f < floors; f++) for (let k = 0; k < bays; k++) {
        const m = u + ((k + 0.5) * w) / bays, y = f * 3.1 + 0.95;
        if (!f && k === door) { put('conc', m - 0.62, m + 0.62, 0, 2.45, -0.04, 0.01, trim); put('plain', m - 0.48, m + 0.48, 0.12, 2.1, -0.06, 0.01, col(doors[Math.floor(hash(n, seed, 6) * 4)])); continue; }
        put('conc', m - 0.62, m + 0.62, y - 0.12, y, -0.1, 0.01, trim);
        put('conc', m - 0.6, m + 0.6, y + 1.55, y + 1.75, -0.04, 0.01, trim);
        put('plain', m - 0.5, m + 0.5, y, y + 1.55, -0.012, 0.01, glass);
        for (const [p, q, r, t] of [[m - 0.5, m - 0.44, y, y + 1.55], [m + 0.44, m + 0.5, y, y + 1.55], [m - 0.5, m + 0.5, y + 0.74, y + 0.8], [m - 0.02, m + 0.02, y, y + 1.55]]) put('plain', p, q, r, t, -0.035, 0, trim);
        if (hash(n * 9 + k, f, seed) > 0.55) put('plain', m - 0.44, m + 0.44, y + 0.8 + hash(k, f, seed) * 0.4, y + 1.55, -0.02, 0, col('#8d8878'));
      }
      u += w;
      n++;
    }
  }

  /** what is on a shelf: a run of upright things, no two alike */
  private stock(s: Soup, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, seed: number, books: boolean) {
    const alongX = x1 - x0 > z1 - z0, a = alongX ? x0 : z0, b = alongX ? x1 : z1;
    const hues = books ? ['#5a2f28', '#2f4238', '#6b5a3a', '#37405a', '#7a6a55'] : ['#a98a5f', '#97794f', '#b59a70', '#8a8f8a'];
    let at = a, k = 0;
    while (at < b - 0.03 && k < 60) {
      const w = books ? 0.025 + hash(k, seed, 4) * 0.035 : 0.22 + hash(k, seed, 4) * 0.2, e = Math.min(b, at + w), top = y0 + (y1 - y0) * (0.6 + 0.38 * hash(k, seed, 9));
      if (hash(k, seed, 13) > (books ? 0.08 : 0.25)) s.box(books ? 'cloth' : 'plain', alongX ? [at, y0, z0] : [x0, y0, at], alongX ? [e - 0.004, top, z1] : [x1, top, e - 0.004], col(hues[Math.floor(hash(k, seed, 7) * hues.length)]));
      at = e;
      k++;
    }
  }

  private frame(o: Opening, s: Soup) {
    const t = (o.outer ? 0.3 : 0.14) / 2 + 0.02, w = 0.08, c = o.outer ? col('#e6e2d6') : TRIM;
    const put = (u0: number, u1: number, v0: number, v1: number, d = t, m = 0) =>
      s.box('plain', o.ax === 0 ? [o.c + m - d, v0, u0] : [u0, v0, o.c + m - d], o.ax === 0 ? [o.c + m + d, v1, u1] : [u1, v1, o.c + m + d], c);
    put(o.u0 - w, o.u0 + 0.02, o.v0, o.v1 + w);
    put(o.u1 - 0.02, o.u1 + w, o.v0, o.v1 + w);
    put(o.u0, o.u1, o.v1 - 0.02, o.v1 + w);
    if (o.window) put(o.u0 - w - 0.03, o.u1 + w + 0.03, o.v0 - 0.05, o.v0 + 0.01, t + 0.05);
  }
}
void DARKWOOD;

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
