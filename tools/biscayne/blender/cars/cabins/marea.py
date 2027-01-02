"""The cabin of the Marea 8T, built from nothing in Blender round the car's own body.   -> public/biscayne/cars/cabin_marea.binz
    heavy.sh blender <cars venv>/python cabins/marea.py      (starts Blender itself, then packs)
Metres in the car's frame: x to the driver's left, y up, z ahead, 0 = middle of the car on the road. The file holds x, y, z less AT (see `fit.at`).
Everything that touches the skin hangs on the outlines of the panes (WS, ST, SB, WT) and on ROOF, which were measured in marea_hi.binz: a new body wants new numbers there.
What makes the class: a low dash and a deep windscreen, thin pillars, a wheel without a single key, a slim display that stands free on the column with a rocker at each end, round vents, an upright
screen on a mast that floats before the dash, one band of coloured leather that runs along the dash and down the mast ("the tide"), carbon sills, shells for seats, next to no switches.
Parts: fix (dash, mast, doors, floor), top (pillars, roof: the first person lifts it with the body's own roof, see `extra`), seats, wheel, mirror, padL, padR (paddles)"""
import sys, os, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..')); TMP = ROOT + '/assets-src/biscayne/cars/cabin_marea.npz'
AT = np.array([0, -.06, .30]); EYE = (.365, 1.015, -.170); WHEEL = np.array([.365, .745, .385]); TILT = .36
try: import bpy, bmesh
except ImportError: bpy = None

def build():
    A = np.array; X, Y, Z = np.eye(3); bpy.ops.wm.read_factory_settings(use_empty=True); PARTS = {}
    lin = np.linspace; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
    # ---- what things are made of: material, colour (sRGB, a > .5: this colour and not the car's trim)
    BLACK, BLUE, THREAD, SUEDE, GREY = (.245, .250, .262, 1), (.105, .245, .43, 1), (.26, .55, .86, 1), (.190, .200, .220, 1), (.27, .27, .28, 1)
    LEA, BLU, SUE, CAR, SAT, GLO, PLA, DRK, STI, RUB, CLO = ('leather', BLACK), ('leather', BLUE), ('suede', SUEDE), ('carbon', BLACK), ('satin', GREY), ('gloss', BLACK), ('plastic', BLACK), ('gen', (.045, .046, .05, .85)), ('stitch', THREAD), ('rubber', BLACK), ('cloth', (.25, .255, .27, 1)); SLA, SUL, HED, FIN = ('leather', (.300, .310, .330, 1)), ('suede', (.280, .288, .306, 1)), ('cloth', (.215, .220, .233, 1)), ('gen', (.19, .195, .205, .45)) # (dark, but not a hole: under a roof everything looks two stops darker)
    GRAPH, REDM, WHITE, QUIET = ('genm', (.36, .37, .39, .34)), ('genm', (.62, .035, .03, .30)), ('gen', (.78, .78, .76, .5)), ('stitch', (.30, .31, .33, 1))
    # ---- making: every shape goes through Blender's own mesh (normals, bevels) and lands as triangles in PARTS
    def put(part, V, F, m, ang=40, to=None, bev=0, uv=None, out=False, seg=2):
        V = np.asarray(V, float).reshape(-1, 3); me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], [list(map(int, f)) for f in F]); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o)
        if out or to is not None or bev:
            bm = bmesh.new(); bm.from_mesh(me)
            if bev: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
            if out or to is not None: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            if to is not None: # an open sheet: its face is the side that looks at `to`
                k = sum(f.calc_area() * (1 if (np.array(to) - np.array(f.calc_center_median())) @ np.array(f.normal) > 0 else -1) for f in bm.faces)
                if k < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
            bm.to_mesh(me); bm.free()
        if bev:
            md = o.modifiers.new('b', 'BEVEL'); md.width = bev; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(35); md.harden_normals = False; w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 90
            for p in me.polygons: p.use_smooth = True
            ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2 = bpy.data.meshes.new_from_object(ev); bpy.data.objects.remove(o); o = bpy.data.objects.new('o', m2); me = m2
        else:
            for p in me.polygons: p.use_smooth = True
            me.set_sharp_from_angle(angle=math.radians(ang))
        me.calc_loop_triangles(); t = np.array([l.loops[:] for l in me.loop_triangles]); lv = np.array([l.vertex_index for l in me.loops]); co = np.array([v.co[:] for v in me.vertices], np.float32); cn = np.array([n.vector[:] for n in me.corner_normals], np.float32); P, N = co[lv[t]], cn[t]; U = np.zeros((len(t), 3, 2), np.float32) if uv is None else np.asarray(uv(P.astype(float)), np.float32); C = np.empty((len(t), 3, 4), np.float32); C[:] = m[1]
        for q in part.split('+'): PARTS.setdefault(q, []).append((P, N, m[0], C, U))
        bpy.data.objects.remove(o); return P
    def mirror(part, k): # what was put into `part` since k once more for the other side
        for P, N, m, C, U in PARTS[part][k:]: Q, M = P[:, ::-1].copy(), N[:, ::-1].copy(); Q[..., 0] *= -1; M[..., 0] *= -1; PARTS[part].append((Q, M, m, C[:, ::-1], U[:, ::-1]))
    mark = lambda part: len(PARTS.setdefault(part, []))
    def cr(P, t): # a smooth line through points, t in 0..1 over all of them
        P = np.asarray(P, float); n = len(P) - 1; t = np.clip(np.asarray(t, float), 0, 1) * n; i = np.minimum(t.astype(int), n - 1); f = (t - i)[..., None]; Q = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]]); a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]; return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
    def table(T): # a smooth sheet through a net of points T[u][v]
        T = np.asarray(T, float)
        def fn(u, v): # u, v = the lines of a net -> points [len(u), len(v), 3]
            R = np.stack([cr(T[i], v) for i in range(len(T))]); return np.stack([cr(R[:, j], u) for j in range(len(v))], 1)
        return fn
    def ease(P, k=3): # evens out the kinks at the knots of a line
        for _ in range(k): P = np.concatenate([P[:1], (P[:-2] + 2 * P[1:-1] + P[2:]) / 4, P[-1:]])
        return P
    cum = lambda P: np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    def quads(a, b): return [(i * b + j, i * b + j + 1, (i + 1) * b + j + 1, (i + 1) * b + j) for i in range(a - 1) for j in range(b - 1)]
    class On: # a finished sheet: where a point (u, v) of it lies, and which way it faces
        def __init__(s, us, vs, P, N): s.us, s.vs, s.P, s.N = us, vs, P, N; s.Lu, s.Lv = cum(P[:, P.shape[1] // 2])[-1], cum(P[P.shape[0] // 2])[-1]
        def at(s, u, v):
            u, v = np.clip(u, 0, 1), np.clip(v, 0, 1); i = np.clip(np.searchsorted(s.us, u) - 1, 0, len(s.us) - 2); j = np.clip(np.searchsorted(s.vs, v) - 1, 0, len(s.vs) - 2); a = ((u - s.us[i]) / (s.us[i + 1] - s.us[i]))[:, None]; b = ((v - s.vs[j]) / (s.vs[j + 1] - s.vs[j]))[:, None]; g = lambda Q: Q[i, j] * (1 - a) * (1 - b) + Q[i + 1, j] * a * (1 - b) + Q[i, j + 1] * (1 - a) * b + Q[i + 1, j + 1] * a * b; return g(s.P), unit(g(s.N))
    def pad(part, fn, nu, nv, m, to, r=.010, h=.006, puff=0., f=None, sides='lrbt', back=False):
        """a covered panel: the sheet fn(us, vs), its edges rolled down by h over a width r (sides: which), swelling by puff, f(u, v, P) = more height. -> On"""
        S = fn(lin(0, 1, 9), lin(0, 1, 9)); Lu, Lv = cum(S[:, 4])[-1], cum(S[4])[-1]; roll = A([0, .12, .35, .65, 1.])
        def line(n, L, a, b): e = roll * min(.45, r / L); q = lin(e[-1] if a else 0, 1 - e[-1] if b else 1, n); return np.concatenate([e[:-1] if a else [], q, (1 - e[:-1])[::-1] if b else []])
        us, vs = line(nu, Lu, 'l' in sides, 'r' in sides), line(nv, Lv, 'b' in sides, 't' in sides); P = fn(us, vs); n = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)))
        if ((A(to) - P) * n).sum() < 0: n = -n
        U, V = np.meshgrid(us, vs, indexing='ij'); D = np.full(U.shape, 9.); W = np.ones(U.shape)
        for k, d in (('l', U * Lu), ('r', (1 - U) * Lu), ('b', V * Lv), ('t', (1 - V) * Lv)):
            if k in sides: D = np.minimum(D, d); W = W * np.clip(d / (r * 5), 0, 1) ** .6
        e = np.clip(1 - D / r, 0, 1); H = -h * (1 - np.sqrt(np.maximum(1 - e * e, 0))) + puff * W
        if f is not None: H = H + f(U, V, P)
        Q = P + n * H[..., None]; put(part, Q, quads(len(us), len(vs)), m, 60, to=to); N2 = unit(np.cross(np.gradient(Q, axis=0), np.gradient(Q, axis=1))); N2 = np.where((N2 * n).sum(-1, keepdims=True) < 0, -N2, N2); return On(us, vs, Q, N2)
    def sheet(part, fn, nu, nv, m, to, ang=60): P = fn(lin(0, 1, nu), lin(0, 1, nv)); put(part, P, quads(nu, nv), m, ang, to=to)
    def frame(o, n, up): # a drawing board: n looks at the reader, a to his right, b up, c toward him
        o, n = A(o, float), unit(A(n, float)); b = unit(A(up, float) - n * (A(up, float) @ n)); a = np.cross(b, n); return lambda p, c=0.: o + np.asarray(p)[..., :1] * a + np.asarray(p)[..., 1:2] * b + (np.asarray(c, float)[..., None] if np.ndim(c) else c) * n
    def rounded(p, r, n=3): # corners of an outline cut round
        p = np.asarray(p, float); out = []; R = np.broadcast_to(r, len(p))
        for i in range(len(p)):
            a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]; q = min(R[i], np.linalg.norm(a - b) * .48, np.linalg.norm(c - b) * .48); s, e = b + unit(a - b) * q, b + unit(c - b) * q
            if q < 1e-5: out.append(b); continue
            for t in lin(0, 1, n + 1): out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
        return A(out)
    def inset(p, d): e = unit(np.roll(p, -1, 0) - p); f = np.roll(e, 1, 0); n = np.stack([-e[:, 1], e[:, 0]], 1); g = np.stack([-f[:, 1], f[:, 0]], 1); m = unit(n + g); return p + m * (d / np.maximum((m * n).sum(1), .45))[:, None]
    def turned(part, poly, prof, fr, m, first=False, last=True, ang=40, uv=None, dc=None):
        """an outline (anticlockwise as the reader sees it) in steps (how far in, how high): bezels, buttons, pans. dc(p) = height added at a point of the board"""
        L = [(lambda q: fr(q, c + (dc(q) if dc else 0) if dc is None or np.ndim(c) == 0 else c))(inset(poly, d)) for d, c in prof]; n = len(poly); V = np.concatenate(L); F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(L) - 1) for j in range(n)]
        if first: F.append(tuple(range(n))[::-1])
        if last: F.append(tuple((len(L) - 1) * n + j for j in range(n)))
        put(part, V, F, m, ang, uv=uv)
    hexa = lambda w, h, c: A([(-w / 2, 0), (-w / 2 + c, -h / 2), (w / 2 - c, -h / 2), (w / 2, 0), (w / 2 - c, h / 2), (-w / 2 + c, h / 2)]); rect = lambda w, h: A([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)])
    def button(part, poly, fr, m, high=.004, deep=.004, e=.0016): turned(part, poly, [(0, -deep), (0, high - e), (e * .3, high - e * .35), (e, high)], fr, m, ang=50)
    def icon(part, fr, w, h, name, c=0., m=('icon', (.75, .74, .72, .5))):
        i = 'esc sport mode park hazard lock lamp defrost seat fan auto ac recirc start plus minus phone voice menu ok up down vol skip rear cam nose exhaust gate mirror light null 1 2 3 4 5 6 7 8'.split().index(name); u0, v0 = (i % 8) / 8, (i // 8) / 5; b = rect(w, h); put(part, fr(b, c), [(0, 1, 2, 3)], m, uv=lambda P: (lambda q: np.stack([u0 + q[..., 0] / 8, v0 + (1 - q[..., 1]) / 5], -1))(np.stack([(P - fr(A([[0, 0]]), c)[0]) @ (fr(A([[1., 0]]), c)[0] - fr(A([[0, 0]]), c)[0]) / w + .5, (P - fr(A([[0, 0]]), c)[0]) @ (fr(A([[0, 1.]]), c)[0] - fr(A([[0, 0]]), c)[0]) / h + .5], -1)))
    def sweep(part, path, prof, m, up, size=None, closed=False, caps=True, ang=50, dense=0):
        """a profile (list of (across, up) or per place) drawn along a line; `up` = one direction or one for each place"""
        path = np.asarray(path, float); path = cr(path, lin(0, 1, dense)) if dense else path; n = len(path); T = unit((np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else np.gradient(path, axis=0)); up = np.broadcast_to(up, path.shape) if np.ndim(up) == 1 else np.asarray(up); u = unit(up - T * (up * T).sum(1, keepdims=True)); s = np.cross(T, u); prof = np.asarray(prof, float); prof = np.broadcast_to(prof, (n, *prof.shape)) if prof.ndim == 2 else prof; k = prof.shape[1]; size = np.ones(n) if size is None else np.asarray(size)
        V = (path[:, None] + (s[:, None] * prof[..., :1] + u[:, None] * prof[..., 1:]) * size[:, None, None]).reshape(-1, 3); m_ = n if closed else n - 1; F = [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k) for i in range(m_) for j in range(k)]
        if caps and not closed: F += [tuple(range(k)), tuple((n - 1) * k + j for j in range(k))[::-1]]
        put(part, V, F, m, ang, out=True)
    ring = lambda r, n=8, a=0, b=1.: A([(math.cos(q + a) * r, math.sin(q + a) * r * b) for q in lin(0, 2 * math.pi, n + 1)[:-1]])
    def soft(w, h, r, n=2): return rounded(rect(w, h), r, n) # profile of a bar
    def stitch(part, P, N, off=(0,), pitch=.0084, l=.0056, w=.00072, h=.0011, m=STI):
        """a row of thread along a line on a sheet: each stitch dips into the leather at both ends (six corners: there are thousands)"""
        P, N = np.asarray(P, float), np.asarray(N, float); L = cum(P); n = int(L[-1] / pitch)
        if n < 1: return
        s = (np.arange(n) + .5) * L[-1] / n; V, F = [], []; at = lambda q, Q: np.stack([np.interp(q, L, Q[:, i]) for i in range(3)], 1)
        a, b, nn = at(s - l / 2, P), at(s + l / 2, P), unit(at(s, N)); t = unit(b - a); sd = np.cross(t, nn)
        for o in off:
            c = sd * o; V.append(np.stack([a + c - sd * w * .8 - nn * .0002, a + c + sd * w * .8 - nn * .0002, b + c + sd * w * .8 - nn * .0002, b + c - sd * w * .8 - nn * .0002, a * .82 + b * .18 + c + nn * h, a * .18 + b * .82 + c + nn * h], 1).reshape(-1, 3)); k0 = sum(len(q) for q in V[:-1]); F += [tuple(k0 + 6 * i + j for j in f) for i in range(n) for f in ((0, 4, 1), (1, 4, 5, 2), (2, 5, 3), (3, 5, 4, 0))]
        V = np.concatenate(V); nf = len(F); q = np.cross(V[F[0][1]] - V[F[0][0]], V[F[0][2]] - V[F[0][0]]) @ nn[0]; put(part, V, F if q > 0 else [f[::-1] for f in F], m, 180)
    def hem(part, S, side, d=.007, a=.02, b=.98, off=(0,), n=60, **k): # thread along an edge of a sheet, d inside it
        t = lin(a, b, n); q = np.full(n, d); u, v = (t, q / S.Lv) if side == 'b' else (t, 1 - q / S.Lv) if side == 't' else (q / S.Lu, t) if side == 'l' else (1 - q / S.Lu, t); stitch(part, *S.at(u, v), off=off, **k)
    TWO = (-.0032, .0032)
    def combs(S, size, keep, ease=None): # sides of a comb of hexagons laid over a sheet, as short lines in (u, v)
        E = {}; R = size / math.sqrt(3); nx, ny = int(S.Lu / (1.5 * R)) + 2, int(S.Lv / size) + 2
        for i in range(-1, nx):
            for j in range(-1, ny):
                c = A([i * 1.5 * R, (j + (i % 2) * .5) * size]); q = [c + R * A([math.cos(k * math.pi / 3), math.sin(k * math.pi / 3)]) for k in range(6)]
                for k in range(6): a, b = q[k], q[(k + 1) % 6]; E[tuple(np.round((a + b) * 500).astype(int))] = (a / (S.Lu, S.Lv), b / (S.Lu, S.Lv))
        return [(a, b) for a, b in E.values() if keep(*((a + b) / 2)) and 0 < min(a.min(), b.min()) and max(a.max(), b.max()) < 1]
    def quilt(L, w=.006, deep=.0022): # grooves under such lines: height for `pad`
        def f(U, V, P, Lu=[0], Lv=[0]):
            lu, lv = cum(P[:, P.shape[1] // 2])[-1], cum(P[P.shape[0] // 2])[-1]; H = np.full(U.shape, 9.); p = np.stack([U * lu, V * lv], -1)
            for a, b in L: a, b = a * (lu, lv), b * (lu, lv); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); H = np.minimum(H, np.linalg.norm(p - a - t[..., None] * d, axis=-1))
            return -deep * np.exp(-(H / w) ** 2)
        return f
    EY = A([.37, .95, -.05]); IN = A([0, .72, .1])

    def line(part, P, N, m=DRK, w=.0011, h=.0004): # a gap between two panels: a thin dark line that lies on a surface
        P, N = np.asarray(P, float), unit(np.asarray(N, float)); T = unit(np.gradient(P, axis=0)); s = np.cross(T, N) * w; V = np.stack([P - s, P + N * h, P + s], 1).reshape(-1, 3); put(part, V, quads(len(P), 3), m, 180, to=(P + N * 5).mean(0))
    def knurl(r, n, d=.0012): return A([(math.cos(q) * k, math.sin(q) * k) for q, k in ((math.pi * i / n, r if i % 2 else r - d) for i in range(n * 2))])
    GLYPH = dict(D=[[(-.3, -.5), (-.3, .5), (.1, .5), (.32, .25), (.32, -.25), (.1, -.5), (-.3, -.5)]], N=[[(-.32, -.5), (-.32, .5), (.32, -.5), (.32, .5)]], R=[[(-.3, -.5), (-.3, .5), (.12, .5), (.3, .36), (.3, .14), (.12, 0), (-.3, 0)], [(.05, 0), (.32, -.5)]], H=[[(-.3, -.5), (-.3, .5)], [(.3, -.5), (.3, .5)], [(-.3, 0), (.3, 0)]], P=[[(-.3, -.5), (-.3, .5), (.12, .5), (.3, .36), (.3, .14), (.12, 0), (-.3, 0)]])
    def letter(part, fr, k, h, c, w=.13): # a letter that glows by night like the small pictures (its dots lie on the white of the minus sign)
        for L in GLYPH[k]:
            for a, b in zip(L[:-1], L[1:]): a, b = A(a, float) * h, A(b, float) * h; t = unit(b - a); s = A([-t[1], t[0]]) * w * h / 2; e = t * w * h / 2; put(part, fr(A([a - e - s, b + e - s, b + e + s, a - e + s]), c), [(0, 1, 2, 3)], ('icon', (.75, .74, .72, .5)), uv=lambda P: np.broadcast_to(A([.9375, .30]), (*P.shape[:-1], 2)))

    # ---- the car's openings (left half; measured)
    WS = A([(.763, .790, 1.103), (.758, .806, 1.067), (.739, .833, 1.018), (.712, .871, .943), (.678, .919, .842), (.637, .975, .719), (.600, 1.027, .599), (.575, 1.063, .509), (.556, 1.084, .454), (.532, 1.096, .435)])      # side of the windscreen, from its foot up
    WT = A([(.532, 1.096, .435), (.493, 1.104, .435), (.433, 1.112, .442), (.36, 1.12, .45), (.282, 1.128, .458), (.197, 1.134, .464), (.101, 1.139, .468), (0, 1.141, .47)])                                                          # its upper edge to the middle
    WB = A([(0, .766, 1.421), (.158, .766, 1.408), (.31, .768, 1.374), (.449, .77, 1.327), (.566, .773, 1.274), (.652, .777, 1.224), (.711, .78, 1.18), (.748, .783, 1.14), (.763, .79, 1.103), (.772, .79, 1.04)])                  # its foot
    ST = A([(.796, .793, .994), (.785, .796, .992), (.775, .806, .974), (.765, .824, .937), (.75, .85, .887), (.731, .88, .83), (.706, .917, .758), (.674, .961, .665), (.643, 1.003, .568), (.617, 1.036, .488), (.596, 1.06, .418), (.578, 1.079, .347), (.563, 1.093, .274), (.551, 1.104, .199), (.543, 1.109, .116), (.539, 1.109, .021), (.538, 1.103, -.077), (.54, 1.094, -.167), (.542, 1.085, -.233), (.54, 1.08, -.285), (.519, 1.073, -.374), (.498, 1.068, -.434), (.473, 1.066, -.5), (.446, 1.068, -.567), (.425, 1.069, -.623), (.415, 1.06, -.658)])  # side window, upper edge from the front back
    SB = A([(.413, .968, -.775), (.428, .954, -.761), (.466, .937, -.704), (.521, .921, -.622), (.582, .907, -.535), (.634, .897, -.444), (.669, .887, -.351), (.688, .88, -.279), (.701, .872, -.208), (.723, .852, -.042), (.736, .838, .071), (.748, .825, .178), (.758, .815, .261), (.766, .807, .331), (.773, .801, .403), (.78, .797, .477), (.784, .796, .549), (.791, .794, .713), (.796, .792, .858), (.799, .792, .981)])  # its lower edge from the back forward
    byz = lambda C, z: np.stack([np.interp(z, C[np.argsort(C[:, 2]), 2], C[np.argsort(C[:, 2]), i]) for i in range(3)], -1); sill = lambda z: byz(SB, np.asarray(z, float)); rail = lambda z: byz(ST, np.asarray(z, float))
    ROOFZ = A([-.65, -.6, -.5, -.4, -.3, -.2, -.1, 0, .1, .2, .3, .4, .45, .48]); ROOFX = A([0, .1, .2, .3, .4, .45, .5]) # the skin's inside, from below
    ROOF = A([(1.132, 1.130, 1.125, 1.115, 1.098, 1.085, 1.070), (1.142, 1.140, 1.131, 1.123, 1.105, 1.094, 1.078), (1.156, 1.154, 1.148, 1.139, 1.124, 1.110, 1.090), (1.168, 1.166, 1.161, 1.153, 1.139, 1.128, 1.105), (1.180, 1.178, 1.173, 1.165, 1.152, 1.143, 1.114), (1.192, 1.189, 1.184, 1.176, 1.163, 1.158, 1.129), (1.201, 1.198, 1.193, 1.184, 1.172, 1.165, 1.140), (1.206, 1.204, 1.198, 1.189, 1.176, 1.169, 1.149), (1.207, 1.204, 1.198, 1.189, 1.176, 1.168, 1.155), (1.202, 1.199, 1.192, 1.183, 1.171, 1.163, 1.157), (1.191, 1.187, 1.180, 1.171, 1.159, 1.151, 1.143), (1.172, 1.169, 1.162, 1.153, 1.139, 1.131, 1.120), (1.150, 1.147, 1.142, 1.131, 1.118, 1.110, 1.104), (1.139, 1.137, 1.132, 1.124, 1.114, 1.108, 1.100)])
    def roofy(x, z): x, z = np.clip(np.abs(x), 0, .5), np.clip(z, -.65, .48); i = np.clip(np.searchsorted(ROOFZ, z) - 1, 0, len(ROOFZ) - 2); j = np.clip(np.searchsorted(ROOFX, x) - 1, 0, len(ROOFX) - 2); a = (z - ROOFZ[i]) / (ROOFZ[i + 1] - ROOFZ[i]); b = (x - ROOFX[j]) / (ROOFX[j + 1] - ROOFX[j]); return ROOF[i, j] * (1 - a) * (1 - b) + ROOF[i + 1, j] * a * (1 - b) + ROOF[i, j + 1] * (1 - a) * b + ROOF[i + 1, j + 1] * a * b

    # ================================================================ top: thin pillars and the roof, suede
    k0 = mark('top')
    def pillar(us, vs): # u from the foot up, v from the windscreen to the side window
        a = cr(np.concatenate([WS, A([(.527, 1.108, .372)])]), us); b = rail(np.interp(us, [0, .09, .90, 1], [.985, .915, .428, .30])); a = a + A([-.011, -.004, -.003]); b = b + A([-.001, -.007, 0]); m = (a + b) / 2; i = unit(A([0, .72, -.05]) - m * A([1, 1, 0]) + A([0, 0, -.25])); d = np.linalg.norm(b - a, axis=1)[:, None]; P = []
        for v in vs: s = math.sin(math.pi * v); P.append(a * (1 - v) + b * v + i * (s ** .6) * np.minimum(.024, .26 * d + .005))
        return np.stack(P, 1)
    S = pad('top', pillar, 40, 9, HED, (0, .6, -.2), r=.004, h=.0015, sides='bt'); stitch('top', *S.at(lin(.10, .97, 90), np.full(90, .72)), m=QUIET)
    sweep('top', cr(WS, lin(0, .97, 30)) + A([-.0110, -.0055, -.003]), ring(.0048, 6), RUB, X); sweep('top', rail(lin(.985, -.60, 60)) + A([-.002, -.0085, 0]), ring(.0056, 6), RUB, X)
    zf = lambda x: np.interp(np.abs(x), WT[::-1, 0], WT[::-1, 2]); yf = lambda x: np.interp(np.abs(x), WT[::-1, 0], WT[::-1, 1]); zr = lambda x: np.interp(np.abs(x), [0, .15, .27, .354, .383, .43], [-.586, -.597, -.617, -.641, -.651, -.640]); yr = lambda x: np.interp(np.abs(x), [0, .15, .27, .354, .383, .43], [1.123, 1.117, 1.104, 1.088, 1.081, 1.066])
    def roof(us, vs): # u from the rail to the middle, v from the windscreen back
        P = np.zeros((len(us), len(vs), 3))
        for i, u in enumerate(us):
            for j, v in enumerate(vs):
                x = .53 * (1 - u); z = zf(x) - .003 - .06 * float(smooth(.47, .53, x)) + (zr(x) + .003 - zf(x)) * v; R = rail(np.clip(z, -.62, .43)); x = (R[0] - .003) * (1 - u); t = R[0] - x; y = R[1] - .010; top = float(roofy(x, z)) - .020; y = y + (max(top, y) - y) * float(smooth(0, .085, t)) ** .8; y = min(y, yf(x) - .013 + .50 * max(0, zf(x) - z) ** .9) if u > .06 else y; y = min(y, yr(x) - .006 + .6 * max(0, z - zr(x)) ** .9) if u > .06 else y; P[i, j] = (x, y, z)
        return P
    pad('top', roof, 24, 30, HED, (0, .5, 0), r=.004, h=.001, sides='b'); q = cr(WT, lin(0, 1, 24)); sweep('top', q + A([0, -.0125, .002]), ring(.0050, 6), RUB, Y, caps=False)
    line('top', *(lambda P: (P + A([0, -.0006, 0]), np.broadcast_to(-Y, P.shape)))(A([(x, float(roofy(x, z)) - .0205, z) for x, z in zip(lin(.44, 0, 24), np.full(24, -.02))])), w=.0014) # where the lining's front and back halves meet
    # a visor: a thin board let into the roof
    def visor(us, vs): return np.stack([np.stack([np.interp(us, [0, 1], [.500, .140]), np.minimum(yf(np.interp(us, [0, 1], [.500, .140])) - .0260 + .105 * v ** .9 * .40, 9), zf(np.interp(us, [0, 1], [.500, .140])) - .034 - .112 * v], 1) for v in vs], 1)
    S = pad('top', visor, 16, 10, HED, (.3, .4, .2), r=.012, h=.007, puff=.002); hem('top', S, 't', .009, n=40, m=QUIET); hem('top', S, 'b', .007, n=40, m=QUIET); hem('top', S, 'l', .010, n=16, m=QUIET); hem('top', S, 'r', .010, n=16, m=QUIET)
    # the post behind the door, in front of the strut the body has there, and the slim one beside the rear window
    post = table([[(.507, 1.072, -.265), (.560, .988, -.262), (.628, .888, -.258)], [(.488, 1.064, -.300), (.545, .975, -.300), (.612, .872, -.300)], [(.474, 1.060, -.365), (.530, .968, -.375), (.594, .872, -.385)], [(.462, 1.058, -.440), (.522, .966, -.455), (.590, .882, -.470)]]); pad('top', post, 12, 14, HED, (0, .7, .2), r=.008, h=.005, sides='lr')
    sweep('top', [(.405, 1.078, -.640), (.402, 1.010, -.690), (.400, .938, -.742)], soft(.026, .030, .008, 2), HED, X, dense=8)
    mirror('top', k0)
    # what the roof carries in the middle: a slim pod with two lamps and three keys, and the foot of the mirror
    pod = [[(-w, y + h, z), (-w * .95, y, z), (-w * .7, y - h * .8, z), (0, y - h, z), (w * .7, y - h * .8, z), (w * .95, y, z), (w, y + h, z)] for z, y, w, h in ((.150, 1.180, .062, .004), (.190, 1.166, .078, .012), (.300, 1.148, .086, .017), (.405, 1.126, .078, .014), (.465, 1.112, .058, .009), (.520, 1.095, .040, .006))]
    sheet('top', table(pod), 22, 13, HED, (0, .3, .2), 60); f2 = frame((0, 1.1335, .262), (0, -1, -.17), Z); turned('top', rounded(rect(.118, .040), .016, 4), [(0, -.004), (0, .0016), (.001, .003), (.003, .0032), (.0045, .0018)], f2, GLO)
    for i, n in enumerate(('null', 'hazard', 'null')): g = (lambda p, c=0., x=(i - 1) * .034: f2(np.asarray(p) + A([x, 0]), c)); button('top', rounded(rect(.024, .022), .006, 3), g, PLA if i == 1 else ('gen', (.62, .62, .58, .35)), .0042, .0, .001); (icon('top', g, .013, .011, n, .0044) if i == 1 else None)

    # ================================================================ the dash
    foot = lambda x: np.interp(np.abs(x), WB[:, 0], WB[:, 2]); footy = lambda x: np.interp(np.abs(x), WB[:, 0], WB[:, 1])
    zb = lambda x: cr(A([[.655], [.612], [.585], [.572], [.576], [.592], [.612], [.634], [.648], [.640], [.622], [.628], [.665]]), (np.asarray(x, float) + .757) / 1.514)[..., 0] # the brow, from the passenger's end to the driver's
    HY = lambda x: .8085 - .006 * smooth(.55, .75, np.abs(x))
    def TY(x, z): # the top of the dash
        t = np.maximum(foot(x) - .020 - z, 0); h, g = HY(x) + .012 * np.exp(-((z - .80) / .13) ** 2), footy(x) + .0065; return h - (h - g) * np.exp(-t / .13)
    TN = lambda x, z: unit(np.stack([(TY(x - .004, z) - TY(x + .004, z)) / .008, np.ones(np.shape(x)), (TY(x, z - .004) - TY(x, z + .004)) / .008], -1)); TOP = lambda x, z, h=0.: (lambda x, z: np.stack([x, TY(x, z), z], -1) + TN(x, z) * h)(np.asarray(x, float), np.asarray(z, float))
    def dash(us, vs): # u from the driver's end to the passenger's, v from the glass over the brow and down
        P = []
        for u in us:
            x = .757 - 1.514 * u; b = float(zb(x)); zs = lin(float(foot(x)) - .020, b + .020, 14); C = [(TY(x, z), z) for z in zs] + [(HY(x) - .0035, b + .004), (HY(x) - .013, b - .006), (.780, b - .010), (.762, b - .008)]; P.append(cr(A(C), vs))
        return np.stack([np.concatenate([np.full((len(vs), 1), .757 - 1.514 * u), p], 1) for u, p in zip(us, P)])
    D = pad('fix', dash, 60, 46, SUE, (0, 1.2, 0), r=.004, h=.0015, sides='t'); xs = lin(.74, -.74, 170); stitch('fix', *(lambda x, z: (TOP(x, z, .0007), TN(x, z)))(xs, zb(xs) + .024), off=TWO, m=STI)
    # slot under the glass, with ribs, and a dome of fine metal in the middle of the dash
    xs = lin(-.60, .60, 60); q = TOP(xs, foot(xs) - .060, -.0012); sweep('fix', q, A([(-.0125, 0), (-.0125, .0022), (-.0095, .0034), (-.0085, .0006), (.0085, .0006), (.0095, .0034), (.0125, .0022), (.0125, 0)]), PLA, Y)
    for x in lin(-.585, .585, 66): sweep('fix', TOP(A([x - .002, x + .002]), foot(A([x, x])) - A([.051, .069]), .0018), soft(.0016, .0040, .0004, 1), PLA, Y)
    for s in (1, -1): # small ones for the side windows
        c = TOP(s * .665, .800); f2 = frame(c, TN(A(s * .665), A(.800)), (-s * .35, 0, 1)); turned('fix', rounded(rect(.090, .030), .013, 4), [(0, -.004), (.0005, .0018), (.0022, .0030), (.0042, .0026), (.0050, .0004)], f2, PLA); [sweep('fix', [f2(A([[x, -.010]]), .0010)[0], f2(A([[x + .006, .010]]), .0010)[0]], soft(.0020, .0040, .0005, 1), PLA, Y) for x in lin(-.034, .026, 6)]
    c = TOP(-.02, .960); f2 = frame(c, TN(A(-.02), A(.960)), Z); o = rounded(A([(-.088, -.030), (.088, -.030), (.060, .038), (-.060, .038)]), .020, 5); turned('fix', o, [(-.004, -.003), (0, .0012), (.002, .0030), (.005, .0042), (.015, .0075), (.026, .0092)], f2, ('genm', (.105, .107, .112, .52)), ang=60)
    for i in range(-15, 16):
        for j in range(-5, 7):
            x, y = (i + (j % 2) * .5) * .0052, j * .0045 + .003
            if abs(x) < .060 - .35 * y and -.022 < y < .030: d = min(.072 - .4 * y - abs(x), y + .030, .038 - y); turned('fix', ring(.0014, 5), [(0, float(np.interp(d, [.005, .015, .026], [.0044, .0077, .0094])))], (lambda p, c=0., x=x, y=y: f2(np.asarray(p) + A([x, y]), c)), DRK)
    # the airbag's lid before the passenger: only its seam shows
    o = rounded(A([(-.60, .660), (-.25, .665), (-.22, .840), (-.56, .835)]), .035, 6); o = np.concatenate([o, o[:1]]); o = cr(o, lin(0, 1, 140)); line('fix', TOP(o[:, 0], o[:, 1], .0003), TN(o[:, 0], o[:, 1]), w=.0010)
    # the face under the brow: leather, then a blade of colour that swells before the passenger, then the padded roll over the knees
    face = lambda rows: (lambda us, vs: (lambda T: T(us, vs))(table([[(x, y, float(zb(x)) + d) for y, d in rows(x)] for x in lin(.757, -.757, 17)])))
    F1 = pad('fix', face(lambda x: [(.7635, -.0055), (.745, -.0060), (.715, -.001), (.690, .009), (.672, .022)]), 50, 12, SLA, (0, .7, -.4), r=.006, h=.004, sides='tb'); t = lin(.02, .98, 170); stitch('fix', *F1.at(t, np.full(170, .105)), m=STI)
    bl = lambda x: .6705 - .034 * float(smooth(-.72, -.20, x) * smooth(.02, -.12, x)) - .010 # how far down the blade reaches
    F2 = pad('fix', face(lambda x: [(.6735, .026), (.671, .020), ((.671 + bl(x)) / 2, .020), (bl(x), .029), (bl(x) - .004, .036)]), 50, 8, BLU, (0, .7, -.4), r=.003, h=.002, sides='tb')
    F3 = pad('fix', face(lambda x: [(bl(x) - .002, .030), (bl(x) - .012, .014), (.600, .012), (.560, .026), (.525, .060), (.507, .110), (.508, .190), (.52, .30)]), 50, 20, SUL, (0, .6, -.4), r=.006, h=.004, sides='l'); stitch('fix', *F3.at(t, np.full(170, .085)), m=QUIET)
    for a, b in ((-.16, -.70), (.70, .16)): q = A([(x, bl(x) - .0045, float(zb(x)) + .024) for x in lin(a, b, 30)]); sweep('fix', q, ring(.0016, 6), ('glow', BLACK), Y) # a line of light along the blade by night
    x0 = lin(-.21, -.62, 40); line('fix', A([(x, .592, float(zb(x)) + .0122) for x in x0]), np.broadcast_to(-Z, (40, 3))); line('fix', A([(-.21, y, float(zb(-.21)) + d) for y, d in ((.592, .0122), (.56, .0255), (.53, .054))]), np.broadcast_to(-Z, (3, 3))); f2 = frame((-.56, .606, float(zb(-.56)) + .010), (0, .1, -1), Y); turned('fix', rounded(rect(.048, .011), .0052, 4), [(0, -.004), (0, .001), (.001, .0022), (.0026, .0026)], f2, SAT) # the glove box and its latch
    # a round vent: a turned ring of metal that stands out of the dash, a knurled ring inside, one long blade with a bright edge, two dim ones across
    def vent(o, n, r, out=.030):
        f2 = frame(o, n, Y); c = ring(r, 48); turned('fix', ring(r + .0125, 48), [(0, -.012), (.0012, out - .016), (.004, out - .0110), (.0075, out - .0095), (.0125, out - .0105)], f2, LEA, last=False, ang=60)
        turned('fix', c, [(-.0002, 0), (-.0002, out - .002), (.0009, out), (.0024, out + .0006), (.0040, out - .0004), (.0050, out - .0030)], f2, SAT, last=False, ang=30); turned('fix', knurl(r - .0050, 40, .0011), [(0, out - .0030), (0, out - .0085), (.0012, out - .0098), (.0020, .003)], f2, PLA, last=False, ang=20); turned('fix', ring(r - .006, 24), [(0, .0030)], f2, DRK)
        w = r - .0068; sweep('fix', [f2(A([[-w, 0]]), out - .009)[0], f2(A([[w, 0]]), out - .009)[0]], rounded(A([(-.0013, -.013), (.0013, -.013), (.0022, .0035), (.0009, .0052), (-.0009, .0052), (-.0022, .0035)]), .0006, 1), FIN, unit(A(n, float))); k = 15
        turned('fix', rounded(rect(w * 1.05, .0040), .0018, 3), [(0, -.0030), (0, .0006), (.0006, .0012)], lambda p, c=0.: f2(p, out - .0036 + np.asarray(c)), SAT)
        for y in (-.5, .5): q = math.sqrt(1 - y * y) * w; sweep('fix', [f2(A([[-q, y * w]]), out - .012)[0], f2(A([[q, y * w]]), out - .012)[0]], soft(.0014, .012, .0005, 1), FIN, unit(A(n, float)))
        for x in (-.42, .42): q = math.sqrt(1 - x * x) * w; sweep('fix', [f2(A([[x * w, -q]]), out - .020)[0], f2(A([[x * w, q]]), out - .020)[0]], soft(.0014, .008, .0005, 1), FIN, unit(A(n, float)))
        turned('fix', ring(.0075, 20), [(0, out - .012), (0, out - .0060), (.0010, out - .0048), (.0022, out - .0046)], f2, GLO); turned('fix', ring(.0056, 20), [(0, out - .0048), (.0008, out - .0034), (.0014, out - .0034)], f2, SAT, ang=30)
    vz = lambda x, d: float(zb(x)) + d; k0 = mark('fix'); vent((.668, .722, vz(.668, .002)), (-.20, .14, -1), .040); vent((.140, .738, vz(.140, -.002)), (.20, .16, -1), .036); vent((-.655, .728, vz(-.655, .002)), (.20, .14, -1), .040)
    # three keys under the driver's vent: nose, lock, tailgate. More switches there are not on this dash
    for i, n in enumerate(('nose', 'lock', 'esc')): x = .628 - i * .029; f2 = frame((x + .055, .6475, vz(x + .055, .012)), (-.20, .12, -1), Y); turned('fix', ring(.0115, 24), [(0, -.010), (0, .0010), (.0008, .0020), (.0018, .0020), (.0026, .0010)], f2, SAT, ang=30); button('fix', ring(.0088, 24), f2, PLA, .0026, .0, .0010); icon('fix', f2, .0110, .0080, n, .0029)

    # ---- the tide: one band of coloured leather, from the driver's door behind the display and down the mast
    lift = .0055; T_ = lambda x, z: tuple(TOP(x, z, lift)); BD = A([[T_(.745, .752), T_(.738, .812)], [T_(.660, .662), T_(.655, .752)], [T_(.54, .662), T_(.54, .760)], [T_(.365, .672), T_(.365, .775)], [T_(.19, .660), T_(.17, .760)], [T_(.065, .638), T_(.020, .735)], [T_(-.015, .612), T_(-.080, .690)], [(-.066, .803, .572), (-.146, .8205, .618)], [(-.093, .762, .541), (-.178, .772, .553)], [(-.102, .700, .520), (-.176, .698, .533)], [(-.100, .620, .490), (-.158, .612, .508)], [(-.080, .548, .458), (-.120, .540, .480)], [(-.048, .492, .418), (-.070, .484, .440)]])
    band = lambda us, vs: (lambda a, b: np.stack([a * (1 - v) + b * v for v in vs], 1))(cr(BD[:, 0], us), cr(BD[:, 1], us))
    B = pad('fix', band, 90, 8, BLU, (.1, 1.2, -.3), r=.009, h=.0080, puff=.0015, sides='lrbt'); [hem('fix', B, k, .0085, .02, .97, n=220) for k in 'bt']
    side = lambda us, vs: (lambda b: np.stack([b + A([.020, -.012, .110]) * v + A([-.004, -.006, .004]) for v in vs], 1))(cr(BD[:, 1], .52 + .46 * us)); sheet('fix', side, 30, 4, LEA, (-1.5, .7, 0)); inner = lambda us, vs: (lambda b: np.stack([b + A([.030, -.010, .100]) * v + A([.004, -.006, .004]) for v in vs], 1))(cr(BD[:, 0],   .46 + .52 * us)); sheet('fix', inner, 30, 4, LEA, (1.5, .7, -.4))

    # ---- the driver's display: a slim body on two struts over the column, an eyelid of suede over it, a rocker with a knurled wheel at each end
    FB = frame((.365, .7925, .566), (0, .27, -1), Y); HW, HH = .1500, .0515
    def lens(w, h, n=14): # flat below, an even bow above, round ends
        a = lin(-1, 1, n); top = [(x * (w - .030), h - .006 - .010 * x * x) for x in a[::-1]]; low = [(x * (w - .026), -h) for x in a]; return rounded(A(low[::len(low) - 1] + [(w, -h * .45), (w - .004, h * .42)] + top + [(-w + .004, h * .42), (-w, -h * .45)]), [.020, .020, .014, .014] + [.004] * n + [.014, .014], 3)
    o = lens(HW, HH); turned('fix', o, [(.030, -.062), (.012, -.050), (.002, -.026), (0, -.004), (0, .0040), (.0010, .0062), (.0030, .0070), (.0046, .0060), (.0050, .0030)], FB, PLA, first=True, last=False, ang=50); turned('fix', inset(o, .0050), [(0, .0030), (.0006, .0026)], FB, GLO)
    scr = inset(o, .0095); c0 = FB(A([[0, 0]]))[0]; au, bu = FB(A([[1., 0]]))[0] - c0, FB(A([[0, 1.]]))[0] - c0; SW, SH = .2810, .0840; uvc = lambda P: np.stack([((P - c0) @ au / SW + .5) * .5, (P - c0) @ bu / SH + .5], -1); put('fix', FB(scr, .0030), [tuple(range(len(scr)))], ('screen', BLACK), uv=uvc)
    def lid(us, vs): # the eyelid: u from left to right, v from its lip back
        P = []
        for v in vs: x = (us * 2 - 1) * (HW + .007 - .040 * v ** 1.5); h = HH + .0050 + .0095 * (1 - (us * 2 - 1) ** 2) - .042 * np.abs(us * 2 - 1) ** 5 + .004 * math.sin(math.pi * min(v * 1.3, 1)) - .014 * v ** 2; P.append(FB(np.stack([x, h], 1), .0260 - .105 * v))
        return np.stack(P, 1)
    L = pad('fix', lid, 34, 14, SUE, (.365, 1.5, .55), r=.008, h=.006, sides='lrbt'); hem('fix', L, 'b', .009, .03, .97, n=120); under = lambda us, vs: lid(us, vs) - (0, .0042, 0); sheet('fix', under, 30, 8, PLA, (.365, .5, .55)); q = lid(lin(.01, .99, 50), A([0.]))[:, 0] - A([0, .0030, 0]); sweep('fix', q, ring(.0030, 6), PLA, Y)
    for s in (1, -1):
        g = (lambda p, c=0., s=s: FB(np.asarray(p) * A([s, 1]) + A([s * (HW + .0165), .004]), c)); pod_ = rounded(A([(-.0190, -.029), (.0085, -.031), (.0150, -.010), (.0150, .015), (.0085, .029), (-.0190, .027)]), .009, 4)[::s]; turned('fix', pod_, [(.006, -.046), (.001, -.034), (0, .008), (.0014, .0125), (.0040, .0150), (.0080, .0156)], g, PLA, first=True, ang=60); w = (lambda p, c=0., g=g: g(np.asarray(p) + A([-.001, .0045]), c)); turned('fix', knurl(.0118, 22, .0010)[::1], [(0, .012), (0, .0195), (.0008, .0207), (.0022, .0207)], lambda p, c=0., s=s: FB(np.asarray(p) + A([s * (HW + .0155), .0085]), c), SAT, ang=22)
        g2 = lambda p, c=0., s=s: FB(np.asarray(p) + A([s * (HW + .0155), .0085]), c); turned('fix', ring(.0090, 24), [(0, .0195), (.0006, .0212), (.0016, .0213)], g2, GLO); letter('fix', g2, 'H' if s < 0 else 'P', .0078, .0216); g3 = lambda p, c=0., s=s: FB(np.asarray(p) + A([s * (HW + .0150), -.0165]), c); turned('fix', rounded(rect(.015, .0070), .0030, 3), [(0, .013), (0, .0165), (.0008, .0174)], g3, SAT); 
        sweep('fix', [FB(A([[s * .075, -.045]]), -.030)[0], (.365 - s * .060, .708, .600), (.365 - s * .044, .672, .612)], soft(.018, .012, .004, 2), SAT, Z, dense=8)
    # column, its cover and two short stalks with flat ends (in the wheel's frame)
    k0 = mark('fix'); c_, s_ = math.cos(TILT), math.sin(TILT); tilt = A([[1, 0, 0], [0, c_, -s_], [0, s_, c_]])
    sweep('fix', [(0, -.012, .034), (0, -.012, .080), (0, -.006, .150), (0, 0, .230)], rounded(rect(.120, .098), .030, 5), PLA, Y, dense=10, size=[.86, .97, 1, 1.02, 1.05, 1.07, 1.09, 1.1, 1.1, 1.1]); line('fix', A([(x, -.0605 * .98, .06) for x in lin(-.03, .03, 3)]), np.broadcast_to(-Y, (3, 3)))
    for s in (1, -1):
        sweep('fix', [(s * .050, -.016, .062), (s * .082, -.024, .056), (s * .110, -.034, .046)], soft(.013, .011, .004, 3), PLA, Z, dense=8); f2 = frame((s * .118, -.037, .040), (s * .10, .12, -1), (s * .20, 1, 0)); turned('fix', rounded(A([(-.018, -.0085), (.016, -.0115), (.020, 0), (.016, .0115), (-.018, .0085)]) * A([-s, 1])[None] [:: 1], .006, 3)[::(-1 if s > 0 else 1)], [(.002, -.009), (0, -.005), (0, .0010), (.0012, .0030), (.0035, .0036)], f2, PLA, first=True, ang=50); icon('fix', f2, .013, .010, 'light' if s > 0 else 'defrost', .0038)
    PARTS['fix'][k0:] = [((P.astype(float) @ tilt.T + WHEEL).astype(np.float32), (N @ tilt.T).astype(np.float32), m, C, U) for P, N, m, C, U in PARTS['fix'][k0:]]

    # ---- the mast: a board that floats before the dash and leans to the driver. Left two turning rings, right the upright screen, a wheel and four keys under it, the starter at its tip
    FM = frame((-.012, .655, .512), (.17, .42, -.90), Y); BO = A([(-.106, -.050), (-.070, -.098), (-.028, -.158), (.030, -.158), (.066, -.100), (.074, -.070), (.074, .122), (.060, .136), (-.062, .136), (-.092, .118), (-.106, .085)]); o = rounded(BO, [.022, .030, .016, .016, .030, .02, .012, .012, .02, .02, .025], 5)
    turned('fix', o, [(.020, -.080), (.004, -.050), (0, -.020), (0, .0010), (.0010, .0026), (.0026, .0030), (.0040, .0020), (.0044, .0006)], FM, SAT, first=True, last=False, ang=35); turned('fix', inset(o, .0044), [(0, .0006), (.0004, .0010)], FM, CAR)
    gl = lambda p, c=0.: FM(np.asarray(p) + A([.012, .027]), c); turned('fix', rounded(rect(.1185, .2030), .0060, 4), [(0, -.001), (0, .0026), (.0008, .0036), (.0020, .0038)], gl, GLO); sw, sh = .1090, .1790; so = gl(A([[0, .004]]))[0]; am, bm_ = gl(A([[1., 0]]))[0] - gl(A([[0., 0]]))[0], gl(A([[0., 1.]]))[0] - gl(A([[0., 0]]))[0]; uvm = lambda P: (lambda r, h: np.stack([.5 + .5 * 600 / 896 * h, 1 - r], -1))((P - so) @ am / sw + .5, (P - so) @ bm_ / sh + .5); put('fix', gl(rect(sw, sh) + A([0, .004]), .0041), [(0, 1, 2, 3)], ('screen', BLACK), uv=uvm)
    for y, n in ((.078, 'H'), (-.012, 'P')): # two rings of knurled metal: how it handles, how it pulls
        g = (lambda p, c=0., y=y: FM(np.asarray(p) + A([-.0765, y]), c)); turned('fix', ring(.0240, 40), [(0, 0), (0, .0025), (.0012, .0040), (.0030, .0042)], g, GLO, ang=40); turned('fix', knurl(.0205, 36, .0009), [(0, .004), (0, .0115), (.0010, .0130), (.0030, .0132), (.0046, .0118), (.0052, .0100)], g, SAT, last=False, ang=20); turned('fix', ring(.0152, 32), [(0, .0100), (.0010, .0112), (.0040, .0114)], g, GLO); letter('fix', g, n, .0095, .0118); sweep('fix', [g(A([[0, .0165]]), .0132)[0], g(A([[0, .0198]]), .0132)[0]], soft(.0016, .0010, .0002, 1), WHITE, unit(A([.17, .42, -.9])))
    for y, n, x in ((.112, 'nose', -.0720), (.033, 'mode', -.0790), (-.057, 'auto', -.0700)): g = (lambda p, c=0., x=x, y=y: FM(np.asarray(p) + A([x, y]), c)); turned('fix', ring(.0105, 24), [(0, -.001), (0, .0024), (.0008, .0034), (.0018, .0034), (.0024, .0026)], g, SAT, ang=30); button('fix', ring(.0080, 24), g, PLA, .0040, .0, .0008); icon('fix', g, .0110, .0080, n, .0042)
    g0 = lambda p, c=0.: FM(np.asarray(p) + A([.012, -.0930]), c); turned('fix', rounded(A([(-.056, .0140), (-.044, -.0150), (.044, -.0150), (.050, .0140)]), .005, 3), [(0, -.001), (0, .0018), (.0010, .0030), (.0030, .0032)], g0, GLO); turned('fix', knurl(.0125, 30, .0008), [(0, .0030), (0, .0100), (.0010, .0114), (.0024, .0116)], g0, SAT, ang=20); turned('fix', ring(.0085, 24), [(0, .0114), (.0006, .0124), (.0014, .0124)], g0, GLO); icon('fix', g0, .0090, .0070, 'vol', .0127)
    for x, y, n in ((-.0400, .0050, 'phone'), (-.0290, -.0080, 'menu'), (.0280, -.0080, 'skip'), (.0370, .0050, 'cam')): icon('fix', lambda p, c=0., x=x, y=y: g0(np.asarray(p) + A([x, y]), c), .0110, .0084, n, .0035)
    g0 = lambda p, c=0.: FM(np.asarray(p) + A([.0010, -.1335]), c); turned('fix', ring(.0172, 36), [(0, -.001), (0, .0034), (.0012, .0050), (.0030, .0052), (.0040, .0040)], g0, SAT, ang=30); turned('fix', ring(.0130, 32), [(0, .0040), (.0008, .0056), (.0024, .0060)], g0, REDM); icon('fix', g0, .0190, .0150, 'start', .0063)
    # a slot of air over the screen, with one bright blade
    f2 = frame((-.010, .8005, .588), (.10, .10, -1), Y); 
    # the neck of the mast, down to the tunnel: a strip of black glass with the gears on three bright rockers, suede at its flanks
    NK = A([(-.004, .528, .4600), (-.002, .4900, .405), (0, .4560, .335), (0, .4330, .250), (0, .4220, .160), (0, .4180, .070)]); nk = lambda t: cr(NK, np.asarray(t, float)); upn = lambda t: unit(np.cross(unit(nk(np.clip(np.asarray(t) + .01, 0, 1)) - nk(np.clip(np.asarray(t) - .01, 0, 1))), X)) * -1
    q = lin(0, 1, 26); N_ = upn(q); N_ = np.where(N_[:, 1:2] < 0, -N_, N_); wd = np.interp(q, [0, .25, 1], [.031, .036, .044]); pr = np.stack([rounded(A([(-w - .006, -.050), (w + .006, -.050), (w + .002, -.006), (w - .006, 0), (-w + .006, 0), (-w - .002, -.006)]), [.012, .012, .004, .004, .004, .004], 2) for w in wd]); sweep('fix', nk(q), pr, SUE, N_, ang=50)
    for s in (1, -1): e = nk(q) + X * s * (wd - .0075)[:, None] + N_ * .0004; stitch('fix', e, N_, m=STI)
    q = lin(.05, .93, 24); N2 = upn(q); N2 = np.where(N2[:, 1:2] < 0, -N2, N2); sweep('fix', nk(q) + N2 * .0010, rounded(A([(-.0235, -.003), (.0235, -.003), (.0235, .0008), (.0222, .0018), (-.0222, .0018), (-.0235, .0008)]), .0004, 1), GLO, N2, ang=30); sweep('fix', nk(q) + N2 * .0002, rounded(rect(.0505, .0032), .0008, 1), SAT, N2, ang=30)
    def onneck(t): p, n = nk(A([t]))[0], upn(A([t]))[0]; n = n if n[1] > 0 else -n; return frame(p + n * .0028, n, unit(nk(A([max(0, t - .02)]))[0] - p))
    for t, n in ((.215, 'D'), (.345, 'N'), (.475, 'R')): f2 = onneck(t); turned('fix', rounded(rect(.0400, .0300), .0040, 3), [(0, -.001), (0, .0030), (.0010, .0044), (.0026, .0046), (.0034, .0034)], f2, SAT, ang=30, dc=lambda p: .0030 * np.clip(-p[:, 1] / .015, 0, 1)); turned('fix', rounded(rect(.0330, .0230), .0026, 2), [(0, .0032), (.0008, .0042), (.0020, .0044)], f2, PLA, ang=50); letter('fix', f2, n, .0100, .0052)
    for t, n in ((.640, 'hazard'), (.775, 'mirror')): f2 = onneck(t); turned('fix', ring(.0145, 28), [(0, -.001), (0, .0026), (.0008, .0036), (.0020, .0036), (.0028, .0026)], f2, SAT, ang=30); button('fix', ring(.0112, 28), f2, PLA, .0040, .0, .0010); icon('fix', f2, .0140, .0110, n, .0043)

    # ---- the tunnel under it: open below the neck (a tray with a rubber mat), then two cups and the padded lid of a box
    def tun(us, vs): # u from the feet back, v over it from left to right
        z = .74 - 1.25 * us; w = np.interp(z, [-.5, .1, .74], [.098, .102, .120]); h = np.interp(z, [-.5, -.02, .06, .16, .30, .55, .74], [.352, .352, .350, .322, .312, .318, .372]); S_ = A([(1.05, .165), (1.03, .23), (1.0, .29), (.95, 1.), (.86, 1.02), (0, 1.0), (-.86, 1.02), (-.95, 1.), (-1.0, .29), (-1.03, .23), (-1.05, .165)]); P = np.stack([np.stack([w * a, np.where(b == 1.02, h + .004, np.where(b == 1., h - .006 * (abs(a) > .9), b)), z], 1) for a, b in S_], 1); t = table(np.swapaxes(P, 0, 1)); return np.swapaxes(t(vs, lin(0, 1, len(us))), 0, 1)
    sheet('fix', tun, 40, 31, SUL, (0, 3, .1)) ; f2 = frame((0, .3205, .345), (0, 1, 0), Z); turned('fix', rounded(rect(.150, .30), .02, 4), [(0, -.003), (.001, .0010), (.003, .0014)], f2, RUB); [sweep('fix', [f2(A([[-.060, y]]), .0012)[0], f2(A([[.060, y]]), .0012)[0]], A([(-.002, 0), (-.001, .0012), (.001, .0012), (.002, 0)]), RUB, Y) for y in lin(-.13, .13, 14)]
    for z in (.022,): # the cups' mouth
        f2 = frame((0, .354, z), (0, 1, 0), Z); turned('fix', rounded(rect(.166, .080), .034, 6), [(0, -.004), (0, .0030), (.0012, .0046), (.0030, .0048), (.0044, .0036), (.0050, -.0010), (.0055, -.0100)], f2, SAT, ang=40, last=False); turned('fix', inset(rounded(rect(.166, .080), .034, 6), .0055), [(0, -.0030), (.0010, -.0032)], f2, DRK)
    box = [(-.098, .352), (-.099, .398), (-.092, .424), (-.050, .4335), (0, .435), (.050, .4335), (.092, .424), (.099, .398), (.098, .352)]; bx_ = table([[(x * k, .352 + (y - .352) * h, z) for x, y in box] for z, k, h in ((-.034, .95, .55), (-.050, .985, .90), (-.090, 1., 1.), (-.250, 1., 1.), (-.52, 1., 1.02))]); L = pad('fix', bx_, 30, 24, SLA, (0, 3, -.25), sides='l', r=.012, h=.008); [stitch('fix', *L.at(lin(.10, .98, 90), np.full(90, v))) for v in (.30, .70)]; line('fix', *(lambda p, n: (p + n * .0003, n))(*L.at(np.full(40, .02), lin(.1, .9, 40))))

    # ================================================================ doors: slim cards, an almond with the speaker, a pull that swings down into the armrest, a wide sill of bare carbon
    k0 = mark('fix'); Xc = lambda z, a, b, c, d: np.interp(z, [-.33, .10, .60, .98], [a, b, c, d])
    def section(z): b = sill(z); return [(b[0] - .002, b[1] + .002), (b[0] - .0120, b[1] + .0115), (b[0] - .034, b[1] + .0060), (b[0] - .053, b[1] - .024), (b[0] - .052, b[1] - .060), (float(Xc(z, .700, .705, .728, .745)), .700), (float(Xc(z, .712, .716, .738, .752)), .610), (float(Xc(z, .716, .722, .742, .755)), .520), (.745, .430), (.752, .345)]
    zs = lin(.985, -.335, 19); DT = table([[(x, y, z) for x, y in section(z)] for z in zs]); 
    CD = pad('fix', DT, 46, 40, SLA, (0, .62, .2), r=.006, h=.004, sides='lr'); t = lin(.02, .99, 170); stitch('fix', *CD.at(t, np.full(170, .275)), off=TWO); 
    PT = DT(lin(0, 1, 60), lin(0, 1, 80)); 
    def dx(y, z): y, z = np.broadcast_arrays(np.asarray(y, float), np.asarray(z, float)); s = y.shape; y, z = y.ravel(), z.ravel(); i = np.clip(np.searchsorted(-PT[:, 0, 2], -z), 1, 59); a = np.clip((PT[i - 1, 0, 2] - z) / (PT[i - 1, 0, 2] - PT[i, 0, 2]), 0, 1); f = lambda i, y: np.array([np.interp(-q, -PT[k, 22:, 1], PT[k, 22:, 0]) for k, q in zip(i, y)]); return (f(i - 1, y) * (1 - a) + f(i, y) * a).reshape(s)
    FD = frame((0, 0, 0), (-1, 0, 0), Y); on = lambda p: -dx(p[:, 1], p[:, 0]); DP = lambda z, y, h: np.stack([dx(y, z) - np.asarray(h, float), np.asarray(y, float), np.asarray(z, float)], -1)
    tq = lin(0, 1, 40); up_ = cr([(.835, .640), (.780, .668), (.620, .681), (.400, .667), (.200, .635), (.070, .604)], tq); lo_ = cr([(.070, .604), (.180, .598), (.300, .588), (.480, .580), (.660, .586), (.780, .606), (.835, .640)], tq); n2 = lambda P: (lambda t: np.stack([t[:, 1], -t[:, 0]], 1))(unit(np.gradient(P, axis=0)) @ A([[-1, 0], [0, -1]])); nu_, nl = -n2(up_), -n2(lo_); fan = lambda p, a, b: [p + .025 * unit(a * math.cos(k * w) + unit(b - a * (a @ b)) * math.sin(k * w)) for w in [math.acos(np.clip(a @ b, -1, 1))] for k in lin(0, 1, 12)[1:-1]]; nu_ = nu_ if nu_[20, 1] > 0 else -nu_; nl = nl if nl[20, 1] < 0 else -nl; al = np.concatenate([up_ + nu_ * .025, fan(up_[-1], nu_[-1], nl[0]), lo_ + nl * .025, fan(lo_[-1], nl[-1], nu_[0])]); al = al if .5 * np.sum(al[:, 0] * np.roll(al[:, 1], -1) - np.roll(al[:, 0], -1) * al[:, 1]) > 0 else al[::-1]
    turned('fix', al, [(-.003, -.003), (0, .004), (.0030, .0095), (.0085, .0125), (.0150, .0115), (.0205, .0060), (.0225, .0005)], FD, BLU, last=False, dc=on, ang=70); s_l = inset(al, .0090); s_l = np.concatenate([s_l, s_l[:1]]); stitch('fix', FD(s_l, on(s_l) + .0124), np.broadcast_to(-X, (len(s_l), 3)))
    turned('fix', inset(al, .0222), [(0, .0014), (.0010, .0022), (.0024, .0022)], FD, ('gen', (.30, .31, .33, .45)), dc=on, last=False); q = np.concatenate([up_, lo_[::-1]]); q = A([(z, a + (b - a) * k) for z in lin(.071, .834, 40) for a, b in [(np.interp(z, lo_[:, 0], lo_[:, 1]), np.interp(z, up_[::-1, 0], up_[::-1, 1]))] for k in (-.08, .5, 1.08)]); put('fix', FD(q, on(q) + .0022), quads(40, 3), ('gen', (.30, .31, .33, .45)), 60, to=(0, .6, .4))
    from math import hypot
    def inside(p, poly): # is it in the outline?
        x, y = p; c = False; n = len(poly)
        for i in range(n):
            (x1, y1), (x2, y2) = poly[i - 1], poly[i]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
        return c
    g_in = inset(al, .0245)
    for i in range(-6, 72): # its holes, closer round the cone
        for j in range(0, 19):
            p = (.030 + (i + (j % 2) * .5) * .0114, .566 + j * .0082)
            if inside(p, g_in): r = .0034 if hypot(p[0] - .690, p[1] - .634) < .052 else .0025; q = ring(r, 5) + A(p); put('fix', FD(q, on(q) + .0027), [tuple(range(5))], DRK, to=(0, .6, .4))
    c = ring(.026, 28) + A([.690, .634]); turned('fix', c, [(0, .0020), (.0006, .0044), (.0030, .0050), (.0046, .0030)], FD, ('genm', (.62, .50, .30, .35)), dc=lambda p: np.full(len(p), float(on(A([[.690, .634]]))[0])), last=False, ang=30)
    # the pull: leather over a bar with a bright spine
    PL = A([DP(z, y, h) for z, y, h in ((.500, .588, .004), (.452, .580, .030), (.390, .556, .052), (.335, .518, .058), (.292, .478, .050), (.262, .446, .036), (.245, .425, .010))]); q = lin(0, 1, 26); sweep('fix', cr(PL, q), rounded(rect(.024, .026), .009, 4), LEA, -X, ang=60, size=np.interp(q, [0, .15, .5, .85, 1], [1.25, 1, .95, 1, 1.3])); sweep('fix', cr(PL, lin(.06, .94, 24)) + A([-.0128, 0, 0]), soft(.0070, .0030, .0010, 2), SAT, -X)
    # armrest: a padded ledge with the switches of the windows on a plate of carbon
    AR = lin(.285, -.325, 34); ry = lambda z: np.interp(z, [-.33, .0, .12, .20, .285], [.552, .540, .524, .492, .448]); ar = A([DP(z, float(ry(z)), 0.) for z in AR]); w_ = np.interp(AR, [-.33, .02, .14, .22, .285], [.058, .062, .058, .046, .020]); low = np.interp(AR, [-.33, .10, .285], [.100, .096, .050])
    pr = np.stack([rounded(A([(-l, .010), (-l * .62, -w * .42), (-.026, -w + .004), (.004, -w - .002), (.0135, -w + .008), (.0125, .010)]), [.002, .030, .014, .010, .008, .002], 4) for w, l in zip(w_, low)]); V = np.stack([ar[:, None, 0] + pr[:, :, 1], ar[:, None, 1] + pr[:, :, 0], np.broadcast_to(ar[:, None, 2], pr.shape[:2])], -1); k = V.shape[1]; put('fix', V.reshape(-1, 3), [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(33) for j in range(k - 1)] + [tuple(range(k))], SLA, 60, to=(0, .8, .1)); stitch('fix', ar[2:-1] + np.stack([-w_[2:-1] + .011, np.full(31, .0133), np.zeros(31)], 1), np.broadcast_to(Y, (31, 3)))
    f2 = frame((float(dx(A(.53), A(.045))) - .029, float(ry(.045)) + .0125, .045), (0, 1, .13), Z); turned('fix', rounded(rect(.038, .112), .008, 4), [(0, -.003), (.0008, .0014), (.0024, .0018)], f2, CAR)
    for y in (.026, -.004): g = (lambda p, c=0., y=y: f2(np.asarray(p) + A([0, y]), c)); turned('fix', rounded(rect(.022, .024), .003, 2), [(0, .001), (0, .0045), (.0010, .0058), (.0028, .0060)], g, SAT, dc=lambda p: .0035 * np.clip(p[:, 1] / .012, 0, 1), ang=40)
    icon('fix', lambda p, c=0.: f2(np.asarray(p) + A([0, -.034]), c), .012, .010, 'lock', .0021)
    f2 = frame((float(dx(A(.600), A(.02))) - .010, .598, -.060), (-1, .05, 0), Y); f2 = FD # the release, a curved lever in a shallow pan
    o = rounded(A([(-.170, .575), (-.050, .582), (-.040, .612), (-.075, .628), (-.170, .620)]), .010, 4); turned('fix', o, [(0, 0), (.0012, .0034), (.0032, .0040), (.0050, .0020), (.0066, .0008)], FD, PLA, dc=on); sweep('fix', [DP(-.160, .600, .004), DP(-.120, .602, .013), DP(-.066, .604, .014)], soft(.0035, .015, .0014, 2), SAT, Y, dense=10)
    line('fix', A([DP(z, y, .0006) for z, y in cr([(.93, .540), (.80, .470), (.60, .415), (.40, .392), (.20, .386), (-.30, .392)], lin(0, 1, 50))]), np.broadcast_to(-X, (50, 3)), w=.0013); 
    # pod of the tweeter in the corner behind the mirror
    za, zb_, zc = .980, .800, .850
    def sail(us, vs): lo = sill(za + (zb_ - za) * us) + A([-.017, -.002, 0]); hi = rail(za + (zc - za) * us) + A([-.014, -.008, 0]); return np.stack([lo * (1 - v) + hi * v + A([-.016, 0, -.006]) * (np.sin(np.pi * us) ** .7 * math.sin(math.pi * min(max(v, .0), 1)) ** .7)[:, None] for v in vs], 1)
    S = pad('top', sail, 16, 12, PLA, (0, .75, .3), r=.003, h=.002, sides='tr'); k1 = len(PARTS['top']) - 1
    for i in range(1, 11):
        for j in range(1, 9):
            u, v = (i + (j % 2) * .5) / 12, j / 10
            if (u - .55) ** 2 / .13 + (v - .46) ** 2 / .14 < 1: p, n = S.at(A([u]), A([v])); f3 = frame(p[0] + n[0] * .0005, n[0], Y); put('top', f3(ring(.0019, 5)), [tuple(range(5))], GRAPH, to=(0, .75, .3))
    p, n = S.at(np.full(14, .985), lin(.02, .98, 14)); sweep('top', p, ring(.0040, 6), RUB, X)
    for P_, N_, m_, c_u, u_ in list(PARTS['top'][k1:]): Q, M = P_[:, ::-1].copy(), N_[:, ::-1].copy(); Q[..., 0] *= -1; M[..., 0] *= -1; PARTS['top'].append((Q, M, m_, c_u[:, ::-1], u_[:, ::-1]))
    # the tub: a broad sill of lacquered carbon that rises to the front, with a tread of metal; the side of the footwell; a seal round the opening
    TB = table([[(.775, .330 + d, z), (.752, .346 + d, z), (.690, .342 + d, z), (.640, .322 + d, z), (.612, .285 + d * .7, z), (.600, .220, z), (.598, .160, z)] for z, d in ((1.02, .120), (.86, .055), (.66, .015), (.40, 0), (0, 0), (-.50, .0))]); T2 = pad('fix', TB, 26, 22, CAR, (0, .9, .2), r=.004, h=.002, sides=''); sweep('fix', TB(lin(0, 1, 40), A([.06]))[:, 0] + A([0, .004, 0]), ring(.0070, 7), RUB, Y)
    f2 = frame((.690, .3425, .12), (-.05, 1, 0), (-1, 0, 0)); turned('fix', rounded(A([(-.150, -.017), (.150, -.017), (.165, 0), (.150, .017), (-.150, .017), (-.165, 0)]), .005, 2), [(0, -.001), (.0008, .0016), (.0022, .0018)], f2, SAT); [turned('fix', rounded(rect(.052, .0022), .0010, 1), [(0, .0018), (.0003, .0021)], (lambda p, c=0., x=x, y=y: f2(np.asarray(p) + A([x, y]), c)), DRK) for x in (-.09, -.03, .03, .09) for y in (-.0075, 0, .0075)]
    sheet('fix', table([[(x, y, z) for x, z in ((.790, .72), (.765, .80), (.670, .895), (.555, .965), (.508, 1.02), (.505, 1.15))] for y in (.16, .34, .52, .70, .80)]), 14, 14, SUL, (0, .5, .5))
    sheet('fix', table([[(.690, .890, -.318), (.700, .72, -.330), (.720, .50, -.330), (.752, .33, -.325)], [(.640, .892, -.420), (.660, .72, -.420), (.680, .50, -.420), (.700, .28, -.420)], [(.604, .880, -.500), (.624, .72, -.500), (.640, .50, -.500), (.650, .18, -.500)]]), 8, 10, SUL, (0, .7, .3)); mirror('fix', k0)

    # ================================================================ floor, feet, the wall behind
    fl = table([[(x, y, z) for z, y in ((-.52, .178), (.2, .178), (.80, .182), (.95, .215), (1.06, .310), (1.13, .440), (1.14, .60), (1.09, .74))] for x in (-.66, -.40, 0, .40, .66)]); sheet('fix', fl, 9, 26, CLO, (0, .6, .2))
    for s in (1, -1): # a mat with a raised edge and a bound seam
        q = rounded(A([(-.200, -.36), (.200, -.36), (.200, .34), (.10, .395), (-.10, .395), (-.200, .34)]), .03, 4); f2 = frame((s * .365, .181, .46), (0, 1, 0), Z); turned('fix', q, [(0, 0), (.002, .006), (.006, .0070), (.011, .0055), (.013, .0045)], f2, CLO); p = inset(q, .0062); p = np.concatenate([p, p[:1]]); stitch('fix', f2(p, .0068), np.broadcast_to(Y, (len(p), 3)), m=STI, pitch=.012, l=.008)
        f3 = frame((s * .365, .1862, .20), (0, 1, 0), Z); turned('fix', rounded(rect(.090, .018), .003, 2), [(0, -.001), (.0008, .0012), (.002, .0014)], f3, SAT)
    # pedals: plates of metal with slots, on arms that come from above
    def pedal(c, w, h, tl, arm, n):
        f2 = frame(c, (0, math.sin(tl), -math.cos(tl)), Y); turned('fix', rounded(rect(w, h), .007, 4), [(0, -.006), (0, .000), (.0012, .0014), (.003, .0016)], f2, SAT, first=True)
        for i in range(n): f3 = (lambda p, c_=0., y=(i - (n - 1) / 2) * .0150 + .004: f2(np.asarray(p) + A([0, y]), c_)); turned('fix', rounded(rect(w - .018, .0072), .0034, 4), [(0, .0014), (.0008, .0020)], f3, DRK); turned('fix', rounded(rect(w - .024, .0028), .0012, 2), [(0, .0018), (.0004, .0032), (.0009, .0034)], f3, RUB)
        sweep('fix', arm, soft(.012, .024, .003, 2), PLA, Z, dense=10)
    GAS, BRK = A([.250, .300, .930]), A([.352, .335, .905]); pedal(GAS, .052, .185, .42, [GAS + A([.0, .02, .010]), GAS + A([-.004, .10, .060]), GAS + A([-.006, .25, .085])], 9); pedal(BRK, .086, .074, .36, [BRK + A([0, .01, .008]), BRK + A([-.004, .12, .040]), BRK + A([-.010, .27, .060])], 4)
    for s in (1, -1): f2 = frame((.462 if s > 0 else -.340, .285, .985 if s > 0 else 1.000), (0, .60, -.8), Y); turned('fix', rounded(rect(.066 if s > 0 else .30, .19), .010, 3), [(0, -.01), (.001, .001), (.004, .003)], f2, SAT if s > 0 else RUB); [turned('fix', rounded(rect(.048 if s > 0 else .26, .0070), .003, 2), [(0, .003), (.0006, .0046), (.0014, .0048)], (lambda p, c=0., y=y: f2(np.asarray(p) + A([0, y]), c)), RUB) for y in lin(-.075, .075, 8)]
    # wall and shelf: suede, between them a pane to the engine
    sheet('fix', table([[(x, y, z) for y, z in ((.16, -.500), (.45, -.500), (.70, -.498), (.850, -.490), (.8835, -.505), (.900, -.560), (.9120, -.640), (.9180, -.700), (.9200, -.752))] for x in (-.62, -.40, 0, .40, .62)]), 9, 26, SUL, (0, 1.0, .6)); [sheet('fix', table([[(s * .62, .885, -.49), (s * .60, .890, -.53), (s * .53, .908, -.63), (s * .44, .925, -.745)], [(s * .40, .895, -.49), (s * .40, .899, -.53), (s * .40, .912, -.63), (s * .385, .925, -.745)]]), 4, 10, SUL, (0, 1.4, 0)) for s in (1, -1)]
    for x in (-.24, 0, .24): f2 = frame((x, .9070, -.600), (0, 1, .13), Z); turned('fix', rounded(rect(.16, .050), .014, 4), [(0, -.003), (.0010, .0018), (.0030, .0024), (.0046, .0010)], f2, PLA); [sweep('fix', [f2(A([[a, -.016]]), .0010)[0], f2(A([[a, .016]]), .0010)[0]], soft(.0022, .0036, .0005, 1), PLA, Y) for a in lin(-.066, .066, 12)]
    put('fix', [(x, y, z) for x, y, z in ((-.66, .158, -.52), (.66, .158, -.52), (.66, .158, 1.13), (-.66, .158, 1.13))], [(0, 1, 2, 3)], ('under', BLACK), to=(0, -9, 0))

    # ================================================================ seats: one thin shell with the headrest in it, a round cushion, a band of colour along its edge
    spine = A([(.392, .318), (.345, .342), (.250, .336), (.125, .312), (.005, .296), (-.066, .306), (-.112, .358), (-.163, .452), (-.213, .555), (-.260, .660), (-.302, .762), (-.336, .858), (-.356, .945), (-.360, 1.010)]) # (z, y) of the middle from the front edge to the crown
    wide = A([.190, .222, .238, .246, .250, .252, .255, .260, .262, .258, .240, .190, .148, .118]); bol = A([.010, .030, .054, .066, .072, .082, .096, .102, .098, .092, .080, .048, .020, .006]); ins = A([.66, .64, .62, .61, .61, .61, .60, .58, .56, .56, .58, .68, .78, .80]) # half width, height of the bolsters, share of the middle
    def bone(vs): C = cr(np.c_[np.zeros(14), spine[:, 1], spine[:, 0]], vs); T = unit(np.gradient(C, axis=0)); N = unit(np.cross(T, X)); return C, np.where((N @ A([0, .5, .5]))[:, None] < 0, -N, N)
    FC, FN = bone(lin(0, 1, 200)); fine_ = lin(0, 1, 200); bone2 = lambda vs: (np.stack([np.interp(vs, fine_, FC[:, i]) for i in range(3)], 1), unit(np.stack([np.interp(vs, fine_, FN[:, i]) for i in range(3)], 1)))
    def seat(a, b): # u over a..b of the width (-1..1), v along the spine
        def fn(us, vs):
            C, N = bone2(vs); w, h, k = (cr(q[:, None], vs)[:, 0] for q in (wide, bol, ins)); P = []
            for u in us: s = a + (b - a) * u; m = abs(s); t = np.clip((m - k * .80) / (.93 - k * .80), 0, 1); lf = h * np.sin(t * math.pi / 2) ** 1.5; r = np.clip((m - .86) / .14, 0, 1); lf = lf - (h + .040) * (1 - np.sqrt(np.maximum(1 - r ** 2.2, 0))) + .010 * (m / k).clip(0, 1) ** 2 - .006; P.append(C + X * (s * w * (1 - .03 * r))[:, None] + N * lf[:, None])
            return np.stack(P)
        return fn
    k0 = mark('seats'); TT = lambda a, b, c, d: (lambda us, vs: seat(a, b)(us, c + (d - c) * vs)); upw = (0, 3, .3)
    def arc(L, deep=.0030, w=.0045): # grooves along lines (u0, v0, u1, v1, bow) of a panel
        def f(U, V, P):
            lu, lv = cum(P[:, P.shape[1] // 2])[-1], cum(P[P.shape[0] // 2])[-1]; H = np.zeros(U.shape)
            for v0, bow in L: H -= deep * np.exp(-(((V - v0 - bow * (1 - (U * 2 - 1) ** 2)) * lv) / w) ** 2)
            return H
        return f
    stripe = .17; CU = [pad('seats', TT(s * stripe, s * .56, .0, .412), 9, 26, SUL, upw, r=.009, h=.007, puff=.005) for s in (1, -1)]; MI = pad('seats', TT(-stripe, stripe, .0, .412), 8, 26, SLA, upw, r=.008, h=.006, puff=.003); [stitch('seats', *MI.at(np.full(60, u), lin(.03, .97, 60))) for u in (.10, .90)]
    for a, b, m in ((stripe, .56, SUL), (-stripe, -.56, SUL), (-stripe, stripe, SLA)): q = pad('seats', TT(a, b, .408, .792), 9, 44, m, (0, 1.5, 2), r=.009, h=.008, puff=.005, f=arc([(.18, .035), (.36, .035), (.54, .035), (.72, .035)]) if m is SUL else None); (stitch('seats', *q.at(np.full(80, .10), lin(.02, .98, 80))), stitch('seats', *q.at(np.full(80, .90), lin(.02, .98, 80)))) if m is SLA else None
    HD = pad('seats', TT(-.84, .84, .840, .996), 16, 16, SUL, (0, 1.2, 2), r=.022, h=.016, puff=.016); hem('seats', HD, 'b', .012, .08, .92); pad('seats', TT(-.62, .62, .792, .842), 12, 5, PLA, (0, 1.2, 2), r=.006, h=.006)
    for s in (-1, 1): # inner side of a bolster in suede, a band of colour over its edge, leather outside
        a = pad('seats', TT(s * .55, s * .825, .0, .42), 10, 32, SUL, upw, r=.007, h=.006); b = pad('seats', TT(s * .54, s * .825, .418, .850), 10, 36, SUL, (0, 1.6, 2), r=.007, h=.006); c = pad('seats', TT(s * .812, s * .925, .0, .995), 7, 70, BLU, (s * .6, 2.2, 1.6), r=.004, h=.004, puff=.0015); [stitch('seats', *c.at(np.full(130, u), lin(.02, .985, 130))) for u in (.14,)]; pad('seats', TT(s * .930, s * 1.0, .0, .99), 6, 50, LEA, (s * 1.0, 2.2, 1.6), r=.004, h=.004)
        stitch('seats', *a.at(np.full(60, .16), lin(.03, .97, 60)), m=QUIET); stitch('seats', *b.at(np.full(60, .14), lin(.03, .97, 60)), m=QUIET)
    def shell(us, vs): F = seat(-1, 1)(us, vs); C, N = bone2(vs); th = np.interp(vs, [0, .3, .45, .75, 1], [.040, .065, .075, .062, .030]); s = np.abs(us * 2 - 1); return C[None] + X * ((us * 2 - 1)[:, None] * cr(wide[:, None], vs)[None, :, 0] * .985)[..., None] - N[None] * (th[None] * np.sqrt(np.maximum(1 - s[:, None] ** 4, 0)) + .012)[..., None]
    sheet('seats', lambda us, vs: seat(-.96, .96)(us, vs * .99 + .004) - bone2(vs)[1][None] * .0085, 22, 34, ('suede', (.06, .063, .07, 1)), (0, 1.6, 1.2)) # (what one sees in the joints)
    sheet('seats', shell, 18, 26, CAR, (0, -.6, -.8))
    def web(path, nrm, w=.046): # webbing: u across, v = metres / 2 along
        path = cr(path, lin(0, 1, 40)); L = cum(path); T = unit(np.gradient(path, axis=0)); n = unit(cr(nrm, lin(0, 1, 40))); s = np.cross(T, n) * w / 2; V = np.stack([path - s, path + s], 1).reshape(-1, 3); F = quads(40, 2)
        for sg in (1, -1): put('seats', V + np.repeat(n, 2, 0) * .0007 * sg, F if sg > 0 else [f[::-1] for f in F], ('cloth', (.075, .15, .26, 1)), 80, uv=lambda P: (lambda i: np.stack([(i % 2) * .98 + .01, L[i // 2] / 2 + .002], -1))(np.argmin(np.linalg.norm(P[..., None, :] - (V + np.repeat(n, 2, 0) * .0007 * sg), axis=-1), -1)))
    web([(.232, .905, -.478), (.225, .915, -.410), (.214, .872, -.318), (.258, .660, -.135), (.274, .440, .010), (.270, .318, .066)], [(0, 1, 0), (0, 1, .3), (.2, .6, 1), (.7, .3, 1), (.9, .2, .6), (1, 0, 0)]); f2 = frame((.270, .350, .052), (1, .1, 0), (0, 1, -.3)); turned('seats', rounded(rect(.050, .034), .008, 3), [(0, -.005), (.001, .001), (.003, .002)], f2, SAT)
    f2 = frame((-.258, .352, .010), (-.2, 1, .3), Z); turned('seats', rounded(rect(.028, .060), .006, 3), [(0, -.09), (0, .010), (.0015, .013), (.003, .0135)], f2, PLA); turned('seats', rounded(rect(.018, .022), .003, 2), [(0, .0135), (.0006, .016), (.002, .0165)], f2, ('gen', (.62, .03, .025, .4)))
    one = PARTS['seats'][k0:]; PARTS['seats'] = [] # (built round x = 0: the lock is on the side of the tunnel)
    for P, N, m, C, U in one: PARTS['seats'].append((P + A([.367, 0, 0], np.float32), N, m, C, U)); Q, M = P[:, ::-1].copy(), N[:, ::-1].copy(); Q[..., 0] *= -1; M[..., 0] *= -1; PARTS['seats'].append((Q + A([-.367, 0, 0], np.float32), M, m, C[:, ::-1], U[:, ::-1]))

    # ================================================================ wheel, in its own frame: x to the left, y up, z away from the driver. Not one key on it
    R0 = .1710; RA, RB = .0160, .0180; n = 168; d = math.pi / 180
    def rimat(a): # the line in the middle of the rim: round, flat below
        a = np.asarray(a, float); x, y = np.cos(a) * R0, np.sin(a) * R0; k = 7.; flat = .1500; low = np.where(np.sin(a) < 0, (np.abs(R0 * np.sin(a)) / flat), 0); q = np.maximum((1 + low ** k) ** (1 / k), 1); return np.stack([x / q, y / q, np.zeros_like(x)], -1)
    along = lambda a: unit(rimat(a + .01) - rimat(a - .01))
    def rim(a0, a1, m, grow=0., grip=0.):
        a = lin(a0, a1, max(4, int(abs(a1 - a0) * n / 6.2832) + 1)); P = rimat(a); T = along(a); o = np.cross(T, Z); s = lin(0, 2 * math.pi, 23)[:-1]; V = [] # the section: an oval, flatter where the palms lie, a ridge over the thumbs
        for p, e, q in zip(P, o, a): th = np.exp(-((math.sin(q) - .32) / .20) ** 2) * grip; V.append([p + e * (math.cos(t) * (RA + grow) + (0 if math.cos(t) > 0 else -th * .0048 * abs(math.cos(t)))) + Z * (math.sin(t) * (RB + grow) - th * .0042 * max(0, -math.sin(t))) for t in s])
        V = A(V); k = 22; F = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(a) - 1) for j in range(k)] + [tuple(range(k)), tuple((len(a) - 1) * k + j for j in range(k))]; put('wheel', V.reshape(-1, 3), F, m, 60, out=True)
    rim(46 * d, 134 * d, LEA); rim(-34 * d, 46 * d, LEA, .0004, 1); rim(134 * d, 214 * d, LEA, .0004, 1); rim(214 * d, 326 * d, CAR)
    for q in (46, 134, 214, 326): P = rimat(A([q * d]))[0]; T = along(A([q * d]))[0]; o = np.cross(T, Z); s = lin(0, 2 * math.pi, 25)[:-1]; put('wheel', [P + T * e + (o * math.cos(t) * (RA + r) + Z * math.sin(t) * (RB + r)) for e, r in ((-.0011, .0001), (-.0006, .0009), (.0006, .0009), (.0011, .0001)) for t in s], [(i * 24 + j, i * 24 + (j + 1) % 24, (i + 1) * 24 + (j + 1) % 24, (i + 1) * 24 + j) for i in range(3) for j in range(24)], DRK, 60, out=True) # the joints
    for a0, a1 in ((-33, 45), (47, 133), (135, 213)): a = lin(a0, a1, 90) * d; P = rimat(a); o = np.cross(along(a), Z); stitch('wheel', P - o * (RA + .0006), -o, off=(-.0022, .0022), pitch=.0058, l=.0046, w=.0007, h=.0011) # sewn along its inner side
    # hub: a round cushion of leather, a second disc set into it, a ring of metal round the sign: three waves
    fr = frame((0, -.002, .004), (0, 0, -1), Y); o = ring(.0600, 56); turned('wheel', o, [(.010, -.034), (.0, -.018), (0, .0040), (.0014, .0092), (.0048, .0134), (.0100, .0156), (.0170, .0166), (.0184, .0158), (.0196, .0162), (.0240, .0178), (.034, .0186)], fr, LEA, ang=70); s = ring(.0600 - .0135, 90); s = np.concatenate([s, s[:1]]); stitch('wheel', fr(s, .0164), np.broadcast_to(-Z, (len(s), 3)), pitch=.0058)
    turned('wheel', ring(.0225, 48), [(0, .0178), (.0002, .0194), (.0012, .0202), (.0024, .0200), (.0030, .0190)], fr, SAT, ang=30, last=False); turned('wheel', ring(.0196, 48), [(0, .0188), (.0010, .0193), (.0060, .0197)], fr, GLO)
    for j, w in enumerate((.0125, .0145, .0115)): t = lin(-1, 1, 15); y = .0062 - j * .0062; P = np.stack([t * w, y + .0024 * np.sin(t * 2.6 + .5 - j * .35), np.zeros(15)], 1); sweep('wheel', fr(P[:, :2], .0199), np.stack([A([(-.0010, 0), (.0010, 0), (.0007, .0006), (-.0007, .0006)]) * [max(.12, 1 - abs(q) ** 2.5), 1] for q in t]), SAT, -Z, ang=30)
    # spokes: at each side two prongs of carbon that meet at the rim, below two legs that close on a plate
    pr = rounded(rect(2, 2), .62, 3); arm = lambda P, w, m=CAR, k=16: sweep('wheel', cr(A(P), lin(0, 1, k)), np.stack([np.stack([pr[:, 0] * a, pr[:, 1] * b], 1) for a, b in cr(A(w), lin(0, 1, k))]), m, Z, ang=60)
    for s in (-1, 1):
        arm([(s * .040, .030, .010), (s * .072, .0330, .004), (s * .106, .0270, -.002), (s * .134, .0120, -.003), (s * .1575, -.0150, .000)], [(.0140, .0085), (.0120, .0072), (.0100, .0064), (.0100, .0066), (.0125, .0090)]); arm([(s * .050, -.010, .012), (s * .080, -.0130, .007), (s * .110, -.0160, .002), (s * .1560, -.0215, .000)], [(.0095, .0075), (.0075, .0060), (.0075, .0060), (.0110, .0085)])
        arm([(s * .0260, -.044, .012), (s * .0300, -.074, .011), (s * .0270, -.106, .007), (s * .0205, -.1440, .001)], [(.0100, .0075), (.0082, .0066), (.0082, .0066), (.0110, .0085)])
    f2 = frame((0, -.1405, -.0040), (0, -.10, -1), Y); turned('wheel', rounded(A([(-.026, -.0115), (.026, -.0115), (.034, .0105), (-.034, .0105)]), .004, 3), [(0, -.018), (0, .0020), (.0012, .0036), (.003, .0038)], f2, CAR); turned('wheel', rounded(rect(.022, .0032), .0014, 2), [(0, .0036), (.0003, .0044)], f2, BLU)
    # paddles: one rocker of carbon behind the wheel, its two blades with a bright edge
    for s, name in ((1, 'padL'), (-1, 'padR')):
        o = A([(.074, -.004), (.098, -.030), (.121, -.040), (.1330, -.026), (.1400, .010), (.1385, .050), (.1290, .082), (.1170, .090), (.1105, .080), (.1110, .040), (.098, .020), (.074, .016)]) * A([-s, 1]); area = .5 * np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]); o = rounded(o if area > 0 else o[::-1], .008, 4); f2 = frame((0, 0, .044), (0, 0, -1), Y); bend = lambda q: .16 * np.clip(np.abs(q[:, 0]) - .10, 0, 1); turned(name, o, [(.0012, -.0024), (0, -.0010), (0, .0010)], f2, CAR, first=True, dc=bend, ang=50, last=False); turned(name, o, [(0, .0010), (.0008, .0022), (.0020, .0026)], f2, SAT, dc=bend, ang=30, last=False); turned(name, inset(o, .0020), [(0, .0026), (.0006, .0024)], f2, CAR, dc=bend, ang=50); f3 = frame((s * .1262, .058, .0368), (0, 0, -1), Y)
        for a, b in (((-.0056, -.0010), (.0056, .0010)),) + ((((-.0010, -.0056), (.0010, .0056)),) if s < 0 else ()): turned(name, A([(a[0], a[1]), (b[0], a[1]), (b[0], b[1]), (a[0], b[1])]), [(0, 0), (.0002, .0008)], f3, WHITE)
        sweep(name, [(s * .080, .006, .046), (s * .055, .004, .052), (s * .020, .002, .060)], soft(.020, .010, .003, 2), PLA, Z, ang=50)
        PARTS[name] = [((P.astype(float) @ tilt.T + WHEEL).astype(np.float32), (N @ tilt.T).astype(np.float32), m, C, U) for P, N, m, C, U in PARTS[name]]

    # ================================================================ inner mirror (drawn at .78 of this size): a soft lozenge in a slim frame
    f2 = frame((0, 0, 0), (0, 0, -1), Y); o = rounded(A([(-.146, -.034), (.146, -.034), (.158, .0), (.150, .040), (-.150, .040), (-.158, 0)]), [.026, .026, .020, .026, .026, .020], 6); turned('mirror', o, [(.024, -.036), (.008, -.028), (0, -.012), (0, .0015), (.0014, .0040), (.0040, .0050), (.0066, .0042), (.0070, .0030)], f2, PLA, first=True, ang=50, last=False); turned('mirror', o, [(.0070, .0030), (.0074, .0028)], f2, ('mirror', BLACK)); sweep('mirror', [(0, .004, .024), (0, .034, .048), (0, .070, .058)], soft(.030, .024, .008, 3), PLA, Z, dense=8)
    order = 'P N mat C U'.split(); out = {}
    for k, L in PARTS.items():
        if L: out[k + '.P'], out[k + '.N'], out[k + '.C'], out[k + '.U'] = (np.concatenate([q[i] for q in L]) for i in (0, 1, 3, 4)); out[k + '.m'] = np.concatenate([np.full(len(q[0]), q[2]) for q in L]).astype('U10'); print(k, len(out[k + '.P']), {m: int((out[k + '.m'] == m).sum()) for m in np.unique(out[k + '.m'])})
    np.savez(TMP, **out)

def pack():
    sys.path.insert(0, os.path.join(HERE, '..')); import kit as K
    D = np.load(TMP); S = {}
    for k in sorted({f.split('.')[0] for f in D.files}): s = K.soup(D[k + '.P'], D[k + '.N'], np.array([K.M[m] for m in D[k + '.m']]), uv=D[k + '.U']); s['col'] = D[k + '.C'].astype(np.float32); S[k] = K.clean(s)
    c, s_ = np.cos(TILT), np.sin(TILT); T = np.array([[1, 0, 0], [0, c, -s_], [0, s_, c]])
    sh = K.Shade(np.concatenate([S[k]['P'] for k in ('fix', 'top', 'seats')]), ground=False, rays=48)
    for k in ('fix', 'top', 'seats', 'padL', 'padR'): S[k] = K.shaded(S[k], sh, .16)
    ws = K.Shade(S['wheel']['P'], ground=False, rays=48); S['wheel'] = K.shaded(S['wheel'], ws, .05); S['mirror'] = K.shaded(S['mirror'], ws, .02)
    for k in ('fix', 'seats'): S[k]['ao'] = .38 + .62 * S[k]['ao'] # (nothing in there is black: what the walls throw back is not in the rays)
    for k in ('fix', 'top', 'seats', 'wheel'): n = len(S[k]['P']); st = S[k]['mat'] == K.M['stitch']; S[k] = K.join([K.simplify(K.take(S[k], ~st), ERR if k != 'wheel' else .00007), K.take(S[k], st)]); print(k, n, '->', len(S[k]['P']))
    G = [set(range(len(K.MATS))) - K.GLASS, K.GLASS]; out = {}; off = lambda s: K.moved(s, np.eye(3), -AT)
    for k in ('fix', 'top', 'seats', 'padL', 'padR'): out[k] = K.pack(K.moved(off(S[k]), np.eye(3), (0, AT[1], 0)) if k == 'top' else off(S[k]), 1.2, None, groups=G) # (the roof lies 6 cm lower in the file: beyond 1.2 m there is no place)
    for k in ('wheel', 'mirror'): out[k] = K.pack(S[k], .3, None, groups=G)
    fine = lambda s: K.take(s, ~np.isin(s['mat'], [K.M['stitch'], K.M['icon'], K.M['rubber']])); far = K.join([fine(off(S[k])) for k in ('fix', 'top', 'seats', 'padL', 'padR')])
    b, e = K.budget(K.crumbs(far, .06), 7600, 0, .002, hi=.03, f=K.coarse); out['lo'] = K.pack(b, 1.2, None, groups=G); b, e2 = K.budget(K.crumbs(fine(S['wheel']), .03), 1300, 0, .001, hi=.01, f=K.coarse); out['wheello'] = K.pack(b, .3, None, groups=G); print('lo', e, e2)
    cab = lambda p: [round(float(v), 4) for v in np.array(p) - AT]; fr = lambda x, y, z: cab(T @ np.array([x, y, z]) + WHEEL)
    K.save(K.OUT + '/cabin_marea.binz', out, dict(tinted=1, wheel=cab(WHEEL), tilt=TILT, eye=cab(EYE), screen=dict(w=.28, h=.084), mirror=[0, .04, 0], horn=fr(0, .004, -.016), paddle=[-.126, .03, .046], selector=cab((0, .463, .345)), radio=cab((-.024, .565, .470)), gas=cab((.250, .300, .927)), brake=cab((.352, .335, .901))))
    print('near', sum(len(S[k]['P']) for k in S))
ERR = .00025

if bpy is not None: build()
else:
    import subprocess; r = subprocess.run(['blender', '-b', '--factory-startup', '--python-exit-code', '3', '--python', os.path.abspath(__file__)], capture_output=True, text=True); print('\n'.join(l for l in r.stdout.splitlines() if not l.startswith(('Blender', 'Read', '\n')))[-5000:])
    if r.returncode: print(r.stderr[-4000:]); sys.exit(1)
    pack()
