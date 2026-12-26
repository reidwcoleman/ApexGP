"""The leaves on walls and in tubs (facade/m10.webp): thousands of single leaves, each lit and shaded by itself, over deep shade; the outline is that of the picture before it (murals.mjs), frayed into sprigs.
   python ivy.py <old m10.webp> <new m10.webp>"""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = np.random.default_rng(11); W, H, K = 1024, 512, 3
old = Image.open(sys.argv[1]).convert('RGBA'); A = np.asarray(old.getchannel('A').filter(ImageFilter.GaussianBlur(9))).astype(float) / 255
def leaf(L, col, k):
    """one leaf with its rib, a bright and a dark half, and its own thin shadow; a picture of L*2.4 dots"""
    s = int(L * 2.6 * K); im = Image.new('RGBA', (s, s)); d = ImageDraw.Draw(im); c = s / 2; l = L * K; w = l * (.40 + .16 * k)
    t = np.linspace(0, 1, 13); prof = np.sin(np.pi * t ** .82) ** .8 * w; x = c - l + 2 * l * t
    up = [(a, c - b) for a, b in zip(x, prof)]; dn = [(a, c + b) for a, b in zip(x, prof)]; f = lambda m: tuple(int(max(0, min(255, v * m))) for v in col) + (255,)
    d.polygon(up + [(x[-1], c), (x[0], c)], fill=f(1.16)); d.polygon(dn + [(x[-1], c), (x[0], c)], fill=f(.78)); d.line([(x[0], c), (x[-1], c)], fill=f(1.5), width=max(1, K // 2 + 1))
    for q in (.28, .46, .64): d.line([(c - l + 2 * l * q, c), (c - l + 2 * l * (q + .14), c - w * .72)], fill=f(1.30), width=1); d.line([(c - l + 2 * l * q, c), (c - l + 2 * l * (q + .14), c + w * .72)], fill=f(.92), width=1)
    return im
big = Image.new('RGBA', (W * K, H * K)); core = np.clip((A - .62) / .2, 0, 1); dk = np.zeros((H, W, 4), np.uint8); dk[..., :3] = (9, 17, 7); dk[..., 3] = (core * 255).astype(np.uint8); big.alpha_composite(Image.fromarray(dk).resize((W * K, H * K), Image.BILINEAR))
low = np.asarray(Image.fromarray((R.random((9, 17)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(float) / 255
P = R.random((9000, 2)) * [W, H]; P = [p for p in P if A[int(p[1]), int(p[0])] > .30 + .22 * R.random()]; n = len(P); print(n, 'leaves')
for i, (x, y) in enumerate(P):
    dep = i / n; a = A[int(y), int(x)]; L = R.uniform(9, 15.5) * (1 if a > .6 else .85); lum = (.22 + .78 * dep ** 1.5) * R.uniform(.72, 1.28) * (.72 + .5 * low[int(y), int(x)])
    h = R.random(); col = np.array([58, 92, 34]) * (1 - h) + np.array([92, 118, 42]) * h
    if R.random() < .025: col = np.array([150, 132, 48])
    if R.random() < .012: col = np.array([112, 74, 40])
    if R.random() < .10 and dep > .5: col = col * 1.25 + 14; # a leaf that mirrors the sky
    ang = R.normal(-62, 46) if R.random() < .7 else R.uniform(0, 360); im = leaf(L, col * lum, R.random()).rotate(ang, Image.BICUBIC); sh = Image.new('RGBA', im.size, (4, 9, 3, 255)); sh.putalpha(im.getchannel('A').point(lambda v: v * 120 // 255)); q = (int(x * K - im.width / 2), int(y * K - im.height / 2))
    for dx, o in ((0, sh), (1, im)):
        b = (q[0] + (0 if dx else 2 * K), q[1] + (0 if dx else 3 * K)); bx = (max(0, b[0]), max(0, b[1])); cr = o.crop((bx[0] - b[0], bx[1] - b[1], o.width, o.height))
        if bx[0] < W * K and bx[1] < H * K:
            if dx == 0: # the shade only falls on leaves, not on the air beside them
                under = big.crop((bx[0], bx[1], min(W * K, bx[0] + cr.width), min(H * K, bx[1] + cr.height))); m = np.minimum(np.asarray(under.getchannel('A')), np.asarray(cr.getchannel('A'))[:under.height, :under.width]); cr = cr.crop((0, 0, under.width, under.height)); cr.putalpha(Image.fromarray(m))
            big.alpha_composite(cr, bx)
o = big.resize((W, H), Image.LANCZOS); a = np.asarray(o).copy(); al = a[..., 3:4] / 255.; mean = (a[..., :3] * al).sum((0, 1)) / al.sum(); print('mean', mean); a[..., :3] = np.where(a[..., 3:4] < 8, mean, a[..., :3]); Image.fromarray(a).save(sys.argv[2], quality=84, method=6, exact=True)
