"""The smaller levels of the leaf pictures and of the far trees, made by hand.  venv python leafmips.py [leaf] [far]   (after leafpics.py pack / pack.py far; looks at build/leaf{0,1,2}.png + leafn*.webp, build/far*.png)
The chip makes smaller levels by averaging: leaves, the dark between them and the sky holes melt into one flat tone, and a spray 20 m away was a smooth piece of clay with a scalloped rim. Here every level keeps
  * the covered share of each card (half covered = where a leaf ends), with holes and a fine rim one or two dots wide,
  * the contrast between light and dark leaves (spread of the logarithm of the brightness),
  * the spread of the leaves' directions,
each measured on the full picture and given back to the small one. Levels 2 and on, three layers side by side: leafm.webp, leafmn.webp; far trees levels 1 and on: far.webp (level 1 of the bake) + farm.webp. src/biscayne/props/levels.ts puts them on the chip after the first frame."""
import sys, os, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); B = ROOT + '/assets-src/biscayne/props/build'; OUT = os.environ.get('OUT', ROOT + '/public/biscayne/props')
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srg = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
def small(q, n, f, narrow=.26, wide=1.7, cov=1.0, soft=.26, spread=None, most=3.2, tilt=2.4):
    """q = h x w x 4 colours 0..1 (sRGB) + alpha, n = h x w x 3 directions; f = how many dots become one. Returns colour + alpha, directions"""
    a = q[..., 3]; c = lin(q[..., :3]) * a[..., None]; m = n * a[..., None]; full = a > .6; true = n[full][:, :2].std() if full.any() else .1; h = max(1, f // 4)
    if h > 1: a, c, m = box(a[..., None], h)[..., 0], box(c, h), box(m, h); f = 4   # (a quarter of the target's dot is fine enough)
    o = f // 2
    at = lambda x, s: nd.gaussian_filter(x, (s * f, s * f) + (0,) * (x.ndim - 2), mode='constant')[o::f, o::f]
    A, W = at(a, narrow), at(a, wide); C, CW = at(c, narrow) / np.maximum(A, 1e-3)[..., None], at(c, wide) / np.maximum(W, 1e-3)[..., None]; M, MW = at(m, narrow) / np.maximum(A, 1e-3)[..., None], at(m, wide) / np.maximum(W, 1e-3)[..., None]
    if a.max() < .5 or W.max() < .02: return np.zeros(A.shape + (4,)), np.full(A.shape + (3,), .5)
    t = np.clip(np.quantile(A, 1 - min(.97, a.mean() * cov)), .12, .85); al = np.clip((A - t) / (soft * 2) + .5, 0, 1); on = al > .5
    if on.sum() < 4: return np.dstack([srg(CW), al]), MW
    L = np.log((C.mean(2) + .004) / (CW.mean(2) + .004)); g = np.clip((spread or 0) / max(L[on].std(), 1e-3), 1, most); C2 = C * np.exp((g - 1) * np.clip(L, -1.1, .9))[..., None]; want = c.sum((0, 1)) / a.sum(); C2 *= (want / np.maximum(C2[on].mean(0), 1e-4))
    D = M - MW; k = np.clip(true / max(M[on][:, :2].std(), 1e-3), 1, tilt); M2 = MW + D * k; M2[..., 2] = M[..., 2]
    far = np.clip(1 - A / .08, 0, 1)[..., None]; C2 = C2 + (CW - C2) * far; M2 = M2 + (MW - M2) * far; none = W < .01; C2[none] = want; M2[none] = (.5, .5, .5); return np.dstack([srg(np.clip(C2, 0, 1)), al]), np.clip(M2, 0, 1)
def spread_of(q): a = q[..., 3] > .6; return float(np.log(lin(q[..., :3]).mean(2)[a] + .004).std()) if a.any() else 0
def box(q, f): h, w = q.shape[0] // f, q.shape[1] // f; return q.reshape(h, f, w, f, -1).mean((1, 3))
def save(col, nor, name, q=84, aq=88, nq=80):
    im = Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/{name}.webp', quality=q, alpha_quality=aq, method=6, exact=True); Image.fromarray((np.clip(nor, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}n.webp', quality=nq, method=6); print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, os.path.getsize(f'{OUT}/{name}n.webp') // 1024, 'KB'); bg = Image.new('RGB', im.size, (125, 150, 200)); bg.paste(im, (0, 0), im.split()[3].point(lambda v: 255 if v > 127 else 0)); bg.save(f'{B}/look_{name}.png')
def leaf():
    cards = json.load(open(B + '/cards.json')); S = 512; col = np.zeros((2 * S, 3 * S, 4)); nor = np.full((2 * S, 3 * S, 3), .5)
    for L in (0, 1, 2):
        q = np.asarray(Image.open(f'{B}/leaf{L}.png').convert('RGBA')).astype(float) / 255; n = np.asarray(Image.open(f'{OUT}/leafn{L}.webp').convert('RGB').resize((2048, 2048), Image.BILINEAR)).astype(float) / 255; y = 0
        for lv in range(2, 10):
            f = 1 << lv; s = 2048 // f; c1, n1 = box(q, f), box(n, f)
            for c in cards:
                x0, y0, x1, y1 = [v // 4 * 4 for v in c['box']]
                if c['layer'] != L or f > 64: continue
                X0, Y0, X1, Y1 = [int(np.ceil(v / f)) for v in (x0, y0)] + [v // f for v in (x1, y1)]
                if X1 - X0 < 2 or Y1 - Y0 < 2 or c['name'].startswith('mat_'): continue
                d, e = q[Y0 * f:Y1 * f, X0 * f:X1 * f], n[Y0 * f:Y1 * f, X0 * f:X1 * f]; c1[Y0:Y1, X0:X1], n1[Y0:Y1, X0:X1] = small(d, e, f, cov=1.12 if c['name'][-2:] in ('_n', '_f', '_g') else 1, spread=max(.42, spread_of(d) * 1.25))
                if c['name'].startswith('mat_'): c1[Y0:Y1, X0:X1, 3] = box(d, f)[..., 3]   # the closed skin of hedges has no holes at any level (its alpha is a height)
            col[y:y + s, L * S:L * S + s] = c1; nor[y:y + s, L * S:L * S + s] = n1; y += s
    save(col, nor, 'leafm')
def far():
    """trees from afar: far.webp is the first level made by hand (128 dots a side: at 45 m a dot of it is a dot of the screen), farm.webp the smaller ones"""
    q = np.asarray(Image.open(B + '/far.png').convert('RGBA')).astype(float) / 255; n = np.asarray(Image.open(B + '/far_n.png').convert('RGB')).astype(float) / 255; H, W = q.shape[:2]; C = 256; out = []
    for lv in range(1, 10):
        f = 1 << lv; c1, n1 = box(q, f), box(n, f)
        if f <= 32:
            for i in range(H // C):
                for j in range(W // C):
                    a = slice(i * C, (i + 1) * C), slice(j * C, (j + 1) * C); k = C // f; d = q[a]
                    if d[..., 3].max() > .5: c1[i * k:(i + 1) * k, j * k:(j + 1) * k], n1[i * k:(i + 1) * k, j * k:(j + 1) * k] = small(d, n[a], f, narrow=.24, wide=1.5, spread=.52, most=4.5, tilt=4)
        out.append((c1, n1))
    save(*out[0], 'far', q=80, aq=80, nq=68); w, h = W // 4, H // 2; col, nor, y = np.zeros((h, w, 4)), np.full((h, w, 3), .5), 0
    for c1, n1 in out[1:]:
        if y + c1.shape[0] <= h: col[y:y + c1.shape[0], :c1.shape[1]] = c1; nor[y:y + c1.shape[0], :c1.shape[1]] = n1; y += c1.shape[0]
    save(col, nor, 'farm', q=80, aq=80, nq=68)
if __name__ == '__main__':
    for w in sys.argv[1:] or ['leaf']: globals()[w]()
