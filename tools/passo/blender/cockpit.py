"""The driver's seat: dash, five dials, wheel, hands, screen, console, doors, pillars, seats, mirror, wipers; and the
driver as others see them.  blender -b -P tools/passo/blender/cockpit.py -- [--view /abs/prefix]
Metres, X right, Y forward, Z up, the car's own frame (left-hand drive).  -> public/passo/cars/cockpit.binz + .json"""
import sys, os, json, math, gzip
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(H, '..', '..', 'kickplate', 'blend')]
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix, noise
import carlib as C
from carlib import prism, rrect, tube, lathe, new_obj, spline
import lib as K
from carpack import MATS, M, pack, tree_of
OUT = os.path.abspath(os.path.join(H, '..', '..', '..', 'public', 'passo', 'cars')); ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; VIEW = ARGS[ARGS.index('--view') + 1] if '--view' in ARGS else None
bpy.ops.wm.read_factory_settings(use_empty=True); V3 = Vector
PARTS = {}
def put(part, o, mat, col=(.5, .5, .5, .5), ang=38, sub=0, bev=0, uv=None, xf=None):
    if bev: md = o.modifiers.new('v', 'BEVEL'); md.width = bev; md.segments = 3; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(40)
    if sub: md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = sub
    if bev or sub: C.baked(o)
    me = o.data
    if xf is not None: me.transform(xf)
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(ang)); me.calc_loop_triangles(); t = np.array([l.loops[:] for l in me.loop_triangles]); lv = np.array([l.vertex_index for l in me.loops]); co = np.array([v.co[:] for v in me.vertices], np.float32); cn = np.array([n.vector[:] for n in me.corner_normals], np.float32); P = co[lv[t]]; N = cn[t]; n = len(t); c = np.empty((n, 3, 4), np.float32); c[:] = col; U = np.zeros((n, 3, 2), np.float32)
    if uv: # (centre, across, up, width, height)
        ce, a, u, w, h = uv; Q = P - np.array(ce, np.float32); U[..., 0] = (Q @ np.array(a, np.float32)) / w + .5; U[..., 1] = (Q @ np.array(u, np.float32)) / h + .5
    PARTS.setdefault(part, []).append((P, N, np.full(n, M[mat], np.int32), c, U)); bpy.data.objects.remove(o)
BLK, SOFT, GREY, ALU, RED = (.016, .016, .017, .5), (.034, .032, .031, .72), (.07, .07, .072, .45), (.55, .55, .54, .32), (.42, .03, .015, .5)
def grid(fn, us, vs, thick=0.): # a sheet of points fn(u, v)
    V, F = [], []; nv = len(vs)
    for u in us:
        for v in vs: V.append(tuple(fn(u, v)))
    for i in range(len(us) - 1):
        for j in range(nv - 1): F.append((i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, (i + 1) * nv + j))
    o = new_obj('g', V, F); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    if thick: md = o.modifiers.new('t', 'SOLIDIFY'); md.thickness = thick; md.offset = -1; C.baked(o)
    return o
lin = lambda a, b, n: [a + (b - a) * i / (n - 1) for i in range(n)]
def seam(part, pts, up=V3((0, 0, 1)), two=True, col=(.30, .10, .03, .6), gap=.007): # stitches: short raised thread, two rows
    L = [0]; 
    for a, b in zip(pts, pts[1:]): L.append(L[-1] + (b - a).length)
    def at(s):
        for i in range(len(pts) - 1):
            if s <= L[i + 1]: t = (s - L[i]) / max(1e-9, L[i + 1] - L[i]); return pts[i].lerp(pts[i + 1], t), (pts[i + 1] - pts[i]).normalized()
        return pts[-1], (pts[-1] - pts[-2]).normalized()
    V, F = [], []; s = .003
    while s < L[-1] - .006:
        p, d = at(s); q, _ = at(s + .0048); side = d.cross(up).normalized()
        for k in ((-1, 1) if two else (0,)):
            o = side * k * gap / 2; w = side * .0006; b = len(V); h = up * .0011
            V += [p + o - w, p + o + w, q + o + w, q + o - w, p + o + h * .4 + d * .0008, q + o + h * .4 - d * .0008, (p + q) / 2 + o + h]; F += [(b, b + 1, b + 4), (b + 1, b + 2, b + 6, b + 4), (b + 2, b + 3, b + 5), (b + 3, b, b + 4, b + 6), (b + 2, b + 5, b + 6), (b + 3, b + 6, b + 5)]
        s += .0072
    put(part, new_obj('st', [tuple(v) for v in V], F), 'stitch', col)

DX = -.365                                                   # the driver's line
# ---------------------------------------------------------------- dash: one leather form from the screen to the knees
WS0, WS1 = (.80, .885), (.13, 1.215)                          # windscreen foot and head (y, z)
bow = lambda x: -.10 * (x / .7) ** 2                         # the dash follows the screen's curve
prof = [(.83, .872), (.70, .905), (.56, .925), (.455, .928), (.425, .918), (.412, .898), (.418, .868)]
low = [(.424, .858), (.405, .846), (.398, .82), (.402, .765), (.415, .735), (.43, .72)]
knee = [(.436, .712), (.422, .70), (.42, .67), (.45, .60), (.50, .52), (.53, .45)]
def dash(P):
    fy, fz = spline([(i, p[0]) for i, p in enumerate(P)]), spline([(i, p[1]) for i, p in enumerate(P)])
    def f(x, t): y, z = fy(t), fz(t); e = max(0, abs(x) - .60) / .12; return (x, y + bow(x) * .8 - .02 * e * e, z - .018 * e * e)
    return f
X = lin(-.735, .735, 46)
put('fix', grid(dash(prof), X, lin(0, len(prof) - 1, 30)), 'leather', SOFT, 60); put('fix', grid(dash(low), X, lin(0, len(low) - 1, 18)), 'carbon', BLK, 60); put('fix', grid(dash(knee), X, lin(0, len(knee) - 1, 20)), 'leather', SOFT, 60)
f = dash(prof); seam('fix', [V3(f(x, 3.35)) + V3((0, 0, .0004)) for x in lin(-.72, .72, 60)]); f2 = dash(knee); seam('fix', [V3(f2(x, 1.2)) + V3((0, -.0006, 0)) for x in lin(-.72, .72, 60)], V3((0, -1, .2)), False)
put('fix', tube([V3(dash(low)(x, 0.35)) + V3((0, -.004, 0)) for x in lin(-.725, .725, 50)], [(math.cos(a) * .0028, math.sin(a) * .0028) for a in lin(0, 5.6, 9)]), 'genm', ALU)
put('fix', tube([V3(dash(low)(x, 4.6)) + V3((0, -.003, 0)) for x in lin(-.725, .725, 50)], [(math.cos(a) * .0022, math.sin(a) * .0022) for a in lin(0, 5.6, 9)]), 'genm', ALU)
# demister slots by the screen
for i in range(26): x = -.60 + i * .048; put('fix', prism(rrect(x, .705 + bow(x) * .8, .030, .012, .005, 3), 'z', .897 - .25 * abs(x) ** 3 * .1, .9085), 'gen', (.004, .004, .004, .9))

# ---------------------------------------------------------------- the dials under their brow
GY, GZ, TL = .452, .885, math.radians(14); gu = V3((0, math.sin(TL), math.cos(TL))); gn = V3((0, -math.cos(TL), math.sin(TL))); GC = V3((DX, .374, .893))
def gpt(x, y, d=0.): return GC + V3((x, 0, 0)) + gu * y + gn * d
def gdisc(poly, a, b): # an outline on the dial plane pushed along its normal
    n = len(poly); V = [tuple(gpt(x, y, a)) for x, y in poly] + [tuple(gpt(x, y, b)) for x, y in poly]; o = new_obj('d', V, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
DIAL = [(0, .004, .060), (-.098, -.002, .047), (.098, -.002, .047), (-.172, -.012, .034), (.172, -.012, .034)]
face = [(-.215, -.055), (.215, -.055), (.215, .02), (.17, .04), (.10, .058), (.05, .069), (0, .072), (-.05, .069), (-.10, .058), (-.17, .04), (-.215, .02)]
put('fix', gdisc(face, -.012, -.0005), 'gen', (.006, .006, .006, .7))
for x, y, r in DIAL:
    circ = [(x + math.cos(a) * r, y + math.sin(a) * r) for a in lin(0, 2 * math.pi * 63 / 64, 64)]; V = [tuple(gpt(a, b, .0006)) for a, b in circ]; put('fix', new_obj('f', V, [tuple(range(64))]), 'gauge', uv=(tuple(GC), (1, 0, 0), tuple(gu), .44, .165))
    ring = [gpt(x + math.cos(a) * r, y + math.sin(a) * r, 0) for a in lin(0, 2 * math.pi * 71 / 72, 72)]; put('fix', tube([(p, gn) for p in ring], [(-.0032, -.002), (.0012, -.002), (.0014, .004), (.0004, .0062), (-.0012, .0066), (-.0026, .005)], closed=True), 'genm', (.30, .30, .30, .22))
fx = lambda t: -.235 + .47 * t
def hood(t, k): # brow: an arch over the dials that runs back into the dash
    a = math.pi * (1 - t); w = .236 - .02 * k; h = .098 - .012 * k; x = DX + w * math.copysign(abs(math.cos(a)) ** .82, math.cos(a)); z = .858 + h * abs(math.sin(a)) ** .62 + .012 * k; return (x, .318 + .17 * k + .022 * abs(math.cos(a)) ** 2, z)
put('fix', grid(hood, lin(0, 1, 54), lin(0, 1, 9), .011), 'leather', SOFT, 50); seam('fix', [V3(hood(t, .10)) + V3((0, 0, .0006)) for t in lin(.06, .94, 60)], V3((0, -.2, 1)), False)
put('fix', C.cyl(DX + .206, 0, .815, .012, 'y', .372, .402, 28), 'genm', ALU, bev=.002)   # start button, red
put('fix', C.cyl(DX + .206, 0, .815, .0088, 'y', .3695, .38, 28), 'gen', RED)

# ---------------------------------------------------------------- vents, screen, switches, console
def yplane(x, z): # where the dash face is
    return -1
def vent(cx, cz, w, h, y):
    ring = [(V3((px, y, pz)), V3((0, -1, 0))) for px, pz in rrect(cx, cz, w, h, .012, 6)]; put('fix', tube(ring, [(-.004, -.01), (.003, -.01), (.003, .003), (.001, .006), (-.002, .006), (-.004, .002)], closed=True), 'genm', (.22, .22, .22, .25)); put('fix', prism(rrect(cx, cz, w - .004, h - .004, .010, 5), 'y', y + .022, y + .026), 'gen', (.003, .003, .003, .9))
    for i in range(5): z = cz - h / 2 + h * (i + .5) / 5; put('fix', prism([(y + .001, z - .0018), (y + .018, z + .003), (y + .018, z + .0045), (y + .001, z + .0004)], 'x', cx - w / 2 + .003, cx + w / 2 - .003), 'gen', GREY)
    for i in range(3): x = cx - w / 2 + w * (i + .5) / 3; put('fix', prism(rrect(x, y + .014, .0014, .012, .0004, 2), 'z', cz - h / 2 + .003, cz + h / 2 - .003), 'gen', BLK)
    put('fix', prism(rrect(cx, cz, .016, .009, .002, 3), 'y', y - .003, y + .004), 'gen', GREY, bev=.0008)
for cx, cz, w, h, y in ((-.062, .792, .108, .050, .391), (.062, .792, .108, .050, .391), (-.660, .800, .085, .054, .322), (.655, .800, .100, .052, .325)): vent(cx, cz, w, h, y)
put('fix', prism(rrect(0, .876, .268, .108, .014), 'y', .374, .43, .004), 'gloss', BLK); put('fix', prism(rrect(0, .876, .244, .090, .004), 'y', .3732, .3742), 'screen', uv=((0, 0, .876), (1, 0, 0), (0, 0, 1), .244, .090))
for i in range(7): put('fix', prism(rrect(-.102 + i * .034, .748, .027, .012, .003), 'y', .386, .40, .0012), 'gen', GREY)
for sx in (-1, 1): put('fix', C.cyl(sx * .108, 0, .716, .0135, 'y', .376, .41, 36), 'genm', ALU, bev=.0015); put('fix', C.cyl(sx * .108, 0, .716, .0100, 'y', .3745, .39, 36), 'gloss', BLK)
def cons(x, t): y = .42 - .92 * t; z = (.70 - .20 * min(1, t * 2.6) ** .8) + .02 * math.sin(math.pi * min(1, t * 1.2)); e = abs(x) / .118; return (x * (1 + .1 * t), y, z - .10 * max(0, e - .82) ** 1.3 * 5 - .004 * e * e)
put('fix', grid(cons, lin(-.135, .135, 21), lin(0, 1, 34), .012), 'leather', SOFT, 50); ins = lambda x, t: tuple(V3(cons(x, t)) + V3((0, -.002, .0035))); put('fix', grid(ins, lin(-.085, .085, 11), lin(.03, .52, 20), .004), 'carbon', BLK, 50)
for sx in (-1, 1): put('fix', tube([V3(ins(sx * .086, t)) for t in lin(.03, .52, 24)], [(math.cos(a) * .002, math.sin(a) * .002) for a in lin(0, 5.5, 8)]), 'genm', ALU)
for r in range(4):
    for sx in (-1, 1): c = V3(ins(sx * .056, .10 + r * .055)); put('fix', prism(rrect(c.x, c.y, .034, .026, .004), 'z', c.z - .004, c.z + .0035, .0015), 'gen', GREY)
g = V3(ins(0, .26)); put('fix', K.fuse([K.capsule(tuple(g + V3((0, 0, .085))), tuple(g + V3((0, .012, .118))), .021, .019), K.ball(1, tuple(g + V3((0, -.006, .102))), 24, (.021, .027, .022))], .0025, 8, .5, 2400), 'leather', SOFT); put('fix', C.cyl(g.x, g.y, 0, .008, 'z', g.z, g.z + .07, 20) if False else tube([g, g + V3((0, 0, .075))], [(math.cos(a) * .0075, math.sin(a) * .0075) for a in lin(0, 5.8, 14)]), 'genm', ALU)
put('fix', lathe([(.001, 0), (.030, .0), (.036, .006), (.030, .012), (.015, .034), (.010, .05)], 0, 30), 'leather', SOFT, xf=Matrix.Translation(g) @ Matrix.Rotation(-math.pi / 2, 4, 'Y'))
put('fix', K.fuse([K.capsule((-.045, -.42, .60), (-.045, -.66, .60), .035, .035), K.capsule((.045, -.42, .60), (.045, -.66, .60), .035, .035), K.capsule((0, -.42, .605), (0, -.66, .605), .035, .035)], .005, 8, .5, 2500), 'leather', SOFT)

# ---------------------------------------------------------------- doors, pillars, roof
for sx in (-1, 1):
    def door(y, t, sx=sx): z = .935 - .52 * t; b = .018 * math.sin(math.pi * min(1, t * 2.2)); return (sx * (.715 + .02 * math.cos((y - .1) * 1.6) - .010 * t + (-.045 * math.exp(-((t - .44) / .10) ** 2)) - b * .3), y, z + (.018 * (y - .1)))
    put('fix', grid(door, lin(-.72, .62, 30), lin(0, 1, 34), .012), 'leather', SOFT, 50); seam('fix', [V3(door(y, .035)) + V3((-sx * .0006, 0, 0)) for y in lin(-.70, .58, 50)], V3((-sx, 0, 0)), True)
    put('fix', grid(lambda y, t: tuple(V3(door(y, .14 + .16 * t)) + V3((-sx * .003, 0, 0))), lin(-.45, .55, 24), lin(0, 1, 8), .004), 'carbon', BLK, 50); put('fix', tube([V3(door(y, .30)) + V3((-sx * .004, 0, 0)) for y in lin(-.45, .55, 24)], [(math.cos(a) * .0022, math.sin(a) * .0022) for a in lin(0, 5.5, 8)]), 'genm', ALU)
    h = [V3(door(y, .43)) + V3((-sx * (.012 + .030 * math.sin(math.pi * k)), 0, .012)) for k, y in zip(lin(0, 1, 12), lin(-.12, .16, 12))]; put('fix', tube(h, [(math.cos(a) * .011, math.sin(a) * .008) for a in lin(0, 5.8, 14)]), 'genm', ALU)
    put('fix', lathe([(.001, .004), (.052, .003), (.058, .006), (.062, .003), (.064, -.004)], 0, 48), 'gen', GREY, xf=Matrix.Translation(V3(door(.38, .72))) @ Matrix.Rotation(0 if sx < 0 else math.pi, 4, 'Z'))
    # A pillar into roof rail, trimmed in suede
    pil = [V3((sx * .705, .74, .875)), V3((sx * .672, .60, .955)), V3((sx * .628, .42, 1.055)), V3((sx * .580, .25, 1.142)), V3((sx * .545, .10, 1.196)), V3((sx * .528, -.10, 1.226)), V3((sx * .522, -.40, 1.225)), V3((sx * .530, -.75, 1.175)), V3((sx * .565, -1.05, 1.04))]; fxs = [spline([(i, p[k]) for i, p in enumerate(pil)]) for k in range(3)]; path = [V3([q(t) for q in fxs]) for t in lin(0, 8, 60)]; put('fix', tube([(p, V3((-sx * .8, -.2, -.5))) for p in path], [(math.cos(a) * .030, math.sin(a) * .017) for a in lin(0, 2 * math.pi * 17 / 18, 18)]), 'suede', SOFT, 60)
    put('fix', tube([(p + V3((sx * .026, .006, .006)), V3((-sx, 0, -.3))) for p in path], [(-.012, -.004), (.012, -.004), (.012, .005), (-.012, .005)]), 'plastic')
    b = [V3((sx * .715, -.62, .93)), V3((sx * .640, -.64, 1.08)), V3((sx * .535, -.66, 1.20))]; put('fix', tube([(p, V3((-sx, .2, 0))) for p in b], [(math.cos(a) * .075, math.sin(a) * .018) for a in lin(0, 2 * math.pi * 15 / 16, 16)]), 'suede', SOFT, 60)
    put('fix', prism(rrect(sx * .27, .045, .30, .085, .02), 'z', .006, .018, .005), 'suede', SOFT, xf=Matrix.Translation((0, .0, 1.196)) @ Matrix.Rotation(math.radians(-7), 4, 'X'))
def roof(x, t): y = .150 - 1.15 * t; e = x / .54; return (x, y - .03 * e * e * (1 - t), 1.219 + .034 * math.sin(math.pi * min(1, .12 + t * .95)) - .022 * e * e - .10 * max(0, t - .72))
put('fix', grid(roof, lin(-.545, .545, 24), lin(0, 1, 24), .01), 'suede', SOFT, 60); put('fix', tube([V3((x, .158 - .03 * (x / .54) ** 2, 1.212 - .022 * (x / .54) ** 2)) for x in lin(-.55, .55, 30)], [(math.cos(a) * .020, math.sin(a) * .013) for a in lin(0, 2 * math.pi * 13 / 14, 14)]), 'suede', SOFT, 60)
put('fix', prism(rrect(0, .02, .17, .13, .03), 'z', 1.202, 1.228, .006), 'gen', GREY)
for sx in (-1, 1): put('fix', C.cyl(sx * .045, 0, 0, .016, 'y', 0, .003, 28), 'gen', (.6, .6, .58, .3), xf=Matrix.Translation((0, .03, 1.2005)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'))
# rear bulkhead and shelf, floor
put('fix', grid(lambda x, t: (x, -.86 - .12 * t, .30 + .62 * t), lin(-.72, .72, 12), lin(0, 1, 8)), 'suede', SOFT); put('fix', grid(lambda x, t: (x, -.98 - .5 * t, .92 + .06 * t), lin(-.68, .68, 12), lin(0, 1, 6)), 'suede', SOFT); put('fix', grid(lambda x, t: (x, .60 - 1.5 * t, .30 + .10 * max(0, .25 - t) * 4), lin(-.74, .74, 10), lin(0, 1, 14)), 'cloth', (.012, .012, .013, .95))
for x, w in ((DX - .07, .045), (DX + .03, .06)): put('fix', prism(rrect(x, 0, w, .075, .008), 'y', 0, .008, .002), 'genm', ALU, xf=Matrix.Translation((0, .50, .42)) @ Matrix.Rotation(math.radians(28), 4, 'X'))
# the mirror
put('fix', K.fuse([K.capsule((-.095, .205, 1.112), (.095, .205, 1.112), .034, .034)], .004, 6, .5, 1500), 'gloss', BLK, xf=Matrix.Translation((0, .222, 1.112)) @ Matrix.Rotation(math.radians(-13), 4, 'Z') @ Matrix.Diagonal((1.0, .55, .9, 1)) @ Matrix.Translation((0, -.205, -1.112)))
MA = Matrix.Translation((0, .1835, 1.112)) @ Matrix.Rotation(math.radians(-13), 4, 'Z') @ Matrix.Rotation(math.radians(4), 4, 'X'); put('fix', prism(rrect(0, 0, .236, .055, .024, 8), 'y', -.0025, .004), 'mirror', uv=(tuple(MA @ V3((0, 0, 0))), tuple((MA.to_3x3() @ V3((1, 0, 0)))), tuple((MA.to_3x3() @ V3((0, 0, 1)))), .236, .055), xf=MA); put('fix', prism(rrect(0, 0, .244, .063, .027, 8), 'y', -.0015, .02, .003), 'gloss', BLK, xf=MA)
put('fix', tube([V3((0, .215, 1.13)), V3((0, .215, 1.17)), V3((0, .19, 1.20))], [(math.cos(a) * .012, math.sin(a) * .010) for a in lin(0, 5.8, 14)]), 'plastic')
for sx in (-1, 1): # door mirrors: a shell on a foot, the glass turned to the driver
    MB = Matrix.Translation((sx * .905, .47, .945)) @ Matrix.Rotation(math.radians(16 if sx < 0 else 30), 4, 'Z') @ Matrix.Rotation(math.radians(2), 4, 'X'); put('fix', K.fuse([K.capsule((-.055, .035, 0), (.055, .035, 0), .056, .056), K.capsule((-.050, .060, 0), (.050, .060, 0), .040, .040)], .005, 7, .5, 2200), 'gloss', BLK, xf=MB); put('fix', prism(rrect(0, 0, .176, .108, .040, 8), 'y', -.026, .010, .003), 'gloss', BLK, xf=MB)
    put('fix', prism(rrect(0, 0, .160, .092, .033, 8), 'y', -.0275, -.024), 'mirror', uv=(tuple(MB @ V3((sx * -.11, 0, 0))), tuple(MB.to_3x3() @ V3((1, 0, 0))), tuple(MB.to_3x3() @ V3((0, 0, 1))), .40, .125), xf=MB); put('fix', tube([V3((sx * .86, .52, .895)), V3((sx * .80, .56, .885)), V3((sx * .735, .60, .88))], [(math.cos(a) * .030, math.sin(a) * .014) for a in lin(0, 5.8, 14)]), 'gloss', BLK)
# seats: hugging shells
def seat(cx):
    c = K.capsule; L = []
    for i in range(5): x = cx - .12 + i * .06; L.append(c((x, .02, .485), (x, -.36, .455), .062, .062))
    for sx in (-1, 1): L += [c((cx + sx * .205, .03, .515), (cx + sx * .215, -.36, .515), .052, .058), c((cx + sx * .195, -.40, .56), (cx + sx * .185, -.565, .90), .052, .040)]
    for i in range(5): x = cx - .11 + i * .055; L.append(c((x, -.43, .52), (x, -.60, .93), .055, .050))
    L += [c((cx - .075, -.635, 1.02), (cx + .075, -.635, 1.02), .062, .062), c((cx - .06, -.625, 1.07), (cx + .06, -.625, 1.07), .045, .045), c((cx - .05, -.61, .95), (cx + .05, -.61, .95), .05, .05)]
    put('seats', K.fuse(L, .0085, 6, .5, 9000), 'leather', SOFT); seam('seats', [V3((cx - .155, -.40 + .0, .555)) + V3((0, -.165 * t - .004, .36 * t)) + V3((0, .052, 0)) for t in lin(.05, .95, 30)], V3((0, 1, .3)), False)
seat(DX); seat(-DX)

# ---------------------------------------------------------------- the wheel, its middle at the origin, facing -Y (to the driver)
R = .181
rim = [(V3((math.cos(a) * R * (1 if math.sin(a) > -.78 else 1), 0, max(math.sin(a) * R, -R * .90 - .004 * math.cos(a) ** 2) if math.sin(a) < -.86 else math.sin(a) * R)), V3((0, -1, 0))) for a in lin(0, 2 * math.pi * 143 / 144, 144)]
put('wheel', tube(rim, [(math.cos(b) * .0158, math.sin(b) * .0178) for b in lin(0, 2 * math.pi * 21 / 22, 22)], closed=True), 'suede', SOFT, 70)
seam('wheel', [V3((math.cos(a) * (R - .0158), -.0015, math.sin(a) * (R - .0158))) for a in lin(-.7, math.pi + .7, 220)], V3((0, -1, 0)), False)
put('wheel', tube([(V3((math.cos(a) * R, 0, math.sin(a) * R)), V3((0, -1, 0))) for a in lin(math.pi / 2 - .045, math.pi / 2 + .045, 7)], [(math.cos(b) * .0166, math.sin(b) * .0186) for b in lin(0, 2 * math.pi * 21 / 22, 22)]), 'gen', (.62, .20, .02, .6), 70)   # the mark at twelve
def spoke(a, w0, w1): 
    d = V3((math.cos(a), 0, math.sin(a))); s = V3((-math.sin(a), 0, math.cos(a))); P = [(d * r + V3((0, .012 * math.sin((r - .05) / (R - .06) * math.pi) + .008, 0)), V3((0, -1, 0))) for r in lin(.050, R - .006, 9)]; o = tube(P, [(-1, -.35), (1, -.35), (1, .1), (.8, .35), (-.8, .35), (-1, .1)])
    me = o.data
    for i, v in enumerate(me.vertices): k = i // 6; r = lin(.050, R - .006, 9)[k]; w = w0 + (w1 - w0) * k / 8; b = P[k][0]; q = v.co - b; v.co = b + s * q.dot(s) * w / 2 + V3((0, q.y * .010, 0))
    return o
for a, w0, w1 in ((math.radians(-8), .040, .030), (math.radians(188), .040, .030)): put('wheel', spoke(a, w0, w1), 'genm', (.16, .16, .165, .35), 40)
for sx in (-1, 1): put('wheel', spoke(math.radians(-90 + sx * 9), .020, .015), 'genm', (.16, .16, .165, .35), 40)
hubp = [(x * 1.0, z) for x, z in C.ellipse(0, -.004, .062, .052, 48, 2.8)]
put('wheel', prism(hubp, 'y', -.030, .03, .012, 4), 'leather', SOFT, 50); seam('wheel', [V3((x * .80, -.0304, z * .80)) for x, z in hubp + hubp[:1]], V3((0, -1, 0)), False)
put('wheel', lathe([(.001, .0), (.0135, .0), (.0150, -.0015), (.0155, -.005)], 0, 40), 'genm', ALU, xf=Matrix.Translation((0, -.0315, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'))
cu = bpy.data.curves.new('t', 'FONT'); cu.body = 'T4'; cu.size = .0135; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .0003; cu.font = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/Futura.ttc'); ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg); bpy.data.objects.remove(ob); put('wheel', bpy.data.objects.new('t', me), 'gen', (.45, .03, .015, .4), xf=Matrix.Translation((0, -.0322, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X')) if False else None
for sx in (-1, 1):
    for i, (x, z) in enumerate(((.098, .010), (.098, -.012), (.122, -.001))): put('wheel', prism(rrect(sx * x, z - .012, .017, .014, .004), 'y', -.012, .002, .0015), 'gen', GREY)
    put('wheel', lathe([(.001, 0), (.009, 0), (.0105, .002), (.0105, .012)], 0, 24), 'genm', ALU, xf=Matrix.Translation((sx * .078, -.016, .022)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    put('wheel', prism([(sx * .070, .012), (sx * .128, .034), (sx * .140, .070), (sx * .118, .078), (sx * .074, .046)], 'y', .034, .0375, .001), 'carbon', BLK)   # paddles
put('fix', K.fuse([K.capsule((DX, .30, .775), (DX, .42, .745), .055, .062)], .006, 6, .5, 1600), 'plastic')
for sx, dz in ((-1, .010), (1, .010)): put('fix', tube([V3((DX + sx * .05, .315, .79)), V3((DX + sx * .13, .30, .795 + dz)), V3((DX + sx * .185, .290, .80 + dz))], [(math.cos(a) * .008, math.sin(a) * .0055) for a in lin(0, 5.8, 12)]), 'plastic')

# ---------------------------------------------------------------- hands: the left one at nine o'clock; rim runs along Z, driver at -Y, wheel's middle at +X
c = []; cap = lambda *q: c.append(K.capsule(*q)); r0 = .0166
c.append(K.ball(1, (-.036, -.012, -.004), 26, (.0175, .033, .043)))
for z, r, l in ((.031, .0098, 1), (.0105, .0104, 1.06), (-.0105, .0101, 1.0), (-.030, .0090, .86)):
    k = [(-.040, .012, z), (-.022, .0345 * l, z + .001), (.010, .0350 * l, z + .002), (.0285, .014, z + .002), (.0275, -.003, z + .001)]
    cap(k[0], k[1], r * 1.12, r * 1.04); cap(k[1], k[2], r * 1.04, r); cap(k[2], k[3], r, r * .93); cap(k[3], k[4], r * .93, r * .84)
cap((-.030, -.032, -.010), (-.010, -.0335, .022), .0145, .0118); cap((-.010, -.0335, .022), (.008, -.0290, .046), .0116, .0098)
cap((-.040, -.026, -.020), (-.050, -.066, -.050), .026, .0275)
put('hand', K.fuse(c, .0016, 10, .5, 11000), 'glove', (.028, .028, .030, .7), 180)
for z in (.031, .0105, -.0105, -.030): put('hand', K.ball(1, (-.0525, .006, z), 16, (.0045, .0088, .0080)), 'gen', (.05, .05, .052, .45), 180)
for a, b in (((-.0555, -.020, .028), (-.0545, -.030, -.024)),): seam('hand', [V3(a).lerp(V3(b), t) for t in lin(0, 1, 14)], V3((-1, 0, 0)), True, (.45, .14, .03, .6))
W0, W1 = V3((-.0475, -.056, -.043)), V3((-.054, -.082, -.062)); d = (W1 - W0).normalized(); cuff = lathe([(.0295, -.014), (.0318, -.012), (.0325, .0), (.0318, .012), (.0290, .014)], 0, 32); put('hand', cuff, 'gen', (.42, .13, .02, .6), 180, xf=Matrix.Translation((W0 + W1) / 2) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4())
# a sleeve one metre... scaled by the game: along +Z from the wrist (0) to the elbow (1)
def sleeve(a, t):
    r = .030 + .018 * t ** .8; q = V3((math.cos(a) * r, math.sin(a) * r, t * .30)); w = noise.noise(q * 17) * .006 + math.sin(t * 30 + 2.2 * math.sin(a + t * 3) + 3 * noise.noise(q * 9)) * .0026 * (1 - .4 * t); return (math.cos(a) * (r + w), math.sin(a) * (r + w), t)
put('arm', grid(sleeve, lin(0, 2 * math.pi, 41), lin(0, 1, 60)), 'cloth', (.035, .037, .042, .9), 180)
# ---------------------------------------------------------------- wipers: pivot at the origin, blade up +Y, glass normal +Z
put('wiper', prism([(-.007, 0), (.007, 0), (.004, .30), (-.004, .30)], 'z', .010, .017, .002), 'plastic'); put('wiper', prism([(-.0035, .05), (.0035, .05), (.0035, .60), (-.0035, .60)], 'z', .004, .013, .001), 'plastic'); put('wiper', prism([(-.0012, .05), (.0012, .05), (.0012, .60), (-.0012, .60)], 'z', -.001, .005), 'rubber'); put('wiper', C.cyl(0, 0, 0, .014, 'y', -.0, .016, 24), 'plastic', xf=Matrix.Rotation(math.pi / 2, 4, 'X'))
# ---------------------------------------------------------------- the driver, as other people see them
c = [K.capsule((DX, -.40, .55), (DX, -.47, .82), .135, .150), K.capsule((DX - .14, -.46, .86), (DX + .14, -.46, .86), .070, .070), K.capsule((DX, -.46, .90), (DX, -.44, .98), .055, .052)]
for sx in (-1, 1): c += [K.capsule((DX + sx * .19, -.45, .84), (DX + sx * .235, -.24, .66), .052, .045), K.capsule((DX + sx * .235, -.24, .66), (DX + sx * .185, .10, .79), .042, .032), K.capsule((DX + sx * .08, -.36, .55), (DX + sx * .12, .10, .60), .080, .065)]
put('driver', K.fuse(c, .010, 6, .5, 5000), 'cloth', (.035, .037, .042, .9), 180); put('driver', K.ball(1, (DX, -.42, 1.09), 40, (.125, .150, .135)), 'gen', (.55, .55, .53, .25), 180); put('driver', K.ball(1, (DX, -.395, 1.092), 36, (.108, .142, .060)), 'gloss', BLK, 180)

# ------------------------------------------------------------------ out
J = {'parts': {}}; buf = bytearray(); cab = np.concatenate([q[0] for k in ('fix', 'seats') for q in PARTS[k]]); T = tree_of(cab)
for k, L in PARTS.items():
    A = [np.concatenate([q[i] for q in L]) for i in range(5)]; tr = T if k in ('fix', 'seats', 'driver') else tree_of(A[0]); v, ix, nv, ni = pack(A, tr, None, .30 if k in ('fix', 'seats', 'driver') else .06); J['parts'][k] = dict(off=len(buf), v=nv, i=ni); buf += v + ix; print('PART', k, nv, ni // 3)
J['dials'] = dict(c=[-GC.x, GC.z, GC.y], w=.44, h=.165); J['wheel'] = [-DX, .795, .262]; J['eye'] = [-DX, 1.092, -.40]
open(f'{OUT}/cockpit.binz', 'wb').write(gzip.compress(bytes(buf), 9)); json.dump(J, open(f'{OUT}/cockpit.json', 'w')); print('BYTES', len(buf), os.path.getsize(f'{OUT}/cockpit.binz'))
if VIEW:
    sc = bpy.context.scene; cols = dict(leather=(.03, .03, .032), suede=(.045, .045, .048), stitch=(.5, .16, .04), carbon=(.03, .03, .035), gauge=(.7, .7, .7), screen=(.1, .3, .4), mirror=(.5, .7, .8), glove=(.05, .05, .055), cloth=(.06, .06, .07), chrome=(.8, .8, .8), genm=(.4, .4, .4), gloss=(.01, .01, .01))
    ms = []
    for n in MATS: m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cols.get(n, (.05, .05, .05)), 1); b.inputs['Roughness'].default_value = .45; ms.append(m)
    def show(k, mx):
        A = [np.concatenate([q[i] for q in PARTS[k]]) for i in range(3)]; n = len(A[0]); me = bpy.data.meshes.new(k); me.from_pydata(A[0].reshape(-1, 3).tolist(), [], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(n)]); [me.materials.append(m) for m in ms]; me.polygons.foreach_set('material_index', A[2]); me.normals_split_custom_set(A[1].reshape(-1, 3).tolist()); o = bpy.data.objects.new(k, me); o.matrix_world = mx; sc.collection.objects.link(o)
    WM = Matrix.Translation((DX, .262, .795)) @ Matrix.Rotation(math.radians(-21), 4, 'X'); show('fix', Matrix()); show('seats', Matrix()); show('wheel', WM); show('hand', WM @ Matrix.Translation((-R, 0, .02))); show('hand', WM @ Matrix.Diagonal((-1, 1, 1, 1)) @ Matrix.Translation((-R, 0, .02)))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.7, .8, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 2.2; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .02; cam.data.sensor_width = 36; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; sc.render.resolution_x, sc.render.resolution_y = 1200, 700
    for i, (e, t, l) in enumerate([((DX, -.34, 1.075), (DX + .06, .6, .93), 17), ((DX + .05, -.30, 1.05), (DX, .4, .84), 32), ((-.25, -.75, 1.12), (.15, .5, .72), 18)]): cam.data.lens = l; cam.location = e; cam.rotation_euler = (V3(t) - V3(e)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{VIEW}_{i}.png'; bpy.ops.render.render(write_still=True)
