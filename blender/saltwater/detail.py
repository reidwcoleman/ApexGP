# Saltwater: the detailed houses and the dressing that makes buildings read as lived in.
#   house_a  ranch: stucco, barrel-tile hip roof, column porch, two-car garage, shutters
#   house_b  cracker cottage: painted siding, standing-seam metal roof, raised wrap porch
#   house_c  two-storey Mediterranean (swaps in for some house_a)
#   house_d  mid-century modern: flat roof, breeze-block screen, glass wall, carport (for house_b)
# Each house keeps the footprint of the type it stands in for (the city's layout depends on it).
# Frame: Blender, z up, front of the house toward -Y.
import math, random
import lib
from lib import MB, V, window, slab_out, railing, text_mesh
import buildings as B

UP = V((0, 0, 1))

lib.MAT_SPECS.update({
    'siding': ('white_planks_clean', 2.2, (1, 1, 1), 0.9, 0.0),
    'woodshutter': ('wood_shutter', 1.1, (1, 1, 1), 0.8, 0.0),
    'pbrick': ('painted_brick', 2.0, (1, 1, 1), 0.95, 0.0),
    'cmu': ('concrete_block_wall', 2.2, (0.95, 0.94, 0.9), 1.0, 0.0),
    'terracotta': ('terracotta_floor_tiles', 1.4, (1, 1, 1), 0.8, 0.0),
    'diamond': ('metal_plate', 1.4, (0.8, 0.8, 0.82), 0.5, 0.8),
    'metalsheet': ('box_profile_metal_sheet', 2.4, (1, 1, 1), 0.55, 0.6),
    'greytile': ('roof_tiles_14', 2.2, (0.85, 0.85, 0.85), 1.0, 0.0),
    'terrazzo': ('terrazzo_tiles', 1.6, (1, 1, 1), 0.5, 0.0),
    'doorpaint': (None, 1, (0.2, 0.42, 0.45), 0.45, 0.0),
    'garagedoor': ('painted_metal_shutter', 2.0, (0.96, 0.96, 0.94), 0.6, 0.3),
    'gutter': (None, 1, (0.93, 0.93, 0.91), 0.4, 0.3),
    'hedge': ('leafy_grass', 0.7, (0.16, 0.32, 0.1), 1.0, 0.0),
    'solar': (None, 1, (0.03, 0.05, 0.12), 0.12, 0.4),
    'brass': (None, 1, (0.78, 0.6, 0.3), 0.3, 1.0),
    'lamp': (None, 1, (0.1, 0.1, 0.1), 0.5, 0.6),
    'lightwarm': (None, 1, (1.0, 0.85, 0.6), 0.2, 0.0),
    'stain': ('white_planks_clean', 2.2, (0.48, 0.33, 0.22), 0.8, 0.0),
    'condenser': (None, 1, (0.82, 0.82, 0.8), 0.5, 0.5),
})
lib.PAINT_KEYS.add('siding')


def fine():
    return not lib.LOD


def lock(mb, x0, y0, x1, y1):
    """pin the footprint: two zero-area triangles at the corners of the type's original bounds"""
    for (x, y) in ((x0, y0), (x1, y1)):
        mb.poly([V((x, y, 0.0)), V((x, y, 0.0)), V((x + 1e-4, y, 0.0))], 'trim')


# --------------------------------------------------------------------------------- dressing
def shutters(mb, P, x0, z0, x1, z1, mat='woodshutter'):
    """louvred shutters either side of a window (the scan carries the louvres)"""
    if not fine():
        return
    w = (x1 - x0) * 0.5
    for (a, b) in ((x0 - w - 0.06, x0 - 0.06), (x1 + 0.06, x1 + w + 0.06)):
        mb.quad(P(a, z0, -0.04), P(b, z0, -0.04), P(b, z1, -0.04), P(a, z1, -0.04), mat, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], nrm=P.n)
        mb.quad(P(a, z0, 0), P(a, z0, -0.04), P(a, z1, -0.04), P(a, z1, 0), mat, nrm=-P.u)
        mb.quad(P(b, z0, -0.04), P(b, z0, 0), P(b, z1, 0), P(b, z1, -0.04), mat, nrm=P.u)


def wall_lamp(mb, P, x, z):
    if not fine():
        return
    c = P(x, z, -0.08)
    mb.box(P(x, z, -0.01), (0.14, 0.02, 0.22), 'lamp') if False else None
    mb.quad(P(x - 0.07, z - 0.12, -0.02), P(x + 0.07, z - 0.12, -0.02), P(x + 0.07, z + 0.12, -0.02), P(x - 0.07, z + 0.12, -0.02), 'lamp', nrm=P.n)
    # a little lantern: dark frame cap and base, warm glass between
    for (zz, h, m) in ((z - 0.14, 0.03, 'lamp'), (z - 0.11, 0.2, 'lightwarm'), (z + 0.09, 0.05, 'lamp')):
        a = P(x - 0.07, zz, -0.04)
        b = P(x + 0.07, zz, -0.04)
        c2 = P(x + 0.07, zz, -0.18)
        d = P(x - 0.07, zz, -0.18)
        for (p, q, nn) in ((d, c2, P.n), (b, c2, P.u), (a, d, -P.u)):
            mb.quad(p, q, q + UP * h, p + UP * h, m, nrm=nn)
        mb.quad(a + UP * h, b + UP * h, c2 + UP * h, d + UP * h, 'lamp', nrm=UP)


def meter(mb, P, x, z=1.2):
    if not fine():
        return
    a, b = P(x - 0.15, z - 0.2, -0.12), P(x + 0.15, z - 0.2, -0.12)
    mb.quad(a, b, b + UP * 0.4, a + UP * 0.4, 'gutter', nrm=P.n)
    mb.quad(P(x - 0.15, z + 0.2, 0), P(x + 0.15, z + 0.2, 0), b + UP * 0.4, a + UP * 0.4, 'gutter', nrm=UP)
    mb.quad(P(x - 0.15, z - 0.2, 0), a, a + UP * 0.4, P(x - 0.15, z + 0.2, 0), 'gutter', nrm=-P.u)
    mb.quad(b, P(x + 0.15, z - 0.2, 0), P(x + 0.15, z + 0.2, 0), b + UP * 0.4, 'gutter', nrm=P.u)
    c = P(x, z + 0.05, -0.125)
    mb.poly([c + (P.u * math.cos(t) + UP * math.sin(t)) * 0.08 for t in [2 * math.pi * k / 10 for k in range(10)]], 'cglassd')
    mb.tube([P(x, z - 0.2, -0.05), P(x, 0.05, -0.05)], 0.025, 'gutter', n=5, caps=False)


def condenser(mb, x, y, rot=0.0):
    """an AC condenser on its pad: louvred sides, the fan grille on top"""
    mb.box((x, y, 0.05), (0.95, 0.95, 0.1), 'slab', rot)
    mb.box((x, y, 0.47), (0.78, 0.78, 0.74), 'condenser', rot)
    if fine():
        mb.cyl((x, y, 0.84), 0.3, 0.012, 'darkframe', n=14)
        mb.cyl((x, y, 0.852), 0.06, 0.02, 'condenser', n=8)
        c, s = math.cos(rot), math.sin(rot)
        for k in range(5):
            z = 0.2 + k * 0.12
            for (dx, dy) in ((0.392, 0), (-0.392, 0), (0, 0.392), (0, -0.392)):
                px, py = x + dx * c - dy * s, y + dx * s + dy * c
                lx, ly = (-dy * c - dx * s) / 0.392 * 0.33, (-dy * s + dx * c) / 0.392 * 0.33
                mb.quad(V((px - lx, py - ly, z)), V((px + lx, py + ly, z)), V((px + lx, py + ly, z + 0.04)), V((px - lx, py - ly, z + 0.04)), 'darkframe', nrm=V((dx, dy, 0)))
        mb.tube([(x, y + 0.39, 0.3), (x, y + 0.75, 0.3), (x, y + 0.75, 1.2)], 0.025, 'metal', n=5, caps=False)


def mailbox(mb, x, y):
    mb.boxp(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 1.0, 'wood')
    mb.boxp(x - 0.12, y - 0.25, 1.0, x + 0.12, y + 0.25, 1.22, 'darkframe')
    if fine():
        mb.tube([(x - 0.12, y - 0.25, 1.22), (x - 0.12, y + 0.25, 1.22)], 0.12, 'darkframe', n=8, caps=True)
        mb.boxp(x + 0.13, y + 0.05, 1.12, x + 0.15, y + 0.08, 1.4, 'red')


def downpipe(mb, x, y, ztop, out=V((0, -1, 0))):
    if not fine():
        return
    mb.tube([(x, y, ztop), (x, y, 0.35), (x + out.x * 0.25, y + out.y * 0.25, 0.08)], 0.045, 'gutter', n=6)
    mb.box((x + out.x * 0.35, y + out.y * 0.35, 0.02), (0.3, 0.3, 0.04), 'slab')


def gutters(mb, X0, Y0, X1, Y1, z):
    """half-round gutters along the eaves and a downpipe at each corner"""
    if not fine():
        return
    e = 0.07
    ring = [(X0 - e, Y0 - e), (X1 + e, Y0 - e), (X1 + e, Y1 + e), (X0 - e, Y1 + e)]
    for i in range(4):
        a, b = ring[i], ring[(i + 1) % 4]
        mb.tube([(a[0], a[1], z), (b[0], b[1], z)], 0.065, 'gutter', n=6, caps=False)


def solar(mb, X0, Y0, X1, ridge_y, zt, h, xa, xb, rows=2):
    """photovoltaic panels laid on the front slope of a hip roof (slope rises from Y0 to ridge_y)"""
    if not fine():
        return
    r = ridge_y - Y0
    zof = lambda y: zt + (y - Y0) / r * h + 0.09
    pw, ph = 1.0, 1.65
    y = Y0 + 0.9
    for _ in range(rows):
        x = xa
        while x + pw <= xb:
            a, b = V((x, y, zof(y))), V((x + pw - 0.03, y, zof(y)))
            c, d = V((x + pw - 0.03, y + ph, zof(y + ph))), V((x, y + ph, zof(y + ph)))
            mb.quad(a, b, c, d, 'solar', uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], nrm=V((0, -h, r)))
            mb.quad(a + V((0, 0, -0.05)), b + V((0, 0, -0.05)), b, a, 'frame', nrm=V((0, -1, 0)))
            x += pw
        y += ph + 0.05


def panel_door(mb, P, x0, x1, z1, d=0.12, paint='doorpaint'):
    """a six-panel front door in its frame, with a brass handle and a kick plate"""
    mb.quad(P(x0, 0, d), P(x1, 0, d), P(x1, z1, d), P(x0, z1, d), paint, nrm=P.n)
    if not fine():
        return
    w = (x1 - x0)
    for r, (za, zb) in enumerate(((0.25, 0.95), (1.05, 1.65), (1.75, z1 - 0.15))):
        for c in range(2):
            a0 = x0 + 0.1 + c * (w - 0.2) / 2 + 0.04
            a1 = a0 + (w - 0.2) / 2 - 0.08
            q = [P(a0, za, d - 0.025), P(a1, za, d - 0.025), P(a1, zb, d - 0.025), P(a0, zb, d - 0.025)]
            mb.quad(*q, paint, nrm=P.n)
            mb.quad(P(a0, za, d), P(a1, za, d), q[1], q[0], paint, nrm=-UP)
            mb.quad(q[3], q[2], P(a1, zb, d), P(a0, zb, d), paint, nrm=UP)
    hx = x1 - 0.12
    mb.tube([P(hx, 1.0, d - 0.02), P(hx, 1.0, d - 0.08), P(hx, 1.25, d - 0.08), P(hx, 1.25, d - 0.02)], 0.012, 'brass', n=5, caps=False)


def garage_door(mb, P, x0, x1, z1, d=0.15):
    """a sectional garage door: four rows of raised panels, a row of lights, a weather seal"""
    mb.quad(P(x0, 0, d), P(x1, 0, d), P(x1, z1, d), P(x0, z1, d), 'garagedoor', nrm=P.n)
    if not fine():
        return
    cols = 4
    sec = z1 / 4
    for r in range(4):
        for c in range(cols):
            a0 = x0 + 0.12 + c * (x1 - x0 - 0.24) / cols + 0.05
            a1 = a0 + (x1 - x0 - 0.24) / cols - 0.1
            za, zb = r * sec + 0.1, (r + 1) * sec - 0.1
            m = 'cglassd' if r == 3 else 'garagedoor'
            mb.quad(P(a0, za, d - 0.02), P(a1, za, d - 0.02), P(a1, zb, d - 0.02), P(a0, zb, d - 0.02), m, nrm=P.n)
            mb.quad(P(a0, za, d), P(a1, za, d), P(a1, za, d - 0.02), P(a0, za, d - 0.02), 'garagedoor', nrm=-UP)
            mb.quad(P(a0, zb, d - 0.02), P(a1, zb, d - 0.02), P(a1, zb, d), P(a0, zb, d), 'garagedoor', nrm=UP)
        if r:
            mb.quad(P(x0, r * sec - 0.01, d - 0.005), P(x1, r * sec - 0.01, d - 0.005), P(x1, r * sec + 0.01, d - 0.005), P(x0, r * sec + 0.01, d - 0.005), 'darkframe', nrm=P.n)


def column(mb, x, y, z0, z1, r=0.17, mat='trim'):
    """a Tuscan column: square plinth, a tapering round shaft, a capital and abacus"""
    mb.boxp(x - r * 1.5, y - r * 1.5, z0, x + r * 1.5, y + r * 1.5, z0 + 0.22, mat)
    mb.cyl((x, y, z0 + 0.22), r * 1.2, 0.08, mat, n=12)
    mb.cyl((x, y, z0 + 0.3), r, z1 - z0 - 0.62, mat, n=14, r2=r * 0.86)
    mb.cyl((x, y, z1 - 0.32), r * 0.95, 0.12, mat, n=14, r2=r * 1.25)
    mb.boxp(x - r * 1.5, y - r * 1.5, z1 - 0.2, x + r * 1.5, y + r * 1.5, z1, mat)


def hedge(mb, x0, y0, x1, y1, h, rng):
    """a clipped hedge: a soft-edged block of foliage"""
    mb.boxp(x0, y0, 0, x1, y1, h, 'hedge')
    if fine():
        n = max(2, int((x1 - x0 + y1 - y0) / 0.9))
        for k in range(n):
            t = (k + 0.5) / n
            cx, cy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            B_ = min(x1 - x0, y1 - y0)
            mb.box((cx + rng.uniform(-0.1, 0.1), cy + rng.uniform(-0.1, 0.1), h + 0.02), (B_ * 0.85 if x1 - x0 < y1 - y0 else (x1 - x0) / n * 1.1, B_ * 0.85 if x1 - x0 >= y1 - y0 else (y1 - y0) / n * 1.1, 0.14), 'hedge', rng.uniform(-0.2, 0.2))


def garden_wall(mb, x0, x1, y, h=0.9, gaps=(), cap='trim', mat='cmu', piers=True):
    """a block garden wall with a stucco cap and piers, gaps (x ranges) for paths and drives"""
    xs = [x0]
    for (a, b) in sorted(gaps):
        xs += [a, b]
    xs.append(x1)
    for k in range(0, len(xs), 2):
        a, b = xs[k], xs[k + 1]
        if b - a < 0.2:
            continue
        mb.boxp(a, y - 0.1, 0, b, y + 0.1, h, mat)
        mb.boxp(a - 0.03, y - 0.15, h, b + 0.03, y + 0.15, h + 0.08, cap)
        if piers:
            for x in (a, b):
                mb.boxp(x - 0.22, y - 0.22, 0, x + 0.22, y + 0.22, h + 0.25, 'plaster2')
                mb.boxp(x - 0.27, y - 0.27, h + 0.25, x + 0.27, y + 0.27, h + 0.33, cap)


def driveway(mb, x0, x1, y0, y1):
    """a concrete drive with saw-cut joints"""
    mb.boxp(x0, y0, 0, x1, y1, 0.04, 'sidewalk')
    if fine():
        y = y0 + 1.8
        while y < y1 - 0.5:
            mb.quad(V((x0, y - 0.01, 0.041)), V((x1, y - 0.01, 0.041)), V((x1, y + 0.01, 0.041)), V((x0, y + 0.01, 0.041)), 'darkframe', nrm=UP)
            y += 1.8
        xm = (x0 + x1) / 2
        mb.quad(V((xm - 0.01, y0, 0.041)), V((xm + 0.01, y0, 0.041)), V((xm + 0.01, y1, 0.041)), V((xm - 0.01, y1, 0.041)), 'darkframe', nrm=UP)


def plinth(mb, x0, y0, x1, y1, h=0.4, mat='trim'):
    """a slightly proud base band around the walls (water table)"""
    o = 0.04
    for (a, b, c, d, n) in (((x0 - o, y0 - o), (x1 + o, y0 - o), None, None, (0, -1, 0)), ((x1 + o, y0 - o), (x1 + o, y1 + o), None, None, (1, 0, 0)),
                            ((x1 + o, y1 + o), (x0 - o, y1 + o), None, None, (0, 1, 0)), ((x0 - o, y1 + o), (x0 - o, y0 - o), None, None, (-1, 0, 0))):
        mb.quad(V((*a, 0)), V((*b, 0)), V((*b, h)), V((*a, h)), mat, nrm=V(n))
        mb.quad(V((*a, h)), V((*b, h)), V((b[0] - n[0] * o, b[1] - n[1] * o, h)), V((a[0] - n[0] * o, a[1] - n[1] * o, h)), mat, nrm=UP)


def house_number(mb, P, x, z, s):
    if fine():
        text_mesh(mb, s, P(x, z, -0.02), P.u, 0.2, 'brass', depth=0.02, font=B.FONT_DECO)


# --------------------------------------------------------------------------------- houses
def house(name, kind, lockb, palette=None, seed=1):
    palette = palette or {}
    rng = random.Random(seed)
    mb = MB()
    lx0, ly0, lx1, ly1 = lockb
    num = str(rng.randint(10, 99)) + str(rng.choice([0, 2, 4, 6, 8])) + str(rng.randint(0, 9))
    if kind == 'ranch':
        W, D, H = 11.2, 9.6, 3.2
        hx, hy = W / 2, D / 2
        win = lambda x0, x1: dict(rect=(x0, 0.95, x1, 2.4), kind='win', cols=2, rows=2)
        P = B.walls4(mb, -hx, -hy, hx, hy, H, 'plaster', {
            'front': [win(0.9, 2.5), dict(rect=(3.55, 0.0, 4.6, 2.3), kind='void', back='black'), dict(rect=(4.75, 0.3, 5.1, 2.2), kind='win', cols=1, rows=3),
                      dict(rect=(W - 4.6, 0.0, W - 1.0, 2.35), kind='void', back='black')],
            'right': [win(1.4, 2.6), win(D - 3.2, D - 1.6)],
            'left': [win(1.4, 2.6), dict(rect=(D - 3.0, 0.95, D - 2.2, 1.9), kind='win', cols=1, rows=2)],
            'back': [win(1.2, 2.6), dict(rect=(W / 2 - 1.3, 0.0, W / 2 + 1.3, 2.25), kind='door', cols=2), win(W - 2.6, W - 1.2)],
        })
        F = P['front']
        panel_door(mb, F, 3.55, 4.6, 2.3)
        garage_door(mb, F, W - 4.6, W - 1.0, 2.35)
        shutters(mb, F, 0.9, 0.95, 2.5, 2.4)
        for side in ('right', 'left', 'back'):
            shutters(mb, P[side], 1.4 if side != 'back' else 1.2, 0.95, 2.6, 2.4)
        plinth(mb, -hx, -hy, hx, hy)
        wall_lamp(mb, F, 3.3, 1.9)
        wall_lamp(mb, F, W - 4.85, 2.0)
        house_number(mb, F, 5.6, 2.0, num)
        meter(mb, P['right'], D - 1.0)
        # entry porch on columns with its own little hip roof
        mb.boxp(-hx + 2.9, -hy - 2.1, 0, -hx + 5.6, -hy, 0.22, 'terracotta')
        for x in (-hx + 3.05, -hx + 5.45):
            column(mb, x, -hy - 1.95, 0.22, 2.85, 0.13)
        B.hip_roof(mb, -hx + 2.9, -hy - 2.1, -hx + 5.6, -hy - 0.4, 2.85, 0.9, over=0.25, fascia='trim')
        # main roof, gutters, a vent stack, solar on the front slope for some
        over = 0.55
        B.hip_roof(mb, -hx, -hy, hx, hy, H, D * 0.26, over=over)
        gutters(mb, -hx - over, -hy - over, hx + over, hy + over, H + 0.05)
        for (x, y) in ((-hx - over, -hy - over), (hx + over, -hy - over), (-hx - over, hy + over), (hx + over, hy + over)):
            downpipe(mb, x, y, H + 0.05, V((0, -1 if y < 0 else -1, 0)))
        if fine():
            mb.cyl((1.5, 1.2, H + 1.4), 0.06, 0.7, 'darkframe', n=8)
        if rng.random() < 0.45:
            solar(mb, -hx - over, -hy - over, hx + over, 0, H + 0.25, D * 0.26, -hx + 1.0, hx - 1.0)
        # the yard: drive, path, garden wall, mailbox, hedges, the AC
        driveway(mb, W / 2 - 4.7, W / 2 - 0.9, ly0 + 0.3, -hy)
        mb.boxp(-hx + 3.6, ly0 + 0.4, 0, -hx + 4.8, -hy - 2.1, 0.035, 'pavers')
        garden_wall(mb, lx0 + 0.32, W / 2 - 4.95, ly0 + 0.35, 0.75, gaps=[(-hx + 3.5, -hx + 4.9)])
        mailbox(mb, W / 2 - 5.3, ly0 + 0.75)
        hedge(mb, -hx + 0.3, -hy - 1.1, -hx + 2.7, -hy - 0.35, 0.9, rng)
        hedge(mb, -hx + 5.8, -hy - 1.1, W / 2 - 4.9, -hy - 0.35, 0.8, rng)
        condenser(mb, hx + 0.45, hy - 1.6, math.pi / 2)
        roofmat = 'rooftile'
    elif kind == 'cracker':
        W, D, H = 10.0, 8.6, 3.0
        hx, hy = W / 2, D / 2
        fl = 0.6  # raised floor
        win = lambda x0, x1: dict(rect=(x0, fl + 0.85, x1, fl + 2.35), kind='win', cols=2, rows=2, frame='frame')
        P = B.walls4(mb, -hx, -hy, hx, hy, fl + H, 'siding', {
            'front': [win(0.8, 2.3), dict(rect=(W / 2 - 0.55, fl, W / 2 + 0.55, fl + 2.25), kind='void', back='black'), win(W - 2.3, W - 0.8)],
            'right': [win(1.2, 2.6), win(D - 2.6, D - 1.2)],
            'left': [win(1.2, 2.6), win(D - 2.6, D - 1.2)],
            'back': [win(1.2, 2.6), dict(rect=(W / 2 - 0.5, fl, W / 2 + 0.5, fl + 2.2), kind='door', cols=1)],
        }, z=0.0)
        F = P['front']
        plinth(mb, -hx, -hy, hx, hy, fl, 'cmu')
        panel_door(mb, F, W / 2 - 0.55, W / 2 + 0.55, fl + 2.25, paint='doorpaint')
        for (a, b) in ((0.8, 2.3), (W - 2.3, W - 0.8)):
            shutters(mb, F, a, fl + 0.85, b, fl + 2.35)
        for side in ('right', 'left'):
            shutters(mb, P[side], 1.2, fl + 0.85, 2.6, fl + 2.35)
        wall_lamp(mb, F, W / 2 + 0.85, fl + 1.95)
        house_number(mb, F, W / 2 - 0.95, fl + 1.95, num)
        meter(mb, P['left'], 1.0)
        # the wrap porch: deck, square posts, railing with balusters, steps, a shed roof
        pd = 2.2
        mb.boxp(-hx - 0.2, -hy - pd, 0, hx + 0.2, -hy, fl, 'cmu')
        mb.boxp(-hx - 0.25, -hy - pd - 0.05, fl, hx + 0.25, -hy, fl + 0.06, 'wood')
        for k in range(3):
            mb.boxp(-0.7, -hy - pd - 0.35 * (k + 1), 0, 0.7, -hy - pd - 0.35 * k, fl - 0.2 * k, 'wood')
        posts = [-hx, -hx / 2 - 0.5, 0.95, hx / 2 + 0.5, hx]
        for x in posts:
            x = max(-hx, min(hx, x))
            mb.boxp(x - 0.09, -hy - pd + 0.05, fl, x + 0.09, -hy - pd + 0.23, fl + 2.3, 'gutter')
        if fine():
            for (a, b) in ((-hx, -0.95), (0.95, hx)):
                railing(mb, [(a, -hy - pd + 0.14, fl + 0.06), (b, -hy - pd + 0.14, fl + 0.06)], 0.85, 'gutter', post=0.12, r=0.02)
        zr = fl + 2.6
        mb.quad(V((-hx - 0.3, -hy - pd - 0.3, zr - 0.25)), V((hx + 0.3, -hy - pd - 0.3, zr - 0.25)), V((hx + 0.3, -hy, zr + 0.45)), V((-hx - 0.3, -hy, zr + 0.45)), 'metalsheet', nrm=V((0, -1, 3)))
        mb.quad(V((-hx - 0.3, -hy - pd - 0.3, zr - 0.27)), V((-hx - 0.3, -hy, zr + 0.43)), V((hx + 0.3, -hy, zr + 0.43)), V((hx + 0.3, -hy - pd - 0.3, zr - 0.27)), 'gutter', nrm=-UP)
        # gable metal roof, ridge along x, with a ridge cap and gutters
        over, rh = 0.45, 2.4
        X0, X1, Y0, Y1 = -hx - over, hx + over, -hy - over, hy + over
        zt = fl + H
        mb.quad(V((X0, Y0, zt)), V((X1, Y0, zt)), V((X1, 0, zt + rh)), V((X0, 0, zt + rh)), 'metalsheet', nrm=V((0, -rh, -Y0)))
        mb.quad(V((X1, Y1, zt)), V((X0, Y1, zt)), V((X0, 0, zt + rh)), V((X1, 0, zt + rh)), 'metalsheet', nrm=V((0, rh, Y1)))
        mb.quad(V((X0, Y0, zt - 0.01)), V((X0, Y1, zt - 0.01)), V((X1, Y1, zt - 0.01)), V((X1, Y0, zt - 0.01)), 'gutter', nrm=-UP)
        for x, s in ((-hx, -1), (hx, 1)):
            tri = [V((x, -hy, zt)), V((x, hy, zt)), V((x, 0, zt + rh * (hy / -Y0)))]
            mb.poly(tri if s > 0 else tri[::-1], 'siding')
            if fine():
                # a gable vent
                mb.quad(V((x + s * 0.03, -0.35, zt + 0.7)), V((x + s * 0.03, 0.35, zt + 0.7)), V((x + s * 0.03, 0.35, zt + 1.3)), V((x + s * 0.03, -0.35, zt + 1.3)), 'woodshutter', uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], nrm=V((s, 0, 0)))
        mb.tube([(X0, 0, zt + rh + 0.04), (X1, 0, zt + rh + 0.04)], 0.08, 'metalsheet', n=5)
        if fine():
            for y in (Y0 - 0.07, Y1 + 0.07):
                mb.tube([(X0, y, zt), (X1, y, zt)], 0.065, 'gutter', n=6, caps=False)
            downpipe(mb, X0, Y1 + 0.07, zt, V((0, -1, 0)))
            downpipe(mb, X1, Y1 + 0.07, zt, V((0, -1, 0)))
        # yard: a picket fence along the front with a gate gap, a path, the AC, a mailbox
        mb.boxp(-0.6, ly0 + 0.4, 0, 0.6, -hy - pd - 1.1, 0.035, 'pavers')
        if fine():
            yf = ly0 + 0.35
            for (a, b) in ((lx0 + 0.3, -0.8), (0.8, lx1 - 0.3)):
                x = a
                while x < b:
                    mb.boxp(x - 0.035, yf - 0.02, 0, x + 0.035, yf + 0.02, 0.95, 'gutter')
                    mb.poly([V((x - 0.035, yf - 0.021, 0.95)), V((x + 0.035, yf - 0.021, 0.95)), V((x, yf - 0.021, 1.03))], 'gutter')
                    x += 0.14
                for z in (0.25, 0.75):
                    mb.boxp(a, yf + 0.02, z, b, yf + 0.06, z + 0.07, 'gutter')
        mailbox(mb, 1.1, ly0 + 0.75)
        condenser(mb, hx + 0.45, hy - 1.4, math.pi / 2)
        hedge(mb, -hx + 0.2, -hy - pd - 1.0, -1.0, -hy - pd - 0.4, 0.7, rng)
        roofmat = 'metalsheet'
    elif kind == 'med2':
        W, D, fh = 10.6, 8.8, 3.1
        H = fh * 2
        hx, hy = W / 2, D / 2
        win = lambda x0, x1, z: dict(rect=(x0, z + 0.9, x1, z + 2.3), kind='win', cols=2, rows=2)
        P = B.walls4(mb, -hx, -hy, hx, hy, H, 'plaster', {
            'front': [dict(rect=(0.9, 0.9, 2.5, 2.2), kind='win', cols=2, rows=2), dict(rect=(3.6, 0.0, 4.8, 2.35), kind='void', back='black'),
                      dict(rect=(W - 4.4, 0.0, W - 0.8, 2.35), kind='void', back='black'),
                      win(0.9, 2.5, fh), dict(rect=(3.4, fh + 0.0, 5.0, fh + 2.35), kind='door', cols=2), win(W - 3.9, W - 1.3, fh)],
            'right': [win(1.4, 2.6, 0), win(D - 2.8, D - 1.6, 0), win(1.4, 2.6, fh), win(D - 2.8, D - 1.6, fh)],
            'left': [win(1.4, 2.6, 0), win(1.4, 2.6, fh), win(D - 2.8, D - 1.6, fh)],
            'back': [win(1.2, 2.6, 0), dict(rect=(W / 2 - 1.3, 0.0, W / 2 + 1.3, 2.3), kind='door', cols=2), win(1.2, 2.6, fh), win(W - 2.6, W - 1.2, fh)],
        })
        F = P['front']
        # an arched head over the ground floor window
        B.arch_infill(mb, F, 0.9, 2.5, 2.2, 2.2 + 0.8, 'plaster', 0.2)
        panel_door(mb, F, 3.6, 4.8, 2.35, paint='wood')
        garage_door(mb, F, W - 4.4, W - 0.8, 2.35)
        for (a, b, z) in ((0.9, 2.5, fh + 0.9), (W - 3.9, W - 1.3, fh + 0.9)):
            shutters(mb, F, a, z, b, z + 1.4)
        plinth(mb, -hx, -hy, hx, hy, 0.45, 'coral')
        # floor band and a balcony over the entry with a balustrade
        for side, p in P.items():
            L = W if side in ('front', 'back') else D
            slab_out(mb, p, 0, L, fh - 0.12, 0.22, 0.1, 'trim')
        slab_out(mb, F, 3.0, 5.4, fh - 0.05, 0.2, 1.3, 'trim')
        if fine():
            for k in range(13):
                x = -hx + 3.1 + k * 0.18
                mb.cyl((x, -hy - 1.2, fh + 0.15), 0.045, 0.75, 'trim', n=6, r2=0.03)
            mb.boxp(-hx + 3.0, -hy - 1.3, fh + 0.9, -hx + 5.4, -hy - 1.1, fh + 1.0, 'trim')
            for x in (-hx + 3.05, -hx + 5.35):
                column(mb, x, -hy - 1.2, 0.0, fh - 0.05, 0.12)
        wall_lamp(mb, F, 3.35, 1.9)
        house_number(mb, F, 5.15, 1.9, num)
        meter(mb, P['right'], D - 1.0)
        over = 0.6
        B.hip_roof(mb, -hx, -hy, hx, hy, H, D * 0.24, over=over)
        gutters(mb, -hx - over, -hy - over, hx + over, hy + over, H + 0.05)
        for (x, y) in ((-hx - over, -hy - over), (hx + over, -hy - over), (hx + over, hy + over)):
            downpipe(mb, x, y, H + 0.05, V((0, -1 if y < 0 else -1, 0)))
        driveway(mb, W / 2 - 4.5, W / 2 - 0.7, ly0 + 0.3, -hy)
        mb.boxp(-hx + 3.6, ly0 + 0.4, 0, -hx + 4.8, -hy - 1.3, 0.035, 'terracotta')
        garden_wall(mb, lx0 + 0.32, W / 2 - 4.75, ly0 + 0.35, 1.0, gaps=[(-hx + 3.5, -hx + 4.9)])
        mailbox(mb, W / 2 - 5.1, ly0 + 0.75)
        hedge(mb, -hx + 0.3, -hy - 1.0, -hx + 2.8, -hy - 0.35, 1.0, rng)
        condenser(mb, -hx - 0.5, hy - 1.6, math.pi / 2)
        roofmat = 'rooftile'
    else:  # 'mcm' mid-century modern
        W, D, H = 9.4, 7.8, 3.1
        hx, hy = W / 2, D / 2
        P = B.walls4(mb, -hx, -hy, hx, hy, H, 'plaster', {
            'front': [dict(rect=(0.4, 0.0, 4.6, 2.75), kind='win', cols=4, rows=1, frame='darkframe', sill=None), dict(rect=(5.4, 0.0, 6.4, 2.4), kind='void', back='black'),
                      dict(rect=(7.0, 2.2, W - 0.4, 2.8), kind='win', cols=3, frame='darkframe', sill=None)],
            'right': [dict(rect=(1.0, 2.2, D - 1.0, 2.8), kind='win', cols=5, frame='darkframe', sill=None)],
            'left': [dict(rect=(1.0, 0.9, 3.4, 2.4), kind='win', cols=2, frame='darkframe', sill=None)],
            'back': [dict(rect=(0.8, 0.0, W - 0.8, 2.75), kind='win', cols=5, frame='darkframe', sill=None)],
        })
        F = P['front']
        panel_door(mb, F, 5.4, 6.4, 2.4, paint='doorpaint')
        # a stained-wood accent panel beside the door
        mb.quad(F(6.45, 0.0, -0.02), F(W - 0.05, 0.0, -0.02), F(W - 0.05, 2.15, -0.02), F(6.45, 2.15, -0.02), 'stain', nrm=F.n)
        house_number(mb, F, 7.8, 1.6, num)
        wall_lamp(mb, F, 5.2, 1.9) if False else None
        # breeze-block screen out in front of the glass: a grid of open cells
        if fine():
            x0, x1, y = -hx + 0.3, -hx + 3.9, -hy - 1.6
            cols, rows = 9, 6
            cw, ch = (x1 - x0) / cols, 2.4 / rows
            for i in range(cols):
                for j in range(rows):
                    a, b = x0 + i * cw, x0 + (i + 1) * cw
                    za, zb = 0.3 + j * ch, 0.3 + (j + 1) * ch
                    t = 0.055
                    for (p0, p1, q0, q1, nn) in ((a, b, za, za + t, -UP), (a, b, zb - t, zb, UP), (a, a + t, za, zb, -V((1, 0, 0))), (b - t, b, za, zb, V((1, 0, 0)))):
                        mb.quad(V((p0, y - 0.1, q0)), V((p1, y - 0.1, q0)), V((p1, y - 0.1, q1)), V((p0, y - 0.1, q1)), 'plaster2', nrm=V((0, -1, 0)))
                    mb.quad(V((a + t, y - 0.1, za + t)), V((b - t, y - 0.1, za + t)), V((b - t, y + 0.1, za + t)), V((a + t, y + 0.1, za + t)), 'plaster2', nrm=UP)
                    mb.quad(V((a + t, y + 0.1, zb - t)), V((b - t, y + 0.1, zb - t)), V((b - t, y - 0.1, zb - t)), V((a + t, y - 0.1, zb - t)), 'plaster2', nrm=-UP)
                    # the round hole's inner ring, suggested by a dark disc
                    c = V(((a + b) / 2, y - 0.101, (za + zb) / 2))
                    mb.poly([c + V((math.cos(t2), 0, math.sin(t2))) * cw * 0.28 for t2 in [-2 * math.pi * k / 8 for k in range(8)]], 'black')
            mb.boxp(x0 - 0.05, y - 0.15, 0, x1 + 0.05, y + 0.15, 0.3, 'plaster2')
        # the flat roof: a thin slab with a deep fascia, overhanging; a carport off the front
        over = 1.1
        mb.boxp(-hx - over, -hy - over, H, hx + over, hy + over, H + 0.35, 'gutter', bottom=True)
        mb.boxp(-hx - over + 0.1, -hy - over + 0.1, H + 0.35, hx + over - 0.1, hy + over - 0.1, H + 0.37, 'roof')
        # recessed lights in the soffit
        if fine():
            for x in (-hx + 1.0, -hx + 3.0, hx - 2.4):
                mb.cyl((x, -hy - 0.55, H - 0.005), 0.07, 0.004, 'lightwarm', n=8)
        cx0, cx1 = hx - 4.3, lx1 - 0.15
        cy0 = ly0 + 0.6
        mb.boxp(cx0, cy0, 2.6, cx1, -hy - over, 2.8, 'gutter', bottom=True)
        for (x, y) in ((cx0 + 0.15, cy0 + 0.15), (cx1 - 0.15, cy0 + 0.15)):
            mb.boxp(x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, 2.6, 'darkframe')
        driveway(mb, cx0 + 0.2, cx1 - 0.2, ly0 + 0.3, -hy)
        mb.boxp(-hx + 4.1, ly0 + 0.4, 0, -hx + 5.2, -hy, 0.035, 'terrazzo')
        # planter with clipped shrubs by the walk
        mb.boxp(-hx + 0.3, ly0 + 0.6, 0, -hx + 3.6, ly0 + 1.4, 0.45, 'cmu')
        hedge(mb, -hx + 0.4, ly0 + 0.7, -hx + 3.5, ly0 + 1.3, 0.85, rng)
        mailbox(mb, -hx + 3.85, ly0 + 0.75)
        condenser(mb, -hx - 0.5, hy - 1.4, math.pi / 2)
        roofmat = 'roof'
    lock(mb, lx0, ly0, lx1, ly1)
    o = B.realise(name, mb, palette)
    return B.colliders(o, [(0, 0, W + 0.4, D + 0.4, 0, (H if kind != 'cracker' else H + 0.6) + 2)])


lib.MAT_SPECS.setdefault('red', (None, 1, (0.75, 0.05, 0.04), 0.4, 0.2))
lib.MAT_SPECS.setdefault('cglassd', (None, 1, (0.03, 0.035, 0.04), 0.08, 0.0))

# the original footprints (Blender x0, y0, x1, y1): game bounds x, -z
LOCK_A = (-6.6, -12.0, 6.6, 5.6)
LOCK_B = (-6.1, -11.3, 6.1, 5.1)

HOUSES = {
    'house_a': lambda: house('house_a', 'ranch', LOCK_A, {'accent': (0.3, 0.6, 0.55), 'woodshutter': (0.35, 0.62, 0.6), 'doorpaint': (0.18, 0.4, 0.42)}, 15),
    'house_b': lambda: house('house_b', 'cracker', LOCK_B, {'woodshutter': (0.85, 0.5, 0.4), 'doorpaint': (0.75, 0.3, 0.25), 'metalsheet': (0.75, 0.78, 0.8)}, 16),
    'house_c': lambda: house('house_c', 'med2', LOCK_A, {'woodshutter': (0.25, 0.35, 0.22), 'plaster2': (0.98, 0.93, 0.82)}, 17),
    'house_d': lambda: house('house_d', 'mcm', LOCK_B, {'doorpaint': (0.95, 0.55, 0.15)}, 18),
}


# --------------------------------------------------------------------------------- dressing for the other buildings
lib.MAT_SPECS.update({
    'awn_red': (None, 1, (0.72, 0.1, 0.1), 0.85, 0.0),
    'awn_green': (None, 1, (0.08, 0.42, 0.28), 0.85, 0.0),
    'awn_blue': (None, 1, (0.08, 0.26, 0.58), 0.85, 0.0),
    'awn_yellow': (None, 1, (0.95, 0.72, 0.12), 0.85, 0.0),
    'skylight': (None, 1, (0.62, 0.68, 0.66), 0.25, 0.0),
    'yellow': (None, 1, (0.95, 0.72, 0.05), 0.5, 0.2),
    'vend': (None, 1, (0.75, 0.08, 0.1), 0.35, 0.2),
})
AWN = ['awn_red', 'awn_green', 'awn_blue', 'awn_yellow']


def awning_stripes(mb, P, aw0, aw1, zt, zb, out, col):
    """paint stripes on a sloped shop awning (and its valance)"""
    if not fine():
        return
    n = (P(0, zt, 0) - P(0, zb, -out)).cross(P.u).normalized()
    if n.z < 0:
        n = -n
    off = n * 0.012
    x = aw0
    k = 0
    while x < aw1 - 0.05:
        x2 = min(aw1, x + 0.36)
        if k % 2 == 0:
            mb.quad(P(x, zt, 0) + off, P(x2, zt, 0) + off, P(x2, zb, -out) + off, P(x, zb, -out) + off, col, nrm=n)
            mb.quad(P(x, zb, -out - 0.012), P(x2, zb, -out - 0.012), P(x2, zb - 0.3, -out - 0.012), P(x, zb - 0.3, -out - 0.012), col, nrm=P.n)
        x = x2
        k += 1


def shop_dress(mb, P, bp, W, D, H, par, units, unit_w, rng):
    hx, hy = W / 2, D / 2
    for k in range(units):
        x0 = k * unit_w
        awning_stripes(mb, P, x0 + 0.3, x0 + unit_w - 2.2, 3.45, 2.9, 1.5, AWN[(k + rng.randint(0, 3)) % 4])
        wall_lamp(mb, P, x0 + unit_w - 1.25, 3.05)
        if fine():
            # the roller-shutter box over each shopfront, and a push bar on the door
            mb.tube([P(x0 + 0.5, 3.42, -0.14), P(x0 + unit_w - 2.4, 3.42, -0.14)], 0.12, 'metal', n=8)
            mb.tube([P(x0 + unit_w - 1.85, 1.05, 0.25), P(x0 + unit_w - 0.65, 1.05, 0.25)], 0.02, 'metal', n=5, caps=False)
            # an A-frame board on the sidewalk outside every other shop
            if k % 2 == 0:
                ax = x0 + 1.6
                a, b = P(ax - 0.3, 0, -0.9), P(ax + 0.3, 0, -0.9)
                c, d = P(ax + 0.3, 0.95, -0.75), P(ax - 0.3, 0.95, -0.75)
                mb.quad(a, b, c, d, 'black', nrm=P.n + UP * 0.2)
                e, f2 = P(ax - 0.3, 0, -0.6), P(ax + 0.3, 0, -0.6)
                mb.quad(f2, e, d, c, 'black', nrm=-P.n + UP * 0.2)
            meter(mb, bp, 1.0 + k * unit_w)
    for x in (-hx - 0.1, hx + 0.1):
        downpipe(mb, x, hy - 0.8, H + par, V((0, -1, 0)))


def motel_dress(mb, P, rooms, rw, fh, hx, hy):
    for f in range(2):
        zb = f * fh + (0.3 if f else 0.0)
        for k in range(rooms):
            x0 = k * rw
            cx = (x0 + 2.0 + x0 + rw - 0.4) / 2
            # a through-wall AC under the window, the room number over the door
            a, b = P(cx - 0.38, zb + 0.35, -0.32), P(cx + 0.38, zb + 0.35, -0.32)
            mb.quad(a, b, b + UP * 0.48, a + UP * 0.48, 'condenser', nrm=P.n)
            mb.quad(a + UP * 0.48, b + UP * 0.48, P(cx + 0.38, zb + 0.83, 0), P(cx - 0.38, zb + 0.83, 0), 'condenser', nrm=UP)
            mb.quad(P(cx - 0.38, zb + 0.35, 0), a, a + UP * 0.48, P(cx - 0.38, zb + 0.83, 0), 'condenser', nrm=-P.u)
            mb.quad(b, P(cx + 0.38, zb + 0.35, 0), P(cx + 0.38, zb + 0.83, 0), b + UP * 0.48, 'condenser', nrm=P.u)
            if fine():
                for j in range(4):
                    z = zb + 0.42 + j * 0.1
                    mb.quad(P(cx - 0.33, z, -0.325), P(cx + 0.33, z, -0.325), P(cx + 0.33, z + 0.04, -0.325), P(cx - 0.33, z + 0.04, -0.325), 'darkframe', nrm=P.n)
                mb.quad(P(x0 + 0.75, zb + 2.3, -0.03), P(x0 + 1.25, zb + 2.3, -0.03), P(x0 + 1.25, zb + 2.55, -0.03), P(x0 + 0.75, zb + 2.55, -0.03), 'sign', nrm=P.n)
                wall_lamp(mb, P, x0 + 1.75, zb + 2.0)
    # a soda machine by the stair
    mb.boxp(-hx - 2.45, -hy - 1.6, 0, -hx - 1.6, -hy - 0.9, 1.85, 'vend')
    mb.quad(V((-hx - 2.3, -hy - 1.61, 0.9)), V((-hx - 1.75, -hy - 1.61, 0.9)), V((-hx - 1.75, -hy - 1.61, 1.75)), V((-hx - 2.3, -hy - 1.61, 1.75)), 'neon2', nrm=V((0, -1, 0)))


def warehouse_dress(mb, P, W, D, H, doors, hx, hy):
    # painted brick base course, diamond-plate dock levellers, wall packs over the doors
    mb.quad(V((-hx - 0.07, -hy - 0.06, 0)), V((hx + 0.07, -hy - 0.06, 0)), V((hx + 0.07, -hy - 0.06, 1.4)), V((-hx - 0.07, -hy - 0.06, 1.4)), 'pbrick', nrm=V((0, -1, 0)))
    for k in range(doors):
        x = -hx + 3 + k * (W - 6) / doors
        mb.quad(V((x + 0.6, -hy - 2.6, 1.205)), V((x + 3.6, -hy - 2.6, 1.205)), V((x + 3.6, -hy, 1.205)), V((x + 0.6, -hy, 1.205)), 'diamond', nrm=UP)
        wall_lamp(mb, P, 3 + k * (W - 6) / doors + 2.1, 6.2)
        if fine():
            for dx in (-0.2, 4.4):
                mb.cyl((x + dx, -hy - 2.8, 1.2), 0.1, 1.0, 'yellow', n=8)
    if fine():
        # skylights and turbine vents on the roof (two shallow slopes, ridge along x at y=0)
        for s in (-1, 1):
            for k in range(4):
                xa = -hx + 3 + k * (W - 6) / 4
                ya, yb = s * (hy * 0.25), s * (hy * 0.75)
                za, zb = H + 2.2 * (1 - 0.25) + 0.06, H + 2.2 * (1 - 0.75) + 0.06
                q = [V((xa, ya, za)), V((xa + 2.4, ya, za)), V((xa + 2.4, yb, zb)), V((xa, yb, zb))]
                mb.quad(*q, 'skylight', nrm=V((0, s * 2.2, hy + 0.4)))
        for k in range(3):
            x = -hx + W * (k + 1) / 4
            mb.cyl((x, 0, H + 2.15), 0.2, 0.35, 'metal', n=10)
            mb.cyl((x, 0, H + 2.5), 0.32, 0.4, 'metal', n=12, r2=0.18)
        # a ladder up the side wall
        for dy in (-0.25, 0.25):
            mb.tube([(hx + 0.18, dy + hy * 0.5, 0.2), (hx + 0.18, dy + hy * 0.5, H + 0.9)], 0.025, 'metal', n=5)
        for k in range(int(H / 0.3)):
            z = 0.4 + k * 0.3
            mb.tube([(hx + 0.18, -0.25 + hy * 0.5, z), (hx + 0.18, 0.25 + hy * 0.5, z)], 0.015, 'metal', n=4, caps=False)


def gas_dress(mb, cw, cd, ch, cy, sx0, sy0):
    """bins and windscreen-wash stands at the islands, an ice chest and an air pump by the store,
    lights in the canopy soffit"""
    for x in (-7.0, 0.0, 7.0):
        mb.cyl((x + 0.6, cy - 3.0, 0.18), 0.22, 0.85, 'accent', n=10)
        mb.cyl((x + 0.6, cy - 3.0, 1.03), 0.24, 0.06, 'darkframe', n=10)
        if fine():
            for y in (cy - 1.7, cy + 1.7):
                for xx in (x - 3.2, x + 3.2):
                    mb.boxp(xx - 0.4, y - 0.4, ch - 0.06, xx + 0.4, y + 0.4, ch - 0.01, 'lightwarm')
    mb.boxp(sx0 + 0.6, sy0 - 1.2, 0, sx0 + 2.4, sy0 - 0.3, 1.1, 'gutter')
    mb.boxp(sx0 + 0.55, sy0 - 1.25, 1.1, sx0 + 2.45, sy0 - 0.25, 1.2, 'awn_blue')
    if fine():
        text_mesh(mb, 'ICE', V((sx0 + 1.5, sy0 - 1.21, 0.55)), V((1, 0, 0)), 0.38, 'awn_blue', depth=0.02, font=B.FONT_DECO)
    mb.boxp(sx0 + 17.0, sy0 - 1.0, 0, sx0 + 17.6, sy0 - 0.5, 1.5, 'awn_red')
    mb.tube([(sx0 + 17.6, sy0 - 0.75, 1.2), (sx0 + 17.9, sy0 - 0.75, 0.9), (sx0 + 17.8, sy0 - 0.75, 0.3)], 0.02, 'black', n=4)


# --------------------------------------------------------------------------------- apartments + hotels
lib.MAT_SPECS.update({
    'pot': ('terracotta_floor_tiles', 0.6, (0.85, 0.5, 0.35), 0.9, 0.0),
    'towel1': (None, 1, (0.95, 0.45, 0.5), 0.9, 0.0),
    'towel2': (None, 1, (0.2, 0.55, 0.75), 0.9, 0.0),
    'chair': (None, 1, (0.92, 0.92, 0.9), 0.5, 0.0),
    'stainwall': (None, 1, (0.35, 0.33, 0.3), 1.0, 0.0),
})


def window_ac(mb, P, cx, z, out=0.5, w=0.66, h=0.42):
    """a window AC unit hung under a sill: a grey box, a front grille, a drip stain"""
    a, b = P(cx - w / 2, z - h, -out), P(cx + w / 2, z - h, -out)
    mb.quad(a, b, b + UP * h, a + UP * h, 'condenser', nrm=P.n)
    mb.quad(a + UP * h, b + UP * h, P(cx + w / 2, z, 0), P(cx - w / 2, z, 0), 'condenser', nrm=UP)
    mb.quad(P(cx - w / 2, z - h, 0), P(cx + w / 2, z - h, 0), b, a, 'condenser', nrm=-UP)
    mb.quad(P(cx - w / 2, z - h, 0), a, a + UP * h, P(cx - w / 2, z, 0), 'condenser', nrm=-P.u)
    mb.quad(b, P(cx + w / 2, z - h, 0), P(cx + w / 2, z, 0), b + UP * h, 'condenser', nrm=P.u)
    if fine():
        for j in range(3):
            zz = z - h + 0.08 + j * 0.1
            mb.quad(P(cx - w / 2 + 0.05, zz, -out - 0.004), P(cx + w / 2 - 0.05, zz, -out - 0.004), P(cx + w / 2 - 0.05, zz + 0.04, -out - 0.004), P(cx - w / 2 + 0.05, zz + 0.04, -out - 0.004), 'darkframe', nrm=P.n)
        mb.quad(P(cx - 0.05, z - h - 0.9, -0.005), P(cx + 0.05, z - h - 0.9, -0.005), P(cx + 0.06, z - h, -0.005), P(cx - 0.06, z - h, -0.005), 'stainwall', nrm=P.n)


def acs_under(mb, P, plan, frac, rng):
    """window AC units under a share of a facade plan's windows"""
    for o in plan:
        if o.get('kind', 'win') != 'win' or rng.random() > frac:
            continue
        x0, z0, x1, z1 = o['rect']
        window_ac(mb, P, (x0 + x1) / 2, z0 - 0.08)


def potted_plant(mb, x, y, z, s=1.0, rng=None):
    mb.cyl((x, y, z), 0.22 * s, 0.4 * s, 'pot', n=10, r2=0.28 * s)
    if fine():
        import props as Pr
        rr = rng or random.Random(int(x * 13 + y * 7))
        Pr.blob(mb, V((x, y, z + 0.55 * s)), 0.32 * s, 'hedge', rr, n=1, squash=1.2)


def balcony_life(mb, x0, x1, y_front, y_wall, z, rng):
    """what people keep on a balcony: chairs and a table, a potted plant, a towel on the rail"""
    if not fine():
        return
    k = rng.random()
    cx = (x0 + x1) / 2
    yc = (y_front + y_wall) / 2
    if k < 0.4:
        for dx in (-0.45, 0.45):
            mb.boxp(cx + dx - 0.22, yc - 0.2, z + 0.4, cx + dx + 0.22, yc + 0.22, z + 0.46, 'chair')
            mb.boxp(cx + dx - 0.22, yc + 0.17, z + 0.46, cx + dx + 0.22, yc + 0.22, z + 0.85, 'chair')
            for (ex, ey) in ((-0.18, -0.16), (0.18, -0.16), (-0.18, 0.18), (0.18, 0.18)):
                mb.boxp(cx + dx + ex - 0.02, yc + ey - 0.02, z, cx + dx + ex + 0.02, yc + ey + 0.02, z + 0.4, 'chair')
        mb.cyl((cx, yc, z), 0.03, 0.6, 'metal', n=5)
        mb.cyl((cx, yc, z + 0.6), 0.25, 0.03, 'chair', n=12)
    elif k < 0.75:
        potted_plant(mb, x1 - 0.5, y_wall - 0.45, z, 1.0, rng)
    if rng.random() < 0.3:
        m = 'towel1' if rng.random() < 0.5 else 'towel2'
        tx = x0 + 0.4 + rng.random() * max(0.2, x1 - x0 - 1.2)
        mb.quad(V((tx, y_front - 0.03, z + 0.45)), V((tx + 0.55, y_front - 0.03, z + 0.45)), V((tx + 0.55, y_front - 0.03, z + 1.08)), V((tx, y_front - 0.03, z + 1.08)), m, nrm=V((0, -1, 0)))
        mb.quad(V((tx, y_front + 0.03, z + 0.6)), V((tx + 0.55, y_front + 0.03, z + 0.6)), V((tx + 0.55, y_front + 0.03, z + 1.08)), V((tx, y_front + 0.03, z + 1.08)), m, nrm=V((0, 1, 0)))
    if rng.random() < 0.25:
        condenser(mb, x0 + 0.6, y_wall - 0.5) if False else mb.boxp(x0 + 0.25, y_wall - 0.75, z, x0 + 0.95, y_wall - 0.1, z + 0.6, 'condenser')


def mimo_dress(mb, back_plan, Pb, bx0, hx, hy, bays, bw, floors, fh, rng):
    for f in range(1, floors):
        z = f * fh + 0.15 + 0.18
        for k in range(bays):
            balcony_life(mb, bx0 + k * bw + 0.15, bx0 + (k + 1) * bw - 0.15, -hy - 1.45, -hy - 0.1, z, rng)
    acs_under(mb, Pb, back_plan, 0.45, rng)


def med_dress(mb, P, W, na, aw, g, side_facades, sp, back_plan, Pb, rng):
    # lanterns hanging in the arcade, potted palms between the arches
    hy_front = None
    for k in range(na):
        cx = (k + 0.5) * aw
        if fine():
            top = P(cx, g - 0.9, 1.1)
            mb.tube([top, top - UP * 0.5], 0.01, 'lamp', n=4, caps=False)
            c = top - UP * 0.7
            mb.box(c, (0.22, 0.22, 0.3), 'lightwarm')
            mb.box(c + UP * 0.17, (0.28, 0.28, 0.05), 'lamp')
        if 0 < k:
            p = P(k * aw, 0.0, -0.45)
            potted_plant(mb, p.x, p.y, 0.0, 1.3, rng)
    for Ps in side_facades:
        acs_under(mb, Ps, sp, 0.35, rng)
    acs_under(mb, Pb, back_plan, 0.4, rng)


# --------------------------------------------------------------------------------- deco hotels + towers
def cafe_umbrella(mb, x, y, z=0.0, r=1.15, c1='awn_red', c2='chair'):
    mb.cyl((x, y, z), 0.025, 2.25, 'metal', n=6)
    n = 12
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p0 = V((x + math.cos(a0) * r, y + math.sin(a0) * r, z + 1.95))
        p1 = V((x + math.cos(a1) * r, y + math.sin(a1) * r, z + 1.95))
        top = V((x, y, z + 2.3))
        m = c1 if k % 2 else c2
        mb.poly([top, p0, p1], m)
        mb.poly([top - UP * 0.01, p1, p0], m)
        mb.quad(p0, p1, p1 - UP * 0.1, p0 - UP * 0.1, m, nrm=(p0 + p1 - V((2 * x, 2 * y, 0))))


def cafe_set(mb, x, y, z=0.0, rng=None, umb=True):
    """a round bistro table with two or three chairs, sometimes under a striped umbrella"""
    rr = rng or random.Random(int(x * 31 + y * 17))
    mb.cyl((x, y, z), 0.04, 0.72, 'metal', n=6)
    mb.cyl((x, y, z), 0.22, 0.03, 'metal', n=10)
    mb.cyl((x, y, z + 0.72), 0.38, 0.03, 'chair', n=14)
    k0 = rr.random() * math.pi
    for j in range(2 + (rr.random() < 0.5)):
        a = k0 + j * 2 * math.pi / 3
        cx, cy = x + math.cos(a) * 0.62, y + math.sin(a) * 0.62
        mb.box((cx, cy, z + 0.45), (0.4, 0.4, 0.04), 'metal', a)
        bx, by = cx + math.cos(a) * 0.19, cy + math.sin(a) * 0.19
        mb.box((bx, by, z + 0.68), (0.04, 0.4, 0.45), 'metal', a)
        for (ex, ey) in ((-0.16, -0.16), (0.16, -0.16), (-0.16, 0.16), (0.16, 0.16)):
            c, s = math.cos(a), math.sin(a)
            mb.cyl((cx + ex * c - ey * s, cy + ex * s + ey * c, z), 0.015, 0.45, 'metal', n=4)
    if umb:
        aw = [k for k in lib.MAT_SPECS if k.startswith('awn_') and k != 'awn_white']
        cafe_umbrella(mb, x, y, z, c1=rr.choice(aw) if aw else 'red')


def palm_pot(mb, x, y, z=0.0, s=1.0, rng=None):
    """a square stone planter with a small fan palm"""
    rr = rng or random.Random(int(x * 13 + y * 7))
    mb.boxp(x - 0.45 * s, y - 0.45 * s, z, x + 0.45 * s, y + 0.45 * s, z + 0.7 * s, 'cmu')
    mb.boxp(x - 0.4 * s, y - 0.4 * s, z + 0.7 * s, x + 0.4 * s, y + 0.4 * s, z + 0.72 * s, 'soil' if 'soil' in lib.MAT_SPECS else 'darkframe')
    top = V((x, y, z + 2.1 * s))
    mb.tube([V((x, y, z + 0.7 * s)), top], 0.06 * s, 'wood', n=6)
    nf = 9 if fine() else 6
    for k in range(nf):
        a = 2 * math.pi * k / nf + rr.random() * 0.3
        tip = top + V((math.cos(a) * 0.9 * s, math.sin(a) * 0.9 * s, -0.25 * s + rr.random() * 0.4 * s))
        side = V((-math.sin(a), math.cos(a), 0)) * 0.22 * s
        mid = (top + tip) / 2 + UP * 0.15 * s
        mb.poly([top, mid + side, tip, mid - side], 'hedge')
        mb.poly([top, mid - side, tip, mid + side], 'hedge')


def bollard(mb, x, y, z=0.0):
    mb.cyl((x, y, z), 0.11, 0.85, 'gutter', n=10)
    mb.cyl((x, y, z + 0.85), 0.11, 0.06, 'gutter', n=10, r2=0.06)
    mb.cyl((x, y, z + 0.66), 0.112, 0.05, 'lightwarm', n=10)


def deco_dress(mb, hx, hy, pyw, py, g, R, rng):
    """the street in front: café tables in front of the shop bays, palms in pots by the doors"""
    for side in (-1, 1):
        x0, x1 = (-hx + R + 0.8, -pyw / 2 - 1.2) if side < 0 else (pyw / 2 + 1.2, hx - R - 0.8)
        n = max(1, int((x1 - x0) // 2.6))
        for k in range(n):
            x = x0 + (k + 0.5) * (x1 - x0) / n
            if fine():
                cafe_set(mb, x, -hy - 1.55, 0.0, rng, umb=(k % 2 == 0))
        palm_pot(mb, side * (pyw / 2 + 0.05), py - 0.55, 0.0, 0.9, rng)


def tower_dress(mb, W, D, podium, ph, rng):
    """street level of a tower: a revolving door, palm planters and bollards along the front,
    downlights in the canopy soffit; planters and loungers on the podium roof"""
    hx, hy = W / 2 + 3, D / 2 + 3
    if podium:
        # revolving door drum in front of the lobby, under the canopy
        mb.cyl((0, -hy - 0.95, 0), 1.15, 2.6, 'glass', n=16)
        mb.cyl((0, -hy - 0.95, 2.6), 1.22, 0.35, 'metal', n=16)
        mb.cyl((0, -hy - 0.95, 0), 1.22, 0.06, 'metal', n=16)
        for k in range(4):
            a = k * math.pi / 2 + 0.4
            mb.box((math.cos(a) * 0.55, -hy - 0.95 + math.sin(a) * 0.55, 1.3), (1.1, 0.04, 2.5), 'darkframe', a)
        # canopy downlights
        for x in (-6, -3, 0, 3, 6):
            for y in (-hy - 1.0, -hy - 2.6):
                mb.quad(V((x - 0.18, y + 0.18, 4.79)), V((x + 0.18, y + 0.18, 4.79)), V((x + 0.18, y - 0.18, 4.79)), V((x - 0.18, y - 0.18, 4.79)), 'lightwarm', nrm=-UP)
        # planters and bollards along the front, clear of the canopy
        for side in (-1, 1):
            for k in range(3):
                x = side * (9.5 + k * (hx - 10.5) / 2.5)
                if abs(x) < hx - 0.6:
                    palm_pot(mb, x, -hy - 1.0, 0.0, 1.1, rng)
            for k in range(4):
                bollard(mb, side * (1.8 + k * 1.6), -hy - 3.25)
        # podium roof: a planter run and loungers along the front terrace
        tz = ph
        if fine():
            for k in range(int((2 * hx - 4) // 3.2)):
                x = -hx + 2 + (k + 0.5) * 3.2
                if k % 3 == 1:
                    mb.boxp(x - 0.32, -hy + 0.9, tz, x + 0.32, -hy + 2.3, tz + 0.32, 'chair')
                    mb.boxp(x - 0.32, -hy + 2.0, tz + 0.32, x + 0.32, -hy + 2.3, tz + 0.8, 'chair')
                else:
                    mb.boxp(x - 1.0, -hy + 0.8, tz, x + 1.0, -hy + 1.6, tz + 0.55, 'cmu')
                    mb.boxp(x - 0.95, -hy + 0.85, tz + 0.55, x + 0.95, -hy + 1.55, tz + 0.95, 'hedge')


def terrace_dress(mb, sx, sy, nsx, nsy, z, rng):
    """a setback terrace ring between this section (sx, sy) and the next (nsx, nsy): planters in
    the corners, a few umbrellas and loungers on the front"""
    if not fine() or sy - nsy < 2.0:
        return
    d = sy - nsy
    for (cx, cy) in ((-sx + 1.0, -sy + 1.0), (sx - 1.0, -sy + 1.0), (sx - 1.0, sy - 1.0), (-sx + 1.0, sy - 1.0)):
        palm_pot(mb, cx, cy, z, 0.9, rng)
    yy = -sy + d / 2
    for k in range(3):
        x = -nsx * 0.6 + k * nsx * 0.6
        cafe_set(mb, x, yy, z, rng, umb=True)
