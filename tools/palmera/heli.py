"""The Skylark: Palmera's original light helicopter (public/palmera/heli.glb).

Run: blender -b --python tools/palmera/heli.py -- <out.glb> [preview_dir]

Game frame (x right, y up, z forward; the body origin is the cabin's centre, the skids touch down at
y = -1.55). Objects:
  heli_body  - the lofted fuselage (white paint, a red cheat-line), engine cowling, tail boom, fin and
               stabiliser, skids and cross tubes, mast and hub, door seams (dark)
  heli_glass - the wraparound windscreen and the door windows, cut from the same loft
  heli_rotor - three main blades round their hub, centred on the hub (the game spins it about y)
  heli_tail  - the two-bladed tail rotor, centred on its hub (the game spins it about x)
"""
import sys, os, math
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
PREV = args[1] if len(args) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
K.PREFIX = 'heli_'

WHITE, RED, DARK, GREY = 0xf2f0ea, 0xc8342a, 0x1b1c1e, 0x8a8f94
GLASS = 0x1a2630
ZF, ZR = 2.45, -2.0


def ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def half_w(z):
    if z > 0.5:
        f = (z - 0.5) / (ZF - 0.5)
        return 0.8 * (1 - f ** 2.2) ** 0.5 + 0.02
    f = (0.5 - z) / (0.5 - ZR)
    # down to the boom's own radius at the tail end, so the boom grows out of it
    return 0.8 - 0.53 * ss(0.12, 1.0, f)


def y_top(z):
    if z > 0.6:
        f = (z - 0.6) / (ZF - 0.6)
        return 1.0 - 1.0 * f ** 1.6 * 0.95
    if z > -1.3:
        return 1.0 + 0.04 * ss(0.6, -0.2, z)
    return 1.04 - 0.27 * ss(-1.3, ZR, z)


def y_bot(z):
    y = -0.95
    if z > 1.2:
        y += 0.5 * ss(1.2, ZF, z) ** 1.3
    if z < -0.9:
        y += 1.18 * ss(-0.9, ZR, z)
    return y


def section(z, n=88, e=2.5):
    w, yt, yb = half_w(z), y_top(z), y_bot(z)
    yc, hh = (yt + yb) / 2, (yt - yb) / 2
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        x = w * math.copysign(abs(c) ** (2 / e), c)
        y = yc + hh * math.copysign(abs(s) ** (2 / e), s)
        pts.append((x, y, z))
    return pts


def mesh_obj(verts, faces, cols, name='m'):
    me = bpy.data.meshes.new(name)
    me.from_pydata([K.G(*v) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p in me.polygons:
        c = K.hexc(cols[p.index])
        for li in p.loop_indices:
            a.data[li].color = (*c, 1.0)
        p.use_smooth = True
    K.parts.append(o)
    return o


def glass_at(x, y, z):
    """which loft faces are glass: the wraparound windscreen and the two door windows each side"""
    yt = y_top(z)
    if z > 1.05 and y > -0.32 + 0.12 * ss(1.05, 2.2, z) and y < yt - 0.03:
        return abs(x) > 0.035  # a slim centre post
    if abs(x) < 0.3:
        return False
    if 0.42 < z < 0.98 and -0.02 < y < yt - 0.16:
        return True
    if -0.72 < z < 0.3 and 0.06 < y < yt - 0.2:
        return True
    return False


# ---------------------------------------------------------------- the fuselage loft
NZ = 104
zs = [ZR + (ZF - ZR) * (0.5 - 0.5 * math.cos(math.pi * i / NZ)) for i in range(NZ + 1)]
rings = [section(z) for z in zs]
N = len(rings[0])
bv, bf, bc = [], [], []
gv, gf = [], []
for i in range(NZ):
    for j in range(N):
        q = [rings[i][j], rings[i + 1][j], rings[i + 1][(j + 1) % N], rings[i][(j + 1) % N]]
        cx = sum(p[0] for p in q) / 4
        cy = sum(p[1] for p in q) / 4
        cz = sum(p[2] for p in q) / 4
        if glass_at(cx, cy, cz):
            k = len(gv)
            gv += q
            gf.append((k, k + 1, k + 2, k + 3))
            continue
        k = len(bv)
        bv += q
        bf.append((k, k + 1, k + 2, k + 3))
        # the cheat-line: a red band low along the cabin sides, sweeping up to the boom
        yb = y_bot(cz)
        col = RED if (-0.64 < cy < -0.53 and abs(cx) > 0.3 and -1.0 < cz < 1.55) else WHITE
        # door seams: thin dark lines framing the front and rear doors
        for zz in (0.36, 1.02, -0.78):
            if abs(cz - zz) < 0.012 and abs(cx) > 0.3 and cy > yb + 0.15:
                col = DARK
        bc.append(col)
# close the tail end round the boom root and the nose tip
for ring, rev in ((rings[0], True), (rings[-1], False)):
    cz = ring[0][2]
    cy = (y_top(cz) + y_bot(cz)) / 2
    k = len(bv)
    bv += ring + [(0.0, cy, cz)]
    for j in range(N):
        f = (k + j, k + (j + 1) % N, k + N)
        bf.append(f[::-1] if rev else f)
        bc.append(WHITE)
mesh_obj(bv, bf, bc, 'fus')

# frames round the glass: a dark seal standing just proud where glass meets paint
for zz, y0, y1 in ((0.42, -0.02, None), (0.98, -0.02, None), (0.3, 0.06, None), (-0.72, 0.06, None)):
    for sx in (-1, 1):
        w = half_w(zz)
        yt = y_top(zz) - (0.16 if zz > 0.4 else 0.2)
        K.tube((sx * w * 0.985, y0, zz), (sx * w * 0.93, yt, zz), 0.018, DARK, sides=6)

# engine cowling and exhaust, the mast and hub
K.soft((0.95, 0.36, 1.7), (0, 1.12, -0.55), WHITE, taper=(0.8, 0.85), front=(0.9, 0.9), bev=0.4, lv=2)
K.box((0.5, 0.05, 0.6), (0, 1.31, -0.55), GREY, bevel=0.01)
for sx in (-1, 1):
    K.box((0.04, 0.16, 0.45), (sx * 0.47, 1.12, -0.7), DARK, bevel=0.01)
K.cyl(0.11, 0.08, 0.35, (0, 1.2, -1.5), DARK, seg=12, axis='z')
K.cyl(0.13, 0.1, 0.42, (0, 1.45, 0.0), DARK, seg=12)
K.cyl(0.2, 0.2, 0.1, (0, 1.36, 0.0), GREY, seg=16)

# the tail boom, fin, stabiliser and the tail rotor's gearbox
K.cyl(0.27, 0.1, 3.75, (0, 0.5, -3.75), WHITE, seg=16, axis='z')
fin = [(0, 0.45, -5.15), (0, 0.5, -5.75), (0, 1.55, -6.0), (0, 1.62, -5.7), (0, 0.65, -5.25)]
fv, ff, fc = [], [], []
for sx in (-1, 1):
    k = len(fv)
    fv += [(sx * 0.035, p[1], p[2]) for p in fin]
    ff.append(tuple(range(k, k + 5)) if sx > 0 else tuple(range(k + 4, k - 1, -1)))
    fc.append(RED)
for i in range(5):
    a, b = i, (i + 1) % 5
    ff.append((a, b, b + 5, a + 5))
    fc.append(RED)
mesh_obj(fv, ff, fc, 'fin')
K.box((0.05, 0.42, 0.22), (0, 0.2, -5.55), RED, bevel=0.01, rot=(0.25, 0, 0))
K.soft((1.6, 0.05, 0.36), (0, 0.55, -4.85), WHITE, bev=0.4, lv=1)
for sx in (-1, 1):
    K.box((0.04, 0.22, 0.3), (sx * 0.8, 0.6, -4.85), RED, bevel=0.01)
K.cyl(0.09, 0.09, 0.2, (0.1, 1.05, -5.72), DARK, seg=10, axis='x')

# skids on curved cross tubes
for sx in (-1, 1):
    X = sx * 0.98
    K.path([(X, -1.49, -1.25), (X, -1.49, 1.25), (X, -1.42, 1.62), (X, -1.22, 1.82)], 0.05, DARK, sides=8)
    for zz in (0.9, -0.55):
        K.path([(sx * 0.42, -0.86, zz), (sx * 0.78, -1.0, zz), (sx * 0.95, -1.3, zz), (X, -1.45, zz)], 0.04, DARK, sides=8)
    # a step on the front tube
    K.box((0.24, 0.03, 0.14), (sx * 0.85, -1.05, 0.9), GREY, bevel=0.005)
# nav lights and the beacon
K.box((0.06, 0.06, 0.1), (-0.9, -0.95, 0.9), 0xe0302a, bevel=0.01)
K.box((0.06, 0.06, 0.1), (0.9, -0.95, 0.9), 0x2ad05a, bevel=0.01)
K.cyl(0.05, 0.05, 0.08, (0, 1.08, -1.05), 0xe0302a, seg=10)
body = K.build('body')

mesh_obj(gv, gf, [GLASS] * len(gf), 'gl')
glass = K.build('glass')

# main rotor, centred on its hub
K.cyl(0.16, 0.16, 0.12, (0, 0, 0), DARK, seg=16)
for i in range(3):
    a = 2 * math.pi * i / 3
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.scale = (0.26, 4.9, 0.04)  # Blender y = game -z
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in o.data.vertices:
        # taper the tips and give each blade a slight twist
        t = (v.co.y + 2.45) / 4.9
        v.co.x *= 1.0 - 0.3 * t
        v.co.z += v.co.x * 0.12 * (1 - t)
    o.location = (0, -2.62, 0)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    o.rotation_euler = (0, 0, a)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    K.finish(o, DARK)
    for v in o.data.vertices:
        pass
rotor = K.build('rotor')

# tail rotor, centred on its hub, blades in the y-z plane
K.cyl(0.07, 0.07, 0.1, (0, 0, 0), DARK, seg=10, axis='x')
for s in (-1, 1):
    K.box((0.02, 0.62, 0.11), (0.02, s * 0.33, 0), DARK, bevel=0.004)
tail = K.build('tail')

objs = [o for o in bpy.data.objects if o.name.startswith('heli_')]
for o in objs:
    o.data.calc_loop_triangles()
print('tris', {o.name: len(o.data.loop_triangles) for o in objs})
if PREV:
    rotor.location = K.G(0, 1.6, 0)
    tail.location = K.G(0.2, 1.05, -5.72)
    K.render_preview(PREV, 'heli', [], [('fq', (7.5, -7.5, 2.4), (0, -1.0, 0.2)), ('side', (11, 1.5, 1.0), (0, 1.5, 0.2)), ('rq', (-6.5, 9.0, 3.2), (0, -1.5, 0.4))])
    rotor.location = (0, 0, 0)
    tail.location = (0, 0, 0)
K.export(OUT)
print('exported', OUT)
