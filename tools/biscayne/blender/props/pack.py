"""Everything modelled -> what ships.  venv python pack.py [geo] [bark]
  public/biscayne/props/plants.binz, things.binz : all models, all levels, whole numbers (positions in 1/32767 of the model's reach)
  bark.webp + barkn.webp : trunks side by side"""
import sys, os, json, glob, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path.insert(0, ROOT + '/tools/biscayne'); import bx
from PIL import Image
from scipy import ndimage as nd
SRC = ROOT + '/assets-src/biscayne/props'; B = SRC + '/build'; OUT = ROOT + '/public/biscayne/props'; what = sys.argv[1:] or ['geo', 'bark']
def order(f, n):
    """triangles in the order of first use, points renumbered to match: smaller files and a happier vertex cache"""
    u, first = np.unique(f.ravel(), return_index=True); o = u[np.argsort(first)]; m = np.full(n, -1); m[o] = np.arange(len(o)); return m[f], o
def diff(a, planes=False):
    """component by component, each number as the step from the one before (and high and low bytes apart): the same data in 60 % of the room. lib.ts adds it up again"""
    a = a.astype(a.dtype); d = np.ascontiguousarray(np.diff(a, axis=0, prepend=a[:1] * 0).T); return d.view(np.uint8).reshape(d.shape[1] * d.shape[0], -1).reshape(d.shape[0], d.shape[1], 2).transpose(0, 2, 1).copy().ravel() if planes else d.copy().ravel()
def geo():
    G = {'plant': ({}, []), 'thing': ({}, [])}
    for path in sorted(glob.glob(B + '/*.npz')):
        z = np.load(path); meta = json.loads(bytes(z['meta'])); name = os.path.basename(path)[:-4]; models, bufs = G[meta.get('kind', 'thing')]; L = []; lo, hi = np.full(3, 1e9), np.full(3, -1e9)
        for i in range(meta['lods']):
            f = z[f'f{i}']
            if not len(f): L.append(None); continue
            f, o = order(f, len(z[f'p{i}'])); p = z[f'p{i}'][o]; lo, hi = np.minimum(lo, p.min(0)), np.maximum(hi, p.max(0)); c0 = (p.min(0) + p.max(0)) / 2; ps = max(np.abs(p - c0).max(), 1e-3); t = z[f't{i}'][o]; t0 = (t.min(0) + t.max(0)) / 2; ts = max(np.abs(t - t0).max(), 1e-4); n = z[f'n{i}'][o]; n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
            q = max(1, round(.0008 / (ps / 32767))) if 'H' in meta else 1; nq = 4 if meta.get('kind') == 'plant' else 1  # trees: to the nearest .8 mm is plenty
            bufs.append(dict(p=(np.round((p - c0) / ps * 32767 / q) * q).clip(-32767, 32767).astype(np.int16), n=(np.round(np.c_[n, z[f'a{i}'][o]] * 127 / nq) * nq).clip(-127, 127).astype(np.int8), t=np.round((t - t0) / ts * 32767).astype(np.int16), c=np.round(np.clip(z[f'c{i}'][o], 0, 1) * 255).astype(np.uint8), w=np.round(np.clip(z[f'w{i}'][o], 0, 1) * 255).astype(np.uint8), f=f.astype(np.uint16 if len(p) < 65536 else np.uint32))); assert len(p) < 65536, name; L.append(dict(nv=len(p), ni=f.size, c=[round(float(v), 5) for v in c0], s=float(ps), t=[float(v) for v in t0], ts=float(ts)))
        meta.pop('lods'); models[name] = dict(lods=L, lo=[round(float(v), 3) for v in lo], hi=[round(float(v), 3) for v in hi], **meta)
    for k, (m, b) in G.items():
        if b: cat = lambda q: np.concatenate([x[q] for x in b]); fn = f'{OUT}/{k}s.binz'; bx.write(fn, dict(p=diff(cat('p'), True), n=cat('n').T.copy().ravel(), t=diff(cat('t')), c=cat('c'), w=diff(cat('w')), f=diff(cat('f').reshape(-1, 1))), dict(models=m)); print(k, len(m), 'models', os.path.getsize(fn) // 1024, 'KB')
def bark():
    T = SRC + '/tex/'; W, H = 512, 1024; ims, ns = [], []; rd = lambda n: Image.open(T + n + '.jpg').convert('RGB')
    def lay(n, f=lambda c: c, crop=None, bump=1., rotate=False):
        c, q = rd(n + '_c'), rd(n + '_n')
        if crop: c, q = c.crop(crop), q.crop(crop)
        c = np.asarray(c.resize((W, H), Image.LANCZOS)).astype(float) / 255; q = np.asarray(q.resize((W, H), Image.LANCZOS)).astype(float) / 255; r = np.asarray(Image.open(T + n + '_r.jpg').convert('L').resize((W, H))).astype(float) / 255; q[..., :2] = np.clip((q[..., :2] - .5) * bump + .5, 0, 1); q[..., 2] = r; ims.append(np.clip(f(c), 0, 1)); ns.append(q)
    grey = lambda c, k: c * (1 - k) + c.mean(2, keepdims=True) * k; soft = lambda c, s, k: c * (1 - k) + nd.gaussian_filter(c, (s, s, 0), mode='wrap') * k
    lay('palm_tree_bark', lambda c: grey(c, .15) * np.array([.93, .9, .86]))                                        # 2 coconut: grey, ringed
    lay('palm_tree_bark', lambda c: soft(grey(c, .55), 14, .72) * 1.08 + .02, bump=.35)                             # 3 royal: smooth pale concrete grey
    lay('palm_bark', lambda c: grey(c, .2) * np.array([1.75, 1.62, 1.45]), bump=1.2)                                # 4 boots and fibre
    lay('jolcham_oak_bark_01', lambda c: grey(c, .45) * np.array([1.5, 1.42, 1.38]))                                 # 5 oak
    lay('japanese_zelkova_bark', lambda c: grey(c, .4) * np.array([.92, .68, .56]), bump=.8)                                  # 6 gumbo limbo: the peeling red 'tourist tree'
    lay('japanese_zelkova_bark', lambda c: soft(grey(c, .75), 5, .45) * np.array([1.0, .98, .93]), bump=.6)          # 7 fig: smooth grey
    Image.fromarray((np.hstack(ims) * 255).astype(np.uint8)).save(OUT + '/bark.webp', quality=78, method=6); Image.fromarray((np.hstack(ns) * 255).astype(np.uint8)).resize((W * len(ns) // 2, H // 2), Image.LANCZOS).save(OUT + '/barkn.webp', quality=82, method=6); [Image.fromarray((q * 255).astype(np.uint8)).save(f'{B}/bark_{i}.png') for i, q in enumerate(ims)]; print('bark', os.path.getsize(OUT + '/bark.webp') // 1024, os.path.getsize(OUT + '/barkn.webp') // 1024, 'KB')
def far():
    # the far pictures: made by bake.py
    j = json.load(open(B + '/far.json')); a = Image.open(B + '/far.png').convert('RGBA'); n = np.asarray(Image.open(B + '/far_n.png').convert('RGB')); q = np.asarray(a); i = nd.distance_transform_edt(q[..., 3] < 90, return_distances=False, return_indices=True); c = q.copy(); c[..., :3] = q[..., :3][i[0], i[1]]; Image.fromarray(c).save(OUT + '/far.webp', quality=82, alpha_quality=80, method=6); m = n[i[0], i[1]]; Image.fromarray(m).resize((n.shape[1] // 2, n.shape[0] // 2), Image.BOX).save(OUT + '/farn.webp', quality=80, method=6); json.dump(j, open(OUT + '/far.json', 'w')); bg = Image.new('RGB', a.size, (130, 150, 190)); bg.paste(a, (0, 0), a); bg.save(B + '/look_far.jpg'); print('far', os.path.getsize(OUT + '/far.webp') // 1024, os.path.getsize(OUT + '/farn.webp') // 1024, 'KB')
for w in what: globals()[w]()
