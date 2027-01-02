"""The second lot of street furniture (Dec 26), measured on photographs of Ocean Drive, Collins Avenue, Brickell and the Venetian Causeway.
 heavy.sh blender blender -b --python street2.py -- [name ...]     then pack.py geo.   everything faces +z; the pictures come from signs2.py"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
_a = sys.argv; only = _a[_a.index('--') + 1:] if '--' in _a else []; sys.argv = [_a[0], '--', 'nothing at all']; import street as S; sys.argv = _a
from hard import *
from street import base, umbrella, ball
def M(name, lods=3, **meta):
    def d(f):
        if not only or any(name.startswith(o) for o in only): make(name, built(f), lods, **meta)
        return f
    return d
ring = lambda r, n, z=0., x=0., y=0.: [(x + r * math.cos(a), y + r * math.sin(a), z) for a in np.arange(n) / n * 2 * math.pi]
white = lambda m, r=.35: m.mat('#f2f2ee', CLOTH, 0, r, 0, 0)
# ---- on the road
@M('cone_tall', post=(.16, .95, .0), mass=5, knock='light')
def _(m):  # the city's own: tall, a heavy black foot, two bands
    rubber(m, '#17181a', .75); m.prism(rrect(.42, .42, .06, 2), .05, (0, .025, 0), RX(-90), b=.012); plastic(m, '#f04e17', .42); m.lathe([(.155, .05), (.15, .075), (.127, .3)], 18); white(m); m.lathe([(.1285, .3), (.106, .5)], 18); plastic(m, '#f04e17', .42); m.lathe([(.1055, .5), (.098, .57)], 18); white(m); m.lathe([(.0985, .57), (.087, .67)], 18); plastic(m, '#f04e17', .42); m.lathe([(.0865, .67), (.052, .96), (.046, .985), (.03, .99), (.03, .9)], 18)
@M('armadillo', lods=3, mass=9)
def _(m):  # the ribbed rubber backs between the bicycle lane and the cars
    n = {0: 13, 1: 7, 2: 4}[m.lod]; k = {0: 9, 1: 5, 2: 3}[m.lod]; x, a = np.linspace(-1, 1, n), np.linspace(0, math.pi, k); m.mat('#202123', RUBBER, 0, .7, 0, 0); H = .125 * (1 - np.abs(x) ** 2.6) + .004 + (.012 * (np.arange(n) % 2) if m.lod == 0 else 0); W = .085 + .035 * (1 - np.abs(x) ** 3)
    m.grid([[(X * .41, h * math.sin(q), -w * math.cos(q)) for q in a] for X, h, w in zip(x, H, W)], flip=True); white(m, .3)
    if m.lod < 2: [m.box((s * .2, .11, 0), (.05, .02, .1), .003) for s in (-1, 1)]
@M('paddle', post=(.12, 1.15, .0), mass=7, knock='light')
def _(m):  # "state law: to walkers within crosswalk", on a rubber foot in the middle of the road
    rubber(m, '#1b1c1e', .75); m.prism(ngon(8, .27, .39), .06, (0, .03, 0), RX(-90), b=.015); m.box((0, .12, 0), (.1, .16, .07), .012); plate(m, 'paddle', rrect(.31, .88, .025, 3), (0, .66, 0), th=.012, back='#d7e021', two=True)
# ---- before the restaurants and hotels
for i, (n, c) in enumerate((('chalk0', '#6d4a2c'), ('chalk1', '#1f5a52'), ('board2', '#f0efe8'))):
    @M(f'board_{i}', box=(.3, 1.1, .3), mass=9, knock='light')
    def _(m, n=n, c=c):
        for s in (1, -1):
            m.push((0, 0, 0), RY(0 if s > 0 else 180)); m.push((0, .55, .15), RX(-14)); paint(m, c, .55); m.box((0, 0, 0), (.6, 1.06, .022), .004); picture(m, UV(n), rect(.56, .86), (0, .06, .0125), rough=.7); m.pop(); m.pop()
        steel(m, '#8a8f92', .4); m.lod == 0 and [m.rod((x, .5, -.17), (x, .5, .17), .004, 4) for x in (-.29, .29)]
@M('valet', box=(.34, 1.2, .28), mass=44, rays=14, reach=1.2)
def _(m):  # the desk with the keys, its sign and its umbrella
    paint(m, '#17191c', .4); m.box((0, .56, 0), (.62, 1.0, .46), .015); m.push((0, 1.1, .02), RX(14)); m.box((0, 0, 0), (.68, .035, .54), .01); m.pop(); rubber(m, '#111111'); [m.lathe([(0, 0), (.04, 0), (.045, .03), (.03, .06), (0, .06)], 8, at=(x, 0, z)) for x in (-.24, .24) for z in (-.17, .17)]; steel(m, '#c8a45a', .3); m.box((0, .3, .232), (.5, .01, .008), 0); m.box((0, .86, .232), (.5, .01, .008), 0); picture(m, UV('valet'), rect(.44, .4), (0, .58, .2325), rough=.35)
    m.push((0, .0, -.38)); umbrella(m, 1.15, 2.3, .45, 8, '#2a2c2e', base=True); m.pop()
# ---- lamps of the park with the banners of the season
def banner(m, n, x, y, w=.72, h=1.95):
    s = 1 if x > 0 else -1; galv(m, '#c5c9ca', .4); [m.rod((0, yy, 0), (x + s * w / 2 + s * .04, yy, 0), .014, 6) for yy in (y + h / 2 + .02, y - h / 2 - .02)]
    k = {0: 7, 1: 4, 2: 2}[m.lod]; u = UV(n); v = np.linspace(0, 1, k); p = [[(x - w / 2 + w * a, y + h / 2 - h * b, .035 * math.sin(b * math.pi) * math.sin(a * 3 + 1)) for a in v] for b in v]; t = [[(u[0] + (u[2] - u[0]) * a, u[1] + (u[3] - u[1]) * b) for a in v] for b in v]; back = [[(u[2] - (u[2] - u[0]) * a, u[1] + (u[3] - u[1]) * b) for a in v] for b in v]
    m.mat('#ffffff', SIGN, 0, .75, 0, 0); m.grid(p, np.array(t), flip=True); m.grid(np.array(p) - V(0, 0, .004), np.array(back))   # (each side looks away from the other: turned the other way, the rays that measure shade began in the back sheet, and a black smear lay on the lettering)
for i in range(3):
    @M(f'lamp_park_{i}', post=(.12, 5.4, .7), mass=170, lamps=[(0, 5.15, 0)])
    def _(m, i=i):  # white tapered column with a flat hat
        paint(m, '#eeede6', .4); m.lathe([(.2, -.05), (.2, .05), (.15, .09), (.12, .4), (.085, 1.4), (.065, 4.7), (.09, 4.76), (.09, 4.84), (.05, 4.9)], 18); glow(m, 'lamp', '#fbf3df'); m.lathe([(.05, 4.9), (.15, 4.98), (.16, 5.12), (.1, 5.2)], 16); paint(m, '#eeede6', .4); m.lathe([(.1, 5.19), (.43, 5.21), (.44, 5.24), (.2, 5.31), (.05, 5.36), (0, 5.42)], 20); m.box((0, .75, .115), (.09, .2, .02), .004); m.push((0, 0, 0), RY(-90)); banner(m, f'banner{i}', .5, 3.75); m.pop()
    @M(f'lamp_twinb_{i}', post=(.12, 9, .75), mass=300, lamps=[(0, 9.3, 2.0), (0, 9.3, -2.0)])
    def _(m, i=i):
        S.twin(m); m.push((0, 0, 0), RY(-90)); banner(m, f'banner{i}', .56, 5.2, .78, 2.12); banner(m, f'banner{(i + 1) % 3}', -.56, 5.2, .78, 2.12); m.pop()   # (across the street, so that whoever drives along it reads them)
# ---- stops and signs
@M('busflag', post=(.045, 3.1, .22), mass=26)
def _(m): paint(m, '#1aa05c', .4); m.lathe([(.034, -.2), (.034, 3.2), (0, 3.22)], 10); a, b, c, d = UV('busround'); plate(m, 'busround', ngon(20, .27), (0, 3.02, .042), two=True, back='#0e7a46'); plate(m, 'busroutes', rrect(.44, .74, .03, 3), (0, 2.32, .042), two=True, back='#0f8a4b')
@M('trolley', post=(.045, 2.6, .22), mass=22)
def _(m): galv(m); m.lathe([(.032, -.2), (.032, 2.55), (0, 2.57)], 8); plate(m, 'trolley', ngon(20, .24), (0, 2.3, .04), two=True, back='#1d3f8f'); paint(m, '#1f5fae', .4); m.box((0, 1.62, .038), (.24, .62, .006), 0)
def under(m, h, w, y): galv(m, '#c9dc1a', .4)
@M('sign_pedx', post=(.05, 2.7, .2), mass=22)
def _(m): upost(m, 2.8); q = .38; a, b, c, d = UV('pedx'); plate(m, 'pedx', [(0, -q * 1.414), (q * 1.414, 0), (0, q * 1.414), (-q * 1.414, 0)], (0, 2.35, .022)); paint(m, '#c9dc1a', .4); m.box((0, 1.66, .022), (.6, .3, .004), 0); paint(m, '#111111', .5); m.push((0, 1.66, .0255), RZ(-45)); m.prism([(-.17, -.02), (.07, -.02), (.07, -.07), (.17, 0), (.07, .07), (.07, .02), (-.17, .02)], .002, b=0); m.pop()
@M('sign_stophere', post=(.05, 2.5, .2), mass=20)
def _(m): upost(m, 2.6); plate(m, 'stophere', rrect(.6, .6, .03, 3), (0, 2.2, .022))
# ---- wheels to hire
def scooter(m):
    paint(m, '#e9ebea', .35, 1.); m.box((0, .15, -.05), (.15, .045, .62), .012); rubber(m, '#1a1b1c', .85); m.box((0, .176, -.05), (.12, .008, .5), 0)
    for z in (-.42, .5): m.push((0, .105, z), RZ(90)); rubber(m, '#141516', .8); m.lathe([(.055, -.022), (.1, -.022), (.105, -.01), (.105, .01), (.1, .022), (.055, .022)], 16); alu(m, '#9ba1a4'); m.lathe([(0, -.02), (.056, -.02), (.056, .02), (0, .02)], 10); m.pop()
    paint(m, '#2a2d30', .4); m.tube([(0, .17, .26), (0, .22, .36), (0, .27, .43)], .028, 8); m.tube([(0, .13, .5), (0, .3, .45)], .024, 8); paint(m, '#e9ebea', .35, 1.); m.tube([(0, .28, .455), (0, 1.1, .31)], .032, 10); paint(m, '#1d1f21', .5); m.tube([(-.23, 1.13, .28), (-.1, 1.15, .305), (.1, 1.15, .305), (.23, 1.13, .28)], .014, 7); m.box((0, 1.165, .3), (.08, .03, .09), .008); m.tube([(0, .2, -.32), (0, .235, -.42), (0, .2, -.52)], .03, 6); m.tube([(.05, .14, .06), (.13, .01, .02)], .009, 5); glow(m, 'tail', '#a01010'); m.box((0, .2, -.535), (.05, .03, .01), 0); [rubber(m, '#1b1c1d'), [m.tube([(s * .15, 1.137, .29), (s * .235, 1.128, .278)], .019, 7) for s in (-1, 1)]]
@M('escooter', box=(.2, 1.15, .5), mass=18, knock='light')
def _(m): m.push((0, 0, 0), RZ(-4)); scooter(m); m.pop()
@M('escooter_down', box=(.4, .3, .5), mass=18, knock='light')
def _(m): m.push((.45, .06, 0), RZ(80)); scooter(m); m.pop()
def bicycle(m, c='#1a9bc7'):
    n = {0: 18, 1: 10, 2: 6}[m.lod]
    for z in (-.53, .53):
        m.push((0, .335, z), RY(90)); rubber(m, '#151617', .8); m.tube(ring(.315, n), .021, 6, close=True); alu(m, '#b5babd'); m.tube(ring(.288, n), .012, 4, close=True); m.lathe([(0, -.05), (.03, -.05), (.03, .05), (0, .05)], 8, R=RX(90)); m.lod == 0 and [m.rod((0, 0, s * .02), (.285 * math.cos(a), .285 * math.sin(a), 0), .0022, 3, False) for s, a in ((1 if i % 2 else -1, i / 16 * 6.283) for i in range(16))]; paint(m, c, .35); a = np.linspace(.35, 2.6, 9 if m.lod == 0 else 4) if z < 0 else np.linspace(.9, 2.7, 7 if m.lod == 0 else 4); m.grid([[(math.cos(q) * .355, math.sin(q) * .355, w) for w in (-.03, .03)] for q in a], two=True); m.pop()
    paint(m, c, .33); m.tube([(0, .62, .42), (0, .42, .2), (0, .31, -.02), (0, .30, -.12)], .036, 9); m.tube([(0, .28, -.12), (0, .72, -.24)], .024, 8); m.tube([(0, .9, .33), (0, .6, .43)], .028, 8); [m.tube([(x * .4, .62, .42), (x, .5, .47), (x, .335, .53)], .013, 6) for x in (-.05, .05)]; [m.tube([(x * .4, .3, -.12), (x, .335, -.53)], .012, 5) for x in (-.05, .05)]; [m.tube([(x * .4, .66, -.23), (x, .335, -.53)], .01, 5) for x in (-.05, .05)]
    alu(m); m.tube([(0, .72, -.24), (0, .93, -.29)], .014, 6); m.tube([(0, .9, .33), (0, 1.04, .29)], .013, 6); m.tube([(-.3, 1.06, .1), (-.24, 1.08, .24), (0, 1.05, .29), (.24, 1.08, .24), (.3, 1.06, .1)], .011, 6); rubber(m); m.box((0, .955, -.3), (.17, .06, .25), .028); [m.tube([(s * .3, 1.06, .1), (s * .285, 1.066, .16)], .017, 6) for s in (-1, 1)]; m.box((.1, .3, -.05), (.09, .02, .06), .004); m.box((-.1, .17, -.17), (.09, .02, .06), .004); m.push((.04, .3, -.12), RY(90)); alu(m, '#6d7275'); m.lathe([(0, -.006), (.09, -.006), (.09, .006), (0, .006)], 14, R=RX(90)); m.pop(); m.mat('#2a2c2e', MESH if m.lod < 2 else PLASTIC, .2, .5, G['glass'] if m.lod < 2 else 0); [m.box(q, s, 0) for q, s in (((0, .86, .55), (.36, .004, .24)), ((0, .95, .67), (.36, .2, .003)), ((0, .95, .43), (.36, .2, .003)), ((.18, .95, .55), (.003, .2, .24)), ((-.18, .95, .55), (.003, .2, .24)))]; glow(m, 'tail', '#a01010'); m.box((0, .6, -.62), (.05, .04, .02), .004)
def dockpost(m): paint(m, '#d7dbdc', .4); m.prism([(-.1, 0), (.1, 0), (.08, .74), (.0, .82), (-.08, .74)], .16, (0, 0, .82), RY(90), b=.012); paint(m, '#1a9bc7', .35); m.box((0, .62, .72), (.13, .16, .03), .01); galv(m, '#8f9598', .5); m.box((0, .012, .45), (.74, .024, 1.3), .004)
@M('dockbike', box=(.3, 1.0, .9), mass=70)
def _(m): dockpost(m); bicycle(m)
@M('dockempty', post=(.16, .8, .4), mass=40)
def _(m): dockpost(m)
@M('dockkiosk', post=(.22, 2.2, .5), mass=120)
def _(m): paint(m, '#e4e7e7', .4); m.box((0, 1.1, 0), (.5, 2.2, .22), .03); picture(m, UV('dock'), rect(.42, .58), (0, 1.75, .1115), rough=.2); picture(m, UV('meter'), rect(.2, .25), (0, 1.2, .1115), rough=.2); glow(m, 'screen', '#cfe6b8'); m.box((0, 1.245, .1125), (.15, .07, .002), 0); paint(m, '#1a9bc7', .35); m.box((0, 2.21, 0), (.52, .05, .24), .01); galv(m, '#8f9598', .5); m.box((0, .012, 0), (.74, .024, .8), .004)
# ---- works
@M('drum', post=(.26, 1.02, .02), mass=16, knock='light')
def _(m):
    rubber(m, '#17181a'); m.lathe([(.36, 0), (.36, .05), (.3, .08)], 14); q = [(.29, .07), (.285, .24), (.275, .26), (.275, .4), (.268, .42), (.268, .56), (.26, .58), (.26, .72), (.25, .74), (.245, .95), (.22, 1.0), (.1, 1.01), (0, 1.0)]
    for i in range(len(q) - 1): (white(m) if i in (3, 7) else plastic(m, '#f0581a', .45)); m.lathe(q[i:i + 2], 18)
    plastic(m, '#f0581a', .45); m.box((0, 1.05, 0), (.2, .07, .04), .01)
@M('sitefence', box=(1.5, 1.95, .1), mass=48)
def _(m):  # three metres of hire fence with the building's name on green mesh
    galv(m, '#aeb4b5', .5); [m.rod((x, .06, 0), (x, 1.98, 0), .021, 7) for x in (-1.48, 1.48)]; [m.rod((-1.48, y, 0), (1.48, y, 0), .016, 6) for y in (.14, 1.95)]; [(conc(m, '#b1aca2'), m.box((x, .06, 0), (.24, .13, .62), .02)) for x in (-1.48, 1.48)]; n = {0: 9, 1: 5, 2: 2}[m.lod]; u = UV('mesh'); X = np.linspace(0, 1, n); q = [[(-1.46 + 2.92 * a, 1.93 - 1.76 * b, .02 + .03 * math.sin(a * 11) * b * (m.lod < 2)) for a in X] for b in (0, .5, 1)]; t = [[(u[0] + (u[2] - u[0]) * a, u[1] + (u[3] - u[1]) * b) for a in X] for b in (0, .5, 1)]; m.mat('#ffffff', SIGN, 0, .85, 0, 0); m.grid(q, np.array(t)); m.mat('#1b4a42', CLOTH, 0, .9, 0, 0); m.grid(np.array(q) - V(0, 0, .006), flip=True)
@M('sideclosed', box=(.35, 1.0, .3), mass=10, knock='light')
def _(m): [(m.push((0, 0, 0), RY(a)), m.push((0, .5, .14), RX(-14)), galv(m, '#9da2a3', .5), [m.box((x, 0, 0), (.03, 1.0, .02), 0) for x in (-.3, .3)], plate(m, 'sideclosed', rrect(.72, .62, .03, 3), (0, .14, .014)), m.pop(), m.pop()) for a in (0, 180)]
@M('pallet', box=(.6, .9, .5), mass=520)
def _(m):  # cement in sacks, still in its film on one side
    wood(m, '#b08d62', .8); [m.box((0, .13, z), (1.2, .022, .1), .002) for z in np.linspace(-.45, .45, 6)]; [m.box((x, .06, z), (.1, .1, .14), 0) for x in (-.5, 0, .5) for z in (-.42, 0, .42)]; [m.box((0, .01, z), (1.2, .02, .1), 0) for z in (-.42, 0, .42)]
    r = np.random.default_rng(3); m.mat('#c9bfa8', CLOTH, 0, .85, 0, 0); L = 5 if m.lod < 2 else 1
    if m.lod == 2: m.box((0, .5, 0), (1.15, .7, .95), 0)
    else: [(m.push((x + r.normal() * .015, .205 + j * .125, z + r.normal() * .015), RY(r.normal() * 2)), m.box((0, 0, 0), (.56, .12, .3), .035), m.pop()) for j in range(L) for x in (-.29, .29) for z in (-.32, 0, .32) if not (j == L - 1 and x > 0 and z > 0)]
# ---- what the water and the power company leave on the verge
@M('transformer', box=(.62, 1.05, .55), mass=900)
def _(m): conc(m); m.box((0, .06, 0), (1.5, .16, 1.35), .02); paint(m, '#3f5b47', .5); m.prism([(-.55, 0), (.55, 0), (.55, .82), (.42, .95), (-.55, .95)], 1.2, (0, .14, 0), RY(-90), b=.015); m.box((0, .5, .57), (1.12, .66, .02), .006); steel(m, '#7d8486', .4); m.box((0, .48, .6), (.05, .16, .03), .005); picture(m, UV('tags'), rect(.34, .5), (.603, .55, .1), RY(90), rough=.6); paint(m, '#f0b41c', .5); m.box((-.32, .7, .582), (.2, .14, .003), 0)
@M('backflow', box=(.55, .95, .16), mass=95)
def _(m):  # the pipe that stands before every Miami building, painted, with two wheels
    paint(m, '#2b63a8', .5); m.tube([(-.55, -.1, 0), (-.55, .55, 0), (-.5, .68, 0), (-.38, .72, 0), (.38, .72, 0), (.5, .68, 0), (.55, .55, 0), (.55, -.1, 0)], .062, 12); [m.lathe([(.1, -.012), (.1, .012)], 14, at=(x, .72, 0), R=RZ(90)) for x in (-.3, -.16, .16, .3)]; m.lathe([(0, .56), (.09, .6), (.11, .72), (.09, .86), (0, .9)], 14); [m.lathe([(.1, -.02), (.1, .02)], 14, at=(x, .3, 0)) for x in (-.55, .55)]; paint(m, '#b9281f', .45)
    for x in (-.23, .23): m.rod((x, .72, 0), (x, 1.0, 0), .014, 6); m.tube([(x + .11 * math.cos(a), 1.0, .11 * math.sin(a)) for a in np.arange(12) / 12 * 6.283], .012, 5, close=True); m.lod < 2 and [m.rod((x, 1.0, 0), (x + .11 * math.cos(a), 1.0, .11 * math.sin(a)), .007, 4, False) for a in (0, 2.09, 4.19)]
    conc(m); m.box((0, .02, 0), (1.5, .08, .5), .01)
# ---- the van that sells arepas
@M('foodtruck', box=(1.12, 3.0, 3.3), mass=5200, rays=14, reach=1.5)
def _(m):  # front toward +z, the hatch on its left (+x)
    W = 2.2; plastic(m, '#efe9da', .35); m.prism([(-3.3, .55), (1.75, .55), (1.75, 2.95), (1.6, 3.05), (-3.2, 3.05), (-3.3, 2.95)], W, (0, 0, 0), RY(-90), b=.03); plastic(m, '#f2b23a', .3); m.prism([(1.75, .55), (3.2, .55), (3.25, 1.25), (2.75, 1.45), (2.1, 2.45), (1.75, 2.5)], W * .96, (0, 0, 0), RY(-90), b=.03)
    glass(m); m.push((0, 1.95, 2.435), RX(-33)); m.box((0, 0, 0), (1.86, .98, .02), .01); m.pop(); [m.prism([(1.95, 1.5), (2.62, 1.5), (2.18, 2.2), (1.95, 2.25)], .01, (s * W * .4825, 0, 0), RY(-90), b=0) for s in (-1, 1)]
    for s in (1, -1): picture(m, UV('truck'), rect(5.0, 1.52), (s * (W / 2 + .003), 2.27 if s < 0 else 1.35, -.78) if s < 0 else (s * (W / 2 + .003), 1.36, -.78), RY(90 * s), rough=.35)
    steel(m, '#c9cdcf', .3); m.box((W / 2 + .16, 1.42 + .72, -.8), (.32, .03, 2.7), .005); glass(m, '#1a1410', .3); m.box((W / 2, 2.58, -.8), (.03, .78, 2.6), 0); glow(m, 'cabin', '#ffdca8'); m.box((W / 2 + .012, 2.6, -.8), (.006, .66, 2.4), 0); paint(m, '#efe9da', .35); m.push((W / 2 + .02, 2.98, -.8), RZ(12)); m.box((.62, 0, 0), (1.24, .04, 2.7), .008); m.pop(); alu(m); [m.rod((W / 2 + .02, 2.5, z), (W / 2 + 1.05, 3.16, z), .012, 5) for z in (-2.05, .45)]; [picture(m, UV('truckmenu'), rect(.42, .57), (W / 2 + .02, 1.75 + .1, z), RY(90), rough=.4) for z in (.72, -2.4)]; glow(m, 'bulb', '#ffd9a0'); [ball(m, (W / 2 + 1.1, 3.1, z), .035, 7) for z in np.linspace(-2, .4, 7)] if m.lod < 2 else 0
    for z in (-2.2, 2.3):
        for s in (-1, 1): m.mat('#0d0e0f', PAINT, 0, .7, 0, 0); m.prism([(.50 * math.cos(q), .50 * math.sin(q)) for q in np.linspace(-.1, math.pi + .1, 12)], .02, (s * (W / 2 + .002), .42, z), RY(90), b=0); m.push((s * (W / 2 - .10), .4, z), RZ(90)); rubber(m, '#17181a', .8); m.lathe([(.22, -.13), (.38, -.13), (.4, -.1), (.4, .1), (.38, .13), (.22, .13)], 20); steel(m, '#b7bcbe', .35); m.lathe([(0, -.09), (.1, -.1), (.22, -.12), (.22, .12), (.1, .1), (0, .09)], 14); m.pop()
    paint(m, '#1b1c1e', .5); m.box((0, .5, 3.22), (2.1, .22, .16), .03); m.box((0, .5, -3.34), (2.1, .16, .12), .03); m.box((0, .47, 0), (1.9, .16, 6.2), 0); m.box((0, 1.0, 3.235), (1.3, .34, .05), .01); glow(m, 'cabin', '#f6f6f2'); [m.lathe([(0, 0), (.1, 0), (.09, .02), (0, .03)], 12, at=(x, 1.0, 3.23), R=RX(90)) for x in (-.82, .82)]; glow(m, 'tail', '#8a1010'); [m.box((x, 1.0, -3.31), (.14, .3, .02), .004) for x in (-.95, .95)]; alu(m, '#b9bec0', .4); m.box((-.4, 3.18, -1.6), (.7, .28, .7), .03); m.lathe([(.12, 3.05), (.12, 3.4), (.17, 3.42), (.1, 3.5), (0, 3.52)], 12, at=(.45, 0, -2.3)); steel(m, '#9da3a5', .4); m.box((0, 1.0, -3.52), (1.5, .5, .34), .02); paint(m, '#b9b4a6', .4); m.box((-.5, 1.75, -3.31), (.03, 2.2, .03), 0); m.box((.55, 1.75, -3.31), (.03, 2.2, .03), 0); picture(m, UV('truckmenu'), rect(.7, .95), (0, 2.1, -3.312), RY(180), rough=.4); steel(m, '#c9cdcf', .3); m.box((.45, 1.7, -3.34), (.04, .3, .05), .008)
    if m.lod < 2: paint(m, '#1b1c1e', .5); [(m.rod((s * 1.05, 1.5, 2.35), (s * 1.3, 1.7, 2.4), .012, 5), m.box((s * 1.33, 1.75, 2.4), (.05, .36, .2), .015)) for s in (-1, 1)]
# ---- beach and bay
@M('cabana', box=(.85, 1.5, .95), mass=30, knock='light', rays=14, reach=1.3)
def _(m):  # the blue hooded pair that hotels set out in long rows
    for x in (-.4, .4):
        plastic(m, '#f1f2ee', .45); [m.rod((x + s * .3, .3, -.75), (x + s * .3, .3, .95), .02, 6) for s in (-1, 1)]; [m.rod((x + s * .3, 0, z), (x + s * .3, .3, z), .018, 5) for s in (-1, 1) for z in (-.6, .8)]; m.mat('#2b7fc4', CLOTH, 0, .85, 0, 1.); m.box((x, .36, .3), (.6, .09, 1.24), .035); m.push((x, .5, -.52), RX(52)); m.box((0, 0, 0), (.6, .09, .74), .035); m.pop(); m.mat('#f6f5f0', CLOTH, 0, .9, 0, 0); m.push((x, .72, -.62), RX(52)); m.box((0, .05, 0), (.4, .08, .2), .035); m.pop()
    # a deep shell over the heads, open toward the feet, white inside
    n, k = {0: (10, 13), 1: (6, 8), 2: (4, 5)}[m.lod]; Q, P_ = np.meshgrid(np.linspace(-.05, 1.72, n), np.linspace(-math.pi / 2, math.pi / 2, k), indexing='ij'); f = np.cos(P_) ** .55; G_ = np.stack([.88 * np.sin(P_), .34 + 1.06 * np.sin(np.maximum(Q, 0)) * f, -.42 - .72 * np.cos(Q) * f], 2); m.mat('#2b7fc4', CLOTH, 0, .85, G['cloth'], 1.); m.grid(G_, flip=True); m.mat('#dfe9ee', CLOTH, 0, .9, G['cloth'], .45); m.grid(G_ * V(.985, .99, 1) + V(0, 0, .012)); alu(m); m.tube(G_[-1], .013, 5); m.lod == 0 and [m.tube(G_[q], .008, 4) for q in (3, 6)]
def pelican(m, at, a=0, k=1.):
    m.push(at, RY(a), k); n = {0: (9, 10), 1: (6, 7), 2: (4, 5)}[m.lod]; t = np.linspace(0, 1, n[0]); 
    def body(path, rad, c, sq=1.): m.mat(c, CLOTH, 0, .9, 0, 0); m.tube(path, rad, n[1])
    body([(0, .16 + .40 * q, -.30 + .34 * q) for q in t], .04 + .15 * np.sin(np.clip(t * 1.05, 0, 1) * math.pi) ** .8, '#6d6358'); [body([(s * .125, .15 + .36 * q, -.38 + .36 * q) for q in t], .012 + .09 * np.sin(t * math.pi) ** .7, '#574e46') for s in (-1, 1)]; body([(0, .50, .06), (0, .58, .17), (0, .68, .17), (0, .77, .09), (0, .85, .07), (0, .89, .12), (0, .885, .18)], [.095, .072, .056, .05, .056, .06, .035], '#e9e2cf'); body([(0, .885, .17), (0, .80, .245), (0, .68, .30), (0, .56, .335), (0, .53, .34)], [.04, .043, .036, .02, .006], '#a98f64'); m.mat('#33302c', PLASTIC, 0, .7, 0, 0); [m.rod((s * .06, .0, -.02), (s * .06, .24, -.08), .017, 5) for s in (-1, 1)]; m.pop()
for n, c, shape, g in (('red', '#c0231c', [(-.62, -.5), (.62, -.5), (0, .6)], 'navred'), ('green', '#13804a', rect(1.05, 1.05), 'navgreen')):
    @M(f'mark_{n}', post=(.25, 5, .97), mass=2500, rays=12, reach=1.5)
    def _(m, n=n, c=c, shape=shape, g=g):  # a pile in the channel with its number, a lamp and mostly a bird
        wood(m, '#6d5f50', .9); m.lathe([(.2, -6), (.19, 3.9), (.17, 3.96), (0, 3.98)], 12); m.mat('#d9d4c6', CONC, 0, .9); m.lathe([(.194, 3.55), (.178, 3.965), (0, 3.99)], 12); m.mat('#33402c', CONC, 0, .6); m.lathe([(.207, -1), (.204, .5)], 12)
        for a in (0, 180): m.push((0, 0, 0), RY(a)); paint(m, c, .4); m.prism(shape, .02, (0, 3.0, .235), b=0); white(m, .3); m.prism([(x * .2 / .6, y * .3) for x, y in rect(.5, 1.1)], .004, (0, 2.95, .248), b=0); m.pop()
        galv(m, '#8d9294'); m.rod((.1, 3.9, -.08), (.1, 4.5, -.08), .025, 7); glow(m, g, c); m.lathe([(0, 4.5), (.07, 4.5), (.07, 4.66), (0, 4.7)], 10, at=(.1, 0, -.08)); pelican(m, (-.03, 3.97, .04), 40 if n == 'red' else -70)
@M('pile_bird', post=(.2, 2, .97), mass=1500, rays=12)
def _(m): wood(m, '#75675a', .9); m.lathe([(.18, -5), (.17, 1.7), (0, 1.74)], 12); m.mat('#33402c', CONC, 0, .6); m.lathe([(.187, -1), (.184, .45)], 12); m.mat('#ddd8ca', CONC, 0, .9); m.lathe([(.174, 1.45), (.171, 1.72), (0, 1.75)], 12); pelican(m, (0, 1.74, 0), 20)
# ---- Venetian Causeway: white cast balustrade, three metres between the posts, and its lantern on every second post
@M('balustrade', box=(1.5, 1.0, .12), mass=1200, lods=3, rays=14)
def _(m):
    m.mat('#ebe7db', CONC, 0, .8, 0, 0); m.box((0, .07, 0), (3.02, .14, .26), .012); m.box((0, .93, 0), (3.02, .13, .27), .02); m.box((-1.5, .52, 0), (.42, 1.04, .36), .015); m.box((-1.5, 1.07, 0), (.48, .07, .42), .02); n = 3
    for i in range(n):
        x = -.86 + i * .86; w, h, y = .74, .66, .5; [m.box((x + s * .41, y, 0), (.07, h + .08, .14), .006) for s in (-1, 1)]
        if m.lod < 2: [(m.push((x, y, 0), RZ(s * math.degrees(math.atan2(h, w)))), m.box((0, 0, 0), (math.hypot(w, h) - .02, .085, .11 - (s > 0) * .004), .008), m.pop()) for s in (-1, 1)]; m.push((x, y, 0), RZ(45)); m.box((0, 0, 0), (.2, .2, .125), .01); m.pop()
        else: [(m.push((x, y, 0), RZ(s * math.degrees(math.atan2(h, w)))), m.box((0, 0, 0), (math.hypot(w, h), .09, .1), 0), m.pop()) for s in (-1, 1)]
@M('lamp_venetian', post=(.12, 3.6, .75), mass=170, lamps=[(0, 3.5, 0)])
def _(m): iron(m, '#15181a', .4); m.lathe([(.17, 0), (.17, .1), (.12, .16), (.13, .3), (.09, .42), (.06, .6), (.048, 2.7), (.07, 2.75), (.05, 2.82), (.1, 2.95), (.16, 3.0), (.16, 3.05)], 16); glow(m, 'lamp', '#f0dfb0'); m.lathe([(.15, 3.05), (.21, 3.12), (.215, 3.5), (.2, 3.55)], 16); m.mat('#efe1b8', PLASTIC, 0, .4); m.lathe([(.23, 3.54), (.24, 3.58), (.15, 3.7), (.05, 3.8), (.03, 3.88), (0, 3.93)], 16)
