"""The people in the stands: photographs of Microsoft's Rocketbox avatars (MIT) sitting, clapping, cheering and taking pictures.
blender -b -P tools/passo/blender/crowd.py -- <rocketbox folder> [n]   -> public/passo/crowd.webp   16 people across, 4 poses down (sit, sit clapping, stand arms down, stand arms up), 96 x 160 each, alpha cut-out"""
import bpy, os, sys, math, glob, subprocess
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; SRC = a[0]; N = int(a[1]) if len(a) > 1 else 16
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); TMP = os.environ.get('CROWD_TMP', '/tmp/pn_crowd'); os.makedirs(TMP, exist_ok=True); CW, CH, K = 96, 160, 2
arm = None; WHO = ['Male_Adult_01', 'Female_Adult_01', 'Male_Adult_04', 'Sports_Male_02', 'Female_Adult_03', 'Male_Adult_07', 'Male_Adult_09', 'Female_Adult_05', 'Female_Adult_04', 'Male_Adult_11', 'Male_Adult_13', 'Female_Adult_02', 'Male_Adult_15', 'Sports_Male_04', 'Female_Adult_06', 'Male_Adult_16'][:N]
sc = None
def fbx(p):
    was = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=p, use_anim=True, ignore_leaf_bones=False); return [o for o in bpy.data.objects if o not in was]
ONLY = os.environ.get('ONLY')   # ONLY=8,9 photographs just those again
for n, who in enumerate(WHO):
    if ONLY and str(n) not in ONLY.split(','): continue
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = CW * K, CH * K; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.eevee.taa_render_samples = 16
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .72
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 1.25; s.angle = .4; so = bpy.data.objects.new('s', s); so.rotation_euler = (.75, .1, .3); sc.collection.objects.link(so)
    d = os.path.join(SRC, 'avatars', who); objs = fbx(glob.glob(d + '/*.fbx')[0]); arm = next(o for o in objs if o.type == 'ARMATURE')
    for o in objs:
        if o.type != 'MESH': continue
        for sl in o.material_slots:
            m = sl.material; m.use_nodes = True; nt = m.node_tree; b = next((q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'), None); kind = 'head' if 'head' in m.name.lower() else 'opacity' if 'opac' in m.name.lower() else 'body'; f = glob.glob(f'{d}/*{kind}_color.tga') or glob.glob(f'{d}/*body_color.tga')
            nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = .9; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f[0]); nt.links.new(t.outputs[0], b.inputs['Base Color']); nt.links.new(b.outputs[0], out.inputs[0])
            if kind == 'opacity': nt.links.new(t.outputs[1], b.inputs['Alpha'])
    g = 'f' if 'Female' in who else 'm'; POSE = [(f'{g}_sit_chair_idle_look_around', .15 + .05 * (n % 9)), (f'{g}_sit_chair_breathe_01', .3), (f'{g}_claphands_0{1 + n % 2}', .3 + .04 * (n % 5)), (f'{g}_{["cheer_01", "cheer_03", "wave_01", "cheer_04", "cheer_05", "take_picture", "cheer_01", "wave_02"][n % 8]}', .42)]
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    for k, (an, at) in enumerate(POSE):
        got = fbx(os.path.join(SRC, 'anims', an + '.max.fbx')); src = next(o for o in got if o.type == 'ARMATURE'); act = src.animation_data.action
        for pb in arm.pose.bones:   # every joint turned as the acted one is (their rest poses differ, so the keys cannot be shared)
            for c in list(pb.constraints): pb.constraints.remove(c)
            if pb.name in src.pose.bones:
                for t in ['COPY_ROTATION'] + (['COPY_LOCATION'] if pb.name.endswith('Pelvis') else []): c = pb.constraints.new(t); c.target = src; c.subtarget = pb.name
        for o in got: o.hide_render = True
        f0, f1 = act.frame_range; best = int(f0 + (f1 - f0) * at)
        if k == 3 and 'picture' not in an:   # the frame with the hands highest
            hi = -9
            for q in range(12):
                fr = int(f0 + (f1 - f0) * q / 12); sc.frame_set(fr); h = sum((arm.matrix_world @ arm.pose.bones[b].head).z for b in arm.pose.bones.keys() if b.endswith('Hand')); 
                if h > hi: hi, best = h, fr
        sc.frame_set(best); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); P = []
        for o in objs:
            if o.type == 'MESH': e = o.evaluated_get(dg); me = e.to_mesh(); P += [e.matrix_world @ v.co for v in list(me.vertices)[::7]]; e.to_mesh_clear()
        z0 = min(p.z for p in P); z1 = max(p.z for p in P); cx = sum(p.x for p in P) / len(P); cy = sum(p.y for p in P) / len(P)
        u = 1.0 if z1 - z0 < 10 else .01; H = 2.2 / u if u < 1 else 2.2   # the card is 2.2 m tall, feet on its lower edge
        if n == 0: print('POSE', an, best, round(z0, 2), round(z1, 2), round(cx, 2), round(cy, 2))
        cam.ortho_scale = H; cam.clip_end = 100 / u; co.location = (cx, cy - 10 / u, z0 + H / 2 - .02 * H); co.rotation_euler = (math.pi / 2, 0, 0); sc.render.filepath = f'{TMP}/{n}_{k}.png'; bpy.ops.render.render(write_still=True)
        for o in got: bpy.data.objects.remove(o, do_unlink=True)
open(f'{TMP}/sheet.py', 'w').write(f"""
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt
S = np.zeros(({CH} * 4, {CW} * 16, 4), np.float32)
for n in range(16):
    for k in range(4):
        a = np.asarray(Image.open(f"{TMP}/{{n % {N}}}_{{k}}.png").convert("RGBA"), np.float32) / 255; a[..., :3] *= a[..., 3:]; a = a.reshape({CH}, {K}, {CW}, {K}, 4).mean((1, 3)); a[..., :3] /= np.maximum(a[..., 3:], 1e-3)
        i = edt(a[..., 3] < .5, return_distances=False, return_indices=True); a[..., :3] = a[..., :3][i[0], i[1]]; S[k * {CH}:(k + 1) * {CH}, n * {CW}:(n + 1) * {CW}] = a   # colour carried out past the edge, so nothing dark creeps in from far off
Image.fromarray((np.clip(S, 0, 1) * 255).astype(np.uint8), "RGBA").save("{ROOT}/public/passo/crowd.webp", quality=86, method=6, exact=True)
"""); subprocess.run(['python3', '-I', f'{TMP}/sheet.py'], check=True); print('crowd done')
