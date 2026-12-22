"""What Sunny Side Down's arenas are built of: the same few pieces (a cell is 2 by 2, a storey 2 high: cubes) in six materials, and what stands
outside the walls. A wall is one side of a cell, facing -y; what is solid about it the game works out for itself (src/sunny/maps.ts).
blender -b -P tools/sunny/blend/arena.py   then: node tools/sunny/nav.mjs"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
clear(); random.seed(6)
CREAM, RED, MUST, SAGE, BLUE, INK, WHITE, WOOD, DARK, STEEL = '#fff1d6', '#e2412f', '#f7b52c', '#6fa35c', '#3a7fd0', '#2d2a32', '#fffaf0', '#d3a068', '#8a5a34', '#c3ccd4'
S, P, FAR = 2., {}, set()
def piece(theme, name, far=False):
    def w(f):
        P[f'{theme}_{name}'] = f
        if far: FAR.add(f'{theme}_{name}')
        return f
    return w
def tile(x, z, w, h, c, d=.05, e=.035, y=-.98, kind='matte'):
    """a raised stone on a wall: five faces, its edges cut back"""
    bm = bmesh.new(); a, b = w / 2, h / 2
    B = [bm.verts.new((x + s * a, y, z + b + t * b)) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; F = [bm.verts.new((x + s * (a - e), y - d, z + b + t * (b - e))) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    bm.faces.new(F); [bm.faces.new([B[i], B[(i + 1) % 4], F[(i + 1) % 4], F[i]]) for i in range(4)]
    put(bm, c, kind, angle=10)
def back(c, y=-.98):
    bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in ((-1, y, 0), (1, y, 0), (1, y, S), (-1, y, S))]); put(bm, c)
def courses(rows, cs, g=.03, seed=0, off=.5):
    """stones in rows; rows: how many to a row. Half a stone over in every other one"""
    r = random.Random(seed); h = S / len(rows)
    for i, n in enumerate(rows):
        w = 2 / n; xs = [(-1 + w * (k + .5), w) for k in range(n)] if i % 2 == 0 else [(-1 + w * .25, w / 2)] + [(-1 + w * (k + 1), w) for k in range(n - 1)] + [(1 - w * .25, w / 2)]
        for x, ww in xs: tile(x, i * h + g / 2, ww - g, h - g, r.choice(cs))
def flat(c, cs, n=2, g=.03, up=.03, seed=0):
    """what one walks on, on top of a wall: at 0, a hair proud of it"""
    r = random.Random(seed); w = 2 / n
    bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in ((-1, -1, .002), (1, -1, .002), (1, 1, .002), (-1, 1, .002))]); put(bm, c)
    for i in range(n):
        for j in range(n):
            x, y, a = -1 + w * (i + .5), -1 + w * (j + .5), w / 2 - g / 2; bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x + s * a, y + t * a, up)) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); put(bm, r.choice(cs))
def slabbed(c, edge, cs, n=2, seed=0):
    box(2, 2, .24, edge, at=(0, 0, -.26), bev=0); flat(c, cs, n, up=.02, seed=seed); cbox(2, 2, .26, (0, 0, -.26))
def planks(cs, beam, n=4, r=.02):
    w = 2 / n
    for i in range(n): box(2, w - .025, .1, cs[i % len(cs)], at=(0, -1 + w * (i + .5), -.1), bev=r, seg=1)
    box(2, 2, .02, cs[0], at=(0, 0, -.115), bev=0); [box(.2, 2, .16, beam, at=(x, 0, -.26), bev=0) for x in (-.7, .7)]; cbox(2, 2, .26, (0, 0, -.26))
def opening(post, course, bz=.62, tz=1.62, pw=.4):
    """a wall to shoot through: open to every side between two courses"""
    course(0, bz); course(tz, S - tz); [box(pw, pw, tz - bz, post, at=(a * (1 - pw / 2), b * (1 - pw / 2), bz), bev=0) for a in (-1, 1) for b in (-1, 1)]
    cbox(2, 2, bz); cbox(2, 2, S - tz, (0, 0, tz)); [cbox(pw, pw, tz - bz, (a * (1 - pw / 2), b * (1 - pw / 2), bz)) for a in (-1, 1) for b in (-1, 1)]
def steps(side, tread, cs=None, n=8):
    """stairs that go up towards +x; one bumps into a smooth slope"""
    for i in range(n):
        h = S * (i + 1) / n; x = -2 + 4 * (i + .5) / n; box(4 / n, 2, h - .06, side, at=(x, 0, 0), bev=0); box(4 / n + .06, 2.02, .09, (cs or [tread])[i % len(cs or [tread])], at=(x - .03, 0, h - .08), bev=.02, seg=1)
    chull([(-2, y, 0) for y in (-1, 1)] + [(2, y, S) for y in (-1, 1)] + [(2, y, 0) for y in (-1, 1)])
def rungs(rail, rung, r=.055, n=5, kind='matte', gap=.42):
    """leans on -y; the board behind it is only there to bump into"""
    [box(r * 2, r * 2, S + .02, rail, kind, (x, -.86, 0), bev=.015, seg=1) for x in (-gap, gap)]; [box(gap * 2, r * 1.5, r * 1.7, rung, kind, (0, -.86, (i + .5) * S / n), bev=.012, seg=1) for i in range(n)]
    cbox(1.0, .06, S, (0, -.97, 0))
def flag(c, z=.2, h=1.52):
    """an egg on a banner"""
    slab([(-.5, h), (.5, h), (.5, .28), (0, 0), (-.5, .28)], .03, c, at=(0, -1.045, z), rot=(90, 0, 0), bev=0); slab([(math.sin(a) * .27 * (1 - .13 * math.cos(a)), (.9) + math.cos(a) * .36) for a in [i * .3927 for i in range(16)]][::-1], .02, WHITE, at=(0, -1.075, z), rot=(90, 0, 0), bev=0); cyl(.045, 1.24, DARK, at=(-.62, -1.07, z + h), rot=(0, 90, 0), n=7, bev=0)
def flags(wall):
    def a(): wall(); flag(RED)
    def b(): wall(); flag(BLUE)
    return a, b

# ---- a castle on a beach ---------------------------------------------------------------------------------------------------------
SA = ['#f2cf8c', '#eec47d', '#f6d798', '#e9bd74']
def sandwall(seed=0): back('#c9964f'); courses([2, 2, 2], SA, .05, seed)
piece('sand', 'wall')(lambda: sandwall(1))
@piece('sand', 'wall2')
def _(): sandwall(5); [ball(.13, c, at=(x, -1.02, z), sc=(1, .5, 1), n=8) for x, z, c in ((-.5, 1.1, '#f59b8b'), (.45, 1.55, '#fff4e4'))]; lathe([(.0, 0), (.16, .02), (.02, .3)], '#7fc6c9', at=(.35, -1.0, .35), rot=(90, 0, 0), n=5)
for n, f in zip(('flagA', 'flagB'), flags(lambda: sandwall(2))): piece('sand', n)(f)
piece('sand', 'cap')(lambda: flat('#cf9e58', ['#f8dca2', '#f5d596', '#fae2ae'], 2, .05))
piece('sand', 'slab')(lambda: planks(['#c99b6c', '#b98a5c', '#d4a878'], '#7d5636', 4))
@piece('sand', 'ramp')
def _(): steps('#e6b96f', '#f8dca2', n=8)
@piece('sand', 'half')
def _(): box(2, 2, .64, '#eec47d', bev=.05, seg=1); [box(.9, .9, .18, c, at=(a * .52, b * .52, .64), bev=.05, seg=1) for a, b, c in ((-1, -1, SA[0]), (1, -1, SA[2]), (1, 1, SA[0]), (-1, 1, SA[2]))]; cbox(2, 2, .82)
piece('sand', 'window')(lambda: opening('#e2b063', lambda z, h: box(2, 2, h, SA[0] if z < 1 else SA[2], at=(0, 0, z), bev=.04, seg=1)))
@piece('sand', 'pillar')
def _(): box(1.0, 1.0, .35, SA[3], bev=.04, seg=1); cyl(.4, S - .7, SA[0], at=(0, 0, .35), r2=.36, n=12, bev=0); box(1.0, 1.0, .35, SA[2], at=(0, 0, S - .35), bev=.04, seg=1); ccyl(.42, S, n=8)
@piece('sand', 'crate')
def _(): box(1.7, 1.2, .95, '#2fa7b8', bev=.07); box(1.76, 1.26, .3, WHITE, at=(0, 0, .95), bev=.08); box(.5, .06, .14, MUST, at=(0, -.62, .82), bev=.02); cbox(1.7, 1.25, 1.25)
@piece('sand', 'barrel')
def _(): lathe([(0, 0), (.58, 0), (.8, 1.3), (.86, 1.3), (.86, 1.42), (.72, 1.42), (.7, 1.2), (0, 1.2)], RED, 'gloss', n=18); tube(arc((0, 0, 1.35), .84, 10, 170, 10), .035, WHITE, n=5); ball(.62, SA[1], at=(0, 0, 1.15), sc=(1, 1, .5), n=12); ccyl(.8, 1.45, n=10)
@piece('sand', 'deco')
def _(): cyl(.06, 2.9, WHITE, n=8, bev=0); [slab([(0, 0)] + [(math.cos(rad(a)) * 1.5, math.sin(rad(a)) * 1.5) for a in (i * 45, i * 45 + 22.5, i * 45 + 45)], .04, [RED, WHITE][i % 2], at=(0, 0, 2.5), bev=0) for i in range(8)]; lathe([(1.5, 2.5), (.8, 2.82), (0, 2.95)], WHITE, n=8); lathe([(.0, 0), (.5, 0), (.0, .3)], SA[1], n=10); ccyl(.12, 2.5, n=6)
piece('sand', 'ladder')(lambda: rungs('#e9c48b', '#fbecd0', .06))
@piece('sand', 'palm', True)
def _(): palm()
def palm():
    pts = [(.0, 0, 0), (.12, 0, .8), (.34, 0, 1.6), (.7, 0, 2.4)]; tube(pts, [.17, .13, .11, .09], '#b98350', n=7)
    for i in range(8): a = i * .785; c, s = math.cos(a), math.sin(a); bm = bmesh.new(); L = []
    for i in range(8):
        a = i * .785 + .2; c, s = math.cos(a), math.sin(a); bm = bmesh.new(); prev = None
        for t, w, z in ((0, .06, 0), (.45, .2, .16), (.9, .17, .02), (1.3, .02, -.4)):
            q = [bm.verts.new((.7 + c * t - s * w * k, s * t + c * w * k, 2.42 + z - abs(k) * .05)) for k in (-1, 0, 1)]
            if prev: [bm.faces.new([prev[k], q[k], q[k + 1], prev[k + 1]]) for k in (0, 1)]; [bm.faces.new([prev[k + 1], q[k + 1], q[k], prev[k]]) for k in (0, 1)] if False else None
            prev = q
        g = bmesh.ops.duplicate(bm, geom=list(bm.faces)); bmesh.ops.reverse_faces(bm, faces=[f for f in g['geom'] if isinstance(f, bmesh.types.BMFace)]); put(bm, ['#4fa04c', '#63b558'][i % 2], angle=20)
    [ball(.11, '#8a5a34', at=(.7 + math.cos(i * 2) * .14, math.sin(i * 2) * .14, 2.32), n=7) for i in range(3)]
@piece('sand', 'shell', True)
def _(): [ball(.5, ['#ffd9c9', '#f7a58f'][i % 2], at=(math.sin(rad(a)) * .42, 0, math.cos(rad(a)) * .42 + .1), rot=(0, a, 0), sc=(.3, .3, 1), n=8) for i, a in enumerate(range(-60, 61, 24))]
@piece('sand', 'bucket', True)
def _(): lathe([(0, 0), (.5, 0), (.72, 1.2), (.78, 1.2), (.78, 1.3), (.66, 1.3), (.64, 1.1), (0, 1.1)], BLUE, 'gloss', n=20); lathe([(.61, .55), (.64, .6), (.67, .75), (.66, .8)], MUST, n=20); tube(arc((0, 0, 1.25), .76, 15, 165, 12), .035, WHITE, n=5)
@piece('sand', 'rock', True)
def _(): ball(1, '#b9a58c', sc=(1.2, 1, .8), lump=.5, n=9)

# ---- roofs at the end of the day ----------------------------------------------------------------------------------------------------
BR = ['#c65f48', '#b8533f', '#d26d52', '#bd5a44']
def brick(seed=0): back('#e6cdb4'); courses([2, 2, 2, 2], BR, .04, seed)
piece('brick', 'wall')(lambda: brick(1))
@piece('brick', 'wall2')
def _(): brick(3); box(1.16, .14, 1.2, WHITE, at=(0, -1.0, .5), bev=0); box(.94, .06, .98, '#7fc3e6', 'gloss', (0, -1.07, .61), bev=0); box(.94, .05, .07, WHITE, at=(0, -1.1, 1.06), bev=0); box(.07, .05, .98, WHITE, at=(0, -1.1, .61), bev=0); box(1.36, .3, .12, '#f4e3cb', at=(0, -1.06, .4), bev=0)
for n, f in zip(('flagA', 'flagB'), flags(lambda: brick(2))): piece('brick', n)(f)
piece('brick', 'cap')(lambda: flat('#6d7484', ['#8d95a6', '#959dae', '#868e9f'], 1, .05))
piece('brick', 'slab')(lambda: planks(['#dca96e', '#cf9a5e', '#e4b57c'], '#7a4d30', 4))
@piece('brick', 'ramp')
def _(): steps('#8f5a3a', '#e8bd86', n=9)
@piece('brick', 'half')
def _(): box(1.9, 1.9, .66, BR[1], bev=0); [box(1.94, 1.94, .04, '#e6cdb4', at=(0, 0, z), bev=0) for z in (.2, .43)]; box(2, 2, .16, '#f4e3cb', at=(0, 0, .66), bev=.03, seg=1); cbox(2, 2, .82)
piece('brick', 'window')(lambda: opening('#f4e3cb', lambda z, h: (box(1.94, 1.94, h - .12, BR[0], at=(0, 0, z + (.12 if z > 1 else 0)), bev=0), box(2, 2, .14, '#f4e3cb', at=(0, 0, z + h - .14 if z < 1 else z), bev=.02, seg=1))))
@piece('brick', 'pillar')
def _(): box(.5, .5, S, '#4a5568', bev=.03, seg=1); [box(.72, .72, .14, '#5d6a80', at=(0, 0, z), bev=.02, seg=1) for z in (0, S - .14)]; cbox(.55, .55, S)
@piece('brick', 'crate')
def _(): box(1.6, 1.4, 1.2, '#dfe4ea', bev=.05, seg=1); cyl(.5, .05, '#5d6a80', at=(0, 0, 1.2), n=16, bev=0); [box(.84, .09, .03, '#dfe4ea', at=(0, 0, 1.25), rot=(0, 0, a), bev=0) for a in (0, 60, 120)]; [box(1.3, .03, .06, '#9aa5b4', at=(0, -.71, .2 + i * .16), bev=0) for i in range(6)]; cbox(1.6, 1.4, 1.25)
@piece('brick', 'barrel')
def _(): cyl(.62, 1.15, '#4f9d8c', r2=.7, n=16, bev=0); [lathe([(.66 + z * .06, z), (.72 + z * .06, z + .05), (.66 + z * .06, z + .1)], '#3f8576', n=16) for z in (.2, .7)]; lathe([(.76, 1.15), (.74, 1.25), (.3, 1.38), (0, 1.4)], '#3f8576', n=16); tube(arc((0, 0, 1.36), .14, 0, 180, 6), .03, INK, n=5); ccyl(.74, 1.4, n=10)
@piece('brick', 'deco')
def _(): box(1.1, 1.1, .7, '#a8683f', bev=.04, seg=1); [ball(r, c, at=(x, y, z), lump=.15, n=9) for r, c, x, y, z in ((.62, '#5f9d55', 0, 0, 1.25), (.45, '#74b465', .25, .1, 1.75), (.4, '#5f9d55', -.25, -.1, 1.65))]; cbox(1.1, 1.1, 1.9)
piece('brick', 'ladder')(lambda: rungs('#39404f', '#4c5568', .04, 6))
@piece('brick', 'house', True)
def _():
    c = random.choice(BR); box(3, 3, 4.6, BR[0], bev=0); slab([(-1.7, 0), (1.7, 0), (0, 1.5)], 3.3, '#5d6884', at=(0, 1.65, 4.6), rot=(90, 0, 0), bev=0); box(.5, .5, 1.6, BR[1], at=(.9, .6, 5), bev=0); box(.62, .62, .14, '#f4e3cb', at=(.9, .6, 6.6), bev=0)
    for a in (0, 90, 180, 270):
        m = M((0, 0, 0), (0, 0, a)); [box(.6, .05, .85, ['#ffdf8f', '#7f93b8'][(i + j + a // 90) % 2], 'glow' if (i + j + a // 90) % 2 == 0 else 'matte', tuple(m @ Vector((x, -1.51, z))), (0, 0, a), bev=0) for i, x in enumerate((-.8, .8)) for j, z in enumerate((1, 2.9))]
@piece('brick', 'tower', True)
def _(): box(2, 2, 7, '#8b86b4', bev=0); box(1.3, 1.3, 1.6, '#9a94c2', at=(0, 0, 7), bev=0); [box(.26, .02, .3, '#ffdf8f', 'glow', (-.6 + (i % 4) * .4, -1.01, .8 + (i // 4) * .75), bev=0) for i in range(32) if i * 7 % 5 != 1]; [box(.02, .26, .3, '#ffdf8f', 'glow', (1.01, -.6 + (i % 4) * .4, .8 + (i // 4) * .75), bev=0) for i in range(32) if i * 3 % 5 != 1]

# ---- a temple the jungle has had for a while ------------------------------------------------------------------------------------------
ST = ['#b9bda6', '#aab09a', '#c6c9b2', '#b1b69c']
def stone(seed=0, m=True):
    back('#6f7a62'); courses([1, 2], ST, .06, seed)
    if m: r = random.Random(seed); [ball(.24 + r.random() * .16, ['#7fb04e', '#6a9c44'][i % 2], at=(-.9 + r.random() * 1.8, -.98, S - .05 - (i % 3) * .1), sc=(1.3, .3, .55), n=7) for i in range(4)]
piece('ruin', 'wall')(lambda: stone(1))
@piece('ruin', 'wall2')
def _():
    stone(4, False); cyl(.62, .1, '#d2d5bf', at=(0, -.98, 1.0), rot=(90, 0, 0), n=16, bev=.02); slab([(math.sin(a) * .26 * (1 - .13 * math.cos(a)), math.cos(a) * .36) for a in [i * .3927 for i in range(16)]][::-1], .05, '#8f977e', at=(0, -1.075, 1.0), rot=(90, 0, 0), bev=0); [tube([(x, -1.05, 2), (x + .05, -1.08, 1.6 - i * .2), (x - .04, -1.06, 1.2 - i * .3)], .035, '#5f9440', n=5) for i, x in enumerate((-.8, .75))]
for n, f in zip(('flagA', 'flagB'), flags(lambda: stone(2))): piece('ruin', n)(f)
@piece('ruin', 'cap')
def _(): flat('#7b8a60', ['#c9ccb6', '#bfc3aa', '#d2d5c0'], 2, .07); [ball(.2, '#7fb04e', at=p, sc=(1.3, 1, .16), n=7) for p in ((-.9, .7, .02), (.6, -.9, .02))]
piece('ruin', 'slab')(lambda: slabbed('#7b8a60', '#a2a78f', ['#c9ccb6', '#bfc3aa'], 2))
@piece('ruin', 'ramp')
def _(): steps('#9ea48b', '#cdd0ba', n=7)
@piece('ruin', 'half')
def _(): box(1.96, 1.96, .44, ST[1], bev=.05, seg=1); box(1.7, 1.8, .38, ST[2], at=(.08, 0, .45), rot=(0, 0, 3), bev=.06, seg=1); ball(.42, '#7fb04e', at=(-.5, -.5, .82), sc=(1.3, 1, .16), n=8); cbox(2, 2, .82)
piece('ruin', 'window')(lambda: opening(ST[3], lambda z, h: box(2, 2, h, ST[0] if z < 1 else ST[2], at=(0, 0, z), bev=.05, seg=1)))
@piece('ruin', 'pillar')
def _(): box(1.0, 1.0, .3, ST[1], bev=.04, seg=1); [cyl(.42, .68, ST[i % 3], at=(0, 0, .3 + i * .7), n=10, bev=.04) for i in range(2)]; box(1.0, 1.0, .3, ST[2], at=(0, 0, S - .3), bev=.04, seg=1); ccyl(.45, S, n=8)
@piece('ruin', 'crate')
def _(): box(1.5, 1.5, 1.3, '#a9743f', bev=.03, seg=1); [box(1.56, .2, .2, '#c98f55', at=(0, s * .68, z), bev=.02, seg=1) for s in (-1, 1) for z in (0, 1.1)]; [box(.2, 1.56, .2, '#c98f55', at=(s * .68, 0, z), bev=.02, seg=1) for s in (-1, 1) for z in (0, 1.1)]; cbox(1.5, 1.5, 1.3)
@piece('ruin', 'barrel')
def _(): lathe([(0, 0), (.42, 0), (.78, .6), (.7, 1.1), (.42, 1.3), (.5, 1.45), (.4, 1.45), (.36, 1.3), (0, 1.28)], '#d47c4e', n=16); lathe([(.79, .55), (.8, .6), (.79, .72)], WHITE, n=16); ccyl(.74, 1.42, n=10)
@piece('ruin', 'deco')
def _():
    for i in range(9): a = i * .698; c, s = math.cos(a), math.sin(a); tube([(0, 0, .1), (c * .5, s * .5, 1.0 + (i % 2) * .3), (c * 1.05, s * 1.05, .75 + (i % 2) * .2)], [.05, .17, .02], ['#5fa347', '#78ba57'][i % 2], n=5, flat=.25)
piece('ruin', 'ladder')(lambda: rungs('#8aa24c', '#c9a15f', .06))
@piece('ruin', 'tree', True)
def _(): tube([(0, 0, 0), (.1, 0, 1.4), (0, .1, 2.6)], [.34, .22, .16], '#8a6240', n=7); [ball(r, c, at=p, sc=(1, 1, .75), lump=.2, n=9) for r, c, p in ((1.3, '#4f9447', (0, 0, 3.1)), (.95, '#64ab52', (.8, .3, 3.6)), (.9, '#5aa04d', (-.75, -.3, 3.5)), (.8, '#7abd5f', (0, .1, 4.1)))]
piece('ruin', 'palm', True)(lambda: palm())
@piece('ruin', 'peak', True)
def _(): lathe([(3, 0), (2.2, 1.4), (1.1, 3.2), (.35, 4.4), (0, 4.6)], '#6fa58a', n=9, top='#a9cdb8')

# ---- a harbour ------------------------------------------------------------------------------------------------------------------------
def concrete(seed=0): back('#8f99a3'); courses([1, 1], ['#c5ccd2', '#bcc4cb'], .05, seed); [tile(-.75 + i * .5, S - .27, .48, .24, [MUST, INK][i % 2], .07, .01) for i in range(4)]
piece('dock', 'wall')(lambda: concrete(1))
@piece('dock', 'wall2')
def _(): concrete(2); cyl(.42, .2, INK, at=(0, -.98, .8), rot=(90, 0, 0), n=14, bev=.05); cyl(.2, .22, '#6a737d', at=(0, -.98, .8), rot=(90, 0, 0), n=12, bev=0)
for n, f in zip(('flagA', 'flagB'), flags(lambda: concrete(3))): piece('dock', n)(f)
def container(c, d, e):
    def f(): back(d); [tile(-.89 + i * .2225, .16, .15, S - .32, c, .07, .03) for i in range(9)]; tile(0, 0, 2, .16, e, .09, .01); tile(0, S - .16, 2, .16, e, .09, .01)
    return f
for n, c in (('c1', ('#e4523c', '#a83324', '#c24130')), ('c2', ('#2f86d4', '#1f5f9c', '#2873b8')), ('c3', ('#f3b32e', '#bd8216', '#d89a20')), ('c4', ('#35a37a', '#22745a', '#2c8a68'))): piece('dock', n)(container(*c))
piece('dock', 'cap')(lambda: flat('#7e8993', ['#aeb8c1', '#b8c1c9'], 2, .04))
@piece('dock', 'slab')
def _(): box(2, 2, .1, '#8b96a1', at=(0, 0, -.1), bev=0); [box(2, .12, .03, '#a7b2bc', at=(0, -.85 + i * .34, 0), bev=0) for i in range(6)]; [box(.16, 2, .16, MUST, at=(x, 0, -.26), bev=0) for x in (-.92, .92)]; cbox(2, 2, .26, (0, 0, -.26))
@piece('dock', 'ramp')
def _(): steps('#7e8993', '#c9d1d8', n=8); [box(4.42, .08, .16, MUST, at=(0, s * .98, 1.0), rot=(0, -26.57, 0), bev=0) for s in (-1, 1)]
@piece('dock', 'half')
def _(): [box(.98, .94, .4, ['#d8c79c', '#cbb98c'][(i + j + k) % 2], at=(-.5 + i, -.5 + j, k * .4), bev=.13, seg=2) for i in range(2) for j in range(2) for k in range(2)]; cbox(2, 2, .8)
piece('dock', 'window')(lambda: opening(MUST, lambda z, h: box(2, 2, h, '#c5ccd2', at=(0, 0, z), bev=.03, seg=1)))
@piece('dock', 'pillar')
def _():
    [box(.16, .16, S, '#f07a2b', at=(a * .36, b * .36, 0), bev=0) for a in (-1, 1) for b in (-1, 1)]; [box(.88, .1, .1, '#d8631c', at=(0, s * .36, z), bev=0) for s in (-1, 1) for z in (.02, .95, 1.88)]; [box(.1, .88, .1, '#d8631c', at=(s * .36, 0, z), bev=0) for s in (-1, 1) for z in (.02, .95, 1.88)]; [box(.07, .07, 1.13, '#d8631c', at=(-.36, s * .36, z), rot=(0, 39, 0), bev=0) for s in (-1, 1) for z in (.05, .98)]; cbox(.88, .88, S)
@piece('dock', 'crate')
def _(): [box(1.6, .26, .12, '#a9743f', at=(0, y, 0), bev=0) for y in (-.6, 0, .6)]; box(1.5, 1.5, 1.2, '#dcae70', at=(0, 0, .12), bev=.03, seg=1); [box(1.54, .18, 1.24, '#c08a4c', at=(0, y, .11), bev=0) for y in (-.62, .62)]; cbox(1.55, 1.55, 1.32)
@piece('dock', 'barrel')
def _(): cyl(.62, 1.4, '#2f86d4', 'gloss', n=16, bev=.03); [lathe([(.62, z), (.67, z + .04), (.62, z + .08)], '#1f5f9c', n=16) for z in (.42, .92)]; cyl(.09, .04, INK, at=(.3, 0, 1.4), n=8, bev=0); ccyl(.64, 1.4, n=10)
@piece('dock', 'deco')
def _(): cyl(.28, .3, INK, n=10, bev=.03); cyl(.08, 3.6, '#5d6a78', n=8, bev=0); tube([(0, 0, 3.55), (0, -.4, 3.75), (0, -.8, 3.7)], .06, '#5d6a78', n=6); box(.34, .6, .14, WHITE, at=(0, -.95, 3.56), bev=.03, seg=1); box(.24, .46, .04, '#fff0b8', 'glow', (0, -.95, 3.52), bev=0); ccyl(.2, 3.4, n=6)
piece('dock', 'ladder')(lambda: rungs(MUST, '#d89a20', .045, 6))
@piece('dock', 'ship', True)
def _():
    slab([(-5, -1.3), (4, -1.3), (6, 0), (4, 1.3), (-5, 1.3)], 1.5, '#c43b31', at=(0, 0, -.7), bev=0); slab([(-5.05, -1.35), (4, -1.35), (6.1, 0), (4, 1.35), (-5.05, 1.35)], .25, WHITE, at=(0, 0, .8), bev=0); box(1.4, 2, 1.8, WHITE, at=(-4, 0, 1), bev=0); box(1.5, 2.1, .35, '#3b4a5c', at=(-4, 0, 2), bev=0); cyl(.35, .9, MUST, at=(-4.2, 0, 2.8), n=10, bev=0)
    [box(1.4, .75, .7, ['#e4523c', '#2f86d4', '#f3b32e', '#35a37a'][(i * 3 + j + k * 2) % 4], at=(-2.2 + i * 1.5, -.8 + j * .8, 1.05 + k * .72), bev=0) for i in range(4) for j in range(3) for k in range(2 if (i + j) % 3 else 3)]
@piece('dock', 'buoy', True)
def _(): lathe([(0, -.2), (.5, -.1), (.55, .2), (.2, .4), (.12, 1.2), (0, 1.2)], RED, 'gloss', n=10); ball(.14, '#fff0b8', 'glow', (0, 0, 1.3), n=8)
@piece('dock', 'light', True)
def _(): ball(2.2, '#a2a8a0', sc=(1.3, 1.2, .35), lump=.4, n=10); [cyl(.95 - i * .08, 1.2, [WHITE, RED][i % 2], at=(0, 0, .5 + i * 1.2), r2=.87 - i * .08, n=14, bev=0) for i in range(5)]; cyl(.85, .12, INK, at=(0, 0, 6.5), n=14, bev=0); cyl(.4, .7, '#fff0b8', 'glow', (0, 0, 6.6), n=10, bev=0); lathe([(.6, 7.3), (0, 7.9)], RED, n=12)

def railcol(h=.62, t=.4): cbox(2, t, h, (0, -1 + t / 2, 0))

# ---- a fort built after a week of snow -----------------------------------------------------------------------------------------------
IC, SN = ['#8fcbee', '#a3d7f4', '#7fbfe6', '#b4e1f8'], '#f8fcff'
def snowy(z=1.9, n=5, seed=0): r = random.Random(seed); [ball(.2 + r.random() * .1, SN, at=(-.86 + i * .43, -.99, z), sc=(1.4, .4, .6), n=8) for i in range(n)]
def ice(seed=0, top=True): back('#5a9fd0'); courses([2, 2], IC, .05, seed); (snowy(seed=seed) if top else None)
piece('ice', 'wall')(lambda: ice(1))
@piece('ice', 'wall2')
def _(): ice(4); [lathe([(.09 - (i % 3) * .015, 0), (0, -.34 - (i * 7 % 4) * .1)], '#d9f3ff', 'gloss', (-.75 + i * .3, -1.03, 1.86), n=6) for i in range(6)]
for n, f in zip(('flagA', 'flagB'), flags(lambda: ice(2, False))): piece('ice', n)(f)
piece('ice', 'cap')(lambda: flat('#d3eaf8', [SN, '#eef8ff', '#f4fbff'], 2, .02))
piece('ice', 'slab')(lambda: planks(['#c98f5e', '#bd8353', '#d49b69'], '#7a4a2c', 4))
@piece('ice', 'ramp')
def _(): steps('#6fb2dd', SN, n=8)
@piece('ice', 'half')
def _(): [box(.96, .96, .7, IC[(i + j) % 4], at=(-.5 + i, -.5 + j, 0), bev=.05, seg=1) for i in range(2) for j in range(2)]; box(1.96, 1.96, .13, SN, at=(0, 0, .7), bev=.05, seg=2); cbox(2, 2, .82)
piece('ice', 'window')(lambda: opening(IC[3], lambda z, h: (box(2, 2, h - .1, IC[0] if z < 1 else IC[1], at=(0, 0, z), bev=.04, seg=1), box(2.02, 2.02, .12, SN, at=(0, 0, z + h - .12), bev=.04, seg=1))))
@piece('ice', 'pillar')
def _():
    cyl(.34, S, '#ffffff', 'gloss', n=16, bev=0)
    for q in range(2): tube([(math.cos(t * .5 + q * math.pi) * .3, math.sin(t * .5 + q * math.pi) * .3, .14 + t * .072) for t in range(25)], .1, RED, 'gloss', n=6)
    [cyl(.5, .16, SN, at=(0, 0, z), n=16, bev=.05) for z in (0, S - .16)]; ccyl(.42, S, n=8)
def gift(c, r):
    def f(): box(1.5, 1.5, 1.12, c, bev=.04, seg=1); box(1.6, 1.6, .24, c, at=(0, 0, 1.06), bev=.04, seg=1); [box(*q, 1.33, r, bev=.01, seg=1) for q in ((.3, 1.63), (1.63, .3))]; [ball(.24, r, at=(x, 0, 1.44), sc=(1.1, .55, .75), n=10) for x in (-.22, .22)]; cbox(1.55, 1.55, 1.3)
    return f
piece('ice', 'crate')(gift('#e2412f', '#ffd23c')); 
@piece('ice', 'barrel')
def _(): ball(.64, SN, at=(0, 0, .42), n=16); ball(.42, SN, at=(0, 0, 1.02), n=14); ball(.29, SN, at=(0, 0, 1.45), n=14); [ball(.04, INK, at=(x, -.265, 1.52), n=6) for x in (-.1, .1)]; lathe([(.06, 0), (0, .32)], '#ff8a1c', at=(0, -.26, 1.45), rot=(90, 0, 0), n=7); [ball(.045, INK, at=(0, -.41, z), n=6) for z in (.95, 1.12)]; tube([(math.cos(i * .6) * .31, math.sin(i * .6) * .31, 1.26) for i in range(11)], .07, RED, n=6); ccyl(.6, 1.6, n=10)
def fir(h=1., lights=True):
    cyl(.16, .7, '#7a4a2c', n=7, bev=0)
    for i, (r, z, u) in enumerate(((1.0, .5, 1.25), (.8, 1.2, 1.1), (.56, 1.85, 1.0))): lathe([(0, z + .1), (r, z), (r * .5, z + u * .52), (0, z + u)], ['#2f8a5a', '#379a66', '#2f8a5a'][i], n=9); lathe([(r * .47, z + u * .56), (r * .3, z + u * .75), (0, z + u + .03)], SN, n=9)
    if lights: [ball(.075, [RED, MUST, BLUE][i % 3], 'glow', (math.cos(i * 2.1) * r, math.sin(i * 2.1) * r, z), n=6) for i, (r, z) in enumerate([(.93, .62), (.86, .72), (.9, .66), (.74, 1.3), (.7, 1.38), (.72, 1.34), (.5, 1.96), (.46, 2.04)])]; ball(.14, MUST, 'glow', (0, 0, 2.95), n=6)
@piece('ice', 'deco')
def _(): fir(); ccyl(.55, 2.2, n=8)
piece('ice', 'ladder')(lambda: rungs('#ffffff', RED, .06, 6, 'gloss'))
@piece('ice', 'rail')
def _(): [box(.94, .4, .48, IC[i], at=(-.5 + i, -.8, 0), bev=.05, seg=1) for i in (0, 1)]; box(2, .46, .14, SN, at=(0, -.8, .48), bev=.05, seg=2); railcol()
piece('ice', 'fir', True)(lambda: fir(lights=False))
@piece('ice', 'hill', True)
def _(): lathe([(3, 0), (2.3, 1.0), (1.3, 2.5), (.5, 3.7), (0, 4.0)], '#c2dcee', n=9, top=SN)
@piece('ice', 'cabin', True)
def _(): box(3, 2.4, 1.7, '#8d5636', bev=0); slab([(-1.8, 0), (1.8, 0), (0, 1.4)], 2.9, SN, at=(0, 1.45, 1.7), rot=(90, 0, 0), bev=.05); box(.5, .5, 1.3, '#a45a4a', at=(.8, .3, 2.1), bev=0); [box(.55, .05, .6, '#ffdf8f', 'glow', (x, -1.21, .7), bev=0) for x in (-.85, .85)]; [box(.05, .55, .6, '#ffdf8f', 'glow', (x, 0, .7), bev=0) for x in (-1.51, 1.51)]; box(.6, .06, 1.1, '#c98f55', at=(0, -1.21, 0), bev=0)

# ---- the moon, which is cheese after all ----------------------------------------------------------------------------------------------
CH = ['#ffcf4a', '#ffc736', '#ffd65e']
def hole(x, z, r): cyl(r, .03, '#e09a1c', at=(x, -.985, z), rot=(90, 0, 0), n=14, bev=0); cyl(r * .8, .04, '#b8730f', at=(x + r * .08, -.985, z + r * .08), rot=(90, 0, 0), n=14, bev=0)
def cheese(h=()): back('#e0a024'); tile(0, .01, 1.99, S - .3, CH[0], .02, .03); tile(0, S - .27, 1.99, .26, '#e2412f', .1, .03, kind='gloss'); [hole(*q) for q in h]
piece('moon', 'wall')(lambda: cheese(((-.5, 1.32, .25), (.45, .85, .36), (-.45, .45, .18))))
piece('moon', 'wall2')(lambda: cheese(((.5, 1.36, .22), (-.4, 1.0, .4), (.55, .55, .2), (-.1, .3, .13))))
for n, f in zip(('flagA', 'flagB'), flags(lambda: cheese(((.8, .5, .14),)))): piece('moon', n)(f)
@piece('moon', 'cap')
def _(): flat('#eab53a', ['#ffe08a', '#ffdc7c'], 1, .02); [lathe([(r * 1.25, .02), (r, .055), (r * .8, .03), (0, .025)], '#f0bf4c', at=(x, y, 0), n=12) for x, y, r in ((-.4, .35, .34), (.5, -.5, .22))]
@piece('moon', 'slab')
def _(): box(2, 2, .12, '#dfe6ee', at=(0, 0, -.12), bev=0); [box(.9, .9, .025, '#f2f6fa', at=(x, y, 0), bev=0) for x in (-.48, .48) for y in (-.48, .48)]; [box(2, .14, .14, '#6b7c94', at=(0, y, -.26), bev=0) for y in (-.8, .8)]; cbox(2, 2, .26, (0, 0, -.26))
@piece('moon', 'ramp')
def _(): steps('#8a99ae', '#eef3f8', n=8); [box(4.42, .08, .14, '#ff8a1c', at=(0, s * .98, 1.0), rot=(0, -26.57, 0), bev=0) for s in (-1, 1)]
@piece('moon', 'half')
def _(): slab([(-.98, 0), (.98, 0), (.98, .86), (-.98, .74)], 1.9, CH[2], at=(0, .95, 0), rot=(90, 0, 0), bev=.06); [cyl(r, .03, '#c5851a', at=(x, y, z), rot=(90, 0, 0), n=12, bev=0) for x, y, z, r in ((-.4, -.955, .36, .2), (.45, -.955, .55, .14), (.3, .965, .36, .22), (-.5, .965, .5, .12))]; cbox(2, 2, .8)
piece('moon', 'window')(lambda: opening('#8a99ae', lambda z, h: box(2, 2, h, '#eef3f8' if z < 1 else '#dfe6ee', at=(0, 0, z), bev=.05, seg=1)))
@piece('moon', 'pillar')
def _(): cyl(.22, S, '#eef3f8', n=12, bev=0); [cyl(.27, .2, '#ff8a1c', at=(0, 0, z), n=12, bev=0) for z in (.55, 1.35)]; [cyl(.48, .16, '#8a99ae', at=(0, 0, z), n=12, bev=.03) for z in (0, S - .16)]; ccyl(.32, S, n=8)
@piece('moon', 'crate')
def _(): box(1.5, 1.5, 1.3, '#eef3f8', bev=.1, seg=2); [box(1.54, .24, 1.0, '#2f86d4', at=(0, 0, .15), bev=.03, seg=1), box(.24, 1.54, 1.0, '#2f86d4', at=(0, 0, .15), bev=.03, seg=1)]; cbox(1.5, 1.5, 1.3)
@piece('moon', 'barrel')
def _(): cyl(.6, 1.5, '#ff8a1c', 'gloss', n=16, bev=.12); [cyl(.62, .1, '#eef3f8', at=(0, 0, z), n=16, bev=0) for z in (.35, 1.0)]; cyl(.14, .16, '#6b7c94', at=(0, 0, 1.5), n=8, bev=0); ccyl(.62, 1.6, n=10)
@piece('moon', 'deco')
def _(): cyl(.5, .2, '#6b7c94', n=10, bev=.04); cyl(.08, 2.2, '#dfe6ee', n=8, bev=0); lathe([(0, 0), (.6, .16), (.95, .5), (.9, .52), (.55, .22), (0, .08)], '#eef3f8', at=(0, 0, 2.15), rot=(38, 0, 25), n=16); ball(.09, RED, 'glow', (.18, -.38, 2.68), n=7); ccyl(.3, 2.2, n=6)
piece('moon', 'ladder')(lambda: rungs('#dfe6ee', '#ff8a1c', .045, 6))
@piece('moon', 'rail')
def _(): [box(.09, .09, .56, '#dfe6ee', at=(x, -.9, 0), bev=0) for x in (-.95, 0, .95)]; box(2, .08, .3, '#eef3f8', at=(0, -.9, .14), bev=0); box(2, .13, .1, '#ff8a1c', at=(0, -.9, .53), bev=0); railcol(.62, .2)
@piece('moon', 'lump', True)
def _(): ball(1, '#f3bd3c', sc=(1.3, 1, .7), lump=.35, n=9)
@piece('moon', 'rocket', True)
def _(): lathe([(.0, .5), (.55, .5), (.8, 1.6), (.72, 3.0), (.35, 4.0), (0, 4.4)], '#f7f9fb', 'gloss', n=16); lathe([(.57, 3.35), (.35, 4.0), (0, 4.42)], RED, 'gloss', n=16); cyl(.27, .1, '#2f86d4', 'gloss', (0, -.78, 2.4), (90, 0, 0), n=14); [slab([(.5, 1.7), (1.35, .6), (1.35, 0), (.5, .75)], .1, RED, at=(math.sin(rad(a)) * .05, -math.cos(rad(a)) * .05, 0), rot=(90, 0, a), bev=.01) for a in (0, 120, 240)]

# ---- a birthday cake somebody left on the table -----------------------------------------------------------------------------------------
SP, CRM, PINK, CHOC, MINT, JAMC = ['#f4c983', '#eebd70', '#f8d497'], '#fff4e2', '#ff9cc0', '#74432a', '#86e3c4', '#d9345c'
SPR = ['#ff5b8a', '#ffd23c', '#5bc8f2', '#8ad65a', '#ffffff', '#b57bf0']
def drips(seed=0, c=PINK, z=2.):
    """icing that has run over the edge"""
    r = random.Random(seed); box(2, .16, .2, c, 'gloss', (0, -.98, z - .2), bev=.05, seg=2)
    for i in range(5):
        l = .12 + r.random() * .42; x = -.8 + i * .4; w = .13 + r.random() * .04; slab([(w * math.cos(rad(a)), w * math.sin(rad(a))) for a in range(180, 361, 30)] + [(w, l), (-w, l)], .13, c, 'gloss', at=(x, -.96, z - .18 - l), rot=(90, 0, 0), bev=0)
def sponge(seed=0, c=PINK):
    back('#dda757'); r = random.Random(seed)
    for z, h in ((.0, .56), (.8, .56), (1.56, .44)): tile(0, z + .01, 2, h, SP[int(r.random() * 3)], .03, .02)
    tile(0, .57, 2, .22, CRM, .09, .05); tile(0, 1.37, 2, .1, JAMC, .06, .03, kind='gloss'); tile(0, 1.46, 2, .1, CRM, .08, .04)
    [ball(.035 + r.random() * .03, '#d99f4c', at=(-.95 + r.random() * 1.9, -1.0, (.08 if i % 2 else .86) + r.random() * .4), sc=(1, .4, 1), n=5) for i in range(4)]; drips(seed, c)
piece('cake', 'wall')(lambda: sponge(1))
@piece('cake', 'wall2')
def _():
    sponge(4, MINT); [ball(.2, '#ef3b4a', 'gloss', (x, -1.02, .68), sc=(1, .55, 1.1), n=8) for x in (-.55, .1, .7)]; [ball(.07, '#58a847', at=(x, -1.1, .9), sc=(1.6, .6, .5), n=7) for x in (-.55, .1, .7)]
for n, f in zip(('flagA', 'flagB'), flags(lambda: sponge(2))): piece('cake', n)(f)
@piece('cake', 'cap')
def _():
    r = random.Random(3); flat('#ff8db5', ['#ffa6c7'], 1, .01)
    for i in range(16): cyl(.028, .17, SPR[i % 6], 'gloss', (-.9 + r.random() * 1.8, -.9 + r.random() * 1.8, .035), (90, 0, r.random() * 180), n=6, bev=0)
piece('cake', 'slab')(lambda: planks(['#eec07e', '#e5b16b', '#f4cb8d'], CHOC, 5))
@piece('cake', 'ramp')
def _(): steps(CHOC, '#ffe6c2', n=8); [box(4.42, .1, .12, PINK, 'gloss', at=(0, s * .96, 1.0), rot=(0, -26.57, 0), bev=0) for s in (-1, 1)]
@piece('cake', 'half')
def _():
    box(1.96, 1.96, .3, SP[0], bev=.03, seg=1); box(1.98, 1.98, .1, CRM, at=(0, 0, .3), bev=.03, seg=1); box(1.96, 1.96, .22, SP[2], at=(0, 0, .4), bev=.03, seg=1); box(2, 2, .2, '#8a5233', 'gloss', at=(0, 0, .62), bev=.07, seg=2); tube([(-.85 + i * .19, -.7 if i % 2 else .7, .82) for i in range(10)], .035, CRM, n=6); cbox(2, 2, .82)
piece('cake', 'window')(lambda: opening(CRM, lambda z, h: (box(2, 2, h, SP[0] if z < 1 else SP[2], at=(0, 0, z), bev=.03, seg=1), box(2.04, 2.04, .12, PINK, 'gloss', at=(0, 0, z + h - .1), bev=.05, seg=2))))
@piece('cake', 'pillar')
def _():
    cyl(.3, S, '#ffffff', 'gloss', n=16, bev=0)
    for q in range(2): tube([(math.cos(t * .5 + q * math.pi) * .26, math.sin(t * .5 + q * math.pi) * .26, .12 + t * .073) for t in range(25)], .09, [PINK, MINT][q], 'gloss', n=6)
    [cyl(.48, .14, CRM, at=(0, 0, z), n=16, bev=.05) for z in (0, S - .14)]; ccyl(.4, S, n=8)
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
@piece('cake', 'rail')
def _(): box(2, .4, .22, '#ff8db5', 'gloss', at=(0, -.8, 0), bev=.06, seg=2); [ball(r, '#ffffff', 'gloss', (-.8 + i * .4, -.8, z), sc=(1, 1, .8), n=9) for i in range(5) for r, z in ((.21, .28), (.14, .43), (.075, .54))]; railcol()
@piece('cake', 'candle', True)
def _(): cyl(.5, 6, '#fffaf0', 'gloss', n=16, bev=0); tube([(math.cos(t * .5) * .46, math.sin(t * .5) * .46, .1 + t * .16) for t in range(38)], .13, random.choice(['#ff6f9f', '#5bc8f2']), n=6); cyl(.05, .4, INK, at=(0, 0, 6), n=6, bev=0); lathe([(0, 6.3), (.34, 6.7), (.25, 7.2), (0, 7.9)], '#ffc23a', 'glow', n=12)
@piece('cake', 'donut', True)
def _(): lathe([(.45 + math.cos(rad(a)) * .0 + .55 + math.cos(rad(a)) * .5, .5 + math.sin(rad(a)) * .5) for a in range(0, 361, 30)], '#e5ab62', n=22); lathe([(1.0 + math.cos(rad(a)) * .53, .53 + math.sin(rad(a)) * .5) for a in range(-10, 191, 25)], PINK, 'gloss', n=22); [cyl(.03, .2, SPR[i % 6], 'gloss', (math.cos(i * 1.1) * (.85 + (i % 3) * .15), math.sin(i * 1.1) * (.85 + (i % 3) * .15), 1.03), (90, 0, i * 50), n=5, bev=0) for i in range(18)]
@piece('cake', 'mug', True)
def _(): lathe([(0, 0), (1.3, 0), (1.45, .2), (1.5, 2.9), (1.36, 2.9), (1.32, 2.5), (0, 2.5)], '#5bc8f2', 'gloss', n=24); lathe([(0, 2.52), (1.33, 2.52)], '#8a5233', n=24); tube([(1.45, 0, 2.3), (2.2, 0, 2.3), (2.4, 0, 1.5), (2.1, 0, .8), (1.45, 0, .7)], .17, '#5bc8f2', 'gloss', n=8); [box(.5, .5, .5, WHITE, at=(x, y, 2.45), rot=(10, 20, x * 90), bev=.06, seg=1) for x, y in ((-.3, .2), (.4, -.4))]
@piece('cake', 'berry', True)
def _(): ball(1, '#ef3b4a', 'gloss', (0, 0, .85), sc=(.9, .9, 1.05), n=16); [ball(.05, '#ffe08a', at=(math.cos(i * 2.4) * math.sqrt(1 - z * z) * .9, math.sin(i * 2.4) * math.sqrt(1 - z * z) * .9, .85 + z * 1.05), n=5) for i in range(22) for z in [-.8 + i * .07]]; [ball(.36, '#58a847', at=(math.cos(a) * .35, math.sin(a) * .35, 1.85), rot=(0, 20, math.degrees(a)), sc=(1.3, .5, .25), n=7) for a in [i * 1.257 for i in range(5)]]

# ---- the farm where it all began --------------------------------------------------------------------------------------------------------
BN = ['#cf3f33', '#c2382d', '#d9493b']
def barn(seed=0):
    r = random.Random(seed); back('#8e251d'); [tile(-.875 + i * .25, .13, .235, S - .3, r.choice(BN), .035, .012) for i in range(8)]; tile(0, 0, 2, .13, '#fff6ea', .08, .01); tile(0, S - .16, 2, .16, '#fff6ea', .09, .01)
piece('farm', 'wall')(lambda: barn(1))
@piece('farm', 'wall2')
def _():
    barn(3); box(1.36, .1, 1.36, '#b2322a', at=(0, -1.03, .2), bev=0)
    for x, z, w, h, a in ((0, .2, 1.4, .13, 0), (0, 1.43, 1.4, .13, 0), (-.64, .2, .13, 1.36, 0), (.64, .2, .13, 1.36, 0)): box(w, .08, h, '#fff6ea', at=(x, -1.1, z), bev=0)
    for q in (-1, 1): slab([(-.56 * q - .07, .3), (-.56 * q + .07, .3), (.56 * q + .07, 1.46), (.56 * q - .07, 1.46)] if q > 0 else [(.56 - .07, .3), (.56 + .07, .3), (-.56 + .07, 1.46), (-.56 - .07, 1.46)], .05, '#fff6ea', at=(0, -1.08 - q * .01, 0), rot=(90, 0, 0), bev=0)
for n, f in zip(('flagA', 'flagB'), flags(lambda: barn(2))): piece('farm', n)(f)
def silo(): back('#97a3ad'); [tile(0, .02 + i * .165, 2, .15, ['#dbe3ea', '#cdd7df'][i % 2], .05, .03, kind='gloss') for i in range(12)]
piece('farm', 'c1')(silo)
def wood(seed=0): r = random.Random(seed); back('#7f5531'); [tile(0, i * .25 + .01, 2, .235, r.choice(['#c8925a', '#bd864e', '#d39d64']), .035, .012) for i in range(8)]
piece('farm', 'c2')(lambda: wood(2))
piece('farm', 'cap')(lambda: planks_flat())
def planks_flat(): flat('#6d4a2e', ['#d6a368', '#cb975c', '#dfae75'], 2, .03)
piece('farm', 'slab')(lambda: planks(['#dcae75', '#d0a066', '#e5ba83'], '#7f5531', 4))
@piece('farm', 'ramp')
def _(): steps('#9a6a3e', '#e2b57c', n=8); [box(4.42, .08, .14, '#fff6ea', at=(0, s * .97, 1.0), rot=(0, -26.57, 0), bev=0) for s in (-1, 1)]
def bale(w=1.94, d=.94, h=.78, at=(0, 0, 0), rot=(0, 0, 0), seed=0):
    r = random.Random(seed); m = M(at, rot); box(w, d, h, '#f0cb5a', at=at, rot=rot, bev=.07, seg=2); [box(.07, d + .03, h + .03, '#b2402f', at=tuple(m @ Vector((x, 0, -.005))), rot=rot, bev=0) for x in (-w * .27, w * .27)]
    [box(.03, .02, .3 + r.random() * .3, ['#ffe08a', '#d9ae3e'][i % 2], at=tuple(m @ Vector((-w * .45 + r.random() * w * .9, -d / 2 - .012, .06 + r.random() * h * .4))), rot=(rot[0], 40 + r.random() * 60, rot[2]), bev=0) for i in range(8)]
@piece('farm', 'half')
def _(): bale(at=(0, -.5, 0), seed=1); bale(at=(0, .5, 0), seed=2); cbox(2, 2, .8)
piece('farm', 'window')(lambda: opening('#fff6ea', lambda z, h: (box(1.94, 1.94, h, BN[0] if z < 1 else BN[2], at=(0, 0, z), bev=0), box(2, 2, .12, '#fff6ea', at=(0, 0, z + h - .12 if z < 1 else z), bev=.02, seg=1))))
@piece('farm', 'pillar')
def _(): box(.42, .42, S, '#a87345', bev=.03, seg=1); [box(.14, .14, .86, '#8e5f37', at=(a * .3, b * .3, 1.3), rot=(-b * 38, a * 38, 0), bev=0) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]; box(.62, .62, .16, '#c3ccd4', bev=.02, seg=1); cbox(.5, .5, S)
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
@piece('farm', 'rail')
def _(): [slab([(-.12, 0), (.12, 0), (.12, .5), (0, .62), (-.12, .5)], .06, '#fffaf0', at=(-.83 + i * .333, -.86, 0), rot=(90, 0, 0), bev=0) for i in range(6)]; [box(2, .06, .08, '#efe6d6', at=(0, -.82, z), bev=0) for z in (.14, .36)]; railcol(.6, .24)
@piece('farm', 'tree', True)
def _(): tube([(0, 0, 0), (.08, 0, 1.2), (0, .05, 2.2)], [.3, .2, .15], '#8a6240', n=7); [ball(r, c, at=p, sc=(1, 1, .85), lump=.18, n=9) for r, c, p in ((1.2, '#5fa84a', (0, 0, 2.9)), (.85, '#74bb57', (.7, .3, 3.4)), (.8, '#69b050', (-.65, -.3, 3.3)))]; [ball(.13, '#e8402f', 'gloss', (math.cos(i * 1.4) * 1.15, math.sin(i * 1.4) * 1.15, 2.7 + (i % 3) * .3), n=7) for i in range(8)]
@piece('farm', 'hill', True)
def _(): ball(3, '#86c45a', sc=(1.5, 1.3, .42), n=14)
@piece('farm', 'roll', True)
def _(): cyl(.7, 1.1, '#f0cb5a', at=(0, .55, .7), rot=(90, 0, 0), n=18, bev=.06); [lathe([(r, 0), (r + .04, .02), (r + .08, 0)], '#d9ae3e', at=(0, -.56, .7), rot=(90, 0, 0), n=16) for r in (.15, .32, .49)]
@piece('farm', 'barn', True)
def _():
    box(4, 5, 2.6, BN[0], bev=0); slab([(-2.2, 0), (-1.75, 1.05), (0, 1.8), (1.75, 1.05), (2.2, 0)], 5.4, '#6a7078', at=(0, 2.7, 2.5), rot=(90, 0, 0), bev=0); slab([(-1.95, .02), (-1.62, .95), (0, 1.6), (1.62, .95), (1.95, .02)], .1, BN[2], at=(0, -2.62, 2.5), rot=(90, 0, 0), bev=0); box(1.7, .1, 1.9, '#fff6ea', at=(0, -2.52, 0), bev=0); box(1.45, .12, 1.7, '#8e251d', at=(0, -2.54, .06), bev=0); cyl(.36, .12, '#fff6ea', at=(0, -2.62, 3.25), rot=(90, 0, 0), n=16, bev=0)
@piece('farm', 'mill', True)
def _():
    [tube([(a * .9, b * .9, 0), (a * .25, b * .25, 5)], .07, '#dfe6ec', n=5) for a in (-1, 1) for b in (-1, 1)]; [box(1.7 - z * .27, .06, .06, '#dfe6ec', at=(0, s * (.85 - z * .13), z), bev=0) for z in (1, 2.2, 3.4) for s in (-1, 1)]; cyl(.2, .5, RED, at=(0, .1, 5.1), rot=(90, 0, 0), n=10, bev=0)
    for i in range(10): a = i * 36; slab([(.2, -.05), (1.35, -.24), (1.35, .24), (.2, .05)], .04, ['#ffffff', '#e2412f'][i % 2], at=(0, -.42, 5.1), rot=(90, 0, 0), bev=0) if False else box(1.15, .04, .32, ['#ffffff', '#e2412f'][i % 2], at=(math.cos(rad(a)) * .8, -.42, 5.1 + math.sin(rad(a)) * .8 - .16 * math.cos(rad(a))), rot=(0, -a, 0), bev=0)

# ---- thin walls along an edge, on the side that faces -y -------------------------------------------------------------------------------
@piece('sand', 'rail')
def _(): box(2, .4, .4, SA[0], at=(0, -.8, 0), bev=.03, seg=1); [box(.62, .44, .22, c, at=(x, -.8, .4), bev=.04, seg=1) for x, c in ((-.67, SA[2]), (.33, SA[1]))]; railcol()
@piece('brick', 'rail')
def _(): box(1.98, .3, .5, BR[0], at=(0, -.8, 0), bev=0); [box(2, .32, .03, '#e6cdb4', at=(0, -.8, z), bev=0) for z in (.16, .33)]; box(2.02, .44, .12, '#f4e3cb', at=(0, -.8, .5), bev=.02, seg=1); railcol()
@piece('ruin', 'rail')
def _(): box(1.1, .4, .6, ST[0], at=(-.44, -.8, 0), bev=.06, seg=1); box(.86, .38, .46, ST[2], at=(.55, -.8, 0), rot=(0, 0, 2), bev=.06, seg=1); ball(.3, '#7fb04e', at=(.5, -.8, .46), sc=(1.4, .7, .2), n=7); railcol(.6)
@piece('dock', 'rail')
def _(): [box(.09, .09, .62, MUST, at=(x, -.9, 0), bev=0) for x in (-.95, 0, .95)]; [box(2, .07, .08, MUST, at=(0, -.9, z), bev=0) for z in (.32, .55)]; box(2, .05, .2, '#5d6a78', at=(0, -.9, .02), bev=0); railcol(.62, .2)

for n, f in P.items(): f(); done(n, ground=False, ao=.3, reach=.4)
save('public/sunny/kit')
