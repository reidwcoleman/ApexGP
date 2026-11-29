"""Palmera's swamp alligator (public/palmera/gator.glb): an original, about 4.9 m nose to tail.

Run: blender -b --python tools/palmera/gator.py -- <out.glb> [preview_dir]

Game frame (x right, y up, z forward; belly on the ground at y = 0). Vertex colours: dark olive back,
paler flanks, a cream belly and throat, near-black scutes, ivory teeth. Objects:
  gator_body - torso, neck, cranium with the eye ridges, the lower jaw, four splayed legs with toes and
               rows of scutes down the back
  gator_jaw  - the upper jaw, from its hinge at (0, 0.22, 1.35) forward (the game lifts it to gape)
  gator_tail - from its root at (0, 0.18, -0.95) back along -z, with its double crest (the game sways it)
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
K.PREFIX = 'gator_'

# (linear: the colour attribute is linear, so these are the sRGB shades squared, near enough)
BACK, FLANK, BELLY, SCUTE, TOOTH = (0.022, 0.026, 0.013), (0.042, 0.045, 0.024), (0.3, 0.26, 0.15), (0.009, 0.01, 0.006), (0.62, 0.56, 0.4)


# the section frame's reference axis: the world x, or z for the limbs that reach out sideways (one axis
# for a whole loft, so its sections never flip partway along)
REF = None


def skin(t, a, p, mid=0.2):
    s = math.sin(a)
    if s < -0.45:
        return BELLY
    if s < 0.1:
        return FLANK
    return BACK


def catmull(pts, t):
    n = len(pts) - 1
    f = min(n - 1e-6, max(0.0, t * n))
    i = int(f)
    u = f - i
    p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(n, i + 2)]
    return tuple(0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u
                        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u) for k in range(len(p1)))


def loft(spine, n_st=60, n_ar=16, col=lambda t, a, p: FUR, name='l'):
    """a tube along a spine of (x, y, z, half-width, half-height, drop) control points, capped both ends;
    drop lowers the section's centre (a deep chest hangs below the spine)"""
    rings, cols = [], []
    for s in range(n_st + 1):
        t = s / n_st
        x, y, z, rw, rh, dr = catmull(spine, t)
        a2 = catmull(spine, min(1, t + 0.01))
        a1 = catmull(spine, max(0, t - 0.01))
        T = Vector((a2[0] - a1[0], a2[1] - a1[1], a2[2] - a1[2])).normalized()
        # the section's x axis: the world x projected square to the spine (it stays put whether the spine
        # runs along the body or straight down a leg, so the sections never twist round)
        ref = REF if REF is not None else Vector((1, 0, 0))
        side = (ref - T * T.dot(ref)).normalized()
        up = T.cross(side).normalized()
        ring = []
        for j in range(n_ar):
            a = 2 * math.pi * j / n_ar
            c, sn = math.cos(a), math.sin(a)
            p = Vector((x, y - dr, z)) + side * (c * rw) + up * (sn * rh * (1.0 if sn > 0 else 1.0))
            ring.append((p.x, p.y, p.z))
            cols.append(col(t, a, p))
        rings.append(ring)
    verts, faces, fcols = [], [], []
    for r in rings:
        verts += r
    for i in range(n_st):
        for j in range(n_ar):
            a, b = i * n_ar + j, i * n_ar + (j + 1) % n_ar
            faces.append((a, a + n_ar, b + n_ar, b))
            fcols.append(cols[a])
    for ri, rev in ((0, True), (n_st, False)):
        c = len(verts)
        x, y, z, rw, rh, dr = catmull(spine, ri / n_st)
        verts.append((x, y - dr, z))
        for j in range(n_ar):
            f = (ri * n_ar + j, ri * n_ar + (j + 1) % n_ar, c)
            faces.append(f[::-1] if not rev else f)
            fcols.append(cols[ri * n_ar + j])
    me = bpy.data.meshes.new(name)
    me.from_pydata([K.G(*v) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    # colour per vertex, so the pale belly and muzzle blend into the coat instead of stepping face by face
    vcols = cols + [cols[0], cols[-1]]
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p in me.polygons:
        for li in p.loop_indices:
            at.data[li].color = (*vcols[me.loops[li].vertex_index], 1.0)
        p.use_smooth = True
    # every face wound outward (the preview's two-sided light hid some that weren't)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    o.select_set(False)
    K.parts.append(o)
    return o



# ---------------------------------------------------------------- body: torso, neck, cranium, lower jaw
spine = [
    (0, 0.2, -1.0, 0.3, 0.16, 0.0),
    (0, 0.21, -0.55, 0.42, 0.19, 0.0),
    (0, 0.21, 0.1, 0.46, 0.2, 0.0),
    (0, 0.2, 0.6, 0.38, 0.17, 0.0),
    (0, 0.21, 0.95, 0.27, 0.14, 0.0),
    (0, 0.23, 1.2, 0.26, 0.13, 0.0),
    (0, 0.2, 1.38, 0.22, 0.1, 0.02),
    (0, 0.15, 1.6, 0.18, 0.045, 0.0),   # the lower jaw out to the tip
    (0, 0.14, 1.85, 0.13, 0.035, 0.0),
    (0, 0.14, 2.0, 0.09, 0.03, 0.0),
]
loft(spine, 90, 20, lambda t, a, p: skin(t, a, p), 'torso')
# the eye ridges, raised knobs either side at the back of the head
for s in (-1, 1):
    loft([(s * 0.13, 0.3, 1.15, 0.05, 0.04, 0), (s * 0.13, 0.33, 1.27, 0.065, 0.055, 0), (s * 0.13, 0.31, 1.36, 0.045, 0.035, 0)], 10, 10, lambda t, a, p: BACK, 'brow')
# legs: thick upper limb out from the flank, a bent forearm, a splayed foot with toes
def limb(pts, toes_at, toe_dir, k):
    global REF
    REF = Vector((0, 0, 1))
    loft(pts, 20, 10, lambda t, a, p: FLANK, 'leg')
    fx, fy, fz = toes_at
    for i in range(k):
        ang = toe_dir + (i - (k - 1) / 2) * 0.32
        loft([(fx, fy, fz, 0.025, 0.018, 0), (fx + math.sin(ang) * 0.12, 0.015, fz + math.cos(ang) * 0.12, 0.012, 0.01, 0)], 6, 6, lambda t, a, p: FLANK, 'toe')
    REF = None
for s in (-1, 1):
    limb([(s * 0.36, 0.17, 0.55, 0.08, 0.07, 0), (s * 0.55, 0.12, 0.6, 0.06, 0.055, 0), (s * 0.66, 0.05, 0.68, 0.05, 0.04, 0), (s * 0.7, 0.025, 0.74, 0.05, 0.025, 0)],
         (s * 0.7, 0.025, 0.76), s * 0.5, 5)
    limb([(s * 0.38, 0.17, -0.45, 0.11, 0.09, 0), (s * 0.6, 0.12, -0.5, 0.08, 0.07, 0), (s * 0.74, 0.05, -0.38, 0.06, 0.045, 0), (s * 0.8, 0.025, -0.3, 0.06, 0.025, 0)],
         (s * 0.8, 0.025, -0.28), s * 0.35, 4)
# scutes: four rows of low ridged plates down the back, the outer rows smaller
for row, (xo, sz) in enumerate([(-0.18, 0.75), (-0.07, 1.0), (0.07, 1.0), (0.18, 0.75)]):
    z = -0.9
    while z < 0.85:
        y = 0.39 + 0.02 * math.cos(z * 1.2) - abs(xo) * 0.12
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.045 * sz, radius2=0.012, depth=0.05 * sz, location=K.G(xo, y, z), rotation=(0, 0, math.pi / 4))
        K.finish(bpy.context.active_object, SCUTE)
        z += 0.14
# teeth along the lower jaw, pointing up
for s in (-1, 1):
    for z in [1.42 + 0.06 * i for i in range(10)]:
        w = 0.2 - (z - 1.4) * 0.17
        bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.012, radius2=0.0, depth=0.035, location=K.G(s * w, 0.2, z))
        K.finish(bpy.context.active_object, TOOTH)
body = K.build('body')

# ---------------------------------------------------------------- upper jaw from its hinge
jaw_pts = [(0, 0.02, -0.02, 0.24, 0.09, 0), (0, 0.015, 0.15, 0.2, 0.065, 0), (0, 0.0, 0.35, 0.15, 0.048, 0),
           (0, -0.005, 0.55, 0.115, 0.042, 0), (0, 0.0, 0.66, 0.1, 0.045, 0), (0, -0.005, 0.7, 0.07, 0.03, 0)]
loft(jaw_pts, 40, 18, lambda t, a, p: BACK if math.sin(a) > -0.2 else BELLY, 'upper')
for s in (-1, 1):
    # the nostril bump at the tip
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.025, location=K.G(s * 0.03, 0.045, 0.64))
    bpy.ops.object.shade_smooth()
    K.finish(bpy.context.active_object, BACK)
    for z in [0.04 + 0.065 * i for i in range(10)]:
        w = 0.215 - z * 0.17
        bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.012, radius2=0.0, depth=0.04, location=K.G(s * w, -0.035, z), rotation=(math.pi, 0, 0))
        K.finish(bpy.context.active_object, TOOTH)
jaw = K.build('jaw')

# ---------------------------------------------------------------- tail from its root, the crest along it
tail_pts = [(0, 0.02, 0.05, 0.3, 0.16, 0), (0, 0.02, -0.4, 0.24, 0.16, 0), (0, 0.01, -0.9, 0.17, 0.14, 0),
            (0, 0.0, -1.4, 0.1, 0.11, 0), (0, -0.02, -1.75, 0.055, 0.07, 0), (0, -0.03, -1.95, 0.02, 0.03, 0)]
# (lofted tip to root, so the sections face the same way as the body's and the back stays on top)
loft(tail_pts[::-1], 50, 16, lambda t, a, p: skin(t, a, p), 'tailb')
z = -0.05
while z > -1.75:
    f = (-z) / 1.9
    h = 0.07 * (1 - f * 0.6)
    for s in ((-1, 1) if f < 0.45 else (0,)):
        xo = s * 0.06 * (1 - f)
        y = 0.02 + (0.16 - 0.1 * f) + h * 0.3
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.04 * (1 - f * 0.5), radius2=0.005, depth=h, location=K.G(xo, y, z))
        K.finish(bpy.context.active_object, SCUTE)
    z -= 0.11
tail = K.build('tail')

objs = [o for o in bpy.data.objects if o.name.startswith('gator_')]
for o in objs:
    o.data.calc_loop_triangles()
print('tris', {o.name: len(o.data.loop_triangles) for o in objs})
if PREV:
    jaw.location = K.G(0, 0.22, 1.35)
    jaw.rotation_euler = (-0.35, 0, 0)
    tail.location = K.G(0, 0.18, -0.95)
    K.render_preview(PREV, 'gator', [], [('fq', (2.8, -3.2, 1.3), (0, -0.2, 0.2)), ('side', (4.6, 0.5, 0.8), (0, 0.0, 0.2))])
    jaw.location = (0, 0, 0)
    jaw.rotation_euler = (0, 0, 0)
    tail.location = (0, 0, 0)
K.export(OUT)
print('exported', OUT)
