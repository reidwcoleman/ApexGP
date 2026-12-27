"""Garden plants, hedges and beds.  blender -b --python trees.py -- [name ...]      (the broad trees are in crowns.py, which uses cards, limbs and trim from here)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import palms, shoot, bpy
def uvbox(name): b = shoot.CARDS[name][1]; return np.array([b[0] + 2, b[1] + 2, b[2] - 2, b[3] - 2]) / 2048
CODE = {0: 10, 1: 1, 2: 8}   # layer of the leaf pictures -> number in the vertex (0 = palm blades, 2..7 and 9 are trunks, 10 = sprays on the palm picture)
_trim = {}
def trim(name, n):
    """how wide a card really is at each of its n rows (from the picture's alpha): clear corners cost as much as leaves, so they are cut off. returns [(y, left, right)] in shares of the card, y from the stalk up"""
    if (name, n) in _trim: return _trim[name, n]
    im = bpy.data.images.load(f'{BUILD}/card_{name}.png', check_existing=True); W, H = im.size; a = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H, W, 4)[..., 3] > .4; rows = np.where(a.any(1))[0]; y0, y1 = rows[0] / H, (rows[-1] + 1) / H; out = []; cut = [y0 + (y1 - y0) * i / (n - 1) for i in range(n)]; k = n - 1
    need = [[1., 0.] for _ in range(n)]
    for i in range(k):
        b = a[int(cut[i] * H):max(int(cut[i + 1] * H), int(cut[i] * H) + 1)]; c = np.where(b.any(0))[0]; l, q = (c[0] / W, (c[-1] + 1) / W) if len(c) else (.4, .6)
        for e in (i, i + 1): need[e] = [min(need[e][0], l), max(need[e][1], q)]
    # the ends may be narrower than the band beside them: slide them in while no leaf is lost
    for e, nb, band in ((0, 1, 0), (n - 1, n - 2, k - 1)):
        lo, hi = int(cut[band] * H), int(cut[band + 1] * H); ys = np.arange(lo, hi)
        for side in (0, 1):
            best = need[e][side]
            for t in np.linspace(need[e][side], .5, 14):
                f = (ys / H - cut[nb]) / (cut[e] - cut[nb]); x = need[nb][side] + (t - need[nb][side]) * f; xi = np.clip((x * W).astype(int), 0, W - 1); lost = sum((a[y, :i] if side == 0 else a[y, i:]).sum() for y, i in zip(ys, xi)); 
                if lost > a[lo:hi].sum() * .012: break
                best = t
            need[e][side] = best
    _trim[name, n] = [(c, l, q) for c, (l, q) in zip(cut, need)]; return _trim[name, n]
def cards(m, spots, dirs, centre, name, size, rng, tint=(1, 1, 1), round_=.6, bend=.22, per=1, col=None, phase=None, sway=.8, foot=.18, flat=None, deep=None):
    """sprays of leaves: the stalk end at `spots`, growing along `dirs`; their light normals lean outward from the crown's middle, which makes a crown read as one soft body"""
    names = [name] if isinstance(name, str) else name; n = 3; rows = {q: trim(q, n) for q in names}
    for i, (p, d) in enumerate(zip(spots, dirs)):
        for q in range(per):
            nm = names[int(rng.integers(0, len(names)))]; u0, v0, u1, v1 = uvbox(nm); dd = unit(d + rng.normal(0, .42, 3) * (flat is None)); out = unit(p - centre + 1e-3); side = unit(np.cross(dd, unit(out + rng.normal(0, .55, 3)) if flat is None else flat)); nn = np.cross(side, dd); s = size * rng.uniform(.75, 1.2); fl = rng.random() < .5; P, T, N, W = [], [], [], []; ph = rng.random() if phase is None else phase; b = bend * rng.uniform(.4, 1.4)
            for y, l, rr in rows[nm]:
                for k in range(n): x = l + (rr - l) * k / (n - 1) - .5; c = p + dd * (y - foot) * s + side * x * (-1 if fl else 1) * s - nn * (b * s * (4 * x * x * .5 + y * y * .7)); P.append(c); T.append((u0 + (u1 - u0) * (x + .5), v1 - (v1 - v0) * y)); N.append(unit(nn * (1 if nn @ out > 0 else -1) * (1 - round_) + out * round_ + side * x * .5 + V(0, .12, 0))); W.append((min(1, max(0, c[1] / 8)), sway * (.35 + .65 * y), ph, y * .5))
            m.grid(np.array(P).reshape(n, n, 3), np.array(T).reshape(n, n, 2), w=np.array(W).reshape(n, n, 4), col=np.broadcast_to(np.clip(np.asarray(tint) * rng.normal(.95, .08) * (1 if deep is None else deep[i]), 0, 1), (n, n, 3)), N=np.array(N).reshape(n, n, 3), flip=False); m.c[-1][:, 3] = CODE[shoot.CARDS[nm][0]] / 255
def limbs(m, N, par, R, lay, H, tint=(1, 1, 1), vk=.6, rmin=.012, sides=None, swayk=1.):
    """tubes along every chain, so thick limbs are smooth"""
    kids = [[] for _ in N]
    for i, p in enumerate(par):
        if p >= 0: kids[p].append(i)
    starts = [(i, -1) for i, p in enumerate(par) if p < 0]; m.lay = lay
    while starts:
        i, fr = starts.pop(); line = ([fr] if fr >= 0 else []) + [i]
        while kids[line[-1]]: k = sorted(kids[line[-1]], key=lambda q: -R[q]); starts += [(q, line[-1]) for q in k[1:]]; line.append(k[0])
        r = R[line].copy()
        if fr >= 0: r[0] = min(R[fr] * .85, r[1] * 1.35)
        keep = r > rmin; line = [l for l, q in zip(line, keep) if q]; r = r[keep]; cut = not keep.all()
        if len(line) < 2: continue
        if cut: r[-1] *= .22   # (what is too thin to draw is left out: the piece before it must end in a point, not in a sawn-off stump)
        st = [1, 2, 4][m.lod]; ix = sorted(set([q for q in range(len(line)) if q % st == 0 or (fr < 0 and N[line[q]][1] < 1.05)] + [len(line) - 1])); P = N[[line[q] for q in ix]]; r = r[ix]; sd = [18, 9, 5][m.lod] if fr < 0 and r.max() > .12 else [12, 7, 4][m.lod] if r.max() > .12 else [7, 4, 3][m.lod] if r.max() > .04 else [4, 3, 3][m.lod]; L = m.lod; m.lod = 0; w = np.stack([np.clip(P[:, 1] / 8, 0, 1), np.clip((.09 - r) / .09, 0, 1) * .35 * swayk, np.zeros(len(P)), 0 * r], 1); m.tube(P, r, sd, False, w=w, up=V(1, 0, .01)); m.lod = L; t = m.t[-1]; rr = max(r.max(), .01); wraps = max(1, round(rr * 6.28 / .9)); m.t[-1] = np.stack([t[:, 0] / rr / 6.2832 * wraps, t[:, 1] * vk], 1); m.c[-1][:, :3] = np.asarray(tint)
def shrub(name, seed, H, W, leaf, n, size, tint=(1, 1, 1), box=None, stems=6, arch=0., far=None):
    """a mound (or, with box, a clipped hedge block one length long) of sprays over a dark heart"""
    out = []
    for lod in (0, 1, 2):
        rng = np.random.default_rng(seed); m = Mesh(lod); k = [n, int(n * .45), int(n * .18)][lod]; sz = size * [1, 1.45, 2.1][lod]; leaf_ = leaf if lod == 0 else far or leaf; c = V(0, H * .3, 0); S, D = [], []
        for i in range(k):
            if box:  # sprays laid flat on the clipped faces, a little proud and a little askew
                L, B = box; f = (i * .61803) % 1; top = f < .34; z = rng.uniform(-.5, .5) * B if top else (1 if i % 2 else -1) * B * .5; y = H if top else rng.uniform(.0, 1) * H; x = ((i * .7548777) % 1 - .5) * L; o = V(0, 1, 0) if top else V(0, .1, np.sign(z)); a = rng.random() * 6.283 if top else rng.normal(math.pi / 2, .5); tn = V(math.cos(a), 0, math.sin(a)) if top else V(math.cos(a), math.sin(a), 0); S.append((V(x, y, z) - tn * sz * .32 + o * rng.uniform(-.07, .035), unit(o + rng.normal(0, .28, 3)))); D.append(tn)
            else: d = unit(rng.normal(size=3) + V(0, .55, 0)); d[1] = abs(d[1]); q = rng.random() ** .4 * .8; p = V(0, H * .08, 0) + d * V(W / 2, H * .72, W / 2) * q; S.append(p); D.append(unit(d + V(0, .4 - arch * 1.4 * q, 0)))
        if box:
            for (p, o), tn in zip(S, D): cards(m, [p], [tn], p - o * 9, leaf_, sz, rng, tint, round_=.55, sway=.1, bend=.1, flat=o)
        else: cards(m, np.array(S), np.array(D), c, leaf_, sz, rng, tint, round_=.5, sway=.35)
        if box:
            L, B = box; m.lay = palms and 0; g = m; sx, sy = palms.STRIP['green']; m.mat((.36, .4, .32)); b = .09; v = len(m.p); m.box((0, H * .46, 0), (L * .8, H * .92, B - b * 2), 0); m.t[-1] = m.t[-1] * 0 + [(sx + 200) / 2048, (sy + 6) / 2048]; m.w[-1][:] = 0
        elif lod < 2:
            m.lay = 7
            for i in range(stems): a = i / stems * 6.283 + rng.normal(0, .3); q = np.linspace(0, 1, 4); L = m.lod; m.lod = 0; m.tube(np.stack([np.cos(a) * W * .28 * q ** 1.4, -.05 + H * .62 * q, np.sin(a) * W * .28 * q ** 1.4], 1), .016 * (1 - q * .6) * (W / 1.5), 4, False, w=(0, .1, 0, 0)); m.lod = L; m.c[-1][:, :3] = V(.8, .68, .55)
        out.append(m)
    save(name, out, dict(kind='plant', **({'len': box[0]} if box else {})), rays=12, reach=.7, floor=False, power=.8)

def blade(m, at, az, e0, bend, L, w, name, fold=.35, ns=7, ph=0, tint=(1, 1, 1), stalk=0., r=.012, twist=0):
    """one big leaf (bird of paradise, agave) on its stalk"""
    ns = [ns, 4, 3][m.lod]; Ry = rot((0, 1, 0), -az); t = np.linspace(0, 1, ns + 1); e = e0 - bend * t ** 1.4; ds = L / ns; x = np.r_[0, np.cumsum(np.cos((e[1:] + e[:-1]) / 2) * ds)]; y = np.r_[0, np.cumsum(np.sin((e[1:] + e[:-1]) / 2) * ds)]; o = V(0, 0, 0)
    if stalk:
        q = np.linspace(0, 1, 5 if m.lod == 0 else 3); ee = min(1.52, e0 + .25); P = np.stack([math.cos(ee) * stalk * q ** 1.3, math.sin(ee) * stalk * q, 0 * q], 1); o = P[-1]; m.lay = 0; l = m.lod; m.lod = 0; m.tube(np.asarray(at) + P @ Ry.T, r * (1.3 - .5 * q), 4, False, w=np.stack([0 * q, q * .4, 0 * q + ph, 0 * q], 1)); m.lod = l; sx, sy = palms.STEM['green']; m.t[-1] = np.stack([(sx + 10 + m.t[-1][:, 1] * 150) / 2048, (sy + 6 + np.mod(m.t[-1][:, 0] * 300, 40)) / 2048], 1); m.c[-1][:, :3] = V(.85, .95, .8)
    C = o + np.stack([x, y, 0 * x], 1); T = np.stack([np.cos(e), np.sin(e), 0 * e], 1); U = np.stack([-np.sin(e), np.cos(e), 0 * e], 1); S = V(0, 0, 1)[None]; a = twist * t; S2 = S * np.cos(a)[:, None] + U * np.sin(a)[:, None]; U2 = U * np.cos(a)[:, None] - S * np.sin(a)[:, None]; b = uvbox(name); vs = (-1, 0, 1); P = np.stack([C + S2 * (v * w / 2) + U2 * (abs(v) * fold * w / 2) for v in vs], 1); T_ = np.stack([np.stack([b[0] + (b[2] - b[0]) * t, np.full_like(t, (b[1] + b[3]) / 2 + v * (b[3] - b[1]) / 2)], 1) for v in vs], 1); N = np.stack([unit(U2 - S2 * v * fold * .9) for v in vs], 1); W = np.stack([np.stack([0 * t, (.4 if stalk else 0) + t * .4 * (1 if stalk else .15), 0 * t + ph, 0 * t + (.3 if stalk else 0) * t], 1)] * 3, 1); m.grid(np.asarray(at) + P @ Ry.T, T_, w=W, col=np.broadcast_to(np.asarray(tint, float), P.shape), N=N @ Ry.T); m.c[-1][:, 3] = 1 / 255

def mulch(m, R=1.12, h=.09):
    """a low round heap of brown bark chips with a ragged rim"""
    r = np.random.default_rng(7); seg = [20, 12, 8][m.lod]; th = np.linspace(0, 6.28319, seg + 1); wob = 1 + .05 * np.sin(th * 3 + 1) + .035 * np.sin(th * 7); Q = [(1.0, -.05), (.93, .035), (.6, h), (.0, h * 1.15)]; P = np.array([[(a * R * w * math.cos(t), y, a * R * w * math.sin(t)) for t, w in zip(th, wob)] for a, y in Q]); m.lay = 4; m.grid(P, P[..., [0, 2]] * 1.7, w=np.zeros(P.shape[:2] + (4,)), col=np.broadcast_to(V(.56, .47, .40), P.shape), N=np.broadcast_to(V(0, 1, 0), P.shape) + P * V(.25, 0, .25)); m.lay = 0
def tuffet(m, rng, at, H, W, leaf, n, size, tint=(1, 1, 1), arch=0., tints=None):
    """one small mound of sprays at a place of a bed"""
    n = max(1, int(round(n * [1, .5, .26][m.lod]))); size = size * [1, 1.35, 1.8][m.lod]; S, D = [], []
    for i in range(n): d = unit(rng.normal(size=3) * V(1, .6, 1) + V(0, .8, 0)); q = rng.random() ** .5 * .7; S.append(V(0, H * .05, 0) + d * V(W / 2, H * .5, W / 2) * q); D.append(unit(d + V(0, .5 - arch, 0)))
    m.push(at)
    for a, b in zip(S, D): cards(m, np.array([a]), np.array([b]), V(0, H * .2, 0), leaf, size, rng, tints[int(rng.integers(0, len(tints)))] if tints else tint, round_=.5, sway=.25)
    m.pop()
def fern(m, rng, at, L=.62, n=11):
    for i in range([n, n * 2 // 3, n // 2][m.lod]): a = i * 2.4 + rng.normal(0, .25); blade(m, np.asarray(at) + V(math.cos(a) * .03, .02, math.sin(a) * .03), a, math.radians(rng.uniform(46, 82)), math.radians(rng.uniform(55, 95)), L * rng.uniform(.7, 1.15), L * rng.uniform(.21, .26) * [1, 1.2, 1.5][m.lod], 'fern', fold=.15, ns=5, ph=rng.random(), tint=V(.76, .67, 1.) * rng.uniform(.8, 1)); m.c[-1][:, 3] = CODE[0] / 255
def brom(m, rng, at, tint, L=.4):
    n = [15, 10, 6][m.lod]
    for i in range(n): a = i * 2.39996; k = (i + .5) / n; blade(m, np.asarray(at) + V(math.cos(a) * .02, .03, math.sin(a) * .02), a, math.radians(80 - 48 * k), math.radians(24 + 50 * k), L * rng.uniform(.85, 1.15), .075 * [1, 1.2, 1.5][m.lod], 'agave', fold=.7, ns=4, ph=rng.random(), tint=np.clip(np.asarray(tint) * (1.1 - .45 * k), 0, 1))
def beds(want):
    """what gardeners lay round the foot of a street tree: mulch and a ring of low plants, open in the middle for the trunk"""
    B = {'bed_liriope': 1, 'bed_ixora': 2, 'bed_fern': 3, 'bed_croton': 4, 'bed_mulch': 5}
    for name, k in B.items():
        if not want(name): continue
        out = []
        for lod in (0, 1, 2):
            rng = np.random.default_rng(k * 11); m = Mesh(lod); mulch(m)
            for ring, r, cnt in ((0, .82, 9), (1, .52, 5)):
                for i in range(cnt):
                    a = (i + ring * .5 + rng.normal(0, .14)) / cnt * 6.283; at = V(math.cos(a) * r * rng.uniform(.9, 1.06), .05, math.sin(a) * r * rng.uniform(.9, 1.06))
                    if k == 1: tuffet(m, rng, at, .32, .42, 'liriope', 7, .44, arch=.42)
                    elif k == 2: tuffet(m, rng, at, .5, .5, 'ixora', 9, .40)
                    elif k == 3: fern(m, rng, at, rng.uniform(.45, .62), 9)
                    elif k == 4: tuffet(m, rng, at, .55, .4, 'croton', 7, .45) if ring else brom(m, rng, at, [(1., .42, .5), (.95, 1., .7), (1., .55, .5)][i % 3], .36)
                    elif k == 5 and i % 4 == 0 and ring == 0: tuffet(m, rng, at, .25, .3, 'grass', 2, .3)
            out.append(m)
        save(name, out, dict(kind='plant'), rays=12, reach=.5, floor=True)
    for name, k in {'bed_strip_a': 1, 'bed_strip_b': 2, 'bed_strip_c': 3, 'bed_strip_d': 4}.items():   # two metres of planted strip with a low concrete rim, along the pavement
        if not want(name): continue
        out = []
        for lod in (0, 1, 2):
            rng = np.random.default_rng(k * 7); m = Mesh(lod); m.lay = 7; m.col = V(1.0, .98, .93)
            for c, z in (((0, .07, -.44), (2, .2, .1)), ((0, .07, .44), (2, .2, .1))): m.box(c, z, .012, uv=.6); m.w[-1][:] = 0
            m.lay = 4; m.grid(np.array([[(x, .10 + .03 * math.sin(x * 5 + z * 7), z) for z in (-.4, 0, .4)] for x in np.linspace(-1, 1, 7)]), np.array([[(x * 1.7, z * 1.7) for z in (-.4, 0, .4)] for x in np.linspace(-1, 1, 7)]), w=np.zeros((7, 3, 4)), col=np.broadcast_to(V(.56, .47, .40), (7, 3, 3)), N=np.broadcast_to(V(0, 1, 0), (7, 3, 3))); m.lay = 0
            for row in (0, 1):
                for i in range(5):
                    at = V(-.8 + i * .4 + rng.normal(0, .05), .10, (-.2 if row else .2) + rng.normal(0, .03))
                    if k == 1: tuffet(m, rng, at, .34, .44, 'liriope', 7, .47, arch=.42)
                    elif k == 2: tuffet(m, rng, at, .62, .5, ['grape_n' if lod == 0 else 'grape_f'], 7, .42, tint=(.70, .80, .66)) if row else tuffet(m, rng, at, .3, .4, 'liriope', 4, .4, arch=.2)
                    elif k == 3: tuffet(m, rng, at, .55, .5, 'ixora', 9, .42)
                    else: tuffet(m, rng, at, .6, .42, 'croton', 7, .46) if row else fern(m, rng, at, .42, 8)
            out.append(m)
        save(name, out, dict(kind='plant', len=2), rays=12, reach=.5, floor=True)
    if want('bush_areca'):   # the clump of thin yellow-green palms that hides every second wall in Miami
        out = []
        for lod in (0, 1, 2):
            rng = np.random.default_rng(31); m = Mesh(lod)
            for i in range([19, 14, 10][lod]):
                rr = np.random.default_rng(900 + i); a = i * 2.4 + rr.normal(0, .3); q = rr.random() ** .5; at = V(math.cos(a) * .42 * q, rr.uniform(.2, 1.5), math.sin(a) * .42 * q); m.lod = min(2, lod + 1); palms.frond(m, 'royal', rr, at, a + rr.normal(0, .4), math.radians(rr.uniform(62, 86)), math.radians(rr.uniform(38, 86)), twist=rr.normal(0, .4), droop=.55, k=rr.uniform(.42, .62), look='young' if rr.random() < .55 else 'green', w0=(0, 0), tint=V(1, .98, .80) * rr.uniform(.85, 1)); m.lod = lod
                if lod < 2: m.lay = 3; m.tube([V(at[0] * .7, -.1, at[2] * .7), at + V(0, .1, 0)], .028, 5, False, w=(0, 0, 0, 0)); m.c[-1][:, :3] = V(.95, 1., .62); m.lay = 0
            out.append(m)
        save('bush_areca', out, dict(kind='plant'), rays=10, reach=.8)
    if want('plant_travel'):   # traveller's palm: all its great leaves in one plane, like an open hand
        out = []
        for lod in (0, 1, 2):
            rng = np.random.default_rng(8); m = Mesh(lod); n = [17, 13, 10][lod]; m.lay = 2; m.tube([V(0, -.2, 0), V(0, .5, 0), V(0, 1.0, 0)], [.16, .14, .15], 9, False, w=(0, 0, 0, 0)); m.lay = 0
            for i in range(n):
                q = (i + .5) / n * 2 - 1; el = math.radians(90 - abs(q) * 74 + rng.normal(0, 2)); blade(m, V(q * .22, .9 + .25 * (1 - abs(q)), rng.normal(0, .03)), 0 if q > 0 else math.pi, el - .22, math.radians(rng.uniform(16, 44)), rng.uniform(1.5, 1.9), rng.uniform(.42, .5), 'bop', fold=.3, ns=6, ph=rng.random(), stalk=rng.uniform(1.5, 1.9), r=.03, tint=V(1, 1, .9) * rng.uniform(.8, 1), twist=rng.normal(0, .5) + 1.2)
            out.append(m)
        save('plant_travel', out, dict(kind='plant'), rays=10, reach=.8)
    if want('tuft'):
        out = []
        for lod in (0, 1, 2): rng = np.random.default_rng(5); m = Mesh(lod); [tuffet(m, rng, V(rng.normal(0, .12), -.03, rng.normal(0, .12)), .2, .22, 'grass', 2 if lod else 1, .30, arch=.2) for _ in range([5, 2, 1][lod])]; out.append(m)
        save('tuft', out, dict(kind='plant'), rays=10, reach=.3)
    if want('plant_fern'):
        out = []
        for lod in (0, 1, 2): rng = np.random.default_rng(9); m = Mesh(lod); fern(m, rng, V(0, 0, 0), 1.0, 20); out.append(m)
        save('plant_fern', out, dict(kind='plant'), rays=12, reach=.5)
    if want('bush_croton'):
        out = []
        for lod in (0, 1, 2): rng = np.random.default_rng(10); m = Mesh(lod); tuffet(m, rng, V(0, 0, 0), 1.35, 1.0, 'croton', 40, .58); out.append(m)
        save('bush_croton', out, dict(kind='plant'), rays=12, reach=.6)

def garden(want):
    if want('plant_bop'):
        out = []
        for lod in (0, 1, 2):
            rng = np.random.default_rng(3); m = Mesh(lod)
            for i in range([22, 16, 9][lod]): a = i * 2.4 + rng.normal(0, .2); q = rng.random(); blade(m, V(math.cos(a) * .22 * q, 0, math.sin(a) * .22 * q), a + rng.normal(0, .3), math.radians(rng.uniform(58, 84)), math.radians(rng.uniform(12, 45)), rng.uniform(.62, .85), rng.uniform(.25, .33), 'bop', ph=rng.random(), stalk=rng.uniform(.55, 1.0), tint=V(1, 1, .95) * rng.uniform(.8, 1), twist=rng.normal(0, .7))
            if lod < 2:
                for i in range(6 if lod == 0 else 4):
                    a = i * 1.1; h = rng.uniform(1.0, 1.35); p = V(math.cos(a) * .3, h, math.sin(a) * .3); m.lay = 0; m.rod(V(math.cos(a) * .08, 0, math.sin(a) * .08), p, .009, 4, False); m.t[-1] = m.t[-1] * 0 + [30 / 2048, 80 / 2048]; m.w[-1][:] = (0, .2, .3, 0); m.c[-1][:, :3] = V(.7, .85, .7)
                    fwd = unit(V(math.cos(a), .25, math.sin(a))); sd = unit(np.cross(fwd, V(0, 1, 0)))
                    def spike(d, l, w, col): q = p + d * l; m.raw([p - sd * w, p + sd * w, q, p + V(0, w * 1.6, 0)], [-sd, sd, d, V(0, 1, 0)], [[(1536 + 200) / 2048, 90 / 2048]] * 4, [(0, 1, 2), (0, 2, 3), (1, 3, 2)], col=col, w=(0, .3, .3, .2), lay=0)
                    spike(fwd, .2, .014, V(.55, .5, .42))
                    for j in range(4): spike(unit(fwd * (.5 - j * .22) + V(0, 1, 0) + sd * rng.normal(0, .15)), rng.uniform(.11, .15), .012, V(1.0, .55, .12) if j != 1 else V(.25, .3, .95))
            out.append(m)
        save('plant_bop', out, dict(kind='plant'), rays=14, reach=.6, floor=True)
    if want('plant_agave'):
        out = []
        for lod in (0, 1, 2):
            rng = np.random.default_rng(5); m = Mesh(lod); n = [38, 26, 13][lod]
            for i in range(n): a = i * 2.39996; k = (i + .5) / n; blade(m, V(math.cos(a) * .07, .06 + .1 * (1 - k), math.sin(a) * .07), a, math.radians(84 - 74 * k), math.radians(-6 + 26 * k), .72 * (.62 + .5 * k ** .6) * rng.normal(1, .04), .135, 'agave', fold=.55, ns=5, ph=rng.random(), tint=V(1, 1, 1) * rng.uniform(.88, 1))
            out.append(m)
        save('plant_agave', out, dict(kind='plant'), rays=16, reach=.5)
if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; want = lambda n: not only or any(n.startswith(o) for o in only); os.makedirs(BUILD, exist_ok=True)
    SH = {'bush_bougain': dict(seed=2, H=2.0, W=2.5, leaf='bougain', n=130, size=.8, arch=.5), 'bush_hibiscus': dict(seed=3, H=1.6, W=1.6, leaf='hibiscus', n=70, size=.75), 'bush_ixora': dict(seed=4, H=.85, W=1.1, leaf='ixora', n=60, size=.5), 'bush_seagrape': dict(seed=5, H=1.5, W=2.0, leaf='grape_n', far='grape_f', n=95, size=.85), 'bush_green': dict(seed=6, H=1.2, W=1.4, leaf='hedge', n=90, size=.55), 'bush_liriope': dict(seed=7, H=.42, W=.6, leaf='liriope', n=14, size=.5, stems=0), 'bush_seaoats': dict(seed=8, H=.9, W=.9, leaf='seaoats', n=8, size=1.05, stems=0), 'hedge_a': dict(seed=9, H=1.15, W=0, leaf='hedge', n=210, size=.50, box=(2, .8), tint=(.90, .88, .84)), 'hedge_c': dict(seed=21, H=1.5, W=0, leaf='grape_n', far='grape_f', n=250, size=.52, box=(2, .85), tint=(.70, .80, .66)), 'hedge_b': dict(seed=10, H=.62, W=0, leaf='ficus_n', far='ficus_f', n=130, size=.46, box=(2, .6), tint=(.86, .84, .86))}
    for n, a in SH.items():
        if want(n): shrub(n, **a)
    garden(want); beds(want)
