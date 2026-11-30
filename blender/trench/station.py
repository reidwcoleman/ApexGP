"""The Aegis Platform: modular kit for the trench run, built from kit primitives, weathered and baked.
Pieces (Blender: x across, -y along the run, z up; three.js: +z along the run):
  Segment0..2  100 m of trench: two 45 m walls and the floor, 50 m apart, panelled and greebled
  Tile         200 x 200 m of surface plating with hatches, vents and small blocks
  Tower        a 60 m surface tower with lit windows
  TurretBase / TurretHead   rim gun, head pivots at its origin
  Bridge       a catwalk gantry spanning the trench
  Port         the end of the trench: a bulkhead with the thermal vent the torpedo has to hit
Run: blender -b --factory-startup --python blender/trench/station.py -- [--nobake] [--preview]
"""
import bpy, math, os, random, sys
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(__file__))
import lib
from lib import mat, link
import realism as RZ
from kit import Kit, T, box, cyl, sphere, tube, torus

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
BAKE = '--nobake' not in argv
PREVIEW = '--preview' in argv
OUT = os.environ.get('SHIPS_OUT') or os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'trench', 'models')
PI = math.pi
W, D, L = 25.0, 45.0, 100.0   # half-width, depth, segment length

lib.reset(); lib._MATS.clear()
hull = mat('PlatformHull', (0.36, 0.37, 0.38), 0.45, 0.5)
hull2 = mat('PlatformPlate', (0.29, 0.3, 0.31), 0.5, 0.45)
dark = mat('PlatformUnder', (0.07, 0.075, 0.08), 0.7, 0.5)
metal = mat('PlatformMetal', (0.5, 0.5, 0.52), 0.9, 0.35)
warn = mat('PlatformWarn', (0.55, 0.42, 0.08), 0.2, 0.55)
lamp = mat('PlatformLight', (1.0, 0.9, 0.75), 0.0, 0.4, emit=(1.0, 0.86, 0.62), emit_str=6.0)
red = mat('PlatformRedLight', (1.0, 0.15, 0.08), 0.0, 0.4, emit=(1.0, 0.12, 0.05), emit_str=10.0)
KINDS = {'PlatformHull': 'paint', 'PlatformPlate': 'paint', 'PlatformUnder': 'bare', 'PlatformMetal': 'bare', 'PlatformWarn': 'paint'}


def panel_wall(K, rnd, u0, u1, v0, v1, place, depth=1.0):
    """Greeble a flat rectangle. place(u, v, d) -> Matrix with local x along u, y along v, z out of the wall."""
    u = u0
    while u < u1 - 0.5:
        cw = min(u1 - u, rnd.choice((4, 6, 8, 12, 16)))
        v = v0
        while v < v1 - 0.5:
            ch = min(v1 - v, rnd.choice((3, 4, 6, 9)))
            r = rnd.random()
            cu, cv = u + cw / 2, v + ch / 2
            g = 0.25
            if r < 0.42:      # raised plate
                K.merge(box(cw - g, ch - g, 0.35 + rnd.random() * 0.5 * depth, bev=0.08), place(cu, cv, 0.0), role=rnd.choice((hull, hull2)))
            elif r < 0.56:    # recess with a block inside
                K.merge(box(cw - g, ch - g, 0.12), place(cu, cv, -0.06), role=dark)
                K.merge(box(cw * 0.5, ch * 0.5, 0.9 * depth, bev=0.1), place(cu, cv, 0.0), role=hull2)
            elif r < 0.68:    # vent slats
                K.merge(box(cw - g, ch - g, 0.15), place(cu, cv, -0.05), role=dark)
                for k in range(int(ch / 0.6)):
                    K.merge(box(cw - 0.8, 0.18, 0.3), place(cu, v + 0.4 + k * 0.6, 0.0), role=metal)
            elif r < 0.78:    # horizontal pipes
                for k in range(3):
                    vv = v + 0.6 + k * (ch - 1.2) / 2
                    K.merge(cyl(0.22, 0.22, cw - 0.5, 10, axis='x'), place(u + 0.25, vv, 0.4), role=metal)
                K.merge(box(cw - g, ch - g, 0.1), place(cu, cv, -0.05), role=dark)
            elif r < 0.86:    # window strip
                K.merge(box(cw - g, ch - g, 0.4, bev=0.06), place(cu, cv, 0.0), role=hull)
                K.merge(box(cw - 1.2, 0.45, 0.1), place(cu, cv, 0.42), role=lamp)
            elif r < 0.965:    # machinery block with a pipe run
                K.merge(box(cw - g, ch - g, 0.3), place(cu, cv, 0.0), role=hull2)
                K.merge(box(cw * 0.35, ch * 0.6, 1.6 * depth, bev=0.15), place(u + cw * 0.3, cv, 0.0), role=dark)
                K.merge(cyl(0.3, 0.3, ch - 1.0, 10, axis='y'), place(u + cw * 0.72, v + 0.5, 0.5), role=metal)
            else:             # warning panel
                K.merge(box(cw - g, ch - g, 0.3, bev=0.05), place(cu, cv, 0.0), role=warn)
            v += ch
        u += cw


def wall_frame(xs, face):
    """local frame on the trench wall at x = xs, z out of the wall toward the trench (face = -1 for the +x wall)."""
    def place(u, v, d):
        # u along the run (-y), v up (z)
        return Matrix.Translation((xs + face * d, -u, v)) @ Matrix(((0, 0, face, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    return place


def segment(name, seed):
    rnd = random.Random(seed)
    K = Kit([hull, hull2, dark, metal, warn, lamp, red])
    # structural walls and floor
    for sx in (1, -1):
        K.merge(box(4.0, L, D + 2, z0=-D - 2), T(sx * (W + 2.0), -L / 2, 0), role=dark)
        # rim lip
        K.merge(box(3.0, L, 1.6, bev=0.3), T(sx * (W + 1.0), -L / 2, -0.8), role=hull)
        # three ledges at different heights break the wall into bands
        for zl in (-12, -27, -40):
            K.merge(box(1.4, L, 0.8, bev=0.2), T(sx * (W - 0.5), -L / 2, zl), role=hull2)
        panel_wall(K, rnd, 0, L, -D, -0.5, wall_frame(sx * W, -sx), depth=1.0)
        # heavy buttresses every 25 m
        for k in range(4):
            y = -(k * 25 + 12.5)
            K.merge(box(2.2, 2.4, D, bev=0.3, z0=-D), T(sx * (W - 1.0), y, 0), role=hull)
            K.merge(box(0.4, 0.8, 1.2), T(sx * (W - 2.2), y, -6), role=red)
    K.merge(box(2 * W, L, 1.0, z0=-D - 1.0), T(0, -L / 2, 0), role=dark)
    panel_wall(K, rnd, 0, L, -W + 1, W - 1, lambda u, v, d: Matrix.Translation((v, -u, -D + d)) @ Matrix(((0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))), depth=0.6)
    # floor channel with guide lights
    K.merge(box(6, L, 0.4), T(0, -L / 2, -D + 0.1), role=dark)
    for k in range(10):
        K.merge(box(0.8, 0.8, 0.2), T(-2.0, -(k * 10 + 5), -D + 0.45), role=lamp)
        K.merge(box(0.8, 0.8, 0.2), T(2.0, -(k * 10 + 5), -D + 0.45), role=lamp)
    return K.to_object(name)


def tile(name):
    rnd = random.Random(91)
    K = Kit([hull, hull2, dark, metal, warn, lamp, red])
    S = 200.0
    K.merge(box(S, S, 2.0, z0=-2.0), T(0, 0, 0), role=dark)
    panel_wall(K, rnd, -S / 2, S / 2, -S / 2, S / 2, lambda u, v, d: Matrix.Translation((u, v, d)), depth=1.4)
    for k in range(10):
        x, y = rnd.uniform(-90, 90), rnd.uniform(-90, 90)
        w, l, h = rnd.uniform(8, 22), rnd.uniform(8, 22), rnd.uniform(3, 9)
        K.merge(box(w, l, h, bev=0.6, z0=0), T(x, y, 0), role=rnd.choice((hull, hull2)))
        panel_wall(K, rnd, x - w / 2 + 0.5, x + w / 2 - 0.5, y - l / 2 + 0.5, y + l / 2 - 0.5, lambda u, v, d, h=h: Matrix.Translation((u, v, h + d)), depth=0.6)
        if rnd.random() < 0.5:
            K.merge(sphere(0.5, 8, 4), T(x + w / 2 - 1, y + l / 2 - 1, h + 0.5), role=red)
    return K.to_object(name)


def tower(name):
    rnd = random.Random(7)
    K = Kit([hull, hull2, dark, metal, lamp, red])
    K.merge(box(16, 16, 6, bev=0.8, z0=0), role=hull2)
    K.merge(box(11, 11, 48, bev=0.6, z0=6), role=hull)
    for side in range(4):
        a = side * PI / 2
        panel_wall(K, rnd, -5, 5, 7, 52, lambda u, v, d, a=a: T(rz=a) @ Matrix.Translation((u, -5.5 - d, v)) @ Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))), depth=0.5)
        for z in range(10, 50, 6):
            K.merge(box(7.5, 0.3, 0.6), T(rz=a) @ T(0, -5.65, z), role=lamp)
    K.merge(box(15, 15, 4, bev=0.6, z0=54), role=hull2)
    K.merge(cyl(1.2, 0.6, 10, 12, z0=58), role=metal)
    K.merge(sphere(0.9, 10, 5), T(0, 0, 68.5), role=red)
    return K.to_object(name)


def turret():
    K = Kit([hull, hull2, dark, metal, red])
    K.merge(cyl(3.6, 4.2, 2.5, 24), role=hull2)
    K.merge(cyl(3.0, 3.0, 0.6, 24, z0=2.5), role=metal)
    base = K.to_object('TurretBase')
    H = Kit([hull, hull2, dark, metal, red])
    H.merge(box(5.0, 5.4, 3.2, bev=0.5, z0=0), role=hull)
    H.merge(box(5.4, 2.0, 1.2, bev=0.3, z0=0.6), T(0, 1.8, 0), role=dark)
    for sx in (-1, 1):
        H.merge(cyl(0.32, 0.32, 7.0, 12, axis='y'), T(sx * 1.2, -9.5, 1.6), role=metal)
        H.merge(cyl(0.55, 0.55, 2.2, 12, axis='y'), T(sx * 1.2, -4.4, 1.6), role=dark)
        H.merge(cyl(0.45, 0.4, 0.9, 12, axis='y'), T(sx * 1.2, -10.2, 1.6), role=dark)
    H.merge(box(1.6, 0.2, 0.5), T(0, -2.72, 2.5), role=red)
    head = H.to_object('TurretHead')
    return base, head


def bridge(name):
    rnd = random.Random(5)
    K = Kit([hull, hull2, dark, metal, lamp, red])
    K.merge(box(2 * W + 6, 6, 3.2, bev=0.4), T(0, 0, 0), role=hull)
    K.merge(box(2 * W + 6, 6.4, 0.5), T(0, 0, 1.8), role=hull2)
    for sx in (-1, 1):
        K.merge(box(2 * W + 6, 0.3, 1.6), T(0, sx * 3.2, 2.8), role=metal)
    for k in range(-5, 6):
        K.merge(box(0.4, 6.2, 3.4), T(k * 4.6, 0, 0), role=dark)
    for k in range(-4, 5, 2):
        K.merge(box(1.0, 0.2, 0.3), T(k * 5.0, -3.25, -1.0), role=lamp)
    K.merge(sphere(0.5, 8, 4), T(0, 0, -1.9), role=red)
    return K.to_object(name)


def port(name):
    rnd = random.Random(19)
    K = Kit([hull, hull2, dark, metal, warn, lamp, red])
    # bulkhead closing the trench
    K.merge(box(2 * W + 8, 6, D + 6, bev=0.5, z0=-D - 2), T(0, -3, 0), role=hull2)
    panel_wall(K, rnd, -W, W, -D, 2, lambda u, v, d: Matrix.Translation((u, d, v)) @ Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))) @ Matrix.Rotation(PI, 4, 'X'), depth=0.8)
    # the vent: a ringed shaft in the floor just before the bulkhead
    vy = 18.0
    K.merge(cyl(5.2, 5.2, 1.0, 40, z0=-D - 0.2), T(0, vy, 0), role=metal)
    for k in range(3):
        K.merge(torus(4.4 - k * 1.1, 0.25, 40, 6), T(0, vy, -D + 0.9 - k * 0.1), role=warn if k == 0 else metal)
    K.merge(cyl(4.0, 4.0, 0.3, 40, z0=-D + 0.5), T(0, vy, 0), role=dark)
    for k in range(8):
        a = k / 8 * PI * 2
        K.merge(box(0.4, 8.0, 0.3), T(0, vy, -D + 0.85, rz=a), role=metal)
    for k in range(4):
        a = k / 4 * PI * 2 + PI / 4
        K.merge(box(1.2, 1.2, 0.5), T(math.cos(a) * 6.5, vy + math.sin(a) * 6.5, -D + 0.3), role=red)
    o = K.to_object(name)
    # the glow at the bottom of the shaft
    g = Kit([mat('PortGlow', (1.0, 0.6, 0.3), 0.0, 0.3, emit=(1.0, 0.55, 0.25), emit_str=18.0)])
    g.merge(cyl(3.9, 3.9, 0.1, 40, z0=-D + 0.66), T(0, vy, 0), role=0)
    go = g.to_object(name + 'Glow')
    return o, go


def finish(o, size):
    for sl in o.material_slots:
        m = sl.material
        if m and m.name in KINDS:
            RZ.weather(m, KINDS[m.name], scale=6.0, grime=0.8, wear=0.4, dust=0.25)
    if BAKE:
        RZ.bake(o, o.name, size)


objs = []
for i in range(3):
    s = segment(f'Segment{i}', 100 + i * 31); finish(s, 2048); objs.append(s)
t = tile('Tile'); finish(t, 2048); objs.append(t)
tw = tower('Tower'); finish(tw, 1024); objs.append(tw)
b, h = turret(); finish(b, 512); finish(h, 512); objs += [b, h]
br = bridge('Bridge'); finish(br, 1024); objs.append(br)
p, pg = port('Port'); finish(p, 2048); objs += [p, pg]
for i, o in enumerate(objs):
    o.location = (0, 0, 0)

if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.view_settings.view_transform = 'AgX'
    wd = bpy.data.worlds.new('W'); sc.world = wd; wd.use_nodes = True
    wd.node_tree.nodes['Background'].inputs[0].default_value = (0.01, 0.012, 0.02, 1)
    sun = bpy.data.objects.new('S', bpy.data.lights.new('S', 'SUN')); link(sun); sun.data.energy = 4; sun.rotation_euler = (math.radians(35), math.radians(15), math.radians(25))
    for i in range(3):
        objs[i].location = (0, -i * L, 0)
    for o in objs[3:]:
        o.hide_render = True
    objs[objs.index(p)].hide_render = False; p.location = (0, -3 * L - 0, 0); pg.hide_render = False; pg.location = p.location
    br.hide_render = False; br.location = (0, -150, -20)
    cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); link(cam); sc.camera = cam; cam.data.lens = 22
    cam.location = (0, 20, -22); cam.rotation_euler = (Vector((0, -200, -30)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.expanduser('~/Ironclad/render/preview/trench_0.jpg'); sc.render.image_settings.file_format = 'JPEG'
    bpy.ops.render.render(write_still=True)
    for i in range(3): objs[i].location = (0, 0, 0)
    p.location = (0, 0, 0); pg.location = (0, 0, 0); br.location = (0, 0, 0)

bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.hide_render = False; o.select_set(True)
os.makedirs(OUT, exist_ok=True)
path = os.path.join(OUT, 'station.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_apply=False,
                          export_image_format='WEBP', export_image_quality=86, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                          export_draco_position_quantization=16, export_draco_normal_quantization=12, export_draco_texcoord_quantization=14)
print('EXPORTED', path, os.path.getsize(path) // 1024, 'KB', flush=True)
