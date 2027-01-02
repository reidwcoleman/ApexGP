"""Blender: takes the realistic male body of Blender Studio's Human Base Meshes (CC0) apart into plain arrays, levels 0, 1 and 3 of its sculpture -> assets-src/biscayne/hands/body<level>.npz
  blender -b --factory-startup -Y assets-src/biscayne/hands/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend --python tools/biscayne/blender/cars/driver/body.py"""
import bpy, os, numpy as np
O = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../../assets-src/biscayne/hands')); b = bpy.data.objects['GEO-body_male_realistic']; sc = bpy.data.scenes.new('x'); bpy.context.window.scene = sc; sc.collection.objects.link(b); m = next(m for m in b.modifiers if m.type == 'MULTIRES')
def get(a, k, n, t): x = np.empty(n, t); a.foreach_get(k, x); return x
for L in (0, 1, 3):
    m.levels = m.render_levels = L; e = b.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); f = q.attributes['.sculpt_face_set'].data
    np.savez(f'{O}/body{L}.npz', V=get(q.vertices, 'co', len(q.vertices) * 3, np.float32).reshape(-1, 3), ls=get(q.polygons, 'loop_start', len(q.polygons), np.int32), lt=get(q.polygons, 'loop_total', len(q.polygons), np.int32), lv=get(q.loops, 'vertex_index', len(q.loops), np.int32), uv=get(q.uv_layers[0].data, 'uv', len(q.loops) * 2, np.float32).reshape(-1, 2), fs=get(f, 'value', len(f), np.int32)); e.to_mesh_clear()
