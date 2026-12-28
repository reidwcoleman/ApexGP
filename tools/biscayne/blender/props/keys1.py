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
def _(m):  # boats on shelves, three high, two bays; galvanised steel, a hull in nearly every place
    cols = ['#f1f2f0', '#25486d', '#f1f2f0', '#cfe0e0', '#f1f2f0', '#8a2b28']; tin(m, '#a7b1b2', .5); [m.box((x, 3.7, z), (.2, 7.4, .2), .01) for x in (-5.2, 0, 5.2) for z in (-2.4, 1.6)]; [m.box((x, y, -.4), (.14, .2, 5.4), .01) for x in (-5.2, 0, 5.2) for y in (2.55, 5.05, 7.3)]; [m.box((0, y - .06, z), (10.4, .16, .12), .01) for y in (2.55, 5.05) for z in (-2.0, 1.2)]; [m.rod((x, .3, -2.4), (x + 5.2, 2.4, -2.4), .02, 4) for x in (-5.2, 0)]
    for i, (x, y) in enumerate([(x, y) for y in (.75, 3.1, 5.6) for x in (-3.85, -1.35, 1.35, 3.85)]):
        if i in (3, 9): continue
        k = [skiff, None][i % 3 == 1]; pu(m, (x, y + .02, -.4 + .1 * (i % 3)), RY(180 if i % 5 == 0 else 0), .98)
        if k: skiff(m, cols[i % 6], 0, i % 4 == 0)
        else: z, b, s = BO.hull(m, 6.2, 2.25, .75, 1.05, .4, None, .82, .15, 0, 2.5, cols[i % 6], '#23324a'); gel(m); BO.flat(m, z, b, s, .02); m.box((0, 1.1, -.4), (.8, .8, .9), .07); alu(m); [m.tube([(sx * .45, .8, zz), (sx * .7, 2.05, zz)], .022, 5) for sx in (-1, 1) for zz in (.2, -1.0)] if i < 8 else None; m.mat('#2a5677', CLOTH, 0, .7); m.box((0, 2.08, -.4), (1.6, .05, 1.8), .02) if i < 8 else None; [BO.outboard(m, sx, -3.15, .3, .9) for sx in (-.3, .3)]
        m.pop()
@M('k_kayaks', box=(1.5, 1.6, .5), mass=140, knock='light')
def _(m):  # six of them on a rack of old boards
    old(m, '#9b8b72'); [m.box((x, .8, z), (.09, 1.65, .09), .005) for x in (-1.0, 1.0) for z in (-.45, .45)]; [m.box((x, y, 0), (.07, .07, 1.3), .004) for x in (-1.0, 1.0) for y in (.35, .85, 1.35)]
    for i, (y, z, c) in enumerate([(y, z, c) for (y, z), c in zip(((.5, -.33), (.5, .33), (1.0, -.33), (1.0, .33), (1.5, -.3), (1.5, .34)), ('#e9b424', '#d9512c', '#2f8f9d', '#e9b424', '#7fae3c', '#d9512c'))]): q = np.linspace(0, 1, L(m, 13, 7, 5)); w = .33 * np.sin(q * math.pi) ** .62 + .01; plastic(m, c, .45); m.lathe(np.c_[w, q * 3.2 - 1.6], L(m, 14, 14, 14), at=(0, y, z), R=RZ(90 + (i % 3 - 1) * 1.2), squash=(.52, 1), crease=80); m.lod == 0 and (m.mat('#1b1d1f', PLASTIC, 0, .7), m.lathe([(.0, .001), (.2, .0)], 14, at=(-.1, y + .165, z), squash=(1.9, 1)))
# ---- the lobster trade
def trap(m, c=0):  # a crate of slats with a throat in the lid
    col = ('#9c8f79', '#b3a68e', '#7f7767')[c % 3]; m.mat(col, WOOD, 0, .9, 0, 0)
    if m.lod: m.mat(tuple(hexc(col) * .95), LOUVRE, 0, .9, 0, 0); m.box((0, .21, 0), (.8, .42, .58), .0); return
    for y in (.03, .125, .22, .315, .40): [m.box((0, y, s * .28), (.8, .062, .018), 0) for s in (-1, 1)]; [m.box((s * .39, y, 0), (.018, .062, .55), 0) for s in (-1, 1)]
    [m.box((x, .425, 0), (.066, .016, .58), 0) for x in np.linspace(-.36, .36, 8) if abs(x) > .06]; m.mat('#2a2824', CONC, 0, .95); m.box((0, .06, 0), (.74, .1, .52), 0); m.box((0, .385, 0), (.2, .02, .2), 0)
def buoy(m, x, y, z, c, c2, tilt=0): pu(m, (x, y, z), RX(tilt)); m.mat(c, PLASTIC, 0, .75, 0, 0); m.lathe([(.02, -.17), (.075, -.13), (.085, -.02), (.085, .02)], 9); m.mat(c2, PLASTIC, 0, .75, 0, 0); m.lathe([(.085, .02), (.075, .12), (.03, .17), (0, .17)], 9); m.pop()
BU = ['#e9572e', '#f2c53a', '#f4f1e6', '#2f8f9d', '#d43f6b', '#6fa63d', '#27507a']
@M('k_traps', box=(1.35, 1.8, .66), mass=420, reach=.7)
def _(m):  # out of season they stand in every yard, four high
    r = rn(3)
    for i, x in enumerate((-.88, 0, .88)):
        for j in range((4, 4, 3)[i]): pu(m, (x + r.normal() * .02, j * .435, r.normal() * .03), RY(r.normal() * 3)); trap(m, int(r.integers(3))); m.pop()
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
