"""Hedges, shrubs, climbers, grasses and beds.  blender -b --python shrubs.py -- [name ...]
A clipped or dense shrub is a closed body: a lumpy skin that carries a square metre of real leaves (cards `mat_broad`, `mat_fine`: nothing cut out, so it is cheap and never shows a hole), and sprigs that stand a hand's breadth out of it, mostly where its outline is.
Every level has the same body with fewer corners and the first part of the same list of sprigs, so the outline stays. Vertex code 11 = skin (props/mats.ts)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import palms, shoot, trees
from trees import blade, trim, uvbox, CODE
SKIN = 11 / 255
def cell(name): b = shoot.CARDS[name][1]; q = 7; return (b[0] + q) / 2048, (b[1] + q) / 2048, (b[2] - q) / 2048, (b[3] - q) / 2048
def smooth(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Lumps:
    """a slow noise in space, from a few waves"""
    def __init__(s, seed, k=2.2, n=7): r = np.random.default_rng(seed); s.d = r.normal(size=(n, 3)) * k * r.uniform(.6, 1.7, (n, 1)); s.p = r.random(n) * 6.283; s.a = 1 / np.linalg.norm(s.d, axis=1) ** .5; s.a /= np.sqrt((s.a ** 2).sum() / 2)
    def __call__(s, P): return (np.sin(P @ s.d.T + s.p) * s.a).sum(-1)
TILE = .66   # metres one picture of the skin covers: its leaves are then 6 cm (broad) and 3.5 cm (fine) long
def sheet(m, P, N, U, V_, mat, tint, tone):
    """a grid P[i][j]; its place on the picture is U[i], V_[j] in whole pictures. It is cut where a picture ends (whole numbers must be among them), because the picture repeats only by hand"""
    u0, v0, u1, v1 = cell(mat); col = np.clip(np.asarray(tint, float) * tone[..., None], 0, 1); cuts = lambda a: [k for k, v in enumerate(a) if abs(v - round(v)) < 1e-6]; cu, cv = cuts(U), cuts(V_)
    for a, b in zip(cu[:-1], cu[1:]):
        for c, d in zip(cv[:-1], cv[1:]):
            q = np.s_[a:b + 1, c:d + 1]; p = P[q]; u = (U[a:b + 1] - U[a])[:, None]; v = (V_[c:d + 1] - V_[c])[None]; T = np.stack(np.broadcast_arrays(u0 + (u1 - u0) * u, v1 - (v1 - v0) * v), 2); W = np.zeros(p.shape[:2] + (4,)); W[..., 0] = np.clip(p[..., 1], 0, 3) * .10; W[..., 1] = .03; W[..., 2] = .3; m.grid(p, T, w=W, col=np.broadcast_to(col[q], p.shape), N=N[q], flip=False); m.c[-1][:, 3] = SKIN
def sprig(m, root, d, face, size, name, tint, ph, droop=0., bend=.14, rows=None, lean=.5, light=None, sway=.5, pinch=1., flip=False):
    """one cut-out spray: its foot at root, growing along d and drooping, its face turned to `face`"""
    n = rows or [4, 3, 2][m.lod]; k = [3, 3, 2][m.lod]; u0, v0, u1, v1 = uvbox(name); tr = trim(name, n); d = unit(d); face = np.asarray(face, float); face = face - d * (face @ d) * .9; face = unit(face) if np.linalg.norm(face) > .35 else unit(np.cross(d, V(math.cos(ph * 6.283), .1, math.sin(ph * 6.283)))); side = unit(np.cross(d, face)); y = np.array([q[0] for q in tr]); C, D = [], []; c, dd, last = np.asarray(root, float), d, 0.
    for q in y:
        for h in range(3): dd = unit(dd + V(0, -1, 0) * droop * (q - last) / 3); c = c + dd * (q - last) / 3 * size
        last = q; C.append(c.copy()); D.append(dd.copy())
    P, T, N, W = [], [], [], []
    for (q, l, r), c, dd in zip(tr, C, D):
        nn = unit(np.cross(side, dd)); nn = nn * (1 if nn @ face > 0 else -1)
        for j in range(k): x = l + (r - l) * j / (k - 1) - .5; P.append(c + side * x * (-1 if flip else 1) * size * (pinch + (1 - pinch) * min(1, q * 2.4)) - nn * bend * size * 2 * x * x); T.append((u0 + (u1 - u0) * (x + .5), v1 - (v1 - v0) * q)); N.append(unit(nn * (1 - lean) + (light if light is not None else face) * lean + side * x * .5 * (-1 if flip else 1) + V(0, .12, 0))); W.append((min(1, max(0, c[1]) * .10), sway * q, ph, q * .6))
    s = (n, k); m.grid(np.array(P).reshape(*s, 3), np.array(T).reshape(*s, 2), w=np.array(W).reshape(*s, 4), col=np.broadcast_to(np.clip(tint, 0, 1), s + (3,)), N=np.array(N).reshape(*s, 3), flip=False); m.c[-1][:, 3] = CODE[shoot.CARDS[name][0]] / 255
def finish(m, H, low=.40, top=.62):
    """how open it stands: dark at the foot and in its hollows, never black"""
    d = m.done(); y = d['p'][:, 1] / H; d['a'] = np.where(np.round(d['c'][:, 3] * 255) == 4, .95, low + (1 - low) * smooth(-.05, top, y)); return d
def mulchstrip(m, L, W, seed):
    r = np.random.default_rng(seed); n = [9, 5, 3][m.lod]; x = np.linspace(-L / 2, L / 2, n); e = np.r_[0, r.normal(0, .035, n - 2), 0]; P = np.stack([np.stack([x, np.full(n, y), z * (1 + e * (abs(z) > .1))], 1) for y, z in ((-.03, -W / 2), (.035, -W / 2 + .12), (.045, 0), (.035, W / 2 - .12), (-.03, W / 2))], 1); m.lay = 4; m.grid(P, P[..., [2, 0]] * V(1.3, .7), w=np.zeros(P.shape[:2] + (4,)), col=np.broadcast_to(V(.64, .56, .49), P.shape), N=np.broadcast_to(V(0, 1, 0), P.shape) + P * V(0, 0, .3), flip=True); m.lay = 0
def stems(m, spots, h, r, col=(.72, .62, .52)):
    if m.lod > 1: return
    m.lay = 7; l = m.lod; m.lod = 0
    for (x, z), k in zip(spots, range(99)): m.tube([V(x, -.06, z), V(x + math.sin(k * 2.1) * .03, h * .5, z * .9), V(x + math.sin(k * 3.7) * .07, h, z * 1.1)], r, 4 if l == 0 else 3, False, w=(0, 0, 0, 0)); m.c[-1][:, :3] = V(*col)
    m.lod = l; m.lay = 0

# ---------------------------------------------------------------- hedges
def hedge(name, seed, H, W, mat, tint, sprigs, size, proud, wild=.0, L=2., gap=.13, mulch=True, flowers=None, bump=.045):
    """two metres of hedge, the same cut at both ends so that lengths join; its ends are closed and bulge a little (hidden inside the next length)"""
    lump = Lumps(seed, 3.2); slow = Lumps(seed + 50, 1.6); tint = np.asarray(tint, float); out = []; r0 = np.random.default_rng(seed); R = min(.16, W * .28)
    # the cut across: up one side, round the shoulder, over, down
    hw = W / 2; half = [(-hw * .70, gap), (-hw * .93, gap + .10), (-hw, gap + (H - gap) * .45), (-hw * .985, H - R * 1.3), (-hw + R * .30, H - R * .32), (-hw + R * 1.2, H - .012), (0, H + .01)]
    sec = np.array(half + [(-z, y) for z, y in half[-2::-1]]); arc = np.r_[0, np.cumsum(np.hypot(*np.diff(sec, axis=0).T))]; kt = max(2, 2 * round(arc[-1] / TILE / 2)); S = lambda s: np.stack([np.interp(s * arc[-1], arc, sec[:, 0]), np.interp(s * arc[-1], arc, sec[:, 1])], -1)
    def skin(x, s):
        """place and direction of the skin at x along, s across 0..1"""
        def at(x, s): q = S(s); w = np.clip((1 - np.abs(x)) / .22, 0, 1) ** .5; o = np.stack([0 * s, np.interp(s * arc[-1], arc, np.r_[0, 0, .1, .5, .8, 1, 1, 1, .8, .5, .1, 0, 0]), np.interp(s * arc[-1], arc, np.r_[-.6, -.8, -1, -.9, -.6, -.2, 0, .2, .6, .9, 1, .8, .6])], -1); P = np.stack([x, q[..., 1], q[..., 0]], -1); return P + o * (w * (bump * lump(P * V(1, 1, 1)) + bump * 1.1 * slow(P)))[..., None]
        P = at(x, s); e = .012; a, b = at(np.clip(x + e, -1, 1), s) - at(np.clip(x - e, -1, 1), s), at(x, np.clip(s + e, 0, 1)) - at(x, np.clip(s - e, 0, 1)); n = unit(np.cross(b, a)); c = V(0, H * .5, 0); f = ((P * V(0, 1, 1) - c) * n).sum(-1) < 0; n = np.where(f[..., None], -n, n); return P, n
    # where sprigs stand: along both shoulders, on top, on the sides, a few at the ends
    spots = []
    def add(x, s, up, out_, sz, pr): spots.append((x, s, up, out_, sz, pr))
    sh = arc[4] / arc[-1]
    for i in range(26): add(((i * .61803) % 1 - .5) * 1.96, (sh if i % 2 else 1 - sh) + r0.normal(0, .012), 1., .55, 1., 1.)
    for i in range(14): add(((i * .7548) % 1 - .5) * 1.9, r0.uniform(sh + .04, 1 - sh - .04), .35, 1., .9, .7)
    for i in range(30 if mat == 'mat_broad' else 10): q = ((i * .5698) % 1) * (sh - .10) + .08; add(((i * .7548) % 1 - .5) * 1.94, q if i % 2 else 1 - q, .9, .38, .85, .38)
    for i in range(16): q = ((i // 4 * .27) % 1) * (sh + .06) + .06; add((.985 if i % 2 else -.985), q if i % 4 < 2 else 1 - q, .8, .35, .85, .42)   # over the joints, and round the ends
    order = list(range(0, 26, 2)) + list(range(len(spots) - 16, len(spots) - 8)) + list(range(1, 26, 2)) + list(range(len(spots) - 8, len(spots))) + list(range(26, len(spots) - 16)); wildR = np.random.default_rng(seed + 9)
    look = [(wildR.random(), wildR.random(), wildR.normal(size=3), wildR.random(), wildR.uniform(.86, 1.1)) for _ in spots]
    for lod in (0, 1, 2):
        m = Mesh(lod); x = np.linspace(-1, 1, 3 * [3, 2, 1][lod] + 1); key = arc[[1, 2, 3, 4, 5]] / arc[-1] if lod == 0 else arc[[2, 4, 5]] / arc[-1] if lod == 1 else arc[[4]] / arc[-1]; s = np.unique(np.round(np.r_[np.arange(kt + 1) / kt, key, 1 - key], 6)); s = s[np.r_[True, (np.diff(s) > .012) | (np.abs(s[1:] * kt - np.round(s[1:] * kt)) < 1e-4)]]
        G = np.meshgrid(x, s, indexing='ij'); P, N = skin(*G); tone = (1 + .09 * lump(P * 1.3) + .08 * slow(P)) * (.72 + .28 * smooth(0, .5, P[..., 1] / H)); sheet(m, P, N, np.round((x + 1) * 1.5, 6), np.round(s * kt, 5), mat, tint, tone)
        for e in (-1, 1):   # the ends
            hs = np.linspace(0, .5, [6, 4, 3][lod]); a, _ = skin(np.full_like(hs, float(e)), hs); b, _ = skin(np.full_like(hs, float(e)), 1 - hs); w = np.linspace(0, 1, [5, 3, 3][lod]); Q = a[:, None] + (b - a)[:, None] * w[None, :, None]; Q[..., 0] += e * .11 * np.sin(np.pi * w)[None] * np.sin(np.pi * np.clip(hs * 1.9 + .1, 0, 1))[:, None]; nn = np.broadcast_to(V(e, .15, 0), Q.shape) + Q * V(0, .1, .9 / W); u0, v0, u1, v1 = cell(mat); T = np.stack([u0 + (u1 - u0) * np.clip(Q[..., 2] / max(1, W) + .5, 0, 1), v1 - (v1 - v0) * np.clip((Q[..., 1] - gap) / max(.8, (H - gap)), 0, 1)], 2); W4 = np.zeros(Q.shape[:2] + (4,)); W4[..., 0] = Q[..., 1] * .10; W4[..., 1] = .03; W4[..., 2] = .3
            m.grid(Q, T, w=W4, col=np.broadcast_to(np.clip(tint * .95, 0, 1), Q.shape) * (.72 + .28 * smooth(0, .5, Q[..., 1:2] / H)), N=unit(nn), flip=False); m.c[-1][:, 3] = SKIN
        cnt = [len(order), 38, 15][lod]
        for k in order[:cnt]:
            xx, ss, up, ou, sz, pr = spots[k]; g = look[k]; p, n = skin(np.array(xx), np.array(np.clip(ss, 0, 1))); d = unit(V(0, up, 0) + n * ou + g[2] * .22 + V(1, 0, 0) * (g[0] - .5) * .9); z = size * sz * (.8 + .45 * g[1]) * [1, 1.12, 1.45][lod]; pd = proud * pr * (.55 + .9 * g[0]) + (wild * g[3] ** 4 if k < 40 else 0); nm = sprigs[int(g[3] * 997) % len(sprigs)]
            if flowers and k % 5 < 2 and k < 40: nm = flowers; pd = max(pd, proud * .9)
            root = p + n * pd - d * z * .90; root = root if root[1] > gap * .6 else root + V(0, gap * .6 - root[1], 0); sprig(m, root, d, unit(n + g[2] * .25 + V(0, .1, 0)), z, nm, tint * g[4] * (1.15 if nm == flowers else .84 if nm == 'ficus_f' else .88), g[0], lean=.55, sway=.12, flip=g[1] < .5)
        if gap > .05: stems(m, [(-.86 + i * .29 + .05 * math.sin(i * 5), hw * .45 * (1 if i % 2 else -1)) for i in range([7, 4, 0][lod])], gap + .12, .014)
        if mulch: mulchstrip(m, L, W + .10, seed)
        out.append(finish(m, H))
    save(name, out, dict(kind='plant', len=L))

# ---------------------------------------------------------------- shrubs
FACES = [(V(0, 1, 0), V(1, 0, 0), V(0, 0, 1)), (V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)), (V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0)), (V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)), (V(0, 0, -1), V(1, 0, 0), V(0, 1, 0))]
class Mound:
    """a shrub's closed body: a rounded block, narrower at the foot, with lobes"""
    def __init__(s, seed, H, W, D=None, e=2.5, foot=.62, amp=.09, y0=-.02, k=1.9, base=None): s.l = Lumps(seed, k); s.H, s.W, s.D, s.e, s.foot, s.amp, s.y0 = H, W, D or W, e, foot, amp, y0; s.base = base
    def at(s, c):
        q = c / (np.abs(c) ** s.e).sum(-1, keepdims=True) ** (1 / s.e); k = 1 + s.amp * s.l(q); y = (q[..., 1] * .5 + .5); f = s.foot + (1 - s.foot) * smooth(0, .42, y); return np.stack([q[..., 0] * s.W / 2 * f * k, s.y0 + s.H * y * (1 + (k - 1) * y), q[..., 2] * s.D / 2 * f * k], -1)
    def skin(s, c):
        c = np.asarray(c, float); c = c / np.linalg.norm(c, axis=-1, keepdims=True); t = unit(np.cross(c, np.where(np.abs(c[..., 1:2]) < .8, V(0, 1, 0), V(1, 0, 0)))); b = np.cross(c, t); e = .03; P = s.at(c); n = unit(np.cross(s.at(c + t * e) - s.at(c - t * e), s.at(c + b * e) - s.at(c - b * e))); n = np.where((n * c).sum(-1, keepdims=True) < 0, -n, n); return P, n
    def body(s, m, mat, tint, n, tile=TILE):
        tint = np.asarray(tint, float)
        for f, (o, u, v) in enumerate(FACES):
            eu = (s.W if abs(u[0]) else s.D) * 1.02; ev = (s.D * 1.02 if f == 0 else s.H * 1.05); ku, kv = max(1, round(eu / tile)), max(1, round(ev / tile)); U, V_ = np.linspace(0, ku, ku * math.ceil(n / ku) + 1), np.linspace(0, kv, kv * math.ceil(n / kv) + 1); a = np.tan(np.linspace(-1, 1, len(U)) * .76) / math.tan(.76); b = np.tan(np.linspace(-1, 1, len(V_)) * .76) / math.tan(.76)
            c = o + a[:, None, None] * u + b[None, :, None] * v; P, N = s.skin(c); tone = (1 + .13 * s.l(P * 1.7 + 3)) * (.70 + .30 * smooth(0, .55, P[..., 1] / s.H)); sheet(m, P, N, U, V_, mat, tint, tone)
def fib(n, lo=-.55):
    """directions spread evenly over the part of a ball above lo, each prefix of the list spread evenly too"""
    i = np.arange(n); y = 1 - (1 - lo) * ((i * .7548776662 + .06) % 1); a = ((i * .5698402910) % 1) * 6.28319;   # (two numbers that do not follow each other: with the golden ratio in both, all sprigs stood on one spiral)
    r = np.sqrt(np.clip(1 - y * y, 0, 1)); return np.stack([r * np.cos(a), y, r * np.sin(a)], 1)
def shingle(nn, g, out, spread):
    """which way a sprig lies on a shrub: up along its skin, lifted off it, so that they cover each other like tiles and nearly all of each is seen"""
    t = V(0, 1, 0) - nn * nn[1]; k = np.linalg.norm(t); t = t / max(k, 1e-3) * smooth(.15, .5, k) + (g - nn * (g @ nn)) * (.25 + .9 * (1 - smooth(.15, .6, k))); return unit(unit(t) + nn * out + g * spread * .5)
def shrub(name, seed, H, W, mat, tint, sprigs, n, size, proud, D=None, up=.8, out_=.55, droop=0., foot=.80, amp=.09, e=2.5, stem=4, flower=None, share=.4, stint=None, bigger=(1, 1.15, 1.5), few=(1, .52, .24), lean=.5, tile=TILE, spread=.35, heart=.74, dim=.84, clipped=False):
    b = Mound(seed, H * heart, W * heart, (D or W) * heart, foot=foot, amp=amp, e=e, y0=-.09); C = fib(n); lv = []; tint = np.asarray(tint, float); st = tint * 1.08 if stint is None else np.asarray(stint, float)
    r = np.random.default_rng(seed + 3); look = [(r.random(), r.random(), r.normal(size=3), r.uniform(.84, 1.12), r.random()) for _ in range(n)]
    for lod in (0, 1, 2):
        m = Mesh(lod); b.body(m, mat, tint * dim, [4, 3, 2][lod], tile)
        for i in range(max(4, int(n * few[lod]))):
            g = look[i]; p, nn = b.skin(C[i]); d = shingle(nn, g[2], out_ if not clipped else 1.6, spread); z = size * (.78 + .44 * g[1]) * bigger[lod]; nm = flower if flower and g[4] < share else sprigs[i % len(sprigs)]; root = p + nn * proud * (.45 + 1.0 * g[0]) - d * z * .88 if clipped else p + nn * proud * .35 * g[0] - d * z * (.30 + .14 * g[0]); root[1] = max(root[1], .01); sprig(m, root, d, unit(nn + g[2] * .3 + V(0, .15, 0)), z, nm, (st if nm != flower else V(1, 1, 1)) * g[3], g[0], droop=droop, lean=lean, sway=.3, flip=g[1] < .5)
        if stem: stems(m, [(math.cos(i * 2.4) * W * .16, math.sin(i * 2.4) * W * .16) for i in range([stem, stem // 2, 0][lod])], H * .4, .012 * W + .004)
        lv.append(finish(m, H))
    save(name, lv, dict(kind='plant'))
def tussock(m, at, H, name, n, rng, tint, lean=.5, droop=.7, size=None, r=.06):
    """a clump of grass: blades in sheaves that lean out all round"""
    n = max(2, round(n * [1, .6, .35][m.lod])); m.push(at)
    for i in range(n):
        a = i * 2.39996 + rng.normal(0, .2); q = ((i + .5) / n) ** .6; o = V(math.cos(a), 0, math.sin(a)); z = (size or H) * rng.uniform(.82, 1.12) * [1, 1.08, 1.2][m.lod]; sprig(m, o * r * q + V(0, -.03, 0), V(0, 1, 0) + o * lean * q * 1.3, unit(o + V(0, .3, 0) + rng.normal(0, .3, 3)), z, name, np.asarray(tint, float) * rng.uniform(.85, 1.1), rng.random(), droop=droop * (.4 + q), lean=.6, sway=.8, pinch=.42, light=unit(o * .5 + V(0, 1, 0)), flip=rng.random() < .5)
    m.pop()
def small(m, rng, at, H, W, mat, tint, sprigs, n, size, proud=.06, flower=None, share=.5, seed=0):
    """a little dense mound for beds"""
    b = Mound(seed, H * .85, W * .85, foot=.7, amp=.07); m.push(at); b.body(m, mat, tint, [2, 1, 1][m.lod]); C = fib(n)
    for i in range(max(2, int(n * [1, .55, .3][m.lod]))): g = rng.random(4); p, nn = b.skin(C[i]); d = shingle(nn, (g[:3] - .5) * 1.4, .55, .5); z = size * (.8 + .4 * g[1]) * [1, 1.15, 1.4][m.lod]; nm = flower if flower and g[3] < share else sprigs[i % len(sprigs)]; root = p + nn * proud * .4 * g[0] - d * z * .34; root[1] = max(root[1], .01); sprig(m, root, d, unit(nn + (g[:3] - .5) * .6), z, nm, (np.asarray(tint, float) * (.80 if nm == 'ficus_f' else 1.0) if nm != flower else V(1, 1, 1)) * (.85 + .25 * g[2]), g[0], sway=.25, rows=[3, 2, 2][m.lod], flip=g[1] < .5)
    m.pop()

GREEN, DARK, OLIVE = V(1.0, .98, .92), V(.88, .92, .90), V(.98, .94, .80)
def bougain(name, wall=False, seed=2):
    """bougainvillea: a leafy heart, and long canes that arch out of it and hang, full of bracts. wall: it has climbed over a garden wall (1.9 m) and hangs down both sides"""
    lv = []
    for lod in (0, 1, 2):
        m = Mesh(lod); r = np.random.default_rng(seed)
        if not wall:
            b = Mound(seed, 1.2, 1.35, 1.25, foot=.8, amp=.17); b.body(m, 'mat_broad', V(.70, .78, .66), [4, 3, 2][lod]); n = 62; C = fib(n, -.35)
            for i in range([n, 36, 18][lod]):
                g = r.random(5); p, nn = b.skin(C[i]); o = unit(nn * V(1, .25, 1) + 1e-6); d = unit(o * (.75 + .3 * g[0]) + V(0, .75 + .5 * g[1], 0)); green = i % 9 in (3, 7); z = (.72 + .42 * g[2]) * [1, 1.08, 1.25][lod]; sprig(m, p - nn * .05 - d * z * .12, d, unit(o + V(0, .55, 0) + (g[:3] - .5) * .7), z * (.8 if green else 1), 'gumbo_f' if green else 'bougain', (V(.80, .98, .72) if green else V(1, 1, 1)) * (.86 + .26 * g[3]), g[4], droop=1.5 + g[0], lean=.45, sway=.7, rows=[5, 4, 3][lod], flip=g[1] < .5)
            stems(m, [(math.cos(i * 2.1) * .16, math.sin(i * 2.1) * .16) for i in range([5, 3, 0][lod])], .7, .022); H = 2.0
        else:
            b = Mound(seed + 5, .52, 3.0, .60, foot=.85, amp=.18, y0=1.55, k=2.6); b.body(m, 'mat_broad', V(.70, .78, .66), [5, 4, 3][lod]); n = 104
            for i in range([n, 60, 30][lod]):
                g = r.random(5); x = ((i * .61803) % 1 - .5) * 3.3; s = 1 if i % 2 else -1; k = 1 - (abs(x) / 1.8) ** 2 * .5; ends = abs(x) > 1.35; green = i % 10 in (3, 6, 9); o = unit(V(np.sign(x) * (.9 if ends else .15) + (g[0] - .5) * .8, 0, s * (1 if not ends else .5))); y = 1.85 + (g[1] - .35) * .42 * k; z = (.66 + .80 * g[2] ** 1.6) * (.8 if green else 1) * [1, 1.08, 1.25][lod]; d = unit(o * .8 + V(0, .05 + 1.0 * g[3] ** 1.5, 0)); sprig(m, V(x * .96, y, s * .14) - d * z * .06, d, unit(o + V(0, .45, 0) + (g[:3] - .5) * .6), z, 'gumbo_f' if green else 'bougain', (V(.80, .98, .72) if green else V(1, 1, 1)) * (.86 + .26 * g[3]), g[4], droop=2.2 + 1.4 * g[0], lean=.45, sway=.4, rows=[5, 4, 3][lod], flip=g[1] < .5)
            if lod < 2:
                m.lay = 7; l = m.lod; m.lod = 0
                for i in range(4): m.tube([V(.26 + .10 * math.sin(i * 2), -.1, .20), V(.22 + .13 * math.sin(i * 2.6 + 1), .45, .21), V(.16 + .20 * math.sin(i * 2.2 + 2), .95, .20), V(-.1 + i * .22, 1.45, .18), V(-.5 + i * .5, 1.85, .16)], [.036, .030, .024, .018, .012], 5, False, w=(0, 0, 0, 0)); m.c[-1][:, :3] = V(.80, .68, .55)
                m.lod = l; m.lay = 0
                for i in range([9, 5][lod]): g = r.random(4); sprig(m, V(.2 + (g[0] - .5) * .3, .35 + i * .13, .22), V((g[1] - .5) * 1.6, .7, .35), V((g[1] - .5), .2, 1.), .34 + .2 * g[2], 'gumbo_f', V(.80, .98, .72) * (.8 + .25 * g[3]), g[0], droop=.8, sway=.3, flip=g[1] < .5)
            H = 2.3
        lv.append(finish(m, H, .5) if not wall else finish(m, H, .62))
    save(name, lv, dict(kind='plant'))
def philo(m, rng, at, n=13, k=1.):
    for i in range([n, n * 3 // 4, n // 2][m.lod]): a = i * 2.4 + rng.normal(0, .25); q = (i + .5) / n; L = k * rng.uniform(.62, .86); blade(m, np.asarray(at) + V(math.cos(a) * .06, .04, math.sin(a) * .06), a, math.radians(62 - 40 * q), math.radians(rng.uniform(50, 85)), L, L * rng.uniform(.60, .68) * [1, 1.05, 1.15][m.lod], 'philo', fold=.22, ns=5, ph=rng.random(), stalk=k * rng.uniform(.34, .62) * (1.15 - .5 * q), r=.010, tint=V(.98, 1, .92) * rng.uniform(.8, 1.05), twist=rng.normal(0, .25)); m.c[-1][:, 3] = CODE[0] / 255
def crot(m, rng, at, k=1.):
    m.push(at, k=k)
    for i in range([6, 4, 3][m.lod]): a = i * 2.4 + rng.normal(0, .2); o = V(math.cos(a), 0, math.sin(a)); sprig(m, o * .05 + V(0, -.02, 0), V(0, 1, 0) + o * (.12 + .5 * (i % 3) / 2), unit(o + rng.normal(0, .3, 3) * V(1, .2, 1)), .62 * rng.uniform(.8, 1.12) * [1, 1.1, 1.2][m.lod], 'croton', V(1, 1, 1) * rng.uniform(.82, 1.08), rng.random(), lean=.55, sway=.3, light=unit(o + V(0, .8, 0)), flip=rng.random() < .5)
    m.pop()
def model(name, f, H, low=.45):
    lv = []
    for lod in (0, 1, 2): m = Mesh(lod); f(m, np.random.default_rng(sum(map(ord, name)))); lv.append(finish(m, H, low))
    save(name, lv, dict(kind='plant', **({'len': 2} if name.startswith('bed_strip') else {})))
def plant_in(m, r, k, at, i):
    if k == 'liriope': tussock(m, at, .40, 'liriope', 6, r, V(.92, 1, .86), .55, .9)
    elif k == 'ixora': small(m, r, at, .46, .50, 'mat_broad', V(.80, .88, .80), ['hedge'], 8, .30, .07, 'ixora', .75, seed=i % 4)
    elif k == 'green': small(m, r, at, .48, .50, 'mat_fine', V(.98, 1, .92), ['ficus_f'], 7, .28, .05, seed=i % 4)
    elif k == 'croton': crot(m, r, at)
    elif k == 'fern': trees.fern(m, r, at, r.uniform(.48, .62), 9)
    elif k == 'brom': trees.brom(m, r, at, [(1., .42, .5), (.95, 1., .7), (1., .55, .5)][i % 3], .36)
if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; want = lambda n: not only or any(n.startswith(o) for o in only); BR, FI = 'mat_broad', 'mat_fine'
    HE = {'hedge_a': dict(seed=9, H=1.35, W=.86, mat=BR, tint=GREEN, sprigs=['hedge'], size=.32, proud=.09, wild=.18), 'hedge_a2': dict(seed=19, H=1.42, W=.84, mat=BR, tint=GREEN * .97, sprigs=['hedge'], size=.36, proud=.13, wild=.32, bump=.065),
          'hedge_b': dict(seed=10, H=.62, W=.58, mat=FI, tint=V(1.0, .97, .88), sprigs=['ficus_f'], size=.24, proud=.045, wild=.06, gap=.07, bump=.022), 'hedge_d': dict(seed=14, H=.72, W=.64, mat=BR, tint=DARK * .95, sprigs=['hedge'], size=.27, proud=.075, wild=.05, gap=.07, bump=.03, flowers='ixora'),
          'hedge_c': dict(seed=21, H=1.95, W=.92, mat=FI, tint=GREEN, sprigs=['ficus_f'], size=.30, proud=.05, wild=.05), 'hedge_c2': dict(seed=27, H=1.98, W=.90, mat=FI, tint=GREEN * .96, sprigs=['ficus_f'], size=.33, proud=.08, wild=.16, bump=.06)}
    SH = {'bush_hibiscus': dict(seed=3, H=1.6, W=1.5, mat=BR, tint=V(.90, 1, .84), sprigs=['hibiscus'], n=46, size=.54, proud=.20, amp=.14, stint=V(1, 1, 1)), 'bush_ixora': dict(seed=4, H=.85, W=1.0, mat=BR, tint=V(.82, .90, .82), sprigs=['hedge'], flower='ixora', share=.8, n=34, size=.36, proud=.12, amp=.08, heart=.80), 'bush_green': dict(seed=6, H=1.25, W=1.4, mat=BR, tint=OLIVE, sprigs=['hedge'], n=58, size=.46, proud=.16, amp=.13),
          'bush_ficus': dict(seed=16, H=.95, W=1.05, mat=FI, tint=GREEN, sprigs=['ficus_f'], n=18, size=.26, proud=.045, amp=.04, e=2.2, heart=.93, dim=1., foot=.72, stint=GREEN * .95, clipped=True), 'bush_seagrape': dict(seed=5, H=1.6, W=2.1, mat=BR, tint=V(.74, .84, .74), sprigs=['grape_f'], n=66, size=.72, proud=.26, amp=.16, tile=.95, bigger=(1, 1.12, 1.4))}
    for n, a in HE.items():
        if want(n): hedge(n, **a)
    for n, a in SH.items():
        if want(n): shrub(n, **a)
    if want('bush_bougain'): bougain('bush_bougain')
    if want('climb_bougain'): bougain('climb_bougain', True)
    if want('bush_liriope'): model('bush_liriope', lambda m, r: tussock(m, V(0, 0, 0), .46, 'liriope', 10, r, V(.92, 1, .86), .6, .9), .4)
    if want('bush_muhly'): model('bush_muhly', lambda m, r: tussock(m, V(0, 0, 0), 1.15, 'grass', 13, r, V(1, 1, .86), .55, .8, r=.10), 1.1, .5)
    if want('bush_seaoats'): model('bush_seaoats', lambda m, r: tussock(m, V(0, 0, 0), .95, 'seaoats', 8, r, V(1, 1, 1), .45, .45, r=.12), .9, .6)
    if want('tuft'): model('tuft', lambda m, r: tussock(m, V(0, 0, 0), .24, 'grass', 5, r, V(1, 1, .9), .7, .9, r=.07), .24, .5)
    if want('bush_croton'): model('bush_croton', lambda m, r: [crot(m, r, V(math.cos(i * 2.4) * .26 * (i > 0), 0, math.sin(i * 2.4) * .26 * (i > 0)), 1.35 - .12 * i) for i in range(4)], 1.0)
    if want('plant_philo'): model('plant_philo', lambda m, r: philo(m, r, V(0, 0, 0)), .8)
    for n, ks in {'bed_liriope': ('liriope', 'liriope'), 'bed_ixora': ('ixora', 'ixora'), 'bed_fern': ('fern', 'fern'), 'bed_croton': ('croton', 'brom'), 'bed_mulch': (None, None), 'bed_green': ('liriope', 'green')}.items():
        if not want(n): continue
        def bed(m, r):
            trees.mulch(m)
            for ring, R, c in ((0, .80, 10), (1, .46, 5)):
                for i in range(c):
                    a = (i + ring * .5 + r.normal(0, .12)) / c * 6.283; at = V(math.cos(a), 0, math.sin(a)) * R * r.uniform(.93, 1.05) + V(0, .05, 0); k = ks[ring]
                    if k: plant_in(m, r, k, at, i)
                    elif ring == 0 and i % 4 == 0: tussock(m, at, .22, 'grass', 3, r, V(1, 1, .9), .7, .9)
        model(n, bed, .6)
    for n, ks in {'bed_strip_a': ('liriope', 'liriope'), 'bed_strip_b': ('green', 'liriope'), 'bed_strip_c': ('ixora', 'ixora'), 'bed_strip_d': ('croton', 'fern')}.items():
        if not want(n): continue
        def strip(m, r):
            m.lay = 7; m.col = V(1.0, .98, .93)
            for z in (-.44, .44): m.box((0, .07, z), (2, .2, .1), .012, uv=.6); m.w[-1][:] = 0
            m.lay = 4; X = np.linspace(-1, 1, 7); m.grid(np.array([[(x, .10 + .03 * math.sin(x * 5 + z * 7), z) for z in (-.4, 0, .4)] for x in X]), np.array([[(x * 1.7, z * 1.7) for z in (-.4, 0, .4)] for x in X]), w=np.zeros((7, 3, 4)), col=np.broadcast_to(V(.56, .47, .40), (7, 3, 3)), N=np.broadcast_to(V(0, 1, 0), (7, 3, 3))); m.lay = 0
            for row in (0, 1):
                for i in range(5): plant_in(m, r, ks[row], V(-.8 + i * .4 + r.normal(0, .045), .10, (-.2 if row else .2) + r.normal(0, .025)), i + row)
        model(n, strip, .65)
