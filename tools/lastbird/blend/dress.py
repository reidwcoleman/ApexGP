# Gear that lies about the ship: scans from Poly Haven (CC0), made light and put on one sheet.
#   blender -b -P tools/lastbird/blend/dress.py -- FOLDER_OF_GLTF   (each in a folder of its own: name/name.gltf)
import bpy, sys, os, json, gzip, math, numpy as np
from mathutils import Vector
D = sys.argv[sys.argv.index('--') + 1]; KIT = [('drum', 'Barrel_01', 1100), ('barrel', 'barrel_03', 900), ('chest', 'wooden_military_crate', 1900), ('ammo', 'ammo_box', 1300), ('ext', 'korean_fire_extinguisher_01', 2600), ('buoy', 'lifebuoy', 2200), ('can', 'metal_jerrycan_green', 1500), ('carton', 'cardboard_box_01', 900), ('jacket', 'life_jacket', 1800), ('crate', 'wooden_crate_02', 1500)]
slots, out, meta = [], bytearray(), {}
for k, n, tris in KIT:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{D}/{n}/{n}.gltf'); bpy.context.view_layer.update(); P, N, U, I = [], [], [], []
    ob = [o for o in bpy.data.objects if o.type == 'MESH' and not any('glass' in m.name for m in o.data.materials if len(o.data.materials) == 1)]; whole = sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in ob)
    for o in ob:
        if tris < whole: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / whole; m.use_collapse_triangulate = True
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); uv = e.uv_layers.active.data; M = o.matrix_world; R = M.to_3x3().normalized(); cn = e.corner_normals; seen = {}
        for t in e.loop_triangles:
            mt = e.materials[t.material_index]
            if 'glass' in mt.name: continue
            im = {}
            for nd in mt.node_tree.nodes:
                if nd.type == 'TEX_IMAGE' and nd.image:
                    f = bpy.path.abspath(nd.image.filepath); b = os.path.basename(f).lower(); im['c' if '_diff' in b or '_col' in b else 'n' if '_nor' in b else 'r'] = f
            key = im.get('c')
            if key not in [s['c'] for s in slots]: slots.append(im)
            s = [q['c'] for q in slots].index(key)
            for l in t.loops:
                v = M @ e.vertices[e.loops[l].vertex_index].co; w = R @ cn[l].vector; u = uv[l].uv; kk = (e.loops[l].vertex_index, round(u.x, 4), round(u.y, 4), round(w.x, 2), round(w.y, 2), round(w.z, 2)); i = seen.get(kk)
                if i is None: i = seen[kk] = len(P); P.append((v.x, v.z, -v.y)); N.append((w.x, w.z, -w.y)); x, y = s % 4, s // 4; U.append(((x + .004 + min(1, max(0, u.x % 1 if u.x > 1 or u.x < 0 else u.x)) * .992) / 4, (y + .004 + (1 - min(1, max(0, u.y % 1 if u.y > 1 or u.y < 0 else u.y))) * .992) / 4))
                I.append(i)
    P, N, U = np.array(P), np.array(N), np.array(U); lo, hi = P.min(0), P.max(0); q = {'n': len(P), 'i': len(I), 'lo': lo.round(4).tolist(), 'hi': hi.round(4).tolist()}
    for a, v in (('p', np.pad(np.round((P - lo) / (hi - lo) * 65535), ((0, 0), (0, 1))).astype('<u2')), ('nor', np.pad(np.round(N * 127), ((0, 0), (0, 1))).astype('i1')), ('uv', np.round(U * 65535).astype('<u2')), ('idx', np.array(I, '<u2'))):
        while len(out) % 4: out.append(0)
        q[a] = len(out); out.extend(v.tobytes())
    meta[k] = q; print('DRESS', k, len(I) // 3, 'tris', len(P), 'points', (hi - lo).round(2).tolist())
json.dump({'parts': meta}, open('public/lastbird/dress.json', 'w'), separators=(',', ':')); gzip.GzipFile('public/lastbird/dress.binz', 'wb', 9, mtime=0).write(out); json.dump(slots, open(D + '/slots.json', 'w')); print('SLOTS', len(slots), [os.path.basename(s['c']) for s in slots])
