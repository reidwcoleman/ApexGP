# Mist Temple, run by boostmaps.py (which this shares everything with, and boostfar.py's helpers): a stone island of a
# pitch in a dark lake, a bridge arched over each goal; two crescents of stone stands with a gorge and its falls between
# them, halls and pagodas along their tops, a great gate on the open side, and karst towers standing out of the mist at
# sundown. The water and the cloud beyond it are the ground's (places.ts: GROUND_TEMPLE), 2.6 m below the pitch.
VERM, VERM2, INK = lin(0xb3241c, 0.35), lin(0x6e1716, 0.25), lin(0x1c1a26, 0.35)
PLAS, TILE, GILT = lin(0xd9c4b4, 0.12), lin(0x4a4f6e, 0.4), lin(0xd99a3c, 0.85)
GR, GR2, GR3 = lin(0x8d8288, 0.07), lin(0x5f565f, 0.07), lin(0x463f4a, 0.07)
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
                g.box(a, b, z + 1.5, L / m - 1.8, 0.4, h - 3.1, 'glow', L_(LAMP if (i * 7 + s * 3 + k * 5) % 4 else (1.0, 0.36, 0.16), 0.34), rot=s * math.pi / 2)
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
            roof(g, 0, 0, z + h, W, D, over + 0.6, min(W, D) * 0.46, W * 0.56, 0.5, col=col, lift=2.3, rows=6 if LOW else 20)
            zt = z + h + min(W, D) * 0.46
            g.box(0, 0, zt - 0.3, W * 0.56 + 1.0, 0.9, 1.1, col=INK)
            for s in (-1, 1):
                g.tube([(s * W * 0.28, 0, zt), (s * (W * 0.28 + 1.0), 0, zt + 1.3), (s * (W * 0.28 + 0.5), 0, zt + 2.7)], [0.5, 0.4, 0.1], 5, col=INK)
        else:
            roof(g, 0, 0, z + h, W, D, over, 2.7, W2, D2, col=col, lift=2.0, rows=6 if LOW else 20)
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
                g.box(a, b, z + 1.1, W * 0.19, 0.3, h - 2.0, 'glow', L_(LAMP if (s + k) % 3 else (1.0, 0.8, 0.62), 0.3), rot=s * math.pi / 2)
        N = w * (1 - 0.115 * (k + 1)) + 0.6
        if k < n - 1:
            roof(g, 0, 0, z + h, W, W, 2.2, 1.9, N, N, col=col, lift=1.7, rows=4 if LOW else 12)
        else:
            roof(g, 0, 0, z + h, W, W, 2.4, W * 0.5, 0.6, 0.6, col=col, lift=2.0, rows=4 if LOW else 12)
            zt = z + h + W * 0.5
            g.tube([(0, 0, zt - 0.4), (0, 0, zt + 2.0), (0, 0, zt + 5.0)], [0.55, 0.3, 0.06], 7, col=GILT)
            for e in (1.2, 2.2, 3.1):
                g.ball(0, 0, zt + e, 0.62 - e * 0.1, 8, 5, col=GILT, sz=0.6)
        z += h + 1.5
    mesh(nm, g)


def temple():
    r = random.Random(11)
    global RKB, RKT, MSS
    RKB, RKT, MSS = lin(0x54403f, ROCK), lin(0xa1796c, ROCK), lin(0x7d9636, LEAFY)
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
    DK = lin(0x877b86, 0.2)
    A, B = octa(0.35), octa(7.4)
    for i in range(8):
        j = (i + 1) % 8
        m_ = max(1, round((Vector(B[j]) - Vector(B[i])).length / (5 if LOW else 2.4)))
        for k in range(m_):
            for e in range(2 if LOW else 3):
                E = 2 if LOW else 3
                f = lambda P_, Q_, t: (P_[0] + (Q_[0] - P_[0]) * t, P_[1] + (Q_[1] - P_[1]) * t)
                i0, i1, o0, o1 = f(A[i], A[j], k / m_), f(A[i], A[j], (k + 1) / m_), f(B[i], B[j], k / m_), f(B[i], B[j], (k + 1) / m_)
                q = [(*f(i0, o0, e / E), -0.06), (*f(i0, o0, (e + 1) / E), -0.06), (*f(i1, o1, (e + 1) / E), -0.06), (*f(i1, o1, e / E), -0.06)]
                g.poly(q, 'solid', tone(DK, 0.72 + 0.34 * r.random()))
        g.poly([(*B[i], WL - 1), (*B[j], WL - 1), (*B[j], -0.06), (*B[i], -0.06)], 'solid', GR2)
    for s in (-1, 1):
        g.box(0, s * 63, WL - 1, 62, 9.4, -WL + 0.93, col=GR2, top=('solid', DK))
    g.box(-54, 0, WL - 1, 14, 44, -WL + 0.94, col=GR2, top=('solid', DK))
    def pave(x0, x1, y0_, y1_, z, st=2.3):
        st = st * (2 if LOW else 1)
        nx, ny = max(1, round((x1 - x0) / st)), max(1, round((y1_ - y0_) / st))
        for i in range(nx):
            for j in range(ny):
                f = lambda t, a_, b_, n_: a_ + (b_ - a_) * t / n_
                g.poly([(f(i, x0, x1, nx), f(j, y0_, y1_, ny), z), (f(i + 1, x0, x1, nx), f(j, y0_, y1_, ny), z), (f(i + 1, x0, x1, nx), f(j + 1, y0_, y1_, ny), z), (f(i, x0, x1, nx), f(j + 1, y0_, y1_, ny), z)], 'solid', tone(DK, 0.72 + 0.34 * r.random()))
    for s in (-1, 1):
        pave(-31, 31, *((58.6, 67.7) if s > 0 else (-67.7, -58.6)), -0.02)
    pave(-61, -48.3, -22, 22, -0.02)
    mesh('island', g)
    put('island')
    for nm, tc in (('rail_b', TB), ('rail_o', TO)):
        g = G()
        L = 3.0
        g.box(0, 0, 0, 0.5, 0.5, 1.35, col=GR)
        g.box(0, 0, 1.35, 0.62, 0.62, 0.22, 'glow', L_(tc, 0.5))
        g.ball(0, 0, 1.72, 0.24, 6, 4, col=GR)
        g.box(L / 2, 0, 0.95, L, 0.24, 0.22, col=GR, bottom=True)
        g.box(L / 2, 0, 0.15, L, 0.16, 0.55, col=GR2, bottom=True)
        mesh(nm, g)
        g = G()
        g.cyl(0, 0, 0, 0.5, 0.4, 0.5, 6, col=GR2)
        g.cyl(0, 0, 0.5, 0.2, 0.17, 1.9, 7, col=GR)
        g.cyl(0, 0, 2.4, 0.3, 0.55, 0.3, 6, col=GR)
        g.cyl(0, 0, 2.7, 0.4, 0.4, 0.62, 6, 'glow', L_(LAMP, 0.75), cap=False)
        g.cyl(0, 0, 3.3, 0.9, 0.14, 0.5, 6, col=INK)
        mesh('lamp' + nm[-2:], g)
    V = octa(7.0)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        n = round((b - a).length / 3.0)
        d = (b - a) / n
        for k in range(n):
            p, m = a + d * k, a + d * (k + 0.5)
            if abs(m.y) > 52 or (m.x < -44 and abs(m.y) < 23):
                continue
            put('rail_b' if m.y < 0 else 'rail_o', p.x, p.y, -0.06, math.atan2(d.y, d.x), (d.length / 3.0, 1, 1))
            if k % 5 == 2:
                q = a + d * k - Vector((m.x, m.y)).normalized() * 1.4
                put('lamp_b' if m.y < 0 else 'lamp_o', q.x, q.y, -0.06)
                empty('pool', q.x, q.y, 0)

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
            g.poly([(u0, y0, b0), (u1, y0, b1), (u1, y1, b1), (u0, y1, b0)], 'solid', tone(DK, 0.78 if i % 2 else 1.0))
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

    # ---- the stands: a wall out of the water, a walk, a tier of stone benches, a higher wall, a second tier, a last one
    def emblem(g, P, tc):
        """our own mark on a great banner, P(u, v) a point of it: a bolt in a ring of petals"""
        both_ = lambda q, c, m='glow': g.poly(q, m, c)
        C_ = (0.02, 0.17, 0.85) if tc is TB else (0.95, 0.16, 0.02)
        for v in range(6):
            a_, b_ = -1 + v / 3, -1 + (v + 1) / 3
            for h in range(8):
                u_, w_ = -1 + h / 4, -1 + (h + 1) / 4
                both_([P(u_, a_)[:], P(w_, a_)[:], P(w_, b_)[:], P(u_, b_)[:]], L_(C_, 0.26))
        W_ = L_((1.0, 0.82, 0.86), 0.3)
        n = 16 if LOW else 40
        rim = lambda a, o: (math.cos(a) * 0.82 * o, math.sin(a) * 0.82 * o)
        for k in range(n):
            a, b = k / n * TAU, (k + 1) / n * TAU
            o0, o1 = (0.9 + 0.1 * abs(math.cos(t * 4)) for t in (a, b))
            q = [P(*rim(a, o0), 0.25), P(*rim(b, o1), 0.25), P(*rim(b, o1 * 0.86), 0.25), P(*rim(a, o0 * 0.86), 0.25)]
            both_([v[:] for v in q], W_)
        for q in ([(-0.12, 0.56), (-0.36, -0.06), (0.02, -0.06), (0.16, 0.56)], [(0.36, 0.1), (-0.02, 0.1), (-0.16, -0.58)]):
            both_([P(x, y, 0.25)[:] for x, y in q], W_)
    LOWT, UPT = [], []
    R0, D0, H0 = 8, 1.95, 0.9    # lower tier: rows, depth, rise
    R1, D1, H1 = 11, 1.95, 1.08
    k1 = 5 + R0 * D0
    z1 = 3.4 + R0 * H0
    k2 = k1 + 6
    z2 = z1 + 4.6
    k3 = k2 + R1 * D1
    z3 = z2 + R1 * H1
    for nm, tc, s in (('o', TO, 1), ('b', TB, -1)):
        g, gl = G(), G()
        lo, up = (70, 158), (91, 158)
        S = lambda a0, a1, *r_, **k_: sweep(g, *((a0, a1) if s > 0 else (-a1, -a0)), *r_, **k_)
        Cr = lambda a0, a1, *r_: crenels(g, *((a0, a1) if s > 0 else (-a1, -a0)), *r_)
        fl = False
        S(36, lo[1], 2.5, [(0, WL - 1, GR2), (0, 2.6, GR), (5, 2.6, None)], flip=fl)
        Cr(36, lo[1], 0, 2.6)
        S(36, lo[1], 2.5, [(-0.12, 0.7, L_(tc, 0.3)), (-0.12, 1.25, None)], flip=fl, m='glow')
        p = [(5, 2.6, GR2), (5, 3.4, LIP)]
        for k in range(R0):
            p += [(5 + k * D0 + 0.55, 3.4 + k * H0, TREADC), (5 + (k + 1) * D0, 3.4 + k * H0, RISE), (5 + (k + 1) * D0, 3.4 + (k + 1) * H0, LIP)]
        p[-1] = (k1, z1, GR2)
        p += [(k1, z2 - 1.0, GR), (k2, z2 - 1.0, None)]
        S(*lo, 2.0, p, flip=fl)
        Cr(*lo, k1, z2 - 1.0)
        S(*lo, 2.5, [(k1 - 0.12, z2 - 2.6, L_(tc, 0.28)), (k1 - 0.12, z2 - 2.0, None)], flip=fl, m='glow')
        p = [(k2, z2 - 1.0, GR2), (k2, z2, LIP)]
        for k in range(R1):
            p += [(k2 + k * D1 + 0.55, z2 + k * H1, TREADC), (k2 + (k + 1) * D1, z2 + k * H1, RISE), (k2 + (k + 1) * D1, z2 + (k + 1) * H1, LIP)]
        p[-1] = (k3, z3, GR2)
        p += [(k3, z3 + 2.6, GR), (k3 + 5, z3 + 2.6, GR2), (k3 + 6, WL - 1, None)]
        S(*up, 2.0, p, flip=fl)
        Cr(*up, k3, z3 + 2.6)
        # the walk where only the lower tier goes on, and the land under the halls
        S(lo[0], up[0], 2.5, [(k2, z2 - 1.0, GR), (k2 + 30, z2 - 1.0, GR2), (k2 + 34, WL - 1, None)], flip=fl)
        S(36, lo[0], 2.5, [(5, 2.6, GR), (24, 3.0, GR2), (26, WL - 1, None)], flip=fl)
        # stairs up through them, and a shouldered wall at each end
        def steps(a, ka, za, n, D_, H_, w=2.0):
            t = math.radians(a * s)
            for k in range(n * 2 if not LOW else n):
                m_ = 2 if not LOW else 1
                q = edge(a * s, ka + (k + 0.5) * D_ / m_)
                g.box(q.x, q.y, za + k * H_ / m_ - 0.3, w, D_ / m_ + 0.02, H_ / m_ + 0.34, col=GR, rot=t - math.pi / 2)
            for o in (-1, 1):
                e = Vector((-math.sin(t), math.cos(t), 0)) * o * (w / 2 + 0.3)
                A_, B_ = edge(a * s, ka) + e, edge(a * s, ka + n * D_) + e
                A_.z, B_.z = za + 0.9, za + n * H_ + 0.9
                g.tube([A_[:], B_[:]], 0.28, 4, col=GR2)
        cutL, cutU = (70, 81, 92.5, 104, 115.5, 127, 138.5, 150, 158), (91, 104, 115.5, 127, 138.5, 150, 158)
        for a in cutL[1:-1]:
            steps(a, 5, 3.4, R0, D0, H0)
        for a in cutU[1:-1]:
            steps(a, k2, z2, R1, D1, H1)
        for a, ka, za, n, D_, H_ in ((lo[0], 5, 3.4, R0, D0, H0), (lo[1], 5, 3.4, R0, D0, H0), (up[0], k2, z2, R1, D1, H1), (up[1], k2, z2, R1, D1, H1)):
            t = math.radians(a * s)
            for j in range(n // 2 if not LOW else n // 4):
                m_ = n / (n // 2 if not LOW else n // 4)
                q = edge(a * s, ka + (j + 0.5) * D_ * m_)
                g.box(q.x, q.y, WL - 1, 2.6, D_ * m_ + 0.02, za + (j + 1) * H_ * m_ + 1.2 - WL, col=GR2 if j % 2 else GR, rot=t - math.pi / 2)
        # the fans, bench by bench between the stairs; the great banners laid over some
        ban = {(104, 115.5), (127, 138.5)}
        for cuts, ka, za, n, D_, H_ in ((cutL, 5, 3.4, R0, D0, H0), (cutU, k2, z2, R1, D1, H1)):
            for a0, a1 in zip(cuts, cuts[1:]):
                if ka == 5 and (a0, a1) in ban:
                    am, hw = (a0 + a1) / 2, (a1 - a0) / 2 - 1.3

                    def P(u, v, o=0.0, am=am, hw=hw, ka=ka, za=za, n=n, D_=D_, H_=H_):
                        q = edge((am - u * hw * s) * s, ka + (0.5 + 0.5 * v) * n * D_)
                        q.z = za + (0.5 + 0.5 * v) * n * H_ + 1.1 + o
                        return q
                    emblem(gl, P, tc)
                    continue
                for k in range(n):
                    kk = ka + (k + 0.45) * D_
                    A_, B_ = edge((a0 + 1.0) * s, kk), edge((a1 - 1.0) * s, kk)
                    q = (A_ + B_) / 2
                    # (the chord's own middle sits a little in from the bench)
                    empty('crowd', q.x, q.y, za + k * H_, math.atan2(B_.y - A_.y, B_.x - A_.x) + (math.pi if s > 0 else 0), ((B_ - A_).length, 1, 1))
        # platforms with a bronze fire bowl on each, half way up
        for a in (98, 122, 146):
            t = math.radians(a * s)
            q = edge(a * s, k1 + 2.5)
            g.box(q.x, q.y, z2 - 4.0, 8.5, 7.5, 4.4, col=GR2, rot=t - math.pi / 2)
            g.box(q.x, q.y, z2 + 0.4, 9.2, 8.2, 0.5, col=GR, rot=t - math.pi / 2)
            LOWT.append((f'bowl_{nm}', q.x, q.y, z2 + 0.9, t))
        # a row of war drums along the top, at the hall's end
        for j in range(3):
            for e in range(2):
                q = edge((94 + j * 2.6 + e * 0.9) * s, k3 - 6 + e * 4.2)
                LOWT.append((f'drum', q.x, q.y, z3 - 4.0 + e * 3.4, math.radians((94 + j * 2.6) * s) - math.pi / 2))
        # long pennants standing in the water's edge and along the walls
        for a in range(40, 158, 9 if not LOW else 18):
            q = edge(a * s, 0.5)
            LOWT.append((f'pennant_{nm}', q.x, q.y, 2.6, math.radians(a * s)))
        for a in range(94, 158, 8):
            q = edge(a * s, k3 + 1)
            LOWT.append((f'pennant_{nm}', q.x, q.y, z3 + 2.6, math.radians(a * s)))
        mesh(f'stand_{nm}', g)
        put(f'stand_{nm}')
        mesh(f'banner_{nm}', gl)
        put(f'banner_{nm}')
        g = G()
        for e in range(3):
            t = e / 3 * TAU
            g.tube([(math.cos(t) * 1.5, math.sin(t) * 1.5, 1.5), (math.cos(t) * 2.0, math.sin(t) * 2.0, 0.7), (math.cos(t) * 1.6, math.sin(t) * 1.6, 0)], [0.3, 0.26, 0.34], 5, col=lin(0x7a4a3c, 0.6))
        BZ = lin(0x8a5546, 0.6)
        for r0, r1, a_, b_ in ((1.0, 2.4, 1.2, 1.7), (2.4, 3.1, 1.7, 2.7), (3.1, 3.3, 2.7, 3.0)):
            g.cyl(0, 0, a_, r0, r1, b_ - a_, 18, col=BZ, cap=False)
        g.cyl(0, 0, 2.55, 2.95, 2.95, 0.12, 18, 'glow', L_((1.0, 0.1, 0.06), 0.3), capc=None)
        g.poly([(math.cos(k / 16 * TAU) * 3.0, math.sin(k / 16 * TAU) * 3.0, 2.72) for k in range(16)], 'glow', L_((1.0, 0.1, 0.06), 0.3))
        for s_ in (-1, 1):
            g.tube([(s_ * 2.9, -0.9, 2.9), (s_ * 3.5, -0.8, 3.7), (s_ * 3.5, 0.8, 3.7), (s_ * 2.9, 0.9, 2.9)], 0.2, 5, col=BZ)
        for k in range(5 if LOW else 9):
            t = k * 2.4
            R_ = 0.5 * math.sqrt(k)
            x, y = math.cos(t) * R_, math.sin(t) * R_
            g.cyl(x * 0.8, y * 0.8, 2.7, 0.34, 0.02, 1.9 - 0.18 * k, 5, 'glow', L_((1.0, 0.3 if k < 4 else 0.14, 0.05), 0.42), cap=False)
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
    for n_, x, y, z, a in LOWT:
        put(n_, x, y, z, a)
    # the score, on the wall between the tiers behind each goal
    screen('board', 15, 4.2, 0.3, False, VERM2)
    for a in (81, -81):
        q = edge(a, k1 - 0.9)
        put('board', q.x, q.y, z1 + 0.4, math.radians(a) - math.pi / 2)

    # ---- the halls and the pagodas
    hall('hall_big', 38, 26, 3, 6.2, shrink=6.4, over=3.8)
    hall('hall', 27, 20, 3, 5.0, shrink=4.6, over=3.0, col=lin(0x6a4a5c, 0.4))
    hall('hall_low', 24, 17, 2, 5.0, shrink=5.5, over=3.0)
    pagoda('tower', 13.5, 5)
    pagoda('tower_s', 10.5, 6, 4.0, lin(0x6a4050, 0.4))
    for nm, a, k, z, e in (('hall_big', -76, k2 + 21, z2 - 1, 1.25), ('hall', 77, k2 + 17, z2 - 1, 1.4), ('hall_low', -50, 42, 9, 1.35), ('tower', 109, k3 + 16, z3 + 2, 1.5), ('tower_s', -116, k3 + 17, z3 + 2, 1.5), ('tower_s', -38, 82, 32, 1.4), ('hall_low', 53, 50, 12, 1.35), ('hall_low', 172, 92, 30, 1.2), ('hall_low', -171, 104, 30, 1.2)):
        q = edge(a, k)
        put(nm, q.x, q.y, z, math.radians(a) - math.pi / 2, e)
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
    for a, k, z in ((90, k2 + 1, z2 + 1), (-90, k2 + 1, z2 + 1), (64, 9, 4), (-64, 9, 4), (158, k2 + 4, z2 + 3), (-158, k2 + 4, z2 + 3), (158, 4, 5), (-158, 4, 5)):
        q = edge(a, k)
        put('kiosk', q.x, q.y, z, math.radians(a) - math.pi / 2)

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
    put('gate', *edge(7, -2)[:2], 0.5, math.radians(7) - math.pi / 2, 1.12)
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
    for a, k in ((-15, 3), (22, 1), (33, 8), (-27, 9)):
        q = BK(a, k)
        put('pavilion', q.x, q.y, q.z + 0.4, math.radians(a) - math.pi / 2 + 0.15)
    # boulders: five of them, mossed on top
    for j, (sz, sd) in enumerate((((3.4, 2.7, 2.5), 3), ((4.6, 3.0, 3.1), 8), ((2.2, 2.0, 1.7), 21), ((6.2, 4.6, 5.4), 33), ((9.0, 7.0, 8.0), 47))):
        g = G()
        rock(g, (0, 0, 0), sz, sd, 2 if LOW and j < 3 else 3, RKB, RKT, 0.55, flat=-sz[2] * 0.45, top=MSS, soft=0.55)
        mesh(f'rock{j}', g)
    def boulder(j, x, y, z, s=1.0):
        put(f'rock{j}', x, y, z, r.random() * TAU, (s * r.uniform(0.85, 1.2), s * r.uniform(0.85, 1.2), s * r.uniform(0.8, 1.15)))
    for k in range(34):
        a = -41 + 82 * (k + r.uniform(0.1, 0.9)) / 34
        if abs(a - 7) < 5:
            continue
        q = BK(a, -9.5 + r.uniform(-1.5, 1.5))
        boulder(k % 3, q.x, q.y, WL + r.uniform(0.2, 1.0), r.uniform(0.6, 1.1))
    for a, k, j, s in ((-40, 6, 4, 1.3), (-44, 18, 4, 1.6), (41, 5, 4, 1.2), (45, 17, 4, 1.5), (-34, 32, 3, 1.5), (30, 34, 3, 1.3), (-22, 36, 3, 1.1), (18, 38, 3, 1.2), (-47, 34, 4, 1.9), (49, 36, 4, 1.7), (-56, 34, 4, 1.7), (-30, 24, 1, 1.4), (38, 26, 1, 1.5), (-8, 36, 1, 1.3), (-42, 52, 4, 2.0), (43, 54, 4, 1.8)):
        q = edge(a, k)
        boulder(j, q.x, q.y, 1.5 if k > 3 else WL + 1, s)

    # ---- the gorge: three falls down a stair of rock, a stream between low walls to the lake, two lions at its mouth
    g = G()
    ST = [(-176, 30), (-160, 29.4), (-157, 18), (-138, 17.2), (-135, 8.6), (-112, 7.8), (-109, 1.2), (-90, 0.6), (-87, WL)]
    nu = 2 if LOW else 6
    L = 0
    for (x0, za), (x1, zb) in zip(ST, ST[1:]):
        l2 = L + math.hypot(x1 - x0, za - zb)
        for k in range(nu):
            y0_, y1_ = -7.5 + 15 * k / nu, -7.5 + 15 * (k + 1) / nu
            Q = [(x0, y0_, za), (x1, y0_, zb), (x1, y1_, zb), (x0, y1_, za)]
            cc = [(k / nu, 0, 0, 1), (k / nu, 0, 0, 1), ((k + 1) / nu, 0, 0, 1), ((k + 1) / nu, 0, 0, 1)]
            g.poly(Q, 'fall', cc, [(y0_, L), (y0_, l2), (y1_, l2), (y1_, L)], False, [(0.5, 0, 0.85)] * 4)
        L = l2
    mesh('falls', g)
    put('falls')
    for (x, za) in ((-166, 27), (-150, 20), (-142, 15), (-128, 9), (-118, 6), (-104, 2), (-96, 0)):
        for s in (-1, 1):
            boulder(4 if za > 8 else 3, x, s * (15.5 + r.uniform(-1, 1.5)), za - 3, r.uniform(1.0, 1.35))
            boulder(3, x + 4, s * (26 + r.uniform(-2, 3)), za + 1, r.uniform(1.2, 1.7))
            boulder(j % 3, x + 3, s * 9.2, za, r.uniform(0.7, 1.1))
    for s in (-1, 1):
        for x, za, w in ((-97, 1.5, 22), (-122, 8.5, 24)):
            g = G()
            g.box(0, 0, -6, w, 1.8, 7.4, col=GR2)
            g.box(0, 0, 1.4, w, 2.4, 0.5, col=GR)
            if f'bund{w}' not in MESH:
                mesh(f'bund{w}', g)
            put(f'bund{w}', x, s * 10.2, za)
    put('kiosk', -92, 13.5, 2.5, -math.pi / 2)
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
    for s in (-1, 1):
        put('lion', -56, s * 16, -0.06, math.pi / 2, 1.25)

    # ---- cherries in full flower, hot pink
    blossom('ch0', 61, 11.0, 5.8, 8, 20, 3.0, 0x9c2c6e, 0xff9ccb)
    blossom('ch1', 62, 9.0, 5.2, 7, 20, 2.8, 0xa8306a, 0xffaacb)
    blossom('ch2', 63, 12.5, 6.4, 9, 20, 3.3, 0x962a72, 0xf98fca)
    blossom('ch3', 64, 8.0, 4.4, 6, 18, 2.6, 0xb83a60, 0xffa0b2)
    TREES = [(-62, 29, 0, 1.1), (-64, -30, 1, 1.15), (-88, 20, 2, 1.1), (-90, -21, 0, 1.2), (-112, 24, 1, 1.3), (-116, -25, 2, 1.2), (-136, 29, 0, 1.4), (-140, -28, 1, 1.3), (-158, 30, 2, 1.4), (-82, -14, 3, 0.9)]
    for a, k, j, s in ((-3, 2, 0, 1.2), (17, 3, 2, 1.3), (-10, 10, 1, 1.1), (28, 2, 3, 1.3), (-21, 4, 2, 1.15), (38, 12, 0, 1.25), (-35, 5, 1, 1.3), (-31, 16, 0, 1.2), (12, 17, 1, 1.1), (1, 20, 3, 1.3), (-17, 20, 2, 1.1), (25, 18, 0, 1.3), (62, 22, 2, 1.3), (-62, 21, 0, 1.3), (57, 14, 1, 1.1), (-56, 15, 3, 1.3)):
        q = edge(a, k)
        TREES.append((q.x, q.y, j, s))
    for x, y, j, s in TREES:
        a, k = math.degrees(math.atan2(y / 90, x / 80)), math.hypot(x / 80, y / 90) * 85 - 85
        z = BK(a, k).z if abs(a) < 42 else -0.2 if x > -70 and x < 0 else 2.6 if x > 0 else max(0, (-x - 80) * 0.27)
        put(f'ch{j}', x, y, z - 0.2, r.random() * TAU, s)
    g = G()
    rock(g, (0, 0, 0.6), (2.0, 1.7, 1.25), 71, 2 if LOW else 3, lin(0x22331a, LEAFY), lin(0x62803a, LEAFY), 0.35, flat=-0.5, soft=0.9)
    sprays(g, r, (0, 0, 0.5), 1.9, 1.3, 'broad', lin(0x2c4420), lin(0x6c8a3c), 12, 1.6)
    mesh('bush', g)
    for k in range(60):
        a = r.uniform(-40, 40)
        q = BK(a, r.uniform(-5, 38))
        if abs(a - 7) > 6:
            put('bush', q.x, q.y, q.z, r.random() * TAU, r.uniform(0.8, 1.7), 'd_' if k % 2 else '')
    for x, y, z in ((-100, 19, 4), (-108, -19, 5), (-125, 19, 10), (-131, -20, 11), (-147, 22, 19), (-150, -21, 20), (-66, 22, -0.4), (-66, -21, -0.4)):
        put('bush', x, y, z, r.random() * TAU, r.uniform(1.2, 2.0))

    # ---- the towers of the karst, near ones over the stands, the rest going off into the mist
    for k, (H, W, sd) in enumerate(((158, 27, 3), (122, 23, 14), (196, 35, 27), (104, 15, 38))):
        g = G()
        q = random.Random(200 + k)
        n, m = (11, 8) if LOW else (26, 20)

        def pt(i, j):
            t = j / m
            a = i / n * TAU
            w = W * ((1 - t ** 5.5) ** 0.5) * (1.3 - 0.42 * t)
            f = 1 + 0.30 * NZ.noise(Vector((math.cos(a) * 1.3 + sd, math.sin(a) * 1.3, t * 1.7))) + 0.14 * NZ.noise(Vector((math.cos(a) * 3.1 + sd, math.sin(a) * 3.1, t * 6)))
            lean = 7 * math.sin(sd) * t * t
            return Vector((math.cos(a) * w * f + lean, math.sin(a) * w * f * 0.86, H * (t if j < m else 1.0) + (2 * NZ.noise(Vector((a * 2, sd, 1))) if 0 < j < m else 0)))
        green = lambda p, t: min(1, max(0, (t - 0.7) * 4)) * 0.9 + (0.9 if NZ.noise(Vector((p.x * 0.06 + sd, p.y * 0.06, p.z * 0.016))) > 0.16 else 0)

        def col(p, t):
            c = blend(lin(0x463f63), lin(0x8d7793), 0.5 + 0.9 * NZ.noise(Vector((p.x * 0.06, p.y * 0.06, p.z * 0.02 + sd))))
            e = min(1, green(p, t))
            return (*blend(c, blend(lin(0x1c3a22), lin(0x5f8a3a), 0.5 + NZ.noise(p * 0.1)), e), LEAFY if e > 0.5 else ROCK)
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
        for e in range(150 if not LOW else 50):
            i, j = q.uniform(0, n), q.uniform(0.28 if e % 3 == 0 else 0.66, 0.99) * m
            p = pt(i, j)
            if e % 3 == 0 and green(p, j / m) < 0.5:
                continue
            o = Vector((p.x, p.y, W * 0.5 * (j / m))).normalized()
            s = W * q.uniform(0.26, 0.42)
            mm = q.uniform(0.1, 0.9)
            card(g, p - o * s * (0.2 if LOW else 0.05), o + Vector((q.uniform(-0.4, 0.4), q.uniform(-0.4, 0.4), q.uniform(0, 0.5))), (q.uniform(-1, 1), q.uniform(-1, 1), 1.2), s, s, 'broad', shade(blend(lin(0x1f3f22), lin(0x74a044), mm), 1, 0.55 + 0.45 * (j / m)), (o + Vector((0, 0, 0.4))).normalized())
        mesh(f'far_karst{k}', g)
    for a, d, k, s in ((176, 232, 2, 1.0), (158, 238, 0, 1.15), (196, 246, 0, 1.1), (140, 232, 1, 1.2), (122, 240, 2, 0.95), (100, 262, 0, 1.0), (84, 232, 1, 1.0), (68, 250, 0, 0.9), (56, 300, 3, 1.1), (45, 262, 1, 0.85), (214, 236, 1, 1.25), (232, 238, 2, 0.9), (250, 250, 0, 1.05), (268, 268, 1, 1.1), (284, 246, 0, 1.0), (300, 232, 2, 0.8), (314, 262, 1, 1.05), (326, 236, 3, 1.15), (338, 330, 0, 0.8), (186, 400, 2, 1.3), (150, 420, 0, 1.6), (112, 430, 2, 1.3), (74, 420, 0, 1.4), (222, 420, 2, 1.4), (262, 430, 0, 1.5), (296, 420, 1, 1.6),
                       (30, 430, 1, 0.95), (21, 560, 3, 1.3), (8.5, 420, 3, 1.05), (25, 700, 0, 0.9), (17, 720, 1, 0.95), (-6, 640, 3, 0.7), (35, 600, 2, 0.8), (-16, 320, 3, 0.62), (-22, 560, 1, 1.1), (13, 860, 0, 0.7), (-30, 420, 0, 1.0)):
        t = math.radians(a)
        put(f'far_karst{k}', math.cos(t) * d, math.sin(t) * d, -14 - (18 if d > 400 else 0), a * 0.37, s)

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
