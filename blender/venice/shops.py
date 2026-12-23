"""Eight shop windows of Venice, modelled and lit in Blender, seen square on. blender -b -P blender/venice/shops.py -> assets-src/venice/shops/w0..7.png"""
import bpy, math, random, os
from mathutils import Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); OUT = ROOT + '/assets-src/venice/shops/'; r = random.Random(5)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in p.devices]; sc.cycles.device = 'GPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 10; sc.render.resolution_x = sc.render.resolution_y = 512; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = -1.55
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); c.data.type = 'PERSP'; c.data.lens = 60; c.location = (0, -4.0, 1.0); c.rotation_euler = (math.pi / 2, 0, 0); sc.camera = c; c.data.sensor_width = 30; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .12
def mat(c, rough=.5, metal=0, trans=0, noise=0, emit=0, bump=0):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Transmission Weight'].default_value = trans; t = m.node_tree
    if emit: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = emit
    if noise:
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = noise; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value = (*[v * .45 for v in c], 1); x.inputs[7].default_value = (*[min(1, v * 1.3) for v in c], 1); t.links.new(n.outputs[0], x.inputs[0]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    if bump: n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = bump; bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .25; t.links.new(n.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal'])
    return m
def mesh(V, F, m, at=(0, 0, 0), rot=(0, 0, 0), sub=0, solid=0):
    me = bpy.data.meshes.new('o'); me.from_pydata([tuple(v) for v in V], [], F); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = rot; me.materials.append(m); [setattr(p, 'use_smooth', True) for p in me.polygons]
    if solid: s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = solid
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    return o
def box(c, s, m, bev=.006, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(location=False, rotation=False); o.data.materials.append(m)
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3; [setattr(p, 'use_smooth', True) for p in o.data.polygons]
    return o
def lathe(prof, m, at, k=40, solid=0): V = [(math.cos(i / k * 6.28319) * q, math.sin(i / k * 6.28319) * q, z) for i in range(k) for q, z in prof]; n = len(prof); return mesh(V, [(i * n + j, ((i + 1) % k) * n + j, ((i + 1) % k) * n + j + 1, i * n + j + 1) for i in range(k) for j in range(n - 1)], m, at, solid=solid)
def ball(c, s, m, rot=(0, 0, 0)): bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=c, rotation=rot, segments=24, ring_count=14); o = bpy.context.object; o.scale = s if hasattr(s, '__len__') else (s, s, s); o.data.materials.append(m); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
def area(at, to, size, e, c=(1, .82, .6)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = c; o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
def room(back, floor, shelves=(), shelf=None, e=26, sides=None):
    box((0, .85, 1), (2.6, .04, 2.6), back, 0); box((0, .2, -.03), (2.6, 1.6, .06), floor, 0); [box((s * 1.08, .2, 1), (.06, 1.5, 2.4), sides or back, 0) for s in (-1, 1)]; box((0, .2, 2.03), (2.6, 1.6, .06), back, 0)
    for z in shelves: box((0, .5, z), (2.1, .55, .03), shelf or floor, .004)
    for x in (-.65, 0, .65): area((x, -.35, 1.95), (x, .55, .7), .12, e); area((x * 1.2, -.8, 1.6), (x, .6, .8), .5, e * .35, (1, .9, .78))
C = lambda: r.choice
def feather(at, a, L, m, w=.05):
    V, F = [], []; n = 9
    for i in range(n): t = i / (n - 1); x = math.sin(a) * L * t + .10 * math.sin(a) * t * t; z = math.cos(a) * L * t - .16 * L * t * t; q = w * math.sin(math.pi * min(1, t * .93 + .07)) ** .7; px, pz = math.cos(a), -math.sin(a); V += [(x - px * q, .02 * math.sin(t * 9), z - pz * q), (x + px * q, .03 * t, z + pz * q)]
    F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)]; mesh(V, F, m, at)
def mask(at, s, face, trim, kind):
    N, K = 30, 34; V, F = [], []
    for j in range(K):
        v = j / (K - 1) * 2 - 1
        for i in range(N):
            u = i / (N - 1) * 2 - 1; w = math.sqrt(max(0, 1 - (abs(v) ** 2.3))) * (.80 if v > 0 else .80 - .20 * abs(v)); x = u * w; d = math.sqrt(max(0, 1 - u * u * .92)) * .62 * math.sqrt(max(0, 1 - v * v * .8)); nose = math.exp(-(x / .10) ** 2) * math.exp(-((v + .10) / .27) ** 2) * (.30 if kind != 1 else .95) * (1 if v < .28 else .4); brow = .07 * math.exp(-((v - .33) / .09) ** 2) * math.exp(-((abs(x) - .33) / .22) ** 2); eye = -.16 * math.exp(-((v - .16) / .10) ** 2) * math.exp(-((abs(x) - .33) / .17) ** 2); lip = .08 * math.exp(-((v + .52) / .055) ** 2) * math.exp(-(x / .20) ** 2) + .07 * math.exp(-((v + .63) / .05) ** 2) * math.exp(-(x / .16) ** 2); ck = .06 * math.exp(-((v + .2) / .2) ** 2) * math.exp(-((abs(x) - .45) / .16) ** 2); V.append((x, -(d + nose + brow + eye + lip + ck), v * 1.25))
    hole = lambda i, j: (lambda u, v: ((abs(u * math.sqrt(max(0, 1 - abs(v) ** 2.3)) * .8) - .33) / .15) ** 2 + ((v - .16) / .055) ** 2 < 1)(i / (N - 1) * 2 - 1, j / (K - 1) * 2 - 1)
    for j in range(K - 1):
        for i in range(N - 1):
            if hole(i + .5, j + .5) or (kind == 2 and j < K * .42): continue
            F.append((j * N + i, j * N + i + 1, (j + 1) * N + i + 1, (j + 1) * N + i))
    o = mesh([Vector(p) * s for p in V], F, face, at, (r.uniform(-.1, .1), r.uniform(-.12, .12), r.uniform(-.25, .25)), 1, .01 * s); o.data.materials.append(trim); half = r.random()
    for p in o.data.polygons:
        c = p.center / s; e = ((abs(c.x) - .33) / .25) ** 2 + ((c.z / 1.25 - .16) / .125) ** 2
        if e < 1 or abs(c.z / 1.25 + .57) < .075 and abs(c.x) < .2 or (half < .4 and (int((c.x + 5) * 5) + int((c.z + 5) * 5)) % 2 and c.x > 0) or (half > .75 and c.z > .62): p.material_index = 1
    for i in range(22): t = i / 21 * math.pi; ball((at[0] + math.cos(t) * .82 * s, at[1] - .12 * s, at[2] + s * (.25 + math.sin(t) * 1.02)), .035 * s, trim)
def w0():
    room(mat((.10, .012, .02), .8, noise=5), mat((.18, .02, .03), .6)); gold = mat((.9, .55, .16), .22, 1); fc = [mat((.86, .82, .74), .35), mat((.9, .6, .2), .25, 1), mat((.75, .05, .07), .3), mat((.05, .05, .06), .3), mat((.10, .22, .42), .3), mat((.8, .78, .8), .2, .8)]; fe = [mat(c, .8) for c in ((.8, .05, .08), (.9, .88, .85), (.04, .04, .05), (.1, .3, .5), (.5, .1, .4), (.9, .6, .1))]
    for j in range(4):
        for i in range(5):
            at = (-.80 + i * .40 + (j % 2) * .05 + r.uniform(-.03, .03), .42 + r.uniform(-.1, .1), .26 + j * .47); mask(at, .135 + .02 * r.random(), r.choice(fc), gold if r.random() < .7 else r.choice(fc), r.choice([0, 0, 0, 1, 2]))
            if r.random() < .6: [feather((at[0] + r.uniform(-.08, .08), at[1] + .02, at[2] + .12), r.uniform(-1, 1), r.uniform(.16, .30), r.choice(fe)) for _ in range(9)]
def w1():
    room(mat((.75, .74, .7), .5), mat((.8, .8, .78), .1), (.62, 1.18, 1.66), mat((.8, .9, .9), .03, 0, .7), 30); cs = ((.02, .12, .7), (.75, .02, .03), (.02, .5, .3), (.9, .45, .02), (.5, .04, .5), (.05, .5, .6), (.9, .85, .8))
    for z in (0, .64, 1.2, 1.68):
        x = -.92
        while x < .92:
            c = r.choice(cs); m = mat(c, .02, 0, .85) if r.random() < .7 else mat(c, .08, noise=9); h = r.uniform(.2, .42) * (.65 if z > 1.6 else 1); w = r.uniform(.05, .1); k = r.random(); pf = [(w * .7, 0), (w * .75, .01), (w * .2, h * .25), (w * .2, h * .45), (w, h * .6), (w * 1.05, h)] if k < .35 else [(w * .5, 0), (w * 1.1, h * .3), (w * .9, h * .6), (w * .3, h * .85), (w * .6, h)] if k < .75 else [(w * .8, 0), (w * 1.3, h * .25), (w * 1.35, h * .4)]
            lathe(pf, m, (x, r.uniform(.3, .6), z + .02), solid=.006); x += w * 2.4 + .02
    for _ in range(60): ball((r.uniform(-.9, .9), r.uniform(-.1, .2), .03), r.uniform(.018, .034), mat(r.choice(cs), .05, 0, .5))
def w2():
    wood = mat((.16, .075, .03), .5, noise=3); room(mat((.24, .12, .06), .6, noise=4), wood, (.5, 1.0, 1.5), wood, 34); cs = ((.32, .12, .04), (.5, .22, .07), (.12, .04, .02), (.03, .03, .03), (.42, .05, .04), (.6, .4, .2), (.08, .14, .10))
    for z in (0, .52, 1.02, 1.52):
        x = -.88
        while x < .82:
            m = mat(r.choice(cs), .38, bump=60, noise=3); w, h, d = r.uniform(.22, .36), r.uniform(.17, .28), .12; box((x + w / 2, .42, z + h / 2 + .01), (w, d, h), m, .03, (0, 0, r.uniform(-.2, .2))); box((x + w / 2, .355, z + h * .72), (w * .98, .02, h * .55), m, .012); ball((x + w / 2, .34, z + h * .5), (.018, .008, .014), mat((.8, .6, .25), .2, 1))
            bpy.ops.mesh.primitive_torus_add(major_radius=w * .27, minor_radius=.009, location=(x + w / 2, .42, z + h + .01), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(m); x += w + .05
    for i in range(9): bpy.ops.mesh.primitive_torus_add(major_radius=.05, minor_radius=.014, location=(-.8 + i * .2, .05, .02)); o = bpy.context.object; o.scale = (1, 1, 1.6); o.data.materials.append(mat(r.choice(cs), .4))
def w3():
    room(mat((.55, .5, .42), .5), mat((.75, .73, .7), .12), (.42, .84, 1.26, 1.66), mat((.85, .92, .92), .02, 0, .8), 36); tray = mat((.8, .8, .8), .2, 1); ps = [((.75, .42, .14), .55), ((.9, .8, .62), .6), ((.2, .08, .04), .35), ((.95, .9, .86), .5), ((.8, .15, .2), .25), ((.55, .66, .25), .5)]
    for z in (.0, .43, .85, 1.27, 1.67):
        for t in range(4):
            c0 = -.78 + t * .52; box((c0, .36, z + .025), (.46, .5, .012), tray, .003); c, q = r.choice(ps); m = mat(c, q, noise=14, bump=30); top = mat((.95, .92, .88), .3) if r.random() < .5 else mat((.7, .04, .06), .15); k = r.random()
            for i in range(5):
                for j in range(4):
                    p = (c0 - .17 + i * .085, .17 + j * .115, z + .06)
                    if k < .35: ball(p, (.040, .046, .030), m); ball((p[0], p[1], p[2] + .026), (.017, .017, .013), top)
                    elif k < .65: o = ball(p, (.022, .055, .022), m, (0, 0, .4))
                    else: box(p, (.066, .085, .05), m, .008); box((p[0], p[1], p[2] + .028), (.067, .086, .010), top, .004)
def w4():
    v = mat((.03, .05, .12), .9); room(mat((.05, .07, .15), .85), v, (), None, 44); gold, sil = mat((.95, .62, .2), .12, 1), mat((.9, .9, .92), .08, 1); gem = [mat(c, .02, 0, .8) for c in ((.8, .02, .05), (.02, .3, .1), (.02, .1, .7), (.95, .95, 1))]
    for x, z, h in ((-.62, .0, 1.15), (0, 0, 1.45), (.62, 0, 1.05)):
        skin = mat((.80, .76, .68), .8); o = lathe([(.16, 0), (.15, .2), (.19, h * .55), (.17, h * .68), (.075, h * .78), (.07, h * .95), (.0, h * .96)], skin, (x, .5, z)); o.scale = (1.15, .62, 1); k = 26; g = r.choice([gold, sil])
        for q, n in ((.13, k), (.165, k)): [ball((x + math.sin(a := -1.75 + 3.5 * i / n) * q * 1.12, .5 - .115 - .02 * math.cos(a), h * .70 - math.cos(a) * q * 1.15 + .02), .010 if q < .15 else .013, g if i % 3 else r.choice(gem)) for i in range(n + 1)]
    for i in range(16): x, y = -.85 + (i % 8) * .243, .02 + (i // 8) * .2; box((x, y, .05), (.13, .13, .07), mat((.75, .72, .66), .8), .02); bpy.ops.mesh.primitive_torus_add(major_radius=.024, minor_radius=.004, location=(x, y, .105), rotation=(1.2, 0, 0)); bpy.context.object.data.materials.append(gold if i % 2 else sil); ball((x, y - .008, .13), .009, r.choice(gem))
def w5():
    wood = mat((.14, .07, .03), .5, noise=3); room(mat((.10, .055, .03), .7, noise=3), wood, (.5, .98, 1.46), wood, 32); gl = [mat(c, .03, 0, .8) for c in ((.02, .10, .03), (.01, .04, .02), (.3, .12, .02), (.8, .8, .7))]; oil = mat((.6, .5, .05), .04, 0, .5); lab = [mat(c, .7, noise=20) for c in ((.8, .76, .62), (.7, .1, .08), (.85, .85, .82), (.1, .1, .12), (.7, .5, .15))]
    for z in (0, .52, 1.0, 1.48):
        for i in range(15):
            x = -.92 + i * .131; h = r.uniform(.30, .37); w = r.uniform(.036, .044); g = oil if r.random() < .15 else r.choice(gl); lathe([(0, 0), (w, .004), (w, h * .58), (w * .9, h * .64), (w * .35, h * .76), (w * .33, h * .96), (w * .4, h * .97), (w * .4, h), (0, h)], g, (x, .42, z + .02), 24); lathe([(w * 1.02, h * .16), (w * 1.02, h * .46)], r.choice(lab), (x, .42, z + .02), 24); lathe([(w * .38, h * .82), (w * .42, h * 1.01), (0, h * 1.012)], r.choice(lab), (x, .42, z + .02), 16)
    for i in range(7): lathe([(0, 0), (.03, .01), (.042, .08), (.042, .3), (.03, .37), (0, .38)], mat((.42, .10, .07), .6, noise=30, bump=30), (-.75 + i * .25, .12, 1.62), 20)
def w6():
    wood = mat((.2, .11, .05), .5, noise=3); room(mat((.28, .2, .13), .7), wood, (.46, .92, 1.38), wood, 34)
    for z in (0, .48, .94, 1.40):
        x = -.96
        while x < .94:
            w, h = r.uniform(.022, .06), r.uniform(.22, .36); c = r.choice(((.45, .06, .05), (.06, .12, .25), (.08, .2, .12), (.6, .45, .22), (.75, .7, .6), (.1, .09, .08), (.5, .3, .1))); box((x + w / 2, .48, z + h / 2 + .015), (w, .2, h), mat(c, .5, bump=80), .004, (0, r.choice([0, 0, 0, .06]), 0)); [box((x + w / 2, .378, z + h * q), (w * .94, .004, .008), mat((.85, .62, .25), .25, 1), 0) for q in (.2, .8)] if r.random() < .6 else None; x += w + .003
    for i in range(6): x = -.78 + i * .31; o = box((x, .06, .17), (.22, .02, .29), mat(r.choice(((.7, .25, .12), (.12, .3, .45), (.75, .65, .45), (.2, .35, .2))), .5, noise=11), .003, (-.25, 0, r.uniform(-.1, .1)))
def w7():
    gr = mat((.03, .12, .06), .6); room(mat((.5, .45, .35), .6), mat((.2, .13, .07), .6, noise=4), (), None, 40); cr = mat((.35, .2, .09), .7, noise=6); fr = [((.8, .05, .03), .035), ((.9, .45, .02), .045), ((.85, .75, .1), .043), ((.35, .5, .06), .045), ((.25, .02, .08), .024), ((.7, .1, .12), .022), ((.5, .06, .3), .04), ((.12, .3, .06), .04)]
    for j in range(4):
        for i in range(4):
            x, y, z = -.75 + i * .5, .05 + j * .23, .06 + j * .42; box((x, y, z), (.46, .30, .03), cr, .003, (.5, 0, 0)); [box((x + s * .225, y, z + .05), (.012, .30, .10), cr, .002, (.5, 0, 0)) for s in (-1, 1)]; box((x, y - .15, z - .02), (.46, .012, .10), cr, .002, (.5, 0, 0)); c, s = r.choice(fr); m = [mat(tuple(min(1, max(0, v * r.uniform(.8, 1.2))) for v in c), .3) for _ in range(3)]; n = int(.40 / (s * 1.95)); k = int(.27 / (s * 1.8))
            for a in range(n):
                for b in range(k): q = (b / max(1, k - 1) - .5) * .24; ball((x - .19 + (a + .5) * .38 / n + r.uniform(-.004, .004), y + q * .88, z + .05 + q * .48 + r.uniform(0, .012)), s, r.choice(m))
for i, f in enumerate((w0, w1, w2, w3, w4, w5, w6, w7)): reset(); f(); bpy.context.scene.render.filepath = OUT + f'w{i}.png'; bpy.ops.render.render(write_still=True); print('SHOP', i, flush=True)
