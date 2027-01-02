"""The illustrations of the loading screen, made from pictures of the game itself.
  poster.py <out folder> <name> <palette> <with the car.jpg> <without it.jpg> <with the person.jpg> <without them.jpg>
Frozen pictures in pairs from one camera each: what differs is the car, the person. The city becomes a print in few flat colours (its tone alone decides), the car and the person keep their own, flattened too.
Writes <name>.webp (city and car, a band) and <name>_p.webp (the person, cut out: they stand before the band, larger than it)

  poster.py <out folder> <name> muted <picture.jpg>
The prints of a start in the Keys (k1..k3): one picture each, nobody cut out; flattened a little, in its own colours, held back"""
import sys, numpy as np, cv2
from PIL import Image
out, name, pal, *f = sys.argv[1:]
if pal == 'muted':          # a matt print: brush-flat patches, shadows that never go black (they sink into the page's violet), whites of old paper
    im = cv2.cvtColor(cv2.resize(cv2.imread(f[0]), (1440, 810), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    fl = cv2.cvtColor(cv2.pyrMeanShiftFiltering(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), 6, 14), cv2.COLOR_BGR2RGB); lab = cv2.cvtColor(fl, cv2.COLOR_RGB2LAB).astype(np.float32)
    lab[..., 1:] = (cv2.GaussianBlur(lab[..., 1:], (0, 0), 1.4) - 128) * .74 + 128; o = cv2.cvtColor(lab.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32) / 255
    o = o * .92 + cv2.cvtColor(cv2.resize(cv2.imread(f[0]), (1440, 810), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255 * .08
    lo, hi = np.array([52, 45, 66], np.float32) / 255, np.array([246, 238, 224], np.float32) / 255; o = lo + np.clip(o, 0, 1) ** .94 * (hi - lo)
    q = 52          # (three of them stay under 200 KB)
    while True:
        Image.fromarray((o * 255).clip(0, 255).astype(np.uint8)).save(f'{out}/{name}.webp', quality=q, method=6)
        import os
        if os.path.getsize(f'{out}/{name}.webp') <= 65000 or q <= 20: break
        q -= 3
    print(name, q, os.path.getsize(f'{out}/{name}.webp')); sys.exit()
PAL = {  # light to dark
  'dusk': ['#fffbe3', '#ffeaa0', '#ffd08a', '#ffb39c', '#fb95bd', '#dd7fdc', '#ab66d8', '#7a48b4'],
  'lilac': ['#fff6fb', '#ffe2f0', '#ffc6e6', '#f2a6ea', '#cf8df0', '#a679ea', '#7d63d2', '#5a479f'],
  'mint': ['#fdffee', '#ffefb8', '#ffcfb0', '#ffa9bf', '#e790dd', '#b48bec', '#8186e4', '#5663b4'] }[pal]
SKY = {'dusk': ('#ffc9a0', '#fff08f', '#ffdf7c'), 'lilac': ('#cfa0f5', '#ffd3e6', '#ffe9f2'), 'mint': ('#a9a4f6', '#ffd4d8', '#fff0c4')}[pal]
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
rd = lambda p: cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2RGB)
B, C, A, D = map(rd, f); H, W = A.shape[:2]
def mask(a, b, t=20, hole=1e9, thin=1):
    d = np.abs(a.astype(np.float32) - b).max(2); m = (cv2.GaussianBlur(d, (0, 0), 1.2) > t).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, l, s, _ = cv2.connectedComponentsWithStats(m); 
    if n < 2: return m * 0.
    k = 1 + np.argmax(s[1:, 4]); m = (l == k).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((thin, 1), np.uint8))
    n, l, s, _ = cv2.connectedComponentsWithStats(m); m = (l == 1 + np.argmax(s[1:, 4])).astype(np.uint8)  # (a long shadow of something else is cut off)
    n, l, s, _ = cv2.connectedComponentsWithStats(1 - m, connectivity=4)
    for i in range(1, n):  # (what is closed in is filled; between two legs one sees the street)
        if s[i, 4] < hole and s[i, 0] > 0 and s[i, 1] > 0 and s[i, 0] + s[i, 2] < W and s[i, 1] + s[i, 3] < H: m[l == i] = 1
    return m.astype(np.float32)
flat = lambda im, sp, sr: cv2.cvtColor(cv2.pyrMeanShiftFiltering(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), sp, sr), cv2.COLOR_BGR2RGB)
smooth = lambda m, s: np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), s) - .5) * 2.2 * s + .5, 0, 1)  # an edge as cut with a knife
def layers(L, cuts, cols, s=1.6):
    o = np.empty(L.shape + (3,), np.float32); o[:] = cols[0]
    for t, c in zip(cuts, cols[1:]): m = smooth(L < t, s)[..., None]; o = o * (1 - m) + c * m
    return o
def city():
    im = flat(C, 9, 20); hsv = cv2.cvtColor(im, cv2.COLOR_RGB2HSV).astype(np.float32); L = cv2.cvtColor(im, cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32)
    # the sky: blue or pale, and joined to the top of the picture
    r, g, b = [im[..., i].astype(np.float32) for i in range(3)]; s = ((b > r + 8) & (L > 110) | (L > 176) & (hsv[..., 1] < 105)).astype(np.uint8); s = cv2.morphologyEx(s, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); n, l, st, _ = cv2.connectedComponentsWithStats(s, connectivity=4); sky = np.zeros((H, W), np.uint8)
    for i in range(1, n):
        if st[i, 4] > 500 and st[i, 1] < H * .30 and np.mean((b > r + 8)[l == i]) > .12: sky[l == i] = 1
    sky[int(H * .62):] = 0
    pts = L[sky == 0]; q = np.percentile(pts, [91, 78, 63, 47, 32, 18, 8]); o = layers(cv2.GaussianBlur(L, (0, 0), 1.1), q, [hexa(c) for c in PAL])
    y = np.linspace(0, 1, H)[:, None, None]; a, m, z = map(hexa, SKY); g = np.where(y < .3, a + (m - a) * (y / .3), m + (z - m) * np.clip((y - .3) / .3, 0, 1)) * np.ones((1, W, 1), np.float32); cl = cv2.GaussianBlur((r - b), (0, 0), 7)
    for t, k in ((-6, .55), (22, .5)): cm = smooth(cl > t, 3)[..., None] * k; g = g * (1 - cm) + np.array([255, 251, 232.]) * cm
    sm = smooth(sky, 1.1)[..., None]; return o * (1 - sm) + g * sm
def thing(im, gain=1.22, shade='#4a2170', n=6):
    im = flat(im, 7, 15); lab = cv2.cvtColor(im, cv2.COLOR_RGB2LAB).astype(np.float32); L = lab[..., 0]; lo, hi = 14, 236; step = (hi - lo) / n; q = np.zeros_like(L)
    for i in range(1, n + 1): q += smooth(L > lo + step * (i - .5), 1.0) * step
    lab[..., 0] = np.clip((lo + q) * 1.13 + 6, 0, 255); lab[..., 1:] = np.clip((cv2.GaussianBlur(lab[..., 1:], (0, 0), 2) - 128) * gain + 128, 0, 255); o = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32); d = np.clip(1 - L / 105, 0, 1)[..., None] * .62; return o * (1 - d) + hexa(shade) * d
def edge(m, w): return np.clip(smooth(cv2.dilate(m, np.ones((w, w), np.uint8)), 1) - smooth(cv2.erode(m, np.ones((3, 3), np.uint8)), 1), 0, 1)[..., None]
P, K = mask(A, D, 14, 500), mask(B, C, 16, thin=35); bg = city(); k = smooth(K, 1)[..., None]; dark = hexa('#33164f')
sh = cv2.cvtColor(flat(B, 9, 20), cv2.COLOR_RGB2LAB)[..., 0]; car = thing(B); o = bg * (1 - k) + car * k; e = edge(K, 5) * .85; o = o * (1 - e) + dark * e
Image.fromarray(o.clip(0, 255).astype(np.uint8)).resize((1440, 810), Image.LANCZOS).save(f'{out}/{name}.webp', quality=52, method=6)
pr = thing(A, 1.18); e = edge(P, 5); pr = pr * (1 - e) + dark * e; a = np.clip(smooth(cv2.dilate(P, np.ones((5, 5), np.uint8)), 1), 0, 1); ys, xs = np.where(a > .02); x0, x1, y0, y1 = max(0, xs.min() - 4), min(W, xs.max() + 5), max(0, ys.min() - 4), min(H, ys.max() + 5)
cut = Image.fromarray(np.dstack([pr, a * 255])[y0:y1, x0:x1].clip(0, 255).astype(np.uint8)); cut.save(f'{out}/{name}_p.webp', quality=62, method=6)
print(name, dict(x=round((x0 + x1) / 2 / W, 4), y0=round(y0 / H, 4), y1=round(y1 / H, 4), w=x1 - x0, h=y1 - y0))
