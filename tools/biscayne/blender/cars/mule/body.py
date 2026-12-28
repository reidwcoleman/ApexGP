"""The old pickup ("Mule", maker Drayton, both invented): sheet metal, chassis, wheels and what lies in the bed, built from nothing. No real maker's face, badge or lettering.
    heavy.sh blender blender -b --factory-startup --python-exit-code 3 --python body.py      -> assets-src/biscayne/cars/mule_body.npz, then pack.py
Measures: tyres .365 m, axles 3.10 m apart, 5.27 m long, 1.96 m wide, 1.80 m high: a half-ton long bed of about 1970."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import shape as s_; from shape import *
bpy.ops.wm.read_factory_settings(use_empty=True); ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), *['..'] * 5))
ZF, ZR, R, YW, RA = 1.55, -1.55, .365, .385, .452 # axles, tyre, middle and radius of the wheel arches
# materials. painted sheet: (rust, bare, own tone) on top of the patina picture. steel with paint on it ('texpaint'): colour + how rusty. chrome, satin: a = how pitted
PA, CR = ('paint', (0, 0, 0, 1)), ('paint2', (0, 0, 0, 1)); pa = lambda r=0., b=0., t=0.: ('paint', (r, b, t, 1)); cr2 = lambda r=0., b=0., t=0.: ('paint2', (r, b, t, 1))
chrome = lambda w=.35: ('chrome', (0, 0, 0, w)); steel = lambda c, w=.5: ('texpaint', (*c, w)); gen = lambda r, g, b, ro=.6: ('gen', (r, g, b, ro)); genm = lambda r, g, b, ro=.4: ('genm', (r, g, b, ro))
RUB, UND, BLK, FRAME = ('rubber', (0, 0, 0, 1)), ('under', (0, 0, 0, 1)), gen(.05, .05, .05, .85), steel((.13, .12, .115), .62)
IVORY = (.80, .765, .66)
def warp(part, k0, f): # what was put into `part` since k0 goes somewhere else
    L = PARTS[part]
    for i in range(k0, len(L)): P, N, *r = L[i]; Q = f(P.reshape(-1, 3).astype(float)).reshape(P.shape); a = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); b = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); M = unit(a) - unit(b); L[i] = (Q.astype(np.float32), unit(N + M[:, None]).astype(np.float32), *r)
V3 = lambda *a: np.stack(np.broadcast_arrays(*[np.asarray(x, float) for x in a]), 1)
mark = lambda part='body': len(PARTS.setdefault(part, []))

# ================================================================ the section of the body, from the sill up and over the shoulder: s = metres along it
_lo = cr(A([(.898, .425), (.925, .50), (.943, .58), (.954, .655), (.957, .702)]), lin(0, 1, 60)); _up = cr(A([(.9695, .7165), (.9745, .765), (.9795, .86), (.9785, .955), (.971, 1.035), (.953, 1.102), (.922, 1.149), (.880, 1.178), (.800, 1.194), (.660, 1.203)]), lin(0, 1, 140)); _p = even(np.concatenate([_lo, _up]), .0015)
for _ in range(9): _p = np.concatenate([_p[:1], (_p[:-2] + 2 * _p[1:-1] + _p[2:]) / 4, _p[-1:]])
_s = cum(_p); _n = np.gradient(_p, axis=0); _n = unit(np.stack([_n[:, 1], -_n[:, 0]], 1)); SX, SY, NXs, NYs = (lambda s, c=c: np.interp(s, _s, c) for c in (_p[:, 0], _p[:, 1], _n[:, 0], _n[:, 1]))
at_y = lambda y: np.interp(y, _p[:, 1], _s); at_x = lambda x: float(np.interp(-x, -_p[len(_p) // 2:, 0], _s[len(_p) // 2:])); top_y = lambda x: np.interp(-np.abs(x), -_p[len(_p) // 2:, 0], _p[len(_p) // 2:, 1])
fall = lambda z, y: .040 * smooth(.95, 2.36, z) ** 1.3 * smooth(.90, 1.17, y) # the nose drops a little
NOSE, TAIL = 2.318, -2.664; round_ = lambda t: 1 - np.sqrt(1 - np.clip(t, 0, 1) ** 2 * .999)
DENTS = {1: [(-2.38, .83, .20, .13, .024), (-.98, .93, .26, .12, .012), (1.02, .60, .12, .10, .010), (.30, .90, .20, .20, .008), (-2.05, 1.12, .12, .05, .010)], -1: [(-2.12, .80, .26, .15, .034), (-1.02, .62, .20, .11, .016), (1.98, .70, .20, .15, .026), (.15, .585, .42, .05, .013), (-.10, .95, .16, .14, .009), (-2.45, 1.10, .15, .07, .014)]}
def dent(z, y, L):
    o = np.zeros_like(z)
    for a, b, ra, rb, d in L: u, v = (z - a) / ra, (y - b) / rb; h = np.arctan2(v, u); q = np.sqrt(u * u + v * v + .3 * u * v) * (1 + .17 * np.sin(2 * h + a * 9) + .11 * np.sin(3 * h + b * 17) + .05 * np.sin(5 * h + a * 31)); w = np.clip(1 - q * q, 0, 1); o -= d * (w ** 1.6 * .7 + .3 * np.clip(1 - q * 1.5, 0, 1)); o += .07 * d * np.exp(-((q - 1.10) / .20) ** 2)
    return o
def side(sg, sink=0.):
    def S(q):
        z, s = q[:, 0], q[:, 1]; x, y, nx, ny = SX(s), SY(s), NXs(s), NYs(s); o = -.0045 * np.exp(-((y - 1.046) / .0055) ** 2) + dent(z, y, DENTS[sg]) - sink
        for zw in (ZF, ZR): r = np.hypot(z - zw, y - YW); o += (.0135 * smooth(.532, .502, r) - .0065 * smooth(.476, .452, r)) * smooth(1.10, .98, y)
        o -= .078 * round_((z - NOSE + .088) / .088) + .030 * round_((TAIL + .050 - z) / .050) + .035 * round_((-.50 - z) / .048) * (z > -.58)
        x = x - (.046 * smooth(1.55, 2.36, z) ** 1.4 + .014 * smooth(-1.9, -2.66, z)) * smooth(.69, .90, x); return np.stack([sg * (x + nx * o), y + ny * o - fall(z, y), z], 1)
    return S
arc = lambda zw, a0, a1, n=46: [(zw + RA * math.cos(a), YW + RA * math.sin(a)) for a in lin(a0, a1, n)]; ang = lambda y: math.asin((y - YW) / RA)
zs = lambda P: A([(z, y if y < 0 else at_y(y)) for z, y in P]); ST = lambda x: at_x(x) # (points as z, y) -> (z, s)
creases = lambda z0, z1: [np.stack([lin(z0, z1, int(abs(z1 - z0) / .035)), np.full(int(abs(z1 - z0) / .035), at_y(y) + d)], 1) for y, D in ((.709, (-.0075, -.0025, .0025, .0075)), (1.046, (-.011, -.005, 0, .005, .011))) for d in D]
rings = lambda zw: [A([(z, at_y(y)) for z, y in ((zw + r * math.cos(a), YW + r * math.sin(a)) for a in lin(.02, math.pi - .02, 58)) if y < 1.09]) for r in (.464, .476, .500, .510, .521, .532)]
far = lambda P, Y0: P[(np.abs(Y0 - .709) > .022) & (np.abs(Y0 - 1.046) > .022)]
dentnet = lambda sg, z0, z1: [far(np.stack([a + ra * r * np.cos(t), at_y(b + rb * r * np.sin(t))], 1), b + rb * r * np.sin(t)) for a, b, ra, rb, d in DENTS[sg] if z0 < a < z1 for r in (.15, .45, .75, .95, 1.1) for t in [lin(0, 6.283, int(6 + 26 * r))[:-1]]]
out_ = lambda sg: (lambda P: np.stack([np.full(len(P), sg * 1.), np.where(P[:, 1] > 1.12, 2., 0), np.zeros(len(P))], 1))
IN = ST(.672); BELT = ST(.884)
for sg in (1, -1):
    d = 1 if sg > 0 else 2
    # front wing: round its arch, over the shoulder to the bonnet
    fa = arc(ZF, math.pi - ang(.447), ang(.575)); top = [(NOSE, IN), (.866, IN)]
    panel('body', PA, side(sg), np.concatenate([zs([(.866, .447)] + fa + [(NOSE - .05, .585), (NOSE, .605)]), A(top)]), out=out_(sg), lines=creases(.88, 2.30) + rings(ZF) + dentnet(sg, .87, 2.3) + [np.stack([np.full(24, z), lin(at_y(.56), IN, 24)], 1) for z in (2.235, 2.255, 2.272, 2.286, 2.297, 2.306, 2.3125)], lip=.018)
    # the door's skin up to the belt; the window's frame stands on it
    k0 = mark(); panel('body', PA, side(sg), np.concatenate([zs([(.858, .474), (-.345, .474)]), A([(-.345, BELT), (.858, BELT)])]), out=out_(sg), lines=creases(-.33, .84) + dentnet(sg, -.34, .85), lip=.016, door=d)
    # corner of the cab behind it, sill below
    panel('body', PA, side(sg), np.concatenate([zs([(-.351, .447), (-.548, .447)]), A([(-.548, BELT), (-.351, BELT)])]), out=out_(sg), lines=creases(-.36, -.54) + [np.stack([np.full(24, z), lin(at_y(.45), BELT, 24)], 1) for z in (-.505, -.515, -.525, -.534, -.542, -.546)], lip=.016)
    sweep('body', [(sg * .888, .436, .862), (sg * .888, .436, -.548)], rounded(rect(.050, .040), .010, 3), pa(.25), Y, dense=30)
    # side of the bed
    ra = arc(ZR, math.pi - ang(.50), ang(.50)); pockets = [A([(z - .030, ST(.866)), (z + .030, ST(.866)), (z + .030, ST(.826)), (z - .030, ST(.826))]) for z in (-.80, -1.62, -2.46)]
    panel('body', PA, side(sg), np.concatenate([zs([(TAIL, .512)] + ra + [(-.606, .474)]), A([(-.606, ST(.800)), (TAIL, ST(.800))])]), pockets, out=out_(sg), lines=creases(-.62, -2.65) + rings(ZR) + dentnet(sg, -2.65, -.6) + [np.stack([np.full(24, z), lin(at_y(.52), ST(.80), 24)], 1) for z in (-2.618, -2.63, -2.64, -2.648, -2.655, -2.660)], lip=.022, holelip=.03)
    for z in (-.80, -1.62, -2.46): box('body', (sg * .846, 1.150, z), (.05, .004, .07), BLK, 0)
ytail = lambda x: top_y(x)
# ================================================================ bonnet, scuttle, the mask round the grille
HD = [(-.22, 1.78, .26, .20, .012), (.30, 2.06, .16, .13, .009)]
def hood(q):
    x, z = q[:, 0], q[:, 1]; a = np.abs(x); y = top_y(.672) + .013 * (1 - (a / .664) ** 2) + .021 * smooth(.415, .355, a) * smooth(2.36, 2.02, z) * smooth(.996, 1.12, z) + dent(z, x, [(b, c, r2, r1, d) for c, b, r1, r2, d in HD]) - .0035 * np.exp(-(x / .010) ** 2) * smooth(2.3, 2.1, z)
    y = y - fall(z, np.full_like(x, 1.2)) - .078 * round_((z - NOSE + .088) / .088); return np.stack([x, y, z], 1)
rowz = lambda a, b, xs: [np.stack([np.full(40, x), lin(a, b, 40)], 1) for x in xs]
panel('body', PA, hood, A([(-.664, .996), (.664, .996), (.664, NOSE), (-.664, NOSE)]), out=Y, lines=rowz(1.01, 2.30, [s * v for s in (1, -1) for v in (.355, .370, .385, .400, .415)] + [-.02, -.01, 0, .01, .02]) + [np.stack([lin(-.655, .655, 44), np.full(44, z)], 1) for z in (2.235, 2.255, 2.272, 2.286, 2.297, 2.306, 2.3125)] + [np.stack([c + r1 * r * np.cos(t), b + r2 * r * np.sin(t)], 1) for c, b, r1, r2, d in HD for r in (.2, .6, .95, 1.1) for t in [lin(0, 6.283, 20)[:-1]]], lip=.022)
WB = lambda x: .902 - .125 * (np.abs(x) / .74) ** 2.2 # foot of the windscreen, seen from above
def scuttle(q): x, z = q[:, 0], q[:, 1]; return np.stack([x, top_y(np.clip(np.abs(x), .66, .9)) + .013 * np.clip(1 - (np.abs(x) / .664) ** 2, 0, 1) + .010 * smooth(.99, .91, z) * smooth(.80, .70, np.abs(x)) - .002, z], 1)
xb = lin(-.872, .872, 60); slots = [rounded(A([(x - .032, .936), (x + .032, .936), (x + .032, .944), (x - .032, .944)]), .0035, 3) for x in [s * v for s in (1, -1) for v in (.12, .21, .30, .39, .48)]]
panel('body', PA, scuttle, np.concatenate([A([(.872, .861), (.668, .861), (.668, .988), (-.668, .988), (-.668, .861), (-.872, .861)]), np.stack([xb, WB(xb) - .012], 1)]), slots, out=Y, grid=.04, lip=.02, holelip=.008); box('body', (0, 1.190, .940), (1.2, .004, .05), BLK, 0)
# the mask: a flat face between the wings, one long opening with round ends in it
def mask(q): x, y = q[:, 0], q[:, 1]; return np.stack([x, y, NOSE + .004 + .016 * (1 - (x / .93) ** 2) + .010 * smooth(1.06, 1.10, y)], 1)
e = lin(at_y(.665), IN, 40); el = side(1)(np.stack([np.full(40, NOSE), e], 1))[:, :2]; hx = lin(.655, -.655, 40); eh = hood(np.stack([hx, np.full(40, NOSE)], 1))[:, :2]; er = el[::-1] * A([-1, 1]); rim = inset(even(np.concatenate([el[el[:, 0] > .70], eh, er[er[:, 0] < -.70]]), .02), .005)
GY, GH, GX = .886, .133, .846; stadium = A([(GX - GH + GH * math.cos(a), GY + GH * math.sin(a)) for a in lin(-math.pi / 2, math.pi / 2, 26)] + [(-GX + GH - GH * math.cos(a), GY - GH * math.sin(a)) for a in lin(-math.pi / 2, math.pi / 2, 26)])
lampholes = [A([(s * .655 + .037 * math.cos(a), .7055 + .037 * math.sin(a)) for a in lin(0, 2 * math.pi, 25)[:-1]]) for s in (1, -1)]
panel('body', CR, mask, rim, [stadium, *lampholes], out=Z, lip=.014, holelip=.070, roll=.006)
# a second, thinner lip round the opening in dull bright metal
q = stadium; sweep('body', mask(q) + Z * .0015, rounded(rect(.009, .008), .003, 2), chrome(.5), Z, closed=True)
# floor of the opening: dark, five pressed bars that sag on one side, upright ribs, the housings of the lamps
sheet('body', ('grille', (0, 0, 0, 1)), lambda u, v: np.stack([V3(-.58 + 1.16 * u, np.full(len(u), .755 + .262 * w), np.full(len(u), 2.246)) for w in v], 1), 8, 4, Z); sheet('body', UND, lambda u, v: np.stack([V3(-.86 + 1.72 * u, np.full(len(u), .60 + .52 * w), np.full(len(u), 2.19)) for w in v], 1), 8, 4, Z)
k0 = mark()
for i, y in enumerate((.786, .836, .886, .936, .986)): P = np.stack([lin(-.592, .592, 40), np.full(40, y), 2.300 + .012 * (1 - (lin(-1, 1, 40)) ** 2)], 1); sweep('body', P, A([(-.013, -.026), (.013, -.026), (.0125, -.003), (.0085, .002), (-.0085, .002), (-.0125, -.003)]) [:, ::1], cr2(.12), Z, bev=0, ang=30)
for x in (-.40, -.20, 0, .20, .40): sweep('body', [(x, .757, 2.284), (x, 1.015, 2.284)], rounded(rect(.010, .030), .003, 2), cr2(.18), Z)
warp('body', k0, lambda P: P - np.outer(.020 * np.exp(-((P[:, 0] + .34) / .10) ** 2) * smooth(.80, .95, P[:, 1]), A([0, .35, 1.])))
def house(s): # the pan each headlamp sits in
    c = A([s * .714, GY]); o = A([(c[0] + s * (.1305 * math.cos(a)), c[1] + .1305 * math.sin(a)) for a in lin(-math.pi / 2, math.pi / 2, 24)] + [(s * .588, GY + .1305), (s * .588, GY - .1305)]); S = lambda q: np.stack([q[:, 0], q[:, 1], np.full(len(q), 2.276)], 1); panel('body', CR, S, o, [A([(c[0] + .1005 * math.cos(a), c[1] + .1005 * math.sin(a)) for a in lin(0, 2 * math.pi, 41)[:-1]])], out=Z, lip=.02, holelip=.01)
    at = (c[0], c[1], 2.276); lathe('body', [(.120, -.004), (.1195, .010), (.116, .0165), (.108, .0185), (.099, .015), (.0925, .005), (.0905, -.004)], chrome(.55 if s > 0 else .8), at, Z, 56) # chromed ring
    lathe('body', [(0, .0265), (.030, .0255), (.058, .0205), (.076, .0125), (.087, .002), (.0895, -.010)], ('clear', (0, 0, 0, 1)), at, Z, 48); lathe('body', [(.0885, -.004), (.078, -.026), (.058, -.044), (.034, -.054), (.0, -.057)], ('reflector', (0, 0, 0, 1)), at, Z, 40); lathe('body', [(.030, -.045), (.028, -.030), (.018, -.022), (0, -.020)], ('low', (0, 0, 0, 1)), at, Z, 24)
    for a in (40, 160, 280): q = math.radians(a); lathe('body', [(.0048, .016), (.0044, .0198), (0, .0205)], chrome(.7), (at[0] + .1085 * math.cos(q), at[1] + .1085 * math.sin(q), at[2]), Z, 8)
    # turning lamp under it, round and amber: the one on the right has lost a wedge of its glass
    a2 = (s * .655, .7055, 2.330); lathe('body', [(.0365, -.012), (.0365, .002), (.0345, .0045), (.0325, .003), (.0325, -.012)], chrome(.6), a2, Z, 32); lathe('body', [(.033, -.022), (.0, -.024)], ('satin', (0, 0, 0, .8)), a2, Z, 24); lathe('body', [(.0085, -.02), (.0085, -.006), (.005, .0005), (0, .002)], gen(.55, .52, .45, .15), a2, Z, 12)
    lathe('body', [(0, .0125), (.012, .0118), (.023, .0088), (.031, .003), (.0325, -.004)], ('left' if s > 0 else 'right', (0, 0, 0, 1)), a2, Z, 30, a0=0 if s > 0 else .75, a1=2 * math.pi if s > 0 else 5.35)
for s in (1, -1): house(s)
# apron between mask and bumper
sheet('body', pa(.35), lambda u, v: np.stack([V3(-.83 + 1.66 * u, np.full(len(u), .652 - .15 * w), 2.312 + .012 * (1 - (2 * u - 1) ** 2) - .075 * w ** 1.6) for w in v], 1), 24, 8, Z)
# ================================================================ cab above the belt
gx = lambda y: .882 - .262 * (y - 1.188) - .055 * (y - 1.188) ** 2
def flank(sg, o=0.): return lambda q: np.stack([sg * (gx(q[:, 1]) + o), q[:, 1], q[:, 0]], 1)
WIN = rounded(A([(.735, 1.216), (-.300, 1.216), (-.300, 1.640), (.365, 1.640)]), [.022, .035, .055, .040], 6); FR = rounded(A([(.805, 1.190), (-.338, 1.190), (-.338, 1.678), (.3825, 1.678)]), [.004, .004, .075, .050], 6)
def screen(u, v, o=0.): # u -1..1 across, v 0..1 from the foot up; o = metres off the glass
    u, v = np.asarray(u, float), np.asarray(v, float); hw = .742 - .098 * v; x = u * hw; y = 1.214 + .474 * v - .014 * u * u * (1 - v) - .013 * u * u * v; z = .905 - .432 * v - .118 * np.abs(u) ** 2.2 * (1 - .28 * v) + .016 * v * (1 - v) * 4 * .5; return np.stack([x, y + .72 * o, z + .69 * o], -1)
GL = ('glass', (0, 0, 0, 1)); g_uv = rounded(A([(-.985, .02), (.985, .02), (.975, .975), (-.975, .975)]) * A([.70, .64]), .055, 7) # (measured in metres along the glass, about)
wsS = lambda q: screen(q[:, 0] / .70, q[:, 1] / .64); panel('body', GL, wsS, g_uv, out=Z, grid=.05, roll=.001, lip=0, edge=.03)
rimw = inset(even(g_uv, .03, True), -.004); sweep('body', screen(rimw[:, 0] / .70, rimw[:, 1] / .64), rounded(rect(.030, .017), .006, 3), RUB, A([0, .72, .69]), closed=True); sweep('body', screen(inset(rimw, -.0035)[:, 0] / .70, inset(rimw, -.0035)[:, 1] / .64, .0075), rounded(rect(.0075, .005), .002, 2), chrome(.45), A([0, .72, .69]), closed=True)
ws_edge = lambda v: screen(np.full(len(v), 1.0), v)
for sg in (1, -1):
    d = 1 if sg > 0 else 2; O = A([sg, 0, 0.])
    panel('body', PA, flank(sg), FR, [WIN], out=O, grid=.03, roll=.005, lip=.020, holelip=.012, door=d)
    # rubber in the frame, the upright bar of the little window that turns, its own frame, the glass
    L = lambda P, o=0.: flank(sg, o)(A(P, float)); sweep('body', L(even(inset(WIN[::-1] if area(WIN) < 0 else WIN, .003), .03, True), -.012), rounded(rect(.010, .012), .003, 2), RUB, O, closed=True, door=d)
    VT = A([(.478, 1.216), (.478, 1.512)]); sweep('body', L(even(VT, .06), -.010), rounded(rect(.017, .018), .005, 2), chrome(.4), O, door=d); tri = rounded(A([(.708, 1.228), (.490, 1.228), (.490, 1.482)]), .016, 4); sweep('body', L(even(tri, .03, True), -.008), rounded(rect(.008, .010), .0025, 2), chrome(.4), O, closed=True, door=d)
    panel('body', GL, flank(sg, -.013), A([(.728, 1.212), (-.296, 1.212), (-.296, 1.638), (.362, 1.638)]), out=O, grid=.12, roll=.001, lip=0, edge=.1, door=d)
    sweep('body', L([(.700, 1.2065), (-.330, 1.2065)], .001), rounded(rect(.012, .008), .003, 2), chrome(.55), O, dense=16, door=d) # strip at the belt
    # front pillar: from the rubber of the windscreen back to the door
    def pil(u, v, sg=sg): # u from the foot up, v from the glass to the door
        y = 1.193 + .506 * u; a = screen(np.full(len(u), 1.018), (y - 1.200) / .474, .004); zb = .8125 - (y - 1.188) * (.427 / .4925) + .000; b = np.stack([gx(y) + .000, y, zb], 1); a[:, 1] = y; P = [a * (1 - w) + b * w + A([.55, .1, .5]) * (.016 * math.sin(math.pi * w) ** .8) for w in v]; return np.stack(P, 1) * A([sg, 1, 1])
    sheet('body', PA, pil, 26, 9, A([sg * .6, .1, .6])); sheet('body', PA, lambda u, v, sg=sg: np.stack([pil(u, A([1.]), sg)[:, 0] + A([-sg * .030 * w, 0, -.002 * w]) for w in v], 1), 26, 3, A([0, 0, -1.])) # and the edge the door shuts against
# back of the cab: round its corners, with the window in it. t = metres along the line seen from above, from the left door to the right one
bk = [(.881, -.350), (.881, -.430)] + [(.781 + .100 * math.cos(a), -.446 - .100 * math.sin(a)) for a in lin(0, math.pi / 2, 14)] + [(.60, -.5525), (.30, -.5575), (0, -.559)]; bk = A(bk + [(-x, z) for x, z in bk[:-1]][::-1]); bt = cum(bk); BT = bt[-1]; bm_ = BT / 2
def rear(q, o=0.): t, y = q[:, 0], q[:, 1]; x, z = np.interp(t, bt, bk[:, 0]), np.interp(t, bt, bk[:, 1]); k = (y - 1.188); back = smooth(-.40, -.54, z); return np.stack([x * gx(y) / .882, y, z + .105 * k * back + .02 * k * k * back + o], 1)
rout = lambda P: np.stack([np.sign(P[:, 0]) * smooth(.70, .86, np.abs(P[:, 0]) + .3 * (P[:, 1] - 1.188)), np.zeros(len(P)), -1.3 * smooth(-.36, -.50, P[:, 2])], 1)
RW = rounded(A([(bm_ - .580, 1.262), (bm_ + .580, 1.262), (bm_ + .545, 1.612), (bm_ - .545, 1.612)]), .075, 8); cols = [np.stack([np.full(18, t), lin(1.195, 1.68, 18)], 1) for t in [bt[i] for i in range(1, 16, 2)] + [BT - bt[i] for i in range(1, 16, 2)]]
panel('body', PA, rear, A([(0, 1.188), (BT, 1.188), (BT, 1.698), (0, 1.698)]), [RW], out=rout, lip=.018, holelip=.010, lines=cols); rw = even(inset(RW, -.003), .03, True); sweep('body', rear(rw), rounded(rect(.028, .016), .006, 3), RUB, -Z, closed=True); panel('body', GL, lambda q: rear(q, .004), RW, out=-Z, grid=.1, roll=.001, lip=0, edge=.03)
sheet('body', PA, lambda u, v: np.stack([V3(-.79 + 1.58 * u, np.full(len(u), .47 + .72 * w), np.full(len(u), -.553)) for w in v], 1), 16, 8, -Z)
# roof
RFZ = lambda x: .482 - .080 * (np.abs(x) / .74) ** 2.2; HWR, RRZ = .742, -.520
def roof(q): x, z = q[:, 0], q[:, 1]; dx, f, b = HWR - np.abs(x), RFZ(x) - z, z - RRZ; r = .125; dz = np.minimum(f, b); d = np.clip(r - np.hypot(np.maximum(r - dx, 0), np.maximum(r - dz, 0)), 0, r) / r; return np.stack([x, 1.6935 + .074 * np.sqrt(np.clip(1 - (1 - d) ** 2, 0, 1)) ** .92 + .030 * (1 - (x / HWR) ** 2) * (1 - ((z + .02) / .55) ** 2) * d + .006 * np.exp(-((np.abs(x) - .30) / .022) ** 2) * smooth(.30, .22, z) * smooth(-.36, -.28, z), z], 1)
xr = lin(-.742, .742, 50); outl = rounded(np.concatenate([np.stack([xr, RFZ(xr)], 1), A([(.742, RRZ), (-.742, RRZ)])]), [.045] + [0] * 48 + [.045, .125, .125], 9); outl = outl if area(outl) > 0 else outl[::-1]
panel('body', PA, roof, outl, out=Y, grid=.032, roll=.002, lip=.010, lines=[even(inset(even(outl, .03, True), d), .035, True) for d in (.006, .014, .026, .042, .062, .085)] + rowz(-.28, .24, [s * v for s in (1, -1) for v in (.27, .285, .30, .315, .33)]))
rg = inset(even(outl, .04, True), .015); sweep('body', np.stack([rg[:, 0], np.full(len(rg), 1.690), rg[:, 1]], 1), rounded(rect(.014, .024), .003, 2), pa(.2), Y, closed=True); rail = lambda sg: A([(sg * (gx(y) + .012), y, z) for y, z in ((1.205, .822), (1.32, .722), (1.45, .609), (1.58, .496), (1.655, .431), (1.690, .385), (1.698, .32), (1.698, .10), (1.698, -.15), (1.698, -.30), (1.696, -.44))]) # the gutter over the doors, down the front pillars
for sg in (1, -1): sweep('body', cr(rail(sg), lin(0, 1, 70)), A([(-.011, -.003), (.011, -.003), (.012, .009), (.0095, .009), (.008, .001), (-.011, .001)]) * A([-sg, 1]), pa(.32), Y, ang=30, size=np.r_[np.ones(62), lin(1, .25, 8)])
# ================================================================ the bed: ribbed floor, inner walls, housings over the wheels, front wall
def floor(u, v): x = -.795 + 1.59 * u; f = np.abs(((x / .159) % 1) - .5) * 2; y = .700 + .0135 * smooth(.42, .62, f); return np.stack([V3(x, y + .0, np.full(len(u), -.63 - 2.0 * w)) for w in v], 1)
ub = np.unique(np.concatenate([(lin(0, 1, 11)[:, None] + A([-.031, -.021, .021, .031])[None]).ravel(), [0, 1]]).clip(0, 1)); sheet('body', pa(.80, .5), floor, ub, 26, Y); sheet('body', UND, lambda u, v: floor(u, v) - A([0, .02, 0]), 4, 4, -Y)
for sg in (1, -1):
    sheet('body', pa(.42, .25), lambda u, v: np.stack([V3(np.full(len(u), sg * (.796 - .006 * (w > 0) * (w < 1))), np.full(len(u), .702 + .486 * w), -.632 - 2.004 * u) for w in v], 1), 30, 10, (-sg, 0, 0)); sweep('body', [(sg * .790, .80, -.64), (sg * .790, .80, -2.62)], rounded(rect(.030, .012), .005, 2), pa(.5, .2), A([-sg, 0, 0]), dense=30)
    hh = lambda t: .238 * np.maximum(1 - np.abs(t) ** 3.4, 0) ** (1 / 2.6); T = np.sin(lin(-math.pi / 2, math.pi / 2, 34)); W = A([(.80, 0), (.61, 0), (.590, -.004), (.575, -.016), (.569, -.034), (.568, -.052)]) # (x, height below the crown) of the housing
    def hs(u, v): return np.stack([np.stack([np.full(len(u), sg * W[j][0]), np.maximum(.701 + hh(T) + W[j][1], .701), ZR + .47 * T], 1) for j in range(6)], 1)
    sheet('body', pa(.62, .3), hs, 34, 6, lambda P: np.stack([np.full(P.shape[:2], -sg * .3), np.ones(P.shape[:2]), np.zeros(P.shape[:2])], -1)); sheet('body', pa(.66, .3), lambda u, v: np.stack([V3(np.full(len(u), sg * .568), .701 + np.maximum(hh(T) - .052, 0) * w, ZR + .47 * T) for w in v], 1), 34, 4, (-sg, 0, 0))
bh = lambda q, o=0.: np.stack([q[:, 0], q[:, 1], -.612 - o - .010 * smooth(.030, .022, np.minimum(np.abs(((q[:, 0] + .795) % .53) - .265 - .0) * -1 + .20, np.minimum(q[:, 1] - .77, 1.10 - q[:, 1])).clip(0)) * 0], 1)
panel('body', pa(.3, .1), lambda q: bh(q), A([(-.80, .66), (.80, .66), (.80, 1.176), (-.80, 1.176)]), out=Z, grid=.08, lip=.030); panel('body', pa(.45, .25), lambda q: bh(q, .030), A([(-.80, .70), (.80, .70), (.80, 1.176), (-.80, 1.176)]), out=-Z, grid=.08, lip=0); sweep('body', [(-.80, 1.180, -.627), (.80, 1.180, -.627)], rounded(rect(.036, .016), .006, 3), pa(.35, .3), Y, dense=20)
for x in (-.53, 0, .53): sweep('body', [(x, .72, -.648), (x, 1.15, -.648)], rounded(rect(.05, .014), .005, 2), pa(.45, .25), -Z)
# posts at its end with two round lamps on each, and the sill under the tailgate
for sg in (1, -1):
    e = side(sg)(np.stack([np.full(40, TAIL), lin(at_y(.53), ST(.812), 40)], 1))[:, :2]; po = np.concatenate([A([(sg * .762, .53)]), e, A([(sg * .762, 1.182)])]); po = po if area(po) > 0 else po[::-1]; pf = lambda q: np.stack([q[:, 0], q[:, 1], np.full(len(q), TAIL - .004)], 1); holes = [A([(sg * .856 + r * math.cos(a), y + r * math.sin(a)) for a in lin(0, 2 * math.pi, 33)[:-1]]) for y, r in ((.985, .056), (.858, .040))]
    panel('body', PA, pf, inset(even(po, .02, True), .002), holes, out=-Z, grid=.05, lip=.012, holelip=.012); sheet('body', pa(.3, .1), lambda u, v: np.stack([V3(np.full(len(u), sg * .760), .53 + .66 * u, -2.668 + .09 * w) for w in v], 1), 12, 3, (-sg, 0, 0))
    for y, r, mat in ((.985, .054, 'tail'), (.858, .038, 'reverse')):
        c = (sg * .856, y, TAIL - .004); lathe('body', [(r + .009, 0), (r + .008, .007), (r + .003, .011), (r - .002, .008), (r - .003, 0)], chrome(.7), c, -Z, 44)
        if mat == 'tail': lathe('body', [(0, .020), (r * .30, .0195), (r * .32, .0180), (r * .62, .0165, ('brake', (0, 0, 0, 1))), (r * .64, .0148), (r * .9, .0105), (r - .002, .004)], ('tail', (0, 0, 0, 1)), c, -Z, 40, sharp=12); lathe('body', [(0, .0225), (r * .22, .0222), (r * .26, .0195)], ('left' if sg > 0 else 'right', (0, 0, 0, 1)), c, -Z, 24)
        else: lathe('body', [(0, .013), (r * .6, .011), (r - .002, .004)], ('reverse', (0, 0, 0, 1)), c, -Z, 32)
        for a in (90, 270): q = math.radians(a); lathe('body', [(.004, .0085), (.0035, .012), (0, .0125)], chrome(.8), (c[0] + (r + .004) * math.cos(q), c[1] + (r + .004) * math.sin(q), c[2]), -Z, 8)
panel('body', pa(.35), lambda q: np.stack([q[:, 0], q[:, 1], np.full(len(q), -2.646)], 1), A([(-.76, .535), (.76, .535), (.76, .652), (-.76, .652)]), out=-Z, grid=.08, lip=.05)
# tailgate: pressed field, separate letters of which three are lost, handle, chains
k0 = mark(); TG = (.752, .668, 1.170)
def gate(q): x, y = q[:, 0], q[:, 1]; d = np.minimum(np.minimum(.655 - np.abs(x), y - .752), 1.092 - y); return np.stack([x, y, -2.650 + .013 * smooth(-.004, .010, d) + dent(x, y, [(-.18, .90, .30, .15, .022), (.52, 1.06, .16, .09, .013)]) * -1], 1)
fld = [even(rounded(A([(-.655 + d, .752 + d), (.655 - d, .752 + d), (.655 - d, 1.092 - d), (-.655 + d, 1.092 - d)]), .02, 4), .035, True) for d in (-.006, -.002, .003, .008, .013)]
panel('body', PA, gate, rounded(A([(-TG[0], TG[1]), (TG[0], TG[1]), (TG[0], TG[2]), (-TG[0], TG[2])]), .012, 4), out=-Z, lip=.034, lines=fld + [np.stack([a + r1 * r * np.cos(t), b + r2 * r * np.sin(t)], 1) for a, b, r1, r2 in ((-.18, .90, .30, .15), (.52, 1.06, .16, .09)) for r in (.2, .5, .8, 1, 1.12) for t in [lin(0, 6.283, 22)[:-1]]])
panel('body', pa(.5, .3), lambda q: np.stack([q[:, 0], q[:, 1], np.full(len(q), -2.616)], 1), A([(-.745, .672), (.745, .672), (.745, 1.166), (-.745, 1.166)]), out=Z, grid=.1, lip=0)
WORD = 'DRAYTON'
for i, ch in enumerate(WORD): # (Y is gone altogether, the first D hangs by one pin; where they sat the paint kept its colour: patina.py knows the same places)
    x = .432 - i * .144; y = .905
    if ch == 'Y': # its shadow, and the two holes it was pinned through
        z = float(gate(A([[x, y]]))[0, 2]); words('body', ch, .125, .0008, frame((x, y, z), -Z, Y), ('paint', (0, 0, 1, 1)), 0)
        for dy in (-.040, .034): lathe('body', [(.0062, .0006), (.0050, .0010), (0, .0010)], gen(.10, .05, .03, .95), (x, y + dy, z), -Z, 10)
        continue
    z = float(gate(A([[x, y]]))[0, 2]); a = -13 if i == 0 else 0; f = frame((x, y - (.012 if i == 0 else 0), z), (0, 0, -1), turn(Z, a) @ Y); words('body', ch, .125, .009, f, ('texpaint', (*IVORY, .42)), .0016)
box('body', (0, 1.120, -2.6585), (.15, .030, .012), chrome(.7), .004); box('body', (0, 1.120, -2.666), (.11, .014, .008), chrome(.6), .003)
warp('body', k0, lambda P: P @ turn(Z, .55).T + A([0, .005, 0]) - (turn(Z, .55) @ A([0, .9, 0]) - A([0, .9, 0]))) # it hangs a little
for sg in (1, -1): # chains that hold it
    a, b = A([sg * .768, 1.120, -2.655]), A([sg * .735, .905, -2.662]); n = 13
    for i in range(n): t = (i + .5) / n; c = a + (b - a) * t + A([sg * -.0, -.03 * math.sin(math.pi * t), -.012 * math.sin(math.pi * t)]); q = lin(0, 2 * math.pi, 11)[:-1]; fr = frame(c, (X if i % 2 else Z), unit(b - a)); tube('body', fr(A([(.0062 * math.cos(v), .0125 * math.sin(v)) for v in q])), .0021, steel((.42, .40, .37), .75), 5, closed=True)
    box('body', a + A([0, .004, .0]), (.022, .030, .014), steel((.35, .33, .30), .7), .003)
# ================================================================ bumpers. (kept as pieces that come off: `loose`)
def loose(k0, n):
    L = PARTS['body']
    for i in range(k0, len(L)): L[i] = (*L[i][:5], L[i][5] + 16 * n)
k0 = mark(); xs = lin(-1, 1, 81); t = np.abs(xs); wrap = np.clip((t - .84) / .16, 0, 1); px = np.sign(xs) * np.where(t < .84, t / .84 * .875, .875 + .098 * np.sin(wrap * math.pi / 2)); pz = 2.442 - .030 * (np.minimum(t, .84) / .84) ** 2 - .235 * (1 - np.cos(wrap * math.pi / 2)); path = np.stack([px, np.full(81, .572), pz], 1); T = unit(np.gradient(path, axis=0)); nout = unit(np.cross(T, Y)); nout = np.where((nout[:, 2:3] < -.5), -nout, nout); nout = nout * np.where((nout * (path - A([0, .572, 1.6]))).sum(1, keepdims=True) < 0, -1, 1)
prof = A([(-.088, -.030), (-.090, -.010), (-.082, .004), (-.064, .014), (-.034, .021), (0, .023), (.034, .021), (.064, .014), (.082, .004), (.090, -.010), (.088, -.030), (.084, -.030), (.085, -.010), (.060, .009), (0, .018), (-.060, .009), (-.085, -.010), (-.084, -.030)])
sweep('body', path, prof, chrome(.62), nout, ang=60, caps=True)
for x in (-.48, .48, -.80, .80): p = A([np.interp(x, px, px), .572 + .030 * (abs(x) < .6), np.interp(x, px, pz) + .022]); lathe('body', [(.0125, -.003), (.0120, .001), (.008, .005), (0, .0062)], chrome(.85), p, Z, 16)
warp('body', k0, lambda P: P + np.stack([np.zeros(len(P)), -.022 * smooth(-.30, -.97, P[:, 0]) + .006 * np.exp(-((P[:, 0] + .52) / .07) ** 2), -.040 * smooth(-.42, -.62, P[:, 0]) + .012 * smooth(-.70, -.95, P[:, 0])], 1)) # somebody drove into a post with it
for x in (-.43, .43): box('body', (x, .555, 2.33), (.06, .09, .16), FRAME, .006)
loose(k0, 1); k0 = mark(); WH = lambda w=.72: ('texpaint', (.72, .71, .66, w))
for s in (1, -1): box('body', (s * .605, .540, -2.735), (.68, .125, .150), WH(.42 if s > 0 else .52), .008); box('body', (s * .605, .606, -2.735), (.64, .006, .118), gen(.10, .10, .095, .8), .002)
box('body', (0, .462, -2.712), (.53, .146, .110), WH(.46), .008); add('body', A([[(.1525, .384, -2.7685), (-.1525, .384, -2.7685), (-.1525, .536, -2.7685)], [(.1525, .384, -2.7685), (-.1525, .536, -2.7685), (.1525, .536, -2.7685)]]), np.broadcast_to(-Z, (2, 3, 3)), ('plate', (0, 0, 0, 1)), 0, A([[(0, 0), (1, 0), (1, 1)], [(0, 0), (1, 1), (0, 1)]])); box('body', (0, .536, -2.712), (.50, .005, .085), gen(.10, .10, .095, .8), .002)
for s in (1, -1):
    for i in range(9): # rows of raised ribs one steps on
        for j in range(3): box('body', (s * (.33 + i * .068), .6105, -2.69 - j * .036), (.030, .004, .008), gen(.20, .19, .175, .6), .0015, turn(Y, 40 if (i + j) % 2 else -40), seg=1)
lathe('body', [(.030, .533), (.030, .545), (.014, .549), (.013, .562), (.020, .568), (.0247, .578), (.0247, .590), (.018, .604), (.009, .610), (0, .611)], chrome(.75), (0, 0, -2.712), Y, 24)
warp('body', k0, lambda P: P + np.stack([np.zeros(len(P)), -.030 * smooth(-.25, -.95, P[:, 0]), .045 * smooth(-.35, -.95, P[:, 0])], 1)); loose(k0, 2)
# ================================================================ bright bits: strip along the crease (the left door's is lost), handles, mirrors, letters, cap, aerial, side lamps, wipers' feet
def strip(sg, z0, z1, door=0): n = int(abs(z1 - z0) / .05) + 2; q = np.stack([lin(z0, z1, n), np.full(n, at_y(.7185))], 1); P = side(sg)(q); sweep('body', P + A([sg * .0015, 0, 0]), rounded(rect(.013, .009), .003, 2), chrome(.55), A([sg, 0, 0]), door=door)
for z0, z1, dr in ((-.33, .845, 1), (-2.02, -2.30, 2)): # where a strip is gone its line kept the old colour; the clips' holes rust
    sg_ = 1 if dr == 1 else -1; n_ = int(abs(z1 - z0) / .05) + 2; P_ = side(sg_)(np.stack([lin(z0, z1, n_), np.full(n_, at_y(.7185))], 1)); sweep('body', P_, rounded(rect(.013, .0012), .0003, 1), ('paint', (0, 0, 1, 1)), A([sg_, 0, 0]), door=1 if dr == 1 else 0)
    for z in lin(min(z0, z1) + .05, max(z0, z1) - .05, 6 if dr == 1 else 3): lathe('body', [(.0050, .0004), (.0042, .0012), (0, .0012)], gen(.09, .045, .028, .95), side(sg_)(A([[z, at_y(.7185)]]))[0], (sg_, 0, 0), 10, door=1 if dr == 1 else 0)
strip(1, 2.02, 2.27); strip(1, .885, 1.09); strip(-1, .885, 1.09); strip(-1, .845, -.33, 2); strip(1, -.62, -1.10); strip(1, -2.02, -2.30); strip(-1, -.62, -1.10)
for sg in (1, -1):
    d = 1 if sg > 0 else 2; P = side(sg)(A([[-.235, at_y(.985)]]))[0]; o = A([sg, 0, 0.])
    fr = frame(P, o, Y); s2 = -sg # (a points back on the left)
    turned('body', rounded(rect(.150, .040), .014, 4), [(0, -.002), (.0, .003), (.003, .005)], fr, chrome(.5), door=d); dirz = A([0, 0, 1.]); sweep('body', [P + o * .006 + dirz * .055, P + o * .030 + dirz * .045, P + o * .036 + dirz * .010, P + o * .034 - dirz * .060], rounded(rect(.022, .010), .0045, 3), chrome(.45), o, dense=14, size=np.r_[lin(1.15, 1, 10), lin(1, .8, 4)], door=d); lathe('body', [(.011, 0), (.011, .010), (.0095, .012), (0, .012)], chrome(.5), P + o * .003 - dirz * .058, o, 16, door=d); lathe('body', [(.012, 0), (.0115, .003), (.007, .004), (.006, .002), (0, .002)], chrome(.5), side(sg)(A([[-.235, at_y(.925)]]))[0], o, 16, door=d)
    # door mirror: a round head on two thin arms. The left one is held by silver tape
    h = A([sg * 1.085, 1.262, .575]); f1, f2 = side(sg)(A([[.640, at_y(1.085)]]))[0], side(sg)(A([[.545, at_y(1.030)]]))[0]; low = A([h[0] - sg * .010, h[1] - .085, h[2] + .010])
    for a in (f1, f2): tube('body', cr(A([a, a + A([sg * .050, .004, 0]), (a + low) / 2 + A([sg * .035, -.012, 0]), low]), lin(0, 1, 14)), .0058, chrome(.65), 9, door=d); lathe('body', [(.017, -.004), (.017, .003), (.012, .007), (0, .008)], chrome(.7), a, o, 14, door=d)
    tube('body', cr(A([low, h + A([-sg * .004, -.05, .018]), h + A([0, -.005, .026])]), lin(0, 1, 8)), .0062, chrome(.6), 9, door=d); ax = unit(A([-sg * .10, 0, -1.])); lathe('body', [(0, -.034), (.022, -.0325), (.045, -.026), (.060, -.016), (.0675, -.004), (.0690, .004), (.0675, .0070), (.0640, .0066), (.0635, .0035)], ('chrome' if sg < 0 else 'texpaint', (.72, .70, .66, .55)), h, ax, 40, door=d); lathe('body', [(.0637, .0040), (0, .0046)], ('mirror', (0, 0, 0, 1)), h, ax, 32, door=d)
    if sg > 0: # tape: three rough turns round arm and rim
        TP = gen(.52, .53, .54, .38)
        for i, (c, r) in enumerate(((low + A([-.004, .004, .004]), .0105), (low + A([-.002, .022, .007]), .0118), (low + A([.0, .040, .012]), .0112))): lathe('body', [(r, -.013), (r * 1.03, -.010), (r * 1.02, .010), (r * .98, .013)], TP, c, A([.05 * (i - 1), 1, .18 + .1 * i]), 14, f=lambda a, r_, h_, i=i: (r_ * (1 + .07 * np.sin(a * 3 + i * 2)), h_ + .002 * np.sin(a * 2 + i)), door=d)
        fr = frame(h + ax * .0072, ax, turn(Z, 24) @ Y); turned('body', A([(-.0600, -.040), (.052, -.052), (.054, -.034), (-.058, -.022)]), [(0, -.002), (.0006, .0004)], fr, TP, door=d)
    # side lamps
    for z, y, m in ((2.095, .872, 'amber'), (-2.50, .905, 'redglass')): P = side(sg)(A([[z, at_y(y)]]))[0]; n = normals(side(sg), A([[z, at_y(y)]]), out_(sg))[0]; fr = frame(P, n, Y); turned('body', rounded(rect(.112, .046), .008, 3), [(0, -.003), (0, .004), (.003, .0065), (.005, .0055)], fr, chrome(.6)); turned('body', rounded(rect(.101, .035), .006, 3), [(0, .003), (.0005, .0085), (.004, .0115)], fr, (m, (0, 0, 0, 1)))
    # the model's name on the wing
    P = side(sg)(A([[1.045, at_y(.965)]]))[0]; n = normals(side(sg), A([[1.045, at_y(.965)]]), out_(sg))[0]; words('body', 'MULE', .040, .006, frame(P + n * .001, n, Y), chrome(.5), .0008, gap=1.15)
P = side(1)(A([[-.450, at_y(.985)]]))[0]; lathe('body', [(.046, -.004), (.045, .004), (.040, .012), (.033, .016), (.030, .015), (0, .017)], chrome(.6), P, X, 36, f=lambda a, r, h: (r * (1 + .012 * (np.abs(((a * 12 / 6.2832) % 1) - .5) < .25) * (h < .012) * (h > 0)), h)) # filler cap, tank behind the seat
base = A([-.790, 1.178, 1.06]); lathe('body', [(.020, 0), (.018, .006), (.009, .016), (.005, .030)], chrome(.6), base, Y, 16); tube('body', cr(A([base + A([0, .02, 0]), base + A([-.004, .30, -.035]), base + A([.018, .62, -.115]), base + A([.060, .88, -.23])]), lin(0, 1, 18)), .0019, chrome(.7), 5) # bent aerial
for x in (.46, -.06): lathe('body', [(.017, 0), (.016, .010), (.010, .016), (0, .017)], BLK, scuttle(A([[x, .918 - .02]]))[0] + A([0, -.002, .012]), (0, 1, .25), 14)
# stickers that the sun has eaten, low in the rear window
for t, y, r, c in ((bm_ + .455, 1.335, .040, (.62, .66, .64)), (bm_ + .355, 1.325, .032, (.70, .58, .42))): f = lambda q, t=t, y=y: rear(q * 1.0 + A([t, y]), -.0012); panel('body', gen(*c, .6), f, circle(r, 24), out=-Z, grid=.05, roll=.0003, lip=0); panel('body', gen(*(.8 * A(c) + .12), .6), lambda q, f=f: f(q) - Z * .0004, circle(r * .66, 20), out=-Z, grid=.05, roll=.0003, lip=0)
# ================================================================ underneath
for s in (1, -1):
    sweep('body', cr(A([(s * .40, .50, 2.30), (s * .41, .47, 1.9), (s * .42, .47, 1.2), (s * .44, .46, .4), (s * .46, .46, -.7), (s * .47, .54, -1.2), (s * .48, .60, -1.6), (s * .48, .56, -2.1), (s * .48, .555, -2.62)]), lin(0, 1, 40)), rounded(rect(.065, .125), .010, 2), FRAME, Y); sweep('body', cr(A([(s * .53, .50, -.88), (s * .53, .40, -1.2), (s * .53, .372, -1.55), (s * .53, .41, -1.95), (s * .53, .51, -2.32)]), lin(0, 1, 26)), rounded(rect(.058, .034), .004, 2), steel((.16, .14, .12), .85), Y); box('body', (s * .53, .385, ZR), (.075, .085, .13), FRAME, .008)
    tube('body', [(s * .56, .42, -1.42), (s * .50, .68, -1.22)], .024, steel((.18, .18, .18), .6), 12); box('body', (s * .60, .355, 1.52), (.36, .045, .12), FRAME, .012, turn(Z, s * 5)); tube('body', [(s * .66, .36, 1.60), (s * .56, .62, 1.62)], .040, steel((.15, .15, .15), .6), 14); box('body', (s * .895, .30, -2.03), (.012, .26, .24), ('rubber', (0, 0, 0, 1)), .003, turn(X, 5)) if s > 0 else None
for z, y in ((2.18, .47), (1.55, .43), (.55, .43), (-.75, .47), (-1.25, .58), (-2.25, .57)): box('body', (0, y, z), (.86, .07, .075), FRAME, .008)
box('body', (0, .56, 1.36), (.40, .42, .74), steel((.14, .15, .16), .4), .03); box('body', (0, .345, 1.28), (.26, .13, .50), steel((.10, .10, .10), .5), .025); tube('body', [(0, .47, 1.0), (0, .45, .62), (0, .44, .18)], .115, steel((.22, .22, .21), .4), 18, size=[1.35, 1, .55]); tube('body', [(0, .43, .20), (0, .385, -1.38)], .036, FRAME, 14)
lathe('body', [(0, -.17), (.06, -.165), (.115, -.12), (.142, -.04), (.142, .04), (.115, .11), (.05, .16), (.045, .20)], FRAME, (.03, R, ZR), Z, 26); tube('body', [(-.72, R, ZR), (.72, R, ZR)], .041, FRAME, 16)
RUST = steel((.24, .17, .12), 1.); tube('body', cr(A([(-.22, .50, 1.1), (-.26, .40, .85), (-.30, .37, .4), (-.31, .36, .05)]), lin(0, 1, 16)), .026, RUST, 12); lathe('body', [(.026, -.02), (.075, .02), (.082, .05), (.082, .50), (.075, .53), (.026, .57)], RUST, (-.315, .365, .06), -Z, 22, f=lambda a, r, h: (r * (1 + .18 * np.cos(a) ** 2 * (r > .05)), h)); tube('body', cr(A([(-.315, .365, -.50), (-.33, .37, -.85), (-.36, .50, -1.20), (-.37, .545, -1.55), (-.45, .47, -1.95), (-.66, .375, -2.10), (-.86, .345, -2.14)]), lin(0, 1, 34)), .0245, RUST, 12); lathe('body', [(.0255, -.03), (.0262, .0), (.0215, .0), (.0215, -.05), (0, -.05)], RUST, (-.875, .343, -2.142), (-1, -.09, -.13), 18)
sheet('body', UND, lambda u, v: np.stack([V3(-.87 + 1.74 * u, np.full(len(u), .452), .87 - 1.42 * w) for w in v], 1), 10, 10, -Y); sheet('body', UND, lambda u, v: np.stack([V3(-.87 + 1.74 * u, np.full(len(u), .45 + .74 * w), np.full(len(u), .872)) for w in v], 1), 8, 6, Z)
for s in (1, -1): sheet('body', UND, lambda u, v: np.stack([V3(np.full(len(u), s * .655), np.full(len(u), .58 + .52 * w), .88 + 1.36 * u) for w in v], 1), 10, 6, (s, 0, 0)); sheet('body', UND, lambda u, v: np.stack([V3(np.full(len(u), s * .80), np.full(len(u), .53 + .17 * w), -.62 - 2.02 * u) for w in v], 1), 10, 3, (s, 0, 0))
# ================================================================ the opening the doors shut in: painted edges and the doors' own thickness (their lining is in cabin.py)
for sg in (1, -1):
    d = 1 if sg > 0 else 2; J = pa(.35, .15)
    for z, o in ((.868, -1), (-.3505, 1)): sheet('body', J, lambda u, v: np.stack([V3(sg * (np.interp(.46 + .705 * u, _p[:, 1], _p[:, 0]) - .016 - .068 * w), .46 + .705 * u, np.full(len(u), z)) for w in v], 1), 12, 5, (0, 0, o))
    sheet('body', J, lambda u, v: np.stack([V3(np.full(len(u), sg * (.895 - .16 * w)), np.full(len(u), .458 + .004 * (w > .3)), .866 - 1.216 * u) for w in v], 1), 16, 5, Y) # tread
    for z, o in ((.846, 1), (-.333, -1)): sheet('body', J, lambda u, v: np.stack([V3(sg * (np.interp(.482 + .683 * u, _p[:, 1], _p[:, 0]) - .010 - .052 * w), .482 + .683 * u, np.full(len(u), z)) for w in v], 1), 12, 4, (0, 0, o), door=d)
    sheet('body', J, lambda u, v: np.stack([V3(np.full(len(u), sg * (.922 - .056 * w)), np.full(len(u), .480), .846 - 1.18 * u) for w in v], 1), 12, 3, -Y, door=d); sheet('body', pa(.15, .05), lambda u, v: np.stack([V3(np.full(len(u), sg * (.868 + .02 * (1 - w) * 0)), .484 + .704 * w * np.ones(len(u)), .846 - 1.18 * u) for w in v], 1), 12, 8, (-sg, 0, 0), door=d); sheet('body', RUB, lambda u, v: np.stack([V3(np.full(len(u), sg * (.868 + .016 * w)), np.full(len(u), 1.1895), .80 - 1.12 * u) for w in v], 1), 6, 2, Y, door=d)
    lathe('body', [(.012, 0), (.012, .02), (.016, .021), (.016, .026), (0, .027)], chrome(.7), (sg * .86, .93, -.352), Z, 12)
    for y in (.62, 1.02): box('body', (sg * .905, y, .862), (.03, .075, .05), J, .004)
# ================================================================ what lies in the bed: it has been there for years
c0 = A([.36, .714, -.92]); W_, WL = gen(.74, .75, .72, .55), gen(.17, .33, .42, .55) # cooler: chalky white tub, blue lid gone pale, rope handles
Rk = turn(Y, 7); box('body', c0 + A([0, .165, 0]), (.62, .33, .36), W_, .022, Rk, seg=3, taper=(1.03, 1.05)); box('body', c0 + A([0, .357, 0]), (.655, .056, .395), WL, .016, Rk, seg=3); box('body', c0 + A([0, .388, 0]), (.50, .010, .25), gen(.21, .38, .47, .6), .008, Rk)
for s in (1, -1): tube('body', c0 + (cr(A([(s * .320, .25, -.09), (s * .345, .20, -.08), (s * .350, .17, 0), (s * .345, .20, .08), (s * .320, .25, .09)]), lin(0, 1, 14))) @ Rk.T, .0075, gen(.66, .62, .50, .9), 7)
box('body', c0 + A([.02, .345, -.200]) @ np.eye(3), (.07, .05, .012), gen(.60, .60, .57, .5), .004, Rk)
# spare wheel lying flat by the front wall: a worn tyre on a bare rim
sp = (-.37, .716, -1.01); tyre = [(.198, .035), (.212, .012), (.262, -.002), (.310, .006), (.340, .030), (.348, .060), (.351, .100), (.348, .140), (.340, .170), (.310, .194), (.262, .202), (.212, .190), (.198, .165)]; lathe('body', tyre, ('gen', (.115, .112, .108, .88)), sp, Y, 72, f=lambda a, r, h: (np.where(r > .335, r - .004 * (np.abs(((a * 40 / 6.2832) % 1) - .5) < .10), r), h)); lathe('body', [(.200, .165), (.196, .172), (.186, .160), (.176, .135), (.160, .118), (.140, .128), (.105, .134), (.072, .122), (.045, .122), (.043, .095)], steel((.50, .47, .40), .82), sp, Y, 48)
for i in range(5): a = i * 1.2566; lathe('body', [(.0085, .1), (.0085, .132)], BLK, (sp[0] + .085 * math.cos(a), sp[1] - .004, sp[2] + .085 * math.sin(a)), Y, 10)
# rope: a coil thrown on the wheel, its end over the edge
P = []; rng = np.random.default_rng(4)
for i in range(7 * 26): a = i / 26 * 6.2832; k = i / (7 * 26); r = .150 + .030 * math.sin(k * 9) + .010 * math.sin(a * 2 + k * 14); P.append((sp[0] + .02 + r * math.cos(a), .934 + .010 * (i // 26 % 3) + .010 * math.sin(a * 3 + k * 20), sp[2] - .02 + r * .92 * math.sin(a)))
P += [(sp[0] + .22, .934, sp[2] - .14), (sp[0] + .30, .930, sp[2] - .20), (sp[0] + .355, .880, sp[2] - .24), (sp[0] + .37, .78, sp[2] - .27), (sp[0] + .40, .728, sp[2] - .33), (sp[0] + .47, .724, sp[2] - .42), (sp[0] + .44, .724, sp[2] - .52)]; P = cr(A(P), lin(0, 1, 420)); tube('body', P, .0072, gen(.60, .53, .38, .92), 6)
# crab trap: a box of coated wire with two funnels, a painted float inside
tc, Tr, tw, th = A([-.24, .718, -2.05]), turn(Y, -11), .56, .40; GRN = gen(.16, .25, .17, .6); wire = lambda a, b, r=.0014: tube('body', (A([a, b], float) @ Tr.T) + tc, r, GRN, 4)
g = lin(-tw / 2, tw / 2, 12); gh = lin(0, th, 9)
for v in g:
    wire((v, 0, -tw / 2), (v, th, -tw / 2)); wire((v, 0, tw / 2), (v, th, tw / 2)); wire((-tw / 2, 0, v), (-tw / 2, th, v)); wire((tw / 2, 0, v), (tw / 2, th, v)); wire((v, th, -tw / 2), (v, th, tw / 2)); wire((-tw / 2, th, v), (tw / 2, th, v))
for h in gh: [wire(a, b) for a, b in (((-tw / 2, h, -tw / 2), (tw / 2, h, -tw / 2)), ((-tw / 2, h, tw / 2), (tw / 2, h, tw / 2)), ((-tw / 2, h, -tw / 2), (-tw / 2, h, tw / 2)), ((tw / 2, h, -tw / 2), (tw / 2, h, tw / 2)))]
for a, b in ((-1, -1), (-1, 1), (1, -1), (1, 1)): wire((a * tw / 2, 0, b * tw / 2), (a * tw / 2, th, b * tw / 2), .0036)
for y in (0, th): [wire((a * tw / 2, y, b * tw / 2), (c * tw / 2, y, d_ * tw / 2), .0036) for a, b, c, d_ in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1))]
fl = tc + A([.06, .10, -.05]); lathe('body', [(0, -.11), (.030, -.105), (.060, -.075), (.070, -.02), (.070, .0)], gen(.78, .75, .68, .7), fl, (.8, .25, .5), 20); lathe('body', [(.070, 0), (.070, .025), (.060, .075), (.030, .105), (0, .11)], gen(.80, .30, .12, .7), fl, (.8, .25, .5), 20)
# jerrycan, strapped by habit to the corner; a plank; a bucket with a net's floats
jc = A([.60, .716, -2.36]); Rj = turn(Y, 84); RD = steel((.52, .085, .06), .48); box('body', jc + A([0, .205, 0]), (.34, .40, .155), RD, .022, Rj, seg=3)
for z in (-1, 1):
    fr = frame(jc + A([0, .20, 0]) + Rj @ A([0, 0, z * .078]), Rj @ A([0, 0, z]), Y)
    for a, b in (((-.115, -.145), (.115, .125)), ((-.115, .125), (.115, -.145))): sweep('body', fr(A([a, b])), rounded(rect(.024, .010), .004, 2), RD, Rj @ A([0, 0, z]))
for z in (-.045, 0, .045): tube('body', jc + A([(-.10, .400, z), (-.095, .432, z), (.045, .432, z), (.050, .400, z)]) @ Rj.T, .0085, RD, 8)
lathe('body', [(.026, 0), (.026, .026), (.022, .032), (0, .033)], steel((.30, .29, .27), .6), jc + A([.115, .395, 0]) @ Rj.T, turn(Z, 0) @ A([.35, 1, 0]) @ Rj.T, 18)
sweep('body', [(.735, .738, -.70), (.70, .735, -2.55)], rounded(rect(.089, .038), .003, 1), gen(.42, .36, .28, .9), Y, dense=6)
bk_ = (.10, .715, -1.48); lathe('body', [(.115, 0), (.142, .30), (.147, .302), (.147, .315), (.139, .315), (.112, .012), (0, .012)], gen(.80, .79, .74, .6), bk_, Y, 36); tube('body', cr(A([(bk_[0] - .145, 1.012, bk_[2]), (bk_[0] - .13, .97, bk_[2] - .10), (bk_[0], .94, bk_[2] - .165), (bk_[0] + .13, .97, bk_[2] - .10), (bk_[0] + .145, 1.012, bk_[2])]), lin(0, 1, 20)), .0024, steel((.5, .5, .48), .6), 5)
for i, (x, y, z) in enumerate(((-.05, .20, .02), (.045, .22, .04), (.01, .215, -.055), (-.02, .275, .03), (.05, .285, -.02))): lathe('body', [(0, -.052), (.022, -.050), (.034, -.030), (.037, 0), (.034, .030), (.022, .050), (0, .052)], gen(.70, .66, .52, .85) if i % 2 else gen(.66, .36, .16, .8), A(bk_) + A([x, y, z]), (math.cos(i * 2.1), .3, math.sin(i * 2.1)), 14)
# ================================================================ wheels (their own frame: x = outward, 0 = middle of the tyre): pressed steel, ten slots, five nuts, drums behind
WHL = steel((.66, .63, .54), .55); flat = lambda q: np.hypot(q[:, 0], q[:, 1]); hd = lambda r: np.interp(r, [0, .048, .062, .085, .105, .122, .135, .150, .160, .172], [.018, .018, .017, .022, .036, .040, .036, .018, .006, .000])
slots = []
for i in range(10): a = i * math.pi / 5; c = A([math.cos(a), math.sin(a)]); t = A([-c[1], c[0]]); slots.append(rounded(A([c * .131 - t * .0215, c * .131 + t * .0215, c * .1515 + t * .0235, c * .1515 - t * .0235]), .008, 4))
panel('wheel', WHL, lambda q: np.stack([hd(flat(q)), q[:, 0], q[:, 1]], 1), circle(.171, 72), slots + [circle(.0425, 24)], out=X, grid=.012, roll=.002, lip=.004, holelip=.004, edge=.009)
lathe('wheel', [(.1935, .0815), (.2010, .0850), (.2045, .0800), (.2030, .0745), (.1960, .0725), (.1930, .0660), (.1890, .0560), (.1860, .0450), (.1755, .0330), (.1735, .0050), (.1740, -.0300), (.1880, -.0560), (.1930, -.0700)], WHL, (0, 0, 0), X, 80)
lathe('wheel', [(.150, -.070), (.150, -.012), (.146, -.004), (.090, .002), (.060, .010), (.042, .012)], steel((.20, .165, .14), .9), (0, 0, 0), X, 48)
for i in range(5): a = i * 1.25664 + .3; lathe('wheel', [(.0115, .016), (.0110, .026), (.0095, .033), (.0060, .034), (.0058, .043), (0, .0435)], steel((.30, .27, .24), .7), (0, .0585 * math.cos(a), .0585 * math.sin(a)), X, 6, sharp=20)
lathe('wheel', [(.041, .010), (.040, .040), (.037, .050), (.030, .054), (.018, .056), (.016, .061), (0, .062)], steel((.34, .32, .28), .6), (0, 0, 0), X, 28); lathe('wheel', [(.0035, .19), (.0035, .23)], RUB, (.062, 0, 0), Y, 8)
# two sorts of hub cap: the plain one it left the works with, and one from another car
lathe('cap0', [(.1290, .0360), (.1320, .0390), (.1320, .0425), (.1270, .0455), (.1180, .0470), (.1060, .0560), (.0860, .0690), (.0600, .0775), (.0560, .0772), (.0300, .0812), (0, .0825)], chrome(.42), (0, 0, 0), X, 72)
lathe('cap1', [(.1900, .0620), (.1950, .0670), (.1955, .0710), (.1900, .0740), (.1700, .0730), (.1660, .0660), (.0900, .0700), (.0820, .0790), (.0560, .0850), (.0400, .0840), (.0360, .0905), (0, .0930)], chrome(.36), (0, 0, 0), X, 144, f=lambda a, r, h: (r, h + np.where((r > .087) & (r < .168), .0045 * (np.abs(((a * 24 / 6.2832) % 1) - .5) < .27), 0)))
lathe('cap1', [(.0285, .0914), (.0282, .0922), (0, .0938)], gen(.40, .055, .045, .3), (0, 0, 0), X, 24)
lathe('still', [(.150, -.074), (.156, -.076), (.156, -.066), (.150, -.064)], FRAME, (0, 0, 0), X, 48); lathe('still', [(.156, -.076), (.10, -.082), (0, -.082)], FRAME, (0, 0, 0), -X, 36) if 0 else lathe('still', [(0, -.080), (.10, -.080), (.156, -.074)], FRAME, (0, 0, 0), X, 36)
save(ROOT + '/assets-src/biscayne/cars/mule_body.npz')
