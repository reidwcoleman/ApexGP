"""Passo Nero's car workshop (Blender 5): one smooth skin lofted through a car's own design lines, then cut,
trimmed and fitted out. cars.py holds the designs; this file is how a design becomes a mesh.

Blender: X right, Y forward (nose), Z up. The game: x left, y up, z forward: (x, y, z) = (-X, Z, Y).

A section across the car at station y is 18 spans: floor (6), flank (6: sill to fender crest), top (6: crest,
valley, glass, roof rail, roof, centre). The spans run the length of the car, so a fender crest or a roof rail
is one clean line. Nose and tail close with a quad patch shaped by the design's own end profile.
"""
import bpy, bmesh, math, struct, json
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

MATS = ['paint', 'gloss', 'plastic', 'chrome', 'dark', 'rubber', 'tail', 'head', 'glass', 'plate', 'letter', 'accent', 'rim', 'amber', 'reverse', 'stop', 'well', 'disc', 'tyreside', 'carbon']
M = {k: i for i, k in enumerate(MATS)}


def spline(pts):
    """natural cubic through (t, v) pairs; flat outside"""
    pts = sorted(pts); n = len(pts); T = [p[0] for p in pts]; V = [p[1] for p in pts]
    if n == 1: return lambda t: V[0]
    h = [T[i + 1] - T[i] for i in range(n - 1)]
    # monotone-ish (Akima) slopes: no overshoot between close points, smooth elsewhere
    d = [(V[i + 1] - V[i]) / h[i] for i in range(n - 1)]
    e = [2 * d[0] - d[1] if n > 2 else d[0]] ; e = [2 * e[0] - d[0]] + e + d
    e += [2 * d[-1] - d[-2] if n > 2 else d[-1]]; e += [2 * e[-1] - d[-1]]
    m = []
    for i in range(n):
        a, b, c, dd = e[i], e[i + 1], e[i + 2], e[i + 3]
        w1, w2 = abs(dd - c) + 0.02, abs(b - a) + 0.02
        m.append((w1 * b + w2 * c) / (w1 + w2))
    def f(t):
        if t <= T[0]: return V[0]
        if t >= T[-1]: return V[-1]
        i = 0
        while T[i + 1] < t: i += 1
        u = (t - T[i]) / h[i]
        return (2 * u**3 - 3 * u**2 + 1) * V[i] + (u**3 - 2 * u**2 + u) * h[i] * m[i] + (-2 * u**3 + 3 * u**2) * V[i + 1] + (u**3 - u**2) * h[i] * m[i + 1]
    return f


def new_obj(name, verts, faces, mats=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for k in MATS: me.materials.append(bpy.data.materials.get(k) or bpy.data.materials.new(k))
    if mats is not None:
        for p, m in zip(me.polygons, mats): p.material_index = M[m] if isinstance(m, str) else m
    return ob


def baked(ob):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    ob.modifiers.clear(); ob.data = me
    return ob


def bvh(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data); t = BVHTree.FromBMesh(bm); bm.free(); return t


class Body:
    """the skin: spec has 'st' (stations), 'lines' {name: spline of y}, 'front'/'rear' end profiles"""
    def __init__(self, s, level):
        self.s = s; L = {k: spline(v) for k, v in s['lines'].items()}
        rear, front = spline(s['rear']), spline(s['front'])
        st = s['st']; y0, y1 = st[0], st[-1]
        def ends(y, z):
            r = max(0, min(1, (s.get('rearFrom', -1.75) - y) / (s.get('rearFrom', -1.75) - y0))); f = max(0, min(1, (y - s.get('frontFrom', 1.7)) / (y1 - s.get('frontFrom', 1.7))))
            return y + rear(z) * r * r * (3 - 2 * r) + front(z) * f * f * (3 - 2 * f)
        def ring(y):
            w, fl = L['w'](y), L['floor'](y); wx, wz = w, L['waistz'](y)
            cx, cz = L['crestx'](y), L['crestz'](y)
            side = [(w - 0.1, fl), (w - L['tuck'](y), fl + 0.085), (w - 0.006, fl + (wz - fl) * 0.6), (wx, wz), (w - L['tumble'](y), wz + (cz - wz) * 0.56), (cx + (w - cx) * 0.42, cz - L['round'](y)), (cx, cz)]
            C = L['cz'](y)
            top = [(L['vx'](y), L['vz'](y)), (L['gx'](y), L['gz'](y)), (L['rx'](y), L['rz'](y)), (L['rx'](y) * 0.68, L['qz'](y)), (L['rx'](y) * 0.34, C - (C - L['qz'](y)) * 0.22), (0, C)]
            fx = w - 0.1
            return [(fx * i / 6, fl) for i in range(6)] + side + top
        rings = [ring(y) for y in st]
        V, F = [], []
        N = 19
        def add(p): V.append(p); return len(V) - 1
        idx = {}
        for i, r in enumerate(rings):
            for k, (x, z) in enumerate(r):
                yy = ends(st[i], z)
                a = add((x, yy, z)); b = a if k in (0, 18) else add((-x, yy, z))
                idx[i, k, 1] = a; idx[i, k, -1] = b
        for i in range(len(st) - 1):
            for k in range(18):
                for sg in (1, -1):
                    q = [idx[i, k, sg], idx[i, k + 1, sg], idx[i + 1, k + 1, sg], idx[i + 1, k, sg]]
                    F.append(q if sg == 1 else q[::-1])
        for i, dirn in ((0, -1), (len(st) - 1, 1)):
            r = rings[i]; g = {}
            bul = s.get('rearBulge', 0.02) if dirn < 0 else s.get('frontBulge', 0.05)
            for sg in (1, -1):
                for c in range(7):
                    for row in range(7):
                        if row == 0: g[c, row, sg] = idx[i, c, sg]; continue
                        if row == 6: g[c, row, sg] = idx[i, 18 - c, sg]; continue
                        if c == 6: g[c, row, sg] = idx[i, 6 + row, sg]; continue
                        if c == 0 and sg == -1: g[c, row, sg] = g[c, row, 1]; continue
                        u = c / 6; sx, sz = r[6 + row]; v = row / 6
                        bz, tz = r[0][1], r[18][1]
                        zc = bz + (tz - bz) * ((sz - r[6][1]) / max(1e-6, r[12][1] - r[6][1]))
                        z = zc + (sz - zc) * u * u
                        x = sx * u
                        y = ends(st[i], z) + dirn * bul * (1 - u * u)
                        g[c, row, sg] = add((x * sg, y, z))
                for c in range(6):
                    for row in range(6):
                        q = [g[c, row, sg], g[c + 1, row, sg], g[c + 1, row + 1, sg], g[c, row + 1, sg]]
                        F.append(q if (sg == 1) == (dirn < 0) else q[::-1])
        ob = new_obj('body', V, F, ['paint'] * len(F))
        bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
        md = ob.modifiers.new('s', 'SUBSURF'); md.levels = level; md.render_levels = level; md.subdivision_type = 'CATMULL_CLARK'
        baked(ob)
        for p in ob.data.polygons: p.use_smooth = True
        self.ob = ob; self.tree = bvh(ob)
        self.smooth = [v.normal.copy() for v in ob.data.vertices]
        self.polyv = [tuple(p.vertices) for p in ob.data.polygons]; self.co = [v.co.copy() for v in ob.data.vertices]

    def normal(self, p):
        """the uncut skin's own smooth normal nearest p"""
        loc, n, i, d = self.tree.find_nearest(p)
        if i is None: return None, 9
        vs = self.polyv[i]; w = [1 / max(1e-6, (self.co[v] - loc).length_squared) for v in vs]
        r = Vector()
        for v, k in zip(vs, w): r += self.smooth[v] * k
        return r.normalized(), d

    def rear(self, x, z): return self._ray(Vector((x, -4, z)), Vector((0, 1, 0)))
    def front(self, x, z): return self._ray(Vector((x, 4, z)), Vector((0, -1, 0)))
    def top(self, x, y): return self._ray(Vector((x, y, 3)), Vector((0, 0, -1)))
    def side(self, y, z, sg=1): return self._ray(Vector((3 * sg, y, z)), Vector((-sg, 0, 0)))
    def _ray(self, o, d):
        p, n, i, t = self.tree.ray_cast(o, d)
        if p is None: return None, None
        n2, _ = self.normal(p); return p, n2

    def cut(self, cutter, mat='well'):
        """queue a solid to be taken out of the skin; the new faces carry its material"""
        for p in cutter.data.polygons: p.material_index = M[mat]
        self.__dict__.setdefault('queue', []).append(cutter)

    def commit(self):
        """all the cuts in one boolean"""
        q = self.__dict__.pop('queue', [])
        if not q: return
        n0 = len(self.ob.data.polygons)
        def go(cs):
            V, F, mm = [], [], []
            for c in cs: b = len(V); V += [tuple(v.co) for v in c.data.vertices]; F += [tuple(b + i for i in p.vertices) for p in c.data.polygons]; mm += [p.material_index for p in c.data.polygons]
            cutter = new_obj('cutters', V, F, mm); bm = bmesh.new(); bm.from_mesh(cutter.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(cutter.data); bm.free(); old = self.ob.data.copy(); n = len(self.ob.data.polygons)
            md = self.ob.modifiers.new('b', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cutter; md.solver = 'EXACT'; md.use_self = False; md.material_mode = 'INDEX'; baked(self.ob); bpy.data.objects.remove(cutter); m = len(self.ob.data.polygons)
            if m < n * 0.75: self.ob.data = old; return False
            return True
        # all the cuts in one boolean; when that goes wrong (it can, and leaves nothing), one at a time
        if not go(q):
            bad = [i for i, c in enumerate(q) if not go([c])]; print('cut one by one', len(q), 'failed', bad)
        for c in q: bpy.data.objects.remove(c)


# ------------------------------------------------------------------ parts
class Parts:
    """everything bolted on: lists of (verts, faces, material, smooth angle)"""
    def __init__(self): self.obs = []
    def add(self, ob, smooth=35, mat=None, uv=None):
        if mat is not None:
            for p in ob.data.polygons: p.material_index = M[mat]
        ob['smooth'] = smooth; self.obs.append(ob)
        if uv: ob['uv'] = uv
        return ob


def prism(poly, axis, a, b, bevel=0.0, seg=2, name='prism'):
    """a 2D outline pushed along an axis ('x','y','z') from a to b"""
    n = len(poly)
    P = {'x': lambda u, v, t: (t, u, v), 'y': lambda u, v, t: (u, t, v), 'z': lambda u, v, t: (u, v, t)}[axis]
    V = [P(u, v, a) for u, v in poly] + [P(u, v, b) for u, v in poly]
    F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    ob = new_obj(name, V, F)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    if bevel:
        md = ob.modifiers.new('v', 'BEVEL'); md.width = bevel; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(38); baked(ob)
    return ob


def rrect(cx, cy, w, h, r, n=6, skew=0.0):
    """rounded rectangle outline, centre, size"""
    P = []
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); y = qy * (h / 2 - r) + math.sin(a) * r
            P.append((cx + qx * (w / 2 - r) + math.cos(a) * r + skew * y, cy + y))
    return P


def ellipse(cx, cy, a, b, n=32, p=2.0):
    return [(cx + a * math.copysign(abs(math.cos(t)) ** (2 / p), math.cos(t)), cy + b * math.copysign(abs(math.sin(t)) ** (2 / p), math.sin(t))) for t in (2 * math.pi * i / n for i in range(n))]


def cyl(cx, cy, cz, r, axis, a, b, n=64): return prism([(( cy if axis == 'x' else cx) + math.cos(2 * math.pi * i / n) * r, cz + math.sin(2 * math.pi * i / n) * r) for i in range(n)], axis, a, b)


def tube(path, prof, closed=False, up=Vector((0, 0, 1)), cap=True, name='tube'):
    """sweep a 2D profile [(u, v)] along a path of points (or (point, normal) pairs: v runs along the normal)"""
    pts = [p[0] if isinstance(p, tuple) and isinstance(p[0], Vector) else p for p in path]
    nor = [p[1] if isinstance(p, tuple) and isinstance(p[0], Vector) else None for p in path]
    n, m = len(pts), len(prof); V, F = [], []
    for i, p in enumerate(pts):
        a = pts[(i - 1) % n] if closed or i > 0 else p; b = pts[(i + 1) % n] if closed or i < n - 1 else p
        t = (b - a).normalized(); nn = nor[i] or up
        nn = (nn - t * nn.dot(t)).normalized(); u = t.cross(nn)
        for pu, pv in prof: V.append(p + u * pu + nn * pv)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(m):
            l = (k + 1) % m; F.append((i * m + k, i * m + l, j * m + l, j * m + k))
    if cap and not closed: F += [tuple(range(m))[::-1], tuple((n - 1) * m + k for k in range(m))]
    ob = new_obj(name, V, F)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    return ob


def lathe(prof, axis_x0, n=64, name='lathe', mats=None):
    """turn (r, x) points about the X axis"""
    V = [(x + axis_x0, math.cos(2 * math.pi * i / n) * r, math.sin(2 * math.pi * i / n) * r) for i in range(n) for r, x in prof]
    m = len(prof); F, mm = [], []
    for i in range(n):
        j = (i + 1) % n
        for k in range(m - 1): F.append((i * m + k, j * m + k, j * m + k + 1, i * m + k + 1)); mm.append(mats[k] if mats else 'dark')
    ob = new_obj(name, V, F, mm)
    return ob


def patch(fn, us, vs, thick=0.0, name='patch'):
    """a sheet of points fn(u, v) -> (point, normal), optionally given thickness along the normal"""
    V, F = [], []; nu, nv = len(us), len(vs)
    P = [[fn(u, v) for v in vs] for u in us]
    for row in P:
        for p, n in row: V.append(p)
    for i in range(nu - 1):
        for j in range(nv - 1): F.append((i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1))
    ob = new_obj(name, V, F)
    # face the way the skin does
    p0 = ob.data.polygons[len(F) // 2]; n0 = P[nu // 2][nv // 2][1]
    if n0 is not None and p0.normal.dot(n0) < 0: ob.data.flip_normals()
    if thick:
        md = ob.modifiers.new('t', 'SOLIDIFY'); md.thickness = thick; md.offset = 1; baked(ob)
    return ob


def text(body, t, size, x, z, face='rear', lift=0.003, thick=0.004, spacing=1.0, font=None, align='CENTER', shear=0.0, res=3):
    """letters laid on the skin"""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = t; cu.size = size; cu.align_x = align; cu.space_character = spacing; cu.extrude = thick / 2; cu.resolution_u = res; cu.shear = shear
    if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); bpy.data.objects.remove(o)
    V = []
    for v in me.vertices:
        p, n = body.rear(x + v.co.x, z + v.co.y) if face == 'rear' else body.front(x - v.co.x, z + v.co.y)
        if p is None: p, n = Vector((x + v.co.x, -2, z + v.co.y)), Vector((0, -1, 0))
        V.append(tuple(p + n * (lift + v.co.z)))
    ob = new_obj('text', V, [tuple(p.vertices) for p in me.polygons])
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    return ob


def wheel(P, spec, r, width, detail):
    """a wheel about the X axis at the origin, its face toward +X. spec: rim style, spokes, colours"""
    w = width / 2; R = spec.get('rim', r * 0.755); n = 96 if detail > 1 else 48 if detail else 28
    # tyre: tread, rounded shoulders, sidewall bulge, bead
    side = [(R + 0.004, w * 0.90), (R + 0.02, w * 0.985), (R + (r - R) * 0.5, w * 1.03), (r - 0.026, w * 0.985), (r - 0.010, w * 0.92), (r - 0.003, w * 0.82)]
    tread = []
    if detail > 1:
        for gx in (0.52, 0.18, -0.18, -0.52): tread += [(r, w * (gx + 0.075)), (r - 0.007, w * (gx + 0.06)), (r - 0.007, w * (gx - 0.06)), (r, w * (gx - 0.075))]
    else: tread = [(r, w * 0.5), (r, -w * 0.5)]
    prof = side + tread + [(a, -b) for a, b in side[::-1]]
    mats = ['tyreside'] * 4 + ['rubber'] * (len(prof) - 9) + ['tyreside'] * 4
    P.add(lathe(prof, 0, n, mats=mats), 40)
    # rim: lip, barrel
    face = spec.get('face', w * 0.72)
    prof = [(R + 0.006, w * 0.90), (R + 0.002, w * 0.93), (R - 0.008, w * 0.93), (R - 0.016, w * 0.86), (R - 0.022, w * 0.3), (R - 0.03, -w * 0.85)]
    P.add(lathe(prof, 0, n, mats=['rim'] * 3 + ['dark'] * 2), 40)
    # disc and bell behind the spokes, a caliper
    dr = R - 0.045
    P.add(lathe([(0.075, 0.02), (0.085, 0.03), (dr * 0.52, 0.03), (dr * 0.53, 0.012), (dr, 0.012), (dr, -0.012), (0.08, -0.012)], 0, max(28, n // 2), mats=['dark', 'dark', 'dark', 'disc', 'disc', 'disc']), 30)
    if detail:
        a0 = math.radians(158); arc = []
        for i in range(9):
            a = a0 + math.radians(56) * (i / 8 - 0.5) ; arc.append(Vector((0.0, math.cos(a) * dr * 0.84, math.sin(a) * dr * 0.84)))
        cal = tube([(p, Vector((1, 0, 0))) for p in arc], [(-dr * 0.17, -0.035), (dr * 0.17, -0.035), (dr * 0.17, 0.03), (dr * 0.1, 0.042), (-dr * 0.1, 0.042), (-dr * 0.17, 0.03)])
        cal['static'] = 1; P.add(cal, 30, 'accent')
    # spokes: each a tapered box swept from hub to rim, dished
    N = spec.get('spokes', 5); twin = spec.get('twin', 0.0); sw = spec.get('sw', 0.034); hub = spec.get('hub', 0.062)
    for k in range(N):
        for tw in ((-1, 1) if twin else (0,)):
            pts = []
            for i in range(8 if detail > 1 else 4):
                u = i / ((8 if detail > 1 else 4) - 1); rr = hub * 0.7 + (R - 0.012 - hub * 0.7) * u
                a = 2 * math.pi * k / N + tw * twin * (0.28 + 0.72 * u ** 0.8) + spec.get('twist', 0) * u
                xx = face * (0.78 + 0.22 * u ** 2) - 0.012 * math.sin(math.pi * u) * 1.5
                pts.append((Vector((xx, math.cos(a) * rr, math.sin(a) * rr)), Vector((1, 0, 0))))
            h = sw * 0.5
            o = tube(pts, [(-h, -0.03), (h, -0.03), (h * 0.86, 0.0), (h * 0.6, 0.007), (-h * 0.6, 0.007), (-h * 0.86, 0.0)], cap=False)
            P.add(o, 32, spec.get('spokeMat', 'rim'))
    P.add(lathe([(0.0005, face * 0.80 + 0.006), (0.024, face * 0.80 + 0.006), (0.028, face * 0.80 + 0.002), (0.03, face * 0.78)], 0, 24, mats=['gloss'] * 3), 30)
    P.add(lathe([(0.03, face * 0.785), (hub, face * 0.79), (hub + 0.006, face * 0.77), (hub + 0.008, face * 0.4)], 0, 32, mats=['rim'] * 3), 30)
    if detail > 1:
        for k in range(5):
            a = 2 * math.pi * (k + 0.5) / 5
            P.add(cyl(0, math.cos(a) * hub * 0.72, math.sin(a) * hub * 0.72, 0.0085, 'x', face * 0.7, face * 0.80, 6), 20, 'dark')


# ------------------------------------------------------------------ out
def ao_tree(obs):
    V, F = [], []
    for o in obs:
        b = len(V); V += [v.co.copy() for v in o.data.vertices]; F += [tuple(b + i for i in p.vertices) for p in o.data.polygons]
    # the road under it
    b = len(V); V += [Vector((-6, -6, 0)), Vector((6, -6, 0)), Vector((6, 6, 0)), Vector((-6, 6, 0))]; F.append((b, b + 1, b + 2, b + 3))
    return BVHTree.FromPolygons(V, F)

import random
random.seed(4)
DIRS = []
for i in range(28):
    z = 1 - (i + 0.5) / 28; a = i * 2.399963; r = math.sqrt(1 - z * z); DIRS.append((r * math.cos(a), r * math.sin(a), z))

def occl(tree, p, n, reach):
    t = Vector((1, 0, 0)) if abs(n.x) < 0.8 else Vector((0, 1, 0)); t = (t - n * t.dot(n)).normalized(); b = n.cross(t); o = p + n * 0.004
    s = w = 0
    for x, y, z in DIRS:
        d = t * x + b * y + n * z; k = z + 0.15; w += k
        h = tree.ray_cast(o, d, reach)[3]
        s += k * (1 if h is None else min(1, (h / reach)) ** 0.7 * 0.8)
    return s / w


def triangulate(obs, body=None, tree=None, reach=0.55, uvfn=None, ao=True):
    """-> vertex rows (pos, normal, mat, ao, uv), indices; welded"""
    rows, index, tris, cache = [], {}, [], {}
    for o in obs:
        me = o.data; ang = math.cos(math.radians(o.get('smooth', 35))); isb = body is not None and o is body.ob
        me.calc_loop_triangles()
        pn = [p.normal.copy() for p in me.polygons]; around = {}
        if not isb:
            for p in me.polygons:
                for v in p.vertices: around.setdefault(v, []).append(p.index)
        area = [p.area for p in me.polygons]; stat = o.get('static', 0)
        uvk = o.get('uv')
        for lt in me.loop_triangles:
            pi = lt.polygon_index; mat = me.polygons[pi].material_index; tri = []
            if lt.area < 1e-10: continue
            c = (me.vertices[lt.vertices[0]].co + me.vertices[lt.vertices[1]].co + me.vertices[lt.vertices[2]].co) / 3
            for v in lt.vertices:
                p = me.vertices[v].co; n = None
                if isb and mat == 0: n, d = body.normal(p)
                if n is None:
                    if isb: n = pn[pi]
                    else:
                        n = Vector()
                        for q in around[v]:
                            if pn[q].dot(pn[pi]) > ang: n += pn[q] * area[q]
                        n = n.normalized() if n.length > 1e-12 else pn[pi]
                uv = uvfn(p, pn[pi], c) if isb and mat == 0 and uvfn else (0, 0)
                if uvk: uv = ((p.x - uvk[0]) / uvk[2] + 0.5, (p.z - uvk[1]) / uvk[3] + 0.5)
                key = (round(p.x * 8000), round(p.y * 8000), round(p.z * 8000), round(n.x * 200), round(n.y * 200), round(n.z * 200), mat, round(uv[0] * 8192), round(uv[1] * 8192))
                i = index.get(key)
                if i is None:
                    a = 1.0
                    if ao and tree:
                        ck = (key[0] // 40, key[1] // 40, key[2] // 40, round(n.x * 5), round(n.y * 5), round(n.z * 5)); a = cache.get(ck)
                        if a is None: a = cache[ck] = occl(tree, p, n, reach)
                    i = index[key] = len(rows); rows.append((p.copy(), n, mat, a, uv, stat))
                tri.append(i)
            if len(set(tri)) == 3: tris.append(tri)
    return rows, tris


def pack(rows, tris):
    """16 bytes a vertex: position i16 x3 (1/8000 m), material u8, AO u8, normal octahedral i16 x2, uv u16 x2; then u32 indices"""
    b = bytearray()
    for p, n, m, a, uv, st in rows:
        g = (-p.x, p.z, p.y); q = (-n.x, n.z, n.y); s = abs(q[0]) + abs(q[1]) + abs(q[2]) or 1; ox, oy, oz = q[0] / s, q[1] / s, q[2] / s
        if oz < 0: ox, oy = (1 - abs(oy)) * (1 if ox >= 0 else -1), (1 - abs(ox)) * (1 if oy >= 0 else -1)
        c = lambda v, l, h: max(l, min(h, round(v)))
        b += struct.pack('<hhhBBhhHH', *[c(v * 8000, -32767, 32767) for v in g], m + (64 if st else 0), c(a * 255, 0, 255), c(ox * 32767, -32767, 32767), c(oy * 32767, -32767, 32767), c(uv[0] * 65535, 0, 65535), c(uv[1] * 65535, 0, 65535))
    # (mirrored axis: flip the winding)
    flip = False
    ix = bytearray()
    for t in tris: ix += struct.pack('<III', *(t[::-1] if flip else t))
    return bytes(b), bytes(ix)
