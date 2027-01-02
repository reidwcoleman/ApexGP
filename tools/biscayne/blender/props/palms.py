"""The palms: coconut, royal, sabal, date.  blender -b --python palms.py
Level 0: every leaflet is its own folded blade. Level 1: half as many, twice as wide. Level 2: fronds are curved cards cut out of a picture of the level 0 frond. (level 3, far away: pictures of the whole tree, bake.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
# places on the palm leaf picture, in dots of 2048 (see leafpics.py)
STRIP = {'young': (0, 0), 'green': (512, 0), 'yellow': (1024, 0), 'dead': (1536, 0)}; STEM = {'green': (0, 64), 'brown': (512, 64), 'orange': (1024, 64), 'pale': (1536, 64)}
CARD = {'coco': (0, 128, 2048, 480), 'royal': (0, 480, 2048, 736), 'date': (0, 736, 2048, 992), 'cocodead': (0, 992, 2048, 1248), 'fan': (0, 1248, 512, 1760), 'fandead': (512, 1248, 1024, 1760)}
PX = 1 / 2048
SPEC = {  # length, bare stalk share, leaflets a side, leaflet length, width, angle to the rib at foot and tip, lift, droop
    'coco': dict(L=5.0, bare=.17, n=72, ll=.96, lw=.056, a0=78, a1=26, lift=.26, droop=1.3, rib=.034, planes=1),
    'royal': dict(L=4.1, bare=.1, n=72, ll=.78, lw=.05, a0=70, a1=32, lift=.1, droop=1.25, rib=.04, planes=3),
    'date': dict(L=3.7, bare=.12, n=60, ll=.5, lw=.034, a0=58, a1=24, lift=.55, droop=.12, rib=.026, planes=2)}
prof = {'coco': lambda t: .5 + .62 * np.sin(np.pi * np.clip(t * .92 + .08, 0, 1)) ** .8 - .42 * t ** 3, 'royal': lambda t: .55 + .55 * np.sin(np.pi * np.clip(t * .9 + .08, 0, 1)) - .35 * t ** 3, 'date': lambda t: .42 + .7 * np.sin(np.pi * np.clip(t * .8 + .12, 0, 1)) - .3 * t ** 3}

def rachis(sp, e0, bend, ns=24):
    """the middle rib as a bent rod in its own plane: distance out, height, slope"""
    s = np.linspace(0, 1, ns + 1); e = e0 - bend * s ** 1.45; ds = sp['L'] / ns; x = np.r_[0, np.cumsum(np.cos((e[1:] + e[:-1]) / 2) * ds)]; y = np.r_[0, np.cumsum(np.sin((e[1:] + e[:-1]) / 2) * ds)]; return s, x, y, e

def frond(m, kind, rng, at, az, e0, bend, twist=0, droop=1., k=1., look='green', w0=(1, 0), ribs=True, ph=None, open_=1., tint=None):
    """one feather frond. at = foot, az = heading, e0 = first slope (rad), bend = how much it curls down, twist = roll about its own rib towards the tip"""
    sp = SPEC[kind]; lod = m.lod; s, x, y, e = rachis(sp, e0, bend); ph = rng.random() if ph is None else ph; Ry = rot((0, 1, 0), -az); at = np.asarray(at, float)
    def frame(t):
        px, py, ee = np.interp(t, s, x), np.interp(t, s, y), np.interp(t, s, e); T = np.stack([np.cos(ee), np.sin(ee), 0 * ee], -1); S = np.zeros_like(T); S[..., 2] = 1; U = np.cross(S, T); r = (twist * t ** 1.3)[..., None]; S2 = S * np.cos(r) + U * np.sin(r); return np.stack([px, py, 0 * px], -1), T, S2, np.cross(S2, T)
    place = lambda P: at + (P * k) @ Ry.T; turn = lambda N: N @ Ry.T; col = V(1, 1, 1) if tint is None else np.asarray(tint, float)
    if lod >= 3:  # (not used: two curved wings with the picture of the frond; real blades, few and broad, are cheaper because nothing is cut out)
        cx0, cy0, cx1, cy1 = CARD['cocodead' if look == 'dead' and kind != 'royal' else kind]; ns = 6; t = np.linspace(.02, 1, ns + 1); C, T, S, U = frame(t); half = sp['ll'] * 1.0; u = (cx0 + 6 + t * (cx1 - cx0 - 12)) * PX; mid = (cy0 + cy1) / 2 * PX; hv = (cy1 - cy0 - 8) / 2 * PX
        for sd in (-1, 1):
            rows, uv, w = [], [], []
            for j, q in enumerate((0, .5, 1)): dn = droop * sp['droop'] * (q ** 1.8) * .62; o = S * sd * q * math.cos(dn * .9) + U * (sp['lift'] * q * .7 * open_) - V(0, 1, 0) * dn * .75 * q; rows.append(place(C + o * half)); uv.append(np.stack([u, np.full_like(u, mid + sd * hv * q)], 1)); w.append(np.stack([np.full_like(t, w0[0]), t ** 1.6, np.full_like(t, ph), np.full_like(t, q * .5)], 1))
            G = np.stack(rows, 1); m.grid(G, np.stack(uv, 1), flip=sd > 0, w=np.stack(w, 1), col=np.broadcast_to(col, G.shape))
        return
    if ribs:
        t = np.linspace(0, .97, [11, 6, 4][lod]); C, T, S, U = frame(t); sx, sy = STEM['brown' if look == 'dead' else 'orange' if look == 'yellow' else 'green']; r = sp['rib'] * (1 - t) ** .8 * k + .004; w = np.stack([np.full_like(t, w0[0]), t ** 1.6, np.full_like(t, ph), 0 * t], 1); a, b = np.array([-1, 0, 1, 0]), np.array([.15, .7, .15, -.6])  # a flat-topped wedge, wide at the foot
        P = np.stack([place(C + (S * a[i] * (1 + 1.6 * np.exp(-t * 14))[:, None] + U * b[i]) * r[:, None] / k) for i in (0, 1, 2, 3, 0)], 1); N = np.stack([turn(S * a[i] + U * b[i]) for i in (0, 1, 2, 3, 0)], 1); m.grid(P, np.stack([np.repeat(((sx + 8 + t * 490) * PX)[:, None], 5, 1), np.repeat(((sy + 4 + np.arange(5) * 6) * PX)[None], len(t), 0)], 2), w=np.repeat(w[:, None], 5, 1), col=np.broadcast_to(col, P.shape), N=unit(N), flip=False)
    n = sp['n'] if lod == 0 else int(sp['n'] * (.60 if lod == 1 else .42)) if kind == 'royal' else int(sp['n'] * (.60 if lod == 1 else .34)); wide = sp['lw'] * ([1, 1.55, 2.1] if kind == 'royal' else [1, 1.5, 2.3])[lod]; segs = (3 if kind != 'date' else 2) if lod == 0 else 2; t = np.tile(sp['bare'] + (1 - sp['bare']) * (np.arange(n) + .5) / n, 2) + rng.normal(0, .25 / n, 2 * n); t = np.clip(t, 0, .995); sd = np.repeat([-1., 1.], n); q = (t - sp['bare']) / (1 - sp['bare']); q = np.clip(q, 0, 1); C, T, S, U = frame(t); ang = np.radians(sp['a0'] + (sp['a1'] - sp['a0']) * q ** 1.1 + rng.normal(0, 4, 2 * n)); lift = sp['lift'] * open_ + rng.normal(0, .07, 2 * n)
    if sp['planes'] > 1: lift = lift + (np.arange(2 * n) % sp['planes'] - (sp['planes'] - 1) / 2) * (.75 if kind == 'royal' else .45)
    l = sp['ll'] * prof[kind](q) * rng.normal(1, .06, 2 * n); D = unit(S * (sd * np.sin(ang))[:, None] + T * np.cos(ang)[:, None] + U * lift[:, None]); dr = droop * sp['droop'] * rng.uniform(.75, 1.25, 2 * n) * (1.05 - .35 * q); torn = rng.random(2 * n) < (.5 if look == 'dead' else .05); l = np.where(torn, l * rng.uniform(.3, .75, 2 * n), l)
    P = [C.copy()]; dirs = [D]; p, d = C.copy(), D
    for i in range(segs): d = unit(d + V(0, -1, 0) * (dr * (.32 + .5 * i))[:, None] * (3 / segs) * .62); p = p + d * (l / segs)[:, None]; P.append(p); dirs.append(d)
    B = unit(U * .9 + V(0, .35, 0) + S * (rng.normal(0, .3, 2 * n))[:, None]); sx, sy = STRIP[look]; vs, ns_, ts, ws = [], [], [], []; tap = [1, 1, .86, 0] if segs == 3 else [1, 1, 0]; tap[0] = .55 if lod == 0 else .8;   # (a leaflet is a strap that ends in a point; narrow at its foot it was a lozenge from 17 m on)
    row = rng.integers(0, 3, 2 * n); flip = -sd
    for i in range(segs + 1):
        W = unit(np.cross(dirs[i], B)); N = unit(np.cross(W, dirs[i])); N = N * np.sign((N * B).sum(-1, keepdims=True)); uu = (sx + 6 + 500 * i / segs) * PX; fl = np.stack([np.full(2 * n, w0[0]), t ** 1.6, np.mod(ph + rng.random(2 * n) * .25, 1), np.full(2 * n, (i / segs) ** 1.3)], 1)
        for e_ in ((-.5, .5) if tap[i] else (0,)):
            vs.append(P[i] + W * (wide * tap[i] * e_ * (.6 + .4 * l / sp['ll']))[:, None]); ns_.append(unit(N + W * e_ * .7)); ts.append(np.stack([np.full(2 * n, uu), (sy + 2 + row * 20 + (8 if not tap[i] else 1 + 16 * (e_ + .5))) * PX], 1)); ws.append(fl)
    nv = len(vs); P = np.stack(vs, 1); F = []; 
    for i in range(segs): F += [(2 * i, 2 * i + 1, 2 * i + 2)] + ([(2 * i + 1, 2 * i + 3, 2 * i + 2)] if tap[i + 1] else [])
    F = (np.array(F)[None] + np.arange(2 * n)[:, None, None] * nv).reshape(-1, 3); shade = col * (rng.normal(1, .07, (2 * n, 1, 1)) + (rng.random((2 * n, 1, 1)) < .08) * V(.14, .06, -.1)); shade = np.broadcast_to(shade, P.shape)
    m.raw(place(P.reshape(-1, 3)), turn(np.stack(ns_, 1).reshape(-1, 3)), np.stack(ts, 1).reshape(-1, 2), F, col=np.clip(shade, 0, 1).reshape(-1, 3), w=np.stack(ws, 1).reshape(-1, 4))

def trunk(m, H, rad, lay, path=lambda h: (0 * h, 0 * h), rings=0, seg=16, ns=26, vk=1.0, bump=.012, tint=(1, 1, 1), y0=-.4, rng=None):
    """rad(h share) -> radius; path(h share) -> x, z of the middle. Leaf-scar rings are real steps in the outline"""
    seg = [seg, 9, 6][m.lod]; ns = [ns, 12, 5][m.lod]; h = np.linspace(0, 1, ns + 1)
    if rings and m.lod == 0: h = np.sort(np.r_[(np.arange(rings) + .02) / rings, (np.arange(rings) + .92) / rings, 1]) if rings < 60 else h
    r = rad(h).copy()
    if rings and m.lod == 0 and rings < 60: r[:-1:2] += bump; r[1::2] -= bump * .4
    x, z = path(h); th = np.linspace(0, 2 * np.pi, seg + 1); Y = y0 + h * (H - y0); lob = 1 + (.03 * np.sin(th * 3 + 1) + .02 * np.sin(th * 5))[None] * (1 if m.lod < 2 else 0); P = np.stack([x[:, None] + r[:, None] * lob * np.cos(th), np.repeat(Y[:, None], seg + 1, 1), z[:, None] + r[:, None] * lob * np.sin(th)], 2); N = np.stack([np.cos(th) + 0 * Y[:, None], 0 * P[..., 0], np.sin(th) + 0 * Y[:, None]], 2); uv = np.stack([np.repeat((th / (2 * np.pi))[None], len(h), 0), np.repeat((Y * vk)[:, None], seg + 1, 1)], 2); w = np.zeros(P.shape[:2] + (4,)); w[..., 0] = np.clip(Y / H, 0, 1)[:, None]; sv = m.lay; m.lay = lay; m.grid(P, uv, w=w, col=np.broadcast_to(np.asarray(tint, float), P.shape), N=N); m.lay = sv; return P

def nut(m, c, r, col, rng, ph):
    n = 3 if m.lod == 0 else 2; seg = 8 if m.lod == 0 else 5; a = np.linspace(0, np.pi, n + 2); th = np.linspace(0, 2 * np.pi, seg + 1); R = rot(rng.normal(size=3), rng.random() * .8); tri = 1 + .06 * np.cos(3 * th); q = np.stack([np.sin(a)[:, None] * np.cos(th) * tri, -np.cos(a)[:, None] * 1.22 + 0 * th, np.sin(a)[:, None] * np.sin(th) * tri], 2) @ R.T; sx, sy = STEM['pale']; uv = np.stack([np.broadcast_to((sx + 10 + th * 60) * PX, q.shape[:2]), np.broadcast_to(((sy + 6 + a * 6) * PX)[:, None], q.shape[:2])], 2); w = np.zeros(q.shape[:2] + (4,)); w[..., 0] = 1; w[..., 2] = ph; m.grid(np.asarray(c) + q * r, uv, w=w, col=np.broadcast_to(np.asarray(col), q.shape), N=unit(q))

def coconut(lod, seed, H, nf, dead=3, nuts=9, age=1.):
    rng = np.random.default_rng(seed); m = Mesh(lod); ph0 = rng.random() * 6; lean = .28
    path = lambda h: (lean * np.sin(h * 3.0 + ph0) * h * .8 * (1 - h * .0), lean * np.cos(h * 2.3 + ph0) * h * .6); trunk(m, H, lambda h: .128 + .05 * np.exp(-h * 3) + .17 * np.exp(-h * H * 1.6) + .02 * (h > .97), 2, path, rings=int(H * 4.2) if H * 4.2 < 60 else 59, vk=1 / 1.75, bump=.007)
    top = V(path(np.ones(1))[0][0], H, path(np.ones(1))[1][0]); r2 = np.random.default_rng(seed + 5)
    # the woven brown cloth and stalk feet at the heart of the crown
    s = m.lay; w = (1, 0, 0, 0); sx, sy = STEM['brown']; pr = [(.13, -.35), (.19, -.05), (.2, .25), (.13, .6), (.04, .95)]; m.lathe(pr, 12, at=top, w=w); m.t[-1] = np.stack([(sx + 20 + np.mod(m.t[-1][:, 0], 1) * 300) * PX, (sy + 6 + np.mod(m.t[-1][:, 1], 1) * 20) * PX], 1); m.c[-1][:, :3] = V(.95, .85, .7)
    for i in range(nf):
        a = (i + .5) / nf; rr = np.random.default_rng(seed * 131 + i); az = i * 2.39996 + rr.normal(0, .12); e0 = math.radians(84 - 96 * a ** .9 + rr.normal(0, 4)); bend = math.radians(18 + 62 * math.sin(min(1, a * 1.25) * math.pi * .55) + rr.normal(0, 7)) * (1.0 - .45 * max(0, a - .75) / .25); k = (.62 + .45 * min(1, a * 3.2)) * rr.normal(1, .04) * age; look = 'young' if a < .16 else 'yellow' if a > .97 else 'green'; tint = V(1, 1, 1) * (1.04 - .16 * a) * (V(.86, .82, .95) if a > .97 else V(1.03, 1.02, .88) if a > .85 else 1)
        foot = top + V(math.cos(az) * .14, .55 - .6 * a, math.sin(az) * .14); frond(m, 'coco', rr, foot, az, e0, bend, twist=rr.choice([-1, 1]) * (.25 + .9 * a * rr.random()), droop=.45 + .9 * a, k=k, look=look, w0=(1, 0), open_=1 - .75 * a, tint=np.clip(tint, 0, 1.0))
    for i in range(dead): rr = np.random.default_rng(seed * 77 + i); az = rr.random() * 6.28; frond(m, 'coco', rr, top + V(math.cos(az) * .16, -.12 - .12 * i, math.sin(az) * .16), az, math.radians(-38 - 14 * rr.random()), math.radians(42), twist=rr.normal(0, .8), droop=1.7, k=.86, look='dead', open_=0, tint=V(.95, .9, .85) * rr.uniform(.8, 1))
    if lod < 2:
        for i in range(nuts): az = i * 2.2 + rng.random() * .5; d = .26 + .1 * rng.random(); nut(m, top + V(math.cos(az) * d, -.02 - .3 * rng.random(), math.sin(az) * d), .105 + .02 * rng.random(), [(.52, .62, .22), (.72, .66, .25), (.55, .42, .22)][int(rng.integers(0, 3))], rng, .3)
        for i in range(3 if lod == 0 else 0): az = i * 2.2 + .4; q = np.linspace(0, 1, 5); m.tube(np.stack([top[0] + np.cos(az) * (.12 + q * .3), top[1] + .32 - .5 * q ** 2 + .1 * q, top[2] + np.sin(az) * (.12 + q * .3)], 1), .012, 4, False, w=w); m.t[-1] = m.t[-1] * 0 + [(1024 + 30) * PX, (64 + 14) * PX]
    return m

def royal(lod, seed, H, nf=15):
    rng = np.random.default_rng(seed); m = Mesh(lod); cs = 1.75; Ht = H - cs; path = lambda h: (.1 * np.sin(h * 2 + seed) * h, .1 * np.cos(h * 2.6 + seed) * h); w = (1, 0, 0, 0)
    trunk(m, Ht, lambda h: .215 + .075 * np.exp(-((h - .42 - .1 * math.sin(seed)) / .24) ** 2) + .16 * np.exp(-h * Ht * 1.1) - .035 * h, 3, path, rings=int(Ht * 3.4) if Ht * 3.4 < 60 else 59, vk=.42, bump=.004); top = V(path(np.ones(1))[0][0], Ht, path(np.ones(1))[1][0])
    # the smooth green crownshaft
    m.lathe([(.225, -.05), (.262, .06), (.262, .3), (.235, .8), (.18, 1.35), (.12, cs + .1), (.05, cs + .5)], 14, at=top, w=w, crease=80); t = m.t[-1]; sx, sy = STEM['green']; m.t[-1] = np.stack([(sx + 12 + np.clip(t[:, 1], 0, 2) * 230) * PX, (sy + 5 + np.abs(np.mod(t[:, 0], 1) - .5) * 40) * PX], 1); m.c[-1][:, :3] = V(.74, .82, .64); tp = top + V(0, cs, 0)
    for i in range(nf):
        a = (i + .5) / nf; rr = np.random.default_rng(seed * 131 + i); az = i * 2.39996 + rr.normal(0, .1); e0 = math.radians(80 - 62 * a + rr.normal(0, 4)); bend = math.radians(30 + 68 * a ** .7 + rr.normal(0, 7)); frond(m, 'royal', rr, tp + V(math.cos(az) * .09, .02 - .3 * a, math.sin(az) * .09), az, e0, bend, twist=rr.normal(0, .3), droop=.7 + .5 * a, k=(.7 + .36 * min(1, a * 4)) * rr.normal(1, .03), look='young' if a < .1 else 'green', tint=V(1, 1, 1) * (.98 - .1 * a) * V(.94, 1, .9))
    a = rng.random() * 6; q = np.linspace(0, 1, 9); m.tube(np.stack([tp[0] + np.cos(a) * q * .15, tp[1] + q * 1.7, tp[2] + np.sin(a) * q * .15], 1), .022 * (1 - q * .85), 5, False, w=w); m.t[-1] = m.t[-1] * 0 + [30 * PX, 78 * PX]
    return m

def date(lod, seed, H, nf=46):
    rng = np.random.default_rng(seed); m = Mesh(lod); path = lambda h: (.05 * np.sin(h * 3 + seed), .05 * h); R = lambda h: .235 + .05 * np.exp(-h * H * 1.5) + .02 * h; w = np.zeros(4); y0 = -.39; step = .065 if lod == 0 else .26 if lod == 1 else 1.95; sd = [20, 10, 6][lod]; ny = int(math.ceil((H - y0) / step)); Y = y0 + np.arange(ny + 1) * step; Y[-1] = min(Y[-1], H + .05); h = np.clip(Y / H, 0, 1); x, z = path(h); r = R(h)[:, None] * np.ones((1, sd + 1)); th = np.linspace(0, 2 * np.pi, sd + 1); top = V(path(np.ones(1))[0][0], H, .05)
    if lod == 0: a, b = np.meshgrid(np.arange(sd + 1), np.arange(ny + 1)); r = r + np.where((a + b + 1) % 2 == 0, .013, -.012)   # every second point is the middle of a cut leaf foot (the lozenges of the picture)
    P = np.stack([x[:, None] + r * np.cos(th), np.repeat(Y[:, None], sd + 1, 1), np.asarray(z)[:, None] + r * np.sin(th)], 2); N = np.stack([np.cos(th) + 0 * r, 0 * r, np.sin(th) + 0 * r], 2); ww = np.zeros(P.shape[:2] + (4,)); ww[..., 0] = h[:, None]; m.lay = 9; m.grid(P, np.stack([np.repeat((th / 6.28318)[None], ny + 1, 0), np.repeat((Y / 1.3)[:, None], sd + 1, 1)], 2), w=ww, N=N); m.lay = 0
    if lod < 2:  # only under the crown the cut stalks still stand out, longer row by row
        per, step = 9, .13; rows = int(.95 / step)
        for j in range(rows):
            y = H - .95 + j * step; h = y / H; u = j / rows; x0, z0 = [float(v) for v in path(np.array(h))]
            for i in range(per):
                az = (i + (j % 2) * .5 + rng.normal(0, .03)) / per * 2 * np.pi; r = float(R(h)); out = V(math.cos(az), 0, math.sin(az)); sd = V(-out[2], 0, out[0]); c = V(x0, y, z0) + out * r; wd = .085; up = step * 1.05 * (1 + u * 1.2); d = .03 + .11 * u + rng.normal(0, .008); P = [c - sd * wd, c + sd * wd, c + out * d + sd * wd * .5 + V(0, up, 0), c + out * d - sd * wd * .5 + V(0, up, 0), c + V(0, up * 1.05, 0)]; g = rng.uniform(.7, 1.05); m.raw(P, [out - V(0, .2, 0) - sd * .3, out - V(0, .2, 0) + sd * .3, out + V(0, .2, 0) + sd * .3, out + V(0, .2, 0) - sd * .3, V(0, 1, 0)], [(az / 6.28, y / 1.3), (az / 6.28 + .1, y / 1.3), (az / 6.28 + .08, y / 1.3 + .15), (az / 6.28 + .02, y / 1.3 + .15), (az / 6.28 + .05, y / 1.3)], [(0, 3, 1), (1, 3, 2), (3, 4, 2)], col=np.clip(V(1.0, .92, .80) * g * (1 + u * V(.1, .05, -.1)), 0, 1), w=(h, 0, 0, 0), lay=4)
    for i in range(nf):
        a = (i + .5) / nf; rr = np.random.default_rng(seed * 131 + i); az = i * 2.39996 + rr.normal(0, .1); e0 = math.radians(86 - 98 * a ** .95 + rr.normal(0, 4)); bend = math.radians(16 + 44 * a ** .6 + rr.normal(0, 6)); frond(m, 'date', rr, top + V(math.cos(az) * .16, .4 - .55 * a, math.sin(az) * .16), az, e0, bend, twist=rr.normal(0, .35), droop=1, k=(.72 + .34 * min(1, a * 3)) * rr.normal(1, .04), look='green' if a < .94 else 'yellow', tint=V(.88, .98, 1.0) * (1.0 - .16 * a) * (1 if a < .94 else V(.84, .80, 1)))
    if lod == 0:
        for i in range(5): az = i * 1.3 + .3; q = np.linspace(0, 1, 6); m.tube(np.stack([top[0] + np.cos(az) * (.2 + q * .75), top[1] + .3 + .35 * q - 1.0 * q ** 3, top[2] + np.sin(az) * (.2 + q * .75)], 1), .02 - .012 * q, 4, False, w=(1, .2, .2, 0)); m.t[-1] = m.t[-1] * 0 + [(1024 + 60) * PX, 78 * PX]
    return m

def fan(m, rng, at, az, e0, bend, k=1., look='green', tint=(1, 1, 1), droop=1.):
    """a sabal leaf: a stalk that runs on into the blade as an arching rib, about fifty pleated fingers with hanging tips"""
    lod = m.lod; Ry = rot((0, 1, 0), -az); at = np.asarray(at, float); ph = rng.random(); PL = 1.35 * k; BL = 1.05 * k; s = np.linspace(0, 1, 13); L = PL + BL * .55; e = e0 - bend * s ** 1.6; x = np.r_[0, np.cumsum(np.cos((e[1:] + e[:-1]) / 2) * L / 12)]; y = np.r_[0, np.cumsum(np.sin((e[1:] + e[:-1]) / 2) * L / 12)]; f = lambda t: (np.stack([np.interp(t, s, x), np.interp(t, s, y), 0 * t], -1), np.interp(t, s, e)); place = lambda P: at + P @ Ry.T; tint = np.asarray(tint, float); t0 = PL / L
    t = np.linspace(0, t0, 4 if lod == 0 else 2); C, _ = f(t); sx, sy = STEM['green' if look != 'dead' else 'brown']; n0 = len(m.t); m.tube(place(C), .02 * k if lod < 2 else .025, 4, False, w=np.stack([np.ones_like(t), (t * .5) ** 1.2, np.full_like(t, ph), 0 * t], 1)); m.t[-1] = np.stack([(sx + 10 + m.t[-1][:, 1] * 200) * PX, (sy + 5 + np.mod(m.t[-1][:, 0] * 120, 18)) * PX], 1); m.c[-1][:, :3] = tint
    C0, E0 = f(np.array([t0])); C0, E0 = C0[0], E0[0]; T0 = V(math.cos(E0), math.sin(E0), 0); U0 = V(-math.sin(E0), math.cos(E0), 0); S0 = V(0, 0, 1)
    if lod >= 3:
        cx0, cy0, cx1, cy1 = CARD['fandead' if look == 'dead' else 'fan']; g = np.linspace(-1, 1, 5); P, uv, w = [], [], []
        for a in g:
            for b in g: r = math.hypot(a, b) / 1.2; P.append(place(C0 + (S0 * a + T0 * (b * .92 + .28)) * BL + U0 * (.18 * abs(a) * BL) - V(0, 1, 0) * BL * droop * .55 * r ** 2.2)); uv.append(((cx0 + 256 + a * 252) * PX, (cy0 + 256 - b * 252) * PX)); w.append((1, .5, ph, r * .4))
        m.grid(np.array(P).reshape(5, 5, 3), np.array(uv).reshape(5, 5, 2), w=np.array(w).reshape(5, 5, 4), col=np.broadcast_to(tint, (5, 5, 3)), flip=True); return
    n = [46, 30, 20][lod]; a = np.radians(np.linspace(-152, 152, n)); l = BL * (1.0 - .34 * (np.abs(a) / 2.65) ** 2) * rng.normal(1, .04, n); D = np.cos(a)[:, None] * T0 + np.sin(a)[:, None] * S0 + U0 * (.12 + .5 * np.abs(np.sin(a)))[:, None] * .5; D = unit(D); o = C0 + np.clip(np.cos(a), 0, 1)[:, None] ** 2 * T0 * BL * .18; sx, sy = STRIP[look]; row = rng.integers(0, 3, n); da = abs(a[1] - a[0]); vs, ns_, ts, ws = [], [], [], []; p = o.copy(); d = D; kk = [0, .42, .74, 1.]; wd = [.004, 0, 0, 0]
    for i in range(4):
        if i: d = unit(d - V(0, 1, 0) * (np.array([0, .12, .42, 1.1])[i] * droop * rng.uniform(.8, 1.2, n))[:, None]); p = p + d * (l * (kk[i] - kk[i - 1]))[:, None]
        W = unit(np.cross(d, U0 + 1e-3)); N = unit(np.cross(W, d)); wi = np.array([.004, min(.055 if lod < 2 else .11, .5 * da * .42 * 1.12 * BL), .034 if lod < 2 else .055, 0])[i] * (1 if lod == 0 else 1.15)
        for e_ in ((-1, 1) if i < 3 else (0,)): vs.append(p + W * wi * e_ + N * (0 if e_ == 0 else (np.arange(n) % 2 * 2 - 1)[:, None] * e_ * wi * .25)); ns_.append(unit(N + W * e_ * .35)); ts.append(np.stack([np.full(n, (sx + 6 + 500 * kk[i]) * PX), (sy + 2 + row * 20 + 9 + 8 * e_) * PX], 1)); ws.append(np.stack([np.ones(n), np.full(n, .45 + .3 * kk[i]), np.mod(ph + a * .05, 1), np.full(n, kk[i] ** 2)], 1))
    F = np.array([(0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4), (4, 5, 6)]); F = (F[None] + np.arange(n)[:, None, None] * 7).reshape(-1, 3); sh = np.clip(tint * rng.normal(1, .06, (n, 1, 1)), 0, 1); m.raw(place(np.stack(vs, 1).reshape(-1, 3)), np.stack(ns_, 1).reshape(-1, 3) @ Ry.T, np.stack(ts, 1).reshape(-1, 2), F, col=np.broadcast_to(sh, (n, 7, 3)).reshape(-1, 3), w=np.stack(ws, 1).reshape(-1, 4))

def sabal(lod, seed, H, nf=30, dead=5, thin=1., k0=1.):
    rng = np.random.default_rng(seed); m = Mesh(lod); path = lambda h: (.22 * np.sin(h * 2.4 + seed) * h, .16 * np.cos(h * 2 + seed) * h); R = lambda h: thin * (.165 + .05 * np.exp(-h * H * 1.4) * (2 if thin < 1 else 1) + .02 * np.sin(h * 9 + seed)); trunk(m, H, R, 4, path, vk=1 / 1.3, tint=(.98, .96, .92)); px, pz = [float(v[0]) for v in path(np.ones(1))]; top = V(px, H, pz)
    if lod < 2:  # old leaf feet, criss-crossed, on the upper part
        per, step = 8, .16; y0 = H * .72
        for j in range(int((H - y0) / step)):
            y = y0 + j * step; h = y / H; x0, z0 = [float(v) for v in path(np.array(h))]
            for i in range(per):
                if rng.random() < .6 * (1 - (h - .72) / .28): continue
                az = (i + (j % 2) * .5) / per * 6.283 + rng.normal(0, .05); out = V(math.cos(az), 0, math.sin(az)); sd = V(-out[2], 0, out[0]); c = V(x0, y, z0) + out * float(R(h)); up = V(0, step * 2.0, 0); o = out * (.09 + .07 * rng.random()); wd = .07; m.raw([c - sd * wd * 1.4, c + sd * wd * 1.4, c + o + up + sd * wd * .6, c + o + up - sd * wd * .6, c + up * .9], [out - sd * .5, out + sd * .5, out + sd * .3, out - sd * .3, -out + V(0, 1, 0)], [(az / 6.28, y), (az / 6.28 + .1, y), (az / 6.28 + .1, y + .2), (az / 6.28, y + .2), (az / 6.28, y + .1)], [(0, 3, 1), (1, 3, 2), (3, 4, 2)], col=V(.92, .88, .80) * rng.uniform(.6, 1.05), w=(h, 0, 0, 0), lay=4)
    for i in range(nf): a = (i + .5) / nf; rr = np.random.default_rng(seed * 131 + i); az = i * 2.39996 + rr.normal(0, .1); fan(m, rr, top + V(math.cos(az) * .13, .3 - .55 * a, math.sin(az) * .13), az, math.radians(80 - 118 * a + rr.normal(0, 5)), math.radians(26 + 34 * a), k=k0 * (.8 + .28 * min(1, 3 * a)) * rr.normal(1, .05), look='young' if a < .1 else 'yellow' if a > .95 else 'green', tint=V(.97, 1, .93) * (1 - .16 * a) * (1 if a <= .95 else V(.86, .82, 1)), droop=.7 + .5 * a)
    for i in range(dead): rr = np.random.default_rng(seed * 77 + i); az = rr.random() * 6.28; fan(m, rr, top + V(math.cos(az) * .15, -.35 - .1 * i, math.sin(az) * .15), az, math.radians(-56 - 14 * rr.random() - (14 if thin < 1 else 0)), math.radians(22), k=.85 * k0, look='dead', tint=V(1, .94, .86) * rr.uniform(.75, 1), droop=1.6)
    return m

if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    T = {'palm_coconut_a': (coconut, dict(seed=11, H=11.5, nf=28, dead=1, nuts=11, age=.94)), 'palm_coconut_b': (coconut, dict(seed=23, H=14, nf=25, dead=4, nuts=7, age=.92)), 'palm_coconut_c': (coconut, dict(seed=37, H=8.5, nf=26, dead=0, nuts=13, age=.92)),
         'palm_royal_a': (royal, dict(seed=5, H=14.5, nf=15)), 'palm_royal_b': (royal, dict(seed=8, H=17.5, nf=13)), 'palm_sabal_a': (sabal, dict(seed=3, H=7.5, nf=32, dead=6)), 'palm_sabal_b': (sabal, dict(seed=9, H=9.5, nf=28, dead=2)), 'palm_wash': (sabal, dict(seed=15, H=15.5, nf=24, dead=21, thin=.8, k0=.86)), 'palm_date_a': (date, dict(seed=4, H=7.5, nf=46))}
    for n, (f, a) in T.items():
        if only and not any(n.startswith(o) for o in only): continue
        L = [f(i, **a) for i in (0, 1, 2)]; save(n, L, dict(H=a['H'], kind='plant'), rays=14, reach=1.6, floor=False, power=.8)
