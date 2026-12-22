"""What Sunny Side Down's forts are painted with: stones, bricks, boards, floors, and the skies they float in. All of it is worked out here; nothing is a photograph.
python3 tools/sunny/paint.py [name,name]    then look at public/sunny/tex"""
import sys, os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageFilter
OUT = 'public/sunny/tex'; os.makedirs(OUT, exist_ok=True); only = sys.argv[1].split(',') if len(sys.argv) > 1 else None
if only is None: # all of them, four at a time
    from concurrent.futures import ThreadPoolExecutor as T; list(T(4).map(lambda n: subprocess.run([sys.executable, sys.argv[0], n]), ['stone', 'sand', 'ruin', 'brick', 'ice', 'dock', 'moon', 'cake', 'farm', 'box', 'worn', 'sky_storm', 'sky_clear', 'sky_dusk', 'sky_night', 'sky_space', 'sky_candy'])); sys.exit()
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a + 1e-9), 0, 1))
def noise(w, h, fx, fy, seed, oct=4, gain=.5):
    """soft noise that joins up with itself on every side; fx, fy: how many bumps across"""
    r = np.random.default_rng(seed); o = np.zeros((h, w)); a, s = 1., 0.
    for k in range(oct):
        gx, gy = max(1, int(fx * 2 ** k)), max(1, int(fy * 2 ** k)); g = r.random((gy, gx)); x = np.arange(w) / w * gx; y = np.arange(h) / h * gy; xi, yi = x.astype(int), y.astype(int); u, v = x - xi, y - yi; u = u * u * (3 - 2 * u); v = (v * v * (3 - 2 * v))[:, None]
        A, B, C, D = g[yi % gy][:, xi % gx], g[yi % gy][:, (xi + 1) % gx], g[(yi + 1) % gy][:, xi % gx], g[(yi + 1) % gy][:, (xi + 1) % gx]
        o += a * ((A * (1 - u) + B * u) * (1 - v) + (C * (1 - u) + D * u) * v); s += a; a *= gain
    return o / s
class Sheet:
    """w by h units, p points to a unit; y runs down"""
    def __init__(s, w, h, p, back, seed=1):
        s.w, s.h, s.p, s.seed = w, h, p, seed; s.W, s.H = int(w * p), int(h * p); s.c = np.ones((s.H, s.W, 3)) * hexc(back); s.c *= (.9 + .2 * noise(s.W, s.H, w * 2, h * 2, seed + 90))[..., None]
        s.wx = (noise(s.W, s.H, w * 1.5, h * 1.5, seed + 1, 3) - .5); s.wy = (noise(s.W, s.H, w * 1.5, h * 1.5, seed + 2, 3) - .5); s.big = noise(s.W, s.H, w * .75, h * .75, seed + 3, 3); s.fine = noise(s.W, s.H, w * 5, h * 5, seed + 4, 3); s.r = np.random.default_rng(seed + 5)
        s.X, s.Y = np.meshgrid((np.arange(s.W) + .5) / p, (np.arange(s.H) + .5) / p)
    def win(s, x, y, w, h, pad=.1):
        """the part of the sheet round a box, joined up over the edges: where it is, and how far each point of it is from the box's corner"""
        i0, i1, j0, j1 = int(np.floor((x - pad) * s.p)), int(np.ceil((x + w + pad) * s.p)), int(np.floor((y - pad) * s.p)), int(np.ceil((y + h + pad) * s.p)); i1 = min(i1, i0 + s.W); j1 = min(j1, j0 + s.H); I, J = np.arange(i0, i1), np.arange(j0, j1); X, Y = np.meshgrid((I + .5) / s.p - x, (J + .5) / s.p - y); return np.ix_(J % s.H, I % s.W), X, Y
    def stone(s, x, y, w, h, col, gap=.035, bev=.1, rnd=.09, wob=.05, light=.2, dark=.26, fade=.13, rough=.1, sink=False):
        """one stone, its upper left corner at x, y: lit from above and the left, worn at the edges, painted rather than smooth"""
        at, X, Y = s.win(x, y, w, h); X = X + s.wx[at] * wob; Y = Y + s.wy[at] * wob; big, fine = s.big[at], s.fine[at]
        cx, cy = X - w / 2, Y - h / 2; qx, qy = np.abs(cx) - (w / 2 - gap - rnd), np.abs(cy) - (h / 2 - gap - rnd); d = rnd - (np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)); m = sm(-.006, .012, d)
        e = 1 - sm(0, bev, d); nx = np.where(qx > qy, np.sign(cx), 0) * e; ny = np.where(qy >= qx, np.sign(cy), 0) * e; k = -1 if sink else 1
        up, le = np.maximum(-ny * k, 0), np.maximum(-nx * k, 0); dn, ri = np.maximum(ny * k, 0), np.maximum(nx * k, 0)
        v = 1 + light * (up * 1. + le * .55) - dark * (dn * 1. + ri * .6) + fade * (.5 - Y / h) + (big - .5) * rough * 2.4 + (fine - .5) * rough * 1.1 - .12 * (1 - sm(0, .3, d)) * (1 - e)
        c = hexc(col) if isinstance(col, str) else col; q = np.clip(c[None, None] * v[..., None], 0, 1); s.c[at] = s.c[at] * (1 - m[..., None]) + q * m[..., None]
    def rows(s, hs, widths, cols, off=True, tint=.035, **k):
        """courses of stones, hs: how high each is; widths: to choose from. They join up round the sides"""
        y = 0; i = 0
        while y < s.h - 1e-6:
            hh = hs[i % len(hs)]; x0 = (s.r.random() * widths[-1] if off else 0); x = 0.
            while x < s.w - 1e-6:
                w = s.r.choice(widths); left = s.w - x; w = left if left - w < min(widths) * .6 else w; col = hexc(cols[int(s.r.random() * len(cols))]) * (1 + (s.r.random() - .5) * tint * 2) + (s.r.random(3) - .5) * tint * .6; s.stone(x + x0, y, w, hh, col, **k); x += w
            y += hh; i += 1
    def grid(s, n, cols, tint=.03, off=False, **k):
        for j in range(int(s.h / n)):
            for i in range(int(s.w / n)): s.stone(i * n + (n / 2 if off and j % 2 else 0), j * n, n, n, hexc(cols[int(s.r.random() * len(cols))]) * (1 + (s.r.random() - .5) * tint * 2), **k)
    def blots(s, n, col, r0, r1, a, seed=0, squash=1.):
        r = np.random.default_rng(s.seed + 700 + seed)
        for _ in range(n):
            x, y, q = r.random() * s.w, r.random() * s.h, r0 + r.random() ** 2 * (r1 - r0); at, X, Y = s.win(x, y, 0, 0, q * 1.6); Y = Y * squash; d = np.hypot(X + s.wx[at] * q, Y + s.wy[at] * q) / q; m = (1 - sm(.35, 1, d))[..., None] * a; s.c[at] = s.c[at] * (1 - m) + hexc(col) * m
    def smudge(s, a=.1, n=2.2):
        """broad strokes of a dry brush, darker and lighter"""
        q = noise(s.W, s.H, s.w * n * .35, s.h * n, s.seed + 40, 3); s.c *= (1 + (q - .5) * a * 2)[..., None]
    def scratches(s, n, l=.5, a=.16):
        r = np.random.default_rng(s.seed + 60)
        for _ in range(n):
            x, y, t, q = r.random() * s.w, r.random() * s.h, r.random() * 3.14, l * (.4 + r.random()); at, X, Y = s.win(x, y, 0, 0, min(q + .1, s.h * .49)); u, v = X * np.cos(t) + Y * np.sin(t), -X * np.sin(t) + Y * np.cos(t) + s.wx[at] * .12; m = (1 - sm(.004, .016, np.abs(v))) * (1 - sm(q * .6, q, np.abs(u))); hi = (1 - sm(.004, .016, np.abs(v + .014))) * (1 - sm(q * .6, q, np.abs(u))); s.c[at] = np.clip(s.c[at] * (1 - a * 1.6 * m)[..., None] * (1 + a * .7 * hi)[..., None], 0, 1)
    def save(s, name, q=86):
        im = Image.fromarray((np.clip(s.c, 0, 1) * 255).astype('uint8')).filter(ImageFilter.UnsharpMask(1.2, 40, 2)); f = tempfile.mktemp('.png'); im.save(f); subprocess.run(['cwebp', '-quiet', '-q', str(q), f, '-o', f'{OUT}/{name}.webp'], check=True); os.remove(f); print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB', '#%02x%02x%02x' % tuple(int(v * 255) for v in s.c.mean((0, 1))))
def want(n): return only is None or any(n.startswith(o) for o in only)
P = 160
def wall(name, back, cols, hs, widths, seed, after=None, **k):
    if not want(name): return
    s = Sheet(8, 4, P, back, seed); s.rows(hs, widths, cols, **k); (after(s) if after else None); s.smudge(.07); s.save(f'{name}_wall')
def floor(name, back, cols, n, seed, after=None, sm_=.16, **k):
    if not want(name): return
    s = Sheet(8, 8, 112, back, seed); s.grid(n, cols, **k); (after(s) if after else None); s.smudge(sm_, 1.6); s.save(f'{name}_floor')

# (a block is two units: two courses to a block, as big as an egg)
wall('stone', '#3b4046', ['#8d959b', '#98a2ab', '#8a938f', '#a19f98', '#7f8993'], [1], [1., 2., 1.5, 2.], 3, lambda s: s.scratches(26))
floor('stone', '#3a3c40', ['#66696d', '#6c6f73', '#606367'], 2, 5, lambda s: (s.blots(16, '#4a4d52', .4, 1.5, .4), s.blots(9, '#7f8387', .3, 1., .3, 1), s.scratches(34, .7)), gap=.018, bev=.05, rnd=.03, fade=.03, light=.1, dark=.14)
wall('sand', '#a47637', ['#e8c078', '#dfb469', '#efcb88', '#d8ab62', '#e4ba74'], [1], [1., 1.5, 2., 1.5], 11, lambda s: s.scratches(22), dark=.2)
def cobble(s): s.blots(12, '#b98a4a', .4, 1.4, .35); s.scratches(16)
floor('sand', '#8d6a3a', ['#c9a263', '#c19a5b', '#cfa96c'], 1, 13, cobble, gap=.022, bev=.06, rnd=.08, fade=.05, light=.12, dark=.18)
def moss(s): s.blots(20, '#6f9440', .15, .6, .75, 1); s.blots(16, '#557a37', .12, .4, .7, 2); s.scratches(24)
wall('ruin', '#3f4a3f', ['#8b9a8a', '#94a191', '#7f8f80', '#9ba594'], [2, 1, 1], [2., 2., 1.], 21, moss, rough=.12)
floor('ruin', '#454f44', ['#74826f', '#7b8976', '#6c7a69'], 2, 23, lambda s: (s.blots(16, '#6f8f45', .3, 1.1, .5), s.scratches(30, .7)), gap=.03, bev=.07, rnd=.08, fade=.03, light=.12, dark=.17)
wall('brick', '#54423f', ['#a0614e', '#935544', '#ab6f59', '#874c3d', '#9c6552', '#8f5f52'], [.5], [1., 1., .5], 31, lambda s: s.blots(10, '#5a3f3a', .4, 1.2, .25), gap=.03, bev=.06, rnd=.04, wob=.03, light=.16, dark=.24, fade=.1)
floor('brick', '#4a4b50', ['#83858b', '#8a8c92', '#7b7d84'], 2, 33, lambda s: (s.blots(14, '#606268', .4, 1.4, .35), s.scratches(30, .8)), gap=.02, bev=.05, rnd=.04, fade=.03, light=.12, dark=.15)
wall('ice', '#5d8fb8', ['#a9cfe8', '#b5d8ee', '#9cc5e2', '#c0def0'], [2], [2., 2., 1.], 41, lambda s: (s.blots(14, '#e6f4fc', .15, .6, .5), s.scratches(30, .5, .1)), light=.24, dark=.2, bev=.13)
floor('ice', '#a9c4d8', ['#e4eef5', '#dfeaf2', '#e9f2f8'], 2, 43, lambda s: (s.blots(16, '#c4d9e8', .4, 1.6, .5), s.blots(8, '#ffffff', .3, 1., .6, 1)), sm_=.06, gap=.012, bev=.07, rnd=.1, fade=.02, light=.05, dark=.09)
def frames(s):
    for j in range(2):
        for i in range(4): s.stone(i * 2 + .27, j * 2 + .27, 1.46, 1.46, '#8f9aa4', gap=.0, bev=.09, rnd=.16, wob=.015, sink=True, light=.26, dark=.3, fade=.2, rough=.05); s.stone(i * 2 + .4, j * 2 + .4, 1.2, 1.2, '#a5b0ba', gap=0, bev=.05, rnd=.1, wob=.015, fade=.22, light=.1, dark=.1, rough=.05)
wall('dock', '#3e464e', ['#b3bcc4', '#aab4bd', '#bac3ca'], [2], [2.], 51, frames, off=False, wob=.015, bev=.07, rnd=.06, gap=.02)
def boards(s, cols, h=.5, back='#4e3520', seed=0):
    s.c[:] = hexc(back); y = 0
    while y < s.h - 1e-6:
        x0 = s.r.random() * 4; [s.stone(x0 + x, y, 4, h, hexc(cols[int(s.r.random() * len(cols))]) * (.95 + s.r.random() * .1), gap=.014, bev=.045, rnd=.025, wob=.02, light=.12, dark=.2, fade=.08, rough=.07) for x in range(0, int(s.w), 4)]; y += h
    g = noise(s.W, s.H, s.w * .5, s.h * 9, s.seed + 77, 3); s.c *= (1 + (g - .5) * .22)[..., None]
floor('dock', '#4e3520', ['#8f6a3e'], 2, 53, lambda s: (boards(s, ['#94703f', '#8a6638', '#9c784a', '#836036']), s.scratches(20)), sm_=.08)
def holes(s):
    r = np.random.default_rng(9)
    for i in range(26):
        x, y, q = r.random() * s.w, r.random() * s.h, .1 + r.random() ** 2 * .36; at, X, Y = s.win(x, y, 0, 0, q * 1.4); d = np.hypot(X, Y) / q; m = (1 - sm(.94, 1, d))[..., None]; sh = (.62 + .34 * sm(-.8, .9, (X * .5 + Y) / q))[..., None]; rim = ((1 - sm(1, 1.22, d)) * (1 - m[..., 0]) * np.clip((X * .4 + Y) / q, 0, 1))[..., None]; s.c[at] = s.c[at] * (1 - m) + hexc('#d99524') * sh * m + rim * .16
wall('moon', '#c08a22', ['#f2bd45', '#eeb63c', '#f5c552'], [2], [2., 4.], 61, holes, off=False, gap=.02, bev=.08, rnd=.08, wob=.03, light=.14, dark=.18)
def tiles(s):
    for j in range(4):
        for i in range(4): s.stone(i * 2 + .22, j * 2 + .22, 1.56, 1.56, '#a9b6c6', gap=0, bev=.06, rnd=.34, wob=.01, sink=True, light=.16, dark=.2, fade=.05, rough=.04)
floor('moon', '#56617a', ['#c3cede', '#bcc8d9'], 2, 63, tiles, sm_=.07, gap=.02, bev=.06, rnd=.1, wob=.01, fade=.03, light=.12, dark=.16)
def sponge(s):
    r = np.random.default_rng(4); s.c[:] = hexc('#e2b06a'); v = (s.Y % 2) + s.wy * .06
    for a, b, c in ((0, .34, '#f59ab8'), (.34, .92, '#ecc07c'), (.92, 1.08, '#fff2df'), (1.08, 1.16, '#cf3f5c'), (1.16, 1.3, '#fff2df'), (1.3, 1.92, '#e6b56e'), (1.92, 2.01, '#fff2df')): m = (sm(a - .012, a + .012, v) * (1 - sm(b - .012, b + .012, v)))[..., None]; t = np.clip((v - a) / (b - a), 0, 1); s.c = s.c * (1 - m) + hexc(c) * (1.1 - .24 * t)[..., None] * m
    for i in range(150):
        x, y = r.random() * s.w, r.integers(0, 2) * 2 + (.42 + r.random() * .44 if i % 2 else 1.38 + r.random() * .46); q = .015 + r.random() * .035; at, X, Y = s.win(x, y, 0, 0, q * 1.2); d = np.hypot(X, Y) / q; m = (1 - sm(.7, 1, d))[..., None]; s.c[at] = s.c[at] * (1 - m) + hexc('#b9803f') * m
    for i in range(9): # icing that has run
        for j in range(2):
            x, l, q = i * .889 + r.random() * .2, .12 + r.random() * .34, .15; X = (s.X - x + s.w * 1.5) % s.w - s.w * .5; Y = s.Y - j * 2; d = np.where(Y < .3 + l, np.abs(X), np.hypot(X, Y - .3 - l)) / q; m = (1 - sm(.92, 1, d))[..., None] * (Y > .1)[..., None]; s.c = s.c * (1 - m) + hexc('#f59ab8') * (1.12 - .2 * np.clip(d, 0, 1) - .1 * X / q)[..., None] * m
wall('cake', '#e2b06a', ['#e2b06a'], [2], [4.], 71, sponge)
def sprinkle(s):
    r = np.random.default_rng(6)
    for i in range(150):
        x, y, t = r.random() * s.w, r.random() * s.h, r.random() * 3.14; at, X, Y = s.win(x, y, 0, 0, .2); u, v = X * np.cos(t) + Y * np.sin(t), -X * np.sin(t) + Y * np.cos(t); d = np.hypot(np.maximum(np.abs(u) - .075, 0), v) / .032; sh = (1 - sm(.6, 1.9, np.hypot(np.maximum(np.abs(u) - .075, 0), v - .02) / .032))[..., None] * .2; m = (1 - sm(.8, 1, d))[..., None]; s.c[at] = s.c[at] * (1 - sh); s.c[at] = s.c[at] * (1 - m) + hexc(['#e8436f', '#ffd23c', '#4fb8e8', '#7cc552', '#fffdf6', '#a06fe0'][i % 6]) * (1.1 - .25 * v / .032)[..., None] * m
floor('cake', '#d77a9b', ['#f3a5bf', '#f0a0bb', '#f6adc5'], 4, 73, sprinkle, sm_=.07, gap=.0, bev=.1, rnd=.02, wob=.1, fade=.0, light=.04, dark=.05)
def redboards(s):
    s.c[:] = hexc('#4d1713'); cols = ['#a8382b', '#9c3126', '#b34234', '#942c22']
    for j in range(2):
        for i in range(16): s.stone(i * .5, j * 2 + .16, .5, 1.7, hexc(cols[int(s.r.random() * 4)]) * (.95 + s.r.random() * .1), gap=.014, bev=.04, rnd=.02, wob=.015, light=.12, dark=.2, fade=.16, rough=.06)
        s.stone(0, j * 2, 8, .2, '#e9ddc8', gap=0, bev=.05, rnd=.0, wob=.015, fade=.1, light=.1, dark=.22)
        s.stone(0, j * 2 + 1.84, 8, .16, '#d9ccb6', gap=0, bev=.04, rnd=.0, wob=.015, fade=.1, light=.1, dark=.25)
    g = noise(s.W, s.H, s.w * 9, s.h * .5, s.seed + 77, 3); s.c *= (1 + (g - .5) * .16)[..., None]
wall('farm', '#4d1713', ['#a8382b'], [2], [4.], 81, redboards)
floor('farm', '#5a3d22', ['#b98d55'], 2, 83, lambda s: (boards(s, ['#b98f58', '#ad834d', '#c39a64', '#a67c47'], .5, '#5a3d22'), s.scratches(18)), sm_=.08)

def ribs(s):
    for j in range(2):
        for i in range(20): s.stone(i * .4, j * 2, .4, 2, '#d6d6d6', gap=.055, bev=.07, rnd=.03, wob=.01, light=.12, dark=.3, fade=.12, rough=.07)
        s.stone(0, j * 2, 8, .22, '#c4c4c4', gap=0, bev=.05, rnd=0, wob=.01, fade=.1, light=.14, dark=.3); s.stone(0, j * 2 + 1.8, 8, .2, '#b4b4b4', gap=0, bev=.05, rnd=0, wob=.01, fade=.1, light=.14, dark=.3)
    s.blots(16, '#8a8078', .08, .4, .3); s.scratches(26, .5, .2)
def worn(s): s.c[:] = 1; s.c *= (.8 + .3 * noise(s.W, s.H, 3, 3, 5, 4))[..., None]; g = noise(s.W, s.H, 3, 13, 6, 3); s.c *= (1 + (g - .5) * .24)[..., None]; s.blots(26, '#b5aca2', .05, .3, .35); s.scratches(26, .3, .16)
if want('worn'): s = Sheet(4, 4, 128, '#ffffff', 8); worn(s); s.save('worn')
wall('box', '#8a8a8a', ['#d6d6d6'], [2], [4.], 91, ribs)

# ---- what is underfoot in the yards: grass that gives way to earth, and little stones ------------------------------------------------------
def yard(name, base, patch, other, stones, seed, blades=None):
    if not want(name): return
    s = Sheet(16, 16, 88, base, seed); s.c[:] = hexc(base); a = noise(s.W, s.H, 5, 5, seed, 4); m = sm(.46, .56, a)[..., None]; s.c = s.c * (1 - m) + hexc(patch) * m; e = (sm(.42, .5, a) * (1 - sm(.5, .6, a)))[..., None]; s.c = s.c * (1 - e * .55) + hexc(other) * e * .55
    s.c *= (.8 + .4 * noise(s.W, s.H, 20, 20, seed + 5, 3))[..., None]; r = np.random.default_rng(seed)
    if blades:
        for i in range(420): # tufts, seen from above: a few leaves from one root
            x, y = r.random() * 16, r.random() * 16
            if a[int(y * s.p) % s.H, int(x * s.p) % s.W] < .53: continue
            at, X, Y = s.win(x, y, 0, 0, .3); t0 = r.random() * 6; l = .08 + r.random() * .15
            for k in range(3 + i % 3): t = t0 + k * 1.35; u, v = X * np.cos(t) + Y * np.sin(t), -X * np.sin(t) + Y * np.cos(t); m = (sm(0, .02, u) * (1 - sm(l * .92, l, u)) * (1 - sm(.7, 1, np.abs(v) / (.004 + .034 * np.clip(1 - u / l, 0, 1)))))[..., None]; s.c[at] = s.c[at] * (1 - m) + hexc(blades[(i + k) % len(blades)]) * (.82 + .5 * u / l)[..., None] * m
    for i in range(130):
        x, y, q = r.random() * 16, r.random() * 16, .04 + r.random() ** 3 * .2; at, X, Y = s.win(x, y, 0, 0, q * 1.9); Y = Y * 1.25; d = np.hypot(X + s.wx[at] * q * .8, Y) / q; sh = (1 - sm(.7, 1.5, np.hypot(X - q * .25, Y - q * .4) / q))[..., None]; s.c[at] *= 1 - .3 * sh; m = (1 - sm(.86, 1, d))[..., None]; s.c[at] = s.c[at] * (1 - m) + hexc(stones[i % len(stones)]) * (1.05 - .3 * (X * .5 + Y) / q)[..., None] * m
    s.save(f'{name}_ground', 82)
yard('stone', '#6a5f4c', '#66793b', '#7c6440', ['#8d939a', '#9aa1a8', '#7b8289'], 101, ['#8ba04c', '#4f6230', '#7b9244'])
yard('sand', '#c9a468', '#bd9558', '#d8b87e', ['#a9854e', '#d9bb84', '#927245'], 102)
yard('ruin', '#5f7a35', '#78a040', '#8a7a48', ['#8d9a88', '#a3ad9a', '#75826f'], 103, ['#9cc257', '#5a8030', '#b0d06a'])
yard('brick', '#77797f', '#7f8188', '#6a6c73', ['#8f9198', '#65676e', '#9a9ca3'], 104)
yard('ice', '#dbe8f1', '#e9f2f8', '#c3d8e6', ['#ffffff', '#b7d0e2', '#d2e4f0'], 105)
yard('dock', '#81878d', '#8a9096', '#747a81', ['#999fa5', '#6c7278', '#a4aab0'], 106)
yard('moon', '#e0a838', '#ecb947', '#cf9428', ['#f6cb63', '#c78a20', '#f0bd4c'], 107)
yard('cake', '#fbe6da', '#fff3ea', '#f7c9d6', ['#ffffff', '#f59ab8', '#ffd9a0'], 108)
yard('farm', '#a07f4c', '#7c9b43', '#b08f55', ['#c9b083', '#8d7a55', '#d8c49a'], 109, ['#9cba58', '#5f7e34', '#c8b45a'])

# ---- skies -------------------------------------------------------------------------------------------------------------------------------
def fbm3(p, seed, oct=5, ridge=False):
    r = np.random.default_rng(seed); T = r.random((32, 32, 32)); o = np.zeros(p.shape[:-1]); a, s = 1., 0.
    for k in range(oct):
        q = p * 2 ** k + k * 7.3; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); v = np.zeros(o.shape)
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1): v += T[(i[..., 0] + dx) % 32, (i[..., 1] + dy) % 32, (i[..., 2] + dz) % 32] * (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
        o += a * (1 - np.abs(v * 2 - 1) if ridge else v); s += a; a *= .52
    return o / s
def sky(name, top, mid, low, deep, lit, shade, sun, cover=.5, seed=1, stars=None, moon=None, size=1.):
    """clouds painted all the way round and underneath too: there is nothing below but more sky"""
    if not want('sky_' + name): return
    W, H = 1024, 512; lon, lat = np.meshgrid((np.arange(W) + .5) / W * 2 * np.pi - np.pi, np.pi / 2 - (np.arange(H) + .5) / H * np.pi); d = np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], -1); e = d[..., 1]
    c = np.zeros((H, W, 3)); [c.__iadd__(hexc(q) * w[..., None]) for q, w in ((top, sm(.2, .95, e)), (mid, sm(-.06, .3, e) * (1 - sm(.2, .95, e))), (low, sm(-.6, -.02, e) * (1 - sm(-.06, .3, e))), (deep, 1 - sm(-.6, -.02, e)))]
    L = np.array(sun, float); L /= np.linalg.norm(L); g = np.clip(d @ L, 0, 1)
    if stars: n = fbm3(d * 1.7 + 5, seed + 8); c += sum(hexc(q) * (sm(a, a + .3, n if i == 0 else 1 - n) * .55)[..., None] for i, (q, a) in enumerate(stars))
    if not moon: c = c + (1 - c) * np.array([1, .97, .86]) * np.minimum(1, g ** 700 * 1.4 + g ** 40 * .4)[..., None]
    # heaps of cloud: round bumps on big soft shapes, lit from the sun's side, dark underneath
    q = d * np.array([1, 1.7, 1]) * 1.5 / size; q = q + (np.stack([fbm3(q * 1.5 + i * 9, seed + 20 + i, 2) for i in range(3)], -1) - .5) * .5
    puff = lambda p: fbm3(p, seed, 3) * .72 + (1 - fbm3(p * 2.6, seed + 3, 4, True)) * .34; a = puff(q); b = puff(q + L * .2 + np.array([0, .1, 0])); th = np.quantile(a, 1 - cover); body = sm(th - .012, th + .055, a); l = np.clip(.52 + (a - b) * 4.4, 0, 1); deepness = sm(th, th + .2, a); l = np.clip(l * (1.08 - .38 * deepness) + .3 * (1 - deepness), 0, 1)
    C = hexc(shade) * (1 - l[..., None]) + hexc(lit) * l[..., None]; dim = sm(-.75, .2, e)[..., None]; C = C * dim + (C * .45 + hexc(deep) * .55) * (1 - dim); body = body * (.5 + .5 * sm(0, .16, np.abs(e))) * (.55 + .45 * sm(-.9, -.1, e)); c = c * (1 - body[..., None]) + C * body[..., None]
    im = Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).resize((2048, 1024), Image.BICUBIC)
    if stars or moon:
        z = np.asarray(im).astype(float) / 255; Y, X = np.mgrid[0:1024, 0:2048]; lo, la = (X + .5) / 2048 * 2 * np.pi - np.pi, np.pi / 2 - (Y + .5) / 1024 * np.pi; g = np.cos(la) * np.cos(lo) * L[0] + np.sin(la) * L[1] + np.cos(la) * np.sin(lo) * L[2]; r = np.random.default_rng(seed)
        for _ in range(1700):
            y, x, b = int(np.arccos(1 - 2 * r.random()) / np.pi * 1023), int(r.random() * 2047), .35 + r.random() ** 3 * .75; z[y, x] = np.maximum(z[y, x], b)
            if b > .8: [z.__setitem__((min(1023, max(0, y + j)), (x + i) % 2048), np.maximum(z[min(1023, max(0, y + j)), (x + i) % 2048], b * .55)) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))]
        if moon: m = sm(.9925, .9932, g)[..., None]; z = z + hexc(moon) * (np.clip(g, 0, 1) ** 60 * .4)[..., None]; spots = sm(.45, .6, fbm3(np.stack([np.cos(la) * np.cos(lo), np.sin(la), np.cos(la) * np.sin(lo)], -1) * 14, 4, 3)); z = z * (1 - m) + hexc(moon) * (1 - .2 * spots)[..., None] * m
        im = Image.fromarray((np.clip(z, 0, 1) * 255).astype('uint8'))
    t = tempfile.mktemp('.png'); im.save(t); subprocess.run(['cwebp', '-quiet', '-q', '84', t, '-o', f'{OUT}/sky_{name}.webp'], check=True); os.remove(t); print('sky', name, os.path.getsize(f'{OUT}/sky_{name}.webp') // 1024, 'KB')
sky('storm', '#4a7f9e', '#8fb9c6', '#8797a8', '#474e64', '#f4f8f7', '#66798e', (.5, .78, .38), .6, 3)
sky('clear', '#2b7fce', '#86c4ea', '#a9d0e6', '#6f9fc4', '#ffffff', '#94b9d6', (.4, .8, -.45), .42, 8)
sky('dusk', '#565a9c', '#eba48a', '#c58a88', '#54466a', '#ffe0b0', '#8d6684', (-.62, .4, .4), .52, 12)
sky('night', '#0b1030', '#1c2456', '#1c2350', '#0a0e28', '#5663a4', '#1a2148', (.45, .62, .4), .4, 17, stars=[('#45246e', .5), ('#1b4a78', .5)], moon='#fff4d2')
sky('space', '#050716', '#0a0d24', '#0a0d24', '#050716', '#232a5a', '#0c1030', (-.5, .6, .42), .06, 23, stars=[('#7a2f9a', .44), ('#a8542c', .48)], moon='#bfe0ff')
sky('candy', '#74b6e4', '#f6c3d6', '#f3c6d4', '#c79cc4', '#ffffff', '#f2b4cc', (.42, .74, .5), .48, 29)
