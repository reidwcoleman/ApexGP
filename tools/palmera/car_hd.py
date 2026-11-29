"""Palmera's detailed car bodies, modelled for close-up: all original designs.

Run: blender -b --python tools/palmera/car_hd.py -- <out.glb> <id,id,...> [preview_dir]

For each id in SPECS writes car_<id>_body / _glass / _heads / _tails / _trim in the kit's frame (game
x right, y up, z forward, ground at y = 0; the sizes in carKit.ts BODY) so the game's loader takes
them like the other kit bodies. Vertex colours: white = paint, dark = trim.
  sedan   - the 'Marlin', a mid-size four-door with a fastback rear window
  compact - a five-door hatch: short hood, steep tailgate
  suv     - a tall five-door: upright screen, three side windows, a big grille, vertical tail lamps
  gwagon  - a square off-roader: near-vertical screen and tailgate, flat roof, three side windows
  muscle  - a long-hooded two-door fastback with one long side window and a full-width tail bar
  super   - a mid-engined wedge: low nose, the cabin far forward, a long engine cover, a thin tail bar
  coupe   - a compact two-door GT with a fastback and a short tail
  pickup  - a crew-cab pickup: tall square nose, a lined load bed behind the cab
  van     - a high-roofed cargo van: short hood, a raked screen, the box flush with the body
  police / policeSuv - the cruiser (a long sedan) and the patrol SUV, with navy doors, a light bar
            and a push bar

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
IDS = args[1].split(',') if len(args) > 1 else ['sedan']
PREV = args[2] if len(args) > 2 else None
bpy.ops.wm.read_factory_settings(use_empty=True)

SPECS = {
    'sedan': dict(
        CREASE=0.7,
        L=4.85, HW=0.92, H=1.45, WB=2.83, R=0.33,
        TOP=[(-2.425, 0.86), (-2.405, 0.95), (-2.36, 1.005), (-2.2, 1.035), (-1.8, 1.04), (-1.5, 1.03), (-0.6, 1.0), (0.3, 0.985),
             (0.92, 0.965), (1.3, 0.93), (1.8, 0.89), (2.15, 0.85), (2.32, 0.82), (2.4, 0.78), (2.425, 0.72)],
        YB=0.2, RISE_F=0.22, RISE_R=0.28, FRONT_RND=(0.62, 3.0), REAR_RND=(0.5, 2.8),
        CAB=(0.92, 0.1, -0.86, -1.5), YROOF=1.445, TUMBLE=0.16, RAKE=1.45, BACK=1.7,
        SIDE=[(-0.12, 0.74), (-1.02, -0.22)], PILLARS=[(-0.22, -0.12)],
        HEAD=(0.38, 0.5, 0.66, 0.075), TAIL=(0.36, 0.54, 0.15, 0.1), BAR=True,
        GRILLE=(0.5, 0.375, 0.15), UPPER=(0.37, 0.612, 0.04), INTAKE=(0.6, 0.39), PLATES=(0.47, 0.62),
        MIRROR=0.4, HANDLES=(0.05, -0.68), BELT=(0.36, -1.05), FIN=-0.78),
    'compact': dict(
        DRL='bar',
        EXH='single',
        L=4.3, HW=0.89, H=1.46, WB=2.64, R=0.31,
        TOP=[(-2.15, 0.9), (-2.135, 0.98), (-2.1, 1.0), (-2.0, 1.005), (-1.6, 1.0), (-0.6, 0.99), (0.2, 0.975),
             (0.8, 0.955), (1.2, 0.92), (1.65, 0.875), (1.95, 0.835), (2.08, 0.79), (2.13, 0.75), (2.15, 0.7)],
        YB=0.19, RISE_F=0.22, RISE_R=0.3, FRONT_RND=(0.55, 3.0), REAR_RND=(0.4, 3.2),
        CAB=(0.82, 0.12, -1.55, -2.04), YROOF=1.455, TUMBLE=0.15, RAKE=1.4, BACK=1.25,
        SIDE=[(-0.1, 0.64), (-1.3, -0.2)], PILLARS=[(-0.2, -0.1)],
        HEAD=(0.36, 0.48, 0.66, 0.08), TAIL=(0.4, 0.46, 0.2, 0.13), BAR=False,
        GRILLE=(0.46, 0.38, 0.14), UPPER=(0.33, 0.62, 0.035), INTAKE=(0.56, 0.4), PLATES=(0.47, 0.66),
        MIRROR=0.32, HANDLES=(0.0, -0.75), BELT=(0.3, -1.3), FIN=-1.3, TAILGATE=True),
    'suv': dict(
        CROWN=2.0, CREASE=1.0,
        DRL='L', SURROUND=True,
        L=4.95, HW=0.99, H=1.78, WB=2.95, R=0.38,
        TOP=[(-2.475, 1.0), (-2.46, 1.08), (-2.43, 1.12), (-2.3, 1.13), (-1.6, 1.14), (-0.6, 1.13), (0.4, 1.12),
             (1.05, 1.115), (1.5, 1.105), (1.95, 1.09), (2.25, 1.07), (2.4, 1.05), (2.455, 1.02), (2.475, 0.97)],
        YB=0.3, RISE_F=0.25, RISE_R=0.3, FRONT_RND=(0.5, 3.6), REAR_RND=(0.3, 3.6),
        CAB=(1.05, 0.38, -1.95, -2.38), YROOF=1.765, TUMBLE=0.13, RAKE=1.25, BACK=0.5,
        SIDE=[(0.02, 0.9), (-0.92, -0.08), (-1.86, -1.02)], PILLARS=[(-0.08, 0.02), (-1.02, -0.92)],
        HEAD=(0.44, 0.5, 0.88, 0.075), TAIL=(0.66, 0.3, 0.42, 0.34), BAR=False,
        GRILLE=(0.55, 0.47, 0.18), UPPER=(0.42, 0.72, 0.15), INTAKE=(0.66, 0.5), PLATES=(0.6, 0.85),
        MIRROR=0.55, HANDLES=(0.2, -0.7), BELT=(0.95, -1.9), FIN=-1.55, CLAD=True, RAILS=True),
    'gwagon': dict(
        CROWN=0.7,
        DRL='C', SURROUND=True,
        L=4.85, HW=0.99, H=1.97, WB=2.89, R=0.39,
        TOP=[(-2.425, 1.12), (-2.415, 1.17), (-2.39, 1.19), (-2.2, 1.2), (-1.0, 1.2), (0.0, 1.2), (0.9, 1.2),
             (1.6, 1.19), (2.2, 1.17), (2.38, 1.15), (2.415, 1.12), (2.425, 1.08)],
        YB=0.34, RISE_F=0.2, RISE_R=0.2, FRONT_RND=(0.22, 6.0), REAR_RND=(0.18, 6.0),
        CAB=(0.95, 0.66, -2.26, -2.36), YROOF=1.955, TUMBLE=0.05, RAKE=1.0, BACK=1.0,
        SIDE=[(0.04, 0.86), (-0.98, -0.06), (-2.16, -1.08)], PILLARS=[(-0.06, 0.04), (-1.08, -0.98)],
        HEAD=(0.56, 0.3, 0.9, 0.13), TAIL=(0.76, 0.2, 0.62, 0.4), BAR=False,
        GRILLE=(0.52, 0.58, 0.24), UPPER=(0.48, 0.92, 0.17), INTAKE=(0.66, 0.46), PLATES=(0.62, 0.78),
        MIRROR=0.75, HANDLES=(0.35, -0.62), BELT=(0.85, -2.15), FIN=-1.7, CLAD=True, RAILS=True),
    'muscle': dict(
        CREASE=1.0,
        DRL=None,
        L=4.92, HW=0.98, H=1.34, WB=2.86, R=0.36,
        TOP=[(-2.46, 0.9), (-2.445, 0.97), (-2.4, 1.0), (-2.1, 1.01), (-1.6, 1.0), (-1.0, 0.975), (-0.3, 0.93),
             (0.6, 0.905), (1.2, 0.87), (1.8, 0.82), (2.2, 0.78), (2.4, 0.75), (2.45, 0.72), (2.46, 0.68)],
        YB=0.17, RISE_F=0.2, RISE_R=0.25, FRONT_RND=(0.45, 4.0), REAR_RND=(0.35, 4.0),
        CAB=(0.58, -0.22, -0.72, -1.62), YROOF=1.33, TUMBLE=0.22, RAKE=1.5, BACK=1.35,
        SIDE=[(-1.18, 0.48)], PILLARS=[],
        HEAD=(0.42, 0.46, 0.6, 0.065), TAIL=(0.22, 0.68, 0.13, 0.075), BAR=True,
        GRILLE=(0.56, 0.36, 0.13), UPPER=(0.4, 0.55, 0.08), INTAKE=(0.64, 0.35), PLATES=(0.44, 0.62),
        MIRROR=0.32, HANDLES=(-0.32,), BELT=(0.45, -1.2), FIN=-0.6),
    'super': dict(
        EXH='quad',
        L=4.62, HW=1.01, H=1.14, WB=2.7, R=0.36,
        TOP=[(-2.31, 0.84), (-2.295, 0.92), (-2.25, 0.96), (-2.0, 0.985), (-1.7, 0.975), (-1.2, 0.93), (-0.4, 0.86),
             (0.3, 0.8), (0.75, 0.8), (1.1, 0.835), (1.4, 0.84), (1.75, 0.8), (2.05, 0.7), (2.22, 0.645), (2.3, 0.61), (2.31, 0.57)],
        YB=0.13, RISE_F=0.15, RISE_R=0.22, FRONT_RND=(0.55, 2.6), REAR_RND=(0.3, 3.5),
        CAB=(0.78, 0.02, -0.42, -1.72), YROOF=1.13, TUMBLE=0.26, RAKE=1.6, BACK=1.15,
        SIDE=[(-0.56, 0.56)], PILLARS=[],
        HEAD=(0.46, 0.44, 0.53, 0.05), TAIL=(0.2, 0.74, 0.11, 0.05), BAR=True,
        GRILLE=(0.6, 0.24, 0.11), UPPER=(0.3, 0.44, 0.035), INTAKE=(0.62, 0.25), PLATES=(0.34, 0.5),
        MIRROR=0.48, HANDLES=(-0.22,), BELT=(0.55, -0.62), FIN=-0.25),
    'coupe': dict(
        DRL='L',
        L=4.52, HW=0.95, H=1.3, WB=2.45, R=0.34,
        TOP=[(-2.26, 0.88), (-2.245, 0.95), (-2.2, 0.985), (-1.9, 1.0), (-1.5, 0.99), (-0.9, 0.96), (-0.2, 0.93),
             (0.7, 0.905), (1.2, 0.87), (1.7, 0.82), (2.05, 0.77), (2.2, 0.74), (2.25, 0.71), (2.26, 0.67)],
        YB=0.16, RISE_F=0.2, RISE_R=0.26, FRONT_RND=(0.5, 3.0), REAR_RND=(0.4, 3.2),
        CAB=(0.7, -0.1, -0.55, -1.42), YROOF=1.285, TUMBLE=0.2, RAKE=1.5, BACK=1.3,
        SIDE=[(-1.02, 0.45)], PILLARS=[],
        HEAD=(0.42, 0.46, 0.6, 0.065), TAIL=(0.4, 0.5, 0.14, 0.085), BAR=False,
        GRILLE=(0.5, 0.35, 0.13), UPPER=(0.34, 0.56, 0.05), INTAKE=(0.6, 0.36), PLATES=(0.44, 0.6),
        MIRROR=0.3, HANDLES=(-0.3,), BELT=(0.42, -1.05), FIN=-0.45),
    'police': dict(
        L=5.1, HW=0.95, H=1.48, WB=3.05, R=0.35,
        TOP=[(-2.55, 0.88), (-2.535, 0.97), (-2.49, 1.02), (-2.3, 1.05), (-1.9, 1.055), (-1.6, 1.045), (-0.7, 1.01), (0.3, 0.995),
             (1.0, 0.975), (1.4, 0.94), (1.9, 0.9), (2.25, 0.86), (2.42, 0.83), (2.51, 0.79), (2.55, 0.73)],
        YB=0.2, RISE_F=0.22, RISE_R=0.28, FRONT_RND=(0.6, 3.0), REAR_RND=(0.5, 3.0),
        CAB=(1.0, 0.18, -0.95, -1.62), YROOF=1.475, TUMBLE=0.15, RAKE=1.4, BACK=1.6,
        SIDE=[(-0.12, 0.82), (-1.1, -0.22)], PILLARS=[(-0.22, -0.12)],
        HEAD=(0.38, 0.52, 0.66, 0.08), TAIL=(0.36, 0.56, 0.15, 0.1), BAR=False,
        GRILLE=(0.52, 0.38, 0.15), UPPER=(0.38, 0.6, 0.05), INTAKE=(0.62, 0.39), PLATES=(0.47, 0.63),
        MIRROR=0.48, HANDLES=(0.1, -0.75), BELT=(0.44, -1.12), FIN=-1.0, LIVERY=True, LIGHTBAR=True, PUSHBAR=True),
    'pickup': dict(
        CROWN=1.8, CREASE=1.0,
        DRL='C', SURROUND=True,
        EXH='single',
        L=5.9, HW=1.015, H=1.95, WB=3.68, R=0.42,
        TOP=[(-2.95, 1.12), (-2.94, 1.17), (-2.9, 1.2), (-2.0, 1.21), (-1.0, 1.22), (-0.45, 1.22), (0.5, 1.22),
             (1.25, 1.215), (1.8, 1.2), (2.3, 1.18), (2.7, 1.15), (2.88, 1.11), (2.94, 1.06), (2.95, 1.0)],
        YB=0.38, RISE_F=0.22, RISE_R=0.2, FRONT_RND=(0.32, 5.0), REAR_RND=(0.14, 6.0),
        CAB=(1.25, 0.58, -0.28, -0.42), YROOF=1.93, TUMBLE=0.07, RAKE=1.2, BACK=1.0,
        SIDE=[(0.14, 1.06), (-0.34, 0.04)], PILLARS=[(0.04, 0.14)],
        HEAD=(0.53, 0.42, 0.95, 0.11), TAIL=(0.88, 0.12, 0.5, 0.36), BAR=False,
        GRILLE=(0.62, 0.55, 0.3), UPPER=(0.48, 0.92, 0.17), INTAKE=(0.74, 0.5), PLATES=(0.62, 0.74),
        MIRROR=1.05, HANDLES=(0.62, -0.12), BELT=(1.1, -0.36), FIN=None, CLAD=True, BED=(-0.56, -2.86, 0.84)),
    'van': dict(
        CROWN=1.6,
        DRL='bar',
        EXH='single',
        L=5.4, HW=1.025, H=2.35, WB=3.13, R=0.37,
        # a short, near-flat hood ending in a tall square nose (it ran down to a low rounded dome)
        TOP=[(-2.7, 1.08), (-2.69, 1.12), (-2.66, 1.14), (-2.0, 1.15), (0.0, 1.15), (1.9, 1.15),
             (2.2, 1.135), (2.45, 1.105), (2.6, 1.07), (2.67, 1.03), (2.7, 0.97)],
        YB=0.3, RISE_F=0.1, RISE_R=0.15, FRONT_RND=(0.28, 4.6), REAR_RND=(0.12, 6.0),
        CAB=(1.9, 1.12, -2.6, -2.68), YROOF=2.33, TUMBLE=0.04, RAKE=1.35, BACK=1.0, GH_W=0.95,
        SIDE=[(0.62, 1.55)], PILLARS=[],
        HEAD=(0.52, 0.4, 0.8, 0.13), TAIL=(0.88, 0.12, 0.46, 0.36), BAR=False,
        GRILLE=(0.6, 0.5, 0.26), UPPER=(0.48, 0.84, 0.1), INTAKE=(0.74, 0.4), PLATES=(0.56, 0.62),
        MIRROR=1.75, HANDLES=(1.05,), BELT=(1.85, 0.58), FIN=None),
}


def _scaled(src, L, HW, H, WB, R, **kw):
    """another model from one's numbers, stretched along the car to a new length"""
    sp = dict(SPECS[src])
    k = L / sp['L']
    sp.update(L=L, HW=HW, H=H, WB=WB, R=R)
    sp['TOP'] = [(z * k, y) for z, y in sp['TOP']]
    sp['CAB'] = tuple(z * k for z in sp['CAB'])
    sp['SIDE'] = [(a * k, b * k) for a, b in sp['SIDE']]
    sp['PILLARS'] = [(a * k, b * k) for a, b in sp['PILLARS']]
    sp['BELT'] = tuple(z * k for z in sp['BELT'])
    sp.update(kw)
    return sp


SPECS['policeSuv'] = _scaled('suv', 5.05, 1.0, 1.8, 3.02, 0.38, YROOF=1.785, RAILS=False, LIVERY=True, LIGHTBAR=True, PUSHBAR=True)


def use(cid):
    """make one model's numbers the current ones (the functions below read them as globals)"""
    sp = SPECS[cid]
    g = globals()
    g.update(sp)
    g['CID'] = cid
    g['ZF'], g['ZR'] = sp['L'] / 2, -sp['L'] / 2
    g['AXLES'] = (sp['WB'] / 2, -sp['WB'] / 2)
    g['ARCH'] = sp['R'] + 0.05
    g['ZW0'], g['ZWR'], g['ZRR'], g['ZR0'] = sp['CAB']
    g['WS'] = dict(z0=g['ZWR'] + 0.05, z1=g['ZW0'] - 0.04, s0=0.08)
    g['RW'] = dict(z0=g['ZR0'] + 0.05, z1=g['ZRR'] - 0.05, s0=0.09)
    g['SIDE'] = [dict(z0=a, z1=b, s0=0.07, s1=0.9) for a, b in sp['SIDE']]
    K.PREFIX = 'car_' + cid + '_'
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


def ytop(z):
    return spline(TOP, z)


def ybot(z):
    y = YB
    if z > AXLES[0] + 0.4:
        y += (z - AXLES[0] - 0.4) * RISE_F
    if z < AXLES[1] - 0.4:
        y += (AXLES[1] - 0.4 - z) * RISE_R
    return y


def half_w(z):
    w = HW - 0.004
    # a little more over the wheels, a little less mid-door
    for a in AXLES:
        w += 0.008 * math.exp(-((z - a) / 0.55) ** 2)
    f0 = ZF - FRONT_RND[0]
    if z > f0:
        f = min(1.0, (z - f0) / (ZF - f0))
        w *= (1 - f ** FRONT_RND[1]) ** (1 / FRONT_RND[1])
    r0 = ZR + REAR_RND[0]
    if z < r0:
        f = min(1.0, (r0 - z) / (r0 - ZR))
        w *= (1 - f ** REAR_RND[1]) ** (1 / REAR_RND[1])
    return max(w, 0.0)


def section(z):
    """the half section at z: list of (x, y) from the bottom centre to the top centre"""
    w, yb, yt = half_w(z), ybot(z), ytop(z)
    ysh = yt - (0.115 if z > ZR0 + 0.2 else 0.13)
    ysill = yb + 0.12
    ymid = (ysill + ysh) / 2 - 0.03
    pts = [
        (0.0, yb), (0.5, yb), (0.84, yb + 0.004), (0.93, yb + 0.025), (0.97, yb + 0.07), (0.985, ysill),
        (0.991, ysill + 0.035), (0.995, ysill + 0.07), (0.998, (ysill + ymid) / 2 + 0.035), (1.0, ymid),
        # the shoulder's character line, 6 cm under it: a 4 mm lip whose top catches the sky as a bright
        # line and whose underside throws a thin shadow the length of the car (the flanks were one soft
        # barrel curve, a bar of soap side on)
        (0.999, ymid + (ysh - ymid) * 0.3), (0.998, (ymid + ysh) / 2), (0.9975, ysh - 0.09), (0.9985, ysh - 0.066),
        (1.0035, ysh - 0.06), (0.9945, ysh - 0.052), (0.991, ysh - 0.03),
        (0.988, ysh - 0.012), (0.985, ysh), (0.975, ysh + 0.02), (0.962, ysh + 0.045), (0.945, yt - 0.03),
        (0.925, yt - 0.014), (0.9, yt - 0.005), (0.86, yt),
    ]
    # the top's crown across the car, per model (a wide SUV's bonnet with a sedan's 2 cm crown read as a
    # flat white plank), and on some a pair of shallow creases running down the bonnet - a 6 mm ridge whose
    # top edge catches the light
    cr, ck = SPECS[CID].get('CROWN', 1.0), SPECS[CID].get('CREASE', 0.0)
    pts += [(0.75, yt + 0.008 * cr), (0.6, yt + 0.014 * cr), (0.53, yt + 0.0165 * cr),
            (0.5, yt + 0.0172 * cr + 0.006 * ck), (0.47, yt + 0.0178 * cr + 0.002 * ck), (0.42, yt + 0.019 * cr),
            (0.22, yt + 0.022 * cr), (0.0, yt + 0.023 * cr)]
    return [(px * w, py) for px, py in pts]


# stations: dense at the ends (the nose and tail are turned in a few cm) and round the lamps
def stations():
    n = 150
    zs = [ZR + (ZF - ZR) * (0.62 * (i / n) + 0.38 * (0.5 - 0.5 * math.cos(math.pi * i / n))) for i in range(n + 1)]
    zs[0], zs[-1] = ZR, ZF
    return zs


# ---------------------------------------------------------------- cabin (greenhouse) profile


def ycen(z):
    if z >= ZW0:
        return ytop(z)
    if z >= ZWR:
        t = (ZW0 - z) / (ZW0 - ZWR)
        t = 1 - (1 - t) ** RAKE
        return ytop(ZW0) + (YROOF - ytop(ZW0)) * t
    if z >= ZRR:
        m = (ZWR + ZRR) / 2
        return YROOF - 0.018 * ((z - m) / ((ZWR - ZRR) / 2)) ** 2 + 0.018 * 0.0
    t = (ZRR - z) / (ZRR - ZR0)
    y0 = YROOF - 0.018
    return ytop(ZR0) + (y0 - ytop(ZR0)) * (1 - t ** BACK)


def gh_point(z, part, s):
    """the cabin surface: part 0 = the side (s 0 belt .. 1 roof edge), part 1 = the top (s 0 roof edge .. 1 centre)"""
    yt = ytop(z)
    yc = ycen(z)
    h = max(0.0, yc - yt)
    hf = min(1.0, h / max(1e-4, YROOF - yt))
    yre = yt + max(0.0, h - 0.05 * min(1.0, h / 0.2))
    wb = half_w(z) * SPECS[CID].get('GH_W', 0.86)
    wre = wb - TUMBLE * hf
    if part == 0:
        return (wb + (wre - wb) * s ** 1.12, yt + (yre - yt) * s)
    x = wre * (1 - s)
    y = yre + (yc - yre) * (1 - (1 - s) ** 2.2)
    return (x, y)


# window domains in (z, part, s): windscreen WS and rear window RW on the top part, SIDE panes, and
# the gloss-black PILLARS between them (set by use())
SEAL = 0.028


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
    if any(a <= z <= b for a, b in PILLARS) and 0.03 <= s <= 0.96:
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


# ---------------------------------------------------------------- building one car
def door_handles():
    """each door's handle just ahead of its rear edge, from the same rule cars_seams.py cuts the shut lines
    by (the hand-placed ones had drifted onto the seams: a coupe's straddled its door's edge)"""
    if CID in ('pickup', 'van'):
        return HANDLES
    fz, rz = AXLES
    wb = fz - rz
    front_edge = fz - (R + 0.22)
    two = CID in ('coupe', 'super', 'muscle')
    rear_edge = fz - wb * 0.62 if two else rz + R + 0.18
    if two:
        return (rear_edge + 0.2,)
    b = (front_edge + rear_edge) / 2 - 0.07
    return (b + 0.2, rear_edge + 0.2)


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
    if z < ZR + 0.25 and y < YB + 0.23 and n[2] < -0.3:
        return True  # diffuser

    return False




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


def surf_x(z, y):
    """x of the body's side surface at station z and height y (0 if y is above or below the side)"""
    sec = section(z)[3:]
    for (x0, y0), (x1, y1) in zip(sec, sec[1:]):
        if y0 <= y <= y1 and y1 > y0:
            return x0 + (x1 - x0) * (y - y0) / (y1 - y0)
    return 0.0


def end_z(x, y, front):
    """the z where the nose (or tail) surface passes through (x, y): bisection toward the end"""
    lo, hi = (ZF - 0.32, ZF) if front else (ZR + 0.32, ZR)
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
                    # never past the side: round the corner as far as 0.3 m back, no further
                    lim = surf_x(ZF - 0.3 if front else ZR + 0.3, y) * 0.975
                    x = max(-lim, min(lim, x))
                    z = end_z(abs(x), y, front)
                    # out along the surface's rough normal: forward at the middle, sideways at the corner
                    k = min(1.0, abs(x) / max(0.05, half_w(z)))
                    nz = (1.0 if front else -1.0) * (1 - k ** 4)
                    nx = (k ** 4) * (1 if x >= 0 else -1)
                    q.append((sd * (x + nx * off), y, z + nz * off))
                q = orient(q, (0.0, 0.62, 0.0))
                mesh.quad(*q, col)



def make_car(cid):
    use(cid)
    global ZS, GRID, NS, body, heads, tails, glass
    ZS = stations()
    GRID = [section(z) for z in ZS]
    NS = len(GRID[0])
    body, heads, tails, glass = Mesh(), Mesh(), Mesh(), Mesh()
    # a pickup's load bed: the stations inside it, front (cab end) first
    global BEDZ
    BEDZ = None
    if SPECS[cid].get('BED'):
        b0, b1, _ = SPECS[cid]['BED']
        inside = [z for z in ZS if b1 <= z <= b0]
        BEDZ = (max(inside), min(inside))
    # ---------------------------------------------------------------- lower body grid


    for side in (1, -1):
        for i in range(len(ZS) - 1):
            za, zb = ZS[i], ZS[i + 1]
            for j in range(NS - 1):
                # skip the top under the cabin
                zc = (za + zb) / 2
                if j >= 22 and ZR0 + 0.01 < zc < ZW0 - 0.01:
                    continue
                if BEDZ and j >= 22 and za >= BEDZ[1] - 1e-6 and zb <= BEDZ[0] + 1e-6:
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

    # the load bed: a ribbed liner floor, the sides' inner walls and the cab's back and the tailgate inside
    if BEDZ:
        yfl = SPECS[cid]['BED'][2]
        LINER = (0.08, 0.08, 0.085)
        zin = [z for z in ZS if BEDZ[1] <= z <= BEDZ[0]]
        xi = lambda z: half_w(z) * 0.86
        for za, zb in zip(zin, zin[1:]):
            for sd in (1, -1):
                q = [(sd * xi(za), ytop(za), za), (sd * xi(zb), ytop(zb), zb), (sd * xi(zb), yfl, zb), (sd * xi(za), yfl, za)]
                body.quad(*orient(q, (sd * 3.0, yfl, (za + zb) / 2)), LINER)
            for k in range(8):
                x0, x1 = -1 + 2 * k / 8, -1 + 2 * (k + 1) / 8
                q = [(x0 * xi(za), yfl, za), (x1 * xi(za), yfl, za), (x1 * xi(zb), yfl, zb), (x0 * xi(zb), yfl, zb)]
                body.quad(*orient(q, (0.0, -5.0, (za + zb) / 2)), LINER)
        for z, toward in ((BEDZ[0], -1), (BEDZ[1], 1)):
            for k in range(8):
                x0, x1 = -1 + 2 * k / 8, -1 + 2 * (k + 1) / 8
                q = [(x0 * xi(z), yfl, z), (x1 * xi(z), yfl, z), (x1 * xi(z), ytop(z), z), (x0 * xi(z), ytop(z), z)]
                body.quad(*orient(q, (0.0, yfl, z - toward * 3.0)), LINER)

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


    trimE = Mesh()
    # lower grille: a wide trapezoid, its corners rounded off
    gw, gy, gh = GRILLE
    end_panel(trimE, lambda u, v: (gw * (u * 2 - 1) * (0.92 + 0.08 * v), gy + gh * v), 24, 4, BLACK, True, 0.003, mirror=False)
    # the slim upper grille between the lamps
    uw, uy, uh = UPPER
    end_panel(trimE, lambda u, v: (uw * (u * 2 - 1), uy + uh * v), 18, max(2, int(uh / 0.02)), BLACK, True, 0.003, mirror=False)
    # slats across both grilles, standing proud of the black opening behind them: each a lit upper face
    # and a shaded lower one, so they read as bars with depth (the grilles were flat matt-black blocks).
    # Silver on the trucks and SUVs, dark gloss on the cars.
    tall = CID in ('suv', 'gwagon', 'pickup', 'van', 'policeSuv')
    s_hi, s_lo = ((0.5, 0.51, 0.53), (0.2, 0.205, 0.215)) if tall else ((0.1, 0.1, 0.105), (0.03, 0.03, 0.032))
    for (w_, y_, h_, taper) in ((gw, gy, gh, True), (uw, uy, uh, False)):
        n = int(h_ / 0.034)
        if n < 2:
            continue
        pitch = h_ / (n + 0.3)
        for k in range(n):
            ya = y_ + pitch * (k + 0.55)
            for (va, vb, col_) in ((0.0, 0.45, s_lo), (0.45, 1.0, s_hi)):
                bar = lambda u, v, ya=ya, va=va, vb=vb: (
                    w_ * 0.97 * (u * 2 - 1) * ((0.92 + 0.08 * (ya - y_) / h_) if taper else 1.0),
                    ya + 0.013 * (va + (vb - va) * v))
                end_panel(trimE, bar, 16, 1, col_, True, 0.011 + 0.003 * (va > 0), mirror=False)
    # the trucks and SUVs wear a bright surround round the lower grille, proud of the bumper
    if SPECS[CID].get('SURROUND'):
        CH = (0.62, 0.63, 0.66)
        for (yb, yh) in ((gy + gh + 0.004, 0.026), (gy - 0.03, 0.026)):
            end_panel(trimE, lambda u, v, yb=yb, yh=yh: (gw * 1.04 * (u * 2 - 1) * (0.92 + 0.08 * (yb - gy) / gh), yb + yh * v), 24, 1, CH, True, 0.014, mirror=False)
        end_panel(trimE, lambda u, v: (gw * (0.92 + 0.08 * v) * 0.985 + 0.034 * u, gy - 0.02 + (gh + 0.04) * v), 1, 6, CH, True, 0.014)
    # corner intakes, slanted
    ix, iy = INTAKE
    end_panel(trimE, lambda u, v: (ix + 0.18 * u + 0.03 * v, iy + 0.09 * v - 0.02 * u), 6, 3, BLACK, True, 0.003)
    # headlamps: swept, narrow at the middle, taller at the corner; a black bezel just larger behind each
    hx, hwid, hy, hh = HEAD
    lamp = lambda u, v, e=0.0: (hx - e + (hwid + 2 * e) * u, (hy + 0.012 * u - e) + ((hh + 0.03 * u + 2 * e) * v))
    end_panel(trimE, lambda u, v: lamp(u, v, 0.012), 14, 3, GLOSSBLK, True, 0.002)
    end_panel(heads, lambda u, v: lamp(u, v), 14, 3, (1.0, 0.97, 0.9), True, 0.0045)
    # each model's daytime-running-light signature in the lamp, standing just proud of its lens - the shape
    # that tells one maker's face from another (every front end shared one plain lamp): a line along the
    # top, an L round the outer corner, a C bracketing the lamp, or a bar running in to the grille
    drl = SPECS[CID].get('DRL', 'top')
    DW = (1.0, 1.0, 1.0)
    if drl:
        top = lambda u, v: lamp(u, 0.8 + 0.17 * v)
        end_panel(heads, top, 14, 1, DW, True, 0.0062)
        if drl in ('L', 'C'):
            end_panel(heads, lambda u, v: lamp(0.88 + 0.09 * u, 0.1 + 0.8 * v), 2, 4, DW, True, 0.0062)
        if drl == 'C':
            end_panel(heads, lambda u, v: lamp(u * 0.97, 0.04 + 0.15 * v), 14, 1, DW, True, 0.0062)
        if drl == 'bar':
            uw_ = UPPER[0]
            ytb = hy + hh * 0.92
            end_panel(trimE, lambda u, v: (uw_ * 0.9 + (hx - uw_ * 0.9 + 0.02) * u, ytb - 0.006 + 0.03 * v), 8, 1, GLOSSBLK, True, 0.003)
            end_panel(heads, lambda u, v: (uw_ * 0.92 + (hx - uw_ * 0.92 + 0.02) * u, ytb + 0.004 + 0.012 * v), 8, 1, DW, True, 0.0062)
    # fog lamps in the intakes
    end_panel(heads, lambda u, v: (ix + 0.06 + 0.08 * u, iy + 0.025 + 0.03 * v), 4, 2, (0.95, 0.95, 0.92), True, 0.006)
    # tail lamps round the rear corners and a light bar between them
    YT = ytop(ZR + 0.1)
    tx, twid, tdrop, th = TAIL
    tl = lambda u, v, e=0.0: (tx - e + (twid + 2 * e) * u, YT - tdrop - e + (th + 0.02 * u + 2 * e) * v)
    end_panel(trimE, lambda u, v: tl(u, v, 0.01), 16, 3, GLOSSBLK, False, 0.002)
    end_panel(tails, lambda u, v: tl(u, v), 16, 3, (0.8, 0.03, 0.02), False, 0.0045)
    if BAR:
        end_panel(tails, lambda u, v: (tx * (u * 2 - 1), YT - tdrop + th * 0.6 + 0.018 * v), 16, 1, (0.8, 0.03, 0.02), False, 0.004, mirror=False)
    # the diffuser's fins and the reflectors low on the bumper corners
    end_panel(tails, lambda u, v: (HW * 0.68 + 0.14 * u, YB + 0.28 + 0.025 * v), 4, 1, (0.7, 0.04, 0.03), False, 0.004)

    # ---------------------------------------------------------------- the cabin
    GZ = sorted(set([ZR0, ZW0, WS['z0'], WS['z1'], RW['z0'], RW['z1']] + [z for pl in PILLARS for z in pl]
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
    # mirrors: an aero housing - a rounded painted nose narrowing forward, the full flat back carrying the
    # dark glass - on a black arm from a sail mount at the window's front corner (a squat round cap on a
    # stick read as a ball stuck to the door)
    zm = MIRROR
    for s in (-1, 1):
        xm = half_w(zm) * 0.86 + 0.14
        ym = ytop(zm) + 0.13
        K.soft((0.23, 0.13, 0.11), (s * xm, ym, zm - 0.02), PAINT, bev=0.3, lv=2, front=(0.82, 0.78))
        K.box((0.2, 0.104, 0.008), (s * xm, ym, zm - 0.02 - 0.056), (0.07, 0.075, 0.08), bevel=0.004)
        K.box((0.13, 0.04, 0.075), (s * (xm - 0.11), ym - 0.035, zm - 0.01), BLACK, bevel=0.012)
        K.box((0.022, 0.075, 0.12), (s * (half_w(zm) * 0.86 + 0.01), ytop(zm) + 0.055, zm + 0.015), BLACK, bevel=0.008)
    # a shark-fin aerial
    if FIN is not None:
        K.soft((0.06, 0.06, 0.2), (0, ycen(FIN) + 0.03, FIN), PAINT, bev=0.45, lv=2, taper=(0.4, 0.3))
    for o in K.parts:
        if o is not bodyO:
            K.smooth(o, 40)
    bodyFinal = K.build('body')

    # ---------------------------------------------------------------- trim: separate parts in their own colours
    CHROME, PLATE, INK = (0.62, 0.63, 0.65), (0.86, 0.86, 0.84), (0.08, 0.12, 0.3)
    for s in (-1, 1):
        # door handles, flush, in a chrome strip
        for zh in door_handles():
            x = half_w(zh) * 0.998 + 0.004
            # the finger well behind it: a dark pocket a little bigger than the handle, so it reads as a
            # handle set into the door rather than a pale bar stuck on it
            K.box((0.006, 0.038, 0.19), (s * (x - 0.004), ytop(zh) - 0.204, zh), (0.075, 0.075, 0.08), bevel=0.016)
            K.box((0.012, 0.025, 0.17), (s * x, ytop(zh) - 0.2, zh), CHROME, bevel=0.006)
        # the chrome strip along the bottom of the side windows
        pts = []
        for k in range(13):
            z = BELT[0] + (BELT[1] - BELT[0]) * k / 12
            x, y = gh_point(z, 0, 0.0)
            pts.append((s * (x + 0.006), y + 0.008, z))
        K.path(pts, 0.007, CHROME, sides=6)
    # number plates, front and back, with a band of dark lettering
    # the registration in navy block characters (a 5x7 cell font), three letters and three digits of
    # the model's own, reading left to right from in front and from behind (it was a blue bar)
    PF = {
        'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], 'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
        'C': ['01111', '10000', '10000', '10000', '10000', '10000', '01111'], 'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
        'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], 'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
        'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], 'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
        'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], 'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
        'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'], 'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
        'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], 'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
        'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'], 'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
        '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
        '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
        '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
        '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
        '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
        ' ': ['00000'] * 7,
    }
    hsh = sum(ord(ch) * (i + 7) for i, ch in enumerate(CID))
    LET, DIG = 'ABCDEHKLMNPRSTVX', '0123456789'
    mix = (hsh * 2654435761) % 4294967291
    reg = ''.join(LET[(mix >> (5 * k)) % len(LET)] for k in (0, 1, 2)) + ' ' + ''.join(DIG[(mix >> (4 * k + 15)) % 10] for k in (0, 1, 2))
    pm = Mesh()
    for zp, yp, sgn in ((ZF + 0.004, PLATES[0], 1), (ZR - 0.004, PLATES[1], -1)):
        K.box((0.52, 0.11, 0.008), (0, yp, zp + sgn * 0.006), PLATE, bevel=0.004)
        px = 0.0085
        cols = sum(len(PF[ch][0]) + 1 for ch in reg) - 1
        u = -cols * px / 2
        zc = zp + sgn * 0.0105
        for ch in reg:
            g = PF[ch]
            for r, row in enumerate(g):
                cc = 0
                while cc < len(row):
                    if row[cc] != '1':
                        cc += 1
                        continue
                    run = cc
                    while run < len(row) and row[run] == '1':
                        run += 1
                    # in front the viewer's right is +x, behind it is -x
                    xa, xb = sgn * (u + cc * px), sgn * (u + run * px)
                    ya, yb = yp + (3.5 - r) * px, yp + (2.5 - r) * px
                    pm.quad(*orient([(xa, ya, zc), (xb, ya, zc), (xb, yb, zc), (xa, yb, zc)], (0.0, yp, zc - sgn)), INK)
                    cc = run
            u += (len(g[0]) + 1) * px
    K.parts.append(pm.make('plates', 40))
    if CID == 'pickup' and BEDZ:
        # the bed's working parts: black plastic caps along both rails and over the tailgate, and the
        # tailgate's handle in a dark recess near its top (the tailgate was a blank panel)
        cm = Mesh()
        zin = [z for z in ZS if BEDZ[1] - 0.02 <= z <= BEDZ[0]]
        for za, zb in zip(zin, zin[1:]):
            for sd in (1, -1):
                ya, yb2 = ytop(za) + 0.014, ytop(zb) + 0.014
                q = [(sd * half_w(za) * 0.85, ya, za), (sd * half_w(zb) * 0.85, yb2, zb), (sd * half_w(zb) * 0.99, yb2, zb), (sd * half_w(za) * 0.99, ya, za)]
                cm.quad(*orient(q, (sd * half_w((za + zb) / 2) * 0.92, (ya + yb2) / 2 - 1.0, (za + zb) / 2)), BLACK)
        zt = BEDZ[1]
        yt = ytop(zt) + 0.014
        q = [(-half_w(zt) * 0.86, yt, zt + 0.0), (half_w(zt) * 0.86, yt, zt + 0.0), (half_w(zt) * 0.86, yt, zt - 0.07), (-half_w(zt) * 0.86, yt, zt - 0.07)]
        cm.quad(*orient(q, (0.0, yt - 1.0, zt - 0.035)), BLACK)
        K.parts.append(cm.make('bedcaps', 40))
        yh = ytop(ZR + 0.1) - 0.09
        zh = end_z(0.0, yh, False)
        K.box((0.24, 0.07, 0.03), (0.0, yh, zh + 0.008), BLACK, bevel=0.01)
        K.box((0.16, 0.025, 0.02), (0.0, yh - 0.008, zh - 0.004), CHROME, bevel=0.006)
    if CID == 'van':
        YT0 = ytop(ZR + 0.1)
        # the van's back is a pair of doors, not a slab with one dark pane: the split between them full
        # height, a black mullion dividing the glass into the two door windows, a handle on the right
        # door and two hinges at each outer edge. Each laid on the
        # surface: the lower body through end_z, the glazed upper back leaning in 8 cm to the roof
        yb0, yt0 = YB + 0.16, ytop(ZR + 0.1) - 0.03
        gz = lambda y: CAB[3] + (y - YT0) / (YROOF - YT0) * (CAB[2] - CAB[3])
        end_panel(trimE, lambda u, v: (-0.007 + 0.014 * u, yb0 + (yt0 - yb0) * v), 1, 8, BLACK, False, 0.005, mirror=False)
        vm = Mesh()
        ya, yz = YT0 + 0.06, YROOF - 0.2
        for k in range(6):
            y0, y1 = ya + (yz - ya) * k / 6, ya + (yz - ya) * (k + 1) / 6
            q = [(-0.027, y0, gz(y0) - 0.008), (0.027, y0, gz(y0) - 0.008), (0.027, y1, gz(y1) - 0.008), (-0.027, y1, gz(y1) - 0.008)]
            vm.quad(*orient(q, (0.0, (y0 + y1) / 2, gz((y0 + y1) / 2) + 1.0)), BLACK)
        K.parts.append(vm.make('vanmullion', 40))
        K.box((0.13, 0.032, 0.03), (-0.13, yt0 - 0.09, end_z(0.13, yt0 - 0.09, False) - 0.008), CHROME, bevel=0.008)
        for sx in (1, -1):
            xh = HW * 0.9
            K.box((0.045, 0.1, 0.03), (sx * xh, YB + 0.42, end_z(xh, YB + 0.42, False) - 0.006), BLACK, bevel=0.005)
            K.box((0.045, 0.1, 0.03), (sx * xh, YT0 + 0.5, gz(YT0 + 0.5) - 0.01), BLACK, bevel=0.005)
    # wipers lying at the base of the windscreen
    for xw in (-0.35, 0.25):
        z0 = ZW0 - 0.06
        K.path([(xw, ytop(z0) + 0.03, z0), (xw + 0.55, ytop(z0) + 0.06, z0 - 0.06)], 0.008, BLACK, sides=5)
    # roof rails on low feet
    if SPECS[CID].get('RAILS'):
        for sd in (-1, 1):
            rp = []
            for k in range(9):
                z = ZWR - 0.05 + (ZRR + 0.08 - (ZWR - 0.05)) * k / 8
                x, y = gh_point(z, 1, 0.22)
                rp.append((sd * x, y + 0.055, z))
            K.path(rp, 0.016, (0.12, 0.12, 0.13), sides=6)
            for z in (ZWR - 0.05, (ZWR + ZRR) / 2, ZRR + 0.08):
                x, y = gh_point(z, 1, 0.22)
                K.box((0.04, 0.06, 0.08), (sd * x, y + 0.025, z), (0.12, 0.12, 0.13), bevel=0.01)
    # unpainted plastic cladding: a band round each arch and a strip along the sill between them, laid
    # on the side surface (as faces of the body grid it came out in stair-steps)
    if SPECS[CID].get('CLAD'):
        clad = Mesh()
        CL = (0.05, 0.05, 0.055)
        for sd in (1, -1):
            for a in AXLES:
                N = 30
                for k in range(N):
                    t0, t1 = math.radians(-8 + 196 * k / N), math.radians(-8 + 196 * (k + 1) / N)
                    q = []
                    for t, r in ((t0, ARCH - 0.002), (t1, ARCH - 0.002), (t1, ARCH + 0.075), (t0, ARCH + 0.075)):
                        z, y = a + r * math.cos(t), R + r * math.sin(t)
                        q.append((sd * (surf_x(z, y) + 0.006), y, z))
                    clad.quad(*orient(q, (0.0, R, a)), CL)
            z0, z1 = AXLES[1] + ARCH + 0.02, AXLES[0] - ARCH - 0.02
            N = 24
            for k in range(N):
                za, zb = z0 + (z1 - z0) * k / N, z0 + (z1 - z0) * (k + 1) / N
                q = []
                for z, dy in ((za, 0.035), (zb, 0.035), (zb, 0.17), (za, 0.17)):
                    y = ybot(z) + dy
                    q.append((sd * (surf_x(z, y) + 0.006), y, z))
                clad.quad(*orient(q, (0.0, 0.6, (za + zb) / 2)), CL)
        K.parts.append(clad.make('clad', 40))
    # police: dark doors in a gloss navy, a light bar on the roof (the game's siren lamps sit on it) and a
    # push bar across the front
    sp = SPECS[CID]
    if sp.get('LIVERY'):
        # an original livery: a navy band along the lower half of the doors with a raked front edge, a
        # thin gold pinstripe along its top, and POLICE in white block capitals on the band, reading left
        # to right from either side (it was one plain navy panel over the whole door, like a box stuck on)
        liv = Mesh()
        NAVY, GOLD, WHITE = (0.02, 0.03, 0.075), (0.8, 0.6, 0.14), (0.9, 0.9, 0.9)
        y_lo = ybot(0.0) + (0.2 if sp.get('CLAD') else 0.13)
        z0, z1 = AXLES[1] + ARCH + 0.06, AXLES[0] - ARCH - 0.06
        yy = lambda z, f: y_lo + (ytop(z) - 0.2 - y_lo) * f
        # the band's top: 0.52 of the door height, raked down over the last 0.35 m toward the front
        top = lambda z: 0.52 - 0.3 * max(0.0, (z - (z1 - 0.35)) / 0.35)
        N, M = 30, 6
        for sd in (1, -1):
            for k in range(N):
                za, zb = z0 + (z1 - z0) * k / N, z0 + (z1 - z0) * (k + 1) / N
                for m in range(M):
                    q = []
                    for z, mm in ((za, m), (zb, m), (zb, m + 1), (za, m + 1)):
                        y = yy(z, top(z) * mm / M)
                        q.append((sd * (surf_x(z, y) + 0.005), y, z))
                    liv.quad(*orient(q, (0.0, 0.6, (za + zb) / 2)), NAVY)
                # the pinstripe just above it
                q = []
                for z, f in ((za, top(za) + 0.03), (zb, top(zb) + 0.03), (zb, top(zb) + 0.075), (za, top(za) + 0.075)):
                    y = yy(z, f)
                    q.append((sd * (surf_x(z, y) + 0.005), y, z))
                liv.quad(*orient(q, (0.0, 0.6, (za + zb) / 2)), GOLD)
            # the lettering: a 5x7 block font, each lit cell a small square a hair proud of the band
            FONT = {
                'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
                'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
                'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
                'I': ['111', '010', '010', '010', '010', '010', '111'],
                'C': ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
                'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
            }
            word = 'POLICE'
            ymid = yy((z0 + z1) / 2, 0.26)
            px = min(0.024, (yy((z0 + z1) / 2, 0.44) - yy((z0 + z1) / 2, 0.08)) / 7)
            cols = sum(len(FONT[c][0]) + 1 for c in word) - 1
            zc = (z0 + z1) / 2 - 0.05
            u0 = -cols * px / 2
            for c in word:
                g = FONT[c]
                for r, row in enumerate(g):
                    for cc, bit in enumerate(row):
                        if bit != '1':
                            continue
                        # viewer's right is -z on the +x side, +z on the -x side
                        ua, ub = u0 + cc * px, u0 + (cc + 1) * px
                        za_, zb_ = zc - sd * ua, zc - sd * ub
                        ya, yb2 = ymid + (3.5 - r) * px, ymid + (2.5 - r) * px
                        q = [(sd * (surf_x(za_, ya) + 0.008), ya, za_), (sd * (surf_x(zb_, ya) + 0.008), ya, zb_),
                             (sd * (surf_x(zb_, yb2) + 0.008), yb2, zb_), (sd * (surf_x(za_, yb2) + 0.008), yb2, za_)]
                        liv.quad(*orient(q, (0.0, ya, za_)), WHITE)
                u0 += (len(g[0]) + 1) * px
        K.parts.append(liv.make('livery', 40))
    if sp.get('LIGHTBAR'):
        zb, yb = -0.25, ycen(-0.25)
        K.box((1.15, 0.05, 0.26), (0, yb + 0.025, zb), (0.04, 0.04, 0.045), bevel=0.012)
        for sx, col in ((-1, (0.5, 0.03, 0.03)), (1, (0.03, 0.08, 0.5))):
            K.box((0.42, 0.05, 0.22), (sx * 0.3, yb + 0.06, zb), col, bevel=0.015)
        for sx in (-1, 1):
            K.box((0.06, 0.03, 0.04), (sx * 0.5, yb + 0.005, zb), (0.04, 0.04, 0.045), bevel=0.005)
    if sp.get('PUSHBAR'):
        zp = ZF + 0.09
        for sx in (-1, 1):
            K.path([(sx * 0.34, YB + 0.18, zp - 0.05), (sx * 0.34, YB + 0.62, zp), (sx * 0.28, YB + 0.7, zp - 0.02)], 0.022, BLACK, sides=8)
        K.path([(-0.34, YB + 0.62, zp), (0.34, YB + 0.62, zp)], 0.02, BLACK, sides=8)
        K.path([(-0.34, YB + 0.4, zp - 0.02), (0.34, YB + 0.4, zp - 0.02)], 0.018, BLACK, sides=8)
    # exhaust tips poking out under the rear bumper: a chrome tube with a dark bore, twin by default
    exh = sp.get('EXH', 'twin')
    if exh:
        ye = ybot(ZR + 0.15) + 0.075
        if exh == 'quad':
            xs = [-0.26, -0.13, 0.13, 0.26]
        elif exh == 'single':
            xs = [HW * 0.55]
        else:
            xs = [-HW * 0.58, HW * 0.58]
        re = 0.045 if exh != 'quad' else 0.04
        for xe in xs:
            ze = end_z(abs(xe), ye, False)
            K.cyl(re, re, 0.16, (xe, ye, ze + 0.05), (0.78, 0.78, 0.8), seg=18, axis='z')
            K.cyl(re * 0.78, re * 0.78, 0.012, (xe, ye, ze - 0.025), (0.025, 0.025, 0.03), seg=18, axis='z')
    # badges
    K.cyl(0.04, 0.04, 0.01, (0, uy + uh / 2, ZF - 0.005), CHROME, seg=16, axis='z')
    K.cyl(0.035, 0.035, 0.01, (0, ytop(ZR + 0.02) - 0.06, ZR + 0.003), CHROME, seg=16, axis='z')
    trimEO = trimE.make('trimend', 50)
    K.parts.append(trimEO)
    trim = K.build('trim')

    gO = glass.make(K.PREFIX + 'glass', 60)
    hO = heads.make(K.PREFIX + 'heads', 60)
    tO = tails.make(K.PREFIX + 'tails', 60)
    for o in [bodyFinal, trim, gO, hO, tO]:
        o.data.calc_loop_triangles()
        print('tris', o.name, len(o.data.loop_triangles))
    return [bodyFinal, trim, gO, hO, tO]


made = {cid: make_car(cid) for cid in IDS}
if PREV:
    # each car alone in its preview
    for cid, objs in made.items():
        for o2 in bpy.data.objects:
            if o2.type == 'MESH':
                o2.hide_render = o2 not in objs
        K.render_preview(PREV, cid + '_hd', [], [('fq', (4.4, -5.4, 1.8), (0, 0, 0.7)), ('rq', (-4.2, 5.2, 2.0), (0, 0, 0.7)), ('side', (7.0, 0.0, 1.1), (0, 0, 0.8))])
    for o2 in bpy.data.objects:
        o2.hide_render = False
K.export(OUT)
print('exported', OUT)
