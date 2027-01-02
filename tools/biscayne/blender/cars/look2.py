"""One model, big: blender -b -P look2.py -- in.glb outprefix "hide regex" "ex,ey,ez,tx,ty,tz,lens;..."  (car nose toward -Y or +Y as imported; units of its length, centre 0, up z)"""
import bpy, sys, re, numpy as np
from mathutils import Vector
f, out, hide, cams = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); sc = bpy.context.scene; P = []
for o in sc.objects:
    if o.type == 'MESH':
        ms = ','.join(s.material.name for s in o.material_slots if s.material); o.hide_render = bool(hide and re.search(hide, o.name + '|' + ms))
        if not o.hide_render: P += [o.matrix_world @ Vector(v) for v in o.bound_box]
P = np.array(P); lo, hi = P.min(0), P.max(0); m = (lo + hi) / 2; s = hi - lo; L = max(s[0], s[1])
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .82, .9, 1)
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.6, .35, .5); sc.collection.objects.link(sun); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.clip_start = L / 3000; cam.data.clip_end = L * 50; sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 12; sc.render.resolution_x, sc.render.resolution_y = 960, 600; sc.render.image_settings.file_format = 'JPEG'
for i, c in enumerate(cams.split(';')):
    v = [float(x) for x in c.split(',')]; e, t = Vector(m + np.array(v[:3]) * L), Vector(m + np.array(v[3:6]) * L); cam.data.lens = v[6]; cam.location = e; cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{out}_{i}.jpg'; bpy.ops.render.render(write_still=True)
