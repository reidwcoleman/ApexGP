# Boostball's two worlds, everything that stands beyond the walls. Metres, z up, in the game's own frame
# (blue's goal at -y, orange's at +y; the walls at x = +-40.96, y = +-51.2, the goals back to 60).
# Each thing is modelled once and set out as linked duplicates, so the file holds one mesh and many
# places; the game draws every mesh instanced.
#   blender -b --python blender/boostmaps.py -- park|tokyo|miami|temple|coliseum|jungle|reef [low]  ->  blender/out/<map>.glb, <map>_low.glb
#   node tools/boost/pack.mjs park park_low tokyo tokyo_low        ->  public/boost/*.bin (what ships)
# `low` is Chromebook mode's: the same place, fewer sides to round things, hair-thin things and d_* left out.
# The material's NAME says how the game shades it (src/boost/render/world.ts):
#   solid  colour from the vertices, alpha = gloss          leaf   leaf cards (uv: leaves.webp)
#   win    a park tower's glass, uv in metres                glow   a light, alpha = strength
#   wall   a city facade, uv in metres, alpha = its kind      halo   a sign's light on the wall behind it
#   flow   traffic seen as a stream of lamps, uv.x in metres
#   sign   uv into signs.webp                               lamp   floodlights (on after dark)
#   cloth  banners, waving, uv 0..1                         screen the live scoreboard
#   video  the big city screens, uv 0..1                    people the crowd (alpha 1 = shirt)
#   holo   holograms                                        hedge  clipped hedges
#   weed   kelp, fronds: swaying (alpha = how far up it)    fall   falling water, uv in metres, red = across it
# Objects named d_* are left out in Chromebook mode. The jungle and the reef are in boostfar.py, the temple in the mist in boosttemple.py, the coliseum in boostcoliseum.py, Miami Keys in boostmiami.py.
import bpy, sys, os, math, random
from mathutils import Vector, Matrix

WHICH = sys.argv[sys.argv.index('--') + 1]
LOW = 'low' in sys.argv
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'blender', 'out', WHICH + ('_low' if LOW else '') + '.glb')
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
    whole = False  # (kept in full detail even in the low version)
    cards = 0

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
        if LOW:
            n = max(4, round(n * (0.5 if max(r0, r1) < 1.2 else 0.7)))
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
        if LOW and not s.whole:
            if m == 'solid' and (max(r) if isinstance(r, (list, tuple)) else r) < 0.045:
                return
            n = 3 if n < 7 else 4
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

    def ball(s, x, y, z, r, seg=10, rings=6, m='solid', col=(0.5, 0.5, 0.5, 0.3), sz=1.0, least=(4, 2)):
        if LOW and not s.whole:
            seg, rings = max(least[0], seg // 2), max(least[1], rings // 2)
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
    if LOW and prefix:
        return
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
    if LOW:
        # (every other card, each bigger to cover for the one that's gone)
        g.cards += 1
        if g.cards % 2:
            return
        w, h = w * 1.38, h * 1.38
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
        g.whole = True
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
        if WHICH in ('tokyo', 'miami'):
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
    """the live scoreboard, facing -y: the screen let into a deep bevelled housing, a light down each side in the
    colour of the team whose score is there, a hood over it with two lamps, the works of it in a box behind"""
    lit = lambda c, a: (c[0], c[1], c[2], a)
    g = G()
    IN, GR, ST = lin(0x0c0e13, 0.4), lin(0x1b2029, 0.5), lin(0x4a545c, 0.5)
    a, b, y0 = W / 2, 0.55, -0.42
    X, Z0, Z1 = a + b, z - b, z + H + b
    g.poly([(-a, 0.02, z), (a, 0.02, z), (a, 0.02, z + H), (-a, 0.02, z + H)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    # the bevel, from the front of the housing in to the glass
    f = 0.24
    O = [(-X + f, y0, Z0 + f), (X - f, y0, Z0 + f), (X - f, y0, Z1 - f), (-X + f, y0, Z1 - f)]
    I = [(-a, 0.03, z), (a, 0.03, z), (a, 0.03, z + H), (-a, 0.03, z + H)]
    P = [(-X, y0 + 0.14, Z0), (X, y0 + 0.14, Z0), (X, y0 + 0.14, Z1), (-X, y0 + 0.14, Z1)]
    B = [(-X, 1.0, Z0), (X, 1.0, Z0), (X, 1.0, Z1), (-X, 1.0, Z1)]
    for k in range(4):
        m = (k + 1) % 4
        g.poly([O[k], O[m], I[m], I[k]], 'solid', IN)
        g.poly([P[k], P[m], O[m], O[k]], 'solid', GR)
        g.poly([B[k], B[m], P[m], P[k]], 'solid', frame)
    g.poly([(X, 1.0, Z0), (-X, 1.0, Z0), (-X, 1.0, Z1), (X, 1.0, Z1)], 'solid', frame)
    g.box(0, 1.35, z + H * 0.14, W * 0.72, 0.8, H * 0.72, col=IN, bottom=True)
    # the lights down its sides (blue's score is on the left, as it's seen)
    for s, c in ((-1, (0.05, 0.3, 1.0)), (1, (1.0, 0.3, 0.03))):
        g.box(s * (X + 0.13), 0.15, Z0 + 0.25, 0.16, 0.5, Z1 - Z0 - 0.5, 'glow', lit(c, 0.62), bottom=True)
        g.box(s * (X + 0.3), 0.35, Z0 + 0.1, 0.18, 0.8, Z1 - Z0 - 0.2, col=GR, bottom=True)
    # the hood, its lamps
    g.poly([(-X - 0.4, -1.25, Z1 + 0.34), (X + 0.4, -1.25, Z1 + 0.34), (X + 0.4, 1.1, Z1 + 0.62), (-X - 0.4, 1.1, Z1 + 0.62)], 'solid', frame)
    g.poly([(-X - 0.4, 1.1, Z1), (X + 0.4, 1.1, Z1), (X + 0.4, -1.25, Z1 + 0.2), (-X - 0.4, -1.25, Z1 + 0.2)], 'solid', GR)
    g.poly([(-X - 0.4, -1.25, Z1 + 0.2), (X + 0.4, -1.25, Z1 + 0.2), (X + 0.4, -1.25, Z1 + 0.34), (-X - 0.4, -1.25, Z1 + 0.34)], 'solid', GR)
    for s in (-1, 1):
        x = s * (X + 0.4)
        g.poly([(x, -1.25, Z1 + 0.2), (x, 1.1, Z1), (x, 1.1, Z1 + 0.62), (x, -1.25, Z1 + 0.34)][::s], 'solid', frame)
        g.box(s * W * 0.27, -1.0, Z1 + 0.05, 2.0, 0.22, 0.12, 'glow', lit((1.0, 0.92, 0.78), 0.55), bottom=True)
    if posts:
        # two braced columns, a walkway behind for whoever mends it
        for s in (-1, 1):
            x = s * W * 0.3
            g.cyl(x, 0.75, 0, 0.62, 0.62, 0.5, 10, col=lin(0xa7aaa4, 0.1))
            g.cyl(x, 0.75, 0.5, 0.36, 0.3, z - 0.7, 12, col=ST)
            g.tube([(x, 0.75, z * 0.55), (x * 1.5, 0.75, Z0)], 0.13, 6, col=ST)
            g.tube([(x, 0.75, z * 0.55), (x * 0.35, 0.75, Z0)], 0.13, 6, col=ST)
        for h in (0.3, 0.62):
            g.tube([(-W * 0.3, 0.75, z * h), (W * 0.3, 0.75, z * h)], 0.13, 6, col=ST)
        for s in (-1, 1):
            g.tube([(-s * W * 0.3, 0.75, z * 0.3), (s * W * 0.3, 0.75, z * 0.62)], 0.07, 5, col=ST)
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
    screen('board', 17.0, 6.4, 13.2)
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
    if LOW:
        g.cyl(0, 0, 0.68, 0.95, 0.3, 0.36, 12, col=lin(0x3f7a2a, 0))
    for k in range(44):
        q, d = rr.random() * TAU, math.sqrt(rr.random()) * 0.85
        x, y, z = math.cos(q) * d, math.sin(q) * d, 0.72 + (1 - d) * 0.35 + rr.uniform(0, 0.12)
        fr = rr.uniform(0.08, 0.13)
        if LOW and k % 3:
            rr.randrange(5)
            continue
        if not LOW:
            g.ball(x, y, z - 0.12, 0.2, 5, 3, col=lin(0x3f7a2a, 0))
        g.ball(x, y, z + 0.04, fr * (1.4 if LOW else 1), 5, 3, col=FL[rr.randrange(5)])
    mesh('planter', g)
    for x, y, a in ring(9.6, 13.0):
        if abs(x) < 9 and abs(y) > 50:
            continue
        put('lamp_p', x, y, 0, a)
        empty('pool', x, y, 0)
    for x, y, a in ring(10.6, 13.0, 0.95):
        put('bench', x, y, 0, a - math.pi / 2, 1, 'd_')
    for x, y, a in ring(8.4, 26.0, 0.5):
        # (not where the goals stand)
        if abs(x) < 9 and abs(y) > 50:
            continue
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
# The walls are pictures: kinds of facade rendered with their rooms, balconies and pipes in Cycles
# (blender/boostfacades.py), 12 m x 24 m tiles laid on in metres. `wall`: rgb = tint, alpha = kind / 8.
KIND = {'flats': 0, 'office': 1, 'capsule': 2, 'works': 3, 'club': 4, 'block': 5, 'street': 6}
FL, BAY = 24.0 / 7, 3.0


def wall(g, x, y, z, w, d, floors, kind, tint=(1, 1, 1), row=0, roof=True):
    """a block faced on all four sides: w and d whole bays (3 m), so many storeys; returns its top"""
    h = floors * FL
    X, Y = w / 2, d / 2
    c = (tint[0], tint[1], tint[2], KIND[kind] / 8)
    u = BAY * R.randrange(4)
    for (ax, ay), (bx, by), L in (((-X, -Y), (X, -Y), w), ((X, -Y), (X, Y), d), ((X, Y), (-X, Y), w), ((-X, Y), (-X, -Y), d)):
        g.poly([(x + ax, y + ay, z), (x + bx, y + by, z), (x + bx, y + by, z + h), (x + ax, y + ay, z + h)], 'wall', c, [(u, row * FL), (u + L, row * FL), (u + L, (row + floors) * FL), (u, (row + floors) * FL)])
        u += L
    if roof:
        g.poly([(x - X, y - Y, z + h), (x + X, y - Y, z + h), (x + X, y + Y, z + h), (x - X, y + Y, z + h)], 'solid', lin(0x2a2838, 0.2))
    return z + h


def tokyo():
    people()
    INK, STEELD, GUN = lin(0x1c1c28, 0.5), lin(0x474b5e, 0.55), lin(0x2c2e40, 0.5)
    CY, MG, AM, VI, RD, GR = (0.1, 0.85, 1.0), (1.0, 0.12, 0.55), (1.0, 0.55, 0.12), (0.5, 0.2, 1.0), (1.0, 0.1, 0.08), (0.3, 1.0, 0.35)
    lit = lambda c, a: (c[0], c[1], c[2], a)
    # (each sign's own light, for the glow it throws on the wall behind it)
    SC_ = [RD, MG, CY, AM, VI, GR, (0.2, 0.45, 1.0), AM, AM, RD, MG, CY, GR, AM, AM, (0.2, 0.45, 1.0), CY, (0.2, 0.45, 1.0), AM, MG, VI, RD, GR, RD]

    def signcell(k):
        if k < 8:
            return (k / 8, 0.5, (k + 1) / 8, 1.0)
        k -= 8
        return ((k % 4) / 4, 0.5 - (k // 4 + 1) / 8, (k % 4 + 1) / 4, 0.5 - (k // 4) / 8)

    def sign(g, k, x, y, z, s=1.0, rot=0.0, both=True):
        """sign k (0-7 upright 2.6 x 10.4, 8-23 wide 9 x 4.5), its middle at x, y, z, facing -y turned by rot"""
        W, H = (2.6 * s, 10.4 * s) if k < 8 else (9.0 * s, 4.5 * s)
        u0, v0, u1, v1 = signcell(k)
        c, q = math.cos(rot), math.sin(rot)
        D = 0.3
        g.box(x, y, z - H / 2 - 0.12, W + 0.26, D * 2 - 0.04, H + 0.24, col=INK, bottom=True, rot=rot)
        for f in ((-1, 1) if both else (-1,)):
            yy = f * D
            P = lambda a, e: (x + a * c - yy * q, y + a * q + yy * c, z + e)
            g.poly([P(W / 2 * f, -H / 2), P(-W / 2 * f, -H / 2), P(-W / 2 * f, H / 2), P(W / 2 * f, H / 2)], 'sign', (1, 1, 1, 1), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    HALO = []

    def roofkit(g, x0, y0, w, d, z, r, mast=True):
        """water tanks on legs, plant, ducts, dishes, a mast with its lamp, and a parapet"""
        for X, Y, W, D in ((0, -d / 2 + 0.15, w, 0.3), (0, d / 2 - 0.15, w, 0.3), (-w / 2 + 0.15, 0, 0.3, d), (w / 2 - 0.15, 0, 0.3, d)):
            g.box(x0 + X, y0 + Y, z, W, D, 0.9, col=STEELD)
        for _ in range(3):
            x, y = x0 + r.uniform(-w * 0.3, w * 0.3), y0 + r.uniform(-d * 0.3, d * 0.3)
            q = r.random()
            if q < 0.4:
                g.cyl(x, y, z + 1.0, 1.25, 1.25, 2.3, 10, col=STEELD)
                g.cyl(x, y, z + 3.3, 1.35, 0.1, 0.6, 10, col=GUN)
                for a in range(4):
                    g.box(x + math.cos(a * 1.57 + 0.78) * 0.9, y + math.sin(a * 1.57 + 0.78) * 0.9, z, 0.14, 0.14, 1.0, col=GUN)
            elif q < 0.8:
                g.box(x, y, z, r.uniform(2, 4), r.uniform(1.8, 3), r.uniform(1.3, 2.4), col=GUN)
            else:
                g.cyl(x, y, z, 0.1, 0.1, 1.6, 5, col=STEELD)
                g.cyl(x, y, z + 1.6, 0.15, 1.4, 0.7, 10, col=lin(0x9a9fb5, 0.4))
        if mast:
            x, y, h = x0 + r.uniform(-w * 0.25, w * 0.25), y0 + r.uniform(-d * 0.25, d * 0.25), r.uniform(5, 11)
            g.cyl(x, y, z, 0.14, 0.05, h, 4, col=STEELD, cap=False)
            g.ball(x, y, z + h, 0.3, 5, 3, 'glow', lit(RD, 0.9))

    def edge(g, x, y, w, d, z, c, a=0.5, t=0.16):
        """a line of light round a block at height z"""
        for X, Y, W, D in ((0, -d / 2 - 0.08, w + 0.3, 0.1), (0, d / 2 + 0.08, w + 0.3, 0.1), (-w / 2 - 0.08, 0, 0.1, d + 0.3), (w / 2 + 0.08, 0, 0.1, d + 0.3)):
            g.box(x + X, y + Y, z, W, D, t, 'glow', lit(c, a), top=('glow', lit(c, a)))

    def slab(g, x, y, w, d, z, t=0.6, o=0.8, col=None):
        g.box(x, y, z, w + o * 2, d + o * 2, t, col=col or STEELD, bottom=True)

    TINT = [(1, 1, 1), (1.15, 0.9, 0.95), (0.85, 0.95, 1.2), (1.1, 1.05, 0.85), (0.95, 0.85, 1.15)]

    # ---------------------------------------------------------------- the street's edge: shops with flats,
    # clubs and workshops over them, three to nine storeys, signs on every corner, boards on the roofs
    def mid(name, seed, w, d, floors, kind, neon, billboard=None, step=0):
        r = random.Random(seed)
        g = G()
        t = r.choice(TINT)
        z = wall(g, 0, 0, 0, w, d, 2, 'street', (1, 1, 1), row=2 * r.randrange(3), roof=False)
        slab(g, 0, 0, w, d, z - 0.25, 0.4, 0.9, GUN)
        z = wall(g, 0, 0, z, w, d, floors, kind, t)
        if step:
            edge(g, 0, 0, w, d, z, neon, 0.4)
            roofkit(g, w * 0.36, 0, w * 0.2, d * 0.8, z, r, False)
            z = wall(g, -BAY, 0, z, w - 6, d - 3, step, kind, t)
            roofkit(g, -BAY, 0, w - 6, d - 3, z, r)
        else:
            roofkit(g, 0, 0, w, d, z, r)
        edge(g, -BAY if step else 0, 0, w - 6 if step else w, d - 3 if step else d, z + 0.9, neon, 0.55)
        H = 2 * FL + floors * FL
        # upright signs edge-on at the corners, a wide one flat on the front
        for s in (-1, 1):
            if r.random() < 0.85:
                k = r.randrange(8)
                sc = min(1.0, (H - 9) / 11)
                if sc > 0.5:
                    sign(g, k, s * (w / 2 - 1.0), -d / 2 - 1.75 * sc, 8.4 + 5.2 * sc, sc, math.pi / 2)
                    HALO.append((name, s * (w / 2 - 1.0), -d / 2 - 0.05, 8.4 + 5.2 * sc, 5.5, 12 * sc, SC_[k]))
        k = 8 + r.randrange(16)
        sign(g, k, r.uniform(-1, 1) * w * 0.12, -d / 2 - 0.4, 2 * FL + 2.9, 0.85 if w > 14 else 0.7, 0, False)
        HALO.append((name, 0, -d / 2 - 0.05, 2 * FL + 2.9, 13, 9, SC_[k]))
        if billboard is not None:
            # a big board on a frame of steel up on the roof
            zz = z + 1.2
            for X in (-3.6, 0, 3.6):
                g.box(X, -d / 2 + 1.6, z, 0.25, 0.25, 2.2, col=STEELD)
                g.tube([(X, -d / 2 + 1.7, z + 5.4), (X, -d / 2 + 4.4, z)], 0.1, 4, col=STEELD)
            sign(g, billboard, 0, -d / 2 + 1.3, zz + 4.2, 1.35, 0, False)
        # a stair zigzagging up the side
        for f in range(floors):
            a, b = 2 * FL + f * FL, 2 * FL + (f + 1) * FL
            q = 1 if f % 2 else -1
            g.poly([(w / 2 + 0.1, -q * 2.0, a), (w / 2 + 1.1, -q * 2.0, a), (w / 2 + 1.1, q * 2.0, b), (w / 2 + 0.1, q * 2.0, b)][::1], 'solid', STEELD)
            g.box(w / 2 + 0.6, 0, b - 0.1, 1.2, 5.0, 0.1, col=GUN, bottom=True)
        mesh(name, g)

    mids = []
    specs = [(12, 12, 4, 'flats', MG, 16, 0), (18, 12, 3, 'club', CY, None, 0), (12, 12, 6, 'block', AM, None, 0), (24, 12, 3, 'block', VI, 11, 2), (12, 12, 7, 'club', MG, None, 0), (18, 15, 5, 'flats', CY, None, 3),
             (12, 12, 3, 'works', RD, 9, 0), (18, 12, 6, 'capsule', CY, None, 0), (24, 12, 4, 'flats', AM, 19, 0), (12, 15, 8, 'block', VI, None, 0), (18, 12, 4, 'works', AM, 20, 2), (12, 12, 5, 'capsule', MG, None, 0)]
    for i, (w, d, f, k, c, bb, st) in enumerate(specs):
        mid(f'm{i}', 100 + i, w, d, f, k, c, bb, st)
        mids.append((f'm{i}', w, d))

    # ---------------------------------------------------------------- the towers behind them
    def tower(name, seed, w, d, tiers, c, c2, crown, big=None):
        """tiers: (storeys, kind, how many bays narrower than the one below)"""
        r = random.Random(seed)
        g = G()
        z = wall(g, 0, 0, 0, w + 6, d + 6, 2, 'street', row=2 * r.randrange(3))
        edge(g, 0, 0, w + 6, d + 6, z, c, 0.5)
        W, D = w, d
        for i, (fl, kind, cut) in enumerate(tiers):
            W, D = W - cut * BAY, D - cut * BAY
            z0 = z
            z = wall(g, 0, 0, z, W, D, fl, kind, r.choice(TINT))
            # corner piers with a tube of light up them
            for sx in (-1, 1):
                for sy in (-1, 1):
                    g.box(sx * W / 2, sy * D / 2, z0, 1.0, 1.0, z - z0 + 0.6, col=GUN)
                    if (sx * sy > 0) == (i % 2 == 0):
                        g.box(sx * (W / 2 + 0.52), sy * (D / 2 + 0.52), z0 + 1, 0.16, 0.16, z - z0 - 1.5, 'glow', lit(c if i % 2 == 0 else c2, 0.6))
            slab(g, 0, 0, W, D, z, 0.6, 0.7)
            edge(g, 0, 0, W + 1.4, D + 1.4, z + 0.2, c2 if i % 2 == 0 else c, 0.6, 0.22)
            z += 0.6
        if big is not None:
            # a great upright sign down the front, and one round the side
            for k, a in ((big, 0), ((big + 3) % 8, math.pi / 2)):
                hh = 2.4
                X, Y = (0, -(w / 2 + 0.9)) if a == 0 else (w / 2 + 0.9, 0)
                sign(g, k, X, Y if a else -(d / 2 + 0.9), 2 * FL + 16 + r.uniform(0, 8), hh, a, False)
        if crown == 'frame':
            for sx in (-1, 1):
                g.tube([(sx * W * 0.4, -D * 0.4, z), (sx * W * 0.32, 0, z + 9), (sx * W * 0.4, D * 0.4, z)], 0.3, 5, col=STEELD)
            g.tube([(-W * 0.32, 0, z + 9), (W * 0.32, 0, z + 9)], 0.3, 5, 'glow', lit(c, 0.8))
            roofkit(g, 0, 0, W * 0.7, D * 0.7, z, r)
        elif crown == 'spire':
            wall(g, 0, 0, z, max(6, W - 6), max(6, D - 6), 2, 'office')
            zz = z + 2 * FL
            g.cyl(0, 0, zz, 1.4, 0.15, 24, 6, col=STEELD)
            for k in range(4):
                g.cyl(0, 0, zz + 3 + k * 4.5, 1.7 - k * 0.3, 1.7 - k * 0.3, 0.35, 8, 'glow', lit(c, 0.8))
            g.ball(0, 0, zz + 24, 0.5, 6, 4, 'glow', lit(RD, 1.0))
        elif crown == 'ring':
            g.cyl(0, 0, z, W * 0.3, W * 0.3, 4, 16, col=GUN)
            g.cyl(0, 0, z + 4, W * 0.62, W * 0.7, 2.2, 24, col=STEELD)
            g.cyl(0, 0, z + 6.2, W * 0.705, W * 0.705, 0.5, 24, 'glow', lit(c, 0.9))
            g.cyl(0, 0, z + 3.7, W * 0.62, W * 0.62, 0.3, 24, 'glow', lit(c2, 0.7))
            g.cyl(0, 0, z + 6.7, 0.3, 0.06, 13, 5, col=STEELD)
        elif crown == 'pods':
            # capsules bolted on, sticking out at all depths
            for k in range(26):
                q = r.randrange(4)
                a = q * math.pi / 2
                u, zz = r.uniform(-W * 0.42, W * 0.42), 2 * FL + r.randrange(2, 16) * FL
                e = (D if q % 2 == 0 else W) / 2 + 0.9
                x, y = u * math.cos(a) + e * math.sin(a), u * math.sin(a) - e * math.cos(a)
                g.box(x, y, zz + 0.2, 2.7, 2.2, FL - 0.4, col=lin(0x8d86a0, 0.4), bottom=True, rot=a)
                g.cyl(x + math.sin(a) * 1.12, y - math.cos(a) * 1.12, zz + FL / 2 - 0.02, 0.01, 0.01, 0.04, 3, col=INK)
                n = 12
                cx, cy = x + math.sin(a) * 1.13, y - math.cos(a) * 1.13
                pts = [(cx + math.cos(a) * math.cos(j / n * TAU) * 0.85, cy + math.sin(a) * math.cos(j / n * TAU) * 0.85, zz + FL / 2 + math.sin(j / n * TAU) * 0.85) for j in range(n)]
                g.poly(pts, 'glow', lit(r.choice(((1, 0.72, 0.4), (0.55, 0.85, 1.0), (1, 0.5, 0.7), (0.2, 0.18, 0.3))), 0.12))
            roofkit(g, 0, 0, W, D, z, r)
        else:
            roofkit(g, 0, 0, W, D, z, r)
        mesh(name, g)

    tower('t0', 1, 24, 21, [(12, 'office', 0), (9, 'office', 1), (5, 'club', 1)], CY, MG, 'spire', 2)
    tower('t1', 2, 21, 21, [(10, 'flats', 0), (10, 'flats', 0), (4, 'office', 1)], MG, VI, 'frame', 4)
    tower('t2', 3, 18, 18, [(19, 'capsule', 0)], AM, CY, 'pods', None)
    tower('t3', 4, 27, 18, [(8, 'club', 0), (12, 'office', 1), (6, 'office', 1)], VI, CY, 'ring', 1)
    tower('t4', 5, 24, 18, [(16, 'works', 0), (6, 'office', 1)], AM, RD, 'frame', 5)
    tower('t5', 6, 18, 18, [(9, 'club', 0), (9, 'club', 1), (9, 'office', 0)], MG, CY, 'spire', 6)
    tower('t6', 7, 30, 15, [(14, 'block', 0), (5, 'flats', 1)], CY, AM, 'none', 0)

    # far blocks: the same walls, nothing on them but a crown of light
    for k, (w, d, tiers) in enumerate(((27, 27, ((26, 'office'), (9, 'office'))), (36, 24, ((20, 'flats'), (7, 'club'))), (24, 24, ((34, 'office'), (12, 'club'))), (30, 30, ((16, 'block'), (8, 'office'))), (21, 21, ((40, 'club'), (8, 'office'))))):
        g = G()
        z, W, D = 0, w, d
        c = (CY, MG, VI, AM, MG)[k]
        for fl, kind in tiers:
            z = wall(g, 0, 0, z, W, D, fl, kind, TINT[(k + fl) % 5])
            edge(g, 0, 0, W, D, z - 0.5, c, 0.5, 0.7)
            W, D = W - 9, D - 9
        g.cyl(0, 0, z, 0.5, 0.1, z * 0.14, 4, col=STEELD, cap=False)
        g.ball(0, 0, z * 1.14, 0.8, 5, 3, 'glow', lit(RD, 0.9))
        mesh(f'far{k}', g)

    # ---------------------------------------------------------------- setting it out
    FRONT = 66.0

    def row(side, a0, a1, front, seq):
        """buildings shoulder to shoulder along one side of the ground, their shopfronts facing the pitch"""
        a = a0
        for nm in seq:
            _, w, d = next(m for m in mids if m[0] == nm)
            if a + w > a1:
                break
            c = a + w / 2
            back = front + d / 2 + R.uniform(0, 1.6)
            x, y, rot = {'e': (back, c, -math.pi / 2), 'w': (-back, c, math.pi / 2), 'n': (c, back + 24, 0), 's': (c, -back - 24, math.pi)}[side]
            put(nm, x, y, 0, rot)
            for h in HALO:
                if h[0] == nm:
                    HL.append((x + h[1] * math.cos(rot) - (h[2] - 0.02) * math.sin(rot), y + h[1] * math.sin(rot) + (h[2] - 0.02) * math.cos(rot), h[3], rot, h[4], h[5], h[6]))
            a += w + R.choice((0.4, 0.4, 3.0))
    HL = []
    row('e', -84, 86, FRONT, ('m4', 'm3', 'm0', 'm7', 'm2', 'm8', 'm1', 'm11', 'm5', 'm9'))
    row('w', -84, 86, FRONT, ('m9', 'm1', 'm6', 'm8', 'm11', 'm5', 'm2', 'm10', 'm0', 'm4'))
    row('n', 17, 62, FRONT, ('m5', 'm6', 'm1', 'm2'))
    row('n', -62, -17, FRONT, ('m2', 'm10', 'm11', 'm0'))
    row('s', 17, 62, FRONT, ('m7', 'm9', 'm0', 'm6'))
    row('s', -62, -17, FRONT, ('m0', 'm8', 'm4', 'm2'))
    near = [(98, 2, 't0', -1), (101, 42, 't2', -1), (97, -38, 't3', -1), (99, -78, 't5', -1), (92, 84, 't4', -1), (-99, -6, 't1', 1), (-101, 36, 't5', 1), (-98, -46, 't2', 1), (-95, 78, 't3', 1), (-94, -88, 't0', 1),
            (42, 126, 't1', 0), (-44, 124, 't0', 0), (46, -124, 't6', 2), (-42, -126, 't4', 2)]
    for x, y, nm, q in near:
        put(nm, x, y, 0, {-1: -math.pi / 2, 1: math.pi / 2, 0: 0, 2: math.pi}[q])
    pl = [(x, y, 17) for x, y, *_ in near]
    tries = 0
    while len(pl) < 14 + 76 and tries < 12000:
        tries += 1
        q, d = R.random() * TAU, 128 + 270 * R.random() ** 1.4
        x, y = math.cos(q) * d, math.sin(q) * d
        # (the avenue out past each gate stays open: it leads the eye to the landmark at its end)
        if abs(x) < 34 + max(0, abs(y) - 160) * 0.12 and abs(y) > 60 or any(math.hypot(x - a, y - b) < 20 + e for a, b, e in pl):
            continue
        pl.append((x, y, 15))
        s = R.uniform(0.85, 1.2)
        put(f'far{R.randrange(5)}', x, y, 0, R.randrange(4) * math.pi / 2 + R.choice((0, 0, 0.4)), (s, s, R.uniform(0.62, 1.15)))
    # the light each sign throws on its wall
    for i, (x, y, z, rot, w, h, c) in enumerate(HL):
        key = f'halo{SC_.index(c)}'
        if key not in MESH:
            g = G()
            g.poly([(-0.5, 0, -0.5), (0.5, 0, -0.5), (0.5, 0, 0.5), (-0.5, 0, 0.5)], 'halo', lit(c, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
            mesh(key, g)
        put(key, x, y, z, rot, (w * 1.5, 1, h * 1.5), 'd_')

    # ---- the landmark past the orange end: a lattice tower, vermilion and white, lit from within
    g = G()
    H = 215.0
    prof = lambda t: 25 * (1 - t) ** 2.0 + 1.7
    n = 17
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        w0, w1, z0, z1 = prof(t0), prof(t1), t0 * H, t1 * H
        red = (k // 2) % 2 == 0
        c = lit((1.0, 0.2, 0.04), 0.16) if red else lit((1.0, 0.72, 0.5), 0.14)
        for q in range(4):
            a = q * math.pi / 2 + math.pi / 4
            b = a + math.pi / 2
            P = lambda an, w, z: (math.cos(an) * w, math.sin(an) * w, z)
            rr = 1.0 * (1 - t0) + 0.4
            g.tube([P(a, w0, z0), P(a, w1, z1)], rr, 4, 'glow', c)
            g.tube([P(a, w0, z0), P(b, w1, z1)], rr * 0.42, 3, 'glow', c)
            g.tube([P(b, w0, z0), P(a, w1, z1)], rr * 0.42, 3, 'glow', c)
            g.tube([P(a, w1, z1), P(b, w1, z1)], rr * 0.5, 3, 'glow', lit((1.0, 0.45, 0.15), 0.6) if k % 3 == 2 else c)
    for zz, w, hh in ((H * 0.4, 17.0, 6.5), (H * 0.7, 7.5, 4.0)):
        g.box(0, 0, zz, w, w, hh, 'glow', lit((1.0, 0.7, 0.4), 0.22), bottom=True)
        g.box(0, 0, zz + hh, w + 1.4, w + 1.4, 0.8, 'glow', lit((1.0, 0.3, 0.08), 0.7), bottom=True)
    g.cyl(0, 0, H, 1.2, 0.2, 38, 5, 'glow', lit((1.0, 0.72, 0.5), 0.2))
    g.ball(0, 0, H + 38, 1.6, 8, 5, 'glow', lit(RD, 1.0))
    mesh('lattice', g)
    put('lattice', 0, 262, 0, math.pi / 4)

    # ---- and past the blue end: a castle keep of seven upswept roofs on a tower block
    g = G()
    z = wall(g, 0, 0, 0, 48, 42, 2, 'street')
    z = wall(g, 0, 0, z, 42, 36, 14, 'office', (0.8, 0.95, 1.25))
    for sx in (-1, 1):
        g.box(sx * 21, -18, 2 * FL, 1.6, 1.6, 14 * FL + 2, col=GUN)
        g.box(sx * 21, -18.9, 2 * FL, 0.4, 0.2, 14 * FL, 'glow', lit(CY, 0.8))
    slab(g, 0, 0, 42, 36, z, 1.4, 2.5)
    edge(g, 0, 0, 47, 41, z + 0.4, CY, 0.9, 0.5)
    z += 1.4
    w0 = 36.0
    for k in range(7):
        s = 1 - k * 0.115
        W = w0 * s
        hh = 6.6 * (1 - k * 0.05)
        g.box(0, 0, z, W * 0.62, W * 0.62, hh, 'glow', lit((0.95, 0.5, 0.2), 0.05))
        for sx in range(-2, 3):
            for sy in (-1, 1):
                for a in (0, 1):
                    X, Y = (sx * W * 0.155, sy * W * 0.315) if a == 0 else (sy * W * 0.315, sx * W * 0.155)
                    g.box(X, Y, z, W * 0.03, W * 0.03, hh, col=lin(0x3b1520, 0.4))
        z += hh
        n = 8
        for q in range(4):
            a = q * math.pi / 2
            cc, ss = math.cos(a), math.sin(a)
            T = lambda x, y, zz: (x * cc - y * ss, x * ss + y * cc, zz)
            E = [T((j / n * 2 - 1) * W * 0.62, -W * 0.62, z - W * 0.03 + abs(j / n * 2 - 1) ** 3 * W * 0.12) for j in range(n + 1)]
            I = [T((j / n * 2 - 1) * W * 0.27, -W * 0.27, z + W * 0.13) for j in range(n + 1)]
            for j in range(n):
                g.poly([E[j], E[j + 1], I[j + 1], I[j]], 'solid', lin(0x26405e, 0.7))
                g.poly([(E[j + 1][0], E[j + 1][1], E[j + 1][2] - 0.5), (E[j][0], E[j][1], E[j][2] - 0.5), T((j / n * 2 - 1) * W * 0.3, -W * 0.3, z - 0.6), T(((j + 1) / n * 2 - 1) * W * 0.3, -W * 0.3, z - 0.6)], 'solid', lin(0x5a2030, 0.3))
            g.tube([(p[0], p[1], p[2] - 0.2) for p in E], 0.3, 4, 'glow', lit(CY if k % 2 == 0 else (0.25, 0.45, 1.0), 0.75))
        z += W * 0.1
    g.cyl(0, 0, z, 1.2, 0.3, 20, 6, 'glow', lit((1.0, 0.75, 0.3), 0.3))
    for k in range(5):
        g.cyl(0, 0, z + 3 + 3 * k, 2.0 - k * 0.2, 2.0 - k * 0.2, 0.6, 10, 'glow', lit(CY, 0.6))
    mesh('keep', g)
    put('keep', 0, -205, 0, math.pi)

    # ---- the avenue between: traffic streaming along it, lamps, and a raised road crossing behind the shops
    g = G()
    for sy in (-1, 1):
        for x, dr in ((-9.0, 1), (-5.4, 1), (5.4, -1), (9.0, -1)):
            a, b = sy * 72, sy * 225
            u = 0 if dr * sy > 0 else 1
            q = [(x - 1.3, a, 0.12), (x + 1.3, a, 0.12), (x + 1.3, b, 0.12), (x - 1.3, b, 0.12)]
            g.poly(q if sy > 0 else q[::-1], 'flow', (1, 1, 1, 0.25 if (dr * sy > 0) else 0.75), ([(0, 0), (0, 1), (153, 1), (153, 0)] if sy > 0 else [(153, 0), (153, 1), (0, 1), (0, 0)]))
        for y in range(80, 220, 20):
            for s in (-1, 1):
                g.cyl(s * 13, sy * y, 0, 0.14, 0.1, 8, 4, col=STEELD, cap=False)
                g.box(s * 12, sy * y, 7.9, 2.4, 0.3, 0.16, 'glow', lit((1.0, 0.75, 0.5), 0.6), bottom=True)
    # the raised road: a ring behind the first row, its cars seen as a stream of light along the parapet
    pts = []
    V = octa(43.5)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        for k in range(8):
            pts.append(a + (b - a) * (k + 0.5) / 8)
    for _ in range(12):
        pts = [(pts[i - 1] + pts[i] * 2 + pts[(i + 1) % len(pts)]) / 4 for i in range(len(pts))]
    Z, L = 24.0, 0.0
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        ta, tb = (pts[(i + 1) % len(pts)] - pts[i - 1]).normalized(), (pts[(i + 2) % len(pts)] - pts[i]).normalized()
        na, nb = Vector((ta.y, -ta.x)), Vector((tb.y, -tb.x))
        A = lambda p, nn, o, z: (p.x + nn.x * o, p.y + nn.y * o, Z + z)
        l2 = L + (b - a).length
        for (o0, z0), (o1, z1) in (((-4, 0), (4, 0)), ((-4, 1.6), (-4, 0)), ((4, 0), (4, 1.6))):
            g.poly([A(b, nb, o0, z0), A(a, na, o0, z0), A(a, na, o1, z1), A(b, nb, o1, z1)], 'solid', STEELD)
        g.poly([A(b, nb, -4.02, 1.7), A(b, nb, -4.02, 2.5), A(a, na, -4.02, 2.5), A(a, na, -4.02, 1.7)], 'flow', (1, 1, 1, 0.25), [(l2, 0), (l2, 1), (L, 1), (L, 0)])
        g.poly([A(b, nb, -4.05, 0.1), A(b, nb, -4.05, 0.3), A(a, na, -4.05, 0.3), A(a, na, -4.05, 0.1)], 'glow', lit(VI, 0.6))
        if i % 5 == 0:
            g.cyl(a.x, a.y, 0, 1.3, 1.1, Z, 8, col=GUN, cap=False)
        L = l2
    mesh('roads', g)
    put('roads')

    # ---- a great gate over each end, its edges in the team's light, the scoreboard hung in it
    for nm, c, e in (('gate_b', 0x274a9c, (0.12, 0.4, 1.0)), ('gate_o', 0x9c3a12, (1.0, 0.4, 0.06))):
        g = G()
        cc = lin(c, 0.6)
        for s in (-1, 1):
            g.cyl(s * 13.5, 0, 0, 1.7, 1.35, 21, 14, col=cc)
            g.cyl(s * 13.5, 0, 0, 2.3, 2.1, 1.6, 14, col=GUN)
            for z in (3.0, 9.5, 16.0):
                g.cyl(s * 13.5, 0, z, 1.72 - z * 0.012, 1.72 - z * 0.012, 0.35, 14, 'glow', lit(e, 0.75), cap=False)
        n, W = 14, 21.5
        for (z, h, d, col) in ((21.0, 1.5, 2.6, cc), (22.5, 1.0, 3.4, GUN)):
            for j in range(n):
                t0, t1 = j / n * 2 - 1, (j + 1) / n * 2 - 1
                Lf = lambda t: abs(t) ** 2.6 * 2.4
                ww = W * (1 if z < 22 else 1.07)
                a, b = (t0 * ww, z + Lf(t0)), (t1 * ww, z + Lf(t1))
                g.poly([(a[0], -d / 2, a[1]), (b[0], -d / 2, b[1]), (b[0], -d / 2, b[1] + h), (a[0], -d / 2, a[1] + h)], 'solid', col)
                g.poly([(b[0], d / 2, b[1]), (a[0], d / 2, a[1]), (a[0], d / 2, a[1] + h), (b[0], d / 2, b[1] + h)], 'solid', col)
                g.poly([(a[0], -d / 2, a[1] + h), (b[0], -d / 2, b[1] + h), (b[0], d / 2, b[1] + h), (a[0], d / 2, a[1] + h)], 'solid', col)
                g.poly([(a[0], d / 2, a[1]), (b[0], d / 2, b[1]), (b[0], -d / 2, b[1]), (a[0], -d / 2, a[1])], 'solid', col)
            for t in (-1, 1):
                x, zz = t * W * (1 if z < 22 else 1.07), z + 2.4
                g.poly([(x, -d / 2 * -t, zz), (x, d / 2 * -t, zz), (x, d / 2 * -t, zz + h), (x, -d / 2 * -t, zz + h)][::-1], 'solid', col)
        for y in (-1.76, 1.76):
            g.tube([(t * W * 1.07, y, 23.45 + abs(t) ** 2.6 * 2.4) for t in [j / 8 - 1 for j in range(17)]], 0.18, 4, 'glow', lit(e, 0.95))
            g.tube([(t * W, y * 0.77, 21.05 + abs(t) ** 2.6 * 2.4) for t in [j / 8 - 1 for j in range(17)]], 0.1, 4, 'glow', lit(e, 0.6))
        g.box(0, 0, 16.6, 33, 1.5, 1.7, col=cc, bottom=True)
        for y in (-0.8, 0.8):
            g.box(0, y, 17.35, 33, 0.08, 0.16, 'glow', lit(e, 0.9))
        g.box(0, 0, 18.3, 3.4, 1.7, 2.8, col=GUN)
        g.box(0, -0.35, 7.6, 17.6, 0.7, 7.9, col=INK, bottom=True)
        g.poly([(-8.5, -0.72, 7.9), (8.5, -0.72, 7.9), (8.5, -0.72, 15.2), (-8.5, -0.72, 15.2)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        for x in (-7, 7):
            g.box(x, -0.2, 15.4, 0.4, 0.4, 1.4, col=STEELD)
        for s in (-1, 1):
            for k in range(3):
                x, z = s * 10.4, 14.6 - k * 2.5
                g.cyl(x, 0, z, 0.35, 0.75, 0.45, 8, 'glow', lit((1.0, 0.3, 0.12), 0.35), cap=False)
                g.cyl(x, 0, z + 0.45, 0.75, 0.75, 0.9, 8, 'glow', lit((1.0, 0.42, 0.18), 0.42), cap=False)
                g.cyl(x, 0, z + 1.35, 0.75, 0.35, 0.45, 8, 'glow', lit((1.0, 0.3, 0.12), 0.35), cap=False)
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
        A = lambda p, nn, o, z: (p.x + nn.x * o, p.y + nn.y * o, Z + z)
        for (o0, z0), (o1, z1) in zip(sec, sec[1:] + sec[:1]):
            g.poly([A(b, nb, o0, z0), A(a, na, o0, z0), A(a, na, o1, z1), A(b, nb, o1, z1)], 'solid', STEELD)
        for o in (-0.58, 0.58):
            q = [A(b, nb, o, 0.6), A(a, na, o, 0.6), A(a, na, o, 0.85), A(b, nb, o, 0.85)]
            g.poly(q if o > 0 else q[::-1], 'glow', lit(CY if o < 0 else MG, 0.7), [(i, 0), (i + 1, 0), (i + 1, 1), (i, 1)])
        if i % 8 == 4 and abs(a.x) > 18:
            g.cyl(a.x, a.y, 0, 0.9, 0.65, Z, 8, col=GUN, cap=False)
            g.box(a.x, a.y, Z - 0.7, 2.4, 2.4, 0.7, col=GUN)
    mesh('track', g)
    put('track')
    for i, p in enumerate(pts):
        empty('rail%03d' % i, p.x, p.y, Z + 1.5)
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
                g.poly(q if s < 0 else q[::-1], 'glow', lit((1.0, 0.82, 0.55), 0.4))
            q = [(x, L / 2, 0.42), (x, -L / 2, 0.42), (x, -L / 2, 0.58), (x, L / 2, 0.58)]
            g.poly(q if s < 0 else q[::-1], 'glow', lit(CY, 0.8))
    for y, s in ((L / 2, 1), (-L / 2, -1)):
        g.poly([(a * W, y, b * H) for a, b in sec][::-s], 'solid', INK)
        g.poly([(x, y + s * 0.03, z) for x, z in ((-0.9, 1.3), (0.9, 1.3), (0.7, 2.3), (-0.7, 2.3))][::-s], 'glow', lit((1, 0.95, 0.85) if s > 0 else RD, 0.7))
    mesh('train', g)
    put('train', 0, 0, -400)

    # ---- the deck round the ground: rails of light, stands, blossom, kiosks
    bleacher('stand', 26.0, 8, frame=lin(0x5a6178, 0.6))
    for sx in (-1, 1):
        for y in (-20, 20):
            stand('stand', sx * 45.6, y, -math.pi / 2 * sx, 26.0, 8)
    bleacher('stand_s', 11.0, 5, frame=lin(0x5a6178, 0.6))
    for sy in (-1, 1):
        for x in (-21, 21):
            stand('stand_s', x, sy * 55.6, 0 if sy > 0 else math.pi, 11.0, 5)
    g = G()
    L = 5.2
    for x in (0, L / 2):
        g.box(x, 0, 0, 0.12, 0.12, 1.15, col=STEELD)
    g.box(L / 2, 0, 1.12, L, 0.16, 0.1, col=STEELD)
    g.box(L / 2, -0.07, 1.05, L, 0.05, 0.06, 'glow', lit((1, 1, 1), 0.35), bottom=True)
    g.box(L / 2, 0, 0.16, L, 0.03, 0.82, col=lin(0x3a4560, 0.9), bottom=True)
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
    g.box(0, -1.32, 1.05, 3.6, 0.05, 1.25, 'glow', lit((1, 0.62, 0.28), 0.14))
    g.box(0, -1.5, 0.95, 3.9, 0.5, 0.08, col=lin(0x8a5730, 0.3), bottom=True)
    g.box(0, -0.4, 2.7, 4.8, 3.9, 0.25, col=lin(0x7a1a1c, 0.4), bottom=True)
    for k in range(5):
        g.cyl(-1.8 + k * 0.9, -2.1, 2.0, 0.24, 0.24, 0.5, 8, 'glow', lit((1.0, 0.35, 0.12), 0.45))
    mesh('kiosk', g)
    for sx in (-1, 1):
        for y in (-2.6, 2.6):
            put('kiosk', sx * 50.5, y, 0, -math.pi / 2 * sx)
    # floodlight masts at the corners, and slim posts of light standing all round the walls
    g = G()
    g.cyl(0, 0, 0, 0.55, 0.32, 27, 8, col=GUN)
    for z in (6, 12, 18, 24):
        g.cyl(0, 0, z, 0.56 - z * 0.008, 0.56 - z * 0.008, 0.25, 8, 'glow', lit(VI, 0.7), cap=False)
    g.box(0, -0.3, 26.6, 7.2, 0.5, 3.4, col=INK, bottom=True)
    for r_ in range(3):
        for k in range(6):
            x, z = -3.0 + k * 1.2, 26.9 + r_ * 1.05
            g.poly([(x - 0.45, -0.58, z), (x + 0.45, -0.58, z), (x + 0.45, -0.58, z + 0.8), (x - 0.45, -0.58, z + 0.8)], 'lamp', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    mesh('mast', g)
    for x, y in ((49, 41), (49, -41), (-49, 41), (-49, -41)):
        put('mast', x, y, 0, math.atan2(y * 0.5, x) - math.pi / 2)
        empty('beam', x, y, 28.0)
    for nm, c in (('post_b', (0.12, 0.45, 1.0)), ('post_o', (1.0, 0.42, 0.06))):
        g = G()
        g.box(0, 0, 0, 0.5, 0.5, 1.4, col=GUN)
        g.box(0, 0, 1.4, 0.09, 0.09, 21, 'glow', lit(c, 0.85))
        g.box(0, 0, 9, 0.3, 0.3, 0.5, col=STEELD)
        mesh(nm, g)
    for x, y, a in ring(1.1, 17.0):
        if abs(x) < 14 and abs(y) > 50:
            continue
        put('post_b' if y < 0 else 'post_o', x, y, 0, a)
    # the big screens, on the first towers either side and over the corners
    g = G()
    g.box(0, 0.3, -0.5, 20.6, 0.6, 12.4, col=INK, bottom=True)
    g.poly([(-9.8, -0.02, 0), (9.8, -0.02, 0), (9.8, -0.02, 11.4), (-9.8, -0.02, 11.4)], 'video', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    mesh('video', g)
    put('video', 85.6, 2, 42, -math.pi / 2, 1.05)
    put('video', -87.4, -6, 40, math.pi / 2, 1.0)
    put('video', 36, 113, 40, 0, 0.9)
    put('video', -38, -114, 40, math.pi, 0.9)
    # strings of lanterns slung from building to building across the street
    g = G()
    for (ax, ay, bx, by, z) in ((64, 24, 50, 47, 17), (64, -30, 50, -50, 16), (-64, 20, -50, 46, 17), (-64, -26, -50, -48, 16), (24, 88, 50, 47, 18), (-24, 88, -50, 47, 18), (24, -88, 50, -47, 18), (-24, -88, -50, -47, 18)):
        P = [(ax + (bx - ax) * t, ay + (by - ay) * t, z + 3 - 16 * t * (1 - t) * 0.55 + t * 5) for t in [k / 8 for k in range(9)]]
        g.tube(P, 0.04, 3, col=INK)
        for k in range(1, 16):
            t = k / 16
            x, y, zz = ax + (bx - ax) * t, ay + (by - ay) * t, z + 3 - 16 * t * (1 - t) * 0.55 + t * 5
            c = lit((1.0, 0.36, 0.1), 0.42) if k % 2 else lit((1.0, 0.75, 0.4), 0.35)
            if LOW:
                g.cyl(x, y, zz - 0.9, 0.32, 0.32, 0.66, 6, 'glow', c, cap=False)
                continue
            g.cyl(x, y, zz - 0.95, 0.2, 0.36, 0.22, 6, 'glow', c, cap=False)
            g.cyl(x, y, zz - 0.73, 0.36, 0.36, 0.36, 6, 'glow', c, cap=False)
            g.cyl(x, y, zz - 0.37, 0.36, 0.2, 0.22, 6, 'glow', c, cap=False)
    mesh('lanterns', g)
    put('lanterns')
    dragon()
    g = G()
    g.box(0, 0, 0, 2.0, 4.6, 0.7, col=lin(0x20242e, 0.9), bottom=True)
    g.box(0, -0.3, 0.7, 1.5, 2.2, 0.55, col=lin(0x0c1018, 1.0))
    g.box(0, 2.32, 0.2, 1.7, 0.06, 0.2, 'glow', lit((1, 0.95, 0.85), 1.0))
    g.box(0, -2.32, 0.2, 1.8, 0.06, 0.2, 'glow', lit(RD, 1.0))
    g.box(0, 0, -0.08, 1.5, 3.6, 0.06, 'glow', lit(CY, 0.8), bottom=False)
    mesh('flyer', g)
    put('flyer', 0, 0, -600)


def dragon(plumed=False):
    """a dragon of light, laid out straight: x runs back from the neck as a share of its length (the head
    is at x < 0), y and z are metres out from its spine. The game bends it along the path it flies.
    Colour: (part, share of the way back, spare): 0 back, 0.2 belly, 0.5 horn, claw and tooth, 0.7 fin and
    mane, 0.9 whisker, 1 eye. Plumed, it's the jungle's feathered serpent: no legs, horns or whiskers, but a ruff,
    a fan at its tail and a pair of wings (0.6: they beat); spare: how far out along the feather"""
    L = 92.0
    g = G()
    S = lambda m: -m / L
    prof = lambda s: (0.95 + 1.15 * min(1, s / 0.2)) if s < 0.2 else 2.1 * (1 - ((s - 0.2) / 0.8) ** 1.7) ** 0.9 + 0.1
    n, m = (54, 8) if LOW else (84, 10)
    for i in range(n):
        for j in range(m):
            q, nr = [], []
            for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                s, an = a / n, b / m * TAU
                r = prof(s)
                q.append((s, math.cos(an) * r * 0.86, math.sin(an) * r))
                nr.append((0.0, math.cos(an), math.sin(an)))
            mid = (j + 0.5) / m
            g.poly(q[::-1], 'holo', (0.2 if 0.58 < mid < 0.92 else 0.0, i / n, 0, 1), [(i / n * L, (j + 0) / m), ((i + 1) / n * L, j / m), ((i + 1) / n * L, (j + 1) / m), (i / n * L, (j + 1) / m)][::-1], False, nr[::-1])

    def blade(root0, tip, root1, part=0.7):
        g.poly([root0, tip, root1], 'holo', (part, max(0, root0[0]), 0, 1), [(0, 0), (1, 0.5), (0, 1)])
    # the ridge down its back, the mane about its neck, the plume at its tail
    for k in range(0 if plumed else 78):
        s = 0.012 + k / 80
        r = prof(s)
        h = r * (1.0 + 0.5 * math.sin(k * 1.7)) * 0.9 + 0.2
        blade((s, 0, r * 0.92), (s + S(-2.2 * 1) * 1.0, 0, r + h), (s + 0.0125, 0, prof(s + 0.0125) * 0.92))
    rr = random.Random(4)
    for k in range(0 if plumed else 26):
        an = math.pi * 0.5 + rr.uniform(-1.9, 1.9)
        s = S(rr.uniform(-1.6, 1.0))
        ln = rr.uniform(2.2, 4.4)
        c, q = math.cos(an), math.sin(an)
        blade((s, c * 0.8 - q * 0.22, q * 0.9 + c * 0.22), (s - S(ln), c * (1.5 + ln * 0.34), q * (1.5 + ln * 0.34)), (s, c * 0.8 + q * 0.22, q * 0.9 - c * 0.22))
    for k in range(0 if plumed else 9):
        a = (k / 8 - 0.5) * 2.0
        blade((0.965, 0, -0.1), (0.985 + 0.05 * (1 - abs(a) * 0.6), math.sin(a * 2) * 0.3, a * 3.6), (0.99, 0, 0.1))
    # the skull: upper and lower jaw, open, as lofts (ahead of the neck, half width, bottom, top)
    U = [(-0.4, 0.95, -0.9, 0.95), (0.9, 1.3, -0.75, 1.3), (2.0, 1.32, -0.4, 1.5), (2.9, 1.0, -0.28, 1.35), (3.7, 0.72, -0.25, 0.85), (5.0, 0.66, -0.25, 0.68), (5.9, 0.6, -0.2, 0.78), (6.4, 0.3, -0.05, 0.5)]
    J = [(0.8, 0.95, -1.15, -0.72), (2.4, 0.7, -1.75, -1.2), (4.0, 0.5, -2.35, -1.95), (5.3, 0.34, -2.6, -2.3), (5.7, 0.12, -2.5, -2.35)]

    def loft(sec, m=8):
        R_ = [[(S(x), math.cos(k / m * TAU + 0.39) * w * 1.08, (b + t) / 2 + math.sin(k / m * TAU + 0.39) * (t - b) / 2 * 1.08) for k in range(m)] for x, w, b, t in sec]
        for i in range(len(R_) - 1):
            for k in range(m):
                q = (k + 1) % m
                nn = lambda kk: (0.15, math.cos(kk / m * TAU + 0.39), math.sin(kk / m * TAU + 0.39))
                g.poly([R_[i][k], R_[i + 1][k], R_[i + 1][q], R_[i][q]], 'holo', (0.0, 0.0, 0, 1), [(sec[i][0] * -1, k / m), (sec[i + 1][0] * -1, k / m), (sec[i + 1][0] * -1, (k + 1) / m), (sec[i][0] * -1, (k + 1) / m)], False, [nn(k), nn(k), nn(k + 1), nn(k + 1)])
        g.poly(R_[-1], 'holo', (0.0, 0, 0, 1))
    loft(U)
    loft(J)
    tube = lambda P, r, part, k=5: g.tube([(S(x), y, z) for x, y, z in P], r, k, 'holo', (part, 0, 0, 1))

    def horn(P, r0, part=0.5):
        # (a tapering horn: rings by hand, since x is a share of the length and y, z are metres)
        prev = None
        for i, (x, y, z) in enumerate(P):
            r = r0 * (1 - i / (len(P) - 1)) + 0.02
            rg = [(S(x), y + math.cos(k / 5 * TAU) * r, z + math.sin(k / 5 * TAU) * r) for k in range(5)]
            nn = [(0.0, math.cos(k / 5 * TAU), math.sin(k / 5 * TAU)) for k in range(5)]
            if prev:
                for k in range(5):
                    q = (k + 1) % 5
                    g.poly([prev[k], rg[k], rg[q], prev[q]], 'holo', (part, 0, 0, 1), [(0, 0)] * 4, False, [nn[k], nn[k], nn[q], nn[q]])
            prev = rg
    if plumed:
        def feather(root, d, w, ln, part=0.7):
            # (a long leaf of three quads, its width across `w`)
            root, d, w = Vector(root), Vector(d).normalized(), Vector(w).normalized()
            T = ((0, 0.35), (0.35, 1.0), (0.75, 0.95), (1.0, 0.1))
            P = [[root + d * ln * t + w * ln * 0.13 * b * e for e in (-1, 1)] for t, b in T]
            nn = d.cross(w).normalized()
            X = lambda p: (S(p.x), p.y, p.z)
            for i in range(3):
                q = [P[i][0], P[i + 1][0], P[i + 1][1], P[i][1]]
                t0, t1 = T[i][0], T[i + 1][0]
                g.poly([X(p) for p in q], 'holo', [(part, 0, t0, 1), (part, 0, t1, 1), (part, 0, t1, 1), (part, 0, t0, 1)], [(t0, 0), (t1, 0), (t1, 1), (t0, 1)], False, [(0.0, nn.y, nn.z)] * 4)
        for ringk, (x, n_, ln, lift) in enumerate(((0.3, 15, 4.6, 1.15), (-1.3, 13, 3.9, 0.85), (-2.9, 11, 3.2, 0.6))):
            for k in range(n_):
                an = math.pi * 0.5 + (k / (n_ - 1) - 0.5) * 4.7
                c, q = math.cos(an), math.sin(an)
                feather((x, c * 0.85, q * 0.95), (-0.75, c * lift, q * lift), (0, -q, c), ln * (1 - 0.16 * abs(k / (n_ - 1) - 0.5) * 2))
        for k in range(9):
            a = (k / 8 - 0.5) * 2.2
            feather((-L * 0.975, 0, 0), (-1, math.sin(a) * 1.1, 0.25 * math.cos(a)), (0, 1, 0.1), 7.5 - 1.6 * abs(a))
        for k in range(26):
            s = 0.2 + k * 0.029
            r = prof(s)
            for e in (-1, 1):
                feather((-s * L, e * r * 0.42, r * 0.84), (-1, e * 0.42, 0.6), (0, 0.75, -e * 0.6), 1.5 + r * 0.6)
        for s in (-1, 1):
            # a wing: three rows of feathers off an arm
            arm = [Vector(p) for p in ((-9.5, s * 1.4, 1.0), (-8.0, s * 5.0, 2.6), (-9.0, s * 9.0, 3.0), (-11.5, s * 12.6, 2.4))]
            def on(t):
                i = min(2, int(t * 3))
                return arm[i].lerp(arm[i + 1], t * 3 - i)
            for n_, l0, l1, up in ((13, 5.2, 8.6, 0.0), (11, 3.4, 5.0, 0.14), (9, 2.0, 2.6, 0.28)):
                for k in range(n_):
                    t = (k + 0.3) / n_
                    p = on(t) + Vector((0, 0, up))
                    feather(p, (-1.0, s * (0.12 + 1.25 * t * t), -0.1), (0.3, s, 0), l0 + (l1 - l0) * t, 0.6)
            for i in range(3):
                a_, b_ = arm[i], arm[i + 1]
                for u_, w_ in ((Vector((0.4, 0, 0)), Vector((0, 0, 0.35))), (Vector((0, 0, 0.35)), Vector((-0.4, 0, 0)))):
                    q = [a_ + u_, b_ + u_ * 0.7, b_ + w_ * 0.7, a_ + w_]
                    g.poly([(S(p.x), p.y, p.z) for p in q], 'holo', (0.6, 0, 0.1, 1), [(0, 0)] * 4, False, [(0, 0, 1)] * 4)
    for s in (-1, 1):
      if not plumed:
        horn([(1.5, s * 0.62, 1.35), (0.4, s * 1.0, 2.3), (-1.2, s * 1.25, 3.0), (-3.0, s * 1.2, 3.3), (-4.4, s * 1.5, 4.2)], 0.3)
        horn([(-1.0, s * 1.22, 2.9), (-1.5, s * 1.75, 3.9), (-2.4, s * 1.95, 4.6)], 0.17)
        horn([(-2.4, s * 1.22, 3.2), (-3.0, s * 1.8, 2.9), (-3.9, s * 2.2, 3.1)], 0.13)
        # whiskers, sweeping out from the nose and streaming back
        horn([(5.9, s * 0.55, 0.3), (6.3, s * 1.5, 0.7), (5.2, s * 2.6, 0.9), (2.8, s * 3.3, 0.3), (0.0, s * 3.6, -0.6), (-3.4, s * 3.3, -0.2), (-6.4, s * 3.8, 0.8)], 0.12, 0.9)
      if True:
        g_eye = (S(2.75), s * 0.93, 0.98)
        for k in range(6):
            q, q2 = k / 6 * TAU, (k + 1) / 6 * TAU
            g.poly([g_eye[:1] + (g_eye[1] + s * 0.16, g_eye[2]), (S(2.75 + math.cos(q) * 0.36), g_eye[1], g_eye[2] + math.sin(q) * 0.2), (S(2.75 + math.cos(q2) * 0.36), g_eye[1], g_eye[2] + math.sin(q2) * 0.2)][::s], 'holo', (1.0, 0, 0, 1))
        # teeth
        for x, z, l in ((5.9, -0.25, 0.75), (5.2, -0.28, 0.4), (4.5, -0.28, 0.45), (3.8, -0.3, 0.35)):
            g.poly([(S(x + 0.14), s * 0.5, z), (S(x), s * 0.52, z - l), (S(x - 0.14), s * 0.52, z)], 'holo', (0.5, 0, 0, 1))
        for x, z, l in ((5.3, -2.3, 0.6), (4.5, -2.08, 0.4), (3.7, -1.85, 0.35)):
            g.poly([(S(x + 0.12), s * 0.36, z), (S(x), s * 0.4, z + l), (S(x - 0.12), s * 0.4, z)], 'holo', (0.5, 0, 0, 1))
        # beard, along the jaw
        for k in range(0 if plumed else 5):
            x = 4.6 - k * 0.8
            blade((S(x), s * 0.35, -2.2 + k * 0.28), (S(x - 1.7), s * (0.7 + k * 0.12), -3.7 + k * 0.3), (S(x - 0.6), s * 0.42, -2.1 + k * 0.28))
        # four legs, clawed, reaching
        for at, fw in () if plumed else ((0.2, 1), (0.56, -1)):
            M0 = -at * L
            r = prof(at)
            horn([(M0, s * r * 0.7, -r * 0.35), (M0 - 1.6 * fw, s * (r + 1.3), -r * 0.7 - 0.9), (M0 + 0.8 * fw, s * (r + 2.0), -r - 2.1), (M0 + 1.5, s * (r + 2.1), -r - 2.7)], 0.72, 0.0)
            for c in (-0.55, -0.15, 0.25, 0.6):
                horn([(M0 + 1.3, s * (r + 2.1), -r - 2.5), (M0 + 2.4, s * (r + 2.1) + c * 1.3, -r - 2.6), (M0 + 3.0, s * (r + 2.1) + c * 1.8, -r - 3.3)], 0.17)
            for k in range(3):
                blade((S(M0 - 0.4), s * (r + 1.2), -r * 0.7 - 0.6 + k * 0.2), (S(M0 - 3.6 + k * 0.5), s * (r + 1.7 + k * 0.5), -r * 0.4 + k * 0.7), (S(M0 - 0.9), s * (r + 1.3), -r * 0.7 - 0.9))
    nm = 'serpent' if plumed else 'dragon'
    mesh(nm, g)
    put(nm, 0, 0, -500)


for f in ('boostfar.py', 'boosttemple.py', 'boostmiami.py', 'boostcoliseum.py'):
    exec(compile(open(os.path.join(ROOT, 'blender', f)).read(), f, 'exec'))
{'park': park, 'tokyo': tokyo, 'miami': miami, 'temple': temple, 'coliseum': coliseum, 'jungle': jungle, 'reef': reef}[WHICH]()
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
