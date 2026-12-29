"""Under the house, the lot and what lies flat on it, the fence, the dock; and the plain house one sees from far.
Things gather at edges, against legs and walls; the middle stays free to walk. A thing that would be cleared away by a tidy man is in `yard`."""
from things import *
def ground_y(z): return 0 if z > -9 else -1.30 * min(1, (-9 - z) / 8.0) ** 1.15      # (the bank of KEYS.md: 1.30 m down over 8 m)
POLE = (-6.4, 15.0)
ON_SLAB = lambda x, z: -3.25 < x < 3.3 and -4.4 < z < 3.9
floor_at = lambda x, z: .036 if ON_SLAB(x, z) else ground_y(z)

# ------------------------------------------------------------------ what lies flat
def slab(s):
    """a poured slab that has cracked and lost its corners: oil, damp, the tide's dirt"""
    nx, nz = 24, 32; X = np.linspace(-3.25, 3.3, nx + 1); Z = np.linspace(3.9, -4.4, nz + 1); XX, ZZ = np.meshgrid(X, Z, indexing='ij')
    P = np.stack([XX, .032 + .004 * vnoise(XX / .7, ZZ / .7, 70), ZZ], 2)
    ex, ez = np.minimum(XX + 3.25, 3.3 - XX), np.minimum(3.9 - ZZ, ZZ + 4.4)
    jag = .16 * np.clip(vnoise(XX / .33 + ZZ / .41, ZZ / .29, 71), -.4, 1) + .06 * vnoise(XX / .09, ZZ / .11, 72)
    corner = sum(np.clip(1 - np.hypot(XX - cx, ZZ - cz) / r, 0, 1) for cx, cz, r in ((3.3, 3.9, 1.5), (-3.25, -4.4, .8), (3.3, -4.4, .55)))
    for e, ax, sg in ((ex, 0, XX), (ez, 2, ZZ)):
        edge = e < 1e-3; P[..., ax][edge] -= np.sign(P[..., ax] - (0 if ax == 0 else -.25))[edge] * np.clip(jag + corner * .55, 0, 1.0)[edge]
    s.m(CONC, '#857e70', 1.05)
    C = 1 + .2 * vnoise(XX / 1.1, ZZ / 1.1, 73) + .12 * vnoise(XX / .28, ZZ / .28, 74); C = C[..., None] * np.ones(3)
    for cx, cz, r, k in ((1.9, -1.0, .5, .45), (2.3, -.4, .3, .4), (-.1, 2.9, .65, .28), (1.0, 2.5, .25, .5), (-2.6, -4.0, 1.0, .25), (.6, -2.0, .35, .35)):
        d = np.hypot(XX - cx, ZZ - cz) / (r * (1 + .35 * vnoise(XX / .13, ZZ / .13, 75))); C *= 1 - (np.clip(1.4 - d * 1.2, 0, 1) * k)[..., None] * V(.9, .95, 1.0)
    damp = np.clip(.5 + vnoise(XX / .9, ZZ / .9, 76), 0, 1) * np.clip(1 - np.minimum(ex, ez) / .7, 0, 1); C *= 1 - .22 * damp[..., None]
    s.grid(P, uv=np.stack([XX, ZZ], 2), col=C * s.tint, N=np.broadcast_to((0, 1, 0), P.shape)); face_to(s, (0, 1, 0))
    rim = np.concatenate([P[:, 0], P[-1, 1:], P[::-1, -1][1:], P[0, ::-1][1:]]); s.m(CONC, '#6e685c', 1.1); Q = np.stack([rim, rim * V(1, 0, 1) + V(0, -.1, 0)], 1); s.grid(Q, two=True)
    # cracks: thin dark jagged lines with a lip
    r = np.random.default_rng(77); s.m(CONC, '#2b2823', 1.0)
    for x, z, a, n in ((-3.0, 2.1, -.15, 26), (.4, 3.7, -1.75, 30), (3.1, -2.4, 3.3, 17), (-.9, -4.2, 1.2, 14), (1.4, .9, 2.1, 9)):
        p = V(x, .0375, z); d = V(math.cos(a), 0, math.sin(a)); pts = [p]
        for _ in range(n):
            d = unit(d + V(r.normal(0, .5), 0, r.normal(0, .5))); p = p + d * .13
            if not (-3.15 < p[0] < 3.2 and -4.3 < p[2] < 3.8): break
            pts.append(p)
        for i, (a_, b_) in enumerate(zip(pts, pts[1:])):
            side = unit(np.cross(b_ - a_, V(0, 1, 0))); w = .0045 * (1 - i / len(pts)) + .0012; q = np.array([a_ + side * w, a_ - side * w, b_ - side * w, b_ + side * w]); s.raw(q, [(0, 1, 0)] * 4, q[:, [0, 2]], [(0, 2, 1), (0, 3, 2)]); face_to(s, (0, 1, 0))

def strip(s, pts, width, col, cov, y=.010, rough=1.0, seed=0, profile=(0, .75, 1, .75, 0), step=.28):
    """a long flat mark along a way: cov = how much of it there is"""
    P = np.array([(x, 0, z) for x, z in pts], float); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); L_ = np.r_[0, np.cumsum(seg)]; t = np.linspace(0, L_[-1], int(L_[-1] / step) + 2); Q = np.stack([np.interp(t, L_, P[:, i]) for i in range(3)], 1)
    for _ in range(3): Q[1:-1] = (Q[:-2] + Q[1:-1] * 2 + Q[2:]) / 4
    d = unit(np.gradient(Q, axis=0)); side = unit(np.cross(d, V(0, 1, 0))); n = len(profile); G = np.zeros((len(Q), n, 3)); W = np.zeros((len(Q), n, 4))
    s.m(SAND, col, rough)
    for i in range(len(Q)):
        end = min(1, i / 3, (len(Q) - 1 - i) / 3)
        for j, f in enumerate(np.linspace(-.5, .5, n)):
            ww = width * (1 + .22 * float(vnoise(t[i] / .7, j * 3.1, seed))); p = Q[i] + side[i] * f * ww + side[i] * .05 * float(vnoise(t[i] / 1.9, .5, seed + 1)); p[1] = floor_at(p[0], p[2]) + y
            G[i, j] = p; W[i, j] = (rough, 0, profile[j] * cov * end * (1 + .35 * float(vnoise(t[i] / .5, j, seed + 2))), 0)
    s.grid(G, uv=G[..., [0, 2]], w=W, N=np.broadcast_to((0, 1, 0), G.shape)); face_to(s, (0, 1, 0))
def blob(s, x, z, rx, rz, col, cov, rot_=0, y=.012, rough=1.0, seed=0):
    """a round-ish flat mark"""
    s.m(SAND, col, rough); na, nr = 18, 4; G = np.zeros((na + 1, nr, 3)); W = np.zeros((na + 1, nr, 4)); c, sn = math.cos(math.radians(rot_)), math.sin(math.radians(rot_))
    for i in range(na + 1):
        a = i / na * 2 * math.pi; wob = 1 + .3 * float(vnoise((i % na) * .9, seed * 1.7, seed)) + .24 * float(vnoise((i % na) * 2.9, seed * .7, seed + 5))
        for j, f in enumerate((0, .45, .75, 1.0)):
            u, v = math.cos(a) * rx * f * wob, math.sin(a) * rz * f * wob; px, pz = x + u * c - v * sn, z + u * sn + v * c; G[i, j] = (px, floor_at(px, pz) + y + .0004 * (3 - j), pz); W[i, j] = (rough, 0, cov * (1, .80, .42, 0)[j], 0)
    s.grid(G, uv=G[..., [0, 2]], w=W, N=np.broadcast_to((0, 1, 0), G.shape)); face_to(s, (0, 1, 0))
def decals(s):
    """the lot's history written on its ground (the ground itself is the map's)"""
    for k, x in enumerate((6.33, 7.90)):          # two ruts from the lane to where the truck stands
        strip(s, [(x + .25, 16.4), (x + .12, 13.6), (x - .03, 10.5), (x + .02, 7.5), (x, 4.0), (x + .03 * (k * 2 - 1), 1.7)], .52, '#7a705f', 1.05, seed=80 + k)
    blob(s, 7.1, 4.3, 1.5, 3.1, '#8a806d', .42, seed=3); blob(s, 7.08, 6.25, .50, .66, '#2e2922', .76, 15, .016, .55, seed=4); [blob(s, 7.08 + dx, 6.25 + dz, r_, r_ * 1.2, '#29241e', .66, 0, .017, .5, seed=40 + k) for k, (dx, dz, r_) in enumerate(((.52, -.3, .06), (-.38, .62, .09), (.1, .86, .04), (-.6, -.18, .05)))]; blob(s, 7.5, 5.6, .16, .2, '#242019', .9, 0, .018, .3, seed=5); blob(s, 6.85, 2.3, .22, .27, '#332d24', .7, 40, .017, .4, seed=6)
    strip(s, [(6.2, 3.9), (5.6, 2.4), (5.1, .6), (4.7, -.8), (4.05, -1.25)], .62, '#968a73', .92, seed=82)          # truck to stair
    strip(s, [(3.9, -1.0), (2.6, -1.8), (1.55, -3.6), (.9, -5.9), (-.5, -7.6), (-1.9, -9.6), (-2.45, -12.2), (-2.57, -16.2)], .56, '#8a7f69', .9, y=.014, seed=83)          # stair to dock, under the house
    blob(s, .25, -2.2, .45, .3, '#1c1915', .85, 25, .015, .25, seed=7); blob(s, .9, -1.55, .2, .16, '#26221c', .7, 0, .016, .3, seed=8)
    for i, (x, z, rx, rz, r_) in enumerate(((-2.9, -4.2, .9, .55, 20), (-3.2, -.6, .45, 1.5, 0), (-3.1, 3.6, .8, .7, -30), (.2, 3.85, 1.6, .45, 4), (3.25, 1.4, .4, 1.2, 0), (2.4, -4.35, .9, .35, -8), (-.9, -4.35, .8, .3, 10), (3.05, 3.4, .55, .5, 0))): blob(s, x, z, rx, rz, '#a1957c', .9, r_, .017, seed=10 + i)
    strip(s, [(-8.4, -14.3), (-5.5, -13.9), (-2.8, -14.6), (.6, -14.0), (4.0, -14.5), (7.6, -13.8), (11.4, -14.4)], 1.9, '#5f5647', .85, y=.02, seed=84)          # damp sand under the wall
    strip(s, [(-8.2, -11.6), (-4.0, -11.1), (0.2, -12.0), (5.0, -11.2), (11.2, -11.9)], .5, '#5a4e3a', .55, y=.024, seed=85)          # the wrack line: dried weed
    blob(s, .3, -10.9, 1.05, .95, '#4e4941', .8, 0, .02, seed=20)          # ash round the fire
    for i, (x, z, rx, rz) in enumerate(((-5.8, 1.4, 1.5, 2.9), (-6.4, 8.4, 1.0, 1.3), (4.5, 6.5, .7, .9), (-3.9, 9.8, .6, .7))): blob(s, x, z, rx, rz, '#776c57', .55, 8 * i, .013, seed=30 + i)          # under what has stood long
    # the slab has cracked where the ground went from under it, and the wind lays sand over its open edges
    for i, pts in enumerate(([(3.3, 1.7), (2.2, 1.5), (1.5, .7), (.3, .5), (-.4, -.3), (-1.8, -.5), (-3.25, -1.3)], [(.5, .55), (.8, -.7), (.45, -1.8), (.9, -3.0), (.6, -4.4)], [(-1.2, -.45), (-1.6, .9), (-1.3, 2.4), (-1.8, 3.9)], [(2.2, 1.55), (2.5, 2.7), (3.3, 3.0)])):
        q = [pts[0]]
        for (ax, az), (bx_, bz) in zip(pts, pts[1:]): q += [((ax + bx_) / 2 + .11 * float(vnoise(ax * 3.1, az * 2.7, 91 + i)), (az + bz) / 2 + .11 * float(vnoise(az * 3.3, ax * 2.9, 95 + i))), (bx_, bz)]
        strip(s, q, .045, '#2b2722', .95, y=.008, seed=90 + i, step=.14)
    for i, (x, z, rx, rz, r_, c_) in enumerate(((3.05, -.6, .55, 1.3, 8, .92), (3.15, 2.6, .4, .8, -10, .85), (-2.9, 1.2, .5, 1.1, 14, .8), (-.4, 3.6, 1.4, .42, -4, .9), (1.9, -4.15, 1.1, .4, 6, .85), (-2.4, -2.6, .75, .5, 35, .55), (1.2, 1.9, .9, .6, -25, .4))): blob(s, x, z, rx, rz, '#b3a78a', c_, r_, .010, seed=100 + i)
    bulb_shadows(s)
BULB = (-.35, -4.9)          # the bare bulb under the floor (sys/house.ts)
def bulb_shadows(s):
    """the shade each pile throws away from the one bulb: a fan that widens and softens as it goes; a corner with metal 1 is shade, seen only by night (house/mats.ts)"""
    s.m(SAND, '#000000', 1.0, 1.0); h = L['stilts']['half']
    for x in L['stilts']['x']:
        for z in L['stilts']['z']:
            dx, dz = x - BULB[0], z - BULB[1]; d = math.hypot(dx, dz); mid = math.atan2(dz, dx)
            a = [(math.atan2(z + q * h - BULB[1], x + p * h - BULB[0]) - mid + math.pi) % (2 * math.pi) - math.pi for p in (-1, 1) for q in (-1, 1)]; a0, a1 = min(a), max(a)
            rad = [d + h * .9, d + .9, max(4.0, d + 1.8), max(8.6, d + 3.0)]; cov = [.78, .7, .46, 0]; G = np.zeros((len(rad), 4, 3)); W = np.zeros((len(rad), 4, 4))
            for i, t in enumerate(rad):
                p = .09 * (1 / d - 1 / t) + .006; inner = min(p, (a1 - a0) / 2)
                for j, (ang, k) in enumerate(((a0 - p, 0), (a0 + inner, 1), (a1 - inner, 1), (a1 + p, 0))):
                    px, pz = BULB[0] + t * math.cos(mid + ang), BULB[1] + t * math.sin(mid + ang); G[i, j] = (px, floor_at(px, pz) + .022, pz); W[i, j] = (1, 1, cov[i] * k * (1 if i else .9), 0)
            s.grid(G, uv=G[..., [0, 2]], w=W, N=np.broadcast_to((0, 1, 0), G.shape)); face_to(s, (0, 1, 0))

def leaf(s, p, a, tilt, size, col):
    p = np.asarray(p, float); d = V(math.cos(a), 0, math.sin(a)); n = unit(V(tilt[0], 1, tilt[1])); d = unit(d - n * (d @ n)); e = np.cross(n, d); s.m(CLOTH, col, 1.0)
    q = np.array([p - d * size, p + e * size * .48 + n * size * .12, p + d * size * 1.1 + n * size * .2, p - e * size * .48 + n * size * .1]); s.raw(q, [n] * 4, q[:, [0, 2]], [(0, 1, 2), (0, 2, 3)]); face_to(s, n)
def litter(s):
    """leaves drifted against whatever stands, husks, broken shell, coral rock"""
    r = np.random.default_rng(91); COL = ['#6e5a34', '#82703f', '#5b4a2c', '#8a7a4e', '#6a6a3a', '#9a8a5a', '#4f3f26']
    spots = [(x, z, .5, 26) for x in L['stilts']['x'] for z in L['stilts']['z']] + [(-8.2, z, .65, 45) for z in np.arange(-6.5, 13.5, 1.6)] + [(x, 13.45, .5, 26) for x in (-7.2, -5.1, -2.2, 1.0, 3.8, 10.4)] + [(-4.6, -1.0, .6, 60), (-6.3, 3.8, .6, 60), (-6.6, 8.6, .8, 60), (4.3, 5.1, .4, 30), (-3.0, -3.9, .5, 50), (3.15, -1.5, .3, 30)]
    for x, z, rad, n in spots:
        a0 = r.uniform(0, 6.3)
        for _ in range(int(n * .6)):
            a = a0 + r.normal(0, 1.3); d = abs(r.normal(0, rad * .55)) + .13; px, pz = x + math.cos(a) * d, z + math.sin(a) * d
            leaf(s, (px, floor_at(px, pz) + .012 + .02 * r.random() ** 3, pz), r.uniform(0, 6.3), r.normal(0, .25, 2), r.uniform(.028, .065), COL[r.integers(len(COL))])
    for _ in range(260):          # odd ones anywhere
        px, pz = r.uniform(-8.2, 11.2), r.uniform(-12, 13.4)
        if 5.9 < px < 8.3 and 1.3 < pz < 7.1: continue
        leaf(s, (px, floor_at(px, pz) + .012, pz), r.uniform(0, 6.3), r.normal(0, .2, 2), r.uniform(.025, .055), COL[r.integers(len(COL))])
    # coconut husks and fronds' butts
    for x, z, a in ((-7.6, -5.8, .4), (-7.2, -5.2, 2.0), (-6.9, -6.4, 4.0), (9.6, -8.6, 1.0), (-4.6, 12.2, 3.0), (10.4, 10.5, 5.0)):
        s.m(WOOD, '#6b5537', 1.1); s.push((x, ground_y(z) + .085, z), RY(math.degrees(a)) @ RZ(78)); s.lathe([(0, -.15), (.055, -.12), (.095, -.04), (.1, .05), (.07, .12), (.02, .155), (0, .16)], 10); s.pop()
    # broken shell
    s.m(CONC, '#cfc6b0', .7)
    for _ in range(230):
        px = r.uniform(-8.3, 11.3); pz = r.uniform(-14.4, -9.5) if r.random() < .75 else r.uniform(-9, 12)
        if 5.9 < px < 8.3 and 1.3 < pz < 7.1: continue
        k = r.uniform(.012, .032); a = r.uniform(0, 6.3); c = V(px, floor_at(px, pz) + .012, pz); u = V(math.cos(a), 0, math.sin(a)) * k; w = V(-math.sin(a), 0, math.cos(a)) * k * .7
        q = np.array([c - u, c + w + V(0, k * .35, 0), c + u, c - w + V(0, k * .3, 0), c + V(0, k * .55, 0)]); s.raw(q, [unit(v - c + V(0, k, 0)) for v in q], q[:, [0, 2]], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]); face_to(s, (0, 1, 0))

def rock(s, c, rx, ry, rz, col, seed, wet=None):
    """a lump of coral limestone: pitted, flat where it has sat"""
    r = np.random.default_rng(int(seed)); na, nb = 7, 5; P = np.zeros((na, nb, 3)); C = np.zeros((na, nb, 3)); R = RY(r.uniform(0, 360)) @ RX(r.normal(0, 14))
    base = lin(col) * (1 + r.normal(0, .12)); off = r.uniform(0, 40, 3); knob = np.clip(r.normal(1, .15, (na - 1, nb)), .68, 1.3); tone = np.clip(r.normal(1, .2, (na - 1, nb)), .55, 1.3)          # broken stone: corners and hollows, not a pebble
    knob[:, 0] = knob[0, 0]; knob[:, -1] = knob[0, -1]
    for i in range(na):
        th = i / (na - 1) * 2 * math.pi
        for j in range(nb):
            ph = -math.pi / 2 + j / (nb - 1) * math.pi; d = V(math.cos(ph) * math.cos(th), math.sin(ph), math.cos(ph) * math.sin(th))
            k = 1 + .30 * float(vnoise(d[0] * 2.3 + off[0] + d[1], d[2] * 2.3 + off[1], 33)) + .15 * float(vnoise(d[0] * 6 + off[1], d[2] * 6 + d[1] * 6 + off[2], 34))
            p = d * V(rx, ry, rz) * k * knob[i % (na - 1), j]; p[1] = max(p[1], -ry * .7); q = R @ p + c; P[i, j] = q
            cc = base * (1 + .22 * float(vnoise(d[0] * 9 + off[2], d[1] * 9 + d[2] * 5, 35))) * tone[i % (na - 1), j]
            if wet is not None and q[1] < wet: cc = lin('#4b4739') * (1 + .2 * float(vnoise(q[0] * 7, q[2] * 7, 36)))
            elif float(vnoise(d[0] * 2.6 + off[1], d[1] * 2.6 + d[2] * 2.6, 37)) > .25: cc = cc * V(.55, .55, .52)          # the black crust the weather leaves on limestone, in patches
            C[i, j] = np.clip(cc / MEAN[SAND], 0, 4)
    u = np.stack([np.arange(na)[:, None] / (na - 1) * 2 * math.pi * rx + off[0] + 0 * P[..., 0], np.arange(nb)[None, :] / (nb - 1) * math.pi * ry * 1.4 + off[1] + 0 * P[..., 0]], 2)
    s.m(SAND, col, 1.0); s.grid(P, col=C, uv=u, N=np.zeros_like(P))          # the broken coral of the lot's own picture: pits and shell; (house.py gives every corner the way its faces look)          # (house.py gives every corner the way its faces look)
    face_to_out(s, c)
def face_to_out(s, c):
    p, f = s.p[-1], s.f[-1]; t = f - (s.nv - len(p)); nf = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); out = p[t].mean(1) - c
    if (nf * out).sum() < 0: s.f[-1] = f[:, ::-1]
    if (s.n[-1] * (p - c)).sum() < 0: s.n[-1] = -s.n[-1]
def shore(s):
    """the old sea wall: limestone laid dry, half of it slumped; a gap at the dock with flat stones to land on"""
    r = np.random.default_rng(93)
    for course in (0, 1):
        x = -8.6 + course * .2
        while x < 11.6:
            w = float(r.choice([.16, .26, .36, .52, .85], p=[.2, .28, .26, .18, .08])) * r.uniform(.8, 1.2) * (1 - .15 * course)          # small stuff and a few slabs too big to have moved
            if not (-3.65 < x + w / 2 < -1.45) and not (course and r.random() < .42):
                z = -15.0 + .45 * math.sin(x * .37) + .2 * math.sin(x * 1.3) - .05 + course * .12 + r.normal(0, .17); hy = (.07 + w * .24) * r.uniform(.75, 1.3); y = ground_y(z) + .10 + course * .24 + r.normal(0, .06)
                rock(s, V(x + w / 2, y, z), w * .6, hy, r.uniform(.16, .4), ('#837d70', '#8d8779', '#746f62', '#948c7a')[int(r.integers(4))], int(x * 100) + 2000 + course * 7777, wet=ground_y(-15.0) + .14)
            x += w * r.uniform(.75, 1.05) + (r.uniform(.2, .7) if r.random() < .09 else 0)
    for i in range(34):          # slumped ones in front, coral rubble behind
        x, z = r.uniform(-8.5, 11.5), r.uniform(-16.4, -15.6) if i < 18 else r.uniform(-13.6, -10.5)
        if -3.6 < x < -1.5 or abs(x - .3) < 1.3 and z > -12.5: continue
        k = r.uniform(.07, .22) if i < 18 else r.uniform(.05, .13); rock(s, V(x, ground_y(z) + k * .35, z), k, k * .65, k * .85, '#8a8476', 500 + i, wet=ground_y(-15.6))
    for i, (x, z, w, d_) in enumerate(((-3.45, -14.5, .6, .5), (-1.65, -14.7, .55, .6), (-3.5, -15.5, .5, .45))): rock(s, V(x, ground_y(z) + .02, z), w * .6, .09, d_ * .6, '#8f897c', 700 + i, wet=ground_y(z) - .02)

# ------------------------------------------------------------------ small things
def trap(s, at, yaw, k=1., tilt=0):
    """a stone crab trap: a crate of slats with a hole in its lid"""
    s.push(at, RY(yaw) @ RZ(tilt), k); s.m(WOOD, ['#7c7466', '#8b8272', '#6b665b'][rng.integers(3)], wear=.5); w = .40
    for y in np.linspace(.035, .30, 5):
        for sg in (-1, 1): s.board((-w / 2, y, sg * w / 2), (w / 2, y, sg * w / 2), .040, .009, up=(0, 0, 1), ends=False, ch=.001); s.board((sg * w / 2, y, -w / 2), (sg * w / 2, y, w / 2), .040, .009, up=(1, 0, 0), ends=False, ch=.001)
    for x in np.linspace(-w / 2 + .03, w / 2 - .03, 6): s.board((x, .325, -w / 2), (x, .325, w / 2 if abs(x) > .08 else -.07), .045, .009, ends=False, ch=.001)
    for x in (-1, 1):
        for z in (-1, 1): s.board((x * (w / 2 - .02), 0, z * (w / 2 - .02)), (x * (w / 2 - .02), .325, z * (w / 2 - .02)), .03, .03, up=(0, 0, 1), ends=False)
    s.m(CONC, '#8f8a80'); s.board((-w / 2 + .02, .035, 0), (w / 2 - .02, .035, 0), w - .05, .05); s.m(TIN, '#4b4a46', .9); s.lathe([(.045, .33), (.055, .33), (.055, .338), (.045, .338)], 12); s.pop()
def buoy(s, at, c, R=None): s.push(at, R); s.m(CONC, c, .9); s.lathe([(0, 0), (.05, .01), (.07, .05), (.07, .16), (.05, .20), (0, .21)], 8); s.m(CONC, '#cfcabc', .9); s.lathe([(.0715, .08), (.0715, .12)], 8); s.pop()
def rope(s, pts, r=.006, col='#b9ae8f', n=20):
    P = np.array(pts, float); t = np.linspace(0, len(P) - 1, n); Q = np.stack([np.interp(t, range(len(P)), P[:, i]) for i in range(3)], 1); s.m(CLOTH, col); s.tube(Q, r, 3 if r < .006 else 4, caps=False)
def pail(s, at, col, R=None, lid=False):
    """a bait bucket"""
    s.push(at, R); s.m(CONC, col, .55); s.lathe([(0, .004), (.128, .004), (.133, .02), (.148, .34), (.155, .345), (.155, .362), (.147, .366), (.144, .345), (.129, .03), (0, .03)], 16)
    for y in (.29, .315): s.lathe([(.147, y - .004), (.152, y), (.147, y + .004)], 16)
    s.m(TIN, '#6b6a64', .7, .7); s.tube([(.152 * math.cos(a), .33 + .0 * a - .10 * math.sin(a), .02 * math.sin(a)) for a in np.linspace(0, math.pi, 9)], .0035, 4, caps=False)
    if lid: s.m(CONC, col, .55); s.lathe([(.157, .365), (.15, .385), (0, .39)], 16)
    s.pop()
def hull(s, L_, W, H_, col, inside, rust=0):
    """a flat boat of tin or glass: three bent sheets and a bow that rises; length along +z, its keel at y = 0"""
    n = 18; Zs = np.linspace(-L_ / 2, L_ / 2, n); sec = [(0, 0), (.62, .015), (.80, .06), (.93, .55), (1.0, 1.0)]
    def at(z, k): f = max(0, (z / L_ + .5 - .62) / .38); w = W / 2 * (1 - .62 * f ** 2.0); up = .30 * f ** 2.2; x, y = sec[k]; return V(x * w, y * H_ + up * (1 - .35 * y), z)
    for sg in (-1, 1):
        P = np.array([[at(z, k) * V(sg, 1, 1) for k in range(5)] for z in Zs]); s.m(TIN, col, .55, .15, wear=rust, kind='rust'); s.grid(P, flip=sg < 0); s.m(TIN, inside, .7, .15, wear=rust * .8, kind='rust'); s.grid(P * V(.97, 1, .995) + V(0, .015, 0), flip=sg > 0); s.m(TIN, '#97978f', .6, .5); s.tube([P[i, 4] for i in range(n)], .016, 6); s.m(CONC, '#4a453b', .9); s.tube([P[i, 2] * V(1.01, 1, 1) for i in range(n)], .009, 4)
    for e, z in ((0, -L_ / 2), (n - 1, L_ / 2)): a = [at(z, k) for k in range(5)]; pts = [p * V(-1, 1, 1) for p in a[::-1]] + a[1:]; m = np.mean(pts, 0); s.m(TIN, col, .55, .15, wear=rust, kind='rust'); q = np.array(pts + [m]); f = np.array([(i, i + 1, len(pts)) for i in range(len(pts) - 1)]); nn = np.cross(q[f[2][1]] - q[f[2][0]], q[f[2][2]] - q[f[2][0]]); f = f if (nn[2] > 0) == (e > 0) else f[:, ::-1]; s.raw(q, [(0, 0, 1 if e else -1)] * len(q), q[:, :2], f); s.raw(q - V(0, 0, .01 if e else -.01), [(0, 0, -1 if e else 1)] * len(q), q[:, :2], f[:, ::-1])
def outboard(s, at, yaw, tilt=0, col='#3f5f6d'):
    s.push(at, RY(yaw) @ RX(tilt)); s.m(TIN, col, .45, .0, wear=.45, kind='rust'); s.cushion((0, .52, 0), (.25, .30, .42), k=4, n=10); s.m(CONC, '#cfcabc', .5); s.board((-.128, .50, -.15), (-.128, .50, .15), .05, .003, up=(-1, 0, 0)); s.board((.128, .50, -.15), (.128, .50, .15), .05, .003, up=(1, 0, 0)); s.m(TIN, '#55595c', .6, .5, wear=.5, kind='rust'); s.board((0, -.25, 0), (0, .38, 0), .10, .15, up=(0, 0, 1), ch=.03, seg=3); s.board((0, -.24, -.20), (0, -.24, .13), .16, .012); s.lathe([(0, -.22), (.03, -.20), (.045, -.08), (.045, .08), (.02, .18), (0, .19)], 12, at=(0, -.38, 0), R=RX(90)); s.board((0, -.58, .0), (0, -.38, .0), .13, .012, up=(1, 0, 0))
    for i in range(3): s.push((0, -.38, -.24), RZ(i * 120) @ RY(0)); s.board((0, .02, 0), (0, .12, .02), .075, .006, up=(.5, 0, 1)); s.pop()
    s.board((-.11, .20, .16), (.11, .20, .16), .16, .03, up=(0, 0, 1)); s.tube([(0, .42, .18), (.02, .45, .55)], .014, 7); s.m(CONC, '#222222', .8); s.tube([(.02, .45, .55), (.025, .452, .68)], .02, 8); s.pop()
def netting(s, f, nu, nv, col='#5f6b58', r=.0028):
    """a fishing net: its knots' lines through f(u, v), hung as it falls"""
    s.m(CLOTH, col, 1.0)
    for i in range(nu + 1): s.tube([f(i / nu, j / 9) for j in range(10)], r, 3, caps=False)
    for j in range(nv + 1): s.tube([f(i / 9, j / nv) for i in range(10)], r, 3, caps=False)
def lattice(s, a, b, y0, y1, out, pitch=.135, col='#877f6f'):
    """diagonal slats between two corners (a, b: x,z), from y0 to y1; a few broken"""
    a, b = V(a[0], 0, a[1]), V(b[0], 0, b[1]); L_ = np.linalg.norm(b - a); d = (b - a) / L_; h = y1 - y0; o = unit(V(*out)); r = np.random.default_rng(int(L_ * 977 + h * 31))
    for sg, lift in ((1, .008), (-1, .020)):
        c = -h + pitch * .5
        while c < L_:
            t0, t1 = max(0, -c / h), min(1, (L_ - c) / h)          # the slat from (c, 0) to (c + h, h), cut to the frame
            if t1 - t0 > .08 and r.random() > .05:
                if r.random() < .06: t1 = t0 + (t1 - t0) * r.uniform(.3, .7)
                u0, u1 = c + h * t0, c + h * t1; v0, v1 = (t0, t1) if sg > 0 else (1 - t0, 1 - t1); s.m(WOOD, col, wear=.6); s.board(a + d * u0 + V(0, y0 + h * v0, 0) + o * lift, a + d * u1 + V(0, y0 + h * v1, 0) + o * lift, .036, .011, up=o, ch=.002, ends=False)
            c += pitch * r.uniform(.96, 1.04)
    s.m(WOOD, col, wear=.6)
    for y in (y0, y1): s.board(a + V(0, y, 0) + o * .03, b + V(0, y, 0) + o * .03, .075, .025, up=o, seg=4)
    for p in (a, b): s.board(p + V(0, y0, 0) + o * .03, p + V(0, y1, 0) + o * .03, .075, .025, up=o, seg=3)
def plysheet(s, a, b, y0, y1, out, col='#8a795e', lift=.02):
    a, b = V(a[0], 0, a[1]), V(b[0], 0, b[1]); o = unit(V(*out)); d = unit(b - a); m = (a + b) / 2 + o * lift; w = np.linalg.norm(b - a); s.m(PLY, col, 1.1); s.board(m + V(0, y0, 0), m + V(0, y1, 0), w, .014, up=o, seg=6)
    for y in (y0 + .1, (y0 + y1) / 2, y1 - .1):
        for q in (-w / 2 + .05, w / 2 - .05): nail(s, m + d * q + V(0, y, 0) + o * .008, o, .008, '#4a3022')

# ------------------------------------------------------------------ under the house
STORE = (-3.1, -.3, -4.02, -1.5)          # the store room: x0, x1, z0, z1 (bay-side south-west corner, out of the way)
def store_room(s):
    x0, x1, z0, z1 = STORE; H_ = 2.12; s.m(WOOD, '#776f60', wear=.6)
    for x, z in ((x0, z0), (x1, z0), (x0, z1), (x1, z1), (x1, -2.62), (x1, -1.82), (-1.7, z0), (-1.7, z1)): s.board((x, -.02, z), (x, H_, z), .085, .085, up=(0, 0, 1), seg=6)
    for a, b in (((x0, z0), (x1, z0)), ((x0, z1), (x1, z1)), ((x0, z0), (x0, z1)), ((x1, z0), (x1, z1))): s.board((a[0], H_, a[1]), (b[0], H_, b[1]), .07, .09, up=(0, 1, 0), seg=4)
    lattice(s, (x0, z0), (x1, z0), .06, H_, (0, 0, -1))
    plysheet(s, (x0, z0), (x0, z0 + 1.26), .05, H_ - .05, (-1, 0, 0), '#8a795e'); plysheet(s, (x0, z0 + 1.27), (x0, z1), .05, H_ - .22, (-1, 0, 0), '#72695a', .025)
    plysheet(s, (x0, z1), (-1.7, z1), .05, 1.05, (0, 0, 1), '#83755d'); lattice(s, (x0, z1), (-1.7, z1), 1.07, H_, (0, 0, 1)); lattice(s, (-1.7, z1), (x1, z1), .06, H_, (0, 0, 1))
    plysheet(s, (x1, z0), (x1, -2.62), .05, H_ - .04, (1, 0, 0), '#958368'); plysheet(s, (x1, -1.82), (x1, z1), .05, H_ - .02, (1, 0, 0), '#6f6556')
    # its door, ajar
    a = math.radians(38); hz = -2.60; e = V(x1 + .03 + math.sin(a) * .74, 0, hz + math.cos(a) * .74); h_ = V(x1 + .03, 0, hz)
    s.m(PLY, '#78725f', 1.1); m = (e + h_) / 2; o = unit(np.cross(e - h_, V(0, 1, 0))); s.board(m + V(0, .07, 0), m + V(0, 1.98, 0), .74, .018, up=o, seg=8)
    s.m(WOOD, '#6d6556', wear=.7)
    for y in (.3, 1.72): s.board(h_ + V(0, y, 0) - o * .02, e + V(0, y, 0) - o * .02, .09, .02, up=o)
    s.board(h_ + V(0, .36, 0) - o * .02, e + V(0, 1.66, 0) - o * .02, .075, .018, up=o)
    s.m(TIN, '#4d453c', .8, .6, wear=.8, kind='rust'); s.tube([e + V(0, 1.05, 0) + o * .03 - unit(e - h_) * .08, e + V(0, 1.05, 0) + o * .06 - unit(e - h_) * .10, e + V(0, .93, 0) + o * .03 - unit(e - h_) * .08], .008, 5)
    # the bench, the engine on its stand, the freezer
    s.m(WOOD, '#8a7d64', wear=.5)
    for k in range(4): s.board((-2.97 + k * .15, .90 + .002 * k, -3.95), (-2.97 + k * .15 + .004 * k, .90, -2.2), .145, .045, seg=4)
    for x, z in ((-3.0, -3.9), (-2.5, -3.9), (-3.0, -2.25), (-2.5, -2.25)): s.board((x, .02, z), (x, .88, z), .075, .075, up=(0, 0, 1))
    s.m(PLY, '#80725a'); s.board((-2.75, .32, -3.95), (-2.75, .32, -2.2), .5, .02, seg=4)
    s.model('metal_tool_chest', (-2.78, .92, -2.65), 90, .72, 520, skip=('handle',)); s.model('metal_jerrycan', (-2.75, .33, -3.5), 1.4, 1, 325); s.model('can_rusted', (-2.72, .33, -2.95), 0, 1.3, 130); s.model('can_rusted', (-2.82, .33, -2.72), 2, 1.1, 130); s.model('wooden_bucket_01', (-2.75, .33, -2.4), .5, .7, 325)
    for i, (x, z, c) in enumerate(((-2.85, -3.8, '#8a3a2c'), (-2.66, -3.72, '#bfb9a4'), (-2.9, -3.55, '#3c5a68'), (-2.62, -3.3, '#b08a3c'), (-2.8, -3.18, '#59604a'))): s.m(CONC, c, .5); s.lathe([(0, 0), (.045 + .008 * (i % 2), 0), (.045 + .008 * (i % 2), .11 + .03 * (i % 3)), (.015, .15 + .03 * (i % 3)), (.015, .17 + .03 * (i % 3)), (0, .172 + .03 * (i % 3))], 10, at=(x, .923, z))
    s.m(TIN, '#cfccc0', .6, .0, wear=.45, kind='rust'); s.push((-1.15, .035, -3.55), RY(90)); s.board((0, .42, -.62), (0, .42, .62), .66, .78, ch=.03, seg=7); s.board((0, .845, -.64), (0, .845, .64), .69, .07, ch=.025, seg=7); s.m(CONC, '#38352f'); s.board((0, .02, -.6), (0, .02, .6), .6, .05); s.m(TIN, '#8d8c86', .5, .8); s.board((.355, .80, -.05), (.355, .80, .05), .02, .05, up=(1, 0, 0)); s.pop()
    s.model('plastic_crate_02', (-1.45, .92, -3.55), .2, 1, 390)
    outboard(s, (-1.0, .95, -2.35), 130); s.m(WOOD, '#8d8068', wear=.4); [s.board((-1.0 + a_, .02, -2.35 + b), (-1.0 + a_ * .35, 1.0, -2.35 + b * .35), .08, .035, up=(0, 0, 1)) for a_, b in ((-.32, -.25), (.32, -.25), (-.32, .25), (.32, .25))]; s.board((-1.25, 1.04, -2.35), (-.75, 1.04, -2.35), .22, .045)
    # a net on the wall, corks, spare floats on nails
    netting(s, lambda u, v: V(-3.04 + .06 * math.sin(u * 7 + v * 3) * v + .10 * v * math.sin(u * math.pi), 1.98 - v * (1.0 + .28 * math.sin(u * 3.1)) - .05 * math.sin(u * 19) * v, -3.95 + u * 2.3 - .12 * v * math.sin(u * 6)), 17, 9)
    for i in range(9): buoy(s, (-2.99, 1.86 - .07 * (i % 3), -3.75 + i * .24), ['#b4642c', '#c9b23c', '#a8452f', '#d8d4c2'][i % 4], RZ(8 * (i % 3)))

def under(s):
    store_room(s)
    # reel table, two chairs, a crate, under the porch
    s.push((-.35, .04, -5.0)); s.m(PLY, '#857253', 1.1); [s.lathe([(0, y), (.55, y), (.55, y + .04), (0, y + .04)], 26) for y in (0, .62)]; s.lathe([(.22, .04), (.22, .62)], 16); s.m(TIN, '#6d5b48', .8, .6); [s.lathe([(0, .66), (.02, .66), (.02, .672), (0, .672)], 8, at=(.32 * math.cos(a), 0, .32 * math.sin(a))) for a in (0, 2.1, 4.2)]; s.pop()
    for x, z in ((-.55, -5.15), (-.25, -4.78), (-.05, -5.2)): can(s, (x, .70, z))
    can(s, (-.62, .735, -4.8), RZ(90) @ RY(70), .3); s.m(CONC, '#7d3a2e', .5); s.lathe([(0, 0), (.06, 0), (.065, .03), (.056, .03), (.05, .008), (0, .008)], 14, at=(-.32, .70, -5.32))
    s.model('plastic_monobloc_chair_01', (.62, .04, -5.25), -1.9, .95, 585, tint=(.86, .84, .76)); s.model('painted_wooden_chair_02', (-1.3, .04, -4.62), 1.35, 1.0, 520, tint=(.8, .9, .86)); crate(s, (.35, .04, -4.3), 24, '#b9b5a6', '#3f6f86')
    # along the lane side and the drive side: traps, a tool bench, a barrel, the gas, boards, the ladder
    s.model('barrel_03', (-2.55, .035, 3.55), .4, 1, 650)
    for i, (x, y, z, w) in enumerate([(-2.62, .035, 1.95, 4), (-2.16, .035, 2.0, -9), (-2.62, .365, 1.97, 9), (-2.2, .365, 1.96, -3), (-2.42, .695, 2.0, 17), (-2.58, .035, 2.45, 0), (-2.6, .365, 2.44, -8)]): trap(s, (x, y, z), w)
    for i, (x, y, z) in enumerate([(-2.2, .42, 2.5), (-2.05, .12, 2.62), (-2.28, 1.10, 2.05)]): buoy(s, (x, y, z), ['#b4642c', '#c9b23c', '#b4642c'][i], RX(70) @ RZ(i * 50))
    s.model('metal_tool_chest', (2.45, .66, 3.6), math.pi, .9, 520, skip=('handle',)); s.m(WOOD, GREY, wear=.4); s.board((1.95, .62, 3.6), (2.95, .62, 3.6), .55, .045, seg=4); [s.board((x, .03, z), (x, .6, z), .09, .09, up=(0, 0, 1)) for x in (2.02, 2.88) for z in (3.4, 3.8)]; s.model('metal_jerrycan', (2.2, .04, 3.62), .3, 1, 325); s.model('can_rusted', (2.85, .665, 3.45), 0, 1.3, 130)
    s.model('garden_hose_wall_mounted_01', (2.84, 1.35, -1.4), -90, 1, 520)
    s.m(CLOTH, '#4c5a3c', .8); s.tube([(2.82 - .012 * k + (.2 + .01 * (k % 3)) * math.sin(a) * .25, .055 + .006 * k + .002 * math.sin(a * 3), -1.0 + (.26 - .008 * k) * math.cos(a)) if False else (2.55 + (.3 - .014 * k) * math.cos(a) + .02 * math.sin(k * 3), .052 + .011 * k, -.62 + (.26 - .012 * k) * math.sin(a)) for k in range(6) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)], .014, 5); s.tube([(2.84, 1.1, -1.4), (2.82, .4, -1.3), (2.75, .09, -1.0), (2.84, .075, -.62)], .014, 5, caps=False)
    s.model('old_tyre', (2.66, .33, 2.55), 1.35, 1.05, 325, R=RY(80) @ RX(-10)); s.model('old_tyre', (2.44, .33, 2.45), 1.35, 1.05, 325, R=RY(78) @ RX(-14)); s.model('rusted_wheel_rim_01', (2.2, .12, 2.7), 0, 1.0, 325, R=RX(-78))
    s.push((3.42, 0, 3.82)); s.m(TIN, '#66705f', .7, .0, wear=.42, kind='rust'); s.lathe([(0, .05), (.15, .06), (.185, .13), (.185, 1.05), (.15, 1.15), (.06, 1.19), (0, 1.19)], 20); s.lathe([(.12, 1.16), (.125, 1.16), (.125, 1.32), (.12, 1.32)], 18, a0=30, a1=330); s.m(TIN, '#8d7a4c', .5, .8); s.lathe([(0, 1.19), (.03, 1.19), (.03, 1.27), (0, 1.28)], 8); s.m(CONC, '#8a8478'); s.lathe([(.0, 0), (.24, 0), (.24, .05), (0, .05)], 14); s.pop(); rope(s, [(3.55, 1.25, 2.9), (3.35, 1.4, 2.75), (3.1, 1.9, 2.2), (2.75, 2.2, 2.1)], .007, '#8d8064', 14)
    s.model('wooden_ladder', (-.75, .04, 3.85), .2, 1.15, 520); s.model('cardboard_box_01', (.5, .04, 3.75), .5, 1.0, 195); s.model('wooden_crate_01', (.98, .04, 3.72), 1.4, .9, 390)
    for i in range(4): rodfish(s, (3.02 - .3 - i * .09, .1, 1.30), (3.02 - .3 - i * .09 + .05, 2.2, 1.24 + .02 * i), ['#3b3f44', '#6d2f24', '#2d4a55', '#54504a'][i])
    # a surfboard nobody has waxed in years, against the store room's side
    s.push((-.14, .04, -3.45), RZ(7)); n = 16
    for face, sg in ((0, 1), (1, -1)):
        P = np.array([[V(sg * .028 * math.sqrt(max(0, 1 - (2 * v - 1) ** 2)) * math.sin(math.pi * (.04 + .92 * u)) ** .3, 1.98 * u, (v - .5) * .52 * math.sin(math.pi * (.03 + .87 * u ** .8)) ** .62) for v in np.linspace(0, 1, 7)] for u in np.linspace(0, 1, n)])
        s.m(CONC, '#c3b99d', .42); C = np.clip(s.tint * (1 + .12 * vnoise(P[..., 1] * 3, P[..., 2] * 9 + sg, 44))[..., None] * np.where((np.abs(P[..., 2]) < .012)[..., None], .6, 1) * np.where(((P[..., 1] > 1.2) & (P[..., 1] < 1.45))[..., None], V(.62, .8, .86), 1), 0, 4); s.grid(P, col=C); face_to(s, (sg, 0, 0))
    s.pop()
    # floats strung from a beam, a hank of net on another: hung out to dry
    for i, (z, drop, c) in enumerate(((1.75, .42, '#b4642c'), (2.15, .62, '#d8d4c2'), (2.5, .36, '#c9b23c'), (2.95, .75, '#b4642c'), (3.3, .5, '#4f7a84'))):
        x = .09; rope(s, [(x, FL - .575, z), (x + .02, FL - .575 - drop, z + .02)], .004, '#8d8064', 4); buoy(s, (x + .02, FL - .575 - drop - .21, z + .02), c, RZ(4 * (i - 2)))
    netting(s, lambda u, v: V(-2.86 + .12 * math.sin(u * 5) * v + .05 * math.sin(v * 9), FL - .58 - v * (.55 + .5 * math.sin(u * math.pi) ** 2) , 2.95 + u * 1.0), 9, 8, '#525f50')
    # hammock between two piles at the water side, sagging
    A, B = V(-2.86, 1.75, -6.4), V(-.14, 1.72, -4.25)
    def hm(u, v): d = (B - A); p = A + d * (.10 + .80 * u); w = .52 * math.sin(math.pi * u) ** .8; n = unit(np.cross(d, V(0, 1, 0))); q = (v - .5); return p + n * q * w * 1.25 - V(0, 1, 0) * (1.02 * 4 * u * (1 - u) * .82 - .42 * (2 * q) ** 2 * w * .75) + V(0, .008 * math.sin(v * 40), 0)
    cloth(s, hm, 14, 8, '#99784e', kind='cloth')
    for e, P in ((0, A), (1, B)):
        for v in np.linspace(0, 1, 7): rope(s, [P, hm(e, v)], .003, '#b3a88a', 4)
    x = -.35; s.m(CONC, '#2c2a27'); s.tube([(x, FL - .28, -4.9), (x, FL - .50, -4.9)], .005, 5); s.lathe([(0, -.05), (.02, -.05), (.02, 0), (0, 0)], 10, at=(x, FL - .48, -4.9))

# ------------------------------------------------------------------ the yard
def trailer_skiff(s):
    """the old skiff on the trailer it was last pulled out with, its cover full of leaves"""
    cx, cz = -5.75, 1.4; rust = dict(wear=.85, kind='rust')
    s.m(TIN, '#6b5a4c', .9, .5, **rust)
    for q in (-.48, .48): s.board((cx + q, .40, cz - 1.9), (cx + q, .40, cz + 1.7), .10, .06, up=(1, 0, 0), seg=4); s.board((cx + q, .40, cz + 1.7), (cx, .40, cz + 2.75), .10, .06, up=(1, 0, 0))
    s.board((cx, .40, cz + 2.7), (cx, .40, cz + 3.35), .09, .09, up=(0, 1, 0))
    for z in (-1.8, -.5, .7, 1.65): s.board((cx - .52, .40, cz + z), (cx + .52, .40, cz + z), .07, .05, up=(0, 1, 0))
    s.board((cx - .92, .34, cz - .55), (cx + .92, .34, cz - .55), .06, .06, up=(0, 1, 0))
    for q in (-1, 1):
        s.model('old_tyre', (cx + q * .86, .33, cz - .55), 0, 1.0, 500, R=RY(90)); s.model('rusted_wheel_rim_01', (cx + q * .88, .33, cz - .55), 0, .8, 500, R=RY(90 * q))
        s.m(TIN, '#6b5a4c', .9, .5, **rust); s.tube([(cx + q * .86, .42 + .30 * math.sin(a), cz - .55 + .40 * math.cos(a)) for a in np.linspace(.25, math.pi - .25, 9)], .022, 5)
    s.m(WOOD, '#6f6657', wear=.7); s.board((cx, .0, cz + 3.2), (cx, .36, cz + 3.2), .16, .16, up=(0, 0, 1)); s.board((cx - .12, .02, cz + 3.2), (cx + .12, .02, cz + 3.2), .34, .05)
    s.m(CONC, '#6f695c'); [s.board((cx - .22, .0, cz - 1.55), (cx - .22, .36, cz - 1.55), .2, .4, up=(0, 0, 1)) for _ in (0,)]
    s.push((cx, .58, cz), RY(1.5) @ RZ(3)); hull(s, 4.4, 1.7, .52, '#a9b4ae', '#7d847c', .42); s.m(WOOD, GREY); [s.board((-.72, -.09, z), (.72, -.09, z), .10, .10, seg=3) for z in (-1.3, 1.1)]
    def tp(u, v): z = -2.34 + u * 3.6; q = (v - .5) * 2; r = abs(q); end = min(1, u / .13) ** .7; ridge = (.90 - .10 * math.sin(u * 9) ** 2 - .12 * u) * end + (.30 if u < .001 else .48) * (1 - end); y = ridge * (1 - r ** 1.5) + (.46 + .15 * max(0, u - .6)) * r ** 1.5 if r < .80 else (.57 + .10 * max(0, u - .6)) - (r - .80) * 2.2; x = min(1, r / .80) * .93 * math.copysign(1, q) + .03 * math.sin(z * 9) * r; return V(x, y + .012 * math.sin(z * 13 + q * 4) + .02 * math.sin(z * 3.7 - q * 2.3), z)
    s.m(CLOTH, '#647060', .9, wear=.55, kind='tarp'); P = np.array([[tp(i / 20, j / 16) for j in range(17)] for i in range(21)]); s.grid(P, two=True)
    rope(s, [(-.98, .52, -1.2), (-.6, .89, -1.2), (.6, .89, -1.15), (.98, .52, -1.2)], .006); rope(s, [(-.98, .52, .3), (-.6, .86, .3), (.6, .84, .35), (.98, .52, .3)], .006)
    r = np.random.default_rng(95); COL = ['#6e5a34', '#82703f', '#5b4a2c', '#8a7a4e', '#5c5f34']
    for _ in range(330):          # leaves lodged where the cover sags
        u, v = r.beta(2, 1.4), .5 + r.normal(0, .17)
        if not (.05 < u < .97 and .06 < v < .94): continue
        p = tp(u, v); leaf(s, p + V(0, .012, 0), r.uniform(0, 6.3), r.normal(0, .35, 2), r.uniform(.03, .06), COL[r.integers(5)])
    s.pop()

def yard(s):
    """the things a tidy man would have taken to the dump, and the rest of the lot"""
    trailer_skiff(s); r = np.random.default_rng(96)
    # traps stacked by the lane, not squarely
    for i, (x, y, z, w) in enumerate([(-7.55, 0, 6.3, 5), (-7.1, 0, 6.25, -12), (-6.65, 0, 6.35, 3), (-7.5, .33, 6.3, -4), (-7.02, .33, 6.28, 11), (-7.3, .66, 6.32, 2), (-6.2, 0, 6.7, 34), (-7.5, 0, 5.82, -7)]): trap(s, (x, y, z), w, tilt=(r.normal(0, 3) if y else 0))
    buoy(s, (-6.1, .09, 6.1), '#b4642c', RZ(84)); rope(s, [(-6.1, .1, 6.1), (-6.4, .05, 5.9), (-6.9, .34, 6.1), (-7.3, .7, 6.3)], .007, '#8d8064', 18)
    # storm boards: what was nailed over the windows, pulled off and dropped in a heap, nails up
    s.push((-6.3, 0, 8.6), RY(24))
    for i, (w, h, l, yaw, c) in enumerate(((1.1, .016, 1.3, 4, '#8a785c'), (1.0, .016, 1.22, -13, '#6d6350'), (.95, .016, 1.1, 21, '#958266'), (.14, .035, 2.1, 71, '#7a705e'), (.62, .016, 1.2, -38, '#7f7560'), (.09, .035, 1.7, 8, '#8d8270'), (.14, .03, 1.5, -77, '#6f6656'))):
        a = math.radians(yaw); d = V(math.sin(a), 0, math.cos(a)) * l / 2; y = .03 + i * .033; lean = V(0, r.uniform(-.03, .05), 0); s.m(PLY if w > .3 else WOOD, c, 1.1); m = V(r.uniform(-.18, .18), y, r.uniform(-.2, .2)); s.board(m - d - lean, m + d + lean, w, h, seg=3)
        side = unit(np.cross(d, V(0, 1, 0)))
        for k in (-.85, -.4, .1, .55, .9):
            q = m + d * k + side * (w * .38 * (1 if int(k * 10) % 2 else -1)) + lean * k; s.m(TIN, '#5c3a26', .8, .6); s.tube([q + V(0, h / 2, 0), q + V(r.normal(0, .012), h / 2 + .045, r.normal(0, .012))], .0028, 3)
    s.pop()
    # a toilet bowl that became a flower pot, and did not stay one
    s.push((-4.7, 0, 11.7), RY(32)); s.m(TILE, '#c5c3b6', .35); s.lathe([(0, 0), (.14, 0), (.12, .05), (.085, .12), (.10, .2), (.185, .34), (.215, .40), (.215, .425), (.18, .425), (.15, .36), (.0, .25)], 20); s.board((0, .40, -.30), (0, .78, -.31), .42, .17, up=(0, 0, 1), ch=.03, seg=3); s.board((-.23, .80, -.31), (.23, .80, -.31), .20, .04, up=(0, 1, 0), ch=.015); s.m(WOOD, '#3b3022', 1.2); s.lathe([(0, .385), (.17, .39)], 16)
    for k in range(34): a = r.uniform(0, 6.3); d_ = r.random() * .14; leaf(s, (d_ * math.cos(a), .41 + r.random() * .09, d_ * math.sin(a)), r.uniform(0, 6.3), r.normal(0, .5, 2), r.uniform(.045, .08), ['#5c6b3a', '#6e7a44', '#8a7a4e'][r.integers(3)])
    s.pop()
    # an engine block waiting for a buyer
    s.push((-3.55, 0, 10.0), RY(-22) @ RZ(6)); s.m(TIN, '#57453a', .85, .6, wear=.9, kind='rust'); s.board((-.30, .22, 0), (.30, .22, 0), .34, .32, up=(0, 0, 1), ch=.03, seg=4); s.board((-.28, .42, 0), (.28, .42, 0), .26, .12, up=(0, 0, 1), ch=.02)
    for i in range(4): s.m(TIN, '#2f2722', .9, .5); s.lathe([(.048, .485), (.052, .488), (.04, .48), (0, .44)], 12, at=(-.2 + i * .133, 0, .0)); s.m(TIN, '#57453a', .85, .6, wear=.9, kind='rust'); s.tube([(-.2 + i * .133, .3, .17), (-.2 + i * .133, .33, .27), (-.2 + i * .133 + .02, .16, .29)], .032, 7)
    for x, y, rr in ((.33, .14, .085), (.33, .34, .05), (.33, .24, .03)): s.lathe([(0, -.02), (rr, -.02), (rr, .02), (0, .02)], 14, at=(x, y, 0), R=RZ(90))
    s.m(WOOD, '#5d5446', wear=.8); [s.board((x, .035, -.32), (x, .035, .32), .12, .07) for x in (-.22, .22)]; s.pop()
    # a bicycle that leans on the leg by the lane
    bike(s, (-.55, 0, 4.50), 4, -13)
    # bait buckets
    for i, (x, z, c) in enumerate(((4.62, 6.55, '#c9c6b8'), (4.98, 6.85, '#c3bfae'), (4.55, 7.05, '#5d7480'), (4.9, 6.45, '#b9b5a4'), (1.6, 4.62, '#c9c6b8'), (5.0, 7.55, '#cbc7b6'))):
        R = RZ(91) @ RY(30) if i == 5 else None; pail(s, (x, .15 if i == 5 else 0, z), c, R, lid=i == 2)
    s.model('trashbag', (-4.3, 0, -.9), .5, 1, 455); s.model('trashbag', (-4.7, 0, -1.5), 2.1, .9, 455); s.model('Barrel_01', (-4.3, 0, 4.6), 1, 1, 585, tint=(.5, .46, .42))
    # round the fire: stumps to sit on, one chair, a cooler, what was drunk
    s.model('stone_fire_pit', (.3, ground_y(-10.9) + .08, -10.9), .5, 1.0, 585)
    for i, (x, z, h, rr) in enumerate(((-.95, -10.3, .42, .19), (1.45, -10.15, .36, .23), (1.25, -11.9, .46, .17), (-.9, -11.8, .3, .2))):
        y = ground_y(z); s.m(WOOD, '#73654f', 1.1); prof = [(0, -.03), (rr * 1.12, -.02), (rr, .09), (rr * .94, h * .7), (rr * .97, h)]; s.lathe(prof, 14, at=(x, y, z)); s.m(WOOD, '#8d7a5a', 1.0); s.lathe([(rr * .97, h), (rr * .55, h + .006), (0, h + .008)], 14, at=(x, y, z))
    s.model('plastic_monobloc_chair_01', (-1.55, ground_y(-11.0) - .01, -11.0), 1.5, .95, 585, tint=(.82, .82, .76)); crate(s, (-1.9, ground_y(-9.9), -9.9), -30, '#3f6478', '#c9c7bc', (.52, .32, .32))
    can(s, (-.95, ground_y(-10.3) + .43, -10.3)); can(s, (.95, ground_y(-11.6) + .03, -11.5), RZ(90) @ RY(120), .3); can(s, (-.62, ground_y(-10.9) + .03, -10.55), RZ(90) @ RY(20), .4)

def bike(s, at, yaw, lean):
    """an old beach cruiser: two wheels, a frame of tube, rust where the salt stands"""
    s.push(at, RY(yaw) @ RX(lean)); R_ = .33
    for x in (-.55, .55):
        s.m(CONC, '#1d1c1a', .9); s.tube([(x + R_ * math.cos(a), R_ + .005 + R_ * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 28)], .024, 6, close=False)
        s.m(TIN, '#8a7260', .8, .7, wear=.8, kind='rust'); s.tube([(x + (R_ - .035) * math.cos(a), R_ + .005 + (R_ - .035) * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 28)], .010, 5)
        for k in range(12): a = k * math.pi / 6 + x; s.tube([(x, R_, .012 if k % 2 else -.012), (x + (R_ - .04) * math.cos(a), R_ + (R_ - .04) * math.sin(a), 0)], .0016, 3, caps=False)
    s.m(TIN, '#5f8280', .6, .4, wear=.5, kind='rust'); bb, st, hd, ra, fa = V(-.08, .30, 0), V(-.22, .76, 0), V(.36, .74, 0), V(-.55, R_, 0), V(.55, R_, 0)
    for a, b in ((bb, st), (st, hd), (bb, hd + V(.02, -.1, 0)), (bb, ra), (st, ra), (hd + V(-.03, .07, 0), hd + V(.02, -.12, 0))): s.tube([a, b], .017, 7)
    for q in (-.045, .045): s.tube([hd + V(.02, -.12, q), V(.48, .48, q), fa + V(0, 0, q)], .011, 5)
    s.tube([hd + V(-.02, .05, 0), hd + V(-.06, .18, 0), hd + V(-.02, .20, 0)], .012, 6); s.tube([hd + V(-.14, .24, -.27), hd + V(-.01, .20, -.14), hd + V(.0, .20, .14), hd + V(-.14, .24, .27)], .011, 6)
    s.m(CONC, '#3a2f26', .8); s.cushion(st + V(-.03, .08, 0), (.24, .06, .13), k=2.5, n=6); s.tube([st, st + V(-.02, .07, 0)], .012, 6)
    s.m(TIN, '#6d6558', .8, .7); s.lathe([(0, -.006), (.09, -.006), (.095, 0), (.09, .006), (0, .006)], 16, at=bb + V(0, 0, .035), R=RX(90))
    for q, a in ((1, -.6), (-1, 2.5)): e = bb + V(.16 * math.cos(a), .16 * math.sin(a), q * .06); s.tube([bb + V(0, 0, q * .05), e], .010, 5); s.m(CONC, '#1d1c1a', .9); s.board(e, e + V(0, 0, q * .09), .045, .02); s.m(TIN, '#6d6558', .8, .7)
    s.m(TIN, '#6d6558', .9, .6, wear=.9, kind='rust')
    for k in range(9): s.tube([(.55 + .19 + .0 * k, .72, -.14 + k * .035), (.55 + .14, .50, -.11 + k * .0275)], .004, 3) if False else None
    s.pop()

def fence_runs():
    """the fence's posts: lists of (x, z) along each run, and how far each leans"""
    r = np.random.default_rng(97)
    def run(a, b, n): return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, r.normal(0, .035), r.normal(0, .035), 1.30 + r.normal(0, .025)) for i in range(n + 1)]
    return [run((-8.45, 13.6), (5.5, 13.6), 6), run((9.45, 13.6), (11.4, 13.6), 1), run((-8.45, -7.4), (-8.45, 13.6), 9)]
def fence(s, mesh):
    """chain link on two sides: posts, a sagging rail, one bay run into by something; a gate that has come off its hinge"""
    runs = fence_runs(); r = np.random.default_rng(98)
    mesh.m(WOOD, None, .6); mesh.keep = True
    def panel(tops, bots, u0):
        n = len(tops); G = np.stack([np.array(bots), np.array(tops)], 1); G = np.array([[G[i, 0] + (G[i, 1] - G[i, 0]) * f for f in (0, .5, 1)] for i in range(n)]); U = u0 + np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, 2], axis=0), axis=1))]
        uv = np.stack([np.repeat(U[:, None], 3, 1), G[..., 1]], 2); mesh.grid(G, uv=uv)
    for ri, posts_ in enumerate(runs):
        tops = []
        for i, (x, z, lx, lz, h) in enumerate(posts_):
            if (ri, i) == (0, 3): lz = .20; h = 1.12
            top = V(x + lx, h, z + lz); s.m(TIN, '#62655c', .88, .12, wear=.5, kind='rust'); s.tube([(x, -.15, z), (x + lx * .5, h * .5, z + lz * .5), top], .027, 7); s.lathe([(.032, -.008), (.028, .022), (0, .034)], 8, at=top); tops.append(top)
        u = 0.
        for i, (a, b) in enumerate(zip(tops, tops[1:])):
            bent = (ri, i) in ((0, 2), (0, 3), (2, 6)); n = 6 if bent else 3; s.m(TIN, '#62655c', .88, .12, wear=.5, kind='rust'); tp, bt = [], []
            out = V(0, 0, 1) if ri < 2 else V(-1, 0, 0)
            for k in range(n + 1):
                t = k / n; p = a + (b - a) * t + V(0, -.035 * math.sin(math.pi * t) - .03, 0)
                if bent: p = p + out * (-.16 if ri == 0 else .22) * math.sin(math.pi * t) ** 1.5 * (1 if ri == 0 else 1) + V(0, -(.30 if (ri, i) != (0, 3) else .14) * math.sin(math.pi * t) ** 2, 0)
                tp.append(p); lift = .05 + .03 * abs(math.sin(t * 7 + i)) + (.22 * math.sin(math.pi * t) ** 3 if (ri, i) == (2, 6) else 0); bt.append(V(a[0] + (b[0] - a[0]) * t, lift, a[2] + (b[2] - a[2]) * t))
            s.tube(tp, .019, 5, caps=False); panel(tp, bt, u); u += np.linalg.norm(b - a)
    # the gate: off its lower hinge, swung in, its free corner on the ground
    hinge = V(9.42, 0, 13.6); a = math.radians(248); d = V(math.cos(a), 0, math.sin(a)); w = 2.0
    p0, p1 = hinge + V(-.06, .22, -.04), hinge + d * w + V(0, .02, 0); q0, q1 = p0 + V(-.05, 1.02, .03), p1 + V(.10, 1.03, -.05)
    s.m(TIN, '#7d7f76', .75, .7, wear=.6, kind='rust')
    for a_, b_ in ((p0, p1), (q0, q1), (p0, q0), (p1, q1), (p0, q1)): s.tube([a_, b_], .021 if a_ is not p0 or b_ is not q1 else .012, 6)
    s.tube([hinge + V(0, 1.2, 0), q0], .010, 4)          # (held by a twist of wire at the top)
    panel([q0 + (q1 - q0) * k / 6 for k in range(7)], [p0 + (p1 - p0) * k / 6 for k in range(7)], 0)
    mesh.keep = False

def always(s):
    """what stays whatever is cleared away: letter box, pole, dish, rain barrel, what is on the porch"""
    s.m(WOOD, GREY, wear=.4); s.board((4.7, -.3, 13.9), (4.63, 1.07, 13.93), .10, .10, up=(0, 0, 1), seg=5); s.push((4.63, 1.09, 13.93), RZ(9) @ RY(-6)); s.m(TIN, '#7f8381', .7, .4, wear=.65, kind='rust'); n = 13; th = np.linspace(0, math.pi, n); pr = [(-.085, 0), (-.085, .12)] + [(-.085 * math.cos(t), .12 + .085 * math.sin(t)) for t in th[1:-1]] + [(.085, .12), (.085, 0)]; P = np.array([[(x, y, z) for z in (-.24, .24)] for x, y in pr]); s.grid(P, flip=False, two=True); m = len(pr)
    for z, k in ((-.24, -1), (.24, 1)): q = np.array([(x, y, z) for x, y in pr] + [(0, .08, z)]); f = np.array([(i, i + 1, m) for i in range(m - 1)]); s.raw(q, [(0, 0, k)] * (m + 1), q[:, :2], f if k < 0 else f[:, ::-1])
    s.board((-.085, .0, 0), (.085, .0, 0), .48, .006); s.m(CONC, '#8d3a30', .6); s.board((.092, .10, .10), (.092, .22, .13), .03, .004, up=(1, 0, 0)); s.art('mailbox', (-.0865, .10, 0), .20, .08, RY(-90)); s.art('mailbox', (.0865, .10, -.08), .20, .08, RY(90)); s.pop()
    # the pole at the lane, its cross arm and stay
    px, pz = POLE; s.m(WOOD, '#6f6454', 1.15, wear=.5); s.tube([(px, -.3, pz), (px + .02, 2.4, pz), (px + .05, 4.9, pz - .02), (px + .09, 7.45, pz - .03)], [.135, .125, .112, .095], 11); s.board((px - .55, 7.08, pz + .09), (px + .72, 7.04, pz + .09), .085, .11, up=(0, 0, 1))
    s.m(CONC, '#5d6b66', .2); [s.lathe([(0, 0), (.022, 0), (.026, .05), (.014, .085), (0, .09)], 8, at=(px + q, 7.12, pz + .09)) for q in (-.48, -.2, .42, .65)]
    s.m(TIN, '#6c6e68', .8, .7); s.tube([(px + .03, 6.4, pz), (px - 1.6, -.05, pz + .2)], .007, 4); s.m(TIN, '#8a847a', .8, .5, wear=.6, kind='rust'); s.board((px + .13, 2.55, pz - .13), (px + .13, 2.75, pz - .13), .09, .004, up=(.7, 0, -.7))
    # a satellite dish that nobody pays for
    s.push((2.95, 6.02, 4.75), RY(145) @ RX(-38)); s.m(TIN, '#aaa79c', .7, .1, wear=.45, kind='rust'); P = np.array([[(.38 * r * math.cos(t), .38 * r * math.sin(t), .11 * r * r) for t in np.linspace(0, 2 * np.pi, 22)] for r in np.linspace(.02, 1, 7)]); s.grid(P, two=True); s.m(TIN, '#77736a', .7, .5); s.tube([(0, -.36, .1), (0, -.12, .42)], .010, 6); s.board((0, -.13, .38), (0, -.09, .47), .05, .05, up=(0, 1, 0)); s.pop(); s.m(TIN, '#77736a', .7, .5, wear=.5, kind='rust'); s.tube([(2.95, 6.02, 4.73), (2.97, 5.75, 4.66), (2.97, 5.58, 4.55)], .02, 8)
    # the rain barrel under the gutter's spout
    s.m(CONC, '#55666e', .55); s.lathe([(0, .02), (.27, .02), (.30, .08), (.33, .46), (.30, .84), (.27, .92), (.285, .94), (.27, .955), (0, .955)], 20, at=(4.05, 0, 4.76)); s.m(TIN, '#4f4a42', .8, .6, wear=.7, kind='rust'); [s.lathe([(rr, y - .016), (rr + .012, y), (rr, y + .016)], 20, at=(4.05, 0, 4.76)) for rr, y in ((.31, .2), (.318, .7))]
    s.m(CLOTH, '#56585a', kind='screen'); s.lathe([(.2, .958), (0, .962)], 16, at=(4.05, 0, 4.76)); s.m(WOOD, '#6f6657'); [s.board((4.05 - .34, .02, 4.76 + q), (4.05 + .34, .02, 4.76 + q), .12, .08) for q in (-.17, .17)]
    s.m(TIN, '#8d7a4c', .5, .8); s.tube([(4.36, .16, 4.76), (4.44, .16, 4.76), (4.45, .11, 4.76)], .016, 7)
    # house number, lifebuoy
    s.art('mailbox', (2.72, FL + 1.72, Z0 - .05), .30, .12, RY(180)); s.model('lifebuoy', (-3.03, FL + 1.35, Z0 - .13), math.pi, .95, 450)
    porch_things(s)

def porch_things(s):
    r = np.random.default_rng(99)
    s.model('painted_wooden_bench', (-1.95, FL - .02, -4.72), math.pi, (1.05, .9, .95), 900, tint=(.82, .86, .84)); can(s, (-1.5, FL + .37, -4.75))
    s.model('painted_wooden_chair_02', (-2.62, FL, -5.95), 2.4, 1.0, 520, tint=(.95, .72, .66))          # (the other chair does not match)
    s.model('wooden_crate_01', (-1.95, FL, -6.0), .35, .78, 390); s.m(WOOD, '#8a7a5e', wear=.4); s.board((-2.2, FL + .335, -6.0), (-1.7, FL + .325, -6.02), .40, .022)
    s.m(CONC, '#c9c2ac', .25); s.lathe([(0, 0), (.035, 0), (.042, .085), (.038, .088), (.03, .012), (0, .012)], 12, at=(-1.86, FL + .347, -5.94)); s.art('mag', (-2.02, FL + .349, -6.04), .2, .27, RY(25) @ RX(-90))
    s.model('rubber_boots', (.62, FL, -4.55), 2.8, .95, 455, only='boots_dirty_l|boots_dirt_r'); rodfish(s, (2.25, FL + .02, -4.6), (2.45, FL + 2.1, -4.40), '#2d4a55'); rodfish(s, (2.45, FL + .02, -4.62), (2.58, FL + 2.0, -4.40), '#6d2f24')
    s.model('plastic_crate_02', (2.75, FL, -4.65), .1, 1, 390); rope(s, [(2.6, FL + .26, -4.7), (2.75, FL + .29, -4.55), (2.9, FL + .27, -4.7), (2.75, FL + .30, -4.8), (2.62, FL + .29, -4.66)], .011, '#a99f80', 24)
    # flowers, once, in a paint tin
    s.push((.3, FL, -4.6)); s.m(TIN, '#a8a598', .6, .5, wear=.55, kind='rust'); s.lathe([(0, .004), (.12, .004), (.122, .25), (.128, .26), (.118, .262), (.115, .02), (0, .02)], 16); s.m(CONC, '#6f8f9a', .6); s.lathe([(.1225, .07), (.1235, .18)], 16); s.m(WOOD, '#33291d', 1.2); s.lathe([(0, .235), (.116, .24)], 12)
    for k in range(26):
        a = r.uniform(0, 6.3); h = r.uniform(.28, .52); d_ = r.random() * .13; tip = V(d_ * math.cos(a), h, d_ * math.sin(a)); s.m(WOOD, '#5b6238', 1.1); s.tube([(tip[0] * .25, .23, tip[2] * .25), tip * V(.8, .92, .8), tip], .0035, 3, caps=False); leaf(s, tip, a, r.normal(0, .5, 2), r.uniform(.03, .055), ['#5c6b3a', '#6e7a44', '#4f5c34'][r.integers(3)])
    for k in range(5): a = k * 1.4; s.m(CLOTH, '#a85a5e', .9); s.cushion((.09 * math.cos(a), .47 + .04 * math.sin(k * 2.3), .09 * math.sin(a)), (.035, .02, .035), k=2, n=4)
    s.pop()
    # a towel over the rail, one corner nearly on the floor
    g = lambda u, v: V(-1.62 + u * .62 + .012 * math.sin(v * 9 + u * 3), FL + (.975 - (v - .42) * 1.15 - .05 * (v - .42) * u if v > .42 else .975 - (.42 - v) * .75), -6.65 + (-.055 if v < .40 else .055 if v > .46 else (v - .43) * 1.8) + .012 * math.sin(u * 11 + v * 4))
    cloth(s, g, 8, 16, '#9a6a5c', kind='cloth')
    # a wind chime of shells on the porch roof's beam
    c = V(2.62, porchy(-6.65) - .24, -6.65); s.m(WOOD, '#8d7d62', wear=.6); s.lathe([(0, 0), (.085, 0), (.085, .016), (0, .016)], 12, at=c)
    rope(s, [c + V(0, .016, 0), c + V(0, .10, 0)], .002, '#8d8064', 3)
    for k in range(7):
        a = k / 7 * 6.28; p = c + V(.068 * math.cos(a), 0, .068 * math.sin(a)); n = 3 + k % 3; drop = .075
        rope(s, [p, p - V(0, drop * n, 0)], .0012, '#9d9584', 3)
        for i in range(1, n + 1):
            s.m(CONC, ['#cfc4ae', '#b99a86', '#a89f8e'][(i + k) % 3], .4); q = p - V(0, drop * i - r.uniform(0, .02), 0); s.push(q, RY(r.uniform(0, 360)) @ RZ(r.normal(0, 25))); s.lathe([(0, -.028), (.020, -.016), (.014, .004), (.004, .016), (0, .017)], 7, squash=(1, .45)); s.pop()

def laundry(s):
    A, B = V(-3.15, 2.18, -6.6), V(-7.3, 2.10, -8.6); f = lambda t: A + (B - A) * t - V(0, .22 * 4 * t * (1 - t), 0); d = unit(B - A); n = unit(np.cross(d, V(0, 1, 0)))
    for i, (t, w, h, c, k) in enumerate(((.18, .46, .66, '#bfbbae', 1), (.33, .44, .64, '#566f80', 1), (.52, .92, 1.20, '#a89064', 0), (.72, .40, .95, '#414c5e', 2), (.86, .44, .62, '#8f5040', 1))):
        P0 = f(t); g = lambda u, v, P0=P0, w=w, h=h, i=i: P0 + d * ((u - .5) * w * (1 if k != 2 else (1 - .1 * v))) - V(0, 1, 0) * (v * h - .005 + .03 * math.sin(u * math.pi)) + n * (.02 * math.sin(u * 8 + i) * v + .012 * math.sin(u * 19 + i * 2) * v)
        cloth(s, g, 10, 10, c)
        if k == 1:
            for sg in (-1, 1): cloth(s, lambda u, v, sg=sg: P0 + d * sg * (w * (.45 + .22 * u)) - V(0, 1, 0) * (.02 + .2 * v + .12 * u) + n * .015 * math.sin(v * 6 + i), 3, 5, c)
        s.m(WOOD, '#a98c62'); [s.board(P0 + d * q * w * .42 - V(0, .03, 0), P0 + d * q * w * .42 + V(0, .035, 0), .010, .012, up=n) for q in (-1, 1)]
def wash_line(s):
    A, B = V(-3.15, 2.18, -6.6), V(-7.3, 2.10, -8.6); s.m(WOOD, GREY); s.board((-7.3, -.2, -8.6), (-7.38, 2.25, -8.64), .09, .09, up=(0, 0, 1), seg=6); f = lambda t: A + (B - A) * t - V(0, .22 * 4 * t * (1 - t), 0); rope(s, [f(t) for t in np.linspace(0, 1, 14)], .003, '#bfbbae', 26)

# ------------------------------------------------------------------ the dock
def dock(s, new=False):
    D = L['dock']; x0, z0, z1, w, y = D['x'], D['z0'], D['z1'], D['w'], D['y']; r = np.random.default_rng(21); wob = lambda z: V(.06 * math.sin(z * .31), .035 * math.sin(z * .43 + 1) + .02 * math.sin(z * 1.1), 0); tilt = lambda z: .030 * math.sin(z * .37)
    k = int((z0 - z1) / .155)
    for i in range(k):
        z = z0 - (i + .5) * .155; c = V(x0, y - .018, z) + wob(z); a = tilt(z)
        if i in (19, 47, 91, 118): continue
        fresh = i in (30, 31, 74); s.m(WOOD, '#a88f68' if fresh else ['#938c7e', '#807a6c', '#9d9688', '#868478', '#777062'][r.integers(5)], wear=.6); h = w / 2 + r.uniform(-.04, .06); o = r.normal(0, .006); yaw = r.normal(0, .010) + (.07 if i in (20, 92) else 0); sink = -.02 if i in (48, 90) else 0; off = r.normal(0, .012)
        s.board(c + V(-h + off, -a * h + o, r.normal(0, .006) - yaw * h), c + V(h + off, a * h + o + sink, r.normal(0, .006) + yaw * h), r.uniform(.130, .148), .034, up=(0, 1, 0), seg=1, ch=.006)
        for q in (-.55, .55): nail(s, c + V(q, .018 + a * q, r.normal(0, .02)), (0, 1, 0), .008, '#4a3426')
    for x in (-.55, .55): s.m(WOOD, '#645d50'); Z = np.linspace(z0 + .2, z1, 16); [s.board(V(x0 + x, y - .125, a) + wob(a), V(x0 + x, y - .125, b) + wob(b), .07, .18, seg=2) for a, b in zip(Z, Z[1:])]
    posts = []
    for i, z in enumerate(np.linspace(z0 - 1.2, z1 + .15, 8)):
        for sg in (-1, 1):
            h = y + [.75, .42, .95, .36, 1.05, .58, .8, 1.15][i] + (.16 if sg > 0 else -.02) + r.normal(0, .05); lean = V(r.normal(0, .05), 0, r.normal(0, .06)); b = V(x0 + sg * (w / 2 + .10), -3.4, z) + wob(z); t = V(b[0], h, b[2]) + lean; s.m(WOOD, ['#6f685a', '#776e60', '#655d51'][r.integers(3)], wear=.5); rr = r.uniform(.098, .122); s.tube([b, (b + t) / 2, V(*(b + (t - b) * .75)), t], [rr * 1.1, rr * 1.04, rr, rr * .9], 10); posts.append(t)
            s.m(WOOD, '#3b342a', 1.1); s.tube([V(b[0], -1.35, b[2]), V(b[0], -.92, b[2])], rr * 1.13, 8, caps=False)          # (weed and barnacles where the tide stands)
            s.m(WOOD, '#8a8376'); s.lathe([(rr * .9, -.002), (rr * .7, .016), (0, .02)], 8, at=t)
    # tyres hung as fenders, a cleat, lines
    for i, (sg, z, dz) in enumerate(((1, z1 + 4.4, 0), (1, z1 + 1.7, 3), (-1, z1 + 8.6, -4))):
        c = V(x0 + sg * (w / 2 + .23), y - .26 - .03 * i, z) + wob(z); s.model('old_tyre', c, 0, .9, 500, R=RY(90) @ RZ(dz * 4)); rope(s, [c + V(0, .26, 0), V(x0 + sg * w / 2 * .9, y + .02, z) + wob(z)], .009, '#8d8064', 4)
    s.m(TIN, '#6d6055', .7, .7, wear=.7, kind='rust'); cz = z1 + 3.2; cl = V(x0 + w / 2 - .12, y + .002, cz) + wob(cz); s.board(cl + V(0, .02, -.04), cl + V(0, .02, .04), .05, .045); s.tube([cl + V(0, .055, -.13), cl + V(0, .068, -.05), cl + V(0, .068, .05), cl + V(0, .055, .13)], .016, 7)
    rope(s, [cl + V(0, .06, 0), cl + V(.1, .05, -.1), cl + V(.3, -.35, -.55), (x0 + 1.2, y - .45, z1 + 1.9)], .009, '#a99f80'); rope(s, [posts[9] + V(0, -.15, 0), posts[9] + V(.4, -.6, .2), (x0 + 1.3, y - .55, z1 + 6.3)], .009, '#a99f80')
    s.m(CLOTH, '#a99f80'); s.tube([cl + V(-.3 + (.14 - .006 * k_) * math.cos(a), .012 + .012 * k_, .42 + (.14 - .006 * k_) * math.sin(a)) for k_ in range(4) for a in np.linspace(0, 6.28, 12, endpoint=False)], .009, 4)
    # the cleaning table: a board on two legs, scales, the knife
    tz = z1 + 6.0; tc = V(x0 - w / 2 + .16, y, tz) + wob(tz)
    s.m(WOOD, '#776f60', wear=.6); [s.board(tc + V(-.02, 0, q), tc + V(-.02, .86, q), .08, .08, up=(0, 0, 1)) for q in (-.36, .36)]; s.board(tc + V(-.02, .34, -.36), tc + V(-.02, .34, .36), .05, .05)
    s.m(PLY, '#a19b88', .7); s.board(tc + V(0, .885, -.48), tc + V(0, .885, .48), .42, .035, seg=4); s.m(WOOD, '#7d7363'); [s.board(tc + V(q, .915, -.48), tc + V(q, .915, .48), .03, .025) for q in (-.2, .2)]
    s.m(CONC, '#6a4a42', .35); s.cushion(tc + V(.02, .906, .1), (.16, .008, .24), k=2, n=6); s.m(TIN, '#a9aaa4', .3, .9); s.board(tc + V(-.08, .910, -.22), tc + V(.03, .910, -.03), .028, .003); s.m(WOOD, '#4a3b28'); s.board(tc + V(-.14, .915, -.32), tc + V(-.08, .915, -.22), .026, .018)
    r2 = np.random.default_rng(23); s.m(TIN, '#b9c0c0', .25, .8)
    for _ in range(60): q = tc + V(r2.uniform(-.17, .17), .9045, r2.uniform(-.42, .42)); a = r2.uniform(0, 6.3); v = np.array([q + V(math.cos(a), 0, math.sin(a)) * .008, q + V(math.cos(a + 2.2), 0, math.sin(a + 2.2)) * .007, q + V(math.cos(a + 4.1), 0, math.sin(a + 4.1)) * .007]); s.raw(v, [(0, 1, 0)] * 3, v[:, [0, 2]], [(0, 2, 1)]); face_to(s, (0, 1, 0))
    s.model('plastic_monobloc_chair_01', (x0 - .15, y + .01, z1 + 1.15), 2.8, .95, 900, tint=(.86, .85, .78)); crate(s, (x0 + .42, y, z1 + 2.0), 80, '#bfbdb0', '#3f6478', (.5, .32, .32)); rodfish(s, (x0 + .62, y + .05, z1 + .9), (x0 + .95, y + 1.9, z1 - .5)); pail(s, (x0 - .5, y + .01, z1 + 2.6), '#c3bfae'); trap(s, (x0 - .42, y, z1 + 5.2), 8); can(s, (x0 + .12, y, z1 + 1.0))
    return [p.tolist() for p in posts]
def skiff(s):
    """the small boat at the dock, floating: its middle at the origin of its own piece"""
    hull(s, 3.9, 1.5, .52, '#5f7f78', '#858e86', .45); s.m(WOOD, '#8b816a', wear=.5); [s.board((-.66, .40, z), (.66, .40, z), .26, .03, seg=4) for z in (-1.0, .25)]; outboard(s, (0, .30, -2.03), 180, 0, '#7f827d'); s.model('metal_jerrycan', (.35, .05, -1.5), .2, .9, 500); s.m(WOOD, '#8f7a56'); s.board((-.42, .10, -.9), (-.36, .13, 1.0), .05, .03); s.board((-.36, .13, 1.0), (-.34, .14, 1.55), .13, .012); rope(s, [(.2, .10, 1.2), (.3, .12, 1.0), (.15, .11, .9), (.02, .12, 1.1), (.2, .13, 1.25), (.33, .14, 1.05)], .010, '#a99f80', 24); buoy(s, (-.2, .06, .7), '#b4642c', RX(80))
def pelican(s, at, yaw):
    """a brown pelican asleep on its post"""
    s.push(at, RY(yaw)); B = '#6f675c'; s.m(WOOD, B, 1.0); s.cushion((0, .24, -.01), (.21, .27, .40), R=RX(-42), k=2.2, n=7); s.m(WOOD, '#4d463e', 1.)
    for q in (-1, 1):          # folded wings: three rows of long feathers, one over the other, their tips crossing over the tail
        for a in range(2):
            for f in range(4): t = f / 3; r0 = V(q * (.085 + .018 * math.sin(t * 3)), .37 - .17 * t - .05 * a, .10 - .13 * t - .055 * a); s.board(r0, r0 + V(-q * (.012 + .02 * a), -.085 - .02 * a, -.13 - .03 * a), .034, .004, up=(q, .25, 0), ch=.001, ends=False)
    s.board((0, .13, -.20), (0, .06, -.34), .12, .015, up=(0, 1, .5)); s.m(CLOTH, '#b9ae98', 1.); s.tube([(0, .34, .10), (0, .43, .17), (0, .53, .165), (0, .60, .12), (0, .645, .13)], [.055, .042, .034, .034, .036], 10); s.m(CLOTH, '#cfc6ac', 1.); s.cushion((0, .665, .155), (.075, .075, .12), k=2.2, n=6); s.m(CONC, '#8f7a5c', .8); s.tube([(0, .655, .20), (0, .60, .235), (0, .50, .245), (0, .40, .235), (0, .355, .225)], [.024, .026, .024, .016, .006], 9); s.m(CONC, '#5d5145', .9); s.cushion((0, .52, .215), (.030, .22, .05), k=2.2, n=6); s.m(CONC, '#1a1714', .3); [s.cushion((q * .034, .675, .185), (.012, .012, .012), n=4) for q in (-1, 1)]; s.m(CONC, '#4a443c'); [s.board((q * .05, .0, .02), (q * .05, .12, .0), .02, .02, up=(0, 0, 1)) for q in (-1, 1)]; [s.board((q * .05, .008, .10), (q * .05, .008, -.02), .06, .012) for q in (-1, 1)]; s.pop()

# ------------------------------------------------------------------ from far
def far(s):
    """some hundred corners that stand for all of it from two hundred metres on: the same colours, roof and legs"""
    y0, h = FL - .34, YW - FL + .34
    # weathered walls: corners of a coarse grid take paint or silvered wood by chance, darker below the eaves and along the foot
    s.m(SIDING, '#b9a096', kind='plain'); base = s.tint * 1.; grey = lin('#8b8479') / MEAN[SIDING]; rr = np.random.default_rng(61)
    for a, u in (((-X1, y0, Z1), (2 * X1, 0, 0)), ((X1, y0, Z1), (0, 0, Z0 - Z1)), ((X1, y0, Z0), (-2 * X1, 0, 0)), ((-X1, y0, Z0), (0, 0, Z1 - Z0))):
        nu, nv = 11, 6; a, u = V(*a), V(*u); I, J = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); P = (a + I[..., None] * u + J[..., None] * V(0, h, 0)).reshape(-1, 3); n = unit(np.cross(u, V(0, 1, 0)))
        k = np.clip(rr.normal(.18, .22, len(P)) + .45 * (J.ravel() == 0) + .12 * (J.ravel() == 1), 0, .9); C = (base * (1 - k[:, None]) + grey * k[:, None]) * (rr.uniform(.9, 1.08, len(P)) * (1 - .22 * (J.ravel() == 1)))[:, None]
        i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'); q = (i * (nv + 1) + j).ravel(); F = np.r_[np.stack([q, q + nv + 1, q + 1], 1), np.stack([q + 1, q + nv + 1, q + nv + 2], 1)]; s.raw(P, np.repeat([n], len(P), 0), np.stack([I.ravel() * np.linalg.norm(u), J.ravel() * h], 1), F, col=C)
    s.m(SIDING, '#b9a096', kind='plain')
    for z, k in ((Z1, 1), (Z0, -1)): s.raw([(-X1, YW, z), (X1, YW, z), (0, 7.0, z)], [(0, 0, k)] * 3, [(0, 0), (6, 0), (3, 1.6)], [(0, 1, 2) if k > 0 else (0, 2, 1)])
    s.m(WOOD, TRIM, wear=.6)          # corner boards, the water table, the barge boards
    for x in (-X1, X1):
        for z in (Z0, Z1): s.board((x, y0, z), (x, YW, z), .13, .13, up=(0, 0, 1))
    for z, k in ((Z1, .05), (Z0, -.05)):
        s.board((-X1, y0 + .03, z + k), (X1, y0 + .03, z + k), .1, .06, up=(0, 0, 1))
        for sg in (-1, 1): s.board((0, roofy(0) - .02, z + k * 9), (sg * EAVE, roofy(EAVE) - .02, z + k * 9), .05, .15)
    for sg in (-1, 1):
        for a, b, wear, col in ((GZ0, -2.2, .4, '#8d8e87'), (-2.2, -1.0, .85, '#8a8176'), (-1.0, 2.4, .36, '#8d8e87'), (2.4, 3.1, .85, '#847a70'), (3.1, GZ1, .3, '#95958d')):
            s.m(TIN, col, .95, .55, wear=wear, kind='rust'); q = [(0, roofy(0) + .03, a), (sg * EAVE, roofy(EAVE) + .03, a), (sg * EAVE, roofy(EAVE) + .03, b), (0, roofy(0) + .03, b)]; n = unit(V(sg * .5, 1, 0)); s.raw(q, [n] * 4, [(0, 0), (0, 3.5), (b - a, 3.5), (b - a, 0)], [(0, 1, 2), (0, 2, 3)]); face_to(s, n)
    s.m(TIN, '#8d8e87', .95, .55, wear=.45, kind='rust'); q = [(POR[0], porchy(POR[3]), POR[3]), (POR[1], porchy(POR[3]), POR[3]), (POR[1], porchy(POR[2]), POR[2]), (POR[0], porchy(POR[2]), POR[2])]; s.raw(q, [(0, 1, 0)] * 4, [(0, 0), (8, 0), (8, 2.8), (0, 2.8)], [(0, 1, 2), (0, 2, 3)]); face_to(s, (0, 1, 0))
    s.m(CLOTH, '#7e97a6', kind='tarp', wear=.5); q = [(.3, roofy(.3) + .09, -1.55), (3.05, roofy(3.05) + .09, -1.55), (3.05, roofy(3.05) + .09, 2.15), (.3, roofy(.3) + .09, 2.15)]; s.raw(q, [unit(V(.5, 1, 0))] * 4, [(0, 0), (3, 0), (3, 3.7), (0, 3.7)], [(0, 1, 2), (0, 2, 3)]); face_to(s, (0, 1, 0))
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w); sd = al @ np.cross(V(0, 1, 0), n)
        for o in on(w): l, r = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2; s.m(PLY, '#8f7c62' if o['sort'] == 'plywood' else '#4e7f7c' if o['sort'] == 'door' else '#20262a', .5); s.rect(pt(l if sd > 0 else r, FL + o['y0'], .04), al * (r - l) * sd, V(0, o['y1'] - o['y0'], 0))
    s.m(WOOD, '#8d8474'); s.board((.64, FL - .1, -6.75), (.64, FL - .1, -4.32), 7.7, .2); s.board((3.89, FL - .1, -5.4), (3.89, 0, -1.7), 1.0, .2); s.m(WOOD, TRIM); s.board((-3.1, FL + .9, -6.65), (4.4, FL + .9, -6.65), .09, .05)
    for x in (-3.13, -.05, 3.12, 4.46): s.board((x, FL, -6.65), (x, porchy(-6.65) - .2, -6.65), .1, .1, up=(0, 0, 1))
    s.m(WOOD, '#6f675a'); [s.board((x, -.3, z), (x, FL - .3, z), .28, .28, up=(0, 0, 1)) for x in L['stilts']['x'] for z in L['stilts']['z']]; s.board((-3.0, FL - .43, -6.75), (-3.0, FL - .43, 4.3), .1, .29); s.board((3.0, FL - .43, -6.75), (3.0, FL - .43, 4.3), .1, .29)
    s.m(WOOD, '#837b6d'); D = L['dock']; s.board((D['x'], D['y'] - .06, D['z0']), (D['x'], D['y'] - .06, D['z1']), D['w'], .12, seg=6); [s.board((D['x'] + q * .85, -2, z), (D['x'] + q * .85, D['y'] + .8, z), .2, .2, up=(0, 0, 1)) for q in (-1, 1) for z in np.linspace(D['z0'] - 1.2, D['z1'] + .15, 8)]; s.m(CLOTH, '#647060'); s.board((-5.75, 1.1, -.8), (-5.75, 1.1, 3.2), 1.7, .55)
