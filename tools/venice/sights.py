# (run inside city.py) the places everybody knows, and what floats, stands and hangs about them
ST = (226, 221, 208, 0); LEAD = (112, 120, 124, 0); GOLDT = (236, 180, 70); PINK = (232, 190, 170, 0)
def merlon(f, u, z, w, h): box(m, f, u - w / 2, u + w / 2, z, z + h * .6, -.25, .05, 'istrian', ST, 'FKLRT'); m.add([f.P(u - w / 2, z + h * .6, -.1), f.P(u + w / 2, z + h * .6, -.1), f.P(u, z + h, -.1)], f.N(), [(0, 0), (1, 0), (.5, 1)], 'istrian', ST, [(0, 1, 2)])
def column(p, r, h, tint=ST, k=8): lathe(m, p, [(r * 1.5, 0), (r * 1.4, .12), (r, .22), (r * .88, h - .3), (r * 1.3, h - .12), (r * 1.55, h)], 'istrian', tint, k)
def arcade(a, b, H, kind):
    """the long arched fronts round the Piazza"""
    f = Frame(a, b); L = f.L; bw = 3.55 if kind != 'duke' else 4.1; n = max(1, round(L / bw)); bw = L / n; g = 5.4 if kind != 'duke' else 5.2; cell = .22; tint = ST; holes = []
    for i in range(n): c = (i + .5) * bw; ow = bw - (.95 if kind != 'duke' else .75); holes.append((c - ow / 2, c + ow / 2, 0, g - .55)); 
    fl = [(g + .45, (H - g - .6) / 2 - .35), (g + .45 + (H - g - .6) / 2, (H - g - .6) / 2 - .5)] if kind != 'duke' else [(g + .3, 4.6)]; k = 2
    for z0, h in fl:
        for i in range(n * k): c = (i + .5) * bw / k; w = bw / k - (.62 if kind != 'duke' else .28); holes.append((c - w / 2, c + w / 2, z0 + (.35 if kind != 'duke' else 0), z0 + h - .35))
    if kind == 'duke':
        for i in range(n // 3): c = (i + .5) * bw * 3; holes.append((c - 1.3, c + 1.3, 13.2, 18.4))
        panel_top = g + 5.2; fa.panel(m, f, 0, L, 0, panel_top, holes, 'istrian', tint, cell); fa.panel(m, f, 0, L, panel_top, H, holes, 'worn', (255, 255, 255, 0), cell)
    else: fa.panel(m, f, 0, L, 0, H, holes, 'istrian', tint, cell)
    if kind != 'duke':        # the walk behind the arches: its floor, its vault, and the shops' long wall
        fquad(m, f, 0, L, 0, g, -3.02, 'plaster', (214, 200, 176, .1)); m.quad(f.P(0, .01, 0), f.P(L, .01, 0), f.P(L, .01, -3.02), f.P(0, .01, -3.02), 'masegni', (255, 255, 255, .3), [(0, 0), (L, 0), (L, 3), (0, 3)], None, (0, 0, 1)); m.quad(f.P(0, g - .3, -3.02), f.P(L, g - .3, -3.02), f.P(L, g - .3, 0), f.P(0, g - .3, 0), 'plaster', (214, 200, 176, .1), None, None, (0, 0, -1))
    m.detail = 0
    for u0, u1, v0, v1 in holes:
        w = u1 - u0; ground = v0 == 0; rise = w / 2 if kind != 'duke' else w * .62; fa.arch(m, f, u0, u1, v1 - rise, v1, 0, 'istrian', ST, .4, 4 if ground else 2, 1 if kind == 'duke' else 0, (.12, .06, ST) if ground else None); d = 1.2 if ground else .4
        for x, s in ((u0, 1), (u1, -1)): q = [f.P(x, v0, 0), f.P(x, v0, -d), f.P(x, v1 - rise, -d), f.P(x, v1 - rise, 0)]; m.quad(*(q if s > 0 else q[::-1]), 'istrian', ST, None, None, (f.t[0] * s, f.t[1] * s, 0))
        if ground:
            fquad(m, f, u0, u1, v0, v1, -d - 1.8, 'dark', (60, 50, 42, 0))
            if kind != 'duke' and rr.random() < .8: lay, uv = rr.choice(A['shops']); fquad(m, f, u0 + .2, u1 - .2, .5, 2.9, -d - 1.7, 'shop', (255, 255, 255, lay / 255), [(uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3])])
            if kind == 'duke': column(f.P(u0 - .37, 0, .02), .42, 3.1)
        elif kind == 'duke' and v0 < 12: fquad(m, f, u0, u1, v0, v1, -1.6, 'dark', (52, 40, 34, 0)); column(f.P(u0, v0, -.1), .13, 2.7, ST, 4); box(m, f, u0, u1, v0, v0 + .9, -.2, -.05, 'istrian', ST, 'FT')
        else: fa.glass(m, f, u0, u1, v0, v1, -d, (90, 80, 70), rr.random(), False); (box(m, f, (u0 + u1) / 2 - .05, (u0 + u1) / 2 + .05, v0, v1, -d, -d + .05, 'paint', (90, 80, 70, 0), 'F'))
    if kind != 'duke':
        for i in range(n * 2 + 1):
            u = min(L, max(0, i * bw / 2))
            for z0, h in fl: box(m, f, u - .11, u + .11, z0, z0 + h, 0, .14, 'istrian', ST, 'FLR')
    for z in ([g - .1, g + .1] if kind == 'duke' else [g, fl[1][0] - .25]) + [H - .5]: box(m, f, 0, L, z, z + .22, 0, .28, 'istrian', ST, 'FTB')
    box(m, f, 0, L, H - .28, H, 0, .4, 'istrian', ST, 'FTB')
    if kind in ('old', 'duke'):
        for i in range(int(L / 1.5)): merlon(f, (i + .5) * 1.5, H, .75, 1.5)
def fronts(hid, H, kind, far=9e9):
    for g in next(h for h in houses if h['id'] == hid)['cut']:
        a = list(g.simplify(1.2).exterior.coords)
        for u, v in zip(a, a[1:]):
            if math.dist(u, v) > 8 and LineString([u, v]).distance(Point(256, -420)) < far:
                f = Frame(u, v); mid = Point(f.P(f.L / 2, 0, 2.5)[:2]); (fa.front(m, u, v, H, dict(fa.style(rr, H, True, False), shutters=True), rr, 2, .08, A) if LINE.distance(mid) < 6 and LINE.project(mid) < 968 else arcade(u, v, H, kind) if not built.contains(mid) else m.quad((*u, 0), (*v, 0), (*v, H), (*u, H), 'plaster', (214, 190, 160, .4)))
            else: m.quad((*u, 0), (*v, 0), (*v, H), (*u, H), 'istrian', ST)
        roof(g, H + .2, rr, 0)
fronts(410344923, 17.2, 'old'); fronts(138803888, 18.5, 'new'); fronts(206333242, 17, 'new'); fronts(138803915, 23.5, 'duke', 260)
# ---- the bell tower
ca = math.radians(18.4); cx, cy = 245.6, -438.6; sq = lambda h: [(cx + (x * math.cos(ca) - y * math.sin(ca)) * h, cy + (x * math.sin(ca) + y * math.cos(ca)) * h) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
def sides(h): q = sq(h); return [Frame(q[i], q[(i + 1) % 4]) for i in range(4)]
for f in sides(6.1):
    fa.panel(m, f, 0, f.L, 0, 51, [], 'brick', (240, 205, 190, .15), .3); [box(m, f, u - .55, u + .55, 1.6, 49.5, 0, .3, 'brick', (240, 205, 190, .1), 'FLRT') for u in (.6, 3.35, 6.1, 8.85, 11.6)]; box(m, f, -.35, f.L + .35, 49.3, 51, 0, .45, 'istrian', ST); box(m, f, -.3, f.L + .3, 0, 1.6, 0, .5, 'istrian', ST)
    for z in (12, 22, 32, 41): fquad(m, f, 5.95, 6.25, z, z + 1.4, .02, 'dark', (20, 18, 16, 0))
    hl = [(1.5 + i * 2.45, 3.35 + i * 2.45, 52.6, 58.6) for i in range(4)]; fa.panel(m, f, 0, f.L, 51, 60.5, hl, 'istrian', ST, .3)
    for a in hl: fa.arch(m, f, a[0], a[1], a[3] - .93, a[3], 0, 'istrian', ST, .6, 5); fa.reveal(m, f, *a, .6, 'istrian', ST); fquad(m, f, *a, -2.5, 'dark', (70, 60, 52, 0)); box(m, f, a[0], a[1], 52.6, 53.5, -.3, -.1, 'istrian', ST, 'FT')
    box(m, f, -.5, f.L + .5, 60.5, 61.6, 0, .6, 'istrian', ST)
for f in sides(5.2): fa.panel(m, f, 0, f.L, 61, 69.5, [], 'brick', (240, 205, 190, .1), .3); box(m, f, 2.4, 8, 62.6, 67.6, 0, .15, 'istrian', ST); box(m, f, 3.4, 7, 63.6, 65.8, .15, .45, 'gold', GOLDT, 'FLRTB'); box(m, f, -.3, f.L + .3, 69.3, 70, 0, .5, 'istrian', ST)
q = sq(5.0); [m.quad((*q[i], 70), (*q[(i + 1) % 4], 70), (cx, cy, 94.6), (cx, cy, 94.6), 'copper', (118, 158, 140, 0)) for i in range(4)]; m.quad(*[(*p, 61.6) for p in sq(6.6)], 'istrian', ST); lathe(m, (cx, cy, 94), [(.5, 0), (.6, .8), (.25, 1.2), (.7, 2), (.45, 3.2), (.3, 4), (0, 4.7)], 'gold', GOLDT, 8); f = Frame((cx - 1.5, cy), (cx + 1.5, cy), 96); m.quad(f.P(0, 1.2), f.P(1.5, .3), f.P(1.5, 1), f.P(.1, 2), 'gold', GOLDT); m.quad(f.P(1.5, .3), f.P(3, 1.2), f.P(2.9, 2), f.P(1.5, 1), 'gold', GOLDT)
lg = Polygon([(259, -426), (265, -440), (254.5, -444), (249, -430)]); a = list(ccw(lg).exterior.coords)
for u, v in zip(a, a[1:]):
    f = Frame(u, v); n = max(1, round(f.L / 4.6)); hl = [((i + .5) * f.L / n - 1.3, (i + .5) * f.L / n + 1.3, .8, 5.2) for i in range(n)]; fa.panel(m, f, 0, f.L, 0, 8.6, hl, 'istrian', PINK, .12)
    for h in hl: fa.arch(m, f, h[0], h[1], 3.9, 5.2, 0, 'istrian', ST, .5, 6, 0, (.2, .1, ST)); fa.reveal(m, f, *h, .5, 'istrian', ST); fquad(m, f, *h, -.9, 'dark', (60, 48, 40, 0)); [column(f.P(x, .8, .25), .16, 4.6) for x in (h[0] - .35, h[1] + .35)]
    box(m, f, 0, f.L, 5.6, 6.1, 0, .5, 'istrian', ST); box(m, f, 0, f.L, 8.4, 8.9, 0, .4, 'istrian', ST); box(m, f, 0, f.L, 0, .8, 0, .35, 'istrian', ST, 'FT')
m.quad(*[(x, y, 8.8) for x, y in a[:4]], 'istrian', LEAD)
# ---- the clock tower: the arch the race goes through
tw = next(h for h in houses if h['id'] == 410344943)
def tower(p, out, H=23.5):
    d = np.array(at(p + 1)) - np.array(at(p - 1)); d = d / np.linalg.norm(d) * out; t = np.array([-d[1], d[0]]); c = np.array(at(p)); W2 = 4.6; f = Frame(tuple(c - t * W2), tuple(c + t * W2)); f = f if np.dot(f.n, d) > 0 else Frame(tuple(c + t * W2), tuple(c - t * W2)); L = f.L; c = L / 2; blue = (46, 74, 140)
    ar = (c - 1.62, c + 1.62, 0, 5.3); fa.panel(m, f, 0, L, 0, H, [ar], 'istrian', ST, .07); fa.arch(m, f, ar[0], ar[1], 5.3 - 1.62, 5.3, 0, 'istrian', ST, .5, 9, 0, (.3, .14, ST)); lathe(m, f.P(c, 5.5, .1), [(0, -.3), (.22, 0), (0, .35)], 'istrian', ST, 8)
    for s in (0, L): u = s + (.55 if s == 0 else -.55); box(m, f, u - .42, u + .42, 0, H - .5, 0, .22, 'istrian', ST, 'FLR')
    [box(m, f, -.15, L + .15, z, z + .28, 0, .45, 'istrian', ST) for z in (6.0, 12.4, 15.9, 21.2, H - .3)]; fquad(m, f, c - 2.75, c + 2.75, 6.6, 12.1, .06, 'sign', (255, 255, 255, 4 / 255), [(0, 0), (1, 0), (1, 1), (0, 1)]); [box(m, f, *b, .06, .2, 'gold', GOLDT) for b in ((c - 2.9, c - 2.75, 6.45, 12.25), (c + 2.75, c + 2.9, 6.45, 12.25), (c - 2.9, c + 2.9, 6.45, 6.6), (c - 2.9, c + 2.9, 12.1, 12.25))]
    fquad(m, f, c - 1., c + 1., 12.9, 15.7, .05, 'gold', GOLDT); lathe(m, f.P(c, 13.1, .2), [(.42, 0), (.38, .9), (.22, 1.3), (.24, 1.6), (0, 1.9)], 'gold', (240, 200, 110), 8); [fquad(m, f, c + s * 2.1 - .55, c + s * 2.1 + .55, 13.2, 15.2, .05, 'paint', (*blue, 0)) for s in (-1, 1)]
    fquad(m, f, 1.1, L - 1.1, 16.3, 21.0, .04, 'paint', (*blue, 0)); [lathe(m, f.P(rr.uniform(1.4, L - 1.4), rr.uniform(16.6, 20.8), .05), [(.0, -.06), (.07, 0), (0, .06)], 'gold', GOLDT, 5) for _ in range(46)]
    box(m, f, c - 2.0, c + 1.3, 17.3, 18.9, .05, .55, 'istrian', (236, 214, 160, 0)); lathe(m, f.P(c + 1.5, 18.9, .4), [(0, -.7), (.62, -.3), (.7, .1), (.45, .6), (0, .75)], 'istrian', (236, 214, 160, 0), 9); m.quad(f.P(c - 1.9, 18.8, .3), f.P(c + .6, 18.8, .3), f.P(c - .4, 20.7, .3), f.P(c - 1.7, 20.4, .3), 'istrian', (236, 214, 160, 0)); [box(m, f, c + x, c + x + .32, 16.6, 17.4, .1, .45, 'istrian', (236, 214, 160, 0)) for x in (-1.8, -.9, .3, .95)]
    return f, L, c, H
F1, F2 = tower(967.0, -1), tower(976.6, 1); f, L, c, H = F2; b0, b1 = F1[0], F2[0]
A1, B1, A2, B2 = b0.P(0, 0), b0.P(L, 0), b1.P(0, 0), b1.P(L, 0)
for a, b in ((B1, A2), (B2, A1)): fa.panel(m, Frame(a[:2], b[:2]), 0, math.dist(a[:2], b[:2]), 0, H, [], 'plaster', (214, 180, 140, .4), .2)
m.quad(*[(p[0], p[1], H) for p in (A1, B1, A2, B2)], 'istrian', ST); bell = ((A1[0] + A2[0]) / 2, (A1[1] + A2[1]) / 2, H); bell = tuple(np.mean([A1, B1, A2, B2], 0)[:2]) + (H,); lathe(m, bell, [(1.3, 0), (1.2, .4), (.5, .7), (.4, 1.4)], 'istrian', ST, 10); lathe(m, (bell[0], bell[1], H + 1.5), [(1.15, 0), (1.0, .3), (.8, 1.1), (.6, 1.6), (0, 1.85)], 'copper', (100, 110, 84), 14)
for s in (-1, 1):       # the two Moors who strike the hours
    p = f.P(c + s * 1.9, 0, -5.2); p = (p[0], p[1], H); lathe(m, p, [(.3, 0), (.22, .9), (.36, 1.4), (.42, 1.9), (.16, 2.2), (.2, 2.45), (0, 2.7)], 'copper', (62, 70, 58), 8); tube(m, (p[0], p[1], H + 1.9), f.P(c + s * .9, H + 2.6, -5.2), .1, 'copper', (62, 70, 58), 6); lathe(m, f.P(c + s * .85, H + 2.5, -5.2), [(0, 0), (.2, .05), (.2, .4), (0, .45)], 'copper', (62, 70, 58), 7)
for k in range(1934, 1953): m.quad((*at(k / 2, 1.55), 5.35), (*at(k / 2 + .5, 1.55), 5.35), (*at(k / 2 + .5, -1.55), 5.35), (*at(k / 2, -1.55), 5.35), 'istrian', ST)
for s in (1, -1):
    for k in range(1934, 1953): a, b = (at(k / 2, 1.5 * s), at(k / 2 + .5, 1.5 * s)); a, b = (b, a) if s > 0 else (a, b); fa.panel(m, Frame(b, a), 0, math.dist(a, b), 0, 5.4, [], 'istrian', ST, .1)
# ---- the Basilica
fb = Frame((262.4, -368.5), (276.6, -413.4)); L = fb.L; mar = [(206, 196, 184, 0), (188, 160, 146, 0), (170, 176, 170, 0), (222, 214, 200, 0), (196, 150, 136, 0), (150, 158, 160, 0)]; ce = [L * .1, L * .29, L * .5, L * .71, L * .9]; ww = [3.3, 3.3, 4.6, 3.3, 3.3]; hh = [7.6, 7.8, 9.9, 7.8, 7.6]
hl = [(c - w, c + w, 0, h) for c, w, h in zip(ce, ww, hh)]; fa.panel(m, fb, 0, L, 0, 11, hl, 'istrian', (206, 196, 184, 0), .1); up = [(c - w * .86, c + w * .86, 12, 16.2 + (1.4 if i == 2 else 0)) for i, (c, w) in enumerate(zip(ce, ww))]; fa.panel(m, fb, 0, L, 11, 19.6, up, 'istrian', (214, 208, 196, 0), .14)
for i, (c, w, h) in enumerate(zip(ce, ww, hh)):
    fa.arch(m, fb, c - w, c + w, h - w, h, 0, 'istrian', ST, .5, 9, 0, (.55, .22, ST)); d = 3.2; k = 10       # a deep half-dome of gold over the door
    for a in range(k):
        t0, t1 = math.pi * a / k, math.pi * (a + 1) / k
        for e in range(5): p0, p1 = e / 5 * math.pi / 2, (e + 1) / 5 * math.pi / 2; q = lambda t, p: fb.P(c - math.cos(t) * w * math.cos(p), h - w + math.sin(t) * w * math.cos(p), -math.sin(p) * d); g = [q(t0, p0), q(t0, p1), q(t1, p1), q(t1, p0)]; tt = GOLDT if (a * 3 + e * 5) % 7 else (90, 110, 170); m.quad(*g, 'gold' if (a * 3 + e * 5) % 7 else 'paint', tt)
        x0, x1 = -math.cos(t0) * w, -math.cos(t1) * w; z0, z1 = -math.sin(t0) * d, -math.sin(t1) * d; m.quad(fb.P(c + x0, 0, z0), fb.P(c + x1, 0, z1), fb.P(c + x1, h - w, z1), fb.P(c + x0, h - w, z0), 'istrian', mar[a % 6]) if 1 else 0; column(fb.P(c + x0 * .93, .3, z0 * .93), .15, (h - w) * .48, mar[(a * 2 + i) % 6], 7); column(fb.P(c + x0 * .93, .3 + (h - w) * .5, z0 * .93), .14, (h - w) * .47, mar[(a + 3) % 6], 7)
    f2 = Frame(fb.P(c - 1.1, 0, -d + .35)[:2], fb.P(c + 1.1, 0, -d + .35)[:2]); fquad(m, f2, 0, 2.2, 0, min(h - w - .3, 4.2), .02, 'gate', (150, 120, 90, 0))
    u0, u1, v0, v1 = up[i]; fa.arch(m, fb, u0, u1, v1 - (u1 - u0) / 2, v1, 0, 'istrian', ST, .4, 8, 0, (.4, .2, ST)); fquad(m, fb, u0, u1, v0, v1, -.4, 'gold' if i != 2 else 'glass', GOLDT if i != 2 else (120, 120, 120, .1)); pk = 20.4 + (2.6 if i == 2 else 0)
    n = 12; og = [(c + s * w * 1.08 * (1 - t) ** .62, 16.4 + (pk - 16.4) * (t ** 1.4 * .6 + t * .4)) for s in (-1,) for t in np.linspace(0, 1, n)]
    for (x0, y0), (x1, y1) in zip(og, og[1:]):
        for s in (1, -1): a0, a1 = c + (x0 - c) * s, c + (x1 - c) * s; g = [fb.P(a0, 16, .02), fb.P(a1, 16, .02), fb.P(a1, y1, .02), fb.P(a0, y0, .02)]; m.quad(*(g if s > 0 else [g[1], g[0], g[3], g[2]]), 'istrian', ST) if y0 > 19 else None; e = [fb.P(a0, y0, -.2), fb.P(a1, y1, -.2), fb.P(a1, y1, .35), fb.P(a0, y0, .35)]; m.quad(*(e if s < 0 else e[::-1]), 'istrian', ST); m.quad(fb.P(a0, y0, .35), fb.P(a1, y1, .35), fb.P(a1, y1 + .4, .35), fb.P(a0, y0 + .4, .35), 'istrian', ST) if s > 0 else m.quad(fb.P(a1, y1, .35), fb.P(a0, y0, .35), fb.P(a0, y0 + .4, .35), fb.P(a1, y1 + .4, .35), 'istrian', ST); lathe(m, fb.P(a0, y0 + .4, .1), [(.0, 0), (.16, .12), (.1, .3), (0, .5)], 'istrian', ST, 5)
    lathe(m, fb.P(c, pk, .1), [(.22, 0), (.3, .5), (.2, 1.), (.26, 1.4), (.1, 1.9), (.16, 2.1), (0, 2.4)], 'istrian', ST, 7)
for u in [0, L * .195, L * .39, L * .61, L * .805, L]:
    box(m, fb, u - .6, u + .6, 0, 11, 0, .45, 'istrian', mar[int(u) % 6], 'FLR'); [column(fb.P(u + x, .4, .62), .17, 4.9, mar[(int(u) + k) % 6]) for k, x in enumerate((-.42, 0, .42))]; [column(fb.P(u + x, 5.6, .62), .16, 4.6, mar[(int(u) + 2 + k) % 6]) for k, x in enumerate((-.42, 0, .42))]; box(m, fb, u - .75, u + .75, 5.3, 5.6, 0, .9, 'istrian', ST); [column(fb.P(u + x, 16.2, y), .1, 3.2, ST, 6) for x in (-.4, .4) for y in (.1, -.6)]; lathe(m, fb.P(u, 19.4, -.2), [(.75, 0), (.75, .25), (.35, .5), (.16, 3), (0, 4.2)], 'istrian', ST, 6)
box(m, fb, -.6, L + .6, 10.4, 11, 0, 1.3, 'istrian', ST); [lathe(m, fb.P(i * L / 90, 11, 1.1), [(.08, 0), (.05, .2), (.09, .4), (.05, .7), (.08, .85)], 'istrian', ST, 5) for i in range(91)]; box(m, fb, -.6, L + .6, 11.85, 12, 1.0, 1.25, 'istrian', ST, 'FKTB'); box(m, fb, -.4, L + .4, -.0, .3, 0, 1.2, 'istrian', ST, 'FT')
for x in (-1.5, -.6, .6, 1.5): p = fb.P(L / 2 + x, 11.9, .6); f2 = Frame(p[:2], (p[0] + fb.n[0], p[1] + fb.n[1]), 11.9); box(m, f2, -.75, .55, .95, 1.6, -.24, .24, 'gold', (170, 120, 60), 'FKLRTB'); box(m, f2, .4, .85, 1.4, 2.35, -.15, .15, 'gold', (170, 120, 60), 'FKLRTB'); box(m, f2, .75, 1.2, 2.0, 2.4, -.12, .12, 'gold', (170, 120, 60), 'FKLRTB'); [box(m, f2, a, a + .16, 0 if a < .4 else .25, 1., b, b + .14, 'gold', (170, 120, 60), 'FKLR') for a, b in ((-.7, -.22), (-.5, .08), (.38, .08), (.5, -.2))]
bas = next(h for h in houses if h['id'] == 138800932)
for g in bas['cut']:
    a = list(g.simplify(.6).exterior.coords)
    for u, v in zip(a, a[1:]):
        f = Frame(u, v); mm = Point(f.P(f.L / 2, 0)[:2])
        if mm.distance(LineString([fb.a, fb.P(L, 0)[:2]])) > 5.5: fa.panel(m, f, 0, f.L, 0, 13, [], 'istrian', mar[int(u[0]) % 4], .4)
    v, t = tri2(g); m.add([(x, y, 13.) for x, y in v], (0, 0, 1.), [(x, y) for x, y in v], 'istrian', LEAD, [tuple(k) for k in t])
for x, y, R in ((287, -389, 6.6), (307.5, -381.5, 7.4), (302, -364, 6.2), (313, -399, 6.2), (328, -374, 6.2)): lathe(m, (x, y, 13), [(R + .6, 0), (R + .6, 5.5), (R + .2, 6), (R, 6.2), (R, 9.2), (R * 1.09, 9.6), (R * 1.13, 13), (R * .98, 17), (R * .66, 20.4), (R * .3, 22.4), (1.3, 23), (1.2, 25), (1.7, 25.4), (1.5, 27), (.4, 28.6), (.12, 29), (.1, 31.6), (0, 31.7)], 'istrian', LEAD, 20); [box(m, Frame((x - 1.1, y), (x + 1.1, y), 43.4), 1.0, 1.2, 0, 2.2, -.08, .08, 'gold', GOLDT, 'FKLRT')]
# ---- the two columns at the water, the island across it
for x, y in ((313, -515), (293, -522)): lathe(m, (x, y, 0), [(2.3, 0), (2.3, .4), (1.8, .4), (1.8, .9), (1.1, 1.2), (.92, 1.6), (.86, 12), (1.4, 12.8), (1.7, 13.4), (0, 13.4)], 'istrian', (190, 176, 168, 0), 14); box(m, Frame((x - 1.4, y), (x + 1.4, y), 13.4), 0, 2.8, .7, 1.7, -.4, .4, 'copper', (90, 104, 84), 'FKLRTB'); lathe(m, (x, y, 14), [(.3, 0), (.4, .9), (.3, 1.7), (0, 2.6)], 'copper', (90, 104, 84), 7)
gx, gy = 560, -930; f = Frame((gx - 16, gy + 24), (gx + 16, gy + 24)); f = Frame((gx + 16, gy + 24), (gx - 16, gy + 24)); fa.panel(m, f, 0, 32, 0, 17, [], 'istrian', ST, 1); box(m, f, 8, 24, 17, 22, -30, 0, 'istrian', ST, 'FLRT'); m.add([f.P(7, 22, 0), f.P(25, 22, 0), f.P(16, 27, 0)], f.N(), [(0, 0), (1, 0), (.5, 1)], 'istrian', ST, [(0, 1, 2)]); [box(m, f, u - .8, u + .8, 3, 21, 0, 1, 'istrian', ST) for u in (9.4, 13.6, 18.4, 22.6)]; lathe(m, (gx, gy - 6, 20), [(8, 0), (8, 9), (7.4, 13), (4.6, 18), (1.4, 20.4), (1.2, 24), (0, 26)], 'istrian', LEAD, 16); fx = [(gx - 36, gy - 30), (gx - 29, gy - 30), (gx - 29, gy - 23), (gx - 36, gy - 23)]; [fa.panel(m, Frame(fx[i], fx[(i + 1) % 4]), 0, 7, 0, 44, [], 'brick', (240, 205, 190, .1), 1) for i in range(4)]; lathe(m, (gx - 32.5, gy - 26.5, 44), [(4.6, 0), (4.4, 9), (3.6, 10), (0, 26)], 'copper', (120, 156, 140), 4, math.pi / 4)
for i in range(40): x = rr.uniform(300, 900); y = gy - rr.uniform(-10, 60); f = Frame((x + 9, y), (x - 9, y)); h = rr.uniform(6, 11); box(m, f, 0, 18, 0, h, -10, 0, 'plaster', (*rr.choice(fa.PAL), .3), 'FLRT')
# ---- the Rialto: two rows of shops climbing the arch, steps between them, an open arch at the top
u0s, u1s = 405., 475.5; ax_a, ax_b = np.array(at(u0s)), np.array(at(u1s)); fr = Frame(tuple(ax_a), tuple(ax_b)); LL = fr.L; sc_ = LL / (u1s - u0s); ztop = lambda u: 6.4 * np.clip(u / (32 * sc_), 0, 1) if u < 36 * sc_ else 6.4 * np.clip((LL - u) / (29.5 * sc_), 0, 1)
cen = 36.5 * sc_; un_ = lambda u: -1.0 + 6.0 * math.sqrt(max(0, 1 - ((u - cen) / 15.2) ** 2)); G0 = np.linspace(0, LL, 71)
for sgn in (1, -1):
    w0, w1 = 2.35 * sgn, 6.9 * sgn; w2 = 10.6 * sgn; nb = 6
    fo = Frame(fr.P(0, 0, w2)[:2], fr.P(LL, 0, w2)[:2]) if sgn > 0 else Frame(fr.P(LL, 0, w2)[:2], fr.P(0, 0, w2)[:2]); U_ = (lambda u: u) if sgn > 0 else (lambda u: LL - u)
    for a, b in zip(G0, G0[1:]):
        za, zb_ = ztop(a), ztop(b); la, lb = (un_(a) if abs(a - cen) < 15 else -1.8), (un_(b) if abs(b - cen) < 15 else -1.8)
        g = [fo.P(U_(a), la), fo.P(U_(b), lb), fo.P(U_(b), zb_ + .1), fo.P(U_(a), za + .1)]; m.quad(*(g if sgn > 0 else [g[1], g[0], g[3], g[2]]), 'istrian', ST)
        g = [fr.P(a, za, w1), fr.P(b, zb_, w1), fr.P(b, zb_, w2), fr.P(a, za, w2)]; m.quad(*(g[::-1] if sgn > 0 else g), 'istrian', (196, 192, 184, 0)); g = [fo.P(U_(a), za, 0), fo.P(U_(b), zb_, 0), fo.P(U_(b), zb_ + 1.1, 0), fo.P(U_(a), za + 1.1, 0)]; m.quad(*(g if sgn > 0 else [g[1], g[0], g[3], g[2]]), 'istrian', ST)
        g = [fr.P(a, la, -10.6), fr.P(b, lb, -10.6), fr.P(b, lb, 10.6), fr.P(a, la, 10.6)]; m.quad(*g, 'istrian', (190, 186, 178, 0)) if sgn > 0 and abs(a - cen) < 15 else None
    for half, (ua, ub) in enumerate(((3.5 * sc_, 31.2 * sc_), (42.0 * sc_, 68 * sc_))):
        for i in range(nb):
            a, b = ua + (ub - ua) * i / nb, ua + (ub - ua) * (i + 1) / nb; z = min(ztop(a), ztop(b)); zt_ = max(ztop(a), ztop(b)) + 3.75; p, q = (fr.P(a, 0, w0)[:2], fr.P(b, 0, w0)[:2]); fs = Frame(q, p, z) if sgn > 0 else Frame(p, q, z); lw = fs.L; hz = zt_ - z; o = (lw / 2 - 1.3, lw / 2 + 1.3, hz - 3.6, hz - .75); s3 = dict(stone=(222, 216, 204), kind='istrian')
            fa.panel(m, fs, 0, lw, 0, hz, [o], 'istrian', ST, .07); fa.arch(m, fs, o[0], o[1], o[3] - .9, o[3], 0, 'istrian', ST, .3, 7, 0, (.2, .07, ST)); fa.reveal(m, fs, *o, .3, 'istrian', ST); lay, uv = rr.choice(A['shops']); fquad(m, fs, *o, -.3, 'shop', (255, 255, 255, lay / 255), [(uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3])]); box(m, fs, o[0], o[1], o[2], o[2] + .5, -.3, -.2, 'gate', (120, 84, 60, 0), 'FT'); box(m, fs, -.05, lw + .05, hz - .25, hz, 0, .35, 'istrian', ST); [box(m, fs, x - .2, x + .2, 0, hz - .3, 0, .12, 'istrian', ST, 'FLR') for x in (.2, lw - .2)]
            if rr.random() < .6: ct = rr.choice([(140, 30, 34), (30, 70, 56), (226, 216, 194), (44, 60, 100)]); g = [fs.P(o[0] - .2, o[3] - .35, .95), fs.P(o[1] + .2, o[3] - .35, .95), fs.P(o[1] + .2, o[3] + .15, .05), fs.P(o[0] - .2, o[3] + .15, .05)]; m.quad(*g, 'cloth', (*ct, 0)); m.quad(g[1], g[0], g[3], g[2], 'cloth', (*ct, 0))
            m.quad(*[fr.P(x, zt_ + (0 if abs(y) < 4 else -.3), y) for x, y in ((a, w0 - .3 * sgn), (b, w0 - .3 * sgn), (b, w1), (a, w1))][::1 if sgn < 0 else -1], 'roof', (225, 215, 205, 0)); g = [fr.P(a, z, w1), fr.P(b, z, w1), fr.P(b, zt_ - .3, w1), fr.P(a, zt_ - .3, w1)]; m.quad(*(g if sgn > 0 else g[::-1]), 'istrian', ST) if 0 else None
            p2, q2 = fr.P(a, 0, w1)[:2], fr.P(b, 0, w1)[:2]; fs = Frame(p2, q2, z) if sgn > 0 else Frame(q2, p2, z); o = (lw / 2 - 1.3, lw / 2 + 1.3, max(.3, hz - 3.6), hz - 1.1); fa.panel(m, fs, 0, lw, 0, hz - .3, [o], 'istrian', ST, .12); fa.arch(m, fs, o[0], o[1], o[3] - .9, o[3], 0, 'istrian', ST, .3, 6, 0, (.2, .07, ST)); fa.reveal(m, fs, *o, .3, 'istrian', ST); fquad(m, fs, *o, -.3, 'gate', (150, 120, 96, 0)); box(m, fs, -.05, lw + .05, hz - .5, hz - .3, 0, .3, 'istrian', ST); [box(m, fs, x - .2, x + .2, 0, hz - .5, 0, .12, 'istrian', ST, 'FLR') for x in (.2, lw - .2)]
            if (half, i) in ((0, 0), (1, nb - 1)):      # the blind ends of the two rows, hung with the race's colours
                x = a if half == 0 else b; p3, q3 = fr.P(x, 0, w0)[:2], fr.P(x, 0, w1)[:2]; fe = Frame(p3, q3, z); fe = fe if np.dot(fe.n, fr.t) * (-1 if half == 0 else 1) > 0 else Frame(q3, p3, z); [box(m, fe, y - .22, y + .22, 0, hz - .3, 0, .14, 'istrian', ST, 'FLR') for y in (.25, fe.L - .25)]; box(m, fe, -.1, fe.L + .1, hz - .55, hz - .3, 0, .3, 'istrian', ST); r0 = RACE(0, 0 if sgn > 0 else .5, .5 if sgn > 0 else 1); fquad(m, fe, .6, fe.L - .6, 1.5, 2.4, .05, 'sign', (255, 255, 255, 3 / 255), [(r0[0], r0[1]), (r0[2], r0[1]), (r0[2], r0[3]), (r0[0], r0[3])])
            for x, sd in ((a, -1), (b, 1)): g = [fr.P(x, z, w0), fr.P(x, z, w1), fr.P(x, zt_ - .3, w1), fr.P(x, zt_, w0)]; m.quad(*g, 'istrian', ST); m.quad(*g[::-1], 'istrian', ST)
    pw = 3.1                                             # the open arch in the middle
    for x in (31.4 * sc_, 41.6 * sc_):
        for w in (w0 + .35 * sgn, w1 - .3 * sgn): f = Frame(fr.P(x - .45, 0, w)[:2], fr.P(x + .45, 0, w)[:2], 6.4); [box(m, f, 0, .9, 0, 5.6, -.45, .45, 'istrian', ST, 'FKLR')]
    for w, s in ((w0, -1), (w1, 1)): p, q = fr.P(31.4 * sc_, 0, w)[:2], fr.P(41.6 * sc_, 0, w)[:2]; f = Frame(p, q, 6.4) if s * sgn > 0 else Frame(q, p, 6.4); fa.arch(m, f, .5, f.L - .5, 3.0, 5.4, 0, 'istrian', ST, .9, 9, 0, (.3, .1, ST)); fquad(m, f, 0, f.L, 5.4, 6.6, 0, 'istrian', ST)
for u, s in ((31.0 * sc_, -1), (42.0 * sc_, 1)):         # and its gables, over the steps
    p, q = fr.P(u, 0, -6.9)[:2], fr.P(u, 0, 6.9)[:2]; f = Frame(p, q, 6.4) if s < 0 else Frame(q, p, 6.4); f = f if np.dot(f.n, fr.t) * s > 0 else Frame(q if s < 0 else p, p if s < 0 else q, 6.4); c = f.L / 2; fa.arch(m, f, c - 2.35, c + 2.35, 3.6, 5.9, 0, 'istrian', ST, 1.0, 10, 0, (.35, .14, ST)); fquad(m, f, 0, c - 2.35, 3.2, 5.9, 0, 'istrian', ST); fquad(m, f, c + 2.35, f.L, 3.2, 5.9, 0, 'istrian', ST); fquad(m, f, 0, f.L, 5.9, 6.6, 0, 'istrian', ST); box(m, f, -.2, f.L + .2, 6.5, 6.8, 0, .4, 'istrian', ST); m.add([f.P(0, 6.8, 0), f.P(f.L, 6.8, 0), f.P(c, 9.0, 0)], f.N(), [(0, 0), (f.L, 0), (c, 2)], 'istrian', ST, [(0, 1, 2)])
    for w in (-1, 1): box(m, f, c + w * 2.35 - (.0 if w > 0 else .5), c + w * 2.35 + (.5 if w > 0 else 0), 0, 3.7, -.5, .05, 'istrian', ST, 'FLR')
for s in (1, -1): g = [fr.P(31. * sc_, 13.2, 7.2 * s), fr.P(42. * sc_, 13.2, 7.2 * s), fr.P(42. * sc_, 15.5, 0), fr.P(31. * sc_, 15.5, 0)]; m.quad(*(g[::-1] if s < 0 else g), 'roof', (225, 215, 205, 0)); g = [fr.P(31. * sc_, 12.9, 6.9 * s), fr.P(42. * sc_, 12.9, 6.9 * s), fr.P(42. * sc_, 12.9, 0), fr.P(31. * sc_, 12.9, 0)]; m.quad(*(g if s < 0 else g[::-1]), 'istrian', (205, 200, 190, 0))
# steps, there and on the little bridge
def steps(s0, s1, z0, z1, n, w):
    for k in range(n):
        a, b = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n; z = z0 + (z1 - z0) * (k + (1 if z1 > z0 else 0)) / n; zl = z0 + (z1 - z0) * (k + (0 if z1 > z0 else 1)) / n; ch, sx, sy = m.chart(2 * w, b - a, .12); p = [at(a, w), at(a, -w), at(b, -w), at(b, w)]; m.quad((*p[1], z), (*p[2], z), (*p[3], z), (*p[0], z), 'istrian', (206, 202, 194, 0), [(0, a), (0, b), (2 * w, b), (2 * w, a)], [(ch, 0, 0), (ch, 0, (b - a) * sy), (ch, 2 * w * sx, (b - a) * sy), (ch, 2 * w * sx, 0)]); e = a if z1 > z0 else b; q = [(*at(e, w), zl), (*at(e, -w), zl), (*at(e, -w), z), (*at(e, w), z)]; m.quad(*(q if z1 > z0 else q[::-1]), 'istrian', (170, 166, 158, 0))
for i, (a, b, z0, z1, n) in enumerate(course.STEPS): steps(a, b, z0, z1, n, 2.36 if i < 2 else 1.62)
for a, b, z, w in ((437, 446, 6.4, 2.36), (749.2, 753.2, 1.9, 1.62)): strip(a, b, w, w, lambda s: z, 'istrian', (206, 202, 194, 0), .5, .08, 0)
def bridge(pt, hump, half, s_in=None):     # sides and arch for a small one
    n = 24; L = pt.length; ps = [np.array(pt.interpolate(i / n, normalized=True).coords[0]) for i in range(n + 1)]
    for s in (1, -1):
        for i in range(n):
            t = (ps[i + 1] - ps[i]) / np.linalg.norm(ps[i + 1] - ps[i]); nn = np.array([t[1], -t[0]]) * s * half; a, b = ps[i] + nn, ps[i + 1] + nn; za, zz = hump(i / n), hump((i + 1) / n); ar = lambda q: -1.0 + (hump(.5) + .55) * math.sqrt(max(0, 1 - ((q - .5) / .34) ** 2)) if abs(q - .5) < .34 else -1.6; g = [(*a, ar(i / n)), (*b, ar((i + 1) / n)), (*b, zz + .95), (*a, za + .95)]; m.quad(*(g if s > 0 else [g[1], g[0], g[3], g[2]]), 'brick', (240, 220, 205, .5)); c = a - nn / half * .28; d = b - nn / half * .28; g = [(*c, za - .1), (*d, zz - .1), (*d, zz + .95), (*c, za + .95)]; m.quad(*([g[1], g[0], g[3], g[2]] if s > 0 else g), 'brick', (240, 220, 205, .5)); g = [(*a, za + .95), (*b, zz + .95), (*d, zz + .95), (*c, za + .95)]; m.quad(*(g if s > 0 else g[::-1]), 'istrian', ST)
            if s > 0: o = ps[i] - nn, ps[i + 1] - nn; m.quad((*a, ar(i / n)), (*o[0], ar(i / n)), (*o[1], ar((i + 1) / n)), (*b, ar((i + 1) / n)), 'brick', (230, 214, 200, .3)); s_in or m.quad((*a, za), (*b, zz), (*o[1], zz), (*o[0], za), 'istrian', (206, 202, 194, 0))
bridge(LineString([at(s) for s in np.arange(741, 762.01, 1)]), lambda t: float(np.interp(741 + 21 * t, [742.5, 749.2, 753.2, 760.4], [0, 1.9, 1.9, 0])), 1.92, True)
for w in C['d']['ways']:
    if w['t'].get('bridge') and 14 < w['line'].distance(LOW) < 90 and w['line'].length > 5: l = w['line']; e = [np.array(l.coords[0]), np.array(l.coords[-1])]; t = (e[1] - e[0]) / np.linalg.norm(e[1] - e[0]); bridge(LineString([e[0] - t * 3, e[1] + t * 3]), lambda t: 1.9 * max(0, 1 - ((t - .5) / .5) ** 4), 1.5)
# ---- boats, poles, wells, the start and the finish
def loft(o, a, st, mat, tint, close=True):
    ca, sa = math.cos(a), math.sin(a); W_ = lambda p: (o[0] + p[0] * ca - p[1] * sa, o[1] + p[0] * sa + p[1] * ca, o[2] + p[2]); k = len(st[0])
    for a_, b_ in zip(st, st[1:]):
        for j in range(k - 1): m.quad(W_(a_[j]), W_(b_[j]), W_(b_[j + 1]), W_(a_[j + 1]), mat, tint)
    return W_
def gondola(x, y, a, tint=(18, 18, 20)):
    n = 18; st, dk = [], []
    for i in range(n + 1): t = i / n * 2 - 1; w = .70 * (1 - abs(t) ** 2.5) + .015; k = -.12 + (.95 if t > 0 else .7) * abs(t) ** 3.2; s = .42 + (1.0 if t > 0 else .85) * abs(t) ** 2.6; X = t * 5.4; st.append([(X, -w, s), (X, -w * .86, k + .12), (X, -w * .5, k), (X, w * .5, k), (X, w * .86, k + .12), (X, w, s)]); dk.append([(X, w, s), (X, w * .5, s + .05), (X, -w * .5, s + .05), (X, -w, s)])
    W_ = loft((x, y, -.95), a, st, 'paint', (*tint, 0)); loft((x, y, -.95), a, dk[:6], 'paint', (*tint, 0)); loft((x, y, -.95), a, dk[13:], 'paint', (*tint, 0)); loft((x, y, -.95), a, [[(p[0], p[1] * .9, .12) for p in q] for q in dk[5:14]], 'gate', (190, 150, 120, 0)); tx = lambda u, v, z: W_((u, v, z)); red = (140, 20, 32, 0)
    for u, l, h in ((-1.4, .62, .95), (.1, .45, .72)): f = Frame(tx(u, -.45, 0)[:2], tx(u, .45, 0)[:2], -.95); box(m, f, 0, .9, .2, .5, 0, l, 'cloth', red, 'FKLRT'); box(m, f, 0, .9, .4, h, -.12, .02, 'cloth', red, 'FKLRT')
    f = Frame(tx(5.3, 0, 0)[:2], tx(5.75, 0, 0)[:2], -.95); box(m, f, 0, .12, .9, 2.0, -.02, .02, 'iron', (190, 194, 198), 'FKLRT'); [box(m, f, .1, .38, 1.0 + .14 * i, 1.08 + .14 * i, -.02, .02, 'iron', (190, 194, 198), 'FKLRTB') for i in range(6)]; box(m, f, -.2, .34, 1.9, 2.12, -.02, .02, 'iron', (190, 194, 198), 'FKLRTB')
def barge(x, y, a, tint):
    n = 12; st, dk = [], []
    for i in range(n + 1): t = i / n * 2 - 1; w = 1.0 * (1 - max(0, t) ** 3 * .92); s = .62 + .4 * max(0, t) ** 2; X = t * 3.6; st.append([(X, -w, s), (X, -w * .8, -.1), (X, w * .8, -.1), (X, w, s)]); dk.append([(X, w, s), (X, w * .9, s), (X, w * .88, .1), (X, -w * .88, .1), (X, -w * .9, s), (X, -w, s)])
    loft((x, y, -.95), a, st, 'paint', (*tint, 0)); loft((x, y, -.95), a, dk, 'planks', (190, 180, 165, 0)); ca, sa = math.cos(a), math.sin(a); f = Frame((x - 1.6 * ca + .75 * sa, y - 1.6 * sa - .75 * ca), (x + 1.7 * ca + .75 * sa, y + 1.7 * sa - .75 * ca), -.95); box(m, f, 0, f.L, .3, .85, -1.5, 0, 'cloth', (*rr.choice([(40, 80, 140), (60, 110, 90), (150, 150, 146)]), 0), 'FKLRT')
def pole(x, y, h=3.6, c=(170, 30, 38)): [tube(m, (x, y, -2 + i * .45), (x, y, -2 + (i + 1) * .45), .085, 'paint', c if i % 2 else (232, 228, 218), 7) for i in range(int((h + 2) / .45))]; lathe(m, (x, y, h - .1), [(.12, 0), (.14, .15), (0, .35)], 'gold', GOLDT, 7)
WU = unary_union(WATER); nb = 0
for w in C['d']['canals']:
    l = w['line']
    for d in np.arange(4, l.length, 7.3):
        q = l.interpolate(d); 
        if LOW.distance(q) > 95 or LOW.distance(q) < 7 or rr.random() < .25: continue
        e = l.interpolate(d + 1); a = math.atan2(e.y - q.y, e.x - q.x); hw = q.distance(WU.boundary) if WU.contains(q) else 0
        if hw < 2.2 or hw > 9: continue
        sd = rr.choice([-1, 1]); o = (hw - 1.15) * sd; x, y = q.x - math.sin(a) * o, q.y + math.cos(a) * o; g = LineString([(x - 5 * math.cos(a), y - 5 * math.sin(a)), (x + 5 * math.cos(a), y + 5 * math.sin(a))])
        if not WU.buffer(-.7).contains(g) or g.distance(LOW) < 5: continue
        (gondola(x, y, a + (math.pi if rr.random() < .5 else 0)) if rr.random() < .45 else barge(x, y, a, rr.choice([(40, 74, 110), (225, 222, 214), (46, 84, 66), (120, 44, 36)]))); nb += 1; pole(x + math.cos(a) * 5.4 - math.sin(a) * sd * .8, y + math.sin(a) * 5.4 + math.cos(a) * sd * .8, 2.6, rr.choice([(170, 30, 38), (30, 60, 130), (60, 44, 34)]))
bc = fr.P(cen, 0, 0)
for i in range(26):     # and the big one
    for s in (1, -1):
        t = np.array([fr.n[0], fr.n[1]]) * s; q = np.array(bc[:2]) + t * (20 + i * 7.5 + rr.random() * 4) + np.array(fr.t) * rr.uniform(-12, 12); 
        if WU.buffer(-3).contains(Point(q)): (gondola(*q, math.atan2(t[1], t[0]) + rr.uniform(-.3, .3)) if i % 3 else barge(*q, math.atan2(t[1], t[0]), (225, 222, 214))); nb += 1
def well(x, y): lathe(m, (x, y, 0), [(1.5, 0), (1.5, .16), (1.2, .16), (1.2, .3), (.72, .32), (.70, .5), (.62, .62), (.60, 1.0), (.80, 1.22), (.82, 1.36), (.6, 1.36), (.56, 1.3), (0, 1.32)], 'istrian', (206, 200, 188, 0), 8)
[well(*q) for q in ((-276, -9), (147, -106.6), (203.5, -221.5))]
def truss(s, half, h, layer, row, back):
    a, b = at(s, half), at(s, -half); 
    for p in (a, b):
        z0 = float(C['top'][int(s / course.DS)]) if s < 40 else 0
        for dx, dy in ((-.15, -.15), (.15, -.15), (.15, .15), (-.15, .15)): tube(m, (p[0] + dx, p[1] + dy, z0), (p[0] + dx, p[1] + dy, z0 + h), .024, 'iron', steel, 6)
        for k in range(int(h / .4)): tube(m, (p[0] - .15, p[1] - .15, z0 + k * .4), (p[0] + .15, p[1] + .15 * (1 if k % 2 else -1), z0 + k * .4 + .4), .012, 'iron', steel, 4); tube(m, (p[0] + .15, p[1] + .15, z0 + k * .4), (p[0] - .15, p[1] + .15 * (1 if k % 2 else -1), z0 + k * .4 + .4), .012, 'iron', steel, 4)
    d = np.array(at(s + .5)) - np.array(at(s - .5)); 
    for f, rw in ((Frame(a, b, z0), row), (Frame(b, a, z0), back)):
        o = .2; r0 = RACE(rw); rev = np.dot(f.n, d) > 0; fquad(m, f, -.3, f.L + .3, h - 1.0, h, o, 'sign', (255, 255, 255, 3 / 255), [(r0[0], r0[1]), (r0[2], r0[1]), (r0[2], r0[3]), (r0[0], r0[3])])
    f = Frame(a, b, z0); box(m, f, -.3, f.L + .3, h - 1, h, -.2, .2, 'cloth', (30, 30, 34, 0), 'LRTB')
truss(4.6, 1.75, 3.5, 3, 4, 4); truss(course.FINISH, 5.4, 5.2, 3, 5, 0)
r0 = RACE(6); f = Frame(at(course.FINISH, 5.2), at(course.FINISH, -5.2)); m.quad(f.P(0, .008, .6), f.P(f.L, .008, .6), f.P(f.L, .008, -.6), f.P(0, .008, -.6), 'sign', (255, 255, 255, 3 / 255), [(0, r0[1]), (1, r0[1]), (1, r0[3]), (0, r0[3])])
log('sights', m.k, 'boats', nb, 'crowd', len(SPOTS['crowd']))
