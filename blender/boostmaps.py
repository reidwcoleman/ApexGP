# Boostball's two worlds, everything that stands beyond the walls. Metres, z up, in the game's own frame
# (blue's goal at -y, orange's at +y; the walls at x = +-40.96, y = +-51.2, the goals back to 60).
# Each thing is modelled once and set out as linked duplicates, so the file holds one mesh and many
# places; the game draws every mesh instanced.
#   blender -b --python blender/boostmaps.py -- park|tokyo   ->  public/boost/<map>.glb
# The material's NAME says how the game shades it (src/boost/render/world.ts):
#   solid  colour from the vertices, alpha = gloss          leaf   leaf cards (uv: leaves.webp)
#   win    a facade, uv in metres, alpha = window style     glow   a light, alpha = strength
#   sign   uv into signs.webp                               lamp   floodlights (on after dark)
#   cloth  banners, waving, uv 0..1                         screen the live scoreboard
#   video  the big city screens, uv 0..1                    people the crowd (alpha 1 = shirt)
#   holo   holograms                                        hedge  clipped hedges
# Objects named d_* are left out in Chromebook mode.
import bpy, sys, os, math, random
from mathutils import Vector, Matrix

WHICH = sys.argv[sys.argv.index('--') + 1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'boost', WHICH + '.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
TAU = math.pi * 2
R = random.Random(41 if WHICH == 'park' else 77)
MATS = {}
MESH = {}


def mat(name):
    if name not in MATS:
        MATS[name] = bpy.data.materials.new(name)
    return MATS[name]


def lin(h, a=0.3):
    """#rrggbb -> linear rgba"""
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(((h >> 16) & 255) / 255), f(((h >> 8) & 255) / 255), f((h & 255) / 255), a)


class G:
    """a mesh being built: quads and polygons, each with its material, colour and uvs"""

    def __init__(s):
        s.v, s.f, s.m, s.c, s.uv, s.sm, s.n = [], [], [], [], [], [], []

    def poly(s, pts, m, col, uv=None, smooth=False, nrm=None):
        i = len(s.v)
        s.v += [tuple(p) for p in pts]
        s.n += [nrm[k] if nrm else None for k in range(len(pts))]
        s.f.append(tuple(range(i, i + len(pts))))
        s.m.append(m)
        s.c.append(col if isinstance(col, list) else [col] * len(pts))
        s.uv.append(uv or [(0, 0)] * len(pts))
        s.sm.append(smooth)

    def box(s, x, y, z, w, d, h, m='solid', col=(0.5, 0.5, 0.5, 0.3), top=None, bottom=False, rot=0, sides=True):
        """centred on x, y, standing on z; uv in metres round the walls"""
        c, q = math.cos(rot), math.sin(rot)
        P = lambda a, b, e: (x + a * c - b * q, y + a * q + b * c, z + e)
        X, Y = w / 2, d / 2
        if sides:
            for (ax, ay), (bx, by), L in (((-X, -Y), (X, -Y), w), ((X, -Y), (X, Y), d), ((X, Y), (-X, Y), w), ((-X, Y), (-X, -Y), d)):
                s.poly([P(ax, ay, 0), P(bx, by, 0), P(bx, by, h), P(ax, ay, h)], m, col, [(0, z), (L, z), (L, z + h), (0, z + h)])
        t = top or ('solid', col if m == 'solid' else lin(0x1c1f27, 0.2))
        s.poly([P(-X, -Y, h), P(X, -Y, h), P(X, Y, h), P(-X, Y, h)], t[0], t[1], [(0, 0), (w, 0), (w, d), (0, d)])
        if bottom:
            s.poly([P(-X, Y, 0), P(X, Y, 0), P(X, -Y, 0), P(-X, -Y, 0)], 'solid', col if m == 'solid' else lin(0x101218, 0.2))

    def cyl(s, x, y, z, r0, r1, h, n=12, m='solid', col=(0.5, 0.5, 0.5, 0.3), cap=True, capc=None, smooth=True):
        ring = lambda r, e: [(x + math.cos(k / n * TAU) * r, y + math.sin(k / n * TAU) * r, z + e) for k in range(n)]
        a, b = ring(r0, 0), ring(r1, h)
        nr = [Vector((math.cos(k / n * TAU), math.sin(k / n * TAU), (r0 - r1) / max(h, 1e-3))).normalized()[:] for k in range(n)]
        C = TAU * max(r0, r1)
        for k in range(n):
            j = (k + 1) % n
            s.poly([a[k], a[j], b[j], b[k]], m, col, [(k / n * C, z), ((k + 1) / n * C, z), ((k + 1) / n * C, z + h), (k / n * C, z + h)], False, [nr[k], nr[j], nr[j], nr[k]] if smooth else None)
        if cap and r1 > 0.01:
            s.poly(b, 'solid', capc or (col if m == 'solid' else lin(0x1c1f27, 0.2)))

    def tube(s, path, r, n=6, m='solid', col=(0.5, 0.5, 0.5, 0.3)):
        """a pipe along a list of points"""
        P = [Vector(p) for p in path]
        rings = []
        up = Vector((0, 0, 1))
        for k, p in enumerate(P):
            t = (P[min(k + 1, len(P) - 1)] - P[max(k - 1, 0)]).normalized()
            a = t.cross(up)
            if a.length < 0.05:
                a = t.cross(Vector((0, 1, 0)))
            a.normalize()
            b = a.cross(t)
            rr = r[k] if isinstance(r, (list, tuple)) else r
            rings.append([(p + (a * math.cos(q / n * TAU) + b * math.sin(q / n * TAU)) * rr, (a * math.cos(q / n * TAU) + b * math.sin(q / n * TAU))) for q in range(n)])
        L = 0
        for k in range(len(P) - 1):
            l2 = L + (P[k + 1] - P[k]).length
            for q in range(n):
                j = (q + 1) % n
                A, B, C, D = rings[k][q], rings[k + 1][q], rings[k + 1][j], rings[k][j]
                s.poly([A[0], B[0], C[0], D[0]], m, col, [(L, 0), (l2, 0), (l2, 1), (L, 1)], False, [A[1][:], B[1][:], C[1][:], D[1][:]])
            L = l2

    def ball(s, x, y, z, r, seg=10, rings=6, m='solid', col=(0.5, 0.5, 0.5, 0.3), sz=1.0):
        pt = lambda i, j: (math.sin(j / rings * math.pi) * math.cos(i / seg * TAU), math.sin(j / rings * math.pi) * math.sin(i / seg * TAU), math.cos(j / rings * math.pi))
        for j in range(rings):
            for i in range(seg):
                q = [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)]
                if j == 0:
                    q = q[0:3]
                elif j == rings - 1:
                    q = [q[0], q[1], q[3]]
                s.poly([(x + a * r, y + b * r, z + c * r * sz) for a, b, c in q], m, col, [((i + 0.5) / seg, 1 - j / rings)] * len(q), False, q)


def mesh(name, g):
    me = bpy.data.meshes.new(name)
    me.from_pydata(g.v, [], g.f)
    names = sorted(set(g.m))
    for n in names:
        me.materials.append(mat(n))
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    uv = me.uv_layers.new(name='UVMap')
    li = 0
    for p, m, c, u, sm in zip(me.polygons, g.m, g.c, g.uv, g.sm):
        p.material_index = names.index(m)
        p.use_smooth = True
        for k in range(p.loop_total):
            col.data[li].color = c[k]
            uv.data[li].uv = u[k]
            li += 1
    me.update()
    nn = []
    for p in me.polygons:
        for k, vi in enumerate(p.vertices):
            nn.append(g.n[vi] if g.n[vi] is not None else p.normal[:])
    me.normals_split_custom_set(nn)
    me.color_attributes.active_color = me.color_attributes['Col']
    MESH[name] = me
    return me


N = 0


def put(name, x=0, y=0, z=0, rot=0, s=1, prefix=''):
    global N
    N += 1
    o = bpy.data.objects.new(f'{prefix}{name}.{N}', MESH[name])
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, rot)
    o.scale = s if isinstance(s, (tuple, list)) else (s, s, s)
    SC.collection.objects.link(o)
    return o


def empty(name, x, y, z, rot=0, s=(1, 1, 1)):
    global N
    N += 1
    o = bpy.data.objects.new(f'{name}.{N}', None)
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, rot)
    o.scale = s
    SC.collection.objects.link(o)


# ------------------------------------------------------------------ the walls' octagon, pushed out by o
HX, HY, HC = 40.96, 51.2, 80.64


def octa(o):
    k = HC + o * math.sqrt(2)
    X, Y = HX + o, HY + o
    return [(X, k - X), (k - Y, Y), (Y - k, Y), (-X, k - X), (-X, X - k), (Y - k, -Y), (k - Y, -Y), (X, X - k)]


def ring(o, step, phase=0.5):
    """points round the walls at offset o, about step apart: (x, y, angle of the outward normal)"""
    V = octa(o)
    out = []
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        L = (b - a).length
        n = max(1, round(L / step))
        d = (b - a) / L
        for k in range(n):
            p = a + d * L * ((k + phase) / n)
            out.append((p.x, p.y, math.atan2(-d.x, d.y)))
    return out


# ------------------------------------------------------------------ trees
CELL = {'broad': (0, 0), 'poplar': (1, 0), 'cherry': (0, 1)}


def card(g, p, nrm, up, w, h, cell, col, cn, bend=0.0):
    """a leaf card centred on p, facing nrm; lit by the crown's own normal cn"""
    nrm = Vector(nrm).normalized()
    a = Vector(up).cross(nrm)
    if a.length < 1e-3:
        a = Vector((1, 0, 0))
    a.normalize()
    b = nrm.cross(a)
    p = Vector(p)
    cx, cy = CELL[cell]
    u0, v0 = cx * 0.5, 0.5 - cy * 0.5
    P = [p - a * w / 2 - b * h / 2, p + a * w / 2 - b * h / 2, p + a * w / 2 + b * h / 2, p - a * w / 2 + b * h / 2]
    cn = Vector(cn).normalized()
    ns = [(cn * 0.8 + (q - p).normalized() * 0.35).normalized()[:] for q in P]
    g.poly(P, 'leaf', col, [(u0, v0), (u0 + 0.5, v0), (u0 + 0.5, v0 + 0.5), (u0, v0 + 0.5)], False, ns)


def shade(c, k, ao):
    return (c[0] * k, c[1] * k, c[2] * k, ao)


def poplar(name, seed, H=20.0, n=230, size=2.35):
    r = random.Random(seed)
    g = G()
    bark = lin(0x6b6152, 0.1)
    g.cyl(0, 0, 0, 0.34, 0.22, H * 0.3, 7, col=bark, cap=False)
    dark, lime = lin(0x3f5f2a), lin(0xb9bf52)
    for k in range(n):
        t = (k + r.random()) / n
        z = 1.7 + t * (H - 2.6)
        # (a flame: fullest a third of the way up, drawn out to a point)
        prof = 1.95 * min(1, 0.4 + t * 3.2) * max(0.03, 1 - t ** 1.7) ** 0.8
        a = k * 2.39996 + r.uniform(-0.3, 0.3)
        q = prof * r.uniform(0.55, 1.0)
        p = (math.cos(a) * q, math.sin(a) * q, z)
        out = Vector((math.cos(a), math.sin(a), r.uniform(-0.1, 0.35)))
        ao = 0.35 + 0.65 * (q / max(prof, 0.1)) * (0.55 + 0.45 * t)
        m = min(1, max(0, t * 0.85 + r.uniform(-0.15, 0.22)))
        c = [dark[i] + (lime[i] - dark[i]) * m for i in range(3)]
        s = size * (1.0 - 0.58 * t) * r.uniform(0.8, 1.15)
        card(g, p, out + Vector((r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), 0)), (out.x * 0.16, out.y * 0.16, 1), s * 0.92, s * 1.55, 'poplar', shade(c, 1, ao), out)
    mesh(name, g)


def broad(name, seed, H=11.0, W=5.2, blobs=8, per=26, size=2.9, cell='broad', lo=0x3f6a22, hi=0x93ad3c, bark=0x5a4a3a, trunk=0.36):
    r = random.Random(seed)
    g = G()
    bk = lin(bark, 0.1)
    fork = Vector((r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), H * 0.34))
    g.tube([(0, 0, -0.2), (fork.x * 0.4, fork.y * 0.4, H * 0.18), fork[:]], [trunk, trunk * 0.78, trunk * 0.66], 8, col=bk)
    a, b = lin(lo), lin(hi)
    C = [(Vector((0, 0, H * 0.72)), W * 0.62)]
    for k in range(blobs):
        q = k / blobs * TAU + r.uniform(-0.3, 0.3)
        rad = W * r.uniform(0.42, 0.62)
        C.append((Vector((math.cos(q) * rad, math.sin(q) * rad, H * r.uniform(0.5, 0.74))), W * r.uniform(0.36, 0.48)))
    mid = Vector((0, 0, H * 0.56))
    for c, rr in C[1:]:
        g.tube([fork[:], ((fork + c) / 2 + Vector((0, 0, -0.35)))[:], (c * 0.92 + mid * 0.08)[:]], [trunk * 0.42, trunk * 0.28, trunk * 0.12], 5, col=bk)
    for c, rr in C:
        for k in range(per):
            z = 1 - 2 * (k + 0.5) / per
            q = k * 2.39996 + r.random()
            d = Vector((math.cos(q) * math.sqrt(1 - z * z), math.sin(q) * math.sqrt(1 - z * z), z))
            if d.z < -0.55:
                continue
            p = c + Vector((d.x, d.y, d.z * 0.82)) * rr * r.uniform(0.75, 1.0)
            o = (p - mid)
            cn = (d * 0.7 + o.normalized() * 0.8).normalized()
            hgt = min(1, max(0, (p.z - H * 0.35) / (H * 0.6)))
            ao = min(1, 0.32 + 0.4 * hgt + 0.3 * min(1, o.length / W))
            m = min(1, max(0, hgt * 0.8 + 0.25 * d.z + r.uniform(-0.15, 0.2)))
            col = [a[i] + (b[i] - a[i]) * m for i in range(3)]
            s = size * r.uniform(0.85, 1.15)
            card(g, p, d + Vector((r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), r.uniform(-0.3, 0.5))), (r.uniform(-1, 1), r.uniform(-1, 1), 0.6), s, s, cell, shade(col, 1, ao), cn)
    mesh(name, g)


# ------------------------------------------------------------------ shared furniture
STEEL, DARK, WHITE = lin(0xb9c0c4, 0.55), lin(0x23272e, 0.4), lin(0xf2f3f0, 0.35)
BLUE, ORNG = lin(0x1d5cff, 0.35), lin(0xff6d10, 0.35)


def people():
    for name, sit in (('person_a', True), ('person_b', False)):
        g = G()
        sk, sh, tr, hr = lin(0xc89070, 0), lin(0xffffff, 1), lin(0x28303e, 0), lin(0x2c2019, 0)
        z = 0.42 if sit else 0.86
        if sit:
            for x in (-0.1, 0.1):
                g.box(x, 0.24, 0.36, 0.15, 0.48, 0.15, col=tr)
                g.box(x, 0.44, 0, 0.13, 0.14, 0.4, col=tr)
        else:
            for x in (-0.1, 0.1):
                g.box(x, 0, 0, 0.15, 0.18, 0.88, col=tr)
        g.cyl(0, 0, z, 0.17, 0.225, 0.42, 7, col=sh, cap=False)
        g.cyl(0, 0, z + 0.42, 0.225, 0.08, 0.13, 7, col=sh, cap=False)
        for x in (-1, 1):
            g.tube([(x * 0.23, 0, z + 0.46), (x * 0.3, 0.06, z + 0.22), (x * 0.2, 0.26, z + 0.12)], 0.05, 4, col=sh)
        g.ball(0, 0.01, z + 0.7, 0.125, 7, 5, col=sk, sz=1.15)
        g.ball(0, -0.02, z + 0.74, 0.135, 7, 4, col=hr, sz=0.95)
        if WHICH == 'tokyo':
            # (a light stick held up: alpha 0.3 tells the game)
            g.tube([(0.2, 0.26, z + 0.14), (0.27, 0.36, z + 0.86)], 0.024, 4, col=(1, 1, 1, 0.3))
        for f in range(len(g.m)):
            g.m[f] = 'people'
        mesh(name, g)
        # (one of each, out of sight: the game seats them itself along the `crowd` rows)
        put(name, 0, 0, -300)


def bleacher(name, L=17.0, rows=6, frame=STEEL, seat=(BLUE, ORNG), roof=False):
    """a small grandstand facing -y (its front at y = 0): aluminium treads, coloured benches, rails"""
    g = G()
    for k in range(rows):
        y, z = 0.4 + k * 0.85, 0.35 + k * 0.42
        g.box(0, y + 0.42, z - 0.07, L, 0.85, 0.07, col=frame)
        g.box(0, y + 0.62, z + 0.3, L, 0.3, 0.09, col=lin(0xe8ebee, 0.5), bottom=True)
        g.box(0, y + 0.84, z - 0.42, L, 0.03, 0.42, col=lin(0x5b6369, 0.3))
    top = 0.35 + rows * 0.42
    D = rows * 0.85 + 0.4
    for x in (-L / 2, L / 2):
        s = 1 if x > 0 else -1
        g.poly([(x, 0.4, 0), (x, D, 0), (x, D, top - 0.1), (x, 0.4, 0.3)][::s], 'solid', lin(0x2f3840, 0.3))
        g.tube([(x, 0.45, 0.3), (x, 0.45, 1.35), (x, D, top + 0.95), (x, D, 0)], 0.035, 5, col=frame)
    g.tube([(-L / 2, D, top + 0.95), (L / 2, D, top + 0.95)], 0.035, 5, col=frame)
    g.tube([(-L / 2, D, top + 0.45), (L / 2, D, top + 0.45)], 0.025, 4, col=frame)
    g.poly([(L / 2, D, 0), (-L / 2, D, 0), (-L / 2, D, top + 0.4), (L / 2, D, top + 0.4)], 'solid', lin(0x2f3840, 0.3))
    if roof:
        n = 4
        for k in range(n + 1):
            x = -L / 2 + L * k / n
            g.tube([(x, D + 0.2, 0), (x, D + 0.2, top + 3.1), (x, D - 0.6, top + 3.6), (x, -0.8, top + 2.9)], [0.09, 0.08, 0.07, 0.04], 6, col=WHITE)
        a, b, z0, z1 = -1.0, D + 0.5, top + 2.95, top + 3.7
        g.poly([(-L / 2 - 0.4, a, z0), (L / 2 + 0.4, a, z0), (L / 2 + 0.4, b, z1), (-L / 2 - 0.4, b, z1)], 'solid', lin(0xf4f4ef, 0.4))
        g.poly([(-L / 2 - 0.4, b, z1 - 0.08), (L / 2 + 0.4, b, z1 - 0.08), (L / 2 + 0.4, a, z0 - 0.08), (-L / 2 - 0.4, a, z0 - 0.08)], 'solid', lin(0xb9bdb9, 0.2))
        g.box(0, a, z0 - 0.35, L + 0.8, 0.08, 0.42, col=lin(0x2b6a4d, 0.4))
    mesh(name, g)


def stand(name, x, y, rot, L=17.0, rows=6, side=0):
    put(name, x, y, 0, rot)
    for k in range(rows):
        q = 0.4 + k * 0.85 + 0.58
        empty('crowd', x - math.sin(rot) * q, y + math.cos(rot) * q, 0.35 + k * 0.42, rot + math.pi, (L - 0.8, 1, 1))


def screen(name, W, H, z, posts=True, frame=DARK):
    """the live scoreboard, facing -y"""
    g = G()
    g.box(0, 0.35, z - 0.3, W + 0.6, 0.6, H + 0.6, col=frame, bottom=True)
    g.poly([(-W / 2, 0.02, z), (W / 2, 0.02, z), (W / 2, 0.02, z + H), (-W / 2, 0.02, z + H)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    if posts:
        for x in (-W * 0.32, W * 0.32):
            g.box(x, 0.5, 0, 0.6, 0.6, z, col=lin(0x4a5a55, 0.4))
            g.tube([(x, 0.5, z * 0.35), (x * 0.4, 0.5, z - 0.3)], 0.12, 5, col=lin(0x4a5a55, 0.4))
        g.box(0, 0.5, z * 0.32, W * 0.64, 0.3, 0.3, col=lin(0x4a5a55, 0.4))
    mesh(name, g)


# ================================================================== the park
def park():
    people()
    POLE = lin(0x8fa7a0, 0.5)
    SAGE = lin(0x5d7a70, 0.4)
    WOOD, WOOD2 = lin(0xa9713f, 0.2), lin(0x8a5730, 0.2)

    # the arched poles that hold the net over the pitch: up outside the wall, over the top
    g = G()
    g.box(0, 0, 0, 0.7, 0.7, 0.5, col=lin(0xc9c6bd, 0.1))
    path = [(0, 0, 0.4), (0, 0, 9), (0, 0, 20.9)]
    path += [(0, -4.2 + 4.2 * math.cos(q), 20.9 + 4.2 * math.sin(q)) for q in [k / 8 * math.pi / 2 for k in range(1, 9)]]
    g.tube(path, [0.17] * 3 + [0.16 - 0.008 * k for k in range(8)], 8, col=POLE)
    g.tube([(0, 0, 9.0), (0, 0, 9.5)], 0.23, 8, col=lin(0xd9dedb, 0.6))
    mesh('pole', g)
    for x, y, a in ring(0.75, 10.4):
        if abs(x) < 11.2 and abs(y) > 50:
            continue
        put('pole', x, y, 0, a - math.pi / 2)

    # floodlight masts: a lattice column, a rack of round lamps
    g = G()
    H = 25.0
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.tube([(sx * 0.75, sy * 0.75, 0), (sx * 0.38, sy * 0.38, H)], 0.075, 5, col=SAGE)
    for k in range(12):
        z0, z1 = H * k / 12, H * (k + 1) / 12
        w0, w1 = 0.75 - 0.37 * k / 12, 0.75 - 0.37 * (k + 1) / 12
        s = 1 if k % 2 else -1
        for q in range(4):
            c, d = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2)
            A, B = (-s * w0, w0), (s * w1, w1)
            g.tube([(A[0] * c - A[1] * d, A[0] * d + A[1] * c, z0), (B[0] * c - B[1] * d, B[0] * d + B[1] * c, z1)], 0.04, 4, col=SAGE)
    g.box(0, 0, 0, 2.2, 2.2, 0.5, col=lin(0xb8b5ac, 0.1))
    for r in range(3):
        z = H - 0.2 + r * 1.15
        y = -0.55 - r * 0.0
        g.box(0, y + 0.3, z - 0.06, 7.4, 0.12, 0.12, col=SAGE, bottom=True)
        for k in range(6):
            x = -3.15 + k * 1.26
            # (each lamp a shallow drum tipped down at the pitch)
            t = 0.5
            c = Vector((x, y, z))
            ax, up = Vector((0, -math.cos(t), -math.sin(t))), Vector((0, -math.sin(t), math.cos(t)))
            pts = [c + ax * 0.34 + (Vector((1, 0, 0)) * math.cos(q / 12 * TAU) + up * math.sin(q / 12 * TAU)) * 0.46 for q in range(12)]
            bk = [c - ax * 0.1 + (Vector((1, 0, 0)) * math.cos(q / 12 * TAU) + up * math.sin(q / 12 * TAU)) * 0.3 for q in range(12)]
            nr = [(Vector((1, 0, 0)) * math.cos(q / 12 * TAU) + up * math.sin(q / 12 * TAU))[:] for q in range(12)]
            g.poly([p[:] for p in pts], 'lamp', (1, 1, 1, 1), [(0.5 + 0.5 * math.cos(q / 12 * TAU), 0.5 + 0.5 * math.sin(q / 12 * TAU)) for q in range(12)])
            for q in range(12):
                j = (q + 1) % 12
                g.poly([bk[q][:], bk[j][:], pts[j][:], pts[q][:]], 'solid', DARK, None, False, [nr[q], nr[j], nr[j], nr[q]])
    for x in (-2.4, 2.4):
        g.tube([(x, -0.25, H - 0.4), (x, -0.25, H + 2.4)], 0.06, 4, col=SAGE)
    mesh('mast', g)
    for x, y in ((50, 36), (50, -36), (-50, 36), (-50, -36), (50, 0), (-50, 0)):
        put('mast', x, y, 0, math.atan2(y * 0.35, x) - math.pi / 2)
        empty('beam', x, y, 26.0)

    # the paving's edge, a rail round the pitch with a gap at each goal, and the hedge past the paving
    g = G()
    L = 2.6
    g.box(0, 0, 0, 0.09, 0.09, 1.1, col=POLE)
    g.tube([(0, 0, 1.08), (L, 0, 1.08)], 0.04, 5, col=POLE)
    for z in (0.35, 0.72):
        g.tube([(0, 0, z), (L, 0, z)], 0.02, 4, col=POLE)
    mesh('rail', g)
    V = octa(2.6)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        n = round((b - a).length / L)
        d = (b - a) / n
        for k in range(n):
            p = a + d * k
            if abs(p.x) < 14 and abs(p.y) > 50:
                continue
            put('rail', p.x, p.y, 0, math.atan2(d.y, d.x), (d.length / L, 1, 1), 'd_')
    g = G()
    LL = 6.0
    pr = [(-0.6, 0.0), (-0.62, 0.85), (-0.42, 1.12), (0.42, 1.12), (0.62, 0.85), (0.6, 0.0)]
    nr = [(-1, 0, 0), (-0.95, 0, 0.3), (-0.4, 0, 0.9), (0.4, 0, 0.9), (0.95, 0, 0.3), (1, 0, 0)]
    for k in range(5):
        (a, b), (c, d) = pr[k], pr[k + 1]
        g.poly([(a, 0, b), (a, LL, b), (c, LL, d), (c, 0, d)], 'hedge', lin(0x3f6b27, 0.1), [(0, k * 0.8), (LL, k * 0.8), (LL, k * 0.8 + 0.8), (0, k * 0.8 + 0.8)], False, [nr[k], nr[k], nr[k + 1], nr[k + 1]])
    for y, s in ((0, 1), (LL, -1)):
        g.poly([(a, y, b) for a, b in pr][::s], 'hedge', lin(0x3f6b27, 0.1), [(a, b) for a, b in pr][::s])
    mesh('hedge', g)
    V = octa(12.2)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        Ln = (b - a).length
        n = max(1, round(Ln / 7.4))
        d = (b - a) / n
        for k in range(n):
            p = a + d * (k + 0.1)
            m = a + d * (k + 0.5)
            # (gaps where the paths come in: the middle of each side, and the corners)
            if abs(m.y) < 5.5 or abs(m.x) < 9 or abs(abs(m.x) - abs(m.y) + 10) < 5:
                continue
            put('hedge', p.x, p.y, 0, math.atan2(d.y, d.x) - math.pi / 2, (1, d.length * 0.8 / LL, 1))

    # grandstands along both sides, with their crowds; a scoreboard over the trees' gap at each end
    bleacher('stand', 17.0, 6, roof=True)
    for sx in (-1, 1):
        for y in (-23, 23):
            stand('stand', sx * 46.6, y, -math.pi / 2 * sx, 17.0, 6)
    bleacher('stand_s', 11.0, 4)
    for sy in (-1, 1):
        for x in (-20, 20):
            stand('stand_s', x, sy * 56.6, 0 if sy > 0 else math.pi, 11.0, 4)
    screen('board', 15.0, 5.6, 13.5)
    put('board', 0, 71, 0, 0)
    put('board', 0, -71, 0, math.pi)

    # banners: tall ones in the teams' colours on their own poles, feather flags between
    for nm, c in (('ban_b', BLUE), ('ban_o', ORNG)):
        g = G()
        g.cyl(0, 0, 0, 0.09, 0.07, 9.2, 8, col=POLE)
        g.cyl(0, 0, 0, 0.35, 0.3, 0.25, 8, col=lin(0xc9c6bd, 0.1))
        g.tube([(0, 0, 8.7), (1.9, 0, 8.7)], 0.04, 5, col=POLE)
        g.tube([(0, 0, 3.5), (1.9, 0, 3.5)], 0.04, 5, col=POLE)
        n = 8
        for k in range(n):
            z0, z1 = 3.55 + 5.1 * k / n, 3.55 + 5.1 * (k + 1) / n
            g.poly([(0.12, 0, z0), (1.85, 0, z0), (1.85, 0, z1), (0.12, 0, z1)], 'cloth', c[:3] + (0.0,), [(0, k / n), (1, k / n), (1, (k + 1) / n), (0, (k + 1) / n)], False, [(0, -1, 0)] * 4)
        mesh(nm, g)
        g = G()
        path = [(0, 0, 0), (0, 0, 2.4), (0.08, 0, 3.6), (0.4, 0, 4.4), (0.95, 0, 4.7)]
        g.tube(path, 0.03, 5, col=WHITE)
        edge = [(0.02, 0.9), (0.02, 2.4), (0.1, 3.6), (0.42, 4.38), (0.93, 4.66)]
        out = [(0.75, 0.9), (0.95, 2.4), (1.05, 3.4), (1.1, 4.1), (0.97, 4.64)]
        for k in range(4):
            (a, b), (c0, d) = edge[k], edge[k + 1]
            (e, f), (h, i) = out[k], out[k + 1]
            q = lambda z: (z - 0.9) / 3.8
            g.poly([(a, 0, b), (e, 0, f), (h, 0, i), (c0, 0, d)], 'cloth', c[:3] + (1.0,), [(0, q(b)), (1, q(f)), (1, q(i)), (0, q(d))], False, [(0, -1, 0)] * 4)
        mesh(nm + 'f', g)
    for sx in (-1, 1):
        for y in (-46, -37.5, -8.5, 8.5, 37.5, 46):
            if abs(y) > 40:
                continue
            put('ban_b' if y < 0 else 'ban_o', sx * 45.4, y, 0, math.pi / 2 if sx < 0 else -math.pi / 2)
        for y in (-13, -11, 11, 13):
            put('ban_bf' if y < 0 else 'ban_of', sx * 44.9, y, 0, math.pi / 2 if sx < 0 else -math.pi / 2, 1, 'd_')
    for sy in (-1, 1):
        for x in (-29.5, -12.5, 12.5, 29.5):
            put('ban_b' if sy < 0 else 'ban_o', x, sy * 55.4, 0, math.pi if sy < 0 else 0)

    # park lamps, benches, planters full of flowers, bins
    g = G()
    g.cyl(0, 0, 0, 0.2, 0.13, 0.5, 8, col=lin(0x24302c, 0.4))
    g.cyl(0, 0, 0.5, 0.075, 0.06, 3.3, 8, col=lin(0x24302c, 0.4))
    g.cyl(0, 0, 3.8, 0.12, 0.26, 0.14, 8, col=lin(0x24302c, 0.4))
    g.cyl(0, 0, 3.94, 0.22, 0.27, 0.5, 8, 'glow', (1.0, 0.78, 0.45, 0.55), False)
    g.cyl(0, 0, 4.44, 0.36, 0.05, 0.3, 8, col=lin(0x24302c, 0.4))
    mesh('lamp_p', g)
    g = G()
    for y, z in ((-0.18, 0.46), (0.0, 0.47), (0.18, 0.46)):
        g.box(0, y, z, 1.9, 0.14, 0.05, col=WOOD, bottom=True)
    for z in (0.66, 0.84):
        g.box(0, 0.3 + (z - 0.6) * 0.25, z, 1.9, 0.05, 0.13, col=WOOD, bottom=True)
    for x in (-0.75, 0.75):
        g.box(x, 0.02, 0, 0.07, 0.5, 0.46, col=lin(0x24302c, 0.4))
        g.box(x, 0.33, 0.4, 0.07, 0.06, 0.6, col=lin(0x24302c, 0.4))
    mesh('bench', g)
    g = G()
    g.cyl(0, 0, 0, 0.75, 1.0, 0.7, 14, col=lin(0xd8d3c6, 0.15), cap=False)
    g.cyl(0, 0, 0.7, 1.0, 0.86, 0.0, 14, col=lin(0xd8d3c6, 0.15), capc=lin(0x3d2c1c, 0.0))
    rr = random.Random(3)
    FL = [lin(0xff4f6d, 0), lin(0xffc22e, 0), lin(0xff8a2a, 0), lin(0xffffff, 0), lin(0xb765ff, 0)]
    for k in range(44):
        q, d = rr.random() * TAU, math.sqrt(rr.random()) * 0.85
        x, y, z = math.cos(q) * d, math.sin(q) * d, 0.72 + (1 - d) * 0.35 + rr.uniform(0, 0.12)
        g.ball(x, y, z - 0.12, 0.2, 5, 3, col=lin(0x3f7a2a, 0))
        g.ball(x, y, z + 0.04, rr.uniform(0.08, 0.13), 5, 3, col=FL[rr.randrange(5)])
    mesh('planter', g)
    for x, y, a in ring(9.6, 13.0):
        if abs(x) < 9 and abs(y) > 50:
            continue
        put('lamp_p', x, y, 0, a)
        empty('pool', x, y, 0)
    for x, y, a in ring(10.6, 13.0, 0.95):
        put('bench', x, y, 0, a - math.pi / 2, 1, 'd_')
    for x, y, a in ring(8.4, 26.0, 0.5):
        put('planter', x, y, 0, a, 1)

    # a bandstand on the west lawn, food trucks and picnic tables on the east, a fountain at each end
    g = G()
    n = 8
    g.cyl(0, 0, 0, 4.6, 4.6, 0.7, n, col=lin(0xd9d3c4, 0.1), capc=lin(0xb98a58, 0.3), smooth=False)
    for k in range(n):
        q = (k + 0.0) / n * TAU
        x, y = math.cos(q) * 4.2, math.sin(q) * 4.2
        g.cyl(x, y, 0.7, 0.13, 0.1, 3.5, 8, col=WHITE)
        q2 = (k + 1) / n * TAU
        x2, y2 = math.cos(q2) * 4.2, math.sin(q2) * 4.2
        if k != 0:
            for z in (0.95, 1.6):
                g.tube([(x, y, z), (x2, y2, z)], 0.045, 4, col=WHITE)
            for j in range(1, 7):
                xx, yy = x + (x2 - x) * j / 7, y + (y2 - y) * j / 7
                g.box(xx, yy, 0.95, 0.05, 0.05, 0.65, col=WHITE)
        g.tube([(x, y, 4.0), ((x + x2) / 2, (y + y2) / 2, 3.75), (x2, y2, 4.0)], 0.06, 4, col=WHITE)
        prof = [(5.1, 4.1), (3.6, 5.0), (1.7, 5.75), (0.9, 6.0)]
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            c0, s0, c1, s1 = math.cos(q), math.sin(q), math.cos(q2), math.sin(q2)
            g.poly([(c0 * r0, s0 * r0, z0), (c1 * r0, s1 * r0, z0), (c1 * r1, s1 * r1, z1), (c0 * r1, s0 * r1, z1)], 'solid', lin(0x2c7a63 if k % 2 else 0x358a71, 0.4))
            g.poly([(c1 * r0, s1 * r0, z0 - 0.06), (c0 * r0, s0 * r0, z0 - 0.06), (c0 * r1, s0 * r1, z1 - 0.06), (c1 * r1, s1 * r1, z1 - 0.06)], 'solid', lin(0xe8e2d2, 0.1))
    g.cyl(0, 0, 6.0, 0.9, 0.9, 0.7, n, col=WHITE)
    g.cyl(0, 0, 6.7, 1.15, 0.1, 0.9, n, col=lin(0x2c7a63, 0.4))
    g.ball(0, 0, 7.75, 0.18, 8, 5, col=lin(0xe8b93a, 0.8))
    mesh('bandstand', g)
    put('bandstand', -76, 0, 0, 0)
    for nm, c, c2 in (('truck_a', 0xf08a24, 0xfff3dc), ('truck_b', 0x2f8fc4, 0xf6f3ea)):
        g = G()
        g.box(0, 0, 0.55, 5.6, 2.3, 2.3, col=lin(c, 0.6), bottom=True)
        g.box(0, 0, 2.05, 5.62, 2.32, 0.5, col=lin(c2, 0.6))
        g.box(3.3, 0, 0.55, 1.3, 2.1, 1.35, col=lin(c, 0.6))
        g.poly([(3.95, -1.0, 1.9), (3.95, 1.0, 1.9), (2.8, 0.95, 2.75), (2.8, -0.95, 2.75)], 'solid', lin(0x1a2733, 0.95))
        g.box(-0.5, -1.17, 1.35, 3.0, 0.06, 1.05, col=lin(0x2a1d12, 0.2))
        g.poly([(-2.0, -1.2, 2.4), (1.0, -1.2, 2.4), (1.0, -2.3, 2.95), (-2.0, -2.3, 2.95)], 'solid', lin(c2, 0.3))
        g.poly([(-2.0, -2.3, 2.93), (1.0, -2.3, 2.93), (1.0, -1.2, 2.38), (-2.0, -1.2, 2.38)], 'solid', lin(c, 0.3))
        g.box(-0.5, -1.3, 1.28, 3.2, 0.4, 0.06, col=WHITE, bottom=True)
        g.box(-0.5, -1.16, 2.2, 2.8, 0.04, 0.12, 'glow', (1.0, 0.8, 0.5, 0.4))
        for x in (-1.8, 2.9):
            for y in (-1.0, 1.0):
                g.tube([(x, y - 0.14, 0.42), (x, y + 0.14, 0.42)], 0.42, 12, col=lin(0x15171a, 0.2))
                for s in (-1, 1):
                    pts = [(x + math.cos(q / 10 * TAU) * 0.42, y + s * 0.14, 0.42 + math.sin(q / 10 * TAU) * 0.42) for q in range(10)]
                    g.poly(pts[::-s], 'solid', lin(0x3a3f45, 0.5))
        mesh(nm, g)
    put('truck_a', 66, 10, 0, -math.pi / 2 - 0.2)
    put('truck_b', 66, -9, 0, -math.pi / 2 + 0.25)
    g = G()
    g.box(0, 0, 0.72, 1.9, 0.85, 0.06, col=WOOD, bottom=True)
    for y in (-0.75, 0.75):
        g.box(0, y, 0.42, 1.9, 0.3, 0.05, col=WOOD, bottom=True)
    for x in (-0.65, 0.65):
        for s in (-1, 1):
            g.tube([(x, 0.1 * s, 0.72), (x, 0.8 * s, 0)], 0.05, 4, col=WOOD2)
    g.cyl(0, 0, 0.78, 0.03, 0.03, 1.7, 5, col=WHITE)
    for k in range(8):
        q, q2 = k / 8 * TAU, (k + 1) / 8 * TAU
        g.poly([(math.cos(q) * 1.5, math.sin(q) * 1.5, 2.15), (math.cos(q2) * 1.5, math.sin(q2) * 1.5, 2.15), (0, 0, 2.65)], 'solid', lin(0xf6f1e4 if k % 2 else 0xe8622c, 0.1))
        g.poly([(math.cos(q2) * 1.5, math.sin(q2) * 1.5, 2.13), (math.cos(q) * 1.5, math.sin(q) * 1.5, 2.13), (0, 0, 2.62)], 'solid', lin(0xb9b2a2, 0.1))
    mesh('table', g)
    for x, y, a in ((60.5, 3, 0.3), (61, -3.5, 1.2), (72, 0, 0.7), (60, 17, 0.1), (61, -17, 0.9)):
        put('table', x, y, 0, a, 1, 'd_')
    g = G()
    g.cyl(0, 0, 0, 5.0, 5.0, 0.55, 28, col=lin(0xd6d1c4, 0.2), cap=False)
    for k in range(28):
        q, q2 = k / 28 * TAU, (k + 1) / 28 * TAU
        A = lambda q, r, z: (math.cos(q) * r, math.sin(q) * r, z)
        g.poly([A(q, 5, 0.55), A(q2, 5, 0.55), A(q2, 4.5, 0.55), A(q, 4.5, 0.55)], 'solid', lin(0xe6e1d5, 0.2))
        g.poly([A(q2, 4.5, 0.55), A(q, 4.5, 0.55), A(q, 4.5, 0.3), A(q2, 4.5, 0.3)][::-1], 'solid', lin(0x9fb3b0, 0.2))
        g.poly([A(q, 4.5, 0.4), A(q2, 4.5, 0.4), (0, 0, 0.4)], 'solid', lin(0x3f8fa8, 1.0))
    g.cyl(0, 0, 0.3, 0.6, 0.35, 1.5, 12, col=lin(0xd6d1c4, 0.2))
    g.cyl(0, 0, 1.6, 0.5, 1.9, 0.45, 20, col=lin(0xd6d1c4, 0.2), capc=lin(0x3f8fa8, 1.0))
    g.cyl(0, 0, 2.0, 0.25, 0.18, 0.9, 10, col=lin(0xd6d1c4, 0.2))
    for k in range(18):
        q = k / 18 * TAU
        pt = [(math.cos(q) * (0.1 + 3.0 * t), math.sin(q) * (0.1 + 3.0 * t), 2.9 + 2.6 * t - 5.1 * t * t) for t in [j / 6 for j in range(7)]]
        g.tube(pt, 0.035, 3, col=(0.75, 0.88, 0.95, 1.0))
    mesh('fountain', g)
    for sy in (-1, 1):
        put('fountain', 0, sy * 84, 0, 0)

    # the trees: poplars in a double row round the whole ground, broadleaves over the lawns beyond
    for k in range(3):
        poplar(f'poplar{k}', 11 + k, 19 + k * 1.5)
    broad('oak0', 21)
    broad('oak1', 22, 9.5, 4.6, 7)
    broad('oak2', 23, 12.5, 5.8, 9, 26, 3.1, lo=0x4c6f1f, hi=0xb3b23a)
    broad('maple', 24, 8.5, 4.0, 7, 24, 2.6, lo=0x8a4a22, hi=0xd9a04a)
    k = 0
    for o, st, ph in ((15.8, 6.4, 0.5), (21.5, 7.0, 0.1)):
        for x, y, a in ring(o, st, ph):
            k += 1
            # (left open: the middle of each side, where the paths go through, and round the boards)
            if abs(x) < 12.5 and abs(y) > 50 or abs(y) < 5.5 and abs(x) > 40:
                continue
            put(f'poplar{k % 3}', x + R.uniform(-0.4, 0.4), y + R.uniform(-0.4, 0.4), 0, R.random() * TAU, (R.uniform(0.92, 1.08),) * 2 + (R.uniform(0.86, 1.14),))
    placed = []
    tries = 0
    while len(placed) < 105 and tries < 6000:
        tries += 1
        q, d = R.random() * TAU, R.uniform(70, 165)
        x, y = math.cos(q) * d, math.sin(q) * d * 1.05
        o = max(abs(x) - HX, abs(y) - HY, (abs(x) + abs(y) - HC) * 0.7071)
        if o < 27 or abs(y) < 7 and abs(x) < 120 or abs(x) < 12 and abs(y) < 120 or math.hypot(x + 76, y) < 13:
            continue
        if any(math.hypot(x - a, y - b) < 8.5 for a, b in placed):
            continue
        placed.append((x, y))
        nm = 'maple' if R.random() < 0.14 else f'oak{R.randrange(3)}'
        put(nm, x, y, 0, R.random() * TAU, R.uniform(0.85, 1.3))
    for sx in (-1, 1):
        for y in (-7.5, 7.5):
            put('maple', sx * 56.5, y, 0, R.random() * TAU, 0.85)

    # the city past the trees, to the east: glass towers, one much taller than the rest
    def tower(name, kind, w, d, h):
        g = G()
        gl = lin(0x7fa3b8, 0.1)
        if kind == 0:
            g.box(0, 0, 0, w, d, h, 'win', gl)
            g.box(0, 0, h, w * 0.6, d * 0.6, h * 0.05, col=STEEL)
        elif kind == 1:
            for k, (s, z0, z1) in enumerate(((1, 0, 0.55), (0.8, 0.55, 0.82), (0.55, 0.82, 1))):
                g.box(0, 0, h * z0, w * s, d * s, h * (z1 - z0), 'win', gl)
            g.cyl(0, 0, h, 0.6, 0.15, h * 0.16, 5, col=STEEL)
        elif kind == 2:
            g.cyl(0, 0, 0, w / 2, w / 2 * 0.86, h, 20, 'win', gl)
        elif kind == 3:
            # the tall one: a square plan turning as it climbs, narrowing to a crown
            n = 26
            P = lambda k: [((w / 2 * (1 - 0.5 * (k / n) ** 1.6)) * math.sqrt(2) * math.cos(q * math.pi / 2 + math.pi / 4 + k / n * 1.25), (w / 2 * (1 - 0.5 * (k / n) ** 1.6)) * math.sqrt(2) * math.sin(q * math.pi / 2 + math.pi / 4 + k / n * 1.25), h * k / n) for q in range(4)]
            for k in range(n):
                a, b = P(k), P(k + 1)
                for q in range(4):
                    j = (q + 1) % 4
                    g.poly([a[q], a[j], b[j], b[q]], 'win', gl, [(0, h * k / n), (w, h * k / n), (w, h * (k + 1) / n), (0, h * (k + 1) / n)])
            g.cyl(0, 0, h, 2.5, 0.3, h * 0.17, 6, col=STEEL)
        elif kind == 4:
            # a wedge: one face leaning to a sharp top
            t = d * 0.25
            a = [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)]
            b = [(-w / 2, d / 2 - t, h * 0.86), (w / 2, d / 2 - t, h), (w / 2, d / 2, h), (-w / 2, d / 2, h * 0.86)]
            for q in range(4):
                j = (q + 1) % 4
                g.poly([a[q], a[j], b[j], b[q]], 'win', gl, [(0, 0), (w, 0), (w, h), (0, h)])
            g.poly(b, 'solid', STEEL)
        mesh(name, g)
    tower('sky0', 0, 34, 30, 120)
    tower('sky1', 1, 40, 38, 190)
    tower('sky2', 2, 36, 36, 150)
    tower('sky3', 3, 52, 52, 330)
    tower('sky4', 4, 38, 34, 210)
    put('sky3', 560, 330, -8, 0.4)
    put('sky4', 610, 240, -8, 1.9)
    put('sky1', 505, 405, -8, 0.2)
    pl = [(560, 330), (610, 240), (505, 405)]
    tries = 0
    while len(pl) < 74 and tries < 4000:
        tries += 1
        q = R.gauss(0.5, 0.42)
        d = R.uniform(520, 900)
        x, y = math.cos(q) * d, math.sin(q) * d
        if any(math.hypot(x - a, y - b) < 48 for a, b in pl):
            continue
        pl.append((x, y))
        near = math.exp(-((q - 0.52) / 0.3) ** 2)
        s = R.uniform(0.35, 0.62) + 0.6 * near * R.random()
        put(f'sky{R.choice((0, 0, 1, 2, 2, 4))}', x, y, -8, R.choice((0.1, 0.35, 0.9, 1.7)), (R.uniform(0.7, 1.05), R.uniform(0.7, 1.05), s))


# ================================================================== Neo Tokyo
def tokyo():
    people()
    INK, STEELD, GUN = lin(0x12141c, 0.5), lin(0x2c313d, 0.55), lin(0x1b1e29, 0.5)
    CY, MG, AM, VI, RD = (0.1, 0.85, 1.0), (1.0, 0.12, 0.55), (1.0, 0.55, 0.12), (0.5, 0.2, 1.0), (1.0, 0.1, 0.08)
    lit = lambda c, a: (c[0], c[1], c[2], a)

    def signcell(k):
        """(u0, v0, u1, v1) of a sign: 0-7 the upright ones, 8-23 the wide ones"""
        if k < 8:
            return (k / 8, 0.5, (k + 1) / 8, 1.0)
        k -= 8
        return ((k % 4) / 4, 0.5 - (k // 4 + 1) / 8, (k % 4 + 1) / 4, 0.5 - (k // 4) / 8)

    def signs():
        for k in range(24):
            W, H = (2.6, 10.4) if k < 8 else (9.0, 4.5)
            u0, v0, u1, v1 = signcell(k)
            g = G()
            D = 0.35
            g.box(0, 0, -H / 2, W + 0.24, D * 2 - 0.04, H + 0.24, col=INK, bottom=True)
            for s in (-1, 1):
                y = s * (D + 0.02)
                g.poly([(-W / 2 * -s, y, -H / 2 + 0.12), (W / 2 * -s, y, -H / 2 + 0.12), (W / 2 * -s, y, H / 2 + 0.12), (-W / 2 * -s, y, H / 2 + 0.12)], 'sign', (1, 1, 1, 1), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            mesh(f'sign{k}', g)

    def roofkit(g, w, d, z, r):
        """water tanks, plant, dishes and masts on a roof"""
        for _ in range(3):
            x, y = r.uniform(-w * 0.32, w * 0.32), r.uniform(-d * 0.32, d * 0.32)
            q = r.random()
            if q < 0.4:
                g.cyl(x, y, z + 0.8, 1.3, 1.3, 2.4, 10, col=STEELD)
                for a in range(4):
                    g.box(x + math.cos(a * 1.57) * 0.9, y + math.sin(a * 1.57) * 0.9, z, 0.15, 0.15, 0.8, col=INK)
            elif q < 0.75:
                g.box(x, y, z, r.uniform(2, 4), r.uniform(2, 3), r.uniform(1.4, 2.6), col=STEELD)
            else:
                g.cyl(x, y, z, 0.1, 0.1, 1.6, 5, col=STEELD)
                g.cyl(x, y, z + 1.6, 0.15, 1.5, 0.7, 12, col=lin(0x8c93a5, 0.4))
        x, y = r.uniform(-w * 0.3, w * 0.3), r.uniform(-d * 0.3, d * 0.3)
        h = r.uniform(6, 13)
        g.cyl(x, y, z, 0.16, 0.05, h, 5, col=STEELD)
        g.ball(x, y, z + h, 0.3, 6, 4, 'glow', lit(RD, 0.9))

    def ledge(g, w, d, z, c, a=0.5, t=0.16):
        """a slab edge with a tube of light round it"""
        g.box(0, 0, z, w + 1.0, d + 1.0, 0.7, col=STEELD, bottom=True)
        for x, y, W, D in ((0, -d / 2 - 0.52, w + 1.1, 0.08), (0, d / 2 + 0.52, w + 1.1, 0.08), (-w / 2 - 0.52, 0, 0.08, d + 1.1), (w / 2 + 0.52, 0, 0.08, d + 1.1)):
            g.box(x, y, z + 0.28, W, D, t, 'glow', lit(c, a), top=('glow', lit(c, a)))

    def shops(g, w, d, r, h=5.0):
        """street level: shopfronts under awnings, lit from inside"""
        g.box(0, 0, 0, w, d, h, col=GUN)
        for q in range(4):
            c, s = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2)
            W, D = (w, d) if q % 2 == 0 else (d, w)
            n = max(2, int(W / 4.2))
            for k in range(n):
                x = -W / 2 + W * (k + 0.5) / n
                P = lambda a, b, z: (a * c - b * s, a * s + b * c, z)
                hue = r.choice(((1, 0.62, 0.28), (1, 0.75, 0.45), (0.35, 0.8, 1), (1, 0.3, 0.55), (0.6, 1, 0.75)))
                y = -D / 2 - 0.03
                x0, x1 = x - W / n * 0.42, x + W / n * 0.42
                g.poly([P(x0, y, 0.3), P(x1, y, 0.3), P(x1, y, 3.0), P(x0, y, 3.0)], 'win', lit(hue, 0.95), [(0, 0), (x1 - x0, 0), (x1 - x0, 2.7), (0, 2.7)])
                ac = lin(r.choice((0xc4283a, 0x1d3f8f, 0x222630, 0xd8d2c4, 0x7a1f6a)), 0.1)
                g.poly([P(x0, y - 1.4, 3.0), P(x1, y - 1.4, 3.0), P(x1, y, 3.7), P(x0, y, 3.7)], 'solid', ac)
                g.poly([P(x0, y, 3.65), P(x1, y, 3.65), P(x1, y - 1.4, 2.95), P(x0, y - 1.4, 2.95)], 'solid', ac)

    # ---- the towers
    def t_stack(name, seed, w, d, h, c, style=0.1):
        """boxes stacked with setbacks, lit ledges between, corner fins"""
        r = random.Random(seed)
        g = G()
        shops(g, w, d, r)
        z, n = 5.0, 4
        ledge(g, w, d, z, c)
        z += 0.7
        for k in range(n):
            s = 1 - k * 0.1
            hh = (h - 5) * (0.34, 0.28, 0.22, 0.16)[k]
            g.box(0, 0, z, w * s, d * s, hh, 'win', lin(r.choice((0x2a3246, 0x343043, 0x2c2f38)), style))
            for sx in (-1, 1):
                for sy in (-1, 1):
                    g.box(sx * w * s / 2, sy * d * s / 2, z, 1.1, 1.1, hh + 0.8, col=GUN)
            z += hh
            ledge(g, w * s, d * s, z, c if k % 2 else (c[2], c[1], c[0]), 0.45)
            z += 0.7
        roofkit(g, w * 0.7, d * 0.7, z, r)
        mesh(name, g)
        return z

    def t_round(name, seed, rad, h, c):
        """a drum of a tower: banded floors, lit rings, a crown on brackets"""
        r = random.Random(seed)
        g = G()
        g.cyl(0, 0, 0, rad * 1.12, rad * 1.12, 5, 24, 'win', lit((1, 0.6, 0.3), 0.95))
        z = 5.0
        g.cyl(0, 0, z, rad * 1.3, rad * 1.3, 0.8, 24, col=STEELD)
        z += 0.8
        n = max(3, int(h / 17))
        for k in range(n):
            hh = (h - 6) / n - 1.6
            g.cyl(0, 0, z, rad, rad, hh, 24, 'win', lin(0x2b3448, 0.1), cap=False)
            z += hh
            g.cyl(0, 0, z, rad, rad * 1.14, 0.5, 24, col=STEELD, cap=False)
            g.cyl(0, 0, z + 0.5, rad * 1.14, rad * 1.14, 0.5, 24, 'glow', lit(c, 0.45), cap=False)
            g.cyl(0, 0, z + 1.0, rad * 1.14, rad, 0.6, 24, col=STEELD, cap=True)
            z += 1.6
        g.cyl(0, 0, z, rad * 0.55, rad * 0.55, 3.5, 16, 'win', lin(0x2b3448, 0.1))
        g.cyl(0, 0, z + 3.5, rad * 1.25, rad * 1.35, 1.6, 24, col=GUN)
        g.cyl(0, 0, z + 5.1, rad * 1.36, rad * 1.36, 0.35, 24, 'glow', lit(c, 0.7))
        g.cyl(0, 0, z + 5.4, 0.3, 0.05, 16, 6, col=STEELD)
        g.ball(0, 0, z + 21.4, 0.4, 6, 4, 'glow', lit(RD, 0.9))
        mesh(name, g)

    def t_flats(name, seed, w, d, h):
        """a block of flats: a balcony to every floor, air conditioners, pipes, a fire stair"""
        r = random.Random(seed)
        g = G()
        shops(g, w, d, r)
        g.box(0, 0, 5, w, d, h - 5, 'win', lin(r.choice((0x3b3a42, 0x45393a, 0x33404a)), 0.36))
        z = 5.2
        while z < h - 2:
            for s in (-1, 1):
                g.box(0, s * (d / 2 + 0.55), z, w * 0.94, 1.1, 0.16, col=STEELD, bottom=True)
                g.box(0, s * (d / 2 + 1.08), z + 0.16, w * 0.94, 0.05, 0.8, col=lin(0x39404e, 0.6), bottom=True)
                for _ in range(2):
                    x = r.uniform(-w * 0.42, w * 0.42)
                    g.box(x, s * (d / 2 + 0.5), z + 0.16, 0.9, 0.5, 0.7, col=lin(0x8b909c, 0.2))
            z += 3.4
        for s in (-1, 1):
            for x in (-0.3, 0.12, 0.3):
                g.tube([(s * (w / 2 + 0.25), x * d, 0), (s * (w / 2 + 0.25), x * d, h - r.uniform(1, 8))], r.uniform(0.14, 0.28), 6, col=lin(0x4a5160, 0.5))
        roofkit(g, w, d, h, r)
        g.box(0, 0, h, w + 0.4, d + 0.4, 0.5, col=STEELD)
        mesh(name, g)

    def t_spine(name, seed, w, d, h, c):
        """two slabs either side of a lit spine, bridged, one taller"""
        r = random.Random(seed)
        g = G()
        shops(g, w, d, r)
        for s, hh in ((-1, h), (1, h * 0.8)):
            g.box(s * w * 0.29, 0, 5, w * 0.42, d, hh - 5, 'win', lin(0x232c40, 0.6))
            g.box(s * w * 0.29, 0, hh, w * 0.46, d + 0.6, 1.2, col=STEELD)
            roof = G()
        g.box(0, 0, 5, w * 0.16, d * 0.7, h - 2, col=INK)
        for s in (-1, 1):
            g.box(0, s * d * 0.36, 7, 0.55, 0.12, h - 8, 'glow', lit(c, 0.8), top=('glow', lit(c, 0.8)))
            for x in (-w * 0.055, w * 0.055):
                g.box(x, s * d * 0.355, 7, 0.14, 0.1, h - 8, 'glow', lit((1, 1, 1), 0.3))
        for z in (h * 0.35, h * 0.6):
            g.box(0, 0, z, w * 0.3, d * 1.12, 3.2, 'win', lit((1, 0.7, 0.4), 0.95), bottom=True)
        g.cyl(-w * 0.29, 0, h + 1.2, 0.3, 0.08, 18, 6, col=STEELD)
        g.ball(-w * 0.29, 0, h + 19.2, 0.4, 6, 4, 'glow', lit(RD, 0.9))
        mesh(name, g)

    def pagoda(g, z, w, tiers, c, body=0x7a1a1c):
        """tiers of upswept roofs with light along every eave"""
        for k in range(tiers):
            s = 1 - k * 0.15
            W = w * s
            hh = w * 0.3 * (1 - k * 0.08)
            g.box(0, 0, z, W * 0.62, W * 0.62, hh, 'win', lit((1, 0.55, 0.25), 0.95))
            for sx in (-1, 1):
                for sy in (-1, 1):
                    g.box(sx * W * 0.31, sy * W * 0.31, z, W * 0.05, W * 0.05, hh, col=lin(body, 0.4))
            z += hh
            n = 8
            for q in range(4):
                a = q * math.pi / 2
                cc, ss = math.cos(a), math.sin(a)
                T = lambda x, y, zz: (x * cc - y * ss, x * ss + y * cc, zz)
                edge, inner = [], []
                for j in range(n + 1):
                    t = j / n * 2 - 1
                    lift = abs(t) ** 3 * W * 0.1
                    edge.append(T(t * W * 0.62, -W * 0.62, z - W * 0.02 + lift))
                    inner.append(T(t * W * 0.26, -W * 0.26, z + W * 0.17))
                for j in range(n):
                    g.poly([edge[j], edge[j + 1], inner[j + 1], inner[j]], 'solid', lin(0x1b2a3a, 0.7))
                    lo = lambda p: (p[0], p[1], p[2] - W * 0.03)
                    g.poly([lo(edge[j + 1]), lo(edge[j]), T((j / n * 2 - 1) * W * 0.3, -W * 0.3, z - W * 0.03), T(((j + 1) / n * 2 - 1) * W * 0.3, -W * 0.3, z - W * 0.03)], 'solid', lin(body, 0.3))
                g.tube([(p[0], p[1], p[2] - W * 0.012) for p in edge], W * 0.012, 5, 'glow', lit(c, 0.7))
            z += W * 0.15
        g.cyl(0, 0, z, w * 0.03, w * 0.008, w * 0.5, 6, col=lin(0xd9a441, 0.9))
        for k in range(4):
            g.cyl(0, 0, z + w * (0.08 + 0.08 * k), w * 0.055, w * 0.055, w * 0.02, 8, col=lin(0xd9a441, 0.9))
        return z

    t_stack('t0', 1, 24, 22, 74, MG)
    t_stack('t1', 2, 20, 26, 96, CY, 0.36)
    t_round('t2', 3, 11, 82, CY)
    t_round('t3', 4, 9, 62, AM)
    t_flats('t4', 5, 22, 14, 48)
    t_flats('t5', 6, 18, 16, 64)
    t_spine('t6', 7, 26, 18, 104, MG)
    t_spine('t7', 8, 24, 18, 88, CY)
    # a skyscraper with a five-roofed pagoda standing on it
    r = random.Random(9)
    g = G()
    shops(g, 28, 28, r)
    ledge(g, 28, 28, 5, AM)
    g.box(0, 0, 5.7, 26, 26, 52, 'win', lin(0x2c2838, 0.6))
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.box(sx * 13, sy * 13, 5.7, 1.6, 1.6, 53, col=lin(0x5c1618, 0.4))
    ledge(g, 27, 27, 57.7, MG, 0.6)
    pagoda(g, 58.4, 25, 5, AM)
    mesh('t8', g)
    # far blocks: plain masses the windows light up
    for k, (w, d, h) in enumerate(((26, 26, 120), (34, 24, 90), (22, 22, 160), (30, 30, 70))):
        g = G()
        g.box(0, 0, 0, w, d, h * 0.72, 'win', lin(0x232a3c, (0.1, 0.36, 0.6, 0.1)[k]))
        g.box(0, 0, h * 0.72, w * 0.72, d * 0.72, h * 0.28, 'win', lin(0x232a3c, (0.36, 0.1, 0.1, 0.6)[k]))
        c = (CY, MG, VI, AM)[k]
        for x, y, W, D in ((0, -d / 2 - 0.1, w, 0.2), (0, d / 2 + 0.1, w, 0.2), (-w / 2 - 0.1, 0, 0.2, d), (w / 2 + 0.1, 0, 0.2, d)):
            g.box(x, y, h * 0.72 - 0.8, W, D, 0.8, 'glow', lit(c, 0.4))
        g.cyl(0, 0, h, 0.4, 0.1, h * 0.12, 5, col=STEELD)
        g.ball(0, 0, h * 1.12, 0.7, 6, 4, 'glow', lit(RD, 0.9))
        mesh(f'far{k}', g)
    signs()

    # ---- the ring of the city round the ground: the near towers by hand, their signs hung off them
    near = [  # x, y, mesh, turn, half width toward the pitch, height for signs
        (76, 6, 't6', math.pi / 2, 9, 78), (78, 40, 't4', math.pi / 2, 7, 44), (78, -30, 't2', 0, 11, 70), (74, -62, 't5', math.pi / 2, 8, 58), (70, 74, 't1', 0.6, 13, 70),
        (-76, -8, 't0', math.pi / 2, 11, 60), (-79, 28, 't3', 0, 9, 54), (-78, -42, 't4', -math.pi / 2, 7, 44), (-74, 62, 't7', -math.pi / 2, 9, 70), (-70, -76, 't2', 0, 11, 70),
        (36, 98, 't7', 0, 9, 70), (-40, 100, 't0', 0, 11, 60), (-38, -98, 't5', 0, 8, 58), (40, -100, 't8', 0, 14, 50),
    ]
    for i, (x, y, nm, rot, hw, hs) in enumerate(near):
        put(nm, x, y, 0, rot)
        # (toward the pitch)
        a = math.atan2(-y, -x)
        q = round(a / (math.pi / 2)) * math.pi / 2
        nx, ny = math.cos(q), math.sin(q)
        tx, ty = -ny, nx
        for s in (-1, 1):
            # upright signs stand out from the corners, edge on to the wall, both faces lit
            for lv in range(2):
                k = R.randrange(8)
                z = 14 + lv * 13 + R.uniform(-1.5, 2)
                if z + 6 > hs:
                    continue
                put(f'sign{k}', x + nx * (hw + 2.0) + tx * s * (hw * 0.72), y + ny * (hw + 2.0) + ty * s * (hw * 0.72), z, q + (0.35 if s > 0 else -0.35))
        for lv in range(2):
            k = 8 + (i * 5 + lv * 7) % 16
            z = 9.5 + lv * (hs * 0.42)
            put(f'sign{k}', x + nx * (hw + 1.0) + tx * R.uniform(-2, 2), y + ny * (hw + 1.0) + ty * R.uniform(-2, 2), z, q + math.pi / 2, 1.0 if lv == 0 else 1.5)
    # the second and third rings, thinning out into the haze
    pl = [(x, y, 17) for x, y, *_ in near]
    tries = 0
    while len(pl) < 14 + 62 and tries < 9000:
        tries += 1
        q, d = R.random() * TAU, 108 + 260 * R.random() ** 1.5
        x, y = math.cos(q) * d, math.sin(q) * d
        if any(math.hypot(x - a, y - b) < 19 + e for a, b, e in pl) or abs(x) < 16 and abs(y) < 190:
            continue
        pl.append((x, y, 14))
        s = R.uniform(0.8, 1.25)
        if d < 150 and R.random() < 0.55:
            put(R.choice(('t0', 't1', 't2', 't6', 't7')), x, y, 0, R.randrange(4) * math.pi / 2, (1, 1, R.uniform(1.1, 1.5)), 'd_')
        else:
            put(f'far{R.randrange(4)}', x, y, 0, R.randrange(8) * math.pi / 4, (s, s, R.uniform(0.75, 1.5)))
        if d < 190 and R.random() < 0.6:
            a = math.atan2(-y, -x)
            put(f'sign{8 + R.randrange(16)}', x + math.cos(a) * 21, y + math.sin(a) * 21, R.uniform(38, 74), a + math.pi / 2, 2.2)

    # a lattice tower, red and white with light, standing over the city past the orange end
    g = G()
    H = 200.0
    prof = lambda t: 26 * (1 - t) ** 2.1 + 1.6
    n = 18
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        w0, w1, z0, z1 = prof(t0), prof(t1), t0 * H, t1 * H
        c = lin(0xe8431c, 0.4) if (k // 2) % 2 == 0 else lin(0xe9e5dd, 0.4)
        e = lit((1, 0.32, 0.08), 0.5) if (k // 2) % 2 == 0 else lit((1, 0.75, 0.5), 0.35)
        for q in range(4):
            a = q * math.pi / 2 + math.pi / 4
            b = a + math.pi / 2
            P = lambda an, w, z: (math.cos(an) * w, math.sin(an) * w, z)
            rr = 0.9 * (1 - t0) + 0.35
            g.tube([P(a, w0, z0), P(a, w1, z1)], rr, 5, col=c)
            g.tube([P(a, w0 * 1.02, z0), P(a, w1 * 1.02, z1)], rr * 0.4, 4, 'glow', e)
            g.tube([P(a, w0, z0), P(b, w1, z1)], rr * 0.42, 4, col=c)
            g.tube([P(b, w0, z0), P(a, w1, z1)], rr * 0.42, 4, col=c)
            g.tube([P(a, w1, z1), P(b, w1, z1)], rr * 0.5, 4, 'glow' if k % 3 == 2 else 'solid', e if k % 3 == 2 else c)
    g.box(0, 0, H * 0.42, 17, 17, 7, 'win', lit((1, 0.8, 0.55), 0.95), bottom=True)
    g.box(0, 0, H * 0.72, 7, 7, 4, 'win', lit((1, 0.8, 0.55), 0.95), bottom=True)
    g.cyl(0, 0, H, 1.2, 0.2, 38, 6, col=lin(0xe9e5dd, 0.4))
    g.ball(0, 0, H + 38, 1.2, 8, 5, 'glow', lit(RD, 1.0))
    mesh('lattice', g)
    put('lattice', -58, 262, 0, 0.3)
    put('lattice', 74, -300, 0, 0.9, 0.9)

    # a great gate over each end, its edges in the team's light, the scoreboard hung in it
    for nm, c, e in (('gate_b', 0x14295c, (0.12, 0.4, 1.0)), ('gate_o', 0x5c2208, (1.0, 0.4, 0.06))):
        g = G()
        cc = lin(c, 0.6)
        for s in (-1, 1):
            g.cyl(s * 13.5, 0, 0, 1.7, 1.35, 21, 16, col=cc)
            g.cyl(s * 13.5, 0, 0, 2.3, 2.1, 1.6, 16, col=GUN)
            for z in (3.0, 9.5, 16.0):
                g.cyl(s * 13.5, 0, z, 1.72 - z * 0.012, 1.72 - z * 0.012, 0.35, 16, 'glow', lit(e, 0.75), cap=False)
        # the lintel: a long upswept beam in two layers, a straight tie beam under it
        n = 14
        W = 21.5
        for (z, h, d, col, m) in ((21.0, 1.5, 2.6, cc, 'solid'), (22.5, 1.0, 3.4, GUN, 'solid')):
            for j in range(n):
                t0, t1 = j / n * 2 - 1, (j + 1) / n * 2 - 1
                L = lambda t: abs(t) ** 2.6 * 2.4
                ww = W * (1 if z < 22 else 1.07)
                a, b = (t0 * ww, z + L(t0)), (t1 * ww, z + L(t1))
                g.poly([(a[0], -d / 2, a[1]), (b[0], -d / 2, b[1]), (b[0], -d / 2, b[1] + h), (a[0], -d / 2, a[1] + h)], m, col)
                g.poly([(b[0], d / 2, b[1]), (a[0], d / 2, a[1]), (a[0], d / 2, a[1] + h), (b[0], d / 2, b[1] + h)], m, col)
                g.poly([(a[0], -d / 2, a[1] + h), (b[0], -d / 2, b[1] + h), (b[0], d / 2, b[1] + h), (a[0], d / 2, a[1] + h)], m, col)
                g.poly([(a[0], d / 2, a[1]), (b[0], d / 2, b[1]), (b[0], -d / 2, b[1]), (a[0], -d / 2, a[1])], m, col)
            for t in (-1, 1):
                x, zz = t * W * (1 if z < 22 else 1.07), z + 2.4
                g.poly([(x, -d / 2 * -t, zz), (x, d / 2 * -t, zz), (x, d / 2 * -t, zz + h), (x, -d / 2 * -t, zz + h)][::-1], m, col)
        for y in (-1.76, 1.76):
            g.tube([(t * W * 1.07, y, 23.45 + abs(t) ** 2.6 * 2.4) for t in [j / 10 - 1 for j in range(21)]], 0.16, 5, 'glow', lit(e, 0.95))
            g.tube([(t * W, y * 0.77, 21.05 + abs(t) ** 2.6 * 2.4) for t in [j / 10 - 1 for j in range(21)]], 0.09, 5, 'glow', lit(e, 0.6))
        g.box(0, 0, 16.6, 33, 1.5, 1.7, col=cc, bottom=True)
        for y in (-0.8, 0.8):
            g.box(0, y, 17.35, 33, 0.08, 0.16, 'glow', lit(e, 0.9))
        g.box(0, 0, 18.3, 3.4, 1.7, 2.8, col=GUN)
        g.box(0, -0.35, 7.6, 17.6, 0.7, 7.9, col=INK, bottom=True)
        g.poly([(-8.5, -0.72, 7.9), (8.5, -0.72, 7.9), (8.5, -0.72, 15.2), (-8.5, -0.72, 15.2)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        for x in (-7, 7):
            g.box(x, -0.2, 15.4, 0.4, 0.4, 1.4, col=STEELD)
        # paper lanterns strung under the beam
        for s in (-1, 1):
            for k in range(3):
                x = s * (10.4 + k * 0.0)
                z = 14.6 - k * 2.5
                g.cyl(x, 0, z, 0.35, 0.75, 0.45, 10, 'glow', lit((1.0, 0.3, 0.12), 0.35), cap=False)
                g.cyl(x, 0, z + 0.45, 0.75, 0.75, 0.9, 10, 'glow', lit((1.0, 0.42, 0.18), 0.42), cap=False)
                g.cyl(x, 0, z + 1.35, 0.75, 0.35, 0.45, 10, 'glow', lit((1.0, 0.3, 0.12), 0.35), cap=False)
                g.box(x, 0, z + 1.8, 0.05, 0.05, 0.7, col=INK)
        mesh(nm, g)
    put('gate_o', 0, 67, 0, 0)
    put('gate_b', 0, -67, 0, math.pi)

    # ---- the monorail: one beam on pillars right round the ground, out past the stands
    pts = []
    V = octa(17.0)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        for k in range(12):
            pts.append(a + (b - a) * (k + 0.5) / 12)
    for _ in range(26):
        pts = [(pts[i - 1] + pts[i] * 2 + pts[(i + 1) % len(pts)]) / 4 for i in range(len(pts))]
    g = G()
    Z = 11.5
    M = len(pts)
    for i in range(M):
        a, b = pts[i], pts[(i + 1) % M]
        ta, tb = (pts[(i + 1) % M] - pts[i - 1]).normalized(), (pts[(i + 2) % M] - pts[i]).normalized()
        na, nb = Vector((ta.y, -ta.x)), Vector((tb.y, -tb.x))
        sec = [(-0.55, 0), (0.55, 0), (0.55, 1.5), (-0.55, 1.5)]
        for (o0, z0), (o1, z1) in zip(sec, sec[1:] + sec[:1]):
            A = lambda p, nn, o, z: (p.x + nn.x * o, p.y + nn.y * o, Z + z)
            g.poly([A(b, nb, o0, z0), A(a, na, o0, z0), A(a, na, o1, z1), A(b, nb, o1, z1)], 'solid', STEELD)
        for o in (-0.58, 0.58):
            A = lambda p, nn, z: (p.x + nn.x * o, p.y + nn.y * o, Z + z)
            q = [A(b, nb, 0.6), A(a, na, 0.6), A(a, na, 0.85), A(b, nb, 0.85)]
            g.poly(q if o > 0 else q[::-1], 'glow', lit(CY if o < 0 else MG, 0.7), [(i, 0), (i + 1, 0), (i + 1, 1), (i, 1)])
        if i % 8 == 4 and abs(a.x) > 18:
            g.cyl(a.x, a.y, 0, 0.9, 0.65, Z, 10, col=GUN)
            g.box(a.x, a.y, Z - 0.7, 2.4, 2.4, 0.7, col=GUN)
    mesh('track', g)
    put('track')
    for i, p in enumerate(pts):
        empty('rail%03d' % i, p.x, p.y, Z + 1.5)
    # one car of the train (they run nose to tail along the beam), forward = +y
    g = G()
    L, W, H = 9.4, 2.7, 2.9
    sec = [(-0.42, 0), (0.42, 0), (0.5, 0.25), (0.5, 0.72), (0.36, 1.0), (-0.36, 1.0), (-0.5, 0.72), (-0.5, 0.25)]
    for k in range(8):
        (a, b), (c0, d) = sec[k], sec[(k + 1) % 8]
        side = k in (2, 6)
        g.poly([(a * W, L / 2, b * H), (a * W, -L / 2, b * H), (c0 * W, -L / 2, d * H), (c0 * W, L / 2, d * H)], 'solid', lin(0xdfe4ee, 0.8) if not side else INK)
        if side:
            s = 1 if a > 0 else -1
            x = s * (W * 0.5 + 0.02)
            for j in range(6):
                y0, y1 = -L / 2 + 0.7 + j * 1.38, -L / 2 + 1.8 + j * 1.38
                q = [(x, y1, 0.9), (x, y0, 0.9), (x, y0, 1.95), (x, y1, 1.95)]
                g.poly(q if s < 0 else q[::-1], 'glow', lit((1.0, 0.82, 0.55), 0.5))
            q = [(x, L / 2, 0.42), (x, -L / 2, 0.42), (x, -L / 2, 0.58), (x, L / 2, 0.58)]
            g.poly(q if s < 0 else q[::-1], 'glow', lit(CY, 0.8))
    for y, s in ((L / 2, 1), (-L / 2, -1)):
        g.poly([(a * W, y, b * H) for a, b in sec][::-s], 'solid', INK)
        g.poly([(x, y + s * 0.03, z) for x, z in ((-0.9, 1.3), (0.9, 1.3), (0.7, 2.3), (-0.7, 2.3))][::-s], 'glow', lit((1, 0.95, 0.85) if s > 0 else RD, 0.7))
    mesh('train', g)
    put('train', 0, 0, -400)

    # ---- the deck round the ground: rails of light, stands, blossom, kiosks
    bleacher('stand', 26.0, 8, frame=lin(0x3b4150, 0.6))
    for sx in (-1, 1):
        for y in (-20, 20):
            stand('stand', sx * 45.6, y, -math.pi / 2 * sx, 26.0, 8)
    bleacher('stand_s', 11.0, 5, frame=lin(0x3b4150, 0.6))
    for sy in (-1, 1):
        for x in (-21, 21):
            stand('stand_s', x, sy * 55.6, 0 if sy > 0 else math.pi, 11.0, 5)
    g = G()
    L = 5.2
    for x in (0, L / 2):
        g.box(x, 0, 0, 0.12, 0.12, 1.15, col=STEELD)
    g.box(L / 2, 0, 1.12, L, 0.16, 0.1, col=STEELD)
    g.box(L / 2, -0.07, 1.05, L, 0.05, 0.06, 'glow', lit((1, 1, 1), 0.35), bottom=True)
    g.box(L / 2, 0, 0.16, L, 0.03, 0.82, col=lin(0x2a3346, 0.9), bottom=True)
    for nm, c in (('rail_b', (0.12, 0.45, 1.0)), ('rail_o', (1.0, 0.42, 0.06))):
        for k in range(len(g.m)):
            if g.m[k] == 'glow':
                g.c[k] = [lit(c, 0.6)] * len(g.c[k])
        mesh(nm, g)
    V = octa(2.6)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        n = round((b - a).length / L)
        d = (b - a) / n
        for k in range(n):
            p = a + d * k
            m = p + d / 2
            if abs(m.x) < 14 and abs(m.y) > 50:
                continue
            put('rail_b' if m.y < 0 else 'rail_o', p.x, p.y, 0, math.atan2(d.y, d.x), (d.length / L, 1, 1))
    broad('cherry0', 31, 7.0, 3.7, 7, 24, 2.3, 'cherry', 0xe0559a, 0xffc4e2, 0x2a2024, 0.26)
    broad('cherry1', 32, 6.0, 3.3, 6, 24, 2.1, 'cherry', 0xd84a94, 0xffb6da, 0x2a2024, 0.24)
    g = G()
    g.cyl(0, 0, 0, 1.5, 1.6, 0.6, 12, col=GUN, capc=lin(0x1a120c, 0))
    g.cyl(0, 0, 0.42, 1.62, 1.62, 0.1, 12, 'glow', lit((1.0, 0.35, 0.7), 0.6), cap=False)
    mesh('tub', g)
    for x, y, a in ring(11.5, 11.5, 0.5):
        if abs(x) < 17 and abs(y) > 50:
            continue
        put('tub', x, y, 0)
        put(f'cherry{R.randrange(2)}', x, y, 0.45, R.random() * TAU, R.uniform(0.9, 1.15))
        empty('pool', x, y, 0)
    g = G()
    g.box(0, 0, 0, 4.2, 2.6, 2.7, col=GUN)
    g.box(0, -1.32, 1.05, 3.6, 0.05, 1.25, 'win', lit((1, 0.62, 0.28), 0.95))
    g.box(0, -1.5, 0.95, 3.9, 0.5, 0.08, col=lin(0x8a5730, 0.3), bottom=True)
    g.box(0, -0.4, 2.7, 4.8, 3.9, 0.25, col=lin(0x7a1a1c, 0.4), bottom=True)
    for k in range(5):
        g.cyl(-1.8 + k * 0.9, -2.1, 2.0, 0.24, 0.24, 0.5, 8, 'glow', lit((1.0, 0.35, 0.12), 0.45))
    mesh('kiosk', g)
    for sx in (-1, 1):
        for y in (-2.6, 2.6):
            put('kiosk', sx * 50.5, y, 0, -math.pi / 2 * sx)
    # masts with floodlights, slim, at the corners
    g = G()
    g.cyl(0, 0, 0, 0.55, 0.32, 27, 10, col=GUN)
    for z in (6, 12, 18, 24):
        g.cyl(0, 0, z, 0.56 - z * 0.008, 0.56 - z * 0.008, 0.25, 10, 'glow', lit(VI, 0.7), cap=False)
    g.box(0, -0.3, 26.6, 7.2, 0.5, 3.4, col=INK, bottom=True)
    for r_ in range(3):
        for k in range(6):
            x, z = -3.0 + k * 1.2, 26.9 + r_ * 1.05
            g.poly([(x - 0.45, -0.58, z), (x + 0.45, -0.58, z), (x + 0.45, -0.58, z + 0.8), (x - 0.45, -0.58, z + 0.8)], 'lamp', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    mesh('mast', g)
    for x, y in ((49, 41), (49, -41), (-49, 41), (-49, -41)):
        put('mast', x, y, 0, math.atan2(y * 0.5, x) - math.pi / 2)
        empty('beam', x, y, 28.0)
    # the big screens on the towers either side
    g = G()
    g.box(0, 0.3, -0.5, 20.6, 0.6, 12.4, col=INK, bottom=True)
    g.poly([(-9.8, -0.02, 0), (9.8, -0.02, 0), (9.8, -0.02, 11.4), (-9.8, -0.02, 11.4)], 'video', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    mesh('video', g)
    put('video', 66.3, 6, 27, -math.pi / 2)
    put('video', -64.3, -8, 25, math.pi / 2)
    put('video', 60.5, 64, 36, -math.pi / 4 - 0.2, 0.8)
    put('video', -61, -66, 34, math.pi * 0.75 - 0.2, 0.8)
    # cables slung between the near towers
    g = G()
    for (a, b, z) in ((0, 1, 34), (0, 2, 40), (1, 4, 38), (2, 3, 44), (5, 6, 42), (5, 7, 36), (6, 8, 46), (7, 9, 38)):
        A, B = Vector(near[a][:2]) * 0.93, Vector(near[b][:2]) * 0.93
        for o in (0, 1.1):
            g.tube([(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, z + o - 16 * t * (1 - t)) for t in [k / 10 for k in range(11)]], 0.07, 3, col=INK)
    mesh('cables', g)
    put('cables', prefix='d_')

    # ---- a koi, for the holograms: head at +x, 1 long; colour = (which part, how far back, rim)
    g = G()
    n, m = 22, 14
    prof = lambda t: (0.5 * math.sin(math.pi * min(1, t * 1.02) ** 0.62)) ** 0.9 * (1 - 0.62 * t) * 0.36 + 0.012
    for i in range(n):
        for j in range(m):
            q = []
            nr = []
            for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                t = a / n
                an = b / m * TAU
                rr = prof(t)
                q.append((0.5 - t * 0.78, math.cos(an) * rr * 0.72, math.sin(an) * rr))
                nr.append((0.0, math.cos(an), math.sin(an)))
            g.poly(q, 'holo', (0.0, i / n, 0, 1), [(i / n, j / m), ((i + 1) / n, j / m), ((i + 1) / n, (j + 1) / m), (i / n, (j + 1) / m)], False, nr)

    def fin(P, part):
        """a fan of fin: root edge to trailing edge, both faces"""
        for k in range(len(P) - 1):
            (a, b), (c0, d) = P[k], P[k + 1]
            g.poly([a, b, d, c0], 'holo', (part, 0.5, 0, 1), [(0, k / len(P)), (1, k / len(P)), (1, (k + 1) / len(P)), (0, (k + 1) / len(P))])
    # tail: two long lobes
    fin([((-0.26, 0, 0.0), (-0.52, 0, 0.0)), ((-0.265, 0, 0.012), (-0.66, 0, 0.09)), ((-0.265, 0, 0.018), (-0.74, 0, 0.18)), ((-0.255, 0, 0.022), (-0.68, 0, 0.23))], 1.0)
    fin([((-0.255, 0, -0.022), (-0.64, 0, -0.2)), ((-0.265, 0, -0.018), (-0.7, 0, -0.15)), ((-0.265, 0, -0.012), (-0.62, 0, -0.07)), ((-0.26, 0, 0.0), (-0.52, 0, 0.0))], 1.0)
    fin([((0.16, 0, 0.1), (0.1, 0, 0.21)), ((0.06, 0, 0.1), (-0.02, 0, 0.2)), ((-0.06, 0, 0.075), (-0.15, 0, 0.13))], 0.8)
    for s in (-1, 1):
        fin([((0.28, s * 0.07, -0.05), (0.2, s * 0.26, -0.13)), ((0.23, s * 0.075, -0.06), (0.1, s * 0.27, -0.16)), ((0.18, s * 0.075, -0.065), (0.04, s * 0.2, -0.15))], 0.8)
        fin([((0.0, s * 0.05, -0.06), (-0.06, s * 0.14, -0.13)), ((-0.05, s * 0.045, -0.055), (-0.14, s * 0.13, -0.13))], 0.8)
        g.tube([(0.47, s * 0.035, -0.02), (0.52, s * 0.06, -0.06), (0.53, s * 0.085, -0.1)], 0.004, 4, 'holo', (0.8, 0, 0, 1))
        g.ball(0.41, s * 0.062, 0.03, 0.013, 6, 4, 'holo', (0.3, 0, 1, 1))
    mesh('koi', g)
    put('koi', 0, 0, -500)
    # a flying car: a low wedge, its lights fore and aft (forward = +y)
    g = G()
    g.box(0, 0, 0, 2.0, 4.6, 0.7, col=lin(0x20242e, 0.9), bottom=True)
    g.box(0, -0.3, 0.7, 1.5, 2.2, 0.55, col=lin(0x0c1018, 1.0))
    g.box(0, 2.32, 0.2, 1.7, 0.06, 0.2, 'glow', lit((1, 0.95, 0.85), 1.0))
    g.box(0, -2.32, 0.2, 1.8, 0.06, 0.2, 'glow', lit(RD, 1.0))
    g.box(0, 0, -0.08, 1.5, 3.6, 0.06, 'glow', lit(CY, 0.8), bottom=False)
    mesh('flyer', g)
    put('flyer', 0, 0, -600)


{'park': park, 'tokyo': tokyo}[WHICH]()
tris = {n: sum(len(p.vertices) - 2 for p in m.polygons) for n, m in MESH.items()}
tot = 0
for o in SC.objects:
    if o.data:
        tot += tris[o.data.name.split('.')[0]] if o.data.name.split('.')[0] in tris else 0
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=False, export_apply=False, export_materials='EXPORT', export_normals=True,
                          export_texcoords=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=False, export_morph=False)
print('WROTE', OUT, os.path.getsize(OUT) // 1024, 'KB;', len(MESH), 'meshes,', len(SC.objects), 'objects,', tot, 'triangles in the scene')
print('biggest:', sorted(tris.items(), key=lambda a: -a[1])[:10])
