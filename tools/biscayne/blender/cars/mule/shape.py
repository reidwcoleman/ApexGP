"""Tools for building the old pickup in Blender (body.py, cabin.py): everything ends as loose triangles in PARTS[name] = [(P, N, material, C, U, door)].
Metres in the car's frame: x to the driver's left, y up, z ahead, origin on the road midway between the axles. door: 0 = stands with the car, 1 = left door, 2 = right door.
For painted sheet C is no colour but [rust, bare, own tone, 1] on top of what the patina picture says (patina.py, src/biscayne/cars/patina.ts)"""
import math, numpy as np, bpy, bmesh
from mathutils import Vector; from mathutils.geometry import delaunay_2d_cdt
A = np.array; X, Y, Z = np.eye(3); lin = np.linspace; PARTS = {}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
cum = lambda P: np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
def add(part, P, N, m, door=0, U=None):
    P, N = np.asarray(P, np.float32), np.asarray(N, np.float32); n = len(P); C = np.empty((n, 3, 4), np.float32); C[:] = m[1]; f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); bad = (f * N.sum(1)).sum(1) < 0; P, N = P.copy(), N.copy(); P[bad] = P[bad][:, ::-1]; N[bad] = N[bad][:, ::-1]; U = np.zeros((n, 3, 2), np.float32) if U is None else np.asarray(U, np.float32).copy(); U[bad] = U[bad][:, ::-1]
    for q in part.split('+'): PARTS.setdefault(q, []).append((P, N, m[0], C, U, door))
def put(part, V, F, m, ang=40, bev=0, seg=2, door=0, uv=None, out=True):
    """a closed body given by corners and faces, edges rounded by `bev`"""
    V = np.asarray(V, float).reshape(-1, 3); me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], [list(map(int, f)) for f in F]); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    if out: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    if bev:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bev; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(30); w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 90
        for p in me.polygons: p.use_smooth = True
        m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); o = bpy.data.objects.new('o', m2); me = m2
    else:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(ang))
    grab(part, me, m, door, uv); bpy.data.objects.remove(o)
def grab(part, me, m, door=0, uv=None, M=None):
    me.calc_loop_triangles(); t = A([l.loops[:] for l in me.loop_triangles]); lv = A([l.vertex_index for l in me.loops]); co = A([v.co[:] for v in me.vertices], np.float32); cn = A([n.vector[:] for n in me.corner_normals], np.float32); P, N = co[lv[t]], cn[t]
    if M is not None: P, N = P @ M[0].T + M[1], N @ M[0].T
    add(part, P, N, m, door, None if uv is None else uv(P.astype(float)))
def quads(a, b, closed=False): return [(i * b + j, i * b + (j + 1) % b, (i + 1) * b + (j + 1) % b, (i + 1) * b + j) for i in range(a - 1) for j in range(b if closed else b - 1)]
def cr(P, t):
    """a smooth line through points, t in 0..1 over all of them"""
    P = np.asarray(P, float); n = len(P) - 1; t = np.clip(np.asarray(t, float), 0, 1) * n; i = np.minimum(t.astype(int), n - 1); f = (t - i)[..., None]; Q = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]]); a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]; return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
def even(P, step, closed=False):
    """points along a line of straight pieces, none farther apart than `step`; its corners stay"""
    P = np.asarray(P, float); Q = np.concatenate([P, P[:1]]) if closed else P; out = []
    for a, b in zip(Q, Q[1:]): n = max(1, int(math.ceil(np.linalg.norm(b - a) / step - 1e-6))); out += [a + (b - a) * i / n for i in range(n)]
    return A(out if closed else out + [Q[-1]])
def rounded(p, r, n=5):
    p = np.asarray(p, float); out = []; R = np.broadcast_to(r, len(p))
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]; q = min(R[i], np.linalg.norm(a - b) * .48, np.linalg.norm(c - b) * .48); s, e = b + unit(a - b) * q, b + unit(c - b) * q
        if q < 1e-5: out.append(b); continue
        for t in lin(0, 1, n + 1): out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
    return A(out)
area = lambda p: .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
def inset(p, d):
    """an outline (anticlockwise) drawn in by d"""
    e = unit(np.roll(p, -1, 0) - p); f = np.roll(e, 1, 0); n = np.stack([-e[:, 1], e[:, 0]], 1); g = np.stack([-f[:, 1], f[:, 0]], 1); m = unit(n + g); return p + m * (d / np.maximum((m * n).sum(1), .5))[:, None]
def within(p, q):
    """which points q lie inside the outline p"""
    r = np.zeros(len(q), bool); a, b = p, np.roll(p, -1, 0)
    for (x0, y0), (x1, y1) in zip(a, b):
        k = (y0 > q[:, 1]) != (y1 > q[:, 1]); r[k] ^= q[k, 0] < (x1 - x0) * (q[k, 1] - y0) / (y1 - y0) + x0
    return r
def near(p, q, d):
    """which points q lie nearer than d to the points p"""
    r = np.zeros(len(q), bool)
    for i in range(0, len(p), 64): r |= (np.linalg.norm(q[:, None] - p[None, i:i + 64], axis=2) < d).any(1)
    return r
def normals(S, q, out, e=.0012):
    a, b = A([e, 0]), A([0, e]); n = unit(np.cross(S(q + a) - S(q - a), S(q + b) - S(q - b))); P = S(q); o = out(P) if callable(out) else np.broadcast_to(np.asarray(out, float), P.shape); f = (n * o).sum(1) < 0; n[f] *= -1; return n
def panel(part, m, S, outline, holes=(), out=X, grid=.03, roll=.004, lip=.012, lines=(), door=0, edge=.014, inner=None, holelip=None, back=None):
    """a sheet of steel: S(points [n, 2]) -> places; outline and holes in the same two measures (metres along the sheet), edges rolled over by `roll` and turned in by `lip`.
    lines: rows of points along creases, so that the net follows them. inner = material of the back of the sheet, laid 1.2 mm behind; back = how far"""
    rims = []; pts, seg = [], []; core = None
    for k, o in enumerate([outline, *holes]):
        o = np.asarray(o, float); o = o if (area(o) > 0) == (k == 0) else o[::-1]; o = even(o, edge, True); i0 = sum(len(p) for p in pts); q = inset(o, roll); pts.append(q); seg += [(i0 + i, i0 + (i + 1) % len(q)) for i in range(len(q))]; rims.append((o, k))
    ring = np.concatenate(pts); lo, hi = ring.min(0), ring.max(0); extra = [np.asarray(l, float) for l in lines]; free = np.concatenate(extra) if extra else np.zeros((0, 2)); tie = np.concatenate([np.r_[np.ones(len(l) - 1, bool), False] for l in extra]) if extra else np.zeros(0, bool)
    nx, ny = max(2, int((hi[0] - lo[0]) / grid)), max(2, int((hi[1] - lo[1]) / grid)); G = np.stack(np.meshgrid(lin(lo[0], hi[0], nx + 1), lin(lo[1], hi[1], ny + 1), indexing='ij'), -1).reshape(-1, 2) + ((np.arange((nx + 1) * (ny + 1)) * .61803) % 1)[:, None] * grid * .02
    def ok(q, d):
        k = within(pts[0], q)
        for h in pts[1:]: k &= ~within(h, q)
        return k & ~near(ring, q, d)
    if len(free): # (neighbours on a line are tied: the net must not cross a crease)
        k = ok(free, edge * .35); num = np.where(k, np.cumsum(k) - 1 + len(ring), -1); i = np.flatnonzero(tie & k & np.roll(k, -1)); seg += [(int(num[a]), int(num[a + 1])) for a in i]; free = free[k]
    G = G[ok(G, grid * .45)]; G = G[~near(free, G, grid * .4)] if len(free) else G; allp = np.concatenate([ring, free, G])
    V, _, F, *_ = delaunay_2d_cdt([Vector(p) for p in allp], seg, [], 0, 1e-6); V = A([v[:] for v in V]); F = A([f for f in F if len(f) == 3]); c = V[F].mean(1); k = within(pts[0], c)
    for h in pts[1:]: k &= ~within(h, c)
    F = F[k]; P, N = S(V), normals(S, V, out); add(part, P[F], N[F], m, door)
    if inner: d = back or .0012; add(part, (P - N * d)[F], -N[F], (inner, (0, 0, 0, 1)), door)
    for o, k in rims:
        n = normals(S, o, out); q = inset(o, .001); inward = unit(S(q) - S(o)); inward = unit(inward - n * (inward * n).sum(1, keepdims=True)); L = lip if k == 0 or holelip is None else holelip; steps = [(roll * (1 - math.sin(t)), roll * (1 - math.cos(t)), t) for t in lin(0, math.pi / 2, 4)] + ([(0, roll + L, math.pi / 2)] if L else []); B = S(o); rows = [(S(inset(o, e)) if e > 1e-6 else B) - n * d for e, d, _ in steps]; nn = [unit(n * math.cos(t) - inward * math.sin(t)) for *_, t in steps]; j = (np.arange(len(o)) + 1) % len(o)
        for (a, na), (b, nb) in zip(zip(rows, nn), zip(rows[1:], nn[1:])): add(part, np.concatenate([np.stack([a, a[j], b[j]], 1), np.stack([a, b[j], b], 1)]), np.concatenate([np.stack([na, na[j], nb[j]], 1), np.stack([na, nb[j], nb], 1)]), m, door)
def sheet(part, m, fn, nu, nv, out, door=0, uv=None):
    """an open net fn(u, v) -> [nu, nv, 3]"""
    u, v = (lin(0, 1, n) if np.ndim(n) == 0 else np.asarray(n) for n in (nu, nv)); P = fn(u, v); du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); n = unit(np.cross(du, dv)); o = out(P) if callable(out) else np.asarray(out, float); f = (n * o).sum(-1).sum() < 0; n = -n if f else n; i, j = np.meshgrid(np.arange(len(u) - 1), np.arange(len(v) - 1), indexing='ij'); i, j = i.ravel(), j.ravel(); T = [((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1))]; g = lambda Q: np.concatenate([np.stack([Q[a] for a in t], 1) for t in T]); U = None
    if uv is not None: Q = uv(*np.meshgrid(u, v, indexing='ij')); U = g(Q)
    add(part, g(P), g(n), m, door, U)
def lathe(part, prof, m, at=(0, 0, 0), ax=X, seg=48, sharp=38, a0=0, a1=2 * math.pi, door=0, f=None, up=None, inv=False):
    """turned round an axis: prof = [(radius, height along the axis[, material])]; f(angle, r, h) -> (r, h) shapes it on the way round. Written from the outside in (going up), or from the middle out: a dome that falls, a bowl that rises"""
    ax = unit(A(ax, float)); u = unit(np.cross(ax, up if up is not None else (Y if abs(ax[1]) < .9 else X))); v = np.cross(ax, u); at = A(at, float); a = lin(a0, a1, seg + 1); R = A([p[0] for p in prof], float); H = A([p[1] for p in prof], float); d = np.stack([np.diff(R), np.diff(H)], 1); fn = unit(np.stack([d[:, 1], -d[:, 0]], 1)) * (-1 if (R[0] == 0 and H[1] < H[0]) != inv else 1); lim = math.cos(math.radians(sharp))
    def nn(j, e): k = j - 1 if e == 0 else j + 1; q = fn[j] + (fn[k] if 0 <= k < len(fn) and fn[k] @ fn[j] > lim else 0); return q / max(np.linalg.norm(q), 1e-9)
    def ring(j): r, h = (np.full(seg + 1, R[j]), np.full(seg + 1, H[j])) if f is None else f(a, np.full(seg + 1, R[j]), np.full(seg + 1, H[j])); return at + np.outer(r * np.cos(a), u) + np.outer(r * np.sin(a), v) + np.outer(h, ax)
    q = lambda n: np.outer(n[0] * np.cos(a), u) + np.outer(n[0] * np.sin(a), v) + np.outer(np.full(seg + 1, n[1]), ax); i = np.arange(seg)
    for j in range(len(prof) - 1):
        if np.linalg.norm(d[j]) < 1e-7: continue
        P0, P1, n0, n1 = ring(j), ring(j + 1), q(nn(j, 0)), q(nn(j, 1)); add(part, np.concatenate([np.stack([P0[i], P0[i + 1], P1[i + 1]], 1), np.stack([P0[i], P1[i + 1], P1[i]], 1)]), np.concatenate([np.stack([n0[i], n0[i + 1], n1[i + 1]], 1), np.stack([n0[i], n1[i + 1], n1[i]], 1)]), prof[j][2] if len(prof[j]) > 2 else m, door)
circle = lambda r, n=10, b=1.: A([(math.cos(q) * r, math.sin(q) * r * b) for q in lin(0, 2 * math.pi, n + 1)[:-1]])
rect = lambda w, h: A([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)])
def sweep(part, path, prof, m, up=Y, size=None, closed=False, caps=True, ang=45, dense=0, door=0, bev=0):
    """a profile (across, up) drawn along a line; up = one direction, or one for each point"""
    path = np.asarray(path, float); path = cr(path, lin(0, 1, dense)) if dense else path; n = len(path); T = unit((np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else np.gradient(path, axis=0)); up = np.broadcast_to(np.asarray(up, float), path.shape); u = unit(up - T * (up * T).sum(1, keepdims=True)); s = np.cross(T, u); prof = np.asarray(prof, float); prof = np.broadcast_to(prof, (n, *prof.shape)) if prof.ndim == 2 else prof; k = prof.shape[1]; size = np.ones(n) if size is None else np.asarray(size, float)
    V = (path[:, None] + (s[:, None] * prof[..., :1] + u[:, None] * prof[..., 1:]) * size[:, None, None]).reshape(-1, 3); F = [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k) for i in range(n if closed else n - 1) for j in range(k)]
    if caps and not closed: F += [tuple(range(k)), tuple((n - 1) * k + j for j in range(k))[::-1]]
    put(part, V, F, m, ang, bev, door=door)
tube = lambda part, path, r, m, n=10, **k: sweep(part, path, circle(r, n), m, k.pop('up', A([.13, .97, .21])), ang=70, **k)
def box(part, c, s, m, bev=.004, R=None, door=0, seg=2, taper=(1, 1)):
    """a block: middle, size, rounded edges; taper = the top's share of the foot (x, z)"""
    h = A(s, float) / 2; V = A([[(-1) ** (i + 1) * h[0] * (taper[0] if j else 1), (-1) ** (j + 1) * h[1], (-1) ** (k + 1) * h[2] * (taper[1] if j else 1)] for i in (0, 1) for j in (0, 1) for k in (0, 1)]); V = V if R is None else V @ np.asarray(R).T; put(part, V + A(c, float), [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, 30, bev, seg, door)
def turn(ax, deg): a = math.radians(deg); ax = unit(A(ax, float)); K = A([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def frame(o, n, up=Y):
    """a drawing board: n looks at the reader, a to his right, b up, c toward him"""
    o, n = A(o, float), unit(A(n, float)); b = unit(A(up, float) - n * (A(up, float) @ n)); a = np.cross(b, n); return lambda p, c=0.: o + np.asarray(p, float)[..., :1] * a + np.asarray(p, float)[..., 1:2] * b + (np.asarray(c, float)[..., None] if np.ndim(c) else c) * n
def turned(part, poly, prof, fr, m, first=False, last=True, ang=40, door=0, uv=None):
    """an outline (anticlockwise as the reader sees it) in steps (how far in, how high)"""
    L = [fr(inset(poly, d), c) for d, c in prof]; n = len(poly); V = np.concatenate(L); F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(L) - 1) for j in range(n)]
    if first: F.append(tuple(range(n))[::-1])
    if last: F.append(tuple((len(L) - 1) * n + j for j in range(n)))
    put(part, V, F, m, ang, 0, door=door, uv=uv, out=False)
def words(part, s, h, deep, fr, m, bev=.0006, font=None, door=0, gap=1., bold=0.):
    """raised letters on a board"""
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = h * 1.37; c.offset = bold; c.extrude = deep / 2; c.bevel_depth = bev; c.bevel_resolution = 1; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = gap; c.resolution_u = 5
    if font: c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); O, a, b, n = fr(A([[0., 0]]))[0], fr(A([[1., 0]]))[0], fr(A([[0., 1]]))[0], fr(A([[0., 0]]), 1.)[0]; R = np.stack([a - O, b - O, n - O], 1); grab(part, me, m, door, None, (R.astype(np.float32), (O + (n - O) * deep / 2).astype(np.float32))); bpy.data.objects.remove(o)
def save(path):
    out = {}
    for k, L in PARTS.items():
        for n, i in (('P', 0), ('N', 1), ('C', 3), ('U', 4)): out[f'{k}.{n}'] = np.concatenate([q[i] for q in L])
        out[k + '.m'] = np.concatenate([np.full(len(q[0]), q[2]) for q in L]).astype('U10'); out[k + '.d'] = np.concatenate([np.full(len(q[0]), q[5]) for q in L]).astype(np.uint8); print(k, len(out[k + '.P']), {m: int((out[k + '.m'] == m).sum()) for m in np.unique(out[k + '.m'])})
    np.savez(path, **out)
