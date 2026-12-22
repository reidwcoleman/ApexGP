"""The weapons, the eggs' boots, hands and hats, the chick, the goose and what is picked up. The grip of a weapon is at 0 and it points along +y."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
clear(); random.seed(9)
CREAM, RED, MUST, SAGE, BLUE, INK, WHITE, PINK, WOOD, DARK, TERRA, STEEL, BRASS = '#fff1d6', '#d8432f', '#f2b134', '#7fa66a', '#3f78b5', '#2d2a32', '#fbf7ee', '#f29cb0', '#c98d52', '#7d4d2c', '#cf6f45', '#cdd4db', '#d9a441'
Y = (-90, 0, 0)  # a lathe laid along +y
G = {}
def gear(f): G[f.__name__] = f; return f
def grip(c=DARK): box(.12, .17, .36, c, at=(0, -.03, -.3), rot=(-14, 0, 0), bev=.045, seg=2)

def body(w, pts, c, kind='matte', bev=.022, x=0):
    """a side view (y forward, z up) given a thickness"""
    slab(pts, w, c, kind, at=(x - w / 2, 0, 0), rot=(90, 0, 90), bev=bev, seg=2)
def barrel(y0, y1, r, z, c=STEEL, kind='metal', n=16): cyl(r, y1 - y0, c, kind, (0, y0, z), Y, bev=min(.014, r * .3), n=n); cyl(r * .62, .012, INK, at=(0, y1, z), rot=Y, bev=0, n=n)
def guard(y=.02, z=-.1): tube(arc((0, y, z), .075, 180, 360, 8, 'yz'), .016, INK, n=5); box(.025, .03, .08, STEEL, 'metal', (0, y, z - .06), rot=(14, 0, 0), bev=.008)
def handle(c, y=-.1, z=-.36): body(.1, [(y - .06, z), (y + .07, z + .02), (y + .13, -.02), (y - .02, -.02)], c, bev=.03)
def scope(y0, y1, z, r=.062):
    barrel(y0, y1, r, z, INK, 'gloss', 18); [cyl(r * 1.35, .1, INK, 'gloss', (0, y, z), Y, bev=.012, n=18) for y in (y0, y1 - .1)]; [cyl(r * 1.1, .012, '#8fd8f0', 'glow', (0, y, z), Y, bev=0, n=18) for y in (y0 - .008,)]; [box(.05, .05, z - .17, STEEL, 'metal', (0, y, .16), bev=.01) for y in (y0 + .16, y1 - .17)]
G1_, G2_, G3_ = '#3f8f86', '#d8432f', '#3a3f4b'
@gear
def spudder():
    body(.15, [(-.2, .0), (.52, .0), (.52, .2), (-.12, .22), (-.2, .16)], G1_, 'gloss'); body(.11, [(-.62, -.14), (-.52, -.16), (-.18, .02), (-.18, .17), (-.58, .15), (-.62, .1)], WOOD, bev=.03); body(.13, [(.5, .02), (.82, .04), (.82, .17), (.5, .19)], WOOD, bev=.025)
    barrel(.8, 1.06, .045, .1); cyl(.062, .1, INK, 'metal', (0, .98, .1), Y, bev=.012); handle(WOOD); guard(.02, -.01); body(.085, [(.2, -.34), (.34, -.31), (.33, .02), (.17, .02)], G3_, bev=.02); ball(.075, '#d9b06a', at=(0, .24, -.36), sc=(.8, 1.1, .8), lump=.1, n=10)
    box(.03, .07, .07, INK, at=(0, .78, .17), bev=.008); box(.07, .06, .06, INK, at=(0, -.06, .21), bev=.01); box(.156, .3, .05, MUST, 'gloss', (0, .16, .1), bev=.01)
@gear
def mill():
    body(.15, [(-.16, -.02), (.4, -.02), (.4, .19), (-.16, .19)], '#8a4a2a', 'gloss', .035); lathe([(0, 0), (.1, 0), (.125, .05), (.09, .16), (.09, .26), (.12, .36), (.1, .4), (.06, .42), (.06, .6), (.05, .62)], STEEL, 'metal', (0, .4, .09), Y, 20); cyl(.036, .012, INK, at=(0, 1.021, .09), rot=Y, bev=0, n=14)
    handle('#6b3820', -.09, -.33); guard(.05, -.02); body(.075, [(.2, -.42), (.31, -.4), (.29, 0), (.17, 0)], INK, bev=.018); [tube([(x, -.16, .06), (x, -.42, .05)], .018, STEEL, 'metal', n=6) for x in (-.05, .05)]; box(.15, .035, .2, INK, at=(0, -.43, -.06), bev=.014); ball(.05, MUST, 'metal', (0, .06, .23), n=10); box(.03, .05, .05, INK, at=(0, .5, .18), bev=.008)
@gear
def popper():
    body(.14, [(-.2, -.02), (.26, -.02), (.26, .2), (-.14, .21), (-.2, .15)], G2_, 'gloss'); body(.11, [(-.68, -.2), (-.58, -.22), (-.18, 0), (-.18, .16), (-.64, .02), (-.68, -.04)], CREAM, bev=.03); [cyl(.058, .74, STEEL, 'metal', (x, .24, .13), Y, bev=.012, n=16) for x in (-.06, .06)]; [cyl(.042, .012, INK, at=(x, .977, .13), rot=Y, bev=0, n=14) for x in (-.06, .06)]
    [cyl(.085, .055, [CREAM, G2_][i % 2], 'gloss', (0, .42 + i * .055, .02), Y, bev=.008, n=16) for i in range(6)]; handle(CREAM, -.1, -.32); guard(.02, -.02); box(.03, .04, .04, MUST, 'metal', (0, .93, .19), bev=.008); [ball(.045, '#fff3cf', at=(x, y, .22), lump=.3, seed=i, n=8) for i, (x, y) in enumerate(((-.03, .0), (.04, .06), (0, .13)))]
@gear
def skewer():
    body(.12, [(-.2, -.01), (.46, .0), (.46, .16), (-.2, .18)], '#4b6b8f', 'gloss'); body(.105, [(-.78, -.2), (-.66, -.21), (-.4, -.06), (-.18, 0), (-.18, .16), (-.5, .15), (-.78, .08)], WOOD, bev=.03); body(.1, [(.44, .02), (.8, .05), (.8, .12), (.44, .14)], WOOD, bev=.02); barrel(.78, 1.62, .028, .1, '#e8c998', 'matte', 12); lathe([(.028, 0), (0, .16)], '#e8c998', at=(0, 1.6, .1), rot=Y, n=10)
    [ball(.06, c, 'gloss', (0, y, .1), n=12) for y, c in ((1.2, RED), (1.32, SAGE), (1.44, MUST))]; scope(-.16, .42, .29); tube([(.06, -.02, .12), (.17, -.02, .1), (.2, -.03, .07)], .016, STEEL, 'metal', n=6); ball(.03, STEEL, 'metal', (.21, -.03, .06), n=8); handle(WOOD); guard(.02, -.02); body(.07, [(.16, -.14), (.32, -.13), (.32, .01), (.16, .01)], INK, bev=.014)
@gear
def corker():
    body(.13, [(-.2, -.01), (.44, -.01), (.44, .18), (-.2, .19)], '#2f7a4b', 'gloss'); body(.105, [(-.7, -.17), (-.6, -.18), (-.36, -.02), (-.18, 0), (-.18, .16), (-.68, .12)], '#4a3022', bev=.028); lathe([(.09, 0), (.1, .02), (.1, .2), (.05, .34), (.04, .54), (.052, .55), (.052, .61), (.04, .62)], '#2f7a4b', 'gloss', (0, .42, .09), Y, 20); cyl(.034, .06, '#d9ad78', at=(0, 1.0, .09), rot=Y, n=12, bev=.012)
    scope(-.1, .28, .27, .05); handle('#4a3022'); guard(.02, -.02); body(.075, [(.2, -.24), (.32, -.22), (.31, .01), (.18, .01)], INK, bev=.016); box(.136, .16, .1, CREAM, at=(0, .1, .04), bev=.008)
@gear
def triple():
    body(.14, [(-.42, -.02), (.42, -.02), (.42, .17), (.3, .22), (-.3, .22), (-.42, .12)], '#d8dde2', 'metal', .03); body(.12, [(-.44, -.16), (-.36, -.18), (-.3, 0), (-.3, .13), (-.44, .13)], INK, bev=.02); [cyl(.03, .56, STEEL, 'metal', (x, .42, z), Y, bev=.008, n=12) for x, z in ((-.045, .06), (.045, .06), (0, .135))]; [cyl(.02, .012, INK, at=(x, .982, z), rot=Y, bev=0, n=10) for x, z in ((-.045, .06), (.045, .06), (0, .135))]; [cyl(.092, .06, INK, 'gloss', (0, y, .09), Y, bev=.012, n=18) for y in (.44, .78)]
    [box(.1, .1, .2, '#e0a458', at=(0, -.14 + i * .13, .13), rot=(-8, 0, 0), bev=.025) for i in range(3)]; handle(INK, .02, -.32); guard(.14, -.02); body(.08, [(-.24, -.26), (-.12, -.28), (-.1, 0), (-.24, 0)], '#e0a458', bev=.02); box(.03, .3, .035, INK, at=(0, .0, .34), bev=.008); [box(.025, .03, .12, INK, at=(0, y, .22), bev=.006) for y in (-.14, .14)]
@gear
def jammer():
    cyl(.125, 1.1, '#5b4a86', 'gloss', (0, -.55, .12), Y, bev=.02, n=22); [cyl(.15, .07, MUST, 'metal', (0, y, .12), Y, bev=.018, n=22) for y in (-.56, -.02, .5)]; lathe([(.12, 0), (.19, .16), (.175, .16), (.1, 0)], '#5b4a86', 'gloss', (0, -.56, .12), (90, 0, 0), 20); cyl(.13, .26, '#a01832', 'gloss', (0, .56, .12), Y, bev=.03, n=20); cyl(.14, .08, CREAM, at=(0, .8, .12), rot=Y, bev=.02, n=20); lathe([(.1, 0), (.03, .16), (0, .17)], RED, 'gloss', (0, .87, .12), Y, 16)
    handle(INK, .02, -.34); handle(INK, .34, -.3); guard(.14, -.04); box(.05, .2, .13, INK, at=(-.13, .1, .2), bev=.015); cyl(.04, .012, '#8fd8f0', 'glow', (-.13, -.004, .275), Y, bev=0, n=12)
@gear
def snapper():
    body(.085, [(-.12, .02), (.36, .02), (.36, .14), (-.1, .15)], '#e06a4f', 'gloss', .025); body(.08, [(-.1, .13), (.34, .12), (.34, .17), (-.1, .19)], CREAM, bev=.018); barrel(.34, .42, .03, .09); body(.082, [(-.17, -.26), (-.04, -.28), (.04, .03), (-.1, .03)], '#b8452e', bev=.028); guard(.07, 0); tube([(-.05, .3, .12), (-.055, -.02, .14), (0, -.12, .16), (.055, -.02, .14), (.05, .3, .12)], .012, '#4a8fd0', n=6); box(.02, .03, .04, INK, at=(0, .33, .17), bev=.005)
@gear
def spoon(): tube([(0, -.25, 0), (0, .55, 0)], [.045, .035], WOOD, n=9); ball(.17, WOOD, at=(0, .72, 0), sc=(.9, 1.25, .35), n=14); ball(.12, DARK, at=(0, .73, .035), sc=(.9, 1.25, .25), n=12)
@gear
def chilli():
    tube([(0, 0, .16), (.01, 0, .05), (.05, 0, -.08), (.13, 0, -.19), (.24, 0, -.25)], [.09, .115, .1, .065, .015], '#e0251c', 'gloss', n=12); lathe([(0, 0), (.1, 0), (.08, .05), (.03, .07), (.025, .15), (0, .15)], '#4f8a3f', at=(0, 0, .15), n=10); tube([(0, 0, .28), (.03, 0, .36), (-.02, 0, .42)], .012, CREAM, n=5)
@gear
def jampot(): cyl(.16, .3, '#a01832', 'gloss', (0, 0, -.18), bev=.04, n=16); cyl(.17, .08, RED, at=(0, 0, .1), bev=.02, n=16)
@gear
def cork(): lathe([(0, 0), (.04, 0), (.04, .07), (.07, .09), (.06, .16), (0, .17)], '#d9ad78', at=(0, -.08, 0), rot=Y, n=10)
# ---- the eggs --------------------------------------------------------------------------------------------------------------
@gear
def boot(): lathe([(.1, .06), (.115, .08), (.12, .2), (.13, .21), (.13, .24), (.1, .24)], WHITE, 'gloss', n=14); ball(.13, WHITE, 'gloss', (0, -.06, .085), sc=(.92, 1.35, .72), n=14); box(.23, .36, .045, '#8a8a90', at=(0, -.05, 0), bev=.02)
@gear
def hand(): ball(.105, WHITE, sc=(1, 1.05, .9), n=12); [ball(.05, WHITE, at=(x, .07, -.03), sc=(.9, 1.3, 1), n=8) for x in (-.06, 0, .06)]; ball(.045, WHITE, at=(.09, -.01, .03), sc=(1, 1.4, 1), n=8); tube([(math.cos(a) * .085, -.085, math.sin(a) * .08) for a in [i * .6283 for i in range(10)]], .03, '#c9c9d0', n=6, closed=True); ball(.088, '#d9d9de', at=(0, -.075, 0), sc=(1, .55, .95), n=10)
def rim(r, z, t, c, kind='matte'): tube([(math.cos(a) * r, math.sin(a) * r, z) for a in [i * .3142 for i in range(20)]], t, c, kind, n=7, closed=True)
@gear
def hat_bobble():
    lathe([(.39, -.1), (.37, .08), (.27, .24), (.12, .32), (0, .33)], RED, n=24); [tube([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((.385, 0), (.355, .11), (.26, .25), (.12, .325))], .02, CREAM, n=5) for a in [i * .7854 for i in range(8)]]; rim(.39, -.08, .065, CREAM); ball(.12, CREAM, at=(0, 0, .4), lump=.2, f=3, n=12)
@gear
def hat_chef(): lathe([(.33, -.06), (.34, .16), (.3, .17)], WHITE, n=24); [ball(.18, WHITE, at=(math.cos(a) * .2, math.sin(a) * .2, .3), n=12) for a in [i * 1.047 for i in range(6)]]; ball(.24, WHITE, at=(0, 0, .37), n=12)
@gear
def hat_bucket(): lathe([(.56, -.14), (.57, -.12), (.37, .04), (.29, .24), (.25, .27), (0, .28)], '#6d9c8a', n=26); rim(.365, .05, .025, MUST); ball(.05, PINK, at=(.0, -.37, .1), n=8)
@gear
def hat_party(): lathe([(.27, -.0), (.0, .56)], BLUE, n=22); [ball(.035, [MUST, PINK, WHITE][i % 3], at=(math.cos(i * 2.4) * .27 * (1 - i / 14), math.sin(i * 2.4) * .27 * (1 - i / 14), .56 * i / 14), n=7) for i in range(1, 13)]; ball(.08, MUST, at=(0, 0, .57), lump=.3, f=3, n=9); rim(.27, .01, .03, WHITE)
@gear
def hat_crown(): lathe([(.3, -.04), (.32, -.04), (.33, .12), (.31, .12)], MUST, 'metal', n=24); [lathe([(.075, 0), (0, .17)], MUST, 'metal', (math.cos(a) * .32, math.sin(a) * .32, .1), n=6) for a in [i * .7854 for i in range(8)]]; [ball(.045, [RED, BLUE][i % 2], 'gloss', (math.cos(i * .7854) * .335, math.sin(i * .7854) * .335, .04), n=8) for i in range(8)]
@gear
def hat_pot(): lathe([(.27, .3), (.2, .02), (0, .0)][::-1], TERRA, n=20); lathe([(.36, -.1), (.37, -.1), (.3, .28), (.22, .3), (0, .3)], TERRA, n=22); lathe([(.4, -.14), (.41, -.12), (.41, .0), (.36, .01)], '#e08a5c', n=22); tube([(0, 0, .3), (0, 0, .46)], .02, '#5e8a49', n=5); [ball(.09, '#86b964', at=(s * .08, 0, .5), rot=(0, s * -30, 0), sc=(1, .6, .2), n=8) for s in (-1, 1)]
@gear
def hat_cone(): box(.72, .72, .05, '#ef6a22', at=(0, 0, .0), bev=.02); lathe([(.29, .04), (.07, .62), (0, .63)], '#ef6a22', n=20); lathe([(.225, .2), (.165, .36)], WHITE, n=20)
@gear
def hat_boat():
    for s in (-1, 1): slab([(-.5, .2), (0, .02), (.5, .2), (.3, -.12), (-.3, -.12)], .03, '#fdfaf0', at=(0, s * .16, .1), rot=(90 - s * 12, 0, 0), bev=.008)
    slab([(-.24, 0), (.24, 0), (0, .36)], .1, '#efe9d8', at=(0, .05, .06), rot=(90, 0, 0), bev=.01); [box(.3, .012, .012, '#b9b4a4', at=(0, -.27, .08 + i * .04), bev=0) for i in range(3)]
@gear
def hat_prop(): lathe([(.38, -.08), (.36, .1), (.24, .23), (0, .29)], MUST, n=24); [tube([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((.37, .02), (.345, .11), (.23, .24), (.03, .295))], .025, [RED, BLUE][i % 2], n=5) for i, a in enumerate([i * 1.047 for i in range(6)])]; slab([(math.cos(rad(a)) * .26, -.3 + math.sin(rad(a)) * .2) for a in range(180, 361, 20)], .03, RED, at=(0, -.05, -.06), bev=.01); cyl(.02, .12, INK, at=(0, 0, .28), n=6, bev=0)
@gear
def propeller(): [ball(.16, RED, at=(s * .16, 0, 0), rot=(s * 20, 0, 0), sc=(1, .35, .12), n=10) for s in (-1, 1)]; ball(.035, MUST, n=8)
@gear
def hat_viking(): lathe([(.4, -.08), (.37, .1), (.24, .25), (0, .3)], STEEL, 'metal', n=24); rim(.4, -.06, .04, BRASS, 'metal'); [tube([(s * .33, 0, .08), (s * .52, 0, .12), (s * .62, 0, .34)], [.08, .065, .01], CREAM, n=9) for s in (-1, 1)]
@gear
def hat_top(): lathe([(.5, -.02), (.51, 0), (.5, .02), (.3, .03), (.28, .3), (.32, .56), (.3, .58), (0, .58)], '#3b3346', 'gloss', n=26); lathe([(.306, .06), (.31, .07), (.3, .17), (.295, .17)], RED, n=26)
@gear
def hat_leaf(): tube([(0, 0, 0), (0, 0, .2)], .025, '#5e8a49', n=6); [ball(.2, '#86b964', at=(s * .19, 0, .26), rot=(0, s * -28, 0), sc=(1, .6, .14), n=10) for s in (-1, 1)]
@gear
def hat_ducky(): ball(.27, '#ffd23c', 'gloss', (0, .05, .18), sc=(1, 1.2, .8), n=16); ball(.18, '#ffd23c', 'gloss', (0, -.16, .45), n=14); ball(.08, '#ef7a22', 'gloss', (0, -.34, .43), sc=(1.1, 1, .5), n=9); [ball(.03, INK, 'gloss', (s * .09, -.3, .52), n=7) for s in (-1, 1)]; ball(.1, '#ffd23c', 'gloss', (0, .36, .3), sc=(1, 1, .8), n=9)
@gear
def chick(): ball(.23, '#ffd84a', at=(0, 0, .3), sc=(1, 1.05, 1), lump=.05, f=3, n=18, top='#ffe88a'); lathe([(.075, 0), (0, .13)], '#ef7a22', at=(0, -.2, .33), rot=(90, 0, 0), sc=(1, .7, 1), n=8); [ball(.045, INK, 'gloss', (s * .1, -.19, .39), n=9) for s in (-1, 1)]; [ball(.014, WHITE, 'glow', (s * .1 - .012, -.232, .408), n=6) for s in (-1, 1)]; [tube([(x, .02, .5), (x * 2.2, .05, .62)], [.022, .008], '#ffd84a', n=5) for x in (-.03, .015, .05)]
@gear
def chick_wing(): ball(.13, '#f7c12f', at=(0, 0, -.07), sc=(.3, .75, 1), n=10)
@gear
def chick_foot(): tube([(0, 0, .12), (0, 0, 0)], .018, '#ef7a22', n=5); [tube([(0, 0, .01), (x, -.09, .01)], .015, '#ef7a22', n=5) for x in (-.05, 0, .05)]
@gear
def shellcap():
    n = 20; bm = bmesh.new(); rings = []
    for k in range(5):
        t = k / 4 * 1.25; rings.append([bm.verts.new((math.cos(i * 2 * math.pi / n) * .24 * math.sin(t), math.sin(i * 2 * math.pi / n) * .24 * math.sin(t), .24 * math.cos(t) - (.05 if k == 4 and i % 2 else 0))) for i in range(n)] if k else [bm.verts.new((0, 0, .24))])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): j = (i + 1) % n; bm.faces.new([a[0], b[i], b[j]] if len(a) == 1 else [a[i], b[i], b[j], a[j]])
    put(bm, WHITE, angle=60)
# ---- the goose, taller than any egg -------------------------------------------------------------------------------------------
@gear
def goose(): ball(1, WHITE, at=(0, .1, 1.35), sc=(.82, 1.25, .8), n=26); lathe([(.4, 0), (0, .8)], WHITE, at=(0, 1.1, 1.5), rot=(-65, 0, 0), n=14)
@gear
def goose_neck(): tube([(0, 0, -.2), (0, -.12, .35), (0, -.08, .9), (0, -.12, 1.3)], [.42, .26, .2, .24], WHITE, n=16); ball(.3, WHITE, at=(0, -.16, 1.45), sc=(.9, 1.1, .95), n=16); ball(.2, '#ef7a22', 'gloss', (0, -.5, 1.4), sc=(.75, 1.3, .5), n=12); [ball(.055, INK, 'gloss', (s * .2, -.32, 1.55), n=9) for s in (-1, 1)]; [tube([(s * .15, -.42, 1.7), (s * .27, -.27, 1.63)], .03, '#9aa0a8', n=5) for s in (-1, 1)]; rim(.27, .32, .1, RED); tube([(.1, -.3, .3), (.2, -.42, -.05), (.16, -.42, -.3)], [.09, .1, .09], RED, n=8, flat=.5); ball(.12, MUST, 'metal', (-.06, -.42, .2), n=12)
@gear
def goose_wing(): ball(.8, '#e9edf0', at=(0, .1, -.1), sc=(.16, 1.2, .62), n=16); ball(.5, '#cfd6db', at=(0, .75, -.05), sc=(.15, 1.1, .4), n=10)
@gear
def goose_foot(): tube([(0, 0, .75), (0, 0, .04)], .07, '#ef7a22', n=7); slab([(0, .1), (.3, -.45), (0, -.36), (-.3, -.45)], .07, '#ef7a22', bev=.02)
# ---- picked up ----------------------------------------------------------------------------------------------------------------------
@gear
def nest():
    for i in range(46): a = i * 2.4; r = 1.05 + (i % 5) * .07; z = .1 + (i % 6) * .08; w = .5; tube([(math.cos(a + t) * (r + .06 * math.sin(t * 9 + i)), math.sin(a + t) * (r + .06 * math.cos(t * 7 + i)), z + .05 * math.sin(t * 5 + i)) for t in (-w, -w / 2, 0, w / 2, w)], .045, ['#d9ab5c', '#c08c40', '#e8c67f'][i % 3], n=5)
    lathe([(0, .08), (.9, .1), (1.05, .3)], '#a97a3a', n=20)
@gear
def yolk():
    """what is left on the floor"""
    slab([(math.cos(rad(a)) * (.62 + .1 * math.sin(rad(a * 3)) + .07 * math.sin(rad(a * 5 + 40))), math.sin(rad(a)) * (.6 + .1 * math.cos(rad(a * 2)) + .06 * math.sin(rad(a * 7)))) for a in range(0, 360, 10)], .045, WHITE, 'gloss', bev=.02); ball(.24, '#ffab1e', 'gloss', (.05, .03, .05), sc=(1, 1, .5), n=18)
@gear
def lunchtin(): box(.72, .44, .46, BLUE, 'gloss', bev=.09, seg=3); box(.74, .46, .06, STEEL, 'metal', (0, 0, .27), bev=.02); tube([(-.18, 0, .45), (-.16, 0, .58), (.16, 0, .58), (.18, 0, .45)], .03, STEEL, 'metal', n=6); [box(.09, .03, .12, BRASS, 'metal', (x, -.23, .24), bev=.01) for x in (-.2, .2)]; text('AMMO', .19, CREAM, (0, -.23, .13), deep=.012)
@gear
def plaster(): slab([(math.cos(rad(a)) * .16 + (.34 if -90 < a < 90 else -.34), math.sin(rad(a)) * .16) for a in range(-80, 280, 20)], .07, '#e9a97f', at=(0, 0, .3), rot=(90, 0, 35), bev=.025); box(.3, .02, .26, '#f7d9bf', at=(0, -.085, .17), rot=(0, 0, 0), bev=.008) if False else None; box(.26, .11, .26, '#fbeadb', at=(.02, -.035, .17), rot=(0, 0, 35), bev=.02)

if __name__ == '__main__':
    for n, f in G.items(): f(); done(n, ground=False, ao=.6, reach=.7)
    save('public/sunny/gear')
