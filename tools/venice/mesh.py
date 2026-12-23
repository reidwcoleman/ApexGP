"""Geometry store: every piece carries its surface, its tint and where its light is kept (a patch of lightmap, or the corners themselves)."""
import numpy as np, math
MATS = ['plaster', 'brick', 'istrian', 'masegni', 'roof', 'planks', 'ply', 'paint', 'gate', 'iron', 'glass', 'cloth', 'algae', 'shop', 'sign', 'gold', 'copper', 'dark', 'leaf', 'worn', 'lampglass', 'rust', 'plant', 'ground', 'rock']
M = {n: i for i, n in enumerate(MATS)}
class Mesh:
    def __init__(s):
        s.p, s.n, s.uv, s.t, s.m, s.lm, s.c, s.i, s.hi = [], [], [], [], [], [], [], [], []   # position normal uv tint mat (chart, lu, lv) detail
        s.charts = []; s.k = 0; s.detail = 0
    def chart(s, w, h, cell):
        """a patch of lightmap w x h metres"""
        nx, ny = max(1, math.ceil(w / cell)), max(1, math.ceil(h / cell))
        if nx > 1000 or ny > 1000: f = max(nx, ny) / 1000; nx, ny = max(1, int(nx / f)), max(1, int(ny / f))
        s.charts.append((nx, ny)); return (len(s.charts) - 1, nx / max(w, 1e-6), ny / max(h, 1e-6))
    def add(s, P, N, UV, mat, tint, tris, lm=None):
        """lm: list of (chart, lu, lv) in texels, or None: lit at the corners"""
        k = s.k; n = len(P); s.p.extend(P); s.uv.extend(UV); s.k += n; s.m.extend([M[mat]] * n); s.hi.append((len(tris), s.detail)); T = tuple(tint) if len(tint) == 4 else (*tint, 0.)
        s.t.extend([T] * n)
        s.n.extend([N] * n if not isinstance(N, list) else N)
        s.lm.extend(lm if lm else [(-1, 0., 0.)] * n); s.i.extend([(a + k, b + k, c + k) for a, b, c in tris])
    def quad(s, a, b, c, d, mat, tint=(1, 1, 1, 0), uv=None, lm=None, n=None):
        """a b c d counter-clockwise from outside"""
        if n is None:
            ux, uy, uz = c[0] - a[0], c[1] - a[1], c[2] - a[2]; vx, vy, vz = d[0] - b[0], d[1] - b[1], d[2] - b[2]
            n = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); l = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1; n = (n[0] / l, n[1] / l, n[2] / l)
        if uv is None:
            w = math.dist(a, b); h = math.dist(b, c); uv = [(0, 0), (w, 0), (w, h), (0, h)]
        s.add([a, b, c, d], n, uv, mat, tint, [(0, 1, 2), (0, 2, 3)], lm)
class Frame:
    """a wall's own axes: u along it, v up, w out of it"""
    def __init__(s, a, b, z=0.):
        s.a = a; s.L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1e-6; s.t = ((b[0] - a[0]) / s.L, (b[1] - a[1]) / s.L); s.n = (s.t[1], -s.t[0]); s.z = z
    def P(s, u, v, w=0.): return (s.a[0] + s.t[0] * u + s.n[0] * w, s.a[1] + s.t[1] * u + s.n[1] * w, s.z + v)
    def N(s): return (s.n[0], s.n[1], 0.)
def fquad(m, f, u0, u1, v0, v1, w, mat, tint, uv=None, lm=None):
    """facing out of the wall"""
    m.quad(f.P(u0, v0, w), f.P(u1, v0, w), f.P(u1, v1, w), f.P(u0, v1, w), mat, tint, uv or [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], lm, f.N())
def box(m, f, u0, u1, v0, v1, w0, w1, mat, tint, faces='FLRTB', uvs=1.):
    P = f.P
    if 'F' in faces: m.quad(P(u0, v0, w1), P(u1, v0, w1), P(u1, v1, w1), P(u0, v1, w1), mat, tint, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    if 'K' in faces: m.quad(P(u1, v0, w0), P(u0, v0, w0), P(u0, v1, w0), P(u1, v1, w0), mat, tint, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    if 'L' in faces: m.quad(P(u0, v0, w0), P(u0, v0, w1), P(u0, v1, w1), P(u0, v1, w0), mat, tint, [(w0, v0), (w1, v0), (w1, v1), (w0, v1)])
    if 'R' in faces: m.quad(P(u1, v0, w1), P(u1, v0, w0), P(u1, v1, w0), P(u1, v1, w1), mat, tint, [(w0, v0), (w1, v0), (w1, v1), (w0, v1)])
    if 'T' in faces: m.quad(P(u0, v1, w1), P(u1, v1, w1), P(u1, v1, w0), P(u0, v1, w0), mat, tint, [(u0, w0), (u1, w0), (u1, w1), (u0, w1)])
    if 'B' in faces: m.quad(P(u0, v0, w0), P(u1, v0, w0), P(u1, v0, w1), P(u0, v0, w1), mat, tint, [(u0, w0), (u1, w0), (u1, w1), (u0, w1)])
def tube(m, a, b, r, mat, tint, k=6, r1=None, caps=False):
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d)
    if L < 1e-5: return
    d /= L; q = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0]); x = np.cross(q, d); x /= np.linalg.norm(x); y = np.cross(d, x); r1 = r if r1 is None else r1; P, N, UV = [], [], []
    for i in range(k + 1):
        t = i / k * 2 * math.pi; o = x * math.cos(t) + y * math.sin(t); P += [tuple(a + o * r), tuple(b + o * r1)]; N += [tuple(o)] * 2; UV += [(i / k * 6.28 * r, 0), (i / k * 6.28 * r, L)]
    T = [];
    for i in range(k): j = 2 * i; T += [(j, j + 2, j + 3), (j, j + 3, j + 1)]
    m.add(P, N, UV, mat, tint, T)
    if caps:
        P2 = [tuple(b + (x * math.cos(i / k * 6.2832) + y * math.sin(i / k * 6.2832)) * r1) for i in range(k)]; m.add(P2, tuple(d), [(0, 0)] * k, mat, tint, [(0, i, i + 1) for i in range(1, k - 1)])
def lathe(m, c, prof, mat, tint, k=10, a0=0., sq=False):
    """prof: (r, z) from the bottom up, turned about a point"""
    P, N, UV, T = [], [], [], []; q = len(prof)
    for i in range(k + 1):
        t = a0 + i / k * 2 * math.pi; cs, sn = math.cos(t), math.sin(t)
        for j, (r, z) in enumerate(prof):
            P.append((c[0] + cs * r, c[1] + sn * r, c[2] + z)); j0, j1 = max(0, j - 1), min(q - 1, j + 1); dr, dz = prof[j1][0] - prof[j0][0], prof[j1][1] - prof[j0][1]; l = math.hypot(dr, dz) or 1
            N.append((cs * dz / l, sn * dz / l, -dr / l)); UV.append((t * max(r, .3), z))
    for i in range(k):
        for j in range(q - 1): a = i * q + j; b = a + q; T += [(a, b, b + 1), (a, b + 1, a + 1)]
    m.add(P, N, UV, mat, tint, T)
