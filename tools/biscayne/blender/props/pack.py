"""Everything modelled -> what ships.  venv python pack.py [geo] [bark]
  public/biscayne/props/plants.binz, things.binz : all models, all levels, whole numbers (positions in 1/32767 of the model's reach)
  bark.webp + barkn.webp : trunks side by side"""
import sys, os, json, glob, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path.insert(0, ROOT + '/tools/biscayne'); import bx
from PIL import Image
from scipy import ndimage as nd
SRC = ROOT + '/assets-src/biscayne/props'; B = SRC + '/build'; OUT = ROOT + '/public/biscayne/props'; what = sys.argv[1:] or ['geo', 'bark']; OUT = os.environ.get('OUT', OUT)
def order(f, n):
    """triangles in the order of first use, points renumbered to match: smaller files and a happier vertex cache"""
    u, first = np.unique(f.ravel(), return_index=True); o = u[np.argsort(first)]; m = np.full(n, -1); m[o] = np.arange(len(o)); return m[f], o
def diff(a, planes=False):
    """component by component, each number as the step from the one before (and high and low bytes apart): the same data in 60 % of the room. lib.ts adds it up again"""
    a = a.astype(a.dtype); d = np.ascontiguousarray(np.diff(a, axis=0, prepend=a[:1] * 0).T); return d.view(np.uint8).reshape(d.shape[1] * d.shape[0], -1).reshape(d.shape[0], d.shape[1], 2).transpose(0, 2, 1).copy().ravel() if planes else d.copy().ravel()
def geo():
    G = {'plant': ({}, []), 'thing': ({}, []), 'fine': ({}, [])}   # fine = the nearest level of trees and palms: plants0.binz, fetched after the first frame (until then level 1 stands in)
    for path in sorted(glob.glob(B + '/*.npz')):
        z = np.load(path); meta = json.loads(bytes(z['meta'])); name = os.path.basename(path)[:-4]; models, bufs = G[meta.get('kind', 'thing')]; L = []; lo, hi = np.full(3, 1e9), np.full(3, -1e9)
        for i in range(meta['lods']):
            f = z[f'f{i}']
            if not len(f): L.append(None); continue
            f, o = order(f, len(z[f'p{i}'])); p = z[f'p{i}'][o]; lo, hi = np.minimum(lo, p.min(0)), np.maximum(hi, p.max(0)); c0 = (p.min(0) + p.max(0)) / 2; ps = max(np.abs(p - c0).max(), 1e-3); t = z[f't{i}'][o]; t0 = (t.min(0) + t.max(0)) / 2; ts = max(np.abs(t - t0).max(), 1e-4); n = z[f'n{i}'][o]; n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
            q = max(1, round(.0008 / (ps / 32767))) if 'H' in meta else 1; nq = 4 if meta.get('kind') == 'plant' else 1  # trees: to the nearest .8 mm is plenty
            late = 'H' in meta and i == 0; (G['fine'][1] if late else bufs).append(dict(p=(np.round((p - c0) / ps * 32767 / q) * q).clip(-32767, 32767).astype(np.int16), n=(np.round(np.c_[n, z[f'a{i}'][o]] * 127 / nq) * nq).clip(-127, 127).astype(np.int8), t=np.round((t - t0) / ts * 32767).astype(np.int16), c=np.round(np.clip(z[f'c{i}'][o], 0, 1) * 255).astype(np.uint8), w=np.round(np.clip(z[f'w{i}'][o], 0, 1) * 255).astype(np.uint8), f=f.astype(np.uint16 if len(p) < 65536 else np.uint32))); assert len(p) < 65536, name; l = dict(nv=len(p), ni=f.size, c=[round(float(v), 5) for v in c0], s=float(ps), t=[float(v) for v in t0], ts=float(ts)); L.append(None if late else l)
            if late: G['fine'][0][name] = dict(lods=[l], lo=[], hi=[])
        meta.pop('lods'); models[name] = dict(lods=L, lo=[round(float(v), 3) for v in lo], hi=[round(float(v), 3) for v in hi], **meta)
    for k, (m, b) in G.items():
        if b: cat = lambda q: np.concatenate([x[q] for x in b]); fn = f'{OUT}/' + ('plants0' if k == 'fine' else k + 's') + '.binz'; bx.write(fn, dict(p=diff(cat('p'), True), n=cat('n').T.copy().ravel(), t=diff(cat('t')), c=cat('c'), w=diff(cat('w')), f=diff(cat('f').reshape(-1, 1))), dict(models=m)); print(k, len(m), 'models', os.path.getsize(fn) // 1024, 'KB')
def diamonds(W, H, across=10, up=10):
    """the trunk of a tended date palm: leaf feet cut back flush, a net of flat lozenges with fibre in the seams. one turn of the trunk wide, 1.3 m high"""
    r = np.random.default_rng(6); noise = lambda sy, sx: (lambda n: n / n.std())(nd.gaussian_filter(r.normal(size=(H, W)), (sy, sx), mode='wrap'))
    X, Y = np.meshgrid((np.arange(W) + .5) / W * across, (H - np.arange(H) - .5) / H * up); X = X + noise(26, 26) * .035; Y = Y + noise(26, 26) * .05; best = np.full((H, W), 9.); id_ = np.zeros((H, W), int); lx, ly = np.zeros((H, W)), np.zeros((H, W))
    for o in (0., .5):
        i, j = np.floor(X - o + .5), np.floor(Y - o + .5); dx, dy = X - o - i, Y - o - j; d = np.abs(dx) * 2 + np.abs(dy) * 2; k = d < best; best = np.where(k, d, best); lx, ly = np.where(k, dx, lx), np.where(k, dy, ly); id_ = np.where(k, (i % across) * 97 + (j % up) * 13 + (o > 0) * 5000, id_)
    rn = r.random(7000); g, g2 = rn[id_.astype(int)], rn[(id_.astype(int) * 7 + 3) % 7000]; seam = np.clip((best - .74 - .05 * noise(3, 3)) / .20, 0, 1); face = np.clip((ly + .13 + .03 * noise(4, 5)) / .07, 0, 1) * (1 - seam)   # the cut end is the upper part of each foot
    fib = noise(9, .8) * .5 + noise(3, 1.2) * .5; f2 = noise(1.2, 1.2); base = np.array([.40, .335, .275]); cut = np.array([.60, .53, .45]); dark = np.array([.135, .10, .078]); c = base * (1 + .13 * fib)[..., None]; c = c + (cut * (1 + .08 * f2 + .05 * fib)[..., None] * (.72 + .5 * g)[..., None] - c) * (face * (.45 + .5 * g2))[..., None]; c = c + (dark * (1 + .35 * fib)[..., None] - c) * (seam ** .8)[..., None]; c = c * (1 + .10 * noise(60, 40))[..., None]
    h = (1 - np.clip(best, 0, 1) ** 3) * .8 + ly * .9 * (1 - seam) + .05 * fib + .02 * f2; gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 5.2, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 5.2; n = np.dstack([-gx, -gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return np.clip(c, 0, 1), np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(.8 + .1 * seam - .12 * face, 0, 1)])
def royal(W, H):
    """the trunk of a royal palm (2.4 m of it, eight rings): grey, not white; upright threads, a dark sunken ring where each leaf sat, white crusts and dots of lichen, streaks of algae"""
    r = np.random.default_rng(16); no = lambda sy, sx: (lambda n: n / n.std())(nd.gaussian_filter(r.normal(size=(H, W)), (sy, sx), mode='wrap')); Y = (np.arange(H) + .5)[:, None] / H * 8 + .22 * np.sin(np.arange(H)[:, None] / H * 6.283 * 2 + 1) + no(60, 90) * .05 + no(9, 26) * .016; f = Y - np.floor(Y + .5); ring = np.exp(-(f / .028) ** 2); shade = np.exp(-np.clip(f, 0, 1) / .16) * (f > 0)
    thread = no(16, .7); fine = no(5, .8); slow = no(80, 50); band = r.normal(0, 1, 9)[np.floor(Y).astype(int) % 8]; c = np.array([.445, .415, .365]) * (1 + .11 * thread + .05 * fine + .09 * slow + .05 * band)[..., None]; c = c * (1 - (.17 + .13 * np.clip(slow, -1, 1.5)) * ring - .13 * shade)[..., None]
    alg = np.clip(no(140, 14) * .7 + no(40, 8) * .4 - .75, 0, 1)[..., None]; c = c + (np.array([.235, .24, .17]) - c) * alg * .6; dots = no(5, 3.2); big = no(16, 13); where = np.clip(no(70, 60) * .8 + .1, 0, 1.4); crust = np.clip((dots * .8 + big * .35 - 1.45) / .3, 0, 1) * np.clip(where, 0, 1); c = c + (np.array([.665, .675, .62]) * (1 + .06 * fine)[..., None] - c) * (crust * .85)[..., None]
    h = .16 * thread + .05 * fine - .9 * ring - .25 * shade + .30 * crust + .1 * slow; gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.9, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 2.2; n = np.dstack([-gx, -gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return np.clip(c, 0, 1), np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(.82 + .05 * thread, 0, 1)])
def bark():
    T = SRC + '/tex/'; W, H = 512, 1024; ims, ns = [], []; rd = lambda n: Image.open(T + n + '.jpg').convert('RGB')
    def lay(n, f=lambda c: c, crop=None, bump=1., rotate=False):
        c, q = rd(n + '_c'), rd(n + '_n')
        if crop: c, q = c.crop(crop), q.crop(crop)
        c = np.asarray(c.resize((W, H), Image.LANCZOS)).astype(float) / 255; q = np.asarray(q.resize((W, H), Image.LANCZOS)).astype(float) / 255; r = np.asarray(Image.open(T + n + '_r.jpg').convert('L').resize((W, H))).astype(float) / 255; q[..., :2] = np.clip((q[..., :2] - .5) * bump + .5, 0, 1); q[..., 2] = r; ims.append(np.clip(f(c), 0, 1)); ns.append(q)
    grey = lambda c, k: c * (1 - k) + c.mean(2, keepdims=True) * k; soft = lambda c, s, k: c * (1 - k) + nd.gaussian_filter(c, (s, s, 0), mode='wrap') * k
    lay('palm_tree_bark', lambda c: grey(c, .15) * np.array([.93, .9, .86]))                                        # 2 coconut: grey, ringed
    c, q = royal(W, H); ims.append(c); ns.append(q)                                                                # 3 royal palm: grey, fine upright threads, dark rings, lichen
    lay('palm_bark', lambda c: grey(c, .72) * np.array([1.62, 1.56, 1.47]), bump=1.3)                                # 4 boots and fibre
    lay('jolcham_oak_bark_01', lambda c: grey(c, .45) * np.array([1.5, 1.42, 1.38]))                                 # 5 oak
    def gumbo(c):
        """6 gumbo limbo, the 'tourist tree': smooth grey-green skin; thin coppery paper peels off it on nearly half, with pale ragged rims"""
        r = np.random.default_rng(12); no = lambda sy, sx: (lambda n: n / n.std())(nd.gaussian_filter(r.normal(size=(H, W)), (sy, sx), mode='wrap')); l = c.mean(2); d = np.clip(l / nd.gaussian_filter(l, 60, mode='wrap'), .55, 1.7)[..., None]
        skin = np.array([.50, .475, .40]) * (1 + .07 * no(50, 30) + .03 * no(3, 3))[..., None] + np.array([-.004, .004, -.007]) * no(34, 22)[..., None]; k = no(110, 24) * .72 + no(26, 7) * .5 + no(5, 3) * .2 - .18; peel = (np.clip(k / .55, 0, 1) ** .7)[..., None]; rim = np.exp(-((k - .04) / .07) ** 2)[..., None]
        cop = np.array([.56, .335, .225]) * (1 + .10 * no(9, 20) + .05 * no(2, 6))[..., None]; o = skin + (cop - skin) * peel * .8; o = o + (np.array([.66, .57, .46]) - o) * rim * .28; return o * d ** .8
    lay('japanese_zelkova_bark', gumbo, bump=.8)
    lay('japanese_zelkova_bark', lambda c: soft(grey(c, .75), 5, .45) * np.array([1.0, .98, .93]), bump=.6)          # 7 fig: smooth grey
    c, q = diamonds(W, H); ims.append(c); ns.append(q)                                                               # 8 (code 9) date palm: the pruned diamonds
    Image.fromarray((np.hstack(ims) * 255).astype(np.uint8)).save(OUT + '/bark.webp', quality=78, method=6); Image.fromarray((np.hstack(ns) * 255).astype(np.uint8)).resize((W * len(ns) // 2, H // 2), Image.LANCZOS).save(OUT + '/barkn.webp', quality=82, method=6); [Image.fromarray((q * 255).astype(np.uint8)).save(f'{B}/bark_{i}.png') for i, q in enumerate(ims)]; print('bark', os.path.getsize(OUT + '/bark.webp') // 1024, os.path.getsize(OUT + '/barkn.webp') // 1024, 'KB')
def far():
    # the far pictures: made by bake.py
    j = json.load(open(B + '/far.json')); a = Image.open(B + '/far.png').convert('RGBA'); n = np.asarray(Image.open(B + '/far_n.png').convert('RGB')); q = np.asarray(a); i = nd.distance_transform_edt(q[..., 3] < 90, return_distances=False, return_indices=True); c = q.copy(); c[..., :3] = q[..., :3][i[0], i[1]]; Image.fromarray(c).save(OUT + '/far.webp', quality=66, alpha_quality=62, method=6); m = n[i[0], i[1]]; Image.fromarray(m).resize((n.shape[1] // 2, n.shape[0] // 2), Image.BOX).save(OUT + '/farn.webp', quality=80, method=6); json.dump(j, open(OUT + '/far.json', 'w')); bg = Image.new('RGB', a.size, (130, 150, 190)); bg.paste(a, (0, 0), a); bg.save(B + '/look_far.jpg'); print('far', os.path.getsize(OUT + '/far.webp') // 1024, os.path.getsize(OUT + '/farn.webp') // 1024, 'KB')
for w in what: globals()[w]()
