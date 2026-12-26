"""Broadleaf trees and garden plants.  blender -b --python trees.py -- [name ...]
A tree grows the way real ones do: twig ends reach for free light inside the crown (space colonisation), limbs thicken by what they carry, sprays of leaves (cards photographed by shoot.py) sit on the ends."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import palms, shoot
def uvbox(name): b = shoot.CARDS[name][1]; return np.array([b[0] + 2, b[1] + 2, b[2] - 2, b[3] - 2]) / 2048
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
def cards(m, spots, dirs, centre, name, size, rng, tint=(1, 1, 1), round_=.6, bend=.22, per=1, col=None, phase=None, sway=.8, foot=.18, flat=None):
    """sprays of leaves: the stalk end at `spots`, growing along `dirs`; their light normals lean outward from the crown's middle, which makes a crown read as one soft body"""
    names = [name] if isinstance(name, str) else name; n = 3 if m.lod == 0 else 2
    for i, (p, d) in enumerate(zip(spots, dirs)):
        for q in range(per):
            u0, v0, u1, v1 = uvbox(names[int(rng.integers(0, len(names)))]); dd = unit(d + rng.normal(0, .42, 3) * (flat is None)); out = unit(p - centre + 1e-3); side = unit(np.cross(dd, unit(out + rng.normal(0, .55, 3)) if flat is None else flat)); nn = np.cross(side, dd); s = size * rng.uniform(.75, 1.2); fl = rng.random() < .5; P, T, N, W = [], [], [], []; ph = rng.random() if phase is None else phase; b = bend * rng.uniform(.4, 1.4)
            for j in range(n):
                y = j / (n - 1)
                for k in range(n): x = k / (n - 1) - .5; c = p + dd * (y - foot) * s + side * x * s - nn * (b * s * (4 * x * x * .5 + y * y * .7)); P.append(c); T.append((u0 + (u1 - u0) * (x + .5 if not fl else .5 - x), v1 - (v1 - v0) * y)); N.append(unit(nn * (1 if nn @ out > 0 else -1) * (1 - round_) + out * round_ + side * x * .5 + V(0, .12, 0))); W.append((min(1, max(0, c[1] / 8)), sway * (.35 + .65 * y), ph, y * .5))
            m.grid(np.array(P).reshape(n, n, 3), np.array(T).reshape(n, n, 2), w=np.array(W).reshape(n, n, 4), col=np.broadcast_to(np.clip(np.asarray(tint) * rng.normal(.97, .07), 0, 1), (n, n, 3)), N=np.array(N).reshape(n, n, 3), flip=False); m.c[-1][:, 3] = 1 / 255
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
def tree(name, seed, H, W, fork, r0, lay, leaf, ncard, size, tint=(1, 1, 1), limbs_n=4, roots=0, npts=520, vk=.6, flat=0., btint=(1, 1, 1), lean=.15, open_=.45):
    rng = np.random.default_rng(seed); c = V(0, fork + (H - fork) * .52, 0); rr = V(W / 2, (H - fork) * .56, W / 2); pts = crown_points(rng, npts, c, rr, open_, flat); ph = rng.random() * 6; base = [V(lean * math.sin(q * 2 + ph) * q, q * fork, lean * math.cos(q * 1.7 + ph) * q) for q in np.linspace(0, 1, 6)]; base[0][1] = -.3; lines = [base]
    if roots:  # a banyan stands on many trunks: roots let down from the limbs
        for i in range(roots): a = i / roots * 6.283 + rng.normal(0, .2); q = W * rng.uniform(.10, .27); x, z = math.cos(a) * q, math.sin(a) * q; lines.append([V(x, -.3, z), V(x * .98, fork * .5, z * .98), V(x * .9, fork * 1.05, z * .9), V(x * .85, fork * 1.5, z * .85)])
    N, par = grow(rng, lines, pts); kids = np.zeros(len(N), int); np.add.at(kids, par[par >= 0], 1); R = np.full(len(N), .008); ar = np.zeros(len(N))
    for i in range(len(N) - 1, -1, -1):
        if kids[i] == 0: ar[i] = .0085 ** 2.25
        R[i] = ar[i] ** (1 / 2.25)
        if par[i] >= 0: ar[par[i]] += ar[i]
    k = r0 / R.max(); R = np.where(R * k > .02, R * k, np.maximum(R, R * k)); R[0] = R[1] * 1.5
    if roots: st = np.where(par < 0)[0]; sub = np.arange(len(N)); [R.__setitem__(slice(a, a + 4), R[a:a + 4].clip(.04, .06 + .10 * rng.random() ** 2)) for a in st[1:]]
    pass; tips = np.where(kids == 0)[0]; near = np.array([i for i in range(len(N)) if R[i] < .035 and N[i][1] > fork * .9]); out = []
    for lod in (0, 1, 2):
        m = Mesh(lod); r2 = np.random.default_rng(seed + 9); limbs(m, N, par, R, lay, H, btint, vk, [.014, .035, .07][lod] * (1.6 if roots and lod else 1)); n = [ncard, int(ncard * .55), int(ncard * .27)][lod]; pool = np.r_[tips, near] if len(near) else tips; pick = r2.permutation(pool); pick = np.resize(pick, n); d = unit(N[pick] - N[np.maximum(par[pick], 0)] + unit(N[pick] - c) * .35); cards(m, N[pick] - d * .1, d, c - V(0, rr[1] * .35, 0), leaf, size * [1, 1.28, 1.8][lod], r2, tint); out.append(m)
    save(name, out, dict(H=H, kind='plant'), rays=12, reach=2.2, floor=False, power=.75)

def shrub(name, seed, H, W, leaf, n, size, tint=(1, 1, 1), box=None, stems=6, arch=0., mix=None):
    """a mound (or, with box, a clipped hedge block one length long) of sprays over a dark heart"""
    out = []
    for lod in (0, 1, 2):
        rng = np.random.default_rng(seed); m = Mesh(lod); k = [n, int(n * .45), int(n * .18)][lod]; sz = size * [1, 1.45, 2.1][lod]; c = V(0, H * .3, 0); S, D = [], []
        for i in range(k):
            if box:  # sprays laid flat on the clipped faces, a little proud and a little askew
                L, B = box; f = (i * .61803) % 1; top = f < .34; z = rng.uniform(-.5, .5) * B if top else (1 if i % 2 else -1) * B * .5; y = H if top else rng.uniform(.0, 1) * H; x = ((i * .7548777) % 1 - .5) * L; o = V(0, 1, 0) if top else V(0, .1, np.sign(z)); a = rng.random() * 6.283 if top else rng.normal(math.pi / 2, .5); tn = V(math.cos(a), 0, math.sin(a)) if top else V(math.cos(a), math.sin(a), 0); S.append((V(x, y, z) - tn * sz * .32 + o * rng.uniform(-.07, .035), unit(o + rng.normal(0, .28, 3)))); D.append(tn)
            else: d = unit(rng.normal(size=3) + V(0, .55, 0)); d[1] = abs(d[1]); q = rng.random() ** .4 * .8; p = V(0, H * .08, 0) + d * V(W / 2, H * .72, W / 2) * q; S.append(p); D.append(unit(d + V(0, .4 - arch * 1.4 * q, 0)))
        if box:
            for (p, o), tn in zip(S, D): cards(m, [p], [tn], p - o * 9, leaf, sz, rng, tint, round_=.55, sway=.1, bend=.1, flat=o)
        else: cards(m, np.array(S), np.array(D), c, leaf, sz, rng, tint, round_=.5, sway=.35)
        if box:
            L, B = box; m.lay = palms and 0; g = m; sx, sy = palms.STRIP['green']; m.mat((.36, .4, .32)); b = .09; v = len(m.p); m.box((0, H * .46, 0), (L, H * .92, B - b * 2), 0); m.t[-1] = m.t[-1] * 0 + [(sx + 200) / 2048, (sy + 6) / 2048]; m.w[-1][:] = 0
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
    TR = {'tree_oak_a': dict(seed=3, H=9.5, W=11.5, fork=2.6, r0=.27, lay=5, leaf=['oak_a', 'oak_b'], ncard=900, size=1.2), 'tree_oak_b': dict(seed=14, H=8, W=9, fork=2.3, r0=.2, lay=5, leaf=['oak_b', 'oak_a'], ncard=620, size=1.15, lean=.35), 'tree_gumbo': dict(seed=8, H=10, W=9, fork=2.8, r0=.25, lay=6, leaf='gumbo', ncard=520, size=1.3, open_=.3, lean=.3), 'tree_fig': dict(seed=5, H=11, W=16, fork=3.0, r0=.46, lay=7, leaf='ficus', ncard=1300, size=1.5, roots=14, npts=700, flat=.15), 'tree_seagrape': dict(seed=6, H=4.0, W=4.6, fork=.7, r0=.085, lay=7, leaf='seagrape', ncard=380, size=.72, npts=190)}
    for n, a in TR.items():
        if want(n): tree(n, **a)
    SH = {'bush_bougain': dict(seed=2, H=2.0, W=2.5, leaf='bougain', n=130, size=.8, arch=.5), 'bush_hibiscus': dict(seed=3, H=1.6, W=1.6, leaf='hibiscus', n=70, size=.75), 'bush_ixora': dict(seed=4, H=.85, W=1.1, leaf='ixora', n=60, size=.5), 'bush_seagrape': dict(seed=5, H=1.5, W=2.0, leaf='seagrape', n=80, size=.7), 'bush_green': dict(seed=6, H=1.2, W=1.4, leaf='hedge', n=90, size=.55), 'bush_liriope': dict(seed=7, H=.42, W=.6, leaf='liriope', n=14, size=.5, stems=0), 'bush_seaoats': dict(seed=8, H=.9, W=.9, leaf='seaoats', n=12, size=1.05, stems=0), 'hedge_a': dict(seed=9, H=1.15, W=0, leaf='hedge', n=150, size=.62, box=(2, .8)), 'hedge_b': dict(seed=10, H=.62, W=0, leaf='ficus', n=110, size=.5, box=(2, .6))}
    for n, a in SH.items():
        if want(n): shrub(n, **a)
    garden(want)
