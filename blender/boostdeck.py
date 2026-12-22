# The floors of the two far-off arenas, seen from straight above: real modelled deck, seamless (the station's
# 1024 cm across, the temple's 512).
#   blender -b --factory-startup --python blender/boostdeck.py -- orbit|reef <folder>   ->  <folder>/<which>_rgb.png
#   python3 tools/boost/turftile.py <folder> orbit|reef                                 ->  <folder>/<which>.png, then
#   cwebp -q 70 -m 6 <folder>/<which>.png -o public/boost/deck_<which>.webp
# orbit: hull plates with bevelled edges, bolts, hatches and vents. reef: worn flagstones, sand in the joints.
import bpy, sys, math, random
from mathutils import noise as NZ, Vector
which, out = sys.argv[sys.argv.index('--') + 1:][:2]
S, PX = 512.0, 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
R = random.Random(9)
V, F, C, SM = [], [], [], []


def plate(x, y, w, d, h, bev, col, z=0.0, wob=0.0, seed=0):
    """a slab with a bevelled rim; wob: worn (its edge wanders, its top is uneven)"""
    n = 14 if wob else 1
    i0 = len(V)
    ring = []
    for (ax, ay), (bx, by) in (((0, 0), (1, 0)), ((1, 0), (1, 1)), ((1, 1), (0, 1)), ((0, 1), (0, 0))):
        for k in range(n):
            ring.append((ax + (bx - ax) * k / n, ay + (by - ay) * k / n))
    m = len(ring)
    for ins, zz in ((0, z), (0, z + h - bev), (bev * 0.35, z + h - bev * 0.3), (bev, z + h)):
        for u, v in ring:
            px, py = x + ins + u * (w - 2 * ins), y + ins + v * (d - 2 * ins)
            if wob:
                q = NZ.noise(Vector((px * 0.09 + seed * 7, py * 0.09, 1.0))) * wob + NZ.noise(Vector((px * 0.3, py * 0.3, seed * 3.0))) * wob * 0.5
                cx, cy = x + w / 2 - px, y + d / 2 - py
                l = math.hypot(cx, cy)
                px, py = px + cx / l * abs(q), py + cy / l * abs(q)
            V.append((px, py, zz))
    for a in range(3):
        for k in range(m):
            j = (k + 1) % m
            F.append((i0 + a * m + k, i0 + a * m + j, i0 + (a + 1) * m + j, i0 + (a + 1) * m + k))
            C.append(col)
    F.append(tuple(range(i0 + 3 * m, i0 + 4 * m)))
    C.append(col)


def disc(x, y, r, h, z, col, n=20, dome=0.0):
    i0 = len(V)
    for rr, zz in ((r, z), (r, z + h * 0.6), (r * 0.8, z + h), (r * 0.35, z + h + dome)):
        for k in range(n):
            V.append((x + math.cos(k / n * math.tau) * rr, y + math.sin(k / n * math.tau) * rr, zz))
    for a in range(3):
        for k in range(n):
            j = (k + 1) % n
            F.append((i0 + a * n + k, i0 + a * n + j, i0 + (a + 1) * n + j, i0 + (a + 1) * n + k))
            C.append(col)
    F.append(tuple(range(i0 + 3 * n, i0 + 4 * n)))
    C.append(col)


g = lambda v, t=0.0: (v * (1 + t), v, v * (1 - t))
if which == 'orbit':
    base = 0.34
    # (a tile of 1024 cm, modelled at half size: big quiet plates, and only here and there a hatch or a vent)
    cells = [(0, 0, 256, 128), (256, 0, 256, 128), (0, 128, 128, 256), (128, 128, 256, 128), (384, 128, 128, 128), (128, 256, 128, 128), (256, 256, 256, 128), (0, 384, 256, 128), (256, 384, 128, 128), (384, 384, 128, 128)]
    for k, (x, y, w, d) in enumerate(cells):
        t = 1.7
        c = g(base * (1 + R.uniform(-0.07, 0.07)))
        plate(x + t / 2, y + t / 2, w - t, d - t, 4, 0.9, c)
        for bx in (x + 7, x + w - 7):
            for by in (y + 7, y + d - 7):
                disc(bx, by, 1.9, 0.25, 4, g(base * 0.78), 16)
                disc(bx, by, 1.2, 0.4, 4, g(base * 1.12), 6)
        if k in (1, 6, 2):  # (an inner plate, raised a hair)
            plate(x + 16, y + 16, w - 32, d - 32, 0.6, 0.5, g(base * 1.05), 4)
        if k == 4:  # (a vent)
            plate(x + 36, y + 40, w - 72, d - 80, 0.4, 0.3, g(base * 0.62), 4)
            for q in range(7):
                plate(x + 38, y + 43 + q * 6.1, w - 76, 3.4, 1.0, 0.4, g(base * 1.0), 4)
        if k == 8:  # (a hatch)
            disc(x + w / 2, y + d / 2, 31, 0.4, 4, g(base * 0.74), 48)
            disc(x + w / 2, y + d / 2, 28, 1.0, 4, g(base * 1.06), 48)
            for q in range(6):
                a = q / 6 * math.tau
                disc(x + w / 2 + math.cos(a) * 21, y + d / 2 + math.sin(a) * 21, 1.6, 0.6, 5.0, g(base * 0.78), 10)
    floor_c = (0.045, 0.048, 0.055, 1)
else:
    base = 0.42
    rows = 8
    for r in range(rows):
        y, d = r * S / rows, S / rows
        xs = [[0, 118, 230, 372], [60, 190, 300, 424], [10, 150, 262, 398], [84, 200, 340, 452]][r % 4]
        for k, x in enumerate(xs):
            w = (xs[(k + 1) % len(xs)] - x) % S
            v = base * (1 + R.uniform(-0.17, 0.15))
            hh = 7 + R.uniform(-1.0, 1.0)
            # (one that runs off the edge is finished by the next tile along)
            for ox in (0,):
                plate(x + 1.9 + ox, y + 1.9, w - 3.8, d - 3.8, hh, 2.6, g(v, R.uniform(-0.03, 0.05)), 0, 1.7, r * 5 + k)
    for k in range(420):  # (grit and broken shell lying in the joints)
        r = R.randrange(rows)
        v = base * R.uniform(0.7, 1.7)
        disc(R.uniform(0, S), r * S / rows + R.uniform(-1.6, 1.6), R.uniform(0.6, 1.5), R.uniform(0.5, 1.2), 4.0, g(v, 0.03), 7, 0.3)
    floor_c = (0.24, 0.21, 0.165, 1)

me = bpy.data.meshes.new('deck')
me.from_pydata(V, [], F)
a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
i = 0
for p, c in zip(me.polygons, C):
    for _ in range(p.loop_total):
        a.data[i].color = (*c, 1)
        i += 1
for ix in (-1, 0, 1):
    for iy in (-1, 0, 1):
        o = bpy.data.objects.new('deck', me)
        o.location = (ix * S, iy * S, 0)
        sc.collection.objects.link(o)


def mat(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    nt.links.new(d.outputs[0], o.inputs['Surface'])
    build(nt, d)
    return m


def deck(nt, d):
    """the plate's own colour, wear and streaks over it (made of waves that fit the tile, so it meets itself)"""
    c = nt.nodes.new('ShaderNodeVertexColor')
    c.layer_name = 'Col'
    nt.links.new(c.outputs['Color'], d.inputs['Color'])


def ground(nt, d):
    d.inputs['Color'].default_value = floor_c


me.materials.append(mat('deck', deck))
gm = bpy.data.meshes.new('under')
gm.from_pydata([(-S, -S, 0), (2 * S, -S, 0), (2 * S, 2 * S, 0), (-S, 2 * S, 0)], [], [(0, 1, 2, 3)])
go = bpy.data.objects.new('under', gm)
go.location.z = 4.0 if which == 'reef' else 0.0
sc.collection.objects.link(go)
gm.materials.append(mat('under', ground))
cam = bpy.data.cameras.new('c')
cam.type, cam.ortho_scale, cam.clip_end = 'ORTHO', S, 1000
co = bpy.data.objects.new('c', cam)
co.location = (S / 2, S / 2, 300)
sc.collection.objects.link(co)
sc.camera = co
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
sun = bpy.data.lights.new('s', 'SUN')
sun.energy, sun.angle = 2.2, 0.35
so = bpy.data.objects.new('s', sun)
so.rotation_euler = (0.75, 0.45, 0)
sc.collection.objects.link(so)
sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'
    pr.get_devices()
    for d in pr.devices:
        d.use = True
    sc.cycles.device = 'GPU'
except Exception as e:
    print('cpu', e)
sc.cycles.samples = 64
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 3
sc.render.resolution_x = sc.render.resolution_y = PX
sc.view_settings.view_transform = 'Raw'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_depth = '16'
sc.render.filepath = f'{out}/{which}_rgb.png'
bpy.ops.render.render(write_still=True)
print('deck done')
