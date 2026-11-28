"""Swap whole models into Palmera's car kit (public/palmera/cars.glb).

Run: blender -b --python tools/palmera/cars_merge.py -- <cars.glb> <models.glb> <out.glb>

Every car_<id>_* object in models.glb replaces the base file's car_<id>_* objects (all of them, so
a model without a _trim part loses the old one); the other models are left as they are.

Blender reads the compressed kit fine, but writes it uncompressed: after this and cars_lod.py,
compress both for the game (the loader decodes meshopt):
  npx -y @gltf-transform/cli@4 meshopt <out.glb> public/palmera/cars.glb --level medium
  npx -y @gltf-transform/cli@4 meshopt <lod.glb> public/palmera/cars_lod.glb --level medium
"""
import sys
import bpy

base, models, out = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=models)
new = [o for o in bpy.data.objects if o.name.startswith('car_')]
ids = {o.name.split('_')[1] for o in new}
for o in new:
    o.name = 'NEW__' + o.name
bpy.ops.import_scene.gltf(filepath=base)
for o in list(bpy.data.objects):
    if o.name.startswith('car_') and o.name.split('_')[1] in ids:
        bpy.data.objects.remove(o, do_unlink=True)
for o in new:
    o.name = o.name[5:]
    o.data.name = o.name
print('replaced', sorted(ids))
for o in bpy.context.selected_objects:
    o.select_set(False)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_vertex_color='ACTIVE', export_materials='NONE', export_yup=True, export_apply=False)
