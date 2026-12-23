# Flatline's arena, modelled and lit: blender -b -P tools/flatline/blend/arena.py -- LEVEL.json WORK [--px 4096] [--spp 256] [--no-bake]
# The game's axes as they are: y up, metres. Out come public/flatline/arena.binz + .json (a mesh a material, with a place in the
# light picture for each corner), light.webp (all light but the sun's own beam), light_low.webp (with it) and probes.bin (the
# light on what moves, on a grid).
import bpy, bmesh, json, math, sys, os, gzip, random, time
import numpy as np
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; L = json.load(open(A[0])); W = A[1]
def opt(k, d): return int(A[A.index('--' + k) + 1]) if '--' + k in A else d
NIGHT = '--night' in A   # the same place after dark: only its light is made (over the model that is there already)
PX, SPP, OUT = opt('px', 4096), opt('spp', 256), 'public/flatline'
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

# ---------------------------------------------------------------- making things
class Kit:
    """everything of one material goes in one mesh"""
    def __init__(s): s.bm = {}
    def of(s, m): return s.bm.setdefault(m, bmesh.new())
    def add(s, m, src, mat=None):
        me = bpy.data.meshes.new('t'); src.to_mesh(me); src.free()
        if mat: me.transform(mat)
        if mat and mat.determinant() < 0: me.flip_normals()
        s.of(m).from_mesh(me); bpy.data.meshes.remove(me)
K = Kit(); AT = Matrix(); TO = K
def put(m, bm, mat=None): TO.add(m, bm, AT @ mat if mat else AT)
def cube(m, a, b, bev=.012, seg=2, skip=()):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    d = [max(1e-4, b[i] - a[i]) for i in range(3)]
    for v in bm.verts: v.co = Vector([a[i] + (v.co[i] + .5) * d[i] for i in range(3)])
    if skip: bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(abs(f.normal[k] - s) < .1 for k, s in skip)], context='FACES')
    bev = min(bev, min(d) * .45)
    if bev > .002: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=bev, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    put(m, bm)
def box(m, x, y, z, w, h, d, bev=.012, seg=2): cube(m, (x - w / 2, y, z - d / 2), (x + w / 2, y + h, z + d / 2), bev, seg)
def soft(m, x, y, z, w, h, d, r=.09, puff=.03):
    """a cushion"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * h, v.co.z * d))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, h * .45), segments=3, profile=.6, affect='EDGES')
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .35], cuts=3, use_grid_fill=True)
    for v in bm.verts:
        k = (1 - (2 * v.co.x / w) ** 2) * (1 - (2 * v.co.z / d) ** 2) if abs(v.co.y) > h * .3 else 0
        v.co.y += math.copysign(max(0, k) * puff, v.co.y)
    put(m, bm, Matrix.Translation((x, y + h / 2, z)))
AXIS = {'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'z': Matrix()}
def cyl(m, x, y, z, r, h, ax='y', n=20, r2=None, bev=.006, cap=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bev and cap: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)], offset=min(bev, r * .4, h * .4), segments=2, profile=.5, affect='EDGES')
    put(m, bm, Matrix.Translation((x, y, z)) @ AXIS[ax] @ Matrix.Translation((0, 0, h / 2)))
def ball(m, x, y, z, r, s=(1, 1, 1), n=16):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=n // 2, radius=r); put(m, bm, Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*s, 1)))
def tube(m, pts, r, n=8, closed=False):
    """a bar bent through the points"""
    P = [Vector(p) for p in pts]; bm = bmesh.new(); rings = []; side = None; k = len(P)
    for i, p in enumerate(P):
        a, b = (P[i - 1], P[(i + 1) % k]) if closed else (P[max(0, i - 1)], P[min(k - 1, i + 1)])
        t = (b - a).normalized(); side = t.orthogonal().normalized() if side is None else (side - t * side.dot(t)).normalized(); up = t.cross(side)
        rings.append([bm.verts.new(p + (side * math.cos(q) + up * math.sin(q)) * r) for q in (j / n * math.tau for j in range(n))])
    for i in range(k if closed else k - 1):
        a, b = rings[i], rings[(i + 1) % k]
        for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put(m, bm)
def text(m, s, size, depth, font, x, y, z, bevel=.0, res=3):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.align_x = 'CENTER'; c.bevel_depth = bevel; c.resolution_u = res
    if font: c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new('t', c); sc.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bm = bmesh.new(); bm.from_mesh(me); put(m, bm, Matrix.Translation((x, y, z))); w = max(v.co.x for v in me.vertices) - min(v.co.x for v in me.vertices); bpy.data.objects.remove(o); return w

LAMPS = []   # what gives light: at, colour, watts, size
def lamp(p, c, w, r=.1): q = AT @ Vector(p); LAMPS.append((q, c, w, r))
WARM, RED, AMBER, AQUA = (1, .55, .24), (1, .03, .05), (1, .42, .1), (.05, .75, .85)

# ---------------------------------------------------------------- what stands about
def grass(x, y, z, n, h, spread):
    for _ in range(n):
        a, r = random.random() * math.tau, spread * math.sqrt(random.random()); q = random.random() * math.tau; hh = h * random.uniform(.6, 1.15); b = random.uniform(.15, .5) * hh; w = random.uniform(.008, .014)
        c, s = math.cos(q), math.sin(q); ox, oz = x + math.cos(a) * r, z + math.sin(a) * r; bm = bmesh.new(); prev = None
        for i in range(5):
            t = i / 4; px, pz = ox + c * b * t * t, oz + s * b * t * t; py = y + hh * (t - .18 * t * t * t); ww = w * (1 - t * .92)
            cur = [bm.verts.new((px - s * ww, py, pz + c * ww)), bm.verts.new((px + s * ww, py, pz - c * ww))]
            if prev: bm.faces.new((prev[0], prev[1], cur[1], cur[0]))
            prev = cur
        put('blade', bm)
def shrub(x, y, z, r):
    for _ in range(int(150 * r / .3)):
        d = Vector((random.gauss(0, 1), abs(random.gauss(0, 1)) * .9, random.gauss(0, 1))).normalized(); p = Vector((x, y, z)) + d * r * random.uniform(.7, 1.02); n = (d + Vector((random.uniform(-.6, .6), random.uniform(-.3, .8), random.uniform(-.6, .6)))).normalized()
        t = n.orthogonal().normalized(); t = Matrix.Rotation(random.random() * 6.28, 3, n) @ t; b = n.cross(t); l, w = random.uniform(.045, .075), random.uniform(.018, .03); bm = bmesh.new()
        bm.faces.new([bm.verts.new(p + v) for v in (t * -l, b * w + n * .01, t * l, b * -w + n * .01)]); put('leaf', bm)
def bar(w, h, d):
    l = d; box('wood', 0, .1, 0, .62, .93, l - .1, .008); box('dark', 0, 0, 0, .5, .1, l - .2, .004); box('stone', .02, 1.03, 0, .9, .07, l, .016, 3)
    for i in range(int(l / .5) - 1): box('brass', .315, .14, -l / 2 + .5 + i * .5, .012, .84, .02, .003)
    tube('brass', [(.44, .2, -l / 2 + .15), (.44, .2, l / 2 - .15)], .022, 10)
    for i in range(6): box('brass', .38, .19, -l / 2 + .3 + i * (l - .6) / 5, .14, .02, .025, .003)
    box('glow', .37, 1.0, 0, .02, .02, l - .2, 0); lamp((.42, .95, -2.5), AMBER, 14, .3); lamp((.42, .95, 2.5), AMBER, 14, .3)
    for z in (-3.1, .4, 3.4): cyl('brass', -.12, 1.1, z, .028, .36, n=14); tube('brass', [(-.12, 1.45, z), (.02, 1.47, z), (.05, 1.4, z)], .016)
def shelves(w, h, d):
    box('dark', -.2, 0, 0, .06, h, d, .004); box('wood', 0, 0, 0, .5, .95, d, .008); box('stone', .01, .95, 0, .54, .05, d + .04, .01)
    for i in range(5): box('dark', 0, 1, -d / 2 + .04 + i * (d - .08) / 4, .42, h - 1, .05, .006)
    for y in (1.45, 2.05, 2.65): box('brass', .03, y, 0, .34, .025, d - .1, .005)
    for i in range(4):
        z = -d / 2 + .04 + (i + .5) * (d - .08) / 4; box('amber', -.16, 1.02, z, .012, h - 1.1, (d - .08) / 4 - .1, 0); lamp((.05, 1.9, z), AMBER, 34, .5)
    box('dark', 0, h - .06, 0, .5, .06, d, .01)
def stool(w, h, d):
    cyl('brass', 0, 0, 0, .2, .025, n=24); cyl('brass', 0, .02, 0, .026, .7); tube('brass', [(.15 * math.cos(a), .28, .15 * math.sin(a)) for a in (i / 20 * math.tau for i in range(20))], .011, 6, True)
    for a in (0, math.pi / 2): tube('brass', [(-.15 * math.cos(a), .28, -.15 * math.sin(a)), (.15 * math.cos(a), .28, .15 * math.sin(a))], .008, 6)
    cyl('leather', 0, .7, 0, .19, .1, n=28, bev=.035)
def sofa(w, h, d):
    box('dark', 0, .06, 0, w - .1, .07, d - .1, .01)
    for x in (-1, 1):
        for z in (-1, 1): cyl('brass', x * (w / 2 - .14), 0, z * (d / 2 - .14), .018, .08)
    for i in range(3): soft('leather', (i - 1) * (w - .36) / 3, .13, -.08 + .14, (w - .36) / 3 - .015, .3, d - .32, .07); soft('leather', (i - 1) * (w - .36) / 3, .34, -d / 2 + .22, (w - .36) / 3 - .015, .46, .3, .09)
    for x in (-1, 1): soft('leather', x * (w / 2 - .1), .13, 0, .2, .46, d, .07, .01)
def table(w, h, d):
    box('stone', 0, h - .045, 0, w, .045, d, .012, 3)
    for x in (-1, 1): tube('brass', [(x * (w / 2 - .12), 0, -d / 2 + .08), (x * (w / 2 - .12), h - .06, -d / 2 + .08), (x * (w / 2 - .12), h - .06, d / 2 - .08), (x * (w / 2 - .12), 0, d / 2 - .08)], .014)
    cyl('glow', .2, h, .05, .035, .07, n=12); cyl('brass', .2, h, .05, .042, .02, n=12)
def booth(w, h, d):
    box('dark', 0, 0, 0, w, h - .1, d - .1, .02); box('stone', 0, h - .1, 0, w + .04, .06, d, .012)
    for i in range(14): box('neon' if i % 2 == 0 else 'dark', -w / 2 + .11 + i * (w - .22) / 13, .08, d / 2 - .045, .05, h - .28, .02, 0)
    for x in (-.8, .8): box('dark', x, h - .04, 0, .5, .06, .5, .01); cyl('brass', x, h + .02, 0, .17, .012, n=32)
    box('dark', 0, h - .04, 0, .42, .08, .5, .01); lamp((0, .6, d / 2 + .25), RED, 30, .4)
    for i in range(10): cyl('brass', -.16 + (i % 5) * .08, h + .04, -.12 + (i // 5) * .12, .012, .02, n=8, bev=0)
def speaker(w, h, d):
    box('dark', 0, 0, 0, w, h, d, .02)
    for y, r in ((.42, .25), (1.02, .25), (1.55, .16), (1.86, .08)): cyl('dark', 0, y, d / 2 - .005, r, .03, 'z', 32, r - .02); cyl('rubber', 0, y, d / 2 + .004, r * .82, .015, 'z', 28, r * .4); ball('dark', 0, y, d / 2 + .01, r * .3, (1, 1, .4))
def pendant(w, h, d):
    cyl('dark', 0, -1.45, 0, .006, 1.45, n=6, bev=0); cyl('dark', 0, -.03, 0, .06, .03); cyl('brass', 0, -1.75, 0, .25, .3, n=32, r2=.05, cap=False); cyl('brass', 0, -1.75, 0, .235, .3, n=32, r2=.04, cap=False); ball('glow', 0, -1.7, 0, .075); lamp((0, -1.82, 0), WARM, 55, .1)
def chiller(w, h, d):
    box('steel', 0, .12, 0, w, h - .22, d, .015)
    for x in (-1, 1): box('dark', x * (w / 2 - .2), 0, 0, .12, .12, d, .01)
    for s in (-1, 1):
        for i in range(16): cube('steel', (-w / 2 + .1, .24 + i * .078, s * d / 2 - (.0 if s > 0 else .03)), (w / 2 - .1, .27 + i * .078, s * d / 2 + (.03 if s > 0 else 0)), 0)
    for x in (-.75, .75):
        cyl('steel', x, h - .1, 0, .6, .1, n=32, cap=False); cyl('dark', x, h - .11, 0, .57, .012, n=32, bev=0); cyl('steel', x, h - .06, 0, .1, .04)
        for i in range(5): a = i / 5 * math.tau; bm = bmesh.new(); bm.faces.new([bm.verts.new(v) for v in ((.08, 0, -.05), (.54, .015, -.13), (.54, -.015, .13), (.08, 0, .05))]); put('steel', bm, Matrix.Translation((x, h - .055, 0)) @ Matrix.Rotation(a, 4, 'Y'))
        for r in (.15, .3, .45, .59): tube('dark', [(x + r * math.cos(a), h + .005, r * math.sin(a)) for a in (i / 28 * math.tau for i in range(28))], .005, 4, True)
        for i in range(4): a = i / 4 * math.pi; tube('dark', [(x - .59 * math.cos(a), h + .005, -.59 * math.sin(a)), (x + .59 * math.cos(a), h + .005, .59 * math.sin(a))], .006, 4)
    tube('steel', [(w / 2, .5, .3), (w / 2 + .12, .5, .3), (w / 2 + .12, .06, .3), (w / 2 + .12, .06, -.5)], .04)
def tank(w, h, d):
    for a in (.25, .75, 1.25, 1.75): cyl('dark', .95 * math.cos(a * math.pi), 0, .95 * math.sin(a * math.pi), .06, .9)
    cyl('planks', 0, .9, 0, 1.28, 1.9, n=40, bev=.02); cyl('dark', 0, 2.8, 0, 1.38, .5, n=40, r2=.08, bev=0); cyl('dark', 0, .82, 0, 1.32, .08, n=40)
    for y in (1.15, 1.55, 1.95, 2.35, 2.65): cyl('dark', 0, y, 0, 1.295, .035, n=40, cap=False, bev=0)
def duct(w, h, d):
    box('steel', 0, .22, 0, w, h - .22, d, .01)
    for i in range(int(w / 1.1) + 1): box('steel', -w / 2 + .05 + i * (w - .1) / int(w / 1.1), .2, 0, .05, h - .18, d + .06, .006)
    for i in range(4): box('dark', -w / 2 + .5 + i * (w - 1) / 3, 0, 0, .06, .24, d, .005)
def dish(w, h, d):
    cyl('dark', 0, 0, 0, .3, .05, n=24); cyl('steel', 0, 0, 0, .045, 1.05); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=24, radius=.95)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < .72], context='VERTS'); m = Matrix.Translation((0, 1.15, -.35)) @ Matrix.Rotation(-.5, 4, 'X') @ Matrix.Translation((0, 0, 1.0)) @ Matrix.Rotation(math.pi, 4, 'X')
    me = bmesh.new(); t = bpy.data.meshes.new('x'); bm.to_mesh(t); me.from_mesh(t); put('white', bm, m); bmesh.ops.reverse_faces(me, faces=me.faces); put('white', me, m @ Matrix.Translation((0, 0, .012))); tube('dark', [(0, .8, .1), (0, 1.15, .75)], .015); ball('dark', 0, 1.16, .77, .05)
def sign(w, h, d):
    y0 = .75
    for x in (-8, -4, 0, 4, 8):
        box('dark', x, 0, -.25, .12, h, .12, .01); tube('dark', [(x, h - .3, -.25), (x, 0, -1.6)], .035); box('dark', x, 0, -1.6, .25, .06, .25, .01)
    for y in (y0 + .02, 1.9, h - .1): box('dark', 0, y, -.25, 16.3, .07, .07, .008)
    for i in range(16): a, b = -8 + i, -7 + i; tube('dark', [(a, y0 + .05 if i % 2 else 1.9, -.25), (b, 1.9 if i % 2 else y0 + .05, -.25)], .016, 6)
    F = '/System/Library/Fonts/Supplemental/Impact.ttf'; t = 'FLATLINE'; xs = np.linspace(-6.3, 6.3, 8)
    for i, c in enumerate(t):
        text('dark', c, 2.55, .09, F, xs[i], .98, -.02, .012); text('neonred', c, 2.43, .02, F, xs[i], 1.02, .1, 0)
    e = [(-8.1, .8), (-5.2, .8), (-4.9, .95), (-4.6, .8), (-4.3, .8), (-4.1, .62), (-3.8, 1.02), (-3.5, .5), (-3.3, .8), (-2.8, .8), (-2.4, .92), (-2, .8), (8.1, .8)]
    tube('neonred', [(x, y - .08, .14) for x, y in e], .028, 8)
    for x in (-6, -3, 0, 3, 6): lamp((x, 1.8, .75), RED, 95, .8)
def container(w, h, d):
    for s in (-1, 1):
        bm = bmesh.new(); n = 22; p = []
        for i in range(n):
            x = -w / 2 + .1 + i * (w - .2) / n; q = (w - .2) / n
            p += [(x, 0), (x + q * .3, 0), (x + q * .5, -.035), (x + q * .8, -.035)]
        p.append((w / 2 - .1, 0)); vs = [[bm.verts.new((x, y, s * (d / 2 - .03 + k))) for y in (.12, h - .1)] for x, k in p]
        for a, b in zip(vs, vs[1:]): bm.faces.new((a[0], b[0], b[1], a[1]) if s > 0 else (a[0], a[1], b[1], b[0]))
        put('paint', bm)
    for x in (-1, 1):
        for z in (-1, 1): box('paint', x * (w / 2 - .06), 0, z * (d / 2 - .06), .12, h, .12, .01)
    for y in (0, h - .12):
        for z in (-1, 1): box('paint', 0, y, z * (d / 2 - .05), w - .2, .12, .1, .01)
        for x in (-1, 1): box('paint', x * (w / 2 - .05), y, 0, .1, .12, d - .2, .01)
    box('paint', 0, h - .06, 0, w - .15, .05, d - .15, .005); box('paint', -w / 2 + .06, .1, 0, .05, h - .2, d - .2, .005)
    for z in (-1, 1): box('paint', w / 2 - .05, .1, z * d * .24, .05, h - .22, d * .46, .01); [cyl('steel', w / 2 + .0, .15, z * d * k, .018, h - .3) for k in (.12, .33)]
def lounger(w, h, d):
    for x in (-1, 1): box('wood', x * (w / 2 - .04), .22, 0, .06, .07, d, .008); [box('wood', x * (w / 2 - .04), 0, z, .06, .24, .06, .008) for z in (-d / 2 + .15, d / 2 - .15)]
    soft('canvas', 0, .27, .28, w - .06, .11, d * .68, .04, .01); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.12, segments=3, affect='EDGES'); put('canvas', bm, Matrix.Translation((0, .46, -d * .3)) @ Matrix.Rotation(.75, 4, 'X') @ Matrix.Diagonal((w - .06, .1, .72, 1)))
def planter(w, h, d):
    box('white', 0, 0, 0, w, .52, d, .016, 3); box('earth', 0, .5, 0, w - .12, .025, d - .12, 0)
    box('glow', 0, .015, d / 2 + .004, w - .3, .02, .015, 0); lamp((0, .1, d / 2 + .16), WARM, 9, .3)
    n = int(w / .55)
    for i in range(n):
        x = -w / 2 + .32 + i * (w - .64) / max(1, n - 1)
        if (i * 7 + int(w)) % 3 == 0: shrub(x, .56, random.uniform(-.1, .1), random.uniform(.24, .33))
        else: grass(x, .5, random.uniform(-.12, .12), 75, random.uniform(.55, .85), .17)
def cabana(w, h, d):
    for x in (-1, 1):
        for z in (-1, 1): box('wood', x * (w / 2 - .12), 0, z * (d / 2 - .12), .13, h - .16, .13, .01)
    for z in (-1, 1): box('wood', 0, h - .2, z * (d / 2 - .12), w, .16, .1, .01)
    for x in (-1, 1): box('wood', x * (w / 2 - .12), h - .2, 0, .1, .15, d, .01)
    for i in range(15): box('wood', -w / 2 + .1 + i * (w - .2) / 14, h - .05, 0, .09, .05, d, .006)
    box('white', 0, 0, 0, 2, .2, 1.9, .015); soft('canvas', 0, .2, 0, 1.96, .22, 1.86, .07, .02)
    for i, x in enumerate((-.6, 0, .6)): soft('canvas' if i % 2 else 'leather', x, .42, -.72, .5, .36, .16, .06, .03)
    for x in (-1, 1):
        for z in (-1, 1):
            bm = bmesh.new(); prev = None
            for i in range(25):
                t = i / 24; a = t * math.tau * 5; cx, cz = x * (w / 2 - .14 - .28 * t), z * (d / 2 - .26 + .035 * math.sin(a)); cur = [bm.verts.new((cx + .015 * math.cos(a), y, cz)) for y in (.03, h - .22)]
                if prev: bm.faces.new((prev[0], cur[0], cur[1], prev[1]))
                prev = cur
            put('drape', bm)
    ball('glow', 0, h - .38, 0, .09); cyl('dark', 0, h - .3, 0, .008, .14, n=6, bev=0); lamp((0, h - .55, 0), WARM, 50, .12)
def cradle(w, h, d):
    box('steel', 0, h - .06, 0, w, .06, d, .008)
    for y in (h + .5, h + 1.02):
        tube('steel', [(-w / 2 + .03, y, -d / 2 + .5), (-w / 2 + .03, y, d / 2 - .03), (w / 2 - .03, y, d / 2 - .03), (w / 2 - .03, y, -d / 2 + .5)], .022)
    for x in (-w / 2 + .03, w / 2 - .03): tube('dark', [(x, h, 0), (x, h + 2.2, 0)], .03); tube('dark', [(x, h + 2.2, 0), (x, h + 2.2, -2.4)], .04); tube('dark', [(x, h + 2.2, -2.4), (x, h + .1, -2.4)], .03)
def rail(w, h, d):
    p = [(0, 0 + .95 + i * .25, -i * .42) for i in (0, 20)]
    tube('dark', [(0, .3, .1), (0, 1.2, .1), (0, 1.2 + 4.75, -7.98), (0, 5.95, -10.2)], .024)
    for i in range(0, 20, 3): tube('dark', [(0, .2 + i * .25, -.21 - i * .42), (0, 1.33 + i * .25, -.21 - i * .42)], .016, 6)
    for z in (-8.6, -10): tube('dark', [(0, 4.9, z), (0, 5.95, z)], .016, 6)
def heater():
    cyl('steel', 0, 0, 0, .23, .52, n=28, r2=.19, bev=.02); cyl('steel', 0, .5, 0, .03, 1.45); cyl('dark', 0, 1.92, 0, .1, .28, n=20, cap=False); cyl('fire', 0, 1.93, 0, .085, .26, n=20); cyl('steel', 0, 2.24, 0, .44, .13, n=36, r2=.1, bev=.004); cyl('dark', 0, 1.88, 0, .13, .04)
def vent():
    r = L['VENT_R']; cyl('dark', 0, 0, 0, r + .1, .05, n=44, bev=.015)
    for i in range(6): q = r * (i + .6) / 6.2; tube('steel', [(q * math.cos(a), .055, q * math.sin(a)) for a in (j / 40 * math.tau for j in range(40))], .018, 6, True)
    for i in range(4): a = i / 4 * math.pi; tube('steel', [(-r * math.cos(a), .06, -r * math.sin(a)), (r * math.cos(a), .06, r * math.sin(a))], .02, 6)
    tube('aqua', [((r + .06) * math.cos(a), .05, (r + .06) * math.sin(a)) for a in (j / 48 * math.tau for j in range(48))], .022, 6, True)

# ---------------------------------------------------------------- the place
FLAT = {'slab', 'marble', 'mosaic', 'felt', 'lamp', 'brass', 'dance'}
for b in L['BOXES']:
    if b.get('only') == 'feel' or b['m'] in ('none', 'crate'): continue
    a, c = b['a'], b['b']; ground = a[1] <= .001 and c[1] > .1
    if b['m'] == 'dance':
        cube('dark', a, c, .012); nx, nz = 6, 5; w, d = (c[0] - a[0] - .1) / nx, (c[2] - a[2] - .1) / nz
        for i in range(nx):
            for j in range(nz): cube('tilelight' if (i + j) % 2 else 'tiledark', (a[0] + .05 + i * w + .02, c[1] - .01, a[2] + .05 + j * d + .02), (a[0] + .05 + (i + 1) * w - .02, c[1] + .008, a[2] + .05 + (j + 1) * d - .02), .004, 1)
        for x in (-1.6, 1.6): lamp((x, .8, 0), RED, 40, .9)
        continue
    cube(b['m'], a, c, 0 if b['m'] in FLAT else .02 if b['m'] in ('conc', 'white') else .01, 2, [(1, -1)] if ground or b['m'] in ('slab', 'marble') else ())
def crate(a, c):
    w = [c[i] - a[i] for i in range(3)]; cube('wood', [a[i] + .03 for i in range(3)], [c[i] - .03 for i in range(3)], .004)
    t = .1
    for k in range(3):
        i, j = (k + 1) % 3, (k + 2) % 3
        for p in (0, 1):
            for q in (0, 1):
                lo, hi = list(a), list(c); lo[i] = c[i] - t if p else a[i]; hi[i] = c[i] if p else a[i] + t; lo[j] = c[j] - t if q else a[j]; hi[j] = c[j] if q else a[j] + t; cube('wood', lo, hi, .008)
for b in L['BOXES']:
    if b['m'] == 'crate': crate(b['a'], b['b'])
for p in L['PROPS']:
    AT = Matrix.Translation(p['at']) @ Matrix.Rotation(p['turn'] * math.pi / 2, 4, 'Y')
    if p['kind'] == 'rail': AT = Matrix.Translation((p['at'][0], 0, 8.4) if p['turn'] == 0 else (9.4, 0, p['at'][2])) @ Matrix.Rotation(p['turn'] * math.pi / 2, 4, 'Y')
    if p['kind'] == 'cradle': AT = AT @ Matrix.Rotation(0, 4, 'Y')
    globals()[p['kind']](*p['size'])
AT = Matrix()
for v in L['VENTS']: AT = Matrix.Translation((v['x'], v['y'], v['z'])); vent(); lamp((0, .5, 0), AQUA, 12, .5)
for i, h in enumerate(L['HEATERS']): AT = Matrix.Translation(h); lamp((0, 1.75, 0), (1, .33, .06), 60, .2)
AT = Matrix()
# red light in a cove round the club's ceiling, and along the edge of its roof outside
for z in (-1, 1): cube('neonred', (-12.7, 4.42, z * 8.62 - .02), (12.7, 4.46, z * 8.62 + .02), 0) if z > 0 else None
cube('neonred', (12.6, 4.42, -8.6), (12.64, 4.46, 8.6), 0)
for x in (-9, -3, 3, 9): lamp((x, 4.25, 8.2), RED, 42, .8)
for z in (-5, 0, 5): lamp((12.2, 4.25, z), RED, 42, .8)
for x0, x1, z in ((-13.62, 13.62, 9.62),): cube('neonred', (x0, 4.62, z), (x1, 4.66, z + .03), 0)
for s in (-1, 1): cube('neonred', (s * 13.62 - .015, 4.62, -9.6), (s * 13.62 + .015, 4.66, 9.6), 0)
for l in L['LIFTS']: lamp(((l['x0'] + l['x1']) / 2, 2.3, -7.3), (1, .8, .6), 40, .3)
for h in L['HOUSES']: lamp((h['x'], 2.05, h['z'] + 1.05), (1, .8, .6), 22, .15)
# lamps under the water's edge
Pz = L['POOL']
for i in range(5):
    z = -6.4 + i * 3.2
    for s, x in ((1, Pz['x0'] + .05), (-1, Pz['x1'] - .05)): cyl('aqua', x + s * .0, -.62, z, .11, .03, 'x', 20, bev=0); lamp((x + s * .35, -.6, z), AQUA, 44, .2)
# where the helicopters land
c = L['PAD']
def ring(m, r0, r1, y, n=72):
    bm = bmesh.new(); v = [[bm.verts.new((c['x'] + r * math.cos(a), y, c['z'] + r * math.sin(a))) for r in (r0, r1)] for a in (i / n * math.tau for i in range(n))]
    for i in range(n): a, b = v[i], v[(i + 1) % n]; bm.faces.new((a[0], b[0], b[1], a[1]))
    put(m, bm)
ring('line', 4.05, 4.3, 1.006); ring('line', 3.75, 3.82, 1.006)
for x0, x1, z0, z1 in ((-1.35, -.85, -1.7, 1.7), (.85, 1.35, -1.7, 1.7), (-.85, .85, -.25, .25)): cube('line', (c['x'] + x0, 1, c['z'] + z0), (c['x'] + x1, 1.006, c['z'] + z1), 0, skip=[(1, -1)])
for i in range(12): a = (i + .5) / 12 * math.tau; x, z = c['x'] + 4.65 * math.cos(a), c['z'] + 4.65 * math.sin(a); cyl('dark', x, 1, z, .08, .04, n=14); ball('aqua', x, 1.05, z, .045, n=10)

# ---------------------------------------------------------------- things that move or break, kept apart
PARTS = {}
def part(name, f):
    global TO, AT
    TO, AT = Kit(), Matrix(); f(); PARTS[name] = TO; TO = K; AT = Matrix()
def bottle(k):
    pr = [[(0, 0), (.036, 0), (.038, .01), (.038, .17), (.03, .205), (.013, .235), (.013, .29), (0, .29)], [(0, 0), (.045, 0), (.046, .01), (.046, .12), (.04, .15), (.015, .17), (.015, .23), (0, .23)], [(0, 0), (.03, 0), (.031, .01), (.031, .2), (.024, .25), (.012, .29), (.012, .34), (0, .34)]][k]
    bm = bmesh.new(); vs = [bm.verts.new((x, y, 0)) for x, y in pr]; [bm.edges.new(e) for e in zip(vs, vs[1:])]; bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 1, 0), angle=math.tau, steps=12); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('bottle', bm)
for i in range(3): part(f'bottle{i}', lambda: bottle(i))
part('heater', heater)
def heli():
    """a sleek transport, its nose along +z, its skids' feet at y 0"""
    sect = [(-1.7, .12, .16, 1.75), (-1.2, .5, .5, 1.6), (-.5, .92, .82, 1.42), (.6, 1.0, .9, 1.38), (1.6, .96, .85, 1.32), (2.4, .74, .64, 1.2), (3.0, .38, .34, 1.05), (3.2, .06, .06, 1.0)]; bm = bmesh.new(); R = []; n = 24
    for z, w, h, y in sect: R.append([bm.verts.new((w * math.copysign(abs(math.cos(a)) ** .75, math.cos(a)), y + h * math.copysign(abs(math.sin(a)) ** .75, math.sin(a)), z)) for a in (i / n * math.tau for i in range(n))])
    for a, b in zip(R, R[1:]):
        for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('heli', bm)
    bm = bmesh.new(); R = []
    for z, r, y in ((-1.4, .34, 1.75), (-2.6, .22, 1.85), (-4.6, .13, 2.0), (-5.3, .1, 2.08)): R.append([bm.verts.new((r * math.cos(a), y + r * math.sin(a), z)) for a in (i / 14 * math.tau for i in range(14))])
    for a, b in zip(R, R[1:]):
        for j in range(14): bm.faces.new((a[j], a[(j + 1) % 14], b[(j + 1) % 14], b[j]))
    bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('heli', bm)
    cube('heli', (-.04, 1.9, -5.7), (.04, 3.1, -5.1), .02); cube('heli', (-1, 2.0, -4.9), (1, 2.05, -4.5), .015); soft('heli', 0, 2.1, -.3, .9, .5, 2.2, .2, .05); cyl('dark', 0, 2.55, 0, .07, .42)
    for s in (-1, 1):
        cube('canopy', (s * .97 - .06, 1.32, -.35), (s * .97 + .06, 1.95, .75), .05); cube('canopy', (s * .9 - .09, 1.3, 1.0), (s * .9 + .09, 1.88, 1.75), .05); tube('dark', [(s * .95, .05, -1.5), (s * .95, .03, 1.7), (s * .95, .15, 2.1), (s * .95, .35, 2.3)], .045); [tube('dark', [(s * .95, .05, z), (s * .7, .65, z)], .035) for z in (-.9, 1.2)]
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=1); put('canopy', bm, Matrix.Translation((0, 1.45, 2.05)) @ Matrix.Diagonal((.72, .55, .88, 1)))
    ball('neonred', 0, .5, .4, .05); ball('neonred', 0, 3.12, -5.4, .05); ball('glow', 0, .75, 2.55, .09)
part('heli', heli)
def rotor():
    cyl('dark', 0, -.05, 0, .16, .12)
    for i in range(4): b = bmesh.new(); bmesh.ops.create_cube(b, size=1); put('dark', b, Matrix.Rotation(i * math.pi / 2, 4, 'Y') @ Matrix.Translation((2.6, 0, 0)) @ Matrix.Rotation(.07, 4, 'X') @ Matrix.Diagonal((4.9, .025, .24, 1)))
part('rotor', rotor)
def knife(): cube('dark', (-.012, -.06, -.016), (.012, .06, .016), .005); cube('steel', (-.02, .06, -.02), (.02, .072, .02), .003); bm = bmesh.new(); f = [(-.002, .07, -.016), (.002, .07, -.016), (.002, .07, .014), (-.002, .07, .014), (0, .27, .012), (0, .24, -.016)]; v = [bm.verts.new(p) for p in f]; [bm.faces.new([v[i] for i in q]) for q in ((0, 1, 5), (1, 2, 4, 5), (2, 3, 4), (3, 0, 5, 4), (0, 3, 2, 1))]; put('steel', bm)
part('knife', knife)

# ---------------------------------------------------------------- one mesh of it all, with room for the light
COL = {'slab': (.1, .085, .075), 'marble': (.165, .12, .09), 'mosaic': (.1, .3, .33), 'white': (.42, .38, .36), 'dark': (.025, .025, .028), 'stone': (.06, .055, .06), 'conc': (.2, .19, .18), 'felt': (.05, .05, .052), 'pad': (.07, .07, .075), 'line': (.75, .68, .5), 'wood': (.11, .06, .035), 'planks': (.12, .07, .045), 'brass': (.5, .33, .13), 'leather': (.16, .012, .014), 'steel': (.28, .28, .29), 'rubber': (.02, .02, .02), 'canvas': (.55, .5, .44), 'drape': (.6, .55, .5), 'earth': (.03, .022, .015), 'paint': (.32, .05, .03), 'leaf': (.03, .06, .02), 'blade': (.16, .12, .04), 'tiledark': (.02, .02, .02), 'heli': (.03, .03, .035), 'canopy': (.02, .02, .02), 'bottle': (.2, .1, .03)}
GLOW = {'glow': (WARM, 14), 'lamp': ((1, .85, .7), 10), 'amber': (AMBER, 2.2), 'neon': (RED, 7), 'neonred': (RED, 12), 'aqua': (AQUA, 9), 'tilelight': ((1, .05, .07), 1.6), 'fire': ((1, .4, .08), 16)}
def finish(name, bm):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-9], context='FACES'); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38)); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial')
    if name in GLOW: n = t.nodes.new('ShaderNodeEmission'); n.inputs[0].default_value = (*GLOW[name][0], 1); n.inputs[1].default_value = GLOW[name][1] * .25
    else: n = t.nodes.new('ShaderNodeBsdfDiffuse'); n.inputs[0].default_value = (*COL[name], 1)
    t.links.new(n.outputs[0], out.inputs[0]); me.materials.append(m); return o
FREE = {'leaf', 'blade', 'drape'} | set(GLOW)   # these take their light from the grid, or give it
OBJ = {m: finish(m, b) for m, b in K.bm.items()}
lit = [o for m, o in OBJ.items() if m not in FREE]
for o in lit: o.data.uv_layers.new(name='lm')
bpy.context.view_layer.objects.active = lit[0]
for o in bpy.data.objects: o.select_set(o in lit)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); T0 = time.time()
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=1.5 / PX, area_weight=0, correct_aspect=False, scale_to_bounds=False, margin_method='FRACTION')
bpy.ops.object.mode_set(mode='OBJECT')
for o in lit:   # (a face the unwrapping passed over still has the whole picture: it is given a corner of it)
    me = o.data; u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['lm'].data.foreach_get('uv', u); u = u.reshape(-1, 2); bad = 0
    for f in me.polygons:
        q = u[f.loop_start:f.loop_start + f.loop_total]; x, y = q[:, 0], q[:, 1]
        if abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) > 2 * (f.area / 9293) * 3 + 1e-3: u[f.loop_start:f.loop_start + f.loop_total] = (.9995, .9995); bad += 1
    if bad: print('PACKED', o.name, bad, 'faces unwrapped by hand'); me.uv_layers['lm'].data.foreach_set('uv', u.ravel())
print('PACKED uv', round(time.time() - T0, 1), 's')

def grab(o, lm):
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); li = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', li)
    nr = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); uv = np.full((n, 2), 1., np.float32)
    if lm: q = np.empty(n * 2, np.float32); me.uv_layers['lm'].data.foreach_get('uv', q); uv = np.clip(q.reshape(-1, 2), 0, 65534 / 65535)
    tr = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tr); return v[li], nr, uv, tr
META = {'parts': {}, 'px': PX}; BIN = bytearray()
def pack(key, P, N, U, T, mats=None):
    lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype(np.uint16); nn = np.round(N * 127).astype(np.int8); u = np.round(U * 65535).astype(np.uint16)
    rec = np.zeros(len(P), dtype=[('p', '<u2', 4), ('n', 'i1', 4), ('u', '<u2', 2)]); rec['p'][:, :3] = q; rec['n'][:, :3] = nn; rec['u'] = u
    un, inv = np.unique(rec, return_inverse=True); idx = inv[T].astype(np.uint32); e = {'n': len(un), 'i': len(idx), 'lo': lo.tolist(), 'hi': hi.tolist(), 'at': len(BIN)}
    BIN.extend(un['p'].tobytes()); BIN.extend(un['n'].tobytes()); BIN.extend(un['u'].tobytes()); BIN.extend(idx.tobytes()); META['parts'][key] = e
tris = 0
for m, o in OBJ.items(): g = grab(o, m not in FREE); tris += len(g[3]) // 3; pack(m, *g)
for name, k in PARTS.items():
    for m, b in k.bm.items(): o = finish(m, b); g = grab(o, False); pack(f'{name}/{m}', *g); bpy.data.objects.remove(o)
os.makedirs(OUT, exist_ok=True)
if NIGHT:   # (the unwrapping comes out a little different each time: the model as it was saved is the one its light is for)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
    with bpy.data.libraries.load(f'{W}/arena.blend') as (src, dst): dst.objects = [o for o in src.objects]
    OBJ = {}
    for o in dst.objects:
        if o and o.type == 'MESH' and o.name in COL | GLOW: sc.collection.objects.link(o); OBJ[o.name] = o
    lit = [o for m, o in OBJ.items() if m not in FREE]; ship = gzip.open(f'{OUT}/arena.binz').read(); info = json.load(open(f'{OUT}/arena.json'))['parts']
    for m, o in OBJ.items():
        BIN.clear(); pack(m, *grab(o, m not in FREE)); e = info[m]
        if bytes(BIN) != ship[e['at']:e['at'] + len(BIN)]: print('PACKED', m, 'is not the one shipped'); sys.exit(4)
    print('PACKED the model shipped, all', len(OBJ), 'parts of it')
else:
    with gzip.GzipFile(f'{OUT}/arena.binz', 'wb', 9, mtime=0) as f: f.write(BIN)
print('PACKED arena', tris, 'tris', os.path.getsize(f'{OUT}/arena.binz') // 1024, 'KB')
if not NIGHT: bpy.ops.wm.save_as_mainfile(filepath=f'{W}/arena.blend')

# ---------------------------------------------------------------- the light
def save_meta(): json.dump(META, open(f'{OUT}/arena.json', 'w'), separators=(',', ':'))
if '--no-bake' in A:
    try: old = json.load(open(f'{OUT}/arena.json')); META['light'] = old.get('light')
    except Exception: pass
    save_meta(); sys.exit(0)
sc.render.engine = 'CYCLES'; cy = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = True
cy.device = 'GPU'; cy.max_bounces = 7; cy.diffuse_bounces = 6; cy.use_adaptive_sampling = False; cy.sample_clamp_indirect = 8; cy.sample_clamp_direct = 0; cy.use_denoising = False
up = np.load(f'{W}/{"sky_night" if NIGHT else "sky_up"}.npy'); H, Wd = up.shape[:2]; im = bpy.data.images.new('env', Wd, H * 2, float_buffer=True); full = np.ones((H * 2, Wd, 4), np.float32); full[H:, :, :3] = up[::-1]
g = np.linspace(1, 0, H)[::-1, None, None]; full[:H, :, :3] = np.array([.05, .035, .06] if NIGHT else [.16, .06, .035]) * (.35 + .65 * g ** 3); im.pixels.foreach_set(full.ravel()); im.update()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); c0 = t.nodes.new('ShaderNodeTexCoord'); se = t.nodes.new('ShaderNodeSeparateXYZ'); ng = t.nodes.new('ShaderNodeMath'); ng.operation = 'MULTIPLY'; ng.inputs[1].default_value = -1; co = t.nodes.new('ShaderNodeCombineXYZ'); en = t.nodes.new('ShaderNodeTexEnvironment'); en.image = im; bg = t.nodes.new('ShaderNodeBackground'); wo = t.nodes.new('ShaderNodeOutputWorld')
for a, b in ((c0.outputs['Generated'], se.inputs[0]), (se.outputs[0], co.inputs[0]), (se.outputs[2], ng.inputs[0]), (ng.outputs[0], co.inputs[1]), (se.outputs[1], co.inputs[2]), (co.outputs[0], en.inputs[0]), (en.outputs[0], bg.inputs[0]), (bg.outputs[0], wo.inputs[0])): t.links.new(a, b)
SUN = Vector((.35, .21, .9)).normalized(); sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = 0 if NIGHT else 11; sd.color = (1, .47, .2); sd.angle = .012; so = bpy.data.objects.new('sun', sd); so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = SUN.to_track_quat('Z', 'Y'); sc.collection.objects.link(so)
for p, c, e, r in LAMPS: d = bpy.data.lights.new('l', 'POINT'); d.color = c; d.energy = e * (1.7 if NIGHT and c in (RED, AQUA) else 1.15 if NIGHT else 1); d.shadow_soft_size = r; o = bpy.data.objects.new('l', d); o.location = p; sc.collection.objects.link(o)
def bake(objs, img, spp, passes):
    cy.samples = spp
    for o in objs:
        for m in o.data.materials:
            n = m.node_tree.nodes.get('bk') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'bk'; n.image = img; m.node_tree.nodes.active = n
    for o in bpy.data.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]; t0 = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=6 if len(objs) > 1 else 0, margin_type='EXTEND', use_clear=True); print('BAKE', img.name, round(time.time() - t0, 1), 's')
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(img.size[1], img.size[0], 4)[..., :3]
# the grid: a small cube at each point, six faces, three pixels square each
G = L['GRID']; ct = G['nx'] * G['ny'] * G['nz']; cols = 256; rows = math.ceil(ct * 6 / cols); s = .03
D = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], np.float32); zz, yy, xx = np.meshgrid(range(G['nz']), range(G['ny']), range(G['nx']), indexing='ij'); C = np.stack([G['x'] + xx * G['gap'], G['y'] + yy * G['gap'], G['z'] + zz * G['gap']], -1).reshape(-1, 3).astype(np.float32)
V = []; UV = []
for f, d in enumerate(D):
    a = np.roll(d, 1); b = np.cross(d, a); c = C + d * s; V.append(np.stack([c + (-a - b) * s * .9, c + (a - b) * s * .9, c + (a + b) * s * .9, c + (-a + b) * s * .9], 1)); k = np.arange(ct) * 6 + f; x, y = k % cols, k // cols; UV.append(np.stack([np.stack([(x + i) / cols, (y + j) / rows], -1) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))], 1))
V = np.stack(V, 1).reshape(-1, 3); UV = np.stack(UV, 1).reshape(-1, 2); me = bpy.data.meshes.new('probes'); me.from_pydata(V.tolist(), [], np.arange(len(V)).reshape(-1, 4).tolist()); l = me.uv_layers.new(name='lm'); l.data.foreach_set('uv', UV.astype(np.float32).ravel()); pm = bpy.data.materials.new('probe'); pm.use_nodes = True; tt = pm.node_tree; tt.nodes.clear(); df = tt.nodes.new('ShaderNodeBsdfDiffuse'); df.inputs[0].default_value = (1, 1, 1, 1); ou = tt.nodes.new('ShaderNodeOutputMaterial'); tt.links.new(df.outputs[0], ou.inputs[0]); me.materials.append(pm); po = bpy.data.objects.new('probes', me); sc.collection.objects.link(po)
for k in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission'): setattr(po, k, False)
pi = bpy.data.images.new('probes', cols * 3, rows * 3, float_buffer=True)
def grid(passes, spp): a = bake([po], pi, spp, passes); return a[1::3, 1::3].reshape(-1, 3)[:ct * 6].reshape(ct, 6, 3)
ALL = {'DIRECT', 'INDIRECT'}
pf = grid(ALL, max(64, SPP // 2)); lights = [o for o in bpy.data.objects if o.type == 'LIGHT']
L0 = bake(lit, bpy.data.images.new('light', PX, PX, float_buffer=True), SPP, ALL)
if NIGHT: ps = pf * 0; np.save(f'{W}/N0.npy', L0.astype(np.float16))
# the sun by itself, to be taken away again
for o in lights: o.hide_render = o is not so and not NIGHT
bg.inputs[1].default_value = 0
for m in GLOW:
    q = bpy.data.materials.get(m)
    if q: next(n for n in q.node_tree.nodes if n.type == 'EMISSION').inputs[1].default_value = 0
if not NIGHT: ps = grid({'DIRECT'}, 16); L1 = bake(lit, bpy.data.images.new('sun', PX, PX, float_buffer=True), 24, {'DIRECT'})
if not NIGHT: np.save(f'{W}/L0.npy', L0.astype(np.float16)); np.save(f'{W}/L1.npy', L1.astype(np.float16))
META['light'] = 6.   # (light.py makes the pictures)
# each point: how much light there is, and which way it comes from (points buried in something take their neighbours')
p = np.maximum(0, pf - ps); dead = p.sum((1, 2)) < 2e-3; Q = p.reshape(G['nz'], G['ny'], G['nx'], 6, 3); Dd = dead.reshape(G['nz'], G['ny'], G['nx']).copy()
for _ in range(4):
    if not Dd.any(): break
    ac = np.zeros_like(Q); n = np.zeros(Dd.shape, np.float32)
    for ax in range(3):
        for s_ in (-1, 1): r = np.roll(Q, s_, ax); k = ~np.roll(Dd, s_, ax); ac += r * k[..., None, None]; n += k
    hit = Dd & (n > 0); Q[hit] = ac[hit] / n[hit][:, None, None]; Dd &= ~hit
p = Q.reshape(ct, 6, 3); sh = np.zeros((ct, 3, 4), np.float32); sh[..., 0] = p.mean(1)
for k in range(3): sh[..., 1 + k] = (p[:, k * 2] - p[:, k * 2 + 1]) * .5
open(f'{OUT}/probes{"_night" if NIGHT else ""}.bin', 'wb').write(sh.astype(np.float16).tobytes()); print('PACKED probes', dead.sum(), 'buried of', ct, 'mean', sh[..., 0].mean(0).round(3))
if not NIGHT: save_meta()
