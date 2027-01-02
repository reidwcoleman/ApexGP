"""What stands in and around the house"""
from shell import *
import json, os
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
def pillow(s, c, w, h, t, R, col, hollow=0.):
    n, m = 17, 12; s.m(CLOTH, col); o = rng.random() * 9
    for sg in (1, -1):
        P = np.zeros((n, m, 3))
        for i in range(n):
            for j in range(m): u, v = -1 + 2 * i / (n - 1), -1 + 2 * j / (m - 1); e = max(0, 1 - abs(u) ** 3) ** .55 * max(0, 1 - abs(v) ** 3) ** .55; pin = 1 - .07 * (u * u) * (1 - v * v) * 0 - .06 * (1 - u * u) * v * v; P[i, j] = (u * w / 2 * (1 - .05 * (1 - v * v)), sg * t / 2 * e * (1 - .30 * math.exp(-((u - .1) ** 2 + (v + .2) ** 2) * 3) * (sg > 0)) + sg * (.5 * crease(u * .5 + o, v * .4) + .010 * math.sin(math.atan2(v, u) * 14 + o) * max(abs(u), abs(v)) ** 3) * e, v * h / 2 * pin); P[i, j, 1] -= hollow * (sg > 0) * math.exp(-((u * w / 2) ** 2 + (v * h / 2) ** 2) / .105 ** 2); P[i, j, 1] *= 1 - .75 * max(0, 1 - 6 * (1 - max(abs(u), abs(v))))
        s.grid(P @ R.T + np.asarray(c), flip=sg < 0)
def furnish(s):
    # ---- kitchen along the drive side
    r90 = -math.pi / 2; X = 2.79
    for z in (-2.36, -1.14): s.model('painted_wooden_cabinet', (X, FL, z), r90, (1, .755, 1), 900)
    s.m(CONC, '#b3a88c', .55); y = FL + .912; o = (-1.62, -1.10, 2.62, 2.98)                       # worn laminate with a hole for the sink
    s.board((2.445, y, -2.97), (2.445, y, -.5), .0 + .33 - .0, .036, seg=16) if False else None
    s.board((2.52, y, -2.98), (2.52, y, -.52), .20, .036, seg=16); s.board((3.03, y, -2.98), (3.03, y, -.52), .13, .036, seg=16); s.board((2.80, y, -2.98), (2.80, y, o[0]), .36, .036, seg=8); s.board((2.80, y, o[1]), (2.80, y, -.52), .36, .036, seg=5); s.m(TIN, '#8f8f88', .7, .7); s.board((2.425, y, -2.98), (2.425, y, -.52), .012, .042, seg=10)
    s.m(CONC, '#a9aba6', .45, .35); s.rect((o[2], y - .16, o[0]), (0, 0, o[1] - o[0]), (o[3] - o[2], 0, 0), 5, 4)
    for a, u in (((o[2], y + .01, o[0]), (0, 0, o[1] - o[0])), ((o[2], y + .01, o[1]), (o[3] - o[2], 0, 0)), ((o[3], y + .01, o[1]), (0, 0, o[0] - o[1])), ((o[3], y + .01, o[0]), (o[2] - o[3], 0, 0))): s.rect(a, u, (0, -.17, 0), 4, 2)
    s.tube([(o[2] - .012, y + .024, o[0]), (o[2] - .012, y + .024, o[1])], .012, 6); s.tube([(o[3], y + .02, o[0]), (o[3], y + .02, o[1])], .012, 6); s.tube([(o[2], y + .02, o[0]), (o[3], y + .02, o[0])], .012, 6); s.tube([(o[2], y + .02, o[1]), (o[3], y + .02, o[1])], .012, 6)
    s.tube([(3.04, y, -1.36), (3.04, y + .20, -1.36), (3.0, y + .245, -1.36), (2.88, y + .245, -1.36), (2.86, y + .21, -1.36)], .011, 8); [s.lathe([(0, 0), (.022, 0), (.012, .015), (.012, .04), (.028, .045), (.028, .06), (0, .062)], 10, at=(3.04, y + .018, z)) for z in (-1.48, -1.24)]
    # dishes, soap, pot, kettle
    s.m(CONC, '#e4e0d2', .5); [s.lathe([(0, 0), (.06, .002), (.115, .016), (.118, .02), (.06, .010), (0, .008)], 20, at=(2.78 + .01 * i, y - .15 + i * .014, -1.42 + .02 * i), R=RZ(4 * i)) for i in range(3)]; s.lathe([(0, 0), (.035, 0), (.042, .09), (.038, .09), (.032, .008), (0, .008)], 14, at=(2.72, y + .018, -1.02)); s.model('bleach_bottle', (3.02, y + .018, -1.02), .4, 1, 500); s.model('plastic_bottle_gallon', (2.95, y + .018, -.72), 1.2, 1, 500); s.model('bananas', (2.72, y + .055, -.78), .4, 1, 700, only='bunch'); s.model('boombox', (2.86, y + .018, -2.60), r90 + .22, .82, 1200); s.model('modified_thermos', (2.93, y + .018, -2.12), 2, 1, 700); s.model('brass_pan_01', (2.74, FL + .872, -.12), 2.2, 1.15, 700)
    x_ = PIC['art']['cereal']; s.push((2.98, y + .018, -1.86), RY(-78)); s.m(ART, '#d8c8a8'); s.board((0, 0, 0), (0, .27, 0), .19, .055, up=(0, 0, 1)); s.art('cereal', (0, .135, .0285), .19, .268); s.pop()
    for i in range(3): can(s, (2.6 + .09 * i, y + .018, -2.05 + .07 * (i % 2)))
    can(s, (2.62, y + .05, -.62), RZ(90) @ RY(30), .3); s.model('electric_stove', (2.79, FL, -.20), r90, (1, 1.05, 1), 1100); s.model('pot_enamel_01', (2.69, FL + .905, -.36), .5, 1.1, 700)
    # open shelves beside the window
    for yy in (FL + 1.52, FL + 1.88): s.m(WOOD, '#cfc6ab', wear=.3, kind='paint'); s.board((2.98, yy, -2.98), (2.98, yy, -2.04), .22, .022, seg=7); s.m(TIN, '#77705f', .8, .6); [s.board((2.98, yy - .012, z), (3.09, yy - .12, z), .02, .006, up=(0, 1, 0)) for z in (-2.85, -2.2)]
    r = np.random.default_rng(5)
    for i in range(6): z = -2.92 + i * .10; s.m(CONC, ['#a8402f', '#d6b64c', '#e0dcc8', '#4a7a54', '#365f86', '#c97a3a'][r.integers(6)], .5); s.lathe([(0, 0), (.036, 0), (.038, .004), (.036, .008), (.036, .10), (.038, .104), (.036, .108), (0, .106)], 14, at=(2.99 + r.uniform(-.03, .03), FL + 1.533, z)); s.m(ART, None)
    s.model('can_rusted', (3.0, FL + 1.533, -2.2), 1, .9, 500); s.m(CONC, '#dcd8c8', .5); [s.lathe([(0, 0), (.05, .0), (.085, .014), (.088, .018), (0, .010)], 18, at=(2.98, FL + 1.893 + i * .011, -2.75)) for i in range(5)]; [s.lathe([(0, 0), (.036, 0), (.040, .085), (.036, .085), (.03, .008), (0, .008)], 14, at=(2.98 + .02 * (i % 2), FL + 1.893, -2.52 + i * .11)) for i in range(4)]
    s.model('plastic_broom', (2.75, FL + .02, .20), 0.1, 1, 600, R=RZ(4) @ RX(-7)); s.model('trashbag', (2.72, FL, .42), .7, .82, 700); s.model('plastic_crate_02', (2.9, FL, -3.42), 1.3, 1, 600); [bottle(s, (2.80 + .075 * (i % 4), FL + .02, -3.52 + .08 * (i // 4))) for i in range(9)]
    # ---- table at the bay side wall
    s.model('wooden_table_02', (-2.70, FL, 1.0), math.pi / 2, (1, .94, 1), 1200); T = FL + .755; s.model('painted_wooden_chair_02', (-1.98, FL, 1.12), -math.pi / 2 - .35, .78, 1100); s.model('painted_wooden_chair_02', (-2.72, FL, .12), .15, .78, 1100)
    F = lambda c, yaw: RY(yaw) @ RX(-90)
    s.art('bill', (-2.52, T + .004, 1.25), .19, .25, F(0, 72)); s.art('bill', (-2.63, T + .006, 1.16), .19, .25, F(0, 101)); s.art('mag', (-2.86, T + .006, .72), .21, .28, F(0, 60)); s.art('mag2', (-2.80, T + .009, .70), .20, .27, F(0, 85)); s.art('notes', (-2.42, T + .004, .78), .09, .09, F(0, 100)); can(s, (-2.88, T, 1.18)); can(s, (-2.95, T, 1.29)); s.m(CONC, '#5a7f8c', .5); s.lathe([(0, 0), (.036, 0), (.041, .09), (.037, .09), (.032, .008), (0, .008)], 16, at=(-2.50, T, 1.03)); s.model('binoculars', (-2.86, T + .01, 1.02), 1.2, 1, 900, skip=('strap',)); s.model('metal_toolbox', (-2.72, FL, 1.86), .1, .9, 1500) if False else None
    s.m(TIN, '#6b6f72', .5, .8); s.lathe([(0, 0), (.03, 0), (.03, .012), (.018, .016), (.018, .04), (.03, .044), (.03, .056), (0, .056)], 14, at=(-2.62, T, .84), R=None); s.tube([(-2.62, T + .02, .87), (-2.58, T + .02, .92), (-2.56, T + .03, .93)], .004, 5)
    # ---- television on the night table, plank shelf of tapes
    s.model('painted_wooden_nightstand', (-2.28, FL, -3.88), 0, (1.5, .80, .92), 800); s.model('television_02', (-2.28, FL + .497, -3.90), 0, 1.32, 1800); s.m(TIN, '#8a8a86', .5, .8); s.tube([(-2.28, FL + 1.02, -3.95), (-2.52, FL + 1.50, -4.02)], .0025, 5); s.tube([(-2.26, FL + 1.02, -3.95), (-2.05, FL + 1.44, -4.06)], .0025, 5); s.m(CONC, '#2b2a28', .7); s.board((-2.55, FL + .53, -3.70), (-2.55, FL + .53, -3.70 + .001), .001, .001) if False else None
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
    cloth(s, bl, 10, 22, '#a65a3c', kind='plain'); s.model('throw_pillows_01', (.70, .50, .10), .3, .72, 800, only='pillow01'); s.pop()
    s.model('wooden_crate_01', (-1.92, FL, -1.68), .06, (1.15, 1.05, 1.2), 700); y = FL + .365
    can(s, (-2.12, y, -1.62)); can(s, (-2.02, y, -1.74)); can(s, (-1.70, y + .033, -1.60), RZ(90) @ RY(50), .35); s.art('mag', (-1.80, y + .004, -1.76), .21, .28, RY(20) @ RX(-90)); s.m(CONC, '#6b4a33', .5); s.lathe([(0, 0), (.055, 0), (.06, .03), (.052, .03), (.045, .008), (0, .008)], 16, at=(-1.92, y, -1.60)); s.m(CLOTH, '#e6e0d0', 1); [s.tube([(-1.93 + .02 * i, y + .012, -1.60), (-1.90 + .025 * i, y + .03, -1.57 - .02 * i)], .004, 5) for i in range(3)]
    s.keep = False; s.art('rug', (-1.95, FL + .010, -2.05), 2.25, 1.5, RY(3) @ RX(-90)); s.par = V(1.2, 0, 0, 0)
    # ---- the bed nobody makes: the mattress with its hollow, the sheet as it fell when simulated (people/bed.mjs); the quilt is the game's own, it moves
    bx_, bz = -2.38, 3.12; s.model('old_bed_frame', (bx_, FL, bz), 0, (1.42, .82, 1.0), 8300); s.m(CLOTH, '#b9b2a0'); s.cushion((bx_, FL + .385, bz), (1.25, .20, 1.91), k=9, n=14)
    B = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bed.json'))); P = np.array(B['p'], float).reshape(B['nz'], B['nx'], 3).transpose(1, 0, 2) + V(0, FL, 0)
    s.m(CLOTH, '#c9c5ba', .92, wear=.001, kind='plain'); s.grid(P, two=False)      # (that trace of wear marks the sheet for housebake.py)
    s.m(CLOTH, '#bdb8ab', .94); [s.grid(np.stack([edge, edge + V(0, -.10, 0)], 1), two=True) for edge in (P[:, -1], P[0, :], P[:, 0])]
    s.m(CLOTH, '#b7b1a2', .95); s.tube([tuple(q) for q in P[-1, 2:-2:2]], .0055, 6, caps=False)      # (the hem that hangs on the room side)
    headrest(s, bx_ + .02, FL + .545, 3.83, .64, .42, '#d3cdbc', (-2.38, 3.80)); pillow(s, (-2.85, FL + .648, 3.80), .46, .38, .155, RY(-8) @ RZ(14), '#c4bfae')
    garment(s, -3.045, FL + 1.62, -1.02, '#7a3f38', ax='z', kind='plain', seed=9); s.m(TIN, '#6d665a', .6, .6); s.tube([(-3.1, FL + 1.64, -1.02), (-3.02, FL + 1.635, -1.02)], .005, 6)      # (on a nail: lying on the bed it was a stiff red card the quilt cut through)
    s.model('rubber_boots', (-1.42, FL, 2.05), 2.3, .95, 700, only='dirty_l|dirt_r') if False else s.model('rubber_boots', (-.95, FL, 3.95), .5, .9, 700, only='boots_l|boots_r')
    s.model('painted_wooden_nightstand', (-1.36, FL, 3.90), math.pi, (.92, .92, .92), 800); y = FL + .575; bedlamp(s, -1.35, y, 3.85); s.model('alarm_clock_01', (-1.50, y, 3.82), math.pi + .2, .85, 700); can(s, (-1.22, y, 3.80)); s.model('standing_picture_frame_01', (-1.42, y, 4.02), -1.4, .8, None) if False else None
    # ---- wardrobe (its doors are pieces of their own)
    wx, wz, W, D, Hh = .18, 3.90, 1.20, .56, 2.0; s.m(TABLE, '#5d432b', 1.1); [s.board((wx + q * (W / 2 - .012), FL + .06, wz), (wx + q * (W / 2 - .012), FL + Hh, wz), D, .024, up=(1, 0, 0), seg=12) for q in (-1, 1)]; s.board((wx - W / 2, FL + Hh, wz - .01), (wx + W / 2, FL + Hh, wz - .01), D + .04, .03, seg=8); s.board((wx - W / 2, FL + .08, wz), (wx + W / 2, FL + .08, wz), D - .02, .024, seg=8); s.board((wx - W / 2, FL + 1.68, wz + .02), (wx + W / 2, FL + 1.68, wz + .02), D - .06, .02, seg=8); s.board((wx - W / 2, FL + .035, wz - .24), (wx + W / 2, FL + .035, wz - .24), .07, .02, up=(0, 0, -1), seg=6); s.rect((wx + W / 2, FL + .06, wz + D / 2 - .01), (-W, 0, 0), (0, Hh - .06, 0), 10, 16); s.m(TIN, '#9a968a', .5, .8); s.tube([(wx - W / 2, FL + 1.55, wz), (wx + W / 2, FL + 1.55, wz)], .012, 8)
    for i, c in enumerate(['#c9b98a', '#3f6f86', '#a5482f', '#d9d4c4', '#5b6b4a', '#2f3b4a', '#c78a4a']): garment(s, wx - .45 + i * .135 + rng.uniform(-.02, .02), FL + 1.50, wz, c, w=.44, h=.68 if i < 5 else .9, ax='z', kind='plain', seed=i + 20)
    s.model('fishermans_hat', (wx - .3, FL + 1.72, wz - .02), .6, .95, 700); s.model('cardboard_box_01', (wx + .30, FL + 1.70, wz + .02), 1.2, .72, 300); s.model('vintage_suitcase', (wx - .1, FL + Hh + .018, wz), 0, .9, 900, only='case_01', R=RY(90) @ RX(0)) if False else s.model('cardboard_box_01', (wx - .28, FL + Hh + .02, wz), .2, 1.05, 300); s.model('life_jacket', (wx + .28, FL + Hh + .11, wz - .02), 0, .85, 900, R=RX(-90)); s.model('rubber_boots', (wx + .2, FL + .09, wz), .1, .9, 700, only='boots_l') if False else None
    # ---- walls: paper, photographs, shelf, rods
    QX, QZ, NZ = RY(90), RY(0), RY(180); y = FL
    s.art('charter', (-IX + .012, y + 1.62, -.62), .50, .70, QX, bend=.02); s.art('chart', (-IX + .012, y + 1.55, -3.55), .78, .75, QX, bend=.012); s.art('flag', (.18, y + 2.52, IZ - .012), .95, .57, NZ, bend=.03); s.art('calendar', (1.62, y + 1.55, 1.65 - .012), .30, .45, NZ, bend=.02); s.art('bait', (1.95, y + 2.66, 1.62), 1.05, .52, NZ, rough=.6)
    for i, (z, yy, t) in enumerate(((1.95, 1.62, 2), (2.05, 1.30, -5), (1.88, 1.98, 3))): s.push((-IX + .014, y + yy, z), QX @ RZ(t)); s.m(TABLE, '#4b3522'); [s.board((-.12, q, 0), (.12, q, 0), .018, .018, up=(0, 0, 1)) for q in (-.12, .12)]; [s.board((q, -.12, 0), (q, .12, 0), .018, .018, up=(0, 0, 1)) for q in (-.12, .12)]; s.art(f'photo{i}', (0, 0, .002), .225, .225, rough=.4); s.pop()
    s.art('photo3', (1.30 - .012, y + 1.58, 3.45), .16, .16, RY(-90) @ RZ(4)); s.art('photo1', (1.30 - .012, y + 1.40, 3.62), .13, .13, RY(-90) @ RZ(-7)); s.art('notes', (1.30 - .012, y + 1.52, 3.70), .10, .10, RY(-90) @ RZ(3), bend=.02)
    s.push((.32, y + 2.44, -IZ + .02)); s.m(TIN, '#8b8c88', .5, .7); s.lathe([(.15, 0), (.17, .004), (.17, .03), (.155, .035), (.15, .02)], 28, R=RX(90)); x, yy, a, b = PIC['art']['clock']; s.m(ART, None, .6); th = np.linspace(0, 2 * np.pi, 25); s.keep = True; s.raw([(0, 0, .015)] + [(.152 * math.cos(t), .152 * math.sin(t), .015) for t in th], [(0, 0, 1)] * 26, [(x + a / 2, yy + b / 2)] + [(x + a * (.5 + .49 * math.cos(t)), yy + b * (.5 - .49 * math.sin(t))) for t in th], [(0, i, i + 1) for i in range(1, 25)]); s.keep = False; s.m(CONC, '#1d1d1d'); s.board((0, 0, .02), (.06, .05, .02), .010, .002, up=(0, 0, 1)); s.board((0, 0, .022), (-.03, .115, .022), .007, .002, up=(0, 0, 1)); s.pop()
    s.model('painted_wooden_shelves', (-3.09, FL + 1.34 if False else FL, 1.80), math.pi / 2, (.9, .9, .9), 800); x, yy, a, b = PIC['art']['books']
    for lvl, n0, n1 in ((.30, 0, .55), (.62, .45, 1)):
        s.m(ART, None); s.keep = True; h = .19; z0, z1 = 2.0, 1.60; X_ = -2.86; P = [(X_, FL + lvl, z0), (X_, FL + lvl, z1), (X_, FL + lvl + h, z1), (X_, FL + lvl + h, z0)]; s.raw(P, [(1, 0, 0)] * 4, [(x + a * n0, yy + b), (x + a * n1, yy + b), (x + a * n1, yy), (x + a * n0, yy)], [(0, 1, 2), (0, 2, 3)]); s.keep = False; s.m(ART, '#a08a70'); s.board((X_ - .08, FL + lvl + h / 2, z0), (X_ - .08, FL + lvl + h / 2, z1), .15, h - .004, up=(0, 1, 0)) if False else None
    rodfish(s, (-2.98, FL + .05, -4.05), (-3.03, FL + 2.3, -3.55)); rodfish(s, (-2.85, FL + .05, -4.10), (-3.02, FL + 2.2, -3.90), '#6d2f24'); s.model('Ukulele_01', (-.86, FL + .02, -.18), .5, 1.75, 1200, R=RY(150) @ RX(-12)); s.model('baseball_bat', (-1.02, FL + .26, 4.12), 0, 1, 600, R=RX(5)); s.model('wicker_basket_01', (.98, FL, 3.86), .2, 1.7, 900); [cloth(s, lambda u, v, i=i, c=c: V(.98 + (u - .5) * .42 + .03 * math.sin(v * 7 + i), FL + .16 + i * .05 + .06 * math.sin(u * 5 + i) * math.sin(v * 4 + i * 2) - .5 * max(0, abs(u - .5) - .42), 3.86 + (v - .5) * .36), 8, 8, c, kind='plain') for i, c in enumerate(['#46607a', '#c8beA6', '#7b3a34'])]
    s.model('Lantern_01', (1.75, FL + 2.38, 1.9), .4, 1.3, 900); s.model('cardboard_box_01', (2.6, FL + 2.38, 2.1), .3, 1.1, 300); s.model('cardboard_box_01', (2.2, FL + 2.38, 2.75), 1.5, 1.0, 300); s.model('lifebuoy', (1.62, FL + 2.75, 2.35), 0, .9, 800, R=RY(-50) @ RX(-18)); s.model('machete', (.30, FL + 2.1, -4.17), 0, 1, 500, R=RZ(80)); s.model('power_box_01', (2.6, FL + 1.6, 1.6), math.pi, .8, 900)
    # curtains: a bed sheet cut in two at the wide window, a towel at the other
    for x0, sg in ((-2.62, 1), (-.28, -1)): cloth(s, lambda u, v, x0=x0, sg=sg: V(x0 + sg * (.02 + u * (.30 - .10 * math.exp(-((v - .55) / .16) ** 2))), FL + 2.24 - v * 1.38, -IZ + .075 + .028 * math.sin(u * 22 + v * 1.5) * (.6 + .4 * v)), 18, 10, '#c9b48c', kind='curtain')
    s.m(TIN, '#8a8172', .6, .6); s.tube([(-2.75, FL + 2.26, -IZ + .075), (-.15, FL + 2.26, -IZ + .075)], .008, 6); x, yy, a, b = PIC['art']['towel']; s.m(ART, None, kind='curtain'); s.keep = True; P = np.array([[V(-IX + .06 + .018 * math.sin(u * 19), FL + 2.18 - v * .85, .42 + u * 1.06) for v in np.linspace(0, 1, 9)] for u in np.linspace(0, 1, 22)]); s.grid(P, uv=np.array([[(x + u * a, yy + v * b) for v in np.linspace(.02, .98, 9)] for u in np.linspace(.02, .98, 22)]), two=True); s.keep = False
    # bulb on its wire, wire along the beam
    s.model('pull_chain_light_socket', (.42, FL + 2.52, 1.20), 0, 1, 600); s.m(CONC, '#3a3630'); s.tube([(.42, FL + 2.52, 1.20), (.40, 6.03, 1.22), (.0, 6.70, 1.35)], .004, 5)
    bathroom(s)
def headrest(s, cx, base, cz, w, h, col, head):
    """the pillow he sleeps on: full (13 cm in the middle, 4 at its seam), corners rounded, lying on the sheet all round, hollowed where his head is with the filling risen beside it"""
    n, m = 73, 30; P = np.zeros((n, m, 3)); E = .022
    for i in range(n):
        a = 2 * math.pi * i / (n - 1); c, q = math.cos(a), math.sin(a); ox, oz = math.copysign(abs(c) ** .5, c) * (w / 2 - E), math.copysign(abs(q) ** .5, q) * (h / 2 - E)
        for j in range(m):
            if j < m - 7:
                rho = j / (m - 8); x, z = cx + ox * rho, cz + oz * rho; T = .040 + .092 * (1 - rho ** 3) ** .8; d = math.hypot(x - head[0], (z - head[1]) * 1.1)
                y = base + T - .048 * math.exp(-(d / .098) ** 2) + .014 * math.exp(-((d - .165) / .06) ** 2) + .004 * math.sin(x * 37 + z * 23) * rho * (1 - rho) + .003 * math.sin(a * 11) * rho ** 4
            else:
                k = (j - (m - 8)) / 7; b = k * math.pi * .9; l = math.hypot(ox, oz); out = (E * math.sin(b) + .005 * math.exp(-((b - 1.4) / .18) ** 2)) / max(l, 1e-6); x, z = cx + ox * (1 + out), cz + oz * (1 + out); y = base + .040 - .0215 * (1 - math.cos(b)) - .004 * k
            P[i, j] = (x, y, z)
    s.m(CLOTH, col, .92); s.grid(P, two=True)
def bedlamp(s, x, y, z):
    """a brass foot and stem, a pleated cloth shade with its two rings, the bulb in it, the cord down behind"""
    s.m(TIN, '#7d6a45', .42, .85); s.lathe([(0, 0), (.070, 0), (.072, .008), (.055, .016), (.030, .022), (.014, .045), (.010, .06)], 28, at=(x, y, z)); s.tube([(x, y + .05, z), (x, y + .46, z)], .0075, 10)
    s.lathe([(0, .46), (.018, .46), (.020, .50), (.012, .51), (0, .51)], 14, at=(x, y, z)); s.m(CONC, '#efe7d0', .2); s.lathe([(0, .505), (.022, .52), (.028, .545), (.018, .568), (0, .575)], 14, at=(x, y, z))
    n = 56; th = np.linspace(0, 2 * np.pi, n + 1); s.m(CLOTH, '#c9a873', .9, kind='curtain')
    P = np.array([[((r * (1 + .025 * (k % 2))) * math.cos(a), h, -(r * (1 + .025 * (k % 2))) * math.sin(a)) for r, h in ((.135, .43), (.108, .53), (.078, .625))] for k, a in enumerate(th)]) + V(x, y, z); s.grid(P, two=True)
    s.m(TIN, '#6b5a3a', .5, .8)
    for r, h in ((.136, .43), (.079, .625)): s.tube([(x + r * math.cos(a), y + h, z - r * math.sin(a)) for a in th], .0035, 5, caps=False)
    s.m(CONC, '#2a2622', .7); s.tube([(x + .05, y + .012, z + .04), (x + .10, y + .004, z + .16), (x + .12, y - .20, z + .24), (x + .10, FL + .02, z + .25)], .0035, 6)
def bathroom(s):
    """1.3 .. 3.1 by 1.75 .. 4.2: the toilet against the outer wall, the basin and a steel cabinet on the near wall, the shower at the back"""
    r = np.random.default_rng(19); y = FL; W_ = '#dedad0'; CHR = '#a9aaa4'
    po = H(True); s.porcelain = po      # (its glaze shows every step in the light: finer than the rest, house.py)
    # ---- toilet: one glazed body, hinged seat and lid, cistern on its bracket, flush bend, handle, supply and valve
    cx, cz = 2.62, 2.35; po.m(CONC, W_, .16)
    po.lathe([(0, 0), (.115, 0), (.122, .02), (.100, .09), (.098, .20), (.150, .31), (.180, .385), (.182, .40), (.150, .405)], 32, at=(cx, y, cz), squash=(1.30, 1.0))
    po.lathe([(.150, .405), (.132, .375), (.105, .33), (.060, .285), (0, .27)], 32, at=(cx, y, cz), squash=(1.30, 1.0))
    po.m(CONC, '#26373a', .06); po.lathe([(0, .297), (.085, .297), (0, .2975)], 24, at=(cx - .01, y, cz), squash=(1.3, 1.0))
    po.m(CONC, '#8a5a34', .7); po.lathe([(.083, .296), (.093, .3005), (.103, .306)], 24, at=(cx - .01, y, cz), squash=(1.3, 1.0))
    po.m(CONC, W_, .2); po.board((cx + .12, y + .20, cz), (cx + .36, y + .20, cz), .15, .36, up=(0, 1, 0), ch=.05, seg=2)
    po.m(TIN, CHR, .35, .9)
    for q in (-1, 1): po.lathe([(0, 0), (.012, 0), (.012, .012), (.006, .018), (0, .018)], 10, at=(cx + .04, y, cz + q * .128))
    po.m(CONC, '#cfc9b8', .22); po.lathe([(.120, .416), (.186, .418), (.190, .428), (.170, .438), (.122, .428), (.120, .416)], 32, at=(cx - .005, y, cz), squash=(1.28, 1.0))
    po.lathe([(0, 0), (.175, 0), (.182, .008), (.172, .018), (0, .022)], 32, at=(cx + .262, y + .640, cz), R=RZ(83), squash=(1.22, 1.0))
    po.m(TIN, CHR, .35, .9)
    for q in (-1, 1): po.tube([(cx + .235, y + .43, cz + q * .07 - .02), (cx + .235, y + .43, cz + q * .07 + .02)], .010, 8)
    po.m(CONC, W_, .18); po.board((3.00, y + .755, cz - .21), (3.00, y + .755, cz + .21), .185, .30, up=(0, 1, 0), ch=.035, seg=4); po.board((2.995, y + .922, cz - .225), (2.995, y + .922, cz + .225), .21, .034, ch=.016, seg=4)
    po.tube([(2.99, y + .61, cz), (2.99, y + .47, cz), (2.945, y + .415, cz), (2.86, y + .40, cz), (2.80, y + .36, cz)], .034, 14)
    po.m(TIN, CHR, .25, .95); po.tube([(2.905, y + .85, cz - .14), (2.875, y + .845, cz - .14), (2.872, y + .80, cz - .165)], .0075, 8); po.lathe([(0, 0), (.020, 0), (.016, .012), (0, .014)], 14, at=(2.908, y + .85, cz - .14), R=RZ(90))
    po.tube([(3.085, y + .16, cz - .26), (3.03, y + .17, cz - .26), (2.99, y + .30, cz - .24), (3.00, y + .60, cz - .17)], .008, 8); po.lathe([(0, 0), (.022, 0), (.022, .012), (0, .012)], 14, at=(3.095, y + .16, cz - .26), R=RZ(90)); po.tube([(3.045, y + .14, cz - .26), (3.045, y + .21, cz - .26)], .013, 8); po.board((3.045, y + .215, cz - .29), (3.045, y + .215, cz - .23), .012, .012)
    # ---- the basin: wall bowl with a back ledge, two old taps, drain and chain, bottle trap, supplies with their valves, rust under the cold tap
    bx, bz = 1.95, 1.985; po.m(CONC, W_, .14)
    po.lathe([(0, .690), (.055, .692), (.140, .735), (.180, .800), (.200, .852), (.202, .872), (.180, .876), (.158, .850), (.120, .805), (.060, .778), (0, .772)], 36, at=(bx, y, bz), squash=(1.25, 1.0))
    po.board((bx - .25, y + .855, 1.805), (bx + .25, y + .855, 1.805), .095, .045, up=(0, 1, 0), ch=.012, seg=4); po.board((bx - .25, y + .93, 1.768), (bx + .25, y + .93, 1.768), .016, .10, up=(0, 1, 0), ch=.004, seg=4)
    for i, q in enumerate((-.13, .13)):
        s.m(TIN, CHR, .28, .95); s.lathe([(0, 0), (.022, 0), (.018, .012), (.011, .018), (.010, .06), (0, .062)], 14, at=(bx + q, y + .876, 1.815)); s.tube([(bx + q, y + .925, 1.815), (bx + q, y + .945, 1.85), (bx + q * .8, y + .93, 1.895), (bx + q * .8, y + .912, 1.90)], .0095, 10)
        for a in (0, 90): s.push((bx + q, y + .945, 1.815), RY(a + 20 * i)); s.tube([(-.026, 0, 0), (.026, 0, 0)], .0048, 6); s.pop()
        s.m(CONC, ['#9a3a30', '#2f4a72'][i], .3); s.lathe([(0, 0), (.008, 0), (.006, .006), (0, .007)], 10, at=(bx + q, y + .950, 1.815))
    s.m(TIN, '#5c5a52', .4, .9); s.lathe([(0, 0), (.024, 0), (.022, .004), (0, .002)], 16, at=(bx, y + .774, bz + .01))
    s.tube([(bx + .01, y + .776, bz + .02), (bx + .05, y + .80, bz + .09), (bx + .10, y + .87, bz + .13), (bx + .14, y + .885, 1.86)], .0022, 5)
    s.m(TIN, CHR, .3, .95); s.tube([(bx, y + .70, bz), (bx, y + .57, bz)], .019, 12); s.lathe([(0, 0), (.034, 0), (.036, .07), (.020, .08), (0, .08)], 18, at=(bx, y + .49, bz)); s.tube([(bx, y + .515, bz), (bx, y + .515, 1.758)], .017, 10); s.lathe([(0, 0), (.04, 0), (.035, .012), (0, .014)], 16, at=(bx, y + .515, 1.756), R=RX(90))
    for q in (-.11, .11):
        s.tube([(bx + q, y + .40, 1.756), (bx + q, y + .40, 1.82), (bx + q, y + .60, 1.83), (bx + q * .95, y + .80, 1.86)], .008, 8); s.tube([(bx + q, y + .40, 1.80), (bx + q, y + .40, 1.845)], .013, 8); s.board((bx + q - .022, y + .40, 1.85), (bx + q + .022, y + .40, 1.85), .012, .012)
    s.m(CONC, '#8b5a32', .55); s.tube([(bx - .10, y + .875, 1.875), (bx - .10, y + .852, 1.905), (bx - .09, y + .815, 1.93), (bx - .075, y + .793, 1.95)], .0045, 5)
    s.m(CONC, '#c8a96a', .5); s.cushion((bx + .02, y + .892, 1.79), (.072, .026, .046), k=4, n=7)
    s.m(CONC, '#8fa6a0', .12); s.lathe([(0, 0), (.030, 0), (.035, .095), (.031, .095), (.027, .01), (0, .01)], 18, at=(bx - .215, y + .878, 1.805))
    for i, c in enumerate(('#c0453a', '#3f7a8a')): s.m(CONC, c, .4); a = (bx - .215 + .008 * i, y + .895, 1.805); b = (bx - .235 + .06 * i, y + 1.06, 1.795); s.tube([a, b], .005, 6); s.m(CONC, '#e8e4d6', .8); s.board((b[0] - .005, b[1] - .012, b[2] + .008), (b[0] - .002, b[1] + .012, b[2] + .008), .012, .012, up=(0, 0, 1))
    # ---- the steel cabinet where the mirror hung: paler wall round it, four screw holes; its door stands open on three shelves
    s.m(PANEL, '#c3c9bd', .9); s.rect((1.665, y + 1.215, 1.7575), (.57, 0, 0), (0, .65, 0), 2, 2)
    s.m(CONC, '#3b332a', .9)
    for qx, qy in ((1.68, 1.235), (2.22, 1.235), (1.68, 1.845), (2.22, 1.845)): s.lathe([(0, 0), (.006, 0), (0, .003)], 8, at=(qx, y + qy, 1.759), R=RX(90))
    w0, w1, h0, h1, z0, z1 = 1.75, 2.15, y + 1.26, y + 1.76, 1.762, 1.882; C_ = '#cfcdc0'; s.m(TIN, C_, .42, .2, wear=.34, kind='rust')
    s.rect((w0, h0, z0 + .004), (w1 - w0, 0, 0), (0, h1 - h0, 0), 6, 8)
    for q in (w0 + .006, w1 - .006): s.board((q, h0, (z0 + z1) / 2), (q, h1, (z0 + z1) / 2), .012, z1 - z0, up=(0, 0, 1), seg=6)
    for q in (h0 + .006, h1 - .006): s.board((w0, q, (z0 + z1) / 2), (w1, q, (z0 + z1) / 2), z1 - z0, .012, seg=6)
    for q in (h0 + .17, h0 + .335): s.board((w0, q, (z0 + z1) / 2 - .008), (w1, q, (z0 + z1) / 2 - .008), z1 - z0 - .02, .007, seg=5)
    s.push((w1, (h0 + h1) / 2, z1 + .002), RY(38)); s.m(TIN, C_, .4, .2, wear=.42, kind='rust'); W = w1 - w0; s.board((-W, 0, .008), (0, 0, .008), h1 - h0, .012, up=(0, 0, 1), ch=.004, seg=6); s.board((-W + .03, 0, .0175), (-.03, 0, .0175), h1 - h0 - .07, .005, up=(0, 0, 1), ch=.002, seg=4); s.m(TIN, CHR, .3, .9); s.lathe([(0, 0), (.011, 0), (.014, .014), (0, .018)], 12, at=(-W + .035, -.02, .02), R=RX(90))
    for q in (-.18, .18): s.tube([(0, q - .03, 0), (0, q + .03, 0)], .007, 8)
    s.pop()
    for i, (qx, lvl, h, rr, c) in enumerate(((1.80, 0, .11, .025, '#6a3f22'), (1.87, 0, .08, .030, '#8fa29a'), (2.03, 0, .13, .022, '#d9d4c4'), (1.83, 1, .09, .033, '#b9b4a2'), (1.99, 1, .12, .020, '#2f5a68'), (2.08, 1, .07, .028, '#c2913a'), (1.82, 2, .10, .026, '#e2ded0'), (1.93, 2, .06, .028, '#7a3a34'))):
        at = (qx, h0 + [.012, .174, .339][lvl], 1.815); s.m(CONC, c, .25); s.lathe([(0, 0), (rr, 0), (rr, h * .72), (rr * .45, h * .82), (rr * .42, h), (0, h)], 14, at=at); s.m(CONC, '#d9d6cc', .5); s.lathe([(rr * .46, h * .97), (rr * .48, h * 1.07), (0, h * 1.08)], 14, at=at)
    s.m(TIN, CHR, .25, .95); s.tube([(2.02, h0 + .350, 1.84), (2.08, h0 + .350, 1.80)], .006, 8); s.board((2.075, h0 + .352, 1.79), (2.095, h0 + .352, 1.805), .034, .010)
    # ---- paper on its holder, towel on a nail, bucket, the porcelain bulb socket with its cord
    s.m(TIN, CHR, .35, .9); s.tube([(3.095, y + .72, 2.78), (3.03, y + .72, 2.78), (3.03, y + .72, 2.91)], .0055, 8); s.m(CONC, '#e7e3d6', .9); s.lathe([(.018, 0), (.052, 0), (.052, .098), (.018, .098), (.018, 0)], 24, at=(3.03, y + .72, 2.797), R=RX(90))
    s.m(CONC, '#e2ded0', .92); s.rect((2.979, y + .57, 2.80), (0, 0, .09), (0, .15, 0), 3, 4)
    cloth(s, lambda u, v: V(2.36 + (u - .5) * .30 * (1 - .28 * math.exp(-v * 7)), y + 1.50 - v * .68 - .015 * abs(u - .5) * (v < .15), 1.766 + .020 * (1 + math.sin(u * 15 + .6)) * min(1, v * 3) + .006 * math.sin(u * 31 + v * 4) + .004), 20, 18, '#8d9f9b', kind='plain')
    s.m(TIN, '#8a8172', .6, .6); s.tube([(2.36, y + 1.52, 1.757), (2.36, y + 1.515, 1.79)], .004, 6)
    s.m(TIN, '#8c8e88', .5, .7, wear=.3, kind='rust'); s.lathe([(0, .012), (.098, .012), (.128, .25), (.135, .258), (.124, .262), (.096, .03), (0, .03)], 30, at=(1.48, y, 2.02)); s.tube([(1.352, y + .245, 2.02), (1.38, y + .34, 2.02), (1.48, y + .375, 2.02), (1.58, y + .34, 2.02), (1.608, y + .245, 2.02)], .004, 6)
    s.m(CONC, '#e6e2d4', .2); s.lathe([(0, 0), (.055, 0), (.052, .018), (.030, .03), (.026, .05), (0, .05)], 24, at=(1.95, y + 2.045, 1.86)); s.m(CONC, '#4a4438', .9); s.tube([(1.98, y + 2.07, 1.87), (2.035, y + 1.95, 1.885), (2.04, y + 1.55, 1.885)], .0022, 5); s.m(CONC, W_, .3); s.lathe([(0, 0), (.010, .004), (.006, .03), (0, .034)], 10, at=(2.04, y + 1.52, 1.885)); s.m(CONC, '#3a3630', .8); s.tube([(1.95, y + 2.095, 1.86), (1.95, y + 2.33, 1.86), (1.95, y + 2.34, 2.3)], .004, 5)
    s.model('plunger', (2.95, FL, 1.90), 0, 1, 500)
    # ---- the shower: tray with its rim and drain, rod and rings, a curtain that hangs in soft folds with a straight weighted hem (mildew climbing from it), two taps, the pipe and head, soap, a bottle, the brown run
    x0, x1, z0, z1 = 1.42, 3.085, 3.42, 4.185; s.m(CONC, '#d6d3c6', .22)
    s.board((x0, y + .05, z0), (x1, y + .05, z0), .07, .10, ch=.018, seg=8); s.board((x0, y + .05, z0), (x0, y + .05, z1), .07, .10, ch=.018, seg=6); s.board((x0, y + .016, (z0 + z1) / 2), (x1, y + .016, (z0 + z1) / 2), z1 - z0 - .05, .02, seg=8)
    s.m(TIN, '#55534b', .45, .9); s.lathe([(0, 0), (.045, 0), (.04, .004), (.012, .005), (0, .001)], 18, at=(2.75, y + .027, 3.95))
    s.m(TIN, CHR, .3, .9); s.tube([(1.31, y + 1.98, z0), (3.09, y + 1.98, z0)], .012, 10)
    folds = lambda u, v: z0 + (.030 + .030 * min(1, v * 1.6)) * math.sin(u * 30 + .5 * math.sin(u * 11)) + .012 * math.sin(u * 61 + 1.7) * v + .004 * math.sin(v * 9 + u * 7)
    span = lambda u: 1.43 + u * (.74 + .0)
    for v0, v1, c, nv in ((0, .60, '#b9cbc4', 14), (.60, .72, '#b5c6bd', 4), (.72, .80, '#adbcae', 3), (.80, .86, '#a3b09d', 2), (.86, .91, '#97a18a', 2), (.91, .95, '#899177', 2), (.95, .98, '#7a8064', 1), (.98, 1.0, '#6a7052', 1)):
        cloth(s, lambda u, v, v0=v0, v1=v1: V(span(u), y + 1.955 - (v0 + v * (v1 - v0)) * 1.82, folds(u, v0 + v * (v1 - v0))), 60, nv, c, kind='curtain')
    s.m(CONC, '#565a48', .8); s.tube([(span(i / 60), y + .137, folds(i / 60, 1)) for i in range(61)], .005, 5)
    s.m(TIN, CHR, .3, .9)
    for i in range(12):
        u = (i + .5) / 12; s.push((span(u), y + 1.977, z0), RZ(90) @ RX(r.uniform(-12, 12))); s.tube([(.019 * math.cos(a), 0, .019 * math.sin(a)) for a in np.linspace(0, 2 * np.pi, 13)], .0028, 4, caps=False); s.pop()
    for i, q in enumerate((3.70, 3.93)):
        s.m(TIN, CHR, .25, .95); s.lathe([(0, 0), (.032, 0), (.026, .014), (.012, .02), (.011, .045), (0, .047)], 16, at=(3.092, y + 1.08, q), R=RZ(90))
        for a in (0, 90): s.push((3.04, y + 1.08, q), RX(a + 25 * i)); s.tube([(0, -.032, 0), (0, .032, 0)], .0055, 6); s.pop()
    s.tube([(3.09, y + 1.20, 3.815), (3.07, y + 1.22, 3.815), (3.07, y + 1.95, 3.815), (2.97, y + 2.0, 3.815), (2.90, y + 1.95, 3.815)], .011, 10); s.tube([(3.09, y + 1.08, 3.70), (3.07, y + 1.09, 3.70), (3.07, y + 1.20, 3.815), (3.07, y + 1.09, 3.93), (3.09, y + 1.08, 3.93)], .010, 8); s.lathe([(.012, .035), (.052, .004), (.050, 0), (0, -.002)], 22, at=(2.895, y + 1.915, 3.815), R=RZ(-28))
    s.m(TIN, CHR, .35, .9); s.board((2.99, y + 1.33, 3.74), (2.99, y + 1.33, 3.90), .15, .006); s.tube([(2.915, y + 1.35, 3.74), (2.915, y + 1.35, 3.90)], .004, 6); s.m(CONC, '#a9b79a', .45); s.cushion((2.99, y + 1.352, 3.78), (.055, .028, .082), k=4, n=7); s.m(CONC, '#c9602f', .3); s.lathe([(0, 0), (.028, 0), (.030, .13), (.012, .155), (.012, .18), (0, .18)], 14, at=(3.0, y + 1.336, 3.875))
    for q, wdt, h, c in ((3.70, .022, .55, '#8a5c38'), (3.93, .034, .80, '#7d5232'), (3.815, .016, .35, '#94694a')):
        s.m(CONC, c, .25); P = np.array([[(3.0965, y + 1.05 - v * h, q + (u - .5) * wdt * (1 - .8 * v) + .006 * math.sin(v * 11)) for v in np.linspace(0, 1, 9)] for u in (0, .5, 1)]); s.grid(P, flip=True)
def fridge(s):
    """1950s, round shoulders: body with shelves; the door apart. Its own middle at (2.76, FL, 1.15), looking to -x"""
    x0, x1, z0, z1, h = 2.44, 3.08, .80, 1.50, 1.50; W = '#d9d2bd'; s.m(TIN, W, .5, .0, wear=.10, kind='rust'); T = .045
    s.board((2.80, FL + .06 + T / 2, z0), (2.80, FL + .06 + T / 2, z1), .56, T, seg=5); s.board((2.80, FL + h - T / 2, z0 + .03), (2.80, FL + h - T / 2, z1 - .03), .56, T, seg=5, ch=.02); [s.board((2.80, FL + .06, z), (2.80, FL + h - .02, z), .56, T, up=(0, 0, 1), seg=12, ch=.02) for z in (z0 + T / 2, z1 - T / 2)]; s.board((3.06, FL + .06, (z0 + z1) / 2), (3.06, FL + h, (z0 + z1) / 2), .68, .03, up=(1, 0, 0), seg=10)
    s.m(CONC, '#e6e6de', .4); s.rect((3.04, FL + .11, z1 - T), (0, 0, -(z1 - z0 - 2 * T)), (0, h - .16, 0), 5, 11) if False else s.rect((3.04, FL + .11, z0 + T), (0, 0, z1 - z0 - 2 * T), (0, h - .16, 0), 5, 11); s.m(TIN, '#b9bab4', .5, .8)
    for y in (.42, .74, 1.06):
        for i in range(9): z = z0 + .07 + i * .07; s.tube([(2.56, FL + y, z), (3.03, FL + y, z)], .003, 4, caps=False)
        s.tube([(2.56, FL + y, z0 + .05), (2.56, FL + y, z1 - .05)], .004, 5)
    s.m(CONC, '#2c2a28'); s.board((2.76, FL + .03, z0 + .05), (2.76, FL + .03, z1 - .05), .50, .06); [can(s, (2.66 + .08 * (i % 3), FL + .425, .98 + .075 * (i // 3))) for i in range(8)]; s.m(CONC, '#c8452f', .4); s.lathe([(0, 0), (.03, 0), (.032, .10), (.012, .15), (.012, .18), (0, .18)], 12, at=(2.70, FL + .745, .95)); s.m(CONC, '#d8b638', .4); s.lathe([(0, 0), (.026, 0), (.028, .11), (.010, .14), (.010, .17), (0, .17)], 12, at=(2.72, FL + .745, 1.04)); s.m(CONC, '#e9e6da', .5); s.board((2.72, FL + .745, 1.26), (2.72, FL + .96, 1.26), .09, .09, up=(1, 0, 0)); s.model('pot_enamel_01', (2.80, FL + 1.065, 1.13), 1, .8, 700); s.m(PLY, '#c79a5a'); s.board((2.72, FL + 1.075, 1.36), (2.92, FL + 1.075, 1.36), .14, .03)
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

def stack(s, x, y, z, n, seed, w=.125, d=.19):
    """paperbacks, swollen, none square to the next"""
    r = np.random.default_rng(seed)
    for i in range(n):
        h = r.uniform(.016, .038); ww, dd = w * r.uniform(.85, 1.15), d * r.uniform(.85, 1.1); a = r.uniform(-24, 24); s.push((x + r.normal(0, .008), y, z + r.normal(0, .008)), RY(a))
        s.m(CONC, ['#6e4a3c', '#3f5560', '#7b7052', '#8a3f34', '#4d5a44', '#a89a7a', '#2f3440', '#94764a'][r.integers(8)], .75); s.board((-ww / 2, .0015, 0), (ww / 2, .0015, 0), dd, .003); s.board((-ww / 2, h - .0015, 0), (ww / 2, h - .0015, 0), dd, .003); s.board((-ww / 2, h / 2, -dd / 2 + .0015), (ww / 2, h / 2, -dd / 2 + .0015), h - .006, .003, up=(0, 0, 1))
        s.m(CONC, '#bfb290', 1.0); s.board((-ww / 2 + .004, h / 2, .003), (ww / 2 - .004, h / 2, .003), dd - .012, h - .007); s.pop(); y += h
    return y
def jar(s, at, h=.12, rr=.038, fill='#6d6250', lid='#8d7a4c'):
    s.push(at); s.m(CONC, '#8fa29a', .08); s.lathe([(rr * .96, h * .55), (rr, h * .6), (rr, h * .86), (rr * .72, h * .93), (rr * .72, h)], 26); s.m(CONC, fill, .8); s.lathe([(0, .001), (rr * .97, .001), (rr * .99, h * .5), (rr * .6, h * .56), (0, h * .5)], 26); s.m(TIN, lid, .6, .7); s.lathe([(rr * .76, h * .98), (rr * .76, h * 1.07), (0, h * 1.08)], 26); s.pop()
def mug(s, at, col, R=None):
    s.push(at, R); s.m(CONC, col, .35); s.lathe([(0, 0), (.036, 0), (.041, .09), (.037, .09), (.032, .008), (0, .008)], 28); s.tube([(.038, .07, 0), (.062, .062, 0), (.062, .033, 0), (.036, .022, 0)], .006, 5); s.pop()
def shell_(s, at, k, seed):
    r = np.random.default_rng(seed); s.push(at, RY(r.uniform(0, 360)) @ RZ(r.normal(0, 8))); s.m(CONC, ['#cfc0a6', '#b59884', '#a89e8c', '#d6cdbb'][seed % 4], .45); s.lathe([(0, 0), (.6 * k, .12 * k), (k, .4 * k), (.72 * k, .72 * k), (.3 * k, .9 * k), (0, 1.0 * k)], 20, squash=(1.5, .9)); s.pop()

def life(s):
    """what one man leaves standing about, in handfuls"""
    r = np.random.default_rng(33); y = FL
    # ---- a shelf wall, waist high, between where he sleeps and where he sits
    z, x0, x1 = 1.86, -3.09, -1.80
    s.m(PLY, '#8a7a5c', 1.05); s.board(((x0 + x1) / 2, y, z - .12), ((x0 + x1) / 2, y + 1.08, z - .12), x1 - x0, .016, up=(0, 0, 1), seg=6)
    s.m(WOOD, '#8c8068', wear=.5)
    for x in (x0 + .03, -2.47, x1 - .02): s.board((x, y, z), (x, y + 1.08, z), .26, .03, up=(1, 0, 0), seg=5)
    for h in (.06, .42, .76): s.board((x0, y + h, z), (x1, y + h, z), .26, .022, seg=8)
    s.board((x0, y + 1.10, z - .012), (x1 + .03, y + 1.096, z - .008), .32, .032, seg=8)
    X_ = x0 + .12; a_, b_, c_, d_ = PIC['art']['books']
    for lvl, n0, n1 in ((.072, 0, .5), (.432, .45, .97)):          # rows of spines facing the bed
        u = n0; x = x0 + .07
        for k in range(14):
            w = r.uniform(.022, .044); h = r.uniform(.17, .25); du = w / .62 * (n1 - n0); du = min(du, n1 - u)
            if x + w > (-2.52 if lvl < .2 else -2.62) or du <= 0: break
            tilt = 0 if k < 11 else 9
            s.m(ART, None, .8); s.keep = True; zf = z + .10 + r.normal(0, .006); P = [(x, y + lvl, zf), (x + w - .002, y + lvl, zf), (x + w - .002 + tilt * .002, y + lvl + h, zf), (x + tilt * .002, y + lvl + h, zf)]; s.raw(P, [(0, 0, 1)] * 4, [(a_ + c_ * u, b_ + d_), (a_ + c_ * (u + du), b_ + d_), (a_ + c_ * (u + du), b_), (a_ + c_ * u, b_)], [(0, 1, 2), (0, 2, 3)]); s.keep = False
            s.m(CONC, '#b7ab8c', 1.0); s.board((x + w / 2, y + lvl, zf - .072), (x + w / 2, y + lvl + h - .004, zf - .072), w - .004, .14, up=(0, 0, 1)); x += w; u += du
    stack(s, -2.05, y + .432, z + .01, 4, 41); jar(s, (-2.25, y + .432, z + .02)); crate(s, (-2.12, y + .072, z + .01), 6, '#7d7a68', '#59604a', (.34, .20, .22))
    s.model('can_rusted', (-2.0, y + .775, z + .02), 1, 1, 400); mug(s, (-1.92, y + .775, z - .02), '#8f6a54')
    top = y + 1.115
    stack(s, -2.93, top, z - .02, 6, 42); jar(s, (-2.68, top, z - .04), .16, .045, '#6e5f44'); jar(s, (-2.57, top, z + .03), .09, .032, '#4e514c')
    s.push((-2.33, top, z - .03), RY(188) @ RX(-9)); s.m(TABLE, '#4b3522'); [s.board((-.085, q, 0), (.085, q, 0), .018, .02, up=(0, 0, 1)) for q in (.01, .205)]; [s.board((q, .0, 0), (q, .215, 0), .018, .02, up=(0, 0, 1)) for q in (-.085, .085)]; s.art('photo2', (0, .108, .004), .155, .18, rough=.4); s.pop()
    s.m(CONC, '#c9c0a4', .55); s.lathe([(0, 0), (.022, 0), (.02, .07), (.009, .074), (0, .072)], 10, at=(-2.14, top, z + .02)); shell_(s, (-1.98, top, z - .05), .055, 1); shell_(s, (-1.90, top, z + .06), .032, 2)
    s.art('notes', (-2.75, y + .93, z - .134), .10, .10, RY(180) @ RZ(5), bend=.02); s.art('photo0', (-2.22, y + .80, z - .134), .15, .15, RY(180) @ RZ(-4), bend=.02); s.art('mag2', (-2.02, y + .62, z - .134), .19, .25, RY(180) @ RZ(3), bend=.015)
    # ---- a sheet on a wire, half drawn
    wy = y + 2.06; s.m(TIN, '#6d665a', .6, .6); s.tube([(-3.1, wy + .03, 2.02), (-2.2, wy - .012, 2.02), (-1.45, wy + .03, 2.02)], .003, 4); s.tube([(-1.45, wy + .03, 2.02), (-1.45, 4.95 + .5, 2.02)], .002, 3)
    cloth(s, lambda u, v: V(-3.07 + u * (.56 - .14 * math.exp(-((v - .6) / .18) ** 2)), wy - .02 - v * (1.62 + .03 * math.sin(u * 11)), 2.02 + .055 * math.sin(u * 27 + v * 2) * (.45 + .55 * v) + .012 * math.sin(v * 17)), 24, 12, '#9c9276', kind='curtain')
    for i in range(6): s.m(TIN, '#6d665a', .6, .6); s.lathe([(.014, -.003), (.017, 0), (.014, .003)], 8, at=(-3.05 + i * .11, wy - .006, 2.02), R=RZ(90))
    # ---- clothes thrown over the chair by the table
    for k, (col, w, long) in enumerate((('#46586b', .30, .62), ('#8a7f66', .40, .44))):
        def drape(u, v, k=k, w=w, long=long):
            x = -2.76 + (u - .5) * w + k * .06; t = v - .45; zz = .12 - .185 - .02 * k + (.035 + .012 * k) * (1 if v > .45 else -1) * min(1, abs(t) * 9); yy = y + .80 + .02 * k - (abs(t) * long * 1.5 if t < 0 else t * long * 1.25) - .03 * max(0, abs(u - .5) - .3); return V(x + .02 * math.sin(v * 8 + u * 3 + k), yy, zz + .014 * math.sin(u * 17 + v * 5 + k * 2))
        cloth(s, drape, 10, 18, col, kind='cloth')
    # ---- what heaps up at the foot of the bed
    for i, (col, x, z_, rr) in enumerate((('#5f6a6e', -1.55, 2.32, .24), ('#a39a86', -1.40, 2.45, .19), ('#6e4c40', -1.52, 2.52, .15))):
        cloth(s, lambda u, v, x=x, z_=z_, rr=rr, i=i: V(x + (u - .5) * 2 * rr * (1 + .2 * math.sin(v * 9 + i)), y + .012 + .03 * i + max(0, 1 - ((u - .5) ** 2 + (v - .5) ** 2) * 4) * (.09 + .03 * math.sin(u * 13 + i) * math.sin(v * 11)) , z_ + (v - .5) * 2 * rr * .8 + .03 * math.sin(u * 7)), 9, 9, col, kind='cloth')
    # ---- by the couch: old newspapers, what was drunk, a fan
    yy = y
    for i in range(11): s.push((-2.86, yy, -1.30), RY(r.uniform(-14, 14))); s.m(ART, ['#b4ac96', '#a8a08a', '#bdb49c'][i % 3], 1.0); s.board((-.15, .006, 0), (.15, .006, 0), .21, .011); s.pop(); yy += .0118
    s.art('mag', (-2.86, yy + .002, -1.30), .21, .28, RY(33) @ RX(-90))
    for i, (x, z_, c) in enumerate(((-2.62, -1.12, '#5a3b1c'), (-2.55, -1.22, '#3f5a3a'), (-2.45, -1.08, '#5a3b1c'))): bottle(s, (x, y + .012, z_), c)
    bottle(s, (-1.66, y + .365, -1.80), '#3f5a3a'); s.m(TIN, '#7d7a70', .6, .7); s.lathe([(0, 0), (.055, 0), (.066, .02), (.058, .022), (.048, .008), (0, .008)], 14, at=(-2.05, y + .365, -1.82))
    s.push((-2.80, y, -.95), RY(52)); s.m(CONC, '#8f8a78', .5); s.lathe([(0, 0), (.15, 0), (.14, .03), (.04, .05), (.018, .06), (.018, .50), (.03, .52), (0, .53)], 16); s.lathe([(0, -.05), (.07, -.04), (.075, .06), (0, .07)], 14, at=(0, .60, -.05), R=RX(90)); s.m(TIN, '#77746a', .6, .7)
    for rr, zz in ((.20, .02), (.20, .09), (.12, .11), (.055, .115)): s.tube([(rr * math.cos(a), .60 + rr * math.sin(a), zz) for a in np.linspace(0, 6.2832, 29)], .0028, 4)
    for k in range(16): a = k / 16 * 6.2832; s.tube([(.03 * math.cos(a), .60 + .03 * math.sin(a), .118), (.20 * math.cos(a), .60 + .20 * math.sin(a), .09), (.20 * math.cos(a), .60 + .20 * math.sin(a), .02)], .0016, 3, caps=False)
    s.m(TIN, '#6f8a86', .5, .4, wear=.3, kind='rust')
    for k in range(3): a = k * 2.0944 + .4; P = np.array([[V((.03 + .14 * u) * math.cos(a + v * .9 * (.3 + u)), .60 + (.03 + .14 * u) * math.sin(a + v * .9 * (.3 + u)), .045 + .03 * v) for v in np.linspace(0, 1, 5)] for u in np.linspace(0, 1, 5)]); s.grid(P, two=True)
    s.pop(); s.m(CONC, '#22211f', .8); s.tube([(-2.84, y + .008, -.92), (-3.02, y + .008, -.80), (-3.08, y + .01, -.50), (-3.09, y + .30, -.45)], .005, 4)
    # ---- by the door: hooks and what hangs on them, what is kicked off under them
    hz = -4.19
    s.m(WOOD, '#74654c', wear=.5); s.board((1.98, y + 1.66, hz + .012), (2.86, y + 1.655, hz + .012), .10, .02, up=(0, 0, 1), seg=3)
    s.m(TIN, '#6d665a', .6, .7)
    for x in (2.08, 2.34, 2.62, 2.78): s.tube([(x, y + 1.66, hz + .02), (x, y + 1.65, hz + .07), (x, y + 1.69, hz + .085)], .006, 5)
    garment(s, 2.14, y + 1.62, hz + .085, '#9a8440', w=.46, h=.82, ax='x', kind='plain', seed=51); garment(s, 2.66, y + 1.63, hz + .07, '#4a5560', w=.36, h=.66, ax='x', kind='plain', seed=52)
    s.push((2.36, y + 1.665, hz + .11), RX(62)); s.m(CLOTH, '#6b6450'); s.cushion((0, .0, 0), (.20, .10, .20), k=2.2, n=8); s.board((0, -.035, .08), (0, -.035, .18), .13, .008); s.pop()
    s.m(TIN, '#8d7a4c', .5, .8); [s.board((2.78 + q, y + 1.645, hz + .082), (2.78 + q * 2.4, y + 1.57, hz + .082), .010, .003, up=(0, 0, 1)) for q in (-.008, .006, .016)]
    s.m(CONC, '#5d4c38', 1.1); s.board((1.02, y + .006, -3.88), (1.70, y + .006, -3.87), .42, .012, seg=5)          # a mat, mostly sand now
    s.m(SAND, '#9b8d70', 1.0); s.board((1.10, y + .0135, -3.93), (1.60, y + .0135, -3.90), .24, .001)
    s.model('rubber_boots', (2.12, y, -3.98), 3.4, .95, 700, only='boots_l|boots_r')
    for q, (x, z_, a) in enumerate(((2.46, -3.86, 14), (2.60, -3.90, -8), (.62, -3.95, 70), (.70, -3.82, 112))): s.push((x, y, z_), RY(a)); s.m(CONC, ['#3f5a66', '#3f5a66', '#6b4a38', '#6b4a38'][q], .9); s.cushion((0, .012, 0), (.10, .024, .26), k=2.6, n=6); s.m(CONC, '#2b2926', .8); s.tube([(-.038, .022, .02), (0, .055, .065), (.038, .022, .02)], .006, 4); s.pop()
    s.push((2.30, y, -3.74), RY(-24)); s.m(CONC, '#59684e', .6); s.board((-.19, .085, 0), (.19, .085, 0), .19, .17, ch=.018, seg=2); s.m(CONC, '#8a9078', .6); s.board((-.195, .195, 0), (.195, .195, 0), .20, .05, ch=.02, seg=2); s.m(TIN, '#8a8a84', .5, .8); s.tube([(-.07, .22, 0), (-.05, .26, 0), (.05, .26, 0), (.07, .22, 0)], .008, 5); s.board((-.015, .17, .10), (.015, .17, .10), .05, .006, up=(0, 0, 1)); s.pop()
    s.model('wooden_bucket_01', (2.80, y, -3.90), 1.0, .72, 500); rodfish(s, (2.82, y + .1, -3.92), (3.04, y + 1.95, -4.10), '#54504a')
    # ---- left of the door: a crate with what came in the post, a coil of line on a nail
    s.model('plastic_crate_02', (.22, y, -3.93), .3, .9, 600)
    for i in range(7): s.art('bill', (.20 + r.normal(0, .035), y + .262 + i * .004, -3.93 + r.normal(0, .03)), .15, .21, RY(r.uniform(-40, 40)) @ RX(-90))
    mug(s, (.38, y + .27, -3.88), '#6f7a72')
    s.m(CLOTH, '#9d9478', 1.0); s.tube([(.45 + (.15 - .004 * k) * math.cos(a) + .004 * k, y + 1.35 + (.17 - .005 * k) * math.sin(a) - .02 * (1 - math.sin(a)), hz + .02 + .006 * k) for k in range(6) for a in np.linspace(1.57, 7.85, 16, endpoint=False)], .007, 4)
    s.m(TIN, '#5a4a3a', .8, .6); s.tube([(.45, y + 1.52, hz), (.45, y + 1.53, hz + .06)], .006, 4)
    # ---- sills: what gets put down there and stays
    for i, (x, z_) in enumerate(((-2.30, -4.19), (-2.19, -4.185), (-2.08, -4.19))): shell_(s, (x, y + .952, z_), .030 + .008 * i, 3 + i)
    jar(s, (-.62, y + .952, -4.18), .11, .036); mug(s, (-.82, y + .952, -4.18), '#a8a08c'); bottle(s, (-1.22, y + .952, -4.19), '#3d5f66')
    for z_, k in ((-2.62, 6), (-2.48, 7), (.62, 8)): shell_(s, (-3.075, y + .952, z_), .034, k)
    jar(s, (-3.07, y + .952, -2.08), .10, .034, '#55504a'); s.model('can_rusted', (-3.07, y + .952, 1.22), 2, 1.1, 300)
    for k in range(14): a = r.uniform(0, 6.3); tip = V(-3.07 + .06 * math.cos(a), y + 1.07 + r.uniform(0, .10), 1.22 + .06 * math.sin(a)); s.m(WOOD, '#5b6238', 1.1); s.tube([(-3.07, y + 1.05, 1.22), tip], .003, 3, caps=False); s.m(CLOTH, ['#5c6b3a', '#6e7a44', '#4f5c34'][k % 3], 1.0); s.cushion(tip, (.05, .010, .03), R=RY(math.degrees(a)) @ RZ(r.normal(0, 25)), k=2, n=4)
    # ---- over the stove: a rail with the pans; mugs under the shelf; what is on the counter
    s.m(TIN, '#77705f', .6, .7); s.tube([(3.06, y + 1.78, -.62), (3.06, y + 1.775, .26)], .009, 6)
    for z_, rr, c, m_ in ((-.48, .135, '#2f2c28', .5), (-.14, .105, '#6b5a44', .7), (.13, .085, '#77787a', .8)):
        s.tube([(3.06, y + 1.78, z_), (3.045, y + 1.745, z_), (3.05, y + 1.72, z_)], .004, 4); s.m(TIN, c, .55, m_); s.tube([(3.045, y + 1.72, z_), (3.04, y + 1.72 - rr * 1.15, z_)], .010, 6); cy = y + 1.72 - rr * 1.15 - rr; s.lathe([(0, .0), (rr * .82, .0), (rr, .045), (rr * .93, .045), (rr * .78, .008), (0, .008)], 18, at=(3.07, cy, z_), R=RZ(90))
        s.m(TIN, '#77705f', .6, .7)
    for i, z_ in enumerate((-2.78, -2.60, -2.42, -2.22)): s.m(TIN, '#77705f', .6, .7); s.tube([(2.93, y + 1.508, z_), (2.93, y + 1.485, z_), (2.91, y + 1.47, z_)], .003, 4); mug(s, (2.91, y + 1.395, z_ + .038), ['#a8a08c', '#5f7280', '#8a5a44', '#c2bba6'][i], RY(90) @ RZ(8 * (i % 2)))
    top = y + .932
    s.push((3.04, top, -.90), RZ(-7)); s.m(WOOD, '#94805c', wear=.3); s.board((0, 0, 0), (0, .30, 0), .20, .022, up=(1, 0, 0), ch=.008, seg=3); s.pop()
    s.m(CONC, '#c6c2b4', .95); s.lathe([(.02, 0), (.058, 0), (.058, .27), (.02, .27)], 18, at=(3.0, top, -2.32)); s.m(TIN, '#77705f', .6, .7); s.tube([(3.0, top, -2.32), (3.0, top + .31, -2.32)], .008, 5); s.lathe([(0, .004), (.07, .004), (.07, 0)], 14, at=(3.0, top, -2.32))
    jar(s, (2.96, top, -2.92), .19, .055, '#b8ae8c'); jar(s, (2.82, top, -2.90), .14, .045, '#4a3426'); jar(s, (2.98, top, -2.74), .11, .038, '#8a7040')
    s.m(CONC, '#9a8a3e', 1.1); s.board((2.50, top + .012, -1.04), (2.58, top + .012, -1.03), .055, .024, ch=.006)
    cloth(s, lambda u, v: V(2.44 - .006 + (.10 * (v - .45) if v > .45 else -.004), top + .014 - (0 if v > .45 else (.45 - v) * .55) + .006 * math.sin(u * 9), -1.95 + u * .30 + .02 * math.sin(v * 7)), 9, 10, '#8c6a5a', kind='plain')
    s.m(CONC, '#6b7276', .5); s.lathe([(0, 0), (.13, 0), (.17, .40), (.178, .41), (.165, .41), (.125, .012), (0, .012)], 14, at=(2.78, y, .62))
    for i in range(6): s.m(ART, ['#b4ac96', '#8a8a80', '#b59a70'][i % 3], 1.0); s.cushion((2.78 + r.normal(0, .06), y + .40 + r.uniform(-.03, .03), .62 + r.normal(0, .06)), (.09, .06, .08), R=RY(r.uniform(0, 180)) @ RZ(r.normal(0, 30)), k=2.5, n=5)
    # ---- under the bed and beside it
    s.model('cardboard_box_01', (-2.0, y, 2.55), .2, (1.0, .62, 1.0), 300); s.model('vintage_suitcase', (-1.90, y + .012, 3.35), 1.62, .75, 900, only='case_01')
    stack(s, -1.14, y, 3.55, 9, 43); stack(s, -1.02, y, 3.30, 4, 44); stack(s, -2.93, y, -3.20, 7, 45); stack(s, -3.02, y, -2.98, 3, 46)
