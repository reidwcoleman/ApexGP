# Saltwater buildings: original designs, modelled from code with real geometry (recessed windows,
# frames, sills, eyebrow ledges, fins, railings, rooftop plant) and scanned materials.
# Frame: Blender z up, metres; the street facade faces -Y; origin at the footprint's centre, ground 0.
#   blender -b --python blender/saltwater/buildings.py -- [names...] [--preview] [--export]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from lib import MB, V, wall_with_openings, window, slab_out, fin_out, railing, text_mesh, material
import bpy

UP = V((0, 0, 1))
FONT_DECO = '/System/Library/Fonts/Supplemental/Futura.ttc'


def mats_for(name, palette):
    """per-building material instances (each gets its own AO bake). palette: dict of key -> tint"""
    out = {}
    for key in ['plaster', 'plaster2', 'accent', 'trim', 'concrete', 'slab', 'cladding', 'coral', 'brick', 'terrazzo', 'roof', 'rooftile',
                'corrugated', 'shutter', 'wood', 'rust', 'pavers', 'frame', 'darkframe', 'metal', 'glass', 'neon', 'neon2', 'canvas', 'black', 'sign']:
        out[key] = (key, palette.get(key))
    return out


def realise(name, mb, palette):
    used = {f[1] for f in mb.faces}
    mats = {}
    for k in used:
        mats[k] = material(k, f'{name}.{k}', palette.get(k))
    return mb.build(name, mats)


# --------------------------------------------------------------------------------- pieces
def curved_band_wall(mb, c, r, a0, a1, floors, mat, band_mat='trim', seg=14, depth=0.25, sill_h=0.9, win_h=1.5, eyebrow=0.0, eb_mat='accent'):
    if lib.LOD:
        seg = 6
    """a rounded corner: an arc of wall (centre c, radius r, angles a0..a1, ccw seen from above)
    with a recessed ribbon window per floor. floors: list of (z0, z1, has_window)."""
    c = V(c)
    angs = [a0 + (a1 - a0) * i / seg for i in range(seg + 1)]
    pt = lambda a, z, rr=r: c + V((math.cos(a) * rr, math.sin(a) * rr, z))
    for (z0, z1, win) in floors:
        if not win:
            for i in range(seg):
                aa, bb = angs[i], angs[i + 1]
                mid = (aa + bb) / 2
                mb.quad(pt(aa, z0), pt(bb, z0), pt(bb, z1), pt(aa, z1), mat, nrm=V((math.cos(mid), math.sin(mid), 0)), smooth=True)
            continue
        ws, we = z0 + sill_h, min(z1 - 0.35, z0 + sill_h + win_h)
        for i in range(seg):
            aa, bb = angs[i], angs[i + 1]
            mid = (aa + bb) / 2
            o = V((math.cos(mid), math.sin(mid), 0))
            mb.quad(pt(aa, z0), pt(bb, z0), pt(bb, ws), pt(aa, ws), mat, nrm=o, smooth=True)
            mb.quad(pt(aa, we), pt(bb, we), pt(bb, z1), pt(aa, z1), mat, nrm=o, smooth=True)
            ri = r - depth
            # reveals
            mb.quad(pt(aa, ws), pt(bb, ws), pt(bb, ws, ri), pt(aa, ws, ri), band_mat, nrm=UP)
            mb.quad(pt(aa, we), pt(bb, we), pt(bb, we, ri), pt(aa, we, ri), band_mat, nrm=-UP)
            # glass (u along the arc so the window shader sees panes)
            u0, u1 = i / seg, (i + 1) / seg
            mb.quad(pt(aa, ws, ri), pt(bb, ws, ri), pt(bb, we, ri), pt(aa, we, ri), 'glass', uvs=[(u0 * 4, 0), (u1 * 4, 0), (u1 * 4, 1), (u0 * 4, 1)], nrm=o, smooth=True)
            # mullion every other segment
            if i % 2 == 0:
                m0, m1 = pt(aa, ws, ri + 0.03), pt(aa, we, ri + 0.03)
                mb.tube([m0, m1], 0.03, 'frame', n=4, caps=False, smooth=False)
        if eyebrow > 0:
            ze = we + 0.18
            for i in range(seg):
                aa, bb = angs[i], angs[i + 1]
                mid = (aa + bb) / 2
                o = V((math.cos(mid), math.sin(mid), 0))
                ro = r + eyebrow
                mb.quad(pt(aa, ze + 0.12, r), pt(bb, ze + 0.12, r), pt(bb, ze + 0.12, ro), pt(aa, ze + 0.12, ro), eb_mat, nrm=UP)
                mb.quad(pt(aa, ze, r), pt(bb, ze, r), pt(bb, ze, ro), pt(aa, ze, ro), eb_mat, nrm=-UP)
                mb.quad(pt(aa, ze, ro), pt(bb, ze, ro), pt(bb, ze + 0.12, ro), pt(aa, ze + 0.12, ro), eb_mat, nrm=o, smooth=True)


def ac_unit(mb, x, y, z, rot=0.0, s=1.0):
    mb.box((x, y, z + 0.45 * s), (1.2 * s, 0.9 * s, 0.9 * s), 'metal', rot)
    mb.cyl((x, y, z + 0.9 * s), 0.34 * s, 0.05, 'darkframe', n=12)


def rooftop_plant(mb, rng, x0, y0, x1, y1, z, n=4):
    if lib.LOD:
        n = 0
    for i in range(n):
        x, y = rng.uniform(x0 + 1, x1 - 1), rng.uniform(y0 + 1, y1 - 1)
        ac_unit(mb, x, y, z, rng.choice([0, math.pi / 2]), rng.uniform(0.8, 1.2))
    # a vent stack and a small stair bulkhead
    vx, vy = rng.uniform(x0 + 1, x1 - 1), rng.uniform(y0 + 1, y1 - 1)
    mb.cyl((vx, vy, z), 0.15, 1.1, 'metal', n=10)
    bx, by = rng.uniform(x0 + 2, x1 - 3), rng.uniform(y0 + 2, y1 - 3)
    mb.boxp(bx, by, z, bx + 2.4, by + 2.8, z + 2.5, 'concrete')
    mb.boxp(bx - 0.1, by - 0.1, z + 2.5, bx + 2.5, by + 2.9, z + 2.62, 'trim')


def parapet(mb, pts, z, h, t, mat, cap='trim'):
    """a parapet wall along a closed polyline (ccw from above), outer face flush with pts"""
    n = len(pts)
    for i in range(n):
        a, b = V(pts[i]), V(pts[(i + 1) % n])
        d = (b - a).normalized()
        o = V((d.y, -d.x, 0))  # outward for a ccw loop
        ai, bi = a - o * t, b - o * t
        A = lambda p, zz: V((p.x, p.y, zz))
        mb.quad(A(ai, z), A(bi, z), A(bi, z + h), A(ai, z + h), mat, nrm=-o)
        # coping
        mb.quad(A(a + o * 0.05, z + h), A(b + o * 0.05, z + h), A(bi, z + h), A(ai, z + h), cap, nrm=UP)


def storefront(mb, P, x0, x1, z0, z1, depth=0.35, door=None, bulk=0.45, mullions=3):
    """a ground-floor shop window: terrazzo bulkhead, dark aluminium frame, glass, optional door"""
    window(mb, P, x0, z0 + bulk, x1, z1, depth, frame='darkframe', cols=mullions, rows=1, sill=None, fw=0.06)
    # bulkhead face (recessed) and its top
    n, u = P.n, P.u
    mb.quad(P(x0, z0, depth), P(x1, z0, depth), P(x1, z0 + bulk, depth), P(x0, z0 + bulk, depth), 'terrazzo', nrm=n)


# --------------------------------------------------------------------------------- Art Deco hotel
def deco_hotel(name='deco_a', W=24.0, D=16.0, floors=4, R=3.2, sign='SEAGLASS', palette=None, seed=1, pylon=True, eyebrows=True):
    """A three-to-five storey Art Deco beach hotel: rounded front corners with ribbon windows, a
    projecting central pylon with fins and a neon name, eyebrow ledges over paired windows,
    racing-stripe bands, a storefront ground floor with a marquee, a parapet and roof plant."""
    rng = random.Random(seed)
    palette = palette or {}
    mb = MB()
    g = 4.4  # ground floor height
    fh = 3.25
    H = g + fh * (floors - 1)
    par = 1.1
    hx, hy = W / 2, D / 2
    pyw = 5.2  # pylon width
    pyo = 0.5  # pylon projection
    ztop = H
    # -------- front facade (between the rounded corners), split into left bay | pylon | right bay
    fx0, fx1 = -hx + R, hx - R
    # left and right bays
    for side in (-1, 1):
        bx0, bx1 = (fx0, -pyw / 2) if side < 0 else (pyw / 2, fx1)
        bw = bx1 - bx0
        p0 = V((bx0, -hy, 0))
        ops = []
        # ground floor shop window
        ops.append((0.4, 0.0, bw - 0.4, g - 0.9))
        # upper floors: paired windows
        pairs = max(1, int(bw // 3.2))
        for f in range(1, floors):
            z0 = g + (f - 1) * fh
            for k in range(pairs):
                cx = (k + 0.5) * bw / pairs
                ops.append((cx - 1.15, z0 + 0.95, cx + 1.15, z0 + 2.55))
        P = wall_with_openings(mb, p0, V((1, 0, 0)), bw, H, ops, 'plaster', depth=0.24, reveal='trim')
        storefront(mb, P, 0.4, bw - 0.4, 0.0, g - 0.9)
        for f in range(1, floors):
            z0 = g + (f - 1) * fh
            for k in range(pairs):
                cx = (k + 0.5) * bw / pairs
                window(mb, P, cx - 1.15, z0 + 0.95, cx + 1.15, z0 + 2.55, 0.18, cols=3, rows=2, sill='trim')
            if eyebrows:
                slab_out(mb, P, -0.0, bw, z0 + 2.75, 0.12, 0.62, 'accent')
        # shop awning band + racing stripes near the top
        slab_out(mb, P, 0.2, bw - 0.2, g - 0.75, 0.25, 0.9, 'accent')
        for s in range(3):
            slab_out(mb, P, 0, bw, H - 0.55 - s * 0.32, 0.12, 0.08, 'accent')
    # -------- pylon (projects from the front, rises above the roof)
    pz1 = H + (5.5 if pylon else 0.0)
    px0, px1 = -pyw / 2, pyw / 2
    py = -hy - pyo
    # front face: the entrance below, a recessed sign channel up the pylon (the neon name sits in it)
    cw = 2.3
    cx0, cx1 = (pyw - cw) / 2, (pyw + cw) / 2
    ch0, ch1 = g + 0.5, pz1 - (0.9 if pylon else 0.6)
    ops = [(1.3, 0.0, pyw - 1.3, g - 0.4), (cx0, ch0, cx1, ch1)]
    P = wall_with_openings(mb, (px0, py, 0), V((1, 0, 0)), pyw, pz1, ops, 'plaster', depth=0.3, reveal='trim')
    window(mb, P, 1.3, 0.0, pyw - 1.3, g - 0.4, 0.45, frame='darkframe', cols=2, rows=1, sill=None, fw=0.07)  # doors
    mb.quad(P(cx0, ch0, 0.3), P(cx1, ch0, 0.3), P(cx1, ch1, 0.3), P(cx0, ch1, 0.3), 'accent', nrm=P.n)
    # horizontal reliefs across the pylon at each floor line
    for f in range(1, floors):
        z0 = g + (f - 1) * fh
        slab_out(mb, P, 0.2, cx0 - 0.15, z0 + 0.1, 0.1, 0.07, 'accent')
        slab_out(mb, P, cx1 + 0.15, pyw - 0.2, z0 + 0.1, 0.1, 0.07, 'accent')
    # pylon sides (projection returns)
    for sx in (px0, px1):
        o = V((-1 if sx < 0 else 1, 0, 0))
        mb.quad(V((sx, py, 0)), V((sx, -hy, 0)), V((sx, -hy, pz1)), V((sx, py, pz1)), 'plaster', nrm=o)
    # pylon top portion above the roof: sides + back, a stepped crown
    if pylon:
        for sx in (px0, px1):
            o = V((-1 if sx < 0 else 1, 0, 0))
            mb.quad(V((sx, -hy, H)), V((sx, -hy + 2.2, H)), V((sx, -hy + 2.2, pz1)), V((sx, -hy, pz1)), 'plaster', nrm=o)
        mb.quad(V((px0, -hy + 2.2, H)), V((px1, -hy + 2.2, H)), V((px1, -hy + 2.2, pz1)), V((px0, -hy + 2.2, pz1)), 'plaster', nrm=V((0, 1, 0)))
        # crown steps
        for k, (w, h) in enumerate([(pyw + 0.3, 0.35), (pyw - 1.0, 0.9), (pyw - 2.4, 1.4)]):
            zc = pz1 + (0 if k == 0 else [0.35, 1.25][k - 1])
            mb.boxp(-w / 2, py - 0.15 if k == 0 else py + 0.2 * k, zc, w / 2, -hy + 2.35 - 0.3 * k, zc + h, 'accent' if k == 0 else 'plaster')
        # vertical fins on the pylon face
        for fx in (0.55, pyw - 0.55):
            fin_out(mb, P, fx, g - 0.2, pz1 - 0.2, 0.42, 0.22, 'accent')
        # the name, vertical neon letters down the pylon face
        letters = sign
        step = (ch1 - ch0 - 0.3) / max(1, len(letters))
        zz = ch1 - 0.15 - step * 0.85
        for ch in letters:
            text_mesh(mb, ch, (px0 + pyw / 2, py + 0.15, zz), (1, 0, 0), min(1.6, step * 0.9), 'neon', depth=0.14, font=FONT_DECO)
            zz -= step
    else:
        mb.boxp(px0 - 0.1, py - 0.1, H, px1 + 0.1, -hy + 0.3, H + 0.3, 'accent')
    # entrance marquee
    mb.boxp(px0 - 0.6, py - 2.6, g - 0.35, px1 + 0.6, py, g - 0.05, 'accent')
    mb.boxp(px0 - 0.62, py - 2.62, g - 0.08, px1 + 0.62, py - 2.56, g - 0.03, 'neon2')
    mb.boxp(px0 - 0.62, py - 2.62, g - 0.37, px1 + 0.62, py - 2.56, g - 0.32, 'neon2')
    text_mesh(mb, sign.title() + ' Hotel', (0, py - 2.64, g - 0.29), (1, 0, 0), 0.19, 'sign', depth=0.03, font=FONT_DECO)
    for sx in (px0 - 0.4, px1 + 0.4):
        mb.cyl((sx, py - 2.4, 0), 0.07, g - 0.38, 'metal', n=10)
    import detail as Dt
    Dt.deco_dress(mb, hx, hy, pyw, py, g, R, rng)
    # -------- rounded front corners with ribbon windows
    fl = [(0, g, False)] + [(g + (f - 1) * fh, g + f * fh, True) for f in range(1, floors)] + [(H, H + par, False)]
    curved_band_wall(mb, (fx0, -hy + R, 0), R, math.pi, 1.5 * math.pi, fl, 'plaster', eyebrow=0.55 if eyebrows else 0)
    curved_band_wall(mb, (fx1, -hy + R, 0), R, 1.5 * math.pi, 2 * math.pi, fl, 'plaster', eyebrow=0.55 if eyebrows else 0)
    # -------- side walls (x = ±hx), from the corner tangent to the back
    for side in (-1, 1):
        y0, y1 = -hy + R, hy
        L = y1 - y0
        ops = []
        nb = max(1, int(L // 3.4))
        for f in range(1, floors):
            z0 = g + (f - 1) * fh
            for k in range(nb):
                cy = (k + 0.5) * L / nb
                ops.append((cy - 0.7, z0 + 1.0, cy + 0.7, z0 + 2.5))
        ops.append((1.0, 0.0, 2.2, 2.4))  # service door
        if side > 0:
            p0, u = V((hx, y0, 0)), V((0, 1, 0))
        else:
            p0, u = V((-hx, y1, 0)), V((0, -1, 0))
        P = wall_with_openings(mb, p0, u, L, H + par, ops, 'plaster', depth=0.2, reveal='trim')
        for f in range(1, floors):
            z0 = g + (f - 1) * fh
            for k in range(nb):
                cy = (k + 0.5) * L / nb
                window(mb, P, cy - 0.7, z0 + 1.0, cy + 0.7, z0 + 2.5, 0.15, cols=1, rows=2)
                if rng.random() < 0.3:
                    import detail as Dt
                    Dt.window_ac(mb, P, cy, z0 + 0.92, out=0.45)
            slab_out(mb, P, 0, L, z0 - 0.08, 0.1, 0.05, 'accent')
        window(mb, P, 1.0, 0.0, 2.2, 2.4, 0.12, frame='shutter', cols=1, rows=1, sill=None, fw=0.08)
        # a base course
        slab_out(mb, P, 0, L, 0, 0.6, 0.04, 'coral')
    # -------- back wall
    ops = []
    nb = max(1, int(W // 3.0))
    for f in range(1, floors):
        z0 = g + (f - 1) * fh
        for k in range(nb):
            cx = (k + 0.5) * W / nb
            ops.append((cx - 0.6, z0 + 1.1, cx + 0.6, z0 + 2.4))
    P = wall_with_openings(mb, (hx, hy, 0), V((-1, 0, 0)), W, H + par, ops, 'plaster2', depth=0.15, reveal='trim')
    for f in range(1, floors):
        z0 = g + (f - 1) * fh
        for k in range(nb):
            cx = (k + 0.5) * W / nb
            window(mb, P, cx - 0.6, z0 + 1.1, cx + 0.6, z0 + 2.4, 0.12, cols=1, rows=2)
            if rng.random() < 0.35:
                ac_unit(mb, *(P(cx, z0 + 0.35, -0.5)).to_tuple()[:2], z0 + 0.15, 0, 0.6)
    # -------- front parapet above the bays, the roof, the parapet ring
    for side in (-1, 1):
        bx0, bx1 = (fx0, -pyw / 2) if side < 0 else (pyw / 2, fx1)
        P = wall_with_openings(mb, (bx0, -hy, H), V((1, 0, 0)), bx1 - bx0, par, [], 'plaster')
        # stepped parapet crest
        for s in range(2):
            w = (bx1 - bx0) * (0.5 - s * 0.18)
            cx = (bx0 + bx1) / 2 + side * (bx1 - bx0) * 0.12
            mb.boxp(cx - w / 2, -hy, H + par + s * 0.45, cx + w / 2, -hy + 0.4, H + par + (s + 1) * 0.45, 'plaster' if s else 'accent')
    roof_pts = []
    # roof slab polygon (the rounded front + rectangle back)
    arc = lambda cx, cy, a0, a1, n=10: [(cx + R * math.cos(a0 + (a1 - a0) * i / n), cy + R * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    ring = arc(fx0, -hy + R, math.pi, 1.5 * math.pi) + arc(fx1, -hy + R, 1.5 * math.pi, 2 * math.pi) + [(hx, hy), (-hx, hy)]
    mb.poly([V((x, y, H)) for (x, y) in ring], 'roof')
    # inner parapet faces + coping along the ring
    parapet(mb, [V((x, y, 0)) for (x, y) in ring], H, par, 0.25, 'plaster', cap='trim')
    rooftop_plant(mb, rng, -hx + 2, -hy + 3.5, hx - 2, hy - 1, H, n=5)
    # roof railing round a small deck at the back
    railing(mb, [(-hx + 1.2, hy - 6, H), (-hx + 7, hy - 6, H), (-hx + 7, hy - 0.5, H)], 1.05)
    # plinth along the front (a coral-stone base course)
    for side in (-1, 1):
        bx0, bx1 = (fx0, -pyw / 2) if side < 0 else (pyw / 2, fx1)
        mb.boxp(bx0, -hy - 0.06, 0, bx1, -hy + 0.02, 0.4, 'coral')
    return realise(name, mb, palette)



# --------------------------------------------------------------------------------- generic helpers
def facade(mb, p0, u, L, H, mat, plan, reveal='trim', depth=0.2):
    """a wall with a plan of openings: dicts with rect (x0, z0, x1, z1), kind 'win' | 'door' |
    'shop' | 'void' | 'shutter' | 'arch', and window options. Returns the wall helper P."""
    rects = [o['rect'] for o in plan]
    P = wall_with_openings(mb, p0, u, L, H, rects, mat, depth=depth, reveal=reveal)
    for o in plan:
        x0, z0, x1, z1 = o['rect']
        k = o.get('kind', 'win')
        d = o.get('depth', depth * 0.75)
        if k == 'win':
            window(mb, P, x0, z0, x1, z1, d, frame=o.get('frame', 'frame'), cols=o.get('cols', 2), rows=o.get('rows', 1), sill=o.get('sill', 'trim'))
        elif k == 'door':
            window(mb, P, x0, z0, x1, z1, d, frame=o.get('frame', 'darkframe'), cols=o.get('cols', 2), rows=1, sill=None, fw=0.07)
        elif k == 'shop':
            storefront(mb, P, x0, x1, z0, z1, depth=d, mullions=o.get('cols', 3))
        elif k == 'shutter':
            mb.quad(P(x0, z0, d), P(x1, z0, d), P(x1, z1, d), P(x0, z1, d), 'shutter', nrm=P.n)
        elif k == 'void':
            mb.quad(P(x0, z0, d), P(x1, z0, d), P(x1, z1, d), P(x0, z1, d), o.get('back', 'black'), nrm=P.n)
    return P


def walls4(mb, x0, y0, x1, y1, H, mat, plans, z=0.0, reveal='trim', depth=0.2):
    """four walls of a box footprint; plans: dict side -> plan list ('front' -Y, 'right' +X, 'back' +Y, 'left' -X)"""
    W, D = x1 - x0, y1 - y0
    sides = {
        'front': (V((x0, y0, z)), V((1, 0, 0)), W),
        'right': (V((x1, y0, z)), V((0, 1, 0)), D),
        'back': (V((x1, y1, z)), V((-1, 0, 0)), W),
        'left': (V((x0, y1, z)), V((0, -1, 0)), D),
    }
    out = {}
    for s, (p0, u, L) in sides.items():
        out[s] = facade(mb, p0, u, L, H, mat, plans.get(s, []), reveal=reveal, depth=depth)
    return out


def grid_plan(L, floors, z0, fh, bay, ww, wh, sill, kind='win', cols=2, rows=1, skip=(), margin=0.0, **kw):
    """punched windows: `bay` metres per window, centred, per floor"""
    n = max(1, int((L - 2 * margin) // bay))
    out = []
    for f in range(floors):
        zb = z0 + f * fh
        for k in range(n):
            if (f, k) in skip:
                continue
            cx = margin + (k + 0.5) * (L - 2 * margin) / n
            out.append(dict(rect=(cx - ww / 2, zb + sill, cx + ww / 2, zb + sill + wh), kind=kind, cols=cols, rows=rows, **kw))
    return out


def roof_slab(mb, x0, y0, x1, y1, z, mat='roof', par=0.0, ptk=0.25, cap='trim', pmat='plaster'):
    mb.poly([V((x0, y0, z)), V((x1, y0, z)), V((x1, y1, z)), V((x0, y1, z))], mat)
    if par > 0:
        parapet(mb, [V((x0, y0, 0)), V((x1, y0, 0)), V((x1, y1, 0)), V((x0, y1, 0))], z, par, ptk, pmat, cap=cap)


def hip_roof(mb, x0, y0, x1, y1, z, h, over=0.6, mat='rooftile', fascia='trim', soffit='trim'):
    """a hipped roof (ridge along the longer side) with an overhang, fascia and soffit"""
    X0, Y0, X1, Y1 = x0 - over, y0 - over, x1 + over, y1 + over
    W, D = X1 - X0, Y1 - Y0
    zt = z + 0.25
    if W >= D:
        r = D / 2
        a, b = V((X0 + r, (Y0 + Y1) / 2, zt + h)), V((X1 - r, (Y0 + Y1) / 2, zt + h))
        c00, c10, c11, c01 = V((X0, Y0, zt)), V((X1, Y0, zt)), V((X1, Y1, zt)), V((X0, Y1, zt))
        mb.quad(c00, c10, b, a, mat, nrm=V((0, -1, 1)))
        mb.quad(c11, c01, a, b, mat, nrm=V((0, 1, 1)))
        mb.poly([c10, c11, b], mat) if (c11 - c10).cross(b - c10).dot(V((1, 0, 1))) > 0 else mb.poly([c11, c10, b], mat)
        mb.poly([c01, c00, a], mat) if (c00 - c01).cross(a - c01).dot(V((-1, 0, 1))) > 0 else mb.poly([c00, c01, a], mat)
    else:
        r = W / 2
        a, b = V(((X0 + X1) / 2, Y0 + r, zt + h)), V(((X0 + X1) / 2, Y1 - r, zt + h))
        c00, c10, c11, c01 = V((X0, Y0, zt)), V((X1, Y0, zt)), V((X1, Y1, zt)), V((X0, Y1, zt))
        mb.quad(c10, c11, b, a, mat, nrm=V((1, 0, 1)))
        mb.quad(c01, c00, a, b, mat, nrm=V((-1, 0, 1)))
        mb.poly([c00, c10, a], mat) if (c10 - c00).cross(a - c00).dot(V((0, -1, 1))) > 0 else mb.poly([c10, c00, a], mat)
        mb.poly([c11, c01, b], mat) if (c01 - c11).cross(b - c11).dot(V((0, 1, 1))) > 0 else mb.poly([c01, c11, b], mat)
    # fascia band and soffit
    ring = [V((X0, Y0, 0)), V((X1, Y0, 0)), V((X1, Y1, 0)), V((X0, Y1, 0))]
    for i in range(4):
        p, q = ring[i], ring[(i + 1) % 4]
        d = (q - p).normalized()
        o = V((d.y, -d.x, 0))
        mb.quad(V((p.x, p.y, z)), V((q.x, q.y, z)), V((q.x, q.y, zt)), V((p.x, p.y, zt)), fascia, nrm=o)
    mb.quad(V((X0, Y0, z)), V((X0, Y1, z)), V((X1, Y1, z)), V((X1, Y0, z)), soffit, nrm=-UP)
    # ridge caps
    mb.tube([a + V((0, 0, 0.05)), b + V((0, 0, 0.05))], 0.12, mat, n=6)


def arch_infill(mb, P, x0, x1, zs, ztop, mat, depth, seg=10, reveal='trim'):
    """fill the wall above an opening's spring line with a round arch cut out of it"""
    r = (x1 - x0) / 2
    cx = (x0 + x1) / 2
    n = P.n
    pts = [(cx - r * math.cos(math.pi * i / seg), zs + r * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
    top = [(x0 + (x1 - x0) * i / seg, ztop) for i in range(seg + 1)]
    for i in range(seg):
        a, b = pts[i], pts[i + 1]
        c, d = top[i + 1], top[i]
        mb.quad(P(*a), P(*b), P(*c), P(*d), mat, nrm=n)
        # intrados
        mid = ((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - zs)
        inward = -(P.u * mid[0] + UP * mid[1])
        mb.quad(P(*a), P(*b), P(b[0], b[1], depth), P(a[0], a[1], depth), reveal, nrm=inward)


def sign_board(mb, P, x0, x1, z0, z1, text, out=0.12, board='sign', letters='neon', size=None, font=FONT_DECO):
    """a fascia sign board on the wall with raised letters"""
    slab = lambda: None
    n = P.n
    a, b, c, d = P(x0, z0, -out), P(x1, z0, -out), P(x1, z1, -out), P(x0, z1, -out)
    mb.quad(a, b, c, d, board, nrm=n)
    mb.quad(P(x0, z1, 0), P(x1, z1, 0), c, d, board, nrm=UP)
    mb.quad(P(x0, z0, 0), P(x1, z0, 0), b, a, board, nrm=-UP)
    mb.quad(P(x0, z0, 0), a, d, P(x0, z1, 0), board, nrm=-P.u)
    mb.quad(P(x1, z0, 0), b, c, P(x1, z1, 0), board, nrm=P.u)
    sz = size or (z1 - z0) * 0.62
    base = P((x0 + x1) / 2, z0 + (z1 - z0) * 0.22, -out - 0.005)
    text_mesh(mb, text, base, P.u, sz, letters, depth=0.05, font=font)


def colliders(o, boxes):
    """boxes: (cx, cy, w, d, rot, h) in Blender coords"""
    import json
    o['colliders_json'] = json.dumps([[round(v, 3) for v in bx] for bx in boxes])
    return o


# --------------------------------------------------------------------------------- Mediterranean revival hotel
def med_hotel(name='med_a', W=22.0, D=14.0, floors=3, sign='CASA LUNA', palette=None, seed=3):
    """Mediterranean revival: coral-stone arcade at the street, wrought-iron balconies, a hipped
    clay-tile roof with deep eaves, a corner tower with its own small roof."""
    rng = random.Random(seed)
    palette = palette or {}
    mb = MB()
    g, fh = 4.0, 3.3
    H = g + fh * (floors - 1)
    hx, hy = W / 2, D / 2
    # ground floor arcade: arches on the front (recessed loggia behind)
    na = max(3, int(W // 3.6))
    aw = W / na
    plan = []
    for k in range(na):
        cx = (k + 0.5) * aw
        plan.append(dict(rect=(cx - aw * 0.36, 0, cx + aw * 0.36, g - 1.0), kind='void', back='plaster', depth=2.2))
    for f in range(1, floors):
        zb = g + (f - 1) * fh
        for k in range(na):
            cx = (k + 0.5) * aw
            plan.append(dict(rect=(cx - 0.65, zb + 0.15, cx + 0.65, zb + 2.55), kind='door', frame='wood', cols=2, depth=0.18))
    P = facade(mb, V((-hx, -hy, 0)), V((1, 0, 0)), W, H, 'plaster', plan)
    # arch tops over the arcade (the opening rect stops at g-1.0; the arch fills the corner zones)
    for k in range(na):
        cx = (k + 0.5) * aw
        x0, x1 = cx - aw * 0.36, cx + aw * 0.36
        # extend: an arch whose springing is at g-1.0-r so its crown is at g-1.0+... keep the opening rectangle up to the spring
        # (the arch is carved into the band above: an arched head)
    # coral stone piers between the arches
    for k in range(na + 1):
        x = k * aw
        x0 = max(0, x - aw * 0.14)
        x1 = min(W, x + aw * 0.14)
        mb.boxp(-hx + x0 - 0.02, -hy - 0.08, 0, -hx + x1 + 0.02, -hy + 0.02, g - 1.0, 'coral')
    # loggia back wall with doors + shop windows inside the arcade
    lp = facade(mb, V((-hx, -hy + 2.2, 0)), V((1, 0, 0)), W, g - 1.0, 'plaster2', [dict(rect=((k + 0.5) * aw - 1.0, 0, (k + 0.5) * aw + 1.0, 2.6), kind='door' if k == na // 2 else 'shop', cols=2) for k in range(na)])
    mb.quad(V((-hx, -hy, g - 1.0)), V((hx, -hy, g - 1.0)), V((hx, -hy + 2.2, g - 1.0)), V((-hx, -hy + 2.2, g - 1.0)), 'wood', nrm=-UP)
    mb.quad(V((-hx, -hy, 0.01)), V((hx, -hy, 0.01)), V((hx, -hy + 2.2, 0.01)), V((-hx, -hy + 2.2, 0.01)), 'terrazzo', nrm=UP)
    # balconies: a slab + wrought-iron railing per upper french door
    for f in range(1, floors):
        zb = g + (f - 1) * fh
        for k in range(na):
            cx = -hx + (k + 0.5) * aw
            slab_out(mb, P, (k + 0.5) * aw - 1.0, (k + 0.5) * aw + 1.0, zb + 0.0, 0.14, 0.85, 'trim')
            # corbels
            for sx in (-0.8, 0.8):
                mb.boxp(cx + sx - 0.08, -hy - 0.7, zb - 0.35, cx + sx + 0.08, -hy, zb, 'trim')
            railing(mb, [(cx - 0.95, -hy, zb + 0.14), (cx - 0.95, -hy - 0.8, zb + 0.14), (cx + 0.95, -hy - 0.8, zb + 0.14), (cx + 0.95, -hy, zb + 0.14)], 1.0, 'darkframe', post=0.12, r=0.018)
        slab_out(mb, P, 0, W, zb - 0.25, 0.18, 0.1, 'trim')
    # sides and back
    sp = grid_plan(D, floors - 1, g, fh, 3.4, 1.1, 1.5, 0.95, cols=2, rows=2)
    side_facades = []
    for s, p0, u, L in (('right', V((hx, -hy, 0)), V((0, 1, 0)), D), ('left', V((-hx, hy, 0)), V((0, -1, 0)), D)):
        Ps = facade(mb, p0, u, L, H, 'plaster', sp)
        side_facades.append(Ps)
        for f in range(1, floors):
            for k in range(max(1, int(L // 3.4))):
                cxx = (k + 0.5) * L / max(1, int(L // 3.4))
                # shutters either side of the windows
                for sx in (-0.85, 0.85):
                    a = Ps(cxx + sx - 0.22, g + (f - 1) * fh + 0.95, -0.03)
                    mb.quad(Ps(cxx + sx - 0.22, g + (f - 1) * fh + 0.95, -0.03), Ps(cxx + sx + 0.22, g + (f - 1) * fh + 0.95, -0.03), Ps(cxx + sx + 0.22, g + (f - 1) * fh + 2.45, -0.03), Ps(cxx + sx - 0.22, g + (f - 1) * fh + 2.45, -0.03), 'shutter', nrm=Ps.n)
    back_plan = grid_plan(W, floors, 0.0, fh, 3.2, 1.0, 1.4, 1.0, cols=1, rows=2, skip={(0, 1), (0, 2)})
    Pb = facade(mb, V((hx, hy, 0)), V((-1, 0, 0)), W, H, 'plaster2', back_plan)
    hip_roof(mb, -hx, -hy, hx, hy, H, min(W, D) * 0.28, over=0.75)
    import detail as Dt
    Dt.med_dress(mb, P, W, na, aw, g, side_facades, sp, back_plan, Pb, rng)
    # corner tower (rises one storey above the eaves, own hipped roof)
    tw = 4.4
    tx0, ty0 = hx - tw - 0.3, -hy - 0.3
    tz = H + 3.6
    tp = walls4(mb, tx0, ty0, tx0 + tw, ty0 + tw, tz, 'plaster', {
        'front': [dict(rect=(tw / 2 - 0.7, H + 0.6, tw / 2 + 0.7, H + 2.6), kind='win', cols=2, rows=3)],
        'right': [dict(rect=(tw / 2 - 0.7, H + 0.6, tw / 2 + 0.7, H + 2.6), kind='win', cols=2, rows=3)],
    })
    for s in ('front', 'right'):
        arch_infill(mb, tp[s], tw / 2 - 0.7, tw / 2 + 0.7, H + 2.6, H + 3.3, 'plaster', 0.15)
    hip_roof(mb, tx0, ty0, tx0 + tw, ty0 + tw, tz, 2.4, over=0.55)
    # sign: script letters on a cartouche over the centre arch
    sign_board(mb, P, W / 2 - 3.0, W / 2 + 3.0, g - 0.95, g - 0.2, sign, out=0.1, board='trim', letters='darkframe', size=0.5, font='/System/Library/Fonts/Supplemental/Didot.ttc')
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, H), (tx0 + tw / 2, ty0 + tw / 2, tw, tw, 0, tz)])


# --------------------------------------------------------------------------------- mid-century apartments
def mimo_apts(name='mimo_a', W=28.0, D=12.0, floors=4, palette=None, seed=5, sign='THE BAYVIEW'):
    """MiMo apartments: continuous cantilevered balconies with railings, a breeze-block stair tower,
    a flat roof with a thin overhanging slab, a script name on the end wall."""
    rng = random.Random(seed)
    palette = palette or {}
    mb = MB()
    fh = 3.0
    H = fh * floors + 0.4
    hx, hy = W / 2, D / 2
    st = 4.0  # stair tower width at the left end
    bx0 = -hx + st
    # main block front: sliding doors to balconies on floors 1..n-1, ground: windows + doors
    bays = int((W - st) // 3.6)
    bw = (W - st) / bays
    plan = []
    for f in range(floors):
        zb = f * fh + 0.3
        for k in range(bays):
            cx = (k + 0.5) * bw
            if f == 0:
                plan.append(dict(rect=(cx - 0.55, zb, cx + 0.55, zb + 2.2), kind='door', cols=1, frame='darkframe') if k % 2 == 0 else dict(rect=(cx - 1.1, zb + 0.9, cx + 1.1, zb + 2.2), kind='win', cols=3))
            else:
                plan.append(dict(rect=(cx - 1.3, zb, cx + 1.3, zb + 2.3), kind='door', cols=2, frame='frame', depth=0.15))
    P = facade(mb, V((bx0, -hy, 0)), V((1, 0, 0)), W - st, H, 'plaster', plan)
    # balconies: one long slab per floor, with dividers and a railing
    for f in range(1, floors):
        z = f * fh + 0.15
        slab_out(mb, P, -0.2, W - st + 0.2, z, 0.18, 1.6, 'slab')
        pts = [(bx0 - 0.1, -hy - 1.5, z + 0.18), (hx + 0.1, -hy - 1.5, z + 0.18)]
        railing(mb, pts, 1.05, 'metal', post=1.0, r=0.022)
        # glass-panel balustrade look: thin accent fascia
        mb.boxp(bx0 - 0.2, -hy - 1.62, z - 0.05, hx + 0.2, -hy - 1.58, z + 0.18, 'accent')
        for k in range(1, bays):
            x = bx0 + k * bw
            mb.boxp(x - 0.06, -hy - 1.55, z + 0.18, x + 0.06, -hy, z + fh - 0.2, 'plaster')
    # roof slab with overhang
    mb.boxp(-hx - 0.6, -hy - 1.9, H, hx + 0.6, hy + 0.6, H + 0.3, 'slab', bottom=True)
    # stair tower: breeze-block screen front (a grid of square voids), open inside
    sp = []
    n_c, n_r = (5, int(H // 0.7)) if not lib.LOD else (0, 0)
    for r in range(n_r):
        for c in range(n_c):
            x0 = 0.35 + c * 0.66
            z0 = 0.4 + r * 0.68
            if z0 + 0.5 > H - 0.3:
                continue
            sp.append(dict(rect=(x0, z0, x0 + 0.48, z0 + 0.48), kind='void', back='black', depth=0.25))
    facade(mb, V((-hx, -hy, 0)), V((1, 0, 0)), st, H, 'accent', sp, reveal='accent', depth=0.25)
    # sides + back
    facade(mb, V((hx, -hy, 0)), V((0, 1, 0)), D, H, 'plaster', grid_plan(D, floors, 0.3, fh, 4.0, 0.9, 1.3, 1.0, cols=1))
    Pl = facade(mb, V((-hx, hy, 0)), V((0, -1, 0)), D, H, 'plaster', [])
    text_mesh(mb, sign.title(), Pl(D / 2, H - 1.7, -0.02), Pl.u, 0.9, 'neon2', depth=0.1, font='/System/Library/Fonts/Supplemental/SnellRoundhand.ttc')
    back_plan = grid_plan(W, floors, 0.3, fh, 3.0, 1.2, 1.2, 1.0, cols=2)
    Pb = facade(mb, V((hx, hy, 0)), V((-1, 0, 0)), W, H, 'plaster2', back_plan)
    rooftop_plant(mb, rng, -hx + 1, -hy + 1, hx - 1, hy - 1, H + 0.3, n=4)
    import detail as Dt
    Dt.mimo_dress(mb, back_plan, Pb, bx0, hx, hy, bays, bw, floors, fh, rng)
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, H)])


# --------------------------------------------------------------------------------- glass tower
def glass_tower(name='tower_a', W=26.0, D=26.0, floors=30, palette=None, seed=7, setbacks=((0.62, 0.8), (0.85, 0.6)), fins=True, crown=True, podium=2):
    """a curtain-wall tower: a podium with shopfronts, glazed floors with spandrel bands and
    mullions, setbacks with terraces, vertical fins on the corners, a lit crown."""
    rng = random.Random(seed)
    palette = palette or {}
    mb = MB()
    fh = 3.6
    pz = 5.5 * podium if podium else 0
    # podium (two storeys of shop + lobby glazing, stone)
    if podium:
        ph = pz
        plan = lambda L: [dict(rect=(0.8 + k * (L - 1.6) / max(1, int(L // 6)), 0.0, 0.8 + (k + 1) * (L - 1.6) / max(1, int(L // 6)) - 0.6, 4.6), kind='shop', cols=3, depth=0.4) for k in range(max(1, int(L // 6)))]
        hx, hy = W / 2 + 3, D / 2 + 3
        walls4(mb, -hx, -hy, hx, hy, ph, 'cladding', {'front': plan(2 * hx), 'right': plan(2 * hy), 'back': plan(2 * hx), 'left': plan(2 * hy)}, depth=0.45)
        roof_slab(mb, -hx, -hy, hx, hy, ph, 'roof', par=1.1, pmat='cladding')
        # canopy over the front
        mb.boxp(-8, -hy - 3.5, 4.8, 8, -hy, 5.1, 'metal', bottom=True)
        import detail as Dt
        Dt.tower_dress(mb, W, D, podium, ph, rng)
    # tower sections
    z = pz
    secs = [(1.0, 0.0)] + list(setbacks)
    hx, hy = W / 2, D / 2
    for si, (frac_end, scale) in enumerate(list(zip([s[0] for s in setbacks] + [1.0], [1.0] + [s[1] for s in setbacks]))):
        prev = 0 if si == 0 else [s[0] for s in setbacks][si - 1]
        n_fl = max(1, int(round(floors * (frac_end - prev))))
        sx, sy = hx * scale, hy * scale
        H = n_fl * fh
        for side, p0, u, L in (('front', V((-sx, -sy, z)), V((1, 0, 0)), 2 * sx), ('right', V((sx, -sy, z)), V((0, 1, 0)), 2 * sy),
                               ('back', V((sx, sy, z)), V((-1, 0, 0)), 2 * sx), ('left', V((-sx, sy, z)), V((0, -1, 0)), 2 * sy)):
            n = V((u.y, -u.x, 0))
            P = lambda x, zz, d=0.0, p0=p0, u=u, n=n: p0 + u * x + UP * zz - n * d
            P.n, P.u = n, u
            bays = max(2, int(L // 1.6))
            for f in range(n_fl):
                z0 = f * fh
                # spandrel band (opaque) and glass
                mb.quad(P(0, z0), P(L, z0), P(L, z0 + 0.9), P(0, z0 + 0.9), 'spandrel', uvs=[(0, 0), (bays, 0), (bays, 0.3), (0, 0.3)], nrm=n)
                mb.quad(P(0, z0 + 0.9, 0.08), P(L, z0 + 0.9, 0.08), P(L, z0 + fh, 0.08), P(0, z0 + fh, 0.08), 'glass', uvs=[(0, 0), (bays, 0), (bays, 1), (0, 1)], nrm=n)
                mb.quad(P(0, z0 + 0.9), P(L, z0 + 0.9), P(L, z0 + 0.9, 0.08), P(0, z0 + 0.9, 0.08), 'metal', nrm=UP)
            # mullions running the full height (the far version leaves them to the glass shader's
            # filtered grid: real 7 cm bars only alias at a distance)
            if not lib.LOD:
                for k in range(bays + 1):
                    x = k * L / bays
                    fin_out(mb, P, x, 0, H, 0.12 if k % 4 else 0.35 if fins else 0.12, 0.07, 'metal')
                # floor-line transoms
                for f in range(n_fl + 1):
                    slab_out(mb, P, 0, L, f * fh - 0.04, 0.08, 0.06, 'metal')
        # terrace parapet glass + roof
        z += H
        mb.poly([V((-sx, -sy, z)), V((sx, -sy, z)), V((sx, sy, z)), V((-sx, sy, z))], 'roof')
        railing(mb, [(-sx, -sy, z), (sx, -sy, z), (sx, sy, z), (-sx, sy, z), (-sx, -sy, z)], 1.1, 'metal', post=2.0)
        if si < len(setbacks):
            import detail as Dt
            ns = setbacks[si][1]
            Dt.terrace_dress(mb, sx, sy, hx * ns, hy * ns, z, rng)
    # crown: a lit frame on the top section
    if crown:
        sx, sy = hx * setbacks[-1][1], hy * setbacks[-1][1]
        for k in range(4):
            zc = z + 0.8 + k * 1.6
            ring = [(-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)]
            for i in range(4):
                a, b2 = ring[i], ring[(i + 1) % 4]
                mb.tube([(a[0], a[1], zc), (b2[0], b2[1], zc)], 0.08, 'neon2' if k == 3 else 'metal', n=6, caps=False)
        for (cx, cy) in [(-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)]:
            mb.boxp(cx - 0.3, cy - 0.3, z, cx + 0.3, cy + 0.3, z + 6.5, 'metal')
        mb.cyl((0, 0, z), 0.25, 14, 'metal', n=8)
        mb.cyl((0, 0, z + 14), 0.35, 0.5, 'neon', n=8)
    rooftop_plant(mb, rng, -hx * 0.4, -hy * 0.4, hx * 0.4, hy * 0.4, z, n=3)
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W + (6 if podium else 0), D + (6 if podium else 0), 0, z)])


# --------------------------------------------------------------------------------- condo tower (curved balconies)
def condo_tower(name='condo_a', R=14.0, floors=24, palette=None, seed=9, sign='AZURA'):
    """a white residential tower: an oval floor plate with wraparound curved balconies and glass
    railings on every floor, a two-storey lobby, a rooftop pergola."""
    rng = random.Random(seed)
    palette = palette or {}
    mb = MB()
    fh = 3.3
    rx, ry = R, R * 0.62
    seg = 40
    pt = lambda a, z, s=1.0: V((math.cos(a) * rx * s, math.sin(a) * ry * s, z))
    z = 0.0
    lobby = 6.5
    # lobby: glass drum set back
    for i in range(seg):
        a, b2 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
        o = V((math.cos((a + b2) / 2) / rx, math.sin((a + b2) / 2) / ry, 0))
        mb.quad(pt(a, 0, 0.9), pt(b2, 0, 0.9), pt(b2, lobby, 0.9), pt(a, lobby, 0.9), 'glass', uvs=[(i / 2, 0), ((i + 1) / 2, 0), ((i + 1) / 2, 1), (i / 2, 1)], nrm=o, smooth=True)
        if i % 2 == 0:
            mb.tube([pt(a, 0, 0.905), pt(a, lobby, 0.905)], 0.05, 'darkframe', n=4, caps=False)
    z = lobby
    for f in range(floors):
        z0 = z + f * fh
        # the floor slab edge (curved, projecting = balcony)
        for i in range(seg):
            a, b2 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
            o = V((math.cos((a + b2) / 2) / rx, math.sin((a + b2) / 2) / ry, 0))
            mb.quad(pt(a, z0, 1.12), pt(b2, z0, 1.12), pt(b2, z0 + 0.3, 1.12), pt(a, z0 + 0.3, 1.12), 'plaster', nrm=o, smooth=True)
            mb.quad(pt(a, z0 + 0.3, 1.12), pt(b2, z0 + 0.3, 1.12), pt(b2, z0 + 0.3, 0.9), pt(a, z0 + 0.3, 0.9), 'slab', nrm=UP)
            mb.quad(pt(a, z0, 1.12), pt(b2, z0, 1.12), pt(b2, z0, 0.9), pt(a, z0, 0.9), 'plaster', nrm=-UP)
            # glass balustrade (as glass, low) and the facade glass behind
            mb.quad(pt(a, z0 + 0.3, 1.1), pt(b2, z0 + 0.3, 1.1), pt(b2, z0 + 1.35, 1.1), pt(a, z0 + 1.35, 1.1), 'glass', uvs=[(0, 0), (1, 0), (1, 0.3), (0, 0.3)], nrm=o, smooth=True)
            mb.quad(pt(a, z0 + 0.3, 0.9), pt(b2, z0 + 0.3, 0.9), pt(b2, z0 + fh, 0.9), pt(a, z0 + fh, 0.9), 'glass', uvs=[(i / 2, 0), ((i + 1) / 2, 0), ((i + 1) / 2, 1), (i / 2, 1)], nrm=o, smooth=True)
            if i % 4 == 0:
                mb.tube([pt(a, z0 + 0.3, 0.905), pt(a, z0 + fh, 0.905)], 0.06, 'frame', n=4, caps=False)
        # handrail
        ring = [pt(2 * math.pi * i / seg, z0 + 1.38, 1.1) for i in range(seg + 1)]
        mb.tube(ring, 0.03, 'metal', n=5, caps=False)
    zt = z + floors * fh
    # roof: slab + pergola + a crown blade with the name
    mb.poly([pt(2 * math.pi * i / seg, zt, 1.12) for i in range(seg)], 'roof')
    for i in range(seg):
        a, b2 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
        o = V((math.cos((a + b2) / 2), math.sin((a + b2) / 2), 0))
        mb.quad(pt(a, zt, 1.12), pt(b2, zt, 1.12), pt(b2, zt + 1.2, 1.12), pt(a, zt + 1.2, 1.12), 'plaster', nrm=o, smooth=True)
    for k in range(9):
        x = -rx * 0.5 + k * rx * 0.125
        mb.boxp(x - 0.08, -ry * 0.4, zt + 3.2, x + 0.08, ry * 0.4, zt + 3.45, 'wood')
    for (x, y) in [(-rx * 0.5, -ry * 0.4), (rx * 0.5, -ry * 0.4), (-rx * 0.5, ry * 0.4), (rx * 0.5, ry * 0.4)]:
        mb.boxp(x - 0.15, y - 0.15, zt, x + 0.15, y + 0.15, zt + 3.2, 'plaster')
    # name blade on top
    mb.boxp(-rx * 0.55, -ry * 0.1, zt, rx * 0.55, ry * 0.1, zt + 5.2, 'plaster')
    text_mesh(mb, sign, (0, -ry * 0.1 - 0.02, zt + 1.6), (1, 0, 0), 2.6, 'neon2', depth=0.15, font=FONT_DECO)
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, rx * 2 * 0.95, ry * 2 * 0.95, 0, zt)])


# --------------------------------------------------------------------------------- shop strip
SHOP_NAMES = ['MANGO MARKET', 'SOL LAUNDRY', 'CAFE CUBITA', 'BAYSIDE RX', 'SURF SHACK', 'GOLD & PAWN', 'NAIL BAR', 'TACO LOCO', 'LIQUOR', 'PHONE FIX', 'BODEGA 24', 'ICE CREAM']


def shop_strip(name='shops_a', units=4, unit_w=7.5, D=14.0, palette=None, seed=11, signs=None, two_storey=False):
    """a run of single-storey shops (or shops with flats above): storefronts, fascia signs with
    neon letters, striped awnings, a parapet with a stepped centre, rear service doors."""
    rng = random.Random(seed)
    palette = palette or {}
    signs = signs or rng.sample(SHOP_NAMES, units)
    mb = MB()
    W = units * unit_w
    g = 4.6
    H = g + (3.2 if two_storey else 0) + 0.0
    hx, hy = W / 2, D / 2
    plan = []
    for k in range(units):
        x0 = k * unit_w
        plan.append(dict(rect=(x0 + 0.5, 0.0, x0 + unit_w - 2.4, 3.3), kind='shop', cols=2, depth=0.35))
        plan.append(dict(rect=(x0 + unit_w - 2.0, 0.0, x0 + unit_w - 0.5, 2.7), kind='door', cols=1, depth=0.35))
        if two_storey:
            plan.append(dict(rect=(x0 + 1.2, g + 0.9, x0 + 3.2, g + 2.4), kind='win', cols=2))
            plan.append(dict(rect=(x0 + 4.2, g + 0.9, x0 + 6.2, g + 2.4), kind='win', cols=2))
    par = 1.4
    P = facade(mb, V((-hx, -hy, 0)), V((1, 0, 0)), W, H + par, 'plaster', plan)
    for k in range(units):
        x0 = k * unit_w
        # fascia sign above each shop
        sign_board(mb, P, x0 + 0.4, x0 + unit_w - 0.4, 3.55, 4.4, signs[k], out=0.15, board='sign' if k % 2 else 'black', letters='neon' if k % 3 == 0 else 'neon2' if k % 3 == 1 else 'darkframe')
        # awning: sloped canvas with a valance
        aw0, aw1 = x0 + 0.3, x0 + unit_w - 2.2
        zt, zb, out = 3.45, 2.9, 1.5
        a, b2 = P(aw0, zt, 0), P(aw1, zt, 0)
        c, d = P(aw1, zb, -out), P(aw0, zb, -out)
        mb.quad(a, b2, c, d, 'canvas', nrm=V((0, -1, 1)))
        mb.quad(d, c, P(aw1, zb - 0.3, -out), P(aw0, zb - 0.3, -out), 'canvas', nrm=V((0, -1, 0)))
        mb.poly([P(aw0, zt, 0), P(aw0, zb, -out), P(aw0, zb - 0.3, -out), P(aw0, zb - 0.3, 0)], 'canvas')
        mb.poly([P(aw1, zb - 0.3, 0), P(aw1, zb - 0.3, -out), P(aw1, zb, -out), P(aw1, zt, 0)], 'canvas')
    # pilasters between units
    for k in range(units + 1):
        x = -hx + k * unit_w
        mb.boxp(x - 0.25, -hy - 0.12, 0, x + 0.25, -hy, H + par, 'accent')
    # stepped parapet centre
    mb.boxp(-3, -hy - 0.05, H + par, 3, -hy + 0.35, H + par + 0.9, 'plaster')
    mb.boxp(-1.6, -hy - 0.05, H + par + 0.9, 1.6, -hy + 0.35, H + par + 1.5, 'accent')
    facade(mb, V((hx, -hy, 0)), V((0, 1, 0)), D, H + par, 'plaster', [])
    facade(mb, V((-hx, hy, 0)), V((0, -1, 0)), D, H + par, 'plaster', [])
    bp = facade(mb, V((hx, hy, 0)), V((-1, 0, 0)), W, H + par, 'concrete', [dict(rect=(k * unit_w + 2.0, 0.0, k * unit_w + 3.2, 2.3), kind='shutter', depth=0.1) for k in range(units)])
    roof_slab(mb, -hx, -hy, hx, hy, H, 'roof', par=par, pmat='plaster')
    rooftop_plant(mb, rng, -hx + 1, -hy + 2, hx - 1, hy - 1, H, n=units)
    import detail as Dt
    Dt.shop_dress(mb, P, bp, W, D, H, par, units, unit_w, rng)
    Dt.lock(mb, -hx - 0.25, -8.5, hx + 0.25, 7.05)
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, H + par)])


# --------------------------------------------------------------------------------- gas station
def gas_station(name='gas_a', palette=None, seed=13, brand='SUNFUEL'):
    """a canopy on six columns over three pump islands, and a small store with glazing and signs"""
    palette = palette or {}
    mb = MB()
    # canopy (centred at y=-4), store behind (y 6..16)
    cw, cd, ch = 22.0, 13.0, 5.4
    cy = -4.0
    mb.boxp(-cw / 2, cy - cd / 2, ch, cw / 2, cy + cd / 2, ch + 1.0, 'accent', bottom=True)
    mb.boxp(-cw / 2 - 0.02, cy - cd / 2 - 0.02, ch + 0.25, cw / 2 + 0.02, cy + cd / 2 + 0.02, ch + 0.45, 'neon', top=False)
    for x in (-7.0, 0.0, 7.0):
        for y in (cy - 2.6, cy + 2.6):
            mb.boxp(x - 0.25, y - 0.25, 0, x + 0.25, y + 0.25, ch, 'frame')
    # pump islands
    for x in (-7.0, 0.0, 7.0):
        mb.boxp(x - 0.9, cy - 3.8, 0, x + 0.9, cy + 3.8, 0.18, 'concrete')
        for y in (cy - 1.4, cy + 1.4):
            mb.boxp(x - 0.45, y - 0.32, 0.18, x + 0.45, y + 0.32, 1.95, 'sign')
            mb.boxp(x - 0.47, y - 0.34, 1.55, x + 0.47, y + 0.34, 1.95, 'accent')
            mb.boxp(x - 0.3, y - 0.36, 1.0, x + 0.3, y - 0.33, 1.45, 'black')
            mb.boxp(x - 0.3, y + 0.33, 1.0, x + 0.3, y + 0.36, 1.45, 'black')
            mb.tube([(x + 0.46, y, 1.4), (x + 0.7, y, 1.1), (x + 0.7, y, 0.5)], 0.025, 'black', n=5)
        mb.cyl((x, cy - 3.4, 0.18), 0.12, 0.9, 'accent', n=8)
        mb.cyl((x, cy + 3.4, 0.18), 0.12, 0.9, 'accent', n=8)
    text_mesh(mb, brand, (0, cy - cd / 2 - 0.02, ch + 0.35), (1, 0, 0), 0.7, 'sign', depth=0.06, font=FONT_DECO)
    # store
    sx0, sx1, sy0, sy1, sh = -9.0, 9.0, 6.0, 16.0, 4.4
    walls4(mb, sx0, sy0, sx1, sy1, sh + 0.8, 'plaster', {
        'front': [dict(rect=(1.0, 0.0, 7.2, 3.3), kind='shop', cols=3, depth=0.3), dict(rect=(7.8, 0.0, 10.2, 2.8), kind='door', cols=2, depth=0.3), dict(rect=(10.8, 0.0, 17.0, 3.3), kind='shop', cols=3, depth=0.3)],
        'back': [dict(rect=(3.0, 0, 4.2, 2.3), kind='shutter')],
    })
    roof_slab(mb, sx0, sy0, sx1, sy1, sh + 0.8, 'roof', par=0.9)
    P = lambda x, z, d=0.0: V((sx0 + x, sy0 + d * 1.0 - 0.0, z)) if False else V((sx0 + x, sy0 + d, z))
    P.n, P.u = V((0, -1, 0)), V((1, 0, 0))
    sign_board(mb, P, 3.0, 15.0, 3.7, 4.9, 'FOOD MART', out=0.18, board='accent', letters='sign')
    slab_out(mb, P, 0.0, 18.0, 3.45, 0.18, 1.2, 'accent')
    # price pylon sign at the roadside
    mb.boxp(cw / 2 + 1.5, cy - cd / 2 - 1.0, 0, cw / 2 + 2.0, cy - cd / 2 - 0.5, 6.5, 'frame')
    mb.boxp(cw / 2 + 0.6, cy - cd / 2 - 1.1, 4.0, cw / 2 + 2.9, cy - cd / 2 - 0.4, 7.4, 'accent')
    for k, t in enumerate(['3.49', '3.79', '4.19']):
        text_mesh(mb, t, (cw / 2 + 1.75, cy - cd / 2 - 1.12, 6.4 - k * 0.8), (1, 0, 0), 0.55, 'neon2' if k else 'neon', depth=0.04, font=FONT_DECO)
    text_mesh(mb, brand, (cw / 2 + 1.75, cy - cd / 2 - 1.12, 7.0), (1, 0, 0), 0.32, 'sign', depth=0.04, font=FONT_DECO)
    # forecourt slab
    mb.boxp(-cw / 2 - 2, cy - cd / 2 - 2, 0, cw / 2 + 2, sy1, 0.03, 'concrete')
    import detail as Dt
    Dt.gas_dress(mb, cw, cd, ch, cy, sx0, sy0)
    o = realise(name, mb, palette)
    cols = [(x, y, 0.6, 0.6, 0, ch) for x in (-7.0, 0.0, 7.0) for y in (cy - 2.6, cy + 2.6)]
    cols += [(x, cy, 1.9, 7.6, 0, 1.9) for x in (-7.0, 0.0, 7.0)]
    cols += [((sx0 + sx1) / 2, (sy0 + sy1) / 2, sx1 - sx0, sy1 - sy0, 0, sh + 1.7)]
    cols += [(cw / 2 + 1.75, cy - cd / 2 - 0.75, 0.6, 0.6, 0, 7.4)]
    return colliders(o, cols)


# --------------------------------------------------------------------------------- bungalow
def bungalow(name='house_a', W=12.0, D=10.0, palette=None, seed=15, garage=True):
    """a single-storey stucco house: hipped tile roof, a porch on posts, a garage door, windows with
    shutters and awnings, a low garden wall at the front"""
    rng = random.Random(seed)
    palette = palette or {}
    mb = MB()
    H = 3.3
    hx, hy = W / 2, D / 2
    fplan = [dict(rect=(1.0, 0.9, 2.8, 2.4), kind='win', cols=2, rows=2), dict(rect=(4.0, 0.0, 5.1, 2.3), kind='door', frame='wood', cols=1)]
    if garage:
        fplan.append(dict(rect=(W - 4.0, 0.0, W - 1.0, 2.5), kind='shutter', depth=0.12))
    else:
        fplan.append(dict(rect=(W - 4.0, 0.9, W - 1.0, 2.4), kind='win', cols=3, rows=2))
    pl = walls4(mb, -hx, -hy, hx, hy, H, 'plaster', {
        'front': fplan,
        'right': grid_plan(D, 1, 0.0, H, 4.2, 1.4, 1.4, 1.0, cols=2, rows=2),
        'left': grid_plan(D, 1, 0.0, H, 4.2, 1.4, 1.4, 1.0, cols=2, rows=2),
        'back': grid_plan(W, 1, 0.0, H, 3.6, 1.2, 1.3, 1.0, cols=2, rows=2) + [dict(rect=(W / 2 - 0.5, 0, W / 2 + 0.5, 2.2), kind='door', cols=1, frame='wood')],
    })
    # little awning over the front window, a porch over the door
    P = pl['front']
    slab_out(mb, P, 0.8, 3.0, 2.6, 0.08, 0.55, 'accent')
    mb.boxp(-hx + 3.4, -hy - 2.0, 2.75, -hx + 5.8, -hy, 2.95, 'trim', bottom=True)
    for x in (-hx + 3.6, -hx + 5.6):
        mb.boxp(x - 0.1, -hy - 1.9, 0, x + 0.1, -hy - 1.7, 2.75, 'trim')
    mb.boxp(-hx + 3.3, -hy - 2.1, 0, -hx + 5.9, -hy, 0.25, 'terrazzo')
    hip_roof(mb, -hx, -hy, hx, hy, H, min(W, D) * 0.25, over=0.6)
    # driveway + garden wall
    if garage:
        mb.boxp(hx - 4.2, -hy - 7.0, 0, hx - 0.8, -hy, 0.04, 'concrete')
    mb.boxp(-hx - 0.5, -hy - 6.8, 0, hx - 4.6, -hy - 6.5, 0.9, 'plaster2')
    mb.boxp(-hx - 0.5, -hy - 6.8, 0, -hx - 0.2, hy, 0.9, 'plaster2')
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, H + 2), ((-hx - 0.5 + hx - 4.6) / 2, -hy - 6.65, (hx - 4.6) - (-hx - 0.5), 0.3, 0, 0.9), (-hx - 0.35, (-hy - 6.8 + hy) / 2, 0.3, D + 6.8, 0, 0.9)])


# --------------------------------------------------------------------------------- motel
def motel(name='motel_a', W=34.0, D=10.0, palette=None, seed=17, sign='PELICAN MOTEL'):
    """two storeys of rooms facing the lot: doors + windows per room, an open walkway with a
    railing on the upper floor, an end stair, the office with a tall neon pole sign"""
    palette = palette or {}
    mb = MB()
    fh = 3.0
    H = fh * 2 + 0.3
    hx, hy = W / 2, D / 2
    rooms = int(W // 4.2)
    rw = W / rooms
    plan = []
    for f in range(2):
        zb = f * fh + (0.3 if f else 0.0)
        for k in range(rooms):
            x0 = k * rw
            plan.append(dict(rect=(x0 + 0.5, zb, x0 + 1.5, zb + 2.2), kind='door', cols=1, frame='accent'))
            plan.append(dict(rect=(x0 + 2.0, zb + 0.9, x0 + rw - 0.4, zb + 2.1), kind='win', cols=2, rows=1))
    P = facade(mb, V((-hx, -hy, 0)), V((1, 0, 0)), W, H, 'plaster', plan)
    # walkway slab + railing + posts
    slab_out(mb, P, -2.6, W, fh + 0.1, 0.22, 1.8, 'slab')
    railing(mb, [(-hx - 2.6, -hy - 1.7, fh + 0.32), (hx, -hy - 1.7, fh + 0.32)], 1.0, 'accent', post=0.15, r=0.02)
    for k in range(rooms + 1):
        x = -hx + k * rw
        mb.boxp(x - 0.12, -hy - 1.75, 0, x + 0.12, -hy - 1.55, fh + 0.1, 'plaster2')
    # roof overhang over the walkway
    mb.boxp(-hx - 2.8, -hy - 2.0, H, hx + 0.3, hy + 0.3, H + 0.35, 'accent', bottom=True)
    # end stair (diagonal run)
    steps = 12
    for s in range(steps):
        x = -hx - 2.4 + 0.0
        y = -hy + 0.2 + s * (D - 1.0) / steps * 0.0
        mb.boxp(-hx - 2.5, -hy - 1.5 + s * 0.0, s * fh / steps, -hx - 1.0, -hy - 1.5 + 0.3, (s + 1) * fh / steps, 'slab') if False else None
    # stair as a sloped run along the side wall
    for s in range(steps):
        y0 = hy - 0.5 - (s + 1) * (D - 1.0) / steps
        mb.boxp(-hx - 1.4, y0, s * (fh + 0.1) / steps, -hx - 0.1, y0 + (D - 1.0) / steps, (s + 1) * (fh + 0.1) / steps, 'slab')
    facade(mb, V((hx, -hy, 0)), V((0, 1, 0)), D, H, 'plaster', [dict(rect=(3.0, 0.9, 6.0, 2.2), kind='win', cols=3)])
    facade(mb, V((-hx, hy, 0)), V((0, -1, 0)), D, H, 'plaster', [])
    facade(mb, V((hx, hy, 0)), V((-1, 0, 0)), W, H, 'plaster2', grid_plan(W, 2, 0.0, fh, rw, 0.8, 0.6, 1.6, cols=1))
    mb.poly([V((-hx, -hy, H)), V((hx, -hy, H)), V((hx, hy, H)), V((-hx, hy, H))], 'roof')
    # office block at the right end
    ox0, oy0 = hx + 0.5, -hy - 1.5
    walls4(mb, ox0, oy0, ox0 + 7.0, oy0 + 7.0, 3.8, 'plaster', {'front': [dict(rect=(0.6, 0.0, 4.4, 3.0), kind='shop', cols=3), dict(rect=(4.8, 0.0, 6.4, 2.5), kind='door', cols=1)]})
    roof_slab(mb, ox0, oy0, ox0 + 7.0, oy0 + 7.0, 3.8, 'roof', par=0.6)
    Po = lambda x, z, d=0.0: V((ox0 + x, oy0 + d, z))
    Po.n, Po.u = V((0, -1, 0)), V((1, 0, 0))
    sign_board(mb, Po, 0.3, 6.7, 3.0, 3.6, 'OFFICE', out=0.1, board='black', letters='neon2')
    import detail as Dt
    Dt.motel_dress(mb, P, rooms, rw, fh, hx, hy)
    # pole sign
    px, py = ox0 + 9.5, oy0 - 3.0
    mb.boxp(px - 0.2, py - 0.2, 0, px + 0.2, py + 0.2, 7.5, 'frame')
    mb.boxp(px - 3.4, py - 0.3, 7.5, px + 3.4, py + 0.3, 10.3, 'accent')
    words = sign.split()
    text_mesh(mb, words[0], (px, py - 0.32, 9.0), (1, 0, 0), 1.0, 'neon', depth=0.06, font=FONT_DECO)
    text_mesh(mb, ' '.join(words[1:]), (px, py - 0.32, 7.9), (1, 0, 0), 0.7, 'neon2', depth=0.06, font=FONT_DECO)
    mb.boxp(px - 2.0, py - 0.25, 5.8, px + 2.0, py + 0.25, 7.0, 'sign')
    text_mesh(mb, 'VACANCY', (px, py - 0.27, 6.15), (1, 0, 0), 0.6, 'neon', depth=0.04, font=FONT_DECO)
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, H), (ox0 + 3.5, oy0 + 3.5, 7, 7, 0, 4.4), (px, py, 0.4, 0.4, 0, 10.3), (-hx - 0.75, 0, 1.5, D, 0, 3.2)])


# --------------------------------------------------------------------------------- warehouse
def warehouse(name='ware_a', W=36.0, D=24.0, palette=None, seed=19, sign='HARBOR COLD STORAGE'):
    """a corrugated steel shed on a concrete base: roll-up doors at a loading dock, a low-pitched
    roof, clerestory strip windows, downpipes, a painted name"""
    palette = palette or {}
    mb = MB()
    H = 9.0
    hx, hy = W / 2, D / 2
    base = 1.4
    doors = 4
    plan = [dict(rect=(3 + k * (W - 6) / doors, 1.2, 3 + k * (W - 6) / doors + 4.2, 5.6), kind='shutter', depth=0.15) for k in range(doors)]
    plan += [dict(rect=(1.0 + k * 3.0, H - 1.6, 1.0 + k * 3.0 + 2.2, H - 0.7), kind='win', cols=2, sill=None) for k in range(int((W - 2) // 3.0))]
    P = facade(mb, V((-hx, -hy, 0)), V((1, 0, 0)), W, H, 'corrugated', plan, reveal='metal', depth=0.1)
    # concrete base course and loading dock with bumpers
    mb.boxp(-hx - 0.05, -hy - 0.05, 0, hx + 0.05, -hy + 0.02, base, 'concrete')
    mb.boxp(-hx + 1, -hy - 3.0, 0, hx - 1, -hy, 1.2, 'concrete')
    for k in range(doors):
        x = -hx + 3 + k * (W - 6) / doors
        for dx in (0.3, 3.9):
            mb.boxp(x + dx - 0.15, -hy - 3.15, 0.5, x + dx + 0.15, -hy - 3.0, 1.1, 'black')
    for side, p0, u, L in (('right', V((hx, -hy, 0)), V((0, 1, 0)), D), ('left', V((-hx, hy, 0)), V((0, -1, 0)), D)):
        facade(mb, p0, u, L, H, 'corrugated', [dict(rect=(2.0, 0, 3.2, 2.4), kind='door', cols=1, frame='metal')], reveal='metal')
        # gable triangle
        a, b2 = p0 + V((0, 0, H)), p0 + u * L + V((0, 0, H))
        mb.poly([a, b2, (a + b2) / 2 + V((0, 0, 2.2))], 'corrugated') if (b2 - a).cross(V((0, 0, 1))).dot(u.cross(UP)) > 0 else mb.poly([b2, a, (a + b2) / 2 + V((0, 0, 2.2))], 'corrugated')
    facade(mb, V((hx, hy, 0)), V((-1, 0, 0)), W, H, 'corrugated', [], reveal='metal')
    # roof (two shallow slopes, ridge along x)
    r0, r1 = V((-hx - 0.4, -hy - 0.4, H)), V((hx + 0.4, -hy - 0.4, H))
    r2, r3 = V((hx + 0.4, 0, H + 2.2)), V((-hx - 0.4, 0, H + 2.2))
    mb.quad(r0, r1, r2, r3, 'corrugated', nrm=V((0, -1, 4)))
    mb.quad(V((-hx - 0.4, hy + 0.4, H)), V((hx + 0.4, hy + 0.4, H)), r2, r3, 'corrugated', nrm=V((0, 1, 4)))
    mb.quad(r0, r1, V((hx + 0.4, hy + 0.4, H)), V((-hx - 0.4, hy + 0.4, H)), 'metal', nrm=-UP)
    # downpipes + gutters
    for x in (-hx + 0.3, hx - 0.3):
        mb.tube([(x, -hy - 0.25, H), (x, -hy - 0.25, 0.2)], 0.07, 'metal', n=6)
    mb.tube([(-hx - 0.4, -hy - 0.45, H - 0.05), (hx + 0.4, -hy - 0.45, H - 0.05)], 0.1, 'metal', n=6)
    text_mesh(mb, sign, P(W / 2, 6.3, -0.04), (1, 0, 0), 1.1, 'sign', depth=0.03, font=FONT_DECO)
    import detail as Dt
    Dt.warehouse_dress(mb, P, W, D, H, doors, hx, hy)
    Dt.lock(mb, -18.4, -15.15, 18.4, 12.4)
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, H + 2), (0, -hy - 1.5, W - 2, 3.0, 0, 1.2)])


# --------------------------------------------------------------------------------- parking garage
def parking_garage(name='garage_a', W=40.0, D=30.0, levels=5, palette=None, seed=21):
    """open-deck parking: floor slabs with deep edge beams, columns, cable railings, a ramp
    stripe and an exit sign, a stair/elevator core with a glass shaft"""
    palette = palette or {}
    mb = MB()
    fh = 3.1
    hx, hy = W / 2, D / 2
    for l in range(levels + 1):
        z = l * fh
        if l > 0:
            mb.boxp(-hx, -hy, z - 0.3, hx, hy, z, 'slab', bottom=True)
        # edge beams (spandrels)
        if l > 0:
            for (a, b2, c, d) in [(-hx - 0.05, -hy - 0.05, hx + 0.05, -hy + 0.25), (-hx - 0.05, hy - 0.25, hx + 0.05, hy + 0.05), (-hx - 0.05, -hy, -hx + 0.25, hy), (hx - 0.25, -hy, hx + 0.05, hy)]:
                mb.boxp(a, b2, z, c, d, z + 1.0, 'concrete')
            # a stripe of the level colour
            mb.boxp(-hx - 0.07, -hy - 0.07, z + 0.75, hx + 0.07, -hy - 0.04, z + 0.9, 'accent', top=False)
    for x in [(-hx + 0.4) + k * (W - 0.8) / 5 for k in range(6)]:
        for y in [(-hy + 0.4) + k * (D - 0.8) / 3 for k in range(4)]:
            mb.boxp(x - 0.35, y - 0.35, 0, x + 0.35, y + 0.35, levels * fh, 'concrete')
    # core: stair tower with a glass lift shaft
    cx0, cy0 = hx - 6.0, -hy - 4.0
    walls4(mb, cx0, cy0, cx0 + 6.0, cy0 + 4.0, levels * fh + 3.0, 'concrete', {'front': [dict(rect=(0.6, 0.0, 2.6, levels * fh + 2.0), kind='win', cols=1, rows=levels + 1, sill=None)]})
    roof_slab(mb, cx0, cy0, cx0 + 6.0, cy0 + 4.0, levels * fh + 3.0, 'roof', par=0.5, pmat='concrete')
    P = lambda x, z, d=0.0: V((-hx + x, -hy - 0.06 + d, z))
    P.n, P.u = V((0, -1, 0)), V((1, 0, 0))
    sign_board(mb, P, 2.0, 12.0, fh + 1.2, fh + 2.6, 'PUBLIC PARKING', out=0.1, board='accent', letters='sign')
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, levels * fh + 1), (cx0 + 3, cy0 + 2, 6, 4, 0, levels * fh + 3)])



# --------------------------------------------------------------------------------- airport
lib.MAT_SPECS['jetwin2'] = (None, 1, (0.02, 0.025, 0.03), 0.08, 0.0)

def _curtain(mb, p0, u, L, z0, H, fh=4.5, bay=2.2, out_mull=0.18):
    """a glazed curtain wall from p0 along u: spandrel bands at each floor, mullions, transoms"""
    n = V((u.y, -u.x, 0))
    P = lambda x, zz, d=0.0: p0 + u * x + UP * zz - n * d
    P.n, P.u = n, u
    floors = max(1, int(round(H / fh)))
    fh = H / floors
    bays = max(2, int(L // bay))
    for f in range(floors):
        zb = z0 + f * fh
        mb.quad(P(0, zb), P(L, zb), P(L, zb + 0.7), P(0, zb + 0.7), 'spandrel', uvs=[(0, 0), (bays, 0), (bays, 0.3), (0, 0.3)], nrm=n)
        mb.quad(P(0, zb + 0.7, 0.06), P(L, zb + 0.7, 0.06), P(L, zb + fh, 0.06), P(0, zb + fh, 0.06), 'glass', uvs=[(0, 0), (bays, 0), (bays, 1), (0, 1)], nrm=n)
        mb.quad(P(0, zb + 0.7), P(L, zb + 0.7), P(L, zb + 0.7, 0.06), P(0, zb + 0.7, 0.06), 'metal', nrm=UP)
    if not lib.LOD:
        for k in range(bays + 1):
            fin_out(mb, P, k * L / bays, z0, z0 + H, out_mull if k % 5 else out_mull * 2.2, 0.08, 'frame')
        for f in range(floors + 1):
            slab_out(mb, P, 0, L, z0 + f * fh - 0.04, 0.08, 0.08, 'frame')
    return P


def terminal(name='terminal_a', W=160.0, D=44.0, palette=None):
    """Coral Bay International: a long glass terminal under a white wave roof that oversails a
    curbside canopy, the name on the fascia, three jet bridges reaching out to the stands"""
    palette = palette or {}
    mb = MB()
    hx, hy = W / 2, D / 2
    H = 15.0
    # glass all round on a stone plinth
    mb.boxp(-hx - 0.3, -hy - 0.3, 0, hx + 0.3, hy + 0.3, 0.6, 'cladding')
    _curtain(mb, V((-hx, -hy, 0)), V((1, 0, 0)), W, 0.6, H - 0.6)
    _curtain(mb, V((hx, hy, 0)), V((-1, 0, 0)), W, 0.6, H - 0.6)
    _curtain(mb, V((hx, -hy, 0)), V((0, 1, 0)), D, 0.6, H - 0.6)
    _curtain(mb, V((-hx, hy, 0)), V((0, -1, 0)), D, 0.6, H - 0.6)
    # entrance portals at the curb
    for x in (-50, 0, 50):
        mb.boxp(x - 7, -hy - 0.5, 0, x + 7, -hy, 4.2, 'darkframe')
        mb.quad(V((x - 6.5, -hy - 0.52, 0.0)), V((x + 6.5, -hy - 0.52, 0.0)), V((x + 6.5, -hy - 0.52, 3.8)), V((x - 6.5, -hy - 0.52, 3.8)), 'glass', nrm=V((0, -1, 0)), uvs=[(0, 0), (6, 0), (6, 1), (0, 1)])
    # the wave roof: a slab that swells across its depth, oversailing both long sides
    ov_f, ov_b = 14.0, 6.0
    ny = 14
    ys = [-hy - ov_f + (D + ov_f + ov_b) * k / ny for k in range(ny + 1)]
    zr = lambda y: H + 0.8 + 2.6 * math.sin(math.pi * (y - ys[0]) / (ys[-1] - ys[0]))
    for k in range(ny):
        y0, y1 = ys[k], ys[k + 1]
        mb.quad(V((-hx - 4, y0, zr(y0))), V((hx + 4, y0, zr(y0))), V((hx + 4, y1, zr(y1))), V((-hx - 4, y1, zr(y1))), 'roof', nrm=UP)
        mb.quad(V((-hx - 4, y0, zr(y0) - 0.6)), V((hx + 4, y0, zr(y0) - 0.6)), V((hx + 4, y1, zr(y1) - 0.6)), V((-hx - 4, y1, zr(y1) - 0.6)), 'trim', nrm=-UP)
        for sx in (-1, 1):
            x = sx * (hx + 4)
            mb.quad(V((x, y0, zr(y0) - 0.6)), V((x, y1, zr(y1) - 0.6)), V((x, y1, zr(y1))), V((x, y0, zr(y0))), 'trim', nrm=V((sx, 0, 0)))
    # fascia along the front edge with the name, and the back edge
    for y, nn in ((ys[0], -1), (ys[-1], 1)):
        mb.quad(V((-hx - 4, y, zr(y) - 3.0)), V((hx + 4, y, zr(y) - 3.0)), V((hx + 4, y, zr(y))), V((-hx - 4, y, zr(y))), 'trim', nrm=V((0, nn, 0)))
    yf = ys[0] - 0.05
    text_mesh(mb, 'CORAL BAY INTERNATIONAL', V((0, yf, zr(ys[0]) - 2.55)), V((1, 0, 0)), 2.1, 'neon2', depth=0.12)
    # canopy columns at the curb (tapered, tree-like heads)
    for x in range(-int(hx), int(hx) + 1, 20):
        mb.cyl((x, -hy - ov_f + 2.0, 0), 0.35, zr(-hy - ov_f + 2.0) - 0.6, 'trim', n=10, r2=0.22)
    # rooftop plant + skylight strip
    mb.boxp(-30, -4, zr(0) - 0.2, 30, 4, zr(0) + 1.6, 'metal')
    # jet bridges: telescoping tunnels on wheeled legs, out from the airside wall (+Y)
    for x in (-80, 0, 80):
        y0, y1 = hy, hy + 24.0
        zb = 4.2
        mb.boxp(x - 1.6, y0, zb, x + 1.6, y1, zb + 3.0, 'metal', bottom=True)
        mb.boxp(x - 1.62, y0, zb + 1.5, x + 1.62, y1 - 1, zb + 2.3, 'jetwin2')
        mb.boxp(x - 2.2, y1 - 1, zb - 0.2, x + 2.2, y1 + 2.0, zb + 3.4, 'darkframe', bottom=True)
        for sx in (-1, 1):
            mb.boxp(x + sx * 1.2 - 0.2, y1 - 5, 0.6, x + sx * 1.2 + 0.2, y1 - 4.6, zb, 'darkframe')
            mb.cyl((x + sx * 1.2, y1 - 4.8, 0), 0.45, 0.6, 'black', n=10)
        mb.boxp(x - 0.5, y0 + 8, 0, x + 0.5, y0 + 9, zb, 'cladding')
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, W, D, 0, H + 3)])


def control_tower(name='ctower_a', palette=None):
    """the control tower: a fluted concrete shaft, a flared glass cab with slanted panes, a radar
    dome and mast; a two-storey base block"""
    palette = palette or {}
    mb = MB()
    # base block (the tower stands at its east end)
    bw, bd = 26.0, 16.0
    walls4(mb, -bw / 2, -bd / 2, bw / 2, bd / 2, 8.0, 'cladding', {
        'front': grid_plan(bw, 2, 0.0, 4.0, 3.0, 2.2, 1.6, 1.1, cols=2),
        'back': grid_plan(bw, 2, 0.0, 4.0, 3.0, 2.2, 1.6, 1.1, cols=2),
        'right': grid_plan(bd, 2, 0.0, 4.0, 3.0, 2.2, 1.6, 1.1, cols=2),
        'left': grid_plan(bd, 2, 0.0, 4.0, 3.0, 2.2, 1.6, 1.1, cols=2),
    })
    roof_slab(mb, -bw / 2, -bd / 2, bw / 2, bd / 2, 8.0, 'roof', par=0.8, pmat='cladding')
    tx = bw / 2 - 5.0
    n = 16
    mb.cyl((tx, 0, 8.0), 3.4, 32.0, 'concrete', n=n, top=False, r2=2.8)
    # a slot window running up the shaft
    for k in range(10):
        z = 10 + k * 3
        mb.quad(V((tx - 0.4, -3.3 + 0.02 * k, z)), V((tx + 0.4, -3.3 + 0.02 * k, z)), V((tx + 0.4, -3.3 + 0.02 * k, z + 2.0)), V((tx - 0.4, -3.3 + 0.02 * k, z + 2.0)), 'jetwin2', nrm=V((0, -1, 0)))
    # the cab: an outward-leaning glass drum
    zc0, zc1 = 41.5, 46.0
    mb.cyl((tx, 0, 40.0), 2.8, 1.5, 'concrete', n=n, top=False, r2=4.4)
    mb.cyl((tx, 0, zc0 - 0.3), 4.4, 0.3, 'trim', n=n, top=False, r2=4.4)
    mb.cyl((tx, 0, zc0), 4.4, zc1 - zc0, 'glass', n=n, top=False, r2=5.4)
    for k in range(n):
        a = 2 * math.pi * k / n
        mb.tube([(tx + 4.42 * math.cos(a), 4.42 * math.sin(a), zc0), (tx + 5.42 * math.cos(a), 5.42 * math.sin(a), zc1)], 0.06, 'darkframe', n=4, caps=False)
    mb.cyl((tx, 0, zc1), 5.8, 0.6, 'trim', n=n, r2=5.8)
    mb.cyl((tx, 0, zc1 + 0.6), 3.2, 1.6, 'cladding', n=n)
    mb.cyl((tx, 0, zc1 + 2.2), 0.12, 6.0, 'metal', n=6)
    mb.cyl((tx + 1.6, 1.2, zc1 + 2.2), 0.9, 1.4, 'sign', n=12)
    mb.cyl((tx, 0, zc1 + 8.2), 0.25, 0.4, 'neon', n=8)
    o = realise(name, mb, palette)
    return colliders(o, [(0, 0, bw, bd, 0, 9), (tx, 0, 7.2, 7.2, 0, 48)])

BUILDERS = {
    'deco_a': lambda: deco_hotel('deco_a', 24, 16, 4, 3.2, 'SEAGLASS', {'accent': (0.32, 0.74, 0.72)}, 1),
    'deco_b': lambda: deco_hotel('deco_b', 20, 14, 3, 2.6, 'MOONRAY', {'accent': (0.95, 0.55, 0.45)}, 2, pylon=True),
    'deco_c': lambda: deco_hotel('deco_c', 18, 15, 5, 2.8, 'TIDEWATER', {'accent': (0.98, 0.78, 0.35)}, 3),
    'med_a': lambda: med_hotel('med_a', 22, 14, 3, 'Casa Luna', {'plaster': (0.97, 0.9, 0.78)}),
    'mimo_a': lambda: mimo_apts('mimo_a', 28, 12, 4, {'accent': (0.55, 0.8, 0.85)}, sign='The Bayview'),
    'tower_a': lambda: glass_tower('tower_a', 26, 26, 32, {'glass': (0.04, 0.08, 0.1)}, 7),
    'tower_b': lambda: glass_tower('tower_b', 30, 20, 22, {'glass': (0.05, 0.07, 0.06)}, 8, setbacks=((0.7, 0.75),), fins=False),
    'tower_c': lambda: glass_tower('tower_c', 22, 22, 42, {'glass': (0.03, 0.05, 0.09)}, 9, setbacks=((0.5, 0.85), (0.8, 0.65), (0.92, 0.45)), podium=1),
    'condo_a': lambda: condo_tower('condo_a', 15, 26, {}, sign='AZURA'),
    'shops_a': lambda: shop_strip('shops_a', 4, 7.5, 14, {'accent': (0.2, 0.55, 0.6)}, 11),
    'shops_b': lambda: shop_strip('shops_b', 3, 8.0, 14, {'accent': (0.85, 0.4, 0.35), 'plaster': (0.98, 0.92, 0.75)}, 12, two_storey=True),
    'gas_a': lambda: gas_station('gas_a', {'accent': (0.9, 0.25, 0.2)}),
    'house_a': lambda: bungalow('house_a', 12, 10, {'plaster': (0.98, 0.93, 0.8), 'accent': (0.3, 0.6, 0.55)}, 15, True),
    'house_b': lambda: bungalow('house_b', 11, 9, {'plaster': (0.85, 0.93, 0.9), 'accent': (0.85, 0.5, 0.4)}, 16, False),
    'motel_a': lambda: motel('motel_a', 34, 10, {'accent': (0.2, 0.65, 0.75), 'plaster': (0.98, 0.95, 0.88)}),
    'ware_a': lambda: warehouse('ware_a', 36, 24, {}),
    'garage_a': lambda: parking_garage('garage_a', 40, 30, 5, {'accent': (0.95, 0.75, 0.2)}),
    'tower_d': lambda: glass_tower('tower_d', 26, 26, 36, {'glass': (0.1, 0.07, 0.045)}, 12, setbacks=((0.55, 0.82),), fins=True, crown=False),
    'tower_e': lambda: glass_tower('tower_e', 22, 22, 50, {'glass': (0.03, 0.09, 0.075)}, 13, setbacks=((0.7, 0.75), (0.9, 0.5)), podium=1),
    'tower_f': lambda: glass_tower('tower_f', 30, 20, 30, {'glass': (0.12, 0.085, 0.04)}, 14, setbacks=((0.8, 0.8),), fins=False),
    'terminal_a': lambda: terminal('terminal_a'),
    'ctower_a': lambda: control_tower('ctower_a'),
}

# the detailed houses (and their siblings) live in detail.py
import detail  # noqa: E402
BUILDERS.update(detail.HOUSES)


def stats(objs):
    for o in objs:
        me = o.data
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        print(f'STATS {o.name}: {tris} tris, {len(me.materials)} mats')


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = [a for a in argv if not a.startswith('--')] or list(BUILDERS)
    lib.reset()
    objs = []
    for nme in names:
        o = BUILDERS[nme]()
        objs.append(o)
    stats(objs)
    if '--ao' in argv:
        lib.bake_ao(objs, 'b', res=1024, samples=64)
    if '--preview' in argv:
        out = os.path.join(lib.SRC, 'renders')
        o = objs[0]
        lib.preview(os.path.join(out, f'{o.name}_front.png'), (0, 0, 7), 42, yaw=0.45, pitch=0.12, lens=32)
        lib.preview(os.path.join(out, f'{o.name}_street.png'), (0, -8, 5), 22, yaw=-0.7, pitch=0.02, lens=24)
    if '--export' in argv:
        lib.export_glb(os.path.join(lib.SRC, 'out', 'test_buildings.glb'), objs)
    if '--blend' in argv:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(lib.SRC, 'blender_out.blend'))
