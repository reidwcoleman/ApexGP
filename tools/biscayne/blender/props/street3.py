"""The third lot of street furniture (Dec 26, late): what stands before towers and behind shops, so that no forecourt is an empty plain and no two corners carry the same three things.
 heavy.sh blender blender -b --python street3.py -- [name ...]     then pack.py geo.   everything faces +z. Colours marked own=1 come from the place table (props/place.ts)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
_a = sys.argv; only = _a[_a.index('--') + 1:] if '--' in _a else []; sys.argv = [_a[0], '--', 'nothing at all']; import street as S; sys.argv = _a
from hard import *
def M(name, lods=3, **meta):
    def d(f):
        if not only or any(name.startswith(o) for o in only): make(name, built(f), lods, **meta)
        return f
    return d
soil = lambda m, w, d, y: (m.mat('#33261b', CONC, 0, .95), m.box((0, y - .03, 0), (w, .06, d), 0))
def trough(m, w, d, h, t=.07, r=.05, foot=.0, lip=.0):
    """a cast box with soft corners, open at the top, on a small recess that throws a shadow"""
    n = {0: 5, 1: 2, 2: 1}[m.lod]; out = np.array(rrect(w, d, r, n)); inn = np.array(rrect(w - 2 * t, d - 2 * t, max(.012, r - t * .6), n)); L = [(out * (1 - .0), .05, None), (out, h - .015, None), (out - unit(out) * .015, h, None)]
    def ring(A, y0, B, y1, sg=1):
        k = len(A); P = np.r_[np.c_[A[:, 0], np.full(k, y0), A[:, 1]], np.c_[B[:, 0], np.full(k, y1), B[:, 1]]]; run = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[A, A[:1]], axis=0).T))]
        c = A.mean(0); nn = np.array([unit(np.r_[(A[i] - A[i - 1])[1], -(A[i] - A[i - 1])[0]]) + unit(np.r_[(A[(i + 1) % k] - A[i])[1], -(A[(i + 1) % k] - A[i])[0]]) for i in range(k)]); nn = unit(nn) * np.sign((nn * (A - c)).sum(1))[:, None]; slope = np.hypot(*(B - A).mean(0)); shift = (np.linalg.norm(B - c, axis=1) - np.linalg.norm(A - c, axis=1)).mean(); hy = y1 - y0; l = max(np.hypot(shift, hy), 1e-6); N3 = np.c_[nn[:, 0] * hy / l, np.full(k, -shift / l), nn[:, 1] * hy / l] * sg
        F = []; [F.extend([(i, (i + 1) % k, k + (i + 1) % k), (i, k + (i + 1) % k, k + i)]) for i in range(k)]; F = np.array(F); a, b_, c_ = P[F[0]]; g = np.cross(b_ - a, c_ - a); F = F if g @ N3[F[0][0]] > 0 else F[:, ::-1]; m.raw(P, np.r_[N3, N3], np.r_[np.c_[run[:-1], np.full(k, y0)], np.c_[run[:-1], np.full(k, y1)]], F)
    if foot: ring(np.array(rrect(w - 2 * foot, d - 2 * foot, r, n)), -.03, np.array(rrect(w - 2 * foot, d - 2 * foot, r, n)), .055)
    y0 = .05 if foot else -.03; top = np.array(rrect(w - .024, d - .024, max(.01, r - .012), n)); ring(out, y0, out, h - .012); ring(out, h - .012, top, h); ring(top, h, inn, h + 1e-4); ring(inn, h, inn, h - .12, -1); soil(m, w - 2 * t + .02, d - 2 * t + .02, h - .07)
# ---- planters: one of each looks like a place, twenty of one like a game
@M('planter_long', box=(1.2, .5, .36), mass=900)
def _(m): conc(m, '#c3bcae', .82); trough(m, 2.4, .72, .5, .08, .06, .05)
@M('planter_steel', box=(.75, .62, .26), mass=430)
def _(m): m.mat('#8f6247', RUST, .2, .75, 0, 0); trough(m, 1.5, .52, .62, .02, .02, .03)
@M('planter_dark', box=(.34, .66, .34), mass=420)
def _(m): m.mat('#3b3d3e', AGGR, 0, .55); trough(m, .68, .68, .64, .045, .035, .03)
@M('planter_bowl', post=(.72, .55, .9), mass=700)
def _(m): conc(m, '#d3cdc0', .8); m.lathe([(.34, 0), (.4, .02), (.62, .2), (.74, .42), (.77, .52), (.765, .55), (.72, .565), (.69, .55), (.67, .46)], 30, crease=50); m.mat('#33261b', CONC, 0, .95); m.lathe([(0, .47), (.68, .48)][::-1], 16)
# ---- seats
@M('bench_c', box=(.92, .82, .32), mass=62)
def _(m):  # steel straps, coated, curved back
    q = np.linspace(0, 1, {0: 9, 1: 5, 2: 3}[m.lod]); prof = lambda t: (.44 - .035 * math.sin(min(1, t * 2) * math.pi) if t < .55 else .44 + (t - .55) / .45 * .42, .24 - .46 * min(1, t / .55) - (0 if t < .55 else (t - .55) / .45 * .14)); m.mat('#25392f', PLASTIC, .1, .38, 0, 1); n = {0: 17, 1: 17, 2: 1}[m.lod]
    if n == 1: m.grid([[(x, *prof(t)) for t in q] for x in (-.9, .9)], two=True)
    else: [m.grid([[(x + e, *prof(t)) for t in q] for e in (-.036, .036)], two=True) for x in np.linspace(-.86, .86, n)]
    for x in (-.9, .9): m.tube([(x, 0, .22), (x, .42, .24)], .022, 6); m.tube([(x, 0, -.3), (x, .44, -.2), (x, .86, -.37)], .022, 6); m.tube([(x, .43, .24), (x, .63, .2), (x, .65, -.1), (x, .6, -.28)], .02, 6); m.tube([(x, .4, .24), (x, .41, -.22)], .018, 6)
@M('bench_d', box=(1.15, .46, .27), mass=520)
def _(m):  # a block of cast stone with a seat of boards
    conc(m, '#cbc4b6', .8); m.box((0, .19, 0), (2.1, .38, .42), .018); wood(m, '#8d6b48', .6); [m.box((.05, .425, z), (1.7, .045, .082), .006) for z in np.arange(5) * .094 - .188]; m.mat('#2c2e2f', IRON, .4, .5); [m.box((x, .39, 0), (.05, .025, .4), 0) for x in (-.6, .05, .7)]
# ---- wheels
@M('hoop', post=(.3, .86, .55), mass=24)
def _(m):  # one stand for two bicycles
    a = np.linspace(math.pi, 0, {0: 11, 1: 7, 2: 5}[m.lod]); galv(m, '#b4b9ba', .34); m.tube(np.r_[[(-.36, -.05, 0)], np.stack([.36 * np.cos(a), .52 + .34 * np.sin(a), 0 * a], 1), [(.36, -.05, 0)]], .027, 10); [m.lathe([(.075, 0), (.075, .009), (.03, .012)], 12, at=(x, 0, 0)) for x in (-.36, .36)]
# ---- what is thrown away
@M('cart', box=(.3, 1.08, .34), mass=19, knock='light')
def _(m):  # the city's two-wheeled cart; its lid never quite shuts
    m.mat('#ffffff', PLASTIC, 0, .5, 0, 1); q = [(-.24, -.27), (.24, -.27), (.24, .27), (-.24, .27)]; lo, hi = .8, 1.12
    for (a, b), n in (((0, 1), (0, 0, -1)), ((1, 2), (1, 0, 0)), ((2, 3), (0, 0, 1)), ((3, 0), (-1, 0, 0))): m.grid([[(q[i][0] * k, y, q[i][1] * k) for y, k in ((.09, lo), (.5, 1.0), (.93, hi))] for i in (a, b)], N=np.array([[unit(V(*n) + V(0, -.12, 0))] * 3] * 2)) if True else 0
    m.box((0, .93, 0), (.57, .05, .65), .012); m.push((0, .965, -.31), RX(-7)); m.box((0, .012, .31), (.56, .035, .64), .014); m.box((0, .035, .3), (.38, .025, .42), .012); m.pop(); m.box((0, .97, -.36), (.4, .035, .035), .012); [m.box((x, .95, -.33), (.035, .035, .1), .006) for x in (-.18, .18)]; rubber(m); [m.lathe([(.03, -.03), (.115, -.03), (.12, -.015), (.12, .015), (.115, .03), (.03, .03)], 14, at=(x, .115, -.25), R=RZ(90)) for x in (-.255, .255)]; m.box((0, .1, 0), (.36, .05, .42), .01)
card_ = lambda m, c='#a98359': m.mat(c, CLOTH, 0, .9, 0, 0)
@M('cartons', box=(.5, .6, .35), mass=8, knock='light')
def _(m):  # what the shops put out: a full box, a crushed one, flat ones leaning
    card_(m); m.push((-.2, .21, .02), RY(8)); m.box((0, 0, 0), (.52, .42, .38), .006); card_(m, '#c9b48e'); m.box((0, .2115, 0), (.52, .002, .05), 0); m.box((0, .0, .1905), (.05, .3, .001), 0); card_(m, '#9b7750'); [m.box((x, .235, .0), (.19, .004, .37), 0) for x in (-.36,)]; m.pop(); card_(m, '#b08e63'); m.push((.32, .13, .06), RY(-24) @ RZ(5)); m.box((0, 0, 0), (.38, .26, .3), .008); m.pop(); m.push((-.12, .56, .0), RY(-14) @ RZ(2)); m.box((0, 0, 0), (.36, .27, .27), .006); m.pop()
    for i, (x, a, c) in enumerate(((.05, 13, '#a47e55'), (.09, 15, '#b8976b'), (.02, 17, '#94724c'))): card_(m, c); m.push((x, .38, -.27 - i * .012), RY(i * 3 - 3) @ RX(-a)); m.box((0, 0, 0), (.95 - i * .1, .74 - i * .06, .007), 0); m.pop()
@M('crates', box=(.36, .9, .2), mass=11, knock='light')
def _(m):  # milk crates, stacked by a waiter in a hurry
    if m.lod: [(plastic(m, c, .55), m.push((x, y, 0), RY(a)), m.box((0, .135, 0), (.33, .27, .33), .004), m.pop()) for x, y, a, c in ((-.17, 0, 2, '#1b3c6b'), (-.165, .275, -5, '#1b3c6b'), (-.15, .55, 9, '#6b241f'), (.2, 0, -8, '#305235'))]; return
    for i, (x, z, a, c) in enumerate(((-.17, 0, 2, '#24508c'), (-.165, .01, -5, '#24508c'), (-.15, 0, 9, '#8c2f28'), (.2, .02, -8, '#3f6b45'))):
        y = (i if i < 3 else 0) * .275; m.push((x, y, z), RY(a)); plastic(m, c, .5); [m.box(p, s, .004) for p, s in (((0, .04, .16), (.33, .08, .012)), ((0, .24, .16), (.33, .07, .012)), ((0, .04, -.16), (.33, .08, .012)), ((0, .24, -.16), (.33, .07, .012)), ((.16, .04, 0), (.012, .08, .33)), ((.16, .24, 0), (.012, .07, .33)), ((-.16, .04, 0), (.012, .08, .33)), ((-.16, .24, 0), (.012, .07, .33)), ((0, .012, 0), (.32, .014, .32)))]; [m.box((p, .14, q), (.03, .14, .012) if abs(q) > .1 else (.012, .14, .03), 0) for p, q in ((-.15, .16), (0, .16), (.15, .16), (-.15, -.16), (0, -.16), (.15, -.16), (.16, 0), (-.16, 0))]; m.pop()
@M('bin_b', box=(.3, 1.12, .3), mass=190)
def _(m):  # washed gravel panels, a hood of brown steel
    m.mat('#b7ad9b', AGGR, 0, .85); m.box((0, .41, 0), (.6, .78, .6), .03); m.mat('#4b3a2c', PAINT, .1, .45, 0, 1); m.box((0, .83, 0), (.62, .07, .62), .012); m.box((0, 1.13, 0), (.6, .05, .6), .02); [m.box((x, .98, z), (.05, .26, .05), .004) for x in (-.26, .26) for z in (-.26, .26)]; m.mat('#0e0f10', PLASTIC, 0, .8); m.box((0, .97, 0), (.46, .24, .46), 0)
# ---- pipes and fences
@M('backflow', box=(.55, .95, .16), mass=95)
def _(m):  # the pipe that stands before every building in Miami: two valves, a body with test cocks, flanges with their bolts
    paint(m, '#2b63a8', .5, 1.); k = {0: 7, 1: 4, 2: 2}[m.lod]; a = np.linspace(0, math.pi / 2, k); R = .13
    m.tube(np.r_[[(-.5, -.1, 0)], np.stack([-.5 + R - R * np.cos(a), .6 - R + R * np.sin(a), 0 * a], 1), np.stack([.5 - R + R * np.sin(a), .6 - R + R * np.cos(a), 0 * a], 1), [(.5, -.1, 0)]], .055, 14)
    fl = lambda x, y, R_=None: m.lathe([(.05, -.02), (.098, -.02), (.1, -.017), (.1, -.002), (.092, 0), (.1, .002), (.1, .017), (.098, .02), (.05, .02)], 16, at=(x, y, 0), R=R_) if m.lod == 0 else m.lathe([(.05, -.02), (.1, -.02), (.1, .02), (.05, .02)], 10, at=(x, y, 0), R=R_)
    if m.lod < 2: [fl(x, .6, RZ(90)) for x in (-.27, -.1, .1, .27)]; m.lod < 2 and [fl(x, .2) for x in (-.5, .5)]; m.lathe([(.052, -.1), (.085, -.07), (.1, -.03), (.1, .03), (.085, .07), (.052, .1)], 16, at=(0, .6, 0), R=RZ(90)); m.lathe([(.05, 0), (.06, .06), (.055, .11), (0, .125)], 12, at=(0, .67, 0)); [m.lathe([(.055, 0), (.07, .05), (.07, .1), (.03, .12), (.022, .2)], 12, at=(x, .63, 0)) for x in (-.185, .185)]
    if m.lod == 0: steel(m, '#8d8a80', .5); [m.box((x, .6 + .08 * math.cos(b), .08 * math.sin(b)), (.056, .014, .014), 0) for x in (-.27, -.1, .1, .27) for b in np.arange(6) * 1.047]; m.mat('#a58a4a', STEEL, .8, .4, 0, 0); [m.rod((x, .6, .05), (x, .6, .135), .011, 6) for x in (-.05, .03, .16)]
    paint(m, '#8f2a20', .5); [(m.tube([(x + .085 * math.cos(b), .85, .085 * math.sin(b)) for b in np.arange(14) / 14 * 6.283], .009, 6, close=True), m.rod((x, .8, 0), (x, .862, 0), .014, 6), m.lod < 2 and [m.rod((x, .85, 0), (x + .085 * math.cos(b), .85, .085 * math.sin(b)), .006, 4, False) for b in (0, 2.09, 4.19)]) for x in (-.185, .185)]
    conc(m, '#aaa395'); m.box((0, .0, 0), (1.34, .09, .46), .018)
def link(m, bulge, sag, patch=False):
    k = {0: 7, 1: 4, 2: 2}[m.lod]; galv(m, '#a5abad', .45); [(m.rod((x, -.1, 0), (x, 1.86, 0), .03, 8), m.lathe([(.034, 1.85), (.034, 1.88), (.02, 1.91), (0, 1.92)], 8, at=(x, 0, 0))) for x in (-1.2, 1.2)]; q = np.linspace(-1, 1, 7 if m.lod == 0 else 3); m.tube(np.stack([q * 1.2, 1.8 - sag * (1 - q * q), 0 * q], 1), .021, 7)
    if m.lod == 0: [m.box((x * 1.185, y, .012), (.012, .05, .03), 0) for x in (-1, 1) for y in (.35, .8, 1.25, 1.7)]
    v = np.linspace(0, 1, k); P = [[(-1.185 + 2.37 * a, .04 + 1.755 * b - sag * (1 - (2 * a - 1) ** 2) * b + bulge * .45 * math.sin(a * 3.14) * (1 - b) ** 2, .014 + bulge * math.sin(a * 3.1416) * math.sin(min(1., (1 - b) * 1.15) * 1.9)) for b in v] for a in v]; uv = [[(2.37 * a, 1.76 * b) for b in v] for a in v]; m.mat('#aeb4b6', MESH, .7, .45, G['glass']); m.grid(P, np.array(uv), two=True)
    if patch: m.mat('#c9ced0', MESH, .8, .35, G['glass']); m.grid([[(-.35 + .8 * a + .05 * b, .5 + .62 * b, .026 + bulge * .8) for b in (0, 1)] for a in (0, 1)], np.array([[(.8 * a + .05, .62 * b + .03) for b in (0, 1)] for a in (0, 1)]), two=True)
@M('fence_link', box=(1.22, 1.85, .04), mass=30)
def _(m): link(m, .025, .012)
@M('fence_link_b', box=(1.22, 1.85, .04), mass=30)
def _(m): link(m, .14, .055, True)
@M('fence_wood', box=(1.22, 1.85, .05), mass=52)
def _(m):  # 2.4 m of boards, each a little other in length and lean, one missing its top
    r = np.random.default_rng(5); n = {0: 16, 1: 16, 2: 5}[m.lod]; w = 2.4 / n; wood(m, '#8a6a47', .8); m.mat('#8a6a47', BOARDS if m.lod else WOOD, 0, .8, 0, 0); [m.box((x, .9, -.055), (.09, 1.84, .09), .006) for x in (-1.18,)]; [m.box((0, y, -.03), (2.4, .085, .035), .003) for y in (.28, 1.5)]
    for i in range(n): h = 1.78 + r.normal() * .012 - (.23 if i == 11 and m.lod < 2 else 0); t = .9 + .16 * r.random(); m.mat(tuple(np.clip(hexc('#94754f') * t, 0, 1)), WOOD, 0, .8, 0, 0); m.push((-1.2 + (i + .5) * w, .035 + r.random() * .02, 0), RZ(r.normal() * .35)); m.box((0, h / 2, 0), (w - .007 - .004 * r.random(), h, .017), .002); m.pop()
# ---- the beach: more than one family goes there
def towel(m, x, z, a, w=.95, l=1.75, c='#ffffff', own=1, band=None, crumple=1.):
    """a towel that somebody lay on: a soft sheet with folds, one corner turned over"""
    n = {0: 9, 1: 5, 2: 2}[m.lod]; r = np.random.default_rng(int(abs(x * 97 + z * 31)) + 3); f1, f2 = r.uniform(0, 6, 2); u = np.linspace(-1, 1, n); P = [[(w / 2 * (s + .02 * math.sin(t * 5 + f1)), .02 + crumple * .014 * (1 + math.sin(s * 4.1 + t * 3 + f1)) * (.4 + .6 * abs(t)) + (.07 * max(0, s + t - 1.55) if m.lod == 0 else 0), l / 2 * (t + .015 * math.sin(s * 4 + f2))) for t in u] for s in u]
    m.push((x, 0, z), RY(a)); m.mat(c, CLOTH, 0, .95, 0, own); m.grid(P, two=False, flip=True)
    if band and m.lod < 2: m.mat(band, CLOTH, 0, .95, 0, 0); i = np.array(P); [m.grid(np.stack([i[:, k] + V(0, .004, 0), i[:, k] * .55 + i[:, k + 1] * .45 + V(0, .004, 0)], 1), flip=True) for k in ((1, n - 3) if n > 4 else (1,))]
    m.pop()
def flops(m, x, z, a): m.push((x, 0, z), RY(a)); plastic(m, '#2a6f86', .6); m.lod < 2 and [(m.push((p, .03, q), RY(b)), m.prism(rrect(.1, .27, .045, 3), .02, (0, 0, 0), RX(-90), b=0), m.pop()) for p, q, b in ((-.07, 0, 6), (.09, .05, -14))]; m.pop()
def bag(m, x, z, a, c): m.push((x, 0, z), RY(a)); m.mat(c, CLOTH, 0, .9, 0, 0); m.box((0, .15, 0), (.44, .3, .17), .05); q = np.linspace(0, math.pi, {0: 9, 1: 5, 2: 3}[m.lod]); [m.tube(np.stack([.12 * np.cos(q), .28 + .16 * np.sin(q), 0 * q + s], 1), .009, 5) for s in (-.06, .06)]; m.pop()
def sling(m, x, z, a):
    m.push((x, 0, z), RY(a)); galv(m, '#d9dcdc', .35); [m.tube([(s, .02, -.24), (s, .26, .26)], .011, 6) for s in (-.29, .29)]; [m.tube([(s, .02, .26), (s, .2, -.2), (s, .72, -.44)], .011, 6) for s in (-.27, .27)]; m.rod((-.27, .72, -.44), (.27, .72, -.44), .011, 6); m.mat('#ffffff', CLOTH, 0, .9, 0, 1); q = np.linspace(0, 1, {0: 8, 1: 5, 2: 3}[m.lod]); y = np.interp(q, [0, .42, 1], [.27, .155, .72]) - .02 * np.sin(q * 6.28) ** 2; zz = np.interp(q, [0, .42, 1], [.27, -.16, -.45]); m.grid([[(s, b, c) for b, c in zip(y, zz)] for s in (-.265, .265)], two=True); m.pop()
@M('beach_d', lods=3, mass=4)
def _(m): towel(m, 0, 0, 8, band='#f4f1e8'); bag(m, -.72, -.55, 34, '#d9c08c'); flops(m, .62, .72, 20); m.mat('#e9e4d6', CLOTH, 0, .8, 0, 0); m.box((.12, .06, -.42), (.17, .025, .24), .004)
@M('beach_e', lods=3, mass=11)
def _(m): sling(m, -.55, 0, 7); sling(m, .5, .12, -11); plastic(m, '#2f6fa8', .45); m.box((0, .17, -.12), (.3, .3, .24), .02); plastic(m, '#f1f1ec', .4); m.box((0, .335, -.12), (.32, .05, .26), .015); flops(m, -.6, .75, -30); towel(m, 1.7, .3, 24, c='#efe3cf', own=0, band='#c2543f')
@M('beach_f', lods=3, mass=5)
def _(m):  # children were here
    towel(m, .9, -.3, -18, own=1); towel(m, 1.95, -.05, -9, .8, 1.5, c='#e6d7b4', own=0); m.mat('#cdbb98', CONC, 0, .95, 0, 0); m.lathe([(.62, -.02), (.4, .06), (.22, .12), (.16, .26), (.13, .27), (.13, .23), (0, .22)], 14, at=(-.55, 0, .5)); [m.lathe([(.12, -.02), (.09, .06), (.075, .18), (.05, .19), (0, .17)], 10, at=(-.55 + .34 * math.cos(a), 0, .5 + .34 * math.sin(a))) for a in (.4, 2.3, 4.5)]
    plastic(m, '#d8402f', .4); m.lathe([(0, .005), (.075, .005), (.1, .17), (.108, .175), (.098, .172), (.074, .02), (0, .02)], 12, at=(-1.15, 0, .15)); plastic(m, '#e6b52c', .4); m.push((-.95, .1, .75), RZ(96) @ RX(12)); m.lathe([(0, .0), (.075, .0), (.1, .165), (.108, .17), (.098, .166), (.074, .015), (0, .015)], 12); m.pop(); m.push((-.1, .03, .95), RY(40)); m.rod((0, .02, -.2), (0, .03, .1), .011, 6); m.box((0, .012, .19), (.09, .01, .17), .004); m.pop(); bag(m, 1.35, -1.25, -20, '#4c7d8c')
# ---- the edge of the bay
@M('ladder', lods=3, mass=60)
def _(m):  # over the sea wall into the water; origin on the wall's edge, the water toward +z
    galv(m, '#b9bfc0', .35); q = np.linspace(0, math.pi, {0: 9, 1: 6, 2: 4}[m.lod]); [m.tube(np.r_[[(x, -.02, -.42), (x, .62, -.42)], np.stack([0 * q + x, .62 + .26 * np.sin(q), -.16 - .26 * np.cos(q)], 1), [(x, .5, .1), (x, -2.4, .1)]], .021, 8) for x in (-.23, .23)]; [m.box((0, y, .1), (.44, .028, .06), .003) for y in (-.22, -.5, -.78, -1.06, -1.34, -1.62)]
@M('pile', post=(.15, 2.2, .98), mass=700)
def _(m):  # a mooring pile: dark and shaggy below the tide, bleached above, a white hat against pelicans
    m.mat('#54503f', WOOD, 0, .9, 0, 0); m.lathe([(.158, -2.5), (.156, .1), (.15, .32)], 12); m.mat('#8d8271', WOOD, 0, .85, 0, 0); m.lathe([(.15, .32), (.142, 2.1)], 12); m.mat('#efeee8', PLASTIC, 0, .5, 0, 0); m.lathe([(.158, 2.06), (.16, 2.1), (.02, 2.36), (0, 2.36)], 14); m.lod < 2 and (rubber(m, '#5b5142'), m.lathe([(.15, 1.35), (.165, 1.37), (.165, 1.43), (.15, 1.45)], 12))
@M('fender', lods=3, mass=20)
def _(m):  # what a boat leans on: a strip of black rubber down the wall
    rubber(m, '#1d1e1f', .75); m.box((0, -.5, .06), (.17, 1.05, .11), .03); m.lod == 0 and (galv(m, '#8b7a66', .6), [m.lathe([(.018, 0), (.018, .012), (0, .016)], 6, at=(0, y, .115), R=RX(90)) for y in (-.12, -.5, -.88)])
