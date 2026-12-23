# Neo Tokyo's walls (and Neon Miami's, boostmiamifacades.py): seven kinds of facade each, modelled in full (rooms behind the glass, balconies, pipes,
# air conditioners, capsules) and rendered in Cycles as tiles 12 m wide and 24 m high, seven storeys of
# four bays, seamless both ways. Two pictures of each: `a`, the wall in the city's light with every room
# dark; `b`, only what the rooms' own lamps light. The game adds them, room by room, so no two towers
# are lit alike and a wall costs it two look-ups.
#   blender -b --python blender/boostfacades.py -- <folder> <kind> [samples]   ->  <folder>/<kind>_a.png, _b.png
# (tools/boost/facades.py packs the lot into public/boost/)
import bpy, sys, math, random, os

OUT, KIND = sys.argv[sys.argv.index('--') + 1:][:2]
SAMPLES = int((sys.argv[sys.argv.index('--') + 3:] or ['48'])[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
W, H, BAY, FL = 12.0, 24.0, 3.0, 24.0 / 7
R = random.Random({'flats': 1, 'office': 2, 'capsule': 3, 'works': 4, 'club': 5, 'block': 6, 'street': 7, 'condo': 8, 'glass': 9, 'deco': 10, 'stucco': 11, 'lounge': 12, 'ribbon': 13, 'strip': 14}[KIND])
MATS = {}


def hexc(h):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(((h >> s) & 255) / 255) for s in (16, 8, 0)) + (1,)


def mat(name, col=0x808080, rough=0.7, metal=0.0, emit=None, power=0.0, room=False):
    """room: a lamp that belongs to a room (only on for the `b` picture)"""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hexc(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit is not None:
        b.inputs['Emission Color'].default_value = hexc(emit)
        b.inputs['Emission Strength'].default_value = power
    m['power'] = power
    m['room'] = room
    MATS[name] = m
    return m


# the tile's geometry goes into one mesh, which is then set out nine times round itself
V, F, FM, ML = [], [], [], []


def mi(m):
    if m not in ML:
        ML.append(m)
    return ML.index(m)


def box(x0, x1, y0, y1, z0, z1, m):
    """x along the wall, y out from it (negative: out), z up"""
    i = len(V)
    V.extend([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])
    for f in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)):
        F.append(tuple(i + k for k in f))
        FM.append(mi(m))


def cyl(p, q, r, m, n=10):
    from mathutils import Vector
    a, b = Vector(p), Vector(q)
    d = (b - a).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    i = len(V)
    for c in (a, b):
        for k in range(n):
            t = k / n * math.tau
            V.append(tuple(c + (u * math.cos(t) + v * math.sin(t)) * r))
    for k in range(n):
        j = (k + 1) % n
        F.append((i + k, i + j, i + n + j, i + n + k))
        FM.append(mi(m))
    F.append(tuple(i + n + k for k in range(n)))
    FM.append(mi(m))
    F.append(tuple(i + n - 1 - k for k in range(n)))
    FM.append(mi(m))


CONC = mat('conc', 0x6f6c78, 0.85)
CONC2 = mat('conc2', 0x4d4a58, 0.9)
DARK = mat('dark', 0x23222c, 0.6)
STEEL = mat('steel', 0x878c98, 0.38, 0.8)
RAIL = mat('rail', 0x565b68, 0.4, 0.7)
WHITE = mat('white', 0xc9ccd0, 0.5)
RUST = mat('rust', 0x7d4a35, 0.8)
TILE = mat('tile', 0x57505e, 0.35)
BLACK = mat('black', 0x0d0d13, 0.4)
WALLIN = mat('wallin', 0xd8cfc0, 0.9)
WOOD = mat('wood', 0x7a5236, 0.7)
LAMP = mat('lamp', 0xffffff, 0.5, 0, 0xffe2bd, 26, True)
LAMP2 = mat('lamp2', 0xffffff, 0.5, 0, 0xfff4e6, 20, True)
PAPER = mat('paper', 0xffffff, 0.9, 0, 0xffd9a8, 1.5, True)
CURT = [mat(f'curt{k}', c, 0.95) for k, c in enumerate((0xb9a58a, 0x8d5f6a, 0x5f7f8d, 0xd9d2c4, 0x7d8a5a))]
NEON = {n: mat('neon_' + n, 0xffffff, 0.4, 0, c, p) for n, c, p in (('pink', 0xff2d92, 9), ('cyan', 0x22d8ff, 8), ('amber', 0xffa22e, 8), ('red', 0xff2a2a, 8), ('green', 0x5dff7a, 6), ('violet', 0x8a4dff, 10), ('white', 0xeaf2ff, 5))}
g = bpy.data.materials.new('glass')
g.use_nodes = True
nt = g.node_tree
nt.nodes.clear()
o = nt.nodes.new('ShaderNodeOutputMaterial')
mx = nt.nodes.new('ShaderNodeMixShader')
tr = nt.nodes.new('ShaderNodeBsdfTransparent')
gl = nt.nodes.new('ShaderNodeBsdfGlossy')
gl.inputs['Roughness'].default_value = 0.08
gl.inputs['Color'].default_value = (0.55, 0.6, 0.8, 1)
tr.inputs['Color'].default_value = (0.86, 0.9, 0.93, 1)
mx.inputs['Fac'].default_value = 0.16
nt.links.new(tr.outputs[0], mx.inputs[1])
nt.links.new(gl.outputs[0], mx.inputs[2])
nt.links.new(mx.outputs[0], o.inputs[0])
g['power'], g['room'] = 0.0, False
GLASS = g


def room(x0, x1, z0, z1, y=0.0, deep=2.6, curtain=0.35, lamp=LAMP, stuff=True, inner=WALLIN):
    """an opening with a real room behind it: walls, a lamp on the ceiling, some furniture, maybe a curtain"""
    t = 0.04
    box(x0, x1, y + deep, y + deep + t, z0, z1, inner)
    box(x0 - t, x0, y, y + deep, z0, z1, inner)
    box(x1, x1 + t, y, y + deep, z0, z1, inner)
    box(x0, x1, y, y + deep, z0 - t, z0, WOOD)
    box(x0, x1, y, y + deep, z1, z1 + t, inner)
    w = x1 - x0
    cx = (x0 + x1) / 2
    box(cx - w * 0.22, cx + w * 0.22, y + deep * 0.35, y + deep * 0.62, z1 - 0.07, z1 - 0.03, lamp)
    if stuff:
        for _ in range(R.randint(1, 3)):
            a = R.uniform(x0, x1 - 0.5)
            hh = R.uniform(0.4, 1.7)
            box(a, a + R.uniform(0.35, 0.9), y + deep - R.uniform(0.4, 1.0), y + deep, z0, min(z1 - 0.2, z0 + hh), R.choice((WOOD, DARK, WHITE, CURT[1], CURT[2])))
        if R.random() < 0.28:
            # somebody at the window
            a = R.uniform(x0 + 0.3, x1 - 0.3)
            box(a - 0.2, a + 0.2, y + 0.5, y + 0.75, z0, z0 + 1.25, DARK)
            box(a - 0.1, a + 0.1, y + 0.5, y + 0.72, z0 + 1.28, z0 + 1.55, DARK)
    if R.random() < curtain:
        c = R.choice(CURT)
        s = R.uniform(0.25, 0.6) * w
        n = int(s / 0.09)
        for k in range(n):
            a = x0 + k * s / n
            box(a, a + s / n * 0.75, y + 0.16 + 0.05 * (k % 2), y + 0.2 + 0.05 * (k % 2), z0 + 0.03, z1 - 0.03, c)
    elif R.random() < curtain:
        # a blind, part way down
        d = R.uniform(0.3, 0.8) * (z1 - z0)
        for k in range(int(d / 0.09)):
            box(x0 + 0.02, x1 - 0.02, y + 0.14, y + 0.17, z1 - 0.06 - k * 0.09, z1 - 0.02 - k * 0.09, WHITE)


def wallgrid(m, holes, y=0.0, thick=0.35):
    """a wall with openings cut from it: holes are (x0, x1, z0, z1), one or more to a bay"""
    xs = sorted({0.0, W, *[a for h in holes for a in h[:2]]})
    zs = sorted({0.0, H, *[a for h in holes for a in h[2:]]})
    for i in range(len(xs) - 1):
        run = None
        for j in range(len(zs) - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            solid = not any(a < cx < b and c < cz < d for a, b, c, d in holes)
            if solid:
                run = [run[0] if run else zs[j], zs[j + 1]]
            if (not solid or j == len(zs) - 2) and run:
                box(xs[i], xs[i + 1], y, y + thick, run[0], run[1], m)
                run = None


def aircon(x, y, z):
    box(x, x + 0.85, y - 0.36, y, z, z + 0.62, WHITE)
    cyl((x + 0.32, y - 0.37, z + 0.31), (x + 0.32, y - 0.385, z + 0.31), 0.25, DARK, 14)
    cyl((x + 0.32, y - 0.385, z + 0.31), (x + 0.32, y - 0.395, z + 0.31), 0.07, WHITE, 8)


def pipe(x, z0, z1, r, m, y=-0.12):
    cyl((x, y, z0), (x, y, z1), r, m, 10)
    z = z0 + 0.9
    while z < z1:
        cyl((x, y, z), (x, y, z + 0.1), r * 1.25, m, 10)
        z += FL


# ------------------------------------------------------------------ the kinds
def flats():
    holes = []
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            holes.append((x + 0.28, x + 2.72, z + 0.18, z + 2.5))
    wallgrid(CONC, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            room(x + 0.28, x + 2.72, z + 0.18, z + 2.5, 0.35, curtain=0.55)
            box(x + 0.28, x + 2.72, 0.2, 0.22, z + 0.18, z + 2.5, GLASS)
            for a in (0.28, 1.47, 2.66):
                box(x + a, x + a + 0.06, 0.14, 0.24, z + 0.18, z + 2.5, WHITE)
            # the balcony: slab, side wall, rails or a solid front, things left out on it
            box(x, x + BAY, -1.15, 0, z - 0.02, z + 0.14, CONC2)
            box(x - 0.05, x + 0.05, -1.15, 0, z + 0.14, z + 2.9, CONC2)
            kind = R.random()
            if kind < 0.4:
                box(x + 0.05, x + 2.95, -1.15, -1.09, z + 0.14, z + 1.12, R.choice((CONC, TILE, WHITE)))
            else:
                box(x + 0.05, x + 2.95, -1.15, -1.08, z + 1.05, z + 1.13, RAIL)
                for k in range(20):
                    box(x + 0.1 + k * 0.145, x + 0.125 + k * 0.145, -1.13, -1.1, z + 0.14, z + 1.05, RAIL)
            if R.random() < 0.7:
                aircon(x + R.choice((0.2, 1.9)), -0.35, z + 0.14)
            if R.random() < 0.45:
                cyl((x + 0.2, -0.8, z + 2.2), (x + 2.8, -0.8, z + 2.2), 0.02, RAIL, 6)
                a = 0.3
                while a < 2.3:
                    ww = R.uniform(0.3, 0.6)
                    if R.random() < 0.75:
                        box(x + a, x + a + ww, -0.81, -0.79, z + 2.2 - R.uniform(0.6, 1.1), z + 2.2, R.choice(CURT + [WHITE]))
                    a += ww + 0.08
            if R.random() < 0.3:
                box(x + 2.2, x + 2.65, -0.95, -0.55, z + 0.14, z + 0.45, RUST)
                box(x + 2.15, x + 2.7, -1.0, -0.5, z + 0.45, z + 0.95, mat('leafy', 0x3c6b3a, 0.9))
    pipe(5.98, 0, H, 0.09, RAIL, -0.2)
    pipe(0.0, 0, H, 0.07, RUST, -1.25)


def office():
    holes = [(b * BAY + 0.14, b * BAY + 2.86, f * FL + 0.75, f * FL + 3.2) for f in range(7) for b in range(4)]
    wallgrid(DARK, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            room(x + 0.02, x + 2.98, z + 0.4, z + 3.25, 0.4, 4.2, 0.22, LAMP2)
            box(x + 0.3, x + 2.7, 1.8, 2.1, z + 3.12, z + 3.17, LAMP2)
            box(x + 0.14, x + 2.86, 0.1, 0.12, z + 0.75, z + 3.2, GLASS)
            for a in (0.0, 1.0, 2.0):
                box(x + a - 0.04, x + a + 0.04, -0.12, 0.1, z + 0.6, z + 3.3, STEEL)
            box(x, x + BAY, -0.06, 0.05, z + 0.1, z + 0.6, TILE)
            box(x + 0.25, x + 2.75, -0.1, -0.05, z + 0.28, z + 0.36, STEEL)
        box(0, W, -0.32, 0, z - 0.05, z + 0.09, STEEL)
    for b in (0, 2):
        box(b * BAY - 0.2, b * BAY + 0.2, -0.45, 0, 0, H, CONC2)
        box(b * BAY - 0.05, b * BAY + 0.05, -0.49, -0.45, 0, H, NEON['cyan'] if b else NEON['violet'])


def capsule():
    box(0, W, 0.9, 1.1, 0, H, DARK)
    for f in range(7):
        for b in range(4):
            x, z = b * BAY, f * FL
            y = -R.choice((0.0, 0.25, 0.6, 1.0))
            m = R.choice((WHITE, WHITE, CONC, mat('cap2', 0xb4aebc, 0.5)))
            x0, x1, z0, z1 = x + 0.12, x + 2.88, z + 0.16, z + FL - 0.16
            cx, cz, rr = (x0 + x1) / 2, (z0 + z1) / 2, 0.88
            # the capsule's face, a round window let into it
            n = 28
            ring = [(cx + math.cos(k / n * math.tau) * rr, cz + math.sin(k / n * math.tau) * rr) for k in range(n)]

            def edge(px, pz):
                dx, dz = px - cx, pz - cz
                s = min(((x1 - cx) / abs(dx)) if abs(dx) > 1e-6 else 9e9, ((z1 - cz) / abs(dz)) if abs(dz) > 1e-6 else 9e9)
                return cx + dx * s, cz + dz * s
            for k in range(n):
                a, c = ring[k], ring[(k + 1) % n]
                A, C = edge(*a), edge(*c)
                i = len(V)
                V.extend([(a[0], y, a[1]), (c[0], y, c[1]), (C[0], y, C[1]), (A[0], y, A[1]), (a[0], y + 0.4, a[1]), (c[0], y + 0.4, c[1])])
                F.append((i + 3, i + 2, i + 1, i))
                FM.append(mi(m))
                F.append((i, i + 1, i + 5, i + 4))
                FM.append(mi(DARK))
            for px, pz in ((x0, z0), (x1, z0), (x1, z1), (x0, z1)):
                pass
            for q in ((x0, x0 + 0.05), (x1 - 0.05, x1)):
                box(q[0], q[1], y, y + 1.6, z0, z1, m)
            for q in ((z0, z0 + 0.05), (z1 - 0.05, z1)):
                box(x0, x1, y, y + 1.6, q[0], q[1], m)
            for k in range(n):
                a, c = ring[k], ring[(k + 1) % n]
                cyl((a[0], y - 0.03, a[1]), (c[0], y - 0.03, c[1]), 0.05, STEEL, 6)
            box(cx - rr, cx + rr, y + 0.2, y + 0.22, cz - rr, cz + rr, GLASS)
            room(cx - 1.1, cx + 1.1, cz - 1.05, cz + 1.05, y + 0.42, 1.9, 0.35)
            # a duct and a box of plant under some
            if R.random() < 0.5:
                box(x0 + 0.1, x0 + 0.8, y - 0.25, y, z0 + 0.06, z0 + 0.4, STEEL)
            if R.random() < 0.3:
                box(x1 - 0.42, x1 - 0.34, y - 0.05, y, z0 + 0.3, z1 - 0.3, NEON[R.choice(('cyan', 'pink', 'amber'))])
    for x in (0.0, 6.0):
        for k, r in ((-0.0, 0.07), (0.18, 0.05)):
            pipe(x + k - 0.05, 0, H, r, STEEL, 0.4)


def works():
    holes = []
    for f in range(7):
        for b in range(4):
            if (f * 3 + b * 5) % 4 != 1:
                holes.append((b * BAY + 0.8, b * BAY + 2.2, f * FL + 1.2, f * FL + 2.5))
    wallgrid(CONC2, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            box(x + 0.02, x + 0.14, -0.1, 0, z, z + FL, STEEL)
            if (f * 3 + b * 5) % 4 != 1:
                room(x + 0.8, x + 2.2, z + 1.2, z + 2.5, 0.35, 2.0, 0.1, LAMP)
                box(x + 0.8, x + 2.2, 0.15, 0.17, z + 1.2, z + 2.5, GLASS)
                for k in range(4):
                    box(x + 0.8 + k * 0.45, x + 0.84 + k * 0.45, 0.05, 0.12, z + 1.2, z + 2.5, RAIL)
                box(x + 0.7, x + 2.3, -0.08, 0, z + 1.08, z + 1.2, STEEL)
            else:
                # a fan in a housing, a lamp over it
                box(x + 0.45, x + 2.55, -0.7, 0, z + 0.7, z + 2.8, STEEL)
                cyl((x + 1.5, -0.71, z + 1.75), (x + 1.5, -0.74, z + 1.75), 0.85, BLACK, 24)
                for k in range(6):
                    a = k / 6 * math.tau
                    cyl((x + 1.5, -0.78, z + 1.75), (x + 1.5 + math.cos(a) * 0.8, -0.76, z + 1.75 + math.sin(a) * 0.8), 0.07, RAIL, 5)
                box(x + 0.45, x + 2.55, -0.76, -0.7, z + 2.86, z + 2.92, NEON['red'])
            for _ in range(5):
                a, c = R.uniform(0.1, 2.5), R.uniform(0.1, 0.8)
                box(x + a, x + a + R.uniform(0.15, 0.6), -R.uniform(0.05, 0.3), 0, z + c, z + c + R.uniform(0.1, 0.35), R.choice((STEEL, RUST, DARK, CONC)))
        if f % 2 == 0:
            cyl((0, -0.5, z + 0.25), (W, -0.5, z + 0.25), 0.2, STEEL, 12)
            cyl((0, -0.32, z + 0.62), (W, -0.32, z + 0.62), 0.09, RUST, 10)
        else:
            box(0, W, -0.9, 0, z - 0.04, z + 0.06, DARK)
            box(0, W, -0.92, -0.88, z + 0.98, z + 1.04, RAIL)
            for k in range(24):
                box(k * 0.5, k * 0.5 + 0.03, -0.91, -0.89, z, z + 1.0, RAIL)
    for x, r, m in ((2.95, 0.3, STEEL), (3.45, 0.12, RUST), (8.9, 0.42, RUST), (9.55, 0.1, STEEL)):
        pipe(x, 0, H, r, m, -0.45)


def club():
    holes = [(b * BAY + (0.1 if b % 2 == 0 else 0.0), b * BAY + (3.0 if b % 2 == 0 else 2.9), f * FL + 0.5, f * FL + 3.0) for f in range(7) for b in range(4)]
    wallgrid(BLACK, holes)
    cols = ('pink', 'cyan', 'amber', 'violet')
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            hue = R.choice((0xff5aa8, 0x58d8ff, 0xffb45a, 0xb07aff, 0xff7a4a, 0xfff0d8))
            lm = mat(f'lm{hue:x}', 0xffffff, 0.5, 0, hue, 26, True)
            room(x + 0.02, x + 2.98, z + 0.5, z + 3.0, 0.4, 3.4, 0.12, lm)
            for _ in range(3):
                # bar tables, people standing at them
                a = R.uniform(0.3, 2.6)
                box(x + a, x + a + 0.3, 1.4, 1.7, z + 0.5, z + 0.5 + R.uniform(1.0, 1.7), DARK)
            box(x + 0.0, x + 3.0, 0.1, 0.12, z + 0.5, z + 3.0, GLASS)
            box(x - 0.05, x + 0.05, -0.15, 0.1, z + 0.4, z + 3.1, STEEL)
        box(0, W, -0.55, 0, z - 0.1, z + 0.28, DARK)
        box(0, W, -0.6, -0.55, z + 0.05, z + 0.12, NEON[cols[f % 4]])
        if f in (1, 4):
            box(0, W, -1.3, -0.5, z - 0.06, z + 0.02, STEEL)
            box(0, W, -1.32, -1.28, z + 0.02, z + 0.95, GLASS)
    for x, c in ((5.9, 'pink'), (6.15, 'cyan')):
        box(x, x + 0.09, -0.72, -0.62, 0, H, NEON[c])
    box(5.7, 6.45, -0.62, 0, 0, H, BLACK)


def block():
    holes = []
    for f in range(7):
        for b in range(4):
            x, z = b * BAY, f * FL
            holes += [(x + 0.35, x + 1.35, z + 0.9, z + 2.5), (x + 1.65, x + 2.65, z + 0.9, z + 2.5)]
    wallgrid(TILE, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            lit = R.random() < 0.3
            for a in (0.35, 1.65):
                if R.random() < 0.16:
                    # shuttered
                    for k in range(14):
                        box(x + a, x + a + 1.0, 0.02, 0.08, z + 0.9 + k * 0.114, z + 0.99 + k * 0.114, STEEL)
                    continue
                room(x + a, x + a + 1.0, z + 0.9, z + 2.5, 0.35, 1.9, 0.6)
                box(x + a, x + a + 1.0, 0.16, 0.18, z + 0.9, z + 2.5, GLASS)
                box(x + a + 0.47, x + a + 0.53, 0.1, 0.2, z + 0.9, z + 2.5, WHITE)
                box(x + a - 0.08, x + a + 1.08, -0.12, 0, z + 0.78, z + 0.9, CONC)
                if R.random() < 0.4:
                    aircon(x + a + 0.05, 0.0, z + 0.1)
            if R.random() < 0.35:
                # an awning over a window
                i = len(V)
                a = R.choice((0.3, 1.6))
                V.extend([(x + a, 0, z + 2.85), (x + a + 1.1, 0, z + 2.85), (x + a + 1.1, -0.7, z + 2.5), (x + a, -0.7, z + 2.5)])
                F.append((i, i + 3, i + 2, i + 1))
                FM.append(mi(R.choice(CURT)))
        box(0, W, -0.14, 0, z - 0.06, z + 0.12, CONC)
    pipe(3.0, 0, H, 0.08, RUST)
    pipe(9.0, 0, H, 0.1, RAIL)
    for k in range(60):
        # a fire ladder
        box(8.55, 8.85, -0.3, -0.27, k * 0.4, k * 0.4 + 0.03, RAIL)
    for x in (8.55, 8.85):
        box(x, x + 0.04, -0.32, -0.26, 0, H, RAIL)


def street():
    """three pairs of storeys: a shopfront with a lit fascia, a floor of windows over it"""
    CL = [0xc4283a, 0x1d3f8f, 0xd8a03a, 0x1f6b56, 0x7a1f6a, 0xd8d2c4]
    holes = []
    for p in range(3):
        z = p * 2 * FL
        for b in range(4):
            holes.append((b * BAY + 0.15, b * BAY + 2.85, z + 0.05, z + 2.55))
            holes.append((b * BAY + 0.4, b * BAY + 2.6, z + FL + 0.8, z + FL + 2.6))
    wallgrid(CONC2, holes)
    for p in range(3):
        z = p * 2 * FL
        for b in range(4):
            x = b * BAY
            hue = R.choice((0xffd9a0, 0xfff2de, 0xffb067, 0xa8e8ff, 0xff9ac8))
            lm = mat(f'sm{hue:x}', 0xffffff, 0.5, 0, hue, 34, True)
            room(x + 0.15, x + 2.85, z + 0.05, z + 2.55, 0.35, 3.2, 0.0, lm)
            box(x + 0.4, x + 2.6, 1.4, 2.4, z + 2.48, z + 2.53, lm)
            for r_ in range(3):
                # shelves of goods along the back, a counter
                box(x + 0.2, x + 2.8, 3.1, 3.4, z + 0.5 + r_ * 0.62, z + 0.54 + r_ * 0.62, WOOD)
                a = x + 0.25
                while a < x + 2.7:
                    ww = R.uniform(0.08, 0.25)
                    box(a, a + ww * 0.85, 3.12, 3.35, z + 0.54 + r_ * 0.62, z + 0.54 + r_ * 0.62 + R.uniform(0.15, 0.45), mat(f'good{R.randrange(6)}', CL[R.randrange(6)], 0.6))
                    a += ww
            box(x + 0.3, x + 1.6, 1.0, 1.5, z + 0.05, z + 1.0, WOOD)
            box(x + 0.15, x + 2.85, 0.1, 0.12, z + 0.05, z + 2.55, GLASS)
            for a in (0.12, 1.5, 2.84):
                box(x + a, x + a + 0.05, 0.05, 0.16, z + 0.05, z + 2.55, STEEL)
            # the fascia: a lit box sign in a shop's colour; a cloth curtain across some doors
            col = R.choice(CL)
            ce = mat(f'fas{col:x}', col, 0.6, 0, col, 2.6)
            box(x + 0.12, x + 2.88, -0.35, 0, z + 2.65, z + 3.3, ce)
            a = x + 0.4
            while a < x + 2.5:
                ww = R.uniform(0.2, 0.42)
                hh = R.uniform(0.25, 0.42)
                box(a, a + ww * 0.7, -0.38, -0.35, z + 2.97 - hh / 2, z + 2.97 + hh / 2, mat('ink', 0xffffff, 0.6, 0, 0xffffff, 5))
                a += ww
            if R.random() < 0.6:
                for k in range(5):
                    box(x + 0.3 + k * 0.48, x + 0.74 + k * 0.48, -0.06, -0.04, z + 1.75, z + 2.5, mat(f'nor{col:x}', col, 0.9))
            if R.random() < 0.5:
                # paper lanterns
                for k in range(3):
                    c = x + 0.5 + k * 0.95
                    for zz, r0 in ((0, 0.15), (0.1, 0.2), (0.2, 0.21), (0.3, 0.2), (0.4, 0.15)):
                        cyl((c, -0.62, z + 1.9 + zz), (c, -0.62, z + 2.0 + zz), r0, mat('lant', 0xff5a2a, 0.8, 0, 0xff4a18, 5), 12)
            if R.random() < 0.6:
                box(x + 2.3, x + 2.75, -0.5, -0.05, z + 0.02, z + 1.8, mat(f'vend{R.randrange(3)}', R.choice((0xc4283a, 0x2f6fd0, 0xe8e8ee)), 0.4))
                box(x + 2.34, x + 2.71, -0.52, -0.5, z + 0.8, z + 1.65, mat('vendl', 0xffffff, 0.5, 0, 0xdff2ff, 5))
            room(x + 0.4, x + 2.6, z + FL + 0.8, z + FL + 2.6, 0.35, 2.4, 0.4)
            box(x + 0.4, x + 2.6, 0.15, 0.17, z + FL + 0.8, z + FL + 2.6, GLASS)
            box(x + 1.46, x + 1.54, 0.08, 0.2, z + FL + 0.8, z + FL + 2.6, WHITE)
            if R.random() < 0.6:
                aircon(x + 0.3, 0.0, z + FL + 0.08)
            box(x + 0.3, x + 2.7, -0.1, 0, z + FL + 0.68, z + FL + 0.8, STEEL)
        box(0, W, -0.45, 0, z + FL * 2 - 0.2, z + FL * 2, DARK)


# (Neon Miami's: condo, glass, deco, stucco, lounge, ribbon, strip)
MIAMI = KIND in ('condo', 'glass', 'deco', 'stucco', 'lounge', 'ribbon', 'strip')
if MIAMI:
    f_ = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'boostmiamifacades.py')
    exec(compile(open(f_).read(), f_, 'exec'))
globals()[KIND]()

me = bpy.data.meshes.new('tile')
me.from_pydata(V, [], F)
for m in ML:
    me.materials.append(m)
for p, k in zip(me.polygons, FM):
    p.material_index = k
me.update()
for i in (-1, 0, 1):
    for j in (-1, 0, 1):
        ob = bpy.data.objects.new(f't{i}{j}', me)
        ob.location = (i * W, 0, j * H)
        SC.collection.objects.link(ob)

# the city's light on the wall: magenta one side, cyan the other, the street's glow from underneath
suns = []
# (over Miami the sun's just down: warm from one side, the sea's blue-green from the other)
RIG = (((1.0, 0.75, 0.05), 0xff7a5a, 0.95, 50), ((-1.0, 0.8, 0.1), 0x35c8e8, 0.75, 50), ((0.1, 0.55, 1.0), 0xff6fb0, 0.45, 60), ((0.15, 1.0, -0.8), 0xa07cff, 0.35, 70)) if MIAMI else (((1.0, 0.75, -0.12), 0xff4fae, 0.75, 50), ((-1.0, 0.8, 0.1), 0x3fb4ff, 0.75, 50), ((0.1, 0.55, 1.0), 0xff9a5a, 0.42, 60), ((0.15, 1.0, -0.8), 0x8f8cff, 0.32, 70))
for d, c, p, soft in RIG:
    from mathutils import Vector
    L = bpy.data.lights.new('sun', 'SUN')
    L.color = hexc(c)[:3]
    L.energy = p * 1.6
    L.angle = math.radians(soft)
    ob = bpy.data.objects.new('sun', L)
    ob.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
    SC.collection.objects.link(ob)
    suns.append((L, L.energy))
wd = bpy.data.worlds.new('w')
SC.world = wd
wd.use_nodes = True
bg = wd.node_tree.nodes['Background']
bg.inputs[0].default_value = hexc(0x5a3a72 if MIAMI else 0x3a2f66)

cd = bpy.data.cameras.new('c')
cd.type = 'ORTHO'
cd.ortho_scale = H
cam = bpy.data.objects.new('c', cd)
cam.location = (W / 2, -30, H / 2)
cam.rotation_euler = (math.pi / 2, 0, 0)
SC.collection.objects.link(cam)
SC.camera = cam
SC.render.engine = 'CYCLES'
SC.render.resolution_x, SC.render.resolution_y = 512, 1024
SC.render.resolution_percentage = 100
cy = SC.cycles
cy.samples = SAMPLES
cy.use_denoising = True
cy.max_bounces = 5
cy.transparent_max_bounces = 6
cy.sample_clamp_indirect = 4
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'
    pr.get_devices()
    for dv in pr.devices:
        dv.use = dv.type == 'METAL'
    cy.device = 'GPU'
except Exception as e:
    print('on the CPU:', e)
SC.view_settings.view_transform = 'Standard'
SC.render.image_settings.file_format = 'PNG'
SC.render.image_settings.color_mode = 'RGB'
os.makedirs(OUT, exist_ok=True)
for shot in ('a', 'b'):
    rooms = shot == 'b'
    for m in MATS.values():
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = m['power'] if bool(m['room']) == rooms else 0
    for L, e in suns:
        L.energy = 0 if rooms else e
    bg.inputs[1].default_value = 0 if rooms else 0.5
    SC.view_settings.exposure = -1.7 if rooms else 0.0
    SC.render.filepath = os.path.join(OUT, f'{KIND}_{shot}.png')
    bpy.ops.render.render(write_still=True)
print('DONE', KIND, len(F), 'faces')
