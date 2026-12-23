import * as THREE from 'three';
import { LAYER, type LayerName } from './shared.ts';

/** Builds painted geometry: positions, normals, uv in metres, colour + tint mask, layer / sway / glow / metal. */
export interface Paint {
  l?: LayerName;
  c?: number;
  /** takes the instance's tint */
  t?: number;
  sway?: number;
  glow?: number;
  metal?: number;
  /** turn the grain a quarter */
  turn?: boolean;
  /** bevel size */
  b?: number;
}
const V = THREE.Vector3;
export class Geo {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  mat: number[] = [];
  idx: number[] = [];
  private M = new THREE.Matrix4();
  private NM = new THREE.Matrix3();
  private stack: THREE.Matrix4[] = [];
  private v = new V();

  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s: number | [number, number, number] = 1): this {
    this.stack.push(this.M.clone());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    this.M.multiply(new THREE.Matrix4().compose(new V(x, y, z), q, Array.isArray(s) ? new V(...s) : new V(s, s, s)));
    this.NM.getNormalMatrix(this.M);
    return this;
  }
  end(): this {
    this.M.copy(this.stack.pop()!);
    this.NM.getNormalMatrix(this.M);
    return this;
  }
  vert(p: ArrayLike<number>, n: ArrayLike<number>, u: number, w: number, c: Paint, shade = 1): number {
    this.v.set(p[0], p[1], p[2]).applyMatrix4(this.M);
    this.pos.push(this.v.x, this.v.y, this.v.z);
    this.v.set(n[0], n[1], n[2]).applyMatrix3(this.NM).normalize();
    if (!(this.v.lengthSq() > 0.5)) this.v.set(0, 1, 0);
    this.nor.push(this.v.x, this.v.y, this.v.z);
    this.uv.push(c.turn ? w : u, c.turn ? -u : w);
    const k = c.c ?? 0xffffff;
    this.col.push(((k >> 16) / 255) * shade, (((k >> 8) & 255) / 255) * shade, ((k & 255) / 255) * shade, c.t ?? 0);
    this.mat.push(LAYER[c.l ?? 'plain'], c.sway ?? 0, c.glow ?? 0, c.metal ?? 0);
    return this.pos.length / 3 - 1;
  }
  quad(a: number[], b: number[], c: number[], d: number[], p: Paint, uvs?: number[][], shade = 1, n?: number[]) {
    const e1 = new V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e2 = new V(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const nn = n ?? e1.clone().cross(e2).normalize().toArray();
    const w = e1.length(), h = e2.length(), q = uvs ?? [[0, 0], [w, 0], [w, h], [0, h]];
    const i = this.vert(a, nn, q[0][0], q[0][1], p, shade);
    this.vert(b, nn, q[1][0], q[1][1], p, shade);
    this.vert(c, nn, q[2][0], q[2][1], p, shade);
    this.vert(d, nn, q[3][0], q[3][1], p, shade);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  tri(a: number[], b: number[], c: number[], p: Paint, uvs: number[][]) {
    const n = new V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new V(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize().toArray();
    const i = this.vert(a, n, uvs[0][0], uvs[0][1], p);
    this.vert(b, n, uvs[1][0], uvs[1][1], p);
    this.vert(c, n, uvs[2][0], uvs[2][1], p);
    this.idx.push(i, i + 1, i + 2);
    return this;
  }
  /** a box with bevelled edges (the bevels catch the light) */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, p: Paint = {}, skip = ''): this {
    const b = Math.min(p.b ?? 0, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01);
    const X = [x0, x1], Y = [y0, y1], Z = [z0, z1];
    const face = (ax: number, s: number, tag: string) => {
      if (skip.includes(tag)) return;
      const pt = (u: number, w: number): number[] => {
        // u, w in {0,1}: the corner, pulled in by the bevel
        const m = ax === 0 ? [X[s], u ? Y[1] - b : Y[0] + b, w ? Z[1] - b : Z[0] + b] : ax === 1 ? [u ? X[1] - b : X[0] + b, Y[s], w ? Z[1] - b : Z[0] + b] : [u ? X[1] - b : X[0] + b, w ? Y[1] - b : Y[0] + b, Z[s]];
        return m;
      };
      const n = [0, 0, 0];
      n[ax] = s ? 1 : -1;
      const uvOf = (q: number[]) => (ax === 0 ? [q[2], q[1]] : ax === 1 ? [q[0], q[2]] : [q[0], q[1]]);
      const c = [pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1)];
      const flip = ax === 2 ? !s : ax === 0 ? !s : !!s;
      const o = flip ? [c[0], c[3], c[2], c[1]] : c;
      this.quad(o[0], o[1], o[2], o[3], p, o.map(uvOf), 1, n);
    };
    face(0, 0, 'l');
    face(0, 1, 'r');
    face(1, 0, 'b');
    face(1, 1, 't');
    face(2, 0, 'k');
    face(2, 1, 'f');
    if (b > 0) {
      const lit = 1.12;
      for (let ax = 0; ax < 3; ax++)
        for (const s of [0, 1])
          for (const t of [0, 1]) {
            const A = (ax + 1) % 3, B = (ax + 2) % 3, R = [X, Y, Z];
            const mk = (e: number, inA: boolean) => {
              const q = [0, 0, 0];
              q[ax] = e ? R[ax][1] - b : R[ax][0] + b;
              q[A] = inA ? (s ? R[A][1] - b : R[A][0] + b) : R[A][s];
              q[B] = inA ? R[B][t] : t ? R[B][1] - b : R[B][0] + b;
              return q;
            };
            const n = [0, 0, 0];
            n[A] = s ? 0.707 : -0.707;
            n[B] = t ? 0.707 : -0.707;
            const a = mk(0, false), c = mk(1, false), d = mk(1, true), e = mk(0, true);
            const cr = new V(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(new V(e[0] - a[0], e[1] - a[1], e[2] - a[2]));
            const ok = cr.x * n[0] + cr.y * n[1] + cr.z * n[2] > 0;
            const uv = (q: number[]) => [q[ax], q[A] + q[B]];
            const o = ok ? [a, c, d, e] : [a, e, d, c];
            this.quad(o[0], o[1], o[2], o[3], p, o.map(uv), lit, n);
          }
    }
    return this;
  }
  /** a tapered, optionally bent tube along a path of [x, y, z, radius] */
  tube(path: number[][], seg: number, p: Paint = {}, cap = true): this {
    const base = this.pos.length / 3;
    let len = 0;
    const up = new V(0, 1, 0), t = new V(), a = new V(), b = new V();
    path.forEach((q, i) => {
      const n = path[Math.min(path.length - 1, i + 1)], o = path[Math.max(0, i - 1)];
      t.set(n[0] - o[0], n[1] - o[1], n[2] - o[2]).normalize();
      if (i) len += Math.hypot(q[0] - path[i - 1][0], q[1] - path[i - 1][1], q[2] - path[i - 1][2]);
      a.crossVectors(Math.abs(t.y) > 0.95 ? new V(1, 0, 0) : up, t).normalize();
      b.crossVectors(t, a);
      const dr = (n[3] - o[3]) / (Math.hypot(n[0] - o[0], n[1] - o[1], n[2] - o[2]) || 1);
      for (let s = 0; s <= seg; s++) {
        const an = (s / seg) * Math.PI * 2, c = Math.cos(an), d = Math.sin(an);
        const nx = a.x * c + b.x * d, ny = a.y * c + b.y * d, nz = a.z * c + b.z * d;
        this.vert([q[0] + nx * q[3], q[1] + ny * q[3], q[2] + nz * q[3]], [nx - t.x * dr, ny - t.y * dr, nz - t.z * dr], (s / seg) * Math.PI * 2 * Math.max(0.12, path[0][3]), len, p);
      }
    });
    for (let i = 0; i < path.length - 1; i++)
      for (let s = 0; s < seg; s++) {
        const q = base + i * (seg + 1) + s, r = q + seg + 1;
        this.idx.push(q, q + 1, r + 1, q, r + 1, r);
      }
    if (cap)
      for (const e of [0, path.length - 1]) {
        const q = path[e], m = path[e ? e - 1 : 1], n = new V(q[0] - m[0], q[1] - m[1], q[2] - m[2]).normalize().toArray();
        const c = this.vert([q[0], q[1], q[2]], n, 0, 0, p), r0 = base + e * (seg + 1);
        const ring: number[] = [];
        for (let s = 0; s <= seg; s++) {
          const o = (r0 + s) * 3;
          // (already in world space: undo the stack's matrix by writing straight in)
          this.pos.push(this.pos[o], this.pos[o + 1], this.pos[o + 2]);
          this.nor.push(...this.nor.slice(c * 3, c * 3 + 3));
          const an = (s / seg) * Math.PI * 2;
          this.uv.push(Math.cos(an) * q[3], Math.sin(an) * q[3]);
          this.col.push(...this.col.slice(c * 4, c * 4 + 4));
          this.mat.push(...this.mat.slice(c * 4, c * 4 + 4));
          ring.push(this.pos.length / 3 - 1);
        }
        for (let s = 0; s < seg; s++) e ? this.idx.push(c, ring[s], ring[s + 1]) : this.idx.push(c, ring[s + 1], ring[s]);
      }
    return this;
  }
  cyl(x: number, y0: number, z: number, r0: number, r1: number, h: number, seg: number, p: Paint = {}): this {
    return this.tube([[x, y0, z, r0], [x, y0 + h, z, r1]], seg, p);
  }
  /** a turned profile [radius, y] round the y axis */
  lathe(prof: number[][], seg: number, p: Paint | ((i: number) => Paint) = {}): this {
    const base = this.pos.length / 3;
    let len = 0;
    prof.forEach((q, i) => {
      const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
      if (i) len += Math.hypot(q[0] - prof[i - 1][0], q[1] - prof[i - 1][1]);
      const pp = typeof p === 'function' ? p(i) : p;
      for (let s = 0; s <= seg; s++) {
        const an = (s / seg) * Math.PI * 2, c = Math.cos(an), d = Math.sin(an);
        this.vert([c * q[0], q[1], d * q[0]], [(c * dy) / l, -dr / l, (d * dy) / l], an * Math.max(0.3, prof[0][0]), len, pp);
      }
    });
    for (let i = 0; i < prof.length - 1; i++)
      for (let s = 0; s < seg; s++) {
        const q = base + i * (seg + 1) + s, r = q + seg + 1;
        this.idx.push(q, r + 1, q + 1, q, r, r + 1);
      }
    return this;
  }
  /** a lumpy ball (rocks, sacks): `f` displaces the radius by direction */
  ball(x: number, y: number, z: number, r: number | [number, number, number], d: number, p: Paint = {}, f?: (n: THREE.Vector3) => number, flat = false): this {
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, d);
    const R = Array.isArray(r) ? r : [r, r, r];
    const P = g.getAttribute('position') as THREE.BufferAttribute, n = new V();
    for (let i = 0; i < P.count; i++) {
      n.fromBufferAttribute(P, i).normalize();
      const k = f ? f(n) : 1;
      P.setXYZ(i, n.x * R[0] * k, n.y * R[1] * k, n.z * R[2] * k);
    }
    g.computeVertexNormals();
    if (!flat) {
      // weld for smooth normals
      const m = new Map<string, THREE.Vector3>(), K = (i: number) => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`, Q = g.getAttribute('normal');
      for (let i = 0; i < P.count; i++) (m.get(K(i)) ?? m.set(K(i), new V()).get(K(i))!).add(n.fromBufferAttribute(Q as THREE.BufferAttribute, i));
      for (let i = 0; i < P.count; i++) {
        const q = m.get(K(i))!.clone().normalize();
        Q.setXYZ(i, q.x, q.y, q.z);
      }
    }
    const Q = g.getAttribute('normal');
    for (let i = 0; i < P.count; i += 3) {
      const fn = [0, 1, 2].reduce((a, k) => a.add(n.fromBufferAttribute(Q as THREE.BufferAttribute, i + k)), new V());
      const ax = Math.abs(fn.x) > Math.abs(fn.y) && Math.abs(fn.x) > Math.abs(fn.z) ? 0 : Math.abs(fn.y) > Math.abs(fn.z) ? 1 : 2;
      for (let k = 0; k < 3; k++) {
        const a = [P.getX(i + k) + x, P.getY(i + k) + y, P.getZ(i + k) + z];
        this.idx.push(this.vert(a, [Q.getX(i + k), Q.getY(i + k), Q.getZ(i + k)], ax === 0 ? a[2] : a[0], ax === 1 ? a[2] : a[1], p));
      }
    }
    g.dispose();
    return this;
  }
  /** `small`: normals, colours and the rest in as few bytes as will do (for what there are hundreds of kinds of) */
  /**
   * Marks what may fade when it's right in front of the eye (a quarter on top of the layer's number; `open` in world.ts reads it): with a depth, whatever
   * sticks out from a wall further than that; without, the whole thing, if it's thin enough for the camera to go past it
   */
  juts(from = 0): this {
    const P = this.pos, n = P.length / 3;
    if (!from) {
      const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], P[i * 3 + k])), (hi[k] = Math.max(hi[k], P[i * 3 + k]));
      if (Math.max(hi[0] - lo[0], hi[2] - lo[2]) >= 1.15 && hi[1] - lo[1] >= 0.6) return this;
    }
    for (let i = 0; i < n; i++) if (!from || Math.abs(P[i * 3 + 2]) > from) this.mat[i * 4] += 0.25;
    return this;
  }
  build(small = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    if (small) {
      const n = this.pos.length / 3, nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), mat = new Uint16Array(n * 4), H = THREE.DataUtils.toHalfFloat;
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) (nor[i * 4 + k] = Math.round(this.nor[i * 3 + k] * 127)), (col[i * 4 + k] = Math.min(255, Math.round(this.col[i * 4 + k] * 255)));
        col[i * 4 + 3] = Math.round(this.col[i * 4 + 3] * 255);
        for (let k = 0; k < 4; k++) mat[i * 4 + k] = H(this.mat[i * 4 + k]);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
      g.setAttribute('aMat', new THREE.Float16BufferAttribute(mat, 4));
      g.setIndex(this.idx);
      g.computeBoundingSphere();
      return g;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
