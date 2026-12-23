# Neon Miami's walls, seven kinds in the same slots as Neo Tokyo's (run by boostfacades.py, which has the
# tools: box, cyl, room, wallgrid...): beach condominiums, glass towers, art deco hotels, Mediterranean
# houses, clubs, streamline ribbon windows, and the strip's shopfronts.
PINK_, MINT_, CREAM_, AQUA_, PEACH_, LILAC_, CHALK = (mat(n, c, 0.75) for n, c in (('m_pink', 0xf08fae), ('m_mint', 0x86dcc4), ('m_cream', 0xf6e2ba), ('m_aqua', 0x62c6d8), ('m_peach', 0xf7ae84), ('m_lilac', 0xb9a0e6), ('m_chalk', 0xf4f0ea)))
TERRA = mat('m_terra', 0xc2643c, 0.8)
LEAFY = mat('leafy', 0x3c8a4a, 0.9)
FLOWER = mat('m_flower', 0xff3f9a, 0.8, 0, 0xff3f9a, 0.25)
TEAL = mat('m_teal', 0x0f5a66, 0.3)
SUNSET = mat('neon_sunset', 0xffffff, 0.4, 0, 0xff6a2a, 9)
TURQ = mat('neon_turq', 0xffffff, 0.4, 0, 0x18f0d8, 7)


def plant(x, y, z, h=1.0, n=9):
    """a palm in a pot"""
    box(x - 0.17, x + 0.17, y - 0.17, y + 0.17, z, z + 0.32, TERRA)
    for k in range(n):
        a = k / n * math.tau + 0.3
        b = 0.42 * h
        cyl((x, y, z + 0.32), (x + math.cos(a) * b * 0.7, y + math.sin(a) * b * 0.4, z + 0.32 + h * 0.75), 0.035, LEAFY, 4)
        cyl((x + math.cos(a) * b * 0.7, y + math.sin(a) * b * 0.4, z + 0.32 + h * 0.75), (x + math.cos(a) * b * 1.4, y + math.sin(a) * b * 0.8, z + 0.32 + h * 0.55), 0.03, LEAFY, 4)


def script(x0, x1, z, h, y, m, r=0.035):
    """a word in a tube of neon, from too far off to read: loops joined in one line"""
    n = max(3, int((x1 - x0) / (h * 0.55)))
    pts = []
    for k in range(n):
        a = x0 + (x1 - x0) * k / n
        w = (x1 - x0) / n
        tall = h * (1.0 if k == 0 or R.random() < 0.3 else 0.55)
        for t in range(7):
            q = t / 7 * math.tau
            pts.append((a + w * (t / 7) + math.sin(q) * w * 0.32, y, z + tall * (0.5 - 0.5 * math.cos(q))))
    pts.append((x1, y, z))
    for a, b in zip(pts, pts[1:]):
        cyl(a, b, r, m, 5)


def condo():
    holes = [(b * BAY + 0.12, b * BAY + 2.88, f * FL + 0.2, f * FL + 2.75) for f in range(7) for b in range(4)]
    wallgrid(CHALK, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            room(x + 0.12, x + 2.88, z + 0.2, z + 2.75, 0.35, 3.0, 0.4)
            box(x + 0.12, x + 2.88, 0.2, 0.22, z + 0.2, z + 2.75, GLASS)
            for a in (0.12, 1.47, 2.82):
                box(x + a, x + a + 0.06, 0.12, 0.24, z + 0.2, z + 2.75, STEEL)
            if R.random() < 0.55:
                plant(x + R.choice((0.35, 2.6)), -0.75, z + 0.16, R.uniform(0.8, 1.3))
            if R.random() < 0.5:
                # a lounger
                a = x + R.uniform(0.8, 1.2)
                box(a, a + 1.1, -0.95, -0.5, z + 0.36, z + 0.44, R.choice((AQUA_, PINK_, PEACH_)))
                box(a + 1.0, a + 1.12, -0.95, -0.5, z + 0.4, z + 0.95, CHALK)
        # the balcony, right along: a thick white edge, a glass front, a rail
        box(0, W, -1.35, 0, z - 0.14, z + 0.16, CHALK)
        box(0, W, -1.33, -1.31, z + 0.16, z + 1.1, GLASS)
        box(0, W, -1.37, -1.28, z + 1.1, z + 1.16, STEEL)
        if f % 2 == 0:
            box(0, W, -1.4, -1.35, z - 0.04, z + 0.05, TURQ)
    for x in (0.0, 6.0):
        box(x - 0.09, x + 0.09, -1.35, 0, 0, H, PINK_)


def glass():
    holes = [(b * BAY, b * BAY + 3.0, f * FL + 0.55, f * FL + 3.35) for f in range(7) for b in range(4)]
    wallgrid(TEAL, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            room(x + 0.02, x + 2.98, z + 0.45, z + 3.3, 0.4, 4.2, 0.16, LAMP2)
            box(x, x + BAY, 0.1, 0.12, z + 0.55, z + 3.35, GLASS)
            box(x, x + BAY, -0.02, 0.08, z, z + 0.55, TEAL)
            for a in (0.0, 0.75, 1.5, 2.25):
                box(x + a - 0.03, x + a + 0.03, -0.42, 0.1, z, z + FL, MINT_ if a in (0.0, 1.5) else STEEL)
        box(0, W, -0.16, 0.05, z - 0.06, z + 0.06, STEEL)
    for x, m in ((0.0, NEON['pink']), (6.0, TURQ)):
        box(x - 0.16, x + 0.16, -0.62, 0, 0, H, CHALK)
        box(x - 0.05, x + 0.05, -0.67, -0.62, 0, H, m)


def deco():
    holes = []
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            if b == 2:
                holes += [(x + 0.55, x + 1.35, z + 0.85, z + 2.55), (x + 1.65, x + 2.45, z + 0.85, z + 2.55)]
            else:
                holes.append((x + 0.45, x + 2.55, z + 0.95, z + 2.5))
    wallgrid(PINK_, holes)
    for f in range(7):
        z = f * FL
        for a, c, z0, z1 in [h for h in holes if z <= h[2] < z + FL]:
            room(a, c, z0, z1, 0.35, 2.2, 0.5)
            box(a, c, 0.14, 0.16, z0, z1, GLASS)
            n = max(2, round((c - a) / 0.5))
            for k in range(1, n):
                box(a + (c - a) * k / n - 0.025, a + (c - a) * k / n + 0.025, 0.06, 0.16, z0, z1, CHALK)
            box(a, c, 0.06, 0.16, (z0 + z1) / 2 - 0.02, (z0 + z1) / 2 + 0.02, CHALK)
            box(a - 0.08, c + 0.08, -0.1, 0.02, z0 - 0.12, z0, CHALK)
        # the eyebrow over the windows, a tube of light tucked under its lip
        for x0, x1 in ((0.2, 5.8), (9.2, 11.8)):
            box(x0, x1, -0.62, 0, z + 2.66, z + 2.82, CHALK)
            box(x0 + 0.05, x1 - 0.05, -0.6, -0.54, z + 2.59, z + 2.65, NEON['pink'] if f % 2 == 0 else TURQ)
        # three lines run round between the storeys
        for k in range(3):
            box(0, W, -0.05, 0, z + 0.2 + k * 0.16, z + 0.28 + k * 0.16, AQUA_ if k != 1 else CHALK)
    # the middle bay: fluted piers, carried up through every storey
    for x in (6.0, 6.22, 6.44, 8.56, 8.78, 9.0):
        box(x - 0.075, x + 0.075, -0.4, 0, 0, H, CREAM_)
    box(7.42, 7.58, -0.5, 0, 0, H, CREAM_)
    box(7.46, 7.54, -0.56, -0.5, 0, H, SUNSET)


def stucco():
    holes = [(b * BAY + 0.85, b * BAY + 2.15, f * FL + 0.45, f * FL + 2.7) for f in range(7) for b in range(4)]
    wallgrid(CREAM_, holes)
    SH = [mat('shut0', 0x1fa79a, 0.6), mat('shut1', 0x2c78c4, 0.6)]
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            x0, x1, z0, z1 = x + 0.85, x + 2.15, z + 0.45, z + 2.7
            room(x0, x1, z0, z1, 0.35, 2.2, 0.55)
            box(x0, x1, 0.16, 0.18, z0, z1, GLASS)
            box(x + 1.47, x + 1.53, 0.06, 0.16, z0, z1, CHALK)
            # the arch: its corners filled in, a moulding round it
            rr, cz = 0.65, z1 - 0.65
            for k in range(12):
                h0 = cz + rr * k / 12
                w = rr - math.sqrt(max(0, rr * rr - (h0 + rr / 24 - cz) ** 2))
                if w > 0.01:
                    box(x0, x0 + w, -0.01, 0.3, h0, h0 + rr / 12, CREAM_)
                    box(x1 - w, x1, -0.01, 0.3, h0, h0 + rr / 12, CREAM_)
            for k in range(14):
                a, c = k / 14 * math.pi, (k + 1) / 14 * math.pi
                cyl((x + 1.5 + math.cos(a) * 0.72, -0.03, cz + math.sin(a) * 0.72), (x + 1.5 + math.cos(c) * 0.72, -0.03, cz + math.sin(c) * 0.72), 0.06, CHALK, 6)
            sm = SH[(f + b) % 2]
            for a in (x0 - 0.7, x1 + 0.08):
                box(a, a + 0.62, -0.08, 0, z0 + 0.1, cz + 0.2, sm)
                for k in range(9):
                    box(a + 0.07, a + 0.55, -0.11, -0.08, z0 + 0.22 + k * 0.17, z0 + 0.3 + k * 0.17, sm)
            if (f + b) % 2 == 0:
                # an iron balcony, flowers over it
                box(x + 0.6, x + 2.4, -0.75, 0, z0 - 0.14, z0 - 0.04, CHALK)
                box(x + 0.6, x + 2.4, -0.76, -0.72, z0 + 0.85, z0 + 0.9, BLACK)
                for k in range(16):
                    box(x + 0.62 + k * 0.117, x + 0.645 + k * 0.117, -0.75, -0.73, z0 - 0.04, z0 + 0.86, BLACK)
                for k in range(26):
                    a = x + R.uniform(0.6, 2.35)
                    c = z0 + R.uniform(-0.35, 0.3) * R.random() + 0.05
                    box(a, a + 0.12, -0.84, -0.74, c, c + 0.12, R.choice((FLOWER, FLOWER, LEAFY)))
            else:
                box(x0 - 0.06, x1 + 0.06, -0.12, 0, z0 - 0.1, z0, CHALK)
        box(0, W, -0.1, 0, z - 0.05, z + 0.09, TERRA)
        # a lantern on the wall
        for x in (3.0, 9.0):
            box(x - 0.1, x + 0.1, -0.3, -0.1, z + 1.75, z + 2.1, mat('lantern', 0xffffff, 0.5, 0, 0xffb060, 6))


def lounge():
    holes = [(b * BAY + 0.04, b * BAY + 2.96, f * FL + 0.45, f * FL + 2.95) for f in range(7) for b in range(4)]
    wallgrid(BLACK, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            hue = R.choice((0xff4fa8, 0x3fe6e0, 0xff8a3a, 0xc06aff, 0xff5a6a, 0xffd9a8))
            lm = mat(f'lm{hue:x}', 0xffffff, 0.5, 0, hue, 26, True)
            room(x + 0.02, x + 2.98, z + 0.45, z + 2.95, 0.4, 3.4, 0.05, lm)
            for _ in range(3):
                a = R.uniform(0.3, 2.6)
                box(x + a, x + a + 0.3, 1.4, 1.7, z + 0.45, z + 0.45 + R.uniform(1.0, 1.7), DARK)
            if R.random() < 0.5:
                plant(x + R.uniform(0.5, 2.5), 0.9, z + 0.45, 1.7, 11)
            box(x, x + 3.0, 0.1, 0.12, z + 0.45, z + 2.95, GLASS)
        box(0, W, -0.75, 0, z - 0.16, z + 0.36, CHALK)
        for k, m in enumerate((NEON['pink'], SUNSET, TURQ)):
            box(0, W, -0.81, -0.75, z - 0.08 + k * 0.15, z - 0.02 + k * 0.15, m)
    for x in (0.0, 6.0):
        box(x - 0.2, x + 0.2, -0.5, 0.1, 0, H, LILAC_)


def ribbon():
    holes = [(0.0, W, f * FL + 1.05, f * FL + 2.6) for f in range(7)]
    wallgrid(CHALK, holes)
    for f in range(7):
        z = f * FL
        for b in range(4):
            x = b * BAY
            room(x + 0.02, x + 2.98, z + 0.9, z + 2.6, 0.35, 2.6, 0.5)
            for a in (0.0, 1.0, 2.0):
                box(x + a - 0.03, x + a + 0.03, 0.06, 0.16, z + 1.05, z + 2.6, MINT_)
            if R.random() < 0.3:
                aircon(x + 1.05, 0.05, z + 1.05)
        box(0, W, 0.14, 0.16, z + 1.05, z + 2.6, GLASS)
        box(0, W, -0.5, 0, z + 2.68, z + 2.82, CHALK)
        for k in range(3):
            box(0, W, -0.07, 0, z + 0.22 + k * 0.2, z + 0.32 + k * 0.2, (AQUA_, PEACH_, AQUA_)[k])
        if f % 2:
            box(0, W, -0.53, -0.48, z + 2.6, z + 2.67, NEON['violet'])


def strip():
    """three pairs of storeys: a cafe or a shop under a striped awning and its name in neon, balconies over it"""
    CL = [0xff4f9a, 0x20c4c0, 0xff8a3a, 0x3f86ff, 0xf2c23a, 0xa45cff]
    holes = []
    for p in range(3):
        z = p * 2 * FL
        for b in range(4):
            holes.append((b * BAY + 0.15, b * BAY + 2.85, z + 0.05, z + 2.45))
            holes.append((b * BAY + 0.5, b * BAY + 2.5, z + FL + 0.45, z + FL + 2.6))
    wallgrid(CHALK, holes)
    for p in range(3):
        z = p * 2 * FL
        for b in range(4):
            x = b * BAY
            col = CL[(p * 5 + b * 2 + (b // 2)) % 6]
            hue = R.choice((0xffd9a0, 0xffb067, 0x9ff0ff, 0xff9ac8, 0xfff2de))
            lm = mat(f'sm{hue:x}', 0xffffff, 0.5, 0, hue, 34, True)
            room(x + 0.15, x + 2.85, z + 0.05, z + 2.45, 0.35, 3.2, 0.0, lm)
            box(x + 0.4, x + 2.6, 1.4, 2.4, z + 2.38, z + 2.43, lm)
            for r_ in range(3):
                box(x + 0.2, x + 2.8, 3.1, 3.4, z + 0.5 + r_ * 0.62, z + 0.54 + r_ * 0.62, WOOD)
                a = x + 0.25
                while a < x + 2.7:
                    ww = R.uniform(0.07, 0.16)
                    box(a, a + ww * 0.8, 3.12, 3.35, z + 0.54 + r_ * 0.62, z + 0.54 + r_ * 0.62 + R.uniform(0.2, 0.42), mat(f'good{R.randrange(6)}', CL[R.randrange(6)], 0.4))
                    a += ww
            box(x + 0.3, x + 2.0, 1.2, 1.6, z + 0.05, z + 1.05, R.choice((AQUA_, PINK_, WOOD)))
            box(x + 0.15, x + 2.85, 0.1, 0.12, z + 0.05, z + 2.45, GLASS)
            for a in (0.12, 1.5, 2.84):
                box(x + a, x + a + 0.05, 0.05, 0.16, z + 0.05, z + 2.45, CHALK)
            # the awning, striped
            cm = mat(f'awn{col:x}', col, 0.85, 0, col, 0.5)
            for k in range(9):
                a, c = x + 0.1 + k * 0.311, x + 0.1 + (k + 1) * 0.311
                i = len(V)
                V.extend([(a, 0, z + 2.6), (c, 0, z + 2.6), (c, -1.0, z + 2.12), (a, -1.0, z + 2.12), (c, -1.0, z + 1.9), (a, -1.0, z + 1.9)])
                for f_ in ((0, 3, 2, 1), (3, 5, 4, 2)):
                    F.append(tuple(i + q for q in f_))
                    FM.append(mi(cm if k % 2 == 0 else CHALK))
            # its name in neon on a dark board
            box(x + 0.12, x + 2.88, -0.22, 0, z + 2.66, z + 3.36, BLACK)
            ne = mat(f'ne{col:x}', 0xffffff, 0.4, 0, col, 9)
            script(x + 0.4, x + 2.55, z + 2.8, 0.42, -0.28, ne)
            box(x + 0.14, x + 2.86, -0.26, -0.22, z + 3.31, z + 3.35, ne)
            # tables out in front, a parasol over some
            if R.random() < 0.7:
                a = x + R.uniform(0.7, 2.2)
                box(a - 0.3, a + 0.3, -0.95, -0.45, z + 0.72, z + 0.77, CHALK)
                cyl((a, -0.7, z), (a, -0.7, z + 0.72), 0.04, STEEL, 6)
                for s in (-1, 1):
                    box(a + s * 0.5 - 0.14, a + s * 0.5 + 0.14, -0.9, -0.5, z + 0.42, z + 0.47, cm)
                    box(a + s * 0.62 - 0.03, a + s * 0.62 + 0.03, -0.9, -0.5, z + 0.42, z + 0.95, cm)
            else:
                plant(x + 0.45, -0.6, z, 1.4, 11)
            # over it: a room with a balcony
            zz = z + FL
            room(x + 0.5, x + 2.5, zz + 0.45, zz + 2.6, 0.35, 2.4, 0.5)
            box(x + 0.5, x + 2.5, 0.15, 0.17, zz + 0.45, zz + 2.6, GLASS)
            box(x + 1.46, x + 1.54, 0.06, 0.2, zz + 0.45, zz + 2.6, CHALK)
            box(x + 0.3, x + 2.7, -0.7, 0, zz + 0.2, zz + 0.36, PINK_ if b % 2 else MINT_)
            for k in range(3):
                box(x + 0.3, x + 2.7, -0.7, -0.66, zz + 0.62 + k * 0.25, zz + 0.67 + k * 0.25, CHALK)
        box(0, W, -0.5, 0, z + FL * 2 - 0.42, z + FL * 2 - 0.22, CHALK)
        box(0, W, -0.55, -0.5, z + FL * 2 - 0.36, z + FL * 2 - 0.29, NEON['pink'])
