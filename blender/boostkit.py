# The hard-surface kit Boostball's cars are built with (blender/boostcars.py): panels lofted through
# drawn sections with real creases, bevelled so every edge catches the light, windows inset behind
# rubber seals, sheet fenders, tubes, coil springs, engines, lamps, wheels. And the shade in the
# crevices (each corner's own, cast against the whole car, its wheels and the floor).
# Car frame = the game's: x forward, y left, z up, centimetres. Everything is drawn for the left side.
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

LOW = bool(os.environ.get('BB_LOW'))
SC = None
MATS = {}
GROUPS = ('paint', 'glass', 'carbon', 'accent', 'metal', 'grille', 'head', 'tail')


def start():
    global SC
    bpy.ops.wm.read_factory_settings(use_empty=True)
    SC = bpy.context.scene
    for n in GROUPS:
        MATS[n] = bpy.data.materials.new(n)


def new(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    SC.collection.objects.link(o)
    me.materials.append(MATS[mat])
    o['mat'] = mat
    PARTS.append(o)
    return o


PARTS = []


def apply(o):
    for m in list(o.modifiers):
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            bpy.ops.object.modifier_apply(modifier=m.name)


def crisp(bm, w, seg=None, angle=24, mat=-1):
    """every hard edge turned into a small round bevel"""
    if not w:
        return
    bm.normal_update()
    es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    if es:
        bmesh.ops.bevel(bm, geom=es, offset=w, segments=seg or (1 if LOW else 2), profile=0.6, affect='EDGES', clamp_overlap=True, material=mat)


# ------------------------------------------------------------------ curves through sections
def through(rings, kinks=(), step=7.0):
    """rings (lists of points, all as long) with smooth ones laid between them (monotone, so nothing
    overshoots), breaking sharply at the rings named in kinks. Returns the rings and each given one's row"""
    if LOW:
        step *= 1.9
    rings = [[Vector(p) for p in r] for r in rings]
    n = len(rings)
    mid = [sum((p for p in r), Vector()) / len(r) for r in rings]
    h = [max(1e-3, max((rings[i + 1][j] - rings[i][j]).length for j in range(len(rings[0])))) for i in range(n - 1)]
    breaks = {0, n - 1} | set(kinks)

    def tan(i, j, a, side):
        # (the slope at ring i for coordinate a of point j, from inside its own run)
        d0 = (rings[i][j][a] - rings[i - 1][j][a]) / h[i - 1] if i > 0 else None
        d1 = (rings[i + 1][j][a] - rings[i][j][a]) / h[i] if i < n - 1 else None
        if i in breaks:
            return d1 if side > 0 else d0
        if d0 * d1 <= 0:
            return 0.0
        return 2 * d0 * d1 / (d0 + d1)
    out, rows = [], []
    for i in range(n - 1):
        rows.append(len(out))
        k = max(1, round(h[i] / step))
        for q in range(k):
            t = q / k
            r = []
            for j in range(len(rings[0])):
                p = Vector()
                for a in range(3):
                    m0, m1 = tan(i, j, a, 1) * h[i], tan(i + 1, j, a, -1) * h[i]
                    p0, p1 = rings[i][j][a], rings[i + 1][j][a]
                    p[a] = (2 * t ** 3 - 3 * t ** 2 + 1) * p0 + (t ** 3 - 2 * t ** 2 + t) * m0 + (-2 * t ** 3 + 3 * t ** 2) * p1 + (t ** 3 - t ** 2) * m1
                r.append(p)
            out.append(r)
    rows.append(len(out))
    out.append(rings[-1])
    return out, rows


def skin(name, rings, mat, kinks=(), step=7.0, bev=0.7, angle=24, s=1, seg=None):
    """a solid through closed rings (s = -1: its mirror image across the car)"""
    rs, _ = through(rings, kinks, step)
    bm = bmesh.new()
    vs = [[bm.verts.new((p.x, p.y * s, p.z)) for p in r] for r in rs]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((a[j], b[j], b[k], a[k]))
    bm.faces.new(list(reversed(vs[0])))
    bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    crisp(bm, bev, seg, angle)
    return new(name, bm, mat)


def pair(f, *a, **k):
    return [f(*a, s=1, **k), f(*a, s=-1, **k)]


def hull(name, secs, mat='paint', kinks=(), step=7.0, bev=0.8, windows=(), angle=20, frame=0.9, seal=0.45, lean=(0, 0)):
    """a body: half sections (x, [(y, z) from the floor's middle up and over to the top's middle]),
    mirrored. windows: (from section, to section, first strip, last strip): glass there, inset
    behind a seal. lean: how far the front and back faces slope (x per cm of height)"""
    m = len(secs[0][1])
    x_f, x_r = secs[0][0], secs[-1][0]
    rings = []
    for i, (x, half) in enumerate(secs):
        ln = lean[0] if i == 0 else lean[1] if i == len(secs) - 1 else 0
        pts = [Vector((x + ln * z, y, z)) for (y, z) in half]
        rings.append(pts + [Vector((p.x, -p.y, p.z)) for p in reversed(pts[1:-1])])
    rs, rows = through(rings, kinks, step)
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rs]
    n = len(vs[0])
    glass = set()
    for (i0, i1, j0, j1) in windows:
        for r in range(rows[i0], rows[i1]):
            for j in range(j0, j1 + 1):
                glass.add((r, j))
                glass.add((r, n - 1 - j))
    for r, (a, b) in enumerate(zip(vs, vs[1:])):
        for j in range(n):
            k = (j + 1) % n
            f = bm.faces.new((a[j], b[j], b[k], a[k]))
            f.material_index = 1 if (r, j) in glass else 0
    bm.faces.new(list(reversed(vs[0])))
    bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    crisp(bm, bev, None, angle, 0)
    # the windows: each pane a patch of its own, a frame of paint, a dark seal stepping in, the glass
    bm.faces.ensure_lookup_table()
    left = {f for f in bm.faces if f.material_index == 1}
    panes = []
    while left:
        st = [left.pop()]
        pane = [st[0]]
        while st:
            f = st.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g in left and f.normal.angle(g.normal, 0) < math.radians(angle):
                        left.discard(g)
                        st.append(g)
                        pane.append(g)
        panes.append(pane)
    for pane in panes:
        r = bmesh.ops.inset_region(bm, faces=pane, thickness=frame, depth=0, use_even_offset=True)
        for f in r['faces']:
            f.material_index = 0
        r = bmesh.ops.inset_region(bm, faces=pane, thickness=seal, depth=-0.55, use_even_offset=True)
        for f in r['faces']:
            f.material_index = 2
    o = new(name, bm, mat)
    if panes:
        o.data.materials.append(MATS['glass'])
        o.data.materials.append(MATS['carbon'])
        split(o)
    return o


def split(o):
    """a mesh with several materials taken apart into one part each"""
    me = o.data
    names = [m.name for m in me.materials]
    for i, nm in enumerate(names[1:], 1):
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != i], context='FACES')
        for f in bm.faces:
            f.material_index = 0
        if len(bm.faces):
            new(o.name + '_' + nm, bm, nm)
        else:
            bm.free()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != 0], context='FACES')
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(MATS[names[0]])


# ------------------------------------------------------------------ simple solids
def solid(name, pts, mat, bev=0.5, s=1, seg=None):
    """the convex solid round some points"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y * s, z)) for (x, y, z) in pts]
    r = bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=[g for g in r['geom_interior'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    crisp(bm, bev, seg, 20)
    return new(name, bm, mat)


def box(name, x0, x1, y0, y1, z0, z1, mat, bev=0.5, s=1, tx=0, ty=0):
    """a block; tx, ty: its top narrower than its foot by that much each side"""
    return solid(name, [(x0, y0, z0), (x1, y0, z0), (x0, y1, z0), (x1, y1, z0), (x0 + tx, y0 + ty, z1), (x1 - tx, y0 + ty, z1), (x0 + tx, y1 - ty, z1), (x1 - tx, y1 - ty, z1)], mat, bev, s)


def plate(name, poly, axis, a, thick, mat, bev=0.25, s=1):
    """a flat plate cut to an outline: axis 'x' -> (y, z), 'y' -> (x, z), 'z' -> (x, y), standing at a"""
    bm = bmesh.new()

    def P(u, v, q):
        x, y, z = {'x': (q, u, v), 'y': (u, q, v), 'z': (u, v, q)}[axis]
        return (x, y * s, z)
    lo = [bm.verts.new(P(u, v, a)) for (u, v) in poly]
    hi = [bm.verts.new(P(u, v, a + thick)) for (u, v) in poly]
    n = len(poly)
    bm.faces.new(lo)
    bm.faces.new(list(reversed(hi)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    crisp(bm, bev, 1, 30)
    return new(name, bm, mat)


def tube(name, pts, r, mat, s=1, seg=10, bend=3, r1=None):
    """a pipe along points, its corners rounded"""
    if LOW:
        seg, bend = max(5, seg // 2), max(1, bend - 2)
    P = [Vector((x, y * s, z)) for (x, y, z) in pts]
    path = []
    for i, p in enumerate(P):
        if 0 < i < len(P) - 1 and bend > 1:
            a, b = P[i - 1] - p, P[i + 1] - p
            d = min(a.length, b.length, r * 4) * 0.5
            p0, p1 = p + a.normalized() * d, p + b.normalized() * d
            for q in range(bend + 1):
                t = q / bend
                path.append(p0 * (1 - t) ** 2 + p * 2 * t * (1 - t) + p1 * t * t)
        else:
            path.append(p)
    bm = bmesh.new()
    rows = []
    up = Vector((0, 0, 1))
    n = None
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if n is None:
            n = d.cross(up if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
        n = (n - d * n.dot(d)).normalized()
        b = d.cross(n)
        rr = r if r1 is None else r + (r1 - r) * i / (len(path) - 1)
        rows.append([bm.verts.new(p + (n * math.cos(k / seg * math.tau) + b * math.sin(k / seg * math.tau)) * rr) for k in range(seg)])
    for a, b in zip(rows, rows[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bm.faces.new(rows[0])
    bm.faces.new(list(reversed(rows[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new(name, bm, mat)


def lathe(name, prof, at, mat, axis=(1, 0, 0), seg=24, s=1, caps=True):
    """a profile (along, radius) turned round an axis through a point"""
    if LOW:
        seg = max(8, int(seg * 0.6))
    ax = Vector((axis[0], axis[1] * s, axis[2])).normalized()
    o = Vector((at[0], at[1] * s, at[2]))
    u = ax.orthogonal().normalized()
    v = ax.cross(u)
    bm = bmesh.new()
    rows = [[bm.verts.new(o + ax * a + (u * math.cos(k / seg * math.tau) + v * math.sin(k / seg * math.tau)) * max(r, 1e-3)) for k in range(seg)] for (a, r) in prof]
    for a, b in zip(rows, rows[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if caps:
        bm.faces.new(rows[0])
        bm.faces.new(list(reversed(rows[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new(name, bm, mat)


def spring(name, a, b, r, turns, wire, mat, s=1):
    a, b = Vector((a[0], a[1] * s, a[2])), Vector((b[0], b[1] * s, b[2]))
    d = (b - a).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    per = 6 if LOW else 10
    n = int(turns * per)
    pts = [a + (b - a) * (i / n) + (u * math.cos(i / per * math.tau) + v * math.sin(i / per * math.tau)) * r for i in range(n + 1)]
    return tube(name, [tuple(p) for p in pts], wire, mat, seg=5, bend=0)


# ------------------------------------------------------------------ car parts
def coilover(name, a, b, s=1, r=2.3):
    """a shock absorber: a rod, a body, the spring round it (in the accent)"""
    A, B = Vector(a), Vector(b)
    tube(name + '_rod', [a, b], 0.75, 'metal', s, 8)
    m = A.lerp(B, 0.42)
    tube(name + '_can', [tuple(m), b], 1.35, 'carbon', s, 10)
    spring(name + '_coil', tuple(A.lerp(B, 0.08)), tuple(A.lerp(B, 0.9)), r, 5, 0.42, 'accent', s)


def arms(name, x, y0, y1, z, s=1, wide=8):
    """a wheel's wishbones, from the chassis at y0 out to the hub at y1"""
    for dz, k in ((3.5, 0.8), (-3.5, 1.0)):
        for dx in (-1, 1):
            tube(name + '_arm', [(x + dx * wide * k, y0, z + dz * 1.3), (x, y1, z + dz)], 0.9, 'carbon', s, 7)
    tube(name + '_axle', [(x, y0 - 3, z), (x, y1 + 1, z)], 1.3, 'metal', s, 8)


def fender(name, st, mat='paint', s=1, thick=1.7, step=5.0, bev=0.5, kinks=()):
    """a sheet fender swept over a wheel: sections (x, inner (y, z), crest (y, z), outer (y, z)[, thickness])"""
    rings = []
    for q in st:
        x, (yi, zi), (ym, zm), (yo, zo) = q[:4]
        t = q[4] if len(q) > 4 else thick
        rings.append([(x, yi, zi), (x, ym, zm), (x, yo, zo), (x, yo - 0.7, zo - t * 0.9), (x, ym - 0.4, zm - t), (x, yi, zi - t)])
    return skin(name, rings, mat, kinks, step, bev, 26, s)


def flare(name, wx, wz, R, yin, yout, s=1, a0=-8, a1=188, rise=7.0, mat='paint', lip=2.0, tip0=0.0, tip1=0.0, seg=None, square=0.0):
    """a wide-body arch bolted over a cut one: its skin from the body's side out to a lip round the wheel
    square: how far the arch's corners push out from a circle"""
    rings = []
    n = seg or 9
    for i in range(n + 1):
        t = i / n
        a = math.radians(a0 + (a1 - a0) * t)
        c, sn = math.cos(a), math.sin(a)
        q = 1 + square * abs(math.sin(2 * a)) ** 2
        ends = min(1.0, min(t, 1 - t) * 5 + 0.35)
        ex = tip0 * max(0, 1 - t * 4) + tip1 * max(0, 1 - (1 - t) * 4)

        def P(r, y):
            return (wx + c * (r * q + ex), y, wz + sn * (r * q))
        k = rise * ends
        rings.append([P(R + k + 1.5, yin), P(R + k * 0.8, yout - 3.2), P(R + lip, yout), P(R, yout - 0.2), P(R, yin)])
    return skin(name, rings, mat, (), 5.0, 0.55, 26, s)


def lip(o, wx, wz, R, s=1, a0=-20, a1=200, mat='accent', square=0.0, w=1.5, h=0.55, n=None):
    """a slim rolled lip round a wheel's opening, lying on the body's own skin: it hides the cut's edge and
    draws the arch in one clean line"""
    n = n or (18 if LOW else 40)
    ys, rows = [], []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        q = 1 + square * abs(math.sin(2 * a)) ** 2
        c, sn = math.cos(a), math.sin(a)
        got = []
        for r in (R * q + 0.35, R * q + w):
            ok, hit, _, _ = o.ray_cast(Vector((wx + c * r, s * 120, wz + sn * r)), Vector((0, -s, 0)))
            got.append(abs(hit.y) if ok and hit.y * s > 26 else None)
        rows.append((c, sn, q, got))
    good = [i for i, r in enumerate(rows) if None not in r[3]]
    rows = rows[good[0]:good[-1] + 1]
    last = rows[0][3]
    # (the skin under it steps from panel to panel: the lip runs over the steps in one easy line)
    for r in range(len(rows)):
        if None in rows[r][3]:
            rows[r] = (*rows[r][:3], last)
        last = rows[r][3]
    base = [r[3] for r in rows]
    ys = base
    for _ in range(12 if LOW else 40):
        ys = [[max(base[i][k], (ys[max(i - 1, 0)][k] + ys[min(i + 1, len(ys) - 1)][k]) / 2) for k in (0, 1)] for i in range(len(ys))]
    # (its outer edge never under the inner's skin, nor far off it)
    rows = [(*r[:3], [max(y[0], y[1] - 1.2), max(y[1], y[0] - 1.2)]) for r, y in zip(rows, ys)]
    rings = []
    for (c, sn, q, got) in rows:
        got = got if None not in got else last
        last = got
        y0, y1 = got
        r0, r1 = R * q - 0.3, R * q + w

        def P(r, y):
            return (wx + c * r, y, wz + sn * r)
        rings.append([P(r1, y1 - 0.5), P(r1 - 0.25, y1 + h * 0.8), P(r0 + 0.5, y0 + h), P(r0, y0 + h * 0.4), P(r0, y0 - 5), P(r1, y1 - 5)])
    return skin('lip', rings, mat, (), 999, 0.12, 40, s, 1)


def diffuser(x0, x1, w, z0, z1, n=5, t=0.9):
    """under the tail: a tray sweeping up to the back, straight fins under it, a flat blade closing them off"""
    solid('difft', [(x1, w, z0), (x1, -w, z0), (x0, w, z1), (x0, -w, z1), (x1, w, z0 + 1.2), (x1, -w, z0 + 1.2), (x0, w, z1 + 1.4), (x0, -w, z1 + 1.4)], 'carbon', 0.3)
    for i in range(n):
        y = -w + 1 + (2 * w - 2) * i / (n - 1)
        plate('difff', [(x1, z0 - 0.2), (x0 + 1.0, z0 - 0.2), (x0, z1 + 0.6), (x1, z0 + 0.8)], 'y', y - t / 2, t, 'carbon', 0.15)
    solid('diffb', [(x0 + 5, w, z0 - 0.6), (x0 + 5, -w, z0 - 0.6), (x0 + 0.4, w, z0 - 0.6), (x0 + 0.4, -w, z0 - 0.6), (x0 + 5, w, z0 + 0.3), (x0 + 5, -w, z0 + 0.3), (x0 + 0.8, w, z0 + 0.5), (x0 + 0.8, -w, z0 + 0.5)], 'carbon', 0.2)


def cut_arch(o, wx, wz, R, y0, square=0.0):
    """cuts the wheel's round hole out of a body, both sides"""
    for s in (1, -1):
        bm = bmesh.new()
        n = 40
        lo, hi = [], []
        for i in range(n):
            a = i / n * math.tau
            q = R * (1 + square * abs(math.sin(2 * a)) ** 2)
            p = (wx + math.cos(a) * q, wz + math.sin(a) * q)
            lo.append(bm.verts.new((p[0], s * y0, p[1])))
            hi.append(bm.verts.new((p[0], s * 90, p[1])))
        bm.faces.new(lo)
        bm.faces.new(list(reversed(hi)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        cut(o, new('cutter', bm, 'carbon'))


def cut(o, c):
    PARTS.remove(c)
    c.data.materials.clear()
    m = o.modifiers.new('b', 'BOOLEAN')
    m.object = c
    m.operation = 'DIFFERENCE'
    m.solver = 'EXACT'
    apply(o)
    bpy.data.objects.remove(c)


def onto(o, pts, d, lift=0.12):
    """points dropped on a part's surface along d"""
    out = []
    d = Vector(d).normalized()
    for p in pts:
        ok, q, n, _ = o.ray_cast(Vector(p) - d * 150, d)
        if ok:
            out.append((q + n * lift, n))
    return out


def seam(o, a, b, d, w=0.32, mat='carbon', both=True, lift=0.14, step=1.3, via=()):
    """a panel line: a thin dark strip lying on the surface from a to b (through via), seen along d"""
    for s in ((1, -1) if both else (1,)):
        P = [Vector((p[0], p[1] * s, p[2])) for p in (a, *via, b)]
        pts = []
        for p, q in zip(P, P[1:]):
            n = max(2, int((q - p).length / step))
            pts += [p.lerp(q, i / n) for i in range(n)]
        pts.append(P[-1])
        h = onto(o, pts, (d[0], d[1] * s, d[2]), lift)
        if len(h) < 2:
            continue
        bm = bmesh.new()
        rows = []
        for i, (p, n) in enumerate(h):
            t = (h[min(i + 1, len(h) - 1)][0] - h[max(i - 1, 0)][0]).normalized()
            v = n.cross(t).normalized() * w / 2
            rows.append((bm.verts.new(p + v), bm.verts.new(p - v), n))
        for r0, r1 in zip(rows, rows[1:]):
            if (r0[0].co - r1[0].co).length > 11:
                continue
            f = bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
            f.normal_update()
            if f.normal.dot(r0[2]) < 0:
                f.normal_flip()
        new('seam', bm, mat)


def inlay(o, name, poly, d, mat, thick=0.5, sink=0.0, both=True, bev=0.2, div=3, frame=None):
    """a panel of another material lying on a body's surface: an outline (points roughly on it) laid on
    along d, `thick` proud. frame: a second material showing round it"""
    out = []
    for s in ((1, -1) if both else (1,)):
        if frame:
            c = sum((Vector(p) for p in poly), Vector()) / len(poly)
            big = [tuple(c + (Vector(p) - c) * (1 + 2.0 / max(2.0, (Vector(p) - c).length))) for p in poly]
            _inlay(o, name + '_f', big, d, frame, thick * 0.5, s, 0, div)
        r = _inlay(o, name, poly, d, mat, thick, s, bev, div)
        if r:
            out.append(r)
    return out


def _inlay(o, name, poly, d, mat, thick, s, bev, div):
    D = Vector((d[0], d[1] * s, d[2])).normalized()
    P = [Vector((x, y * s, z)) for (x, y, z) in poly]
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(p) for p in P])
    if len(P) == 4 and not LOW:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=div, use_grid_fill=True)
    bad = False
    ns = {}
    for v in bm.verts:
        h = onto(o, [v.co], D, 0)
        if h:
            v.co, ns[v] = h[0]
        else:
            bad = True
            ns[v] = -D
    top = {v: bm.verts.new(v.co - D * thick) for v in list(bm.verts)}
    faces = list(bm.faces)
    rim = [e for e in bm.edges if len(e.link_faces) == 1]
    for q in faces:
        bm.faces.new([top[v] for v in q.verts])
    for e in rim:
        a, b = e.verts
        bm.faces.new((a, b, top[b], top[a]))
    for v in top:
        v.co += D * 0.8
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev:
        crisp(bm, bev, 1, 50)
    return new(name, bm, mat)


def lamp(name, x, y, z, r, s=1, d=(1, 0, 0), deep=3.0, mat='head', house='metal'):
    """a round lamp in its own bucket"""
    lathe(name + '_b', [(-deep, r * 0.55), (-deep * 0.4, r * 1.05), (0, r * 1.18), (0.5, r * 1.18), (0.5, r * 0.95), (-0.2, r * 0.9)], (x, y, z), house, d, 18, s, False)
    lathe(name, [(-0.4, r * 0.92), (0.25, r * 0.7), (0.5, 0.05)], (x, y, z), mat, d, 16, s, False)


def thruster(name, x, y, z, r, s=1, L=11):
    """a rocket bell: a throat, a flared nozzle with a rolled lip, a collar with bolts"""
    lathe(name, [(6, r * 0.5), (0, r * 0.62), (-L * 0.35, r * 0.8), (-L * 0.8, r * 1.04), (-L, r * 1.12), (-L - 0.7, r * 1.06), (-L * 0.8, r * 0.92), (-L * 0.3, r * 0.68), (1.5, r * 0.45)], (x, y, z), 'metal', (1, 0, 0), 22, s, False)
    lathe(name + '_c', [(3.5, r * 0.6), (3.5, r * 1.02), (0.6, r * 1.02), (0.6, r * 0.6)], (x, y, z), 'carbon', (1, 0, 0), 20, s, False)
    lathe(name + '_r', [(-L * 0.42, r * 0.8), (-L * 0.42, r * 0.99), (-L * 0.55, r * 1.02), (-L * 0.55, r * 0.8)], (x, y, z), 'accent', (1, 0, 0), 20, s, False)


def v8(name, x, z, k=1.0, blower=True, covers='accent', y=0.0, pipes=True):
    """an engine: block, two banks with finned covers, a belt-driven blower with an intake hat, headers"""
    box(name + '_block', x - 9 * k, x + 9 * k, y - 6 * k, y + 6 * k, z - 6 * k, z + 3 * k, 'metal', 0.5)
    for s in (1, -1):
        solid(name + '_bank', [(x + sx * 8.5 * k, y + s * a * k, z + b * k) for sx in (1, -1) for (a, b) in ((3, 2), (8.5, -1), (11, 2.6), (5.5, 6))], 'metal', 0.4)
        solid(name + '_cover', [(x + sx * 8 * k, y + s * a * k, z + b * k) for sx in (1, -1) for (a, b) in ((5.4, 5.6), (10.8, 2.6), (12, 4.2), (6.8, 7.4))], covers, 0.5)
        for i in range(4):
            xi = x + (-6 + i * 4) * k
            if pipes:
                tube(name + '_hdr', [(xi, y + s * 9 * k, z - 0.5 * k), (xi - 1 * k, y + s * 14 * k, z - 1.5 * k), (xi - 5 * k, y + s * 14.5 * k, z - 6 * k)], 1.1 * k, 'metal', 1, 8)
    if blower:
        box(name + '_man', x - 7 * k, x + 7 * k, y - 4.5 * k, y + 4.5 * k, z + 3 * k, z + 6.5 * k, 'carbon', 0.4)
        lathe(name + '_blow', [(-8 * k, 3.4 * k), (-8 * k, 4.4 * k), (8 * k, 4.4 * k), (8 * k, 3.4 * k)], (x, y, z + 9.5 * k), 'metal', (1, 0, 0), 14)
        for i in range(5):
            box(name + '_rib', x + (-6 + i * 3) * k - 0.35, x + (-6 + i * 3) * k + 0.35, y - 4.8 * k, y + 4.8 * k, z + 5.5 * k, z + 14.2 * k, 'metal', 0.15)
        lathe(name + '_pul', [(-1, 3 * k), (1, 3 * k)], (x + 10 * k, y, z + 9.5 * k), 'carbon', (1, 0, 0), 14)
        lathe(name + '_pul2', [(-1, 3.6 * k), (1, 3.6 * k)], (x + 10 * k, y, z - 1 * k), 'carbon', (1, 0, 0), 14)


def wing(name, x0, x1, z, span, mat='accent', camber=1.6, up=2.5, sweep=4.0, thick=1.5, plates='carbon', ph=(-3.5, 4.5), n=6, flat=0.62, drop=0.0):
    """a wing: an aerofoil swept across the car, its ends raking back and up, with end plates"""
    rings = []
    for i in range(-n, n + 1):
        t = i / n
        a = max(0.0, (abs(t) - flat) / (1 - flat))
        dz = up * a * a - drop * (1 - abs(t))
        dx = -sweep * a
        ch = 1 - 0.16 * a
        c = x1 - x0
        y = t * span
        rings.append([(x1 + dx, y, z + dz), (x1 + dx - c * 0.3 * ch, y, z + dz + thick), (x1 + dx - c * ch, y, z + dz + camber + 1.0), (x1 + dx - c * ch, y, z + dz + camber + 0.5), (x1 + dx - c * 0.35 * ch, y, z + dz - 0.3)])
    o = skin(name, rings, mat, (), 9, 0.25, 30)
    if plates:
        for s in (1, -1):
            zz = z + up
            plate(name + '_pl', [(x1 - sweep + 1.5, zz + ph[0] * 0.6), (x1 - sweep + 0.5, zz + 1.6), (x0 - sweep + 2, zz + ph[1]), (x0 - sweep - 2.5, zz + ph[1] + 0.6), (x0 - sweep - 1.2, zz + ph[0]), (x0 - sweep + 5, zz + ph[0] * 1.15)], 'y', span - 0.1, 0.9, plates, 0.25, s)
    return o


def empty(name, p):
    e = bpy.data.objects.new(name, None)
    e.location = p
    SC.collection.objects.link(e)
    EMPTIES.append(e)
    return e


EMPTIES = []


# ------------------------------------------------------------------ wheels (radius 1, width 1, the face +y)
def lathe_y(name, prof, mat, seg, blocks=None):
    """prof: (radius, y); blocks: how far each profile point drops on every other tread block"""
    bm = bmesh.new()
    rows = []
    for k in range(seg):
        # (with tread: four rows a block, a steep edge up, the block's top, a steep edge down)
        a = k / seg * math.tau if not blocks else (k // 4 + (0.0, 0.05, 0.66, 0.71)[k % 4]) / (seg // 4) * math.tau
        r = []
        for i, (rad, y) in enumerate(prof):
            q = rad
            if blocks and blocks[i] and k % 4 in (0, 3):
                q -= blocks[i]
            r.append(bm.verts.new((math.cos(a) * q, y, math.sin(a) * q)))
        rows.append(r)
    for k in range(seg):
        a, b = rows[k], rows[(k + 1) % seg]
        for i in range(len(prof) - 1):
            bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new(name, bm, mat)


def tyre(name):
    G = 0.035
    pr = [(0.64, -0.4), (0.7, -0.5), (0.86, -0.52), (0.955, -0.44), (0.985, -0.3), (0.99, -0.14), (0.99 - G, -0.12), (0.99 - G, -0.06), (1.0, -0.04), (1.0, 0.04), (0.99 - G, 0.06), (0.99 - G, 0.12), (0.99, 0.14), (0.985, 0.3), (0.955, 0.44), (0.86, 0.52), (0.7, 0.5), (0.64, 0.4)]
    bl = [0, 0, 0.0, 0.045, 0.04, 0.0, 0, 0, 0, 0, 0, 0, 0.0, 0.04, 0.045, 0.0, 0, 0]
    if LOW:
        pr = [(0.64, -0.4), (0.72, -0.5), (0.88, -0.51), (0.985, -0.34), (1.0, 0), (0.985, 0.34), (0.88, 0.51), (0.72, 0.5), (0.64, 0.4)]
        bl = None
    return lathe_y(name, pr, 'carbon', 36 if LOW else 96, bl)


def spoke(name, pts, mat, a, bev=0.012):
    """a spoke's solid (x along the radius, y out, z across) turned to angle a"""
    bm = bmesh.new()
    vs = [bm.verts.new((x * math.cos(a) - z * math.sin(a), y, x * math.sin(a) + z * math.cos(a))) for (x, y, z) in pts]
    r = bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=[g for g in r['geom_interior'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if not LOW:
        crisp(bm, bev, 1, 30)
    return new(name, bm, mat)


def rim(name, kind):
    seg = 30 if LOW else 56
    lathe_y(name + '_barrel', [(0.66, 0.46), (0.665, 0.5), (0.63, 0.51), (0.6, 0.44), (0.57, 0.3), (0.55, 0.0), (0.55, -0.36), (0.6, -0.42)], 'metal', seg)
    lathe_y(name + '_back', [(0.55, 0.02), (0.2, 0.05), (0.001, 0.05)], 'carbon', seg)
    lathe_y(name + '_hub', [(0.16, 0.12), (0.15, 0.36), (0.11, 0.41), (0.001, 0.42)], 'metal', 16 if LOW else 24)
    if kind == 0:
        # five split spokes, chiselled down the middle
        for k in range(5):
            a = k / 5 * math.tau
            for sd in (1, -1):
                spoke(name + '_sp', [(0.1, 0.38, sd * 0.01), (0.1, 0.34, sd * 0.09), (0.1, 0.2, sd * 0.05), (0.61, 0.44, sd * 0.055), (0.61, 0.4, sd * 0.15), (0.61, 0.28, sd * 0.1)], 'metal', a)
    elif kind == 1:
        # a turbine: eleven blades, swept
        for k in range(11):
            a = k / 11 * math.tau
            spoke(name + '_bl', [(0.13, 0.34, -0.03), (0.13, 0.22, 0.05), (0.13, 0.3, 0.03), (0.6, 0.44, 0.1), (0.6, 0.28, 0.24), (0.6, 0.4, 0.2)], 'metal', a)
    else:
        # a beadlock: six fat spokes, a ring of bolts round the lip
        for k in range(6):
            a = k / 6 * math.tau
            spoke(name + '_sp', [(0.1, 0.36, 0.1), (0.1, 0.36, -0.1), (0.1, 0.2, 0.12), (0.1, 0.2, -0.12), (0.58, 0.36, 0.13), (0.58, 0.36, -0.13), (0.58, 0.2, 0.17), (0.58, 0.2, -0.17)], 'metal', a)
        lathe_y(name + '_ring', [(0.7, 0.47), (0.7, 0.55), (0.58, 0.55), (0.58, 0.47)], 'metal', seg)
        if not LOW:
            for k in range(12):
                a = (k + 0.5) / 12 * math.tau
                spoke(name + '_bolt', [(0.64 + dx * 0.022, y, dz * 0.022) for (dx, dz) in ((1, 0), (0.5, 0.87), (-0.5, 0.87), (-1, 0), (-0.5, -0.87), (0.5, -0.87)) for y in (0.54, 0.585)], 'metal', a, 0)


# ------------------------------------------------------------------ finishing
def join(prefix, parts, smooth=36):
    """parts joined by material into <prefix>_<material>, shaded smooth over the bevels, flat over the panels"""
    by = {}
    for o in parts:
        if o.name in bpy.data.objects and len(o.data.polygons):
            by.setdefault(o['mat'], []).append(o)
    out = []
    for mat, os_ in by.items():
        if len(os_) > 1:
            with bpy.context.temp_override(active_object=os_[0], object=os_[0], selected_objects=os_, selected_editable_objects=os_):
                bpy.ops.object.join()
        o = os_[0]
        o.name = f'{prefix}_{mat}'
        o.data.name = o.name
        o['mat'] = mat
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bmesh.ops.dissolve_degenerate(bm, dist=0.0005, edges=bm.edges)
        bm.to_mesh(o.data)
        bm.free()
        with bpy.context.temp_override(active_object=o, selected_objects=[o], selected_editable_objects=[o], object=o):
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
        apply(o)
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
        w.weight = 80
        apply(o)
        out.append(o)
    return out


def shade(objs, extra=(), rays=56, reach=34.0, floor=None):
    """each corner's own light: the share of the sky it sees past the rest of the car (0 dark, 1 open)"""
    verts, polys = [], []
    for o in [*objs, *extra]:
        m = o.matrix_world
        b = len(verts)
        verts += [m @ v.co for v in o.data.vertices]
        polys += [[b + i for i in p.vertices] for p in o.data.polygons]
    if floor is not None:
        b = len(verts)
        verts += [Vector((x, y, floor)) for (x, y) in ((-400, -400), (400, -400), (400, 400), (-400, 400))]
        polys.append([b, b + 1, b + 2, b + 3])
    tree = BVHTree.FromPolygons(verts, polys)
    rnd = random.Random(4)
    dirs = []
    for i in range(rays):
        z = 1 - (i + 0.5) / rays
        a = i * 2.399963
        r = math.sqrt(1 - z * z)
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    for o in objs:
        me = o.data
        at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = at
        me.color_attributes.render_color_index = me.color_attributes.find('Col')
        for i, v in enumerate(me.vertices):
            n = v.normal
            q = n.to_track_quat('Z', 'Y')
            p = v.co + n * 0.35
            hit = 0.0
            tot = 0.0
            for d in dirs:
                w = d.z
                tot += w
                loc, _, _, dist = tree.ray_cast(p, q @ d, reach)
                if loc is not None:
                    hit += w * (1 - dist / reach) ** 0.7
            a = 1 - hit / tot
            a = max(0.0, min(1.0, a)) ** 1.15
            at.data[i].color = (a, a, a, 1)


def export(objs, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=False, export_apply=True, export_materials='NONE',
                              export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
    print('wrote', path, os.path.getsize(path))


def studio(objs, out, views, team=(0.012, 0.09, 0.85), size=(1000, 560), samples=40, cut=False):
    """pictures of what was built, under studio lights"""
    def mat(name, col, metal, rough, coat=0.0, emit=0.0):
        m = MATS[name]
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*col, 1)
        b.inputs['Metallic'].default_value = metal
        b.inputs['Roughness'].default_value = rough
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = 0.03
        if emit:
            b.inputs['Emission Color'].default_value = (*col, 1)
            b.inputs['Emission Strength'].default_value = emit
    mat('paint', team, 0.35, 0.28, 1)
    mat('glass', (0.006, 0.008, 0.013), 0.1, 0.05, 1)
    mat('carbon', (0.018, 0.019, 0.022), 0.2, 0.42)
    mat('accent', (0.85, 0.86, 0.88), 0.3, 0.25, 1)
    mat('metal', (0.5, 0.52, 0.56), 1, 0.24)
    mat('grille', (0.02, 0.02, 0.022), 0.3, 0.6)
    mat('head', (1, 1, 1), 0, 0.3, 0, 5)
    mat('tail', (1, 0.02, 0.015), 0, 0.3, 0, 3)
    SC.render.engine = 'CYCLES'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        pr.compute_device_type = 'METAL'
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        SC.cycles.device = 'GPU'
    except Exception as e:
        print('cpu', e)
    SC.cycles.samples = samples
    SC.cycles.use_denoising = True
    SC.render.resolution_x, SC.render.resolution_y = size
    SC.view_settings.view_transform = 'AgX'
    SC.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w')
    SC.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.16, 0.18, 0.22, 1)
    fl = bpy.data.meshes.new('floor')
    fl.from_pydata([(-3000, -3000, -17.2), (3000, -3000, -17.2), (3000, 3000, -17.2), (-3000, 3000, -17.2)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new('floor', fl)
    fm = bpy.data.materials.new('fl')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.09, 0.1, 0.12, 1)
    fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.5
    fl.materials.append(fm)
    SC.collection.objects.link(fo)
    if cut:
        # (a cut-out: no floor, nothing behind)
        fo.hide_render = True
        SC.render.film_transparent = True
    for (p, sz, e) in (((40, 0, 330), (420, 160), 9e5), ((260, 330, 170), (260, 60), 6e5), ((-280, -300, 150), (300, 50), 6e5), ((330, -240, 90), (120, 120), 2.2e5), ((-330, 260, 110), (120, 160), 3e5)):
        l = bpy.data.lights.new('a', 'AREA')
        l.shape = 'RECTANGLE'
        l.size, l.size_y = sz
        l.energy = e
        lo = bpy.data.objects.new('a', l)
        lo.location = p
        lo.rotation_euler = (Vector((0, 0, 0)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
        SC.collection.objects.link(lo)
    cam = bpy.data.cameras.new('c')
    cam.lens = 70
    cam.clip_end = 5000
    co = bpy.data.objects.new('c', cam)
    SC.collection.objects.link(co)
    SC.camera = co
    if os.environ.get('BB_QUICK'):
        SC.render.engine = 'BLENDER_WORKBENCH'
        SC.view_settings.view_transform = 'Standard'
        SC.view_settings.look = 'None'
        d = SC.display.shading
        d.light, d.color_type = 'STUDIO', 'MATERIAL'
        d.show_cavity, d.show_specular_highlight = True, True
        SC.display.render_aa = '8'
        for n, c in dict(paint=(0.05, 0.2, 0.9), glass=(0.02, 0.03, 0.05), carbon=(0.05, 0.05, 0.06), accent=(0.85, 0.85, 0.85), metal=(0.4, 0.42, 0.46), grille=(0.01, 0.01, 0.01), head=(1, 1, 0.8), tail=(1, 0.05, 0.02), fl=(0.2, 0.21, 0.23)).items():
            m = bpy.data.materials.get(n)
            if m:
                m.diffuse_color, m.roughness, m.metallic = (*c, 1), 0.3, 0
    for name, p in views.items():
        co.location = p
        co.rotation_euler = (Vector((8, 0, 8)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
        SC.render.filepath = f'{out}-{name}.png'
        bpy.ops.render.render(write_still=True)
