"""A quick look at downloaded models, to choose from:  blender -b -P look.py -- <outdir> <a.glb> <b.glb> ...
Per model a strip of four pictures with its own materials, and a text list of its parts and materials with triangle counts."""
import bpy, sys, os, math, numpy as np
from mathutils import Vector
from collections import Counter
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]
def one(f):
    n = os.path.basename(f)[:8]; bpy.ops.wm.read_factory_settings(use_empty=True)
    try: bpy.ops.import_scene.gltf(filepath=f)
    except Exception as e: print(n, 'IMPORT FAILED', str(e)[:200]); return
    sc = bpy.context.scene; ob = [o for o in sc.objects if o.type == 'MESH']; B = []; mt = Counter(); lines = []
    for o in ob:
        c = np.array([o.matrix_world @ Vector(v) for v in o.bound_box]); t = sum(len(p.vertices) - 2 for p in o.data.polygons); B.append((c, t, o)); ms = [s.material.name if s.material else '-' for s in o.material_slots]; mt[ms[0] if ms else '-'] += t; lines.append(f'{o.name} | {",".join(ms)} | {t} | {c.min(0).round(2)} {c.max(0).round(2)}')
    # the car = where the triangles are (some scenes have a floor or a studio round them)
    P = np.concatenate([c for c, t, o in B]); lo, hi = P.min(0), P.max(0); s = hi - lo
    for c, t, o in B:
        e = c.max(0) - c.min(0)
        if t < 200 and (e > s * .97).sum() >= 2: o.hide_render = True
    P = np.concatenate([c for c, t, o in B if not o.hide_render]); lo, hi = P.min(0), P.max(0); s = hi - lo; m = (lo + hi) / 2; L = max(s[0], s[1]); ax = 0 if s[0] > s[1] else 1
    open(f'{OUT}/{n}.txt', 'w').write(f'size {s} tris {sum(t for _, t, _ in B)} objects {len(ob)}\nMATERIALS {mt.most_common(80)}\n' + '\n'.join(lines))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .82, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (.6, .35, .5); sc.collection.objects.link(sun); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.clip_start = L / 2000; cam.data.clip_end = L * 50; sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 8; sc.render.resolution_x, sc.render.resolution_y = 640, 400; sc.render.image_settings.file_format = 'JPEG'
    def shot(i, e, t, l): cam.data.lens = l; cam.location = e; cam.rotation_euler = (Vector(t) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{OUT}/{n}_{i}.jpg'; bpy.ops.render.render(write_still=True)
    f_ = np.array([1., 0, 0]) if ax == 0 else np.array([0, 1., 0]); r_ = np.array([-f_[1], f_[0], 0]); u = np.array([0, 0, 1.]); q = lambda a, b, c: Vector(m + f_ * a * L + r_ * b * L + u * c * L)
    shot(0, q(.95, .62, .16), q(0, 0, -.02), 50); shot(1, q(-.95, .62, .2), q(0, 0, -.02), 50); shot(2, q(0, 1.3, .02), q(0, 0, 0), 50); shot(3, q(.02, .30, .32), q(.02, 0, 0), 28)
for f in A[1:]:
    try: one(f)
    except Exception as e: print(f, 'FAILED', repr(e)[:300])
