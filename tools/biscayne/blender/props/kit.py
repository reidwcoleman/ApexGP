"""A small mesh kit for Biscayne's props, run inside Blender (numpy + mathutils). Game axes: x, y UP, z; metres.
A model is a list of levels of detail; each level is one `Mesh` made of pieces with a transform stack.
Per vertex: position, normal + openness (AO), uv, tint rgb + texture layer, and four free numbers `w`:
  plants: (height share of the trunk 0..1, frond/branch sway, phase, leaf flutter)      hard things: (metal, roughness, glow number, share of the instance's own colour)"""
import math, os, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
from mathutils import Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); SRC = os.path.join(ROOT, 'assets-src', 'biscayne', 'props'); BUILD = os.path.join(SRC, 'build')
V = lambda *a: np.array(a, float)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def hexc(c): return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]) if isinstance(c, str) else np.asarray(c, float)
def rot(ax, a):
    x, y, z = unit(ax); c, s = math.cos(a), math.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
RX = lambda a: rot((1, 0, 0), math.radians(a)); RY = lambda a: rot((0, 1, 0), math.radians(a)); RZ = lambda a: rot((0, 0, 1), math.radians(a))
def ear(poly): return np.array(tessellate_polygon([[Vector((p[0], p[1], 0)) for p in poly]]), int).reshape(-1, 3)

class Mesh:
    def __init__(s, lod=0): s.lod = lod; s.p, s.n, s.t, s.c, s.w, s.f = [], [], [], [], [], []; s.nv = 0; s.M = [(np.eye(3), np.zeros(3))]; s.col = V(1, 1, 1); s.lay = 0; s.par = V(0, .5, 0, 0)
    # ---- state: colour, texture layer, material numbers, place
    def mat(s, col=None, lay=None, metal=None, rough=None, glow=None, own=None):
        if col is not None: s.col = hexc(col)
        if lay is not None: s.lay = lay
        for i, v in enumerate((metal, rough, glow, own)):
            if v is not None: s.par = s.par.copy(); s.par[i] = v / 255 if i == 2 else v
        return s
    def push(s, t=(0, 0, 0), R=None, k=1): A, b = s.M[-1]; s.M.append((A @ (np.eye(3) if R is None else R) * k, b + A @ np.asarray(t, float))); return s
    def pop(s): s.M.pop(); return s
    def raw(s, P, N, T, F, col=None, w=None, lay=None):
        P = np.asarray(P, float).reshape(-1, 3); n = len(P)
        if not n: return
        A, b = s.M[-1]; k = np.cbrt(abs(np.linalg.det(A))); s.p.append(P @ A.T + b); s.n.append(unit(np.asarray(N, float).reshape(-1, 3) @ A.T / k)); s.t.append(np.asarray(T, float).reshape(-1, 2))
        c = np.empty((n, 4)); c[:, :3] = s.col if col is None else col; c[:, 3] = (s.lay if lay is None else lay) / 255; s.c.append(c); q = np.empty((n, 4)); q[:] = s.par if w is None else w; s.w.append(q); F = np.asarray(F, int).reshape(-1, 3); s.f.append(F + s.nv); s.nv += n
    # ---- pieces. every uv is in metres, so one texture has one grain everywhere
    def box(s, c, size, b=.004, uv=None, rough_top=0):
        """a box with one bevel whose light bends round the edge; c = centre"""
        h = np.asarray(size, float) / 2; b = min(b, *(h * .49)) if s.lod < 2 else 0; P, N, T, F, ix = [], [], [], [], {}
        for ax in range(3):
            u, v = (ax + 1) % 3, (ax + 2) % 3
            for sg in (-1, 1):
                q = []
                for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p = np.zeros(3); p[ax] = sg * h[ax]; p[u] = a * (h[u] - b); p[v] = d * (h[v] - b); n = np.zeros(3); n[ax] = sg; ix[(ax, sg, a, d)] = len(P); q.append(len(P)); P.append(p); N.append(n); T.append((p[2] if ax == 0 else p[0], p[1]) if ax != 1 else (p[0], p[2]))
                F += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if sg > 0 else [(q[0], q[2], q[1]), (q[0], q[3], q[2])]
        if b > 0:
            g = lambda ax, sg, o: ix[(ax, sg, o[(ax + 1) % 3], o[(ax + 2) % 3])]
            def tri(a, b_, c_):
                n = np.cross(P[b_] - P[a], P[c_] - P[a]); F.append((a, b_, c_) if n @ (N[a] + N[b_] + N[c_]) > 0 else (a, c_, b_))
            for ax in range(3):
                u, v = (ax + 1) % 3, (ax + 2) % 3
                for su in (-1, 1):
                    for sv in (-1, 1):
                        o0 = {u: su, v: sv, ax: -1}; o1 = {u: su, v: sv, ax: 1}; a0, a1, b0, b1 = g(u, su, o0), g(u, su, o1), g(v, sv, o0), g(v, sv, o1); tri(a0, a1, b0); tri(a1, b1, b0)
            for x in (-1, 1):
                for y in (-1, 1):
                    for z in (-1, 1): o = {0: x, 1: y, 2: z}; tri(g(0, x, o), g(1, y, o), g(2, z, o))
        P = np.array(P) + np.asarray(c, float); T = np.array(T) + ((np.asarray(c)[[0, 1]]) * .37); T = T[:, ::-1] if s.lay == 4 and size[1] > max(size[0], size[2]) else T; s.raw(P, N, T * (uv or 1), F)
    def lathe(s, prof, seg=16, at=(0, 0, 0), R=None, crease=32, uv=1, squash=(1, 1), a0=0, a1=360, w=None):
        """turn a profile [(radius, y), ...] (bottom to top, outside) round y"""
        if s.lod == 1: seg = max(5, int(seg * .55))
        if s.lod >= 2: seg = max(4, int(seg * .34))
        pr = np.array(prof, float); d = np.diff(pr, axis=0); keep = np.hypot(d[:, 0], d[:, 1]) > 1e-6; pr = np.vstack([pr[:1], pr[1:][keep]]); d = np.diff(pr, axis=0); sn = unit(np.stack([d[:, 1], -d[:, 0]], 1)); L = np.r_[0, np.cumsum(np.hypot(d[:, 0], d[:, 1]))]; rows = []
        for i in range(len(pr)):
            a, b = sn[max(0, i - 1)], sn[min(len(sn) - 1, i)]
            if 0 < i < len(pr) - 1 and a @ b < math.cos(math.radians(crease)): rows += [(i, a, 1), (i, b, 0)]
            else: rows.append((i, unit(a + b), 0))
        full = abs(a1 - a0) >= 360; th = np.radians(np.linspace(a0, a1, seg + 1)); cs, sg = np.cos(th), np.sin(th); P, N, T, F = [], [], [], []; rm = max(pr[:, 0].max(), .02)
        for j, (i, n, _) in enumerate(rows):
            P.append(np.stack([pr[i, 0] * cs * squash[0], np.full(seg + 1, pr[i, 1]), pr[i, 0] * sg * squash[1]], 1)); N.append(np.stack([n[0] * cs / squash[0], np.full(seg + 1, n[1]), n[0] * sg / squash[1]], 1)); T.append(np.stack([th * rm * uv, np.full(seg + 1, L[i] * uv)], 1))
            if j and rows[j - 1][0] != i:
                k = np.arange(seg); a, b = (j - 1) * (seg + 1) + k, j * (seg + 1) + k
                if pr[rows[j - 1][0], 0] > 1e-6: F.append(np.stack([a, b, a + 1], 1))
                if pr[i, 0] > 1e-6: F.append(np.stack([a + 1, b, b + 1], 1))
        P, N = np.concatenate(P), np.concatenate(N)
        if R is not None: P, N = P @ R.T, N @ R.T
        T = np.concatenate(T); s.raw(P + np.asarray(at, float), N, T[:, ::-1] if s.lay == 4 else T, np.concatenate(F), w=w)   # (wood: its grain runs along the post)
    def tube(s, path, r, sides=8, caps=True, uv=1, w=None, close=False, up=None):
        """a round bar along points; r a number or one per point"""
        if s.lod == 1: sides = max(4, int(sides * .6))
        if s.lod >= 2: sides = 3 if sides < 12 else 5
        Q = np.array(path, float); n = len(Q); r = np.broadcast_to(np.asarray(r, float), (n,)); T_ = unit(np.gradient(Q, axis=0)) if not close else unit(np.roll(Q, -1, 0) - np.roll(Q, 1, 0)); u = np.cross(T_[0], up if up is not None else (V(0, 1, 0) if abs(T_[0][1]) < .9 else V(1, 0, 0))); u = unit(u); P, N, T, F = [], [], [], []; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; th = np.linspace(0, 2 * np.pi, sides + 1)
        for i in range(n):
            u = unit(u - T_[i] * (u @ T_[i])); v = np.cross(T_[i], u); nn = np.outer(np.cos(th), u) + np.outer(np.sin(th), v); P.append(Q[i] + nn * r[i]); N.append(nn); T.append(np.stack([th * max(r.max(), .01) * uv, np.full(sides + 1, L[i] * uv)], 1))
            if i: k = np.arange(sides); a, b = (i - 1) * (sides + 1) + k, i * (sides + 1) + k; F += [np.stack([a, a + 1, b], 1), np.stack([a + 1, b + 1, b], 1)]
        if close: k = np.arange(sides); a, b = (n - 1) * (sides + 1) + k, k; F += [np.stack([a, a + 1, b], 1), np.stack([a + 1, b + 1, b], 1)]
        if w is not None and np.ndim(w) == 2: w = np.repeat(w, sides + 1, 0)
        T = np.concatenate(T); s.raw(np.concatenate(P), np.concatenate(N), T[:, ::-1] if s.lay == 4 else T, np.concatenate(F), w=w)
        if caps and not close and s.lod < 2:
            for i, sg in ((0, -1), (n - 1, 1)):
                ring = P[i][:-1]; m = len(ring); c = np.vstack([ring, Q[i]]); k = np.arange(m); f = np.stack([k, (k + 1) % m, np.full(m, m)], 1); s.raw(c, np.repeat([T_[i] * sg], m + 1, 0), (c - Q[i])[:, :2], f if sg > 0 else f[:, ::-1], w=None if w is None or np.ndim(w) == 2 else w)
    def rod(s, a, b, r, sides=8, caps=True): s.tube([a, b], r, sides, caps)
    def prism(s, poly, th, at=(0, 0, 0), R=None, b=.003, uv=1, uvbox=None):
        """a flat outline in x,y (counter-clockwise), `th` thick along z, edges chamfered. uvbox=(u0,v0,u1,v1): the faces show that piece of the sign picture instead"""
        q = np.array(poly, float); n = len(q); b = b if s.lod < 1 else 0; e = np.roll(q, -1, 0) - q; ln = unit(np.stack([e[:, 1], -e[:, 0]], 1)); vn = unit(ln + np.roll(ln, 1, 0)); inn = q - vn * b; tri = ear(inn); a_ = np.cross(inn[tri[0][1]] - inn[tri[0][0]], inn[tri[0][2]] - inn[tri[0][0]]); tri = tri if a_ > 0 else tri[:, ::-1]; h = th / 2; lo, hi = q.min(0), q.max(0)
        tq = inn * uv if uvbox is None else np.stack([uvbox[0] + (inn[:, 0] - lo[0]) / (hi - lo)[0] * (uvbox[2] - uvbox[0]), uvbox[3] - (inn[:, 1] - lo[1]) / (hi - lo)[1] * (uvbox[3] - uvbox[1])], 1)
        pt = lambda P: (P if R is None else P @ R.T) + np.asarray(at, float); nr = lambda N: N if R is None else N @ R.T; Z = lambda q2, z: np.c_[q2, np.full(n, z)]
        s.raw(pt(Z(inn, h)), nr(np.repeat([[0, 0, 1.]], n, 0)), tq, tri); s.raw(pt(Z(inn, -h)), nr(np.repeat([[0, 0, -1.]], n, 0)), tq if uvbox is None else tq, tri[:, ::-1])
        P, N, T, F = [], [], [], []
        L = 0
        for i in range(n):
            j = (i + 1) % n; o = len(P); l = np.linalg.norm(q[j] - q[i]); nn = np.r_[ln[i], 0]
            for k, (z, qq, nz) in enumerate(((h, inn, 1), (h - b, q, 0), (-h + b, q, 0), (-h, inn, -1))):
                for m, vv in ((i, 0), (j, l)): P.append(np.r_[qq[m], z]); N.append(unit(nn + V(0, 0, nz) * .9)); T.append(((L + vv) * uv, z * uv))
            for k in ((0, 1, 2) if b else (1,)): F += [(o + k * 2, o + k * 2 + 2, o + k * 2 + 1), (o + k * 2 + 1, o + k * 2 + 2, o + k * 2 + 3)]
            L += l
        T = np.array(T); T = T if uvbox is None else T * 0 + [(uvbox[0] + uvbox[2]) / 2, uvbox[1] + (uvbox[3] - uvbox[1]) * .02]; s.raw(pt(np.array(P)), nr(np.array(N)), T, F)
    def grid(s, P, uv=None, two=False, flip=False, w=None, col=None, N=None):
        """a smooth sheet through a grid of points [i][j][3]"""
        P = np.asarray(P, float); a, b = P.shape[:2]
        if N is None: du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); N = unit(np.cross(dv, du))
        N = -N if flip else N
        if uv is None: uv = np.stack([np.cumsum(np.r_[np.zeros((1, b)), np.linalg.norm(np.diff(P, axis=0), axis=2)], 0), np.cumsum(np.c_[np.zeros((a, 1)), np.linalg.norm(np.diff(P, axis=1), axis=2)], 1)], 2)
        i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij'); q = (i * b + j).ravel(); F = np.r_[np.stack([q, q + 1, q + b], 1), np.stack([q + 1, q + b + 1, q + b], 1)]; F = F[:, ::-1] if flip else F
        g = lambda x: None if x is None else (np.asarray(x).reshape(-1, np.shape(x)[-1]) if np.ndim(x) == 3 else x)
        s.raw(P, N, uv, F, w=g(w), col=g(col))
        if two: s.raw(P, -N, uv, F[:, ::-1], w=g(w), col=g(col))
    def add(s, o, t=(0, 0, 0), R=None, k=1):
        """another finished mesh, placed"""
        d = o.done() if isinstance(o, Mesh) else o; s.push(t, R, k); s.raw(d['p'], d['n'], d['t'], d['f'], col=d['c'][:, :3], w=d['w'], lay=0); s.c[-1][:, 3] = d['c'][:, 3]; s.pop()
    def done(s):
        z = lambda l, k: np.concatenate(l) if l else np.zeros((0, k)); d = dict(p=z(s.p, 3), n=z(s.n, 3), t=z(s.t, 2), c=z(s.c, 4), w=z(s.w, 4), f=z(s.f, 3).astype(int)); a = d['p'][d['f']]; ok = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) > 1e-9; d['f'] = d['f'][ok]; return d

def openness(d, occ=None, rays=20, reach=1.2, floor=True, seed=1, power=1.):
    """share of open sky and surroundings each point sees (0..1), by rays against the mesh itself"""
    occ = occ or d; tree = BVHTree.FromPolygons([tuple(p) for p in occ['p']], [tuple(int(i) for i in f) for f in occ['f']]); r = np.random.default_rng(seed); g = (np.arange(rays) + .5) / rays; ph = np.pi * (1 + 5 ** .5) * np.arange(rays); H = np.stack([np.sqrt(g) * np.cos(ph), np.sqrt(1 - g), np.sqrt(g) * np.sin(ph)], 1); key = np.round(np.c_[d['p'] * 200, d['n'] * 4]).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); out = np.empty(len(first))
    for q, i in enumerate(first):
        p, n = d['p'][i], d['n'][i]; t = unit(np.cross(n, V(0, 1, 0) if abs(n[1]) < .9 else V(1, 0, 0))); D = H @ np.stack([t, n, np.cross(n, t)]); o = Vector(p + n * .004); s = 0
        for k in D:
            if floor and k[1] < -.02 and -p[1] / k[1] < reach: s += min(1, max(0, -p[1] / k[1]) / reach) ** .7; continue
            h = tree.ray_cast(o, Vector(k), reach); s += 1 if h[0] is None else (h[3] / reach) ** .7 * .9
        out[q] = s / rays
    return np.clip(out, 0, 1)[inv.ravel()] ** power

def save(name, lods, meta=None, ao=True, **kw):
    """write the levels of one model for pack.py"""
    os.makedirs(BUILD, exist_ok=True); out = {}
    for i, m in enumerate(lods):
        d = m.done() if isinstance(m, Mesh) else m
        if 'a' not in d: d['a'] = openness(d, **{**kw, 'rays': kw.get('rays', 20) if i == 0 else 12}) if ao else np.ones(len(d['p']))
        for k, v in d.items(): out[f'{k}{i}'] = v.astype(np.int32 if k == 'f' else np.float32)
    import json; out['meta'] = np.frombuffer(json.dumps({'lods': len(lods), **(meta or {})}).encode(), np.uint8); np.savez(os.path.join(BUILD, name + '.npz'), **out); print(f'{name:18s}', *(f"{len(out[f'f{i}'])}t/{len(out[f'p{i}'])}v" for i in range(len(lods))), flush=True)
