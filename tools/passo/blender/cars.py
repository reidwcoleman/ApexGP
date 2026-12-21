"""Passo Nero's cars. blender -b -P tools/passo/blender/cars.py -- [--only corvara] [--preview /abs/prefix] [--fast]
Writes public/passo/cars/<id>.bin, <id>.webp (skin.py) and cars.json."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
import carlib as C, designs
from carlib import *
import skin
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
arg = lambda k: ARGS[ARGS.index(k) + 1] if k in ARGS else None
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')); OUT = os.path.join(ROOT, 'public', 'passo', 'cars')
FONT = '/System/Library/Fonts/Supplemental/'

# ---- where a point of the skin sits on the 4096 x 2048 sheet (u, v 0..1; v down)
def uv_of(p, n, c):
    if n.y < -0.42 and c.y < -1.72: return ((2048 + (p.x + 1) * 1024) / 4096, (1434 - p.z * 1024) / 2048)
    if n.y > 0.42 and c.y > 1.45: return (((-p.x + 1) * 480) / 4096, (2016 - p.z * 480) / 2048)
    if (n.z > 0.72 and not (abs(n.x) > 0.36 and c.z > 0.8 and abs(c.x) > 0.36 and abs(n.y) < 0.6)) or (abs(n.x) < 0.45 and n.z > 0): return ((p.y + 2.5) * 409.6 / 4096, (573 + (p.x + 1) * 409.5) / 2048)
    return ((p.y + 2.5) * 409.6 / 4096, (573 - p.z * 409.6) / 2048)

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def arches(B, s, segs):
    for i, sg in ((0, 1), (1, -1)):
        y = s['ax'] + sg * s['wb'] / 2; r = s['arch'][i]; z = s['rw'][i] + s.get('lift', 0)
        for side in (1, -1):
            a, b = sorted((side * 0.52, side * 1.2)); B.cut(cyl(0, y, z, r, 'x', a, b, segs))

def lips(P, B, s, seg):
    """a rolled edge round each arch, the paint folding in"""
    for i, sg in ((0, 1), (1, -1)):
        y0 = s['ax'] + sg * s['wb'] / 2; r = s['arch'][i] + 0.004; z0 = s['rw'][i] + s.get('lift', 0)
        for side in (1, -1):
            pts = []
            for k in range(seg + 1):
                a = math.radians(-24 + 228 * k / seg); yy, zz = y0 + math.cos(a) * r, z0 + math.sin(a) * r
                p, n = B.side(yy, zz, side)
                if p is None or abs(p.x) < 0.7: continue
                pts.append((p - Vector((side * 0.0045, 0, 0)), Vector((side, 0, 0))))
            if len(pts) > 4: P.add(tube(pts, [(math.cos(t) * 0.0075, math.sin(t) * 0.0075) for t in (2 * math.pi * j / 8 for j in range(8))]), 60, 'paint')

def mirror(P, B, y, z, sg, col='paint', out=0.985):
    """a door mirror on its stalk"""
    p, n = B.side(y, z - 0.055, sg)
    c = Vector((sg * out, y - 0.03, z + 0.035))
    stalk = tube([p - Vector((sg * 0.02, 0, 0)), p.lerp(c, 0.55) + Vector((0, 0, -0.012)), c + Vector((-sg * 0.05, 0, -0.045))], [(-0.035, -0.009), (0.02, -0.012), (0.035, 0.0), (0.02, 0.012), (-0.035, 0.009)], up=Vector((0, 0, 1)))
    P.add(stalk, 40, 'gloss')
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    for v in bm.verts:
        x, yy, zz = v.co; e = 0.72
        sq = lambda t: math.copysign(abs(t) ** e, t)
        X, Y, Z = sq(x) * 0.108, sq(yy) * 0.066, sq(zz) * 0.064
        if Y < 0: Y = max(Y, -0.026)
        Y += -abs(X) * 0.10 - X * sg * 0.12; Z *= 1 - 0.12 * (X * sg / 0.108); v.co = (X, Y, Z)
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob)
    for k in MATS: me.materials.append(bpy.data.materials.get(k) or bpy.data.materials.new(k))
    ob.data.transform(Matrix.Translation(c))
    P.add(ob, 60, col)
    P.add(prism(rrect(c.x, c.z, 0.176, 0.098, 0.036), 'y', c.y - 0.034, c.y - 0.024, 0.002), 30, 'glass')

def on(fn, a, b): p, n = fn(a, b); return (p, n) if p is not None else (Vector((a, 0, b)), Vector((0, -1, 0)))

def band(P, B, x0, x1, zc, h, lift, mat, nu=60, nv=4, thick=0.0, zfn=None, hfn=None, smooth=50, face='rear'):
    """a strip across the tail following the skin"""
    f = getattr(B, face)
    def fn(u, v):
        z = (zfn(u) if zfn else zc) + v * (hfn(u) if hfn else h) / 2
        p, n = on(f, u, z); return p + n * lift, n
    us = [x0 + (x1 - x0) * i / nu for i in range(nu + 1)]; vs = [-1 + 2 * j / nv for j in range(nv + 1)]
    return P.add(patch(fn, us, vs, thick), smooth, mat)

def exhaust(P, x, z, y, a, b, depth=0.16, p=2.6, twin=True):
    out = ellipse(x, z, a, b, 48, p); inn = ellipse(x, z, a - 0.011, b - 0.011, 48, p)
    n = len(out); V = [(u, y, v) for u, v in out] + [(u, y - 0.004, v) for u, v in ellipse(x, z, a - 0.0055, b - 0.0055, 48, p)] + [(u, y, v) for u, v in inn] + [(u, y + depth, v) for u, v in inn] + [(u, y + depth, v) for u, v in out]
    F = []; mm = []
    for r0, r1, m in ((4, 0, 'chrome'), (0, 1, 'chrome'), (1, 2, 'chrome'), (2, 3, 'dark')):
        for i in range(n): j = (i + 1) % n; F.append((r0 * n + i, r0 * n + j, r1 * n + j, r1 * n + i)); mm.append(m)
    F.append(tuple(3 * n + i for i in range(n))); mm.append('well')
    ob = new_obj('ex', V, F, mm); bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    # the bore must face inward
    P.add(ob, 50)
    if twin:
        for sg in (-1, 1): P.add(tube([Vector((x + sg * a * 0.46, y + 0.045, z)), Vector((x + sg * a * 0.46, y + 0.15, z))], [(math.cos(t) * b * 0.62, math.sin(t) * b * 0.62) for t in (2 * math.pi * i / 24 for i in range(24))], cap=False), 50, 'dark')

def plate(P, B, x, z, y=None, tilt=0.0, w=0.52, h=0.112):
    if y is None: y = B.rear(x, z)[0].y - 0.012
    P.add(prism(rrect(x, z, w + 0.018, h + 0.018, 0.008), 'y', y - 0.004, y + 0.03, 0.002), 30, 'plastic')
    o = prism(rrect(x, z, w, h, 0.006), 'y', y - 0.007, y - 0.002); P.add(o, 30, 'plate', uv=(x, z, w, h))

# ---------------------------------------------------------------- the hero
def corvara(s, q):
    B = Body(s, 2 if q > 1 else 1); P = Parts()
    arches(B, s, 72 if q > 1 else 40 if q else 20)
    if q:
        # the tail: a deep lower valance, the plate's recess, bumper outlets, the engine lid's opening
        B.cut(prism([(-0.62, 0.10), (0.62, 0.10), (0.56, 0.335), (0.50, 0.365), (-0.50, 0.365), (-0.56, 0.335)], 'y', -2.6, -2.10, 0.012, 2), 'plastic')
        B.cut(prism(rrect(0, 0.545, 0.60, 0.175, 0.03), 'y', -2.6, -2.205, 0.008, 2), 'paint')
        for sg in (1, -1):
            B.cut(prism([(sg * 0.80, 0.405), (sg * 0.845, 0.42), (sg * 0.86, 0.60), (sg * 0.835, 0.615), (sg * 0.79, 0.45)], 'y', -2.6, -1.98, 0.006, 2), 'gloss')
        # nose: side intakes, centre slot
        for sg in (1, -1): B.cut(prism([(sg * 0.33, 0.20), (sg * 0.70, 0.215), (sg * 0.735, 0.30), (sg * 0.70, 0.40), (sg * 0.44, 0.375), (sg * 0.34, 0.33)], 'y', 1.96, 2.6, 0.012, 2), 'plastic')
        B.cut(prism(rrect(0, 0.235, 0.52, 0.10, 0.03), 'y', 2.03, 2.6, 0.01, 2), 'plastic')
        lips(P, B, s, 40 if q > 1 else 20)
    B.commit()
    if q:
        # (a second boolean: these overlap the valance)
        for sg in (1, -1): B.cut(prism(ellipse(sg * 0.545, 0.315, 0.128, 0.068, 40, 3.0), 'y', -2.6, -2.02), 'plastic')
        B.commit()
    # ---- the full-width lamp: a black glass band wrapping the corners, one line of light, the name beneath
    zl = 0.742
    X = 0.835
    if q: band(P, B, -X, X, 0.722, 0.108, 0.0025, 'gloss', 72 if q > 1 else 30, 6, hfn=lambda x: 0.108 - 0.05 * max(0, (abs(x) - 0.45) / 0.35) ** 2, zfn=lambda x: 0.716 + 0.018 * (abs(x) / 0.8) ** 2)
    band(P, B, -X + 0.012, X - 0.012, zl, 0.017 if q else 0.03, 0.007, 'tail', 72 if q > 1 else 24, 2, thick=0.0, zfn=lambda x: zl + 0.012 * (abs(x) / 0.8) ** 2)
    if q:
        for sg in (1, -1):
            for k in range(4): band(P, B, *sorted((sg * 0.50, sg * 0.77)), 0, 0.0048, 0.005, 'stop', 14, 1, zfn=lambda x, k=k: 0.722 - k * 0.0105 + 0.012 * (abs(x) / 0.8) ** 2)
        P.add(text(B, 'CORVARA', 0.043, 0, 0.6865, lift=0.0045, spacing=2.05, font=FONT + 'Futura.ttc', res=4), 30, 'letter')
        P.add(text(B, 'T4', 0.052, 0.0, 0.6345, lift=0.003, spacing=1.0, font=FONT + 'Arial Bold Italic.ttf'), 30, 'letter')
    # ---- the deck: louvres behind the glass, a raised blade on two arms
    def deck(x, y): p, n = B.top(x, y); return p, n
    if q:
        ys = [-1.60 - 0.031 * i for i in range(12)]
        def lid(u, v): p, n = deck(u, v); return p + n * 0.002, n
        P.add(patch(lid, [-0.44 + 0.88 * i / 16 for i in range(17)], [-2.0 + 0.44 * i / 14 for i in range(15)]), 40, 'plastic')
        for y in ys:
            hw = 0.435 - 0.10 * max(0, (-1.72 - y) / 0.25) ** 2 * 0
            pts = [(deck(x, y)[0] + Vector((0, 0, 0.006)), Vector((0, 0.35, 1))) for x in [-hw + 2 * hw * i / 14 for i in range(15)]]
            P.add(tube(pts, [(-0.0095, -0.004), (0.0095, -0.004), (0.0095, 0.002), (-0.0095, 0.006)]), 30, 'gloss')
        P.add(tube([(deck(0, y)[0] + Vector((0, 0, 0.008)), Vector((0, 0, 1))) for y in (-1.58, -1.7, -1.8, -1.95)], [(-0.006, -0.004), (0.006, -0.004), (0.006, 0.007), (-0.006, 0.007)]), 30, 'gloss')
        # the high stop lamp in its hood
        P.add(prism([(-0.17, 0.0), (0.17, 0.0), (0.145, 0.034), (0.12, 0.040), (-0.12, 0.040), (-0.145, 0.034)], 'y', -2.145, -2.06, 0.005, 2), 35, 'gloss').data.transform(Matrix.Translation((0, 0, deck(0, -2.10)[0].z - 0.006)))
        P.add(prism(rrect(0, deck(0, -2.10)[0].z + 0.014, 0.20, 0.008, 0.003), 'y', -2.149, -2.14), 30, 'stop')
    # the blade: an aerofoil across the car, drooping at the tips
    foil = [(0.0, 0.0), (0.02, 0.013), (0.07, 0.019), (0.15, 0.014), (0.232, 0.004), (0.232, -0.001), (0.15, -0.004), (0.07, -0.007), (0.02, -0.006)]
    nx = 41 if q > 1 else 13; V, F = [], []
    for i in range(nx):
        x = -0.665 + 1.33 * i / (nx - 1); t = abs(x) / 0.665; zc = 0.963 - 0.052 * t ** 3.2; ch = 1 - 0.22 * t ** 4; y0 = -1.955 + 0.045 * t ** 2.4
        for a, b in foil: V.append((x, y0 - a * ch, zc + b * (1 - 0.25 * t ** 6) + a * 0.03))
    m = len(foil)
    for i in range(nx - 1):
        for k in range(m): F.append((i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k))
    F += [tuple(range(m)), tuple((nx - 1) * m + k for k in range(m))[::-1]]
    w = new_obj('wing', V, F); bm = bmesh.new(); bm.from_mesh(w.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(w.data); bm.free(); P.add(w, 45, 'paint')
    if q:
        for sg in (1, -1):
            x = sg * 0.45; zb = deck(x, -2.0)[0].z - 0.02
            P.add(prism([(-1.94, zb), (-2.13, zb - 0.02), (-2.15, 0.948), (-1.99, 0.955)], 'x', x - 0.021, x + 0.021, 0.006, 2), 35, 'gloss')
        # ---- the bumper: plate, valance fins, exhausts, reflectors, reverse lamps
        plate(P, B, 0, 0.545, -2.222)
        for sg in (1, -1): P.add(prism(rrect(sg * 0.13, 0.624, 0.05, 0.010, 0.004), 'y', -2.24, -2.2), 30, 'reverse')
        P.add(prism(rrect(0, 0.30, 0.74, 0.10, 0.02), 'y', -2.115, -2.05, 0.004), 30, 'plastic')
        for k in range(4): P.add(tube([Vector((x, -2.135 + 0.02 * (x / 0.38) ** 2, 0.268 + 0.022 * k)) for x in [-0.38 + 0.076 * i for i in range(11)]], [(-0.004, -0.012), (0.004, -0.012), (0.004, 0.012), (-0.004, 0.012)]), 30, 'gloss')
        for x in (-0.36, -0.18, 0.0, 0.18, 0.36): P.add(prism([(-2.17, 0.185), (-2.02, 0.15), (-2.02, 0.255), (-2.15, 0.25)], 'x', x - 0.005, x + 0.005), 30, 'plastic')
        for sg in (1, -1):
            exhaust(P, sg * 0.545, 0.315, -2.205, 0.112, 0.054)
            band(P, B, *sorted((sg * 0.655, sg * 0.775)), 0.452, 0.014, 0.003, 'accent', 8, 1)
            for k in range(3): P.add(tube([B.rear(sg * 0.80, 0.45 + 0.05 * k)[0] + Vector((0, 0.035, 0)), (B.rear(sg * 0.85, 0.47 + 0.05 * k)[0] or Vector((sg * 0.85, -2.0, 0.5))) + Vector((0, 0.03, 0))], [(-0.004, -0.01), (0.004, -0.01), (0.004, 0.01), (-0.004, 0.01)]), 30, 'plastic')
        # ---- the nose: round lamps under glass, four points of light, slim daylight bars, slats
        for sg in (1, -1):
            c = Vector((sg * 0.665, 1.83, 0.665)); ax = Vector((sg * 0.20, 0.80, 0.52)).normalized()
            t = ax.cross(Vector((0, 0, 1))).normalized(); b = t.cross(ax)
            def lens(u, v, k=1.0, sink=0.0):
                a = 2 * math.pi * u; o = c + (t * math.cos(a) * 0.098 + b * math.sin(a) * 0.122) * v * k
                h = B.tree.ray_cast(o + ax * 1.0, -ax); p = h[0]; n = B.normal(p)[0]; return p + n * (0.004 - sink), n
            P.add(patch(lambda u, v: lens(u, v), [i / 40 for i in range(41)], [0.001, 0.3, 0.6, 0.85, 1.0]), 60, 'glass')
            ring = [lens(i / 48, 1.0) for i in range(48)]
            P.add(tube(ring, [(-0.004, -0.004), (0.004, -0.004), (0.004, 0.003), (-0.004, 0.003)], closed=True), 40, 'gloss')
            for a in (45, 135, 225, 315):
                u = a / 360; P.add(patch(lambda uu, v, u=u: (lambda pp: (pp[0], pp[1]))(((lambda q0: (q0[0] + (t * math.cos(2 * math.pi * uu) + b * math.sin(2 * math.pi * uu)) * 0.019 * v + q0[1] * 0.003, q0[1]))(lens(u, 0.55)))), [i / 16 for i in range(17)], [0.001, 1.0]), 60, 'head')
            band(P, B, *sorted((sg * 0.47, sg * 0.70)), 0.437, 0.013, 0.005, 'head', 12, 1, face='front')
            for k in range(3): P.add(tube([Vector((sg * 0.36, 2.09 - 0.02 * k, 0.24 + 0.042 * k)), Vector((sg * 0.71, 1.985, 0.25 + 0.042 * k))], [(-0.004, -0.012), (0.004, -0.012), (0.004, 0.012), (-0.004, 0.012)]), 30, 'gloss')
        lipP = [(0, 2.262), (0.25, 2.24), (0.45, 2.19), (0.62, 2.10), (0.74, 1.98), (0.82, 1.84), (0.86, 1.70)]
        P.add(prism(lipP + [(-a, b) for a, b in lipP[::-1][:-1]], 'z', 0.112, 0.128, 0.004), 30, 'plastic')
        P.add(text(B, 'CORVARA', 0.03, 0, 0.60, 'front', spacing=1.7, font=FONT + 'Futura.ttc'), 30, 'letter')
        # sills, wipers, a fin aerial
        for sg in (1, -1): P.add(prism([(-0.83, 0.135), (0.84, 0.135), (0.84, 0.165), (0.0, 0.18), (-0.83, 0.19)], 'x', *sorted((sg * 0.80, sg * 0.885)), 0.006), 35, 'plastic')
        for x0, x1 in ((-0.42, 0.02), (0.08, 0.50)): P.add(tube([(B.top(x0 + (x1 - x0) * i / 8, 0.79 - 0.03 * abs(x0 + (x1 - x0) * i / 8))[0] + Vector((0, 0, 0.012)), Vector((0, 0, 1))) for i in range(9)], [(-0.005, -0.008), (0.005, -0.008), (0.003, 0.006), (-0.003, 0.006)]), 30, 'plastic')
        P.add(prism([(-0.60, 1.285), (-0.74, 1.262), (-0.735, 1.325), (-0.715, 1.327)], 'x', -0.012, 0.012, 0.005, 2), 45, 'paint')
    for sg in (1, -1): mirror(P, B, 0.50, 0.925, sg)
    return B, P

# ---------------------------------------------------------------- the rivals
def disc(P, c, ax, r, mat, dome=0.004, n=28, inner=0.0):
    """a round lens or ring at c facing ax"""
    ax = Vector(ax).normalized(); t = ax.cross(Vector((0, 0, 1))).normalized(); b = t.cross(ax)
    P.add(patch(lambda u, v: (c + (t * math.cos(6.28318 * u) + b * math.sin(6.28318 * u)) * r * (inner + (1 - inner) * v) + ax * dome * (1 - v * v), ax), [i / n for i in range(n + 1)], [0.001, .4, .75, 1.0]), 60, mat)

def common(P, B, s, q, my, mz, out=.985):
    for sg in (1, -1): mirror(P, B, my, mz, sg, out=out)
    if not q: return
    yT = s['st'][0]; yN = s['st'][-1]; yc = s['o']['cowl'][0]
    for x0, x1 in ((-.46, .02), (.06, .52)): P.add(tube([(B.top(x0 + (x1 - x0) * i / 8, yc - .06 - .06 * abs(x0 + (x1 - x0) * i / 8))[0] + Vector((0, 0, .012)), Vector((0, 0, 1))) for i in range(9)], [(-.005, -.008), (.005, -.008), (.003, .006), (-.003, .006)]), 30, 'plastic')
    a, b = s['ax'] + s['wb'] / 2 - s['arch'][0] - .02, s['ax'] - s['wb'] / 2 + s['arch'][1] + .02
    for sg in (1, -1): P.add(prism([(b, .125), (a, .125), (a, .165), ((a + b) / 2, .18), (b, .19)], 'x', *sorted((sg * (s['o']['W'] / 2 - .13), sg * (s['o']['W'] / 2 - .045))), .006), 35, 'plastic')
    w = B.rear(.0, .3)[0]

def splitter(P, s, z=.115):
    yN = s['st'][-1]; W = s['o']['W'] / 2; L = [(0, yN + .055), (.3, yN + .04), (.55, yN - .02), (W * .78, yN - .14), (W * .90, yN - .30), (W * .93, yN - .46)]; P.add(prism(L + [(-a, b) for a, b in L[::-1][:-1]], 'z', z, z + .016, .004), 30, 'plastic')

def slats(P, B, x0, x1, z0, z1, n, dy, face='front', mat='gloss'):
    for k in range(n):
        z = z0 + (z1 - z0) * (k + .5) / n; pts = []
        for i in range(9):
            x = x0 + (x1 - x0) * i / 8; h = (B.front if face == 'front' else B.rear)(x, z)[0]
            if h: pts.append(h + Vector((0, -dy if face == 'front' else dy, 0)))
        if len(pts) > 2: P.add(tube(pts, [(-.004, -.009), (.004, -.009), (.004, .009), (-.004, .009)]), 30, mat)

def kaido(s, q):
    B = Body(s, 2 if q > 1 else 1); P = Parts(); arches(B, s, 64 if q > 1 else 36 if q else 20); yT, yN = s['st'][0], s['st'][-1]
    if q:
        B.cut(prism(rrect(0, .50, .62, .15, .015), 'y', yT - .4, yT + .035, .006, 2), 'paint'); B.cut(prism(rrect(0, .795, 1.50, .17, .03), 'y', yT - .4, yT + .028, .008, 2), 'plastic'); B.cut(prism(rrect(.0, .27, 1.02, .17, .03), 'y', yN - .16, yN + .4, .01, 2), 'plastic'); B.cut(prism(rrect(0, .645, 1.0, .085, .015), 'y', yN - .10, yN + .4, .006, 2), 'plastic')
        for sg in (1, -1): B.cut(prism(rrect(sg * .62, .665, .34, .12, .02), 'y', yN - .22, yN + .4, .006, 2), 'gloss')
        lips(P, B, s, 40 if q > 1 else 20)
    B.commit()
    # four round lamps in a black panel
    y = yT + .030
    for sg in (1, -1):
        for x, r in ((.655, .072), (.465, .072)):
            c = Vector((sg * x, y - .020, .795)); disc(P, c, (0, -1, 0), r, 'tail', .006, 28 if q else 14, .50)
            if q: disc(P, c - Vector((0, .001, 0)), (0, -1, 0), r * .47, 'stop', .008, 24); P.add(tube([c + Vector((math.cos(a) * r, 0, math.sin(a) * r)) for a in (6.28318 * i / 32 for i in range(32))], [(-.004, -.006), (.004, -.006), (.004, .004), (-.004, .004)], closed=True, up=Vector((0, -1, 0))), 40, 'chrome')
        if q: P.add(prism(rrect(sg * .30, .795, .10, .10, .01), 'y', y - .012, y), 30, 'amber')
    if q:
        P.add(text(B, 'KAIDO', .052, 0, .795, lift=.004 - .028 + .034, spacing=1.35, font=FONT + 'Arial Bold Italic.ttf'), 30, 'letter'); plate(P, B, 0, .50, yT + .008)
        P.add(prism([(-.60, .165), (.60, .165), (.56, .27), (-.56, .27)], 'y', yT + .035, yT + .10, .006), 30, 'plastic')
        exhaust(P, .50, .262, yT + .01, .060, .060, .2, 2.0, False)
        for sg in (1, -1):
            c = Vector((sg * .62, yN - .135, .665))
            for dx in (-.078, .078): disc(P, c + Vector((dx, .012 - .04 * abs(dx + sg * .1), 0)), (sg * .1, 1, 0), .046, 'head', .01, 24)
            P.add(patch(lambda u, v, sg=sg: (Vector((sg * .62 + u * .165, yN - .085 - .16 * max(0, (sg * u + .5)) ** 2 * .35, .665 + v * .056)), Vector((0, 1, 0))), [-1, -.5, 0, .5, 1], [-1, 0, 1]), 40, 'glass') if False else None
        slats(P, B, -.48, .48, .19, .35, 3, .10); slats(P, B, -.46, .46, .615, .675, 2, .05); splitter(P, s)
    # a hoop of a wing on the boot
    dz = B.top(0, yT + .16)[0].z; foil = [(0, 0), (.03, .014), (.10, .016), (.17, .008), (.17, .002), (.10, -.006), (.03, -.008)]; V, F = [], []; nx = 25; m = len(foil)
    for i in range(nx):
        x = -.70 + 1.4 * i / (nx - 1); t = abs(x) / .70; zc = dz + .155 - .155 * max(0, (t - .86) / .14) ** 1.6; V += [(x, yT + .20 - a, zc + b) for a, b in foil]
    F = [(i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k) for i in range(nx - 1) for k in range(m)] + [tuple(range(m)), tuple((nx - 1) * m + k for k in range(m))[::-1]]; w = new_obj('w', V, F); bm = bmesh.new(); bm.from_mesh(w.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(w.data); bm.free(); P.add(w, 45, 'paint')
    if q: P.add(prism([(yT + .17, dz - .02), (yT + .07, dz - .02), (yT + .07, dz + .15), (yT + .15, dz + .155)], 'x', -.012, .012, .004), 30, 'paint'); P.add(prism(rrect(0, dz + .160, .34, .012, .004), 'y', yT + .025, yT + .033), 30, 'stop')
    common(P, B, s, q, .42, 1.0, .95); return B, P

def falco(s, q):
    B = Body(s, 2 if q > 1 else 1); P = Parts(); arches(B, s, 64 if q > 1 else 36 if q else 20); yT, yN = s['st'][0], s['st'][-1]
    if q:
        B.cut(prism([(-.60, .30), (.60, .30), (.68, .60), (-.68, .60)], 'y', yT - .5, yT + .10, .01, 2), 'plastic')
        for sg in (1, -1):
            B.cut(prism([(sg * .42, .155), (sg * .84, .17), (sg * .80, .33), (sg * .52, .34)], 'y', yN - .42, yN + .4, .01, 2), 'plastic'); B.cut(prism([(-.60, .80), (-.96, .84), (-1.0, .74), (-.86, .50), (-.60, .46), (-.68, .62)], 'x', *sorted((sg * .74, sg * 1.2)), .01, 2), 'plastic')
        lips(P, B, s, 40 if q > 1 else 20)
    B.commit()
    for sg in (1, -1):
        # arrowhead lamps, stacked blades of light
        for k in range(2 if q else 1): band(P, B, *sorted((sg * (.46 + .05 * k), sg * .86)), 0, .015 if q else .03, .005, 'tail', 16, 1, zfn=lambda x, k=k: .755 - .045 * k + (.03 - .02 * k) * (abs(x) - .46) / .4)
        if q: band(P, B, *sorted((sg * .44, sg * .87)), 0, .13, .002, 'gloss', 16, 4, zfn=lambda x: .735 + .02 * (abs(x) - .44) / .4)
    if q:
        plate(P, B, 0, .50, yT + .06); P.add(text(B, 'FALZAREGO', .045, 0, .765, lift=.003, spacing=1.7, font=FONT + 'Futura.ttc'), 30, 'letter')
        for x in (-.17, .17): exhaust(P, x, .375, yT + .015, .058, .058, .2, 2.0, False)
        for x in (-.52, -.34, -.12, .12, .34, .52): P.add(prism([(yT + .02, .14), (yT + .42, .11), (yT + .42, .27), (yT + .10, .28)], 'x', x - .006, x + .006), 30, 'carbon')
        P.add(prism([(-.78, .11), (.78, .11), (.72, .14), (-.72, .14)], 'y', yT + .06, yT + .55, .004), 30, 'carbon')
        for i in range(7):
            y = -.98 - .105 * i; pts = [(B.top(x, y)[0] + Vector((0, 0, .012)), Vector((0, .5, 1))) for x in [-.34 + .068 * j for j in range(11)]]; P.add(tube(pts, [(-.032, -.004), (.032, -.004), (.032, .004), (-.032, .004)]), 30, 'gloss')
        slats(P, B, -.58, .58, .33, .58, 5, .06, 'rear', 'plastic')
        for sg in (1, -1):
            for k in range(3):
                pts = [B.top(sg * (.44 + .30 * t + .03 * k), 1.98 - .62 * t - .055 * k) for t in (i / 8 for i in range(9))]; P.add(tube([(p + n * .004, n) for p, n in pts], [(-.007, -.003), (.007, -.003), (.007, .003), (-.007, .003)]), 40, 'head' if k < 2 else 'gloss')
            slats(P, B, sg * .46, sg * .80, .18, .32, 3, .12)
        splitter(P, s, .095)
    # a low blade on the tail
    dz = B.top(0, yT + .14)[0].z; foil = [(0, 0), (.03, .012), (.12, .014), (.24, .010), (.24, .004), (.12, -.004), (.03, -.006)]; V = []; nx = 25; m = len(foil)
    for i in range(nx): x = -.80 + 1.6 * i / (nx - 1); t = abs(x) / .8; V += [(x, yT + .19 - a * (1 - .2 * t ** 3), dz + .085 + b - .05 * t ** 4) for a, b in foil]
    F = [(i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k) for i in range(nx - 1) for k in range(m)] + [tuple(range(m)), tuple((nx - 1) * m + k for k in range(m))[::-1]]; w = new_obj('w', V, F); bm = bmesh.new(); bm.from_mesh(w.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(w.data); bm.free(); P.add(w, 45, 'carbon')
    if q:
        for sg in (1, -1): P.add(prism([(yT + .16, dz - .04), (yT + .04, dz - .04), (yT + .02, dz + .085), (yT + .13, dz + .09)], 'x', sg * .46 - .012, sg * .46 + .012, .004), 30, 'gloss')
        P.add(prism(rrect(0, dz + .02, .26, .009, .003), 'y', yT + .0, yT + .02), 30, 'stop')
    common(P, B, s, q, .66, .88, 1.03); return B, P

def brenner(s, q):
    B = Body(s, 2 if q > 1 else 1); P = Parts(); arches(B, s, 64 if q > 1 else 36 if q else 20); yT, yN = s['st'][0], s['st'][-1]
    if q:
        B.cut(prism(rrect(0, .575, .62, .165, .03), 'y', yT - .4, yT + .045, .008, 2), 'paint'); B.cut(prism([(-.56, .10), (.56, .10), (.52, .36), (-.52, .36)], 'y', yT - .4, yT + .16, .01, 2), 'plastic')
        for sg in (1, -1):
            B.cut(prism(rrect(sg * .17, .60, .27, .23, .07), 'y', yN - .24, yN + .4, .008, 2), 'gloss'); B.cut(prism([(sg * .40, .20), (sg * .74, .20), (sg * .76, .36), (sg * .48, .36)], 'y', yN - .22, yN + .4, .01, 2), 'plastic')
        B.cut(prism(rrect(0, .27, .62, .15, .03), 'y', yN - .14, yN + .4, .01, 2), 'plastic'); lips(P, B, s, 40 if q > 1 else 20)
    B.commit()
    if q: band(P, B, -.86, .86, 0, .115, .002, 'gloss', 60, 4, zfn=lambda x: .825 + .02 * (abs(x) / .86) ** 2, hfn=lambda x: .035 + .08 * ss_(.30, .52, abs(x)))
    for sg in (1, -1):
        band(P, B, *sorted((sg * .42, sg * .85)), 0, .016 if q else .05, .006, 'tail', 20, 1, zfn=lambda x: .862 + .015 * (abs(x) / .86) ** 2)
        if q: band(P, B, *sorted((sg * .44, sg * .85)), 0, .014, .006, 'tail', 20, 1, zfn=lambda x: .800 + .02 * (abs(x) / .86) ** 2); band(P, B, *sorted((sg * .50, sg * .84)), 0, .012, .006, 'stop', 20, 1, zfn=lambda x: .831 + .018 * (abs(x) / .86) ** 2)
    if q:
        plate(P, B, 0, .575, yT + .012); P.add(text(B, 'BRENNER', .034, 0, .826, lift=.005, spacing=1.8, font=FONT + 'Futura.ttc'), 30, 'letter')
        for sg in (1, -1):
            for x in (.40, .53): exhaust(P, sg * x, .315, yT + .045, .050, .050, .2, 2.0, False)
        for x in (-.26, -.09, .09, .26): P.add(prism([(yT + .05, .17), (yT + .3, .14), (yT + .3, .30), (yT + .10, .32)], 'x', x - .005, x + .005), 30, 'plastic')
        for sg in (1, -1):
            for k in range(6): x = sg * (.075 + .038 * k); fy = lambda z: B.front(x, z)[0].y - .012; P.add(prism([(yN - .30, .50), (fy(.505), .505), (fy(.60), .60), (fy(.695), .695), (yN - .30, .70)], 'x', x - .006, x + .006), 30, 'chrome')
            for x in (.50, .66): disc(P, B.front(sg * x, .665)[0] + Vector((0, .006, 0)), B.front(sg * x, .665)[1], .042, 'head', .006, 22); 
            band(P, B, *sorted((sg * .40, sg * .77)), 0, .115, .002, 'glass', 12, 4, zfn=lambda x: .665, face='front'); slats(P, B, sg * .46, sg * .72, .22, .35, 3, .10)
        # a ducktail lip
        P.add(tube([(B.top(x, yT + .045)[0] + Vector((0, 0, .008)), Vector((0, -.4, 1))) for x in [-.72 + .096 * i for i in range(16)]], [(-.035, -.01), (.03, -.01), (.02, .008), (-.04, .022)]), 45, 'carbon'); splitter(P, s, .11)
    common(P, B, s, q, .56, 1.03, 1.0); return B, P

def ss_(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
BUILD = {'corvara': corvara, 'kaido': kaido, 'falco': falco, 'brenner': brenner}

def preview(obs, wheels, s, prefix, views):
    import designs as D
    sc = bpy.context.scene
    col = dict(paint=(0.62, 0.17, 0.035), gloss=(0.01, 0.01, 0.012), plastic=(0.03, 0.03, 0.032), chrome=(0.7, 0.7, 0.72), dark=(0.1, 0.1, 0.1), rubber=(0.02, 0.02, 0.02), tyreside=(0.025, 0.025, 0.025), tail=(1, 0.05, 0.02), stop=(0.5, 0.02, 0.01), head=(1, 1, 1), glass=(0.01, 0.013, 0.015), plate=(0.8, 0.8, 0.8), letter=(0.75, 0.75, 0.75), accent=(0.5, 0.03, 0.02), rim=(0.25, 0.25, 0.26), well=(0.01, 0.01, 0.01), disc=(0.4, 0.4, 0.4), amber=(1, 0.4, 0), reverse=(0.9, 0.9, 0.9), carbon=(0.03, 0.03, 0.03))
    for k in MATS:
        m = bpy.data.materials.get(k) or bpy.data.materials.new(k); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
        b.inputs['Base Color'].default_value = (*col[k], 1); b.inputs['Roughness'].default_value = 0.12 if k in ('gloss', 'glass', 'chrome') else 0.35 if k == 'paint' else 0.5
        b.inputs['Metallic'].default_value = 1 if k in ('chrome', 'letter', 'rim', 'disc') else 0
        if k == 'paint': b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = 0.03
        if k in ('tail', 'head', 'stop'): b.inputs['Emission Color'].default_value = (*col[k], 1); b.inputs['Emission Strength'].default_value = 5 if k != 'stop' else 0.6
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; nd, ln = nt.nodes.new, nt.links.new
    # a clearing in a wood, drawn: bright overcast overhead, dark ragged tree tops round the horizon
    tc = nd('ShaderNodeTexCoord'); sx = nd('ShaderNodeSeparateXYZ'); ln(tc.outputs['Generated'], sx.inputs[0]); no = nd('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 5; no.inputs['Detail'].default_value = 9; ln(tc.outputs['Generated'], no.inputs[0])
    ad = nd('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 1.1; ad.inputs[2].default_value = -0.55; ln(no.outputs[0], ad.inputs[0]); a2 = nd('ShaderNodeMath'); ln(ad.outputs[0], a2.inputs[0]); ln(sx.outputs[2], a2.inputs[1])
    r = nd('ShaderNodeValToRGB'); ln(a2.outputs[0], r.inputs[0]); r.color_ramp.elements[0].position = 0.42; r.color_ramp.elements[0].color = (0.035, 0.05, 0.03, 1); r.color_ramp.elements[1].position = 0.52; r.color_ramp.elements[1].color = (0.95, 1.0, 1.08, 1)
    ln(r.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = 2.2
    g = new_obj('g', [(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [(0, 1, 2, 3)], ['plastic'])
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.use_denoising = True
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
        for d in pr.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as ex: print('cpu', ex)
    sc.render.resolution_x, sc.render.resolution_y = 860, 560; sc.view_settings.view_transform = 'AgX'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    V = dict(rear=((0, -6.6, 1.9), (0, 0, 0.72), 42), rear34=((-3.6, -5.6, 1.7), (0, -0.2, 0.62), 42), side=((-8.5, 0, 1.1), (0, 0, 0.62), 46), front34=((3.4, 5.6, 1.5), (0, 0.2, 0.6), 42), tail=((-0.9, -4.0, 1.25), (0, -2, 0.62), 50), top=((-0.01, -0.5, 9), (0, 0, 0), 46))
    for v in views:
        p, t, f = V[v]; cam.location = p; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = f
        sc.render.filepath = f'{prefix}{v}.png'; bpy.ops.render.render(write_still=True)

def paint_glass(B, D):
    """preview only: which faces fall inside the drawn glass"""
    def inside(P, x, y):
        c = False; j = len(P) - 1
        for i in range(len(P)):
            if (P[i][1] > y) != (P[j][1] > y) and x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]: c = not c
            j = i
        return c
    for p in B.ob.data.polygons:
        if p.material_index: continue
        c = p.center; n = p.normal
        if abs(n.x) > 0.5 and inside(D['dlo'], c.y, c.z): p.material_index = M['glass']
        for k in ('screen', 'backlight'):
            pts = D[k] + [(a, -b) for a, b in D[k][::-1]]
            if n.z > 0.3 and c.z > 0.85 and inside(pts, c.y, c.x): p.material_index = M['glass']

def main():
    os.makedirs(OUT, exist_ok=True); jf = os.path.join(OUT, 'cars.json'); meta = json.load(open(jf)) if os.path.exists(jf) else {}
    for name in (arg('--only') or ','.join(BUILD)).split(','):
        s = designs.CARS[name]; blob = b''; info = dict(L=s['L'], wb=s['wb'], ax=s['ax'], rw=s['rw'], track=s['track'], tw=s['tw'], lift=s.get('lift', 0), lods=[], wheels=[])
        for q in ((int(arg('--q') or 2),) if '--preview' in ARGS else (2, 1, 0)):
            clear(); B, P = BUILD[name](s, q)
            W = []
            for i in (0, 1):
                WP = Parts(); wheel(WP, dict(s['wheel'], rim=s.get('rim', (0.266, 0.274))[i]), s['rw'][i], s['tw'][i], q); W.append(WP.obs)
            if '--preview' in ARGS:
                paint_glass(B, s)
                for i, sg in ((0, 1), (1, -1)):
                    for side in (1, -1):
                        for o in W[i]:
                            c = o.copy(); bpy.context.scene.collection.objects.link(c); c.matrix_world = Matrix.Translation((side * (s['track'][i]), s['ax'] + sg * s['wb'] / 2, s['rw'][i])) @ (Matrix.Rotation(math.pi, 4, 'Z') if side < 0 else Matrix())
                for wl in W:
                    for o in wl: bpy.data.objects.remove(o)
                for o in P.obs:
                    for p in o.data.polygons: p.use_smooth = True
                for o in [B.ob]:
                    for p in o.data.polygons: p.use_smooth = True
                for o in bpy.context.scene.objects:
                    if o.type == 'MESH' and o is not B.ob:
                        md = o.modifiers.new('e', 'EDGE_SPLIT'); md.split_angle = math.radians(o.get('smooth', 35))
                        for p in o.data.polygons: p.use_smooth = True
                md = B.ob.modifiers.new('e', 'EDGE_SPLIT'); md.split_angle = math.radians(30)
                preview(None, None, s, arg('--preview'), (arg('--views') or 'rear,rear34,side,front34').split(',')); return
            obs = [B.ob] + P.obs; tree = ao_tree(obs)
            rows, tris = triangulate(obs, B, tree, uvfn=uv_of, ao=q > 0 or True)
            v, ix = pack(rows, tris); info['lods'].append(dict(off=len(blob), v=len(rows), i=len(tris) * 3)); blob += v + ix
            wi = []
            for wl in W:
                t = ao_tree(wl); rows, tris = triangulate(wl, None, None, ao=False); v, ix = pack(rows, tris); wi.append(dict(off=len(blob), v=len(rows), i=len(tris) * 3)); blob += v + ix
            info['wheels'].append(wi); print(name, 'lod', 2 - q, info['lods'][-1], wi)
        open(os.path.join(OUT, name + '.bin'), 'wb').write(blob); meta[name] = info; skin.paint(s, os.path.join(OUT, name + '.webp'))
    json.dump(meta, open(jf, 'w'), separators=(',', ':')); print('wrote', {k: os.path.getsize(os.path.join(OUT, k + '.bin')) for k in meta})
main()
