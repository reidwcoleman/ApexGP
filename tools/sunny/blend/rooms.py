"""The rooms round the maps: each is built huge about the table and photographed all round, out of focus. blender -b -P rooms.py -- OUT [name]"""
import bpy, math, sys, random
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]; ONLY = sys.argv[sys.argv.index('--') + 2:]
def lin(h): h = h.lstrip('#'); return tuple((lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)
def mat(c, rough=.7, glow=0, metal=0):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(c); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if glow: b.inputs['Emission Color'].default_value = lin(c); b.inputs['Emission Strength'].default_value = glow
    return m
def box(x0, y0, z0, x1, y1, z1, c, bev=.02, **k):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(location=False, rotation=False)
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 2
    o.data.materials.append(c if not isinstance(c, str) else mat(c, **k)); return o
def ball(p, r, c, sc=(1, 1, 1), **k): bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p, segments=20, ring_count=12); o = bpy.context.object; o.scale = sc; bpy.ops.object.shade_smooth(); o.data.materials.append(mat(c, **k)); return o
def cyl(p, r, h, c, r2=None, **k): bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, location=(p[0], p[1], p[2] + h / 2), vertices=28); o = bpy.context.object; bpy.ops.object.shade_smooth_by_angle(); o.data.materials.append(mat(c, **k)); return o
def area(p, to, w, e, c): bpy.ops.object.light_add(type='AREA', location=p); l = bpy.context.object; l.data.size = w; l.data.energy = e; l.data.color = lin(c)[:3]; l.rotation_euler = (Vector(to) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); l.visible_camera = False
def sun(rot, e, c, a=.03): bpy.ops.object.light_add(type='SUN', rotation=[math.radians(x) for x in rot]); l = bpy.context.object.data; l.energy = e; l.color = lin(c)[:3]; l.angle = a
def shell(w, d, h, wall, floor, ceil='#f6f1e8'):
    box(-w, -d, -.1, w, d, 0, floor, 0); box(-w, -d, h, w, d, h + .1, ceil, 0); [box(-w - .1, -d, 0, -w, d, h, wall, 0), box(w, -d, 0, w + .1, d, h, wall, 0)]; box(-w, -d - .1, 0, w, -d, h, wall, 0)
def window(x0, x1, z0, z1, y, d, h, wall, sky, bars=2, frame='#fbf6ea', w=9):
    """the far wall (y), with a window in it"""
    box(-w, y, 0, x0, y + .1, h, wall, 0); box(x1, y, 0, w, y + .1, h, wall, 0); box(x0, y, 0, x1, y + .1, z0, wall, 0); box(x0, y, z1, x1, y + .1, h, wall, 0)
    for i in range(bars + 1): x = x0 + (x1 - x0) * i / bars; box(x - .035, y - .04, z0, x + .035, y + .06, z1, frame)
    for z in (z0, (z0 + z1) / 2, z1): box(x0, y - .04, z - .035, x1, y + .06, z + .035, frame)
    box(x0 - 3, y + 5, z0 - 4, x1 + 3, y + 5.1, z1 + 4, mat(sky, 1, 1.6), 0)
# (metres; the eye stands on the table at the origin of x and y, `eye` high)
def kitchen():
    W = '#f3dfb4'; shell(3.2, 2.8, 2.7, W, '#b98a5c'); window(-1.3, 1.3, 1.05, 2.2, 2.8, .1, 2.7, W, '#cfe8ff', 3, w=3.2)
    for i in range(8): box(-3.2 + i * .8 + .01, -2.8, .1, -2.42 + i * .8, -2.2, .86, '#6f9c8c'); box(-2.9 + i * .8, -2.21, .6, -2.7 + i * .8, -2.17, .63, '#d9a441', metal=1, rough=.3)
    box(-3.2, -2.82, .86, 3.2, -2.16, .92, '#efe4d0'); [box(-3.2 + i * .8 + .02, -2.8, 1.55, -2.42 + i * .8 - .02, -2.45, 2.35, '#6f9c8c') for i in (0, 1, 5, 6, 7)]; box(-1.4, -2.8, 1.62, .9, -2.5, 1.66, '#a06a3c')
    [cyl((-1.2 + i * .3, -2.65, 1.66), .07, .16 + .05 * (i % 3), ['#d8432f', '#f2b134', '#3f78b5', '#fff1d6'][i % 4]) for i in range(7)]; box(-3.2, .2, 0, -2.5, 1.2, 1.9, '#d8432f', .08, rough=.25); box(-2.5, .3, 1.0, -2.46, .34, 1.6, '#dfe5ea', metal=1)
    [cyl((2.9, -1 + i * .7, 1.5), .12, .02, '#fff') for i in range(0)]; box(3.1, -1.2, 1.2, 3.18, .6, 2.1, '#a06a3c'); box(3.08, -1.1, 1.3, 3.12, .5, 2, '#bcd6c8'); ball((0, 0, 2.35), .22, '#ffe7b0', (1, 1, .7), glow=5); cyl((0, 0, 2.45), .015, .3, '#2d2a32')
    for x, y, a in ((-1.6, 0, 0), (1.6, .2, 0), (0, -1.35, 1), (.3, 1.4, 1)): box(x - .2, y - .2, .42, x + .2, y + .2, .47, '#c98d52'); [box(x + s * .17 - .02, y + t * .17 - .02, 0, x + s * .17 + .02, y + t * .17 + .02, .42, '#c98d52') for s in (-1, 1) for t in (-1, 1)]; (box(x + (.18 if x > 0 else -.22), y - .2, .47, x + (.22 if x > 0 else -.18), y + .2, .95, '#c98d52') if not a else box(x - .2, y + (.18 if y > 0 else -.22), .47, x + .2, y + (.22 if y > 0 else -.18), .95, '#c98d52'))
    [ball((-1 + i * .5, 2.62, 1.14), .1, '#5e8a49', (1, 1, 1.4)) for i in range(5)]; [cyl((-1 + i * .5, 2.62, 1.03), .07, .1, '#cf6f45') for i in range(5)]
    sun((58, 0, 158), 6, '#ffd9a0'); area((0, 2.5, 1.7), (0, 0, 1), 2.2, 90, '#fff0d4'); area((0, 0, 2.6), (0, 0, 0), 2, 45, '#ffe7c4'); return .82
def attic():
    W = '#a9765a'; shell(3.4, 3, 2.6, W, '#8f5f3d', '#8a5c3e'); window(-.8, .8, .9, 2, 3, .1, 2.6, W, '#8fb6d6', 2, w=3.4)
    for i in range(7): y = -2.8 + i * .93; [box(s * 3.4 - .06, y, 0, s * 3.4 + .06, y + .1, 2.6, '#6d4428') for s in (-1, 1)]; box(-3.4, y, 2.45, 3.4, y + .1, 2.6, '#6d4428')
    cols = ['#b23a2e', '#3f78b5', '#f2b134', '#7fa66a', '#7a4b8c', '#d98a62', '#fff1d6']; random.seed(3)
    for x in (-3.2, 1.6): [box(x, -2.95, z, x + 1.6, -2.6, z + .04, '#6d4428') for z in (.3, .75, 1.2, 1.65)]; [box(x + .05 + i * .08, -2.93, z + .04, x + .11 + i * .08, -2.68, z + .24 + random.random() * .12, random.choice(cols)) for z in (.3, .75, 1.2) for i in range(18) if random.random() > .15]
    for x, y, z, s, c in ((-2.7, 1.6, 0, .8, '#c49a6a'), (-2.6, 1.7, .8, .55, '#b98a58'), (2.6, 1.9, 0, .9, '#c49a6a'), (2.8, .9, 0, .6, '#3f6f8c'), (-2.9, .3, 0, .6, '#8a3f36')): box(x - s / 2, y - s / 2, z, x + s / 2, y + s / 2, z + s, c)
    ball((2.5, -.6, 1), .35, '#4f8fb0'); cyl((2.5, -.6, 0), .25, .6, '#6d4428'); [ball((-3 + i * .5, 2.9 - abs(i - 6) * .02, 2.2 - .12 * math.sin(i * 1.57) ** 2), .035, ['#ffd27a', '#ff9a7a', '#a8e0ff'][i % 3], glow=14) for i in range(13)]; ball((0, -.2, 2.2), .1, '#ffd9a0', glow=20); box(-1.1, 2.86, .4, -.9, 2.95, 2.2, '#c0503a'); box(.9, 2.86, .4, 1.1, 2.95, 2.2, '#c0503a')
    area((0, 2.8, 1.5), (0, 0, .7), 1.6, 60, '#cfe4ff'); area((0, 0, 2.3), (0, 0, 0), 1.4, 70, '#ffc88a'); return .8
def shed():
    G = '#e6efe0'; box(-3, -3, -.1, 3, 3, 0, '#9a8f7e', 0)
    box(-9, -9, -.3, 9, 9, -.11, '#7da05c', 0); random.seed(5)
    for i in range(5):
        t = -3 + i * 1.5
        for z in (0,): [box(t - .04, s * 3 - .04, 0, t + .04, s * 3 + .04, 2.2, G) for s in (-1, 1)]; [box(s * 3 - .04, t - .04, 0, s * 3 + .04, t + .04, 2.2, G) for s in (-1, 1)]
        for s in (-1, 1): o = box(0, t - .03, 2.2, 3.4, t + .03, 2.28, G); o.rotation_euler = (0, 0, 0); o.location = (s * 1.5, t, 2.75); o.rotation_euler[1] = s * math.radians(22)
    [box(-3, s * 3 - .03, z, 3, s * 3 + .03, z + .06, G) for s in (-1, 1) for z in (.7, 2.2)]; [box(s * 3 - .03, -3, z, s * 3 + .03, 3, z + .06, G) for s in (-1, 1) for z in (.7, 2.2)]
    for i in range(70): a = i * 2.4; r = 4.6 + (i % 7) * .5; ball((math.cos(a) * r, math.sin(a) * r, .4 + (i % 5) * .45), .7 + (i % 3) * .25, random.choice(['#6f9c4a', '#8fb35a', '#54803f', '#a9bd62', '#c9a24a']))
    [box(-2.95, -2.6 + i * .02, .8, -2.4, 2.6, .86, '#a9794c') for i in (0,)]; [cyl((-2.65, -2.4 + i * .42, .86), .13, .22, '#cf6f45', .16) for i in range(12)]; [ball((-2.65, -2.4 + i * .42, 1.25), .2, random.choice(['#6fa355', '#86b964', '#d8637a', '#f2b134'])) for i in range(12)]
    [ball((-2.6 + i * .4, 2.7, 2 - .2 * math.sin((i % 4) * .785)), .035, '#ffd98a', glow=18) for i in range(14)]; cyl((2.4, 2.2, 0), .3, 1, '#5d9aa8'); [box(2.6, -2 + i * .25, 0, 2.66, -1.95 + i * .25, 1.4, '#a06a3c') for i in range(5)]
    w = bpy.context.scene.world; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = lin('#ffc98a'); b.inputs[1].default_value = 1.1; sun((72, 0, -60), 5, '#ffb066'); return .88
def night():
    W = '#3a4a68'; shell(3.2, 3.6, 2.7, W, '#4a3d44', '#39445c'); window(-1.2, 1, 1.05, 2.2, 3.6, .1, 2.7, W, '#31508c', 3, '#8a97b8', w=3.2); ball((.5, 7.9, 2.6), .35, '#fff3cf', glow=14)
    for i in range(8): box(-3.2 + i * .8 + .01, 2.9, .1, -2.42 + i * .8, 3.6, .86, '#52708a')
    box(-3.2, 2.85, .86, 3.2, 3.6, .92, '#8f8a94'); box(-.9, .6, .7, 1.4, 1.9, .76, '#6b4a36'); [cyl((-.5 + i * .5, 1.2, .76), .07, .15, ['#d8432f', '#f2b134', '#3f78b5'][i]) for i in range(3)]; [box(-3.2, -2 + i * .9, 1.4, -2.9, -1.2 + i * .9, 2.2, '#52708a') for i in range(4)]; box(2.6, 2.9, .92, 3, 3.2, 1.2, '#20242e'); box(2.65, 2.88, 1.0, 2.8, 2.9, 1.08, '#4affa0', glow=6); [cyl((-2.6 + i * .5, 3.3, .92), .08, .2 + .1 * (i % 2), ['#7fa66a', '#d8432f', '#fff1d6', '#c98d52'][i % 4]) for i in range(9) if i not in (3, 4)]
    area((.2, 3.4, 1.8), (0, 0, .5), 1.8, 30, '#86aaff'); area((0, -.4, 1.5), (0, 2.5, .4), 1.2, 26, '#dff2ff'); return 1.2
R = dict(kitchen=kitchen, attic=attic, shed=shed, night=night)
for name, f in R.items():
    if ONLY and name not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; bg = s.world.node_tree.nodes.get('Background') or s.world.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[1].default_value = .25
    eye = f(); c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; o.location = (0, 0, eye + .12); o.rotation_euler = (math.radians(90), 0, 0); c.type = 'PANO'
    for k in (c, getattr(c, 'cycles', None)):
        try: k.panorama_type = 'EQUIRECTANGULAR'
        except Exception: pass
    s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
    try: p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; s.cycles.device = 'GPU'
    except Exception as e: print('cpu', e)
    s.cycles.samples = 40; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 1024, 512; s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = 0
    s.render.image_settings.file_format = 'PNG'; s.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True); print('ROOM', name)
