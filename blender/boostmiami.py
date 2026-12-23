# Boostball's Neon Miami (run by boostmaps.py, which has the tools; its walls are boostmiamifacades.py's, in
# Neo Tokyo's slots). The pitch stands on the sea front at night with the last of a huge striped sun behind the
# orange goal: art deco hotels down both sides, downtown behind blue's goal, the beach, a pier with a big wheel
# and sails on the water behind orange's. Palms and neon flamingos round the ground; dolphins of light leap
# over it (the game moves them, the train, the wheel, the airship and the flying cars).


def miami():
    people()
    INK, STEELD, CHALK, GUN = lin(0x1a1424, 0.5), lin(0x6c6a80, 0.55), lin(0xe9e2ea, 0.35), lin(0x332c44, 0.5)
    PK, TQ, OR, VI, RD, GD, WH = (1.0, 0.1, 0.45), (0.05, 0.95, 0.85), (1.0, 0.36, 0.08), (0.5, 0.2, 1.0), (1.0, 0.1, 0.08), (1.0, 0.62, 0.15), (1.0, 0.9, 0.8)
    BL, ON = (0.12, 0.45, 1.0), (1.0, 0.42, 0.06)
    PASTEL = [lin(0xf08fb0, 0.3), lin(0x7fdcc8, 0.3), lin(0xf6d9a8, 0.3), lin(0x8fb8f0, 0.3), lin(0xf5a988, 0.3), lin(0xc4a6ee, 0.3)]
    lit = lambda c, a: (c[0], c[1], c[2], a)
    K2 = {'condo': 'flats', 'glass': 'office', 'deco': 'capsule', 'stucco': 'works', 'lounge': 'club', 'ribbon': 'block', 'strip': 'street'}
    W_ = lambda g, x, y, z, w, d, fl, kind, tint=(1, 1, 1), row=0, roof=True: wall(g, x, y, z, w, d, fl, K2[kind], tint, row, roof)
    SC_ = [TQ, PK, (0.4, 1.0, 0.2), GD, OR, PK, RD, TQ, OR, PK, PK, TQ, (0.4, 1.0, 0.2), GD, OR, (0.2, 0.45, 1.0), TQ, (0.2, 0.45, 1.0), OR, PK, VI, RD, PK, PK]
    TINT = [(1.0, 0.8, 0.88), (0.68, 0.98, 0.94), (1.02, 0.9, 0.7), (0.76, 0.8, 1.05), (1.05, 0.78, 0.66), (0.88, 0.74, 1.02)]
    HALO, HL = [], []

    def signcell(k):
        if k < 8:
            return (k / 8, 0.5, (k + 1) / 8, 1.0)
        k -= 8
        return ((k % 4) / 4, 0.5 - (k // 4 + 1) / 8, (k % 4 + 1) / 4, 0.5 - (k // 4) / 8)

    def sign(g, k, x, y, z, s=1.0, rot=0.0, both=True):
        """sign k (0-7 upright 2.6 x 10.4, 8-23 wide 9 x 4.5), its middle at x, y, z, facing -y turned by rot"""
        W, H = (2.6 * s, 10.4 * s) if k < 8 else (9.0 * s, 4.5 * s)
        u0, v0, u1, v1 = signcell(k)
        c, q = math.cos(rot), math.sin(rot)
        D = 0.3
        g.box(x, y, z - H / 2 - 0.12, W + 0.26, D * 2 - 0.04, H + 0.24, col=INK, bottom=True, rot=rot)
        for f in ((-1, 1) if both else (-1,)):
            yy = f * D
            P = lambda a, e: (x + a * c - yy * q, y + a * q + yy * c, z + e)
            g.poly([P(W / 2 * f, -H / 2), P(-W / 2 * f, -H / 2), P(-W / 2 * f, H / 2), P(W / 2 * f, H / 2)], 'sign', (1, 1, 1, 1), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    def edge(g, x, y, w, d, z, c, a=0.5, t=0.16):
        """a line of light round a block at height z"""
        for X, Y, W, D in ((0, -d / 2 - 0.08, w + 0.3, 0.1), (0, d / 2 + 0.08, w + 0.3, 0.1), (-w / 2 - 0.08, 0, 0.1, d + 0.3), (w / 2 + 0.08, 0, 0.1, d + 0.3)):
            g.box(x + X, y + Y, z, W, D, t, 'glow', lit(c, a), top=('glow', lit(c, a)))

    def slab(g, x, y, w, d, z, t=0.6, o=0.8, col=None):
        g.box(x, y, z, w + o * 2, d + o * 2, t, col=col or CHALK, bottom=True)

    def loop(g, x, y, z, r, c, a=0.7, t=0.14, n=20):
        """a ring of light lying round a round thing"""
        g.cyl(x, y, z, r, r, t, n, 'glow', lit(c, a), cap=False)

    # ---------------------------------------------------------------- palms: a leaning trunk, a crown of long fronds
    def palm(name, seed, H, n, wrap=None):
        r = random.Random(seed)
        g = G()
        ln = r.uniform(0.6, 1.7)
        P = [(ln * t * t, 0.25 * math.sin(t * 2.4), H * t) for t in [k / (5 if LOW else 9) for k in range((5 if LOW else 9) + 1)]]
        g.whole = True
        g.tube(P, [0.3 - 0.14 * k / (len(P) - 1) + (0.12 if k == 0 else 0) for k in range(len(P))], 5 if LOW else 7, col=lin(0x9a7f68, 0.15))
        g.whole = False
        at = lambda t: (ln * t * t, 0.25 * math.sin(t * 2.4), H * t)
        if wrap:
            # fairy lights wound up the trunk
            m = 26 if LOW else 60
            q = []
            for k in range(m + 1):
                t = 0.03 + 0.85 * k / m
                x, y, z = at(t)
                a = k / m * TAU * (6 if LOW else 9)
                rr = 0.36 - 0.13 * t
                q.append((x + math.cos(a) * rr, y + math.sin(a) * rr, z))
            g.tube(q, 0.05 if not LOW else 0.07, 3, 'glow', lit(wrap, 0.75))
        x0, y0, z0 = P[-1]
        for k in range(5):
            a = k * 1.26
            g.ball(x0 + math.cos(a) * 0.3, y0 + math.sin(a) * 0.3, z0 - 0.25, 0.2, 5, 3, col=lin(0x7a5a2e, 0.3))
        for k in range(n):
            a = k / n * TAU * 2.0 + r.uniform(-0.2, 0.2) + (0.5 if k * 2 >= n else 0)
            low = k * 2 >= n
            L = H * r.uniform(0.33, 0.4)
            el = r.uniform(0.05, 0.4) if low else r.uniform(0.7, 1.1)
            seg = 3 if LOW else 5
            c, q = math.cos(a), math.sin(a)
            px, pz, e = 0.0, 0.0, el
            line = [(0.0, 0.0)]
            for j in range(seg):
                px += math.cos(e) * L / seg
                pz += math.sin(e) * L / seg
                e -= (1.5 if low else 1.75) / seg
                line.append((px, pz))
            w = L * 0.155
            col = lin(r.choice((0x3f8050, 0x35704e, 0x568c4a)), 0.55 if low else 0.95)
            for j in range(seg):
                (a0, b0), (a1, b1) = line[j], line[j + 1]
                u0, u1 = j / seg, (j + 1) / seg
                pt = lambda d, h, s: (x0 + c * d - q * s * w, y0 + q * d + c * s * w, z0 + h - abs(s) * w * 0.22)
                nn = Vector((-(b1 - b0) * c, -(b1 - b0) * q, a1 - a0)).normalized()
                cn = (nn * 0.6 + Vector((c * 0.4, q * 0.4, 0.5))).normalized()[:]
                # (the frond's own square of the picture: its rib along the middle)
                g.poly([pt(a0, b0, -1), pt(a1, b1, -1), pt(a1, b1, 1), pt(a0, b0, 1)], 'leaf', col, [(u0 * 0.5, 0.5), (u1 * 0.5, 0.5), (u1 * 0.5, 1.0), (u0 * 0.5, 1.0)], False, [cn] * 4)
        mesh(name, g)

    m = 0 if LOW else 3
    palm('palm0', 3, 10.5, 14 + m)
    palm('palm1', 5, 8.6, 13 + m)
    palm('palm2', 8, 12.5, 15 + m)
    palm('palmP', 11, 9.6, 15 + m, PK)
    palm('palmT', 13, 11.0, 15 + m, TQ)

    # ---------------------------------------------------------------- the hotels: cafes at the street, storeys of rooms, a tower
    # rounded at the corner or a fin up the middle with the name on it, light along every ledge
    BAYR = 24 / TAU  # (a round tower's walls: the facade twice round it, no seam)

    def hotel(name, seed, w, d, floors, kind, c, c2, style, board=None):
        r = random.Random(seed)
        g = G()
        t = TINT[seed % 6]
        p = PASTEL[seed % 6]
        z = W_(g, 0, 0, 0, w, d, 2, 'strip', (0.74, 0.7, 0.8), row=2 * r.randrange(3), roof=False)
        slab(g, 0, 0, w, d, z - 0.2, 0.45, 0.9, CHALK)
        edge(g, 0, 0, w + 1.8, d + 1.8, z - 0.05, c2, 0.55, 0.14)
        z1 = W_(g, 0, 0, z, w, d, floors, kind, t)
        F = -d / 2
        # a parapet, stepped up in the middle, light along its lip
        for k, (ww, hh) in enumerate(((w + 0.5, 1.1), (w * 0.62, 1.0), (w * 0.34, 0.9))):
            zz = z1 + sum((1.1, 1.0, 0.9)[:k])
            g.box(0, F + 0.35, zz, ww, 0.9, hh, col=p if k % 2 == 0 else CHALK)
            g.box(0, F - 0.16, zz + hh - 0.22, ww, 0.1, 0.13, 'glow', lit(c if k % 2 == 0 else c2, 0.6))
        for X, Y, WW, D in ((0, d / 2 - 0.2, w + 0.5, 0.5), (-w / 2, 0, 0.5, d), (w / 2, 0, 0.5, d)):
            g.box(X, Y, z1, WW, D, 1.1, col=p)
        H = z1
        if style == 'round':
            # a round tower at one corner, a crown of rings on it
            s = r.choice((-1, 1))
            x = s * (w / 2 - 1.2)
            zz = z + (floors + 2) * FL
            g.cyl(x, F + 1.6, z, BAYR, BAYR, zz - z, 20, 'wall', (t[0], t[1], t[2], KIND[K2[kind]] / 8), cap=False)
            for k in range(floors + 1):
                if k % 2 == 0:
                    g.cyl(x, F + 1.6, z + k * FL + 0.05, BAYR + 0.35, BAYR + 0.35, 0.26, 20, col=CHALK)
                    loop(g, x, F + 1.6, z + k * FL - 0.1, BAYR + 0.28, c if k % 4 == 0 else c2, 0.6)
            for k, (rr, hh) in enumerate(((BAYR + 0.5, 0.7), (BAYR * 0.8, 1.5), (BAYR * 0.52, 1.5), (BAYR * 0.26, 1.5))):
                g.cyl(x, F + 1.6, zz, rr, rr, hh, 18, col=CHALK if k % 2 else p)
                loop(g, x, F + 1.6, zz + hh - 0.2, rr + 0.05, (c, c2)[k % 2], 0.7, 0.18)
                zz += hh
            g.cyl(x, F + 1.6, zz, 0.18, 0.05, 7, 5, 'glow', lit(c, 0.6))
            H = zz
            k = 8 + r.randrange(16)
            sign(g, k, -s * w * 0.14, F - 0.5, z + 2.2 + FL * 0.5, 0.8, 0, False)
            HALO.append((name, -s * w * 0.14, F - 0.05, z + 2.2 + FL * 0.5, 12, 8, SC_[k]))
        else:
            # a fin up the middle, stepped at the shoulders, the hotel's name down it
            hh = z1 - z + r.uniform(5, 8)
            g.box(0, F - 0.7, z, 3.4, 2.4, hh, col=p, bottom=True)
            for s in (-1, 1):
                g.box(s * 2.3, F - 0.3, z, 1.2, 1.5, hh * 0.86, col=CHALK, bottom=True)
                g.box(s * 3.4, F - 0.1, z, 1.0, 1.0, hh * 0.74, col=p, bottom=True)
                for x, y, h_, cc in ((1.78, F - 1.95, hh, c), (2.95, F - 1.1, hh * 0.86, c2), (3.95, F - 0.65, hh * 0.74, c)):
                    g.box(s * x, y, z + 0.3, 0.13, 0.13, h_ - 0.2, 'glow', lit(cc, 0.62))
            g.box(0, F - 1.95, z + hh + 0.1, 3.7, 0.13, 0.16, 'glow', lit(c, 0.7))
            for k in range(3):
                g.cyl(0, F - 0.7, z + hh + k * 0.9, 1.3 - k * 0.38, 1.3 - k * 0.38, 0.9, 12, col=CHALK)
                loop(g, 0, F - 0.7, z + hh + k * 0.9 + 0.7, 1.33 - k * 0.38, c2, 0.8)
            k = r.randrange(8)
            sc = min(1.15, (hh - 1.5) / 10.6)
            sign(g, k, 0, F - 2.25, z + hh - 5.4 * sc - 0.6, sc, 0, False)
            HALO.append((name, 0, F - 0.05, z + hh * 0.55, 14, 13 * sc, SC_[k]))
            H = z + hh
        # up on the roof: a pool deck with parasols and palms, plant, tanks
        for _ in range(3):
            x, y = r.uniform(-w * 0.36, w * 0.36), r.uniform(-d * 0.05, d * 0.36)
            q = r.random()
            if q < 0.5:
                g.cyl(x, y, z1, 0.06, 0.06, 2.5, 5, col=STEELD)
                g.cyl(x, y, z1 + 2.2, 1.7, 0.1, 0.7, 8, col=r.choice(PASTEL), cap=False)
            else:
                g.box(x, y, z1, r.uniform(2, 4), r.uniform(1.8, 3), r.uniform(1.4, 2.6), col=GUN)
        if board is not None:
            for X in (-3.6, 0, 3.6):
                g.box(X, 0.6, z1, 0.25, 0.25, 3.2, col=STEELD)
                g.tube([(X, 0.7, z1 + 6.4), (X, 3.6, z1)], 0.1, 4, col=STEELD)
            sign(g, board, 0, 0.3, z1 + 6.0, 1.4, 0, False)
        mesh(name, g)
        hot.append((name, w, d))

    hot = []
    specs = [(18, 12, 3, 'deco', PK, TQ, 'fin', None), (24, 12, 2, 'deco', TQ, PK, 'round', 10), (12, 12, 5, 'stucco', OR, PK, 'fin', None), (18, 12, 4, 'ribbon', TQ, OR, 'round', None), (24, 12, 3, 'stucco', PK, OR, 'fin', 13),
             (12, 12, 6, 'deco', VI, TQ, 'fin', None), (18, 15, 5, 'condo', TQ, PK, 'round', None), (24, 12, 4, 'lounge', PK, OR, 'round', 18), (18, 12, 6, 'ribbon', OR, PK, 'fin', None), (12, 15, 4, 'lounge', TQ, VI, 'fin', None),
             (24, 12, 5, 'deco', OR, TQ, 'fin', 16), (18, 12, 3, 'stucco', TQ, PK, 'round', 20)]
    for i, (w, d, f, k, c, c2, st, bb) in enumerate(specs):
        hotel(f'h{i}', 200 + i, w, d, f, k, c, c2, st, bb)

    # ---------------------------------------------------------------- the towers behind them, white and glass, setting back as they climb
    def tower(name, seed, w, d, tiers, c, c2, crown, big=None):
        r = random.Random(seed)
        g = G()
        z = W_(g, 0, 0, 0, w + 6, d + 6, 2, 'strip', (0.74, 0.7, 0.8), row=2 * r.randrange(3))
        edge(g, 0, 0, w + 6, d + 6, z, c, 0.5)
        W, D = w, d
        for i, (fl, kind, cut) in enumerate(tiers):
            W, D = W - cut * BAY, D - cut * BAY
            z0 = z
            z = W_(g, 0, 0, z, W, D, fl, kind, r.choice(TINT))
            for sx in (-1, 1):
                for sy in (-1, 1):
                    g.cyl(sx * W / 2, sy * D / 2, z0, 0.9, 0.9, z - z0 + 0.6, 10, col=CHALK)
                    if (sx * sy > 0) == (i % 2 == 0):
                        g.box(sx * (W / 2 + 0.72), sy * (D / 2 + 0.72), z0 + 1, 0.18, 0.18, z - z0 - 1.5, 'glow', lit(c if i % 2 == 0 else c2, 0.6))
            slab(g, 0, 0, W, D, z, 0.7, 1.0)
            edge(g, 0, 0, W + 2.0, D + 2.0, z + 0.2, c2 if i % 2 == 0 else c, 0.65, 0.26)
            z += 0.7
        if big is not None:
            for k, a in ((big, 0), ((big + 3) % 8, math.pi / 2)):
                X, Y = (0, -(d / 2 + 0.9)) if a == 0 else (w / 2 + 0.9, 0)
                sign(g, k, X, Y, 2 * FL + 16 + r.uniform(0, 8), 2.4, a, False)
        if crown == 'steps':
            for k in range(4):
                ww = max(2, W * (0.8 - k * 0.2))
                g.box(0, 0, z, ww, ww, 3.6, col=CHALK if k % 2 else r.choice(PASTEL))
                edge(g, 0, 0, ww, ww, z + 3.2, (c, c2)[k % 2], 0.75, 0.24)
                z += 3.6
            g.cyl(0, 0, z, 0.4, 0.08, 15, 5, 'glow', lit(c, 0.5))
        elif crown == 'fan':
            # a sunburst standing on the roof
            for s in (-1, 1):
                for k in range(9):
                    a = math.pi * (k + 0.5) / 9
                    L = W * (0.62 if k % 2 == 0 else 0.48)
                    g.tube([(0, s * 0.4, z), (math.cos(a) * L, s * 0.4, z + math.sin(a) * L)], 0.22, 4, 'glow', lit((c, c2, OR)[k % 3], 0.7))
            g.cyl(0, 0, z, W * 0.16, W * 0.16, 1.4, 14, col=CHALK)
        elif crown == 'halo':
            g.cyl(0, 0, z, W * 0.3, W * 0.3, 4, 16, col=CHALK)
            g.cyl(0, 0, z + 4, W * 0.62, W * 0.7, 2.0, 24, col=STEELD)
            loop(g, 0, 0, z + 6.0, W * 0.71, c, 0.9, 0.5, 24)
            loop(g, 0, 0, z + 3.7, W * 0.62, c2, 0.75, 0.3, 24)
        else:
            for _ in range(4):
                x, y = r.uniform(-W * 0.3, W * 0.3), r.uniform(-D * 0.3, D * 0.3)
                g.box(x, y, z, r.uniform(2, 4), r.uniform(2, 3), r.uniform(1.4, 3), col=GUN)
        mesh(name, g)

    tower('t0', 1, 24, 21, [(12, 'glass', 0), (9, 'condo', 1), (5, 'lounge', 1)], PK, TQ, 'steps', 0)
    tower('t1', 2, 21, 21, [(10, 'condo', 0), (10, 'condo', 0), (4, 'glass', 1)], TQ, PK, 'halo', 5)
    tower('t2', 3, 18, 18, [(9, 'deco', 0), (8, 'deco', 1)], OR, PK, 'fan', None)
    tower('t3', 4, 27, 18, [(8, 'lounge', 0), (12, 'glass', 1), (6, 'glass', 1)], VI, TQ, 'steps', 4)
    tower('t4', 5, 24, 18, [(14, 'ribbon', 0), (6, 'condo', 1)], OR, TQ, 'fan', 1)
    tower('t5', 6, 18, 18, [(9, 'condo', 0), (9, 'glass', 1), (7, 'glass', 0)], PK, VI, 'halo', 7)
    for k, (w, d, tiers) in enumerate(((27, 27, ((26, 'glass'), (9, 'glass'))), (36, 24, ((20, 'condo'), (7, 'lounge'))), (24, 24, ((34, 'glass'), (12, 'condo'))), (30, 30, ((16, 'ribbon'), (8, 'glass'))), (21, 21, ((30, 'condo'), (8, 'lounge'))))):
        g = G()
        z, W, D = 0, w, d
        c = (PK, TQ, VI, OR, PK)[k]
        for fl, kind in tiers:
            z = W_(g, 0, 0, z, W, D, fl, kind, TINT[(k + fl) % 6])
            edge(g, 0, 0, W, D, z - 0.5, c, 0.55, 0.8)
            W, D = W - 9, D - 9
        g.cyl(0, 0, z, 0.5, 0.1, z * 0.12, 4, col=STEELD, cap=False)
        g.ball(0, 0, z * 1.12, 0.8, 5, 3, 'glow', lit(RD, 0.9))
        mesh(f'far{k}', g)

    # ---------------------------------------------------------------- setting it out
    FRONT = 66.0

    def row(side, a0, a1, seq):
        a = a0
        for nm in seq:
            _, w, d = next(m for m in hot if m[0] == nm)
            if a + w > a1:
                break
            c = a + w / 2
            back = FRONT + d / 2 + 2.4 + R.uniform(0, 1.2)
            x, y, rot = {'e': (back, c, -math.pi / 2), 'w': (-back, c, math.pi / 2), 's': (c, -back - 24, math.pi)}[side]
            put(nm, x, y, 0, rot)
            for h in HALO:
                if h[0] == nm:
                    HL.append((x + h[1] * math.cos(rot) - (h[2] - 0.02) * math.sin(rot), y + h[1] * math.sin(rot) + (h[2] - 0.02) * math.cos(rot), h[3], rot, h[4], h[5], h[6]))
            a += w + R.choice((2.6, 2.6, 4.2))
    row('e', -86, 78, ('h7', 'h0', 'h2', 'h1', 'h8', 'h4', 'h5', 'h3', 'h9'))
    row('w', -86, 78, ('h10', 'h3', 'h5', 'h4', 'h6', 'h0', 'h9', 'h1', 'h2'))
    row('s', 17, 62, ('h6', 'h1', 'h5'))
    row('s', -62, -17, ('h2', 'h11', 'h9', 'h5'))
    near = [(100, -4, 't0', -1), (103, 38, 't2', -1), (99, -44, 't3', -1), (101, -84, 't5', -1), (-101, -10, 't1', 1), (-103, 32, 't5', 1), (-100, -52, 't2', 1), (-96, -92, 't0', 1), (46, -128, 't4', 2), (-44, -130, 't1', 2)]
    for x, y, nm, q in near:
        put(nm, x, y, 0, {-1: -math.pi / 2, 1: math.pi / 2, 2: math.pi}[q])
    pl = [(x, y, 17) for x, y, *_ in near] + [(0, -212, 40)]
    tries = 0
    while len(pl) < 11 + 62 and tries < 16000:
        tries += 1
        q, d = R.random() * TAU, 132 + 270 * R.random() ** 1.4
        x, y = math.cos(q) * d, math.sin(q) * d
        # (the sea lies open past the orange goal, the avenue past the blue; the shore curves away either side)
        if y > 40 and abs(x) < 122 + (y - 40) * 0.95 or y < 0 and abs(x) < 34 + max(0, -y - 160) * 0.12 or any(math.hypot(x - a, y - b) < 20 + e for a, b, e in pl):
            continue
        pl.append((x, y, 15))
        s = R.uniform(0.85, 1.2)
        put(f'far{R.randrange(5)}', x, y, 0, R.randrange(4) * math.pi / 2 + R.choice((0, 0, 0.4)), (s, s, R.uniform(0.55, 1.1)))
    for x, y, z, rot, w, h, c in HL:
        key = f'halo{SC_.index(c)}'
        if key not in MESH:
            g = G()
            g.poly([(-0.5, 0, -0.5), (0.5, 0, -0.5), (0.5, 0, 0.5), (-0.5, 0, 0.5)], 'halo', lit(c, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
            mesh(key, g)
        put(key, x, y, z, rot, (w * 1.5, 1, h * 1.5), 'd_')

    # ---- the landmark past the blue end: a great deco tower, stepping in as it climbs, a sun for a crown
    g = G()
    z, W = 0, 54
    z = W_(g, 0, 0, z, W, 42, 2, 'strip')
    W = 48
    for i, (fl, kind, cut, tint) in enumerate(((9, 'deco', 0, (1.25, 0.95, 1.05)), (8, 'ribbon', 9, (1.1, 1.05, 1.1)), (8, 'deco', 9, (1.3, 0.95, 1.0)), (6, 'lounge', 9, (1.1, 0.95, 1.2)))):
        W -= cut
        D = W * 0.75 // 3 * 3
        z0 = z
        z = W_(g, 0, 0, z, W, D, fl, kind, tint)
        for sx in (-1, 1):
            for k in range(3):
                g.box(sx * (W / 2 - 1.2 - k * 2.2), -D / 2 - 0.5, z0, 0.9, 1.0, z - z0 + 4 - k * 1.2, col=CHALK)
                g.box(sx * (W / 2 - 1.2 - k * 2.2), -D / 2 - 1.1, z0, 0.32, 0.2, z - z0 + 3.6 - k * 1.2, 'glow', lit((PK, OR, TQ)[k], 0.7))
        slab(g, 0, 0, W, D, z, 1.2, 1.5)
        edge(g, 0, 0, W + 3, D + 3, z + 0.35, (PK, TQ, OR, PK)[i], 0.85, 0.5)
        z += 1.2
    sign(g, 19, 0, -14.5, 74, 3.0, 0, False)
    for k in range(3):
        g.cyl(0, 0, z, 8 - k * 2, 8 - k * 2, 4, 18, col=CHALK)
        loop(g, 0, 0, z + 3.3, 8.1 - k * 2, (PK, TQ, OR)[k], 0.9, 0.5, 18)
        z += 4
    for k in range(15):
        a = math.pi * (k + 0.5) / 15
        L = 26 if k % 2 == 0 else 19
        for y in (-1.0, 1.0):
            g.tube([(math.cos(a) * 5, y, z + math.sin(a) * 5), (math.cos(a) * L, y, z + math.sin(a) * L)], 0.42, 4, 'glow', lit((OR, PK, GD)[k % 3], 0.75))
    for rr, c in ((5, PK), (12, OR)):
        g.tube([(math.cos(a) * rr, -1.0, z + math.sin(a) * rr) for a in [math.pi * k / 16 for k in range(17)]], 0.4, 4, 'glow', lit(c, 0.8))
    mesh('keep', g)
    put('keep', 0, -212, 0, math.pi)

    # ---- the avenue to it: traffic, and palms down both sides
    g = G()
    for x, dr in ((-9.0, 1), (-5.4, 1), (5.4, -1), (9.0, -1)):
        q = [(x - 1.3, -72, 0.12), (x + 1.3, -72, 0.12), (x + 1.3, -186, 0.12), (x - 1.3, -186, 0.12)]
        g.poly(q[::-1], 'flow', (1, 1, 1, 0.25 if dr < 0 else 0.75), [(114, 0), (114, 1), (0, 1), (0, 0)])
    mesh('roads', g)
    put('roads')
    for y in range(-184, -74, 11):
        for s in (-1, 1):
            put(f'palm{R.choice((0, 2, "P", "T"))}', s * 13, y, 0, R.random() * TAU, R.uniform(0.95, 1.2))

    # ---------------------------------------------------------------- the sea end: a boardwalk, the beach, the pier and its wheel
    def hut(name, a, b, c):
        """a lifeguard's hut on legs, painted like sweets"""
        g = G()
        A, B = lin(a, 0.3), lin(b, 0.3)
        for x in (-1.3, 1.3):
            for y in (-1.1, 1.1):
                g.box(x, y, 0, 0.22, 0.22, 1.9, col=CHALK)
        g.box(0, 0, 1.9, 4.6, 4.2, 0.2, col=CHALK, bottom=True)
        for k in range(6):
            g.box(-1.35 + k * 0.54, 0.3, 2.1, 0.54, 2.4, 2.3, col=A if k % 2 else B)
        g.box(0, -0.93, 2.7, 2.0, 0.08, 1.0, 'glow', lit(GD, 0.18))
        for s in (-1, 1):
            q = [(-2.3, s * 2.3, 4.2), (2.3, s * 2.3, 4.2), (2.3, 0, 5.6), (-2.3, 0, 5.6)]
            g.poly(q if s < 0 else q[::-1], 'solid', B)
            g.poly(q[::-1] if s < 0 else q, 'solid', A)
            g.box(0, s * 2.3, 4.12, 4.7, 0.12, 0.14, 'glow', lit(c, 0.7), bottom=True)
        for x in (-2.2, 2.2):
            g.tube([(x, -2.0, 2.1), (x, -2.0, 3.0), (x, 2.0, 3.0)], 0.06, 4, col=CHALK)
        g.poly([(-0.8, -2.1, 1.95), (-0.8, -5.0, 0.1), (0.8, -5.0, 0.1), (0.8, -2.1, 1.95)], 'solid', CHALK)
        g.cyl(1.9, 1.7, 5.0, 0.05, 0.05, 3.2, 4, col=STEELD)
        g.poly([(1.9, 1.7, 8.1), (3.3, 1.7, 7.7), (1.9, 1.7, 7.3)], 'solid', lin(0xff3040, 0.2))
        g.poly([(1.9, 1.7, 7.3), (3.3, 1.7, 7.7), (1.9, 1.7, 8.1)], 'solid', lin(0xff3040, 0.2))
        mesh(name, g)
    hut('hut0', 0xff7fb0, 0xffe27a, TQ)
    hut('hut1', 0x4fd8c8, 0xffa070, PK)
    put('hut0', -31, 98, 0, 0.12)
    put('hut1', 33, 100, 0, -0.1)
    put('hut1', -78, 101, 0, 0.3)
    put('hut0', 74, 98, 0, -0.35)
    g = G()
    for k in range(9):
        a0, a1 = k / 9 * TAU, (k + 1) / 9 * TAU
        P = [(math.cos(a0) * 1.7, math.sin(a0) * 1.7, 2.0), (math.cos(a1) * 1.7, math.sin(a1) * 1.7, 2.0), (0, 0, 2.75)]
        cc = lin(0xff5f9f, 0.2) if k % 3 == 0 else lin(0xfff0e0, 0.2) if k % 3 == 1 else lin(0x2fd0c4, 0.2)
        g.poly(P, 'solid', cc)
        g.poly(P[::-1], 'solid', cc)
    g.cyl(0, 0, 0, 0.05, 0.05, 2.7, 5, col=CHALK)
    for s in (-1, 1):
        g.box(s * 1.1, 0.2, 0.28, 0.75, 1.9, 0.1, col=lin(0xf4f0ee, 0.3), bottom=True)
        g.box(s * 1.1, 1.25, 0.3, 0.75, 0.1, 0.75, col=lin(0xf4f0ee, 0.3), bottom=True)
    mesh('parasol', g)
    for k in range(34):
        x, y = R.uniform(-92, 92), R.uniform(91, 109)
        if min(abs(x + 31), abs(x - 33)) > 5 and abs(x) > 9:
            put('parasol', x, y, 0, R.uniform(-0.3, 0.3))
    for k in range(46):
        x = R.uniform(17, 104) * R.choice((-1, 1))
        y = R.uniform(76, 92) + max(0, abs(x) - 60) * 0.12
        if abs(abs(x) - 32) < 6 and y > 90:
            continue
        put(f'palm{R.choice((0, 1, 2, 2, "P", "T"))}', x, y, 0, R.random() * TAU, R.uniform(0.9, 1.3))
    # the pier, lamps all along it, the big wheel at its side
    g = G()
    X = -86
    g.box(X, 160, 2.6, 12, 110, 0.5, col=lin(0x7a6452, 0.2), bottom=True)
    for y in range(108, 216, 9):
        for s in (-1, 1):
            g.cyl(X + s * 5, y, -1, 0.35, 0.35, 3.6, 6, col=GUN)
            g.cyl(X + s * 5.7, y, 3.1, 0.07, 0.05, 4.4, 4, col=CHALK)
            g.ball(X + s * 5.7, y, 7.8, 0.38, 6, 4, 'glow', lit(GD if y % 2 else PK, 0.7))
    for s in (-1, 1):
        g.box(X + s * 5.95, 160, 3.9, 0.1, 110, 0.12, col=CHALK)
        g.box(X + s * 6.02, 160, 2.7, 0.06, 110, 0.22, 'glow', lit(TQ if s > 0 else PK, 0.6))
    for y, c, cc in ((140, PK, 0), (176, TQ, 1), (206, OR, 4)):
        # halls with onion roofs
        z = W_(g, X, y, 3.1, 12, 15, 1, 'strip', row=2 * (cc % 3))
        for k in range(4):
            q = 1 - k * 0.24
            g.cyl(X, y, z + k * 1.5, 7.2 * q, 7.2 * (q - 0.2), 1.5, 14, col=PASTEL[(cc + k) % 6])
            loop(g, X, y, z + k * 1.5, 7.25 * q, c, 0.7, 0.16, 14)
        g.cyl(X, y, z + 6, 0.14, 0.04, 5, 4, 'glow', lit(c, 0.6))
    mesh('pier', g)
    put('pier')
    g = G()
    RW = 27.0
    for y in (-1.6, 1.6):
        for rr, c, t in ((RW, PK, 0.26), (RW - 2.6, TQ, 0.16), (9.0, OR, 0.2)):
            g.tube([(math.cos(a) * rr, y, math.sin(a) * rr) for a in [k / 36 * TAU for k in range(37)]], t, 4, 'glow', lit(c, 0.8))
        for k in range(18):
            a = k / 18 * TAU
            g.tube([(math.cos(a) * 1.6, y, math.sin(a) * 1.6), (math.cos(a) * RW, y, math.sin(a) * RW)], 0.11, 3, 'glow', lit((PK, TQ, VI)[k % 3], 0.55))
    for k in range(18):
        a = k / 18 * TAU
        x, z = math.cos(a) * (RW + 0.2), math.sin(a) * (RW + 0.2)
        g.tube([(x, -1.6, z), (x, 1.6, z)], 0.12, 4, col=CHALK)
        g.ball(x, 0, z, 1.35, 8, 6, col=PASTEL[k % 6])
        g.ball(x, 0, z, 1.42, 8, 2, 'glow', lit(GD, 0.25), sz=0.2)
    g.cyl(0, 0, 0, 0.01, 0.01, 0.02, 4, col=CHALK)
    mesh('wheel', g)
    put('wheel', 0, 0, -400)
    empty('hub', X + 25, 176, 33)
    g = G()
    for y in (-3, 3):
        for s in (-1, 1):
            g.tube([(X + 25, 176 + y * 0.8, 33), (X + 25 + s * 13, 176 + y, -1)], 0.55, 6, col=CHALK)
        g.cyl(X + 25, 176 + y * 0.8, 32.2, 0.01, 0.01, 0.1, 3, col=CHALK)
    g.box(X + 25, 176, 1.8, 34, 12, 0.6, col=lin(0x7a6452, 0.2), bottom=True)
    g.box(X + 25, 169.9, 2.0, 34, 0.1, 0.24, 'glow', lit(PK, 0.6))
    mesh('stage', g)
    put('stage')
    # a lighthouse out on the other side, striped, its lamp lit
    g = G()
    for k in range(8):
        a, b = 3.4 - k * 0.2, 3.2 - k * 0.2
        g.cyl(0, 0, 3 + k * 4, a, b, 4, 16, col=lin(0xff5f8f, 0.3) if k % 2 else CHALK, cap=False)
    g.cyl(0, 0, -2, 9, 7.5, 5, 12, col=GUN)
    g.cyl(0, 0, 35, 2.7, 2.7, 0.5, 16, col=GUN)
    loop(g, 0, 0, 35.5, 2.75, TQ, 0.9, 0.2, 16)
    g.cyl(0, 0, 35.5, 1.5, 1.5, 3, 10, 'glow', lit(WH, 0.9))
    g.cyl(0, 0, 38.5, 2.2, 0.1, 2.4, 12, col=lin(0xff5f8f, 0.3))
    for z in (11, 19, 27):
        loop(g, 0, 0, z, 3.5 - (z - 3) * 0.05, PK, 0.6, 0.2, 16)
    mesh('lighthouse', g)
    put('lighthouse', 104, 196, 0, 0, 1.1)

    def boat(name, c, c2):
        """a yacht under sail, its sails edged in light"""
        g = G()
        hull = [(-6, 0, 1.6), (-4.5, 1.5, 1.4), (0, 1.9, 1.3), (4.5, 1.3, 1.5), (7.5, 0, 2.1)]
        for s in (-1, 1):
            for (a, b, z0), (a1, b1, z1) in zip(hull, hull[1:]):
                q = [(a, s * b * 0.6, -0.4), (a1, s * b1 * 0.6, -0.4), (a1, s * b1, z1), (a, s * b, z0)]
                g.poly(q if s < 0 else q[::-1], 'solid', CHALK)
                q = [(a, s * (b + 0.03), z0 - 0.3), (a1, s * (b1 + 0.03), z1 - 0.3), (a1, s * (b1 + 0.03), z1 - 0.1), (a, s * (b + 0.03), z0 - 0.1)]
                g.poly(q if s < 0 else q[::-1], 'glow', lit(c, 0.7))
        g.box(-0.5, 0, 1.2, 9, 2.6, 0.3, col=lin(0x9a7a5a, 0.3))
        g.box(-0.5, 0, 1.5, 3.6, 1.7, 0.8, col=CHALK)
        g.cyl(1.0, 0, 1.5, 0.1, 0.05, 15, 5, col=CHALK, cap=False)
        for P, col in (([(0.7, 0, 2.8), (-5.2, 0.5, 2.8), (0.8, 0, 15.8)], lin(0xffd9ea, 0.1)), ([(1.4, 0, 14.0), (7.0, 0.4, 2.6), (1.6, 0.2, 3.0)], lin(0xc8fff6, 0.1))):
            g.poly(P, 'solid', col)
            g.poly(P[::-1], 'solid', col)
            g.tube(P + P[:1], 0.09, 3, 'glow', lit(c2, 0.75))
        mesh(name, g)
    boat('boat0', PK, TQ)
    boat('boat1', TQ, PK)
    boat('boat2', OR, GD)
    for x, y, k, r_, s in ((-24, 158, 0, 0.5, 1.3), (30, 190, 1, 2.8, 1.5), (62, 150, 2, 0.2, 1.1), (-44, 226, 1, 3.4, 1.6), (6, 262, 2, 0.4, 1.7), (74, 246, 0, 2.7, 1.8), (-12, 330, 0, 0.1, 2.0), (52, 340, 1, 3.2, 2.0)):
        put(f'boat{k}', x, y, 0, r_, s)

    # ---- a deco gateway over each end in the team's light: stepped pylons, three bows of neon, the scoreboard hung between
    for nm, c, e, e2 in (('gate_b', 0x5f86d8, (0.12, 0.4, 1.0), TQ), ('gate_o', 0xe08050, (1.0, 0.4, 0.06), PK)):
        g = G()
        cc = lin(c, 0.4)
        for s in (-1, 1):
            for k, (w, h) in enumerate(((4.4, 9), (3.3, 14), (2.2, 18.5))):
                g.box(s * 14.6, 0, 0, w, w, h, col=(cc, CHALK, cc)[k])
                for y in (-1, 1):
                    g.box(s * 14.6 - w / 2, y * (w / 2 + 0.04), 0.4, 0.14, 0.14, h - 0.4, 'glow', lit(e, 0.8))
                    g.box(s * 14.6 + w / 2, y * (w / 2 + 0.04), 0.4, 0.14, 0.14, h - 0.4, 'glow', lit(e, 0.8))
                    g.box(s * 14.6, y * (w / 2 + 0.04), h - 0.1, w, 0.14, 0.18, 'glow', lit(e2, 0.8))
            g.ball(s * 14.6, 0, 19.4, 1.0, 10, 7, 'glow', lit(e, 0.45))
        for k, (dr, cx) in enumerate(((0, e), (1.0, e2), (2.0, e))):
            for y in (-0.5, 0.5):
                g.tube([(math.cos(a) * (13.6 - dr), y, 16.2 + math.sin(a) * (8.6 - dr)) for a in [math.pi * q / 24 for q in range(25)]], 0.2, 5, 'glow', lit(cx, 0.85))
        g.tube([(math.cos(a) * 14.2, 0, 16.2 + math.sin(a) * 9.2) for a in [math.pi * q / 20 for q in range(21)]], 0.35, 6, col=CHALK)
        g.box(0, 0, 16.0, 27, 0.9, 0.7, col=CHALK, bottom=True)
        g.box(0, -0.35, 7.6, 17.6, 0.7, 7.9, col=INK, bottom=True)
        g.poly([(-8.5, -0.72, 7.9), (8.5, -0.72, 7.9), (8.5, -0.72, 15.2), (-8.5, -0.72, 15.2)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        for x in (-8.95, 8.95):
            g.box(x, -0.5, 7.6, 0.16, 0.16, 7.9, 'glow', lit(e, 0.8))
        for z in (7.45, 15.6):
            g.box(0, -0.5, z, 18.0, 0.16, 0.16, 'glow', lit(e2, 0.8), bottom=True)
        for x in (-7, 7):
            g.box(x, -0.2, 15.4, 0.4, 0.4, 0.8, col=STEELD)
        mesh(nm, g)
    put('gate_o', 0, 67, 0, 0)
    put('gate_b', 0, -67, 0, math.pi)

    # ---- the train: one white beam on pillars right round the ground, out past the stands
    pts = []
    V = octa(17.0)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        for k in range(12):
            pts.append(a + (b - a) * (k + 0.5) / 12)
    for _ in range(26):
        pts = [(pts[i - 1] + pts[i] * 2 + pts[(i + 1) % len(pts)]) / 4 for i in range(len(pts))]
    g = G()
    Z, M = 11.5, len(pts)
    for i in range(M):
        a, b = pts[i], pts[(i + 1) % M]
        ta, tb = (pts[(i + 1) % M] - pts[i - 1]).normalized(), (pts[(i + 2) % M] - pts[i]).normalized()
        na, nb = Vector((ta.y, -ta.x)), Vector((tb.y, -tb.x))
        sec = [(-0.55, 0), (0.55, 0), (0.55, 1.4), (-0.55, 1.4)]
        A = lambda p, nn, o, z: (p.x + nn.x * o, p.y + nn.y * o, Z + z)
        for (o0, z0), (o1, z1) in zip(sec, sec[1:] + sec[:1]):
            g.poly([A(b, nb, o0, z0), A(a, na, o0, z0), A(a, na, o1, z1), A(b, nb, o1, z1)], 'solid', CHALK)
        for o in (-0.58, 0.58):
            q = [A(b, nb, o, 0.6), A(a, na, o, 0.6), A(a, na, o, 0.85), A(b, nb, o, 0.85)]
            g.poly(q if o > 0 else q[::-1], 'glow', lit(PK if o < 0 else TQ, 0.7), [(i, 0), (i + 1, 0), (i + 1, 1), (i, 1)])
        if i % 8 == 4 and abs(a.x) > 18:
            g.cyl(a.x, a.y, 0, 0.8, 0.6, Z, 10, col=CHALK, cap=False)
            g.cyl(a.x, a.y, Z - 1.4, 0.65, 1.7, 1.4, 10, col=CHALK, cap=False)
            loop(g, a.x, a.y, Z - 1.5, 0.72, PK, 0.7, 0.16, 10)
    mesh('track', g)
    put('track')
    for i, p in enumerate(pts):
        empty('rail%03d' % i, p.x, p.y, Z + 1.4)
    g = G()
    L, W, H = 9.4, 2.7, 2.9
    sec = [(-0.42, 0), (0.42, 0), (0.5, 0.25), (0.5, 0.72), (0.36, 1.0), (-0.36, 1.0), (-0.5, 0.72), (-0.5, 0.25)]
    for k in range(8):
        (a, b), (c0, d) = sec[k], sec[(k + 1) % 8]
        side = k in (2, 6)
        g.poly([(a * W, L / 2, b * H), (a * W, -L / 2, b * H), (c0 * W, -L / 2, d * H), (c0 * W, L / 2, d * H)], 'solid', lin(0xff9ac0, 0.7) if k in (1, 7) else lin(0xf4eef4, 0.8) if not side else INK)
        if side:
            s = 1 if a > 0 else -1
            x = s * (W * 0.5 + 0.02)
            for j in range(6):
                y0, y1 = -L / 2 + 0.7 + j * 1.38, -L / 2 + 1.8 + j * 1.38
                q = [(x, y1, 0.9), (x, y0, 0.9), (x, y0, 1.95), (x, y1, 1.95)]
                g.poly(q if s < 0 else q[::-1], 'glow', lit((1.0, 0.82, 0.55), 0.4))
            q = [(x, L / 2, 0.42), (x, -L / 2, 0.42), (x, -L / 2, 0.58), (x, L / 2, 0.58)]
            g.poly(q if s < 0 else q[::-1], 'glow', lit(PK, 0.8))
    for y, s in ((L / 2, 1), (-L / 2, -1)):
        g.poly([(a * W, y, b * H) for a, b in sec][::-s], 'solid', INK)
        g.poly([(x, y + s * 0.03, z) for x, z in ((-0.9, 1.3), (0.9, 1.3), (0.7, 2.3), (-0.7, 2.3))][::-s], 'glow', lit((1, 0.95, 0.85) if s > 0 else RD, 0.7))
    mesh('train', g)
    put('train', 0, 0, -400)

    # ---------------------------------------------------------------- round the ground
    bleacher('stand', 26.0, 8, frame=lin(0x8a86a0, 0.6))
    for sx in (-1, 1):
        for y in (-20, 20):
            stand('stand', sx * 45.6, y, -math.pi / 2 * sx, 26.0, 8)
    bleacher('stand_s', 11.0, 5, frame=lin(0x8a86a0, 0.6))
    for sy in (-1, 1):
        for x in (-21, 21):
            stand('stand_s', x, sy * 55.6, 0 if sy > 0 else math.pi, 11.0, 5)
    g = G()
    L = 5.2
    for x in (0, L / 2):
        g.box(x, 0, 0, 0.12, 0.12, 1.15, col=CHALK)
    for z in (0.35, 0.62, 0.89):
        g.box(L / 2, 0, z, L, 0.06, 0.07, col=CHALK, bottom=True)
    g.box(L / 2, 0, 1.12, L, 0.16, 0.1, col=CHALK)
    g.box(L / 2, -0.07, 1.05, L, 0.05, 0.06, 'glow', lit((1, 1, 1), 0.35), bottom=True)
    for nm, c in (('rail_b', BL), ('rail_o', ON)):
        for k in range(len(g.m)):
            if g.m[k] == 'glow':
                g.c[k] = [lit(c, 0.6)] * len(g.c[k])
        mesh(nm, g)
    V = octa(2.6)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        n = round((b - a).length / L)
        d = (b - a) / n
        for k in range(n):
            p = a + d * k
            m = p + d / 2
            if abs(m.x) < 14 and abs(m.y) > 50:
                continue
            put('rail_b' if m.y < 0 else 'rail_o', p.x, p.y, 0, math.atan2(d.y, d.x), (d.length / L, 1, 1))
    # palms in round planters, lit from under
    g = G()
    g.cyl(0, 0, 0, 1.5, 1.6, 0.6, 14, col=CHALK, capc=lin(0x2a1c12, 0))
    g.cyl(0, 0, 0.36, 1.64, 1.64, 0.12, 14, 'glow', lit(PK, 0.6), cap=False)
    mesh('tub', g)
    for i, (x, y, a) in enumerate(ring(11.5, 11.5, 0.5)):
        if abs(x) < 19 and abs(y) > 50:
            continue
        put('tub', x, y, 0)
        put('palmP' if i % 2 else 'palmT', x, y, 0.4, R.random() * TAU, R.uniform(0.92, 1.15))
        empty('pool', x, y, 0)
    # a beach bar either side: bamboo, a thatch, a rail of light
    g = G()
    g.box(0, 0, 0, 5.0, 2.6, 1.15, col=lin(0xa87848, 0.2))
    g.box(0, 0, 1.15, 5.5, 3.1, 0.1, col=CHALK, bottom=True)
    g.box(0, -1.58, 1.05, 5.4, 0.08, 0.08, 'glow', lit(TQ, 0.8), bottom=True)
    g.box(0, 1.1, 1.25, 4.4, 0.3, 1.3, 'glow', lit(OR, 0.12))
    for x in (-2.5, 2.5):
        for y in (-1.3, 1.3):
            g.cyl(x, y, 0, 0.1, 0.1, 3.0, 5, col=lin(0x9a7040, 0.2))
    g.cyl(0, 0, 2.8, 4.1, 0.3, 2.2, 10, col=lin(0xb89250, 0.05), cap=False)
    g.cyl(0, 0, 2.62, 4.05, 4.12, 0.18, 10, 'glow', lit(PK, 0.55), cap=False)
    mesh('kiosk', g)
    for sx in (-1, 1):
        for y in (-2.6, 2.6):
            put('kiosk', sx * 50.5, y, 0, -math.pi / 2 * sx, 0.72)
    # flamingos in neon tube, one at each corner of the ground
    for nm, c in (('bird_p', PK), ('bird_o', OR)):
        g = G()
        g.whole = True
        bz = lambda P, n: [tuple(sum(math.comb(len(P) - 1, i) * (1 - t) ** (len(P) - 1 - i) * t ** i * p[j] for i, p in enumerate(P)) for j in (0, 1)) for t in [k / n for k in range(n + 1)]]
        T = lambda P, r, cc, a=0.85, y=0.0: g.tube([(p[0] * 9, y, p[1] * 9 + 0.7) for p in P], r, 5 if not LOW else 4, 'glow', lit(cc, a))
        body = bz([(-0.13, 0.5), (-0.2, 0.36), (0.06, 0.32), (0.3, 0.44)], 7) + bz([(0.3, 0.44), (0.2, 0.62), (0.0, 0.66), (-0.13, 0.5)], 7)[1:]
        for y in (-0.16, 0.16):
            T(body, 0.12, c, y=y)
        T(bz([(-0.02, 0.52), (0.1, 0.42), (0.27, 0.45)], 5), 0.09, c, 0.6)
        T(bz([(0.02, 0.58), (0.12, 0.5), (0.25, 0.5)], 5), 0.09, c, 0.6)
        T(bz([(-0.12, 0.5), (-0.36, 0.52), (-0.02, 0.86), (-0.15, 0.99), (-0.27, 0.98), (-0.26, 0.88)], 16), 0.15, c)
        T([(-0.26, 0.88), (-0.285, 0.8), (-0.25, 0.78)], 0.13, WH, 0.5)
        T([(0.05, 0.36), (0.03, 0.0), (-0.05, -0.02)], 0.08, GD, 0.7)
        T([(0.1, 0.37), (0.2, 0.2), (0.03, 0.16)], 0.08, GD, 0.7)
        g.cyl(0.2, 0, 0, 1.7, 1.5, 0.7, 12, col=INK)
        loop(g, 0.2, 0, 0.45, 1.68, TQ, 0.8, 0.12, 12)
        mesh(nm, g)
    for x, y, nm, a in ((44.5, 48.5, 'bird_o', -0.75), (-44.5, 48.5, 'bird_p', 0.75), (44.5, -48.5, 'bird_p', -2.4), (-44.5, -48.5, 'bird_o', 2.4)):
        put(nm, x, y, 0, a, 1.15)
    # floodlight masts at the corners, slim posts of light all round the walls
    g = G()
    g.cyl(0, 0, 0, 0.5, 0.3, 27, 8, col=CHALK)
    for z in (6, 12, 18, 24):
        g.cyl(0, 0, z, 0.52 - z * 0.008, 0.52 - z * 0.008, 0.25, 8, 'glow', lit(PK if z % 12 else TQ, 0.7), cap=False)
    g.box(0, -0.3, 26.6, 7.2, 0.5, 3.4, col=INK, bottom=True)
    for r_ in range(3):
        for k in range(6):
            x, z = -3.0 + k * 1.2, 26.9 + r_ * 1.05
            g.poly([(x - 0.45, -0.58, z), (x + 0.45, -0.58, z), (x + 0.45, -0.58, z + 0.8), (x - 0.45, -0.58, z + 0.8)], 'lamp', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    mesh('mast', g)
    for x, y in ((50, 40), (50, -40), (-50, 40), (-50, -40)):
        put('mast', x, y, 0, math.atan2(y * 0.5, x) - math.pi / 2)
        empty('beam', x, y, 28.0)
    for nm, c in (('post_b', BL), ('post_o', ON)):
        g = G()
        g.box(0, 0, 0, 0.5, 0.5, 1.4, col=CHALK)
        g.box(0, 0, 1.4, 0.09, 0.09, 21, 'glow', lit(c, 0.85))
        g.box(0, 0, 9, 0.3, 0.3, 0.5, col=CHALK)
        mesh(nm, g)
    for x, y, a in ring(1.1, 17.0):
        if abs(x) < 14 and abs(y) > 50:
            continue
        put('post_b' if y < 0 else 'post_o', x, y, 0, a)
    # cars out of the fifties, parked along the front, light under them
    def auto(name, body, c):
        g = G()
        B, CR = lin(body, 0.9), lin(0xd8dce6, 1.0)
        prof = [(-2.6, 0.55, 0.95), (-2.35, 0.4, 1.08), (-0.9, 0.36, 1.0), (0.6, 0.36, 0.98), (2.2, 0.4, 0.95), (2.6, 0.5, 0.82)]
        for (y0, b0, t0), (y1, b1, t1) in zip(prof, prof[1:]):
            for s in (-1, 1):
                q = [(s * 0.98, y0, b0), (s * 0.98, y1, b1), (s * 0.94, y1, t1), (s * 0.94, y0, t0)]
                g.poly(q if s > 0 else q[::-1], 'solid', B)
            g.poly([(-0.94, y0, t0), (0.94, y0, t0), (0.94, y1, t1), (-0.94, y1, t1)], 'solid', B)
        for y, b, t, s in ((-2.6, 0.55, 0.95, -1), (2.6, 0.5, 0.82, 1)):
            q = [(-0.96, y, b), (0.96, y, b), (0.94, y, t), (-0.94, y, t)]
            g.poly(q if s < 0 else q[::-1], 'solid', B)
        for s in (-1, 1):
            # fins, lamps
            q = [(s * 0.93, -2.7, 0.9), (s * 0.93, -1.0, 0.99), (s * 0.93, -2.6, 1.32)]
            g.poly(q, 'solid', B)
            g.poly(q[::-1], 'solid', B)
            g.box(s * 0.82, -2.66, 0.75, 0.16, 0.1, 0.3, 'glow', lit(RD, 0.9))
            g.box(s * 0.72, 2.62, 0.62, 0.28, 0.08, 0.17, 'glow', lit(WH, 0.9))
            for y in (-1.65, 1.6):
                g.tube([(s * 0.8, y, 0.36), (s * 1.0, y, 0.36)], 0.36, 10, col=lin(0x14121a, 0.2))
                g.ball(s * 0.98, y, 0.36, 0.2, 6, 4, col=CR)
        g.box(0, 2.68, 0.4, 1.9, 0.14, 0.14, col=CR, bottom=True)
        g.box(0, -2.72, 0.42, 1.9, 0.14, 0.14, col=CR, bottom=True)
        g.poly([(-0.8, 0.85, 0.98), (0.8, 0.85, 0.98), (0.7, 0.5, 1.45), (-0.7, 0.5, 1.45)][::-1], 'solid', lin(0x5a7a9a, 1.0))
        g.poly([(-0.8, 0.85, 0.98), (0.8, 0.85, 0.98), (0.7, 0.5, 1.45), (-0.7, 0.5, 1.45)], 'solid', lin(0x5a7a9a, 1.0))
        for y in (0.0, -0.9):
            g.box(0, y - 0.3, 0.98, 1.5, 0.2, 0.42, col=lin(0xf4e8e0, 0.4))
        g.box(0, 0, 0.12, 1.5, 4.2, 0.05, 'glow', lit(c, 0.8))
        mesh(name, g)
    auto('auto0', 0xff6fa5, PK)
    auto('auto1', 0x3fd0c8, TQ)
    auto('auto2', 0xffb060, OR)
    for sx in (-1, 1):
        y = -74.0
        while y < 78:
            if R.random() < 0.72:
                put(f'auto{R.randrange(3)}', sx * 63.6, y, 0, math.pi if sx > 0 else 0, 1.15)
            y += R.uniform(7.5, 10.5)
    # the street's own palms, between the cars and the hotels' terraces
    for sx in (-1, 1):
        for k in range(12):
            put(f'palm{R.choice((0, 1, 2))}', sx * (60.2 + R.uniform(-0.4, 0.4)), -76 + k * 14 + R.uniform(-2, 2), 0, R.random() * TAU, R.uniform(0.95, 1.2))
    # the big screens
    g = G()
    g.box(0, 0.3, -0.5, 20.6, 0.6, 12.4, col=INK, bottom=True)
    g.poly([(-9.8, -0.02, 0), (9.8, -0.02, 0), (9.8, -0.02, 11.4), (-9.8, -0.02, 11.4)], 'video', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    mesh('video', g)
    put('video', 87.6, -4, 38, -math.pi / 2, 1.05)
    put('video', -89.4, -10, 38, math.pi / 2, 1.05)
    put('video', 45, -117.5, 36, math.pi, 0.9)
    put('video', -44, -118.4, 36, math.pi, 0.9)
    # strings of coloured bulbs slung from the hotels to the masts
    g = G()
    for (ax, ay, bx, by, z) in ((66, 24, 50, 47, 15), (66, -30, 50, -50, 15), (-66, 20, -50, 46, 15), (-66, -26, -50, -48, 15), (26, 78, 50, 47, 12), (-26, 78, -50, 47, 12), (24, -89, 50, -47, 15), (-24, -89, -50, -47, 15)):
        f = lambda t: (ax + (bx - ax) * t, ay + (by - ay) * t, z + 3 - 16 * t * (1 - t) * 0.5 + t * 6)
        g.tube([f(k / 8) for k in range(9)], 0.04, 3, col=INK)
        n = 14 if LOW else 24
        for k in range(1, n):
            x, y, zz = f(k / n)
            c = (PK, TQ, GD, OR)[k % 4]
            g.ball(x, y, zz - 0.35, 0.3 if LOW else 0.24, 6, 4, 'glow', lit(c, 0.6))
    mesh('bulbs', g)
    put('bulbs')
    dolphin()
    # what flies: low wedges of cars, an airship
    g = G()
    B = lin(0xe6e2ee, 1.0)
    P = [(-0.95, -2.3, 0.75), (0.95, -2.3, 0.75), (0.95, 0.4, 0.8), (-0.95, 0.4, 0.8)]
    g.box(0, -0.2, 0.0, 1.9, 4.2, 0.5, col=B, bottom=True)
    g.poly([(-0.95, 1.9, 0.5), (0.95, 1.9, 0.5), (0.95, 2.6, 0.12), (-0.95, 2.6, 0.12)], 'solid', B)
    g.poly([(-0.85, -0.9, 1.0), (0.85, -0.9, 1.0), (0.9, 0.9, 0.5), (-0.9, 0.9, 0.5)], 'solid', lin(0x101018, 1.0))
    g.poly([(-0.9, -2.3, 0.5), (0.9, -2.3, 0.5), (0.85, -0.9, 1.0), (-0.85, -0.9, 1.0)], 'solid', lin(0x2a2834, 0.8))
    for s in (-1, 1):
        q = [(s * 0.9, 0.9, 0.5), (s * 0.85, -0.9, 1.0), (s * 0.9, -2.3, 0.5)]
        g.poly(q if s > 0 else q[::-1], 'solid', lin(0x101018, 1.0))
        g.box(s * 0.98, -0.2, 0.2, 0.05, 4.0, 0.09, 'glow', lit(PK, 0.9))
    g.box(0, 2.45, 0.2, 1.5, 0.12, 0.1, 'glow', lit(WH, 1.0))
    g.box(0, -2.32, 0.2, 1.8, 0.06, 0.2, 'glow', lit(RD, 1.0))
    g.box(0, 0, -0.08, 1.5, 3.6, 0.06, 'glow', lit(PK, 0.9))
    mesh('flyer', g)
    put('flyer', 0, 0, -600)
    g = G()
    # (its nose along +y)
    n, m = (14, 10) if LOW else (22, 16)
    rad = lambda s: 5.6 * math.sin(math.pi * min(1, max(0, s * 0.96 + 0.02)) ** 0.82) ** 0.62
    for i in range(n):
        for j in range(m):
            q, nr = [], []
            for a, b in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)):
                s, an = a / n, b / m * TAU
                q.append((math.cos(an) * rad(s), 15 - s * 30, math.sin(an) * rad(s)))
                nr.append(Vector((math.cos(an), 0.8 - s * 1.6, math.sin(an))).normalized()[:])
            g.poly(q[::-1], 'solid', lin(0xff8fb8, 0.5) if (j // 2) % 2 else lin(0xfff2f0, 0.5), None, False, nr[::-1])
    for s in (0.22, 0.78):
        g.tube([(math.cos(a) * (rad(s) + 0.05), 15 - s * 30, math.sin(a) * (rad(s) + 0.05)) for a in [k / 20 * TAU for k in range(21)]], 0.14, 4, 'glow', lit(TQ, 0.9))
    for a in (0.785, 2.356, 3.927, 5.498):
        c, q = math.cos(a), math.sin(a)
        F = [(c * 1.6, -11.5, q * 1.6), (c * 6.4, -13.5, q * 6.4), (c * 6.0, -16.5, q * 6.0), (c * 0.6, -15.0, q * 0.6)]
        g.poly(F, 'solid', lin(0x2fc8c0, 0.4))
        g.poly(F[::-1], 'solid', lin(0x2fc8c0, 0.4))
    g.box(0, 2, -7.4, 2.2, 6.5, 1.9, col=CHALK, bottom=True)
    g.box(0, 2, -6.6, 2.26, 5.8, 0.6, 'glow', lit(GD, 0.4))
    for s in (-1, 1):
        u0, v0, u1, v1 = signcell(16)
        q = [(s * 5.75, -s * 6.5, -3.0), (s * 5.75, s * 6.5, -3.0), (s * 5.75, s * 6.5, 3.5), (s * 5.75, -s * 6.5, 3.5)]
        g.poly(q, 'sign', (1, 1, 1, 1), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    mesh('blimp', g)
    put('blimp', 0, 0, -700)


def dolphin():
    """a dolphin of light, laid out straight like the dragons (see dragon()): x runs back from the nose as a
    share of its length, y and z in metres out from the spine; colour r: 0 body, 0.7 fin, 1 eye"""
    L = 16.0
    g = G()
    K = [(0.0, 0.12, 0.1, -0.12), (0.035, 0.3, 0.24, -0.12), (0.1, 0.42, 0.34, -0.1), (0.13, 0.78, 0.8, 0.02), (0.19, 1.15, 1.2, 0.05), (0.3, 1.55, 1.68, 0.05), (0.42, 1.62, 1.75, 0.03), (0.58, 1.3, 1.45, 0.03), (0.74, 0.74, 0.92, 0.05), (0.88, 0.3, 0.5, 0.05), (0.96, 0.16, 0.3, 0.02)]

    def at(s):
        for (a, *A), (b, *B) in zip(K, K[1:]):
            if s <= b:
                t = max(0, (s - a) / (b - a))
                t = t * t * (3 - 2 * t) if a > 0.09 else t
                return [x + (y - x) * t for x, y in zip(A, B)]
        return K[-1][1:]
    n, m = (20, 9) if LOW else (44, 16)
    for i in range(n):
        for j in range(m):
            q, nr = [], []
            for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                s, an = 0.96 * (a / n) ** 0.9, b / m * TAU
                w, h, z0 = at(s)
                q.append((s, math.cos(an) * w, z0 + math.sin(an) * h))
                nr.append((0.35 if s < 0.2 else 0.0, math.cos(an), math.sin(an)))
            u = [(0.96 * (a / n) ** 0.9 * L, b / m) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
            g.poly(q[::-1], 'holo', (0.0, 0, 0, 1), u[::-1], False, nr[::-1])

    def fin(P, nrm):
        """a fin: its outline root to tip and back; uv.x runs out to the edge"""
        k = len(P) // 2
        for i in range(k - 1):
            a, b, c, d = P[i], P[i + 1], P[len(P) - 2 - i], P[len(P) - 1 - i]
            g.poly([a, b, c, d], 'holo', (0.7, 0, 0, 1), [(i / (k - 1), 0), ((i + 1) / (k - 1), 0), ((i + 1) / (k - 1), 1), (i / (k - 1), 1)], False, [nrm] * 4)
    # (each outline: along the leading edge to the tip, then back down the trailing edge)
    fin([(0.40, 0, 1.6), (0.455, 0, 2.5), (0.515, 0, 3.15), (0.565, 0, 3.4), (0.575, 0, 3.3), (0.55, 0, 2.75), (0.54, 0, 2.2), (0.56, 0, 1.35)], (0, 1, 0))
    for s in (-1, 1):
        fin([(0.25, s * 1.3, -0.7), (0.30, s * 2.1, -1.4), (0.36, s * 2.8, -2.05), (0.42, s * 3.2, -2.5), (0.425, s * 3.1, -2.5), (0.39, s * 2.5, -2.0), (0.36, s * 1.9, -1.5), (0.345, s * 1.4, -0.95)], (0, 0.4, 1))
        fin([(0.92, 0, 0.05), (0.945, s * 0.9, 0.05), (0.985, s * 1.8, 0.02), (1.03, s * 2.45, 0.0), (1.035, s * 2.35, 0.0), (1.01, s * 1.5, 0.02), (0.995, s * 0.8, 0.05), (0.985, 0, 0.05)], (0, 0, 1))
        w, h, z0 = at(0.15)
        for k in range(6):
            a, b = k / 6 * TAU, (k + 1) / 6 * TAU
            e = lambda a, r: (0.15 + math.cos(a) * r / L, s * (w * 0.93), z0 + 0.05 + math.sin(a) * r)
            g.poly([(0.15, s * (w * 0.93 + 0.1), z0 + 0.05), e(a, 0.2), e(b, 0.2)][::s], 'holo', (1.0, 0, 0, 1))
    mesh('dolphin', g)
    put('dolphin', 0, 0, -500)
