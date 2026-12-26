import type { MeshData, Paint, RGB } from './types';
/** Growing vertex buffers and the few shapes a facade is made of. All positions are local to the piece's corner. */
export type V3 = [number, number, number];
const grow = <T extends Float32Array | Int8Array | Uint8Array | Int16Array | Uint32Array>(a: T, n: number): T => { const b = new (a.constructor as any)(Math.max(n, a.length * 2)); b.set(a); return b; };
const clampS = (v: number) => (v < -32767 ? -32767 : v > 32767 ? 32767 : v);
export class Buf {
  pos = new Float32Array(3 * 4096); nrm = new Int8Array(4 * 4096); col = new Uint8Array(4 * 4096); uv = new Int16Array(2 * 4096); dat = new Uint8Array(4 * 4096); ext: Uint8Array | null; cell: Uint8Array | null; idx = new Uint32Array(3 * 8192); nv = 0; ni = 0;
  /** `cell`: also write the cell of every vertex (pieces that hold several cells) */
  constructor(cell = false, ext = false) { this.cell = cell ? new Uint8Array(4 * 4096) : null; this.ext = ext ? new Uint8Array(4 * 4096) : null; }
  /** pieces, for drawing only what is seen (gfx/parts.ts): where each begins, its house, the wall it lies on (nx, nz, distance; 0, 0 = seen from all sides) */ parts: number[] = [];
  mark(who: number, nx = 0, nz = 0, d = 0, anew = false) { const p = this.parts, k = p.length - 5; if (k >= 0 && p[k] === this.ni) p.length = k; else if (!anew && k >= 0 && p[k + 1] === who && p[k + 2] === nx && p[k + 3] === nz && p[k + 4] === d) return; p.push(this.ni, who, nx, nz, d); }
  /** six numbers a piece: start, count, house, nx, nz, distance; and its box */ private cut() { const p = this.parts, out: number[] = [], box: number[] = []; for (let k = 0; k < p.length; k += 5) { const a = p[k], e = k + 5 < p.length ? p[k + 5] : this.ni; if (e <= a) continue; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = a; i < e; i++) { const v = this.idx[i] * 3, x = this.pos[v], y = this.pos[v + 1], z = this.pos[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } out.push(a, e - a, p[k + 1], p[k + 2], p[k + 3], p[k + 4]); box.push(x0, y0, z0, x1, y1, z1); } return { parts: Float64Array.from(out), boxes: Float32Array.from(box) }; }
  cc: [number, number] = [0, 0]; e4: [number, number, number, number] = [0, 0, 0, 0];
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, nw: number, r: number, g: number, b: number, a: number, u: number, v: number, d0: number, d1: number, d2: number, d3: number): number {
    const n = this.nv++; if ((n + 1) * 3 > this.pos.length) { const m = n + 1; this.pos = grow(this.pos, m * 3); this.nrm = grow(this.nrm, m * 4); this.col = grow(this.col, m * 4); this.uv = grow(this.uv, m * 2); this.dat = grow(this.dat, m * 4); if (this.ext) this.ext = grow(this.ext, m * 4); if (this.cell) this.cell = grow(this.cell, m * 4); }
    let i = n * 3; this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z; i = n * 4; this.nrm[i] = nx * 127; this.nrm[i + 1] = ny * 127; this.nrm[i + 2] = nz * 127; this.nrm[i + 3] = nw * 127; this.col[i] = r; this.col[i + 1] = g; this.col[i + 2] = b; this.col[i + 3] = a; this.dat[i] = d0; this.dat[i + 1] = d1; this.dat[i + 2] = d2; this.dat[i + 3] = d3; this.uv[n * 2] = clampS(u); this.uv[n * 2 + 1] = clampS(v);
    if (this.ext) { this.ext[i] = this.e4[0]; this.ext[i + 1] = this.e4[1]; this.ext[i + 2] = this.e4[2]; this.ext[i + 3] = this.e4[3]; } if (this.cell) { this.cell[i] = this.cc[0]; this.cell[i + 1] = this.cc[1]; } return n;
  }
  tri(a: number, b: number, c: number) { if (this.ni + 3 > this.idx.length) this.idx = grow(this.idx, this.ni + 3); this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  done(): MeshData | null { const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < this.nv * 3; i += 3) for (let k = 0; k < 3; k++) { const v = this.pos[i + k]; if (v < B[k]) B[k] = v; if (v > B[k + 3]) B[k + 3] = v; } return this.ni ? { box: B, pos: this.pos.slice(0, this.nv * 3), nrm: this.nrm.slice(0, this.nv * 4), col: this.col.slice(0, this.nv * 4), uv: this.uv.slice(0, this.nv * 2), dat: this.dat.slice(0, this.nv * 4), ...(this.ext ? { ext: this.ext.slice(0, this.nv * 4) } : {}), ...(this.cell ? { cell: this.cell.slice(0, this.nv * 4) } : {}), idx: this.idx.slice(0, this.ni), ...this.cut() } : null; }
}
/** Painted solid surfaces. `m` = paint in use; ao/grime = shade and dirt of the next faces at their foot and at their top (0..1) */
export class Solid extends Buf {
  m: Paint = { l: 0, c: [255, 255, 255] }; ao0 = 1; ao1 = 1; gr0 = 0; gr1 = 0; seed = 0; /** how neglected the building is, times the dirt asked for */ dirt = 1;
  use(m: Paint) { this.m = m; return this; }
  /** shade foot, shade top, dirt foot, dirt top */ shade(a0 = 1, a1 = 1, g0 = 0, g1 = 0) { this.ao0 = a0; this.ao1 = a1; this.gr0 = g0; this.gr1 = g1; return this; }
  p(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, top: number): number { const m = this.m, ao = this.ao0 + (this.ao1 - this.ao0) * top, gr = (this.gr0 + (this.gr1 - this.gr0) * top) * this.dirt; return this.vert(x, y, z, nx, ny, nz, gr, m.c[0], m.c[1], m.c[2], ao * 255, u * 100, v * 100, m.l, m.e ?? 0, m.g ?? 0, this.seed); }
  /** four corners, counter-clockwise seen from outside, flat normal, texture upright on walls */
  quad(a: V3, b: V3, c: V3, d: V3, u?: [number, number, number, number, number, number, number, number]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); if (L < 1e-7) return; nx /= L; ny /= L; nz /= L;
    let q = u; if (!q) { const f = uvOf(nx, ny, nz); q = [...f(a), ...f(b), ...f(c), ...f(d)] as any; }
    const i = this.p(a[0], a[1], a[2], nx, ny, nz, q![0], q![1], 0); this.p(b[0], b[1], b[2], nx, ny, nz, q![2], q![3], 0); this.p(c[0], c[1], c[2], nx, ny, nz, q![4], q![5], 1); this.p(d[0], d[1], d[2], nx, ny, nz, q![6], q![7], 1); this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
  }
  /** flat polygon [x,z,...] with its triangles, looking up or down */
  flat(p: number[], tri: ArrayLike<number>, y: number, up = true) { const s = this.nv; for (let i = 0; i < p.length; i += 2) this.p(p[i], y, p[i + 1], 0, up ? 1 : -1, 0, p[i], p[i + 1], 1); for (let i = 0; i < tri.length; i += 3) up ? this.tri(s + tri[i], s + tri[i + 1], s + tri[i + 2]) : this.tri(s + tri[i], s + tri[i + 2], s + tri[i + 1]); }
  /** upright post, r at foot and top, smooth sides */
  post(x: number, z: number, y0: number, y1: number, r0: number, r1 = r0, n = 10, cap = false) { const s = this.nv; for (let i = 0; i <= n; i++) { const a = i / n * 6.28318, c = Math.cos(a), k = Math.sin(a), u = a * r0; this.p(x + c * r0, y0, z + k * r0, c, 0, k, u, y0, 0); this.p(x + c * r1, y1, z + k * r1, c, 0, k, u, y1, 1); } for (let i = 0; i < n; i++) { const q = s + i * 2; this.tri(q, q + 1, q + 3); this.tri(q, q + 3, q + 2); }
    if (cap) { const t = this.nv; for (let i = 0; i < n; i++) { const a = i / n * 6.28318; this.p(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1, 0, 1, 0, x + Math.cos(a) * r1, z + Math.sin(a) * r1, 1); } for (let i = 1; i < n - 1; i++) this.tri(t, t + i + 1, t + i); } }
}
/** texture directions for a plane: along the wall and up it, or east and south when lying */
export function uvOf(nx: number, ny: number, nz: number): (p: V3) => [number, number] { if (Math.abs(ny) > .92) return (p) => [p[0], p[2]]; const l = Math.hypot(nx, nz), tx = nz / l, tz = -nx / l, bx = ny * -tz * -1, k = -ny; /* up the slope = n x t */ const ux = k * nx / l, uz = k * nz / l; void bx; return (p) => [p[0] * tx + p[2] * tz, p[1] * l + p[0] * ux + p[2] * uz]; }
/** Glass: a window onto a room. uv = place along the row of rooms, one unit a room (x1000), dat = room width x16, height x32, depth x8, picture; ext = kind, seed, chance of light, horizon opposite */
export class Glass extends Buf {
  constructor() { super(false, true); }
  pane(P: V3[], n: V3, uv: number[], room: Room) { const s = this.nv; this.e4 = [room.kind, room.seed & 255, (room.lit ?? .4) * 255, Math.min(255, (room.hor ?? .5) * 128)]; for (let i = 0; i < P.length; i++) this.vert(P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], room.warp ?? .5, room.tint[0], room.tint[1], room.tint[2], (room.f0 ?? .3) * 255, uv[i * 2] * 1000, uv[i * 2 + 1] * 1000, Math.min(255, room.w * 16), Math.min(255, room.h * 32), Math.min(255, room.d * 8), room.pic); for (let i = 1; i < P.length - 1; i++) this.tri(s, s + i, s + i + 1); }
}
export interface Room { w: number; h: number; d: number; pic: number; /** 0 bare, 1 sheer curtains, 2 drapes at the sides, 3 blinds, 4 roller shade part way, 5 shop front (always lit in the evening), 6 tinted tower glass */ kind: number; seed: number; tint: RGB; /** mirror strength head-on */ f0?: number; lit?: number; hor?: number; warp?: number }
/** Letters and pictures from the sign sheet. col.a = glow at night, dat.x = 1: clear glass (screen-door), 0 letters */
export class Sign extends Buf {
  constructor(cell = false) { super(cell); }
  card(a: V3, b: V3, c: V3, d: V3, r: number[], col: RGB, glow = 0, mode = 0, day = 0, /** picture of the wall paintings (mode 3) */ pic = 0) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L; const s = this.nv, k = 32767, q = [a, b, c, d], U = [r[0], r[2], r[2], r[0]], V = [r[3], r[3], r[1], r[1]]; for (let i = 0; i < 4; i++) this.vert(q[i][0], q[i][1], q[i][2], nx, ny, nz, 0, col[0], col[1], col[2], glow * 255, U[i] * k, V[i] * k, mode, day * 255, pic, 0); this.tri(s, s + 1, s + 2); this.tri(s, s + 2, s + 3); }
}
/** A flat stretch of wall: u runs along it (to the right seen from outside), y up, d = out of the wall */
export class Frame {
  tx: number; tz: number; nx: number; nz: number; L: number;
  constructor(public x: number, public z: number, x1: number, z1: number, /** where u starts in the texture */ public u0 = 0) { const dx = x1 - x, dz = z1 - z; this.L = Math.hypot(dx, dz) || 1e-6; this.tx = dx / this.L; this.tz = dz / this.L; this.nx = -this.tz; this.nz = this.tx; }
  at(u: number, y: number, d: number): V3 { return [this.x + this.tx * u + this.nx * d, y, this.z + this.tz * u + this.nz * d]; }
  /** upright rectangle facing out */ face(g: Solid, u0: number, u1: number, y0: number, y1: number, d = 0) { if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return; const o = this.u0; g.quad(this.at(u0, y0, d), this.at(u1, y0, d), this.at(u1, y1, d), this.at(u0, y1, d), [o + u0, y0, o + u1, y0, o + u1, y1, o + u0, y1]); }
  /** box; faces: 1 front, 2 top, 4 below, 8 left end, 16 right end, 32 back */
  box(g: Solid, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, f = 31) { const A = (u: number, y: number, d: number) => this.at(u, y, d), o = this.u0;
    if (f & 1) g.quad(A(u0, y0, d1), A(u1, y0, d1), A(u1, y1, d1), A(u0, y1, d1), [o + u0, y0, o + u1, y0, o + u1, y1, o + u0, y1]);
    if (f & 2) g.quad(A(u0, y1, d1), A(u1, y1, d1), A(u1, y1, d0), A(u0, y1, d0), [o + u0, d1, o + u1, d1, o + u1, d0, o + u0, d0]);
    if (f & 4) g.quad(A(u0, y0, d0), A(u1, y0, d0), A(u1, y0, d1), A(u0, y0, d1), [o + u0, d0, o + u1, d0, o + u1, d1, o + u0, d1]);
    if (f & 8) g.quad(A(u0, y0, d0), A(u0, y0, d1), A(u0, y1, d1), A(u0, y1, d0), [d0, y0, d1, y0, d1, y1, d0, y1]);
    if (f & 16) g.quad(A(u1, y0, d1), A(u1, y0, d0), A(u1, y1, d0), A(u1, y1, d1), [d1, y0, d0, y0, d0, y1, d1, y1]);
    if (f & 32) g.quad(A(u1, y0, d0), A(u0, y0, d0), A(u0, y1, d0), A(u1, y1, d0)); }
  /** letters on the wall: centre, height; `deep` > 0 = solid letters standing off it */
  card(s: Sign, r: number[], u: number, y: number, d: number, h: number, col: RGB, glow = 0, deep = 0, day = 0) { const w = h * r[4] / 2, n = deep ? 4 : 1; for (let i = 0; i < n; i++) { const q = i === n - 1 ? 1 : .55, e = d + (n > 1 ? deep * i / (n - 1) : 0); s.card(this.at(u - w, y, e), this.at(u + w, y, e), this.at(u + w, y + h, e), this.at(u - w, y + h, e), r, q === 1 ? col : [col[0] * q, col[1] * q, col[2] * q], q === 1 ? glow : glow * .35, 0, day); } }
}
/** a line of wall (several short pieces that turn gently count as one): points, running length, corner directions */
export class Path {
  s: number[] = [0]; mx: number[] = []; mz: number[] = []; L: number; n: number; straight: boolean; closed: boolean;
  constructor(public p: number[] /* x,z.. */, closed = false) { this.closed = closed; if (closed) { p = this.p = [...p, p[0], p[1]]; } const n = this.n = p.length / 2; for (let i = 1; i < n; i++) this.s.push(this.s[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1])); this.L = this.s[n - 1]; const N = (i: number): [number, number] => { const dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; }; let st = true;
    for (let i = 0; i < n; i++) { const a = N(i > 0 ? i - 1 : closed ? n - 2 : 0), b = N(i < n - 1 ? i : closed ? 0 : n - 2), x = a[0] + b[0], z = a[1] + b[1], k = x * a[0] + z * a[1]; const q = Math.min(3, 1 / Math.max(.25, k)); this.mx.push(x * q); this.mz.push(z * q); if (i > 0 && i < n - 1 && a[0] * b[0] + a[1] * b[1] < .9995) st = false; } this.straight = st && !closed; }
  /** point at u along, d out */
  at(u: number, d = 0): [number, number] { let i = 1; while (i < this.n - 1 && this.s[i] < u) i++; const k = (u - this.s[i - 1]) / ((this.s[i] - this.s[i - 1]) || 1), p = this.p, a = i - 1; return [p[a * 2] + (p[i * 2] - p[a * 2]) * k + d * (this.mx[a] + (this.mx[i] - this.mx[a]) * k), p[a * 2 + 1] + (p[i * 2 + 1] - p[a * 2 + 1]) * k + d * (this.mz[a] + (this.mz[i] - this.mz[a]) * k)]; }
  /** the flat stretch between two places on it */ frame(u0: number, u1: number, d = 0): Frame { const a = this.at(u0, d), b = this.at(u1, d); return new Frame(a[0], a[1], b[0], b[1], u0); }
  cuts(u0: number, u1: number): number[] { const o = [u0]; for (const s of this.s) if (s > u0 + .02 && s < u1 - .02) o.push(s); o.push(u1); return o; }
  /** pulls a closed or open outline [d0,y0,d1,y1,..] (going round it anticlockwise seen from its left end) along the path: ledges, slabs, rails, tubes, cornices */
  sweep(g: Solid, prof: number[], u0 = 0, u1 = this.L, o: { shut?: boolean; caps?: boolean; smooth?: boolean } = {}) {
    const c = this.cuts(u0, u1), m = prof.length / 2, k = o.shut === false ? m - 1 : m; let run = 0;
    for (let j = 0; j < k; j++) { const a = j * 2, b = ((j + 1) % m) * 2, d0 = prof[a], y0 = prof[a + 1], d1 = prof[b], y1 = prof[b + 1], l = Math.hypot(d1 - d0, y1 - y0); if (l < 1e-5) continue; const nd = (y1 - y0) / l, ny = -(d1 - d0) / l; // outward of the profile (it runs up on the outside)
      let prev = -1; for (let i = 0; i < c.length - 1; i++) { const p0 = this.at(c[i], d0), p1 = this.at(c[i + 1], d0), q0 = this.at(c[i], d1), q1 = this.at(c[i + 1], d1), f = new Frame(...this.at(c[i]), ...this.at(c[i + 1])), nx = f.nx * nd, nz = f.nz * nd; const vv = Math.abs(nd) > .5 ? [y0, y1] : [run, run + l];
        const n0 = o.smooth !== false && !this.straight ? this.dir(c[i]) : [f.nx, f.nz], n1 = o.smooth !== false && !this.straight ? this.dir(c[i + 1]) : [f.nx, f.nz]; void nx; void nz; void prev;
        const s = g.p(p0[0], y0, p0[1], n0[0] * nd, ny, n0[1] * nd, c[i], vv[0], 0); g.p(p1[0], y0, p1[1], n1[0] * nd, ny, n1[1] * nd, c[i + 1], vv[0], 0); g.p(q1[0], y1, q1[1], n1[0] * nd, ny, n1[1] * nd, c[i + 1], vv[1], 1); g.p(q0[0], y1, q0[1], n0[0] * nd, ny, n0[1] * nd, c[i], vv[1], 1); g.tri(s, s + 1, s + 2); g.tri(s, s + 2, s + 3); prev = s; } run += l; }
    if (o.caps !== false && !(this.closed && u1 - u0 > this.L - .05)) for (const e of [0, 1]) { const u = e ? u1 : u0, f = new Frame(...this.at(e ? c[c.length - 2] : c[0]), ...this.at(e ? c[c.length - 1] : c[1])), sg = e ? 1 : -1, s = g.nv; for (let j = 0; j < m; j++) { const q = this.at(u, prof[j * 2]); g.p(q[0], prof[j * 2 + 1], q[1], f.tx * sg, 0, f.tz * sg, prof[j * 2], prof[j * 2 + 1], 1); } for (let j = 1; j < m - 1; j++) e ? g.tri(s, s + j + 1, s + j) : g.tri(s, s + j, s + j + 1); }
  }
  /** the wall itself between two heights, following the bend with soft shading */ wall(g: Solid, u0: number, u1: number, y0: number, y1: number) { if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return; const c = this.cuts(u0, u1); for (let i = 0; i < c.length - 1; i++) { const a = this.at(c[i]), b = this.at(c[i + 1]), n = this.straight ? null : this.dir(c[i] + 1e-4), m = this.straight ? null : this.dir(c[i + 1] - 1e-4); if (!n || !m) { new Frame(a[0], a[1], b[0], b[1], c[i]).face(g, 0, c[i + 1] - c[i], y0, y1); continue; } const s = g.p(a[0], y0, a[1], n[0], 0, n[1], c[i], y0, 0); g.p(b[0], y0, b[1], m[0], 0, m[1], c[i + 1], y0, 0); g.p(b[0], y1, b[1], m[0], 0, m[1], c[i + 1], y1, 1); g.p(a[0], y1, a[1], n[0], 0, n[1], c[i], y1, 1); g.tri(s, s + 1, s + 2); g.tri(s, s + 2, s + 3); } }
  /** the sliver between the bend and a flat window in it, at a height, seen from above or below */ sliver(g: Solid, u0: number, u1: number, y: number, up: boolean) { const c = this.cuts(u0, u1); if (c.length < 3) return; const p: number[] = []; for (const u of c) p.push(...this.at(u)); const n = c.length, t: number[] = []; for (let i = 1; i < n - 1; i++) t.push(0, i, i + 1); g.flat(p, t, y, up); }
  /** corner-averaged direction out of the wall at u, for round corners */
  dir(u: number): [number, number] { let i = 1; while (i < this.n - 1 && this.s[i] < u) i++; const k = (u - this.s[i - 1]) / ((this.s[i] - this.s[i - 1]) || 1), a = i - 1, sharp = (j: number) => this.mx[j] ** 2 + this.mz[j] ** 2 > 1.12; const f = new Frame(this.p[a * 2], this.p[a * 2 + 1], this.p[i * 2], this.p[i * 2 + 1]), A = sharp(a) ? [f.nx, f.nz] : [this.mx[a], this.mz[a]], B = sharp(i) ? [f.nx, f.nz] : [this.mx[i], this.mz[i]], x = A[0] + (B[0] - A[0]) * k, z = A[1] + (B[1] - A[1]) * k, l = Math.hypot(x, z) || 1; return [x / l, z / l]; }
}
/* ---- polygons: x,z lists, counter-clockwise seen from above ---- */
export function area(p: number[]): number { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i + 1] * p[j] - p[i] * p[j + 1]; } return a / 2; }
export function inside(p: number[], x: number, z: number): boolean { let r = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; }
export function edgeDist(p: number[], x: number, z: number): number { let b = 1e9; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l)); b = Math.min(b, Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z)); } return b; }
/** moves every wall in by d (out when negative). null when a wall would vanish or turn round */
export function inset(p: number[], d: number): number[] | null {
  const n = p.length / 2, N: number[] = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1], l = Math.hypot(dx, dz) || 1; N.push(-dz / l, dx / l); } const o: number[] = [];
  for (let i = 0; i < n; i++) { const h = (i + n - 1) % n, ax = N[h * 2], az = N[h * 2 + 1], bx = N[i * 2], bz = N[i * 2 + 1], x = ax + bx, z = az + bz, k = x * ax + z * az; if (k < .08) return null; o.push(p[i * 2] - x * d / k, p[i * 2 + 1] - z * d / k); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = o[j * 2] - o[i * 2], dz = o[j * 2 + 1] - o[i * 2 + 1], ex = p[j * 2] - p[i * 2], ez = p[j * 2 + 1] - p[i * 2 + 1]; if (dx * ex + dz * ez < 0) return null; }
  return (d < 0 || area(o) > 0) && !crosses(o) ? o : null;
}
function crosses(p: number[]): boolean { const n = p.length / 2; if (n > 60) return false; const c = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => (bx - ax) * (z - az) - (bz - az) * (x - ax); for (let i = 0; i < n; i++) for (let k = i + 2; k < n; k++) { if (i === 0 && k === n - 1) continue; const a = i * 2, b = (i + 1) % n * 2, d = k * 2, e = (k + 1) % n * 2; if (c(p[a], p[a + 1], p[b], p[b + 1], p[d], p[d + 1]) * c(p[a], p[a + 1], p[b], p[b + 1], p[e], p[e + 1]) < -1e-9 && c(p[d], p[d + 1], p[e], p[e + 1], p[a], p[a + 1]) * c(p[d], p[d + 1], p[e], p[e + 1], p[b], p[b + 1]) < -1e-9) return true; } return false; }
/** the deepest inset that still works, up to max */
export function deepest(p: number[], max: number): [number, number[]] { let a = 0, b = max, q = p; const t = inset(p, max); if (t) return [max, t]; for (let i = 0; i < 9; i++) { const m = (a + b) / 2, r = inset(p, m); if (r) { a = m; q = r; } else b = m; } return [a, q]; }
/** the place inside farthest from the walls */
export const centre = (p: number[]): [number, number] => { let b: [number, number] = [p[0], p[1]], m = -1, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const x = x0 + (x1 - x0) * i / 8, z = z0 + (z1 - z0) * j / 8; if (inside(p, x, z)) { const d = edgeDist(p, x, z); if (d > m) { m = d; b = [x, z]; } } } return b; };
