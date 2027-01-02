"""What stands about in the Keys: boats on trailers, on lifts and on racks, lobster traps, the cleaning table and its pelicans, signs on poles, green signs, mile markers, kayaks, tanks, traffic rails, coral rock, a few animals.
 heavy.sh blender blender -b --python keys1.py -- [name ...]     then pack.py geo, keys.py (places).   everything faces +z; boats bow to +z. own=1: colour from the table (props/place_keys.ts)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
_a = sys.argv; only = _a[_a.index('--') + 1:] if '--' in _a else []; sys.argv = [_a[0], '--', 'nothing at all']; import street as S, boats as BO; sys.argv = _a
from hard import *
G['lit'] = 19; G['beak'] = 20
def M(name, lods=3, **meta):
    def d(f):
        if not only or any(name.startswith(o) for o in only): make(name, built(f), lods, **meta)
        return f
    return d
L = lambda m, a, b, c: (a, b, c)[m.lod]; old = lambda m, c='#8a7f6c', r=.85: m.mat(c, WOOD, 0, r, 0, 0); rustm = lambda m, c='#a88a72': m.mat(c, RUST, .2, .8, 0, 0); tin = lambda m, c='#c4c8c8', r=.45: m.mat(c, GALV, .6, r, 0, 0); gel = BO.gel
pu = lambda m, *a: (m.push(*a), None)[1]   # (as a step in a chain of `or`: gives nothing back)
rn = lambda s: np.random.default_rng(s)
def blob(m, P, r, c, sides=10, lay=PLASTIC, rough=.8, own=0): m.mat(c, lay, 0, rough, 0, own); m.tube(P, r, sides, caps=False)
def wheel(m, x, y, z, r=.33, w=.2, hub='#d8dad8'): rubber(m); m.lathe([(r * .62, -w / 2), (r * .94, -w / 2), (r, -w * .32), (r, w * .32), (r * .94, w / 2), (r * .62, w / 2)], 20, at=(x, y, z), R=RZ(90)); tin(m, hub, .4); m.lathe([(0, -w * .3), (r * .62, -w * .42), (r * .62, w * .42), (0, w * .3)], 12, at=(x, y, z), R=RZ(90))
# ---- boats
def skiff(m, col='#eef0ee', own=1, tower=True, motor=True):
    """a flats skiff of five and a half metres, keel at -.35"""
    z, b, sh = BO.hull(m, 5.5, 2.0, .5, .68, .3, None, .84, .1, own, 2.3, col, '#e9ebea'); gel(m, '#e6e9e6'); BO.flat(m, z, b, sh - .02, .03); m.mat('#c9d2d0', PLASTIC, 0, .7); BO.flat(m, z, b * .74, sh + .004, .02, 1, int(len(z) * .52)); gel(m, '#f2f3f1'); m.box((0, .88, -.35), (.55, .72, .5), .06); pu(m, (0, 1.28, -.2), RX(-25)); m.mat('#1c262c', PLASTIC, .2, .05); m.box((0, 0, 0), (.5, .28, .012), 0); m.pop(); m.mat('#e2ded0', CLOTH, 0, .6); m.box((0, .78, -1.15), (.95, .42, .4), .05)
    if tower: alu(m, '#c9cdcd'); [m.tube([(x, .5, zz), (x * .8, 1.5, -1.95)], .018, 6) for x in (-.55, .55) for zz in (-2.35, -1.6)]; gel(m, '#e9ebe9'); m.box((0, 1.52, -1.95), (1.05, .05, .6), .015)
    if motor: BO.outboard(m, 0, -2.78, .12, .82, '#22262a')
    if m.lod < 2: steel(m); [m.box((s * .82, .57, zz), (.03, .03, .14), .006) for s in (-1, 1) for zz in (-2, 1.4)]; m.mat('#2a2c2d', PLASTIC, 0, .5); m.rod((.78, .62, -2.2), (.72, .66, 1.9), .012, 5)
def trailer(m, Lz=5.6, c='#c9cdcd'):
    tin(m, c); [m.tube([(s * .72, .52, -Lz / 2 + .3), (s * .72, .52, .7), (0, .5, Lz / 2 + 1.0)], .042, 6) for s in (-1, 1)]; [m.box((0, .5, z), (1.5, .07, .07), .008) for z in (-2.2, -.9, .6)]; m.box((0, .5, Lz / 2 + .7), (.08, .08, 1.3), .01); m.rod((-.9, .34, -.9), (.9, .34, -.9), .03, 6); [wheel(m, s * .98, .33, -.9) for s in (-1, 1)]; tin(m, c)
    for s in (-1, 1): q = np.linspace(.25, 2.9, L(m, 7, 5, 3)); m.grid([[(s * .98 + e, .36 + .44 * math.sin(a), -.9 - .44 * math.cos(a)) for a in q] for e in (-.13, .13)], two=True); m.box((s * .6, .68, -.6), (.09, .05, 2.6), .01)
    m.rod((.12, .0, Lz / 2 + .55), (.12, .62, Lz / 2 + .55), .028, 6); rubber(m); m.lathe([(.05, -.03), (.09, -.03), (.09, .03), (.05, .03)], 10, at=(.12, .09, Lz / 2 + .55), R=RZ(90)); m.mat('#8e1f1b', PLASTIC, 0, .4); [m.box((s * .82, .46, -Lz / 2 + .28), (.16, .09, .03), .004) for s in (-1, 1)]
@M('k_skiff', box=(1.05, 1.5, 3.1), mass=880, reach=.9)
def _(m): trailer(m); pu(m, (0, 1.0, -.1)); skiff(m); m.pop()
@M('k_tarp', box=(1.15, 1.7, 3.2), mass=980, reach=.9)
def _(m):  # one that has not been in the water for a while: a sheet over it, tied down, a wheel gone
    trailer(m, c='#a89c90'); pu(m, (0, 1.0, -.1)); BO.hull(m, 5.8, 2.2, .55, .78, .33, None, .82, .12, 0, 2.4, '#d6d6cd', '#6d2a26'); BO.outboard(m, 0, -2.95, .15, .85, '#3a3f42'); n, k = L(m, 17, 9, 5), L(m, 9, 7, 5); r = rn(4); z = np.linspace(-2.75, 2.85, n); f = r.normal(0, .02, (n, k)); P = []
    for i, zz in enumerate(z): w = 1.16 * (1 if zz < .2 else max(.06, 1 - ((zz - .2) / 2.75) ** 2.3)); top = .60 + .42 * math.exp(-((zz + .4) / 1.7) ** 2) + .12 * max(0, zz / 2.8); P.append([(w * math.sin(a), .36 + (top - .36) * max(0, math.cos(a)) ** .7 + f[i, j] - (.12 if abs(a) > 1.5 else 0), zz) for j, a in enumerate(np.linspace(-1.62, 1.62, k))])
    m.mat('#ffffff', CLOTH, 0, .75, 0, 1); m.grid(P, flip=True); m.pop(); m.mat('#e8e2d0', CLOTH, 0, .9)
    if m.lod < 2: [m.tube([(-1.1, 1.3, zz), (-.75, .55, zz + .1)], .007, 4) for zz in (-2, -.6, .9)]; [m.tube([(1.1, 1.3, zz), (.75, .55, zz - .1)], .007, 4) for zz in (-1.7, -.2, 1.2)]
    conc(m, '#a9a498'); [m.box((x, .1, zz), (.4, .2, .2), .01) for x, zz in ((-.72, -2.3), (.72, -2.2), (0, 3.2))]
def pile_(m, x, z, h, y0=-2.6, r=.14, cap=True): m.mat('#5c5546', WOOD, 0, .9, 0, 0); m.lathe([(r * 1.05, y0), (r * 1.02, .35)], 10, at=(x, 0, z)); old(m, '#8d8271'); m.lathe([(r * 1.02, .35), (r * .94, h), (0, h + .01)], 10, at=(x, 0, z)); cap and (m.mat('#ecebe4', PLASTIC, 0, .5), m.lathe([(r * 1.1, h - .06), (r * 1.1, h), (.02, h + .22), (0, h + .22)], 10, at=(x, 0, z)))
@M('k_lift', lods=3, mass=3000, reach=1.2)
def _(m):  # four piles, two beams with their motors, the boat hung up out of the salt; waterline at 0
    [pile_(m, x, z, 3.7) for x in (-1.75, 1.75) for z in (-1.7, 1.5)]; alu(m, '#c3c7c7', .4); [m.box((x, 3.5, -.1), (.12, .22, 4.3), .01) for x in (-1.75, 1.75)]; [m.box((0, 1.3, z), (3.3, .16, .12), .01) for z in (-1.3, 1.2)]; [m.rod((x, 1.35, z), (x, 3.45, z), .008, 4, False) for x in (-1.62, 1.62) for z in (-1.3, 1.2)]; [m.box((x * 1.0, 3.72, 1.65), (.3, .26, .42), .03) for x in (-1.75, 1.75)]; old(m); [m.box((x, 1.46, 0), (.1, .16, 3.2), .01) for x in (-.55, .55)]; pu(m, (0, 1.86, -.1)); skiff(m, tower=False); m.pop()
def sport(m):
    """a charter boat of eleven and a half metres: long foredeck, a house with a flying bridge, an open cockpit, a tuna tower, outriggers laid back"""
    Lz, W = 11.6, 3.9; z, b, sh = BO.hull(m, Lz, W, 1.05, 2.15, .7, None, .82, .22, 1, 2.2, '#f2f3f1', '#23324a'); gel(m, '#f3f4f2'); BO.flat(m, z, b, sh - .03, .05, int(len(z) * .36)); BO.teak(m); BO.flat(m, z, b, np.full(len(z), .55), .16, 0, int(len(z) * .4)); y = BO.tier(m, -1.6, 2.3, 2.9, 1.2, 2.75, 1.0, .02, (.42, .84), .8, 1, .12, .05, over=(.9, 0)); gel(m, '#f3f4f2'); m.box((0, y + .4, .9), (2.2, .75, .08), .03); [m.box((s * 1.1, y + .35, -.2), (.06, .65, 2.2), .02) for s in (-1, 1)]; m.box((0, y + .55, .35), (1.1, .7, .5), .06); BO.seat(m, (0, y + .45, -.7), (.8, .5, .5), (0, -1)); alu(m, '#dfe3e4', .25)
    [m.tube([(s * 1.05, y, zz), (s * .85, y + 2.1, zz * .8), (s * .62, y + 4.0, zz * .5 - .1)], .026, 6) for s in (-1, 1) for zz in (1.0, -1.2)]; m.mat('#f0f1ee', CLOTH, 0, .6); m.box((0, y + 2.12, -.1), (2.2, .07, 2.3), .03); m.box((0, y + 4.05, -.1), (1.3, .06, 1.0), .02); alu(m, '#dfe3e4', .25); [m.tube([(s * .62, y + 4.7, zz) for zz in (.35, -.55)], .018, 5) for s in (-1, 1)]; [m.rod((s * .62, y + 4.05, zz), (s * .62, y + 4.7, zz), .015, 5) for s in (-1, 1) for zz in (.35, -.55)]
    for s in (-1, 1): steel(m, '#d6dada', .3); m.tube([(s * 1.5, 1.5, .2), (s * 2.0, 4.6, -1.8), (s * 2.55, 7.6, -3.9)], np.array([.03, .022, .008]), 5); m.lod < 2 and [m.rod((s * 1.6 + e, 1.2, -1.9 - .5 * i), (s * 1.9 + e, 3.0, -2.6 - .5 * i), .009, 4) for i in range(3) for e in (0,)]
    pu(m, (0, .55, -3.2)); m.mat('#efeee8', PLASTIC, 0, .4); m.lathe([(.06, 0), (.06, .5), (.0, .5)], 8); m.box((0, .62, 0), (.6, .1, .55), .03); m.box((0, .95, -.26), (.6, .6, .07), .03); m.pop(); picture(m, UV('boat1'), rect(1.7, .27), (0, .72, -Lz / 2 - .013), RY(180)); BO.rail(m, z, b, sh, .6, int(len(z) * .5), None, 1, 2); glow(m, 'anchor'); m.lathe([(0, y + 4.8), (.04, y + 4.84), (0, y + 4.92)], 6, at=(0, 0, -.1)); m.lod < 2 and [BO.fender(m, 1.98, .6, q) for q in (-3.4, 0)]
@M('k_sport', lods=3, reach=1.6, L=12)
def _(m): sport(m)
@M('k_rack', box=(5.4, 7.6, 3.3), mass=90000, reach=1.6, rays=10)
def _(m):  # open shelves for boats, three high, two bays: galvanised steel going brown at its feet; the boats are k_racked (keys.py)
    tin(m, '#9aa3a3', .55); [m.box((x, 3.75, z), (.2, 7.5, .2), .01 if m.lod == 0 else 0) for x in (-5.2, 0, 5.2) for z in (-2.4, 1.6)]
    for y in (.6, 3.1, 5.6):
        tin(m, '#9aa3a3', .55); [m.box((0, y, z), (10.6, .2, .14), 0) for z in (-2.4, 1.6)]; [m.box((x, y - .02, -.4), (.14, .16, 4.2), 0) for x in (-5.1, -2.6, -.1, .1, 2.6, 5.1)]; m.mat('#3b3f40', RUBBER, 0, .9); m.lod < 2 and [m.box((x + s_ * .42, y + .1, -.4), (.14, .06, 3.6), 0) for x in (-3.85, -1.35, 1.35, 3.85) for s_ in (-1, 1)]
    tin(m, '#9aa3a3', .55); [m.box((x, 7.5, -.4), (.14, .2, 4.4), 0) for x in (-5.2, 0, 5.2)]
    if m.lod < 2: [m.rod((x, .3, -2.42), (x + 5.2 * d, 2.9, -2.42), .02, 3, False) for x, d in ((-5.2, 1), (5.2, -1))]; [m.rod((x, 3.3, -2.42), (x + 5.2 * d, 5.4, -2.42), .02, 3, False) for x, d in ((0, 1), (0, -1))]; rustm(m, '#8a6448'); [m.box((x, .22, z), (.215, .45, .215), 0) for x in (-5.2, 0, 5.2) for z in (-2.4, 1.6)]; conc(m); [m.box((x, .02, z), (.55, .1, .55), 0) for x in (-5.2, 0, 5.2) for z in (-2.4, 1.6)]
@M('k_kayaks', box=(1.5, 1.6, .5), mass=140, knock='light')
def _(m):  # six of them on a rack of old boards
    old(m, '#9b8b72'); [m.box((x, .8, z), (.09, 1.65, .09), .005) for x in (-1.0, 1.0) for z in (-.45, .45)]; [m.box((x, y, 0), (.07, .07, 1.3), .004) for x in (-1.0, 1.0) for y in (.35, .85, 1.35)]
    for i, (y, z, c) in enumerate([(y, z, c) for (y, z), c in zip(((.5, -.33), (.5, .33), (1.0, -.33), (1.0, .33), (1.5, -.3), (1.5, .34)), ('#e9b424', '#d9512c', '#2f8f9d', '#e9b424', '#7fae3c', '#d9512c'))]): q = np.linspace(0, 1, L(m, 13, 7, 5)); w = .33 * np.sin(q * math.pi) ** .62 + .01; plastic(m, c, .45); m.lathe(np.c_[w, q * 3.2 - 1.6], L(m, 14, 14, 14), at=(0, y, z), R=RZ(90 + (i % 3 - 1) * 1.2), squash=(.52, 1), crease=80); m.lod == 0 and (m.mat('#1b1d1f', PLASTIC, 0, .7), m.lathe([(.0, .001), (.2, .0)], 14, at=(-.1, y + .165, z), squash=(1.9, 1)))
# ---- the lobster trade
def walltrap(m, x, y, z, a, c, lid=False, tilt=0.0, seed=0, plain=False):
    """one trap of the stack: thin slats round a dark inside, each board its own grey; older ones mossy or bleached, a few new; some with the owner's paint on a post. Further off: the dark inside with three boards across it, never a plain box"""
    col = ('#a79a82', '#bcae8e', '#827a69', '#9d9a8e', '#777a60', '#b59a70', '#918571')[c % 7]; g = rn(int(c * 131 + abs(y * 37) + abs(x * 911) + abs(seed) * 7) + 5); tone = lambda lo=.82, hi=1.12: tuple(np.clip(hexc(col) * (g.uniform(lo, hi) if not plain else round((lo + hi) * 10) / 20), 0, 1))   # (plain: one grey a trap, which packs to half: the loose ones are in every yard's first load)
    pu(m, (x, y + .21, z), RY(a) @ RZ(tilt)); pu(m, (0, -.21, 0))
    if m.lod:
        if m.lod == 2: m.mat(tone(.66, .74), WOOD, 0, .95, 0, 0); m.box((0, .2, 0), (.78, .39, .54), 0); m.pop(); m.pop(); return
        m.mat('#1f1b15', CONC, 0, .97); m.box((0, .2, 0), (.74, .37, .50), 0)
        for yy, h in ((.04, .058), (.213, .044), (.388, .046)): m.mat(tone(), WOOD, 0, .92, 0, 0); m.box((g.normal() * .012, yy, 0), (.8, h, .562), 0)
        m.mat(tone(.8, .95), WOOD, 0, .92, 0, 0); [m.box((s * .375, .21, 0), (.05, .42, .57), 0) for s in (-1, 1)]; m.pop(); m.pop(); return
    m.mat('#2a261f', CONC, 0, .97); m.box((0, .19, 0), (.70, .33, .47), 0); gone = int(g.integers(14)); n = 0
    for yy in (.028, .122, .216, .31, .396):
        for s in (-1, 1):
            n += 1
            if n - 1 == gone and yy < .39: continue
            m.mat(tone(), WOOD, 0, .9, 0, 0); pu(m, (g.normal() * .012, yy + g.normal() * .006, s * .272), RZ(0 if plain else g.normal() * 1.1) @ RY(0 if plain else g.normal() * .8)); m.box((0, 0, 0), (.805 if plain else .81 - g.random() * .025, .048 if plain else .042 + g.random() * .012, .017), 0); m.pop()
        for s in (-1, 1): m.mat(tone(.74, 1.0), WOOD, 0, .9, 0, 0); m.box((s * .392, yy, g.normal() * .006), (.017, .046, .55), 0)
    for k, xx in enumerate((-.375, .375)):
        for t in (-1, 1): m.mat(tone(.68, .92), WOOD, 0, .92, 0, 0); m.box((xx, .21, t * .258), (.05, .428, .05), 0)
    m.mat(tone(.8, 1.0), WOOD, 0, .92, 0, 0); m.box((g.normal() * .05, .21, .287), (.042, .415, .012), 0)
    if g.random() < .3: m.mat(('#2f6f8a', '#b4452f', '#c9a23a', '#4d7a52')[int(g.integers(4))], PLASTIC, 0, .8); m.box((-.375, .3, .286), (.052, .09, .004), 0)
    if g.random() < .22: m.mat('#5d7f76', CLOTH, 0, .93); m.tube([(.12, .41, .29), (.16 + g.normal() * .03, .2, .3), (.1 + g.normal() * .05, .03 - g.random() * .12, .3)], .008, 3, False)
    if lid:
        for xx in (-.31, -.16, 0, .16, .31): m.mat(tone(), WOOD, 0, .9, 0, 0); m.box((xx + g.normal() * .008, .427, g.normal() * .012), (.085, .017, .58), 0)
    m.pop(); m.pop()
TRAPN = [0]
def trap(m, c=0): TRAPN[0] += 1; walltrap(m, 0, 0, 0, 0, c * 2 + TRAPN[0] % 3, True, (TRAPN[0] * 7 % 5 - 2) * .7, TRAPN[0], True)   # (see walltrap above)
def buoy(m, x, y, z, c, c2, tilt=0): pu(m, (x, y, z), RX(tilt)); m.mat(c, PLASTIC, 0, .75, 0, 0); m.lathe([(.02, -.17), (.075, -.13), (.085, -.02), (.085, .02)], 9); m.mat(c2, PLASTIC, 0, .75, 0, 0); m.lathe([(.085, .02), (.075, .12), (.03, .17), (0, .17)], 9); m.pop()
BU = ['#e9572e', '#f2c53a', '#f4f1e6', '#2f8f9d', '#d43f6b', '#6fa63d', '#27507a']
@M('k_traps', box=(1.35, 1.8, .66), mass=420, reach=.7)
def _(m):  # out of season they stand in every yard, four high
    r = rn(3)
    for i, x in enumerate((-.88, 0, .88)):
        for j in range((4, 4, 3)[i]): pu(m, (x + r.normal() * .05, j * .432, r.normal() * .06), RY(r.normal() * 7)); trap(m, int(r.integers(3))); m.pop()
    if m.lod < 2: [buoy(m, .75 + .16 * k, 1.42 + .04 * k, .05 * (k % 2), BU[k], BU[(k + 2) % 7], 80 + 9 * k) for k in range(4)]; m.mat('#3f7f78', CLOTH, 0, .9); q = np.linspace(0, 14, L(m, 40, 16, 5)); m.tube(np.stack([.95 + .14 * np.cos(q), 1.36 + .008 * q, .12 * np.sin(q)], 1), .012, 4)
@M('k_traps_b', box=(.95, 1.0, 1.0), mass=260, reach=.7)
def _(m):  # the end of the row, half fallen over
    r = rn(9)
    for x, y, z, a, t in ((-.42, 0, -.5, 4, 0), (.45, 0, -.45, -3, 0), (-.4, .435, -.48, -5, 0), (-.35, 0, .3, 12, 0), (.6, .02, .5, 38, 0), (.42, .47, -.3, 24, 14)): pu(m, (x, y, z), RY(a) @ RX(t)); trap(m, int(r.integers(3))); m.pop()
    [buoy(m, -.2 + .2 * k, .09, .95 + .08 * (k % 2), BU[k + 2], BU[k], 82) for k in range(4)]
@M('k_buoys', box=(1.3, 1.9, .08), mass=45)
def _(m):  # floats that have washed up, on a line between two posts: the wall paper of the Keys
    old(m); [m.box((x, .95, 0), (.1, 2.0, .1), .006) for x in (-1.25, 1.25)]; m.box((0, 1.82, 0), (2.6, .09, .05), .004); m.box((0, 1.05, 0), (2.6, .09, .05), .004); r = rn(5)
    for i in range(L(m, 17, 17, 8)): x = -1.12 + 2.24 * (i + .5) / L(m, 17, 17, 8); y = 1.52 - .16 * r.random() - (.72 if i % 2 else 0); buoy(m, x, y, .08, BU[int(r.integers(7))], BU[int(r.integers(7))], r.normal() * 5); m.lod == 0 and (m.mat('#d9d2bd', CLOTH, 0, .9), m.rod((x, y + .16, .08), (x, 1.82 if not i % 2 else 1.08, .04), .005, 3, False))
def bird(m, c, neck, belly, beak, h, beaklen, legs, legc, fat=.13, code='beak'):
    """a standing bird: body, folded wings, neck in an S, head; what moves is marked by its share (w)"""
    P = np.array([(0, legs + fat * .5, -fat * 2.6), (0, legs + fat * .75, -fat * 1.2), (0, legs + fat * .95, 0), (0, legs + fat * 1.35, fat * .95), (0, legs + fat * 1.9, fat * 1.35)]); m.mat(belly, CLOTH, 0, .85, 0, 0); m.tube(P, np.array([.25, .8, 1.0, .8, .34]) * fat, 10); m.mat(c, CLOTH, 0, .85, 0, 0); [pu(m, (s * fat * .72, legs + fat * 1.05, -fat * .55), RX(14) @ RY(-6 * s)) or m.lathe([(0, -fat * 1.75), (fat * .42, -fat * .9), (fat * .62, 0), (fat * .42, fat * .9), (0, fat * 1.35)], 8, R=RX(90), squash=(.34, 1)) or m.pop() for s in (-1, 1)]
    y0 = legs + fat * 1.6; t = np.linspace(0, 1, L(m, 9, 6, 4)); w = np.zeros((len(t), 4)); w[:, 1] = .85; w[:, 2] = G[code] / 255; w[:, 3] = t; N = np.stack([0 * t, y0 + (h - y0) * t, fat * 1.2 + fat * .9 * np.sin(t * 5.2) * (1 - t * .5)], 1); m.mat(neck, CLOTH, 0, .85, G[code], 0); m.tube(N, fat * (.42 - .2 * t), 8, w=w); H = N[-1]; m.par = V(0, .8, G[code] / 255, 1); m.lathe([(0, -fat * .34), (fat * .3, -fat * .12), (fat * .32, fat * .1), (0, fat * .36)], 9, at=H, squash=(.85, 1.25)); m.mat(beak, PLASTIC, 0, .5, G[code], 1); m.tube([H + V(0, .0, fat * .25), H + V(0, -beaklen * .22, beaklen * .6), H + V(0, -beaklen * .45, beaklen)], np.array([.13, .09, .02]) * fat * 1.3, 6); m.mat(legc, PLASTIC, 0, .7, 0, 0); [m.rod((s * fat * .4, 0, 0), (s * fat * .4, legs + fat * .3, -.01), fat * .08, 5, False) for s in (-1, 1)]; m.lod < 2 and [m.box((s * fat * .4, .006, fat * .25), (fat * .4, .012, fat * .7), 0) for s in (-1, 1)]
def pelican(m): bird(m, '#6d655b', '#ddd3bd', '#574f47', '#a08a63', .74, .34, .1, '#3a3835', .15)
@M('k_pelican', lods=3, mass=4, knock='light', reach=.3)
def _(m): pelican(m)
@M('k_egret', lods=3, mass=2, knock='light', reach=.3)
def _(m): bird(m, '#f4f4f0', '#f6f6f2', '#efefe9', '#e2a527', .92, .16, .42, '#1c1c1c', .095)
@M('k_rooster', lods=3, mass=3, knock='light', reach=.3)
def _(m):
    bird(m, '#8a3a1c', '#c8752a', '#2a1d18', '#c9a13d', .5, .05, .15, '#c49a3a', .1); m.mat('#c22a1e', CLOTH, 0, .7, G['beak'], 1); m.box((0, .565, .16), (.012, .07, .09), .004); m.box((0, .45, .2), (.012, .06, .03), .004)
    for i in range(L(m, 7, 5, 3)): m.mat(('#16322c', '#1d2f3f', '#5a2a18')[i % 3], CLOTH, 0, .5, 0, 0); q = np.linspace(0, 1, 6); a = .25 + i * .07; m.grid([[((i - 3) * .012 + e, .27 + .30 * math.sin(k * 2.1) * (1.1 - a), -.2 - .32 * k * (.7 + a)) for k in q] for e in (-.016, .016)], two=True)
@M('k_iguana', lods=3, mass=4, knock='light', reach=.25)
def _(m):  # a metre and a half of it, most of it tail, warming itself on the wall
    m.mat('#6f8a4c', CLOTH, 0, .8, 0, 0); t = np.linspace(0, 1, L(m, 17, 9, 6)); z = .42 - 1.45 * t; P = np.stack([.10 * np.sin(t * 5.5) * t, .095 - .07 * np.clip((t - .35) / .4, 0, 1), z], 1); m.tube(P, np.interp(t, [0, .08, .16, .3, .42, .6, 1], [.03, .045, .042, .075, .055, .025, .004]), 9); m.mat('#7e8f58', CLOTH, 0, .8, 0, 0); m.box((0, .135, .47), (.07, .055, .13), .022); [m.tube([(s * .05, .1, zz), (s * .16, .1, zz + .03), (s * .18, .01, zz + .08)], .017, 6) for s in (-1, 1) for zz in (.24, -.14)]
    if m.lod < 2: m.mat('#97a05e', CLOTH, 0, .8, 0, 0); [pu(m, (P[int(k * (len(t) - 1))][0], .16 - .05 * k, .36 - 1.2 * k)) or m.box((0, 0, 0), (.006, .05 * (1 - k), .02), 0) or m.pop() for k in np.linspace(0, .6, L(m, 16, 7, 0))]; m.box((0, .085, .44), (.008, .07, .06), .003)
@M('k_clean', box=(1.2, 1.0, .42), mass=160)
def _(m):  # where the catch is cut up: a white table with a tap, a hose, a bucket; pelicans know the hour
    old(m, '#9d8f78'); [m.box((x, .45, z), (.09, .95, .09), .005) for x in (-1.05, 1.05) for z in (-.3, .3)]; m.box((0, .3, 0), (2.1, .04, .6), .004); plastic(m, '#eef0ec', .4); m.box((0, .93, 0), (2.4, .05, .82), .015); m.box((0, 1.04, -.4), (2.4, .2, .03), .008); m.mat('#c8b9a6', PLASTIC, 0, .6); m.box((-.45, .96, .02), (.8, .02, .4), .004); steel(m); m.tube([(.6, .95, -.33), (.6, 1.3, -.33), (.6, 1.34, -.24), (.6, 1.25, -.18)], .016, 7); m.mat('#c7cdca', STEEL, .7, .4); m.box((.62, .955, .02), (.5, .012, .4), 0); plastic(m, '#f0efe8', .5); m.lathe([(.13, 0), (.16, .34), (.165, .345), (.15, .33), (.12, .02), (0, .02)], 14, at=(1.45, 0, .25))
    m.mat('#a9b2ae', PLASTIC, .2, .3); [pu(m, (-.62 + i * .22, .985, .05), RY(80 + 8 * i)) or m.lathe([(0, -.22), (.05, -.1), (.055, .05), (.02, .16), (.06, .22), (0, .22)], 8, R=RZ(90), squash=(.45, 1)) or m.pop() for i in range(3)]; m.mat('#2f7f5a', RUBBER, 0, .6); q = np.linspace(0, 13, L(m, 40, 16, 6)); m.tube(np.stack([-1.5 + (.2 + .004 * q) * np.cos(q), .02 + .006 * q, .1 + (.2 + .004 * q) * np.sin(q)], 1), .014, 5)
@M('k_catch', box=(1.75, 2.9, .12), mass=120)
def _(m):  # the board where people have themselves photographed beside a fish
    old(m, '#8f7f68'); [m.box((x, 1.4, 0), (.14, 2.9, .14), .008) for x in (-1.6, 1.6)]; m.box((0, 2.05, 0), (3.2, .1, .1), .006); plate(m, 'k_catch', rect(3.0, .72), (0, 2.5, .08), th=.03, back='#8f7f68', two=True); steel(m); r = rn(2)
    for i, x in enumerate((-1.1, -.55, .1, .7, 1.2)): m.rod((x, 2.0, 0), (x, 1.86, .03), .008, 4); l = (.95, .7, 1.15, .6, .8)[i]; m.mat(('#8fa39a', '#c77a52', '#9fb0a0', '#c77a52', '#8d9aa0')[i], PLASTIC, .15, .35); m.lathe([(0, -l), (.10 * l + .02, -l * .97), (.02, -l * .82), (.09 * l + .03, -l * .5), (.1 * l + .03, -l * .28), (.03, -.02), (0, 0)], 9, at=(x, 1.86, .05), squash=(1, .42), crease=70)
# ---- tanks, machines
@M('k_tank', box=(.95, 1.25, .5), mass=600)
def _(m):  # gas for the kitchen
    conc(m); [m.box((x, .1, 0), (.25, .3, .7), .01) for x in (-.55, .55)]; paint(m, '#e6e5dd', .4); a = np.linspace(-math.pi / 2, math.pi / 2, L(m, 9, 7, 5)); m.lathe(np.r_[np.c_[.42 * np.cos(a[:len(a) // 2 + 1]), -.62 + .3 * np.sin(a[:len(a) // 2 + 1])], np.c_[.42 * np.cos(a[len(a) // 2:]), .62 + .3 * np.sin(a[len(a) // 2:])]], 20, at=(0, .7, 0), R=RZ(90), crease=60); m.lathe([(.16, 0), (.16, .15), (.12, .19), (0, .2)], 12, at=(0, 1.08, 0))
@M('k_ice', box=(1.0, 2.0, .42), mass=260)
def _(m): plastic(m, '#e8ebec', .35); m.box((0, 1.02, 0), (1.95, 1.9, .8), .02); m.mat('#17191a', PLASTIC, 0, .7); m.box((0, .05, 0), (1.85, .12, .7), 0); galv(m); [m.box((s * .06, .95, .43), (.03, .34, .05), .006) for s in (-1, 1)]; m.mat('#aeb6ba', PLASTIC, 0, .5); m.box((0, .95, .403), (.015, 1.6, .004), 0); [picture(m, UV('k_ice'), rect(.86, .67), (s * .47, 1.55, .404), code=0) for s in (-1, 1)]
@M('k_lp', box=(.95, 1.85, .4), mass=190)
def _(m):  # a cage of gas bottles
    tin(m, '#c9cdca'); [m.box((x, .92, z), (.05, 1.8, .05), .004) for x in (-.92, .92) for z in (-.36, .36)]; [m.box((0, y, z), (1.85, .04, .04), .003) for y in (.06, .92, 1.8) for z in (-.36, .36)]; m.box((0, 1.82, 0), (1.95, .03, .82), .004); m.mat('#aeb4b6', MESH, .7, .45, G['glass']); [m.grid([[(x, .05, z), (x, 1.8, z)] for x in (-.9, .9)], np.array([[(0, 0), (0, 1.75)], [(1.8, 0), (1.8, 1.75)]]), two=True) for z in (.38,)]; plate(m, 'k_lp', rect(.95, .73), (0, 1.36, .4))
    for y in (.08, .94):
        for x in np.arange(-.72, .8, .36): paint(m, '#dfe0da', .45); m.lathe([(.13, 0), (.155, .06), (.155, .32), (.1, .42), (0, .43)], 10, at=(x, y, 0)); m.lathe([(.1, .42), (.1, .5)], 8, at=(x, y, 0))
@M('k_pump', box=(.42, 1.75, .3), mass=420, lamps=[(0, 1.9, .2)])
def _(m):  # fuel, for boats and for cars
    conc(m); m.box((0, .07, 0), (1.0, .2, .8), .02); plastic(m, '#e9ebe7', .35); m.box((0, .95, 0), (.72, 1.6, .5), .03); paint(m, '#1c7f8c', .35); m.box((0, 1.66, 0), (.76, .28, .54), .03); m.box((0, .35, 0), (.74, .22, .52), .02); glow(m, 'screen', '#33413a'); [m.box((0, 1.33, s * .252), (.42, .22, .006), 0) for s in (-1, 1)]; m.mat('#17191a', PLASTIC, 0, .5); [m.box((s * .39, 1.05, 0), (.06, .4, .16), .02) for s in (-1, 1)]; rubber(m); t = np.linspace(0, 1, L(m, 12, 7, 4)); [m.tube(np.stack([s * (.4 + .16 * np.sin(t * math.pi)), 1.7 - 1.35 * np.sin(t * math.pi) ** 1.0 * .9 - .6 * t, .12 - .1 * t], 1), .017, 6) for s in (-1, 1)]
@M('k_box', post=(.09, 1.25, .1), mass=14)
def _(m):  # a letter box on a post, the flag up on some
    old(m, '#a4977f'); m.box((0, .5, -.05), (.1, 1.1, .1), .006); m.box((0, 1.04, .08), (.09, .06, .42), .004); m.mat('#ffffff', PAINT, .1, .45, 0, 1); a = np.linspace(0, math.pi, L(m, 9, 6, 4)); o = [(.085, 0)] + [(.085 * math.cos(t), .12 + .085 * math.sin(t)) for t in a] + [(-.085, 0)]; m.prism(o, .48, (0, 1.07, .12), b=.004); m.mat('#b3221f', PAINT, 0, .4); m.box((.093, 1.22, .22), (.008, .16, .03), 0); m.box((.093, 1.28, .26), (.008, .045, .09), 0)
@M('k_picnic', box=(.95, .8, .8), mass=75)
def _(m):
    old(m, '#8f7a5c'); m.mat('#97805f', WOOD, 0, .85, 0, 0); [m.box((0, .75, z), (1.85, .04, .135), .004) for z in np.arange(5) * .15 - .3]; [m.box((0, .44, s * z), (1.85, .04, .135), .004) for s in (-1, 1) for z in (.64, .79)]; [(m.rod((x, 0, s * .72), (x, .74, s * .22), .045, 4)) for x in (-.65, .65) for s in (-1, 1)]; [m.box((x, .42, 0), (.05, .1, 1.6), .003) for x in (-.62, .62)]
@M('k_line', lods=3, mass=20, knock='light')
def _(m):  # washing in the wind
    galv(m, '#b9bdbb', .5); [(m.rod((x, -.2, 0), (x, 1.95, 0), .028, 7), m.rod((x, 1.93, -.45), (x, 1.93, .45), .02, 6)) for x in (-2.4, 2.4)]; q = np.linspace(-1, 1, 7); m.mat('#e6e2d6', CLOTH, 0, .8); [m.tube(np.stack([q * 2.4, 1.93 - .09 * (1 - q * q), 0 * q + z], 1), .004, 3, False) for z in (-.4, .4)]
    for i, (x, w, h, z, c) in enumerate(((-1.75, .8, 1.25, .4, '#e8e4d8'), (-.8, .75, 1.2, .4, '#4f95a6'), (.15, .5, .6, .4, '#d9705a'), (.8, .5, .62, .4, '#f2efe6'), (1.6, .8, 1.3, .4, '#e6c35a'), (-1.1, .5, .65, -.4, '#33475a'), (1.2, .75, 1.15, -.4, '#f0eee6'))): m.mat(c, CLOTH, 0, .95, G['cloth'], 0); u = np.linspace(0, 1, L(m, 7, 4, 2)); m.grid([[(x + w * (a - .5), 1.86 - h * b, z + .03 * math.sin(a * 9 + i) * (.3 + b)) for b in u] for a in u], two=True)
@M('k_dive', post=(.05, 5.6, .5), mass=60)
def _(m):  # the red flag with the white bar
    galv(m, '#d2d5d3', .4); m.lathe([(.045, 0), (.035, 5.5), (0, 5.55)], 10); n = L(m, 13, 7, 3); a = np.linspace(0, 1, n)
    for lo, hi, c in ((0, 1, '#c81f27'),): pass
    f = lambda u, v: (.05 + 1.7 * u, 5.4 - 1.15 * v, .0); w = np.empty((n, 2, 4)); w[:] = V(0, .9, G['flag'] / 255 if 'flag' in G else 18 / 255, 0); w[..., 3] = a[:, None]
    band = lambda u: (max(0, u - .14) / 1.0, min(1, u + .14 / 1.0))
    for k in range(3): P = [[f(u, v) for v in ((0, band(u)[0]) if k == 0 else band(u) if k == 1 else (band(u)[1], 1))] for u in a]; m.mat('#f4f2ec' if k == 1 else '#c81f27', CLOTH, 0, .9, 0, 0); m.grid(P, w=w, two=True)
# ---- signs on poles
def polesign(m, name, w, h, y, poles, col='#4a5052', frame='#22262a', arrow=False, code='lit'):
    galv(m, col, .5); [m.lathe([(.09, -.3), (.075, y + h * .5)], 10, at=(x, 0, 0)) for x in poles]; paint(m, frame, .45); m.box((0, y, 0), (w + .12, h + .12, .26), .02); [picture(m, UV(name), rect(w, h), (0, y, s * .134), RY(0 if s > 0 else 180), code=G[code]) for s in (-1, 1)]
    if arrow:  # an arrow of tin with bulbs
        paint(m, '#c23a26', .4); A = [(-w * .75, y + h * .5 + .25), (w * .55, y + h * .5 + .25), (w * .55, y + h * .5 + .75), (-w * .75, y + h * .5 + .75), (-w * .75, y + h * .5 + .95), (-w * 1.05, y + h * .5 + .5), (-w * .75, y + h * .5 + .05)]; m.prism(A, .14, (0, 0, 0), b=.01); glow(m, 'bulb', '#ffd894'); m.lod < 2 and [m.lathe([(.035, 0), (.03, .03), (0, .045)], 6, at=(x, yy, s * .07), R=RX(90 * s)) for x in np.linspace(-w * .85, w * .5, 9) for yy in (y + h * .5 + .33, y + h * .5 + .67) for s in (-1, 1)]
@M('k_sign_bait', post=(.12, 5, .8), mass=300)
def _(m): polesign(m, 'k_bait', 2.0, 2.3, 4.3, (0,), arrow=True)
@M('k_sign_motel', post=(.16, 6, .9), mass=700, lamps=[(0, 5.2, .9)])
def _(m):
    polesign(m, 'k_motel', 2.6, 3.0, 4.9, (-.9, .9), '#d9dcd6', '#e9785a'); paint(m, '#35a7a0', .4); m.box((0, 6.75, 0), (3.1, .22, .34), .03); glow(m, 'bulb', '#ff9ab8'); m.lod < 2 and [m.lathe([(.04, 0), (0, .05)], 6, at=(x, 6.75, s * .17), R=RX(90 * s)) for x in np.linspace(-1.4, 1.4, 12) for s in (-1, 1)]; paint(m, '#8b7a63', .7); q = V(0, 6.86, 0); pu(m, q, RY(90), 1.7); pelican(m); m.pop(); conc(m, '#c9bfa8'); m.box((0, .2, 0), (2.6, .6, .8), .05)
@M('k_sign_diner', post=(.12, 5, .8), mass=320)
def _(m): polesign(m, 'k_diner', 1.9, 2.2, 3.9, (-.7, .7), '#e9e6da', '#d9583f')
@M('k_sign_gas', post=(.2, 6.5, .9), mass=900, lamps=[(0, 5.0, 1.2)])
def _(m): polesign(m, 'k_gas', 2.2, 3.0, 5.3, (-.8, .8), '#dfe2de', '#1c7f8c')
@M('k_sign_marina', post=(.12, 3, .7), mass=220)
def _(m):
    old(m, '#77705f'); [m.lathe([(.15, -.3), (.14, 3.1), (0, 3.2)], 9, at=(x, 0, 0)) for x in (-1.7, 1.7)]; plate(m, 'k_marina', rect(3.1, 1.28), (0, 2.1, 0), th=.06, back='#d8d3c4', two=True); m.mat('#d9cba6', CLOTH, 0, .9); [m.tube([(x + .16 * math.cos(a), 1.0 + .012 * a, .16 * math.sin(a)) for a in np.linspace(0, 18, L(m, 30, 14, 5))], .025, 5) for x in (-1.7, 1.7)]
for i in range(8):
    @M(f'k_plank{i}', post=(.05, 1.4, .1), mass=22)
    def _(m, i=i): old(m); [m.box((x, .62, -.03), (.07, 1.5, .06), .004) for x in (-.6, .6)]; pu(m, (0, 1.05, 0), RZ((1.4, -2.2, .8, -1, 2.4, -.6, 1.8, -1.6)[i])); plate(m, f'k_plank{i}', rect(1.7, .62), (0, 0, .012), th=.022, back='#a59a84', two=True); m.pop()
def road(m, name, w, h, y, lay='#a9b0ad'):
    galv(m, '#98a09d', .5); [m.box((x, (y + h / 2) / 2 - .1, -.07), (.09, y + h / 2 + .2, .12), .004) for x in (-w * .32, w * .32)]; m.lod < 2 and [m.box((0, y + dy, -.03), (w * .96, .05, .04), 0) for dy in (-h * .3, h * .3)]; plate(m, name, rrect(w, h, .1, 3), (0, y, 0), th=.006, back=lay)
for n in ('kg_city', 'kg_last', 'kg_keys', 'kg_shut'): M(n, post=(.1, 3.4, .55), mass=240)(lambda m, n=n: road(m, n, 3.75, 2.3, 3.2))
@M('k_croc', post=(.05, 2.4, .25), mass=26)
def _(m): upost(m, 2.9); plate(m, 'k_croc', rrect(1.35, .84, .06, 3), (0, 2.45, .02))
for i in (0, 1):
    @M(f'k_mm{i}', post=(.035, 1.7, .08), mass=8)
    def _(m, i=i): upost(m, 1.75); plate(m, f'k_mm{i}', rrect(.25, .875, .03, 2), (0, 1.35, .02), two=True)
@M('k_welcome', box=(2.9, 2.9, .5), mass=6000)
def _(m):  # coral stone below, painted boards above, a little roof of thatch
    m.mat('#cdbf9f', AGGR, 0, .95, 0, 0); r = rn(6)
    for j in range(3):
        for i in range(9): m.box((-2.6 + i * .65 + (j % 2) * .2 + r.normal() * .03, .13 + j * .27, r.normal() * .03), (.6 + r.normal() * .05, .26, .78 + r.normal() * .08), .04)
    old(m, '#6f5a43'); [m.lathe([(.13, 0), (.12, 3.25), (0, 3.3)], 9, at=(x, 0, 0)) for x in (-2.75, 2.75)]; plate(m, 'k_welcome', rect(5.3, 1.9), (0, 1.9, 0), th=.09, back='#7d6a50', two=True); m.mat('#a08a5c', BOARDS, 0, .95, 0, 0); [pu(m, (0, 3.3, 0), RX(s * 33)) or m.box((0, -.02, s * .42), (6.3, .12, .95), .03) or m.pop() for s in (-1, 1)]
    if m.lod == 0: m.mat('#8b7649', BOARDS, 0, .95, 0, 0); [m.box((x, 2.80 + r.normal() * .03, s * .83), (.07, .22, .03), .0) for x in np.linspace(-3.05, 3.05, 46) for s in (-1, 1)]
@M('k_rail', box=(1.95, .78, .06), mass=900)
def _(m):  # 3.81 m of traffic rail on wooden posts
    old(m, '#8a7d69'); [m.box((x, .3, -.17), (.15, .95, .2), .006) for x in (-.95, .95)]; galv(m, '#a3a9a8', .5); prof = [(.53, .0), (.56, .045), (.60, .07), (.625, .045), (.64, .01), (.68, .01), (.70, .045), (.725, .07), (.765, .045), (.80, .0)] if m.lod < 2 else [(.53, 0), (.6, .06), (.66, .01), (.725, .06), (.8, 0)]; m.grid([[(x, y, z) for y, z in prof] for x in (-1.905, 1.905)], two=True)
def rock(m, seed, a, b, c):
    """old reef: pitted grey limestone, pale where it broke"""
    r = rn(seed); n, k = L(m, 18, 11, 7), L(m, 11, 7, 5); D = r.normal(size=(7, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; H = .72 + .22 * r.random(7); P = []; ph = np.linspace(0, 2 * math.pi, n); th = np.linspace(.02, 1.9, k); f = r.normal(size=(3, 3)) * 2.2; o = r.uniform(0, 6, 3)
    for t in th:
        row = []
        for p in ph: d = V(math.sin(t) * math.cos(p), math.cos(t), math.sin(t) * math.sin(p)); q = min([1.] + [h / max(1e-3, d @ e) for e, h in zip(D, H)]); q *= 1 + .06 * sum(math.sin(f[j] @ d * 3 + o[j]) for j in range(3)); row.append(d * q * V(a, b * 1.15, c) + V(0, .12 * b, 0))
        P.append(row)
    m.mat('#aaa28f', AGGR, 0, .95, 0, 0); m.grid(P, flip=False)
@M('k_rock_a', box=(.55, .5, .4), mass=1500)
def _(m): rock(m, 1, .62, .42, .5)
@M('k_rock_b', box=(.8, .8, .6), mass=4000)
def _(m): rock(m, 7, .95, .72, .75)
@M('k_rock_c', lods=3, mass=60)
def _(m): [pu(m, (x, 0, z), RY(a * 57), k) or rock(m, s, .5, .34, .4) or m.pop() for x, z, a, k, s in ((-.5, 0, .3, .5, 3), (.05, .2, 2, .38, 4), (.42, -.12, 4, .62, 5), (.1, -.35, 1, .3, 6))]
@M('k_junk', box=(.9, .9, .7), mass=130, knock='light')
def _(m):  # behind every second house: a barrel, tyres, an engine that will be mended
    rustm(m); m.lathe([(.28, 0), (.29, .02), (.28, .04), (.28, .29), (.292, .3), (.28, .31), (.28, .86), (.29, .88), (.27, .88), (.26, .84), (0, .84)], 16, at=(-.6, 0, -.1)); rubber(m); [m.lathe([(.18, y), (.29, y), (.325, y + .05), (.325, y + .13), (.29, y + .18), (.18, y + .18)], 16, at=(x, 0, z)) for x, y, z in ((.15, 0, .25), (.17, .19, .22), (.13, .38, .26))]; old(m); [m.rod((.75 + x, 0, -.3 + z), (.75 + x * .4, .8, -.3), .03, 5) for x in (-.25, .25) for z in (-.25, .25)]; pu(m, (.75, 1.02, -.15), RX(6)); BO.outboard(m, 0, .1, -.1, .85, '#3a5a72'); m.pop()
@M('k_arm', lods=3, mass=20, lamps=[(0, 7.35, 1.95)])
def _(m): galv(m, '#a9afad', .5); m.tube(S.arc((0, 7.0, .12), (0, 7.5, 1.6), .25, 7 if m.lod == 0 else 4), .028, 6); m.box((0, 7.0, .15), (.09, .3, .08), .006); S.cobra(m, (0, 7.5, 1.62), V(0, 0, 1))   # a street lamp hung on a power pole
@M('k_lobster', box=(1.5, 3.4, 1.3), mass=9000, reach=1.2)
def _(m):  # our own: a spiny lobster of cement, three and a half metres high, sat on a crate with a bait bucket for a hat
    c = '#c9502c'; dk = '#8f2f1f'; pale = '#e9b36a'; conc(m, '#c4b89e'); m.lathe([(1.5, -.2), (1.5, .16), (1.42, .22), (0, .22)], 24); old(m, '#8f7a5c'); m.box((0, .62, -.35), (1.7, .8, 1.1), .02); m.mat('#6f5e47', WOOD, 0, .9, 0, 0); m.lod < 2 and [m.box((0, y, .21), (1.72, .05, .02), 0) for y in (.4, .62, .84)]
    n = L(m, 20, 12, 8); s = lambda col: m.mat(col, PAINT, 0, .42, 0, 0); s(c)  # carapace, upright and leaning back
    pu(m, (0, 1.0, -.25), RX(-9)); m.lathe([(0, 0), (.42, .02), (.56, .3), (.6, .75), (.55, 1.2), (.4, 1.62), (.2, 1.8), (0, 1.84)], n, squash=(1, .82)); s(pale); [m.box((0, .25 + .24 * i, .47 - .02 * abs(i - 2)), (.62 - .05 * abs(i - 2), .05, .06), .02) for i in range(5)]; r = rn(3); s(dk)
    if m.lod < 2: [m.lathe([(.045, 0), (.02, .09), (0, .13)], 5, at=V(.58 * math.sin(a) * math.sin(t + .6), .2 + 1.35 * k, -.47 * math.cos(a) * math.sin(t + .6)), R=RY(-math.degrees(a)) @ RX(-90)) for k, t in ((.15, .5), (.4, .9), (.65, .9), (.9, .6)) for a in np.linspace(-1.5, 1.5, 7)]
    for sd in (-1, 1): s('#14181a'); m.lathe([(0, -.09), (.09, 0), (0, .09)], 10, at=(sd * .2, 1.66, .3), crease=80); s(dk); m.tube([(sd * .16, 1.5, .24), (sd * .2, 1.66, .28)], .05, 7); s(c); t = np.linspace(0, 1, L(m, 15, 9, 5)); m.tube(np.stack([sd * (.22 + 1.05 * np.sin(t * 1.5)), 1.5 + 1.55 * np.sin(t * 2.1) - .35 * t, .3 + .3 * np.sin(t * 3)], 1), .1 * (1 - .8 * t), 8); s(dk); m.tube([(sd * .1, 1.55, .32), (sd * .3, 1.95, .55), (sd * .34, 2.3, .5)], np.array([.03, .02, .008]), 5)
    for sd in (-1, 1):
        for i in range(4): y = 1.25 - .3 * i; s(c); m.tube([(sd * .45, y, .22), (sd * (1.0 - .05 * i), y + .12 - .1 * i, .42), (sd * (1.12 - .1 * i), y - .22 - .12 * i, .62), (sd * (.95 - .1 * i), y - .5 - .06 * i, .78)], np.array([.085, .07, .05, .012]), 7)
    m.pop(); s(c); [pu(m, (0, 1.02 - .19 * i, .12 + .3 * i), RX(-90 + 38 * i)) or (s(c if i % 2 == 0 else '#b84425'), m.lathe([(.5 - .05 * i, -.16), (.54 - .05 * i, 0), (.48 - .05 * i, .14)], n, squash=(1, .5)))[1] or m.pop() for i in range(4)]; s(dk); [pu(m, (0, .32, 1.28), RY(a)) or m.lathe([(0, -.02), (.3, 0), (0, .03)], 10, at=(0, 0, .34), squash=(.62, 1.35), crease=80) or m.pop() for a in (-70, -35, 0, 35, 70)]
    tin(m, '#b9c0be', .5); pu(m, (.04, 2.84, -.55), RX(-6) @ RZ(8)); m.lathe([(.36, 0), (.27, .42), (0, .42)], 18); m.lathe([(.38, -.02), (.38, .03), (.35, .03)], 18); m.pop()

# ---- what stands in the yards: composed into scenes by keys.py. Kept lean (each is a few kilobytes): flat boxes (b=0), textures carry the slats
SILT, LINE_AT = '#6f6450', .9      # the storm's mark: world y 2.20 on ground at 1.30
def V3(*a): return np.array(a, float)
def board(m, a, b, w=.09, th=.02, tone='#8f826d', lay=WOOD):
    """a plank from a to b"""
    a, b = V3(*a), V3(*b); d = b - a; l = np.linalg.norm(d); z = d / max(l, 1e-6); x = np.cross((0, 1, 0) if abs(z[1]) < .95 else (1, 0, 0), z); x /= np.linalg.norm(x); y = np.cross(z, x); m.mat(tone, lay, 0, .88, 0, 0); pu(m, (a + b) / 2, np.stack([x, y, z], 1)); m.box((0, 0, 0), (w, th, l), 0); m.pop()
def corr(m, x0, x1, y0, y1, z, col='#b6babb', step=.076, deep=.012, rusty=None, flip=False):
    """a sheet of corrugated roofing standing in x-y at z; the lower part rusted if told"""
    n = max(2, int((x1 - x0) / (step / 2))) if m.lod == 0 else 2 if m.lod > 1 else max(2, int((x1 - x0) / (step * 2)))
    x = np.linspace(x0, x1, n + 1); zz = z + (deep * (np.arange(n + 1) % 2) if m.lod == 0 else 0)
    ys = (y0, y0 + (y1 - y0) * .26, y1) if rusty else (y0, y1)
    for i in range(len(ys) - 1):
        m.mat(rusty if rusty and i == 0 else col, GALV if not (rusty and i == 0) else RUST, .5 if not (rusty and i == 0) else .15, .5 if not (rusty and i == 0) else .85, 0, 0)
        P = [[(x[k], ys[j], zz[k] if m.lod == 0 else z) for j in (i, i + 1)] for k in range(n + 1)]; m.grid(P, flip=not flip)
        m.grid([[(x[k], ys[j], (zz[k] if m.lod == 0 else z) - .006) for j in (i, i + 1)] for k in range(n + 1)], flip=flip)
def bucket(m, x, y, z, col='#e7e5dc', tip=0, a=0):
    pu(m, (x, y, z), RY(a) @ RZ(tip)); plastic(m, col, .55); m.lathe([(.0, .01), (.115, .0), (.135, .34), (.147, .355), (.132, .35), (.112, .02), (0, .02)], 10)
    if m.lod == 0: galv(m, '#8e9493'); m.tube([(-.14 * math.cos(t), .30 + .15 * math.sin(t), .02) for t in np.linspace(0, math.pi, 6)], .004, 3, False)
    m.pop()
def coil(m, x, y, z, r=.2, turns=5, th=.012, col='#d9cfae', rise=.007):
    m.mat(col, CLOTH, 0, .92, 0, 0); q = np.linspace(0, turns * 2 * math.pi, int(turns * (11, 6, 4)[m.lod]) + 1); m.tube(np.stack([x + (r - .002 * q / 6.3) * np.cos(q), y + rise * q / 6.3 + .006 * np.sin(q * 2.3), z + (r - .002 * q / 6.3) * np.sin(q)], 1), th, 4 if m.lod == 0 else 3, False)
def cinder(m, x, y, z, a=0, col='#a7a49b'):
    pu(m, (x, y, z), RY(a)); conc(m, col); m.box((0, .1, 0), (.4, .2, .2), .008 if m.lod == 0 else 0)
    if m.lod == 0: m.mat('#3b3a36', CONC, 0, .95); [m.box((s * .095, .203, 0), (.12, .006, .12), 0) for s in (-1, 1)]
    m.pop()
def crate(m, x, y, z, a=0, col='#2e5d7a', w=.5, h=.3, d=.36):
    pu(m, (x, y, z), RY(a)); plastic(m, col, .55); [m.box((0, h / 2, s * (d / 2)), (w, h, .02), 0) for s in (-1, 1)]; [m.box((s * (w / 2), h / 2, 0), (.02, h, d), 0) for s in (-1, 1)]; m.box((0, .02, 0), (w, .03, d), 0); m.box((0, h - .01, d / 2), (w + .03, .035, .035), 0); m.pop()
def frond(m, x, y, z, a, L_=1.7, col='#8a7345', droop=.0):
    """a fallen palm frond: its rib and its blades"""
    pu(m, (x, y, z), RY(a)); n = (11, 6, 3)[m.lod]; t = np.linspace(0, 1, n); rib = np.stack([.12 * np.sin(t * 2.4), .03 + .09 * np.sin(t * 3.1) * (1 - t), L_ * (t - .5)], 1); old(m, '#9a8053'); m.tube(rib, .016 * (1 - .6 * t), 3, False)
    r = rn(int(abs(x * 37 + z * 11 + a)) + 2)
    for i in range(n - 1):
        for s in (-1, 1):
            m.mat(tuple(np.clip(hexc(col) * r.uniform(.8, 1.15), 0, 1)), CLOTH, 0, .9, 0, 0); p = rib[i] * .5 + rib[i + 1] * .5; l = .55 * math.sin((i + 1) / n * 2.6) + .12; q = p + V3(s * l * .8, -.02 - .03 * r.random() + droop, l * .5 * r.uniform(.6, 1.3)); w = .05
            m.grid([[tuple(p), tuple(p + V3(0, 0, w * 2))], [tuple((p + q) / 2 + V3(0, .02, 0)), tuple((p + q) / 2 + V3(0, .02, w * 1.6))]], two=True); m.grid([[tuple((p + q) / 2 + V3(0, .02, 0)), tuple((p + q) / 2 + V3(0, .02, w * 1.6))], [tuple(q), tuple(q + V3(0, 0, .008))]], two=True)
    m.pop()
def console(m, x, y, z, h=.75, top=True, ttop='#d9d6c8'):
    gel(m, '#e6e6e0'); m.box((x, y + h / 2, z), (.62, h, .55), .06 if m.lod == 0 else 0); pu(m, (x, y + h + .16, z + .2), RX(-28)); m.mat('#202a30', PLASTIC, .2, .08); m.box((0, 0, 0), (.56, .32, .012), 0); m.pop(); m.mat('#d9d5c6', CLOTH, 0, .7); m.box((x, y + .28, z - .75), (.9, .4, .38), .06 if m.lod == 0 else 0)
    if top: alu(m, '#c3c7c7'); [m.rod((x + s * .34, y, z + o), (x + s * .5, y + 1.72, z + o * .6), .019, 5 if m.lod == 0 else 3, False) for s in (-1, 1) for o in (.34, -.5)]; m.mat(ttop, CLOTH, 0, .9); m.box((x, y + 1.76, z - .05), (1.35, .055, 1.25), .02 if m.lod == 0 else 0)
def bigboat(m, col, kind):
    """6.4 m, on its trailer: a centre console (0) or an old cuddy (1); the keel about .35 under its origin"""
    z, b, sh = BO.hull(m, 6.4, 2.3 if kind == 0 else 2.2, .62 if kind == 0 else .7, .86 if kind == 0 else 1.02, .36, '#2c4a63' if kind == 0 else None, .83, .12, 1, 2.3 if kind == 0 else 2.0, col, '#59403a' if kind == 0 else '#4c5540')
    m.mat('#c9ccc4', PLASTIC, 0, .7); BO.flat(m, z, b, sh * 0 + .34, .09)
    gel(m, '#e4e4dc'); [m.grid(np.stack([np.stack([s * np.maximum(b - .02, 0), sh, z], 1), np.stack([s * np.maximum(b - .19, 0), sh - .005, z], 1)], 1), flip=s < 0, two=True) for s in (-1, 1)]
    if kind == 0:
        console(m, 0, .34, -.3); BO.outboard(m, 0, -3.22, .12, .92, '#2a2f34')
        m.mat('#d5d2c4', CLOTH, 0, .8); m.box((0, .66, 2.0), (.9, .1, .8), .04 if m.lod == 0 else 0)
        if m.lod == 0: coil(m, .45, .36, 1.15, .17, 4); [BO.fender(m, s * 1.19, .42, o) for s, o in ((1, -.9),)]; steel(m, '#aab0b0', .4); [m.rod((s * .95, .84, -2.6), (s * .78, 1.5, -2.9), .015, 4) for s in (-1, 1)]; [m.lathe([(.035, 0), (.03, .34), (0, .34)], 6, at=(s * .86, .72, -2.2), R=RX(-20)) for s in (-1, 1)]; bucket(m, -.5, .34, -1.9, '#d8d4c2')
    else:
        gel(m, '#dddbd0'); o = [(-.0, .0), (1.75, .0), (1.45, .48), (.35, .6), (.0, .55)]; pu(m, (0, .66, .35), RY(-90)); m.prism(o, 1.35, (0, 0, 0), b=.04 if m.lod == 0 else 0); m.pop(); m.mat('#1a2228', PLASTIC, .2, .08); [m.box((s * .678, 1.0, 1.0), (.012, .2, .5), 0) for s in (-1, 1)]; pu(m, (0, 1.2, .45), RX(-34)); m.box((0, 0, 0), (1.1, .34, .012), 0); m.pop()
        BO.outboard(m, 0, -3.22, .1, .85, '#8c9092'); m.mat('#7d8c96', CLOTH, 0, .9); [m.rod((s * .8, .8, -1.2), (s * .62, 1.95, -1.5), .017, 4, False) for s in (-1, 1)]; m.box((0, 1.98, -1.55), (1.4, .05, 1.0), .015 if m.lod == 0 else 0)
        if m.lod == 0: coil(m, -.3, .36, -2.2, .2, 5, .012, '#8f9a72'); [buoy(m, .55, .5, -1.7 - .2 * k, BU[k], BU[k + 3], 80) for k in range(3)]
def hitch(m, Lz):
    """what a trailer that stands in a yard has: a block under its tongue, chains, rust"""
    cinder(m, .0, -.0, Lz / 2 + .55, 8); m.mat('#8a5a3a', RUST, .2, .85); [m.box((s * .725, .52, zz), (.09, .075, .3), 0) for s in (-1, 1) for zz in (-2.3, .35)]; m.box((0, .5, -2.2), (.5, .08, .08), 0)
    if m.lod == 0: [m.tube([(s * .08, .48, Lz / 2 + .85), (s * .16, .25, Lz / 2 + .9), (s * .1, .06, Lz / 2 + .75)], .01, 3, False) for s in (-1, 1)]; rubber(m); [m.box((s * .98, .34, -1.42), (.3, .26, .012), 0) for s in (-1, 1)]
@M('k_boat_trailer', box=(1.2, 2.3, 3.6), mass=1400, reach=.9)
def _(m): trailer(m, 6.0, '#b4b8b6'); hitch(m, 6.0); pu(m, (0, 1.0, -.15)); bigboat(m, '#eceae2', 0); m.pop()
@M('k_boat_trailer_b', box=(1.2, 2.3, 3.6), mass=1500, reach=.9)
def _(m): trailer(m, 6.0, '#8f8578'); hitch(m, 6.0); pu(m, (0, 1.0, -.15), RZ(1.4)); bigboat(m, '#cfd4cc', 1); m.pop()
def sheet_over(m, L_, W, y0, ridge, seed=4, col='#ffffff', own=1):
    """a tarpaulin that has sagged between what it lies on, and hangs"""
    n, k = (19, 9, 5)[m.lod], (11, 7, 5)[m.lod]; r = rn(seed); z = np.linspace(-L_ / 2, L_ / 2, n); P = []
    for i, zz in enumerate(z):
        e = max(.08, 1 - max(0, (zz / (L_ / 2) - .15) / .85) ** 2.2); w = W / 2 * e; top = ridge - .16 * math.sin(zz * 2.6 + 1) ** 2 - .05 * r.random(); row = []
        for a in np.linspace(-1, 1, k):
            q = abs(a); y = top - (top - y0) * q ** 1.7 + (r.normal(0, .025) if m.lod == 0 else 0) - (.1 * r.random() if q > .99 else 0); row.append((w * a * (1 + .04 * math.sin(zz * 5 + a)), y, zz))
        P.append(row)
    m.mat(col, CLOTH, 0, .72, 0, own); m.grid(P, two=True, flip=True)
@M('k_boat_tarp', box=(1.2, 1.7, 3.0), mass=1100, reach=.9)
def _(m):   # hauled out and left: on blocks, under a tarpaulin that the sun has had for two years
    for zz in (-1.8, 1.2):
        for s in (-1, 1): cinder(m, s * .55, 0, zz, 90); m.lod < 2 and cinder(m, s * .55, .2, zz, 2)
        board(m, (-.95, .45, zz), (.95, .45, zz), .14, .1, '#7c6f5b')
    pu(m, (0, .78, -.1), RZ(2.5)); z, b, sh = BO.hull(m, 5.6, 2.15, .6, .88, .32, None, .82, .14, 0, 2.3, '#d5d3c6', '#6a3b33'); BO.outboard(m, 0, -2.83, .1, .82, '#3d4346'); sheet_over(m, 5.0, 2.36, .48, 1.34, 4); m.pop()
    m.mat('#d9cfae', CLOTH, 0, .92)
    if m.lod < 2: [m.tube([(s * 1.17, 1.24, zz), (s * 1.3, .36, zz + .12)], .006, 3, False) for s in (-1, 1) for zz in (-1.6, .1, 1.3)]; [bucket(m, s * 1.33, 0, zz + .12, ('#c9c4b2', '#3d6a82', '#b4503a')[i % 3], 0, 30 * i) for i, (s, zz) in enumerate(((1, -1.6), (-1, .1), (1, 1.3), (-1, -1.6)))]
@M('k_trapwall_a', box=(.43, 2.2, .62), mass=260, reach=.7)
def _(m):   # one column of a stack of traps: two deep, up to five high, shoved about by whoever put them there; keys.py stands them side by side
    r = rn(21)
    for s in (-1, 1):
        x = 0.0
        for j in range(5 if s < 0 else 4):
            x += r.normal() * .028; walltrap(m, x, j * .424, s * .31 + r.normal() * .035, r.normal() * 4.5, int(r.integers(7)), j == (4 if s < 0 else 3), r.normal() * 1.3, j + 10 * s)
    if m.lod < 2: walltrap(m, .06, 4 * .424 + .01, .27, 24, 3, True, -4.0, 77); buoy(m, -.3, 1.12, .66, BU[2], BU[0], 8); m.mat('#c9bb93', CLOTH, 0, .93); m.rod((-.3, 1.27, .65), (-.27, 1.68, .6), .006, 3, False)
    if m.lod == 0: coil(m, .05, 2.13, -.28, .17, 4, .011, '#7a8b6c')
@M('k_trapwall_b', box=(.45, 1.9, .62), mass=220, reach=.7)
def _(m):   # the end column: lower, one trap stood on its end against it
    r = rn(34)
    for s in (-1, 1):
        x = 0.0
        for j in range(3 if s > 0 else 4):
            x += r.normal() * .04; walltrap(m, x, j * .424, s * .31 + r.normal() * .04, r.normal() * 7, int(r.integers(7)), j == (2 if s > 0 else 3), r.normal() * 2.0, j + 30 * s)
    walltrap(m, .12, 3 * .424 + .19, .3, 8, 5, True, 78.0, 91)
    if m.lod < 2: [buoy(m, -.26 + .13 * k, 1.14 - .17 * (k % 3), .67, BU[(k * 3) % 7], BU[(k + 1) % 7], 6 * k - 10) for k in range(4)]; old(m, '#7a7060'); m.rod((-.3, 1.36, .64), (.34, 1.3, .64), .012, 3, False)
def shed_walls(m, kind):
    W, D, H = 1.2, 1.5, 2.05
    for x in (-1.0, 1.0):
        for z in (-1.3, 1.3): cinder(m, x, -.06, z, 0)
    old(m, '#7b6e59'); m.box((0, .17, 0), (2.4, .1, 3.0), 0)
    if kind == 0:   # ply painted long ago, battens over the joints
        m.mat('#ffffff', BOARDS, 0, .8, 0, 1); [m.box((s * W, H / 2 + .2, 0), (.06, H, 3.0), 0) for s in (-1, 1)]; m.box((0, H / 2 + .2, -D), (2.4, H, .06), 0); [m.box((s * .93, H / 2 + .2, D), (.56, H, .06), 0) for s in (-1, 1)]; m.box((0, 2.14, D), (1.34, .22, .06), 0)
        m.mat('#e4e0d2', WOOD, 0, .75, 0, 0)
        if m.lod < 2: [m.box((s * (W + .036), H / 2 + .2, z), (.018, H, .07), 0) for s in (-1, 1) for z in (-1.48, -.5, .5, 1.48)]; [m.box((s * 1.2, H / 2 + .2, D + .036), (.08, H, .018), 0) for s in (-1, 1)]
        # the doors: one shut, one standing open
        m.mat('#c9d0c8', BOARDS, 0, .8, 0, 0); m.box((-.325, 1.12, D + .02), (.63, 1.82, .035), 0); pu(m, (.65, 1.12, D + .04), RY(112)); m.box((-.32, 0, 0), (.63, 1.82, .035), 0); old(m, '#8a7f6c'); m.box((-.32, .6, -.028), (.6, .09, .02), 0); m.box((-.32, -.6, -.028), (.6, .09, .02), 0); board(m, (-.6, -.55, -.03), (-.04, .55, -.03), .08, .02); m.pop()
    else:           # corrugated sheets, rusted at the foot, a sliding door half home
        pu(m, (0, 0, -D)); corr(m, -W, W, .2, H + .2, 0, '#a9aeac', rusty='#8a5c40', flip=True); m.pop()
        for s in (-1, 1): pu(m, (s * W, 0, 0), RY(90 * s)); corr(m, -D, D, .2, H + .2, 0, '#b4b8b4' if s > 0 else '#9aa09c', rusty='#8a5c40'); m.pop()
        pu(m, (0, 0, D)); corr(m, -W, -.55, .2, H + .2, 0, '#a9aeac', rusty='#8a5c40'); corr(m, .75, W, .2, H + .2, 0, '#8d928c', rusty='#8a5c40'); corr(m, -.55, .75, 2.0, H + .2, 0, '#a9aeac'); corr(m, .1, 1.18, .2, 1.98, .06, '#7f8a86', rusty='#7d5138'); m.pop()
        galv(m); m.box((.3, 2.02, D + .06), (1.9, .04, .05), 0)
    # inside, seen through the door: dark, shelves, tins
    m.mat('#26221d', CONC, 0, .95); m.box((0, 1.1, -D + .09), (2.28, 1.8, .02), 0); m.box((0, .235, 0), (2.28, .02, 2.9), 0)
    if m.lod == 0:
        old(m, '#6d6252'); [m.box((.45, y, .55), (1.0, .03, .4), 0) for y in (.8, 1.35)]
        for i, (x, y, c) in enumerate(((.1, .815, '#9a3b2c'), (.35, .815, '#c8c6b8'), (.72, .815, '#35607a'), (.2, 1.365, '#c9a13d'), (.55, 1.365, '#55584f'))): paint(m, c, .5); m.lathe([(.085, 0), (.085, .2), (.06, .23), (0, .23)], 8, at=(x, y, .55))
        bucket(m, -.3, .24, 1.0, '#c7c2ad'); old(m, '#9b8a6a'); m.rod((-.52, .24, 1.3), (-.64, 1.85, 1.42), .014, 4); iron(m, '#3a332c'); m.box((-.52, .27, 1.3), (.3, .05, .05), 0)
    # the roof: metal, falling to the back, rafter ends under it
    old(m, '#8a7d66'); m.lod < 2 and [m.box((x, 2.3 - .0, 0), (.07, .09, 3.3), 0) for x in (-1.15, -.4, .4, 1.15)]
    pu(m, (0, 2.42, .06), RX(-4.5)); pu(m, (0, 0, 0), RX(90)); corr(m, -1.4, 1.4, -1.72, 1.72, 0, '#c3c6c2' if kind == 0 else '#9d7c62', deep=.016); m.pop(); m.pop()
    # the storm's mark
    if m.lod < 2: m.mat(SILT, CONC, 0, .95); [m.box((s * (W + (.048 if kind == 0 else .022)), LINE_AT, 0), (.006, .024, 2.98), 0) for s in (-1, 1)]; m.box((0, LINE_AT, -D - (.034 if kind == 0 else .018)), (2.38, .024, .006), 0); [m.box((s * .93, LINE_AT, D + (.034 if kind == 0 else .018)), (.55 if kind == 0 else .4, .024, .006), 0) for s in (-1, 1)]
@M('k_shed_a', box=(1.3, 2.5, 1.65), mass=2500, reach=1.1)
def _(m): shed_walls(m, 0)
@M('k_shed_b', box=(1.3, 2.5, 1.65), mass=2500, reach=1.1)
def _(m): shed_walls(m, 1)
def bag_black(m, x, y, z, r, seed):
    """a full rubbish bag: slumped on the ground, creased, the neck twisted and flopped over; black ones and grey and white"""
    g = rn(seed); col = ('#2b2f31', '#aaa9a0', '#3a3f42', '#c9c7bd', '#2b2f31', '#545b5c')[seed % 6]; m.mat(col, PLASTIC, 0, .55, 0, 0)
    na, nr = (14, 8) if m.lod == 0 else (8, 5); A = g.uniform(.8, 1.2, na); lean = g.normal(0, .25 * r, 2); P = []
    for i, t in enumerate(np.linspace(0, 1, nr)):
        rr = r * float(np.interp(t, (0, .1, .35, .6, .82, .92, 1), (.7, 1.12, 1.05, .78, .3, .12, .2))); yy = r * float(np.interp(t, (0, .35, .6, .82, 1), (0, .38, .78, 1.12, 1.34)))
        P.append([(x + math.cos(u) * rr * A[k % na] * (1 + g.normal(0, .09)) * 1.12 + lean[0] * t * t, y + yy * (1 + g.normal(0, .07) * min(1, t * 3)), z + math.sin(u) * rr * A[k % na] * (1 + g.normal(0, .09)) * .9 + lean[1] * t * t) for k, u in ((k, k / na * 6.2832) for k in range(na + 1))])
        P[-1][-1] = P[-1][0]
    m.grid(P, two=True)
@M('k_waste_a', box=(1.4, .9, 1.0), mass=260, knock='light', reach=.8)
def _(m):   # what a storm leaves at the lane for a lorry that has not come
    r = rn(8)
    pu(m, (-.45, .34, -.15), RY(14) @ RZ(90)); paint(m, '#dad8cc', .42); m.box((0, 0, 0), (.68, 1.6, .66), .035 if m.lod == 0 else 0); m.mat('#3e3f3d', RUBBER, 0, .7); m.box((0, .28, .332), (.64, .016, .004), 0); galv(m); m.box((-.27, -.2, .345), (.035, .5, .022), 0); m.box((-.27, .52, .345), (.035, .26, .022), 0); rustm(m, '#8a6448'); m.box((.12, -.78, .0), (.4, .04, .5), 0); m.pop()
    pu(m, (.55, .42, -.42), RX(-24) @ RZ(5)); m.mat('#c9c3b2', CLOTH, 0, .95); m.box((0, 0, 0), (1.3, .2, .85), .07 if m.lod == 0 else 0)
    if m.lod == 0: m.mat('#8d93a0', CLOTH, 0, .95); [m.box((x, .102, 0), (.05, .004, .82), 0) for x in np.linspace(-.55, .55, 7)]; m.mat('#8a7a5c', CLOTH, 0, .95); m.box((.3, .104, .1), (.42, .004, .34), 0)
    m.pop()
    for i in range((14, 8, 4)[m.lod]): a = r.uniform(0, 6.28); p = V3(r.uniform(-.6, 1.2), .05 + .5 * r.random() ** 2, r.uniform(.0, .75)); d = V3(math.cos(a), r.normal() * .22, math.sin(a)) * r.uniform(.4, .95); board(m, tuple(p - d), tuple(np.maximum(p + d, (-9, .02, -9))), r.uniform(.06, .14), .022, ('#8d8069', '#a39578', '#6f6552', '#b9ad92')[i % 4])
    pu(m, (.75, .28, .45), RX(-68) @ RY(20)); corr(m, -.55, .55, -.5, .5, 0, '#8f9390', rusty='#8a5c40'); m.pop()
    [frond(m, *p) for p in ((-1.0, .02, .55, 70), (.1, .3, .25, 115), (1.2, .02, .1, 10), (-.3, .05, .85, 150))[:(4, 3, 1)[m.lod]]]
    if m.lod < 2: bag_black(m, -1.25, 0, .2, .26, 2); bag_black(m, -1.05, 0, -.42, .22, 5)
@M('k_waste_b', box=(1.1, .6, .9), mass=120, knock='light', reach=.7)
def _(m):
    r = rn(13)
    for i, p in enumerate(((0, .02, 0, 24), (.3, .12, .2, 80), (-.4, .08, -.1, -35), (.1, .2, -.3, 140), (-.2, .26, .25, 100), (.55, .03, -.4, 55))[:(6, 4, 2)[m.lod]]): frond(m, *p, col=('#8a7345', '#9b8450', '#6f6038')[i % 3])
    for i in range((7, 5, 2)[m.lod]): a = r.uniform(0, 6.28); p = V3(r.normal() * .5, .1 + .25 * r.random(), r.normal() * .35); d = V3(math.cos(a), r.normal() * .15, math.sin(a)) * r.uniform(.35, .7); board(m, tuple(p - d), tuple(p + d), r.uniform(.05, .1), .022, ('#8d8069', '#776c58')[i % 2])
    pu(m, (.45, .24, .45), RY(-30) @ RZ(90)); paint(m, '#cfccbc', .5); m.lathe([(0, -.55), (.22, -.55), (.235, -.5), (.235, .5), (.2, .56), (0, .57)], 10); rustm(m, '#8a6448'); m.lathe([(.237, -.5), (.237, -.3)], 10); m.pop()
@M('k_grill', box=(.75, 1.3, .4), mass=55, knock='light', reach=.6)
def _(m):   # a smoker cut from a drum, and the sack of charcoal
    iron(m, '#1f1e1c', .6); m.lathe([(0, -.5), (.27, -.5), (.29, -.46), (.29, .46), (.27, .5), (0, .5)], 14, at=(0, .82, 0), R=RZ(90))
    rustm(m, '#6e4a34'); [m.lathe([(.293, x - .02), (.293, x + .02)], 14, at=(0, .82, 0), R=RZ(90)) for x in (-.3, .3)]
    iron(m, '#26241f', .6); m.lathe([(.06, 0), (.06, .55), (.085, .57), (.0, .6)], 8, at=(.4, 1.02, -.05)); [m.rod((x, 0, s * .26), (x, .66, s * .12), .022, 4) for x in (-.38, .38) for s in (-1, 1)]
    wood(m, '#8a6f4e'); m.box((0, .68, .36), (.8, .025, .16), 0); m.box((.05, 1.03, .3), (.34, .03, .04), 0)
    if m.lod < 2: m.mat('#c9a15e', CLOTH, 0, .95); pu(m, (-.72, .2, .12), RZ(7) @ RY(20)); m.box((0, .06, 0), (.34, .52, .17), .06 if m.lod == 0 else 0); m.pop(); steel(m); m.rod((.3, .7, .46), (.36, .4, .47), .008, 3)
def chair(m, x, z, a, web='#3f7a6f'):
    pu(m, (x, 0, z), RY(a)); alu(m, '#b9bfbf', .5)
    for s in (-.27, .27): m.tube([(s, 0, -.3), (s, .42, .16), (s, .44, .24)], .014, 4, False); m.tube([(s, 0, .3), (s, .42, -.14), (s, .98, -.34)], .014, 4, False); m.rod((s, .62, -.22), (s, .62, .24), .016, 4, False)
    m.rod((-.27, .98, -.34), (.27, .98, -.34), .014, 4, False); m.mat(web, CLOTH, 0, .95)
    if m.lod < 2: [m.box((0, .415, -.14 + .075 * i), (.52, .006, .055), 0) for i in range(5)]; [(pu(m, (0, .55 + .1 * i, -.205 - .033 * i), RX(-18)), m.box((0, 0, 0), (.52, .06, .006), 0), m.pop()) for i in range(4)]
    else: m.box((0, .415, 0), (.52, .01, .35), 0)
    m.pop()
@M('k_lawnchairs', box=(1.1, 1.0, .6), mass=30, knock='light', reach=.6)
def _(m):
    chair(m, -.62, -.05, 24); chair(m, .66, .08, -38, '#a8574a'); plastic(m, '#e6e4da', .4); m.box((0, .2, .3), (.62, .34, .36), .025 if m.lod == 0 else 0); plastic(m, '#2f6584', .45); m.box((.0, .385, .3), (.64, .05, .38), .012 if m.lod == 0 else 0)
    if m.lod < 2:
        galv(m, '#b9c0c0', .3); [m.lathe([(.033, 0), (.033, .12), (0, .122)], 7, at=(x, .41, z)) for x, z in ((-.2, .25), (.12, .38))]; paint(m, '#8e2f26'); m.lathe([(.034, .03), (.034, .09)], 7, at=(-.2, .41, .25))
        pu(m, (.25, .035, -.5), RZ(90)); galv(m); m.lathe([(.033, 0), (.033, .12), (0, .122)], 7); m.pop(); crate(m, -.05, 0, -.45, 25, '#8a7f66', .34, .28, .34)
def cart(m, x, a, col, open_=0):
    pu(m, (x, 0, 0), RY(a)); n = ((-.27, -.29), (.27, -.29), (.27, .29), (-.27, .29)); t = ((-.34, -.36), (.34, -.36), (.34, .36), (-.34, .36)); plastic(m, col, .6)
    for i in range(4): j = (i + 1) % 4; m.grid([[(n[i][0], .1, n[i][1]), (t[i][0], 1.02, t[i][1])], [(n[j][0], .1, n[j][1]), (t[j][0], 1.02, t[j][1])]], two=True)
    m.box((0, .12, 0), (.54, .02, .58), 0); pu(m, (0, 1.06, -.37), RX(-open_)); m.box((0, 0, .39), (.73, .06, .78), .018 if m.lod == 0 else 0); m.pop(); m.box((0, 1.04, -.42), (.6, .035, .035), 0); rubber(m); [m.lathe([(.05, -.035), (.12, -.03), (.12, .03), (.05, .035)], 9, at=(s * .3, .12, -.34), R=RZ(90)) for s in (-1, 1)]
    if m.lod < 2: plate(m, 'k_mm0', rect(.09, .2), (.02, .72, .337), back='#d8d6cc') if False else (m.mat('#d8d6cc', PLASTIC, 0, .5), m.box((.05, .74, .34), (.2, .12, .006), 0))
    m.pop()
@M('k_carts', box=(.85, 1.1, .45), mass=40, knock='light', reach=.6)
def _(m):
    cart(m, -.42, 4, '#35513f'); cart(m, .45, -9, '#34506a', 34)
    if m.lod < 2: bag_black(m, .48, .86, .02, .2, 7)
@M('k_dish', post=(.06, 1.6, .2), mass=20, knock='light')
def _(m):
    galv(m, '#9ea4a3'); m.lathe([(.035, -.1), (.035, 1.25), (0, 1.27)], 7); conc(m, '#a8a49a'); m.box((0, .03, 0), (.34, .12, .34), 0)
    pu(m, (0, 1.42, .1), RX(62)); paint(m, '#c4c6c0', .45); m.lathe([(0, -.02), (.14, .0), (.26, .035), (.34, .09), (.33, .095), (.25, .045), (.13, .012), (0, -.005)], 14, squash=(1, .92)); rustm(m, '#8a6a52'); m.lathe([(.336, .082), (.344, .092), (.33, .098)], 14, squash=(1, .92), a0=20, a1=150); m.pop()
    iron(m, '#3a3d3e'); m.rod((0, 1.2, .14), (0, 1.3, .5), .012, 4, False); m.box((0, 1.32, .52), (.07, .07, .09), .015 if m.lod == 0 else 0); m.lod == 0 and m.tube([(0, 1.3, .45), (.06, .9, .08), (.04, .2, .06), (.3, .02, .1)], .006, 3, False)
@M('k_acstand', box=(.55, 1.9, .45), mass=120, reach=.6)
def _(m):   # the cooling box stood up on posts, out of the water's reach
    old(m, '#948871'); [m.box((x, .52, z), (.09, 1.06, .09), 0) for x in (-.45, .45) for z in (-.34, .34)]; [m.box((0, 1.08, z), (1.06, .09, .09), 0) for z in (-.34, .34)]; [m.box((x, 1.14, 0), (.09, .04, .82), 0) for x in (-.4, -.14, .14, .4)]
    [board(m, (-.45, .12, s * .34), (.45, .9, s * .34), .07, .03, '#857963') for s in (-1, 1)]
    paint(m, '#c7c9c0', .45); m.box((0, 1.54, 0), (.84, .74, .66), .02 if m.lod == 0 else 0); m.mat('#4a5054', LOUVRE, .4, .5); [m.box((s * .421, 1.52, 0), (.008, .56, .5), 0) for s in (-1, 1)]; m.box((0, 1.52, .331), (.62, .56, .008), 0)
    m.mat('#26292b', PAINT, .3, .5); m.lathe([(0, 1.915), (.27, 1.915), (.29, 1.9)], 12)
    if m.lod == 0: galv(m); [m.box((0, 1.92, 0), (.56, .008, .014), 0) for _ in (0,)]; [m.box((0, 1.92, z), (2 * math.sqrt(max(.001, .28 ** 2 - z * z)), .006, .01), 0) for z in np.linspace(-.22, .22, 7)]; rustm(m, '#8a6448'); m.box((0, 1.2, .334), (.8, .03, .004), 0); m.mat('#1d1f20', RUBBER, 0, .7); m.tube([(.3, 1.3, -.34), (.34, 1.25, -.55), (.34, .6, -.6), (.34, .05, -.6)], .016, 4, False)
@M('k_coralwall', box=(1.0, .65, .2), mass=900, reach=.6)
def _(m):
    r = rn(17)
    for j in range(3):
        x = -1.0 + r.random() * .1
        while x < .92:
            w = r.uniform(.24, .5); w = min(w, 1.0 - x); h = r.uniform(.18, .25); col = ('#b5ab93', '#a39a84', '#c2b8a0', '#8d8774')[int(r.integers(4))]; m.mat(col, AGGR, 0, .96, 0, 0); pu(m, (x + w / 2, .1 + j * .2 + r.normal() * .012, r.normal() * .025), RZ(r.normal() * 7) @ RY(r.normal() * 9)); m.box((0, 0, 0), (w * .98, h, .28 - .03 * j + r.normal() * .02), .07 if m.lod == 0 else 0); m.pop(); x += w
@M('k_gate', box=(1.55, 1.3, .08), mass=45, reach=.5)
def _(m):
    old(m, '#8a7d66'); [m.box((x, .72, 0), (.13, 1.55, .13), .012 if m.lod == 0 else 0) for x in (-1.62, 1.62)]
    pu(m, (-1.52, .2, 0), RZ(-2.2) @ RY(8)); galv(m, '#9aa19f', .5); [m.rod((0, y, 0), (3.0, y, 0), .021, 5, False) for y in (.0, .42, .9)]; [m.rod((x, 0, 0), (x, .9, 0), .021, 5, False) for x in (0, 1.5, 3.0)]; m.rod((0, 0, 0), (1.5, .9, 0), .012, 4, False); m.rod((1.5, .9, 0), (3.0, 0, 0), .012, 4, False)
    if m.lod == 0: m.mat('#aeb4b6', MESH, .7, .45, G['glass']); m.grid([[(x, y, .005) for y in (0, .9)] for x in (0, 3.0)], np.array([[(x, y) for y in (0, .9)] for x in (0, 3.0)]), two=True)
    paint(m, '#d8d4c4'); m.box((1.0, .55, .03), (.46, .28, .012), 0); m.mat('#8e2f26', PAINT, 0, .5); [m.box((1.0, y, .037), (.36, .045, .002), 0) for y in (.61, .5)]; m.pop()
def tyre(m, x, y, z, R=None, hub=True):
    pu(m, (x, y, z), R); rubber(m); m.lathe([(.2, -.1), (.3, -.1), (.32, -.05), (.32, .05), (.3, .1), (.2, .1)], 14 if m.lod == 0 else 9, R=RZ(90))
    if hub: rustm(m, '#8d6a52'); m.lathe([(0, -.075), (.2, -.085), (.2, .085), (0, .075)], 10, R=RZ(90))
    m.pop()
@M('k_blockcar', box=(1.0, 1.55, 2.4), mass=1100, reach=1.0)
def _(m):   # an old saloon on blocks, the wheels off it, the hood up: since the spring
    arch = lambda cx, rr, n=(8, 5, 3)[0]: [(cx - rr * math.cos(t), .5 + rr * math.sin(t)) for t in np.linspace(0, math.pi, n)]
    A = arch(-1.4, .4), arch(1.38, .4)   # x of the profile = toward the front
    low = [(-2.35, .52), *A[0], *A[1], (2.28, .5), (2.36, .72), (2.26, .9), (1.02, 1.0), (-1.3, 1.04), (-2.32, .96), (-2.4, .72)]
    pu(m, (0, 0, 0), RY(-90)); m.mat('#ffffff', PAINT, .25, .5, 0, 1); m.prism(low, 1.74, (0, 0, 0), b=.05 if m.lod == 0 else 0)
    cab = [(-1.42, 1.0), (.98, .98), (.42, 1.46), (-.76, 1.5), (-1.02, 1.42)]; m.prism(cab, 1.52, (0, 0, 0), b=.05 if m.lod == 0 else 0)
    m.mat('#1b2328', PLASTIC, .3, .09); w1 = [(.08, 1.08), (.76, 1.06), (.36, 1.4), (.08, 1.42)]; w2 = [(-.9, 1.09), (-.04, 1.08), (-.04, 1.42), (-.7, 1.44), (-.88, 1.36)]
    [(m.prism(w1, .012, (0, 0, s * .766), b=0), m.prism(w2, .012, (0, 0, s * .766), b=0)) for s in (-1, 1)]
    m.pop()
    m.mat('#1b2328', PLASTIC, .3, .09); pu(m, (0, 1.235, .725), RX(-49)); m.box((0, 0, 0), (1.34, .012, .66) if False else (1.34, .6, .012), 0); m.pop(); pu(m, (0, 1.25, -1.2), RX(38)); m.box((0, 0, 0), (1.3, .46, .012), 0); m.pop()
    m.mat('#2a2926', CONC, 0, .95); [m.box((s * .62, .55, cz), (.46, .44, .72), 0) for s in (-1, 1) for cz in (-1.4, 1.38)]; m.box((0, .5, 0), (1.5, .1, 4.3), 0); m.box((0, .93, 1.6), (1.4, .03, 1.1), 0)
    pu(m, (0, 1.0, 1.02), RX(-52)); m.mat('#8d7d68', RUST, .15, .8); m.box((0, 0, .6), (1.62, .035, 1.18), .012 if m.lod == 0 else 0); m.pop(); m.lod < 2 and (iron(m, '#3a3733'), m.rod((.5, .93, 1.9), (.55, 1.55, 1.45), .012, 4, False), m.box((-.1, .99, 1.55), (.52, .12, .44), .02 if m.lod == 0 else 0), m.lathe([(.17, 0), (.17, .07), (0, .08)], 10, at=(-.1, 1.05, 1.55)))
    galv(m, '#8b9192', .5); m.box((0, .62, 2.36), (1.72, .14, .08), .02 if m.lod == 0 else 0); m.box((0, .66, -2.4), (1.74, .15, .08), .02 if m.lod == 0 else 0); m.mat('#c9ccbc', PLASTIC, .1, .2); m.box((.6, .8, 2.34), (.3, .14, .03), 0); m.mat('#232326', PLASTIC, .1, .3); m.box((-.6, .8, 2.34), (.3, .14, .02), 0); m.mat('#7a2f28', PLASTIC, .1, .3); [m.box((s * .6, .82, -2.4), (.3, .13, .02), 0) for s in (-1, 1)]
    m.mat('#97806a', RUST, .1, .85); m.box((.878, .78, -.5), (.006, .24, .7), 0); m.box((-.878, .66, .5), (.006, .2, .55), 0); m.mat('#8b8d88', PAINT, 0, .8); m.box((.877, .76, .42), (.008, .42, .9), 0)
    for s in (-1, 1): cinder(m, s * .68, 0, 1.0, 90); cinder(m, s * .68, .2, 1.0, 92); cinder(m, s * .68, 0, -1.05, 88); cinder(m, s * .68, .2, -1.05, 90)
    tyre(m, 1.35, .1, 1.7, RZ(90)); tyre(m, 1.4, .3, 1.66, RZ(88)); tyre(m, -1.12, .31, -.3, RZ(14))
    if m.lod == 0: crate(m, 1.3, 0, .3, 20, '#8a3a2c', .5, .2, .3); galv(m); [m.rod((1.2 + .07 * k, .22, .25), (1.34 + .05 * k, .23, .42), .008, 3) for k in range(4)]; bucket(m, -1.25, 0, 1.6, '#3a3f42')
def horse(m, z, w=1.0, h=.72):
    old(m, '#8d806a'); m.box((0, h, z), (w, .09, .09), 0); [board(m, (s * w * .42, h, z), (s * w * .52, 0, z + t * .26), .07, .035) for s in (-1, 1) for t in (-1, 1)]
@M('k_dinghy', box=(.85, 1.3, 1.7), mass=110, reach=.7)
def _(m):   # turned over on two trestles, the oars beside it
    horse(m, -.95); horse(m, .85); pu(m, (0, 1.12, 0), RZ(180) @ RX(1.5)); BO.hull(m, 3.3, 1.45, .36, .5, .24, None, .84, .1, 1, 2.0, '#ffffff', '#8a8d86'); m.pop()
    galv(m, '#a9b0ae', .45); m.box((0, 1.36, -.15), (.07, .05, 2.6), 0)
    for s in (0, .14): wood(m, '#9c845c'); m.rod((.82 + s, .02, -.9), (.6 + s * .6, 1.2, .2), .02, 4); pu(m, (.82 + s + .01, .14, -.99), RX(-28)); m.box((0, 0, 0), (.13, .02, .42), 0); m.pop()
@M('k_floats', box=(.75, 2.3, .25), mass=60, knock='light', reach=.5)
def _(m):   # the floats of thirty seasons, strung from an arm
    old(m, '#867a66'); m.box((0, 1.15, -.06), (.12, 2.3, .12), .012 if m.lod == 0 else 0); m.box((0, 2.18, -.02), (1.5, .09, .07), 0); r = rn(41)
    for k, x in enumerate(np.linspace(-.68, .68, 6)):
        n = 2 + int(r.integers(4)); y = 2.13 - .12 - .1 * r.random(); m.lod < 2 and (m.mat('#d9d0b4', CLOTH, 0, .92), m.rod((x, 2.16, .02), (x + r.normal() * .03, y - .27 * (n - 1) - .1, .04), .006, 3, False))
        for i in range(n): c = int(r.integers(7)); buoy(m, x + r.normal() * .03, y - .27 * i - r.random() * .05, .04 + r.normal() * .02, BU[c], BU[(c + 3) % 7], r.normal() * 9)
@M('k_flag', post=(.06, 6, .2), mass=40)
def _(m):
    paint(m, '#d9dbd4', .35); m.lathe([(.05, -.2), (.036, 5.6), (0, 5.62)], 8); m.mat('#b99a45', STEEL, .9, .3); m.lathe([(0, 5.6), (.06, 5.66), (0, 5.74)], 7)
    n = (13, 7, 3)[m.lod]; a = np.linspace(0, 1, n); w = np.empty((n, 2, 4)); w[:] = V(0, .9, 18 / 255, 0); w[..., 3] = a[:, None]; f = lambda u, v: (.04 + 1.5 * u, 5.55 - .92 * v - .16 * u * u, .045 * math.sin(u * 7) * u)
    for k in range(7): m.mat('#ecebe2' if k % 2 else '#a8343a', CLOTH, 0, .9, 0, 0); m.grid([[f(u, v) for v in (k / 7, (k + 1) / 7)] for u in a], w=w, two=True)
    m.mat('#2a3a5e', CLOTH, 0, .9, 0, 0); c = np.linspace(0, .45, max(2, n // 2)); wc = np.empty((len(c), 2, 4)); wc[:] = w[0, 0]; wc[..., 3] = c[:, None]; [m.grid([[(f(u, v)[0], f(u, v)[1], f(u, v)[2] + s * .005) for v in (0, .54)] for u in c], w=wc, two=True) for s in (-1, 1)]
    r = rn(9); [(m.mat(('#b5ab93', '#a39a84')[i % 2], AGGR, 0, .96), m.box((.32 * math.cos(i * .9), .07, .32 * math.sin(i * .9)), (.22, .15 + .04 * r.random(), .18), .05 if m.lod == 0 else 0)) for i in range(7)]
@M('k_generator', box=(.45, .65, .35), mass=60, reach=.5)
def _(m):
    iron(m, '#22251f'); [m.tube([(x, .06, -.27), (x, .58, -.27), (x, .58, .27), (x, .06, .27)], .017, 4, False, close=True) for x in (-.38, .38)] if False else [m.tube([(x, .06, -.27), (x, .58, -.27), (x, .58, .27), (x, .06, .27), (x, .06, -.27)], .017, 4, False) for x in (-.38, .38)]; [m.rod((-.38, y, z), (.38, y, z), .015, 4, False) for y in (.06, .58) for z in (-.27, .27)]
    paint(m, '#8e3228', .4); m.box((0, .47, 0), (.62, .17, .46), .05 if m.lod == 0 else 0); iron(m, '#33353a', .5); m.box((-.1, .24, 0), (.42, .3, .34), .03 if m.lod == 0 else 0); m.mat('#c9c7bb', PLASTIC, 0, .5); m.box((.24, .24, .03), (.2, .26, .34), .02 if m.lod == 0 else 0); m.mat('#17181a', RUBBER, 0, .7); m.lathe([(.04, .56), (.04, .59), (0, .6)], 7); [m.lathe([(.02, -.035), (.09, -.03), (.09, .03), (.02, .035)], 9, at=(x, .09, -.3), R=RZ(90)) for x in (-.3, .3)]
    if m.lod == 0: m.mat('#c98a2c', PLASTIC, 0, .7); m.tube([(.3, .22, .2), (.55, .02, .3), (.95, .015, .1), (1.3, .015, .5)], .012, 3, False)
@M('k_tarproll', box=(1.25, .75, .65), mass=200, reach=.6)
def _(m):   # pallets, lumber left over, a tarpaulin rolled
    for i in range(2):
        y = i * .15; old(m, ('#8f826a', '#9d9078')[i]); [m.box((0, y + .02, z), (1.2, .022, .11), 0) for z in (-.44, 0, .44)]; [m.box((x, y + .075, 0), (.09, .09, 1.0), 0) for x in (-.55, 0, .55)]; [m.box((0, y + .13, z), (1.2, .022, .1), 0) for z in np.linspace(-.44, .44, (7, 5, 3)[m.lod])]
    [board(m, (-1.25 + .05 * k, .34 + .045 * (k // 3), -.3 + .11 * (k % 3)), (1.0 + .08 * (k % 2), .34 + .045 * (k // 3), -.34 + .11 * (k % 3)), .095, .042, ('#b5a37e', '#a39373', '#8b7d62')[k % 3]) for k in range(5)]
    m.mat('#4f7ea3', CLOTH, 0, .62); pu(m, (.05, .45, .27), RY(6) @ RZ(90)); m.lathe([(0, -.72), (.11, -.7), (.155, -.55), (.14, -.2), (.165, .15), (.135, .5), (.15, .66), (0, .72)], 10, squash=(.85, 1.1), crease=60); m.pop(); m.lod == 0 and coil(m, -.3, .5, .28, .165, 2, .007, '#d9cfae', .02)
def mbox(m, x, y, z, col='#ffffff', own=1):
    m.mat(col, PAINT, .1, .45, 0, own); a = np.linspace(0, math.pi, (9, 6, 4)[m.lod]); o = [(.085, 0)] + [(.085 * math.cos(t), .12 + .085 * math.sin(t)) for t in a] + [(-.085, 0)]; m.prism(o, .46, (x, y, z), b=.004 if m.lod == 0 else 0); m.mat('#a3261f', PAINT, 0, .4); m.box((x + .093, y + .15, z + .1), (.008, .16, .03), 0); m.box((x + .093, y + .21, z + .14), (.008, .045, .09), 0)
@M('k_mail_b', post=(.09, 1.6, .2), mass=20, knock='light')
def _(m):   # on a white pipe, a painted fish riding it
    plastic(m, '#dbd8cc', .5); m.tube([(0, -.1, 0), (0, .8, 0), (0, 1.0, .04), (0, 1.03, .14)], .045, 7); mbox(m, 0, 1.06, .1)
    fish = [(-.34, .0), (-.24, .09), (.0, .13), (.2, .07), (.3, .0), (.2, -.06), (.0, -.09), (-.24, -.05), (-.36, -.11), (-.31, -.02), (-.36, .08)]
    pu(m, (0, 1.42, .1), RY(90)); paint(m, '#4f8a93', .4); m.prism(fish, .05, (0, 0, 0), b=.008 if m.lod == 0 else 0); paint(m, '#d9c46a', .4); [m.box((x, -.035, s * .027), (.26, .035, .004), 0) for x in (-.04,) for s in (-1, 1)]; m.mat('#15181a', PLASTIC, 0, .2); [m.lathe([(0, -.004), (.018, 0), (0, .006)], 7, at=(.19, .03, s * .028), R=RX(90 * s)) for s in (-1, 1)]; m.pop(); iron(m); m.rod((0, 1.27, .1), (0, 1.36, .1), .01, 3)
@M('k_mail_c', post=(.2, 1.4, .25), mass=90)
def _(m):   # a sea cow of cement holding the box, as half the county has
    conc(m, '#8f918a'); n = 12 if m.lod == 0 else 7; m.lathe([(0, -.02), (.2, 0), (.19, .06), (.09, .14), (.105, .3), (.16, .52), (.18, .72), (.155, .9), (.115, 1.02), (.13, 1.12), (.12, 1.22), (.075, 1.29), (0, 1.31)], n, squash=(1, .86))
    conc(m, '#97998f'); [m.tube([(s * .14, .86, .04), (s * .17, .86, .2), (s * .08, .98, .3)], np.array([.05, .042, .02]), 6) for s in (-1, 1)]
    m.lathe([(0, -.06), (.075, -.02), (.085, .03), (0, .08)], 8, at=(0, 1.13, .1), squash=(1, .8))
    m.mat('#1b1d1e', PLASTIC, 0, .25); [m.lathe([(0, -.012), (.014, 0), (0, .014)], 6, at=(s * .055, 1.22, .105)) for s in (-1, 1)]
    mbox(m, 0, .99, .34)
    if m.lod == 0: [(m.mat('#d9cfae', CLOTH, 0, .9), m.tube([(.115 * math.cos(t), 1.01 + .004 * math.sin(3 * t), .1 * math.sin(t)) for t in np.linspace(0, 6.28, 12)], .014, 3, False))]
@M('k_pilings', box=(1.6, .75, .5), mass=700, reach=.6)
def _(m):   # piles that were left over from the dock, and two that somebody set
    r = rn(27)
    for i, (y, z) in enumerate(((.14, -.2), (.14, .12), (.14, .43), (.4, -.04), (.4, .27))):
        L_ = r.uniform(2.3, 3.1); x = r.normal() * .18; m.mat(('#6f6553', '#857a65', '#5e5647')[i % 3], WOOD, 0, .92, 0, 0); pu(m, (x, y, z), RY(r.normal() * 3) @ RZ(90)); m.lathe([(0, -L_ / 2), (.13, -L_ / 2), (.145, -L_ * .2), (.135, L_ / 2), (0, L_ / 2)], 9 if m.lod == 0 else 6); m.pop()
    for x, h in ((-1.7, .95), (1.75, 1.1)): pile_(m, x, .35, h, -.2, .12, cap=False)
    m.lod < 2 and coil(m, -1.7, .84, .35, .14, 4, .022, '#b9ab87', .03)
@M('k_ropecoil', box=(.75, .5, .55), mass=60, knock='light', reach=.5)
def _(m):
    old(m, '#8f826a'); [m.box((0, .11, z), (1.1, .022, .12), 0) for z in np.linspace(-.36, .36, 5)]; [m.box((x, .05, 0), (.09, .09, .85), 0) for x in (-.5, 0, .5)]
    coil(m, -.3, .14, -.1, .2, 7, .016, '#c9bb93', .02); coil(m, .24, .14, .14, .17, 6, .014, '#5e7f8a', .022); coil(m, .52, .02, -.52, .16, 4, .012, '#c9712e', .012)
    buoy(m, .3, .21, -.24, BU[0], BU[2], 85); buoy(m, -.05, .2, .3, BU[1], BU[6], 95); crate(m, -.82, 0, .25, 16, '#5a6a72', .52, .34, .4)
@M('k_buckets', box=(.6, .45, .5), mass=12, knock='light', reach=.45)
def _(m):
    bucket(m, -.34, 0, .0); bucket(m, -.03, 0, -.2, '#3d6a82', 0, 40); bucket(m, -.18, 0, .3, '#b9b4a2', 0, 200); bucket(m, .36, .135, -.18, '#c7c2ae', 90, 25)
    m.mat('#3d7a55', RUBBER, 0, .55); q = np.linspace(0, 5 * 6.283, (56, 30, 8)[m.lod]); m.tube(np.stack([.34 + (.24 + .02 * np.sin(q * .37)) * np.cos(q), .018 + .0026 * q, .2 + .23 * np.sin(q)], 1), .016, 4, False); m.tube([(.55, .02, .3), (.85, .015, .15), (1.0, .015, -.35), (1.35, .015, -.5)], .016, 4, False); iron(m, '#b9923a'); m.box((1.4, .025, -.52), (.11, .035, .035), 0)
@M('k_bulbs', box=(.05, .05, .05), mass=8, knock='light', reach=.5)
def _(m):   # a string of bulbs from post to post over where they sit
    old(m, '#857964'); [m.box((x, 1.2, 0), (.09, 2.5, .09), 0) for x in (-2.4, 2.4)]
    t = np.linspace(-1, 1, 13); P = np.stack([2.4 * t, 2.42 - .34 * (1 - t * t), .0 * t], 1); m.mat('#1c1d1f', RUBBER, 0, .7); m.tube(P if m.lod < 2 else P[::4], .006, 3, False)
    for i in range(1, 12): x, y, z = P[i]; m.mat('#1c1d1f', RUBBER, 0, .7); m.lod == 0 and m.box((x, y - .025, z), (.028, .04, .028), 0); glow(m, 'bulb', '#ffd9a0'); m.lathe([(0, -.085), (.03, -.065), (.026, -.04), (0, -.038)], 6, at=(x, y, z))
@M('k_bench', box=(1.0, 1.0, .4), mass=180, reach=.7)
def _(m):   # the bench under the house: a vice, a tool box, an engine on its stand, the board of tools
    old(m, '#7f715a'); [m.box((x, .45, z), (.08, .9, .08), 0) for x in (-.92, .92) for z in (-.3, .3)]; [m.box((0, .92, z), (2.0, .055, .24), 0) for z in (-.23, .02, .27)]; m.box((0, .3, 0), (1.84, .03, .6), 0)
    iron(m, '#3a4650', .5); m.box((-.72, 1.0, .28), (.16, .1, .14), .015 if m.lod == 0 else 0); m.box((-.72, 1.1, .34), (.18, .09, .05), 0); m.box((-.72, 1.1, .24), (.18, .09, .05), 0); steel(m); m.rod((-.72, 1.02, .36), (-.72, 1.02, .5), .012, 4)
    paint(m, '#8e3228', .45); m.box((.5, 1.04, -.12), (.5, .18, .24), .012 if m.lod == 0 else 0); m.box((.5, 1.17, -.12), (.2, .03, .03), 0); plastic(m, '#3d6a82'); m.box((-.2, .44, .04), (.44, .24, .36), .02 if m.lod == 0 else 0); bucket(m, .45, .32, .02, '#c7c2ae')
    old(m, '#8d8069'); [m.box((x, 1.45, -.42), (.07, 1.1, .05), 0) for x in (-.9, .9)]; m.mat('#a2906c', BOARDS, 0, .9); m.box((0, 1.6, -.4), (1.9, .72, .025), 0)
    if m.lod == 0:
        iron(m, '#33353a'); [m.box((x, y, -.37), (.04, l, .015), 0) for x, y, l in ((-.7, 1.6, .34), (-.55, 1.62, .28), (-.4, 1.63, .24), (-.25, 1.58, .4))]; wood(m, '#9c845c'); m.rod((.05, 1.42, -.37), (.05, 1.82, -.37), .016, 4); iron(m); m.box((.05, 1.84, -.37), (.13, .06, .04), 0); m.tube([(.45 + .14 * math.cos(t), 1.62 + .14 * math.sin(t), -.37) for t in np.linspace(0, 6.28, 12)], .02, 4, False); m.mat('#d9a02a', PLASTIC, 0, .5); m.box((.75, 1.55, -.36), (.1, .2, .05), .01)
    old(m, '#7b6e59'); [board(m, (1.35 + s * .2, 0, t * .25), (1.35 + s * .06, .85, t * .04), .07, .05) for s in (-1, 1) for t in (-1, 1)]; m.box((1.35, .86, 0), (.3, .09, .09), 0); pu(m, (1.35, .98, .1), RX(5)); BO.outboard(m, 0, .2, -.1, .84, '#33424e'); m.pop()
def wheel_(m, x, y, z, r, R=None):
    pu(m, (x, y, z), R); rubber(m); q = np.linspace(0, 6.283, (15, 9, 6)[m.lod]); m.tube(np.stack([0 * q, r * np.sin(q), r * np.cos(q)], 1), .026, 5 if m.lod == 0 else 3, False)
    if m.lod < 2: galv(m); [m.rod((0, 0, 0), (0, r * math.sin(a), r * math.cos(a)), .004, 3, False) for a in np.arange((8, 4)[m.lod]) * 6.283 / (8, 4)[m.lod]]
    m.pop()
def bike(m, col, seat='#1c1d1f'):
    r = .23; wheel_(m, 0, r, -.34, r); wheel_(m, 0, r, .36, r); paint(m, col, .4); A, B_, C_, D_ = (0, r, -.34), (0, r + .02, .02), (0, .52, -.14), (0, .55, .24)
    for a, b in ((A, B_), (B_, C_), (C_, A), (C_, D_), (B_, D_), (D_, (0, r, .36))): m.rod(a, b, .016, 4, False)
    m.rod(D_, (0, .7, .2), .012, 4, False); galv(m); m.rod((-.2, .72, .18), (.2, .72, .18), .011, 4, False); m.rod(C_, (0, .6, -.16), .011, 4, False); m.mat(seat, RUBBER, 0, .7); m.box((0, .62, -.17), (.09, .04, .2), .015 if m.lod == 0 else 0); m.rod((-.09, r + .02, .02), (.09, r + .02, .02), .01, 3, False)
@M('k_bikes', box=(.65, .8, .6), mass=18, knock='light', reach=.45)
def _(m):
    pu(m, (-.25, 0, .0), RZ(9) @ RY(12)); bike(m, '#3d7a86'); m.pop(); pu(m, (.45, .05, .12), RY(-48) @ RZ(83)); bike(m, '#b4503a'); m.pop()
    if m.lod < 2: m.mat('#e4b23c', PLASTIC, 0, .5); m.lathe([(0, 0), (.11, .02), (.12, .1), (0, .12)], 9, at=(.35, 0, -.45)); plastic(m, '#4f8f5a'); m.lathe([(0, 0), (.1, .1), (0, .2)], 9, at=(-.65, 0, .35))
@M('k_statue', box=(.3, 1.8, .3), mass=200, reach=.4)
def _(m):   # the pelican on a pile that stands by the drive
    pile_(m, 0, 0, 1.05, -.2, .16, cap=False); m.lod < 2 and coil(m, 0, .72, 0, .17, 5, .02, '#b9ab87', .03); pu(m, (0, 1.05, -.02), RY(20), 1.0); pelican(m); m.pop()
    r = rn(31); [(m.mat(('#b5ab93', '#a39a84')[i % 2], AGGR, 0, .96), m.box((.36 * math.cos(i * .8), .06, .36 * math.sin(i * .8)), (.2, .13 + .05 * r.random(), .18), .05 if m.lod == 0 else 0)) for i in range(8)]
def postpair(m, h=1.25, w=1.2, col='#8a7d66', r=.06): old(m, col); [m.box((x, h / 2 - .1, 0), (r * 1.6, h + .2, r * 1.6), .01 if m.lod == 0 else 0) for x in (-w, w)]
@M('k_lattice', box=(1.22, 1.25, .06), mass=35, reach=.5)
def _(m):
    postpair(m, 1.25); paint(m, '#cfd0c4', .7); [m.box((0, y, 0), (2.4, .07, .045), 0) for y in (.12, 1.14)]
    m.mat('#c6c8bc', WOOD, 0, .8, 0, 0); n = (15, 9, 5)[m.lod]; H0, H1 = .14, 1.12; H = H1 - H0
    for s in (-1, 1):
        for x in np.linspace(-1.17 - H * .7, 1.17, n + 3):
            a, b = x, x + H * .72; ya, yb = H0, H1
            if a < -1.17: ya = H0 + (-1.17 - a) / .72; a = -1.17
            if b > 1.17: yb = H1 - (b - 1.17) / .72; b = 1.17
            if yb - ya < .06 or (s > 0 and m.lod < 2 and .3 < x < .52): continue
            pa, pb = V3(a * s, ya, s * .008), V3(b * s, yb, s * .008); d = pb - pa; o = unit(np.cross(d, (0, 0, 1))) * .019; m.grid([[tuple(pa - o), tuple(pa + o)], [tuple(pb - o), tuple(pb + o)]], two=True)
def picket(m, seed, col, lean):
    r = rn(seed); postpair(m, 1.15); old(m, '#85796a'); [m.box((0, y, -.03), (2.4, .07, .032), 0) for y in (.24, .82)]; n = 15; w = 2.36 / n
    for i in range(n):
        if i == (4 if seed % 2 else 10): continue
        h = 1.04 + r.normal() * .025 - (.42 if i == (11 if seed % 2 else 2) else 0); t = r.uniform(.84, 1.1); m.mat(tuple(np.clip(hexc(col) * t, 0, 1)), WOOD, 0, .85, 0, 0); ww = w * .66 - .006 * r.random(); c = ww * .28
        o = [(-ww / 2, 0), (ww / 2, 0), (ww / 2, h - c), (ww / 2 - c, h), (-ww / 2 + c, h), (-ww / 2, h - c)]
        pu(m, (-1.18 + (i + .5) * w, .05 + r.random() * .025, .0), RZ(r.normal() * lean) @ RX(r.normal() * 1.2)); m.prism(o, .018, (0, 0, 0), b=0); m.pop()
    if m.lod < 2: m.mat(SILT, CONC, 0, .95); [m.box((x, LINE_AT, .012), (.1, .022, .004), 0) for x in np.linspace(-1.1, 1.1, 8)]
@M('k_picket', box=(1.22, 1.15, .05), mass=35, reach=.5)
def _(m): picket(m, 3, '#c9c6b6', 1.0)
@M('k_picket_b', box=(1.22, 1.15, .05), mass=35, reach=.5)
def _(m): picket(m, 8, '#8f8573', 3.4)
@M('k_ropepiles', box=(1.22, .85, .12), mass=200, reach=.5)
def _(m):   # short piles off the old dock, set by hand: none plumb, grey, one with what is left of its white
    for x, h, rz, rx, painted in ((-1.2, .78, 3.5, -2.0, False), (1.2, .64, -2.5, 3.0, True)):
        pu(m, (x, 0, 0), RZ(rz) @ RX(rx)); m.mat('#564e40', WOOD, 0, .93, 0, 0); m.lathe([(.105, -.3), (.1, .2)], 9, at=(0, 0, 0)); m.mat('#7d7464', WOOD, 0, .92, 0, 0); m.lathe([(.1, .2), (.092, h - .03), (.075, h + .012), (0, h + .012)], 9, at=(0, 0, 0))
        if painted and m.lod < 2: paint(m, '#b9b6a8', .75); m.lathe([(.098, h - .12), (.096, h - .05)], 9, at=(0, 0, 0))
        m.pop()
    m.mat('#8a7a5a', CLOTH, 0, .95); t = np.linspace(-1, 1, (19, 11, 5)[m.lod]); m.tube(np.stack([1.14 * t, .64 - .07 * t - .34 * (1 - t * t) + .012 * np.sin(t * 9), .09 + .02 * np.sin(t * 4)], 1), .021, 5 if m.lod == 0 else 3, False)
    if m.lod < 2: coil(m, -1.2, .48, 0, .11, 3, .019, '#8a7a5a', .032)
def gravel(m, seed, W=3.0, L_=4.2):
    """crushed lime rock spread for the car: thousands of loose stones on the marl of the yard, thrown aside by wheels into a ridge between and along the two ruts; grass where nothing rolls. No sheet under it: a flat one read as paper"""
    r = rn(seed); C = ('#cfc6b0', '#a69d87', '#ddd5c0', '#8b826e', '#bdb29a')
    def stone(x, z, s, c): m.mat(C[c], AGGR, 0, .97, 0, 0); a = r.uniform(0, 6.28); m.lathe([(s, -.004), (s * r.uniform(.45, .75), s * .34), (0, s * r.uniform(.4, .62))], 4 if m.lod == 0 else 3, at=(x, 0, z), R=RY(math.degrees(a)))
    def band(x0, sd, n, lo, hi):
        for i in range(n): x = x0 + r.normal() * sd; z = r.uniform(-L_ / 2 - .15, L_ / 2 + .15); stone(x + .05 * math.sin(z * 1.7 + x0 * 3), z, r.uniform(lo, hi) * (1.5 if r.random() < .03 else 1), int(r.integers(5)))
    k = (1.0, .14, 0)[m.lod]; g = (1.0, 2.1, 0)[m.lod]
    band(0, .22, int(150 * k), .016 * g, .040 * g); [band(s * (W / 2 - .12), .2, int(110 * k), .016 * g, .045 * g) for s in (-1, 1)]; [band(s * .74, .15, int(34 * k), .009 * g, .018 * g) for s in (-1, 1)]; band(0, W * .34, int(70 * k), .01 * g, .022 * g)
    if m.lod == 2: band(0, W * .3, 16, .09, .14)
    if m.lod < 2:   # dry grass between the stones: many short blades that lie out flat and end in a point (wide dark ones read as scraps of black card)
        for i in range((11, 3, 0)[m.lod]):
            m.mat(('#a0986a', '#8f9264', '#b0a274')[i % 3], CLOTH, 0, .95); pu(m, (r.normal(0, .13) if i % 4 else math.copysign(W / 2 + r.uniform(0, .25), r.normal()), 0, r.uniform(-L_ / 2, L_ / 2)), RY(r.uniform(0, 360)))
            for a in np.arange(11 if m.lod == 0 else 6) * (6.283 / (11 if m.lod == 0 else 6)):
                a += r.uniform(-.3, .3); l = r.uniform(.06, .14); h = r.uniform(.025, .06); c, q = math.cos(a), math.sin(a); w = .007 if m.lod == 0 else .012
                m.grid([[(q * w, 0, -c * w), (-q * w, 0, c * w)], [(c * l + q * .001, h, q * l - c * .001), (c * l - q * .001, h, q * l + c * .001)]], two=True)
            m.pop()
@M('k_drive_a', mass=1, reach=.3)
def _(m): gravel(m, 61)
@M('k_drive_b', mass=1, reach=.3)
def _(m): gravel(m, 77, 2.8)

# ---- the marina's own
@M('k_racked', box=(1.2, 1.9, 3.4), mass=1200, reach=.8)
def _(m):   # a boat on the shelf, without its trailer; the keel at its origin
    pu(m, (0, .42, 0)); z, b, sh = BO.hull(m, 6.3, 2.25, .66, .95, .4, '#31506b', .82, .14, 1, 2.3, '#ffffff', '#3f4a52'); m.mat('#d5d7d0', PLASTIC, 0, .6); BO.flat(m, z, b, sh - .03, .04)
    gel(m, '#e6e6e0'); m.box((0, .95, -.5), (.7, .55, .8), .08 if m.lod == 0 else 0); m.mat('#1c262c', PLASTIC, .2, .08); pu(m, (0, 1.34, -.14), RX(-30)); m.box((0, 0, 0), (.62, .28, .012), 0); m.pop(); BO.outboard(m, 0, -3.18, .14, .86, '#2c3236'); m.mat('#3f6a86', CLOTH, 0, .9); m.box((0, .78, 1.6), (1.3, .08, 1.1), .03 if m.lod == 0 else 0); m.pop()
def hullform(Lz, W, free, depth, n, k):
    """a sailing hull's surface: n stations, k points from one sheer under the keel to the other"""
    P = []
    for i in range(n):
        s = i / (n - 1); z = -Lz / 2 + s * Lz; e = max(.03, (1 - (max(0, s - .42) / .58) ** 2.3)) * (1 - .34 * (max(0, .42 - s) / .42) ** 2); w = W / 2 * e; d = depth * math.sin(math.pi * (.08 + .84 * s)) ** .8; f = free + .22 * (s - .35) ** 2 * 2.2
        P.append([(w * math.sin(a) * (abs(math.sin(a)) ** -.25 if abs(math.sin(a)) > 1e-6 else 0), f - (f + d) * max(0, math.cos(a)) ** .9, z - (.5 * s ** 6) * max(0, math.cos(a))) for a in np.linspace(-math.pi / 2, math.pi / 2, k)])
    return np.array(P)
@M('k_wreck', box=(1.8, 2.2, 4.6), mass=9000, reach=1.4)
def _(m):   # a nine metre sloop that the surge set down on the flats: heeled twenty five degrees, mast gone over the side; waterline at 0
    T = RY(0) @ RZ(25) @ RX(-3); up = V(0, -.08, 0); W_ = lambda q: np.asarray(q) @ T.T + up
    n, k = (25, 13, 8)[m.lod], (19, 11, 7)[m.lod]; P = W_(hullform(9.0, 3.0, .86, .72, n, k)); r = rn(12); nz = r.random((n, k))
    col = np.zeros((n, k, 3)); H = hullform(9.0, 3.0, .86, .72, n, k)
    for i in range(n):
        for j in range(k):
            y = P[i, j, 1]; hy = H[i, j, 1]
            c = hexc('#d2cebc') * (.94 + .07 * nz[i, j]) if hy > .68 else (hexc('#46656a') * (.86 + .3 * nz[i, j]) if hy > .04 else hexc('#7a4b3e') * (.85 + .25 * nz[i, j]))
            if y < .34: c = hexc('#6f7050') * (.9 + .25 * nz[i, j]) if y > .14 else hexc('#3b3f2c') * (.8 + .4 * nz[i, j])
            elif y < .52 + .2 * nz[i, j]: c = c * .7 + hexc('#8d8564') * .3
            elif j in (1, k - 2) or (nz[i, j] > .86 and hy > .2): c = c * .72 + hexc('#8c6a48') * .28
            col[i, j] = c
    m.mat('#ffffff', PAINT, 0, .42, 0, 0); m.grid(P, col=col, two=True, flip=True)
    # deck, with the trunk and its ports
    D = np.stack([H[:, 0], (H[:, 0] + H[:, -1]) / 2 + V(0, .12, 0), H[:, -1]], 1); m.mat('#c4c0af', PLASTIC, 0, .7); m.grid(W_(D), two=True)
    pu(m, up, T); gel(m, '#d5d2c3'); m.box((0, 1.12, .35), (1.5, .42, 2.9), .1 if m.lod == 0 else 0); gel(m, '#cbc8b8'); m.box((0, 1.36, .1), (1.2, .12, 1.9), .05 if m.lod == 0 else 0); m.mat('#12181c', PLASTIC, .3, .12); [m.box((s_ * .756, 1.14, z), (.012, .15, .42), 0) for s_ in (-1, 1) for z in (-.4, .35, 1.1)]; m.mat('#0d0f10', CONC, 0, .95); m.box((0, 1.0, -1.22), (.62, .5, .02), 0)
    old(m, '#8a7760'); [m.box((s_ * .98, .98, -2.6), (.09, .24, 1.9), 0) for s_ in (-1, 1)]; m.mat('#8a7760', WOOD, 0, .85); m.box((.2, 1.08, -2.3), (.06, .06, 1.3), 0)
    if m.lod < 2:
        [m.tube([(s_ * 1.3 * (1 - max(0, (z - 0) / 4.6) ** 2), .95, z), (s_ * 1.34 * (1 - max(0, (z - 0) / 4.6) ** 2), 1.55 if (s_, i) != (1, 2) else 1.2, z + (.25 if (s_, i) == (1, 2) else 0))], .016, 4, False) for s_ in (-1, 1) for i, z in enumerate((-3.4, -1.7, .1, 1.9, 3.3))]
        steel(m, '#b9bfc0', .35); [m.tube([(s_ * 1.34, 1.55, -3.4), (s_ * 1.34, 1.53, -1.7), (s_ * 1.3, 1.45, .1)], .008, 3, False) for s_ in (-1, 1)]; m.tube([(-1.05, 1.5, 3.3), (0, 1.72, 4.45), (1.0, 1.42, 3.3)], .018, 4, False)
    # keel and rudder
    m.mat('#4b4d3d', CONC, 0, .9); pu(m, (0, 0, 0), RY(-90)); m.prism([(-1.2, -.55), (-.75, -1.55), (.45, -1.55), (.8, -.55)], .16, (0, 0, 0), b=0); m.prism([(-4.35, .1), (-4.55, -1.0), (-4.05, -1.0), (-3.85, -.1)], .08, (0, 0, 0), b=0); m.pop()
    # the mast: a stump, and the rest of it over the side
    alu(m, '#b9bcb8', .45); m.lathe([(.09, 1.2), (.085, 3.3), (.02, 3.42), (0, 3.3)], 8, at=(0, 0, 1.0)); m.pop()
    a_ = W_((0, 3.3, 1.0)); alu(m, '#b9bcb8', .45); m.tube([tuple(a_), tuple(a_ + V(-1.6, -.9, .35)), (-4.9, -.22, 2.2)], np.array([.085, .075, .06]), 6); m.rod((-3.6, .25, 1.35), (-3.0, -.2, 2.9), .03, 5)
    m.rod(tuple(W_((0, 2.3, .95))), tuple(W_((.95, 1.0, -1.9))), .06, 6)   # the boom, down on the coaming
    # what is left of the mainsail, its blue cover split, hanging off the boom into the cockpit and over the side
    A, B = np.asarray(W_((0, 2.28, .9))), np.asarray(W_((.95, 1.02, -1.9))); ns, nd = (9, 5, 3)[m.lod], (5, 3, 2)[m.lod]; rr = rn(31)
    S_ = np.array([[A + (B - A) * i / (ns - 1) + np.asarray(W_((.55, 0, 0)) - W_((0, 0, 0))) * (j / (nd - 1)) * (.5 + .5 * np.sin(i * 1.3)) + V(0, -(j / (nd - 1)) * (.55 + .5 * rr.random()), 0) + V(rr.random() - .5, rr.random() - .5, rr.random() - .5) * (.12 if j else 0) for j in range(nd)] for i in range(ns)])
    m.mat('#56708a', CLOTH, 0, .9); m.grid(S_, two=True)
    steel(m, '#9aa0a0', .4); [m.tube(q, .007, 3, False) for q in ([tuple(a_), tuple(W_((1.3, 1.0, .9)) + V(.1, -.1, 0)), tuple(W_((1.36, .9, .8)))], [tuple(W_((0, 1.0, 4.4))), (-1.8, .2, 3.6), (-3.4, -.1, 2.1)], [(-4.9, -.2, 2.2), (-2.6, -.3, .2), tuple(W_((-1.3, .9, -.6)))])]
    if m.lod < 2:   # what is left of the mainsail, half in the water
        n2, k2 = (11, 7), (6, 4); n2, k2 = n2[m.lod], k2[m.lod]; A = np.linspace(W_((0, 2.3, .95)), W_((.95, 1.02, -1.9)), n2); Q = []
        for i in range(n2): t = i / (n2 - 1); B_ = V(-2.3 - .5 * math.sin(t * 3), -.02, 1.2 - 2.6 * t); Q.append([tuple(A[i] * (1 - v) + B_ * v + V(.1 * math.sin(i * 2.1 + v * 7), -.28 * math.sin(math.pi * v) + .08 * math.sin(i * 1.3 + v * 11), 0)) for v in np.linspace(0, 1, k2)])
        m.mat('#cbc7b4', CLOTH, 0, .92); m.grid(Q, two=True)
    if m.lod == 0: m.mat('#46503a', CLOTH, 0, .9); g = rn(5); [(lambda x, z: m.grid([[(x, -.02, z), (x + .14, -.02, z + .05)], [(x + .04 + g.normal() * .06, -.35 - .2 * g.random(), z + g.normal() * .08), (x + .09, -.35, z)]], two=True))(g.uniform(-1.4, .9), g.uniform(-3.6, 3.4)) for _ in range(40)]
@M('k_workboat', box=(1.5, 2.6, 4.4), mass=4000, reach=1.3)
def _(m):   # a lobster boat: the house forward, the deck aft stacked with traps; waterline at 0
    z, b, sh = BO.hull(m, 8.6, 2.9, .72, 1.25, .5, '#6d2f28', .84, .12, 0, 2.3, '#d9d7ca', '#40443c'); m.mat('#b9b6a6', PLASTIC, 0, .75); BO.flat(m, z, b, np.full(len(z), .34), .12)
    gel(m, '#dbd9cc'); m.box((0, 1.25, 1.35), (1.9, 1.5, 1.6), .1 if m.lod == 0 else 0); m.box((0, 2.08, 1.15), (2.2, .08, 2.3), .03 if m.lod == 0 else 0); m.mat('#182027', PLASTIC, .25, .1); m.box((0, 1.6, 2.16), (1.7, .5, .012), 0); [m.box((s_ * .956, 1.6, 1.4), (.012, .48, 1.1), 0) for s_ in (-1, 1)]
    r = rn(19)
    for i, (x, y, zz) in enumerate(((x, y, zz) for zz in (-3.1, -2.4, -1.7, -1.0) for x in (-.62, .2) for y in (.36, .79))):
        if (i % 7) != 3: walltrap(m, x + r.normal() * .03, y, zz, r.normal() * 4 + 90 * (i % 2 == 0) * 0, int(r.integers(4)), y > .5)
    if m.lod < 2: [buoy(m, .92, .62 + .05 * k, -2.6 + .34 * k, BU[k % 7], BU[(k + 2) % 7], 75) for k in range(5)]; alu(m); [m.rod((s_ * .9, 2.08, .1), (s_ * .9, 3.3, -.2), .02, 4, False) for s_ in (-1, 1)]; old(m); m.lathe([(.05, 2.1), (.04, 4.4), (0, 4.42)], 6, at=(0, 0, .6)); coil(m, -.8, .36, -.2, .28, 6, .018, '#c9bb93'); [BO.fender(m, s_ * 1.46, .42, q) for s_, q in ((1, -1.2), (1, 1.6), (-1, -1.9))]
    if m.lod < 2:
        m.mat('#2a2b29', RUBBER, 0, .9); [m.tube(np.stack([s_ * (b + .02), sh - .07, z], 1), .045, 5, False) for s_ in (-1, 1)]   # the rub rail
        m.mat('#dbd9cc', PLASTIC, 0, .6); [m.box((x, 1.6, 2.172), (.045, .52, .012), 0) for x in (-.85, -.29, .29, .85)]; [m.box((s_ * .966, 1.6, zz), (.012, .5, .045), 0) for s_ in (-1, 1) for zz in (.86, 1.4, 1.94)]
        m.mat('#1b1c1a', CONC, 0, .9); m.box((.38, 1.1, .545), (.62, 1.15, .012), 0); m.mat('#c99a2e', CLOTH, 0, .8); m.box((-.48, 1.25, .53), (.34, .7, .05), .02)   # the door open, oilskins on their nail
        g = rn(57)
        for x, zz, face in [(g.uniform(-.9, .9), 2.158, 0) for i in range(5)] + [(s_, g.uniform(.7, 1.9), 1) for s_ in (-1, 1) for i in range(3)]:   # rust that runs from the screws
            h = g.uniform(.2, .55); m.mat(('#8f6a48', '#a58562')[int(g.integers(2))], RUST, 0, .85)
            m.box((x, 1.34 - h / 2, zz), (.022, h, .006), 0) if not face else m.box((x * .953, 1.34 - h / 2, zz), (.006, h, .022), 0)
        m.mat('#c8562e', PLASTIC, 0, .7); t = np.linspace(0, 6.283, 13); m.tube(np.stack([-.55 + .26 * np.cos(t), 2.17 + 0 * t, .55 + .26 * np.sin(t)], 1), .055, 5, False); crate(m, .5, 2.12, 1.3, 14, '#4a6472', .6, .3, .42)   # ring and box on the roof
        steel(m, '#b9bcbb', .4); m.tube([(1.18, .5, -.05), (1.3, 1.85, -.05), (1.72, 2.05, -.05)], .035, 6, False); m.lathe([(.04, -.03), (.2, -.03), (.2, .03), (.04, .03)], 10, at=(1.68, 1.9, -.05), R=RX(90))   # the davit the traps come up by
@M('k_forklift', box=(1.1, 2.6, 2.6), mass=7000, reach=1.0)
def _(m):   # the big truck that takes the boats down: yellow gone chalky, rust at the welds
    paint(m, '#b59a4a', .55); m.box((0, .95, -.5), (1.9, .8, 2.3), .12 if m.lod == 0 else 0); m.box((0, 1.1, -1.75), (2.0, 1.1, .4), .18 if m.lod == 0 else 0); iron(m, '#2b2a27'); [m.box((s_ * .82, 2.05, z), (.09, 1.45, .09), 0) for s_ in (-1, 1) for z in (-1.0, .35)]; m.box((0, 2.8, -.33), (1.8, .08, 1.5), .02 if m.lod == 0 else 0); m.mat('#17181a', RUBBER, 0, .85); m.box((0, 1.55, -.6), (.5, .5, .4), .08 if m.lod == 0 else 0); m.rod((0, 1.35, .1), (0, 1.75, .25), .025, 4); m.lod < 2 and m.lathe([(.17, -.015), (.19, 0), (.17, .015)], 10, at=(0, 1.77, .27), R=RX(62))
    for s_ in (-1, 1): wheel(m, s_ * 1.02, .62, .45, .62, .42, '#c9a945'); wheel(m, s_ * .92, .42, -1.45, .42, .32, '#c9a945')
    iron(m, '#33322e'); [m.box((s_ * .62, 2.3, 1.02), (.14, 4.3, .18), 0) for s_ in (-1, 1)]; [m.box((0, y, 1.02), (1.3, .14, .12), 0) for y in (.5, 2.3, 4.35)]; m.box((0, .62, 1.16), (1.7, .5, .12), 0); rustm(m, '#8a6448'); [(m.box((s_ * .55, .5, 2.55), (.16, .09, 2.9), 0), m.box((s_ * .55, .62, 1.18), (.16, .3, .1), 0)) for s_ in (-1, 1)]; m.mat('#3b3f40', RUBBER, 0, .9); [m.box((s_ * .55, .56, 2.6), (.19, .035, 2.6), 0) for s_ in (-1, 1)]
    if m.lod == 0: steel(m, '#aeb2b2', .3); [m.rod((s_ * .4, .7, .92), (s_ * .4, 2.5, .96), .04, 6) for s_ in (-1, 1)]; rubber(m); [m.tube([(s_ * .22, 1.0, .9), (s_ * .3, 2.6, .86), (s_ * .24, 3.3, .98)], .022, 3, False) for s_ in (-1, 1)]; glow(m, 'yellow', '#ffb23a'); m.lathe([(.07, 0), (.06, .09), (0, .11)], 7, at=(.6, 2.85, -.9))
def stand_(m, x, z, h):
    iron(m, '#a8542f', .6); m.rod((x, 0, z), (x, h, z), .03, 5); [m.rod((x + .32 * math.cos(a), 0, z + .32 * math.sin(a)), (x, h * .72, z), .022, 4, False) for a in (0, 2.1, 4.2)]; m.box((x, h + .02, z), (.24, .04, .18), 0)
@M('k_stands', box=(1.2, .9, 2.0), mass=200, reach=.5)
def _(m):   # what holds a hull that is being worked on: screw stands, keel blocks, a ladder, sanding dust and tins
    [stand_(m, s_ * 1.02, z, .78) for s_ in (-1, 1) for z in (-1.7, 1.2)]; old(m); [(m.box((0, .1, z), (.55, .2, .25), 0), m.box((0, .3, z), (.3, .2, .5), 0)) for z in (-1.4, 1.3)]
    alu(m); [m.rod((1.75 + x, 0, -.2), (1.3 + x, 1.55, -.2), .022, 4, False) for x in (0, .34)]; [m.box((1.65 - .09 * i + .17, .26 * i + .2, -.2), (.34, .025, .07), 0) for i in range(5)]
    bucket(m, -1.5, 0, 1.6, '#c9c5b2'); paint(m, '#35607a'); [m.lathe([(.09, 0), (.09, .2), (0, .21)], 8, at=(x, 0, z)) for x, z in ((-1.3, 1.95), (-1.62, 2.05))]
@M('k_washpad', mass=1, reach=.3)
def _(m):   # where the salt is washed off: wet concrete, the puddle that never dries, a pressure washer and its hose
    r = rn(14); n = (26, 14, 8)[m.lod]; a = np.linspace(0, 2 * math.pi, n); q = [(3.4 * math.cos(t) * (1 + r.normal() * .05), 2.6 * math.sin(t) * (1 + r.normal() * .05)) for t in a]; q[-1] = q[0]
    m.mat('#9b978c', CONC, 0, .8); m.grid([[(0, .022, 0), (x, .02, z)] for x, z in q], N=np.broadcast_to(V(0, 1, 0), (n, 2, 3))); p = [(.3 + 1.9 * math.cos(t) * (1 + .22 * math.sin(t * 3) + r.normal() * .05), .2 + 1.25 * math.sin(t) * (1 + .18 * math.sin(t * 5 + 1))) for t in a]; p[-1] = p[0]
    m.mat('#3d3f3c', PLASTIC, .5, .03); m.grid([[(.3, .028, .2), (x, .026, z)] for x, z in p], N=np.broadcast_to(V(0, 1, 0), (n, 2, 3)))
    paint(m, '#8e3228'); m.box((-2.5, .28, -1.3), (.5, .34, .36), .04 if m.lod == 0 else 0); iron(m, '#22242a'); m.box((-2.5, .52, -1.3), (.28, .16, .2), 0); rubber(m); [m.lathe([(.04, -.03), (.12, -.025), (.12, .025), (.04, .03)], 9, at=(-2.5 + s_ * .26, .12, -1.44), R=RZ(90)) for s_ in (-1, 1)]
    m.mat('#c7a23c', PLASTIC, 0, .6); m.tube([(-2.3, .3, -1.2), (-1.7, .035, -.7), (-.9, .035, -1.1), (.1, .035, -.4), (1.0, .035, -.9), (1.6, .06, .1), (1.9, .05, .8)], .014, 4, False); iron(m); m.rod((1.9, .05, .8), (2.5, .05, 1.35), .012, 4)
    grate = -1.0; iron(m, '#43453f'); m.box((-.9, .032, 1.3), (.7, .012, .3), 0)
@M('k_pedestal', post=(.12, 1.1, .12), mass=25)
def _(m):   # power and water on the dock
    plastic(m, '#dcdbd0', .5); m.box((0, .45, 0), (.24, .9, .2), .03 if m.lod == 0 else 0); m.box((0, .98, 0), (.3, .18, .26), .05 if m.lod == 0 else 0); glow(m, 'lamp', '#ffe3b0'); m.box((0, .86, .105), (.16, .06, .006), 0); m.mat('#3a3d3f', PLASTIC, 0, .6); m.box((0, .62, .104), (.16, .22, .008), 0); m.mat('#c99c2c', RUBBER, 0, .7); m.lod < 2 and m.tube([(0, .58, .11), (.05, .25, .22), (.3, .02, .3), (.55, .015, .1), (.9, .015, .35)], .016, 4, False); galv(m); m.rod((-.12, .42, 0), (-.26, .42, .02), .016, 4)
@M('k_icehouse', box=(1.6, 2.7, 1.3), mass=3000, reach=1.2)
def _(m):   # ice in block and bag
    conc(m, '#a7a294'); m.box((0, .08, 0), (3.3, .18, 2.7), .01 if m.lod == 0 else 0); paint(m, '#dddcd0', .6); m.box((0, 1.33, 0), (3.0, 2.34, 2.4), .02 if m.lod == 0 else 0)
    if m.lod < 2: m.mat('#c6c7bd', PLASTIC, 0, .6); [m.box((x, 1.33, 1.203), (.016, 2.3, .006), 0) for x in (-.9, -.3)]; [m.box((s_ * 1.503, 1.33, z), (.006, 2.3, .016), 0) for s_ in (-1, 1) for z in (-.6, 0, .6)]
    m.mat('#cfd3cc', PLASTIC, 0, .4); m.box((.65, 1.14, 1.215), (1.0, 1.92, .03), .008 if m.lod == 0 else 0); galv(m); m.box((1.0, 1.15, 1.245), (.06, .34, .045), .01 if m.lod == 0 else 0); [m.box((.19, y, 1.24), (.14, .05, .02), 0) for y in (.55, 1.75)]
    picture(m, UV('k_ice'), rect(1.1, .86), (-.72, 1.66, 1.207), code=0); tin(m, '#b4b9b6', .55); m.box((-.65, 2.62, -.3), (1.1, .42, .8), .03 if m.lod == 0 else 0); m.mat('#3d4346', LOUVRE, .4, .5); m.box((-.65, 2.62, .104), (.9, .32, .006), 0)
    pu(m, (0, 2.62, .1), RX(5)); pu(m, (0, 0, 0), RX(90)); corr(m, -1.7, 1.7, -1.4, 1.62, 0, '#b9bcb6', rusty='#94715a'); m.pop(); m.pop()
    m.lod < 2 and (rustm(m, '#8a6448'), m.box((.65, .185, 1.23), (1.0, .02, .03), 0), m.mat(SILT, CONC, 0, .95), m.box((-.72, LINE_AT, 1.203), (1.5, .024, .004), 0), [m.box((s_ * 1.503, LINE_AT, 0), (.004, .024, 2.38), 0) for s_ in (-1, 1)])
@M('k_railend', post=(.1, .8, .1), mass=60)
def _(m):   # the last metre of a run of rail turns down into the ground; k_railend faces its +x away from the run
    old(m, '#8a7d69'); m.box((-.95, .3, -.17), (.15, .95, .2), .006 if m.lod == 0 else 0); galv(m, '#a3a9a8', .5); prof = [(.53, .0), (.56, .045), (.60, .07), (.625, .045), (.64, .01), (.68, .01), (.70, .045), (.725, .07), (.765, .045), (.80, .0)] if m.lod == 0 else [(.53, 0), (.6, .06), (.66, .01), (.725, .06), (.8, 0)]
    n = (9, 6, 3)[m.lod]; m.grid([[(-1.095 + 2.0 * t, .665 + (y - .665) * (1 - .55 * t) - .66 * t ** 2, z - .14 * math.sin(t * 2.4) * t) for y, z in prof] for t in np.linspace(0, 1, n)], two=True)

# ---- US-1: thirty years of poles and signs
def cpole(m, can=False):
    """a fourteen metre pole of spun concrete: tapered, stained under its irons, a cross arm with insulators at the top, the telephone and cable irons below. Wires hang from (+-.86, 13.62), (0, 14.27), (0, 8.2), (0, 7.5): keys.py"""
    n = 4 if m.lod == 2 else 6 if m.lod == 1 else 8
    conc(m, '#8f8b80'); m.lathe([(.245, -.4), (.225, .55)], n, at=(0, 0, 0)); conc(m, '#b4b0a3'); m.lathe([(.225, .55), (.185, 5.2), (.15, 10.0), (.125, 14.05), (0, 14.1)], n, at=(0, 0, 0))
    old(m, '#5f5446'); m.box((0, 13.55, .15), (1.96, .1, .11), 0); iron(m, '#3a3d3c', .5)
    for x in (-.86, .86):
        if m.lod < 2: m.rod((x * .55, 13.52, .15), (x * .1, 13.0, .13), .018, 4)
        m.mat('#7d8f93', PLASTIC, 0, .2, 0, 0); m.lathe([(.035, 13.6), (.06, 13.63), (.04, 13.66), (.055, 13.69), (0, 13.73)], 7 if m.lod < 2 else 4, at=(x, 0, .15))
    m.lathe([(.035, 14.08), (.06, 14.2), (.04, 14.25), (0, 14.3)], 7 if m.lod < 2 else 4, at=(0, 0, 0))
    if m.lod < 2:
        galv(m, '#8f9593', .55); [m.box((0, y, 0), (.06, .09, .42), 0) for y in (8.2, 7.5)]; m.tube([(.2, .1, .04), (.17, 5.0, .03), (.135, 10.4, .02), (.12, 13.4, .1)], .012, 4, False)
        old(m, '#6d6251'); m.box((.205, 1.4, .02), (.035, 2.6, .045), 0)
        rustm(m, '#8a7157'); [m.box((0, y, .001), (w, .035, w), 0) for y, w in ((13.42, .262), (8.2, .338), (7.5, .345))]
    if m.lod == 0:
        for i in range(12): y = 3.2 + i * .42; r = .225 - .1 * y / 14; steel(m); m.rod((r * .6, y, 0) if i % 2 else (-r * .6, y, 0), ((r + .14) if i % 2 else -(r + .14), y, 0), .011, 5)
        plate(m, 't_us1', rect(.001, .001), (0, -1, 0)); tin(m, '#d8d6cc'); m.box((0, 2.3, .2), (.12, .16, .012), .002); m.mat('#24231f', PLASTIC, 0, .6); [m.box((0, 2.34 - i * .04, .208), (.07, .022, .004), 0) for i in range(3)]
    if can:
        k = 10 if m.lod == 0 else 7 if m.lod == 1 else 5
        m.mat('#8b9496', PAINT, .2, .5, 0, 0); m.lathe([(0, 10.0), (.27, 10.02), (.29, 10.1), (.29, 10.95), (.25, 11.02), (0, 11.06)], k, at=(0, 0, .44)); galv(m, '#7d8482', .5); m.box((0, 10.2, .2), (.1, .07, .24), 0); m.box((0, 10.85, .2), (.1, .07, .24), 0)
        if m.lod < 2:
            m.mat('#5a4638', PLASTIC, 0, .25); [m.lathe([(.02, 11.05), (.045, 11.09), (.025, 11.12), (.04, 11.15), (0, 11.2)], 6, at=(x, 0, .44)) for x in (-.14, .14)]
            old(m, '#5f5446'); m.box((0, 12.35, .17), (1.3, .08, .09), 0); m.mat('#9aa6a8', PLASTIC, 0, .25); [(m.rod((x, 12.38, .2), (x, 12.05, .36), .028, 5), m.rod((x, 12.05, .36), (x * .9, 12.1, .4), .012, 4)) for x in (-.55, .55)]
            iron(m, '#1b1c1c', .55); [m.tube([(x * .86, 13.62, .15), (x * .75, 12.9, .34), (x * .55, 12.38, .22)], .007, 3, False) for x in (-1, 1)]; [m.tube([(x * .55, 12.05, .36), (x * .42, 11.55, .55), (x * .14, 11.18, .44)], .007, 3, False) for x in (-1, 1)]
            rustm(m, '#96663f'); m.lod == 0 and m.box((.06, 10.3, .732), (.05, .5, .004), 0)
@M('k_cpole', post=(.22, 14, .97), mass=3200, reach=.4)
def _(m): cpole(m)
@M('k_cpole_t', post=(.22, 14, .97), mass=3400, reach=.6)
def _(m): cpole(m, True)

def cabinet(m, cell, w, h, at, depth=.22, frame='#3b4240', code='lit'):
    x, y, z = at; paint(m, frame, .5); m.box((x, y, z), (w + .1, h + .1, depth), .012 if m.lod == 0 else 0)
    [picture(m, UV(cell), rect(w, h), (x, y, z + s * (depth / 2 + .004)), RY(0 if s > 0 else 180), code=G[code]) for s in (-1, 1)]
def streak(m, x, y, z, L_, w=.035): m.lod == 0 and (rustm(m, '#8d6040'), m.box((x, y - L_ / 2, z), (w, L_, .004), 0))
def post_(m, x, z, h, r=.075, col='#6f6a60', rusty=True):
    k = 9 if m.lod == 0 else 6 if m.lod == 1 else 4
    galv(m, col, .6); m.lathe([(r, -.4), (r * .92, h), (0, h + .02)], k, at=(x, 0, z)); rusty and (rustm(m, '#8a6144'), m.lathe([(r * 1.06, -.05), (r * 1.04, .45)], k, at=(x, 0, z))); conc(m, '#a5a196'); m.lathe([(r * 2.4, -.1), (r * 2.0, .09), (0, .11)], k, at=(x, 0, z))
@M('k_tall_luna', post=(.16, 7, .9), mass=900, reach=1.8, lamps=[(0, 5.2, .9)])
def _(m):   # two steel posts, the enamel cabinet of 1970, a small board hung under it that has slipped on one chain
    for x in (-1.25, 1.25): post_(m, x, 0, 7.1, .085)
    cabinet(m, 't_luna', 3.0, 1.39, (0, 6.1, 0), .24, '#6d5a37'); paint(m, '#7a2e23', .55); [m.box((x, 7.0, 0), (.16, .3, .16), .01) for x in (-1.25, 1.25)]
    iron(m, '#2a2b2a', .6); m.lod < 2 and [m.rod((-.55, 5.39, 0), (-.55, 5.05, 0), .008, 4), m.rod((.55, 5.39, 0), (.55, 4.93, 0), .008, 4)]
    pu(m, (0, 4.68, 0), RZ(-5.5)); cabinet(m, 't_claws', 1.25, .74, (0, 0, 0), .05, '#8d8474', 'none'); m.pop(); streak(m, -1.25, 5.3, .09, 1.1); streak(m, 1.25, 5.3, .09, .6, .025)
@M('k_tall_liq', post=(.16, 7, .9), mass=800, reach=1.0, lamps=[(.2, 5.0, .7)])
def _(m):   # one pipe, a cabinet of the sixties with a tin arrow and its bulbs, half of them dead
    post_(m, -.55, 0, 7.6, .11, '#5d6663'); cabinet(m, 't_liq', 1.55, 1.94, (.38, 5.9, 0), .26, '#20464d')
    paint(m, '#a8432c', .55); A = [(-1.05, 4.75), (.7, 4.75), (.7, 4.62), (1.18, 4.42), (.7, 4.2), (.7, 4.42), (-1.05, 4.42)]; m.prism(A, .13, (0, 0, 0), b=.008 if m.lod == 0 else 0)
    r = rn(9)
    if m.lod < 2:
        for i, x in enumerate(np.linspace(-.92, .62, 11 if m.lod == 0 else 6)):
            for s in (-1, 1):
                if r.random() < .6: glow(m, 'bulb', '#ffd28a')
                else: m.mat('#6f6a5c', PLASTIC, 0, .4)
                m.lathe([(.032, 0), (.028, .028), (0, .042)], 5, at=(x, 4.58, s * .068), R=RX(90 * s))
    iron(m, '#2c302f', .55); m.rod((-.55, 7.5, 0), (.9, 6.93, 0), .018, 5); streak(m, -.55, 4.9, .115, 1.4); streak(m, .9, 4.9, .14, .5, .03)
@M('k_tall_fish', post=(.14, 5, .85), mass=420, reach=1.4)
def _(m):   # two creosoted poles from the fish dock, a painted board between them, a fish sawn out of plywood on top
    for x, h, a in ((-1.45, 4.9, .8), (1.42, 4.7, -.6)): pu(m, (x, 0, 0), RZ(a)); old(m, '#7d7060'); m.lathe([(.13, -.4), (.105, h), (0, h + .02)], 8 if m.lod < 2 else 5, at=(0, 0, 0)); m.pop()
    cabinet(m, 't_fish', 2.66, 1.23, (0, 3.75, 0), .07, '#ded8c4', 'none'); old(m, '#8a7c68'); [m.box((0, y, -.0), (3.2, .09, .05), 0) for y in (3.08, 4.43)]
    F = [(-1.0, 4.95), (-.62, 4.7), (-.2, 4.62), (.35, 4.68), (.72, 4.9), (1.05, 4.62), (.96, 5.0), (1.08, 5.42), (.7, 5.16), (.35, 5.36), (-.15, 5.45), (-.62, 5.3)]; paint(m, '#3f7487', .65); m.prism(F, .05, (0, 0, .03), b=0); paint(m, '#e8e2cc', .6); m.prism([(-.95, 4.95), (-.62, 4.73), (-.2, 4.66), (.35, 4.72), (.68, 4.9), (.3, 4.92), (-.4, 4.9)], .012, (0, 0, .062), b=0)
    paint(m, '#1c1d1c', .5); m.lod < 2 and m.lathe([(.05, 0), (0, .012)], 7, at=(-.68, 5.08, .06), R=RX(90))
    iron(m, '#33302c', .6); m.lod < 2 and [m.tube([(x, 4.5, .06), (x, 4.62, .34), (x, 4.48, .5)], .014, 4, False) for x in (-.75, .75)]; m.lod < 2 and [(glow(m, 'bulb', '#ffe0ae'), m.lathe([(.11, 0), (.07, .09), (0, .1)], 7, at=(x, 4.4, .5))) for x in (-.75, .75)]
@M('k_tall_marine', post=(.15, 6, .9), mass=600, reach=1.5, lamps=[(0, 4.2, .7)])
def _(m):   # the reader board on its one rusty pipe, letters gone, the round company board above it faded to nothing
    post_(m, 0, -.02, 5.9, .12, '#6c5a4a'); cabinet(m, 't_marine', 2.8, 1.16, (0, 3.9, .12), .2, '#8c8f8a')
    paint(m, '#cfcabb', .6); k = 18 if m.lod == 0 else 10; m.lathe([(.55, -.06), (.55, .06), (0, .06)], k, at=(0, 5.6, .14), R=RX(90)); paint(m, '#9a5a48', .65); m.lathe([(.55, -.07), (.62, -.05), (.62, .07), (.55, .08)], k, at=(0, 5.6, .14), R=RX(90))
    paint(m, '#5c7580', .7); [m.prism([(-.34, -.05), (.2, -.14), (.36, 0), (.2, .12), (-.34, .05)], .01, (0, 5.6, .14 + s * .068), b=0) for s in (-1, 1)]
    streak(m, -.9, 3.32, .225, .5); streak(m, .7, 3.32, .225, .9, .05); streak(m, 0, 3.3, .1, 1.6, .06)
@M('k_tall_rooms', post=(.13, 7, .9), mass=520, reach=.5)
def _(m):   # the blade sign of a place that lets rooms by the week: not lit for years
    post_(m, 0, 0, 7.4, .09, '#7a7f7c'); cabinet(m, 't_rooms', .72, 2.62, (.52, 5.8, 0), .16, '#46565a', 'none'); iron(m, '#3a3e3c', .55); [m.rod((0, y, 0), (.2, y, 0), .025, 5) for y in (4.7, 6.9)]
    m.lod < 2 and [(tin(m, '#9aa3a0'), m.rod((0, 7.35, 0), (.8, 7.15, 0), .012, 4))]; streak(m, .52, 4.5, .09, .8); streak(m, .24, 7.1, .09, 1.7, .025)
@M('k_tall_dive', post=(.11, 5.4, .85), mass=260, reach=.6, lamps=[(.3, 4.2, .5)])
def _(m):
    post_(m, 0, 0, 5.6, .075, '#c4c6c0'); cabinet(m, 't_dive', .94, 1.71, (.56, 4.4, 0), .14, '#e4e1d6'); galv(m, '#aeb4b2', .5); [m.rod((0, y, 0), (.12, y, 0), .02, 5) for y in (3.7, 5.1)]; streak(m, .56, 3.52, .08, .4)
@M('k_lunaboard', mass=40, reach=1.4)
def _(m):   # the old enamel sign over the door of the yellow store: hung on its front at 3 m
    cabinet(m, 't_luna', 3.1, 1.44, (0, 0, .05), .06, '#8a6c33', 'none'); iron(m, '#5b4a35', .6); [m.lathe([(.022, 0), (0, .012)], 5, at=(x, y, .085), R=RX(90)) for x in (-1.45, 1.45) for y in (-.62, .62)] if m.lod == 0 else None; streak(m, -1.45, -.66, .02, .5, .03); streak(m, 1.45, -.66, .02, .32, .025)

# ---- small things of the roadside
@M('k_newsbox', post=(.6, 1.1, .5), mass=90)
def _(m):
    for i, (x, c, a, h) in enumerate(((-.52, '#8d4a3a', 4, .0), (0, '#3f6480', -2, .06), (.53, '#b9b4a2', -7, -.03))):
        pu(m, (x, 0, i * .03), RY(a)); galv(m, '#6d7270', .6); m.box((0, .2, -.02), (.09, .42, .09), 0); m.box((0, .02, -.02), (.34, .04, .34), 0); paint(m, c, .55); m.box((0, .71 + h, 0), (.45, .66, .38), .02 if m.lod == 0 else 0)
        m.mat('#20262a', PLASTIC, 0, .15); m.box((0, .79 + h, .192), (.37, .4, .006), 0); picture(m, UV(f'news{i}'), rect(.31, .34), (0, .79 + h, .197))
        iron(m, '#33302c', .4); m.lod < 2 and m.box((0, .52 + h, .2), (.2, .025, .02), 0); pu(m, (0, 1.06 + h, 0), RX(8)); paint(m, c, .55); m.box((0, 0, 0), (.48, .05, .42), .01 if m.lod == 0 else 0); m.pop(); streak(m, -.19, .6 + h, .196, .2, .02); m.pop()
@M('k_payphone', post=(.35, 2.1, .6), mass=130)
def _(m):
    galv(m, '#8d9492', .55); m.box((0, .55, -.1), (.12, 1.15, .1), 0); tin(m, '#a9afad'); m.box((0, 1.45, -.17), (.74, .86, .04), 0); [m.box((s * .36, 1.45, .02), (.025, .86, .38), 0) for s in (-1, 1)]; m.box((0, 1.89, .02), (.76, .03, .4), 0)
    paint(m, '#33547a', .5); m.box((0, 2.06, .02), (.8, .3, .42), .012 if m.lod == 0 else 0); picture(m, UV('t_phone'), rect(.44, .28), (0, 2.06, .236)); [picture(m, UV('t_phone'), rect(.4, .27), (s * .406, 2.06, .02), RY(90 * s)) for s in (-1, 1)]
    paint(m, '#24282a', .4); m.box((0, 1.4, -.09), (.26, .46, .12), .02 if m.lod == 0 else 0); tin(m, '#c2c5c2'); m.lod < 2 and [m.box((-.05 + i % 3 * .05, 1.42 - i // 3 * .05, -.024), (.028, .028, .01), 0) for i in range(12)]
    iron(m, '#111212', .35); m.tube([(-.1, 1.6, -.02), (-.19, 1.55, .0), (-.18, 1.3, .02), (-.11, 1.27, -.02)], .026, 5); m.lod < 2 and m.tube([(-.11, 1.27, -.02), (-.14, .85, .06), (-.02, 1.02, .02), (.04, 1.2, -.03)], .008, 4, False); streak(m, .25, 1.9, -.146, .7)
@M('k_shelter', box=(1.7, 2.5, .9), mass=700, reach=1.6)
def _(m):   # the county's bus shelter: four posts, a shed of corrugated iron that has lost its paint, a back of boards, a bench
    galv(m, '#848b88', .55); [m.box((x, h / 2 - .15, z), (.09, h + .3, .09), 0) for x in (-1.55, 1.55) for z, h in ((-.72, 2.18), (.72, 2.5))]; [m.box((0, y, z), (3.2, .07, .05), 0) for y, z in ((2.16, -.72), (2.48, .72))]
    n = 23 if m.lod == 0 else 12 if m.lod == 1 else 2
    pu(m, (0, 2.36, 0), RX(-12.4)); r = rn(3)
    P = [[(x, .034 + (.016 if (i % 2 and m.lod < 2) else 0), z) for i, x in enumerate(np.linspace(-1.75, 1.75, n * 2 - 1))] for z in (-.92, .92)]; tin(m, '#9da19c', .55); m.grid(P, two=True)
    m.lod < 2 and [(rustm(m, '#8c6247'), m.box((r.uniform(-1.6, 1.6), .06, .6 + r.uniform(-.1, .2)), (r.uniform(.05, .24), .005, r.uniform(.15, .55)), 0)) for i in range(9)]; m.pop()
    old(m, '#8c8272'); [m.box((0, y + rn(int(y * 9)).normal() * .008, -.74), (3.16, .19, .025), 0) for y in (.62, .84, 1.06, 1.28, 1.5)]
    old(m, '#7a6b56'); [m.box((0, .47, z), (2.5, .045, .13), 0) for z in (-.48, -.33, -.18)]; galv(m, '#70766f', .6); [m.box((x, .22, -.33), (.06, .46, .42), 0) for x in (-1.1, 0, 1.1)]
    picture(m, UV('t_us1'), rect(.4, .31), (1.2, 1.75, -.71)); conc(m, '#a29e92'); m.box((0, 0, 0), (3.5, .1, 1.8), 0)
@M('k_culvert', mass=900, reach=.9)
def _(m):   # where a drive crosses the ditch: the mouth of the pipe in its block of concrete, weeds about
    conc(m, '#a19d90'); m.box((0, .11, 0), (1.5, .34, .22), .02 if m.lod == 0 else 0); [m.box((s * .84, .03, .12), (.22, .22, .4), .01 if m.lod == 0 else 0) for s in (-1, 1)]
    k = 14 if m.lod == 0 else 8; rustm(m, '#77604e'); m.lathe([(.2, 0), (.205, .09), (.17, .09), (.165, 0)], k, at=(0, .06, .1), R=RX(90)); m.mat('#141310', CONC, 0, 1.0); m.lathe([(0, .005), (.168, .006)], k, at=(0, .06, .11), R=RX(90))
    r = rn(21)
    if m.lod < 2:
        for i in range(16 if m.lod == 0 else 6):
            m.mat(('#77804f', '#8b8552', '#697446')[i % 3], CLOTH, 0, .95); pu(m, (r.uniform(-1.1, 1.1), -.02, r.uniform(.15, .55)), RY(r.uniform(0, 360))); [m.grid([[(-.012, 0, 0), (.012, 0, 0)], [(math.cos(a) * .12, .15 + .1 * r.random(), math.sin(a) * .12), (math.cos(a) * .12 + .004, .14, math.sin(a) * .12)]], two=True) for a in np.arange(5) * 1.26]; m.pop()
@M('k_route', post=(.04, 2.6, .25), mass=16)
def _(m):
    upost(m, 2.5); plate(m, 't_us1', rrect(.62, .48, .03), (0, 2.22, .045)); tin(m, '#e4e2d8'); m.box((0, 1.78, .045), (.46, .24, .006), 0); m.mat('#20211f', PLASTIC, 0, .6); [m.box((x, 1.78, .05), (w, .045, .003), 0) for x, w in ((-.1, .14), (.1, .14))]
@M('k_plywood', post=(.05, 1.2, .3), mass=30)
def _(m):   # half a sheet of plywood painted by hand, nailed to two stakes, leaning
    old(m, '#8a7b64'); [m.box((x, .5, -.04), (.07, 1.35, .05), .004 if m.lod == 0 else 0) for x in (-.45, .48)]; pu(m, (0, .94, 0), RX(-6) @ RZ(3.5)); cabinet(m, 't_claws', 1.22, .72, (0, 0, 0), .025, '#b7a785', 'none'); m.pop()
@M('k_forsale', box=(1.2, 1.9, 3.3), mass=1000, reach=1.0)
def _(m):   # an old skiff on its trailer at the edge of the road, a flap of cardboard against the wheel
    trailer(m, 5.6, '#8b8376'); pu(m, (0, 1.0, -.1)); skiff(m, '#c6cbc2', 0, False, True); m.pop()
    pu(m, (1.3, .36, .2), RY(78) @ RX(-13) @ RZ(3)); m.mat('#9a7d52', CLOTH, 0, .95); m.box((0, 0, -.012), (.82, .42, .014), 0); picture(m, UV('t_sale'), rect(.8, .32), (0, .01, 0)); m.pop()
    for zz in (2.6, 2.9): cinder(m, .12, -.02, zz, 90 if zz > 2.7 else 74)

def multi(m, rows, col, top, wobble):
    """a sign the tenants share: boards of their own painting one over the other on a pair of pipes, one hung askew"""
    for x in (-.98, .98): post_(m, x, 0, top, .065, col)
    for (cell, w, h, y, a, fr) in rows: pu(m, (wobble * a * .03, y, 0), RZ(a)); cabinet(m, cell, w, h, (0, 0, 0), .06, fr, 'none'); m.pop()
    iron(m, '#3a3b38', .6); m.box((0, top - .03, 0), (2.1, .06, .06), 0); streak(m, -.9, 2.2, .07, .9); streak(m, .7, 2.2, .07, .5, .02)
@M('k_tall_multi_a', post=(.13, 5.6, .9), mass=380, reach=1.1)
def _(m): multi(m, (('k_plank0', 2.3, .83, 5.1, .3, '#d9d3c0'), ('k_plank1', 2.05, .74, 4.18, -.8, '#a9b890'), ('k_plank2', 2.2, .8, 3.3, .2, '#2c4d68'), ('t_us1', .6, .47, 2.55, -4, '#222')), '#7a8280', 5.55, 1)
@M('k_tall_multi_b', post=(.13, 5.3, .9), mass=360, reach=1.1)
def _(m): multi(m, (('k_plank4', 2.15, .78, 4.9, -.5, '#6e3b28'), ('k_plank6', 2.3, .83, 3.98, .4, '#a8543e'), ('k_plank3', 1.85, .67, 3.14, -5.5, '#b98a3c')), '#6c5f50', 5.3, -1)
@M('k_tall_multi_c', post=(.13, 6.0, .9), mass=400, reach=1.1)
def _(m): multi(m, (('t_claws', 1.9, 1.13, 5.3, 1.1, '#b8ae92'), ('k_plank7', 2.2, .8, 4.18, -.3, '#cfd6d4'), ('k_plank5', 2.2, .8, 3.3, .6, '#d8d6cc')), '#868c86', 5.95, 1)
@M('k_litter', mass=1, reach=.6)
def _(m):   # what the wind leaves along a fence: cups, cans, a flattened carton, a bag caught in the grass, a fallen frond
    r = rn(33)
    if m.lod < 2:
        for i in range(14 if m.lod == 0 else 7):
            x, z = r.normal(0, .55), r.normal(0, .25); k = i % 4; pu(m, (x, .02, z), RY(r.uniform(0, 360)) @ RZ(r.normal() * 9))
            if k == 0: m.mat(('#d9d6cc', '#c4503c', '#e4e0d4')[i % 3], PLASTIC, 0, .5); m.lathe([(.028, 0), (.038, .1), (0, .1)], 7, at=(0, .03, 0), R=RZ(84))
            elif k == 1: m.mat(('#aab0b2', '#3c6b9a', '#9a3b30')[i % 3], STEEL, .7, .4); m.lathe([(0, 0), (.033, .006), (.033, .115), (0, .12)], 7, at=(0, .034, 0), R=RX(88))
            elif k == 2: m.mat('#9c8260', CLOTH, 0, .95); m.box((0, 0, 0), (.3 + .2 * r.random(), .012, .22 + .12 * r.random()), 0)
            else: m.mat('#cfd3d0', PLASTIC, 0, .35); m.grid([[(-.11 + j * .11 + r.normal() * .03, abs(r.normal()) * .07, -.09 + q * .18 + r.normal() * .03) for j in range(3)] for q in range(2)], two=True)
            m.pop()
    n = 11 if m.lod == 0 else 6 if m.lod == 1 else 3; m.mat('#8a7a4c', CLOTH, 0, .9); P = [(-.7 + 1.5 * t, .03 + .1 * math.sin(t * 3), .35 - .2 * t * t) for t in np.linspace(0, 1, 5)]; m.tube(P, .012, 4, False)
    for i in range(n):
        t = (i + .5) / n; x, y, z = -.7 + 1.5 * t, .03 + .1 * math.sin(t * 3), .35 - .2 * t * t
        for s in (-1, 1): m.grid([[(x, y, z), (x + .04, y, z)], [(x + .22, .012, z + s * .36 * (1 - t * .5)), (x + .24, .012, z + s * .36 * (1 - t * .5))]], two=True)
