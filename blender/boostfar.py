# Boostball's two far-off worlds, run by boostmaps.py (which this shares everything with):
#   orbit   Starhaven, a white station high over a ringed giant: a jump gate, a turning habitat, solar wings
#   reef    Coral Deep, a drowned temple city on the sea floor, the arena dry under a ribbed dome
# Both keep clear of the pitch's walls and of the ground behind the goals (|y| 51-60.5), like the others.
# Two surfaces of their own: `weed` (sways; alpha = how far up it is, 0 root .. 1 tip) and `win` as before.
# Pieces the game moves itself: whale, fish, jelly, ship, halo, jump (see src/boost/render/places.ts).
from mathutils import noise as NZ


def L_(c, a):
    return (c[0], c[1], c[2], a)


TB, TO = (0.12, 0.45, 1.0), (1.0, 0.42, 0.06)


def loft(g, secs, m, col, closed=True, cap=True, smooth=True, uvm=False):
    """rings of points joined up; each ring runs anticlockwise seen from the far end"""
    n = len(secs[0])
    cs = [sum((Vector(p) for p in s), Vector()) / n for s in secs]
    for i in range(len(secs) - 1):
        for k in range(n if closed else n - 1):
            q = (k + 1) % n
            P = [Vector(secs[i][k]), Vector(secs[i][q]), Vector(secs[i + 1][q]), Vector(secs[i + 1][k])]
            f = (P[1] - P[0]).cross(P[3] - P[0]) + (P[2] - P[1]).cross(P[3] - P[2])
            mid = sum(P, Vector()) / 4
            out = mid - (cs[i] + cs[i + 1]) / 2
            c = col(i, k) if callable(col) else col
            nr = [(P[0] - cs[i]).normalized()[:], (P[1] - cs[i]).normalized()[:], (P[2] - cs[i + 1]).normalized()[:], (P[3] - cs[i + 1]).normalized()[:]] if smooth else None
            uv = [(k / n, i), ((k + 1) / n, i), ((k + 1) / n, i + 1), (k / n, i + 1)]
            if f.dot(out) < 0:
                P, uv = P[::-1], uv[::-1]
                nr = nr[::-1] if nr else None
            g.poly([p[:] for p in P], m, c, uv, False, nr)
    if cap:
        for s, w in ((secs[0], cs[0] - cs[1]), (secs[-1], cs[-1] - cs[-2])):
            P = [Vector(p) for p in s]
            if (P[1] - P[0]).cross(P[2] - P[1]).dot(w) < 0:
                P = P[::-1]
            c = col(0 if s is secs[0] else len(secs) - 2, 0) if callable(col) else col
            g.poly([p[:] for p in P], m, c)


def oval(c, a, b, u, v, n, ph=0.0):
    c, u, v = Vector(c), Vector(u), Vector(v)
    return [(c + u * math.cos(ph + k / n * TAU) * a + v * math.sin(ph + k / n * TAU) * b)[:] for k in range(n)]


def slab(g, pts, d, m, col, back=True):
    """a flat outline (points in the x-z plane, anticlockwise seen from -y) with thickness d along y"""
    A = [(x, -d / 2, z) for x, z in pts]
    B = [(x, d / 2, z) for x, z in pts]
    g.poly(A, m, col)
    if back:
        g.poly(B[::-1], m, col)
    for k in range(len(pts)):
        q = (k + 1) % len(pts)
        g.poly([A[q], A[k], B[k], B[q]], m, col)


def hoop(g, path, r, n, m, col):
    g.tube(list(path) + [path[0], path[1]][:1], r, n, m, col)


def ico(sub):
    """a ball of triangles: (points, faces)"""
    t = (1 + 5 ** 0.5) / 2
    V = [Vector(p).normalized() for p in ((-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1))]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        mid, G2 = {}, []

        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                V.append(((V[a] + V[b]) / 2).normalized())
                mid[k] = len(V) - 1
            return mid[k]
        for a, b, c in F:
            x, y, z = m(a, b), m(b, c), m(c, a)
            G2 += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        F = G2
    return V, F


def rock(g, c, size, seed, sub, lo, hi, rough=0.5, flat=None, top=None, soft=0.0):
    """a boulder: lumps and planes; coloured lo in its hollows, hi on its high places, `top` on what faces up"""
    V, F = ico(max(0, sub - (1 if LOW else 0)))
    off = Vector((seed * 13.7, seed * 5.1, seed * 9.3))
    P = []
    for v in V:
        q = 1 + rough * (NZ.noise(v * 1.3 + off) + 0.5 * NZ.noise(v * 2.9 + off) + 0.25 * NZ.noise(v * 6.1 + off))
        p = Vector((v.x * size[0], v.y * size[1], v.z * size[2])) * q
        if flat is not None:
            p.z = max(p.z, flat)
        P.append((p, q))
    N = [Vector() for _ in P]
    for a, b, d in F:
        n = (P[b][0] - P[a][0]).cross(P[d][0] - P[a][0])
        for k in (a, b, d):
            N[k] += n
    c = Vector(c)
    for a, b, d in F:
        n = (P[b][0] - P[a][0]).cross(P[d][0] - P[a][0]).normalized()
        if flat is not None and max(P[a][0].z, P[b][0].z, P[d][0].z) <= flat + 1e-4:
            continue
        cols = []
        for k in (a, b, d):
            t = min(1, max(0, (P[k][1] - 1 + rough * 0.55) / (rough * 1.1)))
            col = [lo[i] + (hi[i] - lo[i]) * t for i in range(3)]
            if top:
                u = min(1, max(0, (N[k].normalized().z - 0.45) * 2.6))
                col = [col[i] + (top[i] - col[i]) * u for i in range(3)]
            cols.append((*col, lo[3]))
        nr = [(n * (1 - soft) + N[k].normalized() * soft).normalized()[:] for k in (a, b, d)] if soft else [n[:]] * 3
        g.poly([(P[k][0] + c)[:] for k in (a, b, d)], 'solid', cols, None, False, nr)
    return [(P[k][0] + c, N[k].normalized()) for k in range(len(P))]


# ------------------------------------------------------------------ what both arenas have round the ground
def dome(frame, joint, light, H=60.0, o=23.0, top=74.0):
    """ribs from the edge of the deck up over the ground to a ring, hoops between them, a parapet at the foot"""
    g = G()
    B = ring(o, 19.0)
    n = 6 if LOW else 11
    at = lambda x, y, t: (x * math.cos(t) ** 0.72, y * math.cos(t) ** 0.72, 1.0 + H * math.sin(t))
    T = math.radians(top)
    for x, y, a in B:
        P = [at(x, y, T * k / n) for k in range(n + 1)]
        g.tube(P, [0.62 - 0.26 * k / n for k in range(n + 1)], 6, col=frame)
        inn = [(p[0] * 0.988, p[1] * 0.988, p[2] - 0.35) for p in P]
        g.tube(inn, 0.09, 3, 'glow', L_(light, 0.55))
        c, s = math.cos(a), math.sin(a)
        g.box(x, y, -0.1, 2.0, 1.5, 2.6, col=joint, rot=a)
        g.box(x - c * 0.78, y - s * 0.78, 0.7, 0.06, 0.8, 1.1, 'glow', L_(light, 0.7), rot=a)
    for t, r in ((0.2, 0.2), (0.45, 0.24), (0.72, 0.22), (1.0, 0.36)):
        P = [at(x, y, T * t) for x, y, a in B]
        g.tube(P + P[:1], r, 5, col=joint if t < 1 else frame)
        if t == 1.0:
            g.tube([(p[0] * 0.97, p[1] * 0.97, p[2] - 0.4) for p in P + P[:1]], 0.16, 4, 'glow', L_(light, 0.8))
    V = octa(o)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        L = (b - a).length
        m, r = (a + b) / 2, math.atan2(b.y - a.y, b.x - a.x)
        g.box(m.x, m.y, 0, L, 0.6, 1.0, col=joint, rot=r)
        q = Vector((math.cos(r + math.pi / 2), math.sin(r + math.pi / 2))) * 0.32
        g.box(m.x + q.x, m.y + q.y, 0.72, L, 0.05, 0.12, 'glow', L_(TB if m.y < -1 else TO if m.y > 1 else light, 0.6), rot=r)
    mesh('dome', g)
    put('dome')


def terraces(frame):
    """the crowds: long stands down the sides, one across each corner, small ones either side of the goals"""
    bleacher('stand', 26.0, 8, frame=frame)
    bleacher('stand_c', 12.0, 8, frame=frame)
    bleacher('stand_s', 11.0, 5, frame=frame)
    for sx in (-1, 1):
        for y in (-18.5, 18.5):
            stand('stand', sx * 45.6, y, -math.pi / 2 * sx, 26.0, 8)
        for sy in (-1, 1):
            stand('stand_c', sx * (35.2 + 4.6 * 0.7071), sy * (45.44 + 4.6 * 0.7071), math.atan2(sy, sx) - math.pi / 2, 12.0, 8)
            stand('stand_s', sx * 20.4, sy * 55.6, 0 if sy > 0 else math.pi, 11.0, 5)


def netpoles(col, cap, light=None):
    """what holds the net over the pitch: tall blades standing round the wall, bending in over the top"""
    for nm, tc in (('pole_b', TB), ('pole_o', TO)):
        g = G()
        P = [(0, 0, 0), (0, 0.35, 7), (0, 0.45, 14), (0, 0, 20.4), (0, -1.3, 23.2), (0, -4.0, 24.8)]
        W = [0.42, 0.36, 0.3, 0.24, 0.17, 0.07]
        loft(g, [[(-w * 0.45, y - w, z), (w * 0.45, y - w, z), (w * 0.45, y + w, z), (-w * 0.45, y + w, z)] for (x, y, z), w in zip(P, W)], 'solid', col, smooth=False)
        g.tube([(x, y - w - 0.03, z) for (x, y, z), w in list(zip(P, W))[:5]], 0.05, 3, 'glow', L_(light or tc, 0.65))
        g.box(0, 0, 0, 1.0, 1.5, 0.7, col=cap)
        mesh(nm, g)
    for x, y, a in ring(0.95, 11.5):
        if abs(x) < 12.5 and abs(y) > 50:
            continue
        put('pole_b' if y < 0 else 'pole_o', x, y, 0, a - math.pi / 2)


def lamps(g, z, y=-0.4, n=6, rows=2, w=1.25):
    for r in range(rows):
        for k in range(n):
            x, zz = (k - (n - 1) / 2) * w, z + r * w
            q = [(x + math.cos(j / 8 * TAU) * w * 0.42, y, zz + math.sin(j / 8 * TAU) * w * 0.42) for j in range(8)]
            g.poly(q, 'lamp', (1, 1, 1, 1), [(0.5 + math.cos(j / 8 * TAU) * 0.5, 0.5 + math.sin(j / 8 * TAU) * 0.5) for j in range(8)])


# ================================================================== Starhaven
def orbit():
    people()
    W1, W2, GR, INK = lin(0xe8ecf1, 0.6), lin(0xaeb8c4, 0.5), lin(0x3a424d, 0.5), lin(0x12151b, 0.6)
    CY, GOLD = (0.25, 0.8, 1.0), lin(0xc9973f, 0.8)
    dome(W1, W2, CY)
    terraces(lin(0xc3cad3, 0.6))
    netpoles(W1, GR)

    # the scoreboards: two white fins sweeping up from the deck, a halo of the team's light over them
    for nm, tc in (('gate_b', TB), ('gate_o', TO)):
        g = G()
        for s in (-1, 1):
            S = [(17.5, 0.0, 2.6, 3.0), (15.2, 6.0, 1.9, 2.4), (12.4, 12.0, 1.5, 2.0), (10.9, 17.5, 1.2, 1.7), (11.4, 22.5, 0.7, 1.2), (13.4, 27.0, 0.16, 0.5)]
            loft(g, [[(s * x - w / 2, -d / 2, z), (s * x + w / 2, -d / 2, z), (s * x + w / 2, d / 2, z), (s * x - w / 2, d / 2, z)] for x, z, w, d in S], 'solid', W1, smooth=False)
            g.tube([(s * (x - w / 2 - 0.05), -d / 2 - 0.05, z) for x, z, w, d in S], 0.13, 4, 'glow', L_(tc, 0.9))
        g.box(0, 0.2, 6.9, 22, 1.2, 0.8, col=W2, bottom=True)
        g.box(0, 0.2, 15.6, 22, 1.2, 0.9, col=W2, bottom=True)
        g.box(0, -0.42, 15.95, 21, 0.06, 0.2, 'glow', L_(tc, 0.8))
        g.box(0, 0.25, 7.6, 17.8, 0.6, 8.0, col=INK, bottom=True)
        g.poly([(-8.5, -0.08, 7.95), (8.5, -0.08, 7.95), (8.5, -0.08, 15.25), (-8.5, -0.08, 15.25)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        n = 20 if LOW else 36
        g.tube([(math.cos(k / n * TAU) * 5.2, 0, 22.6 + math.sin(k / n * TAU) * 5.2) for k in range(n + 1)], 0.42, 6, col=W1)
        g.tube([(math.cos(k / n * TAU) * 4.7, -0.1, 22.6 + math.sin(k / n * TAU) * 4.7) for k in range(n + 1)], 0.16, 4, 'glow', L_(tc, 0.95))
        g.tube([(-5.2, 0, 22.6), (-11.3, 0, 22.0)], 0.2, 5, col=W2)
        g.tube([(5.2, 0, 22.6), (11.3, 0, 22.0)], 0.2, 5, col=W2)
        mesh(nm, g)
    put('gate_o', 0, 68, 0, 0)
    put('gate_b', 0, -68, 0, math.pi)

    # light masts at the corners
    g = G()
    S = [(0, 0, 0.9), (0.0, 12, 0.6), (-0.6, 22, 0.42), (-1.6, 27.4, 0.34)]
    loft(g, [oval((0, y, z), r * 0.6, r, (1, 0, 0), (0, 1, 0), 8) for y, z, r in S], 'solid', W1)
    g.box(0, -1.6, 26.6, 8.0, 0.5, 3.0, col=GR, bottom=True)
    lamps(g, 27.5, -1.88)
    g.box(0, 0, 0, 2.4, 2.4, 0.8, col=GR)
    mesh('mast', g)
    for x, y in ((58, 46), (58, -46), (-58, 46), (-58, -46)):
        put('mast', x, y, 0, math.atan2(y, x) - math.pi / 2)
        empty('beam', x * 0.97, y * 0.97, 28.0)

    # gardens in white tubs: the only green for a very long way
    broad('tree0', 31, 6.4, 3.2, 7, 22, 2.1, 'broad', 0x2f6b2a, 0x8fc04a, 0x6a5a48, 0.2)
    broad('tree1', 32, 5.4, 2.9, 6, 22, 1.9, 'broad', 0x35702c, 0xa6cc58, 0x6a5a48, 0.18)
    g = G()
    g.cyl(0, 0, 0, 1.5, 2.0, 0.8, 14, col=W1, capc=lin(0x241a12, 0))
    g.cyl(0, 0, 0.12, 1.63, 1.7, 0.1, 14, 'glow', L_(CY, 0.55), cap=False)
    mesh('tub', g)
    for k, (x, y, a) in enumerate(ring(17.5, 12.5, 0.5)):
        if (abs(x) < 24 and abs(y) > 50) or min(math.hypot(abs(x) - 58, abs(y) - 46), 99) < 6:
            continue
        put('tub', x, y, 0)
        put(f'tree{k % 2}', x, y, 0.6, R.random() * TAU, R.uniform(0.9, 1.15))
        empty('pool', x, y, 0)

    # the platform's flanks and belly
    g = G()
    for (o0, z0), (o1, z1), m, c in (((24.0, -0.06), (24.6, -1.6), 'solid', W1), ((24.6, -1.6), (24.6, -2.3), 'glow', L_(CY, 0.5)), ((24.6, -2.3), (22.0, -7.0), 'solid', W2), ((22.0, -7.0), (4.0, -13.0), 'solid', GR), ((4.0, -13.0), (-22.0, -17.0), 'solid', INK)):
        A, B = octa(o0), octa(o1)
        for i in range(8):
            j = (i + 1) % 8
            g.poly([(*A[i], z0), (*B[i], z1), (*B[j], z1), (*A[j], z0)], m, c)
    mesh('hull', g)
    put('hull')

    # ---- out in the dark. Behind the blue end: the station's towers
    g = G()
    n = 12 if LOW else 22

    def tower(x, y, z0, h, r, seed):
        c = lin([0xdfe5ec, 0xc9d3de, 0xe9e2d6][seed % 3], 0.3)
        z = z0
        for k, (f, rr) in enumerate(((0.30, 1.0), (0.05, 0.8), (0.34, 1.0), (0.05, 0.74), (0.26, 0.86))):
            hh = h * f
            win = f > 0.1
            g.cyl(x, y, z, r * rr, r * rr, hh, n, 'win' if win else 'solid', (c[0], c[1], c[2], 0.3) if win else GR, capc=W2)
            if win:
                for e in (0.0, hh - 1.2):
                    g.cyl(x, y, z + e, r * rr + 0.5, r * rr + 0.5, 1.2, n, col=W1, capc=W1)
                g.cyl(x, y, z + hh * 0.5, r * rr + 0.25, r * rr + 0.25, 0.8, n, 'glow', L_(CY if seed % 2 else (1.0, 0.7, 0.35), 0.5), cap=False)
            z += hh
        g.ball(x, y, z, r * 0.84, n, 8, col=W1, sz=0.6)
        g.cyl(x, y, z + r * 0.45, 0.6, 0.12, h * 0.22, 6, col=W2)
        g.cyl(x, y, z + r * 0.45 + h * 0.22, 0.5, 0.5, 1.0, 6, 'glow', L_((1, 0.15, 0.1), 1.0))
    tower(0, -215, -40, 150, 17, 0)
    tower(-46, -196, -45, 112, 12, 1)
    tower(44, -200, -45, 124, 12, 2)
    tower(-86, -178, -40, 84, 9, 1)
    tower(84, -182, -42, 92, 9.5, 0)
    for (ax, ay, az, bx, by, bz) in ((0, -215, 40, -46, -196, 34), (0, -215, 58, 44, -200, 52), (-46, -196, 14, -86, -178, 12), (44, -200, 20, 84, -182, 16)):
        g.tube([(ax, ay, az), (bx, by, bz)], 2.3, 8, col=W2)
        g.tube([(ax, ay + 2.2, az + 0.4), (bx, by + 2.2, bz + 0.4)], 0.35, 3, 'glow', L_((1.0, 0.8, 0.5), 0.5))
    mesh('far_towers', g)
    put('far_towers')

    # either side: solar wings on their trusses
    g = G()
    WW, HH = 15.0, 58.0
    for s in (-1, 1):
        for k in range(8):
            z = 4 + k * (HH - 4) / 8
            for j in range(2):
                x = s * (2.2 + j * WW / 2)
                a, b = x, x + s * (WW / 2 - 0.35)
                q = [(a, 0, z), (b, 0, z), (b, 0, z + (HH - 4) / 8 - 0.4), (a, 0, z + (HH - 4) / 8 - 0.4)]
                c = lin([0x3c62e0, 0x2c4cc0][(k + j) % 2], 1.0)
                g.poly(q if s > 0 else q[::-1], 'solid', c)
                g.poly(q[::-1] if s > 0 else q, 'solid', lin(0x8b7a4a, 0.4))
        g.box(s * (2.2 + WW / 2), 0, 3.2, WW + 0.8, 0.5, 0.5, col=GOLD, bottom=True)
        g.box(s * (2.2 + WW / 2), 0, HH - 0.1, WW + 0.8, 0.5, 0.5, col=GOLD, bottom=True)
        g.box(s * (2.4 + WW), 0, 3.4, 0.35, 0.5, HH - 3.2, col=GOLD)
    g.box(0, 0, -30, 1.7, 1.7, HH + 34, col=W1)
    g.ball(0, 0, -30, 4.4, 12, 8, col=W2)
    g.cyl(0, 0, HH + 4, 0.5, 0.5, 1.0, 6, 'glow', L_((1, 0.15, 0.1), 1.0))
    mesh('far_wing', g)
    for s in (-1, 1):
        for y, r, z in ((-92, 0.5, 2), (-44, 0.25, 8), (44, -0.25, 8), (92, -0.5, 2)):
            put('far_wing', s * (150 - abs(y) * 0.12), y, z, -s * math.pi / 2 + r * s, 1.0)
    g = G()
    for s in (-1, 1):
        g.tube([(s * 150, -100, -27), (s * 154, 0, -27), (s * 150, 100, -27)], 1.8, 6, col=W2)
        g.tube([(s * 60, 0, -9), (s * 110, 0, -20), (s * 153, 0, -27)], 3.0, 8, col=W1)
        # a dish, turned to home
        c = Vector((s * 128, s * 6, 30))
        g.tube([(s * 128, s * 6, -24), c[:]], 1.0, 6, col=W2)
        ax = Vector((-s * 0.55, 0.35, 0.75)).normalized()
        u = ax.cross(Vector((0, 0, 1))).normalized()
        v = ax.cross(u)
        rr = [oval(c + ax * (d * d * 0.055), d, d, u, v, 10 if LOW else 18) for d in (0.6, 4.5, 8.5, 12.0)]
        for i in range(3):
            for k in range(len(rr[0])):
                q = (k + 1) % len(rr[0])
                P = [rr[i][k], rr[i][q], rr[i + 1][q], rr[i + 1][k]]
                g.poly(P, 'solid', W1)
                g.poly(P[::-1], 'solid', W2)
        g.tube([c[:], (c + ax * 9)[:]], 0.3, 5, col=GR)
        g.ball(*(c + ax * 9), 0.8, 6, 4, 'glow', L_(CY, 1.0))
    mesh('far_arms', g)
    put('far_arms')

    # rocks drifting by, crystal in some of them
    lo, hi = lin(0x6d625f, 0.15), lin(0xd8c6b8, 0.15)
    for k in range(4):
        g = G()
        pts = rock(g, (0, 0, 0), (9, 7, 6), k + 3, 3 if k < 2 else 2, lo, hi, 0.75, soft=0.35)
        rr = random.Random(k)
        for p, nn in rr.sample(pts, 5 if k % 2 else 9):
            if nn.z < -0.2:
                continue
            u = nn.cross(Vector((0.3, 1, 0.2))).normalized()
            v = nn.cross(u)
            h, w = rr.uniform(2.2, 5.2), rr.uniform(0.4, 0.8)
            c = L_((0.55, 0.2, 1.0) if k % 2 else (0.1, 0.85, 1.0), 0.34)
            b = oval(p - nn * 0.6, w, w, u, v, 5)
            m = oval(p + nn * h * 0.7, w * 0.8, w * 0.8, u, v, 5)
            loft(g, [b, m, [(p + nn * h)[:]] * 5], 'glow', c, smooth=False, cap=False)
        mesh(f'far_rock{k}', g)
    rr = random.Random(12)
    for k in range(26):
        a = k / 26 * TAU + rr.uniform(-0.1, 0.1)
        if abs(math.sin(a)) > 0.93:
            continue
        d = rr.uniform(190, 420)
        o = put(f'far_rock{k % 4}', math.cos(a) * d, math.sin(a) * d, d * math.tan(math.radians(rr.uniform(-8, 34))), 0, rr.uniform(0.35, 1.0) * d / 240)
        o.rotation_euler = (rr.uniform(0, 6), rr.uniform(0, 6), rr.uniform(0, 6))

    # ---- what the game turns and flies itself
    # the habitat: a great wheel right round the station (lies flat here, its axis z; radius 1 = 1 m)
    g = G()
    RR, seg = 262.0, 64 if LOW else 120
    sec = [(-7, -5), (7, -5), (9.5, 0), (7, 5), (-7, 5), (-9.5, 0)]
    for k in range(seg):
        a0, a1 = k / seg * TAU, (k + 1) / seg * TAU
        P = lambda a, q: ((RR + q[1]) * math.cos(a), (RR + q[1]) * math.sin(a), q[0])
        for i in range(6):
            q, q2 = sec[i], sec[(i + 1) % 6]
            c, m = W1, 'solid'
            uv = None
            if i == 0:  # (the inside, looking back at us: glass)
                m, c = 'win', (0.62, 0.68, 0.76, 0.3)
                l0, l1 = a0 * RR, a1 * RR
                uv = [(l0, 0), (l0, 14), (l1, 14), (l1, 0)]
            elif k % 8 == 0:
                c = GR
            pts = [P(a0, q), P(a0, q2), P(a1, q2), P(a1, q)]
            nn = (Vector(pts[1]) - Vector(pts[0])).cross(Vector(pts[3]) - Vector(pts[0]))
            mid = sum((Vector(p) for p in pts), Vector()) / 4
            am = (a0 + a1) / 2
            if nn.dot(mid - Vector((RR * math.cos(am), RR * math.sin(am), 0))) < 0:
                pts, uv = pts[::-1], uv[::-1] if uv else None
            g.poly(pts, m, c, uv)
        for z in (-6.2, 6.2):
            r = RR - 5.25
            pts = [(r * math.cos(a0), r * math.sin(a0), z - 0.4), (r * math.cos(a0), r * math.sin(a0), z + 0.4), (r * math.cos(a1), r * math.sin(a1), z + 0.4), (r * math.cos(a1), r * math.sin(a1), z - 0.4)]
            g.poly(pts, 'glow', L_(CY if z < 0 else (1.0, 0.62, 0.25), 0.7))
    mesh('halo', g)
    put('halo', 0, 0, -900)

    # the jump gate behind the orange end: a ring of twelve great claws (stands in the x-z plane)
    g = G()
    for k in range(12):
        a = k / 12 * TAU
        c, s = math.cos(a), math.sin(a)
        T = lambda r, w, y: (c * r - s * w, y, s * r + c * w)
        for (r0, w0, d0), (r1, w1, d1), col in (((56, 11.5, 4.0), (63, 13.4, 5.0), W1), ((63, 13.4, 5.0), (69, 9.5, 3.2), W2)):
            loft(g, [[T(r0, -w0, -d0), T(r0, w0, -d0), T(r0, w0, d0), T(r0, -w0, d0)], [T(r1, -w1, -d1), T(r1, w1, -d1), T(r1, w1, d1), T(r1, -w1, d1)]], 'solid', col, smooth=False)
        loft(g, [[T(54.6, -10.5, -1.4), T(54.6, 10.5, -1.4), T(54.6, 10.5, 1.4), T(54.6, -10.5, 1.4)], [T(56, -11, -2), T(56, 11, -2), T(56, 11, 2), T(56, -11, 2)]], 'glow', L_((0.35, 0.85, 1.0), 1.0), smooth=False)
        loft(g, [[T(66, -2, -6.4), T(66, 2, -6.4), T(66, 2, 6.4), T(66, -2, 6.4)], [T(82, -0.3, -0.6), T(82, 0.3, -0.6), T(82, 0.3, 0.6), T(82, -0.3, 0.6)]], 'solid', GR, smooth=False)
        q = [T(60, -5, -5.1), T(60, 5, -5.1), T(61.4, 5, -5.2), T(61.4, -5, -5.2)]
        g.poly(q, 'glow', L_(TO, 0.9))
    mesh('jump', g)
    put('jump', 0, 0, -1200)

    # a shuttle, nose along +y
    g = G()
    S = [(-5.0, 1.5, 0.9, 0.0), (-3.6, 1.9, 1.1, 0.0), (0.5, 1.7, 1.05, 0.0), (3.6, 1.05, 0.75, -0.1), (5.6, 0.35, 0.3, -0.25)]
    loft(g, [oval((0, y, z), a, b, (1, 0, 0), (0, 0, 1), 8, 0.39) for y, a, b, z in S], 'solid', lambda i, k: GR if i == 2 and k in (1, 2) else W1)
    for s in (-1, 1):
        g.poly([(s * 1.4, -4.2, 0), (s * 5.4, -4.9, -0.5), (s * 5.2, -3.4, -0.5), (s * 1.6, 1.0, 0)][::s], 'solid', W2)
        g.poly([(s * 1.4, -4.2, -0.1), (s * 5.4, -4.9, -0.6), (s * 5.2, -3.4, -0.6), (s * 1.6, 1.0, -0.1)][::-s], 'solid', W2)
        g.cyl(s * 1.0, -5.1, -0.1, 0.62, 0.62, 0.1, 6, 'glow', L_(CY, 1.0))
        g.poly([(s * 0.95 + 0.6, -5.3, -0.6), (s * 0.95 - 0.6, -5.3, -0.6), (s * 0.95 - 0.6, -5.3, 0.6), (s * 0.95 + 0.6, -5.3, 0.6)], 'glow', L_((0.4, 0.8, 1.0), 1.0))
        g.poly([(s * 0.95 + 0.42, -5.3, 0), (s * 0.95 - 0.42, -5.3, 0), (s * 0.95, -13.0, 0)], 'glow', L_((0.2, 0.55, 1.0), 0.7))
        g.poly([(s * 0.95 - 0.42, -5.3, 0), (s * 0.95 + 0.42, -5.3, 0), (s * 0.95, -13.0, 0)], 'glow', L_((0.2, 0.55, 1.0), 0.7))
    mesh('ship', g)
    put('ship', 0, 0, -600)


# ================================================================== Coral Deep
def reef():
    people()
    ST, ST2, ST3 = lin(0xd9cdb0, 0.15), lin(0xb3a688, 0.12), lin(0x7f7762, 0.1)
    VERD, BRZ, GOLD = lin(0x4f9c8a, 0.4), lin(0x7a5230, 0.5), lin(0xe2a93c, 0.9)
    AQ = (0.12, 0.95, 0.85)
    dome(VERD, BRZ, AQ)
    terraces(lin(0xcfc3a6, 0.25))
    netpoles(VERD, ST2)

    def column(g, x, y, z, h, r, col=ST, whole=True, n=12):
        """a fluted column on its base, its capital on it if it's whole"""
        g.box(x, y, z, r * 3.0, r * 3.0, r * 0.5, col=ST2)
        m = n if not LOW else 7
        z0 = z + r * 0.5
        rings = []
        for t in (0, 0.33, 0.66, 1.0):
            rr = r * (1 - 0.16 * t * t)
            rings.append([(x + math.cos(k / (2 * m) * TAU) * rr * (1 if k % 2 else 0.88), y + math.sin(k / (2 * m) * TAU) * rr * (1 if k % 2 else 0.88), z0 + (h - r * 1.6) * t) for k in range(2 * m if not LOW else m)] if not LOW else oval((x, y, z0 + (h - r * 1.6) * t), rr, rr, (1, 0, 0), (0, 1, 0), m))
        loft(g, rings, 'solid', col, smooth=LOW)
        if whole:
            zz = z0 + h - r * 1.6
            g.cyl(x, y, zz, r * 0.9, r * 1.35, r * 0.6, m, col=GOLD)
            g.box(x, y, zz + r * 0.6, r * 2.9, r * 2.9, r * 0.5, col=ST2, bottom=True)

    # the scoreboards: a temple front over each end
    for nm, tc in (('gate_b', TB), ('gate_o', TO)):
        g = G()
        g.box(0, 0, 0, 40, 6.5, 0.8, col=ST2)
        g.box(0, 0, 0.8, 37, 5.2, 0.7, col=ST)
        for x in (-16, -11.3, 11.3, 16):
            column(g, x, 0, 1.5, 15.5, 1.05)
        g.box(0, 0, 17.0, 37, 3.6, 1.3, col=ST, bottom=True)
        g.box(0, 0, 18.3, 38.4, 4.2, 0.9, col=ST2, bottom=True)
        for k in range(18):
            g.box(-17.4 + k * 2.047, -1.84, 17.15, 0.9, 0.12, 0.95, col=ST3, bottom=True)
        slab(g, [(-19.2, 19.2), (19.2, 19.2), (0, 25.6)], 3.8, 'solid', ST)
        slab(g, [(-14.6, 19.8), (14.6, 19.8), (0, 24.5)], 3.92, 'solid', lin(0x1d4f58, 0.3))
        n = 12 if LOW else 22
        for y in (-2.05,):
            g.poly([(math.cos(k / n * TAU) * 1.55, y, 21.6 + math.sin(k / n * TAU) * 1.55) for k in range(n)], 'solid', GOLD)
            for k in range(12):
                a = k / 12 * TAU
                c, s = math.cos(a), math.sin(a)
                g.poly([(c * 1.8 + s * 0.18, y, 21.6 + s * 1.8 - c * 0.18), (c * (3.0 if abs(s) < 0.6 else 2.3), y, 21.6 + s * (3.0 if abs(s) < 0.6 else 2.3)), (c * 1.8 - s * 0.18, y, 21.6 + s * 1.8 + c * 0.18)], 'solid', GOLD)
        for x, z in ((-19.2, 19.2), (19.2, 19.2), (0, 25.4)):
            g.cyl(x, 0, z, 0.8, 0.3, 1.3, 8, col=GOLD)
            g.ball(x, 0, z + 1.7, 0.75, 8, 6, 'glow', L_(tc, 0.85))
        g.box(0, 0.5, 7.3, 18.4, 0.8, 8.4, col=BRZ, bottom=True)
        g.box(0, 0.6, 1.5, 0.9, 0.9, 6, col=BRZ)
        g.poly([(-8.5, 0.06, 7.95), (8.5, 0.06, 7.95), (8.5, 0.06, 15.25), (-8.5, 0.06, 15.25)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        g.box(0, -1.9, 16.9, 36.6, 0.06, 0.16, 'glow', L_(tc, 0.9), bottom=True)
        mesh(nm, g)
    put('gate_o', 0, 68, 0, 0)
    put('gate_b', 0, -68, 0, math.pi)

    # light towers: an obelisk, a bronze rack of lamps
    g = G()
    g.box(0, 0, 0, 3.4, 3.4, 1.2, col=ST2)
    loft(g, [[(-w, -w, z), (w, -w, z), (w, w, z), (-w, w, z)] for z, w in ((1.2, 1.15), (23.5, 0.62), (25.4, 0.05))], 'solid', ST, smooth=False, cap=False)
    g.box(0, -0.9, 24.4, 8.0, 0.5, 3.0, col=BRZ, bottom=True)
    lamps(g, 25.3, -1.18)
    for z in (6, 12, 18):
        g.box(0, 0, z, 2.2 - z * 0.048, 2.2 - z * 0.048, 0.3, 'glow', L_(AQ, 0.5))
    mesh('mast', g)
    for x, y in ((58, 46), (58, -46), (-58, 46), (-58, -46)):
        put('mast', x, y, 0, math.atan2(y, x) - math.pi / 2)
        empty('beam', x * 0.98, y * 0.98, 26.0)

    # ---- coral, six ways
    PK, OR, VI, YE, RE, TE = lin(0xff6aa0, 0.2), lin(0xff9040, 0.2), lin(0xb478ff, 0.2), lin(0xffd84a, 0.2), lin(0xff4250, 0.2), lin(0x4cf0d8, 0.2)
    # (red is the first thing the sea takes out of the light: put back in the paint)
    dk = lambda c, k: (min(1, c[0] * k * 1.7), min(1, c[1] * k * 1.25), min(1, c[2] * k * 1.25), c[3])

    def stag(name, col, seed):
        g = G()
        r = random.Random(seed)

        def grow(p, d, l, w, depth):
            q = p + d * l
            g.tube([p[:], ((p + q) / 2 + Vector((r.uniform(-1, 1), r.uniform(-1, 1), 0)) * l * 0.06)[:], q[:]] if not LOW else [p[:], q[:]], [w, w * 0.85, w * 0.7] if not LOW else [w, w * 0.7], 7 if not LOW else 7, col=dk(col, 0.5 + 0.16 * (3 - depth)))
            if depth == 0:
                g.ball(*q, w * 0.95, 6, 4, col=lin(0xfff0dc, 0.2))
                return
            for k in range(3 if depth > 1 else 2):
                e = (d + Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(0.0, 0.7))) * 0.75).normalized()
                grow(q, e, l * r.uniform(0.62, 0.85), w * 0.68, depth - 1)
        for k in range(3):
            a = k / 3 * TAU + r.random()
            grow(Vector((math.cos(a) * 0.3, math.sin(a) * 0.3, -0.3)), Vector((math.cos(a) * 0.55, math.sin(a) * 0.55, 1)).normalized(), 1.7, 0.36, 2)
        mesh(name, g)

    def fan(name, col, seed):
        g = G()
        r = random.Random(seed)

        def grow(x, z, a, l, w, depth):
            x2, z2 = x + math.sin(a) * l, z + math.cos(a) * l
            c = dk(col, 0.55 + 0.13 * (4 - depth))
            nx, nz = math.cos(a) * w, -math.sin(a) * w
            q = [(x - nx, 0, z - nz), (x + nx, 0, z + nz), (x2 + nx * 0.7, 0.05, z2 + nz * 0.7), (x2 - nx * 0.7, 0.05, z2 - nz * 0.7)]
            g.poly(q, 'solid', c)
            g.poly(q[::-1], 'solid', c)
            if depth:
                for e in ((-0.48, 0.0, 0.48) if depth > 2 else (-0.36, 0.3)):
                    grow(x2, z2, a + e + r.uniform(-0.12, 0.12), l * r.uniform(0.72, 0.88), w * 0.72, depth - 1)
        grow(0, -0.3, 0, 1.4, 0.3, 3 if LOW else 5)
        mesh(name, g)

    def tubes(name, col, seed):
        g = G()
        r = random.Random(seed)
        for k in range(9):
            a, d = k * 2.4, 0.42 * math.sqrt(k)
            h, w = r.uniform(1.6, 4.2) * (1.15 - d * 0.35), r.uniform(0.3, 0.5)
            x, y = math.cos(a) * d * 1.2, math.sin(a) * d * 1.2
            g.cyl(x, y, -0.3, w * 0.7, w, h, 9, col=dk(col, 0.75), capc=dk(col, 0.12))
            g.cyl(x, y, h - 0.42, w * 1.05, w * 1.12, 0.16, 9, 'glow', L_(col, 0.28), cap=False)
        mesh(name, g)

    def table(name, col, seed):
        g = G()
        r = random.Random(seed)
        for k in range(4):
            z, w = 0.9 + k * 0.95, r.uniform(1.5, 2.7) * (1.1 - k * 0.16)
            x, y = r.uniform(-0.7, 0.7), r.uniform(-0.7, 0.7)
            g.cyl(x * 0.5, y * 0.5, z - 1.4, 0.35, 0.5, 1.4, 6, col=dk(col, 0.35), cap=False)
            g.cyl(x, y, z - 0.35, w * 0.35, w, 0.35, 13, col=dk(col, 0.5), cap=False)
            g.cyl(x, y, z, w, w * 0.93, 0.14, 13, col=dk(col, 1.0), capc=dk(col, 0.85))
        mesh(name, g)

    def brain(name, col, seed):
        g = G()
        rock(g, (0, 0, 0.6), (2.0, 1.9, 1.7), seed, 3, dk(col, 0.28), dk(col, 1.05), 0.22, flat=-0.9, soft=0.8)
        mesh(name, g)

    stag('c_stag0', PK, 1)
    stag('c_stag1', OR, 2)
    fan('c_fan0', VI, 3)
    fan('c_fan1', RE, 4)
    tubes('c_tube0', YE, 5)
    tubes('c_tube1', TE, 6)
    table('c_table0', TE, 7)
    table('c_table1', OR, 8)
    brain('c_brain0', PK, 9)
    brain('c_brain1', YE, 10)
    KIND = ['c_stag0', 'c_table0', 'c_fan0', 'c_tube0', 'c_brain0', 'c_stag1', 'c_fan1', 'c_table1', 'c_tube1', 'c_brain1']

    # gardens of it in stone basins round the deck
    g = G()
    g.cyl(0, 0, 0, 1.9, 2.3, 0.9, 14, col=ST, capc=lin(0xcdb98a, 0.05))
    g.cyl(0, 0, 0.86, 2.34, 2.34, 0.16, 14, col=ST2, cap=False)
    g.cyl(0, 0, 0.1, 2.02, 2.1, 0.1, 14, 'glow', L_(AQ, 0.45), cap=False)
    mesh('tub', g)
    rr = random.Random(3)
    for k, (x, y, a) in enumerate(ring(17.5, 12.5, 0.5)):
        if (abs(x) < 24 and abs(y) > 50) or math.hypot(abs(x) - 58, abs(y) - 46) < 6:
            continue
        put('tub', x, y, 0)
        put(KIND[k * 3 % 10], x, y, 1.05, rr.random() * TAU, rr.uniform(0.62, 0.8))
        empty('pool', x, y, 0)

    # ---- the sea floor: mounds of rock grown over with coral, kelp standing between them
    LO, HI, TOP = lin(0x3a4a4c, 0.05), lin(0x93a096, 0.05), lin(0xc9b684, 0.05)

    def kelp(name, seed, H):
        g = G()
        r = random.Random(seed)
        a, b = lin(0x23521f), lin(0x9fae35)
        n = 7 if LOW else 13
        for s in range(3 if LOW else 5):
            q = s * 2.4
            x0, y0 = math.cos(q) * (0.4 + s * 0.35), math.sin(q) * (0.4 + s * 0.35)
            h = H * r.uniform(0.62, 1.0)
            pt = lambda t: Vector((x0 + math.sin(t * 5 + s) * 0.5, y0 + math.cos(t * 4 + s) * 0.5, t * h - 0.4))
            for k in range(n):
                t0, t1 = k / n, (k + 1) / n
                p, u = pt(t0), pt(t1)
                an = k * 1.9 + s
                d = Vector((math.cos(an), math.sin(an), 0))
                e = Vector((-d.y, d.x, 0))
                mm = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, t)
                w = 0.13
                Q = [p - e * w, p + e * w, u + e * w, u - e * w]
                g.poly([v[:] for v in Q], 'weed', [mm(t0), mm(t0), mm(t1), mm(t1)])
                g.poly([v[:] for v in Q[::-1]], 'weed', [mm(t1), mm(t1), mm(t0), mm(t0)])
                for sg in (-1, 1):
                    dd = d * sg
                    ln = (2.6 if LOW else 2.0) * (1.1 - 0.5 * t0)
                    ww = 0.5 if LOW else 0.36
                    A = [p, p + dd * ln * 0.5 + e * ww + Vector((0, 0, ln * 0.35)), p + dd * ln + Vector((0, 0, ln * 0.3)), p + dd * ln * 0.5 - e * ww + Vector((0, 0, ln * 0.35))]
                    c = [mm(t0), mm(min(1, t0 + 0.12)), mm(min(1, t0 + 0.2)), mm(min(1, t0 + 0.12))]
                    up = (Vector((0, 0, 1)) - dd * 0.4).normalized()[:]
                    g.poly([v[:] for v in A], 'weed', c, None, False, [up] * 4)
                    g.poly([v[:] for v in A[::-1]], 'weed', c[::-1], None, False, [up] * 4)
        mesh(name, g)
    kelp('kelp0', 1, 27)
    kelp('kelp1', 2, 20)
    kelp('kelp2', 3, 33)

    for k in range(5):
        g = G()
        rr = random.Random(20 + k)
        size = [(13, 10, 12), (10, 12, 17), (15, 11, 9), (9, 9, 22), (17, 12, 14)][k]
        pts = rock(g, (0, 0, 0), size, 30 + k, 3, LO, HI, 0.62, flat=-1.0, top=TOP, soft=0.45)
        mesh(f'mound{k}', g)
        MESH[f'mound{k}'].name = f'mound{k}'
        up = [(p, n) for p, n in pts if n.z > 0.25 and p.z > size[2] * 0.3]
        rr.shuffle(up)
        MOUND.append((k, up, size))
    rr = random.Random(8)

    def reefat(k, x, y, rot, s, n):
        _, up, size = MOUND[k]
        put(f'mound{k}', x, y, 0, rot, s)
        c, q = math.cos(rot), math.sin(rot)
        got = []
        for p, nn in up:
            w = Vector((x + (p.x * c - p.y * q) * s, y + (p.x * q + p.y * c) * s, p.z * s))
            if any((w - o).length < 4.6 for o in got):
                continue
            got.append(w)
            o = put(KIND[rr.randrange(10)], w.x, w.y, w.z - 0.3, 0, rr.uniform(1.15, 2.1))
            m = Vector((nn.x * c - nn.y * q, nn.x * q + nn.y * c, nn.z + 0.9)).normalized()
            o.rotation_euler = (Matrix.Rotation(rr.random() * TAU, 3, 'Z')).to_euler()
            o.rotation_euler = (m.to_track_quat('Z', 'Y').to_matrix() @ Matrix.Rotation(rr.random() * TAU, 3, 'Z')).to_euler()
            if len(got) >= (n * 2 // 3 if LOW else n):
                break
    # (angle round the ground, how far out, which mound, how big)
    for a, d, k, s, n in ((8, 92, 1, 1.0, 9), (24, 104, 4, 1.15, 10), (43, 100, 0, 1.1, 8), (60, 118, 3, 1.25, 8), (118, 116, 1, 1.35, 9), (137, 100, 2, 1.3, 9), (153, 108, 4, 1.05, 10), (196, 104, 3, 1.2, 8), (214, 96, 0, 1.15, 9),
                          (232, 112, 1, 1.25, 8), (301, 112, 4, 1.2, 10), (318, 100, 2, 1.35, 9), (336, 106, 1, 1.2, 9), (352, 120, 0, 1.5, 7)):
        q = math.radians(a)
        reefat(k, math.cos(q) * d, math.sin(q) * d, rr.random() * TAU, s, n)
    for k in range(46):
        q = (k + rr.uniform(-0.3, 0.3)) / 46 * TAU
        if abs(math.cos(q)) < 0.27:
            continue
        d = rr.uniform(76, 98) if k % 2 else rr.uniform(104, 150)
        put(f'kelp{k % 3}', math.cos(q) * d, math.sin(q) * d, 0, rr.random() * TAU, rr.uniform(0.85, 1.35), '' if k % 4 else 'd_')

    # ---- the drowned city: the great temple behind the blue end
    g = G()
    z = -0.5
    for w, h in ((104, 5), (90, 5), (77, 5)):
        g.box(0, 0, z, w, w * 0.56, h, col=ST2, top=('solid', ST))
        z += h
    for k in range(10):
        g.box(0, 58.2 * 0.5 + 3.2 - k * 1.16 - 2.4, k * 1.45, 19, 1.4, 1.5, col=ST)
    cols = [(x, y) for x in (-33, -24, -15, -6, 6, 15, 24, 33) for y in (18.0, -18.0)] + [(x, y) for x in (-33, 33) for y in (-9, 0, 9)]
    for x, y in cols:
        column(g, x, y, z, 21, 1.7, n=8)
    g.box(0, 0, z, 56, 27, 20, col=ST3)
    for x in (-19.5, -10.5, 10.5, 19.5):
        g.box(x, 13.55, z + 4, 4.0, 0.12, 11, 'glow', L_(AQ, 0.42))
    g.box(0, 13.55, z, 7.0, 0.14, 15.5, 'glow', L_((1.0, 0.72, 0.3), 0.4))
    z += 21
    g.box(0, 0, z, 73, 42, 3.2, col=ST, bottom=True)
    g.box(0, 0, z + 3.2, 76, 44.5, 1.4, col=ST2, bottom=True)
    z += 4.6
    P = [(-37, z), (37, z), (0, z + 11.5)]
    for y in (20.0,):
        A = [(x, y, zz) for x, zz in P][::-1]
        g.poly(A, 'solid', ST)
        g.poly([(x * 0.78, y + 0.1, z + 1.2 + (zz - z) * 0.72) for x, zz in P][::-1], 'solid', lin(0x1d4f58, 0.3))
    for s in (-1, 1):
        q = [(s * 37, 20, z), (s * 37, -20, z), (0, -20, z + 11.5), (0, 20, z + 11.5)]
        g.poly(q[::-s], 'solid', VERD)
    n = 14 if LOW else 28
    g.cyl(0, -3, z + 4, 15.5, 15.5, 9, n, col=ST, cap=False)
    for k in range(12):
        a = (k + 0.5) / 12 * TAU
        g.box(math.cos(a) * 15.5, -3 + math.sin(a) * 15.5, z + 6, 0.4, 2.6, 5.4, 'glow', L_(AQ, 0.42), rot=a)
    g.cyl(0, -3, z + 13, 16.6, 16.6, 1.2, n, col=ST2)
    dm = [oval((0, -3, z + 14.2 + 13.5 * math.sin(t)), 15.4 * math.cos(t), 15.4 * math.cos(t), (1, 0, 0), (0, 1, 0), n) for t in [k / 7 * math.pi / 2 * 0.97 for k in range(8)]]
    loft(g, dm, 'solid', lambda i, k: GOLD if k % 2 else lin(0xc78f2e, 0.9), cap=False)
    g.cyl(0, -3, z + 27.4, 1.6, 1.2, 3, 8, col=ST)
    g.ball(0, -3, z + 32, 2.2, 10, 8, 'glow', L_(AQ, 0.9))
    mesh('temple', g)
    put('temple', 0, -178, 0, 0)
    g = G()
    for z0, h, w in ((0, 22, 7), (22, 14, 5.6), (36, 9, 4.2)):
        g.cyl(0, 0, z0, w, w * 0.94, h, 12, col=ST if z0 else ST2)
        g.cyl(0, 0, z0 + h - 0.8, w * 1.14, w * 1.14, 1.1, 12, col=ST2)
        for k in range(6):
            a = k / 6 * TAU
            g.box(math.cos(a) * w * 0.98, math.sin(a) * w * 0.98, z0 + h * 0.4, 0.3, 1.4, h * 0.34, 'glow', L_(AQ, 0.42), rot=a)
    g.cyl(0, 0, 45, 4.9, 0.2, 9, 12, col=GOLD)
    mesh('tower', g)
    for x, y, s in ((-72, -160, 1.15), (72, -160, 1.15), (-112, -140, 0.9), (112, -138, 0.85), (-58, 188, 1.1), (62, 196, 1.25)):
        put('tower', x, y, -1, 0, s)

    # behind the orange end: an aqueduct striding off, some of its arches down; a colossal broken ring of stone
    g = G()
    n = 7 if LOW else 12
    W, H = 15.0, 17.0

    def arch(g, x, z, whole):
        for s in (-1, 1):
            g.box(x + s * W / 2, 0, z, 3.2, 5.0, H * 0.62, col=ST2)
        P = [(x + math.cos(math.pi * k / n) * (W / 2 - 1.6), z + H * 0.62 + math.sin(math.pi * k / n) * (W / 2 - 1.6)) for k in range(n + 1)]
        top = z + H * 0.62 + W / 2 + 0.6
        for k in range(n):
            if not whole and 0.3 < k / n < 0.72:
                continue
            (x0, z0), (x1, z1) = P[k], P[k + 1]
            for y in (-2.5, 2.5):
                q = [(x1, y, z1), (x0, y, z0), (x0, y, top), (x1, y, top)]
                g.poly(q if y < 0 else q[::-1], 'solid', ST)
            g.poly([(x0, -2.5, z0), (x1, -2.5, z1), (x1, 2.5, z1), (x0, 2.5, z0)], 'solid', ST3)
            g.poly([(x1, -2.5, top), (x0, -2.5, top), (x0, 2.5, top), (x1, 2.5, top)], 'solid', ST2)
    for nm, w in (('arch', True), ('arch_x', False)):
        g = G()
        arch(g, 0, 0, w)
        mesh(nm, g)
    for k in range(-4, 5):
        x = k * W * 1.12
        y = 150 - abs(k) ** 1.7 * 2.0
        r = -math.copysign(abs(k) ** 0.8 * 0.1, k)
        put('arch' if k not in (-3, 1) else 'arch_x', x, y, -0.5, r, 1.12)
        if k not in (-3, 1, 0, 2, 4):
            put('arch' if k != -1 else 'arch_x', x, y, 19.9, r, 1.12)
    g = G()
    RR, n = 34.0, 26 if LOW else 44
    for k in range(n):
        a0, a1 = k / n * TAU, (k + 1) / n * TAU
        t = (k + 0.5) / n
        if 0.13 < t < 0.2:
            continue
        j = 0.9 + 0.1 * ((k * 7) % 5) / 4
        S = lambda a, w: [(math.cos(a) * (RR - 4), -3.0 * w, math.sin(a) * (RR - 4)), (math.cos(a) * (RR + 4 * w), -3.4 * w, math.sin(a) * (RR + 4 * w)), (math.cos(a) * (RR + 4 * w), 3.4 * w, math.sin(a) * (RR + 4 * w)), (math.cos(a) * (RR - 4), 3.0 * w, math.sin(a) * (RR - 4))]
        loft(g, [S(a0 + 0.006, j), S(a1 - 0.006, j)], 'solid', ST if k % 2 else ST2, smooth=False)
        am = (a0 + a1) / 2
        c, s = math.cos(am), math.sin(am)
        if k % 2 == 0:
            q = [(c * (RR - 1.2) - s * 1.2, -3.5 * j - 0.02, s * (RR - 1.2) + c * 1.2), (c * (RR + 1.6), -3.5 * j - 0.02, s * (RR + 1.6)), (c * (RR - 1.2) + s * 1.2, -3.5 * j - 0.02, s * (RR - 1.2) - c * 1.2)]
            g.poly(q[::-1], 'glow', L_(AQ, 0.6))
            g.poly(q, 'glow', L_(AQ, 0.6))
    mesh('stonering', g)
    o = put('stonering', 4, 196, 33, 0.12, 1.25)
    o.rotation_euler = (0.06, 0.1, 0.12)

    # a galleon on its side in the sand, off to the east
    g = G()
    WD, WD2 = lin(0x5b4128, 0.08), lin(0x3a2a1c, 0.05)
    S = [(-25, 3.4, 13.5, 6.5), (-21, 5.2, 12.5, 3.0), (-14, 6.4, 10.0, 0.8), (-4, 6.9, 8.6, 0.0), (6, 6.6, 8.6, 0.2), (14, 5.2, 9.6, 1.4), (20, 2.9, 11.2, 3.8), (25, 0.5, 13.0, 8.0)]
    prof = [(-1.0, 1.0), (-1.02, 0.62), (-0.84, 0.3), (-0.45, 0.08), (0, 0), (0.45, 0.08), (0.84, 0.3), (1.02, 0.62), (1.0, 1.0)]
    secs = [[(a * w, y, z0 + (h - z0) * b) for a, b in prof] for y, w, h, z0 in S]
    for i in range(len(secs) - 1):
        for k in range(8):
            if (i, k) in ((3, 6), (4, 6), (2, 1)):  # (stove in)
                continue
            q = [secs[i][k], secs[i + 1][k], secs[i + 1][k + 1], secs[i][k + 1]]
            c = WD if k % 2 else WD2
            f = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[3]) - Vector(q[0]))
            mid = sum((Vector(p) for p in q), Vector()) / 4
            if f.dot(Vector((mid.x, 0, mid.z - 7))) < 0:
                q = q[::-1]
            g.poly(q, 'solid', c)
            g.poly(q[::-1], 'solid', lin(0x1c140e, 0))
        A, B = secs[i], secs[i + 1]
        g.poly([(A[0][0] * 0.96, A[0][1], A[0][2] - 1.4), (A[8][0] * 0.96, A[8][1], A[8][2] - 1.4), (B[8][0] * 0.96, B[8][1], B[8][2] - 1.4), (B[0][0] * 0.96, B[0][1], B[0][2] - 1.4)], 'solid', lin(0x6b5236, 0.05))
    slab_ = [(x, z) for x, _, z in secs[0]]
    g.poly([(x, -25, z) for x, z in slab_][::-1], 'solid', WD)
    for x in (-2, 0, 2):
        g.box(x, -25.1, 10.2, 1.2, 0.1, 1.6, 'glow', L_((1.0, 0.7, 0.3), 0.35))
    for y, h in ((-13, 27), (2, 34), (14, 22)):
        g.tube([(0, y, 6), (0.4, y - 0.6, h)], [0.55, 0.25], 7, col=WD)
        for z, w in ((h * 0.58, 9.5), (h * 0.84, 6.5)):
            g.tube([(-w, y, z), (w, y, z + 0.8)], 0.22, 7, col=WD2)
        w, z0, z1 = 8.5, h * 0.36, h * 0.58
        for k in range(4):  # (what's left of the sails)
            x0, x1 = -w + k * w / 2, -w + (k + 1) * w / 2
            d = [0.2, 3.4, 1.2, 2.6][k]
            q = [(x0, y + 0.5, z0 + d), (x1, y + 0.7, z0 + [2.8, 0.6, 3.6, 0.8][k]), (x1, y, z1), (x0, y, z1)]
            g.poly(q, 'solid', lin(0xb9b49c, 0.02))
            g.poly(q[::-1], 'solid', lin(0xb9b49c, 0.02))
    g.tube([(0, 24, 12), (0, 36, 18)], [0.5, 0.2], 7, col=WD)
    mesh('wreck', g)
    o = put('wreck', 126, 14, -1.5, 0, 1.25)
    o.rotation_euler = (0.08, 0.3, 0.5)

    # fallen columns and blocks about the floor
    g = G()
    for k in range(4):
        a = k * 0.9
        column(g, k * 6 - 9, math.sin(a) * 5, -0.4, [13, 7, 16, 4.5][k], 1.3, whole=k == 2, n=9)
    g.box(-2, -6, 0, 7, 2.6, 2.4, col=ST2, rot=0.4)
    mesh('ruin', g)
    for a, d in ((14, 78), (166, 80), (190, 82), (346, 80), (52, 84), (128, 84), (232, 84), (308, 84)):
        q = math.radians(a)
        put('ruin', math.cos(q) * d * 1.02, math.sin(q) * d * 1.06, 0, q + 1.57, 1.25)

    # seamounts, a long way off
    g = G()
    n = 60 if LOW else 110
    rows = [(300, 0.0), (350, 0.55), (420, 1.0)]
    hgt = lambda a: 34 + 62 * max(0, NZ.noise(Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, 3.1))) + 0.35) + 16 * NZ.noise(Vector((math.cos(a) * 9, math.sin(a) * 9, 7.7)))
    for k in range(n):
        a0, a1 = k / n * TAU, (k + 1) / n * TAU
        for (r0, f0), (r1, f1) in zip(rows, rows[1:]):
            P = lambda a, r, f: (math.cos(a) * r, math.sin(a) * r, hgt(a) * f - 2)
            q = [P(a0, r0, f0), P(a0, r1, f1), P(a1, r1, f1), P(a1, r0, f0)]
            g.poly(q[::-1] if (Vector(q[1]) - Vector(q[0])).cross(Vector(q[3]) - Vector(q[0])).dot(Vector((-math.cos(a0), -math.sin(a0), 1))) < 0 else q, 'solid', lin(0x2b4a52, 0))
    mesh('far_mounts', g)
    put('far_mounts')

    # ---- what the game swims itself (all nose along +y)
    g = G()
    g.whole = True
    BK, BL = lin(0x2f4a5c, 0.3), lin(0xc9d6d6, 0.2)
    S = [(8.6, 0.25, 0.3, -0.35), (7.6, 1.15, 0.85, -0.2), (5.6, 1.75, 1.45, 0.0), (3.0, 2.05, 1.85, 0.0), (0.0, 1.95, 1.8, 0.05), (-3.0, 1.45, 1.35, 0.15), (-5.8, 0.8, 0.85, 0.25), (-8.0, 0.36, 0.5, 0.3), (-9.4, 0.18, 0.3, 0.3)]
    m = 10 if LOW else 16
    loft(g, [oval((0, y, z), a, b, (1, 0, 0), (0, 0, 1), m) for y, a, b, z in S], 'solid', lambda i, k: BL if 0.56 < (k + 0.5) / m < 0.94 and i < 5 else BK)
    for s in (-1, 1):
        fin = [(s * 1.7, 3.6, -0.7), (s * 4.0, 2.2, -1.5), (s * 6.4, -0.6, -2.1), (s * 6.1, -1.3, -2.1), (s * 3.6, 0.4, -1.5), (s * 1.6, 1.7, -0.8)]
        fl = [(0, -8.6, 0.32), (s * 2.0, -10.0, 0.35), (s * 4.0, -11.6, 0.3), (s * 2.2, -11.1, 0.3), (0, -10.4, 0.3)]
        for q, c in ((fin, BK), (fl, BK)):
            up = [p for p in (q if s < 0 else q[::-1])]
            g.poly(up, 'solid', c, None, False, [(0, 0, 1)] * len(q))
            g.poly(up[::-1], 'solid', BL, None, False, [(0, 0, -1)] * len(q))
    q = [(0, -2.6, 1.5), (0, -4.4, 2.5), (0, -4.7, 1.0)]
    g.poly(q, 'solid', BK)
    g.poly(q[::-1], 'solid', BK)
    mesh('whale', g)
    put('whale', 0, 0, -600)

    g = G()
    g.whole = True
    S = [(0.52, 0.02, 0.04), (0.28, 0.085, 0.17), (0.0, 0.1, 0.22), (-0.28, 0.05, 0.12), (-0.44, 0.02, 0.05)]
    loft(g, [oval((0, y, 0), a, b, (1, 0, 0), (0, 0, 1), 6, 0.52) for y, a, b in S], 'solid', lambda i, k: (1, 1, 1, 0.5) if k in (0, 1, 2) else (0.75, 0.75, 0.75, 0.5), cap=False)
    for q in ([(0, -0.42, 0.0), (0, -0.7, 0.24), (0, -0.6, 0.0), (0, -0.7, -0.24)], [(0, 0.12, 0.2), (0, -0.2, 0.36), (0, -0.22, 0.12)]):
        g.poly(q, 'solid', (0.8, 0.8, 0.8, 0.5))
        g.poly(q[::-1], 'solid', (0.8, 0.8, 0.8, 0.5))
    mesh('fish', g)
    put('fish', 0, 0, -700)

    # a jellyfish: colour (part: 0 bell, 1 arms), uv.y = how far down
    g = G()
    g.whole = True
    n, t = (10, 5) if LOW else (18, 8)
    pr = [(math.sin(k / t * 1.75), math.cos(k / t * 1.75)) for k in range(t + 1)]
    for k in range(t):
        for j in range(n):
            a0, a1 = j / n * TAU, (j + 1) / n * TAU
            P = lambda r, z, a: (math.cos(a) * r * 1.6, math.sin(a) * r * 1.6, z * 1.25)
            (r0, z0), (r1, z1) = pr[k], pr[k + 1]
            q = [P(r0, z0, a0), P(r1, z1, a0), P(r1, z1, a1), P(r0, z0, a1)]
            nr = [Vector((math.cos(a) * r, math.sin(a) * r, z)).normalized()[:] for r, z, a in ((r0, z0, a0), (r1, z1, a0), (r1, z1, a1), (r0, z0, a1))]
            if k == 0:
                q, nr = q[1:], nr[1:]
            g.poly(q, 'holo', (0, 0, 0, 1), [(j / n, k / t)] * len(q), False, nr)
    for j in range(6 if LOW else 9):
        a = j / (6 if LOW else 9) * TAU
        r = 0.5 if j % 2 else 1.25
        c, s = math.cos(a), math.sin(a)
        for k in range(4 if LOW else 7):
            m = 4 if LOW else 7
            z0, z1 = -0.1 - k / m * 6.5, -0.1 - (k + 1) / m * 6.5
            w0, w1 = 0.16 * (1 - k / m), 0.16 * (1 - (k + 1) / m)
            q = [(c * r - s * w0, s * r + c * w0, z0), (c * r + s * w0, s * r - c * w0, z0), (c * r + s * w1, s * r - c * w1, z1), (c * r - s * w1, s * r + c * w1, z1)]
            g.poly(q, 'holo', (1, 0, 0, 1), [(0, k / m), (1, k / m), (1, (k + 1) / m), (0, (k + 1) / m)], False, [(c, s, 0)] * 4)
    mesh('jelly', g)
    put('jelly', 0, 0, -800)


MOUND = []
