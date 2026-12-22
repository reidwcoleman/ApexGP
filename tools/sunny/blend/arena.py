"""What Sunny Side Down's arenas are built of: the same few pieces (a cell is 2 by 2, a storey 3 high) in four materials.
blender -b -P tools/sunny/blend/arena.py   then: node tools/sunny/nav.mjs"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
import lib
clear(); random.seed(6)
CREAM, RED, MUST, SAGE, BLUE, INK, WHITE, PINK, WOOD, DARK = '#fff1d6', '#d8432f', '#f2b134', '#7fa66a', '#3f78b5', '#2d2a32', '#fffaf0', '#f29cb0', '#d3a068', '#8a5a34'
S = 3.
P = {}
def piece(theme, name):
    def w(f): P[f'{theme}_{name}'] = f; return f
    return w
def solid(): cbox(2, 2, S)
def opening(post, base, cap, bev=.06, bz=.95, tz=2.15, pw=.36):
    """a wall to shoot through: open to every side between two courses"""
    base(0, bz); cap(tz, S - tz); [box(pw, pw, tz - bz, post, at=(a * (1 - pw / 2), b * (1 - pw / 2), bz), bev=bev * .5) for a in (-1, 1) for b in (-1, 1)]
    cbox(2, 2, bz); cbox(2, 2, S - tz, (0, 0, tz)); [cbox(pw, pw, tz - bz, (a * (1 - pw / 2), b * (1 - pw / 2), bz)) for a in (-1, 1) for b in (-1, 1)]
def rampcol(): chull([(-2, y, 0) for y in (-1, 1)] + [(2, y, S) for y in (-1, 1)] + [(2, y, 0) for y in (-1, 1)])
def wedge(c, top, kind='matte', bev=.05):
    slab([(-2, 0), (2, 0), (2, S), (1.9, S)], 2, c, kind, at=(0, 1, 0), rot=(90, 0, 0), bev=bev)
    L = math.hypot(4, S); a = -math.degrees(math.atan2(S, 4)); return L, a
def on_ramp(t, z=0): """a place t along the slope (0 to 1)"""; a = math.atan2(S, 4); return (-2 + 4 * t - math.sin(a) * z, 0, S * t + math.cos(a) * z)
def treads(c, n=7, w=1.8, t=.07, kind='matte'):
    a = -math.degrees(math.atan2(S, 4))
    for i in range(n): x, _, z = on_ramp((i + .6) / n, -.03); box(.16, w, t + .03, c, kind, (x, 0, z), (0, a, 0), .025, 1)

# ---- a fort of cardboard boxes -------------------------------------------------------------------------------------------------
C1, C2, C3, TAPE = '#dcae76', '#cf9c62', '#b98550', '#f3e2b4'
def carton(z, h, c=C1, tape=True):
    box(2, 2, h, c, at=(0, 0, z), bev=.05); 
    if tape: box(.34, 2.02, h + .02, TAPE, 'gloss', (0, 0, z - .01), bev=.05)
@piece('card', 'block')
def _():
    carton(0, S)
    for a in (0, 90, 180, 270):
        m = M((0, 0, 0), (0, 0, a))
        for x in (-.72, .72): p = m @ Vector((x, -1.02, 2.3)); slab([(-.16, 0), (.16, 0), (.16, .26), (.3, .26), (0, .56), (-.3, .26), (-.16, .26)], .02, C3, at=tuple(p), rot=(90, 0, a), bev=0)
    solid()
@piece('card', 'block2')
def _():
    box(2, 2, 1.48, '#5fa3a8', bev=.05); box(2, 2, 1.48, '#f1e6d0', at=(0, 0, 1.52), bev=.05); box(2.02, .3, 1.5, TAPE, 'gloss', (0, 0, -.01), bev=.05); box(.3, 2.02, 1.5, TAPE, 'gloss', (0, 0, 1.51), bev=.05)
    [text('EGGS', .5, WHITE, (0, s * 1.03, .74), (90, 0, 0 if s < 0 else 180), deep=.015) for s in (-1, 1)]; solid()
@piece('card', 'slab')
def _(): box(2, 2, .12, C1, at=(0, 0, -.12), bev=.02); box(1.98, 1.98, .16, C3, at=(0, 0, -.28), bev=.01); box(2, 2, .12, C1, at=(0, 0, -.4), bev=.02); cbox(2, 2, .4, (0, 0, -.4))
@piece('card', 'ramp')
def _(): wedge('#e07a52', '#e07a52'); treads('#f3d9a8', 8, t=.05); rampcol()
@piece('card', 'half')
def _(): carton(0, 1.15, '#f1e6d0'); [box(1.9, .5, .05, '#fffaf0', at=(0, s * 1.18, .92), rot=(s * -48, 0, 0), bev=.015) for s in (-1, 1)]; cbox(2, 2, 1.2)
@piece('card', 'window')
def _(): opening(C3, lambda z, h: carton(z, h, C2), lambda z, h: carton(z, h, C1))
@piece('card', 'pillar')
def _(): cyl(.42, S, '#e9d3a4', bev=.03, n=18); [cyl(.44, .22, C3, at=(0, 0, z), bev=.02, n=18) for z in (.05, 1.4, S - .27)]; ccyl(.42, S, n=8)
@piece('card', 'crate')
def _(): box(1.5, 1.5, 1.2, '#7fb0a8', bev=.07); box(1.53, .2, 1.22, RED, 'gloss', bev=.05); box(.2, 1.53, 1.22, RED, 'gloss', bev=.05); [ball(.22, RED, 'gloss', (s * .22, 0, 1.32), rot=(0, s * 30, 0), sc=(1.3, .7, .6), n=10) for s in (-1, 1)]; cbox(1.5, 1.5, 1.2)
@piece('card', 'barrel')
def _(): cyl(.72, 1.5, '#e8e2d2', 'gloss', n=24); lathe([(.73, .25), (.75, .3), (.75, 1.2), (.73, 1.25)], BLUE); [text('PAINT', .34, WHITE, (math.sin(rad(a)) * .76, -math.cos(rad(a)) * .76, .75), (90, 0, a), wide=.9, deep=.02) for a in (0, 180)]; cyl(.6, .06, BLUE, 'gloss', (0, 0, 1.47)); ccyl(.74, 1.5, n=10)
@piece('card', 'deco')
def _(): cyl(.05, 2.6, DARK, n=8, bev=.01); slab([(0, 0), (1.3, .4), (0, .8)], .05, RED, at=(.04, .02, 1.7), rot=(90, 0, 0), bev=.01); cyl(.3, .25, C3, n=12)
# ---- a gingerbread town -----------------------------------------------------------------------------------------------------------
G1, G2, ICE = '#c9824a', '#b06a36', '#fff8ef'
def ging(z, h, c=G1, ice=True):
    box(2, 2, h, c, at=(0, 0, z), bev=.1, seg=3)
    if ice: [tube([(a * .97, b * .97, z + .08), (a * .97, b * .97, z + h - .08)], .075, ICE, 'gloss', n=7) for a in (-1, 1) for b in (-1, 1)]; [tube([(-.95, s * .98, z + h - .07), (-.5, s * 1.01, z + h - .14), (0, s * .98, z + h - .06), (.5, s * 1.01, z + h - .14), (.95, s * .98, z + h - .07)], .085, ICE, 'gloss', n=7) for s in (-1, 1)]; [tube([(s * .98, -.95, z + h - .07), (s * 1.01, -.5, z + h - .14), (s * .98, 0, z + h - .06), (s * 1.01, .5, z + h - .14), (s * .98, .95, z + h - .07)], .085, ICE, 'gloss', n=7) for s in (-1, 1)]
@piece('candy', 'block')
def _(): ging(0, S); [ball(.17, c, 'gloss', p, n=10) for c, p in ((RED, (0, -1, 1.5)), (SAGE, (0, 1, 1.5)), (MUST, (1, 0, 1.5)), (PINK, (-1, 0, 1.5)))]; solid()
@piece('candy', 'block2')
def _():
    ging(0, S, G2)
    for a in (0, 90, 180, 270): m = M((0, 0, 0), (0, 0, a)); [tube([tuple(m @ Vector((x0, -1.0, z0))), tuple(m @ Vector((x1, -1.0, z1)))], .05, ICE, 'gloss', n=6) for x0, z0, x1, z1 in ((-.55, .7, .55, 2.0), (.55, .7, -.55, 2.0))]
    solid()
@piece('candy', 'slab')
def _(): box(2, 2, .14, '#f1cf97', at=(0, 0, -.14), bev=.03); box(1.94, 1.94, .12, PINK, at=(0, 0, -.26), bev=.02); box(2, 2, .14, '#f1cf97', at=(0, 0, -.4), bev=.03); cbox(2, 2, .4, (0, 0, -.4))
@piece('candy', 'ramp')
def _(): wedge('#ef8fa6', '#ef8fa6', bev=.07); treads(ICE, 7, 1.7, .06, 'gloss'); rampcol()
@piece('candy', 'half')
def _(): box(2, 2, .5, '#6b3d24', 'gloss', bev=.06); [box(.88, .88, .7, '#7d4a2c', 'gloss', (a * .5, b * .5, .5), bev=.1, taper=.86) for a in (-1, 1) for b in (-1, 1)]; cbox(2, 2, 1.2)
@piece('candy', 'window')
def _(): opening(ICE, lambda z, h: ging(z, h), lambda z, h: ging(z, h))
@piece('candy', 'pillar')
def _(): cyl(.36, S, WHITE, 'gloss', n=18, bev=.05); [tube([(math.cos(t * .5 + k) * .345, math.sin(t * .5 + k) * .345, .05 + t * .145) for t in range(21)], .085, RED, 'gloss', n=6) for k in (0, 3.14)]; ccyl(.4, S, n=8)
@piece('candy', 'crate')
def _(): [(cyl(.75, .3, c, at=(0, 0, z), bev=.12, n=24), cyl(.7, .16, ICE, at=(0, 0, z + .27), bev=.05, n=24)) for z, c in ((0, PINK), (.42, '#a8d8c0'), (.84, '#f6d977'))]; ccyl(.75, 1.25, n=10)
@piece('candy', 'barrel')
def _(): lathe([(0, 0), (.5, 0), (.72, .8), (0, .8)], '#5b9bd0', n=20); lathe([(.78, .75), (.8, .95), (.62, 1.2), (.4, 1.3), (.3, 1.55), (0, 1.65)], '#f7b6c4', 'gloss', n=22); ball(.17, RED, 'gloss', (0, 0, 1.72), n=10); ccyl(.7, 1.5, n=10)
@piece('candy', 'deco')
def _(): cyl(.07, 1.9, WHITE, n=8, bev=.01); cyl(.75, .26, '#ee5f7a', 'gloss', (0, .13, 2.4), (90, 0, 0), n=26, bev=.1); [tube([(math.cos(t * .5) * t * .036, s * .15, 2.4 + math.sin(t * .5) * t * .036) for t in range(1, 19)], .05, WHITE, 'gloss', n=5) for s in (-1, 1)]; cyl(.35, .2, SAGE, n=14)
@piece('candy', 'pad')
def _(): lathe([(0, 0), (.95, 0), (.98, .1), (.82, .4), (.66, .52), (0, .55)], '#e0355a', 'gloss', n=24); lathe([(0, 0), (1, .0), (1, .06), (0, .07)], WHITE, 'gloss', n=24)
# ---- a town of painted blocks ----------------------------------------------------------------------------------------------------------
W1 = '#eccb98'
def wood(z, h, c): box(2, 2, h, c, at=(0, 0, z), bev=.13, seg=3)
def face(c, z, s=1.2, k=0):
    for a in (0, 90, 180, 270):
        m = M((0, 0, 0), (0, 0, a)); p = tuple(m @ Vector((0, -.985, z)))
        if k == 0: slab([(-s / 2, -s / 2), (s / 2, -s / 2), (s / 2, s / 2), (-s / 2, s / 2)], .04, c, at=p, rot=(90, 0, a), bev=.015)
        elif k == 1: slab([(math.cos(t * .3927) * s / 2, math.sin(t * .3927) * s / 2) for t in range(16)], .04, c, at=p, rot=(90, 0, a), bev=.015)
        else: slab([(math.cos(rad(90 + t * 36)) * s * (.56 if t % 2 == 0 else .26), math.sin(rad(90 + t * 36)) * s * (.56 if t % 2 == 0 else .26)) for t in range(10)], .04, c, at=p, rot=(90, 0, a), bev=.012)
@piece('toy', 'block')
def _(): wood(0, 1.98, '#5b93cf'); wood(2, .98, W1); face(WHITE, 1, 1.1, 1); solid()
@piece('toy', 'block2')
def _(): wood(0, .98, W1); wood(1, 1.98, '#e8604c'); face(WHITE, 2, 1.2, 2); solid()
@piece('toy', 'slab')
def _(): box(2, 2, .4, '#f3c14e', at=(0, 0, -.4), bev=.07); cbox(2, 2, .4, (0, 0, -.4))
@piece('toy', 'ramp')
def _(): wedge('#6fb37c', '#6fb37c', bev=.1); treads('#5a9a67', 6, 1.6, .05); rampcol()
@piece('toy', 'half')
def _(): wood(0, 1.2, '#9b7fd0'); face(W1, .6, .7, 0); cbox(2, 2, 1.2)
@piece('toy', 'window')
def _(): opening('#e8604c', lambda z, h: wood(z, h, W1), lambda z, h: wood(z, h, '#5b93cf'))
@piece('toy', 'pillar')
def _(): cyl(.45, S, '#e8604c', bev=.08, n=20); [cyl(.5, .3, W1, at=(0, 0, z), bev=.06, n=20) for z in (0, S - .3)]; ccyl(.45, S, n=8)
@piece('toy', 'crate')
def _():
    box(1.5, 1.5, 1.5, WHITE, 'gloss', bev=.22, seg=3); [ball(.15, INK, at=(x, y, 1.46), sc=.9, n=9) for x in (-.38, .38) for y in (-.38, .38)]; ball(.15, INK, at=(0, -.72, .75), n=9); [ball(.15, INK, at=(.72, a, .75 + a), n=9) for a in (-.35, 0, .35)]; [ball(.15, INK, at=(-.72, a, .75 + a), n=9) for a in (-.3, .3)]; cbox(1.5, 1.5, 1.45)
@piece('toy', 'barrel')
def _(): cyl(.8, 1.1, RED, bev=.03, n=24); [cyl(.85, .16, MUST, 'metal', (0, 0, z), n=24, bev=.03) for z in (0, .96)]; cyl(.78, .06, CREAM, at=(0, 0, 1.1), n=24, bev=.02); [tube([(.83 * math.cos(a), .83 * math.sin(a), .14), (.83 * math.cos(a + .39), .83 * math.sin(a + .39), 1), (.83 * math.cos(a + .785), .83 * math.sin(a + .785), .14)], .025, CREAM, n=4) for a in [i * .785 for i in range(8)]]; ccyl(.82, 1.15, n=10)
@piece('toy', 'deco')
def _(): cyl(.2, .7, DARK, n=10); [lathe([(0, 0), (r, 0), (r * .15, 1), (0, 1.02)], c, at=(0, 0, z), n=14) for r, z, c in ((.9, .5, '#3f8a56'), (.72, 1.15, '#55a069'), (.5, 1.8, '#74b97f'))]; ccyl(.35, 2.4, n=6)
# ---- a yard behind a greenhouse -------------------------------------------------------------------------------------------------------------
def course(z, n, c1='#c9684a', c2='#b5563c'):
    box(1.94, 1.94, n * .5, '#dccdb6', at=(0, 0, z), bev=.02)
    for i in range(n):
        for s in (-1, 1):
            for q in range(2): x = (-.5 + q) if i % 2 else None; L = [(-.51, .96), (.51, .96)] if i % 2 == 0 else [(-.76, .46), (0, .96), (.76, .46)]
            for k, (x, w) in enumerate(L): box(w, .12, .42, [c1, c2, '#d67c5a'][(i * 2 + k + (s > 0)) % 3], at=(x, s * .95, z + i * .5 + .04), bev=.035, seg=1); box(.12, w, .42, [c2, c1, '#d67c5a'][(i + k * 2) % 3], at=(s * .95, x, z + i * .5 + .04), bev=.035, seg=1)
def moss(z, seed): [ball(.3 + (i % 3) * .1, ['#8fc163', '#74a94f'][i % 2], at=(math.cos(i * 2.4 + seed) * .8, math.sin(i * 2.4 + seed) * .8, z), sc=(1, 1, .3), n=8) for i in range(5)]
@piece('yard', 'block')
def _(): course(0, 5); box(2, 2, .48, '#efe4cf', at=(0, 0, 2.52), bev=.06); solid()
@piece('yard', 'block2')
def _():
    box(1.9, 1.9, S - .1, '#8f6238', at=(0, 0, .03), bev=.03)
    for i in range(5): c = ['#8fb5a0', '#a3c4ae'][i % 2]; [box(2, .1, .5, c, at=(0, s * .95, .06 + i * .58), bev=.03, seg=1) for s in (-1, 1)]; [box(.1, 1.8, .5, c, at=(s * .95, 0, .06 + i * .58), bev=.03, seg=1) for s in (-1, 1)]
    box(2, 2, .14, '#f2ead6', at=(0, 0, S - .14), bev=.04); solid()
@piece('yard', 'slab')
def _(): [box(2, .47, .16, ['#e0b47c', '#d4a468'][i % 2], at=(0, -.75 + i * .5, -.16), bev=.03, seg=1) for i in range(4)]; [box(.22, 2, .24, '#8f6238', at=(x, 0, -.4), bev=.03) for x in (-.7, .7)]; cbox(2, 2, .4, (0, 0, -.4))
@piece('yard', 'ramp')
def _(): wedge('#5b93b5', '#5b93b5', bev=.03); treads('#d8ecf2', 8, 1.7, .06); rampcol()
@piece('yard', 'half')
def _():
    for z, off in ((0, 0), (.4, .5), (.8, 0)):
        for i in (-1, 1): box(1.0, 1.96, .4, ['#d8cba6', '#c9ba90'][(z > .3) ^ (i > 0)], at=(i * .5, 0, z), bev=.16, seg=3)
    cbox(2, 2, 1.2)
@piece('yard', 'window')
def _(): opening('#8f6238', lambda z, h: course(z, 2) or box(2, 2, .1, '#efe4cf', at=(0, 0, .86), bev=.03), lambda z, h: box(2, 2, h, '#efe4cf', at=(0, 0, z), bev=.07))
@piece('yard', 'pillar')
def _(): box(.6, .6, S, '#a8743f', bev=.06); tube([(math.cos(t * .7) * .4, math.sin(t * .7) * .4, .1 + t * .16) for t in range(18)], .05, '#5e8a49', n=5); [ball(.2, '#86b964', at=(math.cos(t * 1.4) * .5, math.sin(t * 1.4) * .5, .3 + t * .3), sc=(1, 1, .3), n=7) for t in range(9)]; cbox(.7, .7, S)
@piece('yard', 'crate')
def _(): box(1.36, 1.36, 1.2, '#8f6238', at=(0, 0, .03), bev=.03); [(box(1.5, .1, .34, '#dcaa6e', at=(0, s * .7, .08 + i * .42), bev=.03, seg=1), box(.1, 1.5, .34, '#cf9a5c', at=(s * .7, 0, .08 + i * .42), bev=.03, seg=1)) for s in (-1, 1) for i in range(3)]; [ball(.27, c, 'gloss', p, n=12) for c, p in ((RED, (-.35, .3, 1.27)), ('#e8743a', (.3, .32, 1.28)), (SAGE, (0, -.3, 1.27)), (RED, (.42, -.33, 1.25)), (MUST, (-.45, -.32, 1.25)))]; cbox(1.5, 1.5, 1.35)
@piece('yard', 'barrel')
def _(): lathe([(0, 0), (.55, 0), (.78, 1), (.88, 1), (.9, 1.35), (.76, 1.35), (.74, 1.15), (0, 1.15)], '#d5764c', n=22, top='#e59468'); [ball(.42, ['#6fa355', '#86b964'][i % 2], at=(math.cos(i * 1.6) * .35, math.sin(i * 1.6) * .35, 1.45), n=9) for i in range(4)]; ccyl(.85, 1.5, n=10)
@piece('yard', 'deco')
def _(): cyl(.35, .4, '#d5764c', r2=.45, n=14); cyl(.06, 2, '#5e8a49', at=(0, 0, .3), n=7, bev=0); [ball(.34, MUST, at=(math.cos(i * .5236) * .45, -.1, 2.4 + math.sin(i * .5236) * .45), sc=(1, .3, 1), n=7) for i in range(12)]; ball(.36, DARK, at=(0, -.14, 2.4), sc=(1, .4, 1), n=12); [ball(.4, '#74a94f', at=(s * .35, 0, 1 + (s > 0) * .4), rot=(0, s * -30, 0), sc=(1, .6, .15), n=8) for s in (-1, 1)]

for n, f in P.items(): f(); done(n, ground=False, ao=.35, reach=.5)
save('public/sunny/kit')
