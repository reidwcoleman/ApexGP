# Sunstone Coliseum, run by boostmaps.py (which this shares everything with, and boostfar.py's and boosttemple.py's helpers):
# a garden pitch sunk in a tiled plaza by the sea. Down one side (-x) a lawn with two domed gazebos and a fountain, and
# round it three tiers of arches and seats under sails; behind each goal a tiled house with stairs up to its roof; down
# the other (+x) a terraced villa, red domes and cypresses, climbing a cliff. The plaza, the lawn and the sea are the
# ground's (places.ts: GROUND_COLISEUM), PZ above the pitch.
PZ = 1.6
MS = 0.07                                                            # (old masonry: the shader draws its courses)
CRM, CRM2, CRM3 = lin(0xd8cbb4, MS), lin(0xb9ab96, MS), lin(0x8d8175, MS)
TRIM, TRIM2 = lin(0xe2d6c0, 0.17), lin(0xa99a86, 0.17)
IRON, WOOD = lin(0x4c4a52, 0.3), lin(0x8a4f2c, 0.2)
DOM, DOM2 = (0.62, 0.15, 0.045, 0.1), (0.4, 0.075, 0.025, 0.1)
BT, BT2, OT, OT2 = (0.018, 0.12, 0.66, 0.35), (0.01, 0.055, 0.36, 0.35), (0.78, 0.2, 0.018, 0.3), (0.5, 0.105, 0.012, 0.3)
GLASSY, NICHE = lin(0x2b3c5c, 0.5), lin(0x6e5d52, 0.1)
WATER = lin(0x62b2d6, 0.9)
# (the shader deepens greens in the sun: these are what goes in, not what's seen)
LIME, LIME2, GRN, GRN2 = (0.62, 0.95, 0.06, 0.03), (0.22, 0.5, 0.03, 0.03), (0.16, 0.42, 0.06, 0.03), (0.05, 0.17, 0.03, 0.03)
DRY = 0.0431                                                          # (rock with no moss on it)
SR, SL = 77.0, 77.0 * math.pi / 2     # the stands' inner wall: a half circle round -x, then straight behind the goals


def pth(s, k, z=0.0):
    """a point of the stands: s metres along their inner wall (0 in the middle of -x, + toward orange), k out from it"""
    a, q = abs(s), 1 if s >= 0 else -1
    if a < SL:
        return Vector((-1 - math.cos(a / SR) * (SR + k), q * math.sin(a / SR) * (SR + k), z))
    return Vector((-1 + a - SL, q * (SR + k), z))


def fce(s):
    """the turn that faces -y in toward the pitch there (+x then runs the way s does)"""
    a, q = abs(s), 1 if s >= 0 else -1
    x, y = (math.cos(a / SR), -q * math.sin(a / SR)) if a < SL else (0, -q)
    return math.atan2(x, -y)


def spans(s0, s1, k, W):
    """cut s0..s1 into pieces about W wide at k out: (from, to, chord)"""
    out = []
    for a, b in ((s0, min(s1, -SL)), (max(s0, -SL), min(s1, SL)), (max(s0, SL), s1)):
        if b - a < 0.5:
            continue
        arc = abs((a + b) / 2) < SL
        L = (b - a) * ((SR + k) / SR if arc else 1)
        n = max(1, round(L / W))
        for i in range(n):
            p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            out.append((p, q, (pth(p, k) - pth(q, k)).length))
    return out


def strip(g, s0, s1, step, prof, m='solid'):
    """a profile [(k, z, colour of the face to the next)] run along the stands, facing in and up"""
    for p, q, _ in spans(s0, s1, prof[0][0], step * (2.2 if LOW else 1)):
        for i, ((k0, z0, c), (k1, z1, _c)) in enumerate(zip(prof, prof[1:])):
            if c is not None:
                g.poly([pth(p, k0, z0)[:], pth(q, k0, z0)[:], pth(q, k1, z1)[:], pth(p, k1, z1)[:]], m, c)


def arch(g, x, y, z, W, H, r, sp, dep, col=CRM, back=NICHE, trim=TRIM, n=None, cols=True):
    """one bay of an arcade: a W x H wall with a round-headed opening r wide each way, springing at sp; front at y"""
    n = n or (5 if LOW else 10)
    A = [(-math.cos(i / n * math.pi) * r, sp + math.sin(i / n * math.pi) * r) for i in range(n + 1)]
    P = lambda a, b, d=0.0: (x + a, y + d, z + b)
    g.poly([P(-W / 2, 0), P(-r, 0), P(-r, sp), P(-W / 2, sp)], 'solid', col)
    g.poly([P(r, 0), P(W / 2, 0), P(W / 2, sp), P(r, sp)], 'solid', col)
    g.poly([P(-W / 2, sp), P(-r, sp), P(-r, H), P(-W / 2, H)], 'solid', col)
    g.poly([P(r, sp), P(W / 2, sp), P(W / 2, H), P(r, H)], 'solid', col)
    sh = tone(col, 0.74)
    g.poly([P(-r, 0), P(-r, 0, dep), P(-r, sp, dep), P(-r, sp)], 'solid', sh)
    g.poly([P(r, 0, dep), P(r, 0), P(r, sp), P(r, sp, dep)], 'solid', sh)
    for (a0, b0), (a1, b1) in zip(A, A[1:]):
        g.poly([P(a0, b0), P(a1, b1), P(a1, H), P(a0, H)], 'solid', col)
        g.poly([P(a0, b0), P(a0, b0, dep), P(a1, b1, dep), P(a1, b1)], 'solid', sh)
        if trim:
            e = 1.16
            g.poly([P(a0, b0, -0.17), P(a1, b1, -0.17), P(a1 * e, sp + (b1 - sp) * e, -0.17), P(a0 * e, sp + (b0 - sp) * e, -0.17)], 'solid', trim)
    if back:
        g.poly([P(-r, 0, dep), P(r, 0, dep), P(r, sp + r, dep), P(-r, sp + r, dep)], 'solid', back)
    if cols:
        g.cyl(x - W / 2, y - 0.16, z, 0.36, 0.32, sp - 0.3, 8, col=TRIM2, cap=False)
        g.box(x - W / 2, y - 0.16, z + sp - 0.35, 0.95, 0.8, 0.4, col=TRIM)


def spindle(g, x, y, z, H, R, lo, hi, seg=9, m=9, top=0.0, rough=0.16, sd=1.0):
    """a clipped cypress: a flame of green, lumpy, pale at the top"""
    if LOW:
        seg, m = 5, 4
    pr = lambda t: R * (0.35 + 0.65 * min(1, t * 5)) * max(0.02, 1 - t ** 2.1) ** 0.75
    pt = lambda i, j: (lambda t, a: Vector((x + math.cos(a) * pr(t) * (1 + rough * NZ.noise(Vector((i % seg * 1.7 + sd, j * 1.3, sd)))), y + math.sin(a) * pr(t) * (1 + rough * NZ.noise(Vector((i % seg * 1.7, j * 1.3 + sd, sd)))), z + H * t)))(j / m, i / seg * TAU)
    for j in range(m):
        for i in range(seg):
            Q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
            T = [j / m, j / m, (j + 1) / m, (j + 1) / m]
            nr = [Vector((v.x - x, v.y - y, R * 0.35)).normalized()[:] for v in Q]
            g.poly([v[:] for v in Q], 'solid', [(*blend(lo, hi, t * 0.9 + 0.1 * ((i + j) % 2)), 0.03) for t in T], None, False, nr)


def leafball(g, x, y, z, R, lo, hi, seg=10, rings=7, sz=1.0):
    if LOW:
        seg, rings = 6, 4
    pt = lambda i, j: Vector((math.sin(j / rings * math.pi) * math.cos(i / seg * TAU), math.sin(j / rings * math.pi) * math.sin(i / seg * TAU), math.cos(j / rings * math.pi)))
    for j in range(rings):
        for i in range(seg):
            q = [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)]
            if j == 0:
                q = q[:3]
            elif j == rings - 1:
                q = [q[0], q[1], q[3]]
            g.poly([(x + v.x * R, y + v.y * R, z + v.z * R * sz) for v in q], 'solid', [(*blend(lo, hi, 0.5 + 0.5 * v.z + 0.12 * ((i * 3 + j) % 3 - 1)), 0.03) for v in q], None, False, [v[:] for v in q])


def twist(nm, H, r, base=True, orb=None, ivy=False):
    """a twisted column on its plinth, an orb on top or ivy come down over its capital"""
    g = G()
    n, m = (6, 5) if LOW else (14, 22)
    for j in range(m):
        for i in range(n):
            P = lambda a, b: (math.cos((a + b * 0.45) / n * TAU) * r, math.sin((a + b * 0.45) / n * TAU) * r, 1.0 + (H - 2.0) * b / m)
            nr = lambda a, b: (math.cos((a + b * 0.45) / n * TAU), math.sin((a + b * 0.45) / n * TAU), 0)
            g.poly([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], 'solid', TRIM if i % 2 else tone(CRM3, 0.95)[:3] + (0.17,), None, False, [nr(i, j), nr(i + 1, j), nr(i + 1, j + 1), nr(i, j + 1)])
    g.box(0, 0, 0, r * 2.9, r * 2.9, 0.6, col=CRM2)
    g.cyl(0, 0, 0.6, r * 1.3, r * 1.05, 0.5, 10, col=TRIM)
    g.cyl(0, 0, H - 1.1, r * 1.0, r * 1.45, 0.7, 10, col=TRIM)
    g.box(0, 0, H - 0.4, r * 3.0, r * 3.0, 0.45, col=CRM)
    if orb:
        g.ball(0, 0, H + 0.05 + r * 1.15, r * 1.25, 12, 8, col=orb)
    if ivy:
        q = random.Random(4)
        for k in range(26):
            a = k * 2.4
            s = q.uniform(1.0, 1.7)
            card(g, (math.cos(a) * r * 1.5, math.sin(a) * r * 1.5, H - q.uniform(-0.6, 3.2)), (math.cos(a), math.sin(a), 0.4), (0, 0, 1), s, s, 'broad', shade(blend(lin(0x35591f), lin(0x7fa53a), q.random()), 1, 0.9), (math.cos(a), math.sin(a), 0.5))
    mesh(nm, g)


def dome(g, x, y, z, r, h, lo=DOM2, hi=DOM, seg=18, m=6, half=None):
    """a dome in courses of tile (half: only its front half, y <= 0)"""
    if LOW:
        seg, m = max(6, seg // 2), 3
    a0, a1 = (math.pi, TAU) if half else (0, TAU)
    P = lambda i, j: Vector((math.cos(a0 + (a1 - a0) * i / seg) * math.cos(j / m * math.pi / 2), math.sin(a0 + (a1 - a0) * i / seg) * math.cos(j / m * math.pi / 2), math.sin(j / m * math.pi / 2)))
    for j in range(m):
        for i in range(seg):
            q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]
            if j == m - 1:
                q = q[:3]
            g.poly([(x + v.x * r, y + v.y * r, z + v.z * h) for v in q], 'solid', tone(hi if (i + j) % 2 else blend(lo, hi, 0.55) + (hi[3],), 1.0), None, False, [Vector((v.x, v.y, v.z * r / h)).normalized()[:] for v in q])


def window(g, x, y, z, w, h, rot=0.0, col=GLASSY, bars=True):
    """a round-headed window let into a wall facing -y (turned by rot about the origin)"""
    c, s = math.cos(rot), math.sin(rot)
    T = lambda a, b, e: (a * c - b * s, a * s + b * c, e)
    n = 4 if LOW else 8
    A = [(x - w / 2, z), (x + w / 2, z)] + [(x + math.cos(i / n * math.pi) * w / 2, z + h - w / 2 + math.sin(i / n * math.pi) * w / 2) for i in range(n + 1)]
    g.poly([T(a, y - 0.06, e) for a, e in A], 'solid', col)
    if not LOW:
        B = [(x - w / 2 - 0.3, z - 0.3), (x + w / 2 + 0.3, z - 0.3)] + [(x + math.cos(i / n * math.pi) * (w / 2 + 0.3), z + h - w / 2 + math.sin(i / n * math.pi) * (w / 2 + 0.3)) for i in range(n + 1)]
        g.poly([T(a, y - 0.03, e) for a, e in B], 'solid', TRIM)
        if bars:
            for k in range(1, 3):
                u = x - w / 2 + w * k / 3
                g.poly([T(u - 0.06, y - 0.09, z), T(u + 0.06, y - 0.09, z), T(u + 0.06, y - 0.09, z + h - w * 0.2), T(u - 0.06, y - 0.09, z + h - w * 0.2)], 'solid', TRIM2)


def coliseum():
    CHK, CHK2 = lin(0xc9a48c, 0.098), lin(0xb7a79a, 0.098)          # (chequered tile: the shader lays it)
    r = random.Random(23)
    for nm in ('person_a', 'person_b'):
        g = G()
        g.whole = True
        g.ball(0, 0, 0.62, 0.43, 7, 5, col=(1, 1, 1, 0.7), sz=1.35)
        g.m = ['people'] * len(g.m)
        mesh(nm, g)
        put(nm, 0, 0, -300)

    # ---- the kerb round the sunken pitch and the balustrade on it
    g = G()
    A, B = octa(0.45), octa(1.75)
    for i in range(8):
        j = (i + 1) % 8
        if i in (1, 5):      # (behind the goals: cut for the goal houses)
            continue
        a, b, c, d = A[i], A[j], B[j], B[i]
        g.poly([(*d, PZ - 0.3), (*c, PZ - 0.3), (*c, 2.75), (*d, 2.75)], 'solid', CRM2)
        g.poly([(*a, 2.95), (*d, 2.95), (*c, 2.95), (*b, 2.95)], 'solid', TRIM)
        g.poly([(*d, 2.75), (*c, 2.75), (*c, 2.95), (*d, 2.95)], 'solid', TRIM2)
        g.poly([(*b, 2.4), (*a, 2.4), (*a, 2.95), (*b, 2.95)], 'solid', CRM3)
    for s in (-1, 1):
        for q in (-1, 1):
            x0, x1 = 21.5, A[0][1] * 0 + (HC + 0.45 * math.sqrt(2)) - (HY + 0.45)
            g.box(q * (x0 + x1 + 0.6) / 2, s * 52.3, PZ - 0.3, x1 - x0 + 0.6, 1.3, 3.25 - PZ, col=CRM2, top=('solid', TRIM))
    mesh('kerb', g)
    put('kerb')
    g = G()
    L = 3.2
    for x in ((0,) if LOW else (-0.8, 0.8)):
        for z0, r0, r1, h in ((0, 0.24, 0.15, 0.74),) if LOW else ((0, 0.24, 0.15, 0.18), (0.18, 0.15, 0.22, 0.26), (0.44, 0.22, 0.11, 0.3)):
            g.cyl(x, 0, z0, r0, r1, h, 7, col=TRIM, cap=False)
    g.box(0, 0, 0.74, L, 0.44, 0.2, col=CRM2[:3] + (0.17,), bottom=True)
    mesh('balu', g)
    V = octa(1.1)
    for i in range(8):
        a, b = Vector(V[i]), Vector(V[(i + 1) % 8])
        n = round((b - a).length / L)
        d = (b - a) / n
        for k in range(n):
            p = a + d * (k + 0.5)
            if abs(p.y) > 51 and abs(p.x) < 21.5:
                continue
            put('balu', p.x, p.y, 2.95, math.atan2(d.y, d.x), (d.length / L, 1, 1))
    g = G()          # ivy come over the kerb, down the wall inside (kept behind the glass)
    q = random.Random(8)
    for k in range(14):
        s = q.uniform(1.0, 1.6)
        card(g, (q.uniform(-2.2, 2.2), -0.1, q.uniform(-0.5, 0.5)), (q.uniform(-0.3, 0.3), -1, 0.5), (0, 0, 1), s, s, 'broad', shade(blend(lin(0x35591f), lin(0x6f9536), q.random()), 1, 0.9), (0, -0.7, 0.7))
    mesh('ivy', g)
    for x, y, a in [(42.3, y, -math.pi / 2) for y in (-25, -17, -8, 3, 12, 20, 27)] + [(-42.3, y, math.pi / 2) for y in (-22, -6, 9, 24)]:
        put('ivy', x, y, 3.0, a)

    # ---- the houses over the goals: glazed brick round the mouth, a roof to walk on, stairs down either side
    for nm, c0, c1 in (('b', BT, BT2), ('o', OT, OT2)):
        g = G()
        Y0, Y1, TOP, GX, GZ, EX = 0.75, 10.4, 9.0, 10.3, 7.7, 22.5
        up = lambda x: TOP if abs(x) < 12 else max(3.0, TOP - (abs(x) - 12) / (EX - 12) * (TOP - 3.0))
        bw, bh = (2.4, 1.0) if LOW else (1.25, 0.5)
        nz_ = int(TOP / bh)
        for j in range(nz_):
            z0, z1 = j * bh, (j + 1) * bh
            m = int(2 * EX / bw)
            for i in range(m + 1):
                x0 = -EX + (i - 0.5 * (j % 2)) * bw
                x1 = x0 + bw
                x0, x1 = max(-EX, x0), min(EX, x1)
                if x1 - x0 < 0.05:
                    continue
                if z0 < GZ - 0.01:
                    if x1 > -GX and x0 < GX:
                        if x0 < -GX:
                            x1 = -GX
                        elif x1 > GX:
                            x0 = GX
                        else:
                            continue
                a, b = min(z1, up(x0)), min(z1, up(x1))
                if max(a, b) <= z0 + 0.02:
                    continue
                g.poly([(x0, Y0, z0), (x1, Y0, z0), (x1, Y0, max(z0, b)), (x0, Y0, max(z0, a))], 'solid', blend(c0, c1, r.random()) + (0.35,))
        # its frame, and the pale edge that runs up over it
        for s in (-1, 1):
            g.box(s * (GX - 0.15), Y0 - 0.1, 0, 0.5, 0.5, GZ, col=TRIM)
            Q = [(s * 12, TOP), (s * EX, 3.0)]
            for (xa, za), (xb, zb) in (((0, TOP), Q[0]), (Q[0], Q[1])):
                P = [(xa, Y0 - 0.25, za - 0.1), (xb, Y0 - 0.25, zb - 0.1), (xb, Y0 - 0.25, zb + 0.4), (xa, Y0 - 0.25, za + 0.4)]
                T = [(xa, Y0 - 0.25, za + 0.4), (xb, Y0 - 0.25, zb + 0.4), (xb, Y0 + 0.5, zb + 0.4), (xa, Y0 + 0.5, za + 0.4)]
                g.poly(P if s > 0 else P[::-1], 'solid', TRIM)
                g.poly(T if s > 0 else T[::-1], 'solid', TRIM)
                n = max(1, round(math.hypot(xb - xa, zb - za) / 1.7))
                for k in range(n):
                    t = (k + 0.5) / n
                    g.cyl(xa + (xb - xa) * t, Y0 + 0.1, za + (zb - za) * t + 0.4, 0.17, 0.12, 0.85, 6, col=TRIM, cap=False)
                g.tube([(xa, Y0 + 0.1, za + 1.35), (xb, Y0 + 0.1, zb + 1.35)], 0.24, 5, col=CRM2[:3] + (0.17,))
            # the stairs, coming down away from the goal
            n = 6 if LOW else 13
            for k in range(n):
                xa = 12 + (EX + 0.5 - 12) * k / n
                xb = 12 + (EX + 0.5 - 12) * (k + 1) / n
                zt = TOP - (TOP - PZ) * (k + 0.4) / n
                g.box(s * (xa + xb) / 2, (Y0 + 0.4 + Y1 - 1.4) / 2, PZ - 0.4, xb - xa, Y1 - Y0 - 1.8, zt - PZ + 0.4, col=blend(CRM2, c0, 0.3) + (0.1,), top=('solid', blend(CRM, c0, 0.22) + (0.1,)))
            Q = [(s * 12, Y1 - 0.9), (s * EX, Y1 - 0.9)]
            P = [(s * 12, Y1 - 1.3, TOP + 0.9), (s * (EX + 0.8), Y1 - 1.3, 3.0), (s * (EX + 0.8), Y1 - 1.3, PZ - 0.3), (s * 12, Y1 - 1.3, PZ - 0.3)]
            g.poly(P[::-1] if s > 0 else P, 'solid', CRM2)
            P = [(s * 12, Y1 - 1.3, TOP + 0.9), (s * (EX + 0.8), Y1 - 1.3, 3.0), (s * (EX + 0.8), Y1 - 0.6, 3.0), (s * 12, Y1 - 0.6, TOP + 0.9)]
            g.poly(P if s > 0 else P[::-1], 'solid', TRIM)
            P = [(s * 12, Y1 - 0.6, TOP + 0.9), (s * (EX + 0.8), Y1 - 0.6, 3.0), (s * (EX + 0.8), Y1 - 0.6, PZ - 0.3), (s * 12, Y1 - 0.6, PZ - 0.3)]
            g.poly(P if s > 0 else P[::-1], 'solid', CRM2)
        g.poly([(-12, Y0, TOP), (12, Y0, TOP), (12, Y1, TOP), (-12, Y1, TOP)], 'solid', blend(CRM, c0, 0.25) + (0.1,))
        # a long planter at its back, a row of clipped balls in it, water running out of it
        g.box(0, Y1 + 1.2, PZ - 0.4, 25.5, 4.2, TOP + 2.0 - PZ, col=CRM2, top=('solid', lin(0x3a2c20, 0.03)))
        for y in (-0.75, 3.15):
            g.box(0, Y1 + y, TOP + 1.6, 26.1, 0.5, 0.42, col=TRIM, bottom=True)
        for k in range(9):
            leafball(g, -11 + k * 2.75, Y1 + 1.3, TOP + 2.3, 1.35, LIME2, LIME, 9, 6)
        for x in (-7, 0, 7):
            g.box(x, Y1 - 2.0, TOP, 4.6, 2.2, 0.5, col=TRIM, top=('solid', WATER))
            g.poly([(x - 0.8, Y1 - 1.25, TOP + 0.5), (x + 0.8, Y1 - 1.25, TOP + 0.5), (x + 0.7, Y1 - 1.02, TOP + 1.7), (x - 0.7, Y1 - 1.02, TOP + 1.7)], 'solid', lin(0xe6f6fb, 0.6))
        mesh(f'house_{nm}', g)
    put('house_o', 0, 51.2)
    put('house_b', 0, -51.2, 0, math.pi)
    g = G()
    g.cyl(0, 0, 0, 0.55, 0.8, 1.0, 8, col=DOM2[:3] + (0.1,))
    spindle(g, 0, 0, 0.9, 4.4, 0.85, LIME2, LIME, sd=3)
    mesh('potcy', g)
    for s in (-1, 1):
        for x, y, z in ((11.2, 54.4, 9.0), (11.2, 60.4, 9.0), (24.4, 53.6, PZ), (24.4, 61.0, PZ)):
            for q in (-1, 1):
                put('potcy', q * x, s * y, z)

    # ---- the stands
    k0, R0, D0, H0, z0 = 0.6, 8, 1.62, 0.95, 9.4                     # the first tier
    k1 = k0 + R0 * D0
    z1 = z0 + R0 * H0
    k2, R1, D1, H1, z2 = k1 + 3.6, 8, 1.62, 1.02, z1 + 5.4           # the second, over a walk and its arches
    k3 = k2 + R1 * D1
    z3 = z2 + R1 * H1
    k4, R2, D2, H2, z4 = k3 + 3.4, 4, 1.62, 1.08, z3 + 5.4           # a short third in the middle
    k5 = k4 + R2 * D2
    z5 = z4 + R2 * H2
    END, MID, TOPS, GW, MG = 176.0, 133.0, 64.0, 7.4, 8.6            # how far each goes; half the gates' widths
    GA = 88.0
    for nm, w, hh, rr, sp, back in (('bay1', 5.0, z0 - PZ - 0.5, 1.7, 3.9, lin(0xa8c0d4, 0.1)), ('bay1d', 5.0, z0 - PZ - 0.5, 1.7, 3.9, WOOD), ('bay2', 4.6, 4.7, 1.55, 2.2, lin(0xa9c3da, 0.1)), ('bay3', 4.6, 6.0, 1.8, 2.9, None)):
        g = G()
        arch(g, 0, 0, 0, w, hh, rr, sp, 1.6, back=back, n=4 if LOW and nm in ('bay2', 'bay3') else None, trim=None if LOW and nm == 'bay3' else TRIM)
        if nm == 'bay3':      # (open to the sky, seen from the far side too)
            g.box(-w / 2, 0.8, 0, w - 2 * rr, 1.6, sp, col=CRM2)
        mesh(nm, g)
    gs, gl = G(), G()

    def tier(a, b, k, z, n, D, H, crowd=True):
        p = [(k, z - 0.5, CRM3), (k, z, CHK)]
        for i in range(n):
            p += [(k + (i + 1) * D, z + i * H, tone(CRM3, 0.72)), (k + (i + 1) * D, z + (i + 1) * H, CHK)]
        p[-1] = (k + n * D, z + n * H, None)
        strip(gs, a, b, 3.0, p)
        cuts = spans(a, b, k + n * D / 2, 12.0)
        for c0_, c1_, _ in cuts:
            for i in range(n):
                kk = k + (i + 0.5) * D
                e = 1.05 * SR / (SR + kk) if abs(c0_ + c1_) / 2 < SL else 1.05
                P, Q = pth(c0_ + e, kk, z + i * H), pth(c1_ - e, kk, z + i * H)
                m = (P + Q) / 2
                empty('crowd', m.x, m.y, m.z, fce((c0_ + c1_) / 2), ((Q - P).length, 1, 1))
        for c in [cuts[0][0]] + [q[1] for q in cuts]:     # the aisles' low walls, stepping up between the blocks
            t = fce(c)
            u = Vector((math.cos(t), math.sin(t), 0)) * 0.42
            P, Q = pth(c, k - 0.1, z + 0.75), pth(c, k + n * D, z + n * H + 0.75)
            dn = Vector((0, 0, 1.9))
            gs.poly([(P - u)[:], (P + u)[:], (Q + u)[:], (Q - u)[:]], 'solid', TRIM2)
            gs.poly([(P - u - dn)[:], (P - u)[:], (Q - u)[:], (Q - u - dn)[:]][::-1], 'solid', CRM3)
            gs.poly([(P + u - dn)[:], (P + u)[:], (Q + u)[:], (Q + u - dn)[:]], 'solid', CRM3)
            gs.poly([(P - u - dn)[:], (P + u - dn)[:], (P + u)[:], (P - u)[:]], 'solid', CRM2)

    def railing(a, b, k, z):
        strip(gs, a, b, 3.0, [(k, z, IRON), (k, z + 0.18, None)])
        strip(gs, a, b, 3.0, [(k, z + 0.9, IRON), (k, z + 1.12, IRON), (k + 0.25, z + 1.12, None)])
        for p, q, w in spans(a, b, k, 2.4 if not LOW else 9):
            v = pth(p, k + 0.1, z)
            gs.box(v.x, v.y, z, 0.16, 0.16, 1.0, col=IRON, rot=fce(p))

    def row(nm, a, b, k, z, W, alt=None):
        for i, (p, q, w) in enumerate(spans(a, b, k, W)):
            v = pth((p + q) / 2, k, z) if abs(p + q) / 2 > SL else (pth(p, k, z) + pth(q, k, z)) / 2
            put(alt if alt and i % 4 == 2 else nm, v.x, v.y, z, fce((p + q) / 2), (w / W, 1, 1))
    for a, b in ((-END, -GA - GW), (-GA + GW, -MG), (MG, GA - GW), (GA + GW, END)):
        row('bay1', a, b, 0, PZ, 5.0, 'bay1d')
        strip(gs, a, b, 3.0, [(-0.35, z0 - 0.6, TRIM), (-0.35, z0 - 0.1, TRIM), (0.6, z0 - 0.1, None)])
        railing(a, b, -0.25, z0 - 0.1)
        tier(a, b, k0, z0, R0, D0, H0)
        strip(gs, a, b, 3.0, [(k1, z1, CHK2), (k2 - 0.4, z1, None)])
    # (the second tier runs over the two side gates, and stops for the great one)
    for a, b in ((-MID, -MG), (MG, MID)):
        row('bay2', a, b, k2 - 0.4, z1, 4.6)
        strip(gs, a, b, 3.0, [(k2 - 0.7, z2 - 0.75, TRIM), (k2 - 0.7, z2 - 0.3, TRIM), (k2, z2 - 0.3, None)])
        railing(a, b, k2 - 0.6, z2 - 0.3)
        tier(a, b, k2, z2, R1, D1, H1)
    for a, b in ((-MID, -TOPS), (TOPS, MID)):
        row('bay3', a, b, k3 + 0.6, z3, 4.6)
        strip(gs, a, b, 3.0, [(k3 + 0.3, z3 + 6.0, TRIM), (k3 + 0.3, z3 + 6.5, TRIM), (k3 + 2.4, z3 + 6.5, None)])
        strip(gs, a, b, 3.0, [(k3, z3, CRM), (k3 + 2.4, z3, None)])
    for a, b in ((-TOPS, -MG), (MG, TOPS)):
        row('bay2', a, b, k4 - 0.4, z3, 4.6)
        strip(gs, a, b, 3.0, [(k3, z3, CRM), (k4 - 0.4, z3, None)])
        strip(gs, a, b, 3.0, [(k4 - 0.7, z4 - 0.75, TRIM), (k4 - 0.7, z4 - 0.3, TRIM), (k4, z4 - 0.3, None)])
        railing(a, b, k4 - 0.6, z4 - 0.3)
        tier(a, b, k4, z4, R2, D2, H2)
    row('bay3', -TOPS, TOPS, k5 + 0.6, z5, 4.6)
    strip(gs, -TOPS, TOPS, 3.0, [(k5, z5, CRM), (k5 + 2.4, z5, None)])
    strip(gs, -TOPS, TOPS, 3.0, [(k5 + 0.3, z5 + 6.0, TRIM), (k5 + 0.3, z5 + 6.5, TRIM), (k5 + 2.4, z5 + 6.5, None)])
    # the top of the single tier behind the goals, and the walls that close each end
    for s in (-1, 1):
        a, b = sorted((s * MID, s * END))
        strip(gs, a, b, 4.0, [(k1, z1, CHK2), (k1 + 6, z1, None)])
        row('bay2', a, b, k1 + 6, z1, 4.6)
        strip(gs, a, b, 4.0, [(k1 + 5.7, z1 + 4.7, TRIM), (k1 + 5.7, z1 + 5.2, TRIM), (k1 + 7.6, z1 + 5.2, None)])
        for e, kk, zz, kb, zb in ((END, 0, z0, k1, z1), (MID, k2 - 0.5, z2, k3, z3), (TOPS, k4 - 0.5, z4, k5, z5)):
            P = [pth(s * e, kk, PZ - 1), pth(s * e, kb + 3, PZ - 1), pth(s * e, kb + 3, zb + 1.2), pth(s * e, kb, zb + 1.2), pth(s * e, kk, zz + 1.2)]
            gs.poly([v[:] for v in (P if s > 0 else P[::-1])], 'solid', CRM2)
    mesh('stands', gs)
    put('stands')

    # ---- the sails over them: blue over one half, orange over the other, a mast between each two
    for nm, c0, c1 in (('b', BT, lin(0x8fb4f2, 0.1)), ('o', OT, lin(0xf7c48d, 0.1))):
        g = G()
        W, YF, YB, ZF, ZB = 9.4, -4.2, 8.6, 0.0, 6.6
        nu, nv = (3, 2) if LOW else (8, 6)
        sag = lambda u, v: -1.0 * (1 - (2 * u - 1) ** 2) * (0.35 + 0.65 * math.sin(v * math.pi)) + 0.35 * math.sin(v * math.pi)
        S = lambda u, v: Vector(((u - 0.5) * W, YF + (YB - YF) * v, ZF + (ZB - ZF) * v + sag(u, v)))
        for i in range(nu):
            for j in range(nv):
                Q = [S(i / nu, j / nv), S((i + 1) / nu, j / nv), S((i + 1) / nu, (j + 1) / nv), S(i / nu, (j + 1) / nv)]
                e = not LOW and (i in (1, nu - 2) and 0 < j < nv - 1 or j in (1, nv - 2) and 0 < i < nu - 1)
                c = (*(blend(c0, c1, 0.3) if e else c0[:3]), 0.05)
                g.poly([v[:] for v in Q], 'solid', c)
                g.poly([v[:] for v in Q[::-1]], 'solid', tone(c, 0.86))
        for q in ([(0.46, 0.8), (0.34, 0.47), (0.5, 0.47), (0.58, 0.8)], [(0.66, 0.55), (0.5, 0.55), (0.42, 0.2)]):
            P = [S(u, v) + Vector((0, 0, 0.07)) for u, v in q]
            g.poly([v[:] for v in P], 'solid', (*c1[:3], 0.05))
            g.poly([(v - Vector((0, 0, 0.14)))[:] for v in P[::-1]], 'solid', (*c1[:3], 0.05))
        g.tube([(-W / 2, YF - 1.2, ZF - 0.5), (-W / 2, YB + 1.6, ZB + 1.0)], 0.24, 5, col=WOOD)
        mesh(f'sail_{nm}', g)
    for a, b, k, z in ((-MID, -TOPS, k3 + 2.5, z3 + 6.4), (-TOPS, 0, k5 + 2.5, z5 + 6.4), (0, TOPS, k5 + 2.5, z5 + 6.4), (TOPS, MID, k3 + 2.5, z3 + 6.4)):
        for p, q, w in spans(a, b, k, 9.4):
            v = pth((p + q) / 2, k)
            put('sail_o' if p + q > 0 else 'sail_b', v.x, v.y, z, fce((p + q) / 2), (w / 9.4, 1, 1))

    # ---- the gates: barrel vaults on twisted columns, one toward each goal, a greater one in the middle
    def vault(nm, R_, sp, dep, hang):
        g = G()
        n = 8 if LOW else 18
        A = [(math.cos(math.pi - i / n * math.pi), math.sin(math.pi - i / n * math.pi)) for i in range(n + 1)]
        P = lambda q, rr, y: (q[0] * rr, y, sp + q[1] * rr)
        for a, b in zip(A, A[1:]):
            g.poly([P(a, R_ + 1.5, 0.6), P(b, R_ + 1.5, 0.6), P(b, R_ + 1.5, dep), P(a, R_ + 1.5, dep)], 'solid', lin(0xe9e2d2, MS))
            g.poly([P(a, R_ - 0.9, 1.2), P(a, R_ - 0.9, dep), P(b, R_ - 0.9, dep), P(b, R_ - 0.9, 1.2)], 'solid', tone(CRM2, 0.9))
            # three rings stepping in
            for r0, r1, y, c in ((R_ + 0.9, R_ + 1.9, 0.0, TRIM), (R_, R_ + 0.9, 0.45, lin(0xb9926e, 0.17)), (R_ - 0.9, R_, 0.9, TRIM)):
                g.poly([P(a, r0, y), P(b, r0, y), P(b, r1, y), P(a, r1, y)], 'solid', c)
                g.poly([P(a, r0, y), P(a, r0, y + 0.5), P(b, r0, y + 0.5), P(b, r0, y)], 'solid', CRM3)
            g.poly([P(a, R_ + 1.9, 0), P(b, R_ + 1.9, 0), P(b, R_ + 1.9, 0.7), P(a, R_ + 1.9, 0.7)], 'solid', TRIM2)
        for s in (-1, 1):
            g.box(s * (R_ + 0.5), 1.6, sp - 0.8, 3.0, 3.4, 0.8, col=TRIM, bottom=True)
            g.box(s * (R_ + 0.7), dep / 2 + 1.6, 0, 1.9, dep - 3.2, sp, col=CRM2)
        g.box(0, dep, 0, R_ * 2, 0.5, sp, col=tone(CRM3, 0.8), sides=True)
        g.poly([P(q, R_, dep - 0.02) for q in A[::-1]][::-1], 'solid', tone(CRM3, 0.8))
        if hang:
            for x, c in ((-R_ * 0.62, hang[0]), (R_ * 0.62, hang[1])):
                w, z1_, z0_ = R_ * 0.36, sp + R_ * 0.55, sp * 0.34
                for e, cc, y in ((0, c, 2.2), (0.24, lin(0xf4ead6, 0.05), 2.14), (0.42, c, 2.08)):
                    g.poly([(x - w + e, y, z0_ + e), (x + w - e, y, z0_ + e), (x + w - e, y, z1_ - e), (x - w + e, y, z1_ - e)], 'solid', (*cc[:3], 0.05))
        mesh(nm, g)
    vault('gate_b', 4.9, 11.2, 17, (BT, BT))
    vault('gate_o', 4.9, 11.2, 17, (OT, OT))
    vault('gate_m', 6.6, 15.5, 7, (BT, OT))
    twist('col_s', 9.0, 0.95)
    twist('col_m', 14.2, 1.15)
    for s, nm, R_, cn in ((-GA, 'gate_b', 4.9, 'col_s'), (GA, 'gate_o', 4.9, 'col_s'), (0, 'gate_m', 6.6, 'col_m')):
        v, t = pth(s, -3.2), fce(s)
        put(nm, v.x, v.y, PZ, t)
        for q in (-1, 1):
            for y in (0.3, 3.0):
                put(cn, v.x + math.cos(t) * q * (R_ + 0.5) - math.sin(t) * y, v.y + math.sin(t) * q * (R_ + 0.5) + math.cos(t) * y, PZ, 0, (1, 1, 1.04 if s else 1.03))

    # ---- statues: a draped figure holding a little car over its head
    g = G()
    MB, MB2 = lin(0xdcd0c0, 0.25), lin(0xc2b4a4, 0.25)
    g.cyl(0, 0, 0, 2.5, 2.3, 0.5, 14, col=TRIM)
    g.cyl(0, 0, 0.5, 1.9, 1.7, 1.0, 14, col=CRM2[:3] + (0.17,))
    g.cyl(0, 0, 1.5, 2.1, 2.1, 0.25, 14, col=TRIM)
    sec = [(0, 0, 1.75, 1.15, 0.95), (0.05, 0.1, 2.5, 0.85, 0.7), (-0.08, 0, 3.6, 0.62, 0.52), (0.1, 0, 4.4, 0.5, 0.4), (0.04, 0, 5.1, 0.72, 0.46), (0, 0, 5.6, 0.66, 0.42), (0, 0, 5.85, 0.2, 0.2)]
    n = 6 if LOW else 12
    loft(g, [[(x + math.cos(i / n * TAU) * a * (1 + 0.12 * (i % 2)), y + math.sin(i / n * TAU) * b * (1 + 0.12 * (i % 2)), z) for i in range(n)] for x, y, z, a, b in sec], 'solid', lambda i, k: MB if k % 2 else MB2)
    g.ball(0, -0.05, 6.15, 0.34, 9, 7, col=MB)
    for s in (-1, 1):
        g.tube([(s * 0.62, 0, 5.5), (s * 1.05, -0.1, 6.2), (s * 0.75, -0.1, 7.2)], [0.2, 0.16, 0.13], 6, col=MB)
    c, q = math.cos(0.9), math.sin(0.9)
    T = lambda a, b, e: (a * c - e * q, b, 8.0 + a * q + e * c)
    for x0, x1, y0, e0, e1 in ((-1.7, 1.7, 0.62, -0.25, 0.25), (-0.8, 0.6, 0.5, 0.25, 0.68)):
        V = [T(x, y, e) for e in (e0, e1) for x, y in ((x0, -y0), (x1, -y0), (x1, y0), (x0, y0))]
        for f in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)):
            g.poly([V[i] for i in f], 'solid', MB if f[0] else MB2)
    for x in (-1.1, 1.1):
        for y in (-0.8, 0.8):
            g.tube([T(x, y - 0.18, -0.25), T(x, y + 0.18, -0.25)], 0.42, 8, col=MB2)
            C = [T(x + math.cos(i / 8 * TAU) * 0.42, y + (0.18 if y > 0 else -0.18), -0.25 + math.sin(i / 8 * TAU) * 0.42) for i in range(8)]
            g.poly(C if y < 0 else C[::-1], 'solid', MB)
    mesh('statue', g)
    v = pth(0, 1.5)
    g = G()
    g.box(0, 0, 0, 6, 5, 4.2, col=CRM2)
    g.box(0, 0, 4.2, 6.6, 5.6, 0.6, col=TRIM)
    mesh('plinth', g)
    put('plinth', v.x, v.y, PZ, fce(0))
    put('statue', v.x, v.y, PZ + 4.8, fce(0), 1.5)

    # ---- the garden: the gazebos, the fountain between them, hedges and cypresses round the foot of the wall
    for nm, c0, c1 in (('b', BT2, BT), ('o', OT2, OT)):
        g = G()
        for rr, z, h in ((6.6, 0, 0.45), (5.9, 0.45, 0.45), (5.2, 0.9, 0.45)):
            g.cyl(0, 0, z, rr, rr, h, 24, col=TRIM)
        g.cyl(0, 0, 1.35, 2.0, 2.2, 0.8, 14, col=CRM2[:3] + (0.17,), capc=WATER)
        g.cyl(0, 0, 1.9, 0.5, 0.3, 1.9, 8, col=TRIM, cap=False)
        g.cyl(0, 0, 3.7, 0.4, 1.1, 0.35, 10, col=TRIM, capc=WATER)
        g.ball(0, 0, 4.5, 0.5, 9, 6, col=MB)
        m = 8
        for k in range(m):
            a = (k + 0.5) / m * TAU
            g.cyl(math.cos(a) * 4.3, math.sin(a) * 4.3, 1.35, 0.42, 0.36, 6.0, 9, col=TRIM if k % 2 else CRM2[:3] + (0.17,), cap=False)
            g.box(math.cos(a) * 4.3, math.sin(a) * 4.3, 7.1, 1.1, 1.1, 0.35, col=TRIM, rot=a)
        g.cyl(0, 0, 7.45, 4.9, 4.9, 1.0, 24, col=TRIM, cap=False)
        g.cyl(0, 0, 8.45, 5.35, 5.35, 0.35, 24, col=TRIM2)
        n = 24 if not LOW else 10
        g.poly([(math.cos(-i / n * TAU) * 4.9, math.sin(-i / n * TAU) * 4.9, 7.45) for i in range(n)], 'solid', CRM3)
        dome(g, 0, 0, 8.8, 4.75, 4.7, c0, c1, 26, 9)
        g.ball(0, 0, 13.7, 0.35, 6, 4, col=TRIM)
        mesh(f'gazebo_{nm}', g)
    put('gazebo_o', -54, 29, PZ - 0.05)
    put('gazebo_b', -54, -29, PZ - 0.05)
    # (a star of a basin: a long box with a bay out of each side)
    g = G()
    S = []
    for cx, cy, rr, a0 in ((8.2, 0, 4.4, -90), (0, 12.6, 4.4, 0), (-8.2, 0, 4.4, 90), (0, -12.6, 4.4, 180)):
        arcp = [(cx + math.cos(math.radians(a0 + t)) * rr * 0.9, cy + math.sin(math.radians(a0 + t)) * rr * 0.9) for t in range(0, 181, 45 if LOW else 20)]
        S += arcp
        S.append({8.2: (8.2, 12.6), 0: (-8.2, 12.6) if cy > 0 else (8.2, -12.6), -8.2: (-8.2, -12.6)}[cx])
    n = len(S)
    nrm = []
    for i in range(n):
        a, b, c = (Vector(S[(i + e) % n]) for e in (-1, 0, 1))
        u = ((b - a).normalized() + (c - b).normalized())
        u = u.normalized() if u.length > 0.05 else (c - b).normalized()
        nrm.append(Vector((u.y, -u.x)))
    O = [(Vector(S[i]) + nrm[i] * 1.0)[:] for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        g.poly([(*O[i], -0.3), (*O[j], -0.3), (*O[j], 1.1), (*O[i], 1.1)], 'solid', CRM2[:3] + (0.1,))
        g.poly([(*O[i], 1.1), (*O[j], 1.1), (*S[j], 1.1), (*S[i], 1.1)], 'solid', TRIM)
        g.poly([(*S[j], 0.5), (*S[i], 0.5), (*S[i], 1.1), (*S[j], 1.1)], 'solid', TRIM2)
        g.poly([(0, 0, 0.7), (*S[i], 0.7), (*S[j], 0.7)], 'solid', lin(0x6f9fd0, 0.098))
    for z, rr, h in ((0.6, 2.9, 1.6), (2.2, 2.4, 1.5), (3.7, 2.7, 0.5)):
        g.cyl(0, 0, z, rr, rr * 0.96, h, 14, col=lin(0xc8d4de, 0.4))
    g.ball(0, 0, 5.9, 1.75, 18, 12, col=lin(0xfff6dc, 0.7))
    WJ = lin(0xe2f2fa, 0.6)
    for s in (-1, 1):       # two rearing horses of water and glass, their manes flung back
        N_ = [(0, s * 7.6, 0.6), (0.2, s * 6.9, 2.6), (0, s * 5.6, 4.0), (-0.1, s * 5.3, 5.6), (0, s * 4.3, 6.9), (0, s * 3.2, 6.6), (0, s * 2.7, 6.1)]
        g.tube(N_, [1.5, 1.35, 1.1, 0.85, 0.62, 0.5, 0.3], 9, col=WJ)
        for x in (-0.6, 0.6):
            g.tube([(x, s * 5.4, 4.2), (x * 1.4, s * 3.9, 4.6), (x * 1.5, s * 3.4, 3.5)], [0.42, 0.3, 0.18], 6, col=WJ)
            g.tube([(x * 0.5, s * 4.55, 7.0), (x * 0.62, s * 4.5, 7.75)], [0.2, 0.03], 4, col=WJ)      # (ears)
        # the wave they come up out of, curling off to either side
        for k in range(3 if LOW else 6):
            a = (k + 0.5) / (3 if LOW else 6) * math.pi
            g.ball(math.cos(a) * 2.3, s * (7.3 + math.sin(a) * 2.0), 0.8, 1.15 + 0.3 * (k % 2), 8, 6, col=WJ, sz=0.9 + 0.5 * (k % 2))
        for k in range(4 if LOW else 7):
            t = k / 7
            g.tube([(0, s * (4.0 + 1.9 * t), 7.3 - 2.9 * t), (0.15, s * (5.3 + 1.8 * t), 7.7 - 2.6 * t), (0, s * (6.2 + 1.9 * t), 6.9 - 2.8 * t)], [0.34, 0.24, 0.03], 5, col=WJ)
    mesh('starfount', g)
    put('starfount', -55, 0, PZ)
    # (a knot of hedge: a low clipped ring round a ball)
    g = G()
    n = 9 if LOW else 20
    HG, HG2 = (0.055, 0.16, 0.025, 0.03), (0.025, 0.075, 0.015, 0.03)
    for r0, r1, z, h in ((2.1, 2.9, 0, 0.95),):
        for i in range(n):
            a, b = i / n * TAU, (i + 1) / n * TAU
            C = lambda t, rr, e: (math.cos(t) * rr, math.sin(t) * rr, e)
            g.poly([C(a, r1, z), C(b, r1, z), C(b, r1, h), C(a, r1, h)], 'solid', HG2)
            g.poly([C(a, r1, h), C(b, r1, h), C(b, r0, h), C(a, r0, h)], 'solid', HG)
            g.poly([C(b, r0, z), C(a, r0, z), C(a, r0, h), C(b, r0, h)], 'solid', HG2)
    leafball(g, 0, 0, 0.85, 1.75, HG2, (0.09, 0.26, 0.04, 0.03), 12, 8, 1.0)
    mesh('knot', g)
    for s in range(-80, 81, 7):
        if abs(s) > 11:
            v = pth(s, -6.4)
            put('knot', v.x, v.y, PZ, 0, 1.0 + 0.1 * math.sin(s))
    g = G()
    spindle(g, 0, 0, 0, 5.2, 0.95, GRN2, GRN, sd=9)
    mesh('cyp', g)
    for p, q, w in spans(-80, 80, 0, 5.0):
        if min(abs(p), abs(q)) > 9.5:
            v = pth(p, -1.5)
            put('cyp', v.x, v.y, PZ, r.random() * TAU, (1, 1, r.uniform(0.9, 1.1)))
    for s in (-1, 1):
        for p, q, w in spans(99, 172, 0, 5.0):
            v = pth(s * p, -1.7)
            put('potcy', v.x, v.y, PZ, 0, (1, 1, 0.9 + 0.3 * r.random()))

    # ---- a scoreboard on tall columns over the seats behind each goal, square on to the middle of it
    screen('board', 13.5, 7.2, 0.3, False, IRON)
    twist('col_b', 15.5, 0.85)
    for s in (-1, 1):
        for a in (SL + 1,):
            v, t = pth(s * a, k1 + 4.2), fce(s * a)
            put('board', v.x, v.y, z1 + 7.2, t, 1.9)
            for q in (-1, 1):
                put('col_b', v.x + math.cos(t) * q * 10.5 - math.sin(t) * 2.2, v.y + math.sin(t) * q * 10.5 + math.cos(t) * 2.2, z1, 0, (1, 1, 1.28))

    villa(r)

    # ---- a flight of white doves
    g = G()
    g.whole = True
    WH = lin(0xffffff, 0.1)
    loft(g, [oval((0, y, z_), a, b, (1, 0, 0), (0, 0, 1), 6) for y, a, b, z_ in ((0.5, 0.02, 0.02, 0.03), (0.34, 0.07, 0.07, 0.03), (0.1, 0.1, 0.1, 0.0), (-0.3, 0.05, 0.05, 0.0), (-0.62, 0.12, 0.02, 0.0))], 'solid', WH)
    for s in (-1, 1):
        for q_ in ([(s * 0.06, 0.2, 0.04), (s * 0.5, 0.28, 0.06), (s * 0.5, -0.06, 0.05), (s * 0.06, -0.14, 0.03)], [(s * 0.5, 0.28, 0.06), (s * 1.0, 0.02, 0.05), (s * 0.9, -0.1, 0.05), (s * 0.5, -0.06, 0.05)]):
            k = 1 if s < 0 else -1
            g.poly(q_[::k], 'solid', WH, None, False, [(0, 0, 1)] * 4)
            g.poly(q_[::-k], 'solid', WH, None, False, [(0, 0, -1)] * 4)
    mesh('crane', g)
    put('crane', 0, 0, -600)


def villa(r):
    """the terraces on the open side. Laid out looking at them from the pitch: X to the right, Y away, Z up"""
    X0, K_ = 97.0, 1.35                                              # (drawn small: everything out here is K_ times as big)
    def at(nm, x, y, z, rot=0.0, s=1, pre=''):
        put(nm, X0 + y * K_, -x * K_, PZ + (z - PZ) * K_, rot - math.pi / 2, tuple(e * K_ for e in s) if isinstance(s, tuple) else s * K_, pre)
    T1, T2, T3 = 10.4, 17.5, 26.0

    # the beds in the plaza: clipped hedges round a strip of mosaic, a fountain, statues, balls in urns
    def bed(nm, hl, hw):
        g = G()
        n = 5 if LOW else 12
        pts = [(hl - hw + math.cos(a) * hw, math.sin(a) * hw) for a in (-math.pi / 2 + i / n * math.pi for i in range(n + 1))] + [(-hl + hw - math.cos(a) * hw, -math.sin(a) * hw) for a in (-math.pi / 2 + i / n * math.pi for i in range(n + 1))]
        ins = lambda p, e: (p[0] * (1 - e / hl), p[1] * (1 - e / hw))
        m = len(pts)
        for i in range(m):
            a, b = pts[i], pts[(i + 1) % m]
            a1, b1, a2, b2 = ins(a, 0.55), ins(b, 0.55), ins(a, 2.3), ins(b, 2.3)
            g.poly([(*a, -0.2), (*b, -0.2), (*b, 0.8), (*a, 0.8)], 'solid', TRIM2)
            g.poly([(*a, 0.8), (*b, 0.8), (*b1, 0.8), (*a1, 0.8)], 'solid', TRIM)
            g.poly([(*a1, 0.62), (*b1, 0.62), (*b2, 0.62), (*a2, 0.62)], 'solid', (0.1, 0.32, 0.04, 0.03))
            g.poly([(0, 0, 0.66), (*a2, 0.66), (*b2, 0.66)], 'solid', lin(0xc9c3c4, 0.3))
        L = 2 * math.pi * hw + 4 * (hl - hw)
        k = 0
        d = 0.0
        for i in range(m):
            a, b = Vector(ins(pts[i], 1.4)), Vector(ins(pts[(i + 1) % m], 1.4))
            seg = (b - a).length
            while d < seg:
                p = a + (b - a) * (d / max(seg, 1e-6))
                leafball(g, p.x, p.y, 1.05, 0.95, HG2_, (0.15, 0.4, 0.05, 0.03), 7, 5, 0.9)
                d += 2.35
            d -= seg
        mesh(nm, g)
    HG2_ = (0.045, 0.13, 0.02, 0.03)
    bed('bed', 25.0, 5.4)
    bed('bed_s', 12.0, 6.0)
    g = G()      # a fountain in two bowls
    for rr, z, h, c in ((6.0, 0, 1.3, TRIM), (2.6, 1.0, 2.2, CRM2[:3] + (0.15,))):
        g.cyl(0, 0, z, rr, rr, h, 26, col=c, cap=False)
    n = 12 if LOW else 26
    R_ = lambda rr, z: [(math.cos(i / n * TAU) * rr, math.sin(i / n * TAU) * rr, z) for i in range(n)]
    for a, b, c in ((R_(6.0, 1.3), R_(5.3, 1.3), TRIM), (R_(5.3, 1.3), R_(5.3, 0.9), TRIM2)):
        for i in range(n):
            g.poly([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]], 'solid', c)
    g.poly(R_(5.3, 0.95), 'solid', WATER)
    g.cyl(0, 0, 3.2, 1.0, 3.4, 0.5, 22, col=TRIM, capc=WATER)
    g.cyl(0, 0, 3.7, 0.7, 0.5, 2.2, 10, col=TRIM, cap=False)
    g.cyl(0, 0, 5.8, 0.5, 1.9, 0.4, 16, col=TRIM, capc=WATER)
    g.cyl(0, 0, 6.2, 0.4, 0.25, 1.1, 8, col=TRIM)
    for rr, z, h in ((3.3, 1.2, 2.4), (1.85, 3.7, 2.4)):
        for i in range(0, n, 1):      # (a thin skin of water off each rim)
            if i % 2 == 0:
                a, b = (i + 0.25) / n * TAU, (i + 0.75) / n * TAU
                g.poly([(math.cos(a) * (rr + 0.15), math.sin(a) * (rr + 0.15), z), (math.cos(b) * (rr + 0.15), math.sin(b) * (rr + 0.15), z), (math.cos(b) * rr, math.sin(b) * rr, z + h), (math.cos(a) * rr, math.sin(a) * rr, z + h)], 'solid', lin(0xf2fbff, 0.6))
    mesh('fount', g)
    g = G()
    g.cyl(0, 0, 0, 0.75, 0.55, 0.5, 9, col=CRM2[:3] + (0.17,))
    g.cyl(0, 0, 0.5, 0.45, 1.05, 1.1, 10, col=DOM2[:3] + (0.17,))
    g.cyl(0, 0, 1.55, 1.15, 1.15, 0.2, 10, col=DOM[:3] + (0.17,))
    leafball(g, 0, 0, 2.6, 1.25, LIME2, LIME, 11, 8)
    mesh('urn', g)
    at('bed', 0, -22, PZ)
    at('fount', 0, -22, PZ, 0, 0.8)
    for s in (-1, 1):
        at('statue', s * 13.5, -22, PZ + 0.5, s * 0.3, 0.8)
        for x in (8.5, 19.0):
            at('urn', s * x, -22, PZ + 0.6, 0, 0.7)
        at('bed_s', s * 56, -14, PZ, s * 0.3)
        at('fount', s * 59.5, -13.5, PZ, 0, 0.62)
        at('statue', s * 50, -15.5, PZ + 0.5, s * 0.5, 0.75)

    # the first terrace: arches along its foot, stairs up at the middle and the sides, a balustrade, tables in the sun
    g = G()
    H = T1 - PZ
    NW = lin(0xb98a5a, 0.1)
    arch(g, 0, 0, 0, 7.2, H, 2.6, 3.4, 3.2, back=NW)
    for x in (-1.3, 1.3):
        g.box(x, 2.9, 0, 0.5, 0.3, 5.5, col=WOOD)
    mesh('tbay', g)
    g = G()
    arch(g, 0, 0, 0, 6.6, H, 2.3, 3.6, 2.6, back=lin(0x59606e, 0.1))
    mesh('tbay2', g)
    g = G()
    g.cyl(0, 0, 0, 0.8, 0.95, 0.8, 9, col=TRIM2)
    n = 5 if LOW else 9          # (clipped in a spiral)
    for k in range(n):
        t = k / n
        a = k * 1.15
        leafball(g, math.cos(a) * 0.35 * (1 - t), math.sin(a) * 0.35 * (1 - t), 1.3 + t * 4.2, 1.3 * (1 - 0.72 * t), GRN2, GRN, 8, 5, 0.62)
    mesh('spiral', g)
    for s in (-1, 1):
        for k in range(4):
            x = s * (4.6 + 3.6 + 7.2 * k)
            at('tbay', x, 0, PZ)
            if k != 1:
                at('urn', x + s * 3.6, -2.2, PZ, 0, 0.85)
        for k in range(5):
            x = s * (41.5 + 3.3 + 6.6 * k)
            at('tbay2', x, 0, PZ)
            at('spiral', x, 0.2, PZ)
    g = G()
    gh = G()
    for x0, x1 in ((-78, -41.5), (-33.4, -4.6), (4.6, 33.4), (41.5, 78)):
        xm, w = (x0 + x1) / 2, x1 - x0
        g.poly([(x0, 0, T1), (x1, 0, T1), (x1, 17, T1), (x0, 17, T1)], 'solid', lin(0xd3b79c, 0.1))
        g.box(xm, -0.1, T1 - 0.5, w, 0.7, 0.55, col=TRIM, bottom=True)
    for xc, hw in ((0, 4.6), (-37.45, 4.05), (37.45, 4.05)):          # the stairs
        n = 6 if LOW else 14
        for k in range(n):
            y = 9.0 * k / n
            z = PZ + (T1 - PZ) * (k + 1) / n
            g.box(xc, (y + 17) / 2, PZ - 0.3, hw * 2, 17 - y, z - PZ + 0.3, col=CRM2[:3] + (0.1,), top=('solid', TRIM))
    # the second: a higher wall, ivy over it, balls in a row along its top, cypresses behind
    for x0, x1 in ((-78, -4.0), (4.0, 78)):
        g.box((x0 + x1) / 2, 17 + 9, T1 - 0.5, x1 - x0, 18, T2 - T1 + 0.5, col=CRM, top=('solid', lin(0xc9b193, 0.1)))
        g.box((x0 + x1) / 2, 16.9, T2, x1 - x0, 0.9, 0.5, col=TRIM)
        g.box((x0 + x1) / 2, 15.4, T1, x1 - x0 - 4, 2.2, 1.0, col=CRM2[:3] + (0.1,), top=('solid', (0.06, 0.16, 0.03, 0.03)))
    for s in (-1, 1):
        n = 6 if LOW else 13
        for k in range(n):                                            # (stairs either side of the red niche)
            g.box(s * (9.5 + 9 * (1 - (k + 0.5) / n) + 1.5), 15.5, T1 - 0.2, 9 / n + 0.02, 3.4, (T2 - T1) * (k + 1) / n + 0.2, col=CRM2[:3] + (0.1,), top=('solid', TRIM))
    # the third, under the rotunda
    g.box(0, 52, T2 - 1, 150, 34, T3 - T2 + 1, col=CRM2, top=('solid', lin(0xc9b193, 0.1)))
    g.box(0, 34.8, T3, 150, 0.9, 0.5, col=TRIM)
    for x in range(-66, 67, 11):
        if abs(x) > 14:
            window(g, x, 35.0, T2 + 1.2, 2.6, 5.0, 0)
    mesh('terrace', g)
    at('terrace', 0, 0, 0)
    for s in (-1, 1):
        for x0, x1, y, z in ((4.8, 33.2, 0.1, T1 + 0.05), (41.7, 70.0, 0.1, T1 + 0.05), (12, 76, 17.0, T2 + 0.5)):
            n = round((x1 - x0) / 3.2)
            for k in range(n):
                at('balu', s * (x0 + (x1 - x0) * (k + 0.5) / n), y, z, 0, ((x1 - x0) / n / 3.2, 1, 1.1))
    twist('col_t', 13.2, 0.95, orb=lin(0xf2c79a, 0.3))
    twist('col_v', 15.5, 1.15, ivy=True)
    for x in (-4.6, 4.6, -41.5, -33.4, 33.4, 41.5):
        at('col_t', x, -0.9, PZ)
    for s in (-1, 1):
        for x, y in ((82, -8), (84, -15), (85, -22)):
            at('col_v', s * x, y, PZ)
    # tables, parasols up and folded
    for nm, c in (('para_r', lin(0xd8352c, 0.05)), ('para_y', lin(0xf3d23c, 0.05)), ('para_b', lin(0x3f78d8, 0.05))):
        g = G()
        g.cyl(0, 0, 0, 0.12, 0.12, 3.2, 5, col=TRIM, cap=False)
        m = 8
        P = [(math.cos(i / m * TAU) * 2.1, math.sin(i / m * TAU) * 2.1, 2.7) for i in range(m)]
        for i in range(m):
            q = [P[i], P[(i + 1) % m], (0, 0, 3.75)]
            g.poly(q, 'solid', c if i % 2 else tone(c, 0.82))
            g.poly(q[::-1], 'solid', tone(c, 0.6))
        g.cyl(0, 0, 0, 0.9, 0.9, 0.95, 8, col=TRIM)
        for i in range(3):
            a = i / 3 * TAU + 0.5
            g.box(math.cos(a) * 1.7, math.sin(a) * 1.7, 0, 0.6, 0.6, 0.55, col=WOOD, rot=a)
        mesh(nm, g)
        g = G()
        g.cyl(0, 0, 0, 0.1, 0.1, 3.6, 5, col=TRIM, cap=False)
        g.cyl(0, 0, 1.4, 0.42, 0.06, 2.3, 7, col=c, cap=False)
        mesh(nm + 'f', g)
    k = 0
    for s in (-1, 1):
        for x in (8, 13.5, 19, 24.5, 30, 45, 51, 57, 63, 69):
            for y in (3.6, 9.4):
                k += 1
                c = ('para_r', 'para_y', 'para_b', 'para_r', 'para_b', 'para_y', 'para_y')[(k * 5) % 7]
                at(c + ('f' if k % 5 == 0 else ''), s * (x + r.uniform(-0.8, 0.8)), y + r.uniform(-0.8, 0.8), T1, r.random() * 3, r.uniform(0.95, 1.15), 'd_' if k % 4 == 1 else '')
    # clipped balls and cypresses
    g = G()
    leafball(g, 0, 0, 1.2, 1.55, LIME2, LIME, 12, 8)
    mesh('ballb', g)
    g = G()
    spindle(g, 0, 0, 0, 13.5, 1.75, LIME2, LIME, 11, 14, sd=5)
    mesh('cypb', g)
    for s in (-1, 1):
        for x in (20, 23.4, 26.8, 45, 48.4, 51.8, 62, 65.4):
            at('ballb', s * x, 15.4, T1 + 0.9, x)
        for x, y, z, e in ((10.6, 19.6, T2, 1.0), (14.2, 19.6, T2, 0.86), (30, 20, T2, 0.72), (33.4, 20, T2, 0.8), (36.8, 20, T2, 0.72), (55, 20, T2, 0.66), (58.2, 20, T2, 0.7), (61.4, 20, T2, 0.62), (72, 15.3, T1, 0.6), (75, 15.3, T1, 0.55)):
            at('cypb', s * x + 0.6 * s, y, z, x, (0.95, 0.95, e))

    for k in range(26):
        x = (-74 + 148 * (k + r.random() * 0.8) / 26)
        if abs(x) > 12:
            at('ivy', x, 16.5, T2 + 0.2 - r.random() * 0.6, 0, r.uniform(0.9, 1.35))
        if abs(x) > 8 and k % 2:
            at('ivy', x + 2, -0.45, T1 - 0.1, 0, r.uniform(0.6, 0.85), 'd_')
        if k % 3 == 0:
            at('ivy', x, 34.6, T3 + 0.2, 0, r.uniform(1.0, 1.5))

    # the red half-domes let into the terraces
    g = G()
    def niche(nm, w, h):
        g = G()
        n = 8 if LOW else 18
        A = [(-math.cos(i / n * math.pi) * w, math.sin(i / n * math.pi) ** 0.9 * h) for i in range(n + 1)]
        for (a0, b0), (a1, b1) in zip(A, A[1:]):
            g.poly([(a0, -3.0, b0), (a1, -3.0, b1), (a1, 5, b1), (a0, 5, b0)], 'solid', DOM)
            e = 0.9
            g.poly([(a0 * e, -3.0, b0 * e), (a1 * e, -3.0, b1 * e), (a1, -3.0, b1), (a0, -3.0, b0)], 'solid', DOM2)
            g.poly([(a0 * e, -2.9, b0 * e), (a0 * e, -2.9, 0), (a1 * e, -2.9, 0), (a1 * e, -2.9, b1 * e)], 'solid', tone(DOM, 0.92))
        window(g, 0, -2.95, 0.2, w * 0.56, h * 0.66, 0, lin(0x4a3b3a, 0.3))
        mesh(nm, g)
    niche('niche', 7.2, 10.6)
    at('niche', 0, 16.6, T1)
    at('niche', 41, 17, T1, 0, 0.82)
    at('niche', -52, 20, T2, 0, 0.74)
    at('niche', 58, 36, T3 - 3, 0, 0.8)

    # the rotunda, its dome, two banners down it; lesser ones about it
    def rot_(nm, R_, h, dh, n, ban=False, open_=False):
        g = G()
        m = n if not LOW else max(6, n // 2)
        g.cyl(0, 0, -6, R_, R_, h + 6, 2 * n if open_ else n, col=CRM if not open_ else CRM2, cap=False)
        g.cyl(0, 0, h - 0.9, R_ + 0.7, R_ + 0.7, 0.9, 2 * n, col=TRIM)
        g.cyl(0, 0, -0.2, R_ + 0.5, R_ + 0.5, 1.0, 2 * n, col=TRIM2)
        for k in range(n):
            a = -math.pi / 2 + (k - (n - 1) / 2) / n * TAU
            if math.sin(a) > 0.35:
                continue
            window(g, 0, -R_ * (1 if open_ else math.cos(math.pi / n)) - 0.02, h * (0.12 if open_ else 0.3), R_ * (0.44 if open_ else 0.3), h * (0.74 if open_ else 0.46), a + math.pi / 2, lin(0x24405c, 0.4) if open_ else GLASSY, not open_)
        dome(g, 0, 0, h, R_ + 0.4, dh, seg=26, m=8)
        if ban:
            for x, c in ((-3.0, OT), (3.0, BT)):
                y = -R_ - 0.5
                for e, cc, d in ((0, c, 0), (0.3, lin(0xf4ead6, 0.05), 0.05), (0.62, c, 0.1)):
                    g.poly([(x - 1.3 + e, y - d, h * 0.16 + e), (x + 1.3 - e, y - d, h * 0.16 + e), (x + 1.3 - e, y - d, h - 2.2 - e), (x - 1.3 + e, y - d, h - 2.2 - e)], 'solid', (*cc[:3], 0.05))
        mesh(nm, g)
    rot_('rotunda', 11.0, 18.0, 10.5, 8, True)
    rot_('rot_m', 8.5, 17.0, 8.5, 8)
    rot_('rot_s', 5.2, 9.5, 5.6, 8, open_=True)
    at('rotunda', 0, 35, T2 + 2)
    at('rot_m', 14.5, 56, T3 + 12)
    at('rot_m', 54, 66, T3 + 15, 0, 1.06)
    at('rot_m', -55, 70, T3 + 16, 0, 1.15)
    at('rot_s', -27, 27, T2 + 4, 0, 1.1)
    at('rot_s', -6, 62, T3 + 20)
    at('rot_s', 25, 25, T2 + 3, 0, 0.62)
    # the towers at the terrace's ends: a plain wall, an open arcade with ivy on it, a red dome
    g = G()
    g.cyl(0, 0, 0, 8.6, 8.6, 11.0, 16, col=CRM)
    g.cyl(0, 0, 10.6, 9.1, 9.1, 0.6, 16, col=TRIM)
    m = 8
    for k in range(m):
        a = (k + 0.5) / m * TAU
        g.cyl(math.cos(a) * 7.0, math.sin(a) * 7.0, 11.2, 0.75, 0.68, 6.6, 9, col=TRIM, cap=False)
    g.cyl(0, 0, 11.2, 4.6, 4.6, 7.0, 12, col=lin(0x3d5a78, 0.2), cap=False)
    g.cyl(0, 0, 17.6, 7.9, 7.9, 1.6, 18, col=CRM2[:3] + (0.17,), cap=False)
    g.cyl(0, 0, 19.2, 8.3, 8.3, 0.4, 18, col=TRIM)
    dome(g, 0, 0, 19.5, 7.2, 6.6, seg=24, m=8)
    for k in range(8):
        a = (k + 0.5) / 8 * TAU
        leafball(g, math.cos(a) * 7.5, math.sin(a) * 7.5, 20.4, 0.95, LIME2, LIME, 7, 5)
    q = random.Random(12)
    for k in range(90):
        a, z = q.uniform(0, TAU), 19.4 - abs(q.gauss(0, 1.3))
        s = q.uniform(1.0, 1.7)
        card(g, (math.cos(a) * 8.1, math.sin(a) * 8.1, z), (math.cos(a), math.sin(a), 0.2), (0, 0, 1), s, s, 'broad', shade(blend(lin(0x35591f), lin(0x7fa53a), q.random()), 1, 0.9), (math.cos(a), math.sin(a), 0.5))
    mesh('tower', g)
    at('tower', -79.5, 7, PZ, 0.2)
    at('tower', 79.5, 7, PZ, 0.2)

    # the houses up the hill, plastered, a few with domes or rounded gables
    def house(nm, w, d, h, kind):
        g = G()
        PL = lin(0xd9c5a4, 0.06)
        g.box(0, 0, -12, w, d, h + 12, col=PL, top=('solid', lin(0xcdb598, 0.08)))
        g.box(0, 0, h, w + 0.8, d + 0.8, 0.6, col=TRIM, bottom=True)
        nx = max(2, round(w / 4.2))
        for f in range(max(1, int(h // 5.2))):
            for i in range(nx):
                if (i * 7 + f * 3 + len(nm)) % 5 == 0:
                    continue
                window(g, (i - (nx - 1) / 2) * w / nx, -d / 2, 1.4 + f * 5.2, 1.3, 2.7, 0, GLASSY, False)
            for s in (-1, 1):
                window(g, 0, -w / 2, 1.4 + f * 5.2, 1.3, 2.7, s * math.pi / 2, GLASSY, False)
        if kind == 1:
            dome(g, 0, 0, h + 0.5, min(w, d) * 0.44, min(w, d) * 0.42, seg=18, m=6)
        elif kind == 2:
            n = 5 if LOW else 10
            A = [(-math.cos(i / n * math.pi) * w * 0.4, math.sin(i / n * math.pi) * w * 0.34) for i in range(n + 1)]
            g.poly([(a, -d / 2 - 0.1, h + 0.6 + b) for a, b in A][::-1], 'solid', PL)
            for (a0, b0), (a1, b1) in zip(A, A[1:]):
                g.poly([(a0, -d / 2 - 0.1, h + 0.6 + b0), (a1, -d / 2 - 0.1, h + 0.6 + b1), (a1, d / 2, h + 0.6 + b1), (a0, d / 2, h + 0.6 + b0)], 'solid', CRM2[:3] + (0.08,))
        mesh(nm, g)
    house('hs_a', 15, 12, 17, 0)
    house('hs_b', 12, 11, 11, 1)
    house('hs_c', 18, 12, 9, 2)
    house('hs_d', 10, 10, 24, 1)
    for nm, x, y, z, a, e in (('hs_a', -41, 60, T3 + 14, 0.1, 1.1), ('hs_c', -24, 48, T3, 0, 1), ('hs_b', -38, 46, T3, 0.1, 1), ('hs_c', 33, 50, T3 + 1, 0, 1.05), ('hs_b', 45, 52, T3 + 2, -0.1, 0.95), ('hs_a', 69, 62, T3 + 2, -0.15, 1), ('hs_d', 83, 74, T3 + 6, -0.1, 1.15), ('hs_d', 30, 84, T3 + 26, 0, 1), ('hs_b', -18, 78, T3 + 24, 0.1, 1.1), ('hs_c', -70, 52, T3 - 2, 0.1, 1), ('hs_a', 8, 92, T3 + 30, 0, 1), ('hs_b', -62, 42, T3 - 3, 0, 0.9), ('hs_c', 66, 42, T3 - 2, 0, 0.9), ('hs_b', 40, 74, T3 + 18, 0.1, 1)):
        at(nm, x, y, z, a, e)
    # a pergola: posts, beams, and what's grown over it
    g = G()
    for x in (-7, -2.4, 2.4, 7):
        for y in (-2.2, 2.2):
            g.cyl(x, y, 0, 0.42, 0.36, 5.2, 8, col=TRIM, cap=False)
    for y in (-2.2, 2.2):
        g.box(0, y, 5.2, 17, 0.5, 0.5, col=WOOD, bottom=True)
    for k in range(9):
        g.box(-8 + k * 2, 0, 5.7, 0.3, 6.2, 0.35, col=WOOD, bottom=True)
    q = random.Random(31)
    for k in range(80):
        s = q.uniform(1.3, 2.2)
        y = q.uniform(-3.2, 3.0)
        card(g, (q.uniform(-8.3, 8.3), y, 6.1 - (q.uniform(0, 1.9) if y < -2.4 else 0)), (q.uniform(-0.3, 0.3), -0.7, 0.8), (0, 0.5, 1), s, s, 'broad', shade(blend(lin(0x35591f), lin(0x7fa53a), q.random()), 1, 0.9), (0, -0.5, 0.8))
    mesh('pergola', g)
    for x, y, z in ((-17, 21, T2), (43.5, 22, T2), (-43, 24, T2), (24, 38, T3), (-34, 38.5, T3), (40, 38, T3), (68, 22, T2)):
        at('pergola', x, y, z)

    # the cliff they climb, in rounded tan shoulders, and dark pines along it
    ra, rb = lin(0x8f5c48, DRY), lin(0xd6a07e, DRY)
    for j, (sz, sd) in enumerate((((13, 11, 17), 3), ((19, 14, 14), 8), ((9, 9, 21), 21), ((26, 18, 30), 33))):
        g = G()
        rock(g, (0, 0, 0), sz, sd, 3, ra, rb, 0.42, flat=-sz[2] * 0.6, top=lin(0xd2ab84, DRY), soft=0.7)
        mesh(f'crag{j}', g)
    for x, y, z, j, s in ((-20, 66, 30, 1, 1.0), (-46, 78, 28, 3, 1.0), (-76, 62, 22, 1, 1.15), (-92, 48, 12, 0, 1.2), (-104, 64, 10, 3, 1.0), (-66, 94, 40, 3, 1.1), (-30, 98, 46, 3, 1.0), (4, 76, 34, 1, 1.1), (12, 104, 52, 3, 1.05), (34, 70, 32, 1, 1.0), (52, 92, 36, 3, 1.1), (72, 82, 24, 1, 1.2), (92, 62, 12, 0, 1.25), (104, 80, 12, 3, 1.05), (92, 104, 30, 3, 1.2), (24, 124, 62, 3, 0.9), (-12, 120, 66, 2, 1.3), (44, 118, 58, 2, 1.2), (-50, 122, 58, 2, 1.4), (-112, 92, 22, 3, 1.3), (118, 104, 18, 3, 1.3), (-96, 26, 6, 0, 0.9), (98, 28, 6, 0, 0.9)):
        at(f'crag{j}', x, y, z, x * 0.37, s)
    g = G()
    g.cyl(0, 0, -1, 0.45, 0.3, 4, 6, col=lin(0x5b4030, 0.05), cap=False)
    q = random.Random(77)
    n, m = (6, 4) if LOW else (11, 8)
    for j in range(m):
        t = j / m
        rr, z = 3.9 * (1 - t) ** 0.85 + 0.25, 2.2 + 12.5 * t
        nx = 2.2 + 12.5 * (t + 1.75 / m)
        for i in range(n):
            a, b = i / n * TAU + j, (i + 1) / n * TAU + j
            ra_, rb_ = rr * (1 if i % 2 else 0.72), rr * (0.72 if i % 2 else 1)
            c = (*blend((0.028, 0.085, 0.03), (0.09, 0.21, 0.055), t * 0.6 + 0.4 * (i % 2)), 0.03)
            am = (a + b) / 2
            nn = (math.cos(am), math.sin(am), 0.55)
            g.poly([(math.cos(a) * ra_, math.sin(a) * ra_, z), (math.cos(b) * rb_, math.sin(b) * rb_, z), (0, 0, nx)], 'solid', [tone(c, 1.25), tone(c, 1.25), tone(c, 0.55)], None, False, [nn] * 3)
    mesh('pine', g)
    for x, y, z, s in ((-30, 62, 44, 1.1), (-34, 64, 42, 0.9), (-58, 86, 56, 1.2), (-70, 70, 40, 1.1), (-82, 58, 32, 1.2), (-94, 46, 26, 1.3), (-102, 54, 30, 1.0), (-22, 84, 60, 1.2), (-8, 88, 62, 1.0), (4, 84, 56, 1.1), (20, 98, 72, 1.3), (26, 104, 76, 1.0), (40, 80, 50, 1.2), (48, 86, 56, 0.9), (62, 84, 46, 1.2), (78, 74, 38, 1.1), (90, 56, 28, 1.4), (100, 66, 30, 1.1), (-44, 98, 68, 1.2), (34, 118, 84, 1.1), (-4, 116, 86, 1.2), (-52, 50, 28, 0.9), (57, 50, 27, 0.9), (88, 28, 17, 1.0), (-88, 26, 17, 1.0)):
        at('pine', x, y, z, x, s)

    # the aqueduct, two tiers of it, striding off over the water past the blue end; cliffs out to sea
    g = G()
    ST = lin(0xa4917f, MS)
    arch(g, 0, 0, 0, 17, 25, 6.2, 14, 6, col=ST, back=None, trim=None, cols=False)
    g.box(0, 3, 25, 17, 7.4, 1.2, col=TRIM2, bottom=True)
    for x in (-5.67, 0, 5.67):
        arch(g, x, 0.6, 26.2, 5.67, 9.5, 2.1, 5.2, 4.6, col=ST, back=None, trim=None, n=4 if LOW else 8, cols=False)
    g.box(0, 3, 35.7, 17, 6.0, 1.3, col=TRIM2, bottom=True)
    mesh('far_aqueduct', g)
    a, b, e_ = Vector((168, -128)), Vector((20, -208)), 1.35
    d = (b - a).normalized()
    n = int((b - a).length / 17 / e_)
    for k in range(n):
        p = a + d * 17 * e_ * (k + 0.5)
        put('far_aqueduct', p.x, p.y, -1, math.atan2(d.y, d.x), e_)
    for x, y, j, s, z in ((60, -262, 3, 1.7, 4), (-30, -300, 3, 1.9, 2), (230, -150, 3, 1.9, 10), (250, -240, 3, 2.4, 8), (130, -360, 3, 2.6, 2), (60, 250, 3, 1.5, 2), (110, 235, 3, 1.9, 6), (190, 230, 3, 2.1, 12), (40, 330, 3, 2.3, 2), (190, 300, 3, 2.8, 8), (-60, 330, 3, 2.0, 0), (-90, -380, 3, 2.6, 0), (260, 90, 3, 2.6, 20), (270, -40, 3, 2.7, 20), (-240, -180, 3, 2.0, 0), (-250, 170, 3, 2.1, 0), (-280, 0, 3, 1.8, 0)):
        if 'far_crag' not in MESH:
            MESH['far_crag'] = MESH['crag3'].copy()
            MESH['far_crag'].name = 'far_crag'
        put('far_crag', x, y, z, x * 0.1 + y, s)
