"""The cabin of the Brisa GT, a grand tourer with its engine before the driver: walnut from door to door, round vents, two real dials with needles, saddle leather.   -> public/biscayne/cars/cabin_brisa.binz, cabin_brisa_wood.webp
    heavy.sh blender <cars venv>/python cabins/brisa.py      (starts Blender itself, then packs)
Metres in the car's frame: x to the driver's left, y up, z ahead, 0 = middle of the car on the road. The file holds x, y, z less AT (see `fit.at`).
Everything that touches the skin hangs on the outlines of the panes (WS, ST, SB), measured in brisa_hi.binz: a new body wants new numbers there. The body has no roof between its two rails: it is built here.
Parts: fix (dash, console, doors, floor), top (pillars, roof lining, what lies behind the seats), seats, wheel, mirror, wood (lacquered walnut), roof (the panel seen from outside), needle, hour, minute, padL, padR (paddles)"""
import sys, os, json, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..')); TMP = ROOT + '/assets-src/biscayne/cars/cabin_brisa.npz'
AT = np.array([0, -.06, .12]); EYE = (.360, .965, -.130); WHEEL = np.array([.360, .692, .395]); TILT = .40
CL, CN, DIAL, SWEEP = np.array([.360, .746, .600]), np.array([0, .24, -1.]), .098, .0425 # the cluster: its middle, where it looks, how far out the dials sit, length of a needle
SO, SN = np.array([0, .742, .5475]), np.array([0, .30, -1.]); CLOCK = (0, -.142) # the middle stack: a point of its face, where it looks; the clock on it
try: import bpy, bmesh
except ImportError: bpy = None

def build():
    A = np.array; X, Y, Z = np.eye(3); bpy.ops.wm.read_factory_settings(use_empty=True); PARTS = {}
    lin = np.linspace; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
    # ---- what things are made of: material, colour (sRGB, a > .5: this colour and not the car's trim)
    BLACK, DARK, SADDLE, IVORY, SAND, GREY = (.150, .147, .145, 1), (.285, .200, .152, 1), (.625, .425, .295, 1), (.90, .83, .70, 1), (.700, .655, .600, 1), (.27, .27, .28, 1)
    LEA, TAN, SUE, SUD, CAR, SAT, GLO, PLA, DRK, STI, RUB, CLO = ('leather', DARK), ('leather', SADDLE), ('cloth', SAND), ('suede', (.385, .300, .240, 1)), ('carbon', BLACK), ('satin', GREY), ('gloss', BLACK), ('plastic', BLACK), ('gen', (.045, .045, .047, .85)), ('stitch', IVORY), ('rubber', BLACK), ('cloth', (.440, .355, .285, 1))
    GRAPH, REDM, WHITE, WOOD = ('genm', (.36, .36, .37, .34)), ('genm', (.62, .035, .03, .30)), ('gen', (.78, .78, .76, .5)), ('gen', (.36, .20, .11, .35)); TT_ = ('stitch', (.40, .235, .135, 1)); CHR = ('genm', (.80, .79, .77, .14))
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
    def pad(part, fn, nu, nv, m, to, r=.010, h=.006, puff=0., f=None, sides='lrbt', uv=None):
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
        Q = P + n * H[..., None]; put(part, Q, quads(len(us), len(vs)), m, 60, to=to, uv=uv); N2 = unit(np.cross(np.gradient(Q, axis=0), np.gradient(Q, axis=1))); N2 = np.where((N2 * n).sum(-1, keepdims=True) < 0, -N2, N2); return On(us, vs, Q, N2)
    def sheet(part, fn, nu, nv, m, to, ang=60, uv=None): P = fn(lin(0, 1, nu), lin(0, 1, nv)); put(part, P, quads(nu, nv), m, ang, to=to, uv=uv)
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
    def stitch(part, P, N, off=(0,), pitch=.0072, l=.0048, w=.00068, h=.0009, m=STI):
        """a row of thread along a line on a sheet: each stitch dips into the leather at both ends"""
        P, N = np.asarray(P, float), np.asarray(N, float); L = cum(P); n = int(L[-1] / pitch)
        if n < 1: return
        s = (np.arange(n) + .5) * L[-1] / n; V, F = [], []; at = lambda q, Q: np.stack([np.interp(q, L, Q[:, i]) for i in range(3)], 1)
        a, b, nn = at(s - l / 2, P), at(s + l / 2, P), unit(at(s, N)); t = unit(b - a); sd = np.cross(t, nn)
        for o in off:
            c = sd * o; v = np.stack([a + c - nn * .0003, *(q + c + e * sd * w + nn * k * h for q in (a * .78 + b * .22, a * .22 + b * .78) for e, k in ((-1, .1), (0, 1), (1, .1))), b + c - nn * .0003], 1); k0 = len(V) * 8; V.extend(v); F += [tuple(k0 + 8 * i + j for j in f) for i in range(n) for f in ((0, 2, 1), (0, 3, 2), (1, 2, 5, 4), (2, 3, 6, 5), (7, 4, 5), (7, 5, 6))]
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
    def hole(part, k, o, n, r, wide=1.): # takes the faces out of what was put into `part` since k where a round thing sits (its ring covers the ragged rim)
        o, n = A(o, float), unit(A(n, float))
        for i in range(k, len(PARTS[part])):
            P, *R = PARTS[part][i]; d = P - o; h = d @ n; q = np.linalg.norm((d - h[..., None] * n) / A([wide, 1, 1]), axis=-1); keep = ~((q.min(1) < r) & (np.abs(h).min(1) < .05)); PARTS[part][i] = (P[keep], R[0][keep], R[1], *(a[keep] for a in R[2:]))
    grain = lambda P: np.stack([(P[..., 0] + .75) / 1.5, (P[..., 1] + .5 * P[..., 2]) / 1.5], -1); grainz = lambda P: np.stack([(P[..., 2] + .6) / 1.5, (P[..., 0] * .9 + P[..., 1]) / 1.5], -1)
    TWO = (-.0032, .0032); EY = A([.36, .935, -.05]); IN = A([0, .70, .1])

    # ---- the car's openings (left half; measured)
    WS = A([(.60, .757, 1.007), (.62, .762, .981), (.64, .768, .949), (.652, .776, .925), (.659, .787, .894), (.661, .829, .80), (.648, .879, .70), (.633, .930, .60), (.616, .974, .50), (.600, 1.018, .40), (.583, 1.051, .30), (.570, 1.076, .20), (.564, 1.088, .15), (.557, 1.100, .104)])   # side of the windscreen, from its foot up
    WT = A([(.555, 1.103, .102), (.50, 1.108, .114), (.40, 1.116, .131), (.30, 1.123, .145), (.20, 1.128, .153), (.10, 1.131, .160), (0, 1.132, .162)])       # its upper edge to the middle
    FOOT = A([(0, 1.251), (.1, 1.244), (.2, 1.23), (.3, 1.203), (.4, 1.16), (.45, 1.131), (.5, 1.095), (.55, 1.055), (.58, 1.027), (.60, 1.007), (.62, .981), (.64, .949), (.655, .910), (.70, .850), (.737, .800)])   # its foot, further out that of the pillar: |x|, z
    ST = A([(.734, .745, .812), (.726, .754, .80), (.717, .789, .75), (.708, .821, .70), (.696, .852, .65), (.681, .884, .60), (.676, .903, .57), (.663, .930, .50), (.653, .951, .45), (.640, .971, .40), (.628, 1.009, .30), (.612, 1.038, .20), (.601, 1.060, .10), (.590, 1.074, 0), (.578, 1.081, -.10), (.575, 1.084, -.20), (.568, 1.083, -.30), (.560, 1.079, -.40), (.555, 1.074, -.50), (.551, 1.063, -.60), (.547, 1.049, -.70), (.545, 1.034, -.80), (.538, 1.018, -.90), (.531, 1.001, -1.0), (.497, .985, -1.10)])  # side windows, upper edge from the front back
    SB = A([(.536, .879, -1.10), (.578, .871, -1.0), (.609, .862, -.90), (.636, .853, -.80), (.659, .845, -.70), (.682, .837, -.60), (.693, .828, -.50), (.698, .824, -.45), (.706, .812, -.35), (.710, .808, -.30), (.718, .799, -.20), (.729, .791, -.10), (.734, .783, 0), (.736, .776, .10), (.742, .769, .20), (.740, .762, .30), (.741, .756, .40), (.741, .750, .50), (.744, .745, .60), (.740, .744, .70), (.734, .743, .81)])  # lower edge from the back forward
    RAIL = A([(.540, 1.107, .10), (.554, 1.112, .05), (.551, 1.117, 0), (.542, 1.127, -.10), (.534, 1.131, -.20), (.526, 1.132, -.30), (.520, 1.129, -.40), (.511, 1.127, -.50), (.505, 1.120, -.56)])  # crest of the rails the roof lies between
    BG = A([(.503, 1.112, -.568), (.499, 1.108, -.60), (.492, 1.096, -.70), (.484, 1.083, -.80), (.467, 1.050, -1.0), (.458, 1.030, -1.10)])  # side of the rear window
    byz = lambda C, z: np.stack([np.interp(z, C[np.argsort(C[:, 2]), 2], C[np.argsort(C[:, 2]), i]) for i in range(3)], -1); sill = lambda z: byz(SB, np.asarray(z, float)); rail = lambda z: byz(ST, np.asarray(z, float))

    # ================================================================ roof: a panel of black lacquer between the rails, seen from the street
    def panel(us, vs): # u from one rail to the other, v from the windscreen back
        P = np.zeros((len(us), len(vs), 3))
        for i, u in enumerate(us * 2 - 1):
            zf = np.interp(abs(u) * .54, WT[::-1, 0], WT[::-1, 2]) - .007; z = zf + (-.5710 - zf) * vs; r = byz(RAIL, z); xe, ye = r[:, 0] - .0035, r[:, 1] - .0020; c = np.interp(z, [-.566, -.45, -.25, -.05, .146], [1.1495, 1.1555, 1.158, 1.152, 1.1375]); P[i] = np.stack([u * xe, ye + (c - ye) * (1 - abs(u) ** 2.7), z], 1)
        return P
    pad('roof', panel, 40, 26, GLO, (0, 9, 0), r=.006, h=.007)

    # ================================================================ top: pillars in dark suede, a pale lining
    k0 = mark('top')
    def pillar(us, vs): # u from the foot up, v from the windscreen to the side window
        a = cr(np.concatenate([WS[2:], A([(.552, 1.104, .060)])]), us); za = a[:, 2]; b = rail(np.minimum(za * 1.0 - .015 * smooth(0, .2, us), .812)); a = a + A([-.010, -.006, -.006]); b = b + A([-.0035, -.0055, 0]); m = (a + b) / 2; i = unit(IN - m * A([1, 1, 0]) + A([0, 0, -.12])); d = np.linalg.norm(b - a, axis=1)[:, None]; P = []
        for v in vs: s = math.sin(math.pi * v); P.append(a * (1 - v) + b * v + i * (s ** .62) * np.minimum(.028, .30 * d + .004))
        return np.stack(P, 1)
    S = pad('top', pillar, 40, 10, SUD, (0, .6, -.2), r=.004, h=.0015, sides='bt'); t = lin(.06, .97, 90); stitch('top', *S.at(t, np.full(90, .80)), m=('stitch', (.34, .26, .21, 1)))
    sweep('top', cr(WS[2:], lin(0, 1, 34)) + A([-.0095, -.0065, -.005]), ring(.0045, 6), RUB, X); sweep('top', rail(lin(.80, -.42, 60)) + A([-.0040, -.0060, 0]), ring(.0058, 6), RUB, X)
    # the lining: from the rail over the door to the middle, from the windscreen to the rear window
    def lining(us, vs):
        P = np.zeros((len(us), len(vs), 3)); zf = np.interp(us, [0, .08, .22, .5, 1], [.092, .104, .150, .192, .208])
        for j, v in enumerate(vs):
            z = zf + (-.556 - zf) * v; R = rail(z); x0, y0 = R[:, 0] - .0085, R[:, 1] - .0075; top = np.interp(z, [-.56, -.45, -.25, 0, .10, .208], [1.1290, 1.1265, 1.1235, 1.1225, 1.1210, 1.1140]); x = x0 * (1 - us); t = np.clip(us / .34, 0, 1); y = y0 + (top - .010 - y0) * np.sin(t * math.pi / 2) ** .8 + .010 * smooth(.2, 1, us); y = np.minimum(y, np.interp(z, [.0, .08, .13, .208], [2, 1.1290, 1.1255, 1.1155]) - .050 * (x / .57) ** 2.2); P[:, j] = np.stack([x, y, z], 1)
        return P
    L = pad('top', lining, 24, 26, SUE, (0, .5, 0), r=.006, h=.003, sides='b')
    for s in (-1, 1): # what one could see through the gaps before and behind the roof is black
        q = cr(WT, lin(0, 1, 16)) * A([s, 1, 1]); put('top', np.stack([q + A([0, -.0105, -.045]), q + A([0, -.0105, .012])], 1), quads(16, 2), PLA, to=(0, 9, 0)); x = lin(0, .49, 12); y = 1.1400 - .027 * (x / .49) ** 2.6; put('top', np.stack([np.stack([x * s, y, 0 * x - .535], 1), np.stack([x * s, y, 0 * x - .592], 1)], 1), quads(12, 2), PLA, to=(0, 9, 0))
    q = cr(WT, lin(0, 1, 24)); sweep('top', q + A([0, -.0070, -.004]), ring(.0050, 6), RUB, Y, caps=False)
    # sun visor: a padded board that lies under the front of the lining, its edge sewn, a satin hinge
    fv = lambda us, vs: np.stack([np.stack([.505 - .375 * us, np.interp(us, [0, 1], [1.0730, 1.0940]) + .012 * v, .136 + .044 * us - .135 * v], 1) for v in vs], 1); S = pad('top', fv, 14, 10, SUE, (.3, .5, 0), r=.012, h=.008, puff=.003)
    for q in 'tblr': hem('top', S, q, .009, .05, .95, n=30, m=('stitch', (.52, .45, .37, 1)))
    sweep('top', [(.512, 1.071, .131), (.500, 1.072, .133), (.130, 1.0930, .176), (.118, 1.1030, .177)], ring(.0042, 8), PLA, Y); f2 = frame((.316, 1.0840, .080), (0, -1, -.09), Z); turned('top', rounded(rect(.13, .062), .006, 2), [(0, -.002), (.0004, .0008), (.002, .001)], f2, SUD)
    # handle over the door: leather, folded away
    q = rail(lin(-.02, -.20, 14)) + A([-.028, .010, 0]); sweep('top', q + (np.sin(lin(0, math.pi, 14)) * .010)[:, None] * A([-.6, -.8, 0]), soft(.020, .010, .004, 3), LEA, (.7, -.7, 0), dense=24)
    # what stands between door window and rear window, and round the rear one
    def post(us, vs):
        lo, hi = A([(.703, .811, -.335), (.694, .826, -.505)]), A([(.555, 1.080, -.415), (.552, 1.076, -.535)]); P = []
        for v in vs: a = lo[0] + (hi[0] - lo[0]) * us[:, None]; b = lo[1] + (hi[1] - lo[1]) * us[:, None]; P.append(a * (1 - v) + b * v + A([-.010 - .016 * math.sin(math.pi * v) ** .7, -.005, 0]) - A([.020, 0, 0]) * (np.sin(us * math.pi) * -.35)[:, None])
        return np.stack(P, 1)
    pad('top', post, 16, 10, SUE, (0, .8, 0), r=.004, h=.003, sides='bt')
    f2 = frame((.6005, .985, -.452), (-1, -.45, 0), (0, 1, 0)); turned('top', rounded(rect(.030, .074), .010, 3), [(0, -.004), (.0006, .003), (.003, .0042), (.006, .0040), (.008, .0005)], f2, PLA)
    zr = lin(-.50, -1.09, 14)
    def over(us, vs): z = zr[0] + (zr[-1] - zr[0]) * us; a, b = rail(z) + A([.000, -.0085, 0]), byz(BG, z) + A([-.020, -.0165, 0]); return np.stack([a * (1 - v) + b * v + A([-.012, -.012, 0]) * math.sin(math.pi * v) for v in vs], 1)
    pad('top', over, 16, 8, SUE, (0, .7, -.7), r=.003, h=.002, sides='bt')
    back = lambda us, vs: np.stack([np.stack([(1 - 2 * u) * .497 + 0 * vs, 1.1290 - .028 * abs(1 - 2 * u) ** 2.6 + 0 * vs, -.548 - .018 * vs], 1) for u in us]); sheet('top', back, 24, 3, SUE, (0, .5, -.3))
    side = lambda us, vs: (lambda z: (lambda s: np.stack([s + A([-.010, -.002, 0]), s + A([-.034, -.004, 0]), s + A([-.046, -.022, 0]), np.stack([s[:, 0] - .040, np.full(len(z), .765), z], 1), np.stack([s[:, 0] - .036, np.full(len(z), .705), z], 1)], 1))(sill(z)))(-.335 - .745 * us); T5 = side(lin(0, 1, 20), None); q5 = lambda us, vs: np.stack([cr(T5[int(round(u * 19))], vs) for u in us]); sheet('top', lambda us, vs: q5(lin(0, 1, 20), vs), 20, 16, LEA, (0, .9, -.6)); t = lin(-.36, -1.05, 60); s = sill(t); stitch('top', s + A([-.030, -.0025, 0]), np.broadcast_to(Y, s.shape), off=(0,))
    mirror('top', k0)
    # what the roof carries in the middle: two lamps with satin rims, three keys
    fr = frame((0, 1.1165, .052), (0, -1, -.02), Z); turned('top', rounded(rect(.150, .086), .020, 5), [(-.002, -.010), (0, .0010), (.0014, .0030), (.004, .0036), (.0056, .0024)], fr, LEA); turned('top', rounded(rect(.132, .068), .014, 5), [(0, .0020), (.0006, .0030), (.002, .0032)], fr, GLO)
    for s in (-1, 1): f2 = frame(fr(A([[s * .046, .006]]), .003)[0], (0, -1, -.02), Z); turned('top', ring(.0155, 28), [(0, -.001), (.0002, .0022), (.0016, .0030), (.0030, .0024), (.0036, .0006)], f2, SAT); turned('top', ring(.0120, 24), [(0, .0006), (.004, .0012)], f2, ('gen', (.82, .80, .74, .3)))
    for i, n in enumerate(('light', 'null', 'light')): f2 = frame(fr(A([[(i - 1) * .017, .006]]), .003)[0], (0, -1, -.02), Z); button('top', rounded(rect(.015, .026), .003, 2), f2, PLA, .0014, .001, .0008); icon('top', f2, .011, .008, n, .0016)

    # ================================================================ dash: dark leather from the glass to the lip, swelling over the dials
    droop = lambda x: .054 * smooth(.56, .737, np.abs(x)); bump = lambda x: smooth(.285, .165, np.abs(x - .360)); lipz = lambda x: .562 + .020 * smooth(.5, .74, np.abs(x)) + .006 * bump(x); foot = lambda x: np.interp(np.abs(x), FOOT[:, 0], FOOT[:, 1]) - .012
    def dash(us, vs):
        x = -.737 + 1.474 * us; P = np.zeros((len(us), len(vs), 3)); zf, zl = foot(x), lipz(x); yf = .747 - .006 * smooth(.62, .737, np.abs(x)); yl = .796 - droop(x)
        for j, v in enumerate(vs):
            s = min(v / .88, 1); z = zf + (zl - zf) * s; y = yf + (yl - yf) * (1 - (1 - s) ** 1.7) + .034 * bump(x) * smooth(.96, .560, z)
            if v > .88: a = (v - .88) / .12 * math.pi * .62; z = zl - math.sin(a) * .015; y = y - (1 - math.cos(a)) * .015
            P[:, j] = np.stack([x, y, z], 1)
        return P
    DS = pad('fix', dash, 110, 40, LEA, EY, r=.006, h=.004, sides='bt')
    n = 170; t = lin(.012, .988, n); on = np.abs(-.737 + 1.474 * t - .360) > .200
    for seg in (t[:np.argmin(on)], t[len(t) - np.argmin(on[::-1]):]): stitch('fix', *DS.at(seg, np.full(len(seg), .845)), off=TWO, h=.0014)
    t = lin(0, 1, 90); stitch('fix', *DS.at(np.full(90, .5) + .152 * np.cos(t * math.pi), .80 - .62 * np.sin(t * math.pi)), m=TT_)  # a sewn arch over the middle, as on a saddle
    # the slot that keeps the glass clear: a black insert with fins
    for s in (-1, 1):
        x = lin(.05, .57, 26) * s; zf, zl = foot(x), lipz(x); t = .165 / (zf - zl) * .88; c, n = DS.at((x + .737) / 1.474, t); tw = unit(np.gradient(c, axis=0)); w = unit(np.cross(n, tw)); w *= np.sign(w[:, 2:]) 
        for (a, b, ha, hb, m) in ((-.0135, -.011, .000, .0024, SAT), (-.011, -.009, .0024, .0006, PLA), (-.009, .009, .0006, .0006, DRK), (.009, .011, .0006, .0022, PLA), (.011, .0135, .0024, .0, SAT)): put('fix', np.stack([c + w * a + n * ha, c + w * b + n * hb], 1), quads(26, 2), m, to=(0, 3, 1))
        for i in range(1, 47): k = i / 47 * 25; q = A([np.interp(k, np.arange(26), c[:, j]) for j in range(3)]) + A([0, .0012, 0]); w1 = unit(A([np.interp(k, np.arange(26), w[:, j]) for j in range(3)])); e = A([1., 0, 0]) * .0009; put('fix', [q - e - w1 * .009, q + e - w1 * .009, q + e + w1 * .009, q - e + w1 * .009, q - w1 * .009 + Y * .0014, q + w1 * .009 + Y * .0014], [(0, 4, 5, 3), (1, 2, 5, 4)], PLA, to=(q[0], 3, q[2]))
        # small loudspeaker in the corner, and the eye for the light
        c, n = DS.at(A([(s * .605 + .737) / 1.474]), A([.46])); f2 = frame(c[0], n[0], Z); turned('fix', ring(.030, 32), [(0, -.003), (.0004, .0016), (.0014, .0022), (.0030, .0016), (.0034, .0002)], f2, SAT); turned('fix', ring(.0266, 28), [(0, .0006), (.006, .0020), (.016, .0030)], f2, DRK)
    c, n = DS.at(A([.5]), A([.20])); f2 = frame(c[0], n[0], Z); turned('fix', ring(.010, 20), [(0, -.002), (.0004, .0020), (.003, .0046), (.007, .0054)], f2, GLO)

    # walnut from door to door, a satin line along its foot
    def band(a, b, s): # u from |x| = a to b
        def fn(us, vs):
            x = a + (b - a) * us; P = []
            for v in vs: P.append(np.stack([s * x, .782 - droop(x) * .92 - .084 * v, lipz(x) + .008 - .020 * v - .004 * math.sin(math.pi * v)], 1))
            return np.stack(P, 1)
        return fn
    VX, VR = .652, .046; bn = lambda s: unit(A([-s * .10, .20, -1.]))
    for s in (1, -1):
        B = band(.170, .724, s); k = mark('wood'); pad('wood', B, 116, 18, WOOD, (0, .8, -9), r=.004, h=.003, uv=grain); e = B(lin(0, 1, 60), A([1.0]))[:, 0]; sweep('fix', e + A([0, -.0020, -.0015]), soft(.0056, .0050, .0014, 2), SAT, Y, ang=60)
        if s < 0: e = B(lin(.0, .765, 50), A([.70]))[:, 0]; sweep('fix', e + A([0, 0, -.0006]), A([(-.0011, -.001), (-.0011, .0008), (.0011, .0008), (.0011, -.001)]), SAT, (0, .2, -1), ang=30)
        c = B(A([(VX - .170) / .554]), A([.47]))[0, 0]; hole('wood', k, c, bn(s), VR - .0055); s > 0 and hole('wood', k, CL, CN, .0700, .186 / .0700); vent = (c, bn(s)); PARTS.setdefault('_v', []).append(vent)
    def turbine(o, n, r, blades=11, knob=True): # a round vent: a ring that is held, blades turned like those of a jet, a cone in the middle
        fr = frame(o, n, Y); turned('fix', ring(r, 56), [(-.0005, -.004), (0, .003), (.0010, .0052), (.0030, .0064), (.0052, .0058), (.0064, .0036), (.0068, -.0010)], fr, SAT, last=False, ang=50); ri = r - .0066; turned('fix', ring(ri, 40), [(0, .001), (.0012, -.012), (.0022, -.040)], fr, PLA, last=False); turned('fix', ring(ri - .002, 24), [(0, -.038)], fr, DRK); turned('fix', ring(ri + .0004, 48), [(0, -.0015), (.0012, -.0015)], fr, ('glow', BLACK), last=False)
        a, b, nn = fr(A([[1., 0]]))[0] - fr(A([[0., 0]]))[0], fr(A([[0., 1]]))[0] - fr(A([[0., 0]]))[0], unit(A(n, float)); o = A(o, float)
        for i in range(blades):
            V = []
            for rr, tw in ((.0085, .95), (ri * .55, .75), (ri - .0008, .55)):
                q = 2 * math.pi * i / blades + (rr / ri) * .28; d = a * math.cos(q) + b * math.sin(q); t = -a * math.sin(q) + b * math.cos(q); w = .0055 + rr * .10; e = t * math.cos(tw) + nn * math.sin(tw); m = o + d * rr - nn * .010; f = np.cross(d, e); V += [m - e * w - f * .0004, m - e * w * .2 - f * .0012, m + e * w - f * .0003, m + e * w + f * .0003, m - e * w * .2 + f * .0012, m - e * w + f * .0004]
            put('fix', V, [(j * 6 + k, j * 6 + (k + 1) % 6, (j + 1) * 6 + (k + 1) % 6, (j + 1) * 6 + k) for j in range(2) for k in range(6)], GRAPH, 50, out=True)
        f2 = frame(o - nn * .004, n, Y); star = A([(math.cos(q) * r_, math.sin(q) * r_) for q, r_ in ((2 * math.pi * i / 36, .0098 if i % 2 else .0090) for i in range(36))]); turned('fix', star, [(0, -.012), (0, .001), (.0008, .0020)], f2, SAT, ang=30); turned('fix', ring(.0082, 24), [(0, .0020), (.0022, .0046), (.0050, .0062), (.0070, .0066)], f2, SAT, ang=60)
    for o, n in PARTS.pop('_v'): turbine(o, n, VR)

    # below the line: a roll of saddle leather, down to the knees and forward to the feet
    LOW = table([[(x, .702 - d, .550 + e), (x, .688 - d, .537 + e), (x, .650 - d, .537 + e), (x, .598 - d * .7, .560 + e), (x, .535, .600 + e), (x, .470, .660 + e), (x, .440, .740 + e), (x, .435, .860 + e)] for x, e in ((.169, .001), (.21, .0), (.32, .0), (.44, .0), (.56, .004), (.64, .012), (.702, .022)) for d in (float(droop(x)) * .92,)]); LS = pad('fix', LOW, 26, 26, TAN, (.3, .5, -.6), r=.008, h=.006, sides='lrb'); k0 = mark('fix') - 1; mirror('fix', k0); PARTS['fix'].pop(k0); low2 = lambda us, vs: (lambda P: P - Y * (.027 * smooth(.260, .185, np.abs(P[..., 0] - .36)) * smooth(.60, .69, P[..., 1]))[..., None])(LOW(us, vs)); LS = pad('fix', low2, 40, 26, TAN, (.3, .5, -.6), r=.008, h=.006, sides='lrb'); flip = A([-1, 1, 1]); hem('fix', LS, 'b', .013, .02, .98, n=90, off=(0,)); GB = pad('_g', LOW, 26, 26, TAN, (.3, .5, -.6), r=.008, h=.006, sides='lrb'); PARTS.pop('_g'); k0 = mark('fix'); hem('fix', GB, 'b', .013, .02, .98, n=90, off=(0,)); M_ = PARTS['fix'][k0:]; PARTS['fix'] = PARTS['fix'][:k0]; PARTS['_m'] = M_; mirror('_m', 0); PARTS['fix'] += PARTS.pop('_m')[len(M_):]
    # glove box: its line, a slim satin push
    t = np.concatenate([np.stack([lin(.10, .93, 40), np.full(40, .20)], 1), np.stack([np.full(14, .93), lin(.20, .62, 14)], 1), np.stack([lin(.93, .10, 40), np.full(40, .62)], 1), np.stack([np.full(14, .10), lin(.62, .20, 14)], 1)]); p, n = GB.at(t[:, 0], t[:, 1]); sweep('fix', p * flip + n * flip * .0004, A([(-.0014, -.001), (.0014, -.001), (.0014, .0006), (-.0014, .0006)]), DRK, n * flip, closed=True)
    p, n = GB.at(A([.52]), A([.285])); f2 = frame((p * flip)[0], (n * flip)[0], Y); turned('fix', rounded(rect(.078, .017), .008, 5), [(0, -.002), (0, .0018), (.0010, .0030), (.0024, .0030), (.0034, .0004)], f2, SAT); turned('fix', rounded(rect(.068, .0085), .004, 4), [(0, .0004), (0, .0020), (.0010, .0028)], f2, GLO)

    # ================================================================ the dials: a deep oval of leather, a satin ring, black walls, one plate of glass
    fr = frame(CL, CN, Y); oval = lambda a, b, k=2.7, n=72: A([(np.sign(math.cos(q)) * abs(math.cos(q)) ** (2 / k) * a, np.sign(math.sin(q)) * abs(math.sin(q)) ** (2 / k) * b) for q in lin(0, 2 * math.pi, n + 1)[:-1]]); O = oval(.196, .0765); brow = lambda q: .40 * np.clip(q[:, 1], -.02, .1) - .004
    turned('fix', O, [(.020, -.060), (.013, -.010), (.006, .012), (.0010, .026), (.0040, .0355), (.0085, .0375), (.0125, .0350), (.0140, .0300)], fr, LEA, dc=brow, last=False, ang=60)
    turned('fix', O, [(.0136, .0300), (.0142, .0335), (.0158, .0342), (.0176, .0332), (.0184, .0290)], fr, SAT, dc=brow, last=False, ang=50); W0 = inset(O, .0182)
    V, m_ = [], len(O)
    for k in range(9): f = k / 8; q = W0 * (1 - f) + oval(.1590, .0535) * f; V.append(fr(q, (.0290 + brow(W0)) * (1 - f) + .0004 * f))
    put('fix', np.concatenate(V), [(i * m_ + j, i * m_ + (j + 1) % m_, (i + 1) * m_ + (j + 1) % m_, (i + 1) * m_ + j) for i in range(8) for j in range(m_)], PLA, 60, to=tuple(EY))
    e = fr(inset(O, .0088), .0374 + brow(inset(O, .0088))); up_ = np.broadcast_to(unit(CN), e.shape); e = np.roll(e, 4, 0); on = np.roll(O[:, 1], 4) > -.022; stitch('fix', e[on], up_[on], pitch=.0066, l=.0046)
    uvc = lambda P: (lambda q: np.stack([q[..., 0] * .5, q[..., 1]], -1))(np.stack([((P - CL) @ (fr(A([[1., 0]]))[0] - CL)) / .320 + .5, ((P - CL) @ (fr(A([[0., 1.]]))[0] - CL)) / .1143 + .5], -1)); put('fix', fr(oval(.1590, .0540), .0004), [tuple(range(72))], ('screen', BLACK), uv=uvc)
    for s in (-1, 1): f2 = frame(fr(A([[s * DIAL, 0]]))[0], CN, Y); turned('fix', ring(.0528, 72), [(0, 0), (.0002, .0040), (.0009, .0052), (.0020, .0052), (.0030, .0036), (.0044, .0008)], f2, CHR, last=False, ang=40); turned('fix', ring(.0092, 28), [(0, 0), (0, .0052), (.0008, .0062), (.0026, .0066)], f2, GLO, ang=40)
    # a needle, drawn round its axis, pointing up: a blade that thins, a short tail
    f0 = lambda p, c=0.: np.concatenate([np.asarray(p, float)[..., :1] * A([1., 0, 0]) + np.asarray(p, float)[..., 1:2] * Y]) + Z * (np.asarray(c, float)[..., None] if np.ndim(c) else c)
    turned('needle', A([(-.00125, -.011), (.00125, -.011), (.00095, SWEEP * .5), (.00035, SWEEP), (-.00035, SWEEP), (-.00095, SWEEP * .5)]), [(0, .0032), (0, .0042), (.0003, .0046)], f0, ('caliper', BLACK), first=True)
    for part, l, w in (('hour', .0125, .0014), ('minute', .0185, .0010)): turned(part, A([(-w * .7, -.004), (w * .7, -.004), (w, l * .6), (.0002, l), (-.0002, l), (-w, l * .6)]), [(0, .0020 + (l > .015) * .0010), (0, .0026 + (l > .015) * .0010)], f0, ('genm', (.82, .80, .77, .2)), first=True)
    # shroud of the column, in leather, sewn along its top; two stalks of turned metal
    c_, s_ = math.cos(TILT), math.sin(TILT); axis = A([0, -s_, c_]); upw = A([0, c_, s_]); q = []; oc = oval(1., 1., 2.8, 32)
    for t, w, h, y in ((.225, .066, .052, .004), (.16, .060, .047, .003), (.10, .054, .042, .002), (.062, .048, .037, 0), (.050, .042, .031, 0)): q.append(WHEEL + axis * t + X * (oc[:, :1] * w) + upw * (oc[:, 1:] * h - .004 + y))
    put('fix', np.concatenate(q), [(i * 32 + j, i * 32 + (j + 1) % 32, (i + 1) * 32 + (j + 1) % 32, (i + 1) * 32 + j) for i in range(4) for j in range(32)] + [tuple(4 * 32 + j for j in range(32))], LEA, 60, out=True); p = A([WHEEL + axis * t + upw * (h - .004 + y) for t, h, y in ((.22, .052, .004), (.16, .047, .003), (.10, .042, .002), (.066, .037, 0))]); stitch('fix', cr(p, lin(0, 1, 30)), np.broadcast_to(upw, (30, 3)), off=TWO)
    for s in (-1, 1):
        a = WHEEL + axis * .088 + X * s * .046 + upw * .004; b = a + A([s * .098, .012, -.012]); d = unit(b - a); sweep('fix', [a, a * .4 + b * .6, b], ring(.0052, 12), SAT, Y, dense=8, ang=60); f2 = frame(b, d, Y); star = A([(math.cos(q) * r_, math.sin(q) * r_) for q, r_ in ((2 * math.pi * i / 40, .0082 if i % 2 else .0075) for i in range(40))]); turned('fix', star, [(.0030, -.008), (0, -.004), (0, .012), (.0010, .0135)], f2, SAT, ang=30); turned('fix', ring(.0070, 20), [(0, .0135), (0, .0190), (.0016, .0206)], f2, GLO)
    # lamps: a round switch on a black plate
    p, n = LS.at(A([.80]), A([.30])); f2 = frame(p[0], n[0], Y); turned('fix', rounded(rect(.108, .042), .0205, 8), [(0, -.003), (0, .0012), (.0010, .0026), (.0026, .0030), (.0036, .0022)], f2, SAT); turned('fix', rounded(rect(.1005, .0345), .0168, 8), [(0, .0018), (.0004, .0026)], f2, GLO)
    def knob(part, fr_, r, h, m=SAT, teeth=44): star = A([(math.cos(q) * r_, math.sin(q) * r_) for q, r_ in ((2 * math.pi * i / teeth, r if i % 2 else r * .945) for i in range(teeth))]); turned(part, star, [(-.0006, 0), (0, .0008), (0, h - .0012), (.0010, h)], fr_, m, ang=30); turned(part, ring(r * .90, 32), [(0, h), (.0008, h + .0007), (.0020, h + .0007), (.0026, h)], fr_, m, ang=40)
    f3 = lambda pt, c=0., o=(-.026, 0): f2(np.asarray(pt) + A(o), c); g = frame(f2(A([[.026, 0]]), .0026)[0], n[0], Y); knob('fix', g, .0142, .0095); turned('fix', ring(.0112, 24), [(0, .0085), (.0004, .0092)], g, GLO); icon('fix', g, .0125, .0095, 'lamp', .0095)
    for i, n_ in enumerate(('light', 'defrost')): icon('fix', frame(f2(A([[-.034 + i * .024, 0]]), .0026)[0], n[0], Y), .016, .0105, n_, .0004)

    # ================================================================ middle stack: walnut, the screen, a bar of keys, two vents with a clock between them
    sf = frame(SO, SN, Y); k = mark('wood'); face = lambda us, vs: np.stack([sf(np.stack([(us * 2 - 1) * (.142 - .008 * v), np.full(len(us), .052 - .262 * v)], 1), -.0012) for v in vs], 1); pad('wood', face, 64, 60, WOOD, tuple(EY), r=.005, h=.004, uv=grain)
    for s in (-1, 1): c = sf(A([[s * .086, CLOCK[1]]]))[0]; hole('wood', k, c, SN, .0385); turbine(c, SN, .0435)
    c = sf(A([CLOCK]))[0]; f2 = frame(c, SN, Y); turned('fix', ring(.0315, 56), [(-.0004, -.004), (0, .0040), (.0010, .0062), (.0026, .0066), (.0040, .0050), (.0062, .0014)], f2, CHR, last=False, ang=40); uvk = lambda P: (lambda q: np.stack([.5 + .5 * (640 + 256 * q[..., 0]) / 896, 1 - 256 * (1 - q[..., 1]) / 320], -1))(np.stack([((P - c) @ (sf(A([[1., 0]]))[0] - sf(A([[0., 0]]))[0])) / .0512 + .5, ((P - c) @ (sf(A([[0., 1]]))[0] - sf(A([[0., 0]]))[0])) / .0512 + .5], -1)); put('fix', f2(ring(.0256, 48), .0014), [tuple(range(48))], ('screen', BLACK), uv=uvk); turned('fix', ring(.0026, 16), [(0, .001), (0, .0056), (.0008, .0062)], f2, CHR)
    # screen: black glass with a satin edge, a little proud of the wood
    b = rounded(rect(.248, .130), .010, 5) + A([0, -.011]); turned('fix', b, [(-.0012, -.004), (0, .0040), (.0010, .0062), (.0024, .0066), (.0032, .0056)], sf, SAT, last=False, ang=50); turned('fix', inset(b, .0032), [(0, .0040), (0, .0058), (.0010, .0064)], sf, GLO)
    uvm = lambda P: (lambda q: np.stack([.5 + .5 * 640 / 896 * q[..., 0], q[..., 1]], -1))(np.stack([((P - SO) @ (sf(A([[1., 0]]))[0] - SO)) / .226 + .5, ((P - SO) @ (sf(A([[0., 1]]))[0] - SO) + .0115) / .113 + .5], -1)); put('fix', sf(rounded(rect(.226, .113), .004, 3) + A([0, -.0115]), .0066), [tuple(range(16))], ('screen', BLACK), uv=uvm)
    # the bar under it
    b = rounded(rect(.250, .0215), .0105, 7) + A([0, -.0885]); turned('fix', b, [(-.0008, -.003), (0, .0040), (.0009, .0054), (.0021, .0056), (.0027, .0046)], sf, SAT, last=False, ang=50); turned('fix', inset(b, .0027), [(0, .003), (0, .0044), (.0006, .0050)], sf, GLO); at = lambda x, y, c=0.: frame(sf(A([[x, y]]), c)[0], SN, Y)
    put('fix', sf(rect(.056, .014) + A([0, -.0885]), .0052), [(0, 1, 2, 3)], ('screen', BLACK), uv=lambda P: (lambda q: np.stack([.5 + .5 * (640 + 256 * q[..., 0]) / 896, .2 * q[..., 1]], -1))(np.stack([((P - SO) @ (sf(A([[1., 0]]))[0] - SO)) / .056 + .5, ((P - SO) @ (sf(A([[0., 1]]))[0] - SO) + .0885) / .014 + .5], -1)))
    for s in (-1, 1):
        g = at(s * .1125, -.0885, .005); knob('fix', g, .0094, .0110, SAT, 36); turned('fix', ring(.0070, 20), [(0, .0105), (.0004, .0113)], g, GLO)
        for i, n_ in enumerate(('seat', 'fan', 'defrost') if s < 0 else ('seat', 'recirc', 'vol')): g = at(s * (.0915 - i * .0225), -.0885, .0046); button('fix', rounded(rect(.0212, .0150), .002, 2), g, PLA, .0016, .001, .0007); icon('fix', g, .0135, .0092, n_, .0018)
    k0 = mark('fix') # what is left between stack and dash
    # ribs of leather that come down out of the dash and run back along the tunnel
    rib = [(.1570, .790, .5780), (.1570, .745, .5640), (.1565, .708, .5470), (.1555, .665, .5370), (.1530, .600, .5210), (.1480, .553, .4860), (.1400, .527, .4250), (.1340, .515, .3500), (.1310, .508, .2300), (.1300, .505, .1000), (.1300, .504, -.0300), (.1300, .504, -.1000)]; ru = A([(0, .3, -1), (0, .3, -1), (0, .3, -1), (0, .3, -1), (0, .45, -1), (0, .85, -1), (0, 1, -.35), (0, 1, -.12), (0, 1, -.03), (0, 1, 0), (0, 1, 0), (0, 1, 0)], float); t = lin(0, 1, 70); q = ease(cr(rib, t)); u_ = unit(ease(cr(ru, t))); pr = rounded(rect(.030, .030), (.004, .004, .0105, .0105), 5); sweep('fix', q - u_ * .009, pr, LEA, u_, ang=70); T_ = unit(np.gradient(q, axis=0)); sd = np.cross(T_, u_); sg = np.sign(sd[:, :1]); stitch('fix', (q + u_ * .0059 + sd * sg * -.0085)[2:-1], u_[2:-1], off=(0,)); stitch('fix', (q + u_ * .0059 + sd * sg * .0085)[2:-1], u_[2:-1], off=(0,))
    # a satin line between leather and wood, all the way
    sweep('fix', (q + X * -.0165 + u_ * .0008)[1:], soft(.0032, .0050, .0012, 2), SAT, u_[1:], ang=60)
    # the tunnel's flank, saddle leather with a seam, down to the carpet
    flank = table([[(.1430, .705, .575), (.150, .60, .585), (.158, .40, .60), (.166, .185, .62)], [(.1450, .590, .500), (.152, .52, .500), (.160, .36, .50), (.168, .185, .50)], [(.1445, .505, .380), (.152, .46, .38), (.160, .33, .38), (.168, .185, .38)], [(.1440, .496, .20), (.151, .45, .20), (.158, .32, .20), (.166, .185, .20)], [(.1430, .494, -.10), (.149, .44, -.10), (.156, .32, -.10), (.164, .185, -.10)], [(.1410, .494, -.47), (.147, .44, -.47), (.154, .32, -.47), (.162, .185, -.47)]]); F1 = pad('fix', flank, 40, 14, TAN, (.5, .45, .1), r=.006, h=.004, sides=''); t = lin(.02, .98, 130); stitch('fix', *F1.at(t, np.full(130, .30)), off=TWO); sheet('fix', table([[(.150, .75, .57), (.158, .45, .585), (.166, .185, .60)], [(.150, .70, 1.05), (.158, .45, 1.05), (.166, .185, 1.05)]]), 3, 4, CLO, (.6, .4, .8))
    mirror('fix', k0)
    # deck: walnut on both sides of a black island
    cy = lambda z: np.interp(z, [-.10, .0, .15, .30, .40, .488], [.493, .493, .4965, .5045, .5165, .5475]); deck = lambda us, vs: np.stack([np.stack([.1165 * (1 - 2 * us), np.full(len(us), float(cr(cy(lin(-.10, .488, 24))[:, None], A([(z + .10) / .588]))[0, 0])), np.full(len(us), z)], 1) for z in .490 - .572 * vs], 1); pad('wood', deck, 16, 48, WOOD, (0, 3, -.5), r=.003, h=.002, uv=grainz)
    IS = .272; ip = frame((0, float(cy(IS)) + .0012, IS), (0, 1, -.082), Z); o = rounded(rect(.148, .270), .016, 6); turned('fix', o, [(-.0014, -.016), (0, .0010), (.0010, .0028), (.0026, .0032), (.0036, .0022)], ip, SAT, last=False, ang=50); turned('fix', inset(o, .0036), [(0, -.004), (0, .0014), (.0010, .0022)], ip, GLO); on_ = lambda x, y, c=.0022, sl=-.082: frame(ip(A([[x, y]]), c)[0], (0, 1, sl), Z)
    # the lever: a satin collar, a neck, a grip bound in leather with a sewn front, a cap of black glass
    g = on_(0, .070); turned('fix', rounded(rect(.052, .070), .020, 7), [(0, -.001), (0, .0016), (.0012, .0034), (.0036, .0040), (.0056, .0030), (.0062, -.002)], g, SAT, last=False, ang=50); turned('fix', rounded(rect(.0400, .0580), .016, 6), [(0, .0006)], g, DRK); o0 = ip(A([[0, .070]]), 0.)[0]; lean = A([0, 1, -.26]); secs = [(.004, .0085, .0100), (.022, .0080, .0095), (.026, .0145, .0190), (.030, .0165, .0225), (.050, .0175, .0250), (.066, .0172, .0265), (.076, .0165, .0255), (.0790, .0150, .0235)]; oc2 = oval(1., 1., 3.2, 36)
    ll = [o0 + lean * h + X * (oc2[:, :1] * w) + Z * (oc2[:, 1:] * d) for h, w, d in secs]; F = lambda n: [(i * 36 + j, i * 36 + (j + 1) % 36, (i + 1) * 36 + (j + 1) % 36, (i + 1) * 36 + j) for i in range(n - 1) for j in range(36)]; put('fix', np.concatenate(ll[:2]), F(2), SAT, 60, out=True); put('fix', np.concatenate(ll[1:]), F(7) + [tuple(range(36))[::-1], tuple(6 * 36 + j for j in range(36))], TAN, 50, out=True); g = frame(o0 + lean * .0790, (0, 1, -.26), Z); turned('fix', oc2 * A([.0148, .0232]), [(-.0008, -.0020), (-.0008, .0008), (.0004, .0020), (.0014, .0020)], g, SAT, ang=50); turned('fix', oc2 * A([.0128, .0212]), [(0, .0014), (.0006, .0026), (.003, .0032)], g, GLO); icon('fix', g, .0190, .0150, 'gate', .0034)
    for s in (-1, 1): st = A([o0 + lean * h + X * s * .0045 - Z * d for h, d in ((.030, .0224), (.040, .0238), (.052, .0252), (.064, .0264), (.074, .0258))]); stitch('fix', cr(st, lin(0, 1, 20)), np.broadcast_to(-Z, (20, 3)), pitch=.0056, l=.0042)
    # the big wheel of the drive programs with the starter in it
    g = on_(0, -.022); turned('fix', ring(.0300, 48), [(0, -.001), (0, .0008), (.0010, .0020), (.0030, .0020), (.0036, .0006)], g, SAT, last=False); knob('fix', g, .0262, .0150, SAT, 72); turned('fix', ring(.0200, 40), [(0, .0140), (.0006, .0152), (.0016, .0154)], g, GLO); icon('fix', g, .0270, .0170, 'start', .0157, ('icon', (.95, .94, .9, .5)))
    for s in (-1, 1): # keys in two files, a roller at the end of each
        for i, n_ in enumerate((('sport', 'esc', 'exhaust', 'nose') if s < 0 else ('hazard', 'cam', 'park', 'lock'))): g = on_(s * .0505, .104 - i * .0285, .0014); button('fix', rounded(rect(.0330, .0250), .003, 3), g, PLA, .0028, .002, .0010); icon('fix', g, .0175, .0115, n_, .0030)
        g = on_(s * .0505, -.0225, .0014); turned('fix', rounded(rect(.0250, .0380), .004, 3), [(0, 0), (.0004, .0014), (.0014, .0018), (.0026, .0006)], g, SAT, last=False); o1 = ip(A([[s * .0505, -.0225]]), .0002)[0]; star = A([(math.cos(q) * r_, math.sin(q) * r_) for q, r_ in ((2 * math.pi * i / 40, .0125 if i % 2 else .0118) for i in range(40))]); turned('fix', star, [(.001, -.0092), (0, -.0084), (0, .0084), (.001, .0092)], frame(o1 - Y * .0045, (1, 0, 0), Y), SAT, first=True, ang=30)
    for i, n_ in enumerate(('rear', 'mirror', 'voice', 'phone')): g = on_((i - 1.5) * .0315, -.0750, .0014); button('fix', rounded(rect(.0295, .0200), .003, 3), g, PLA, .0026, .002, .0010); icon('fix', g, .0160, .0105, n_, .0028)
    g = on_(0, -.1055, .0014); turned('fix', rounded(rect(.124, .0210), .004, 3), [(0, 0), (.0010, .0010), (.0030, .0004), (.0050, -.0030)], g, PLA)  # a rest for the wrist
    # cup holders under a sliding lid of walnut: its gap and its pull
    for z in (.128, -.074): sweep('fix', [(-.114, float(cy(z)) + .0004, z), (.114, float(cy(z)) + .0004, z)], A([(-.0012, -.002), (.0012, -.002), (.0012, .0002), (-.0012, .0002)]), DRK, Y)
    g = frame((0, float(cy(.095)) + .0004, .095), (0, 1, -.02), Z); turned('fix', rounded(rect(.060, .0085), .004, 4), [(0, -.001), (0, .0026), (.0010, .0036), (.0022, .0036)], g, SAT)
    # armrest: two lids that open to the sides
    for s in (-1, 1): AR = pad('fix', table([[(s * x, .492 + h + b, z) for x, h in ((.0008, .018), (.028, .0235), (.066, .0235), (.098, .017), (.1225, -.004), (.1235, -.040))] for z, b in ((-.086, -.004), (-.110, .001), (-.20, .003), (-.30, .003), (-.40, .000), (-.452, -.010))]), 26, 18, TAN, (0, 2, .2), r=.007, h=.007); hem('fix', AR, 'b', .010, .04, .96, n=50); t = lin(.04, .96, 50); stitch('fix', *AR.at(t, np.full(50, .70)), off=TWO); hem('fix', AR, 'l', .010, .05, .72, n=30)
    g = frame((0, .506, -.0835), (0, .3, 1), Y); turned('fix', rounded(rect(.034, .012), .005, 4), [(0, -.004), (0, .002), (.001, .003)], g, SAT)
    put('fix', [(-.123, .48, -.46), (.123, .48, -.46), (.15, .185, -.47), (-.15, .185, -.47)], [(0, 1, 2, 3)], LEA, to=(0, .4, -2)); put('fix', [(-.123, .48, -.0830), (.123, .48, -.0830), (.123, .507, -.0850), (-.123, .507, -.0850)], [(0, 1, 2, 3)], LEA, to=(0, .6, 2))

    # ================================================================ doors: dark leather under the window, the walnut goes on, saddle leather, an armrest to pull at
    k0, kw = mark('fix'), mark('wood'); Z0, Z1 = .5835, -.432; ZD = lin(Z0, Z1, 12); FT = lambda z: float(smooth(.30, .56, z)); BT = lambda z: float(smooth(-.05, -.43, z))
    def section(z): s = sill(z); x, y = s; return x, y
    def doorT(z): s = sill(z); x, y = s[0], s[1]; b = BT(z); return [(x - .006, y - .003, z), (x - .020, y + .003, z), (x - .040, y - .001, z), (x - .052, y - .016, z), (x - .049, y - .034, z), (x - .046, y - .040, z), (x - .046, y - .072, z), (x - .034, y - .116, z), (.722 - .020 * b, .610, z), (.728 - .020 * b, .530, z), (.730 - .022 * b, .430, z), (.728 - .024 * b, .330, z), (.712 - .022 * b, .238, z)]
    DT = table([doorT(z) for z in ZD]); cut = lambda a, b: (lambda us, vs: DT(us, a + (b - a) * vs)); D1 = pad('fix', cut(0, 4.6 / 12), 44, 14, LEA, (0, .8, .1), r=.006, h=.005, sides='tlr'); t = lin(.015, .985, 130); stitch('fix', *D1.at(t, np.full(130, .87)), off=TWO); sweep('fix', sill(lin(.80, -.42, 70)) + A([-.0055, .0060, 0]), ring(.0066, 7), RUB, Y)
    pad('wood', cut(4.55 / 12, 7.05 / 12), 44, 10, WOOD, (0, .7, .1), r=.004, h=.003, sides='tblr', uv=lambda P: np.stack([(P[..., 2] + .6) / 1.5, P[..., 1] / 1.5 + .2], -1)); e = DT(lin(.004, .996, 70), A([7.08 / 12]))[:, 0]; sweep('fix', e + A([-.0030, -.0010, 0]), soft(.0056, .0052, .0014, 2), SAT, X, ang=60); e2 = DT(lin(.004, .996, 60), A([6.05 / 12]))[:, 0]; sweep('fix', e2 + A([-.0026, 0, 0]), A([(-.0011, -.001), (-.0011, .0012), (.0011, .0012), (.0011, -.001)]), SAT, -X, ang=30)
    M1 = pad('fix', cut(7.05 / 12, 9.6 / 12), 44, 14, TAN, (0, .7, .1), r=.006, h=.005, sides='tlr', puff=.003); hem('fix', M1, 'b', .016, .02, .98, n=110); L1 = pad('fix', cut(9.6 / 12, 1), 44, 12, TAN, (0, .5, .1), r=.006, h=.004, sides='blr'); dz = lambda z: (Z0 - z) / (Z0 - Z1)
    def dx(y, z): P = DT(A([dz(z)]), lin(0, 1, 80))[0]; return float(np.interp(-y, -P[24:, 1], P[24:, 0]))
    # armrest: begins as a grip in front, broadens to the back
    ar = [(.395, .572, .010, .012), (.370, .572, .040, .022), (.310, .570, .066, .029), (.20, .566, .090, .032), (.05, .564, .106, .034), (-.12, .566, .108, .034), (-.30, .570, .098, .032), (-.424, .573, .086, .028)]; AM = pad('fix', table([[(dx(y + h * .6, z) + .006, y + h * .72, z), (dx(y, z) - w * .40, y + h * .98, z), (dx(y, z) - w * .80, y + h * .88, z), (dx(y, z) - w * .985, y + h * .35, z), (dx(y, z) - w * .97, y - h * .45, z), (dx(y, z) - w * .70, y - h * 1.15, z), (dx(y - h * 2.4, z) + .006, y - h * 2.0, z)] for z, y, w, h in ar]), 40, 22, TAN, (0, .85, .1), r=.012, h=.012, sides='l'); t = lin(.10, .985, 90); stitch('fix', *AM.at(t, np.full(90, .30))); 
    # window switches let into it, black with satin rims; a cup behind the grip
    p, n = AM.at(A([.36]), A([.135])); f2 = frame(p[0] + n[0] * .0012, n[0], Z); turned('fix', rounded(rect(.036, .124), .012, 5), [(-.0006, -.003), (0, .0008), (.0010, .0020), (.0024, .0022), (.0030, .0012)], f2, SAT, last=False, ang=50); turned('fix', rounded(rect(.0300, .1180), .0095, 5), [(0, -.001), (0, .0010), (.0008, .0016)], f2, GLO)
    for i, n_ in enumerate(('mirror', 'up', 'down', 'lock')): g = frame(f2(A([[0, .042 - i * .028]]), .0010)[0], n[0] + A([0, 0, -.25 if 0 < i < 3 else 0]), Z); button('fix', rounded(rect(.0225, .0215), .003, 3), g, SAT if 0 < i < 3 else PLA, .0046 if 0 < i < 3 else .0022, .003, .0012); icon('fix', g, .0125, .0085, n_, (.0046 if 0 < i < 3 else .0022) + .0002)
    # release: a satin blade in an oval dish
    y_, z_ = .652, .235; c = A([dx(y_, z_) - .0035, y_, z_]); f2 = frame(c, (-1, .10, 0), Y); turned('fix', oval(.066, .0235, 2.6, 48), [(-.0010, -.004), (0, .0016), (.0012, .0034), (.0032, .0036), (.0046, .0020)], f2, SAT, last=False, ang=50); turned('fix', oval(.0616, .0191, 2.6, 40), [(0, .0022), (.003, .0002), (.009, -.0030)], f2, PLA); d_ = f2(A([[1., 0]]))[0] - f2(A([[0., 0]]))[0]; sweep('fix', [f2(A([[.054, .001]]), .000)[0], f2(A([[.030, .002]]), .0075)[0], f2(A([[-.010, .001]]), .0105)[0], f2(A([[-.046, -.002]]), .0085)[0]], rounded(rect(.0045, .017), .0018, 2), CHR, Y, dense=16, ang=50)
    # loudspeaker in the foot of the door: a satin ring, a dish full of holes
    c = A([dx(.385, .425) - .002, .385, .425]); f2 = frame(c, (-1, .05, -.05), Y); turned('fix', ring(.078, 64), [(-.0010, -.006), (0, .0030), (.0014, .0052), (.0040, .0056), (.0060, .0040), (.0066, .0016)], f2, SAT, last=False, ang=50); turned('fix', ring(.0716, 48), [(0, .0018), (.012, .0034), (.034, .0052), (.060, .0060)], f2, GRAPH, ang=60)
    for r_, n_ in ((.0075, 6), (.0150, 12), (.0225, 18), (.0300, 24), (.0375, 30), (.0450, 36), (.0525, 42), (.0600, 48), (.0670, 52)):
        for i in range(n_): q = 2 * math.pi * (i + (n_ % 12 == 0) * .5) / n_; put('fix', f2(ring(.00235, 5) + A([math.cos(q) * r_, math.sin(q) * r_]), float(np.interp(r_, [0, .0116, .0376, .0596, .0716], [.0062, .0062, .0054, .0036, .0020])) + .0003), [(0, 1, 2, 3, 4)], DRK)
    # pocket: a lip of leather, dark behind it
    pk = lambda us, vs: (lambda z: np.stack([np.stack([np.array([dx(.33 + .075 * v, zz) for zz in z]) - .030 * np.sin(np.pi * np.clip(us, .0, 1)) ** .35 * (.45 + .55 * v) - .001, .285 + .100 * v - .010 * np.sin(np.pi * us), z], 1) for v in vs], 1))(.315 - .705 * us); PK = pad('fix', pk, 30, 8, LEA, (0, .6, 0), r=.006, h=.005); hem('fix', PK, 't', .010, .04, .96, n=80); e = pk(lin(.03, .97, 30), A([1.0]))[:, 0]; put('fix', np.stack([e + A([.002, -.003, 0]), A([(dx(.385, z) - .0015, .3835, z) for z in e[:, 2]])], 1), quads(30, 2), DRK, to=(.7, 3, 0))
    # lamp in the edge, front end of the door against the dash, the upright in the window
    sa = lambda us, vs: np.stack([np.stack([A([.7440, .7455, .612]) * (1 - u) + A([.6760, .9040, .562]) * u + A([-.0070 - .012 * math.sin(math.pi * v), .0, 0]) + A([0, 0, .034 * (.5 - v)]) for v in vs]) for u in us]); pad('top', sa, 16, 8, GLO, (0, .8, .2), r=.004, h=.003, sides='bt'); P_, N_, m_, c__, u__ = PARTS['top'][-1]; Q, M = P_[:, ::-1].copy(), N_[:, ::-1].copy(); Q[..., 0] *= -1; M[..., 0] *= -1; PARTS['top'].append((Q, M, m_, c__[:, ::-1], u__[:, ::-1]))
    # sill: a satin plate on carpet; the wall of the footwell; the wall behind the door
    sheet('fix', table([[(.728, .246, z), (.712, .252, z), (.660, .248, z), (.640, .215, z), (.632, .175, z)] for z in (.62, .3, .0, -.44)]), 8, 13, CLO, (.3, .8, .1), 50); f2 = frame((.684, .2520, .10), (.06, 1, 0), (-1, 0, 0)); turned('fix', rounded(rect(.52, .034), .006, 3), [(0, -.002), (.0006, .0014), (.002, .0018)], f2, SAT); turned('fix', rounded(rect(.46, .016), .004, 3), [(0, .0012), (.0006, .0004)], f2, RUB)
    skin = lambda us, vs: (lambda z: np.stack([sill(z) + A([-.004, -.006, 0]), np.stack([0 * z + .752, 0 * z + .62, z], 1), np.stack([0 * z + .748, 0 * z + .40, z], 1), np.stack([0 * z + .722, 0 * z + .16, z], 1)], 1))(1.05 - 1.60 * us); sheet('fix', skin, 24, 4, ('under', BLACK), (0, .5, .2), 80)  # nobody sees the paint from behind
    sheet('fix', table([[(.712, .70, z), (.716, .50, z), (.712, .34, z), (.690, .16, z)] for z in (1.04, .80, .585)]), 5, 8, CLO, (.3, .5, .5)); sheet('fix', table([[(.700, .815, -.425), (.704, .60, -.430), (.700, .40, -.430), (.690, .17, -.430)], [(.660, .82, -.60), (.66, .60, -.60), (.66, .40, -.60), (.65, .17, -.60)]]), 5, 8, LEA, (0, .6, .1))
    mirror('fix', k0); mirror('wood', kw)

    # ================================================================ floor, pedals, the place behind the seats
    fl = table([[(x, y, z) for z, y in ((-.52, .195), (.2, .192), (.66, .196), (.80, .225), (.89, .310), (.965, .440), (.985, .60), (.96, .75))] for x in (-.72, -.40, 0, .40, .72)]); sheet('fix', fl, 9, 26, CLO, (0, .6, .2))
    for s in (1, -1): q = rounded(A([(-.225, -.36), (.225, -.36), (.225, .26), (-.225, .26)]), .05, 6); f2 = frame((s * .405, .1955, .40), (0, 1, 0), Z); turned('fix', q, [(0, 0), (.0006, .009), (.003, .0115), (.007, .0115), (.0085, .009)], f2, LEA, last=False, ang=60); turned('fix', inset(q, .0084), [(0, .0095)], f2, CLO); q2 = inset(q, .0052); q2 = np.concatenate([q2, q2[:1]]); stitch('fix', f2(q2, .0117), np.broadcast_to(Y, (len(q2), 3)))
    def pedal(c, w, h, tilt, arm):
        f2 = frame(c, (0, math.sin(tilt), -math.cos(tilt)), Y); turned('fix', rounded(rect(w, h), .012, 4), [(0, -.006), (0, .000), (.0012, .0014), (.003, .0016)], f2, SAT, first=True); n = max(3, int(h / .0190))
        for i in range(n): f3 = frame(f2(A([[0, (i - (n - 1) / 2) * .0175]]), .0016)[0], (0, math.sin(tilt), -math.cos(tilt)), Y); turned('fix', rounded(rect(w - .020, .0075), .0036, 3), [(0, -.0002), (.0006, .0014), (.0016, .0016)], f3, RUB)
        sweep('fix', arm, soft(.010, .022, .003, 2), PLA, Z, dense=10)
    GAS, BRK = A([.245, .322, .848]), A([.350, .346, .826]); pedal(GAS, .052, .165, .42, [GAS + A([.0, .02, .010]), GAS + A([-.004, .10, .050]), GAS + A([-.006, .25, .070])]); pedal(BRK, .088, .062, .36, [BRK + A([0, .01, .008]), BRK + A([-.004, .12, .040]), BRK + A([-.010, .27, .060])]); pedal(A([.590, .290, .855]), .072, .175, .60, [A([.590, .26, .88]), A([.590, .23, .91])])
    # behind: a sloping quilted board, a carpeted shelf with rails and two straps to hold the bags
    wx = lambda z: byz(SB, z)[..., 0] - .040; ends = [(.17, -.470), (.34, -.485), (.52, -.560), (.640, -.640), (.700, -.720)]; slope_ = table([[(k_ * float(wx(z)), y, z) for y, z in ends] for k_ in (-1, -.5, 0, .5, 1)]); g_ = slope_(lin(0, 1, 7), lin(0, 1, 7)); lines = [(A([u, .02]), A([u, .98])) for u in lin(.07, .93, 13)]; pad('top', slope_, 76, 16, TAN, (0, 1, .2), r=.008, h=.006, f=quilt(lines, .007, .0040), sides='t')
    shelf = lambda us, vs: np.stack([np.stack([(1 - 2 * u) * wx(-.712 - .355 * vs), .7000 + .012 * vs + .165 * np.clip((vs - .72) / .28, 0, 1) ** 1.5, -.712 - .355 * vs], 1) for u in us]); sheet('top', shelf, 10, 22, ('cloth', (.270, .205, .165, 1)), (0, 3, 0)); put('top', [(-.52, .877, -1.067), (.52, .877, -1.067), (.50, .60, -1.069), (-.50, .60, -1.069)], [(0, 1, 2, 3)], CLO, to=(0, .8, -3))
    for x in (-.33, -.11, .11, .33): sweep('top', [(x, .7030, -.745), (x, .7086, -.955)], A([(-.004, -.001), (-.0032, .0040), (.0032, .0040), (.004, -.001)]), SAT, Y)
    for x in (-.22, .22): sweep('top', [(x, .690, -.700), (x, .7060, -.735), (x, .7090, -.88), (x, .7120, -.965)], soft(.030, .0032, .001, 1), LEA, Y, dense=14); f2 = frame((x, .7105, -.82), (0, 1, .03), Z); turned('top', rounded(rect(.042, .030), .004, 3), [(0, 0), (.0004, .0036), (.0014, .0044), (.0036, .0044), (.0044, .0030), (.0046, .001)], f2, CHR, last=False)
    put('fix', [(x, y, z) for x, y, z in ((-.70, .155, -.52), (.70, .155, -.52), (.70, .155, 1.02), (-.70, .155, 1.02))], [(0, 1, 2, 3)], ('under', BLACK), to=(0, -9, 0))

    # ================================================================ seats: broad and soft, fluted in the middle, a head cushion on two posts
    spine = A([(.385, .296), (.345, .322), (.240, .322), (.110, .300), (-.015, .280), (-.090, .292), (-.135, .345), (-.185, .440), (-.232, .545), (-.276, .650), (-.316, .745), (-.344, .812), (-.366, .842), (-.396, .846)]) # (z, y) of the middle from the front edge to the crown
    wide = A([.196, .206, .212, .216, .216, .214, .216, .222, .228, .230, .222, .200, .176, .160]); bol = A([.012, .026, .036, .042, .046, .052, .062, .066, .064, .056, .040, .020, .008, .002]); ins = A([.66, .66, .65, .65, .65, .64, .62, .61, .60, .60, .62, .66, .70, .72]) # half width, height of the bolsters, share of the middle
    def bones(vs): C = cr(np.c_[np.zeros(14), spine[:, 1], spine[:, 0]], vs); T = unit(np.gradient(C, axis=0)); N = unit(np.cross(T, X)); return C, np.where((N @ A([0, .5, .5]))[:, None] < 0, -N, N)
    def seat(a, b): # u over a..b of the width (-1..1), v along the spine
        def fn(us, vs):
            C, N = bones(vs); w, h, k = (cr(q[:, None], vs)[:, 0] for q in (wide, bol, ins)); P = []
            for u in us: s = a + (b - a) * u; m = abs(s); t = np.clip((m - k * .82) / (.93 - k * .82), 0, 1); lift = h * np.sin(t * math.pi / 2) ** 1.4; r = np.clip((m - .84) / .16, 0, 1); lift = lift - (h + .055) * (1 - np.sqrt(np.maximum(1 - r ** 2.2, 0))) + .008 * (m / k).clip(0, 1) ** 2 - .004; P.append(C + X * (s * w * (1 - .03 * r))[:, None] + N * lift[:, None])
            return np.stack(P)
        return fn
    k0 = mark('seats'); up = A([0, 2., 1.5]); TT = lambda a, b, c, d: (lambda us, vs: seat(a, b)(us, c + (d - c) * vs)); flutes = [(A([u, .035]), A([u, .965])) for u in lin(.125, .875, 7)]
    CU = pad('seats', TT(-.56, .56, .0, .415), 58, 24, TAN, (0, 3, .3), r=.010, h=.009, puff=.006, f=quilt(flutes, .0060, .0050)); BK = pad('seats', TT(-.54, .54, .425, .84), 58, 26, TAN, (0, 1.5, 2), r=.010, h=.009, puff=.007, f=quilt(flutes, .0060, .0050))
    under_ = lambda us, vs: seat(-.80, .80)(us, .01 + .97 * vs) - bones(.01 + .97 * vs)[1][None] * .011; sheet('seats', under_, 14, 40, LEA, (0, 1.6, 1.8)) # (what one sees between the cushions)
    pad('seats', TT(-.56, .56, .848, 1.0), 14, 10, TAN, (0, 3, .6), r=.010, h=.009, puff=.004)
    for s in (-1, 1):
        pp = lambda lo, hi, a=s: TT(a * .575, a * .815, lo, hi); a = pad('seats', pp(.0, .425), 9, 30, TAN, (0, 3, .3), r=.008, h=.007, puff=.002); b = pad('seats', pp(.432, 1.0), 9, 36, TAN, (0, 1.6, 2), r=.008, h=.007, puff=.002); e = TT(s * .567, s * .567, 0, 1)(A([0.]), lin(.004, .985, 90))[0]; C, N = bones(lin(.004, .985, 90)); sweep('seats', e + N * .0016, ring(.0034, 7), LEA, up)
        for q in (a, b): stitch('seats', *q.at(np.full(70, .90), lin(.02, .98, 70)))
        c = pad('seats', TT(s * .825, s * 1.0, .0, 1.0), 9, 54, LEA, (s * 1.0, 2.2, 1.6), r=.006, h=.005); e = seat(s * .820, s * .820)(A([0.]), lin(.004, .99, 90))[0]; sweep('seats', e, ring(.0030, 6), LEA, up)
    def shell(us, vs): F = seat(-1, 1)(us, vs); C, N = bones(vs); th = np.interp(vs, [0, .25, .42, .5, .75, .92, 1], [.060, .070, .120, .110, .085, .060, .030]); s = np.abs(us * 2 - 1); return C[None] + X * ((us * 2 - 1)[:, None] * cr(wide[:, None], vs)[None, :, 0] * .985)[..., None] - N[None] * (th[None] * np.sqrt(np.maximum(1 - s[:, None] ** 5, 0)) + .030)[..., None]
    sheet('seats', shell, 18, 34, LEA, (0, -.6, -.8))
    # its foot: a skirt with the switches, satin rails
    for s in (-1, 1): sheet('seats', table([[(s * .192, .292, z), (s * .200, .262, z), (s * .196, .225, z), (s * .188, .205, z)] for z in (.355, .20, .0, -.14)]), 8, 8, PLA, (s * 2, .3, 0)); sweep('seats', [(s * .165, .206, .40), (s * .165, .206, -.30)], soft(.030, .012, .003, 2), SAT, Y)
    put('seats', [(-.190, .290, .352), (.190, .290, .352), (.186, .205, .342), (-.186, .205, .342)], [(0, 1, 2, 3)], PLA, to=(0, .25, 3)); f2 = frame((.2035, .252, .16), (1, 0, 0), Y); turned('seats', rounded(rect(.112, .024), .010, 4), [(0, -.004), (0, .002), (.001, .003)], f2, GLO); 
    for x, w in ((-.020, .050), (.034, .018)): button('seats', rounded(rect(w, .010), .004, 3), frame(f2(A([[x, 0]]), .003)[0], (1, 0, 0), Y), SAT, .005, .002, .0012)
    # head cushion
    hc = A([0, .930, -.4180]); hn = unit(A([0, .16, 1.])); hf = frame(hc, hn, Y); ho = oval(.128, .078, 3.2, 44); L_ = [(.045, -.044), (.018, -.042), (.004, -.030), (0, -.010), (.0005, .010), (.0060, .026), (.016, .0345), (.030, .0392), (.048, .0415), (.068, .0420)]; put('seats', np.concatenate([hf(ho * A([1 - q / .128, 1 - q / .078]), c) for q, c in L_]), [(i * 44 + j, i * 44 + (j + 1) % 44, (i + 1) * 44 + (j + 1) % 44, (i + 1) * 44 + j) for i in range(9) for j in range(44)] + [tuple(range(44))[::-1], tuple(9 * 44 + j for j in range(44))], TAN, 80); q = inset(ho, .0135); q = np.concatenate([q, q[:1]]); stitch('seats', hf(q, .0336), np.broadcast_to(hn, (len(q), 3)), m=STI)
    for s in (-1, 1): sweep('seats', [(s * .052, .865, -.4150), (s * .052, .800, -.3950)], ring(.0058, 12), CHR, Z); turned('seats', ring(.012, 16), [(0, -.004), (0, .002), (.0015, .0035)], frame((s * .052, .8475, -.4090), (0, 1, -.1), Z), PLA)
    # belt: webbing from the post over the shoulder of the seat down to the floor, its tongue; the lock beside the tunnel
    def web(path, nrm, w=.046):
        path = cr(path, lin(0, 1, 40)); L = cum(path); T = unit(np.gradient(path, axis=0)); n = unit(cr(nrm, lin(0, 1, 40))); s = np.cross(T, n) * w / 2; V = np.stack([path - s, path + s], 1).reshape(-1, 3); F = quads(40, 2)
        for sg in (1, -1): put('seats', V + np.repeat(n, 2, 0) * .0007 * sg, F if sg > 0 else [f[::-1] for f in F], ('cloth', (.16, .12, .095, 1)), 80, uv=lambda P: (lambda i: np.stack([(i % 2) * .98 + .01, L[i // 2] / 2 + .002], -1))(np.argmin(np.linalg.norm(P[..., None, :] - (V + np.repeat(n, 2, 0) * .0007 * sg), axis=-1), -1)))
    web([(.232, .985, -.452), (.248, .90, -.444), (.272, .72, -.432), (.280, .50, -.424), (.276, .32, -.420), (.270, .20, -.418)], A([(-1, .2, .2), (-1, .1, .3), (-1, .1, .5), (-1, .1, .6), (-1, .1, .6), (-1, .1, .6)], float)); f2 = frame((.2730, .640, -.4290), (-1, .1, .3), Y); turned('seats', rounded(rect(.054, .034), .006, 3), [(0, -.004), (.001, .002), (.003, .003)], f2, CHR)
    f2 = frame((-.205, .345, -.030), (-.1, 1, .3), Z); turned('seats', rounded(rect(.026, .056), .005, 3), [(0, -.10), (0, .010), (.0015, .013), (.003, .0135)], f2, PLA); turned('seats', rounded(rect(.017, .020), .003, 2), [(0, .0135), (.0006, .016), (.002, .0165)], f2, ('gen', (.62, .03, .025, .4)))
    one = PARTS['seats'][k0:]; PARTS['seats'] = [] # (built round x = 0: the lock is on the side of the tunnel)
    for P, N, m, C, U in one: PARTS['seats'].append((P + A([.363, 0, 0], np.float32), N, m, C, U)); Q, M = P[:, ::-1].copy(), N[:, ::-1].copy(); Q[..., 0] *= -1; M[..., 0] *= -1; PARTS['seats'].append((Q + A([-.363, 0, 0], np.float32), M, m, C[:, ::-1], U[:, ::-1]))

    # ================================================================ wheel, in its own frame: x to the left, y up, z away from the driver. A thin round rim, three spokes of satin metal
    R0 = .1760; RA, RB = .0146, .0166; n = 168; d = math.pi / 180; rimat = lambda a: np.stack([np.cos(a) * R0, np.sin(a) * R0, np.zeros_like(a)], -1)
    def rim(a0, a1, m, grow=0., grip=0., inner=None):
        a = lin(a0, a1, max(4, int(abs(a1 - a0) * n / 6.2832) + 1)); P = rimat(a); o = unit(P); s = lin(0, 2 * math.pi, 23)[:-1]; V = [] # an oval, flatter where the palms lie, a ridge for the thumbs
        for p, e, q in zip(P, o, a): th = np.exp(-((abs(math.sin(q)) - .34) / .16) ** 2) * grip * (math.sin(q) > 0); V.append([p + e * (math.cos(t) * (RA + grow) + (0 if math.cos(t) > 0 else -th * .0032 * abs(math.cos(t)))) + Z * (math.sin(t) * (RB + grow) - th * .0030 * max(0, -math.sin(t))) for t in s])
        V = A(V); k = 22; put('wheel', V.reshape(-1, 3), [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(a) - 1) for j in range(k)] + [tuple(range(k)), tuple((len(a) - 1) * k + j for j in range(k))], m, 60, out=True)
    J = (28, 152, 208, 332); rim(28 * d, 152 * d, LEA); rim(152 * d, 208 * d, LEA, .0003, 1); rim(208 * d, 332 * d, LEA); rim(-28 * d, 28 * d, LEA, .0003, 1)
    for q in J: P = rimat(A([q * d]))[0]; o = unit(P); T = np.cross(Z, o); s = lin(0, 2 * math.pi, 25)[:-1]; put('wheel', [P + T * e + (o * math.cos(t) * (RA + r) + Z * math.sin(t) * (RB + r)) for e, r in ((-.0010, .0001), (-.0006, .0007), (.0006, .0007), (.0010, .0001)) for t in s], [(i * 24 + j, i * 24 + (j + 1) % 24, (i + 1) * 24 + (j + 1) % 24, (i + 1) * 24 + j) for i in range(3) for j in range(24)], DRK, 60, out=True) # the joints
    a = lin(0, 2 * math.pi, 200); P = rimat(a); o = unit(P); stitch('wheel', P - o * (RA + .0004), -o, off=(-.0021, .0021), pitch=.0056, l=.0044, w=.0007, h=.0011) # sewn along its inner side
    # hub: round, padded in saddle leather, a satin ring about it
    fr = frame((0, 0, .004), (0, 0, -1), Y); turned('wheel', ring(.0600, 64), [(.006, -.036), (.0010, -.016), (0, .004)], fr, LEA, last=False, ang=60); turned('wheel', ring(.0600, 72), [(0, .003), (.0002, .0070), (.0012, .0088), (.0030, .0090), (.0042, .0078), (.0046, .0050)], fr, SAT, last=False, ang=50); turned('wheel', ring(.0555, 64), [(0, .0040), (.0004, .0086), (.0024, .0124), (.0060, .0148), (.0130, .0166), (.0250, .0178), (.0400, .0182)], fr, TAN, ang=80); q = ring(.0478, 90); q = np.concatenate([q, q[:1]]); stitch('wheel', fr(q, .01535), np.broadcast_to(-Z, (91, 3)), pitch=.0058)
    # sign of the maker: a bird of three strokes over a line of water, satin
    f2 = frame(fr(A([[0, .002]]), .0176)[0], (0, 0, -1), Y)
    for s in (-1, 1):
        for w in ([(0, -.0010), (.0070, .0042), (.0170, .0062), (.0275, .0050)], [(0, -.0040), (.0070, .0002), (.0150, .0014), (.0215, .0004)]): sweep('wheel', f2(A(w) * A([s, 1]), .0010), rounded(rect(.0021, .0013), .0004, 1), CHR, -Z, size=lin(1.25, .55, 14), dense=14, ang=50)
    sweep('wheel', f2(A([(-.0095, -.0082), (-.0045, -.0074), (0, -.0082), (.0045, -.0090), (.0095, -.0082)]), .0009), rounded(rect(.0014, .0011), .0003, 1), CHR, -Z, dense=16, ang=50)
    # spokes: at nine and three a frame of metal round black keys; below two thin blades with air between them
    for s in (-1, 1):
        pod = A([(.0560, .0220), (.0900, .0205), (.1300, .0130), (.1480, .0070), (.1480, -.0120), (.1300, -.0190), (.0900, -.0260), (.0540, -.0290)]) * A([-s, 1]); pod = pod if .5 * np.sum(pod[:, 0] * np.roll(pod[:, 1], -1) - np.roll(pod[:, 0], -1) * pod[:, 1]) > 0 else pod[::-1]; pod = rounded(pod, .006, 4); f2 = frame((0, 0, .0045), (0, 0, -1), Y); turned('wheel', pod, [(.004, -.0110), (.0006, -.0085), (0, -.004), (0, .0018), (.0010, .0032), (.0030, .0034), (.0042, .0020)], f2, SAT, ang=50, last=False, first=True); turned('wheel', inset(pod, .0042), [(0, .0006), (0, .0018), (.0008, .0024)], f2, GLO); at_ = lambda x, y, c=.0022: (lambda p, e=0.: f2(np.asarray(p) + A([-s * x, y]), c + np.asarray(e)))
        sweep('wheel', [(s * .140, -.0025, .0060), (s * .150, -.0025, .0050), (s * .164, -.0025, .0020)], rounded(rect(.0205, .0095), .003, 3), SAT, Z, dense=6, ang=50)
        for (x, y, w, h, n_) in ((.0785, .0105, .0230, .0150, 'phone' if s > 0 else 'menu'), (.1045, .0068, .0230, .0140, 'voice' if s > 0 else 'ok'), (.0785, -.0170, .0230, .0140, 'light' if s > 0 else 'minus'), (.1045, -.0150, .0230, .0130, 'lamp' if s > 0 else 'plus')): g = at_(x, y); button('wheel', rounded(rect(w, h), .003, 3), g, PLA, .0018, .0, .0008); icon('wheel', g, .0125, .0084, n_, .0020)
        star = A([(math.cos(q) * r_, math.sin(q) * r_) for q, r_ in ((2 * math.pi * i / 36, .0088 if i % 2 else .0081) for i in range(36))]); turned('wheel', star, [(.0008, -.0060), (0, -.0052), (0, .0052), (.0008, .0060)], frame((s * .1255, -.0025, .0060), (1, 0, 0), Y), SAT, first=True, ang=30)
        sweep('wheel', [(s * .0230, -.0520, .0100), (s * .0215, -.0900, .0090), (s * .0195, -.1300, .0060), (s * .0190, -.1660, .0010)], rounded(rect(.0150, .0090), .0030, 3), SAT, Z, dense=18, ang=50)
    turned('wheel', rounded(A([(-.0125, -.1520), (.0125, -.1520), (.0125, -.1300), (-.0125, -.1300)]), .003, 2), [(0, -.004), (0, .001), (.001, .002)], frame((0, 0, .0040), (0, 0, -1), Y), SAT, first=True)
    # paddles: leaves of satin metal with leather behind, they stand on the column
    c_, s_ = math.cos(TILT), math.sin(TILT); tilt = A([[1, 0, 0], [0, c_, -s_], [0, s_, c_]])
    for s, name in ((1, 'padL'), (-1, 'padR')):
        o = A([(.070, .004), (.104, -.004), (.128, -.006), (.1410, .006), (.1450, .040), (.1410, .076), (.1310, .100), (.1200, .104), (.1130, .092), (.1100, .060), (.096, .034), (.070, .028)]) * A([-s, 1]); o = rounded(o if .5 * np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]) > 0 else o[::-1], .008, 4); f2 = frame((0, 0, .047), (0, 0, -1), Y); bend = lambda q: .14 * np.clip(np.abs(q[:, 0]) - .10, 0, 1); turned(name, o, [(.0012, -.0020), (0, -.0008), (0, .0006), (.0010, .0018), (.0020, .0020)], f2, GRAPH, first=True, dc=bend, ang=50); f3 = frame((s * .1280, .074, .0410), (0, 0, -1), Y); icon(name, f3, .0130, .0100, 'plus' if s < 0 else 'minus', 0, ('icon', (.75, .74, .72, .5)))
        sweep(name, [(s * .082, .016, .047), (s * .062, 0, .053), (s * .030, 0, .058)], soft(.020, .010, .003, 2), PLA, Z, ang=50); PARTS[name] = [((P.astype(float) @ tilt.T + WHEEL).astype(np.float32), (N @ tilt.T).astype(np.float32), m, C, U) for P, N, m, C, U in PARTS[name]]

    # ================================================================ inner mirror (drawn at .78 of this size): an oval in leather with a thin satin rim
    f2 = frame((0, 0, 0), (0, 0, -1), Y); o = oval(.150, .040, 3.2, 72); turned('mirror', o, [(.030, -.034), (.010, -.027), (.0010, -.012), (0, .0004)], f2, LEA, first=True, ang=60, last=False); turned('mirror', o, [(0, .0004), (.0004, .0030), (.0016, .0040), (.0030, .0036), (.0034, .0026)], f2, SAT, last=False, ang=50); turned('mirror', o, [(.0034, .0028)], f2, ('mirror', BLACK)); sweep('mirror', [(0, .004, .026), (0, .024, .040), (0, .046, .050)], soft(.034, .024, .008, 3), PLA, Z, dense=10)
    order = 'P N mat C U'.split(); out = {}
    for k, L in PARTS.items():
        if L: out[k + '.P'], out[k + '.N'], out[k + '.C'], out[k + '.U'] = (np.concatenate([q[i] for q in L]) for i in (0, 1, 3, 4)); out[k + '.m'] = np.concatenate([np.full(len(q[0]), q[2]) for q in L]).astype('U10'); print(k, len(out[k + '.P']), {str(m): int((out[k + '.m'] == m).sum()) for m in np.unique(out[k + '.m'])})
    np.savez(TMP, **out)

def pack():
    sys.path.insert(0, os.path.join(HERE, '..')); import kit as K
    D = np.load(TMP); S = {}
    for k in sorted({f.split('.')[0] for f in D.files}): s = K.soup(D[k + '.P'], D[k + '.N'], np.array([K.M[m] for m in D[k + '.m']]), uv=D[k + '.U']); s['col'] = D[k + '.C'].astype(np.float32); S[k] = K.clean(s)
    c, s_ = np.cos(TILT), np.sin(TILT); T = np.array([[1, 0, 0], [0, c, -s_], [0, s_, c]]); room = ('fix', 'top', 'seats', 'wood', 'padL', 'padR'); own = ('needle', 'hour', 'minute')
    sh = K.Shade(np.concatenate([S[k]['P'] for k in ('fix', 'top', 'seats', 'wood')]), ground=False, rays=48)
    for k in room: S[k] = K.shaded(S[k], sh, .16)
    ws = K.Shade(S['wheel']['P'], ground=False, rays=48); S['wheel'] = K.shaded(S['wheel'], ws, .05); S['mirror'] = K.shaded(S['mirror'], ws, .02)
    for k in ('fix', 'top', 'seats', 'wood', 'roof', 'wheel'): n = len(S[k]['P']); S[k] = K.simplify(S[k], .00024 if k != 'wheel' else .00009); print(k, n, '->', len(S[k]['P']))
    G = [set(range(len(K.MATS))) - K.GLASS, K.GLASS]; out = {}; off = lambda s: K.moved(s, np.eye(3), -AT)
    for k in room + ('roof',): out[k] = K.pack(off(S[k]), 1.2, None, groups=G)
    for k in ('wheel', 'mirror'): out[k] = K.pack(S[k], .3, None, groups=G)
    for k in own: out[k] = K.pack(S[k], .3, None, groups=G)
    fine = lambda s: K.take(s, ~np.isin(s['mat'], [K.M['stitch'], K.M['icon'], K.M['rubber']])); far = K.join([fine(off(S[k])) for k in room])
    b, e = K.budget(K.crumbs(far, .06), 7600, 0, .002, hi=.03, f=K.coarse); out['lo'] = K.pack(b, 1.2, None, groups=G); b, e2 = K.budget(K.crumbs(fine(S['wheel']), .03), 1300, 0, .001, hi=.01, f=K.coarse); out['wheello'] = K.pack(b, .3, None, groups=G); print('lo', e, e2)
    for a, m in out.values(): a['n'] = np.clip(np.round(a['n'] / 128.) * 128, -32767, 32767).astype(np.int16) # half a degree is enough, and packs far smaller
    cab = lambda p: [round(float(v), 4) for v in np.array(p) - AT]; fr = lambda x, y, z: cab(T @ np.array([x, y, z]) + WHEEL); unit = lambda v: v / np.linalg.norm(v); up = lambda n: unit(np.array([0, 1., 0]) - n * n[1]); n1, n2 = unit(CN), unit(SN); right = np.array([-1., 0, 0])
    dials = [dict(at=cab(CL + right * s * DIAL), n=n1.round(5).tolist(), up=up(n1).round(5).tolist()) for s in (-1, 1)] + [dict(at=cab(SO + right * CLOCK[0] + up(n2) * CLOCK[1]), n=n2.round(5).tolist(), up=up(n2).round(5).tolist())]
    K.save(K.OUT + '/cabin_brisa.binz', out, dict(tinted=1, wheel=cab(WHEEL), tilt=TILT, eye=cab(EYE), screen=dict(w=.32, h=.1143), mirror=[0, .04, 0], dials=dials, horn=fr(0, 0, -.014), paddle=[-.130, .040, .050], selector=cab((0, .588, .318)), radio=cab((-.1125, .657, .512)), gas=cab((.245, .322, .848)), brake=cab((.350, .346, .826))))
    print('near', sum(len(S[k]['P']) for k in S))
def veneer(src): # the scanned walnut (docs/biscayne/credits/cabin_brisa.md) as one grey picture: the colour is the shader's
    from PIL import Image, ImageOps; im = ImageOps.autocontrast(Image.open(src).convert('L').resize((1024, 1024), Image.LANCZOS), cutoff=.3); im.save(ROOT + '/public/biscayne/cars/cabin_brisa_wood.webp', quality=72, method=6)

if bpy is not None: build()
elif '--wood' in sys.argv: veneer(sys.argv[-1])
else:
    import subprocess; r = subprocess.run(['blender', '-b', '--factory-startup', '--python-exit-code', '3', '--python', os.path.abspath(__file__)], capture_output=True, text=True); print('\n'.join(l for l in r.stdout.splitlines() if not l.startswith(('Blender', 'Read', '\n')))[-5000:])
    if r.returncode: print(r.stderr[-4000:]); sys.exit(1)
    pack()
