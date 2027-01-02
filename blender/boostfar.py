# Boostball's two far-off worlds, run by boostmaps.py (which this shares everything with):
#   jungle  Jade Falls, a lost temple city in the rainforest: three waterfalls, a stepped pyramid, giant trees
#   reef    Coral Deep, a drowned temple city on the sea floor, the arena dry under a ribbed dome
# Both keep clear of the pitch's walls and of the ground behind the goals (|y| 51-60.5), like the others.
# Two surfaces of their own: `weed` (sways; alpha = how far up it is, 0 root .. 1 tip) and `win` as before.
# Pieces the game moves itself: whale, fish, jelly, macaw, flutter (see src/boost/render/places.ts).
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


# what the shader is to make of a matt surface (in its gloss): bare rock, or a roof of leaves (world.ts, wildAt)
ROCK, LEAFY = 0.04, 0.03


def sprays(g, q, c, R, H, cell, lo, hi, per=26, size=4.6):
    """leaf sprays all over a far clump of trees, so it ends in leaves and not in a smooth edge"""
    if LOW:
        return
    c = Vector(c)
    for k in range(per):
        z = 1 - 1.25 * (k + 0.5) / per
        a = k * 2.39996 + q.random()
        d = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        p = c + Vector((d.x * R, d.y * R, d.z * H)) * q.uniform(0.86, 1.08)
        m = min(1, max(0, 0.35 + 0.5 * d.z + q.uniform(-0.2, 0.25)))
        s = size * q.uniform(0.75, 1.25)
        card(g, p, d + Vector((q.uniform(-0.5, 0.5), q.uniform(-0.5, 0.5), q.uniform(0, 0.5))), (q.uniform(-1, 1), q.uniform(-1, 1), 0.6), s, s, cell,
             shade([lo[i] + (hi[i] - lo[i]) * m for i in range(3)], 1, min(1, 0.5 + 0.5 * max(0, d.z))), (d + Vector((0, 0, 0.3))).normalized())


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


def netpoles(col, cap, light=None, extra=None):
    """what holds the net over the pitch: tall blades standing round the wall, bending in over the top"""
    for nm, tc in (('pole_b', TB), ('pole_o', TO)):
        g = G()
        K = [(0.35, -7, 0.46), (0, 0, 0.42), (0.35, 7, 0.36), (0.45, 14, 0.3), (0, 20.4, 0.24), (-1.5, 23.4, 0.16), (-4.2, 24.9, 0.06), (-7.5, 25.4, 0.02)]
        # (one clean curve through those, round in section; steps closer together where it bends)
        P, W = [], []
        for k, steps in zip(range(1, 6), ((1, 1, 2, 2, 2) if LOW else (2, 2, 4, 5, 5))):
            for i in range(steps + (k == 5)):
                t, p = i / steps, K[k - 1:k + 3]
                y, z, w = (0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t ** 3) for c in range(3))
                P.append((0, y, z))
                W.append(max(w, 0.05))
        n = 5 if LOW else 10
        loft(g, [[(math.cos(q / n * TAU) * w * 0.55, y + math.sin(q / n * TAU) * w, z) for q in range(n)] for (x, y, z), w in zip(P, W)], 'solid', col, smooth=True)
        g.tube([(x, y - w - 0.03, z) for (x, y, z), w in list(zip(P, W))[:-2][::2 if LOW else 1]], 0.05, 3, 'glow', L_(light or tc, 0.65))
        # collars where it's bolted together, and its foot
        for c_, w in ((5.2, 0.42), (12.6, 0.36)):
            g.box(0, 0.33, c_, w * 1.5, w * 2.5, 0.35, col=cap, bottom=True)
        g.box(0, 0, 0, 1.0, 1.5, 0.7, col=cap)
        if extra:
            extra(g, tc)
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


# ================================================================== Jade Falls
def wet(x, y, o=0.0):
    """in the river (places.ts: riverD), or within o of it"""
    r = abs(math.hypot(x, y * 0.9) - 100 - 3 * math.sin(x * 0.05) - 2.5 * math.sin(y * 0.07)) - 7.5
    return min(r, (math.hypot(x / 70, (y - 138) / 26) - 1) * 26) < o


def blend(a, b, t):
    t = min(1, max(0, t))
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def both(g, q, cols, up, m='weed'):
    """a leaf's face, seen from either side"""
    g.poly([v[:] for v in q], m, cols, None, False, [up] * len(q))
    g.poly([v[:] for v in q[::-1]], m, cols[::-1], None, False, [up] * len(q))


def frond(g, base, a, L, lift, droop, w, n, lo, hi, s0=0.1, s1=0.25):
    """a feathered leaf: a rib arching over, leaflets hanging off both sides of it"""
    if LOW:
        n = max(3, n // 2)
    d, e = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
    pt = lambda t: Vector(base) + d * L * (t - 0.12 * t * t) + Vector((0, 0, L * (lift * t - droop * t * t)))
    for k in range(n):
        t0, t1 = 0.08 + 0.92 * k / n, 0.08 + 0.92 * (k + 1) / n
        p, q = pt(t0), pt(t1)
        m = t0 * 0.7 + 0.15
        c0, c1 = blend(lo, hi, m * 0.6), blend(lo, hi, m + 0.25)
        a0, a1 = s0 + (s1 - s0) * t0, s0 + (s1 - s0) * t1
        ww = w * math.sin(math.pi * (0.16 + 0.8 * t0)) ** 0.7 * (1.25 if LOW else 1)
        for s in (-1, 1):
            tip = p + (q - p) * 1.5 + e * s * ww + Vector((0, 0, -ww * 0.34))
            up = (Vector((0, 0, 1)) + d * 0.35 * t0 + e * s * 0.35).normalized()[:]
            both(g, [p, p + (q - p) * (0.98 if LOW else 0.8), tip], [(*c0, a0), (*c0, a0), (*c1, a1)], up)


def paddle(g, base, a, L, lift, droop, w, n, lo, hi, s1=0.25, split=False):
    """a broad leaf (banana, elephant's ear): two halves folded along the rib"""
    if LOW:
        n = max(2, n // 2)
    d, e = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
    pt = lambda t: Vector(base) + d * L * (t - 0.15 * t * t) + Vector((0, 0, L * (lift * t - droop * t * t)))
    wd = lambda t: 0.0 if t >= 1 else w * math.sin(math.pi * min(1, 0.12 + t * 0.9)) ** 0.6
    for k in range(n):
        t0, t1 = 0.22 + 0.78 * k / n, 0.22 + 0.78 * (k + 1) / n
        p, q = pt(t0), pt(t1)
        for s in (-1, 1):
            w0, w1 = wd(t0), wd(t1) * (0.72 if split and k < n - 1 else 1)
            A, B = p + e * s * w0 + Vector((0, 0, w0 * 0.3)), q + e * s * w1 + Vector((0, 0, w1 * 0.3))
            c = blend(lo, hi, 0.25 + 0.6 * t0 + (0.12 if s > 0 else 0))
            r = blend(lo, hi, 0.75 + 0.3 * t0)
            up = (Vector((0, 0, 1)) - e * s * 0.4 + d * 0.3 * t0).normalized()[:]
            both(g, [p, q, B, A], [(*r, s1 * t0), (*r, s1 * t1), (*c, s1 * t1), (*c, s1 * t0)], up)
    g.tube([base, pt(0.12)[:], pt(0.25)[:]], [0.05, 0.045, 0.03] if L > 2 else [0.03, 0.02, 0.02], 4, 'solid', (*blend(lo, hi, 0.5), 0.1))


STONE, STONE2, MOSS = lin(0xa39c84, 0.08), lin(0x6e6a5a, 0.06), lin(0x4d6a24, 0.02)


def mossy(g, A, B, C, D, nu, nv, seed, lo=STONE2, hi=STONE, moss=0.45):
    """an old stone face (A B along its foot, D C along its top), blotched with moss and damp"""
    if LOW:
        nu, nv = max(1, nu // 2), max(1, (nv + 1) // 2)
    A, B, C, D = map(Vector, (A, B, C, D))
    P = lambda u, v: A.lerp(B, u).lerp(D.lerp(C, u), v)

    def tone(p):
        q = Vector((p.x * 0.16 + seed, p.y * 0.16, p.z * 0.2))
        c = blend(lo, hi, 0.5 + 0.9 * NZ.noise(q * 2.3))
        return (*blend(c, MOSS, (NZ.noise(q) + 0.5 * NZ.noise(q * 3.1) - 0.28 + moss) * 1.5), 0.07)  # (0.07: drawn in blocks, see world.ts STONE)
    for i in range(nu):
        for j in range(nv):
            q = [P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv)]
            g.poly([p[:] for p in q], 'solid', [tone(p) for p in q])


def block(g, x, y, z, w, d, h, seed, nu=4, nv=2, batter=0.0, moss=0.45, cap=None):
    """a mossy block standing on z, its sides leaning in by `batter`"""
    X, Y, x1, y1 = w / 2, d / 2, w / 2 - batter, d / 2 - batter
    F = [(-X, -Y), (X, -Y), (X, Y), (-X, Y)]
    T = [(-x1, -y1), (x1, -y1), (x1, y1), (-x1, y1)]
    for k in range(4):
        q = (k + 1) % 4
        n = max(1, round(nu * (w if k % 2 == 0 else d) / max(w, d)))
        mossy(g, (x + F[k][0], y + F[k][1], z), (x + F[q][0], y + F[q][1], z), (x + T[q][0], y + T[q][1], z + h), (x + T[k][0], y + T[k][1], z + h), n, nv, seed + k * 3.7, moss=moss)
    c = cap or (*blend(MOSS, STONE, 0.25), 0.03)
    g.poly([(x + a, y + b, z + h) for a, b in T], 'solid', c)


def drape(g, x, y, z, w, drop, r, along=(1, 0), out=(0, -1), k=None):
    """creepers hanging off an edge: strips of leaves of all lengths"""
    lo, hi = lin(0x1f4a18), lin(0x7da237)
    n = k or max(2, round(w / (1.5 if LOW else 0.8)))
    for i in range(n):
        u = (i + r.random()) / n - 0.5
        px, py = x + along[0] * u * w + out[0] * 0.12, y + along[1] * u * w + out[1] * 0.12
        L, wd = drop * r.uniform(0.25, 1.0), r.uniform(0.35, 0.8) * (1.5 if LOW else 1)
        m = 2 if LOW else max(4, min(9, round(L / 0.8)))
        for j in range(m):
            z0, z1 = z - L * j / m, z - L * (j + 1.35) / m
            w0, w1 = wd * (1.25 - 0.8 * j / m), wd * (0.35 - 0.25 * j / m)
            c0, c1 = blend(lo, hi, 0.75 - 0.5 * j / m + r.uniform(-0.2, 0.2)), blend(lo, hi, 0.55 - 0.4 * j / m)
            o0, o1 = 0.3 * math.sin(j * 1.3), 0.3 * math.sin((j + 1) * 1.3)
            A = [Vector((px + along[0] * s * ww + out[0] * o, py + along[1] * s * ww + out[1] * o, zz)) for s, ww, zz, o in ((-0.5, w0, z0, o0), (-0.5, w1, z1, o1), (0.5, w1, z1, o1), (0.5, w0, z0, o0))]
            both(g, A, [(*c0, 0.02 * j), (*c1, 0.02 * (j + 1)), (*c1, 0.02 * (j + 1)), (*c0, 0.02 * j)], (out[0] * 0.8, out[1] * 0.8, 0.6))


def crown(g, C, per, size, lo, hi, z0, z1, W, r):
    """leaf cards over the outsides of a tree's blobs (centre, radius, how flat)"""
    a, b = lin(lo), lin(hi)
    mid = Vector((0, 0, z0 + (z1 - z0) * 0.2))
    for c, rr, fl in C:
        for k in range(per):
            z = 1 - 2 * (k + 0.5) / per
            q = k * 2.39996 + r.random()
            d = Vector((math.cos(q) * math.sqrt(1 - z * z), math.sin(q) * math.sqrt(1 - z * z), z))
            if d.z < -0.5:
                continue
            p = c + Vector((d.x, d.y, d.z * fl)) * rr * r.uniform(0.75, 1.0)
            o = p - mid
            cn = (d * 0.75 + o.normalized() * 0.5 + Vector((0, 0, 0.35))).normalized()
            h = min(1, max(0, (p.z - z0) / (z1 - z0)))
            ao = min(1, 0.26 + 0.5 * h + 0.24 * max(0, d.z))
            m = min(1, max(0, h * 0.6 + 0.35 * d.z + r.uniform(-0.18, 0.2)))
            s = size * r.uniform(0.82, 1.18)
            card(g, p, d + Vector((r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), r.uniform(0, 0.6))), (r.uniform(-1, 1), r.uniform(-1, 1), 0.6), s, s, 'broad', shade([a[i] + (b[i] - a[i]) * m for i in range(3)], 1, ao), cn)


def giant(name, seed, H, W, blobs, per, size, lo, hi):
    """a rainforest giant: a pale trunk on buttress roots, a wide flat crown, lianas"""
    r = random.Random(seed)
    g = G()
    bk, bk2 = lin(0x8d8168, 0.05), lin(0x4d4a33, 0.03)
    n = 10 if LOW else 25
    Z = [0, 1.2, 3.2, 6.5, 12, H * 0.42, H * 0.62] if not LOW else [0, 2.4, 7, H * 0.35, H * 0.62]
    lean = (r.uniform(-1.4, 1.4), r.uniform(-1.4, 1.4))
    ph = r.random() * TAU
    secs = []
    for z in Z:
        t = z / (H * 0.62)
        R0 = 1.5 - 0.65 * t
        fin = 3.4 * math.exp(-z / 2.9)
        secs.append([(lean[0] * t * t + math.cos(k / n * TAU) * (R0 + fin * max(0, math.cos((k / n * TAU + ph) * 5)) ** 3), lean[1] * t * t + math.sin(k / n * TAU) * (R0 + fin * max(0, math.cos((k / n * TAU + ph) * 5)) ** 3), z - 0.3) for k in range(n)])
    loft(g, secs, 'solid', lambda i, k: (*blend(blend(bk2, MOSS, 0.5), bk, i / (len(secs) - 2) + 0.2 * math.sin(k * 2.1)), 0.04), cap=False)
    top = Vector((lean[0], lean[1], H * 0.62 - 0.3))
    C = [(Vector((lean[0], lean[1], H * 0.9)), W * 0.46, 0.5)]
    for k in range(blobs):
        q = k / blobs * TAU + r.uniform(-0.25, 0.25)
        rad = W * r.uniform(0.5, 0.74)
        C.append((Vector((lean[0] + math.cos(q) * rad, lean[1] + math.sin(q) * rad, H * r.uniform(0.76, 0.88))), W * r.uniform(0.3, 0.4), 0.5))
    for c, rr, _ in C:
        m = top.lerp(c, 0.55) + Vector((0, 0, -1.0))
        g.tube([(top + Vector((0, 0, -1.5)))[:], m[:], (c - Vector((0, 0, rr * 0.2)))[:]], [0.75, 0.45, 0.2], 6, col=bk)
        # (lianas, some of them all the way down)
        for j in range(1 if LOW else 2):
            a = r.random() * TAU
            x, y = c.x + math.cos(a) * rr * 0.6, c.y + math.sin(a) * rr * 0.6
            e = r.choice([0.5, 3, 9, 15])
            if c.z - e > 6:
                g.tube([(x, y, c.z - 0.5), (x + 0.3, y + 0.2, (c.z + e) / 2), (x, y, e)], 0.07, 3, col=lin(0x4c5a2a, 0.0))
    crown(g, C, per, size, lo, hi, H * 0.68, H, W, r)
    mesh(name, g)


def jungle():
    people()
    r = random.Random(5)
    WOOD, WOOD2, ROPE = lin(0x8a6236, 0.12), lin(0x543a20, 0.08), lin(0xb79a63, 0.02)
    JADE, GOLD, FIRE = lin(0x2f9c78, 0.7), lin(0xd39a35, 0.8), (1.0, 0.5, 0.12)
    G0, G1 = lin(0x1d5420), lin(0x9cc03c)
    terraces(lin(0x9a7446, 0.12))

    def totem(g, tc):
        # a carved mask on every pole, eyes lit in the team's colour, a fan of feathers over it
        D, C2, RED = lin(0x5a3a1e, 0.12), lin(0x2f9c78, 0.5), lin(0xb5321c, 0.15)
        g.box(0, -0.2, 6.6, 1.9, 0.7, 2.5, col=D, bottom=True)
        g.box(0, -0.3, 8.0, 2.1, 0.75, 0.42, col=GOLD, bottom=True)
        for e in (-1, 1):
            g.box(e * 0.5, -0.36, 7.5, 0.55, 0.5, 0.36, 'glow', L_(tc, 0.9), bottom=True)
            g.box(e * 1.12, -0.2, 6.9, 0.36, 0.5, 1.3, col=C2, bottom=True)
        g.box(0, -0.45, 7.05, 0.4, 0.6, 0.8, col=GOLD, bottom=True)
        g.box(0, -0.34, 6.72, 1.2, 0.5, 0.24, col=lin(0xe6ddc4, 0.2), bottom=True)
        n = 5 if LOW else 9
        for k in range(n):
            a = (k / (n - 1) - 0.5) * 2.5
            t, q = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
            p0, L1, w = Vector((0, -0.12 - 0.02 * (k % 2), 8.6)), 2.7 - 0.55 * abs(a), 0.62 if LOW else 0.36
            for t0, t1, w0, w1, c in ((0.1, 0.55, 0.5, 1.0, C2 if k % 2 else RED), (0.55, 0.85, 1.0, 0.9, (*tc, 0.1)), (0.85, 1.0, 0.9, 0.25, GOLD)):
                both(g, [p0 + t * L1 * t0 - q * w * w0 / 2, p0 + t * L1 * t0 + q * w * w0 / 2, p0 + t * L1 * t1 + q * w * w1 / 2, p0 + t * L1 * t1 - q * w * w1 / 2], [c] * 4, (0, -1, 0.2), 'solid')
        for k in range(3 if LOW else 7):  # (a creeper wound up the rest of it)
            z = 0.8 + k * (1.8 if LOW else 0.8)
            a = k * 2.1
            both(g, [(math.cos(a) * 0.3, math.sin(a) * 0.4, z), (math.cos(a) * 1.0, math.sin(a) * 0.65, z + 0.1), (math.cos(a) * 1.1, math.sin(a) * 0.7, z + 0.75), (math.cos(a) * 0.35, math.sin(a) * 0.4, z + 0.55)], [(*lin(0x2c6a22)[:3], 0.02)] * 2 + [(*lin(0x8fc046)[:3], 0.02)] * 2, (math.cos(a), math.sin(a), 0.6), 'solid')
    netpoles(lin(0x6b4c2a, 0.12), STONE2, None, totem)
    dragon(True)

    # flowering vines slung across over the roof of the net, lights among the leaves
    g = G()
    n = 12 if LOW else 26
    for y0, x1, sag in ((-37, 41.6, 1.7), (-19, 42.4, 2.0), (19, 42.4, 2.0), (37, 41.6, 1.7)):
        P = [Vector((x1 * (2 * k / n - 1), y0 + 0.8 * math.sin(k * 1.1), 24.6 - sag * 4 * (k / n) * (1 - k / n))) for k in range(n + 1)]
        g.tube([p[:] for p in P], 0.13, 5, col=lin(0x4a5a26, 0.02))
        for k in range(1, n):
            p = P[k]
            for j in range(2 if LOW else 5):
                a = r.random() * TAU
                d = Vector((math.cos(a), math.sin(a), r.uniform(-0.7, 0.4)))
                u = Vector((-math.sin(a), math.cos(a), 0)) * 0.3
                q = p + Vector((r.uniform(-0.8, 0.8), 0, 0))
                both(g, [q, q + d * 0.6 + u, q + d * 1.25, q + d * 0.6 - u], [(*lin(0x23601f)[:3], 0.02), (*lin(0x5f9a34)[:3], 0.02), (*lin(0xb0d05a)[:3], 0.02), (*lin(0x5f9a34)[:3], 0.02)], (0, 0, 1), 'solid')
            if k % 2:
                tc = TB if y0 < 0 else TO
                g.ball(p.x, p.y, p.z - 0.75, 0.34, 8, 6, 'glow', L_(tc if k % 4 == 1 else (1.0, 0.7, 0.28), 0.75), sz=1.35, least=(6, 4))
    mesh('garland', g)
    put('garland')

    # ---- plants
    def palm(name, seed, H, n, L):
        q = random.Random(seed)
        g = G()
        bx, by = q.uniform(-1.8, 1.8), q.uniform(-1.8, 1.8)
        P = [(bx * t * t, by * t * t, H * t - 0.2) for t in (0, 0.25, 0.5, 0.75, 1)]
        g.tube(P, [0.34, 0.24, 0.21, 0.19, 0.2], 8, col=lin(0x8b7a5a, 0.05))
        for k in range(n):
            a = k * 2.39996
            f = k / n
            frond(g, P[-1], a, L * q.uniform(0.85, 1.1), 0.95 - 1.0 * f, 0.95 - 0.1 * f, L * 0.3, 11, lin(0x23601f), lin(0xa9c94a), 0.16, 0.27)
        for k in range(5):
            g.ball(bx + math.cos(k * 1.26) * 0.3, by + math.sin(k * 1.26) * 0.3, H - 0.55, 0.17, 6, 4, col=lin(0xb5742a, 0.2))
        mesh(name, g)
    palm('palm0', 1, 10.5, 14, 4.6)
    palm('palm1', 2, 13.5, 15, 5.0)
    palm('palm2', 3, 7.5, 13, 4.4)

    g = G()  # a tree fern
    g.cyl(0, 0, -0.2, 0.28, 0.2, 4.4, 8, col=lin(0x3b2c1c, 0.0))
    for k in range(13):
        frond(g, (0, 0, 4.1), k * 2.39996, 3.3 + 0.3 * math.sin(k * 3), 0.62 - 0.03 * k, 0.72, 0.85, 10, G0, lin(0xa4d150), 0.08, 0.24)
    mesh('tfern', g)
    g = G()  # ferns on the ground
    for k in range(11):
        frond(g, (0, 0, 0), k * 2.39996, 1.7 + 0.3 * math.sin(k * 5), 0.95 - 0.04 * k, 0.8, 0.42, 7, G0, lin(0x8fc63e), 0.0, 0.16)
    mesh('fern', g)
    g = G()  # bananas
    for s, (x, y, h) in enumerate(((0, 0, 3.4), (0.9, 0.5, 2.5), (-0.6, 0.8, 2.0))):
        g.tube([(x, y, -0.2), (x * 1.1, y * 1.1, h)], [0.2, 0.12], 7, col=lin(0x7f9a45, 0.1))
        for k in range(7):
            paddle(g, (x * 1.1, y * 1.1, h - 0.15), k * 2.39996 + s, 3.0 - s * 0.35, 1.05 - 0.09 * k, 0.82, 0.46, 6, lin(0x2d7a22), lin(0xb4dc4e), 0.24, True)
    mesh('banana', g)
    g = G()  # elephant's ears
    for k in range(10):
        a = k * 2.39996
        paddle(g, (math.cos(a) * 0.15, math.sin(a) * 0.15, 0), a, 1.7 + 0.45 * math.sin(k * 7), 1.35 - 0.07 * k, 0.85, 0.6, 4, lin(0x1c6a34), lin(0x86c545), 0.16)
    mesh('ears', g)
    for nm, c0, c1 in (('flower0', 0xd4203a, 0xff7a4a), ('flower1', 0xf0a020, 0xffe070)):  # heliconias, bromeliads
        g = G()
        for k in range(8):
            a = k * 2.39996
            paddle(g, (0, 0, 0), a, 1.35, 1.3 - 0.06 * k, 0.75, 0.24, 4, G0, lin(0x7fbf3a), 0.12)
        for k in range(5):
            a = k * 1.2566 + 0.4
            x, y, h = math.cos(a) * 0.3, math.sin(a) * 0.3, 1.25 + 0.22 * math.sin(k * 3)
            for j in range(3 if LOW else 4):
                s = -1 if j % 2 else 1
                z = h - 0.05 + j * 0.13
                both(g, [Vector((x, y, z - 0.09)), Vector((x + math.cos(a + 1.57) * s * 0.34, y + math.sin(a + 1.57) * s * 0.34, z + 0.16)), Vector((x, y, z + 0.1))], [(*lin(c0)[:3], 0.12), (*lin(c1)[:3], 0.14), (*lin(c0)[:3], 0.12)], (math.cos(a) * 0.5, math.sin(a) * 0.5, 0.7))
            g.tube([(x * 0.4, y * 0.4, 0), (x, y, h)], 0.03, 4, col=lin(0x4c8a2c))
        mesh(nm, g)

    giant('giant0', 11, 44, 17, 7, 26, 6.4, 0x1c4a1a, 0x8fb23c)
    giant('giant1', 12, 38, 15, 6, 26, 6.0, 0x20521c, 0xa6bb44)
    broad('mid0', 41, 15, 6.6, 8, 20, 4.3, 'broad', 0x1f551d, 0x94bd3e, 0x6b5c44, 0.4)
    broad('mid1', 42, 12, 6.0, 7, 20, 4.0, 'broad', 0x245f24, 0xb0c948, 0x6b5c44, 0.36)
    broad('mid2', 43, 18, 6.4, 9, 20, 4.4, 'broad', 0x17482a, 0x6fae4a, 0x5b5040, 0.44)
    broad('bloom', 44, 13, 5.6, 7, 20, 3.8, 'broad', 0xa03a10, 0xffa62e, 0x6b5c44, 0.36)

    # ---- the scoreboards: a carved gateway at each end, a face on either pylon with the team's light in its eyes
    for nm, tc in (('gate_b', TB), ('gate_o', TO)):
        g = G()
        q = random.Random(9)
        for s in (-1, 1):
            z = 0
            for k, (w, h) in enumerate(((9.0, 3.0), (7.8, 9.5), (6.8, 5.0), (7.6, 1.6))):
                block(g, s * 13.6, 0.6, z, w, w * 0.72, h, 3 + k + s, 5, 4 if h > 4 else 1, 0.35 if h > 4 else 0, 0.3)
                if k == 1:
                    y = 0.6 - w * 0.36
                    X = lambda u: s * 13.6 + u
                    g.box(X(0), y, z + 6.6, 6.2, 0.9, 0.9, col=STONE, bottom=True)        # brow
                    for e in (-1, 1):
                        g.box(X(e * 1.55), y, z + 5.0, 1.7, 0.7, 1.3, col=STONE2, bottom=True)
                        g.box(X(e * 1.55), y - 0.2, z + 5.3, 0.95, 0.5, 0.62, 'glow', L_(tc, 0.95), bottom=True)
                        g.box(X(e * 3.2), y + 0.2, z + 2.0, 0.9, 0.9, 3.2, col=JADE, bottom=True)  # ear flares
                        g.box(X(e * 0.95), y - 0.1, z + 0.7, 0.6, 0.6, 1.1, col=lin(0xe6ddc4, 0.2), bottom=True)  # fangs
                    g.box(X(0), y - 0.35, z + 3.3, 1.2, 1.1, 2.2, col=STONE, bottom=True)  # nose
                    g.box(X(0), y - 0.05, z + 1.7, 4.0, 0.8, 0.9, col=STONE2, bottom=True)  # lip
                z += h
            # a brazier on each
            g.cyl(s * 13.6, 0.6, z, 1.1, 1.9, 1.0, 10, col=STONE2, capc=lin(0x2a1a10, 0))
            for a, hh, ww in ((0, 2.7, 1.0), (1.05, 2.0, 0.9), (2.1, 2.2, 0.95)):
                c, d = math.cos(a) * ww, math.sin(a) * ww
                for sg in (1, -1):
                    g.poly([(s * 13.6 - c * sg, 0.6 - d * sg, z + 0.7), (s * 13.6 + c * sg, 0.6 + d * sg, z + 0.7), (s * 13.6 + c * 0.45 * sg, 0.6 + d * 0.45 * sg, z + 1.6), (s * 13.6, 0.6, z + 0.9 + hh)], 'glow', [(*FIRE, 0.95), (*FIRE, 0.95), (1.0, 0.62, 0.16, 0.9), (1.0, 0.28, 0.04, 0.5)])
        # the lintels, the crest over them
        block(g, 0, 0.8, 16.0, 21.5, 3.4, 1.7, 21, 8, 1, 0, 0.35)
        g.poly([(-10.75, 2.5, 16.0), (10.75, 2.5, 16.0), (10.75, -0.9, 16.0), (-10.75, -0.9, 16.0)], 'solid', STONE2)
        for k, w in enumerate((15.0, 11.0, 7.0)):
            block(g, 0, 0.8, 17.7 + k * 1.7, w, 2.8, 1.7, 31 + k, 5, 1, 0, 0.35)
        n = 14 if LOW else 28
        for rr, y, c, m in ((3.1, -0.75, GOLD, 'solid'), (2.45, -0.8, JADE, 'solid'), (1.25, -0.85, L_(tc, 0.95), 'glow')):
            g.poly([(math.cos(k / n * TAU) * rr, y, 20.3 + math.sin(k / n * TAU) * rr) for k in range(n)], m, c)
        for k in range(12):
            a = k / 12 * TAU
            c, s_ = math.cos(a), math.sin(a)
            g.poly([(c * 3.0 + s_ * 0.5, -0.7, 20.3 + s_ * 3.0 - c * 0.5), (c * 4.2, -0.7, 20.3 + s_ * 4.2), (c * 3.0 - s_ * 0.5, -0.7, 20.3 + s_ * 3.0 + c * 0.5)], 'solid', GOLD)
        g.box(0, 0.6, 7.2, 18.0, 0.9, 8.8, col=WOOD2, bottom=True)
        g.poly([(-8.5, 0.12, 7.95), (8.5, 0.12, 7.95), (8.5, 0.12, 15.25), (-8.5, 0.12, 15.25)], 'screen', (1, 1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
        drape(g, 0, -0.95, 17.6, 7.0, 2.2, q)
        for s in (-1, 1):
            drape(g, s * 7.8, -0.95, 17.6, 4.5, 4.5, q)
            drape(g, s * 13.6, 0.6 - 2.75, 19.0, 6.4, 5.5, q)
        mesh(nm, g)
    put('gate_o', 0, 68, 0, 0)
    put('gate_b', 0, -68, 0, math.pi)

    # light towers: four leaning trunks lashed together, a rack of lamps under a thatched roof
    g = G()
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.tube([(sx * 2.0, sy * 2.0, 0), (sx * 1.0, sy * 1.0, 24.6)], [0.26, 0.17], 7, col=WOOD)
    for k in range(5):
        z0, z1 = 1 + k * 4.7, 1 + (k + 1) * 4.7
        w0, w1 = 2.0 - z0 / 24.6, 2.0 - z1 / 24.6
        for q in range(4):
            c, d = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2)
            R_ = lambda x, y, z: (x * c - y * d, x * d + y * c, z)
            s = 1 if k % 2 else -1
            g.tube([R_(-w0 * s, -w0, z0), R_(w1 * s, -w1, z1)], 0.09, 5, col=WOOD2)
            g.tube([R_(-w1, -w1, z1), R_(w1, -w1, z1)], 0.1, 5, col=WOOD2)
    g.box(0, 0, 24.4, 8.6, 3.4, 0.3, col=WOOD, bottom=True)
    lamps(g, 25.6, -1.75)
    g.box(0, -1.4, 24.7, 8.0, 0.3, 3.0, col=WOOD2, bottom=True)
    for (x0, y0, z0), (x1, y1, z1) in (((5.4, 2.9, 28.0), (2.6, 0.2, 31.4)),):
        T = lambda x, y, z: (x, y, z)
        E, F_ = [(-x0, -y0, z0), (x0, -y0, z0), (x0, y0, z0), (-x0, y0, z0)], [(-x1, -y1, z1), (x1, -y1, z1), (x1, y1, z1), (-x1, y1, z1)]
        for k in range(4):
            j = (k + 1) % 4
            g.poly([E[k], E[j], F_[j], F_[k]], 'solid', [(*lin(0x8a6a34)[:3], 0.0)] * 2 + [(*lin(0xc9a65a)[:3], 0.0)] * 2)
        g.poly(E[::-1], 'solid', WOOD2)
    for sx in (-1, 1):
        g.tube([(sx * 3.9, 1.2, 24.6), (sx * 4.4, 1.8, 28.3)], 0.1, 5, col=WOOD)
    mesh('mast', g)
    for x, y in ((58, 46), (58, -46), (-58, 46), (-58, -46)):
        put('mast', x, y, 0, math.atan2(y, x) - math.pi / 2)
        empty('beam', x * 0.98, y * 0.98, 26.5)

    # round the deck: carved bowls full of leaves and flowers, a fire bowl on a post between them
    g = G()
    g.cyl(0, 0, 0, 1.1, 1.3, 0.35, 10, col=STONE2)
    g.cyl(0, 0, 0.35, 1.25, 2.0, 0.75, 10, col=STONE, capc=lin(0x2a1d12, 0))
    g.cyl(0, 0, 0.92, 2.04, 2.04, 0.2, 10, col=(*blend(STONE, MOSS, 0.5), 0.05), cap=False)
    mesh('bowl', g)
    g = G()
    for a in range(3):
        g.tube([(math.cos(a * 2.094) * 0.7, math.sin(a * 2.094) * 0.7, 0), (math.cos(a * 2.094) * -0.2, math.sin(a * 2.094) * -0.2, 2.6)], 0.07, 5, col=WOOD2)
    g.cyl(0, 0, 2.3, 0.3, 0.68, 0.45, 9, col=lin(0x3a3f3a, 0.3), capc=lin(0x2a1a10, 0))
    for a in (0, 1.57):
        c, d = math.cos(a) * 0.42, math.sin(a) * 0.42
        for sg in (1, -1):
            g.poly([(-c * sg, -d * sg, 2.7), (c * sg, d * sg, 2.7), (c * 0.5 * sg, d * 0.5 * sg, 3.2), (0, 0, 3.95)], 'glow', [(*FIRE, 0.95), (*FIRE, 0.95), (1.0, 0.62, 0.16, 0.9), (1.0, 0.28, 0.04, 0.5)])
    mesh('fire', g)
    for k, (x, y, a) in enumerate(ring(16.8, 7.6, 0.5)):
        if (abs(x) < 24 and abs(y) > 50) or math.hypot(abs(x) - 58, abs(y) - 46) < 5.5:
            continue
        if k % 2:
            put('fire', x, y, 0, a)
            empty('pool', x, y, 0)
        else:
            put('bowl', x, y, 0)
            put(('ears', 'flower0', 'fern', 'flower1')[k // 2 % 4], x, y, 1.0, r.random() * TAU, (1.05, 1.35, 1.15, 1.35)[k // 2 % 4])

    # ---- the pyramid, behind the blue end
    g = G()
    PZ, z, T = [], -0.5, 6.4
    q = random.Random(2)
    for k in range(7):
        w = 98 - k * 11.4
        d = w * 0.82
        block(g, 0, 0, z, w, d, T - 1.1, 40 + k * 5, 12, 3, 1.1, 0.34)
        block(g, 0, 0, z + T - 1.1, w - 1.0, d - 1.0, 1.1, 41 + k * 5, 8, 1, 0, 0.55)
        if k < 6:
            for s in (-1, 1):
                drape(g, s * (w * 0.29), d / 2 - 0.4, z + T, w * 0.3, 4.6, q, (1, 0), (0, 1), 9 if LOW else 16)
        PZ.append((z, w, d))
        z += T
    H = z
    # its stair, a flight up the front between two walls, fire at every second landing
    yb, yt, ns = 98 * 0.41 + 5.5, PZ[6][2] / 2 - 0.4, 22 if LOW else 44
    for k in range(ns):
        y0, y1 = yb + (yt - yb) * k / ns, yb + (yt - yb) * (k + 1) / ns
        z0, z1 = H * k / ns, H * (k + 1) / ns
        c = (*blend(STONE, MOSS, 0.25 + 0.35 * NZ.noise(Vector((k * 0.4, 0, 0)))), 0.05)
        g.poly([(6.5, y0, z0), (-6.5, y0, z0), (-6.5, y0, z1), (6.5, y0, z1)], 'solid', (*blend(c, STONE2, 0.7), 0.05))
        g.poly([(6.5, y0, z1), (-6.5, y0, z1), (-6.5, y1, z1), (6.5, y1, z1)], 'solid', c)
    for s in (-1, 1):
        x0, x1 = s * 6.5, s * 8.9
        A, B = [(x0, yb + 1.2, 0), (x0, yb + 1.2, 1.6), (x0, yt, H + 1.6), (x0, yt, H - 6)], [(x1, yb + 1.2, 0), (x1, yb + 1.2, 1.6), (x1, yt, H + 1.6), (x1, yt, H - 6)]
        for P_, o in ((A, -s), (B, s)):
            nn = (Vector(P_[1]) - Vector(P_[0])).cross(Vector(P_[2]) - Vector(P_[1]))
            g.poly(P_ if nn.x * o > 0 else P_[::-1], 'solid', STONE2)
        t = [A[1], B[1], B[2], A[2]]
        nn = (Vector(t[1]) - Vector(t[0])).cross(Vector(t[2]) - Vector(t[1]))
        g.poly(t if nn.z > 0 else t[::-1], 'solid', (*blend(STONE, MOSS, 0.3), 0.05))
        f = [A[0], B[0], B[1], A[1]]
        nn = (Vector(f[1]) - Vector(f[0])).cross(Vector(f[2]) - Vector(f[1]))
        g.poly(f if nn.y > 0 else f[::-1], 'solid', STONE)
        for k in (0, 0.33, 0.66, 1.0):
            x, y, zz = s * 7.7, yb + 0.4 + (yt - yb) * k, 1.6 + H * k
            g.box(x, y, zz - 0.8, 2.9, 2.4, 1.8, col=STONE2)
            g.ball(x, y, zz + 1.8, 0.95, 8, 6, 'glow', L_(FIRE, 0.95), sz=1.35)
    # the temple on top: three doors with the light on inside, a comb of stone over it
    block(g, 0, -1.0, H, 25, 17, 9.5, 90, 6, 3, 0.4, 0.28)
    for x, w in ((0, 4.4), (-7.6, 3.0), (7.6, 3.0)):
        g.box(x, 7.45, H, w, 0.35, 6.4, 'glow', L_((1.0, 0.6, 0.2), 0.5))
        g.box(x, 7.55, H + 6.4, w + 1.4, 0.7, 0.9, col=STONE, bottom=True)
    block(g, 0, -1.0, H + 9.5, 27, 19, 1.6, 95, 6, 1, 0, 0.5)
    block(g, 0, -1.0, H + 11.1, 22, 14, 4.0, 97, 6, 2, 2.2, 0.4)
    for k in range(5):
        w = 15 - abs(k) * 1.9
        for x in ([-w / 2 + 1.1, 0, w / 2 - 1.1] if k < 4 else [0]):
            g.box(x, -1.0, H + 15.1 + k * 2.5, 1.9 if x else 2.6, 2.0, 1.9, col=STONE if k % 2 else STONE2)
        g.box(0, -1.0, H + 17.0 + k * 2.5, w, 2.3, 0.6, col=(*blend(STONE, MOSS, 0.35), 0.05), bottom=True)
    g.cyl(0, 0.4, H + 20.2, 1.7, 1.7, 0.01, 4, col=JADE)
    drape(g, 0, 8.6, H + 11.1, 24, 3.6, q, (1, 0), (0, 1))
    mesh('pyramid', g)
    put('pyramid', 0, -204, 0, 0, 1.3)

    # a stone bridge over the river at each end, carved stones along the causeway, fallen heads in the leaves
    g = G()
    n = 8 if LOW else 14
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        y0, y1 = -15 + 30 * t0, -15 + 30 * t1
        z0, z1 = 0.1 + 2.4 * math.sin(math.pi * t0), 0.1 + 2.4 * math.sin(math.pi * t1)
        c = (*blend(STONE, MOSS, 0.2 + 0.3 * (k % 3)), 0.05)
        g.poly([(-5, y0, z0), (5, y0, z0), (5, y1, z1), (-5, y1, z1)], 'solid', c)
        for s in (-1, 1):
            u = [(s * 5, y0, max(-1, z0 - 2.4)), (s * 5, y1, max(-1, z1 - 2.4)), (s * 5, y1, z1 + 0.9), (s * 5, y0, z0 + 0.9)]
            g.poly(u if s > 0 else u[::-1], 'solid', STONE2)
            i = [(s * 4.4, y0, z0), (s * 4.4, y1, z1), (s * 4.4, y1, z1 + 0.9), (s * 4.4, y0, z0 + 0.9)]
            g.poly(i[::-1] if s > 0 else i, 'solid', STONE2)
            t = [(s * 4.4, y0, z0 + 0.9), (s * 5, y0, z0 + 0.9), (s * 5, y1, z1 + 0.9), (s * 4.4, y1, z1 + 0.9)]
            g.poly(t if s > 0 else t[::-1], 'solid', c)
    mesh('bridge', g)
    put('bridge', 0, -111, 0)
    g = G()
    block(g, 0, 0, -0.3, 2.6, 1.3, 5.2, 7, 2, 4, 0.12, 0.35)
    g.box(0, -0.02, 4.9, 3.0, 1.6, 0.6, col=STONE, bottom=True)
    for k in range(3):
        g.box(0, -0.68, 1.0 + k * 1.25, 1.5, 0.1, 0.85, col=STONE2, bottom=True)
        g.box(0, -0.72, 1.25 + k * 1.25, 0.8, 0.1, 0.35, 'glow', L_((0.15, 1.0, 0.65), 0.55), bottom=True)
    mesh('stela', g)
    for y in (-78, -88, -130, -140):
        for s in (-1, 1):
            put('stela', s * 7.6, y, 0, s * math.pi / 2)
    g = G()
    rock(g, (0, 0, 2.0), (2.6, 2.4, 3.1), 4, 3, STONE2, STONE, 0.14, flat=-2.3, top=MOSS, soft=0.75)
    g.box(0, -2.2, 2.9, 3.6, 0.9, 0.6, col=STONE, bottom=True)
    g.box(0, -2.6, 1.7, 0.9, 0.9, 1.4, col=STONE, bottom=True)
    g.box(0, -2.35, 0.75, 1.9, 0.6, 0.55, col=STONE2, bottom=True)
    for s in (-1, 1):
        g.box(s * 1.0, -2.3, 2.3, 0.8, 0.5, 0.45, col=lin(0x2b2a22, 0), bottom=True)
        g.box(s * 2.5, -0.4, 1.2, 0.6, 1.2, 2.0, col=STONE2, bottom=True)
    g.cyl(0, 0, 4.3, 2.5, 2.1, 1.0, 10, col=STONE2, capc=MOSS)
    mesh('head', g)
    for x, y, a, s in ((62, 20, -1.2, 1.5), (-63, -21, 1.7, 1.6), (34, 70, -0.5, 1.3), (-33, -71, 2.6, 1.4), (70, -62, -2.2, 1.7)):
        put('head', x, y, -0.4, a, s)

    # ---- the cliffs round the orange end, three rivers coming off them
    FALL = ((90, 9.0, 0.0), (65, 5.0, 5.0), (116, 5.5, 3.0))  # (angle, half its width in metres, how much lower)
    CH = [0, 0.09, 0.2, 0.25, 0.4, 0.45, 0.62, 0.67, 0.84, 1.0]
    CO = [0, 1.2, 2.6, 6.0, 7.2, 10.5, 12.0, 15.5, 17.0, 19.0]
    LEDGE = (2, 4, 6)

    def cliff(a, j, pull=0.0):
        """a point on the cliff face: a the angle round the ground (degrees), j the course of rock"""
        t = math.radians(a)
        e = min(1, max(0, (a - 27) / 16)) * min(1, max(0, (153 - a) / 16))
        e = e * e * (3 - 2 * e)
        top = (74 + 19 * NZ.noise(Vector((a * 0.055, 2.0, 0))) + 9 * NZ.noise(Vector((a * 0.24, 7.0, 0)))) * e
        gully = 0
        for f, w, low in FALL:
            k = max(0, 1 - abs(a - f) / (math.degrees(w / 165) * 1.7))
            k = min(1, k * 1.8)
            top -= low * k * (1 - 0) + 3.5 * k
            gully = max(gully, k)
        z = top * CH[j] - (1.5 if j == 0 else 0)
        N_ = NZ.noise(Vector((a * 0.2, z * 0.04, 5.0))) * 8.5 + NZ.noise(Vector((a * 0.8, z * 0.13, 9.0))) * 3.0
        R1 = 161 - 7 * math.cos(math.radians((a - 90) * 1.7)) + CO[j] * (0.55 + 0.45 * e) + N_ * (1 - 0.8 * gully) + 3.0 * gully - pull
        return Vector((math.cos(t) * R1, math.sin(t) * R1, z))
    g = G()
    n = 72 if LOW else 170
    RK, RK2, WETR = lin(0x9a8f72, ROCK), lin(0x565344, ROCK), lin(0x24332c, 0.35)
    A_ = [27 + 126 * k / n for k in range(n + 1)]
    rowsj = [0, 2, 3, 4, 5, 6, 7, 9] if LOW else list(range(10))
    for k in range(n):
        a0, a1 = A_[k], A_[k + 1]
        am = (a0 + a1) / 2
        near = min(abs(am - f) / math.degrees(w / 165) for f, w, _ in FALL)
        for j, j2 in zip(rowsj, rowsj[1:]):
            P = [cliff(a1, j), cliff(a0, j), cliff(a0, j2), cliff(a1, j2)]
            if P[2].z - P[1].z < 0.02 and j:
                continue
            def tone(p):
                if j in LEDGE and near > 1.5:
                    return (*blend(MOSS, lin(0x6f9a30), 0.4 + NZ.noise(p * 0.12)), LEAFY)
                c = blend(RK2, RK, 0.5 + 1.1 * NZ.noise(Vector((p.x * 0.05, p.y * 0.05, p.z * 0.3))))
                c = blend(c, MOSS, 0.15 + 1.2 * NZ.noise(Vector((p.x * 0.07, p.y * 0.07, p.z * 0.05 + 3))))
                return (*blend(WETR, c, (near - 0.9) * 1.3), ROCK)
            g.poly([p[:] for p in P], 'solid', [tone(p) for p in P])
            if j in LEDGE and near > 1.6 and k % (3 if LOW else 2) == 0:
                p = P[2].lerp(P[3], 0.5)
                t = Vector((-p.y, p.x, 0)).normalized()
                drape(g, p.x, p.y, p.z + 0.5, 4.5, r.uniform(5, 14), r, (t.x, t.y), (-p.x / p.length, -p.y / p.length), 3 if LOW else 5)
        # (the forest floor on top)
        P = [cliff(a1, 9), cliff(a0, 9)]
        back = [Vector((p.x * 1.55, p.y * 1.55, p.z + 5 * min(1, p.z / 20))) for p in P]
        g.poly([P[0][:], P[1][:], back[1][:], back[0][:]], 'solid', (*blend(MOSS, lin(0x2f5a1c), 0.6), LEAFY))
    mesh('cliffs', g)
    put('cliffs')
    g = G()
    for f, w, _ in FALL:
        nu = 2 if LOW else 5
        path = [cliff(f, j, 1.6) for j in range(9, -1, -1)]
        lip = path[0] + Vector((path[0].x, path[0].y, 0)).normalized() * 9 + Vector((0, 0, 0.4))
        # (falling clear of the ledges, not down each of them)
        pts = [lip, path[0]]
        top, foot = path[0], path[-1]
        for t in ((0.12, 0.3, 0.55, 0.8, 1.0) if not LOW else (0.15, 0.5, 1.0)):
            q_ = top.lerp(foot, t)
            e = Vector((-top.x, -top.y, 0)).normalized()
            q_ = Vector((top.x, top.y, 0)) + e * (Vector((top.x - foot.x, top.y - foot.y, 0)).length * min(1, t ** 0.5 * 1.06) + 1.2) + Vector((0, 0, q_.z))
            pts.append(q_)
        side = Vector((-top.y, top.x, 0)).normalized()
        L = 0
        for i in range(len(pts) - 1):
            l2 = L + (pts[i + 1] - pts[i]).length
            w0, w1 = w * (1 + 0.35 * i / len(pts)), w * (1 + 0.35 * (i + 1) / len(pts))
            for k in range(nu):
                u0, u1 = k / nu, (k + 1) / nu
                P = lambda p, u, ww: p + side * (1 - 2 * u) * ww
                b = lambda u: -1.5 * math.cos((u - 0.5) * math.pi) * (0 if i < 1 else 1)
                o = Vector((-top.x, -top.y, 0)).normalized()
                Q_ = [P(pts[i], u0, w0), P(pts[i], u1, w0), P(pts[i + 1], u1, w1), P(pts[i + 1], u0, w1)]
                uv = [(u0 * w * 2, L), (u1 * w * 2, L), (u1 * w * 2, l2), (u0 * w * 2, l2)]
                cc = [(u0, 0, 0, 1), (u1, 0, 0, 1), (u1, 0, 0, 1), (u0, 0, 0, 1)]
                nn = (Q_[1] - Q_[0]).cross(Q_[3] - Q_[0])
                if nn.dot(o + Vector((0, 0, 0.5))) < 0:
                    Q_, uv, cc = Q_[::-1], uv[::-1], cc[::-1]
                g.poly([v[:] for v in Q_], 'fall', cc, uv, False, [(o + Vector((0, 0, 0.4))).normalized()[:]] * 4)
            L = l2
    mesh('falls', g)
    put('falls')
    # rocks in the pool under them
    g = G()
    rock(g, (0, 0, 0), (3.2, 2.6, 2.2), 14, 2, RK2, RK, 0.6, flat=-0.6, top=MOSS, soft=0.4)
    mesh('rock', g)
    for x, y, s in ((-13, 149, 1.6), (14, 150, 1.4), (-22, 143, 1.0), (24, 141, 1.1), (54, 137, 1.3), (-55, 135, 1.4), (76, 128, 1.2), (-79, 126, 1.0), (5, 131, 0.7), (-38, 124, 0.9), (38, 121, 0.8), (96, 24, 1.0), (-98, -18, 1.2), (71, -76, 1.1), (-73, 71, 1.0)):
        put('rock', x, y, 0, r.random() * TAU, s)

    # ---- the forest. The giants first, a rope bridge from tree to tree down each side with a hut in the middle one
    GI = []
    for s in (-1, 1):
        for y, x, k in ((-34, 71, 0), (0, 77, 1), (35, 72, 0)):
            put(f'giant{k}', s * x, y, 0, r.random() * TAU, 1.0)
            GI.append((s * x, y))
    for x, y, k, s in ((52, 74, 1, 1.0), (-54, 73, 0, 0.95), (50, -78, 0, 1.0), (-52, -77, 1, 1.05), (118, 40, 0, 1.1), (-120, 44, 1, 1.15), (122, -30, 1, 1.2), (-118, -42, 0, 1.1), (90, -92, 1, 1.1), (-92, -90, 0, 1.05), (30, -128, 1, 1.05), (-32, -127, 0, 1.0)):
        put(f'giant{k}', x, y, 0, r.random() * TAU, s)
        GI.append((x, y))
    g = G()
    n = 8 if LOW else 20

    def span(a, b, sag):
        a, b = Vector(a), Vector(b)
        e = (b - a).cross(Vector((0, 0, 1))).normalized() * 0.75
        P = [a.lerp(b, k / n) - Vector((0, 0, sag * 4 * (k / n) * (1 - k / n))) for k in range(n + 1)]
        for s in (-1, 1):
            g.tube([(p + e * s + Vector((0, 0, 1.15)))[:] for p in P], 0.07, 4, col=ROPE)
            for p in P[1:-1:2]:
                g.tube([(p + e * s)[:], (p + e * s + Vector((0, 0, 1.15)))[:]], 0.045, 3, col=ROPE)
        for k in range(n):
            p, q = P[k], P[k + 1]
            d = (q - p) * (0.0 if LOW else 0.08)
            u = [p - e + d, p + e + d, q + e - d, q - e - d]
            nn = (u[1] - u[0]).cross(u[2] - u[1])
            u = u if nn.z > 0 else u[::-1]
            g.poly([v[:] for v in u], 'solid', WOOD if k % 2 else WOOD2)
            g.poly([(v - Vector((0, 0, 0.08)))[:] for v in u[::-1]], 'solid', WOOD2)
            if k % 4 == 2 or LOW and k % 3 == 1:
                g.ball(p.x, p.y, p.z - 0.45, 0.32, 6, 4, 'glow', L_((1.0, 0.68, 0.28), 0.85), sz=1.3)
    m = 8
    for x, y, z, big in ((71, -34, 13.0, 0), (77, 0, 15.0, 1), (72, 35, 13.0, 0)):
        R0 = 4.6 if big else 3.6
        g.cyl(x, y, z - 0.35, R0 * 0.6, R0, 0.35, 10, col=WOOD2, capc=WOOD)
        for k in range(m):
            a = k / m * TAU
            g.tube([(x + math.cos(a) * 1.2, y + math.sin(a) * 1.2, z - 3.2), (x + math.cos(a) * R0 * 0.9, y + math.sin(a) * R0 * 0.9, z - 0.3)], 0.12, 5, col=WOOD2)
            if big:
                g.tube([(x + math.cos(a) * 3.4, y + math.sin(a) * 3.4, z), (x + math.cos(a) * 3.4, y + math.sin(a) * 3.4, z + 2.7)], 0.1, 5, col=WOOD)
        if big:
            g.cyl(x, y, z, 2.7, 2.7, 2.6, 10, col=lin(0x9b7440, 0.05), cap=False)
            for k in range(5):
                a = k / 5 * TAU + 0.3
                g.box(x + math.cos(a) * 2.72, y + math.sin(a) * 2.72, z + 0.8, 0.12, 1.0, 1.1, 'glow', L_((1.0, 0.66, 0.28), 0.7), rot=a)
            g.cyl(x, y, z + 2.4, 5.2, 1.3, 2.7, 12, col=lin(0xb08c48, 0.0), cap=False)
            g.cyl(x, y, z + 2.38, 5.2, 5.2, 0.02, 12, col=WOOD2, cap=False)
    span((71, -30.6, 13.0), (76.4, -4.4, 15.0), 2.2)
    span((76.4, 4.4, 15.0), (72, 31.5, 13.0), 2.2)
    mesh('treetop', g)
    put('treetop')
    put('treetop', 0, 0, 0, math.pi)

    placed = list(GI)

    def free(x, y, gap, o0):
        o = max(abs(x) - HX, abs(y) - HY, (abs(x) + abs(y) - HC) * 0.7071)
        return o > o0 and not wet(x, y, 1.0) and not (abs(x) < 11 and abs(y) < 160) and not (abs(x) < 17 and abs(y) < 80) and min(math.hypot(abs(x) - 58, abs(y) - 46), 99) > 6 \
            and not (abs(x) < 70 and y < -138) and not (y > 0 and math.hypot(x, y) > 146 and 24 < math.degrees(math.atan2(y, x)) < 156) and all(math.hypot(x - a, y - b) > gap for a, b in placed)

    def scatter(names, count, d0, d1, gap, o0, s0, s1, pre=''):
        got = tries = 0
        while got < count and tries < 9000:
            tries += 1
            a, d = r.random() * TAU, math.sqrt(r.uniform(d0 * d0, d1 * d1))
            x, y = math.cos(a) * d, math.sin(a) * (d + 8)
            if free(x, y, gap, o0):
                placed.append((x, y))
                got += 1
                put(names[r.randrange(len(names))], x, y, 0, r.random() * TAU, r.uniform(s0, s1), pre)
    scatter(['mid0', 'mid1', 'mid2', 'mid0', 'mid2', 'bloom'], 62 if LOW else 78, 62, 158, 6.6, 21, 0.95, 1.5)
    scatter(['palm0', 'palm1', 'palm2'], 46 if LOW else 60, 56, 118, 4.2, 17.5, 0.85, 1.2)
    scatter(['tfern', 'banana', 'tfern'], 38, 55, 98, 3.0, 17.5, 0.9, 1.35)
    scatter(['ears', 'fern', 'ears', 'flower0', 'flower1'], 60 if LOW else 110, 54, 92, 1.7, 17.0, 1.1, 1.9)

    # what shines at night: toadstools in clumps, bells hung on stalks, pods let down from the giants' crowns
    for nm, c0, c1 in (('lume0', (0.1, 0.95, 0.85), 0x1c6f78), ('lume1', (0.95, 0.22, 0.75), 0x6a2460), ('lume2', (0.35, 1.0, 0.3), 0x2b6b2a)):
        g = G()
        q = random.Random(nm)
        for k in range(5):
            a, d, h = k * 2.4, 0.55 * math.sqrt(k), q.uniform(0.7, 1.9) * (1.3 if k == 0 else 0.8)
            x, y = math.cos(a) * d, math.sin(a) * d
            g.tube([(x, y, -0.1), (x * 1.15, y * 1.15, h)], 0.09, 5, col=lin(0xcfc8a8, 0.1))
            g.cyl(x * 1.15, y * 1.15, h - 0.05, h * 0.42, 0.06, h * 0.34, 9, 'glow', L_(c0, 0.42), cap=False)
            g.cyl(x * 1.15, y * 1.15, h - 0.07, h * 0.2, h * 0.42, 0.04, 9, col=lin(c1, 0.1), cap=False)
        mesh(nm, g)
    scatter(['lume0', 'lume1', 'lume2'], 54 if LOW else 90, 55, 100, 1.5, 17.5, 1.1, 2.4)
    g = G()
    q = random.Random(12)
    for k in range(9 if LOW else 14):
        a, d = k * 2.4, 3.2 + 2.6 * math.sqrt(k)
        x, y, z = math.cos(a) * d, math.sin(a) * d, q.uniform(13, 25)
        g.tube([(x, y, 30), (x, y, z)], 0.05, 3, col=lin(0x4c5a2a, 0.0))
        g.ball(x, y, z - 0.4, 0.5, 7, 5, 'glow', L_([(0.12, 0.95, 0.8), (1.0, 0.68, 0.25), (0.5, 1.0, 0.3)][k % 3], 0.6), sz=1.5, least=(5, 3))
    mesh('pods', g)
    for x, y in GI:
        put('pods', x, y, 0, r.random() * TAU)

    # and out to where it's only a roof of leaves: hills of crowns, then limestone towers standing out of the mist
    for k in range(4):
        g = G()
        q = random.Random(70 + k)
        for j in range(5):
            a, d = j * 2.4, 6.0 * math.sqrt(j)
            c = lin([0x2c5f1f, 0x3f7a26, 0x24522a, 0x56852c][(j + k) % 4], 0.0)
            hi = blend(c, lin(0xa8c24a), 0.55)
            rock(g, (math.cos(a) * d, math.sin(a) * d, 13 + q.uniform(-2, 3)), (7.5, 7.5, 6.0), 100 + k * 7 + j, 2, (*blend(c, (0, 0, 0), 0.45), LEAFY), (*hi, LEAFY), 0.55, flat=-6.0, soft=0.9)
            sprays(g, q, (math.cos(a) * d, math.sin(a) * d, 13), 7.6, 6.2, 'broad', blend(c, (0, 0, 0), 0.25), hi)
        mesh(f'far_roof{k}', g)
    for k in range(92 if not LOW else 70):
        a = k * 2.39996
        d = 150 + 150 * math.sqrt((k + 0.5) / 92)
        x, y = math.cos(a) * d, math.sin(a) * d
        deg = math.degrees(math.atan2(y, x))
        z = -3.0
        if y < 0 and abs(x) < 82 and y > -285:
            continue
        if 27 < deg < 153:
            if d < 186:
                continue
            z = max(0, cliff(deg, 9).z - 2)
        put(f'far_roof{k % 4}', x, y, z, r.random() * TAU, r.uniform(1.0, 1.7))
    for k in range(3):
        g = G()
        q = random.Random(80 + k)
        n, zs = 9 if LOW else 16, [0, 0.2, 0.42, 0.62, 0.8, 0.93, 1.0]
        W0 = [1.0, 0.86, 0.9, 0.78, 0.74, 0.5, 0.12]
        H_ = [120, 95, 150][k]
        secs = [[(math.cos(i / n * TAU) * W * (24 + 9 * NZ.noise(Vector((math.cos(i / n * TAU) * 1.4 + k * 5, math.sin(i / n * TAU) * 1.4, t * 3)))), math.sin(i / n * TAU) * W * (24 + 9 * NZ.noise(Vector((math.cos(i / n * TAU) * 1.4 + k * 5, math.sin(i / n * TAU) * 1.4, t * 3 + 4)))), H_ * t) for i in range(n)] for t, W in zip(zs, W0)]
        gr, rk = lin(0x3c6b2a, ROCK), lin(0x9a9a86, ROCK)
        loft(g, secs, 'solid', lambda i, j: (*blend(rk, gr, (0.95 if i in (0, 4, 5) else 0.25) + 0.7 * NZ.noise(Vector((i * 1.7, j * 0.8, k)))), ROCK), smooth=True)
        mesh(f'far_karst{k}', g)
    for k, (a, d, s) in enumerate(((8, 330, 0.9), (22, 400, 1.3), (-14, 380, 1.1), (-34, 330, 0.8), (-52, 420, 1.35), (172, 340, 1.0), (186, 410, 1.25), (158, 420, 1.2), (207, 350, 0.9), (226, 400, 1.2), (246, 380, 0.85), (-68, 370, 0.9), (52, 420, 1.35), (78, 460, 1.5), (104, 430, 1.4), (128, 440, 1.45), (275, 430, 1.2))):
        t = math.radians(a)
        put(f'far_karst{k % 3}', math.cos(t) * d, math.sin(t) * d, -4, k * 1.3, s)

    # ---- what the game flies itself (nose along +y)
    for nm, body, wing, tip, tail in (('macaw', 0xe0201a, 0xf2b81c, 0x1c62d8, 0xd01a22), ('macaw2', 0xf5b014, 0x1f7fe0, 0x1550b8, 0x1a66cc)):
        g = G()
        g.whole = True
        B, Wg, Tp, Tl = lin(body, 0.1), lin(wing, 0.1), lin(tip, 0.1), lin(tail, 0.1)
        loft(g, [oval((0, y, z), a, b, (1, 0, 0), (0, 0, 1), 6) for y, a, b, z in ((0.5, 0.02, 0.03, 0.03), (0.4, 0.075, 0.085, 0.05), (0.2, 0.1, 0.11, 0.02), (-0.1, 0.1, 0.1, 0.0), (-0.36, 0.045, 0.045, 0.0))], 'solid', B)
        for s in (-1, 1):
            for q_, c in (([(s * 0.06, 0.24, 0.04), (s * 0.42, 0.3, 0.06), (s * 0.42, -0.12, 0.05), (s * 0.06, -0.14, 0.03)], [B, B, Wg, Wg]), ([(s * 0.42, 0.3, 0.06), (s * 0.95, 0.02, 0.05), (s * 0.78, -0.16, 0.05), (s * 0.42, -0.12, 0.05)], [B, Tp, Tp, Wg])):
                k = 1 if s < 0 else -1
                g.poly(q_[::k], 'solid', c[::k], None, False, [(0, 0, 1)] * 4)
                g.poly(q_[::-k], 'solid', c[::-k], None, False, [(0, 0, -1)] * 4)
        q_ = [(-0.05, -0.3, 0.01), (0.05, -0.3, 0.01), (0.03, -1.05, 0.0), (-0.03, -1.05, 0.0)]
        g.poly(q_[::-1], 'solid', [Tp, Tp, Tl, Tl], None, False, [(0, 0, 1)] * 4)
        g.poly(q_, 'solid', [Tl, Tl, Tp, Tp], None, False, [(0, 0, -1)] * 4)
        mesh(nm, g)
        put(nm, 0, 0, -600)
    g = G()
    g.whole = True
    BL, BK = lin(0x2a8cff, 0.1), lin(0x10131c, 0.1)
    for s in (-1, 1):
        for q_, c in (([(0, 0.05, 0), (s * 0.3, 0.26, 0), (s * 0.34, 0.02, 0), (0, -0.04, 0)], [BL, BK, BK, BL]), ([(0, -0.02, 0), (s * 0.3, 0.0, 0), (s * 0.2, -0.24, 0), (0, -0.1, 0)], [BL, BL, BK, BL])):
            k = 1 if s < 0 else -1
            g.poly(q_[::k], 'solid', c[::k], None, False, [(0, 0, 1)] * 4)
            g.poly(q_[::-k], 'solid', c[::-k], None, False, [(0, 0, -1)] * 4)
    mesh('flutter', g)
    put('flutter', 0, 0, -700)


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
        pts = rock(g, (0, 0, 0), size, 30 + k, 3, (*LO[:3], ROCK), (*HI[:3], ROCK), 0.62, flat=-1.0, top=TOP, soft=0.85)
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
