# Hanami Castle, run by boostmaps.py (which this shares everything with, and boostfar.py's helpers): a white castle
# keep over the moat behind the orange end, a five-storeyed pagoda and a great snowy peak behind the blue, cherry
# trees in blossom everywhere. The moat is the ground's (places.ts: GROUND_SAKURA): 44 to 56 m out from the walls.
VERM, VERM2, BLK = lin(0xd8371f, 0.35), lin(0x8f1f14, 0.25), lin(0x17171b, 0.35)
PLAS, TIMB, TIMB2 = lin(0xf3efe6, 0.12), lin(0x4a3425, 0.12), lin(0x7b573a, 0.12)
SLATE, SLATE2, GILT = lin(0x53616b, 0.35), lin(0x38434c, 0.3), lin(0xe0ab3c, 0.85)
GRAN, GRAN2 = lin(0xaaa59b, 0.08), lin(0x74706a, 0.06)
LAMP, PAPER = (1.0, 0.62, 0.26), (1.0, 0.3, 0.2)


def tone(c, k):
    return (c[0] * k, c[1] * k, c[2] * k, c[3])


def roof(g, x, y, z, w, d, over, h, tw, td, col=SLATE, trim=PLAS, lift=0.9, rows=None, ridge=True):
    """a tiled roof over a w x d storey: eaves out by `over` and turned up at the corners, sweeping up to tw x td"""
    n = rows or (4 if LOW else 12)
    m = 2 if LOW else 4
    X0, Y0, X1, Y1 = w / 2 + over, d / 2 + over, tw / 2, td / 2
    P = lambda t, a, b: (X0 + (X1 - X0) * t, Y0 + (Y1 - Y0) * t)

    def at(side, t, u):
        X, Y = X0 + (X1 - X0) * t, Y0 + (Y1 - Y0) * t
        zz = z + h * (0.35 * t + 0.65 * t * t) + lift * abs(u) ** 3.5 * (1 - t) ** 2
        a, b = [(u * X, -Y), (X, u * Y), (-u * X, Y), (-X, -u * Y)][side]
        return (x + a, y + b, zz)
    for s in range(4):
        for k in range(n):
            u0, u1 = -1 + 2 * k / n, -1 + 2 * (k + 1) / n
            for j in range(m):
                t0, t1 = j / m, (j + 1) / m
                g.poly([at(s, t0, u0), at(s, t0, u1), at(s, t1, u1), at(s, t1, u0)], 'solid', tone(col, 1.1 if k % 2 else 0.86))
            # (the eave's white edge, the shade under it)
            a, b = Vector(at(s, 0, u0)), Vector(at(s, 0, u1))
            e = Vector((0, 0, 0.34))
            g.poly([(a - e)[:], (b - e)[:], b[:], a[:]], 'solid', trim)
            ix, iy = w / 2, d / 2
            c0, c1 = [((u0 * ix, -iy), (u1 * ix, -iy)), ((ix, u0 * iy), (ix, u1 * iy)), ((-u0 * ix, iy), (-u1 * ix, iy)), ((-ix, -u0 * iy), (-ix, -u1 * iy))][s]
            g.poly([(x + c0[0], y + c0[1], z - 0.1), (x + c1[0], y + c1[1], z - 0.1), (b - e)[:], (a - e)[:]], 'solid', TIMB)
    if ridge:
        for sx in (-1, 1):
            for sy in (-1, 1):
                p = [(x + sx * (X0 + (X1 - X0) * t), y + sy * (Y0 + (Y1 - Y0) * t), z + 0.12 + h * (0.35 * t + 0.65 * t * t) + lift * (1 - t) ** 2) for t in ((0, 0.5, 1) if LOW else (0, 0.25, 0.5, 0.75, 1))]
                g.tube(p, 0.2, 5, col=SLATE2)


def gable(g, x, y, z, w, h, d, face, col=SLATE):
    """a pointed gable standing out of a roof, its face toward `face` (+1: +y, -1: -y)"""
    f = face
    A = [(x - w / 2, y, z), (x + w / 2, y, z), (x, y, z + h)]
    g.poly(A if f < 0 else A[::-1], 'solid', PLAS)
    g.poly([(x - w * 0.12, y + f * 0.05, z + h * 0.3), (x + w * 0.12, y + f * 0.05, z + h * 0.3), (x, y + f * 0.05, z + h * 0.62)][::-f], 'solid', GILT)
    for s in (-1, 1):
        q = [(x + s * w * 0.6, y + f * 0.5, z - h * 0.12), (x, y + f * 0.5, z + h * 1.1), (x, y - f * d, z + h * 1.1), (x + s * w * 0.6, y - f * d, z - h * 0.12)]
        nn = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[1]))
        g.poly(q if nn.z > 0 else q[::-1], 'solid', tone(col, 1.05))
        e = [(x + s * w * 0.6, y + f * 0.52, z - h * 0.12), (x, y + f * 0.52, z + h * 1.1), (x, y + f * 0.52, z + h * 0.92), (x + s * w * 0.6, y + f * 0.52, z - h * 0.3)]
        nn = (Vector(e[1]) - Vector(e[0])).cross(Vector(e[2]) - Vector(e[1]))
        g.poly(e if nn.y * f > 0 else e[::-1], 'solid', PLAS)


def windows(g, x, y, z, w, d, h, n, sides=(0, 2)):
    """a row of barred windows, the lamps lit behind them, along the chosen sides"""
    for s in range(4):
        L, D_ = (w, d) if s % 2 == 0 else (d, w)
        for k in range(n if s % 2 == 0 else max(1, round(n * d / w))):
            m = n if s % 2 == 0 else max(1, round(n * d / w))
            u = ((k + 0.5) / m - 0.5) * L * 0.86
            a, b = [(u, -D_ / 2), (D_ / 2, u), (-u, D_ / 2), (-D_ / 2, -u)][s]
            ww = L / m * 0.42
            rot = s * math.pi / 2
            g.box(x + a, y + b, z, ww, 0.24, h, col=TIMB, rot=rot, bottom=True)
            if s in sides:
                g.box(x + a, y + b, z + 0.14, ww - 0.3, 0.32, h - 0.28, 'glow', L_(LAMP, 0.32), rot=rot)


def blossom(name, seed, H, W, blobs, per, size, lo, hi, weep=0):
    """a cherry in flower: a dark leaning trunk forking low, clouds of blossom; weep: long hanging sprays"""
    r = random.Random(seed)
    g = G()
    bk = lin(0x3a2a28, 0.08)
    lx, ly = r.uniform(-0.8, 0.8), r.uniform(-0.8, 0.8)
    fork = Vector((lx, ly, H * 0.3))
    g.tube([(0, 0, -0.2), (lx * 0.2, ly * 0.2, H * 0.12), fork[:]], [H * 0.05, H * 0.04, H * 0.036], 8, col=bk)
    C = [(Vector((lx, ly, H * 0.8)), W * 0.5, 0.62)]
    for k in range(blobs):
        q = k / blobs * TAU + r.uniform(-0.3, 0.3)
        rad = W * r.uniform(0.5, 0.78)
        C.append((Vector((lx + math.cos(q) * rad, ly + math.sin(q) * rad, H * r.uniform(0.56, 0.78))), W * r.uniform(0.34, 0.46), 0.66))
    for c, rr, _ in C:
        m = fork.lerp(c, 0.5) + Vector((r.uniform(-0.4, 0.4), r.uniform(-0.4, 0.4), -0.3))
        g.tube([fork[:], m[:], (c * 0.9 + fork * 0.1)[:]], [H * 0.026, H * 0.017, H * 0.007], 5, col=bk)
    a, b = lin(lo), lin(hi)
    per = per if LOW else round(per * 2.3)
    for c, rr, fl in C:
        for k in range(per):
            z = 1 - 2 * (k + 0.5) / per
            q = k * 2.39996 + r.random()
            d = Vector((math.cos(q) * math.sqrt(1 - z * z), math.sin(q) * math.sqrt(1 - z * z), z))
            if d.z < -0.6:
                continue
            p = c + Vector((d.x, d.y, d.z * fl)) * rr * r.uniform(0.72, 1.0)
            o = p - Vector((lx, ly, H * 0.5))
            h = min(1, max(0, (p.z - H * 0.4) / (H * 0.6)))
            m = min(1, max(0, h * 0.55 + 0.4 * d.z + r.uniform(-0.05, 0.3)))
            s = size * r.uniform(0.7, 1.2) * (1.0 if LOW else 0.68)
            card(g, p, d + Vector((r.uniform(-0.7, 0.7), r.uniform(-0.7, 0.7), r.uniform(-0.3, 0.6))), (r.uniform(-1, 1), r.uniform(-1, 1), 0.6), s, s, 'cherry',
                 shade([a[i] + (b[i] - a[i]) * m for i in range(3)], 1, min(1, 0.42 + 0.4 * h + 0.22 * max(0, d.z))), (d * 0.7 + o.normalized() * 0.6).normalized())
    for k in range(weep * 2 // 3 if LOW else weep * 2):
        q, u = k * 2.39996, r.uniform(0.45, 1.0)
        x, y = lx + math.cos(q) * W * 1.05 * u, ly + math.sin(q) * W * 1.05 * u
        z0, L = H * (0.86 - 0.3 * u * u), H * r.uniform(0.3, 0.55)
        m = 4 if LOW else 7
        for j in range(m):
            s = 1 if (j + k) % 2 else -1
            t = Vector((-math.sin(q), math.cos(q), 0))
            o = Vector((math.cos(q), math.sin(q), 0))
            p = Vector((x, y, max(0.6, z0 - L * j / m))) + o * 0.5 * math.sin(j)
            ww = (0.4 if LOW else 0.26) * (1 - 0.1 * j)
            l2 = L / m * 1.5
            c0 = [min(1, 1.3 * (a[i] + (b[i] - a[i]) * min(0.62, max(0, 0.6 - 0.07 * j + r.uniform(-0.2, 0.2))))) for i in range(3)]
            both(g, [p - t * s * 0.1 * ww, p - t * ww * 0.5 * s - Vector((0, 0, l2 * 0.4)), p + t * s * 0.2 * ww - Vector((0, 0, l2)), p + t * s * ww * 0.7 - Vector((0, 0, l2 * 0.4))], [(*c0, 0.08), (*c0, 0.12), (*c0, 0.18), (*c0, 0.12)], (o.x * 0.7, o.y * 0.7, 0.7))
    mesh(name, g)


def sakura():
    people()
    r = random.Random(7)
    terraces(lin(0xa9764a, 0.15))

    def nobori(g, tc):
        # a tall banner in the team's colour off a yard on every pole, a blossom on it; a paper lantern the other side
        g.tube([(-1.75, 0, 12.7), (2.5, 0, 12.7)], 0.09, 5, col=BLK)
        g.ball(2.5, 0, 12.7, 0.16, 6, 4, col=GILT)
        c = (tc[0] * 0.8, tc[1] * 0.42, tc[2] * 0.8, 0.05)
        m = 3 if LOW else 7
        X = lambda x, z: 0.16 * math.sin(z * 1.1 + x * 0.9) * (12.6 - z) / 7
        for i in range(m):
            z0, z1 = 12.6 - 7.2 * i / m, 12.6 - 7.2 * (i + 1) / m
            cc = lin(0xf6f1e8, 0.08) if i == 0 else c
            both(g, [(0.5, X(0.5, z1), z1), (2.3, X(2.3, z1), z1), (2.3, X(2.3, z0), z0), (0.5, X(0.5, z0), z0)], [cc] * 4, (0, -0.35, 0.94), 'solid')
        n = 20 if LOW else 40
        for s in (-1, 1):
            q = []
            for k in range(n):
                a = k / n * TAU
                w = abs(math.cos(a * 2.5))
                rr = 0.72 * (0.45 + 0.55 * math.sqrt(w) - (0.14 if w > 0.985 else 0))
                x, z = 1.4 + math.sin(a) * rr, 9.4 + math.cos(a) * rr
                q.append((x, X(x, z) + s * 0.09, z))
            g.poly(q[::-1] if s < 0 else q, 'solid', lin(0xffe3ea, 0.05), None, False, [(0, 0.3 * s, 0.95)] * len(q))
            q = [(1.4 + math.sin(k / 8 * TAU) * 0.15, X(1.4, 9.4) + s * 0.12, 9.4 + math.cos(k / 8 * TAU) * 0.15) for k in range(8)]
            g.poly(q[::-1] if s < 0 else q, 'solid', GILT)
        g.tube([(-1.35, 0, 12.7), (-1.35, 0, 11.9)], 0.05, 4, col=BLK)
        g.ball(-1.35, 0, 11.0, 0.66, 10, 7, 'glow', L_((1.0, 0.55, 0.24), 0.6), sz=1.3, least=(7, 4))
        g.cyl(-1.35, 0, 11.72, 0.34, 0.34, 0.2, 8, col=BLK)
        g.cyl(-1.35, 0, 10.08, 0.34, 0.34, 0.2, 8, col=BLK)
    netpoles(VERM, BLK, None, nobori)

    # strings of paper lanterns slung right across over the roof of the net, the team's and white, petals between
    g = G()
    n = 13 if LOW else 17
    for y0, x1 in ((-37, 41.6), (-19, 42.4), (19, 42.4), (37, 41.6)):
        P = [(x1 * (2 * k / n - 1), y0, 24.6 - 1.9 * 4 * (k / n) * (1 - k / n)) for k in range(n + 1)]
        g.tube(P, 0.06, 3, col=BLK)
        for k in range(1, n):
            x, y, z = P[k]
            c = (TB if y0 < 0 else TO) if k % 2 else (1.0, 0.74, 0.5)
            g.ball(x, y, z - 0.75, 0.46, 9, 6, 'glow', L_(c, 0.66), sz=1.25, least=(7, 4))
            for zz in (-0.2, -1.42):
                g.cyl(x, y, z + zz, 0.22, 0.22, 0.12, 7, col=BLK)
            g.tube([(x, y, z - 1.4), (x, y, z - 1.9)], [0.07, 0.02], 4, col=VERM)
    mesh('garland', g)
    put('garland')

    # ---- the scoreboards: a great torii over each end, the board hung between its posts, lanterns under the beam
    for nm, tc in (('gate_b', TB), ('gate_o', TO)):
        g = G()
        for s in (-1, 1):
            g.cyl(s * 12.6, 0, 0, 1.75, 1.6, 2.2, 14, col=BLK)
            g.tube([(s * 12.6, 0, 1.5), (s * 11.7, 0, 22.0)], [1.2, 0.98], 14, col=VERM)
            g.cyl(s * 12.55, 0, 3.0, 1.3, 1.3, 0.5, 14, col=GILT, cap=False)
            for y in (-3.4, 3.4):
                g.tube([(s * 12.6, y, 0), (s * 12.2, y, 9.5)], 0.42, 8, col=VERM)
                g.cyl(s * 12.2, y, 9.5, 0.6, 0.1, 0.5, 8, col=BLK)
            g.box(s * 12.4, 0, 7.4, 0.5, 8.4, 0.7, col=VERM2, bottom=True)
        g.box(0, 0, 17.4, 29.5, 1.1, 1.5, col=VERM, bottom=True)
        g.box(0, 0, 18.9, 2.3, 0.9, 2.6, col=BLK)
        g.box(0, -0.5, 19.2, 1.7, 0.16, 2.0, col=GILT, bottom=True)
        n = 6 if LOW else 14
        for lo, th, w, d, c in ((21.5, 1.0, 17.0, 1.5, VERM), (22.5, 0.95, 18.6, 2.1, BLK)):
            for k in range(n):
                u0, u1 = -1 + 2 * k / n, -1 + 2 * (k + 1) / n
                z0, z1 = lo + 1.7 * abs(u0) ** 2.6, lo + 1.7 * abs(u1) ** 2.6
                P = lambda u, y, z: (u * w, y * d / 2, z)
                g.poly([P(u0, -1, z0), P(u1, -1, z1), P(u1, -1, z1 + th), P(u0, -1, z0 + th)], 'solid', c)
                g.poly([P(u1, 1, z1), P(u0, 1, z0), P(u0, 1, z0 + th), P(u1, 1, z1 + th)], 'solid', c)
                g.poly([P(u0, -1, z0 + th), P(u1, -1, z1 + th), P(u1, 1, z1 + th), P(u0, 1, z0 + th)], 'solid', c)
                g.poly([P(u0, 1, z0), P(u1, 1, z1), P(u1, -1, z1), P(u0, -1, z0)], 'solid', c)
            for s in (-1, 1):
                q = [(s * w, -d / 2, lo + 1.7), (s * w, d / 2, lo + 1.7), (s * w, d / 2, lo + 1.7 + th), (s * w, -d / 2, lo + 1.7 + th)]
                g.poly(q[::s], 'solid', GILT)
        g.box(0, 0.7, 7.3, 18.2, 0.8, 8.6, col=BLK, bottom=True)
        g.box(0, 0.7, 15.9, 19.4, 1.4, 0.45, col=TIMB, bottom=True)
        g.poly([(-8.5, 0.26, 7.95), (8.5, 0.26, 7.95), (8.5, 0.26, 15.25), (-8.5, 0.26, 15.25)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        for s in (-1, 1):
            g.tube([(s * 9.1, 0.7, 7.3), (s * 9.1, 0.7, 17.4)], 0.22, 6, col=VERM2)
            for x in (10.4, 14.2):
                g.tube([(s * x, 0, 17.4), (s * x, 0, 16.6)], 0.05, 4, col=BLK)
                g.ball(s * x, 0, 15.6, 0.78, 10, 7, 'glow', L_(tc, 0.75), sz=1.3)
                g.cyl(s * x, 0, 16.45, 0.4, 0.4, 0.2, 8, col=BLK)
                g.cyl(s * x, 0, 14.5, 0.4, 0.4, 0.2, 8, col=BLK)
        # the straw rope and its paper folds
        P = [(x, -0.75, 17.2 - 1.0 * (1 - (x / 8.6) ** 2)) for x in [-8.6 + 17.2 * k / 10 for k in range(11)]]
        g.tube(P, [0.12 + 0.2 * (1 - abs(k - 5) / 5) for k in range(11)], 6, col=lin(0xd9c07a, 0.02))
        for x in (-5.2, -1.8, 1.8, 5.2):
            z = 17.0 - (1 - (x / 8.6) ** 2)
            for j in range(3):
                q = [(x + (j % 2) * 0.3 - 0.25, -0.8, z - j * 0.42), (x + (j % 2) * 0.3 + 0.25, -0.8, z - j * 0.42), (x + ((j + 1) % 2) * 0.3 + 0.25, -0.8, z - (j + 1) * 0.42), (x + ((j + 1) % 2) * 0.3 - 0.25, -0.8, z - (j + 1) * 0.42)]
                g.poly(q[::-1], 'solid', PLAS)
        mesh(nm, g)
    put('gate_o', 0, 68, 0, 0)
    put('gate_b', 0, -68, 0, math.pi)

    # light towers: white-walled watchtowers on timber legs, tiled roofs, the lamps under the eaves
    g = G()
    g.box(0, 0, 0, 5.4, 5.4, 1.4, col=GRAN2, top=('solid', GRAN))
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.tube([(sx * 2.0, sy * 2.0, 1.2), (sx * 1.5, sy * 1.5, 20.5)], [0.3, 0.24], 6, col=TIMB)
    for k in range(4):
        z0, z1 = 1.6 + k * 4.7, 1.6 + (k + 1) * 4.7
        for q in range(4):
            c, d = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2)
            R_ = lambda a, b, z: (a * c - b * d, a * d + b * c, z)
            w0, w1 = 2.0 - 0.5 * z0 / 20.5, 2.0 - 0.5 * z1 / 20.5
            g.tube([R_(-w0, -w0, z0), R_(w1, -w1, z1)], 0.11, 4, col=TIMB2)
            g.tube([R_(-w1, -w1, z1), R_(w1, -w1, z1)], 0.14, 4, col=TIMB)
    g.box(0, 0, 20.4, 4.8, 4.8, 0.4, col=TIMB, bottom=True)
    g.box(0, 0, 20.8, 4.0, 4.0, 3.0, col=PLAS)
    for z in (20.8, 23.3):
        g.box(0, 0, z, 4.16, 4.16, 0.35, col=TIMB)
    g.box(0, -2.35, 23.7, 8.2, 0.4, 3.0, col=BLK, bottom=True)
    lamps(g, 24.6, -2.62)
    roof(g, 0, 0, 26.9, 6.0, 4.0, 1.7, 2.6, 2.4, 0.2, lift=0.8, rows=4 if LOW else 8)
    g.box(0, 0, 23.8, 3.6, 3.6, 3.2, col=PLAS)
    mesh('mast', g)
    for x, y in ((58, 46), (58, -46), (-58, 46), (-58, -46)):
        put('mast', x, y, 0, math.atan2(y, x) - math.pi / 2)
        empty('beam', x * 0.97, y * 0.97, 25.5)

    # round the deck: stone lanterns lit, clipped azaleas between them; paper lanterns strung from post to post
    g = G()
    g.cyl(0, 0, 0, 0.72, 0.6, 0.4, 6, col=GRAN2)
    g.cyl(0, 0, 0.4, 0.24, 0.2, 1.25, 8, col=GRAN)
    g.cyl(0, 0, 1.65, 0.3, 0.56, 0.3, 6, col=GRAN)
    g.cyl(0, 0, 1.95, 0.4, 0.4, 0.55, 6, 'glow', L_(LAMP, 0.7), cap=False)
    for k in range(6):
        a = (k + 0.5) / 6 * TAU
        g.box(math.cos(a) * 0.4, math.sin(a) * 0.4, 1.95, 0.14, 0.14, 0.55, col=GRAN2, rot=a)
    g.cyl(0, 0, 2.5, 0.85, 0.2, 0.42, 6, col=GRAN2)
    g.cyl(0, 0, 2.42, 0.85, 0.85, 0.09, 6, col=GRAN)
    g.ball(0, 0, 3.0, 0.17, 6, 5, col=GRAN, sz=1.3)
    mesh('toro', g)
    for nm, lo, hi in (('azalea0', 0x9c1f56, 0xff86b4), ('azalea1', 0x2c5a26, 0x82a83e)):
        g = G()
        rock(g, (0, 0, 0.5), (1.5, 1.3, 1.05), 5, 2, tone(lin(lo, LEAFY), 0.8), lin(hi, LEAFY), 0.16, flat=-0.6, soft=0.9)
        mesh(nm, g)
    for k, (x, y, a) in enumerate(ring(16.6, 6.4, 0.5)):
        if (abs(x) < 25 and abs(y) > 50) or math.hypot(abs(x) - 58, abs(y) - 46) < 5.5:
            continue
        if k % 2:
            put('toro', x, y, 0, a)
            empty('pool', x, y, 0)
        else:
            put('azalea0' if k % 4 else 'azalea1', x, y, 0, a, r.uniform(0.9, 1.25))
    g = G()  # (one span of the string, along x)
    L = 9.0
    g.tube([(0, 0, 0), (0, 0, 5.6)], 0.09, 6, col=TIMB)
    P = [(L * t, 0, 5.4 - 3.6 * t * (1 - t)) for t in [k / 6 for k in range(7)]]
    g.tube(P, 0.05, 3, col=BLK)
    for k in range(1, 6):
        x, _, z = P[k]
        c = PAPER if k % 2 else (1.0, 0.78, 0.5)
        g.ball(x, 0, z - 0.42, 0.3, 8, 6, 'glow', L_(c, 0.62), sz=1.25)
        g.cyl(x, 0, z - 0.12, 0.13, 0.13, 0.08, 6, col=BLK)
        g.cyl(x, 0, z - 0.84, 0.13, 0.13, 0.08, 6, col=BLK)
    mesh('string', g)
    V = octa(19.0)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        n = round((b - a).length / L)
        d = (b - a) / n
        for k in range(n):
            p = a + d * k
            m = p + d / 2
            if abs(m.x) < 26 and abs(m.y) > 50 or math.hypot(abs(m.x) - 58, abs(m.y) - 46) < 8:
                continue
            put('string', p.x, p.y, 0, math.atan2(d.y, d.x), (d.length / L, 1, 1))

    # ---- the castle, over the moat behind the orange end
    g = G()
    CB = 15.0

    def dry(x, y, z, w, d, h, bat, seed, nu, nv):
        """a dry-stone wall: its foot swept out"""
        for k in range(nv if not LOW else max(2, nv // 2)):
            m = nv if not LOW else max(2, nv // 2)
            t0, t1 = k / m, (k + 1) / m
            o0, o1 = bat * (1 - t0) ** 1.8, bat * (1 - t1) ** 1.8
            F_ = lambda o, t: [(x - w / 2 - o, y - d / 2 - o, z + h * t), (x + w / 2 + o, y - d / 2 - o, z + h * t), (x + w / 2 + o, y + d / 2 + o, z + h * t), (x - w / 2 - o, y + d / 2 + o, z + h * t)]
            A, B = F_(o0, t0), F_(o1, t1)
            for s in range(4):
                q = (s + 1) % 4
                n = max(2, (nu if s % 2 == 0 else round(nu * d / w)) // (2 if LOW else 1))
                for i in range(n):
                    e = lambda P, Q, u: tuple(P[c] + (Q[c] - P[c]) * u for c in range(3))
                    v = 0.7 + 0.5 * NZ.noise(Vector((i * 1.7 + seed, k * 2.3, s * 5.1))) + 0.12 * (k % 2)
                    g.poly([e(A[s], A[q], i / n), e(A[s], A[q], (i + 1) / n), e(B[s], B[q], (i + 1) / n), e(B[s], B[q], i / n)], 'solid', tone(blend(GRAN2, GRAN, 0.6) + (0.07,), v))
        g.poly([(x - w / 2, y - d / 2, z + h), (x + w / 2, y - d / 2, z + h), (x + w / 2, y + d / 2, z + h), (x - w / 2, y + d / 2, z + h)], 'solid', tone(GRAN, 0.9))
    dry(0, 0, -1, 92, 52, CB + 1, 7.0, 1, 40, 7)
    # the wall along its edge, a corner turret at each end, a gatehouse in the middle
    for s in (-1, 1):
        g.box(s * 27, -24.6, CB, 32, 1.0, 3.0, col=PLAS)
        g.box(s * 27, -24.6, CB + 3.0, 32.6, 2.2, 0.5, col=SLATE)
        g.box(s * 40, -20, CB, 9.5, 9.5, 6.5, col=PLAS)
        g.box(s * 40, -20, CB, 9.7, 9.7, 1.8, col=TIMB)
        windows(g, s * 40, -20, CB + 3.4, 9.5, 9.5, 1.7, 3, (0,))
        roof(g, s * 40, -20, CB + 6.5, 9.5, 9.5, 1.7, 2.6, 6.4, 6.4, lift=0.7, rows=4 if LOW else 8)
        g.box(s * 40, -20, CB + 8.6, 6.2, 6.2, 3.4, col=PLAS)
        windows(g, s * 40, -20, CB + 9.6, 6.2, 6.2, 1.4, 2, (0,))
        roof(g, s * 40, -20, CB + 12.0, 6.2, 6.2, 1.6, 3.4, 3.6, 0.2, lift=0.7, rows=4 if LOW else 8)
    g.box(0, -23.5, CB, 13, 6, 5.0, col=TIMB2)
    g.box(0, -26.55, CB, 6.4, 0.2, 4.2, col=lin(0x2a1a12, 0.1))
    g.box(0, -23.5, CB + 5.0, 15, 7, 3.4, col=PLAS)
    windows(g, 0, -23.5, CB + 5.8, 15, 7, 1.6, 5, (0,))
    roof(g, 0, -23.5, CB + 8.4, 15, 7, 1.8, 3.4, 10, 0.3, lift=0.7)
    # the keep: five storeys, each smaller, a sweep of tiles between
    z = CB
    dry(0, 4, z, 38, 30, 5.5, 2.2, 9, 18, 3)
    z += 5.5
    TI = ((36, 28, 6.4), (30.5, 23.5, 5.8), (25, 19, 5.4), (19.5, 14.5, 5.0), (14.5, 10.5, 5.2))
    for k, (w, d, h) in enumerate(TI):
        g.box(0, 4, z, w, d, h, col=PLAS)
        g.box(0, 4, z, w + 0.2, d + 0.2, h * 0.32, col=TIMB)
        g.box(0, 4, z + h - 0.5, w + 0.3, d + 0.3, 0.5, col=TIMB2)
        windows(g, 0, 4, z + h * 0.44, w, d, h * 0.36, (9, 7, 6, 5, 4)[k], (0, 1, 3))
        if k < 4:
            nw, nd = TI[k + 1][:2]
            roof(g, 0, 4, z + h, w, d, 2.7 - k * 0.22, 3.0, nw + 0.4, nd + 0.4, lift=1.2)
            if k in (0, 2):
                for x in ((-w * 0.24, w * 0.24) if k == 0 else (0,)):
                    gable(g, x, 4 - d / 2 - 1.0, z + h + 0.5, 9.0 if k == 0 else 11.0, 4.4 if k == 0 else 5.0, 5.0, -1)
            if k == 1:
                gable(g, 0, 4 - d / 2 - 1.1, z + h + 0.5, 12.5, 5.4, 5.0, -1)
            z += h + 2.5
        else:
            # (a balcony round the top, the last roof with its golden fish)
            g.box(0, 4, z + 0.6, w + 2.4, d + 2.4, 0.3, col=TIMB, bottom=True)
            for zz in (1.2, 1.8):
                for a, b, L1, rot in ((0, -d / 2 - 1.1, w + 2.4, 0), (0, d / 2 + 1.1, w + 2.4, 0), (-w / 2 - 1.1, 0, d + 2.4, math.pi / 2), (w / 2 + 1.1, 0, d + 2.4, math.pi / 2)):
                    g.box(a, 4 + b, z + zz, L1, 0.16, 0.16, col=VERM, rot=rot, bottom=True)
            roof(g, 0, 4, z + h, w, d, 3.0, 6.4, 10.5, 0.4, lift=1.5)
            gable(g, 0, 4 - d / 2 - 1.2, z + h + 0.6, 9.0, 4.0, 4.0, -1)
            zt = z + h + 6.4
            g.box(0, 4, zt - 0.1, 11.4, 0.8, 0.8, col=SLATE2)
            for s in (-1, 1):
                g.tube([(s * 5.2, 4, zt + 0.5), (s * 5.9, 4, zt + 1.4), (s * 5.6, 4, zt + 2.6), (s * 4.7, 4, zt + 3.5)], [0.62, 0.55, 0.36, 0.1], 7, col=GILT)
                g.poly([(s * 4.9, 3.95, zt + 3.0), (s * 5.6, 3.95, zt + 4.3), (s * 3.9, 3.95, zt + 4.0)][::-s], 'solid', GILT)
                g.poly([(s * 4.9, 4.05, zt + 3.0), (s * 5.6, 4.05, zt + 4.3), (s * 3.9, 4.05, zt + 4.0)][::s], 'solid', GILT)
    mesh('castle', g)
    put('castle', 0, 148, 0, 0, 1.12)

    # ---- the pagoda, five roofs and a spire, off to one side behind the blue end; a small shrine to the other
    g = G()
    g.box(0, 0, 0, 20, 20, 1.6, col=GRAN2, top=('solid', GRAN))
    z = 1.6
    for k in range(5):
        w = 11.5 - k * 1.25
        h = 5.6 - k * 0.25
        g.box(0, 0, z, w, w, h, col=PLAS)
        for q in range(4):
            c, d = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2)
            for u in (-0.5, -0.17, 0.17, 0.5):
                a, b = u * w, -w / 2
                g.box(a * c - b * d, a * d + b * c, z, 0.55, 0.55, h, col=VERM, rot=q * math.pi / 2)
            b = -w / 2 - 0.04
            g.box(-b * d, b * c, z + 0.4, w * 0.26, 0.3, h * 0.66, 'glow', L_(LAMP, 0.4), rot=q * math.pi / 2)
            g.box(-(b - 1.3) * d, (b - 1.3) * c, z + 1.0, w + 2.9, 0.14, 0.14, col=VERM, rot=q * math.pi / 2, bottom=True)
        g.box(0, 0, z + 0.2, w + 2.8, w + 2.8, 0.25, col=VERM2, bottom=True)
        g.box(0, 0, z + h - 0.9, w + 1.2, w + 1.2, 0.9, col=VERM2, bottom=True)
        roof(g, 0, 0, z + h, w + 1.2, w + 1.2, 3.1, 2.4 if k < 4 else 3.8, w - 1.6 if k < 4 else 0.8, w - 1.6 if k < 4 else 0.8, lift=1.2, trim=GILT, rows=4 if LOW else 10)
        z += h + (2.0 if k < 4 else 3.8)
    g.tube([(0, 0, z - 0.4), (0, 0, z + 12)], [0.3, 0.12], 6, col=GILT)
    for k in range(7):
        g.cyl(0, 0, z + 1.6 + k * 1.1, 1.25 - k * 0.11, 1.25 - k * 0.11, 0.3, 10, col=GILT)
    g.ball(0, 0, z + 12.2, 0.5, 8, 6, col=GILT, sz=1.4)
    mesh('pagoda', g)
    put('pagoda', -48, -128, 0, 0.3, 1.25)
    g = G()  # a hall: timber on a stone floor, one broad roof, lanterns along the front (which looks to -y)
    g.box(0, 0, 0, 24, 15, 1.2, col=GRAN2, top=('solid', GRAN))
    g.box(0, 1, 1.2, 18, 9.5, 5.0, col=PLAS)
    for x in (-9, -5.4, -1.8, 1.8, 5.4, 9):
        for y in (-5.6, 5.6):
            g.box(x, y, 1.2, 0.6, 0.6, 5.2, col=VERM)
    for x in (-7.2, -3.6, 0, 3.6, 7.2):
        g.box(x, -3.86, 1.5, 2.8, 0.3, 3.6, 'glow', L_(LAMP, 0.34))
        g.ball(x, -6.4, 5.0, 0.5, 8, 6, 'glow', L_(PAPER, 0.7), sz=1.3)
    g.box(0, 0, 6.1, 20.5, 12.6, 0.6, col=VERM2, bottom=True)
    roof(g, 0, 0, 6.7, 20, 12, 3.0, 6.0, 13, 0.4, lift=1.4)
    g.box(0, 0, 12.6, 14.4, 0.9, 0.8, col=SLATE2)
    gable(g, 0, -6.4, 7.4, 8.0, 3.4, 5.0, -1)
    mesh('hall', g)
    put('hall', 50, -122, 0, math.pi - 0.35, 1.2)
    put('hall', 86, 2, 0, -math.pi / 2, 0.95)
    put('hall', -86, -4, 0, math.pi / 2, 0.95)

    # red bridges over the moat, humped
    g = G()
    n = 8 if LOW else 16
    W, LL = 4.6, 18.0
    hz = lambda t: 0.1 + 3.0 * math.sin(math.pi * t)
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        y0, y1, z0, z1 = (t0 - 0.5) * LL, (t1 - 0.5) * LL, hz(t0), hz(t1)
        g.poly([(-W, y0, z0), (W, y0, z0), (W, y1, z1), (-W, y1, z1)], 'solid', TIMB2 if k % 2 else tone(TIMB2, 0.8))
        g.poly([(-W, y1, z1 - 0.5), (W, y1, z1 - 0.5), (W, y0, z0 - 0.5), (-W, y0, z0 - 0.5)], 'solid', VERM2)
        for s in (-1, 1):
            q = [(s * W, y0, z0 - 0.7), (s * W, y1, z1 - 0.7), (s * W, y1, z1 + 0.15), (s * W, y0, z0 + 0.15)]
            g.poly(q[::s], 'solid', VERM)
            for h0, th in ((1.35, 0.2), (0.75, 0.1)):
                g.tube([(s * W, y0, z0 + h0), (s * W, y1, z1 + h0)], th * 0.6, 5, col=VERM)
            if k % 2 == 0:
                g.box(s * W, y0, z0, 0.3, 0.3, 1.6, col=VERM)
                g.cyl(s * W, y0, z0 + 1.6, 0.24, 0.1, 0.35, 6, col=GILT)
    mesh('bridge', g)
    put('bridge', 0, 101.2, 0)
    put('bridge', 0, -101.2, 0)
    put('bridge', 91, -4, 0, math.pi / 2)
    put('bridge', -91, 2, 0, math.pi / 2)

    # ---- the trees
    blossom('sk0', 51, 11.0, 5.4, 7, 22, 3.1, 0xd76f98, 0xffdbe6)
    blossom('sk1', 52, 9.0, 4.8, 6, 22, 2.8, 0xe08bab, 0xfff0f4)
    blossom('sk2', 53, 13.0, 6.2, 8, 22, 3.5, 0xc95c8c, 0xffc9da)
    blossom('sk3', 54, 9.5, 4.8, 6, 20, 2.8, 0xb03a72, 0xff94bd)
    blossom('weep', 55, 12.0, 4.4, 5, 16, 2.6, 0xc8608f, 0xffd0df, 90)
    broad('maple', 56, 9.0, 4.2, 7, 22, 2.8, 'broad', 0x4f7a24, 0xc2d65a, 0x4a3a30, 0.28)
    g = G()  # a clipped pine: flat clouds of needles on a crooked trunk
    P = [(0, 0, -0.2), (0.9, 0.2, 2.4), (-0.3, 0.6, 4.6), (0.7, 0.1, 7.0)]
    g.tube(P, [0.36, 0.3, 0.24, 0.14], 7, col=lin(0x5a4636, 0.05))
    for k, (x, y, z_, w) in enumerate(((2.9, 0.6, 3.0, 2.0), (-2.6, 1.0, 4.4, 2.1), (1.9, -1.6, 5.4, 1.7), (-0.8, 2.0, 6.0, 1.5), (0.7, 0.1, 7.6, 2.0))):
        rock(g, (x, y, z_), (w * 1.25, w * 1.15, w * 0.52), 60 + k, 2, lin(0x173a20, LEAFY), lin(0x5b8a3a, LEAFY), 0.3, flat=-w * 0.22, soft=0.75)
        g.tube([(P[2][0], P[2][1], z_ - 1.2), (x, y, z_ - 0.2)], 0.1, 4, col=lin(0x5a4636, 0.05))
    mesh('pine', g)
    placed = []

    def free(x, y, gap, o0):
        o = max(abs(x) - HX, abs(y) - HY, (abs(x) + abs(y) - HC) * 0.7071)
        if o < o0 or 41.5 < o < 58.5 or abs(x) < 9 and abs(y) < 130 or abs(x) < 19 and abs(y) < 82 or abs(y) < 10 and 74 < abs(x) < 104:
            return False
        if math.hypot(abs(x) - 58, abs(y) - 46) < 6.5 or abs(x) < 62 and 114 < y < 186 or math.hypot(x + 48, y + 128) < 18 or math.hypot(x - 50, y + 122) < 20:
            return False
        return all(math.hypot(x - a, y - b) > gap for a, b in placed)

    def scatter(names, count, d0, d1, gap, o0, s0, s1):
        got = tries = 0
        while got < count and tries < 9000:
            tries += 1
            a, d = r.random() * TAU, math.sqrt(r.uniform(d0 * d0, d1 * d1))
            x, y = math.cos(a) * d, math.sin(a) * (d + 8)
            if free(x, y, gap, o0):
                placed.append((x, y))
                got += 1
                put(names[r.randrange(len(names))], x, y, 0, r.random() * TAU, r.uniform(s0, s1))
    # (a double row right round the ground, as an avenue; then groves out past the moat)
    k = 0
    for o, step in ((22.5, 9.6), (33.5, 11.5)):
        for x, y, a in ring(o, step, 0.4):
            k += 1
            if not free(x, y, 7.2, 20):
                continue
            placed.append((x, y))
            put(('sk0', 'sk1', 'weep', 'sk2', 'sk3', 'sk1', 'sk0', 'pine')[k * 3 % 8], x + r.uniform(-0.7, 0.7), y + r.uniform(-0.7, 0.7), 0, r.random() * TAU, r.uniform(1.25, 1.55) if o < 30 else r.uniform(1.5, 1.95))
    scatter(['sk0', 'sk2', 'sk1', 'sk3', 'sk2', 'maple', 'pine'], 62, 104, 190, 9.5, 58.5, 1.05, 1.6)
    scatter(['azalea0', 'azalea1', 'azalea0'], 46, 60, 100, 2.6, 19, 0.9, 1.7)

    # ---- further off: hills clouded with blossom and pine; ridges in the haze; and the mountain
    for k in range(4):
        g = G()
        q = random.Random(90 + k)
        for j in range(5):
            a, d = j * 2.4, 6.5 * math.sqrt(j)
            c0, c1 = ((0xb0567e, 0xffd3e0), (0x2f5426, 0x9ab552), (0xc06a90, 0xffe4ec), (0x3a6230, 0xa9c060))[(j * 2 + k) % 4]
            rock(g, (math.cos(a) * d, math.sin(a) * d, 5 + q.uniform(-1, 2)), (7.5, 7.5, 6.2), 130 + k * 7 + j, 2, lin(c0, LEAFY), lin(c1, LEAFY), 0.5, flat=-6.0, soft=0.9)
            sprays(g, q, (math.cos(a) * d, math.sin(a) * d, 5), 7.6, 6.4, 'cherry' if c0 in (0xb0567e, 0xc06a90) else 'broad', lin(c0), lin(c1), 24)
        mesh(f'far_grove{k}', g)
    for k in range(64 if LOW else 90):
        a = k * 2.39996
        d = 196 + 200 * math.sqrt((k + 0.5) / 90)
        put(f'far_grove{k % 4}', math.cos(a) * d, math.sin(a) * d, max(0, d - 230) * 0.07, r.random() * TAU, r.uniform(1.0, 1.9))
    g = G()
    n = 60 if LOW else 120
    for R0, R1, H0, seed, c0, c1 in ((420, 560, 46, 3.1, 0x3f6a45, 0x7f9f70), (640, 860, 92, 8.4, 0x4d6f78, 0x7c97a0)):
        hg = lambda a: H0 * (0.55 + 0.9 * max(-0.4, NZ.noise(Vector((math.cos(a) * 2.6, math.sin(a) * 2.6, seed)))) + 0.3 * NZ.noise(Vector((math.cos(a) * 9, math.sin(a) * 9, seed))))
        for k in range(n):
            a0, a1 = k / n * TAU, (k + 1) / n * TAU
            for (ra, fa), (rb, fb) in (((R0, 0.0), ((R0 + R1) / 2, 0.6)), (((R0 + R1) / 2, 0.6), (R1, 1.0))):
                P = lambda a, rr, f: (math.cos(a) * rr, math.sin(a) * rr, hg(a) * f - 3 * (f == 0))
                q = [P(a1, ra, fa), P(a0, ra, fa), P(a0, rb, fb), P(a1, rb, fb)]
                g.poly(q, 'solid', [(*blend(lin(c0), lin(c1), f), LEAFY) for f in (fa, fa, fb, fb)])
    mesh('far_ridges', g)
    put('far_ridges')
    g = G()  # (the mountain: a long concave sweep up to a broken crown, snow lying down its gullies)
    n, m = (64, 13) if LOW else (120, 22)
    MR, MH = 640.0, 330.0

    def peak(a, t):
        rr = MR * (1 - t) ** 1.0
        zz = MH * (0.18 * t + 0.82 * t ** 2.3)
        gul = NZ.noise(Vector((math.cos(a) * 5.5, math.sin(a) * 5.5, 2.0))) + 0.6 * NZ.noise(Vector((math.cos(a) * 13, math.sin(a) * 13, t * 2)))
        return Vector((math.cos(a) * (rr * (1 + 0.05 * gul) + 30), math.sin(a) * (rr * (1 + 0.05 * gul) + 30), zz + (7 * NZ.noise(Vector((math.cos(a) * 3, math.sin(a) * 3, 7.0))) if t > 0.97 else 0) - 4)), gul
    for k in range(n):
        a0, a1 = k / n * TAU, (k + 1) / n * TAU
        if math.sin((a0 + a1) / 2) < -0.6:
            continue  # (its far side)
        for j in range(m):
            t0, t1 = j / m, (j + 1) / m
            Q = [peak(a0, t0), peak(a1, t0), peak(a1, t1), peak(a0, t1)]

            def pc(v):
                p, gu = v
                s = min(1, max(0, (p.z / MH - 0.56 + 0.34 * gu) * 8))
                base = blend(lin(0x44607a), lin(0x6f7f99), min(1, p.z / MH * 1.6))
                return (*blend(base, lin(0xffffff), s), 0)
            g.poly([v[0][:] for v in Q], 'solid', [pc(v) for v in Q])
    mesh('far_fuji', g)
    put('far_fuji', 330, -960, 0, 0.3, 1.22)

    # ---- what the game flies itself: a great koi, laid out straight (see render/spirits.ts: x runs back from its
    # nose as a share of its length, y and z are metres out; colour r what it is, b how far out along a fin)
    g = G()
    g.whole = True
    HL = lambda s: 1.5 * HL0(s)
    HL0 = lambda s: (0.35 + 2.15 * math.sin(math.pi * min(1, s / 0.62) * 0.5) ** 0.8) if s < 0.31 else 0.42 + (2.24 - 0.42) * math.cos(math.pi * 0.5 * min(1, (s - 0.31) / 0.5)) ** 1.15
    WD = lambda s: HL(s) * (0.86 if s < 0.3 else 0.86 - 0.5 * min(1, (s - 0.3) / 0.5))
    n, m = (22, 9) if LOW else (40, 16)
    for i in range(n):
        for j in range(m):
            Q, Nn, uu = [], [], []
            for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                s = 0.82 * (a / n) ** 1.25
                an = b / m * TAU
                Q.append((s, math.cos(an) * WD(s), math.sin(an) * HL(s) - 0.12 * HL(s)))
                Nn.append((-0.9 if a == 0 else 0.0, math.cos(an), math.sin(an)))
                uu.append((s * 27, b / m))
            g.poly(Q[::-1], 'holo', (0.0, 0, 0, 1), uu[::-1], False, Nn[::-1])

    def fin(P, mu, mv, nr):
        mu, mv = (max(2, mu // 2), max(2, mv // 2)) if LOW else (mu, mv)
        for i in range(mu):
            for j in range(mv):
                C = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))
                g.poly([P(a / mu, b / mv) for a, b in C], 'holo', [(0.7, 0, a / mu, 1) for a, b in C], [(a / mu, b / mv) for a, b in C], False, [nr] * 4)
    fin(lambda u, v: (0.79 + u * (0.30 * (0.5 + 0.5 * abs(2 * v - 1) ** 0.8)), 0.35 * math.sin(u * 3 + v * 5) * u, (2 * v - 1) * (0.6 + 6.2 * u ** 0.85)), 8, 12, (0, 1, 0))
    fin(lambda u, v: (0.25 + v * 0.34 + u * (0.07 + 0.05 * v), 0.2 * math.sin(v * 6) * u, HL(0.25 + v * 0.34) * 0.86 + u * 3.6 * (1 - 0.55 * v) * min(1, 0.45 + v * 4)), 5, 12, (0, 1, 0))
    fin(lambda u, v: (0.6 + v * 0.1 + u * 0.12, 0.15 * u * math.sin(v * 4), -HL(0.6 + v * 0.1) - u * 1.7 * (1 - 0.4 * v)), 4, 5, (0, 1, 0))
    for s in (-1, 1):
        fin(lambda u, v: (0.2 + v * 0.055 + u * (0.05 + 0.13 * v), s * (WD(0.21) * 0.88 + u * (6.4 - 2.6 * v)), -1.4 - u * 1.5 - 0.3 * math.sin(v * 5) * u), 6, 7, (0, 0.2 * s, 1))
        fin(lambda u, v: (0.46 + v * 0.045 + u * (0.04 + 0.08 * v), s * (WD(0.47) * 0.6 + u * (3.3 - 1.2 * v)), -2.6 - u * 1.3), 4, 4, (0, 0.2 * s, 1))
        for (sx, zz, ln) in ((0.018, -0.55, 0.05), (0.03, -0.75, 0.035)):
            y0 = s * WD(sx) * 0.75
            P = [(sx, y0, zz), (sx + ln * 0.3, y0 + s * 0.8, zz - 0.5), (sx + ln, y0 + s * 1.2, zz - 0.8)]
            for a_, b_ in zip(P, P[1:]):
                g.poly([a_, b_, (b_[0], b_[1], b_[2] + 0.1), (a_[0], a_[1], a_[2] + 0.16)], 'holo', (0.9, 0, 0, 1), [(0, 0)] * 4, False, [(0, s, 0.3)] * 4)
        for rr, uu_, off in ((0.36, 0.9, 0.05), (0.23, 0.1, 0.1)):
            sx = 0.062
            C = [(sx + math.cos(k / 10 * TAU) * rr / 27, s * (WD(sx) * 0.95 + off), 0.5 + math.sin(k / 10 * TAU) * rr) for k in range(10)]
            g.poly(C, 'holo', (1.0, 0, 0, 1), [(uu_, 0)] * 10, False, [(0, s, 0.2)] * 10)
    mesh('koi', g)
    put('koi', 0, 0, -500)

    # ---- and a crane, neck out (nose along +y)
    g = G()
    g.whole = True
    WH, BK, RD = lin(0xffffff, 0.1), lin(0x15161c, 0.1), lin(0xc8261c, 0.1)
    loft(g, [oval((0, y, z_), a, b, (1, 0, 0), (0, 0, 1), 6) for y, a, b, z_ in ((0.42, 0.03, 0.035, 0.03), (0.2, 0.085, 0.09, 0.01), (-0.12, 0.09, 0.09, 0.0), (-0.4, 0.03, 0.03, 0.02))], 'solid', WH)
    g.tube([(0, 0.4, 0.03), (0, 0.72, 0.05), (0, 0.98, 0.06)], [0.032, 0.022, 0.026], 5, col=BK)
    g.tube([(0, 0.98, 0.06), (0, 1.2, 0.05)], [0.02, 0.004], 4, col=RD)
    g.tube([(0, -0.38, 0.0), (0, -0.98, -0.01)], 0.013, 4, col=BK)
    for s in (-1, 1):
        for q_, c in (([(s * 0.06, 0.2, 0.04), (s * 0.55, 0.28, 0.06), (s * 0.55, -0.08, 0.05), (s * 0.06, -0.16, 0.03)], [WH] * 4), ([(s * 0.55, 0.28, 0.06), (s * 1.25, 0.1, 0.05), (s * 1.12, -0.1, 0.05), (s * 0.55, -0.08, 0.05)], [WH, BK, BK, BK])):
            k = 1 if s < 0 else -1
            g.poly(q_[::k], 'solid', c[::k], None, False, [(0, 0, 1)] * 4)
            g.poly(q_[::-k], 'solid', c[::-k], None, False, [(0, 0, -1)] * 4)
    mesh('crane', g)
    put('crane', 0, 0, -600)
