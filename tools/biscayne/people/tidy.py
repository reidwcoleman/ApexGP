"""Paints out the thin chains photographed on some necks (a line on the skin that no jewel hangs on), in the colour picture, the relief and the gloss of the head. After build.py:   python tidy.py [out folder]   (FROM=folder reads other originals)"""
import os, sys, numpy as np
from PIL import Image; from scipy import ndimage as nd
T = os.environ.get('FROM') or os.path.abspath(os.path.dirname(__file__) + '/../../../public/biscayne/people/t'); OUT = sys.argv[1] if len(sys.argv) > 1 else T; disc = lambda r: np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) < r + .5
def smear(a, m, r):  # the surroundings run together over the marked dots
    w = (~m).astype(np.float32); f = lambda x: nd.gaussian_filter(x * w, r) / np.maximum(nd.gaussian_filter(w, r), 1e-4); k = nd.gaussian_filter(m.astype(np.float32), 1.2)[..., None].clip(0, 1); k = np.maximum(k, m[..., None]); b = np.stack([f(a[..., i]) for i in range(a.shape[2])], -1); return a * (1 - k) + b * k
def big(m, w, h):  # only pieces at least so wide or high
    l, _ = nd.label(m); o = np.zeros_like(m)
    for i, s in enumerate(nd.find_objects(l), 1):
        if s[1].stop - s[1].start > w or s[0].stop - s[0].start > h: o |= l == i
    return o
LINES = ('Business_Female_04', 'Female_Adult_02', 'Female_Adult_12', 'Female_Adult_15', 'Female_Adult_17', 'Female_Party_01')
for n in sorted(f[:-8] for f in os.listdir(T) if f.endswith('_hc.webp') and f[:-8] in LINES):
    a = np.asarray(Image.open(f'{T}/{n}_hc.webp').convert('RGB'), np.float32); S = a.shape[0]; g = a.mean(2); hat = nd.grey_closing(g, footprint=disc(6)) - g; y = np.arange(S)[:, None] / S; med = nd.median_filter(g, 21); calm = nd.gaussian_filter(np.where(hat > 7, 0, abs(g - med)), 14); keep = np.zeros((S, S), bool)
    if n in LINES: skin = (med > 95) & (calm < 2.6) & (nd.gaussian_filter((med < 70).astype(np.float32), 9) < .30) & (a[..., 0] - a[..., 2] < 120); keep = nd.binary_dilation(big(nd.binary_dilation((hat > 7) & skin & (y > .54) & (y < .74), iterations=2), 24, 30), iterations=2)
    z = np.array(Image.open(f'{T}/{n}_hm.webp').convert('L')); h = z.shape[0]; q = z[:, :h].astype(np.float32); y = np.arange(h)[:, None] / h; bare = nd.binary_erosion(z[:, h:2 * h] > 150, iterations=2) | (np.asarray(Image.fromarray(keep).resize((h, h))) > 0); shine = (q - nd.grey_opening(q, footprint=disc(9)) > 14) & bare & (y > .55) & (y < .84); shine[:, :int(h * .28)] &= (y < .64); shine = nd.binary_dilation(big(shine, 14, 14), iterations=2); k = nd.binary_dilation(np.asarray(Image.fromarray(keep).resize((h, h))) > 0, iterations=2)
    print(n, 'colour', int(keep.sum()), 'gloss', int(shine.sum())); any_ = k | shine
    if keep.sum() > 60: Image.fromarray(smear(a, keep, 5).clip(0, 255).round().astype(np.uint8)).save(f'{OUT}/{n}_hc.webp', quality=84, method=6)
    if any_.sum() < 40: continue
    z[:, :h] = smear(q[..., None], any_, 5)[..., 0]; z[:, h:2 * h][k] = 255; z[:, 2 * h:3 * h][k] = 0; Image.fromarray(z).save(f'{OUT}/{n}_hm.webp', quality=48, method=6)
    r = np.asarray(Image.open(f'{T}/{n}_hn.webp').convert('L'), np.float32); h = r.shape[0]; k = nd.binary_dilation(np.asarray(Image.fromarray(any_).resize((h, h))) > 0, iterations=1); r = smear(np.stack([r[:, :h], r[:, h:]], -1), k, 5); Image.fromarray(np.hstack([r[..., 0], r[..., 1]]).clip(0, 255).round().astype(np.uint8)).save(f'{OUT}/{n}_hn.webp', quality=44, method=6)
