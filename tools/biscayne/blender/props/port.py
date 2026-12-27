"""The port on Dodge Island, seen from the MacArthur Causeway a few hundred metres away and from half the city: cruise ships at their berths, quay cranes.
 heavy.sh blender blender -b --python port.py -- [name ...]     then pack.py geo.   Places come with the map (things.binz cruise_ship, crane); no real line's livery: white with a teal and coral funnel"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from hard import *
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
WHITE, NAVY, TEAL, CORAL = '#eef0ef', '#16283c', '#0f6f78', '#e4664a'
def half(z, y):
    """half the breadth of the hull at z (-150 stern .. 150 bow) and height y over the water"""
    t = (z + 150) / 300; bow = np.clip((z - 62) / (84 + .85 * np.clip(y, -2, 16)), 0, 1); st = np.clip((-128 - z) / 24, 0, 1); return 19 * (1 - bow ** 2.1) * (1 - .16 * st ** 2) * (1 - .10 * np.clip(2 - y, 0, 4) / 4 * (t > .1))
def quad(m, a, b, c, d, uv=((0, 0), (1, 0), (1, 1), (0, 1))): P = np.array([a, b, c, d], float); n = unit(np.cross(P[1] - P[0], P[3] - P[0])); m.raw(P, np.repeat(n[None], 4, 0), np.array(uv, float), [(0, 1, 2), (0, 2, 3)])
def windows(m, x, y0, y1, zs, w, side, lit, rng, y_in=.0):
    """a row of panes on a side wall; `lit` = the share that shines at night"""
    for z in zs:
        if rng.random() < lit: glow(m, 'cabin', '#1b2024')
        else: m.mat('#1b242b', PLASTIC, 0, .12, 0, 0)
        a, b = (z - w / 2, z + w / 2) if side < 0 else (z + w / 2, z - w / 2); X = x(z) if callable(x) else x; quad(m, (side * X, y0, a), (side * X, y0, b), (side * X, y1, b), (side * X, y1, a))
def ship(m):
    rng = np.random.default_rng(5); L = m.lod; paint = lambda c, r=.4: m.mat(c, PLASTIC, 0, r, 0, 0)
    # hull
    Z = np.r_[np.linspace(-150, 62, [12, 8, 5][L]), np.linspace(70, 163, [16, 9, 5][L])]; Y = [-2, .6, .61, 1.6, 1.61, 9, 15.5]; col = [CORAL, CORAL, NAVY, NAVY, WHITE, WHITE, WHITE]
    for s in (-1, 1):
        P = np.array([[(s * max(0., half(min(z, 146 + .85 * max(y, 0)), y)) , y, min(z, 146 + .85 * max(y, 0))) for y in Y] for z in Z]); paint('#ffffff', .32); m.grid(P, P[..., [2, 1]] * .1, flip=s < 0, col=np.array([[hexc(c) for c in col] for _ in Z]))
    paint(WHITE); quad(m, (17.0, -2, -150), (-17.0, -2, -150), (-16, 15.5, -150), (16, 15.5, -150)); paint('#8b9aa0', .7); m.grid(np.array([[(s * half(min(z, 158), 15.5), 15.45, min(z, 158)) for s in (1, -1)] for z in Z]), flip=True)
    if L < 2:
        for y in (5.2, 8.2, 11.2): [windows(m, lambda z: half(z, y) + .06, y, y + (1.1 if y < 11 else 1.7), np.arange(-138, 92 if y < 11 else 74, 5.6 if L else 3.4), 1.0 if y < 11 else 2.3, s, .3, rng) for s in (-1, 1)]
    # lifeboats over the promenade
    for s in (-1, 1):
        paint('#2a3136', .5); quad(m, *[(s * 17.1, y, z) for y, z in ((15.6, -s * 118), (15.6, s * 84), (20.6, s * 84), (20.6, -s * 118))][:4])
        for z in np.arange(-108, 80, 17.2):
            if L == 2: paint('#ee7a32'); m.box((s * 18.6, 18.4, z), (2.6, 2.6, 10.5), 0); continue
            paint('#f0f1ef'); m.box((s * 18.7, 17.5, z), (3.4, 1.9, 11.2), .5); paint('#ee7a32'); m.box((s * 18.7, 19.0, z), (3.1, 1.5, 9.6), .55); paint('#dfe3e3'); [m.box((s * 18.4, 20.4, z + q), (3.6, .35, .4), 0) for q in (-4, 4)]
    # decks of cabins, each a little shorter than the one below, terraces fore and aft
    D = 2.95; N = 10; y0 = 20.8
    for k in range(N + 1):
        a, b = -143 + max(0, k - 2) * 2.4, 92 - k * 2.6; y = y0 + k * D; paint(WHITE); m.box((0, y, (a + b) / 2), (38.6, .42, b - a + 3), 0)
        if k == N: break
        paint('#dfe3e2', .5); m.box((0, y + D / 2, (a + b) / 2), (34.4, D, b - a - 2), 0); zs = np.arange(a + 3, b - 3, 2.9); step = [1, 1, 2][L]
        for s in (-1, 1):
            windows(m, 17.24, y + .35, y + 2.5, zs[::step], 2.35 * step ** .7, s, .42, rng)
            m.mat('#9fb6bb', PLASTIC, 0, .1, 0, 0); quad(m, *[(s * 19.25, yy, z) for yy, z in ((y + .2, a if s < 0 else b), (y + .2, b if s < 0 else a), (y + 1.28, b if s < 0 else a), (y + 1.28, a if s < 0 else b))])
            if L == 0: paint('#e4e8e7'); [quad(m, (s * 17.2, y + .2, z), (s * 19.2, y + .2, z), (s * 19.2, y + 2.7, z), (s * 17.2, y + 2.7, z)) for z in zs + 1.45]
        # the front and the stern of each deck
        m.mat('#1b242b', PLASTIC, 0, .12, 0, 0); quad(m, (15, y + .7, b - .9), (-15, y + .7, b - .9), (-15, y + 2.3, b - .9), (15, y + 2.3, b - .9)); quad(m, (-15, y + .5, a + .9), (15, y + .5, a + .9), (15, y + 2.4, a + .9), (-15, y + 2.4, a + .9))
    # bridge with its wings
    yb = y0 + 6 * D; zb = 92 - 6 * 2.6 + 2.2; paint(WHITE); m.box((0, yb + 1.5, zb), (43.5, 3.4, 5), .3); m.mat('#12181d', PLASTIC, 0, .1, 0, 0); m.box((0, yb + 1.9, zb + .25), (43.2, 1.3, 5.1), 0)
    # sun decks: glass screens, pools, slides, domes, mast, funnel
    yt = y0 + N * D; paint('#a98c62', .7); m.box((0, yt + .3, -30), (35, .3, 160), 0); m.mat('#8fb1ba', PLASTIC, 0, .1, 0, 0); [m.box((s * 18.9, yt + 1.4, -30), (.15, 2.2, 176), 0) for s in (-1, 1)]
    for z in (12, -28): paint('#33a7bd', .08); m.box((0, yt + .55, z), (11, .3, 19), 0)
    paint(WHITE); m.box((0, yt + 3.2, 47), (30, 6, 24), .4); m.mat('#1b242b', PLASTIC, 0, .12, 0, 0); m.box((0, yt + 3.6, 47), (30.2, 2, 24.2), 0); paint(WHITE); m.box((0, yt + 2.8, -62), (28, 5.2, 34), .4); m.box((0, yt + 3.1, -112), (26, 5, 16), .4)
    for x, z in ((-8, 44), (8, 44), (0, 52)): paint('#f6f7f6'); m.lathe([(2.6 * math.cos(q), 2.6 * math.sin(q) + 1.2) for q in np.linspace(-.4, math.pi / 2, 6)], 12, at=(x, yt + 6.2, z))
    paint(WHITE); m.lathe([(1.1, 0), (.7, 8), (.35, 14), (0, 14.2)], 8, at=(0, yt + 6, 38)); [m.box((0, yt + 6 + h, 38), (w, .4, .5), 0) for h, w in ((7, 9), (10, 5))]; glow(m, 'navred', '#7a1010'); m.lathe([(.0, 0), (.3, .1), (.3, .5), (0, .6)], 6, at=(0, yt + 20.2, 38))
    F = lambda y, g: [(sx * (6.2 + g), y, -70 - y * .34 + yt * .34 + sz * (9.5 + g)) for sx, sz in ((-.45, 1), (.45, 1), (1, .55), (1, -.7), (.5, -1), (-.5, -1), (-1, -.7), (-1, .55), (-.45, 1))]; ys = [yt + 5, yt + 10, yt + 10.1, yt + 12.4, yt + 12.5, yt + 19, yt + 19.1, yt + 20.5]; c = [TEAL, TEAL, CORAL, CORAL, TEAL, TEAL, '#20262a', '#20262a']; G = np.array([F(y, 0) for y in ys]); m.mat('#ffffff', PLASTIC, 0, .35, 0, 0); m.grid(G, G[..., [2, 1]] * .1, col=np.array([[hexc(q)] * 9 for q in c]), flip=True); m.mat('#15181a', PLASTIC, 0, .8, 0, 0); m.raw(G[-1][:-1], np.repeat([[0, 1., 0]], 8, 0), G[-1][:-1][:, [0, 2]], [(0, i, i + 1) for i in range(1, 7)])
    if L < 2:
        for q, (cc, r0) in enumerate((('#f0a51f', 6.5), ('#1f9fc4', 4.6))): paint(cc, .3); t = np.linspace(0, 1, 40 if L == 0 else 20); an = t * 6.283 * 2.6 + q * 2; m.tube(np.stack([(q * 2 - 1) * 6 + np.cos(an) * r0, yt + 14 - 12 * t, -98 + np.sin(an) * r0 + t * 6], 1), .75, 7, False)
        paint(WHITE); [m.rod((x, yt, z), (x, yt + 13, z), .25, 6) for x in (-6, 6) for z in (-102, -92)]
        for y in np.arange(17.5, 20, 1.2): paint('#cfd5d5'); m.tube([(half(z, 15.5) * .97, y - .8, z) for z in np.linspace(96, 157, 12)] + [(-half(z, 15.5) * .97, y - .8, z) for z in np.linspace(157, 96, 12)], .06, 3, False)
    glow(m, 'bulb', '#e8c98a'); [m.box((s * 19.3, 21.6 + 0 * s, z), (.12, .16, .5), 0) for s in (-1, 1) for z in np.arange(-130, 84, 8 if L < 2 else 16)]
def crane(m):
    """a ship-to-shore gantry crane at rest, 40 m under the beam; +z = the water"""
    L = m.lod; C = '#2c5c8f'; paint = lambda c=C, r=.45: m.mat(c, PAINT if 'PAINT' in globals() else PLASTIC, 0, r, 0, 0); b = lambda c, s: m.box(c, s, 0); beam = lambda a, e, w: m.tube([a, e], w * .7, 4, False)
    paint()
    for x in (-11, 11):
        for z in (0, -30): b((x, 20, z), (1.7, 40, 1.9)); paint('#2a2d30'); b((x, .9, z), (2.6, 1.8, 9)); paint()
        b((x, 13, -15), (1.5, 1.9, 30)); b((x, 40.5, -15), (1.4, 2, 34)); beam((x, 13, -1), (x, 40, -29), .9)
    for z in (0, -30): b((0, 13, z), (22, 2.1, 1.7)); b((0, 40.5, z), (24, 2.4, 1.8))
    for x in (-3.4, 3.4): b((x, 43.5, 8), (1.2, 2.8, 108)); L < 2 and [b((0, 44.3, z), (7.6, .6, .6)) for z in np.arange(-44, 62, 9)] if x > 0 else None
    for x in (-9, 9): beam((x, 41, 0), (x * .25, 66, -4), 1.2); beam((x, 41, -30), (x * .25, 66, -4), 1.0)
    b((0, 66, -4), (6, 1.6, 2)); [beam((x, 66, -4), (x, 45, z), .5) for x in (-3, 3) for z in (30, 57, -42)]
    paint('#e9ebea'); m.box((0, 48.2, -34), (8, 6.4, 13), .2); paint('#e9ebea'); m.box((2.2, 39.6, 14), (2.6, 2.8, 3.2), .1); m.mat('#1b242b', PLASTIC, 0, .12, 0, 0); m.box((2.2, 39.8, 14.4), (2.7, 1.4, 3), 0); paint('#d8a21c'); b((0, 41.6, 12), (7, 1.2, 6)); b((0, 30, 12), (2.6, .7, 12.2)); m.mat('#24282b', PLASTIC, 0, .6, 0, 0); [m.rod((x, 41, 12 + z), (x, 30, 12 + z), .06, 3, False) for x in (-1, 1) for z in (-4, 4)]
    glow(m, 'navred', '#7a1010'); [m.box(p, (.6, .6, .6), 0) for p in ((0, 67.2, -4), (0, 45.6, 61.8), (0, 45.6, -45))]; glow(m, 'bulb', '#ffe7bd'); [m.box((x, 41.6, z), (1.2, .4, .4), 0) for x in (-3.4, 3.4) for z in (-20, 4, 28, 50)]
for n, f, kw in (('cruise_ship', ship, dict(mass=9e6, rays=10, reach=5.)), ('quay_crane', crane, dict(mass=9e5, rays=10, reach=5.))):
    if not only or n in only: make(n, built(f), 3, **kw)
