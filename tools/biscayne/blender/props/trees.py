"""Broadleaf trees and garden plants.  blender -b --python trees.py -- [name ...]
A tree grows the way real ones do: twig ends reach for free light inside the crown (space colonisation), limbs thicken by what they carry, sprays of leaves (cards photographed by shoot.py) sit on the ends."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import palms, shoot, bpy
def uvbox(name): b = shoot.CARDS[name][1]; return np.array([b[0] + 2, b[1] + 2, b[2] - 2, b[3] - 2]) / 2048
CODE = {0: 0, 1: 1, 2: 8}   # layer of the leaf pictures -> number in the vertex (2..7 are trunks)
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
def grow(rng, trunk, pts, step=.42, reach=2.6, kill=.7, up=.05, steps=70):
    """trunk: list of polylines already standing. returns nodes, parents"""
    N, par = [], []
    for line in trunk:
        for i, p in enumerate(line): N.append(np.asarray(p, float)); par.append(-1 if i == 0 else len(N) - 2)
    live = np.asarray(pts).copy()
    for _ in range(steps):
        if not len(live): break
        P = np.array(N); d = np.linalg.norm(live[:, None] - P[None], axis=2); j = d.argmin(1); m = d[np.arange(len(live)), j]; use = m < reach
        if not use.any(): reach *= 1.5; continue
        for k in np.unique(j[use]): v = unit(live[use & (j == k)] - P[k]).sum(0); q = P[k] + unit(v + rng.normal(0, .22, 3) + V(0, up, 0)) * step; N.append(q); par.append(int(k))
        P2 = np.array(N[len(P):]); live = live[(np.linalg.norm(live[:, None] - P2[None], axis=2) > kill).all(1)]
    return np.array(N), np.array(par)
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
        keep = r > rmin; line = [l for l, q in zip(line, keep) if q]; r = r[keep]
        if len(line) < 2: continue
        st = [1, 2, 4][m.lod]; ix = sorted(set(list(range(0, len(line), st)) + [len(line) - 1])); P = N[[line[q] for q in ix]]; r = r[ix]; sd = [12, 7, 4][m.lod] if r.max() > .12 else [7, 4, 3][m.lod] if r.max() > .04 else [4, 3, 3][m.lod]; L = m.lod; m.lod = 0; w = np.stack([np.clip(P[:, 1] / 8, 0, 1), np.clip((.09 - r) / .09, 0, 1) * .35 * swayk, np.zeros(len(P)), 0 * r], 1); m.tube(P, r, sd, False, w=w, up=V(1, 0, .01)); m.lod = L; t = m.t[-1]; rr = max(r.max(), .01); wraps = max(1, round(rr * 6.28 / .9)); m.t[-1] = np.stack([t[:, 0] / rr / 6.2832 * wraps, t[:, 1] * vk], 1); m.c[-1][:, :3] = np.asarray(tint)
def crown_points(rng, n, c, r, hollow=.55, flat=0.):
    d = unit(rng.normal(size=(n * 3, 3))); q = rng.random(n * 3) ** (1 / 3) * (1 - hollow) + hollow; p = d * q[:, None]; p = p[p[:, 1] > -.55 + flat][:n]; lump = 1 + .16 * np.sin(p[:, 0] * 5 + 1) * np.cos(p[:, 2] * 6) + .1 * np.sin(p[:, 1] * 9); return np.asarray(c) + p * np.asarray(r) * lump[:, None]
def crown_masses(rng, n, c, r, k, low=-.62, size=.36, flat=.62):
    """an old street tree carries its leaves in separate masses, each a flat dome on its own limb, with sky between them"""
    C = []; i = 0   # (the lowest masses only far out: a skirt round a free trunk)
    while len(C) < k and i < 4000:
        i += 1; d = unit(rng.normal(size=3)); d[1] = abs(d[1]) * .95 if rng.random() < .62 else d[1]
        if d[1] < low or (d[1] < -.2 and math.hypot(d[0], d[2]) < .75): continue
        p = d * rng.uniform(.58, .72) * V(1, 1, 1)
        if all(np.linalg.norm((p - q) * V(1, 1.15, 1)) > size * 1.02 for q in C): C.append(p)
    P = []
    for q in C:
        e = unit(rng.normal(size=(n * 2 // len(C), 3))); e[:, 1] = np.where(rng.random(len(e)) < .75, np.abs(e[:, 1]), e[:, 1]); s = size * rng.uniform(.8, 1.2); P.append(q + e * (rng.random(len(e)) ** .4)[:, None] * V(s, s * flat, s))
    P = np.concatenate(P); P = P[rng.permutation(len(P))[:n]]; return np.asarray(c) + P * np.asarray(r)
def tree(name, seed, H, W, fork, r0, lay, leaf, ncard, size, tint=(1, 1, 1), limbs_n=4, roots=0, npts=520, vk=.6, flat=0., btint=(1, 1, 1), lean=.15, open_=.45, far=None, masses=11, msize=.4, dark=.5, nl=(1, .36, .17), sl=(1, 1.5, 2.05)):
    rng = np.random.default_rng(seed); c = V(0, fork + (H - fork) * .52, 0); rr = V(W / 2, (H - fork) * .56, W / 2); pts = crown_masses(rng, npts, c, rr, masses, size=msize); ph = rng.random() * 6; base = [V(lean * math.sin(q * 2 + ph) * q, q * fork, lean * math.cos(q * 1.7 + ph) * q) for q in np.linspace(0, 1, 6)]; base[0][1] = -.3; lines = [base]
    N, par = grow(rng, lines, pts); kids = np.zeros(len(N), int); np.add.at(kids, par[par >= 0], 1); R = np.full(len(N), .008); ar = np.zeros(len(N))
    for i in range(len(N) - 1, -1, -1):
        if kids[i] == 0: ar[i] = .0085 ** 2.25
        R[i] = ar[i] ** (1 / 2.25)
        if par[i] >= 0: ar[par[i]] += ar[i]
    k = r0 / R.max(); R = np.where(R * k > .02, R * k, np.maximum(R, R * k)); R[0] = R[1] * 1.5
    props = []   # a banyan: the trunk is a bundle of grown-together roots, and more of them stand under the limbs. Each one ends inside wood at the top and in the ground at the foot, whatever the level
    if roots:
        r3 = np.random.default_rng(seed + 31); at = lambda y: np.array([np.interp(y, [p[1] for p in base], [p[k] for p in base]) for k in range(3)])
        for i in range(8): a = i / 8 * 6.283 + r3.normal(0, .18); q = r3.uniform(.42, .78); rr0 = r3.uniform(.13, .25); top = fork * r3.uniform(.86, 1.02); props.append((np.array([at(y) * V(1, 0, 1) + V(math.cos(a + tw) * o, y, math.sin(a + tw) * o) for y, o, tw in ((-.3, q * 1.35, 0), (.25, q * 1.02, .05), (top * .45, q * .72, .16), (top * .8, q * .5, .26), (top, r0 * .3, .3))]), np.array([1.7, 1.15, .95, .9, .75]) * rr0))
        far_ = [i for i in range(len(N)) if R[i] > .062 and N[i][1] > fork * 1.02 and 1.7 < math.hypot(N[i][0], N[i][2]) < W * .33]; r3.shuffle(far_); took = []
        for i in far_:
            p = N[i]
            if len(took) >= roots or any(math.hypot(*(p - q)[[0, 2]]) < 1.15 for q in took): continue
            took.append(p); rr0 = min(R[i] * .8, r3.uniform(.032, .085)); j = r3.normal(0, .10, (4, 2)); h = p[1]; props.append((np.array([(p[0] + j[0, 0], -.3, p[2] + j[0, 1]), (p[0] + j[0, 0], .2, p[2] + j[0, 1]), (p[0] + j[1, 0], h * .4, p[2] + j[1, 1]), (p[0] + j[2, 0] * .5, h * .8, p[2] + j[2, 1] * .5), tuple(p)]), np.array([2., 1.25, 1., 1., 1.35]) * rr0))
    pass; tips = np.where(kids == 0)[0]; near = np.array([i for i in range(len(N)) if R[i] < .035 and N[i][1] > fork * .9], int); out = []
    for lod in (0, 1, 2):
        m = Mesh(lod); r2 = np.random.default_rng(seed + 9); limbs(m, N, par, R, lay, H, btint, vk, [.014, .035, .07][lod]); n = int(ncard * nl[lod]); tp = tips[N[tips][:, 1] > fork * 1.55] if roots else tips; pool = np.r_[tp, near[N[near][:, 1] > fork * 1.55]] if roots else np.r_[tips, near] if len(near) else tips; pick = r2.permutation(pool); pick = np.resize(pick, n); d = unit(N[pick] - N[np.maximum(par[pick], 0)] + unit(N[pick] - c) * .35); q = np.linalg.norm((N[pick] - c) / rr, axis=1) + (N[pick][:, 1] - c[1]) / rr[1] * .22; dp = 1 - dark * np.clip((.92 - q) / .5, 0, 1); g = .8 * .82 * size * (sl[lod] - 1); cards(m, N[pick] - d * .1 - unit(d + unit(N[pick] - c)) * g, d, c - V(0, rr[1] * .35, 0), leaf if lod == 0 else far or leaf, size * sl[lod], r2, tint, deep=dp, per=1)
        for P, q in props: m.lay = lay; m.tube(P, q, 9, False, w=np.stack([np.clip(P[:, 1] / 8, 0, 1)] + [np.zeros(len(P))] * 3, 1), up=V(1, 0, .01)); t = m.t[-1]; rx = q.max(); m.t[-1] = np.stack([t[:, 0] / rx / 6.2832, t[:, 1] * vk], 1); m.c[-1][:, :3] = np.asarray(btint)
        out.append(m)
    save(name, out, dict(H=H, kind='plant'), rays=12, reach=2.2, floor=False, power=.75)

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
    TR = {'tree_oak_a': dict(seed=3, H=9.5, W=12.5, fork=2.7, r0=.27, lay=5, leaf='oak_n', far=['oak_f', 'oak_g'], ncard=470, size=1.45, npts=560, masses=15, msize=.38), 'tree_oak_b': dict(seed=14, H=8, W=9.5, fork=2.4, r0=.2, lay=5, leaf='oak_n', far=['oak_g', 'oak_f'], ncard=330, size=1.4, npts=420, masses=12, msize=.41, lean=.35), 'tree_gumbo': dict(seed=8, H=10, W=9, fork=2.8, r0=.25, lay=6, leaf='gumbo_n', far='gumbo_f', ncard=330, size=1.45, npts=420, masses=12, msize=.38, lean=.3, dark=.35), 'tree_fig': dict(seed=5, H=11, W=16, fork=3.0, r0=.52, lay=7, leaf='ficus_n', far='ficus_f', ncard=760, size=1.75, roots=7, npts=760, masses=15, msize=.38), 'tree_seagrape': dict(seed=6, H=4.0, W=4.6, fork=.7, r0=.085, lay=7, leaf='grape_n', far='grape_f', ncard=300, size=.95, npts=230, masses=9, msize=.42, nl=(1, .55, .34), sl=(1, 1.22, 1.5), dark=.6)}
    for n, a in TR.items():
        if want(n): tree(n, **a)
    SH = {'bush_bougain': dict(seed=2, H=2.0, W=2.5, leaf='bougain', n=130, size=.8, arch=.5), 'bush_hibiscus': dict(seed=3, H=1.6, W=1.6, leaf='hibiscus', n=70, size=.75), 'bush_ixora': dict(seed=4, H=.85, W=1.1, leaf='ixora', n=60, size=.5), 'bush_seagrape': dict(seed=5, H=1.5, W=2.0, leaf='grape_n', far='grape_f', n=95, size=.85), 'bush_green': dict(seed=6, H=1.2, W=1.4, leaf='hedge', n=90, size=.55), 'bush_liriope': dict(seed=7, H=.42, W=.6, leaf='liriope', n=14, size=.5, stems=0), 'bush_seaoats': dict(seed=8, H=.9, W=.9, leaf='seaoats', n=8, size=1.05, stems=0), 'hedge_a': dict(seed=9, H=1.15, W=0, leaf='hedge', n=130, size=.62, box=(2, .8), tint=(.86, .84, .86)), 'hedge_b': dict(seed=10, H=.62, W=0, leaf='ficus_n', far='ficus_f', n=84, size=.6, box=(2, .6), tint=(.86, .84, .86))}
    for n, a in SH.items():
        if want(n): shrub(n, **a)
    garden(want)
