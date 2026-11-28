"""Palmera's detailed sedan (an original mid-size four-door, the 'Marlin'), modelled for close-up.

Run: blender -b --python tools/palmera/car_hd.py -- <out.glb> [preview_dir]

Writes car_sedan_body / _glass / _heads / _tails / _trim in the kit's frame (game x right, y up,
z forward, ground at y = 0; 4.85 x 1.84 x 1.45 m, wheelbase 2.83, wheel radius 0.33 - carKit.ts BODY)
so the game's loader takes it like the other kit bodies. Vertex colours: white = paint, dark = trim.

The body is lofted, not a bevelled box: 150 stations along the car, each a 30-point half section
from the underbody round the rocker, the door's belly, a crisp shoulder crease and over the hood -
plan and side profiles giving the nose and tail their shape. The wheel arches are cut by snapping
the side's vertices onto the arch circle, with a dark liner inside. The cabin is a second loft
(tumblehome, a raked windscreen, a fastback rear window) built in the same parameters as its glass,
so every pane sits in a clean opening with a black seal round it and a gloss-black B-pillar. The
lamps are cut out of the body surface where they sit: swept headlamps on the front corners, tail
lamps wrapping round the rear corners with a light bar between them. Grilles, intakes and the
diffuser are the body's black (the game draws front-facing black as mesh).
"""
import sys, os, math
import bpy, bmesh
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
PREV = args[1] if len(args) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
K.PREFIX = 'car_sedan_'

L, HW, H, WB, R = 4.85, 0.92, 1.45, 2.83, 0.33
ZF, ZR = L / 2, -L / 2
AXLES = (WB / 2, -WB / 2)
ARCH = R + 0.05
PAINT = (1.0, 1.0, 1.0)
BLACK = (0.035, 0.035, 0.038)
GLOSSBLK = (0.02, 0.02, 0.022)


def ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def spline(pts, x):
    """monotone-ish Catmull-Rom through (x, y) points sorted by x"""
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        if pts[i][0] <= x <= pts[i + 1][0]:
            p0 = pts[max(0, i - 1)]
            p1, p2 = pts[i], pts[i + 1]
            p3 = pts[min(len(pts) - 1, i + 2)]
            t = (x - p1[0]) / (p2[0] - p1[0])
            m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0])
            m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0])
            t2, t3 = t * t, t * t * t
            return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2


# ---------------------------------------------------------------- profiles
TOP = [(-2.425, 0.86), (-2.405, 0.95), (-2.36, 1.005), (-2.2, 1.035), (-1.8, 1.04), (-1.5, 1.03), (-0.6, 1.0), (0.3, 0.985),
       (0.92, 0.965), (1.3, 0.93), (1.8, 0.89), (2.15, 0.85), (2.32, 0.82), (2.4, 0.78), (2.425, 0.72)]


def ytop(z):
    return spline(TOP, z)


def ybot(z):
    y = 0.2
    if z > AXLES[0] + 0.4:
        y += (z - AXLES[0] - 0.4) * 0.22
    if z < AXLES[1] - 0.4:
        y += (AXLES[1] - 0.4 - z) * 0.28
    return y


def half_w(z):
    w = HW - 0.004
    # a little more over the wheels, a little less mid-door
    for a in AXLES:
        w += 0.008 * math.exp(-((z - a) / 0.55) ** 2)
    f0 = ZF - 0.62
    if z > f0:
        f = min(1.0, (z - f0) / (ZF - f0))
        w *= (1 - f ** 3.0) ** (1 / 3.0)
    r0 = ZR + 0.5
    if z < r0:
        f = min(1.0, (r0 - z) / (r0 - ZR))
        w *= (1 - f ** 2.8) ** (1 / 2.8)
    return max(w, 0.0)


def section(z):
    """the half section at z: list of (x, y) from the bottom centre to the top centre"""
    w, yb, yt = half_w(z), ybot(z), ytop(z)
    ysh = yt - (0.115 if z > -1.3 else 0.13)
    ysill = yb + 0.12
    ymid = (ysill + ysh) / 2 - 0.03
    pts = [
        (0.0, yb), (0.5, yb), (0.84, yb + 0.004), (0.93, yb + 0.025), (0.97, yb + 0.07), (0.985, ysill),
        (0.991, ysill + 0.035), (0.995, ysill + 0.07), (0.998, (ysill + ymid) / 2 + 0.035), (1.0, ymid),
        (0.999, ymid + (ysh - ymid) * 0.3), (0.998, (ymid + ysh) / 2), (0.996, ymid + (ysh - ymid) * 0.72), (0.993, ysh - 0.06), (0.99, ysh - 0.03),
        (0.988, ysh - 0.012), (0.985, ysh), (0.975, ysh + 0.02), (0.962, ysh + 0.045), (0.945, yt - 0.03),
        (0.925, yt - 0.014), (0.9, yt - 0.005), (0.86, yt), (0.75, yt + 0.008), (0.6, yt + 0.014), (0.42, yt + 0.019),
        (0.22, yt + 0.022), (0.0, yt + 0.023),
    ]
    return [(px * w, py) for px, py in pts]


# stations: dense at the ends (the nose and tail are turned in a few cm) and round the lamps
def stations():
    n = 150
    zs = [ZR + (ZF - ZR) * (0.62 * (i / n) + 0.38 * (0.5 - 0.5 * math.cos(math.pi * i / n))) for i in range(n + 1)]
    zs[0], zs[-1] = ZR, ZF
    return zs


# ---------------------------------------------------------------- cabin (greenhouse) profile
ZW0, ZWR, ZRR, ZR0 = 0.92, 0.1, -0.86, -1.5
YROOF = 1.445


def ycen(z):
    if z >= ZW0:
        return ytop(z)
    if z >= ZWR:
        t = (ZW0 - z) / (ZW0 - ZWR)
        t = 1 - (1 - t) ** 1.45
        return ytop(ZW0) + (YROOF - ytop(ZW0)) * t
    if z >= ZRR:
        m = (ZWR + ZRR) / 2
        return YROOF - 0.018 * ((z - m) / ((ZWR - ZRR) / 2)) ** 2 + 0.018 * 0.0
    t = (ZRR - z) / (ZRR - ZR0)
    y0 = YROOF - 0.018
    return ytop(ZR0) + (y0 - ytop(ZR0)) * (1 - t ** 1.7)


def gh_point(z, part, s):
    """the cabin surface: part 0 = the side (s 0 belt .. 1 roof edge), part 1 = the top (s 0 roof edge .. 1 centre)"""
    yt = ytop(z)
    yc = ycen(z)
    h = max(0.0, yc - yt)
    hf = min(1.0, h / max(1e-4, YROOF - yt))
    yre = yt + max(0.0, h - 0.05 * min(1.0, h / 0.2))
    wb = half_w(z) * 0.86
    wre = wb - 0.16 * hf
    if part == 0:
        return (wb + (wre - wb) * s ** 1.12, yt + (yre - yt) * s)
    x = wre * (1 - s)
    y = yre + (yc - yre) * (1 - (1 - s) ** 2.2)
    return (x, y)


# window domains in (z, part, s)
SEAL = 0.028
WS = dict(z0=ZWR + 0.05, z1=ZW0 - 0.04, s0=0.08)          # windscreen: top part, s >= s0
RW = dict(z0=ZR0 + 0.05, z1=ZRR - 0.05, s0=0.09)          # rear window
SIDE = [dict(z0=-0.12, z1=0.74, s0=0.07, s1=0.9), dict(z0=-1.02, z1=-0.22, s0=0.07, s1=0.9)]
BPIL = (-0.22, -0.12)


def cabin_class(z, part, s):
    """'glass', 'seal', 'bpillar' or 'paint' for a cabin cell centre"""
    if part == 1:
        for d in (WS, RW):
            if d['z0'] <= z <= d['z1'] and s >= d['s0']:
                return 'glass'
            if d['z0'] - SEAL <= z <= d['z1'] + SEAL and s >= d['s0'] - 0.04:
                return 'seal'
        return 'paint'
    for d in SIDE:
        if d['z0'] <= z <= d['z1'] and d['s0'] <= s <= d['s1']:
            return 'glass'
    if BPIL[0] <= z <= BPIL[1] and 0.03 <= s <= 0.96:
        return 'bpillar'
    for d in SIDE:
        if d['z0'] - SEAL <= z <= d['z1'] + SEAL and d['s0'] - 0.05 <= s <= d['s1'] + 0.05:
            return 'seal'
    return 'paint'


# ---------------------------------------------------------------- mesh helpers
class Mesh:
    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def quad(self, a, b, c, d, col):
        i = len(self.v)
        self.v += [a, b, c, d]
        self.f.append((i, i + 1, i + 2, i + 3))
        self.c.append(col)

    def make(self, name, smooth_ang=22):
        me = bpy.data.meshes.new(name)
        me.from_pydata([K.G(*p) for p in self.v], [], self.f)
        me.update()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for poly, col in zip(me.polygons, self.c):
            for li in poly.loop_indices:
                a.data[li].color = (*col, 1.0)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=0.0004)
        bpy.ops.mesh.dissolve_degenerate(threshold=0.0004)
        bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_ang))
        o.select_set(False)
        return o


# ---------------------------------------------------------------- lower body grid
ZS = stations()
GRID = [section(z) for z in ZS]
NS = len(GRID[0])


def in_arch(z, y):
    for a in AXLES:
        if (z - a) ** 2 + (y - R) ** 2 < ARCH ** 2:
            return a
    return None


def snap_arch(z, x, y):
    """move side vertices inside a wheel arch onto its edge"""
    a = in_arch(z, y)
    if a is None or y < 0.12 or abs(x) < HW * 0.62:
        return (z, x, y), False
    dz, dy = z - a, y - R
    if dy > 0:
        d = math.hypot(dz, dy)
        k = ARCH / max(d, 1e-5)
        return (a + dz * k, x, R + dy * k), True
    dzz = math.sqrt(max(0.0, ARCH ** 2 - dy * dy))
    return (a + (dzz if dz >= 0 else -dzz), x, y), True


def head_lamp(x, y, z):
    ax = abs(x)
    if z < ZF - 0.34 or ax < 0.43:
        return False
    # a swept lamp: taller at the outer corner, its top following the hood's edge
    t = (ax - 0.43) / 0.47
    lo = 0.655 + 0.02 * t
    hi = ytop(z) - 0.03 - 0.02 * (1 - t)
    return lo <= y <= hi and t <= 1.0


def tail_lamp(x, y, z):
    ax = abs(x)
    if z > ZR + 0.26:
        return False
    yt = ytop(z)
    if ax > 0.34:
        return yt - 0.14 <= y <= yt - 0.035
    # the light bar across the boot lid's lip
    return z < ZR + 0.05 and yt - 0.1 <= y <= yt - 0.075


def body_black(x, y, z, n):
    ax = abs(x)
    if y < ybot(z) + 0.03:
        return True  # underbody
    if z < ZR + 0.25 and y < 0.43 and n[2] < -0.3:
        return True  # diffuser
    return False


body = Mesh()
heads = Mesh()
tails = Mesh()
glass = Mesh()


def orient(pts, centre):
    """wind a quad so its normal points away from centre"""
    n = face_normal(pts)
    c = Vector([sum(p[k] for p in pts) / 4 for k in range(3)])
    if n.dot(c - Vector(centre)) < 0:
        pts = [pts[0], pts[3], pts[2], pts[1]]
    return pts


def face_normal(p):
    a, b, c = Vector(p[0]), Vector(p[1]), Vector(p[2])
    n = (b - a).cross(c - a)
    return n.normalized() if n.length > 1e-9 else Vector((0, 0, 0))


for side in (1, -1):
    for i in range(len(ZS) - 1):
        za, zb = ZS[i], ZS[i + 1]
        for j in range(NS - 1):
            # skip the top under the cabin
            zc = (za + zb) / 2
            if j >= 22 and ZR0 + 0.01 < zc < ZW0 - 0.01:
                continue
            pts, moved = [], []
            for (z, (x, y)) in ((za, GRID[i][j]), (zb, GRID[i + 1][j]), (zb, GRID[i + 1][j + 1]), (za, GRID[i][j + 1])):
                (z2, x2, y2), m = snap_arch(z, x, y)
                pts.append((side * x2, y2, z2))
                moved.append(m)
            if all(moved):
                continue
            pts = orient(pts, (0.0, 0.62, max(-1.7, min(1.7, (za + zb) / 2))))
            cx = sum(p[0] for p in pts) / 4
            cy = sum(p[1] for p in pts) / 4
            cz = sum(p[2] for p in pts) / 4
            n = face_normal(pts)
            body.quad(*pts, BLACK if body_black(cx, cy, cz, n) else PAINT)

# the wheel wells: a dark liner round the top of each arch
for a in AXLES:
    for side in (1, -1):
        N = 28
        for k in range(N):
            t0 = math.radians(-12 + 204 * k / N)
            t1 = math.radians(-12 + 204 * (k + 1) / N)
            p0 = (a + ARCH * math.cos(t0), R + ARCH * math.sin(t0))
            p1 = (a + ARCH * math.cos(t1), R + ARCH * math.sin(t1))
            xo = half_w(a) * 0.995
            xi = xo - 0.34
            q = [(side * xo, p0[1], p0[0]), (side * xo, p1[1], p1[0]), (side * xi, p1[1], p1[0]), (side * xi, p0[1], p0[0])]
            # facing down and out of the arch, toward the wheel
            q = orient(q, (side * (xo - 0.17), R + ARCH * 3, a))
            body.quad(*q, BLACK)

# the inner wall of each wheel well, closing the arch off from the body's inside
for a in AXLES:
    for side in (1, -1):
        xi = side * (half_w(a) * 0.995 - 0.34)
        N = 28
        for k in range(N):
            t0 = math.radians(-12 + 204 * k / N)
            t1 = math.radians(-12 + 204 * (k + 1) / N)
            p0 = (a + ARCH * math.cos(t0), R + ARCH * math.sin(t0))
            p1 = (a + ARCH * math.cos(t1), R + ARCH * math.sin(t1))
            q = [(xi, R - 0.02, a), (xi, R - 0.02, a), (xi, p1[1], p1[0]), (xi, p0[1], p0[0])]
            q = [(xi, max(0.1, R - ARCH * 0.2), a), (xi, max(0.1, R - ARCH * 0.2), a + 0.0001), (xi, p1[1], p1[0]), (xi, p0[1], p0[0])]
            q = orient(q, (xi - side, R, a))
            body.quad(*q, BLACK)


def surf_x(z, y):
    """x of the body's side surface at station z and height y (0 if y is above or below the side)"""
    sec = section(z)[3:19]
    for (x0, y0), (x1, y1) in zip(sec, sec[1:]):
        if y0 <= y <= y1 and y1 > y0:
            return x0 + (x1 - x0) * (y - y0) / (y1 - y0)
    return 0.0


def end_z(x, y, front):
    """the z where the nose (or tail) surface passes through (x, y): bisection toward the end"""
    lo, hi = (ZF - 0.7, ZF) if front else (ZR + 0.7, ZR)
    if surf_x(lo, y) < x:
        return lo
    for _ in range(40):
        m = (lo + hi) / 2
        if surf_x(m, y) >= x:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


def end_panel(mesh, pts_fn, nu, nv, col, front, off, mirror=True):
    """a panel on the nose or tail: pts_fn(u, v) -> (x, y) with u 0..1 across, v 0..1 up"""
    sides = (1, -1) if mirror else (1,)
    for sd in sides:
        for i in range(nu):
            for j in range(nv):
                q = []
                for (u, v) in ((i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)):
                    x, y = pts_fn(u, v)
                    # never past the side: wrap round the corner as far as 0.7 m back, no further
                    lim = surf_x(ZF - 0.7 if front else ZR + 0.7, y) * 0.985
                    x = max(-lim, min(lim, x))
                    z = end_z(abs(x), y, front)
                    # out along the surface's rough normal: forward at the middle, sideways at the corner
                    k = min(1.0, abs(x) / max(0.05, half_w(z)))
                    nz = (1.0 if front else -1.0) * (1 - k ** 4)
                    nx = (k ** 4) * (1 if x >= 0 else -1)
                    q.append((sd * (x + nx * off), y, z + nz * off))
                q = orient(q, (0.0, 0.62, 0.0))
                mesh.quad(*q, col)


trimE = Mesh()
# lower grille: a wide trapezoid, its corners rounded off
end_panel(trimE, lambda u, v: (0.5 * (u * 2 - 1) * (0.92 + 0.08 * v), 0.375 + 0.15 * v), 24, 4, BLACK, True, 0.003, mirror=False)
# the slim upper grille between the lamps
end_panel(trimE, lambda u, v: (0.37 * (u * 2 - 1), 0.612 + 0.04 * v), 18, 2, BLACK, True, 0.003, mirror=False)
# corner intakes, slanted
end_panel(trimE, lambda u, v: (0.6 + 0.18 * u + 0.03 * v, 0.39 + 0.09 * v - 0.02 * u), 6, 3, BLACK, True, 0.003)
# headlamps: swept, narrow at the middle, taller at the corner; a black bezel just larger behind each
lamp = lambda u, v, e=0.0: (0.38 - e + (0.5 + 2 * e) * u, (0.66 + 0.012 * u - e) + ((0.075 + 0.03 * u + 2 * e) * v))
end_panel(trimE, lambda u, v: lamp(u, v, 0.012), 14, 3, GLOSSBLK, True, 0.002)
end_panel(heads, lambda u, v: lamp(u, v), 14, 3, (1.0, 0.97, 0.9), True, 0.0045)
# fog lamps in the intakes
end_panel(heads, lambda u, v: (0.66 + 0.08 * u, 0.415 + 0.03 * v), 4, 2, (0.95, 0.95, 0.92), True, 0.006)
# tail lamps round the rear corners and a light bar between them
YT = ytop(ZR + 0.1)
tl = lambda u, v, e=0.0: (0.36 - e + (0.54 + 2 * e) * u, YT - 0.15 - e + (0.1 + 0.02 * u + 2 * e) * v)
end_panel(trimE, lambda u, v: tl(u, v, 0.01), 16, 3, GLOSSBLK, False, 0.002)
end_panel(tails, lambda u, v: tl(u, v), 16, 3, (0.8, 0.03, 0.02), False, 0.0045)
end_panel(tails, lambda u, v: (0.36 * (u * 2 - 1), YT - 0.09 + 0.018 * v), 16, 1, (0.8, 0.03, 0.02), False, 0.004, mirror=False)
# the diffuser's fins and the reflectors low on the bumper corners
end_panel(tails, lambda u, v: (0.62 + 0.14 * u, 0.48 + 0.025 * v), 4, 1, (0.7, 0.04, 0.03), False, 0.004)

# ---------------------------------------------------------------- the cabin
GZ = sorted(set([ZR0, ZW0, WS['z0'], WS['z1'], RW['z0'], RW['z1'], BPIL[0], BPIL[1]]
               + [d[k] for d in SIDE for k in ('z0', 'z1')]
               + [d[k] + e for d in SIDE for k, e in (('z0', -SEAL), ('z1', SEAL))]
               + [WS['z0'] - SEAL, WS['z1'] + SEAL, RW['z0'] - SEAL, RW['z1'] + SEAL]
               + [ZR0 + (ZW0 - ZR0) * k / 70 for k in range(71)]))
GZ = [z for z in GZ if ZR0 <= z <= ZW0]
S0 = sorted(set([0.0, 0.03, 0.02, 0.07, 0.9, 0.95, 0.96, 1.0] + [0.07 + 0.83 * k / 8 for k in range(9)]))
S1 = sorted(set([0.0, 0.04, 0.05, 0.08, 0.09, 0.13, 0.2, 0.3, 0.42, 0.56, 0.7, 0.85, 1.0]))

for side in (1, -1):
    for part, SG in ((0, S0), (1, S1)):
        for i in range(len(GZ) - 1):
            za, zb = GZ[i], GZ[i + 1]
            for j in range(len(SG) - 1):
                sa, sb = SG[j], SG[j + 1]
                cls = cabin_class((za + zb) / 2, part, (sa + sb) / 2)
                P = lambda z, s: (lambda xy: (side * xy[0], xy[1], z))(gh_point(z, part, s))
                pts = [P(za, sa), P(zb, sa), P(zb, sb), P(za, sb)]
                if face_normal(pts).length < 0.5:
                    continue
                pts = orient(pts, (0.0, 0.9, max(-0.75, min(0.0, (za + zb) / 2))))
                if cls == 'glass':
                    n = face_normal(pts)
                    off = [(p[0] + n[0] * 0.003, p[1] + n[1] * 0.003, p[2] + n[2] * 0.003) for p in pts]
                    glass.quad(*off, (0.1, 0.115, 0.125))
                    continue
                body.quad(*pts, {'seal': BLACK, 'bpillar': GLOSSBLK, 'paint': PAINT}[cls])

bodyO = body.make('bodyloft')
K.parts.append(bodyO)
# mirrors: a painted cap on a black arm at the front of each door
zm = 0.4
for s in (-1, 1):
    xm = half_w(zm) * 0.86 + 0.13
    K.soft((0.2, 0.12, 0.1), (s * xm, ytop(zm) + 0.12, zm - 0.02), PAINT, bev=0.4, lv=2, taper=(0.85, 0.9))
    K.box((0.12, 0.03, 0.06), (s * (xm - 0.1), ytop(zm) + 0.08, zm), BLACK, bevel=0.01)
# a shark-fin aerial
K.soft((0.06, 0.06, 0.2), (0, YROOF + 0.02, ZRR + 0.08), PAINT, bev=0.45, lv=2, taper=(0.4, 0.3))
for o in K.parts:
    if o is not bodyO:
        K.smooth(o, 40)
bodyFinal = K.build('body')

# ---------------------------------------------------------------- trim: separate parts in their own colours
CHROME, PLATE, INK = (0.62, 0.63, 0.65), (0.86, 0.86, 0.84), (0.08, 0.12, 0.3)
for s in (-1, 1):
    # door handles, flush, in a chrome strip
    for zh in (0.05, -0.68):
        x = half_w(zh) * 0.998 + 0.004
        K.box((0.012, 0.025, 0.17), (s * x, ytop(zh) - 0.2, zh), CHROME, bevel=0.006)
    # the chrome strip along the bottom of the side windows
    pts = []
    for k in range(13):
        z = 0.36 + (-1.05 - 0.36) * k / 12
        x, y = gh_point(z, 0, 0.0)
        pts.append((s * (x + 0.006), y + 0.008, z))
    K.path(pts, 0.007, CHROME, sides=6)
# number plates, front and back, with a band of dark lettering
for zp, yp, sgn in ((ZF + 0.004, 0.47, 1), (ZR - 0.004, 0.62, -1)):
    K.box((0.52, 0.11, 0.008), (0, yp, zp + sgn * 0.006), PLATE, bevel=0.004)
    K.box((0.4, 0.05, 0.004), (0, yp - 0.005, zp + sgn * 0.011), INK, bevel=0.0)
# wipers lying at the base of the windscreen
for xw in (-0.35, 0.25):
    z0 = ZW0 - 0.06
    K.path([(xw, ytop(z0) + 0.03, z0), (xw + 0.55, ytop(z0) + 0.06, z0 - 0.06)], 0.008, BLACK, sides=5)
# badges
K.cyl(0.04, 0.04, 0.01, (0, 0.63, ZF - 0.005), CHROME, seg=16, axis='z')
K.cyl(0.035, 0.035, 0.01, (0, ytop(ZR + 0.02) - 0.06, ZR + 0.003), CHROME, seg=16, axis='z')
trimEO = trimE.make('trimend', 50)
K.parts.append(trimEO)
trim = K.build('trim')

gO = glass.make('car_sedan_glass', 60)
hO = heads.make('car_sedan_heads', 60)
tO = tails.make('car_sedan_tails', 60)

for o in [bodyFinal, trim, gO, hO, tO]:
    o.data.calc_loop_triangles()
    print('tris', o.name, len(o.data.loop_triangles))
if PREV:
    K.render_preview(PREV, 'sedan_hd', [], [('fq', (4.2, -5.2, 1.6), (0, 0, 0.6)), ('rq', (-4.0, 5.0, 1.8), (0, 0, 0.6)), ('side', (6.5, 0.0, 1.0), (0, 0, 0.7))])
K.export(OUT)
print('exported', OUT)
