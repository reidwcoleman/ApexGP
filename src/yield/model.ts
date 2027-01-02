/** a car as it comes out of its file, and which physics nodes each bit of it hangs on */
import type { BodyDef } from './sim/types.ts'
export interface Model { def: BodyDef & { nv: number; nt: number; paint: number[]; steerC: number[][] }; pos: Int16Array; nrm: Int8Array; mat: Uint8Array; part: Uint8Array; idx: Uint32Array }
/** some servers unpack a .gz on the way, some do not */
export async function gz(url: string) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  return b
}
export async function unpack(url: string): Promise<Model> {
  const b = await gz(url)
  const hl = new Uint32Array(b.buffer, 0, 1)[0], def = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))), nv = def.nv, nt = def.nt; let o = 4 + hl; const P = new Int16Array(b.buffer, o, nv * 3); o += nv * 6; const N = new Int8Array(b.buffer, o, nv * 4); o += nv * 4; const mat = b.slice(o, o + nv); o += nv; const part = b.slice(o, o + nv); o += nv; o = (o + 3) & ~3; const D = new Uint32Array(b.buffer, o, nt * 3), idx = new Uint32Array(nt * 3); let a = 0; for (let i = 0; i < D.length; i++) { const z = D[i]; a += (z >>> 1) ^ -(z & 1); idx[i] = a }
  const pos = new Int16Array(nv * 4), nrm = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) { for (let c = 0; c < 3; c++) { pos[i * 4 + c] = P[c * nv + i]; nrm[i * 4 + c] = N[c * nv + i] } nrm[i * 4 + 3] = N[3 * nv + i] } return { def, pos, nrm, mat, part, idx }
}
const GROUPS: Record<string, string[]> = { body: ['b'], hood: ['hood'], trunk: ['trunk'], bed: ['bed'], nose: ['nose'], doorFL: ['dFL'], doorFR: ['dFR'], doorRL: ['dRL'], doorRR: ['dRR'], fenderL: ['fL'], fenderR: ['fR'], bumperF: ['bF'], bumperR: ['bR'], core: ['core'], radiator: ['core'], engine: ['engine'], gearbox: ['engine'], lampL: ['core', 'fL'], lampR: ['core', 'fR'] }
export function groupsOf(part: string, all: string[]): string[] { let g: string[] | undefined = GROUPS[part]; if (part.startsWith('glass_')) g = GROUPS[part.slice(6)]; if (part === 'glassR') g = all.includes('bed') ? ['b'] : undefined; if (part === 'tailL' || part === 'tailR') g = all.includes('bed') ? ['bed'] : ['b']; return (g ?? ['b']).filter(x => all.includes(x)) }
/** four nodes and their shares for every vertex */
export function bind(m: Model, rest: number[][] = m.def.pos, glassRear = false): { I: Uint16Array; W: Uint8Array } {
  const nv = m.def.nv, I = new Uint16Array(nv * 4), W = new Uint8Array(nv * 4), G = m.def.groups, all = [...new Set(G)], sets = m.def.parts.map(p => { let g = groupsOf(p, all); if (p === 'glassR' && glassRear) g = ['trunk']; const s: number[] = []; G.forEach((x, i) => { if (g.includes(x)) s.push(i) }); return s }), P = m.pos, bd = new Float64Array(5), bi = new Int32Array(5)
  for (let v = 0; v < nv; v++) {
    const x = P[v * 4] / 5000, y = P[v * 4 + 1] / 5000, z = P[v * 4 + 2] / 5000, s = sets[m.part[v]]; bd.fill(1e9); bi.fill(s[0] ?? 0)
    for (let q = 0; q < s.length; q++) { const r = rest[s[q]], dx = x - r[0], dy = y - r[1], dz = z - r[2], d = dx * dx + dy * dy + dz * dz; if (d >= bd[4]) continue; let k = 4; while (k > 0 && bd[k - 1] > d) { bd[k] = bd[k - 1]; bi[k] = bi[k - 1]; k-- } bd[k] = d; bi[k] = s[q] }
    const R = Math.sqrt(Math.min(bd[4], 4)) + .02; let t = 0; const w = [0, 0, 0, 0]; for (let k = 0; k < 4; k++) { const d = Math.sqrt(bd[k]); w[k] = d < R ? ((1 - d / R) / (d + .03)) ** 2 : 0; t += w[k] } let l = 255; for (let k = 3; k >= 0; k--) { const q = k ? Math.round(w[k] / (t || 1) * 255) : l; W[v * 4 + k] = q; l -= q; I[v * 4 + k] = bi[k] }
  }
  return { I, W }
}
/** how the neighbourhood of every node is stretched and turned: an affine map from the car as built to where it is now */
export class Flex {
  n: number; rest: Float32Array; start: Int32Array; nb: Int32Array; g: Float32Array; e: Float32Array; flat: Float32Array; out: Float32Array
  constructor(def: BodyDef) {
    const n = this.n = def.pos.length, P = def.pos; this.rest = Float32Array.from(P.flat()); this.start = new Int32Array(n + 1); const nb: number[] = [], g: number[] = []; this.e = new Float32Array(n * 9); this.flat = new Float32Array(n); this.out = new Float32Array(n * 16)
    for (let i = 0; i < n; i++) {
      const c = P.map((p, j) => [Math.hypot(p[0] - P[i][0], p[1] - P[i][1], p[2] - P[i][2]), j]).filter(q => q[1] !== i && def.groups[q[1]] === def.groups[i]).sort((a, b) => a[0] - b[0]).slice(0, 11), R = (c[Math.min(6, c.length - 1)]?.[0] ?? 1) * 1.2, M = [0, 0, 0, 0, 0, 0], ds: number[][] = [], ws: number[] = []
      for (const [d, j] of c) { const w = Math.exp(-d * d / R / R * 1.5), q = [P[j][0] - P[i][0], P[j][1] - P[i][1], P[j][2] - P[i][2]]; ds.push(q); ws.push(w); M[0] += w * q[0] * q[0]; M[1] += w * q[1] * q[1]; M[2] += w * q[2] * q[2]; M[3] += w * q[0] * q[1]; M[4] += w * q[0] * q[2]; M[5] += w * q[1] * q[2] }
      const [val, vec] = eig(M), top = val[0] || 1, mu = top * .012, inv = val.map((v, r) => r < 2 && v > top * .0015 ? 1 / v : v / (v * v + mu * mu)), keep = val[2] * inv[2]
      // vec rows: longest, middle, thinnest direction. What the neighbours cannot tell (the thin one) comes from the cross product
      let [a, b] = [vec[0], vec[1]]; const t = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; this.e.set([...a, ...b, ...t], i * 9); this.flat[i] = 1 - keep
      c.forEach(([, j], k) => { const q = ds[k], w = ws[k], o = [0, 0, 0]; for (let r = 0; r < 3; r++) { const s = (q[0] * vec[r][0] + q[1] * vec[r][1] + q[2] * vec[r][2]) * inv[r] * w; for (let h = 0; h < 3; h++) o[h] += s * vec[r][h] } nb.push(j); g.push(...o) }); this.start[i + 1] = nb.length
    }
    this.nb = Int32Array.from(nb); this.g = Float32Array.from(g)
  }
  /** p: positions now (from `at`), o: what is subtracted. out: per node 3 rows (f f f t) and one of (damage, 0, 0, 0) */
  run(p: Float32Array, at: number, ox: number, oy: number, oz: number, hurt: Float32Array, ha: number) {
    const { n, start, nb, g, e, flat, out, rest } = this
    for (let i = 0; i < n; i++) {
      const k = at + i * 3, x = p[k], y = p[k + 1], z = p[k + 2]; let a = 0, b = 0, c = 0, d = 0, f = 0, h = 0, l = 0, m = 0, q = 0
      for (let s = start[i]; s < start[i + 1]; s++) { const j = at + nb[s] * 3, dx = p[j] - x, dy = p[j + 1] - y, dz = p[j + 2] - z, gx = g[s * 3], gy = g[s * 3 + 1], gz = g[s * 3 + 2]; a += dx * gx; b += dx * gy; c += dx * gz; d += dy * gx; f += dy * gy; h += dy * gz; l += dz * gx; m += dz * gy; q += dz * gz }
      const E = i * 9, e0 = e[E], e1 = e[E + 1], e2 = e[E + 2], f0 = e[E + 3], f1 = e[E + 4], f2 = e[E + 5], t0 = e[E + 6], t1 = e[E + 7], t2 = e[E + 8], ux = a * e0 + b * e1 + c * e2, uy = d * e0 + f * e1 + h * e2, uz = l * e0 + m * e1 + q * e2, vx = a * f0 + b * f1 + c * f2, vy = d * f0 + f * f1 + h * f2, vz = l * f0 + m * f1 + q * f2; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const s = flat[i] / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9); nx *= s; ny *= s; nz *= s
      a += nx * t0; b += nx * t1; c += nx * t2; d += ny * t0; f += ny * t1; h += ny * t2; l += nz * t0; m += nz * t1; q += nz * t2
      const X = rest[i * 3], Y = rest[i * 3 + 1], Z = rest[i * 3 + 2], o = i * 16; out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = x - ox - a * X - b * Y - c * Z; out[o + 4] = d; out[o + 5] = f; out[o + 6] = h; out[o + 7] = y - oy - d * X - f * Y - h * Z; out[o + 8] = l; out[o + 9] = m; out[o + 10] = q; out[o + 11] = z - oz - l * X - m * Y - q * Z; out[o + 12] = Math.min(1, hurt[ha + i] * 3.2)
    }
    return out
  }
}
/** eigenvalues (largest first) and vectors (rows) of a symmetric 3x3: xx yy zz xy xz yz */
function eig(m: number[]): [number[], number[][]] {
  const a = [[m[0], m[3], m[4]], [m[3], m[1], m[5]], [m[4], m[5], m[2]]], v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let s = 0; s < 24; s++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) { if (Math.abs(a[p][q]) < 1e-14) continue; const t = .5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(t), d = Math.sin(t); for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - d * y; a[k][q] = d * x + c * y } for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - d * y; a[q][k] = d * x + c * y } for (let k = 0; k < 3; k++) { const x = v[p][k], y = v[q][k]; v[p][k] = c * x - d * y; v[q][k] = d * x + c * y } }
  const o = [0, 1, 2].sort((x, y) => a[y][y] - a[x][x]); return [o.map(i => a[i][i]), o.map(i => v[i])]
}
