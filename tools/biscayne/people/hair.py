"""Hair: one picture of strands (locks, waves, curls, braids, locs, lashes) and many styles grown from it as cards on the common skull of each sex (faces.py): every style fits every head.
   python hair.py [atlas] [styles...]   -> t/strands_k.webp, _ka.webp; piece/style/<name>.binz with four levels of its own (idx0..idx3)
   A style is a list of patches: where the roots are, which way the hair is combed, how long, how high it stands, what sort of lock."""
from faces import *
ST = PC + '/style'; os.makedirs(ST, exist_ok=True); AT = 1024; TAU = 2 * np.pi
# ---- the picture: x range and height range of each sort of lock, root at the top
REG = dict(a=(0, 128, 0, 1024), b=(128, 256, 0, 1024), c=(256, 384, 0, 1024), wave=(384, 512, 0, 1024), wisp=(512, 640, 0, 1024), curl=(640, 768, 0, 1024), braid=(768, 832, 0, 1024), loc=(832, 896, 0, 1024), tuft=(896, 1024, 0, 384), tuft2=(896, 1024, 384, 640), frizz=(896, 1024, 640, 896), lash=(896, 1024, 904, 1016))
def atlas():
    from PIL import ImageDraw
    K = 3; rng = np.random.default_rng(5); C, A = np.zeros((AT, AT), np.float32), np.zeros((AT, AT), np.float32)
    def lay(k, strands):  # strands: (x 0..1 across, y 0..1 down, tone, width px), drawn from the lowest to the uppermost
        x0, x1, y0, y1 = REG[k]; w, h = (x1 - x0) * K, (y1 - y0) * K; im = Image.new('F', (w, h), 0.); al = Image.new('L', (w, h), 0); d, e = ImageDraw.Draw(im), ImageDraw.Draw(al)
        for X, Y, t, wd in strands:
            n = len(X); px, py = X * w, Y * h; T = np.broadcast_to(t, n)
            for i in range(n - 1):
                ww = max(1, int(round(wd * K * (1 if np.ndim(wd) == 0 else 1) * min(1, (n - 1 - i) / (n * .22) + .25)))); q = [(px[i], py[i]), (px[i + 1], py[i + 1])]; d.line(q, fill=float(T[i]), width=ww); e.line(q, fill=255, width=ww)
        a = np.asarray(al.resize((x1 - x0, y1 - y0), Image.BOX), np.float32) / 255; c = np.asarray(im.resize((x1 - x0, y1 - y0), Image.BOX), np.float32); A[y0:y1, x0:x1] = a; C[y0:y1, x0:x1] = np.where(a > .02, c / np.maximum(a, .02), 0)
    def lock(n, spread, wav, freq, end, seed, taper=.0, root=.9, part=5):
        """n hairs side by side in a few bundles that share a bend; end: from where the first ones stop"""
        r = np.random.default_rng(seed); y = np.linspace(0, 1, 60); out = []; ph = r.uniform(0, TAU, part); am = r.uniform(.5, 1.2, part) * wav
        for k in range(n):
            q = r.integers(part); x0 = .5 + (r.random() - .5) * spread * root; x1 = .5 + (r.random() - .5) * spread * (1 - taper); L = end + (1 - end) * r.random() ** .7; yy = .055 * r.random() ** 1.5 + y * (L - .055);  # (they do not all begin on one line)
            x = x0 + (x1 - x0) * yy + am[q] * np.sin(yy * TAU * freq + ph[q]) * np.minimum(1, yy * 6) + .012 * np.sin(yy * TAU * r.uniform(1, 3) + r.uniform(0, 6)); t = r.uniform(.46, 1.0) * (.55 + .45 * k / n) * np.minimum(1, .55 + yy * 5); out.append((np.clip(x, .02, .98), yy, t, r.uniform(1.0, 1.9)))
        return out
    for i, k in enumerate('abc'): lay(k, lock(105 - 14 * i, .86, .012 + .008 * i, 1.2, .80 - .06 * i, 11 + i, .25 + .15 * i))
    lay('wave', lock(95, .62, .085, 3.4, .84, 21, .2, 1, 3)); lay('wisp', lock(13, .8, .03, 1.6, .6, 31, .3)); lay('tuft', lock(74, .84, .02, .6, .42, 41, .55)); lay('tuft2', lock(54, .8, .05, .8, .36, 42, .45))
    # curls: springs, the turn that lies in front bright, the one behind dark
    out = []; y = np.linspace(0, 1, 420)
    for k in range(15):
        c = .5 + (rng.random() - .5) * .42; am = rng.uniform(.13, .24); f = rng.uniform(8, 11); p = rng.uniform(0, TAU)
        for h in range(11): L = rng.uniform(.84, 1); yy = y * L; w = yy * TAU * f + p + rng.normal() * .22; out.append((np.clip(c + rng.normal() * .025 + am * np.sin(w) * np.minimum(1, yy * 8), .02, .98), yy + .010 * np.cos(w), (.50 + .42 * np.cos(w)) * rng.uniform(.7, 1.05) * (.6 + .4 * k / 15), 1.3))
    lay('curl', out)
    # frizz: small curls in all directions from a middle
    out = []
    for k in range(210): a = rng.uniform(0, TAU); r0 = rng.uniform(0, .30); L = rng.uniform(.10, .26); t = np.linspace(0, 1, 26); b = a + rng.normal() * 1.1; w = t * rng.uniform(6, 12); out.append((np.clip(.5 + np.cos(a) * r0 + np.cos(b) * L * t + .028 * np.cos(w + k), .01, .99), np.clip(.5 + np.sin(a) * r0 + np.sin(b) * L * t + .028 * np.sin(w + k), .01, .99), rng.uniform(.4, 1) * (.6 + .4 * k / 210), 1.2))
    lay('frizz', out)
    # a braid of three, and a loc: ropes with their own light and shade, a few hairs standing off
    Y, X = np.mgrid[0:1024, 0:64] / np.array([1024., 64.])[:, None, None]; u = (X - .5) / .40
    def rope(k, f):
        x0, x1, y0, y1 = REG[k]; t, a = f(u, Y); n = nd.gaussian_filter(rng.random((1024, 64)), (5, .8)); n = (n - n.mean()) / n.std(); C[y0:y1, x0:x1] = np.clip(t * (1 + .17 * n), .05, 1); A[y0:y1, x0:x1] = a
        for _ in range(130): i, j = rng.integers(0, 1000), rng.integers(4, 60); L = rng.integers(5, 16); s_ = np.sign(j - 32 + .1); jj = np.clip(j + s_ * np.arange(L) * .7, 0, 63).astype(int); A[y0 + i:y0 + i + L, x0 + jj] = np.maximum(A[y0 + i:y0 + i + L, x0 + jj], .55); C[y0 + i:y0 + i + L, x0 + jj] = np.maximum(C[y0 + i:y0 + i + L, x0 + jj], .5)
    def braid(u, y): v = y * 15; best = np.zeros_like(u); m = np.zeros_like(u); [(lambda c, s: (lambda d, z: (np.copyto(best, np.where(z > m, .32 + .68 * np.sqrt(np.clip(1 - d ** 2, 0, 1)) * (.75 + .25 * z), best)), np.copyto(m, np.maximum(m, z))))(np.clip(abs(u - .42 * s * np.sin((v + c) * TAU / 2 * 1)) / .52, 0, 1.2), np.where(abs(u - .42 * s * np.sin((v + c) * TAU / 2)) < .52, .5 + .5 * np.cos((v + c) * TAU / 2 + s) , 0)))(c, s) for c, s in ((0, 1), (.667, 1), (1.333, 1))]; return best, ((abs(u) < .92 - .1 * abs(np.sin(v * TAU))) & (m > 0)) * np.clip((1 - y) * 40, 0, 1)
    def loc(u, y): r = .82 + .10 * np.sin(y * 90) + .06 * np.sin(y * 41 + 1); q = np.clip(1 - (u / r) ** 2, 0, 1); return (.30 + .62 * np.sqrt(q)) * (.86 + .14 * np.sin(y * 230 + u * 3)), (abs(u) < r) * np.clip((1 - y) * 60, 0, 1)
    rope('braid', braid); rope('loc', loc)
    r = np.random.default_rng(8); lay('lash', [((lambda x0, b: (np.clip(x0 + b * np.linspace(0, 1, 14) ** 1.6, .01, .99), np.linspace(0, 1, 14) * r.uniform(.55, 1), .5, 1.3))(x, (x - .4) * .13 + r.normal() * .012)) for x in np.linspace(.05, .95, 26)])
    # colour spread under the edges so that small copies do not turn dark there
    for (x0, x1, y0, y1) in REG.values(): s = (slice(y0, y1), slice(x0, x1)); C[s] = fill(C[s][..., None], A[s] > .2)[..., 0]
    im = enc(np.clip(C, 0, 1) ** 1.25 * .5); Image.fromarray((np.repeat(im[..., None], 3, -1) * 255 + .5).astype(np.uint8)).save(OUT + '/strands_k.webp', quality=80, method=6); Image.fromarray((A * 255 + .5).astype(np.uint8)).save(OUT + '/strands_ka.webp', quality=60, method=6); json.dump({'mean': float((np.clip(C, 0, 1) ** 1.25 * .5)[A > .5].mean())}, open(ST + '/strands.json', 'w'))
# ---- growing
UP = np.array([0, 1., 0]); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
class Scalp:
    def __init__(s, sex):
        s.sex = sex; s.S = skull(); s.e = EY[sex]; s.c = CEN[sex]; th, ph = np.meshgrid(np.linspace(-np.pi, np.pi, 361), np.linspace(-1.1, np.pi / 2, 180)); P = s.c + np.stack([np.sin(th) * np.cos(ph), np.sin(ph), np.cos(th) * np.cos(ph)], -1).reshape(-1, 3) * .1; s.P = onskull(P, sex, s.S); s.h = hairline(s.P, sex); top = bx.read(f"{PC}/{'Female_Adult_08' if sex == 'f' else 'Male_Adult_09'}_top.binz")[0]; t = top['pos'].reshape(-1, 3); k = (t[:, 1] > .95) & (abs(t[:, 0]) < .34); s.body = cKDTree(t[k]); s.bp, s.bn = t[k], top['nrm'].reshape(-1, 3)[k]
        s.A = np.cos(ph).ravel()
    def on(s, P, off=0.): return onskull(P, s.sex, s.S, off)
    def height(s, P): th, ph, R = sph(P, s.sex); q = onskull(P, s.sex, s.S); return R - np.linalg.norm(q - s.c, axis=1)
    def nrm(s, P): return unit((P - s.c) * [1.12, 1, .82])
    def roots(s, n, where, rng):
        """n places as evenly spread as can be, in an order in which every first part is spread evenly too"""
        w = where(s.P - [0, s.e[1], s.e[2]], s.h); ok = w > 0; p = s.A * np.clip(w, 0, 1); i = rng.choice(len(s.P), min(int(ok.sum()), 7000), replace=False, p=p / p.sum()); Q = s.P[i]; d = np.full(len(Q), 9.); o = [0]
        for _ in range(min(n, len(Q)) - 1): d = np.minimum(d, np.linalg.norm(Q - Q[o[-1]], axis=1)); o.append(int(d.argmax()))
        return Q[o]
    def push(s, P, off):  # out of the skull, neck, shoulders
        q = P[:, 1] - s.e[1]; P = P.copy(); z = P[:, 2] - s.e[2]; hem = getattr(s, 'fringe', .050); f = (q < hem) & (z > -.062) & (q > -.16); lim = .069 + .006 * np.clip(-q / .06, 0, 1) - .030 * np.clip((-q - .07) / .06, 0, 1); inn = f & (abs(P[:, 0]) < lim); P[inn, 0] = np.sign(P[inn, 0] + 1e-9) * (abs(P[inn, 0]) * .45 + lim[inn] * .55); P[inn, 2] -= .006  # the face stays free
        near = q > -.075; lift = np.maximum(off - s.height(P), 0); k = near & (lift > 0); P[k] += s.nrm(P[k]) * lift[k][:, None]; d, i = s.body.query(P); n = s.bn[i]; o = ((P - s.bp[i]) * n).sum(1); b = (q < -.09) & (o < off * .6 + .006) & (d < .08); P[b] += (n * (off * .6 + .006 - o)[:, None])[b]; return P
def grow(sc, R, comb, length, stand, stiff, seg, rng, wave=(0, 0), droop=1.0, lift=(.0, .5), lay=None):
    """R roots -> paths (n, seg+1, 3). comb(q, n) way it is combed (q from between the eyes); stand: metres its middle lies off the skull; stiff 0 falls at once .. 1 goes where it is combed; lift: how steeply it leaves the skin, for how long (share)"""
    n = len(R); L = length if np.ndim(length) else np.full(n, length); L = L * rng.uniform(.86, 1.08, n); lay = rng.random(n) if lay is None else lay; off = stand * (.25 + .75 * lay); P = sc.on(R, .0005); N0 = sc.nrm(P); q = lambda p: p - [0, sc.e[1], sc.e[2]]; d = unit(comb(q(P), N0)); d = unit(d - N0 * (d * N0).sum(1)[:, None]); d = unit(d + N0 * lift[0]); out = [P]; ph = rng.uniform(0, TAU, n); jit = rng.normal(size=(n, 3)) * .10
    for i in range(seg):
        t = (i + .5) / seg; Nn = sc.nrm(P); c = unit(comb(q(P), Nn)); c = unit(c - Nn * (c * Nn).sum(1)[:, None]); high = sc.height(P); g = -UP * droop; want = unit(c * stiff + g * (1 - stiff) + Nn * (lift[0] * np.clip(1 - t / max(lift[1], .01), 0, 1))[..., None] + jit); hang = q(P)[:, 1] < -.05; inw = np.c_[-np.clip(P[:, 0] / .10, -1.5, 1.5) * .42, 0 * P[:, 0], -np.clip(q(P)[:, 2] + .06, 0, .1) * 2]; want = np.where(hang[:, None], unit(g + jit * .5 + c * stiff * .15 + inw), want); d = unit(d * .45 + want * .55); side = unit(np.cross(d, Nn)); P = P + d * (L / seg)[:, None]
        if wave[0]: P = P + side * (np.cos(TAU * wave[1] * t + ph) * wave[0] * t ** .5)[:, None]
        P = sc.push(P, np.minimum(off, .004 + L * t * .8)); out.append(P)
    return np.stack(out, 1), lay
class Style:
    def __init__(s, name, sex): s.n, s.sc, s.parts, s.meta = name, SC[sex], [], {}; s.rng = np.random.default_rng(abs(hash_(name)) % 9999); s.sex = sex
    def cards(s, path, kind, width, lay, taper=(.75, 1, .7), flat=.62, cross=False, amp=1., fall=None, uv=(0, 1)):
        """paths -> strips; width in metres (root, middle, tip shares in taper). flat: how much the light goes by the round of the head instead of the card"""
        s.parts.append(dict(path=np.asarray(path, float), kind=np.array([kind] * len(path)) if isinstance(kind, str) else np.asarray(kind), w=np.broadcast_to(width, len(path)), lay=np.asarray(lay, float), taper=taper, flat=flat, cross=cross, uv=uv)); return s
    def patch(s, n, where, comb, length, stand, stiff, kinds, width, seg=6, wave=(0, 0), droop=1., lift=(0, .5), taper=(.75, 1, .7), flat=.62, uv=(0, 1), cross=False):
        R = s.sc.roots(n, where, s.rng); L = length(R - [0, s.sc.e[1], s.sc.e[2]]) if callable(length) else length; P, lay = grow(s.sc, R, comb, L, stand, stiff, seg, s.rng, wave, droop, lift); return s.cards(P, s.rng.choice(kinds.split(), len(P)), width * s.rng.uniform(.8, 1.2, len(P)), lay, taper, flat, uv=uv, cross=cross)
    def rope(s, path, w, kind, lay=.8, rep=1.):  # a braid or a loc: a tube of four sides
        s.parts.append(dict(tube=np.asarray(path, float), kind=kind, w=w, lay=lay, rep=rep)); return s
    def out(s):
        e = s.sc.e; V, U, NN, AO, idx = [], [], [], [], [[], [], [], []]; nv = 0; LV = [(1., 1., 1), (.58, 1.32, 2), (.24, 2.0, 2), (.10, 3.2, 3)]
        for l, (share, wide, thin) in enumerate(LV):
            for p in s.parts:
                if 'tube' in p:
                    if l == 3 and p['w'] < .012 and (len(idx[3]) and s.rng.random() < .0): continue
                    T = p['tube']; T = T[:, ::max(1, thin if l > 1 else 1)] if len(T[0]) > 6 else T; keep = max(1, int(len(T) * (1, 1, .6, .34)[l] + .5)); T = T[:keep]; w_ = p['w'] * (1, 1, 1.3, 1.8)[l]; sides = 4 if l == 0 else 3 if l == 1 else 2
                    for path in T:
                        m = len(path); d = unit(np.gradient(path, axis=0)); a = unit(np.cross(d, s.sc.nrm(path))); b = np.cross(a, d); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; x0, x1, y0, y1 = REG[p['kind']]; cols = sides + 1 if sides > 2 else 2; ang = np.linspace(0, TAU, cols) if sides > 2 else np.array([np.pi, 0]); tp = np.r_[np.linspace(.75, 1, m - 1), .7][:, None, None]; G_ = path[:, None] + (a[:, None] * np.cos(ang)[None, :, None] + b[:, None] * np.sin(ang)[None, :, None]) * w_ / 2 * tp; n_ = unit(unit(G_ - path[:, None]) * (.65 if sides > 2 else 0) + s.sc.nrm(path)[:, None] * .5 + b[:, None] * .1)
                        un = np.linspace(0, 2, cols) if sides > 2 else np.array([0., 1]); un = 1 - abs(1 - un) if sides > 2 else un; u = np.broadcast_to((x0 + 2 + un * (x1 - x0 - 4)) / AT, G_.shape[:2]); v = np.broadcast_to(((y0 + 4 + np.clip(arc / arc[-1], 0, 1) * (y1 - y0 - 8)) / AT)[:, None], G_.shape[:2]); q = np.arange(m * cols).reshape(m, cols) + nv; f = np.stack([q[:-1, :-1], q[1:, :-1], q[:-1, 1:], q[:-1, 1:], q[1:, :-1], q[1:, 1:]], -1).reshape(-1); V.append(G_.reshape(-1, 3)); NN.append(n_.reshape(-1, 3)); U.append(np.c_[u.ravel(), v.ravel()]); AO.append(np.repeat(np.clip(p['lay'] * np.linspace(.6, 1, m), 0, 1), cols)); idx[l].append(f); nv += m * cols
                    continue
                n = len(p['path']); keep = max(1, int(n * share + .5)); P = p['path'][:keep]; m0 = P.shape[1] - 1; m = max(2, int(np.ceil(m0 / thin))); at = np.linspace(0, m0, m + 1); i0 = np.minimum(at.astype(int), m0 - 1); P = P[:, i0] + (P[:, i0 + 1] - P[:, i0]) * (at - i0)[None, :, None]; t = at / m0; d = unit(np.gradient(P, axis=1)); Nn = s.sc.nrm(P.reshape(-1, 3)).reshape(P.shape); low = np.clip((-(P[..., 1] - e[1]) - .07) / .06, 0, 1)[..., None]; _, i = s.sc.body.query(P.reshape(-1, 3)); Nb = s.sc.bn[i].reshape(P.shape); Nn = unit(Nn * [1, 1, 1] * (1 - low) + unit((P - s.sc.c) * [1, 0, 1]) * low * .8 + Nb * low * .3); side = unit(np.cross(d, Nn)); side = np.where((np.linalg.norm(np.cross(d, Nn), axis=-1) < .25)[..., None], unit(side * .3 + unit(np.cross(d, [0, 0, 1.]))), side); tilt = s.rng.normal(size=(keep, 1, 1)) * .30; face = unit(np.cross(side, d)); side = unit(side + face * tilt); face = unit(np.cross(side, d)); face *= np.sign((face * Nn).sum(-1, keepdims=True) + 1e-9); a, b, c = p['taper']; tw = np.interp(t, [0, .45, 1], [a, b, c]); w = p['w'][:keep, None] * wide * tw[None]; bow = .16 * (l < 2)
                cols = 3 if l == 0 and p['w'].max() > .013 else 2; off = np.linspace(-1, 1, cols); G_ = P[:, :, None] + side[:, :, None] * (off[None, None, :, None] * w[..., None, None] / 2) - face[:, :, None] * ((abs(off)[None, None, :] ** 2) * w[..., None] * bow)[..., None]; n_ = unit(Nn[:, :, None] * p['flat'] + face[:, :, None] * (1 - p['flat']) + side[:, :, None] * off[None, None, :, None] * .38)
                flip = s.rng.random(keep) < .5; R = np.array([REG[k] for k in p['kind'][:keep]], float); uu = np.where(flip[:, None], -off[None], off[None]) * .5 + .5; u = (R[:, 0:1] + 2 + uu * (R[:, 1:2] - R[:, 0:1] - 4)) / AT; v0, v1 = p['uv']; v = (R[:, 2:3] + 3 + (v0 + t[None] * (v1 - v0)) * (R[:, 3:4] - R[:, 2:3] - 6)) / AT; U.append(np.stack([np.broadcast_to(u[:, None], G_.shape[:3]), np.broadcast_to(v[:, :, None], G_.shape[:3])], -1).reshape(-1, 2)); q = np.arange(keep * (m + 1) * cols).reshape(keep, m + 1, cols) + nv; f = np.stack([q[:, :-1, :-1], q[:, 1:, :-1], q[:, :-1, 1:], q[:, :-1, 1:], q[:, 1:, :-1], q[:, 1:, 1:]], -1).reshape(-1); idx[l].append(f); V.append(G_.reshape(-1, 3)); NN.append(n_.reshape(-1, 3)); ao = np.clip(.55 + .45 * p['lay'][:keep, None], 0, 1) * np.interp(t, [0, .25, 1], [.72, .97, 1])[None]; AO.append(np.repeat(ao.reshape(-1), cols)); nv += keep * (m + 1) * cols
        V, NN, U, AO = np.concatenate(V), np.concatenate(NN), np.concatenate(U), np.concatenate(AO); k_ = NARROW.get(s.n)
        if k_:  # long hair lies on the head and falls beside and behind the face: as grown it stood off it like a tent and hung before the cheeks, and seen a little from the side half the women of a street had no face
            q = V - [0, e[1], e[2]]; low_ = smooth(.055, .015, q[:, 1]); ax = abs(q[:, 0]); V[:, 0] = np.sign(q[:, 0]) * np.where(ax > .080, .080 + (ax - .080) * (1 - low_ * (1 - k_) - (1 - low_) * (1 - k_) * .6), ax); fr = smooth(.092, .004, q[:, 1]) * smooth(.030, .066, ax) * smooth(-.24, -.15, q[:, 1]); z_ = q[:, 2]; V[:, 2] = e[2] + np.where(z_ > -.078, -.078 + (z_ + .078) * (1 - fr * (.72 if k_ < .65 else .5)), z_); bk = q[:, 2] < -.185; V[bk, 2] = e[2] - .185 + (q[bk, 2] + .185) * (.5 + .5 * k_); V = s.sc.push(V, np.full(len(V), .003))
        y = V[:, 1] - e[1]; back = V[:, 2] < e[2] - .06; low = smooth(-.13, -.30, y); si = np.zeros((len(V), 4), np.uint8); si[:, 0], si[:, 1], si[:, 2] = IX['Head'], IX['Neck'], IX['Spine2']; sw = np.zeros((len(V), 4), np.float32); wn = smooth(-.09, -.17, y) * .35 * (1 - low); ws = low * .85; sw[:, 0], sw[:, 1], sw[:, 2] = 1 - wn - ws, wn, ws; tan = np.zeros((len(V), 4), np.float32); tan[:, 0] = 1; tan[:, 3] = 1
        arr = dict(pos=V.astype(np.float32), nrm=NN.astype(np.float32), tan=tan, uv=U.astype(np.float32), si=si, sw=sw, cut=np.zeros(len(V), np.uint8), ao=(AO * 255).astype(np.uint8), tex=np.full(len(V), 3, np.uint8)); arr['idx'] = np.concatenate(idx[0]).astype(np.uint32)
        for l in range(4): arr[f'idx{l}'] = np.concatenate(idx[l]).astype(np.uint32)
        bx.write(f'{ST}/{s.n}.binz', arr, {'sex': s.sex, **s.meta}, 5); print(s.n, 'corners', len(V), 'tris', '/'.join(str(len(arr[f'idx{l}']) // 3) for l in range(4)), s.meta, flush=True)
NARROW = dict(long_f=.42, wavy_f=.48, lob_f=.45, bob_f=.45, fringe_f=.42, curly_f=.72, boxbraids_f=.65, surf_m=.6)  # how much of what stands off the head is left
def hash_(t): h = 7; [h := (h * 31 + ord(c)) % 1000003 for c in t]; return h
SC = {}
# ---- where and which way. q = from the middle between the eyes (x, y, z), h = metres inside the hairline
IN = lambda q, h: (h > .002) * 1.; TOP = lambda y0=.062: (lambda q, h: ((h > .001) & (q[:, 1] > y0 - np.clip(-q[:, 2] - .10, 0, 1) * .10)) * 1.); SIDES = lambda y1=.075: (lambda q, h: ((h > .0) & (q[:, 1] < y1)) * 1.)
FRONT = lambda q, h: ((h > .0) & (h < .012) & (q[:, 2] > -.07) & (q[:, 1] > .044)) * 1.
back = lambda q, n: np.c_[q[:, 0] * 1.2, np.where(q[:, 2] > -.10, .35, -.9), -np.ones(len(q))]; down = lambda q, n: np.c_[0 * q[:, 0], -np.ones(len(q)), np.where(q[:, 2] > -.06, -.35, .0)]; fwd = lambda q, n: np.c_[q[:, 0] * 2.5, -.25 + 0 * q[:, 0], np.ones(len(q))]
def part(x0=0., b=.45):
    def f(q, n): k = np.clip((q[:, 2] + .165) / .05, 0, 1) * np.clip((q[:, 1] - .02) / .05, 0, 1); return np.c_[np.sign(q[:, 0] - x0 + 1e-6) * (.12 + .88 * k), -.35 - 4 * abs(q[:, 0] - x0) - (1 - k) * 1.5, -b * (.3 + .7 * k)]  # (at the back it simply falls)
    return f
def crown(q, n): r = np.c_[q[:, 0], 0 * q[:, 0], q[:, 2] + .125]; return unit(r) + [0, -.55, 0]
def chaos(f, k, seed): r = np.random.default_rng(seed); return lambda q, n: unit(f(q, n)) + np.stack([np.sin(q @ r.normal(size=3) * 90 + r.uniform(0, 6)) for _ in range(3)], -1) * k
def around(c, r, turns, n, tilt=0.): a = np.linspace(0, TAU * turns, n); return c + np.c_[np.cos(a) * r, np.sin(a) * r * np.cos(tilt), np.sin(a) * r * np.sin(tilt)]
def fly(s, n=16, L=.05): return s.patch(n // 2, lambda q, h: ((h > .02)) * 1., chaos(crown, .7, 9), L, .016, .5, 'wisp', .018, 4, lift=(.5, .6))
def gather(s, sc, to, n=150, w=.017, kinds='a a b c', stand=.005):  # all hair drawn tight to one place
    e = np.array([0, sc.e[1], sc.e[2]]); T = e + to; R = sc.roots(n, IN, s.rng); seg = 8; lay = s.rng.random(n); t = np.linspace(0, 1, seg + 1); P = []
    for r, l in zip(R, lay):  # over the round of the head, the front ones over its top
        a, b = unit(r - sc.c), unit(T - sc.c); m = unit(np.array([a[0] * 1.3, 1.0 if a[2] > -.2 else .25, -.15 if a[2] > -.2 else -.6])); d = unit(np.outer((1 - t) ** 2, a) + np.outer(2 * t * (1 - t) * 1.1, m) + np.outer(t * t, b)); mid = sc.on(sc.c + d * .1, stand * (.2 + .8 * l)); k = smooth(.80, 1, t)[:, None]; P.append(mid * (1 - k) + (T + s.rng.normal(size=3) * .006) * k)
    return s.cards(np.array(P), s.rng.choice(kinds.split(), n), w * s.rng.uniform(.8, 1.2, n), lay, (.8, 1, .45), .78, uv=(0, .7))
def tail(s, sc, frm, n, L, w, dirs, kinds='a b wave', spread=.018, seg=9, wave=(.004, 1.5)):
    e = np.array([0, sc.e[1], sc.e[2]]); F = e + frm; d0 = unit(np.array(dirs, float)); P = []; lay = s.rng.random(n)
    for i in range(n):
        a = s.rng.uniform(0, TAU); o = np.array([np.cos(a), np.sin(a) * .5, np.sin(a) * .5]) * spread * (.3 + .7 * lay[i]); p = F + o * .35; d = unit(d0 + o * 14); q = [p]
        for k in range(seg): d = unit(d * .62 + np.array([0, -1, 0]) * .38 + o * 2.5 * (k < 3)); p = p + d * L * s.rng.uniform(.9, 1.05) / seg + o * wave[0] * 0; q.append(p)
        P.append(q)
    P = np.array(P); sh = P.shape; return s.cards(sc.push(P.reshape(-1, 3), .01).reshape(sh), s.rng.choice(kinds.split(), n), w * s.rng.uniform(.8, 1.25, n), lay, (.6, 1, .55), .5)
def bun(s, sc, at, r, n=46, kinds='a b c'):
    e = np.array([0, sc.e[1], sc.e[2]]); c = e + at; P = []; ax = unit(np.array(at) - [0, .02, -.085]); u = unit(np.cross(ax, [1, .1, 0])); v = np.cross(ax, u)
    for i in range(n): f = s.rng.uniform(0, TAU); m = s.rng.uniform(-.9, .9); a = f + np.linspace(0, 2.0, 7); rr = r * np.sqrt(max(.05, 1 - (m * .75) ** 2)) * s.rng.uniform(.88, 1.05); P.append(c + np.outer(np.cos(a), u) * rr + np.outer(np.sin(a), v) * rr + ax * (m * r * .78 + np.sin(np.linspace(0, 3.1, 7)) * r * .12)[:, None])
    s.cards(np.array(P), s.rng.choice(kinds.split(), n), r * .75, s.rng.uniform(.5, 1, n), (.8, 1, .8), .1, uv=(.2, .7)); p = s.parts[-1]; p['round'] = (c, ax); return s
S_ = {}
def style(sex, **meta):
    def f(fn): S_[fn.__name__] = (sex, fn, meta); return fn
    return f
# paint = how dark the scalp is under it (top, sides); fur = short hair by the shader (mm on top, at the sides); hat = goes under a hat
LINEAT = lambda x0: (lambda q, h: ((h > .004) & (abs(q[:, 0] - x0) < .012) & (q[:, 1] > .05) & (q[:, 2] > -.16)) * 1.)
@style('m', paint=[.92, .85], fur=[0, 7], hat=1)
def crop_m(s, sc): s.patch(270, TOP(.05), chaos(fwd, .45, 1), .034, .013, .75, 'tuft tuft tuft2', .017, 4, lift=(.75, .5), droop=.4).patch(34, FRONT, chaos(lambda q, n: np.c_[q[:, 0] * 4 + .25, .1 + 0 * q[:, 0], np.ones(len(q))], .3, 3), .028, .012, .8, 'tuft2 tuft', .018, 4, lift=(.9, .6), droop=.5)
@style('m', paint=[.85, .8], fur=[0, 8], hat=1)
def side_m(s, sc): p = lambda q, n: np.c_[np.where(q[:, 0] > .032, 1., -1.), np.where(q[:, 0] > .032, -1.2, .05), np.where(q[:, 2] > -.04, .10, -.45)]; s.patch(210, TOP(.044), chaos(p, .14, 2), .068, .013, .82, 'a b tuft', .018, 6, lift=(.55, .45), droop=.6, uv=(0, .9)).patch(80, SIDES(.07), down, .022, .006, .7, 'tuft tuft2', .019, 3).patch(26, FRONT, lambda q, n: np.c_[-np.ones(len(q)), .5 + 0 * q[:, 0], -.15 + 0 * q[:, 0]], .062, .017, .85, 'a tuft', .019, 6, lift=(.9, .5), droop=.6)
@style('m', paint=[.85, .7], fur=[0, 5], hat=0)
def quiff_m(s, sc): s.patch(150, TOP(.056), chaos(lambda q, n: np.c_[q[:, 0] * 2 - .15, .15 + 0 * q[:, 0], -np.ones(len(q))], .18, 4), .066, .020, .85, 'a b tuft', .021, 6, lift=(.9, .55), droop=.45).patch(40, FRONT, lambda q, n: np.c_[q[:, 0] * 3 - .2, .9 + 0 * q[:, 0], -.35 + 0 * q[:, 0]], .062, .030, .9, 'a tuft b', .020, 6, lift=(1.4, .55), droop=.3)
@style('m', paint=[.9, .85], fur=[0, 9], hat=1)
def slick_m(s, sc): s.patch(190, IN, back, .085, .008, .92, 'a a b', .021, 7, lift=(.2, .3), droop=.6, flat=.72)
@style('m', paint=[.95, .8], fur=[8, 5], hat=0)
def curls_m(s, sc): s.patch(240, TOP(.046), chaos(crown, .9, 5), .052, .024, .55, 'curl', .018, 6, lift=(1.1, .6), droop=.5, uv=(.62, 1), flat=.40)
@style('m', paint=[.92, .85], fur=[0, 0], hat=1)
def messy_m(s, sc): s.patch(210, IN, chaos(crown, .5, 6), lambda q: .058 + .02 * (q[:, 1] > .05), .017, .62, 'a b wave tuft', .022, 6, lift=(.6, .5), droop=.8, uv=(0, .8)).patch(26, FRONT, chaos(lambda q, n: np.c_[np.sign(q[:, 0] - .02) * .8, .2 + 0 * q[:, 0], .7 + 0 * q[:, 0]], .3, 8), .062, .016, .6, 'b tuft wave', .018, 6, lift=(1, .5)); fly(s, 14)
@style('m', paint=[.92, .85], fur=[0, 0], hat=1, long=1)
def surf_m(s, sc): s.patch(46, LINEAT(0.008), part(0.008, .3), .10, .010, .5, 'a b', .017, 6, lift=(.35, .2)); s.patch(230, IN, part(.008, .55), lambda q: .15 + 1.0 * np.clip(q[:, 1], 0, .1), .014, .40, 'wave a b wave', .024, 9, wave=(.006, 1.6), lift=(.4, .3)); fly(s, 18, .07)
@style('m', paint=[.85, .85], fur=[0, 0], hat=1, long=1)
def mullet_m(s, sc): s.patch(110, TOP(.045), chaos(back, .3, 7), .060, .014, .7, 'a b tuft', .022, 6, lift=(.6, .5), droop=.7).patch(60, lambda q, h: ((h > 0) & (q[:, 1] < .06) & (q[:, 2] > -.13)) * 1., down, .028, .008, .7, 'tuft tuft2', .020, 4).patch(100, lambda q, h: ((h > 0) & (q[:, 2] < -.12)) * 1., down, lambda q: .13 + .8 * np.clip(q[:, 1] + .03, 0, .1), .013, .4, 'wave a b', .023, 8, wave=(.004, 1.4))
@style('m', paint=[1, 1], fur=[0, 0], hat=0, long=1)
def locs_m(s, sc): R = sc.roots(96, IN, s.rng); q = R - [0, sc.e[1], sc.e[2]]; P, lay = grow(sc, R, part(0, .5), .20 + .9 * np.clip(q[:, 1], 0, .1), .018, .35, 9, s.rng, (.004, 1.2), 1., (.5, .3)); s.rope(P, .0105, 'loc', .9)
@style('m', paint=[1, .9], fur=[0, 4], hat=0)
def locs_short_m(s, sc): R = sc.roots(84, TOP(.040), s.rng); P, lay = grow(sc, R, chaos(crown, .5, 3), .075, .022, .5, 6, s.rng, (.003, 1), .8, (1., .5)); s.rope(P, .0100, 'loc', .9)
@style('m', paint=[1, 1], fur=[14, 12], hat=0)
def afro_m(s, sc): puff(s, sc, 130, .022)
@style('m', paint=[.9, .85], fur=[0, 8], hat=0, long=1)
def bun_m(s, sc): gather(s, sc, [0, .075, -.170], 150); bun(s, sc, [0, .083, -.186], .023, 34); fly(s, 14)
@style('m', paint=[0, .8], fur=[0, 8], hat=1, bald=1)
def ring_m(s, sc): s.patch(86, lambda q, h: ((h > 0) & (q[:, 1] < .040 + np.clip(-q[:, 2] - .10, 0, 1) * .25)) * 1., down, .024, .007, .7, 'tuft tuft2', .020, 4)
@style('m', paint=[.55, .7], fur=[0, 7], hat=1)
def thin_m(s, sc): s.patch(64, TOP(.05), chaos(back, .15, 4), .050, .006, .85, 'b c wisp', .023, 5, droop=.5).patch(60, SIDES(.065), down, .022, .007, .7, 'tuft tuft2', .019, 3)
def puff(s, sc, n, r, w=.034):
    R = sc.roots(n, IN, s.rng); N_ = sc.nrm(R); P = []; lay = s.rng.random(n)
    for p, m, l in zip(R, N_, lay): t = unit(np.cross(m, s.rng.normal(size=3))); c = p + m * r * (.55 + .5 * l); P.append(np.stack([c - t * w * .5, c + m * .003, c + t * w * .5]))
    return s.cards(np.array(P), 'frizz', w, lay * .6 + .4, (1, 1, 1), .8)
@style('f', paint=[.95, .85], fur=[0, 0], hat=1, long=1)
def long_f(s, sc): s.patch(46, LINEAT(0.0), part(0.0, .3), .10, .010, .5, 'a b', .017, 6, lift=(.35, .2)); s.patch(300, IN, part(0, .35), lambda q: .33 + 1.0 * np.clip(q[:, 1] + .02, 0, .12), .013, .34, 'a a b c', .026, 12, lift=(.3, .2), droop=1.3).patch(24, FRONT, part(0, .1), .30, .013, .45, 'b c', .020, 11, lift=(.5, .2)); fly(s, 14, .09)
@style('f', paint=[.95, .85], fur=[0, 0], hat=1, long=1)
def wavy_f(s, sc): s.patch(46, LINEAT(0.026), part(0.026, .3), .10, .010, .5, 'a b', .017, 6, lift=(.35, .2)); s.patch(290, IN, part(.026, .35), lambda q: .30 + 1.0 * np.clip(q[:, 1] + .02, 0, .12), .021, .36, 'wave wave b', .029, 12, wave=(.010, 2.2), lift=(.7, .22), droop=1.2).patch(26, FRONT, part(.026, .05), .28, .024, .5, 'wave c', .024, 11, wave=(.010, 2), lift=(1.1, .2)); fly(s, 20, .10)
@style('f', paint=[1, .95], fur=[0, 0], hat=0, long=1)
def curly_f(s, sc): s.patch(300, IN, chaos(part(.012, .3), .5, 3), lambda q: .20 + 1.0 * np.clip(q[:, 1] + .02, 0, .12), .034, .42, 'curl curl curl wave', .030, 9, wave=(.008, 2), lift=(.9, .4), droop=1., uv=(0, .8), flat=.45)
@style('f', paint=[.85, .8], fur=[0, 0], hat=1)
def bob_f(s, sc): s.patch(46, LINEAT(0.022), part(0.022, .3), .10, .010, .5, 'a b', .017, 6, lift=(.35, .2)); s.patch(250, IN, part(.022, .18), lambda q: .115 + 1.05 * np.clip(q[:, 1] + .02, 0, .12), .018, .42, 'a a b', .026, 9, lift=(.6, .25), droop=1.2).patch(24, FRONT, part(.022, -.1), .16, .021, .5, 'a b', .021, 8, lift=(1, .25)); fly(s, 10)
@style('f', paint=[.95, .85], fur=[0, 0], hat=1, long=1)
def lob_f(s, sc): s.patch(46, LINEAT(-0.012), part(-0.012, .3), .10, .010, .5, 'a b', .017, 6, lift=(.35, .2)); s.patch(260, IN, part(-.012, .3), lambda q: .19 + 1.0 * np.clip(q[:, 1] + .02, 0, .12), .020, .38, 'wave a wave b', .028, 10, wave=(.008, 1.8), lift=(.6, .25)); fly(s, 18, .08)
@style('f', paint=[.9, .85], fur=[0, 6], hat=0, long=1)
def pony_f(s, sc): gather(s, sc, [0, .070, -.176], 250); tail(s, sc, [0, .072, -.182], 60, .30, .026, [0, .35, -1]); fly(s, 14)
@style('f', paint=[.9, .85], fur=[0, 6], hat=1, long=1)
def lowpony_f(s, sc): gather(s, sc, [0, -.040, -.158], 250); tail(s, sc, [0, -.042, -.162], 54, .27, .025, [0, -.4, -1], 'a b a'); fly(s, 12)
@style('f', paint=[.9, .85], fur=[0, 6], hat=0)
def topknot_f(s, sc): gather(s, sc, [0, .112, -.135], 250); bun(s, sc, [0, .128, -.146], .031, 48); fly(s, 20)
@style('f', paint=[.9, .85], fur=[0, 6], hat=1)
def chignon_f(s, sc): gather(s, sc, [0, -.030, -.155], 250); bun(s, sc, [0, -.034, -.172], .032, 50); fly(s, 14)
@style('f', paint=[.9, .85], fur=[0, 6], hat=1, long=1)
def braid_f(s, sc):
    gather(s, sc, [0, -.045, -.150], 250); e = np.array([0, sc.e[1], sc.e[2]]); p = [e + [0, -.04, -.150]]; d = np.array([0, -.5, -1.])
    for k in range(12): d = unit(d * .4 + [0, -.75, 0]); p.append(p[-1] + d * .026)
    s.rope(sc.push(np.array(p), .02)[None], .034, 'braid', .95); fly(s, 14)
@style('f', paint=[1, 1], fur=[0, 0], hat=0, long=1)
def boxbraids_f(s, sc): R = sc.roots(120, IN, s.rng); q = R - [0, sc.e[1], sc.e[2]]; P, lay = grow(sc, R, part(.0, .6), .34 + 1.0 * np.clip(q[:, 1] + .02, 0, .12), .014, .34, 12, s.rng, (.002, 1), 1.2, (.4, .2)); s.rope(P, .0085, 'braid', .9)
@style('f', paint=[1, 1], fur=[14, 12], hat=0)
def afro_f(s, sc): puff(s, sc, 190, .045, .046); puff(s, sc, 110, .022)
@style('f', paint=[1, 1], fur=[10, 8], hat=1)
def tight_f(s, sc): puff(s, sc, 130, .014, .028)
@style('f', paint=[.95, .85], fur=[0, 0], hat=1)
def pixie_f(s, sc): s.patch(190, IN, chaos(crown, .35, 2), lambda q: .040 + .035 * (q[:, 1] > .045), .013, .7, 'tuft a tuft2', .022, 5, lift=(.6, .5), droop=.8).patch(28, FRONT, lambda q, n: np.c_[-np.ones(len(q)), .3 + 0 * q[:, 0], .55 + 0 * q[:, 0]], .068, .014, .6, 'a tuft', .021, 6, lift=(.9, .4))
@style('f', paint=[.85, .8], fur=[0, 0], hat=1, long=1)
def fringe_f(s, sc): sc.fringe = .014; s.patch(46, LINEAT(0.0), part(0.0, .3), .10, .010, .5, 'a b', .017, 6, lift=(.35, .2)); s.patch(260, lambda q, h: ((h > .002) & ~((q[:, 2] > -.045) & (abs(q[:, 0]) < .045) & (h < .035))) * 1., part(0, .35), lambda q: .29 + 1.0 * np.clip(q[:, 1] + .02, 0, .12), .013, .34, 'a a b', .026, 11, lift=(.3, .2), droop=1.3).patch(56, lambda q, h: ((h > .012) & (h < .042) & (q[:, 2] > -.06) & (abs(q[:, 0]) < .048)) * 1., lambda q, n: np.c_[q[:, 0] * 3, .0 * q[:, 0], np.ones(len(q))], lambda q: .044 + .55 * np.clip(q[:, 1] - .062, 0, .1), .009, .30, 'a tuft b', .018, 7, lift=(.5, .3), droop=1.4); sc.fringe = .050
@style('f', paint=[.95, .85], fur=[0, 0], hat=1)
def set_f(s, sc): s.patch(300, IN, chaos(back, .55, 4), lambda q: .075 + .03 * (q[:, 1] > .045), .024, .55, 'wave b wave a', .021, 7, wave=(.006, 1.2), lift=(1.0, .4), droop=.9, taper=(.8, 1, .45))
if __name__ == '__main__':
    a = sys.argv[1:]; SC.update({s: Scalp(s) for s in 'fm'})
    if not a or 'atlas' in a: atlas()
    for k, (sx, fn, meta) in S_.items():
        if not a or k in a: s = Style(k, sx); s.meta = meta; fn(s, SC[sx]); s.out()
