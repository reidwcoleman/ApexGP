"""Street furniture, true American sizes.  blender -b --python street.py -- [name ...]      everything faces +z"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from hard import *
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def M(name, lods=3, **meta):
    def d(f):
        if not only or any(name.startswith(o) for o in only): make(name, built(f), lods, **meta)
        return f
    return d
def arc(a, b, up, n=10): q = np.linspace(0, 1, n + 1)[:, None]; a, b = V(*a), V(*b); return a + (b - a) * q + V(0, 1, 0) * (np.sin(q * np.pi / 2) - q) * up
def base(m, r=.2, h=.09): galv(m, '#a8acad', .5); m.box((0, .012, 0), (r * 2, .025, r * 2), .003); bolts(m, [(sx * r * .75, .025, sz * r * .75) for sx in (-1, 1) for sz in (-1, 1)], .018, .05)
def cobra(m, p, d):
    """a flat LED head on the end of an arm; d = unit direction it points"""
    R = np.stack([V(-d[2], 0, d[0]) * -1, V(0, 1, 0), d], 1); m.push(p, R); alu(m, '#b8bcbe', .45); m.box((0, .01, .26), (.30, .085, .56), .03); m.box((0, .065, .2), (.2, .05, .3), .02); m.box((0, 0, -.06), (.1, .09, .16), .02); glow(m, 'lamp', '#fff6e8'); m.prism(rrect(.23, .38, .03, 2), .012, (0, -.034, .3), RX(90), b=0); m.pop()
@M('lamp_cobra', post=(.11, 9, .72), mass=260, lamps=[(0, 8.9, 2.35)])
def _(m):
    base(m); alu(m, '#b4b8ba', .48); m.lathe([(.115, .02), (.105, .4), (.062, 8.8), (.05, 8.86), (0, 8.9)], 14); m.box((0, .62, .108), (.09, .16, .02), .004); p = arc((0, 8.35, 0), (0, 8.95, 2.0), .5, 10 if m.lod == 0 else 5); m.tube(p, np.linspace(.038, .027, len(p)), 8); galv(m); m.box((0, 8.35, 0), (.16, .22, .16), .02); cobra(m, (0, 8.95, 2.08), V(0, 0, 1))
@M('lamp_twin', post=(.12, 9, .75), mass=300, lamps=[(0, 9.3, 2.0), (0, 9.3, -2.0)])
def _(m):
    base(m, .23); paint(m, '#23282b', .4); m.lathe([(.13, .02), (.12, .5), (.075, 9.3), (0, 9.34)], 14)
    for s in (1, -1): p = arc((0, 9.0, 0), (0, 9.35, 1.7 * s), .3, 8 if m.lod == 0 else 4); m.tube(p, .032, 8); cobra(m, (0, 9.35, 1.75 * s), V(0, 0, s)); paint(m, '#23282b', .4)
twin = _   # (street2.py hangs banners on it)
@M('lamp_highway', post=(.17, 14, .9), mass=700, lamps=[(0, 13.4, 1.9), (0, 13.4, -1.9)])
def _(m):
    conc(m); m.lathe([(.36, -.2), (.36, .55), (.3, .62), (0, .62)], 14); m.push((0, .62, 0)); base(m, .25); m.pop(); galv(m); m.lathe([(.17, .64), (.085, 13.3), (0, 13.34)], 12)
    for s in (1, -1): m.tube(arc((0, 13.0, 0), (0, 13.5, 1.6 * s), .3, 6), .036, 7); cobra(m, (0, 13.5, 1.65 * s), V(0, 0, s)); galv(m)
@M('lamp_deco', post=(.12, 3.9, .7), mass=190, lamps=[(-.42, 3.75, 0), (.42, 3.75, 0)])
def _(m):  # fluted cast iron, two white globes: the promenade lamp
    iron(m, '#1f3b36', .42); m.lathe([(.24, -.05), (.24, .1), (.21, .13), (.2, .36), (.16, .42), (.155, .62), (.17, .66), (.12, .72), (.078, .8), (.062, 3.1), (.08, 3.14), (.08, 3.2), (.055, 3.26), (.05, 3.5), (.075, 3.56), (.03, 3.7), (.018, 3.86), (.03, 3.92), (0, 3.98)], 20)
    if m.lod == 0:
        for i in range(10): a = i / 10 * 6.283; m.rod((math.cos(a) * .073, .85, math.sin(a) * .073), (math.cos(a) * .06, 3.05, math.sin(a) * .06), .009, 4, False)
    for s in (1, -1):
        q = np.linspace(0, 1, 11 if m.lod == 0 else 5); m.tube(np.stack([s * (.05 + .37 * q), 3.35 - .12 * np.sin(q * math.pi) + .12 * q ** 2, 0 * q], 1), .02, 6)
        if m.lod == 0: t = np.linspace(0, 4.4, 14); m.tube(np.stack([s * (.22 + .07 * np.cos(t) * (1 - t / 7)), 3.42 + .07 * np.sin(t) * (1 - t / 7), 0 * t], 1), .008, 4)
        m.push((s * .42, 3.44, 0)); m.lathe([(0, -.03), (.03, -.02), (.05, .03), (.095, .07), (.1, .1), (.085, .115)], 14); glow(m, 'lamp', '#fbf8f0'); a = np.linspace(-1.2, 1.5, 9 if m.lod == 0 else 5); m.lathe(np.stack([.2 * np.cos(a), .295 + .2 * np.sin(a)], 1), 18, crease=80); iron(m, '#1f3b36', .42); m.lathe([(.05, .488), (.045, .51), (.012, .53), (.018, .55), (0, .58)], 10); m.pop()
def head(m, y=0, z=0, back=True, hang=True):
    """a three-lamp signal, its middle at y, looking down +z: black housing, visors, backplate with the yellow reflecting rim"""
    paint(m, '#17181a', .5); m.box((0, y, z), (.34, 1.05, .2), .02)
    if back: m.box((0, y, z + .03), (.62, 1.33, .006), 0); m.mat('#f2b632', PAINT, 0, .3); [m.box(c, s, 0) for c, s in (((0, y + .64, z + .034), (.62, .05, .004)), ((0, y - .64, z + .034), (.62, .05, .004)), ((.285, y, z + .034), (.05, 1.33, .004)), ((-.285, y, z + .034), (.05, 1.33, .004)))]
    for i, c in enumerate(('red', 'yellow', 'green')):
        yy = y + .345 - i * .345; glow(m, c, {'red': '#7a1410', 'yellow': '#7a5a10', 'green': '#0f6a4c'}[c]); m.push((0, yy, z + .101), RX(90)); m.lathe([(.148, 0), (.12, .018), (.06, .03), (0, .034)], 16, crease=80); m.pop()
        if m.lod < 2:  # the visor: a cut tube, open below
            paint(m, '#121314', .55); n = 14 if m.lod == 0 else 7; a = np.linspace(-.35, math.pi + .35, n); o = np.stack([np.cos(a) * .158, yy + np.sin(a) * .158, np.full(n, z + .1)], 1); L = .215 * (.30 + .70 * np.clip(np.sin(a) * .9 + .25, 0, 1)); e = o + np.stack([0 * a, 0 * a, L], 1); N = np.stack([np.cos(a), np.sin(a), 0 * a], 1); m.grid(np.stack([o, e], 1), N=np.stack([N, N], 1), flip=False); m.grid(np.stack([o, e], 1) * 1.0, N=-np.stack([N, N], 1), flip=True)
def namesign(m, w, h, at, R=None, two=True, lay=NAMES):
    """a street-name blade; its words come from the names picture: uv 0..1, the instance says which cell"""
    alu(m, '#c9ccce', .4); R = np.eye(3) if R is None else R; m.box(at, (w, h, .006), 0) if np.allclose(R, np.eye(3)) else m.prism(rect(w, h), .006, at, R, b=0)
    for r in ((R, R @ RY(180)) if two else (R,)): picture(m, (0, 0, 1, 1), rrect(w, h, .02, 2), np.asarray(at) + r @ V(0, 0, .0045), r, lay)
for L, heads in ((6, (3.2, 5.6)), (9, (3.6, 6.2, 8.6)), (13, (5.4, 8.6, 12.4))):
    @M(f'signal_{L}', post=(.19, 6.6, .95), mass=900, arm=L)
    def _(m, L=L, heads=heads):  # the arm reaches out to -x (over the road, when it stands on the right-hand kerb of the cars that read it)
        conc(m); m.lathe([(.5, -.3), (.5, .06), (0, .06)], 16); m.push((0, .06, 0)); base(m, .3); m.pop(); galv(m, '#aeb3b4', .45); m.lathe([(.19, .08), (.14, 6.55), (.15, 6.6), (0, 6.68)], 16); m.box((0, 1.1, .19), (.13, .22, .03), .005); y = lambda x: 5.85 + .35 * (1 - (1 - x / L) ** 2); q = np.linspace(0, L, 9 if m.lod == 0 else 4); m.tube(np.stack([-q, y(q), 0 * q], 1), np.linspace(.115, .05, len(q)), 10); m.box((-.12, y(0), 0), (.34, .36, .36), .02)
        for x in heads: galv(m, '#9da2a3', .5); m.box((-x, y(x) - .05, .09), (.06, .5, .05), .005); m.push((-x, 0, 0)); head(m, y(x) - .1, .24); m.pop()
        galv(m); m.box((.0, 3.1, .17), (.05, 1.2, .05), .004); head(m, 3.1, .3, back=False); namesign(m, 1.9, .42, (-1.65, y(1.65) - .36, .06), lay=NAMES2); plate(m, 'oneway', rect(.9, .3), (-min(L * .28, 2.9) - .5, y(2.4) - .35, .06)) if L == 13 else None
        paint(m, '#d9d8d2', .4)
        if m.lod < 2: m.lathe([(0, 0), (.05, 0), (.06, .05), (.05, .11), (0, .13)], 10, at=(-L * .55, y(L * .55) + .12, 0)); m.lathe([(.05, 0), (.05, .22), (.03, .26), (0, .26)], 8, at=(-L * .8, y(L * .8) + .06, .02))
@M('signal_ped', post=(.06, 3.1, .45), mass=60)
def _(m):
    base(m, .13); galv(m); m.lathe([(.057, .02), (.057, 3.05), (.065, 3.07), (0, 3.12)], 12); paint(m, '#17181a', .5); m.box((0, 2.62, .17), (.42, .44, .17), .02); m.box((0, 2.84, .28), (.42, .02, .1), .004); m.box((-.2, 2.72, .28), (.012, .24, .09), 0); m.box((.2, 2.72, .28), (.012, .24, .09), 0)
    picture(m, UV('hand'), rect(.34, .34), (0, 2.62, .2565), code=G['hand'], col=(1, 1, 1)); picture(m, UV('walk'), rect(.34, .34), (0, 2.62, .2585), code=G['walk'], col=(1, 1, 1)); m.mat('#e8b52a', PAINT, 0, .4); m.box((0, 1.06, .08), (.12, .3, .07), .01); steel(m); m.push((0, 1.0, .118), RX(90)); m.lathe([(.028, 0), (.028, .008), (0, .012)], 12); m.pop()
OCT = [(.381 * 1.0824 * math.cos(math.radians(22.5 + 45 * i)), .381 * 1.0824 * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
@M('sign_stop', post=(.05, 2.9, .22), mass=26)
def _(m): upost(m, 2.9); q = 11 / 400; a, b, c, d = UV('stop'); s = (c - a); plate(m, 'stop', OCT, (0, 2.5, .022), uv=(a + s * q, b + s * q, c - s * q, d - s * q)); plate(m, 'allway', rect(.46, .18), (0, 2.0, .022)); bolts(m, [(0, 2.72, .026), (0, 2.28, .026)], .009, .006, 'z')
@M('sign_yield', post=(.05, 2.7, .2), mass=22)
def _(m): upost(m, 2.8); a, b, c, d = UV('yield'); plate(m, 'yield', [(-.45, .38), (0, -.4), (.45, .38)], (0, 2.35, .022), uv=(a, b + (d - b) * .04, c, b + (d - b) * .96))
for n, w, h, y in (('speed', .61, .76, 2.35), ('nopark', .3, .46, 2.25), ('tow', .3, .46, 2.25), ('bus', .3, .5, 2.6), ('oneway', .91, .3, 2.5)):
    @M('sign_' + n, post=(.05, 2.7, .2), mass=20)
    def _(m, n=n, w=w, h=h, y=y): upost(m, y + h / 2 + .05); plate(m, n, rect(w, h), (0, y, .022), two=n == 'bus'); plate(m, 'nopark', rect(.3, .46), (0, y - .5, .022)) if n == 'tow' else None; bolts(m, [(0, y + h * .4, .026), (0, y - h * .4, .026)], .009, .006, 'z')
@M('sign_donot', post=(.05, 2.7, .2), mass=22)
def _(m): upost(m, 2.75); plate(m, 'donot', rect(.76, .76), (0, 2.35, .022))
@M('sign_name', post=(.045, 3.2, .25), mass=24)
def _(m):  # two crossing blades on a round post
    galv(m); m.lathe([(.03, -.3), (.03, 2.86), (.036, 2.87), (.036, 2.95), (0, 2.96)], 10); alu(m, '#9fa4a6'); m.box((0, 2.98, 0), (.05, .05, .02), .004); namesign(m, .92, .23, (0, 3.1, 0)); alu(m, '#9fa4a6'); m.box((0, 3.225, 0), (.05, .03, .05), .003); namesign(m, .92, .23, (0, 3.35, 0), RY(90), lay=NAMES2)
@M('meter', post=(.05, 1.45, .3), mass=30)
def _(m):  # one post, two heads
    galv(m, '#8b9092', .5); m.lathe([(.09, 0), (.09, .012), (.03, .02), (.03, 1.02), (.05, 1.04), (0, 1.06)], 12); m.box((0, 1.06, 0), (.34, .045, .06), .01)
    for x in (-.135, .135):
        paint(m, '#5b656b', .4); m.push((x, 1.08, 0)); m.lathe([(.055, 0), (.075, .05), (.092, .12), (.092, .25), (.075, .33), (.04, .37), (0, .385)], 14, squash=(1, .72)); m.pop(); picture(m, UV('meter'), rrect(.12, .15, .02, 2), (x, 1.285, .0675)); steel(m, '#8f9698', .4); m.box((x, 1.15, .066), (.1, .05, .012), .004)
@M('paystation', post=(.18, 1.7, .5), mass=110)
def _(m):
    conc(m); m.box((0, .03, 0), (.55, .1, .5), .015); paint(m, '#33454e', .35); m.box((0, .78, 0), (.36, 1.42, .28), .025); paint(m, '#0b6e8a', .35); m.prism([(-.15, .0), (.2, .0), (.2, .2), (-.15, .42)], .4, (0, 1.42, 0), RY(90), b=.012); picture(m, UV('pay'), rect(.3, .5), (0, 1.12, .1425)); steel(m, '#9aa1a4', .35); m.box((0, .72, .15), (.16, .06, .03), .006); paint(m, '#1a1a1a', .5); m.box((0, 1.74, -.05), (.34, .012, .26), .003)
    glow(m, 'screen', '#cfe6b8'); m.box((0, 1.16, .1432), (.235, .11, .002), 0)
@M('hydrant', post=(.17, .8, .4), mass=120)
def _(m):
    y, s = '#e7ac14', '#c5c8c9'; iron(m, y, .5); m.lathe([(.13, -.1), (.13, .03), (.19, .035), (.19, .075), (.13, .08), (.125, .1), (.125, .46), (.175, .47), (.175, .51), (.13, .515), (.138, .56), (.15, .62)], 20); iron(m, s, .4); m.lathe([(.16, .62), (.162, .64), (.15, .68), (.115, .735), (.06, .765), (.035, .77), (.035, .8), (0, .8)], 20); m.push((0, .8, 0)); m.lathe([(.028, 0), (.028, .045), (0, .045)], 5); m.pop()
    for a, r, l in ((0, .075, .13), (90, .055, .11), (-90, .055, .11)):
        m.push((0, .4 if a else .36, 0), RY(a)); iron(m, y, .5); m.push((0, 0, .1), RX(90)); m.lathe([(r, 0), (r, l * .45), (r * 1.22, l * .5), (r * 1.22, l * .62)], 14); iron(m, s, .4); m.lathe([(r * 1.18, l * .62), (r * 1.18, l * .95), (r * .9, l), (r * .3, l), (r * .3, l + .035), (0, l + .035)], 14 if a else 16); m.pop(); m.pop()
    bolts(m, [(.158 * math.cos(i * .785), .51, .158 * math.sin(i * .785)) for i in range(8)], .014, .016); bolts(m, [(.165 * math.cos(i * .785 + .3), .075, .165 * math.sin(i * .785 + .3)) for i in range(8)], .015, .018)
    if m.lod == 0: galv(m, '#777777'); q = np.linspace(0, 1, 12); m.tube(np.stack([.1 + .06 * np.sin(q * 3.14), .33 - .08 * np.sin(q * 3.14), .19 - .06 * q], 1), .005, 4)
def slat(m, y, z, w, h=.03, d=.085, a=0): m.push((0, y, z), RX(a)); m.box((0, 0, 0), (w, h, d), .006); m.pop()
@M('bench_a', box=(.95, .85, .33), mass=70)
def _(m):  # wood slats on cast ends
    wood(m, '#9a6a3c', .55); [slat(m, .44, -.17 + i * .098, 1.8, a=-4) for i in range(5)]; [slat(m, .56 + i * .11, -.245 - i * .03, 1.8, .03, .085, 75) for i in range(3)]; iron(m, '#17191a', .4)
    for x in (-.78, 0, .78): m.prism([(-.27, 0), (-.2, 0), (-.13, .36), (.17, .36), (.2, 0), (.27, 0), (.25, .4), (.29, .43), (.27, .62), (.2, .64), (.23, .45), (-.16, .42), (-.27, .86), (-.33, .86), (-.23, .4)], .045, (x, 0, 0), RY(-90), b=.005)
@M('bench_b', box=(1.0, .5, .25), mass=420)
def _(m):  # white terrazzo block of the beach walk
    m.mat('#ddd6c8', AGGR, 0, .5); m.box((0, .4, 0), (2, .13, .5), .02); [m.box((x, .17, 0), (.28, .36, .4), .015) for x in (-.66, .66)]
@M('bin', post=(.29, 1.05, .25), mass=45)
def _(m):
    iron(m, '#25323a', .42); m.lathe([(.25, .02), (.27, .05), (.27, .09), (.25, .1)], 20); m.lathe([(.27, .8), (.3, .82), (.3, .87), (.27, .88)], 20)
    if m.lod < 2:
        for i in range(24 if m.lod == 0 else 14): a = i / (24 if m.lod == 0 else 14) * 6.283; m.push((0, 0, 0), rot((0, 1, 0), a)); m.box((0, .45, .27), (.045, .74, .008), 0); m.pop()
    rubber(m, '#0c0c0c'); m.lathe([(.235, .06), (.235, .84)], 14); iron(m, '#25323a', .42); m.lathe([(.29, .88), (.28, .93), (.2, 1.03), (.13, 1.06), (.12, 1.0), (.12, .92), (0, .92)], 20); picture(m, UV('trash'), rect(.26, .16), (0, .58, .282))
@M('bigbelly', box=(.62, 1.3, .36), mass=160)
def _(m):  # pair of solar compactors
    for x, c in ((-.325, '#2b7a4b'), (.325, '#2d6ea3')): paint(m, '#2c3033', .4); m.box((x, .62, 0), (.62, 1.16, .66), .025); paint(m, c, .38); m.box((x, .55, .335), (.54, .72, .012), .004); paint(m, '#2c3033', .4); m.prism([(-.33, 0), (.33, 0), (.33, .06), (-.33, .16)], .62, (x, 1.2, 0), RY(-90) , b=.01); steel(m, '#8a9093', .4); m.box((x, 1.06, .345), (.42, .16, .03), .01); picture(m, UV('trash'), rect(.34, .2), (x, .66, .3425))
@M('bikerack', box=(1.1, .9, .06), mass=60)
def _(m):
    steel(m, '#c3c7c9', .3)
    for x in (-.9, 0, .9): t = np.linspace(0, math.pi, 9); p = [(x - .3, 0, 0), (x - .3, .55, 0)] + [(x - .3 * math.cos(a), .58 + .3 * math.sin(a), 0) for a in t] + [(x + .3, .55, 0), (x + .3, 0, 0)]; m.tube(p, .025, 8); [m.lathe([(.07, 0), (.07, .01), (0, .012)], 10, at=(x + sx * .3, 0, 0)) for sx in (-1, 1)]
@M('busstop', mass=1200, box=(2.1, 2.6, .75), rays=14, reach=1.2, ads=1)
def _(m):  # opens to +z
    alu(m, '#8f979b', .4); [m.box((x, 1.25, -.62), (.09, 2.5, .09), .008) for x in (-2.0, -.65, .7, 2.0)]; [m.box((x, 1.25, .5), (.09, 2.5, .09), .008) for x in (-2.0, 2.0)]; [m.box((0, y, -.62), (4.0, .06, .06), .006) for y in (.18, 2.2)]; m.box((-2.0, 2.2, -.06), (.06, .06, 1.1), .006)
    n = 9 if m.lod == 0 else 4; z = np.linspace(-.95, .95, n); y = 2.62 - .16 * (z / .95) ** 2 + .04 * z; paint(m, '#e9ebea', .35); G_ = np.stack([np.stack([np.full(n, x), y, z], 1) for x in (-2.25, 2.25)], 0); m.grid(G_, flip=True); m.grid(G_ - V(0, .05, 0), flip=False); alu(m, '#cfd3d4', .35); m.tube(G_[0], .035, 6); m.tube(G_[1], .035, 6); m.box((0, y[-1] - .02, .95), (4.5, .09, .05), .01); m.box((0, y[0] - .02, -.95), (4.5, .09, .05), .01)
    pane(m); [m.box((x, 1.2, -.62), (1.25, 1.9, .012), 0) for x in (-1.32, .02, 1.35)]; m.box((-2.0, 1.2, -.06), (.012, 1.9, 1.0), 0)
    paint(m, '#2b3135', .4); m.box((2.0, 1.25, -.06), (.2, 2.1, 1.3), .02); [picture(m, (0, 0, 1, 1), rect(1.14, 1.72), (2.0 + s * .1015, 1.27, -.06), RY(90 * s), AD, G['ad'], .15) for s in (1, -1)]
    steel(m, '#aeb4b6', .35); [m.box((-.4, .47, -.42 + i * .075), (2.2, .02, .055), .004) for i in range(5)]; [m.box((x, .24, -.28), (.05, .46, .3), .006) for x in (-1.3, .5)]; glow(m, 'bulb', '#ffffff'); m.box((0, 2.47, 0), (2.4, .02, .08), 0); plate(m, 'bus', rect(.3, .5), (2.0, 2.95, .56), R=None, two=True); alu(m, '#8f979b'); m.box((2.0, 2.8, .54), (.04, .7, .03), .004)
for i, c in enumerate(('#b3261e', '#1f5fa8', '#1a7f6d')):
    @M(f'newsbox_{i}', post=(.24, 1.2, .15), mass=38)
    def _(m, i=i, c=c):
        paint(m, c, .38); m.box((0, .72, 0), (.44, .72, .4), .02); m.box((0, 1.13, -.03), (.44, .14, .32), .02); iron(m, '#2a2c2e', .5); m.lathe([(.07, .04), (.07, .37)], 10); m.box((0, .025, 0), (.4, .04, .38), .008); steel(m, '#9da4a6', .35); m.box((0, .82, .203), (.36, .42, .012), .003); picture(m, UV(f'news{i}'), rect(.3, .36), (0, .82, .2105), rough=.1); steel(m, '#777d80', .35); m.box((0, 1.045, .215), (.2, .03, .035), .006); m.box((.13, 1.14, .135), (.06, .09, .02), .003)
@M('bollard_steel', post=(.09, 1.0, .8), mass=80)
def _(m): steel(m, '#c9cdcf', .28); m.lathe([(.1, 0), (.1, .012), (.075, .014), (.075, .93), (.07, .955), (.05, .97), (0, .975)], 16); glow(m, 'bulb', '#ffffff'); m.lathe([(.0765, .84), (.0765, .87)], 16)
@M('bollard_conc', post=(.17, .85, .95), mass=300)
def _(m): conc(m, '#c9c1b2'); m.lathe([(.17, -.05), (.16, .6), (.17, .63), (.17, .7), (.12, .8), (.05, .84), (0, .845)], 16)
def chair(m):
    """a bistro chair with a woven seat, facing +z; origin under the seat"""
    r = .011; alu(m, '#7d5a34', .5); m.mat('#8a5f35', WOOD, 0, .45)
    for x in (-.19, .19): m.tube([(x, 0, .19), (x * .95, .43, .17)], r, 6); m.tube([(x, 0, -.23), (x * .95, .43, -.19), (x * .92, .68, -.23), (x * .8, .84, -.27)] , r, 6)
    q = np.linspace(-1, 1, 7 if m.lod == 0 else 3); m.tube(np.stack([q * .152, .84 + .05 * (1 - q ** 2), -.27 - .02 * (1 - q ** 2)], 1), r, 6); m.mat('#d8c79a', WEAVE, 0, .6, 0, .75); m.box((0, .44, -.01), (.4, .025, .39), .01); g = [[(x, y, z - .035 * (1 - (x / .16) ** 2)) for x in np.linspace(-.165, .165, 4)] for y, z in ((.56, -.21), (.7, -.235), (.82, -.265))]; m.grid(g, two=True)
def umbrella(m, R, H, rise, n, pole, base=True, stripes=False):
    wood(m, pole, .5) if base else paint(m, pole, .3); m.rod((0, 0, 0), (0, H + rise + .04, 0), .024, 8); m.lathe([(.03, 0), (.03, .05), (0, .08)], 8, at=(0, H + rise + .03, 0))
    if base: m.mat('#3b3d3f', CONC, 0, .7); m.lathe([(.27, 0), (.27, .05), (.2, .075), (.05, .08), (.045, .28), (0, .28)], 16)
    for i in range(n):
        a0, a1 = i / n * 2 * math.pi, (i + 1) / n * 2 * math.pi; k = 5 if m.lod == 0 else 3; u = np.linspace(0, 1, k); v = np.linspace(0, 1, k); P = []
        for s in u: r0 = R * s; y = H + rise * (1 - s ** 1.25); P.append([((1 - t) * math.cos(a0) * r0 + t * math.cos(a1) * r0, y + .05 * s * (4 * t * (1 - t)) * -1.0 + 0, (1 - t) * math.sin(a0) * r0 + t * math.sin(a1) * r0) for t in v])
        c = '#ffffff' if stripes and i % 2 else '#f4f1e8'; own = 1 if not stripes or i % 2 == 0 else 0; m.mat(c, CLOTH, 0, .85, G['cloth'], own); m.grid(P, flip=False, two=True)
        e = np.array(P[-1]); val = np.stack([e, e - V(0, .13, 0) + e * V(.02, 0, .02)], 0); m.grid(val, two=True)
        if m.lod == 0: wood(m, pole, .5) if base else galv(m); m.rod((0, H + rise * .98 - .03, 0), (math.cos(a0) * R * .97, H - .03, math.sin(a0) * R * .97), .008, 4, False); m.rod((0, H - .1, 0), (math.cos(a0) * R * .5, H + rise * .52, math.sin(a0) * R * .5), .006, 4, False)
@M('cafe', box=(.95, .8, .95), mass=30, knock='light', rays=14)
def _(m):  # a laid table for four
    steel(m, '#3a3d3f', .4); m.lathe([(.24, 0), (.24, .015), (.05, .03), (.03, .06), (.03, .7), (.09, .72)], 14); m.mat('#e9e5da', AGGR, 0, .25); m.lathe([(0, .72), (.38, .72), (.4, .73), (.4, .748), (.39, .757), (0, .757)], 24)
    for i in range(4):
        a = i * 90 + 45; m.push((0, 0, 0), RY(a)); m.push((0, 0, .68), RY(180 + (7 if i % 2 else -9))); chair(m); m.pop()
        if m.lod < 2:
            m.mat('#f4f3ef', PLASTIC, 0, .15); m.lathe([(0, .76), (.07, .761), (.1, .773), (.125, .782), (.125, .785), (.1, .778), (0, .768)], 18, at=(0, 0, .25)); cloth(m, '#c9543c' if i % 2 else '#f2efe6'); m.box((-.16, .764, .25), (.05, .008, .17), .002); steel(m); m.box((.15, .761, .25), (.012, .003, .17), 0); m.box((.172, .761, .25), (.012, .003, .17), 0)
            if m.lod == 0: m.mat('#dfeef0', PLASTIC, .1, .03, G['glass']); m.lathe([(.005, .83), (.024, .842), (.036, .862), (.041, .885), (.040, .905), (.035, .93)], 20, at=(.12, 0, .12)); m.mat(glow=0); m.lathe([(.029, .757), (.028, .7595), (.006, .763), (.0032, .78), (.0032, .82), (.006, .832)], 10, at=(.12, 0, .12)); m.tube([(.12 + math.cos(q / 18 * 6.2832) * .035, .93, .12 + math.sin(q / 18 * 6.2832) * .035) for q in range(18)], .0009, 4, False, close=True); m.mat(('#b8322a', '#e6cf74')[i % 2], PLASTIC, 0, .1); m.lathe([(.003, .848), (.028, .852), (.036, .885), (0, .885)], 10, at=(.12, 0, .12))
        m.pop()
    if m.lod < 2: m.mat('#2c4a3e', CLOTH, 0, .5); m.prism(rect(.17, .24), .012, (.0, .765, 0), RX(-90) @ RZ(20), b=0); picture(m, UV('menu'), rect(.16, .23), (0, .7725, 0), RX(-90) @ RZ(20)); m.mat('#f7f2e2', PLASTIC, 0, .2); m.lathe([(.03, .757), (.034, .8), (.03, .82), (0, .82)], 10, at=(-.08, 0, .08)); glow(m, 'bulb', '#ffb35a'); m.lathe([(.012, .82), (.008, .84), (0, .85)], 6, at=(-.08, 0, .08))
@M('umbrella_cafe', post=(.04, 2.6, .12), mass=22, rays=12, reach=1.5)
def _(m): umbrella(m, 1.5, 2.25, .55, 8, '#6b5a43', base=True)
@M('umbrella_beach', post=(.03, 2.2, .05), mass=6, rays=12, reach=1.5)
def _(m): umbrella(m, 1.1, 1.95, .42, 8, '#e8e6df', base=False, stripes=True)
@M('lounger', box=(.36, .8, .98), mass=14, knock='light')
def _(m):  # head toward -z, back raised
    m.mat('#f1efe8', PLASTIC, 0, .4); [m.box((x, .29, 0.25), (.045, .05, 1.35), .01) for x in (-.31, .31)]; [m.box((x, .14, z), (.05, .28, .05), .01) for x in (-.31, .31) for z in (-.35, .85)]; [m.box((0, .295, z), (.6, .03, .05), .006) for z in np.linspace(-.3, .85, 7 if m.lod < 2 else 2)]; [(m.push((x, .3, -.38), RX(48)), m.box((0, 0, -.35), (.045, .05, .72), .01), m.pop()) for x in (-.31, .31)]
    m.mat('#ffffff', CLOTH, 0, .9, 0, 1); n = 6 if m.lod == 0 else 3; th = .075
    m.box((0, .355, .27), (.6, th, 1.28), .03); m.push((0, .33, -.36), RX(48)); m.box((0, .045, -.38), (.6, th, .74), .03); m.mat('#f8f6ef', CLOTH, 0, .9, 0, 0); m.box((0, .11, -.6), (.44, .07, .2), .032); m.pop()
    if m.lod == 0: [m.box((0, .394, z), (.6, .004, .012), 0) for z in (-.02, .3, .62)]
@M('planter', box=(.5, .62, .5), mass=600)
def _(m): m.mat('#cfc8ba', AGGR, 0, .7); h = .6; [m.box(c, s, .015) for c, s in (((0, h / 2, .46), (1, h, .08)), ((0, h / 2, -.46), (1, h, .08)), ((.46, h / 2, 0), (.08, h, .84)), ((-.46, h / 2, 0), (.08, h, .84)))]; m.mat('#3a2c20', CONC, 0, .95); m.box((0, h * .43, 0), (.86, h * .86, .86), 0)
@M('planter_round', post=(.45, .7, .85), mass=300)
def _(m): m.mat('#e4dfd3', PLASTIC, 0, .5); m.lathe([(.26, 0), (.3, .03), (.44, .5), (.46, .66), (.42, .68), (.4, .64), (.38, .58)], 22, crease=50); m.mat('#3a2c20', CONC, 0, .95); m.lathe([(0, .57), (.39, .58)][::-1], 14)
@M('cone', post=(.15, .72, .0), mass=4, knock='light')
def _(m): plastic(m, '#ef4d12', .5); m.prism(rrect(.38, .38, .04, 2), .035, (0, .018, 0), RX(-90), b=.006); m.lathe([(.135, .035), (.11, .2)], 16); m.mat('#f3f3f0', CLOTH, 0, .35); m.lathe([(.1095, .2), (.092, .32)], 16); plastic(m, '#ef4d12', .5); m.lathe([(.092, .32), (.08, .4)], 16); m.mat('#f3f3f0', CLOTH, 0, .35); m.lathe([(.0795, .4), (.068, .48)], 16); plastic(m, '#ef4d12', .5); m.lathe([(.068, .48), (.032, .7), (.02, .71), (.02, .6)], 16)
@M('barrier', box=(.95, 1.05, .3), mass=60)
def _(m):  # water-filled plastic
    plastic(m, '#f05a1a', .5, 0); m.prism([(-.29, 0), (.29, 0), (.29, .18), (.14, .42), (.1, 1.0), (.07, 1.04), (-.07, 1.04), (-.1, 1.0), (-.14, .42), (-.29, .18)], 1.86, (0, 0, 0), RY(90), b=.02); plastic(m, '#efeee8'); [m.box((x, .72, 0), (.3, .22, .235), .02) for x in (-.5, .5)]; rubber(m); [m.box((x, .06, 0), (.35, .13, .6), .01) for x in (-.5, .5)]
@M('barricade', box=(1.2, 1.5, .4), mass=34, knock='light')
def _(m):
    galv(m, '#8a8f91'); [m.box((x, .76, 0), (.05, 1.5, .05), .004) for x in (-.85, .85)]; [m.box((x, .03, 0), (.06, .06, 1.1), .005) for x in (-.85, .85)]; [plate(m, 'barrier', rect(2.4, .2), (0, y, .036), two=True, th=.02, back='#e9e7e0') for y in (.62, 1.0, 1.38)]; plate(m, 'closed', rect(1.2, .46), (0, 1.72, .036), th=.004); glow(m, 'yellow', '#c98a10'); [m.lathe([(.08, 0), (.085, .05), (.08, .1), (0, .13)], 12, at=(x, 1.5, 0)) for x in (-.85, .85)]
@M('dumpster', box=(.95, 1.45, .75), mass=520)
def _(m):
    paint(m, '#245c3a', .5); m.prism([(-.72, .12), (.62, .12), (.75, 1.0), (.75, 1.25), (-.75, 1.42), (-.75, .5)], 1.8, (0, 0, 0), RY(-90), b=.01); [m.box((x, .7, .78), (.06, .8, .07), .005) for x in (-.6, 0, .6)]; [m.box((x, .72, .1), (.1, .2, 1.0), .01) for x in (-.97, .97)]; m.box((0, 1.24, .77), (1.84, .07, .06), .005); rubber(m, '#26282a', .6)
    for x in (-.45, .45): m.push((x, 1.36, 0), RX(6.4)); m.box((0, 0, 0), (.88, .05, 1.54), .015); [m.box((0, .03, z), (.8, .03, .04), .01) for z in (-.4, 0, .4)] if m.lod < 2 else 0; m.pop()
    [(m.push((x, .07, z), RZ(90)), m.lathe([(0, -.03), (.07, -.03), (.07, .03), (0, .03)], 10), m.pop()) for x in (-.75, .75) for z in (-.5, .5)]; picture(m, UV('dump'), rect(.7, .28), (-.3, .8, .762), RX(8))
@M('ac_unit', box=(.55, 1.1, .55), mass=200)
def _(m):
    m.mat('#c9c7bd', LOUVRE, .2, .5); m.box((0, .5, 0), (1.0, .82, 1.0), .01); paint(m, '#c4c2b8', .5); m.box((0, .95, 0), (1.04, .1, 1.04), .012); [m.box((x, .5, z), (.05, .9, .05), .004) for x in (-.5, .5) for z in (-.5, .5)]; galv(m); m.box((0, .05, 0), (1.05, .08, .9), .005); m.mat('#30302f', MESH, .4, .6); m.lathe([(.4, 1.0), (.41, 1.05), (.2, 1.075), (0, 1.08)], 18)
@M('ac_big', box=(2.2, 2.2, 1.1), mass=2000)
def _(m):  # the roof-top package unit
    paint(m, '#bdbdb6', .5); m.box((0, 1.05, 0), (4.2, 1.7, 2.1), .015); m.mat('#a9aaa5', LOUVRE, .2, .5); [m.box((x, 1.05, s * 1.055), (1.1, 1.3, .02), 0) for x in (-1.35, 1.35) for s in (-1, 1)]; m.box((2.11, 1.05, 0), (.02, 1.3, 1.7), 0); galv(m); [m.box((x, .1, 0), (.12, .2, 2.2), 0) for x in (-1.8, 0, 1.8)]; m.box((-2.3, 1.3, .2), (.5, .6, .9), .01); m.box((-2.5, .7, .2), (.4, 1.4, .8), .01); m.mat('#30302f', MESH, .4, .6)
    for x in (.6, 1.5): m.lathe([(.38, 1.9), (.4, 1.98), (.2, 2.0), (0, 2.01)], 16, at=(x, 0, 0))
@M('fence_link', box=(1.22, 1.85, .04), mass=30)
def _(m):  # 2.4 m of chain link
    galv(m, '#a5abad', .45); [m.rod((x, -.1, 0), (x, 1.86, 0), .03, 8) for x in (-1.2, 1.2)]; m.rod((-1.2, 1.8, 0), (1.2, 1.8, 0), .02, 6); m.mat('#b4babc', MESH, .7, .45, G['glass']); m.box((0, .92, 0), (2.38, 1.72, .004), 0)
@M('fence_picket', box=(1.22, 1.3, .04), mass=40)
def _(m):  # 2.4 m of white aluminium pickets
    paint(m, '#e9ebea', .35); m.box((-1.2, .65, 0), (.06, 1.36, .06), .005); m.box((-1.2, 1.36, 0), (.08, .03, .08), .01); [m.box((0, y, 0), (2.4, .04, .03), .003) for y in (.15, 1.18)]; k = {0: 19, 1: 19, 2: 10}[m.lod]; [m.box((-1.2 + (i + 1) / (k + 1) * 2.4, .7, 0), (.02 if m.lod < 2 else .03, 1.14, .02), 0) for i in range(k)]
@M('flagpole', post=(.09, 9.5, .85), mass=160)
def _(m):
    conc(m); m.lathe([(.35, 0), (.35, .12), (0, .12)], 18); alu(m, '#d5d8d9', .25); m.lathe([(.08, .12), (.075, 1), (.04, 9.4), (0, 9.42)], 12); m.mat('#d9a93a', STEEL, 1, .25); m.lathe([(0, 9.4), (.05, 9.42), (.07, 9.49), (.05, 9.55), (0, 9.58)], 10); nx, ny = {0: (16, 7), 1: (9, 4), 2: (5, 3)}[m.lod]; g = [[(.05 + 2.4 * i / (nx - 1), 9.2 - 1.45 * j / (ny - 1), 0) for i in range(nx)] for j in range(ny)]; a, b, c, d = UV('usflag'); t = [[(a + (c - a) * i / (nx - 1), b + (d - b) * j / (ny - 1)) for i in range(nx)] for j in range(ny)]; W = np.zeros((ny, nx, 4)); W[..., 1] = .8; W[..., 2] = 18 / 255; W[..., 3] = np.linspace(0, 1, nx)[None]; m.lay = SIGN; m.grid(g, np.array(t), two=True, w=W, col=np.ones((ny, nx, 3)))
@M('billboard', post=(.55, 9, 1), mass=9000, rays=12, reach=2, ads=1)
def _(m):  # one column, a face each way, 14.6 x 4.3 m
    galv(m, '#8d9294', .55); m.lathe([(.5, -.3), (.5, 9.0), (0, 9.0)], 18); m.box((0, 9.4, 0), (13.5, .5, .5), .02); paint(m, '#3c4144', .5)
    for s in (1, -1):
        m.push((0, 0, 0), RY(0 if s > 0 else 180)); m.box((0, 11.9, .62), (14.8, 4.5, .12), .02); picture(m, (0, 0, 1, 1), rect(14.6, 4.28), (0, 11.9, .685), None, AD, G['ad'], .4); galv(m, '#7d8385', .5); m.box((0, 9.5, 1.15), (14.6, .05, .7), .01); [m.box((x, 9.35, .8), (.08, .1, 1.4), 0) for x in np.linspace(-6.5, 6.5, 6)]; [m.rod((x, 9.55, 1.45), (x, 9.7, 2.1), .025, 5) for x in (-5, -1.7, 1.7, 5)]; paint(m, '#2a2d2f'); [m.box((x, 9.72, 2.15), (.5, .1, .25), .02) for x in (-5, -1.7, 1.7, 5)]; paint(m, '#3c4144', .5)
        if m.lod == 0: [m.rod((x, 9.5, .3), (x, 14, .55), .05, 5) for x in np.linspace(-6.5, 6.5, 5)]; galv(m, '#9aa0a2'); [m.rod((-7.3, y, 1.5), (7.3, y, 1.5), .015, 4) for y in (10.0, 10.5)]; [m.rod((x, 9.5, 1.5), (x, 10.5, 1.5), .015, 4) for x in np.linspace(-7.3, 7.3, 9)]; paint(m, '#3c4144', .5)
        m.pop()
@M('gantry', post=(.3, 7.5, 1), mass=6000, rays=12, reach=2)
def _(m):  # a cantilever over the motorway: column at the origin, arm to -x, two green panels
    conc(m); m.lathe([(.7, -.3), (.7, .7), (0, .7)], 16); galv(m); m.lathe([(.3, .7), (.24, 8.3), (0, 8.35)], 14); L = 13
    for y, z in ((7.6, -.4), (7.6, .4), (6.2, -.4), (6.2, .4)): m.rod((.1, y, z), (-L, y, z), .06, 7)
    k = 9 if m.lod < 2 else 4
    for i in range(k + 1): x = -L * i / k; [m.rod((x, 6.2, z), (x, 7.6, z), .03, 4, False) for z in (-.4, .4)]; m.rod((x, 6.2, -.4), (x, 6.2, .4), .03, 4, False); i < k and m.lod < 2 and [m.rod((x, 6.2 if i % 2 else 7.6, z), (-L * (i + 1) / k, 7.6 if i % 2 else 6.2, z), .03, 4, False) for z in (-.4, .4)]
    for i, x in enumerate((-4.2, -9.9)): alu(m, '#a9afb1', .5); m.box((x, 6.95, .55), (5.2, 3.0, .05), .01); picture(m, (0, i * .5, 1, i * .5 + .5), rrect(5.2, 3.0, .15, 3), (x, 6.95, .58), None, NAMES)
@M('powerpole', post=(.17, 11, .96), mass=900)
def _(m):
    wood(m, '#6d5a48', .85); m.lathe([(.17, -.4), (.12, 11), (0, 11.02)], 12); m.box((0, 10.4, .14), (2.4, .11, .1), .008); m.box((0, 8.4, .13), (.9, .09, .08), .008); m.mat('#8a7a69', PLASTIC, 0, .25); [m.lathe([(.02, 0), (.05, .03), (.03, .05), (.055, .08), (.03, .1), (.04, .14), (0, .16)], 10, at=(x, 10.455, .14)) for x in (-1.1, -.45, .45, 1.1)]; galv(m, '#8b8f8d', .5); m.lathe([(0, 8.7), (.24, 8.7), (.25, 8.74), (.25, 9.5), (.23, 9.56), (.1, 9.6), (0, 9.6)], 16, at=(.02, 0, -.42)); [m.lathe([(.02, 9.6), (.045, 9.68), (.03, 9.74), (.04, 9.82), (0, 9.86)], 8, at=(x, 0, -.42)) for x in (-.1, .14)]; m.box((0, 9.3, -.2), (.1, .5, .2), .01); rubber(m); m.rod((.13, -.3, .05), (.1, 8.6, .05), .02, 5, False)
@M('volleyball', box=(4.6, 2.5, .1), mass=60)
def _(m):
    wood(m, '#a88a62', .8); [m.rod((x, -.4, 0), (x, 2.6, 0), .06, 8) for x in (-4.6, 4.6)]; m.mat('#22262a', MESH, 0, .8, G['glass']); m.box((0, 1.95, 0), (8.6, .9, .004), 0); m.mat('#f4c21b', CLOTH, 0, .7); m.box((0, 2.42, 0), (8.6, .07, .012), 0); m.box((0, 1.48, 0), (8.6, .05, .01), 0); m.mat('#e9e6da', CLOTH, 0, .8); [m.tube([(x, 2.42, 0), (x * 1.07, 2.44, 0)], .006, 4) for x in (-4.3, 4.3)]; [m.rod((s * 4.6, 2.5, 0), (s * 6.2, 0, 0), .005, 4) for s in (-1, 1)]
@M('shower', post=(.09, 2.4, .7), mass=160)
def _(m):
    conc(m, '#cfc8bb'); m.box((0, .03, 0), (1.5, .08, 1.5), .01); steel(m, '#cdd2d4', .25); m.lathe([(.08, .06), (.075, 2.25), (.05, 2.32), (0, 2.34)], 14)
    for a in (0, 180): m.push((0, 0, 0), RY(a)); m.tube([(0, 2.1, .06), (0, 2.18, .25), (0, 2.12, .36)], .016, 7); m.push((0, 2.1, .38), RX(20)); m.lathe([(.02, .02), (.06, -.01), (.06, -.03), (0, -.03)], 12); m.pop(); m.push((0, 1.1, .08), RX(90)); m.lathe([(.035, 0), (.035, .02), (0, .03)], 10); m.pop(); m.pop()
    m.push((0, .45, .075)); m.tube([(0, 0, 0), (0, .02, .07), (0, -.02, .1)], .012, 6); m.pop()
@M('swimsign', post=(.05, 2.1, .2), mass=20)
def _(m): wood(m, '#8c7658', .8); m.box((0, .95, 0), (.09, 2.1, .09), .006); plate(m, 'swim', rect(.8, .5), (0, 1.75, .05))
# ---- what people and the city leave about
def towel(m, n, at, a):
    """a beach towel on the sand: soft folds, one corner turned over"""
    m.push(at, RY(a)); k, l = {0: (13, 7), 1: (6, 4), 2: (2, 2)}[m.lod]; r = np.random.default_rng(n * 7 + int(abs(a))); z, x = np.linspace(-.92, .92, k), np.linspace(-.46, .46, l); X, Z = np.meshgrid(x, z); Y = .022 + .012 * np.sin(Z * 7 + r.random() * 6) * np.cos(X * 6 + r.random() * 6) + .016 * np.exp(-((X - .1) / .06) ** 2) * (Z > .2); u = UV(f'towel{n}'); T = np.stack([u[0] + (X + .46) / .92 * (u[2] - u[0]), u[1] + (Z + .92) / 1.84 * (u[3] - u[1])], 2); m.mat('#ffffff', SIGN, 0, .95, 0, 0); m.grid(np.stack([X + .015 * np.sin(Z * 5), Y, Z], 2), T, two=True); m.pop()
def ball(m, c, r, seg=14, sq=1.): a = np.linspace(-math.pi / 2, math.pi / 2, 9 if m.lod == 0 else 5); m.lathe(np.stack([np.cos(a) * r, np.sin(a) * r * sq], 1), seg, at=c, crease=80)
def tote(m, at, c, a=0): m.push(at, RY(a)); m.mat(c, WEAVE, 0, .8, 0, 0); m.prism([(-.2, 0), (.2, 0), (.26, .3), (-.26, .3)], .16, (0, 0, 0), b=.03); m.lod == 0 and [m.tube([(-.12, .29, z), (-.09, .43, z), (.09, .43, z), (.12, .29, z)], .009, 5) for z in (-.07, .07)]; m.pop()
def cooler(m, at, c, a=0): m.push(at, RY(a)); plastic(m, c, .4); m.box((0, .17, 0), (.52, .32, .32), .03); plastic(m, '#f3f2ec', .35); m.box((0, .36, 0), (.54, .07, .34), .025); m.lod < 2 and m.tube([(-.28, .25, 0), (-.28, .43, 0), (.28, .43, 0), (.28, .25, 0)], .012, 5); m.pop()
def flops(m, at, c): [(m.push(np.asarray(at) + V(s * .07, 0, s * .05), RY(12 * s)), m.mat(c, RUBBER, 0, .7, 0, 0), m.box((0, .012, 0), (.09, .02, .25), .008), m.pop()) for s in (-1, 1)] if m.lod == 0 else 0
def lowchair(m, at, a):
    m.push(at, RY(a)); alu(m, '#cfd3d4', .35); [m.tube([(x, .02, .28), (x, .24, .22), (x, .22, -.22), (x, .02, -.3)], .011, 5) for x in (-.27, .27)]; [m.tube([(x, .2, -.2), (x, .72, -.44)], .011, 5) for x in (-.27, .27)]; m.mat('#ffffff', CLOTH, 0, .85, G['cloth'], 1); m.grid([[(x, y - .03 * (1 - (x / .26) ** 2), z) for x in np.linspace(-.26, .26, 4)] for y, z in ((.25, .24), (.2, 0), (.21, -.2), (.45, -.32), (.71, -.44))], two=True); m.pop()
@M('beach_a', box=(.9, .3, .9), mass=6, knock='light')
def _(m): towel(m, 0, (-.6, 0, 0), 4); towel(m, 1, (.55, 0, .1), -7); tote(m, (0, 0, -1.0), '#c9a46a', 20); cooler(m, (1.2, 0, -.7), '#c8322b', -14); flops(m, (.0, 0, 1.0), '#2a8fa6')
@M('beach_b', box=(.9, .3, .9), mass=8, knock='light')
def _(m): towel(m, 2, (.7, 0, .2), 9); lowchair(m, (-.55, 0, -.2), 6); lowchair(m, (-1.3, 0, 0), -10); cooler(m, (-.95, 0, -.95), '#2d6ea3', 8); tote(m, (.2, 0, -.95), '#e8dcc0', -30); m.lod < 2 and [plastic(m, '#f0c419', .4), m.lathe([(.07, 0), (.095, .17), (.1, .18), (.085, .02), (0, .02)], 12, at=(1.6, 0, .9))]
@M('beach_c', box=(.9, .3, .9), mass=4, knock='light')
def _(m): towel(m, 1, (0, 0, 0), -3); tote(m, (.75, 0, -.6), '#31616e', 40); flops(m, (-.7, 0, .7), '#d9543f'); plastic(m, '#f4f1e6', .45); ball(m, (-.95, .12, -.5), .125)
@M('rubbish', box=(.8, .6, .45), mass=26, knock='light')
def _(m):  # black sacks by the kerb on collection day, a flattened box behind
    r = np.random.default_rng(5)
    for i, (x, z, s, y) in enumerate(((-.5, 0, .33, 0), (.08, .06, .37, 0), (.62, -.04, .30, 0), (-.2, -.3, .3, .0), (-.18, .04, .27, .42))):
        n, k = {0: (18, 11), 1: (11, 7), 2: (6, 4)}[m.lod]; th = np.linspace(0, 2 * math.pi, n + 1); ph = np.linspace(0, math.pi, k); q = r.random(6) * 6; A, B = np.meshgrid(th, ph); w = 1 + .06 * np.sin(A * 3 + q[0] + B * 2) + .045 * np.sin(A * 7 + q[1]) * np.sin(B) + .03 * np.sin(A * 11 + B * 5 + q[2]); w = w * np.where(B < .45, .55 + B, 1); R_ = np.sin(B) * s * w; Y = np.clip(-np.cos(math.pi - B) * -1, -1, 1); Y = np.cos(B) * s * .95 * w; Y = np.maximum(Y, -s * .62) + s * .62; P = np.stack([x + R_ * np.cos(A), y + Y, z + R_ * np.sin(A)], 2); m.mat(('#121314', '#17181a', '#101112', '#1d1f22', '#141516')[i], PLASTIC, 0, .28, 0, 0); m.grid(P, flip=True); m.lathe([(.05, 0), (.028, .05), (.06, .11), (.07, .13)], 8, at=(x, y + s * 1.5, z))
    m.mat('#a57f53', CONC, 0, .9); m.push((.35, .38, -.42), RX(-16)); m.box((0, 0, 0), (.8, .72, .03), .003); m.pop()
@M('cabinet', box=(.4, 1.55, .3), mass=600)
def _(m):  # the box that runs the traffic lights, with what people stick on it
    conc(m); m.box((0, .05, 0), (.95, .16, .75), .015); alu(m, '#aab0b0', .5); m.box((0, .84, 0), (.76, 1.42, .56), .012); m.box((0, 1.57, 0), (.82, .05, .62), .012); m.box((0, .82, .288), (.66, 1.26, .02), .006); steel(m, '#7d8486', .35); m.box((.24, .86, .31), (.03, .16, .03), .006); m.mat('#8f9595', LOUVRE, .5, .5); m.box((0, .34, .3), (.42, .16, .006), 0)
    for i, (n, w, h, x, y, a, z) in enumerate((('post2', .13, .19, -.2, 1.1, 7, 1), ('news1', .1, .12, -.05, 1.02, -12, 1), ('post4', .12, .17, .1, 1.2, -4, 1), ('guard', .22, .045, -.16, .76, 3, 1), ('st2', .1, .075, .02, .66, 18, 1), ('swim', .12, .08, .16, .62, -9, 1))):
        u = UV(n); picture(m, u, rect(w, h), (x, y, .3005 + i * .0004), RZ(a), AD if n.startswith('post') else SIGN, 0, .5, (.92, .9, .86)) if not n.startswith('post') else (paint(m, ('#e0492f', '#f2f0e6', '#2a2d30', '#3b9bd1')[i % 4], .4), m.prism(rrect(w * .8, h * .6, .02, 3), .0015, (x, y, .3005 + i * .0004), RZ(a), b=0))
    [(paint(m, c, .5), m.prism(rrect(w, h, .02, 2), .0015, (.3815, y, z), RY(90) @ RZ(a), b=0)) for c, w, h, y, z, a in (('#f0c419', .14, .1, 1.15, .05, 9), ('#f4f2ea', .1, .13, .98, -.1, -14), ('#1f1f22', .16, .07, 1.3, -.05, 3))]
@M('ropefence', box=(1.5, .9, .05), mass=20, knock='light')
def _(m):  # 3 m of the posts and ropes that keep feet off the dunes
    m.mat('#a08c6e', WOOD, 0, .85, 0, 0); m.lathe([(.055, -.4), (.05, .92), (.03, .95), (0, .95)], 9, at=(-1.5, 0, 0)); m.mat('#d8ccae', WEAVE, 0, .9); q = np.linspace(0, 1, 9 if m.lod == 0 else 4); [m.tube(np.stack([-1.5 + 3 * q, y - .09 * np.sin(q * math.pi), 0 * q], 1), .012 if m.lod < 2 else .016, 5, False) for y in (.82, .5)]
@M('beachbin', post=(.3, .95, .1), mass=22)
def _(m): plastic(m, '#2f7f9a', .5); m.lathe([(.27, 0), (.28, .02), (.29, .3), (.3, .32), (.29, .34), (.295, .6), (.305, .62), (.295, .64), (.3, .88), (.31, .9), (.285, .9), (.27, .5), (0, .45)], 18); plate(m, 'trash', rect(.26, .16), (0, .72, .301))
