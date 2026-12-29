"""The old pickup ("Mule", maker Drayton, both invented): sheet metal, chassis, wheels and what lies in the bed, built from nothing. A full-size regular cab with the eight-foot bed, as they were made about 1989.
No real maker's face, badge or lettering.
    heavy.sh blender blender -b --factory-startup --python-exit-code 3 --python body.py      -> assets-src/biscayne/cars/mule_body.npz, then pack.py
Measures: 5.40 m long, 2.00 m wide without mirrors, roof 1.79 m, axles 3.36 m apart at z = +-1.68, tyres 235/75R15 (.365 m).
Every side panel is cut from ONE surface, flank(side, z, y): that is why a reflection runs straight from lamp to lamp."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import shape as s_; from shape import *
bpy.ops.wm.read_factory_settings(use_empty=True); ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), *['..'] * 5))
ZF, ZR, R, TW = 1.68, -1.68, .365, .235
NOSE, TAIL = 2.455, -2.735 # the face of the nose, the face of the tail
HX = .876 # half the hood
# materials. painted sheet: (rust, bare, own tone) on top of the patina picture. 'paint2' is the wing from the junk yard. steel with paint on it ('texpaint'): colour + how rusty. chrome, satin: a = how pitted
pa = lambda r=0., b=0., t=0.: ('paint', (r, b, t, 1)); PA = pa(); CR = ('paint2', (0, 0, 0, 1))
chrome = lambda w=.45: ('chrome', (0, 0, 0, w)); satin = lambda w=.6: ('satin', (0, 0, 0, w)); steel = lambda c, w=.5: ('texpaint', (*c, w)); gen = lambda r, g, b, ro=.6: ('gen', (r, g, b, ro)); genm = lambda r, g, b, ro=.4: ('genm', (r, g, b, ro))
RUB, UND, BLK = ('rubber', (0, 0, 0, 1)), ('under', (0, 0, 0, 1)), gen(.032, .032, .033, .55); FRAME = steel((.085, .078, .070), .66); RUSTY = steel((.20, .14, .10), 1.)
GL, PLA = ('glass', (0, 0, 0, 1)), ('plastic', (0, 0, 0, 1))
V3 = lambda *a: np.stack(np.broadcast_arrays(*[np.asarray(x, float) for x in a]), -1)
mark = lambda part='body': len(PARTS.get(part, []))
def gsheet(part, m, fn, nu, nv, out, **k): sheet(part, m, lambda u, v: fn(*np.meshgrid(u, v, indexing='ij')), nu, nv, out, **k) # (fn gets the whole net)
def warp(part, k0, f): # what was put into `part` since k0 goes somewhere else
    L = PARTS[part]
    for i in range(k0, len(L)):
        P, N, *r = L[i]; Q = f(P.reshape(-1, 3).astype(float)).reshape(P.shape); a = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); b = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); M = (unit(a) - unit(b)) * (np.linalg.norm(b, axis=1) > 2e-6)[:, None]; L[i] = (Q.astype(np.float32), unit(N + M[:, None]).astype(np.float32), *r)
def loose(k0, n): # a piece that comes off in a crash (cars/doors.ts: splitParts)
    L = PARTS['body']
    for i in range(k0, len(L)): L[i] = (*L[i][:5], L[i][5] + 16 * n)
round_ = lambda t: 1 - np.sqrt(1 - np.clip(t, 0, 1) ** 2 * .999)
# ================================================================ the one surface of the flanks
_k = A([(.36, .900), (.47, .952), (.52, .976), (.60, .9865), (.662, .9895), (.668, .9885), (.678, .9950), (.70, .9958), (.78, .9978), (.86, .9992), (.897, 1.0005), (.903, .9990), (1.02, .9900), (1.09, .9815), (1.13, .9730), (1.165, .9645), (1.20, .9530), (1.26, .935)])
_yy = np.arange(.30, 1.40, .001); _xx = np.interp(_yy, _k[:, 0], _k[:, 1])
for _ in range(2): _xx = np.convolve(np.pad(_xx, 2, mode='edge'), np.ones(5) / 5, mode='valid')
X0 = lambda y: np.interp(y, _yy, _xx)
def arch(zc, hw, top, rad=.19):
    """the edge of a wheel opening, from its rear foot over to its front foot: (z, y)"""
    p = A([(zc - hw, .30), (zc - hw, .50), (zc - hw * .80, top - .025), (zc - hw * .42, top), (zc + hw * .42, top), (zc + hw * .80, top - .025), (zc + hw, .50), (zc + hw, .30)]); q = rounded(p, [0, .12, .09, .09, .09, .09, .12, 0], 9); return q
ARCHF, ARCHR = arch(ZF, .465, .802), arch(ZR, .495, .822)
def seg_dist(line, q):
    a, b = line[:-1], line[1:]; d = b - a; t = np.clip(((q[:, None] - a[None]) * d[None]).sum(-1) / np.maximum((d * d).sum(-1), 1e-12), 0, 1); return np.linalg.norm(q[:, None] - (a[None] + t[..., None] * d[None]), axis=-1).min(1)
def lip_of(z, y):
    """the rolled lip of the arches: 30 mm of sheet turned outward"""
    q = np.stack([z, y], 1); o = np.zeros(len(z))
    for line in (ARCHF, ARCHR):
        k = (np.abs(z - line[:, 0].mean()) < .62) & (y < .92)
        if k.any(): d = seg_dist(line, q[k]); o[k] += .0105 * smooth(.040, .027, d) - .0022 * np.exp(-((d - .045) / .006) ** 2)
    return o
def dents(sg, z, y):
    o = np.zeros(len(z))
    def fist(zc, yc, rz, ry, d, a=0.):
        u, v = (z - zc) / rz, (y - yc) / ry; h = np.arctan2(v, u); q = np.sqrt(u * u + v * v + a * u * v) * (1 + .14 * np.sin(2 * h + zc * 9) + .10 * np.sin(3 * h + yc * 17)); return -d * (np.clip(1 - q * q, 0, 1) ** 1.7) + .08 * d * np.exp(-((q - 1.1) / .2) ** 2)
    if sg > 0: o += fist(.27, .795, .105, .085, .016, .5) + fist(-2.34, .87, .17, .09, .008, -.4)
    else:
        # somebody's post, dragged along the right side of the bed: 1.1 m long, 12 mm deep
        yc = 1.000 + .040 * smooth(-1.1, -2.25, z) + .006 * np.sin(z * 11); w = smooth(-2.36, -2.14, z) * smooth(-1.06, -1.34, z); o += -.012 * w * np.exp(-(np.abs(y - yc) / .021) ** 1.35) + .0022 * w * np.exp(-((y - yc - .042) / .014) ** 2)
        o += fist(.42, .74, .12, .09, .005)
    return o
def flankx(sg, z, y):
    x = X0(y) - .030 * smooth(2.02, 2.47, z) - .008 * smooth(-2.30, -2.74, z) - .046 * round_((z - NOSE + .052) / .052) - .022 * round_((TAIL + .030 - z) / .030)
    return x + lip_of(z, y) * smooth(1.0, .9, y) + dents(sg, z, y)
def turnover(sg, z, T, r):
    """where the side begins to roll over to the top at height T: (height there, the lean it already has, rad)"""
    y0 = T - r * .8
    for _ in range(3): a0 = np.clip(np.arctan(-(flankx(sg, z, y0) - flankx(sg, z, y0 - .012)) / .012), 0, .8); y0 = T - r * (1 - np.sin(a0))
    return y0, a0
def flank(sg, yt=None, r=.025, sink=0.):
    """S(z, s): s = height as far as the shoulder, then along it (radius r, tangent to the side) and inward over the top at height yt(z)"""
    def S(q):
        z, s = q[:, 0], q[:, 1]
        if yt is None: y, x = s, flankx(sg, z, s) - sink
        else:
            T = yt(z); y0, a0 = turnover(sg, z, T, r); a = np.clip(a0 + (s - y0) / r, a0, math.pi / 2); over = np.maximum(s - y0 - r * (math.pi / 2 - a0), 0); low = np.minimum(s, y0); side_ = s <= y0
            y = np.where(side_, s, y0 + r * (np.sin(a) - np.sin(a0))); x = flankx(sg, z, low) - np.where(side_, 0, r * (np.cos(a0) - np.cos(a))) - over - sink
        return np.stack([sg * x, y, z], 1)
    return S
outx = lambda sg: (lambda P: V3(np.full(len(P), sg * 1.), np.where(P[:, 1] > 1.12, 2.5, 0), np.zeros(len(P))))
def s_end(yt, r, z, x): # (the parameter s at which the top has come in to x)
    y0, a0 = turnover(1, z, yt(z), r); return y0 + r * (math.pi / 2 - a0) + (flankx(1, z, y0) - r * np.cos(a0) - x)
def rows(z0, z1, ys, step=.045): n = max(3, int(abs(z1 - z0) / step)); return [np.stack([lin(z0, z1, n), np.full(n, y)], 1) for y in ys]
CREASE = (.660, .666, .672, .679, .688, .884, .893, .900, .907, .916)
SY = (.515, .545, .580, .620, .650, .662, .668, .673, .680, .690, .715, .750, .785, .820, .855, .878, .888, .896, .900, .904, .912, .925, .950, .980, 1.010, 1.040, 1.070, 1.095, 1.115, 1.140, 1.160, 1.172)
def net(z0, z1, extra=(), yt=None, r=.025, ys=SY, step=.046):
    """rows of points that all stand on the same upright stations, so that the triangles come in like pairs along the whole panel: a reflection does not wander between them"""
    a, b = min(z0, z1), max(z0, z1); zs = lin(a, b, max(3, int((b - a) / step) + 1)); extra = A([e for e in extra if a < e < b]); zs = np.sort(np.concatenate([zs[(np.abs(zs[:, None] - extra[None]) > .012).all(1)] if len(extra) else zs, extra]))
    y0, a0 = (np.full(len(zs), 9.), None) if yt is None else turnover(1, zs, yt(zs), r); out = []
    for y in ys:
        k = y < y0 - .009
        for run in np.split(np.flatnonzero(k), np.flatnonzero(np.diff(np.flatnonzero(k)) > 1) + 1):
            if len(run) > 1: out.append(np.stack([zs[run], np.full(len(run), y)], 1))
    if yt is not None:
        arc_ = r * (math.pi / 2 - a0); end = s_end(yt, r, zs, 0.) if False else None
        for f, d in ((0, 0), (.25, 0), (.5, 0), (.75, 0), (1, 0), (1, .016), (1, .034), (1, .056)): out.append(np.stack([zs, y0 + arc_ * f + d], 1))
    return out
def clear_of(line, ys=(.668, .900), d=.013): k = np.ones(len(line), bool); [k.__iand__(np.abs(line[:, 1] - y) > d) for y in ys]; return line[k]
def offs(line, ds, zc):
    """the arch's edge again, `d` farther out: the net follows the lip"""
    P = even(line, .03); T = unit(np.gradient(P, axis=0)); n = np.stack([-T[:, 1], T[:, 0]], 1); n *= np.sign((n * (P - A([zc, .45]))).sum(1, keepdims=True) + 1e-9); return [clear_of((P + n * d)[(P + n * d)[:, 1] > .49]) for d in ds]
def dentnet(z, y, rz, ry): return [clear_of(np.stack([z + rz * r * np.cos(t), y + ry * r * np.sin(t)], 1)) for r in (.3, .65, .95, 1.15) for t in [lin(0, 6.283, int(8 + 18 * r))[:-1]]]
ends = lambda zs, y0, y1: [clear_of(np.stack([np.full(int((y1 - y0) / .03), z), lin(y0, y1, int((y1 - y0) / .03))], 1)) for z in zs]
CREASEW = (.900, .668)
# ================================================================ heights of the hood and of the tops of the wings
Yh = lambda z: 1.182 - .046 * np.clip((np.asarray(z, float) - .98) / 1.45, 0, 1) ** 1.35
Yw = lambda z: Yh(z) - .034 * round_((z - NOSE + .060) / .060)
def hood(q):
    x, z = q[:, 0], q[:, 1]; a = np.abs(x); y = Yh(z) + .012 * np.clip(1 - (a / HX) ** 2, 0, 1) + .016 * smooth(.50, .385, a) * smooth(NOSE - .03, NOSE - .40, z) - .034 * round_((z - NOSE + .060) / .060); return np.stack([x, y, z], 1)
zz = lin(.993, NOSE - .006, 50); hx = HX - .0017 * (1 + np.sin(zz * 4.3 + .6))
ho = np.concatenate([np.stack([-hx[::-1], zz[::-1]], 1), np.stack([hx, zz], 1)]); ho = rounded(ho, [.012 if i in (0, 49, 50, 99) else 0 for i in range(100)], 4)
colz = lambda xs, a, b: [np.stack([np.full(34, x), lin(a, b, 34)], 1) for x in xs]
panel('body', PA, hood, ho, out=Y, grid=.05, roll=.005, lip=.026, edge=.022, lines=colz([s * v for s in (1, -1) for v in (.385, .415, .443, .471, .500)], 1.01, NOSE - .09) + [np.stack([lin(-.84, .84, 56), np.full(56, z)], 1) for z in (NOSE - .060, NOSE - .040, NOSE - .025, NOSE - .014, NOSE - .007)], inner=UND[0])
# ================================================================ front wings. The right one is from a junk yard
for sg in (1, -1):
    m = PA if sg > 0 else CR; arc = ARCHF[(ARCHF[:, 1] >= .468)]
    bottom = A([(.936, .470), (ZF - .465, .470)]); up = arc[1:-1]; front = A([(ZF + .465, .490), (2.30, .530), (2.385, .600), (2.40, .690), (NOSE - .004, .706), (NOSE - .004, .858), (2.318, .860), (2.318, 1.036), (NOSE - .004, 1.038)])
    zt = lin(NOSE - .004, .936, 48); top = np.stack([zt, s_end(Yw, .026, zt, HX + .0075)], 1)
    panel('body', m, flank(sg, Yw, .026), np.concatenate([bottom, up, front, top]), out=outx(sg), grid=9, roll=.0045, lip=.022, edge=.018,
          lines=net(.946, NOSE - .012, [NOSE - d for d in (.060, .045, .030, .018)], Yw, .026) + offs(ARCHF, (.014, .027, .033, .040, .052), ZF))
# ---------------- cowl sides between wing and door, above the belt
# ================================================================ doors, up to the belt
Yd = lambda z: np.full_like(np.asarray(z, float), 1.130)
for sg in (1, -1):
    d = 1 if sg > 0 else 2; zt = lin(-.182, .929, 34); top = np.stack([zt, s_end(Yd, .014, zt, .940)], 1)
    ol = rounded(np.concatenate([A([(.929, .505), (-.182, .505)]), top[:1] * [1, 0] + [0, 1.10], top, top[-1:] * [1, 0] + [0, 1.10]]), [.035, .035] + [0] * 36, 6)
    panel('body', PA, flank(sg, Yd, .014), ol, out=outx(sg), grid=9, roll=.0045, lip=.020, edge=.018, door=d,
          lines=net(-.170, .915, (), Yd, .014) + (dentnet(.27, .795, .105, .085) if sg > 0 else dentnet(.42, .74, .12, .09)))
    # the cab's corner behind the door, and the sill below the door
    zt = lin(-.232, -.188, 5); panel('body', PA, flank(sg), np.concatenate([A([(-.232, .470), (-.188, .470)]), np.stack([zt[::-1], np.full(5, 1.130)], 1)]), out=outx(sg), grid=9, roll=.0035, lip=.016, edge=.016, lines=net(-.229, -.191, step=.018))
    panel('body', pa(.10), flank(sg), A([(-.183, .448), (.930, .448), (.930, .499), (-.183, .499)]), out=outx(sg), grid=.04, roll=.004, lip=.030, edge=.02)
# ================================================================ the bed's sides, with the rails on top
Yr = lambda z: np.full_like(np.asarray(z, float), 1.200)
BZ0 = -.296
for sg in (1, -1):
    arc = ARCHR[(ARCHR[:, 1] >= .468)][1:-1]
    bottom = A([(TAIL, .530), (ZR - .495, .500)]); up = arc; front = A([(ZR + .495, .470), (BZ0, .470)])
    zt = lin(BZ0, TAIL, 56); top = np.stack([zt, s_end(Yr, .022, zt, .868)], 1)
    holes = []
    for zc in (-.52, -1.40, -2.50): a, b = s_end(Yr, .022, A([zc]), .930)[0], s_end(Yr, .022, A([zc]), .890)[0]; holes.append(rounded(A([(zc - .046, a), (zc + .046, a), (zc + .046, b), (zc - .046, b)]), .008, 3))
    panel('body', PA, flank(sg, Yr, .022), np.concatenate([bottom, up, front, top]), holes, out=outx(sg), grid=9, roll=.0045, lip=.024, holelip=.03, edge=.018,
          lines=net(TAIL + .012, -.306, [TAIL + d for d in (.030, .020)], Yr, .022) + offs(ARCHR, (.014, .027, .033, .040, .052), ZR) + (dentnet(-2.34, .87, .17, .09) if sg > 0 else rows(-1.08, -2.34, (.968, .990, 1.004, 1.020, 1.028), .035)))
    for zc in (-.52, -1.40, -2.50): box('body', (sg * .910, 1.150, zc), (.055, .012, .11), UND, .001)
# ================================================================ the face: a flat upright front with two long lamps and our own grille
def face(q, o=0.): x, y = q[:, 0], q[:, 1]; return np.stack([x, y, NOSE + .007 * np.clip(1 - (x / .93) ** 2, 0, 1) - .012 * smooth(1.085, 1.115, y) + o], 1)
FX = .9215
topx = lin(FX, -FX, 40); topy = hood(np.stack([np.clip(topx, -HX, HX), np.full(40, NOSE - .006)], 1))[:, 1] - .0085
outline = np.concatenate([A([(-FX, .700), (FX, .700), (FX, .857), (.851, .857), (.851, 1.038), (FX, 1.038)]), np.stack([topx, topy], 1), A([(-FX, 1.038), (-.851, 1.038), (-.851, .857), (-FX, .857)])])
lamp = lambda s: rounded(A([(s * .692 - .146, .862), (s * .692 + .146, .862), (s * .692 + .146, 1.030), (s * .692 - .146, 1.030)]), .016, 4)
GR = rounded(A([(-.522, .832), (.522, .832), (.522, 1.060), (-.522, 1.060)]), .022, 5)
panel('body', PA, face, outline, [GR, lamp(1), lamp(-1)], out=Z, grid=.04, roll=.005, lip=.014, holelip=.055, edge=.018, lines=rows(-.90, .90, (.709, .718, .800, .807, 1.084, 1.094), .03) + [even(inset(h if area(h) > 0 else h[::-1], -d), .016, True) for h in (GR, lamp(1), lamp(-1)) for d in (.008, .019)]) # (two rows of points close round every opening: the shade under the mouldings stays under them)
for s in (1, -1):
    cx = s * .692; hw, hh, cy = .140, .078, .946
    # bezel, bowl, bulb, fluted lens. The left lens has gone yellow (so has what lies behind it)
    ring = even(rounded(A([(cx - .143, .866), (cx + .143, .866), (cx + .143, 1.026), (cx - .143, 1.026)]), .014, 4), .02, True)
    sweep('body', face(ring, .0015), rounded(rect(.010, .012), .0035, 3), chrome(.55 if s > 0 else .72), Z, closed=True)
    def bowl(u, v, cx=cx): a, b = 2 * u - 1, 2 * v - 1; return V3(cx + hw * a, cy + hh * b, NOSE - .012 - .050 * np.clip(1 - np.abs(a) ** 2.4, 0, 1) ** .5 * np.clip(1 - np.abs(b) ** 2.4, 0, 1) ** .5 + .0017 * np.abs(np.sin(u * math.pi * 19)) * np.clip(2.2 * (1 - np.abs(a) ** 6), 0, 1) - .0012 * np.clip(1 - np.abs(b - .12) / .06, 0, 1))
    gsheet('body', ('reflector', (0, 0, 0, 1)), bowl, 114, 30, Z)
    sweep('body', face(ring, -.012), rounded(rect(.006, .012), .001, 1), genm(.42, .405, .33, .52) if s > 0 else genm(.45, .45, .44, .4), Z, closed=True)
    lathe('body', [(.021, -.0625), (.018, -.056), (.010, -.052), (0, -.051)], ('low', (0, 0, 0, 1)), (cx, cy, NOSE), Z, 24)
    def lens(u, v, cx=cx): a, b = 2 * u - 1, 2 * v - 1; return V3(cx + (hw - .003) * a, cy + (hh - .002) * b, NOSE - .004 + .012 * (1 - a ** 4) * (1 - b ** 4) + .0011 * np.sin(u * 78.5) ** 2 * (np.abs(b) < .9))
    gsheet('body', ('clear', (0, 0, 0, 1)), lens, 101, 12, Z)
    # the corner lamp, amber, round the corner of the nose
    path = cr(A([(.854, NOSE + .0075), (.888, NOSE + .0070), (.916, NOSE + .0035), (.935, NOSE - .008), (.9485, NOSE - .026), (.9575, NOSE - .050), (.9665, NOSE - .080), (.9735, NOSE - .112), (.9775, NOSE - .139)]), lin(0, 1, 40))
    def corner(u, v, s=s, path=path):
        i = u * (len(path) - 1); px, pz = np.interp(i, np.arange(len(path)), path[:, 0]), np.interp(i, np.arange(len(path)), path[:, 1]); tx, tz = np.gradient(path[:, 0]), np.gradient(path[:, 1]); n = unit(np.stack([-tz, tx], 1)); nx, nz = np.interp(i, np.arange(len(path)), n[:, 0]), np.interp(i, np.arange(len(path)), n[:, 1])
        bulge = .0055 * np.clip(1 - np.abs(2 * v - 1) ** 6, 0, 1) * np.clip(1 - np.abs(2 * u - 1) ** 14, 0, 1) + .0009 * np.sin(v * 47) ** 2 - .002; return V3(s * (px + nx * bulge), .860 + .175 * v, pz + nz * bulge)
    gsheet('body', ('left' if s > 0 else 'right', (0, 0, 0, 1)), corner, 60, 24, lambda P, s=s: V3(np.full(P.shape[:2], s * .7), np.zeros(P.shape[:2]), np.full(P.shape[:2], .7)))
    for y in (.8615, 1.0345): sweep('body', V3(s * path[:, 0], np.full(len(path), y), path[:, 1]), rounded(rect(.010, .006), .002, 2), satin(.75), Y)
    sweep('body', V3(np.full(10, s * .855), lin(.862, 1.034, 10), np.full(10, NOSE + .006)), rounded(rect(.008, .008), .002, 2), satin(.75), Z)
# ---------------- the grille: a painted bar round it, a dark mesh, five thin upright bars (one broken)
rim = even(rounded(A([(-.515, .839), (.515, .839), (.515, 1.053), (-.515, 1.053)]), .020, 5), .025, True)
sweep('body', face(rim, .004), rounded(rect(.026, .022), .009, 3), pa(.06), Z, closed=True)
gsheet('body', UND, lambda u, v: V3(-.54 + 1.08 * u, .81 + .27 * v, np.full(u.shape, NOSE - .11)), 6, 4, Z)
MSH = gen(.040, .040, .042, .45) # (black enamel with salt on it: the mesh is seen, not a hole)
for y in lin(.852, 1.040, 9): box('body', (0, y, NOSE - .074), (1.03, .0040, .008), MSH, 0)
for x in lin(-.50, .50, 41): box('body', (x, .946, NOSE - .080), (.0034, .21, .006), MSH, 0)
ARG = gen(.27, .27, .26, .62) # silver paint on plastic, gone chalky: black bars before a black mesh were one dark hole from ten metres
for i, x in enumerate((-.342, -.171, 0, .171, .342)):
    k0 = mark()
    if i == 1: # broken off: a stub from above, the piece below leaning
        box('body', (x, 1.018, NOSE - .030), (.024, .070, .026), ARG, .006); k0 = mark(); box('body', (x, .885, NOSE - .032), (.023, .095, .024), ARG, .006, turn(Z, -13))
    else: box('body', (x, .946, NOSE - .022), (.030, .214, .028), ARG, .008)
for y in (.893, .946, .999): box('body', (0 if y > .9 else .09, y, NOSE - .034), (1.03 if y > .9 else .85, .015, .016), ARG, .004) # three long bars behind the upright ones; the lowest has lost its end
# below the grille and the lamps: the pressed lip over the bumper, then the valance under it
panel('body', pa(.16), lambda q: np.stack([q[:, 0], q[:, 1], NOSE - .050 - .075 * smooth(.50, .38, q[:, 1]) - .095 * smooth(.66, .93, np.abs(q[:, 0])) ** 2], 1), rounded(A([(-.74, .385), (.74, .385), (.93, .56), (.93, .71), (-.93, .71), (-.93, .56)]), .04, 4),
      [rounded(A([(s * .42 - .15, .405), (s * .42 + .15, .405), (s * .42 + .16, .470), (s * .42 - .16, .470)]), .025, 4) for s in (1, -1)], out=Z, grid=.05, roll=.004, lip=.012, holelip=.02)
for s in (1, -1): box('body', (s * .42, .437, NOSE - .20), (.36, .11, .02), UND, 0)
# ================================================================ cab above the belt
gx = lambda y: .953 - .165 * (np.asarray(y, float) - 1.13) - .075 * (np.asarray(y, float) - 1.13) ** 2
za = lambda y: .930 - 1.085 * (np.asarray(y, float) - 1.13) - .06 * np.sin(np.clip((np.asarray(y, float) - 1.13) / .57, 0, 1) * math.pi) * -.5 # the door frame's front edge
side = lambda sg, o=0.: (lambda q: np.stack([sg * (gx(q[:, 1]) + o), q[:, 1], q[:, 0]], 1))
YT = 1.7045
ysf = lin(1.132, 1.655, 16)
FR = np.concatenate([A([(-.182, 1.132)]), np.stack([za(ysf), ysf], 1), A([(za(1.69) - .02, 1.690), (za(1.70) - .05, YT), (-.182, YT)])])
FR = rounded(FR, [.004] + [0] * 16 + [.02, .02, .012], 4)
wy = lin(1.190, 1.640, 12)
WIN = np.concatenate([A([(-.066, 1.188)]), np.stack([za(wy) - .074, wy], 1), A([(za(1.662) - .10, 1.660), (-.066, 1.660)])])
WIN = rounded(WIN, [.035] + [.02] + [0] * 10 + [.02, .045, .045], 5)
for sg in (1, -1):
    d = 1 if sg > 0 else 2; O = A([sg, 0, 0.])
    panel('body', PA, side(sg, .004), FR, [WIN], out=O, grid=.04, roll=.005, lip=.022, holelip=.014, edge=.018, door=d)
    L = lambda P, o=0., sg=sg: side(sg, o)(A(P, float))
    W_ = WIN if area(WIN) > 0 else WIN[::-1]
    sweep('body', L(even(inset(W_, .004), .03, True), -.008), rounded(rect(.012, .016), .004, 2), RUB, O, closed=True, door=d) # rubber in the frame
    VZ = .530; VT = A([(VZ, 1.196), (VZ - .02, 1.425)]); VT = A([(VZ + .015, 1.192), (VZ - .015, float(np.interp(VZ - .015, (za(wy) - .074)[::-1], wy[::-1])))]) # the bar of the little window that turns
    sweep('body', L(even(VT, .05), -.008), rounded(rect(.020, .018), .005, 2), satin(.7), O, door=d)
    tri = A([(VZ + .032, 1.212), (za(1.215) - .091, 1.212), (VZ + .002, float(np.interp(VZ + .002, (za(wy) - .092)[::-1], wy[::-1])))]); sweep('body', L(even(rounded(tri, .016, 4), .025, True), -.010), rounded(rect(.010, .010), .003, 2), satin(.7), O, closed=True, door=d)
    gl = inset(W_, -.004)
    panel('body', GL, side(sg, -.012), gl, out=O, grid=.12, roll=.001, lip=0, edge=.08, door=d)
    sweep('body', [(sg * .958, 1.1335, .915), (sg * .958, 1.1335, -.176)], rounded(rect(.014, .010), .003, 2), RUB, Y, dense=20, door=d) # the felt at the belt
    # behind the door: the cab's rear pillar
    panel('body', PA, side(sg, .002), A([(-.232, 1.130), (-.188, 1.130), (-.188, YT), (-.232, YT)]), out=O, grid=.03, roll=.0035, lip=.016, edge=.02)
# ---------------- windscreen
def screen(u, v, o=0.):
    u, v = np.asarray(u, float), np.asarray(v, float); hw = .806 - .072 * v; x = u * hw; y = 1.172 + .530 * v - .012 * u * u * (1 - v) - .020 * u * u * v; z = .922 - .645 * v - .085 * np.abs(u) ** 2.2 * (1 - .30 * v) + .014 * np.sin(np.clip(v, 0, 1) * math.pi); return np.stack([x, y + .76 * o, z + .65 * o], -1)
wsS = lambda q: screen(q[:, 0], q[:, 1]); g_uv = rounded(A([(-.985, .018), (.985, .018), (.978, .978), (-.978, .978)]) * [.76, .84], .06, 7)
panel('body', GL, lambda q: screen(q[:, 0] / .76, q[:, 1] / .84), g_uv, out=Z, grid=.055, roll=.001, lip=0, edge=.03)
rimw = inset(even(g_uv, .03, True), -.003); ws = lambda p, o=0.: screen(p[:, 0] / .76, p[:, 1] / .84, o)
sweep('body', ws(rimw), rounded(rect(.034, .016), .006, 3), RUB, A([0, .76, .65]), closed=True); sweep('body', ws(inset(rimw, -.004), .0085), rounded(rect(.008, .005), .002, 2), satin(.68), A([0, .76, .65]), closed=True)
for sg in (1, -1): # front pillars: from the glass's rubber to the door's frame
    def pil(u, v, sg=sg):
        y = 1.150 + .560 * u; vv = np.clip((y - 1.155) / .535, 0, 1.02); a = screen(np.full(u.shape, 1.022), vv, .002); a[..., 1] = y
        b = V3(gx(y) + .004, y, za(y) + .004); a = a + (b - a) * 0; return (a * (1 - v[..., None]) + b * v[..., None] + A([.55, .25, .55]) * (.020 * np.sin(math.pi * v) ** .8)[..., None]) * A([sg, 1, 1])
    gsheet('body', PA, pil, 30, 10, A([sg * .7, .2, .6]))
    gsheet('body', PA, lambda u, v, sg=sg: pil(u, np.ones(u.shape), sg) + V3(-sg * .030 * v, 0 * u, -.004 * v), 30, 3, A([0, 0, -1.]))
# ---------------- cowl: the panel under the wipers, its slots
xc = lin(-.868, .868, 60); foot = lambda x: screen(np.clip(x / .80, -1.06, 1.06), np.zeros(len(x)))
def cowl(q): x, z = q[:, 0], q[:, 1]; a = np.clip(np.abs(x) / .80, 0, 1.06); edge = .922 - .085 * a ** 2.2; t = np.clip((z - edge) / np.maximum(.990 - edge, .02), 0, 1); return np.stack([x, (1.165 - .010 * a ** 2) * (1 - t) + (1.176 + .006 * np.clip(1 - (x / HX) ** 2, 0, 1)) * t + .004 * np.sin(t * math.pi), z], 1)
fz = .922 - .085 * np.clip(np.abs(xc) / .80, 0, 1.06) ** 2.2 - .010
slots = [rounded(A([(x - .038, .951), (x + .038, .951), (x + .038, .961), (x - .038, .961)]), .0045, 3) for x in [s * v for s in (1, -1) for v in (.14, .235, .33, .425, .52)]]
panel('body', pa(.12), cowl, np.concatenate([np.stack([xc, fz], 1), A([(.868, .986), (-.868, .986)])]), slots, out=Y, grid=.035, roll=.003, lip=.014, holelip=.008); box('body', (0, 1.135, .955), (1.20, .004, .05), UND, 0)
for x in (.46, -.08): lathe('body', [(.019, 0), (.018, .010), (.011, .018), (0, .019)], BLK, (x, 1.170, .930), (0, 1, .3), 16)
# ---------------- back of the cab, its corners rounded, the window in it
def backline(y): # seen from above, from the left door to the right one
    W = float(flankx(1, A([-.23]), A([y]))[0]) if y < 1.135 else float(gx(y) + .002); r = .048; p = [(W, -.228), (W, -.235)] + [(W - r + r * math.cos(a), -.262 + r - r * math.sin(a)) for a in lin(.45, math.pi / 2, 9)] + [(W * f, -.262) for f in (.80, .55, .28, 0)]; return A(p + [(-x, z) for x, z in p[:-1]][::-1])
_ys = lin(.60, 1.72, 90); _bk = [backline(y) for y in _ys]; BT = cum(_bk[60])[-1]; _bt = cum(_bk[60]) / BT
BKX = np.stack([np.interp(lin(0, 1, 240), _bt, b[:, 0]) for b in _bk]); BKZ = np.interp(lin(0, 1, 240), _bt, _bk[60][:, 1])
def rear(q, o=0.):
    t, y = q[:, 0] / BT, q[:, 1]; i = np.clip((y - .60) / 1.12 * 89, 0, 88.999); k = i.astype(int); f = i - k; j = np.clip(t * 239, 0, 238.999); a = j.astype(int); g = j - a
    x = (BKX[k, a] * (1 - g) + BKX[k, a + 1] * g) * (1 - f) + (BKX[k + 1, a] * (1 - g) + BKX[k + 1, a + 1] * g) * f; z = np.interp(t, lin(0, 1, 240), BKZ); return np.stack([x, y, z + o], 1)
rout = lambda P: np.stack([np.sign(P[:, 0]) * smooth(.82, .92, np.abs(P[:, 0]) + .2 * np.maximum(P[:, 1] - 1.13, 0)), np.zeros(len(P)), -1.3 * smooth(-.214, -.245, P[:, 2])], 1)
bm_ = BT / 2; RW = rounded(A([(bm_ - .635, 1.245), (bm_ + .635, 1.245), (bm_ + .615, 1.625), (bm_ - .615, 1.625)]), .055, 8)
cols = [np.stack([np.full(24, t), lin(.66, 1.70, 24)], 1) for t in [bm_ * f for f in (.012, .028, .045, .063, .085, .11)] + [BT - bm_ * f for f in (.012, .028, .045, .063, .085, .11)]]
panel('body', PA, rear, A([(0, .640), (BT, .640), (BT, YT), (0, YT)]), [RW], out=rout, grid=.05, roll=.004, lip=.016, holelip=.012, edge=.02, lines=cols + [np.stack([lin(.02, BT - .02, 40), np.full(40, y)], 1) for y in (1.14, 1.19, 1.66)])
rw = even(inset(RW, -.003), .03, True); sweep('body', rear(rw), rounded(rect(.028, .016), .006, 3), RUB, -Z, closed=True); panel('body', GL, lambda q: rear(q, .006), RW, out=-Z, grid=.1, roll=.001, lip=0, edge=.04)
for t in (bm_ - .215, bm_ + .215): sweep('body', rear(np.stack([np.full(8, t), lin(1.25, 1.62, 8)], 1), -.001), rounded(rect(.018, .010), .003, 2), satin(.66), -Z) # the sliding panes' bars
sweep('body', rear(np.stack([lin(bm_ - .625, bm_ + .625, 30), np.full(30, 1.249)], 1), -.003), rounded(rect(.010, .012), .003, 2), satin(.7), -Z)
for t, y, r_, c in ((bm_ + .50, 1.325, .042, (.60, .63, .62)), (bm_ + .41, 1.305, .030, (.55, .40, .28))): # stickers the sun has eaten
    f = lambda q, t=t, y=y: rear(q + A([t, y]), -.002); panel('body', gen(*c, .6), f, circle(r_, 24), out=-Z, grid=.05, roll=.0003, lip=0); panel('body', gen(*(.8 * A(c) + .12), .6), lambda q, f=f: f(q) - Z * .0004, circle(r_ * .62, 20), out=-Z, grid=.05, roll=.0003, lip=0)
# ---------------- roof, with its drip rails
HWR, RB = .846, -.262
RZF = lambda x: .292 - .070 * (np.abs(x) / HWR) ** 2.2
def roof(q):
    x, z = q[:, 0], q[:, 1]; dx, f, b = HWR - np.abs(x), RZF(x) - z, z - RB; r = .150; dz = np.minimum(f, b); d = np.clip(r - np.hypot(np.maximum(r - dx, 0), np.maximum(r - dz, 0)), 0, r) / r
    y = 1.699 + .070 * np.sin(d * math.pi / 2) ** .92 + .022 * np.clip(1 - (x / HWR) ** 2, 0, 1) * np.clip(1 - ((z - .01) / .42) ** 2, 0, 1) * d; return np.stack([x, y, z], 1)
xr = lin(-HWR, HWR, 52); outl = rounded(np.concatenate([np.stack([xr, RZF(xr)], 1), A([(HWR, RB), (-HWR, RB)])]), [.035] + [0] * 50 + [.035, .07, .07], 9); outl = outl if area(outl) > 0 else outl[::-1]
panel('body', PA, roof, outl, out=Y, grid=.04, roll=.003, lip=.012, edge=.018, lines=[even(inset(even(outl, .03, True), d), .03, True) for d in (.008, .018, .032, .050, .072, .100)])
def rail(sg):
    ys = lin(1.19, 1.66, 24); return A([(sg * (gx(y) + .014), y, za(y) + .016) for y in ys] + [(sg * (gx(y) + .013), y, z) for y, z in ((1.695, za(1.695) + .004), (1.7135, .26), (1.715, .14), (1.715, 0), (1.715, -.12), (1.714, -.225))])
for sg in (1, -1): sweep('body', rail(sg), A([(-.012, -.004), (.012, -.004), (.013, .010), (.0095, .010), (.008, .000), (-.012, .000)]) * A([-sg, 1]), pa(.20), Y, ang=30)
# ================================================================ the bed: ribbed floor, inner walls, housings over the wheels, the front wall
def floor(u, v):
    x = -.852 + 1.704 * u; f = np.abs(((x / .142) % 1) - .5) * 2; y = .742 + .016 * smooth(.40, .66, f) * (np.abs(x) < .80); return V3(x, y, -.325 - 2.375 * v)
ub = np.unique(np.concatenate([(np.arange(-6, 7)[:, None] * .142 / 1.704 + .5 + A([-.028, -.018, .018, .028])[None]).ravel(), [0, 1]]).clip(0, 1)); gsheet('body', pa(.34, .55), floor, ub, 30, Y); gsheet('body', UND, lambda u, v: floor(u, v) - A([0, .035, 0]), 4, 4, -Y)
for sg in (1, -1):
    # inner wall, from the rail's edge down to the floor, with two pressed ribs
    def wall(u, v, sg=sg): y = .735 + .456 * v; x = .851 + .016 * smooth(.86, 1.0, v) - .006 * (np.exp(-((v - .33) / .045) ** 2) + np.exp(-((v - .62) / .045) ** 2)); return V3(sg * x, y, -.32 - 2.385 * u)
    gsheet('body', pa(.14, .10), wall, 40, 40, (-sg, 0, 0))
    hh = lambda t: .192 * np.maximum(1 - np.abs(t) ** 3.2, 0) ** (1 / 2.4); T = np.sin(lin(-math.pi / 2, math.pi / 2, 34)); Wp = A([(.862, 0), (.66, 0), (.632, -.004), (.615, -.016), (.608, -.036), (.606, -.055)])
    def hs(u, v, sg=sg): return np.stack([np.stack([np.full(len(u), sg * Wp[j][0]), np.maximum(.742 + hh(T) + Wp[j][1], .742), ZR + .50 * T], 1) for j in range(6)], 1)
    sheet('body', pa(.20, .30), hs, 34, 6, lambda P, sg=sg: np.stack([np.full(P.shape[:2], -sg * .3), np.ones(P.shape[:2]), np.zeros(P.shape[:2])], -1)); sheet('body', pa(.25, .20), lambda u, v, sg=sg: np.stack([V3(np.full(len(u), sg * .606), .742 + np.maximum(hh(T) - .055, 0) * w, ZR + .50 * T) for w in v], 1), 34, 4, (-sg, 0, 0))
panel('body', pa(.16, .05), lambda q: np.stack([q[:, 0], q[:, 1], -.300 - .010 * smooth(.93, .97, q[:, 1]) * smooth(1.10, 1.06, q[:, 1]) * smooth(.74, .70, np.abs(q[:, 0]))], 1), A([(-.855, .62), (.855, .62), (.868, 1.196), (-.868, 1.196)]), out=Z, grid=.06, roll=.006, lip=.028)
panel('body', pa(.22, .20), lambda q: np.stack([q[:, 0], q[:, 1], np.full(len(q), -.330)], 1), A([(-.855, .74), (.855, .74), (.862, 1.196), (-.862, 1.196)]), out=-Z, grid=.08, roll=.004, lip=0)
sweep('body', [(-.866, 1.197, -.315), (.866, 1.197, -.315)], rounded(rect(.040, .016), .006, 3), pa(.10, .2), Y, dense=20)
for x in (-.55, 0, .55): sweep('body', [(x, .75, -.338), (x, 1.17, -.338)], rounded(rect(.055, .012), .005, 2), pa(.2, .15), -Z)
for sg in (1, -1): sweep('body', [(sg * .850, .744, -.33), (sg * .850, .744, -2.70)], rounded(rect(.022, .014), .004, 2), pa(.45, .35), Y, dense=16)
# ---------------- the corner posts at the tail, with their upright lamps: red over amber over clear
tail_face = lambda q, o=0.: np.stack([q[:, 0], q[:, 1], np.full(len(q), TAIL - o)], 1)
for sg in (1, -1):
    ys = lin(.532, 1.188, 40); ex = flankx(sg, np.full(40, TAIL), ys)
    po = np.concatenate([A([(sg * .841, .532)]), np.stack([sg * ex, ys], 1), A([(sg * .841, 1.196)])]); po = po if area(po) > 0 else po[::-1]
    lh = rounded(A([(sg * .901 - .049, .768), (sg * .901 + .049, .768), (sg * .901 + .049, 1.132), (sg * .901 - .049, 1.132)]), .014, 4)
    panel('body', PA, tail_face, po, [lh], out=-Z, grid=.045, roll=.0045, lip=.014, holelip=.03, edge=.016)
    gsheet('body', pa(.14, .1), lambda u, v, sg=sg: V3(np.full(u.shape, sg * .842), .532 + .66 * u, TAIL + .075 * v), 12, 4, (-sg, 0, 0))
    ring = even(rounded(A([(sg * .901 - .047, .770), (sg * .901 + .047, .770), (sg * .901 + .047, 1.130), (sg * .901 - .047, 1.130)]), .013, 4), .02, True)
    sweep('body', tail_face(ring, .002), rounded(rect(.008, .010), .003, 2), satin(.72), -Z, closed=True)
    box('body', (sg * .901, .950, TAIL + .040), (.092, .355, .012), genm(.35, .06, .05, .45), 0)
    def lensT(y0, y1, mat, sg=sg):
        def f(u, v): a, b = 2 * u - 1, 2 * v - 1; return V3(sg * .901 + .0435 * a, (y0 + y1) / 2 + (y1 - y0) / 2 * b, TAIL + .001 - .016 * (1 - a ** 6) * (1 - b ** 8) - .0008 * np.sin(u * 37) ** 2)
        gsheet('body', (mat, (0, 0, 0, 1)), f, 38, 12, -Z)
    lensT(.956, 1.128, 'tail'); lensT(.862, .952, 'left' if sg > 0 else 'right'); lensT(.772, .858, 'reverse')
    lathe('body', [(0, .0195), (.022, .019), (.027, .0165)], ('brake', (0, 0, 0, 1)), (sg * .901, 1.040, TAIL + .001), -Z, 28)
    for y in (.860, .954): box('body', (sg * .901, y, TAIL - .014), (.088, .006, .006), satin(.75), .0015)
    for y in (.792, 1.110): lathe('body', [(.0046, .0), (.0042, .0035), (0, .0045)], chrome(.85), (sg * .901, y, TAIL - .0155), -Z, 10)
# a lens cracked long ago, mended with red tape (right side), its corner lifting
k0 = mark(); box('body', (-.903, 1.048, TAIL - .0175), (.094, .044, .0016), gen(.30, .016, .012, .30), .0006, turn(Z, 17)); box('body', (-.897, 1.012, TAIL - .0182), (.070, .040, .0014), gen(.36, .022, .016, .26), .0006, turn(Z, -9))
# ---------------- the sill under the tailgate
panel('body', pa(.20), lambda q: np.stack([q[:, 0], q[:, 1], np.full(len(q), TAIL + .012) + .02 * smooth(.62, .54, q[:, 1])], 1), A([(-.842, .540), (.842, .540), (.842, .697), (-.842, .697)]), out=-Z, grid=.07, roll=.004, lip=.04)
# ================================================================ tailgate: pressed field, the name in small pressed letters, bowed and dented, its latch
k0 = mark(); TG = (.8355, .705, 1.193)
def bow(x, y): return .015 * np.clip(1 - (x / .84) ** 2, 0, 1) * smooth(.70, 1.19, y) ** 1.5 + .012 * np.exp(-(((x + .31) / .12) ** 2 + ((y - .90) / .085) ** 2)) + .004 * np.exp(-(((x - .47) / .07) ** 2 + ((y - 1.00) / .05) ** 2))
def gate(q, o=0.): x, y = q[:, 0], q[:, 1]; d = np.minimum(np.minimum(.700 - np.abs(x), y - .775), 1.085 - y); return np.stack([x, y, TAIL + .004 + .011 * smooth(-.003, .012, d) + bow(x, y) - o], 1)
fr_ = lambda d: rounded(A([(-.700 + d, .775 + d), (.700 - d, .775 + d), (.700 - d, 1.085 - d), (-.700 + d, 1.085 - d)]), .03, 5)
panel('body', PA, gate, rounded(A([(-TG[0], TG[1]), (TG[0], TG[1]), (TG[0], TG[2]), (-TG[0], TG[2])]), .014, 4), out=-Z, grid=.04, roll=.0045, lip=.038, edge=.018, lines=[even(fr_(d), .03, True) for d in (-.006, 0, .006, .013)] + dentnet(-.31, .90, .12, .085))
panel('body', pa(.24, .3), lambda q: np.stack([q[:, 0], q[:, 1], TAIL + .047 + bow(q[:, 0], q[:, 1])], 1), A([(-.828, .712), (.828, .712), (.828, 1.186), (-.828, 1.186)]), out=Z, grid=.08, roll=.004, lip=0)
sweep('body', [(x, 1.1925, TAIL + .026 + bow(x, 1.19)) for x in lin(-.826, .826, 40)], rounded(rect(.048, .014), .006, 3), pa(.12, .2), Y)
WORD = 'DRAYTON'
for i, ch in enumerate(WORD):
    x = (3 - i) * .092; y = .905; z = float(gate(A([[x, y]]))[0, 2]); words('body', ch, .070, .0062, frame((x, y, z + .0012), -Z, Y), CR, .0022, bold=.0017)   # (picked out in the cream of the second colour: in body colour nobody can read them)
# latch: a flat paddle in a shallow cup, top and middle
box('body', (0, 1.138, TAIL + bow(0, 1.138) + .0005), (.170, .060, .006), BLK, .002); box('body', (0, 1.133, TAIL + bow(0, 1.138) - .006), (.130, .034, .010), satin(.66), .004); box('body', (0, 1.122, TAIL + bow(0, 1.138) - .011), (.094, .010, .006), satin(.6), .0025)
for sg in (1, -1): # the hinge ends and the stay cables' studs
    lathe('body', [(.014, 0), (.013, .006), (0, .008)], steel((.3, .28, .25), .8), (sg * .80, 1.13, TAIL + .006), -Z, 12); lathe('body', [(.020, 0), (.019, .022), (0, .025)], RUSTY, (sg * .838, .710, TAIL + .02), X * sg, 14)
# ================================================================ bumpers (kept as pieces that come off: `loose`)
def bpath(y, out=0., zc=2.522, hw=.930):
    xs = lin(-1, 1, 101); t = np.abs(xs); k = .86; w = np.clip((t - k) / (1 - k), 0, 1); px = np.sign(xs) * np.where(t < k, t / k * hw, hw + (1.000 - hw) * np.sin(w * math.pi / 2)); pz = zc - .012 * (np.minimum(t, k) / k) ** 2 - .150 * (1 - np.cos(w * math.pi / 2))
    path = np.stack([px, np.full(101, y), pz], 1); T = unit(np.gradient(path, axis=0)); n = unit(np.cross(T, Y)); n *= np.where((n * (path - A([0, y, 1.6]))).sum(1, keepdims=True) < 0, -1, 1); return path + n * out, n
k0 = mark(); path, nout = bpath(.600)
prof = A([(-.1005, -.052), (-.1030, -.016), (-.0960, .002), (-.0800, .012), (-.0400, .0165), (0, .017), (.0400, .0165), (.0800, .012), (.0960, .002), (.1030, -.016), (.1005, -.052), (.0920, -.052), (.0940, -.022), (.0820, -.004), (.0300, .006), (-.0300, .006), (-.0820, -.004), (-.0940, -.022), (-.0920, -.052)])
sweep('body', path, prof, genm(.722, .722, .706, .30), nout, ang=50, caps=True) # (bare bright steel, dulled: cars/patina.ts puts the rust at its bolts and in the pushed-in corner)
p2, n2 = bpath(.588, .0205); sweep('body', p2[6:-6], rounded(rect(.050, .016), .006, 3), RUB, n2[6:-6])
for x in (-.55, .55): box('body', (x, .575, 2.42), (.09, .11, .18), FRAME, .008)
for x in (-.66, -.42, .42, .66): lathe('body', [(.019, -.004), (.017, .002), (.011, .004), (.010, .010), (.006, .013), (0, .0135)], steel((.24, .19, .15), .88), (x, .655, float(np.interp(x, path[:, 0], path[:, 2])) + .0135), Z, 14) # (bolt heads, where MOUNTS in patina.ts looks for the rust)
def askew(k0, c, a): M = turn(Z, a); warp('body', k0, lambda P: (P - c) @ M.T + c)
k1 = mark(); c = A([.02, .490, 2.540]); box('body', c + A([0, 0, -.006]), (.320, .165, .008), steel((.30, .30, .28), .75), .002)
add('body', A([[(c[0] - .1525, c[1] - .076, c[2] + .0005), (c[0] + .1525, c[1] - .076, c[2] + .0005), (c[0] + .1525, c[1] + .076, c[2] + .0005)], [(c[0] - .1525, c[1] - .076, c[2] + .0005), (c[0] + .1525, c[1] + .076, c[2] + .0005), (c[0] - .1525, c[1] + .076, c[2] + .0005)]]), np.broadcast_to(Z, (2, 3, 3)), ('plate', (0, 0, 0, 1)), 0, A([[(0, 0), (1, 0), (1, 1)], [(0, 0), (1, 1), (0, 1)]])); askew(k1, c, -3.6)
warp('body', k0, lambda P: P + np.stack([np.zeros(len(P)), -.014 * smooth(-.25, -.95, P[:, 0]), -.030 * smooth(-.22, -.66, P[:, 0]) + .007 * np.exp(-((P[:, 0] + .72) / .06) ** 2)], 1)); loose(k0, 1)
# the step bumper at the back: painted steel, chequered steps gone to rust, a ball, the plate
k0 = mark(); BP = steel((.19, .185, .175), .56)
for s in (1, -1):
    box('body', (s * .635, .528, TAIL - .069), (.66, .138, .100), BP, .012); box('body', (s * .975, .528, TAIL - .030), (.045, .138, .115), BP, .016)
    box('body', (s * .635, .5995, TAIL - .066), (.60, .006, .084), steel((.13, .115, .10), .82), .002)
    for i in range(10):
        for j in range(3): box('body', (s * (.365 + i * .059), .6040, TAIL - .037 - j * .029), (.028, .004, .0068), steel((.22, .20, .17), .80), .0014, turn(Y, 42 if (i + j) % 2 else -42), seg=1)
box('body', (0, .505, TAIL - .030), (.62, .185, .030), BP, .006); box('body', (0, .452, TAIL - .070), (.62, .040, .100), BP, .010); box('body', (0, .598, TAIL - .066), (.62, .010, .092), BP, .003)
lathe('body', [(.030, .603), (.030, .612), (.015, .617), (.0135, .632), (.021, .640), (.0250, .650), (.0250, .662), (.018, .678), (.008, .684), (0, .685)], chrome(.8), (0, 0, TAIL - .075), Y, 28)
c = A([0, .535, TAIL - .1135]); box('body', c + A([0, 0, .040]), (.34, .18, .06), BP, .006)
add('body', A([[(.1525, c[1] - .076, c[2]), (-.1525, c[1] - .076, c[2]), (-.1525, c[1] + .076, c[2])], [(.1525, c[1] - .076, c[2]), (-.1525, c[1] + .076, c[2]), (.1525, c[1] + .076, c[2])]]), np.broadcast_to(-Z, (2, 3, 3)), ('plate', (0, 0, 0, 1)), 0, A([[(0, 0), (1, 0), (1, 1)], [(0, 0), (1, 1), (0, 1)]]))
for x in (-.14, .14): lathe('body', [(.006, 0), (.0055, .003), (0, .0045)], RUSTY, (x, .598, c[2]), -Z, 8)
warp('body', k0, lambda P: P + np.stack([np.zeros(len(P)), -.012 * smooth(.3, .98, P[:, 0]), .012 * smooth(.55, .98, P[:, 0])], 1)); loose(k0, 2)
for x in (-.43, .43): box('body', (x, .53, -2.71), (.07, .10, .14), FRAME, .006)
# ================================================================ bright work: the strip on the lower crease, handles, mirrors, lamps, letters, filler, aerial
def strip(sg, z0, z1, door=0, m=None):
    n = int(abs(z1 - z0) / .05) + 2; q = np.stack([lin(z0, z1, n), np.full(n, .672)], 1); P = flank(sg)(q) + A([sg * .0035, 0, 0]); sweep('body', P, A([(-.0112, -.006), (.0112, -.006), (.0105, .0022), (.0050, .0046), (-.0050, .0046), (-.0105, .0022)]) [:, :], m or satin(.66), A([sg, 0, 0]), door=door, ang=50)
    for z in (z0, z1): box('body', flank(sg)(A([[z, .672]]))[0] + A([sg * .0042, 0, 0]), (.012, .025, .012), BLK, .003, door=door)
for sg in (1, -1):
    d = 1 if sg > 0 else 2
    strip(sg, 2.180, 2.375); strip(sg, .945, 1.160); strip(sg, -.170, .918, d); strip(sg, -2.215, -2.690)
    if sg > 0: strip(sg, -.315, -1.140)
    else: # this piece is gone: its line kept the old colour, its clips rust
        strip(sg, -.815, -1.140); n_ = 24; P_ = flank(sg)(np.stack([lin(-.31, -.80, n_), np.full(n_, .672)], 1)); sweep('body', P_ + A([sg * .0006, 0, 0]), rounded(rect(.022, .0012), .0004, 1), pa(0, 0, 1), A([sg, 0, 0]))
        for z in lin(-.36, -.76, 4): lathe('body', [(.0052, .0006), (.0042, .0016), (0, .0016)], gen(.075, .035, .02, .95), flank(sg)(A([[z, .672]]))[0], (sg, 0, 0), 10)
    # door handle: a black paddle in a bright cup, the lock under it
    o = A([sg, 0, 0.]); P = flank(sg)(A([[-.062, 1.040]]))[0]; fr = frame(P, o, Y)
    turned('body', rounded(rect(.172, .062), .018, 5), [(0, -.004), (.0, .0035), (.004, .0065), (.012, .0035)], fr, chrome(.62), door=d); turned('body', rounded(rect(.138, .034), .010, 4), [(0, .002), (.002, .013), (.006, .016)], fr, BLK, door=d)
    lathe('body', [(.0125, 0), (.012, .005), (.008, .0068), (.0012, .006), (0, .0055)], chrome(.6), flank(sg)(A([[-.075, .975]]))[0], o, 20, door=d)
    # door mirror: a square head standing off on a bent tube frame
    h = A([sg * 1.140, 1.335, .745])
    a0 = flank(sg)(A([[.800, 1.085]]))[0]; a1 = A([sg * gx(1.19), 1.19, .760]); b0 = flank(sg)(A([[.640, 1.040]]))[0]
    for pts in ([a1, a1 + A([sg * .05, .03, -.004]), h + A([-sg * .065, -.085, .004]), h + A([sg * .045, -.082, .008])], [a0, a0 + A([sg * .06, -.004, 0]), h + A([-sg * .075, -.150, -.004]), h + A([0, -.082, .006])], [b0, b0 + A([sg * .05, .02, .01]), h + A([-sg * .085, -.118, .006])]):
        tube('body', cr(A(pts), lin(0, 1, 18)), .0075, satin(.68), 10, door=d)
        lathe('body', [(.019, -.004), (.018, .004), (.011, .009), (0, .010)], satin(.7), pts[0], o, 14, door=d)
    ax = unit(A([-sg * .16, .02, -1.0])); fr = frame(h, ax, Y)
    turned('body', rounded(rect(.165, .150), .032, 6), [(.022, -.050), (.006, -.040), (0, -.022), (0, .006), (.004, .010), (.009, .009), (.010, .002)], fr, chrome(.58 if sg > 0 else .70), first=True, last=False, door=d)
    turned('body', rounded(rect(.146, .131), .024, 6), [(0, -.002), (.001, .0035)], fr, ('mirror', (0, 0, 0, 1)), door=d)
    if sg < 0: # the right glass is cracked: a star and the lines running from it
        k = A([.028, -.030]); rr = np.random.default_rng(7)
        for a in (0.3, 1.2, 1.9, 2.7, 3.6, 4.4, 5.5):
            p = k.copy(); pts = [p.copy()]
            for j in range(4): p = p + A([math.cos(a + rr.normal(0, .22)), math.sin(a + rr.normal(0, .22))]) * .022; pts.append(np.clip(p, [-.068, -.060], [.068, .060]))
            sweep('body', fr(A(pts), .0040), rect(.0009, .0006), gen(.55, .58, .60, .15), ax, door=d, ang=30, caps=False)
# front wing badge, filler cap on the left of the bed, side lamps at the back
for sg in (1, -1):
    P = flank(sg)(A([[1.10, .975]]))[0]; n = normals(flank(sg), A([[1.10, .975]]), outx(sg))[0]; fr_ = frame(P + n * .0026, n, Y); turned('body', rounded(rect(.196, .062), .010, 4), [(0, -.004), (-.001, .0006), (-.004, .0022), (-.010, .0022)], fr_, BLK); words('body', 'MULE', .040, .0090, frame(P + n * .0054, n, Y), genm(.78, .79, .80, .30), .0008, bold=.0012, gap=1.18)
P = flank(1)(A([[-.80, .985]]))[0]; o = normals(flank(1), A([[-.80, .985]]), outx(1))[0]; P = P + o * .0016; fr = frame(P, o, Y); turned('body', rounded(rect(.168, .150), .026, 6), [(0, -.004), (0, .0022), (.004, .0022)], fr, ('dark', (0, 0, 0, 1))); turned('body', rounded(rect(.159, .141), .023, 6), [(0, .0006), (.0012, .0040), (.006, .0054), (.019, .0054), (.024, .0042)], fr, pa(.16)) # (a flush square door, a dark gap round it)
for dy, w, h in ((0, .009, .040),): box('body', P + o * .0050 + A([0, dy, .066]), (.004, h, w), BLK, .0015) # (the finger notch, and the rust that starts there)
lathe('body', [(.0055, .0), (.005, .0022), (0, .0032)], steel((.20, .11, .06), .85), P + o * .0046 + A([0, -.048, -.054]), o, 10)
base = A([-.835, float(Yh(1.07)) + .004, 1.07]); lathe('body', [(.022, 0), (.019, .006), (.010, .016), (.0055, .032)], satin(.7), base, Y, 16); tube('body', cr(A([base + A([0, .02, 0]), base + A([-.006, .32, -.030]), base + A([.000, .66, -.075]), base + A([.020, .93, -.150])]), lin(0, 1, 24)), .0022, chrome(.7), 6); lathe('body', [(.0046, 0), (.0042, .006), (0, .008)], chrome(.6), base + A([.020, .93, -.150]), (0, 1, -.2), 8)
# ================================================================ underneath: frame, axles, springs, exhaust, tank, spare, and sheet where a real one has it
for s in (1, -1):
    sweep('body', cr(A([(s * .43, .545, 2.38), (s * .43, .545, 1.9), (s * .43, .525, 1.0), (s * .43, .525, -.7), (s * .44, .575, -1.25), (s * .44, .625, -1.68), (s * .44, .565, -2.15), (s * .44, .545, -2.70)]), lin(0, 1, 46)), rounded(rect(.065, .135), .010, 2), FRAME, Y)
    # leaf springs, their hangers, the shock absorber
    for j, L_ in enumerate((.66, .52, .38)): sweep('body', cr(A([(s * .545, .485 - j * .015 - .03 * (1 - (L_ / .66) ** 2) * 0, ZR - L_ * 1.05 * (L_ / .66)), (s * .545, .345 - j * .015, ZR), (s * .545, .485 - j * .015, ZR + L_ * (L_ / .66))]), lin(0, 1, 22)), rounded(rect(.062, .011), .002, 1), RUSTY, Y)
    for z, y in ((ZR - .69, .50), (ZR + .69, .50)): box('body', (s * .52, y, z), (.09, .09, .06), FRAME, .008)
    box('body', (s * .545, .375, ZR), (.085, .09, .13), FRAME, .008); tube('body', [(s * .50, .34, -1.79), (s * .38, .62, -2.02)], .022, steel((.15, .15, .15), .6), 12)
    # front suspension: lower arm, coil, disc shield
    box('body', (s * .62, .34, ZF + .02), (.36, .05, .14), FRAME, .014, turn(Z, s * 4)); tube('body', [(s * .56, .36, ZF + .02), (s * .53, .60, ZF + .03)], .062, steel((.11, .11, .11), .6), 16); tube('body', [(s * .72, .36, ZF - .10), (s * .50, .64, ZF - .16)], .028, steel((.15, .15, .14), .55), 10)
for z, y in ((2.30, .50), (1.90, .46), (.55, .46), (-.75, .46), (-1.32, .60), (-2.10, .60), (-2.62, .55)): box('body', (0, y, z), (.86, .075, .08), FRAME, .008)
# engine, gearbox, prop shaft
box('body', (0, .60, 1.66), (.46, .40, .66), steel((.10, .105, .11), .45), .05); box('body', (0, .375, 1.55), (.30, .10, .42), steel((.07, .07, .07), .45), .03); box('body', (0, .66, 2.22), (.72, .44, .06), steel((.07, .07, .07), .5), .008)
tube('body', [(0, .48, 1.34), (0, .46, .92), (0, .45, .42)], .130, steel((.17, .17, .16), .45), 18, size=[1.3, 1, .55]); tube('body', [(0, .44, .42), (0, .40, -1.50)], .040, FRAME, 16)
for z in (.40, -1.46): box('body', (0, .42 if z > 0 else .40, z), (.11, .10, .07), RUSTY, .016)
# rear axle and differential
lathe('body', [(0, -.18), (.065, -.172), (.122, -.125), (.150, -.04), (.150, .04), (.120, .115), (.055, .17), (.048, .21)], FRAME, (.02, R, ZR), Z, 30); lathe('body', [(0, -.20), (.07, -.196), (.085, -.180), (.09, -.165)], RUSTY, (.02, R, ZR), Z, 30); tube('body', [(-.74, R, ZR), (.74, R, ZR)], .046, FRAME, 18)
# exhaust: from under the cab along the right side, silencer, out behind the rear wheel
tube('body', cr(A([(-.20, .50, 1.35), (-.27, .42, 1.05), (-.31, .40, .60), (-.32, .40, .15)]), lin(0, 1, 18)), .031, RUSTY, 14); lathe('body', [(.031, -.02), (.085, .025), (.093, .06), (.093, .58), (.085, .615), (.031, .66)], RUSTY, (-.32, .40, .17), -Z, 26, f=lambda a, r, h: (r * (1 + .22 * np.cos(a) ** 2 * (r > .06)), h))
tube('body', cr(A([(-.32, .40, -.48), (-.34, .41, -.95), (-.36, .50, -1.28), (-.37, .60, -1.68), (-.45, .50, -1.98), (-.66, .385, -2.10), (-.86, .346, -2.14)]), lin(0, 1, 36)), .029, RUSTY, 14); lathe('body', [(.030, -.03), (.0315, .0), (.0255, .0), (.0255, -.06), (0, -.06)], RUSTY, (-.882, .343, -2.143), (-1, -.09, -.13), 20)
# fuel tank on the left, its straps; the spare wheel cranked up under the bed
box('body', (.64, .545, -.74), (.40, .25, .78), steel((.11, .10, .09), .5), .05)
for z in (-.50, -.98): box('body', (.64, .545, z), (.415, .262, .035), FRAME, .052)
lathe('body', [(.20, -.090), (.29, -.105), (.345, -.085), (.362, -.045), (.362, .045), (.345, .085), (.29, .105), (.20, .090)], ('rubber', (0, 0, 0, 1)), (0, .505, -2.28), Y, 48); lathe('body', [(.20, -.075), (.19, -.03), (.10, -.015), (.0, -.015)], steel((.28, .26, .22), .9), (0, .505, -2.28), Y, 32); lathe('body', [(0, .03), (.10, .04), (.20, .075)], steel((.20, .18, .15), .9), (0, .505, -2.28), Y, 32)
for z, sg in ((-2.02, 1), (-2.02, -1)): box('body', (sg * .895, .385, ZR - .56), (.014, .30, .25), RUB, .004, turn(X, 6)) if sg > 0 else None
# floors and inner wings: sheet wherever a real one has it, so that no daylight goes through
gsheet('body', UND, lambda u, v: V3(-.93 + 1.86 * u, np.full(u.shape, .462), .93 - 1.16 * v), 10, 10, -Y)
gsheet('body', UND, lambda u, v: V3(-.90 + 1.80 * u, .46 + .70 * v, np.full(u.shape, .94)), 8, 6, Z)
for s in (1, -1):
    gsheet('body', UND, lambda u, v, s=s: V3(np.full(u.shape, s * .60), .56 + .50 * v, .94 + 1.45 * u), 12, 6, (s, 0, 0))
    for line, zc in ((ARCHF, ZF), (ARCHR, ZR)): # the liner over each wheel
        a = line[line[:, 1] >= .50]; a = even(a, .05); up = (a - A([zc, .36])); up = a + unit(up) * .030
        def lin_(u, v, s=s, up=up): i = u * (len(up) - 1); z = np.interp(i, np.arange(len(up)), up[:, 0]); y = np.interp(i, np.arange(len(up)), up[:, 1]); xo = flankx(s, z.ravel(), y.ravel()).reshape(z.shape) - .030; return V3(s * (xo + (.60 - xo) * v), y, z)
        gsheet('body', UND, lin_, 30, 5, (0, -1, 0))
        if zc == ZR: gsheet('body', UND, lambda u, v, s=s: V3(np.full(u.shape, s * .60), .40 + .48 * v, ZR - .50 + 1.0 * u), 10, 6, (s, 0, 0))
    gsheet('body', UND, lambda u, v, s=s: V3(np.full(u.shape, s * .87), .50 + .23 * v, -.31 - .85 * u), 10, 3, (s, 0, 0)); gsheet('body', UND, lambda u, v, s=s: V3(np.full(u.shape, s * .87), .52 + .21 * v, -2.20 - .52 * u), 8, 3, (s, 0, 0))
# ================================================================ the openings the doors shut in: painted edges and the doors' own thickness (their lining is in cabin.py)
for sg in (1, -1):
    d = 1 if sg > 0 else 2; J = pa(.14, .08)
    for z, o in ((.936, -1), (-.188, 1)):
        gsheet('body', J, lambda u, v, sg=sg, z=z: V3(sg * (flankx(sg, np.full(u.size, z), (.478 + .652 * u).ravel()).reshape(u.shape) - .012 - .085 * v), .478 + .652 * u, np.full(u.shape, z)), 14, 5, (0, 0, o))
        gsheet('body', J, lambda u, v, sg=sg, z=z: V3(sg * (gx(1.13 + .565 * u) - .008 - .075 * v), 1.13 + .565 * u, np.full(u.shape, z) if z < 0 else za(1.13 + .565 * u) + .004), 14, 4, (0, 0, o))
    gsheet('body', J, lambda u, v, sg=sg: V3(sg * (.945 - .11 * v), .478 + .008 * (v > .35), .936 - 1.124 * u), 20, 6, Y) # the sill one steps over
    gsheet('body', J, lambda u, v, sg=sg: V3(sg * (gx(1.695) - .008 - .075 * v), np.full(u.shape, 1.6965), za(1.70) - .05 - (za(1.70) - .05 + .188) * u), 14, 4, -Y)
    sweep('body', [(sg * .868, .486, .915), (sg * .868, .486, -.17)], rounded(rect(.018, .016), .006, 2), RUB, Y, dense=18) # the seal
    # the door's own edges
    for z, o in ((.928, 1), (-.181, -1)):
        gsheet('body', J, lambda u, v, sg=sg, z=z: V3(sg * (flankx(sg, np.full(u.size, z), (.508 + .622 * u).ravel()).reshape(u.shape) - .010 - .060 * v), .508 + .622 * u, np.full(u.shape, z)), 14, 4, (0, 0, o), door=d)
        gsheet('body', J, lambda u, v, sg=sg, z=z: V3(sg * (gx(1.13 + .555 * u) - .010 - .050 * v), 1.13 + .555 * u, np.full(u.shape, z) if z < 0 else za(1.13 + .555 * u) - .001), 14, 3, (0, 0, o), door=d)
    gsheet('body', J, lambda u, v, sg=sg: V3(sg * (.962 - .065 * v), np.full(u.shape, .508), .928 - 1.11 * u), 14, 3, -Y, door=d)
    gsheet('body', pa(.10, .03), lambda u, v, sg=sg: V3(np.full(u.shape, sg * .897), .510 + .620 * v, .928 - 1.11 * u), 14, 8, (-sg, 0, 0), door=d)
    gsheet('body', RUB, lambda u, v, sg=sg: V3(sg * (.897 + .045 * v), np.full(u.shape, 1.130), .915 - 1.09 * u), 8, 2, Y, door=d)
    lathe('body', [(.012, 0), (.012, .022), (.017, .023), (.017, .029), (0, .030)], satin(.7), (sg * .892, .93, -.189), Z, 12)
    for y in (.64, 1.03): box('body', (sg * .935, y, .932), (.035, .075, .03), J, .004)
# ================================================================ what lies in the bed: it has been there for years
FY = .758
def strap(pts, c=(.55, .20, .035)): P = cr(A(pts, float), lin(0, 1, 60)); sweep('body', P, rect(.030, .003), gen(*c, .85), A([0, 1, .02]), ang=30)
# a cooler gone chalky, its blue lid faded
c0 = A([.565, FY, -.66]); WHT, LID = gen(.56, .555, .50, .62), gen(.16, .27, .35, .62); Rk = turn(Y, 6)
box('body', c0 + A([0, .160, 0]), (.56, .32, .34), WHT, .030, Rk, seg=3, taper=(1.035, 1.05)); box('body', c0 + A([0, .347, 0]), (.596, .056, .378), LID, .020, Rk, seg=3); box('body', c0 + A([0, .378, 0]), (.44, .008, .24), gen(.20, .32, .40, .66), .006, Rk)
for s in (1, -1): tube('body', c0 + (cr(A([(s * .290, .25, -.09), (s * .318, .19, -.08), (s * .322, .16, 0), (s * .318, .19, .08), (s * .290, .25, .09)]), lin(0, 1, 14))) @ Rk.T, .0075, gen(.48, .45, .36, .9), 7); box('body', c0 + A([s * .284, .25, 0]) @ Rk.T, (.02, .05, .22), WHT, .006, Rk)
box('body', c0 + A([.0, .33, -.195]) @ Rk.T, (.07, .06, .014), gen(.52, .52, .48, .5), .004, Rk)
strap([(.862, 1.15, -.60), (.77, 1.155, -.62), (.62, FY + .390, -.63), (.50, FY + .388, -.64), (.34, FY + .386, -.65), (.20, FY + .33, -.67), (.12, FY + .02, -.70), (.08, FY + .008, -.72)])
# two crab traps of coated wire stood on edge against the front wall, where they rise above the sides; one not quite square to it
def trap(tc, ang, tilt, seed, lean=0.):
    Tr = turn(Y, ang) @ turn(X, lean) @ turn(Z, tilt); tw, th, td = .54, .60, .28; C_ = gen(.60, .59, .54, .50) if seed == 1 else gen(.245, .420, .300, .50); wire = lambda a, b, r=.0027: tube('body', (A([a, b], float) @ Tr.T) + tc, r, C_, 4, caps=False)
    gx_, gz_, gh = lin(-tw / 2, tw / 2, 6), lin(-td / 2, td / 2, 3), lin(0, th, 6)
    for v in gx_: wire((v, 0, -td / 2), (v, th, -td / 2)); wire((v, 0, td / 2), (v, th, td / 2)); wire((v, th, -td / 2), (v, th, td / 2)); wire((v, 0, -td / 2), (v, 0, td / 2))
    for v in gz_: wire((-tw / 2, 0, v), (-tw / 2, th, v)); wire((tw / 2, 0, v), (tw / 2, th, v)); wire((-tw / 2, th, v), (tw / 2, th, v))
    for h in gh[1:-1]: [wire(a, b) for a, b in (((-tw / 2, h, -td / 2), (tw / 2, h, -td / 2)), ((-tw / 2, h, td / 2), (tw / 2, h, td / 2)), ((-tw / 2, h, -td / 2), (-tw / 2, h, td / 2)), ((tw / 2, h, -td / 2), (tw / 2, h, td / 2)))]
    for a, b in ((-1, -1), (-1, 1), (1, -1), (1, 1)): wire((a * tw / 2, 0, b * td / 2), (a * tw / 2, th, b * td / 2), .0075)
    for y in (0, th * .5, th): [wire((a * tw / 2, y, b * td / 2), (c * tw / 2, y, e * td / 2), .0075) for a, b, c, e in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1))]
    for y, r in ((.19, .095), (.19, .055)): [wire((r * math.cos(a), y + r * math.sin(a), -td / 2 - .004), (r * math.cos(a + .7854), y + r * math.sin(a + .7854), -td / 2 - .004), .005) for a in lin(0, 2 * math.pi, 9)[:-1]] # the way in
    return Tr
trap(A([-.548, FY + .012, -.505]), -3, 0, 1, -4); trap(A([-.008, FY + .012, -.530]), 7, 1.2, 2, -5)
def float_(at, ax, c1, c2): lathe('body', [(0, -.095), (.028, -.090), (.056, -.062), (.064, -.018), (.064, .0)], gen(*c1, .7), at, ax, 20); lathe('body', [(.064, 0), (.064, .022), (.055, .064), (.028, .092), (0, .096)], gen(*c2, .7), at, ax, 20)
float_(A([-.60, FY + .066, -.88]), (.9, .05, .42), (.55, .52, .44), (.50, .15, .05)); strap([(-.862, 1.18, -.50), (-.79, 1.366, -.53), (-.55, 1.372, -.55), (-.28, 1.362, -.54), (-.01, 1.376, -.57), (.24, 1.370, -.57), (.285, 1.05, -.56), (.30, FY + .03, -.62)], (.035, .09, .16))
# coil of yellow rope, thrown down by the traps
cp = A([-.02, FY + .012, -1.10]); P = []
for i in range(9 * 30):
    a = i / 30 * 6.2832; k = i / (9 * 30); r = .148 + .034 * math.sin(k * 13 + .7) + .012 * math.sin(a * 2 + k * 17); P.append((cp[0] + r * math.cos(a) + .02 * math.sin(k * 7), cp[1] + .0115 * (i // 30 % 4) + .009 * math.sin(a * 3 + k * 23) + .006, cp[2] + r * .90 * math.sin(a)))
P += [(cp[0] + .19, cp[1] + .045, cp[2] - .05), (cp[0] + .26, cp[1] + .008, cp[2] - .15), (cp[0] + .20, cp[1] + .006, cp[2] - .32), (cp[0] + .34, cp[1] + .006, cp[2] - .46), (cp[0] + .28, cp[1] + .006, cp[2] - .60)]; tube('body', cr(A(P), lin(0, 1, 640)), .0075, gen(.55, .41, .045, .9), 6)
# a red fuel can gone dull and a bit pink, on the floor behind the wheel house
jc = A([.62, FY, -2.40]); Rj = turn(Y, 80); RD = steel((.40, .085, .065), .40); box('body', jc + A([0, .205, 0]), (.34, .40, .165), RD, .030, Rj, seg=3)
for z in (-1, 1):
    fr = frame(jc + A([0, .20, 0]) + Rj @ A([0, 0, z * .083]), Rj @ A([0, 0, z]), Y)
    for a, b in (((-.115, -.145), (.115, .125)), ((-.115, .125), (.115, -.145))): sweep('body', fr(A([a, b])), rounded(rect(.024, .010), .004, 2), RD, Rj @ A([0, 0, z]))
for z in (-.045, 0, .045): tube('body', jc + A([(-.10, .400, z), (-.095, .436, z), (.045, .436, z), (.050, .400, z)]) @ Rj.T, .0095, RD, 8)
lathe('body', [(.027, 0), (.027, .030), (.023, .036), (0, .037)], BLK, jc + A([.115, .398, 0]) @ Rj.T, A([.35, 1, 0]) @ Rj.T, 18)
# a bucket with a cast net bundled in it, its lead line over the rim
bk_ = A([-.60, FY, -2.33]); lathe('body', [(.128, 0), (.158, .355), (.166, .358), (.166, .372), (.154, .372), (.150, .360), (.124, .014), (0, .014)], gen(.54, .53, .48, .62), bk_, Y, 40)
tube('body', cr(A([bk_ + A([-.162, .36, 0]), bk_ + A([-.15, .29, -.12]), bk_ + A([0, .23, -.19]), bk_ + A([.15, .29, -.12]), bk_ + A([.162, .36, 0])]), lin(0, 1, 22)), .0028, steel((.35, .35, .33), .7), 5)
rr = np.random.default_rng(12)
def net(u, v): a = u * 2 * math.pi; rad = .150 * np.sin(np.clip(v, 0, 1) * math.pi / 2) ** .7; y = .405 - .11 * v ** 2 + .030 * np.sin(a * 5 + v * 9) * v * (1 - v * .6) + .018 * np.sin(a * 11 - v * 17) * v; return V3(bk_[0] + rad * np.cos(a), bk_[1] + y - .02, bk_[2] + rad * np.sin(a))
gsheet('body', gen(.20, .22, .19, .92), net, 64, 16, Y)
for i in range(46): a = rr.uniform(0, 6.283); r = .03 + .12 * rr.uniform(); tube('body', cr(A([bk_ + A([math.cos(a + d) * r * (1 + .1 * d), .405 - .02 - .11 * (r / .15) ** 3 + rr.uniform(0, .03), math.sin(a + d) * r]) for d in (-.6, -.2, .25, .7)]), lin(0, 1, 8)), .0016, gen(.30, .31, .26, .9), 4, caps=False)
for i in range(16): a = i * .3927 + .1; lathe('body', [(0, -.016), (.008, -.012), (.010, 0), (.008, .012), (0, .016)], genm(.20, .20, .21, .55), bk_ + A([.163 * math.cos(a), .372 + .006, .163 * math.sin(a)]), (-math.sin(a), 0, math.cos(a)), 8)
tube('body', [bk_ + A([.163 * math.cos(a), .378, .163 * math.sin(a)]) for a in lin(.1, 6.0, 40)], .0025, gen(.45, .43, .36, .9), 5)
# a folded tarp: three layers, slumped, against the right wheel house
def tarp(u, v, y0, dx, dz, k):
    x = .18 + dx + .46 * (u - .5) * (1 + .03 * np.sin(v * 7 + k)); z = -2.14 + dz + .56 * (v - .5) * (1 + .04 * np.sin(u * 9 + k)); e = np.clip(1 - np.abs(2 * u - 1) ** 10, 0, 1) * np.clip(1 - np.abs(2 * v - 1) ** 10, 0, 1)
    y = FY + y0 + .034 * e + .009 * np.sin(u * 11 + v * 5 + k) * e + .006 * np.sin(v * 19 - u * 3 + k * 2) * e; return V3(x, y, z)
for k, (y0, dx, dz, col) in enumerate(((0.002, .0, .0, (.060, .105, .16)), (.030, .012, -.018, (.075, .125, .19)), (.058, -.014, .016, (.065, .115, .175)))):
    gsheet('body', gen(*col, .55), lambda u, v: tarp(u, v, y0, dx, dz, k), 34, 40, Y)
for u_ in (.03, .97): tube('body', tarp(np.full(30, u_), lin(.02, .98, 30), .060, -.014, .016, 2), .0035, gen(.30, .34, .38, .6), 5)
# a weathered board laid diagonally over the wheel house, one end on the floor
bd_ = cr(A([(-.48, FY + .022, -1.02), (-.66, FY + .128, -1.45), (-.735, FY + .212, -1.70), (-.70, FY + .130, -2.02), (-.62, FY + .022, -2.26)]), lin(0, 1, 6))
a_, b_ = A([-.52, FY + .022, -1.05]), A([-.73, FY + .215, -1.66]); d_ = unit(b_ - a_); e_ = a_ + d_ * 1.38
box('body', (a_ + e_) / 2, (.140, .036, 1.38), gen(.24, .195, .14, .92), .004, np.stack([unit(np.cross(Y, d_)), unit(np.cross(d_, unit(np.cross(Y, d_)))), d_], 1))
for o_ in (-.04, .035): tube('body', [a_ + unit(np.cross(Y, d_)) * o_ + A([0, .0195, 0]) + d_ * .02, e_ + unit(np.cross(Y, d_)) * o_ * .8 + A([0, .0195, 0]) - d_ * .04], .0012, gen(.12, .095, .07, .95), 4)
# ================================================================ tired springs: it stands 25 mm lower behind on the driver's side
for i, (P, N, *r_) in enumerate(PARTS['body']): # (positions alone: the slope is a degree at most, and normals worked out anew from slivers are noise)
    P = P.copy(); P[..., 1] -= .025 * np.clip((1.45 - P[..., 2]) / 3.15, 0, 1) * np.clip((P[..., 0] + .95) / 1.90, 0, 1); PARTS['body'][i] = (P, N, *r_)
# ================================================================ wheels (their own frame: x = outward, 0 = middle of the tyre): 15-inch steel, eight round holes, five nuts
WHL = steel((.66, .665, .65), .40); flat = lambda q: np.hypot(q[:, 0], q[:, 1]); hd = lambda r: np.interp(r, [0, .052, .070, .086, .104, .140, .155, .166, .176], [.026, .026, .022, .020, .040, .044, .034, .012, .002])
holes = [circle(.0255, 26) + A([math.cos(a), math.sin(a)]) * .1225 for a in [i * math.pi / 4 + .39 for i in range(8)]]
panel('wheel', WHL, lambda q: np.stack([hd(flat(q)), q[:, 0], q[:, 1]], 1), circle(.174, 72), holes + [circle(.040, 24)], out=X, grid=.012, roll=.0025, lip=.004, holelip=.007, edge=.008)
lathe('wheel', [(.196, .0880), (.2040, .0915), (.2070, .0870), (.2055, .0820), (.1990, .0795), (.1945, .0730), (.1910, .0620), (.1870, .0500), (.1765, .0360), (.1745, .0060), (.1750, -.0400), (.1900, -.0700), (.1950, -.0850), (.2040, -.0880)], WHL, (0, 0, 0), X, 80)
lathe('wheel', [(.160, -.080), (.160, -.020), (.152, -.008), (.095, .002), (.060, .012), (.042, .014)], steel((.14, .11, .09), .92), (0, 0, 0), X, 48)
for i in range(5): a = i * 1.25664 + .3; lathe('wheel', [(.0125, .022), (.0120, .033), (.0100, .041), (.0062, .042), (.0060, .052), (0, .0525)], steel((.24, .21, .18), .8), (0, .0680 * math.cos(a), .0680 * math.sin(a)), X, 6, sharp=20)
lathe('wheel', [(.040, .012), (.039, .046), (.035, .056), (.028, .060), (.018, .062), (.016, .068), (0, .069)], steel((.28, .24, .20), .72), (0, 0, 0), X, 28); lathe('wheel', [(.0042, .186), (.0042, .212), (.0052, .214), (0, .216)], RUB, (.068, 0, 0), Y, 8)
for i in range(3): a = 1.1 + i * 2.3; box('wheel', (.0885, .2035 * math.cos(a), .2035 * math.sin(a)), (.012, .012, .030), satin(.85), .002, turn(X, math.degrees(a)), seg=1) # balance weights
# the centre caps: dished, dull, rust at the edge. A second sort on one wheel
lathe('cap0', [(.0940, .0300), (.0955, .0360), (.0935, .0420), (.0880, .0460), (.0850, .0560), (.0760, .0760), (.0640, .0860), (.0440, .0930), (.0200, .0960), (0, .0968)], chrome(.56), (0, 0, 0), X, 64)
lathe('cap0', [(.0500, .0925), (.0480, .0955), (.0445, .0940)], satin(.8), (0, 0, 0), X, 48)
lathe('cap1', [(.0990, .0320), (.1005, .0400), (.0960, .0455), (.0900, .0450), (.0840, .0520), (.0620, .0640), (.0580, .0800), (.0500, .0880), (.0300, .0900), (.0270, .0960), (0, .0970)], chrome(.66), (0, 0, 0), X, 64)
lathe('still', [(.158, -.084), (.166, -.086), (.166, -.074), (.158, -.072)], FRAME, (0, 0, 0), X, 48); lathe('still', [(0, -.090), (.10, -.090), (.166, -.084)], FRAME, (0, 0, 0), X, 36)
box('still', (-.045, .095, -.06), (.05, .10, .09), RUSTY, .012)
# ================================================================ tyres, 235/75R15: square shoulders with blocks, a moulded side wall with its ring and our own lettering
def side_h(r): return np.interp(r, [.196, .204, .214, .232, .262, .290, .312, .330, .342, .350], [.0900, .1000, .1035, .1145, .1188, .1172, .1142, .1110, .1065, .0990]) + .0028 * np.exp(-((r - .304) / .0042) ** 2) + .0022 * np.exp(-((r - .224) / .0045) ** 2) + .0012 * np.exp(-((r - .333) / .003) ** 2)
RS = np.unique(np.r_[.196, .200, .206, .214, .219, .224, .229, .234, .248, .262, .278, .292, .298, .301, .304, .307, .310, .318, .328, .333, .338, .346, .350])
def tyre_mesh(part, kind):
    T = ('tyre', (.030, .028, .026, 1))
    for s in (1, -1): # the side walls
        def wall(u, v, s=s): a = u * 2 * math.pi; r = np.interp(v, lin(0, 1, len(RS)), RS); return V3(s * side_h(r), r * np.cos(a), r * np.sin(a))
        gsheet(part, T, wall, 97, len(RS), lambda P, s=s: np.broadcast_to(A([s * 1., 0, 0]), P.shape))
    # the tread: blocks and grooves, cut square
    nb = 40 if kind == 0 else 30; frac = A([0, .09, .12, .30, .50, .62, .86, .89]) if kind == 0 else A([0, .14, .19, .40, .60, .78, .93, .97])
    ang = np.concatenate([(i + frac) / nb for i in range(nb)] + [[1.]]) * 2 * math.pi
    hs = [-.099, -.082, -.066, -.050, -.046, -.040, -.036, -.014, -.008, .008, .014, .036, .040, .046, .050, .066, .082, .099] if kind == 0 else [-.099, -.080, -.060, -.052, -.046, -.028, -.022, -.004, .004, .022, .028, .046, .052, .060, .080, .099]
    H = A(hs); Rm = lambda h: np.interp(np.abs(h), [0, .060, .082, .092, .099], [.3655, .3645, .3615, .3575, .350])
    AA, HH = np.meshgrid(ang, H, indexing='ij'); ph = (AA / (2 * math.pi) * nb) % 1
    if kind == 0:
        groove = ((np.abs(np.abs(HH) - .043) < .0036)) | ((np.abs(HH) > .048) & (((ph + .35 * (HH > 0) + (np.abs(HH) - .05) * 3.0) % 1) < .12)) | ((np.abs(HH) < .009) & (((ph + .5) % 1) < .10)) | ((np.abs(np.abs(HH) - .011) < .004) & (ph > .46) & (ph < .66))
    else: # the odd one out: a mud-and-snow block pattern
        groove = (np.abs(np.abs(HH) - .049) < .0045) | ((((ph + np.abs(HH) * 4.2) % 1) < .19) & (np.abs(HH) > .004)) | (np.abs(HH) < .0045)
    RR = Rm(HH) - .0085 * groove
    P = V3(HH, RR * np.cos(AA), RR * np.sin(AA)); i, j = np.meshgrid(np.arange(len(ang) - 1), np.arange(len(H) - 1), indexing='ij'); i, j = i.ravel(), j.ravel()
    tri = np.concatenate([np.stack([P[i, j], P[i + 1, j], P[i + 1, j + 1]], 1), np.stack([P[i, j], P[i + 1, j + 1], P[i, j + 1]], 1)])
    fn = unit(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])); c = tri.mean(1); rad = c * [0, 1, 1]; fn *= np.where((fn * unit(rad)).sum(1, keepdims=True) < -.05, -1, 1)
    add(part, tri, np.repeat(fn[:, None], 3, 1), T)
    # shoulder to side wall
    for s in (1, -1):
        def sh(u, v, s=s): a = u * 2 * math.pi; h = .099; r = .350 + 0 * a; return V3(s * (.099 + 0 * v), r * np.cos(a), r * np.sin(a))
    # raised lettering round the outer side wall: invented
    def ring_text(text, h, r0, a0, out=1):
        k = mark(part); words(part, text, h, .0012, lambda p, c=0.: V3(np.asarray(p, float)[..., 0], np.asarray(p, float)[..., 1], 0 * np.asarray(p, float)[..., 0] + c), T, .0003, gap=1.12)
        def bend_(Q): u, v, w = Q[:, 0], Q[:, 1], Q[:, 2]; r = r0 + v; a = a0 - u / r0; return np.stack([out * (side_h(r) + .0006 + w), r * np.cos(a), r * np.sin(a)], 1)
        warp(part, k, bend_)
    ring_text('BAYSIDE  RADIAL', .024, .268, 0.0); ring_text('P235/75R15  104S', .017, .268, math.pi * .86); ring_text('TUBELESS  STEEL BELTED', .009, .318, math.pi * .5); ring_text('MAX LOAD 900 KG', .009, .236, math.pi * 1.45)
tyre_mesh('tyre', 0); tyre_mesh('tyreR', 1)
save(ROOT + '/assets-src/biscayne/cars/mule_body.npz')
