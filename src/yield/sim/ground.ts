/** the ground: a grid of heights, read as one smooth surface (quadratic B-spline), and what it is made of */
export const SURF = [   // grip, rolling resistance, roughness (m), softness
  { name: 'asphalt', mu: 1.0, roll: .012, bump: .0, dust: 0 }, { name: 'concrete', mu: .96, roll: .012, bump: .0, dust: 0 }, { name: 'dirt', mu: .70, roll: .030, bump: .010, dust: 1 }, { name: 'gravel', mu: .62, roll: .045, bump: .014, dust: .8 }, { name: 'sand', mu: .56, roll: .085, bump: .012, dust: 1 }, { name: 'rock', mu: .84, roll: .02, bump: .022, dust: .25 },
]
export class Ground {
  h: Float32Array; s: Uint8Array; n: number; cell: number; half: number; nx = 0; ny = 1; nz = 0; surf = 0
  constructor(h: Float32Array, s: Uint8Array, n: number, cell: number) { this.h = h; this.s = s; this.n = n; this.cell = cell; this.half = (n - 1) * cell / 2 }
  /** height at x, z; leaves the normal in nx, ny, nz and the material in surf */
  at(x: number, z: number): number {
    const n = this.n, c = this.cell; let u = (x + this.half) / c, v = (z + this.half) / c; if (u < 1.5) u = 1.5; if (v < 1.5) v = 1.5; if (u > n - 2.5) u = n - 2.5; if (v > n - 2.5) v = n - 2.5
    const i = Math.floor(u + .5), j = Math.floor(v + .5), a = u - i, b = v - j, H = this.h
    const w0 = .5 * (.5 - a) * (.5 - a), w1 = .75 - a * a, w2 = .5 * (.5 + a) * (.5 + a), q0 = .5 * (.5 - b) * (.5 - b), q1 = .75 - b * b, q2 = .5 * (.5 + b) * (.5 + b), d0 = a - .5, d1 = -2 * a, d2 = a + .5, e0 = b - .5, e1 = -2 * b, e2 = b + .5
    const k = (j - 1) * n + i - 1, r = k + n, t = r + n
    const A = w0 * H[k] + w1 * H[k + 1] + w2 * H[k + 2], B = w0 * H[r] + w1 * H[r + 1] + w2 * H[r + 2], C = w0 * H[t] + w1 * H[t + 1] + w2 * H[t + 2]
    const dx = (q0 * (d0 * H[k] + d1 * H[k + 1] + d2 * H[k + 2]) + q1 * (d0 * H[r] + d1 * H[r + 1] + d2 * H[r + 2]) + q2 * (d0 * H[t] + d1 * H[t + 1] + d2 * H[t + 2])) / c, dz = (e0 * A + e1 * B + e2 * C) / c, l = 1 / Math.sqrt(1 + dx * dx + dz * dz)
    this.nx = -dx * l; this.ny = l; this.nz = -dz * l; this.surf = this.s[j * n + i]; return q0 * A + q1 * B + q2 * C
  }
}
