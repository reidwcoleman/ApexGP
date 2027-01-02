"""The cabin of the Fulgor V12, built from nothing in Blender round the car's own body.   -> public/biscayne/cars/cabin_fulgor.binz
    heavy.sh blender <cars venv>/python cabins/fulgor.py [--look /abs/prefix] [cam ...]      (starts Blender itself, then packs)
Metres in the car's frame: x to the driver's left, y up, z ahead, 0 = middle of the car on the road. The file holds x, y, z less AT (see `fit.at`).
Everything that touches the skin hangs on the outlines of the panes (WS, SIDE), which were measured in fulgor_hi.binz: a new body wants new numbers there.
Parts: fix (dash, console, doors, floor), top (pillars, roof: the first person lifts it with the body's own roof, see `extra`), seats, wheel, mirror, strip (screen before the passenger), padL, padR (paddles)"""
import sys, os, json, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..')); TMP = ROOT + '/assets-src/biscayne/cars/cabin_fulgor.npz'
AT = np.array([0, -.06, .33]); EYE = (.370, .970, -.110); WHEEL = np.array([.370, .738, .405]); TILT = .36
try: import bpy, bmesh
except ImportError: bpy = None

def build():
    A = np.array; X, Y, Z = np.eye(3); bpy.ops.wm.read_factory_settings(use_empty=True); PARTS = {}
    lin = np.linspace; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
    # ---- what things are made of: material, colour (sRGB, a > .5: this colour and not the car's trim)
    BLACK, SOFT, ORANGE, THREAD, SUEDE, GREY = (.262, .257, .253, 1), (.115, .113, .112, 1), (.76, .262, .050, 1), (.93, .36, .08, 1), (.335, .332, .336, 1), (.27, .27, .28, 1)
    LEA, ORA, SUE, CAR, SAT, GLO, PLA, DRK, STI, RUB, CLO = ('leather', BLACK), ('leather', ORANGE), ('suede', SUEDE), ('carbon', BLACK), ('satin', GREY), ('gloss', BLACK), ('plastic', BLACK), ('gen', (.045, .045, .047, .85)), ('stitch', THREAD), ('rubber', BLACK), ('cloth', (.10, .10, .102, 1))
    GRAPH, REDM, WHITE = ('genm', (.36, .36, .37, .34)), ('gen', (.70, .045, .035, .30)), ('gen', (.78, .78, .76, .5)); RIM = ('caliper', ORANGE)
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
    def pad(part, fn, nu, nv, m, to, r=.010, h=.006, puff=0., f=None, sides='lrbt', at=None):
        """a covered panel: the sheet fn(us, vs), its edges rolled down by h over a width r (sides: which), swelling by puff, f(u, v, P) = more height. -> On"""
        S = fn(lin(0, 1, 9), lin(0, 1, 9)); Lu, Lv = cum(S[:, 4])[-1], cum(S[4])[-1]; roll = A([0, .12, .35, .65, 1.])
        def line(n, L, a, b): e = roll * min(.45, r / L); q = lin(e[-1] if a else 0, 1 - e[-1] if b else 1, n); return np.concatenate([e[:-1] if a else [], q, (1 - e[:-1])[::-1] if b else []])
        us, vs = line(nu, Lu, 'l' in sides, 'r' in sides) if at is None else at, line(nv, Lv, 'b' in sides, 't' in sides); P = fn(us, vs); n = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)))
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
    def stitch(part, P, N, off=(0,), pitch=.0072, l=.0048, w=.00068, h=.0009, m=STI):
        """a row of thread along a line on a sheet: each stitch dips into the leather at both ends"""
        P, N = np.asarray(P, float), np.asarray(N, float); L = cum(P); n = int(L[-1] / pitch)
        if n < 1: return
        s = (np.arange(n) + .5) * L[-1] / n; V, F = [], []; at = lambda q, Q: np.stack([np.interp(q, L, Q[:, i]) for i in range(3)], 1)
        a, b, nn = at(s - l / 2, P), at(s + l / 2, P), unit(at(s, N)); t = unit(b - a); sd = np.cross(t, nn)
        if part in ('fix', 'seats'): # these are thousands: the file holds one marked triangle for each (start, end, up), the game makes the thread (`sew` in cabins/fulgor.ts)
            for o in off: c = sd * o; put(part, np.stack([a + c, b + c, (a + b) / 2 + c + nn * .002], 1), [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(n)], m, 180, uv=lambda P: np.broadcast_to(A([[0., 0], [.25, 0], [.5, 0]]), (len(P), 3, 2)))
            return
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
    EY = A([.37, .95, -.05]); IN = A([0, .72, .1])

    # ---- the car's openings (left half; measured)
    WS = A([(.802, .781, 1.257), (.795, .791, 1.236), (.782, .808, 1.2), (.766, .829, 1.151), (.741, .87, 1.068), (.713, .911, .971), (.679, .953, .852), (.641, .996, .721), (.613, 1.024, .613), (.586, 1.053, .505)])          # side of the windscreen, from its foot up
    WT = A([(.586, 1.053, .505), (.51, 1.056, .512), (.434, 1.06, .519), (.353, 1.063, .526), (.256, 1.067, .534), (.135, 1.07, .541), (0, 1.071, .545)])                                                                       # its upper edge to the middle
    WB = A([(0, .774, 1.348), (.194, .773, 1.345), (.372, .773, 1.336), (.518, .776, 1.319), (.633, .779, 1.298), (.715, .781, 1.279), (.767, .782, 1.267), (.80, .781, 1.257)])                                                  # its foot
    ST = A([(.878, .797, 1.157), (.844, .828, 1.086), (.811, .859, 1.015), (.778, .89, .941), (.745, .923, .845), (.713, .958, .713), (.685, .989, .578), (.664, 1.007, .471), (.65, 1.017, .393), (.641, 1.024, .333), (.635, 1.032, .261), (.63, 1.041, .153), (.627, 1.048, .03), (.627, 1.048, -.084), (.629, 1.046, -.176), (.631, 1.041, -.299)])  # side window, upper edge from the front back
    SB = A([(.767, .869, -.33), (.786, .851, -.173), (.796, .841, -.087), (.808, .83, .01), (.82, .818, .117), (.84, .798, .288), (.848, .79, .359), (.858, .779, .455), (.869, .766, .568), (.881, .754, .679), (.89, .745, .766), (.894, .744, .817), (.897, .75, .863), (.9, .762, .933), (.9, .775, 1.014), (.891, .787, 1.089), (.878, .797, 1.157)])  # its lower edge from the back forward
    byz = lambda C, z: np.stack([np.interp(z, C[np.argsort(C[:, 2]), 2], C[np.argsort(C[:, 2]), i]) for i in range(3)], -1); sill = lambda z: byz(SB, np.asarray(z, float)); rail = lambda z: byz(ST, np.asarray(z, float))
    roofy = lambda z: np.interp(z, [-.9, -.6, -.3, 0, .3, .52], [1.082, 1.103, 1.110, 1.114, 1.095, 1.072])

    # ================================================================ top: pillars and roof, suede
    k0 = mark('top')
    def pillar(us, vs): # u from the foot up, v from the windscreen to the side window
        a = cr(np.concatenate([WS, A([(.5745, 1.0665, .455)])]), us); b = rail(np.interp(us, [0, .12, 1], [1.150, 1.05, .372])); a = a + A([-.013, .000, 0]) + A([0, -.0045, -.003]); b = b + A([.0062, -.0078, 0]) + A([-.0042, -.0025, 0]); m = (a + b) / 2; i = unit(IN + A([0, 0, 0]) * 0 - m * A([1, 1, 0]) + A([0, 0, -.15])); d = np.linalg.norm(b - a, axis=1)[:, None]; P = []
        for v in vs: s = math.sin(math.pi * v); P.append(a * (1 - v) + b * v + i * (s ** .62) * np.minimum(.030, .30 * d + .006) * (1 - .72 * smooth(.80, 1, us))[:, None])
        return np.stack(P, 1)
    S = pad('top', pillar, 40, 9, SUE, (0, .6, -.2), r=.004, h=.0015, sides='bt')
    sweep('top', cr(WS, lin(0, 1, 30)) + A([-.0125, -.0050, -.002]), ring(.0050, 6), RUB, X); sweep('top', np.concatenate([rail(lin(1.15, -.285, 40)) + A([.003, -.0095, 0]), A([(.631, 1.041, -.299), (.671, .998, -.307), (.707, .955, -.315), (.739, .912, -.322), (.767, .869, -.33)]) + A([-.0050, -.0040, .000])]), ring(.0088, 7), RUB, X)
    # roof: from the rail over the door to the middle, from the windscreen to the wall behind the seats
    def roof(us, vs):
        zf = np.interp(us, [0, .12, 1], [.400, .512, .558]); P = np.zeros((len(us), len(vs), 3))
        for j, v in enumerate(vs):
            z = zf + (-.640 - zf) * v; R = rail(np.clip(z[0], -.299, 9)); x0, y0 = R[0] + .0015, R[1] - .010; back = smooth(-.30, -.64, z[0]); x0 -= .030 * back; y0 -= .010 * back; top = roofy(z) - .024; x = x0 * (1 - us) ** 1.0; t = np.clip(us / .30, 0, 1); y = y0 + (top - .004 - y0) * np.sin(t * math.pi / 2) ** .85 + .006 * us; front = np.interp(x, WT[::-1, 0], WT[::-1, 1]) - .0045; w = smooth(.10, 0, v); y = np.where(us > .12, y * (1 - w) + np.minimum(front, y + .02) * w, y); c = smooth(.13, 0, v); y = np.where(us <= .12, y * (1 - c) + (y0 + (float(np.interp(x0 * .88, WT[::-1, 0], WT[::-1, 1])) - .0045 - y0) * us / .12) * c, y); P[:, j] = np.stack([x, y, z], 1)
        return P
    pad('top', roof, 22, 26, SUE, (0, .5, 0), r=.004, h=.001, sides='b')
    # a rubber lip where the lining meets the glass
    q = cr(WT, lin(0, 1, 24)); sweep('top', q + A([0, -.0085, .006]), ring(.0052, 6), RUB, Y, caps=False)
    # sun visor: a thin padded board let into the roof, its edge stitched
    fv = lambda us, vs: np.stack([np.stack([.560 - .400 * us, np.interp(us, [0, 1], [1.0405, 1.0455]) + (.0115 - .003 * us) * v, .478 - .125 * v + .022 * us], 1) for v in vs], 1); S = pad('top', fv, 12, 8, SUE, (.3, .5, .3), r=.012, h=.008, puff=.002); hem('top', S, 't', .010, n=30, m=('stitch', (.30, .29, .28, 1))); hem('top', S, 'b', .008, n=30, m=('stitch', (.30, .29, .28, 1)))
    # quarter panel behind the window and the side of the wall
    def quarter(us, vs): # u forward to back, v from the roof down to the belt
        P = []
        for v in vs: a = A([.6285 + (.7650 - .6285) * v ** .9, 1.0335 + (.868 - 1.0335) * v, -.290 - .034 * v]); b = A([.590 + (.712 - .590) * v, 1.052 + (.862 - 1.052) * v, -.642]); P.append(np.stack([a * (1 - u) + b * u + A([-.012, -.004, 0]) * math.sin(math.pi * min(1, u * 1.6)) for u in us]))
        return np.stack(P, 1)
    pad('top', quarter, 8, 8, SUE, (0, .7, 0), r=.006, h=.004, sides='l'); mirror('top', k0)
    # what the roof carries in the middle: pod of the mirror and the cameras, along the glass, with lamps and four keys
    pod = []; 
    for z, y, w, h in ((.215, 1.090, .080, .004), (.250, 1.082, .086, .014), (.40, 1.064, .090, .022), (.470, 1.056, .084, .018), (.530, 1.050, .070, .012), (.565, 1.048, .056, .008), (.588, 1.046, .040, .003)): pod.append([(-w, y + h, z), (-w * .96, y, z), (-w * .72, y - h * .8, z), (0, y - h, z), (w * .72, y - h * .8, z), (w * .96, y, z), (w, y + h, z)])
    P = A(pod, float); sm = lambda us, vs: np.stack([np.stack([A([np.interp(v, lin(0, 1, 7), cr(P[:, j], us)[i]) for j in range(1)]) for i in range(1)]) for v in vs]) if 0 else table(P)(us, vs); S = sheet('top', sm, 24, 15, PLA, (0, .3, .2), 34)
    fr = frame((0, 1.0500, .335), (0, -1, -.17), (0, .0, 1)); turned('top', rounded(hexa(.118, .062, .022), .004), [(0, -.004), (0, .0008), (.0012, .0016), (.003, .0012)], fr, GLO)
    for i, n in enumerate(('light', 'null', 'light')): f2 = frame(fr(A([[(i - 1) * .034, .010]]), .0014)[0], (0, -1, -.16), (0, 0, 1)); button('top', rounded(hexa(.030, .022, .007), .002, 2), f2, PLA, .0016, .001, .0008); icon('top', f2, .015, .0095, n, .0018)
    for s in (-1, 1): f2 = frame(fr(A([[s * .030, -.017]]), .0014)[0], (0, -1, -.16), (0, 0, 1)); turned('top', rounded(hexa(.030, .014, .006), .002, 2), [(0, 0), (.0008, .0008), (.002, -.0006)], f2, ('gen', (.55, .55, .52, .25)))

    # ================================================================ dash: a suede top from the glass to the lip
    foot = lambda x: np.interp(np.abs(x), WB[:, 0], WB[:, 2]); droop = lambda x, z: smooth(.60, .885, np.abs(x)) * np.interp(z, [.62, .8, 1.25], [.078, .086, .012]); hood_ = lambda x: smooth(.203, .232, x) * smooth(.537, .508, x); mid_ = lambda x: smooth(.114, .101, np.abs(x)); lipz = lambda x: .575 + .020 * smooth(.5, .87, np.abs(x)) + .055 * hood_(x) + .055 * mid_(x); under = lambda x, z: .100 * hood_(x) * smooth(.775, .700, z) + .062 * mid_(x) * smooth(.80, .690, z)
    TOP = lambda s: A([.775, .790, .803, .816, .826, .831, .828])[s] if isinstance(s, int) else np.interp(s, lin(0, 1, 7), [.772, .789, .804, .817, .827, .8315, .829])
    def dash(us, vs):
        x = -.880 + 1.760 * us; P = np.zeros((len(us), len(vs), 3)); zf, zl = foot(x) - .020, lipz(x)
        for j, v in enumerate(vs):
            if v <= .86: s = v / .86; z = zf + (zl - zf) * s; y = TOP(s) - droop(x, z) - under(x, z)
            else: a = (v - .86) / .14 * math.pi * .60; z = zl - math.sin(a) * .022; y = TOP(1.) - droop(x, zl) - under(x, zl) - (1 - math.cos(a)) * .022
            P[:, j] = np.stack([x, y, z], 1)
        return P
    slotz = 1.215
    def slot(U, V, P): z = foot(P[..., 0]) - .115; d = np.abs(P[..., 2] - z); return -.010 * smooth(.016, .010, d) * smooth(.62, .60, np.abs(P[..., 0]))
    step = lambda c, w: (c + np.linspace(-w, w, 5)); DS = pad('fix', dash, 0, 40, SUE, EY, r=.006, h=.004, sides='bt', at=(np.unique(np.round(np.concatenate([[x for x in lin(-.88, .88, 72) if min(abs(abs(x) - .1075), abs(x - .2175), abs(x - .5225)) > .024], step(.1075, .0065), -step(.1075, .0065), step(.2175, .0145), step(.5225, .0145)]), 5)) + .88) / 1.76)
    # the slot that keeps the glass clear: a long black insert with fins, as wide as the wipers reach
    for s in (-1, 1):
        x = lin(.12, .64, 24) * s; t = (foot(x) - .020 - (foot(x) - .125)) / (foot(x) - .020 - lipz(x)) * .86; c, n = DS.at((x + .88) / 1.76, t); w = A([0, 0, 1.])
        for (a, b, ha, hb, m) in ((-.0135, -.011, .000, .0022, PLA), (-.011, -.009, .0022, .0006, PLA), (-.009, .009, .0006, .0006, DRK), (.009, .011, .0006, .0022, PLA), (.011, .0135, .0022, .0, PLA)): put('fix', np.stack([c + w * a + n * ha, c + w * b + n * hb], 1), quads(24, 2), m, to=(0, 3, 1))
        for i in range(1, 47): q, m = DS.at(A([(s * (.12 + .52 * i / 47) + .88) / 1.76]), A([np.interp(.12 + .52 * i / 47, np.abs(x), t)])); b = q[0] + m[0] * .0012; put('fix', [b + A(o) for o in ((-.0009, 0, -.009), (.0009, 0, -.009), (.0009, 0, .009), (-.0009, 0, .009), (0, .0014, -.009), (0, .0014, .009))], [(0, 4, 5, 3), (1, 2, 5, 4)], PLA, to=(b[0], 3, b[2]))
    # seams: a double row along the lip, one across the top on either side of the spine
    for a, b in ((.023, .421), (.579, .611), (.810, .960)): t = lin(a, b, 120); stitch('fix', *DS.at(t, np.full(120, .845)), off=TWO)
    for s in (-1, 1): t = lin(.10, .83, 70); stitch('fix', *DS.at(.5 + s * (.150 + .035 * t), t), off=(0,), m=('stitch', (.24, .235, .23, 1)))
    # wings: five slots for the side window at each end
    for s in (-1, 1):
        for i in range(5): z = .70 + i * .034; x = s * .820; u = (x + .88) / 1.76; zf, zl = foot(x) - .020, lipz(x); c, n = DS.at(A([u]), A([(zf - z) / (zf - zl) * .86])); f2 = frame(c[0], n[0], (s * .55, 0, 1)); turned('fix', rounded(hexa(.034, .012, .006), .001, 1), [(0, -.001), (.0005, .0012), (.0022, .0012), (.0034, -.003)], f2, PLA); 

    # the orange blade under the lip: starts at the screen, runs out to the side vents, its upper edge makes room for the strip
    B = [] # |x|, upper edge (y, z), knee, lip (y, z), lower edge (y, z)
    for x, yu, zu, ym, zm, yl, zl, yb, zb in ((.086, .806, .566, .720, .534, .640, .508, .612, .512), (.110, .803, .572, .738, .540, .672, .511, .650, .520), (.150, .800, .578, .756, .546, .708, .507, .692, .522), (.205, .798, .582, .764, .548, .722, .500, .706, .518), (.290, .772, .575, .752, .535, .728, .497, .712, .518), (.400, .762, .572, .750, .534, .731, .500, .716, .521), (.520, .760, .575, .749, .540, .733, .509, .718, .530), (.610, .764, .583, .752, .552, .735, .524, .720, .544), (.665, .748, .594, .738, .566, .726, .540, .714, .556), (.720, .728, .606, .722, .585, .715, .562, .706, .576), (.860, .714, .640, .710, .625, .706, .606, .700, .616)): B.append([(x, yu, zu), (x, ym * .5 + yu * .5 + .002, (zm + zu) / 2 - .004), (x, ym, zm), (x, yl, zl), (x, yb, zb)])
    for s in (-1, 1): # (before the driver its upper edge dives under the binnacle)
        low = lambda x: float(smooth(.19, .25, x) * smooth(.575, .50, x)) * (s > 0); Q = [[(p[0] * s, p[1] - low(p[0]) * (.040 - .0 * k) * max(0, 1 - k / 3.2) - low(p[0]) * max(0, p[1] - .742 - .0 ) * .0, p[2] + low(p[0]) * .018 * max(0, 1 - k / 2)) for k, p in enumerate(R)] for R in B]; S = pad('fix', table(Q), 46, 14, ORA, (s * .4, .6, -.6), r=.006, h=.005, sides='bt'); hem('fix', S, 't', .017, .03, .99, n=90, m=('stitch', (.62, .20, .035, 1)))
    k0 = mark('fix')
    # below it: the soft lower dash, down to the knees and forward to the feet
    LOW = table([[(x, .716 - .02 * (x > .8), .548 + dz), (x, .690, .556 + dz), (x, .640, .575 + dz), (x, .560, .600 + dz), (x, .480, .640 + dz), (x, .435, .700 + dz), (x, .420, .800 + dz)] for x, dz in ((.070, .012), (.110, .006), (.180, .002), (.300, .0), (.420, .0), (.560, .006), (.680, .02), (.790, .035))]); LS = pad('fix', LOW, 24, 20, SUE, (.3, .5, -.6), r=.006, h=.004, sides='bt'); mirror('fix', k0)
    # passenger: flap of the glove box: a line round it, a hexagon to open it
    def on(S, u, v): p, n = S.at(np.atleast_1d(u).astype(float), np.atleast_1d(v).astype(float)); return p, n
    flip = A([-1, 1, 1])
    t = np.concatenate([np.stack([lin(.18, .86, 30), np.full(30, .20)], 1), np.stack([np.full(12, .86), lin(.20, .62, 12)], 1), np.stack([lin(.86, .18, 30), np.full(30, .62)], 1), np.stack([np.full(12, .18), lin(.62, .20, 12)], 1)]); p, n = on(LS, t[:, 0], t[:, 1]); sweep('fix', p * flip + n * flip * .0004, A([(-.0014, -.001), (.0014, -.001), (.0014, .0006), (-.0014, .0006)]), DRK, n * flip, closed=True)
    p, n = on(LS, .52, .30); f2 = frame((p * flip)[0], (n * flip)[0], Y); turned('fix', rounded(hexa(.072, .020, .012), .002, 2), [(0, -.002), (0, .002), (.0012, .0032), (.0035, .0032), (.005, -.002)], f2, PLA); button('fix', rounded(hexa(.058, .010, .006), .0015, 2), f2, GRAPH, .0018, .004, .001)

    # strip before the passenger: a carbon brow, black glass, a live screen
    c0, c1 = A([-.232, .786, .572]), A([-.600, .787, .586]); a = unit(c1 - c0); nrm = unit(np.cross(a, A([0, .97, .24])) * -1); nrm = nrm if nrm[2] < 0 else -nrm; fr = frame((c0 + c1) / 2 + A([0, .001, -.008]), nrm, Y); W_ = np.linalg.norm(c1 - c0)
    turned('fix', rounded(A([(-W_ / 2 + .030, -.026), (W_ / 2 - .026, -.026), (W_ / 2, .026), (-W_ / 2, .026)]), .004, 2), [(0, -.02), (0, .0035), (.0012, .0052), (.0042, .0052), (.0058, .0036), (.0060, .0022)], fr, GLO, ang=30); uvs = lambda P: (lambda a_, b_: np.stack([(896 + 604 + 284 * a_) / 1792, 1 - (4 + 112 * (1 - b_)) / 320], -1))(((P - fr(A([[0., 0]]))[0]) @ (fr(A([[1., 0]]))[0] - fr(A([[0., 0]]))[0])) / .286 + .5, ((P - fr(A([[0., 0]]))[0]) @ (fr(A([[0., 1.]]))[0] - fr(A([[0., 0]]))[0])) / .038 + .5); put('strip+lo', fr(rect(.286, .038), .0026), [(0, 1, 2, 3)], ('screen', BLACK), uv=uvs)
    brow = lambda us, vs: np.stack([np.stack([c0 * (1 - u) + c1 * u + A([.012 - .030 * u, 0, 0]) + A([0, *cr([(.0435, .032), (.0455, .010), (.0405, -.012), (.0335, -.0235), (.0290, -.0205), (.0290, .0)], A([v]))[0]]) * (1 if .0 < u < 1 else 1) for v in vs]) for u in us]); pad('fix', brow, 26, 14, CAR, (-.3, 1.2, -.3), r=.004, h=.003, sides='lr')
    p = brow(lin(.02, .98, 40), A([.60]))[:, 0]; stitch('fix', p + A([0, .0004, -.0004]), np.broadcast_to(unit(A([0, .3, -1.])), p.shape), m=STI)

    # side vents: a hexagonal pod in carbon, four fins, an upright divider, a thumb wheel
    def vent(part, o, n, up, w, h, c, fins, wheel=1):
        fr = frame(o, n, up); poly = rounded(hexa(w, h, c), .006, 3); turned(part, poly, [(-.010, -.075), (-.006, -.030), (-.0015, -.004), (0, .002), (.0014, .0042), (.0040, .0050), (.0068, .0038), (.0080, .0010), (.0086, -.012), (.0095, -.030)], fr, PLA, ang=50, last=False); turned(part, inset(poly, .0095), [(0, -.030), (.004, -.031)], fr, DRK); turned(part, inset(poly, .0078), [(0, .0012), (.0009, .0024), (.0020, .0014)], fr, GRAPH, last=False)
        for i in range(fins): # each fin as long as the hexagon is wide there
            y = (i + .5) / fins * (h - .022) - (h - .022) / 2; L = w - .024 - 2 * c * abs(y) / (h / 2); f2 = frame(fr(A([[0, y]]), -.012)[0], n, up); V = []; q = [(-.0008, .010), (.0010, .0095), (.0024, -.014), (-.0002, -.014)]
            sweep(part, [f2(A([[-L / 2, 0]]))[0], f2(A([[L / 2, 0]]))[0]], [(-.010, -.0014), (.009, -.0002), (.010, .0009), (.009, .0020), (-.010, .0012)], GLO, unit(A(up, float)), ang=50)
        turned(part, rounded(rect(.0085, h - .022), .002, 2), [(0, -.02), (0, .0002), (.0012, .0012)], fr, PLA); f2 = frame(fr(A([[0, 0]]), .0012)[0], n, up); button(part, rounded(hexa(.024, .0085, .004), .001, 2), f2, GRAPH, .0030, .003, .0008)
        if wheel:
            for i in range(7): y = (i - 3) * .0052; put(part, fr(A([(w / 2 - c - .007 + .0045 * (1 - abs(y) / .025) + e * .0042, y + g) for e, g in ((-1, -.0018), (1, -.0018), (1, .0018), (-1, .0018))]), A([.0, .0, .0008, .0008])), [(0, 1, 2, 3)], PLA)
    for s in (1, -1): vent('fix', (s * .711, .771, .546), (-s * .16, .10, -1), (0, 1, .1), .148, .074, .026, 5)

    # ================================================================ binnacle: a hexagonal hood of carbon round the driver's screen
    cl = A([.370, .8035, .622]); nn = unit(A([0, .20, -1.])); fr = frame(cl, nn, Y); half = [(0, .0610), (.082, .0610), (.138, .0440), (.1690, .0060), (.1660, -.0480), (.1310, -.0740), (.0840, -.0740), (.0660, -.0665), (0, -.0665)]; poly = A([(-x, y) for x, y in half][::-1][:-1] + half[::-1][::-1][:-1])[::-1]
    poly = A([(x, y) for x, y in half[::-1]] + [(-x, y) for x, y in half[1:-1]]); poly = poly if np.cross(np.r_[poly[1] - poly[0], 0], np.r_[poly[2] - poly[1], 0])[2] > 0 or True else poly[::-1]; area = .5 * np.sum(poly[:, 0] * np.roll(poly[:, 1], -1) - np.roll(poly[:, 0], -1) * poly[:, 1]); poly = poly if area > 0 else poly[::-1]
    out = rounded(poly, .010, 4); lean = lambda q: .16 * np.clip(q[:, 1], -.03, .1) + .012; turned('fix', out, [(-.004, -.115), (-.004, -.050), (-.0015, -.012), (0, .0), (.0018, .0045), (.0045, .0060), (.0070, .0050), (.0082, .0022), (.0092, -.006)], fr, CAR, dc=lean, last=False, ang=50); inn = inset(out, .0092)
    turned('fix', inn, [(0, -.006 + .012), (.0135, .0005), (.0142, -.0010)], fr, CAR, last=False, ang=30); scr = A([(-.132, -.0385), (-.100, -.0505), (.100, -.0505), (.132, -.0385), (.132, .024), (.108, .0475), (-.108, .0475), (-.132, .024)])
    turned('fix', inset(rounded(poly, .010, 4), .0125), [(0, -.0010), (.002, -.0016)], fr, GLO); uvc = lambda P: (lambda q: np.stack([q[..., 0] * .5, q[..., 1]], -1))(np.stack([((P - cl) @ (fr(A([[1., 0]]))[0] - cl)) / .270 + .5, ((P - cl) @ (fr(A([[0., 1.]]))[0] - cl) + .0515) / .100], -1)); put('fix', fr(rounded(scr, .004, 3), .0004), [tuple(range(len(scr) * 4))], ('screen', BLACK), uv=uvc)
    turned('fix', rounded(scr, .004, 3), [(-.0030, -.001), (-.0030, .0014), (-.0014, .0018), (.0002, .0005)], fr, GLO, last=False)
    for x, y in ((.1500, .012), (.1465, -.026)): # screws, as on a racing car
        for s in (-1, 1): f2 = frame(fr(A([[s * x, y]]), .0030)[0], nn, Y); turned('fix', ring(.0042, 12), [(0, -.002), (0, .0012), (.0008, .0020), (.0022, .0020), (.0026, .0006)], f2, GRAPH)
    # its neck, and the shroud of the column
    neck = table([[(.370 + s * .150, .742, .640), (.370 + s * .135, .712, .575), (.370 + s * .085, .700, .545)] for s in (-1, -.5, 0, .5, 1)]); sheet('fix', lambda us, vs: neck(us, vs), 10, 6, PLA, (.37, .8, -.2))
    q = []; 
    for z, w, h, y in ((.62, .060, .046, .672), (.56, .056, .043, .692), (.50, .050, .039, .710), (.455, .042, .034, .722), (.440, .036, .028, .726)): q.append([(.370 + a * w, y + b * h, z + .36 * b * h) for a, b in rounded(hexa(2, 2, .55), .3, 2)])
    q = A(q); n = q.shape[1]; put('fix', q.reshape(-1, 3), [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(4) for j in range(n)] + [tuple(4 * n + j for j in range(n))], PLA, 40, out=True)
    # key and lamp switches left of the wheel: a black hexagon panel with four symbols
    p, n = on(LS, .78, .24); f2 = frame(p[0] + n[0] * .001, n[0], Y); turned('fix', rounded(hexa(.128, .036, .014), .003, 2), [(0, -.004), (0, .001), (.001, .002), (.003, .002), (.004, .0008)], f2, GLO)
    for i, n_ in enumerate(('auto', 'lamp', 'light', 'defrost')): icon('fix', frame(f2(A([[(i - 1.5) * .026, 0]]))[0], n[0], Y), .017, .011, n_, .0012)

    # ================================================================ spine: two rails from the glass, round the upright screen
    path = [(.196, .815, 1.090), (.182, .826, .960), (.162, .837, .820), (.140, .8455, .700), (.119, .846, .625), (.1045, .826, .581), (.0985, .790, .5595), (.0945, .740, .5405), (.0895, .680, .5185), (.0825, .628, .4995), (.0660, .606, .4905), (.0350, .600, .4880), (0, .599, .4875)]; ups = [(0, 1, 0), (0, 1, 0), (0, 1, 0), (0, 1, -.1), (0, 1, -.55), (0, .75, -1), (0, .34, -1), (0, .30, -1), (0, .30, -1), (0, .25, -1), (0, .2, -1), (0, .2, -1), (0, .2, -1)]
    full = A(path + [(-x, y, z) for x, y, z in path[::-1][1:]]); fu = A(ups + ups[::-1][1:], float); t = lin(0, 1, 121); L = cr(full, t); U_ = unit(cr(fu, t)); wd = np.interp(np.abs(t - .5) * 2, [0, .12, .2, .32, .55, .75, 1], [.0125, .0125, .0125, .0115, .0135, .0135, .007]); pr = A([(-1, -.9), (-1, .10), (-.86, .30), (-.55, .42), (0, .47), (.55, .42), (.86, .30), (1, .10), (1, -.9)]); sweep('fix', L, np.stack([pr * (w, .0125) for w in wd]), CAR, U_, ang=60)
    tl = lin(.205, .795, 70); q = cr(full, tl); u_ = unit(cr(fu, tl)); 
    # the screen's own plane
    so, sn = A([0, .7015, .5330]), unit(A([0, .335, -1.])); fr = frame(so, sn, Y); sw, sh = .128, .172; tray = rounded(A([(-.080, -.098), (.080, -.098), (.0925, .099), (-.0925, .099)]), .008, 3); turned('fix', tray, [(-.001, -.03), (-.001, -.0012), (.0008, -.0002), (.002, .0)], fr, GLO, ang=50)
    uvm = lambda P: (lambda r, h: np.stack([.5 + 560 / 1792 * h, 1 - r], -1))(((P - so) @ (fr(A([[1., 0]]))[0] - so)) / sw + .5, ((P - so) @ (fr(A([[0., 1.]]))[0] - so) + .005) / sh + .5); put('fix', fr(rect(sw, sh) + A([0, -.005]), .0006), [(0, 1, 2, 3)], ('screen', BLACK), uv=uvm)
    # the V over it: a flying hood with a suede top, two vents under its wings
    hood = A([(0, .612), (.040, .640), (.104, .770), (.150, .905), (.160, 1.000), (.146, 1.060), (0, 1.075)]); hp = np.concatenate([hood[:, :], (hood[1:-1] * (-1, 1))[::-1]]); hy = lambda z: np.interp(z, [.6, .64, .77, .9, 1.0, 1.08], [.8555, .8570, .8540, .8455, .8370, .8275])
    def slab(part, out, prof, m, last=True, ang=45, first=False): # an outline seen from above, laid on the hood's own slope
        V = []; n = len(out)
        for d, c in prof: q = inset(out, d); V.append(np.stack([q[:, 0], hy(q[:, 1]) + c, q[:, 1]], 1))
        V = np.concatenate(V); F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)] + ([tuple((len(prof) - 1) * n + j for j in range(n))] if last else []) + ([tuple(range(n))[::-1]] if first else []); put(part, V, F, m, ang, out=True)
    hp = hp if .5 * np.sum(hp[:, 0] * np.roll(hp[:, 1], -1) - np.roll(hp[:, 0], -1) * hp[:, 1]) > 0 else hp[::-1]; hr = rounded(hp, .012, 4); slab('fix', hr, [(.012, -.0135), (.002, -.0105), (0, -.007), (.0006, -.0030), (.0035, .0002), (.0075, .0010), (.0135, .0002), (.0165, -.0022)], CAR, last=False, ang=60, first=True); slab('fix', inset(hr, .0165), [(0, -.0034), (.0015, -.0012), (.004, -.0002)], SUE)
    for i in range(6): z = .930 + i * .0165; w = np.interp(z, [.9, 1.0, 1.04], [.110, .118, .106]); y = hy(z); put('fix', [(-w, y - .001, z - .005), (w, y - .001, z - .005), (w, y + .0022, z - .001), (-w, y + .0022, z - .001), (-w, y - .001, z + .004), (w, y - .001, z + .004)], [(0, 1, 2, 3), (3, 2, 5, 4)], PLA, to=(0, 3, .9))
    slab('fix', rounded(A([(-.118, .916), (.118, .916), (.124, 1.030), (-.124, 1.030)]), .006, 2), [(-.002, -.0005), (-.0015, .0012), (0, .0014), (.0015, -.0002)], PLA)
    # under it a dark throat, fins that follow the V
    put('fix', [(-.108, .838, .640), (-.098, .797, .578), (0, .792, .575), (.098, .797, .578), (.108, .838, .640), (0, .842, .628)], [(0, 1, 2, 5), (5, 2, 3, 4)], DRK, 180, to=(0, .8, 0))
    for s in (-1, 1):
        for k, (y, g) in enumerate(((.8300, 1.0), (.8165, .97), (.8035, .94))):
            a, b = A([.004, y - .001, .583 - k * .003]), A([s * .099 * g, y + .008, .612 - k * .008]); a[0] *= s; sweep('fix', [a, a * .6 + b * .4, b], soft(.0034, .024 - k * .003, .001, 1), GLO if k else CAR, unit(A([0, .3, -1.])), ang=40)
        for x in (.034, .066): sweep('fix', [(s * x, .800, .585), (s * x, .843, .606)], soft(.0016, .016, .0005, 1), PLA, unit(A([0, 0, -1.])), ang=40)
    fr3 = frame((0, .8085, .5715), (0, .42, -1), Y); turned('fix', rounded(hexa(.026, .030, .007), .002, 2), [(0, -.01), (0, .001), (.001, .0022), (.0035, .0022), (.0042, .0012)], fr3, GRAPH); icon('fix', fr3, .015, .0105, 'hazard', .0014, ('icon', (.9, .1, .06, .5)))

    # ================================================================ console: a high tunnel, orange arms, an island of switches
    ty = lambda z: np.interp(z, [-.64, -.45, -.38, -.10, .06, .25, .42, .52, .70], [.430, .455, .462, .462, .452, .468, .500, .525, .560]); hw = lambda z: np.interp(z, [-.64, -.3, 0, .3, .45, .7], [.112, .112, .112, .108, .104, .100])
    def tunnel(us, vs): # u from the front back, v over it from left to right
        P = []
        for u in us:
            z = .74 - 1.38 * u; w, y = hw(z), ty(z) - .022; q = cr([(w + .030, .150, z), (w + .024, .240, z), (w + .012, .360, z), (w + .002, y - .030, z), (w - .018, y - .003, z), (w * .5, y, z), (0, y, z), (-w * .5, y, z), (-w + .018, y - .003, z), (-w - .002, y - .030, z), (-w - .012, .360, z), (-w - .024, .240, z), (-w - .030, .150, z)], vs); P.append(q)
        return A(P)
    TU = pad('fix', tunnel, 40, 34, SUE, (0, 2, 0), r=.01, h=.0, sides=''); 
    for v in (.19, .81): t = lin(.12, .92, 90); stitch('fix', *TU.at(t, np.full(90, v)), off=TWO, m=('stitch', (.55, .19, .04, 1)))
    # arms: pointed in front, thick where the hand rests, joined behind the switches
    k0 = mark('fix'); arm = [(.090, .572, .585, .008, .010), (.097, .553, .525, .011, .016), (.106, .534, .460, .014, .024), (.113, .522, .395, .017, .031), (.116, .512, .320, .018, .036), (.113, .500, .220, .018, .036), (.104, .488, .110, .018, .034), (.088, .480, .020, .020, .032), (.070, .476, -.040, .024, .030), (.040, .475, -.066, .024, .030), (0, .475, -.070, .024, .030)]; full2 = A(arm + [(-a, *r) for a, *r in arm[::-1][1:]]); t = lin(0, 1, 81); q = ease(cr(full2[:, :3], t)); dim = ease(cr(full2[:, 3:], t)); pr = rounded(rect(2, 2), (.8, .8, .62, .62), 4) * A([1, 1]); prs = np.stack([np.stack([pr[:, 0] * a, pr[:, 1] * b - b * .42], 1) for a, b in dim]); sweep('fix', q, prs, ORA, Y, ang=70)
    T_ = unit(np.gradient(q, axis=0)); sd = np.cross(T_, np.broadcast_to(Y, T_.shape)); top = q + Y * (dim[:, 1:] * .58 - .0002)
    for e in (-.52, .52): stitch('fix', (top + sd * dim[:, :1] * e)[4:-4], np.broadcast_to(Y, q.shape)[4:-4], m=('stitch', (.60, .19, .035, 1)))
    # tray in front with a rubber mat of small hexagons
    tz = lambda x, z: ty(z) - .0205; put('fix', [(sx * .092, float(ty(z)) - .0195, z) for z in (.47, .36, .255) for sx in (-1, 1)], [(0, 1, 3, 2), (2, 3, 5, 4)], DRK, to=(0, 2, .3))
    for i in range(11):
        for j in range(15):
            x, z = (i - 5) * .0156, .262 + j * .0136 + (i % 2) * .0068
            if z > .462 or abs(x) > .083: continue
            y = float(ty(z)) - .0195; f2 = frame((x, y, z), (0, 1, -.14), Z); turned('fix', ring(.0074, 6), [(0, 0), (.0008, .0016), (.0018, .0018)], f2, RUB, ang=20)
    # the island: carbon, stepped, with the red flap
    isl = lambda o, sl: frame(o, (0, 1, sl), (0, 0, 1)); fr = isl((0, .4700, .118), -.10); turned('fix', rounded(A([(-.052, -.122), (.052, -.122), (.080, -.030), (.084, .100), (.060, .128), (-.060, .128), (-.084, .100), (-.080, -.030)]), .006, 3), [(-.002, -.03), (0, .000), (.0014, .0024), (.004, .003)], fr, CAR, ang=50)
    turned('fix', rounded(A([(-.032, -.010), (.032, -.010), (.040, .040), (.034, .098), (-.034, .098), (-.040, .040)]), .006, 3), [(0, .0), (.002, .012), (.004, .0155), (.007, .0165), (.0085, .0150)], fr, CAR, ang=50)
    # engine start under a flap: a six-sided cover, open in the middle, red
    f2 = isl(fr(A([[0, .058]]), .0165)[0], -.22); turned('fix', ring(.0125, 24), [(0, -.004), (0, .0022), (.0012, .0032), (.0030, .0034), (.0040, .0024)], f2, GRAPH); icon('fix', f2, .017, .0106, 'start', .0026, ('icon', (.95, .94, .9, .5))); flap = rounded(A([(-.0265, .002), (-.0165, -.0225), (.0165, -.0225), (.0265, .002), (.0185, .0245), (-.0185, .0245)]), .003, 3); f3 = isl(fr(A([[0, .058]]), .0195)[0], -.24); n = len(flap); hole = A([p * .56 for p in flap]) + A([0, -.0015]); V = np.concatenate([f3(flap, 0.), f3(flap, .0040), f3(inset(flap, .0016), .0060), f3(inset(hole, -.0016), .0060), f3(hole, .0040), f3(hole, 0.)]); put('fix', V, [(i * n + j, i * n + (j + 1) % n, ((i + 1) % 6) * n + (j + 1) % n, ((i + 1) % 6) * n + j) for i in range(6) for j in range(n)], REDM, 40, out=True)
    for s in (-1, 1): f4 = frame(f3(A([[s * .020, .0245]]), .001)[0], (s, 0, 0), Y); turned('fix', ring(.0042, 10), [(0, -.004), (0, .003), (.0008, .0038)], f4, GRAPH)
    # reverse: a fork to pull, park and manual before it
    f2 = isl(fr(A([[0, -.034]]), .003)[0], -.10); turned('fix', rounded(A([(-.028, -.024), (.028, -.024), (.038, .008), (.026, .026), (-.026, .026), (-.038, .008)]), .004, 2), [(0, 0), (.001, .003), (.003, .0035), (.004, .0015)], f2, GLO)
    for s in (-1, 1): sweep('fix', [f2(A([[s * .012, .018]]), .012)[0], f2(A([[s * .026, .006]]), .013)[0], f2(A([[s * .029, -.012]]), .011)[0], f2(A([[s * .022, -.028]]), .006)[0]], soft(.008, .009, .002, 2), GRAPH, Y, dense=14, ang=50)
    f5 = isl(f2(A([[0, .018]]), .010)[0], -.35); turned('fix', rounded(hexa(.036, .017, .008), .002, 2), [(0, -.008), (0, .002), (.0014, .0038), (.003, .004)], f5, GRAPH); 
    for (y, n) in ((-.004, 'park'), (-.0165, 'ok')): f6 = isl(f2(A([[0, y]]), .002)[0], -.16); button('fix', rounded(hexa(.022, .0105, .004), .0012, 2), f6, PLA, .0035, .002, .001); 
    icon('fix', isl(f2(A([[0, -.004]]), .002)[0], -.16), .013, .008, 'park', .0037); icon('fix', f5, .014, .009, 'gate', .0042)
    # four levers at the front corners: windows and lift of the nose, one of them red
    for s in (-1, 1):
        for k in (0, 1): f2 = isl(fr(A([[s * (.050 + .0175 * k), .078]]), .003)[0], -.45); button('fix', rounded(rect(.0135, .030), .0025, 2), f2, REDM if s < 0 and k == 0 else GLO, .0075, .004, .002); icon('fix', f2, .010, .007, ('nose', 'exhaust', 'cam', 'mirror')[(s > 0) * 2 + k], .0077)
    # the armrest behind
    AR = pad('fix', table([[(sx * .098, .456 + .000, z), (sx * .098, .488, z), (sx * .060, .500 + b, z), (0, .503 + b, z)][::1] if 0 else [(-.100, .452, z), (-.098, .486 + b, z), (-.060, .500 + b, z), (0, .503 + b, z), (.060, .500 + b, z), (.098, .486 + b, z), (.100, .452, z)] for z, b in ((-.105, -.012), (-.125, -.002), (-.20, .0), (-.30, .004), (-.385, .002), (-.41, -.012))]), 18, 20, LEA, (0, 2, -.25), r=.008, h=.010, sides='lr'); 
    for v in (.27, .73): t = lin(.05, .95, 50); stitch('fix', *AR.at(t, np.full(50, v)), off=(0,))
    # sockets under the screen
    for x in (-.018, .018): f2 = frame((x, .578, .5095), (0, .1, -1), Y); turned('fix', rounded(rect(.013, .0062), .003, 2), [(0, 0), (.0005, .0010), (.0012, .0010), (.0018, -.003)], f2, GRAPH)
    put('fix', [(sx * w, y, z) for sx in (-1, 1) for w, y, z in ((.082, .612, .512), (.090, .560, .520), (.098, .505, .505), (.100, .480, .480))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], LEA, to=(0, .6, -1))

    # ================================================================ doors: suede above, a carbon spear, a quilted middle, the orange armrest
    k0 = mark('fix'); ZD = lin(1.02, -.345, 12)
    def doorT(z): # section of the door from the glass down: (inwards from the sill, down)
        s = sill(z); f = float(smooth(.55, .95, z)); b = float(smooth(.15, -.345, z)); x, y = s[0], s[1]; w = .052 + .010 * b
        return [(x - .004, y - .004, z), (x - .020, y + .003, z), (x - w, y - .002, z), (x - w - .018, y - .024, z), (x - w - .017, y - .060, z), (.800 - .035 * b, .690, z), (.796 - .040 * b + .01 * f, .640, z), (.790 - .042 * b + .015 * f, .560, z), (.782 - .040 * b + .02 * f, .470, z), (.770 - .040 * b + .02 * f, .360, z), (.750 - .040 * b + .02 * f, .270, z), (.725 - .030 * b, .215, z)]
    DT = table([doorT(z) for z in ZD]); cut = lambda a, b: (lambda us, vs: DT(us, a + (b - a) * vs)); U1 = pad('fix', cut(0, 4.4 / 11), 40, 14, SUE, (0, .8, .2), r=.005, h=.004, sides='t'); t = lin(.04, .98, 110); stitch('fix', *U1.at(t, np.full(110, .925)), off=TWO)
    sweep('fix', sill(lin(1.14, -.325, 60)) + A([-.0075, .0045, 0]), ring(.0066, 7), RUB, Y); mid = cut(4.4 / 11, 8.1 / 11); Pm = mid(lin(0, 1, 5), lin(0, 1, 5)); tmp = On(lin(0, 1, 5), lin(0, 1, 5), Pm, Pm); comb = combs(tmp, .052, lambda u, v: u > .40 + .25 * v and .12 < v < .80); M1 = pad('fix', mid, 70, 22, SUE, (0, .7, .2), r=.005, h=.004, sides='bt', f=quilt(comb, .0065, .0030))
    for a, b in comb: t = lin(.08, .92, 7)[:, None]; q = a * (1 - t) + b * t; stitch('fix', *M1.at(q[:, 0], q[:, 1]), pitch=.0074, l=.0050)
    L1 = pad('fix', cut(8.1 / 11, 1), 26, 10, SUE, (0, .5, .2), r=.005, h=.004, sides='b')
    def dx(y, z): P = DT(A([(1.02 - z) / 1.365]), lin(0, 1, 60))[0]; return float(np.interp(-y, -P[14:, 1], P[14:, 0]))
    # the spear: starts broad at the dash, runs out as a blade under the window
    ax = [(.905, .690, .030), (.80, .688, .034), (.66, .690, .040), (.50, .701, .038), (.32, .718, .031), (.14, .737, .024), (-.04, .756, .017), (-.20, .773, .011), (-.32, .785, .006)]; sp = [[(dx(y + h, z) + .002, y + h, z), (dx(y + h * .8, z) - .016 - h * .22, y + h * .72, z), (dx(y, z) - .024 - h * .30, y + .05 * h, z), (dx(y - h * .5, z) - .018 - h * .1, y - h * .55, z), (dx(y - h, z) + .002, y - h, z)] for z, y, h in ax]; sp = A(sp); lay = lambda us, vs: (lambda R: np.stack([np.stack([np.interp(vs, lin(0, 1, 5), R[i, :, c]) for c in range(3)], 1) for i in range(len(us))]))(np.stack([cr(sp[:, j], us) for j in range(5)], 1)); sheet('fix', lay, 40, 17, CAR, (0, .7, .2), 24)
    e = cr(sp[:, 4], lin(.02, 1, 60)); sweep('fix', e + A([-.004, -.0015, 0]), soft(.004, .003, .001, 1), ('glow', BLACK), X, ang=60)
    # armrest with the switches in front, orange, thick
    ar = [(.300, .528, .012, .010), (.24, .522, .040, .020), (.12, .512, .058, .026), (-.05, .510, .064, .028), (-.20, .514, .062, .028), (-.330, .520, .052, .026)]; ars = A([[(dx(y + h, z) + .004, y + h * .7, z), (dx(y, z) - w * .55, y + h, z), (dx(y, z) - w * .92, y + h * .82, z), (dx(y, z) - w, y + h * .1, z), (dx(y, z) - w * .86, y - h * .8, z), (dx(y - h * 2, z) + .004, y - h * 1.7, z)] for z, y, w, h in ar]); AM = pad('fix', table(ars), 30, 18, ORA, (0, .8, .1), r=.012, h=.012, sides='l'); t = lin(.10, .98, 70); stitch('fix', *AM.at(t, np.full(70, .24)), m=('stitch', (.60, .19, .035, 1))); 
    p = AM.at(A([.16]), A([.22]))[0][0]
    for i in range(3): f2 = frame(AM.at(A([.13 + i * .052]), A([.21]))[0][0] + A([0, .001, 0]), (-.05, 1, .08), Z); button('fix', rounded(rect(.018, .022), .003, 2), f2, GLO, .0045, .003, .0016)
    # pull: a slanting bar of metal, a hexagon at its foot
    a, b = A([dx(.655, .345) - .030, .655, .345]), A([dx(.500, .270) - .046, .492, .262]); sweep('fix', [a + A([.034, .006, .004]), a, a * .5 + b * .5 + A([-.012, 0, 0]), b, b + A([.050, -.010, -.004])], rounded(rect(.016, .030), .004, 2), PLA, X, dense=22, ang=50); f2 = frame(b + A([-.009, .022, .006]), (-1, .15, 0), Y); turned('fix', rounded(hexa(.026, .030, .008), .002, 2), [(0, -.004), (0, .001), (.001, .002), (.003, .002), (.004, .0008)], f2, GRAPH); icon('fix', f2, .012, .009, 'lock', .0012)
    f2 = frame((dx(.655, .43) - .003, .652, .430), (-1, .05, 0), Y); turned('fix', rounded(hexa(.088, .036, .015), .004, 2), [(0, -.002), (.001, .002), (.003, .003), (.005, .0015), (.007, -.010)], f2, PLA); sweep('fix', [f2(A([[-.030, .002]]), .001)[0], f2(A([[-.004, .003]]), .008)[0], f2(A([[.028, .001]]), .010)[0]], soft(.004, .013, .0015, 2), SAT, Y, dense=10) # the release
    # loudspeaker: a plate full of holes behind a ring
    sc = A([dx(.41, .60), .405, .600]); f2 = frame(sc + A([-.004, 0, 0]), (-1, .06, .05), Y); turned('fix', rounded(hexa(.190, .150, .046), .010, 3), [(0, -.006), (0, .002), (.0014, .0040), (.0045, .0044), (.0062, .0030), (.0066, .0012)], f2, GRAPH, ang=50); 
    for i in range(-9, 10):
        for j in range(-8, 9):
            x, y = i * .0092, (j + (i % 2) * .5) * .0106
            if abs(y) < .062 and abs(x) + .30 * abs(y) * 2 < .083: turned('fix', ring(.0039, 6), [(0, .0012)], f2 if 0 else (lambda p, c=0., x=x, y=y: f2(np.asarray(p) + A([x, y]), c)), DRK)
    # sail before the mirror: the upright in the front of the window
    zt = .800; a, b = sill(zt), rail(zt - .040); sa = lambda us, vs: np.stack([np.stack([(a * (1 - u) + b * u) + A([-.0045 - .012 * math.sin(math.pi * v), 0, 0]) + A([0, 0, (.026 + .010 * (1 - u)) * (.5 - v) * 2]) - A([.020 * math.sin(math.pi * u) * .0, 0, 0]) for v in vs]) for u in us]); C_ = lambda us, vs: (lambda P: P + A([1., 0, 0]) * (.030 * np.sin(np.pi * us) ** 1)[:, None, None] * A([1, .0, 0]))(sa(us, vs)); pad('top', C_, 14, 8, PLA, (0, .8, .2), r=.004, h=.003, sides='bt')
    P_, N_, m_, c_, u_ = PARTS['top'][-1]; Q, M = P_[:, ::-1].copy(), N_[:, ::-1].copy(); Q[..., 0] *= -1; M[..., 0] *= -1; PARTS['top'].append((Q, M, m_, c_[:, ::-1], u_[:, ::-1]))
    # door sill, side of the footwell, a seal round the opening
    sheet('fix', table([[(.725, .218, z), (.700, .236, z), (.660, .232, z), (.640, .200, z), (.640, .160, z)] for z in (1.05, .6, .2, -.2, -.64)]), 6, 13, PLA, (.3, .8, .1), 50); f2 = frame((.680, .2375, .10), (0, 1, 0), (-1, 0, 0)); turned('fix', rounded(hexa(.42, .022, .012), .002, 2), [(0, -.001), (.0006, .0012), (.002, .0014)], f2, SAT); turned('fix', rounded(hexa(.30, .010, .006), .001, 1), [(0, .0014), (.0004, .0018)], f2, ('glow', BLACK))
    sheet('fix', table([[(.780, .75, z), (.755, .55, z), (.720, .36, z), (.690, .16, z)] for z in (1.10, .95, .74)]), 5, 8, CLO, (.3, .5, .5)); 
    sheet('fix', table([[(.762, .866, -.336), (.750, .72, -.350), (.735, .50, -.352), (.700, .22, -.350)], [(.738, .864, -.50), (.722, .72, -.50), (.706, .50, -.50), (.680, .22, -.50)], [(.712, .862, -.645), (.700, .72, -.645), (.690, .50, -.645), (.670, .18, -.645)]]), 8, 10, SUE, (0, .7, 0)); mirror('fix', k0)

    # ================================================================ floor, feet, the wall behind
    fl = table([[(x, y, z) for z, y in ((-.64, .165), (.2, .165), (.70, .172), (.84, .205), (.94, .300), (1.02, .440), (1.03, .60), (.98, .74))] for x in (-.72, -.40, 0, .40, .72)]); sheet('fix', fl, 9, 26, CLO, (0, .6, .2))
    for s in (1, -1): # a mat of rubber with a raised edge
        q = rounded(A([(-.215, -.40), (.215, -.40), (.215, .30), (.10, .345), (-.10, .345), (-.215, .30)]), .03, 4); f2 = frame((s * .385, .168, .42), (0, 1, 0), Z); turned('fix', q, [(0, 0), (.002, .005), (.006, .006), (.010, .0035)], f2, RUB)
        for i in range(-3, 4): sweep('fix', [f2(A([[i * .055 - .025, -.33]]), .0036)[0], f2(A([[i * .055 + .025, -.05]]), .0036)[0], f2(A([[i * .055 - .010, .24]]), .0036)[0]], A([(-.002, -.001), (-.0012, .0012), (.0012, .0012), (.002, -.001)]), RUB, Y)
    # pedals: drilled plates of metal, rubber ribs, arms that come from above
    def pedal(c, w, h, tilt, arm):
        f2 = frame(c, (0, math.sin(tilt), -math.cos(tilt)), Y); turned('fix', rounded(rect(w, h), .006, 3), [(0, -.006), (0, .000), (.0012, .0014), (.003, .0016)], f2, SAT, first=True); n = int(h / .0165)
        for i in range(n): f3 = frame(f2(A([[0, (i - (n - 1) / 2) * .0155]]), .0016)[0], (0, math.sin(tilt), -math.cos(tilt)), Y); turned('fix', rounded(hexa(w - .018, .0078, .004), .001, 1), [(0, -.0002), (.0006, .0014), (.0016, .0016)], f3, RUB)
        sweep('fix', arm, soft(.010, .022, .003, 2), PLA, Z, dense=10)
    GAS, BRK = A([.255, .285, .905]), A([.365, .318, .880]); pedal(GAS, .056, .170, .42, [GAS + A([.0, .02, .010]), GAS + A([-.004, .10, .060]), GAS + A([-.006, .25, .085])]); pedal(BRK, .090, .066, .36, [BRK + A([0, .01, .008]), BRK + A([-.004, .12, .040]), BRK + A([-.010, .27, .060])]); pedal(A([.585, .270, .905]), .075, .180, .62, [A([.585, .25, .92]), A([.585, .22, .95])])
    # passenger's rest
    f2 = frame((-.385, .270, .900), (0, .60, -.8), Y); turned('fix', rounded(rect(.36, .17), .012, 3), [(0, -.01), (.001, .001), (.004, .003)], f2, RUB)
    # wall: suede, a slim pane to the engine, a shelf
    wall = table([[(x, y, -.630 - .010 * (1 - (x / .72) ** 2)) for y in (.16, .40, .62, .80, .95, 1.082 - .055 * (abs(x) / .60) ** 3)] for x in (-.74, -.60, -.30, 0, .30, .60, .74)]); pad('top', wall, 20, 14, SUE, (0, .7, 0), sides=''); f2 = frame((0, .985, -.6360), (0, -.05, 1), Y); turned('top', rounded(hexa(.86, .098, .060), .010, 3), [(0, -.004), (0, .004), (.0014, .006), (.005, .0065), (.007, .005), (.008, .001)], f2, PLA, last=False); turned('top', rounded(hexa(.86, .098, .060), .010, 3), [(.0075, .0016)], f2, GLO)
    for s in (-1, 1): put('fix', [(s * x, y, z) for x, y, z in ((.56, .40, .72), (.90, .40, .72), (.90, .735, .72), (.56, .800, .72), (.90, .735, .60), (.90, .40, .60))], [(0, 1, 2, 3), (1, 5, 4, 2)], DRK, 20, to=(0, .6, -.5))
    # nobody looks out under the dash or into the sill from the street
    put('fix', [(x, y, z) for x, y, z in ((-.70, .155, -.65), (.70, .155, -.65), (.70, .155, 1.02), (-.70, .155, 1.02))], [(0, 1, 2, 3)], ('under', BLACK), to=(0, -9, 0))

    # ================================================================ seats: one shell, bolsters that hold, a middle sewn in hexagons
    spine = A([(.395, .300), (.350, .322), (.250, .318), (.120, .296), (.000, .278), (-.070, .290), (-.115, .345), (-.165, .440), (-.215, .545), (-.262, .650), (-.305, .750), (-.342, .845), (-.366, .930), (-.378, .985)]) # (z, y) of the middle from the front edge to the crown
    wide = A([.232, .240, .246, .250, .252, .254, .258, .262, .264, .262, .245, .188, .138, .118]); bol = A([.018, .042, .060, .068, .072, .080, .094, .100, .096, .088, .070, .040, .016, .004]); ins = A([.62, .62, .62, .62, .62, .62, .60, .58, .56, .56, .58, .68, .78, .80]) # half width, height of the bolsters, share of the middle
    def seat(a, b): # u over a..b of the width (-1..1), v along the spine
        def fn(us, vs):
            C = cr(np.c_[np.zeros(14), spine[:, 1], spine[:, 0]], vs); T = unit(np.gradient(C, axis=0)); N = unit(np.cross(T, X)); N = np.where((N @ A([0, .5, .5]))[:, None] < 0, -N, N); w, h, k = (cr(q[:, None], vs)[:, 0] for q in (wide, bol, ins)); P = []
            for u in us: s = a + (b - a) * u; m = abs(s); t = np.clip((m - k * .80) / (.93 - k * .80), 0, 1); lift = h * np.sin(t * math.pi / 2) ** 1.5; r = np.clip((m - .86) / .14, 0, 1); lift = lift - (h + .045) * (1 - np.sqrt(np.maximum(1 - r ** 2.2, 0))) + .010 * (m / k).clip(0, 1) ** 2 - .006; P.append(C + X * (s * w * (1 - .03 * r))[:, None] + N * lift[:, None])
            return np.stack(P)
        return fn
    k0 = mark('seats'); up = A([0, 2., 1.5]); 
    TT = lambda a, b, c, d: (lambda us, vs: seat(a, b)(us, c + (d - c) * vs)); probe = TT(-.52, .52, .02, .43)
    # middle: cushion (plain leather, two seams), back (quilted), head
    CU = pad('seats', TT(-.52, .52, .0, .40), 14, 26, LEA, (0, 3, .3), r=.012, h=.010, puff=.006); 
    for u in (.24, .76): t = lin(.06, .95, 50); stitch('seats', *CU.at(np.full(50, u) + (.5 - u) * .4 * (1 - t), t), off=TWO)
    q = TT(-.50, .50, .415, .765); g = q(lin(0, 1, 7), lin(0, 1, 7)); comb = combs(On(lin(0, 1, 7), lin(0, 1, 7), g, g), .058, lambda u, v: .07 < u < .93 and .05 < v < .95); BK = pad('seats', q, 30, 46, SUE, (0, 1.5, 2), r=.012, h=.010, puff=.006, f=quilt(comb, .008, .004))
    for a, b in comb: t = lin(.08, .92, 7)[:, None]; w = a * (1 - t) + b * t; stitch('seats', *BK.at(w[:, 0], w[:, 1]), pitch=.0082, l=.0056)
    HD = pad('seats', TT(-.70, .70, .80, 1.0), 16, 14, LEA, (0, 1.2, 2), r=.016, h=.014, puff=.010); hem('seats', HD, 'b', .012, .08, .92)
    yoke = pad('seats', TT(-.55, .55, .77, .80), 10, 4, PLA, (0, 1.2, 2), r=.004, h=.004)
    for s in (-1, 1): # inner side of a bolster: orange up the back; outer side black leather, a piping between them
        a = pad('seats', TT(s * .53, s * .80, .0, .42), 9, 30, SUE, (0, 3, .3) if 1 else up, r=.007, h=.006); b = pad('seats', TT(s * .51, s * .80, .425, .80), 9, 34, ORA, (0, 1.6, 2), r=.007, h=.006); stitch('seats', *b.at(np.full(60, .14), lin(.03, .97, 60)), m=('stitch', (.60, .19, .035, 1))); stitch('seats', *a.at(np.full(60, .16), lin(.03, .97, 60)))
        c = pad('seats', TT(s * .805, s * 1.0, .0, .985), 9, 54, LEA, (s * 1.0, 2.2, 1.6), r=.006, h=.005); t = lin(.01, .80, 60); P = seat(s * .803, s * .803)(A([0.]), t)[0]; sweep('seats', P, ring(.0032, 6), ORA, up)
        d = pad('seats', TT(s * .52, s * .98, .80, .985), 6, 10, SUE, (0, 1.4, 2), r=.007, h=.008) if 0 else None
    # shell of carbon behind and at the sides
    def shell(us, vs):
        F = seat(-1, 1)(us, vs); C = cr(np.c_[np.zeros(14), spine[:, 1], spine[:, 0]], vs); T = unit(np.gradient(C, axis=0)); N = unit(np.cross(T, X)); N = np.where((N @ A([0, .5, .5]))[:, None] < 0, -N, N); th = np.interp(vs, [0, .3, .45, .75, 1], [.050, .075, .085, .070, .040]); s = np.abs(us * 2 - 1); return F * 0 + C[None] + X * ((us * 2 - 1)[:, None] * cr(wide[:, None], vs)[None, :, 0] * .985)[..., None] - N[None] * (th[None] * np.sqrt(np.maximum(1 - s[:, None] ** 4, 0)) + .012)[..., None]
    sheet('seats', shell, 18, 26, CAR, (0, -.6, -.8)) ; 
    # belt: webbing over the shoulder down to its lock (u across, v = metres / 2 along), and a red catch
    def web(path, nrm, w=.046):
        path = cr(path, lin(0, 1, 40)); L = cum(path); T = unit(np.gradient(path, axis=0)); n = unit(cr(nrm, lin(0, 1, 40))); s = np.cross(T, n) * w / 2; V = np.stack([path - s, path + s], 1).reshape(-1, 3); F = quads(40, 2)
        for sg in (1, -1): put('seats', V + np.repeat(n, 2, 0) * .0007 * sg, F if sg > 0 else [f[::-1] for f in F], CLO, 80, uv=lambda P: (lambda i: np.stack([(i % 2) * .98 + .01, L[i // 2] / 2 + .002], -1))(np.argmin(np.linalg.norm(P[..., None, :] - (V + np.repeat(n, 2, 0) * .0007 * sg), axis=-1), -1)))
    web([(.250, .880, -.560), (.235, .885, -.440), (.225, .840, -.345), (.262, .640, -.150), (.272, .420, .000), (.268, .300, .060)], [(0, 1, 0), (0, 1, .3), (.2, .6, 1), (.7, .3, 1), (.9, .2, .6), (1, 0, 0)]); f2 = frame((.268, .335, .045), (1, .1, 0), (0, 1, -.3)); turned('seats', rounded(hexa(.052, .034, .01), .003, 2), [(0, -.005), (.001, .001), (.003, .002)], f2, SAT)
    f2 = frame((-.262, .335, .010), (-.2, 1, .3), Z); turned('seats', rounded(rect(.028, .060), .004, 2), [(0, -.09), (0, .010), (.0015, .013), (.003, .0135)], f2, PLA); turned('seats', rounded(rect(.018, .022), .003, 2), [(0, .0135), (.0006, .016), (.002, .0165)], f2, ('gen', (.62, .03, .025, .4)))
    one = PARTS['seats'][k0:]; PARTS['seats'] = [] # (built round x = 0: the lock is on the side of the tunnel)
    for P, N, m, C, U in one:
        PARTS['seats'].append((P + A([.375, 0, 0], np.float32), N, m, C, U)); Q, M = P[:, ::-1].copy(), N[:, ::-1].copy(); Q[..., 0] *= -1; M[..., 0] *= -1; PARTS['seats'].append((Q + A([-.375, 0, 0], np.float32), M, m, C[:, ::-1], U[:, ::-1]))

    # ================================================================ wheel, in its own frame: x to the left, y up, z away from the driver
    R0 = .1660; RA, RB = .0158, .0178; n = 160
    def rimat(a): # the line in the middle of the rim: round, flat below
        a = np.asarray(a, float); x, y = np.cos(a) * R0, np.sin(a) * R0; k = 7.; flat = .1420; r = 1 / ((np.abs(np.cos(a)) ** 2.0 + np.abs(np.sin(a)) ** 2.0) ** .5 / R0); low = np.where(np.sin(a) < 0, (np.abs(r * np.sin(a)) / flat), 0); q = np.maximum((1 + low ** k) ** (1 / k), 1); return np.stack([x / q, y / q, np.zeros_like(x)], -1)
    def rim(a0, a1, m, grow=0., grip=0.):
        a = lin(a0, a1, max(4, int(abs(a1 - a0) * n / 6.2832) + 1)); P = rimat(a); T = unit(rimat(a + .01) - rimat(a - .01)); o = np.cross(T, Z); s = lin(0, 2 * math.pi, 21)[:-1]; V = [] # the section: an oval, flatter where the palms lie, a ridge for the thumbs
        for p, d, q in zip(P, o, a): th = np.exp(-((math.sin(q) - .30) / .16) ** 2) * grip; V.append([p + d * (math.cos(t) * (RA + grow) + (0 if math.cos(t) > 0 else -th * .0045 * abs(math.cos(t)))) + Z * (math.sin(t) * (RB + grow) - th * .004 * max(0, -math.sin(t))) for t in s])
        V = A(V); k = 20; F = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(a) - 1) for j in range(k)] + [tuple(range(k)), tuple((len(a) - 1) * k + j for j in range(k))]; put('wheel', V.reshape(-1, 3), F, m, 60, out=True)
    d = math.pi / 180; rim(38 * d, 86.2 * d, CAR); rim(93.8 * d, 142 * d, CAR); rim(86.2 * d, 93.8 * d, RIM, .0003); rim(-28 * d, 38 * d, LEA, .0004, 1); rim(142 * d, 208 * d, LEA, .0004, 1); rim(208 * d, 236 * d, CAR); rim(304 * d, 332 * d, CAR); rim(236 * d, 304 * d, LEA, .0004)
    for q in (38, 142, 208, 236, 304, 332): a = lin(q - .35, q + .35, 2) * d; P = rimat(A([q * d]))[0]; T = unit(rimat(A([q * d + .01])) - rimat(A([q * d - .01])))[0]; o = np.cross(T, Z); s = lin(0, 2 * math.pi, 25)[:-1]; put('wheel', [P + T * e + (o * math.cos(t) * (RA + r) + Z * math.sin(t) * (RB + r)) for e, r in ((-.0011, .0001), (-.0006, .0009), (.0006, .0009), (.0011, .0001)) for t in s], [(i * 24 + j, i * 24 + (j + 1) % 24, (i + 1) * 24 + (j + 1) % 24, (i + 1) * 24 + j) for i in range(3) for j in range(24)], DRK, 60, out=True) # the joints
    for a0, a1 in ((-27, 37), (143, 207), (237, 303)): a = lin(a0, a1, 80) * d; P = rimat(a); T = unit(rimat(a + .01) - rimat(a - .01)); o = np.cross(T, Z); stitch('wheel', P - o * (RA + .0006), -o, off=(-.0022, .0022), pitch=.0058, l=.0046, w=.0007, h=.0011) # sewn along its inner side
    # hub: a padded shield, stitched round
    half = [(0, .049), (.030, .049), (.047, .041), (.052, .012), (.044, -.026), (.028, -.048), (0, -.053)]; sh_ = A([(x, y) for x, y in half] + [(-x, y) for x, y in half[1:-1]][::-1]); area = .5 * np.sum(sh_[:, 0] * np.roll(sh_[:, 1], -1) - np.roll(sh_[:, 0], -1) * sh_[:, 1]); sh_ = sh_ if area > 0 else sh_[::-1]; fr = frame((0, -.002, .006), (0, 0, -1), Y); o = rounded(sh_, .011, 4)
    turned('wheel', o, [(.004, -.030), (.0, -.012), (0, .004), (.0012, .0090), (.0040, .0125), (.0085, .0146), (.0100, .0141), (.0114, .0146), (.017, .0172), (.026, .0186), (.040, .0190)], fr, LEA, ang=70); s = inset(o, .0086); s = np.concatenate([s, s[:1]]); stitch('wheel', fr(s, .01485), np.broadcast_to(-Z, (len(s), 3)), pitch=.0058)
    # sign of the maker: a hexagon with a spearhead in it, satin
    f2 = frame(fr(A([[0, .008]]), .0188)[0], (0, 0, -1), Y); h_ = A([(0, -.0135), (.0105, -.006), (.0105, .0075), (0, .0135), (-.0105, .0075), (-.0105, -.006)]); turned('wheel', h_, [(0, -.001), (.0002, .0012), (.0014, .0016), (.0019, .0004)], f2, ('gen', (.78, .60, .28, .30)), ang=30); turned('wheel', A([(0, -.0085), (.0055, .0035), (0, .0005), (-.0055, .0035)])[[0, 1, 2, 3]], [(0, .0002), (.0004, .0014)], f2, ('gen', (.78, .60, .28, .30)), ang=30)
    # spokes: at nine and three a flat arm behind the keys, two slanting struts below
    for s in (-1, 1):
        P = A([(s * .040, .003, .012), (s * .080, .004, .010), (s * .118, -.002, .007), (s * .1525, -.012, .002)]); w = [(.028, .008), (.0265, .0075), (.0225, .007), (.0165, .0065)]; t = lin(0, 1, 14); q = cr(P, t); dm = cr(A(w), t); pr = rounded(rect(2, 2), .7, 3); sweep('wheel', q, np.stack([pr * d_ for d_ in dm])[:, :, ::1], LEA, Z, ang=60) if 0 else sweep('wheel', q, np.stack([np.stack([pr[:, 0] * a, pr[:, 1] * b], 1) for a, b in dm]), PLA, Z, ang=60)
        sweep('wheel', cr([(s * .036, -.034, .013), (s * .046, -.066, .012), (s * .041, -.100, .008), (s * .030, -.1310, .003)], lin(0, 1, 16)), rounded(rect(.017, .013), .004, 3), CAR, Z, ang=50)
        # keys: a black plate with a slanting hexagon of three rows, two dials beside the hub
        f2 = frame((s * .094, .004, .0015), (s * .05, 0, -1), (s * -.12, 1, 0)); turned('wheel', rounded(A([(-.027, -.024), (.022, -.024), (.030, .000), (.022, .023), (-.027, .023), (-.031, 0)]) * A([-s, 1]) [::(1 if s < 0 else -1)], .004, 2), [(0, -.006), (0, .0010), (.0012, .0024), (.003, .0026)], f2, GLO)
        for j, (y, k) in enumerate(((.0145, 2), (0, 3), (-.0145, 2))):
            for i in range(k): x = -s * ((i - (k - 1) / 2) * (.0170 if k == 3 else .0225) + .002); g = (lambda p, c=0., x=x, y=y: f2(np.asarray(p) + A([x, y]), c)); button('wheel', rounded(hexa(.0150 if k == 3 else .0205, .0108, .0036), .001, 1), g, PLA, .0042, .0, .0009); icon('wheel', g, .0092, .0066, {(1, 0): 'up', (1, 1): 'ok', (1, 2): 'down', (0, 0): 'phone', (0, 1): 'voice', (2, 0): 'menu', (2, 1): 'skip'}[(j, i)] if s < 0 else {(1, 0): 'light', (1, 1): 'lamp', (1, 2): 'gate', (0, 0): 'cam', (0, 1): 'nose', (2, 0): 'minus', (2, 1): 'plus'}[(j, i)], .0044)
        for y, red in ((.0260, s > 0), (-.0230, 0)): # the dials: ribbed cylinders lying toward the thumb
            c = A([s * (.0635 if y > 0 else .0580), y, .000]); ax_ = unit(A([s * .55, .12 if y > 0 else -.12, -1.])); f3 = frame(c, ax_, Y); nr = 14; star = A([(math.cos(q) * r, math.sin(q) * r) for q, r in ((2 * math.pi * i / (nr * 2), .0098 if i % 2 else .0086) for i in range(nr * 2))]); turned('wheel', star, [(.001, -.010), (0, -.007), (0, .0065), (.0010, .0078), (.0024, .0080)], f3, REDM if red else PLA, ang=30); turned('wheel', ring(.0058, 18), [(0, .0078), (.0004, .0088), (.0012, .0086)], f3, GLO if not red else ('gen', (.45, .03, .025, .35))); icon('wheel', f3, .0082, .0062, 'mode' if red else ('sport' if y > 0 else 'esc'), .0088)
    f2 = frame((0, -.1335, -.0040), (0, -.10, -1), Y); turned('wheel', rounded(A([(-.024, -.010), (.024, -.010), (.036, .010), (-.036, .010)]), .003, 2), [(0, -.014), (0, .002), (.0012, .0034), (.003, .0036)], f2, CAR)
    for i, c in enumerate(((.80, .28, .05, .4), (.8, .8, .78, .4), (.80, .28, .05, .4))): turned('wheel', A([(-.007, -.0014), (.0062, -.0014), (.007, .0014), (-.0062, .0014)]) + A([(i - 1) * .0148, -.0045]), [(0, .0034), (.0002, .0040)], f2, ('gen', c))
    # paddles: long blades of carbon that stand on the column
    c_, s_ = math.cos(TILT), math.sin(TILT); tilt = A([[1, 0, 0], [0, c_, -s_], [0, s_, c_]])
    for s, name in ((1, 'padL'), (-1, 'padR')):
        o = A([(.080, -.012), (.104, -.046), (.124, -.064), (.1345, -.060), (.1420, -.010), (.1395, .040), (.1270, .086), (.1130, .102), (.1060, .094), (.1080, .050), (.096, .018), (.080, .012)]) * A([-s, 1]); area = .5 * np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]); o = rounded(o if area > 0 else o[::-1], .008, 3); f2 = frame((0, 0, .046), (0, 0, -1), Y); bend = lambda q: .16 * np.clip(np.abs(q[:, 0]) - .10, 0, 1); turned(name, o, [(.0012, -.0022), (0, -.0008), (0, .0008), (.0012, .0022), (.0024, .0024)], f2, CAR, first=True, dc=bend, ang=50); i0 = .118; f3 = frame((s * .1175, .058, .0405), (0, 0, -1), Y); arm_ = A([(0, .0058), (0, -.0058)]) if s > 0 else None
        for a, b in (((-.0062, -.0011), (.0062, .0011)),) + ((((-.0011, -.0062), (.0011, .0062)),) if s < 0 else ()): (a, b) = (A(a), A(b)); turned(name, A([(a[0], a[1]), (b[0], a[1]), (b[0], b[1]), (a[0], b[1])]), [(0, 0), (.0002, .0008)], f3, WHITE)
        sweep(name, [(s * .082, 0, .046), (s * .062, 0, .052), (s * .030, 0, .058)], soft(.022, .010, .003, 2), PLA, Z, ang=50)
        PARTS[name] = [((P.astype(float) @ tilt.T + WHEEL).astype(np.float32), (N @ tilt.T).astype(np.float32), m, C, U) for P, N, m, C, U in PARTS[name]]

    # ================================================================ inner mirror (drawn at .78 of this size): a slim bar without a frame
    f2 = frame((0, 0, 0), (0, 0, -1), Y); o = rounded(A([(-.150, -.028), (-.120, -.043), (.120, -.043), (.150, -.028), (.158, .030), (.146, .041), (-.146, .041), (-.158, .030)]), .009, 4); turned('mirror', o, [(.020, -.034), (.007, -.027), (0, -.012), (0, .0015), (.0012, .0034), (.0032, .0040), (.0042, .0034)], f2, GLO, first=True, ang=50, last=False); turned('mirror', o, [(.0042, .0034), (.0046, .0032)], f2, ('mirror', BLACK)); sweep('mirror', [(0, .004, .024), (0, .030, .050), (0, .058, .062)], soft(.030, .024, .006, 2), PLA, Z, dense=8); turned('mirror', rounded(hexa(.070, .018, .010), .003, 2), [(0, -.02), (0, .0), (.002, .002)], frame((0, -.044, .012), (0, 0, -1), Y), PLA, first=True)
    for k in ('fix', 'seats'): PARTS.setdefault('seams', []).extend(q for q in PARTS[k] if q[2] == 'stitch'); PARTS[k] = [q for q in PARTS[k] if q[2] != 'stitch']
    out = {}
    for k, L in PARTS.items():
        if L: out[k + '.P'], out[k + '.N'], out[k + '.C'], out[k + '.U'] = (np.concatenate([q[i] for q in L]) for i in (0, 1, 3, 4)); out[k + '.m'] = np.concatenate([np.full(len(q[0]), q[2]) for q in L]).astype('U10'); print(k, len(out[k + '.P']), {m: int((out[k + '.m'] == m).sum()) for m in np.unique(out[k + '.m'])})
    np.savez(TMP, **out)

def pack():
    sys.path.insert(0, os.path.join(HERE, '..')); import kit as K
    D = np.load(TMP); S = {}
    for k in sorted({f.split('.')[0] for f in D.files}): s = K.soup(D[k + '.P'], D[k + '.N'], np.array([K.M[m] for m in D[k + '.m']]), uv=D[k + '.U']); s['col'] = D[k + '.C'].astype(np.float32); S[k] = K.clean(s)
    c, s_ = np.cos(TILT), np.sin(TILT); T = np.array([[1, 0, 0], [0, c, -s_], [0, s_, c]]); world = lambda k: K.moved(S[k], T, WHEEL) if k == 'wheel' else S[k]
    sh = K.Shade(np.concatenate([S[k]['P'] for k in ('fix', 'top', 'seats', 'strip')]), ground=False, rays=48)
    for k in ('fix', 'top', 'seats', 'seams', 'strip', 'padL', 'padR'): S[k] = K.shaded(S[k], sh, .16)
    ws = K.Shade(S['wheel']['P'], ground=False, rays=48); S['wheel'] = K.shaded(S['wheel'], ws, .05); S['mirror'] = K.shaded(S['mirror'], ws, .02)
    for k in ('fix', 'top', 'seats', 'wheel'): n = len(S[k]['P']); S[k] = K.simplify(S[k], .00016 if k != 'wheel' else .00006); print(k, n, '->', len(S[k]['P']))
    G = [set(range(len(K.MATS))) - K.GLASS, K.GLASS]; out = {}; off = lambda s: K.moved(s, np.eye(3), -AT)
    for k in ('fix', 'top', 'seats', 'seams', 'strip', 'padL', 'padR'): out[k] = K.pack(off(S[k]), 1.2, None, groups=G)
    for k in ('wheel', 'mirror'): out[k] = K.pack(S[k], .3, None, groups=G)
    fine = lambda s: K.take(s, ~np.isin(s['mat'], [K.M['stitch'], K.M['icon'], K.M['rubber']])); far = K.join([fine(off(S[k])) for k in ('fix', 'top', 'seats', 'strip', 'padL', 'padR')]); keep = np.isin(far['mat'], [K.M['leather'], K.M['suede'], K.M['screen']])
    b, e = K.budget(K.crumbs(far, .06), 7600, 0, .002, hi=.03, f=K.coarse); out['lo'] = K.pack(b, 1.2, None, groups=G); b, e2 = K.budget(K.crumbs(fine(S['wheel']), .03), 1300, 0, .001, hi=.01, f=K.coarse); out['wheello'] = K.pack(b, .3, None, groups=G); print('lo', e, e2)
    for k, (a, m) in out.items(): # coarser steps than kit's, as far as nobody sees them: normals .5 to 1 degree, places 73 micrometres, shade in 43 steps. A third smaller on the way
        q = 128. if k in ('wheel', 'mirror') else 256.; a['n'] = np.clip(np.round(a['n'] / q) * q, -32512, 32512).astype(np.int16); a['m'][:, 1] = np.clip(np.round(a['m'][:, 1] / 6.) * 6, 0, 255); a['p'] = np.clip(np.round(a['p'] / 2.) * 2, -32766, 32766).astype(np.int16)
    cab = lambda p: [round(float(v), 4) for v in np.array(p) - AT]; fr = lambda x, y, z: cab(T @ np.array([x, y, z]) + WHEEL)
    K.save(K.OUT + '/cabin_fulgor.binz', out, dict(tinted=1, wheel=cab(WHEEL), tilt=TILT, eye=cab(EYE), screen=dict(w=.27, h=.10), mirror=[0, .04, 0], horn=fr(0, .004, -.014), paddle=[-.124, .02, .050], selector=cab((0, .492, .084)), radio=cab((.02, .69, .528)), gas=cab((.255, .285, .902)), brake=cab((.365, .318, .876))))
    near = sum(len(S[k]['P']) * (8 if k == 'seams' else 1) for k in S); print('near', near)

if bpy is not None: build()
else:
    import subprocess; r = subprocess.run(['blender', '-b', '--factory-startup', '--python-exit-code', '3', '--python', os.path.abspath(__file__)], capture_output=True, text=True); print('\n'.join(l for l in r.stdout.splitlines() if not l.startswith(('Blender', 'Read', '\n')))[-5000:])
    if r.returncode: print(r.stderr[-4000:]); sys.exit(1)
    pack()
