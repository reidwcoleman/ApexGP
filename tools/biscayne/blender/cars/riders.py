"""People who sit in cars and on bikes: Microsoft Rocketbox avatars (MIT) put into a pose, simplified later by riders_pack.py.
  blender -b -P riders.py -- <rocketbox/avatars> <out dir>        writes <pose>_<avatar>.npz (P, N, UV, mat 0 body 1 head) in metres: hips at 0, facing +z, up +y, left = +x"""
import bpy, sys, os, glob, math, numpy as np
from mathutils import Vector, Matrix, Quaternion
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
JOBS = [('drive', n) for n in 'Male_Adult_03 Business_Female_01 Male_Adult_17 Female_Adult_08 Business_Male_02 Security_Male_01'.split()] + [('scoot', 'Male_Adult_04'), ('moto', 'Sports_Male_04')]
# directions in our frame (x left, y up, z ahead) for each bone, left side; the right one is mirrored
POSE = dict(
    drive=dict(lean=-16, thigh=(.16, .22, .96), calf=(.03, -.62, .78), foot=(0, -.25, .97), hand=(.165, .40, .43), elbow=(.75, -.6, .1), neck=12, fist=1.1),
    scoot=dict(lean=4, thigh=(.20, -.18, .96), calf=(.0, -.98, .18), foot=(.05, -.12, .99), hand=(.275, .175, .245), elbow=(.75, -.55, -.45), neck=-2, fist=1.2),
    moto=dict(lean=43, thigh=(.34, -.22, .92), calf=(-.05, -.80, -.60), foot=(.05, -.45, .89), hand=(.225, .115, .70), elbow=(.8, -.55, .1), neck=-34, fist=1.3))
def run(pose, name):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=glob.glob(f'{SRC}/{name}/*.fbx')[0]); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]; pb = arm.pose.bones; Q = POSE[pose]; upd = bpy.context.view_layer.update; upd(); M = arm.matrix_world
    for m in ms: # opacity cards (hair, lashes) stay
        pass
    B = lambda n: pb[[b.name for b in pb if b.name.endswith(n)][0]]
    pos = lambda b: M @ b.head
    # which way does the avatar face? feet point ahead
    f = pos(B('L Toe0')) - pos(B('L Foot')); f.z = 0; f.normalize(); up = Vector((0, 0, 1)); left = up.cross(f); W = lambda v, s=1: left * (v[0] * s) + up * v[1] + f * v[2]
    def spin(b, q): # turn a bone (and all below) about its head in the world
        upd(); h = pos(b); R = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h); b.matrix = M.inverted() @ (R @ (M @ b.matrix)); upd()
    def aim(b, tip, d): spin(b, (pos(tip) - pos(b)).normalized().rotation_difference(Vector(d).normalized()))
    L0 = math.radians(Q['lean']); 
    for n, k in (('Spine', .4), ('Spine1', .35), ('Spine2', .25)): spin(B(n), Quaternion(left, L0 * k))
    spin(B('Neck'), Quaternion(left, math.radians(Q['neck']) * .5)); spin(B('Head'), Quaternion(left, math.radians(Q['neck']) * .5)); hip = (pos(B('L Thigh')) + pos(B('R Thigh'))) / 2
    for S, s in (('L', 1), ('R', -1)):
        aim(B(f'{S} Thigh'), B(f'{S} Calf'), W(Q['thigh'], s)); aim(B(f'{S} Calf'), B(f'{S} Foot'), W(Q['calf'], s)); aim(B(f'{S} Foot'), B(f'{S} Toe0'), W(Q['foot'], s))
        ua, fa, ha = B(f'{S} UpperArm'), B(f'{S} Forearm'), B(f'{S} Hand'); upd(); a, b = (pos(fa) - pos(ua)).length, (pos(ha) - pos(fa)).length; T = hip + W(Q['hand'], s); sh = pos(ua); d = T - sh; L = min(d.length, (a + b) * .985); d.normalize(); x = (a * a - b * b + L * L) / (2 * L); y = math.sqrt(max(0, a * a - x * x)); po = W(Q['elbow'], s); po = (po - d * po.dot(d)).normalized(); e = sh + d * x + po * y; aim(ua, fa, e - sh); aim(fa, ha, sh + d * L - e)
        fing = [p for p in pb if f'{S} Finger' in p.name]; palm = W((-.15, -.25, .9), s); aim(ha, [p for p in fing if p.name.endswith('Finger2')][0], palm); k = pos([p for p in fing if p.name.endswith('Finger1')][0]) - pos([p for p in fing if p.name.endswith('Finger4')][0]); spin(ha, Quaternion(palm.normalized(), 0)); axis = k.normalized()
        for p in fing:
            n = p.name.split('Finger')[1]
            if n[0] != '0': spin(p, Quaternion(axis, (1 if s > 0 else -1) * -Q['fist'] * (.75 if len(n) == 1 else .62)))
    upd(); dg = bpy.context.evaluated_depsgraph_get(); P, N, U, K = [], [], [], []
    for o in ms:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); X = o.matrix_world; R = X.to_3x3().inverted().transposed(); uv = me.uv_layers[0].data; names = [s.material.name.lower() if s.material else '' for s in o.material_slots]
        for t in me.loop_triangles:
            mt = names[t.material_index] if t.material_index < len(names) else ''; K.append(1 if 'head' in mt else 2 if 'opac' in mt else 0)
            for l, v in zip(t.loops, t.vertices): p = X @ me.vertices[v].co - hip; n = (R @ Vector(me.corner_normals[l].vector)).normalized(); P.append((p.dot(left), p.dot(up), p.dot(f))); N.append((n.dot(left), n.dot(up), n.dot(f))); U.append(tuple(uv[l].uv))
        e.to_mesh_clear()
    P = np.array(P, np.float32).reshape(-1, 3, 3); np.savez(f'{OUT}/{pose}_{name}.npz', P=P, N=np.array(N, np.float32).reshape(-1, 3, 3), UV=np.array(U, np.float32).reshape(-1, 3, 2), mat=np.array(K, np.uint8)); print('RIDER', pose, name, len(P), P.min((0, 1)).round(2), P.max((0, 1)).round(2), set(K))
ONLY = sys.argv[sys.argv.index('--') + 3:] # poses to do again
for j in [j for j in JOBS if not ONLY or j[0] in ONLY]:
    try: run(*j)
    except Exception as e: import traceback; traceback.print_exc()
