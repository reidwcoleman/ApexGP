"""The weapons, the eggs' boots, hands and hats, the chick, the goose and what is picked up. The grip of a weapon is at 0 and it points along +y."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
clear(); random.seed(9)
CREAM, RED, MUST, SAGE, BLUE, INK, WHITE, PINK, WOOD, DARK, TERRA, STEEL, BRASS = '#fff1d6', '#d8432f', '#f2b134', '#7fa66a', '#3f78b5', '#2d2a32', '#fbf7ee', '#f29cb0', '#c98d52', '#7d4d2c', '#cf6f45', '#cdd4db', '#d9a441'
Y = (-90, 0, 0)  # a lathe laid along +y
G = {}
def gear(f): G[f.__name__] = f; return f
def grip(c=DARK): box(.12, .17, .36, c, at=(0, -.03, -.3), rot=(-14, 0, 0), bev=.045, seg=2)

@gear
def spudder():
    cyl(.115, .95, BRASS, 'metal', (0, .1, .1), Y, bev=.02, n=18); [cyl(.15, .09, '#b5792c', 'metal', (0, y, .1), Y, bev=.025, n=18) for y in (.12, .52, .98)]; cyl(.09, .02, INK, at=(0, 1.055, .1), rot=Y, bev=0, n=14)
    box(.2, .44, .24, '#4f8f8a', at=(0, 0, -.02), bev=.06); box(.13, .42, .2, WOOD, at=(0, -.38, -.1), rot=(8, 0, 0), bev=.05); grip(WOOD); lathe([(0, 0), (.09, 0), (.22, .24), (.2, .25), (.08, .05)], '#4f8f8a', 'gloss', (0, .26, .18), n=16)
    for x, y, z, s in ((0, .26, .42, .13), (.08, .2, .36, .1), (-.09, .32, .36, .1)): ball(s, '#c99a5b', at=(x, y, z), sc=(1, 1.25, .9), lump=.12, n=10)
    cyl(.09, .05, RED, 'gloss', (.12, .3, .1), (0, 90, 0), n=12); tube(arc((0, -.0, -.09), .1, 180, 360, 8, 'yz'), .02, BRASS, 'metal', n=5); cyl(.06, .3, WOOD, at=(0, .62, -.09), rot=Y, n=10)
@gear
def mill():
    lathe([(0, 0), (.15, 0), (.17, .06), (.1, .2), (.1, .3), (.17, .5), (.19, .68), (.14, .8), (.14, .84), (0, .84)], DARK, 'gloss', (0, -.08, .1), Y, n=22, top='#9a5f35'); lathe([(.145, 0), (.16, .02), (.16, .16), (.12, .2), (.12, .3), (.08, .3), (.07, .18), (0, .17)], STEEL, 'metal', (0, .75, .1), Y, n=22); lathe([(.175, .62), (.2, .64), (.2, .72), (.17, .74)], BRASS, 'metal', (0, -.08, .1), Y, n=22)
    tube([(0, -.1, .1), (0, -.2, .1), (.26, -.2, .16)], .025, BRASS, 'metal', n=7); ball(.06, RED, 'gloss', (.28, -.2, .22), n=10); grip(DARK); box(.09, .3, .09, DARK, at=(0, .42, -.12), bev=.03); [ball(.03, INK, at=(x, .3 + i * .05, .31), n=6) for i, x in enumerate((0, .05, -.04, .02))]
@gear
def popper():
    for i in range(8): x = -.175 + i * .05; box(.05, .5, .34, [RED, CREAM][i % 2], at=(x, .16, -.03), bev=.004, seg=1)
    [ball(.075, ['#fff6da', '#ffe39a'][i % 2], at=(-.14 + (i % 4) * .095, -.02 + (i // 4) * .12, .34), lump=.35, seed=i, n=9) for i in range(16)]
    lathe([(.1, 0), (.12, 0), (.12, .3), (.2, .52), (.215, .52), (.21, .55), (.18, .54), (.1, .3)], STEEL, 'metal', (0, .4, .12), Y, n=22); cyl(.1, .02, INK, at=(0, .66, .12), rot=Y, bev=0, n=14); box(.14, .3, .22, STEEL, 'metal', (0, -.2, -.03), bev=.04); box(.12, .3, .18, WOOD, at=(0, -.46, -.07), rot=(8, 0, 0), bev=.05); grip(WOOD); cyl(.075, .24, WOOD, at=(0, .46, -.07), rot=Y, n=12)
@gear
def skewer():
    [box(.075, 1.0, .06, '#e3bd84', at=(0, .1, z), rot=(r, 0, 0), bev=.02) for z, r in ((.06, 3), (.15, -3))]; tube(arc((0, .12, .15), .06, 0, 330, 10, 'yz'), .022, STEEL, 'metal', n=6); tube([(0, .4, .155), (0, 1.62, .155)], .02, '#e8c998', n=7); lathe([(.02, 0), (.022, 0), (0, .12)], STEEL, 'metal', (0, 1.6, .155), Y, n=7)
    for y, c, k in ((.72, RED, 0), (.9, SAGE, 1), (1.05, MUST, 0)): (ball(.075, c, 'gloss', (0, y, .155), n=12) if k == 0 else box(.12, .06, .12, c, 'gloss', (0, y, .095), bev=.02))
    tube([(math.cos(a) * .125, .2, .39 + math.sin(a) * .125) for a in [i * .3927 for i in range(16)]], .022, BRASS, 'metal', n=7, closed=True); cyl(.115, .012, '#bfe6f2', 'glass', (0, .194, .39), Y, bev=0, n=20); tube([(0, .2, .27), (0, .2, .18)], .025, BRASS, 'metal', n=7); box(.1, .42, .17, WOOD, at=(0, -.5, -.02), rot=(10, 0, 0), bev=.045); grip(WOOD); tube([(-.05, .5, .1), (-.08, .1, .12), (.08, .1, .12), (.05, .5, .1)], .012, PINK, n=5)
@gear
def corker():
    lathe([(0, 0), (.15, 0), (.16, .03), (.16, .36), (.09, .54), (.062, .6), (.062, .82), (.08, .83), (.08, .88), (.06, .89)], '#2f7a4b', 'gloss', (0, -.12, .1), Y, n=22); lathe([(.05, 0), (.06, .02), (.055, .1), (.09, .13), (.08, .22), (0, .24)], '#d9ad78', at=(0, .76, .1), rot=Y, n=16); lathe([(.163, .08), (.165, .09), (.165, .3), (.163, .31)], CREAM, at=(0, -.12, .1), rot=Y, n=22); [tube([(math.cos(a) * .07, .68, .1 + math.sin(a) * .07), (math.cos(a) * .1, .92, .1 + math.sin(a) * .1), (0, 1.02, .1)], .009, BRASS, 'metal', n=5) for a in (.8, 2.35, 3.9, 5.5)]
    box(.11, .34, .19, WOOD, at=(0, -.36, -.06), rot=(8, 0, 0), bev=.05); grip(WOOD); tube([(0, .02, .28), (0, .2, .31), (0, .34, .28)], .025, STEEL, 'metal', n=7); box(.07, .3, .06, WOOD, at=(0, .42, -.05), bev=.025)
@gear
def jammer():
    cyl(.1, 1, WOOD, at=(0, -.35, .12), rot=Y, n=14)
    for i, (c, l) in enumerate((('#a01832', RED), ('#e08a12', MUST), ('#5b3a8c', '#8d6bc0'))):
        a = i * 2.094 + 1.57; x, z = math.cos(a) * .185, .12 + math.sin(a) * .185; cyl(.13, .3, c, 'gloss', (x, .16, z), Y, bev=.03, n=16); cyl(.135, .07, l, at=(x, .44, z), rot=Y, bev=.015, n=16)
    cyl(.33, .05, BRASS, 'metal', (0, .1, .12), Y, n=24, bev=.015); lathe([(.09, 0), (.13, 0), (.15, .3), (.27, .52), (.29, .52), (.285, .55), (.24, .54), (.12, .28)], STEEL, 'metal', (0, .56, .12), Y, n=24); cyl(.12, .02, INK, at=(0, .82, .12), rot=Y, bev=0, n=16); grip(WOOD); cyl(.06, .28, WOOD, at=(0, -.62, .12), rot=Y, n=12); cyl(.07, .22, DARK, at=(0, .5, -.12), rot=(0, 0, 0), n=10)
@gear
def snapper():
    [box(.09, .62, .055, c, at=(0, .12, z), rot=(r, 0, 0), bev=.018) for z, r, c in ((.05, 3, '#e06a4f'), (.13, -3, '#e06a4f'))]; tube(arc((0, .02, .13), .06, 0, 330, 10, 'yz'), .02, STEEL, 'metal', n=6); tube([(-.055, .42, .12), (-.06, .0, .16), (0, -.1, .17), (.06, 0, .16), (.055, .42, .12)], .013, '#4a8fd0', n=6); box(.1, .13, .3, '#c0503a', at=(0, -.05, -.24), rot=(-14, 0, 0), bev=.04); box(.03, .04, .06, INK, at=(0, .4, .18), bev=.01)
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
def lunchtin(): box(.72, .44, .46, BLUE, 'gloss', bev=.09, seg=3); box(.74, .46, .06, STEEL, 'metal', (0, 0, .27), bev=.02); tube([(-.18, 0, .45), (-.16, 0, .58), (.16, 0, .58), (.18, 0, .45)], .03, STEEL, 'metal', n=6); [box(.09, .03, .12, BRASS, 'metal', (x, -.23, .24), bev=.01) for x in (-.2, .2)]; text('AMMO', .19, CREAM, (0, -.23, .13), deep=.012)
@gear
def plaster(): slab([(math.cos(rad(a)) * .16 + (.34 if -90 < a < 90 else -.34), math.sin(rad(a)) * .16) for a in range(-80, 280, 20)], .07, '#e9a97f', at=(0, 0, .3), rot=(90, 0, 35), bev=.025); box(.3, .02, .26, '#f7d9bf', at=(0, -.085, .17), rot=(0, 0, 0), bev=.008) if False else None; box(.26, .11, .26, '#fbeadb', at=(.02, -.035, .17), rot=(0, 0, 35), bev=.02)

if __name__ == '__main__':
    for n, f in G.items(): f(); done(n, ground=False, ao=.6, reach=.7)
    save('public/sunny/gear')
