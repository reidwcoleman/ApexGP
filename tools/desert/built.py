# (run inside land.py) what people brought up here: take-offs of planks, flags, a hut to start from, an arch to finish under; and the one arch that was here before them
SPOTS = []; WD = (255, 240, 220, 0.); ST = (90, 92, 96); RED = (206, 44, 34, 0.); CRM = (238, 226, 200, 0.); TEAL = (24, 104, 110, 0.); ORG = (226, 110, 38, 0.); P3 = lambda s, d, zz: (*map(float, at(s, d)), float(zz)); zt = lambda s: float(np.interp(s, np.arange(n) * DS, z))
def post(s, d, z0, z1, r=.05, mat='planks', tint=WD): tube(m, P3(s, d, z0), P3(s, d, z1), r, mat, tint, 6, None, True)
def deck(a, b, w=1.95):
    """planks over the shape of the trail, boarded in at the sides"""
    ss = np.arange(a, b + .01, .4); ss[-1] = b; ch, sx, sy = m.chart(b - a, 2 * w, .07)
    for s0, s1 in zip(ss, ss[1:]):
        z0, z1 = zt(s0) + .004, zt(s1) + .004; u0, u1 = s0 - a, s1 - a; m.quad(P3(s0, -w, z0), P3(s1, -w, z1), P3(s1, w, z1), P3(s0, w, z0), 'planks', WD, [(0, u0), (0, u1), (2 * w, u1), (2 * w, u0)], [(ch, u0 * sx, 0), (ch, u1 * sx, 0), (ch, u1 * sx, 2 * w * sy), (ch, u0 * sx, 2 * w * sy)])
        for d, f in ((w, 1), (-w, -1)):
            g0, g1 = min(gs(s0, d * 1.1), z0) - .7, min(gs(s1, d * 1.1), z1) - .7; g_ = [P3(s0, d, g0), P3(s1, d, g1), P3(s1, d, z1 + .02), P3(s0, d, z0 + .02)]; uv = [(g0, u0), (g1, u1), (z1, u1), (z0, u0)]; g_, uv = (g_, uv) if f < 0 else (g_[::-1], uv[::-1]); m.quad(*g_, 'planks', (225, 205, 180, 0), uv)
    [tube(m, P3(s0, d, zt(s0) + .03), P3(s1, d, zt(s1) + .03), .045, 'planks', (214, 190, 160, 0), 5) for d in (w, -w) for s0, s1 in zip(ss, ss[1:])]
ed = np.flatnonzero(np.diff(np.r_[0, wood.astype(int), 0])); runs = list(zip(ed[::2], ed[1::2]))
for a, b in runs:
    s0, s1 = a * DS, (b - 1) * DS; lip = b < n - 1 and z[min(n - 1, b + 6)] < z[b - 1] - .3; s1 = (b - 1 + (2 if lip else 0)) * DS if lip else s1; deck(s0, min(s1, (b - 1) * DS), 1.95 if s0 > 5 else 2.05)
    if lip:       # the face of it, over the drop
        s1 = (b - 1) * DS; zl = zt(s1); x = s1 + .02; dp = 4.2; m.quad(P3(x, 1.95, zl - dp), P3(x, -1.95, zl - dp), P3(x, -1.95, zl), P3(x, 1.95, zl), 'planks', (232, 212, 186, 0), [(0, 0), (3.9, 0), (3.9, dp), (0, dp)]); m.quad(P3(s1 - .16, -1.95, zt(s1 - .16) + .012), P3(s1, -1.95, zl + .012), P3(s1, 1.95, zl + .012), P3(s1 - .16, 1.95, zt(s1 - .16) + .012), 'cloth', RED); m.quad(P3(x + .02, 1.95, zl - .30), P3(x + .02, -1.95, zl - .30), P3(x + .02, -1.95, zl), P3(x + .02, 1.95, zl), 'cloth', RED)
        row = R.randrange(4); uvb = (0, 1 - (row + 1) * .125 + .004, .5, 1 - row * .125 - .004); m.quad(P3(x + .03, 1.7, zl - 1.2), P3(x + .03, -1.7, zl - 1.2), P3(x + .03, -1.7, zl - .38), P3(x + .03, 1.7, zl - .38), 'sign', (255, 255, 255, 0.), [(uvb[0], uvb[1]), (uvb[2], uvb[1]), (uvb[2], uvb[3]), (uvb[0], uvb[3])])
        for d in (-1.95, 1.95): tube(m, P3(s1, d, zl - 4.6), P3(s1, d, zl + .1), .075, 'planks', (205, 180, 150, 0), 7, None, True); tube(m, P3(s1, d, zl - 3.4), P3(s1 - 2.6, d, zt(s1 - 2.6) - .3), .055, 'planks', (205, 180, 150, 0), 6)
# lips and landings of dirt: painted lines to aim between
for j in J:
    s = j['s'] + j['gap']; [m.quad(P3(s + .1, d - .28, zt(s + .1) + gs(s, d) - zt(s) + .02), P3(s + .28, d - .28, zt(s + .28) + gs(s, d) - zt(s) + .02), P3(s + .28, d + .28, zt(s + .28) + gs(s, d) - zt(s) + .02), P3(s + .1, d + .28, zt(s + .1) + gs(s, d) - zt(s) + .02), 'cloth', RED) for d in (-1.5, 1.5)]
def flag(s, d, zz, hgt, c, lean=.0):
    """a tall feather flag, bent by the wind"""
    x, y = at(s, d); a = R.uniform(-.4, .4) + math.atan2(*tan[I(s)][::-1]); ux, uy = math.cos(a), math.sin(a); tube(m, (x, y, zz - .3), (x, y, zz + hgt), .022, 'iron', ST, 5); K = 9; wd = lambda t: .72 * (1 - .75 * max(0, t - .72) / .28) if t > .02 else .55
    for i in range(K):
        t0, t1 = i / K, (i + 1) / K; w0, w1 = wd(t0), wd(t1); b0, b1 = .10 * math.sin(t0 * 7 + s), .10 * math.sin(t1 * 7 + s); z0, z1 = zz + hgt * (.22 + .78 * t0), zz + hgt * (.22 + .78 * t1); g_ = [(x, y, z0), (x + ux * w0 - uy * b0, y + uy * w0 + ux * b0, z0 - .05), (x + ux * w1 - uy * b1, y + uy * w1 + ux * b1, z1 - .05), (x, y, z1)]; cc = c if not 2 < i < 5 else CRM; m.quad(*g_, 'cloth', cc); m.quad(g_[1], g_[0], g_[3], g_[2], 'cloth', cc)
CO = (TEAL, ORG, RED, CRM); k = 0
for j in J:
    for s in (j['s'] - 9, j['s'] - 1.5, j['s'] + j['gap'] + 1, j['s'] + j['gap'] + 11):
        for d in (-6.3, 6.3):
            if slot[I(s)] or gap[I(s)] or R.random() < .25 or abs(zat(*at(s, d)) - gs(s, d)) > .8 or slope(*at(s, d * 1.12)) > 1.: continue
            flag(s, d, zat(*at(s, d)), R.uniform(3.2, 4.3), CO[k % 4]); k += 1
def banner(s0, s1, d, row, half, face):
    if max(abs(zat(*at(q, d)) - gs(q, math.copysign(5.9, d))) for q in (s0, s1)) > 1.3: return
    p0, p1 = at(s0, d), at(s1, d); u, v = (p1, p0) if face > 0 else (p0, p1); f = Frame(tuple(map(float, u)), tuple(map(float, v))); zg0, zg1 = zat(*u), zat(*v); r0, r1 = 1 - (row + 1) * .125 + .004, 1 - row * .125 - .004; a, b = .5 * half + .004, .5 * half + .496; L = f.L
    g_ = [(*f.P(.03, 0)[:2], zg0 + .12), (*f.P(L - .03, 0)[:2], zg1 + .12), (*f.P(L - .03, 0)[:2], zg1 + 1.02), (*f.P(.03, 0)[:2], zg0 + 1.02)]; m.quad(*g_, 'sign', (255, 255, 255, 0.), [(a, r0), (b, r0), (b, r1), (a, r1)]); m.quad(g_[1], g_[0], g_[3], g_[2], 'cloth', RED); [tube(m, (*f.P(x, -.02)[:2], zz), (*f.P(x, -.02)[:2], zz + 1.08), .024, 'iron', (150, 154, 158), 5) for x, zz in ((.02, zg0), (L - .02, zg1))]
bi = 0
for s in np.arange(fin - 62, fin + 46, 3.6):
    for d in (6.2, -6.2): banner(s, s + 3.55, d, bi % 8, (bi // 8 + (d > 0)) % 2, 1 if d < 0 else -1); bi += 1
for j in J:
    if j['name'] in ('First table', 'One', 'Two', 'Three'):
        for s in np.arange(j['s'] + 1, j['s'] + j['gap'] + 6, 3.6):
            for d in (6.4, -6.4):
                if R.random() < .7: banner(s, s + 3.55, d, bi % 8, (bi // 8 + (d > 0)) % 2, 1 if d < 0 else -1); bi += 1
def gate(s, hgt, half, row):
    """truss legs and a banner across"""
    zz = zt(s); f = Frame(tuple(map(float, at(s, half))), tuple(map(float, at(s, -half)))); G0 = [zat(*at(s, half)) if half > 6 else gs(s, half), zat(*at(s, -half)) if half > 6 else gs(s, -half)]
    for u, g0 in ((0, G0[0]), (f.L, G0[1])):
        for dx in (-.16, .16):
            for dw in (-.16, .16): tube(m, (*f.P(u + dx, 0, dw)[:2], g0 - .2), (*f.P(u + dx, 0, dw)[:2], zz + hgt + .9), .026, 'iron', (170, 172, 176), 6)
        for q in np.arange(g0, zz + hgt + .5, .5):
            for dw in (-.16, .16): tube(m, (*f.P(u - .16, 0, dw)[:2], q), (*f.P(u + .16, 0, dw)[:2], q + .5), .013, 'iron', (170, 172, 176), 4)
    r0, r1 = 1 - (row + 1) * .125 + .004, 1 - row * .125 - .004
    for dw, fl in ((.2, 0), (-.2, 1)):
        for a, b, hf in ((.18, f.L / 2, 0), (f.L / 2, f.L - .18, 1)): g_ = [(*f.P(a, 0, dw)[:2], zz + hgt), (*f.P(b, 0, dw)[:2], zz + hgt), (*f.P(b, 0, dw)[:2], zz + hgt + (b - a) / 4), (*f.P(a, 0, dw)[:2], zz + hgt + (b - a) / 4)]; uv = [(0 + .5 * hf, r0), (.5 + .5 * hf, r0), (.5 + .5 * hf, r1), (0 + .5 * hf, r1)]; g_, uv = (g_, uv) if not fl else ([g_[1], g_[0], g_[3], g_[2]], uv); m.quad(*g_, 'sign', (255, 255, 255, 0.), uv)
gate(fin, 4.6, 5.4, 0)
# the hut on the mesa
for s in (.3, 4.6):
    for d in (-1.9, 1.9): post(s, d, zt(s) - .4, zt(s) + (2.95 if s < 1 else 3.3), .07)
g_ = [P3(-.2 if 0 else 0., -2.3, zt(0) + 2.9), P3(5.3, -2.3, zt(4) + 3.36), P3(5.3, 2.3, zt(4) + 3.36), P3(0, 2.3, zt(0) + 2.9)]; m.quad(*g_, 'rust', (255, 235, 220, 0), [(0, 0), (0, 5.3), (4.6, 5.3), (4.6, 0)]); m.quad(*g_[::-1], 'planks', (200, 180, 160, 0), [(0, 0), (4.6, 0), (4.6, 5.3), (0, 5.3)])
for d in (-1.95, 1.95): [tube(m, P3(.3, d, zt(1) + q), P3(4.6, d, zt(4) + q), .045, 'planks', (215, 190, 160, 0), 5) for q in (.55, 1.05)]
m.quad(P3(4.95, 2.1, zt(4) + 2.62), P3(4.95, -2.1, zt(4) + 2.62), P3(4.95, -2.1, zt(4) + 3.3), P3(4.95, 2.1, zt(4) + 3.3), 'sign', (255, 255, 255, 0.), [(0, .879), (.5, .879), (.5, .996), (0, .996)]); m.quad(P3(4.9, -2.1, zt(4) + 2.62), P3(4.9, 2.1, zt(4) + 2.62), P3(4.9, 2.1, zt(4) + 3.3), P3(4.9, -2.1, zt(4) + 3.3), 'cloth', RED)
# shade for the people at the finish
for s, d in ((fin - 20, 11), (fin - 6, -11.5), (fin + 14, 12), (fin + 30, -11)):
    x, y = at(s, d); 
    if slope(x, y) > .7: continue
    zz = max(zat(x + a, y + b) for a in (-1.5, 1.5) for b in (-1.5, 1.5)); c = CO[k % 4]; k += 1; q = [(x - 1.6, y - 1.6), (x + 1.6, y - 1.6), (x + 1.6, y + 1.6), (x - 1.6, y + 1.6)]; [tube(m, (*a, zz - .8), (*a, zz + 2.2), .022, 'iron', (200, 200, 204), 5) for a in q]
    for a, b in zip(q, q[1:] + q[:1]): m.add([(*a, zz + 2.2), (*b, zz + 2.2), (x, y, zz + 3.1)], (0, 0, 1.), [(0, 0), (3, 0), (1.5, 2)], 'cloth', c, [(0, 1, 2), (0, 2, 1)]); m.quad((*a, zz + 1.95), (*b, zz + 1.95), (*b, zz + 2.2), (*a, zz + 2.2), 'cloth', c); m.quad((*b, zz + 1.95), (*a, zz + 1.95), (*a, zz + 2.2), (*b, zz + 2.2), 'cloth', c)
# the arch: a bridge of rock the weather has left standing over the trail
sa = dict((b, a) for a, b in json.loads(str(C['marks'])))['The arch'] + 15; ca, ra = 72, 26; base_a = zt(sa); G_ = np.zeros((ca + 1, ra + 1, 3)); ax_ = np.array([*nrm[I(sa)], 0.]); fo = np.array([*tan[I(sa)], 0.]); upv = np.array([0, 0, 1.]); c0 = np.array([*at(sa), base_a - 3.])
for i in range(ca + 1):
    t = i / ca * math.pi; cen = c0 + ax_ * math.cos(t) * 13.2 + upv * math.sin(t) * 15.5; out_ = ax_ * math.cos(t) * .85 + upv * math.sin(t); out_ /= np.linalg.norm(out_); wd = 2.1 + 2.9 * abs(math.cos(t)) ** 1.7
    for j in range(ra + 1): u = j / ra * 2 * math.pi; G_[i, j] = cen + (out_ * math.cos(u) * wd * .82 + fo * math.sin(u) * wd * 1.25)
q_ = G_.reshape(-1, 3); nz_ = noise(q_[:, 0:1] + q_[:, 2:] * .7, q_[:, 1:2] + q_[:, 2:] * .4, 4.5, 90, 4)[:, 0] - .5; bd = noise(q_[:, 2:] * 1., q_[:, 2:] * 0 + 5, 1.3, 91, 2)[:, 0] - .5; cen_ = np.repeat(np.array([c0 + ax_ * math.cos(i / ca * math.pi) * 13.2 + upv * math.sin(i / ca * math.pi) * 15.5 for i in range(ca + 1)]), ra + 1, 0); dr = q_ - cen_; dr /= np.linalg.norm(dr, axis=1, keepdims=True); jn = np.arange(len(q_)) % (ra + 1) == ra; amt = nz_ * 2.3 + bd * .8; amt[jn] = amt[np.flatnonzero(jn) - ra]; q_ = q_ + dr * amt[:, None]; f = []
for i in range(ca):
    for j in range(ra): a = i * (ra + 1) + j; b = a + ra + 1; f += [(a, a + 1, b + 1), (a, b + 1, b)]
f = np.array(f); N_ = normals(q_, f); N_[jn] = N_[np.flatnonzero(jn) - ra]
if (N_ * dr).sum() < 0: f = f[:, ::-1]; N_ = -N_
put(q_, N_, q_[:, [0, 2]] % 32, f, 'ground', (*WH, 0.))
# people: where the big moments are, on ground they could stand on
def crowd(s0, s1, dens, r0=6.9, r1=11.):
    for s in np.arange(s0, s1, .55):
        for sd in (1, -1):
            for r in np.arange(r0, r1, .95):
                if R.random() > dens * (1 - .5 * (r - r0) / (r1 - r0)): continue
                x, y = at(s + R.uniform(-.3, .3), sd * (r + R.uniform(-.3, .3))); i = I(s); dz = zat(x, y) - gs(s, sd * W)
                if slot[i] or gap[i] or T.query((x, y))[0] < 6.5 or slope(x, y) > .62 or not -2.6 < dz < 4.5: continue
                SPOTS.append([round(float(x), 2), round(float(y), 2), round(zat(x, y) - .03, 2), round(float(math.atan2(*(p[i] - np.array((x, y)))[::-1])), 2), round(float(s), 1)])
for j in J:
    if not slot[I(j['s'])]: crowd(j['s'] - 5, j['at'] + 6, .22 if j['name'] in ('Canyon gap', 'The big one', 'Three') else .13)
crowd(fin - 26, fin + 34, .30, 7.1, 10.5); crowd(6, 26, .10); SPOTS.sort(key=lambda q: q[4])
if len(SPOTS) > 420: SPOTS = sorted(R.sample(SPOTS, 420), key=lambda q: q[4])
