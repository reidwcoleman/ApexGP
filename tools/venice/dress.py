# (run inside city.py) what the race brings and what the street hangs out
SPOTS = dict(crowd=[], boats=[], start=[], finish=[]); rr = random.Random(11)
wood = (255, 250, 240, 0); plyt = (255, 250, 245, 0); steel = (150, 154, 158)
def strip(s0, s1, l, r, z, mat, tint, step=.25, cell=.07, zunder=.06, uvk=1.):
    n = max(1, int(round((s1 - s0) / step))); ss = [s0 + (s1 - s0) * i / n for i in range(n + 1)]; ch, sx, sy = m.chart(s1 - s0, l + r, cell); rows = [(at(s, l), at(s, -r), z(s)) for s in ss]
    for i in range(n):
        (a, b, za), (c, d, zc) = rows[i], rows[i + 1]; u0, u1 = ss[i] - s0, ss[i + 1] - s0; g = [(*b, za), (*d, zc), (*c, zc), (*a, za)]
        m.quad(*g, mat, tint, [(l + r, u0), (l + r, u1), (0, u1), (0, u0)], [(ch, u0 * sx, (l + r) * sy), (ch, u1 * sx, (l + r) * sy), (ch, u1 * sx, 0), (ch, u0 * sx, 0)])
        if zunder: m.quad((*a, za - zunder), (*c, zc - zunder), (*d, zc - zunder), (*b, za - zunder), mat, tint); m.quad((*b, za - zunder), (*d, zc - zunder), (*d, zc), (*b, za), mat, tint); m.quad((*c, zc - zunder), (*a, za - zunder), (*a, za), (*c, zc), mat, tint)
    return rows
from scipy.interpolate import PchipInterpolator
def gz(s, d=0):
    if s < 57: return 11.4
    j = int(s * 2); wet = any(q.contains(Point(at(s, d))) for q in WATER); b = zb(s); return -1.6 if wet and b == 0 else b
RACE = lambda row, a=0., b=1.: (a, 1 - (row + 1) * .125 + .004, b, 1 - row * .125 - .004)
for s0, s1, l, r, k, pts in course.D:
    f = PchipInterpolator(*np.array(pts, float).T); z = lambda s: float(f(min(max(s, s0), s1))); mat, tint = ('planks', wood) if k == 1 else ('ply', plyt); hi = max(p[1] for p in pts); strip(s0, s1, l, r, z, mat, tint, .25, .06)
    n = max(1, int((s1 - s0) / 1.9)); tall = hi - gz((s0 + s1) / 2) > 2.9
    for e, side in ((l, 1), (-r, -1)):        # closed sides on the street, scaffold on the high ones
        q = max(2, int((s1 - s0) / .5)); ss = np.linspace(s0, s1, q + 1)
        for a, b in zip(ss, ss[1:]):
            za, zc, ga, gb = z(a), z(b), gz(a, e), gz(b, e)
            if za - ga > 3.1 or zc - gb > 3.1 or s0 < 48: continue
            p0, p1 = (at(a, e * .99), at(b, e * .99)) if side < 0 else (at(b, e * .99), at(a, e * .99)); (z0, g0), (z1, g1) = ((za, ga), (zc, gb)) if side < 0 else ((zc, gb), (za, ga)); m.quad((*p0, g0), (*p1, g1), (*p1, z1 - .05), (*p0, z0 - .05), 'ply', (225, 215, 205, 0))
    if s0 > 48 and pts[0][1] > .5 and z(s0) - gz(s0) < 3.1:      # the blunt end of a landing: ply, with a stripe to aim over
        p0, p1 = at(s0, l), at(s0, -r); g0 = gz(s0); m.quad((*p0, g0), (*p1, g0), (*p1, z(s0)), (*p0, z(s0)), 'ply', (225, 215, 205, 0)); m.quad((*at(s0 - .01, l), z(s0) - .22), (*at(s0 - .01, -r), z(s0) - .22), (*at(s0 - .01, -r), z(s0)), (*at(s0 - .01, l), z(s0)), 'cloth', (220, 30, 44, 0))
    if tall or s0 < 48 or hi > 6:
        for i in range(n + 1):
            s = s0 + (s1 - s0) * i / n; zz = z(s) - .07; P2 = [(*at(s, l - .06),), (*at(s, -r + .06),)]; gg = [gz(s, l), gz(s, -r)]
            for (x, y), g in zip(P2, gg): tube(m, (x, y, g), (x, y, zz), .027, 'iron', steel, 6)
            tube(m, (*P2[0], zz - .05), (*P2[1], zz - .05), .027, 'iron', steel, 6)
            if zz - gg[0] > 2.4: [tube(m, (*P2[0], h0), (*P2[1], h0), .024, 'iron', steel, 6) for h0 in np.arange(gg[0] + 2, zz - .6, 2)]; tube(m, (*P2[0], gg[0] + .2), (*P2[1], min(zz, gg[0] + 2.2)), .022, 'iron', steel, 5)
            if i < n and zz - gg[0] > .8:
                s2 = s0 + (s1 - s0) * (i + 1) / n
                for e in (l - .06, -r + .06): tube(m, (*at(s, e), max(gz(s, e), zz - 2.2)), (*at(s2, e), z(s2) - .1), .022, 'iron', steel, 5)
        for e, side in ((l, 1), (-r, -1)):    # a red edge to aim between, and on the roofs a net
            q = max(2, int((s1 - s0) / 1.)); ss = np.linspace(s0, s1, q + 1); [tube(m, (*at(a, e), z(a) + .02), (*at(b, e), z(b) + .02), .035, 'cloth', (200, 24, 40), 6) for a, b in zip(ss, ss[1:])]
    if len(pts) and (hi - z(s1)) < .02 and hi > .5 and k in (1, 3) and s1 not in (438,):   # the lip, painted
        w = .12; m.quad((*at(s1 - w, -r), z(s1 - w) + .006), (*at(s1, -r), z(s1) + .006), (*at(s1, l), z(s1) + .006), (*at(s1 - w, l), z(s1 - w) + .006), 'cloth', (220, 30, 44, 0))
# berms: curved ply against the outer wall
for s0, s1, h, side in course.BERMS:
    n = int((s1 - s0) / .4); G = []; nk = 9
    for i in range(n + 1):
        s = s0 + (s1 - s0) * i / n; j = int(s * 2); wall = min(6., SIDE[j][0] if side > 0 else SIDE[j][1]); w = float(np.interp(s * 2, np.arange(len(C['bw'])), C['bw'])); b = abs(C['bank'][min(len(S) - 1, int(s / course.DS))]); row = []
        for q in range(nk + 1):
            d = .15 + (max(.6, w - .3)) * 1.05 * q / nk; u = max(0, (d - .15) / max(.6, w - .3)); row.append((*at(s, side * min(d, w - .02)), b * u ** 1.8 + (.012 if b > .02 else -.03)))
        row.append((*at(s, side * max(d, min(wall - .02, d + 1.6))), row[-1][2])); G.append(row)      # (and a flat shelf from its top to the wall)
    ch, sx, sy = m.chart(s1 - s0, 4, .08)
    for i in range(n):
        for q in range(nk + 1):
            a, b, c, d = G[i][q], G[i + 1][q], G[i + 1][q + 1], G[i][q + 1]; g = [a, b, c, d]; uv = [(i * .4, q * .3), (i * .4 + .4, q * .3), (i * .4 + .4, q * .3 + .3), (i * .4, q * .3 + .3)]; lm = [(ch, x * sx, y / (nk + 1) * 4 * sy) for x, y in ((i * .4, q), (i * .4 + .4, q), (i * .4 + .4, q + 1), (i * .4, q + 1))]
            if side < 0: g, uv, lm = g[::-1], uv[::-1], lm[::-1]
            m.quad(*g, 'ply', plyt, uv, lm)
    for i in range(0, n - 3, 4):      # arrows on the wall round the outside of the bend
        a, b = G[i][nk], G[i + 4][nk]; L = math.dist(a[:2], b[:2])
        if L < .3 or min(a[2], b[2]) < .25: continue
        t = 1.25; g = [(a[0], a[1], a[2] - .1), (b[0], b[1], b[2] - .1), (b[0], b[1], b[2] + .62), (a[0], a[1], a[2] + .62)]; uvb = (.02, .004, .24, .121) if side < 0 else (.24, .004, .02, .121); q = [(uvb[0] + .5, uvb[1]), (uvb[2] + .5, uvb[1]), (uvb[2] + .5, uvb[3]), (uvb[0] + .5, uvb[3])]
        c = at(s0 + (i + 2) * (s1 - s0) / n, 0); k = .1; g = [(x + (c[0] - x) * k * .5, y + (c[1] - y) * k * .5, zz) for x, y, zz in g]
        if side < 0: m.quad(*g, 'sign', (255, 255, 255, 3 / 255), q); m.quad(*g[::-1], 'ply', plyt)
        else: m.quad(g[1], g[0], g[3], g[2], 'sign', (255, 255, 255, 3 / 255), [(1.52 - .5 - x[0] + .24 - .02 + .24, x[1]) if 0 else x for x in (q[0], q[1], q[2], q[3])]); m.quad(g[0], g[1], g[2], g[3], 'ply', plyt)
# race fences
bi = 0
from shapely.ops import linemerge
runs = linemerge([LineString([(round(q[0], 2), round(q[1], 2)), (round(q[2], 2), round(q[3], 2))]) for q in W if q[5] == 1 and math.dist(q[:2], q[2:4]) > .02]); blocked = unary_union([built, water])
for run in getattr(runs, 'geoms', [runs]):
    if run.length < .3: continue
    n = max(1, round(run.length / 3.3)); pts = [run.interpolate(i / n, normalized=True).coords[0] for i in range(n + 1)]
    for u, v in zip(pts, pts[1:]):
        L = math.dist(u, v); s = LINE.project(Point((u[0] + v[0]) / 2, (u[1] + v[1]) / 2)); i = int(s * 2); f = Frame(u, v)
        if L < .2: continue
        if np.dot(f.n, P[i] - np.array(u)) < 0: u, v = v, u; f = Frame(u, v)
        row, half = ((0, 0), (0, 1), (1, 0), (2, 0), (3, 0), (0, 0), (0, 1), (1, 1), (2, 1), (3, 1))[bi % 10]; bi += 1; w = .5; o = .5 * half + max(0, (.5 - L / 5.2) / 2); r0 = RACE(row, o, .5 * half + .5 - max(0, (.5 - L / 5.2) / 2)); q0, q1 = 0, L
        if L < 2.3: fquad(m, f, q0 + .02, q1 - .02, .14, 1.02, 0, 'cloth', (190, 30, 44, 0))
        else: fquad(m, f, q0 + .02, q1 - .02, .14, 1.02, 0, 'sign', (255, 255, 255, 3 / 255), [(r0[0], r0[1]), (r0[2], r0[1]), (r0[2], r0[3]), (r0[0], r0[3])]); m.quad(f.P(q1 - .02, .14, -.01), f.P(q0 + .02, .14, -.01), f.P(q0 + .02, 1.02, -.01), f.P(q1 - .02, 1.02, -.01), 'cloth', (190, 30, 44, 0))
        tube(m, f.P(q0, 1.06), f.P(q1, 1.06), .021, 'iron', steel, 6); tube(m, f.P(q0 + .01, .0), f.P(q0 + .01, 1.06), .021, 'iron', steel, 6); tube(m, f.P(q0 + .2, .02, -.3), f.P(q0 + .2, .02, .3), .016, 'iron', steel, 5)
        for rowk, (off, pr) in enumerate(((-.5, .85), (-1.15, .45), (-1.8, .2))):
            for k in range(max(1, int(L / .62))):
                q = f.P((k + .5 + rr.uniform(-.2, .2)) * L / max(1, int(L / .62)), 0, off + rr.uniform(-.1, .1))
                if rr.random() < .6 * pr * (1 if s > 960 or 270 < s < 312 or 500 < s < 560 or 630 < s < 660 or s < 100 else .7) and blocked.distance(Point(q[:2])) > .22 and LOW.distance(Point(q[:2])) > 1.7: SPOTS['crowd'].append([round(q[0], 2), round(q[1], 2), 0, round(math.atan2(f.n[1], f.n[0]), 2), round(s, 1)])
# ropes of washing, lamps, street names, old arches from house to house
ALLEY = [s for s in np.arange(105, 960, 1.) if SIDE[int(s * 2)].sum() < 5 and not any(a - 2 < s < b + 2 for a, b, _ in TUN) and not 400 < s < 480 and not 738 < s < 766]
for s in rr.sample(ALLEY, 26):
    z = rr.uniform(5.4, 8.2); a, b = at(s, SIDE[int(s * 2)][0] - .05), at(s + rr.uniform(-1, 1), -SIDE[int(s * 2)][1] + .05); f = Frame(a, b); n = 8; sag = lambda t: z - .22 * (1 - (2 * t - 1) ** 2); [tube(m, f.P(f.L * i / n, sag(i / n)), f.P(f.L * (i + 1) / n, sag((i + 1) / n)), .006, 'iron', (200, 200, 196), 4) for i in range(n)]; x = .25
    while x < f.L - .5:
        w = rr.choice([.32, .45, .7, .95]); h = rr.uniform(.45, 1.1); c = rr.choice([(240, 240, 236), (232, 228, 220), (150, 180, 214), (214, 92, 84), (62, 84, 120), (236, 206, 120), (120, 150, 120)]); w = min(w, f.L - .1 - x); y = sag((x + w / 2) / f.L); k = 4; bl = rr.uniform(-.06, .1)
        for i in range(k):
            u0, u1 = x + w * i / k, x + w * (i + 1) / k; w0, w1 = math.sin(i * 1.9) * .035, math.sin((i + 1) * 1.9) * .035; g = [f.P(u0, y - h, w0 + bl), f.P(u1, y - h, w1 + bl), f.P(u1, y, w1 * .2), f.P(u0, y, w0 * .2)]; m.quad(*g, 'cloth', (*c, 0)); m.quad(g[1], g[0], g[3], g[2], 'cloth', (*c, 0))
        x += w + rr.uniform(.06, .3)
used = []
def nearest(s, pred, reach=9):
    q = Point(at(s)); best = None
    for f, det, H, dn in FR:
        if det < 2 or f.L < 2.2: continue
        c = Point(f.P(f.L / 2, 0)[:2]); u = (q.x - f.a[0]) * f.t[0] + (q.y - f.a[1]) * f.t[1]; w = (q.x - f.a[0]) * f.n[0] + (q.y - f.a[1]) * f.n[1]
        if .6 < u < f.L - .6 and .5 < w < reach and pred(f, u, w) and (best is None or w < best[2]): best = (f, u, w)
    return best
for s in np.arange(96, 965, 15.5):
    b = nearest(s, lambda f, u, w: True)
    if b and not any(x - 1 < s < y + 1 for x, y, _ in TUN): fa.lamp(m, b[0], b[1], 3.9)
sg = [(84, 'CAMPO S. APONAL'), (100, 'RUGA DEL RAVANO'), (212, 'RUGA VECHIA S. ZUANE'), (238, 'PER RIALTO'), (308, 'RUGA DEI ORESI'), (390, 'RIALTO'), (482, 'SALIZADA PIO X'), (528, 'CAMPO S. BORTOLOMIO'), (556, 'CALLE DEI STAGNERI'), (600, 'PER S. MARCO'), (646, 'CAMPO DELA FAVA'), (660, 'CALLE DRIO LA FAVA'), (711, 'SOTOPORTEGO LICINI'), (775, 'PISSINA S. ZULIAN'), (822, 'CAMPIELO S. ZULIAN'), (862, 'MARZARIA S. ZULIAN'), (888, 'MARZARIA DEL OROLOGIO'), (946, 'SAN MARCO')]
for s, n in sg:
    b = nearest(s, lambda f, u, w: True) or nearest(s + 4, lambda f, u, w: True)
    if b: fa.sign(m, b[0], b[1], 3.25, 1.5, .17 * 1.0, A['streets'][n][0], A['streets'][n][1], .008)
for s in (572.5, 604, 691, 860, 926):
    w = SIDE[int(s * 2)]; a, b = at(s, w[0] + .1), at(s, -w[1] - .1); f = Frame(a, b, 4.6); fa.arch(m, f, 0, f.L, 0, .9, .28, 'brick', (255, 240, 228, .4), .56, 6); g = Frame(b, a, 4.6); fa.arch(m, g, 0, f.L, 0, .9, .28, 'brick', (255, 240, 228, .4), .0, 6); [fquad(m, q, 0, q.L, .9, 1.35, .28, 'brick', (255, 240, 228, .4)) for q in (f, g)]; m.quad(f.P(0, 1.35, .3), f.P(f.L, 1.35, .3), f.P(f.L, 1.35, -.3), f.P(0, 1.35, -.3), 'istrian', (210, 205, 195, 0))
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sights.py')).read())
