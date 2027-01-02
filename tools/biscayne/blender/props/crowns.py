"""The broad trees of Miami's streets and parks.  blender -b --python crowns.py -- [name ...]
A tree is built the way it stands there: a trunk with a flare at the foot, a few strong limbs that sweep outward, side limbs left and right in turn, twigs, and on the twigs separate PADS of leaves with sky between them. Each pad has its own middle: its leaves' light normals lean away from it, so a crown is lit pad by pad, as in a photograph, and not as one ball.
Every sort is a line in TREES; every individual (its _a, _b ...) differs in seed, height, width, lean and age."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import trees
from trees import limbs, uvbox, CODE, trim
import shoot
class Frame:
    """points of the wood and what each one hangs on"""
    def __init__(s): s.N, s.par, s.lvl, s.ph = [], [], [], []
    def add(s, p, parent, lvl, ph): s.N.append(np.asarray(p, float)); s.par.append(parent); s.lvl.append(lvl); s.ph.append(ph); return len(s.N) - 1
def turned(d, side, a, up=0.):
    """direction d turned by a to the left or right within its own flat plane, then lifted"""
    s = unit(np.cross(d, V(0, 1, 0)) + 1e-6); q = unit(d * math.cos(a) + s * side * math.sin(a)); return unit(q + V(0, up, 0))
def walk(F, rng, i0, d, L, step, lvl, crook, aim, pull, inside, ph, kids=None):
    """one limb: from point i0 along d; `aim` = the slope it bends to (up part of the direction), pull = how fast. kids(i, d, share) is asked at every step"""
    i, p, n = i0, F.N[i0], max(2, int(round(L / step))); wander = V(0, 0, 0)
    for k in range(n):
        wander = wander * .55 + rng.normal(0, crook, 3) * V(1, .8, 1); d = unit(d + wander); h = math.hypot(d[0], d[2]) or 1e-6; y = d[1] + (aim - d[1]) * pull; f = math.sqrt(max(.02, 1 - min(y, .98) ** 2)) / h; d = unit(V(d[0] * f, y, d[2] * f)); q = p + d * step; c = inside(q)
        if c == 1:   # it meets the outline: it bends along it instead of ending there
            d = unit(V(d[0], min(d[1], -.05) if lvl == 1 else 0, d[2])); q = p + d * step; c = inside(q)
        if c == 2 and (lvl > 1 or k > 2): d = unit(V(d[0], max(d[1], .35 if lvl > 1 else .2), d[2])); q = p + d * step
        if c == 3 or (c == 1 and k > 1): break
        p = q; i = F.add(p, i, lvl, ph)
        if kids: kids(i, d, (k + 1) / n)
    return i, d
def close(F, rng, inside, R, fork, H, gap):
    """a crown in the light is closed: wherever its outer shell has no wood within `gap`, the nearest limb sends a twig there. (Without this the leaves hung in separate tufts with sky between them; photographs of Bayfront Park show none.)"""
    Q = np.c_[rng.uniform(-1.05, 1.05, 5200) * R, rng.uniform(fork * .8, H, 5200), rng.uniform(-1.05, 1.05, 5200) * R]; mid = V(0, fork + (H - fork) * .3, 0); out = unit(Q - mid)
    Q = Q[[inside(p) == 0 and inside(p + d * 1.25) != 0 for p, d in zip(Q, out)]]; A = np.array(F.N); L = np.array(F.lvl); ok = L >= 1
    for p in Q:
        d = np.linalg.norm(A[ok] - p, axis=1)
        if d.min() < gap: continue
        k = np.flatnonzero(ok)[(d + 1.2 * np.maximum(0, A[ok][:, 1] - p[1])).argmin()]; a = A[k]; n = max(2, int(np.linalg.norm(p - a) / .26)); i = int(k); bow = V(0, .16, 0) * np.linalg.norm(p - a) + rng.normal(0, .05, 3); new = []
        for q in range(1, n + 1): t = q / n; i = F.add(a + (p - a) * t + bow * math.sin(t * math.pi), i, 2 if q <= n // 2 else 3, F.ph[int(k)]); new.append(F.N[-1])
        A = np.concatenate([A, np.array(new)]); ok = np.r_[ok, np.ones(len(new), bool)]
def spread(P, n, rng):
    """n numbers of points, each as far as can be from all before it: any first part of the list covers the whole crown evenly, so every level of a tree has the same outline"""
    P = P * V(1, 1.35, 1); o = [int(P[:, 1].argmax())]; d = np.linalg.norm(P - P[o[0]], axis=1)
    while len(o) < min(n, len(P)): k = int(d.argmax()); o.append(k); d = np.minimum(d, np.linalg.norm(P - P[k], axis=1))
    while len(o) < n: o += list(rng.permutation(len(P))[:n - len(o)])
    return np.array(o)
def skeleton(rng, H, W, fork, nl=5, e0=52, aim=.28, pull=.10, crook=.10, trunkbend=.10, lean=(0, 0), subs=.55, sub0=.16, subang=52, subL=.46, subaim=.22, twig=.55, twigL=.95, leader=.0, tiers=None, low=3.2, flatk=.8, dome=.62, gap=.78):
    """returns the frame of the wood; inside() is the outline a gardener and the wind have left, a dome over the limbs, open below: 0 inside, 1 above it, 2 too low, 3 too far out"""
    F = Frame(); R = W / 2; ax = V(lean[0], 0, lean[1])
    top = lambda r, a: fork + (H - fork) * max(0., 1 - min(1, r / (R * (1 + .10 * math.sin(a * 3 + H) + .07 * math.sin(a * 5 + W)))) ** 2.2) ** dome
    def inside(p): q = p - ax * min(1.5, p[1] / fork); r = math.hypot(q[0], q[2]); return 3 if r > R * (1.08 + .08 * math.sin(math.atan2(q[0], q[2]) * 3 + H)) else 1 if p[1] > top(r, math.atan2(q[0], q[2])) else 2 if p[1] < low else 0
    ph = rng.random() * 6; n = max(5, int(fork / .32)); i = -1; hs_ = np.unique(np.round(np.r_[[(y + .25) / (fork + .25) for y in (-.25, -.1, .03, .12, .27, .5, .78)], [k / n for k in range(n + 1) if k / n * (fork + .25) > 1.2]], 4)); n = len(hs_) - 1
    for t in hs_: i = F.add(V(ax[0] * t + trunkbend * math.sin(t * 2.6 + ph) * t, -.25 + t * (fork + .25), ax[2] * t + trunkbend * math.cos(t * 2.1 + ph) * t), i, 0, 0)
    base = i; roots_i = list(range(max(1, n - 3), n + 1))
    def twigs(i, d, s, lph):
        if s < .12 or rng.random() > twig: return
        side = 1 if rng.random() < .5 else -1; walk(F, rng, i, turned(d, side, math.radians(rng.uniform(28, 72)), rng.uniform(-.05, .5)), twigL * rng.uniform(.6, 1.25), .22, 3, .16, .30, .10, inside, lph)
    def sub(i, d, s, L, lph, st):
        if s < sub0 or st['d'] < subs: return
        st['d'] = 0; st['s'] *= -1; q = lph + rng.random() * .12; walk(F, rng, i, turned(d, st['s'], math.radians(rng.normal(subang, 9)), rng.uniform(-.02, .30) if tiers else rng.uniform(-.1, .75)), max(.9, L * subL * (1.25 - .75 * s) * rng.uniform(.75, 1.25)), .28, 2, crook * 1.15, subaim, .16, inside, q % 1, lambda j, e, u: twigs(j, e, u, q % 1)); 
        if s > .9: st['d'] = -9
    def limb(i, d, L, aim_, lph):
        st = dict(d=0., s=1 if rng.random() < .5 else -1)
        def kids(j, e, s): st['d'] += .34 * rng.uniform(.7, 1.3); sub(j, e, s, L, lph, st); (twigs(j, e, s, lph) if s > .6 else None)
        walk(F, rng, i, d, L, .34, 1, crook, aim_, pull, inside, lph, kids)
    if tiers:   # black olive, young mahogany: one straight stem to the top with whorls of flat limbs
        z = base; hs = np.linspace(fork, H * .90, int((H - fork) / .3)); nxt = fork + .1; a = rng.random() * 6
        for y in hs[1:]:
            z = F.add(V(F.N[z][0] + .055 * math.sin(y * 1.1 + ph) + rng.normal(0, .035), y, F.N[z][2] + .055 * math.cos(y * .83 + ph * 2) + rng.normal(0, .035)), z, 0, 0)
            if y > nxt:
                nxt = y + tiers * rng.uniform(.8, 1.2); k = int(rng.integers(3, 6)); u = (y - fork) / (H - fork)
                for q in range(k): a += 6.283 / k + rng.normal(0, .22); limb(z, unit(V(math.sin(a), rng.uniform(.12, .4), math.cos(a))), R * (1.06 - .85 * u ** 1.5) * rng.uniform(.8, 1.12), .05, (q / k + u) % 1)
        close(F, rng, inside, R, fork, H, gap * 1.1); return F
    a = rng.random() * 6
    for q in range(nl):
        a += 6.283 / nl + rng.normal(0, .26); at = roots_i[int(rng.integers(0, len(roots_i)))] if q else base; e = math.radians(rng.normal(e0, 8)); limb(at, V(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)), math.hypot(R, H - fork) * rng.uniform(.82, 1.08), aim * rng.uniform(.6, 1.4), (q / nl + .03) % 1)
    for q in range(int(leader)): a2 = rng.random() * 6.283; limb(base, unit(V(math.sin(a2) * .35, 1, math.cos(a2) * .35)), (H - fork) * rng.uniform(.85, 1.05), .75, .5 + .2 * q)
    close(F, rng, inside, R, fork, H, gap); return F
def sprays(m, P, D, C, up, names, size, rng, tint, deep, phase, sway, flat=.6, round_=.74, bend=.2, foot=.12, top=1.0):
    """leaf cards: stalk at P, growing along D; they lie rather flat (leaves spread to the light), C = middle of their own pad, for the light"""
    n = 3; rows = {q: trim(q, n) for q in names}
    for i in range(len(P)):
        nm = names[int(rng.integers(0, len(names)))]; u0, v0, u1, v1 = uvbox(nm); p = P[i]; d = unit(D[i] + rng.normal(0, .22, 3)); face = unit(V(0, flat, 0) + unit(p - C[i] + 1e-3) * (1 - flat) + rng.normal(0, .42, 3)); side = unit(np.cross(d, face)); nn = np.cross(side, d); s = (size if np.ndim(size) == 0 else size[i]) * rng.uniform(.78, 1.2); fl = -1 if rng.random() < .5 else 1; b = bend * rng.uniform(.3, 1.4); out = unit(p + d * s * .5 - C[i]); PP, T, N, W_ = [], [], [], []
        for y, l, rr in rows[nm]:
            for k in range(n): x = l + (rr - l) * k / (n - 1) - .5; PP.append(p + d * (y - foot) * s + side * x * fl * s - nn * (b * s * (4 * x * x * .45 + y * y * .6))); T.append((u0 + (u1 - u0) * (x + .5), v1 - (v1 - v0) * y)); N.append(unit(nn * (1 if nn @ (out + V(0, .5, 0)) > 0 else -1) * (1 - round_) + out * round_ + V(0, .10, 0))); W_.append((min(1, max(0, PP[-1][1] / 8)), sway * (.4 + .6 * y), phase[i], .15 + y * .45))
        t = np.asarray(tint[int(rng.integers(0, len(tint)))] if np.ndim(tint) == 2 else tint, float); m.grid(np.array(PP).reshape(n, n, 3), np.array(T).reshape(n, n, 2), w=np.array(W_).reshape(n, n, 4), col=np.broadcast_to(np.clip(t * rng.normal(.95, .07) * deep[i], 0, 1), (n, n, 3)), N=np.array(N).reshape(n, n, 3), flip=False); m.c[-1][:, 3] = CODE[shoot.CARDS[nm][0]] / 255
def flare(m, N, seed, k=5, h=1.05):
    """the foot of an old tree: buttresses that run out into roots. The trunk itself is pushed outward (it used to be a second skin, and the bark had a hard seam where the two met)"""
    rng = np.random.default_rng(seed); ph = rng.random() * 6; P = m.p[0]; line = N[N[:, 1] < h + .5][:9]; o = line[:, 1].argsort(); cx, cz = [np.interp(P[:, 1], line[o, 1], line[o, q]) for q in (0, 2)]; dx, dz = P[:, 0] - cx, P[:, 2] - cz; th = np.arctan2(dz, dx); y = P[:, 1]
    gr = np.interp(y, [-.25, .02, .12, .27, .5, .78, h], [2.35, 1.82, 1.50, 1.25, 1.10, 1.03, 1.0]); lob = (.5 + .5 * np.cos(th * k + ph + .4 * np.sin(th * 2))) ** 1.6; f = gr * (1 - .22 * (gr - 1)) + (gr - 1) * .8 * lob; P = P.copy(); P[:, 0] = cx + dx * f; P[:, 2] = cz + dz * f; m.p[0] = P; n = m.n[0].copy(); n[:, 1] += np.clip((gr - 1) * 1.1, 0, .9); m.n[0] = unit(n)
def moss(m, F, R, rng, n, ln):
    """Spanish moss and air plants on the old limbs: thin grey curtains"""
    N = np.array(F.N); c = [i for i in range(len(N)) if .012 < R[i] < .07 and F.lvl[i] in (1, 2)]; rng.shuffle(c)
    for i in c[:[n, n // 2, n // 4][m.lod]]:
        p = N[i]; a = rng.random() * 3.14; s = V(math.cos(a), 0, math.sin(a)); w = rng.uniform(.10, .26) * [1, 1.3, 1.8][m.lod]; L = ln * rng.uniform(.4, 1.3); b = shoot.CARDS['moss'][1]; b = (b[0] + 2, b[1] + 2, b[2] - 2, b[3] - 2); q = np.array([[p + s * x * w - V(0, y * L - .02, 0) + V(rng.normal(0, .02), 0, rng.normal(0, .02)) for x in (-1, 1)] for y in (0, .5, 1)]); m.grid(q, np.array([[((b[0] + (b[2] - b[0]) * x) / 2048, (b[1] + (b[3] - b[1]) * y) / 2048) for x in (0, 1)] for y in (0, .5, 1)]), w=np.array([[(min(1, p[1] / 8), .4 + .6 * y, F.ph[i], y)] * 2 for y in (0, .5, 1)]), col=np.full((3, 2, 3), rng.uniform(.8, 1.)), N=np.broadcast_to(unit(np.cross(s, V(0, 1, 0)) + V(0, .5, 0)), (3, 2, 3)), flip=False); m.c[-1][:, 3] = CODE[shoot.CARDS['moss'][0]] / 255
def broad(name, seed, H, W, fork, r0, lay, leaf, far, size, n, tint, btint=(1, 1, 1), vk=.6, nl_=(.94, .43, .25), sl=(1, 1.40, 1.90), flat=.42, dark=.36, mossy=0, mossL=.9, stakes=False, twigsz=(.016, .034, .06), padr=1.15, extra=None, bark2=None, flared=True, **sk):
    rng = np.random.default_rng(seed); F = skeleton(rng, H, W, fork, **sk); N = np.array(F.N); par = np.array(F.par); lvl = np.array(F.lvl); ph = np.array(F.ph); kids = np.zeros(len(N), int); np.add.at(kids, par[par >= 0], 1); ar = np.zeros(len(N)); R = np.zeros(len(N))
    for i in range(len(N) - 1, -1, -1):
        if kids[i] == 0: ar[i] = .0075 ** 2.3
        R[i] = ar[i] ** (1 / 2.3)
        if par[i] >= 0: ar[par[i]] += ar[i]
    k = r0 / R.max(); R = np.where(lvl <= 1, R * k, np.maximum(R * (.45 + .55 * k), .007)); R = np.minimum(R, np.where(par >= 0, R[np.maximum(par, 0)] * .98, 9)); t0 = N[:, 1] < fork; R[t0] *= 1 + .10 * np.clip((fork * .4 - N[t0][:, 1]) / fork, 0, 1)
    # where leaves sit: the ends of every twig and side limb and the last part of the wood before them
    tip = np.where((kids == 0) & (N[:, 1] > fork * 1.02))[0]; near = np.where((R < .024) & (lvl >= 2) & (kids > 0))[0]; pads = N[tip]; keep = []
    for i in np.argsort(-N[tip][:, 1]):
        if all(np.linalg.norm((pads[i] - pads[j]) * V(1, 1.7, 1)) > padr for j in keep): keep.append(i)
    M = pads[keep]; out = []; mid = V(N[tip][:, 0].mean(), fork + (H - fork) * .45, N[tip][:, 2].mean()); pool = np.r_[tip, near]; dn = (np.linalg.norm(N[pool][:, None] - N[pool][None], axis=2) < 1.55).sum(1); ok = dn >= 4; pool, dn = pool[ok], dn[ok]; near_ = np.clip(.62 + .42 * dn / np.median(dn), .62, 1.06)   # (what stands alone above the crown gets no spray, what stands at its edge a smaller one: single round cards stuck out of the outline like lollipops)
    order = spread(N[pool], int(n * max(nl_)), np.random.default_rng(seed + 4))
    for lod in (0, 1, 2):
        m = Mesh(lod); r2 = np.random.default_rng(seed + 9); limbs(m, N, par, R, lay, H, btint, vk, twigsz[lod]); flare(m, N, seed + 3) if flared else None; pick = pool[order[:int(n * nl_[lod])]]; P = N[pick] + r2.normal(0, .07, (len(pick), 3)); d = unit(N[pick] - N[np.maximum(par[pick], 0)]); j = np.linalg.norm((P[:, None] - M[None]) * V(1, 1.5, 1), axis=2).argmin(1); C = M[j] - V(0, .55, 0); C = C * .72 + mid * .28; d = unit(d * .8 + unit(P - C) * .6 + V(0, .12, 0)); q = np.linalg.norm((P - mid) / V(W / 2, (H - fork) * .58, W / 2), axis=1); dp = (1 - dark * np.clip((.85 - q) / .6, 0, 1)) * np.clip(.86 + .22 * (P[:, 1] - M[j][:, 1]) / .8, .66, 1.06); g = size * (sl[lod] - 1) * .55; sprays(m, P - d * g, d, C, None, leaf if lod == 0 else far, size * sl[lod] * near_[order[:len(pick)]], r2, tint, dp, ph[pick], .8, flat=flat)
        if mossy: moss(m, F, R, np.random.default_rng(seed + 5), mossy, mossL)
        if extra: extra(m, F, N, R, np.random.default_rng(seed + 6), M)
        if stakes and lod < 2:
            m.lay = 5
            for a in (0, 2.09, 4.19): L = m.lod; m.lod = 0; m.tube([V(math.cos(a) * 1.15, -.1, math.sin(a) * 1.15), V(math.cos(a) * r0 * 1.2, 1.55, math.sin(a) * r0 * 1.2)], .028, 4, False, w=(0, 0, 0, 0)); m.lod = L; m.c[-1][:, :3] = V(1, .93, .8)
        out.append(m)
    save(name, out, dict(H=H, kind='plant', **META.pop(name, {})), rays=12, reach=1.6, floor=False, power=.62)
META = {}   # name -> more to know about a model: `roots` = pillars that stand apart from the trunk, for the list of solids
def banyan(m, F, N, R, rng, M, pillars=True):
    """roots that hang from the limbs and stand as pillars"""
    c = [i for i in range(len(N)) if R[i] > .05 and F.lvl[i] == 1 and N[i][1] > 2.6 and 1.6 < math.hypot(N[i][0], N[i][2]) < 5.5]; rng.shuffle(c); took = []; m.lay = 7
    for i in c:
        p = N[i]
        if not pillars or len(took) >= 9 or any(math.hypot(*(p - q)[[0, 2]]) < 1.2 for q in took): continue
        took.append(p); r = rng.uniform(.04, .10); j = rng.normal(0, .12, (3, 2)); Q = np.array([(p[0] + j[0, 0], -.3, p[2] + j[0, 1]), (p[0] + j[0, 0], .25, p[2] + j[0, 1]), (p[0] + j[1, 0], p[1] * .5, p[2] + j[1, 1]), tuple(p)]); m.tube(Q, np.array([2.4, 1.3, 1, 1.4]) * r, 8, False, w=np.stack([np.clip(Q[:, 1] / 8, 0, 1)] + [np.zeros(4)] * 3, 1), up=V(1, 0, .01)); t = m.t[-1]; m.t[-1] = np.stack([t[:, 0] / t[:, 0].max(), t[:, 1] * .6], 1); m.c[-1][:, :3] = V(.95, .92, .85)
    if m.lod == 0 and took: META['tree_fig'] = dict(roots=[[round(float(p[0]), 2), round(float(p[2]), 2)] for p in took])
    tr = N[N[:, 1] < 1.2].mean(0); r0 = R[8]
    for a in np.linspace(0, 6.28, 9)[:-1]: a += rng.normal(0, .2); q = r0 * rng.uniform(.75, 1.05); Q = np.array([tr * V(1, 0, 1) + V(math.cos(a + w) * o, y, math.sin(a + w) * o) for y, o, w in ((-.3, q * 2.1, 0), (.15, q * 1.45, .04), (1.0, q * .98, .14), (2.0, q * .7, .3), (2.9, q * .4, .4))]); m.tube(Q, np.array([1.6, 1.1, .95, .85, .6]) * r0 * rng.uniform(.26, .42), 8, False, w=np.stack([np.clip(Q[:, 1] / 8, 0, 1)] + [np.zeros(5)] * 3, 1), up=V(1, 0, .01)); t = m.t[-1]; m.t[-1] = np.stack([t[:, 0] / t[:, 0].max(), t[:, 1] * .6], 1); m.c[-1][:, :3] = V(1, .97, .9) * rng.uniform(.85, 1)
def prop_roots(m, F, N, R, rng, M):
    """red mangrove: arching stilts"""
    m.lay = 7
    for k in range([16, 12, 7][m.lod]): a = k * 2.4; h = rng.uniform(.5, 1.5); o = h * rng.uniform(.8, 1.3); q = np.linspace(0, 1, 6); m.tube(np.stack([math.cos(a) * o * q, h * (1 - q ** 2.2) - .5 * q ** 3, math.sin(a) * o * q], 1), .035 * (1 - .4 * q) , 5, False, w=np.zeros((6, 4)), up=V(.1, 1, 0)); t = m.t[-1]; m.t[-1] = np.stack([t[:, 0] / t[:, 0].max(), t[:, 1] * .6], 1); m.c[-1][:, :3] = V(.55, .42, .36)
OAK = [(.87, .85, .78), (.91, .88, .78), (.84, .84, .79), (.95, .91, .76)]; OLIVE = [(.82, .89, .89), (.86, .91, .87), (.78, .86, .88)]; GUM = [(.96, .98, .88), (.99, 1, .86), (.93, .96, .89)]; FIG = [(.90, .95, .88), (.94, .97, .87), (.85, .91, .87)]; MAH = [(.91, .98, .84), (.96, .99, .82), (.87, .94, .84), (.97, .95, .79)]
oak = dict(gap=.68, btint=(.74, .73, .70), lay=5, leaf=['oak_n'], far=['oak_f', 'oak_g'], size=1.08, tint=OAK, crook=.13)
TREES = {
    'tree_oak_a': dict(seed=3, H=10.2, W=12.6, fork=2.5, r0=.30, n=680, nl=6, e0=46, leader=2, mossy=26, **oak),
    'tree_oak_b': dict(seed=14, H=8.6, W=9.4, fork=2.3, r0=.21, n=470, nl=5, e0=52, leader=1, lean=(.35, .1), mossy=8, **oak),
    'tree_oak_c': dict(seed=27, H=11.4, W=11.0, fork=3.0, r0=.27, n=600, nl=5, e0=57, aim=.36, leader=2, lean=(-.25, .3), mossy=14, **oak),
    'tree_oak_d': dict(seed=41, H=6.4, W=6.0, fork=2.2, r0=.105, n=270, nl=5, e0=58, aim=.5, leader=1, low=2.4, stakes=True, **oak),
    'tree_olive_a': dict(seed=8, H=11.5, W=9.8, fork=3.0, r0=.22, lay=5, leaf=['oak_n'], far=['oak_f', 'oak_g'], size=1.05, n=640, tint=OLIVE, tiers=1.12, flat=.46, subaim=.04, crook=.09, subang=48, low=2.9),
    'tree_olive_b': dict(seed=19, H=8.4, W=7.4, fork=2.6, r0=.14, lay=5, leaf=['oak_n'], far=['oak_g', 'oak_f'], size=.98, n=430, tint=OLIVE, tiers=.98, flat=.46, subaim=.04, crook=.09, low=2.5),
    'tree_gumbo': dict(seed=8, H=10.4, W=10, fork=2.2, r0=.29, lay=6, leaf=['gumbo_n'], far=['gumbo_f'], size=1.25, n=400, leader=1, tint=GUM, nl=5, e0=50, aim=.35, crook=.16, lean=(.3, 0), dark=.3),
    'tree_gumbo_b': dict(seed=33, H=8.4, W=8.2, fork=1.7, r0=.22, lay=6, leaf=['gumbo_n'], far=['gumbo_f'], size=1.2, n=320, leader=1, tint=GUM, nl=4, e0=58, aim=.4, crook=.18, lean=(-.4, .3), dark=.3, low=2.8),
    'tree_mahog': dict(seed=5, H=12.4, W=11.0, fork=3.1, r0=.29, lay=5, leaf=['gumbo_n', 'ficus_n'], far=['gumbo_f', 'ficus_f'], size=1.12, n=640, tint=MAH, btint=(.78, .70, .64), nl=6, e0=55, aim=.36, leader=2, crook=.09, flat=.4),
    'tree_poinciana': dict(seed=6, H=8.2, W=12.0, fork=2.1, r0=.25, lay=7, leaf=['poinciana', 'feather', 'poinciana', 'feather', 'poinciana'], far=['poinciana', 'feather'], size=1.05, n=640, tint=(1, 1, 1), btint=(.92, .84, .74), nl=8, e0=50, aim=.12, pull=.11, subaim=.10, flat=.62, dark=.25, dome=.5, low=2.7, crook=.11),
    'tree_fig': dict(seed=5, H=12.2, W=15.5, fork=2.7, r0=.62, lay=7, leaf=['ficus_n'], far=['ficus_f'], size=1.22, n=900, tint=FIG, btint=(.92, .88, .80), nl=7, e0=46, aim=.30, leader=2, twigsz=(.036, .055, .08), twig=.4, extra=banyan, crook=.10, low=3.0),
    'tree_fig_b': dict(seed=15, H=10.6, W=12.5, fork=2.6, r0=.50, lay=7, leaf=['ficus_n'], far=['ficus_f'], size=1.2, n=780, tint=FIG, btint=(.92, .88, .80), nl=6, e0=50, aim=.32, leader=2, twigsz=(.034, .055, .08), twig=.45, extra=lambda *a: banyan(*a, pillars=False), crook=.10, low=3.0),
    'tree_seagrape': dict(seed=6, H=4.6, W=5.4, fork=.6, r0=.10, lay=7, leaf=['grape_n'], far=['grape_f'], size=.92, n=300, nl_=(1, .55, .34), sl=(1, 1.22, 1.5), tint=[(.95, .95, .9), (.85, .9, .8)], nl=5, e0=56, aim=.45, low=.5, crook=.2, dark=.35, padr=.8),
    'tree_mangrove': dict(seed=12, H=4.4, W=5.0, fork=1.2, r0=.09, lay=7, leaf=['ficus_n'], far=['ficus_f'], size=.95, n=270, nl_=(1, .5, .28), sl=(1, 1.35, 1.8), tint=[(.74, .84, .52), (.86, .90, .54)], btint=(.7, .62, .56), nl=5, e0=58, aim=.45, low=.7, crook=.16, extra=prop_roots, padr=.8)}
if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for n, a in TREES.items():
        if not only or any(n == o for o in only): broad(n, **a)
