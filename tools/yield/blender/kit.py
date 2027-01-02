"""Sheet metal for Yield Point. Axes as in the game: x = the car's left, y up, z forward (metres).
A body is three smooth surfaces: Tub (the band round the car below the glass), House (the band of the glass and pillars)
and the plates on top (bonnet, deck, roof). Every panel is a polygon cut out of one of them, so reflections run
through the shut lines and the physics nodes (sampled from the same surfaces) sit exactly in the metal."""
import numpy as np, math
from mathutils.geometry import delaunay_2d_cdt
from mathutils import Vector
from mathutils.bvhtree import BVHTree
A = np.array
MATS = ['paint', 'plastic', 'gloss', 'chrome', 'glass', 'rubber', 'under', 'inner', 'cloth', 'dash', 'alloy', 'rust', 'reflector', 'lens', 'red', 'amber', 'bulb', 'plate', 'carpet', 'disc', 'rim', 'steel', 'belt', 'white', 'rev']
MAT = {m: i for i, m in enumerate(MATS)}
LO = 1.      # how coarse: 1, or about 2 for the light models
PARTS = {}      # name -> list of (P, N, T, mat)
def reset(): PARTS.clear()
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def sstep(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def add(part, P, N, T, mat):
    P = np.asarray(P, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3); T = np.asarray(T, int).reshape(-1, 3)
    if len(T): PARTS.setdefault(part, []).append((P, N, T, MAT[mat]))
def mirror(src, dst, swap=None):
    """the other side of the car"""
    for P, N, T, m in PARTS.get(src, []): PARTS.setdefault(dst, []).append((P * [-1, 1, 1], N * [-1, 1, 1], T[:, ::-1], m))

# ---------------------------------------------------------------- curves
def bspline(pts, n=400, closed=False):
    """a cubic B-spline that starts and ends on its first and last point"""
    p = A(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); k = len(p) - 3; t = np.linspace(0, k, n); i = np.minimum(t.astype(int), k - 1); f = (t - i)[:, None]
    return ((1 - f) ** 3 * p[i] + (3 * f ** 3 - 6 * f ** 2 + 4) * p[i + 1] + (-3 * f ** 3 + 3 * f ** 2 + 3 * f + 1) * p[i + 2] + f ** 3 * p[i + 3]) / 6
def pchip(tab):
    """smooth, never overshooting, through a table [(x, y), ...]"""
    x, y = A(tab, float).T; h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x) - 1):
        if d[i - 1] * d[i] > 0: w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    def f(q):
        q = np.clip(np.asarray(q, float), x[0], x[-1]); i = np.clip(np.searchsorted(x, q, side='right') - 1, 0, len(x) - 2); t = (q - x[i]) / h[i]
        return (1 + 2 * t) * (1 - t) ** 2 * y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]
    return f
class Plan:
    """a curve seen from above, from the middle of the nose round the left side to the middle of the tail; `a` = metres along it"""
    def __init__(s, pts, n=900):
        q = bspline(pts, 3000); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; s.len = d[-1]; s.a = np.linspace(0, s.len, n)
        s.x, s.z = np.interp(s.a, d, q[:, 0]), np.interp(s.a, d, q[:, 1]); s.x[0] = s.x[-1] = 0
        tx, tz = np.gradient(s.x, s.a), np.gradient(s.z, s.a); k = np.ones(9) / 9
        tx, tz = [np.convolve(np.pad(v, 4, mode='edge'), k, mode='valid') for v in (tx, tz)]
        nx, nz = -tz, tx; l = np.hypot(nx, nz); s.nx, s.nz = nx / l, nz / l; s.nx[0] = s.nx[-1] = 0; s.nz[0], s.nz[-1] = 1, -1
    def at(s, a): return [np.interp(np.clip(a, 0, s.len), s.a, v) for v in (s.x, s.z, s.nx, s.nz)]
    def of_z(s, z):
        """where the side is at z (between the two corners)"""
        k = s.nx > .5; return np.interp(-np.asarray(z, float), -s.z[k], s.a[k])
    def of_x(s, x, rear=False):
        k = (s.nz < -.15) if rear else (s.nz > .15); a, v = s.a[k], s.x[k]; o = np.argsort(v); return np.interp(x, v[o], a[o])

class Tub:
    """side(y), front(y), rear(y): how far the sheet stands out from the plan curve at height y; H(x, z): the top"""
    def __init__(s, plan, H, side, front, rear, roll, extra=None):
        s.plan, s.H, s.side, s.front, s.rear, s.r, s.extra = plan, H, pchip(side), pchip(front), pchip(rear), roll, extra
        a = plan.a; x, z, nx, nz = plan.at(a); top = H(x, z)
        for _ in range(6): o = s._off(a, top, nx, nz) - s.r; top = H(x + nx * o, z + nz * o)
        s._top = top
    def _off(s, a, y, nx, nz):
        wf, wr = np.clip(nz, 0, 1) ** 2, np.clip(-nz, 0, 1) ** 2; return s.side(y) * (1 - wf - wr) + s.front(y) * wf + s.rear(y) * wr
    def top(s, a): return np.interp(a, s.plan.a, s._top)
    def qtop(s, a): return s.top(a) - s.r + s.r * math.pi / 2     # the height coordinate goes on round the roll at the top
    def __call__(s, a, q):
        x, z, nx, nz = s.plan.at(a); y1 = s.top(a) - s.r; ph = np.clip((q - y1) / s.r, 0, math.pi / 2); y = np.where(q > y1, y1 + s.r * np.sin(ph), q)
        o = s._off(a, np.minimum(y, y1 + s.r), nx, nz) - s.r * (1 - np.cos(ph))
        P = np.stack([x + nx * o, y, z + nz * o], -1)
        if s.extra: o2 = s.extra(P[..., 0], P[..., 1], P[..., 2], nx, nz); P[..., 0] += nx * o2; P[..., 2] += nz * o2
        return P
    def edge(s, a): return s(a, s.qtop(a))
    def mark(s, x=None, z=None, y=.6, rear=False):
        """the `a` at which the sheet passes x (on the nose or the tail) or z (on a flank)"""
        a = s.plan.of_z(z) if z is not None else s.plan.of_x(x, rear)
        for _ in range(5):
            p = s(A([a]), A([y]))[0]; a = a + ((p[2] - z) if z is not None else (x - p[0]) * (-1 if rear else 1)); a = float(np.clip(a, 0, s.plan.len))
        return float(a)
class House:
    """glass and pillars: from the curve at the waist to the curve of the roof, both walked at the same speed"""
    def __init__(s, lo, hi, H, R, bulge=.02, roll=.05):
        s.lo, s.hi, s.H, s.R, s.b, s.r = lo, hi, H, R, bulge, roll; s.len = (lo.len + hi.len) / 2; x, z, *_ = lo.at(lo.len / 2); s.h = float(R(0, z) - H(x, z))
        s.p = np.linspace(0, 1, 500); s.dy = 0 * s.p; s.n = s._n(s.p)
        for _ in range(4): P = s(s.p * s.len, np.full(500, s.h)); s.dy = s.dy + R(P[:, 0], P[:, 2]) - P[:, 1]      # (the rail ends exactly in the roof)
    def _ends(s, p):
        x0, z0, a0, b0 = s.lo.at(p * s.lo.len); x1, z1, a1, b1 = s.hi.at(p * s.hi.len); return A([x0, s.H(x0, z0), z0]), A([x1, s.R(x1, z1) + np.interp(p, s.p, s.dy), z1]), (a0 + a1) / 2, (b0 + b1) / 2
    def _n(s, p):
        e0, e1, nx, nz = s._ends(p); h = e1 - e0; n = A([nx, 0 * nx, nz]); n = n - h * (n * h).sum(0) / (h * h).sum(0); return n / np.linalg.norm(n, axis=0)
    def __call__(s, u, v):
        """u: metres from the middle of the windscreen to the middle of the rear window; v: metres up the glass, 0..h"""
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); p = np.clip(u / s.len, 0, 1); e0, e1, nx, nz = s._ends(p); n = A([np.interp(p, s.p, c) for c in s.n]); up = (e1 - e0); L = np.linalg.norm(up, axis=0); up = up / L
        t = np.clip(v / s.h, 0, 1); r = s.r; d = t * L; ph = np.clip((d - (L - r)) / r, 0, 1) * math.pi / 2
        dd = np.where(d > L - r, L - r + r * np.sin(ph), d); ins = r * (1 - np.cos(ph)); return np.moveaxis(e0 + up * dd + n * (s.b * np.sin(math.pi * np.clip(t, 0, 1)) - ins), 0, -1)
    def mark(s, z, v=.2, lo=.15, hi=.85):
        """the u at which the side glass passes z"""
        u = np.linspace(lo, hi, 400) * s.len; p = s(u, np.full(400, v)); return float(np.interp(-z, -p[:, 2], u))
    def edge(s, u): return s(u, np.full(np.shape(u), s.h))

# ---------------------------------------------------------------- polygons
def resample(poly, h):
    """the corners stay; what is longer than h between them is divided"""
    p = A(poly, float); out = []
    for i in range(len(p)):
        a, b = p[i], p[(i + 1) % len(p)]; n = max(1, int(round(np.linalg.norm(b - a) / h))); out += [a + (b - a) * k / n for k in range(n)]
    return A(out)
def rounded(poly, r, n=6):
    """corners cut round; r: one radius, or one per corner"""
    p = A(poly, float); N = len(p); r = [r] * N if np.isscalar(r) else r; out = []
    for i in range(N):
        a, b, c = p[i - 1], p[i], p[(i + 1) % N]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); k = min(r[i], lu * .48, lv * .48)
        if k < 1e-5: out.append(b); continue
        s, e = b + u / lu * k, b + v / lv * k
        out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e for t in np.linspace(0, 1, n)]
    return A(out)
def area(p): x, y = p.T; return .5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)
def inset(poly, d):
    p = A(poly, float); keep = np.linalg.norm(p - np.roll(p, 1, 0), axis=1) > 1e-6; p = p[keep]
    if area(p) < 0: p = p[::-1]
    e = unit(np.roll(p, -1, 0) - p); n = np.stack([-e[:, 1], e[:, 0]], 1); m = unit(n + np.roll(n, 1, 0)); c = np.clip((m * n).sum(1), .35, 1); return p + m * (d / c)[:, None]
def inside(poly, q):
    x, y = q.T; p = poly; r = np.zeros(len(q), bool); j = len(p) - 1
    for i in range(len(p)):
        c = (p[i, 1] > y) != (p[j, 1] > y)
        if c.any(): r ^= c & (x < (p[j, 0] - p[i, 0]) * (y - p[i, 1]) / (p[j, 1] - p[i, 1] + 1e-30) + p[i, 0])
        j = i
    return r
def near(poly, q):
    a = poly; b = np.roll(poly, -1, 0); d = b - a; o = np.full(len(q), 1e9)
    for i in range(len(a)):
        t = np.clip(((q - a[i]) @ d[i]) / max(d[i] @ d[i], 1e-12), 0, 1); o = np.minimum(o, np.linalg.norm(q - (a[i] + t[:, None] * d[i]), axis=1))
    return o
def fill(poly, holes=(), h=.035):
    """triangles inside a polygon: (points, triangles, [loops as index lists])"""
    loops = [poly if area(poly) > 0 else poly[::-1]] + [q if area(q) < 0 else q[::-1] for q in holes]; lo, hi = loops[0].min(0), loops[0].max(0)
    gx = np.arange(lo[0], hi[0] + h, h); gy = np.arange(lo[1], hi[1] + h, h * .866); X, Y = np.meshgrid(gx, gy); X = X + (np.arange(len(gy)) % 2)[:, None] * h / 2; g = np.stack([X.ravel(), Y.ravel()], 1)
    k = inside(loops[0], g)
    for q in loops[1:]: k &= ~inside(q, g)
    g = g[k]; k = np.ones(len(g), bool)
    for q in loops: k &= near(q, g) > h * .55
    g = g[k]; V = np.vstack([*loops, g]); E = []; n = 0; idx = []
    for q in loops: m = len(q); E += [(n + i, n + (i + 1) % m) for i in range(m)]; idx.append(np.arange(n, n + m)); n += m
    r = delaunay_2d_cdt([Vector(v) for v in V], E, [], 0, 1e-7); P = A([v[:] for v in r[0]]); T = A(r[2], int); rev = {}
    for i, o in enumerate(r[3]):
        for j in o: rev[j] = i
    c = P[T].mean(1); k = inside(loops[0], c)
    for q in loops[1:]: k &= ~inside(q, c)
    T = T[k]; a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; s = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); T = T[np.abs(s) > 1e-9]; s = s[np.abs(s) > 1e-9]; T[s < 0] = T[s < 0][:, ::-1]
    return P, T, [A([rev.get(i, i) for i in l]) for l in idx]
def surf(f, P, e=2e-3):
    """points and normals of f at parameter points P"""
    u, v = P[:, 0], P[:, 1]; X = f(u, v); du = f(u + e, v) - f(u - e, v); dv = f(u, v + e) - f(u, v - e); n = np.cross(du, dv); l = np.linalg.norm(n, axis=1, keepdims=True); bad = l[:, 0] < 1e-12
    n = n / np.maximum(l, 1e-12)
    if bad.any(): n[bad] = [0, 1, 0]
    return X, n

def panel(part, f, poly, mat='paint', holes=(), h=.034, gap=.0025, lip=.018, back='inner', thick=.014, out=(0, 0, 0), off=0., flip=None, edge=True, rim=None):
    """one pressed panel: the skin, a small rounded edge, a flange turned inward, the back of the sheet.
    out: a rough outward direction or a centre to face away from (flip decides which way round the normals go)"""
    h = h * LO; edge = edge and LO < 1.5; poly = A(poly, float); poly = poly if area(poly) > 0 else poly[::-1]; b = .0028 if edge else 0
    pi = resample(inset(poly, gap + b), h); hi = [resample(inset(q, -(gap + b))[::-1], h) for q in holes]; P, T, loops = fill(pi, hi, h); X, N = surf(f, P); c = X.mean(0)
    if flip is None: o = c - A(out); flip = (N * (X - A(out))).sum() < 0
    if flip: N = -N; T = T[:, ::-1]
    X = X + N * off; add(part, X, N, T, mat)
    if back: add(part, X - N * thick, -N, T[:, ::-1], back)
    for l in loops:
        p, n = X[l], N[l]; t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)); o = unit(np.cross(t, n)) * (-1 if flip else 1)   # outward in the sheet
        m = len(l); rings = [(p, n), (p + o * b * .8 - n * b * .25, unit(n * .75 + o * .65)), (p + o * b - n * b, unit(n * .25 + o)), (p + o * b - n * lip, o)] if edge else [(p, o), (p - n * lip, o)]
        RP = np.vstack([r[0] for r in rings]); RN = np.vstack([r[1] for r in rings]); TT = []
        for k in range(len(rings) - 1):
            i = np.arange(m); j = (i + 1) % m; a_, b_, c_, d_ = k * m + i, k * m + j, (k + 1) * m + j, (k + 1) * m + i; TT += [np.stack([a_, d_, c_], 1), np.stack([a_, c_, b_], 1)]
        TT = np.vstack(TT); add(part, RP, RN, TT[:, ::-1] if flip else TT, rim or mat)
    return X, N, T

# ---------------------------------------------------------------- simple solids
def frame(d, up=(0, 1, 0)):
    d = unit(d); u = A(up, float); u = A((1., 0, 0)) if abs(d @ u) > .95 else u; r = unit(np.cross(u, d)); return r, np.cross(d, r), d
def box(part, c, s, mat, r=.01, R=None, taper=None):
    """a box with softened edges; R: its three axes (rows); taper=(tx, tz): the top as a share of the bottom"""
    s = A(s, float) / 2; r = min(r, s.min() * .49); P = []; N = []; T = []; c = A(c, float); R = np.eye(3) if R is None else A(R, float)
    for ax in range(3):
        for sg in (1, -1):
            u, v = (ax + 1) % 3, (ax + 2) % 3; g = [-1, -1 + r / s[u], 1 - r / s[u], 1]; w = [-1, -1 + r / s[v], 1 - r / s[v], 1]; k = len(P)
            for i in range(4):
                for j in range(4):
                    p = np.zeros(3); p[ax] = sg * s[ax]; p[u] = g[i] * s[u]; p[v] = w[j] * s[v]; q = np.clip(p, -s + r, s - r); d = p - q; n = np.zeros(3); n[ax] = sg
                    if i in (0, 3) or j in (0, 3): n = unit(d); p = q + n * r
                    P.append(p); N.append(n)
            for i in range(3):
                for j in range(3):
                    a, b, e, f = k + i * 4 + j, k + (i + 1) * 4 + j, k + (i + 1) * 4 + j + 1, k + i * 4 + j + 1; T += [(a, b, e), (a, e, f)] if sg > 0 else [(a, e, b), (a, f, e)]
    P, N = A(P), A(N)
    if taper: k = (P[:, 1] / s[1] + 1) / 2; P[:, 0] *= 1 + (taper[0] - 1) * k; P[:, 2] *= 1 + (taper[1] - 1) * k
    add(part, P @ R + c, N @ R, T, mat)
def lathe(part, c, d, prof, mat, n=28, up=(0, 1, 0), sharp=35, arc=(0, 1)):
    """prof: [(along d, radius), ...] turned about the line through c along d"""
    n = max(7, int(n / LO)); rx, ry, d = frame(d, up); prof = A(prof, float); segs = []; cur = [prof[0]]
    for i in range(1, len(prof)):
        cur.append(prof[i])
        if i < len(prof) - 1:
            u, v = unit(prof[i] - prof[i - 1]), unit(prof[i + 1] - prof[i])
            if u @ v < math.cos(math.radians(sharp)): segs.append(A(cur)); cur = [prof[i]]
    segs.append(A(cur)); full = arc == (0, 1); th = np.linspace(arc[0], arc[1], n + 1) * 2 * math.pi
    for s in segs:
        t = np.gradient(s, axis=0) if len(s) > 2 else np.repeat(s[1:] - s[:1], 2, 0); nn = unit(np.stack([-t[:, 1], t[:, 0]], 1))
        dirs = np.cos(th)[:, None] * rx + np.sin(th)[:, None] * ry; P = A(c) + s[:, None, 0:1] * d + s[:, None, 1:2] * dirs[None]; N = nn[:, None, 0:1] * d + nn[:, None, 1:2] * dirs[None]
        m = n + 1; i, j = np.meshgrid(np.arange(len(s) - 1), np.arange(n), indexing='ij'); a = (i * m + j).ravel(); T = np.vstack([np.stack([a, a + 1, a + m + 1], 1), np.stack([a, a + m + 1, a + m], 1)])
        add(part, P, N, T, mat)
def cyl(part, a, b, r, mat, n=16, r2=None, cap=True, bev=.004):
    a, b = A(a, float), A(b, float); L = np.linalg.norm(b - a); r2 = r if r2 is None else r2; e = min(bev, r * .4, L * .4)
    lathe(part, a, b - a, ([(0, 0), (0, r - e), (e, r)] if cap else [(0, r)]) + ([(L - e, r2), (L, r2 - e), (L, 0)] if cap else [(L, r2)]), mat, n)
def tube(part, pts, r, mat, n=10, smooth=True, k=8):
    """a pipe along points"""
    n = max(4, int(n / LO)); k = max(2, int(k / LO)); p = bspline(pts, max(2, k * (len(pts) - 1))) if smooth and len(pts) > 2 else A(pts, float); t = unit(np.gradient(p, axis=0)); rx, ry, _ = frame(t[0]); th = np.linspace(0, 2 * math.pi, n + 1); P = []; N = []
    for i in range(len(p)):
        rx = unit(rx - t[i] * (rx @ t[i])); ry = np.cross(t[i], rx); d = np.cos(th)[:, None] * rx + np.sin(th)[:, None] * ry; P.append(p[i] + d * r); N.append(d)
    m = n + 1; i, j = np.meshgrid(np.arange(len(p) - 1), np.arange(n), indexing='ij'); a = (i * m + j).ravel(); add(part, P, N, np.vstack([np.stack([a, a + 1, a + m + 1], 1), np.stack([a, a + m + 1, a + m], 1)]), mat)
    for e, s in ((0, -1), (-1, 1)):
        c = np.vstack([p[e], P[e][:-1]]); q = np.arange(n); T = np.stack([0 * q, 1 + q, 1 + (q + 1) % n], 1); add(part, c, np.repeat([t[e] * s], n + 1, 0), T if s > 0 else T[:, ::-1], mat)
def sheet(part, f, us, vs, mat, flip=False, two=None):
    """a net over a surface function f(u, v) -> (..., 3)"""
    U, V = np.meshgrid(us, vs, indexing='ij'); X, N = surf(f, np.stack([U.ravel(), V.ravel()], 1), 1e-3); m = len(vs); i, j = np.meshgrid(np.arange(len(us) - 1), np.arange(m - 1), indexing='ij'); a = (i * m + j).ravel()
    T = np.vstack([np.stack([a, a + m, a + m + 1], 1), np.stack([a, a + m + 1, a + 1], 1)])
    if flip: N = -N; T = T[:, ::-1]
    add(part, X, N, T, mat)
    if two: add(part, X - N * .003, -N, T[:, ::-1], two)
def pillow(part, c, s, mat, R=None, k=3.2, n=14, puff=None):
    """a padded block (superellipsoid): seats, headrests"""
    n = max(5, int(n / LO)); s = A(s, float) / 2; R = np.eye(3) if R is None else A(R, float); th = np.linspace(-math.pi / 2, math.pi / 2, n); ph = np.linspace(-math.pi, math.pi, 2 * n); e = 2 / k; w = lambda t: np.sign(t) * np.abs(t) ** e
    def f(u, v): p = np.stack([w(np.cos(u)) * w(np.cos(v)) * s[0], w(np.sin(u)) * s[1], w(np.cos(u)) * w(np.sin(v)) * s[2]], -1); return (p if puff is None else puff(p)) @ R + A(c)
    U, V = np.meshgrid(th, ph, indexing='ij'); X = f(U, V); m = 2 * n; i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'); a = (i * m + j).ravel(); T = np.vstack([np.stack([a, a + m, a + m + 1], 1), np.stack([a, a + m + 1, a + 1], 1)]); X = X.reshape(-1, 3)
    fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); N = np.zeros_like(X)
    for q in range(3): np.add.at(N, T[:, q], fn)
    g = N.reshape(n, m, 3); g[:, 0] = g[:, -1] = g[:, 0] + g[:, -1]; g[0] = g[0].sum(0); g[-1] = g[-1].sum(0); N = unit(g.reshape(-1, 3)); k_ = (N * (X - A(c))).sum() < 0
    add(part, X, -N if k_ else N, T[:, ::-1] if k_ else T, mat)
def rot(ax=0, ay=0, az=0):
    """rows = the axes of something turned by these angles (degrees)"""
    a, b, c = np.radians([ax, ay, az]); X = A([[1, 0, 0], [0, math.cos(a), math.sin(a)], [0, -math.sin(a), math.cos(a)]]); Y = A([[math.cos(b), 0, -math.sin(b)], [0, 1, 0], [math.sin(b), 0, math.cos(b)]]); Z = A([[math.cos(c), math.sin(c), 0], [-math.sin(c), math.cos(c), 0], [0, 0, 1]]); return X @ Y @ Z

# ---------------------------------------------------------------- the finished mesh
def gather():
    """all parts in one: P, N, T, mat, part id, part names"""
    P, N, T, M, I = [], [], [], [], []; n = 0; names = list(PARTS)
    for pi, k in enumerate(names):
        for p, q, t, m in PARTS[k]:
            u = np.unique(t); mp = np.full(len(p), -1); mp[u] = np.arange(len(u)); P.append(p[u]); N.append(q[u]); T.append(mp[t] + n); M.append(np.full(len(u), m)); I.append(np.full(len(u), pi)); n += len(u)
    return np.vstack(P), unit(np.vstack(N)), np.vstack(T), np.concatenate(M), np.concatenate(I), names
def occlusion(P, N, T, M, rays=28, far=.7, ground=True):
    """how open each point is to the sky and its surroundings (glass does not count)"""
    clear = np.isin(M, [MAT['glass'], MAT['lens']]); t = T[~clear[T[:, 0]]]; V = [Vector(p) for p in P]; tree = BVHTree.FromPolygons(V, t.tolist()); rng = np.random.default_rng(4); d = unit(rng.normal(size=(rays, 3))); o = np.zeros(len(P))
    for i in range(len(P)):
        n = N[i]; w = d + n * 1.02; w /= np.linalg.norm(w, axis=1, keepdims=True); b = P[i] + n * .004; s = 0.
        for q in w:
            h = tree.ray_cast(b, q, far)
            if h[0] is None: s += 1. if not ground or q[1] > -.1 else .55
            else: s += (h[3] / far) ** .7 * .8
        o[i] = s / rays
    return np.clip(o * 1.12, 0, 1)
