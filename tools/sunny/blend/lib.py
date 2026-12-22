"""Modelling helpers for Sunny Side Down (blender -b -P x.py). Blender's axes: z up, the front of a thing is -y.
Everything is written in the game's axes (y up, front +z), one unit is about an egg. A prop is a handful of parts with a
colour and a finish each; its corners are darkened here, and the shape the game collides with is written beside it."""
import bpy, bmesh, json, math, random, struct
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
KINDS = ['matte', 'gloss', 'metal', 'glass', 'glow']
rad = math.radians

def lin(h):
    h = h.lstrip('#')
    return tuple((lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))

parts, cols, packed = [], [], {}
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def M(at=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1)):
    sc = (sc,) * 3 if isinstance(sc, (int, float)) else sc
    return Matrix.Translation(at) @ Euler([rad(a) for a in rot], 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*sc, 1))

def put(bm, color, kind='matte', at=(0, 0, 0), rot=(0, 0, 0), sc=1, angle=35, top=None):
    """a finished part; top: a second colour the part fades to towards its top"""
    bm.transform(M(at, rot, sc))
    if (sc if isinstance(sc, (int, float)) else sc[0] * sc[1] * sc[2]) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    parts.append((me, lin(color), kind, angle, lin(top) if top else None))
    return me

def _bev(bm, b, seg=2, angle=30):
    if b > 0:
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(angle)]
        bmesh.ops.bevel(bm, geom=es, offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    return bm

def box(w, d, h, color, kind='matte', at=(0, 0, 0), rot=(0, 0, 0), bev=.08, seg=2, taper=1, **k):
    """stands on its at; taper: how wide the top is"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        t = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * w * t, v.co.y * d * t, (v.co.z + .5) * h))
    return put(_bev(bm, bev, seg), color, kind, at, rot, **k)

def lathe(prof, color, kind='matte', at=(0, 0, 0), rot=(0, 0, 0), n=28, bev=0, **k):
    """prof: (radius, height) from the bottom up (a radius of 0 closes it)"""
    bm = bmesh.new(); rings = []
    for r, z in prof:
        rings.append([bm.verts.new((0, 0, z))] if r <= 1e-6 else [bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            f = [a[0], b[j], b[i]] if len(a) == 1 else [a[i], a[j], b[0]] if len(b) == 1 else [a[i], a[j], b[j], b[i]]
            if len(set(f)) > 2: bm.faces.new(f)
    return put(_bev(bm, bev), color, kind, at, rot, **k)

def cyl(r, h, color, kind='matte', at=(0, 0, 0), rot=(0, 0, 0), r2=None, bev=.08, n=28, **k):
    r2 = r if r2 is None else r2; b = min(bev, h * .45, r * .6)
    p = [(0, 0), (max(r - b, 0), 0), (r - b * .3, b * .3), (r, b), (r2, h - b), (r2 - b * .3, h - b * .3), (max(r2 - b, 0), h), (0, h)] if b > 0 else [(0, 0), (r, 0), (r2, h), (0, h)]
    return lathe(p, color, kind, at, rot, n, **k)

def ball(r, color, kind='matte', at=(0, 0, 0), rot=(0, 0, 0), sc=1, n=20, lump=0, seed=0, f=1., **k):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(6, n * 2 // 3), radius=r)
    if lump:
        for v in bm.verts: v.co *= 1 + lump * noise.noise(v.co * f / r * 1.7 + Vector((seed * 7.3, seed, 1)))
    return put(bm, color, kind, at, rot, sc, angle=60, **k)

def tube(pts, r, color, kind='matte', n=10, closed=False, at=(0, 0, 0), rot=(0, 0, 0), flat=1, **k):
    """a round bar along points; r may be a list; flat squashes it"""
    pts = [Vector(p) for p in pts]; m = len(pts); rs = r if isinstance(r, (list, tuple)) else [r] * m
    bm = bmesh.new(); rings = []; up = None
    for i, p in enumerate(pts):
        a, b = pts[(i - 1) % m] if closed or i else p, pts[(i + 1) % m] if closed or i < m - 1 else p
        t = (b - a).normalized()
        if up is None: up = t.orthogonal().normalized()
        up = (up - t * up.dot(t)).normalized(); s = t.cross(up)
        rings.append([bm.verts.new(p + (up * math.cos(2 * math.pi * j / n) * flat + s * math.sin(2 * math.pi * j / n)) * rs[i]) for j in range(n)])
    for i in range(m if closed else m - 1):
        a, b = rings[i], rings[(i + 1) % m]
        for j in range(n): bm.faces.new([a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]])
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return put(bm, color, kind, at, rot, angle=50, **k)

def arc(c, r, a0, a1, n=12, plane='xz'):
    o = []
    for i in range(n + 1):
        a = rad(a0 + (a1 - a0) * i / n); u, v = math.cos(a) * r, math.sin(a) * r
        o.append((c[0] + u, c[1], c[2] + v) if plane == 'xz' else (c[0] + u, c[1] + v, c[2]) if plane == 'xy' else (c[0], c[1] + u, c[2] + v))
    return o

def slab(poly, h, color, kind='matte', at=(0, 0, 0), rot=(0, 0, 0), bev=.06, seg=2, **k):
    """a flat outline (x, y) pulled up by h"""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in poly])
    e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, h), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return put(_bev(bm, bev, seg), color, kind, at, rot, **k)

def text(s, size, color, at=(0, 0, 0), rot=(90, 0, 0), kind='matte', deep=.05, wide=None, font=None):
    """raised letters, centred on at, facing -y; wide: never wider than this"""
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = deep; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 3
    c.font = bpy.data.fonts.load(FONT, check_existing=True)
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(me); w = max(v.co.x for v in bm.verts) - min(v.co.x for v in bm.verts)
    return put(bm, color, kind, at, rot, min(1, wide / w) if wide else 1)
FONT = 'tools/sunny/blend/LilitaOne.ttf'

# --- what the game bumps into -------------------------------------------------------------------------------------------
def _c(bm, at, rot):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.transform(M(at, rot)); bmesh.ops.triangulate(bm, faces=bm.faces)
    cols.extend([[tuple(v.co) for v in f.verts] for f in bm.faces]); bm.free()
def cbox(w, d, h, at=(0, 0, 0), rot=(0, 0, 0), taper=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: t = taper if v.co.z > 0 else 1; v.co = Vector((v.co.x * w * t, v.co.y * d * t, (v.co.z + .5) * h))
    _c(bm, at, rot)
def ccyl(r, h, at=(0, 0, 0), rot=(0, 0, 0), r2=None, n=12):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h); bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts); _c(bm, at, rot)
def chull(pts, at=(0, 0, 0), rot=(0, 0, 0)):
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]; bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); _c(bm, at, rot)
def cring(r, h, t=.25, at=(0, 0, 0), rot=(0, 0, 0), n=12, r2=None):
    """an open wall round a circle"""
    q = (r2 or r) / r; w = 2 * r * math.tan(math.pi / n)
    for i in range(n):
        a = 2 * math.pi * i / n; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            s = q if v.co.z > 0 else 1; x, y = (r - t / 2) + v.co.x * t, v.co.y * w
            v.co = Vector(((x * math.cos(a) - y * math.sin(a)) * s, (x * math.sin(a) + y * math.cos(a)) * s, (v.co.z + .5) * h))
        _c(bm, at, rot)

# --- done with a prop ---------------------------------------------------------------------------------------------------
DIRS = [Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)) for i in range(28) for z in [(i + .5) / 28] for a in [i * 2.39996]]
def done(name, ground=True, ao=.75, reach=3.):
    global parts, cols
    P, N, C, K = [], [], [], []
    tv, tf = [], []
    for me, c, kind, angle, top in parts:
        me.shade_smooth(); me.set_sharp_from_angle(angle=rad(angle)); me.calc_loop_triangles()
        vs = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', vs); vs = vs.reshape(-1, 3)
        ns = np.array([tuple(n.vector) for n in me.corner_normals]); li = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', li)
        lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
        if kind != 'glass':
            o = len(tv); tv.extend(map(tuple, vs)); tf.extend([tuple(int(lv[a]) + o for a in t) for t in li.reshape(-1, 3)])
        p = vs[lv[li]]; col = np.tile(np.array(c), (len(p), 1))
        if top is not None:
            z = p[:, 2]; t = ((z - z.min()) / max(1e-6, z.max() - z.min()))[:, None]; col = col * (1 - t) + np.array(top) * t
        P.append(p); N.append(ns[li]); C.append(col); K.append(np.full(len(p), KINDS.index(kind)))
        bpy.data.meshes.remove(me)
    P, N, C, K = map(np.concatenate, (P, N, C, K))
    zlow = P[:, 2].min()
    if ground:
        o = len(tv); g = 60; tv += [(-g, -g, zlow - .01), (g, -g, zlow - .01), (g, g, zlow - .01), (-g, g, zlow - .01)]; tf.append((o, o + 1, o + 2)); tf.append((o, o + 2, o + 3))
    tree = BVHTree.FromPolygons(tv, tf); seen = {}
    size = float(np.ptp(P, axis=0).max()); far = min(reach, max(.15, size * .6)); lift = min(.02, size * .01)
    q = np.round(np.concatenate([P * 500, N * 8], axis=1)).astype(int)
    for i in range(len(P)):
        k = tuple(q[i])
        if k not in seen:
            n = Vector(N[i]).normalized() if N[i].any() else Vector((0, 0, 1)); m = n.to_track_quat('Z', 'Y').to_matrix(); s = Vector(P[i]) + n * lift; h = 0.
            for d in DIRS:
                r = tree.ray_cast(s, m @ d, far)
                if r[0] is not None: h += 1 - r[3] / far
            seen[k] = 1 - ao * min(1, h / len(DIRS) * 1.35)
        if K[i] != 4: C[i] *= seen[k]
    # one row a corner, the same rows once
    G = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    p, n = G(P), G(N); lo, hi = p.min(0), p.max(0); span = np.maximum(hi - lo, 1e-6)
    s = np.where(C <= .0031308, C * 12.92, 1.055 * np.clip(C, 0, 1) ** (1 / 2.4) - .055)
    rows = np.concatenate([np.round((p - lo) / span * 65535), np.round(np.clip(n, -1, 1) * 127) + 128, np.round(np.clip(s, 0, 1) * 255), K[:, None]], 1).astype(np.int64)
    order = np.argsort(np.repeat(K[::3], 3), kind='stable'); rows = rows[order]
    u, inv = np.unique(rows, axis=0, return_inverse=True); inv = inv.reshape(-1); kk = rows[:, 9]
    groups = [[KINDS[k], int(np.argmax(kk == k)), int((kk == k).sum())] for k in sorted(set(kk))]
    packed[name] = dict(lo=lo, hi=hi, u=u, inv=inv, groups=groups, col=[[round(c, 3) for v in t for c in (v[0], v[2], -v[1])] for t in cols])
    print('PROP', name, len(u), 'verts', len(inv) // 3, 'tris', len(cols), 'col')
    parts, cols = [], []

def save(path):
    head, blob = {}, bytearray()
    for name, d in packed.items():
        big = len(d['u']) > 65535; u = d['u']
        e = dict(lo=[round(float(x), 4) for x in d['lo']], hi=[round(float(x), 4) for x in d['hi']], nv=len(u), ni=len(d['inv']), big=big, groups=d['groups'], at=len(blob))
        blob += u[:, 0:3].astype('<u2').tobytes() + (b'\0\0' if len(u) % 2 else b'')
        blob += (d['inv'].astype('<u4') if big else d['inv'].astype('<u2')).tobytes()
        blob += u[:, 3:6].astype('u1').tobytes() + u[:, 6:9].astype('u1').tobytes()
        while len(blob) % 4: blob += b'\0'
        head[name] = e
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(path + '.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob)
    c = {k: [x for t in d['col'] for x in t] for k, d in packed.items() if d['col']}
    if c: json.dump(c, open(path + '.json', 'w'), separators=(',', ':'))
    print('SAVED', path, len(blob) // 1024, 'KB')
