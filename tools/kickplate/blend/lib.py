"""Modelling helpers for Kickplate's Blender scripts (blender -b -P x.py). The game's axes are used as they are: y up, metres.
Every part becomes one mesh in one packed file: position (16 bit in its box), normal, colour (with the dirt in its corners
and the wear on its edges worked out here), roughness and metalness, and which of the game's materials each piece wears."""
import bpy, bmesh, json, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

LITE = '--lite' in sys.argv   # for machines like Chromebooks: the same things in fewer pieces

def lin(h):
    h = h.lstrip('#')
    return tuple((lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))

class Mat:
    def __init__(s, color, rough=.6, metal=0., key='arm', wear=0., grime=.6, bare=None):
        s.color, s.rough, s.metal, s.key, s.wear, s.grime = lin(color), rough, metal, key, wear, grime
        s.bare = lin(bare) if bare else tuple(min(1, c * 2.6 + .05) for c in s.color)

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def new(name, bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o['b'] = 0.
    return o

def raw(verts, faces):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    return new('raw', bm)

def smooth_pts(pts, n=48):
    """a closed Catmull-Rom curve through the points"""
    out, k = [], len(pts)
    per = max(2, n // k)
    for i in range(k):
        p0, p1, p2, p3 = (Vector((*pts[(i + j - 1) % k], 0)) for j in range(4))
        for s in range(per):
            t = s / per
            q = .5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
            out.append((q.x, q.y))
    return out

def rrect(w, h, r, cx=0, cy=0, n=4):
    out = []
    for qx, qy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n + 1):
            t = math.radians(a + 90 * k / n)
            out.append((cx + qx * (w / 2 - r) + math.cos(t) * r, cy + qy * (h / 2 - r) + math.sin(t) * r))
    return out

def prism(pts, d, axis='x', at=0., taper=None):
    """an outline pushed out along an axis. x: points are (z, y); y: (x, z); z: (x, y). d: its thickness, centred on `at`"""
    put = {'x': lambda a, b, c: (c, b, a), 'y': lambda a, b, c: (a, c, b), 'z': lambda a, b, c: (a, b, c)}[axis]
    n = len(pts)
    k = taper or 1
    cx, cy = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
    v = [put(a, b, at - d / 2) for a, b in pts] + [put(cx + (a - cx) * k, cy + (b - cy) * k, at + d / 2) for a, b in pts]
    return raw(v, [list(range(n)), list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)])

def box(size, at=(0, 0, 0), rot=None):
    x, y, z = (s / 2 for s in size)
    o = raw([(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)])
    return move(o, at, rot)

def bar(a, b):
    return box([b[i] - a[i] for i in range(3)], [(b[i] + a[i]) / 2 for i in range(3)])

def move(o, at=(0, 0, 0), rot=None):
    m = Matrix.Translation(at)
    if rot:
        for ax, d in zip('XYZ', rot):
            if d: m = m @ Matrix.Rotation(math.radians(d), 4, ax)
    o.data.transform(m)
    return o

def scale(o, k):
    o.data.transform(Matrix.Diagonal((*k, 1)))
    if k[0] * k[1] * k[2] < 0: o.data.flip_normals()
    return o

def copy(o):
    c = o.copy(); c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    return c

def lathe(prof, axis='z', at=(0, 0, 0), seg=28, ring=False):
    """a profile of (radius, along) turned about an axis. ring: it comes back to where it began (a shade, open at both ends)"""
    put = {'z': lambda x, y, l: (x, y, l), 'y': lambda x, y, l: (x, l, y), 'x': lambda x, y, l: (l, x, y)}[axis]
    if LITE and PLAIN: seg = max(6, seg * 2 // 5)
    v, f = [], []
    n = len(prof)
    for r, l in prof:
        for s in range(seg):
            a = 2 * math.pi * (s + .5) / seg
            v.append(put(r * math.cos(a), r * math.sin(a), l))
    for i in range(n - 1):
        for s in range(seg):
            t = (s + 1) % seg
            f.append((i * seg + s, i * seg + t, (i + 1) * seg + t, (i + 1) * seg + s))
    f += [((n - 1) * seg + s, (n - 1) * seg + (s + 1) % seg, (s + 1) % seg, s) for s in range(seg)] if ring else [list(range(seg)), list(range((n - 1) * seg, n * seg))]
    return move(raw(v, f), at)

def cyl(r, l, axis='z', at=(0, 0, 0), seg=24, r2=None):
    return lathe([(r, -l / 2), (r if r2 is None else r2, l / 2)], axis, at, seg)

def ball(r, at=(0, 0, 0), seg=20, k=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg * 2 // 3), radius=r)
    return move(scale(new('ball', bm), k), at)

def tube(pts, r, seg=10, closed=False, bend=5):
    """a round bar through points, its corners eased"""
    P = [Vector(p) for p in pts]
    if bend > 1 and len(P) > 2:
        Q = []
        n = len(P)
        for i in range(n if closed else n - 1):
            p0, p1, p2, p3 = (P[(i + j - 1) % n] if closed else P[min(n - 1, max(0, i + j - 1))] for j in range(4))
            for s in range(bend):
                t = s / bend
                Q.append(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        if not closed: Q.append(P[-1])
        P = Q
    v, f, n = [], [], len(P)
    up = Vector((0, 0, 1))
    for i, p in enumerate(P):
        d = (P[(i + 1) % n if closed else min(n - 1, i + 1)] - P[(i - 1) % n if closed else max(0, i - 1)]).normalized()
        if abs(d.dot(up)) > .95: up = Vector((1, 0, 0)) if abs(d.x) < .9 else Vector((0, 1, 0))
        a = d.cross(up).normalized(); b = a.cross(d).normalized(); up = b
        for s in range(seg):
            t = 2 * math.pi * s / seg
            v.append(p + a * math.cos(t) * r + b * math.sin(t) * r)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for s in range(seg):
            f.append((i * seg + s, i * seg + (s + 1) % seg, j * seg + (s + 1) % seg, j * seg + s))
    if not closed: f += [list(range(seg)), list(range((n - 1) * seg, n * seg))]
    return raw(v, f)

def join(*os):
    bm = bmesh.new()
    for o in os:
        bm.from_mesh(o.data)
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new('join'); bm.to_mesh(me); bm.free()
    r = bpy.data.objects.new('join', me)
    bpy.context.scene.collection.objects.link(r)
    r['b'] = 0.
    return r

def bake(o):
    """the modifiers made real"""
    if not o.users_collection: bpy.context.scene.collection.objects.link(o)
    d = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(d))
    o.modifiers.clear()
    o.data = me
    return o

PLAIN = False   # (props.py turns this on for a light build; the guns keep their roundness)
def thin(o, over=160, k=.35):
    """fewer triangles in anything that has many"""
    if LITE and PLAIN and len(o.data.vertices) > over: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = max(k, over / len(o.data.vertices)); bake(o)
    return o

def aside(o):
    """a finished piece leaves the scene: every bevel sets the whole scene up again, so a full one takes for ever"""
    for c in list(o.users_collection): c.objects.unlink(o)
    return o

def sound(me):
    """is it shut, and does every face come apart into triangles that cover it exactly?"""
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    shut = all(len(e.link_faces) == 2 for e in bm.edges); a = sum(f.calc_area() for f in bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='EAR_CLIP'); b = sum(f.calc_area() for f in bm.faces); bm.free()
    return shut and abs(a - b) < a * .0015 + 1e-8

_r = random.Random(3)
def cut(o, *cs):
    """take shapes out of it, one after another; a cut that does not come out clean is made again a hair to one side"""
    for c in cs:
        was = o.data.copy(); ok = sound(was)
        for go in range(7):
            m = o.modifiers.new('cut', 'BOOLEAN'); m.operation, m.solver, m.object = 'DIFFERENCE', 'EXACT', c
            bake(o)
            if not ok or sound(o.data): break
            o.data = was.copy(); c.data.transform(Matrix.Translation([_r.uniform(-1, 1) * 6e-5 * (go + 1) for _ in range(3)]) @ Matrix.Rotation(_r.uniform(-1, 1) * .0015 * (go + 1), 4, 'Z'))
        bpy.data.objects.remove(c)
    return o

def add(o, *cs):
    for c in cs:
        m = o.modifiers.new('add', 'BOOLEAN')
        m.operation, m.solver, m.object = 'UNION', 'EXACT', c
    bake(o)
    for c in cs: bpy.data.objects.remove(c)
    return o

def bevel(o, w, seg=2, ang=32):
    if LITE: return o   # (guns in other people's hands: the same shapes with plain edges)
    was, ok = o.data.copy(), sound(o.data)
    for k in (1, .7, .5, .34, .2, .12, .06):   # (as wide as it can be without folding over itself)
        m = o.modifiers.new('bevel', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit, m.use_clamp_overlap = w * k, seg, 'ANGLE', math.radians(ang), False
        bake(o)
        if not ok or sound(o.data): return o
        o.data = was.copy()
    return o

def fuse(os, voxel, it=8, fac=.5, tris=None):
    """many shapes made one skin, as in clay"""
    o = join(*os)
    m = o.modifiers.new('r', 'REMESH'); m.mode, m.voxel_size = 'VOXEL', voxel
    m = o.modifiers.new('s', 'SMOOTH'); m.iterations, m.factor = it, fac
    bake(o)
    if tris:
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if n > tris:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n
            bake(o)
    return o

def capsule(a, b, r1, r2, seg=14):
    A, B = Vector(a), Vector(b)
    bm = bmesh.new()
    for c, r in ((A, r1), (B, r2)): bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg * 2 // 3, radius=r, matrix=Matrix.Translation(c))
    h = bmesh.ops.convex_hull(bm, input=bm.verts[:])
    bmesh.ops.delete(bm, geom=[g for g in set(h['geom_interior'] + h['geom_unused']) if isinstance(g, bmesh.types.BMVert) and g.is_valid], context='VERTS')
    return new('capsule', bm)

class Part:
    def __init__(s, name): s.name, s.items = name, []
    def put(s, o, m, bev=0., seg=2, tint=None, soft=False):
        if bev: bevel(o, bev, seg)
        s.items.append((o, m, tint, soft)); return o

def pack(parts, path, ao_reach=.05, rays=40, keys=False, split=40):
    """work out the shading and write the file. split: an edge sharper than this (degrees) stays an edge"""
    out, info, at, total = [], {}, 0, 0
    def put(a):
        nonlocal at
        b = a.tobytes(); pad = (4 - at % 4) % 4
        out.append(b'\0' * pad + b); o = at + pad; at = o + len(b); return o
    rnd = random.Random(7)
    sph = []
    for k in range(rays):
        y = 1 - (k + .5) / rays; r = math.sqrt(1 - y * y); a = k * 2.39996; sph.append((r * math.cos(a), r * math.sin(a), y))
    for part in parts:
        P, N, C, R, groups = [], [], [], [], {}
        # everything together, for what shades what
        av, af = [], []
        for o, *_ in part.items + [(q, 0) for q in getattr(part, 'near', [])]:
            b = len(av); av += [v.co.copy() for v in o.data.vertices]; af += [[b + i for i in p.vertices] for p in o.data.polygons]
        tree = BVHTree.FromPolygons(av, af)
        for o, m, tint, soft in part.items:
            me = o.data
            bm = bmesh.new(); bm.from_mesh(me)
            if LITE and part.name == 'terrace': bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -.5 or f.normal.dot(Vector((f.calc_center_median().x - 11, 0, f.calc_center_median().z - 7.5)).normalized()) > .75], context='FACES')   # (their backs: nobody goes round there)
            if not bm.faces: bm.free(); continue
            if not soft: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            whole = sum(f.calc_area() for f in bm.faces)
            bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='EAR_CLIP')
            # a shape that is not shut, or that lost some of itself on the way, shows as a hole in the game
            torn = sum(1 for e in bm.edges if len(e.link_faces) != 2)
            if not soft and torn and m.key != 'leaf' and part.name != 'terrace': print(f'HOLE {part.name}: {torn} open edges round {[round(v, 3) for v in bm.verts[0].co] if hasattr(bm.verts, "ensure_lookup_table") and not bm.verts.ensure_lookup_table() else ""}')
            if abs(sum(f.calc_area() for f in bm.faces) - whole) > whole * .004 + 1e-7: print(f'LOST {part.name}: {whole:.6f} became {sum(f.calc_area() for f in bm.faces):.6f}')
            if not soft: bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(split)])
            bm.normal_update()
            base = len(P)
            for i, v in enumerate(bm.verts):
                v.index = i
                n = Vector()
                for f in v.link_faces: n += f.normal * f.calc_area()   # flat faces keep their own way, their bevels follow them
                n = n.normalized() if n.length > 0 else v.normal
                p = v.co
                t = n.orthogonal().normalized(); b = n.cross(t); j = rnd.random() * 6.283; cj, sj = math.cos(j), math.sin(j); hit = 0.
                for x, y, z in sph:
                    d = t * (x * cj - y * sj) + b * (x * sj + y * cj) + n * z
                    h = tree.ray_cast(p + n * ao_reach * .02, d, ao_reach)
                    if h[0] is not None: hit += 1 - h[3] / ao_reach
                ao = 1 - min(1, hit / rays * 1.5)
                conv = sum(max(0, -(e.other_vert(v).co - p).normalized().dot(n)) for e in v.link_edges) / max(1, len(v.link_edges))
                big = noise.noise(p * 23) * .5 + noise.noise(p * 90) * .5
                wear = max(0, min(1, (conv * 5 - .55 + big * .9))) * m.wear
                c = tint(p) if tint else m.color
                g = 1 - (1 - ao) * m.grime
                v_ = 1 + big * .1
                P.append(tuple(p)); N.append(tuple(n)); C.append([min(1, max(0, (c[k] * (1 - wear) + m.bare[k] * wear) * g * v_)) for k in range(3)])
                R.append(m.mix(p) if hasattr(m, 'mix') else (min(1, m.rough + (1 - ao) * .2 - wear * .1), m.metal))
            groups.setdefault(m.key, []).extend(base + l.vert.index for f in bm.faces for l in f.loops)
            bm.free()
        P, N, C, R = (np.array(a, float) for a in (P, N, C, R))
        lo, hi = P.min(0), P.max(0); n = len(P)
        p16 = np.zeros((n, 4), np.uint16); p16[:, :3] = np.round((P - lo) / np.maximum(hi - lo, 1e-9) * 65535)
        n8 = np.zeros((n, 4), np.int8); n8[:, :3] = np.round(N * 127)
        c8 = np.full((n, 4), 255, np.uint8); c8[:, :3] = np.round(np.sqrt(C) * 255)
        r8 = np.zeros((n, 4), np.uint8); r8[:, :2] = np.round(np.clip(R, 0, 1) * 255)
        idx, gs = [], []
        for k, i in groups.items(): gs.append([k, len(idx), len(i)]); idx += i
        ix = np.array(idx, np.uint32 if n > 65535 else np.uint16)
        info[part.name] = dict(n=n, i=len(idx), wide=n > 65535, lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), p=put(p16), nor=put(n8), c=put(c8), r=put(r8), idx=put(ix), **({'g': gs} if keys else {}), **({'at': part.at} if getattr(part, 'at', None) else {}))
        total += len(idx) // 3
        print(f'PART {part.name:16} {len(idx) // 3:6} triangles  {lo.round(3).tolist()} to {hi.round(3).tolist()}')
    import gzip
    z = gzip.compress(b''.join(out), 9, mtime=0); open(path + '.binz', 'wb').write(z)   # (its own ending, so no server unpacks it on the way)
    open(path + '.json', 'w').write(json.dumps(info, separators=(',', ':')))
    print(f'PACKED {total} triangles, {at / 1024:.0f} KB, {len(z) / 1024:.0f} KB to send')

def sheet(parts, path, view=(-1, .45, .7), cols=3, cell=(640, 400), away=None):
    """a rendered picture of every part, side by side, to look at"""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
        for d in pr.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception: pass
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .78, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    ms = {}
    for part in parts:
        for o, m, tint, soft in part.items:
            if not o.users_collection: sc.collection.objects.link(o)
            if id(m) not in ms:
                q = bpy.data.materials.new('m'); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']
                b.inputs['Base Color'].default_value = (*m.color, 1); b.inputs['Roughness'].default_value = m.rough; b.inputs['Metallic'].default_value = m.metal; ms[id(m)] = q
            o.data.materials.clear(); o.data.materials.append(ms[id(m)])
            for p in o.data.polygons: p.use_smooth = soft
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.2; sun.data.angle = .2; sc.collection.objects.link(sun)
    sun.rotation_mode = 'QUATERNION'; sun.rotation_quaternion = Vector((-.5, .9, .35)).to_track_quat('Z', 'Y')
    sc.render.resolution_x, sc.render.resolution_y = cell
    files = []
    for part in parts:
        for q in parts:
            for o, *_ in q.items: o.hide_render = q is not part
        v = [Vector(c) for o, *_ in part.items for c in o.bound_box]
        lo, hi = Vector([min(a[k] for a in v) for k in range(3)]), Vector([max(a[k] for a in v) for k in range(3)])
        c, r, d = (lo + hi) / 2, (hi - lo).length / 2, Vector(view).normalized()
        z = d; x = Vector((0, 1, 0)).cross(z).normalized(); y = z.cross(x)
        cam.matrix_world = Matrix.Translation(c + d * r * 4.2) @ Matrix((x, y, z)).transposed().to_4x4()
        cam.data.lens = 62; cam.data.clip_start = .001
        f = f'{path}_{part.name}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); files.append(f)
    print('SHEET ' + ' '.join(files))
