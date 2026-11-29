"""Palmera's walked dog (public/palmera/dog.glb): an original medium-sized mixed breed.

Run: blender -b --python tools/palmera/dog.py -- <out.glb> [preview_dir]

Game frame (x right, y up, z forward = where the dog faces; ground at y = 0; size 1 = about a 0.6 m
tall dog). Vertex colours are a fur shade (white = the coat colour, the game tints it) with a paler
muzzle, chest and belly, and near-black eyes, nose and pads. Objects:
  dog_body - torso, neck and head in one loft along the spine, ears, eyes and nose
  dog_leg0..3 - front left, front right, hind left, hind right, each modelled from its hip pivot
                (the game swings them about x): front at (-+0.08, 0.38, 0.2), hind at (-+0.08, 0.38, -0.2)
  dog_tail - from its root at (0, 0.5, -0.32), along +y (the game tilts it back and wags it)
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
K.PREFIX = 'dog_'

FUR, PALE, DARK = (0.86, 0.86, 0.86), (1.0, 1.0, 1.0), (0.04, 0.036, 0.034)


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
        ref = Vector((1, 0, 0))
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


# ---------------------------------------------------------------- body, neck and head
spine = [
    (0, 0.47, -0.33, 0.05, 0.05, 0.0),
    (0, 0.47, -0.27, 0.12, 0.12, 0.0),
    (0, 0.47, -0.17, 0.135, 0.13, 0.0),
    (0, 0.48, -0.04, 0.12, 0.115, 0.01),   # the waist, tucked up
    (0, 0.48, 0.1, 0.135, 0.15, 0.04),     # ribcage
    (0, 0.48, 0.21, 0.125, 0.14, 0.05),    # deep chest
    (0, 0.53, 0.29, 0.085, 0.1, 0.02),     # neck base
    (0, 0.6, 0.33, 0.07, 0.08, 0.0),
    (0, 0.65, 0.36, 0.085, 0.085, 0.0),    # skull
    (0, 0.655, 0.41, 0.08, 0.075, 0.0),
    (0, 0.635, 0.45, 0.052, 0.05, 0.01),   # the stop, then the muzzle
    (0, 0.62, 0.5, 0.042, 0.04, 0.012),
    (0, 0.615, 0.535, 0.028, 0.03, 0.012),
]


def body_col(t, a, p):
    # paler under the chest and belly and along the muzzle
    below = math.sin(a) < -0.35
    if p.z > 0.45:
        return PALE if p.z < 0.525 else DARK
    if below and -0.2 < p.z < 0.3:
        return PALE
    return FUR


loft(spine, 72, 18, body_col, 'torso')
# eyes and nose
for s in (-1, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.014, location=K.G(s * 0.042, 0.67, 0.43))
    bpy.ops.object.shade_smooth()
    K.finish(bpy.context.active_object, DARK)
bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.022, location=K.G(0, 0.626, 0.545))
bpy.ops.object.shade_smooth()
K.finish(bpy.context.active_object, DARK)
# ears: soft folded flaps hanging from the top of the skull
for s in (-1, 1):
    ear = [(s * 0.055, 0.71, 0.37, 0.018, 0.012, 0.0), (s * 0.085, 0.71, 0.375, 0.03, 0.012, 0.0),
           (s * 0.1, 0.67, 0.385, 0.03, 0.01, 0.0), (s * 0.103, 0.62, 0.39, 0.015, 0.008, 0.0)]
    loft(ear, 10, 8, lambda t, a, p: FUR, 'ear')
body = K.build('body')


# ---------------------------------------------------------------- legs, each from its hip pivot
def leg(front):
    if front:
        pts = [(0, 0.03, 0.0, 0.045, 0.05, 0), (0, -0.08, 0.01, 0.038, 0.042, 0), (0, -0.17, 0.0, 0.028, 0.03, 0),
               (0, -0.28, 0.005, 0.022, 0.024, 0), (0, -0.345, 0.012, 0.02, 0.022, 0), (0, -0.37, 0.03, 0.026, 0.014, 0)]
    else:
        pts = [(0, 0.04, 0.0, 0.055, 0.065, 0), (0, -0.07, 0.035, 0.045, 0.05, 0), (0, -0.15, 0.04, 0.03, 0.032, 0),
               (0, -0.25, -0.03, 0.022, 0.024, 0), (0, -0.33, -0.01, 0.02, 0.022, 0), (0, -0.37, 0.02, 0.026, 0.014, 0)]
    loft(pts, 30, 12, lambda t, a, p: DARK if p.y < -0.36 else FUR, 'leg')


names = []
for k, (x, z) in enumerate([(-0.08, 0.2), (0.08, 0.2), (-0.08, -0.2), (0.08, -0.2)]):
    leg(k < 2)
    names.append(K.build('leg%d' % k))

# ---------------------------------------------------------------- tail, from its root along +y
tail_pts = [(0, 0.0, 0.0, 0.03, 0.03, 0), (0, 0.08, -0.01, 0.026, 0.026, 0), (0, 0.16, 0.0, 0.019, 0.019, 0),
            (0, 0.23, 0.02, 0.012, 0.012, 0), (0, 0.27, 0.04, 0.006, 0.006, 0)]
loft(tail_pts, 20, 10, lambda t, a, p: FUR, 'tail')
tail = K.build('tail')

objs = [o for o in bpy.data.objects if o.name.startswith('dog_')]
for o in objs:
    o.data.calc_loop_triangles()
print('tris', {o.name: len(o.data.loop_triangles) for o in objs})
if PREV:
    offs = {'dog_leg0': (-0.08, 0.38, 0.2), 'dog_leg1': (0.08, 0.38, 0.2), 'dog_leg2': (-0.08, 0.38, -0.2), 'dog_leg3': (0.08, 0.38, -0.2)}
    for nm, p in offs.items():
        bpy.data.objects[nm].location = K.G(*p)
    tail.location = K.G(0, 0.5, -0.32)
    tail.rotation_euler = (0.7, 0, 0)
    K.render_preview(PREV, 'dog', [], [('fq', (1.3, -1.2, 0.7), (0, 0, 0.4)), ('side', (1.7, 0.0, 0.45), (0, 0, 0.4))])
    for nm in offs:
        bpy.data.objects[nm].location = (0, 0, 0)
    tail.location = (0, 0, 0)
    tail.rotation_euler = (0, 0, 0)
K.export(OUT)
print('exported', OUT)
