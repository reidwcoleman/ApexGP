# Saltwater asset toolkit (Blender 5.x).
# A MeshBuilder collects quads/polys with a material slot, then becomes one object whose UVs are
# projected in metres (each material tiles at its own size). Glass gets per-pane 0..1 UVs (the
# game's window shader uses them). bake_ao() unwraps a second UV set and bakes Cycles AO into it,
# wired into the glTF occlusion slot. Textures are Poly Haven CC0 scans in ~/Saltwater-src/tex.
import os, math, random
import bpy, bmesh
from mathutils import Vector, Matrix

SRC = os.path.expanduser('~/Saltwater-src')
TEX = os.path.join(SRC, 'tex')
V = Vector
# low-detail builds (far LODs): no frames, sills, railings, small text, small tubes
LOD = False


def reset():
    _img_cache.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


# --------------------------------------------------------------------------------- materials
# name -> (texture set, tile size in metres, tint, roughness scale, metallic)
MAT_SPECS = {
    'plaster': ('stucco', 3.5, (1, 1, 1), 1.0, 0.0),
    'plaster2': ('stucco', 3.0, (1, 1, 1), 1.0, 0.0),
    'accent': ('stucco', 2.5, (1, 1, 1), 0.9, 0.0),
    'trim': ('beige_wall_001', 2.0, (1, 1, 1), 0.9, 0.0),
    'concrete': ('concrete_wall_008', 3.0, (1, 1, 1), 1.0, 0.0),
    'slab': ('concrete_floor_01', 3.0, (1, 1, 1), 1.0, 0.0),
    'cladding': ('rectangular_facade_tiles', 3.0, (1, 1, 1), 0.8, 0.0),
    'coral': ('coral_stone_wall', 2.5, (1, 1, 1), 1.0, 0.0),
    'brick': ('red_brick_03', 2.0, (1, 1, 1), 1.0, 0.0),
    'terrazzo': ('marble_tiles', 2.0, (1, 1, 1), 0.6, 0.0),
    'roof': ('gravel_concrete_03', 4.0, (1, 1, 1), 1.0, 0.0),
    'asphalt': ('asphalt_02', 6.0, (1, 1, 1), 1.0, 0.0),
    'sidewalk': ('concrete_pavement', 2.4, (1, 1, 1), 1.0, 0.0),
    'rooftile': ('clay_roof_tiles_02', 4.6, (1, 1, 1), 1.0, 0.0),
    'corrugated': ('corrugated_iron', 2.0, (1, 1, 1), 0.8, 0.6),
    'shutter': ('painted_metal_shutter', 2.0, (1, 1, 1), 0.8, 0.3),
    'wood': ('brown_planks_05', 2.0, (1, 1, 1), 1.0, 0.0),
    'rust': ('rusty_metal', 2.0, (1, 1, 1), 1.0, 0.5),
    'pavers': ('concrete_pavers_02', 3.0, (1, 1, 1), 1.0, 0.0),
    # untextured
    'frame': (None, 1, (0.86, 0.86, 0.84), 0.35, 0.6),
    'darkframe': (None, 1, (0.06, 0.065, 0.07), 0.4, 0.7),
    'metal': (None, 1, (0.55, 0.56, 0.58), 0.35, 1.0),
    'glass': (None, 1, (0.04, 0.06, 0.07), 0.05, 0.0),
    'spandrel': (None, 1, (0.05, 0.075, 0.09), 0.05, 0.0),
    'neon': (None, 1, (1.0, 0.2, 0.6), 0.5, 0.0),
    'neon2': (None, 1, (0.2, 0.9, 1.0), 0.5, 0.0),
    'canvas': (None, 1, (0.9, 0.9, 0.9), 0.9, 0.0),
    'black': (None, 1, (0.02, 0.02, 0.02), 0.8, 0.0),
    'sign': (None, 1, (0.95, 0.93, 0.88), 0.5, 0.0),
}
_img_cache = {}
NORMAL_STRENGTH = {'stucco': 0.45, 'concrete_wall_008': 0.6, 'gravel_concrete_03': 0.8}


def img(path, data=False):
    if path in _img_cache:
        return _img_cache[path]
    im = bpy.data.images.load(path, check_existing=True)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    _img_cache[path] = im
    return im


def material(key, name=None, tint=None):
    """a PBR material. key is in MAT_SPECS; tint multiplies base colour (exported as the factor)."""
    tex, tile, col, rmul, metal = MAT_SPECS[key]
    name = name or key
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m['tile'] = tile
    m['key'] = key
    if tint:
        m['tintv'] = list(tint)
    elif tex and tuple(col) != (1, 1, 1):
        # a textured material's own colour multiplies its scan (exported as the tint)
        m['tintv'] = list(col)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    c = tint or col
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = min(1, rmul if tex is None else 0.8)
    if key == 'glass':
        b.inputs['Roughness'].default_value = 0.04
        b.inputs['IOR'].default_value = 1.5
    if key.startswith('neon'):
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = 6.0
    if tex:
        uv = nt.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'UVMap'
        d = nt.nodes.new('ShaderNodeTexImage')
        d.image = img(os.path.join(TEX, tex, 'diff.jpg'))
        nt.links.new(uv.outputs['UV'], d.inputs['Vector'])
        mtint = tint or (tuple(col) if tuple(col) != (1, 1, 1) else None)
        if mtint:
            tint = mtint
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1.0
            nt.links.new(d.outputs['Color'], mix.inputs['A'])
            mix.inputs['B'].default_value = (*tint, 1)
            nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
        else:
            nt.links.new(d.outputs['Color'], b.inputs['Base Color'])
        r = nt.nodes.new('ShaderNodeTexImage')
        r.image = img(os.path.join(TEX, tex, 'rough.jpg'), True)
        nt.links.new(uv.outputs['UV'], r.inputs['Vector'])
        nt.links.new(r.outputs['Color'], b.inputs['Roughness'])
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = img(os.path.join(TEX, tex, 'nor.jpg'), True)
        nt.links.new(uv.outputs['UV'], n.inputs['Vector'])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.uv_map = 'UVMap'
        nm.inputs['Strength'].default_value = NORMAL_STRENGTH.get(tex, 1.0)
        nt.links.new(n.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


# --------------------------------------------------------------------------------- mesh builder
class MB:
    """collects polygons; faces carry a material key and optionally explicit UVs"""

    def __init__(self):
        self.verts = []
        self.faces = []  # (indices, matkey, uvs or None, smooth)

    def poly(self, pts, mat, uvs=None, smooth=False):
        base = len(self.verts)
        self.verts.extend(V(p) for p in pts)
        self.faces.append((list(range(base, base + len(pts))), mat, uvs, smooth))

    def quad(self, a, b, c, d, mat, uvs=None, smooth=False, nrm=None):
        """nrm: the side the face must face (the winding is flipped to match)"""
        if nrm is not None:
            a, b, c, d = V(a), V(b), V(c), V(d)
            if (b - a).cross(c - a).dot(V(nrm)) < 0:
                a, b, c, d = d, c, b, a
                if uvs:
                    uvs = list(reversed(uvs))
        self.poly([a, b, c, d], mat, uvs, smooth)

    def box(self, c, s, mat, rot=0.0, top=True, bottom=False):
        """axis box at centre c, size s (x,y,z), rotated rot about z"""
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        R = Matrix.Rotation(rot, 3, 'Z')
        cc = V(c)
        P = lambda x, y, z: cc + R @ V((x, y, z))
        p = [P(x, y, z) for z in (-hz, hz) for y in (-hy, hy) for x in (-hx, hx)]
        # p index: z0: 0(-x-y) 1(+x-y) 2(-x+y) 3(+x+y); z1: 4..7
        F = lambda *ix: self.quad(*[p[i] for i in ix], mat, nrm=(sum((p[i] for i in ix), V()) / 4) - cc)
        F(0, 1, 5, 4)
        F(1, 3, 7, 5)
        F(3, 2, 6, 7)
        F(2, 0, 4, 6)
        if top:
            F(4, 5, 7, 6)
        if bottom:
            F(0, 2, 3, 1)

    def boxp(self, x0, y0, z0, x1, y1, z1, mat, top=True, bottom=False):
        self.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), mat, 0, top, bottom)

    def cyl(self, c, r, h, mat, n=16, top=True, smooth=True, r2=None):
        if LOD:
            if r < 0.06:
                return
            n = max(6, n // 2)
        r2 = r if r2 is None else r2
        cx, cy, cz = c
        ring0 = [V((cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n), cz)) for i in range(n)]
        ring1 = [V((cx + r2 * math.cos(2 * math.pi * i / n), cy + r2 * math.sin(2 * math.pi * i / n), cz + h)) for i in range(n)]
        for i in range(n):
            j = (i + 1) % n
            mid = (ring0[i] + ring0[j]) / 2
            self.quad(ring0[i], ring0[j], ring1[j], ring1[i], mat, smooth=smooth, nrm=V((mid.x - cx, mid.y - cy, 0)))
        if top:
            self.poly(ring1, mat)

    def tube(self, pts, r, mat, n=8, smooth=True, caps=True):
        """a round tube along a polyline"""
        if LOD and r < 0.07:
            return
        if LOD:
            n = max(4, n // 2)
        rings = []
        for i, p in enumerate(pts):
            p = V(p)
            t = (V(pts[min(i + 1, len(pts) - 1)]) - V(pts[max(i - 1, 0)])).normalized()
            a = V((0, 0, 1)) if abs(t.z) < 0.9 else V((1, 0, 0))
            u = t.cross(a).normalized()
            w = t.cross(u).normalized()
            rings.append([p + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * r for k in range(n)])
        for i in range(len(rings) - 1):
            for k in range(n):
                l = (k + 1) % n
                ctr = V(pts[i])
                self.quad(rings[i][k], rings[i][l], rings[i + 1][l], rings[i + 1][k], mat, smooth=smooth, nrm=rings[i][k] + rings[i][l] - ctr * 2)
        if caps:
            self.poly(list(reversed(rings[0])), mat)
            self.poly(rings[-1], mat)

    def extend(self, other, M=None):
        base = len(self.verts)
        for v in other.verts:
            self.verts.append((M @ v) if M else v.copy())
        for idx, mat, uvs, sm in other.faces:
            self.faces.append(([i + base for i in idx], mat, uvs, sm))

    def build(self, name, mats, coll=None):
        """mats: matkey -> bpy material. Returns the object (UVMap in metres / tile)."""
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        bv = [bm.verts.new(v) for v in self.verts]
        bm.verts.ensure_lookup_table()
        keys = []
        for k in [f[1] for f in self.faces]:
            if k not in keys:
                keys.append(k)
        uvl = bm.loops.layers.uv.new('UVMap')
        for idx, mat, uvs, sm in self.faces:
            try:
                f = bm.faces.new([bv[i] for i in idx])
            except ValueError:
                continue
            f.material_index = keys.index(mat)
            f.smooth = sm
            if uvs:
                for l, uv in zip(f.loops, uvs):
                    l[uvl].uv = uv
            else:
                tile = mats[mat].get('tile', 1.0)
                n = f.normal
                ax = max(range(3), key=lambda i: abs(n[i]))
                # a sloped face (a roof): u along its eave, v up the slope, so courses run level
                slope = ax == 2 and abs(n.z) < 0.97
                if slope:
                    hz = V((n.x, n.y, 0)).normalized()
                    ev = V((-hz.y, hz.x, 0))
                    sv = n.cross(ev).normalized()
                for l in f.loops:
                    co = l.vert.co
                    if slope:
                        u, v = co.dot(ev), co.dot(sv)
                    elif ax == 2:
                        u, v = co.x, co.y
                    elif ax == 0:
                        u, v = co.y * (1 if n.x > 0 else -1), co.z
                    else:
                        u, v = co.x * (-1 if n.y > 0 else 1), co.z
                    l[uvl].uv = (u / tile, v / tile)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
        bm.to_mesh(me)
        bm.free()
        for k in keys:
            me.materials.append(mats[k])
        o = bpy.data.objects.new(name, me)
        (coll or bpy.context.scene.collection).objects.link(o)
        return o


# --------------------------------------------------------------------------------- facades
def wall_with_openings(mb, p0, u, W, H, openings, mat, depth=0.2, reveal=None, n=None):
    """a flat wall from p0 along u (unit, horizontal) width W, height H (z up); openings are
    (x0, z0, x1, z1) rectangles in wall coords; each gets reveal faces `depth` deep. Returns the
    inner rectangles' corner points (for glass/frames) as list of (o, u, n) helpers."""
    p0, u = V(p0), V(u).normalized()
    up = V((0, 0, 1))
    n = n or u.cross(up)  # outward normal: u runs to the viewer's right, z up
    n = V(n).normalized()
    xs = sorted({0.0, W, *[o[0] for o in openings], *[o[2] for o in openings]})
    zs = sorted({0.0, H, *[o[1] for o in openings], *[o[3] for o in openings]})
    P = lambda x, z, d=0.0: p0 + u * x + up * z - n * d
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(o[0] < cx < o[2] and o[1] < cz < o[3] for o in openings):
                continue
            mb.quad(P(xs[i], zs[j]), P(xs[i + 1], zs[j]), P(xs[i + 1], zs[j + 1]), P(xs[i], zs[j + 1]), mat, nrm=n)
    rm = reveal or mat
    for (x0, z0, x1, z1) in openings:
        d = depth
        mb.quad(P(x0, z0), P(x0, z0, d), P(x1, z0, d), P(x1, z0), rm, nrm=up)  # sill reveal
        mb.quad(P(x1, z1), P(x1, z1, d), P(x0, z1, d), P(x0, z1), rm, nrm=-up)  # head
        mb.quad(P(x0, z1), P(x0, z1, d), P(x0, z0, d), P(x0, z0), rm, nrm=u)
        mb.quad(P(x1, z0), P(x1, z0, d), P(x1, z1, d), P(x1, z1), rm, nrm=-u)
    P.n, P.u = n, u
    return P


def window(mb, P, x0, z0, x1, z1, depth, frame='frame', cols=2, rows=1, sill='trim', fw=0.05, glass='glass'):
    """glass pane with mullions at `depth` inside an opening, plus a projecting sill"""
    d = depth
    gw = 0.03
    if LOD:
        n = P.n
        mb.quad(P(x0, z0, d), P(x1, z0, d), P(x1, z1, d), P(x0, z1, d), glass, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], nrm=n)
        return
    # glass (per-pane UVs 0..1 over the whole opening)
    n, u, up = P.n, P.u, V((0, 0, 1))
    mb.quad(P(x0, z0, d), P(x1, z0, d), P(x1, z1, d), P(x0, z1, d), glass, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], nrm=n)
    # frame: outer ring + mullions (thin boxes as quads facing out, plus their sides)
    def bar(a0, b0, a1, b1):
        f0, f1 = d - gw, d
        c = [P(a0, b0, f0), P(a1, b0, f0), P(a1, b1, f0), P(a0, b1, f0)]
        mb.quad(*c, frame, nrm=n)
        mb.quad(P(a0, b0, f0), P(a0, b0, f1), P(a1, b0, f1), P(a1, b0, f0), frame, nrm=-up)
        mb.quad(P(a1, b1, f0), P(a1, b1, f1), P(a0, b1, f1), P(a0, b1, f0), frame, nrm=up)
        mb.quad(P(a0, b1, f0), P(a0, b1, f1), P(a0, b0, f1), P(a0, b0, f0), frame, nrm=-u)
        mb.quad(P(a1, b0, f0), P(a1, b0, f1), P(a1, b1, f1), P(a1, b1, f0), frame, nrm=u)
    bar(x0, z0, x1, z0 + fw)
    bar(x0, z1 - fw, x1, z1)
    bar(x0, z0, x0 + fw, z1)
    bar(x1 - fw, z0, x1, z1)
    for c in range(1, cols):
        x = x0 + (x1 - x0) * c / cols
        bar(x - fw / 2, z0, x + fw / 2, z1)
    for r in range(1, rows):
        z = z0 + (z1 - z0) * r / rows
        bar(x0, z - fw / 2, x1, z + fw / 2)
    if sill:
        # projecting sill under the opening
        so = 0.07
        s0, s1 = P(x0 - 0.06, z0 - 0.06, -so), P(x1 + 0.06, z0 - 0.06, -so)
        s2, s3 = P(x1 + 0.06, z0, -so), P(x0 - 0.06, z0, -so)
        b0, b1 = P(x0 - 0.06, z0 - 0.06, 0), P(x1 + 0.06, z0 - 0.06, 0)
        b2, b3 = P(x1 + 0.06, z0, 0), P(x0 - 0.06, z0, 0)
        mb.quad(s0, s1, s2, s3, sill, nrm=n)
        mb.quad(s3, s2, b2, b3, sill, nrm=up)
        mb.quad(b0, b1, s1, s0, sill, nrm=-up)
        mb.quad(s0, s3, b3, b0, sill, nrm=-u)
        mb.quad(s1, b1, b2, s2, sill, nrm=u)


def slab_out(mb, P, x0, x1, z, thick, out, mat, back=0.0):
    """a horizontal slab projecting `out` from the wall (eyebrow / ledge / balcony floor)"""
    a, b = P(x0, z, -out), P(x1, z, -out)
    c, d = P(x1, z, back), P(x0, z, back)
    a2, b2 = P(x0, z + thick, -out), P(x1, z + thick, -out)
    c2, d2 = P(x1, z + thick, back), P(x0, z + thick, back)
    n, u, up = P.n, P.u, V((0, 0, 1))
    mb.quad(a2, b2, c2, d2, mat, nrm=up)  # top
    mb.quad(d, c, b, a, mat, nrm=-up)  # underside
    mb.quad(a, b, b2, a2, mat, nrm=n)  # front
    mb.quad(d, a, a2, d2, mat, nrm=-u)
    mb.quad(b, c, c2, b2, mat, nrm=u)


def fin_out(mb, P, x, z0, z1, out, thick, mat):
    """a vertical fin projecting from the wall"""
    a, b = P(x - thick / 2, z0, -out), P(x + thick / 2, z0, -out)
    c, d = P(x + thick / 2, z0, 0), P(x - thick / 2, z0, 0)
    a2, b2 = P(x - thick / 2, z1, -out), P(x + thick / 2, z1, -out)
    c2, d2 = P(x + thick / 2, z1, 0), P(x - thick / 2, z1, 0)
    n, u, up = P.n, P.u, V((0, 0, 1))
    mb.quad(a, b, b2, a2, mat, nrm=n)
    mb.quad(d, a, a2, d2, mat, nrm=-u)
    mb.quad(b, c, c2, b2, mat, nrm=u)
    mb.quad(a2, b2, c2, d2, mat, nrm=up)
    mb.quad(d, c, b, a, mat, nrm=-up)


def railing(mb, pts, h, mat='metal', post=1.2, r=0.025):
    """a tube railing along a polyline at height h with posts"""
    if LOD:
        return
    pts = [V(p) for p in pts]
    mb.tube([p + V((0, 0, h)) for p in pts], r, mat, n=6, caps=False)
    mb.tube([p + V((0, 0, h * 0.5)) for p in pts], r * 0.6, mat, n=5, caps=False)
    for a, b in zip(pts, pts[1:]):
        L = (b - a).length
        k = max(1, round(L / post))
        for i in range(k + (1 if b is pts[-1] else 0)):
            p = a + (b - a) * (i / k)
            mb.tube([p, p + V((0, 0, h))], r * 0.7, mat, n=5, caps=False)


# --------------------------------------------------------------------------------- text
def text_mesh(mb, s, origin, u, size, mat, depth=0.08, font=None, align='CENTER'):
    """extruded text placed on a wall: origin is the baseline centre, u the text direction
    (horizontal), facing out (u x z). Uses Blender's text object converted to mesh."""
    if LOD and size < 0.9:
        return
    cu = bpy.data.curves.new('t', 'FONT')
    cu.resolution_u = 1 if LOD else 3
    cu.body = s
    cu.size = size
    cu.extrude = depth / 2
    cu.align_x = align
    if font:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    u = V(u).normalized()
    up = V((0, 0, 1))
    # basis: text x -> u, text y -> up, text z -> outward (u x up)
    out = u.cross(up)
    M = Matrix(((u.x, up.x, out.x, 0), (u.y, up.y, out.y, 0), (u.z, up.z, out.z, 0), (0, 0, 0, 1)))
    M = Matrix.Translation(V(origin) + out * (depth / 2)) @ M
    base = len(mb.verts)
    for v in me.vertices:
        mb.verts.append(M @ v.co)
    for p in me.polygons:
        mb.faces.append(([base + i for i in p.vertices], mat, None, False))
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)


# --------------------------------------------------------------------------------- bake + export
def gltf_output_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g:
        return g
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return g


def bake_ao(objs, name, res=1024, samples=96, distance=6.0, ground=True):
    """unwrap a second UV set on every object and bake AO (with a ground plane) into one image per
    object; wire it into each of the object's materials as glTF occlusion (materials must be
    unique to the object)."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'GPU'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
    except Exception:
        pass
    sc.cycles.samples = samples
    sc.world = sc.world or bpy.data.worlds.new('w')
    gp = None
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -0.01))
        gp = bpy.context.active_object
    allmesh = [x for x in bpy.context.scene.objects if x.type == 'MESH' and x is not gp]
    for o in objs:
        for x in allmesh:
            x.hide_render = x is not o
        me = o.data
        if 'AO' not in me.uv_layers:
            me.uv_layers.new(name='AO')
        me.uv_layers['AO'].active = True
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.0, scale_to_bounds=False)
        bpy.ops.uv.pack_islands(margin=0.003, rotate=True)
        bpy.ops.object.mode_set(mode='OBJECT')
        _reserve_tiny(me, res)
        im = bpy.data.images.new(f'{name}_{o.name}_ao', res, res, alpha=False)
        im.colorspace_settings.name = 'Non-Color'
        im.generated_color = (1, 1, 1, 1)
        nodes = []
        for m in me.materials:
            nt = m.node_tree
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = im
            t.name = 'AOBAKE_' + o.name
            uvn = nt.nodes.new('ShaderNodeUVMap')
            uvn.uv_map = 'AO'
            nt.links.new(uvn.outputs['UV'], t.inputs['Vector'])
            nt.nodes.active = t
            nodes.append((m, t, uvn))
        sc.render.bake.margin = 6
        sc.render.bake.use_selected_to_active = False
        sc.world.light_settings.distance = distance
        bpy.ops.object.bake(type='AO', margin=6, use_clear=True)
        # denoise-ish: a light blur keeps the AO smooth at low sample counts
        px = list(im.pixels)
        im.pixels[:] = _fill_reserved(_blur(px, res, res), res)
        im.pack()
        for m, t, uvn in nodes:
            nt = m.node_tree
            g = nt.nodes.new('ShaderNodeGroup')
            g.node_tree = gltf_output_group()
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(t.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Red'], g.inputs['Occlusion'])
        me.uv_layers['UVMap'].active = True
        me.uv_layers['UVMap'].active_render = True
    for x in allmesh:
        x.hide_render = False
    if gp:
        bpy.data.objects.remove(gp)


TINY_UV = 0.982  # faces too small to get their own AO texels all read this (light) corner


def _reserve_tiny(me, res, min_texels=4.0, keep=0.955):
    """shrink the AO layout to leave a strip free along the top and right, and point every face
    too small for its own texels at that strip (filled light after the bake): tiny dressing on a
    big building otherwise picks up the black of the unused atlas"""
    uv = me.uv_layers['AO'].data
    for l in uv:
        l.uv = (l.uv[0] * keep, l.uv[1] * keep)
    for p in me.polygons:
        pts = [uv[i].uv for i in p.loop_indices]
        a = 0.0
        for i in range(len(pts)):
            x0, y0 = pts[i]
            x1, y1 = pts[(i + 1) % len(pts)]
            a += x0 * y1 - x1 * y0
        if abs(a) * 0.5 * res * res < min_texels:
            for i in p.loop_indices:
                uv[i].uv = (TINY_UV, TINY_UV)


def _fill_reserved(px, res, keep=0.955, val=0.93):
    try:
        import numpy as np
    except ImportError:
        return px
    a = np.array(px, dtype=np.float32).reshape(res, res, 4)
    k = int(res * (keep + 0.008))
    a[k:, :, :3] = val
    a[:, k:, :3] = val
    return a.ravel().tolist()


def _blur(px, w, h):
    try:
        import numpy as np
    except ImportError:
        return px
    a = np.array(px, dtype=np.float32).reshape(h, w, 4)
    r = a[:, :, 0]
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16
    pad = np.pad(r, 2, mode='edge')
    r1 = sum(k[i] * pad[:, i:i + w] for i in range(5))[2:-2, :] if False else None
    tmp = sum(k[i] * pad[2:-2, i:i + w] for i in range(5))
    pad2 = np.pad(tmp, ((2, 2), (0, 0)), mode='edge')
    out = sum(k[i] * pad2[i:i + h, :] for i in range(5))
    # keep crisp contact: don't let the blur brighten dark creases much
    out = np.minimum(out, r * 0.5 + out * 0.5 + 0.05)
    a[:, :, 0] = a[:, :, 1] = a[:, :, 2] = out
    return a.ravel().tolist()


def export_glb(path, objs=None, webp=True):
    bpy.ops.object.select_all(action='DESELECT')
    if objs:
        for o in objs:
            o.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=bool(objs),
        export_image_format='WEBP' if webp else 'AUTO', export_image_quality=82,
        export_apply=True, export_texcoords=True, export_normals=True, export_tangents=False,
        export_materials='EXPORT', export_yup=True, export_extras=True,
    )


# --------------------------------------------------------------------------------- preview render
def preview(path, target, dist, yaw=0.6, pitch=0.18, lens=35, res=(1280, 800), samples=64, hdri=None, sun=True, fstop=None, engine='CYCLES'):
    sc = bpy.context.scene
    sc.render.engine = engine
    if engine != 'CYCLES':
        sc.eevee.taa_render_samples = 32
        try:
            sc.eevee.use_raytracing = True
        except Exception:
            pass
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    w = sc.world or bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_WORLD':
            nt.nodes.remove(n)
    bg = nt.nodes.new('ShaderNodeBackground')
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(hdri or os.path.join(SRC, 'hdri', 'kloofendal_48d_partly_cloudy_puresky.hdr'), check_existing=True)
    nt.links.new(env.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.7
    nt.links.new(bg.outputs['Background'], nt.nodes['World Output'].inputs['Surface'])
    if sun and not bpy.data.objects.get('PreviewSun'):
        ld = bpy.data.lights.new('PreviewSun', 'SUN')
        ld.energy = 4.5
        ld.angle = math.radians(0.6)
        ld.color = (1.0, 0.96, 0.9)
        so = bpy.data.objects.new('PreviewSun', ld)
        sc.collection.objects.link(so)
        so.rotation_euler = (math.radians(50), 0, math.radians(-35))
    if not bpy.data.objects.get('PreviewGround'):
        bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, 0))
        g = bpy.context.active_object
        g.name = 'PreviewGround'
        g.data.materials.append(material('pavers'))
        # world-scale UVs
        for l in g.data.loops:
            co = g.data.vertices[l.vertex_index].co
            g.data.uv_layers[0].data[l.index].uv = (co.x / 3, co.y / 3)
    cam = bpy.data.objects.get('PreviewCam')
    if not cam:
        cd = bpy.data.cameras.new('PreviewCam')
        cam = bpy.data.objects.new('PreviewCam', cd)
        sc.collection.objects.link(cam)
    cam.data.lens = lens
    cam.data.clip_end = 2000
    t = V(target)
    pos = t + V((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch))) * dist
    cam.location = pos
    dirv = (t - pos).normalized()
    cam.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler()
    if fstop:
        cam.data.dof.use_dof = True
        cam.data.dof.focus_distance = dist
        cam.data.dof.aperture_fstop = fstop
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


# --------------------------------------------------------------------------------- kit export
# One texture-array layer per scanned set; 'flat' is a plain white layer for untextured parts.
LAYERS = ['flat', 'stucco', 'concrete_wall_008', 'concrete_floor_01', 'rectangular_facade_tiles', 'coral_stone_wall', 'red_brick_03',
          'marble_tiles', 'gravel_concrete_03', 'clay_roof_tiles_02', 'corrugated_iron', 'painted_metal_shutter', 'brown_planks_05',
          'rusty_metal', 'concrete_pavers_02', 'beige_wall_001', 'asphalt_02', 'concrete_pavement', 'palm_tree_bark', 'leafy_grass',
          'coast_sand_01', 'herringbone_pavement',
          # appended (keep the order: the game's shaders know layers by index)
          'white_planks_clean', 'painted_brick', 'terrazzo_tiles', 'terracotta_floor_tiles', 'fabric_leather_02', 'metal_plate',
          'box_profile_metal_sheet', 'concrete_block_wall', 'wood_shutter', 'roof_tiles_14']
# flags: 1 paint (takes the instance tint), 2 glass, 4 emissive, 8 foliage (alpha-tested)
PAINT_KEYS = {'plaster', 'plaster2'}
# 9: glazing with no room behind it (spandrel glass)
LIGHT_GROUP = {'spandrel': 9}


def export_kit(objs, path, meta_extra=None):
    """objs -> one binary: per object a vertex block (pos xyz f32 (y up), normal xyz i8, uv0 f32 x2,
    uv1 u16 x2, colour rgba u8 (tint, roughness), mat u8 x4 (layer, metal, flags, 0)) + u32
    indices, and a JSON header with each object's ranges, bounds, AO image and colliders."""
    import struct, json
    import numpy as np
    header = {'objects': [], 'layers': LAYERS}
    chunks = []
    off = 0
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        uv0 = me.uv_layers.get('UVMap')
        uv1 = me.uv_layers.get('AO')
        mat_info = []
        for m in me.materials:
            key = m.get('key', 'flat') if m else 'flat'
            spec = MAT_SPECS.get(key, (None, 1, (1, 1, 1), 0.8, 0))
            tex, tile, col, rmul, metal = spec
            tint = tuple(m.get('tint', col if tex is None else (1, 1, 1))) if m else (1, 1, 1)
            b = m.node_tree.nodes.get('Principled BSDF') if m and m.node_tree else None
            if b and not b.inputs['Base Color'].is_linked:
                tint = tuple(b.inputs['Base Color'].default_value[:3])
            elif m and m.get('tintv'):
                tint = tuple(m['tintv'])
            layer = LAYERS.index(tex) if tex in LAYERS else 0
            rough = rmul if tex is None else min(1.0, rmul)
            flags = (1 if key in PAINT_KEYS else 0) | (2 if key in ('glass', 'cglass', 'spandrel') else 0) | (4 if key.startswith('neon') or key.startswith('light') or key.startswith('siren') else 0) | (8 if key.startswith('leaf') else 0) | (16 if key in ('paint', 'paint2', 'chrome', 'blackgloss') else 0)
            mat_info.append((layer, tint, rough, metal, flags, LIGHT_GROUP.get(key, 0)))
        verts = {}
        P, N, U0, U1, C, M, I = [], [], [], [], [], [], []
        for t in me.loop_triangles:
            mi = mat_info[t.material_index] if mat_info else (0, (1, 1, 1), 0.8, 0, 0, 0)
            for li in t.loops:
                l = me.loops[li]
                v = me.vertices[l.vertex_index].co
                n = l.normal if t.use_smooth else t.normal
                a = uv0.data[li].uv if uv0 else (0, 0)
                b2 = uv1.data[li].uv if uv1 else (0, 0)
                key = (round(v.x, 4), round(v.y, 4), round(v.z, 4), round(n.x, 2), round(n.y, 2), round(n.z, 2), round(a[0], 4), round(a[1], 4), round(b2[0], 5), round(b2[1], 5), t.material_index)
                idx = verts.get(key)
                if idx is None:
                    idx = len(P)
                    verts[key] = idx
                    P.append((v.x, v.z, -v.y))
                    N.append((n.x, n.z, -n.y))
                    U0.append((a[0], a[1]))
                    U1.append((b2[0], b2[1]))
                    layer, tint, rough, metal, flags, lg = mi
                    C.append(tuple(int(max(0, min(1, c)) ** (1 / 2.2) * 255 + 0.5) for c in tint) + (int(rough * 255),))
                    M.append((layer, int(metal * 255), flags, lg))
                I.append(idx)
        P = np.array(P, np.float32)
        Nn = np.clip(np.round(np.array(N, np.float32) * 127), -127, 127).astype(np.int8)
        Nn = np.concatenate([Nn, np.zeros((len(Nn), 1), np.int8)], axis=1)
        U0 = np.array(U0, np.float32)
        U1 = np.clip(np.round(np.array(U1, np.float32) * 65535), 0, 65535).astype(np.uint16)
        C = np.array(C, np.uint8)
        M = np.array(M, np.uint8)
        I = np.array(I, np.uint32)
        blocks = {}
        for nm, arr in (('position', P), ('normal', Nn), ('uv', U0), ('uv1', U1), ('color', C), ('mat', M), ('index', I)):
            bts = arr.tobytes()
            pad = (-len(bts)) % 4
            blocks[nm] = [off, len(bts)]
            chunks.append(bts + b'\0' * pad)
            off += len(bts) + pad
        lo, hi = P.min(axis=0).tolist(), P.max(axis=0).tolist()
        entry = {'name': o.name, 'verts': len(P), 'tris': len(I) // 3, 'blocks': blocks, 'min': lo, 'max': hi, 'ao': o.get('ao_file')}
        for k in o.keys():
            if k.endswith('_json'):
                entry[k[:-5]] = json.loads(o[k])
            elif k in ('breakable', 'soft'):
                entry[k] = o[k]
        header['objects'].append(entry)
        o.evaluated_get(dg).to_mesh_clear()
    if meta_extra:
        header.update(meta_extra)
    hj = json.dumps(header).encode()
    hj += b' ' * ((-len(hj)) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(b'SWK1' + struct.pack('<I', len(hj)) + hj + b''.join(chunks))
    print('KIT', path, sum(e['tris'] for e in header['objects']), 'tris', os.path.getsize(path) // 1024, 'KB')


def save_ao(o, folder):
    """save the object's baked AO image as a webp next to the kit"""
    for m in o.data.materials:
        n = m.node_tree.nodes.get('AOBAKE_' + o.name) if m and m.node_tree else None
        if n and n.image:
            im = n.image
            os.makedirs(folder, exist_ok=True)
            fn = f'{o.name}_ao.jpg'
            im.filepath_raw = os.path.join(folder, fn)
            im.file_format = 'JPEG'
            im.save()
            o['ao_file'] = fn
            return fn
