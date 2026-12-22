"""Everything that stands on Sunny Side Down's maps. blender -b -P tools/sunny/blend/kit.py -- [names]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
import lib
clear(); random.seed(4)
CREAM, RED, MUST, SAGE, BLUE, INK, WHITE, PINK, WOOD, DARK, TERRA = '#fff1d6', '#d8432f', '#f2b134', '#7fa66a', '#3f78b5', '#2d2a32', '#fbf7ee', '#f29cb0', '#c98d52', '#7d4d2c', '#cf6f45'
P = {}
def prop(f): P[f.__name__] = f; return f

# ---- the breakfast table -----------------------------------------------------------------------------------------------
def carton(w, d, h, main, band, name, sub, art):
    box(w, d, h, main, bev=.1)
    box(w + .02, d + .02, h * .2, band, at=(0, 0, h * .7), bev=.1)
    for s in (-1, 1):
        a = 0 if s < 0 else 180; r = (90, 0, a)
        text(name, w * .3, WHITE, (0, s * (d / 2 + .02), h * .8), r, wide=w * .86, deep=.06)
        text(sub, w * .1, INK, (0, s * (d / 2 + .02), h * .645), r, wide=w * .7, deep=.03)
        art(s, r)
    cbox(w, d, h)
@prop
def cereal():
    def art(s, r):
        y = s * 1.1
        lathe([(0, 0), (1.1, 0), (1.9, 1.3), (1.75, 1.3), (0, .9)], BLUE, 'gloss', (0, y, .9), sc=(1, .22, 1))
        for i in range(16):
            a = i * 2.4; x = math.cos(a) * (.25 + i * .09); z = 2.25 + abs(math.sin(a * 1.7)) * .9 + (i % 3) * .3
            tube(arc((x, y + s * .16, z), .24, 0, 330, 9), .1, [MUST, RED, SAGE][i % 3], n=6, closed=False)
        tube([(1.3, y + s * .1, 2.2), (2.2, y + s * .15, 4.1)], .12, '#c9ced6', 'metal')
    carton(6, 2.2, 8.6, MUST, RED, 'CLONKS', 'LOUD LITTLE HOOPS', art)
@prop
def cereal_blue():
    def art(s, r):
        y = s * 1.1
        for i in range(9):
            a = i * 40; lathe([(0, 0), (.5, .1), (.45, .3), (0, .4)], CREAM if i % 2 else PINK, at=(math.cos(rad(a)) * 1.5, y, 2.7 + math.sin(rad(a)) * 1.5), rot=(90 if s < 0 else -90, 0, 0), n=10)
        ball(.9, WHITE, at=(0, y, 2.7), sc=(1, .3, 1))
        for x in (-.3, .3): ball(.12, INK, 'gloss', at=(x, y + s * .28, 2.85), n=10)
        tube(arc((0, y + s * .27, 2.65), .3, 200, 340, 8), .05, INK, n=6)
    carton(5.4, 2, 7.6, BLUE, '#24507f', 'MOONPUFFS', 'MOSTLY AIR', art)
@prop
def milk():
    box(3, 3, 5.4, WHITE, bev=.08); box(3.03, 3.03, 1.7, BLUE, at=(0, 0, .5), bev=.08)
    bm = bmesh.new(); v = [bm.verts.new(p) for p in [(-1.5, -1.5, 5.4), (1.5, -1.5, 5.4), (1.5, 1.5, 5.4), (-1.5, 1.5, 5.4), (-1.5, 0, 6.9), (1.5, 0, 6.9)]]
    for f in [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)]: bm.faces.new([v[i] for i in f])
    put(bm, WHITE); box(3, .22, .7, BLUE, at=(0, 0, 6.8), bev=.04)
    cyl(.5, .4, RED, 'gloss', (0, -.85, 6.1), (45, 0, 0))
    for r, p in ((0, (0, -1.53, 3.7)), (180, (0, 1.53, 3.7)), (90, (1.53, 0, 3.7)), (-90, (-1.53, 0, 3.7))): text('MILK', 1.1, BLUE, p, (90, 0, r), wide=2.4)
    for x, y, s in ((-.8, -1.5, .5), (.9, -1.5, .35), (.2, 1.5, .5), (-1.5, .5, .5), (1.5, -.4, .4)): ball(s, INK, at=(x, y, 2.6), sc=(1 if abs(y) == 1.5 else .06, .06 if abs(y) == 1.5 else 1, .8))
    cbox(3, 3, 5.4); chull([(-1.5, -1.5, 5.4), (1.5, -1.5, 5.4), (1.5, 1.5, 5.4), (-1.5, 1.5, 5.4), (-1.5, 0, 7.4), (1.5, 0, 7.4)])
def mugged(c, band, drink):
    lathe([(0, 0), (1.35, 0), (1.5, .15), (1.55, 2.75), (1.5, 2.9), (1.4, 2.9), (1.36, 2.75), (1.34, 2.3)], c, 'gloss')
    lathe([(1.57, .9), (1.6, .95), (1.6, 1.75), (1.57, 1.8)], band, 'gloss'); cyl(1.36, .05, drink, 'gloss', (0, 0, 2.3), bev=0)
    tube(arc((1.45, 0, 1.5), .85, -80, 80, 12), .2, c, 'gloss')
    ccyl(1.55, 2.4); cring(1.56, 2.9, .2); cbox(.8, .4, 1.7, (1.9, 0, .7))
@prop
def mug(): mugged(RED, CREAM, '#4a2a18')
@prop
def mug_blue(): mugged('#5e93c4', WHITE, '#c98f5a')
@prop
def plate():
    lathe([(0, 0), (2, 0), (2.2, .12), (3.7, .42), (3.72, .5), (3.6, .52), (2.3, .24), (0, .2)], WHITE, 'gloss', n=48); lathe([(3.15, .39), (3.5, .5), (3.48, .51), (3.12, .4)], BLUE, 'gloss', n=48)
    ccyl(2.4, .22, n=16); cring(3.7, .42, 1.3, n=16)
@prop
def pancakes():
    P['plate'](); r = [3.0, 2.85, 2.3, 2.1, 1.5]; z = .2
    for i, q in enumerate(r):
        x, y = math.cos(i * 2.2) * .25, math.sin(i * 2.2) * .25
        lathe([(0, 0), (q - .2, 0), (q, .2), (q, .36), (q - .2, .56), (0, .6)], '#d99a4e', at=(x, y, z), n=36); lathe([(0, .59), (q - .28, .565), (q - .22, .55)], '#a8642a', at=(x, y, z + .02), n=36)
        ccyl(q, .56, (x, y, z), n=14); z += .56
    x, y = math.cos(4 * 2.2) * .25, math.sin(4 * 2.2) * .25
    box(.9, .9, .4, '#ffe27a', 'gloss', (x, y, z), (0, 0, 20), .08); cbox(.9, .9, .4, (x, y, z), (0, 0, 20))
    slab([(math.cos(rad(a)) * (1.05 + .22 * math.sin(a * .087 * 3)), math.sin(rad(a)) * (1.05 + .22 * math.cos(a * .087 * 2))) for a in range(0, 360, 15)], .06, '#9a4a12', 'gloss', (x, y, z - .02), bev=.02)
    for a in (30, 140, 250): tube([(x + math.cos(rad(a)) * k, y + math.sin(rad(a)) * k, z + d) for k, d in ((1, 0), (1.35, 0), (1.55, -.2), (1.56, -.7))], [.16, .16, .15, .2], '#9a4a12', 'gloss')
@prop
def toaster():
    box(7, 3.8, 4.6, '#7fc4b8', 'gloss', (0, 0, .3), bev=.6, seg=4); box(7.04, 3.84, .5, '#dfe5ea', 'metal', (0, 0, .8), bev=.12); box(6.6, 3.4, .4, INK, bev=.05)
    for y in (-.75, .75): box(5, .8, .12, INK, at=(0, y, 4.84), bev=.03); box(4.4, .5, .8, '#d99a4e', at=(0, y, 4.6), bev=.12); box(4.1, .52, .3, '#a8642a', at=(0, y, 5.2), bev=.1)
    box(.5, 1.1, .35, INK, at=(3.65, 0, 3.3), bev=.1); cyl(.45, .3, '#dfe5ea', 'metal', (3.45, -1, 1.6), (0, 90, 0)); text('CRISPY', 1, CREAM, (0, -1.93, 3.1), wide=4)
    cbox(7, 3.8, 4.9); [cbox(4.4, .5, .55, (0, y, 4.9)) for y in (-.75, .75)]
@prop
def toast():
    o = [(-1.6, 0), (1.6, 0), (1.65, 2.1), (1.95, 2.6), (1.6, 3.3), (.8, 3.5), (0, 3.4), (-.8, 3.5), (-1.6, 3.3), (-1.95, 2.6), (-1.65, 2.1)]
    slab(o, .55, '#b06a2c', at=(0, .275, 0), rot=(90, 0, 0), bev=.1); slab([(x * .86, .22 + y * .87) for x, y in o], .59, '#f0c27e', at=(0, .295, 0), rot=(90, 0, 0), bev=.03)
    cbox(3.4, .55, 3.4)
@prop
def loafboard():
    box(13, 5.6, .5, WOOD, bev=.15); [box(12.6, .04, .02, DARK, at=(0, y, .49), bev=0) for y in (-1.6, 0, 1.6)]; cyl(.45, .56, DARK, at=(5.6, 0, -.02))
    cbox(13, 5.6, .5)
    for i in range(7):
        x = -4.9 + i * .98; o = [(-1.7, 0), (1.7, 0), (1.75, 1.7), (2.05, 2.2), (1.7, 2.9), (.8, 3.15), (-.8, 3.15), (-1.7, 2.9), (-2.05, 2.2), (-1.75, 1.7)]
        slab(o, .94, '#a8642a', at=(x + .47, 0, .5), rot=(90, 0, 90), bev=.12, top='#c98743')
        if i == 6: slab([(a * .87, .2 + b * .88) for a, b in o], .98, '#f4cf93', at=(x + .47 - .99 + .97, 0, .5), rot=(90, 0, 90), bev=.02)
    cbox(6.9, 3.5, 3.1, (-1.95, 0, .5))
    for k, (x, a) in enumerate(((2.4, 58), (3.4, 40))): pass
    slab([(-1.7, 0), (1.7, 0), (1.75, 1.7), (2.05, 2.2), (1.7, 2.9), (.8, 3.15), (-.8, 3.15), (-1.7, 2.9), (-2.05, 2.2), (-1.75, 1.7)][::1], .5, '#e9b873', at=(4.9, 0, .5), rot=(90 - 0, 0, 90), bev=.1) if False else None
    box(4.6, 3.3, .4, '#f0c27e', at=(3.3, 0, 1.66), rot=(0, 43, 0), bev=.12); box(4.7, 3.5, .3, '#a8642a', at=(3.24, 0, 1.6), rot=(0, 43, 0), bev=.12)
    chull([(1.5, y, 3.6) for y in (-1.7, 1.7)] + [(5.1, y, .5) for y in (-1.7, 1.7)] + [(1.5, y, .5) for y in (-1.7, 1.7)])
@prop
def eggcarton():
    for i in range(5):
        for j in range(2):
            x, y = -3.8 + i * 1.9, -.95 + j * 1.9
            lathe([(0, 0), (.6, 0), (.95, 1.0), (.98, 1.15), (.86, 1.15), (.5, .25), (0, .2)], '#8fa0a8', at=(x, y, 0), n=12)
    for i in range(4): cyl(.38, 1.5, '#8fa0a8', at=(-2.85 + i * 1.9, 0, 0), r2=.2, n=8, bev=.1)
    box(9.7, .22, .5, '#8fa0a8', at=(0, -1.95, .85)); box(9.7, .22, 3.6, '#8fa0a8', at=(0, 1.98, .85), rot=(-8, 0, 0), bev=.1); [box(.22, 3.9, .5, '#8fa0a8', at=(s * 4.78, 0, .85)) for s in (-1, 1)]
    text('ONE DOZEN HEROES', .8, RED, (0, 2.06, 2.9), (82, 0, 0), wide=8)
    cbox(9.7, 4, .45); cbox(9.7, .3, 1.35, (0, -1.95, 0)); cbox(9.7, .3, 4.4, (0, 2.1, 0), (-8, 0, 0)); [cbox(.3, 3.9, 1.35, (s * 4.78, 0, 0)) for s in (-1, 1)]
def jarred(c, lid, name, h=3.2):
    lathe([(0, 0), (1.35, 0), (1.5, .15), (1.5, h - .6), (1.25, h - .2), (1.25, h)], c, 'gloss', top=c); cyl(1.42, .55, lid, at=(0, 0, h - .1), bev=.1)
    for i in range(12): box(.12, .5, .03, WHITE, at=(math.cos(i * .5236) * 1.05, math.sin(i * .5236) * 1.05, h + .44), rot=(0, 0, i * 30), bev=0)
    lathe([(1.52, .55), (1.54, .6), (1.54, 1.95), (1.52, 2)], CREAM); [text(name, .62, INK, (math.sin(rad(a)) * 1.56, -math.cos(rad(a)) * 1.56, 1.28), (90, 0, a), wide=1.7) for a in (0, 180)]
    ccyl(1.5, h + .45)
@prop
def jam(): jarred('#a01832', RED, 'JAM')
@prop
def honey(): jarred('#e08a12', MUST, 'HONEY', 3.8)
@prop
def pickles(): jarred('#7d9b2e', '#3d6b35', 'PICKLES', 4.6)
@prop
def butter():
    box(5.4, 3.4, .3, WHITE, 'gloss', bev=.12); box(4.2, 2.1, 1.5, '#ffe07a', 'gloss', (0, 0, .3), bev=.14); box(1, 2.16, 1.52, '#f4ead2', at=(-1.75, 0, .3), bev=.1); box(.2, 2, 1.3, '#ffe99a', 'gloss', (2.45, 0, .3), rot=(0, 24, 0), bev=.05)
    cbox(5.4, 3.4, .3); cbox(4.2, 2.1, 1.5, (0, 0, .3))
def fruit(c, r, z, leaf=True, lump=.02):
    ball(r, c, 'gloss', (0, 0, r * .95 + z), sc=(1, 1, .95), lump=lump, n=26)
    cyl(.14, .1, '#6b7a35', at=(0, 0, r * 1.88 + z), n=8, bev=.02)
@prop
def orange(): fruit('#f08c1e', 1.6, 0); ccyl(1.05, 1.3, r2=1.6); ccyl(1.6, 1.5, (0, 0, 1.2), r2=.95)
@prop
def apple():
    lathe([(0, .35), (.4, .12), (.9, .1), (1.45, .7), (1.7, 1.6), (1.45, 2.45), (.8, 2.75), (.35, 2.6), (0, 2.35)], '#cf2f2a', 'gloss', top='#e8873a'); tube([(0, 0, 2.3), (.08, 0, 2.8), (.25, 0, 3.2)], [.08, .07, .1], DARK)
    slab([(0, 0), (.45, .3), (1.1, .1), (.5, -.25)], .06, SAGE, at=(.15, 0, 2.95), rot=(0, -20, 0), bev=.02); ccyl(1.2, 1.3, r2=1.68); ccyl(1.68, 1.4, (0, 0, 1.3), r2=1)
@prop
def fruitbowl():
    lathe([(0, 0), (1.7, 0), (1.8, .3), (3, 1), (4, 2.3), (4.05, 2.45), (3.85, 2.45), (2.9, 1.25), (1.6, .6), (0, .5)], SAGE, 'gloss', n=40); lathe([(3.55, 1.72), (3.83, 2.08), (3.86, 2.06), (3.58, 1.7)], CREAM, 'gloss', n=40)
    for i, (x, y, z, c) in enumerate(((1.4, .6, 1.1, '#f08c1e'), (-1.2, 1.2, 1.1, '#cf2f2a'), (-.6, -1.5, 1.1, '#9dbb3c'), (.1, .1, 2.5, '#f08c1e'))): ball(1.4, c, 'gloss', (x, y, z + 1.1), sc=(1, 1, .93), lump=.02, seed=i)
    tube([(-2.6, -1, 2.4), (-1.2, -2.4, 3.3), (.8, -2.7, 3.4), (2.4, -1.7, 2.6)], [.2, .62, .62, .2], '#f7d13c', n=9)
    ccyl(1.8, .9, r2=2.9); ccyl(2.9, 1.5, (0, 0, .9), r2=4.05, n=14); chull([(math.cos(a / 10 * 6.28) * r, math.sin(a / 10 * 6.28) * r, z) for a in range(10) for r, z in ((3.2, 2.4), (2.6, 3.5), (1.1, 4.9))])
def shaker(c, holes, letter):
    lathe([(0, 0), (1, 0), (1.05, .12), (.72, 1.5), (.8, 2.3)], c, 'gloss'); lathe([(.86, 2.25), (.86, 2.6), (.6, 3), (0, 3.15)], '#dfe5ea', 'metal'); [ball(.07, INK, at=(math.cos(i * 1.26) * .33, math.sin(i * 1.26) * .33, 3.09), n=6) for i in range(holes)]; text(letter, .8, INK if c == WHITE else WHITE, (0, -.84, 1.1), (97, 0, 0)); ccyl(1.03, 2.3, r2=.8); ccyl(.85, .8, (0, 0, 2.3), r2=.5)
@prop
def salt(): shaker(WHITE, 5, 'S')
@prop
def pepper(): shaker('#3a3540', 3, 'P')
@prop
def syrup():
    lathe([(0, 0), (1.3, 0), (1.45, .2), (1.45, 2.6), (1.2, 3.4), (.6, 4.3), (.55, 5)], '#8a3d0e', 'gloss'); cyl(.72, .8, RED, at=(0, 0, 4.9)); lathe([(1.47, .7), (1.49, .75), (1.49, 2.4), (1.47, 2.45)], CREAM); text('MAPLE', .66, RED, (0, -1.51, 1.75), wide=1.8); text('SLOW & GOLD', .3, INK, (0, -1.51, 1.15), wide=1.7); tube(arc((1, 0, 4), .7, -60, 110, 8), .16, '#8a3d0e', 'gloss'); ccyl(1.46, 3); ccyl(1.4, 1.6, (0, 0, 3), r2=.65); ccyl(.72, 1.2, (0, 0, 4.5))
@prop
def cakestand():
    lathe([(0, 0), (1.9, 0), (1.9, .15), (.7, .5), (.45, 1.4), (.6, 2.6), (1.2, 2.9), (4.6, 3), (4.7, 3.1), (4.7, 3.3), (0, 3.3)], PINK, 'gloss', n=48)
    for i in range(24): ball(.2, WHITE, 'gloss', (math.cos(i * .2618) * 4.66, math.sin(i * .2618) * 4.66, 3.1), n=8)
    for a, lay in ((20, 1), (110, 1), (200, 1)):
        poly = [(0, 0)] + [(2.9 * math.cos(rad(a + t)), 2.9 * math.sin(rad(a + t))) for t in range(0, 61, 10)]
        for z, h, c in ((3.3, .7, '#7a4526'), (4, .22, CREAM), (4.22, .7, '#7a4526'), (4.92, .3, '#f7b6c4')): slab(poly, h, c, 'gloss' if h < .4 else 'matte', (0, 0, z), bev=.05)
        ball(.32, RED, 'gloss', (2.2 * math.cos(rad(a + 30)), 2.2 * math.sin(rad(a + 30)), 5.45), n=12)
        chull([(x, y, z) for x, y in poly for z in (3.3, 5.22)])
    ccyl(1.9, .4, r2=.7); ccyl(.62, 2.6, (0, 0, .3), n=8); ccyl(4.7, .35, (0, 0, 2.95), n=18)
@prop
def ramp_menu():
    """a folded menu card: a way up"""
    for s in (0,): box(3.4, 7.6, .16, CREAM, at=(0, 0, 1.5), rot=(24.5, 0, 0), bev=.04)
    box(3, .5, .04, RED, at=(0, 2.45, 2.75), rot=(24.5, 0, 0), bev=0); text('MENU', .9, INK, (0, 1.4, 2.32), (24.5, 0, 0), wide=2.4); [box(2.4, .1, .03, '#8b8478', at=(0, y, 1.5 + y * .4557 + .19), rot=(24.5, 0, 0), bev=0) for y in (.4, 0, -.4, -.8, -1.2, -1.6, -2, -2.4)]
    box(3.4, .16, 3.2, '#efdcb8', at=(0, 3.5, 0), rot=(4, 0, 0), bev=.04)
    chull([(x, -3.5, 0) for x in (-1.7, 1.7)] + [(x, 3.5, 3.24) for x in (-1.7, 1.7)] + [(x, 3.5, 0) for x in (-1.7, 1.7)])
@prop
def baguette():
    tube([(-6 + i * .6, 0, .95) for i in range(21)], [.35, .75, .95] + [1.02] * 15 + [.95, .75, .35], '#c98140', n=14, top='#e0a45e'); [box(.25, 1.5, .12, '#f3cf96', at=(-4.6 + i * 1.3, 0, 1.88), rot=(0, 0, 35), bev=.05) for i in range(8)]
    cbox(11.6, 1.7, 1.94)
@prop
def cutlery():
    M_ = '#d6dce2'
    tube([(0, -4.6, .2), (0, -1, .2), (0, .4, .3)], [.36, .2, .22], M_, 'metal', flat=.5); slab([(-.65, .3), (.65, .3), (.75, 1.6), (.7, 1.9), (-.7, 1.9), (-.75, 1.6)], .16, M_, 'metal', (0, 0, .2)); [box(.24, 2, .15, M_, 'metal', (x, 2.8, .2), bev=.05) for x in (-.6, -.2, .2, .6)]
    tube([(2, -4.6, .2), (2, -.4, .2)], [.38, .26], M_, 'metal', flat=.5); slab([(1.7, -.4), (2.3, -.4), (2.55, 1), (2.4, 3.6), (1.9, 4.2), (1.7, 3)], .12, M_, 'metal', (0, 0, .14), bev=.05)
@prop
def sugar():
    for x, y, z, r in ((0, 0, 0, 4), (1.35, .1, 0, -8), (.6, .1, 1.2, 14), (.3, 1.4, 0, 30)): box(1.2, 1.2, 1.2, '#fffdf8', at=(x, y, z), rot=(0, 0, r), bev=.1); cbox(1.2, 1.2, 1.2, (x, y, z), (0, 0, r))
@prop
def vase():
    lathe([(0, 0), (.9, 0), (1.3, .8), (1.35, 1.8), (.8, 3), (.75, 3.5), (.95, 3.8), (.8, 3.75), (.6, 3.3)], '#f4efe6', 'gloss'); lathe([(1.33, 1), (1.37, 1.1), (1.37, 1.5), (1.33, 1.6)], BLUE, 'gloss')
    for i, (x, y, z, c) in enumerate(((.8, .3, 8.2, RED), (-.9, .5, 7.6, MUST), (.1, -.9, 7, PINK), (-.2, .9, 8.9, CREAM))):
        tube([(0, 0, 3), (x * .4, y * .4, z * .6), (x, y, z)], .08, '#5e8a49', n=6); [ball(.5, c, at=(x + math.cos(k * 1.047) * .55, y + math.sin(k * 1.047) * .55, z), sc=(1, 1, .4), n=9) for k in range(6)]; ball(.36, '#8a4a16', at=(x, y, z + .1), sc=(1, 1, .7), n=9)
        ball(.6, '#6f9c55', at=(x * .5 + .4, y * .5, z * .62), rot=(0, 40, i * 80), sc=(1, .5, .12), n=9)
    ccyl(1.36, 3.8, n=10)
@prop
def cbowl():
    lathe([(0, 0), (1.5, 0), (1.6, .25), (2.9, 1.1), (3.6, 2.4), (3.62, 2.5), (3.42, 2.5), (2.7, 1.25)], BLUE, 'gloss', n=40); cyl(3, .06, '#fffaf0', 'gloss', (0, 0, 1.3), bev=0, n=40)
    for i in range(22): a = i * 2.4; r = .5 + i * .1; tube(arc((math.cos(a) * r, math.sin(a) * r, 1.42), .27, 0, 330, 8, 'xy'), .12, [MUST, RED, SAGE][i % 3], n=6)
    ccyl(1.6, .4, r2=2.2); ccyl(2.2, .98, (0, 0, .36), r2=2.9); cring(3, 1.7, .3, (0, 0, .85), r2=3.65, n=14)
@prop
def napkins():
    box(5, 2.4, .3, WOOD); [box(4.6, .3, 3.4, WOOD, at=(0, s * 1.05, .2), bev=.1) for s in (-1, 1)]; [box(4.2, .16, 3.7, [CREAM, '#f3dfd0'][i % 2], at=(0, -.7 + i * .2, .3), bev=.03) for i in range(8)]; [slab([(math.cos(rad(a)) * .8, math.sin(rad(a)) * .8) for a in range(0, 360, 20)], .08, RED, at=(0, s * 1.2 + (.04 if s < 0 else .04), 2), rot=(90, 0, 0), bev=.02) for s in (-1, 1)]; cbox(5, 2.4, 3.9)

# ---- the train table ----------------------------------------------------------------------------------------------------
def block(c, ch, w=2.4):
    box(w, w, w, '#ecc48d', bev=.16)
    for r, p, i in ((0, (0, -w / 2, w / 2), 0), (180, (0, w / 2, w / 2), 0), (90, (w / 2, 0, w / 2), 1), (-90, (-w / 2, 0, w / 2), 1)):
        m = M(p, (90, 0, r)); q = m @ Vector((0, 0, -.02)); box(w * .74, w * .74, .06, c, at=tuple(m @ Vector((0, 0, -.02))), rot=(90, 0, r), bev=.02); text(ch[i], w * .62, CREAM, tuple(m @ Vector((0, 0, .06))), (90, 0, r), wide=w * .6)
    box(w * .74, w * .74, .06, c, at=(0, 0, w - .02), bev=.02); text(ch[0], w * .62, CREAM, (0, 0, w + .05), (0, 0, 0), wide=w * .6); cbox(w, w, w)
@prop
def block_a(): block(RED, 'YO')
@prop
def block_b(): block(BLUE, 'KE')
@prop
def block_c(): block(SAGE, 'GS')
@prop
def block_d(): block(MUST, '37')
@prop
def plank(): box(7.2, 2.4, 1.2, BLUE, bev=.14); cbox(7.2, 2.4, 1.2)
@prop
def plank_red(): box(7.2, 2.4, 1.2, RED, bev=.14); cbox(7.2, 2.4, 1.2)
@prop
def pillar(): cyl(1.1, 4.8, SAGE, bev=.14); ccyl(1.1, 4.8)
@prop
def archway():
    o = [(-3.6, 0), (-2.1, 0)] + [(math.cos(rad(a)) * 2.1, 2 + math.sin(rad(a)) * 2.1) for a in range(180, -1, -15)] + [(2.1, 0), (3.6, 0), (3.6, 4.8), (-3.6, 4.8)]
    slab(o, 2.4, MUST, at=(0, 1.2, 0), rot=(90, 0, 0), bev=.12); [cbox(1.5, 2.4, 4.8, (s * 2.85, 0, 0)) for s in (-1, 1)]; cbox(4.2, 2.4, .75, (0, 0, 4.05)); [cbox(.8, 2.4, 1, (s * 1.75, 0, 3.2)) for s in (-1, 1)]
@prop
def roof(): slab([(-2.4, 0), (2.4, 0), (0, 2.2)], 2.4, RED, at=(0, 1.2, 0), rot=(90, 0, 0), bev=.12); chull([(x, y, z) for x, z in ((-2.4, 0), (2.4, 0), (0, 2.2)) for y in (-1.2, 1.2)])
@prop
def wedge(): slab([(-3.6, 0), (3.6, 0), (3.6, 2.4), (3.3, 2.4)], 3, SAGE, at=(0, 1.5, 0), rot=(90, 0, 0), bev=.06); chull([(x, y, z) for x, z in ((-3.6, 0), (3.6, 0), (3.6, 2.4), (3.4, 2.4)) for y in (-1.5, 1.5)])
def book(c, t, a, w=6.4, d=4.6, h=1.2):
    box(w, d, .14, c, bev=.05); box(w, d, .14, c, at=(0, 0, h - .14), bev=.05); box(.2, d, h, c, at=(-w / 2 + .05, 0, 0), bev=.08); box(w - .5, d - .3, h - .26, '#f3e6c8', at=(.05, 0, .13), bev=.02)
    text(t, .7, CREAM, (-w / 2 - .06, 0, h / 2), (90, 0, -90), wide=d * .85); text(t, 1.1, CREAM, (0, .5, h + .02), (0, 0, 0), wide=w * .8); text(a, .5, MUST, (0, -1.1, h + .02), (0, 0, 0), wide=w * .6); cbox(w, d, h)
@prop
def book_red(): book('#b23a2e', 'THE LONG HOP', 'P. L. OVER')
@prop
def book_blue(): book('#2f5d8c', 'KNOTS & NESTS', 'E. GRET')
@prop
def book_green(): book('#4b7a4f', 'A FIELD GUIDE TO SPOONS', 'VOL. 9')
@prop
def bookramp():
    box(8.4, 4.6, .9, '#7a4b8c', at=(0, 0, 1.18), rot=(0, -24, 0), bev=.08); box(8.1, 4.3, .6, '#f3e6c8', at=(.1, 0, 1.33), rot=(0, -24, 0), bev=.02); text('MAPS OF NOWHERE', 1.1, CREAM, (-.42, 0, 2.03), (0, -24, 0), wide=6.6)
    chull([(-4.05, y, 0) for y in (-2.3, 2.3)] + [(3.45, y, 3.72) for y in (-2.3, 2.3)] + [(3.85, y, 2.9) for y in (-2.3, 2.3)] + [(3.7, y, 0) for y in (-2.3, 2.3)])
def wheel(x, y, r, c=RED): cyl(r, .3, INK, at=(x, y + .15, r), rot=(90, 0, 0), bev=.08, n=20); cyl(r * .72, .36, c, at=(x, y + .18, r), rot=(90, 0, 0), bev=.05, n=16)
@prop
def engine():
    box(6.6, 2.4, .5, INK, at=(0, 0, .9)); cyl(1.05, 4, '#2f7d5b', 'gloss', (-3.2, 0, 2.3), (0, 90, 0), bev=.2); [cyl(1.1, .25, MUST, 'metal', (x, 0, 2.3), (0, 90, 0), bev=.05) for x in (-3.1, -1.4)]; cyl(.9, .2, MUST, 'metal', (-3.35, 0, 2.3), (0, 90, 0)); lathe([(0, 0), (.4, 0), (.36, 1), (.62, 1.5), (.5, 1.6), (.35, 1.5)], INK, 'metal', (-2.4, 0, 3.2)); ball(.45, MUST, 'metal', (-1, 0, 3.3))
    box(2.4, 2.4, 2.6, RED, 'gloss', (2, 0, 1.4), bev=.12); box(2.9, 2.9, .3, '#2f7d5b', at=(2, 0, 4), bev=.12); [box(1.2, 2.46, .9, '#cfe6ee', 'gloss', (2, 0, 2.6), bev=.05)]; [wheel(x, s * 1.3, .8) for x in (-2.4, -.6, 1.6) for s in (-1, 1)]; box(.5, 2.6, .4, RED, at=(-3.5, 0, .5), bev=.08); text('9', 1, CREAM, (2, -1.24, 1.95)); text('9', 1, CREAM, (2, 1.24, 1.95), (90, 0, 180))
    cbox(6.6, 2.7, 1.4); cbox(4.2, 2, 1.9, (-1.3, 0, 1.4)); cbox(2.9, 2.8, 2.9, (2, 0, 1.4))
def wagon(c, load):
    box(5.6, 2.4, .5, INK, at=(0, 0, .9)); [box(5.4, .25, 1.2, c, at=(0, s * 1.1, 1.4), bev=.06) for s in (-1, 1)]; [box(.25, 2.4, 1.2, c, at=(s * 2.65, 0, 1.4), bev=.06) for s in (-1, 1)]; [wheel(x, s * 1.3, .7, MUST) for x in (-1.7, 1.7) for s in (-1, 1)]
    cbox(5.6, 2.6, 1.5); [cbox(5.4, .3, 2.6, (0, s * 1.15, 0)) for s in (-1, 1)]; [cbox(.3, 2.4, 2.6, (s * 2.65, 0, 0)) for s in (-1, 1)]; load()
@prop
def wagon_open(): wagon(BLUE, lambda: None)
@prop
def wagon_logs():
    def l():
        for y, z in ((-.6, 1.9), (.6, 1.9), (0, 2.85)): cyl(.55, 4.8, DARK, at=(-2.4, y, z), rot=(0, 90, 0), bev=.04, n=14); cyl(.46, 4.84, '#e6bd84', at=(-2.42, y, z), rot=(0, 90, 0), bev=.02, n=14)
        cbox(4.8, 1.9, 2.9, (0, 0, 0)); cbox(4.8, .9, .5, (0, 0, 2.9))
    wagon(MUST, l)
@prop
def track():
    """an oval of railway, 34 by 22"""
    A, B, R = 11, 5, 6; pts = []
    for cx, cy, a0 in ((A, B, 0), (-A, B, 90), (-A, -B, 180), (A, -B, 270)): pts += [(cx + R * math.cos(rad(a0 + t)), cy + R * math.sin(rad(a0 + t))) for t in range(0, 91, 9)]
    L = [Vector((*p, 0)) for p in pts]; n = len(L)
    for off in (-.85, .85):
        q = []
        for i, p in enumerate(L): t = (L[(i + 1) % n] - L[i - 1]).normalized(); q.append((p.x + t.y * off, p.y - t.x * off, .3))
        tube(q, .13, '#b9bfc6', 'metal', n=6, closed=True)
    for i in range(n):
        a, b = L[i], L[(i + 1) % n]; k = max(1, round((b - a).length / 1.25)); an = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
        for j in range(k): p = a.lerp(b, j / k); box(.5, 2.6, .18, DARK, at=(p.x, p.y, .02), rot=(0, 0, an), bev=.04, seg=1)
@prop
def hill():
    """papier-mache, with a tunnel through it along x"""
    def H(x, y): d = math.sqrt((x / 7.4) ** 2 + (y / 6.4) ** 2); return max(0, min(5.2, (1 - d) * 11)) * (1 + .1 * noise.noise(Vector((x * .5, y * .5, 2))))
    bm = bmesh.new(); N_ = 36; g = {}
    for i in range(N_ + 1):
        for j in range(N_ + 1): x, y = -7.6 + 15.2 * i / N_, -6.6 + 13.2 * j / N_; g[i, j] = bm.verts.new((x, y, H(x, y) - .05))
    for i in range(N_):
        for j in range(N_):
            q = [g[i, j], g[i + 1, j], g[i + 1, j + 1], g[i, j + 1]]
            if max(v.co.z for v in q) > 0 and not (abs((q[0].co.y + q[2].co.y) / 2) < 1.9 and max(v.co.z for v in q) < 4.0): bm.faces.new(q)
    put(bm, '#5f9150', top='#9cc06a')
    for s in (-1, 1): tube([(s * 5.05, -2.1, 0)] + arc((s * 5.05, 0, 1.9), 2.1, 180, 0, 12, 'yz') + [(s * 5.05, 2.1, 0)], .42, '#a9a39a', n=8)
    bm = bmesh.new(); r = [[bm.verts.new((x, *p[1:])) for p in [(0, -2, 0)] + arc((0, 0, 1.9), 2, 180, 0, 12, 'yz') + [(0, 2, 0)]] for x in (-5.1, 5.1)]
    for i in range(len(r[0]) - 1): bm.faces.new([r[0][i], r[0][i + 1], r[1][i + 1], r[1][i]])
    put(bm, '#5a544d')
    for s in (-1, 1): chull([(x, s * y, z) for x, y, z in ((-5.2, 2, 0), (5.2, 2, 0), (-4, 6, 0), (4, 6, 0), (-7, 2.6, 0), (7, 2.6, 0), (-3.4, 2, 5), (3.4, 2, 5), (-2, 3.4, 5), (2, 3.4, 5))])
    chull([(x, y, z) for x, z in ((-5.2, 3.8), (5.2, 3.8), (-3.4, 5.2), (3.4, 5.2)) for y in (-2.1, 2.1)])
@prop
def station():
    box(9, 5, .7, '#b9b0a2', bev=.1); box(6.4, 3.4, 3.2, '#e9cf9c', at=(0, .5, .7)); slab([(-4, 0), (4, 0), (2.8, 1.9), (-2.8, 1.9)], 4.8, '#9a3f33', at=(0, 2.9, 3.9), rot=(90, 0, 0), bev=.1); [box(1, .1, 1.3, '#cfe6ee', 'gloss', (x, -1.22, 1.6), bev=.03) for x in (-2.2, 2.2)]; [box(1.25, .08, 1.55, WHITE, at=(x, -1.19, 1.48), bev=.03) for x in (-2.2, 2.2)]; box(1.3, .12, 2.2, '#3f6f5c', at=(0, -1.22, .7), bev=.04); box(4.2, .16, .9, INK, at=(0, -2, 3.95), bev=.05); text('YOLKTON', .7, CREAM, (0, -2.1, 4.4), wide=3.6)
    cbox(9, 5, .7); cbox(6.4, 3.4, 3.2, (0, .5, .7)); chull([(x, y, z) for x, z in ((-4, 3.9), (4, 3.9), (2.8, 5.8), (-2.8, 5.8)) for y in (-1.9, 2.9)])
@prop
def toytree():
    cyl(.35, 1, DARK, n=10); [lathe([(0, 0), (r, 0), (r * .2, 1.7), (0, 1.75)], c, at=(0, 0, z), n=14) for r, z, c in ((1.6, .8, '#3f7a4c'), (1.3, 1.9, '#4c8a56'), (.95, 3, '#5f9d63'))]; ccyl(.5, 4, n=6)
@prop
def drum():
    cyl(3, 2.2, RED, bev=.05, n=36); [cyl(3.12, .3, MUST, 'metal', (0, 0, z), n=36) for z in (0, 1.9)]; cyl(2.95, .1, '#fff6e2', at=(0, 0, 2.2), bev=.03, n=36); [tube([(3.05 * math.cos(a), 3.05 * math.sin(a), .3), (3.05 * math.cos(a + .26), 3.05 * math.sin(a + .26), 1.95), (3.05 * math.cos(a + .52), 3.05 * math.sin(a + .52), .3)], .06, CREAM, n=5) for a in [i * .5236 for i in range(12)]]; ccyl(3.05, 2.25, n=18)
@prop
def crayon():
    cyl(.55, 7, BLUE, at=(-4, 0, .55), rot=(0, 90, 0), n=14); cyl(.57, 5.4, '#24507f', at=(-3.2, 0, .55), rot=(0, 90, 0), n=14, bev=.02); lathe([(0, 0), (.42, 0), (.18, 1.1), (0, 1.15)], BLUE, at=(3, 0, .55), rot=(0, 90, 0), n=14); cbox(7.6, .95, 1.05)
@prop
def ruler():
    box(15, 1.9, .24, '#e8c063', bev=.04); [box(.05, .9 if i % 5 == 0 else .5, .02, INK, at=(-7.2 + i * .48, .5 if i % 5 == 0 else .7, .23), bev=0) for i in range(31)]; [text(str(i + 1), .5, INK, (-4.8 + i * 2.4, -.35, .25), (0, 0, 0), deep=.01) for i in range(5)]; cbox(15, 1.9, .24)
@prop
def rulerramp():
    """the ruler, leant against something five high"""
    a = 20.6; t = math.tan(rad(a)); L = 14.6
    box(L, 2.4, .24, '#e8c063', at=(0, 0, 2.55), rot=(0, -a, 0), bev=.04); [box(.06, 1.1 if i % 5 == 0 else .6, .02, INK, at=((-6.9 + i * .47) * math.cos(rad(a)), .6 if i % 5 == 0 else .85, 2.55 + (-6.9 + i * .47) * math.sin(rad(a)) + .25), rot=(0, -a, 0), bev=0) for i in range(30)]; [text(str(i + 1), .7, INK, ((-5 + i * 2.35) * math.cos(rad(a)), -.45, 2.55 + (-5 + i * 2.35) * math.sin(rad(a)) + .27), (0, -a, 0), deep=.01) for i in range(5)]
    chull([(s * 6.9, y, 2.72 + s * 6.9 * t + d) for s in (-1, 1) for y in (-1.2, 1.2) for d in (0, -.24)])
@prop
def robot():
    B_ = '#8fb7c4'; [box(1.1, 1.6, 1.8, '#c9ced6', 'metal', (x, 0, 0), bev=.15) for x in (-.9, .9)]; box(3.6, 2.4, 3, B_, 'gloss', (0, 0, 1.8), bev=.25); box(2.2, .2, 1.2, CREAM, at=(0, -1.2, 2.8), bev=.05); [cyl(.2, .2, c, 'gloss', (x, -1.3, 2.2), (90, 0, 0)) for x, c in ((-.7, RED), (0, MUST), (.7, SAGE))]; tube([(-.6, -1.33, 3.2), (.2, -1.33, 3.7)], .06, RED)
    box(2.6, 2, 1.8, B_, 'gloss', (0, 0, 5), bev=.25); [cyl(.35, .2, MUST, 'glow', (x, -1, 6), (90, 0, 0)) for x in (-.6, .6)]; box(1.2, .1, .2, INK, at=(0, -1.02, 5.35), bev=.02); [tube([(s * 1.9, 0, 4.2), (s * 2.5, 0, 3.6), (s * 2.6, -.5, 2.4)], .3, '#c9ced6', 'metal') for s in (-1, 1)]; tube([(0, 0, 6.7), (0, 0, 7.5)], .08, INK); ball(.25, RED, 'gloss', (0, 0, 7.6), n=12); cbox(3.6, 2.4, 4.8); cbox(2.6, 2, 2, (0, 0, 4.8)); [cbox(.7, 1, 2, (s * 2.4, 0, 2.2)) for s in (-1, 1)]
@prop
def teddy():
    F, G_ = '#b07a45', '#d9ab74'; ball(2.7, F, at=(0, 0, 2.6), sc=(1, .88, 1.02), lump=.05, n=26); ball(1.9, G_, at=(0, -1.15, 2.4), sc=(1, .75, 1), n=18); ball(2, F, at=(0, -.1, 6.4), sc=(1.05, .95, .95), lump=.04, n=24); ball(.95, G_, at=(0, -1.7, 6), sc=(1, .7, .8), n=14); ball(.3, INK, 'gloss', (0, -2.35, 6.3), n=10); [ball(.24, INK, 'gloss', (s * .75, -1.8, 6.9), n=10) for s in (-1, 1)]; [ball(.8, F, at=(s * 1.6, 0, 7.9), sc=(1, .6, 1), n=14) for s in (-1, 1)]; [ball(.5, G_, at=(s * 1.6, -.35, 7.9), sc=(1, .5, 1), n=12) for s in (-1, 1)]
    [ball(1.1, F, at=(s * 2.1, -2.3, 1), sc=(.9, 1.5, .9), n=16) for s in (-1, 1)]; [ball(.8, G_, at=(s * 2.1, -3.8, 1.1), sc=(.9, .3, .95), n=12) for s in (-1, 1)]; [ball(.85, F, at=(s * 2.7, -.9, 3.4), rot=(0, s * -30, 0), sc=(.8, .9, 1.7), n=14) for s in (-1, 1)]; [slab([(0, 0), (s * 1.2, .6), (s * 1.2, -.6)], .3, RED, at=(0, -1.9, 4.75), rot=(90, 0, 0)) for s in (-1, 1)]; ball(.32, RED, at=(0, -2, 4.75), n=10)
    ccyl(2.6, 4.6); ccyl(1.9, 3.7, (0, 0, 4.6)); [cbox(1.8, 3.2, 1.9, (s * 2.1, -2.5, 0)) for s in (-1, 1)]
@prop
def shoebox():
    C_ = '#c9774a'
    for w, d, x, y in ((10, .2, 0, 2.9), (.2, 6, -4.9, 0), (.2, 6, 4.9, 0)): box(w, d, 4, C_, at=(x, y, 0), bev=.04); cbox(max(w, .3), max(d, .3), 4, (x, y, 0))
    for x in (-3.4, 3.4): box(3.2, .2, 4, C_, at=(x, -2.9, 0), bev=.04); cbox(3.2, .3, 4, (x, -2.9, 0))
    box(10, .2, .9, C_, at=(0, -2.9, 3.1), bev=.04); cbox(10, .3, .9, (0, -2.9, 3.1)); box(10.4, 6.4, .2, '#f0e0c4', at=(0, 0, 4), bev=.04); box(10.4, 6.4, .7, '#f0e0c4', at=(0, 0, 3.45), bev=.04) if False else None; [box(10.4, .14, .8, '#f0e0c4', at=(0, s * 3.15, 3.4), bev=.03) for s in (-1, 1)]; [box(.14, 6.4, .8, '#f0e0c4', at=(s * 5.15, 0, 3.4), bev=.03) for s in (-1, 1)]; text('SIZE 9 BOOTS', .8, INK, (0, 3.02, 1.8), (90, 0, 180), wide=7); cbox(10.4, 6.4, .25, (0, 0, 4))
@prop
def dice():
    box(2, 2, 2, WHITE, 'gloss', bev=.28, seg=3); D_ = lambda p: ball(.2, INK, at=p, sc=.9, n=10)
    [D_((x, y, 1.96)) for x in (-.5, .5) for y in (-.55, 0, .55)]; D_((0, -.96, 1)); [D_((.96, a, 1 + a)) for a in (-.5, 0, .5)]; [D_((-.96, a, 1 + b)) for a in (-.5, .5) for b in (-.5, .5)]; cbox(2, 2, 2)
@prop
def suitcase():
    box(12, 3.6, 7.6, '#8a5a34', bev=.35, seg=3); [box(.7, 3.7, 7.7, '#d8a552', at=(x, 0, -.02), bev=.3) for x in (-3.6, 3.6)]; tube([(-1.4, 0, 7.5), (-1.2, 0, 8.3), (1.2, 0, 8.3), (1.4, 0, 7.5)], .22, DARK); [cyl(1.1, .1, c, at=(x, -1.78, z), rot=(90, 0, 0), n=20, bev=.02) for x, z, c in ((-1.4, 4.6, SAGE), (1.2, 3, RED), (5, 5.4, BLUE))]; cbox(12, 3.6, 7.6)

# ---- the potting bench --------------------------------------------------------------------------------------------------
def pot(r, h, c=TERRA, plant=None):
    lathe([(0, 0), (r * .68, 0), (r * .72, .1), (r * .95, h - .9), (r * 1.08, h - .9), (r * 1.1, h - .8), (r * 1.1, h), (r * .95, h), (r * .92, h - .4)], c, top='#e08a5c'); cyl(r * .94, .1, '#4b3424', at=(0, 0, h - .45), bev=0); ccyl(r * .72, h - .9, r2=r * .95); ccyl(r * 1.1, .9, (0, 0, h - .9)); plant and plant(h - .4)
@prop
def pot_plain(): pot(2, 3.4)
@prop
def pot_small(): pot(1.3, 2.2, '#d98a62')
@prop
def pot_cactus():
    def g(z):
        lathe([(0, 0), (.9, .1), (1.15, 1), (1.1, 2.6), (.7, 3.5), (0, 3.8)], '#4f8a5a', at=(0, 0, z), n=14); [tube([(s * .9, 0, z + a), (s * 1.9, 0, z + a + .1), (s * 2, 0, z + a + 1.3)], [.45, .5, .4], '#4f8a5a', n=10) for s, a in ((-1, 1.1), (1, 1.7))]; ball(.45, PINK, at=(0, 0, z + 3.9), sc=(1, 1, .7), n=10)
        for i in range(40): a = i * 2.4; q = .3 + (i / 40) * 3; ball(.06, CREAM, at=(math.cos(a) * 1.15, math.sin(a) * 1.15, z + q), n=5)
        ccyl(1.1, 3.6, (0, 0, z), n=8); [cbox(.9, .9, 1.9, (s * 1.8, 0, z + 1)) for s in (-1, 1)]
    pot(2, 3, '#4f7fa8', g)
@prop
def pot_leafy():
    def g(z):
        for i in range(15): a = i * 2.4; t = .5 + (i % 5) * .3; tube([(0, 0, z), (math.cos(a) * t, math.sin(a) * t, z + 1.6 + (i % 3) * .5)], .07, '#5e8a49', n=5); ball(1, ['#6fa355', '#86b964', '#578c49'][i % 3], at=(math.cos(a) * (t + .8), math.sin(a) * (t + .8), z + 1.7 + (i % 3) * .55), rot=(0, 25 + i % 3 * 10, math.degrees(a)), sc=(1.1, .6, .1), n=10)
    pot(1.9, 2.9, TERRA, g)
@prop
def pot_tunnel():
    r = 2.7; L = 5.2; prof = [(r * .7, 0), (r * .72, .05), (r * .95, L - 1), (r * 1.08, L - 1), (r * 1.1, L - .9), (r * 1.1, L), (r * .92, L), (r * .8, L - 1.2), (r * .58, .3), (r * .58, 0), (r * .7, 0)]
    lathe(prof, TERRA, at=(-L / 2, 0, r * .92), rot=(0, 90, 0), n=32); bm = None
    n = 14
    for i in range(n):
        a = 2 * math.pi * i / n; w = 2 * r * math.tan(math.pi / n); m = M((-L / 2, 0, r * .92), (0, 90, 0))
        pts = [m @ Vector((math.cos(a) * q - math.sin(a) * s * w * q / r / 2, math.sin(a) * q + math.cos(a) * s * w * q / r / 2, z)) for q, z in ((r * .58, 0), (r * .72, 0), (r * .9, L), (r * 1.06, L)) for s in (-1, 1)]; chull([tuple(p) for p in pts])
@prop
def seedtray():
    box(9, 5.4, 1.1, '#3b4a44', bev=.12); box(8.5, 4.9, .1, '#4b3424', at=(0, 0, 1.02), bev=.02)
    for i in range(6):
        for j in range(3): x, y = -3.6 + i * 1.44, -1.6 + j * 1.6; tube([(x, y, 1), (x, y, 1.9)], .07, '#86b964', n=5); [ball(.34, '#86b964', at=(x + s * .26, y, 1.95), rot=(0, s * -25, 0), sc=(1, .6, .2), n=8) for s in (-1, 1)]
    cbox(9, 5.4, 1.12)
@prop
def wateringcan():
    G_ = '#5d9aa8'; lathe([(0, 0), (2.6, 0), (2.7, .2), (2.3, 4.4), (2.35, 4.6), (2.2, 4.6), (2.1, 4.2), (0, 4.2)], G_, 'gloss', n=32); tube([(2.2, 0, 1), (3.8, 0, 2.4), (5, 0, 4.9)], [.5, .38, .32], G_, 'gloss', n=12); lathe([(0, 0), (.35, 0), (1, .9), (0, 1)], MUST, 'metal', (4.9, 0, 4.8), (0, 30, 0), n=20); tube([(-2.3, 0, 4), (-3.8, 0, 4.4), (-4.1, 0, 2.4), (-2.6, 0, 1.2)], .24, MUST, 'metal'); tube([(-1.8, 0, 4.4), (-1, 0, 6), (1, 0, 6), (1.8, 0, 4.4)], .24, G_, 'gloss')
    ccyl(2.65, 4.5, r2=2.3); chull([(2, y, z) for y in (-.4, .4) for z in (.4, 1.6)] + [(5.2, y, z) for y in (-.5, .5) for z in (4.6, 5.6)]); cbox(.5, .5, 2.6, (-4, 0, 2)); cbox(1.8, .5, .5, (-3, 0, 4)); cbox(2.6, .5, .5, (0, 0, 5.8))
@prop
def crate():
    W_ = '#d0a26a'; [box(6.6, .24, 1.1, W_, at=(0, s * 2.6, z), bev=.05) for s in (-1, 1) for z in (.2, 1.6, 3)]; [box(.24, 5.4, 1.1, W_, at=(s * 3.2, 0, z), bev=.05) for s in (-1, 1) for z in (.2, 1.6, 3)]; [box(.5, .5, 4.2, DARK, at=(a * 2.9, b * 2.3, 0), bev=.05) for a in (-1, 1) for b in (-1, 1)]; [box(6.4, 1.2, .2, W_, at=(0, -1.9 + i * 1.27, 3.95), bev=.04) for i in range(4)]; text('SPROUTS', .8, DARK, (0, -2.74, 2.15), wide=4.6); text('SPROUTS', .8, DARK, (0, 2.74, 2.15), (90, 0, 180), wide=4.6); cbox(6.7, 5.5, 4.15)
@prop
def soilbag():
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=7, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co; s = 1 - (abs(x) * 2) ** 6 * .45; z = (z + .5) * s * (1 - (abs(y) * 2) ** 4 * .4); v.co = Vector((x * 9.6 + .2 * noise.noise(v.co * 5), y * 5.6 * (1 - (abs(x) * 2) ** 8 * .1), z * 3 + .25 * noise.noise(v.co * 4)))
    bmesh.ops.translate(bm, vec=(0, 0, .1), verts=bm.verts); put(bm, '#6a8f4e', 'gloss', angle=60); slab([(-2.6, -1.5), (2.6, -1.5), (2.6, 1.5), (-2.6, 1.5)], .1, CREAM, at=(0, 0, 3.02), bev=.03); text('GOOD DIRT', 1.1, '#5a3a20', (0, .25, 3.14), (0, 0, 0), wide=4.6); text('NOT FOR EGGS', .45, RED, (0, -.8, 3.14), (0, 0, 0), wide=4)
    chull([(x * 4.6, y * 2.5, 0) for x in (-1, 1) for y in (-1, 1)] + [(x * 4.7, y * 2.4, 1) for x in (-1, 1) for y in (-1, 1)] + [(x * 3.4, y * 1.6, 3.05) for x in (-1, 1) for y in (-1, 1)])
@prop
def gnome():
    lathe([(0, 0), (2, 0), (2.1, .3), (1.8, 2.4), (1.2, 3.6)], '#4a77a8', 'gloss'); ball(1.25, '#eeb891', at=(0, 0, 4.4), n=18); lathe([(1.45, 0), (1.5, .15), (1, 1.8), (.3, 3.6), (0, 4)], RED, 'gloss', (0, .1, 4.9), (-4, 0, 0)); lathe([(0, 0), (.7, .9), (1.2, 2), (1.1, 2.4), (0, 2.5)], WHITE, at=(0, -.55, 2.2), n=16); ball(.32, '#e08f72', at=(0, -1.35, 4.5), n=10); [ball(.13, INK, 'gloss', (s * .45, -1.1, 4.85), n=8) for s in (-1, 1)]; [tube([(s * 1.4, 0, 3), (s * 2, -.7, 2.3), (s * 1, -1.7, 2.1)], .4, '#3d6590', 'gloss') for s in (-1, 1)]; cyl(1.95, .3, INK, at=(0, 0, 1.1), r2=1.92, bev=.05); box(.7, .2, .5, MUST, 'metal', (0, -2, 1), bev=.05); [ball(.75, DARK, at=(s * .9, -1.6, .35), sc=(1, 1.3, .6), n=12) for s in (-1, 1)]; ccyl(2, 3.6, r2=1.4); ccyl(1.4, 3.6, (0, 0, 3.6), r2=.4)
@prop
def trowel():
    slab([(-1.6, 0), (1.6, 0), (1.7, 3), (1.2, 5.6), (0, 7.2), (-1.2, 5.6), (-1.7, 3)], .22, '#c9ced6', 'metal', (0, -4.1, .05), (19.5, 0, 0), bev=.06); tube([(0, -4, .1), (0, 0, 0)], .01, INK, n=4); tube([(0, 2.6, 2.5), (0, 3.6, 2.95), (0, 4.2, 3.0)], .25, '#c9ced6', 'metal'); tube([(0, 4, 3), (0, 7.6, 3.4)], [.45, .55], '#c0502f', 'gloss'); chull([(x * 1.6, -4.1, .0) for x in (-1, 1)] + [(x * 1.4, 1.2, 2.05) for x in (-1, 1)] + [(x * .5, 2.7, 2.6) for x in (-1, 1)] + [(x * 1.4, 1.2, 1.7) for x in (-1, 1)]); cbox(.8, 4.6, .6, (0, 5, 2.7), (5, 0, 0))
@prop
def brick(): box(5, 2.4, 1.6, '#b5563c', bev=.1); [cyl(.45, .04, '#7d3626', at=(x, 0, 1.58), bev=0, n=14) for x in (-1.5, 0, 1.5)]; cbox(5, 2.4, 1.6)
@prop
def brickramp(): P['brick'](); box(3.2, 7, .3, '#c9a06a', at=(4.6, 0, .72), rot=(0, 0, 90), bev=.05) if False else None; box(7.4, 2.6, .3, '#c9a06a', at=(5.7, 0, .62), rot=(0, 13, 0), bev=.05); chull([(2.2, y, 1.72) for y in (-1.3, 1.3)] + [(9.3, y, 0) for y in (-1.3, 1.3)] + [(2.2, y, 1.3) for y in (-1.3, 1.3)] + [(9.2, y, -.1) for y in (-1.3, 1.3)])
@prop
def plankbridge(): box(16, 2.6, .4, '#c9a06a', bev=.08); [box(15.6, .05, .02, DARK, at=(0, y, .39), bev=0) for y in (-.7, .2, .8)]; [cyl(.14, .05, '#8b8b8b', 'metal', (x, y, .38), n=8, bev=.01) for x in (-7.4, 7.4) for y in (-.8, .8)]; cbox(16, 2.6, .4)
def packet(c, name, bloom):
    box(4, .4, 5.6, c, bev=.08); box(4.05, .42, .5, CREAM, at=(0, 0, 5), bev=.05); text(name, .8, WHITE, (0, -.22, 4.3), wide=3.3); tube([(0, -.24, .5), (.1, -.24, 2.3)], .09, '#3f6b35', n=5); [ball(.6, bloom, at=(.1 + math.cos(i * .8976) * .72, -.22, 2.5 + math.sin(i * .8976) * .72), sc=(1, .12, 1), n=10) for i in range(7)]; ball(.45, DARK, at=(.1, -.26, 2.5), sc=(1, .25, 1), n=10); cbox(4, .5, 5.6)
@prop
def packet_sun(): packet('#3f78b5', 'SUNFLOWER', MUST)
@prop
def packet_pop(): packet('#5b8f57', 'POPPY', RED)
@prop
def twine():
    ball(1.7, '#cda86f', at=(0, 0, 1.65), n=20); [tube([tuple(Euler((rad(i * 37), rad(i * 61), 0)).to_matrix() @ Vector((math.cos(t * .449) * 1.72, math.sin(t * .449) * 1.72, 0)) + Vector((0, 0, 1.68))) for t in range(14)], .1, ['#b98f55', '#dcbc86'][i % 2], n=5, closed=True) for i in range(9)]; ccyl(1.2, 1.4, r2=1.7); ccyl(1.7, 1.7, (0, 0, 1.4), r2=1)
@prop
def birdhouse():
    box(4.6, 4.2, 5, '#5d9aa8', bev=.1); slab([(-2.3, 0), (2.3, 0), (0, 2)], 4.2, '#5d9aa8', at=(0, 2.1, 5), rot=(90, 0, 0), bev=.02); [box(3.7, 5.2, .3, '#c0502f', at=(s * 1.45, 0, 6.0), rot=(0, s * 41, 0), bev=.06) for s in (-1, 1)]; cyl(1, .1, INK, at=(0, -2.08, 3.2), rot=(90, 0, 0), bev=.01); tube(arc((0, -2.12, 3.2), 1.05, 0, 330, 16), .14, CREAM, n=6); tube([(0, -2, 1.5), (0, -3.2, 1.5)], .16, DARK); cbox(4.6, 4.2, 5); chull([(x, y, z) for x, z in ((-2.9, 4.8), (2.9, 4.8), (0, 7.4)) for y in (-2.6, 2.6)])
@prop
def mushroom():
    lathe([(0, 0), (1.1, 0), (.8, .8), (.9, 1.6)], CREAM, n=20); lathe([(0, 1.5), (2.4, 1.3), (2.6, 1.5), (2.3, 2), (1.4, 2.4), (0, 2.55)], '#d8432f', 'gloss', n=32); [ball(.36, WHITE, at=(math.cos(a) * r, math.sin(a) * r, 2.52 - r * r * .13), sc=(1, 1, .35), n=10) for a, r in ((0, 0), (.6, 1.3), (1.9, 1.5), (3.1, 1.2), (4.2, 1.6), (5.3, 1.3))]; ccyl(.9, 1.4, n=8); ccyl(2.5, 1.05, (0, 0, 1.4), r2=2, n=16)
@prop
def lantern():
    cyl(1.7, .5, INK, 'metal'); cyl(1.35, 3, '#ffd58a', 'glow', (0, 0, .5), bev=.02); [box(.16, .16, 3.1, INK, 'metal', (math.cos(a) * 1.4, math.sin(a) * 1.4, .4), bev=.02) for a in [i * 1.047 for i in range(6)]]; lathe([(1.8, 0), (1.8, .2), (.6, 1.2), (.5, 1.5), (0, 1.5)], INK, 'metal', (0, 0, 3.5), n=24); tube(arc((0, 0, 5), .7, -30, 210, 12), .1, INK, 'metal'); ccyl(1.7, 5)
@prop
def glove():
    G_ = '#e0a13c'; box(3.4, 5, 1, G_, at=(0, 0, 0), bev=.42, seg=3); [tube([(-1.25 + i * .84, 2.2, .5), (-1.4 + i * .95, 4 + (i in (1, 2)) * .5, .5)], [.46, .4], G_, n=10) for i in range(4)]; tube([(1.4, -.4, .5), (2.7, 1.2, .5)], [.5, .42], G_, n=10); box(3.7, 1.3, 1.15, '#c0502f', at=(0, -2.6, 0), bev=.3); cbox(3.6, 6.6, 1.05, (0, .2, 0))
@prop
def stack():
    [lathe([(1.5, 0), (1.9, 1.1), (2.05, 1.1), (2.05, 1.8), (1.8, 1.8)], [TERRA, '#d98a62', '#c46039'][i % 3], at=(math.sin(i * 2) * .08, math.cos(i * 2) * .08, i * 1.25)) for i in range(4)]; lathe([(1.5, 0), (0, 0.01)], TERRA, at=(0, 0, .02)); cyl(1.75, .08, '#7a3f26', at=(0, 0, 5.3), bev=0); ccyl(2, 5.5)

# ---- the fridge at midnight ---------------------------------------------------------------------------------------------
@prop
def cheese():
    o = [(-4, -2.4), (4, -2.4), (4, 2.4)]; slab(o, 3.2, '#f6c33c', at=(0, 0, 0), bev=.12); slab([(-4.05, -2.55), (4.15, -2.55), (4.15, -2.3), (-4, -2.3)], 3.24, '#d8432f', at=(0, 0, -.01), bev=.05); [ball(r, '#d79a1e', at=p, sc=s, n=12) for r, p, s in ((.6, (4, .8, 2), (.15, 1, 1)), (.4, (4, -1, 1), (.15, 1, 1)), (.45, (2, -.8, 3.2), (1, 1, .12)), (.6, (3, 1, 3.2), (1, 1, .12)), (.3, (.2, -1.6, 3.2), (1, 1, .12)))]; chull([(x, y, z) for x, y in o for z in (0, 3.2)])
@prop
def cheeseramp():
    slab([(-4.4, 0), (4.4, 0), (4.4, 3.4), (4.0, 3.4)], 4, '#f6c33c', at=(0, 2, 0), rot=(90, 0, 0), bev=.08); [ball(r, '#d79a1e', at=(x, y, z), sc=(1, .15, 1), n=12) for r, x, y, z in ((.5, 2.6, -2, 1.4), (.35, .6, -2, .8), (.6, 3.2, 2, 1.8), (.4, 1.2, 2, 1))]; chull([(x, y, z) for x, z in ((-4.4, 0), (4.4, 0), (4.4, 3.4), (4, 3.4)) for y in (-2, 2)])
def can(c, name):
    lathe([(0, 0), (1.1, 0), (1.35, .3), (1.35, 4.2), (1.1, 4.6), (1.05, 4.6), (1, 4.5), (0, 4.5)], c, 'metal'); lathe([(1.36, 1.4), (1.375, 1.45), (1.375, 3.2), (1.36, 3.25)], CREAM, 'gloss'); [text(name, .8, INK, (math.sin(rad(a)) * 1.38, -math.cos(rad(a)) * 1.38, 2.35), (90, 0, a), wide=1.6) for a in (0, 180)]; box(.5, .8, .06, '#dfe5ea', 'metal', (0, .2, 4.55), bev=.02); ccyl(1.35, 4.55)
@prop
def can_red(): can(RED, 'FIZZ')
@prop
def can_green(): can('#3f9a6b', 'BURP')
@prop
def tub():
    box(7, 5, 2.7, '#a9cfe0', 'gloss', bev=.35, seg=3); box(7.4, 5.4, .55, '#e0586a', at=(0, 0, 2.6), bev=.2); box(3, .08, 1.2, CREAM, at=(0, -2.52, .9), bev=.03); text("DAD'S. ASK.", .5, INK, (0, -2.58, 1.5), wide=2.6); cbox(7.3, 5.3, 3.15)
@prop
def pizzabox():
    box(9.6, 9.6, 1.3, '#d9bb8b', bev=.08); box(9.64, 9.64, .05, DARK, at=(0, 0, 1), bev=0); text('PIZZA', 2, RED, (0, .9, 1.32), (0, 0, 0), wide=7.4); text('COLD IS FINE', .8, INK, (0, -1.6, 1.32), (0, 0, 0), wide=6); cbox(9.6, 9.6, 1.32)
@prop
def melon():
    r = 3.6; lathe([(0, 0), (1.6, .2), (3, 1.4), (r, 3.4), (r, 3.6), (r - .25, 3.65)], '#4f9a4a', 'gloss', n=36); lathe([(r - .22, 3.65), (r - .5, 3.68), (0, 3.7)], '#ef5a55', 'gloss', n=36); lathe([(r - .24, 3.66), (r - .1, 3.67), (r - .5, 3.69)], '#dff0c0', n=36); [ball(.17, INK, 'gloss', (math.cos(i * 2.4) * (.5 + i * .11), math.sin(i * 2.4) * (.5 + i * .11), 3.7), sc=(.7, 1, .4), n=6) for i in range(22)]; [tube([(math.cos(a) * q, math.sin(a) * q, z) for q, z in ((1.7, .22), (3.05, 1.4), (3.64, 3.2))], .1, '#2f6b35', n=4) for a in [i * .5236 for i in range(12)]]; ccyl(1.7, 1.2, r2=2.9); ccyl(2.9, 2.5, (0, 0, 1.2), r2=3.6, n=16)
@prop
def ketchup(): lathe([(0, 0), (1.3, 0), (1.45, .2), (1.45, 3.6), (1, 4.6), (.6, 5.2)], '#c22a22', 'gloss'); lathe([(.75, 5.1), (.75, 5.7), (.25, 6.7), (0, 6.75)], WHITE); lathe([(1.47, .9), (1.49, .95), (1.49, 3), (1.47, 3.05)], CREAM); text('RED', .9, RED, (0, -1.51, 2.2), wide=1.9); text('SAUCE', .45, INK, (0, -1.51, 1.45), wide=1.7); ccyl(1.46, 3.7); ccyl(1.4, 2.6, (0, 0, 3.7), r2=.4)
@prop
def lettuce():
    for i in range(18): a = i * 2.4; q = 1.7 if i > 8 else 1; ball(1.9, ['#7db356', '#9ccb6b', '#6aa04b'][i % 3], at=(math.cos(a) * q, math.sin(a) * q, 1.7 + (i % 4) * .35 + (.9 if i < 9 else 0)), rot=(0, 38, math.degrees(a)), sc=(1, 1, .35), lump=.35, seed=i, f=2.2, n=16)
    ccyl(2.2, 2, r2=3.1); ccyl(3.1, 1.9, (0, 0, 2), r2=1.6)
@prop
def celery():
    for y in (-.75, .75): tube([(-5.4, y, .55), (0, y, .75), (5, y, .6)], [.8, .72, .55], '#a9cf6b', n=10, flat=.7); [tube([(4.6, y, .7), (6.2 + k * .3, y + (k - 1) * .5, 1 + k * .2)], [.3, .12], '#6fa347', n=6) for k in range(3)]; [ball(.8, '#6fa347', at=(6.4 + k * .3, y + (k - 1) * .6, 1.1 + k * .2), lump=.4, f=2, seed=k, n=10) for k in range(3)]
    cbox(10.6, 2.6, 1.2)
@prop
def carrot(): lathe([(0, 0), (.25, .1), (.8, 4), (1.05, 7), (.8, 7.6), (0, 7.7)], '#ee7c25', at=(-4, 0, .95), rot=(0, 88, 0), n=18); [tube([(3.6, 0, .9), (5.4, (k - 2) * .4, 1 + k % 2 * .5)], [.14, .06], '#5b9a48', n=5) for k in range(5)]; chull([(-3.9, y, z) for y in (-.25, .25) for z in (.4, .95)] + [(3.6, y, z) for y in (-.9, .9) for z in (0, 1.7)])
@prop
def ice(): box(2.4, 2.4, 2.2, '#cdeeff', 'glass', bev=.25, seg=3); box(1.6, 1.6, 1.4, '#f2fbff', 'glass', (0, 0, .4), bev=.4); cbox(2.4, 2.4, 2.2)
@prop
def jelly():
    lathe([(0, 0), (2.7, 0), (2.75, .2), (2.5, .9), (2.55, 1.05), (2.1, 1.8), (1.8, 2.05), (0, 2.1)], '#e0355a', 'gloss', n=36); [ball(.5, '#e0355a', 'gloss', (math.cos(i * .5236) * 2.5, math.sin(i * .5236) * 2.5, .55), n=9) for i in range(12)]; lathe([(0, -.02), (3.4, 0), (3.5, .14), (0, .1)], WHITE, 'gloss', n=36); ccyl(3.4, .12); ccyl(2.75, 2.05, r2=1.95, n=16)
@prop
def cola(): lathe([(0, 0), (1.5, 0), (1.7, .3), (1.7, 5), (1.1, 6.6), (.6, 7.6), (.6, 8.2)], '#5a2d1c', 'gloss'); cyl(.75, .7, MUST, at=(0, 0, 8)); lathe([(1.72, 2), (1.74, 2.05), (1.74, 4.2), (1.72, 4.25)], '#2c6e63', 'gloss'); [text('ROOT', .9, CREAM, (math.sin(rad(a)) * 1.76, -math.cos(rad(a)) * 1.76, 3.1), (90, 0, a), wide=2) for a in (0, 180)]; ccyl(1.7, 5); ccyl(1.7, 2.6, (0, 0, 5), r2=.6); ccyl(.75, 1.1, (0, 0, 7.6))
@prop
def fridge():
    """the inside: a floor, two glass shelves with a way through each, and the light"""
    W, D, H = 46, 26, 9.2; C_ = '#eef4f6'
    box(W + 3, D + 2, 1, C_, at=(0, .5, -1), bev=.2); box(W + 3, 1.4, 29, C_, at=(0, D / 2 + .7, -1), bev=.3); [box(1.4, D + 1, 29, C_, at=(s * (W / 2 + .7), .3, -1), bev=.3) for s in (-1, 1)]; box(W + 3, D + 2, 1, C_, at=(0, .5, 27.6), bev=.3)
    cbox(W, D, 1, (0, 0, -1)); cbox(W + 3, 1.4, 34, (0, D / 2 + .7, -1)); [cbox(1.4, D + 1, 34, (s * (W / 2 + .7), .3, -1)) for s in (-1, 1)]; cbox(W + 3, D + 2, 1, (0, .5, 27.6))
    for k, holes in ((1, ((-17, -4),)), (2, ((15, 3),))):
        z = k * H; hx, hy = holes[0]; hw, hd = 9, 7
        for x0, x1, y0, y1 in ((-W / 2, hx - hw / 2, -D / 2, D / 2), (hx + hw / 2, W / 2, -D / 2, D / 2), (hx - hw / 2, hx + hw / 2, -D / 2, hy - hd / 2), (hx - hw / 2, hx + hw / 2, hy + hd / 2, D / 2)):
            w, d = x1 - x0, y1 - y0; box(w, d, .3, '#bfe3ee', 'glass', ((x0 + x1) / 2, (y0 + y1) / 2, z - .3), bev=0); cbox(w, d, .3, ((x0 + x1) / 2, (y0 + y1) / 2, z - .3))
        for w, d, x, y in ((W, .5, 0, -D / 2), (hw + .5, .4, hx, hy - hd / 2), (hw + .5, .4, hx, hy + hd / 2), (.4, hd, hx - hw / 2, hy), (.4, hd, hx + hw / 2, hy)): box(w, d, .46, '#f7fbfc', 'gloss', (x, y, z - .38), bev=.1)
        [box(W - .4, .22, .24, '#d3dde2', at=(0, y, z - .52), bev=.04) for y in (-6, 6)]
    box(10, .4, 3, '#eaf8ff', 'glow', (0, D / 2 - .05, 23.4), bev=.15); [box(W - 4, .25, .3, '#d8e2e6', at=(0, D / 2, z), bev=.05) for z in (3, 5, 12, 14, 21)]

if __name__ == '__main__':
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for n, f in P.items():
        if want and n not in want: continue
        f(); done(n, reach=3.4)
    if not want: save('public/sunny/kit')
