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
    mb = MB()
    for x in (-0.8, 0.8):
        mb.boxp(x - 0.04, -0.25, 0, x + 0.04, 0.25, 0.45, 'pole')
        mb.boxp(x - 0.04, 0.2, 0.45, x + 0.04, 0.27, 0.9, 'pole')
    for k in range(4):
        mb.boxp(-1.0, -0.25 + k * 0.12, 0.45, 1.0, -0.25 + k * 0.12 + 0.09, 0.49, 'wood')
    for k in range(3):
        mb.boxp(-1.0, 0.27, 0.55 + k * 0.12, 1.0, 0.31, 0.64 + k * 0.12, 'wood')
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 2.0, 0.6, 0, 0.9]]'
    return o


def hydrant(name='hydrant'):
    mb = MB()
    mb.cyl((0, 0, 0), 0.16, 0.06, 'yellow', n=12)
    mb.cyl((0, 0, 0.06), 0.12, 0.55, 'yellow', n=12)
    mb.cyl((0, 0, 0.61), 0.14, 0.06, 'yellow', n=12)
    mb.cyl((0, 0, 0.67), 0.1, 0.1, 'yellow', n=12, r2=0.04)
    for a in (0, math.pi):
        mb.tube([(math.cos(a) * 0.1, math.sin(a) * 0.1, 0.42), (math.cos(a) * 0.2, math.sin(a) * 0.1, 0.42)], 0.045, 'yellow', n=8)
    mb.tube([(0, -0.1, 0.38), (0, -0.21, 0.38)], 0.06, 'yellow', n=8)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.35, 0.35, 0, 0.8]]'
    o['breakable'] = 1
    return o


def trashcan(name='trash'):
    mb = MB()
    mb.cyl((0, 0, 0), 0.3, 0.95, 'polegreen', n=16)
    mb.cyl((0, 0, 0.95), 0.33, 0.08, 'pole', n=16)
    mb.cyl((0, 0, 1.03), 0.18, 0.1, 'pole', n=12, r2=0.05)
    o = realise(name, mb)
    o['colliders_json'] = '[[0, 0, 0.6, 0.6, 0, 1.1]]'
    o['breakable'] = 1
    return o


def bus_shelter(name='busstop'):
    mb = MB()
    W, D, H = 4.0, 1.6, 2.6
    for (x, y) in [(-W / 2, D / 2), (W / 2, D / 2), (-W / 2, -D / 2 + 0.2), (W / 2, -D / 2 + 0.2)]:
        mb.boxp(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, H, 'pole')
    mb.boxp(-W / 2 - 0.2, -D / 2 - 0.2, H, W / 2 + 0.2, D / 2 + 0.1, H + 0.12, 'teal', bottom=True)
    # back glass + an ad panel
    mb.quad(V((-W / 2, D / 2, 0.15)), V((W / 2, D / 2, 0.15)), V((W / 2, D / 2, H - 0.1)), V((-W / 2, D / 2, H - 0.1)), 'glass', nrm=V((0, -1, 0)), uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    mb.boxp(W / 2 - 0.05, -D / 2 + 0.2, 0.3, W / 2 + 0.05, D / 2, 2.2, 'lightwarm')
    for k in range(3):
        mb.boxp(-1.4, D / 2 - 0.45 + k * 0.1, 0.45, 1.4, D / 2 - 0.37 + k * 0.1, 0.48, 'wood')
    mb.boxp(-1.4, D / 2 - 0.45, 0.0, -1.35, D / 2 - 0.2, 0.45, 'pole')
    mb.boxp(1.35, D / 2 - 0.45, 0.0, 1.4, D / 2 - 0.2, 0.45, 'pole')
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
