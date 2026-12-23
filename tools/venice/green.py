# (run inside city.py, last) everything that grows. Cards come from blender/venice/plants.py; fa.card puts one up
gr = random.Random(23); BANK = blocked if 'blocked' in globals() else unary_union([built, water]); NG = [0] * 6
wob = lambda x, k: .5 + .28 * math.sin(x * 1.31 + k) + .22 * math.sin(x * 2.9 + k * 2.3) + .14 * math.sin(x * 6.1 + k * 4.1)
def tone(r, warm=0): g = r.uniform(.72, 1.12); return (int(225 * g * (1 + warm)), int(232 * g), int(205 * g))
def inhole(f, u, v, pad): return any(a - pad < u < b + pad and c - pad < v < d + pad for a, b, c, d in getattr(f, 'holes', []))
def climb(f, u0, u1, top, reach, r, kind='ivy', low=0., thick=1., big=1.):
    """a creeper that comes over the top and down the wall in fingers, going round whatever has glass in it"""
    k = r.uniform(0, 9); st = .38 * big; n = max(1, int((u1 - u0) / st)); warm = r.uniform(-.06, .10); m.detail = 0
    for i in range(n + 1):
        u = u0 + (u1 - u0) * i / n; edge = min(1, min(u - u0, u1 - u) / 1.1 + .35); L = reach * wob(u, k) * edge; bot = max(low, top - L); y = top
        while y > bot:
            uu, vv = u + r.uniform(-.13, .13), y + r.uniform(-.13, .13); age = (y - bot) / max(L, .1)
            if not inhole(f, uu, vv, .10) and r.random() < .55 + age * .6:
                z = big * r.uniform(.72, .98) * (.72 + .28 * min(1, age * 2)); fa.card(m, f, uu, vv, r.uniform(.03, .10) + .10 * thick * min(1, age * 1.5) * r.random(), z, kind, tone(r, warm), r.uniform(-3.1, 3.1), r.uniform(-.28, .28), r.uniform(-.1, .38)); NG[0] += 1
            y -= st
        if r.random() < .62 and L > .7 and not inhole(f, u, bot - .25, .0): fa.card(m, f, u, bot - .16, r.uniform(.05, .14), big * r.uniform(.85, 1.2), 'strand' if kind == 'ivy' else kind, tone(r, warm), 0, r.uniform(-.2, .2), r.uniform(-.04, .1)); NG[0] += 1
    if thick > .5:       # the thick of it, along the top
        for i in range(int((u1 - u0) / (.42 * big)) + 1): fa.card(m, f, min(u1, u0 + i * .42 * big + r.uniform(-.1, .1)), top + r.uniform(-.12, .16), r.uniform(.14, .34), big * r.uniform(.8, 1.15), kind, tone(r, warm), r.uniform(-3, 3), r.uniform(-.4, .4), r.uniform(.0, .8)); NG[0] += 1
def pot(x, y, r, big=1.):
    h = r.uniform(.24, .36) * big; w = h * .52; lathe(m, (x, y, 0), [(w * .7, 0), (w * .95, h * .85), (w * 1.12, h * .87), (w * 1.12, h), (w * .8, h * .98)], 'roof', (r.randint(196, 236), r.randint(140, 170), r.randint(110, 130), 0), 9); k = r.choice(['bush', 'bush', 'bougain', 'geranium', 'bush']); z = r.uniform(.45, .7) * big
    for i in range(3 if k == 'geranium' else 5): a = i / 5 * 6.283 + r.random(); fa.stand(m, (x + math.cos(a) * .05, y + math.sin(a) * .05, h + z * (.40 if k != 'geranium' else .30) + r.uniform(0, z * .35)), a, z * r.uniform(.85, 1.15), k, tone(r)); NG[2] += 1
def tree(x, y, r, z0=0., sc=1.):
    h = r.uniform(2.9, 4.1) * sc; R_ = r.uniform(1.5, 2.2) * sc; p = [(x, y, z0)]; bark = (150, 128, 104)
    for i in range(1, 5): p.append((x + r.uniform(-.09, .09) * i, y + r.uniform(-.09, .09) * i, z0 + h * i / 4))
    [tube(m, a, b, (.13 - .018 * i) * sc, 'gate', bark, 8, (.13 - .018 * (i + 1)) * sc) for i, (a, b) in enumerate(zip(p, p[1:]))]; c = (p[-1][0], p[-1][1], z0 + h + R_ * .45)
    for i in range(7): a = i * .9 + r.random(); b = r.uniform(.2, .8); tube(m, p[3 if i % 2 else 4], (c[0] + math.cos(a) * R_ * .7, c[1] + math.sin(a) * R_ * .7, c[2] + (b - .5) * R_), .045 * sc, 'gate', bark, 5, .012)
    for i in range(int(120 * sc)):
        a, e = r.uniform(0, 6.283), math.asin(r.uniform(-.55, 1)); q = R_ * r.uniform(.55, 1.0) * (1 + .16 * math.sin(a * 3 + e * 4)); d = (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e) * .82); fa.stand(m, tuple(c[j] + d[j] * q for j in range(3)), a + math.pi / 2 + r.uniform(-.7, .7), r.uniform(.75, 1.15) * sc, 'bush', tone(r, r.uniform(-.1, .1)), d, e * .8 + r.uniform(-.4, .4)); NG[3] += 1
def altana(x, y, z, ang, r, w=3.2, d=2.5):
    """the wooden deck Venetians build on their roofs, and the garden they keep up there"""
    ca, sa = math.cos(ang), math.sin(ang); at2 = lambda a, b, c=0: (x + ca * a - sa * b, y + sa * a + ca * b, z + c); W_ = (178, 146, 116, 0); f = Frame(at2(-w / 2, -d / 2)[:2], at2(w / 2, -d / 2)[:2], z); m.detail = 0; box(m, f, 0, w, -.12, 0, -d, 0, 'gate', W_, 'FKLRTB')
    for a in (-w / 2, 0, w / 2):
        for b in (-d / 2, d / 2): tube(m, at2(a, b, -2.4), at2(a, b, 2.25), .05, 'gate', W_, 4)
    cor = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    for (a, b), (c, e) in zip(cor, cor[1:] + cor[:1]):
        for h in (.5, .95, 2.22): tube(m, at2(a, b, h), at2(c, e, h), .035, 'gate', W_, 4)
        n = max(1, round(math.hypot(c - a, e - b) / 1.3)); [(tube(m, at2(a + (c - a) * i / n, b + (e - b) * i / n, .05), at2(a + (c - a) * (i + 1) / n, b + (e - b) * (i + 1) / n, .93), .025, 'gate', W_, 4), tube(m, at2(a + (c - a) * i / n, b + (e - b) * i / n, .93), at2(a + (c - a) * (i + 1) / n, b + (e - b) * (i + 1) / n, .05), .025, 'gate', W_, 4)) for i in range(n)]
        for i in range(int(math.hypot(c - a, e - b) / .55)):
            t = (i + r.random()) / max(1, int(math.hypot(c - a, e - b) / .55)); q = at2(a + (c - a) * t, b + (e - b) * t, r.uniform(.35, .8)); fa.stand(m, q, ang + (0 if abs(e - b) < .1 else math.pi / 2) + r.uniform(-.4, .4), r.uniform(.6, .95), r.choice(['bush', 'geranium', 'bougain', 'bush', 'strand']), tone(r)); NG[4] += 1
    if r.random() < .6:
        for i in range(26): fa.stand(m, at2(r.uniform(-w / 2, w / 2), r.uniform(-d / 2, d / 2), 2.25 + r.uniform(-.05, .2)), r.uniform(0, 6.28), r.uniform(.7, 1.0), r.choice(['bush', 'wisteria', 'ivy']), tone(r), (0, 0, 1), r.uniform(.6, 1.3)); NG[4] += 1
# ---- walls
for f, det, H, dn in FR:
    L = f.L
    if L < 1.1 or dn > 45: continue
    s = LINE.project(Point(f.P(L / 2, 0)[:2])); holes = getattr(f, 'holes', []); shopy = any(h[2] == 0 and h[3] < 3 and h[1] - h[0] > 1.35 for h in holes); g = 3.5 if shopy else 0.; bare = len(holes) < 2; r = gr; near2 = dn < 7; p = (.92 if bare else .74) if near2 and not shopy else .80 if bare else .55
    if r.random() < p and H > 4:
        q = r.random(); eye = near2 and not shopy; top = H - .35 if q < (.30 if eye else .45) else min(H - .4, r.uniform(3.4, 5.4) if eye else r.uniform(4.4, 7.4)); a = r.uniform(0, L * .3) if L > 3 else 0; b = L - (r.uniform(0, L * .3) if L > 3 else 0); climb(f, a + .1, b - .1, top, (r.uniform(H * .8, H * 1.7) if eye else r.uniform(2.2, 6.5)) if q < (.30 if eye else .45) else r.uniform(4.6, 9.) if eye else r.uniform(1.4, 4.2), r, 'creeper' if r.random() < .16 else 'ivy', max(g, .25 if r.random() < (.85 if eye else .4) else 1.2), 1. if near2 else .52, 1. if dn < 7 else 1.45 if dn < 18 else 2.1)
        if eye and L > 2.4 and r.random() < .55:      # and a bush of it climbing up from the ground to meet it
            c = r.uniform(.6, L - .6); hh = r.uniform(1.5, 2.9); wd = r.uniform(.5, 1.1)
            for i in range(int(hh * wd * 13)):
                v = r.random() ** 1.25 * hh; u = c + r.gauss(0, .42) * wd * (1 - .6 * v / hh)
                if .15 < u < L - .15 and not inhole(f, u, v, .12): fa.card(m, f, u, v + .12, r.uniform(.03, .12), r.uniform(.6, .92), 'ivy', tone(r), r.uniform(-3, 3), r.uniform(-.3, .3), r.uniform(-.1, .3)); NG[0] += 1
    elif near2 and r.random() < .30 and L > 2.2:       # wisteria or bougainvillea trained along above the doors
        k = r.choice(['wisteria', 'wisteria', 'bougain']); y = (3.75 if shopy else r.uniform(2.9, 3.9)); a, b = .2, L - .2
        for i in range(int((b - a) / .34)): u = a + i * .34 + r.uniform(-.1, .1); fa.card(m, f, u, y + r.uniform(-.22, .3) * wob(u, 2), r.uniform(.06, .30), r.uniform(.8, 1.15), k if r.random() < .8 else 'bush', tone(r), 0 if k == 'wisteria' else r.uniform(-3, 3), r.uniform(-.3, .3), r.uniform(-.1, .4)); NG[1] += 1
        u = a + .1 if r.random() < .5 else b - .1; tube(m, f.P(u, 0, .05), f.P(u + r.uniform(-.1, .1), y, .07), .028, 'gate', (150, 126, 104), 6)
    if near2 and det > 1:
        m.detail = 1
        for i in range(int(L / .5)):      # what comes up between wall and paving
            u = r.uniform(.05, L - .05)
            if r.random() < .55 and not any(h[2] == 0 and h[0] - .15 < u < h[1] + .15 for h in holes): z = r.uniform(.14, .38); fa.card(m, f, u, z * .47, .055, z, 'weeds', tone(r, .08), 0, r.uniform(-.3, .3), .12); NG[5] += 1
        m.detail = 0
        for h in holes:
            if h[2] == 0 and h[1] - h[0] < 1.4 and dn > 1.35 and r.random() < .55:
                for u in (h[0] - .36, h[1] + .36):
                    if .2 < u < L - .2 and r.random() < .75: q = f.P(u, 0, .20); LOW.distance(Point(q[:2])) > 1.28 and pot(q[0], q[1], r)
log('green walls', m.k)
# ---- green roofs over the alleys, on wires from house to house
for s in gr.sample(ALLEY, 34):
    w = SIDE[int(s * 2)]; z = gr.uniform(4.3, 6.3); k = gr.choice(['ivy', 'ivy', 'wisteria', 'bougain'])
    for j in range(gr.choice([1, 2, 3])):
        a, b = at(s + j * .7, w[0] - .05), at(s + j * .7 + gr.uniform(-.5, .5), -w[1] + .05); f = Frame(a, b); n = 8; sag = lambda t: z - .28 * (1 - (2 * t - 1) ** 2); [tube(m, f.P(f.L * i / n, sag(i / n)), f.P(f.L * (i + 1) / n, sag((i + 1) / n)), .008, 'gate', (120, 100, 80), 4) for i in range(n)]; an = math.atan2(f.t[1], f.t[0])
        for i in range(int(f.L / .23)):
            u = gr.uniform(0, f.L); y = sag(u / f.L); fa.stand(m, f.P(u, y + gr.uniform(-.12, .12), gr.uniform(-.2, .2)), an + gr.uniform(-.5, .5), gr.uniform(.6, .95), k if gr.random() < .75 else 'bush', tone(gr), None, gr.uniform(-.5, .5) if k != 'wisteria' else 0); NG[1] += 1
            if gr.random() < .4: fa.stand(m, f.P(u, y - .42, 0), an + gr.uniform(-.4, .4), gr.uniform(.7, 1.1), 'strand', tone(gr)); NG[1] += 1
# ---- trees: a few in every square, and more behind the houses, where the gardens are
crowdp = shapely.geometry.MultiPoint([(c[0], c[1]) for c in SPOTS['crowd']]) if SPOTS['crowd'] else Point(9e9, 9e9); bt = shapely.STRtree(polys(built)); wt_ = shapely.STRtree(polys(water)); dst = lambda t, q: float(t.query_nearest(q, return_distance=True)[1][0]); fences = unary_union([LineString([q[:2], q[2:4]]) for q in W if q[5] == 1 and math.dist(q[:2], q[2:4]) > .02]); T_ = []
for _ in range(3500):
    s = gr.uniform(60, 960); q = Point(at(s, gr.uniform(-20, 20)))
    if LOW.distance(q) < 3.1 or dst(bt, q) < 1.15 or dst(wt_, q) < 1. or crowdp.distance(q) < .9 or fences.distance(q) < .5 or any(q.distance(t) < 4.6 for t in T_) or any(abs(s - x) < 14 for x in (430,)): continue
    T_.append(q); tree(q.x, q.y, gr, 0., gr.uniform(.85, 1.25) if dst(bt, q) > 2 else .8)
    if len(T_) >= 34: break
log('trees', m.k)
for x, y, z, a in ALT: altana(x, y, z, a, gr)
# ---- the towers and domes that stand over the roofs (near enough where they are)
def campanile(x, y, h, w, col, cap='cone'):
    c = [(x - w / 2, y - w / 2), (x + w / 2, y - w / 2), (x + w / 2, y + w / 2), (x - w / 2, y + w / 2)]
    for a, b in zip(c, c[1:] + c[:1]):
        f = Frame(a, b); [box(m, f, w * i / 4 + .02, w * (i + 1) / 4 - .02, 0, h * .70, -.1, .12, 'brick', (*col, .1), 'FLR') for i in (0, 1, 2, 3)]; box(m, f, -.3, w + .3, h * .70, h * .72, 0, .35, 'istrian', ST); hl = [(w * (.10 + .30 * i), w * (.30 + .30 * i), h * .735, h * .82) for i in range(3)]; fa.panel(m, f, 0, w, h * .72, h * .85, hl, 'istrian', ST, .5); [fa.arch(m, f, u0, u1, v1 - (u1 - u0) / 2, v1, 0, 'istrian', ST, .4, 4) for u0, u1, v0, v1 in hl]; [fquad(m, f, u0, u1, v0, v1, -1., 'dark', (30, 28, 26, 0)) for u0, u1, v0, v1 in hl]; box(m, f, -.35, w + .35, h * .85, h * .87, 0, .4, 'istrian', ST)
    if cap == 'cone': lathe(m, (x, y, h * .87), [(w * .72, 0), (.05, h * .26), (0, h * .27)], 'copper', (150, 190, 170, 0), 4, math.pi / 4)
    else: lathe(m, (x, y, h * .87), [(w * .5, 0), (w * .5, h * .06), (w * .52, h * .07), (w * .46, h * .11), (w * .28, h * .16), (.12, h * .19), (.1, h * .25), (0, h * .26)], 'copper', (170, 180, 176, 0), 14)
def dome(x, y, z, R_, col=(176, 186, 190, 0)):
    lathe(m, (x, y, 0), [(R_ * 1.02, 0), (R_ * 1.02, z), (R_ * 1.12, z + .3), (R_ * 1.0, z + .7)], 'istrian', ST, 20); lathe(m, (x, y, z), [(R_ * math.cos(t), .7 + R_ * 1.12 * math.sin(t)) for t in np.linspace(0, 1.45, 9)] + [(R_ * .16, .7 + R_ * 1.2), (R_ * .16, .7 + R_ * 1.45), (0, .7 + R_ * 1.75)], 'copper', col, 24)
    for i in range(20): a = i / 20 * 6.283; q = (x + math.cos(a) * (R_ * 1.06), y + math.sin(a) * (R_ * 1.06)); tube(m, (*q, z * .55), (*q, z), .28, 'istrian', ST, 6)
for q in ((95, 28, 47, 5.2, (236, 196, 170), 'onion'), (190, 330, 48, 6., (240, 220, 200), 'onion'), (-560, -95, 68, 9., (226, 176, 150), 'onion'), (-300, 210, 42, 6., (232, 190, 160), 'cone'), (-330, -480, 58, 6.5, (230, 180, 150), 'cone'), (470, -60, 40, 6., (240, 226, 210), 'onion'), (560, 180, 44, 6., (228, 180, 150), 'cone'), (-150, -330, 44, 5.5, (234, 190, 160), 'cone'), (640, -250, 46, 6.5, (236, 200, 176), 'cone')): campanile(*q)
for q in ((-95, -900, 27, 13), (-70, -935, 24, 7), (430, 250, 30, 9), (-20, -210, 20, 5.5), (400, -110, 18, 5)): dome(*q)
log('green: walls %d, trained %d, pots %d, tree %d, terraces %d, weeds %d; trees %d terraces %d' % (*NG, len(T_), len(ALT)))
