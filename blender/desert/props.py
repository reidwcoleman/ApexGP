# Stones and plants of the desert out of the scans: rocks cut down to a few hundred faces, plants photographed on to cards.
#   blender -b -P blender/desert/props.py     -> assets-src/desert/build/rocks.npz, assets-src/desert/surf/{rockA,rockB,rockC,plantsA,plantsB}_{c,n}.png
import bpy, sys, os, math
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); sys.path.insert(0, ROOT + '/assets-src/venice/blpy'); import cv2
A = ROOT + '/assets-src/desert/'; OUT = A + 'surf/'; os.makedirs(OUT, exist_ok=True); sc = None
def fresh():
    global sc
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def load(n): bpy.ops.import_scene.gltf(filepath=f'{A}models/{n}/{n}.gltf'); return [o for o in sc.objects if o.type == 'MESH']
def tex(n, k): d = f'{A}models/{n}/textures/'; return next(d + f for f in sorted(os.listdir(d)) if k in f)
R = {}
for layer, n, faces in (('rockA', 'namaqualand_boulder_02', (900, 220)), ('rockB', 'namaqualand_boulder_03', (900, 220, 70)), ('rockA', 'namaqualand_boulder_04', ()), ('rockC', 'namaqualand_cliff_02', (3600, 1100))):
    if not faces or 'plants' in sys.argv: continue
    fresh(); o = load(n)[0]; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); full = len(o.data.polygons)
    for q, f in enumerate(faces):
        d = o.copy(); d.data = o.data.copy(); sc.collection.objects.link(d); md = d.modifiers.new('d', 'DECIMATE'); md.ratio = f / full; md.use_collapse_triangulate = True; me = d.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); L = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', L); V = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', V); P = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); N = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); U = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)
        key = np.c_[V[L], np.round(U[L] * 4096).astype(int)]; u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); first = np.zeros(len(u), int); first[inv] = np.arange(len(L)); vi = V[L][first]; mid = (P.min(0) + P.max(0)) / 2; mid[2] = P[:, 2].min()
        k = f'{layer}{q}'; R[k + '_p'] = P[vi] - mid; R[k + '_n'] = N[vi]; R[k + '_u'] = U[L][first]; R[k + '_f'] = inv.reshape(-1, 3); print('ROCK', k, len(inv) // 3, 'faces', np.ptp(P, 0).round(2)); d.hide_set(True)
    c = cv2.imread(tex(n, 'diff')); nn = cv2.imread(tex(n, 'nor')); ar = [f for f in os.listdir(f'{A}models/{n}/textures') if 'arm' in f or 'rough' in f]; r = cv2.imread(f'{A}models/{n}/textures/{ar[0]}'); rough = r[..., 1] if 'arm' in ar[0] else r[..., 1]
    lab = cv2.GaussianBlur(c, (0, 0), 90).astype(np.float32); cv2.imwrite(OUT + layer + '_c.png', cv2.resize(c, (1024, 1024))); cv2.imwrite(OUT + layer + '_n.png', cv2.resize(np.dstack([rough, nn[..., 1], nn[..., 2]]), (1024, 1024)))
R and np.savez(A + 'build/rocks.npz', **R)
# ---- plants
N = 512
def setup():
    global MN, cy
    sc.render.engine = 'CYCLES'; cy = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    cy.device = 'GPU'; cy.samples = 48; cy.use_denoising = False; sc.render.film_transparent = True; cy.transparent_max_bounces = 24; sc.render.resolution_x = sc.render.resolution_y = N; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.
def card(n, pick, yaw=0., zoom=1., squash=1.):
    """one plant from the side: its colour with a little of its own shade, and which way its leaves face"""
    fresh(); setup(); ob = load(n)
    if n == 'grass_medium_02':      # a full tuft: the biggest of them, three times over
        big = max(ob, key=lambda o: o.dimensions.z); [bpy.data.objects.remove(o) for o in ob if o != big]; big.location = (0, 0, 0); ob = [big]
        for q in range(5): d = big.copy(); d.rotation_mode = 'XYZ'; d.rotation_euler[2] += 1.2 * q + .7; d.location = (.05 * math.cos(q * 2.4), .05 * math.sin(q * 2.4), 0); d.scale = [v * (.75 + .07 * q) for v in d.scale]; sc.collection.objects.link(d); ob.append(d)
        bpy.context.view_layer.update()
    keep = [ob[i] for i in pick] if pick else ob
    for o in ob:
        if o not in keep: o.hide_render = True
    P = np.array([o.matrix_world @ v.co for o in keep for v in o.data.vertices]) if len(keep) < 3 else np.vstack([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in keep]); c, s = math.cos(yaw), math.sin(yaw); X = P[:, 0] * c + P[:, 1] * s; x0, x1, z0, z1 = X.min(), X.max(), P[:, 2].min(), P[:, 2].max(); S = max(x1 - x0, z1 - z0) * 1.03 / zoom; cx, cz = (x0 + x1) / 2, z0 + S / 2 - S * .012
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = S; cam.clip_end = 100; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; back = np.array([s, -c]) * 30; co.location = (cx * c + back[0], cx * s + back[1], cz); co.rotation_euler = (math.pi / 2, 0, yaw); out = []
    sun = bpy.data.lights.new('s', 'SUN'); sun.energy = .9; so = bpy.data.objects.new('s', sun); sc.collection.objects.link(so); so.rotation_euler = (.5, 0, yaw + .3)
    mats = {m for o in keep for m in o.data.materials if m}
    for pas in 'cn':
        for m in mats:
            nt = m.node_tree; o_ = next(q for q in nt.nodes if q.type == 'OUTPUT_MATERIAL'); b = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); al = b.inputs['Alpha'].links[0].from_socket if b.inputs['Alpha'].links else None; bc = b.inputs['Base Color'].links[0].from_socket if b.inputs['Base Color'].links else None
            if n in ('wild_rooibos_bush', 'searsia_burchellii', 'grass_medium_02') and bc:      # (these come without a cut-out: their leaves lie on black)
                sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(bc, sp.inputs[0]); m1 = nt.nodes.new('ShaderNodeMath'); m1.operation = 'MAXIMUM'; nt.links.new(sp.outputs[0], m1.inputs[0]); nt.links.new(sp.outputs[1], m1.inputs[1]); m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'GREATER_THAN'; m2.inputs[1].default_value = .012; nt.links.new(m1.outputs[0], m2.inputs[0]); al = m2.outputs[0]
            if pas == 'c': e = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(bc, e.inputs[0]) if bc else None
            else:
                e = nt.nodes.new('ShaderNodeEmission'); g = nt.nodes.new('ShaderNodeNewGeometry'); vt = nt.nodes.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'; ma = nt.nodes.new('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = (.5, .5, -.5); ma.inputs[2].default_value = (.5, .5, .5); nt.links.new(g.outputs['Normal'], vt.inputs[0]); nt.links.new(vt.outputs[0], ma.inputs[0]); nt.links.new(ma.outputs[0], e.inputs[0])
            if al: t = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(al, mx.inputs[0]); nt.links.new(t.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o_.inputs[0])
            else: nt.links.new(e.outputs[0], o_.inputs[0])
        cy.samples = 64 if pas == 'c' else 24; f = A + f'build/card_{pas}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); out.append(cv2.imread(f, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535)
    print('CARD', n, 'wide', round(x1 - x0, 2), 'high', round(z1 - z0, 2), 'cover', out[0][..., 3].mean().round(2)); return out
def bleed(c, a):
    w = a.copy(); q = c * a[..., None]
    for s in (2, 4, 8, 16, 32, 64): b, bw = cv2.GaussianBlur(q, (0, 0), s), cv2.GaussianBlur(w, (0, 0), s); k = np.clip(1 - w, 0, 1); q = q + b / np.maximum(bw, 1e-4)[..., None] * (np.clip(bw * 20, 0, 1) * k)[..., None]; w = np.clip(w + np.clip(bw * 20, 0, 1) * k, 0, 1)
    return q / np.maximum(w, 1e-4)[..., None]
SH = dict(plantsA=[('searsia_lucida', [0]), ('wild_rooibos_bush', [0]), ('grass_medium_02', None), ('othonna_cerarioides', [0])], plantsB=[('searsia_burchellii', [0]), ('quiver_tree_01', None), ('dead_quiver_trunk', None), ('searsia_burchellii', [1])])
for name, L in SH.items():
    C, NN = np.zeros((2 * N, 2 * N, 4), np.float32), np.zeros((2 * N, 2 * N, 3), np.float32)
    for i, (n, pick) in enumerate(L):
        c, nr = card(n, pick, .4 * i); a = c[..., 3]; al = np.clip(a, 1e-4, 1)[..., None]; rgb = bleed(np.clip(c[..., :3] / al, 0, 1), a); rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055); y, x = (i // 2) * N, (i % 2) * N; m = np.zeros((N, N), np.float32); m[3:, 3:-3] = 1; C[y:y + N, x:x + N] = np.dstack([rgb, a * m]); nn = bleed(np.clip(nr[..., :3] / al, 0, 1), a); NN[y:y + N, x:x + N] = np.dstack([np.full((N, N), .75, np.float32), nn[..., 1], nn[..., 2]])
    cv2.imwrite(f'{OUT}{name}_c.png', (np.clip(C, 0, 1) * 255 + .5).astype(np.uint8)); cv2.imwrite(f'{OUT}{name}_n.png', (np.clip(NN, 0, 1) * 255 + .5).astype(np.uint8))
X = np.hstack([cv2.imread(f'{OUT}{k}_c.png', -1) for k in ('plantsA', 'plantsB')]).astype(np.float32); al = X[..., 3:] / 255; cv2.imwrite(A + 'build/plants_sheet.jpg', X[..., :3] * al + np.array([150, 170, 200]) * (1 - al)); print('done')
