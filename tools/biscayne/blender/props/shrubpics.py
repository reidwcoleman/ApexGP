"""Leaf pictures of hedges, shrubs and flowers (called from shoot.py CARDS).  Two sorts:
  sprigs: what stands out of a plant, cut out;   mats: a square metre of the closed skin of a clipped or dense shrub, seen straight on, that repeats without a seam (leafpics.py gives it a height in place of a hole, see mats.ts `skin`)"""
import math, numpy as np
from kit import *
import palms
def T_(): import shoot; return shoot
SOUND = {'022g': 20}   # of these sets only the first so many leaves are taken: one spotted or yellow leaf in a repeating square is what the eye finds again
def one(t, kind): return int(t.r.integers(0, SOUND[kind])) if kind in SOUND else None
def tile(groups, m=.62):
    """copies all round, so that the square repeats"""
    out = []
    for g in groups:
        n = len(g['p']); P, F, k = [], [], 0
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                q = g['p'] + V(ox, oy, 0); f = g['f']; c = q[f].mean(1); f = f[(np.abs(c[:, 0]) < m) & (np.abs(c[:, 1] - .5) < m)]
                if len(f): P.append(q); F.append(f + k); k += n
        r = k // n; o = {**g, 'p': np.concatenate(P), 'f': np.concatenate(F)}
        for a in ('n', 't', 'c', 'thin'): o[a] = np.concatenate([g[a]] * r)
        out.append(o)
    return out
def mat(seed, kind, leaf, shoots, per=7, tint=(1, 1, 1), wide=1., deep=.11, young=.12, stiff=.5, spread=1.):
    """shoots packed side by side, each a rosette of leaves turned toward the light; the lower ones are darker"""
    s = T_(); t = s.Twig(seed); r = t.r; tint = np.asarray(tint, float)
    for i in range(shoots):
        x, y = (i * .7548777) % 1 - .5 + r.normal(0, .02), (i * .5698403) % 1 + r.normal(0, .02); z = -deep * r.random() ** .8; k = 1 + z / deep * .52; a0 = r.random() * 6.283; fresh = r.random() < young and k > .75
        for j in range(per):
            q = (j + .5) / per; a = a0 + j * 2.4; out = leaf * (.15 + .5 * q) * spread; c = tint * k * (V(1.22, 1.14, .95) if fresh else V(1, 1, 1)) * (.80 + .28 * (1 - q))
            t.leaf(V(x + math.cos(a) * out, y + math.sin(a) * out + leaf * .1, z + leaf * .35 * (1 - q)), a + r.normal(0, .25), leaf * r.normal(1, .12) * (.8 + .3 * q), kind, tint=c, wide=wide, tilt=stiff, vary=.12, roll=one(t, kind))
    g = tile(t.done()); sx, sy = palms.STRIP['green']; P = np.array([[-2, -1, -.3], [2, -1, -.3], [2, 2, -.3], [-2, 2, -.3]], float); u = np.array([[(sx + 60) / 2048, (sy + 8) / 2048]] * 4)
    g.append(dict(p=P, n=np.array([[0, 0, 1.]] * 4), t=u, c=np.array([[.30, .30, .26]] * 4), thin=np.zeros(4), f=np.array([[0, 1, 2], [0, 2, 3]]), img=f'{BUILD}/palmbase.png')); return g
def tips(seed, kind, leaf, shoots, tint=(1, 1, 1), wide=1., per=11, look='brown', lean=.75, reach=(.45, .90), raw=False):
    """a handful of young shoots side by side, leafy from their feet up: the ragged edge of a hedge"""
    s = T_(); t = s.Twig(seed); r = t.r; ends = []
    for i in range(shoots):
        q = (i + .5) / shoots * 2 - 1; q += r.normal(0, .06); L = r.uniform(*reach) * (1 - .30 * q * q); a = math.pi / 2 - q * lean; n = max(4, int(per * L / .75)); P = [V(q * .17, .0, r.normal(0, .05))]
        for k in range(8): a += r.normal(0, .06) + q * -.03; P.append(P[-1] + V(math.cos(a), math.sin(a), 0) * L / 8)
        P = np.array(P); wide_ = np.abs(P[:, 0]).max(); P[:, 0] *= min(1, r.uniform(.33, .38) / max(wide_, .01)); t.stem(P, .006, .003, look)
        for k in range(n * 2):
            u = (k + .5) / (n * 2) * 8; j = min(7, int(u)); p = P[j] + (P[j + 1] - P[j]) * (u - j); d = P[j + 1] - P[j]; aa = math.atan2(d[1], d[0]); sd = 1 if k % 2 else -1; h = u / 8; t.leaf(p + V(0, 0, r.normal(.0, .03)), aa + sd * math.radians(62 - 34 * h + r.normal(0, 12)), leaf * r.normal(1, .13) * (1 - .30 * h ** 3), kind, tint=np.asarray(tint) * (.74 + .34 * h) * (V(1.12, 1.08, .97) if h > .8 else 1), wide=wide, tilt=.55, vary=.1, roll=one(t, kind))
        t.leaf(P[-1], a, leaf * .8, kind, tint=np.asarray(tint) * V(1.2, 1.13, .96), wide=wide, tilt=.4, roll=one(t, kind)); ends.append(P[-1])
    if raw: return t, ends
    return t.done()
def bracts(t, at, r0, col, n=9):
    """a loose head of bougainvillea: papery bracts in threes, a tiny cream flower in the middle of some"""
    r = t.r
    for i in range(n):
        a, q = r.random() * 6.283, r.random() ** .5 * r0; c = np.asarray(at) + V(math.cos(a) * q, math.sin(a) * q * .85, .03 + .05 * r.random()); a1 = r.random() * 6.28; k = r.uniform(.72, 1.12)
        for j in range(3): t.leaf(c, a1 + j * 2.094, r0 * .62, 'pale', tint=np.asarray(col) * k * r.uniform(.9, 1.08), wide=1.15, tilt=.75)
def bougain(seed=5, col=(1.20, .30, .82)):
    """three long canes that arch over to one side, leaves in pairs all along, heads of bracts on the outer two thirds"""
    s = T_(); t = s.Twig(seed); r = t.r
    for i, (x0, a, L, bend) in enumerate(((-.02, 1.72, 1.02, -.75), (.0, 1.38, .98, -.55), (-.02, 1.98, .82, .35), (.02, 1.10, .74, -.6), (0, 1.58, .70, -.2))):
        P = [V(x0, .0, r.normal(0, .03))]
        for k in range(14): a += bend / 14 + r.normal(0, .05); P.append(P[-1] + V(math.cos(a), math.sin(a), 0) * L / 14)
        P = np.array(P); P[:, 0] = np.clip(P[:, 0], -.44, .44); t.stem(P, .0055, .0022, 'brown')
        for k in range(46):
            u = (k + .5) / 46 * 14; j = min(13, int(u)); p = P[j] + (P[j + 1] - P[j]) * (u - j); d = P[j + 1] - P[j]; aa = math.atan2(d[1], d[0]); sd = 1 if k % 2 else -1; h = u / 14; t.leaf(p + V(0, 0, r.normal(0, .03)), aa + sd * math.radians(r.uniform(35, 85)), r.uniform(.052, .078) * (1 - .3 * h), '004', tint=V(.95, 1.0, .85) * r.uniform(.8, 1.15), tilt=.6)
        for k in range(8): u = r.uniform(.30, 1) * 13.9; j = int(u); p = P[j] + (P[j + 1] - P[j]) * (u - j); bracts(t, p + V(r.normal(0, .035), r.normal(0, .035), .02), r.uniform(.052, .08), col, 9)
    return t.done()
def hibiscus(seed=6):
    t, ends = tips(seed, '004', .135, 9, tint=(.80, .86, .72), wide=1.05, per=9, lean=.7, reach=(.40, .86), raw=True); r = t.r
    for k in (0, 2, 4, 5, 7):
        p = ends[k] + V(r.normal(0, .02), -.05, 0); a0 = r.random() * 6.28
        for i in range(5): t.leaf(V(p[0], p[1], .16), a0 + i * 1.2566, .092, 'pale', tint=V(1.25, .20, .20) * r.uniform(.85, 1.1), wide=1.35, tilt=.22)
        for i in range(5): t.leaf(V(p[0], p[1], .185), a0 + i * 1.2566, .030, 'pale', tint=V(.55, .05, .08), wide=1.2, tilt=.2)
        t.stem([V(p[0], p[1], .19), V(p[0] + .025, p[1] + .045, .26)], .006, .004, 'pale', (1.4, 1.15, .3))
    return t.done()
def ixora(seed=7, col=(1.35, .36, .16)):
    """domes of small four-petalled flowers over dense dark leaves"""
    t, ends = tips(seed, '022g', .13, 10, tint=(.60, .68, .56), wide=1.1, per=10, lean=.7, reach=(.45, .88), raw=True); r = t.r
    for k in (0, 1, 3, 5, 6, 8, 9):
        c, R = ends[k], r.uniform(.07, .095)
        k0 = r.uniform(.85, 1.1)
        for j in range(46):
            a, q = j * 2.39996, ((j + .5) / 46) ** .5; p = V(c[0] + math.cos(a) * q * R, c[1] + math.sin(a) * q * R * .85, .14 + .07 * (1 - q * q)); a1 = r.random() * 1.57
            for i in range(4): t.leaf(p, a1 + i * 1.5708, .019, 'pale', tint=np.asarray(col) * k0 * r.uniform(.8, 1.15) * (1 - .25 * q), wide=.95, tilt=.35)
    return t.done()
def croton(seed=61):
    """long leathery leaves in whorls on stiff stems: green when young, then yellow, orange and wine red with bright veins"""
    s = T_(); t = s.Twig(seed); r = t.r; C = [V(1.9, .95, .6), V(2.0, .52, .55), V(1.25, .20, .5), V(.85, .85, .7), V(1.7, 1.25, .6), V(.85, .16, .45), V(.75, .80, .6)]
    for i, x in enumerate((-.24, -.08, .10, .26)):
        h = .52 + .20 * r.random(); t.stem(np.array([V(x * .3, .0, 0), V(x * .8, h * .5, 0), V(x, h, 0)]), .009, .006, 'brown'); ck = int(r.integers(0, 7))
        for j in range(34):
            q = j / 34; a = math.pi / 2 + (-1 if j % 2 else 1) * (1 - q) * r.uniform(.7, 1.9) - x * .6 + r.normal(0, .15); y = h * (.35 + .65 * q); k = C[(ck + int(3 * q) + int(r.integers(0, 2))) % 7]; t.leaf(V(x * (.5 + .5 * y / h), y, .1 * q + r.normal(0, .02)), a, r.uniform(.20, .29), '022g', tint=k * r.uniform(.75, 1.05), wide=.62, tilt=.45, roll=one(t, '022g'))
    return t.done()
def philo(seed=71):
    """one great leaf of a split-leaf philodendron, lying along x: fingers left and right of a pale rib"""
    m = Mesh(0); r = np.random.default_rng(seed); sx, sy = palms.STRIP['green']; W = 1.79
    def lobe(x0, a, L, w, bend):
        n = 12; t = np.linspace(0, 1, n); A = a + bend * t; d = np.stack([np.cos(A), np.sin(A)], 1); C = V(x0, 0)[None] + np.vstack([[0, 0], np.cumsum(d[1:] * L / (n - 1), 0)]); ww = w * (.62 + .5 * np.sin(np.pi * np.clip(t * .9 + .05, 0, 1))) * (1 - t ** 4) ** .6; s_ = np.stack([-d[:, 1], d[:, 0]], 1); vs = np.linspace(-1, 1, 5); G = np.stack([np.c_[C + s_ * (v * ww)[:, None], .03 * abs(v) + .02 * np.sin(t * 9)] for v in vs], 1); U = np.stack([np.stack([(sx + 20 + t * 420) / 2048, np.full(n, (sy + 11 + 7 * (.55 + .4 * v)) / 2048)], 1) for v in vs], 1); c = np.stack([np.broadcast_to(V(.80, .98, .66) * (1.18 if v == 0 else 1.0), (n, 3)) for v in vs], 1); m.grid(G, U, col=c, flip=False)
    for i in range(10):
        q = i / 9; x = .20 + q * 1.22; L = (.50 * math.sin(math.pi * min(1, q * .72 + .28)) + .10)
        for sd in (-1, 1): lobe(x, sd * math.radians(118 - 92 * q + r.normal(0, 3)), L * r.uniform(.94, 1.05), .098, -sd * .32)
    lobe(1.30, 0, .40, .07, 0); lobe(.02, 0, 1.6, .022, 0); d = m.done(); k = d['p'].copy(); k[:, 1] = np.clip(k[:, 1], -.495, .495); return [dict(p=k, n=np.where(d['n'][:, 2:] < 0, -d['n'], d['n']), t=d['t'], c=d['c'], f=d['f'], img=BUILD + '/palmbase.png')]
