"""The cabin of the old pickup, a truck of 1989: a squared dash of faded blue-grey vinyl split by the sun, one black cluster behind a flat pane, a radio, a bench with a blanket over its worst places, three on the column.
    heavy.sh blender blender -b --factory-startup --python-exit-code 3 --python cabin.py      -> assets-src/biscayne/cars/mule_cabin.npz, then cabin_pack.py
Same frame as body.py (metres, car). Parts: fix, seats, wheel (own frame: x left, y up, z away), mirror (own), doorL, doorR (turn with the doors), lever (column shift, in the wheel's leaning frame), stalk, needle, small (needle of the small gauges), charm (hangs from the mirror), crankL, crankR"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shape import *
bpy.ops.wm.read_factory_settings(use_empty=True); ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), *['..'] * 5))
from places import *
C4 = (0, 0, 0, 1); col = lambda r, g, b: (r, g, b, 1); lea = lambda r, g, b: ('leather', (r, g, b, 1)); gen = lambda r, g, b, ro=.6: ('gen', (r, g, b, ro)); genm = lambda r, g, b, ro=.4: ('genm', (r, g, b, ro)); steel = lambda c, w=.45: ('texpaint', (*c, w))
cl = lambda r, g, b: ('cloth', (r, g, b, 1)); TAN, TAN2, PAD, HEAD, VIN, VIN2 = cl(.375, .405, .425), cl(.290, .318, .340), lea(.350, .378, .398), cl(.40, .415, .415), lea(.285, .315, .340), lea(.390, .418, .435); PLA, RUB, DRK, CHR, GLO = ('plastic', C4), ('rubber', C4), gen(.125, .125, .130, .85), ('chrome', (0, 0, 0, .26)), ('gloss', C4); IVO = (.365, .455, .515) # (the vinyl of the dash, SLATE: #4A5560)
MET = METL = steel(IVO, .22); BAKE = gen(.150, .146, .142, .55); SLATE = (.290, .333, .376); VNL, VNL2 = lea(*SLATE), lea(.245, .282, .322); BLK = gen(.135, .135, .140, .70); THREAD = ('stitch', col(.62, .53, .38)); TAPE = gen(.20, .21, .22, .38)
EY = A(EYE); V3 = lambda *a: np.stack(np.broadcast_arrays(*[np.asarray(x, float) for x in a]), 1); net = lambda f: (lambda u, v: np.stack([V3(*f(u, w)) for w in v], 1))
gx = lambda y: .953 - .165 * (np.asarray(y, float) - 1.13) - .075 * (np.asarray(y, float) - 1.13) ** 2 # (the next four are body.py's: the glass and the doors' frames)
za = lambda y: .930 - 1.085 * (np.asarray(y, float) - 1.13) + .03 * np.sin(np.clip((np.asarray(y, float) - 1.13) / .57, 0, 1) * math.pi)
def screen(u, v, o=0.):
    u, v = np.asarray(u, float), np.asarray(v, float); hw = .806 - .072 * v; x = u * hw; y = 1.172 + .530 * v - .012 * u * u * (1 - v) - .020 * u * u * v; z = .922 - .645 * v - .085 * np.abs(u) ** 2.2 * (1 - .30 * v) + .014 * np.sin(np.clip(v, 0, 1) * math.pi); return np.stack([x, y - .76 * o, z - .65 * o], -1) # (o: inward)
def pad(part, fn, nu, nv, m, out, r=.02, h=.014, puff=0., f=None, sides='lrbt', door=0):
    """a covered cushion: the sheet fn(us, vs), edges rolled down, swelling by puff, f(u, v) = more height"""
    S = fn(lin(0, 1, 9), lin(0, 1, 9)); Lu, Lv = cum(S[:, 4])[-1], cum(S[4])[-1]; roll = A([0, .08, .25, .5, .75, 1.]); line = lambda n, L, a, b: (lambda e: np.concatenate([e[:-1] if a else [], lin(e[-1] if a else 0, 1 - e[-1] if b else 1, n), (1 - e[:-1])[::-1] if b else []]))(roll * min(.45, r / L)); us, vs = line(nu, Lu, 'l' in sides, 'r' in sides), line(nv, Lv, 'b' in sides, 't' in sides); P = fn(us, vs); n = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))); n = -n if (n * np.asarray(out, float)).sum() < 0 else n; U, V = np.meshgrid(us, vs, indexing='ij'); D, W = np.full(U.shape, 9.), np.ones(U.shape)
    for k, d in (('l', U * Lu), ('r', (1 - U) * Lu), ('b', V * Lv), ('t', (1 - V) * Lv)):
        if k in sides: D = np.minimum(D, d); W = W * np.clip(d / (r * 5), 0, 1) ** .6
    e = np.clip(1 - D / r, 0, 1); H = -h * (1 - np.sqrt(np.maximum(1 - e * e, 0))) + puff * W + (0 if f is None else f(U, V)); Q = P + n * H[..., None]; sheet(part, m, lambda *_: Q, us, vs, out, door); return Q, unit(np.cross(np.gradient(Q, axis=0), np.gradient(Q, axis=1)) * (1 if (np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) * n).sum() > 0 else -1))
def thread(part, P, N, pitch=.0075, l=.0050, w=.0008, door=0, m=THREAD):
    L = cum(P); n = int(L[-1] / pitch); s = (np.arange(n) + .5) * L[-1] / n; at = lambda q, Q: np.stack([np.interp(q, L, Q[:, i]) for i in range(3)], 1); a, b, nn = at(s - l / 2, P), at(s + l / 2, P), unit(at(s, N)); t = unit(b - a); sd = np.cross(t, nn) * w; top = nn * .0009; T = []
    for p, q in ((a - sd, b - sd), (a + sd, b + sd)): c = 0
    A1, A2, B1, B2, M1, M2 = a - sd, a + sd, b - sd, b + sd, (a * .75 + b * .25) + top, (a * .25 + b * .75) + top; T = np.concatenate([np.stack(x, 1) for x in ((A1, M1, M2), (A1, M2, B1), (A2, M1, M2), (A2, M2, B2), (A1, A2, M1), (B1, B2, M2))]); add(part, T, np.repeat(np.concatenate([nn] * 6)[:, None], 3, 1), m, door)
rows = lambda n, deep, dirn=0: (lambda U, V: -deep * np.abs(np.cos(math.pi * n * (U if dirn == 0 else V))) ** 6) # rolls sewn into the vinyl

# ================================================================ floor, tunnel, firewall
FL = .492
sheet('fix', gen(.165, .163, .166, .88), net(lambda u, w: (lambda z, x: (x, FL + .085 * smooth(.30, .05, np.abs(x)) * smooth(.95, .45, z) + np.maximum(z - .68, 0) * 1.05, np.minimum(z, .925)))(-.235 + 1.19 * w, -.82 + 1.64 * u)), 34, 30, Y) # a rubber floor
for s in (1, -1): # worn mats with ribs, the dust of the road trodden into the driver's
    f = frame((s * .43, FL + .006, .40), Y, Z); turned('fix', rounded(rect(.48, .46), .03, 4), [(0, -.004), (.002, .004), (.008, .005)], f, gen(.135, .135, .140, .80))
    for i in range(12): sweep('fix', f(A([[(i - 5.5) * .036, -.20], [(i - 5.5) * .036, .20]]), .0052), A([(-.004, -.001), (-.0025, .0022), (.0025, .0022), (.004, -.001)]), RUB, Y, caps=False)
    f2 = frame((s * .42, FL + .0135, .47), Y, Z); (turned('fix', circle(.105, 26) * A([1, 1.35]), [(0, -.001), (.001, .0002)], f2, gen(.155, .128, .098, .97)) if s > 0 else None)
sheet('fix', gen(.235, .238, .240, .92), net(lambda u, w: (-.86 + 1.72 * u, .74 + .42 * w, .927)), 6, 5, -Z); sheet('fix', gen(.215, .216, .220, .90), # (the insulating mat on the firewall, grey with age)
     net(lambda u, w: (-.80 + 1.6 * u, .94 - .10 * w, .70 + .225 * w)), 6, 4, -Y)
for x, y, z, r in ((.06, .88, .87, .035), (-.10, .93, .85, .022), (.18, .92, .87, .012)): tube('fix', [(x, y, z), (x * .5, y - .09, .915)], r, DRK, 12) # hoses and wires that one sees under the dash
box('fix', (-.02, .86, .835), (.34, .16, .15), gen(.19, .185, .18, .7), .012) # heater
tube('fix', cr(A([(.23, .94, .75), (.20, .885, .76), (.10, .90, .79), (.02, .875, .81)]), lin(0, 1, 16)), .0032, gen(.42, .06, .04, .5), 6); tube('fix', cr(A([(.22, .94, .75), (.17, .855, .77), (.05, .885, .78), (-.06, .91, .78)]), lin(0, 1, 16)), .0030, gen(.10, .22, .35, .5), 6) # a wire somebody added
# ================================================================ dash: squared vinyl of a truck of 1989, faded, the top split by the sun
WB = lambda x: .914 - .085 * (np.abs(x) / .806) ** 2.2; LIP = lambda x: .678 + .012 * (np.abs(x) / .8) ** 2; TOPY = lambda s: np.interp(s, [0, .2, .5, .8, 1], [1.150, 1.156, 1.163, 1.166, 1.165])
# (the hood over the cluster: a squared hump in front of the driver)
HOOD = lambda x, s: .024 * smooth(.135, .185, x) * (1 - smooth(.595, .645, x)) * smooth(.35, .75, s)
DIP = lambda x: .012 * smooth(.76, .86, np.abs(x))
def top(us, vs):
    x = -.858 + 1.716 * us; zf, zl = np.minimum(WB(x) - .006, .905), LIP(x) - .016 * smooth(.135, .185, x) * (1 - smooth(.595, .645, x)); P = []
    for v in vs:
        if v < .76: s = v / .76; P.append(V3(x, TOPY(s) - DIP(x) + HOOD(x, s), zf + (zl - zf) * s))
        elif v < .87: a = (v - .76) / .11 * math.pi / 2; P.append(V3(x, TOPY(1.) - DIP(x) + HOOD(x, 1.) - .010 * (1 - math.cos(a)), zl - .010 * math.sin(a))) # a small radius, then straight down
        else: w = (v - .87) / .13; P.append(V3(x, TOPY(1.) - DIP(x) + HOOD(x, 1.) - .010 - .026 * w, zl - .010 + .004 * w))
    return np.stack(P, 1)
DQ, DN = pad('fix', top, 110, 44, VNL, Y, r=.006, h=.004, sides='lr')
sheet('fix', VNL2, net(lambda u, w: (lambda x: (x, TOPY(1.) - DIP(x) + HOOD(x, 1.) - .036 - .004 * w, LIP(x) - .016 * smooth(.135, .185, x) * (1 - smooth(.595, .645, x)) - .006 + .040 * w))(-.858 + 1.716 * u)), 60, 3, -Y) # under the overhang
def crack(pts, w, seed): # split by the sun: the foam shows yellow in it, the lips curl up
    p = cr(A(pts, float), lin(0, 1, 40)); rng = np.random.default_rng(seed); p[1:-1] += rng.normal(0, .0032, (38, 2)); wd = w * np.sin(lin(0, math.pi, 40)) ** .6 * (1 + rng.normal(0, .3, 40)); t = unit(np.gradient(p, axis=0)); n = np.stack([-t[:, 1], t[:, 0]], 1); vz = lambda q: np.clip((np.minimum(WB(q[:, 0]) - .006, .905) - q[:, 1]) / (np.minimum(WB(q[:, 0]) - .006, .905) - LIP(q[:, 0])), 0, 1); at = lambda q, h: np.stack([q[:, 0], TOPY(vz(q)) - DIP(q[:, 0]) + HOOD(q[:, 0], vz(q)) + .0009 + h, q[:, 1]], 1)
    for a, b, h0, h1, m in ((-1, 1, .0004, .0004, gen(.13, .12, .11, .97)), (-.35, .12, .0007, .0007, gen(.40, .345, .245, .97)), (-2.0, -1, .0002, .0026, VNL), (2.0, 1, .0002, .0026, VNL2)): A_, B_ = at(p + n * (wd * a)[:, None], h0), at(p + n * (wd * b)[:, None], h1); i = np.arange(39); T = np.concatenate([np.stack([A_[i], A_[i + 1], B_[i + 1]], 1), np.stack([A_[i], B_[i + 1], B_[i]], 1)]); add('fix', T, np.broadcast_to(Y, T.shape), m)
crack([(-.055, .898), (-.040, .845), (-.085, .795), (-.072, .740), (-.098, .684)], .0046, 4); crack([(-.078, .790), (-.140, .772), (-.205, .781)], .0022, 9); crack([(-.066, .880), (-.020, .862), (-.004, .848)], .0015, 2)
# between the dash and the glass's foot: the demister's slot along it
sheet('fix', BLK, lambda us, vs: np.stack([screen((-1.05 + 2.1 * us), np.zeros(len(us)), .012) * (1 - w) + V3(-.858 + 1.716 * us, np.full(len(us), 1.135), np.minimum(WB(-.858 + 1.716 * us) - .008, .903)) * w for w in vs], 1), 30, 3, (0, 1, -.3))
for x0, l in ((.36, .46), (-.36, .46)):
    for i in range(3): box('fix', (x0, 1.1525 + .0004 * i, .888 - .011 * i - .085 * (abs(x0) / .806) ** 2.2), (l - .03 * i, .0022, .004), DRK, .0008)
FACE = lambda u, w: (-.86 + 1.72 * u, 1.133 - .188 * w, .700 + .012 * ((-.86 + 1.72 * u) / .8) ** 2 - .014 * w); sheet('fix', VNL, net(FACE), 50, 12, -Z); sweep('fix', np.stack([lin(-.86, .86, 30), np.full(30, .943), .690 + .012 * (lin(-.86, .86, 30) / .8) ** 2], 1), rounded(rect(.040, .030), .010, 3), VNL2, Y)
fn = A([0, .0743, -.9972]); face = lambda x, y: A([x, y, .700 + .012 * (x / .8) ** 2 - .014 * (1.133 - y) / .188]) # a point of the dash's face
# the cluster: one black housing 420 x 140, a single flat pane, the speedometer wide in the middle, fuel and temperature beside it
CLU, CN = A(DIALC), A(DIALN); fc = frame(CLU, CN, Y); W_, H_ = .392, .112
turned('fix', rounded(rect(.424, .144), .016, 4), [(0, -.020), (0, .016), (.003, .020), (.008, .021), (.0135, .019), (.0160, .0045)], fc, BLK, last=False, ang=40)
u_ = lambda P: (P - fc(A([[0., 0]]))[0]) @ (fc(A([[1., 0]]))[0] - fc(A([[0., 0]]))[0]); w_ = lambda P: (P - fc(A([[0., 0]]))[0]) @ (fc(A([[0., 1]]))[0] - fc(A([[0., 0]]))[0])
put('fix', fc(rect(W_, H_), .0052), [(0, 1, 2, 3)], ('screen', C4), uv=lambda P: np.stack([(u_(P) / W_ + .5) * .5, .5 + w_(P) / H_], -1), out=False)
for s in (-1, 1):
    for t in (-1, 1): lathe('fix', [(.0042, .0), (.0040, .0014), (0, .0018)], DRK, fc(A([[s * .197, t * .061]]), .0205)[0], CN, 10) # its four screws
nd = frame((0, 0, 0), Z, Y); turned('needle', A([(-.0022, -.014), (.0022, -.014), (.0015, .030), (.0006, .080), (-.0006, .080), (-.0015, .030)]), [(0, .0020), (0, .0030), (.0003, .0034)], nd, gen(.86, .30, .06, .5), first=True); lathe('needle', [(.0105, .001), (.0100, .0052), (.0070, .0068), (0, .0072)], BLK, (0, 0, 0), Z, 24)
turned('small', A([(-.0014, -.007), (.0014, -.007), (.0005, .0300), (-.0005, .0300)]), [(0, .0020), (0, .0027)], nd, gen(.86, .30, .06, .5), first=True); lathe('small', [(.0062, .001), (.0058, .0040), (0, .0048)], BLK, (0, 0, 0), Z, 18)
# the middle: a black panel with the radio (two knobs, five keys, a dial of glass) and the three slides of the heater
def knob(p, r=.0125, h=.020, m=BAKE, n=fn, part='fix'): lathe(part, [(r * 1.25, 0), (r * 1.25, .002), (r * .8, .003), (r * .8, .006), (r, .008), (r * .96, h - .002), (r * .86, h), (0, h)], m, p, n, 28, f=lambda a, R, h_: (np.where((R > r * .9) & (h_ > .007), R * (1 + .025 * np.sign(np.sin(a * 14))), R), h_))
turned('fix', rounded(rect(.262, .134), .012, 4), [(0, -.004), (0, .004), (.003, .0065), (.007, .006)], frame(face(-.02, 1.033), fn, Y), BLK)
RC = face(-.02, 1.062) + fn * .006; fr = frame(RC, fn, Y); turned('fix', rounded(rect(.212, .060), .005, 3), [(0, -.004), (0, .004), (.002, .006), (.004, .005)], fr, BAKE); turned('fix', rounded(rect(.125, .026), .003, 3) + A([0, .008]), [(0, .004), (0, .0075), (.0012, .0078)], fr, GLO); put('fix', fr(rect(.118, .021) + A([0, .008]), .0080), [(0, 1, 2, 3)], ('screen', C4), uv=lambda P: (lambda q: np.stack([.5 + .5 * (q[..., 0] / .118 + .5) * .6, .60 + .38 * (q[..., 1] / .021 + .5)], -1))(np.stack([(P - fr(A([[0, .008]]))[0]) @ A([-1., 0, 0]), (P - fr(A([[0, .008]]))[0]) @ (fr(A([[0, 1.]]))[0] - fr(A([[0., 0]]))[0])], -1)), out=False)
for s in (-1, 1): knob(fr(A([[s * .085, .002]]), .005)[0], .0115)
for i in range(5): box('fix', fr(A([[(i - 2) * .0235, -.0170]]), .008)[0], (.020, .010, .009), gen(.55, .55, .55, .45), .0015)
fr = frame(face(-.02, 1.000) + fn * .006, fn, Y); turned('fix', rounded(rect(.205, .048), .004, 3), [(0, -.004), (0, .002), (.002, .004), (.004, .0035)], fr, BAKE)
for i, x in enumerate((.013, 0, -.013)): sweep('fix', fr(A([[-.075, x], [.050, x]]), .0042), rect(.0030, .0006), DRK, fn); box('fix', fr(A([[(-.040, .012, -.066)[i], x]]), .010)[0], (.016, .0080, .012), gen(.62, .62, .60, .45), .0015)
knob(fr(A([[.080, 0]]), .004)[0], .0135, .020)
for i, x in enumerate((-.045, .005)): words('fix', ('HEAT', 'VENT')[i], .0062, .0002, frame(fr(A([[x, .0215]]), .0042)[0], fn, Y), gen(.62, .62, .60, .6), .00005)
# rectangular vents: two over the radio, one at each end; one has a slat hanging
def vent(x, y, w, h, n, broke=0):
    f = frame(face(x, y), fn, Y); turned('fix', rounded(rect(w, h), .005, 3), [(0, -.002), (.001, .006), (.004, .0085), (.008, .006), (.009, -.004)], f, BLK, last=False); put('fix', f(rect(w - .014, h - .014), -.006), [(0, 1, 2, 3)], DRK, out=False); hw, hh = w / 2 - .008, h / 2 - .008
    for i in range(n): v = ((i + .5) / n - .5) * 2 * hh; sweep('fix', f(A([[-hw, v - (.007 if (broke and i == 1) else 0)], [hw, v + (.005 if (broke and i == 1) else 0)]]), .002), rect(.0052, .0022), BAKE, fn)
    sweep('fix', f(A([[w * .08, -hh], [w * .08, hh]]), .0032), rect(.004, .002), BAKE, fn); box('fix', f(A([[w * .08, 0]]), .008)[0], (.013, .009, .007), BLK, .0015)
vent(-.087, 1.117, .118, .036, 3); vent(.047, 1.117, .118, .036, 3); vent(.742, 1.078, .112, .062, 4); vent(-.748, 1.078, .112, .062, 4, 1)
K0 = face(.150, .985); lathe('fix', [(.014, 0), (.014, .006), (.012, .009), (.0045, .009), (0, .009)], CHR, K0, fn, 24); sweep('fix', [K0 + fn * .008, K0 + fn * .030], rounded(rect(.009, .0022), .0008, 2), CHR, Y); tube('fix', [K0 + fn * .027 + A([.014 * math.cos(q), -.014 + .014 * math.sin(q), 0]) for q in lin(0, 6.2832, 19)[:-1]], .0012, CHR, 6, closed=True)
for dx, r, l in ((.004, .9, .050), (-.006, .8, .046)): sweep('fix', [K0 + fn * .027 + A([dx, -.027, 0]), K0 + fn * .025 + A([dx * 2.2, -.027 - l, 0])], rounded(rect(.0125, .0022), .0008, 2), ('satin', (0, 0, 0, .25)), fn)
for x, y in ((.652, 1.078), (.652, 1.022), (.690, .990)): knob(face(x, y), .0105, .020) # lamps, wipers, and what somebody added
words('fix', 'LIGHTS', .0062, .0002, frame(face(.652, 1.098) + fn * .0006, fn, Y), gen(.66, .66, .64, .6), .00005); words('fix', 'WIPE', .0062, .0002, frame(face(.652, 1.042) + fn * .0006, fn, Y), gen(.66, .66, .64, .6), .00005)
# lid of the glove box, a square latch, held shut by tape
g0 = face(-.45, 1.040); fr = frame(g0, fn, Y); o = rounded(rect(.40, .132), .010, 3); turned('fix', o, [(-.004, .0002), (-.002, .0004), (0, .0002)], fr, DRK, last=False); turned('fix', o, [(0, -.002), (.0005, .0024), (.004, .0046), (.010, .0048)], fr, VNL2); turned('fix', rounded(rect(.052, .030), .005, 3) + A([.130, .035]), [(0, .004), (.001, .009), (.004, .0105)], fr, BLK); box('fix', fr(A([[.130, .030]]), .012)[0], (.026, .006, .004), DRK, .001); words('fix', 'DRAYTON', .011, .0008, frame(fr(A([[-.10, -.030]]), .0052)[0], fn, Y), gen(.52, .53, .54, .4), .0001, gap=1.3); f2 = frame(fr(A([[.128, .060]]), .0062)[0], fn, turn(Z, 8) @ Y); turned('fix', rect(.048, .072), [(0, -.0008), (.0004, .0003)], f2, TAPE)
# under the dash: the knee bar's black edge, the fuse lid, the brake's release
box('fix', (.66, .922, .690), (.11, .020, .012), BLK, .004); words('fix', 'BRAKE RELEASE', .0062, .0002, frame(A([.66, .922, .6835]), -Z, Y), gen(.62, .62, .60, .6), .00005)
# column, its collar, the quadrant
T3 = turn(X, math.degrees(TILT)); WH = A(WHEEL); tilt = lambda p: A(p, float) @ T3.T + WH; tube('fix', [tilt((0, 0, .050)), tilt((0, 0, .30)), tilt((0, 0, .62))], .029, BLK, 24); lathe('fix', [(.029, .06), (.047, .075), (.048, .150), (.040, .165), (.029, .17)], BAKE, WH, T3 @ Z, 28); lathe('fix', [(.029, .30), (.045, .31), (.046, .325), (.029, .345)], BLK, WH, T3 @ Z, 28)
# pedals: brake and a wide clutch-less one, gas on the floor
def pedal(c, w, h, a, ribs=5): f = frame(c, (0, math.sin(a), -math.cos(a)), Y); turned('fix', rounded(rect(w, h), .010, 4), [(0, -.008), (0, .002), (.003, .004)], f, RUB, first=True); [sweep('fix', f(A([[-w * .42, (i - (ribs - 1) / 2) * h / (ribs + .6)], [w * .42, (i - (ribs - 1) / 2) * h / (ribs + .6)]]), .0045), A([(-.003, -.001), (-.002, .0025), (.002, .0025), (.003, -.001)]), RUB, f(A([[0., 0]]), 1.)[0] - f(A([[0., 0]]))[0]) for i in range(ribs)]
GAS, BRK = A(GASP), A(BRKP); pedal(BRK, .105, .062, .55); tube('fix', cr(A([BRK + A([0, 0, .006]), BRK + A([.005, .10, .055]), BRK + A([.01, .28, .10])]), lin(0, 1, 10)), .009, DRK, 10); pedal(GAS, .058, .150, .75, 9); tube('fix', cr(A([GAS + A([0, .03, .01]), GAS + A([-.01, .14, .075]), GAS + A([-.02, .27, .10])]), lin(0, 1, 10)), .005, DRK, 8); lathe('fix', [(.022, 0), (.021, .016), (.012, .020), (0, .020)], CHR, (.665, .575, .78), (0, .74, -.67), 20) # foot switch of the headlamps
tube('fix', cr(A([(.70, .92, .73), (.72, .905, .685), (.72, .88, .665)]), lin(0, 1, 8)), .006, CHR, 8); box('fix', (.72, .88, .660), (.065, .020, .018), BAKE, .005) # hand brake
# ================================================================ roof and pillars: one sheet of old vinyl, painted steel round the glass
# (the headliner has come unstuck over the passenger's side and hangs)
SAG = lambda x, z: .040 * np.exp(-(((x + .27) / .24) ** 2 + ((z + .085) / .085) ** 2)) + .010 * np.exp(-(((x - .12) / .20) ** 2 + ((z + .13) / .08) ** 2))
CEIL = lambda x, z: 1.702 - .036 * (np.abs(x) / .78) ** 3.2 - .012 * smooth(.12, .27, z) - .012 * smooth(-.15, -.23, z)
FRZ = lambda u: .498 - .060 * np.abs(-1 + 2 * u) ** 2.2
def liner(us, vs): return net(lambda u, w: (lambda x, z: (x, CEIL(x, z) - SAG(x, z) + .0022 * np.sin(x * 23 + z * 31) * np.sin(z * 17), z))(-.78 + 1.56 * u, -.234 + FRZ(u) * w))(us, vs)
sheet('fix', HEAD, liner, 44, 34, -Y)
for z in (-.155, .12): sweep('fix', net(lambda u, w, z=z: (lambda x: (x, CEIL(x, z) - SAG(x, z) - .0050, np.full(len(np.atleast_1d(u)), z)))(-.76 + 1.52 * u))(lin(0, 1, 30), A([0.]))[:, 0], circle(.0038, 6), HEAD, Y)
for s in (1, -1):
    post = lambda y, s=s: V3(s * (gx(y) - .040), y, za(y) - .012)
    sheet('fix', MET, lambda us, vs: np.stack([screen(np.full(len(us), s * .990), us * 1.02 - .01, .006 + .030 * math.sin(math.pi * w) ** .7) * (1 - w) + post(1.166 + .522 * us) * w - A([s, .0, .3]) * .018 * math.sin(math.pi * w) for w in vs], 1), 24, 9, (-s, 0, -.6))
    sheet('fix', RUB, lambda us, vs: np.stack([screen(np.full(len(us), s * (.955 + .040 * w)), us, .004 + .004 * math.sin(math.pi * w)) for w in vs], 1), 20, 4, (-s, 0, -.6)) # rubber
    # post behind the door, down to the floor
    sheet('fix', MET, net(lambda u, w: (lambda y: (s * (np.where(y > 1.13, gx(np.maximum(y, 1.13)) - .034, .906 + .013 * smooth(1.13, 1.0, y)) - .012 - .020 * math.sin(math.pi * min(1, w * 1.3))), y, -.180 - .056 * w))(.50 + 1.19 * u)), 26, 7, (-s, 0, .3))
    # over the door
    sheet('fix', MET, net(lambda u, w: (s * (.778 + .038 * w), 1.694 - .024 * w - .008 * math.sin(math.pi * w), -.232 + .50 * u)), 14, 5, (-s, -1, 0)); sheet('fix', RUB, net(lambda u, w: (s * (.812 + .010 * w), 1.674 - .012 * w, -.19 + .42 * u)), 10, 3, (-s, -1, 0))
    # kick panel before the door
    sheet('fix', MET, net(lambda u, w: (s * (.888 - .014 * w), .50 + .64 * u, .935 - .028 * w)), 10, 6, (-s, 0, -.2)); sheet('fix', MET, net(lambda u, w: (s * (.82 + .09 * w), .497 + .0 * u, .925 - 1.155 * u)), 20, 3, Y); box('fix', (s * .868, .5005, .37), (.082, .006, 1.06), ('satin', (0, 0, 0, .25)), .002)
HDR = lambda us: (lambda x, z: V3(x, CEIL(x, z) + .002, z))(-.78 + 1.56 * us, -.234 + FRZ(us))
sheet('fix', MET, lambda us, vs: np.stack([screen(-1.04 + 2.08 * us, np.full(len(us), 1.012), .010) * (1 - w) + HDR(us) * w - A([0, .008, 0]) * math.sin(math.pi * w) for w in vs], 1), 40, 6, (0, -1, -.6)); sheet('fix', RUB, lambda us, vs: np.stack([screen(-1.03 + 2.06 * us, np.full(len(us), .945 + .072 * w), .009 + .004 * math.sin(math.pi * w)) for w in vs], 1), 40, 5, (0, -1, -.6))
# back wall with the sliding window
def back(q): x, y = q[:, 0], q[:, 1]; return V3(x, y, -.238 + .030 * smooth(.76, .86, np.abs(x)))
BWIN = rounded(A([(-.606, 1.262), (.606, 1.262), (.588, 1.610), (-.588, 1.610)]), .050, 7)
panel('fix', MET, back, A([(-.905, 1.10), (.905, 1.10), (.800, 1.700), (-.800, 1.700)]), [BWIN], out=Z, grid=.06, roll=.006, lip=0, holelip=.014, edge=.03); q = inset(even(BWIN, .03, True), .002); sweep('fix', back(q) - Z * .006, rounded(rect(.012, .014), .003, 2), RUB, Z, closed=True); sheet('fix', DRK, net(lambda u, w: (-.91 + 1.82 * u, .48 + .66 * w, -.232)), 4, 4, Z)
# sun shades: the driver's hangs a little, a photograph and a parking slip under the other's band
for s in (1, -1):
    dr = 14 if s > 0 else 6; R_ = turn(X, -dr); c = A([s * .335, 1.668, .238]); f = lambda us, vs: np.stack([(V3((us - .5) * .50, np.zeros(len(us)), -.150 * w) @ R_.T) + c for w in vs], 1); pad('fix', f, 14, 8, HEAD, -Y, r=.014, h=.008, puff=.002); pad('fix', lambda us, vs: f(us, vs) + A([0, .013, 0]), 14, 8, HEAD, Y, r=.014, h=.006); tube('fix', [c + A([-.24, .006, .002]), c + A([.24, .006, .002])], .0045, CHR, 8)
c = A([-.335, 1.668, .238]); R_ = turn(X, -6)
for x, w, h, mt, a in ((-.05, .085, .058, gen(.68, .62, .50, .5), 5), (.045, .062, .092, gen(.74, .73, .68, .8), -7)): f = frame(A([x, -.0105, -.080]) @ R_.T + c, R_ @ -Y, turn(Y, a) @ Z); turned('fix', rect(w, h), [(0, 0), (.0002, .0004)], f, mt); (turned('fix', rect(w - .010, h - .012), [(0, .0004), (.0002, .0006)], f, gen(.30, .42, .46, .4)) if x < 0 else None)
sweep('fix', [c + A([-.20, -.0125, -.095]) , c + A([.20, -.0125, -.095])], rounded(rect(.012, .002), .0005, 1), PLA, -Y, dense=8)
# ================================================================ doors: steel, a vinyl panel, crank, latch, a rest for the arm
for sg, dn in ((1, 'doorL'), (-1, 'doorR')):
    M_ = MET if sg < 0 else METL; o = (-sg, 0, 0); X_ = lambda y: .880 - .004 * smooth(.6, .5, y)
    ZD = lambda z: -.170 + (np.asarray(z, float) + .330) * .929 # (the doors are a little shorter than they were)
    sheet(dn, M_, net(lambda u, w: (lambda y: (sg * X_(y), y, .915 - 1.085 * w))(.488 + .650 * u)), 14, 18, o); sweep(dn, [(sg * .886, 1.140, .880), (sg * .886, 1.140, -.170)], rounded(rect(.034, .026), .008, 3), VIN2, Y, dense=20); sweep(dn, [(sg * .875, 1.158, ZD(.72)), (sg * .875, 1.158, ZD(-.30))], rounded(rect(.010, .010), .003, 2), RUB, Y, dense=16)
    pn = rounded(A([(ZD(-.27), .570), (ZD(.76), .570), (ZD(.70), 1.085), (ZD(-.27), 1.085)]), .04, 5); fr = lambda p, c=0.: V3(sg * (.8755 - np.broadcast_to(c, (len(p),))), p[:, 1], p[:, 0]); po = even(pn, .03, True); n = len(po)
    for (d0, c0), (d1, c1) in zip(((0, -.002), (0, .004), (.004, .0075), (.012, .0085)), ((0, .004), (.004, .0075), (.012, .0085), (.03, .0085))): a, b = fr(inset(po, d0), c0), fr(inset(po, d1), c1); i = np.arange(n); j = (i + 1) % n; T = np.concatenate([np.stack([a[i], a[j], b[j]], 1), np.stack([a[i], b[j], b[i]], 1)]); add(dn, T, np.broadcast_to(A(o, float) + 1e-9, T.shape), VIN)
    panel(dn, VIN, lambda q: V3(sg * (.867 + .0032 * np.exp(-((((q[:, 1] - .60) / .062) % 1 - .5) / .10) ** 2) * (np.abs(q[:, 1] - .72) < .125)), q[:, 1], q[:, 0]), inset(po, .029), out=o, grid=.03, roll=.0005, lip=0, edge=.03, lines=[np.stack([lin(ZD(-.22), ZD(.66), 40), np.full(40, .60 + .062 * (k + .5) + d)], 1) for k in range(0, 4) for d in (-.008, 0, .008)]); q = inset(po, .016); q = np.concatenate([q, q[:1]]); thread(dn, fr(q, .0088), np.broadcast_to(A(o, float), (len(q), 3)))
    pad(dn, lambda us, vs: np.stack([V3(sg * (.867 - .060 * math.sin(math.pi * min(1, w * 1.0)) ** .55 * np.sin(np.pi * np.clip(us * 1.0, .02, .98)) ** .22), .962 - .075 * w + .012 * np.sin(math.pi * us) * (1 - w), ZD(.235) - .39 * us) for w in vs], 1), 20, 12, TAN2, (-sg, .6, 0), r=.008, h=.003, sides='') # arm rest
    P = A([sg * .867, .895, ZD(.345)]); lathe('crank' + dn[-1], [(.026, 0), (.025, .006), (.016, .012), (0, .013)], CHR, P, o, 26); e = P + A([-sg * .012, -.085, .055]); sweep('crank' + dn[-1], [P + A([-sg * .010, 0, 0]), (P + e) / 2 + A([-sg * .006, 0, 0]), e + A([-sg * .012, 0, 0])], rounded(rect(.016, .006), .0025, 2), CHR, o, dense=8); lathe('crank' + dn[-1], [(.004, .010), (.004, .018), (.0125, .020), (.0145, .030), (.0125, .042), (0, .046)], BAKE if sg < 0 else gen(.55, .52, .44, .4), e, o, 22)
    P = A([sg * .867, 1.022, ZD(.02)]); lathe(dn, [(.022, 0), (.021, .006), (.012, .010), (0, .011)], CHR, P, o, 24); sweep(dn, [P + A([-sg * .012, 0, 0]), P + A([-sg * .020, .004, .05]), P + A([-sg * .018, .002, .105])], rounded(rect(.018, .006), .0025, 2), CHR, o, dense=10, size=lin(.8, 1.1, 10)); lathe(dn, [(.0055, 0), (.005, .012), (.0075, .018), (.007, .032), (0, .034)], CHR, (sg * .884, 1.152, ZD(-.265)), Y, 14)
    for z, y in ((-.23, .60), (.72, .60), (.69, 1.06), (-.23, 1.06), (.25, .585)): lathe(dn, [(.0065, 0), (.006, .0015), (0, .0022)], CHR, (sg * .8680, y, ZD(z)), o, 12)
    if sg > 0: f = lambda q: V3(np.full(len(q), .8672), q[:, 1], q[:, 0]); panel(dn, TAPE, f, rounded(A([(ZD(.395), .655), (ZD(.56), .640), (ZD(.565), .692), (ZD(.40), .706)]), .002, 1), out=o, grid=.04, roll=.0004, lip=0); panel(dn, TAPE, lambda q: f(q) - X * .0004, rounded(A([(ZD(.45), .60), (ZD(.50), .598), (ZD(.507), .742), (ZD(.456), .745)]), .002, 1), out=o, grid=.04, roll=.0004, lip=0)
    # glass channel and frame, from inside
    wy = lin(1.190, 1.640, 12); ysf = lin(1.132, 1.655, 16)
    WIN = rounded(np.concatenate([A([(-.066, 1.188)]), np.stack([za(wy) - .074, wy], 1), A([(za(1.662) - .10, 1.660), (-.066, 1.660)])]), [.035] + [.02] + [0] * 10 + [.02, .045, .045], 5)
    FRM = rounded(np.concatenate([A([(-.182, 1.132)]), np.stack([za(ysf) - .006, ysf], 1), A([(za(1.69) - .03, 1.690), (-.182, 1.690)])]), [.004] + [0] * 16 + [.02, .012], 4)
    panel(dn, M_, lambda q: V3(sg * (gx(q[:, 1]) - .028), q[:, 1], q[:, 0]), FRM, [WIN], out=o, grid=.07, roll=.005, lip=.008, holelip=.010, edge=.03); VT = A([(.545, 1.192), (.515, float(np.interp(.515, (za(wy) - .074)[::-1], wy[::-1])))]); sweep(dn, V3(sg * (gx(VT[:, 1]) - .022), VT[:, 1], VT[:, 0]), rounded(rect(.016, .012), .004, 2), CHR, o); f3 = frame((sg * (gx(1.24) - .032), 1.232, .575), o, Y); box(dn, f3(A([[0, 0]]), .004)[0], (.012, .012, .030), CHR, .003)
# ================================================================ the bench
SP = A([(.262, .700), (.268, .770), (.245, .815), (.190, .832), (.090, .826), (-.040, .806), (-.160, .790), (-.245, .788)]) + A([.185, .025]); SB = A([(-.262, .800), (-.278, .860), (-.296, .960), (-.315, 1.070), (-.332, 1.170), (-.344, 1.232), (-.362, 1.258), (-.398, 1.248), (-.415, 1.200)]) + A([.185, .025])
def bench(sp, a, b, dip): return lambda us, vs: (lambda C: np.stack([V3(np.full(len(vs), a + (b - a) * u), C[:, 1] - dip * np.exp(-(((a + (b - a) * u) - .40) / .17) ** 2) * np.sin(math.pi * np.clip(vs, 0, 1)) - dip * .5 * np.exp(-(((a + (b - a) * u) + .38) / .18) ** 2) * np.sin(math.pi * vs), C[:, 0]) for u in us]))(cr(sp, vs))
Up, Fw = (0, 1, .25), (0, .3, 1)
for a, b, m, n in ((.605, .690, TAN2, 0), (-.690, -.605, TAN2, 0), (-.600, .600, TAN, 17)):
    Q, N = pad('seats', bench(SP, a, b, .016), 9 if not n else 170, 34, m, Up, r=.010, h=.008, puff=.004, f=rows(n, .0065) if n else None); Q2, N2 = pad('seats', bench(SB, a, b, 0), 9 if not n else 170, 34, m, Fw, r=.010, h=.008, puff=.004, f=rows(n, .0065) if n else None)
for s in (1, -1): # its ends, welt along the edge
    for sp, y1 in ((SP, .64), (SB, 0)): c = cr(sp, lin(0, 1, 40)); sweep('seats', V3(np.full(40, s * .6905), c[:, 1] - .003, c[:, 0]), circle(.0042, 6), TAN2, X); m = c.copy(); (sheet('seats', TAN2, lambda us, vs, c=c, s=s: np.stack([V3(np.full(40, s * .690), c[:, 1] * (1 - w) + .645 * w, c[:, 0]) for w in vs], 1), 40, 4, (s, 0, 0)) if y1 else sheet('seats', TAN2, lambda us, vs, c=c, s=s: np.stack([V3(np.full(40, s * .690), c[:, 1], c[:, 0] * (1 - w) - .230 * w) for w in vs], 1), 40, 4, (s, 0, 0)))
    for x in (.603,): c = cr(SP, lin(.05, .97, 60)); thread('seats', V3(np.full(60, s * x), c[:, 1] - .001, c[:, 0]), np.broadcast_to(Y, (60, 3)))
sheet('seats', TAN2, net(lambda u, w: (-.69 + 1.38 * u, .727 - .09 * w, .447 - .012 * w)), 20, 4, Z); sheet('seats', DRK, net(lambda u, w: (-.68 + 1.36 * u, .637 - .14 * w, .385 - .02 * w)), 4, 3, Z); sheet('seats', TAN2, net(lambda u, w: (-.69 + 1.38 * u, 1.225 - .62 * w, -.232)), 4, 4, -Z)
# tears closed with silver tape on the passenger's side
seatat = lambda x, t, o=0.: (lambda C: V3(x, C[:, 1] - .008 * np.exp(-((x + .38) / .18) ** 2) * np.sin(math.pi * t) + .0045 + o, C[:, 0]))(cr(SP, t))
# a patch of tape over a tear: two long strips side by side, one short one across the end where the first had lifted
for x0, t0, w, l, a, o0, m0 in ((-.420, .352, .198, .050, .050, .0009, gen(.212, .220, .229, .56)), (-.401, .417, .166, .049, -.015, .0012, gen(.195, .202, .212, .62))): c_, s1 = math.cos(a), math.sin(a); panel('seats', m0, lambda q: seatat(x0 + q[:, 0] * c_ - q[:, 1] * s1, np.clip(t0 + (q[:, 0] * s1 + q[:, 1] * c_) / .62, 0, 1), o0), rounded(rect(w, l), .002, 1), out=Y, grid=.012, roll=.0004, lip=0, edge=.02)
# the split in it: along the front edge of the passenger's place, the foam yellow and crumbling
t_ = lin(0, 1, 28); xs = -.27 - .25 * t_; ts = .115 + .030 * np.sin(t_ * 7) + .012 * np.sin(t_ * 23); wd = .016 * np.sin(math.pi * t_) ** .6 + .001
mid = np.concatenate([seatat(A([x]), A([t]), .0016) for x, t in zip(xs, ts)]); fwd = unit(np.concatenate([seatat(A([x]), A([min(1, t + .03)])) - seatat(A([x]), A([max(0, t - .03)])) for x, t in zip(xs, ts)]))
for a, b, h0, h1, m in ((-1, 1, .0004, .0004, gen(.28, .22, .12, .97)), (-1.55, -.9, .0002, .0042, TAN2), (1.55, .9, .0002, .0042, TAN2)):
    A_, B_ = mid + fwd * (wd * a)[:, None] + Y * h0, mid + fwd * (wd * b)[:, None] + Y * h1; i = np.arange(27); T = np.concatenate([np.stack([A_[i], A_[i + 1], B_[i + 1]], 1), np.stack([A_[i], B_[i + 1], B_[i]], 1)]); add('seats', T, np.broadcast_to(Y, T.shape), m)
# the blanket: woven stripes, thrown over the passenger's half and hanging down in front
STR = [((.60, .53, .40), .10), ((.45, .10, .07), .05), ((.60, .53, .40), .02), ((.10, .20, .24), .06), ((.62, .42, .12), .025), ((.10, .20, .24), .02), ((.60, .53, .40), .06), ((.45, .10, .07), .03), ((.07, .07, .075), .035), ((.45, .10, .07), .03), ((.60, .53, .40), .08), ((.62, .42, .12), .03), ((.10, .20, .24), .07), ((.60, .53, .40), .02), ((.10, .20, .24), .02), ((.60, .53, .40), .10), ((.45, .10, .07), .06)]
CC = np.concatenate([cr(SB, lin(.98, 0, 34)), cr(SP[::-1], lin(.02, .93, 34)), A([(.460, .745), (.467, .685), (.471, .635)])]); CL = cum(CC); wav = lambda x, t: .0165 + .004 * np.sin(x * 34 + t * 5) * np.sin(t * 9 + x * 6) + .010 * np.exp(-((x + .16 + .07 * np.sin(t * 7)) / .014) ** 2) * smooth(.4, .6, t) + .008 * np.exp(-((x + .48 + .05 * np.sin(t * 5 + 2)) / .016) ** 2) * smooth(.7, .5, t)
def blanket(us, vs): t = vs; C = np.stack([np.interp(t * CL[-1], CL, CC[:, i]) for i in (0, 1)], 1); T = unit(np.gradient(C, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); N = np.where((N @ A([.5, .6]))[:, None] < 0, -N, N); return np.stack([(lambda x, h: V3(-x, C[:, 1] + N[:, 1] * h - .012 * np.exp(-((x + .39) / .18) ** 2), C[:, 0] + N[:, 0] * h))(-.640 + .60 * u + .018 * np.sin(t * 5 + 1) + .010 * np.sin(t * 13), wav(-.640 + .60 * u, t)) for u in us])
u0 = 0; tot = sum(w for _, w in STR)
for c, w in STR: a, b = u0 / tot, (u0 + w) / tot; u0 += w; sheet('seats', ('cloth', (*c, 1)), lambda us, vs, a=a, b=b: blanket(a + (b - a) * us, vs), max(3, int(w / tot * 70) + 1), 110, Fw)
for i in range(46): # fringe
    x = -.636 + .592 * i / 45; p = blanket(A([(x + .640) / .60]), lin(0, 1, 60))[0, -1]; x = -x; tube('seats', [p, p + A([.004 * math.sin(i * 2.1), -.030, .003]), p + A([.010 * math.sin(i * 1.3), -.058, .004 + .005 * math.sin(i)])], .0016, ('cloth', (.60, .53, .40, 1)), 4, caps=False)
# lap belts nobody uses; on the dash a paper cup, the tide table and his dark glasses; folded maps
sweep('seats', cr(A([(-.02, .822, -.04), (-.04, .838, .04), (-.01, .842, .14), (.02, .840, .23), (.005, .845, .31)]), lin(0, 1, 26)), rect(.044, .0022), ('cloth', (.050, .052, .058, 1)), Y); box('seats', (.008, .850, .325), (.042, .012, .058), ('satin', (0, 0, 0, .25)), .003, turn(Y, 12))
MP = A([-.63, 1.1565, .745]); [box('fix', MP + A([.004 * i, .0025 + .0036 * i, .003 * i]), (.23, .0028, .115), gen(*(((.55, .54, .47), (.42, .50, .50), (.62, .60, .50))[i]), .8), .0008, turn(Y, 9 + i * 4)) for i in range(3)]
TT = A([-.245, 1.1735, .752]); f = frame(TT, Y, turn(Y, 166) @ -Z); turned('fix', rect(.105, .148), [(0, -.006), (0, 0)], f, gen(.72, .70, .60, .8), last=True)
for t, sz, v in (('TIDE TABLE', .014, .052), ('BISCAYNE KEYS', .0085, .033), ('1996', .012, -.052)): words('fix', t, sz, .0006, frame(f(A([[0, v]]), .0006)[0], Y, turn(Y, 166) @ -Z), gen(.035, .075, .16, .6), .0001)
for i in range(7): sweep('fix', f(A([[-.040, .012 - i * .0085], [.040, .012 - i * .0085]]), .0005), rect(.0014, .0004), gen(.20, .22, .25, .7), Y)
CP = A([-.445, 1.1655, .762]); lathe('fix', [(0, .0), (.028, .001), (.030, .006), (.0385, .092), (.0400, .095), (.0392, .098), (0, .098)], gen(.70, .68, .62, .62), CP, Y, 26); lathe('fix', [(.0325, .030), (.0360, .066)], gen(.30, .11, .06, .7), CP, Y, 26); lathe('fix', [(.0405, .097), (.0400, .103), (.031, .106), (.030, .103), (0, .103)], gen(.60, .60, .57, .4), CP, Y, 26)
SUNG = gen(.110, .115, .105, .42); WIRE = gen(.50, .42, .24, .35)
GT = turn(Y, -17); GC = A([.020, 1.1705, .752]); gp = lambda x, y, z: GC + A([x, y, z]) @ GT.T
for s in (1, -1):
    f = frame(gp(s * .034, .020, 0), GT @ A([0, .26, -.97]), GT @ A([0, 1., .26])); o = circle(.024, 20) * A([1.10, .86]) + np.where((circle(1, 20)[:, 1:] < 0), A([[s * .002, -.001]]), A([[0., 0]])); turned('fix', o, [(0, 0), (.0006, .0018), (.004, .0024)], f, SUNG); sweep('fix', np.concatenate([f(o, .0016)]), circle(.0012, 5), WIRE, Y, closed=True)
    tube('fix', cr(np.array([gp(s * .061, .032, .004), gp(s * .061, .022, .016), gp(s * .030, .002, .030), gp(-s * .050, .001, .034 + .006 * (s > 0))]), lin(0, 1, 18)), .0013, WIRE, 5)
tube('fix', cr(np.array([gp(-.010, .028, .000), gp(0, .036, -.003), gp(.010, .028, .000)]), lin(0, 1, 8)), .0013, WIRE, 5)
# ================================================================ steering wheel of 1989: 390 mm across, a matt black rim 28 mm thick, two wide spokes, a squared padded horn
R0, RA = RIM; n = 144; a = lin(0, 2 * math.pi, n + 1); k = 16
def rim_arc(i0, i1, m): # (the two places where hands have held it for thirty years are worn smooth)
    V = []
    for q in a[i0:i1 + 1]:
        o = A([math.cos(q), math.sin(q), 0]); V += [o * (R0 + math.cos(t) * RA) + Z * math.sin(t) * (RA - .0014 * max(0., math.sin(t)) * (.5 + .5 * math.sin(q * 46)) ** 2) for t in lin(0, 2 * math.pi, k + 1)[:-1]]
    put('wheel', V, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(i1 - i0) for j in range(k)], m, 60)
RIMM, WORN = gen(.150, .148, .150, .75), gen(.185, .180, .175, .46)
for i0, i1, m in ((0, 5, RIMM), (5, 15, WORN), (15, 57, RIMM), (57, 67, WORN), (67, n, RIMM)): rim_arc(i0, i1, m)
for q in (math.radians(-18), math.radians(198)): # the two spokes, wide, dished toward the hub
    c, sn = math.cos(q), math.sin(q); sweep('wheel', cr(A([(c * .050, sn * .030 - .004, .024), (c * .095, sn * .085 - .004, .024), (c * .140, sn * .140, .010), (c * (R0 - .004), sn * (R0 - .004), .001)]), lin(0, 1, 18)), rounded(rect(.066, .018), .007, 3), RIMM, Z, size=np.r_[lin(1.14, .80, 12), lin(.80, .94, 6)])
    sweep('wheel', cr(A([(c * .066, sn * .050 - .004, .0145), (c * .100, sn * .090 - .004, .0145), (c * .132, sn * .130, .003)]), lin(0, 1, 10)), rect(.022, .0016), DRK, Z) # a groove moulded into each
lathe('wheel', [(.040, .070), (.058, .058), (.062, .036), (.058, .026), (0, .026)], BLK, (0, 0, 0), Z, 40, inv=True)
hf = frame((0, -.004, 0), -Z, Y); turned('wheel', rounded(rect(.188, .096), .024, 6), [(-.004, -.030), (0, -.026), (0, -.004), (.003, .003), (.009, .0080), (.0215, .0096)], hf, BLK) # (never drawn in past the corners' own .024: the outline folds over itself and the pad shows triangles)
turned('wheel', rounded(rect(.160, .070), .016, 5), [(0, .0092), (.0012, .0082), (.0030, .0092), (.0042, .0100)], hf, BLK, last=False) # the seam round the pad
words('wheel', 'DRAYTON', .0105, .0006, frame(hf(A([[0, 0]]), .0098)[0], -Z, Y), gen(.29, .295, .30, .55), .0001, gap=1.35)
# lever of the gears on the right of the column (own frame: that of the wheel), stalk of the turning lamps on the left
LV = A(LEVER); sweep('lever', cr(A([(-.030, .004, .085), (-.080, .012, .070), (-.150, .040, .052), (-.198, .066, .040)]), lin(0, 1, 18)), circle(.0062, 9), BLK, Y); lathe('lever', [(.006, 0), (.0095, .008), (.0150, .022), (.0140, .036), (.0070, .044), (0, .045)], BAKE, (-.192, .063, .042), (-.8, .55, -.20), 22); lathe('lever', [(.0365, -.018), (.0375, -.014), (.0375, .014), (.0365, .018)], BLK, (0, 0, .085), Z, 28)
tube('stalk', cr(A([(.030, .0, .068), (.075, .014, .060), (.135, .030, .050)]), lin(0, 1, 12)), .0048, BLK, 8); lathe('stalk', [(.005, 0), (.0075, .006), (.0075, .022), (0, .026)], BAKE, (.128, .028, .051), (.9, .25, -.12), 14)
# ================================================================ inner mirror, and what hangs from it: a lure on a string
f2 = frame((0, 0, 0), -Z, Y); o = rounded(rect(.232, .062), .022, 6); turned('mirror', o, [(.016, -.020), (.004, -.014), (0, -.006), (0, .0015), (.0020, .0032), (.0036, .0026)], f2, CHR, first=True, ang=50, last=False); turned('mirror', o, [(.0036, .0026), (.0040, .0024)], f2, ('mirror', C4)); tube('mirror', cr(A([(0, .004, .020), (0, .030, .050), (0, .060, .085)]), lin(0, 1, 10)), .0052, CHR, 9)
tube('charm', [(0, 0, 0), (.0004, -.022, 0), (0, -.044, 0)], .0009, gen(.62, .57, .45, .9), 5) # a little net float of cork, its paint worn, on its line
lathe('charm', [(0, -.044), (.0052, -.046), (.0115, -.054), (.0140, -.064)], gen(.28, .055, .040, .55), (0, 0, 0), Y, 20, sharp=60); lathe('charm', [(.0140, -.064), (.0145, -.066), (.0140, -.068)], gen(.05, .06, .09, .5), (0, 0, 0), Y, 20); lathe('charm', [(.0140, -.068), (.0120, -.078), (.0055, -.087), (0, -.089)], gen(.48, .45, .36, .65), (0, 0, 0), Y, 20, sharp=60)
tube('charm', [(0, -.088, 0), (.0007, -.104, 0)], .0024, gen(.20, .11, .05, .8), 8); tube('charm', [(0, -.103, 0), (.003, -.117, .0015), (-.0015, -.129, .003)], .0009, gen(.62, .57, .45, .9), 5)
save(ROOT + '/assets-src/biscayne/cars/mule_cabin.npz')
