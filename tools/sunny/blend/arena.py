"""What Sunny Side Down's arenas are built of: the same few pieces (a cell is 2 by 2, a storey 3 high) in six materials, and what stands
outside the walls. A wall is one side of a cell, facing -y; what is solid about it the game works out for itself (src/sunny/maps.ts).
blender -b -P tools/sunny/blend/arena.py   then: node tools/sunny/nav.mjs"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
clear(); random.seed(6)
CREAM, RED, MUST, SAGE, BLUE, INK, WHITE, WOOD, DARK, STEEL = '#fff1d6', '#e2412f', '#f7b52c', '#6fa35c', '#3a7fd0', '#2d2a32', '#fffaf0', '#d3a068', '#8a5a34', '#c3ccd4'
S, P, FAR = 3., {}, set()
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
    box(2, 2, .36, edge, at=(0, 0, -.38), bev=0); flat(c, cs, n, up=.02, seed=seed); cbox(2, 2, .4, (0, 0, -.4))
def planks(cs, beam, n=4, r=.02):
    w = 2 / n
    for i in range(n): box(2, w - .025, .14, cs[i % len(cs)], at=(0, -1 + w * (i + .5), -.14), bev=r, seg=1)
    [box(.2, 2, .24, beam, at=(x, 0, -.38), bev=0) for x in (-.7, .7)]; cbox(2, 2, .4, (0, 0, -.4))
def opening(post, course, bz=.95, tz=2.2, pw=.4):
    """a wall to shoot through: open to every side between two courses"""
    course(0, bz); course(tz, S - tz); [box(pw, pw, tz - bz, post, at=(a * (1 - pw / 2), b * (1 - pw / 2), bz), bev=0) for a in (-1, 1) for b in (-1, 1)]
    cbox(2, 2, bz); cbox(2, 2, S - tz, (0, 0, tz)); [cbox(pw, pw, tz - bz, (a * (1 - pw / 2), b * (1 - pw / 2), bz)) for a in (-1, 1) for b in (-1, 1)]
def steps(side, tread, cs=None, n=8):
    """stairs that go up towards +x; one bumps into a smooth slope"""
    for i in range(n):
        h = S * (i + 1) / n; x = -2 + 4 * (i + .5) / n; box(4 / n, 2, h - .06, side, at=(x, 0, 0), bev=0); box(4 / n + .06, 2.02, .09, (cs or [tread])[i % len(cs or [tread])], at=(x - .03, 0, h - .08), bev=.02, seg=1)
    chull([(-2, y, 0) for y in (-1, 1)] + [(2, y, S) for y in (-1, 1)] + [(2, y, 0) for y in (-1, 1)])
def rungs(rail, rung, r=.055, n=7, kind='matte', gap=.42):
    """leans on -y; the board behind it is only there to bump into"""
    [box(r * 2, r * 2, S + .02, rail, kind, (x, -.86, 0), bev=.015, seg=1) for x in (-gap, gap)]; [box(gap * 2, r * 1.5, r * 1.7, rung, kind, (0, -.86, (i + .5) * S / n), bev=.012, seg=1) for i in range(n)]
    cbox(1.0, .06, S, (0, -.97, 0))
def flag(c, z=.62, h=1.7):
    """an egg on a banner"""
    slab([(-.5, h), (.5, h), (.5, .28), (0, 0), (-.5, .28)], .03, c, at=(0, -1.045, z), rot=(90, 0, 0), bev=0); slab([(math.sin(a) * .27 * (1 - .13 * math.cos(a)), .98 + math.cos(a) * .36) for a in [i * .3927 for i in range(16)]][::-1], .02, WHITE, at=(0, -1.075, z), rot=(90, 0, 0), bev=0); cyl(.045, 1.24, DARK, at=(-.62, -1.07, z + h), rot=(0, 90, 0), n=7, bev=0)
def flags(wall):
    def a(): wall(); flag(RED)
    def b(): wall(); flag(BLUE)
    return a, b

# ---- a castle on a beach ---------------------------------------------------------------------------------------------------------
SA = ['#f2cf8c', '#eec47d', '#f6d798', '#e9bd74']
def sandwall(seed=0): back('#c9964f'); courses([2, 2, 2, 2], SA, .05, seed)
piece('sand', 'wall')(lambda: sandwall(1))
@piece('sand', 'wall2')
def _(): sandwall(5); [ball(.13, c, at=(x, -1.02, z), sc=(1, .5, 1), n=8) for x, z, c in ((-.5, 1.1, '#f59b8b'), (.45, 1.95, '#fff4e4'))]; lathe([(.0, 0), (.16, .02), (.02, .3)], '#7fc6c9', at=(.35, -1.0, .35), rot=(90, 0, 0), n=5)
for n, f in zip(('flagA', 'flagB'), flags(lambda: sandwall(2))): piece('sand', n)(f)
piece('sand', 'cap')(lambda: flat('#cf9e58', ['#f8dca2', '#f5d596', '#fae2ae'], 2, .05))
piece('sand', 'slab')(lambda: planks(['#f6e3bd', '#efd6a8', '#fbecd0'], '#c8935a', 4))
@piece('sand', 'ramp')
def _(): steps('#e6b96f', '#f8dca2', n=8)
@piece('sand', 'half')
def _(): box(2, 2, 1.0, '#eec47d', bev=.05, seg=1); [box(.9, .9, .2, c, at=(a * .52, b * .52, 1.0), bev=.05, seg=1) for a, b, c in ((-1, -1, SA[0]), (1, -1, SA[2]), (1, 1, SA[0]), (-1, 1, SA[2]))]; cbox(2, 2, 1.2)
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
def brick(seed=0): back('#e6cdb4'); courses([2, 2, 2, 2, 2, 2], BR, .04, seed)
piece('brick', 'wall')(lambda: brick(1))
@piece('brick', 'wall2')
def _(): brick(3); box(1.16, .14, 1.56, WHITE, at=(0, -1.0, .82), bev=0); box(.94, .06, 1.32, '#7fc3e6', 'gloss', (0, -1.07, .94), bev=0); box(.94, .05, .07, WHITE, at=(0, -1.1, 1.56), bev=0); box(.07, .05, 1.32, WHITE, at=(0, -1.1, .94), bev=0); box(1.36, .3, .12, '#f4e3cb', at=(0, -1.06, .72), bev=0)
for n, f in zip(('flagA', 'flagB'), flags(lambda: brick(2))): piece('brick', n)(f)
piece('brick', 'cap')(lambda: flat('#6d7484', ['#8d95a6', '#959dae', '#868e9f'], 1, .05))
piece('brick', 'slab')(lambda: planks(['#dca96e', '#cf9a5e', '#e4b57c'], '#7a4d30', 4))
@piece('brick', 'ramp')
def _(): steps('#8f5a3a', '#e8bd86', n=9)
@piece('brick', 'half')
def _(): box(1.9, 1.9, 1.0, BR[1], bev=0); [box(1.94, 1.94, .04, '#e6cdb4', at=(0, 0, z), bev=0) for z in (.32, .66)]; box(2, 2, .2, '#f4e3cb', at=(0, 0, 1.0), bev=.03, seg=1); cbox(2, 2, 1.2)
piece('brick', 'window')(lambda: opening('#f4e3cb', lambda z, h: (box(1.94, 1.94, h - .12, BR[0], at=(0, 0, z + (.12 if z > 1 else 0)), bev=0), box(2, 2, .14, '#f4e3cb', at=(0, 0, z + h - .14 if z < 1 else z), bev=.02, seg=1))))
@piece('brick', 'pillar')
def _(): box(.5, .5, S, '#4a5568', bev=.03, seg=1); [box(.72, .72, .14, '#5d6a80', at=(0, 0, z), bev=.02, seg=1) for z in (0, S - .14)]; cbox(.55, .55, S)
@piece('brick', 'crate')
def _(): box(1.6, 1.4, 1.2, '#dfe4ea', bev=.05, seg=1); cyl(.5, .05, '#5d6a80', at=(0, 0, 1.2), n=16, bev=0); [box(.84, .09, .03, '#dfe4ea', at=(0, 0, 1.25), rot=(0, 0, a), bev=0) for a in (0, 60, 120)]; [box(1.3, .03, .06, '#9aa5b4', at=(0, -.71, .2 + i * .16), bev=0) for i in range(6)]; cbox(1.6, 1.4, 1.25)
@piece('brick', 'barrel')
def _(): cyl(.62, 1.15, '#4f9d8c', r2=.7, n=16, bev=0); [lathe([(.66 + z * .06, z), (.72 + z * .06, z + .05), (.66 + z * .06, z + .1)], '#3f8576', n=16) for z in (.2, .7)]; lathe([(.76, 1.15), (.74, 1.25), (.3, 1.38), (0, 1.4)], '#3f8576', n=16); tube(arc((0, 0, 1.36), .14, 0, 180, 6), .03, INK, n=5); ccyl(.74, 1.4, n=10)
@piece('brick', 'deco')
def _(): box(1.1, 1.1, .7, '#a8683f', bev=.04, seg=1); [ball(r, c, at=(x, y, z), lump=.15, n=9) for r, c, x, y, z in ((.62, '#5f9d55', 0, 0, 1.25), (.45, '#74b465', .25, .1, 1.75), (.4, '#5f9d55', -.25, -.1, 1.65))]; cbox(1.1, 1.1, 1.9)
piece('brick', 'ladder')(lambda: rungs('#39404f', '#4c5568', .04, 8))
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
    back('#6f7a62'); courses([1, 2, 1], ST, .06, seed)
    if m: r = random.Random(seed); [ball(.24 + r.random() * .16, ['#7fb04e', '#6a9c44'][i % 2], at=(-.9 + r.random() * 1.8, -.98, 2.95 - (i % 3) * .1), sc=(1.3, .3, .55), n=7) for i in range(4)]
piece('ruin', 'wall')(lambda: stone(1))
@piece('ruin', 'wall2')
def _():
    stone(4, False); cyl(.62, .1, '#d2d5bf', at=(0, -.98, 1.5), rot=(90, 0, 0), n=16, bev=.02); slab([(math.sin(a) * .26 * (1 - .13 * math.cos(a)), math.cos(a) * .36) for a in [i * .3927 for i in range(16)]][::-1], .05, '#8f977e', at=(0, -1.075, 1.5), rot=(90, 0, 0), bev=0); [tube([(x, -1.05, 3), (x + .05, -1.08, 2.4 - i * .3), (x - .04, -1.06, 1.9 - i * .4)], .035, '#5f9440', n=5) for i, x in enumerate((-.8, .75))]
for n, f in zip(('flagA', 'flagB'), flags(lambda: stone(2))): piece('ruin', n)(f)
@piece('ruin', 'cap')
def _(): flat('#7b8a60', ['#c9ccb6', '#bfc3aa', '#d2d5c0'], 2, .07); [ball(.2, '#7fb04e', at=p, sc=(1.3, 1, .16), n=7) for p in ((-.9, .7, .02), (.6, -.9, .02))]
piece('ruin', 'slab')(lambda: slabbed('#7b8a60', '#a2a78f', ['#c9ccb6', '#bfc3aa'], 2))
@piece('ruin', 'ramp')
def _(): steps('#9ea48b', '#cdd0ba', n=7)
@piece('ruin', 'half')
def _(): box(1.96, 1.96, .62, ST[1], bev=.05, seg=1); box(1.7, 1.8, .56, ST[2], at=(.08, 0, .64), rot=(0, 0, 3), bev=.07, seg=1); ball(.42, '#7fb04e', at=(-.5, -.5, 1.18), sc=(1.3, 1, .2), n=8); cbox(2, 2, 1.2)
piece('ruin', 'window')(lambda: opening(ST[3], lambda z, h: box(2, 2, h, ST[0] if z < 1 else ST[2], at=(0, 0, z), bev=.05, seg=1)))
@piece('ruin', 'pillar')
def _(): box(1.0, 1.0, .3, ST[1], bev=.04, seg=1); [cyl(.42, .78, ST[i % 3], at=(0, 0, .3 + i * .8), n=10, bev=.04) for i in range(3)]; box(1.0, 1.0, .3, ST[2], at=(0, 0, S - .3), bev=.04, seg=1); ccyl(.45, S, n=8)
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
def concrete(seed=0): back('#8f99a3'); courses([1, 1], ['#c5ccd2', '#bcc4cb'], .05, seed); [tile(-.75 + i * .5, 2.72, .48, .24, [MUST, INK][i % 2], .07, .01) for i in range(4)]
piece('dock', 'wall')(lambda: concrete(1))
@piece('dock', 'wall2')
def _(): concrete(2); cyl(.42, .2, INK, at=(0, -.98, 1.1), rot=(90, 0, 0), n=14, bev=.05); cyl(.2, .22, '#6a737d', at=(0, -.98, 1.1), rot=(90, 0, 0), n=12, bev=0)
for n, f in zip(('flagA', 'flagB'), flags(lambda: concrete(3))): piece('dock', n)(f)
def container(c, d, e):
    def f(): back(d); [tile(-.89 + i * .2225, .16, .15, 2.68, c, .07, .03) for i in range(9)]; tile(0, 0, 2, .16, e, .09, .01); tile(0, 2.84, 2, .16, e, .09, .01)
    return f
for n, c in (('c1', ('#e4523c', '#a83324', '#c24130')), ('c2', ('#2f86d4', '#1f5f9c', '#2873b8')), ('c3', ('#f3b32e', '#bd8216', '#d89a20')), ('c4', ('#35a37a', '#22745a', '#2c8a68'))): piece('dock', n)(container(*c))
piece('dock', 'cap')(lambda: flat('#7e8993', ['#aeb8c1', '#b8c1c9'], 2, .04))
@piece('dock', 'slab')
def _(): box(2, 2, .1, '#8b96a1', at=(0, 0, -.1), bev=0); [box(2, .12, .03, '#a7b2bc', at=(0, -.85 + i * .34, 0), bev=0) for i in range(6)]; [box(.16, 2, .28, MUST, at=(x, 0, -.38), bev=0) for x in (-.92, .92)]; cbox(2, 2, .4, (0, 0, -.4))
@piece('dock', 'ramp')
def _(): steps('#7e8993', '#c9d1d8', n=8); [box(4.9, .08, .16, MUST, at=(0, s * .98, 1.52), rot=(0, -36.87, 0), bev=0) for s in (-1, 1)]
@piece('dock', 'half')
def _(): [box(.98, .94, .4, ['#d8c79c', '#cbb98c'][(i + j + k) % 2], at=(-.5 + i, -.5 + j, k * .4), bev=.13, seg=2) for i in range(2) for j in range(2) for k in range(3)]; cbox(2, 2, 1.2)
piece('dock', 'window')(lambda: opening(MUST, lambda z, h: box(2, 2, h, '#c5ccd2', at=(0, 0, z), bev=.03, seg=1)))
@piece('dock', 'pillar')
def _():
    [box(.16, .16, S, '#f07a2b', at=(a * .36, b * .36, 0), bev=0) for a in (-1, 1) for b in (-1, 1)]; [box(.88, .1, .1, '#d8631c', at=(0, s * .36, z), bev=0) for s in (-1, 1) for z in (.02, 1.45, 2.88)]; [box(.1, .88, .1, '#d8631c', at=(s * .36, 0, z), bev=0) for s in (-1, 1) for z in (.02, 1.45, 2.88)]; [box(.07, .07, 1.62, '#d8631c', at=(-.36, s * .36, z), rot=(0, 27, 0), bev=0) for s in (-1, 1) for z in (.05, 1.48)]; cbox(.88, .88, S)
@piece('dock', 'crate')
def _(): [box(1.6, .26, .12, '#a9743f', at=(0, y, 0), bev=0) for y in (-.6, 0, .6)]; box(1.5, 1.5, 1.2, '#dcae70', at=(0, 0, .12), bev=.03, seg=1); [box(1.54, .18, 1.24, '#c08a4c', at=(0, y, .11), bev=0) for y in (-.62, .62)]; cbox(1.55, 1.55, 1.32)
@piece('dock', 'barrel')
def _(): cyl(.62, 1.4, '#2f86d4', 'gloss', n=16, bev=.03); [lathe([(.62, z), (.67, z + .04), (.62, z + .08)], '#1f5f9c', n=16) for z in (.42, .92)]; cyl(.09, .04, INK, at=(.3, 0, 1.4), n=8, bev=0); ccyl(.64, 1.4, n=10)
@piece('dock', 'deco')
def _(): cyl(.28, .3, INK, n=10, bev=.03); cyl(.08, 3.6, '#5d6a78', n=8, bev=0); tube([(0, 0, 3.55), (0, -.4, 3.75), (0, -.8, 3.7)], .06, '#5d6a78', n=6); box(.34, .6, .14, WHITE, at=(0, -.95, 3.56), bev=.03, seg=1); box(.24, .46, .04, '#fff0b8', 'glow', (0, -.95, 3.52), bev=0); ccyl(.2, 3.4, n=6)
piece('dock', 'ladder')(lambda: rungs(MUST, '#d89a20', .045, 8))
@piece('dock', 'ship', True)
def _():
    slab([(-5, -1.3), (4, -1.3), (6, 0), (4, 1.3), (-5, 1.3)], 1.5, '#c43b31', at=(0, 0, -.7), bev=0); slab([(-5.05, -1.35), (4, -1.35), (6.1, 0), (4, 1.35), (-5.05, 1.35)], .25, WHITE, at=(0, 0, .8), bev=0); box(1.4, 2, 1.8, WHITE, at=(-4, 0, 1), bev=0); box(1.5, 2.1, .35, '#3b4a5c', at=(-4, 0, 2), bev=0); cyl(.35, .9, MUST, at=(-4.2, 0, 2.8), n=10, bev=0)
    [box(1.4, .75, .7, ['#e4523c', '#2f86d4', '#f3b32e', '#35a37a'][(i * 3 + j + k * 2) % 4], at=(-2.2 + i * 1.5, -.8 + j * .8, 1.05 + k * .72), bev=0) for i in range(4) for j in range(3) for k in range(2 if (i + j) % 3 else 3)]
@piece('dock', 'buoy', True)
def _(): lathe([(0, -.2), (.5, -.1), (.55, .2), (.2, .4), (.12, 1.2), (0, 1.2)], RED, 'gloss', n=10); ball(.14, '#fff0b8', 'glow', (0, 0, 1.3), n=8)
@piece('dock', 'light', True)
def _(): ball(2.2, '#a2a8a0', sc=(1.3, 1.2, .35), lump=.4, n=10); [cyl(.95 - i * .08, 1.2, [WHITE, RED][i % 2], at=(0, 0, .5 + i * 1.2), r2=.87 - i * .08, n=14, bev=0) for i in range(5)]; cyl(.85, .12, INK, at=(0, 0, 6.5), n=14, bev=0); cyl(.4, .7, '#fff0b8', 'glow', (0, 0, 6.6), n=10, bev=0); lathe([(.6, 7.3), (0, 7.9)], RED, n=12)

def railcol(h=1.05, t=.4): cbox(2, t, h, (0, -1 + t / 2, 0))

# ---- a fort built after a week of snow -----------------------------------------------------------------------------------------------
IC, SN = ['#8fcbee', '#a3d7f4', '#7fbfe6', '#b4e1f8'], '#f8fcff'
def snowy(z=2.9, n=5, seed=0): r = random.Random(seed); [ball(.2 + r.random() * .1, SN, at=(-.86 + i * .43, -.99, z), sc=(1.4, .4, .6), n=8) for i in range(n)]
def ice(seed=0, top=True): back('#5a9fd0'); courses([2, 2, 2], IC, .05, seed); (snowy(seed=seed) if top else None)
piece('ice', 'wall')(lambda: ice(1))
@piece('ice', 'wall2')
def _(): ice(4); [lathe([(.09 - (i % 3) * .015, 0), (0, -.5 - (i * 7 % 4) * .14)], '#d9f3ff', 'gloss', (-.75 + i * .3, -1.03, 2.86), n=6) for i in range(6)]
for n, f in zip(('flagA', 'flagB'), flags(lambda: ice(2, False))): piece('ice', n)(f)
piece('ice', 'cap')(lambda: flat('#d3eaf8', [SN, '#eef8ff', '#f4fbff'], 2, .02))
piece('ice', 'slab')(lambda: planks(['#c98f5e', '#bd8353', '#d49b69'], '#7a4a2c', 4))
@piece('ice', 'ramp')
def _(): steps('#6fb2dd', SN, n=8)
@piece('ice', 'half')
def _(): [box(.96, .96, .56, IC[(i + j + k) % 4], at=(-.5 + i, -.5 + j, k * .58), bev=.05, seg=1) for i in range(2) for j in range(2) for k in range(2)]; box(1.96, 1.96, .12, SN, at=(0, 0, 1.12), bev=.05, seg=2); cbox(2, 2, 1.2)
piece('ice', 'window')(lambda: opening(IC[3], lambda z, h: (box(2, 2, h - .1, IC[0] if z < 1 else IC[1], at=(0, 0, z), bev=.04, seg=1), box(2.02, 2.02, .12, SN, at=(0, 0, z + h - .12), bev=.04, seg=1))))
@piece('ice', 'pillar')
def _():
    cyl(.34, S, '#ffffff', 'gloss', n=16, bev=0)
    for q in range(2): tube([(math.cos(t * .5 + q * math.pi) * .3, math.sin(t * .5 + q * math.pi) * .3, .15 + t * .115) for t in range(25)], .1, RED, 'gloss', n=6)
    [cyl(.5, .16, SN, at=(0, 0, z), n=16, bev=.05) for z in (0, S - .16)]; ccyl(.42, S, n=8)
def gift(c, r):
    def f(): box(1.5, 1.5, 1.12, c, bev=.04, seg=1); box(1.6, 1.6, .24, c, at=(0, 0, 1.06), bev=.04, seg=1); [box(*q, 1.33, r, bev=.01, seg=1) for q in ((.3, 1.63), (1.63, .3))]; [ball(.24, r, at=(x, 0, 1.44), sc=(1.1, .55, .75), n=10) for x in (-.22, .22)]; cbox(1.55, 1.55, 1.3)
    return f
piece('ice', 'crate')(gift('#e2412f', '#ffd23c')); 
@piece('ice', 'barrel')
def _(): ball(.72, SN, at=(0, 0, .55), n=16); ball(.5, SN, at=(0, 0, 1.38), n=14); ball(.34, SN, at=(0, 0, 1.98), n=14); [ball(.045, INK, at=(x, -.31, 2.08), n=6) for x in (-.12, .12)]; lathe([(.07, 0), (0, .38)], '#ff8a1c', at=(0, -.3, 1.98), rot=(90, 0, 0), n=7); [ball(.05, INK, at=(0, -.48, z), n=6) for z in (1.3, 1.5)]; tube([(math.cos(i * .6) * .36, math.sin(i * .6) * .36, 1.74) for i in range(11)], .08, RED, n=6); ccyl(.66, 2.0, n=10)
def fir(h=1., lights=True):
    cyl(.16, .7, '#7a4a2c', n=7, bev=0)
    for i, (r, z, u) in enumerate(((1.0, .5, 1.25), (.8, 1.2, 1.1), (.56, 1.85, 1.0))): lathe([(0, z + .1), (r, z), (r * .5, z + u * .52), (0, z + u)], ['#2f8a5a', '#379a66', '#2f8a5a'][i], n=9); lathe([(r * .47, z + u * .56), (r * .3, z + u * .75), (0, z + u + .03)], SN, n=9)
    if lights: [ball(.075, [RED, MUST, BLUE][i % 3], 'glow', (math.cos(i * 2.1) * r, math.sin(i * 2.1) * r, z), n=6) for i, (r, z) in enumerate([(.93, .62), (.86, .72), (.9, .66), (.74, 1.3), (.7, 1.38), (.72, 1.34), (.5, 1.96), (.46, 2.04)])]; ball(.14, MUST, 'glow', (0, 0, 2.95), n=6)
@piece('ice', 'deco')
def _(): fir(); ccyl(.55, 2.2, n=8)
piece('ice', 'ladder')(lambda: rungs('#ffffff', RED, .06, 8, 'gloss'))
@piece('ice', 'rail')
def _(): [box(.94, .4, .82, IC[i], at=(-.5 + i, -.8, 0), bev=.05, seg=1) for i in (0, 1)]; box(2, .46, .2, SN, at=(0, -.8, .82), bev=.07, seg=2); railcol(1.02)
piece('ice', 'fir', True)(lambda: fir(lights=False))
@piece('ice', 'hill', True)
def _(): lathe([(3, 0), (2.3, 1.0), (1.3, 2.5), (.5, 3.7), (0, 4.0)], '#c2dcee', n=9, top=SN)
@piece('ice', 'cabin', True)
def _(): box(3, 2.4, 1.7, '#8d5636', bev=0); slab([(-1.8, 0), (1.8, 0), (0, 1.4)], 2.9, SN, at=(0, 1.45, 1.7), rot=(90, 0, 0), bev=.05); box(.5, .5, 1.3, '#a45a4a', at=(.8, .3, 2.1), bev=0); [box(.55, .05, .6, '#ffdf8f', 'glow', (x, -1.21, .7), bev=0) for x in (-.85, .85)]; [box(.05, .55, .6, '#ffdf8f', 'glow', (x, 0, .7), bev=0) for x in (-1.51, 1.51)]; box(.6, .06, 1.1, '#c98f55', at=(0, -1.21, 0), bev=0)

# ---- the moon, which is cheese after all ----------------------------------------------------------------------------------------------
CH = ['#ffcf4a', '#ffc736', '#ffd65e']
def hole(x, z, r): cyl(r, .03, '#e09a1c', at=(x, -.985, z), rot=(90, 0, 0), n=14, bev=0); cyl(r * .8, .04, '#b8730f', at=(x + r * .08, -.985, z + r * .08), rot=(90, 0, 0), n=14, bev=0)
def cheese(h=()): back('#e0a024'); tile(0, .01, 1.99, 2.62, CH[0], .02, .03); tile(0, 2.66, 1.99, .33, '#e2412f', .1, .03, kind='gloss'); [hole(*q) for q in h]
piece('moon', 'wall')(lambda: cheese(((-.5, 1.9, .3), (.45, 1.1, .4), (-.45, .6, .18))))
piece('moon', 'wall2')(lambda: cheese(((.5, 2.0, .26), (-.4, 1.35, .46), (.55, .7, .2), (-.1, .4, .13))))
for n, f in zip(('flagA', 'flagB'), flags(lambda: cheese(((.8, .5, .14),)))): piece('moon', n)(f)
@piece('moon', 'cap')
def _(): flat('#eab53a', ['#ffe08a', '#ffdc7c'], 1, .02); [lathe([(r * 1.25, .02), (r, .055), (r * .8, .03), (0, .025)], '#f0bf4c', at=(x, y, 0), n=12) for x, y, r in ((-.4, .35, .34), (.5, -.5, .22))]
@piece('moon', 'slab')
def _(): box(2, 2, .12, '#dfe6ee', at=(0, 0, -.12), bev=0); [box(.9, .9, .025, '#f2f6fa', at=(x, y, 0), bev=0) for x in (-.48, .48) for y in (-.48, .48)]; [box(2, .14, .26, '#6b7c94', at=(0, y, -.38), bev=0) for y in (-.8, .8)]; cbox(2, 2, .4, (0, 0, -.4))
@piece('moon', 'ramp')
def _(): steps('#8a99ae', '#eef3f8', n=8); [box(4.9, .08, .14, '#ff8a1c', at=(0, s * .98, 1.52), rot=(0, -36.87, 0), bev=0) for s in (-1, 1)]
@piece('moon', 'half')
def _(): slab([(-.98, 0), (.98, 0), (.98, 1.2), (-.98, 1.0)], 1.9, CH[2], at=(0, .95, 0), rot=(90, 0, 0), bev=.06); [cyl(r, .03, '#c5851a', at=(x, y, z), rot=(90, 0, 0), n=12, bev=0) for x, y, z, r in ((-.4, -.955, .5, .24), (.45, -.955, .75, .16), (.3, .965, .45, .26), (-.5, .965, .7, .14))]; cbox(2, 2, 1.15)
piece('moon', 'window')(lambda: opening('#8a99ae', lambda z, h: box(2, 2, h, '#eef3f8' if z < 1 else '#dfe6ee', at=(0, 0, z), bev=.05, seg=1)))
@piece('moon', 'pillar')
def _(): cyl(.22, S, '#eef3f8', n=12, bev=0); [cyl(.27, .2, '#ff8a1c', at=(0, 0, z), n=12, bev=0) for z in (.8, 2.0)]; [cyl(.48, .16, '#8a99ae', at=(0, 0, z), n=12, bev=.03) for z in (0, S - .16)]; ccyl(.32, S, n=8)
@piece('moon', 'crate')
def _(): box(1.5, 1.5, 1.3, '#eef3f8', bev=.1, seg=2); [box(1.54, .24, 1.0, '#2f86d4', at=(0, 0, .15), bev=.03, seg=1), box(.24, 1.54, 1.0, '#2f86d4', at=(0, 0, .15), bev=.03, seg=1)]; cbox(1.5, 1.5, 1.3)
@piece('moon', 'barrel')
def _(): cyl(.6, 1.5, '#ff8a1c', 'gloss', n=16, bev=.12); [cyl(.62, .1, '#eef3f8', at=(0, 0, z), n=16, bev=0) for z in (.35, 1.0)]; cyl(.14, .16, '#6b7c94', at=(0, 0, 1.5), n=8, bev=0); ccyl(.62, 1.6, n=10)
@piece('moon', 'deco')
def _(): cyl(.5, .2, '#6b7c94', n=10, bev=.04); cyl(.08, 2.2, '#dfe6ee', n=8, bev=0); lathe([(0, 0), (.6, .16), (.95, .5), (.9, .52), (.55, .22), (0, .08)], '#eef3f8', at=(0, 0, 2.15), rot=(38, 0, 25), n=16); ball(.09, RED, 'glow', (.18, -.38, 2.68), n=7); ccyl(.3, 2.2, n=6)
piece('moon', 'ladder')(lambda: rungs('#dfe6ee', '#ff8a1c', .045, 8))
@piece('moon', 'rail')
def _(): [box(.09, .09, 1.0, '#dfe6ee', at=(x, -.9, 0), bev=0) for x in (-.95, 0, .95)]; box(2, .08, .62, '#eef3f8', at=(0, -.9, .2), bev=0); box(2, .13, .12, '#ff8a1c', at=(0, -.9, .92), bev=0); railcol(1.04, .2)
@piece('moon', 'lump', True)
def _(): ball(1, '#f3bd3c', sc=(1.3, 1, .7), lump=.35, n=9)
@piece('moon', 'rocket', True)
def _(): lathe([(.0, .5), (.55, .5), (.8, 1.6), (.72, 3.0), (.35, 4.0), (0, 4.4)], '#f7f9fb', 'gloss', n=16); lathe([(.57, 3.35), (.35, 4.0), (0, 4.42)], RED, 'gloss', n=16); cyl(.27, .1, '#2f86d4', 'gloss', (0, -.78, 2.4), (90, 0, 0), n=14); [slab([(.5, 1.7), (1.35, .6), (1.35, 0), (.5, .75)], .1, RED, at=(math.sin(rad(a)) * .05, -math.cos(rad(a)) * .05, 0), rot=(90, 0, a), bev=.01) for a in (0, 120, 240)]

# ---- thin walls along an edge, on the side that faces -y -------------------------------------------------------------------------------
@piece('sand', 'rail')
def _(): box(2, .4, .62, SA[0], at=(0, -.8, 0), bev=.03, seg=1); [box(.62, .44, .42, c, at=(x, -.8, .62), bev=.04, seg=1) for x, c in ((-.67, SA[2]), (.33, SA[1]))]; railcol()
@piece('brick', 'rail')
def _(): box(1.98, .3, .92, BR[0], at=(0, -.8, 0), bev=0); [box(2, .32, .03, '#e6cdb4', at=(0, -.8, z), bev=0) for z in (.3, .6)]; box(2.02, .44, .14, '#f4e3cb', at=(0, -.8, .92), bev=.02, seg=1); railcol()
@piece('ruin', 'rail')
def _(): box(1.1, .4, .95, ST[0], at=(-.44, -.8, 0), bev=.06, seg=1); box(.86, .38, .7, ST[2], at=(.55, -.8, 0), rot=(0, 0, 2), bev=.06, seg=1); ball(.3, '#7fb04e', at=(.5, -.8, .7), sc=(1.4, .7, .25), n=7); railcol(.95)
@piece('dock', 'rail')
def _(): [box(.09, .09, 1.05, MUST, at=(x, -.9, 0), bev=0) for x in (-.95, 0, .95)]; [box(2, .07, .08, MUST, at=(0, -.9, z), bev=0) for z in (.5, .98)]; box(2, .05, .3, '#5d6a78', at=(0, -.9, .02), bev=0); railcol(1.05, .2)

for n, f in P.items(): f(); done(n, ground=False, ao=.3, reach=.4)
save('public/sunny/kit')
