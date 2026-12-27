"""The upper of a shoe, drawn over a bare foot (a foot blown up and smoothed keeps its toes: in the sun the driver sat there in white feet). Slices from heel to toe: as wide as the outline of the sole, as high as the foot with a round box before the toes."""
import numpy as np
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def upper(X, hull, lo, grid, slices=44, round_=30):
    """X = foot (y up, z to the toes), hull = outline of the sole (x, z). -> places, normals, triangles of the upper; the same of the laces"""
    z0, z1 = hull[:, 1].min(), hull[:, 1].max(); L = z1 - z0; t = (1 - np.cos(np.linspace(.03, np.pi - .03, slices))) / 2; z = z0 + L * t; ring = np.r_[hull, hull[:1]]
    def cut(v): # the outline at v: its two sides
        a, b = ring[:-1], ring[1:]; on = (a[:, 1] - v) * (b[:, 1] - v) <= 0; a, b = a[on], b[on]; k = (v - a[:, 1]) / np.where(np.abs(b[:, 1] - a[:, 1]) < 1e-9, 1e-9, b[:, 1] - a[:, 1]); x = a[:, 0] + (b[:, 0] - a[:, 0]) * np.clip(k, 0, 1); return x.min(), x.max()
    e = np.array([cut(v) for v in z]); mid, half = e.mean(1), (e[:, 1] - e[:, 0]) / 2 - .0015; half = np.maximum(half, .002)
    bins = np.linspace(z0, z1, 25); m = (bins[1:] + bins[:-1]) / 2; hi, hx = np.zeros(24), np.zeros(24)
    for k in range(24): q = X[(X[:, 2] >= bins[k]) & (X[:, 2] <= bins[k + 1])]; j = q[:, 1].argmax() if len(q) else 0; hi[k], hx[k] = (q[j, 1] - lo, q[j, 0]) if len(q) else (.03, mid.mean())
    for _ in range(3): hi = np.convolve(np.pad(hi, 1, 'edge'), [.25, .5, .25], 'valid'); hx = np.convolve(np.pad(hx, 2, 'edge'), [.1, .2, .4, .2, .1], 'valid')
    top = np.interp(z, m, hi) + .007; top = np.minimum(top, .098 - .022 * ss(.30, .06, t)); box = .050 - .006 * ss(.80, .97, t); top = np.maximum(top, box); end = np.sqrt(np.clip(1 - (1 - np.clip((1 - t) / .13, 0, 1)) ** 2, .02, 1)) * np.sqrt(np.clip(1 - (1 - np.clip(t / .05, 0, 1)) ** 2, .05, 1)); top = .020 + (top - .020) * end
    crest = np.interp(z, m, hx); lean = (crest - mid) * .6; a = np.linspace(0, np.pi, round_); c, s = np.cos(a), np.sin(a); n = 2 / 2.35
    def place(k, a_, off=0.): # place on slice k (may lie between two) at angle a_
        f = lambda v: np.interp(k, np.arange(slices), v); c_, s_ = np.cos(a_), np.sin(a_); y = f(top) * np.abs(s_) ** n; w = 1 - .42 * ss(.040, .100, y); return np.stack([f(mid) + f(lean) * ss(.02, .08, y) + (f(half) + off) * np.sign(c_) * np.abs(c_) ** n * w, lo + .012 + (y + off * np.abs(s_)) * .92, f(z)], -1)
    R = np.stack([place(np.full(round_, k, float), a) for k in range(slices)]); P, N, I = grid(R, False); cen = np.stack([np.repeat(mid, round_), np.full(len(P), lo + .02), P[:, 2]], 1); turn = lambda P, N, I, o: ((N if (N * o).sum() > 0 else -N), (I if (np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]) * (N[I[:, 0]] if (N * o).sum() > 0 else -N[I[:, 0]])).sum() > 0 else I[:, ::-1])); N, I = turn(P, N, I, P - cen)
    laces = []; at = lambda u: np.interp(u, t, np.arange(slices))
    for q in range(5): # five bows of flat lace across the instep, each a little slanted, higher ones shorter
        u = .66 - q * .055; wide = .62 - q * .035; b = np.linspace(np.pi / 2 - wide, np.pi / 2 + wide, 13); k = at(u) + np.linspace(-.35, .35, 13) * (1 if q % 2 else -1); rows = [place(k + dz, b, o) for dz, o in ((-.42, -.001), (-.36, .0022), (.36, .0022), (.42, -.001))]; p, nn, i = grid(np.stack(rows), False); nn, i = turn(p, nn, i, p - np.array([mid.mean(), lo + .02, 0]) * [1, 1, 0] - np.c_[0 * p[:, 0], 0 * p[:, 0], p[:, 2]]); laces.append((p, nn, i))
    return (P, N, I), laces
