"""What stands in and around the house"""
from shell import *
deg = math.radians
def can(s, at, R=None, dent=0): s.push(at, R); x, y, a, b = PIC['art']['can']; s.m(ART, None, .45, .25); s.keep = True; th = np.linspace(0, 2 * np.pi, 13); P = np.array([[(.033 * math.cos(t) * (1 - dent * (h == 1)), .004 + h * .057, -.033 * math.sin(t)) for h in (0, 1, 2)] for t in th]); T = np.array([[(x + i / 12 * a, y + b * (1 - h / 2)) for h in (0, 1, 2)] for i in range(13)]); s.grid(P, uv=T, flip=True); s.keep = False; s.m(TIN, '#c9cac6', .35, .9); s.lathe([(0, .112), (.024, .112), (.026, .122), (.033, .116)], 12); s.lathe([(.033, .004), (.025, 0), (0, .004)], 12); s.pop()
def bottle(s, at, col='#5a3b1c'): s.push(at); s.m(CONC, col, .15); s.lathe([(0, 0), (.029, 0), (.031, .01), (.031, .13), (.013, .18), (.012, .225), (0, .225)], 12); s.pop()
def crate(s, at, yaw=0, col='#d8d6cc', lid='#b5342e', size=(.62, .36, .36)):
    """a cooler: body, lid, handle"""
    w, h, d = size; s.push(at, RY(yaw)); s.m(CONC, col, .7, kind='plain'); s.board((-w / 2, h * .40, 0), (w / 2, h * .40, 0), d, h * .8, ch=.02, seg=3); s.m(CONC, lid, .7); s.board((-w / 2 - .012, h * .9, 0), (w / 2 + .012, h * .9, 0), d + .024, h * .18, ch=.022, seg=3); s.m(CONC, '#e2e0d6', .6); s.tube([(-w / 2 - .01, h * .62, -.1), (-w / 2 - .05, h * .66, -.08), (-w / 2 - .05, h * .66, .08), (-w / 2 - .01, h * .62, .1)], .009, 6); s.pop()
def cloth(s, f, nu, nv, col, lay=CLOTH, kind='cloth', two=True):
    s.m(lay, col, 1., kind=kind); P = np.array([[f(i / nu, j / nv) for j in range(nv + 1)] for i in range(nu + 1)]); s.grid(P, two=two)
def garment(s, x, y, z, col, w=.44, h=.62, ax='x', kind='cloth', sleeves=True, seed=0):
    """a shirt hanging from a line or a rod: ax = the way across it"""
    r = np.random.default_rng(int(seed)); a, b = r.uniform(0, 6, 2); A = V(1, 0, 0) if ax == 'x' else V(0, 0, 1); B = V(0, 0, 1) if ax == 'x' else V(1, 0, 0)
    prof = lambda v: .5 * (1 - .10 * math.sin(v * 3)) * (.62 + .38 * min(1, v * 5 + .15))
    f = lambda u, v: V(x, y, z) + A * ((u - .5) * 2 * prof(v) * w) - V(0, 1, 0) * (v * h + .05 * abs(u - .5) * (1 if v < .3 else 0)) + B * (.022 * math.sin(u * 9 + a + v * 2) * (.3 + v) + .02 * math.sin(u * 17 + b) * v)
    cloth(s, f, 9, 8, col, kind=kind)
    if sleeves:
        for sg in (-1, 1): g = lambda u, v, sg=sg: V(x, y - .02, z) + A * sg * (w * (.40 + .16 * u + .05 * v)) - V(0, 1, 0) * (.05 + .24 * v + (.10 if v < 2 else 0) * u) + B * (.02 * math.sin(v * 7 + a)); cloth(s, g, 3, 5, col, kind=kind)
def rodfish(s, a, b, col='#3b3f44'):
    a, b = V(*a), V(*b); s.m(CONC, col, .4); s.tube([a, a + (b - a) * .25, b], [.009, .005, .0015], 6); s.m(PLY, '#b59468'); s.tube([a - (b - a) * .01, a + (b - a) * .12], .014, 8); m = a + (b - a) * .17; s.m(TIN, '#50545a', .5, .7); s.push(m + V(.0, -.035, .02), RZ(90)); s.lathe([(0, -.02), (.028, -.02), (.028, -.014), (.017, -.012), (.017, .012), (.028, .014), (.028, .02), (0, .02)], 12); s.pop()

def crease(x, z):
    """folds of slept-in cloth: long ridges, sharp on top, that run into each other"""
    a = x + .10 * math.sin(z * 7 + 1) + .05 * math.sin(z * 17); b = z + .09 * math.sin(x * 8) + .04 * math.sin(x * 19 + 2); r = lambda v: (1 - abs(math.sin(v))) ** 2.2
    return .017 * r(a * 9 + b * 4) * (.5 + .5 * math.sin(b * 5 + 1)) + .013 * r(b * 12 - a * 7 + 2) * (.5 + .5 * math.sin(a * 6)) + .007 * r(a * 21 + b * 15) + .005 * r(b * 29 - a * 9)
def pillow(s, c, w, h, t, R, col):
    n, m = 22, 16; s.m(CLOTH, col); o = rng.random() * 9
    for sg in (1, -1):
        P = np.zeros((n, m, 3))
        for i in range(n):
            for j in range(m): u, v = -1 + 2 * i / (n - 1), -1 + 2 * j / (m - 1); e = max(0, 1 - abs(u) ** 3) ** .55 * max(0, 1 - abs(v) ** 3) ** .55; pin = 1 - .07 * (u * u) * (1 - v * v) * 0 - .06 * (1 - u * u) * v * v; P[i, j] = (u * w / 2 * (1 - .05 * (1 - v * v)), sg * t / 2 * e * (1 - .30 * math.exp(-((u - .1) ** 2 + (v + .2) ** 2) * 3) * (sg > 0)) + sg * (.5 * crease(u * .5 + o, v * .4) + .010 * math.sin(math.atan2(v, u) * 14 + o) * max(abs(u), abs(v)) ** 3) * e, v * h / 2 * pin)
        s.grid(P @ R.T + np.asarray(c), flip=sg < 0)
def furnish(s):
    # ---- kitchen along the drive side
    r90 = -math.pi / 2; X = 2.79
    for z in (-2.36, -1.14): s.model('painted_wooden_cabinet', (X, FL, z), r90, (1, .755, 1), 1400)
    s.m(CONC, '#b3a88c', .55); y = FL + .912; o = (-1.62, -1.10, 2.62, 2.98)                       # worn laminate with a hole for the sink
    s.board((2.445, y, -2.97), (2.445, y, -.5), .0 + .33 - .0, .036, seg=16) if False else None
    s.board((2.52, y, -2.98), (2.52, y, -.52), .20, .036, seg=16); s.board((3.03, y, -2.98), (3.03, y, -.52), .13, .036, seg=16); s.board((2.80, y, -2.98), (2.80, y, o[0]), .36, .036, seg=8); s.board((2.80, y, o[1]), (2.80, y, -.52), .36, .036, seg=5); s.m(TIN, '#8f8f88', .7, .7); s.board((2.425, y, -2.98), (2.425, y, -.52), .012, .042, seg=10)
    s.m(CONC, '#a9aba6', .45, .35); s.rect((o[2], y - .16, o[0]), (0, 0, o[1] - o[0]), (o[3] - o[2], 0, 0), 5, 4)
    for a, u in (((o[2], y + .01, o[0]), (0, 0, o[1] - o[0])), ((o[2], y + .01, o[1]), (o[3] - o[2], 0, 0)), ((o[3], y + .01, o[1]), (0, 0, o[0] - o[1])), ((o[3], y + .01, o[0]), (o[2] - o[3], 0, 0))): s.rect(a, u, (0, -.17, 0), 4, 2)
    s.tube([(o[2] - .012, y + .024, o[0]), (o[2] - .012, y + .024, o[1])], .012, 6); s.tube([(o[3], y + .02, o[0]), (o[3], y + .02, o[1])], .012, 6); s.tube([(o[2], y + .02, o[0]), (o[3], y + .02, o[0])], .012, 6); s.tube([(o[2], y + .02, o[1]), (o[3], y + .02, o[1])], .012, 6)
    s.tube([(3.04, y, -1.36), (3.04, y + .20, -1.36), (3.0, y + .245, -1.36), (2.88, y + .245, -1.36), (2.86, y + .21, -1.36)], .011, 8); [s.lathe([(0, 0), (.022, 0), (.012, .015), (.012, .04), (.028, .045), (.028, .06), (0, .062)], 10, at=(3.04, y + .018, z)) for z in (-1.48, -1.24)]
    # dishes, soap, pot, kettle
    s.m(CONC, '#e4e0d2', .5); [s.lathe([(0, 0), (.06, .002), (.115, .016), (.118, .02), (.06, .010), (0, .008)], 20, at=(2.78 + .01 * i, y - .15 + i * .014, -1.42 + .02 * i), R=RZ(4 * i)) for i in range(3)]; s.lathe([(0, 0), (.035, 0), (.042, .09), (.038, .09), (.032, .008), (0, .008)], 14, at=(2.72, y + .018, -1.02)); s.model('bleach_bottle', (3.02, y + .018, -1.02), .4, 1, 500); s.model('plastic_bottle_gallon', (2.95, y + .018, -.72), 1.2, 1, 900); s.model('bananas', (2.72, y + .055, -.78), .4, 1, 1500, only='bunch'); s.model('boombox', (2.86, y + .018, -2.60), r90 + .22, .82, 2400); s.model('modified_thermos', (2.93, y + .018, -2.12), 2, 1, 700); s.model('brass_pan_01', (2.74, FL + .872, -.12), 2.2, 1.15, 700)
    x_ = PIC['art']['cereal']; s.push((2.98, y + .018, -1.86), RY(-78)); s.m(ART, '#d8c8a8'); s.board((0, 0, 0), (0, .27, 0), .19, .055, up=(0, 0, 1)); s.art('cereal', (0, .135, .0285), .19, .268); s.pop()
    for i in range(3): can(s, (2.6 + .09 * i, y + .018, -2.05 + .07 * (i % 2)))
    can(s, (2.62, y + .05, -.62), RZ(90) @ RY(30), .3); s.model('electric_stove', (2.79, FL, -.20), r90, (1, 1.05, 1), 1800); s.model('pot_enamel_01', (2.69, FL + .905, -.36), .5, 1.1, 1600)
    # open shelves beside the window
    for yy in (FL + 1.52, FL + 1.88): s.m(WOOD, '#cfc6ab', wear=.3, kind='paint'); s.board((2.98, yy, -2.98), (2.98, yy, -2.04), .22, .022, seg=7); s.m(TIN, '#77705f', .8, .6); [s.board((2.98, yy - .012, z), (3.09, yy - .12, z), .02, .006, up=(0, 1, 0)) for z in (-2.85, -2.2)]
    r = np.random.default_rng(5)
    for i in range(6): z = -2.92 + i * .10; s.m(CONC, ['#a8402f', '#d6b64c', '#e0dcc8', '#4a7a54', '#365f86', '#c97a3a'][r.integers(6)], .5); s.lathe([(0, 0), (.036, 0), (.038, .004), (.036, .008), (.036, .10), (.038, .104), (.036, .108), (0, .106)], 14, at=(2.99 + r.uniform(-.03, .03), FL + 1.533, z)); s.m(ART, None)
    s.model('can_rusted', (3.0, FL + 1.533, -2.2), 1, .9, 500); s.m(CONC, '#dcd8c8', .5); [s.lathe([(0, 0), (.05, .0), (.085, .014), (.088, .018), (0, .010)], 18, at=(2.98, FL + 1.893 + i * .011, -2.75)) for i in range(5)]; [s.lathe([(0, 0), (.036, 0), (.040, .085), (.036, .085), (.03, .008), (0, .008)], 14, at=(2.98 + .02 * (i % 2), FL + 1.893, -2.52 + i * .11)) for i in range(4)]
    s.model('plastic_broom', (2.75, FL + .02, .20), 0.1, 1, 900, R=RZ(4) @ RX(-7)); s.model('trashbag', (2.72, FL, .42), .7, .82, 1400); s.model('plastic_crate_02', (2.9, FL, -3.42), 1.3, 1, 1300); [bottle(s, (2.80 + .075 * (i % 4), FL + .02, -3.52 + .08 * (i // 4))) for i in range(9)]
    # ---- table at the bay side wall
    s.model('wooden_table_02', (-2.70, FL, 1.0), math.pi / 2, (1, .94, 1), None); T = FL + .755; s.model('painted_wooden_chair_02', (-1.98, FL, 1.12), -math.pi / 2 - .35, .78, None); s.model('painted_wooden_chair_02', (-2.72, FL, .12), .15, .78, None)
    F = lambda c, yaw: RY(yaw) @ RX(-90)
    s.art('bill', (-2.52, T + .004, 1.25), .19, .25, F(0, 72)); s.art('bill', (-2.63, T + .006, 1.16), .19, .25, F(0, 101)); s.art('mag', (-2.86, T + .006, .72), .21, .28, F(0, 60)); s.art('mag2', (-2.80, T + .009, .70), .20, .27, F(0, 85)); s.art('notes', (-2.42, T + .004, .78), .09, .09, F(0, 100)); can(s, (-2.88, T, 1.18)); can(s, (-2.95, T, 1.29)); s.m(CONC, '#5a7f8c', .5); s.lathe([(0, 0), (.036, 0), (.041, .09), (.037, .09), (.032, .008), (0, .008)], 16, at=(-2.50, T, 1.03)); s.model('binoculars', (-2.86, T + .01, 1.02), 1.2, 1, 1600, skip=('strap',)); s.model('metal_toolbox', (-2.72, FL, 1.86), .1, .9, 1500) if False else None
    s.m(TIN, '#6b6f72', .5, .8); s.lathe([(0, 0), (.03, 0), (.03, .012), (.018, .016), (.018, .04), (.03, .044), (.03, .056), (0, .056)], 14, at=(-2.62, T, .84), R=None); s.tube([(-2.62, T + .02, .87), (-2.58, T + .02, .92), (-2.56, T + .03, .93)], .004, 5)
    # ---- television on the night table, plank shelf of tapes
    s.model('painted_wooden_nightstand', (-2.28, FL, -3.88), 0, (1.5, .80, .92), None); s.model('television_02', (-2.28, FL + .497, -3.90), 0, 1.32, None); s.m(TIN, '#8a8a86', .5, .8); s.tube([(-2.28, FL + 1.02, -3.95), (-2.52, FL + 1.50, -4.02)], .0025, 5); s.tube([(-2.26, FL + 1.02, -3.95), (-2.05, FL + 1.44, -4.06)], .0025, 5); s.m(CONC, '#2b2a28', .7); s.board((-2.55, FL + .53, -3.70), (-2.55, FL + .53, -3.70 + .001), .001, .001) if False else None
    s.m(CONC, '#202022', .6); [s.board((-2.44 + i * .028, FL + .02, -3.95), (-2.44 + i * .028, FL + .02 + .19, -3.95), .026, .10, up=(0, 0, 1)) for i in range(7)]
    # ---- couch: plaid cushions on a boxy frame; a blanket over its back
    cx, cz = -1.95, -.42; s.push((cx, FL, cz), RY(180)); PL = '#8c7a54'; s.m(TABLE, '#5b3c22'); [s.board((x, 0, z), (x, .14, z), .06, .06, up=(0, 0, 1)) for x in (-.9, .9) for z in (-.33, .33)]; s.m(CLOTH, '#7d6a46', kind='plaid'); s.cushion((0, .22, 0), (1.92, .20, .80), k=9, n=11)
    for x in (-1, 1): s.m(CLOTH, '#8f7752', kind='plaid'); s.cushion((x * .92, .39, .02), (.17, .50, .84), k=5, n=9)
    s.m(CLOTH, '#8f7752', kind='plaid'); s.cushion((0, .50, -.36), (1.98, .72, .17), k=7, n=11, R=RX(-8))
    for i, x in enumerate((-.56, 0, .56)): s.m(CLOTH, ['#947b55', '#9c825b', '#8c724d'][i], kind='plaid'); s.cushion((x, .395 - .02 * (i == 1), .06), (.555, .17, .66), k=4.2, n=9, noise=.14, R=RZ([1, 0, -1.5][i])); s.cushion((x, .66, -.24), (.55, .44, .17), k=3.6, n=9, noise=.12, R=RX(-13) @ RZ([2, -1, 1][i]))
    def bl(u, v):
        x = -.95 + u * .85; t = v * 1.75
        if t < .62: p = V(x, .37 + t, -.55 - .03 * t)
        elif t < .84: a = (t - .62) / .22 * math.pi; p = V(x, .985 + .05 * math.sin(a), -.57 + .49 * (1 - math.cos(a)) / 2)
        elif t < 1.32: p = V(x, .98 - (t - .84), -.08 + .10 * (t - .84))
        else: p = V(x, .520, -.03 + (t - 1.32) * .95)
        w = .010 * math.sin(u * 19 + t * 4) + .013 * math.sin(u * 8 - t * 6); return p + V(.05 * math.sin(t * 2.2), abs(w) + .008, w)
    cloth(s, bl, 14, 28, '#a65a3c', kind='plain'); s.model('throw_pillows_01', (.70, .50, .10), .3, .72, 1100, only='pillow01'); s.pop()
    s.model('wooden_crate_01', (-1.92, FL, -1.68), .06, (1.15, 1.05, 1.2), 1600); y = FL + .365
    can(s, (-2.12, y, -1.62)); can(s, (-2.02, y, -1.74)); can(s, (-1.70, y + .033, -1.60), RZ(90) @ RY(50), .35); s.art('mag', (-1.80, y + .004, -1.76), .21, .28, RY(20) @ RX(-90)); s.m(CONC, '#6b4a33', .5); s.lathe([(0, 0), (.055, 0), (.06, .03), (.052, .03), (.045, .008), (0, .008)], 16, at=(-1.92, y, -1.60)); s.m(CLOTH, '#e6e0d0', 1); [s.tube([(-1.93 + .02 * i, y + .012, -1.60), (-1.90 + .025 * i, y + .03, -1.57 - .02 * i)], .004, 5) for i in range(3)]
    s.keep = False; s.art('rug', (-1.95, FL + .010, -2.05), 2.25, 1.5, RY(3) @ RX(-90)); s.par = V(1.2, 0, 0, 0)
    # ---- the bed nobody makes
    bx_, bz = -2.38, 3.12; s.model('old_bed_frame', (bx_, FL, bz), 0, (1.42, .82, 1.0), 4200); s.m(CLOTH, '#c8bfa6'); s.cushion((bx_, FL + .50, bz), (1.27, .20, 1.93), k=9, n=14)
    def sheet(u, v):
        x, z = (u - .5) * 1.52, (v - .5) * 2.02; e = max(0, abs(x) - .635); y = .612 - e * (1.7 if e < .02 else 1.5) - (.0 if e == 0 else .01); w = .008 * math.sin(x * 11 + z * 5 + 1) + .5 * crease(x, z) + .012 * abs(math.sin(x * 3.1 + z * 6.3)) ** 3
        return V(bx_ + (math.copysign(.645 + .012 * math.sin(z * 14), x) if e > 0 else x), FL + y + w * (1 if e == 0 else .1), bz + z * .965)
    cloth(s, sheet, 40, 54, '#cfc8b6', kind='plain', two=False)
    def quilt(u, v):
        x = -.42 + u * 1.18; z = -.93 + v * .98; q = .10 * math.exp(-((v - .93) / .10) ** 2) + .035 * math.sin(u * 7 + v * 5) + .022 * math.sin(u * 15 - v * 11) + .03 * abs(math.sin(v * 9 + u * 4)) ; e = max(0, x - .66); y = .648 + max(q, -.01); x2 = x
        if e > 0: x2 = .69 + .02 * math.sin(z * 9); y = .66 - e * 1.6 + .015 * math.sin(z * 17)
        y += crease(x * .8 + 3, z * .9 + 1) * (1 if e == 0 else .5); return V(bx_ + x2 - .10 * v, FL + y, bz + z + .06 * math.sin(u * 4))
    cloth(s, quilt, 46, 40, '#5f7f8d', kind='plaid', two=False)
    for x, z, yaw, c in ((-.26, .72, 6, '#dcd6c6'), (.30, .66, -14, '#c9c6b8')): pillow(s, (bx_ + x, FL + .665, bz + z), .66, .44, .17, RY(yaw) @ RX(-13), c)
    garment(s, -1.62, FL + .80, 2.35, '#7a3f38', ax='z', kind='plain', seed=9); s.model('rubber_boots', (-1.42, FL, 2.05), 2.3, .95, 1600, only='dirty_l|dirt_r') if False else s.model('rubber_boots', (-.95, FL, 3.95), .5, .9, 1500, only='boots_l|boots_r')
    s.model('painted_wooden_nightstand', (-1.36, FL, 3.90), math.pi, (.92, .92, .92), None); y = FL + .575; s.model('desk_lamp_arm_01', (-1.28, y + .062, 3.95), .6, .70, 1500); s.model('alarm_clock_01', (-1.50, y, 3.82), math.pi + .2, .85, 1300); can(s, (-1.22, y, 3.80)); s.model('standing_picture_frame_01', (-1.42, y, 4.02), -1.4, .8, None) if False else None
    # ---- wardrobe (its doors are pieces of their own)
    wx, wz, W, D, Hh = .18, 3.90, 1.20, .56, 2.0; s.m(TABLE, '#5d432b', 1.1); [s.board((wx + q * (W / 2 - .012), FL + .06, wz), (wx + q * (W / 2 - .012), FL + Hh, wz), D, .024, up=(1, 0, 0), seg=12) for q in (-1, 1)]; s.board((wx - W / 2, FL + Hh, wz - .01), (wx + W / 2, FL + Hh, wz - .01), D + .04, .03, seg=8); s.board((wx - W / 2, FL + .08, wz), (wx + W / 2, FL + .08, wz), D - .02, .024, seg=8); s.board((wx - W / 2, FL + 1.68, wz + .02), (wx + W / 2, FL + 1.68, wz + .02), D - .06, .02, seg=8); s.board((wx - W / 2, FL + .035, wz - .24), (wx + W / 2, FL + .035, wz - .24), .07, .02, up=(0, 0, -1), seg=6); s.rect((wx + W / 2, FL + .06, wz + D / 2 - .01), (-W, 0, 0), (0, Hh - .06, 0), 10, 16); s.m(TIN, '#9a968a', .5, .8); s.tube([(wx - W / 2, FL + 1.55, wz), (wx + W / 2, FL + 1.55, wz)], .012, 8)
    for i, c in enumerate(['#c9b98a', '#3f6f86', '#a5482f', '#d9d4c4', '#5b6b4a', '#2f3b4a', '#c78a4a']): garment(s, wx - .45 + i * .135 + rng.uniform(-.02, .02), FL + 1.50, wz, c, w=.44, h=.68 if i < 5 else .9, ax='z', kind='plain', seed=i + 20)
    s.model('fishermans_hat', (wx - .3, FL + 1.72, wz - .02), .6, .95, 1500); s.model('cardboard_box_01', (wx + .30, FL + 1.70, wz + .02), 1.2, .72, 1500); s.model('vintage_suitcase', (wx - .1, FL + Hh + .018, wz), 0, .9, 2400, only='case_01', R=RY(90) @ RX(0)) if False else s.model('cardboard_box_01', (wx - .28, FL + Hh + .02, wz), .2, 1.05, 1800); s.model('life_jacket', (wx + .28, FL + Hh + .11, wz - .02), 0, .85, 1800, R=RX(-90)); s.model('rubber_boots', (wx + .2, FL + .09, wz), .1, .9, 1200, only='boots_l') if False else None
    # ---- walls: paper, photographs, shelf, rods
    QX, QZ, NZ = RY(90), RY(0), RY(180); y = FL
    s.art('charter', (-IX + .012, y + 1.62, -.62), .50, .70, QX, bend=.02); s.art('chart', (-IX + .012, y + 1.55, -3.55), .78, .75, QX, bend=.012); s.art('flag', (.18, y + 2.52, IZ - .012), .95, .57, NZ, bend=.03); s.art('calendar', (1.62, y + 1.55, 1.65 - .012), .30, .45, NZ, bend=.02); s.art('bait', (1.95, y + 2.66, 1.62), 1.05, .52, NZ, rough=.6)
    for i, (z, yy, t) in enumerate(((1.95, 1.62, 2), (2.05, 1.30, -5), (1.88, 1.98, 3))): s.push((-IX + .014, y + yy, z), QX @ RZ(t)); s.m(TABLE, '#4b3522'); [s.board((-.12, q, 0), (.12, q, 0), .018, .018, up=(0, 0, 1)) for q in (-.12, .12)]; [s.board((q, -.12, 0), (q, .12, 0), .018, .018, up=(0, 0, 1)) for q in (-.12, .12)]; s.art(f'photo{i}', (0, 0, .002), .225, .225, rough=.4); s.pop()
    s.art('photo3', (1.30 - .012, y + 1.58, 3.45), .16, .16, RY(-90) @ RZ(4)); s.art('photo1', (1.30 - .012, y + 1.40, 3.62), .13, .13, RY(-90) @ RZ(-7)); s.art('notes', (1.30 - .012, y + 1.52, 3.70), .10, .10, RY(-90) @ RZ(3), bend=.02)
    s.push((.32, y + 2.44, -IZ + .02)); s.m(TIN, '#8b8c88', .5, .7); s.lathe([(.15, 0), (.17, .004), (.17, .03), (.155, .035), (.15, .02)], 28, R=RX(90)); x, yy, a, b = PIC['art']['clock']; s.m(ART, None, .6); th = np.linspace(0, 2 * np.pi, 25); s.keep = True; s.raw([(0, 0, .015)] + [(.152 * math.cos(t), .152 * math.sin(t), .015) for t in th], [(0, 0, 1)] * 26, [(x + a / 2, yy + b / 2)] + [(x + a * (.5 + .49 * math.cos(t)), yy + b * (.5 - .49 * math.sin(t))) for t in th], [(0, i, i + 1) for i in range(1, 25)]); s.keep = False; s.m(CONC, '#1d1d1d'); s.board((0, 0, .02), (.06, .05, .02), .010, .002, up=(0, 0, 1)); s.board((0, 0, .022), (-.03, .115, .022), .007, .002, up=(0, 0, 1)); s.pop()
    s.model('painted_wooden_shelves', (-3.09, FL + 1.34 if False else FL, 1.80), math.pi / 2, (.9, .9, .9), None); x, yy, a, b = PIC['art']['books']
    for lvl, n0, n1 in ((.30, 0, .55), (.62, .45, 1)):
        s.m(ART, None); s.keep = True; h = .19; z0, z1 = 2.0, 1.60; X_ = -2.86; P = [(X_, FL + lvl, z0), (X_, FL + lvl, z1), (X_, FL + lvl + h, z1), (X_, FL + lvl + h, z0)]; s.raw(P, [(1, 0, 0)] * 4, [(x + a * n0, yy + b), (x + a * n1, yy + b), (x + a * n1, yy), (x + a * n0, yy)], [(0, 1, 2), (0, 2, 3)]); s.keep = False; s.m(ART, '#a08a70'); s.board((X_ - .08, FL + lvl + h / 2, z0), (X_ - .08, FL + lvl + h / 2, z1), .15, h - .004, up=(0, 1, 0)) if False else None
    rodfish(s, (-2.98, FL + .05, -4.05), (-3.03, FL + 2.3, -3.55)); rodfish(s, (-2.85, FL + .05, -4.10), (-3.02, FL + 2.2, -3.90), '#6d2f24'); s.model('Ukulele_01', (-.86, FL + .02, -.18), .5, 1.75, 2200, R=RY(150) @ RX(-12)); s.model('baseball_bat', (-1.02, FL + .26, 4.12), 0, 1, 600, R=RX(5)); s.model('wicker_basket_01', (.98, FL, 3.86), .2, 1.7, 1800); [cloth(s, lambda u, v, i=i, c=c: V(.98 + (u - .5) * .42 + .03 * math.sin(v * 7 + i), FL + .16 + i * .05 + .06 * math.sin(u * 5 + i) * math.sin(v * 4 + i * 2) - .5 * max(0, abs(u - .5) - .42), 3.86 + (v - .5) * .36), 12, 12, c, kind='plain') for i, c in enumerate(['#46607a', '#c8beA6', '#7b3a34'])]
    s.model('Lantern_01', (1.75, FL + 2.38, 1.9), .4, 1.3, 1800); s.model('cardboard_box_01', (2.6, FL + 2.38, 2.1), .3, 1.1, 1500); s.model('cardboard_box_01', (2.2, FL + 2.38, 2.75), 1.5, 1.0, 1500); s.model('lifebuoy', (1.62, FL + 2.75, 2.35), 0, .9, 1500, R=RY(-50) @ RX(-18)); s.model('machete', (.30, FL + 2.1, -4.17), 0, 1, 500, R=RZ(80)); s.model('power_box_01', (2.6, FL + 1.6, 1.6), math.pi, .8, 2500)
    # curtains: a bed sheet cut in two at the wide window, a towel at the other
    for x0, sg in ((-2.62, 1), (-.28, -1)): cloth(s, lambda u, v, x0=x0, sg=sg: V(x0 + sg * (.02 + u * (.30 - .10 * math.exp(-((v - .55) / .16) ** 2))), FL + 2.24 - v * 1.38, -IZ + .075 + .028 * math.sin(u * 22 + v * 1.5) * (.6 + .4 * v)), 24, 14, '#c9b48c', kind='curtain')
    s.m(TIN, '#8a8172', .6, .6); s.tube([(-2.75, FL + 2.26, -IZ + .075), (-.15, FL + 2.26, -IZ + .075)], .008, 6); x, yy, a, b = PIC['art']['towel']; s.m(ART, None, kind='curtain'); s.keep = True; P = np.array([[V(-IX + .06 + .018 * math.sin(u * 19), FL + 2.18 - v * .85, .42 + u * 1.06) for v in np.linspace(0, 1, 9)] for u in np.linspace(0, 1, 22)]); s.grid(P, uv=np.array([[(x + u * a, yy + v * b) for v in np.linspace(.02, .98, 9)] for u in np.linspace(.02, .98, 22)]), two=True); s.keep = False
    # bulb on its wire, wire along the beam
    s.model('pull_chain_light_socket', (.42, FL + 2.52, 1.20), 0, 1, 1200); s.m(CONC, '#3a3630'); s.tube([(.42, FL + 2.52, 1.20), (.40, 6.03, 1.22), (.0, 6.70, 1.35)], .004, 5)
    # ---- bath
    s.m(CONC, '#d8d4c8', .35); s.lathe([(0, .02), (.13, .02), (.12, .10), (.10, .20), (.17, .36), (.20, .40), (.17, .41), (.12, .30), (0, .24)], 24, at=(2.62, FL, 2.35), squash=(1.12, .92)); s.lathe([(.12, .405), (.205, .41), (.205, .43), (.12, .432)], 24, at=(2.60, FL, 2.35), squash=(1.12, .92)); s.m(CONC, '#d6d2c4', .5); s.board((2.97, FL + .60, 2.15), (2.97, FL + .60, 2.55), .19, .36, up=(0, 1, 0), ch=.02, seg=4); s.board((2.965, FL + .80, 2.13), (2.965, FL + .80, 2.57), .21, .035, ch=.012, seg=4)
    s.m(CONC, '#dcd8cc', .35); s.lathe([(0, .70), (.10, .70), (.20, .78), (.23, .86), (.21, .87), (.16, .80), (0, .76)], 24, at=(1.95, FL, 1.98), squash=(1.1, .9)); s.m(TIN, '#a5a59f', .4, .9); s.tube([(1.95, FL + .85, 1.80), (1.95, FL + .95, 1.80), (1.95, FL + .96, 1.90), (1.95, FL + .93, 1.93)], .010, 8); s.tube([(1.95, FL + .70, 1.98), (1.95, FL + .45, 1.98), (1.95, FL + .42, 1.80)], .018, 8); s.m(CONC, '#6d7876', .1, .6); s.rect((1.68, FL + 1.25, 1.762), (.54, 0, 0), (0, .62, 0), 5, 6); s.m(TIN, '#8a8a84', .5, .8); [s.board((1.66, q, 1.765), (2.24, q, 1.765), .02, .012, up=(0, 0, 1)) for q in (FL + 1.24, FL + 1.88)]
    s.model('plunger', (2.95, FL, 1.92), 0, 1, 500); s.m(CONC, '#cfccc2', .6); s.board((1.42, FL + .05, 3.42), (3.08, FL + .05, 3.42), .07, .10, seg=6); s.m(TIN, '#a5a59f', .4, .9); s.tube([(1.41, FL + 1.98, 3.42), (3.09, FL + 1.98, 3.42)], .011, 8); s.tube([(3.07, FL + 1.95, 3.85), (2.95, FL + 2.0, 3.85), (2.90, FL + 1.94, 3.85)], .010, 8); s.lathe([(.012, .02), (.045, 0), (0, -.004)], 14, at=(2.89, FL + 1.92, 3.85)); cloth(s, lambda u, v: V(1.43 + u * .72, FL + 1.96 - v * 1.80, 3.42 + .035 * math.sin(u * 34) + .01 * math.sin(v * 5)), 40, 10, '#b7c9c2', kind='curtain')
    s.art('towel', (IX - .02, FL + 1.35, 2.02), .5, .6, RY(-90), bend=.02) if False else None
def fridge(s):
    """1950s, round shoulders: body with shelves; the door apart. Its own middle at (2.76, FL, 1.15), looking to -x"""
    x0, x1, z0, z1, h = 2.44, 3.08, .80, 1.50, 1.50; W = '#d9d2bd'; s.m(TIN, W, .5, .0, wear=.10, kind='rust'); T = .045
    s.board((2.80, FL + .06 + T / 2, z0), (2.80, FL + .06 + T / 2, z1), .56, T, seg=5); s.board((2.80, FL + h - T / 2, z0 + .03), (2.80, FL + h - T / 2, z1 - .03), .56, T, seg=5, ch=.02); [s.board((2.80, FL + .06, z), (2.80, FL + h - .02, z), .56, T, up=(0, 0, 1), seg=12, ch=.02) for z in (z0 + T / 2, z1 - T / 2)]; s.board((3.06, FL + .06, (z0 + z1) / 2), (3.06, FL + h, (z0 + z1) / 2), .68, .03, up=(1, 0, 0), seg=10)
    s.m(CONC, '#e6e6de', .4); s.rect((3.04, FL + .11, z1 - T), (0, 0, -(z1 - z0 - 2 * T)), (0, h - .16, 0), 5, 11) if False else s.rect((3.04, FL + .11, z0 + T), (0, 0, z1 - z0 - 2 * T), (0, h - .16, 0), 5, 11); s.m(TIN, '#b9bab4', .5, .8)
    for y in (.42, .74, 1.06):
        for i in range(9): z = z0 + .07 + i * .07; s.tube([(2.56, FL + y, z), (3.03, FL + y, z)], .003, 4, caps=False)
        s.tube([(2.56, FL + y, z0 + .05), (2.56, FL + y, z1 - .05)], .004, 5)
    s.m(CONC, '#2c2a28'); s.board((2.76, FL + .03, z0 + .05), (2.76, FL + .03, z1 - .05), .50, .06); [can(s, (2.66 + .08 * (i % 3), FL + .425, .98 + .075 * (i // 3))) for i in range(8)]; s.m(CONC, '#c8452f', .4); s.lathe([(0, 0), (.03, 0), (.032, .10), (.012, .15), (.012, .18), (0, .18)], 12, at=(2.70, FL + .745, .95)); s.m(CONC, '#d8b638', .4); s.lathe([(0, 0), (.026, 0), (.028, .11), (.010, .14), (.010, .17), (0, .17)], 12, at=(2.72, FL + .745, 1.04)); s.m(CONC, '#e9e6da', .5); s.board((2.72, FL + .745, 1.26), (2.72, FL + .96, 1.26), .09, .09, up=(1, 0, 0)); s.model('pot_enamel_01', (2.80, FL + 1.065, 1.13), 1, .8, 900); s.m(PLY, '#c79a5a'); s.board((2.72, FL + 1.075, 1.36), (2.92, FL + 1.075, 1.36), .14, .03)
def fridge_door():
    d = H(True); z0, z1 = .80, 1.50; W = z1 - z0; d.m(TIN, '#d9d2bd', .45, .0, wear=.10, kind='rust'); n = 14; hx, hz = 2.50, z1      # hinge on the side of the partition
    P = np.zeros((n, 22, 3))
    for i in range(n):
        for j in range(22): u, v = -1 + 2 * i / (n - 1), -1 + 2 * j / 21; r = (abs(u) ** 7 + abs(v) ** 13) ** (1 / 7); q = max(1, r); z = -W / 2 + u / q ** .6 * W / 2; y = .78 + v / q ** .35 * .71; P[i, j] = (-.055 - .035 * (1 - min(1, r) ** 6), y, z)
    d.grid(P, uv=P[..., [2, 1]]); e = np.r_[P[:, 0], P[1:, -1], P[::-1][1:, -1], P[::-1, 0][:0]]
    ring = np.r_[P[:, 0], P[-1, 1:], P[::-1, -1][1:], P[0, ::-1][1:]]; back = ring.copy(); back[:, 0] = 0; d.grid(np.stack([ring, back], 1), flip=False); d.m(CONC, '#e2e0d4', .5); d.rect((.0, .08, 0), (0, 0, -W), (0, 1.41, 0), 4, 8) if False else d.rect((0.0, .08, -W), (0, 0, W), (0, 1.41, 0), 4, 8)
    d.m(CONC, '#e8e6dc', .4)
    for y in (.45, .85, 1.2): d.board((.05, y, -W + .07), (.05, y, -.07), .09, .012); d.board((.093, y + .04, -W + .07), (.093, y + .04, -.07), .05, .008, up=(1, 0, 0))
    for i in range(4): d.m(CONC, ['#a8402f', '#d6b64c', '#4a7a54', '#e8e2cc'][i], .4); d.lathe([(0, 0), (.022, 0), (.024, .09), (.012, .12), (0, .12)], 10, at=(.05, .856, -.15 - i * .08))
    d.m(TIN, '#b9b9b2', .3, 1.); d.tube([(-.10, .86, -W + .07), (-.135, .88, -W + .07), (-.135, 1.10, -W + .07), (-.10, 1.12, -W + .07)], .012, 8); d.board((-.094, 1.33, -.45), (-.094, 1.33, -.25), .03, .008, up=(-1, 0, 0)); d.art('notes', (-.0935, 1.12, -.30), .085, .085, RY(-90) @ RZ(4)); d.art('photo2', (-.0935, 1.02, -.18), .10, .10, RY(-90) @ RZ(-6)); d.art('photo0', (-.0935, 1.20, -.16), .08, .08, RY(-90) @ RZ(3)); d.m(CONC, '#c03a2a', .5); [d.lathe([(0, 0), (.012, 0), (.012, .008), (0, .008)], 10, at=(-.092, yy, zz), R=RZ(90)) for yy, zz in ((1.155, -.30), (1.06, -.18), (1.235, -.16))]
    return d, (hx, FL, hz)
def wardrobe_doors():
    out = {}
    for n, sg in (('wardrobe_l', -1), ('wardrobe_r', 1)):
        d = H(True); w = .585; k = -sg; d.m(TABLE, '#664a30', 1.1); d.board((k * w / 2, .10, 0), (k * w / 2, 1.95, 0), w, .022, up=(0, 0, 1), seg=12); d.m(TABLE, '#543b25', 1.1)
        for a, b in (((k * .06, .16, -.014), (k * .06, 1.89, -.014)), ((k * (w - .06), .16, -.014), (k * (w - .06), 1.89, -.014))): d.board(a, b, .07, .010, up=(0, 0, -1), seg=8)
        for y in (.19, 1.0, 1.86): d.board((k * .06, y, -.0145), (k * (w - .06), y, -.0145), .07, .010, up=(0, 0, -1), seg=3)
        d.m(TIN, '#a08a55', .6, .8); d.lathe([(0, 0), (.008, 0), (.008, .015), (.017, .022), (.012, .034), (0, .036)], 12, at=(k * (w - .06), 1.05, -.018), R=RX(-90)); out[n] = (d, (.18 + sg * .59, FL, 3.90 - .295))
    return out
def fan():
    d = H(True); d.m(TIN, '#8d7a4c', .6, .8); d.lathe([(0, -.13), (.05, -.13), (.095, -.10), (.105, -.05), (.10, .0), (.06, .03), (.02, .04), (.013, .06), (.013, .75), (0, .75)], 24)
    for i in range(4): R = RY(i * 90 + 7); d.push((0, 0, 0), R); d.m(TIN, '#8d7a4c', .6, .8); d.board((.08, -.055, 0), (.22, -.05, 0), .045, .006); d.m(TABLE, '#7a5634', 1.1); d.push((.42, -.045 - (.02 if i == 2 else 0), 0), RX(12) @ RZ(-3 if i == 2 else 0)); d.board((-.24, 0, 0), (.24, 0, 0), .135, .008, seg=6); d.pop(); d.pop()
    return d, (0, FL + 3.18, -1.2)
