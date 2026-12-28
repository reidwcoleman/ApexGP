"""Under the house, the lot, the dock; and the plain house one sees from far"""
from things import *
def ground_y(z): return 0 if z > -9 else -1.30 * min(1, (-9 - z) / 8.0) ** 1.15      # (the bank of KEYS.md: 1.30 m down over 8 m)
def slab(s):
    s.m(CONC, '#9a9284', wear=.4); f = lambda P: P + np.stack([0 * P[..., 0], .004 * np.sin(P[..., 0] * 2) * np.cos(P[..., 2] * 1.3), 0 * P[..., 0]], 2); s.rect((-3.45, .035, 4.65), (6.9, 0, 0), (0, 0, -11.7), 30, 46, f=f); s.rect((-3.45, -.1, 4.65), (6.9, 0, 0), (0, .135, 0), 8, 1); s.rect((3.45, -.1, 4.65), (0, 0, -11.7), (0, .135, 0), 8, 1); s.rect((3.45, -.1, -7.05), (-6.9, 0, 0), (0, .135, 0), 8, 1); s.rect((-3.45, -.1, -7.05), (0, 0, 11.7), (0, .135, 0), 8, 1)
def trap(s, at, yaw, k=1.):
    """a stone crab trap: a crate of slats with a hole in its lid"""
    s.push(at, RY(yaw), k); s.m(WOOD, ['#7c7466', '#8b8272', '#6b665b'][rng.integers(3)], wear=.5); w = .40
    for y in np.linspace(.03, .30, 6):
        for sg in (-1, 1): s.board((-w / 2, y, sg * w / 2), (w / 2, y, sg * w / 2), .040, .009, up=(0, 0, 1), ends=False, ch=.001); s.board((sg * w / 2, y, -w / 2), (sg * w / 2, y, w / 2), .040, .009, up=(1, 0, 0), ends=False, ch=.001)
    for x in np.linspace(-w / 2 + .03, w / 2 - .03, 6): s.board((x, .325, -w / 2), (x, .325, w / 2 if abs(x) > .08 else -.07), .045, .009, ends=False, ch=.001)
    for x in (-1, 1):
        for z in (-1, 1): s.board((x * (w / 2 - .02), 0, z * (w / 2 - .02)), (x * (w / 2 - .02), .325, z * (w / 2 - .02)), .03, .03, up=(0, 0, 1), ends=False)
    s.m(CONC, '#8f8a80'); s.board((-w / 2 + .02, .035, 0), (w / 2 - .02, .035, 0), w - .05, .05); s.m(TIN, '#4b4a46', .9); s.lathe([(.045, .33), (.055, .33), (.055, .338), (.045, .338)], 12); s.pop()
def buoy(s, at, c, R=None): s.push(at, R); s.m(CONC, c, .9); s.lathe([(0, 0), (.05, .01), (.07, .05), (.07, .16), (.05, .20), (0, .21)], 12); s.m(CONC, '#e8e4d6', .9); s.lathe([(.0715, .08), (.0715, .12)], 12); s.pop()
def rope(s, pts, r=.006, col='#c9bf9f', n=20):
    P = np.array(pts, float); t = np.linspace(0, len(P) - 1, n); Q = np.stack([np.interp(t, range(len(P)), P[:, i]) for i in range(3)], 1); s.m(CLOTH, col); s.tube(Q, r, 5, caps=False)
def hull(s, L_, W, H_, col, inside, rust=0):
    """a flat boat of tin or glass: three bent sheets and a bow that rises; length along +z, its keel at y = 0"""
    n = 26; Zs = np.linspace(-L_ / 2, L_ / 2, n); sec = [(0, 0), (.62, .015), (.80, .06), (.93, .55), (1.0, 1.0)]
    def at(z, k): f = max(0, (z / L_ + .5 - .62) / .38); w = W / 2 * (1 - .62 * f ** 2.0); up = .30 * f ** 2.2; x, y = sec[k]; return V(x * w, y * H_ + up * (1 - .35 * y), z)
    for sg in (-1, 1):
        P = np.array([[at(z, k) * V(sg, 1, 1) for k in range(5)] for z in Zs]); N = None; s.m(TIN, col, .55, .15, wear=rust, kind='rust'); s.grid(P, flip=sg < 0); s.m(TIN, inside, .7, .15, wear=rust * .8, kind='rust'); s.grid(P * V(.97, 1, .995) + V(0, .015, 0), flip=sg > 0); s.m(TIN, '#a7a79f', .6, .5); s.tube([P[i, 4] for i in range(n)], .014, 6)
    for e, z in ((0, -L_ / 2), (n - 1, L_ / 2)): a = [at(z, k) for k in range(5)]; pts = [p * V(-1, 1, 1) for p in a[::-1]] + a[1:]; m = np.mean(pts, 0); s.m(TIN, col, .55, .15, wear=rust, kind='rust'); q = np.array(pts + [m]); f = np.array([(i, i + 1, len(pts)) for i in range(len(pts) - 1)]); nn = np.cross(q[f[2][1]] - q[f[2][0]], q[f[2][2]] - q[f[2][0]]); f = f if (nn[2] > 0) == (e > 0) else f[:, ::-1]; s.raw(q, [(0, 0, 1 if e else -1)] * len(q), q[:, :2], f); s.raw(q - V(0, 0, .01 if e else -.01), [(0, 0, -1 if e else 1)] * len(q), q[:, :2], f[:, ::-1])
def outboard(s, at, yaw, tilt=0, col='#3f5f6d'):
    s.push(at, RY(yaw) @ RX(tilt)); s.m(TIN, col, .45, .0, wear=.30, kind='rust'); s.cushion((0, .52, 0), (.25, .30, .42), k=4, n=10); s.m(CONC, '#e6e2d4', .5); s.board((-.128, .50, -.15), (-.128, .50, .15), .05, .003, up=(-1, 0, 0)); s.board((.128, .50, -.15), (.128, .50, .15), .05, .003, up=(1, 0, 0)); s.m(TIN, '#55595c', .6, .5, wear=.4, kind='rust'); s.board((0, -.25, 0), (0, .38, 0), .10, .15, up=(0, 0, 1), ch=.03, seg=3); s.board((0, -.24, -.20), (0, -.24, .13), .16, .012); s.lathe([(0, -.22), (.03, -.20), (.045, -.08), (.045, .08), (.02, .18), (0, .19)], 12, at=(0, -.38, 0), R=RX(90)); s.board((0, -.60, .02), (0, -.40, .02), .014, .16, up=(1, 0, 0)) if False else s.board((0, -.58, .0), (0, -.38, .0), .13, .012, up=(1, 0, 0))
    for i in range(3): s.push((0, -.38, -.24), RZ(i * 120) @ RY(0)); s.board((0, .02, 0), (0, .12, .02), .075, .006, up=(.5, 0, 1)); s.pop()
    s.board((-.11, .20, .16), (.11, .20, .16), .16, .03, up=(0, 0, 1)); s.tube([(0, .42, .18), (.02, .45, .55)], .014, 7); s.m(CONC, '#222'  '222', .8); s.tube([(.02, .45, .55), (.025, .452, .68)], .02, 8); s.pop()
def under(s):
    # reel table, chairs, hammock, bulb, freezer, traps, tools, tank
    s.push((-.35, .04, -5.0)); s.m(PLY, '#95805f', 1.1); [s.lathe([(0, y), (.55, y), (.55, y + .04), (0, y + .04)], 26) for y in (0, .62)]; s.lathe([(.22, .04), (.22, .62)], 16); s.m(TIN, '#6d5b48', .8, .6); [s.lathe([(0, .66), (.02, .66), (.02, .672), (0, .672)], 8, at=(.32 * math.cos(a), 0, .32 * math.sin(a))) for a in (0, 2.1, 4.2)]; s.pop()
    for x, z in ((-.55, -5.15), (-.25, -4.78), (-.05, -5.2)): can(s, (x, .70, z))
    can(s, (-.62, .735, -4.8), RZ(90) @ RY(70), .3); s.m(CONC, '#8a3a2c', .5); s.lathe([(0, 0), (.06, 0), (.065, .03), (.056, .03), (.05, .008), (0, .008)], 14, at=(-.32, .70, -5.32))
    s.model('plastic_monobloc_chair_01', (.62, .04, -5.25), -1.9, .95, 1600, tint=(.92, .90, .82)); s.model('plastic_monobloc_chair_01', (-1.35, .04, -4.55), 1.3, .95, 1600, tint=(.86, .88, .84)); crate(s, (.35, .04, -4.05), 24); s.model('barrel_03', (-2.45, .035, 3.6), .4, 1, None); s.model('metal_tool_chest', (2.4, .62, 3.75), math.pi, 1, 2600, skip=('handle',)); s.m(WOOD, GREY, wear=.4); s.board((1.55, .60, 3.75), (2.95, .60, 3.75), .55, .045, seg=6); [s.board((x, .03, z), (x, .58, z), .09, .09, up=(0, 0, 1)) for x in (1.62, 2.88) for z in (3.55, 3.95)]; s.m(PLY, '#9a8463'); s.board((1.6, .22, 3.75), (2.9, .22, 3.75), .5, .02, seg=4); s.model('metal_jerrycan', (1.95, .24, 3.72), .3, 1, 1300); s.model('can_rusted', (2.35, .24, 3.7), 0, 1.3, 400); s.model('can_rusted', (2.52, .24, 3.8), 2, 1.1, 400); s.model('wooden_bucket_01', (1.25, .035, 3.55), .5, .75, 1200)
    s.push((-2.35, .035, -.35)); s.m(TIN, '#cfccc0', .6, .0, wear=.30, kind='rust'); s.board((0, .42, -.62), (0, .42, .62), .66, .78, ch=.03, seg=7); s.board((0, .845, -.64), (0, .845, .64), .69, .07, ch=.025, seg=7); s.m(CONC, '#38352f'); s.board((0, .02, -.6), (0, .02, .6), .6, .05); s.m(TIN, '#8d8c86', .5, .8); s.board((.355, .80, -.05), (.355, .80, .05), .02, .05, up=(1, 0, 0)); s.pop()       # chest freezer
    s.model('plastic_crate_02', (-2.4, .92, -.75), .2, 1, 1300); s.model('garden_hose_wall_mounted_01', (2.98, 1.35, -1.23), 0, 1, 2200)
    for i, (x, y, z, w) in enumerate([(-2.55, .035, 1.0, 4), (-2.10, .035, 1.05, -6), (-2.55, .375, 1.02, 9), (-2.12, .375, 1.0, -3), (-2.35, .715, 1.05, 17), (-2.5, .035, 1.55, 0), (-2.05, .035, 1.6, 12), (-2.5, .375, 1.55, -8)]): trap(s, (x, y, z), w)
    for i, (x, y, z) in enumerate([(-2.2, .42, 1.55), (-2.05, .40, 1.66), (-2.28, 1.10, 1.1)]): buoy(s, (x, y, z), ['#d9722e', '#e8d23c', '#d9722e'][i], RX(70) @ RZ(i * 50))
    s.model('old_tyre', (2.62, .33, 2.55), 1.35, 1.05, 1100, R=RY(80) @ RX(-10)); s.model('old_tyre', (2.40, .33, 2.45), 1.35, 1.05, 1100, R=RY(78) @ RX(-14)); s.model('rusted_wheel_rim_01', (2.15, .12, 2.7), 0, 1.0, 1500, R=RX(-78)); s.model('propane_tank', (3.62, .0, 2.6), .7, 1.55, 1400, tint=(.0, .0, .0)) if False else None
    s.push((3.55, 0, 2.9)); s.m(TIN, '#c9c6bb', .55, .0, wear=.35, kind='rust'); s.lathe([(0, .05), (.15, .06), (.185, .13), (.185, 1.05), (.15, 1.15), (.06, 1.19), (0, 1.19)], 20); s.lathe([(.12, 1.16), (.125, 1.16), (.125, 1.32), (.12, 1.32)], 18, a0=30, a1=330); s.m(TIN, '#a08a55', .5, .8); s.lathe([(0, 1.19), (.03, 1.19), (.03, 1.27), (0, 1.28)], 8); s.m(CONC, '#9a9488'); s.lathe([(.0, 0), (.24, 0), (.24, .05), (0, .05)], 14); s.pop(); rope(s, [(3.55, 1.25, 2.9), (3.35, 1.4, 2.75), (3.1, 1.9, 2.2), (2.75, 2.2, 2.1)], .007, '#9c8d6a', 14)
    s.model('wooden_ladder', (-.75, .04, 3.8), .2, 1.15, 1700); s.model('cardboard_box_01', (.55, .04, 3.7), .5, 1.2, 1500); s.model('wooden_crate_01', (.1, .04, 3.0), 1.4, 1, 1200)
    for i in range(4): rodfish(s, (3.02 - .3 - i * .09, .1, 1.30), (3.02 - .3 - i * .09 + .05, 2.25, 1.24 + .02 * i), ['#3b3f44', '#6d2f24', '#2d4a55', '#54504a'][i])
    outboard(s, (1.35, .93, 1.95), 60); s.m(WOOD, '#94886f', wear=.4); [s.board((1.35 + a, .02, 1.95 + b), (1.35 + a * .35, .98, 1.95 + b * .35), .08, .035, up=(0, 0, 1)) for a, b in ((-.32, -.25), (.32, -.25), (-.32, .25), (.32, .25))]; s.board((1.10, 1.02, 1.95), (1.60, 1.02, 1.95), .22, .045)
    # hammock between two stilts at the water side, sagging
    A, B = V(-2.86, 1.75, -6.4), V(-.0, 1.72, -4.3)
    def hm(u, v): d = (B - A); p = A + d * (.10 + .80 * u); w = .52 * math.sin(math.pi * u) ** .8; n = unit(np.cross(d, V(0, 1, 0))); q = (v - .5); return p + n * q * w * 1.25 - V(0, 1, 0) * (1.02 * 4 * u * (1 - u) * .82 - .42 * (2 * q) ** 2 * w * .75) + V(0, .008 * math.sin(v * 40), 0)
    cloth(s, hm, 26, 12, '#b9905a', kind='cloth')
    for e, P in ((0, A), (1, B)):
        for v in np.linspace(0, 1, 7): rope(s, [P, hm(e, v)], .003, '#cfc4a4', 4)
    x = -.35; s.m(CONC, '#2c2a27'); s.tube([(x, FL - .28, -4.9), (x, FL - .50, -4.9)], .005, 5); s.lathe([(0, -.05), (.02, -.05), (.02, 0), (0, 0)], 10, at=(x, FL - .48, -4.9))
def yard(s):
    """the things a tidy man would have taken to the dump, and the rest of the lot"""
    # skiff on blocks under its tarp, at the south-west side
    s.push((-5.75, .36, 1.4), RY(4)); hull(s, 4.6, 1.75, .55, '#b9c2bd', '#8d938e', .30); s.m(CONC, '#9a9488'); [s.board((-.6, -.27, z), (.6, -.27, z), .2, .20, seg=3) for z in (-1.3, 1.2)]; s.m(WOOD, GREY); [s.board((-.7, -.09, z), (.7, -.09, z), .12, .12, seg=3) for z in (-1.3, 1.2)]
    def tp(u, v): z = -2.46 + u * 3.74; q = (v - .5) * 2; r = abs(q); end = min(1, u / .13) ** .7; ridge = (.95 - .10 * math.sin(u * 9) ** 2 - .12 * u) * end + (.30 if u < .001 else .50) * (1 - end); x = q * 1.16; y = ridge * (1 - r ** 1.5) + (.48 + .16 * max(0, u - .6)) * r ** 1.5 if r < .80 else (.60 + .10 * max(0, u - .6)) - (r - .80) * 2.3; x = min(1, r / .80) * .95 * math.copysign(1, q) + .03 * math.sin(z * 9) * r; return V(x, y + .012 * math.sin(z * 13 + q * 4), z)
    s.m(CLOTH, '#6b7f6a', .9, wear=.35, kind='tarp'); P = np.array([[tp(i / 30, j / 24) for j in range(25)] for i in range(31)]); s.grid(P, two=True); rope(s, [(-1.0, .55, -1.2), (-.6, .93, -1.2), (.6, .93, -1.15), (1.0, .55, -1.2)], .006); rope(s, [(-1.0, .55, .3), (-.6, .90, .3), (.6, .88, .35), (1.0, .55, .3)], .006); s.pop()
    # laundry: from the corner stilt to a post
    A, B = V(-3.15, 2.18, -6.6), V(-7.3, 2.10, -8.6); s.m(WOOD, GREY); s.board((-7.3, -.2, -8.6), (-7.33, 2.25, -8.62), .09, .09, up=(0, 0, 1), seg=6); f = lambda t: A + (B - A) * t - V(0, .22 * 4 * t * (1 - t), 0); rope(s, [f(t) for t in np.linspace(0, 1, 14)], .003, '#dcd8cc', 26)
    # fire pit, chairs, logs, cooler; tyres, spare trap stack, buoys on the fence
    s.model('stone_fire_pit', (.1, .06, -12.0 + 1.2), .5, 1.05, 2200) if False else s.model('stone_fire_pit', (.3, ground_y(-10.9) + .08, -10.9), .5, 1.0, 2200); s.model('plastic_monobloc_chair_01', (-1.05, ground_y(-10.4) - .01, -10.4), 2.0, .95, 1600, tint=(.90, .90, .84)); s.model('plastic_monobloc_chair_01', (1.45, ground_y(-10.1) - .01, -10.1), -2.5, .95, 1600, tint=(.62, .78, .74)); s.model('wooden_crate_01', (.75, ground_y(-9.4), -9.45), .3, 1, 1200); can(s, (.72, ground_y(-9.4) + .345, -9.4)); can(s, (-.62, ground_y(-10.9) + .03, -10.6), RZ(90) @ RY(20), .4); can(s, (.95, ground_y(-11.6) + .03, -11.5), RZ(90) @ RY(120), .3); crate(s, (-1.9, ground_y(-9.9), -9.9), -30, '#3f7f9a', '#e2e0d6', (.52, .32, .32))
    for x, z, w, k in ((2.1, -9.0, 5, 1), (2.6, -9.05, -12, 1), (2.35, -8.95, 9, 1)): trap(s, (x, ground_y(z) + (.34 if w == 9 else 0), z), w)
    s.model('Barrel_01', (5.25, 0, 3.2), 1, 1, None, tint=(.55, .5, .45)); s.model('trashbag', (4.85, 0, 3.75), .5, 1, 1600); s.model('trashbag', (5.3, 0, 4.0), 2.1, .9, 1600)
def fence(s):
    """chain link on two sides, a gate that has not moved for years, letter box"""
    pass
def always(s):
    # letter box, house number, dish, meter, bait sign
    s.m(WOOD, GREY, wear=.4); s.board((4.7, -.3, 13.9), (4.66, 1.08, 13.92), .10, .10, up=(0, 0, 1), seg=5); s.push((4.66, 1.10, 13.92), RZ(4) @ RY(0)); s.m(TIN, '#8e9290', .7, .4, wear=.45, kind='rust'); n = 13; th = np.linspace(0, math.pi, n); pr = [(-.085, 0), (-.085, .12)] + [(-.085 * math.cos(t), .12 + .085 * math.sin(t)) for t in th[1:-1]] + [(.085, .12), (.085, 0)]; P = np.array([[(x, y, z) for z in (-.24, .24)] for x, y in pr]); s.grid(P, flip=False, two=True); m = len(pr)
    for z, k in ((-.24, -1), (.24, 1)): q = np.array([(x, y, z) for x, y in pr] + [(0, .08, z)]); f = np.array([(i, i + 1, m) for i in range(m - 1)]); s.raw(q, [(0, 0, k)] * (m + 1), q[:, :2], f if k < 0 else f[:, ::-1])
    s.board((-.085, .0, 0), (.085, .0, 0), .48, .006); s.m(CONC, '#b5342e', .6); s.board((.092, .10, .10), (.092, .22, .13), .03, .004, up=(1, 0, 0)); s.art('mailbox', (-.0865, .10, 0), .20, .08, RY(-90)); s.art('mailbox', (.0865, .10, -.08), .20, .08, RY(90)); s.pop()
    s.push((2.95, 6.02, 4.85), RY(145) @ RX(-38)); s.m(TIN, '#b9b6ab', .7, .1, wear=.30, kind='rust'); P = np.array([[(.38 * r * math.cos(t), .38 * r * math.sin(t), .11 * r * r) for t in np.linspace(0, 2 * np.pi, 22)] for r in np.linspace(.02, 1, 7)]); s.grid(P, two=True); s.m(TIN, '#77736a', .7, .5); s.tube([(0, -.36, .1), (0, -.12, .42)], .010, 6); s.board((0, -.13, .38), (0, -.09, .47), .05, .05, up=(0, 1, 0)); s.pop(); s.m(TIN, '#77736a', .7, .5, wear=.5, kind='rust'); s.tube([(2.95, 6.02, 4.83), (2.97, 5.75, 4.72), (2.97, 5.55, 4.45)], .02, 8)
    s.push((-3.30, 4.55, 3.95), RY(-90)); s.m(TIN, '#9b9d98', .7, .4, wear=.2, kind='rust'); s.board((0, -.22, .06), (0, .22, .06), .26, .12, up=(0, 0, 1), ch=.01); s.m(CONC, '#b9c4c0', .1); s.lathe([(0, .19), (.07, .18), (.085, .12), (.085, 0)], 16, R=RX(90)); s.m(TIN, '#9b9d98', .7, .4); s.tube([(0, .22, .05), (0, 1.0, .05)], .02, 8); s.pop()
    s.art('mailbox', (2.72, FL + 1.72, Z0 - .05), .30, .12, RY(180)); s.model('industrial_wall_lamp', (2.12, FL + 2.0, Z0 - .03), math.pi, .8, 1500) if False else None
    s.model('lifebuoy', (-3.02, FL + 1.35, Z0 - .13), math.pi, .95, 1500); s.model('painted_wooden_bench', (-1.95, FL - .02, -4.72), math.pi, (1.05, .9, .95), None); can(s, (-1.5, FL + .37, -4.75)); s.model('potted_plant_04', (.35, FL, -4.62), 0, 1.4, 1500); s.model('rubber_boots', (.62, FL, -4.62), 2.8, .95, 1500, only='boots_dirty_l|boots_dirt_r'); rodfish(s, (2.25, FL + .02, -4.6), (2.45, FL + 2.15, -4.40), '#2d4a55'); s.model('plastic_crate_02', (2.75, FL, -4.65), .1, 1, 1300); rope(s, [(2.6, FL + .26, -4.7), (2.75, FL + .29, -4.55), (2.9, FL + .27, -4.7), (2.75, FL + .30, -4.8), (2.62, FL + .29, -4.66)], .011, '#b9ae8c', 24)
def laundry(s):
    A, B = V(-3.15, 2.18, -6.6), V(-7.3, 2.10, -8.6); f = lambda t: A + (B - A) * t - V(0, .22 * 4 * t * (1 - t), 0); d = unit(B - A); n = unit(np.cross(d, V(0, 1, 0)))
    for i, (t, w, h, c, k) in enumerate(((.18, .46, .66, '#d8d4c6', 1), (.33, .44, .64, '#57788c', 1), (.52, .92, 1.20, '#c9a86a', 0), (.72, .40, .95, '#46536b', 2), (.86, .44, .62, '#a8513c', 1))):
        P0 = f(t); g = lambda u, v, P0=P0, w=w, h=h, i=i: P0 + d * ((u - .5) * w * (1 if k != 2 else (1 - .1 * v))) - V(0, 1, 0) * (v * h - .005 + .03 * math.sin(u * math.pi)) + n * (.02 * math.sin(u * 8 + i) * v + .012 * math.sin(u * 19 + i * 2) * v)
        cloth(s, g, 14, 14, c); s.p[-1], s.p[-1]
        if k == 1:
            for sg in (-1, 1): cloth(s, lambda u, v, sg=sg: P0 + d * sg * (w * (.45 + .22 * u)) - V(0, 1, 0) * (.02 + .2 * v + .12 * u) + n * .015 * math.sin(v * 6 + i), 3, 5, c)
        s.m(WOOD, '#c9a878'); [s.board(P0 + d * q * w * .42 - V(0, .03, 0), P0 + d * q * w * .42 + V(0, .035, 0), .010, .012, up=n) for q in (-1, 1)]
def dock(s, new=False):
    D = L['dock']; x0, z0, z1, w, y = D['x'], D['z0'], D['z1'], D['w'], D['y']; r = np.random.default_rng(21); wob = lambda z: V(.06 * math.sin(z * .31), .035 * math.sin(z * .43 + 1) + .02 * math.sin(z * 1.1), 0); tilt = lambda z: .030 * math.sin(z * .37)
    k = int((z0 - z1) / .155)
    for i in range(k):
        z = z0 - (i + .5) * .155; c = V(x0, y - .018, z) + wob(z); a = tilt(z)
        if i in (47, 91): continue
        fresh = i in (30, 31, 74); s.m(PLY if fresh else WOOD, '#bfa273' if fresh else ['#8a8172', '#7a7264', '#948a7a', '#827d72'][r.integers(4)], wear=.6); h = w / 2 + r.uniform(-.02, .05); o = r.normal(0, .006); s.board(c + V(-h, -a * h / .75 * .75 + o, r.normal(0, .006)), c + V(h, a * h + o, r.normal(0, .006)), .142, .034, up=(0, 1, 0), seg=2)
    for x in (-.55, .55): s.m(WOOD, '#6d665a'); Z = np.linspace(z0 + .2, z1, 16); [s.board(V(x0 + x, y - .125, a) + wob(a), V(x0 + x, y - .125, b) + wob(b), .07, .18, seg=2) for a, b in zip(Z, Z[1:])]
    posts = []
    for i, z in enumerate(np.linspace(z0 - 1.2, z1 + .15, 8)):
        for sg in (-1, 1): h = y + [.75, .62, .85, .55, .95, .70, .8, 1.05][i] + (.1 if sg > 0 else 0); lean = V(r.normal(0, .04), 0, r.normal(0, .05)); b = V(x0 + sg * (w / 2 + .10), -3.4, z) + wob(z); t = V(b[0], h, b[2]) + lean; s.m(WOOD, '#776e60', wear=.5); s.tube([b, (b + t) / 2, V(*(b + (t - b) * .75)), t], [.115, .112, .108, .100], 10); posts.append(t); s.m(TIN, '#6d6558', .8, .6)
    for sg in (-1, 1): s.m(WOOD, '#776e60')
    s.model('old_tyre', (x0 + w / 2 + .20, y - .15, z1 + 4.4), 0, .9, 1000, R=RY(90)); rope(s, [posts[13] + V(0, -.1, 0), posts[13] + V(.35, -.55, -.5), (x0 + 1.2, y - .45, z1 + 1.9)], .009, '#b9ae8c'); rope(s, [posts[9] + V(0, -.15, 0), posts[9] + V(.4, -.6, .2), (x0 + 1.3, y - .55, z1 + 6.3)], .009, '#b9ae8c'); s.model('plastic_monobloc_chair_01', (x0 - .15, y + .01, z1 + 1.15), 2.8, .95, 1600, tint=(.93, .92, .86)); crate(s, (x0 + .42, y, z1 + 2.0), 80, '#d8d6cc', '#3f7f9a', (.5, .32, .32)); rodfish(s, (x0 + .62, y + .05, z1 + .9), (x0 + .95, y + 1.9, z1 - .5)); s.model('wooden_bucket_01', (x0 - .5, y + .01, z1 + 2.6), 1, .7, 1100); trap(s, (x0 - .42, y, z1 + 5.2), 8); trap(s, (x0 - .40, y + .34, z1 + 5.22), -7); can(s, (x0 + .12, y, z1 + 1.0)); return [p.tolist() for p in posts]
def skiff(s):
    """the small boat at the dock, floating: its middle at the origin of its own piece"""
    hull(s, 3.9, 1.5, .52, '#6f8f86', '#9aa39b', .35); s.m(WOOD, '#9b9078', wear=.5); [s.board((-.66 + .0, .40, z), (.66, .40, z), .26, .03, seg=4) for z in (-1.0, .25)]; outboard(s, (0, .30, -2.03), 180, 0, '#8a8d88'); s.model('metal_jerrycan', (.35, .05, -1.5), .2, .9, 1200); s.m(WOOD, '#a08a62'); s.board((-.42, .10, -.9), (-.36, .13, 1.0), .05, .03); s.board((-.36, .13, 1.0), (-.34, .14, 1.55), .13, .012); rope(s, [(.2, .10, 1.2), (.3, .12, 1.0), (.15, .11, .9), (.02, .12, 1.1), (.2, .13, 1.25), (.33, .14, 1.05)], .010, '#b9ae8c', 24); buoy(s, (-.2, .06, .7), '#d9722e', RX(80))
def pelican(s, at, yaw):
    """a brown pelican asleep on its post"""
    s.push(at, RY(yaw)); B = '#6f675c'; s.m(WOOD, B, 1.0); s.cushion((0, .24, -.01), (.21, .27, .40), R=RX(-42), k=2.2, n=9); s.m(WOOD, '#4d463e', 1.)
    for q in (-1, 1):          # folded wings: three rows of long feathers, one over the other, their tips crossing over the tail
        for a in range(3):
            for f in range(7): t = f / 6; r0 = V(q * (.085 + .018 * math.sin(t * 3)), .37 - .17 * t - .05 * a, .10 - .13 * t - .055 * a); s.board(r0, r0 + V(-q * (.012 + .02 * a), -.085 - .02 * a, -.13 - .03 * a), .034, .004, up=(q, .25, 0), ch=.001, ends=False)
    s.board((0, .13, -.20), (0, .06, -.34), .12, .015, up=(0, 1, .5)); s.m(CLOTH, '#b9ae98', 1.); s.tube([(0, .34, .10), (0, .43, .17), (0, .53, .165), (0, .60, .12), (0, .645, .13)], [.055, .042, .034, .034, .036], 10); s.m(CLOTH, '#dcd3b8', 1.); s.cushion((0, .665, .155), (.075, .075, .12), k=2.2, n=6); s.m(CONC, '#8f7a5c', .8); s.tube([(0, .655, .20), (0, .60, .235), (0, .50, .245), (0, .40, .235), (0, .355, .225)], [.024, .026, .024, .016, .006], 9); s.m(CONC, '#5d5145', .9); s.cushion((0, .52, .215), (.030, .22, .05), k=2.2, n=6); s.m(CONC, '#1a1714', .3); [s.cushion((q * .034, .675, .185), (.012, .012, .012), n=4) for q in (-1, 1)]; s.m(CONC, '#4a443c'); [s.board((q * .05, .0, .02), (q * .05, .12, .0), .02, .02, up=(0, 0, 1)) for q in (-1, 1)]; [s.board((q * .05, .008, .10), (q * .05, .008, -.02), .06, .012) for q in (-1, 1)]; s.pop()
def far(s):
    """some hundred corners that stand for all of it from ninety metres on"""
    s.m(SIDING, '#93b3aa', kind='plain'); y0, h = FL - .34, 2.9
    for a, u in (((-X1, y0, Z1), (2 * X1, 0, 0)), ((X1, y0, Z1), (0, 0, Z0 - Z1)), ((X1, y0, Z0), (-2 * X1, 0, 0)), ((-X1, y0, Z0), (0, 0, Z1 - Z0))): s.rect(a, u, (0, h, 0), 6, 3)
    for z, k in ((Z1, 1), (Z0, -1)): s.raw([(-X1, YW, z), (X1, YW, z), (0, 7.0, z)], [(0, 0, k)] * 3, [(0, 0), (6, 0), (3, 1.6)], [(0, 1, 2) if k > 0 else (0, 2, 1)])
    s.m(TIN, '#96948a', 1, .35, wear=.62, kind='rust')
    for sg in (-1, 1): s.rect((0, roofy(0) + .02, 4.78 if sg > 0 else -7.05), (3.8 * sg, -1.9, 0), (0, 0, -11.83 * sg), 3, 8); s.rect((3.8 * sg, 5.02, 4.78 if sg < 0 else -7.05), (-3.8 * sg, 1.9, 0), (0, 0, -11.83 * -sg), 2, 4)
    s.m(CLOTH, '#2c6ea8', kind='tarp'); s.rect((-.5, roofy(0) + .06, 2.15) if False else (0, roofy(0) + .06, 2.15), (2.8, -1.4, 0), (0, 0, -3.7), 2, 2); s.m(PLY, '#20262a', .3)
    for w in ('x-', 'x+', 'z-', 'z+'):
        pt, al, n = frame(w); sd = al @ np.cross(V(0, 1, 0), n)
        for o in on(w): l, r = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2; s.m(PLY, '#a08a68' if o['sort'] == 'plywood' else '#bf6f5c' if o['sort'] == 'door' else '#20262a', .5); s.rect(pt(l if sd > 0 else r, FL + o['y0'], .04), al * (r - l) * sd, V(0, o['y1'] - o['y0'], 0))
    s.m(WOOD, '#8d8474'); s.board((.64, FL - .1, -6.75), (.64, FL - .1, -4.32), 7.7, .2); s.board((3.89, FL - .1, -5.4), (3.89, 0, -1.7), 1.0, .2); s.m(WOOD, WHITE); s.board((-3.1, FL + .9, -6.65), (4.4, FL + .9, -6.65), .09, .05); s.board((-3.1, FL + .45, -6.65), (4.4, FL + .45, -6.65), .03, .5) if False else None
    for x in (-3.12, -.05, 3.12): s.board((x, FL, -6.65), (x, 5.2, -6.65), .1, .1, up=(0, 0, 1))
    s.m(CONC, '#a59d8f'); [s.board((x, -.3, z), (x, FL - .2, z), .3, .3, up=(0, 0, 1)) for x in L['stilts']['x'] for z in L['stilts']['z']]; s.m(WOOD, '#837b6d'); D = L['dock']; s.board((D['x'], D['y'] - .06, D['z0']), (D['x'], D['y'] - .06, D['z1']), D['w'], .12, seg=6); [s.board((D['x'] + q * .85, -2, z), (D['x'] + q * .85, D['y'] + .8, z), .2, .2, up=(0, 0, 1)) for q in (-1, 1) for z in np.linspace(D['z0'] - 1.2, D['z1'] + .15, 8)]; s.m(CLOTH, '#6b7f6a'); s.board((-5.75, .75, -.8), (-5.75, .75, 3.2), 1.8, .7)
