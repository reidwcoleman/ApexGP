# Boostball's Miami Keys (run by boostmaps.py, which has the tools). The pitch stands on a small island in the
# sun: a marina down its east side, a road of stilt houses, a motel and a tiki bar down its west, a boatyard, a
# water tower and a lighthouse behind blue's goal, a beach behind orange's with a long cable-stayed bridge
# crossing the sea beyond it, mangrove islets all round. Where the land ends is worked out in the ground's
# shader (src/boost/render/miami.ts, LAND): ISLETS and the shore here must match it. The game moves the dolphins,
# the boats, the seaplane, the pelicans, the plane with its banner and the cars on the bridge.
# Gloss says what a painted wall is made of (world.ts stoneAt): 0.11 lapped boards or planks, 0.15 ribbed tin.
ISLETS = [(235, 215, 30), (290, 40, 36), (-70, 330, 34), (95, 380, 44), (-300, 230, 42), (250, -190, 38), (-340, 20, 45), (60, -320, 40)]


def land(x, y):
    """how far inside the shore (m): the sum in miami.ts, LAND"""
    n, s = max(y - 70, 0), max(-86 - y, 0)
    d = min(64.2 - 0.022 * n * n - 0.0022 * s * s - x, 101 + 2.5 * math.sin(x * 0.06 + 1) + 1.2 * math.sin(x * 0.17) - y)
    d = min(d, x + 157 + 2 * math.sin(y * 0.05), (1 - math.hypot(min(x + 46, 0) / 111, min(y + 34, 0) / 130)) * 115)
    return min(d, 30 - math.hypot(max(-127 - x, 0), max(y - 71, 0)))


def miami():
    people()
    CELL['broad'] = (1, 0)  # (its own sheet of leaves: a palm's frond where the others have the broadleaf spray)
    BD, TIN = 0.11, 0.15
    CHALK, INK, GLASS = lin(0xf2efe8, 0.35), lin(0x20242a, 0.4), lin(0x16303c, 1.0)
    WOOD, GREY, DOCK = lin(0x8a6a4a, 0.1), lin(0x9a948a, 0.1), lin(0xa89a84, BD)
    CONC, RUST = lin(0xc4c0b4, 0.05), lin(0x9a5a3a, 0.1)
    PASTEL = [lin(0x4fb3a5, BD), lin(0xf0a08c, BD), lin(0xf3d27a, BD), lin(0x8cc4dc, BD), lin(0xf2f0e6, BD), lin(0xd88aa0, BD)]
    ROOF = [lin(0xb9c2c4, TIN), lin(0x9a4a3a, TIN), lin(0x5f7f86, TIN), lin(0xd8d6cc, TIN)]
    BL, ON, GD, RD = (0.12, 0.45, 1.0), (1.0, 0.42, 0.06), (1.0, 0.66, 0.28), (1.0, 0.1, 0.08)
    lit = lambda c, a: (c[0], c[1], c[2], a)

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
        g.box(x, y, z - H / 2 - 0.12, W + 0.26, D * 2 - 0.04, H + 0.24, col=lin(0x6a5038, 0.1), bottom=True, rot=rot)
        for f in ((-1, 1) if both else (-1,)):
            yy = f * D
            P = lambda a, e: (x + a * c - yy * q, y + a * q + yy * c, z + e)
            g.poly([P(W / 2 * f, -H / 2), P(-W / 2 * f, -H / 2), P(-W / 2 * f, H / 2), P(W / 2 * f, H / 2)], 'sign', (1, 1, 1, 1), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


    def both(g, pts, m, col, uv=None):
        g.poly(pts, m, col, uv)
        g.poly(pts[::-1], m, col, uv[::-1] if uv else None)

    # ---------------------------------------------------------------- palms: a leaning trunk, a crown of long fronds
    def palm(name, seed, H, n, lean=1.0):
        r = random.Random(seed)
        g = G()
        ln = r.uniform(0.8, 2.0) * lean
        k_ = 5 if LOW else 9
        at = lambda t: (ln * t * t, 0.25 * math.sin(t * 2.4), H * t)
        P = [at(k / k_) for k in range(k_ + 1)]
        g.whole = True
        g.tube(P, [0.3 - 0.14 * k / k_ + (0.14 if k == 0 else 0) for k in range(k_ + 1)], 5 if LOW else 7, col=lin(0xb09a7c, 0.05))
        g.whole = False
        x0, y0, z0 = P[-1]
        for k in range(4):
            a = k * 1.57
            g.ball(x0 + math.cos(a) * 0.3, y0 + math.sin(a) * 0.3, z0 - 0.28, 0.21, 5, 3, col=lin(0x8a9a3e, 0.3))
        for k in range(n):
            low = k * 2 >= n
            a = k / n * TAU * 2.0 + r.uniform(-0.2, 0.2) + (0.5 if low else 0)
            L = min(4.6, H * 0.4) * r.uniform(0.9, 1.12)
            e = r.uniform(0.0, 0.35) if low else r.uniform(0.65, 1.1)
            seg = 3 if LOW else 5
            c, q = math.cos(a), math.sin(a)
            px, pz, line = 0.0, 0.0, [(0.0, 0.0)]
            for j in range(seg):
                px += math.cos(e) * L / seg
                pz += math.sin(e) * L / seg
                e -= (1.55 if low else 1.8) / seg
                line.append((px, pz))
            w = L * 0.17
            col = lin(r.choice((0x50703a, 0x476639, 0x607b3e)), 0.55 if low else 0.95)
            for j in range(seg):
                (a0, b0), (a1, b1) = line[j], line[j + 1]
                u0, u1 = j / seg, (j + 1) / seg
                pt = lambda d, h, s: (x0 + c * d - q * s * w, y0 + q * d + c * s * w, z0 + h - abs(s) * w * 0.22)
                nn = Vector((-(b1 - b0) * c, -(b1 - b0) * q, a1 - a0)).normalized()
                cn = (nn * 0.6 + Vector((c * 0.4, q * 0.4, 0.5))).normalized()[:]
                g.poly([pt(a0, b0, -1), pt(a1, b1, -1), pt(a1, b1, 1), pt(a0, b0, 1)], 'leaf', col, [(u0 * 0.5, 0.5), (u1 * 0.5, 0.5), (u1 * 0.5, 1.0), (u0 * 0.5, 1.0)], False, [cn] * 4)
        mesh(name, g)
    m = 0 if LOW else 3
    palm('palm0', 3, 11.5, 15 + m)
    palm('palm1', 5, 8.8, 14 + m, 1.6)
    palm('palm2', 8, 14.5, 16 + m)
    palm('palm3', 11, 18.0, 16 + m, 0.5)
    broad('mang0', 21, 7.5, 6.2, 7, 20, 3.4, 'broad', 0x2f5a26, 0x6f9040, 0x5a4636, 0.3)
    broad('mang1', 22, 5.6, 5.4, 6, 18, 3.1, 'broad', 0x2a5230, 0x5f8a44, 0x5a4636, 0.26)
    broad('bloom', 23, 3.6, 2.6, 5, 14, 1.8, 'cherry', 0xd02a7a, 0xff7ab8, 0x5a4636, 0.14)

    # ---------------------------------------------------------------- houses up on posts: boards, tin roofs, a deck round them
    def rail(g, a, b, z, col=CHALK, step=1.5):
        """posts and two bars from a to b"""
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        n = max(1, round(L / step))
        for k in range(n + 1):
            t = k / n
            g.box(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z, 0.1, 0.1, 1.05, col=col)
        for h in (0.55, 1.02):
            g.tube([(a[0], a[1], z + h), (b[0], b[1], z + h)], 0.055, 4, col=col)

    def window(g, x, y, z, w, h, side, shut=None, on=0.0):
        """in a wall facing -y (side 0), +x (1), +y (2) or -x (3)"""
        a = side * math.pi / 2
        c, q = math.cos(a), math.sin(a)
        P = lambda u, o, e: (x + u * c + o * q, y + u * q - o * c, z + e)
        fr = lambda u0, u1, e0, e1, o, col, mt='solid': g.poly([P(u0, o, e0), P(u1, o, e0), P(u1, o, e1), P(u0, o, e1)], mt, col)
        fr(-w / 2 - 0.12, w / 2 + 0.12, -0.12, h + 0.12, 0.04, CHALK)
        fr(-w / 2, w / 2, 0, h, 0.07, lit(GD, on) if on else GLASS, 'glow' if on else 'solid')
        if not LOW:
            fr(-0.03, 0.03, 0, h, 0.09, CHALK)
            fr(-w / 2, w / 2, h / 2 - 0.03, h / 2 + 0.03, 0.09, CHALK)
        if shut:
            for s in (-1, 1):
                fr(min(s * (w / 2 + 0.14), s * (w / 2 + 0.72)), max(s * (w / 2 + 0.14), s * (w / 2 + 0.72)), -0.08, h + 0.08, 0.08, shut)

    def gable(g, x, y, z, w, d, h, col, o=0.7, along='x'):
        """a pitched tin roof, its ridge along x (or y), overhanging by o"""
        X, Y = w / 2 + o, d / 2 + o
        dz = h * o / (d / 2 if along == 'x' else w / 2)
        if along == 'x':
            S = [[(x - X, y - Y, z - dz), (x + X, y - Y, z - dz), (x + X, y, z + h), (x - X, y, z + h)], [(x + X, y + Y, z - dz), (x - X, y + Y, z - dz), (x - X, y, z + h), (x + X, y, z + h)]]
        else:
            S = [[(x + X, y - Y, z - dz), (x + X, y + Y, z - dz), (x, y + Y, z + h), (x, y - Y, z + h)], [(x - X, y + Y, z - dz), (x - X, y - Y, z - dz), (x, y - Y, z + h), (x, y + Y, z + h)]]
        for q in S:
            g.poly(q, 'solid', col)
            g.poly([(a, b, c - 0.14) for a, b, c in q][::-1], 'solid', lin(0x6a5a48, 0.1))
            e = [q[0], q[1]]
            g.poly([(e[0][0], e[0][1], e[0][2] - 0.16), (e[1][0], e[1][1], e[1][2] - 0.16), e[1], e[0]], 'solid', CHALK)

    def ends(g, x, y, z, w, d, h, col, along='x'):
        """the walls' points under a gable"""
        if along == 'x':
            for s in (-1, 1):
                t = [(x + s * w / 2, y - d / 2, z), (x + s * w / 2, y + d / 2, z), (x + s * w / 2, y, z + h)]
                g.poly(t if s > 0 else t[::-1], 'solid', col)
        else:
            for s in (-1, 1):
                t = [(x + w / 2, y + s * d / 2, z), (x - w / 2, y + s * d / 2, z), (x, y + s * d / 2, z + h)]
                g.poly(t if s > 0 else t[::-1], 'solid', col)

    def house(name, seed, w, d, wall_, roof, shut, up=3.1, porch=2.6):
        r = random.Random(seed)
        g = G()
        fl = up
        X, Y0, Y1 = w / 2 + 1.5, -d / 2 - porch, d / 2 + 1.0
        for x in (-X + 0.3, -w / 6, w / 6, X - 0.3):
            for y in (Y0 + 0.3, -d / 6, Y1 - 0.3):
                g.box(x, y, 0, 0.32, 0.32, fl, col=GREY)
        if not LOW:
            for s in (-1, 1):
                g.tube([(s * (X - 0.3), Y0 + 0.3, 0.3), (s * w / 6, Y0 + 0.3, fl - 0.2)], 0.08, 4, col=GREY)
        g.box(0, (Y0 + Y1) / 2, fl, X * 2, Y1 - Y0, 0.28, col=DOCK, top=('solid', DOCK), bottom=True)
        z = fl + 0.28
        g.box(0, 0, z, w, d, 3.1, col=wall_)
        for s in (-1, 1):
            for y in (-1, 1):
                g.box(s * w / 2, y * d / 2, z, 0.2, 0.2, 3.1, col=CHALK)
        h = d * 0.3
        ends(g, 0, 0, z + 3.1, w, d, h, wall_)
        gable(g, 0, 0, z + 3.1, w, d, h, roof)
        # the porch: posts, its own lean-to roof, rails, a stair down
        for x in (-w / 2, -w / 6, w / 6, w / 2):
            g.box(x, Y0 + 0.35, z, 0.14, 0.14, 2.5, col=CHALK)
        q = [(-w / 2 - 0.7, Y0 - 0.2, z + 2.4), (w / 2 + 0.7, Y0 - 0.2, z + 2.4), (w / 2 + 0.7, -d / 2, z + 3.0), (-w / 2 - 0.7, -d / 2, z + 3.0)]
        both(g, q, 'solid', roof)
        rail(g, (-X, Y0), (w * 0.12, Y0), z)
        rail(g, (w * 0.12 + 1.4, Y0), (X, Y0), z)
        rail(g, (-X, Y0), (-X, Y1), z)
        rail(g, (X, Y0), (X, Y1), z)
        n = 6 if LOW else 11
        for k in range(n):
            t = (k + 0.5) / n
            g.box(w * 0.12 + 0.7, Y0 - 0.2 - t * fl * 0.95, z * (1 - t) - 0.1, 1.3, fl * 0.95 / n + 0.05, 0.12, col=DOCK, bottom=True)
        for x in (w * 0.12 + 0.02, w * 0.12 + 1.38):
            g.tube([(x, Y0, z + 1.0), (x, Y0 - fl, 1.0), (x, Y0 - fl, 0)], 0.05, 4, col=CHALK)
        # door, windows, shutters
        g.box(w * 0.12 + 0.7, -d / 2 - 0.03, z, 1.0, 0.08, 2.15, col=shut)
        for x in (-w * 0.34, -w * 0.1, w * 0.36):
            window(g, x, -d / 2, z + 0.95, 1.05, 1.3, 0, shut, 0.07 if r.random() < 0.5 else 0)
        for y in (-d * 0.22, d * 0.22):
            window(g, w / 2, y, z + 0.95, 1.0, 1.2, 1, shut, 0.07 if r.random() < 0.4 else 0)
            window(g, -w / 2, y, z + 0.95, 1.0, 1.2, 3, shut)
        for x in (-w * 0.25, w * 0.25):
            window(g, x, d / 2, z + 0.95, 1.1, 1.2, 2, None, 0.07 if r.random() < 0.4 else 0)
        # what's kept underneath and hung on it
        for _ in range(3):
            x, y = r.uniform(-w * 0.4, w * 0.4), r.uniform(-d * 0.3, d * 0.35)
            if r.random() < 0.5:
                g.cyl(x, y, 0, 0.3, 0.3, 0.9, 8, col=r.choice((lin(0x3f7fb0, 0.4), RUST, lin(0x4f8a6a, 0.3))))
            else:
                g.box(x, y, 0, r.uniform(0.8, 1.6), r.uniform(0.7, 1.2), r.uniform(0.5, 1.0), col=r.choice((WOOD, GREY, lin(0xd8d2c2, 0.2))), rot=r.uniform(-0.3, 0.3))
        s = r.choice((-1, 1))
        g.box(s * (w / 2 + 0.35), d * 0.4, z + 0.2, 0.6, 0.9, 0.7, col=CHALK)
        g.tube([(s * (w / 2 + 0.2), -d / 2 + 0.4, z + 3.0), (s * (w / 2 + 0.7), -d / 2 + 0.4, z + 3.5)], 0.05, 4, col=GREY)
        c = Vector((s * (w / 2 + 0.75), -d / 2 + 0.2, z + 3.6))
        for k in range(10):
            a, b = k / 10 * TAU, (k + 1) / 10 * TAU
            both(g, [c[:], (c + Vector((math.cos(a) * 0.5, -0.25, math.sin(a) * 0.5)))[:], (c + Vector((math.cos(b) * 0.5, -0.25, math.sin(b) * 0.5)))[:]], 'solid', CHALK)
        mesh(name, g)
    house('house0', 1, 9.5, 7.0, PASTEL[0], ROOF[0], CHALK)
    house('house1', 2, 8.5, 7.5, PASTEL[1], ROOF[3], lin(0x2f7f86, 0.2))
    house('house2', 3, 10.5, 6.8, PASTEL[2], ROOF[2], CHALK, 2.6)
    house('house3', 4, 8.0, 6.6, PASTEL[4], ROOF[1], lin(0x3f86a8, 0.2), 3.6)
    house('house4', 5, 9.0, 7.0, PASTEL[3], ROOF[3], CHALK, 3.0)

    # the motel: two storeys, a gallery along each, its sign on a pole out front
    g = G()
    W, D = 36.0, 9.0
    g.box(0, 0, 0, W, D, 6.6, col=lin(0xf0988a, 0.06))
    g.box(0, -0.6, 6.6, W + 1.6, D + 2.6, 0.35, col=CHALK, bottom=True)
    g.box(0, -D / 2 - 1.9 + 0.95, 3.25, W, 1.9, 0.22, col=CHALK, bottom=True)
    for k in range(10):
        g.box(-W / 2 + 0.1 + k * (W - 0.2) / 9, -D / 2 - 1.75, 0, 0.16, 0.16, 6.6, col=CHALK)
    rail(g, (-W / 2, -D / 2 - 1.75), (W / 2, -D / 2 - 1.75), 3.45, lin(0x3fb0a8, 0.3), 1.0 if not LOW else 3.0)
    for f in range(2):
        for k in range(9):
            x = -W / 2 + 2.0 + k * 4.0
            z = 0.05 + f * 3.4
            g.box(x - 0.9, -D / 2 - 0.03, z, 0.95, 0.08, 2.15, col=lin(0x2fa39a, 0.3))
            window(g, x + 0.75, -D / 2, z + 0.85, 1.5, 1.2, 0, None, 0.08 if (k * 3 + f * 5) % 4 == 0 else 0)
            if not LOW:
                g.box(x + 0.75, -D / 2 - 0.25, z + 0.1, 0.9, 0.5, 0.55, col=lin(0xd8d6cc, 0.2))
    mesh('motel', g)
    g = G()
    for x in (-1.2, 1.2):
        g.box(x, 0, 0, 0.3, 0.3, 11.5, col=CHALK)
    sign(g, 0, 0, 0, 13.6, 0.8)
    sign(g, 13 + 0, 0, 0, 7.2, 0.72)
    mesh('motelsign', g)

    # the tiki bar: open sides, a great thatch, stools, lamps on a string
    g = G()
    TH = [lin(0xb99a5e, 0.02), lin(0xa5854c, 0.02)]
    g.box(0, 0, 0, 13, 9.5, 0.35, col=DOCK, top=('solid', DOCK))
    for x in (-5.6, 0, 5.6):
        for y in (-4.0, 4.0):
            g.cyl(x, y, 0.3, 0.17, 0.14, 4.0, 7, col=WOOD)
    n = 14 if LOW else 26
    for lay in range(4):
        z0, z1 = 3.5 + lay * 1.15, 5.1 + lay * 1.25
        k0, k1 = 1 - lay * 0.24, 1 - (lay + 1.25) * 0.24
        P = lambda k, q, z: (math.copysign(abs(math.cos(k)) ** 0.55, math.cos(k)) * 7.9 * q, math.copysign(abs(math.sin(k)) ** 0.55, math.sin(k)) * 6.2 * q, z)
        for k in range(n):
            a, b = k / n * TAU, (k + 1) / n * TAU
            zz = z0 - (0.18 if k % 2 else 0)
            both(g, [P(a, k0, zz), P(b, k0, zz), P(b, max(0.02, k1), z1), P(a, max(0.02, k1), z1)], 'solid', TH[(k + lay) % 2])
    g.box(0, 0.4, 0.35, 7.2, 3.0, 1.1, col=lin(0x9a6a3c, BD))
    g.box(0, 0.4, 1.45, 7.8, 3.6, 0.12, col=lin(0x5f3f26, 0.6), bottom=True)
    g.box(0, 0.6, 1.57, 5.6, 0.5, 1.5, col=WOOD)
    for k in range(6 if LOW else 14):
        g.box(-2.6 + k * (5.2 / (5 if LOW else 13)), 0.3, 2.0, 0.14, 0.14, 0.42, col=((0.3, 0.6, 0.3, 0.9), (0.7, 0.4, 0.1, 0.9), (0.2, 0.5, 0.7, 0.9))[k % 3])
    for k in range(7):
        g.cyl(-3.3 + k * 1.1, -2.1, 0.35, 0.05, 0.05, 0.75, 4, col=STEEL)
        g.cyl(-3.3 + k * 1.1, -2.1, 1.1, 0.24, 0.24, 0.09, 8, col=lin(0xd8553a, 0.4))
    sign(g, 8, 0, -6.35, 4.35, 0.62, 0, False)
    for k in range(9):
        g.ball(-5.6 + k * 1.4, -4.4, 3.35 - 0.25 * math.sin(k / 8 * math.pi), 0.14, 6, 4, 'glow', lit(((1, 0.7, 0.3), (1, 0.3, 0.2), (0.2, 0.8, 0.7))[k % 3], 0.6))
    mesh('tiki', g)

    # ---------------------------------------------------------------- boats
    def hull(g, L, B, H, col, low, stripe=None, n=8):
        """a planing hull, bow along +y, its sheer rising to it"""
        n = 5 if LOW else n
        st = []
        for i in range(n + 1):
            t = i / n * 2 - 1
            f = max(0.0, (t + 0.1) / 1.1)
            b = B / 2 * (0.94 + 0.06 * min(1, t + 1)) * (1 - f ** 2.6 * 0.98)
            zk = -0.35 + H * 1.05 * max(0, f - 0.45) ** 2 * 2.2
            st.append((t * L / 2, b, zk, H * (0.86 + 0.3 * f * f)))
        for (y0, b0, k0, h0), (y1, b1, k1, h1) in zip(st, st[1:]):
            for s in (-1, 1):
                a = [(0, y0, k0), (0, y1, k1), (s * b1 * 0.78, y1, k1 + (h1 - k1) * 0.32), (s * b0 * 0.78, y0, k0 + (h0 - k0) * 0.32)]
                b = [a[3], a[2], (s * b1, y1, h1), (s * b0, y0, h0)]
                g.poly(a if s > 0 else a[::-1], 'solid', low)
                g.poly(b if s > 0 else b[::-1], 'solid', col)
                if stripe:
                    e = 0.03 * s
                    lo, hi = lambda bb, k, h: (s * bb * 0.93 + e, h - (h - k) * 0.3), lambda bb, k, h: (s * bb * 0.98 + e, h - (h - k) * 0.12)
                    p, q, u, v = lo(b0, k0, h0), lo(b1, k1, h1), hi(b1, k1, h1), hi(b0, k0, h0)
                    c = [(p[0], y0, p[1]), (q[0], y1, q[1]), (u[0], y1, u[1]), (v[0], y0, v[1])]
                    g.poly(c if s > 0 else c[::-1], 'solid', stripe)
            g.poly([(-b0, y0, h0 - 0.12), (b0, y0, h0 - 0.12), (b1, y1, h1 - 0.12), (-b1, y1, h1 - 0.12)], 'solid', lin(0xe6dfd0, 0.3))
        y0, b0, k0, h0 = st[0]
        g.poly([(-b0, y0, h0), (-b0 * 0.78, y0, k0 + (h0 - k0) * 0.32), (0, y0, k0), (b0 * 0.78, y0, k0 + (h0 - k0) * 0.32), (b0, y0, h0)], 'solid', col)

    def outboard(g, x, y, z):
        g.box(x, y - 0.35, z + 0.25, 0.42, 0.62, 0.75, col=lin(0x1c2026, 0.8), bottom=True)
        g.box(x, y - 0.3, z - 0.7, 0.16, 0.26, 1.0, col=lin(0x9aa0a8, 0.6))

    def console(name, hc, sc):
        """a centre-console with a hard top and rods up"""
        g = G()
        hull(g, 9.2, 2.9, 1.25, hc, lin(0x2a3a4a, 0.3), sc)
        g.box(0, -0.2, 1.05, 1.1, 1.5, 1.2, col=CHALK)
        g.poly([(-0.55, 0.62, 2.2), (0.55, 0.62, 2.2), (0.5, 0.35, 2.85), (-0.5, 0.35, 2.85)][::-1], 'solid', GLASS)
        g.box(0, -1.6, 1.05, 1.3, 0.7, 0.85, col=lin(0xe8e2d4, 0.3))
        for x in (-0.85, 0.85):
            for y in (-1.2, 0.5):
                g.tube([(x, y, 1.05), (x * 0.92, y, 3.15)], 0.05, 4, col=CHALK)
        g.box(0, -0.35, 3.15, 2.3, 2.9, 0.12, col=sc, bottom=True)
        for x in (-0.75, 0, 0.75):
            outboard(g, x, -4.6, 1.0)
        for x in (-0.9, -0.3, 0.3, 0.9):
            g.tube([(x, -1.75, 3.2), (x * 1.3, -2.6, 6.2)], 0.035, 3, col=INK)
        g.ball(0, 2.7, 1.25, 0.4, 6, 4, col=sc, sz=0.6)
        mesh(name, g)
    console('cc0', lin(0xf4f4f0, 0.7), lin(0x2f9fc0, 0.6))
    console('cc1', lin(0x2f6f86, 0.7), lin(0xf2efe6, 0.6))
    console('cc2', lin(0xf0e8d8, 0.7), lin(0xe0553a, 0.6))

    def cruiser(name, hc, sc):
        """a sport-fisherman: a long foredeck, a saloon of dark glass, a flying bridge, a tower"""
        g = G()
        hull(g, 18.5, 5.4, 2.5, hc, lin(0x5a2a2a, 0.3), sc, 10)
        g.box(0, -0.6, 2.2, 4.3, 7.0, 1.9, col=CHALK)
        g.box(0, -0.6, 2.85, 4.36, 6.4, 0.85, col=GLASS)
        g.poly([(-2.1, 2.9, 2.5), (2.1, 2.9, 2.5), (1.8, 1.7, 4.1), (-1.8, 1.7, 4.1)][::-1], 'solid', GLASS)
        both(g, [(-2.1, 2.92, 2.5), (-1.8, 1.72, 4.1), (-2.15, 1.7, 2.5)], 'solid', CHALK)
        both(g, [(2.1, 2.92, 2.5), (1.8, 1.72, 4.1), (2.15, 1.7, 2.5)], 'solid', CHALK)
        g.box(0, -1.3, 4.1, 4.5, 6.0, 0.16, col=CHALK, bottom=True)
        g.box(0, -0.9, 4.26, 3.2, 3.0, 0.95, col=CHALK)
        for x in (-1.5, 1.5):
            for y in (-3.4, 0.4):
                g.tube([(x, y, 4.2), (x * 0.85, y * 0.9, 6.6)], 0.06, 4, col=STEEL)
        g.box(0, -1.4, 6.6, 3.6, 4.6, 0.14, col=sc, bottom=True)
        for x in (-1.0, 1.0):
            g.tube([(x, -1.0, 6.7), (x * 0.4, -1.3, 9.6)], 0.05, 4, col=STEEL)
        g.box(0, -1.3, 9.5, 1.2, 1.2, 0.1, col=CHALK, bottom=True)
        for s in (-1, 1):
            g.tube([(s * 2.3, 0.0, 4.2), (s * 4.6, -4.0, 11.5)], 0.045, 3, col=CHALK)
            rail(g, (s * 2.0, 3.2), (s * 0.5, 8.4), 2.55, STEEL, 1.8)
        mesh(name, g)
    cruiser('fish0', lin(0xf6f5f0, 0.8), lin(0x1f4f80, 0.6))
    cruiser('fish1', lin(0x1f4a66, 0.8), lin(0xf2efe6, 0.5))

    def sloop(name, hc, sails):
        g = G()
        hull(g, 13.5, 3.7, 1.7, hc, lin(0x7a2a2a, 0.3), lin(0xc4392c, 0.4) if not sails else None)
        g.box(0, 0.2, 1.5, 2.1, 5.2, 0.75, col=CHALK)
        g.box(0, 0.2, 1.75, 2.14, 4.2, 0.28, col=GLASS)
        g.cyl(0, 0.9, 1.5, 0.11, 0.07, 18, 5, col=lin(0xdadfe2, 0.7), cap=False)
        g.tube([(0, 0.8, 3.3), (0, -4.9, 3.1)], 0.1, 5, col=lin(0xdadfe2, 0.7))
        if sails:
            both(g, [(0.05, 0.7, 3.5), (0.75, -4.7, 3.4), (0.05, 0.75, 18.6)], 'solid', lin(0xf8f4ea, 0.1))
            both(g, [(0, 1.1, 17.0), (0.5, 6.2, 2.6), (0.35, 1.5, 3.0)], 'solid', sails)
        else:
            g.tube([(0, 0.6, 3.55), (0, -4.7, 3.35)], 0.24, 6, col=lin(0x2f6f9a, 0.2))
        for P in ([(0, 6.4, 2.2), (0, 0.9, 18.5)], [(0, -6.4, 1.8), (0, 0.9, 18.8)], [(1.7, 0.6, 1.6), (0, 0.9, 13.5)], [(-1.7, 0.6, 1.6), (0, 0.9, 13.5)]):
            g.tube(P, 0.03 if not LOW else 0.05, 3, col=GREY)
        mesh(name, g)
    sloop('sloop0', lin(0xf4f3ee, 0.7), None)
    sloop('sloop1', lin(0x1f5a7a, 0.7), None)
    sloop('sail0', lin(0xf4f3ee, 0.7), lin(0xe2553c, 0.1))
    sloop('sail1', lin(0xf4f3ee, 0.7), lin(0x2fa3b0, 0.1))

    # ---------------------------------------------------------------- the marina: a quay, a long walk, fingers out between the boats
    def planks(g, x, y, w, d, z=0.95):
        g.box(x, y, z - 0.2, w, d, 0.2, col=DOCK, top=('solid', DOCK), bottom=True)
    g = G()
    planks(g, 69.5, -8, 5.0, 152)
    for y in range(-82, 68, 7):
        for x in (67.4, 71.6):
            g.cyl(x, y, -1.2, 0.2, 0.2, 3.1, 6, col=WOOD)
            g.cyl(x, y, 1.9, 0.24, 0.05, 0.25, 6, col=CHALK)
    for k in range(6):
        y = -72 + k * 25.5
        planks(g, 87, y, 30, 2.6)
        for x in range(76, 104, 8):
            for s in (-1, 1):
                g.cyl(x, y + s * 1.35, -1.2, 0.17, 0.17, 3.4, 5, col=WOOD)
        for x in (78, 94):
            g.box(x, y, 0.95, 0.3, 0.3, 1.0, col=CHALK)
            g.box(x, y, 1.95, 0.34, 0.34, 0.24, 'glow', lit(GD, 0.35))
    g.box(63.4, -8, 0, 1.6, 156, 0.75, col=CONC)
    mesh('docks', g)
    put('docks')
    r = random.Random(12)
    bs = ['cc0', 'cc1', 'cc2', 'sloop0', 'sloop1', 'fish0', 'fish1']
    for k in range(6):
        y = -72 + k * 25.5
        for s in (-1, 1):
            for x in ((79, 89, 98) if (k + s) % 3 else (82, 96)):
                b = bs[(k * 5 + x + (s > 0) * 2) % 7]
                off = {'c': 6.4, 's': 8.6, 'f': 11.2}[b[0]]
                put(b, x, y + s * off, 0, (0 if s < 0 else math.pi) + r.uniform(-0.03, 0.03), 1.0)
    # the bait shop at the head of the docks, the harbour master's hut, a fuel pump
    g = G()
    g.box(0, 0, 0, 9, 6.5, 3.3, col=PASTEL[3])
    ends(g, 0, 0, 3.3, 9, 6.5, 2.0, PASTEL[3])
    gable(g, 0, 0, 3.3, 9, 6.5, 2.0, ROOF[1], 0.9)
    sign(g, 9, 0, -3.55, 4.2, 0.6, 0, False)
    g.box(-1.6, -3.3, 0, 1.1, 0.08, 2.2, col=CHALK)
    window(g, 1.5, -3.25, 0.95, 2.4, 1.3, 0, lin(0xe2553c, 0.2), 0.1)
    for y in (-1.4, 1.4):
        window(g, 4.5, y, 1.0, 1.2, 1.2, 1, lin(0xe2553c, 0.2))
        window(g, -4.5, y, 1.0, 1.2, 1.2, 3, lin(0xe2553c, 0.2))
    g.box(3.6, -4.1, 0, 1.4, 0.8, 1.7, col=lin(0xe8f0f4, 0.5))
    for x in (-3.8, -3.0):
        g.box(x, -3.9, 0, 0.7, 0.7, 0.6, col=lin(0xd8553a, 0.3))
    mesh('bait', g)
    put('bait', 59.6, -66, 0, -math.pi / 2)
    put('bait', 59.6, 62, 0, -math.pi / 2)

    # ---------------------------------------------------------------- the west side: the road, houses, the motel, the bar, poles and wires
    for y, nm in ((-128, 'house2'), (-106, 'house3'), (-62, 'house0'), (-42, 'house1'), (34, 'house4'), (54, 'house2'), (74, 'house0')):
        put(nm, -96, y, 0, math.pi / 2, 1.15)
    for x, y, nm in ((-126, -118, 'house4'), (-128, -50, 'house2'), (-126, -20, 'house3'), (-128, 44, 'house1'), (-124, 66, 'house3')):
        put(nm, x, y, 0, math.pi / 2 + 0.1, 1.2)
    put('motel', -97, -4, 0, math.pi / 2, 1.1)
    put('motelsign', -84.5, 17, 0, math.pi / 2 - 0.25)
    put('tiki', -60.5, 52, 0, math.pi / 2, 1.1)
    put('tiki', 0, 84, 0, math.pi, 1.15)
    g = G()
    g.box(0, 0, 0, 0.3, 0.3, 10.5, col=lin(0x7a644e, 0.05))
    for z in (9.6, 8.6):
        g.box(0, 0, z, 0.16, 2.6, 0.16, col=lin(0x7a644e, 0.05), bottom=True)
    g.cyl(0.35, 0, 7.4, 0.26, 0.26, 0.9, 7, col=lin(0x9aa2a4, 0.3))
    g.tube([(0, 0, 8.0), (1.9, 0, 8.5)], 0.06, 4, col=GREY)
    g.box(2.1, 0, 8.4, 0.7, 0.3, 0.12, 'glow', lit(GD, 0.7), bottom=True)
    mesh('pole', g)
    ys = list(range(-150, 88, 26))
    g = G()
    for i, y in enumerate(ys):
        put('pole', -69.4, y, 0, math.pi)
        if i:
            for x in (-1.1, 0, 1.1):
                g.tube([(-69.4, ys[i - 1] + x + (26 - 0) * t, 9.75 - 3.0 * t * (1 - t)) for t in [k / 6 for k in range(7)]], 0.03 if not LOW else 0.05, 3, col=INK)
    mesh('wires', g)
    put('wires')

    # cars: a long old coupe, a pickup
    def auto(name, body, pick=False):
        g = G()
        B, CR = lin(body, 0.8), lin(0xd8dce6, 1.0)
        prof = [(-2.6, 0.5, 0.95), (-2.4, 0.4, 1.02), (-0.9, 0.36, 1.0), (0.7, 0.36, 0.98), (2.2, 0.4, 0.92), (2.6, 0.5, 0.8)]
        for (y0, b0, t0), (y1, b1, t1) in zip(prof, prof[1:]):
            for s in (-1, 1):
                q = [(s * 0.98, y0, b0), (s * 0.98, y1, b1), (s * 0.94, y1, t1), (s * 0.94, y0, t0)]
                g.poly(q if s > 0 else q[::-1], 'solid', B)
            g.poly([(-0.94, y0, t0), (0.94, y0, t0), (0.94, y1, t1), (-0.94, y1, t1)], 'solid', lin(0x3a2f28, 0.1) if pick and y1 <= -0.8 else B)
        for y, b, t, s in ((-2.6, 0.5, 0.95, -1), (2.6, 0.5, 0.8, 1)):
            q = [(-0.96, y, b), (0.96, y, b), (0.94, y, t), (-0.94, y, t)]
            g.poly(q if s < 0 else q[::-1], 'solid', B)
        c0, c1, rf = (-0.75, 0.85, 1.62) if pick else (-1.5, 0.95, 1.46)
        for a, b, m_ in (((c1, 0.97), (c1 - 0.6, rf), GLASS), ((c0, 0.99), (c0 + (0.12 if pick else 0.7), rf), GLASS)):
            q = [(-0.86, a[0], a[1]), (0.86, a[0], a[1]), (0.72, b[0], b[1]), (-0.72, b[0], b[1])]
            both(g, q, 'solid', m_)
        f0, f1 = c0 + (0.12 if pick else 0.7), c1 - 0.6
        g.poly([(-0.72, f0, rf), (0.72, f0, rf), (0.72, f1, rf), (-0.72, f1, rf)], 'solid', B)
        for s in (-1, 1):
            q = [(s * 0.87, c0, 0.99), (s * 0.87, c1, 0.97), (s * 0.73, f1, rf), (s * 0.73, f0, rf)]
            g.poly(q if s > 0 else q[::-1], 'solid', GLASS)
            g.box(s * 0.78, -2.62, 0.62, 0.3, 0.06, 0.16, 'glow', lit(RD, 0.3))
            g.box(s * 0.72, 2.6, 0.58, 0.28, 0.06, 0.17, 'glow', lit((1, 0.95, 0.8), 0.3))
            for y in (-1.65, 1.6):
                g.tube([(s * 0.8, y, 0.36), (s * 1.0, y, 0.36)], 0.36, 10, col=lin(0x14121a, 0.2))
                g.ball(s * 0.98, y, 0.36, 0.2, 6, 4, col=CR)
        for y in (2.66, -2.66):
            g.box(0, y, 0.4, 1.9, 0.12, 0.14, col=CR, bottom=True)
        mesh(name, g)
    auto('auto0', 0x58b0b8)
    auto('auto1', 0xe89a30)
    auto('auto2', 0xb83a30, True)
    auto('auto3', 0xe8e4d8, True)
    y = -150.0
    while y < 82:
        if R.random() < 0.62:
            put(f'auto{R.randrange(4)}', -83.0, y, 0, math.pi / 2 + R.uniform(-0.06, 0.06) if abs(y + 4) < 22 else R.choice((0, math.pi)), 1.12)
        y += R.uniform(6.5, 13)

    # ---------------------------------------------------------------- behind blue's goal: the boatyard, the water tower, the lighthouse
    g = G()
    W, D, H = 34.0, 24.0, 10.5
    TN = lin(0x8fb0b4, TIN)
    for s in (-1, 1):
        q = [(s * W / 2, -D / 2, 0), (s * W / 2, D / 2, 0), (s * W / 2, D / 2, H), (s * W / 2, -D / 2, H)]
        g.poly(q if s > 0 else q[::-1], 'solid', TN)
        g.poly([(a * 0.995, b, c) for a, b, c in q][::-1] if s > 0 else [(a * 0.995, b, c) for a, b, c in q], 'solid', lin(0x5f7478, TIN))
        # (the front: a wide door left open between two wings)
        g.box(s * (W / 2 - 4.5), -D / 2, 0, 9.0, 0.3, H, col=TN)
    g.box(0, -D / 2, 8.4, 16.2, 0.3, 2.1, col=TN, bottom=True)
    g.box(0, D / 2, 0, W, 0.3, H, col=TN)
    ends(g, 0, 0, H, W, D, 4.2, TN, 'y')
    gable(g, 0, 0, H, W, D, 4.2, lin(0xc9cdc8, TIN), 0.8, 'y')
    sign(g, 14, 0, -D / 2 - 0.55, 11.6, 1.35, 0, False)
    for k in range(3):
        g.box(0, -D / 2 + 5 + k * 7, 9.6, 10, 0.3, 0.2, 'glow', lit((1, 0.95, 0.85), 0.35), bottom=True)
    for x in (-13, 13):
        for k in range(3):
            window(g, x + (k - 1) * 2.2, -D / 2 - 0.16, 3.2, 1.5, 1.3, 0)
    mesh('shed', g)
    put('shed', -12, -104, 0, math.pi, 1.1)
    g = G()
    for y in (-3.4, 0, 3.4):
        for s in (-1, 1):
            g.tube([(s * 1.6, y, 0), (s * 0.7, y, 1.7)], 0.09, 4, col=lin(0x3f6fa8, 0.3))
        g.box(0, y, 0, 3.4, 0.2, 0.16, col=lin(0x3f6fa8, 0.3))
    mesh('cradle', g)
    for x, y, b, a, s in ((-12, -101, 'fish0', 0.0, 1.0), (20, -92, 'cc1', 0.5, 1.0), (31, -100, 'cc2', 0.35, 1.0), (-42, -94, 'sloop1', 0.2, 1.0), (42, -112, 'cc0', 0.4, 1.0), (-52, -108, 'cc0', 2.6, 1.0)):
        put('cradle', x, y, 0, a, (1, 1.4 if b[0] != 'c' else 1, 1))
        put(b, x, y, 1.9, a, s)
    # the travelling hoist: a blue gantry on wheels
    g = G()
    BU = lin(0x2f6fb0, 0.5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.box(sx * 4.2, sy * 5.0, 0.7, 0.5, 0.5, 9.5, col=BU)
            g.tube([(sx * 3.9, sy * 5.0, 0.6), (sx * 4.5, sy * 5.0, 0.6)], 0.6, 10, col=INK)
        g.box(sx * 4.2, 0, 10.2, 0.6, 11.0, 0.7, col=BU, bottom=True)
        g.box(sx * 4.2, 0, 1.2, 0.4, 10.5, 0.4, col=BU, bottom=True)
    g.box(0, 5.0, 10.2, 8.8, 0.6, 0.7, col=BU, bottom=True)
    for y in (-2.6, 2.6):
        for s in (-1, 1):
            g.tube([(s * 4.0, y, 10.2), (s * 2.0, y, 3.2), (0, y, 2.2)], 0.09, 4, col=lin(0xe8b830, 0.2))
    mesh('hoist', g)
    put('hoist', 46, -88, 0, 0.0)
    put('sloop0', 46, -88, 2.8, 0.0)
    # the water tower: a ball on a stem, a band of paint round it, the arena's name
    g = G()
    n = 6
    for k in range(n):
        a = k / n * TAU
        g.tube([(math.cos(a) * 6.4, math.sin(a) * 6.4, 0), (math.cos(a) * 4.6, math.sin(a) * 4.6, 27)], 0.36, 6, col=CHALK)
        for z0, z1 in ((0, 9), (9, 18), (18, 27)):
            b = a + TAU / n
            w0, w1 = 6.4 - 1.8 * z0 / 27, 6.4 - 1.8 * z1 / 27
            g.tube([(math.cos(a) * w0, math.sin(a) * w0, z0), (math.cos(b) * w1, math.sin(b) * w1, z1)], 0.07 if not LOW else 0.1, 3, col=GREY)
            g.tube([(math.cos(a) * w1, math.sin(a) * w1, z1), (math.cos(b) * w1, math.sin(b) * w1, z1)], 0.14, 4, col=CHALK)
    g.cyl(0, 0, 0, 0.9, 0.9, 27, 10, col=CHALK, cap=False)
    pr = [(0.9, 25.0), (5.2, 27.2), (6.7, 29.6), (7.0, 31.5), (7.0, 34.0), (6.4, 36.4), (4.0, 38.4), (0.3, 39.4)]
    for (r0, z0), (r1, z1) in zip(pr, pr[1:]):
        g.cyl(0, 0, z0, r0, r1, z1 - z0, 22, col=lin(0x46b4b0, 0.3) if 31 < z0 < 34 else CHALK, cap=False)
    g.cyl(0, 0, 29.4, 7.6, 7.6, 0.14, 18, col=GREY)
    g.cyl(0, 0, 39.3, 0.1, 0.1, 2.4, 4, col=GREY)
    g.ball(0, 0, 41.8, 0.3, 6, 4, 'glow', lit(RD, 0.8))
    for a in (0, 2.094, 4.189):
        u0, v0, u1, v1 = signcell(19)
        m_ = 7
        for k in range(m_):
            q0, q1 = (k / m_ - 0.5) * 1.15, ((k + 1) / m_ - 0.5) * 1.15
            P = lambda q, z: (math.sin(q + a) * 7.08, -math.cos(q + a) * 7.08, z)
            U_ = lambda t: u0 + (u1 - u0) * (0.06 + 0.88 * t)
            g.poly([P(q0, 31.1), P(q1, 31.1), P(q1, 34.4), P(q0, 34.4)], 'sign', (1, 1, 1, 1), [(U_(k / m_), v0 + 0.012), (U_((k + 1) / m_), v0 + 0.012), (U_((k + 1) / m_), v1 - 0.012), (U_(k / m_), v1 - 0.012)])
    mesh('tower', g)
    put('tower', -58, -124, 0, math.pi, 1.0)
    g = G()
    for k in range(8):
        a, b = 3.6 - k * 0.2, 3.4 - k * 0.2
        g.cyl(0, 0, 1.5 + k * 4.2, a, b, 4.2, 18, col=lin(0xc83a32, 0.3) if k % 2 else CHALK, cap=False)
    g.cyl(0, 0, 0, 5.5, 4.6, 1.5, 12, col=CONC)
    g.cyl(0, 0, 35.1, 2.9, 2.9, 0.4, 16, col=INK)
    g.cyl(0, 0, 35.5, 1.6, 1.6, 3, 10, 'glow', lit((1, 0.9, 0.7), 0.8))
    for k in range(8):
        g.tube([(math.cos(k * 0.785) * 2.8, math.sin(k * 0.785) * 2.8, 35.5), (math.cos(k * 0.785) * 2.8, math.sin(k * 0.785) * 2.8, 36.6)], 0.05, 3, col=INK)
    g.cyl(0, 0, 38.5, 2.3, 0.1, 2.4, 14, col=lin(0xc83a32, 0.3))
    mesh('light', g)
    put('light', 52, -142, 0, 0, 1.15)

    # ---------------------------------------------------------------- the beach past orange's goal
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
        g.box(0, -0.93, 2.7, 2.0, 0.08, 1.0, col=GLASS)
        for s in (-1, 1):
            q = [(-2.3, s * 2.3, 4.2), (2.3, s * 2.3, 4.2), (2.3, 0, 5.6), (-2.3, 0, 5.6)]
            g.poly(q if s < 0 else q[::-1], 'solid', B)
            g.poly(q[::-1] if s < 0 else q, 'solid', A)
            g.box(0, s * 2.3, 4.12, 4.7, 0.12, 0.14, col=CHALK, bottom=True)
        for x in (-2.2, 2.2):
            g.tube([(x, -2.0, 2.1), (x, -2.0, 3.0), (x, 2.0, 3.0)], 0.06, 4, col=CHALK)
        g.poly([(-0.8, -2.1, 1.95), (-0.8, -5.0, 0.1), (0.8, -5.0, 0.1), (0.8, -2.1, 1.95)], 'solid', CHALK)
        g.cyl(1.9, 1.7, 5.0, 0.05, 0.05, 3.2, 4, col=STEEL)
        g.poly([(1.9, 1.7, 8.1), (3.3, 1.7, 7.7), (1.9, 1.7, 7.3)], 'solid', lin(0xff3040, 0.2))
        g.poly([(1.9, 1.7, 7.3), (3.3, 1.7, 7.7), (1.9, 1.7, 8.1)], 'solid', lin(0xff3040, 0.2))
        mesh(name, g)
    TQ, PK = None, None
    hut('hut0', 0xf4b0a0, 0xfff0d0, None)
    hut('hut1', 0x58c0b8, 0xfff0d0, None)
    put('hut0', -30, 92, 0, 0.12)
    put('hut1', 31, 91, 0, -0.1)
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
    for k in range(24):
        x, y = R.uniform(-90, 52), R.uniform(84, 96)
        if min(abs(x + 30), abs(x - 31)) > 5 and abs(x) > 12:
            put('parasol', x, y, 0, R.uniform(-0.3, 0.3))
    # surfboards stood in the sand, kayaks in a rack
    g = G()
    for k, c in enumerate((0xe2553c, 0x2fa3b0, 0xf3d27a, 0xf4f0e6, 0x3f6fb0)):
        P = [(math.sin(t * math.pi) ** 0.6 * 0.34, t * 3.0) for t in [j / 8 for j in range(9)]]
        o = [(k * 0.9 + a, 0.1 * b, b * 0.97) for a, b in P] + [(k * 0.9 - a, 0.1 * b, b * 0.97) for a, b in P[::-1][1:-1]]
        both(g, o, 'solid', lin(c, 0.7))
        g.poly([(k * 0.9 - 0.04, -0.03, 0.2), (k * 0.9 + 0.04, -0.03, 0.2), (k * 0.9 + 0.04, 0.25, 2.8), (k * 0.9 - 0.04, 0.25, 2.8)], 'solid', CHALK)
    mesh('boards', g)
    for x, y, a in ((-14, 80, 0.2), (13, 80, -0.3), (-57, 40, 1.5), (-57, -30, 1.6)):
        put('boards', x, y, 0, a)

    # ---- the bridge: a long low deck on piers climbing to a high span hung from two pylons
    g = G()
    A, B_ = Vector((-620, 150)), Vector((620, 330))
    ax = (B_ - A).normalized()
    nx = Vector((-ax.y, ax.x))
    LEN = (B_ - A).length
    hz = lambda s: 9 + 27 * math.exp(-((s - LEN / 2) / 210) ** 2)
    pos = lambda s, o, z: ((A + ax * s + nx * o).x, (A + ax * s + nx * o).y, z)
    n = 46 if LOW else 84
    for i in range(n):
        s0, s1 = i / n * LEN, (i + 1) / n * LEN
        z0, z1 = hz(s0), hz(s1)
        for (o0, d0), (o1, d1), c in (((-5.5, 0), (5.5, 0), lin(0x8a8a86, 0.1)), ((5.5, 0), (5.5, 1.0), CONC), ((5.5, 1.0), (5.8, 1.0), CONC), ((5.8, 1.0), (5.8, -0.5), CONC), ((5.8, -0.5), (3, -2.2), CONC), ((3, -2.2), (-3, -2.2), CONC), ((-3, -2.2), (-5.8, -0.5), CONC), ((-5.8, -0.5), (-5.8, 1.0), CONC), ((-5.8, 1.0), (-5.5, 1.0), CONC), ((-5.5, 1.0), (-5.5, 0), CONC)):
            g.poly([pos(s0, o0, z0 + d0), pos(s0, o1, z0 + d1), pos(s1, o1, z1 + d1), pos(s1, o0, z1 + d0)][::-1], 'solid', c)
    s = 14.0
    while s < LEN:
        if abs(s - LEN / 2) > 70:
            p = pos(s, 0, 0)
            a = math.atan2(ax.y, ax.x)
            for o in (-3.4, 3.4):
                q = pos(s, o, 0)
                g.cyl(q[0], q[1], -1, 0.9, 0.9, hz(s) - 1.6, 8, col=CONC, cap=False)
            g.box(p[0], p[1], hz(s) - 3.2, 2.0, 10.0, 1.2, col=CONC, bottom=True, rot=a)
        s += 27.0
    for sd in (-1, 1):
        s = LEN / 2 + sd * 62
        a = math.atan2(ax.y, ax.x)
        TOP = 92.0
        for o in (-1, 1):
            q0, q1, q2 = pos(s, o * 9.5, -1), pos(s, o * 7.0, hz(s)), pos(s, o * 1.6, TOP)
            g.tube([q0, q1, q2], [2.1, 1.8, 1.3], 6, col=CHALK)
        p = pos(s, 0, 0)
        g.box(p[0], p[1], hz(s) - 4, 2.6, 15.0, 1.8, col=CHALK, bottom=True, rot=a)
        g.box(p[0], p[1], TOP - 2, 2.6, 4.4, 10, col=CHALK, rot=a)
        g.ball(p[0], p[1], TOP + 9, 0.8, 6, 4, 'glow', lit(RD, 0.8))
        m_ = 7 if LOW else 10
        for k in range(m_):
            t = (k + 1) / m_
            for e in (-1, 1):
                s2 = s + e * (6 + 54 * t)
                g.tube([pos(s, 0, TOP + 5 - 16 * (1 - t)), pos(s2, 0, hz(s2) + 0.2)], 0.34, 3, col=lin(0xe8e2cc, 0.4))
    for k in range(int(LEN / 34)):
        s = 10 + k * 34
        q = pos(s, 5.6, hz(s) + 1)
        e = pos(s, 3.4, hz(s) + 8.6)
        g.tube([q, (q[0], q[1], q[2] + 7.4), e], 0.1, 4, col=GREY)
        g.box(e[0], e[1], e[2] - 0.1, 1.2, 0.4, 0.14, 'glow', lit(GD, 0.7), bottom=True)
    mesh('farbridge', g)
    put('farbridge')
    for i in range(41):
        s = i / 40 * LEN
        p = pos(s, 2.6, hz(s))
        empty('rail%03d' % i, *p)

    # ---- the city over the bay, pale in the haze
    r = random.Random(6)
    for k in range(5):
        g = G()
        w, d, h = ((26, 22, 95), (34, 20, 70), (22, 22, 120), (40, 24, 56), (24, 30, 84))[k]
        gl = lin((0xe8eef0, 0xf2e6dc, 0xdce8ee, 0xf4f0ea, 0xe4e6ee)[k], (0.12, 0.3, 0.12, 0.3, 0.6)[k])
        g.box(0, 0, 0, w, d, h, 'win', gl)
        g.box(0, 0, h, w * 0.6, d * 0.6, h * 0.12, 'win', gl)
        g.ball(0, 0, h * 1.13 + 1, 0.9, 5, 3, 'glow', lit(RD, 0.7))
        mesh(f'sky{k}', g)
    for k in range(34):
        a = -2.25 + (k + r.random()) / 34 * 1.35
        d = r.uniform(900, 1180)
        put(f'sky{r.randrange(5)}', math.cos(a) * d, math.sin(a) * d, -2, r.choice((0.1, 0.4, 0.9)), (1.1, 1.1, r.uniform(0.6, 1.5) * (1.25 - abs(a + 1.6) * 0.8)))

    # ---- the islets, thick with mangrove, a leaning palm or two on the sand
    r = random.Random(9)
    for x, y, q in ISLETS:
        for k in range(int(q * (0.32 if LOW else 0.5))):
            a, d = r.random() * TAU, q * 0.66 * math.sqrt(r.random())
            put(f'mang{r.randrange(2)}', x + math.cos(a) * d, y + math.sin(a) * d, -0.8, r.random() * TAU, r.uniform(1.0, 1.6))
        for k in range(3):
            a = r.random() * TAU
            put('palm1', x + math.cos(a) * q * 0.8, y + math.sin(a) * q * 0.8, 0, a, r.uniform(0.9, 1.2))
    for k in range(26 if LOW else 40):
        a = r.uniform(3.35, 4.6)
        put(f'mang{r.randrange(2)}', -46 + math.cos(a) * r.uniform(100, 116), -34 + math.sin(a) * r.uniform(122, 138), -0.6, r.random() * TAU, r.uniform(0.9, 1.4))
    for x, y, k, a, s in ((150, 165, 0, 0.6, 1.3), (-150, 185, 1, 2.6, 1.3), (212, 112, 1, 4.0, 1.4), (62, 236, 0, 5.4, 1.3), (180, -76, 0, 1.2, 1.4), (-215, 130, 1, 0.3, 1.4), (225, -10, 1, 2.2, 1.5), (-40, 232, 1, 1.0, 1.3)):
        put(f'sail{k}', x, y, 0, a, s)
    for x, y, b, a in ((122, 20, 'cc0', 0.4), (136, -96, 'fish1', 2.0), (110, 96, 'cc2', 1.1), (12, 126, 'cc1', 2.4), (-60, 122, 'cc0', 5.0)):
        put(b, x, y, 0, a)

    # ---------------------------------------------------------------- a timber gate over each end: the board, and a marlin leaping over it
    def marlin(g, x, y, z, s, back, a0):
        """nose along +x, leaping at a0"""
        c, q = math.cos(a0), math.sin(a0)
        T = lambda u, v, w: (x + (u * c - w * q) * s, y + v * s, z + (u * q + w * c) * s)
        K = [(-5.2, 0.10, 0.16), (-4.4, 0.22, 0.34), (-2.6, 0.5, 0.78), (-0.4, 0.78, 1.22), (1.4, 0.8, 1.2), (2.9, 0.56, 0.84), (3.8, 0.28, 0.42), (4.4, 0.12, 0.17), (7.2, 0.02, 0.03)]
        n = 7 if LOW else 12
        bend = lambda u: 0.035 * u * u * -1
        for (u0, w0, h0), (u1, w1, h1) in zip(K, K[1:]):
            for k in range(n):
                a, b = k / n * TAU, (k + 1) / n * TAU
                R_ = lambda u, w, h, t: T(u, math.cos(t) * w, math.sin(t) * h + bend(u))
                g.poly([R_(u0, w0, h0, a), R_(u1, w1, h1, a), R_(u1, w1, h1, b), R_(u0, w0, h0, b)][::-1], 'solid', back if math.sin((a + b) / 2) > -0.15 else lin(0xe8eef0, 0.9))
        fin = lambda P, col: both(g, [T(u, v, w + bend(u)) for u, v, w in P], 'solid', col)
        fin([(2.6, 0, 0.8), (2.2, 0, 2.7), (0.8, 0, 2.1), (-1.4, 0, 1.6), (-3.2, 0, 0.6)], back)
        fin([(-4.9, 0, 0.1), (-6.6, 0, 2.5), (-5.9, 0, 0.3), (-5.5, 0, 0)], back)
        fin([(-4.9, 0, -0.1), (-6.6, 0, -2.4), (-5.9, 0, -0.3), (-5.5, 0, 0)], back)
        fin([(-2.4, 0, -0.7), (-3.4, 0, -1.8), (-3.5, 0, -0.5)], back)
        for v in (-1, 1):
            fin([(2.0, v * 0.6, -0.5), (0.4, v * 1.7, -1.5), (0.9, v * 0.7, -0.7)], back)
            g.ball(*T(3.25, v * 0.42, 0.22 + bend(3.25)), 0.13 * s, 6, 4, col=INK)

    for nm, tc, e in (('gate_b', 0x1f5ad0, BL), ('gate_o', 0xf0701c, ON)):
        g = G()
        T_ = lin(tc, 0.7)
        for s in (-1, 1):
            for x, h in ((13.4, 17.2), (16.0, 14.0)):
                g.cyl(s * x, 0, 0, 0.62, 0.5, h, 10, col=WOOD)
                g.cyl(s * x, 0, h, 0.7, 0.15, 0.6, 10, col=CHALK)
                for z in (3.0, h - 2.4):
                    g.cyl(s * x, 0, z, 0.68, 0.68, 0.7, 10, col=lin(0xe8dcc0, 0.05), cap=False)
            for z in (4.0, 9.5):
                g.box(s * 14.7, 0, z, 3.4, 0.3, 0.45, col=WOOD, bottom=True)
            g.tube([(s * 13.4, 0, 4.4), (s * 16.0, 0, 9.4)], 0.16, 5, col=WOOD)
            # a life ring on each
            c = Vector((s * 14.7, -0.45, 7.1))
            for k in range(12):
                a, b = k / 12 * TAU, (k + 1) / 12 * TAU
                g.tube([(c.x + math.cos(t) * 0.85, c.y, c.z + math.sin(t) * 0.85) for t in (a, b)], 0.24, 6, col=T_ if (k // 3) % 2 else CHALK)
        g.box(0, 0, 16.0, 29.5, 0.7, 0.8, col=WOOD, bottom=True)
        g.box(0, 0, 17.0, 24.0, 0.5, 0.35, col=T_, bottom=True)
        g.box(0, -0.35, 7.6, 17.6, 0.7, 7.9, col=INK, bottom=True)
        g.poly([(-8.5, -0.72, 7.9), (8.5, -0.72, 7.9), (8.5, -0.72, 15.2), (-8.5, -0.72, 15.2)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        for x in (-7, 7):
            g.box(x, -0.2, 15.4, 0.4, 0.4, 0.8, col=WOOD)
        for s in (-1, 1):
            g.box(s * 9.3, -0.3, 7.4, 0.5, 0.9, 8.4, col=WOOD, bottom=True)
        g.tube([(0, 0, 17.2), (0.4, 0, 20.4)], 0.3, 6, col=WOOD)
        marlin(g, 0.6, 0, 21.8, 1.25, T_, 0.42)
        for k in range(17):
            x = -12.4 + k * 1.55
            g.ball(x, -0.3, 15.75 - 0.0, 0.17, 6, 4, 'glow', lit(e if k % 2 else GD, 0.7))
        mesh(nm, g)
    put('gate_o', 0, 67, 0, 0)
    put('gate_b', 0, -67, 0, math.pi)

    # ---------------------------------------------------------------- round the ground: stands, a rope rail, palms, flags, bars
    bleacher('stand', 26.0, 8, frame=lin(0x9a8468, BD))
    for sx in (-1, 1):
        for y in (-20, 20):
            stand('stand', sx * 45.6, y, -math.pi / 2 * sx, 26.0, 8)
    bleacher('stand_s', 11.0, 5, frame=lin(0x9a8468, BD))
    for sy in (-1, 1):
        for x in (-21, 21):
            stand('stand_s', x, sy * 55.6, 0 if sy > 0 else math.pi, 11.0, 5)
    g = G()
    L = 5.2
    for x in (0, L / 2):
        g.cyl(x, 0, 0, 0.14, 0.14, 1.15, 6, col=WOOD)
        g.cyl(x, 0, 1.15, 0.16, 0.06, 0.12, 6, col=CHALK)
    for x0 in (0, L / 2):
        for z in (0.95, 0.5):
            g.tube([(x0 + L / 2 * t, 0, z - 0.8 * t * (1 - t) * 0.6) for t in (0, 0.25, 0.5, 0.75, 1)], 0.045, 4, col=lin(0xe8dcc0, 0.05))
    mesh('rope', g)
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
            put('rope', p.x, p.y, 0, math.atan2(d.y, d.x), (d.length / L, 1, 1))
    r = random.Random(4)
    for i, (x, y, a) in enumerate(ring(12.0, 10.5, 0.5)):
        if abs(x) < 19 and abs(y) > 50 or x > 0 and abs(x) > 50 and i % 2:
            continue
        put(('palm3', 'palm0', 'palm2')[i % 3], x, y, 0, r.random() * TAU, r.uniform(0.9, 1.1))
        empty('pool', x, y, 0)
    # more of them everywhere there's ground for them
    clear = [(-60.5, 52, 10), (0, 84, 11), (59.6, -66, 8), (59.6, 62, 8), (-12, -104, 24), (46, -88, 9), (-58, -124, 9), (52, -142, 8), (-30, 92, 5), (31, 91, 5)]
    n = 0
    while n < (62 if LOW else 84):
        x, y = r.uniform(-150, 60), r.uniform(-160, 92)
        o = max(abs(x) - 40.96, abs(y) - 51.2, (abs(x) + abs(y) - 80.64) * 0.7071)
        if o < 15 or land(x, y) < 3 or -82 < x < -70 or abs(x + 96) < 11 and y > -135 or abs(x + 126) < 8 or any(math.hypot(x - a, y - b) < q for a, b, q in clear) or -45 < x < 55 and -122 < y < -78 and r.random() < 0.8:
            continue
        n += 1
        put(r.choice(('palm0', 'palm1', 'palm2', 'palm2', 'palm3')), x, y, 0, r.random() * TAU, r.uniform(0.85, 1.2))
    for k in range(20 if LOW else 34):
        put('bloom', -87.5 + r.uniform(-1.5, 1.5), r.uniform(-140, 80), 0, r.random() * TAU, r.uniform(0.7, 1.15))
    # beach flags along the walls, in the teams' colours
    for nm, c in (('flag_b', 0x2a6af0), ('flag_o', 0xff7a1e)):
        g = G()
        g.tube([(0, 0, 0), (0, 0, 7.0)], 0.07, 5, col=CHALK)
        g.box(0, 0, 0, 0.6, 0.6, 0.35, col=CONC)
        cc = lin(c, 0.2)
        both(g, [(0, 0.02, 2.4), (1.35, 0.02, 2.9), (1.5, 0.02, 5.4), (0.9, 0.02, 6.7), (0, 0.02, 7.0)], 'solid', cc)
        both(g, [(0, -0.02, 4.0), (1.42, -0.02, 4.2), (1.45, -0.02, 4.75), (0, -0.02, 4.55)], 'solid', CHALK)
        mesh(nm, g)
    for x, y, a in ring(1.2, 12.5):
        if abs(x) < 14 and abs(y) > 50:
            continue
        put('flag_b' if y < 0 else 'flag_o', x, y, 0, a + 1.57)
    g = G()
    g.cyl(0, 0, 0, 0.5, 0.3, 27, 8, col=CHALK)
    g.box(0, -0.3, 26.6, 7.2, 0.5, 3.4, col=lin(0x5a6468, 0.3), bottom=True)
    for r_ in range(3):
        for k in range(6):
            x, z = -3.0 + k * 1.2, 26.9 + r_ * 1.05
            g.poly([(x - 0.45, -0.58, z), (x + 0.45, -0.58, z), (x + 0.45, -0.58, z + 0.8), (x - 0.45, -0.58, z + 0.8)], 'lamp', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    mesh('mast', g)
    for x, y in ((50, 40), (50, -40), (-50, 40), (-50, -40)):
        put('mast', x, y, 0, math.atan2(y * 0.5, x) - math.pi / 2)
        empty('beam', x, y, 28.0)
    # ice boxes, crates, lobster pots, coils of rope along the walk
    g = G()
    g.box(0, 0, 0, 1.4, 0.7, 0.8, col=CHALK)
    g.box(0, 0, 0.8, 1.44, 0.74, 0.1, col=lin(0x3f86c0, 0.4))
    for k, (x, y, z) in enumerate(((1.6, 0.1, 0), (2.5, 0, 0), (2.0, 0.05, 0.62))):
        g.box(x, y, z, 0.85, 0.7, 0.6, col=lin(0xa88452, BD))
        if not LOW:
            for q in range(3):
                g.box(x - 0.28 + q * 0.28, y, z - 0.01, 0.05, 0.74, 0.64, col=lin(0xd8c08a, 0.05))
    for z, w in ((0, 0.5), (0.13, 0.46), (0.26, 0.4)):
        g.cyl(-1.4, 0, z, w, w, 0.13, 9, col=lin(0xe0cfa0, 0.05))
    for k in range(3):
        g.ball(-2.4 + k * 0.4, 0.1, 0.25, 0.24, 7, 5, col=lin((0xe2553c, 0xf3d27a, 0xf4f0e6)[k], 0.4))
    mesh('clutter', g)
    r = random.Random(15)
    for x, y, a in ring(9.4, 15.0):
        if abs(x) < 19 and abs(y) > 50:
            continue
        put('clutter', x, y, 0, a - math.pi / 2 + r.uniform(-0.3, 0.3))
    for y in range(-78, 66, 18):
        put('clutter', 70.8, y, 0.95, math.pi / 2)
    # rocks along the shore where it isn't sand
    g = G()
    r = random.Random(8)
    for k in range(9):
        q = r.uniform(0.6, 1.5)
        c = Vector((r.uniform(-4, 4), r.uniform(-1.6, 1.6), q * 0.15))
        pts = [Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b) * 0.8)) * q * r.uniform(0.8, 1.15) + c for b in (-0.5, 0.5) for a in [j * TAU / 6 for j in range(6)]]
        t = lin(r.choice((0xa8a294, 0x8f8a7e, 0xb8b2a2)), 0.05)
        for j in range(6):
            i = (j + 1) % 6
            g.poly([pts[j][:], pts[i][:], pts[6 + i][:], pts[6 + j][:]], 'solid', t)
        g.poly([p[:] for p in pts[6:]], 'solid', t)
    mesh('rocks', g)
    for k in range(16):
        put('rocks', 65.5, 71 + k * 0.0, 0, 0) if k == 0 else None
    for x, y, a in ((64, 76, 1.2), (58, 88, 0.8), (50, 96, 0.4), (62, -92, 1.6), (62, -104, 1.6), (61, -116, 1.5), (59, -128, 1.4), (54, -152, 0.8), (42, -162, 0.4), (-158, 60, 1.5), (-160, 44, 1.5), (-160, 26, 1.6), (-161, 8, 1.6), (-161, -10, 1.6)):
        put('rocks', x, y, 0, a)
    # flamingos in the shallows, pink ones this time
    g = G()
    PKC = lin(0xff8fa0, 0.1)
    g.ball(0, 0, 1.25, 0.42, 8, 6, col=PKC, sz=0.72)
    g.tube([(0.3, 0, 1.35), (0.62, 0, 1.75), (0.42, 0, 2.2), (0.66, 0, 2.4), (0.82, 0, 2.2)], [0.12, 0.09, 0.08, 0.09, 0.07], 5, col=PKC)
    g.tube([(0.8, 0, 2.22), (0.86, 0, 2.02)], [0.07, 0.03], 4, col=INK)
    g.tube([(-0.05, 0.1, 1.1), (-0.05, 0.1, 0)], 0.045, 4, col=lin(0xe07a80, 0.1))
    g.tube([(0.1, -0.1, 1.1), (0.25, -0.1, 0.6), (0.0, -0.1, 0.0)], 0.045, 4, col=lin(0xe07a80, 0.1))
    mesh('bird', g)
    for k in range(18):
        put('bird', -100 + r.uniform(-16, 16), 101 + r.uniform(-3, 6), 0, r.random() * TAU, r.uniform(1.0, 1.35))

    # ---------------------------------------------------------------- what the game moves
    dolphin()
    g = G()
    # a motorboat with its wake behind it
    hull(g, 9.5, 2.8, 1.3, lin(0xf4f4f0, 0.8), lin(0x2a3a4a, 0.3), lin(0xe2553c, 0.6))
    g.box(0, 0.4, 1.1, 1.9, 1.6, 0.5, col=CHALK)
    g.poly([(-0.95, 1.5, 1.5), (0.95, 1.5, 1.5), (0.85, 1.0, 2.1), (-0.85, 1.0, 2.1)][::-1], 'solid', GLASS)
    for x in (-0.45, 0.45):
        outboard(g, x, -4.75, 1.0)
        g.ball(x, 0.2, 1.95, 0.2, 6, 4, col=lin(0x8a5a40, 0.1))
        g.cyl(x, 0.2, 1.3, 0.24, 0.2, 0.5, 6, col=lin((0x2f9fc0, 0xf3d27a)[x > 0], 0.1))
    FO = lin(0xf6fbfb, 0.0)
    g.poly([(-0.8, -4.6, 0.14), (-1.7, -26, 0.03), (1.7, -26, 0.03), (0.8, -4.6, 0.14)], 'solid', FO)
    for s in (-1, 1):
        q = [(s * 1.2, 1.5, 0.3), (s * 9.5, -30, 0.03), (s * 7.6, -31, 0.03), (s * 1.0, -4.4, 0.12)]
        both(g, q, 'solid', FO)
    mesh('speed', g)
    put('speed', 0, 0, -500)
    g = G()
    # a seaplane: a high wing on struts, two floats
    WH, YL = lin(0xf6f5f0, 0.7), lin(0xf2b62c, 0.6)
    K = [(-6.0, 0.12, 0.3, 0.75), (-3.2, 0.42, 0.62, 0.4), (-0.6, 0.78, 1.0, 0.1), (1.6, 0.82, 1.05, 0.05), (3.0, 0.66, 0.78, 0.0), (3.9, 0.42, 0.46, 0.0)]
    n = 7 if LOW else 12
    for (y0, w0, h0, c0), (y1, w1, h1, c1) in zip(K, K[1:]):
        for k in range(n):
            a, b = k / n * TAU, (k + 1) / n * TAU
            Q = lambda y, w, h, c, t: (math.cos(t) * w, y, math.sin(t) * h + c)
            top = math.sin((a + b) / 2) > 0.45 and 0.5 < y1 < 3.1
            g.poly([Q(y0, w0, h0, c0, a), Q(y0, w0, h0, c0, b), Q(y1, w1, h1, c1, b), Q(y1, w1, h1, c1, a)], 'solid', GLASS if top else (YL if math.sin((a + b) / 2) < -0.2 else WH))
    g.poly([(math.cos(k / n * TAU) * 0.42, 3.9, math.sin(k / n * TAU) * 0.46) for k in range(n)][::-1], 'solid', INK)
    for s in (-1, 1):
        g.box(s * 4.6, 1.0, 1.15, 8.0, 1.9, 0.2, col=WH, bottom=True)
        g.box(s * 8.2, 1.0, 1.14, 1.2, 1.94, 0.23, col=YL, bottom=True)
        g.tube([(s * 0.7, 0.9, -0.6), (s * 4.4, 1.0, 1.15)], 0.08, 4, col=GREY)
        g.tube([(s * 0.5, 1.6, -0.7), (s * 1.5, 1.8, -2.1)], 0.08, 4, col=GREY)
        g.tube([(s * 0.5, -0.8, -0.7), (s * 1.5, -1.4, -2.1)], 0.08, 4, col=GREY)
        g.tube([(s * 1.5, -3.2, -2.0), (s * 1.5, -1.0, -2.35), (s * 1.5, 2.2, -2.35), (s * 1.5, 3.7, -1.9)], [0.16, 0.42, 0.42, 0.1], 7, col=WH)
        g.box(s * 1.5, -5.5, 0.95, 2.6, 1.1, 0.12, col=WH, bottom=True)
    both(g, [(0, -6.4, 1.0), (0, -4.9, 1.0), (0, -5.8, 2.7), (0, -6.5, 2.7)], 'solid', YL)
    for k in range(10):
        a, b = k / 10 * TAU, (k + 1) / 10 * TAU
        if k % 5 < 1:
            both(g, [(0, 4.05, 0), (math.cos(a) * 1.35, 4.05, math.sin(a) * 1.35), (math.cos(b) * 1.35, 4.05, math.sin(b) * 1.35)], 'solid', GREY)
    mesh('seaplane', g)
    put('seaplane', 0, 0, -520)
    g = G()
    # a pelican, wings out
    PB, PD = lin(0xe8e0d0, 0.05), lin(0x6a5c50, 0.05)
    g.tube([(0, -0.9, 0.0), (0, -0.4, 0.02), (0, 0.3, 0.02), (0, 0.7, 0.05)], [0.05, 0.22, 0.24, 0.1], 6, col=PB)
    g.tube([(0, 0.62, 0.06), (0, 0.72, 0.3), (0, 0.9, 0.34)], [0.1, 0.08, 0.1], 5, col=PB)
    both(g, [(0, 0.95, 0.38), (0, 1.75, 0.2), (0, 1.3, 0.05), (0, 0.95, 0.2)], 'solid', lin(0xf0a040, 0.2))
    for s in (-1, 1):
        both(g, [(s * 0.15, 0.35, 0.08), (s * 1.0, 0.45, 0.12), (s * 1.0, -0.2, 0.1), (s * 0.15, -0.35, 0.05)], 'solid', PB)
        both(g, [(s * 1.0, 0.45, 0.12), (s * 2.1, 0.1, 0.1), (s * 2.05, -0.2, 0.08), (s * 1.0, -0.2, 0.1)], 'solid', PD)
    mesh('pelican', g)
    put('pelican', 0, 0, -540)
    g = G()
    # a little plane towing a banner (nose along +y)
    K = [(12.0, 0.1, 0.2), (14.0, 0.35, 0.45), (16.4, 0.55, 0.7), (18.2, 0.5, 0.55), (19.0, 0.2, 0.25)]
    for (y0, w0, h0), (y1, w1, h1) in zip(K, K[1:]):
        for k in range(8):
            a, b = k / 8 * TAU, (k + 1) / 8 * TAU
            Q = lambda y, w, h, t: (math.cos(t) * w, y, math.sin(t) * h)
            g.poly([Q(y0, w0, h0, a), Q(y0, w0, h0, b), Q(y1, w1, h1, b), Q(y1, w1, h1, a)], 'solid', lin(0xe2453a, 0.6))
    for z in (-0.5, 1.1):
        g.box(0, 16.6, z, 9.4, 1.3, 0.14, col=lin(0xf2c03a, 0.5), bottom=True)
    for s in (-1, 1):
        for x in (1.6, 3.8):
            g.tube([(s * x, 16.6, -0.4), (s * x, 16.6, 1.1)], 0.05, 3, col=GREY)
    g.box(0, 12.3, 0.1, 2.8, 0.9, 0.08, col=lin(0xf2c03a, 0.5), bottom=True)
    both(g, [(0, 12.0, 0.1), (0, 12.9, 0.1), (0, 12.2, 1.1), (0, 11.8, 1.1)], 'solid', lin(0xf2c03a, 0.5))
    g.tube([(0, 12, 0), (0, 5, -0.6)], 0.04, 3, col=INK)
    u0, v0, u1, v1 = signcell(16)
    for s in (-1, 1):
        q = [(s * 0.04, -s * 11.5 - 7, -3.4), (s * 0.04, s * 11.5 - 7, -3.4), (s * 0.04, s * 11.5 - 7, 2.3), (s * 0.04, -s * 11.5 - 7, 2.3)]
        g.poly(q, 'sign', (1, 1, 1, 1), [(u0, v0 + 0.018), (u1, v0 + 0.018), (u1, v1 - 0.018), (u0, v1 - 0.018)])
    mesh('towplane', g)
    put('towplane', 0, 0, -700)
    auto('drive', 0xf0ece4)
    put('drive', 0, 0, -560)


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
