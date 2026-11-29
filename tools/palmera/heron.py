"""Palmera's wading birds (public/palmera/heron.glb): one original long-legged wader, white, that the game
tints per species (white egret, grey-blue heron, pink spoonbill). About 0.95 m tall standing.

Run: blender -b --python tools/palmera/heron.py -- <out.glb> [preview_dir]

Game frame (x right, y up, z forward; feet on the ground at y = 0). Vertex colours are shades of white
(the game's per-species colour multiplies them) with a near-black eye and darker wing tips. Objects:
  heron_body  - the body, the wings folded along the back, the tail plumes
  heron_neck  - the S-curved neck and the head, from the shoulder pivot at (0, 0.82, 0.18)
  heron_beak  - the dagger bill, in the neck's frame; heron_spoon - the spoonbill's flat spatulate bill
  heron_legs  - both legs with the backward ankle and the long toes
  heron_wing  - the right wing spread, from its root pivot at (0.12, 0.8, 0.02) out along +x (the game
                mirrors it for the left)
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
K.PREFIX = 'heron_'

W, SH, TIP, EYE = (1.0, 1.0, 1.0), (0.78, 0.78, 0.78), (0.42, 0.42, 0.44), (0.01, 0.01, 0.01)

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




# ---------------------------------------------------------------- body, folded wings, tail
spine = [(0, 0.71, -0.42, 0.015, 0.01, 0), (0, 0.72, -0.32, 0.07, 0.05, 0), (0, 0.75, -0.16, 0.12, 0.11, 0),
         (0, 0.77, -0.01, 0.13, 0.13, 0.01), (0, 0.8, 0.12, 0.1, 0.115, 0.02), (0, 0.84, 0.2, 0.05, 0.06, 0)]
loft(spine, 40, 16, lambda t, a, p: SH if math.sin(a) < -0.5 else W, 'body')
for s in (-1, 1):
    # the folded wing lies along the back, its primaries crossing over the tail
    loft([(s * 0.09, 0.83, 0.12, 0.03, 0.02, 0), (s * 0.11, 0.81, 0.0, 0.06, 0.03, 0), (s * 0.08, 0.78, -0.2, 0.06, 0.025, 0),
          (s * 0.035, 0.75, -0.4, 0.035, 0.012, 0), (s * 0.01, 0.73, -0.48, 0.012, 0.006, 0)], 24, 10,
         lambda t, a, p: TIP if p.z < -0.3 else W, 'fold')
# tail plumes: a few long thin feathers drooping past the tail
for k in range(5):
    x = (k - 2) * 0.02
    loft([(x, 0.73, -0.36, 0.015, 0.006, 0), (x * 1.6, 0.68, -0.5, 0.012, 0.004, 0), (x * 2, 0.62, -0.58, 0.004, 0.002, 0)], 8, 6, lambda t, a, p: W, 'plume')
K.build('body')

# ---------------------------------------------------------------- neck and head from the shoulder pivot
neck = [(0, -0.02, -0.02, 0.05, 0.055, 0), (0, 0.08, 0.05, 0.035, 0.038, 0), (0, 0.18, 0.06, 0.03, 0.03, 0),
        (0, 0.27, 0.01, 0.028, 0.028, 0), (0, 0.35, 0.03, 0.03, 0.032, 0), (0, 0.4, 0.08, 0.036, 0.036, 0),
        (0, 0.41, 0.13, 0.03, 0.028, 0), (0, 0.405, 0.16, 0.016, 0.014, 0)]
loft(neck, 44, 12, lambda t, a, p: W, 'neck')
for s in (-1, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.009, location=K.G(s * 0.027, 0.415, 0.12))
    K.finish(bpy.context.active_object, EYE)
# a short crest at the back of the head
loft([(0, 0.42, 0.07, 0.01, 0.006, 0), (0, 0.41, 0.02, 0.008, 0.004, 0), (0, 0.39, -0.02, 0.003, 0.002, 0)], 8, 6, lambda t, a, p: W, 'crest')
K.build('neck')

loft([(0, 0.405, 0.15, 0.016, 0.014, 0), (0, 0.4, 0.22, 0.011, 0.01, 0), (0, 0.395, 0.29, 0.006, 0.006, 0), (0, 0.392, 0.33, 0.001, 0.001, 0)], 16, 8, lambda t, a, p: W, 'beak')
K.build('beak')
loft([(0, 0.405, 0.15, 0.016, 0.014, 0), (0, 0.398, 0.22, 0.011, 0.007, 0), (0, 0.392, 0.27, 0.012, 0.005, 0),
      (0, 0.388, 0.3, 0.026, 0.005, 0), (0, 0.386, 0.315, 0.018, 0.004, 0)], 16, 8, lambda t, a, p: W, 'spoon')
K.build('spoon')

# ---------------------------------------------------------------- legs
for s in (-1, 1):
    x = s * 0.05
    loft([(x, 0.72, -0.02, 0.03, 0.035, 0), (x, 0.6, -0.03, 0.02, 0.022, 0), (x, 0.5, -0.03, 0.011, 0.011, 0),
          (x, 0.33, -0.04, 0.01, 0.01, 0), (x, 0.3, -0.035, 0.013, 0.012, 0), (x, 0.15, 0.0, 0.009, 0.009, 0),
          (x, 0.02, 0.02, 0.009, 0.009, 0)], 30, 8, lambda t, a, p: W, 'leg')
    for ang in (-0.6, 0.0, 0.6, math.pi):
        L = 0.05 if ang == math.pi else 0.1
        loft([(x, 0.012, 0.02, 0.006, 0.004, 0), (x + math.sin(ang) * L, 0.006, 0.02 + math.cos(ang) * L, 0.003, 0.003, 0)], 4, 6, lambda t, a, p: W, 'toe')
K.build('legs')

# ---------------------------------------------------------------- the right wing spread, from its root
# outline in (x out along the span, z fore-aft), the trailing edge fingered into primaries at the tip
lead = [(0.0, 0.11), (0.15, 0.13), (0.32, 0.12), (0.5, 0.07), (0.66, 0.0), (0.74, -0.06)]
trail = [(0.74, -0.06), (0.7, -0.14), (0.66, -0.1), (0.62, -0.18), (0.58, -0.12), (0.53, -0.2), (0.48, -0.14),
         (0.42, -0.21), (0.3, -0.2), (0.16, -0.19), (0.0, -0.15)]
outline = lead + trail[1:]
th = lambda x: 0.016 * (1 - x / 0.8)
verts, faces, cols = [], [], []
n = len(outline)
for sgn in (1, -1):
    for (x, z) in outline:
        y = 0.03 * math.sin(min(1.0, x / 0.4) * math.pi / 2) - 0.02 * max(0.0, x - 0.4)  # a slight arch
        verts.append((x, y + sgn * th(x), z))
        cols.append(TIP if x > 0.5 else W)
# top and bottom as fans from the root centre, the rim round the edge
ct = len(verts)
verts += [(0.2, 0.02 + 0.012, -0.03), (0.2, 0.02 - 0.012, -0.03)]
cols += [W, W]
for i in range(n):
    j = (i + 1) % n
    faces.append((ct, j, i))
    faces.append((ct + 1, n + i, n + j))
    faces.append((i, j, n + j, n + i))
me = bpy.data.meshes.new('wing')
me.from_pydata([K.G(*v) for v in verts], [], faces)
me.update()
o = bpy.data.objects.new('wing', me)
bpy.context.scene.collection.objects.link(o)
at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
for p in me.polygons:
    for li in p.loop_indices:
        at.data[li].color = (*cols[me.loops[li].vertex_index], 1.0)
bpy.context.view_layer.objects.active = o
o.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')
o.select_set(False)
K.parts.append(o)
K.build('wing')

objs = [o for o in bpy.data.objects if o.name.startswith('heron_')]
for o in objs:
    o.data.calc_loop_triangles()
print('tris', {o.name: len(o.data.loop_triangles) for o in objs})
if PREV:
    pv = {'heron_neck': (0, 0.82, 0.18), 'heron_beak': (0, 0.82, 0.18), 'heron_wing': (0.12, 0.8, 0.02)}
    for nm, p in pv.items():
        bpy.data.objects[nm].location = K.G(*p)
    bpy.data.objects['heron_spoon'].location = K.G(0.6, 0.82, 0.18)
    K.render_preview(PREV, 'heron', [], [('fq', (2.2, -2.6, 1.1), (0, 0, 0.6)), ('side', (3.0, 0.0, 0.7), (0, 0, 0.6))])
    for nm in list(pv) + ['heron_spoon']:
        bpy.data.objects[nm].location = (0, 0, 0)
K.export(OUT)
print('exported', OUT)
