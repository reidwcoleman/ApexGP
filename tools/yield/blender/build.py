"""blender -b --factory-startup --python build.py -- sedan [look] [fast]   ->  assets-src/yield/<id>.npz + .json, pictures in assets-src/yield/look"""
import sys, os, json, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, kit as K, body, wheel, cars, bpy
av = sys.argv[sys.argv.index('--') + 1:]; ROOT = os.path.abspath(HERE + '/../../..'); OUT = ROOT + '/assets-src/yield/'; os.makedirs(OUT + 'look', exist_ok=True)
COL = dict(plastic=(.018, .018, .019, .62, 0), gloss=(.008, .008, .009, .12, 0), chrome=(.86, .87, .88, .08, 1), glass=(.02, .03, .03, .02, 0), rubber=(.016, .016, .016, .85, 0), under=(.03, .03, .032, .7, .2), inner=(.10, .10, .105, .5, .1), cloth=(.075, .075, .08, .95, 0), dash=(.028, .028, .030, .7, 0), alloy=(.45, .46, .47, .42, 1), rust=(.20, .13, .09, .75, .5), reflector=(.8, .8, .82, .12, 1), lens=(.9, .95, 1, .02, 0), red=(.45, .008, .008, .12, 0), amber=(.8, .25, .02, .15, 0), bulb=(1, .98, .9, .2, 0), plate=(.72, .74, .74, .4, 0), carpet=(.03, .03, .032, 1, 0), disc=(.5, .5, .5, .3, 1), rim=(.55, .56, .58, .25, 1), steel=(.22, .22, .23, .45, 1), belt=(.02, .02, .022, .9, 0), white=(.55, .55, .53, .8, 0), rev=(.8, .8, .8, .15, 0))
def look(id, S, P, N, T, M, I, names, WH):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; mats = []
    for m in K.MATS:
        q = bpy.data.materials.new(m); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; c = COL.get(m, (*S['paint'], .35, 0)); b.inputs['Base Color'].default_value = (*c[:3], 1); b.inputs['Roughness'].default_value = c[3]; b.inputs['Metallic'].default_value = c[4]
        if m == 'paint': b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .04; b.inputs['Metallic'].default_value = .3
        if m in ('glass', 'lens'): b.inputs['Alpha'].default_value = .28 if m == 'glass' else .12
        if m == 'bulb': b.inputs['Emission Color'].default_value = (1, .97, .9, 1); b.inputs['Emission Strength'].default_value = .6
        mats.append(q)
    def obj(P, N, T, M, name):
        me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], T.tolist()); [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index', M[T[:, 0]].astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool)); me.normals_split_custom_set_from_vertices([(n[0], -n[2], n[1]) for n in N]); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
    hide = [a[5:] for a in av if a.startswith('hide=')]; hide = hide[0].split(',') if hide else []; k = np.isin(I, [i for i, n in enumerate(names) if n not in ('wheel', 'tyre', 'caliper') and not any(n.startswith(h) for h in hide)]); t = T[k[T[:, 0]]]; obj(P, N, t, M, 'car'); w = np.isin(I, [names.index(n) for n in ('wheel', 'tyre', 'caliper')]); t = T[w[T[:, 0]]]
    for (c) in WH: s = np.sign(c[0]); obj(P * [s, 1, 1] + c, N * [s, 1, 1], t if s > 0 else t[:, ::-1], M, 'w')
    me = bpy.data.meshes.new('g'); me.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('g', me); gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.20, .19, .18, 1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7; me.materials.append(gm); sc.collection.objects.link(g)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; n = wd.node_tree; e = n.nodes.new('ShaderNodeTexEnvironment'); p = ROOT + '/assets-src/yield/env.hdr'
    bg = n.nodes['Background']
    if os.path.exists(p): e.image = bpy.data.images.load(p); n.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1.1
    else: bg.inputs[0].default_value = (.6, .7, .85, 1)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.engine = 'CYCLES'; sc.cycles.samples = 14; sc.cycles.use_denoising = True
    try: bpy.ops.preferences.addon_enable(module='cycles'); pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in pr.devices]; sc.cycles.device = 'GPU'
    except Exception as x: print(x)
    sc.render.resolution_x, sc.render.resolution_y = 960, 540; sc.view_settings.view_transform = 'AgX'; from mathutils import Vector
    V = dict(f=((3.6, 1.35, 5.2), (0, .62, .1), 42), r=((-3.7, 1.7, -5.0), (0, .66, -.1), 42), s=((8.5, .9, 0), (0, .68, 0), 50), b=((1.6, 2.1, 4.1), (0, .7, 1.3), 36), i=((.95, 1.15, -.75), (-.1, .85, .7), 20), n=((.0, .75, 6.2), (0, .68, 0), 50), t=((0, .8, -6.4), (0, .7, 0), 50), c=((1.9, 1.0, 3.3), (.6, .6, 1.9), 42), u=((2.0, .15, 3.6), (0, .4, .5), 30))
    for v in next((a[5:] for a in av if a.startswith('view=')), 'f,r,s').split(','):
        e, t, l = V[v]; z = S.get('zoom', 1) if v in 'frsnt' else 1; e = np.array(e) * [z, 1, z]; cam.location = (e[0], -e[2], e[1]); d = Vector((t[0] - e[0], -(t[2] - e[2]), t[1] - e[1])); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = l; sc.render.filepath = OUT + f'look/{id}_{v}.png'; bpy.ops.render.render(write_still=True)
if 'lo' in av: K.LO = 2.1
for id in av[0].split(','):
    t0 = time.time(); S = cars.CARS[id]; I_ = body.build(S); R, W, r = S['wheel']; wheel.wheel(R, W, r, S['wheels']); P, N, T, M, I, names = K.gather(); P[~np.isin(I, [names.index(k) for k in ('wheel', 'tyre', 'caliper')]), 1] += S.get('lift', 0); n = I_['nodes']; tris = len(T); print(id, 'vertices', len(P), 'triangles', tris, 'nodes', len(n['pos']), 'beams', len(n['beams']) + sum(len(j['beams']) for j in n['joints']), 'tris', len(n['tris']), 'kg', round(sum(n['mass'])), '%.1fs' % (time.time() - t0)); print({k: int((I == i).sum()) for i, k in enumerate(names)})
    bad = ~np.isfinite(P).all(1); print('bad', bad.sum()) if bad.any() else None
    if 'fast' not in av:
        w = np.isin(I, [names.index(k) for k in ('wheel', 'tyre', 'caliper')]); tw = w[T[:, 0]]; O = np.ones(len(P)); ao = K.occlusion(P[~w], N[~w], (np.cumsum(~w) - 1)[T[~tw]], M[~w]); O[~w] = ao; O[w] = K.occlusion(P[w], N[w], (np.cumsum(w) - 1)[T[tw]], M[w], far=.3, ground=False); sf = '_lo' if 'lo' in av else ''; np.savez(OUT + id + sf + '.npz', P=P.astype(np.float32), N=N.astype(np.float32), T=T.astype(np.uint32), M=M.astype(np.uint8), I=I.astype(np.uint8), O=O.astype(np.float32)); n.update(parts=names, name=S['name'], id=id, paint=S['paint'], W=S['W'], drive=S.get('drive', 'fwd'), nose=S['noseZ'], tail=S['tailZ'], steerC=[list(map(float, v)) for v in I_['wheelC']]); json.dump(n, open(OUT + id + sf + '.json', 'w')); print('occlusion %.1fs' % (time.time() - t0))
    if 'look' in av: look(id, S, P, N, T, M, I, names, [w['c'] for w in n['wheels']])
