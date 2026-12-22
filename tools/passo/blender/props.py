"""What stands beside Passo Nero's roads, modelled in Blender: guardrail, signs (their faces drawn here too), chalets, chapel,
lamps, parapet, fence, start gantry.   blender -b -P tools/passo/blender/props.py
Writes public/passo/props.binz / props.json and signs.webp.
Vertex, 20 bytes: position i16 x3 (mm) + pad, normal i8 x3 + AO, colour u8 x3 (sRGB) + kind, uv u16 x2.
kind: 0 matte, 1 galvanised, 2 reflector, 3 sign face, 4 window, 5 lamp, 6 stone, 7 timber, 8 roof slates."""
import sys, os, math, random, struct, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import forest as F
from forest import Mesh, shoot, save, srgb
OUT = os.path.join(F.ROOT, 'public', 'passo'); r = random.Random(3)

class P:
    """a prop: boxes, tubes, prisms, each with a colour and a kind; bevelled where a hand would find an edge"""
    def __init__(self): self.f = []
    def face(self, pts, col, kind, uv=None, n=None): self.f.append(([Vector(p) for p in pts], col, kind, uv, n))
    def solid(self, bm, col, kind, bevel=0.0, smooth=False):
        if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.6], offset=bevel, segments=1, affect='EDGES', profile=0.5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
        for f in bm.faces: self.f.append(([v.co.copy() for v in f.verts], col, kind, None, [v.normal.copy() for v in f.verts] if smooth else None))
        bm.free()
    def prism(self, poly, axis, a, b, col, kind=0, bevel=0.0):
        q = {'x': lambda u, v, t: (t, u, v), 'y': lambda u, v, t: (u, t, v), 'z': lambda u, v, t: (u, v, t)}[axis]; bm = bmesh.new(); n = len(poly); A = [bm.verts.new(q(u, v, a)) for u, v in poly]; B = [bm.verts.new(q(u, v, b)) for u, v in poly]
        bm.faces.new(A); bm.faces.new(B[::-1]); [bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n])) for i in range(n)]; self.solid(bm, col, kind, bevel)
    def box(self, c, s, col, kind=0, bevel=0.0): x, y, z = c; a, b, h = (k / 2 for k in s); self.prism([(x - a, y - b), (x + a, y - b), (x + a, y + b), (x - a, y + b)], 'z', z - h, z + h, col, kind, bevel)
    def tube(self, a, b, ra, rb, col, kind=0, seg=10):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); R = [[(p + (u * math.cos(t) + w * math.sin(t)) * k, u * math.cos(t) + w * math.sin(t)) for t in (2 * math.pi * i / seg for i in range(seg))] for p, k in ((a, ra), (b, rb))]
        for i in range(seg): j = (i + 1) % seg; self.f.append(([R[0][i][0], R[0][j][0], R[1][j][0], R[1][i][0]], col, kind, None, [R[0][i][1], R[0][j][1], R[1][j][1], R[1][i][1]]))
        self.f.append(([q[0] for q in R[1]], col, kind, None, None)); self.f.append(([q[0] for q in R[0]][::-1], col, kind, None, None))
    def panel(self, c, w, h, cell, back=(0.35, 0.36, 0.37), yaw=0.0, shape=None):
        """a sign face toward -Y (the driver coming along +Y), its picture from the sheet; and a metal back"""
        x, y, z = c; o = shape or [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]; pts = [Vector((x + u * w, y, z + v * h)) for u, v in o]; U = [((cell[0] + (u + .5) * cell[2]), (cell[1] + (.5 - v) * cell[3])) for u, v in o]
        self.face(pts, (1, 1, 1), 3, U); self.face([p + Vector((0, 0.012, 0)) for p in pts][::-1], back, 1)
        for i in range(len(pts)): a, b = pts[i], pts[(i + 1) % len(pts)]; self.face([b, a, a + Vector((0, .012, 0)), b + Vector((0, .012, 0))], back, 1)

def circle(n=28, k=.5): return [(math.cos(2 * math.pi * i / n) * k, math.sin(2 * math.pi * i / n) * k) for i in range(n)]
TRI = [(-.5, -.433), (.5, -.433), (0, .433)]
GALV = (0.44, 0.45, 0.46); WOOD = (0.17, 0.105, 0.065); WOOD2 = (0.24, 0.155, 0.095); PLASTER = (0.62, 0.58, 0.50); STONE = (0.27, 0.26, 0.245); SLATE = (0.115, 0.115, 0.12)

# ---- the sheet of sign faces: 4 x 4 cells
CELL = {k: (i % 4 / 4, i // 4 / 4, .25, .25) for i, k in enumerate(('chevR', 'chevL', 'curve', 'slip', 'v90', 'v50', 'deer', 'km', 'town', 'pass', 'lake', 'banner', 'finish', 'arrow', 'stop', 'plateA'))}
def signs():
    m = Mesh(); obs = []
    def at(k): u, v, w, h = CELL[k]; return u * 4, 4 - (v + h) * 4
    def poly(k, pts, col, z): x, y = at(k); m.add([(x + a, y + b, z) for a, b in pts], [tuple(range(len(pts)))], col)
    def text(k, t, size, cx, cy, col, z=.03, font='Arial Bold.ttf', sx=1.0):
        c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.font = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/' + font, check_existing=True); o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); bpy.data.objects.remove(o); x, y = at(k)
        m.add([(x + cx + v.co.x * sx, y + cy + v.co.y, z) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], col)
    sq = [(0, 0), (1, 0), (1, 1), (0, 1)]; K = (0.012, 0.012, 0.013); Y = (0.86, 0.46, 0.012); Wt = (0.78, 0.78, 0.76); Rd = (0.52, 0.018, 0.016); Bl = (0.012, 0.075, 0.30); Br = (0.20, 0.09, 0.035)
    for k, s in (('chevR', 1), ('chevL', -1)):
        poly(k, sq, Y, 0); poly(k, [(.035, .035), (.965, .035), (.965, .965), (.035, .965)], K, .01); c = [(.20, .12), (.46, .12), (.80, .5), (.46, .88), (.20, .88), (.54, .5)]; poly(k, [(a if s > 0 else 1 - a, b) for a, b in c][::s], Y, .02)
    for k in ('curve', 'slip', 'deer'):
        t = lambda q: [(.5 + a * q, .5 + b * q - (1 - q) * .0) for a, b in TRI]; poly(k, sq, Rd, 0); poly(k, [(.5 + a * .70, .452 + b * .70) for a, b in TRI], Wt, .01)
    x0 = .47; poly('curve', [(.44, .22), (.52, .22), (.52, .38), (.60, .47), (.60, .52), (.67, .52), (.56, .64), (.45, .52), (.52, .52), (.52, .49), (.44, .41)], K, .02)
    for dx in (0, .13): poly('slip', [(.38 + dx, .20), (.42 + dx, .20), (.46 + dx, .28), (.40 + dx, .33), (.44 + dx, .40), (.40 + dx, .40), (.355 + dx, .33), (.415 + dx, .28)], K, .02)
    poly('slip', [(.40, .43), (.60, .43), (.60, .50), (.56, .51), (.54, .56), (.46, .56), (.44, .51), (.40, .50)], K, .02)
    poly('deer', [(.36, .36), (.44, .42), (.55, .42), (.60, .50), (.655, .50), (.63, .55), (.59, .555), (.54, .50), (.42, .49), (.36, .44), (.335, .30), (.36, .30)], K, .02); poly('deer', [(.41, .43), (.44, .43), (.40, .27), (.375, .27)], K, .02); poly('deer', [(.53, .43), (.56, .44), (.62, .30), (.595, .29)], K, .02)
    for k, t in (('v90', '90'), ('v50', '50')): poly(k, sq, Rd, 0); poly(k, [(.5 + a * .80, .5 + b * .80) for a, b in circle(40)], Wt, .01); text(k, t, .50, .5, .5, K, sx=.92)
    poly('km', sq, Wt, 0); text('km', 'SS 48', .26, .5, .76, Bl, font='Arial Bold.ttf'); text('km', '7', .55, .5, .33, K)
    for k, a, b, c in (('town', 'Valdombra', 'comune di Passo Nero', Wt), ('pass', 'PASSO NERO', 'm 1874', Br), ('lake', 'Lago Nero', '2 km', Br)):
        poly(k, sq, c, 0); f = K if c is Wt else Wt; poly(k, [(.03, .30), (.97, .30), (.97, .70), (.03, .70)], c, .005); text(k, a, .17 if k != 'pass' else .145, .5, .555, f); text(k, b, .085, .5, .39, f)
    poly('banner', sq, (0.015, 0.016, 0.018), 0); poly('banner', [(0, .30), (1, .30), (1, .325), (0, .325)], (0.62, .17, .03), .01); text('banner', 'PASSO NERO', .165, .5, .52, Wt, font='Futura.ttc')
    for i in range(10):
        for j in range(10): poly('finish', [(i / 10, j / 10), (i / 10 + .1, j / 10), (i / 10 + .1, j / 10 + .1), (i / 10, j / 10 + .1)], Wt if (i + j) & 1 else K, 0)
    poly('arrow', sq, Bl, 0); poly('arrow', [(.2, .42), (.55, .42), (.55, .28), (.82, .5), (.55, .72), (.55, .58), (.2, .58)], Wt, .01)
    poly('stop', sq, Rd, 0); text('stop', 'STOP', .32, .5, .5, Wt); poly('plateA', sq, Wt, 0)
    o = m.ob(); p = shoot([o], 1024, 1024, 2, 2, 4, 12, ['col']); save(f'{OUT}/signs.webp', srgb(p['col'][..., :3]), 90); bpy.data.objects.remove(o)

def sub(k, y0=0.0, y1=1.0): u, v, w, h = CELL[k]; return (u + .004, v + h * (1 - y1) + .002, w - .008, h * (y1 - y0) - .004)

# ---- the things
def rail(L=4.0):
    p = P(); w = [(0.0, 0.0), (-.018, .018), (-.018, .05), (-.078, .085), (-.083, .105), (-.078, .125), (-.020, .155), (-.020, .165), (-.078, .195), (-.083, .215), (-.078, .235), (-.018, .27), (-.018, .302), (0.0, .32)]
    nr = [Vector((b[1] - a[1], 0, -(b[0] - a[0]))).normalized() * -1 for a, b in zip(w, w[1:])]
    for i, (a, b) in enumerate(zip(w, w[1:])):
        na = (nr[max(0, i - 1)] + nr[i]).normalized(); nb = (nr[i] + nr[min(len(nr) - 1, i + 1)]).normalized(); z = .48
        p.face([(a[0], 0, a[1] + z), (a[0], L, a[1] + z), (b[0], L, b[1] + z), (b[0], 0, b[1] + z)][::-1], GALV, 1, None, [na, na, nb, nb]); p.face([(a[0] + .004, 0, a[1] + z), (a[0] + .004, L, a[1] + z), (b[0] + .004, L, b[1] + z), (b[0] + .004, 0, b[1] + z)], GALV, 1)
    for y in (0.0, 2.0): p.prism([(.13, y - .05), (.19, y - .05), (.19, y - .042), (.138, y - .042), (.138, y + .042), (.19, y + .042), (.19, y + .05), (.13, y + .05)], 'z', -0.6, .76, GALV, 1); p.box((.065, y, .64), (.13, .08, .16), GALV, 1)
    p.prism([(-.09, .665), (-.05, .665), (-.05, .60), (-.09, .60)], 'y', 1.0, 1.012, (0.7, .06, .03), 2); return p

def post(p, x, z, h=0.03): p.tube((x, .05, -.4), (x, .05, z), h, h, GALV, 1, 10)
def chevron(k):
    p = P(); p.panel((0, 0, 1.35), .9, .9, sub(k)); [post(p, x, 1.72) for x in (-.28, .28)]; return p
def warn(k, v):
    p = P(); p.panel((0, 0, 2.35), .95, .95, CELL[k], shape=TRI); p.panel((0, 0, 1.62), .62, .62, CELL[v], shape=circle()); post(p, 0, 2.7); return p
def board(k, w=1.9, h=.75): p = P(); p.panel((0, 0, 2.1), w, h, sub(k, .30, .70)); [post(p, x, 2.45, .04) for x in (-.6, .6)]; return p
def marker():
    p = P(); p.prism([(-.06, -.05), (.06, -.05), (.05, .05), (-.05, .05)], 'z', -.3, .98, (.72, .72, .70), 0, .01); p.box((0, 0, .80), (.128, .112, .22), (.015, .015, .016)); p.box((0, -.054, .80), (.05, .01, .14), (.75, .06, .03), 2); return p
def kmstone(): p = P(); p.prism([(-.17, 0), (.17, 0), (.17, .55), (.12, .68), (0, .73), (-.12, .68), (-.17, .55)], 'y', -.09, .09, (.6, .59, .55), 6, .02); p.panel((0, -.1, .42), .26, .34, sub('km')); return p
def fence(L=4.0):
    p = P()
    for y in (0.0, 2.0): p.tube((0, y, -.4), (r.uniform(-.03, .03), y, 1.08), .062, .055, tuple(c * r.uniform(.8, 1.2) for c in WOOD2), 7, 8)
    for z in (.42, .85): p.tube((.07, -.06, z + r.uniform(-.03, .03)), (.07, L + .06, z + r.uniform(-.03, .03)), .05, .043, tuple(c * r.uniform(.8, 1.2) for c in WOOD2), 7, 7)
    return p
def parapet(L=4.0):
    p = P(); p.box((.25, L / 2, .1), (.46, L, 1.5), STONE, 6, .02); p.box((.25, L / 2, .90), (.58, L + .01, .12), tuple(c * 1.15 for c in STONE), 6, .025); return p
def lamp():
    p = P(); p.tube((0, 0, -.4), (0, 0, 6.2), .085, .05, (.10, .11, .11), 0, 12); q = Vector((0, 0, 6.2))
    for i in range(6): a = i / 5 * 1.4; e = Vector((-1.5 * math.sin(a) * .98, 0, 6.2 + .55 * (1 - math.cos(a)) * .9)); p.tube(q, e, .042, .038, (.10, .11, .11), 0, 8); q = e
    p.box((q.x - .22, 0, q.z + .01), (.62, .24, .09), (.12, .13, .13), 0, .02); p.box((q.x - .24, 0, q.z - .042), (.44, .17, .02), (1, .78, .48), 5); return p
def gantry(k='banner', W=13.6):
    p = P(); D = (.05, .052, .056)
    for x in (-W / 2, W / 2):
        for dx in (-.16, .16):
            for dy in (-.16, .16): p.tube((x + dx, dy, -.4), (x + dx, dy, 6.4), .026, .026, D, 1, 7)
        for i in range(12): z = i * .53; p.tube((x - .16, -.16, z), (x + .16, -.16, z + .53), .014, .014, D, 1, 5); p.tube((x + .16, .16, z), (x - .16, .16, z + .53), .014, .014, D, 1, 5); p.tube((x - .16, .16, z), (x - .16, -.16, z + .53), .014, .014, D, 1, 5)
        p.box((x, 0, .15), (.9, .9, .5), (.24, .24, .235), 6, .03)
    p.box((0, 0, 5.75), (W + .4, .30, 1.2), (.02, .021, .023), 0, .02)
    for sg in (-1, 1):
        n = 3; w = W / n
        for i in range(n):
            c = sub(k if i % 2 == 0 or k == 'finish' else k, .28, .70); x = -W / 2 + w * (i + .5); o = [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]; pts = [Vector((x * -sg * -1 if False else x + u * w * (1 if sg < 0 else -1), sg * .155, 5.75 + v * 1.1)) for u, v in o]; p.face(pts, (1, 1, 1), 3, [(c[0] + (u + .5) * c[2], c[1] + (.5 - v) * c[3]) for u, v in o])
    return p

def chalet(W, D, st, seed, plaster=PLASTER):
    """stone foot, plastered ground floor, dark timber above, a wide low roof, a carved balcony, shutters and lit windows"""
    q = random.Random(seed); p = P(); h0, h1 = 2.9, 2.7 * st; H = h0 + h1; ov = 1.15; rise = W * .24
    p.box((0, 0, -.6), (W + .12, D + .12, 2.6), STONE, 6, .03); p.box((0, 0, h0 / 2 + .35), (W, D, h0 - .3), plaster, 0, .03)
    for i in range(int(h1 / .24)): z = h0 + .2 + i * .24; p.box((0, 0, z + .115), (W + .08 + .02 * (i & 1), D + .08 + .02 * (i & 1), .225), tuple(c * q.uniform(.82, 1.14) for c in WOOD), 7, .012)
    # gables, planked
    for sy in (-1, 1):
        n = int(W / .3)
        for i in range(n): x = -W / 2 + W * (i + .5) / n; t = rise * (1 - abs(x) / (W / 2 + .4)); p.box((x, sy * (D / 2 - .02), H + .2 + t / 2), (W / n * .97, .1, t + .25), tuple(c * q.uniform(.8, 1.1) for c in WOOD), 7)
    # the roof: two slabs, rafters under the eaves, stones, a chimney
    ang = math.atan2(rise, W / 2); Ls = (W / 2 + ov) / math.cos(ang)
    for sx in (-1, 1):
        a = Vector((0, 0, H + .2 + rise + .12)); b = a + Vector((sx * math.cos(ang), 0, -math.sin(ang))) * Ls; up = Vector((sx * math.sin(ang), 0, math.cos(ang))) * .16; y0, y1 = -D / 2 - ov, D / 2 + ov
        c8 = [a + Vector((0, y0, 0)), b + Vector((0, y0, 0)), b + Vector((0, y1, 0)), a + Vector((0, y1, 0))]; t8 = [c + up for c in c8]; uv = [(0, 0), (Ls / 4, 0), (Ls / 4, (y1 - y0) / 4), (0, (y1 - y0) / 4)]
        p.face(t8 if sx > 0 else t8[::-1], SLATE, 8, uv if sx > 0 else uv[::-1]); p.face(c8[::-1] if sx > 0 else c8, WOOD, 7)
        for i in range(4): j = (i + 1) % 4; f = [c8[i], c8[j], t8[j], t8[i]]; p.face(f if sx > 0 else f[::-1], WOOD, 7)
        for i in range(int(D / 1.1) + 2): y = -D / 2 - ov * .8 + i * (D + ov * 1.6) / (int(D / 1.1) + 1); m = a - up * .55; e = b - up * .55; p.tube(m + Vector((0, y, 0)), e + Vector((0, y, 0)), .07, .07, WOOD, 7, 5)
    p.box((W * .22, D * .15, H + rise + .7), (.7, .7, 1.7), plaster, 0, .02); p.box((W * .22, D * .15, H + rise + 1.62), (.9, .9, .12), STONE, 6, .02)
    def window(x, z, sy, w=.95, h=1.15, axis='y', off=0):
        T = (lambda a, b, c: Vector((a, b, c))) if axis == 'y' else (lambda a, b, c: Vector((b, a, c))); d = (D if axis == 'y' else W) / 2 + off; lit = q.random() < .5
        def bx(cx, cz, sx2, sz, dep, col, kind=0): c = T(cx, sy * (d + dep / 2), cz); s = T(sx2, dep, sz); p.box(c, (abs(s.x), abs(s.y), abs(s.z)), col, kind)
        bx(x, z, w + .2, h + .2, .05, (.60, .56, .48)); bx(x, z, w, h, .065, (1.0, .62, .28) if lit else (.03, .035, .04), 5 if lit else 4)
        for u in (-w / 2, 0, w / 2): bx(x + u, z, .055, h, .085, WOOD2, 7)
        for v in (-h / 2, h * .12, h / 2): bx(x, z + v, w, .05, .085, WOOD2, 7)
        for s2 in (-1, 1): bx(x + s2 * (w * .5 + .27), z, .46, h + .1, .07, (.05, .12, .075) if seed & 1 else (.23, .045, .03), 7)
        bx(x, z - h / 2 - .16, w + .3, .2, .24, WOOD, 7); 
        for i in range(9): a = T(x + q.uniform(-w / 2, w / 2), sy * (d + .16 + q.uniform(-.05, .08)), z - h / 2 - .02 + q.uniform(-.03, .1)); p.box(a, (.13, .13, .11), q.choice(((.55, .02, .03), (.6, .10, .12), (.05, .12, .03), (.05, .12, .03))))
    nx = max(2, int(W / 2.9))
    for sy in (-1, 1):
        for i in range(nx): x = -W / 2 + W * (i + .5) / nx; (window(x, 1.95, sy) if not (sy < 0 and i == nx // 2) else (p.box((x, sy * (D / 2 + .03), 1.45), (1.15, .1, 2.2), WOOD2, 7, .02)))
        for f in range(st):
            for i in range(nx): window(-W / 2 + W * (i + .5) / nx, h0 + 1.55 + 2.7 * f, sy, off=.05)
        z = h0 + .35; dp = 1.05; p.box((0, sy * (D / 2 + dp / 2), z), (W + .2, dp, .12), WOOD, 7, .01); p.box((0, sy * (D / 2 + dp), z + 1.0), (W + .2, .1, .1), WOOD2, 7, .01)
        for i in range(int(W / .17)): p.box((-W / 2 + (i + .5) * .17, sy * (D / 2 + dp), z + .52), (.125, .035, .9), tuple(c * q.uniform(.85, 1.15) for c in WOOD2), 7)
    for sx in (-1, 1):
        for i in range(max(1, int(D / 3.4))): y = -D / 2 + D * (i + .5) / max(1, int(D / 3.4)); window(y, 1.95, sx, axis='x'); window(y, h0 + 1.55, sx, axis='x', off=.05)
    return p

def chapel():
    p = P(); W, D, H = 6.4, 10.5, 5.2; p.box((0, 0, H / 2 - .3), (W, D, H + .6), (.66, .63, .56), 0, .03); p.box((0, 0, -.2), (W + .3, D + .3, 1.4), STONE, 6, .03)
    p.prism([(-W / 2 - .4, H - .1), (W / 2 + .4, H - .1), (0, H + 3.6)], 'y', -D / 2 - .35, D / 2 + .35, SLATE, 8); ty = D / 2 + 1.3; p.box((0, ty, 5.5), (3.0, 3.0, 12.4), (.66, .63, .56), 0, .03)
    for s in ((0, -1), (0, 1), (-1, 0), (1, 0)): p.box((s[0] * 1.5, ty + s[1] * 1.5, 10.2), (.9 if s[1] else .08, .08 if s[1] else .9, 1.7), (.02, .02, .02))
    b = [Vector((a * 1.75, ty + c * 1.75, 11.7)) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; t = Vector((0, ty, 19.2))
    for i in range(4): p.face([b[i], b[(i + 1) % 4], t], SLATE, 8, [(0, 0), (.9, 0), (.45, 2)])
    p.tube((0, ty, 19.0), (0, ty, 20.3), .035, .03, (.5, .38, .12), 1, 6); p.tube((-.35, ty, 19.9), (.35, ty, 19.9), .03, .03, (.5, .38, .12), 1, 6)
    for sx in (-1, 1):
        for y in (-3, 0, 3): p.box((sx * (W / 2 + .02), y, 3.1), (.08, .8, 2.0), (.9, .52, .22), 5)
    p.box((0, -D / 2 - .03, 1.5), (1.5, .1, 2.8), WOOD2, 7, .02); return p

def barn():
    q = random.Random(9); p = P(); W, D, H = 6.0, 8.0, 3.3; p.box((0, 0, 0), (W + .1, D + .1, 1.4), STONE, 6, .03)
    for i in range(12): p.box((0, 0, .8 + i * .25), (W + .04 * (i & 1), D + .04 * (i & 1), .24), tuple(c * q.uniform(.8, 1.2) * 1.15 for c in WOOD), 7, .015)
    p.prism([(-W / 2 - .7, 3.55), (W / 2 + .7, 3.55), (W / 2 + .7, 3.7), (0, 5.6), (-W / 2 - .7, 3.7)], 'y', -D / 2 - .6, D / 2 + .6, SLATE, 8); p.box((0, -D / 2 - .05, 1.7), (2.3, .1, 2.2), WOOD2, 7); return p
def logpile():
    q = random.Random(4); p = P()
    for row in range(4):
        for i in range(9 - row): x = (i - (9 - row) / 2) * .42; z = .2 + row * .35; rr = q.uniform(.16, .21); p.tube((-1.6 + q.uniform(-.1, .1), x, z), (1.6 + q.uniform(-.1, .1), x, z), rr, rr * .95, tuple(c * q.uniform(.8, 1.2) for c in (.17, .12, .085)), 7, 9)
    return p
def cone(): p = P(); p.box((0, 0, .02), (.36, .36, .04), (.03, .03, .03)); p.tube((0, 0, .04), (0, 0, .70), .13, .025, (.80, .13, .015), 0, 14); p.tube((0, 0, .30), (0, 0, .42), .0965, .0745, (.75, .75, .75), 2, 14); return p

def pack(p):
    V, T, index = [], [], {}; polys = []; pv = []
    for pts, *_ in p.f: b = len(pv); pv += pts; polys.append(tuple(range(b, b + len(pts))))
    tree = BVHTree.FromPolygons(pv, polys); cache = {}
    def ao(q, n):
        k = (round(q.x * 6), round(q.y * 6), round(q.z * 6), round(n.x * 2), round(n.y * 2), round(n.z * 2))
        if k in cache: return cache[k]
        t = n.orthogonal().normalized(); b = n.cross(t); s = 0
        for i in range(14): z = 1 - (i + .5) / 14; a = i * 2.4; rr = math.sqrt(1 - z * z); h = tree.ray_cast(q + n * .01, t * rr * math.cos(a) + b * rr * math.sin(a) + n * z, 1.3)[3]; s += 1 if h is None else h / 1.3 * .7
        cache[k] = s / 14; return s / 14
    for pts, col, kind, uv, nr in p.f:
        n = Vector()
        for i in range(1, len(pts) - 1): n += (pts[i] - pts[0]).cross(pts[i + 1] - pts[0])
        if n.length < 1e-9: continue
        n.normalize(); ids = []
        for i, q in enumerate(pts):
            m = nr[i] if nr else n
            if uv: u = uv[i]
            else: a = max(range(3), key=lambda k: abs(n[k])); u = ((q.y, q.z) if a == 0 else (q.x, q.z) if a == 1 else (q.x, q.y)); u = (u[0] / 4 % 64 if kind in (6, 7, 8) else 0, u[1] / 4 % 64 if kind in (6, 7, 8) else 0)
            c = lambda v: max(0, min(255, round(float(srgb(np.float32(v))) * 255))); key = (tuple(round(x * 1000) for x in q), tuple(round(x * 60) for x in m), col, kind, tuple(round(x * 2000) for x in u))
            if key not in index: index[key] = len(V); V.append(struct.pack('<hhhhbbbBBBBBHH', *(max(-32767, min(32767, round(x * 1000))) for x in (q.x, q.z, -q.y)), 0, *(max(-127, min(127, round(x * 127))) for x in (m.x, m.z, -m.y)), round(ao(q, m) * 255), c(col[0]), c(col[1]), c(col[2]), kind, *(int(round((x if kind in (3, 12) else (x + 16) / 32) * 65535)) & 65535 for x in u)))
            ids.append(index[key])
        T += [(ids[0], ids[i], ids[i + 1]) for i in range(1, len(ids) - 1)]
    ix = struct.pack(f'<{len(T) * 3}H', *[i for t in T for i in t]); return b''.join(V), ix + b'\0' * (-len(ix) % 4), len(V), len(T) * 3

bpy.ops.wm.read_factory_settings(use_empty=True)
if 'nosigns' not in F.ARGS: signs()
ALL = dict(rail=rail(), chevR=chevron('chevR'), chevL=chevron('chevL'), warnCurve=warn('curve', 'v90'), warnSlip=warn('slip', 'v50'), warnDeer=warn('deer', 'v90'), town=board('town'), pas=board('pass'), lake=board('lake'), marker=marker(), kmstone=kmstone(), fence=fence(), parapet=parapet(), lamp=lamp(), gantry=gantry(), finish=gantry('finish'), chaletA=chalet(9.5, 8.6, 1, 1), chaletB=chalet(11.5, 10, 2, 2, (.66, .60, .48)), chaletC=chalet(7.8, 7.4, 1, 3, (.55, .53, .49)), chapel=chapel(), barn=barn(), logpile=logpile(), cone=cone())
blob = bytearray(); info = {}
for k, p in ALL.items():
    v, i, nv, ni = pack(p); assert nv < 65536, k; info[k] = dict(off=len(blob), v=nv, i=ni); blob += v + i; print(k, nv, ni // 3)
open(f'{OUT}/props.binz', 'wb').write(__import__('gzip').compress(bytes(blob), 9, mtime=0)); json.dump(info, open(f'{OUT}/props.json', 'w'), separators=(',', ':')); print('props', len(blob) // 1024, 'KB')
