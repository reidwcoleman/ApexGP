"""The house itself: piles and frame, lap siding, windows, the gable to the lane, roofs, porch, stair, the room's inner skin.
Every mark has its cause: sun from above and the south-west, water running down, salt at ends and edges, hands and feet."""
from base import *
FL = L['floor']; YW = FL + L['wall']; X1, Z0, Z1 = L['out'][2], L['out'][1], L['out'][3]; IX, IZ = L['in'][2], L['in'][3]
TRIM, GREY, SILVER = '#c9c4b8', '#8b8479', '#948d80'
OP = {o['id']: o for o in L['openings']}; roofy = lambda x: 7.03 - .5 * abs(x)
EAVE, GZ0, GZ1 = 4.0, -5.07, 5.07          # (the main roof: .75 beyond the walls)
POR = (-3.55, 4.65, -7.15, Z0)              # (the porch's own flatter roof)
porchy = lambda z: 4.90 + .24 * (z - POR[2]) / (POR[3] - POR[2])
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
def vnoise(x, y, seed=0):
    """smooth noise -1..1 on a grid of one unit; x, y may be arrays"""
    x, y = np.asarray(x, float), np.asarray(y, float); i, j = np.floor(x), np.floor(y); f, g = x - i, y - j; f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    h = lambda a, b: (np.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453) % 1.0
    return (h(i, j) * (1 - f) * (1 - g) + h(i + 1, j) * f * (1 - g) + h(i, j + 1) * (1 - f) * g + h(i + 1, j + 1) * f * g) * 2 - 1
smooth01 = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
def face_to(s, d):
    """the last piece's faces and normals turned toward d"""
    p, f = s.p[-1], s.f[-1]; t = f - (s.nv - len(p)); d = np.asarray(d, float); nf = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]).sum(0)
    if nf @ d < 0: s.f[-1] = f[:, ::-1]
    if s.n[-1].sum(0) @ d < 0: s.n[-1] = -s.n[-1]
def nail(s, p, n, r=.0055, col='#3a2a20'):
    """a nail head standing a hair out of a board"""
    p, n = np.asarray(p, float), unit(np.asarray(n, float)); a = unit(np.cross(n, V(0, 1, 0) if abs(n[1]) < .9 else V(1, 0, 0))); b = np.cross(n, a); old = (s.lay, s.tint, s.par); s.m(TIN, col, .9, .3)
    q = np.array([p + a * r, p + b * r, p - a * r, p - b * r, p + n * r * .45]); s.raw(q, [unit(n + (v - p) / r * .5) for v in q[:4]] + [n], np.zeros((5, 2)), [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]); s.lay, s.tint, s.par = old

# ------------------------------------------------------------------ the walls
ROW = .137
PINK, PINKSUN = lin('#cdada1'), lin('#e0cfc3')
SPRAY = np.load(SRC + 'build/spray.npy'); SP = (-.76, 2.58, 3.28, .62)      # (the words painted on the lane gable: from x, from y, width, height; pics.py lettering())
SIGN = []      # (the boards of that gable the words cross, as siding() lays them; words() puts the paint on)
SUNW = {'x-': 1.0, 'z+': .7, 'z-': .5, 'x+': .0}
NEWBOARD = {('z+', 11, 0), ('x-', 9, 1), ('x+', 2, 1), ('z-', 15, 0), ('x-', 2, 2)}      # (five boards replaced by bare newer wood)
LEAKS = [(1.62, 6.3, 3.55, .10, .34), (-2.95, 5.35, 4.05, .06, .25)]                  # (two places the roof lets the rain down the lane gable)

def wallcolour(w, e, y, row, seed):
    """the paint's colour at places e along wall w, height y: chalked pink, bleached where the sun has had it, water-marked"""
    bleach = SUNW[w] * smooth01((y - 2.9) / 1.8) + .22 * SUNW[w]; bleach = np.clip(bleach + .22 * vnoise(e * .9, y * .9, 3), 0, 1)
    C = PINK[None] + (PINKSUN - PINK)[None] * bleach[:, None]; C = C * (1 + .055 * vnoise(e / 1.5, y / .9, 5) + .03 * vnoise(e / .37, y / .3, 8))[:, None]
    mouldy = smooth01((2.95 - y) / .5) * (.6 + .4 * vnoise(e / .23, y / .11, 2)); C = C * (1 - mouldy[:, None] * (1 - V(.80, .84, .74)))      # (the lowest boards stay damp)
    for o in on(w):          # water off the ends of every sill
        if o['sort'] == 'door': continue
        sill = FL + o['y0']
        for k in (-1, 1):
            x = o['c'] + k * (o['w'] / 2 + .09) + .012 * np.sin(y * 11 + o['c'] * 3); run = np.exp(-((e - x) / .028) ** 2) * smooth01((y - (sill - .95)) / .7) * (y < sill - .01); C = C * (1 - run[:, None] * (1 - V(.82, .80, .76)))
    if w == 'z+':
        for x, top, bot, wd, k in LEAKS:
            x_ = x + .035 * np.sin(y * 4.3 + x) + .015 * np.sin(y * 13); wide = wd * (1 + .7 * smooth01((top - y) / (top - bot))); d = np.abs(e - x_) / wide
            body = smooth01((1.25 - d) * 1.6) * smooth01((top - y) * 4) * smooth01((y - bot) / .5); ring = np.exp(-((d - 1.0) / .22) ** 2) * (y < top) * smooth01((y - bot) / .5); a = k * (body * .7 + ring * .55); C = C * (1 - a[:, None] * (1 - V(.50, .44, .34)))
        x = OP['bedwin']['c']; rust = np.zeros(len(e))          # the air conditioner drips rust from its bracket
        for dx, wd, long in ((-.29, .035, 1.05), (.27, .028, .75), (-.05, .09, .42)):
            d = (e - x - dx - .02 * np.sin(y * 9 + dx * 30)) / wd; rust = np.maximum(rust, np.exp(-d * d) * smooth01((y - (3.66 - long)) / long) * (y < 3.70))
        C = C * (1 - .72 * rust[:, None]) + lin('#8a5436') * .72 * rust[:, None]
    return np.clip(C / MEAN[SIDING], 0, 4)

def wallwear(w, e, y, row, c0, c1, base):
    """how much paint has gone, and why: at the butt joints, under the sills, on the lowest boards. The middle of a wall is still nine tenths painted (the shader adds the nail lines)"""
    wear = base + [.50, .36, .22, .10][row] * np.ones(len(e)) if row < 4 else np.full(len(e), base)
    d = np.minimum(e - c0, c1 - e); wear = wear + .68 * np.exp(-(d / .09) ** 2)          # salt gets in at the butt joints
    for o in on(w):
        if o['sort'] == 'door': continue
        sill = FL + o['y0']; inw = smooth01((o['w'] / 2 + .2 - np.abs(e - o['c'])) / .15); wear = wear + .46 * inw * smooth01((y - (sill - .6)) / .5) * (y < sill + .02)
    if w == 'z+': wear = wear + .07 * smooth01((y - YW + .2) / .5) * (.7 + .3 * vnoise(e, y * 2, 4))       # (the gable to the south takes the weather)
    wear = wear + .02 * (w in ('x-', 'z-')) + .30 * np.clip(vnoise(e / .85, y / .5, 9 + len(w)) - .62, 0, 1) - .03 * smooth01((y - (YW - .45)) / .4) * (w[0] == 'x')
    if w == 'z+':          # (whoever painted the words scraped and primed first: the boards under them are whole)
        k = smooth01((SP[2] / 2 + .25 - np.abs(e - SP[0] - SP[2] / 2)) / .2) * smooth01((SP[3] / 2 + .14 - np.abs(y - SP[1] - SP[3] / 2)) / .1); wear = wear * (1 - k) + .01 * k
    return np.clip(wear, .004, .85)

def words(s):
    """the paint of the words, 2 mm proud of the boards it crosses: each board its own piece, so the letters break where the boards lap, as paint does"""
    pt, al, n = frame('z+'); side = al @ np.cross(V(0, 1, 0), n); sh, sw = SPRAY.shape
    def mask(e, y):
        u = np.clip((e - SP[0]) / SP[2] * sw - .5, 0, sw - 1.001); v = np.clip((1 - (y - SP[1]) / SP[3]) * sh - .5, 0, sh - 1.001); i, j = u.astype(int), v.astype(int); f, g = u - i, v - j
        m = SPRAY[j, i] * (1 - f) * (1 - g) + SPRAY[j, i + 1] * f * (1 - g) + SPRAY[j + 1, i] * (1 - f) * g + SPRAY[j + 1, i + 1] * f * g
        return np.where((e >= SP[0]) & (e <= SP[0] + SP[2]) & (y >= SP[1]) & (y <= SP[1] + SP[3]), m, 0)
    nn = unit(n + V(0, .14, 0)); s.m(SIDING, '#33222a', .8); faces = 0
    for bd in SIGN:
        y, c0, c1, a, b, lift, bow, sagrow, o, row, f0, f1, i, j = (bd[k] for k in ('y', 'c0', 'c1', 'a', 'b', 'lift', 'bow', 'sagrow', 'o', 'row', 'f0', 'f1', 'i', 'j'))
        lo, hi = max(i, SP[0]), min(j, SP[0] + SP[2])
        if hi - lo < .02: continue
        E = np.linspace(lo, hi, max(1, int(np.ceil((hi - lo) / .016))) + 1); Fr = np.linspace(f0, f1, max(1, int(np.ceil((f1 - f0) * ROW / .017))) + 1)
        sag = lambda e: sagrow * np.sin(np.pi * np.clip((e - a) / (b - a), 0, 1)) * 2
        M = np.array([mask(E, y + f * ROW + sag(E)) for f in Fr])          # [row, column]
        if M.max() < .5: continue
        keys, pts, F = {}, [], []
        def v(key, e, f):
            if key not in keys: keys[key] = len(pts); pts.append((e, f))
            return keys[key]
        def quad(c0_, r, c1_): F.extend(((v((r, c0_), E[c0_], Fr[r]), v((r, c1_), E[c1_], Fr[r]), v((r + 1, c0_), E[c0_], Fr[r + 1])), (v((r, c1_), E[c1_], Fr[r]), v((r + 1, c1_), E[c1_], Fr[r + 1]), v((r + 1, c0_), E[c0_], Fr[r + 1]))))
        for r in range(len(Fr) - 1):
            run = None
            for c in range(len(E) - 1):
                cs = [(r, c), (r, c + 1), (r + 1, c + 1), (r + 1, c)]; val = [M[q] for q in cs]; ins = [q >= .5 for q in val]
                if all(ins):          # (full cells in a row are one strip)
                    if run is None: run = c
                    if c + 1 - run >= 6: quad(run, r, c + 1); run = None
                    continue
                if run is not None: quad(run, r, c); run = None
                if not any(ins): continue
                poly = []
                for k in range(4):
                    p, q = cs[k], cs[(k + 1) % 4]
                    if ins[k]: poly.append(v(p, E[p[1]], Fr[p[0]]))
                    if ins[k] != ins[(k + 1) % 4]:          # (where the rim crosses this side)
                        t_ = (.5 - val[k]) / (val[(k + 1) % 4] - val[k]); poly.append(v(('x', *sorted([p, q])), E[p[1]] + (E[q[1]] - E[p[1]]) * t_, Fr[p[0]] + (Fr[q[0]] - Fr[p[0]]) * t_))
                F.extend((poly[0], poly[k], poly[k + 1]) for k in range(1, len(poly) - 1))
            if run is not None: quad(run, r, len(E) - 1)
        e, f = (np.array(q) for q in zip(*pts)); t = (e - c0) / max(c1 - c0, .01); off = .019 * (1 - f) + .004 + (lift + bow * np.sin(np.pi * t)) * (1 - f) + .0022
        P = [pt(q, y + g * ROW + sag(q), h) for q, g, h in zip(e, f, off)]; T = np.stack([e / 1.6 + o, (row + .93 - .84 * f) / 6], 1); F = np.array(F); F = F if side > 0 else F[:, ::-1]
        W = np.zeros((len(e), 4)); W[:, 0] = .8; W[:, 3] = KIND['plain']; s.keep = True; s.raw(P, [nn] * len(e), T, F, col=np.repeat(s.tint[None], len(e), 0), w=W); s.keep = False; faces += len(F)
    print('words on the gable: triangles', faces)

def rake(y):
    """half the gable's width at height y, under the roof's slope"""
    return (7.0 - y) * 2 - .02

def siding(s):
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w); a, b = (Z0, Z1) if w[0] == 'x' else (-X1, X1); ops = on(w); y = FL - .34; rowi = 0; seed = 'x-x+z-z+'.index(w) // 2
        s.m(PLY, '#1f1c19', 1.2); sd = al @ np.cross(V(0, 1, 0), n); [s.rect(pt(i if sd > 0 else j, q), al * (j - i) * sd, V(0, r_ - q, 0)) for i, j, q, r_ in cut(a, b, FL - .3, YW, ops)]      # (tar paper behind: seen where a board is gone)
        if w[0] == 'z':
            tri = [pt(-X1 + .02, YW, 0), pt(X1 - .02, YW, 0), pt(0, 6.98, 0)]; s.raw(tri, [n] * 3, [(0, 0), (5, 0), (2.5, 1.4)], [(0, 1, 2) if sd > 0 else (0, 2, 1)])
        last = []
        while y < (YW - .02 if w[0] == 'x' else 6.9):
            y1 = y + ROW; A, B = a, b
            if w[0] == 'z' and y > YW - .2: h = min(X1, (7.0 - y1) * 2 - .02); A, B = -h, h
            if B - A < .1: break
            while True:
                cuts = [A]; q = A + rng.uniform(.9, 3.9)
                while q < B - .7: cuts.append(q); q += rng.uniform(2.4, 4.2)
                if all(abs(c - d) > .3 for c in cuts[1:] for d in last): break
            if w[0] == 'z' and y > YW - .3: h0 = min(X1, rake(y)); cuts[0] = -h0; B = h0          # (in the gable a board reaches as far as its lower edge does; its end is sawn to the slope of the roof, below)
            last = cuts[1:]; cuts.append(B); sagrow = rng.normal(0, .0028)
            for seg, (c0, c1) in enumerate(zip(cuts, cuts[1:])):
                tone = rng.uniform(.94, 1.065); base = .004 + .034 * rng.random() ** 2 + (.24 if rng.random() < .08 else 0); o = rng.random(); lift = rng.uniform(0, .004) + (.015 if rng.random() < .035 else 0); bow = rng.uniform(0, .006) * (rng.random() < .5); bare = (w, rowi, seg) in NEWBOARD; row = rng.integers(0, 6); warm = V(1, 1 + rng.normal(0, .012), 1 + rng.normal(0, .018))
                hole = [dict(c=c0 + (c1 - c0) * .63, w=.52, y0=y - FL - .01, y1=y1 - FL + .01)] if (w, rowi, seg) == ('x+', 6, 0) else []          # (a piece is broken out)
                for i, j, q, r in cut(c0 + .002, c1 - .002, y, y1, ops + hole):
                    if j - i < .02: continue
                    m = max(1, int(round((j - i) / .53))); xs = [np.linspace(i, j, m + 1), np.array([i + .05, j - .05, i + .17, j - .17])]          # (the last pair keeps an end's wear to its end: without it the corners carried it half a metre along the board)
                    S = np.unique(np.round(np.concatenate(xs), 4)); S = S[(S >= i - 1e-4) & (S <= j + 1e-4)]; f0, f1 = (q - y) / ROW, (r - y) / ROW; rows = np.array([f0, f1]); nr, ns = len(rows), len(S)
                    if w == 'z+' and r > SP[1] and q < SP[1] + SP[3] and j > SP[0] and i < SP[0] + SP[2]: SIGN.append(dict(y=y, c0=c0, c1=c1, a=a, b=b, lift=lift, bow=bow, sagrow=sagrow, o=o, row=row, f0=f0, f1=f1, i=i, j=j))
                    t = (S - c0) / max(c1 - c0, .01); ysag = sagrow * np.sin(np.pi * np.clip((S - a) / (b - a), 0, 1)) * 2
                    oo = lambda f: .019 * (1 - f) + .004 + (lift + bow * np.sin(np.pi * t)) * (1 - f)
                    P, N, T, E, Y = [], [], [], [], []; nn = unit(n + V(0, .14, 0)); side = al @ np.cross(V(0, 1, 0), n)
                    for f in rows:
                        o_ = oo(f); yy = y + f * ROW + ysag; hw = max(0, rake(y + f * ROW)); Sf = np.clip(S, -hw, hw) if w[0] == 'z' else S
                        for k in range(ns): P.append(pt(Sf[k], yy[k], o_[k])); N.append(nn)
                        T += list(np.stack([Sf / 1.6 + o, np.full(ns, (row + .93 - .84 * f) / 6)], 1)); E.append(Sf); Y.append(yy)
                    o0 = oo(f0)
                    U_ = sorted({0, ns - 1, *range(0, ns, 3)})
                    for k in U_: P.append(pt(S[k], y + f0 * ROW + ysag[k], o0[k])); N.append(V(0, -1, 0)); P.append(pt(S[k], y + f0 * ROW + ysag[k], 0)); N.append(V(0, -1, 0)); T += [(S[k] / 1.6 + o, (row + .95) / 6)] * 2
                    F = []
                    for rr in range(nr - 1):
                        for k in range(ns - 1): p0 = rr * ns + k; F += [(p0, p0 + 1, p0 + ns), (p0 + 1, p0 + ns + 1, p0 + ns)]
                    base_ = nr * ns
                    for k in range(len(U_) - 1): p0 = base_ + 2 * k; F += [(p0, p0 + 1, p0 + 2), (p0 + 2, p0 + 1, p0 + 3)]
                    F = np.array(F); Q = np.array(P); F = F[np.linalg.norm(np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]), axis=1) > 1e-7]; F = F if side > 0 else F[:, ::-1]          # (where the saw cut drew corners together no face is left)
                    if not len(F): continue
                    E = np.concatenate(E + [np.repeat(S[U_], 2)]); Y = np.concatenate(Y + [np.repeat((y + f0 * ROW + ysag)[U_], 2)])
                    if bare:
                        s.m(WOOD, '#a48e6c', 1.05); s.keep = False; TT = np.stack([np.array(T)[:, 1] * ROW * 6, np.array(T)[:, 0] * 1.6], 1); s.raw(P, N, TT, F)
                    else:
                        C = wallcolour(w, E, Y, rowi, seed) * tone * warm; C[base_:] *= .80
                        W = np.zeros((len(E), 4)); W[:, 0] = 1; W[:, 2] = wallwear(w, E, Y, rowi, c0, c1, base); W[:, 3] = KIND['paint']
                        s.m(SIDING, '#c2a095', 1, kind='paint'); s.keep = True; s.raw(P, N, T, F, col=C, w=W); s.keep = False
            y = y1; rowi += 1
    trim(s)

def trim(s):
    """corner boards, the band under the walls, casings, sills: painted once white, now bone"""
    for x in (-1, 1):
        for z, zz in ((Z0, -1), (Z1, 1)):
            s.m(WOOD, TRIM, wear=.42, kind='paint'); s.board((x * (X1 + .036), FL - .37, z - zz * .045), (x * (X1 + .036), YW + .05, z - zz * .045), .12, .024, up=(x, 0, 0), seg=10); s.board((x * (X1 - .035), FL - .37, z + zz * .036), (x * (X1 - .035), YW + .05, z + zz * .036), .12, .024, up=(0, 0, zz), seg=10)
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w); a, b = (Z0, Z1) if w[0] == 'x' else (-X1, X1)
        s.m(WOOD, TRIM, wear=.66, kind='paint'); s.board(pt(a - .03, FL - .36, .026), pt(b + .03, FL - .36, .026), .09, .03, up=n, seg=12)      # the water table
        for o in on(w):
            l, r, y0, y1 = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2, FL + o['y0'], FL + o['y1']; s.m(WOOD, TRIM, wear=.4, kind='paint')
            for q in (l - .048, r + .048): s.board(pt(q, y0 - (.0 if o['sort'] == 'door' else .03), .034), pt(q + rng.normal(0, .003), y1 + .02, .034), .095, .022, up=n, seg=6)
            s.board(pt(l - .115, y1 + .06, .038), pt(r + .115, y1 + .062, .038), .11, .028, up=n, seg=4); s.board(pt(l - .13, y1 + .122, .05), pt(r + .13, y1 + .124, .05), .024, .05, up=(0, 1, .0) if w[0] == 'x' else (0, 1, 0), seg=4)      # (a drip cap)
            if o['sort'] != 'door': s.m(WOOD, TRIM, wear=.62, kind='paint'); s.board(pt(l - .135, y0 - .022, .055), pt(r + .135, y0 - .03, .055), .15, .04, up=(0, 1, 0), seg=5)
            for q in (l - .048, r + .048):
                for yy in (y0 + .07, (y0 + y1) / 2, y1 - .05): nail(s, pt(q, yy, .046), n)
            s.m(WOOD, TRIM, wear=.45, kind='paint'); d = .125          # the four sides of the hole
            for q, sg in ((l + .008, 1), (r - .008, -1)): s.board(pt(q, y0, -d / 2 + .01), pt(q, y1, -d / 2 + .01), d + .02, .016, up=al * sg, seg=5)
            s.board(pt(l, y1 - .008, -d / 2 + .01), pt(r, y1 - .008, -d / 2 + .01), d + .02, .016, up=(0, -1, 0), seg=3); s.board(pt(l, y0 + .004, -d / 2 + .01), pt(r, y0 + .004, -d / 2 + .01), d + .02, .016, up=(0, 1, 0), seg=3)

def windows(s, g, inn):
    """frames of aluminium gone dull, glass slats on their hinges; the storm shutter; the air conditioner"""
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w)
        for o in on(w):
            if o['sort'] in ('door', 'plywood'): continue
            l, r, y0, y1 = o['c'] - o['w'] / 2 + .018, o['c'] + o['w'] / 2 - .018, FL + o['y0'] + .014, FL + o['y1'] - .018; ins = -.055
            two = [(l, r)] if r - l < 1.3 else [(l, (l + r) / 2 - .02), ((l + r) / 2 + .02, r)]
            if len(two) > 1: s.m(WOOD, TRIM, wear=.4, kind='paint'); s.board(pt((l + r) / 2, y0, ins), pt((l + r) / 2, y1, ins), .06, .09, up=n, seg=5)
            for a, b in two:
                yb = y0 if o['sort'] != 'aircon' else y0 + .50; s.m(TIN, '#9fa09a', .85, .6)
                for q in (a + .012, b - .012): s.board(pt(q, yb, ins), pt(q, y1, ins), .024, .05, up=n, seg=3)
                for q in (yb + .012, y1 - .012): s.board(pt(a, q, ins), pt(b, q, ins), .024, .05, up=n)
                k = max(3, int((y1 - yb) / .105)); st = (y1 - yb - .05) / k; ang = rng.uniform(.30, .75); side = al @ np.cross(V(0, 1, 0), n)
                for i in range(k):
                    if o['id'] == 'south2' and i == 6: continue                                       # (one slat is missing)
                    an = ang + rng.normal(0, .03) + (.5 if o['id'] == 'south1' and i == 3 else 0); c = pt(0, yb + .03 + (i + .5) * st, ins); u = V(0, 1, 0) * math.cos(an) + n * -math.sin(an); g.m(CONC, '#a9b8b0', .1, kind='glass'); p0 = c + al * (a + .03) - u * st * .53; g.rect(p0 if side > 0 else p0 + al * (b - a - .06), al * (b - a - .06) * side, u * st * 1.06, 6, 1)
                    s.m(TIN, '#9fa09a', .85, .6); [s.board(c + al * q - u * st * .45, c + al * q + u * st * .45, .02, .012, up=al) for q in (a + .03, b - .03)]
            if o['sort'] == 'aircon':
                c = o['c']; y = y0 + .25; s.m(TIN, '#b9b2a0', .9, .1, wear=.35, kind='rust'); s.push(pt(c, y, 0)); W, Hh = .66, .44
                s.board((-W / 2, 0, .23), (W / 2, 0, .23), Hh, .50, up=(0, 0, 1), ch=.012); out_, s = s, inn; s.push(pt(c, y, 0)); s.m(CONC, '#c3bba4', .7); s.board((-W / 2, 0, -.16), (W / 2, 0, -.16), Hh, .28, up=(0, 0, 1), ch=.012, seg=4); s.m(PLY, '#6d6455'); s.board((-W / 2 - .15, 0, -.05), (-W / 2, 0, -.05), .48, .012, up=(0, 0, 1)); s.board((W / 2, 0, -.05), (W / 2 + .15, 0, -.05), .48, .012, up=(0, 0, 1)); s = out_; s.m(TIN, '#6d6a60', .9, .2)
                for i in range(13): s.board((-.29, -.17 + i * .028, .487), (.29, -.17 + i * .028, .487), .018, .006, up=(0, .5, 1), ends=False); inn.m(CONC, '#5d574b', .8); inn.board((-.20, -.15 + i * .022, -.306), (.29, -.15 + i * .022, -.306), .013, .006, up=(0, .5, -1), ends=False)
                inn.m(CONC, '#2b2926', .6); [inn.lathe([(0, 0), (.022, 0), (.02, .018), (0, .018)], 12, at=(-.26, q, -.302), R=RX(-90)) for q in (.1, .03)]; inn.pop(); s.pop()
                s.m(TIN, '#6f5a48', .9, .5, wear=.8, kind='rust')          # the bracket under it, rusting
                for q in (-.27, .27): s.board(pt(c + q, y - .235, .02), pt(c + q, y - .235, .46), .035, .012, up=(0, 1, 0)); s.board(pt(c + q, y - .24, .44), pt(c + q, y - .66, .03), .032, .006, up=al); s.board(pt(c + q, y - .2, .024), pt(c + q, y - .70, .024), .034, .006, up=n)
                s.m(CONC, '#2a2a28', .6); s.tube([pt(c + .25, y - .15, .46), pt(c + .42, y - .3, .1), pt(c + .46, y - 1.25, .04), pt(c + .5, FL - .2, .05)], .008, 5)

def lane_gable(s, poles):
    """what the side everyone sees first carries"""
    pt, al, n = frame('z+'); Z = Z1
    # the storm shutter still screwed over its window: two sheets of ply in a batten frame, one corner delaminated
    o = OP['ply']; c, y0, y1 = o['c'], FL + o['y0'] - .1, FL + o['y1'] + .09
    s.m(PLY, '#8f7c62', 1.1); s.board(pt(c - .285, y0, .066), pt(c - .275, y1, .066), .55, .016, up=n, seg=10); s.m(PLY, '#7d6c57', 1.1); s.board(pt(c + .285, y0 + .02, .066), pt(c + .28, y1 - .03, .066), .55, .016, up=n, seg=10)
    s.m(WOOD, '#77705f', wear=.7)
    for yy in (y0 + .16, (y0 + y1) / 2, y1 - .14): s.board(pt(c - .60, yy, .085), pt(c + .60, yy + rng.uniform(-.015, .015), .085), .085, .022, up=n, seg=6); [nail(s, pt(c + q, yy + rng.uniform(-.02, .02), .098), n, .009, '#5a3320') for q in (-.53, -.3, -.04, .05, .31, .54)]
    # the gable vent: a frame, slats, two of them broken
    s.m(WOOD, TRIM, wear=.55, kind='paint')
    for q in (-.34, .34): s.board((q, 5.73, Z + .038), (q, 6.40, Z + .038), .085, .026, up=(0, 0, 1))
    for q in (5.70, 6.43): s.board((-.40, q, Z + .040), (.40, q, Z + .040), .085, .028, up=(0, 0, 1))
    s.m(PLY, '#121110', 1.3); s.rect((-.31, 5.73, Z + .028), (.62, 0, 0), (0, .68, 0)); s.m(WOOD, '#aaa393', wear=.75, kind='paint')
    for i in range(8):
        yy = 5.80 + i * .08
        if i == 4: continue
        if i == 5: s.board((-.3, yy, Z + .052), (-.02, yy - .03, Z + .058), .085, .009, up=(0, .75, .66)); continue
        if i == 2: s.board((-.29, yy - .11, Z + .066), (.30, yy + .01, Z + .056), .085, .009, up=(0, .75, .66), seg=3); continue
        s.board((-.3, yy, Z + .052), (.3, yy + rng.normal(0, .004), Z + .052), .085, .009, up=(0, .75, .66), seg=2)
    # a dented aluminium awning over the bedroom window
    c = OP['bedwin']['c']; top, out, drop = FL + OP['bedwin']['y1'] + .20, .60, .30; nx, nz = 40, 7
    dent = lambda u, v: -.055 * math.exp(-((u - .72) / .13) ** 2 - ((v - .85) / .22) ** 2) - .02 * math.exp(-((u - .25) / .07) ** 2 - ((v - .5) / .15) ** 2)
    P = np.array([[V(c - .68 + 1.36 * u + .012 * v * (u - .5), top - drop * v + dent(u, v) + .016 * (i % 2) - .03 * v * max(0, u - .8) * 5, Z + .02 + out * v) for v in np.linspace(0, 1, nz)] for i, u in enumerate(np.linspace(0, 1, nx + 1))])
    for k0 in range(0, nx, 8):          # (slats of two faded colours)
        s.m(TIN, '#b6bab2' if (k0 // 8) % 2 == 0 else '#7f958a', .75, .45, wear=.32, kind='rust'); s.grid(P[k0:k0 + 9], two=True)
    s.m(TIN, '#a2a69f', .8, .5, wear=.45, kind='rust'); s.tube([P[i, -1] + V(0, -.008, 0) for i in range(0, nx + 1, 2)], .012, 6)
    for i, x in ((0, c - .68), (nx, c + .68)):
        q = [P[i, k] for k in range(nz)] + [V(x, top - drop - .10, Z + .03)]; f = [(k, k + 1, nz) for k in range(nz - 1)]; sgn = -1 if i == 0 else 1; e = np.cross(q[f[0][1]] - q[f[0][0]], q[f[0][2]] - q[f[0][0]]); f = f if e[0] * sgn > 0 else [t[::-1] for t in f]; s.m(TIN, '#8f968e', .8, .45, wear=.4, kind='rust'); s.raw(np.array(q), [(sgn, 0, 0)] * len(q), np.array(q)[:, 1:], f); s.raw(np.array(q) - V(sgn * .004, 0, 0), [(-sgn, 0, 0)] * len(q), np.array(q)[:, 1:], [t[::-1] for t in f])
        s.tube([V(x, top - .02, Z + .03), V(x, top - drop, Z + .02 + out)], .007, 5)
    # two patches of sheet metal nailed over rot
    for x, y, w_, h_, tilt, col in ((-2.36, 2.76, .60, .38, 2.5, '#8f8d85'), (-1.25, 5.42, .34, .44, -6, '#777b78')):
        R = RZ(tilt); ex, ey = R @ V(1, 0, 0), R @ V(0, 1, 0); c_ = V(x, y, Z + .036); s.m(TIN, col, .9, .5, wear=.55, kind='rust'); s.board(c_ - ey * h_ / 2, c_ + ey * h_ / 2, w_, .004, up=(0, 0, 1), seg=4)
        for i in (-1, -.34, .33, 1):
            for j in (-1, 0, 1):
                if abs(i) == 1 or abs(j) == 1: nail(s, c_ + ex * i * (w_ / 2 - .025) + ey * j * (h_ / 2 - .025) + V(0, 0, .004), (0, 0, 1), .008, '#4a2f20')
    # the electricity meter, its conduit up to the weather head, the wire sagging away to the pole at the lane
    mx, my = -.98, 3.55; s.m(TIN, '#8f928c', .75, .45, wear=.25, kind='rust'); s.board((mx, my - .24, Z + .075), (mx, my + .24, Z + .075), .27, .11, up=(0, 0, 1), ch=.012)
    s.m(CONC, '#9fb0ae', .12); s.lathe([(0, .175), (.06, .17), (.082, .125), (.088, .0)], 18, at=(mx, my + .06, Z + .11), R=RX(90)); s.m(CONC, '#2e2c28', .6); s.lathe([(0, .10), (.052, .10), (.052, .02)], 14, at=(mx, my + .06, Z + .10), R=RX(90))
    s.m(TIN, '#85867f', .8, .55, wear=.3, kind='rust'); s.tube([(mx, my + .24, Z + .06), (mx, 4.6, Z + .055), (mx - .01, 6.0, Z + .055), (mx - .01, 6.28, Z + .06)], .022, 8); s.tube([(mx, my - .24, Z + .06), (mx, FL - .42, Z + .06)], .018, 8)
    for yy in (3.98, 4.75, 5.55): s.board((mx - .05, yy, Z + .045), (mx + .05, yy, Z + .045), .03, .05, up=(0, 0, 1))
    s.m(TIN, '#6e706a', .8, .5); s.lathe([(0, .09), (.034, .07), (.042, .0), (.022, -.01)], 12, at=(mx - .01, 6.30, Z + .07), R=RX(35))
    head = V(mx - .01, 6.34, Z + .13); px, pz = poles; top_ = V(px, 6.95, pz)
    s.m(CONC, '#17161500'[:7], .6); wire = lambda a, b, sag, r, m=26: s.tube([a + (b - a) * t - V(0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, m)], r, 4, caps=False)
    wire(head, top_, .34, .0085); wire(head + V(.03, -.02, 0), top_ + V(0, -.16, 0), .40, .005)
    s.m(CONC, '#d9d6cc', .3); s.lathe([(0, 0), (.025, 0), (.03, .03), (.018, .05), (0, .055)], 10, at=(mx - .01, 6.34, Z + .08), R=RX(90))
    # a lamp on a gooseneck at the drive corner
    s.m(TIN, '#5c6358', .7, .5, wear=.35, kind='rust'); s.tube([(2.95, 4.55, Z + .02), (2.95, 4.74, Z + .14), (2.95, 4.72, Z + .30), (2.95, 4.62, Z + .34)], .012, 7); s.lathe([(.008, .07), (.04, .06), (.115, .0), (.108, -.006), (.036, .048), (.006, .056)], 16, at=(2.95, 4.55, Z + .34), R=RX(-12)); s.m(CONC, '#d8d2bc', .2); s.lathe([(0, -.035), (.028, -.02), (.03, .012), (0, .03)], 10, at=(2.95, 4.565, Z + .338))

# ------------------------------------------------------------------ piles and frame
def pile(s, x, z, y0, y1, w=.28, lean=(0, 0), col=None, tar=True, checks=3, seed=0):
    """a squared timber pile: chamfered, checked, knotted, tarred at the foot"""
    r = np.random.default_rng(int(seed) + 900); h = w / 2; c = .028
    per = []          # round the section: (x, z, nx, nz, arc)
    faces = [((-h + c, h), (h - c, h), (0, 1)), ((h, h - c), (h, -h + c), (1, 0)), ((h - c, -h), (-h + c, -h), (0, -1)), ((-h, -h + c), (-h, h - c), (-1, 0))]
    cracks = [(r.integers(4), r.uniform(.18, .82), r.uniform(-.1, 1.6), r.uniform(.35, 1.1), r.uniform(.006, .016)) for _ in range(min(checks, 2))]
    arc = 0
    for k, (a, b, nn) in enumerate(faces):
        ts = [0, 1]
        for f, t, *_ in cracks:
            if f == k: ts += [t - .045, t, t + .045]
        for t in sorted(ts): per.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nn[0], nn[1], arc + t * (w - 2 * c), k, t))
        arc += w - 2 * c + c * 1.6
    per.append((*per[0][:4], arc, per[0][5], per[0][6]))
    ys = np.unique(np.r_[np.linspace(y0, y1, int((y1 - y0) / .7) + 2), .45, .55, [v for _, _, a, l, _ in cracks[:2] for v in (a, a + l * .2, a + l * .8, a + l) if y0 < v < y1]])
    knots = [(r.uniform(0, arc), r.uniform(.3, y1 - .15), r.uniform(.018, .04)) for _ in range(4)]
    P = np.zeros((len(per), len(ys), 3)); N = np.zeros_like(P); T = np.zeros((len(per), len(ys), 2)); C = np.zeros((len(per), len(ys), 3)); ou, ov = r.random(2) * 2
    base = lin(col or ['#8b8479', '#847c6f', '#928b7e', '#7e786c'][r.integers(4)])
    for i, (px, pz, nx, nz, a, fk, ft) in enumerate(per):
        for j, y in enumerate(ys):
            tt = (y - y0) / (y1 - y0); d = 0.; dark = 1.
            for f, t, ya, ln, dp in cracks:
                if f == fk and ya <= y <= ya + ln and abs(ft - t) < .02: k = min(1, min(y - ya, ya + ln - y) / (ln * .2)); d = dp * k; dark = 1 - .7 * k
            P[i, j] = (x + px - nx * d + lean[0] * tt + .003 * vnoise(y * 2.3, i * .13, seed), y, z + pz - nz * d + lean[1] * tt); N[i, j] = (nx, 0, nz); T[i, j] = (a + ou, y + ov)
            q = base * (1 + .10 * vnoise(a * 6, y * 1.4, seed) + .07 * vnoise(a * 19, y * 3.1, seed + 1))
            for ka, ky, kr in knots:
                e = ((min(abs(a - ka), arc - abs(a - ka)) / kr) ** 2 + ((y - ky) / (kr * 1.7)) ** 2)
                if e < 1.6: q = q * (.45 + .55 * min(1, e / 1.6))
            if tar:
                edge = .50 + .055 * float(vnoise(a * 9, .3, seed + 2)) + .02 * float(vnoise(a * 31, .1, seed + 3))
                if y < edge: q = lin('#382e27') * (1 + .3 * vnoise(a * 11, y * 5, seed + 4)) * (1 + .9 * max(0, (.16 - y) / .16))
            if y < .10 and y > -.5: q = q * .6 + lin('#8d8268') * .4          # (sand splashed on by the rain)
            C[i, j] = np.clip(q * dark / MEAN[WOOD], 0, 4)
    s.m(WOOD, GREY, 1.08); W = np.zeros((len(per), len(ys), 4)); W[:] = s.par
    s.grid(P, uv=T, col=C, w=W, N=N)
    f = s.f[-1]; p = s.p[-1]; t = f - (s.nv - len(p)); nf = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    if (nf * s.n[-1][t[:, 0]]).sum() < 0: s.f[-1] = f[:, ::-1]
    s.m(WOOD, '#5e574b', 1.1); top = [(x + px + lean[0], y1, z + pz + lean[1]) for px, pz, *_ in per[:-1]]; m_ = (x + lean[0], y1, z + lean[1]); q = np.array(top + [m_]); fcs = np.array([(i, (i + 1) % len(top), len(top)) for i in range(len(top))]); e = np.cross(q[fcs[1][1]] - q[fcs[1][0]], q[fcs[1][2]] - q[fcs[1][0]]); s.raw(q, [(0, 1, 0)] * len(q), q[:, [0, 2]] * 2, fcs if e[1] > 0 else fcs[:, ::-1])
def bolt(s, p, n):
    p, n = np.asarray(p, float), unit(n); old = (s.lay, s.tint, s.par); a = unit(np.cross(n, V(0, 1, 0))); R = np.stack([a, n, np.cross(a, n)], 1)
    s.m(TIN, '#6b5a4a', .8, .5, wear=.8, kind='rust'); s.lathe([(0, .016), (.016, .016), (.018, .004), (.030, .004), (.030, -.002)], 6, at=p, R=R); s.lay, s.tint, s.par = old
def brace(s, a, b, n, col=SILVER, w=.10, t=.042):
    """a diagonal nailed to the faces of two piles (n: out of the face), bolted at both ends"""
    a, b, n = np.asarray(a, float), np.asarray(b, float), unit(np.asarray(n, float)); d = unit(b - a); s.m(WOOD, col, wear=.6); s.board(a - d * .08, b + d * .08, w, t, up=n, seg=3, ch=.006)
    for p in (a, b): bolt(s, p + n * (t / 2), n)

def frame_under(s):
    st = L['stilts']; r = np.random.default_rng(31)
    top = FL - .575
    for i, x in enumerate(st['x']):
        for j, z in enumerate(st['z']):
            foot = -.35; w = r.uniform(.265, .295)
            if (i, j) == (1, 4):          # one on a concrete stump, where the old one rotted out
                s.m(CONC, '#8f887a', 1.1); s.board((x, -.2, z), (x + .01, .38, z), .46, .42, up=(0, 0, 1), ch=.03, seg=5); foot = .375; w = .24
            pile(s, x, z, foot, top, w, (r.normal(0, .006), r.normal(0, .006)), col='#948a74' if (i, j) == (1, 4) else None, tar=(i, j) != (1, 4), checks=int(r.integers(2, 5)), seed=i * 7 + j)
    # one doubled with a new, still yellow-green timber
    s.m(WOOD, '#8d8466', 1.0); s.board((3.215, -.3, 4.14), (3.205, top + .24, 4.14), .235, .14, up=(1, 0, 0), ch=.01, seg=10)
    for y in (.75, 1.85): bolt(s, (3.29, y, 4.08), (1, 0, 0)); bolt(s, (3.29, y, 4.2), (1, 0, 0))
    # beams: two planks each, on the piles
    for x in st['x']:
        for k in (-1, 1): s.m(WOOD, ['#7c7568', '#857d6e', '#776f62'][r.integers(3)], wear=.6); s.board((x + k * .037, FL - .43, -6.80), (x + k * .037, FL - .43, 4.34), .29, .066, up=(k, 0, 0), seg=9)
        for z in st['z']: bolt(s, (x + .072, FL - .50, z + r.uniform(-.04, .04)), (1, 0, 0))
    for z in (-4.15, 4.23): s.m(WOOD, '#7c7568', wear=.6); s.board((-3.18, FL - .43, z), (3.18, FL - .43, z), .29, .07, up=(0, 0, 1), seg=8)
    # joists every 41 cm
    z = -6.72
    while z < 4.30: s.m(WOOD, ['#80786a', '#776f61', '#888072'][r.integers(3)]); s.board((-3.21, FL - .19 + r.uniform(-.003, .003), z), (3.21, FL - .19 + r.uniform(-.003, .003), z + r.uniform(-.012, .012)), .19, .045, up=(0, 0, 1), seg=5); z += .41
    # knee braces (none across the ways), two crossed pairs
    K = .44
    for x0, dirs in ((-3.0, (1,)), (0, (-1, 1)), (3.0, (-1,))):
        for d in dirs: brace(s, (x0 + d * .10, top - K + .02, 4.29), (x0 + d * (K + .1), top + .02, 4.29), (0, 0, 1), w=.09)
    for z, d in ((-4.15, 1), (-1.4, -1), (-1.4, 1), (1.4, -1), (1.4, 1), (4.15, -1)): brace(s, (-3.165, top - K, z + d * .10), (-3.165, top + .03, z + d * (K + .1)), (-1, 0, 0), w=.09)
    for z, d in ((4.15, -1), (-4.15, 1)): brace(s, (3.165, 1.98, z + d * .10), (3.165, top + .12, z + d * .36), (1, 0, 0), w=.09)
    brace(s, (-2.93, .62, 4.30), (-.07, 1.98, 4.30), (0, 0, 1), '#89816f'); brace(s, (-2.93, 1.92, 4.345), (-.07, .70, 4.345), (0, 0, 1), '#7d7769')
    brace(s, (-3.17, .66, -4.02), (-3.17, 1.96, -1.53), (-1, 0, 0), '#8a8373'); brace(s, (-3.215, 1.98, -4.02), (-3.215, .58, -1.53), (-1, 0, 0), '#7a7364')
    # the floor's underside
    s.m(PLY, '#54483a', 1.1); s.rect((-3.2, FL - .095, -4.3), (6.4, 0, 0), (0, 0, 8.6), 14, 18)
    # drain pipes, a water line, wires hanging, a paper wasps' nest
    s.m(CONC, '#c2bfb2', .55); s.tube([(2.2, FL - .1, 3.1), (2.2, FL - .75, 3.1), (2.2, FL - .85, 2.6), (2.21, FL - .99, .6), (2.2, FL - .95, -1), (2.2, FL - 1.05, -1.1), (2.2, -.1, -1.15)], .052, 10)
    for z_ in (2.6, 1.0, -.6): s.m(TIN, '#77706a', .9, .5); s.tube([(2.14, FL - .30, z_), (2.14, FL - .97, z_), (2.2, FL - 1.02, z_), (2.27, FL - .93, z_), (2.27, FL - .30, z_)], .007, 4)
    s.m(TIN, '#8d7c5c', .8, .6); s.tube([(2.75, FL - .1, -1.3), (2.75, FL - .6, -1.3), (2.75, FL - .66, .4), (2.75, FL - .62, 2.1), (2.75, -.1, 2.2)], .016, 7)
    s.m(CONC, '#22201d', .7)
    for a, b, sag in (((-2.9, FL - .55, -1.45), (-.1, FL - .56, -.2), .22), ((-.05, FL - .56, -.2), (2.9, FL - .57, 1.4), .17), ((-.36, FL - .28, -4.9), (-2.9, FL - .55, -4.2), .28)):
        a, b = V(*a), V(*b); s.tube([a + (b - a) * t - V(0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, 18)], .006, 4, caps=False)
    s.m(CONC, '#a09684', .95); c = V(-1.6, FL - .30, 2.42)
    for k in range(19):
        a = k * 2.4; rr = .019 * math.sqrt(k); s.lathe([(0, -.045), (.011, -.045), (.014, .0)], 6, at=c + V(rr * math.cos(a), r.uniform(-.008, .004), rr * math.sin(a)))
    s.lathe([(0, .02), (.085, .0), (.08, -.01)], 10, at=c)

# ------------------------------------------------------------------ the roof
def sheet(s, P_at, width, na, two_from=None, lifted=0., seed=0):
    """one sheet of five-rib roofing: P_at(u across 0..width, t down the slope 0..1) -> point"""
    r = np.random.default_rng(seed); ribs = np.linspace(.012, width - .012, 5); U = [0.]; H = [0.]
    for k, u in enumerate(ribs):
        U += [u - .022, u, u + .022]; H += [0, .023, 0]
    U.append(width); H.append(0.); U = np.clip(U, 0, width); T = np.linspace(0, 1, na)
    P = np.array([[P_at(u, t) + V(0, h + .0035 * math.sin(u * 17 + t * 9 + seed) * r.random() + (lifted * max(0, (t - .72) / .28) ** 2 * max(0, (u / width - .35) / .65) ** 1.4), 0) for t in T] for u, h in zip(U, H)])
    return P, U, T
def roof(s, tarp, new):
    r = np.random.default_rng(51); W_ = .61; n = int(round((GZ1 - GZ0) / (W_ - .025)))
    pitch = (GZ1 - GZ0 - .025) / n
    rusty = {(-1, 2), (-1, 3), (-1, 11), (1, 1), (1, 7), (1, 14)}; fresh = {(-1, 7), (1, 10), (1, 11)}; lifted = {(-1, 15): .10}
    for sg in (-1, 1):
        for i in range(n):
            z0 = GZ0 + i * pitch + r.normal(0, .004); end = EAVE + r.normal(0, .016); key = (sg, i)
            at = lambda u, t, sg=sg, z0=z0, end=end, i=i: V(sg * (.03 + (end - .03) * t), roofy(.03 + (end - .03) * t) + .012 + .004 * (i % 2) + .006 * u - .012 * math.sin(math.pi * min(1, ((.03 + (end - .03) * t) % .9) / .9)) * .4, z0 + u)
            P, U, T = sheet(s, at, W_, 5, lifted=lifted.get(key, 0), seed=i * 2 + (sg > 0))
            if key in rusty: col, rough, met, wear = ['#8a8176', '#847a70', '#8f857a'][i % 3], 1.0, .5, r.uniform(.74, .93)
            elif key in fresh: col, rough, met, wear = '#aeb1ad', .62, .75, .05
            else: col, rough, met, wear = ['#8d8e87', '#86877f', '#95958d', '#81837d'][r.integers(4)], .95, .55, r.uniform(.28, .50)
            s.m(TIN, col, rough, met, wear=wear, kind='rust'); uv = np.stack([np.repeat((U + z0)[:, None], len(T), 1), np.repeat((.03 + (end - .03) * T)[None] + i * .37, len(U), 0)], 2)
            W = np.zeros((len(U), len(T), 4)); W[:] = s.par; W[..., 2] = np.clip(wear + (T[None] ** 3) * (.26 if wear > .2 else .02) - .10 * (1 - T[None]) + r.normal(0, .025, (len(U), len(T))), 0, 1)
            s.grid(P, uv=uv, w=W, flip=sg > 0)
            face_to(s, (0, 1, 0))
            # its underside: seen from the yard under the eaves
            s.m(TIN, '#5c5b54', 1.0, .35, wear=.24, kind='rust'); s.grid(P[[0, 1, 2, 5, 8, 11, 14, 15, 16]][:, [0, 2, -1]] - V(0, .005, 0)); face_to(s, (0, -1, 0))
            for t in (.04, .50, .965):          # screws on the crowns, each with its rust
                for k in (1, 7, 13):
                    q = at(U[k + 1], t); nail(s, q + V(0, .0235, 0), (sg * .45, 1, 0), .009, '#6a4a36')
    # ridge cap in three lengths, one knocked crooked
    s.m(TIN, '#8a887e', 1, .5, wear=.58, kind='rust')
    for a, b, dx in ((GZ0 - .02, -1.6, 0), (-1.66, 1.9, .04), (1.84, GZ1 + .02, .008)):
        for sg in (-1, 1): s.board((sg * .095 + dx, roofy(.095) + .050, a), (sg * .095 - dx * .2, roofy(.095) + .050, b), .21, .006, up=(sg * .5, 1, 0), seg=10)
    s.m(TIN, '#77736a', 1, .4, wear=.6, kind='rust'); s.tube([(2.2, 5.6, 3.3), (2.2, 6.45, 3.3)], .05, 10); s.lathe([(0, .06), (.09, .03), (.085, .02), (.05, .0)], 12, at=(2.2, 6.45, 3.3))
    # purlins across, rafter tails with their ends cut plumb and gone grey, barge boards on the gables, one length of them lost
    for sg in (-1, 1):
        for x in (.45, 1.12, 1.79, 2.46, 3.13, 3.55, 3.93):
            s.m(WOOD, '#7b7363', wear=.5); s.board((sg * x, roofy(x) - .019, GZ0 + .03), (sg * x, roofy(x) - .019, GZ1 - .03), .09, .026, up=(sg * .45, 1, 0), seg=14 if x > 3 else 4)
        z = -4.95
        while z < 5.0:
            q = 3.14 if Z0 < z < Z1 else .03; s.m(WOOD, ['#8a8272', '#777060', '#7f7768'][r.integers(3)], wear=.55); x1 = 3.95 + r.normal(0, .012); s.board((sg * q, roofy(q) - .10, z), (sg * x1, roofy(x1) - .10 - r.uniform(0, .012), z + r.normal(0, .006)), .13, .048, up=(sg * .45, 1, 0), seg=6); z += .61
        for z, k in ((GZ0 + .012, -1), (GZ1 - .012, 1)):
            s.m(WOOD, TRIM, wear=.72, kind='paint')
            if sg > 0 and k > 0:          # (this end rotted and fell)
                s.board((0, roofy(0) - .085, z), (sg * 2.55, roofy(2.55) - .085, z), .16, .026, up=(0, 0, k), seg=8); s.m(WOOD, '#584d3e'); s.board((sg * 2.52, roofy(2.52) - .09, z), (sg * 2.72, roofy(2.72) - .15, z), .07, .022, up=(0, 0, k))
            else: s.board((0, roofy(0) - .085, z), (sg * (EAVE - .01), roofy(EAVE) - .085, z + r.normal(0, .004)), .16, .026, up=(0, 0, k), seg=10)
    # a gutter along half of one eave, its downpipe bent toward the rain barrel
    s.m(TIN, '#8b8d86', .85, .5, wear=.45, kind='rust')
    Zs = np.linspace(.9, 5.02, 16); prof = [(math.cos(a) * .062, math.sin(a) * .062) for a in np.linspace(math.pi, 2 * math.pi, 7)]; gy = lambda z: roofy(EAVE) - .055 - .06 * (z - .9) / 4.1 - .02 * math.sin((z - .9) * 1.7)
    s.grid(np.array([[V(EAVE + .03 + px, gy(z) + py, z) for z in Zs] for px, py in prof]), two=True)
    s.tube([(EAVE + .03, gy(4.85) - .05, 4.85), (EAVE + .03, 4.62, 4.83), (3.62, 4.22, 4.62), (3.46, 4.0, 4.55), (3.46, 1.6, 4.55), (3.62, 1.25, 4.62), (4.02, 1.02, 4.74)], .032, 8)
    for y in (3.7, 2.4): s.tube([(3.46, y, 4.55), (3.22, y, 4.34)], .006, 4)
    porch_roof(s)

def porch_roof(s):
    """a flatter roof of its own on slim posts, ribs running down it"""
    r = np.random.default_rng(52); x0, x1, z0, z1 = POR; n = 14; pitch = (x1 - x0 - .025) / n
    for i in range(n):
        xa = x0 + i * pitch; end = z0 + r.normal(0, .018)
        at = lambda u, t, xa=xa, end=end, i=i: V(xa + u, porchy(z1 + (end - z1) * t) + .012 + .004 * (i % 2) + .006 * u, z1 + .01 + (end - z1) * t)
        P, U, T = sheet(s, at, .61, 5, lifted=.07 if i == 2 else 0, seed=40 + i)
        col, rough, met, wear = (['#8a8176', '#847a70'][i % 2], 1.0, .5, r.uniform(.7, .9)) if i in (1, 5, 6, 12) else ('#a9aca8', .65, .75, .07) if i == 9 else (['#8d8e87', '#86877f', '#95958d'][r.integers(3)], .95, .55, r.uniform(.3, .52))
        s.m(TIN, col, rough, met, wear=wear, kind='rust'); uv = np.stack([np.repeat((U + xa)[:, None], len(T), 1), np.repeat((T * (z1 - end))[None] + i * .41, len(U), 0)], 2); W = np.zeros((len(U), len(T), 4)); W[:] = s.par; W[..., 2] = np.clip(wear + (T[None] ** 3) * .22 + r.normal(0, .025, (len(U), len(T))), 0, 1)
        for under_ in (0, 1):
            if under_: s.m(TIN, '#626158', 1.0, .35, wear=.24, kind='rust')
            Q = P if not under_ else P[[0, 1, 2, 5, 8, 11, 14, 15, 16]][:, [0, 2, -1]] - V(0, .005, 0)
            s.grid(Q, **({'uv': uv, 'w': W} if not under_ else {})); face_to(s, (0, -1 if under_ else 1, 0))
    x = x0 + .05
    while x < x1: s.m(WOOD, ['#8a8272', '#777060', '#817969'][r.integers(3)], wear=.55); s.board((x, porchy(z1) - .07, z1), (x + r.normal(0, .008), porchy(z0 + .03) - .07, z0 + .03), .09, .045, up=(0, 1, 0), seg=5); x += .59
    s.m(WOOD, TRIM, wear=.7, kind='paint'); s.board((x0, porchy(z0) - .055, z0 + .012), (x1, porchy(z0) - .062, z0 + .012), .13, .024, up=(0, 0, -1), seg=14)
    for x, k in ((x0 + .012, -1), (x1 - .012, 1)): s.board((x, porchy(z1) - .055, z1), (x, porchy(z0) - .055, z0), .13, .024, up=(k, 0, 0), seg=6)
    s.m(WOOD, '#7b7363', wear=.5)
    for z in (-6.65, -4.4): s.board((x0 + .06, porchy(z) - .165, z), (x1 - .06, porchy(z) - .165, z), .13, .07, up=(0, 0, 1), seg=14)

def tarp(s):
    """a blue tarpaulin gone chalky: creased from being folded, pulled into ridges by its laths, one corner come loose"""
    s.m(CLOTH, '#647c8c', .92, wear=.55, kind='tarp'); A, B = 28, 23; P = np.zeros((A, B, 3)); C = np.zeros((A, B, 3)); r = np.random.default_rng(4)
    laths = (-1.38, .28, 2.0); tint = np.array(s.tint, float)
    for i in range(A):
        for j in range(B):
            u, v = i / (A - 1), j / (B - 1)
            z = -1.55 + u * 3.75 + (.16 * v ** 2 - .05) * (1 - u) * (u < .3) - .22 * max(0, v - .55) * max(0, u - .7) * 3
            x0 = .30 + .05 * math.sin(u * 9.0) + .03 * math.sin(u * 23 + 1); x1 = 2.86 + .20 * u + .09 * math.sin(u * 7.3 + 2) + .05 * math.sin(u * 19); x = x0 + v * (x1 - x0)
            near = min(abs(z - q) for q in laths); belly = min(1, near / .42)
            fold = max(0, 1 - abs((x * .83 + z * .56) % .93 - .46) / .10) * .030 + max(0, 1 - abs((x * .45 - z * .89) % 1.27 - .6) / .08) * .024      # (ridges where it was folded and where it drags)
            wr = fold + .020 * math.sin(z * 9 + x * 3.1) * math.sin(x * 4 + 1) + .012 * math.sin(z * 21 + x * 7) + .030 * abs(math.sin(z * 3.3 - x * 2.2)) + .012 * math.sin(x * 13 - z * 4) + r.normal(0, .004)
            flap = max(0, (u - .72) / .28) * max(0, (v - .62) / .38)      # (the corner the wind got under)
            lift = wr * (.25 + .75 * belly) + .20 * flap ** 1.5 + (.06 if j in (0, B - 1) and belly > .7 else 0) * abs(math.sin(u * 17))
            P[i, j] = (x + .04 * math.sin(z * 3) - .34 * flap ** 2, roofy(x - .34 * flap ** 2) + .045 + lift, z + .035 * math.sin(x * 5) * (1 - belly * .5) - .24 * flap ** 2)
            chalk = min(1, max(0, wr - .025) / .05); dirt = max(0, 1 - wr / .020) * .55 + max(0, v - .8) / .2 * .5 * (.5 + .5 * math.sin(u * 31))
            tone = .94 + .10 * math.sin(x * 2.3 + z * 1.7) * math.sin(x * .9 - z * 2.9) + r.normal(0, .025)
            c = tint * tone * (1 + .42 * chalk)
            C[i, j] = c * (1 - .42 * min(1, dirt)) + tint * np.array([.95, .62, .36]) * .42 * min(1, dirt)
    s.grid(P, flip=True, two=True, col=C)
    s.m(WOOD, '#9d8b68', wear=.6)
    for z in laths: s.board((.32, roofy(.32) + .066, z), (3.02, roofy(3.02) + .066, z + r.uniform(-.09, .09)), .065, .022, seg=5, up=(.45, 1, 0))
    for x in (.45, 2.85): s.board((x, roofy(x) + .09, -1.5), (x + r.uniform(-.1, .1), roofy(x) + .09, 2.1), .06, .022, up=(.45, 1, 0), seg=4)
    s.m(CLOTH, '#c4bba2', kind='plain'); s.tube([(2.9, roofy(2.9) + .07, 1.0), (3.6, roofy(3.6) + .06, 1.35), (4.03, roofy(4.03) - .02, 1.5), (4.04, 4.9, 1.52), (3.7, 4.35, 1.5)], .006, 5)
    s.model('old_tyre', (1.5, roofy(1.5) + .17, .95), k=1., tris=700, R=RZ(-26.5) @ RX(90))
    s.m(CONC, '#8b867a', .9)
    for x, z, a in ((2.55, -.62, 27), (.66, 1.45, -8)): s.push((x, roofy(x) + .13, z), RZ(-26.5) @ RY(a)); s.board((-.20, 0, 0), (.20, 0, 0), .19, .10, ch=.008); s.pop()      # (two blocks off the yard)

# ------------------------------------------------------------------ porch and stair
def sag(x, z): return -.030 * max(0, min(1, (x * -1 - .2) / 3)) * max(0, min(1, (-4.6 - z) / 2)) - .007 * math.sin(x * 1.7 + 1) * (1 if z < -4.4 else 0)
def porch(s, new):
    """planks with the light between them, rail, stair; new = mended"""
    x0, z0, x1, z1 = L['porch']; g = (lambda x, z: 0) if new else sag; n = int((x1 - x0) / .142); r = np.random.default_rng(12); pitch = (x1 - x0) / n
    for i in range(n):
        x = x0 + (i + .5) * pitch; far = -5.42 if x > 3.3 else z1 - .005; fresh = (i in (9, 23, 41)) and not new or new and r.random() < .5; gap = r.uniform(.006, .012)
        col = '#a5906c' if fresh else '#8d8474' if new else ['#8f887a', '#827a6c', '#99917f', '#8a887c', '#7d7568'][r.integers(5)]
        s.m(WOOD, col, wear=.8); a = z0 - r.uniform(0, .035); mid = (a + far) / 2; w_ = pitch - gap; dx = r.normal(0, .002); cup = r.normal(0, .0025)
        s.board((x + dx, FL - .018 + g(x, a), a), (x, FL - .018 + g(x, mid) + cup, mid), w_, .030, seg=2, ch=.006); s.board((x, FL - .018 + g(x, mid) + cup, mid), (x - dx, FL - .018 + g(x, far), far), w_, .030, seg=2, ch=.006)
        for zz in (-6.6, -5.5, -4.45):
            if zz < far - .05:
                for k in (-1, 1): nail(s, (x + k * w_ * .28, FL - .002 + g(x, zz) + cup * (1 - abs(zz - mid) / max(.1, abs(a - mid))), zz + r.normal(0, .008)), (0, 1, 0), .006)
    for z in (-6.55, -5.45): s.m(WOOD, '#7d7568'); s.board((3.0, FL - .14, z), (4.55, FL - .14, z), .19, .07, up=(0, 0, 1), seg=4)
    s.m(WOOD, '#776f62'); [pile(s, 4.35, z, -.3, FL - .235, .17, (0, 0), seed=60 + int(z), checks=2) for z in (-6.55, -5.45)]
    # the slim posts that carry the porch roof
    for i, x in enumerate((-3.13, -.05, 3.12, 4.46)):
        z = -6.66; s.m(WOOD, TRIM, wear=.55 if not new else .06, kind='paint'); s.board((x, FL + g(x, z), z), (x + (0 if new else [.035, -.015, .012, -.02][i]), porchy(z) - .22, z), .085, .085, up=(0, 0, 1), seg=10, ch=.01)
    def rail(a, b, gone=(), other=()):
        a, b = V(*a), V(*b); l = np.linalg.norm(b - a); k = int(l / .125); s.m(WOOD, TRIM, wear=.52 if not new else .06, kind='paint')
        lift = lambda t: V(0, g(*(a + (b - a) * t)[[0, 2]]) - (0 if new else .028 * math.sin(math.pi * t) * (l > 2)), 0)
        T = np.linspace(0, 1, 9)
        for t0, t1 in zip(T, T[1:]):
            p, q = a + (b - a) * t0 + lift(t0), a + (b - a) * t1 + lift(t1); d = unit(q - p) * .004
            s.m(WOOD, TRIM, wear=.52 if not new else .06, kind='paint'); s.board(p + V(0, .912, 0) - d, q + V(0, .912, 0) + d, .095, .036, ch=.008); s.board(p + V(0, .12, 0) - d, q + V(0, .12, 0) + d, .035, .07)
            s.m(WOOD, '#6d5e4b' if not new else '#8d8474', .55); s.board(p + V(0, .940, 0) - d, q + V(0, .940, 0) + d, .070, .020, ch=.009)      # (the top, rubbed by hands)
        for i in range(1, k):
            if i in gone and not new: continue
            t = i / k; p = a + (b - a) * t + lift(t); odd = i in other and not new
            if odd: s.m(WOOD, '#a3906e', wear=.5)
            else: s.m(WOOD, TRIM, wear=(.35 + .4 * r.random()) if not new else .06, kind='paint')
            ti = V(*(r.normal(0, .009, 3) * (0 if new else 1)) ) + (V(.075, 0, .03) if not new and i == (max(gone) + 1 if gone else -9) else 0); w_ = .046 if odd else .034; s.board(p + V(0, .13, 0) + ti * .3, p + V(0, .90, 0) + ti * .1, w_, .032 if not odd else .022, up=(0, 0, 1), ch=.004)
    rail((-3.1, FL, -6.65), (-.1, FL, -6.65), (9, 10), (3, 4, 17)); rail((0, FL, -6.65), (3.08, FL, -6.65), (18,), (7, 13)); rail((3.16, FL, -6.65), (4.42, FL, -6.65), (), (5,)); rail((-3.14, FL, -6.6), (-3.14, FL, -4.42), (5,), (11, 12)); rail((4.44, FL, -6.6), (4.44, FL, -5.48), (), (2,))
    # the stair: two strings, treads; one of them new
    t = L['stair']; N = t['steps']; ru = (t['foot'] - t['top']) / N; ri = FL / N
    for x in (t['x0'] + .02, t['x1'] - .02): s.m(WOOD, '#7f776a', wear=.6); s.board((x, FL - .16, t['top'] - .02), (x, -.02, t['foot'] - .2), .05, .27, up=(0, 1, 0), seg=12)
    for i in range(1, N):
        y, z = FL - i * ri, t['top'] + (i - .5) * ru; fresh = i == 6 and not new or new and i % 3 == 0; s.m(WOOD, '#a5906c' if fresh else ['#8a8274', '#948c7d', '#7b7366', '#857f72'][r.integers(4)], wear=.7); tl = 0 if new or fresh else r.normal(0, .007); cup = -.004 if not new else 0
        x_ = t['x0'] - .025, t['x1'] + .025; mid = (x_[0] + x_[1]) / 2
        s.board((x_[0] + r.normal(0, .008), y - .018 + tl, z), (mid, y - .018 + cup, z), ru + .015, .036, seg=2, ch=.008); s.board((mid, y - .018 + cup, z), (x_[1] + r.normal(0, .008), y - .018 - tl, z), ru + .015, .036, seg=2, ch=.008)
        for x in (t['x0'] + .02, t['x1'] - .02): nail(s, (x, y + .001, z + r.normal(0, .015)), (0, 1, 0), .007)
    s.m(WOOD, TRIM, wear=.55 if not new else .08, kind='paint'); x = t['x1'] + .02
    for i in (0, 5, 10, 14): y, z = FL - i * ri, t['top'] + i * ru; s.board((x, y - .15, z), (x + (0 if new else .02), y + .93, z), .08, .08, up=(0, 0, 1), seg=3, ch=.008)
    s.board((x + .01, FL + .945, t['top']), (x + .01, ri + .945, t['foot'] - ru), .09, .038, seg=8, ch=.008); s.m(WOOD, '#6d5e4b', .55); s.board((x + .01, FL + .974, t['top']), (x + .01, ri + .974, t['foot'] - ru), .068, .018, seg=8, ch=.008)
    s.m(WOOD, TRIM, wear=.6, kind='paint'); s.board((x + .01, FL + .50, t['top']), (x + .01, ri + .50, t['foot'] - ru), .07, .03, seg=8, up=(1, 0, 0)); s.m(CONC, '#8f887a', 1.15); s.board((t['x0'] - .1, .0, t['foot'] + .15), (t['x1'] + .12, .0, t['foot'] + .17), .8, .09, seg=4)

# ------------------------------------------------------------------ inside
def room(s):
    """what one sees from inside"""
    C = .215; Y0 = FL; WALL, CEIL = '#b9b09a', '#6f6352'
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w, True); a, b = (-IZ, IZ) if w[0] == 'x' else (-IX, IX); ops = on(w); m = -n; side = al @ np.cross(V(0, 1, 0), m); s.m(PANEL, WALL)
        # one net of corners round the holes (in pieces, the light of each was evened out for itself and the seams showed)
        lines = lambda lo, hi, ks: np.concatenate([np.linspace(p, q, max(1, round((q - p) / C)) + 1)[:-1] for p, q in zip(ks, ks[1:])] + [[hi]])
        Sx = lines(a, b, sorted({a, b, *[o['c'] + k * o['w'] / 2 for o in ops for k in (-1, 1)]})); Sy = lines(Y0, YW, sorted({Y0, YW, FL + 1.0, *[FL + o[k] for o in ops for k in ('y0', 'y1') if o[k] > 0]})); P = np.array([[pt(q, y) for y in Sy] for q in Sx]); T = np.array([[(q * side, y) for y in Sy] for q in Sx]); nb = len(Sy); F = []
        for i in range(len(Sx) - 1):
            for j in range(nb - 1):
                c, y = (Sx[i] + Sx[i + 1]) / 2, (Sy[j] + Sy[j + 1]) / 2 - FL
                if any(abs(c - o['c']) < o['w'] / 2 and o['y0'] < y < o['y1'] for o in ops): continue
                q = i * nb + j; F += [(q, q + nb, q + 1), (q + 1, q + nb, q + nb + 1)] if side > 0 else [(q, q + 1, q + nb), (q + 1, q + nb + 1, q + nb)]
        P = P.reshape(-1, 3); s.raw(P, np.repeat([m], len(Sx) * nb, 0), T.reshape(-1, 2), F, col=innercolour(w, P, ops) * s.tint[None])
        if w[0] == 'z':        # the gable
            nu = 54; S = np.linspace(-IX, IX, nu + 1); P = np.array([[pt(q, YW + f * (6.85 - .5 * abs(q) - YW)) for f in np.linspace(0, 1, 10)] for q in S]); T = P[..., [0, 1]]; C_ = innercolour(w, P.reshape(-1, 3), ops).reshape(P.shape) * s.tint; s.grid(P, uv=T, N=np.broadcast_to(m, P.shape), col=C_); F = s.f[-1]; p = s.p[-1]; o = s.nv - len(p); e = F[len(F) // 2] - o; nn = np.cross(p[e[1]] - p[e[0]], p[e[2]] - p[e[0]]); s.f[-1] = F if nn @ m > 0 else F[:, ::-1]
        for o in ops:          # casings
            l, r, y0, y1 = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2, FL + o['y0'], FL + o['y1']; s.m(WOOD, '#aaa28e', wear=.42, kind='paint'); k = m * .012
            for q in (l - .04, r + .04): s.board(pt(q, y0, 0) + k, pt(q, y1 + .08, 0) + k, .08, .018, up=m, seg=6)
            s.board(pt(l - .08, y1 + .04, 0) + k * 1.2, pt(r + .08, y1 + .04, 0) + k * 1.2, .08, .02, up=m, seg=4)
            if o['sort'] != 'door': s.board(pt(l - .09, y0 - .012, 0) + m * .02, pt(r + .09, y0 - .012, 0) + m * .02, .10, .022, seg=5)
            if o['sort'] == 'plywood': s.m(PLY, '#7a6750'); s.rect(pt(l if side > 0 else r, y0, .05), al * (r - l) * side, V(0, y1 - y0, 0), 8, 9)
    s.m(PANEL, CEIL)
    for sg in (-1, 1): s.rect((0, 6.85, IZ if sg > 0 else -IZ), (0, 0, -2 * IZ * sg), (IX * sg, -.5 * IX, 0), 56, 22, swap=True)
    s.m(WOOD, '#776a57')
    for i in range(13):
        z = -4.05 + i * .675
        for sg in (-1, 1): s.board((sg * .03, 6.80, z), (sg * 3.08, 6.85 - .5 * 3.08 - .05, z), .05, .10, seg=14)
        if i % 3 == 1: s.board((-1.5, 6.03, z), (1.5, 6.03, z), .045, .14, seg=14)
    s.board((0, 6.78, -4.2), (0, 6.78, 4.2), .05, .16, seg=40)
    floor_boards(s)
    # linoleum in the kitchen, its edge worn through
    s.m(LINO, '#8d8468', 1.05); s.rect((.98, FL + .006, 1.65), (2.12, 0, 0), (0, 0, -5.85), 14, 60, f=lambda P: P + np.stack([.05 * np.sin(P[..., 2] * 5) * (P[..., 0] < 1.0) + .03 * np.sin(P[..., 2] * 17) * (P[..., 0] < 1.0), .006 * (P[..., 0] < 1.0) * (np.sin(P[..., 2] * 3) > .6), 0 * P[..., 0]], 2)); s.m(TIN, '#8d8a7c', .7, .7); s.board((.88, FL + .008, -4.2), (1.83, FL + .008, -4.2), .10, .012)
    s.m(WOOD, '#8f8672', wear=.55, kind='paint')
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w, True); a, b = (-IZ, IZ) if w[0] == 'x' else (-IX, IX)
        for i, j, q, r in cut(a, b, FL, FL + .02, on(w)): s.board(pt(i, FL + .055, -.009), pt(j, FL + .055, -.009), .11, .018, up=-n, seg=max(2, int((j - i) / .2)))
    # bathroom: two thin walls and a lid that is used as a loft
    bx_, bz = L['bath']['x'], L['bath']['z']; h = 2.36; o = OP['bath']; l, r = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2; s.m(PANEL, WALL)
    for i, j, q, e in cut(bz - .1, IZ, FL, FL + h, [o]): nu, nv = max(1, round((j - i) / C)), max(1, round((e - q) / C)); s.m(PANEL, WALL); s.rect((bx_, q, i), (0, 0, j - i), (0, e - q, 0), nu, nv, uv0=(i, q)); s.m(PANEL, '#93a29a'); s.rect((bx_ + .1, q, j), (0, 0, i - j), (0, e - q, 0), nu, nv, uv0=(i, q))
    s.m(PANEL, WALL); s.rect((IX, FL, bz - .1), (bx_ - IX, 0, 0), (0, h, 0), 16, 20); s.m(CONC, '#d9d8cc', .2, kind='tile'); s.rect((bx_ + .1, FL, bz), (IX - bx_ - .1, 0, 0), (0, 1.5, 0), 15, 13); s.m(PANEL, '#93a29a'); s.rect((bx_ + .1, FL + 1.5, bz), (IX - bx_ - .1, 0, 0), (0, h - 1.5, 0), 15, 8)
    s.m(CONC, '#d9d8cc', .2, kind='tile'); s.rect((IX - .006, FL, bz), (0, 0, IZ - bz), (0, 1.5, 0), 21, 13); s.rect((IX, FL, IZ - .006), (bx_ + .1 - IX, 0, 0), (0, 2.0, 0), 15, 17); s.m(CONC, '#cfccc0', .45, kind='hex'); s.rect((bx_ + .1, FL + .005, IZ), (IX - bx_ - .1, 0, 0), (0, 0, bz - IZ), 15, 21); s.m(PLY, '#98896c'); s.rect((bx_, FL + h, IZ), (IX - bx_, 0, 0), (0, 0, bz - .1 - IZ), 16, 22); s.m(PLY, '#a9a290'); s.rect((bx_ + .1, FL + h - .02, bz), (IX - bx_ - .1, 0, 0), (0, 0, IZ - bz), 15, 21)
    s.m(WOOD, '#aaa28e', wear=.4, kind='paint'); s.board((bx_, FL + h + .02, bz - .1), (bx_, FL + h + .02, IZ), .06, .09, seg=16); s.board((bx_ - .02, FL + h + .02, bz - .1), (IX, FL + h + .02, bz - .1), .06, .09, seg=12)
    for q in (l - .04, r + .04): s.board((bx_ - .01, FL, q), (bx_ - .01, FL + 2.13, q), .08, .02, up=(-1, 0, 0), seg=6)
    s.board((bx_ - .012, FL + 2.09, l - .08), (bx_ - .012, FL + 2.09, r + .08), .08, .022, up=(-1, 0, 0), seg=4); s.board((bx_ + .05, FL, l + .006), (bx_ + .05, FL + 2.05, l + .006), .11, .014, up=(0, 0, 1), seg=6); s.board((bx_ + .05, FL, r - .006), (bx_ + .05, FL + 2.05, r - .006), .11, .014, up=(0, 0, -1), seg=6); s.board((bx_ + .05, FL + 2.044, l), (bx_ + .05, FL + 2.044, r), .11, .014, up=(0, -1, 0), seg=4)

def innercolour(w, P, ops):
    """the boards inside: smoked at the top, handled at hand height, stained where the window leaks (a factor on the paint)"""
    e = P[:, 0] if w[0] == 'z' else P[:, 2]; y = P[:, 1] - FL
    C = np.ones((len(P), 3)) * (1 + .05 * vnoise(e / .8, y / .6, 21) + .035 * vnoise(e / .19, y / 1.4, 22))[:, None]
    smoke = smooth01((y - 1.5) / 1.3); C *= 1 - smoke[:, None] * (1 - V(.80, .74, .62))
    hand = np.exp(-((y - 1.02) / .2) ** 2) * smooth01(.4 + .9 * vnoise(e / .55, .2, 23)); C *= 1 - .5 * hand[:, None] * (1 - V(.78, .72, .62))
    for o in ops:
        for k in (-1, 1):
            d = np.abs(e - (o['c'] + k * (o['w'] / 2 + .11))); j = np.exp(-(d / .10) ** 2) * np.exp(-((y - 1.1) / .42) ** 2); C *= 1 - .55 * j[:, None] * (1 - V(.66, .58, .46))
            if o['sort'] != 'door':
                x = o['c'] + k * o['w'] / 2 + .015 * np.sin(y * 13); run = np.exp(-((e - x) / .045) ** 2) * (y < o['y0']) * smooth01((y - (o['y0'] - .8)) / .6); C *= 1 - .7 * run[:, None] * (1 - V(.74, .66, .50))
    if w == 'x-': j = np.exp(-((e + .45) / .5) ** 4) * np.exp(-((y - .72) / .12) ** 2); C *= 1 - .5 * j[:, None] * (1 - V(.6, .54, .44))      # (behind the couch, where heads rest)
    return C

def floor_boards(s):
    """planks of .11 with their own tones; walked paths worn pale between bed, door and sink; sand at the door"""
    r = np.random.default_rng(61); X0 = -IX; n = int(round(2 * IX / .112)); pitch = 2 * IX / n
    ways = [[(-1.2, 2.9), (-.3, 2.0), (.3, .4), (1.0, -2.0), (1.35, -4.2)], [(-.3, 2.0), (.6, 1.3), (1.7, -1.35), (2.4, -1.35)], [(.3, .4), (-1.0, -.6), (-1.8, -1.6)], [(.6, 1.3), (.95, 2.45), (1.6, 2.6)]]
    seg = [(V(a[0], a[1]), V(b[0], b[1])) for w in ways for a, b in zip(w, w[1:])]
    def worn(x, z):
        d = np.full(x.shape, 9.)
        for a, b in seg:
            ab = b - a; t = np.clip(((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / (ab @ ab), 0, 1); d = np.minimum(d, np.hypot(x - a[0] - ab[0] * t, z - a[1] - ab[1] * t))
        return d
    for i in range(n):
        x = X0 + (i + .5) * pitch; z = -IZ; tone0 = r.uniform(.85, 1.15)
        while z < IZ - .02:
            l = r.uniform(1.4, 3.6); z1 = min(IZ, z + l); tone = tone0 * r.uniform(.88, 1.12); m = max(2, int((z1 - z) / .225) + 1); Z = np.linspace(z + .0015, z1 - .0015, m + 1); xs = np.array([x - pitch / 2 + .0015, x - pitch / 4, x + pitch / 4, x + pitch / 2 - .0015]); XX, ZZ = np.meshgrid(xs, Z, indexing='ij')
            s.m(FLOOR, '#75604a', 1.12); P = np.stack([XX, FL + r.uniform(-.0015, .0012) + 0 * XX, ZZ], 2); d = worn(XX, ZZ) + .14 * vnoise(XX / .25, ZZ / .25, 62); w_ = smooth01((.48 - d) / .38)
            C = tone * (1 + .09 * vnoise(XX / .4, ZZ / .7, 63))[..., None] * (1 + w_[..., None] * (V(1.34, 1.33, 1.32) - 1)); sand = smooth01((.95 - np.hypot(XX - 1.35, (ZZ + 4.2) * .8) + .25 * vnoise(XX / .13, ZZ / .13, 64)) / .7); C = C * (1 - sand[..., None] * .75) + sand[..., None] * .75 * lin('#a39478') / np.maximum(lin('#75604a'), .01)
            edge = np.minimum(np.minimum(XX + IX, IX - XX), np.minimum(ZZ + IZ, IZ - ZZ)); C *= (1 - .3 * smooth01((.35 - edge) / .35))[..., None]
            W = np.zeros((4, m + 1, 4)); W[:] = s.par; W[..., 0] = s.par[0] * (1 - .28 * w_)
            T = np.stack([ZZ + r.random() * 2, XX - x + .1436 + r.integers(0, 12) * .1547], 2)          # (the scan's planks run across it: each of ours lies within one of them)
            s.grid(P, uv=T, col=np.clip(C * s.tint, 0, 4), w=W, N=np.broadcast_to((0, 1, 0), P.shape)); f = s.f[-1]; p = s.p[-1]; t0 = f[0] - (s.nv - len(p)); nn = np.cross(p[t0[1]] - p[t0[0]], p[t0[2]] - p[t0[0]])
            if nn[1] < 0: s.f[-1] = f[:, ::-1]
            z = z1
    s.m(PLY, '#1c1712', 1.2); s.rect((-IX, FL - .012, IZ), (2 * IX, 0, 0), (0, 0, -2 * IZ), 10, 14)

def doors():
    """leaves, each about its own hinge: name -> (mesh, where the hinge is)"""
    out = {}; f = OP['front']; hx, hz = L['doors'][0]['hinge']; TURQ = '#4e7f7c'
    d = H(True); w, h = .925, 2.035; d.m(WOOD, TURQ, wear=.36, kind='paint')      # six panels are painted wood; upper glass with a crack
    for x in (-.06, -w + .06): d.board((x, .012, 0), (x, h, 0), .12, .038, up=(0, 0, 1), seg=8)
    for y, t in ((.11, .22), (.92, .14), (h - .06, .12)): d.board((-.12, y, 0), (-w + .12, y, 0), t, .036, up=(0, 0, 1), seg=4)
    d.board((-w / 2, .2, 0), (-w / 2, .86, 0), w - .22, .016, up=(0, 0, 1), seg=4); d.board((-w / 2, .98, 0), (-w / 2, 1.93, 0), .03, .03, up=(0, 0, 1), seg=4); d.board((-.12, 1.45, 0), (-w + .12, 1.45, 0), .03, .03, up=(0, 0, 1), seg=3); d.m(TIN, '#8d7a4c', .6, .8)
    for z in (-1, 1): d.lathe([(0, 0), (.026, 0), (.026, .006), (.010, .012), (.010, .035), (.026, .045), (.028, .062), (.018, .074), (0, .076)], 14, at=(-w + .065, .95, .019 * z), R=RX(90 * z))
    out['door_front'] = (d, (hx, FL, hz)); g = H(); g.m(CONC, '#a9b8b0', .1, kind='glass'); g.rect((-w + .11, .98, 0), (w - .22, 0, 0), (0, .95, 0), 4, 4); out['door_glass'] = (g, (hx, FL, hz))
    d = H(); d.m(WOOD, TRIM, wear=.4, kind='paint')      # (the screen door: a painted frame wide enough to read as one, a middle rail and a brace against sagging)
    for x in (-.058, -w + .058): d.board((x, .02, 0), (x, h - .01, 0), .116, .030, up=(0, 0, 1), seg=8)
    for y, t in ((.12, .20), (1.0, .12), (h - .065, .11)): d.board((-.115, y, 0), (-w + .115, y, 0), t, .028, up=(0, 0, 1), seg=4)
    d.board((-.115, .235, 0), (-w + .115, .925, 0), .05, .022, up=(0, 0, 1), seg=4)
    d.m(TIN, '#6d6558', .9, .6); d.tube([(-w + .05, .98, -.02), (-w + .05, .99, -.05), (-w + .05, 1.10, -.05), (-w + .05, 1.11, -.02)], .006, 6); out['door_screen'] = (d, (hx, FL, hz - .10)); g = H(); g.m(CLOTH, '#5b5f5c', kind='screen'); g.rect((-.07, .17, .0), (-w + .14, 0, 0), (0, .80, 0), 14, 14, f=lambda P: P + np.stack([0 * P[..., 0], 0 * P[..., 0], -.11 * np.exp(-((P[..., 0] + .68) ** 2 / .03 + (P[..., 1] - .24) ** 2 / .012))], 2))
    g.rect((-.07, 1.03, .0), (-w + .14, 0, 0), (0, .92, 0), 6, 6); out['door_mesh'] = (g, (hx, FL, hz - .10))
    d = H(True); hx, hz = L['doors'][1]['hinge']; d.m(WOOD, '#a8a08c', wear=.3, kind='paint'); d.board((.05, .01, -.47), (.05, 2.03, -.47), .925, .034, up=(1, 0, 0), seg=14)
    for y0, y1 in ((.2, .85), (1.02, 1.85)):
        for z in (-.25, -.69): d.board((.05 - .018, y0, z), (.05 - .018, y1, z), .30, .006, up=(-1, 0, 0), seg=5); d.board((.05 + .018, y0, z), (.05 + .018, y1, z), .30, .006, up=(1, 0, 0), seg=5)
    d.m(TIN, '#8d7a4c', .6, .8); [d.lathe([(0, 0), (.024, 0), (.010, .01), (.010, .03), (.026, .045), (.018, .066), (0, .068)], 12, at=(.05 + .017 * z, .95, -.87), R=RZ(-90 * z)) for z in (-1, 1)]; out['door_bath'] = (d, (hx, FL, hz)); return out
