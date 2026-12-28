"""The house itself: stilts, frame, boards, windows, roof, porch, stair, the room's inner skin"""
from base import *
FL = L['floor']; YW = FL + L['wall']; X1, Z0, Z1 = L['out'][2], L['out'][1], L['out'][3]; IX, IZ = L['in'][2], L['in'][3]; AQUA, WHITE, CORAL, GREY = '#b9cbc3', '#d8d3c3', '#bf6f5c', '#8b8478'
OP = {o['id']: o for o in L['openings']}; roofy = lambda x: 7.03 - .5 * abs(x)
def on(w): return [o for o in L['openings'] if o['wall'] == w]
def frame(w, inner=False):
    """a wall as a corner, the way along it, out of it: point(s, y) -> x, y, z"""
    k = -1 if w[1] == '-' else 1
    if w[0] == 'x': X = (IX if inner else X1) * k; return (lambda s, y, o=0: V(X + o * k, y, s)), V(0, 0, 1), V(k, 0, 0)
    Z = (IZ if inner else Z1) * k; return (lambda s, y, o=0: V(s, y, Z + o * k)), V(1, 0, 0), V(0, 0, k)
def cut(a, b, y0, y1, ops):
    """a strip a..b, y0..y1 without the openings -> pieces"""
    ys = sorted({y0, y1, *[v for o in ops for v in (FL + o['y0'], FL + o['y1']) if y0 + 1e-4 < v < y1 - 1e-4]}); out = []
    for q, r in zip(ys, ys[1:]):
        iv = [(a, b)]
        for o in ops:
            if FL + o['y0'] < r - 1e-4 and FL + o['y1'] > q + 1e-4: l, h = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2; iv = [p for i, j in iv for p in ((i, min(j, l)), (max(i, h), j)) if p[1] - p[0] > .005]
        out += [(i, j, q, r) for i, j in iv]
    return out

def siding(s):
    ROW = .137; stains = {'z+': [(-2.3, .42, FL + .95)], 'x+': [(-1.35, .5, FL + 1.2)], 'x-': [(.95, .4, FL + .95)], 'z-': []}
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w); a, b = (Z0, Z1) if w[0] == 'x' else (-X1, X1); ops = on(w); sun = {'x-': .10, 'x+': .0, 'z-': .13, 'z+': .02}[w]; k = 0; y = FL - .34
        s.m(PLY, '#2a2724', 1.2); sd = al @ np.cross(V(0, 1, 0), n); [s.rect(pt(i if sd > 0 else j, q), al * (j - i) * sd, V(0, r_ - q, 0)) for i, j, q, r_ in cut(a, b, FL - .3, YW, ops)]      # (tar paper behind: seen where a board is gone)
        while y < (YW - .02 if w[0] == 'x' else 6.9):
            y1 = y + ROW; A, B = a, b
            if w[0] == 'z' and y > YW - .2: h = min(X1, (7.0 - y) * 2 - .06); A, B = -h, h
            if B - A < .1: break
            cuts = [A]; q = A + rng.uniform(.8, 3.8)
            while q < B - .6: cuts.append(q); q += rng.uniform(2.2, 4.2)
            cuts.append(B)
            for c0, c1 in zip(cuts, cuts[1:]):
                worn = .08 + sun * .8 + rng.random() ** 2 * .26; low = max(0, 1 - (y - FL + .3) / .8) * .20; row = rng.integers(0, 6); o = rng.random(); lift = rng.uniform(0, .006) + (.02 if rng.random() < .04 else 0); gone = rng.random() < .012 and y > FL + .2; tone = rng.uniform(.86, 1.08); bare = rng.random() < .05
                hole = [dict(c=c0 + (c1 - c0) * rng.uniform(.2, .8), w=rng.uniform(.35, .8), y0=y - FL - .01, y1=y1 - FL + .01)] if gone else []      # (a piece is broken out)
                for i, j, q, r in cut(c0 + .0015, c1 - .0015, y, y1, ops + hole):
                    m = max(1, int(round((j - i) / .28))); S = np.linspace(i, j, m + 1); f0, f1 = (q - y) / ROW, (r - y) / ROW; oo = lambda f: .020 * (1 - f) + .003 + lift * (1 - f)
                    P, N, T, W, C = [], [], [], [], []; nn = unit(n + V(0, .12, 0)); side = al @ np.cross(V(0, 1, 0), n)
                    for f in (f0, f1):
                        for q_ in S: P.append(pt(q_, y + f * ROW, oo(f))); N.append(nn); T.append((q_ / 1.02 + o, (row + .93 - .84 * f) / 6))
                    for q_ in S: P += [pt(q_, y + f0 * ROW, oo(f0)), pt(q_, y + f0 * ROW, 0)]; N += [V(0, -1, 0)] * 2; T += [(q_ / 1.02 + o, (row + .95) / 6)] * 2
                    F = [t for e in range(m) for t in ((e, e + 1, m + 1 + e), (e + 1, m + 2 + e, m + 1 + e))]; F += [t for e in range(m) for t in ((2 * m + 2 + 2 * e, 2 * m + 3 + 2 * e, 2 * m + 4 + 2 * e), (2 * m + 4 + 2 * e, 2 * m + 3 + 2 * e, 2 * m + 5 + 2 * e))]
                    F = np.array(F); F = F if side > 0 else F[:, ::-1]; s.m(SIDING, AQUA, 1, kind='paint'); s.keep = True
                    for p in P:
                        e = p @ al; d = 1.
                        for sc, sw, sy in stains[w]:
                            if y < sy: d *= 1 - .42 * math.exp(-((e - sc) / (sw * .55)) ** 2) * (1 - .25 * (sy - y) / 2)
                        eave = max(0, 1 - (YW - y) / .5) * .08; d *= 1 - .25 * max(0, 1 - (y - FL + .34) / .5); C.append(s.tint * tone * d * V(1, 1 - (1 - d) * .10, 1 - (1 - d) * .30)); W.append((1, 0, min(1, .85 if bare else worn + low + (1 - d) * .35 - eave), KIND['paint']))
                    s.raw(P, N, T, F, col=np.array(C), w=np.array(W)); s.keep = False
            y = y1
    # corner boards, band under the wall, casings, gable vent
    for x in (-1, 1):
        for z, zz in ((Z0, -1), (Z1, 1)): s.m(WOOD, WHITE, wear=.32, kind='paint'); s.board((x * (X1 + .034), FL - .36, z - zz * .04), (x * (X1 + .034), YW + .05, z - zz * .04), .11, .022, up=(x, 0, 0), seg=8); s.board((x * (X1 - .03), FL - .36, z + zz * .034), (x * (X1 - .03), YW + .05, z + zz * .034), .11, .022, up=(0, 0, zz), seg=8)
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w)
        for o in on(w):
            l, r, y0, y1 = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2, FL + o['y0'], FL + o['y1']; s.m(WOOD, WHITE, wear=.33, kind='paint')
            for q in (l - .045, r + .045): s.board(pt(q, y0 - (.0 if o['sort'] == 'door' else .02), .032), pt(q, y1 + .02, .032), .10, .022, up=n, seg=5)
            s.board(pt(l - .11, y1 + .06, .036), pt(r + .11, y1 + .06, .036), .11, .026, up=n, seg=3)
            if o['sort'] != 'door': s.board(pt(l - .13, y0 - .02, .05), pt(r + .13, y0 - .02, .05), .15, .035, up=(0, 1, 0), seg=3)
            # the four sides of the hole
            s.m(WOOD, WHITE, wear=.35, kind='paint'); d = .125
            for q, sg in ((l + .008, 1), (r - .008, -1)): s.board(pt(q, y0, -d / 2 + .01), pt(q, y1, -d / 2 + .01), d + .02, .016, up=al * sg, seg=5)
            s.board(pt(l, y1 - .008, -d / 2 + .01), pt(r, y1 - .008, -d / 2 + .01), d + .02, .016, up=(0, -1, 0), seg=3); s.board(pt(l, y0 + .004, -d / 2 + .01), pt(r, y0 + .004, -d / 2 + .01), d + .02, .016, up=(0, 1, 0), seg=3)
    pt, al, n = frame('z+'); s.m(WOOD, WHITE, wear=.5, kind='paint')
    for q in (-.33, .33): s.board((q, 5.75, Z1 + .034), (q, 6.4, Z1 + .034), .09, .024, up=(0, 0, 1))
    for q in (5.72, 6.43): s.board((-.38, q, Z1 + .036), (.38, q, Z1 + .036), .09, .026, up=(0, 0, 1))
    s.m(PLY, '#1d1a18', 1.3); s.rect((-.33, 5.72, Z1 + .026), (.66, 0, 0), (0, .7, 0)); s.m(WOOD, WHITE, wear=.6, kind='paint')
    for i in range(8): s.board((-.3, 5.80 + i * .08, Z1 + .05), (.3, 5.80 + i * .08 - (.05 if i == 5 else 0), Z1 + .05), .085, .009, up=(0, .75, .66))

def windows(s, g, inn):
    """frames of aluminium gone dull, glass slats on their hinges; the boarded one; the air conditioner"""
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w)
        for o in on(w):
            if o['sort'] in ('door',): continue
            l, r, y0, y1 = o['c'] - o['w'] / 2 + .018, o['c'] + o['w'] / 2 - .018, FL + o['y0'] + .014, FL + o['y1'] - .018; ins = -.055
            if o['sort'] == 'plywood':
                s.m(PLY, '#a08a68', wear=.0); s.board(pt(o['c'] - .02, y0 - .12, .062), pt(o['c'] + .015, y1 + .14, .062), 1.24, .016, up=n, seg=6); s.m(TIN, '#8a7a68', .8, .5)
                for q in (-.55, .55):
                    for e in (0, .33, .66, 1): s.push(pt(o['c'] + q, y0 - .06 + e * 1.3, .072)); s.cushion((0, 0, 0), (.016, .016, .016), n=3); s.pop()
                continue
            two = [(l, r)] if r - l < 1.3 else [(l, (l + r) / 2 - .02), ((l + r) / 2 + .02, r)]
            if len(two) > 1: s.m(WOOD, WHITE, wear=.4, kind='paint'); s.board(pt((l + r) / 2, y0, ins), pt((l + r) / 2, y1, ins), .06, .09, up=n, seg=5)
            for a, b in two:
                yb = y0 if o['sort'] != 'aircon' else y0 + .50; s.m(TIN, '#a9aaa4', .8, .6)
                for q in (a + .012, b - .012): s.board(pt(q, yb, ins), pt(q, y1, ins), .024, .05, up=n, seg=3)
                for q in (yb + .012, y1 - .012): s.board(pt(a, q, ins), pt(b, q, ins), .024, .05, up=n)
                k = max(3, int((y1 - yb) / .105)); st = (y1 - yb - .05) / k; ang = rng.uniform(.30, .75); side = al @ np.cross(V(0, 1, 0), n)
                for i in range(k):
                    if o['id'] == 'south2' and i == 6: continue                                       # (one slat is missing)
                    an = ang + rng.normal(0, .03) + (.5 if o['id'] == 'south1' and i == 3 else 0); c = pt(0, yb + .03 + (i + .5) * st, ins); u = V(0, 1, 0) * math.cos(an) - n * math.sin(an) * -1; u = V(0, 1, 0) * math.cos(an) + n * -math.sin(an); g.m(CONC, '#a9b8b0', .1, kind='glass'); p0 = c + al * (a + .03) - u * st * .53; g.rect(p0 if side > 0 else p0 + al * (b - a - .06), al * (b - a - .06) * side, u * st * 1.06, 6, 1)
                    s.m(TIN, '#a9aaa4', .8, .6); [s.board(c + al * q - u * st * .45, c + al * q + u * st * .45, .02, .012, up=al) for q in (a + .03, b - .03)]
            if o['sort'] == 'aircon':
                c = o['c']; y = y0 + .25; s.m(TIN, '#b9b2a0', .9, .1, wear=.25, kind='rust'); s.push(pt(c, y, 0)); W, Hh = .66, .44
                s.board((-W / 2, 0, .23), (W / 2, 0, .23), Hh, .50, up=(0, 0, 1), ch=.012); out_, s = s, inn; s.push(pt(c, y, 0)); s.m(CONC, '#c3bba4', .7); s.board((-W / 2, 0, -.16), (W / 2, 0, -.16), Hh, .28, up=(0, 0, 1), ch=.012, seg=4); s.m(PLY, '#6d6455'); s.board((-W / 2 - .15, 0, -.05), (-W / 2, 0, -.05), .48, .012, up=(0, 0, 1)); s.board((W / 2, 0, -.05), (W / 2 + .15, 0, -.05), .48, .012, up=(0, 0, 1)); s = out_; s.m(TIN, '#6d6a60', .9, .2)
                for i in range(13): s.board((-.29, -.17 + i * .028, .487), (.29, -.17 + i * .028, .487), .018, .006, up=(0, .5, 1), ends=False); inn.m(CONC, '#5d574b', .8); inn.board((-.20, -.15 + i * .022, -.306), (.29, -.15 + i * .022, -.306), .013, .006, up=(0, .5, -1), ends=False)
                inn.m(CONC, '#2b2926', .6); [inn.lathe([(0, 0), (.022, 0), (.02, .018), (0, .018)], 12, at=(-.26, q, -.302), R=RX(-90)) for q in (.1, .03)]; inn.pop(); s.pop(); s.m(TIN, '#7d6c5c', .9, .5, wear=.7, kind='rust')
                for q in (-.25, .25): s.board(pt(c + q, y - .23, .44), pt(c + q, y - .62, .03), .03, .004, up=al)

def frame_under(s):
    st = L['stilts']; s.m(CONC, '#a59d8f')
    for x in st['x']:
        for z in st['z']:
            if z < -5 and x == 0: pass
            h = st['half']; s.m(CONC, '#a59d8f', wear=rng.random() * .5); s.board((x, -.3, z), (x, FL - .52, z), 2 * h, 2 * h, up=(0, 0, 1), ch=.018, seg=9)
    for x in st['x']: s.m(WOOD, GREY); s.board((x, FL - .40, -6.75), (x, FL - .40, 4.3), .15, .23, seg=16)
    for i in range(19): z = -6.65 + i * .605; s.m(WOOD, '#84796a'); s.board((-3.2, FL - .19, z), (3.2, FL - .19, z), .045, .19, seg=10)
    for a, b in (((-3.0, .5, 4.15), (0, 2.1, 4.15)), ((3.0, .5, -4.15), (3.0, 2.1, -1.4)), ((-3.0, 2.1, -1.4), (-3.0, .5, 1.4)), ((0, .6, 1.4), (0, 2.1, 4.15))): s.m(WOOD, GREY); s.board(V(*a) + V(.0, 0, .17), V(*b) + V(0, 0, .17), .14, .035, up=(0, 0, 1) if a[2] == b[2] else (1, 0, 0), seg=4)
    s.m(PLY, '#6b5d4a'); s.rect((-3.2, FL - .095, -4.3), (6.4, 0, 0), (0, 0, 8.6), 22, 30)
    # pipes, wires, meter
    s.m(CONC, '#c9c6bc', .5); s.tube([(2.2, FL - .1, 3.1), (2.2, FL - .75, 3.1), (2.2, FL - .85, 2.6), (2.2, FL - .95, -1), (2.2, FL - 1.05, -1.1), (2.2, 0, -1.15)], .05, 10); s.m(TIN, '#9c8d6a', .8, .6); s.tube([(2.75, FL - .1, -1.3), (2.75, FL - .6, -1.3), (2.75, FL - .62, 2.1), (2.75, .3, 2.2)], .014, 6)

def roof(s, tarp, new):
    Za, Zb = -7.05, 4.78; e = 3.80; prof = []
    n = int((Zb - Za) / .30)
    for i in range(n + 1): z = Za + i * (Zb - Za) / n; prof += [(z - .022, 0), (z, .02), (z + .022, 0)]
    prof = np.array(prof); prof[:, 0] = np.clip(prof[:, 0], Za, Zb)
    for sg in (-1, 1):
        for a, b, up in ((0, 2.1, .012), (2.02, e, 0)):
            X = np.linspace(a, b, 6); P = np.zeros((len(prof), 6, 3)); bend = rng.normal(0, .004, (n + 1, 6))
            for i, (z, h) in enumerate(prof):
                for j, x in enumerate(X): lift = 0 if x < e - .01 else .012 * math.sin(z * 2.3) + (.05 if abs(z - 3.6) < .35 and sg < 0 else 0); P[i, j] = (sg * x, roofy(x) + h + up + bend[i // 3, j] + lift, z)
            uv = np.stack([np.repeat(prof[:, :1] + rng.random() * 2, 6, 1), np.repeat((X + sg * .7)[None], len(prof), 0)], 2); s.m(TIN, '#96948a', 1.0, .35, wear=.62, kind='rust'); W = np.zeros((len(prof), 6, 4)); W[:] = s.par; sheet = np.repeat(rng.uniform(-.28, .22, n + 2), 3)[:len(prof)]; W[..., 2] = np.clip(.52 + sheet[:, None] + (X / e)[None] * .16 + rng.normal(0, .03, (len(prof), 6)), 0, 1)
            s.grid(P, uv=uv, w=W, flip=sg > 0)
        s.m(WOOD, WHITE, wear=.42, kind='paint'); s.board((sg * (e - .02), roofy(e) - .08, Za + .03), (sg * (e - .02), roofy(e) - .08, Zb - .03), .15, .022, up=(sg, 0, 0), seg=14)
        for z in (Za + .02, Zb - .02): s.board((0, roofy(0) - .10, z), (sg * e, roofy(e) - .10, z), .17, .024, up=(0, 0, 1 if z > 0 else -1), seg=6)
    s.m(TIN, '#8f8c82', 1, .35, wear=.7, kind='rust'); s.board((-.075, roofy(0) + .005, Za), (-.075, roofy(0) + .005, Zb), .20, .006, up=(-.5, 1, 0), seg=16); s.board((.075, roofy(0) + .005, Za), (.075, roofy(0) + .005, Zb), .20, .006, up=(.5, 1, 0), seg=16)
    s.m(TIN, '#77736a', 1, .4, wear=.6, kind='rust'); s.tube([(2.2, 5.6, 3.3), (2.2, 6.42, 3.3)], .045, 10)
    # what one sees of it from below: boards on rafters, porch and eaves
    s.m(WOOD, '#8f8674'); 
    for sg in (-1, 1):
        for i in range(24): z = -7.0 + i * .51; q = 3.16 if Z0 < z < Z1 else .02; s.board((sg * q, roofy(q) - .12, z), (sg * 3.74, roofy(3.74) - .12, z), .045, .13, seg=6)
        for i in range(24):
            x = .08 + i * .158; xx = (x + .15); zz = [(Za + .02, Zb - .02)] if x > 3.1 else [(Za + .02, Z0 + .02), (Z1 - .02, Zb - .02)]
            for a, b in zz: s.m(WOOD, '#7d7466'); s.board((sg * (x + .07), roofy(x + .07) - .045, a), (sg * (x + .07), roofy(x + .07) - .045, b), .1785, .02, up=(sg * -.5, -1, 0), seg=max(2, int((b - a) / .6)))
def tarp(s):
    s.m(CLOTH, '#22639f', .9, wear=.22, kind='tarp'); A, B = 34, 30; P = np.zeros((A, B, 3)); r = np.random.default_rng(4)
    for i in range(A):
        for j in range(B): z = -1.55 + i / (A - 1) * 3.7; x = -.55 + j / (B - 1) * 3.35; rib = .022 * max(0, 1 - abs(((z + 7.05) % .3) - .15 if False else min((z + 7.05) % .30, .30 - (z + 7.05) % .30)) / .05); wr = .010 * math.sin(z * 9 + x * 3.1) * math.sin(x * 4 + 1) + .008 * math.sin(z * 21 + x * 7) + .012 * abs(math.sin(z * 3.3 - x * 2.2)); P[i, j] = (x, roofy(x) + .022 + rib + wr + (.03 if j == B - 1 and 8 < i < 15 else 0), z + .03 * math.sin(x * 5))
    s.grid(P, flip=True, two=False); s.m(WOOD, '#b09a72')
    for z in (-1.45, .35, 2.05): s.board((-.5, roofy(-.5) + .065, z), (-.02, roofy(0) + .07, z), .06, .022, seg=2); s.board((.03, roofy(0) + .07, z), (2.75, roofy(2.75) + .075, z + rng.uniform(-.08, .08)), .06, .022, seg=5)
    s.m(CLOTH, '#cfc6ae', kind='plain'); s.tube([(2.6, roofy(2.6) + .06, 1.0), (3.4, roofy(3.4) + .05, 1.35), (3.82, roofy(3.82) - .02, 1.5), (3.84, 4.9, 1.52), (3.5, 4.35, 1.5)], .006, 5)
    s.model('old_tyre', (1.7, roofy(1.7) + .16, .9), k=1., tris=700, R=RZ(-26.5) @ RX(90)); s.model('old_tyre', (2.35, roofy(2.35) + .16, -.7), k=.95, tris=700, R=RZ(-26.5) @ RX(90))

def sag(x, z): return -.055 * max(0, min(1, (x * -1 - .2) / 3)) * max(0, min(1, (-4.6 - z) / 2)) - .012 * math.sin(x * 1.7 + 1) * (1 if z < -4.4 else 0)
def porch(s, new):
    """planks, posts, rail, stair; new = mended"""
    x0, z0, x1, z1 = L['porch']; g = (lambda x, z: 0) if new else sag; n = int((x1 - x0) / .142); r = np.random.default_rng(12)
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n; far = -5.42 if x > 3.3 else z1 - .005; fresh = new and r.random() < .5
        if not new and i in (9,): s.m(PLY, '#a88f68'); s.board((x, FL - .018, z0), (x, FL - .018, far), .138, .03, seg=4); continue
        s.m(WOOD, '#c7a878' if fresh else '#8d8474' if new else ['#857c6e', '#7b7264', '#958a79', '#8a8f86'][r.integers(4)], wear=.8); a = z0 - r.uniform(0, .03); mid = (a + far) / 2; s.board((x, FL - .018 + g(x, a), a), (x, FL - .018 + g(x, mid), mid), .134, .03, seg=4); s.board((x, FL - .018 + g(x, mid), mid), (x, FL - .018 + g(x, far), far), .134, .03, seg=4)
    for z in (-6.55, -5.45): s.m(WOOD, GREY); s.board((3.0, FL - .14, z), (4.5, FL - .14, z), .06, .19, seg=4)
    s.m(CONC, '#a59d8f'); [s.board((4.35, -.3, z), (4.35, FL - .23, z), .16, .16, up=(0, 0, 1), seg=8) for z in (-6.55, -5.45)]
    # posts, rail
    P = [(-3.12, -6.65), (-.05, -6.65), (3.12, -6.65)]
    for i, (x, z) in enumerate(P): s.m(WOOD, WHITE, wear=.36 if not new else .06, kind='paint'); s.board((x, FL + g(x, z), z), (x + (0 if new else [.05, -.02, .02][i]), roofy(x) - .19, z), .09, .09, up=(0, 0, 1), seg=8, ch=.008)
    s.m(WOOD, WHITE, wear=.5, kind='paint'); s.board((-3.7, roofy(3.2) - .16, -6.65), (3.7, roofy(3.2) - .16, -6.65), .07, .14, seg=10)
    def rail(a, b, gone=(), m=None):
        a, b = V(*a), V(*b); l = np.linalg.norm(b - a); k = int(l / .125); s.m(WOOD, WHITE, wear=.34 if not new else .06, kind='paint')
        lift = lambda p: V(0, g(p[0], p[2]), 0); s.board(a + V(0, .92, 0) + lift(a), b + V(0, .92, 0) + lift(b), .09, .035, seg=6); s.board(a + V(0, .12, 0) + lift(a), b + V(0, .12, 0) + lift(b), .035, .07, seg=6)
        for i in range(1, k):
            if i in gone and not new: continue
            p = a + (b - a) * i / k + lift(a + (b - a) * i / k); ti = V(*(r.normal(0, .010, 3) * (0 if new else 1))) + (V(.07, 0, .02) if not new and i in (min(gone, default=99) - 1,) else 0); s.board(p + V(0, .13, 0), p + V(0, .905, 0) + ti, .032, .032, up=(0, 0, 1), ch=.004)
    rail((-3.1, FL, -6.65), (-.1, FL, -6.65), (9, 10, 11)); rail((0, FL, -6.65), (3.08, FL, -6.65), (18,)); rail((3.16, FL, -6.65), (4.42, FL, -6.65)); rail((-3.14, FL, -6.6), (-3.14, FL, -4.42), (5, 6)); rail((4.44, FL, -6.6), (4.44, FL, -5.48))
    if not new: s.m(CLOTH, '#3a78a8'); s.tube([(-1.95, FL + .62, -6.67), (-1.7, FL + .5, -6.70), (-1.42, FL + .47, -6.69), (-1.2, FL + .60, -6.67)], .008, 5)
    # the stair: two strings, treads; one of them new
    t = L['stair']; N = t['steps']; ru = (t['foot'] - t['top']) / N; ri = FL / N; ang = V(0, -FL, t['foot'] - t['top'])
    for x in (t['x0'] + .02, t['x1'] - .02): s.m(WOOD, GREY); s.board((x, FL - .16, t['top'] - .02), (x, -.02, t['foot'] - .2), .05, .27, up=(0, 1, 0), seg=10)
    for i in range(1, N):
        y, z = FL - i * ri, t['top'] + (i - .5) * ru; fresh = i == 6 or new and i % 3 == 0; s.m(PLY if fresh else WOOD, '#d0ae76' if fresh else ['#837a6b', '#8d8475', '#776e60'][r.integers(3)], wear=.7); tl = 0 if new or fresh else r.normal(0, .008); s.board((t['x0'] - .02, y - .018 + tl, z), (t['x1'] + .02, y - .018 - tl, z), ru + .02, .036, seg=4)
    s.m(WOOD, WHITE, wear=.40 if not new else .08, kind='paint'); x = t['x1'] + .02
    for i in (0, 5, 10, 14): y, z = FL - i * ri, t['top'] + i * ru; s.board((x, y - .15, z), (x + (0 if new else .02), y + .93, z), .075, .075, up=(0, 0, 1), seg=3)
    s.board((x + .01, FL + .95, t['top']), (x + .01, ri + .95, t['foot'] - ru), .09, .035, seg=8); s.board((x + .01, FL + .50, t['top']), (x + .01, ri + .50, t['foot'] - ru), .07, .03, seg=8, up=(1, 0, 0)); s.m(CONC, '#a59d8f'); s.board((t['x0'] - .1, .0, t['foot'] + .15), (t['x1'] + .1, .0, t['foot'] + .15), .8, .09, seg=4)

def room(s):
    """what one sees from inside"""
    C = .15; Y0 = FL; WALL, CEIL = '#cfc39c', '#cdc6b2'
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w, True); a, b = (-IZ, IZ) if w[0] == 'x' else (-IX, IX); ops = on(w); m = -n; side = al @ np.cross(V(0, 1, 0), m); s.m(PANEL, WALL)
        # one net of corners round the holes (in pieces, the light of each was evened out for itself and the seams showed)
        lines = lambda lo, hi, ks: np.concatenate([np.linspace(p, q, max(1, round((q - p) / C)) + 1)[:-1] for p, q in zip(ks, ks[1:])] + [[hi]])
        Sx = lines(a, b, sorted({a, b, *[o['c'] + k * o['w'] / 2 for o in ops for k in (-1, 1)]})); Sy = lines(Y0, YW, sorted({Y0, YW, *[FL + o[k] for o in ops for k in ('y0', 'y1') if o[k] > 0]})); P = np.array([[pt(q, y) for y in Sy] for q in Sx]); T = np.array([[(q * side, y) for y in Sy] for q in Sx]); nb = len(Sy); F = []
        for i in range(len(Sx) - 1):
            for j in range(nb - 1):
                c, y = (Sx[i] + Sx[i + 1]) / 2, (Sy[j] + Sy[j + 1]) / 2 - FL
                if any(abs(c - o['c']) < o['w'] / 2 and o['y0'] < y < o['y1'] for o in ops): continue
                q = i * nb + j; F += [(q, q + nb, q + 1), (q + 1, q + nb, q + nb + 1)] if side > 0 else [(q, q + 1, q + nb), (q + 1, q + nb + 1, q + nb)]
        s.raw(P.reshape(-1, 3), np.repeat([m], len(Sx) * nb, 0), T.reshape(-1, 2), F)
        if w[0] == 'z':        # the gable
            nu = 54; S = np.linspace(-IX, IX, nu + 1); P = np.array([[pt(q, YW + f * (6.85 - .5 * abs(q) - YW)) for f in np.linspace(0, 1, 10)] for q in S]); T = P[..., [0, 1]]; s.grid(P, uv=T, N=np.broadcast_to(m, P.shape)); F = s.f[-1]; p = s.p[-1]; o = s.nv - len(p); e = F[len(F) // 2] - o; nn = np.cross(p[e[1]] - p[e[0]], p[e[2]] - p[e[0]]); s.f[-1] = F if nn @ m > 0 else F[:, ::-1]
        for o in ops:          # casings
            l, r, y0, y1 = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2, FL + o['y0'], FL + o['y1']; s.m(WOOD, '#d4cdb6', wear=.2, kind='paint'); k = m * .012
            for q in (l - .04, r + .04): s.board(pt(q, y0, 0) + k, pt(q, y1 + .08, 0) + k, .08, .018, up=m, seg=6)
            s.board(pt(l - .08, y1 + .04, 0) + k * 1.2, pt(r + .08, y1 + .04, 0) + k * 1.2, .08, .02, up=m, seg=4)
            if o['sort'] != 'door': s.board(pt(l - .09, y0 - .012, 0) + m * .02, pt(r + .09, y0 - .012, 0) + m * .02, .10, .022, seg=5)
            if o['sort'] == 'plywood': s.m(PLY, '#8d7859'); s.rect(pt(l if side > 0 else r, y0, .05), al * (r - l) * side, V(0, y1 - y0, 0), 8, 9)
    s.m(PANEL, CEIL)
    for sg in (-1, 1): s.rect((0, 6.85, IZ if sg > 0 else -IZ), (0, 0, -2 * IZ * sg), (IX * sg, -.5 * IX, 0), 56, 22, swap=True)
    s.m(WOOD, '#c9c1aa', wear=.15, kind='paint')
    for i in range(13):
        z = -4.05 + i * .675
        for sg in (-1, 1): s.board((sg * .03, 6.80, z), (sg * 3.08, 6.85 - .5 * 3.08 - .05, z), .05, .10, seg=14)
        if i % 3 == 1: s.board((-1.5, 6.03, z), (1.5, 6.03, z), .045, .14, seg=14)
    s.board((0, 6.78, -4.2), (0, 6.78, 4.2), .05, .16, seg=40)
    s.m(FLOOR, '#8a6f50', 1.15); s.rect((-IX, FL, IZ), (2 * IX, 0, 0), (0, 0, -2 * IZ), 42, 56, swap=True)
    # linoleum in the kitchen, its edge worn through
    s.m(LINO, '#a08a5c', 1.05); s.rect((.98, FL + .004, 1.65), (2.12, 0, 0), (0, 0, -5.85), 14, 60, f=lambda P: P + np.stack([.05 * np.sin(P[..., 2] * 5) * (P[..., 0] < 1.0) + .03 * np.sin(P[..., 2] * 17) * (P[..., 0] < 1.0), .006 * (P[..., 0] < 1.0) * (np.sin(P[..., 2] * 3) > .6), 0 * P[..., 0]], 2)); s.m(TIN, '#a9a694', .7, .7); s.board((.88, FL + .006, -4.2), (1.83, FL + .006, -4.2), .10, .012)
    s.m(WOOD, '#c4bb9f', wear=.3, kind='paint')
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w, True); a, b = (-IZ, IZ) if w[0] == 'x' else (-IX, IX)
        for i, j, q, r in cut(a, b, FL, FL + .02, on(w)): s.board(pt(i, FL + .055, -.009), pt(j, FL + .055, -.009), .11, .018, up=-n, seg=max(2, int((j - i) / .2)))
    # bathroom: two thin walls and a lid that is used as a loft
    bx_, bz = L['bath']['x'], L['bath']['z']; h = 2.36; o = OP['bath']; l, r = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2; s.m(PANEL, WALL)
    for i, j, q, e in cut(bz - .1, IZ, FL, FL + h, [o]): nu, nv = max(1, round((j - i) / C)), max(1, round((e - q) / C)); s.m(PANEL, WALL); s.rect((bx_, q, i), (0, 0, j - i), (0, e - q, 0), nu, nv, uv0=(i, q)); s.m(PANEL, '#a9bdb0'); s.rect((bx_ + .1, q, j), (0, 0, i - j), (0, e - q, 0), nu, nv, uv0=(i, q))
    s.m(PANEL, WALL); s.rect((IX, FL, bz - .1), (bx_ - IX, 0, 0), (0, h, 0), 16, 20); s.m(TILE, '#c9cdc4'); s.rect((bx_ + .1, FL, bz), (IX - bx_ - .1, 0, 0), (0, 1.5, 0), 15, 13); s.m(PANEL, '#a9bdb0'); s.rect((bx_ + .1, FL + 1.5, bz), (IX - bx_ - .1, 0, 0), (0, h - 1.5, 0), 15, 8)
    s.m(TILE, '#c9cdc4'); s.rect((IX - .006, FL, bz), (0, 0, IZ - bz), (0, 1.5, 0), 21, 13); s.rect((IX, FL, IZ - .006), (bx_ + .1 - IX, 0, 0), (0, 2.0, 0), 15, 17); s.m(LINO, '#9fa59a'); s.rect((bx_ + .1, FL + .005, IZ), (IX - bx_ - .1, 0, 0), (0, 0, bz - IZ), 15, 21); s.m(PLY, '#b3a284'); s.rect((bx_, FL + h, IZ), (IX - bx_, 0, 0), (0, 0, bz - .1 - IZ), 16, 22); s.m(PLY, '#c7c0ac'); s.rect((bx_ + .1, FL + h - .02, bz), (IX - bx_ - .1, 0, 0), (0, 0, IZ - bz), 15, 21)
    s.m(WOOD, '#d4cdb6', wear=.25, kind='paint'); s.board((bx_, FL + h + .02, bz - .1), (bx_, FL + h + .02, IZ), .06, .09, seg=16); s.board((bx_ - .02, FL + h + .02, bz - .1), (IX, FL + h + .02, bz - .1), .06, .09, seg=12)
    for q in (l - .04, r + .04): s.board((bx_ - .01, FL, q), (bx_ - .01, FL + 2.13, q), .08, .02, up=(-1, 0, 0), seg=6)
    s.board((bx_ - .012, FL + 2.09, l - .08), (bx_ - .012, FL + 2.09, r + .08), .08, .022, up=(-1, 0, 0), seg=4); s.board((bx_ + .05, FL, l + .006), (bx_ + .05, FL + 2.05, l + .006), .11, .014, up=(0, 0, 1), seg=6); s.board((bx_ + .05, FL, r - .006), (bx_ + .05, FL + 2.05, r - .006), .11, .014, up=(0, 0, -1), seg=6); s.board((bx_ + .05, FL + 2.044, l), (bx_ + .05, FL + 2.044, r), .11, .014, up=(0, -1, 0), seg=4)

def doors():
    """leaves, each about its own hinge: name -> (mesh, where the hinge is)"""
    out = {}; f = OP['front']; hx, hz = L['doors'][0]['hinge']
    d = H(True); w, h = .925, 2.035; d.m(WOOD, CORAL, wear=.34, kind='paint')      # six panels are painted wood; upper glass with a crack
    for x in (-.06, -w + .06): d.board((x, .012, 0), (x, h, 0), .12, .038, up=(0, 0, 1), seg=8)
    for y, t in ((.11, .22), (.92, .14), (h - .06, .12)): d.board((-.12, y, 0), (-w + .12, y, 0), t, .036, up=(0, 0, 1), seg=4)
    d.board((-w / 2, .2, 0), (-w / 2, .86, 0), w - .22, .016, up=(0, 0, 1), seg=4); d.board((-w / 2, .98, 0), (-w / 2, 1.93, 0), .03, .03, up=(0, 0, 1), seg=4); d.board((-.12, 1.45, 0), (-w + .12, 1.45, 0), .03, .03, up=(0, 0, 1), seg=3); d.m(TIN, '#a08a55', .6, .8); 
    for z in (-1, 1): d.lathe([(0, 0), (.026, 0), (.026, .006), (.010, .012), (.010, .035), (.026, .045), (.028, .062), (.018, .074), (0, .076)], 14, at=(-w + .065, .95, .019 * z), R=RX(90 * z))
    out['door_front'] = (d, (hx, FL, hz)); g = H(); g.m(CONC, '#a9b8b0', .1, kind='glass'); g.rect((-w + .11, .98, 0), (w - .22, 0, 0), (0, .95, 0), 4, 4); out['door_glass'] = (g, (hx, FL, hz))
    d = H(); d.m(WOOD, WHITE, wear=.36, kind='paint')
    for x in (-.045, -w + .045): d.board((x, .02, 0), (x, h - .01, 0), .09, .026, up=(0, 0, 1), seg=8)
    for y, t in ((.10, .16), (1.0, .08), (h - .055, .09)): d.board((-.09, y, 0), (-w + .09, y, 0), t, .024, up=(0, 0, 1), seg=4)
    d.m(TIN, '#6d6558', .9, .6); d.tube([(-w + .05, .98, -.02), (-w + .05, .99, -.05), (-w + .05, 1.10, -.05), (-w + .05, 1.11, -.02)], .006, 6); out['door_screen'] = (d, (hx, FL, hz - .10)); g = H(); g.m(CLOTH, '#5b5f5c', kind='screen'); g.rect((-.07, .17, .0), (-w + .14, 0, 0), (0, .80, 0), 6, 6)
    bend = lambda P: P + np.stack([0 * P[..., 0], 0 * P[..., 0], -.09 * np.exp(-((P[..., 0] + .66) ** 2 + (P[..., 1] - 1.10) ** 2) / .02)], 2); g.rect((-.07, 1.03, .0), (-w + .14, 0, 0), (0, .92, 0), 14, 14, f=bend); out['door_mesh'] = (g, (hx, FL, hz - .10))
    d = H(True); hx, hz = L['doors'][1]['hinge']; d.m(WOOD, '#c9c2ac', wear=.12, kind='paint'); d.board((.05, .01, -.47), (.05, 2.03, -.47), .925, .034, up=(1, 0, 0), seg=14)
    for y0, y1 in ((.2, .85), (1.02, 1.85)):
        for z in (-.25, -.69): d.board((.05 - .018, y0, z), (.05 - .018, y1, z), .30, .006, up=(-1, 0, 0), seg=5); d.board((.05 + .018, y0, z), (.05 + .018, y1, z), .30, .006, up=(1, 0, 0), seg=5)
    d.m(TIN, '#a08a55', .6, .8); [d.lathe([(0, 0), (.024, 0), (.010, .01), (.010, .03), (.026, .045), (.018, .066), (0, .068)], 12, at=(.05 + .017 * z, .95, -.87), R=RZ(-90 * z)) for z in (-1, 1)]; out['door_bath'] = (d, (hx, FL, hz)); return out
