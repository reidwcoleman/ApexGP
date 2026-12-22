"""What stands about on Sunny Side Down's forts: crates, barrels, ladders, banners, lanterns. The forts themselves, their stones and floors, are
worked out in src/sunny/maps.ts and painted by tools/sunny/paint.py. A piece stands on its cell's middle (a cell is 2 by 2, a storey 2 high);
one that hangs on a wall belongs to the block behind it and faces -y. blender -b -P tools/sunny/blend/arena.py   then: node tools/sunny/nav.mjs"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
clear(); random.seed(6)
CREAM, RED, MUST, SAGE, BLUE, INK, WHITE, WOOD, DARK, STEEL = '#fff1d6', '#c93a2e', '#e8b04a', '#6fa35c', '#2f6db8', '#2d2a32', '#fffaf0', '#d3a068', '#8a5a34', '#c3ccd4'
S, P = 2., {}
def piece(theme, name):
    def w(f): P[f'{theme}_{name}'] = f; return f
    return w
THEMES = ['stone', 'sand', 'brick', 'ruin', 'dock', 'ice', 'moon', 'cake', 'farm']

# ---- on the walls ----------------------------------------------------------------------------------------------------------------------
def banner(c, dark, rod='#7a5230', knob=MUST):
    """a long cloth with a hem of gold and a fried egg on it, a little blown out at the foot"""
    def cloth(w, z0, z1, tip, y, col, d=.03, notch=True):
        n = 6; pts = lambda x: [(x, z1 - (z1 - z0) * i / n) for i in range(n + 1)]; out = lambda z: y - .07 * math.sin((1.75 - z) * 1.9) ** 2
        bm = bmesh.new(); cols_ = [-w, 0, w]; g = [[bm.verts.new((x, out(z) , z - (tip if (abs(x) > .01) == notch and i == n else 0))) for i, (_, z) in enumerate(pts(x))] for x in cols_]
        for a, b in zip(g, g[1:]):
            for i in range(n): bm.faces.new([a[i], a[i + 1], b[i + 1], b[i]])
        put(bm, col, angle=60)
    cloth(.55, .32, 1.72, .26, -1.05, MUST); cloth(.475, .42, 1.69, .22, -1.062, c); cloth(.475, 1.5, 1.69, 0, -1.07, dark)
    white = [(math.cos(a) * .3 * (1 + .14 * math.sin(a * 3 + .6) + .07 * math.sin(a * 5)), math.sin(a) * .34 * (1 + .12 * math.sin(a * 3 + 1.8))) for a in [i * math.tau / 26 for i in range(26)]]
    slab(white, .02, WHITE, at=(0, -1.118, 1.02), rot=(90, 0, 0), bev=0); lathe([(.15, 0), (.14, .035), (.08, .06), (0, .066)], '#f6a821', at=(.02, -1.13, 1.04), rot=(90, 0, 0), n=16)
    cyl(.04, 1.36, rod, at=(-.68, -1.08, 1.74), rot=(0, 90, 0), n=8, bev=0); [ball(.075, knob, 'gloss', (x, -1.08, 1.74), n=8) for x in (-.7, .7)]
def lantern(iron, light, glass=True):
    box(.22, .06, .34, iron, at=(0, -1.0, 1.2), bev=.02, seg=1); tube([(0, -1.02, 1.46), (0, -1.16, 1.56), (0, -1.3, 1.5)], .03, iron, n=6); cyl(.03, .1, iron, at=(0, -1.3, 1.4), n=6, bev=0)
    lathe([(0, 1.44), (.05, 1.42), (.17, 1.3), (.17, 1.27), (0, 1.27)], iron, at=(0, -1.3, 0), n=8); cyl(.115, .27, light, 'glow', at=(0, -1.3, 1.0), n=8, bev=.03); [box(.025, .025, .29, iron, at=(a * .1, -1.3 + b * .1, .99), bev=0) for a in (-1, 1) for b in (-1, 1)]; cyl(.17, .06, iron, at=(0, -1.3, .94), n=8, bev=.015)
def torch(wood, iron, flame):
    tube([(0, -1.0, .78), (0, -1.2, 1.24)], .055, wood, n=7); box(.18, .06, .2, iron, at=(0, -1.0, .8), bev=.02, seg=1); lathe([(.05, 0), (.13, .16), (.15, .2), (.1, .2), (0, .1)], iron, at=(0, -1.2, 1.18), rot=(23, 0, 0), n=9)
    lathe([(0, 0), (.1, .05), (.115, .14), (.06, .3), (0, .44)], flame, 'glow', at=(0, -1.24, 1.3), n=8); lathe([(0, 0), (.055, .05), (.06, .11), (0, .27)], '#fff0a8', 'glow', at=(.03, -1.32, 1.31), n=7)
for t in THEMES:
    sweet = t == 'cake'; steel = t in ('dock', 'moon')
    piece(t, 'flagA')(lambda s=sweet, k=steel: banner('#c93a2e', '#a02a22', '#fff4e2' if s else '#5d6a78' if k else '#7a5230')); piece(t, 'flagB')(lambda s=sweet, k=steel: banner('#2f6db8', '#21528f', '#fff4e2' if s else '#5d6a78' if k else '#7a5230'))
for t in ('stone', 'sand', 'ruin'): piece(t, 'lamp')(lambda: torch('#8a5a34', '#3c4046', '#ff7a2a'))
for t, i, l in (('brick', '#2f333c', '#ffc768'), ('dock', '#3c4650', '#fff0c0'), ('ice', '#3f6a94', '#ffd98a'), ('moon', '#6b7c94', '#8ce4ff'), ('cake', '#fff4e2', '#ffd76a'), ('farm', '#33363d', '#ffc768')): piece(t, 'lamp')(lambda i=i, l=l: lantern(i, l))

# ---- to hide behind --------------------------------------------------------------------------------------------------------------------
def crate(c, frame, iron=None):
    """boards in a frame, with a brace across every side"""
    box(1.46, 1.46, 1.34, c[1], at=(0, 0, .04), bev=0); h = 1.42 / 5
    for z in range(5): [box(1.5, 1.5, h - .03, c[z % len(c)], at=(0, 0, z * h + .015), bev=.012, seg=1)]
    for a in (-1, 1):
        for b in (-1, 1): box(.2, .2, 1.46, frame, at=(a * .7, b * .7, 0), bev=.025, seg=1)
        for z in (0, 1.28): box(1.3, .17, .2, frame, at=(0, a * .72, z), bev=.02, seg=1); box(.17, 1.3, .2, frame, at=(a * .72, 0, z), bev=.02, seg=1)
        L = math.hypot(1.2, 1.08); A = math.degrees(math.atan2(1.08, 1.2)); box(L, .12, .17, frame, at=(.05, a * .72, .67), rot=(0, -A, 0), bev=.015, seg=1); box(.12, L, .17, frame, at=(a * .72, -.05, .67), rot=(A, 0, 0), bev=.015, seg=1)
    if iron: [box(.27, .27, .16, iron, at=(a * .7, b * .7, z), bev=.02, seg=1) for a in (-1, 1) for b in (-1, 1) for z in (0, 1.32)]
    cbox(1.6, 1.6, 1.47)
def keg(c, hoop, r=.52, h=1.4):
    q = [(r * (.84 + .16 * math.sin(math.pi * i / 6)), h * i / 6) for i in range(7)]; n = 14
    for i in range(n): # staves
        a0, a1 = (i + .04) * math.tau / n, (i + .96) * math.tau / n; bm = bmesh.new(); v = [[bm.verts.new((R * math.cos(a), R * math.sin(a), z)) for R, z in q] for a in (a0, a1)]
        [bm.faces.new([v[0][j], v[1][j], v[1][j + 1], v[0][j + 1]]) for j in range(6)]; put(bm, c[i % len(c)], angle=50)
    lathe([(0, .02), (r * .83, .02), (r * .99, h / 2), (r * .82, h - .05), (0, h - .05)], '#4a3120', n=14)
    for z, w in ((.1, .13), (.42, .1), (h - .52, .1), (h - .23, .13)): R = lambda y: r * (.84 + .16 * math.sin(math.pi * y / h)); lathe([(R(z) + .005, z), (R(z) + .035, z + .01), (R(z + w) + .035, z + w - .01), (R(z + w) + .005, z + w)], hoop, n=16)
    ccyl(r * .97, h, n=10)
def boulder(c, moss=None, seed=0):
    r = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.84)
    for v in bm.verts: q = v.co * (1 + .3 * noise.noise(v.co * 1.6 + Vector((seed * 3.1, 2, 7)))); v.co = Vector((q.x * 1.08, q.y * .96, max(0, q.z * .9 + .52)))
    put(bm, c, angle=16, top=moss); ball(.26, c, at=(.84, -.5, .12), lump=.4, seed=seed, n=7); ccyl(.86, 1.05, r2=.5, n=9)
def bush(a, b, r=.78):
    [ball(q, c, at=p, sc=(1, 1, .9), lump=.12, seed=i, n=11) for i, (q, c, p) in enumerate(((r, a, (0, 0, .66)), (r * .62, b, (.34, -.28, 1.02)), (r * .55, b, (-.42, .2, .92)), (r * .5, a, (.1, .5, .8))))]; ccyl(.7, 1.3, n=9)
W1, W2 = ['#c79a63', '#bb8d57', '#d1a56f'], '#a0744a'
for t in ('stone', 'ruin'): piece(t, 'crate')(lambda: crate(W1, W2))
piece('sand', 'crate')(lambda: crate(['#cfa268', '#c3955c', '#d9ae75'], '#a87c4e', '#7d766f')); piece('dock', 'crate')(lambda: crate(['#87a27a', '#7c9870', '#92ad85'], '#66835f', '#e3b13c'))
for t in ('stone', 'sand'): piece(t, 'barrel')(lambda: keg(['#bb8a56', '#ae7e4b', '#c69662'], '#6b7078'))
piece('sand', 'rock')(lambda: boulder('#cfa566', '#e6c68c', 3)); piece('stone', 'rock')(lambda: boulder('#8f969c', '#b4babd', 1)); piece('ruin', 'rock')(lambda: boulder('#7b8878', '#8fae62', 5))
piece('stone', 'deco')(lambda: bush('#5c8f3a', '#76ab49')); piece('stone', 'ladder')(lambda: rungs('#a5763f', '#c4955a', .06))
@piece('sand', 'deco')
def _():
    q = [(math.sin(i * .34) * .3, 0, i * .52) for i in range(7)]; tube(q, [.24, .2, .18, .17, .16, .15, .14], '#8d6538', n=8); [lathe([(.2 - i * .008, 0), (.235 - i * .008, .06), (.19 - i * .008, .1)], '#a87c48', at=q[i], n=8) for i in range(1, 7)]
    for i in range(8):
        a = i * math.tau / 8 + .2; c, s = math.cos(a), math.sin(a); L = [(q[-1][0] + c * d, s * d, 3.15 + .42 * math.sin(d * 1.75) - .34 * d * d * .55) for d in (0, .45, .9, 1.35, 1.75)]; bm = bmesh.new(); V = []
        for j, (x, y, z) in enumerate(L): w = (.1, .3, .33, .24, .02)[j]; V.append([bm.verts.new((x - s * w, y + c * w, z - .1 * (w > .05))), bm.verts.new((x, y, z)), bm.verts.new((x + s * w, y - c * w, z - .1 * (w > .05)))])
        for u, v in zip(V, V[1:]): [bm.faces.new([u[k], v[k], v[k + 1], u[k + 1]]) for k in (0, 1)]
        g = bmesh.ops.duplicate(bm, geom=bm.faces[:])['geom']; bmesh.ops.reverse_faces(bm, faces=[f for f in g if isinstance(f, bmesh.types.BMFace)]); put(bm, ['#5f8f3c', '#75a548'][i % 2], angle=20)
    [ball(.12, '#6b4526', at=(q[-1][0] + math.cos(a) * .15, math.sin(a) * .15, 3.0), n=7) for a in (0, 2, 4)]; ccyl(.26, 3, n=7)
def rungs(rail, rung, r=.055, n=5, kind='matte', gap=.42):
    """leans on -y; the board behind it is only there to bump into"""
    [box(r * 2, r * 2, S + .02, rail, kind, (x, -.86, 0), bev=.015, seg=1) for x in (-gap, gap)]; [box(gap * 2, r * 1.5, r * 1.7, rung, kind, (0, -.86, (i + .5) * S / n), bev=.012, seg=1) for i in range(n)]
    cbox(1.0, .06, S, (0, -.97, 0))
IC, SN = ['#8fcbee', '#a3d7f4', '#7fbfe6', '#b4e1f8'], '#f8fcff'
def gift(c, r):
    def f(): box(1.5, 1.5, 1.12, c, bev=.04, seg=1); box(1.6, 1.6, .24, c, at=(0, 0, 1.06), bev=.04, seg=1); [box(*q, 1.33, r, bev=.01, seg=1) for q in ((.3, 1.63), (1.63, .3))]; [ball(.24, r, at=(x, 0, 1.44), sc=(1.1, .55, .75), n=10) for x in (-.22, .22)]; cbox(1.55, 1.55, 1.3)
    return f
def fir(h=1., lights=True):
    cyl(.16, .7, '#7a4a2c', n=7, bev=0)
    for i, (r, z, u) in enumerate(((1.0, .5, 1.25), (.8, 1.2, 1.1), (.56, 1.85, 1.0))): lathe([(0, z + .1), (r, z), (r * .5, z + u * .52), (0, z + u)], ['#2f8a5a', '#379a66', '#2f8a5a'][i], n=9); lathe([(r * .47, z + u * .56), (r * .3, z + u * .75), (0, z + u + .03)], SN, n=9)
    if lights: [ball(.075, [RED, MUST, BLUE][i % 3], 'glow', (math.cos(i * 2.1) * r, math.sin(i * 2.1) * r, z), n=6) for i, (r, z) in enumerate([(.93, .62), (.86, .72), (.9, .66), (.74, 1.3), (.7, 1.38), (.72, 1.34), (.5, 1.96), (.46, 2.04)])]; ball(.14, MUST, 'glow', (0, 0, 2.95), n=6)
SP, CRM, PINK, CHOC, MINT, JAMC = ['#f4c983', '#eebd70', '#f8d497'], '#fff4e2', '#ff9cc0', '#74432a', '#86e3c4', '#d9345c'

piece('sand', 'ladder')(lambda: rungs('#e9c48b', '#fbecd0', .06))
@piece('brick', 'crate')
def _(): box(1.6, 1.4, 1.2, '#dfe4ea', bev=.05, seg=1); cyl(.5, .05, '#5d6a80', at=(0, 0, 1.2), n=16, bev=0); [box(.84, .09, .03, '#dfe4ea', at=(0, 0, 1.25), rot=(0, 0, a), bev=0) for a in (0, 60, 120)]; [box(1.3, .03, .06, '#9aa5b4', at=(0, -.71, .2 + i * .16), bev=0) for i in range(6)]; cbox(1.6, 1.4, 1.25)
@piece('brick', 'barrel')
def _(): cyl(.62, 1.15, '#4f9d8c', r2=.7, n=16, bev=0); [lathe([(.66 + z * .06, z), (.72 + z * .06, z + .05), (.66 + z * .06, z + .1)], '#3f8576', n=16) for z in (.2, .7)]; lathe([(.76, 1.15), (.74, 1.25), (.3, 1.38), (0, 1.4)], '#3f8576', n=16); tube(arc((0, 0, 1.36), .14, 0, 180, 6), .03, INK, n=5); ccyl(.74, 1.4, n=10)
@piece('brick', 'deco')
def _(): box(1.1, 1.1, .7, '#a8683f', bev=.04, seg=1); [ball(r, c, at=(x, y, z), lump=.15, n=9) for r, c, x, y, z in ((.62, '#5f9d55', 0, 0, 1.25), (.45, '#74b465', .25, .1, 1.75), (.4, '#5f9d55', -.25, -.1, 1.65))]; cbox(1.1, 1.1, 1.9)
piece('brick', 'ladder')(lambda: rungs('#39404f', '#4c5568', .04, 6))
@piece('ruin', 'barrel')
def _(): lathe([(0, 0), (.42, 0), (.78, .6), (.7, 1.1), (.42, 1.3), (.5, 1.45), (.4, 1.45), (.36, 1.3), (0, 1.28)], '#d47c4e', n=16); lathe([(.79, .55), (.8, .6), (.79, .72)], WHITE, n=16); ccyl(.74, 1.42, n=10)
@piece('ruin', 'deco')
def _():
    for i in range(9): a = i * .698; c, s = math.cos(a), math.sin(a); tube([(0, 0, .1), (c * .5, s * .5, 1.0 + (i % 2) * .3), (c * 1.05, s * 1.05, .75 + (i % 2) * .2)], [.05, .17, .02], ['#5fa347', '#78ba57'][i % 2], n=5, flat=.25)
piece('ruin', 'ladder')(lambda: rungs('#8aa24c', '#c9a15f', .06))
@piece('dock', 'barrel')
def _(): cyl(.62, 1.4, '#2f86d4', 'gloss', n=16, bev=.03); [lathe([(.62, z), (.67, z + .04), (.62, z + .08)], '#1f5f9c', n=16) for z in (.42, .92)]; cyl(.09, .04, INK, at=(.3, 0, 1.4), n=8, bev=0); ccyl(.64, 1.4, n=10)
@piece('dock', 'deco')
def _(): cyl(.28, .3, INK, n=10, bev=.03); cyl(.08, 3.6, '#5d6a78', n=8, bev=0); tube([(0, 0, 3.55), (0, -.4, 3.75), (0, -.8, 3.7)], .06, '#5d6a78', n=6); box(.34, .6, .14, WHITE, at=(0, -.95, 3.56), bev=.03, seg=1); box(.24, .46, .04, '#fff0b8', 'glow', (0, -.95, 3.52), bev=0); ccyl(.2, 3.4, n=6)
piece('dock', 'ladder')(lambda: rungs(MUST, '#d89a20', .045, 6))
piece('ice', 'crate')(gift('#e2412f', '#ffd23c'))
@piece('ice', 'barrel')
def _(): ball(.64, SN, at=(0, 0, .42), n=16); ball(.42, SN, at=(0, 0, 1.02), n=14); ball(.29, SN, at=(0, 0, 1.45), n=14); [ball(.04, INK, at=(x, -.265, 1.52), n=6) for x in (-.1, .1)]; lathe([(.06, 0), (0, .32)], '#ff8a1c', at=(0, -.26, 1.45), rot=(90, 0, 0), n=7); [ball(.045, INK, at=(0, -.41, z), n=6) for z in (.95, 1.12)]; tube([(math.cos(i * .6) * .31, math.sin(i * .6) * .31, 1.26) for i in range(11)], .07, RED, n=6); ccyl(.6, 1.6, n=10)
@piece('ice', 'deco')
def _(): fir(); ccyl(.55, 2.2, n=8)
piece('ice', 'ladder')(lambda: rungs('#ffffff', RED, .06, 6, 'gloss'))
@piece('moon', 'crate')
def _(): box(1.5, 1.5, 1.3, '#eef3f8', bev=.1, seg=2); [box(1.54, .24, 1.0, '#2f86d4', at=(0, 0, .15), bev=.03, seg=1), box(.24, 1.54, 1.0, '#2f86d4', at=(0, 0, .15), bev=.03, seg=1)]; cbox(1.5, 1.5, 1.3)
@piece('moon', 'barrel')
def _(): cyl(.6, 1.5, '#ff8a1c', 'gloss', n=16, bev=.12); [cyl(.62, .1, '#eef3f8', at=(0, 0, z), n=16, bev=0) for z in (.35, 1.0)]; cyl(.14, .16, '#6b7c94', at=(0, 0, 1.5), n=8, bev=0); ccyl(.62, 1.6, n=10)
@piece('moon', 'deco')
def _(): cyl(.5, .2, '#6b7c94', n=10, bev=.04); cyl(.08, 2.2, '#dfe6ee', n=8, bev=0); lathe([(0, 0), (.6, .16), (.95, .5), (.9, .52), (.55, .22), (0, .08)], '#eef3f8', at=(0, 0, 2.15), rot=(38, 0, 25), n=16); ball(.09, RED, 'glow', (.18, -.38, 2.68), n=7); ccyl(.3, 2.2, n=6)
piece('moon', 'ladder')(lambda: rungs('#dfe6ee', '#ff8a1c', .045, 6))
@piece('cake', 'crate')
def _():
    box(1.6, 1.6, 1.16, CHOC, bev=.05, seg=1); [box(.68, .68, .1, '#8a5233', 'gloss', at=(x, y, 1.16), bev=.05, seg=1) for x in (-.38, .38) for y in (-.38, .38)]; box(1.66, 1.66, .62, '#e8425f', 'gloss', bev=.03, seg=1); box(1.68, 1.68, .1, '#ffd23c', at=(0, 0, .56), bev=.02, seg=1); cbox(1.62, 1.62, 1.26)
@piece('cake', 'barrel')
def _():
    lathe([(0, 0), (.46, 0), (.72, .72), (.64, .74), (0, .72)], '#5bc8f2', n=18); [box(.03, .05, .74, '#2f9fd0', at=(math.cos(a) * .6, math.sin(a) * .6, .0), rot=(math.sin(a) * -17, math.cos(a) * 17, 0), bev=0) for a in [i * .524 for i in range(12)]]
    [lathe([(0, z), (r, z), (r * 1.06, z + .12), (r * .8, z + .25), (0, z + .25)], CRM, n=18) for r, z in ((.74, .68), (.56, .88), (.36, 1.07))]; ball(.17, '#e3203c', 'gloss', (0, 0, 1.42), n=12); ccyl(.7, 1.4, n=10)
@piece('cake', 'deco')
def _():
    cyl(.34, .14, CRM, n=14, bev=.05); cyl(.17, 2.1, '#fffaf0', 'gloss', n=12, bev=0); tube([(math.cos(t * .6) * .15, math.sin(t * .6) * .15, .2 + t * .08) for t in range(24)], .05, '#5bc8f2', n=6); cyl(.02, .16, INK, at=(0, 0, 2.1), n=5, bev=0); lathe([(0, 2.2), (.12, 2.34), (.09, 2.52), (0, 2.76)], '#ffc23a', 'glow', n=10); ccyl(.22, 2.2, n=6)
piece('cake', 'ladder')(lambda: rungs('#ffffff', '#ff6f9f', .06, 6, 'gloss'))
@piece('farm', 'crate')
def _():
    [box(1.6, .1, .3, ['#d9a566', '#cf995a'][i % 2], at=(0, s * .75, .06 + i * .34), bev=.01, seg=1) for i in range(3) for s in (-1, 1)]; [box(.1, 1.6, .3, ['#d9a566', '#cf995a'][i % 2], at=(s * .75, 0, .06 + i * .34), bev=.01, seg=1) for i in range(3) for s in (-1, 1)]; [box(.16, .16, 1.1, '#a87345', at=(a * .68, b * .68, 0), bev=0) for a in (-1, 1) for b in (-1, 1)]
    ball(.8, '#f0cb5a', at=(0, 0, .86), sc=(.95, .95, .18), n=12); [ball(.2, ['#fff4e4', '#e9bd90'][i % 2], at=(math.cos(i * 1.257) * .4, math.sin(i * 1.257) * .4, 1.06), sc=(1, 1, 1.25), n=10) for i in range(5)]; cbox(1.6, 1.6, 1.2)
@piece('farm', 'barrel')
def _(): lathe([(0, 0), (.52, 0), (.55, .06), (.55, .82), (.36, 1.08), (.36, 1.24), (.44, 1.26), (.44, 1.34), (0, 1.38)], '#cfd8e0', 'metal', n=18); [tube(arc((s * .55, 0, .82), .13, 90 - s * 90, 90 - s * 270, 8), .035, '#9aa7b2', 'metal', n=6) for s in (-1, 1)]; ccyl(.58, 1.36, n=10)
@piece('farm', 'deco')
def _():
    for x, y, h, k in ((0, 0, 2.2, 1.), (.5, .3, 1.7, .8), (-.45, .25, 1.45, .7)):
        tube([(x, y, 0), (x + .05, y, h * .5), (x, y, h)], .05, '#5a9a3e', n=6); [ball(.26 * k, '#6cb04a', at=(x + s * .24, y, h * z), rot=(0, s * -25, 0), sc=(1.2, .6, .15), n=7) for s, z in ((-1, .35), (1, .55))]
        cyl(.3 * k, .1, '#6b3f1e', at=(x, y - .03, h), rot=(75, 0, 0), n=14, bev=.03); [ball(.2 * k, '#ffc52e', at=(x + math.cos(a) * .4 * k, y - .06 + math.sin(a) * .1 * k, h + math.sin(a) * .4 * k), rot=(0, -math.degrees(a), 0), sc=(1, .22, .55), n=5) for a in [i * .571 for i in range(11)]]
    ccyl(.3, 2.0, n=6)
piece('farm', 'ladder')(lambda: rungs('#c08a52', '#e2b57c', .06))

for n, f in P.items(): f(); done(n, ground=False, ao=.42, reach=.6)
save('public/sunny/kit')
