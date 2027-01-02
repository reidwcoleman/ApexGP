# Mist Temple, run by boostmaps.py (which this shares everything with, and boostfar.py's helpers): a stone island of a
# pitch in a dark lake, a bridge arched over each goal; two crescents of stone stands with a gorge and its falls between
# them, halls and pagodas along their tops, a great gate on the open side, and karst towers standing out of the mist at
# sundown. The water and the cloud beyond it are the ground's (places.ts: GROUND_TEMPLE), 2.6 m below the pitch.
VERM, VERM2, INK = lin(0xb3241c, 0.35), lin(0x6e1716, 0.25), lin(0x1c1a26, 0.35)
PLAS, TILE, GILT = lin(0xd9c4b4, 0.12), lin(0x8b8490, 0.3), lin(0xd99a3c, 0.85)
GR, GR2, GR3 = lin(0x9a868a, 0.07), lin(0x7a686f, 0.07), lin(0x463f4a, 0.07)
FLAG = lin(0x8a777e, 0.0902)                  # (paving: the shader lays the slabs)
TREADC, LIP, RISE = lin(0x7b7188, 0.2), lin(0xbdb2c9, 0.2), lin(0x4c4456, 0.2)
LAMP = (1.0, 0.56, 0.2)
WL = -2.6


def tone(c, k):
    return (c[0] * k, c[1] * k, c[2] * k, c[3])


def roof(g, x, y, z, w, d, over, h, tw, td, col=TILE, trim=INK, lift=1.7, rows=None, ridge=True):
    """a tiled roof over a w x d storey: eaves out by `over` and turned up at the corners, sweeping up to tw x td"""
    n = rows or (4 if LOW else 12)
    m = 2 if LOW else 4
    X0, Y0, X1, Y1 = w / 2 + over, d / 2 + over, tw / 2, td / 2
    P = lambda t, a, b: (X0 + (X1 - X0) * t, Y0 + (Y1 - Y0) * t)

    def at(side, t, u):
        X, Y = X0 + (X1 - X0) * t, Y0 + (Y1 - Y0) * t
        zz = z + h * (0.35 * t + 0.65 * t * t) + lift * abs(u) ** 3 * (1 - t) ** 2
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
            g.poly([(x + c0[0], y + c0[1], z - 0.1), (x + c1[0], y + c1[1], z - 0.1), (b - e)[:], (a - e)[:]], 'solid', VERM2)
    if ridge:
        for sx in (-1, 1):
            for sy in (-1, 1):
                p = [(x + sx * (X0 + (X1 - X0) * t), y + sy * (Y0 + (Y1 - Y0) * t), z + 0.12 + h * (0.35 * t + 0.65 * t * t) + lift * (1 - t) ** 2) for t in ((0, 0.5, 1) if LOW else (0, 0.25, 0.5, 0.75, 1))]
                g.tube(p, 0.2, 5, col=INK)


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
            g.box(x + a, y + b, z, ww, 0.24, h, col=VERM2, rot=rot, bottom=True)
            if s in sides:
                g.box(x + a, y + b, z + 0.14, ww - 0.3, 0.32, h - 0.28, 'glow', L_(LAMP, 0.32), rot=rot)


def blossom(name, seed, H, W, blobs, per, size, lo, hi, weep=0, air=1.0):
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
    C = [(c, rr * (air if k else air * 0.8), f) for k, (c, rr, f) in enumerate(C)]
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



def edge(a, k):
    """a point of the stands: a the angle round the ground (degrees, from the open side), k metres out from the water's edge"""
    t = math.radians(a)
    return Vector((math.cos(t) * (80 + k), math.sin(t) * (90 + k), 0))


def sweep(g, a0, a1, step, prof, flip=False, m='solid', uv=False):
    """a profile [(k, z, colour of the face to the next)] swept round the ground"""
    n = max(1, round((a1 - a0) / (step * (2 if LOW else 1))))
    for i in range(n):
        p, q = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
        for (k0, z0, c), (k1, z1, _) in zip(prof, prof[1:]):
            if c is None:
                continue
            A, B, C, D = edge(p, k0), edge(q, k0), edge(q, k1), edge(p, k1)
            A.z = B.z = z0
            C.z = D.z = z1
            P = [v[:] for v in (B, A, D, C)]
            g.poly(P[::-1] if flip else P, m, c)


def crenels(g, a0, a1, k, z, h=1.1, w=1.5, gap=2.9, col=None):
    """a parapet and its battlements"""
    sweep(g, a0, a1, 3, [(k, z - 0.1, GR2), (k, z + h * 0.55, GR), (k + 0.9, z + h * 0.55, GR2), (k + 0.9, z, None)], False)
    R = 85 + k
    n = int(math.radians(a1 - a0) * R / (gap * (2 if LOW else 1)))
    for i in range(n):
        a = a0 + (a1 - a0) * (i + 0.5) / n
        p = edge(a, k + 0.45)
        g.box(p.x, p.y, z + h * 0.5, w * (1.6 if LOW else 1), 1.0, h * 0.75, col=col or GR, rot=math.radians(a) + math.pi / 2)


# the bowl's own line (tools: a camera solved from a picture of the real arena): s metres along the lake's wall from the
# middle of the gorge (+ toward orange), k out from it. Straight across the gorge, a quarter round each side, then
# straight behind the goals; the whole of it stands DY toward orange
XW, YW, RW, DY = 65.7, 97.0, 57.0, 10.0
SA, SB = YW - RW, YW - RW + RW * math.pi / 2


def E2(s, k, z=0.0):
    a, q = abs(s), 1 if s >= 0 else -1
    if a < SA:
        return Vector((-XW - k, q * a + DY, z))
    if a < SB:
        t = (a - SA) / RW
        return Vector((-XW + RW - math.cos(t) * (RW + k), q * (SA + math.sin(t) * (RW + k)) + DY, z))
    return Vector((-XW + RW + a - SB, q * (YW + k) + DY, z))


def F2(s):
    """the turn that faces -y in over the lake there"""
    a, q = abs(s), 1 if s >= 0 else -1
    t = min(max(a - SA, 0) / RW, math.pi / 2)
    return math.atan2(math.cos(t), q * math.sin(t))


def cuts2(a0, a1, step):
    step *= 2.2 if LOW else 1
    out = []
    for b0, b1 in ((a0, min(a1, -SB)), (max(a0, -SB), min(a1, -SA)), (max(a0, -SA), min(a1, SA)), (max(a0, SA), min(a1, SB)), (max(a0, SB), a1)):
        if b1 - b0 > 0.3:
            bend = SA < abs((b0 + b1) / 2) < SB
            n = max(1, round((b1 - b0) / (step if bend else step * 4)))
            out += [(b0 + (b1 - b0) * i / n, b0 + (b1 - b0) * (i + 1) / n) for i in range(n)]
    return out


def sweep2(g, a0, a1, step, prof, m='solid'):
    for p, q in cuts2(a0, a1, step):
        for (k0, z0, c), (k1, z1, _) in zip(prof, prof[1:]):
            if c is not None:
                g.poly([E2(p, k0, z0)[:], E2(q, k0, z0)[:], E2(q, k1, z1)[:], E2(p, k1, z1)[:]], m, c)


def paved(g, r, a0, a1, k0, k1, z):
    """a walk of big slabs"""
    for p, q in cuts2(a0, a1, 5.0):
        g.poly([E2(p, k0, z)[:], E2(q, k0, z)[:], E2(q, k1, z)[:], E2(p, k1, z)[:]], 'solid', FLAG)


def crenels2(g, a0, a1, k, z, h=1.5):
    """a parapet, and the long round-backed blocks along it"""
    sweep2(g, a0, a1, 4, [(k, z - 0.1, GR2), (k, z + h * 0.5, GR), (k + 1.0, z + h * 0.5, GR2), (k + 1.0, z - 0.1, None)])
    for p, q in cuts2(a0, a1, 1.0 if not LOW else 1.0):
        arc = SA < abs(p + q) / 2 < SB
        L = (q - p) * (1 + k / RW if arc else 1)
        n = max(1, round(L / (5.6 if not LOW else 11.2)))
        for i in range(n):
            a = p + (q - p) * (i + 0.5) / n
            v, t = E2(a, k + 0.5), F2(a)
            w = L / n * 0.62
            g.box(v.x, v.y, z + h * 0.5, w, 1.15, h * 0.42, col=GR, rot=t)
            if not LOW:
                g.box(v.x, v.y, z + h * 0.92, w * 0.96, 0.7, h * 0.2, col=tone(GR, 1.12), rot=t)


def hall(nm, w, d, n, h=5.6, tc=None, col=TILE, shrink=3.6, over=3.0, base=5.0):
    """a timber hall: storeys of red posts and lit lattice, each with its balcony and its swept tiled roof. Its front at -y"""
    g = G()
    g.box(0, 0, -14, w + 7, d + 7, 14 + base - 1, col=GR2)
    g.box(0, 0, base - 1, w + 8, d + 8, 1.0, col=GR)
    z = base
    for k in range(n):
        W, D = w - k * shrink, d - k * shrink
        g.box(0, 0, z, W, D, h, col=PLAS)
        g.box(0, 0, z, W + 0.3, D + 0.3, 0.9, col=VERM2)
        g.box(0, 0, z + h - 1.0, W + 0.3, D + 0.3, 1.0, col=VERM2)
        nx = max(3, round(W / 4.2))
        ny = max(3, round(D / 4.2))
        for s in range(4):
            if LOW and s == 2:      # (its back, which no one sees)
                continue
            L, q, m = (W, D, nx) if s % 2 == 0 else (D, W, ny)
            for i in range(m + 1):
                u = (i / m - 0.5) * L
                a, b = [(u, -q / 2), (q / 2, u), (-u, q / 2), (-q / 2, -u)][s]
                g.cyl(a, b, z, 0.36, 0.34, h, 7, col=VERM, cap=False)
            for i in range(m):
                u = ((i + 0.5) / m - 0.5) * L
                a, b = [(u, -q / 2), (q / 2, u), (-u, q / 2), (-q / 2, -u)][s]
                g.box(a, b, z + 1.3, L / m - 1.3, 0.3, h - 2.7, col=VERM2, rot=s * math.pi / 2, bottom=True)
                on = (i * 7 + s * 3 + k * 5) % 7 == 0
                g.box(a, b, z + 1.5, L / m - 1.8, 0.4, h - 3.1, 'glow' if on else 'solid', L_(LAMP, 0.08) if on else tone(PLAS, 0.44 + 0.08 * ((i + k) % 3)), rot=s * math.pi / 2)
                if s != 2 and not (LOW and i % 2):
                    a2, b2 = [(u, -q / 2 - 1.3), (q / 2 + 1.3, u), (-u, q / 2 + 1.3), (-q / 2 - 1.3, -u)][s]
                    g.box(a2, b2, z + h - 1.15, 0.5, 0.5, 0.6, 'glow', L_((1.0, 0.42, 0.1), 0.5), bottom=True)
                if not LOW:
                    for v in (-0.25, 0.25):
                        du = v * (L / m - 1.8)
                        a2, b2 = [(u + du, -q / 2), (q / 2, u + du), (-u - du, q / 2), (-q / 2, -u - du)][s]
                        g.box(a2, b2, z + 1.5, 0.12, 0.5, h - 3.1, col=VERM2, rot=s * math.pi / 2)
            # (the balcony: a pale rail on posts)
            o = 1.5
            a, b = [(0, -q / 2 - o), (q / 2 + o, 0), (0, q / 2 + o), (-q / 2 - o, 0)][s]
            g.box(a, b, z + 1.0, L + o * 2, 0.16, 0.2, col=lin(0xd8cfd6, 0.2), rot=s * math.pi / 2, bottom=True)
            g.box(a, b, z + 0.1, L + o * 2, 0.1, 0.62, col=lin(0xa79aa6, 0.2), rot=s * math.pi / 2, bottom=True)
        g.box(0, 0, z - 0.35, W + 3.4, D + 3.4, 0.45, col=VERM2, bottom=True)
        last = k == n - 1
        W2, D2 = W - shrink + 1.0, D - shrink + 1.0
        if last:
            roof(g, 0, 0, z + h, W, D, over + 0.6, min(W, D) * 0.46, W * 0.56, 0.5, col=col, lift=2.3, rows=8 if LOW else 30)
            zt = z + h + min(W, D) * 0.46
            g.box(0, 0, zt - 0.3, W * 0.56 + 1.0, 0.9, 1.1, col=INK)
            for s in (-1, 1):
                g.tube([(s * W * 0.28, 0, zt), (s * (W * 0.28 + 1.0), 0, zt + 1.3), (s * (W * 0.28 + 0.5), 0, zt + 2.7)], [0.5, 0.4, 0.1], 5, col=INK)
        else:
            roof(g, 0, 0, z + h, W, D, over, 2.7, W2, D2, col=col, lift=2.0, rows=8 if LOW else 30)
        z += h + 2.3
    mesh(nm, g)


def pagoda(nm, w, n, h=4.6, col=TILE):
    """a slender tower of tiled storeys, a spire on top"""
    g = G()
    g.box(0, 0, -10, w + 5, w + 5, 11, col=GR2)
    z = 1.0
    for k in range(n):
        W = w * (1 - 0.115 * k)
        g.box(0, 0, z, W * 0.8, W * 0.8, h, col=PLAS)
        g.box(0, 0, z, W + 1.0, W + 1.0, 0.35, col=VERM2, bottom=True)
        for s in range(4):
            if LOW and s == 2:
                continue
            c, d = math.cos(s * math.pi / 2), math.sin(s * math.pi / 2)
            T = lambda u, v: (u * c - v * d, u * d + v * c)
            for u in (-0.48, -0.17, 0.17, 0.48):
                a, b = T(u * W, -W * 0.48)
                g.cyl(a, b, z, 0.3, 0.28, h, 6, col=VERM, cap=False)
            a, b = T(0, -W * 0.5)
            g.box(a, b, z + 0.9, W + 0.6, 0.14, 0.2, col=VERM, rot=s * math.pi / 2, bottom=True)
            for u in (-0.24, 0.0, 0.24):
                a, b = T(u * W, -W * 0.4)
                on = (s + k) % 2 == 1 and u > 0.1
                g.box(a, b, z + 1.1, W * 0.19, 0.3, h - 2.0, 'glow' if on else 'solid', L_((1.0, 0.5, 0.4), 0.07) if on else tone(PLAS, 0.17), rot=s * math.pi / 2)
        N = w * (1 - 0.115 * (k + 1)) + 0.6
        if k < n - 1:
            roof(g, 0, 0, z + h, W, W, 3.6, 2.3, N, N, col=col, lift=2.4, rows=6 if LOW else 18)
        else:
            roof(g, 0, 0, z + h, W, W, 3.4, W * 0.5, 0.6, 0.6, col=col, lift=2.0, rows=4 if LOW else 12)
            zt = z + h + W * 0.5
            g.tube([(0, 0, zt - 0.4), (0, 0, zt + 2.0), (0, 0, zt + 5.0)], [0.55, 0.3, 0.06], 7, col=GILT)
            for e in (1.2, 2.2, 3.1):
                g.ball(0, 0, zt + e, 0.62 - e * 0.1, 8, 5, col=GILT, sz=0.6)
        z += h + 1.5
    mesh(nm, g)


def temple():
    r = random.Random(11)
    global RKB, RKT, MSS
    RKB, RKT, MSS = lin(0x54383f, 0.0431), lin(0xa87a7c, 0.0431), lin(0x7a7444, 0.0431)
    # the fans: eggs, as the real thing's are (alpha 0.7 tells the shader; see people, world.ts)
    for nm in ('person_a', 'person_b'):
        g = G()
        g.whole = True
        g.ball(0, 0, 0.62, 0.43, 7, 5, col=(1, 1, 1, 0.7), sz=1.35)
        for f in range(len(g.m)):
            g.m[f] = 'people'
        mesh(nm, g)
        put(nm, 0, 0, -300)

    # ---- the island: paving round the walls, out behind each goal, its stone side down into the water, a balustrade
    g = G()
    DK = lin(0x8d80a0, 0.2)
    # (from the walls' octagon out to a long round-cornered edge, as the real one's)
    N_ = 44 if LOW else 112
    def ray_in(t, f):
        lo, hi = 20.0, 90.0
        c, e = math.cos(t), math.sin(t)
        for _ in range(26):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if f(abs(c * m), abs(e * m)) < 0 else (lo, m)
        return (c * lo, e * lo)
    oc = lambda o: (lambda x, y: max(x - HX - o, y - HY - o, (x + y - HC) * 0.7071 - o))
    def rr_(X, Y, rad):
        return lambda x, y: math.hypot(max(x - X + rad, 0), max(y - Y + rad, 0)) + min(max(x - X + rad, y - Y + rad), 0) - rad
    ANG = [2 * math.pi * i / N_ + 0.02 for i in range(N_)]
    A, K_, B, B2 = [[ray_in(t, f) for t in ANG] for f in (oc(0.3), oc(1.3), rr_(49.5, 62.5, 17.0), rr_(50.1, 63.1, 17.4))]
    RIM = lin(0x6e4a52, 0.07)
    for i in range(N_):
        j = (i + 1) % N_
        E = 2 if LOW else 3
        # the dark kerb at the foot of the walls (let down across the goals), the lilac walk, its rim down into the water
        kz = -0.05 if abs(A[i][1]) > 50 and min(abs(A[i][0]), abs(A[j][0])) < 11 else 0.75
        g.poly([(*A[i], kz), (*K_[i], kz), (*K_[j], kz), (*A[j], kz)], 'solid', tone(RIM, 0.9))
        g.poly([(*K_[i], -0.06), (*K_[j], -0.06), (*K_[j], kz), (*K_[i], kz)], 'solid', RIM)
        for e in range(E):
            f = lambda P_, Q_, t: (P_[0] + (Q_[0] - P_[0]) * t, P_[1] + (Q_[1] - P_[1]) * t)
            g.poly([(*f(K_[i], B[i], e / E), -0.06), (*f(K_[i], B[i], (e + 1) / E), -0.06), (*f(K_[j], B[j], (e + 1) / E), -0.06), (*f(K_[j], B[j], e / E), -0.06)], 'solid', tone(DK, 0.82 + 0.26 * r.random()))
        g.poly([(*B[i], 0.3), (*B2[i], 0.3), (*B2[j], 0.3), (*B[j], 0.3)], 'solid', tone(RIM, 1.1))
        g.poly([(*B2[i], WL - 1), (*B2[j], WL - 1), (*B2[j], 0.3), (*B2[i], 0.3)], 'solid', RIM)
        g.poly([(*B[j], -0.06), (*B[i], -0.06), (*B[i], 0.3), (*B[j], 0.3)], 'solid', RIM)
    mesh('island', g)
    put('island')
    for nm, tc in (('post_b', (0.35, 0.72, 1.0)), ('post_o', (1.0, 0.5, 0.3))):
        g = G()
        g.box(0, 0, -0.06, 0.7, 0.7, 0.5, col=GR)
        g.box(0, 0, 0.44, 0.4, 0.4, 2.5, 'glow', L_(tc, 0.3))
        g.box(0, 0, 2.94, 0.62, 0.62, 0.25, 'glow', L_((1.0, 0.86, 0.7), 0.7))
        mesh(nm, g)
    f = rr_(48.2, 61.2, 16.0)
    n = 62
    for i in range(n):
        x, y = ray_in(2 * math.pi * (i + 0.5) / n, f)
        if abs(y) < 53 and not (x < 0 and abs(y - 8) < 27) and i % 4 != 3:
            put('post_b' if y < 0 else 'post_o', x, y, 0, math.atan2(y, x))
            if i % 2:
                empty('pool', x * 0.97, y * 0.97, 0)

    # ---- the bridges: one arched over each goal, painted along its rim in the team's colour
    for nm, tc in (('bridge_b', TB), ('bridge_o', TO)):
        g = G()
        n = 14 if LOW else 36
        X1, y0, y1 = 31.0, 52.6, 61.6
        top = lambda x: 0.5 + 11.9 * max(0, 1 - (x / X1) ** 2) ** 1.15
        und = lambda x: 10.9 * math.sqrt(max(0, 1 - (x / 14.6) ** 2)) if abs(x) < 14.6 else -0.1
        for i in range(n):
            # (corner for corner with the arch's feet)
            u0, u1 = -X1 + 2 * X1 * i / n, -X1 + 2 * X1 * (i + 1) / n
            a0, a1, b0, b1 = und(u0), und(u1), top(u0), top(u1)
            g.poly([(u0, y0, a0), (u1, y0, a1), (u1, y0, b1), (u0, y0, b0)], 'solid', GR)
            g.poly([(u1, y1, a1), (u0, y1, a0), (u0, y1, b0), (u1, y1, b1)], 'solid', GR)
            # (its outer side shines in the team's colour from end to end)
            g.poly([(u1, y1 + 0.1, max(a1, b1 - 2.6)), (u0, y1 + 0.1, max(a0, b0 - 2.6)), (u0, y1 + 0.1, b0), (u1, y1 + 0.1, b1)], 'glow', L_((0.02, 0.1, 1.0) if tc is TB else (1.0, 0.12, 0.02), 0.34))
            g.poly([(u0, y0, b0), (u1, y0, b1), (u1, y1, b1), (u0, y1, b0)], 'solid', tone(DK, 0.88 if i % 2 else 0.98))
            if abs(u0 + u1) < 29:
                g.poly([(u0, y1, a0), (u1, y1, a1), (u1, y0, a1), (u0, y0, a0)], 'solid', GR3)
                g.poly([(u0, y0 - 0.12, a0), (u1, y0 - 0.12, a1), (u1, y0 - 0.12, a1 + 0.5), (u0, y0 - 0.12, a0 + 0.5)], 'glow', L_(tc, 0.2))
            for y, f in ((y0, -1), (y1, 1)):
                q = [(u0, y + f * 0.15, b0 - 0.35), (u1, y + f * 0.15, b1 - 0.35), (u1, y + f * 0.15, b1 + 0.15), (u0, y + f * 0.15, b0 + 0.15)]
                g.poly(q if f < 0 else q[::-1], 'glow', L_(tc, 0.12))
                if i % 2 == 0:
                    g.box(u0, y - f * 0.2, b0, 0.5, 0.5, 1.5, col=VERM if tc is TO else lin(0x24408f, 0.3))
                g.tube([(u0, y - f * 0.2, b0 + 1.2), (u1, y - f * 0.2, b1 + 1.2)], 0.15, 4, col=VERM if tc is TO else lin(0x24408f, 0.3))
                g.tube([(u0, y - f * 0.2, b0 + 0.6), (u1, y - f * 0.2, b1 + 0.6)], 0.1, 3, col=GR2)
        # two dragons of clouds carved along its face: rolling curls in a paler stone
        for s in (-1, 1):
            for k in range(3 if LOW else 6):
                x = s * (10.5 + k * 2.5)
                z = (top(x) + max(0, und(x))) / 2 + 0.2
                R_ = min(1.15, (top(x) - max(0, und(x))) * 0.34)
                if R_ < 0.25:
                    continue
                C = [(x + math.cos(t * 0.55) * R_ * (1 - t / 15) * s, y0 - 0.14, z + math.sin(t * 0.55) * R_ * (1 - t / 15)) for t in range(13)]
                g.tube(C, 0.14, 4, col=GILT if k % 2 else lin(0xc9b8c0, 0.2))
        g.ball(0, y0 - 0.3, 11.6, 0.75, 10, 6, 'glow', L_(tc, 0.8))
        mesh(nm, g)
    put('bridge_o')
    put('bridge_b', 0, 0, 0, math.pi)

    # ---- the stands. Measured off a picture of the real thing (camera solved from the boost pads): a wall out of the
    # water, a broad walk, a steep tier of benches, a rampart walk with platforms on it, a second tier, a wall on top
    def emblem(g, P, tc):
        """our own mark on a great banner, P(u, v) a point of it: a bolt in a ring of petals"""
        both_ = lambda q, c, m='glow': g.poly(q, m, c)
        C_ = (0.02, 0.17, 0.85) if tc is TB else (0.95, 0.16, 0.02)
        for v in range(6):
            a_, b_ = -1 + v / 3, -1 + (v + 1) / 3
            for h in range(8):
                u_, w_ = -1 + h / 4, -1 + (h + 1) / 4
                both_([P(u_, a_)[:], P(w_, a_)[:], P(w_, b_)[:], P(u_, b_)[:]], L_(C_, 0.3))
        W_ = L_((1.0, 0.82, 0.9), 0.4)
        n = 16 if LOW else 40
        rim = lambda a, o: (math.cos(a) * 0.84 * o, math.sin(a) * 0.84 * o)
        for k in range(n):
            a, b = k / n * TAU, (k + 1) / n * TAU
            o0, o1 = (0.9 + 0.1 * abs(math.cos(t * 4)) for t in (a, b))
            q = [P(*rim(a, o0), 0.25), P(*rim(b, o1), 0.25), P(*rim(b, o1 * 0.88), 0.25), P(*rim(a, o0 * 0.88), 0.25)]
            both_([v[:] for v in q], W_)
        for q in ([(-0.12, 0.56), (-0.36, -0.06), (0.02, -0.06), (0.16, 0.56)], [(0.36, 0.1), (-0.02, 0.1), (-0.16, -0.58)]):
            both_([P(x, y, 0.25)[:] for x, y in q], W_)
    LOWT, UPT = [], []
    M_ = 2 if LOW else 1
    K0, Z0, R0, D0, H0 = 18.0, 3.8, 16 // M_, 1.5 * M_, 1.05 * M_          # the lower tier: where it starts, rows, depth, rise
    K1, Z1 = K0 + R0 * D0, Z0 + R0 * H0                                    # 42, 20.6
    KW, ZW = 50.0, 22.0                                                    # the rampart walk, its second step
    K2, Z2, R1, D1, H1 = 56.0, 28.0, 28 // M_, 1.8 * M_, 0.74 * M_         # the upper tier
    K3, Z3 = K2 + R1 * D1, Z2 + R1 * H1                                    # 106, 48.7
    S0, S1, S2, S3 = 38.0, 137.0, 180.0, 214.0                             # where: the gorge; the upper tier's end; the lower's; the wall's
    for nm, tc, s in (('o', TO, 1), ('b', TB, -1)):
        g, gl = G(), G()
        S = lambda a0, a1, *r_, **k_: sweep2(g, *((a0, a1) if s > 0 else (-a1, -a0)), *r_, **k_)
        SG = lambda a0, a1, *r_, **k_: sweep2(g, *((a0, a1) if s > 0 else (-a1, -a0)), *r_, m='glow', **k_)
        Cr = lambda a0, a1, *r_, **k_: crenels2(g, *((a0, a1) if s > 0 else (-a1, -a0)), *r_, **k_)
        Pv = lambda a0, a1, k0, k1, z: paved(g, r, *((a0, a1) if s > 0 else (-a1, -a0)), k0, k1, z)
        # the wall in the water and the walk behind it
        S(S0 - 8, S3, 4, [(0, WL - 1, GR2), (0, 2.4, None)])
        Cr(S0 - 8, S3, 0, 2.4)
        SG(S0 - 8, S3, 4, [(-0.12, 0.5, L_(tc, 0.16)), (-0.12, 0.95, None)])
        Pv(S0 - 8, S3, 1.0, K0, 2.5)
        # the lower tier
        p = [(K0, 2.5, GR2), (K0, Z0, LIP)]
        for k in range(R0):
            p += [(K0 + k * D0 + 0.5 * M_ ** 0.5, Z0 + k * H0, TREADC), (K0 + (k + 1) * D0, Z0 + k * H0, RISE), (K0 + (k + 1) * D0, Z0 + (k + 1) * H0, LIP)]
        p[-1] = (K1, Z1, GR)
        p += [(K1 + 0.2, Z1 + 1.2, None)]
        S(S0, S2, 4, p)
        # the rampart, in two steps, each with its battlements
        Cr(S0 + 1, S1 + 1, K1 + 0.2, Z1 + 1.2)
        Pv(S0 + 1, S1 + 1, K1 + 1.3, KW, ZW - 0.2)
        S(S0 + 8, S1 + 1, 4, [(KW, ZW - 0.2, GR2), (KW, ZW + 2.6, None)])
        Cr(S0 + 8, S1 + 1, KW, ZW + 2.6)
        Pv(S0 + 8, S1 + 1, KW + 1.1, K2, ZW + 2.5)
        # the upper tier, and the wall along its top
        p = [(K2, ZW + 2.5, GR2), (K2, Z2, LIP)]
        for k in range(R1):
            p += [(K2 + k * D1 + 0.55 * M_ ** 0.5, Z2 + k * H1, TREADC), (K2 + (k + 1) * D1, Z2 + k * H1, RISE), (K2 + (k + 1) * D1, Z2 + (k + 1) * H1, LIP)]
        p[-1] = (K3, Z3, GR)
        p += [(K3, Z3 + 3.6, None)]
        S(S0 + 12, S1, 4, p)
        SG(S0 + 12, S1, 6, [(K3 - 0.15, Z3 + 1.5, L_(tc, 0.22)), (K3 - 0.15, Z3 + 2.3, None)])
        Cr(S0 + 12, S1, K3, Z3 + 3.6)
        S(S0 + 12, S1, 8, [(K3 + 1, Z3 + 3.6, GR), (K3 + 8, Z3 + 3.6, GR2), (K3 + 14, WL - 1, None)])
        # past the upper tier: the terrace the hall stands on
        S(S1, S2 + 20, 5, [(K1 + 0.2, Z1 + 1.2, GR), (K1 + 1.5, Z1 + 1.2, GR2), (K1 + 3, 27.0, None)])
        Cr(S1 + 2, S2 + 20, K1 + 3, 27.0)
        Pv(S1, S2 + 20, K1 + 4, 92, 27.0)
        S(S2, S3, 5, [(K0, 2.5, GR2), (K0, 9.0, GR), (K0 + 10, 12.0, GR2), (K1, Z1, None)])
        SG(S1, S2 + 20, 5, [(K1 + 2.9, 24.6, L_(tc, 0.2)), (K1 + 2.9, 25.4, None)])
        # walls down each open end
        for a, prof in ((S0, [(K0, Z0), (K1, Z1 + 1.2)]), (S0 + 12, [(K2, Z2), (K3, Z3 + 3.6)]), (S1, [(K2, Z2), (K3, Z3 + 3.6)]), (S2, [(K0, Z0), (K1, Z1 + 1.2)])):
            n = 4 if LOW else 9
            (ka, za), (kb, zb) = prof
            for j in range(n):
                k_ = ka + (kb - ka) * (j + 0.5) / n
                q = E2(a * s, k_)
                g.box(q.x, q.y, WL - 1, 2.6, (kb - ka) / n + 0.05, za + (zb - za) * (j + 1) / n + 1.5 - WL, col=GR2 if j % 2 else GR, rot=F2(a * s))
        # stairs up through them
        def steps(a, ka, za, n, D_, H_, w=2.8):
            t = F2(a * s)
            m_ = 1
            for k in range(n):
                q = E2(a * s, ka + (k + 0.5) * D_)
                g.box(q.x, q.y, za + k * H_ - 0.3, w, D_ + 0.02, H_ * 0.55 + 0.34, col=GR if k % 2 else GR2, rot=t)
            e_ = Vector((math.cos(t), math.sin(t), 0)) * (w / 2 + 0.3)
            for o in (-1, 1):
                A_, B_ = E2(a * s, ka) + e_ * o, E2(a * s, ka + n * D_) + e_ * o
                A_.z, B_.z = za + 1.0, za + n * H_ + 1.0
                g.tube([A_[:], B_[:]], 0.34, 4, col=GR2)
        cutL, cutU = (38, 50, 75, 88, 112, 124, 137, 152, 166, 180), (50, 64, 83, 102, 119.5, 137)
        for a in cutL[1:-1]:
            steps(a, K0, Z0, R0, D0, H0)
        for a in cutU[1:-1]:
            steps(a, K2, Z2, R1, D1, H1)
        # the fans, bench by bench between the stairs; the great banners laid over some
        for cuts, ka, za, n, D_, H_ in ((cutL, K0, Z0, R0, D0, H0), (cutU, K2, Z2, R1, D1, H1)):
            for a0, a1 in zip(cuts, cuts[1:]):
                ban = {(50, 75): 62.5, (88, 112): 100.0}.get((a0, a1)) if ka == K0 else None
                if ban:
                    def P(u, v, o=0.0, am=ban):
                        kk = 29.0 + 7.4 * v
                        q = E2((am + u * 9.0 * s) * s, kk)
                        q.z = Z0 + (kk - K0) * 0.7 + 1.5 + o
                        return q
                    emblem(gl, P, tc)
                if ka == K2 and a0 == 119.5:
                    n_ = n - (6 if not LOW else 3)     # (the war drums have the top of it)
                else:
                    n_ = n
                for k in range(n_ * M_):
                    kk = ka + (k + 0.45) * D_ / M_
                    bits = [(a0 + 1.6, a1 - 1.6)]
                    if ban and 20.6 < kk < 37.4:
                        bits = [(a0 + 1.6, ban - 9.4), (ban + 9.4, a1 - 1.6)]
                    for b0, b1 in bits:
                        m_ = max(1, round((b1 - b0) / 12))
                        for j in range(m_):
                            A_, B_ = E2((b0 + (b1 - b0) * j / m_) * s, kk), E2((b0 + (b1 - b0) * (j + 1) / m_) * s, kk)
                            q = (A_ + B_) / 2
                            if (B_ - A_).length > 1.5:
                                empty('crowd', q.x, q.y, za + (k // M_) * H_, math.atan2(B_.y - A_.y, B_.x - A_.x) + (math.pi if s > 0 else 0), ((B_ - A_).length, 1, 1))
        # platforms along the rampart, a parapet round each, a key pattern in the team's colour; a fire bowl on some
        for a, kc, zt, w, d, bowl in ((73, 46.5, 24.6, 17, 18, 0), (92, 49.5, 29.0, 17, 17, 1), (117, 48.5, 27.5, 15, 15, 0), (29, 50, 24.5, 20, 15, 0), (31, 75, 40.0, 22, 20, 0), (139, 60, 36.0, 9, 20, 0)):
            t = F2(a * s)
            q = E2(a * s, kc)
            T = lambda x, y: (q.x + x * math.cos(t) - y * math.sin(t), q.y + x * math.sin(t) + y * math.cos(t))
            g.box(q.x, q.y, WL if a < 50 else 8.0, w, d, zt - (WL if a < 50 else 8.0), col=GR2, rot=t, top=('solid', FLAG))
            for x, y, ww, dd in ((0, -d / 2 + 0.5, w, 1.0), (-w / 2 + 0.5, -d * 0.08, 1.0, d * 0.8), (w / 2 - 0.5, -d * 0.08, 1.0, d * 0.8), (-w * 0.36, d / 2 - 0.5, w * 0.28, 1.0), (w * 0.36, d / 2 - 0.5, w * 0.28, 1.0)):
                g.box(*T(x, y), zt, ww, dd, 1.5, col=GR, rot=t)
                g.box(*T(x, y), zt + 1.5, ww * 0.985, dd * 0.6, 0.4, col=tone(GR, 1.12), rot=t)
            for x, y, L, e in ((0, -d / 2 - 0.08, w, 0), (-w / 2 - 0.08, 0, d, -math.pi / 2), (w / 2 + 0.08, 0, d, math.pi / 2)):
                n = max(1, round(L / 4.4))
                for j in range(n):
                    v = (j + 0.5) / n * L - L / 2
                    x_, y_ = T(x + (v if e == 0 else 0), y + (0 if e == 0 else v))
                    LOWT.append((f'fret_{nm}', x_, y_, zt - 2.2, t + e, (L / n / 4.4, 1, 0.8)))
            if bowl:
                LOWT.append((f'bowl_{nm}', *T(0, 0), zt + 0.1, t + 0.5, 1.6))
        # the tower out in the water's edge with a pavilion on it
        q = E2(129 * s, 7.5)
        g.box(q.x, q.y, WL - 1, 15, 17, 8.7 - WL, col=GR2, rot=F2(129 * s), top=('solid', GR))
        LOWT.append(('kiosk', q.x, q.y, 5.2, F2(129 * s), 1.35))
        for j in range(3):
            q = E2(129 * s, -1.1)
            t = F2(129 * s)
            LOWT.append((f'fret_{nm}', q.x + math.cos(t) * (j - 1) * 4.6, q.y + math.sin(t) * (j - 1) * 4.6, 4.6, t, 1))
        LOWT.append(('kiosk', *E2(166 * s, K1 + 2)[:2], 20.5, F2(166 * s), 1.1))
        LOWT.append(('kiosk', *E2(135 * s, K3 + 1)[:2], Z3 + 2.6, F2(135 * s), 1.5))
        # the war drums, two rows of them at the top by the end of the tier
        for j in range(3):
            for e in range(2):
                q = E2((123.5 + j * 4.6 + e * 1.4) * s, K3 - 9.5 + e * 6.0)
                LOWT.append(('drum', q.x, q.y, Z3 - 5.0 + e * 2.6, F2((123.5 + j * 4.6) * s), 2.2))
        # long pennants standing along the water and on the walls
        for a in range(34, 205, 12 if not LOW else 24):
            q = E2(a * s, 0.6)
            LOWT.append((f'pennant_{nm}', q.x, q.y, 2.4, F2(a * s) + 0.5, 1.25))
        for a in range(54, 137, 13):
            q = E2(a * s, K3 + 1)
            LOWT.append((f'pennant_{nm}', q.x, q.y, Z3 + 3.6, F2(a * s) + 0.5, 1.4))
        mesh(f'stand_{nm}', g)
        put(f'stand_{nm}')
        mesh(f'banner_{nm}', gl)
        put(f'banner_{nm}')
        g = G()                                  # a length of key pattern, pale on the team's colour
        C_ = (0.02, 0.13, 0.8) if tc is TB else (0.9, 0.15, 0.02)
        g.poly([(-2.2, 0, 0), (2.2, 0, 0), (2.2, 0, 1.9), (-2.2, 0, 1.9)], 'glow', L_(C_, 0.1))
        W_ = L_((0.5, 0.46, 0.8) if tc is TB else (0.8, 0.5, 0.42), 0.08)
        if not LOW:
            for o in (-1.1, 1.1):
                for x0, x1, z0, z1 in ((-0.85, 0.75, 1.45, 1.62), (-0.85, -0.68, 0.3, 1.62), (-0.85, 0.35, 0.3, 0.47), (0.18, 0.35, 0.3, 1.1), (-0.3, 0.35, 0.93, 1.1), (0.58, 0.75, 0.3, 1.62)):
                    g.poly([(o + x0, -0.05, z0), (o + x1, -0.05, z0), (o + x1, -0.05, z1), (o + x0, -0.05, z1)], 'glow', W_)
        mesh(f'fret_{nm}', g)
        g = G()
        for e in range(3):
            t = e / 3 * TAU
            g.tube([(math.cos(t) * 1.5, math.sin(t) * 1.5, 1.5), (math.cos(t) * 2.0, math.sin(t) * 2.0, 0.7), (math.cos(t) * 1.6, math.sin(t) * 1.6, 0)], [0.3, 0.26, 0.34], 5, col=lin(0x9a5a58, 0.6))
        BZ = lin(0xc8707c, 0.5)
        for r0, r1, a_, b_ in ((1.0, 2.4, 1.2, 1.7), (2.4, 3.1, 1.7, 2.7), (3.1, 3.3, 2.7, 3.0)):
            g.cyl(0, 0, a_, r0, r1, b_ - a_, 20, col=BZ, cap=False)
        n = 12 if LOW else 28
        RM = lin(0xd88ca0, 0.5)
        for k in range(n):
            a, b = k / n * TAU, (k + 1) / n * TAU
            C2 = lambda t, rr, e: (math.cos(t) * rr, math.sin(t) * rr, e)
            g.poly([C2(a, 3.5, 3.0), C2(b, 3.5, 3.0), C2(b, 3.0, 3.0), C2(a, 3.0, 3.0)], 'solid', RM)
            g.poly([C2(b, 3.0, 3.0), C2(a, 3.0, 3.0), C2(a, 2.5, 2.25), C2(b, 2.5, 2.25)][::-1], 'glow', L_((0.42, 0.05, 0.12), 0.16))
            g.poly([C2(a, 3.5, 2.7), C2(b, 3.5, 2.7), C2(b, 3.5, 3.0), C2(a, 3.5, 3.0)], 'solid', RM)
            g.poly([C2(a, 2.5, 2.25), C2(b, 2.5, 2.25), (0, 0, 2.15)], 'glow', L_((0.6, 0.08, 0.17), 0.2))
        g.cyl(0, 0, 2.05, 3.19, 3.24, 0.5, 20, 'glow', L_((0.9, 0.12, 0.17), 0.12), cap=False)
        for s_ in (-1, 1):
            g.tube([(s_ * 2.9, -0.9, 2.9), (s_ * 3.5, -0.8, 3.7), (s_ * 3.5, 0.8, 3.7), (s_ * 2.9, 0.9, 2.9)], 0.2, 5, col=BZ)
        for k in range(0 if nm == 'b' else 5 if LOW else 9):
            t = k * 2.4
            R_ = 0.5 * math.sqrt(k)
            x, y = math.cos(t) * R_, math.sin(t) * R_
            g.cyl(x * 0.8, y * 0.8, 2.7, 0.34, 0.02, 1.3 - 0.12 * k, 5, 'glow', L_((1.0, 0.36 if k < 4 else 0.18, 0.1), 0.5), cap=False)
        mesh(f'bowl_{nm}', g)
        g = G()
        g.tube([(0, 0, 0), (0, 0, 6.2)], 0.09, 5, col=INK)
        for f in (1, -1):
            q = [(0.0, 0.1, 6.0), (0.0, 1.15, 5.9), (0.0, 1.0, 1.9), (0.0, 0.55, 2.3), (0.0, 0.1, 1.7)]
            g.poly(q[::f], 'solid', (tc[0] * 0.8, tc[1] * 0.5, tc[2] * 0.85, 0.05), None, False, [(f, 0, 0.3)] * 5)
        mesh(f'pennant_{nm}', g)
    g = G()
    g.cyl(0, 0.0, 0, 0.3, 0.3, 1.2, 6, col=VERM2)
    for y, c in ((-0.75, lin(0xf0e6e0, 0.2)), (0.75, VERM2)):
        C = [(math.cos(k / 14 * TAU) * 1.6, y, 2.2 + math.sin(k / 14 * TAU) * 1.6) for k in range(14)]
        g.poly(C if y < 0 else C[::-1], 'solid', c)
        C2 = [(math.cos(k / 10 * TAU) * 0.42, y - 0.03, 2.2 + math.sin(k / 10 * TAU) * 0.42) for k in range(10)]
        if y < 0:
            g.poly(C2, 'solid', INK)
    for k in range(14):
        a, b = k / 14 * TAU, (k + 1) / 14 * TAU
        g.poly([(math.cos(a) * 1.6, 0.75, 2.2 + math.sin(a) * 1.6), (math.cos(b) * 1.6, 0.75, 2.2 + math.sin(b) * 1.6), (math.cos(b) * 1.6, -0.75, 2.2 + math.sin(b) * 1.6), (math.cos(a) * 1.6, -0.75, 2.2 + math.sin(a) * 1.6)][::-1], 'solid', VERM)
    mesh('drum', g)
    # the score, on the wall between the tiers behind each goal
    screen('board', 15, 4.2, 0.3, False, VERM2)
    # (big enough to read from the far goal, up on two stone piers clear of the bridge)
    g = G()
    for x in (-4.9, 4.9):
        g.box(x, 0.6, -10.5, 1.5, 1.5, 10.5, col=GR2, bottom=True)
        g.box(x, 0.6, -5.2, 1.8, 1.8, 0.4, col=VERM2, bottom=True)
        g.box(x, 0.6, -0.45, 2.1, 2.1, 0.5, col=VERM2, bottom=True)
    mesh('board_pier', g)
    mid = SB + XW - RW  # (square on to the middle of the goal)
    for a in (mid, -mid):
        q = E2(a, K1 + 1.6)
        put('board', q.x, q.y, Z1 + 19.5, F2(a), 2.1)
        put('board_pier', q.x, q.y, Z1 + 19.5, F2(a), 2.1)

    # ---- the halls and the pagodas
    hall('hall_big', 26, 19, 3, 6.2, shrink=3.8, over=3.3)
    hall('hall', 26, 19, 3, 5.5, shrink=3.6, over=4.6, col=lin(0xa06474, 0.35))
    hall('hall_low', 24, 17, 2, 5.0, shrink=5.5, over=3.0)
    pagoda('tower', 22.0, 4, 5.0)
    pagoda('tower_s', 10.5, 6, 4.0, lin(0x6a4050, 0.4))
    # (where the picture has them: the halls on their terraces past each goal, a pagoda on the hill behind each stand)
    put('hall_big', 33, -160 + DY, 19.8, math.pi, 1.65)
    put('hall', 33, 160 + DY, 19.8, 0, 1.65)
    put('tower', -47, 218, 46, 0.35, 1.8)
    put('tower', -47, -205, 46, -0.35, 1.8)
    put('tower_s', 186, -182, 34, 0.5, 1.35)
    put('tower_s', -178, 72, 40, 0.3, 1.3)
    put('hall_low', -186, -44, 38, -math.pi / 2, 1.5)
    g = G()  # a watch-house on the wall, and the little gate tower in the gorge
    g.box(0, 0, -6, 7, 7, 8, col=GR2)
    for x in (-2.4, 2.4):
        for y in (-2.4, 2.4):
            g.cyl(x, y, 2, 0.32, 0.3, 3.4, 7, col=VERM, cap=False)
    g.box(0, 0, 2, 3.4, 3.4, 3.4, col=PLAS)
    for s in range(4):
        g.box([0, 1.75, 0, -1.75][s], [-1.75, 0, 1.75, 0][s], 2.7, 2.0, 0.2, 2.0, 'glow', L_(LAMP, 0.4), rot=s * math.pi / 2)
    roof(g, 0, 0, 5.4, 5.4, 5.4, 1.7, 1.7, 3.2, 3.2, lift=1.3, rows=4 if LOW else 10)
    g.box(0, 0, 7.0, 3.2, 3.2, 1.5, col=VERM2)
    roof(g, 0, 0, 8.5, 3.2, 3.2, 1.5, 2.2, 0.4, 0.4, lift=1.2, rows=4 if LOW else 8)
    mesh('kiosk', g)
    for n_, x, y, z, a, *e in LOWT:
        put(n_, x, y, z, a, *e)
    # ---- the gate on the open side: four posts, three swept roofs, a gilt board in the middle bay
    g = G()
    NV = lin(0x2b3157, 0.35)
    for x in (-10.5, -5.2, 5.2, 10.5):
        hh = 15.5 if abs(x) < 6 else 10.5
        g.box(x, 0, 0, 2.0, 2.6, 1.9, col=GR)
        g.cyl(x, 0, 1.9, 0.62, 0.56, hh - 1.9, 10, col=VERM)
        g.tube([(x, -1.9, 0), (x, -0.5, 4.4)], 0.24, 5, col=VERM2)
        g.tube([(x, 1.9, 0), (x, 0.5, 4.4)], 0.24, 5, col=VERM2)
    for x, w, z in ((0, 11.4, 11.8), (-7.9, 5.9, 7.2), (7.9, 5.9, 7.2)):
        g.box(x, 0, z, w, 0.9, 1.0, col=NV, bottom=True)
        g.box(x, 0, z + 1.0, w, 0.6, 1.6, col=VERM2, bottom=True)
        g.box(x, 0, z + 2.6, w, 1.1, 0.7, col=NV, bottom=True)
        for i in range(3 if LOW else 7):
            g.box(x + ((i + 0.5) / (3 if LOW else 7) - 0.5) * w, 0, z + 3.3, 0.4, 1.9, 0.6, col=GILT, bottom=True)
        roof(g, x, 0, z + 3.9, w, 2.2, 1.5, 2.1, w * 0.82, 0.3, lift=1.4, rows=6 if LOW else 14)
        for s in (-1, 1):
            g.tube([(x + s * w * 0.41, 0, z + 5.8), (x + s * (w * 0.41 + 0.8), 0, z + 6.7), (x + s * (w * 0.41 + 0.5), 0, z + 7.5)], [0.36, 0.28, 0.06], 5, col=INK)
    g.box(0, -0.45, 12.7, 5.6, 0.3, 1.9, col=GILT, bottom=True)
    g.box(0, -0.62, 12.95, 5.0, 0.2, 1.4, col=INK, bottom=True)
    C = [(math.cos(k / 12 * TAU) * 0.5, -0.76, 13.65 + math.sin(k / 12 * TAU) * 0.5) for k in range(12)]
    g.poly(C, 'glow', L_(LAMP, 0.6))
    for x, c in ((-3.6, TB), (3.6, TB), (-7.9, TB), (7.9, TB)):
        z = 11.6 if abs(x) < 5 else 7.0
        for f in (1, -1):
            q = [(x - 0.55, -0.1 * f, z - 5.4), (x + 0.55, -0.1 * f, z - 5.0), (x + 0.55, -0.1 * f, z), (x - 0.55, -0.1 * f, z)]
            g.poly(q[::f], 'solid', (c[0] * 0.8, c[1] * 0.5, c[2] * 0.85, 0.05), None, False, [(0, -f, 0.2)] * 4)
    mesh('gate', g)

    # ---- the near shore on the open side: a green bank, rocks along it, cherries, pavilions; then the drop into the cloud
    edge = lambda a, k: Vector((76 + k - 0.0009 * (a * 2.75) ** 2, a * 2.75 + DY, 0))
    BK = lambda a, k: edge(a, k) + Vector((0, 0, WL + (min(1, max(0, (k + 11) / 4)) * 2.9 + 1.5 * NZ.noise(Vector((a * 0.09, k * 0.06, 2.0))) * min(1, max(0, (k + 7) / 6)) + 0.05 * max(0, k)) - (max(0, k - 42) ** 1.5) * 0.9))
    g = G()
    KS = [-11.5, -9, -7, 0, 8, 18, 30, 42, 47, 54, 64]
    n = 26 if LOW else 64
    for i in range(n):
        a0, a1 = -42 + 84 * i / n, -42 + 84 * (i + 1) / n
        for k0, k1_ in zip(KS, KS[1:]):
            w = lambda a, k: BK(a, k + 2.6 * NZ.noise(Vector((a * 0.16, 9.0, 0))) * (1 if k < -5 else 0))
            Q = [w(a0, k0), w(a0, k1_), w(a1, k1_), w(a1, k0)]
            tn = lambda p: (*blend(lin(0x3c4a26), lin(0x6f8038), 0.5 + 0.8 * NZ.noise(p * 0.09)), LEAFY) if p.z > WL + 1.6 else (*blend(lin(0x4a3d40), lin(0x6b5a55), 0.5), ROCK)
            g.poly([v[:] for v in Q], 'solid', [tn(v) for v in Q])
    mesh('bank', g)
    put('bank')
    put('gate', 82.5, 2.5, 0.3, -math.pi / 2, 1.22)
    g = G()  # a pavilion, lit within
    g.box(0, 0, -2, 9.5, 7.5, 2.5, col=GR2, top=('solid', GR))
    for x in (-3.6, 0, 3.6):
        for y in (-2.7, 2.7):
            g.cyl(x, y, 0.5, 0.26, 0.24, 3.5, 7, col=VERM, cap=False)
    g.box(0, 0.6, 0.5, 6.4, 3.6, 3.5, col=PLAS)
    for x in (-2.1, 0, 2.1):
        g.box(x, -1.25, 1.1, 1.5, 0.2, 2.2, 'glow', L_(LAMP, 0.5))
    g.box(0, 0, 3.9, 8.0, 6.0, 0.4, col=VERM2, bottom=True)
    roof(g, 0, 0, 4.3, 8.0, 6.0, 2.0, 3.0, 4.6, 0.3, lift=1.6, rows=5 if LOW else 16)
    for s in (-1, 1):
        g.tube([(s * 2.3, 0, 7.2), (s * 3.0, 0, 7.9), (s * 2.8, 0, 8.6)], [0.32, 0.25, 0.06], 5, col=INK)
    mesh('pavilion', g)
    for x, y in ((74, 47), (76, -48), (92, 78), (94, -78)):
        put('pavilion', x, y, 0.9, -math.pi / 2 + 0.1, 1.15)
    # boulders: five of them, mossed on top
    for j, (sz, sd) in enumerate((((3.4, 2.7, 2.5), 3), ((4.6, 3.0, 3.1), 8), ((2.2, 2.0, 1.7), 21), ((6.2, 4.6, 5.4), 33), ((9.0, 7.0, 8.0), 47))):
        g = G()
        rock(g, (0, 0, 0), sz, sd, 2 if LOW and j < 3 else 3, RKB, RKT, 0.2 if j > 2 else 0.4, flat=-sz[2] * 0.45, top=(0.3, 0.2, 0.2, 0.0431), soft=0.72)
        mesh(f'rock{j}', g)
    def boulder(j, x, y, z, s=1.0):
        put(f'rock{j}', x, y, z, r.random() * TAU, (s * r.uniform(0.85, 1.2), s * r.uniform(0.85, 1.2), s * r.uniform(0.8, 1.15)))
    for k in range(34):
        a = -41 + 82 * (k + r.uniform(0.1, 0.9)) / 34
        if abs(a + 3) < 6:
            continue
        q = BK(a, -9.5 + r.uniform(-1.5, 1.5))
        boulder(k % 3, q.x, q.y, WL + r.uniform(0.2, 1.0), r.uniform(0.6, 1.1))
    for x, y, z, j, s in ((72, 128, 6, 4, 1.9), (84, 140, 14, 4, 2.4), (70, 152, 20, 4, 2.0), (98, 126, 8, 4, 2.2), (104, 150, 20, 4, 2.6), (90, 112, 2, 3, 1.9), (112, 118, 4, 3, 2.4),
                          (74, -112, 6, 4, 1.8), (90, -118, 12, 4, 2.5), (104, -132, 20, 4, 2.7), (118, -116, 10, 4, 2.6), (96, -98, 2, 3, 2.0), (84, -134, 20, 4, 2.0), (122, -96, 2, 3, 2.4), (110, -84, 0, 1, 2.0), (132, -140, 22, 4, 2.6),
                          (110, 60, 0, 1, 1.6), (112, -40, 0, 1, 1.7), (118, 20, -1, 3, 1.5), (120, 90, 0, 3, 2.0)):
        boulder(j, x, y, z, s)

    # ---- the gorge: three falls down a stair of rock, a stream between low walls to the lake, two lions at its mouth
    g = G()
    # (drawn along x, then swung round: it comes down from behind orange's end of it)
    ST = [(-150, 46), (-122, 45), (-118, 30), (-94, 29), (-90, 15.5), (-62, 14.5), (-58, 4.6), (-36, 3.6), (-33, 0.4), (-8, -0.4), (-6, WL)]
    nu = 2 if LOW else 6
    L = 0
    for (x0, za), (x1, zb) in zip(ST, ST[1:]):
        l2 = L + math.hypot(x1 - x0, za - zb)
        for k in range(nu):
            y0_, y1_ = -10 + 20 * k / nu, -10 + 20 * (k + 1) / nu
            Q = [(x0, y0_, za), (x1, y0_, zb), (x1, y1_, zb), (x0, y1_, za)]
            cc = [(k / nu, 0, 0, 1), (k / nu, 0, 0, 1), ((k + 1) / nu, 0, 0, 1), ((k + 1) / nu, 0, 0, 1)]
            g.poly(Q, 'fall', cc, [(y0_, L), (y0_, l2), (y1_, l2), (y1_, L)], False, [(0.5, 0, 0.85)] * 4)
        L = l2
    mesh('falls', g)
    GX, GY, GA = -61.0, 20.0, -0.28
    gp = lambda x, y: (GX + x * math.cos(GA) - y * math.sin(GA), GY + x * math.sin(GA) + y * math.cos(GA))
    put('falls', GX, GY, 0, GA)
    for x, za in ((-140, 42), (-118, 34), (-104, 27), (-88, 18), (-74, 13), (-56, 7), (-42, 3)):
        for s in (-1, 1):
            boulder(4, *gp(x, s * (19 + r.uniform(-1, 2))), za - 3, r.uniform(1.1, 1.5))
            boulder(3, *gp(x + 6, s * (33 + r.uniform(-2, 3))), za + 2, r.uniform(1.4, 2.0))
            boulder(int(abs(x)) % 3, *gp(x + 4, s * 11.5), za - 1, r.uniform(0.9, 1.4))
    # (the great split boulder between the corner tower and the upper tier, and what lies round it)
    for x, y, z, j, s in ((-120, -32, 15, 4, 1.9), (-117, -43, 19, 3, 0.95), (-112, -45, 19, 1, 1.3), (-118, -2, 10, 4, 1.3), (-88, -8, 2, 3, 1.5), (-80, -16, 1, 3, 1.25), (-95, -2, 3, 4, 1.3), (-96, 50, 4, 4, 1.4), (-112, 60, 12, 4, 1.7), (-126, 66, 20, 4, 1.8)):
        boulder(j, x, y, z, s)
    # the walls that bring the water down to the lake
    g = G()
    for (x0, y0), (x1, y1), zt in (((-64, 8.5), (-90, 9.5), 3.6), ((-64, 32), (-94, 35), 3.6), ((-94, 35), (-122, 58), 8.5), ((-90, 9.5), (-112, 20), 9.0)):
        L_2 = math.hypot(x1 - x0, y1 - y0)
        a = math.atan2(y1 - y0, x1 - x0)
        g.box((x0 + x1) / 2, (y0 + y1) / 2, WL - 1, L_2, 2.4, zt - WL + 1, col=GR2, rot=a)
        g.box((x0 + x1) / 2, (y0 + y1) / 2, zt, L_2, 3.0, 0.6, col=GR, rot=a)
    g.box(-67, 10.5, WL - 1, 10, 9, 4.2, col=GR2, top=('solid', GR))
    mesh('bunds', g)
    put('bunds')
    put('kiosk', -67, 10.5, -1.6, math.pi / 2, 1.75)
    # a guardian lion on its plinth, sitting, its mane in curls (facing -y)
    g = G()
    LN, LN2 = lin(0x66736a, 0.1), lin(0x475148, 0.1)
    g.box(0, 0, 0, 5.6, 7.6, 0.8, col=GR)
    g.box(0, 0, 0.8, 4.6, 6.6, 1.9, col=GR2)
    g.box(0, 0, 2.7, 5.2, 7.2, 0.6, col=GR)
    Z = 3.3
    B_ = lambda x, y, z, rr, sz=1.0, c=LN, sg=10: g.ball(x, y, Z + z, rr, sg, 7, col=c, sz=sz, least=(6, 4))
    B_(0, 1.3, 1.5, 1.75, 1.0)
    B_(0, 0.1, 2.9, 1.5, 1.25)
    B_(0, -0.5, 4.0, 1.25, 1.0)
    for s in (-1, 1):
        B_(s * 1.35, 1.2, 1.0, 1.05, 1.0)
        B_(s * 1.3, -0.5, 0.4, 0.62, 0.7)
        g.tube([(s * 0.95, -0.9, Z + 3.1), (s * 1.0, -1.4, Z + 1.6), (s * 1.0, -1.6, Z + 0.3)], [0.72, 0.5, 0.5], 8, col=LN)
        B_(s * 1.0, -2.0, 0.35, 0.58, 0.7)
    B_(0, -1.0, 5.6, 1.25, 1.0)
    # (a broad muzzle with the jaw hanging open under it, heavy brows, a flat nose)
    g.box(0, -2.25, Z + 5.0, 1.75, 1.5, 0.75, col=LN, bottom=True)
    g.box(0, -2.1, Z + 4.25, 1.45, 1.35, 0.42, col=LN, bottom=True)
    g.box(0, -2.05, Z + 4.62, 1.2, 1.2, 0.42, col=lin(0x1d2320, 0.1), bottom=True)
    g.box(0, -3.0, Z + 5.5, 0.85, 0.35, 0.42, col=LN2, bottom=True)
    for s in (-1, 1):
        g.box(s * 0.62, -2.0, Z + 6.05, 0.95, 0.9, 0.34, col=LN2, bottom=True)
        B_(s * 0.55, -2.15, 5.95, 0.24, 1.0, lin(0xc8cfc0, 0.3), 6)
        g.tube([(s * 1.1, -0.9, Z + 6.5), (s * 1.5, -0.8, Z + 7.0), (s * 1.3, -1.1, Z + 6.6)], [0.3, 0.2, 0.05], 5, col=LN)
        for z in (4.72, 5.0):
            g.box(s * 0.6, -2.85, Z + z, 0.2, 0.2, 0.3, col=lin(0xd8d6cc, 0.2), bottom=True)
    # the mane: rows of tight curls right round the face and down the neck
    for rr, y, n, c in ((1.5, -1.15, 13, LN2), (1.75, -0.5, 14, LN), (1.7, 0.2, 13, LN2), (1.45, 0.85, 10, LN)):
        n = n if not LOW else n // 2
        for k in range(n):
            q = (k + 0.5 * (c is LN)) / n * TAU
            B_(math.cos(q) * rr, y, 5.35 + math.sin(q) * rr * 1.02 - (0.35 if math.sin(q) < 0 else 0), 0.48 if not LOW else 0.75, 1.0, c, 6)
    g.tube([(0, 2.9, Z + 1.2), (0, 3.5, Z + 2.6), (0, 2.9, Z + 4.1), (0, 2.3, Z + 4.6)], [0.4, 0.62, 0.7, 0.1], 7, col=LN2)
    mesh('lion', g)
    g = G()
    g.box(0, 0, WL - 1, 13, 12, 3.0, col=GR2, top=('solid', GR))
    g.box(0, 0, WL + 2, 11, 10, 1.4, col=GR2, top=('solid', GR))
    mesh('dais', g)
    for y in (-9, 26):
        put('dais', -54.5, y)
        put('lion', -54.5, y, 0.6, math.pi / 2, 1.3)

    # ---- cherries in full flower, hot pink
    blossom('ch0', 61, 11.0, 5.8, 8, 20, 3.0, 0x9c2c6e, 0xff9ccb)
    blossom('ch1', 62, 9.0, 5.2, 7, 20, 2.8, 0xa8306a, 0xffaacb)
    blossom('ch2', 63, 12.5, 6.4, 9, 20, 3.3, 0x962a72, 0xf98fca)
    blossom('ch3', 64, 8.0, 4.4, 6, 18, 2.6, 0xb83a60, 0xffa0b2)
    blossom('chg', 71, 25.0, 13.5, 26, 17, 3.3, 0x9a2450, 0xff8fbe, air=0.5)
    for x, y, z in ((-116, 4, 12), (-104, 31, 9), (-128, 30, 22)):
        put('chg', x, y, z, x * 1.7, 1.0)
    for x, y, z, j, s in ((-61, 1, 0, 1, 1.25), (-100, 56, 8, 1, 1.7), (-136, 50, 30, 2, 2.0), (-92, 40, 3, 3, 1.5),
                          (77, 58, 0.5, 0, 1.3), (72, 36, 0.3, 3, 1.35), (76, -22, 0.3, 1, 1.35), (72, -60, 0.3, 3, 1.35), (74, 88, 0.5, 2, 1.4), (76, -80, 0.5, 0, 1.3), (100, 8, 1, 3, 1.3)):
        put(f'ch{j}', x, y, z - 0.3, r.random() * TAU, s)
    g = G()
    rock(g, (0, 0, 0.6), (2.0, 1.7, 1.25), 71, 2 if LOW else 3, lin(0x22331a, LEAFY), lin(0x62803a, LEAFY), 0.35, flat=-0.5, soft=0.9)
    sprays(g, r, (0, 0, 0.5), 1.9, 1.3, 'broad', lin(0x2c4420), lin(0x6c8a3c), 12, 1.6)
    mesh('bush', g)
    for k in range(60):
        a = r.uniform(-40, 40)
        q = BK(a, r.uniform(-5, 38))
        if abs(a + 3) > 7:
            put('bush', q.x, q.y, q.z, r.random() * TAU, r.uniform(0.8, 1.7), 'd_' if k % 2 else '')
    for x, y, z, e in ((-84, -12, 4, 2.6), (-90, 4, 3, 2.0), (-98, 44, 6, 2.2), (-116, 24, 14, 2.4), (-126, 52, 24, 2.4), (-88, 46, 1, 2.0), (104, -104, 12, 3.2), (96, -110, 12, 2.8), (112, -122, 20, 3.4), (88, 122, 10, 3.0), (98, 138, 20, 3.2), (76, 138, 16, 2.6)):
        put('bush', x, y, z, r.random() * TAU, e)

    # ---- the towers of the karst, near ones over the stands, the rest going off into the mist
    for k, (H, W, sd) in enumerate(((158, 27, 3), (122, 23, 14), (196, 35, 27), (104, 15, 38))):
        g = G()
        q = random.Random(200 + k)
        n, m = (11, 8) if LOW else (26, 20)

        def pt(i, j):
            t = j / m
            a = i / n * TAU
            w = W * ((1 - t ** 9) ** 0.5) * (1.24 - 0.44 * t)
            f = 1 + 0.30 * NZ.noise(Vector((math.cos(a) * 1.3 + sd, math.sin(a) * 1.3, t * 1.7))) + 0.14 * NZ.noise(Vector((math.cos(a) * 3.1 + sd, math.sin(a) * 3.1, t * 6)))
            lean = 7 * math.sin(sd) * t * t
            return Vector((math.cos(a) * w * f + lean, math.sin(a) * w * f * 0.86, H * (t if j < m else 1.0) + (2 * NZ.noise(Vector((a * 2, sd, 1))) if 0 < j < m else 0)))
        green = lambda p, t: min(1, max(0, (t - 0.7) * 4)) * 0.9 + (0.9 if NZ.noise(Vector((p.x * 0.06 + sd, p.y * 0.06, p.z * 0.016))) > 0.16 else 0)

        def col(p, t):
            c = blend(lin(0x2b2544), lin(0x5d4f70), 0.5 + 0.9 * NZ.noise(Vector((p.x * 0.06, p.y * 0.06, p.z * 0.02 + sd))))
            e = min(1, green(p, t))
            return (*blend(c, blend(lin(0x15261a), lin(0x3c5a2a), 0.5 + NZ.noise(p * 0.1)), e), LEAFY if e > 0.5 else ROCK)
        for j in range(m):
            for i in range(n):
                Q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
                if j == m - 1:
                    Q = Q[:3]
                T = [j / m, j / m, (j + 1) / m, (j + 1) / m]
                C_ = [col(p, t) for p, t in zip(Q, T)]
                gl_ = max(c[3] for c in C_) if sum(c[3] == ROCK for c in C_) >= 2 else LEAFY
                nr = [Vector((p.x, p.y, 0)).normalized() * (1 - t * 0.75) + Vector((0, 0, 1)) * (0.1 + t) for p, t in zip(Q, T)]
                g.poly([p[:] for p in Q], 'solid', [(*c[:3], gl_) for c in C_], None, False, [v.normalized()[:] for v in nr])
        for e in range(640 if not LOW else 190):
            i, j = q.uniform(0, n), (q.uniform(0.1, 1.0) ** 0.6 if e % 2 else q.uniform(0.8, 1.0)) * m
            p = pt(i, j)
            if e % 2 and green(p, j / m) < 0.5 and q.random() < 0.55:
                continue
            o = Vector((p.x, p.y, W * 0.5 * (j / m))).normalized()
            s = W * q.uniform(0.15, 0.27)
            mm = q.uniform(0.1, 0.9)
            card(g, p - o * s * (0.2 if LOW else 0.05), o + Vector((q.uniform(-0.4, 0.4), q.uniform(-0.4, 0.4), q.uniform(0, 0.5))), (q.uniform(-1, 1), q.uniform(-1, 1), 1.2), s, s, 'broad', shade(blend(lin(0x1a3019), lin(0x63883c), mm), 1, 0.55 + 0.45 * (j / m)), (o + Vector((0, 0, 0.4))).normalized())
        mesh(f'far_karst{k}', g)
    # (by where they stand in the picture: degrees round from its camera, how high their tops come, how wide they look, how far)
    CX, CY, CZ = -133.0, -91.0, 66.5
    for a, el, px, d, k in ((84, 19, 330, 470, 2), (67, 12.5, 150, 440, 0), (54, 15, 300, 400, 2), (49.5, 3.4, 115, 340, 3), (41.5, 8.2, 165, 330, 0), (36, 6.9, 78, 440, 1), (31.5, 2.0, 55, 820, 3), (29, 1.9, 60, 880, 1), (24.6, 2.6, 52, 940, 0), (26.5, 0.9, 50, 900, 3), (18, 0.8, 26, 1000, 3), (12.5, 3.2, 72, 440, 1),
                            (-9.5, 10.4, 150, 400, 2), (-15.5, 7.2, 150, 360, 0), (-4.8, -2.7, 74, 320, 1), (1.2, -9.0, 60, 262, 3), (-19, 5.6, 75, 520, 1), (-23, 5.8, 120, 420, 2), (-31, 9, 220, 400, 0), (88, 9, 170, 420, 1)):
        t = math.radians(a)
        dep = d * math.cos(t - math.radians(30.1)) * 0.97
        H_, W_2 = (158, 122, 196, 104)[k], (27, 23, 35, 15)[k] * 2.45
        z0 = -34 if d < 600 else -70
        wid = px * max(dep, d * 0.5) / 677 * 1.15
        put(f'far_karst{k}', CX + math.cos(t) * d, CY + math.sin(t) * d, z0, a * 0.37, (wid / W_2, wid / W_2, (CZ + d * math.tan(math.radians(el)) - z0) / H_))
    for a, d, k, s in ((104, 330, 2, 1.25), (118, 300, 0, 1.3), (132, 320, 1, 1.5), (144, 290, 3, 1.5), (156, 300, 2, 1.1), (168, 290, 0, 1.25), (179, 310, 1, 1.6), (190, 290, 3, 1.6), (201, 300, 0, 1.3), (212, 310, 2, 1.1), (225, 300, 1, 1.5), (238, 320, 0, 1.35), (252, 310, 2, 1.0), (266, 330, 1, 1.5), (280, 320, 0, 1.2), (150, 460, 0, 1.7), (184, 480, 2, 1.5), (218, 470, 0, 1.7), (256, 480, 2, 1.3), (120, 480, 2, 1.4)):
        t = math.radians(a)
        put(f'far_karst{k}', math.cos(t) * d, math.sin(t) * d, -20, a * 0.37, s)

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
