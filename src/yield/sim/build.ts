/** From the skeleton to something with strength: every class of beam gets its stiffness, its yield point and its limit. */
import type { BodyDef } from './types.ts'
export const DT = 1 / 2000
// k: N/m, d: share of critical damping, y: where it starts to give (N), h: how much harder it gets as it folds, s: stretch or crush at which it tears
export interface Cls { k: number; d: number; y: number; h: number; s: number; one?: 1 }
const C = (k: number, d: number, y: number, h: number, s: number, one?: 1): Cls => ({ k, d, y, h, s, one })
export const CLASS: Record<string, Cls> = {
  cell: C(6.0e6, .10, 27e3, 2.2, .75), roof: C(4.0e6, .10, 15e3, 1.6, .80), rail: C(4.5e6, .10, 3.5e3, 1.3, .90), sub: C(6.0e6, .10, 15.5e3, 1.5, .60), tail: C(2.4e6, .22, 5.5e3, 1.3, .80), skin: C(1.5e6, .22, 3.4e3, 1.4, .85), core: C(1.6e6, .09, 3e3, 1.2, .70),
  panel: C(4.5e5, .22, 950, 1.3, .90), door: C(1.1e6, .22, 4.2e3, 1.7, .85), bumper: C(3.6e5, .22, 1.0e3, 1.2, 1.1), beam: C(2.6e6, .10, 14e3, 1.2, .80), engine: C(9.0e6, .12, 4e5, 4, .8), hub: C(9.0e6, .12, 1.6e5, 2, .6), bed: C(1.8e6, .09, 11e3, 1.5, .85),
  // joints (they let go all at once: y is where they bend, s the stretch at which they tear off)
  hinge: C(1.3e6, .10, 15e3, .6, .30), latch: C(1.0e6, .10, 8.5e3, .5, .16), bolt: C(1.2e6, .10, 9e3, .6, .22), mount: C(3.0e6, .10, 20e3, .6, .30), mountB: C(1.8e6, .10, 24e3, .8, .45), clip: C(4.5e5, .15, 1.8e3, .4, .25),
  arm: C(7.0e6, .10, 52e3, .7, .15), armU: C(6.0e6, .10, 40e3, .7, .18), tierod: C(6.0e6, .10, 26e3, .5, .16), strut: C(0, 0, 1e9, 0, 1e9), support: C(5.0e5, .12, 9e3, 1, 1e9, 1),
  crate: C(7e5, .10, 9e3, 1, .5), steel: C(1.2e6, .10, 7e3, 1.4, 1.2), soft: C(4e4, .20, 3e2, .5, 1.5), bale: C(6e4, .35, 5e2, .8, .6), cone: C(9e3, .18, 1e9, 0, 3), ball: C(2.5e6, .25, 1e9, 0, 9), pin: C(2.2e5, .22, 1e9, 0, 9),
  // the dummy: bones, a stiff neck, a back that gives, and joints that flop but do not bend the wrong way for long
  dhead: C(3e5, .3, 1e9, 0, 9), dbone: C(2.6e5, .3, 1e9, 0, 9), dneck: C(1.4e4, .5, 1e9, 0, 9), dspine: C(3.2e4, .45, 1e9, 0, 9), dlimp: C(1.6e3, .7, 55, 0, 9),
}
export interface Built {
  n: number; nb: number; two: number; I: Uint16Array; J: Uint16Array; L: Float64Array; K: Float64Array; D: Float64Array; E: Float64Array; Y: Float64Array; H: Float64Array; S: Float64Array; F: Uint8Array; joint: Int16Array
  jointNames: string[]; jointRange: [number, number][]; M: Float64Array; P: Float64Array; tris: Uint16Array; edges: Uint16Array; group: Uint8Array; groupNames: string[]; def: BodyDef
}
/** F: 1 only pushes, 2 belongs to a joint, 4 a steering rod */
export function build(def: BodyDef): Built {
  const n = def.pos.length, M = Float64Array.from(def.mass), P = new Float64Array(n * 3); def.pos.forEach((p, i) => P.set(p, i * 3))
  const list: { i: number; j: number; c: Cls; g: number; k: number; f: number }[] = []
  for (const [i, j, c] of def.beams) list.push({ i, j, c: CLASS[c], g: -1, k: 1, f: 0 })
  const jointNames: string[] = [], jointRange: [number, number][] = []
  for (const q of def.joints) {
    if (q.cls === 'strut') continue
    const c = CLASS[q.cls]; if (!c) throw new Error('no class ' + q.cls)
    const g = jointNames.length, a = list.length; jointNames.push(q.name); for (const [i, j] of q.beams) list.push({ i, j, c, g, k: q.k, f: (c.one ? 1 : 2) | (q.cls === 'tierod' ? 4 : 0) }); jointRange.push([a, list.length])
  }
  // pushing-only beams last: they have a loop of their own
  { const a = list.map((b, i) => ({ b, i })).sort((p, q) => (p.b.f & 1) - (q.b.f & 1) || p.i - q.i), at = new Map(a.map((p, i) => [p.i, i])), old = list.slice(); a.forEach((p, i) => list[i] = old[p.i]); void at; jointRange.forEach((_, g) => { let s = 1e9, t = -1; list.forEach((b, i) => { if (b.g === g) { if (i < s) s = i; if (i > t) t = i } }); jointRange[g] = [s, t + 1] }) }
  const two = list.filter(b => !(b.f & 1)).length
  const nb = list.length, B: Built = { n, nb, two, I: new Uint16Array(nb), J: new Uint16Array(nb), L: new Float64Array(nb), K: new Float64Array(nb), D: new Float64Array(nb), E: new Float64Array(nb), Y: new Float64Array(nb), H: new Float64Array(nb), S: new Float64Array(nb), F: new Uint8Array(nb), joint: new Int16Array(nb), jointNames, jointRange, M, P, tris: Uint16Array.from(def.tris.flat()), edges: new Uint16Array(0), group: new Uint8Array(n), groupNames: [], def }
  // no node may be held so stiffly that one step overshoots: the sum of what pulls at it is limited by its mass
  // (what counts is the stiffest direction at each node: the largest eigenvalue of sum(k d d'))
  const A = new Float64Array(n * 6); for (const b of list) { const d = [0, 1, 2].map(c => P[b.i * 3 + c] - P[b.j * 3 + c]), l = Math.hypot(d[0], d[1], d[2]), k = b.c.k / l / l; for (const q of [b.i, b.j]) { A[q * 6] += k * d[0] * d[0]; A[q * 6 + 1] += k * d[1] * d[1]; A[q * 6 + 2] += k * d[2] * d[2]; A[q * 6 + 3] += k * d[0] * d[1]; A[q * 6 + 4] += k * d[0] * d[2]; A[q * 6 + 5] += k * d[1] * d[2] } }
  const sum = new Float64Array(n); for (let q = 0; q < n; q++) { const a = A.subarray(q * 6, q * 6 + 6); let x = .6, y = .5, z = .62, m = 1; for (let t = 0; t < 30; t++) { const X = a[0] * x + a[3] * y + a[4] * z, Y = a[3] * x + a[1] * y + a[5] * z, Z = a[4] * x + a[5] * y + a[2] * z; m = Math.hypot(X, Y, Z) || 1; x = X / m; y = Y / m; z = Z / m } sum[q] = m }
  const lim = .95 / (DT * DT)
  list.forEach((b, e) => {
    const k = b.c.k * Math.min(1, lim * M[b.i] / sum[b.i], lim * M[b.j] / sum[b.j]), m = M[b.i] * M[b.j] / (M[b.i] + M[b.j]), x = P[b.i * 3] - P[b.j * 3], y = P[b.i * 3 + 1] - P[b.j * 3 + 1], z = P[b.i * 3 + 2] - P[b.j * 3 + 2], l = Math.hypot(x, y, z)
    B.I[e] = b.i; B.J[e] = b.j; B.L[e] = l; B.K[e] = k; B.D[e] = 2 * b.c.d * Math.sqrt(k * m) * .6; B.Y[e] = b.c.y * b.k; B.H[e] = b.c.h; B.S[e] = b.c.s; B.F[e] = b.f; B.joint[e] = b.g
  })
  // folded metal is damped harder (E), as far as each node can take in one step
  const ds = new Float64Array(n); list.forEach((b, e) => { ds[b.i] += B.D[e]; ds[b.j] += B.D[e] }); list.forEach((_, e) => { const i = B.I[e], j = B.J[e], r = .55 / DT; B.E[e] = B.D[e] * Math.max(1, Math.min(4, r * M[i] / ds[i], r * M[j] / ds[j])) })
  const seen = new Set<number>(), ed: number[] = []; for (const t of def.tris) for (let q = 0; q < 3; q++) { const a = Math.min(t[q], t[(q + 1) % 3]), b = Math.max(t[q], t[(q + 1) % 3]), k = a * 4096 + b; if (!seen.has(k)) { seen.add(k); ed.push(a, b) } } B.edges = Uint16Array.from(ed)
  def.groups.forEach((g, i) => { let k = B.groupNames.indexOf(g); if (k < 0) k = B.groupNames.push(g) - 1; B.group[i] = k }); return B
}
/** loose things: a grid of corner points, all joined to all */
export function prop(kind: string): { def: BodyDef; mass: number } {
  const pos: number[][] = [], tris: number[][] = []; let cls = 'crate', mass = 30
  const box = (w: number, h: number, l: number) => { for (const x of [-w, w]) for (const y of [0, h * 2]) for (const z of [-l, l]) pos.push([x, y, z]); tris.push([0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]) }
  const drum = (r: number, h: number, n: number, r2 = r, cap = true) => { for (const y of [0, h]) for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, q = y ? r2 : r; pos.push([Math.cos(a) * q, y, Math.sin(a) * q]) } for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push([i, n + i, n + j], [i, n + j, j]) } if (cap) for (let i = 1; i < n - 1; i++) tris.push([0, i, i + 1], [n, n + i + 1, n + i]) }
  if (kind === 'crate') { box(.45, .45, .45); mass = 32 } else if (kind === 'bale') { box(.62, .28, .28); cls = 'bale'; mass = 20 } else if (kind === 'barrel') { drum(.29, .88, 7); cls = 'steel'; mass = 26 } else if (kind === 'water') { box(.30, .5, .95); cls = 'bale'; mass = 260 } else if (kind === 'cone') { for (const [x, z] of [[-.17, -.17], [.17, -.17], [.17, .17], [-.17, .17]]) pos.push([x, .01, z]); pos.push([0, .70, 0]); tris.push([0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0], [0, 1, 2], [0, 2, 3]); cls = 'cone'; mass = 3.2 } else if (kind === 'tyre') { drum(.32, .24, 7); cls = 'soft'; mass = 9 } else if (kind === 'ball') { const t = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, t), R = .42; for (const [a, b] of [[1, t], [-1, t], [1, -t], [-1, -t]]) pos.push([0, a, b], [a, b, 0], [b, 0, a]); pos.forEach(p => p.forEach((v, i) => p[i] = v / l * R + (i === 1 ? R : 0))); for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) { const d = (a: number, b: number) => Math.hypot(...pos[a].map((v, c) => v - pos[b][c])), e = R * 1.06; if (d(i, j) < e && d(j, k) < e && d(i, k) < e) tris.push([i, j, k]) } cls = 'ball'; mass = 420 } else if (kind === 'pin') { const n = 5, R: [number, number][] = [[0, .26], [1.0, .44], [2.15, .20], [2.75, .27], [3.15, .12]]; for (const [y, r] of R) for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; pos.push([Math.cos(a) * r, y, Math.sin(a) * r]) } for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k * n; tris.push([a + i, a + n + i, a + n + j], [a + i, a + n + j, a + j]) } for (let i = 1; i < n - 1; i++) tris.push([0, i, i + 1], [(R.length - 1) * n, (R.length - 1) * n + i + 1, (R.length - 1) * n + i]); cls = 'pin'; mass = 75 } else if (kind === 'couch') { box(.9, .35, .42); cls = 'bale'; mass = 45 } else throw new Error(kind)
  // triangles face outward
  const c = pos.reduce((a, p) => [a[0] + p[0] / pos.length, a[1] + p[1] / pos.length, a[2] + p[2] / pos.length], [0, 0, 0]); for (const t of tris) { const [a, b, d] = t.map(i => pos[i]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * (a[0] - c[0]) + n[1] * (a[1] - c[1]) + n[2] * (a[2] - c[2]) < 0) { const q = t[1]; t[1] = t[2]; t[2] = q } }
  const beams: [number, number, string][] = []; for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) beams.push([i, j, cls]); const m = kind === 'cone' ? [.75, .75, .75, .75, .2] : pos.map(() => mass / pos.length)
  return { mass, def: { id: kind, name: kind, pos, mass: m, groups: pos.map(() => 'b'), zones: pos.map(() => 'b'), names: [], beams, joints: [], tris, wheels: [], glass: {}, engine: [], rad: [], tank: [], eye: [0, 0, 0], parts: [], drive: '', nose: 0, tail: 0, W: 1 } }
}
