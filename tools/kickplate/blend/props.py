# Everything that stands in Kickplate's rooms and street, each made to the size and place of the box it is solid by.
#   node tools/kickplate/blend/boxes.mjs > boxes.json && blender -b -P tools/kickplate/blend/props.py -- boxes.json [--sheet DIR] [look ...]
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
argv = sys.argv[sys.argv.index('--') + 1:]
sheetdir = argv.pop(argv.index('--sheet') + 1) if '--sheet' in argv else None
argv = [a for a in argv if not a.startswith('--')]
D = json.load(open(argv[0])); only = argv[1:]
clear()
R = random.Random(11)
W = lambda c, wear=.35: Mat(c, .6, 0, 'wood', wear, .8)
oak, mahog, pine, dark, white = W('#8a6238'), W('#5a2d1c'), W('#b08a58', .2), W('#3d2618'), Mat('#dcd8cc', .55, 0, 'plain', .3, .8, '#8a7a62')
paint = lambda c, wear=.45: Mat(c, .5, .1, 'arm', wear, .85, '#8d9092')
chrome, iron, brass, black = Mat('#b9bcbd', .22, 1), Mat('#2a2c2d', .55, .9, 'arm', .5, .8, '#8a8c8d'), Mat('#b08a45', .3, 1), Mat('#1b1c1d', .6, 0, 'arm', .1)
card = lambda k: Mat(['#a98a5f', '#97794f', '#b59a70', '#a3835a'][k % 4], .9, 0, 'plain', .15, .9)
cer = Mat('#e9e8e2', .16, 0, 'arm', 0, .7)
clo = lambda c: Mat(c, .95, 0, 'cloth', .1, .9)
glass = Mat('#2b3a40', .06, .2, 'arm', 0, .3)
sack = clo('#b9ab8c')

class Prop:
    """a thing in its own frame: x across, y up, z out of its front; w, h, d its box"""
    def __init__(s, w, h, d): s.w, s.h, s.d, s.items = w, h, d, []
    def put(s, o, m, bev=0., seg=2, tint=None, soft=False):
        if bev: bevel(o, bev, seg)
        s.items.append((o, m, tint, soft)); return o
    def b(s, x0, x1, y0, y1, z0, z1, m, bev=.004, seg=1): return s.put(bar((x0, y0, z0), (x1, y1, z1)), m, bev, seg)

def panel_door(p, x0, x1, y0, y1, z, m, knob=None, side=1, km=None):
    """a door with a sunk panel and a handle"""
    o = bar((x0 + .003, y0 + .003, z - .02), (x1 - .003, y1 - .003, z))
    r = min(.055, (x1 - x0) * .2)
    if y1 - y0 > .3: cut(o, bar((x0 + r, y0 + r, z - .008), (x1 - r, y1 - r, z + .01)))
    elif y1 - y0 > .12: cut(o, bar((x0 + r * .5, y0 + r * .5, z - .005), (x1 - r * .5, y1 - r * .5, z + .01)))
    p.put(o, m, .003, 1)
    if knob == 'knob':
        kx = x1 - .035 if side > 0 else x0 + .035
        p.put(lathe([(.006, 0), (.006, .012), (.014, .02), (.012, .03), (.004, .033)], 'z', (kx, (y0 + y1) / 2, z), 14), km or brass, soft=True)
    if knob == 'bar': p.put(tube([((x0 + x1) / 2 - .06, (y0 + y1) / 2, z), ((x0 + x1) / 2 - .06, (y0 + y1) / 2, z + .028), ((x0 + x1) / 2 + .06, (y0 + y1) / 2, z + .028), ((x0 + x1) / 2 + .06, (y0 + y1) / 2, z)], .0045, 8, False, 3), km or chrome, soft=True)
    if knob == 'up': kx = x1 - .035 if side > 0 else x0 + .035; p.put(tube([(kx, (y0 + y1) / 2 - .06, z), (kx, (y0 + y1) / 2 - .06, z + .028), (kx, (y0 + y1) / 2 + .06, z + .028), (kx, (y0 + y1) / 2 + .06, z)], .0045, 8, False, 3), km or chrome, soft=True)

def turned(h, r):
    return [(r * .5, 0), (r * .62, h * .03), (r * .5, h * .06), (r * .42, h * .1), (r * .72, h * .32), (r * .8, h * .5), (r * .5, h * .66), (r * .82, h * .7), (r * .55, h * .74), (r, h * .78), (r, h)]

def table(p, m=mahog, low=False):
    w, h, d = p.w, p.h, p.d
    top = p.put(bar((-w / 2, h - .035, -d / 2), (w / 2, h, d / 2)), m, .012, 3)
    e = .07
    for x in (-w / 2 + e, w / 2 - e):
        for z in (-d / 2 + e, d / 2 - e): p.put(lathe(turned(h - .035, .036), 'y', (x, 0, z), 18), m, soft=True)
    for s in (1, -1):
        p.b(-w / 2 + e, w / 2 - e, h - .125, h - .035, s * (d / 2 - e) - .011, s * (d / 2 - e) + .011, m); p.b(s * (w / 2 - e) - .011, s * (w / 2 - e) + .011, h - .125, h - .035, -d / 2 + e, d / 2 - e, m)
    if low: books(p, -.2, .16, h, 0, .22, 3)
    else:
        papers(p, w * .22, h, .04, 3); lamp(p, -w * .36, h, 0) if w > 1.3 else None
def papers(p, x, y, z, n):
    for k in range(n):
        a = R.uniform(-40, 40); o = box((.21, .0015 + .004 * R.random(), .297)); move(o, (x + R.uniform(-.12, .12), y + .003 + k * .003, z + R.uniform(-.07, .07)), (0, a, 0)); p.put(o, white)
def books(p, x0, x1, y, z, d, n):
    for k in range(n): c = R.choice(['#5a2f28', '#2f4238', '#6b5a3a', '#37405a', '#7a6a55']); o = box((x1 - x0 - .03 * k, .032, d - .02 * k)); move(o, ((x0 + x1) / 2, y + .016 + .033 * k, z), (0, R.uniform(-14, 14), 0)); p.put(o, clo(c), .003, 1)
def lamp(p, x, y, z):
    p.put(lathe([(.075, 0), (.078, .008), (.07, .018), (.014, .03), (.01, .05), (.01, .27), (.016, .28)], 'y', (x, y, z), 24), brass, soft=True)
    s = lathe([(.068, .2), (.105, .2), (.107, .205), (.075, .335), (.07, .335), (.1, .208)], 'y', (x, y, z), 28); p.put(s, clo('#2f5a45'), soft=True)
def spines(p, x0, x1, y, h, z0, z1):
    x = x0
    while x < x1 - .02:
        w = R.uniform(.018, .05)
        if R.random() < .06: x += w * 2; continue
        t = h * R.uniform(.62, .93); c = R.choice(['#5a2f28', '#2f4238', '#6b5a3a', '#37405a', '#7a6a55', '#8a7a5a', '#2a2624', '#6e3b2a']); e = min(x1, x + w)
        o = bar((x + .001, y, z0 + R.uniform(0, .015)), (e - .001, y + t, z1 - R.uniform(.005, .035))); p.put(o, clo(c), .003, 1)
        if t > .16 and R.random() < .6: p.b(x + .001, e - .001, y + t * .72, y + t * .78, z1 - .036, z1 - .003, Mat('#b99a55', .5, .3), 0)
        x = e
def cartons(p, x0, x1, y, h, z0, z1):
    x = x0
    while x < x1 - .12:
        w = min(x1 - x, R.uniform(.24, .44)); k = R.randrange(4); t = h * R.uniform(.55, .95)
        if R.random() < .14: x += w * .7; continue
        carton(p, (x + w / 2, y, (z0 + z1) / 2), w - .02, t, (z1 - z0) * R.uniform(.8, .96), k); x += w
def carton(p, at, w, h, d, k, rot=0):
    c = Prop(w, h, d); c.b(-w / 2, w / 2, 0, h, -d / 2, d / 2, card(k), .005, 2)
    c.b(-.026, .026, h * .72, h + .0012, d / 2 - .001, d / 2 + .0012, Mat('#c7b183', .35), 0); c.b(-.026, .026, h - .001, h + .0014, -d / 2, d / 2 + .001, Mat('#c7b183', .35), 0)
    c.b(w * .12, w * .38, h * .2, h * .48, d / 2, d / 2 + .0015, white, 0)
    place(c, at, rot, p)
def place(c, at, rot, p):
    for o, m, t, s in c.items: move(o, at, (0, rot, 0)); p.items.append((o, m, t, s))

def crate(p):
    w, h, d = p.w, p.h, p.d; c = W('#a5804e', .3); t = .022
    p.b(-w / 2 + t, w / 2 - t, .03, h - t, -d / 2 + t, d / 2 - t, W('#5d4527', 0), 0)
    n = max(3, round(h / .15))
    for k in range(n):
        y0, y1 = .03 + (h - .03) * k / n + .004, .03 + (h - .03) * (k + 1) / n - .004
        for s in (1, -1):
            q = W(R.choice(['#a5804e', '#977344', '#b28c5a']), .3)
            p.b(-w / 2 + .001, w / 2 - .001, y0, y1, s * (d / 2 - t * .5) - t / 2, s * (d / 2 - t * .5) + t / 2, q, .003); p.b(s * (w / 2 - t * .5) - t / 2, s * (w / 2 - t * .5) + t / 2, y0, y1, -d / 2 + t, d / 2 - t, q, .003)
    m = max(3, round(w / .16))
    for k in range(m): p.b(-w / 2 + w * k / m + .003, -w / 2 + w * (k + 1) / m - .003, h - t, h, -d / 2, d / 2, W(R.choice(['#a5804e', '#977344', '#b28c5a']), .3), .003)
    for s in (1, -1):
        for x in (-w / 2 + .045, w / 2 - .045): p.b(x - .045, x + .045, .0, h, s * (d / 2) - .012, s * (d / 2) + .012, c, .003)
        for y in (.05, h - .05): p.b(-w / 2 + .09, w / 2 - .09, y - .045, y + .045, s * (d / 2) - .012, s * (d / 2) + .012, c, .003)
        l = math.hypot(w - .18, h - .19); o = box((l, .085, .02)); p.put(move(o, (0, h / 2, s * (d / 2)), (0, 0, math.degrees(math.atan2(h - .19, w - .18)) * s)), c, .003, 1)
        for x in (-w / 2 + .045, w / 2 - .045):
            for y in (.03, .07, h - .07, h - .03): p.put(cyl(.006, .004, 'z', (x, y, s * (d / 2 + .013)), 8), iron)
def counter(p):
    w, h, d = p.w, p.h, p.d; c = Mat('#8fa092', .5, 0, 'arm', .4, .8, '#c9b48a')
    p.b(-w / 2 + .03, w / 2 - .03, 0, .1, -d / 2, d / 2 - .06, black, 0); p.b(-w / 2, w / 2, .1, h - .04, -d / 2, d / 2 - .022, c, .002)
    n = max(2, round(w / .55)); sink = w > 2
    for k in range(n):
        a, b = -w / 2 + w * k / n, -w / 2 + w * (k + 1) / n
        panel_door(p, a, b, .11, h - .2, d / 2 - .002, c, 'up', 1 if k % 2 == 0 else -1); panel_door(p, a, b, h - .19, h - .05, d / 2 - .002, c, 'bar')
    t = bar((-w / 2 - .0, h - .04, -d / 2), (w / 2, h, d / 2 + .015))
    if sink:
        cut(t, bevel(bar((-.27, h - .2, -d / 2 + .12), (.27, h + .1, d / 2 - .1)), .03, 3)); 
        b = bevel(bar((-.285, h - .19, -d / 2 + .105), (.285, h - .002, d / 2 - .085)), .03, 3); cut(b, bevel(bar((-.27, h - .18, -d / 2 + .12), (.27, h + .1, d / 2 - .1)), .03, 3)); p.put(b, chrome)
        p.put(tube([(0, h, -d / 2 + .06), (0, h + .24, -d / 2 + .06), (0, h + .3, -d / 2 + .12), (0, h + .28, -d / 2 + .22), (0, h + .24, -d / 2 + .225)], .012, 12), chrome, soft=True)
        for k in range(5): p.put(lathe([(.02, 0), (.085, .012), (.11, .02), (.108, .024), (.02, .008)], 'y', (w * .33, h + .012 * k, 0), 26), cer, soft=True)
    else:
        p.b(-.3, .3, h, h + .008, -d / 2 + .1, d / 2 - .12, black, .003)
        for x in (-.15, .15):
            for z in (-.12, .12): p.put(torus3((x, h + .012, z - .01), .07, .004), iron, soft=True)
        p.put(lathe([(.0, 0), (.1, .002), (.108, .01), (.112, .12), (.108, .12), (.104, .012), (0, .008)][1:], 'y', (.15, h + .014, .11), 28), chrome, soft=True)
    p.put(t, W('#6d4a2a', .3), .006, 2)
def torus3(at, r, t): return tube([(at[0] + math.cos(a) * r, at[1], at[2] + math.sin(a) * r) for a in [k * math.pi / 14 for k in range(28)]], t, 8, True, 1)
def fridge(p):
    w, h, d = p.w, p.h, p.d; c = Mat('#d9d8d0', .28, 0, 'arm', .15, .8, '#6b4a34')
    p.b(-w / 2, w / 2, .04, h, -d / 2, d / 2 - .07, c, .02, 4)
    for y0, y1 in ((.07, h * .66), (h * .67, h - .01)): p.put(bar((-w / 2, y0, d / 2 - .065), (w / 2, y1, d / 2 - .01)), c, .022, 4); p.put(tube([(-w / 2 + .06, (y0 + y1) / 2 - .13, d / 2 - .012), (-w / 2 + .06, (y0 + y1) / 2 - .12, d / 2 + .02), (-w / 2 + .06, (y0 + y1) / 2 + .12, d / 2 + .02), (-w / 2 + .06, (y0 + y1) / 2 + .13, d / 2 - .012)], .008, 10), chrome, soft=True)
    for k in range(4): o = box((.09 + R.random() * .06, .07 + R.random() * .08, .002)); p.put(move(o, (R.uniform(-.15, .25), R.uniform(h * .75, h * .92) - k * .16, d / 2 - .008), (0, 0, R.uniform(-9, 9))), Mat(R.choice(['#e2d9a5', '#c8d5dd', '#e6e2d8', '#d3a08c']), .8))
def desk(p):
    w, h, d = p.w, p.h, p.d; m = mahog
    if h > .9: return rostrumdesk(p)
    p.put(bar((-w / 2, h - .04, -d / 2), (w / 2, h, d / 2)), m, .01, 3); p.b(-w / 2 + .1, w / 2 - .1, h, h + .003, -d / 2 + .1, d / 2 - .1, clo('#33483b'), 0)
    pw = min(.45, w * .28)
    for s in (1, -1):
        x0, x1 = (w / 2 - pw - .03, w / 2 - .03) if s > 0 else (-w / 2 + .03, -w / 2 + pw + .03)
        p.b(x0, x1, .06, h - .04, -d / 2 + .04, d / 2 - .05, m, .004); p.b(x0 + .02, x1 - .02, 0, .06, -d / 2 + .06, d / 2 - .08, dark, 0)
        for k in range(3): panel_door(p, x0 + .01, x1 - .01, .08 + k * (h - .14) / 3, .08 + (k + 1) * (h - .14) / 3 - .01, d / 2 - .03, m, 'bar', km=brass)
    p.b(-w / 2 + .06, w / 2 - .06, h * .35, h - .04, -d / 2 + .04, -d / 2 + .06, m)
    lamp(p, -w * .36, h, -d * .2); papers(p, .1, h + .003, .1, 5); books(p, w * .28, w * .28 + .2, h, -.08, .26, 4)
    # an old machine: a screen on a foot, and its keys
    p.put(bar((-.24, h + .1, -.17), (.24, h + .42, -.13)), black, .01, 2); p.b(-.22, .22, h + .125, h + .4, -.132, -.1285, glass, 0); p.b(-.03, .03, h, h + .13, -.18, -.15, black); p.b(-.12, .12, h, h + .012, -.25, -.08, black, .004)
    k = bar((-.21, h + .003, .06), (.21, h + .02, .2)); p.put(k, black, .004)
    for r in range(4):
        for c in range(13): p.b(-.198 + c * .0305, -.171 + c * .0305, h + .02, h + .026, .07 + r * .031, .097 + r * .031, Mat('#3a3b3c', .7), 0)
def rostrumdesk(p):
    w, h, d = p.w, p.h, p.d; m = oak
    p.b(-w / 2, w / 2, 0, .1, -d / 2, d / 2, dark, .01, 2); p.b(-w / 2 + .03, w / 2 - .03, .1, h - .05, -d / 2 + .03, d / 2 - .04, m); n = max(1, round(w / .5))
    for k in range(n): panel_door(p, -w / 2 + .04 + (w - .08) * k / n, -w / 2 + .04 + (w - .08) * (k + 1) / n, .13, h - .09, d / 2 - .02, m)
    p.put(bar((-w / 2 - .02, h - .05, -d / 2), (w / 2 + .02, h, d / 2 + .02)), m, .012, 3); papers(p, 0, h, 0, 3); lamp(p, w * .36, h, -.02)
def rostrum(p):
    rostrumdesk(p); w, h, d = p.w, p.h, p.d
    p.put(cyl(.042, .012, 'y', (-.2, h + .006, .1), 24), mahog, .003); p.put(cyl(.022, .06, 'x', (-.2, h + .034, .1), 18), mahog, .005, 2); p.put(cyl(.0075, .2, 'z', (-.2, h + .034, .0), 12), mahog)
def wardrobe(p):
    w, h, d = p.w, p.h, p.d; m = mahog
    p.b(-w / 2, w / 2, 0, .12, -d / 2, d / 2, m, .008, 2); p.b(-w / 2 + .02, w / 2 - .02, .12, h - .1, -d / 2, d / 2 - .03, m)
    c = prism([(-d / 2, h - .1), (d / 2 - .02, h - .1), (d / 2, h - .06), (d / 2 + .0, h), (-d / 2, h)], w, 'x'); p.put(c, m, .006, 2)
    for a, b, s in ((-w / 2 + .03, 0, 1), (0, w / 2 - .03, -1)): panel_door(p, a, b, .42, h - .12, d / 2 - .01, m, 'knob', s); panel_door(p, a, b, .14, .4, d / 2 - .01, m, 'bar', km=brass)
def bookcase(p):
    w, h, d = p.w, p.h, p.d; m = oak
    for s in (1, -1): p.b(s * w / 2 - (.03 if s > 0 else 0), s * w / 2 + (0 if s > 0 else .03), 0, h, -d / 2, d / 2, m)
    p.b(-w / 2, w / 2, 0, h, -d / 2, -d / 2 + .015, dark, 0); n = 5
    for k in range(n + 1): p.b(-w / 2 + .03, w / 2 - .03, .07 + (h - .1) * k / n, .1 + (h - .1) * k / n, -d / 2 + .015, d / 2 - .005, m, .003)
    for k in range(n): spines(p, -w / 2 + .035, w / 2 - .035, .1 + (h - .1) * k / n, (h - .1) / n - .03, -d / 2 + .1, d / 2 - .02)
    p.b(-w / 2 - .0, w / 2 + .0, h - .03, h, -d / 2, d / 2, m, .008, 2)
def cabinet(p):
    w, h, d = p.w, p.h, p.d; c = paint('#5c6a60'); n = max(1, round(w / .55))
    for q in range(n):
        a, b = -w / 2 + w * q / n + .002, -w / 2 + w * (q + 1) / n - .002; p.b(a, b, .0, h, -d / 2, d / 2 - .02, c, .005, 2)
        for k in range(4):
            y0, y1 = .04 + (h - .06) * k / 4, .04 + (h - .06) * (k + 1) / 4 - .008; p.b(a + .012, b - .012, y0, y1, d / 2 - .024, d / 2 - .003, c, .004, 2); m = (a + b) / 2
            p.b(m - .055, m + .055, y1 - .1, y1 - .075, d / 2 - .004, d / 2 + .02, chrome, .005, 2); p.b(m - .035, m + .035, y1 - .055, y1 - .025, d / 2 - .004, d / 2, white, .001)
def safe(p):
    w, h, d = p.w, p.h, p.d; c = paint('#2d4038'); p.b(-w / 2, w / 2, .05, h, -d / 2, d / 2 - .06, c, .025, 4)
    for x in (-w / 2 + .1, w / 2 - .1):
        for z in (-d / 2 + .1, d / 2 - .16): p.put(cyl(.045, .05, 'y', (x, .025, z), 18), iron)
    p.put(bar((-w / 2 + .05, .12, d / 2 - .06), (w / 2 - .05, h - .07, d / 2 - .012)), c, .012, 3)
    for y in (.32, h - .26): p.put(cyl(.022, .16, 'y', (w / 2 - .035, y, d / 2 - .03), 16), chrome, .004, 2)
    p.put(lathe([(.075, 0), (.078, .01), (.06, .02), (.045, .022), (.042, .045), (.02, .05)], 'z', (-.08, h * .66, d / 2 - .012), 30), chrome, soft=True)
    for k in range(24): a = k * math.pi / 12; p.put(box((.0022, .009, .002), (-.08 + math.sin(a) * .067, h * .66 + math.cos(a) * .067, d / 2 + .003), (0, 0, -math.degrees(a))), black)
    c_ = (-.08, h * .46, d / 2 + .02); p.put(cyl(.02, .05, 'z', (c_[0], c_[1], d / 2 + .008), 18), chrome, .004)
    for k in range(5): a = k * math.pi * 2 / 5; p.put(tube([c_, (c_[0] + math.sin(a) * .11, c_[1] + math.cos(a) * .11, c_[2] + .012)], .008, 10, False, 1), chrome, soft=True); p.put(ball(.015, (c_[0] + math.sin(a) * .115, c_[1] + math.cos(a) * .115, c_[2] + .013), 12), chrome, soft=True)
    p.b(-.13, .13, h - .22, h - .15, d / 2 - .013, d / 2 - .008, brass, .002)
def rack(p):
    w, h, d = p.w, p.h, p.d; c = paint('#6d7b78')
    for x in (-w / 2, w / 2 - .04):
        for z in (-d / 2, d / 2 - .04):
            o = bar((x, 0, z), (x + .04, h, z + .04)); cut(o, bar((x + (.004 if x < 0 else -.01), -.1, z + (.004 if z < 0 else -.01)), (x + (.05 if x < 0 else .036), h + .1, z + (.05 if z < 0 else .036)))); p.put(o, c)
    n = 4
    for k in range(n + 1):
        y = .1 + (h - .13) * k / n; o = bar((-w / 2 + .004, y, -d / 2 + .004), (w / 2 - .004, y + .03, d / 2 - .004)); cut(o, bar((-w / 2 + .01, y - .01, -d / 2 + .01), (w / 2 - .01, y + .027, d / 2 - .01))); p.put(o, c, .001, 1)
        if k < n: cartons(p, -w / 2 + .05, w / 2 - .05, y + .03, (h - .13) / n - .05, -d / 2 + .03, d / 2 - .03)
def vase(p, y, k):
    s = [[(.05, 0), (.06, .01), (.04, .04), (.11, .16), (.13, .25), (.1, .34), (.045, .39), (.045, .43), (.07, .46), (.062, .46), (.036, .42)], [(.07, 0), (.075, .015), (.06, .03), (.13, .1), (.15, .17), (.13, .23), (.12, .235), (.138, .17)]][k % 2]
    c = [('#e4e1d6', '#2e4c86'), ('#7c8f80', '#4a5d50')][k % 2]
    def t(q): v = noise.noise(q * 17) + .6 * math.sin(q.y * 70) * (1 if abs(q.y - y - .2) > .12 else 0); a, b = lin(c[0]), lin(c[1]); f = 1 if v > .28 else 0; return [a[i] * (1 - f) + b[i] * f for i in range(3)]
    p.put(lathe(s, 'y', (0, y, 0), 56), cer, tint=t, soft=True)
def plinth(p):
    w, h, d = p.w, p.h, p.d; c = Mat('#d9d5c9', .7, 0, 'plaster', .1, .9)
    p.put(bar((-w / 2, 0, -d / 2), (w / 2, h - .0, d / 2)), c, .006, 2); p.b(-w / 2 + .1, w / 2 - .1, h * .55, h * .63, d / 2, d / 2 + .003, brass, .001); vase(p, h, 0 if w > 1 else 1)
    if w > 1: q = Prop(1, 1, 1); vase(q, h, 1); place(q, (.45, 0, 0), 0, p)
def boxes(p):
    w, h, d = p.w, p.h, p.d; carton(p, (-w * .24, 0, 0), w * .5, h * .55, d * .95, 0, 2); carton(p, (w * .25, 0, .02), w * .48, h * .6, d * .9, 1, -3); carton(p, (-.02, h * .6, 0), w * .7, h * .4, d * .75, 2, 9)
def cushion(w, h, d, r, puff=1.):
    o = bar((-w / 2, 0, -d / 2), (w / 2, h, d / 2)); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=8, use_grid_fill=True)
    for v in bm.verts:
        x, z, y = v.co.x / (w / 2), v.co.z / (d / 2), v.co.y / h * 2 - 1; k = (1 - x ** 4) * (1 - z ** 4)
        v.co.y = h / 2 + (h / 2) * y * (.55 + .45 * k * puff) + noise.noise(v.co * 7) * .012; v.co.x *= 1 - .03 * y * y; v.co.z *= 1 - .03 * y * y
    bm.to_mesh(o.data); bm.free()
    return o
def sofa(p):
    w, h, d = p.w, p.h, p.d; c = clo('#5a6b4e'); a = .2
    p.b(-w / 2 + .03, w / 2 - .03, .1, .3, -d / 2, d / 2 - .03, c, .02, 3)
    for x in (-w / 2 + .08, w / 2 - .08):
        for z in (-d / 2 + .08, d / 2 - .1): p.put(lathe([(.016, 0), (.026, .1)], 'y', (x, 0, z), 14), mahog)
    for s in (1, -1): p.put(move(cushion(a, h * .5, d - .02, .05), (s * (w / 2 - a / 2), .28, 0)), c, soft=True); p.put(cyl(a * .46, d - .03, 'z', (s * (w / 2 - a / 2), h * .72, 0), 26), c, .03, 4)
    o = cushion(w - a * 2 + .04, h - .28, .22, .06); p.put(move(o, (0, .28, -d / 2 + .12), (-7, 0, 0)), c, soft=True); n = 3; e = (w - a * 2) / n
    for k in range(n): x = -w / 2 + a + e * (k + .5); p.put(move(cushion(e - .005, .17, d - .3, .05), (x, .3, .08)), c, soft=True); p.put(move(cushion(e - .01, .4, .16, .05), (x, .42, -d / 2 + .3), (-14, 0, 0)), c, soft=True)
    for s, q in ((1, '#a8743c'), (-1, '#7c3b2c')): p.put(move(cushion(.4, .13, .4, .05, 1.3), (s * (w / 2 - a - .22), .46, .0), (68, s * -22, 0)), clo(q), soft=True)
def bed(p):
    w, h, d = p.w, p.h, p.d; L = w    # its head is at -x
    p.b(-L / 2, -L / 2 + .06, 0, 1.15, -d / 2, d / 2, mahog, .012, 3); p.b(L / 2 - .05, L / 2, 0, .62, -d / 2, d / 2, mahog, .012, 3)
    for s in (1, -1): p.b(-L / 2 + .05, L / 2 - .05, .18, .34, s * (d / 2 - .02) - .015, s * (d / 2 - .02) + .015, mahog)
    p.b(-L / 2 + .06, L / 2 - .05, .28, .48, -d / 2 + .03, d / 2 - .03, white, .03, 3)
    o = bar((-L / 2 + .55, .3, -d / 2 - .01), (L / 2 - .055, h + .02, d / 2 + .01)); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=26, use_grid_fill=True)
    for v in bm.verts:
        q = v.co; e = min(d / 2 + .01 - abs(q.z), .1) / .1; top = (q.y - .3) / (h - .28); q.y += (noise.noise(Vector((q.x * 4, 0, q.z * 4))) * .03 + noise.noise(Vector((q.x * 11, 3, q.z * 9))) * .014) * top - (1 - e) ** 2 * .05 * top; q.z += noise.noise(Vector((q.x * 9, q.y * 3, 1))) * .02
    bm.to_mesh(o.data); bm.free(); p.put(o, clo('#7b8794'), soft=True)
    p.put(bevel(bar((-L / 2 + .5, h + .01, -d / 2 - .005), (-L / 2 + .72, h + .035, d / 2 + .005)), .01, 2), clo('#d8d4c8'), soft=True)
    for s in (1, -1): p.put(move(cushion(.42, .17, .66, .05, 1.2), (-L / 2 + .3, .47, s * d * .23), (0, s * 4, 12)), clo('#e0dcd0'), soft=True)
def bath(p):
    w, h, d = p.w, p.h, p.d; o = prism(rrect(w, d, min(w, d) * .3, n=8), h - .06, 'y', h / 2 + .03, 1.0)
    for v in o.data.vertices:
        if v.co.y < .1: v.co.x *= .86; v.co.z *= .92
    c = prism(rrect(w - .13, d - .13, (min(w, d) - .13) * .32, n=8), h, 'y', h / 2 + .12)
    for v in c.data.vertices:
        if v.co.y < .2: v.co.x *= .72; v.co.z *= .84
    p.put(cut(o, c), cer, .014, 4); a = (0, h, -d / 2 + .08) if d > w else (-w / 2 + .08, h, 0)
    for s in (1, -1): p.put(tube([(a[0] + s * .07, a[1], a[2]), (a[0] + s * .07, a[1] + .1, a[2])], .012, 12, False, 1), chrome, soft=True); p.put(torus3((a[0] + s * .07, a[1] + .11, a[2]), .024, .006), chrome, soft=True)
    p.put(tube([(a[0], h, a[2]), (a[0], h + .14, a[2]), (a[0], h + .17, a[2] + .05), (a[0], h + .13, a[2] + .13)], .012, 12), chrome, soft=True)
    for x in (-w / 2 + .14, w / 2 - .14):
        for z in (-d / 2 + .2, d / 2 - .2): p.put(lathe([(.03, 0), (.036, .01), (.02, .04), (.035, .1)], 'y', (x, 0, z), 14), iron, soft=True)
def basin(p):
    w, h, d = p.w, p.h, p.d; c = Mat('#cfd3cc', .5, 0, 'arm', .3, .8); p.b(-w / 2 + .02, w / 2 - .02, .08, h - .13, -d / 2, d / 2 - .04, c)
    for a, b, s in ((-w / 2 + .02, 0, 1), (0, w / 2 - .02, -1)): panel_door(p, a, b, .1, h - .15, d / 2 - .02, c, 'knob', s, chrome)
    o = bar((-w / 2, h - .13, -d / 2), (w / 2, h, d / 2)); p.put(cut(o, ball(1, (0, h + .01, .03), 36, (w * .34, .13, d * .34))), cer, .012, 3)
    p.put(tube([(0, h, -d / 2 + .07), (0, h + .11, -d / 2 + .07), (0, h + .14, -d / 2 + .11), (0, h + .1, -d / 2 + .18)], .012, 12), chrome, soft=True)
    p.put(bar((-w * .4, h + .35, -d / 2), (w * .4, h + 1.05, -d / 2 + .02)), mahog, .005); p.b(-w * .4 + .035, w * .4 - .035, h + .385, h + 1.015, -d / 2 + .018, -d / 2 + .022, Mat('#c9d3d6', .05, 1), 0)
def van(p):
    w, h, d = p.w, p.h, p.d; H = 2.15; c = Mat('#c3c6bf', .32, .1, 'arm', .1, .85, '#8a8c88')   # faces +z; taller than its box is solid for
    side = [(-d / 2 + .02, .34), (d / 2 - .06, .34), (d / 2, .42), (d / 2, .82), (d / 2 - .12, .98), (d / 2 - .72, 1.12), (d / 2 - 1.28, H - .1), (d / 2 - 1.5, H), (-d / 2 + .1, H), (-d / 2, H - .12)]
    o = prism(side, w - .04)
    for v in o.data.vertices: v.co.x *= 1 - max(0, v.co.y - 1.05) * .09
    for z in (-d / 2 + .82, d / 2 - .82): cut(o, cyl(.4, w * 2, 'x', (0, .33, z), 36))
    p.put(bevel(o, .05, 4, 25), c)
    def on(z, y): return (w / 2 - .02) * (1 - max(0, y - 1.05) * .09)
    for s in (1, -1):
        g = prism([(d / 2 - 1.62, 1.14), (d / 2 - .86, 1.14), (d / 2 - 1.26, 1.86), (d / 2 - 1.62, 1.86)], .012, 'x', 0)
        for v in g.data.vertices: v.co.x += s * (on(0, v.co.y) + .001)
        p.put(g, glass, .004)
        for z in (d / 2 - 1.7, d / 2 - .78, -d / 2 + .06, .1): 
            l = bar((-.004, .45, z - .004), (.004, 1.95 if z < 1 else 1.12, z + .004))
            for v in l.data.vertices: v.co.x += s * (on(0, v.co.y) + .0)
            p.put(l, black)
        p.b(s * (w / 2 + .0) - .012, s * (w / 2 + .0) + .012, .62, .7, -d / 2 + 1.3, d / 2 - 1.3, black, .006, 2); p.put(bar((s * (w / 2) - .015, 1.02, d / 2 - 1.52), (s * (w / 2) + .015, 1.05, d / 2 - 1.38)), black, .005)
        p.put(ball(1, (s * (w / 2 + .1), 1.22, d / 2 - .9), 16, (.09, .12, .05)), black, soft=True)
        for z in (-d / 2 + .82, d / 2 - .82):
            t = lathe([(.17, -.1), (.29, -.105), (.335, -.085), (.345, -.05), (.345, .05), (.335, .085), (.29, .105), (.17, .1)], 'x', (s * (w / 2 - .16), .345, z), 40); p.put(t, Mat('#19191a', .9, 0, 'arm', 0), soft=True)
            p.put(cut(lathe([(.02, -.05), (.205, -.05), (.215, .085), (.2, .09), (.185, .05), (.07, .035), (.05, .07), (.02, .072)], 'x', (0, 0, 0), 32), *[cyl(.022, .4, 'x', (0, math.sin(a) * .125, math.cos(a) * .125), 12) for a in [k * math.pi / 4 for k in range(8)]]), Mat('#9a9d9d', .4, .9, 'arm', .3)); scale(p.items[-1][0], (s, 1, 1)); move(p.items[-1][0], (s * (w / 2 - .16), .345, z))
        p.put(prism(rrect(.26, .15, .04, s * (w / 2 - .24), .76), .03, 'z', d / 2 - .004), Mat('#d7dbd9', .08, .3, 'arm', 0), .008, 2); p.put(bar((s * (w / 2 - .12) - .05, .9, -d / 2 - .008), (s * (w / 2 - .12) + .05, 1.3, -d / 2 + .02)), Mat('#7a1712', .15, 0, 'arm', 0), .006, 2)
    ws = prism([(-w * .42, 0), (w * .42, 0), (w * .38, .98), (-w * .38, .98)], .012, 'z', 0); p.put(move(ws, (0, 1.13, d / 2 - .705), (-29, 0, 0)), glass, .005)
    p.b(-w / 2 + .02, w / 2 - .02, .36, .58, d / 2 - .06, d / 2 + .05, black, .03, 3); p.b(-w / 2 + .02, w / 2 - .02, .36, .54, -d / 2 - .06, -d / 2 + .05, black, .03, 3); p.b(-.42, .42, .66, .84, d / 2 - .02, d / 2 + .006, black, .01)
    p.b(-.26, .26, .42, .53, d / 2 + .05, d / 2 + .056, white, .002); p.b(-.26, .26, .62, .73, -d / 2 - .01, -d / 2 - .002, Mat('#d8b93a', .5), .002); p.b(-.004, .004, .56, H - .15, -d / 2 - .004, -d / 2 + .02, black, 0)
def planter(p):
    w, h, d = p.w, p.h, p.d; c = Mat('#a29b8c', .9, 0, 'conc', .2, .9); hh = min(.55, h * .55); L = max(w, d)
    o = bar((-w / 2, 0, -d / 2), (w / 2, hh, d / 2)); p.put(cut(o, bar((-w / 2 + .07, hh - .07, -d / 2 + .07), (w / 2 - .07, hh + 1, d / 2 - .07))), c, .015, 2); p.b(-w / 2 + .06, w / 2 - .06, hh - .1, hh - .05, -d / 2 + .06, d / 2 - .06, Mat('#2e241b', .95, 0, 'plain'), 0)
    bm = bmesh.new(); n = int(1500 * w * d)
    for k in range(n):   # a clipped hedge, leaf by leaf
        x, z, y = R.uniform(-1, 1), R.uniform(-1, 1), R.random(); f = R.randrange(3)
        if f == 0: x = math.copysign(1 - R.random() * .12, x)
        elif f == 1: z = math.copysign(1 - R.random() * .2, z)
        else: y = 1 - R.random() * .16
        c_ = Vector((x * (w / 2 - .06), hh - .08 + y * (h - hh + .06), z * (d / 2 - .06))) + noise.noise_vector(Vector((x * w * 3, y * 3, z * d * 3))) * .05; a = Vector((R.gauss(0, 1), R.gauss(.6, 1), R.gauss(0, 1))).normalized(); b = a.orthogonal().normalized(); b = Matrix.Rotation(R.random() * 6.28, 3, a) @ b; e = a.cross(b); l = R.uniform(.028, .05)
        bm.faces.new([bm.verts.new(c_ + b * l), bm.verts.new(c_ + e * l * .45), bm.verts.new(c_ - b * l), bm.verts.new(c_ - e * l * .45)])
    me = bpy.data.meshes.new('hedge'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('hedge', me); bpy.context.scene.collection.objects.link(o)
    def green(q): k = .55 + .5 * (q.y - hh) / (h - hh) + noise.noise(q * 31) * .5; return [max(0, a * k) for a in lin('#4f6b34')]
    p.put(o, Mat('#4f6b34', .8, 0, 'leaf', 0, .5), tint=green, soft=True); p.b(-w / 2 + .1, w / 2 - .1, hh - .05, h - .08, -d / 2 + .1, d / 2 - .1, Mat('#1c2714', .95, 0, 'plain'), 0)
def skip(p):
    w, h, d = p.w, p.h, p.d; c = paint('#c08a24', .8); a, t = [(-w / 2, h), (w / 2, h), (w / 2 - .42, .06), (-w / 2 + .42, .06)], .02
    o = prism(a, d, 'z'); p.put(cut(o, prism([(-w / 2 + .05, h + .1), (w / 2 - .05, h + .1), (w / 2 - .45, .1), (-w / 2 + .45, .1)], d - .05, 'z')), c, .004); p.put(cut(bar((-w / 2 - .03, h - .05, -d / 2 - .03), (w / 2 + .03, h + .01, d / 2 + .03)), bar((-w / 2 + .04, h - .1, -d / 2 + .03), (w / 2 - .04, h + .1, d / 2 - .03))), c, .006, 2)
    for x in (-w * .3, 0, w * .3):
        for s in (1, -1): p.b(x - .03, x + .03, .1, h - .04, s * d / 2 - .02, s * d / 2 + .02, c)
    p.b(-w / 2 + .3, w / 2 - .3, .3, h * .72, -d / 2 + .04, d / 2 - .04, Mat('#6f675b', .95, 0, 'conc'), 0)
    for k in range(46):
        q = R.random(); s = (R.uniform(.08, .2), R.uniform(.05, .1), R.uniform(.08, .16)) if q < .7 else (R.uniform(.5, 1.1), .04, .09); o = box(s); p.put(move(o, (R.uniform(-w / 2 + .5, w / 2 - .5), h * .72 + R.uniform(0, .16), R.uniform(-d / 2 + .2, d / 2 - .2)), (R.uniform(-30, 30), R.uniform(0, 180), R.uniform(-30, 30))), Mat(R.choice(['#8c4d38', '#9b8f80', '#cfcabc']), .9, 0, 'plain', .2) if q < .7 else pine, .006, 1)

MAKE = dict(crate=crate, table=lambda p: table(p, low=p.h < .5), counter=counter, fridge=fridge, desk=desk, rostrum=rostrum, wardrobe=wardrobe, bookcase=bookcase, cabinet=cabinet, safe=safe, rack=rack, plinth=plinth, boxes=boxes, sofa=sofa, bed=bed, bath=bath, basin=basin, van=van, planter=planter, skip=skip)
parts = {}; shown = {}
for b in D['boxes']:
    if b['look'] not in MAKE or (only and b['look'] not in only): continue
    (x0, y0, z0), (x1, y1, z1), f = b['min'], b['max'], b['face']      # face: 0 +z, 1 +x, 2 -z, 3 -x
    if b['look'] == 'bed': f = 0
    w, d = (x1 - x0, z1 - z0) if f % 2 == 0 else (z1 - z0, x1 - x0)
    p = Prop(w, y1 - y0, d); MAKE[b['look']](p)
    if sheetdir and b['look'] not in shown:
        q = shown[b['look']] = Part(b['look'])
        for o, m, t, s in p.items: q.items.append((copy(o), m, t, s))
    for o, m, t, s in p.items:
        move(o, ((x0 + x1) / 2, y0, (z0 + z1) / 2), (0, 90 * f, 0))
    if not sheetdir or '--sheetonly' not in sys.argv:
        g = parts.setdefault(b['zone'], Part(b['zone']))
        # (a tint is worked out where the thing was made, so carried back there)
        M = Matrix.Rotation(-math.radians(90 * f), 4, 'Y') @ Matrix.Translation((-(x0 + x1) / 2, -y0, -(z0 + z1) / 2))
        g.items += [(o, m, (lambda q, t=t, M=M: t(M @ q)) if t else None, s) for o, m, t, s in p.items]

# ---- what hangs on the outer walls, which nothing knocks down: pictures between the windows, curtains, radiators under them
def picture(p, w, h, seed):
    r = random.Random(seed); f = [Mat('#8f6b2c', .4, .7, 'arm', .4, .9, '#d8b768'), mahog, Mat('#2a2220', .5, 0, 'arm', .2)][seed % 3]; q = .06
    o = prism([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], .035, 'z', .018); cut(o, bar((-w / 2 + q, -h / 2 + q, -.1), (w / 2 - q, h / 2 - q, .1))); p.put(o, f, .009, 3)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=38, y_segments=28, size=.5)
    o = new('canvas', bm); scale(o, (w - q * 2 + .004, h - q * 2 + .004, 1)); move(o, (0, 0, .014)); hz, kind, off = r.uniform(-.12, .1), seed % 4, r.uniform(0, 90)
    sky = [('#c9b58a', '#6f8796'), ('#d8a06a', '#5a4c5e'), ('#b9c0b8', '#7b8a8c'), ('#3a4038', '#1d1f1c')][kind]
    def art(v):
        x, y = v.x / w, v.y / h; n = lambda a, s=0: noise.noise(Vector((x * a, y * a * 1.6, off + s)))
        mix = lambda a, b, t: [lin(a)[i] * (1 - t) + lin(b)[i] * t for i in range(3)] if isinstance(a, str) else [a[i] * (1 - t) + b[i] * t for i in range(3)]
        st = lambda e0, e1, t: max(0, min(1, (t - e0) / (e1 - e0)))
        if kind == 3:   # somebody's great uncle, in the dark
            c = mix(sky[1], sky[0], st(.6, 0, math.hypot(x, y)) * .8); d = math.hypot(x / .26, (y + .52) / .42); c = mix(c, lin('#241a16'), st(1.05, .95, d)); d = math.hypot(x / .062, (y + .1) / .07); c = mix(c, lin('#d9d2c0'), st(1.1, .9, d)); d = math.hypot((x - .01) / .1, (y - .1) / .17)
            c = mix(c, mix('#6f4a35', '#c99a78', st(.1, -.08, x)), st(1.06, .92, d)); return mix(c, lin('#2b211c'), st(1.25, 1.05, math.hypot(x / .12, (y - .19) / .13)) * st(.13, .19, y + abs(x) * .3))
        c = mix(sky[0], sky[1], st(hz, .5, y + n(3) * .16)); c = mix(c, lin('#efe3c8'), st(.12, .5, n(5, 3)) * st(hz, hz + .2, y) * .7)
        for k, (e, col, a) in enumerate(((.13, '#7c8a86', 3), (.05, '#5b6a4c', 5), (-.05, '#4a5232', 8))): c = mix(c, lin(col), st(hz + e + n(a, 9 + k) * .16, hz + e - .02 + n(a, 9 + k) * .16, y) if 1 else 0)
        if kind == 0: c = mix(c, lin('#9fb0ae'), st(.06, .0, abs(x + y * .8 + .2 + math.sin(y * 14) * .05)) * st(hz - .06, hz - .1, y))
        if kind == 2: c = mix(c, lin('#22261f'), st(.2, .1, math.hypot((x - .22) / 1, (y - hz - .14) / 1.1) + n(16) * .09)); c = mix(c, lin('#1b1512'), st(.014, .008, abs(x - .22)) * st(hz + .1, hz, y) * st(hz - .2, hz - .18, y))
        return [max(0, v_ * (.8 + n(40) * .22)) for v_ in c]
    p.put(o, Mat('#888888', .5, 0, 'arm', 0, .5), tint=art, soft=True)
def radiator(p, w):
    c = Mat('#d5d2c6', .45, .1, 'arm', .3, .9, '#8a7f6a'); n = round(w / .07)
    for k in range(n): x = -w / 2 + w * (k + .5) / n; p.put(prism(rrect(.052, .56, .022, x, .4, 2), .1, 'z', .085), c, .014, 1)
    for y in (.18, .62): p.put(cyl(.018, w, 'x', (0, y, .085), 12), c)
    p.put(cyl(.011, .2, 'y', (w / 2 + .035, .08, .085), 12), c, soft=False); p.put(lathe([(.02, 0), (.026, .01), (.026, .045), (.018, .05)], 'y', (w / 2 + .035, .18, .085), 14), black, soft=True)
def curtain(p, w, h, c):
    # (hung far enough out to clear the sill)
    rail_ = w / 2 + .3; p.put(cyl(.014, rail_ * 2, 'x', (0, h, .15), 12), brass)
    for s in (1, -1):
        p.put(ball(.026, (s * rail_, h, .15), 14), brass, soft=True); N, M = 36, 8; v, f = [], []
        for j in range(M + 1):
            t = j / M
            for i in range(N + 1):
                u = i / N; x = s * (w / 2 - .06 + u * (.34 - .1 * math.sin(math.pi * min(1, t * 1.6)))); v.append((x, h + .02 - t * (h + 0), .15 + math.sin(u * 38 + t * .8) * .034 + noise.noise(Vector((u * 3, t * 3, s * 7))) * .02))
        for j in range(M):
            for i in range(N): a = j * (N + 1) + i; f.append((a, a + 1, a + N + 2, a + N + 1))
        p.put(raw(v, f), Mat(c, .95, 0, 'drape', .1, .9), soft=True)
def rug(p, w, d, cs):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=76, y_segments=54, size=.5); o = new('rug', bm); scale(o, (w, d, 1)); move(o, rot=(-90, 0, 0)); move(o, (0, .008, 0))
    A, B, C = (lin(c) for c in cs)
    def pat(q):
        x, z = abs(q.x) / (w / 2), abs(q.z) / (d / 2); e = min((1 - x) * w / 2, (1 - z) * d / 2)
        c = C if e < .05 else B if e < .22 and (int(q.x * 14) + int(q.z * 14)) % 2 else A if e < .24 else C if e < .28 else A
        if e >= .28: m = abs(q.x) * 1.1 + abs(q.z) * 1.6; c = B if m < .35 else C if m < .42 else c; c = C if (abs(math.sin(q.x * 9)) + abs(math.sin(q.z * 9))) < .32 else c
        k = .85 + noise.noise(q * 30) * .2; return [v * k for v in c]
    p.put(o, clo('#777777'), tint=pat, soft=True)
if not only:
    rs = {r['name']: r for r in D['rooms']}; drape = dict(saleroom='#5c2a24', office='#3a4a52', lounge='#6b5a34', bedroom='#5a4a5c', gallery='#4a4238'); n = 0
    def hang(p, r, side, u, y):
        F = r['floor'] * 3.2; at = [(u, F + y, r['z0'] + .152 - .0), (r['x0'] + .152, F + y, u), (u, F + y, r['z1'] - .152), (r['x1'] - .152, F + y, u)][side]; g = parts.setdefault(r['name'], Part(r['name'])); M = Matrix.Rotation(-math.radians(90 * side), 4, 'Y') @ Matrix.Translation([-v for v in at])
        for o, m, t, s in p.items: move(o, at, (0, 90 * side, 0)); g.items.append((o, m, (lambda q, t=t, M=M: t(M @ q)) if t else None, s))
    for r in D['rooms']:
        for side, (ax, c, a, b) in enumerate(((2, r['z0'], r['x0'], r['x1']), (0, r['x0'], r['z0'], r['z1']), (2, r['z1'], r['x0'], r['x1']), (0, r['x1'], r['z0'], r['z1']))):
            if c not in (0, 22 if ax == 0 else 15): continue
            F = r['floor'] * 3.2; ws = sorted([w for w in D['ways'] if w['ax'] == ax and abs(w['c'] - c) < .2 and a < (w['u0'] + w['u1']) / 2 < b and abs(w['v0'] - F) < 1.6], key=lambda w: w['u0'])
            tall = [q for q in D['boxes'] if q['zone'] == r['name'] and q['max'][1] - F > .95 and (abs(q['min'][ax] - c) < .6 or abs(q['max'][ax] - c) < .6)]; hit = lambda u0, u1: any(q['max'][2 - ax] > u0 and q['min'][2 - ax] < u1 for q in tall)
            low = [q for q in D['boxes'] if q['zone'] == r['name'] and q['min'][1] - F < .3 and (abs(q['min'][ax] - c) < .4 or abs(q['max'][ax] - c) < .4)]
            for w in ws:
                m, wd = (w['u0'] + w['u1']) / 2, w['u1'] - w['u0']
                if not w.get('window'): continue
                if r['name'] in drape: q = Prop(1, 1, 1); curtain(q, wd, 2.42, drape[r['name']]); hang(q, r, side, m, 0)
                if not any(q['max'][2 - ax] > w['u0'] and q['min'][2 - ax] < w['u1'] for q in low): q = Prop(1, 1, 1); radiator(q, min(1.1, wd * .8)); hang(q, r, side, m, 0)
            if r['name'] not in ('saleroom', 'office', 'gallery', 'lounge', 'bedroom', 'landing'): continue
            e = [a + .2] + [v for w in ws for v in (w['u0'] - .38, w['u1'] + .38)] + [b - .2]
            for u0, u1 in zip(e[::2], e[1::2]):
                k = int((u1 - u0) / 1.35)
                for j in range(k):
                    u = u0 + (u1 - u0) * (j + .5) / k; n += 1; wd = [1.05, .72, .9][n % 3]; h = [.75, .92, .66][n % 3]
                    if n % 4 == 3: wd, h = .66, .86
                    if not hit(u - wd / 2, u + wd / 2): q = Prop(1, 1, 1); picture(q, wd, h, n); hang(q, r, side, u, 1.62)
    for r, x, z, w, d, cs in (('saleroom', 4, 4.9, 4.2, 3, ('#6b2a22', '#b99a5a', '#1f2a33')), ('office', 17, 3.2, 3.4, 2.4, ('#2c3f4a', '#a98d5a', '#5a2a24'))):
        q = Prop(1, 1, 1); rug(q, w, d, cs); g = parts.setdefault(r, Part(r))
        for o, m, t, s in q.items: move(o, (x, 0, z)); g.items.append((o, m, lambda v, t=t, x=x, z=z: t(v - Vector((x, 0, z))), s))
if '--sheetonly' not in sys.argv: pack(list(parts.values()), 'public/kickplate/props', .22, 24, True)
if sheetdir:
    os.makedirs(sheetdir, exist_ok=True)
    for q in parts.values():
        for o, *_ in q.items: o.hide_render = True
    sheet(list(shown.values()), os.path.join(sheetdir, 'p'), (.65, .5, 1))
