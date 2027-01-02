# The MV Meridian Star, modelled and lit: blender -b -P tools/lastbird/blend/ship.py -- LEVEL.json WORK [--px 4096] [--spp 128] [--no-bake]
# The game's axes as they are: y up, metres. Out come public/lastbird/ship.binz + .json (a mesh a material a stretch of ship; each
# corner has its place in the light picture, a colour, and how rusty it is), L0/L1.npy for light.py, and probes.bin.
import bpy, bmesh, json, math, sys, os, gzip, random, time
import numpy as np
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; L = json.load(open(A[0])); W = A[1]; T00 = time.time()
def opt(k, d): return int(A[A.index('--' + k) + 1]) if '--' + k in A else d
PX, SPP, OUT = opt('px', 4096), opt('spp', 128), 'public/lastbird'
random.seed(7); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

# ---------------------------------------------------------------- making things
class Kit:
    def __init__(s): s.bm = {}
    def of(s, m):
        if m not in s.bm: b = bmesh.new(); b.loops.layers.float_color.new('c'); s.bm[m] = b
        return s.bm[m]
    def add(s, m, src, mat, c, rust):
        l = src.loops.layers.float_color.get('c')
        if l is None:
            l = src.loops.layers.float_color.new('c'); q = (*c, rust)
            for f in src.faces:
                for k in f.loops: k[l] = q
        me = bpy.data.meshes.new('t'); src.to_mesh(me); src.free(); me.transform(mat)
        if mat.determinant() < 0: me.flip_normals()
        s.of(m).from_mesh(me); bpy.data.meshes.remove(me)
K = Kit(); AT = Matrix(); TO = K
WHITE, CREAM, OXIDE, DARK, STEEL, YEL, ORANGE, NAVY, RED, WOOD, GREEN, BLACK = (.52, .51, .48), (.46, .45, .37), (.16, .05, .033), (.035, .037, .04), (.23, .235, .24), (.62, .38, .03), (.72, .16, .02), (.018, .032, .06), (.33, .025, .02), (.25, .16, .085), (.05, .12, .07), (.012, .012, .013)
BOXC = [(.018, .075, .2), (.36, .03, .022), (.5, .5, .48), (.56, .15, .02), (.02, .135, .085), (.035, .19, .27), (.2, .05, .035), (.5, .36, .05), (.1, .112, .13)]
def put(m, bm, c=DARK, rust=.15, mat=None): TO.add(m, bm, AT @ mat if mat else AT, c, rust)
def cube(m, a, b, c=DARK, rust=.15, bev=.01, seg=1, skip=(), rot=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); d = [max(1e-4, b[i] - a[i]) for i in range(3)]
    for v in bm.verts: v.co = Vector([a[i] + (v.co[i] + .5) * d[i] for i in range(3)])
    if skip: bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(abs(f.normal[k] - s) < .1 for k, s in skip)], context='FACES')
    bev = min(bev, min(d) * .45)
    if bev > .002: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=bev, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    put(m, bm, c, rust)
def box(m, x, y, z, w, h, d, c=DARK, rust=.15, bev=.01, seg=1): cube(m, (x - w / 2, y, z - d / 2), (x + w / 2, y + h, z + d / 2), c, rust, bev, seg)
AXIS = {'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'z': Matrix()}
def cyl(m, x, y, z, r, h, c=DARK, rust=.15, ax='y', n=14, r2=None, bev=.006, cap=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bev and cap and n > 8: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)], offset=min(bev, r * .4, h * .4), segments=1, profile=.5, affect='EDGES')
    put(m, bm, c, rust, Matrix.Translation((x, y, z)) @ AXIS[ax] @ Matrix.Translation((0, 0, h / 2)))
def ball(m, x, y, z, r, c=DARK, rust=.1, s=(1, 1, 1), n=14): bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(6, n // 2), radius=r); put(m, bm, c, rust, Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*s, 1)))
def tube(m, pts, r, c=DARK, rust=.15, n=6, closed=False):
    P = [Vector(p) for p in pts]; bm = bmesh.new(); rings = []; side = None; k = len(P)
    for i, p in enumerate(P):
        a, b = (P[i - 1], P[(i + 1) % k]) if closed else (P[max(0, i - 1)], P[min(k - 1, i + 1)])
        t = (b - a).normalized(); side = t.orthogonal().normalized() if side is None or (side - t * side.dot(t)).length < 1e-3 else (side - t * side.dot(t)).normalized(); up = t.cross(side)
        rings.append([bm.verts.new(p + (side * math.cos(q) + up * math.sin(q)) * r) for q in (j / n * math.tau for j in range(n))])
    for i in range(k if closed else k - 1):
        a, b = rings[i], rings[(i + 1) % k]
        for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put(m, bm, c, rust)
def hoop(m, x, y, z, R, r, c, rust=.1, ax='y', n=24, k=6): tube(m, [{'y': (x + R * math.cos(a), y, z + R * math.sin(a)), 'z': (x + R * math.cos(a), y + R * math.sin(a), z), 'x': (x, y + R * math.cos(a), z + R * math.sin(a))}[ax] for a in (i / n * math.tau for i in range(n))], r, c, rust, k, True)
def quad(m, v, c, rust=0):
    bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in v]); put(m, bm, c, rust)
FONT = '/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf'; STENCIL = '/System/Library/Fonts/Supplemental/Impact.ttf'
TEXTS = {}
def text(m, s, size, mat, c=WHITE, rust=.1, font=FONT, res=1):
    k = (s, font, res)
    if k not in TEXTS:
        u = bpy.data.curves.new('t', 'FONT'); u.body = s; u.size = 1; u.align_x = 'CENTER'; u.align_y = 'CENTER'; u.resolution_u = res; u.font = bpy.data.fonts.load(font, check_existing=True)
        o = bpy.data.objects.new('t', u); sc.collection.objects.link(o); TEXTS[k] = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(TEXTS[k])
    for l in list(bm.loops.layers.uv): bm.loops.layers.uv.remove(l)
    put(m, bm, c, rust, mat @ Matrix.Scale(size, 4))
FACE = {'+z': Matrix(), '-z': Matrix.Rotation(math.pi, 4, 'Y'), '+x': Matrix.Rotation(math.pi / 2, 4, 'Y'), '-x': Matrix.Rotation(-math.pi / 2, 4, 'Y'), '+y': Matrix.Rotation(-math.pi / 2, 4, 'X')}
def sign(s, size, at, face, c=WHITE, m='mark', turn=0, font=FONT): text(m, s, size, Matrix.Translation(at) @ FACE[face] @ Matrix.Rotation(turn, 4, 'Z'), c, .05, font)
def plate(s, at, face, w, h, bg, fg, size):
    if w < .05: return
    t = Matrix.Translation(at) @ FACE[face]; b = bmesh.new(); bmesh.ops.create_cube(b, size=1); put('gear', b, bg, .1, t @ Matrix.Diagonal((w, h, .012, 1))); text('mark', s, size, t @ Matrix.Translation((0, 0, .009)), fg, 0)
LAMPS = []
TONE = {'sodium': (1, .5, .16), 'white': (1, .86, .66), 'red': (1, .05, .03), 'cold': (.72, .9, 1)}
def lamp(p, c, w, r=.08): LAMPS.append((AT @ Vector(p), TONE[c] if isinstance(c, str) else c, w, r))

# ---------------------------------------------------------------- what stands about (at the origin, facing +z)
def woodbox(w, h, d, c):
    n = max(4, round((h - .1) / .135)); q = (h - .1) / n; T = (.31, .205, .115)
    for i in range(n): k = random.uniform(.84, 1.1); cube('wood', (-w / 2 + .03, .07 + i * q + .004, -d / 2 + .028), (w / 2 - .03, .07 + (i + 1) * q - .004, d / 2 - .028), [x * k for x in T], 0, .005)
    P = (.37, .25, .145)
    for x in (-1, 1):
        for z in (-1, 1): box('wood', x * (w / 2 - .055), 0, z * (d / 2 - .014), .1, h, .03, P, 0, .005); box('wood', x * (w / 2 - .014), 0, z * (d / 2 - .055), .03, h, .1, P, 0, .005); [box('gear', x * (w / 2 - .055), y, z * (d / 2 + .001), .05, .05, .004, STEEL, .2, 0) for y in (.05, h - .1)]
    for y in (.02, h - .115):
        for s in (-1, 1): box('wood', 0, y, s * (d / 2 - .012), w - .2, .1, .03, P, 0, .005); box('wood', s * (w / 2 - .012), y, 0, .03, .1, d - .2, P, 0, .005)
    for s in (-1, 1): cube('wood', (-.05, .1, -.016), (.05, math.hypot(w - .24, h - .24) + .02, .014), P, 0, .004, rot=None) if False else None
    m = max(4, round(w / .15)); [box('wood', -w / 2 + w * (i + .5) / m, h - .028, 0, w / m - .008, .028, d, [x * random.uniform(.9, 1.1) for x in T], 0, .004) for i in range(m)]
    sign('FRAGILE', .11, (0, h * .56, d / 2 - .024), '+z', (.03, .03, .03), font=STENCIL); sign(f'NET {random.randint(18, 64) * 10} KG', .07, (0, h * .4, d / 2 - .024), '+z', (.03, .03, .03), font=STENCIL); sign('FRAGILE', .11, (0, h * .5, -d / 2 + .024), '-z', (.03, .03, .03), font=STENCIL)
def carton(x, y, z, w, h, d):
    k = random.uniform(.88, 1.1); C = [v * k for v in (.43, .295, .175)]; box('gear', x, y, z, w, h, d, C, 0, .006); box('gear', x, y + h - .001, z, w * .11, .003, d + .003, (.52, .4, .25), 0, 0); [box('gear', x, y + h * .72, z + s * (d / 2 + .0008), w * .11, h * .28, .002, (.52, .4, .25), 0, 0) for s in (-1, 1)]
    for s in (-1, 1): box('gear', x + w * .24, y + h * .3, z + s * (d / 2 + .0012), w * .26, h * .3, .002, (.6, .59, .55), 0, 0); [box('mark', x + w * (.15 + i * .035), y + h * .34, z + s * (d / 2 + .0035), w * .012 * (1 + i % 2), h * .1, .001, (.02, .02, .02), 0, 0) for i in range(6)]
def hardcase(x, y, z, w, h, d, c):
    box('gear', x, y, z, w, h * .62, d, c, 0, .016, 2); box('gear', x, y + h * .63, z, w, h * .36, d, c, 0, .016, 2); [box('gear', x + q * w, y + h * .06, z + s * (d / 2 + .004), .028, h * .9, .014, [v * .8 for v in c], 0, .004) for q in (-.4, -.13, .13, .4) for s in (-1, 1)]; [box('gear', x + q * w, y + h * .5, z + s * (d / 2 + .012), .05, h * .2, .014, BLACK, 0, .003) for q in (-.27, .27) for s in (-1, 1)]; box('gear', x, y + h * .3, z + d / 2 + .014, w * .22, .022, .02, BLACK, 0, .004); [box('gear', x + s * (w / 2 + .003), y + h * .1, z + q * d, .012, h * .8, .026, [v * .8 for v in c], 0, .003) for s in (-1, 1) for q in (-.3, .3)]
def pallet(w, h, d, c):
    for z in (-1, 0, 1): box('wood', 0, .0, z * (d / 2 - .06), w, .1, .1, (.33, .22, .13), 0, .005)
    for i in range(7): box('wood', -w / 2 + .07 + i * (w - .14) / 6, .1, 0, .12, .022, d, (.36, .245, .145), 0, .004)
    c = c or 0
    if c % 2 == 0:
        n = 3; q = (h - .13) / n
        for y in range(n):
            for x in range(2):
                for z in range(2): carton((x - .5) * w * .485 + random.uniform(-.006, .006), .124 + y * q, (z - .5) * d * .485 + random.uniform(-.006, .006), w * .47, q - .006, d * .47)
    else:
        n = 3; q = (h - .13) / n; col = (.055, .075, .05) if c == 1 else (.075, .08, .085)
        for y in range(n): hardcase(0, .124 + y * q, 0, w * .93, q - .008, d * .9, col)
    for x in (-.27, .27): box('gear', x * w, .12, 0, .022, h - .105, d * .985 + .012, BLACK, 0, .002)
def barrels(w, h, d, c):
    for i, (x, z) in enumerate(((-.32, -.32), (.32, -.3), (-.3, .32), (.33, .33))):
        q = [(.03, .09, .2), RED, (.03, .09, .2), YEL][i]; h2 = .88 if i != 2 else .88; cyl('gear', x, 0, z, .29, h2, q, .55, n=18, bev=.012)
        for y in (.3, .58): hoop('gear', x, y, z, .29, .012, q, .6, n=18, k=4)
        cyl('gear', x + .14, h2, z, .035, .02, STEEL, .2, n=8)
def vent(w, h, d, c): box('gear', 0, 0, 0, w * .6, h * .55, d * .6, WHITE, .55, .01); cyl('gear', 0, h * .5, 0, w * .36, h * .2, WHITE, .5, n=18); cyl('gear', 0, h * .66, 0, w * .52, h * .22, WHITE, .6, n=20, r2=w * .46); cyl('gear', 0, h * .88, 0, w * .46, h * .12, WHITE, .4, n=20, r2=w * .2); [box('gear', x, h * .1, d * .3, .05, .05, .03, STEEL, .5) for x in (-.15, .15)]
def hosebox(w, h, d, c):
    box('gear', 0, .35, 0, w, h - .35, d * .5, RED, .25, .015); box('gear', 0, .42, d * .26, w - .1, h - .5, .02, (.36, .03, .025), .2, .005); [box('gear', x, 0, 0, .05, .36, .05, STEEL, .6) for x in (-.28, .28)]; sign('FIRE HOSE', .11, (0, h * .72, d * .272), '+z'); cyl('gear', .22, h * .5, d * .28, .03, .03, STEEL, .2, 'z', 10)
def bollard(w, h, d, c):
    box('gear', 0, 0, 0, w, .07, d, DARK, .7)
    for z in (-.45, .45): cyl('gear', 0, .05, z, .2, h - .1, (.05, .055, .06), .75, n=18); cyl('gear', 0, h - .1, z, .25, .08, (.05, .055, .06), .8, n=18)
    hoop('gear', 0, .25, .45, .235, .035, (.35, .29, .18), 0, n=16); hoop('gear', 0, .32, .45, .24, .035, (.35, .29, .18), 0, n=16); hoop('gear', .01, .39, .45, .235, .035, (.33, .27, .17), 0, n=16)
def winch(w, h, d, c):
    box('gear', 0, 0, 0, w, .12, d, DARK, .7); 
    for z in (-d * .42, d * .05): box('gear', 0, .1, z, w * .7, h * .75, .09, GREEN, .55, .03); cyl('gear', 0, h * .55, z - .03, .52, .06, GREEN, .5, 'z', 24)
    cyl('gear', 0, h * .55, -d * .4, .26, d * .43, (.3, .25, .16), .05, 'z', 20); [hoop('gear', 0, h * .55, -d * .38 + i * .075, .27, .035, (.34, .28, .17), 0, 'z', 18, 5) for i in range(10)]
    box('gear', 0, .1, d * .32, w * .55, h * .6, d * .28, GREEN, .5, .04); cyl('gear', 0, h * .62, d * .3, .2, .5, GREEN, .4, 'x', 16); cyl('gear', 0, h * .55, d * .44, .17, .12, STEEL, .5, 'z', 16)
def windlass(w, h, d, c):
    box('gear', 0, 0, 0, w, .15, d, DARK, .8); 
    for x in (-.9, 0, .9): box('gear', x, .1, 0, .14, h * .8, 1.0, GREEN, .6, .04)
    cyl('gear', -1.2, .85, 0, .2, 2.4, STEEL, .6, 'x', 18); cyl('gear', -.72, .85, 0, .62, .1, GREEN, .5, 'x', 28); cyl('gear', -.5, .85, 0, .44, .34, (.06, .05, .05), .9, 'x', 12); cyl('gear', .18, .85, 0, .34, .55, (.33, .27, .17), 0, 'x', 20); cyl('gear', .16, .85, 0, .6, .05, GREEN, .5, 'x', 28); cyl('gear', .72, .85, 0, .6, .05, GREEN, .5, 'x', 28)
    for i in range(22):   # the chain, over the wheel and down the pipe
        z = -.45 - i * .17; y = 1.25 - .05 * i if i < 8 else .85 - (i - 8) * .06; hoop('gear', -.33, max(.12, y), z, .09, .026, (.07, .045, .035), .95, 'x' if i % 2 else 'y', 10, 5)
def reel(w, h, d, c): [hoop('gear', 0, h / 2, z, h / 2 - .04, .035, YEL, .4, 'z', 26) for z in (-d / 2 + .05, d / 2 - .05)]; cyl('gear', 0, h / 2, -d / 2 + .06, h * .36, d - .12, (.05, .05, .055), 0, 'z', 24); [tube('gear', [(h * .47 * math.cos(a), h / 2 + h * .47 * math.sin(a), z), (0, h / 2, z)], .02, YEL, .4) for z in (-d / 2 + .05, d / 2 - .05) for a in (0, 1.57, 3.14, 4.71)]; box('gear', 0, 0, 0, w * .9, .06, d, DARK, .6)
def foremast(w, h, d, c):
    cyl('gear', 0, 0, 0, .55, .3, WHITE, .6, n=20); cyl('gear', 0, .2, 0, .3, 9.5, WHITE, .45, n=16, r2=.16); box('gear', 0, 6.4, .3, 1.8, .06, 1.0, STEEL, .5); [tube('gear', [(x, 6.45, .75), (x, 7.4, .75)], .018, WHITE, .3) for x in (-.85, 0, .85)]; tube('gear', [(-.85, 7.4, .75), (.85, 7.4, .75)], .018, WHITE, .3); cyl('gear', 0, 9.7, 0, .12, .3, DARK, 0); ball('lampw', 0, 10.05, 0, .1, (1, 1, 1))
    for i in range(20): box('gear', 0, .5 + i * .3, -.34, .42, .025, .03, STEEL, .4, 0)
    for x in (-.21, .21): tube('gear', [(x, .3, -.36), (x, 6.5, -.3)], .018, STEEL, .4)
def forklift(w, h, d, c):
    box('gear', 0, .25, .35, w * .9, .55, d * .5, YEL, .3, .05, 2); box('gear', 0, .5, .95, w * .9, .55, .5, (.05, .05, .05), .2, .08, 2); box('gear', 0, .82, .35, .5, .12, .5, BLACK, 0, .04, 2); box('gear', 0, .9, .62, .5, .5, .12, BLACK, 0, .04, 2)
    for x in (-1, 1): [cyl('gear', x * w * .46 - .11, .28, z, .28, .22, (.02, .02, .02), 0, 'x', 18) for z in (-.35, .85)]; tube('gear', [(x * .5, .75, -.1), (x * .5, 2.05, .05), (x * .5, 2.08, .75), (x * .5, 1.05, 1.1)], .035, BLACK, .2); box('gear', x * .3, .05, -.62, .07, h, .09, DARK, .5); box('gear', x * .3, .05, -1.05, .1, .04, .95, STEEL, .5)
    for i in range(5): box('gear', 0, 2.05, .05 + i * .17, 1, .03, .05, BLACK, .2, 0)
    box('gear', 0, .6, -.68, .8, .05, .05, DARK, .4); box('gear', 0, 1.0, -.68, .8, .05, .05, DARK, .4); hoop('gear', 0, 1.15, -.12, .17, .016, BLACK, 0, 'z', 16); ball('lampo', .3, 2.16, .7, .06, ORANGE)
def messtable(w, h, d, c):
    box('gear', 0, h - .04, 0, w, .04, d, (.33, .32, .28), 0, .012, 2); [box('gear', x, 0, 0, .08, h - .04, .5, STEEL, .2) for x in (-w * .36, w * .36)]
    for z in (-1, 1): box('gear', 0, .42, z * .68, w, .05, .3, (.04, .1, .14), 0, .02, 2); [box('gear', x, 0, z * .68, .06, .42, .2, STEEL, .2) for x in (-w * .36, w * .36)]
    for i in range(3): x = -w * .3 + i * w * .3 + random.uniform(-.1, .1); z = random.uniform(-.25, .25); cyl('gear', x, h, z, .11, .012, WHITE, 0, n=18); cyl('gear', x + .2, h, z - .1, .035, .09, [WHITE, RED, (.03, .1, .2)][i], 0, n=12)
def counter(w, h, d, c):
    box('gear', 0, .1, 0, w, h - .1, d, (.3, .31, .32), .05, .006); box('gear', 0, 0, 0, w - .1, .1, d - .15, BLACK); box('gear', 0, h - .03, 0, w + .03, .035, d + .04, (.42, .43, .44), 0, .008)
    for i in range(max(1, int(w / .7))): x = -w / 2 + .35 + i * (w - .1) / max(1, int(w / .7)); box('gear', x, .16, d / 2 + .004, .6, h - .28, .015, (.34, .35, .36), .05, .004); box('gear', x, h - .24, d / 2 + .025, .3, .018, .02, STEEL, 0)
    if c == 1: [cyl('gear', x, h, 0, .15, .2, (.3, .3, .31), 0, n=20, cap=True) for x in (-1.8, -1.2)]; [cyl('gear', x, h, -.1, .13, .03, BLACK, 0, n=18) for x in (.2, .7, 1.2)]; box('gear', .7, 1.9, 0, 2, .35, d, (.36, .37, .38), .1, .02)
def fridge(w, h, d, c):
    if h < .1: return
    box('gear', 0, .06, 0, w, h - .06, d, (.43, .44, .45), .05, .02, 2); box('gear', 0, h * .5, d / 2 + .003, w - .03, .008, .01, BLACK); box('gear', w * .36, h * .55, d / 2 + .03, .025, .4, .03, STEEL); box('gear', w * .36, h * .2, d / 2 + .03, .025, .35, .03, STEEL)
def lockers(w, h, d, c):
    n = max(1, int(w / .45)); k = w / n; side = 1 if AT.to_euler().y < 2 and False else 1
    for i in range(n):
        x = -w / 2 + k * (i + .5); box('gear', x, .05, 0, k - .008, h - .05, d, (.13, .17, .19), .15, .006)
        for s in (-1, 1): box('gear', x, .1, s * d / 2, k - .05, h - .18, .012, (.155, .2, .22), .12, .004); [box('gear', x, h - .28 - j * .05, s * (d / 2 + .006), k * .5, .014, .01, BLACK, 0, 0) for j in range(4)]; box('gear', x + k * .32, h * .5, s * (d / 2 + .012), .025, .1, .02, STEEL, 0, 0)
def bench(w, h, d, c): box('gear', 0, h - .05, 0, w, .05, d, WOOD, 0, .008); [box('gear', x, 0, 0, .05, h - .05, d * .8, STEEL, .2) for x in (-w * .4, w * .4)]
def armory(w, h, d, c):
    box('gear', 0, .08, -.12, w, h - .08, d * .5, (.05, .055, .05), .2, .01); [box('gear', 0, y, .05, w - .1, .03, d * .7, (.07, .075, .07), .2) for y in (.5, 1.3, 1.95)]
    for i in range(5): x = -w * .36 + i * w * .18; box('gear', x, .56, .05, .045, .72, .06, BLACK, 0, .01); box('gear', x, .66, .1, .05, .18, .12, (.03, .03, .03), 0, .01); cyl('gear', x, 1.25, .05, .012, .2, STEEL, 0, n=8)
    for i in range(4): box('gear', -w * .3 + i * w * .2, 1.34, .05, .34, .17, .22, (.055, .075, .045), .2, .01)
def washer(w, h, d, c): [(box('gear', 0, 0, z, w, h, .95, WHITE, .1, .02, 2), cyl('gear', w / 2 - .02, h * .5, z, .27, .05, (.3, .3, .3), 0, 'x', 24), cyl('glassd', w / 2 + .02, h * .5, z, .2, .02, BLACK, 0, 'x', 24)) for z in (-.55, .55)]
def bunk(w, h, d, c):
    for y in (.35, 1.25): box('gear', 0, y, 0, w, .1, d, STEEL, .2); box('gear', .05, y + .1, 0, w - .15, .14, d - .08, (.3, .31, .33), 0, .05, 2); box('gear', -w * .38, y + .22, 0, .4, .1, d - .25, (.45, .45, .43), 0, .045, 2); box('gear', w * .16, y + .215, 0, w * .6, .06, d - .05, [(.04, .06, .1), (.13, .035, .03)][int(y > 1)], 0, .03, 2)
    for x in (-1, 1): [box('gear', x * (w / 2 - .03), 0, z * (d / 2 - .03), .05, h, .05, STEEL, .2) for z in (-1, 1)]
def desk(w, h, d, c): box('gear', 0, h - .04, 0, w, .04, d, (.2, .13, .07), 0, .008); box('gear', -w / 2 + .22, 0, 0, .42, h - .05, d - .06, (.17, .19, .2), .1, .008); box('gear', w / 2 - .05, 0, 0, .05, h - .05, d - .06, (.17, .19, .2), .1); box('gear', .1, h, -.1, .5, .34, .04, BLACK, 0, .01); box('screen', .1, h + .03, -.078, .46, .28, .004, (.1, .35, .5), 0, 0); box('gear', .1, h, .16, .4, .02, .14, BLACK, 0, .004)
def racks(w, h, d, c):
    n = 3; k = w / n
    for i in range(n):
        x = -w / 2 + k * (i + .5); box('gear', x, .05, 0, k - .02, h - .05, d, (.04, .043, .047), .05, .01)
        for s in (-1, 1):
            for j in range(9): box('gear', x, .2 + j * .2, s * (d / 2 + .004), k - .12, .17, .012, (.07, .075, .08), 0, .004); [box('ledg' if (i + j + q) % 3 else 'ledr', x - k * .3 + q * .06, .26 + j * .2, s * (d / 2 + .013), .018, .018, .006, GREEN, 0, 0) for q in range(3)]
def raft(w, h, d, c): cyl('gear', 0, .55, -d / 2, .45, d, WHITE, .1, 'z', 20, bev=.06); [hoop('gear', 0, .55, z, .455, .02, BLACK, 0, 'z', 20) for z in (-.4, .4)]; [box('gear', 0, 0, z, 1, .2, .12, STEEL, .5) for z in (-.5, .5)]; sign('LIFERAFT 25P', .16, (.46, .6, 0), '+x', DARK)
def aircon(w, h, d, c):
    box('gear', 0, .12, 0, w, h - .12, d, (.4, .4, .38), .4, .02); [box('gear', 0, .25 + i * .08, d / 2 + .005, w - .2, .03, .02, (.28, .28, .27), .3, 0) for i in range(11)]; [(cyl('gear', x, h, 0, .44, .06, DARK, .3, n=22), [hoop('gear', x, h + .07, 0, r, .008, STEEL, .2, n=18, k=4) for r in (.14, .28, .42)]) for x in (-w * .24, w * .24)]; [box('gear', x, 0, 0, .1, .14, d, DARK, .6) for x in (-w * .4, w * .4)]
def dome(w, h, d, c): cyl('gear', 0, 0, 0, .35, .7, WHITE, .3, n=18); ball('gear', 0, 1.25, 0, .78, (.62, .62, .6), .05, (1, 1.02, 1), 24)
def console(w, h, d, c):
    box('gear', 0, 0, .05, w, h * .72, d * .7, (.1, .12, .14), .05, .02)
    for i in range(9):
        x = -w / 2 + .5 + i * (w - 1) / 8; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); m = Matrix.Translation((x, h * .84, .02)) @ Matrix.Rotation(-.55, 4, 'X'); put('gear', bm, (.06, .07, .08), 0, m @ Matrix.Diagonal((w / 9 - .03, .05, d * .8, 1)))
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); put('screen' if i % 2 == 0 else 'gear', bm, [(.08, .5, .3), (.1, .1, .1), (.1, .35, .6)][i % 3], 0, m @ Matrix.Translation((0, .03, -.08)) @ Matrix.Diagonal((w / 9 - .2, .01, .36, 1)))
        for q in range(6): bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); put(['ledg', 'ledr', 'gear'][(i * q + q) % 3], bm, (.3, .3, .3), 0, m @ Matrix.Translation((-.3 + q * .12, .035, .25)) @ Matrix.Diagonal((.03, .02, .03, 1)))
def helm(w, h, d, c): box('gear', 0, 0, 0, .55, h * .8, .45, (.1, .12, .14), 0, .03, 2); box('gear', 0, h * .78, 0, .8, .16, .5, (.06, .07, .08), 0, .02); hoop('gear', 0, h * .95, .3, .2, .018, BLACK, 0, 'z', 22); tube('gear', [(-.2, h * .95, .3), (.2, h * .95, .3)], .012, BLACK); box('screen', 0, h * .945, .02, .4, .004, .25, (.1, .5, .3), 0, 0)
def chart(w, h, d, c): box('gear', 0, 0, 0, w, h - .05, d, (.2, .12, .06), 0, .01); box('gear', 0, h - .05, 0, w + .06, .05, d + .06, (.25, .15, .08), 0, .01); box('gear', .1, h, 0, w * .7, .004, d * .75, (.55, .55, .48), 0, 0); box('gear', -.3, h + .004, .1, .5, .003, .6, (.4, .5, .55), 0, 0); [box('gear', x, .2 + i * .15, d / 2 + .01, w / 2 - .1, .12, .02, (.24, .14, .07), 0, .004) for x in (-w / 4, w / 4) for i in range(4)]
def chair(w, h, d, c): cyl('gear', 0, 0, 0, .28, .05, STEEL, 0, n=18); cyl('gear', 0, .04, 0, .045, .45, STEEL, 0); box('gear', 0, .46, 0, .55, .14, .52, BLACK, 0, .05, 2); box('gear', 0, .6, .24, .52, .62, .12, BLACK, 0, .05, 2); [box('gear', x, .7, 0, .07, .05, .4, BLACK, 0, .02) for x in (-.3, .3)]
def fuel(w, h, d, c): box('gear', 0, .15, 0, w, h - .3, d, (.33, .33, .31), .3, .03, 2); box('gear', 0, 0, 0, w, .15, d, DARK, .5); [hoop('gear', .5, .8, d / 2 + .06, r, .03, BLACK, 0, 'z', 20) for r in (.18, .25, .32)]; cyl('gear', -.6, h - .15, 0, .2, .15, STEEL, .1, n=16); plate('JET A-1', (-.5, .95, d / 2 + .01), '+z', .8, .3, BLACK, YEL, .22); plate('FLAMMABLE', (-.5, .6, d / 2 + .01), '+z', .8, .22, RED, WHITE, .15)
SIZE = {}
def rail(dx, dz):
    n = max(1, round(math.hypot(dx, dz) / 1.4)); P = [(dx * i / n, dz * i / n) for i in range(n + 1)]
    for x, z in P: tube('rail', [(x, 0, z), (x, 1.05, z)], .022, WHITE, .5)
    for y in (.38, .72, 1.06): tube('rail', [(0, y, 0), (dx, y, dz)], .018 if y < 1 else .024, WHITE, .4)
    if dx == 0: cube('rail', (-.015, 0, min(0, dz)), (.015, .1, max(0, dz)), WHITE, .6, 0)
    else: cube('rail', (min(0, dx), 0, -.015), (max(0, dx), .1, .015), WHITE, .6, 0)
def frame(w, h):
    c = (.3, .31, .29)
    for s in (-1, 1): box('gear', s * (w / 2 + .02), 0, 0, .09, h + .06, .26, c, .5, .012)
    box('gear', 0, h - .02, 0, w + .13, .09, .26, c, .5, .012); box('gear', 0, 0, 0, w, .025, .26, STEEL, .5, .004)
    # the door itself, thrown back against the wall
    AT2 = AT; globals()['AT'] = AT @ Matrix.Translation((w / 2 + .06, 0, .13)) @ Matrix.Rotation(-.12, 4, 'Y')
    box('gear', w / 2, .06, .05, w - .06, h - .1, .05, (.42, .42, .38), .35, .03, 2); [box('gear', x, y, .09, .05, .2, .04, STEEL, .4) for x in (.08, w - .1) for y in (.3, h - .5)]; cyl('gear', w / 2, h * .55, .075, .15, .05, STEEL, .3, 'z', 18); hoop('gear', w / 2, h * .55, .14, .14, .014, STEEL, .2, 'z', 18); globals()['AT'] = AT2
def container(c, open_, ln, seed):
    """a steel box as they are built: corrugated sides, corner castings, doors with their bars"""
    w, h = 2.44, 2.59; col = [k * random.uniform(.82, 1.1) for k in BOXC[c]]; rs = random.uniform(.2, .75); n = round((ln - .36) / .278); m = 'paint'
    def wave(a0, a1, n, fix, depth, hor):
        P = []; q = (a1 - a0) / n
        for i in range(n): a = a0 + i * q; P += [(a, 0), (a + q * .26, 0), (a + q * .5, -depth), (a + q * .76, -depth)]
        P.append((a1, 0)); return P
    for s in (-1, 1):
        for face in ((1,) if not open_ else (1, -1)):
            bm = bmesh.new(); vs = [[bm.verts.new((s * (w / 2 - .035 + k - (0 if face > 0 else .012)), y, a)) for y in (.16, h - .11)] for a, k in wave(-ln / 2 + .18, ln / 2 - .18, n, 0, .036, 0)]
            for a, b in zip(vs, vs[1:]): f = (a[0], a[1], b[1], b[0]); bm.faces.new(f if (s > 0) == (face > 0) else f[::-1])
            bmesh.ops.recalc_face_normals(bm, faces=[]); put(m, bm, col if face > 0 else [k * .8 for k in col], rs)
    for x in (-1, 1):
        for z in (-1, 1):
            box(m, x * (w / 2 - .05), 0, z * (ln / 2 - .08), .1, h, .16, col, rs, .01); [box('gear', x * (w / 2 - .075), y, z * (ln / 2 - .085), .162, .12, .18, [k * .7 for k in col], rs + .2, .012) for y in (-.004, h - .116)]
        box(m, x * (w / 2 - .035), 0, 0, .07, .17, ln - .3, col, rs + .15, .008); box(m, x * (w / 2 - .035), h - .12, 0, .07, .1, ln - .3, col, rs, .008)
    bm = bmesh.new(); vs = [[bm.verts.new((x, h - .05 + k, a)) for x in (-w / 2 + .05, w / 2 - .05)] for a, k in wave(-ln / 2 + .1, ln / 2 - .1, int(n * .75), 0, .02, 1)]; [bm.faces.new((a[0], b[0], b[1], a[1])) for a, b in zip(vs, vs[1:])]; put(m, bm, col, rs + .2)
    if open_: cube(m, (-w / 2 + .05, h - .13, -ln / 2 + .1), (w / 2 - .05, h - .1, ln / 2 - .1), [k * .7 for k in col], rs, 0); cube('deck', (-w / 2 + .05, .1, -ln / 2 + .05), (w / 2 - .05, .14, ln / 2 - .05), (.17, .1, .055), 0, 0)
    for e, z in ((1, -1), (2, 1)):
        g = AT; globals()['AT'] = AT @ Matrix.Translation((0, 0, z * ln / 2)) @ Matrix.Rotation(0 if z > 0 else math.pi, 4, 'Y')
        box(m, 0, 0, -.07, w - .2, .15, .12, col, rs + .2, .01); box(m, 0, h - .15, -.07, w - .2, .13, .12, col, rs, .01)
        if open_ & e:   # doors swung right round, flat along the sides
            for s in (-1, 1): box(m, s * (w / 2 + .05), .15, -.62, .05, h - .3, 1.13, col, rs, .01); [cyl('gear', s * (w / 2 + .09), .12, -.35 - q * .5, .018, h - .24, STEEL, .5, n=6, bev=0) for q in (0, 1)]
        elif z > 0 or ln < 7:
            for s in (-1, 1):
                box(m, s * .555, .15, -.05, 1.1, h - .3, .045, col, rs, .008); [box(m, s * .555, .4 + q * .48, -.025, 1.0, .07, .02, col, rs, .006) for q in range(5)]
                for q in (.28, .82): cyl('gear', s * q, .1, .02, .017, h - .2, STEEL, .45, n=6, bev=0); [box('gear', s * q, y, .01, .09, .05, .04, STEEL, .5, 0) for y in (.14, .9, 1.7, h - .2)]; box('gear', s * q - s * .1, 1.0, .045, .26, .03, .02, STEEL, .4, 0)
            sign(f'MSTU {100000 + seed * 7919 % 899999}', .13, (.56, h - .36, -.02), '+z')
        else:
            bm = bmesh.new(); vs = [[bm.verts.new((a, y, -.06 + k)) for y in (.14, h - .14)] for a, k in wave(-w / 2 + .1, w / 2 - .1, 8, 0, .04, 0)]; [bm.faces.new((a[0], b[0], b[1], a[1])) for a, b in zip(vs, vs[1:])]; put(m, bm, col, rs)
        globals()['AT'] = g
    if seed % 5 < 3 and ln > 7:
        name = ['HALVORSEN', 'PACIFIC ARC', 'TRIDENT', 'NORDVIK', 'BLUE ANCHOR', 'CORRIGAN'][(c * 2 + seed) % 6]; fg = (.55, .55, .52) if sum(BOXC[c]) < .9 else (.03, .08, .2)
        for s in (-1, 1): sign(name, 1.15, (s * (w / 2 - .028), h * .52, 0), '+x' if s > 0 else '-x', fg, font=STENCIL if seed % 2 else FONT)

# ---------------------------------------------------------------- the ship: what the list says is there
PAINT = {'white': ((.6, .6, .575), .3), 'lining': (CREAM, .08), 'holdw': ((.2, .06, .04), .8), 'hatch': ((.215, .042, .03), .35), 'coam': ((.215, .042, .03), .45), 'steel': ((.4, .41, .42), .1)}
DEEP = {'deck': ('deck', (.088, .104, .11), .3), 'floor': ('lino', (.1, .125, .12), .08), 'holdf': ('tread', (.105, .1, .095), .6), 'hatch': ('deck', (.07, .08, .084), .3)}
for b in L['BOXES']:
    if b.get('only') == 'feel': continue
    a, c, m = b['a'], b['b'], b['m']
    if m == 'grate': cube('grate', (a[0], c[1] - .04, a[2]), (c[0], c[1], c[2]), STEEL, .3, 0, skip=[(0, 1), (0, -1), (2, 1), (2, -1), (1, -1)]); [cube('gear', *q, STEEL, .6, 0) for q in (((a[0], a[1], a[2]), (c[0], c[1], a[2] + .06)), ((a[0], a[1], c[2] - .06), (c[0], c[1], c[2])), ((a[0], a[1], a[2]), (a[0] + .06, c[1], c[2])), ((c[0] - .06, a[1], a[2]), (c[0], c[1], c[2])))]; continue
    if m in DEEP:
        t, col, rs = DEEP[m]; cube(t, (a[0], c[1] - .02, a[2]), c, col, rs, 0, skip=[(1, -1)]); under = (.43, .43, .4) if m != 'holdf' else OXIDE
        cube('paint', a, (c[0], c[1] - .02, c[2]), (.215, .042, .03) if m == 'hatch' else under, .5, 0, skip=[(1, 1)]); continue
    col, rs = PAINT[m]; cube('paint', a, c, col, rs, .012)
# stairs: two sides, and treads of chequer plate one can see through between
for f in L['FLIGHTS']:
    alongx = 'x' in f['to']; up = 1 if '+' in f['to'] else -1; n = round((f['y1'] - f['y0']) / .25); run = (f['x1'] - f['x0'] if alongx else f['z1'] - f['z0']); wd = (f['z1'] - f['z0'] if alongx else f['x1'] - f['x0']); mid = ((f['x0'] + f['x1']) / 2, (f['z0'] + f['z1']) / 2)
    AT = Matrix.Translation((mid[0], f['y0'], mid[1])) @ Matrix.Rotation({'+z': 0, '-z': math.pi, '+x': math.pi / 2, '-x': -math.pi / 2}[f['to']], 4, 'Y'); H = f['y1'] - f['y0']
    for i in range(n): box('tread', 0, (i + 1) * H / n - .035, -run / 2 + (i + .5) * run / n, wd - .08, .035, run / n + .03, (.16, .15, .14), .4, .004)
    for s in (-1, 1):
        bm = bmesh.new(); t = .012
        for sx in (-t, t): pass
        v = [(-run / 2 - .06, -.02), (-run / 2 + .2, -.02), (run / 2 + .06, H - .22), (run / 2 + .06, H + .01), (run / 2 - .1, H + .01), (-run / 2 - .06, .2)]; A0 = [bm.verts.new((s * (wd / 2 - .02) - t, y, z)) for z, y in v]; B0 = [bm.verts.new((s * (wd / 2 - .02) + t, y, z)) for z, y in v]; bm.faces.new(A0); bm.faces.new(B0[::-1]); [bm.faces.new((A0[i], B0[i], B0[(i + 1) % 6], A0[(i + 1) % 6])) for i in range(6)]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('gear', bm, YEL, .45)
        if H > 1: [tube('rail', [(s * (wd / 2 - .02), .25 + h, -run / 2 + .1), (s * (wd / 2 - .02), H + h - .05, run / 2 - .05)], .02, YEL, .35) for h in (.45, .88)]; [tube('rail', [(s * (wd / 2 - .02), H * q, -run / 2 + run * q), (s * (wd / 2 - .02), H * q + 1.0, -run / 2 + run * q)], .018, YEL, .35) for q in [(i + .15) / max(1, round(run / 1.3)) for i in range(round(run / 1.3) + 1)] if q < 1.02]
AT = Matrix()
for i, c in enumerate(L['CRATES']):
    AT = Matrix.Translation((c['x'], c['y'], c['z'])); container(c['c'], c['open'], c['len'], i * 3 + 1)
    for x in (-1, 1):
        for z in (-1, 1):
            if c['y'] > 1 and c['y'] < 2 and c['len'] > 7: tube('gear', [(x * 1.15, -.02, z * (c['len'] / 2 + .16)), (-x * .2, 2.55, z * (c['len'] / 2 + .05))], .014, STEEL, .5, 5)   # lashing
for p in L['PROPS']:
    k = p['k']; AT = Matrix.Translation(p['at']) @ Matrix.Rotation(p['turn'] * math.pi / 2, 4, 'Y')
    if k == 'rail': rail(p['s'], p['c'])
    elif k == 'frame': frame(p['s'], p['c'])
    elif k in ('crane', 'funnel', 'mast', 'boat', 'helideck'): pass
    else:
        q = min((b for b in L['BOXES'] if b.get('only') == 'feel' and abs((b['a'][0] + b['b'][0]) / 2 - p['at'][0]) < .02 and abs((b['a'][2] + b['b'][2]) / 2 - p['at'][2]) < .02 and abs(b['a'][1] - p['at'][1]) < .02), key=lambda b: 0); s = [q['b'][i] - q['a'][i] for i in range(3)]; s = [s[2], s[1], s[0]] if p['turn'] % 2 else s; globals()[k](*s, p.get('c'))
AT = Matrix()
for l in L['LAMPS']:
    x, y, z = l['at']; g = 'lamp' + {'sodium': 'o', 'white': 'w', 'red': 'r', 'cold': 'c'}[l['c']]; lamp((x, y - .25, z), l['c'], l['w'], .25 if l['k'] in ('tube', 'flood') else .08)
    if l['k'] == 'tube': box('gear', x, y, z, .24, .07, 1.3, (.4, .4, .38), .1); box(g, x, y - .015, z, .16, .02, 1.2, WHITE, 0, 0)
    elif l['k'] == 'flood': box('gear', x, y, z, .5, .16, .36, DARK, .4); box(g, x, y - .012, z, .42, .014, .28, WHITE, 0, 0); (cyl('gear', x, y + .15, z, .02, max(.1, (.4 if y < 0 else .3)), DARK, .3, n=6, bev=0) if y < 7 else None)
    else: ball(g, x, y, z, .07, WHITE, 0, (1, 1.2, 1), 10); [hoop('gear', x, y + q, z, .1, .008, STEEL, .3, n=12, k=4) for q in (-.05, .05)]; cyl('gear', x, y + .07, z, .1, .05, STEEL, .4, n=12)
# ---- her side
def loft(rows, m, close=False):
    bm = bmesh.new(); V = [[bm.verts.new(p) for p in r] for r in rows]; cl = bm.loops.layers.float_color.new('c')
    for a, b in zip(V, V[1:]):
        for j in range(len(a) - 1):
            try: f = bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
            except ValueError: continue
            y = f.calc_center_median().y; c = (.17, .022, .018) if y < -7.35 else (.45, .45, .43) if y < -7.1 else NAVY
            for l in f.loops: l[cl] = (*c, .55 if y < -7.1 else .3 + max(0, -y) * .045)
    return bm
def hb(z, y):
    lo, hi = np.interp(z, [h[0] for h in L['HULL']], [h[2] for h in L['HULL']]), np.interp(z, [h[0] for h in L['HULL']], [h[1] for h in L['HULL']]); t = min(1, max(0, (y + 8) / 8)); t = t * t * (3 - 2 * t) if z < 0 else t; v = lo + (hi - lo) * t
    return max(.02, v * (1 if y >= -8 else 1 - .05 * (-8 - y)))
YS = [-13, -9.5, -7.35, -7.1, -5.5, -3.6, -1.8, 0]
for s in (-1, 1):
    rows = []
    for z in list(range(-100, -66, 2)) + list(range(-66, 54, 8)) + list(range(54, 87, 2)):
        rake = lambda y: z + (max(0, (-y)) * .55 if z <= -100 else max(0, -y) * .55 * max(0, (-92 - z) / 8)) ; rows.append([(s * hb(z, y), y, rake(y)) for y in YS])
    bm = loft(rows, 'hull'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.normal.x * s for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    put('hull', bm)
    # the bulwark: inside white, outside the hull's colour, with a rail on top and stays
    Z = list(np.arange(-100, 86.1, 2)); 
    for z0, z1 in zip(Z, Z[1:]):
        y0 = 2.6 if z0 < -78 else 0; w0, w1 = hb(z0, 0), hb(z1, 0)
        out, inn = (lambda w, y, z: (s * w, y, z)), (lambda w, y, z: (s * (w - .04), y, z))
        for f, c in ((out, NAVY), (inn, (.42, .42, .39))):
            v = [f(w0, 0 if f is out else y0 - .36, z0), f(w1, 0 if f is out else y0 - .36, z1), f(w1, y0 + 1.1, z1), f(w0, y0 + 1.1, z0)]; quad('hull', v if (s > 0) != (f is out) else v[::-1], c, .5)
        tube('gear', [(s * (w0 - .02), y0 + 1.12, z0), (s * (w1 - .02), y0 + 1.12, z1)], .06, (.42, .42, .39), .5)
        if w0 > 1: quad('hull', [(s * (w0 - .05), y0, z0), (s * (w0 - .05), y0 + 1.05, z0), (s * (w0 - .12), y0 + 1.05, z0), (s * (w0 - .5), y0, z0)], (.42, .42, .39), .5); quad('hull', [(s * (w0 - .5), y0, z0), (s * (w0 - .12), y0 + 1.05, z0), (s * (w0 - .05), y0 + 1.05, z0), (s * (w0 - .05), y0, z0)], (.42, .42, .39), .5)
        if y0 == 0 and z0 == -78: pass
    z = -93.5; sign('MERIDIAN STAR', 1.5, (s * (hb(-86, 0) + .12), 1.9, -86), '+x' if s > 0 else '-x', WHITE, turn=0)
    # anchors in their pockets
    x = s * (hb(-90, -2.5) + .1); box('gear', x, -2.6, -89.5, .35, 1.9, .35, DARK, .9); box('gear', x, -2.9, -89.5, .5, .45, 2.1, DARK, .9, .08)
    for z in range(-62, 46, 6): cube('gear', (s * 14.86 - .06, .02, z - .3), (s * 14.86 + .06, .3, z + .3), BLACK, .2, 0)  # freeing ports
    # a pipe run and a cable tray along the hatch sides, and the walkway painted on the deck
    for h0, h1 in ((-67.5, -42.5), (-35.5, -10.5), (-3.5, 8)):
        for y, r, c in ((.25, .07, RED), (.45, .05, (.32, .33, .32)), (.62, .05, (.05, .2, .1))): tube('gear', [(s * 12.14, y, h0), (s * 12.14, y, h1)], r, c, .45, 8)
        for i in range(int((h1 - h0) / 2.5) + 1): z = h0 + .3 + i * 2.5; box('gear', s * 12.1, .1, z, .12, .7, .06, STEEL, .7); box('gear', s * 12.12, .85, z + 1.2, .2, .4, .07, OXIDE, .8)
    cube('deck', (s * 13.1 - .05, 0, -67), (s * 13.1 + .05, .004, 45), YEL, .6, 0, skip=[(1, -1)]); cube('deck', (s * 14.0 - .05, 0, -67), (s * 14.0 + .05, .004, 45), YEL, .6, 0, skip=[(1, -1)])
V = [(x, y, 86) for x, y in ((-hb(86, 0), 1.1), (-hb(86, 0), 0), (-hb(86, -6), -6), (hb(86, -6), -6), (hb(86, 0), 0), (hb(86, 0), 1.1))]; quad('hull', V, NAVY, .5); cube('hull', (-13.3, -.3, 85.86), (13.3, 1.1, 85.96), (.42, .42, .39), .5, 0); tube('gear', [(-13.4, 1.12, 86), (13.4, 1.12, 86)], .06, (.42, .42, .39), .5); sign('MERIDIAN STAR', 1.5, (0, -1.6, 86.03), '+z'); sign('MONROVIA', .8, (0, -3.1, 86.03), '+z'); cube('hull', (-12, -6.2, 82), (12, -6, 86), NAVY, .5, 0)
cube('hull', (-14.8, -12.5, -41.6), (14.8, -12.3, 82), NAVY, .5, 0)
ball('hull', 0, -11, -98, 2.2, (.17, .022, .018), .4, (1, 1, 2), 18)
quad('deck', [(-hb(-78, 0), 2.24, -78), (hb(-78, 0), 2.24, -78), (.1, 2.24, -100), (-.1, 2.24, -100)], (.088, .104, .11), .3)
# ---- the cranes
def jib(x, y, z, yaw, lift, n=15, ln=27):
    g = globals(); k = g['AT']; g['AT'] = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Rotation(-lift, 4, 'X'); w0, w1 = .85, .32
    at = lambda sx, sy, t: (sx * (w0 + (w1 - w0) * t), sy * (.7 + (.3 - .7) * abs(2 * t - .7) / 1.3) if t < .999 else sy * .2, t * ln)
    for sx in (-1, 1):
        for sy in (-1, 1): tube('gear', [at(sx, sy, i / n) for i in range(n + 1)], .09, YEL, .3, 6)
        for i in range(n): tube('gear', [at(sx, -1 if i % 2 else 1, i / n), at(sx, 1 if i % 2 else -1, (i + 1) / n)], .04, YEL, .3, 5)
    for i in range(n + 1): [tube('gear', [at(-1, sy, i / n), at(1, sy, i / n)], .04, YEL, .3, 5) for sy in (-1, 1)]
    cyl('gear', -.3, 0, ln, .35, .6, DARK, .4, 'x', 18); tip = g['AT'] @ Vector((0, 0, ln)); g['AT'] = k; return tip
for p in L['PROPS']:
    if p['k'] != 'crane': continue
    x, y, z = p['at']; cyl('paint', x, 0, z, 1.5, 9, (.5, .31, .03), .55, n=40, bev=0); cyl('gear', x, 0, z, 1.72, .18, (.5, .31, .03), .8, n=40); [box('gear', x + 1.72 * math.cos(a), 0, z + 1.72 * math.sin(a), .1, .5, .1, DARK, .8, 0) for a in (i / 12 * math.tau for i in range(12))]
    cyl('gear', x, 9, z, 1.9, .5, DARK, .5, n=40); box('gear', x, 9.5, z, 3.2, 3.4, 3.0, YEL, .3, .08, 2); box('gear', x, 12.9, z, 1.6, 2.6, 1.0, YEL, .35, .05)
    d = 1 if p['c'] == 0 else -1; yaw = 0 if d > 0 else 2.25; lift = .42 if d > 0 else .75; R = Matrix.Rotation(yaw, 4, 'Y'); c = R @ Vector((1.75, 11.1, .9)); AT = Matrix.Translation((x, 0, z)) @ R; box('gear', 2.0, 10.0, .9, 1.1, 1.9, 1.5, WHITE, .3, .05); box('glassd', 2.0, 10.6, 1.0, 1.14, 1.0, 1.36, BLACK, 0, .02); AT = Matrix()
    b = R @ Vector((0, 0, 1.6)); tip = jib(x + b.x, 10.2, z + b.z, yaw, lift); top = Vector((x, 15.4, z))
    for o in (-.25, .25): tube('gear', [(top.x + o, top.y, top.z), (tip.x + o, tip.y, tip.z)], .022, BLACK, .1, 4)
    hook = Vector((tip.x, max(13.5, tip.y - 7), tip.z)); [tube('gear', [(tip.x + o, tip.y, tip.z), (hook.x + o, hook.y, hook.z)], .018, BLACK, .1, 4) for o in (-.12, .12)]; box('gear', hook.x, hook.y - .9, hook.z, .5, .9, .35, YEL, .2, .05); hoop('gear', hook.x, hook.y - 1.15, hook.z, .2, .06, DARK, .3, 'z', 12); plate(f'SWL 40T', (x, 11.4, z - 1.51), '-z', 1.4, .5, YEL, BLACK, .38)
    for i in range(28): tube('gear', [(-1.62 + x, .3 + i * .3, z - .2), (-1.62 + x, .3 + i * .3, z + .2)], .014, STEEL, .5, 4)
    sign('NO SMOKING', .5, (x, 2.3, z - 1.55), '-z', RED, font=STENCIL); sign('NO SMOKING', .5, (x, 2.3, z + 1.55), '+z', RED, font=STENCIL)
# ---- the house: windows, pipes, boards
def window(x, y, z, f, w=.62, h=.8):
    g = globals(); k = g['AT']; g['AT'] = Matrix.Translation((x, y, z)) @ FACE[f]; box('gear', 0, 0, .02, w + .14, h + .14, .05, (.36, .36, .34), .6, .02); box('glassd', 0, .07, .04, w, h, .02, BLACK, 0, 0); g['AT'] = k
for y in (1.2, 4.2, 7.2):
    for i in range(8):
        x = -9.6 + i * 2.75
        if y > 2 or (abs(x + 6.35) > 1.1 and abs(x - 4.6) > 1.1): window(x, y, 11.9, '-z')
        if y > 2 and abs(x + .35) > 1.1 or y > 7: window(x, y, 34.1, '+z')
    for i in range(7):
        z = 13.4 + i * 3
        for s in (-1, 1):
            if y > 5 or not any(abs(z - q) < 1.2 for q in ((16.6, 14.8) if s > 0 else (25, 99))): window(s * 11.1, y, z, '+x' if s > 0 else '-x')
sign('SAFETY FIRST', .9, (0, 8.45, 11.89), '-z', RED, font=STENCIL); sign('NO SMOKING', .75, (-6.6, 2.45, 11.88), '-z', RED, font=STENCIL) if False else None
for s, t in ((-6.35, 'A DECK'), (4.6, 'A DECK')): plate(t, (s, 2.45, 11.88), '-z', .9, .24, (.03, .09, .2), WHITE, .17)
plate('MUSTER STATION A', (13.2 - 2.08, 1.9, 19), '+x', 1.2, .4, GREEN, WHITE, .17); plate('BRIDGE', (11.12, 11.4, 15.3), '+x', .8, .22, (.03, .09, .2), WHITE, .16); plate('B DECK', (4.4, 4.6, 25.5), '+z', .01, .01, GREEN, WHITE, .01)
plate('MESS', (3.2, 2.35, 19.3), '+x', .6, .2, (.03, .09, .2), WHITE, .14); plate('GALLEY', (-8.95, 2.35, 21.9), '-z', .7, .2, (.03, .09, .2), WHITE, .14); plate('STAIR', (5.6, 2.35, 32.4), '-x', .6, .2, GREEN, WHITE, .14); plate('CREW CABINS', (3.2, 5.4, 17), '+x', .9, .2, (.03, .09, .2), WHITE, .13); plate('SERVERS', (5.6, 5.35, 18.65), '-x', .8, .2, (.03, .09, .2), WHITE, .14)
for z0, z1, x, y in ((12.3, 33.7, 3.5, 2.55), (12.3, 33.7, 3.75, 2.6), (12.3, 33.7, 5.35, 2.55), (12.3, 25, 3.5, 5.6), (12.3, 25, 5.35, 5.6), (12.3, 25, 3.8, 5.62)): tube('gear', [(x, y, z0), (x, y, z1)], .06, (.4, .41, .38), .2, 8)
for s in (-1, 1):
    for y0 in (0, 3, 6): tube('gear', [(s * 11.16, y0, 12.6), (s * 11.16, y0 + 2.8, 12.6)], .06, WHITE, .5, 8)
    hoop('gear', s * 11.2, 1.5, 20.8, .34, .07, ORANGE, 0, 'x', 20, 8); hoop('gear', s * 14.06, 3.62, 20.8, .34, .07, ORANGE, 0, 'x', 20, 8)
    plate('12 1' if s > 0 else '12 2', (s * 15.46, 9.6, 14.5), '+x' if s > 0 else '-x', .01, .01, RED, WHITE, .01)
    box('gear', s * 15.3, 9.9, 12.6, .3, .5, .3, DARK, .1); ball('lampr' if s < 0 else 'ledg', s * 15.3, 10.55, 12.6, .09, WHITE)
for g in L['GATES']: pass
# mast, radars
AT = Matrix.Translation((0, 12.18, 18))
for x in (-1, 1):
    for z in (-1, 1): tube('gear', [(x * 1.1, 0, z * .9), (x * .35, 8.5, z * .3)], .08, WHITE, .35, 8)
for i in range(8): q = i / 8; a, b = 1.1 - .75 * q, .9 - .6 * q; y = q * 8.5; [tube('gear', [(-a, y, s * b), (a, y, s * b)], .035, WHITE, .3) for s in (-1, 1)]; [tube('gear', [(s * a, y, -b), (s * a, y, b)], .035, WHITE, .3) for s in (-1, 1)]; [tube('gear', [(-a * s, y, r * b), ((a - .09) * s, y + 1.06, r * (b - .07))], .025, WHITE, .3, 5) for s in (-1, 1) for r in (-1, 1)]
box('grate', 0, 4.2, -.9, 3, .04, 1.9, STEEL, .3, 0); box('gear', 0, 8.5, 0, 1.4, .08, 1.2, WHITE, .4); box('gear', 0, 7.4, 0, 7, .1, .1, WHITE, .3); [cyl('gear', x, 7.4, 0, .02, 3, WHITE, .1, n=5, bev=0) for x in (-3.4, -2, 2, 3.4)]; cyl('gear', 0, 8.5, 0, .05, 3.4, WHITE, .2, n=8); [ball('lampr', 0, y, .12, .07, RED) for y in (9.6, 10.6, 11.9)]
cyl('gear', 0, 4.25, -1.2, .16, .5, WHITE, .2); cyl('gear', -4, 0, .6, .18, 1.6, WHITE, .2); box('gear', -4, 1.6, .6, .4, .3, .4, WHITE, .1)
AT = Matrix()
# funnel
AT = Matrix.Translation((0, 6, 40.5)); R = []
for y, w, d, c in ((0, 2.6, 3.0, NAVY), (4.6, 2.5, 2.95, NAVY), (4.62, 2.5, 2.95, (.55, .53, .48)), (6.6, 2.42, 2.9, (.55, .53, .48)), (6.62, 2.42, 2.9, NAVY), (9.0, 2.3, 2.7, NAVY)): R.append((y, w, d, c))
for (y0, w0, d0, c), (y1, w1, d1, _) in zip(R, R[1:]):
    n = 28; f = lambda w, d, y: [(w * math.copysign(abs(math.cos(a)) ** .55, math.cos(a)), y, d * math.copysign(abs(math.sin(a)) ** .55, math.sin(a))) for a in (i / n * math.tau for i in range(n))]; a, b = f(w0, d0, y0), f(w1, d1, y1)
    for i in range(n): quad('gear', [a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]], c, .35)
bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in f(2.3, 2.7, 8.9)][::-1]); put('gear', bm, BLACK, .3)
for x, z, r in ((-.9, -.8, .34), (.8, -.8, .34), (0, .6, .5), (-1.2, 1, .2), (1.2, 1, .2)): cyl('gear', x, 8.6, z, r, 1.9, (.05, .045, .04), .7, n=16, cap=False); cyl('gear', x, 8.6, z, r * .9, 1.85, BLACK, .2, n=16)
for s in (-1, 1):
    bm = bmesh.new(); P = [(.95 * (1 if i % 2 == 0 else .4) * math.sin(i * math.pi / 5), .95 * (1 if i % 2 == 0 else .4) * math.cos(i * math.pi / 5)) for i in range(10)]; bm.faces.new([bm.verts.new((x, y, 0)) for x, y in P][::-1]); put('mark', bm, RED, .1, Matrix.Translation((s * 2.52, 5.6, 0)) @ FACE['+x' if s > 0 else '-x'])
    for i in range(9): box('gear', s * 2.56, 1 + i * .22, 1.2, .08, .1, 1.6, (.05, .055, .07), .3, 0)
AT = Matrix()
# lifeboats
for p in L['PROPS']:
    if p['k'] != 'boat': continue
    x, y, z = p['at']; s = math.copysign(1, x); AT = Matrix.Translation((x, y, z)); bm = bmesh.new(); R = []
    for i in range(13): t = i / 12 * 2 - 1; w = 1.25 * (1 - abs(t) ** 3.2) ** .5 + .02; R.append([bm.verts.new((w * math.cos(a) * (1 if math.sin(a) < 0 else .92), 1.1 + 1.15 * math.sin(a) * (1 - .35 * abs(t) ** 4), t * 3.9)) for a in (j / 18 * math.tau for j in range(18))])
    [bm.faces.new((a[j], a[(j + 1) % 18], b[(j + 1) % 18], b[j])) for a, b in zip(R, R[1:]) for j in range(18)]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('gear', bm, ORANGE, .05); hoop('gear', 0, 1.15, 0, 1, .06, WHITE, 0) if False else None; box('gear', 0, 2.1, 1.6, 1.1, .5, 1.1, ORANGE, .05, .12, 2); [box('glassd', q * .56, 2.25, 1.6, .03, .22, .8, BLACK, 0, 0) for q in (-1, 1)]; [box('glassd', q * 1.06, 1.55, r, .12, .2, .32, BLACK, 0, 0) for q in (-1, 1) for r in (-1.6, -.6, .5)]
    for r in (-2.6, 2.6): tube('gear', [(-s * 1.5, -4.4, r), (-s * 1.5, 2.6, r), (-s * .9, 3.5, r), (.2 * s, 3.6, r)], .16, WHITE, .5, 8); tube('gear', [(0, 3.5, r), (0, 2.0, r)], .03, BLACK, 0, 5)
    sign('MERIDIAN STAR', .34, (s * 1.27, 1.15, 0), '+x' if s > 0 else '-x', BLACK)
AT = Matrix()
# ---- the landing deck
H = L['HELI']; AT = Matrix.Translation((H['x'], H['y'], H['z'])); r = H['r']; P = [(r / math.cos(math.pi / 8) * math.cos(a), r / math.cos(math.pi / 8) * math.sin(a)) for a in (math.pi / 8 + i * math.pi / 4 for i in range(8))]
def disc(m, pts, y, c, rust=.1, flip=False): bm = bmesh.new(); v = [bm.verts.new((x, y, z)) for x, z in pts]; bm.faces.new(v if flip else v[::-1]); put(m, bm, c, rust)
disc('deck', P, 0, (.055, .075, .062), .12); disc('paint', P, -.4, (.4, .4, .38), .5, True)
def ring(r0, r1, c, y=.006, n=64): [quad('deck', [(r0 * math.cos(a), y, r0 * math.sin(a)), (r0 * math.cos(b), y, r0 * math.sin(b)), (r1 * math.cos(b), y, r1 * math.sin(b)), (r1 * math.cos(a), y, r1 * math.sin(a))][::-1], c, .25) for a, b in ((i / n * math.tau, (i + 1) / n * math.tau) for i in range(n))]
ring(5.2, 5.7, YEL); ring(11.9, 12.2, (.5, .5, .47))
for x0, x1, z0, z1 in ((-1.5, -.9, -2, 2), (.9, 1.5, -2, 2), (-.9, .9, -.3, .3)): quad('deck', [(x0, .007, z0), (x0, .007, z1), (x1, .007, z1), (x1, .007, z0)], (.55, .55, .52), .25)
sign('MERIDIAN STAR', 1.25, (0, .008, 8.6), '+y', (.5, .5, .47), 'mark'); sign('12.8 t', .9, (8.6, .008, -6.2), '+y', (.5, .5, .47), 'mark')
for i in range(8):
    (x0, z0), (x1, z1) = P[i], P[(i + 1) % 8]; ang = math.atan2(z0 + z1, x0 + x1); nx, nz = math.cos(ang), math.sin(ang); ln = math.hypot(x1 - x0, z1 - z0)
    quad('hull', [(x0, 0, z0), (x1, 0, z1), (x1, -.4, z1), (x0, -.4, z0)], (.4, .4, .38), .5); quad('hull', [(x0, 0, z0), (x0, -.4, z0), (x1, -.4, z1), (x1, 0, z1)], (.4, .4, .38), .5)
    for q in range(6): t = (q + .5) / 6; x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t; ball('ledg', x - nx * .15, .05, z - nz * .15, .07, GREEN, 0, (1, .7, 1), 8)
    if i != 5:   # the net round the edge (not where the gangway comes)
        o = [(x + nx * 1.45, .28, z + nz * 1.45) for x, z in ((x0, z0), (x1, z1))]; quad('net', [(x0, -.1, z0), (x1, -.1, z1), o[1], o[0]], BLACK, 0); tube('gear', o, .03, YEL, .2); [tube('gear', [(x0 + (x1 - x0) * q / 5, -.15, z0 + (z1 - z0) * q / 5), (o[0][0] + (o[1][0] - o[0][0]) * q / 5, .28, o[0][2] + (o[1][2] - o[0][2]) * q / 5)], .025, YEL, .3) for q in range(6)]
AT = Matrix()
for x in (-9, 9):
    for z in (62, 76): cyl('gear', x, 0, z, .3, 5.6, (.42, .42, .39), .6, n=18); tube('gear', [(x, 3.4, z), (x * .55, 5.55, z)], .12, (.42, .42, .39), .5, 8); tube('gear', [(x, 3.4, z), (x, 5.55, z + (3 if z < 70 else -3))], .12, (.42, .42, .39), .5, 8)
for i in range(-2, 3): cube('gear', (i * 4 - .1, 5.2, 57.5), (i * 4 + .1, 5.6, 80.5), (.42, .42, .39), .5, 0)
for z in (62, 69, 76): cube('gear', (-12, 5.1, z - .12), (12, 5.6, z + .12), (.42, .42, .39), .5, 0)
for i in range(3): box('gear', -11.3 + i * .0, 6.0, 64.6 + i * .4, .25, .6, .25, RED, .1); 
# in the hold: frames up the walls, and bilge
for i in range(11):
    z = -67 + i * 2.5; [box('paint', s * 11.9, -12, z, .22, 13.2, .1, (.2, .06, .04), .9, 0) for s in (-1, 1)]
for i in range(9): x = -10 + i * 2.5; box('paint', x, -12, -42.1, .1, 13.2, .22, (.2, .06, .04), .9, 0); [cube('gear', (x - .1, 1.0, -67.9), (x + .1, 1.25, -42.1), OXIDE, .8, 0)]
for s in (-1, 1): tube('gear', [(s * 11.7, -2, -67.5), (s * 11.7, -2, -42.5)], .14, (.3, .3, .28), .6, 10)
for x, y, z in ((3, -11.995, -58.5), (-3.5, -11.995, -52), (7, -11.995, -46)): plate('', (0, -50, 0), '+y', .01, .01, RED, WHITE, .01)
sign('HOLD 1', 1.6, (0, -3, -42.24), '-z', (.5, .48, .42), font=STENCIL); sign('EXIT', .6, (0, -3.3, -67.9), '+z', (.5, .48, .42), font=STENCIL); plate('DECK ACCESS', (4.18, 2.5, -70.9), '+x', 1, .24, (.03, .09, .2), WHITE, .16)

# ---------------------------------------------------------------- things that move, kept apart
PARTS = {}
def part(name, f):
    global TO, AT
    TO, AT = Kit(), Matrix(); f(); PARTS[name] = TO; TO = K; AT = Matrix()
GRAPH = (.045, .05, .056)
def heli():
    """a transport of no particular make: nose along +z, its wheels' feet at y 0"""
    S = [(-2.7, .38, .42, 2.02), (-2.1, .78, .72, 1.84), (-1.4, 1.02, .95, 1.66), (-.7, 1.1, 1.02, 1.6), (.2, 1.12, 1.04, 1.58), (1.1, 1.12, 1.03, 1.57), (1.9, 1.06, .98, 1.53), (2.6, .92, .86, 1.45), (3.2, .7, .66, 1.32), (3.65, .42, .4, 1.18), (3.85, .1, .1, 1.1)]; Z = np.linspace(-2.7, 3.85, 34); n = 36; sg = lambda v, p: math.copysign(abs(v) ** p, v); R = []
    for z in Z: w, h, y = (np.interp(z, [s[0] for s in S], [s[i] for s in S]) for i in (1, 2, 3)); R.append([Vector((w * sg(math.cos(a), .72), y + h * sg(math.sin(a), .72), z)) for a in (i / n * math.tau for i in range(n))])
    fs = {'gear': [], 'glassd': [], 'trim': []}
    for a, b in zip(R, R[1:]):
        for j in range(n):
            q = (a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]); m = (q[0] + q[1] + q[2] + q[3]) / 4; side = abs(m.x) > .55
            if side and -.75 < m.z < .95 and .78 < m.y < 2.28: continue     # the doors stand open
            g = (m.z > 2.0 and 1.5 < m.y < 2.3 and not (abs(m.x) < .05)) or (m.z > 2.55 and m.y > 1.35 and m.y < 2.2) or (side and 1.2 < m.z < 1.95 and 1.45 < m.y < 2.15) or (m.z > 2.5 and m.y < .95 and abs(m.x) > .3 and m.z < 3.3)
            fs['glassd' if g else 'trim' if (1.28 < m.y < 1.42) else 'gear'].append(q)
    for k, l in fs.items():
        bm = bmesh.new(); [bm.faces.new([bm.verts.new(p) for p in q]) for q in l]; bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); put('glassd' if k == 'glassd' else 'hgear', bm, ORANGE if k == 'trim' else GRAPH, .02)
    bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in R[0]]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('hgear', bm, GRAPH, .02)
    # inside
    cube('hgear', (-1.0, .68, -1.2), (1.0, .74, 2.2), (.09, .09, .09), 0, 0); cube('hgear', (-.95, .74, -1.25), (.95, 2.45, -1.15), (.13, .13, .125), 0, 0); cube('hgear', (-.95, 2.42, -1.2), (.95, 2.46, 2.0), (.16, .16, .155), 0, 0)
    for x in (-.55, 0, .55): cube('hgear', (x - .23, .95, -1.1), (x + .23, 1.05, -.65), (.12, .05, .03), 0, .03, 2); cube('hgear', (x - .23, 1.05, -1.14), (x + .23, 1.75, -1.02), (.12, .05, .03), 0, .03, 2)
    for x in (-.48, .48): cube('hgear', (x - .24, .95, 1.35), (x + .24, 1.08, 1.85), BLACK, 0, .03, 2); cube('hgear', (x - .24, 1.05, 1.25), (x + .24, 1.9, 1.38), BLACK, 0, .03, 2)
    cube('hgear', (-.7, .9, 2.45), (.7, 1.35, 2.7), BLACK, 0, .04); cube('screen', (-.6, 1.05, 2.43), (-.1, 1.3, 2.45), (.1, .5, .35), 0, 0); cube('screen', (.1, 1.05, 2.43), (.6, 1.3, 2.45), (.1, .35, .6), 0, 0)
    for s in (-1, 1):   # doors slid back, sponsons, wheels, engines, steps
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.06, segments=2, affect='EDGES'); put('hgear', bm, GRAPH, .02, Matrix.Translation((s * 1.15, 1.52, -1.55)) @ Matrix.Rotation(-s * .1, 4, 'Y') @ Matrix.Diagonal((.06, 1.4, 1.55, 1))); cube('glassd', (s * 1.17 - .03, 1.55, -2.0), (s * 1.17 + .03, 2.0, -1.2), BLACK, 0, 0)
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=10, radius=1); put('hgear', bm, GRAPH, .02, Matrix.Translation((s * 1.15, .78, -1.2)) @ Matrix.Diagonal((.34, .26, 1.1, 1))); cyl('hgear', s * 1.3 - .1, .26, -1.2, .26, .2, BLACK, 0, 'x', 20); cyl('hgear', s * 1.3, .26, -1.2, .05, .5, STEEL, 0, 'y', 8)
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1); put('hgear', bm, GRAPH, .02, Matrix.Translation((s * .46, 2.72, -.6)) @ Matrix.Diagonal((.36, .32, 1.25, 1))); cyl('hgear', s * .52, 2.74, .35, .22, .2, BLACK, 0, 'z', 18); cyl('hgear', s * .62, 2.78, -1.95, .15, .4, (.1, .08, .06), .4, 'z', 14, cap=False)
    cyl('hgear', -.12, .2, 2.75, .2, .1, BLACK, 0, 'x', 18); cyl('hgear', .02, .2, 2.75, .2, .1, BLACK, 0, 'x', 18); cyl('hgear', 0, .2, 2.75, .04, .6, STEEL, 0)
    bm = bmesh.new(); R = []
    for z, r, y in ((-2.5, .46, 2.0), (-3.6, .3, 2.08), (-5.4, .2, 2.2), (-6.6, .15, 2.3)): R.append([bm.verts.new((r * .85 * math.cos(a), y + r * math.sin(a), z)) for a in (i / 20 * math.tau for i in range(20))])
    [bm.faces.new((a[j], a[(j + 1) % 20], b[(j + 1) % 20], b[j])) for a, b in zip(R, R[1:]) for j in range(20)]; bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('hgear', bm, GRAPH, .02)
    bm = bmesh.new(); pr = [(-6.1, 2.2), (-7.0, 3.85), (-7.45, 3.9), (-7.05, 2.2)]; [bm.faces.new([bm.verts.new((x, y, z)) for z, y in (pr if x < 0 else pr[::-1])]) for x in (-.07, .07)]; bmesh.ops.bridge_loops(bm, edges=bm.edges[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put('hgear', bm, ORANGE, .02); cube('hgear', (-1.5, 2.34, -6.1), (1.5, 2.4, -5.6), GRAPH, .02, .02); [cube('hgear', (s * 1.5 - .03, 2.0, -6.2), (s * 1.5 + .03, 2.8, -5.55), GRAPH, .02, .02) for s in (-1, 1)]
    cyl('hgear', 0, 2.95, -.1, .3, .25, GRAPH, 0, n=20, r2=.16); cyl('hgear', 0, 3.1, -.1, .09, .5, STEEL, 0); ball('lampr', 0, .5, .4, .06, RED); ball('lampr', 0, 3.95, -7.2, .06, RED); ball('lampw', 0, .8, 3.45, .1, WHITE); sign('MS-07', .42, (1.02, 1.05, -1.75), '+x'); sign('MS-07', .42, (-1.02, 1.05, -1.75), '-x'); sign('MS-07', .36, (.33, 2.1, -3.7), '+x'); sign('MS-07', .36, (-.33, 2.1, -3.7), '-x')
part('heli', heli)
def rotor():
    cyl('hgear', 0, -.06, 0, .22, .16, STEEL, 0, n=18)
    for i in range(5):
        M = Matrix.Rotation(i * math.tau / 5, 4, 'Y'); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); put('hgear', b, BLACK, 0, M @ Matrix.Translation((3.4, 0, 0)) @ Matrix.Rotation(.06, 4, 'X') @ Matrix.Diagonal((5.6, .03, .3, 1))); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); put('hgear', b, STEEL, 0, M @ Matrix.Translation((.4, 0, 0)) @ Matrix.Diagonal((.6, .07, .12, 1))); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); put('hgear', b, YEL, 0, M @ Matrix.Translation((6.1, 0, 0)) @ Matrix.Rotation(.06, 4, 'X') @ Matrix.Diagonal((.25, .034, .304, 1)))
part('rotor', rotor)
def tailrotor():
    for i in range(4): b = bmesh.new(); bmesh.ops.create_cube(b, size=1); put('hgear', b, BLACK, 0, Matrix.Rotation(i * math.pi / 2, 4, 'X') @ Matrix.Translation((0, .5, 0)) @ Matrix.Diagonal((.025, .9, .13, 1)))
part('tail', tailrotor)
def door(w=1.36, h=2.1):
    box('gear', 0, .02, 0, w, h, .07, (.4, .4, .37), .4, .02, 2); [box('gear', 0, y, .05 * s, w - .1, .05, .03, (.34, .34, .32), .4) for y in (.4, 1.7) for s in (-1, 1)]; box('glassd', 0, 1.35, 0, .36, .36, .09, BLACK, 0, .02)
    for s in (-1, 1): cyl('gear', 0, 1.02, s * .09, .17, .03, STEEL, .2, 'z', 18); hoop('gear', 0, 1.02, s * .13, .17, .016, STEEL, .2, 'z', 20); [box('gear', x, y, s * .06, .05, .2, .05, STEEL, .3) for x in (-w / 2 + .05, w / 2 - .05) for y in (.3, 1.0, 1.75)]
part('door', door)
def charge(): box('gear', 0, 0, 0, .42, .2, .28, (.2, .2, .12), 0, .02, 2); [box('gear', -.12 + i * .12, .2, 0, .1, .06, .24, (.45, .09, .04), 0, .02) for i in range(3)]; box('gear', 0, .26, 0, .18, .05, .12, BLACK, 0, .01); box('lampr', .05, .31, 0, .05, .012, .03, RED, 0, 0); tube('gear', [(-.12, .26, .05), (-.05, .36, .08), (.02, .31, .04)], .006, RED, 0)
part('charge', charge)
def crateopen(): box('gear', 0, 0, 0, 1.15, .42, .5, (.05, .065, .045), .1, .02, 2); [box('gear', x, .12, .26, .1, .14, .03, STEEL, .2) for x in (-.35, .35)]; box('gear', 0, .42, 0, 1.0, .02, .38, BLACK, 0, 0); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); put('gear', b, (.05, .065, .045), .1, Matrix.Translation((0, .62, -.35)) @ Matrix.Rotation(-.35, 4, 'X') @ Matrix.Diagonal((1.15, .5, .06, 1))); sign('5.56 / .338', .12, (0, .2, .257), '+z', YEL)
part('case', crateopen)
def ammo(): box('gear', 0, 0, 0, .46, .3, .26, (.06, .085, .05), .15, .015, 2); box('gear', 0, .27, 0, .48, .05, .28, (.05, .07, .04), .1, .01); tube('gear', [(-.1, .32, 0), (-.1, .38, 0), (.1, .38, 0), (.1, .32, 0)], .012, STEEL, 0); sign('AMMO', .12, (0, .13, .135), '+z', YEL)
part('ammo', ammo)
def intel(): box('gear', 0, 0, 0, .34, .03, .26, (.02, .05, .11), 0, .008); box('gear', 0, .03, 0, .24, .006, .18, (.55, .53, .46), 0, 0); sign('SECRET', .06, (0, .038, 0), '+y', RED)
part('intel', intel)

# ---------------------------------------------------------------- lines, stripes and words
def stripe(x0, x1, z0, z1, y, w=.16):
    """a hazard edge: yellow and black, slanted"""
    L_ = max(x1 - x0, z1 - z0); n = max(1, round(L_ / w)); al = x1 - x0 > z1 - z0
    for i in range(n):
        a, b = i / n, (i + 1) / n; k = .5 * (z1 - z0 if al else x1 - x0) / L_
        v = lambda t, s: (x0 + (x1 - x0) * min(1, max(0, t + (k if s else -k) * 1)), y, z0 if not s else z1) if al else (x0 if not s else x1, y, z0 + (z1 - z0) * min(1, max(0, t + (k if s else -k))))
        q = [v(a, 0), v(a, 1), v(b, 1), v(b, 0)]; quad('deck', q if al else q[::-1], (.66, .42, .02) if i % 2 == 0 else (.02, .02, .02), .15)
AT = Matrix(); HZ = [(-68, -42), (-36, -10), (-4, 8.5)]
for n, (a, b) in enumerate(HZ):
    stripe(-12.28, 12.28, a + .02, a + .2, 1.607); stripe(-12.28, 12.28, b - .2, b - .02, 1.607); stripe(-12.28, -12.1, a + .2, b - .2, 1.607); stripe(12.1, 12.28, a + .2, b - .2, 1.607)
    for s_ in (-1, 1): sign(f'HATCH {n + 1}', .85, (s_ * 12.315, .78, (a + b) / 2), '+x' if s_ > 0 else '-x', (.6, .59, .55), font=STENCIL)
for z0, z1 in ((-41.2, -36.8), (-9.2, -4.8)):   # the ways across
    for z in (z0, z1): cube('deck', (-12.2, 0, z - .05), (12.2, .005, z + .05), (.66, .42, .02), .15, 0, skip=[(1, -1)])
    for x in (-9, 9): sign('KEEP CLEAR', .5, (x, .008, (z0 + z1) / 2), '+y', (.62, .6, .55), font=STENCIL)
for s_ in (-1, 1): sign('MUSTER STATION  >', .42, (s_ * 13.55, .008, -20), '+y', (.62, .6, .55), turn=-math.pi / 2, font=STENCIL)

# ---------------------------------------------------------------- meshes, with room for the light
LITM = ['paint', 'deck', 'tread', 'lino']; GLOW = {'lampo': (TONE['sodium'], 9), 'lampw': (TONE['white'], 9), 'lampr': (TONE['red'], 6), 'lampc': (TONE['cold'], 9), 'screen': ((.2, .6, .5), .8), 'ledg': ((.1, 1, .3), 1), 'ledr': ((1, .1, .05), 1)}
def chunk(m, z): return int(min(5, max(0, (z + 100) // 31))) if m not in GLOW else 0
def finish(name, bm, key=None):
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(36)); o = bpy.data.objects.new(key or name, me); sc.collection.objects.link(o)
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial')
    if name in GLOW: n = t.nodes.new('ShaderNodeEmission'); n.inputs[0].default_value = (*GLOW[name][0], 1); n.inputs[1].default_value = GLOW[name][1] * .1
    elif name in ('grate', 'net'): a = t.nodes.new('ShaderNodeBsdfDiffuse'); a.inputs[0].default_value = (.15, .15, .15, 1); b = t.nodes.new('ShaderNodeBsdfTransparent'); n = t.nodes.new('ShaderNodeMixShader'); n.inputs[0].default_value = .42; t.links.new(b.outputs[0], n.inputs[1]); t.links.new(a.outputs[0], n.inputs[2])
    else: n = t.nodes.new('ShaderNodeBsdfDiffuse'); v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'c'; t.links.new(v.outputs[0], n.inputs[0])
    t.links.new(n.outputs[0], out.inputs[0]); me.materials.append(m); return o
OBJ = {}
for m, b in K.bm.items():
    b.faces.ensure_lookup_table(); ck = {}
    for f in b.faces: ck.setdefault(chunk(m, f.calc_center_median().z), []).append(f.index)
    if len(ck) == 1: OBJ[(m, list(ck)[0])] = finish(m, b, f'{m}@{list(ck)[0]}'); continue
    for k, idx in ck.items():
        c = b.copy(); c.faces.ensure_lookup_table(); keep = set(idx); bmesh.ops.delete(c, geom=[f for f in c.faces if f.index not in keep], context='FACES'); OBJ[(m, k)] = finish(m, c, f'{m}@{k}')
    b.free()
print('PACKED modelled', round(time.time() - T00), 's'); T0 = time.time()
# Each face gets its place in the light picture by the way it faces (six ways), as part of the flat piece it belongs to: quick, and nothing is stretched
lit = [o for (m, k), o in OBJ.items() if m in LITM]; PIECES = []
for oi, o in enumerate(lit):
    me = o.data; me.uv_layers.new(name='lm'); nf = len(me.polygons); nv = np.empty(nf * 3, np.float32); me.polygons.foreach_get('normal', nv); nv = nv.reshape(-1, 3); ls = np.empty(nf, np.int32); lt = np.empty(nf, np.int32); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    d = np.argmax(np.concatenate([nv, -nv], 1), 1); parent = np.arange(nf)
    def find(a):
        while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
        return a
    edge = {}
    key = np.round(co * 2000).astype(np.int64)
    for f in range(nf):
        v = [tuple(key[vi[i]]) for i in range(ls[f], ls[f] + lt[f])]
        for a, b in zip(v, v[1:] + v[:1]):
            e = (d[f], a, b) if a < b else (d[f], b, a); g = edge.get(e)
            if g is None: edge[e] = f
            else: p, q = find(f), find(g); parent[p] = q if p != q else parent[p]
    groups = {}
    for f in range(nf): groups.setdefault(find(f), []).append(f)
    for fs in groups.values():
        ax = d[fs[0]] % 3; u, v = [(2, 1), (0, 2), (0, 1)][ax]; loops = np.concatenate([np.arange(ls[f], ls[f] + lt[f]) for f in fs]); P2 = co[vi[loops]][:, (u, v)]; lo = P2.min(0); PIECES.append((oi, loops, P2 - lo, P2.max(0) - lo))
def shelf(k, pad):
    """tallest first, in rows"""
    order = sorted(range(len(PIECES)), key=lambda i: -min(PIECES[i][3])); x = y = h = 0; at = [None] * len(PIECES)
    for i in order:
        w, q = PIECES[i][3]; t = q > w; w, q = (q, w) if t else (w, q); w, q = math.ceil(w * k) + pad, math.ceil(q * k) + pad
        if w > PX: return None
        if x + w > PX: x = 0; y += h; h = 0
        h = max(h, q)
        if y + h > PX: return None
        at[i] = (x, y, t); x += w
    return at
lo_, hi_ = 2., 90.
for _ in range(16):
    k = (lo_ + hi_) / 2
    if shelf(k, 4): lo_ = k
    else: hi_ = k
DENS = lo_; at = shelf(DENS, 4); print('PACKED', len(PIECES), 'pieces,', round(DENS, 2), 'texels a metre', round(time.time() - T0), 's')
UVS = [np.zeros((len(o.data.loops), 2), np.float32) for o in lit]
for (oi, loops, P2, s), (x, y, t) in zip(PIECES, at): q = P2[:, ::-1] if t else P2; UVS[oi][loops] = (q * DENS + 1.5 + np.array([x, y])) / PX
for o, u in zip(lit, UVS): o.data.uv_layers['lm'].data.foreach_set('uv', u.ravel())

def grab(o, lm):
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); li = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', li)
    nr = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); uv = np.full((n, 2), 1., np.float32)
    if lm: q = np.empty(n * 2, np.float32); me.uv_layers['lm'].data.foreach_get('uv', q); uv = np.clip(q.reshape(-1, 2), 0, 65534 / 65535)
    c = np.ones(n * 4, np.float32); a = me.color_attributes.get('c'); a.data.foreach_get('color', c); tr = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tr); return v[li], nr, uv, c.reshape(-1, 4), tr
def pack(key, P, N, U, C, T):
    lo, hi = P.min(0), P.max(0); rec = np.zeros(len(P), dtype=[('p', '<u2', 4), ('n', 'i1', 4), ('u', '<u2', 2), ('c', 'u1', 4)]); rec['p'][:, :3] = np.round((P - lo) / np.maximum(hi - lo, 1e-6) * 65535); rec['n'][:, :3] = np.round(N * 127); rec['u'] = np.round(U * 65535); C = np.clip(C, 0, 1).copy(); C[:, :3] = np.sqrt(C[:, :3]); rec['c'] = np.round(C * 255)
    un, inv = np.unique(rec, return_inverse=True); idx = inv.ravel()[T]; t = idx.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    # corners in the order they are first used, so the file packs small and draws quickly
    _, first = np.unique(t.ravel(), return_index=True); order = t.ravel()[np.sort(first)]; re = np.zeros(len(un), np.int64); re[order] = np.arange(len(order)); un = un[order]; t = re[t].astype(np.uint32)
    while len(BIN) % 4: BIN.append(0)
    META['parts'][key] = {'n': len(un), 'i': t.size, 'lo': lo.tolist(), 'hi': hi.tolist(), 'at': len(BIN)}; BIN.extend(un['p'].tobytes()); BIN.extend(un['n'].tobytes()); BIN.extend(un['u'].tobytes()); BIN.extend(un['c'].tobytes()); BIN.extend(t.tobytes()); return t.size // 3
def write(name):
    global BIN, META; BIN = bytearray(); META = {'parts': {}, 'px': PX}; tris = {}
    for (m, k), o in OBJ.items(): tris[m] = tris.get(m, 0) + pack(f'{m}@{k}', *grab(o, m in LITM))
    for (n, m), o in PART.items(): tris[n] = tris.get(n, 0) + pack(f'{n}/{m}', *grab(o, False))
    with gzip.GzipFile(f'{OUT}/{name}.binz', 'wb', 9, mtime=0) as f: f.write(BIN)
    json.dump(META, open(f'{OUT}/{name}.json', 'w'), separators=(',', ':')); print('PACKED', name, sum(tris.values()), 'tris', tris, os.path.getsize(f'{OUT}/{name}.binz') // 1024, 'KB', round(time.time() - T00), 's')
PART = {(n, m): finish(m, b) for n, k in PARTS.items() for m, b in k.bm.items()}; write('ship')
# the same ship for a small computer: what is flat in as few pieces as it takes, the gear with fewer corners
def fewer(o, kind, v):
    was = o.data; c = o.copy(); c.data = was.copy(); sc.collection.objects.link(c); d = c.modifiers.new('d', 'DECIMATE'); d.decimate_type = kind
    if kind == 'DISSOLVE': d.angle_limit = math.radians(v); d.delimit = {'UV', 'SHARP'}
    else: d.ratio = v; d.use_collapse_triangulate = True
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get()); bpy.data.objects.remove(c); o.data = me; return was
full = {}
for (m, k), o in OBJ.items():
    if m == 'paint': full[(m, k)] = fewer(o, 'COLLAPSE', .5)
    elif m in ('gear', 'wood', 'mark', 'rail', 'ledg', 'ledr', 'glassd'): full[(m, k)] = fewer(o, 'COLLAPSE', .36 if m == 'gear' else .5)
write('ship_low')
for k, me in full.items(): OBJ[k].data = me
for o in PART.values(): bpy.data.objects.remove(o)
if '--no-bake' in A: sys.exit(0)

# ---------------------------------------------------------------- the light
sc.render.engine = 'CYCLES'; cy = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = True
cy.device = 'GPU'; cy.max_bounces = 6; cy.diffuse_bounces = 5; cy.transparent_max_bounces = 6; cy.use_adaptive_sampling = False; cy.sample_clamp_indirect = 6; cy.use_denoising = False
up = np.load(f'{W}/sky_up.npy'); H, Wd = up.shape[:2]; im = bpy.data.images.new('env', Wd, H * 2, float_buffer=True); full = np.ones((H * 2, Wd, 4), np.float32); full[H:, :, :3] = up[::-1]; full[:H, :, :3] = np.array([.05, .065, .07]); im.pixels.foreach_set(full.ravel()); im.update()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); N_ = t.nodes.new; c0 = N_('ShaderNodeTexCoord'); se = N_('ShaderNodeSeparateXYZ'); ng = N_('ShaderNodeMath'); ng.operation = 'MULTIPLY'; ng.inputs[1].default_value = -1; co = N_('ShaderNodeCombineXYZ'); en = N_('ShaderNodeTexEnvironment'); en.image = im; bg = N_('ShaderNodeBackground'); wo = N_('ShaderNodeOutputWorld')
for a, b in ((c0.outputs['Generated'], se.inputs[0]), (se.outputs[0], co.inputs[0]), (se.outputs[2], ng.inputs[0]), (ng.outputs[0], co.inputs[1]), (se.outputs[1], co.inputs[2]), (co.outputs[0], en.inputs[0]), (en.outputs[0], bg.inputs[0]), (bg.outputs[0], wo.inputs[0])): t.links.new(a, b)
SUN = Vector(json.load(open(f'{OUT}/sky.json'))['sun']); sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = 7; sd.color = (1, .74, .48); sd.angle = .012; so = bpy.data.objects.new('sun', sd); so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = SUN.to_track_quat('Z', 'Y'); sc.collection.objects.link(so)
for p, c, e, r in LAMPS: d = bpy.data.lights.new('l', 'POINT'); d.color = c; d.energy = e; d.shadow_soft_size = r; o = bpy.data.objects.new('l', d); o.location = p; sc.collection.objects.link(o)
def bake(objs, img, spp, passes):
    cy.samples = spp
    for o in objs:
        for m in o.data.materials: n = m.node_tree.nodes.get('bk') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'bk'; n.image = img; m.node_tree.nodes.active = n
    for o in bpy.data.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]; t0 = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=0 if objs[0] is po else 4, margin_type='EXTEND', use_clear=True); print('BAKE', img.name, round(time.time() - t0, 1), 's', flush=True)
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(img.size[1], img.size[0], 4)[..., :3]
G = L['GRID']; ct = G['nx'] * G['ny'] * G['nz']; cols = 512; rows = math.ceil(ct * 6 / cols); s = .03
D = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], np.float32); zz, yy, xx = np.meshgrid(range(G['nz']), range(G['ny']), range(G['nx']), indexing='ij'); C = np.stack([G['x'] + xx * G['gap'], G['y'] + yy * G['gap'], G['z'] + zz * G['gap']], -1).reshape(-1, 3).astype(np.float32); V = []; UV = []
for f, d in enumerate(D):
    a = np.roll(d, 1); b = np.cross(d, a); c = C + d * s; V.append(np.stack([c + (-a - b) * s * .9, c + (a - b) * s * .9, c + (a + b) * s * .9, c + (-a + b) * s * .9], 1)); k = np.arange(ct) * 6 + f; x, y = k % cols, k // cols; UV.append(np.stack([np.stack([(x + i) / cols, (y + j) / rows], -1) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))], 1))
V = np.stack(V, 1).reshape(-1, 3); UV = np.stack(UV, 1).reshape(-1, 2); me = bpy.data.meshes.new('probes'); nq = len(V) // 4; me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(len(V)); me.loops.foreach_set('vertex_index', np.arange(len(V))); me.polygons.add(nq); me.polygons.foreach_set('loop_start', np.arange(nq) * 4); me.update(calc_edges=True); l = me.uv_layers.new(name='lm'); l.data.foreach_set('uv', UV.astype(np.float32).ravel())
pm = bpy.data.materials.new('probe'); pm.use_nodes = True; tt = pm.node_tree; tt.nodes.clear(); df = tt.nodes.new('ShaderNodeBsdfDiffuse'); df.inputs[0].default_value = (1, 1, 1, 1); ou = tt.nodes.new('ShaderNodeOutputMaterial'); tt.links.new(df.outputs[0], ou.inputs[0]); me.materials.append(pm); po = bpy.data.objects.new('probes', me); sc.collection.objects.link(po)
for k in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission'): setattr(po, k, False)
pi = bpy.data.images.new('probes', cols * 2, rows * 2, float_buffer=True)
def grid(passes, spp): a = bake([po], pi, spp, passes); return a.reshape(rows, 2, cols, 2, 3).mean((1, 3)).reshape(-1, 3)[:ct * 6].reshape(ct, 6, 3)
# (one object: Blender draws the whole picture over again for each one it is given)
for o in bpy.data.objects: o.select_set(o in lit)
bpy.context.view_layer.objects.active = lit[0]; bpy.ops.object.join(); lit = [bpy.context.view_layer.objects.active]; lit[0].data.uv_layers.active = lit[0].data.uv_layers['lm']
ALL = {'DIRECT', 'INDIRECT'}; pf = grid(ALL, max(32, SPP // 4)); lights = [o for o in bpy.data.objects if o.type == 'LIGHT']; img = bpy.data.images.new('light', PX, PX, float_buffer=True)
L0 = bake(lit, img, SPP, ALL); np.save(f'{W}/L0.npy', L0.astype(np.float16)); del L0
for o in lights: o.hide_render = o is not so
bg.inputs[1].default_value = 0
for m in GLOW:
    q = bpy.data.materials.get(m)
    if q: next(n for n in q.node_tree.nodes if n.type == 'EMISSION').inputs[1].default_value = 0
ps = grid({'DIRECT'}, 8); L1 = bake(lit, img, 12, {'DIRECT'}); np.save(f'{W}/L1.npy', L1.astype(np.float16))
p = np.maximum(0, pf - ps); dead = p.sum((1, 2)) < 1.5e-3; Q = p.reshape(G['nz'], G['ny'], G['nx'], 6, 3); Dd = dead.reshape(G['nz'], G['ny'], G['nx']).copy()
for _ in range(4):
    if not Dd.any(): break
    ac = np.zeros_like(Q); n = np.zeros(Dd.shape, np.float32)
    for ax in range(3):
        for s_ in (-1, 1): r = np.roll(Q, s_, ax); k = ~np.roll(Dd, s_, ax); ac += r * k[..., None, None]; n += k
    hit = Dd & (n > 0); Q[hit] = ac[hit] / n[hit][:, None, None]; Dd &= ~hit
p = Q.reshape(ct, 6, 3); sh = np.zeros((ct, 3, 4), np.float32); sh[..., 0] = p.mean(1)
for k in range(3): sh[..., 1 + k] = (p[:, k * 2] - p[:, k * 2 + 1]) * .5
with gzip.GzipFile(f'{OUT}/probes.binz', 'wb', 9, mtime=0) as f: f.write(sh.astype(np.float16).tobytes()); sv = ps.sum(2).max(1); f.write((np.clip(sv / np.percentile(sv, 99.5), 0, 1) * 255).astype(np.uint8).tobytes())   # and where the sun gets to
print('PACKED probes', dead.sum(), 'buried of', ct, 'mean', sh[..., 0].mean(0).round(3), os.path.getsize(f'{OUT}/probes.binz') // 1024, 'KB; all', round(time.time() - T00), 's')
