# Saltwater street and beach props, modelled from code: palms with real leaflet geometry,
# street lights, signals, benches, hydrants, bins, a bus shelter, umbrellas, loungers, a
# lifeguard tower, shrubs and sea-grape trees. Frame: z up, metres, base at the origin.
#   blender -b --python blender/saltwater/props.py -- [names] [--preview]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from lib import MB, V, material
import bpy

UP = V((0, 0, 1))
lib.MAT_SPECS.update({
    'bark': ('palm_tree_bark', 1.4, (1, 1, 1), 1.0, 0.0),
    'leaf': (None, 1, (0.085, 0.17, 0.045), 0.55, 0.0),
    'leaf2': (None, 1, (0.12, 0.2, 0.05), 0.55, 0.0),
    'leafdry': (None, 1, (0.45, 0.38, 0.18), 0.8, 0.0),
    'leaf3': (None, 1, (0.06, 0.13, 0.035), 0.5, 0.0),
    'leafcore': ('leafy_grass', 0.5, (0.22, 0.42, 0.16), 0.9, 0.0),
    'bark2': ('palm_tree_bark', 1.0, (0.42, 0.38, 0.33), 1.0, 0.0),
    'hull': (None, 1, (0.92, 0.93, 0.92), 0.18, 0.0),
    'hullnavy': (None, 1, (0.05, 0.09, 0.18), 0.2, 0.0),
    'antifoul': (None, 1, (0.35, 0.08, 0.07), 0.8, 0.0),
    'teak': ('brown_planks_05', 1.2, (0.9, 0.75, 0.6), 0.8, 0.0),
    'boatglass': (None, 1, (0.02, 0.03, 0.035), 0.08, 0.0),
    'canvas': (None, 1, (0.85, 0.85, 0.82), 0.9, 0.0),
    'cushion': (None, 1, (0.9, 0.88, 0.8), 0.85, 0.0),
    'motor': (None, 1, (0.06, 0.06, 0.07), 0.3, 0.2),
    'pole': (None, 1, (0.42, 0.44, 0.45), 0.45, 0.8),
    'polegreen': (None, 1, (0.08, 0.2, 0.16), 0.45, 0.6),
    'yellow': (None, 1, (0.95, 0.72, 0.05), 0.5, 0.2),
    'red': (None, 1, (0.75, 0.05, 0.04), 0.4, 0.2),
    'stripe1': (None, 1, (0.95, 0.35, 0.4), 0.8, 0.0),
    'stripe2': (None, 1, (0.98, 0.96, 0.9), 0.8, 0.0),
    'teal': (None, 1, (0.2, 0.7, 0.72), 0.6, 0.0),
    'lens': (None, 1, (0.05, 0.05, 0.05), 0.1, 0.0),
    'lightwarm': (None, 1, (1.0, 0.85, 0.6), 0.2, 0.0),
})


def realise(name, mb):
    mats = {k: material(k, f'{name}.{k}') for k in {f[1] for f in mb.faces}}
    return mb.build(name, mats)


def frond(mb, base, direction, length, droop, rng, mat='leaf', leaflets=34, width=0.9):
    """a pinnate palm frond: a curved rachis with two rows of drooping leaflets (real quads)"""
    d = V(direction).normalized()
    side = d.cross(UP).normalized()
    if side.length < 0.1:
        side = V((1, 0, 0))
    pts = []
    n = 14
    for i in range(n + 1):
        u = i / n
        p = V(base) + d * (length * u) + UP * (length * (0.25 * u - droop * u * u))
        pts.append(p)
    mb.tube(pts, 0.025, 'leafdry', n=4, caps=False, smooth=True)
    for k in range(leaflets):
        u = 0.08 + 0.9 * k / leaflets
        i = min(n - 1, int(u * n))
        f = u * n - i
        p = pts[i].lerp(pts[i + 1], f)
        tang = (pts[i + 1] - pts[i]).normalized()
        L = width * math.sin(math.pi * min(1, u * 1.15)) * (0.55 + 0.45 * (1 - u)) + 0.15
        for s in (-1, 1):
            out = (side * s * 0.9 + tang * 0.5 - UP * (0.35 + 0.6 * u)).normalized()
            tip = p + out * L + V((rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), rng.uniform(-0.08, 0.02)))
            w = 0.045 + 0.02 * (1 - u)
            # a leaflet: a narrow quad pair with a crease
            a = p - tang * w
            b = p + tang * w
            mid = p.lerp(tip, 0.5) + UP * 0.04
            mb.poly([a, b, mid], mat)
            mb.poly([b, a, mid], mat)
            mb.poly([a, mid, tip], mat)
            mb.poly([mid, b, tip], mat)


def palm(name, height=11.0, lean=0.0, fronds=14, seed=1, kind='royal'):
    rng = random.Random(seed)
    if lib.LOD:
        fronds = max(8, fronds - 4)
    mb = MB()
    # trunk: a tapered, slightly curved column with growth rings
    n = 6 if lib.LOD else 18
    pts = []
    for i in range(n + 1):
        u = i / n
        x = lean * height * (u ** 2)
        pts.append(V((x, 0, height * u)))
    r0, r1 = (0.32, 0.2) if kind == 'royal' else (0.24, 0.18)
    ring = 6 if lib.LOD else 14
    rings = []
    for i, p in enumerate(pts):
        u = i / n
        r = r0 + (r1 - r0) * u
        if kind == 'royal' and 0.35 < u < 0.6:
            r *= 1.0 + 0.12 * math.sin((u - 0.35) / 0.25 * math.pi)
        rings.append([p + V((math.cos(2 * math.pi * k / ring) * r, math.sin(2 * math.pi * k / ring) * r, 0)) for k in range(ring)])
    for i in range(n):
        for k in range(ring):
            l = (k + 1) % ring
            mid = (rings[i][k] + rings[i][l]) / 2 - pts[i]
            u0, u1 = k / ring * 2.2, (k + 1) / ring * 2.2
            mb.quad(rings[i][k], rings[i][l], rings[i + 1][l], rings[i + 1][k], 'bark', smooth=True, nrm=mid,
                    uvs=[(u0, pts[i].z / 1.4), (u1, pts[i].z / 1.4), (u1, pts[i + 1].z / 1.4), (u0, pts[i + 1].z / 1.4)])
    top = pts[-1]
    if kind == 'royal':
        # the smooth green crownshaft
        mb.cyl((top.x, top.y, top.z), r1 * 1.05, 2.2, 'polegreen', n=12, r2=r1 * 0.9)
        top = top + V((0, 0, 2.2))
    # fronds: a full head, older ones drooping lower
    for k in range(fronds):
        a = 2 * math.pi * k / fronds + rng.uniform(-0.15, 0.15)
        tilt = rng.uniform(-0.15, 0.55) if k % 3 else rng.uniform(-0.6, -0.2)
        d = V((math.cos(a), math.sin(a), tilt))
        L = rng.uniform(3.4, 4.4) if kind != 'sabal' else rng.uniform(2.0, 2.6)
        frond(mb, top, d, L, rng.uniform(0.35, 0.6) + (0.3 if tilt < 0 else 0), rng, 'leaf' if k % 2 else 'leaf2', leaflets=(30 if kind != 'sabal' else 18) // (4 if lib.LOD else 1), width=(1.0 if kind != 'sabal' else 0.7) * (1.5 if lib.LOD else 1))
    # a couple of dead fronds hanging
    for k in range(0 if lib.LOD else 2):
        a = rng.uniform(0, 2 * math.pi)
        frond(mb, top - V((0, 0, 0.2)), V((math.cos(a), math.sin(a), -1.6)), 2.4, 0.1, rng, 'leafdry', leaflets=16, width=0.5)
    if kind == 'coconut':
        for k in range(5):
            a = 2 * math.pi * k / 5
            mb.cyl((top.x + math.cos(a) * 0.25, top.y + math.sin(a) * 0.25, top.z - 0.45), 0.12, 0.22, 'leafdry', n=8)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.6, 0.6, 0, 3]]'
    return o


def streetlight(name='streetlight'):
    mb = MB()
    mb.cyl((0, 0, 0), 0.16, 0.5, 'concrete', n=12)
    mb.cyl((0, 0, 0.5), 0.1, 8.5, 'pole', n=12, r2=0.07)
    # mast arm curving over the road (towards -Y)
    arm = [V((0, -2.6 * (u ** 1.3), 8.9 + 0.35 * math.sin(u * math.pi * 0.8))) for u in [i / 10 for i in range(11)]]
    mb.tube(arm, 0.055, 'pole', n=8)
    hp = arm[-1]
    mb.box((hp.x, hp.y - 0.25, hp.z - 0.05), (0.38, 0.8, 0.16), 'pole')
    mb.box((hp.x, hp.y - 0.25, hp.z - 0.15), (0.3, 0.65, 0.04), 'lightwarm')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.35, 0.35, 0, 9]]'
    o['light_json'] = '[[%f, %f, %f]]' % (hp.x, hp.y - 0.25, hp.z - 0.2)
    return o


def traffic_signal(name='signal'):
    """a mast-arm signal: pole on the corner, an arm reaching over the lanes (towards -X), three
    heads; the lenses are dark (the game lights the active one)"""
    mb = MB()
    mb.cyl((0, 0, 0), 0.22, 0.4, 'concrete', n=12)
    mb.cyl((0, 0, 0.4), 0.15, 6.6, 'pole', n=12, r2=0.12)
    arm = [V((-8.5 * u, 0, 6.5 + 0.25 * u)) for u in (0, 0.5, 1)]
    mb.tube(arm, 0.08, 'pole', n=8)
    mb.tube([V((0, 0, 5.4)), V((-2.5, 0, 6.5))], 0.04, 'pole', n=6)
    for k, x in enumerate((-3.0, -6.0, -8.2)):
        z = 6.6
        mb.box((x, 0, z - 0.6), (0.36, 0.3, 1.1), 'yellow')
        for j, zz in enumerate((z - 0.25, z - 0.6, z - 0.95)):
            mb.cyl((x, -0.16, zz), 0.13, 0.02, 'lens', n=12) if False else None
            mb.box((x, -0.16, zz), (0.24, 0.02, 0.24), 'lens')
            mb.box((x, -0.25, zz + 0.12), (0.28, 0.18, 0.03), 'yellow')
    # pedestrian head + street name sign
    mb.box((0.25, -0.2, 3.0), (0.3, 0.25, 0.5), 'yellow')
    mb.box((-1.2, 0.0, 5.0), (1.8, 0.03, 0.35), 'teal')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.45, 0.45, 0, 7]]'
    o['lamps_json'] = '[%s]' % ','.join('[%f, %f, %f]' % (x, -0.18, 6.6 - 0.25 - 0.35 * j) for x in (-3.0, -6.0, -8.2) for j in range(3))
    return o


def bench(name='bench'):
    """a park bench: cast-iron scroll ends with armrests, rounded hardwood slats"""
    mb = MB()
    for x in (-0.85, 0.85):
        # the scroll end: a leg curving into the seat support and up into the back
        prof = [(-0.26, 0.0), (-0.24, 0.2), (-0.2, 0.42), (0.0, 0.44), (0.18, 0.44), (0.24, 0.5), (0.28, 0.7), (0.3, 0.92)]
        mb.tube([(x, y, z) for (y, z) in prof], 0.028, 'pole', n=6)
        mb.tube([(x, 0.22, 0.0), (x, 0.2, 0.44)], 0.028, 'pole', n=6)
        # armrest with a scroll front
        mb.tube([(x, 0.24, 0.62), (x, -0.1, 0.64), (x, -0.24, 0.6), (x, -0.22, 0.52), (x, -0.16, 0.44)], 0.022, 'pole', n=6)
        mb.boxp(x - 0.06, -0.32, -0.0, x + 0.06, -0.2, 0.03, 'pole')
        mb.boxp(x - 0.06, 0.16, 0.0, x + 0.06, 0.28, 0.03, 'pole')
    for k in range(6):
        y = -0.24 + k * 0.078
        mb.tube([(-1.0, y, 0.465), (1.0, y, 0.465)], 0.026, 'wood', n=6)
    for k in range(4):
        z = 0.56 + k * 0.1
        y = 0.24 + (z - 0.5) * 0.18
        mb.tube([(-1.0, y, z), (1.0, y, z)], 0.026, 'wood', n=6)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 2.0, 0.6, 0, 0.9]]'
    return o


def hydrant(name='hydrant'):
    """a Florida hydrant: flanged barrel with bolts, two hose nozzles and a pumper, a domed
    bonnet with its pentagon nut, chained caps"""
    mb = MB()
    mb.cyl((0, 0, 0), 0.17, 0.06, 'yellow', n=14)
    mb.cyl((0, 0, 0.06), 0.13, 0.08, 'yellow', n=14)
    mb.cyl((0, 0, 0.14), 0.16, 0.04, 'yellow', n=14)
    mb.cyl((0, 0, 0.18), 0.12, 0.46, 'yellow', n=14, r2=0.115)
    mb.cyl((0, 0, 0.64), 0.15, 0.05, 'yellow', n=14)
    mb.cyl((0, 0, 0.69), 0.12, 0.1, 'yellow', n=14, r2=0.07)
    mb.cyl((0, 0, 0.79), 0.035, 0.05, 'yellow', n=5)
    for k in range(8):
        a = 2 * math.pi * k / 8
        mb.cyl((math.cos(a) * 0.145, math.sin(a) * 0.145, 0.14), 0.012, 0.055, 'pole', n=5)
    for a in (0, math.pi):
        c = math.cos(a)
        mb.tube([(c * 0.1, 0, 0.44), (c * 0.2, 0, 0.44)], 0.045, 'yellow', n=10)
        mb.tube([(c * 0.2, 0, 0.44), (c * 0.24, 0, 0.44)], 0.055, 'red', n=5)
    mb.tube([(0, -0.1, 0.4), (0, -0.22, 0.4)], 0.065, 'yellow', n=10)
    mb.tube([(0, -0.22, 0.4), (0, -0.27, 0.4)], 0.075, 'red', n=5)
    mb.tube([(0.2, -0.02, 0.4), (0.12, -0.1, 0.3), (0.04, -0.2, 0.34)], 0.006, 'pole', n=3, caps=False)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.35, 0.35, 0, 0.8]]'
    o['breakable'] = 1
    return o


def trashcan(name='trash'):
    """a slatted street bin: steel slats round a black liner, banded top and foot, a domed lid
    with a side opening"""
    mb = MB()
    mb.cyl((0, 0, 0), 0.27, 0.92, 'black', n=14)
    n = 16
    for k in range(n):
        a = 2 * math.pi * k / n
        c, s = math.cos(a), math.sin(a)
        mb.box((c * 0.3, s * 0.3, 0.5), (0.03, 0.09, 0.78), 'polegreen', a)
    for z in (0.06, 0.86):
        mb.cyl((0, 0, z), 0.32, 0.06, 'polegreen', n=18)
    mb.cyl((0, 0, 0.0), 0.31, 0.06, 'pole', n=14)
    mb.cyl((0, 0, 0.92), 0.33, 0.06, 'polegreen', n=18)
    mb.cyl((0, 0, 0.98), 0.32, 0.18, 'polegreen', n=18, r2=0.12)
    mb.box((0, -0.27, 1.02), (0.3, 0.06, 0.1), 'black')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.6, 0.6, 0, 1.1]]'
    o['breakable'] = 1
    return o


def bus_shelter(name='busstop'):
    """a bus shelter: a curved teal roof on posts, back and side glass with frames, a lit ad
    panel, a slatted seat, the stop flag with its route plate"""
    mb = MB()
    W, D, H = 4.0, 1.6, 2.6
    for (x, y) in [(-W / 2, D / 2), (W / 2, D / 2), (-W / 2, -D / 2 + 0.2), (W / 2, -D / 2 + 0.2)]:
        mb.boxp(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, H, 'pole')
    # roof: a shallow vault in segments, with an edge fascia
    segs = 8
    for k in range(segs):
        y0 = -D / 2 - 0.25 + (D + 0.35) * k / segs
        y1 = -D / 2 - 0.25 + (D + 0.35) * (k + 1) / segs
        z = lambda y: H + 0.18 * math.sin(math.pi * (y + D / 2 + 0.25) / (D + 0.35))
        mb.quad(V((-W / 2 - 0.2, y0, z(y0))), V((W / 2 + 0.2, y0, z(y0))), V((W / 2 + 0.2, y1, z(y1))), V((-W / 2 - 0.2, y1, z(y1))), 'teal', nrm=UP)
        mb.quad(V((-W / 2 - 0.2, y0, z(y0) - 0.06)), V((-W / 2 - 0.2, y1, z(y1) - 0.06)), V((W / 2 + 0.2, y1, z(y1) - 0.06)), V((W / 2 + 0.2, y0, z(y0) - 0.06)), 'pole', nrm=-UP)
    mb.boxp(-W / 2 - 0.2, -D / 2 - 0.27, H - 0.08, W / 2 + 0.2, -D / 2 - 0.23, H + 0.02, 'teal')
    # glass back and a framed side, an ad panel
    mb.quad(V((-W / 2, D / 2, 0.15)), V((W / 2, D / 2, 0.15)), V((W / 2, D / 2, H - 0.1)), V((-W / 2, D / 2, H - 0.1)), 'glass', nrm=V((0, -1, 0)), uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    for z in (0.15, H - 0.1, 1.1):
        mb.boxp(-W / 2, D / 2 - 0.03, z - 0.03, W / 2, D / 2 + 0.03, z + 0.03, 'pole')
    mb.quad(V((-W / 2, -D / 2 + 0.2, 0.15)), V((-W / 2, D / 2, 0.15)), V((-W / 2, D / 2, H - 0.1)), V((-W / 2, -D / 2 + 0.2, H - 0.1)), 'glass', nrm=V((1, 0, 0)), uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    mb.boxp(W / 2 - 0.08, -D / 2 + 0.2, 0.3, W / 2 + 0.08, D / 2, 2.2, 'pole')
    mb.quad(V((W / 2 + 0.085, -D / 2 + 0.3, 0.4)), V((W / 2 + 0.085, D / 2 - 0.1, 0.4)), V((W / 2 + 0.085, D / 2 - 0.1, 2.1)), V((W / 2 + 0.085, -D / 2 + 0.3, 2.1)), 'lightwarm', nrm=V((1, 0, 0)))
    mb.quad(V((W / 2 - 0.085, D / 2 - 0.1, 0.4)), V((W / 2 - 0.085, -D / 2 + 0.3, 0.4)), V((W / 2 - 0.085, -D / 2 + 0.3, 2.1)), V((W / 2 - 0.085, D / 2 - 0.1, 2.1)), 'lightwarm', nrm=V((-1, 0, 0)))
    for k in range(4):
        mb.tube([(-1.4, D / 2 - 0.5 + k * 0.09, 0.47), (1.4, D / 2 - 0.5 + k * 0.09, 0.47)], 0.025, 'wood', n=5)
    for x in (-1.3, 1.3):
        mb.boxp(x - 0.03, D / 2 - 0.5, 0.0, x + 0.03, D / 2 - 0.2, 0.45, 'pole')
    # the stop flag
    fx = -W / 2 - 0.6
    mb.cyl((fx, -D / 2, 0), 0.04, 3.2, 'pole', n=8)
    mb.boxp(fx - 0.02, -D / 2 - 0.25, 2.45, fx + 0.02, -D / 2 + 0.25, 3.05, 'teal')
    mb.boxp(fx - 0.025, -D / 2 - 0.2, 2.5, fx + 0.025, -D / 2 + 0.2, 2.7, 'stripe2')
    mb.boxp(fx - 0.06, -D / 2 - 0.15, 1.3, fx + 0.06, -D / 2 + 0.15, 1.75, 'stripe2')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0.75, 4.2, 0.2, 0, 2.7], [2.0, 0, 0.2, 1.6, 0, 2.7]]'
    return o


def umbrella(name='umbrella', c1='stripe1', c2='stripe2'):
    mb = MB()
    mb.cyl((0, 0, 0), 0.025, 2.3, 'stripe2', n=6)
    n = 16
    r = 1.3
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p0 = V((math.cos(a0) * r, math.sin(a0) * r, 1.95))
        p1 = V((math.cos(a1) * r, math.sin(a1) * r, 1.95))
        mb.poly([V((0, 0, 2.35)), p0, p1], c1 if k % 2 else c2)
        mb.poly([V((0, 0, 2.34)), p1, p0], c1 if k % 2 else c2)
        mb.quad(p0, p1, p1 - V((0, 0, 0.12)), p0 - V((0, 0, 0.12)), c1 if k % 2 else c2, nrm=(p0 + p1))
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.15, 0.15, 0, 2.3]]'
    return o


def lounger(name='lounger'):
    mb = MB()
    mb.boxp(-0.32, -0.9, 0.3, 0.32, 0.5, 0.36, 'stripe2')
    # tilted back
    a, b = V((-0.32, 0.5, 0.36)), V((0.32, 0.5, 0.36))
    c, d = V((0.32, 1.0, 0.95)), V((-0.32, 1.0, 0.95))
    mb.quad(a, b, c, d, 'teal', nrm=V((0, -1, 1)))
    mb.quad(b, a, d, c, 'teal', nrm=V((0, 1, -1)))
    for (x, y) in [(-0.28, -0.85), (0.28, -0.85), (-0.28, 0.45), (0.28, 0.45)]:
        mb.boxp(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, 0.3, 'pole')
    mb.boxp(-0.3, -0.88, 0.36, 0.3, 0.48, 0.42, 'teal')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.7, 2.0, 0, 0.5]]'
    return o


def lifeguard(name='lifeguard'):
    """a pastel lifeguard hut on stilts with a ramp, flag and rescue board"""
    mb = MB()
    H = 2.0
    for (x, y) in [(-1.3, -1.1), (1.3, -1.1), (-1.3, 1.1), (1.3, 1.1)]:
        mb.boxp(x - 0.1, y - 0.1, 0, x + 0.1, y + 0.1, H, 'wood')
    mb.boxp(-1.8, -1.8, H, 1.8, 1.4, H + 0.15, 'wood')
    # cabin with a rounded front (a faceted bay)
    walls = lib.wall_with_openings
    fac = [(-1.3, -0.9), (-0.6, -1.4), (0.6, -1.4), (1.3, -0.9), (1.3, 1.2), (-1.3, 1.2)]
    for i in range(len(fac)):
        p, q = V((*fac[i], 0)), V((*fac[(i + 1) % len(fac)], 0))
        u = (q - p)
        L = u.length
        u.normalize()
        ops = [(0.2, 0.9, L - 0.2, 1.8)] if i < 3 else []
        P = walls(mb, p + V((0, 0, H + 0.15)), u, L, 2.4, ops, 'plaster', depth=0.06, reveal='trim')
        if ops:
            mb.quad(P(0.2, 0.9, 0.06), P(L - 0.2, 0.9, 0.06), P(L - 0.2, 1.8, 0.06), P(0.2, 1.8, 0.06), 'glass', nrm=P.n, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
        lib.slab_out(mb, P, 0, L, 0.0, 0.12, 0.06, 'teal')
    # roof (a low pyramid)
    ring = [V((*p, H + 2.55)) for p in fac]
    c = sum(ring, V()) / len(ring) + V((0, 0, 0.6))
    for i in range(len(ring)):
        a, b = ring[i] + (ring[i] - c).normalized() * 0.3 * V((1, 1, 0)).length, ring[(i + 1) % len(ring)]
        mb.poly([ring[i], ring[(i + 1) % len(ring)], c], 'teal')
    # deck railing and ramp
    lib.railing(mb, [(-1.8, -1.8, H + 0.15), (1.8, -1.8, H + 0.15)], 0.9, 'stripe2', post=0.4, r=0.03)
    ramp = [(1.8, 0.2), (4.6, 0.2)]
    mb.quad(V((1.8, -0.4, H + 0.15)), V((1.8, 0.6, H + 0.15)), V((5.0, 0.6, 0.0)), V((5.0, -0.4, 0.0)), 'wood', nrm=V((1, 0, 2)))
    mb.cyl((-1.6, 1.2, H + 0.15), 0.03, 4.5, 'pole', n=6)
    mb.quad(V((-1.6, 1.2, H + 4.0)), V((-1.6, 2.2, H + 4.0)), V((-1.6, 2.2, H + 4.6)), V((-1.6, 1.2, H + 4.6)), 'red')
    mb.quad(V((-1.6, 2.2, H + 4.0)), V((-1.6, 1.2, H + 4.0)), V((-1.6, 1.2, H + 4.6)), V((-1.6, 2.2, H + 4.6)), 'yellow')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, -0.2, 3.6, 3.2, 0, 5], [3.4, 0.1, 3.2, 1.0, 0, 1.0]]'
    return o


def blob(mb, c, r, mat, rng, n=2, squash=0.8):
    """a lumpy foliage blob (subdivided icosahedron, displaced)"""
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=n, radius=r)
    base = len(mb.verts)
    for v in bm.verts:
        d = 1 + rng.uniform(-0.18, 0.18)
        mb.verts.append(V(c) + V((v.co.x * d, v.co.y * d, v.co.z * d * squash)))
    for f in bm.faces:
        mb.faces.append(([base + v.index for v in f.verts], mat, None, True))
    bm.free()


def leaves(mb, c, r, count, size, rng, squash=0.8, mats=('leaf', 'leaf2', 'leaf3'), core=True, round_leaf=False):
    """a clump of individual leaves on a rough ellipsoid shell, each facing outward with a little
    curl and droop, over a dark inner core that hides the gaps between them"""
    c = V(c)
    if core:
        blob(mb, c, r * 0.86, 'leafcore', rng, n=2, squash=squash)
    for _ in range(count):
        # a random direction, biased up (light-seeking) and pushed to the shell
        while True:
            d = V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 1)))
            if 0.2 < d.length <= 1:
                break
        d.normalize()
        p = c + V((d.x * r, d.y * r, d.z * r * squash)) * rng.uniform(0.86, 1.02)
        n = V((d.x, d.y, d.z / max(squash, 0.3))).normalized()
        # leaf frame: length along a tangent, tipped down a little
        t = n.cross(V((0, 0, 1)))
        if t.length < 1e-3:
            t = V((1, 0, 0))
        t.normalize()
        t.rotate(__import__('mathutils').Quaternion(n, rng.uniform(0, 2 * math.pi)))
        b = n.cross(t).normalized()
        L = size * rng.uniform(0.75, 1.25)
        Wd = L * (0.85 if round_leaf else 0.42)
        tip = p + t * L + n * L * 0.12 - V((0, 0, L * 0.2))
        # a rounded leaf: widest a third of the way out, folded a little along the midrib
        a1 = p + t * L * 0.3 + n * L * 0.06
        a2 = p + t * L * 0.72 + n * L * 0.11 - V((0, 0, L * 0.08))
        l1, r1 = a1 + b * Wd / 2 - n * L * 0.05, a1 - b * Wd / 2 - n * L * 0.05
        l2, r2 = a2 + b * Wd * 0.36 - n * L * 0.04, a2 - b * Wd * 0.36 - n * L * 0.04
        m = rng.choice(mats)
        pts = [p, l1, l2, tip, r2, r1]
        nrm = (pts[1] - pts[0]).cross(pts[5] - pts[0])
        if nrm.dot(n) < 0:
            pts = pts[::-1]
        mb.poly(pts, m)


def shrub(name='shrub', seed=1):
    rng = random.Random(seed)
    mb = MB()
    lod = lib.LOD
    for k in range(4):
        a = rng.uniform(0, 2 * math.pi)
        rr = rng.uniform(0.0, 0.45)
        c = (math.cos(a) * rr, math.sin(a) * rr, 0.42 + rng.uniform(0, 0.2))
        if lod:
            blob(mb, c, rng.uniform(0.45, 0.6), 'leaf' if k % 2 else 'leaf2', rng, n=1)
        else:
            leaves(mb, c, rng.uniform(0.45, 0.6), 360, 0.11, rng)
    # a few woody stems at the base
    for k in range(5):
        a = rng.uniform(0, 2 * math.pi)
        mb.tube([V((0, 0, 0)), V((math.cos(a) * 0.25, math.sin(a) * 0.25, 0.35))], 0.025, 'bark', n=4, caps=False)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 1.2, 1.2, 0, 1.0]]'
    o['soft'] = 1
    return o


def seagrape(name='seagrape', seed=2):
    """a broad coastal tree: a forked, twisting trunk and a canopy of big round leaves"""
    rng = random.Random(seed)
    mb = MB()
    lod = lib.LOD
    trunk = [V((0, 0, 0)), V((0.15, -0.05, 0.8)), V((0.05, 0.05, 1.5)), V((0.2, 0.1, 2.2))]
    mb.tube(trunk, 0.2, 'bark2', n=8, caps=False)
    tips = []
    for k in range(5):
        a = 2 * math.pi * k / 5 + rng.uniform(-0.4, 0.4)
        tip = V((0.2 + math.cos(a) * 1.7, 0.1 + math.sin(a) * 1.7, 3.3 + rng.uniform(-0.3, 0.6)))
        midp = trunk[-1].lerp(tip, 0.5) + V((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0.35))
        mb.tube([trunk[-1], midp, tip], 0.1, 'bark2', n=6, caps=False)
        # twigs
        for j in range(2):
            tw = tip + V((rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), rng.uniform(0.0, 0.5)))
            mb.tube([midp.lerp(tip, 0.6), tw], 0.04, 'bark2', n=4, caps=False)
        tips.append(tip)
    for tip in tips:
        for j in range(2):
            c = tip + V((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(0.0, 0.5)))
            if lod:
                blob(mb, c, rng.uniform(0.9, 1.2), 'leaf' if j % 2 else 'leaf2', rng, n=1)
            else:
                leaves(mb, c, rng.uniform(0.85, 1.15), 380, 0.19, rng, squash=0.7, round_leaf=True)
    if lod:
        blob(mb, (0.2, 0.1, 4.1), 1.5, 'leaf2', rng, n=1)
    else:
        leaves(mb, (0.2, 0.1, 4.1), 1.4, 800, 0.19, rng, squash=0.6, round_leaf=True)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.5, 0.5, 0, 3]]'
    return o


def bollard(name='bollard'):
    mb = MB()
    mb.cyl((0, 0, 0), 0.11, 0.85, 'pole', n=12)
    mb.cyl((0, 0, 0.85), 0.12, 0.06, 'pole', n=12, r2=0.06)
    mb.cyl((0, 0, 0.7), 0.115, 0.06, 'yellow', n=12)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.25, 0.25, 0, 0.9]]'
    return o


def newsbox(name='newsbox'):
    mb = MB()
    mb.boxp(-0.25, -0.22, 0.0, 0.25, 0.22, 1.05, 'red')
    mb.boxp(-0.2, -0.23, 0.55, 0.2, -0.22, 0.85, 'glass')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.5, 0.45, 0, 1.05]]'
    o['breakable'] = 1
    return o


def hull_mb(mb, L, beam, deck, keel, half, sheer=0.35, stripe='hullnavy'):
    """a planing hull lofted from cross-sections, bow at +x; origin on the waterline"""
    N = 30
    rings = []
    for i in range(N + 1):
        t = i / N
        w = half(t) * beam / 2
        dz = deck(t)
        kz = keel(t)
        sec = [(0.0, kz), (w * 0.4, kz * 0.45 + 0.02), (w * 0.86, -0.04), (w, 0.38), (w * 1.0, dz), (w * 0.9, dz), (0.0, dz + 0.04)]
        ring = sec + [(-y, z) for (y, z) in reversed(sec[1:-1])]
        rings.append([V((t * L - L / 2, y, z)) for (y, z) in ring])
    K = len(rings[0])
    for i in range(N):
        for k in range(K - 1):
            a, b, c, d = rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1]
            cz = (a.z + b.z + c.z + d.z) / 4
            top = k in (5, K - 7) or k in (6, K - 8)
            if k in (5, 6, K - 7, K - 8) or abs(a.y + b.y) < 1e-6 and cz > 0.5:
                mat = 'teak' if k in (5, K - 7) and False else ('teak' if k in (6, K - 8) else 'hull')
            elif cz < 0.02:
                mat = 'antifoul'
            elif cz < 0.26:
                mat = stripe
            elif 0.66 < cz < 0.74:
                mat = stripe
            else:
                mat = 'hull'
            mb.quad(a, b, c, d, mat, smooth=True)
    # transom (stern face)
    st = rings[0]
    c0 = sum(st, V()) / K
    for k in range(K - 1):
        mb.poly([st[k + 1], st[k], c0], 'hull')
    return rings


def boat(name='boat_a', kind='cruiser'):
    """a moored boat: the cruiser (9 m, cabin, flybridge rails) or the centre console (6.5 m, T-top)"""
    mb = MB()
    if kind == 'cruiser':
        L, beam = 9.2, 3.0
        hull_mb(mb, L, beam, keyed_([(0, 1.05), (0.7, 1.15), (1, 1.5)]), keyed_([(0, -0.3), (0.3, -0.62), (0.8, -0.55), (1, 0.4)]),
                keyed_([(0, 0.9), (0.15, 1.0), (0.55, 0.96), (0.78, 0.74), (0.92, 0.38), (1, 0.02)]))
        # cabin: tapered box with a raked windscreen, dark window band, white roof
        x0, x1, w0 = -1.6, 2.2, 1.15
        z0, z1 = 1.15, 2.15
        def P(x, y, z):
            return V((x, y, z))
        for sy in (-1, 1):
            # cabin side
            mb.quad(P(x0, sy * w0, z0), P(x1, sy * w0 * 0.92, z0), P(x1 - 0.8, sy * w0 * 0.88, z1), P(x0, sy * w0 * 0.95, z1), 'hull', nrm=V((0, sy, 0)))
            # window band on it
            mb.quad(P(x0 + 0.3, sy * w0 * 1.003 * 0.99, z0 + 0.4), P(x1 - 0.5, sy * w0 * 0.92 * 1.01, z0 + 0.4), P(x1 - 0.95, sy * w0 * 0.89 * 1.01, z1 - 0.18), P(x0 + 0.3, sy * w0 * 0.96, z1 - 0.18), 'boatglass', nrm=V((0, sy, 0)))
        # windscreen + front
        mb.quad(P(x1, -w0 * 0.92, z0), P(x1, w0 * 0.92, z0), P(x1 - 0.8, w0 * 0.88, z1), P(x1 - 0.8, -w0 * 0.88, z1), 'boatglass', nrm=V((1, 0, 0.6)))
        mb.quad(P(x0, w0, z0), P(x0, -w0, z0), P(x0, -w0 * 0.95, z1), P(x0, w0 * 0.95, z1), 'hull', nrm=V((-1, 0, 0)))
        mb.quad(P(x0, -w0 * 0.95, z1), P(x1 - 0.8, -w0 * 0.88, z1), P(x1 - 0.8, w0 * 0.88, z1), P(x0, w0 * 0.95, z1), 'hull', nrm=V((0, 0, 1)))
        # cabin door (aft)
        mb.quad(P(x0 - 0.01, 0.45, z0), P(x0 - 0.01, -0.45, z0), P(x0 - 0.01, -0.45, z1 - 0.15), P(x0 - 0.01, 0.45, z1 - 0.15), 'boatglass', nrm=V((-1, 0, 0)))
        # flybridge rails on the cabin roof, bow rails
        rail = lambda pts: mb.tube([V(p) for p in pts], 0.022, 'metal', n=5, caps=False)
        for sy in (-1, 1):
            rail([(x0 + 0.1, sy * 0.95, z1 + 0.6), (x1 - 1.0, sy * 0.85, z1 + 0.6)])
            for xx in (x0 + 0.1, (x0 + x1 - 1.0) / 2, x1 - 1.0):
                rail([(xx, sy * 0.9, z1), (xx, sy * 0.9, z1 + 0.6)])
            rail([(2.4, sy * 1.25, 1.2 + 0.5), (3.6, sy * 0.95, 1.3 + 0.5), (4.5, sy * 0.2, 1.45 + 0.5)])
            for xx, yy, zz in ((2.4, 1.25, 1.2), (3.6, 0.95, 1.3)):
                rail([(xx, sy * yy, zz), (xx, sy * yy, zz + 0.5)])
        # helm seat + wheel on the flybridge, radar arch
        mb.boxp(x0 + 0.5, -0.5, z1, x0 + 1.1, 0.5, z1 + 0.45, 'cushion')
        mb.tube([V((x0 + 0.4, -0.85, z1)), V((x0 + 0.2, -0.7, z1 + 1.1)), V((x0 + 0.2, 0.7, z1 + 1.1)), V((x0 + 0.4, 0.85, z1))], 0.05, 'hull', n=6, caps=False)
        mb.cyl((x0 + 0.2, 0, z1 + 1.16), 0.28, 0.08, 'hull', n=12)
        # aft cockpit: bench and swim platform
        mb.boxp(-4.4, -1.2, 1.0, -4.0, 1.2, 1.45, 'cushion')
        mb.boxp(-4.95, -1.3, 0.25, -4.55, 1.3, 0.32, 'teak')
    else:
        L, beam = 6.6, 2.4
        hull_mb(mb, L, beam, keyed_([(0, 0.85), (0.7, 0.95), (1, 1.2)]), keyed_([(0, -0.22), (0.3, -0.48), (0.8, -0.42), (1, 0.3)]),
                keyed_([(0, 0.88), (0.15, 1.0), (0.55, 0.95), (0.78, 0.7), (0.92, 0.36), (1, 0.02)]), stripe='teal')
        # console with a windscreen, a T-top on four tubes, a leaning post, the outboard
        mb.boxp(-0.2, -0.45, 0.85, 0.6, 0.45, 1.75, 'hull')
        mb.quad(V((0.6, -0.42, 1.75)), V((0.6, 0.42, 1.75)), V((0.45, 0.4, 2.1)), V((0.45, -0.4, 2.1)), 'boatglass', nrm=V((1, 0, 0.5)))
        for xx in (-0.6, 0.7):
            for sy in (-1, 1):
                mb.tube([V((xx, sy * 0.5, 0.9)), V((xx, sy * 0.5, 2.6))], 0.025, 'metal', n=5, caps=False)
        mb.boxp(-0.75, -0.75, 2.6, 0.85, 0.75, 2.66, 'canvas')
        mb.boxp(-1.1, -0.4, 0.85, -0.7, 0.4, 1.5, 'cushion')
        mb.boxp(-3.6, -0.3, 0.2, -3.25, 0.3, 1.1, 'motor')
        mb.boxp(-3.5, -0.08, -0.6, -3.35, 0.08, 0.25, 'motor')
        mb.boxp(2.0, -0.7, 0.85, 2.9, 0.7, 1.05, 'cushion')
    o = realise(name, mb)
    o['colliders_json'] = '[]'
    return o


def keyed_(keys):
    def f(t):
        if t <= keys[0][0]:
            return keys[0][1]
        for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
            if t <= t1:
                u = (t - t0) / max(1e-6, t1 - t0)
                u = u * u * (3 - 2 * u)
                return v0 + (v1 - v0) * u
        return keys[-1][1]
    return f



# --------------------------------------------------------------------------------- new county props
lib.MAT_SPECS.update({
    'tread': ('painted_metal_shutter', 1.0, (0.16, 0.17, 0.18), 0.55, 0.6),
    'rampframe': (None, 1, (0.72, 0.74, 0.76), 0.45, 0.8),
    'cont_red': ('corrugated_iron', 1.2, (0.62, 0.13, 0.09), 0.7, 0.35),
    'cont_blue': ('corrugated_iron', 1.2, (0.09, 0.22, 0.46), 0.7, 0.35),
    'cont_green': ('corrugated_iron', 1.2, (0.12, 0.36, 0.24), 0.7, 0.35),
    'cont_orange': ('corrugated_iron', 1.2, (0.86, 0.42, 0.08), 0.7, 0.35),
    'contdark': (None, 1, (0.08, 0.08, 0.085), 0.7, 0.5),
    'livery': (None, 1, (0.95, 0.96, 0.97), 0.22, 0.1),
    'belly': (None, 1, (0.72, 0.74, 0.76), 0.35, 0.3),
    'jetcoral': (None, 1, (0.98, 0.42, 0.45), 0.35, 0.0),
    'jetteal': (None, 1, (0.1, 0.55, 0.6), 0.35, 0.0),
    'jetwin': (None, 1, (0.02, 0.025, 0.03), 0.08, 0.0),
    'nacelle': (None, 1, (0.86, 0.87, 0.88), 0.3, 0.5),
    'tyre': (None, 1, (0.03, 0.03, 0.03), 0.9, 0.0),
    'lhwhite': ('stucco', 1.0, (0.97, 0.97, 0.95), 0.8, 0.0),
    'lhred': ('stucco', 1.0, (0.78, 0.16, 0.14), 0.8, 0.0),
    'lantern': (None, 1, (0.05, 0.06, 0.06), 0.3, 0.8),
    'lightbeam': (None, 1, (1.0, 0.92, 0.7), 0.2, 0.0),
    'flamingo': (None, 1, (1.0, 0.36, 0.56), 0.25, 0.0),
    'stone': ('coral_stone_wall', 1.0, (1, 1, 1), 1.0, 0.0),
})


def ramp(name='ramp_a', L=9.0, W=4.6, H=2.2):
    """a steel stunt ramp: a tread-plate deck rising toward -Y (the game's front), yellow and black
    edges, an open frame of posts and braces underneath"""
    mb = MB()
    hx, hy = W / 2, L / 2
    zt = lambda y: H * (hy - y) / L           # deck height at y
    nrm = V((0, H, L))
    n = 10
    for i in range(n):
        y0, y1 = hy - i * L / n, hy - (i + 1) * L / n
        # tread in the middle, hazard stripes along both edges
        mb.quad(V((-hx + 0.3, y0, zt(y0))), V((hx - 0.3, y0, zt(y0))), V((hx - 0.3, y1, zt(y1))), V((-hx + 0.3, y1, zt(y1))), 'tread', nrm=nrm)
        for sx in (-1, 1):
            xa, xb = sx * hx, sx * (hx - 0.3)
            mb.quad(V((xa, y0, zt(y0))), V((xb, y0, zt(y0))), V((xb, y1, zt(y1))), V((xa, y1, zt(y1))), 'yellow' if i % 2 else 'black', nrm=nrm)
    # chevrons at the lip
    for k in range(6):
        x0 = -hx + 0.3 + k * (W - 0.6) / 6
        x1 = x0 + (W - 0.6) / 6
        y0, y1 = -hy + 0.5, -hy
        mb.quad(V((x0, y0, zt(y0) + 0.005)), V((x1, y0, zt(y0) + 0.005)), V((x1, y1, zt(y1) + 0.005)), V((x0, y1, zt(y1) + 0.005)), 'yellow' if k % 2 else 'black', nrm=nrm)
    # deck edge (thickness) and underside
    t = 0.14
    for sx in (-1, 1):
        x = sx * hx
        mb.quad(V((x, hy, 0)), V((x, -hy, H)), V((x, -hy, H - t)), V((x, hy, -t)), 'yellow', nrm=V((sx, 0, 0)))
    mb.quad(V((-hx, hy, -t)), V((hx, hy, -t)), V((hx, -hy, H - t)), V((-hx, -hy, H - t)), 'rampframe', nrm=V((0, -H, -L)))
    # the open back: two legs and an X brace under the lip
    for sx in (-1, 1):
        mb.boxp(sx * (hx - 0.25) - 0.1, -hy, 0, sx * (hx - 0.25) + 0.1, -hy + 0.2, H - t, 'rampframe')
    mb.tube([(-hx + 0.3, -hy + 0.1, 0.1), (hx - 0.3, -hy + 0.1, H - t - 0.1)], 0.05, 'rampframe', n=6)
    mb.tube([(hx - 0.3, -hy + 0.1, 0.1), (-hx + 0.3, -hy + 0.1, H - t - 0.1)], 0.05, 'rampframe', n=6)
    # frame: posts at four stations, cross braces
    for i in range(1, 5):
        y = hy - i * L / 5
        for sx in (-1, 1):
            x = sx * (hx - 0.25)
            mb.boxp(x - 0.08, y - 0.08, 0, x + 0.08, y + 0.08, zt(y) - t, 'rampframe')
        mb.tube([(-hx + 0.25, y, 0.1), (hx - 0.25, y, zt(y) - t - 0.05)], 0.04, 'rampframe', n=6)
    for sx in (-1, 1):
        x = sx * (hx - 0.25)
        mb.tube([(x, hy - 0.5, 0.05), (x, -hy + 0.3, 0.05)], 0.05, 'rampframe', n=6)
    o = realise(name, mb)
    o['colliders_json'] = '[]'
    return o


def container(name, mat):
    """a 40 ft shipping container (long axis along Y): ribbed sides from the corrugated scan,
    a door end with lock bars, dark corner castings and rails"""
    mb = MB()
    L, W, H = 12.19, 2.44, 2.59
    hx, hy = W / 2, L / 2
    mb.boxp(-hx + 0.04, -hy + 0.04, 0.12, hx - 0.04, hy - 0.04, H - 0.1, mat, top=True)
    # frame rails and corner posts
    for z0, z1 in ((0.0, 0.18), (H - 0.14, H)):
        for sx in (-1, 1):
            mb.boxp(sx * hx - 0.07, -hy, z0, sx * hx + 0.07 * 0 + (0.0 if sx < 0 else 0.07) - (0.07 if sx < 0 else 0), hy, z1, 'contdark') if False else None
            mb.boxp(min(sx * hx, sx * (hx - 0.12)), -hy, z0, max(sx * hx, sx * (hx - 0.12)), hy, z1, 'contdark')
        for sy in (-1, 1):
            mb.boxp(-hx, min(sy * hy, sy * (hy - 0.12)), z0, hx, max(sy * hy, sy * (hy - 0.12)), z1, 'contdark')
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.boxp(min(sx * hx, sx * (hx - 0.16)), min(sy * hy, sy * (hy - 0.16)), 0, max(sx * hx, sx * (hx - 0.16)), max(sy * hy, sy * (hy - 0.16)), H, 'contdark')
    # door end (+Y): two leaves, four lock bars with cams
    for k in range(4):
        x = -hx + 0.35 + k * (W - 0.7) / 3
        mb.tube([(x, hy - 0.0, 0.25), (x, hy - 0.0, H - 0.2)], 0.025, 'metal', n=4, caps=False)
        mb.boxp(x - 0.06, hy - 0.04, 1.1, x + 0.06, hy + 0.04, 1.3, 'metal')
    mb.boxp(-0.02, hy - 0.05, 0.2, 0.02, hy + 0.01, H - 0.15, 'contdark')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 2.44, 12.19, 0, 2.6]]'
    return o


def _wing(mb, root, span, chord0, chord1, sweep, dihedral, t0, t1, side, mat_top='livery', mat_bot='belly', winglet=0.0):
    """a tapered swept wing from root (leading edge point) out to +/-x; returns tip LE"""
    rx, ry, rz = root
    tip = V((rx + side * span, ry + span * math.tan(sweep), rz + span * math.tan(dihedral)))
    le0, te0 = V(root), V((rx, ry + chord0, rz))
    le1, te1 = tip, tip + V((0, chord1, 0))
    up0, up1 = V((0, 0, t0 / 2)), V((0, 0, t1 / 2))
    nside = V((side, 0, 0))
    mb.quad(le0 + up0, te0 + up0 * 0.3, te1 + up1 * 0.3, le1 + up1, mat_top, nrm=V((0, 0, 1)))
    mb.quad(le0 - up0, te0 - up0 * 0.3, te1 - up1 * 0.3, le1 - up1, mat_bot, nrm=V((0, 0, -1)))
    mb.quad(le0 + up0, le1 + up1, le1 - up1, le0 - up0, mat_top, nrm=V((0, -1, 0)))
    mb.quad(te0 + up0 * 0.3, te1 + up1 * 0.3, te1 - up1 * 0.3, te0 - up0 * 0.3, mat_bot, nrm=V((0, 1, 0)))
    mb.quad(le1 + up1, te1 + up1 * 0.3, te1 - up1 * 0.3, le1 - up1, mat_top, nrm=nside)
    if winglet > 0:
        a, b = le1 + V((0, chord1 * 0.2, 0)), te1
        c, d = b + V((side * 0.3, 0.6, winglet)), a + V((side * 0.3, chord1 * 0.9, winglet))
        mb.quad(a, b, c, d, 'jetcoral', nrm=nside)
        mb.quad(a, b, c, d, 'jetcoral', nrm=-nside)
    return tip


def jet(name='jet_a', kind='liner'):
    """an airliner (Coral Air, 38 m) or a business jet (20 m, T-tail, rear engines). Nose toward
    -Y, standing on its gear on the ground."""
    mb = MB()
    liner = kind == 'liner'
    L = 37.6 if liner else 19.8
    R = 2.0 if liner else 1.05
    zc = 3.55 if liner else 1.85
    # cross-section angles (deg from the top), finer at the window band
    ang = [0, 28, 52, 64, 69, 74, 79, 86, 93, 105, 125, 150, 180]
    ang = ang + [360 - a for a in reversed(ang[1:-1])]
    rad = [math.radians(a) for a in ang]
    # finer sections at the nose and the tail
    tl = sorted(set([round(x, 4) for x in [i / 40 for i in range(41)] + [0.005, 0.012, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.095, 0.11, 0.125]]))
    N = len(tl) - 1
    rings, ts = [], []
    for i in range(N + 1):
        t = tl[i]
        y = -L / 2 + t * L
        nose = 0.11 if liner else 0.16
        tail = 0.26 if liner else 0.3
        if t < nose:
            u = t / nose
            r = R * math.sqrt(max(0.0, 1 - (1 - u) ** 2)) ** 0.9
            dz = -R * 0.25 * (1 - u) ** 2
        elif t > 1 - tail:
            u = (t - (1 - tail)) / tail
            r = R * (1 - 0.86 * u ** 1.3)
            dz = R * 0.75 * u ** 1.6
        else:
            r, dz = R, 0.0
        r = max(r, 0.02)
        ring = [V((r * math.sin(a), y, zc + dz + r * math.cos(a))) for a in rad]
        rings.append(ring)
        ts.append(t)
    K = len(rad)
    for i in range(N):
        tm = (ts[i] + ts[i + 1]) / 2
        for k in range(K):
            l = (k + 1) % K
            am = (ang[k] + (ang[l] if l else 360)) / 2
            am = am if am <= 180 else 360 - am
            cabin = 0.15 < tm < (0.78 if liner else 0.6)
            if 0.062 < tm < 0.088 and 44 < am < 66:
                mat = 'jetwin'
            elif cabin and 69 < am < 74:
                mat = 'jetwin'
            elif cabin and 79 < am < 93:
                mat = 'jetcoral' if liner else 'jetteal'
            elif am > 104:
                mat = 'belly'
            else:
                mat = 'livery'
            mb.quad(rings[i][k], rings[i + 1][k], rings[i + 1][l], rings[i][l], mat, smooth=True, nrm=(rings[i][k] + rings[i][l]) / 2 - V((0, rings[i][k].y, zc)))
    # close the tail
    c = sum(rings[-1], V()) / K
    for k in range(K):
        mb.poly([rings[-1][k], rings[-1][(k + 1) % K], c], 'livery')
    if liner:
        wy, wz = -2.5, zc - R * 0.55
        for s in (-1, 1):
            tip = _wing(mb, (s * R * 0.85, wy, wz), 16.5, 6.4, 1.6, math.radians(25), math.radians(5), 0.6, 0.16, s, winglet=2.2)
            # engine under the wing
            ex, ey = s * 5.6, wy - 1.8
            ez = wz - 1.35
            mb.tube([(ex, ey - 1.4, ez), (ex, ey + 2.8, ez)], 0.95, 'nacelle', n=16)
            mb.cyl((ex, ey - 1.42, ez), 0.8, 0.01, 'black', n=16) if False else None
            mb.poly([V((ex + 0.78 * math.sin(2 * math.pi * k / 14), ey - 1.43, ez + 0.78 * math.cos(2 * math.pi * k / 14))) for k in range(14)], 'black')
            mb.boxp(ex - 0.12, ey - 0.2, ez + 0.6, ex + 0.12, ey + 3.4, wz + 0.1, 'nacelle')
        # tailplane + fin
        for s in (-1, 1):
            _wing(mb, (s * 0.4, L / 2 - 6.5, zc + 0.9), 6.2, 3.6, 1.3, math.radians(30), math.radians(6), 0.3, 0.1, s)
        fin = [V((0, L / 2 - 7.5, zc + R * 0.7)), V((0, L / 2 - 0.6, zc + R * 0.7)), V((0, L / 2 + 0.6, zc + R + 6.2)), V((0, L / 2 - 2.4, zc + R + 6.2))]
        for s in (-1, 1):
            off = V((s * 0.18, 0, 0))
            mb.quad(*[p + off for p in fin], 'jetcoral', nrm=V((s, 0, 0)))
        mb.quad(fin[0] + V((-0.18, 0, 0)), fin[3] + V((-0.18, 0, 0)), fin[3] + V((0.18, 0, 0)), fin[0] + V((0.18, 0, 0)), 'jetcoral', nrm=V((0, -1, 0)))
        # gear
        gear = [(0, -L / 2 + 5.0, 0.5), (-3.8, wy + 5.2, 0.62), (3.8, wy + 5.2, 0.62)]
    else:
        wy, wz = 0.5, zc - R * 0.6
        for s in (-1, 1):
            _wing(mb, (s * R * 0.8, wy, wz), 7.6, 3.4, 1.0, math.radians(24), math.radians(4), 0.35, 0.1, s, winglet=1.0)
            # rear engines on the fuselage
            ex, ey, ez = s * (R + 0.75), L / 2 - 5.5, zc + 0.5
            mb.tube([(ex, ey - 1.3, ez), (ex, ey + 1.6, ez)], 0.55, 'nacelle', n=12)
            mb.poly([V((ex + 0.45 * math.sin(2 * math.pi * k / 12), ey - 1.31, ez + 0.45 * math.cos(2 * math.pi * k / 12))) for k in range(12)], 'black')
            mb.boxp(min(ex, s * R * 0.6), ey - 0.4, ez - 0.08, max(ex, s * R * 0.6), ey + 0.8, ez + 0.08, 'livery')
        fin = [V((0, L / 2 - 4.5, zc + R * 0.6)), V((0, L / 2 - 0.2, zc + R * 0.6)), V((0, L / 2 + 0.9, zc + R + 3.0)), V((0, L / 2 - 1.2, zc + R + 3.0))]
        for s in (-1, 1):
            off = V((s * 0.12, 0, 0))
            mb.quad(*[p + off for p in fin], 'jetteal', nrm=V((s, 0, 0)))
        for s in (-1, 1):
            _wing(mb, (0, L / 2 - 1.3, zc + R + 3.0), 3.2, 1.6, 0.8, math.radians(28), 0.0, 0.18, 0.08, s, mat_top='jetteal', mat_bot='jetteal')
        gear = [(0, -L / 2 + 3.0, 0.32), (-1.5, wy + 2.4, 0.38), (1.5, wy + 2.4, 0.38)]
    for (gx, gy, wr) in gear:
        top = zc - R * 0.7
        mb.cyl((gx, gy, wr), 0.09 if liner else 0.05, top - wr, 'metal', n=6)
        for dx in ((-0.32, 0.32) if liner else (-0.18, 0.18)):
            pts = [(gx + dx - 0.15, gy, wr), (gx + dx + 0.15, gy, wr)]
            mb.tube(pts, wr, 'tyre', n=12)
    o = realise(name, mb)
    if liner:
        o['colliders_json'] = '[[0, 0, 4.2, 37.6, 0, 7.5], [-5.6, -4.0, 2.2, 4.6, 0, 3.2], [5.6, -4.0, 2.2, 4.6, 0, 3.2]]'
    else:
        o['colliders_json'] = '[[0, 0, 2.4, 19.8, 0, 4.2]]'
    return o


def lighthouse(name='lighthouse'):
    """Coquina Key light: a white tapered tower with two red bands, a black lantern room with a
    gallery, on a coral-stone base, the keeper's cottage beside it"""
    mb = MB()
    n = 20
    mb.cyl((0, 0, 0), 3.4, 1.2, 'stone', n=8)
    zs = [1.2, 8.0, 10.0, 15.0, 17.0, 24.0]
    mats = ['lhwhite', 'lhred', 'lhwhite', 'lhred', 'lhwhite']
    r = lambda z: 2.7 - (z - 1.2) * (1.1 / 22.8)
    for i in range(len(mats)):
        mb.cyl((0, 0, zs[i]), r(zs[i]), zs[i + 1] - zs[i], mats[i], n=n, top=False, r2=r(zs[i + 1]))
    # little windows up the shaft
    for k, z in enumerate((4.5, 12.5, 20.0)):
        a = k * 2.1
        rr = r(z) + 0.02
        c, s = math.cos(a), math.sin(a)
        u = V((-s, c, 0))
        p = V((c * rr, s * rr, z))
        mb.quad(p - u * 0.3, p + u * 0.3, p + u * 0.3 + V((0, 0, 1.1)), p - u * 0.3 + V((0, 0, 1.1)), 'jetwin', nrm=V((c, s, 0)))
    # gallery deck + railing
    mb.cyl((0, 0, 24.0), 2.5, 0.25, 'lantern', n=n)
    ring = [(2.4 * math.cos(2 * math.pi * k / 16), 2.4 * math.sin(2 * math.pi * k / 16), 24.25) for k in range(17)]
    lib.railing(mb, ring, 1.0, 'lantern', post=0.8, r=0.03)
    # lantern room: glazing over the lamp, a domed cap and a vane
    mb.cyl((0, 0, 24.25), 1.45, 0.7, 'lantern', n=n, top=False)
    mb.cyl((0, 0, 24.95), 1.4, 2.0, 'glass', n=n, top=False)
    mb.cyl((0, 0, 25.2), 0.55, 1.4, 'lightbeam', n=12)
    mb.cyl((0, 0, 26.95), 1.55, 0.2, 'lantern', n=n)
    mb.cyl((0, 0, 27.15), 1.45, 1.0, 'lantern', n=n, r2=0.2)
    mb.cyl((0, 0, 28.15), 0.06, 1.4, 'lantern', n=6)
    # keeper's cottage
    cx = 8.5
    mb.boxp(cx - 3.5, -2.5, 0, cx + 3.5, 2.5, 3.0, 'lhwhite')
    for (x0, x1) in ((cx - 2.6, cx - 1.2), (cx + 1.2, cx + 2.6)):
        mb.quad(V((x0, -2.52, 1.0)), V((x1, -2.52, 1.0)), V((x1, -2.52, 2.2)), V((x0, -2.52, 2.2)), 'jetwin', nrm=V((0, -1, 0)))
    mb.quad(V((cx - 0.5, -2.52, 0.0)), V((cx + 0.5, -2.52, 0.0)), V((cx + 0.5, -2.52, 2.2)), V((cx - 0.5, -2.52, 2.2)), 'lhred', nrm=V((0, -1, 0)))
    apex = V((cx, 0, 5.0))
    eaves = [V((cx - 4.0, -3.0, 2.9)), V((cx + 4.0, -3.0, 2.9)), V((cx + 4.0, 3.0, 2.9)), V((cx - 4.0, 3.0, 2.9))]
    for i in range(4):
        mb.poly([eaves[i], eaves[(i + 1) % 4], apex], 'lhred')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 6.8, 6.8, 0, 28], [8.5, 0, 7, 5, 0, 5]]'
    return o


def flamingo(name='flamingo'):
    """a pink plastic lawn flamingo on wire legs (the collectible)"""
    mb = MB()
    rng = type('Smooth', (), {'uniform': lambda self, a, b: 0.0})()
    for (y, z, r) in ((-0.14, 0.64, 0.1), (-0.03, 0.63, 0.13), (0.09, 0.64, 0.12), (0.18, 0.66, 0.08)):
        blob(mb, V((0, y, z)), r, 'flamingo', rng, n=2, squash=0.85)
    mb.tube([(0, 0.18, 0.66), (0, 0.27, 0.6), (0, 0.32, 0.55)], 0.06, 'flamingo', n=8)
    neck = [V((0, -0.2 - 0.06 * math.sin(u * math.pi) - u * 0.05, 0.65 + u * 0.33)) for u in [i / 8 for i in range(9)]]
    mb.tube(neck, 0.04, 'flamingo', n=8)
    hd = neck[-1]
    mb.tube([hd + V((0, 0.03, 0)), hd + V((0, -0.08, 0.0))], 0.055, 'flamingo', n=8)
    mb.tube([hd + V((0, -0.08, 0)), hd + V((0, -0.16, -0.05))], 0.025, 'black', n=6)
    for x in (-0.05, 0.05):
        mb.tube([(x, 0.0, 0.0), (x, 0.0, 0.55)], 0.008, 'metal', n=4)
    o = realise(name, mb)
    o['colliders_json'] = '[]'
    return o


BUILDERS_NEW = {
    'ramp_a': ramp,
    'container_a': lambda: container('container_a', 'cont_red'),
    'container_b': lambda: container('container_b', 'cont_blue'),
    'container_c': lambda: container('container_c', 'cont_green'),
    'container_d': lambda: container('container_d', 'cont_orange'),
    'jet_a': lambda: jet('jet_a', 'liner'),
    'jet_b': lambda: jet('jet_b', 'biz'),
    'lighthouse': lighthouse,
    'flamingo': flamingo,
}

BUILDERS = {
    'palm_royal': lambda: palm('palm_royal', 12.5, 0.02, 15, 1, 'royal'),
    'palm_coco': lambda: palm('palm_coco', 9.5, 0.28, 14, 2, 'coconut'),
    'palm_coco2': lambda: palm('palm_coco2', 8.0, -0.2, 13, 3, 'coconut'),
    'palm_sabal': lambda: palm('palm_sabal', 6.5, 0.05, 16, 4, 'sabal'),
    'streetlight': streetlight,
    'signal': traffic_signal,
    'bench': bench,
    'hydrant': hydrant,
    'trash': trashcan,
    'busstop': bus_shelter,
    'umbrella_a': lambda: umbrella('umbrella_a', 'stripe1', 'stripe2'),
    'umbrella_b': lambda: umbrella('umbrella_b', 'teal', 'stripe2'),
    'lounger': lounger,
    'lifeguard': lifeguard,
    'shrub': shrub,
    'seagrape': seagrape,
    'bollard': bollard,
    'newsbox': newsbox,
    'boat_a': lambda: boat('boat_a', 'cruiser'),
    'boat_b': lambda: boat('boat_b', 'console'),
    **BUILDERS_NEW,
}

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = [a for a in argv if not a.startswith('--')] or list(BUILDERS)
    lib.reset()
    objs = []
    for i, n in enumerate(names):
        o = BUILDERS[n]()
        objs.append(o)
        print('STATS', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris')
    if '--preview' in argv:
        x = 0
        for o in objs:
            w = max(1.5, o.dimensions.x)
            o.location.x = x + w / 2
            x += w + 1.0
        lib.preview(os.path.join(lib.SRC, 'renders', 'props_row.png'), lib.V((x / 2, 0, 2.5)), x * 0.62, yaw=0.0, pitch=0.12, lens=35, res=(1800, 700), samples=48, engine='BLENDER_EEVEE')
        if '--boats' in argv:
            for o in objs:
                o.hide_render = not o.name.startswith('boat')
            for o in objs:
                if o.name.startswith('boat'):
                    lib.preview(os.path.join(lib.SRC, 'renders', f'{o.name}.png'), lib.V((o.location.x, 0, 1.0)), 13, yaw=0.9, pitch=0.18, lens=40, res=(900, 600), samples=64)
            sys.exit(0)
        if '--plants' in argv:
            for o in objs:
                o.hide_render = o.name not in ('shrub', 'seagrape')
            t = [o for o in objs if o.name == 'seagrape'][0]
            sh = [o for o in objs if o.name == 'shrub'][0]
            lib.preview(os.path.join(lib.SRC, 'renders', 'plant_tree.png'), lib.V((t.location.x, 0, 2.6)), 9, yaw=0.4, pitch=0.12, lens=40, res=(900, 700), samples=64)
            lib.preview(os.path.join(lib.SRC, 'renders', 'plant_shrub.png'), lib.V((sh.location.x, 0, 0.5)), 3.2, yaw=0.4, pitch=0.25, lens=40, res=(900, 700), samples=64)
            sys.exit(0)
        lib.preview(os.path.join(lib.SRC, 'renders', 'props_palm.png'), lib.V((objs[0].location.x, 0, 8)), 14, yaw=0.3, pitch=0.25, lens=40, res=(900, 900), samples=48, engine='BLENDER_EEVEE')
