"""The bike as its rider sees it, and the hands on it. Game axes: x right, y up, z back; origin between the wheels.
Hands: bumstrum's 'First Person arms' (CC BY 4.0), gloved, every finger closed until it touches the grip.
  blender -b -P blender/venice/bike.py -- [--view /abs/prefix]   -> public/venice/bike.binz, bike.json"""
import bpy, bmesh, sys, os, math, json, gzip, re
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; VIEW = ARGS[ARGS.index('--view') + 1] if '--view' in ARGS else None
# ---- the arm, and its grip, by the solver that already closes a hand on a steering wheel (tools/passo/blender/arms.py)
src = open(ROOT + '/tools/passo/blender/arms.py').read(); fr = next(l for l in src.split('\n') if l.startswith('def frame(')); src = (src[:src.index('# ---- the wheel\'s rim')] + fr + '\n').replace("f'{ROOT}/assets-src/passo/hands/e3c42c05.glb'", "f'{ROOT}/assets-src/venice/hands/e3c42c05.glb'").replace("os.path.abspath(__file__)", "os.path.abspath(ROOT_ + '/tools/passo/blender/x')")
G = dict(__name__='arms', ROOT_=ROOT, __file__=__file__); exec(compile(src, 'arms', 'exec'), G); P0, W, HEAD, ix, n_, hold, frame, near, move, rot, FL, un = (G[k] for k in ('P0', 'W', 'HEAD', 'ix', 'n', 'hold', 'frame', 'near', 'move', 'rot', 'FL', 'un')); me = G['me']; left = G['left']
GR = .0168
def grip(p): return np.hypot(p[:, 1], p[:, 2]) - GR       # the grip runs along x, its middle at the origin; the left hand: thumb side towards +x (the stem)
R = frame(np.array([.985, .05, .10]), np.array([.10, -.42, -.90])); nn = R @ n_; Q, Mg, Bg = hold(grip, R, -nn * .02, nn, -.12, (0, 0, 0, 0, 0))
def one(a): q = dict(Q); [q.__setitem__(ix['point' + str(k + 1)], rot(FL['point'], v)) for k, v in enumerate(a)]; return Bg @ G['skin'](q)
A0, A1 = np.arange(len(P0)), None; cover, pull = move(one((.34, .55, .30)), A0), move(one((.55, .98, .62)), A0); wrist, elbow, shoulder = (np.array((np.r_[HEAD[ix[k]], 1] @ Bg.T)[:3]) for k in ('wrist', 'elbow', 'arm'))
faces = np.array([p.vertices[:] if len(p.vertices) == 4 else (*p.vertices, p.vertices[-1]) for p in me.polygons if all(left[v] for v in p.vertices)]); NOUT = []
def normals(P, F):
    N = np.zeros_like(P); f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); [np.add.at(N, F[:, k], f) for k in range(4)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
ax = un(elbow - wrist); along = (cover - wrist) @ ax; hw = W[:, [i for k, i in ix.items() if k not in ('arm', 'elbow')]].sum(1); fw = W[:, ix['elbow']]; aw = W[:, ix['arm']]
N0 = normals(cover, faces); thick = np.where(along < .045, .0011, 0); cover = cover + N0 * thick[:, None]; pull = pull + normals(pull, faces) * thick[:, None]
keep = np.array([(along[f] < .066).all() for f in faces]); GF = faces[keep]                              # the glove, and its cuff; the rest of the arm is sleeve
# ---- parts of the bike
PARTS = {k: dict(p=[], n=[], c=[], m=[], w=[], q=[], i=[], u=[], k=0) for k in ('bars', 'fork', 'lower', 'wheel', 'rear', 'frame', 'arm', 'leg', 'crank', 'pedal')}
KIND = dict(paint=0, metal=1, rubber=2, tyre=3, glove=4, sleeve=5, plastic=6, carbon=7, cable=8, disc=9, trouser=10, shoe=11, decal=12, screen=13, jersey=14)
lin = lambda h: tuple((lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))
def put(part, P, N, F, col, kind, w=None, q=None, uv=None):
    d = PARTS[part]; k = d['k']; P = np.asarray(P, float); n = len(P); c = np.broadcast_to(np.array(lin(col) if isinstance(col, str) else col), (n, 3)) if not isinstance(col, np.ndarray) or col.ndim == 1 else col; d['p'].append(P); d['n'].append(np.asarray(N, float)); d['c'].append(c); d['m'].append(np.full(n, KIND[kind]))
    d['w'].append(np.zeros((n, 3)) if w is None else w); d['q'].append(P if q is None else q); d['u'].append(np.zeros((n, 2)) if uv is None else np.asarray(uv, float)); F = np.asarray(F)
    if F.shape[1] == 4: F = np.vstack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    d['i'].append(F + k); d['k'] += n
def obj(part, bm, col, kind, bevel=0, seg=3, sub=0, M=None, flat=False):
    me = bpy.data.meshes.new('t'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
    if M is not None: me.transform(M)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .6; b.harden_normals = not flat
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = sub
    for p in me.polygons: p.use_smooth = not flat
    if not flat: 
        try: me.set_sharp_from_angle(angle=.7)
        except Exception: pass
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); m.calc_loop_triangles(); L = np.array([t.loops[:] for t in m.loop_triangles]).ravel(); V = np.array([v.co[:] for v in m.vertices]); lv = np.array([l.vertex_index for l in m.loops]); cn = np.array([c.vector[:] for c in m.corner_normals])
    put(part, V[lv[L]], cn[L], np.arange(len(L)).reshape(-1, 3), col, kind); e.to_mesh_clear(); bpy.data.objects.remove(o)
def cube(part, c, s, col, kind, bevel=.002, M=None, seg=3, taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); 
    for v in bm.verts: k = 1 if taper is None else (taper if v.co.y > 0 else 1); v.co = Vector((v.co.x * s[0] * k, v.co.y * s[1], v.co.z * s[2] * k))
    T = Matrix.Translation(c) @ (M.to_4x4() if M else Matrix()); obj(part, bm, col, kind, bevel, seg, 0, T)
LAST = {}
def decal(part, f0, f1, a0, a1, rect, off=.00035, flip=False, nu=40, nv=10):
    """lettering laid on the tube that was swept last: from f0 to f1 along it, from a0 to a1 round it (.25 is on top); rect in the picture bike_c.webp"""
    G, Q, LL, m = LAST['P'], LAST['N'], LAST['L'], LAST['m']; n = len(G) // m; P, N, U, F = [], [], [], []
    for i in range(nu + 1):
        s = (f0 + (f1 - f0) * i / nu) * LL[-1]; j = int(min(n - 2, np.searchsorted(LL, s, 'right') - 1)); w = (s - LL[j]) / max(LL[j + 1] - LL[j], 1e-9)
        for e in range(nv + 1):
            a = ((a0 + (a1 - a0) * e / nv) % 1) * (m - 1); c = int(min(m - 2, a)); z = a - c; get = lambda A: (A[j * m + c] * (1 - z) + A[j * m + c + 1] * z) * (1 - w) + (A[j * m + m + c] * (1 - z) + A[j * m + m + c + 1] * z) * w; nn = get(Q); nn = nn / np.linalg.norm(nn); P.append(get(G) + nn * off); N.append(nn); u, v = i / nu, e / nv; u = 1 - u if flip else u; v = 1 - v if flip else v; U.append((rect[0] + (rect[2] - rect[0]) * u, rect[1] + (rect[3] - rect[1]) * v))
    F = np.array([(i * (nv + 1) + e, (i + 1) * (nv + 1) + e, (i + 1) * (nv + 1) + e + 1, i * (nv + 1) + e + 1) for i in range(nu) for e in range(nv)]); P = np.array(P); q = F[0]
    if np.cross(P[q[1]] - P[q[0]], P[q[3]] - P[q[0]]) @ N[q[0]] < 0: F = F[:, ::-1]
    put(part, P, N, F, '#ffffff', 'decal', uv=U)
BOX = lambda x0, y0, x1, y1: (x0 / 2048, 1 - y1 / 2048, x1 / 2048, 1 - y0 / 2048)
def sweep(part, pts, r, col, kind, k=16, smooth=4, ell=1., caps=True):
    """a tube through the points; r: radius, or one at each point"""
    pts = [Vector(p) for p in pts]; r = list(r) if hasattr(r, '__len__') else [r] * len(pts); n = len(pts); Pq, Rq = [], []
    for i in range(n - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(n - 1, i + 2)]
        for s in range(smooth): t = s / smooth; Pq.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)); Rq.append(r[i] * (1 - t) + r[i + 1] * t)
    Pq.append(pts[-1]); Rq.append(r[-1]); up = Vector((0, 1, 0)) if abs((pts[-1] - pts[0]).normalized().y) < .8 else Vector((0, 0, 1)); P, N, U, L = [], [], [], 0; x = None
    for i, p in enumerate(Pq):
        d = (Pq[min(len(Pq) - 1, i + 1)] - Pq[max(0, i - 1)]).normalized(); x = (d.cross(up) if x is None else x - d * x.dot(d)).normalized(); y = x.cross(d); L += (p - Pq[i - 1]).length if i else 0
        for j in range(k + 1): t = j / k * 2 * math.pi; o = x * math.cos(t) + y * math.sin(t) * ell; P.append(p + o * Rq[i]); N.append(o.normalized()); U.append((j / k, L))
    m = k + 1; LAST.update(P=np.array([tuple(q) for q in P]), N=np.array([tuple(q) for q in N]), L=np.array([U[i * m][1] for i in range(len(Pq))]), m=m); F = [(i * m + j, i * m + j + 1, i * m + m + j + 1, i * m + m + j) for i in range(len(Pq) - 1) for j in range(k)]; a = np.array(P); f = F[0]; fl = np.cross(a[f[1]] - a[f[0]], a[f[3]] - a[f[0]]) @ np.array(N[f[0]]) < 0; F = [q[::-1] for q in F] if fl else F; put(part, P, N, F, col, kind, uv=U)
    if caps:
        for e, s in ((0, -1), (len(Pq) - 1, 1)): d = (Pq[min(len(Pq) - 1, e + 1)] - Pq[max(0, e - 1)]).normalized() * s; ring = [P[e * m + j] for j in range(k)]; q = [[0, j, j + 1] for j in range(1, k - 1)]; q = q if (Vector(ring[1]) - Vector(ring[0])).cross(Vector(ring[2]) - Vector(ring[0])).dot(d) > 0 else [b[::-1] for b in q]; put(part, ring, [d] * k, q, col, kind)
def turn(part, prof, axis, at, col, kind, k=32):
    """prof: (radius, along the axis)"""
    ax = Vector(axis).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u); P, N = [], []; m = len(prof)
    for i in range(k + 1):
        t = i / k * 2 * math.pi; o = u * math.cos(t) + v * math.sin(t)
        for j, (r, h) in enumerate(prof): a, b = prof[max(0, j - 1)], prof[min(m - 1, j + 1)]; P.append(Vector(at) + o * r + ax * h); nn = o * (b[1] - a[1]) - ax * (b[0] - a[0]); N.append(nn.normalized() if nn.length > 1e-9 else o)
    put(part, P, N, [(i * m + j, i * m + m + j, i * m + m + j + 1, i * m + j + 1) for i in range(k) for j in range(m - 1)], col, kind)
BLACK, GREY, RED, GOLD, BONE = '#0c0d0e', '#5d6166', '#b8541f', '#b98a3a', '#0d4a50'      # black, grey, anodised copper, fork gold, the frame's petrol green
# steering axis: through the crown, 64 degrees
HA = math.radians(64); AX = Vector((0, math.sin(HA), math.cos(HA))); FH = Vector((0, -.34, -.64)); OFS = Vector((0, math.cos(HA), -math.sin(HA))) * -.046; on = lambda t, o=0.: FH + OFS + AX * t + Vector((0, math.cos(HA), -math.sin(HA))) * o
TOPT = .70; CL = on(TOPT + .028, .046)        # where the stem holds the bar
# bar: 780 wide, 25 up, 8 degrees back
bar = [(-.39, .048, .062), (-.30, .040, .049), (-.20, .030, .034), (-.12, .012, .014), (-.055, 0, 0), (0, 0, 0), (.055, 0, 0), (.12, .012, .014), (.20, .030, .034), (.30, .040, .049), (.39, .048, .062)]; B = [CL + Vector(p) for p in bar]
sweep('bars', B, [.0111, .0111, .0111, .014, .0175, .0175, .0175, .014, .0111, .0111, .0111], BLACK, 'carbon', 20, 6)
decal('bars', .345, .435, .06, .42, BOX(1024, 420, 1536, 520)); decal('bars', .565, .655, .06, .42, BOX(1536, 420, 2048, 520))
GD = {s: (B[10 if s > 0 else 0] - B[9 if s > 0 else 1]).normalized() for s in (1, -1)}; GC = {s: B[10 if s > 0 else 0] - GD[s] * .068 for s in (1, -1)}
for s in (1, -1):      # lock-on grips: a rib pattern, half waffle, alloy collars
    d = GD[s]; a = GC[s] - d * .066; prof = []
    for i in range(67): x = i * .002; rib = .0009 * (1 if (i % 4) < 2 else -1) if 6 < i < 60 else 0; prof.append((GR - .0006 + rib + (.0016 * math.exp(-((x - .132) / .008) ** 2)), x))
    turn('bars', prof, d, a, '#141516', 'rubber', 28); turn('bars', [(.0112, -.012), (.0192, -.0115), (.0196, -.009), (.0196, -.002), (.0185, 0), (.0165, .0005)], d, a, RED, 'metal', 28); turn('bars', [(.0165, .134), (.0185, .1345), (.0185, .139), (.0165, .1415), (0, .1418)], d, a, BLACK, 'plastic', 28)
    side = Vector((0, 1, 0)).cross(d).normalized() * (1 if s > 0 else 1); fwd = Vector((0, 0, -1)); fwd = (fwd - d * fwd.dot(d)).normalized(); dn = d.cross(fwd).normalized(); dn = dn if dn.y < 0 else -dn; inn = -d
    c = a + inn * .032                                   # brake: clamp, body, reservoir, lever
    turn('bars', [(.0112, -.007), (.0168, -.0068), (.0168, .0068), (.0112, .007)], d, c, BLACK, 'metal', 24); lv = (fwd * .82 + dn * .57).normalized(); q0 = c + lv * .022
    sweep('bars', [q0 + inn * .020, q0 + inn * .004 + lv * .002, q0 - inn * .022 + lv * .004, q0 - inn * .034 + lv * .008], [.0105, .0142, .0136, .0110], '#191b1d', 'metal', 20, 6); BM = Matrix((d * 1., Vector((0, 1, 0)) - d * d.y, -d.cross(Vector((0, 1, 0))))).transposed(); cube('bars', q0 - inn * .006 + lv * .002 + Vector((0, .0125, 0)), (.050, .013, .023), '#1c1e21', 'metal', .0045, BM); cube('bars', q0 - inn * .006 + lv * .002 + Vector((0, .0200, 0)), (.044, .0024, .0185), '#2a2d30', 'metal', .0010, BM); [turn('bars', [(.0021, 0), (.0024, .0016), (0, .0017)], Vector((0, 1, 0)), q0 - inn * (.006 + z) + lv * .002 + Vector((0, .0210, 0)), '#c0c4c8', 'metal', 8) for z in (-.018, .018)]; turn('bars', [(.0075, 0), (.0080, .003), (.0080, .010), (.0055, .012)], inn, q0 + inn * .018, RED, 'metal', 18)
    lp = [q0 - inn * .030 + lv * .012, q0 - inn * .050 + lv * .026, q0 - inn * .078 + lv * .031, q0 - inn * .100 + lv * .027, q0 - inn * .116 + lv * .031]; sweep('bars', lp, [.0065, .0052, .0046, .0050, .0062], '#8c9196', 'metal', 14, 6, .62); turn('bars', [(0, -.011), (.0042, -.0105), (.0042, .0105), (0, .011)], Vector((0, 1, 0)), lp[0], '#9a9ea3', 'metal', 14)
    hs = [q0 + inn * .028, q0 + inn * .070 + fwd * .020 + Vector((0, .006, 0)), CL + Vector((s * .110, .030, -.108)), CL + Vector((s * .042, .008, -.128)), on(TOPT - .10, .075) + Vector((-s * .020, 0, -.016)), on(TOPT - .22, .07) + Vector((-s * .034, 0, .0)), on(TOPT - .34, .05) + Vector((-s * .046, 0, .02))]; sweep('bars', hs, .0027, '#0c0c0d', 'cable', 10, 8); turn('bars', [(.0045, 0), (.0045, .012), (.003, .014)], (hs[1] - hs[0]).normalized(), hs[0], '#8c9196', 'metal', 12)
    if s > 0:            # shifter
        e = c + inn * .030; turn('bars', [(.0112, -.004), (.0155, -.004), (.0155, .004), (.0112, .004)], d, e, BLACK, 'plastic', 20); cube('bars', e - Vector((0, .020, 0)) + fwd * .012, (.030, .020, .030), '#131416', 'plastic', .006); sweep('bars', [e - Vector((0, .018, 0)) + fwd * .010, e - Vector((0, .025, -.002)) - inn * .005, e - Vector((0, .0275, -.012)) - inn * .011], [.0052, .0046, .0050], '#1b1d20', 'metal', 12, 4, .7); cube('bars', e - Vector((0, .028, -.014)) - inn * .012, (.024, .004, .016), '#2a2c2f', 'plastic', .0018, Matrix.Rotation(.3, 3, 'X')); cube('bars', e - Vector((0, .024, .016)) - inn * .006, (.012, .004, .014), '#2a2c2f', 'plastic', .0015)
        sweep('bars', [e - Vector((0, .02, 0)) + fwd * .026, CL + Vector((.115, -.012, -.055)), CL + Vector((.035, -.055, -.062)), on(TOPT - .24, .03) + Vector((.03, 0, 0)), on(TOPT - .34, -.02) + Vector((.03, 0, .06))], .0023, '#0a0a0b', 'cable', 10, 8)
    else:
        e = c + inn * .028; turn('bars', [(.0112, -.004), (.0150, -.004), (.0150, .004), (.0112, .004)], d, e, BLACK, 'metal', 20); sweep('bars', [e - Vector((0, .014, 0)), e - Vector((0, .022, -.012)) - inn * .010, e - Vector((0, .024, -.022)) - inn * .020], [.0045, .004, .0055], '#1b1d20', 'metal', 12, 4, .6)
        sweep('bars', [e - Vector((0, .012, 0)) + fwd * .008, CL + Vector((-.105, -.02, -.045)), CL + Vector((-.03, -.06, -.05)), on(TOPT - .25, .02) + Vector((-.028, 0, .01)), on(TOPT - .36, -.02) + Vector((-.028, 0, .07))], .0022, '#0a0a0b', 'cable', 10, 8)
# stem, its face plate and bolts, top cap, spacers, headset
RX = Matrix.Rotation(math.pi / 2 - HA, 3, 'X'); T = on(TOPT + .012); turn('fork', [(0, .046), (.0145, .0458), (.0178, .044), (.0182, .041)], AX, T, RED, 'metal', 32); turn('fork', [(0, .0475), (.0042, .0475), (.0042, .0455)], AX, T, '#202224', 'metal', 6); turn('fork', [(.0182, .040), (.0205, .038), (.0205, -.002), (.0182, -.004), (.0182, -.024), (.0225, -.026), (.025, -.034)], AX, T, '#101113', 'metal', 32)
NF = Vector((0, math.cos(HA), -math.sin(HA))); XA = Vector((1, 0, 0)); SG = '#26292c'      # the stem: a clamp turned round the bar, two arms back to the steerer, eight titanium bolts
turn('fork', [(.0162, -.0255), (.0215, -.0255), (.0228, -.0242), (.0228, -.0155), (.0212, -.0145), (.0212, .0145), (.0228, .0155), (.0228, .0242), (.0215, .0255), (.0162, .0255)], XA, CL, SG, 'metal', 40)
for x in (-.0185, .0185):
    cube('fork', (T + CL) / 2 + Vector((x * .72, 0, 0)) + AX * .008, (.0105, .032, .048), SG, 'metal', .0035, RX); cube('fork', CL + Vector((x, 0, 0)) + NF * .0165, (.0125, .050, .014), SG, 'metal', .0040, RX); cube('fork', CL + Vector((x, 0, 0)) + NF * .0060, (.0132, .0545, .0012), '#050506', 'metal', .0003, RX)
    for y in (-.0195, .0195): turn('fork', [(.0048, -.002), (.0048, .0015), (.0040, .0022), (.0022, .0022), (.0020, .0004), (0, .0004)], NF, CL + NF * .0235 + AX * y + Vector((x, 0, 0)), '#c9b48c', 'metal', 12)
    turn('fork', [(.0048, -.002), (.0048, .0015), (.0040, .0022), (.0022, .0022), (.0020, .0004), (0, .0004)], XA if x > 0 else -XA, T + AX * (.026 if x > 0 else .006) + Vector((.0215 if x > 0 else -.0215, 0, .013)), '#c9b48c', 'metal', 12)
turn('fork', [(.0205, .038), (.0222, .036), (.0222, -.002), (.0205, -.004)], AX, T, SG, 'metal', 36)
CP = T + AX * .0478; e1 = Vector((1, 0, 0)); e2 = Vector((0, 0, 1)); e2 = (e2 - AX * e2.dot(AX)).normalized(); put('fork', [CP - e1 * .0125 + e2 * .0125, CP + e1 * .0125 + e2 * .0125, CP + e1 * .0125 - e2 * .0125, CP - e1 * .0125 - e2 * .0125], [AX] * 4, [(0, 1, 2, 3)], '#ffffff', 'decal', uv=[(BOX(1024, 540, 1224, 740)[0], BOX(1024, 540, 1224, 740)[1]), (BOX(1024, 540, 1224, 740)[2], BOX(1024, 540, 1224, 740)[1]), (BOX(1024, 540, 1224, 740)[2], BOX(1024, 540, 1224, 740)[3]), (BOX(1024, 540, 1224, 740)[0], BOX(1024, 540, 1224, 740)[3])])
# a riding computer out in front of the bar, its face to the rider
GN = Vector((0, .80, .60)).normalized(); GM = Matrix.Rotation(math.atan2(GN.z, GN.y), 3, 'X'); GP = CL + Vector((0, .034, -.052)); cube('fork', CL + Vector((0, .014, -.034)), (.016, .008, .044), '#141517', 'plastic', .003, Matrix.Rotation(-.35, 3, 'X')); cube('fork', GP, (.056, .0145, .086), '#17191b', 'plastic', .0055, GM, 4); ge = GM @ Vector((0, 0, 1)); GQ = GP + GN * .00765; put('fork', [GQ - e1 * .0235 + ge * .034, GQ + e1 * .0235 + ge * .034, GQ + e1 * .0235 - ge * .036, GQ - e1 * .0235 - ge * .036], [GN] * 4, [(0, 1, 2, 3)], '#ffffff', 'screen', uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
for x in (-.0292, .0292): cube('fork', GP + Vector((x, 0, 0)) + ge * .012, (.0024, .005, .016), RED, 'plastic', .0009, GM)
# crown and stanchions, then the lowers that slide on them
CR = on(.475, 0); cube('fork', CR + AX * .012, (.158, .044, .050), '#0e0f11', 'metal', .014, RX); turn('fork', [(.026, .02), (.022, .06), (.0195, .10)], AX, CR, '#0e0f11', 'metal', 28)
FO = Vector((0, math.cos(HA), -math.sin(HA))) * .0
for x in (-.066, .066):
    a = on(.215) + Vector((x, 0, 0)); sweep('fork', [a, on(.48) + Vector((x, 0, 0))], .0178, GOLD, 'metal', 28, 2); turn('fork', [(.0178, 0), (.0195, .001), (.0195, .010), (.012, .013), (0, .0135)], AX, on(.492) + Vector((x, 0, 0)), RED if x > 0 else '#20242a', 'metal', 24)
    sweep('lower', [on(-.03, .0) + Vector((x, 0, 0)), on(.04) + Vector((x, 0, 0)), on(.26) + Vector((x, 0, 0)), on(.300) + Vector((x, 0, 0))], [.017, .0215, .0228, .0232], '#15171a', 'paint', 24, 5); turn('lower', [(.0232, 0), (.0238, .004), (.0205, .008), (.0180, .008)], AX, on(.300) + Vector((x, 0, 0)), '#050505', 'rubber', 24); cube('lower', FH + Vector((x * 1.02, 0, 0)), (.020, .036, .036), '#15171a', 'metal', .008)
sweep('lower', [on(.285, .012) + Vector((-.066, 0, 0)), on(.335, .024) + Vector((-.045, 0, 0)), on(.352, .028), on(.335, .024) + Vector((.045, 0, 0)), on(.285, .012) + Vector((.066, 0, 0))], [.014, .0115, .0105, .0115, .014], '#15171a', 'paint', 16, 6, .8)
cube('lower', FH + Vector((-.066, .055, .036)), (.022, .062, .032), RED, 'metal', .006); sweep('lower', [FH + Vector((-.07, .09, .04)), on(.18, -.03) + Vector((-.082, 0, 0)), on(.30, -.028) + Vector((-.075, 0, 0))], .0026, '#0a0a0b', 'cable', 8, 6)
# wheels: tyre with real blocks, rim, spokes, hub, disc
def wheel(part, front):
    RT, r = .334, .031; k = 96; prof = [(RT - .020 + 0, -.022), (RT - .010, -.0285), (RT + .006, -.0305), (RT + .020, -.0255), (RT + .028, -.0145), (RT + .0305, 0), (RT + .028, .0145), (RT + .020, .0255), (RT + .006, .0305), (RT - .010, .0285), (RT - .020, .022)]; turn(part, prof, Vector((1, 0, 0)), (0, 0, 0), '#101112', 'tyre', k)
    turn(part, [(RT - .0215, -.0165), (RT - .0165, -.0168), (RT - .0165, -.0185), (RT - .022, -.0185), (RT - .036, -.0125), (RT - .041, 0), (RT - .036, .0125), (RT - .022, .0185), (RT - .0165, .0185), (RT - .0165, .0168)], Vector((1, 0, 0)), (0, 0, 0), '#0d0e10', 'carbon', k)
    P, N, F = [], [], []
    def block(t, x, w, l, h, lean, base):
        c, s = math.cos(t), math.sin(t); o = Vector((0, s, c)); f = Vector((0, c, -s)); X = Vector((1, 0, 0)); up = (o * math.cos(lean) + X * math.sin(lean)).normalized(); sx = (X * math.cos(lean) - o * math.sin(lean)); q = o * base + X * x; v = [q + sx * a * w * z + f * b * l * z + up * e for e, z in ((-.003, 1.12), (h, .92)) for a, b in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))]
        for a in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            g = [v[i] for i in a]; nn = (g[1] - g[0]).cross(g[2] - g[0]).normalized(); g = g if nn.dot(sum(g, Vector()) / 4 - (q + up * h * .3)) > 0 else g[::-1]; nn = (g[1] - g[0]).cross(g[2] - g[0]).normalized(); i0 = len(P); P.extend(g); N.extend([nn] * 4); F.append((i0, i0 + 1, i0 + 2, i0 + 3))
    n = 58
    for i in range(n):
        t = i / n * 2 * math.pi; 
        if i % 2: [block(t, x, .0105, .016, .0042, 0, RT + .0297) for x in (-.0068, .0068)]
        else: block(t, 0, .009, .019, .0044, 0, RT + .0302); [block(t, x, .008, .013, .0040, .55 * np.sign(x), RT + .0272) for x in (-.0152, .0152)]
        for s in (-1, 1): block(t + (.027 if i % 2 else 0), s * .0268, .0115, .0185 if i % 2 else .014, .0055, 1.02 * s, RT + .0190)
    put(part, P, N, F, '#1a1b1c', 'tyre')
    for i in range(28):
        t = i / 28 * 2 * math.pi; sd = 1 if i % 2 else -1; cr = .72 * (1 if (i // 2) % 2 else -1); a = Vector((sd * .030, math.cos(t + cr) * .029, math.sin(t + cr) * .029)); b = Vector((sd * .003, math.cos(t) * (RT - .037), math.sin(t) * (RT - .037))); sweep(part, [a, b], .00095, '#2b2d30', 'metal', 6, 1, 1, False); turn(part, [(.0022, 0), (.0020, .012)], (a - b).normalized(), b, RED, 'metal', 6)
    turn(part, [(.010, -.046), (.017, -.045), (.030, -.034), (.030, -.031), (.016, -.024), (.015, 0), (.016, .024), (.030, .031), (.030, .034), (.017, .045), (.010, .046)], Vector((1, 0, 0)), (0, 0, 0), '#17181a', 'metal', 32)
    bm = bmesh.new(); sx = -.040; o, i_ = [], []
    for j in range(72): t = j / 72 * 2 * math.pi; w = .101 + .0022 * math.sin(t * 12); o.append((sx, math.cos(t) * w, math.sin(t) * w)); i_.append((sx, math.cos(t) * .080, math.sin(t) * .080))
    put(part, o + i_, [(-1, 0, 0)] * 144, [(j, (j + 1) % 72, 72 + (j + 1) % 72, 72 + j) for j in range(72)], '#8f9498', 'disc'); put(part, [(x + .0018, y, z) for x, y, z in o + i_], [(1, 0, 0)] * 144, [(72 + j, 72 + (j + 1) % 72, (j + 1) % 72, j) for j in range(72)], '#8f9498', 'disc'); bm.free()
    for j in range(6): t = j / 6 * 2 * math.pi; sweep(part, [(sx, math.cos(t) * .022, math.sin(t) * .022), (sx, math.cos(t + .28) * .052, math.sin(t + .28) * .052), (sx, math.cos(t + .42) * .083, math.sin(t + .42) * .083)], .0036, '#17181a', 'metal', 8, 3, .4, False)
wheel('wheel', True)
# frame: head tube, down tube, top tube with its flash of red, seat, back end
HT0, HT1 = on(.535), on(TOPT - .02); turn('frame', [(.0295, 0), (.031, .006), (.027, .03), (.0255, .07), (.027, HT1.length * 0 + (HT1 - HT0).length - .02), (.0275, (HT1 - HT0).length)], AX, HT0, BONE, 'paint', 32); BB = Vector((0, -.365, .115)); ST = Vector((0, .02, .235))
sweep('frame', [HT0 + Vector((0, .010, .01)), HT0 + Vector((0, -.055, .09)), BB + Vector((0, .20, -.12)), BB + Vector((0, .02, -.01))], [.027, .031, .032, .034], BONE, 'paint', 32, 10, 1.12); [decal('frame', .22, .80, a, a + .20, BOX(1024, 160, 2048, 420), .0004, fl) for a, fl in ((.90, False), (.40, True))]
sweep('frame', [HT1 + Vector((0, -.026, .004)), HT1 + Vector((0, -.036, .045)), HT1 + Vector((0, -.052, .10)), HT1 + Vector((0, -.088, .19)), HT1 + Vector((0, -.125, .27)), ST + Vector((0, .0, -.02)), ST + Vector((0, -.02, .02))], [.0262, .0235, .0205, .0190, .0182, .0178, .0175], BONE, 'paint', 32, 8, .80); decal('frame', .10, .64, .10, .40, BOX(1024, 0, 2048, 160))
turn('frame', [(.0280, 0), (.0300, .0015), (.0300, .0065), (.0280, .008)], AX, HT1 - AX * .010, '#17191b', 'metal', 32)
sweep('frame', [BB, ST + Vector((0, .02, .015))], .0185, BONE, 'paint', 20, 3); sweep('frame', [ST, ST + Vector((0, .115, .045))], .0155, '#0f1012', 'metal', 20, 3)
sweep('frame', [ST + Vector((0, .135, -.09)), ST + Vector((0, .142, -.02)), ST + Vector((0, .145, .06)), ST + Vector((0, .160, .125))], [.019, .026, .052, .066], '#101112', 'plastic', 22, 7, .34)
for x in (-.045, .045): sweep('frame', [BB + Vector((x * .5, .10, .03)), Vector((x, -.29, .40)), Vector((x * 1.35, -.34, .60))], [.017, .012, .011], BONE, 'paint', 14, 5); sweep('frame', [ST + Vector((x * .4, -.09, .0)), Vector((x, -.14, .40)), Vector((x * 1.35, -.33, .60))], [.012, .0105, .010], BONE, 'paint', 14, 5)
# ---- the arm as it was made: gloves with their stitching, bare fingertips, a sleeve in folds; its own pictures go with it (rider_*.webp)
me.calc_loop_triangles(); lt = np.array([q.loops[:] for q in me.loop_triangles if all(left[v] for v in q.vertices)]); lv = np.array([l.vertex_index for l in me.loops]); uvs = np.array([u.uv[:] for u in me.uv_layers[0].data])
key = np.c_[lv, np.round(uvs * 8192)].astype(np.int64); _, fi, inv = np.unique(key[lt.ravel()], axis=0, return_index=True, return_inverse=True); lp = lt.ravel()[fi]; AF = inv.reshape(-1, 3); vi = lv[lp]
def tnorm(P): N = np.zeros_like(P); T3 = lv[lt]; f = np.cross(P[T3[:, 1]] - P[T3[:, 0]], P[T3[:, 2]] - P[T3[:, 0]]); [np.add.at(N, T3[:, k], f) for k in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
# which piece of the picture each corner lies in: islands of the unwrapping, told apart by where on the arm they are
par = np.arange(len(lp))
def root(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for q in AF: r0 = root(q[0]); par[root(q[1])] = r0; par[root(q[2])] = r0
isl = np.array([root(x) for x in range(len(lp))]); al = along[vi]; slv = np.zeros(len(lp), bool)
for k in np.unique(isl):
    q = isl == k; print('ISLAND', q.sum(), 'along', al[q].min().round(3), al[q].max().round(3), 'uv', uvs[lp][q].min(0).round(2), uvs[lp][q].max(0).round(2))
    if al[q].max() > .12: slv[q] = True
AN = tnorm(cover); wt = np.c_[hw, fw, aw][vi]; col = np.where(slv[:, None], np.array([[1., 1, 1]]), np.array([[.5, .5, .5]]))
keep = np.array([not slv[q[0]] or al[q].max() < .012 for q in AF]); BACK = np.array(R @ -n_); hf, ha = np.array(R @ G['f']), np.array(R @ G['a'])
put('arm', cover[vi], AN[vi], AF[keep], col, 'glove', wt, pull[vi], np.c_[uvs[lp][:, 0], uvs[lp][:, 1]])
hand = [(uvs[lp][x][0], uvs[lp][x][1], (cover[vi[x]] - wrist) @ hf, (cover[vi[x]] - wrist) @ ha, AN[vi[x]] @ BACK, float(slv[x]), float(isl[x])) for x in range(len(lp))]
# ---- legs: riding trousers hung on a bent leg and let fall by the cloth solver, a shoe under each; hip, knee and ankle are the joints
HIP, KNEE, ANK = Vector((0, 0, 0)), Vector((0, .10, -.42)), Vector((0, -.285, -.255)); sc = bpy.context.scene
def cap(pts, rad, k=28, m=10):
    P = []; pts = [Vector(p) for p in pts]; F = []
    seq = [(pts[i].lerp(pts[i + 1], s / m), rad[i] * (1 - s / m) + rad[i + 1] * (s / m)) for i in range(len(pts) - 1) for s in range(m)] + [(pts[-1], rad[-1])]
    for _ in range(3): seq = [seq[0]] + [((seq[i - 1][0] + seq[i][0] * 2 + seq[i + 1][0]) / 4, seq[i][1]) for i in range(1, len(seq) - 1)] + [seq[-1]]
    for i, (p, r) in enumerate(seq):
        d = (seq[min(len(seq) - 1, i + 1)][0] - seq[max(0, i - 1)][0]).normalized(); x = Vector((1, 0, 0)); y = d.cross(x).normalized()
        for j in range(k): a = j / k * 2 * math.pi; P.append(p + x * math.cos(a) * r + y * math.sin(a) * r)
    for i in range(len(seq) - 1): F += [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for j in range(k)]
    return P, F, seq
def solid(name, P, F): me2 = bpy.data.meshes.new(name); me2.from_pydata([tuple(p) for p in P], [], F); me2.update(); o = bpy.data.objects.new(name, me2); sc.collection.objects.link(o); return o
WAY = [HIP + Vector((0, 0, .02)), HIP.lerp(KNEE, .5) + Vector((0, .012, 0)), KNEE, KNEE.lerp(ANK, .4) + Vector((0, 0, .022)), ANK]
P, F, _ = cap(WAY, [.085, .076, .060, .056, .040], 32, 10); body = solid('leg', P, F); body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .004; body.collision.cloth_friction = 12
CACHE = ROOT + '/assets-src/venice/build/leg_cloth.npy'      # delete it to hang the cloth again
KK = 64; P, F, seq = cap(WAY, [.104, .100, .084, .078, .050], KK, 30); cl = solid('trouser', P, F); nr = len(seq); vg = cl.vertex_groups.new(name='pin'); vg.add([j for i in (0, 1, nr - 2, nr - 1) for j in range(i * KK, i * KK + KK)], 1, 'ADD')
cm = cl.modifiers.new('cl', 'CLOTH'); cs = cm.settings; cs.quality = 5; cs.mass = .22; cs.tension_stiffness = 22; cs.compression_stiffness = 14; cs.shear_stiffness = 6; cs.bending_stiffness = .35; cs.vertex_group_mass = 'pin'; cs.use_dynamic_mesh = False; cm.collision_settings.distance_min = .004; cm.collision_settings.use_self_collision = False; cm.collision_settings.self_distance_min = .003; cs.effector_weights.gravity = 1.; sc.gravity = (0, -9.81, 0)
cs.shrink_min = -.07        # a size too long, so it has something to fold
sc.frame_start = 1; sc.frame_end = 46; cm.point_cache.frame_end = 46
if not os.path.exists(CACHE):
    for f_ in range(1, 47): sc.frame_set(f_)
    np.save(CACHE, np.array([v.co[:] for v in cl.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]))
LP = np.load(CACHE); print('CLOTH moved', np.abs(LP - np.array([tuple(p) for p in P])).max().round(3))
LF = np.array(F); LN = normals(LP, LF); fl_ = np.cross(LP[LF[0][1]] - LP[LF[0][0]], LP[LF[0][3]] - LP[LF[0][0]]) @ (LP[LF[0][0]] - np.array(seq[0][0])) < 0
if fl_: LF = LF[:, ::-1]; LN = -LN
arc = np.array([i // KK / (nr - 1) for i in range(len(LP))]); lw = np.clip((arc - .5) / .12 * .5 + .5, 0, 1); lw = lw * lw * (3 - 2 * lw); an = np.array([(i % KK) / KK for i in range(len(LP))])
LC = np.tile(np.array(lin('#2b2f33')), (len(LP), 1)); LC[(arc > .43) & (arc < .60) & (np.abs(((an + .25) % 1) - .5) < .17)] = np.array(lin('#1c1f22')); put('leg', LP, LN, LF, LC, 'trouser', np.c_[1 - lw, lw, 0 * lw], None, np.c_[an * .55, arc * .85])
def bulk(part, rows, col, kind, w):       # a shape through outlines: (z, half width, bottom, top) from heel to toe
    k = 28; P = []; 
    for z, hwid, y0, y1 in rows:
        for j in range(k): a = j / k * 2 * math.pi; ca, sa = math.cos(a), math.sin(a); e = .62; P.append(ANK + Vector((hwid * abs(ca) ** e * (1 if ca > 0 else -1), (y0 + y1) / 2 + (y1 - y0) / 2 * abs(sa) ** e * (1 if sa > 0 else -1), z)))
    n = len(rows); F = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n - 1) for j in range(k)]; P = np.array([tuple(p) for p in P]); F = np.array(F); N = normals(P, F); c = P.mean(0)
    if ((P - c) * N).sum(1).mean() < 0: F = F[:, ::-1]; N = -N
    put(part, P, N, F, col, kind, np.tile(np.array(w, float), (len(P), 1)), None, np.c_[P[:, 0] * 4, P[:, 2] * 4])
UPPER = [(.075, .004, -.05, -.03), (.072, .026, -.07, .02), (.055, .036, -.078, .045), (.02, .040, -.080, .052), (-.02, .042, -.080, .045), (-.06, .045, -.080, .012), (-.10, .049, -.080, -.008), (-.14, .050, -.080, -.022), (-.175, .045, -.078, -.034), (-.198, .030, -.074, -.046), (-.206, .006, -.066, -.056)]
bulk('leg', UPPER, '#1a1b1d', 'shoe', (0, 0, 1)); bulk('leg', [(z * 1.02, w * 1.07, -.094, -.076) for z, w, _, _ in UPPER], '#b8b2a4', 'rubber', (0, 0, 1))
for i in range(6): z = -.045 - i * .016; y = .024 - i * .0095; sweep('leg', [ANK + Vector((-.026, y - .012, z)), ANK + Vector((-.012, y - .001, z - .004)), ANK + Vector((.012, y - .001, z - .004)), ANK + Vector((.026, y - .012, z))], .0024, '#d8d4c8', 'cable', 8, 3); PARTS['leg']['w'][-1][:] = (0, 0, 1); PARTS['leg']['w'][-2][:] = (0, 0, 1); PARTS['leg']['w'][-3][:] = (0, 0, 1)
L_1 = float(np.linalg.norm(elbow - wrist))
# ---- the jersey's sleeve: cut loose, half a hand too long, hung on the arm by the same solver
cr = np.linalg.norm((cover - wrist) - ((cover - wrist) @ ax)[:, None] * ax, axis=1); gv = np.zeros(len(cover), bool); gv[vi[slv]] = True; cuffr = float(np.percentile(cr[gv & (along > .004) & (along < .016)], 75)); print('CUFF', round(cuffr, 4)); Wv, Ev, Sv = Vector(wrist), Vector(elbow), Vector(shoulder); dv = (Ev - Wv).normalized(); S2 = Sv + (Sv - Ev).normalized() * .02; A_WAY = [Wv + dv * -.004, Wv.lerp(Ev, .30), Wv.lerp(Ev, .68), Ev, Ev.lerp(Sv, .5), S2]; SC = ROOT + '/assets-src/venice/build/sleeve_cloth.npy'
def tubeway(way, rad, k, m): return cap(way, rad, k, m)
P, F, _ = tubeway(A_WAY, [min(cuffr, .040) - .002, .0385, .0450, .0430, .0510, .0580], 32, 8); aobj = solid('armbody', P, F); aobj.modifiers.new('c', 'COLLISION'); aobj.collision.thickness_outer = .003; aobj.collision.cloth_friction = 14; KS = 72; P, F, sq2 = tubeway(A_WAY, [min(cuffr, .040) + .0025, .0500, .0585, .0600, .0660, .0720], KS, 22); so = solid('sleeve', P, F); nr2 = len(sq2); vg = so.vertex_groups.new(name='pin'); vg.add([j for i in (0, 1, 2, nr2 - 2, nr2 - 1) for j in range(i * KS, i * KS + KS)], 1, 'ADD')
cm = so.modifiers.new('cl', 'CLOTH'); cs = cm.settings; cs.quality = 6; cs.mass = .14; cs.tension_stiffness = 16; cs.compression_stiffness = 9; cs.shear_stiffness = 4; cs.bending_stiffness = .12; cs.vertex_group_mass = 'pin'; cm.collision_settings.distance_min = .003; cm.collision_settings.use_self_collision = False; cs.shrink_min = -.10; cm.point_cache.frame_end = 40
if not os.path.exists(SC):
    for o_ in (cl, body): o_.modifiers.clear()
    for f_ in range(1, 41): sc.frame_set(f_)
    np.save(SC, np.array([v.co[:] for v in so.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]))
JP = np.load(SC); print('SLEEVE moved', np.abs(JP - np.array([tuple(p) for p in P])).max().round(3)); JF = np.array(F); JN = normals(JP, JF)
if np.cross(JP[JF[0][1]] - JP[JF[0][0]], JP[JF[0][3]] - JP[JF[0][0]]) @ (JP[JF[0][0]] - np.array(sq2[0][0])) < 0: JF = JF[:, ::-1]; JN = -JN
RW = np.array([i // KS for i in range(len(JP))]); AR = RW / (nr2 - 1); CL_ = np.array([i % KS for i in range(len(JP))]) / KS; tl = np.array([(Vector(sq2[r_][0]) - Wv).dot(dv) for r_ in range(nr2)]); bw_ = 1 / (1 + np.exp(-(tl[RW] - L_1) / .020)); JW = np.c_[np.clip(1 - tl[RW] / .03, 0, 1) * .85, 0 * bw_, bw_]; JW[:, 1] = 1 - JW[:, 0] - JW[:, 2]
hem = (RW < 4); JP2 = JP + JN * np.where(RW == 3, .0016, np.where(RW < 3, .0010, 0))[:, None]; seam = [(i, 0) for i in range(nr2)]; dup = np.arange(nr2) * KS; k0 = len(JP2); JP3 = np.vstack([JP2, JP2[dup]]); JN3 = np.vstack([JN, JN[dup]]); JW3 = np.vstack([JW, JW[dup]]); JU = np.vstack([np.c_[CL_ * .5, 1 - AR], np.c_[np.full(nr2, .5), 1 - np.arange(nr2) / (nr2 - 1)]]); JF3 = np.array([[(k0 + v // KS) if (v % KS == 0 and max(u % KS for u in q) == KS - 1) else v for v in q] for q in JF.tolist()])
put('arm', JP3, JN3, JF3, '#ffffff', 'jersey', JW3, None, JU)
# ---- cranks and pedals (turning about the bottom bracket)
X = Vector((1, 0, 0)); turn('crank', [(.012, -.075), (.0185, -.074), (.0185, -.050), (.012, -.049), (.012, .049), (.0185, .050), (.0185, .074), (.012, .075)], X, (0, 0, 0), '#121315', 'metal', 28)
for s in (1, -1): sweep('crank', [Vector((s * .066, 0, 0)), Vector((s * .068, -s * .05, 0)), Vector((s * .072, -s * .12, 0)), Vector((s * .074, -s * .172, 0))], [.0175, .0135, .012, .0145], '#131416', 'metal', 18, 6, .62)
ring = [(.030, .043), (.062, .0435), (.0625, .0465), (.030, .047)]; turn('crank', ring, X, (0, 0, 0), '#26282b', 'metal', 48)
for i in range(32): a = i / 32 * 2 * math.pi; cube('crank', Vector((.045, math.cos(a) * .0645, math.sin(a) * .0645)), (.0032, .0062, .0062), '#2b2d30', 'metal', .0008, Matrix.Rotation(a, 3, 'X').inverted(), 1)
cube('pedal', Vector((0, 0, 0)), (.100, .013, .022), '#15171a', 'metal', .004); [cube('pedal', Vector((0, 0, z)), (.104, .014, .012), RED, 'metal', .003) for z in (-.046, .046)]; [cube('pedal', Vector((x, 0, 0)), (.012, .014, .100), RED, 'metal', .003) for x in (-.048, .048)]
for x in (-.046, .046):
    for z in (-.044, -.015, .015, .044): turn('pedal', [(.0022, -.0125), (.0022, .0125)], Vector((0, 1, 0)), (x, 0, z), '#c4c8cc', 'metal', 6)
# ---- the pictures for the arm: seams and wrinkles as they came, the sleeve dyed
sys.path.insert(0, ROOT + '/assets-src/venice/blpy'); import cv2
IM = {}
for im in bpy.data.images:
    if im.size[0] < 256: continue
    a = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], -1)[::-1, :, :3]; m_ = a.mean((0, 1)); k = 'n' if m_[2] > .85 and abs(m_[0] - .5) < .1 else 'r' if m_[0] > .85 else 'c'; IM[k] = a; print('IMAGE', im.name, im.size[:], im.colorspace_settings.name, m_.round(2), k)
np.savez(ROOT + '/assets-src/venice/build/arm_tex.npz', hand=np.array(hand, np.float32), faces=AF, slv_uv=uvs[lp][AF[slv[AF[:, 0]]]], **IM)
# ---- corners' own shade, then out
info, blob, at = {}, [], 0; every = []
for name, d in PARTS.items():
    if not d['k']: continue
    P, N, C, Mk, Wt, Q2, U, I = (np.concatenate(d[k]) for k in ('p', 'n', 'c', 'm', 'w', 'q', 'u', 'i')); key = np.round(np.c_[P * 1e5, N * 50, C * 200, Mk, U * 1e3]).astype(np.int64); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.ravel()[I]; P, N, C, Mk, Wt, Q2, U = (a[fi] for a in (P, N, C, Mk, Wt, Q2, U)); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; every.append((name, P, N, I))
    T_ = BVHTree.FromPolygons([tuple(v) for v in P], [tuple(int(x) for x in f) for f in I]); rng = np.random.default_rng(1); dirs = rng.normal(size=(20, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True); ao = np.ones(len(P))
    for j, (p, n) in enumerate(zip(P, N)):
        hit = 0; o = Vector(p) + Vector(n) * .0012
        for dd in dirs: v = Vector(dd if dd @ n > 0 else -dd); hit += T_.ray_cast(o, v, .06)[0] is not None
        ao[j] = 1 - hit / 20
    rec = np.zeros(len(P), dtype=[('p', '<f4', 3), ('n', 'i1', 4), ('c', 'u1', 4), ('q', '<f4', 3), ('w', 'u1', 4), ('u', '<f4', 2)]); rec['p'] = P; rec['n'][:, :3] = np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9) * 127); rec['n'][:, 3] = Mk; rec['c'] = np.c_[np.clip(C, 0, 1) ** (1 / 2.2) * 255, ao * 255].astype(np.uint8); rec['q'] = Q2; rec['w'][:, :3] = np.round(Wt / np.maximum(Wt.sum(1, keepdims=True), 1e-9) * 255); rec['u'] = U
    b = rec.tobytes() + I.astype('<u4').tobytes(); info[name] = dict(n=len(P), i=I.size, at=at); at += len(b); blob.append(b); print('PART', name, len(P), I.size // 3)
v3 = lambda v: [round(float(x), 5) for x in v]; info['_'] = dict(axis=v3(AX), pivot=v3(on(.5)), hub=v3(FH), grip=v3(GC[-1]), gripd=v3(-GD[-1]), wrist=v3(wrist), elbow=v3(elbow), shoulder=v3(shoulder), hip=v3(HIP), knee=v3(KNEE), ankle=v3(ANK), bb=v3(BB), stride=44)
open(ROOT + '/public/venice/bike.binz', 'wb').write(gzip.compress(b''.join(blob), 9)); json.dump(info, open(ROOT + '/public/venice/bike.json', 'w')); print('BIKE', os.path.getsize(ROOT + '/public/venice/bike.binz') // 1024, 'KB', info['_'])
