# Every effect's picture on one sheet, so all of them draw at once: public/boost/fx.webp, 2048 x 1024.
#   python3 tools/boost/fxatlas.py      (half a minute)
# Left half: a fireball rolling up and burning out, 6 x 6 frames: red the smoke's light, green the flame's, alpha its cover.
# Top right: 8 x 4 shapes of 128 (SHAPES below, in src/boost/render/particles.ts's order): red what burns
# white, green what takes the particle's colour, alpha its cover. Bottom right: four lightning bolts, end to end.
import sys, os, math
import numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image, ImageDraw, ImageFilter
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
C, SS = 128, 3
n = C * SS
y, x = np.mgrid[0:n, 0:n]
x = (x + 0.5) / n * 2 - 1
y = 1 - (y + 0.5) / n * 2
r = np.hypot(x, y)
th = np.arctan2(y, x)
rng = np.random.default_rng(5)
ss = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))


def noise(u, v, per=0, seed=0):
    """value noise; per: wraps in u after that many cells"""
    g = np.random.default_rng(seed).random((256, 256))
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    f, h = u - i, v - j
    f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h)
    w = (lambda k: k % per) if per else (lambda k: k % 256)
    a, b = w(i), w(i + 1)
    return (g[j % 256, a] * (1 - f) + g[j % 256, b] * f) * (1 - h) + (g[(j + 1) % 256, a] * (1 - f) + g[(j + 1) % 256, b] * f) * h


def fbm(u, v, per=0, oct=4, seed=0):
    s = k = 0
    a = 1
    for o in range(oct):
        s = s + noise(u * 2 ** o, v * 2 ** o, per * 2 ** o if per else 0, seed + o) * a
        k += a
        a *= 0.5
    return s / k


edge = 1 - ss(0.9, 1.0, r)
Z = np.zeros_like(r)


def poly(pts, blur=0.0):
    im = Image.new('L', (n, n))
    ImageDraw.Draw(im).polygon([((a + 1) / 2 * n, (1 - b) / 2 * n) for (a, b) in pts], fill=255)
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur * n))
    return np.asarray(im) / 255.0


def glow():
    g = np.exp(-r * r * 4.2) * edge
    return Z, g, g


def orb():
    ball = 1 - ss(0.34, 0.42, r)
    g = ball * (0.75 + 0.25 * y) + np.exp(-r * r * 7) * 0.45 * edge
    return (1 - ss(0.0, 0.3, r)) * 0.8 + 0.25 * np.exp(-((x + 0.13) ** 2 + (y - 0.16) ** 2) * 160), g, np.clip(g, 0, 1)


def ring():
    g = np.exp(-((r - 0.78) / 0.055) ** 2) + np.exp(-((r - 0.74) / 0.16) ** 2) * 0.25
    return np.exp(-((r - 0.78) / 0.025) ** 2) * 0.5, g, np.clip(g, 0, 1)


def star():
    a = np.exp(-np.abs(x) * 26) * np.exp(-np.abs(y) * 3.2) + np.exp(-np.abs(y) * 26) * np.exp(-np.abs(x) * 3.2)
    u, v = (x + y) * 0.7071, (x - y) * 0.7071
    b = np.exp(-np.abs(u) * 34) * np.exp(-np.abs(v) * 7) + np.exp(-np.abs(v) * 34) * np.exp(-np.abs(u) * 7)
    g = (a + b * 0.5 + np.exp(-r * r * 26) * 0.9) * edge
    return (np.exp(-r * r * 60) + a * np.exp(-r * 5) * 0.8) * edge, g, np.clip(g, 0, 1)


def flake():
    a = (th % (math.pi / 3)) - math.pi / 6
    a = np.abs(((th + math.pi / 6) % (math.pi / 3)) - math.pi / 6)
    u, v = r * np.cos(a), r * np.sin(a)
    g = np.exp(-(v / 0.035) ** 2) * (1 - ss(0.82, 0.9, u))
    for q, L in ((0.36, 0.2), (0.56, 0.24), (0.72, 0.13)):
        d = np.abs((u - q) * 0.866 - v * 0.5 * 1.0)
        along = (u - q) * 0.5 + v * 0.866
        g = np.maximum(g, np.exp(-(d / 0.028) ** 2) * (along > -0.02) * (along < L))
    g = np.maximum(g, np.exp(-((u - 0.2) / 0.03) ** 2))
    return g * 0.5, g, g


def pixel():
    m = np.maximum(np.abs(x), np.abs(y))
    a = (m < 0.8).astype(float)
    lit = np.where(m > 0.6, np.where(y + x > 0, 1.35, 0.5), 0.85)
    return a * (m > 0.6) * (x + y > 0) * 0.35, a * lit * 0.74, a


def petal():
    u, v = x, y / 0.62
    w = 0.62 * np.sqrt(np.clip(1 - u ** 2, 0, 1)) * (0.62 + 0.38 * u)
    notch = np.hypot((x - 0.98) / 0.24, y / 0.13)
    a = (1 - ss(0.94, 1.04, np.abs(y) / np.maximum(w, 1e-3))) * ss(0.9, 1.05, notch)
    vein = np.exp(-(y / 0.03) ** 2) * 0.12 + np.exp(-((np.abs(y) - 0.2 * (x + 1)) / 0.03) ** 2) * 0.06
    g = 0.72 + 0.28 * ss(-0.9, 0.7, x) - vein
    return a * ss(-0.2, -0.95, x) * 0.0, g * a, a


def paper():
    a = ((np.abs(x) < 0.82) & (np.abs(y) < 0.46)).astype(float)
    g = 0.72 + 0.28 * np.cos(x * 2.6 + 0.6)
    return a * 0.1 * (x > 0.2), g * a, a


def coin():
    a = 1 - ss(0.84, 0.88, r)
    rim = ss(0.64, 0.67, r) * a
    st = poly([(math.sin(k * math.pi / 5) * (0.5 if k % 2 == 0 else 0.21), math.cos(k * math.pi / 5) * (0.5 if k % 2 == 0 else 0.21)) for k in range(10)])
    sh = np.clip(0.62 + 0.4 * (y * 0.7 - x * 0.5), 0, 1.2)
    g = np.where(rim > 0.5, 0.66 + 0.34 * np.cos(th - 2.2), sh * 0.72) + st * 0.3
    return a * (np.exp(-(((x * 0.8 + y * 0.6) - 0.2) / 0.1) ** 2) * 0.35 + rim * np.exp(-((th - 2.2) / 0.4) ** 2) * 0.5), g * a, a


def shard():
    a = poly([(-0.95, 0), (-0.2, 0.2), (0.96, 0.02), (-0.1, -0.2)])
    up = poly([(-0.95, 0), (-0.2, 0.2), (0.96, 0.02), (-0.15, 0.03)])
    g = np.where(up > 0.5, 1.0, 0.5) * a
    return a * (np.exp(-((y - 0.03) / 0.02) ** 2) * 0.7 + up * 0.12), g, a


def bubble():
    a = 1 - ss(0.86, 0.9, r)
    rim = ss(0.55, 0.88, r) ** 2.2 * a
    hi = np.exp(-(((x + 0.38) / 0.16) ** 2 + ((y - 0.42) / 0.1) ** 2) * 1.6) + 0.5 * np.exp(-(((x - 0.4) / 0.1) ** 2 + ((y + 0.44) / 0.07) ** 2))
    g = rim * (0.75 + 0.25 * np.cos(th * 2)) + 0.07 * a
    return hi * a, g, np.clip(g + hi * a, 0, 1)


def spark():
    # (its head at the right, thinning out behind)
    u = (x + 1) / 2
    w = 0.1 + 0.42 * u ** 1.5
    g = np.exp(-(y / w) ** 2 * 5) * u ** 1.6 * (1 - ss(0.9, 1.0, u))
    c = np.exp(-(y / w) ** 2 * 30) * u ** 2.5 * (1 - ss(0.88, 0.98, u))
    return c, g, np.clip(g, 0, 1)


def shell():
    # a blast's front seen from outside: bright at the rim, streaming inward in ragged wisps
    q = np.clip(r / 0.94, 0, 1)
    f = q ** 9 * (1 - ss(0.985, 1.0, q))
    wis = fbm(th / math.tau * 24, r * 5, 24, 4, 3)
    g = f * (0.55 + 0.9 * wis) + q ** 3 * ss(0.5, 0.8, wis) * 0.22 * (1 - ss(0.985, 1.0, q))
    return f ** 3 * 0.7, g, np.clip(g, 0, 1)


def shock():
    # a ring tearing over the ground: a hard front, streaks dragged out behind it
    q = r / 0.96
    st = fbm(th / math.tau * 64, r * 1.6, 64, 3, 9)
    front = np.exp(-((q - 0.95) / 0.022) ** 2)
    tail = np.where(q < 0.95, np.exp(-(0.95 - q) * 6.5), 0) * ss(0.35, 0.75, st)
    g = (front + tail * 0.75) * (1 - ss(0.985, 1.0, q))
    return front * 0.7 * (1 - ss(0.985, 1.0, q)), g, np.clip(g, 0, 1)


def beam():
    g = np.exp(-(y * 2.1) ** 2) * (1 - ss(0.8, 1, np.abs(y)))
    return np.exp(-(y * 7.5) ** 2), g, g


def flare():
    k = np.exp(-np.abs(x) * 3.2) * (1 - ss(0.85, 1, np.abs(x)))
    g = np.exp(-(y / 0.07) ** 2) * k + np.exp(-(y / 0.26) ** 2) * np.exp(-np.abs(x) * 7) * 0.5
    return np.exp(-(y / 0.028) ** 2) * k, g, np.clip(g, 0, 1)


def flame():
    # one lick of flame, its root at the left
    u = (x + 1) / 2
    n0 = fbm(u * 5 + 3, y * 2.4 + 7, 0, 4, 21) - 0.5
    yy = y + n0 * 0.7 * u + 0.16 * np.sin(u * 7) * u
    w = 0.52 * np.sin(np.clip(u * 1.02, 0, 1) ** 0.62 * math.pi) ** 0.8 + 1e-3
    b = 1 - ss(0.3, 1.0, np.abs(yy) / w)
    g = b * (0.5 + 0.9 * (1 - u)) * ss(0, 0.06, u)
    return b ** 2.5 * (1 - ss(0.05, 0.62, u)), np.clip(g, 0, 1), np.clip(b, 0, 1)


def drop():
    # a throw of water: blobs run together into a sheet with fingers, beads flying off it
    f = np.zeros_like(r)
    for (cx, cy, R) in ((-0.25, -0.35, 0.3), (0.05, -0.12, 0.27), (0.2, 0.2, 0.2), (0.34, 0.46, 0.13), (-0.42, 0.02, 0.16), (-0.52, 0.32, 0.1), (0.38, -0.3, 0.15), (0.62, -0.18, 0.09), (0.42, 0.72, 0.07), (-0.62, 0.6, 0.065), (0.78, 0.1, 0.05), (-0.1, 0.62, 0.07), (-0.72, -0.5, 0.08), (0.1, -0.72, 0.07)):
        f += R * R / ((x - cx) ** 2 + (y - cy) ** 2 + 1e-4)
    f += (fbm(x * 4 + 9, y * 4 + 9, 0, 3, 33) - 0.5) * 0.5
    a = ss(0.96, 1.08, f)
    rim = a * (1 - ss(1.0, 1.9, f))
    gy, gx = np.gradient(np.minimum(f, 6))
    lit = np.clip(0.5 + (gy * 0.8 - gx * 0.5) * 7, 0, 1)
    g = a * (0.3 + 0.35 * lit + 0.55 * rim)
    return a * np.clip(lit * 1.6 - 1.05, 0, 1) * 0.9, np.clip(g, 0, 1), a * (0.62 + 0.38 * rim)


def hexa():
    u = np.abs(x)
    h = np.maximum(u * 0.866 + np.abs(y) * 0.5, np.abs(y))
    a = 1 - ss(0.84, 0.87, h)
    line = np.exp(-((h - 0.8) / 0.035) ** 2)
    return line * 0.5, (line + a * 0.16 + a * 0.1 * (y + 1)), np.clip(line + a * 0.25, 0, 1)


def crack():
    im = Image.new('L', (n, n))
    d = ImageDraw.Draw(im)
    def go(a, r0, r1, w, k):
        p = (math.cos(a) * r0, math.sin(a) * r0)
        q = r0
        while q < r1:
            q += 0.05
            a += rng.normal() * 0.11
            t = (math.cos(a) * q, math.sin(a) * q)
            ww = max(1, int(w * (1 - q) * n * 0.03))
            d.line([((p[0] + 1) / 2 * n, (1 - p[1]) / 2 * n), ((t[0] + 1) / 2 * n, (1 - t[1]) / 2 * n)], fill=255, width=ww)
            if k and rng.random() < 0.22:
                go(a + rng.choice([-1, 1]) * 0.5, q, min(r1, q + 0.35), w * 0.6, k - 1)
            p = t
    for i in range(11):
        go(i / 11 * math.tau + rng.normal() * 0.15, 0.06, 0.94, 1.0, 2)
    c = np.asarray(im) / 255.0
    g = np.asarray(im.filter(ImageFilter.GaussianBlur(n * 0.022))) / 255.0
    g = np.clip(c * 0.8 + g * 1.5 + np.exp(-r * r * 20) * 0.6, 0, 1) * edge
    return c * (1 - r) * edge, g, g


def nebula():
    f = fbm(x * 2.2 + 5, y * 2.2 + 5, 0, 5, 40)
    g = np.exp(-r * r * 2.6) * ss(0.32, 0.72, f) * edge
    return g ** 2 * 0.3, g, g


def swirl():
    a = th + np.log(r + 0.05) * 2.3
    arm = np.cos(a * 2) * 0.5 + 0.5
    f = fbm(np.cos(th) * r * 5 + 9, np.sin(th) * r * 5 + 9, 0, 4, 60)
    g = arm ** 2.2 * np.exp(-r * 1.7) * (0.35 + 1.1 * f) * edge * ss(0.02, 0.2, r) + np.exp(-r * r * 40)
    return np.exp(-r * r * 60) + g ** 3 * 0.4, np.clip(g, 0, 1), np.clip(g, 0, 1)


def disc():
    # an accretion disc: hot at its inner edge, streaked round and round
    f = fbm(r * 26, th / math.tau * 6 + 40, 0, 3, 70)
    k = ss(0.3, 0.36, r) * np.exp(-(r - 0.34) * 3.6) * edge
    g = k * (0.35 + 1.0 * f)
    return k ** 3 * 0.8, np.clip(g, 0, 1), np.clip(g, 0, 1)


def scale():
    # a wide petal of light with a bright edge, its root at the left
    u = (x + 1) / 2
    w = 0.92 * np.sin(np.clip(u, 0, 1) ** 0.75 * math.pi) ** 0.75 + 1e-3
    q = np.abs(y) / w
    a = (1 - ss(0.93, 1.0, q)) * (u > 0.01) * (1 - ss(0.96, 1, u))
    vein = np.exp(-(y / 0.02) ** 2) * 0.5 + 0.22 * np.exp(-((np.abs(y) % 0.2 - 0.1) / 0.025) ** 2) * u
    g = a * (0.22 + 0.5 * u ** 2 + 0.55 * ss(0.72, 0.95, q) + vein * 0.5)
    return a * (np.exp(-u * 5) * 0.12 + ss(0.86, 0.95, q) * 0.3), np.clip(g, 0, 1), np.clip(a * 0.8, 0, 1)


def ray():
    # a shaft of light, its root at the left, its far end gone
    u = (x + 1) / 2
    w = 0.16 + 0.78 * u
    g = np.exp(-(y / w) ** 2 * 3.4) * (1 - u) ** 1.35 * ss(0, 0.05, u) * (1 - ss(0.85, 1, np.abs(y)))
    return g ** 3 * 0.6, g, g


def spike():
    a = poly([(-1, 0.34), (0.98, 0.0), (-1, -0.34)])
    f1 = poly([(-1, 0.34), (0.98, 0.0), (-1, 0.08)])
    f3 = poly([(-1, -0.12), (0.98, 0.0), (-1, -0.34)])
    g = a * (0.62 + 0.38 * f1 - 0.3 * f3) * (0.8 + 0.3 * fbm(x * 6 + 9, y * 6 + 9, 0, 3, 80))
    return a * (f1 * 0.25 + ss(0.2, 1, x) * 0.4), np.clip(g, 0, 1), a


SHAPES = [glow, orb, ring, star, flake, pixel, petal, paper, coin, shard, bubble, spark, shell, shock, beam, flare, flame, drop, hexa, crack, nebula, swirl, disc, scale, ray, spike]
sheet = np.zeros((1024, 2048, 4))
for i, f in enumerate(SHAPES):
    ch = np.stack([*f(), Z], -1)
    ch = np.clip(ch.reshape(C, SS, C, SS, 4).mean((1, 3)), 0, 1)
    cx, cy = 1024 + (i % 8) * C, (i // 8) * C
    sheet[cy:cy + C, cx:cx + C] = np.stack([ch[..., 0], ch[..., 1], Z[:C, :C], ch[..., 2]], -1)

# the bolts: a jagged path with forks, drawn large and shrunk
for b in range(4):
    W, H = 1024 * 2, 128 * 2
    im = Image.new('L', (W, H))
    d = ImageDraw.Draw(im)
    def bolt(p, q, off, w, k):
        pts = [p, q]
        while max(abs(pts[i + 1][0] - pts[i][0]) for i in range(len(pts) - 1)) > 26:
            new = [pts[0]]
            for a, c in zip(pts, pts[1:]):
                new += [((a[0] + c[0]) / 2 + rng.normal() * off * 0.16, float(np.clip((a[1] + c[1]) / 2 + rng.normal() * off * 0.45, H * 0.2, H * 0.8))), c]
            pts = new
            off *= 0.56
        for i, (a, c) in enumerate(zip(pts, pts[1:])):
            d.line([a, c], fill=255, width=max(1, round(w * (1 - 0.35 * i / len(pts)))))
        if k:
            for _ in range(4 if k == 2 else 2):
                s = pts[int(rng.uniform(0.1, 0.8) * len(pts))]
                bolt(s, (s[0] + rng.uniform(120, 340), np.clip(s[1] + rng.choice([-1, 1]) * rng.uniform(30, 90), 14, H - 14)), 40, w * 0.5, k - 1)
    bolt((0, H / 2), (W, H / 2), 105, 8, 2)
    core = np.asarray(im.resize((1024, 128), Image.LANCZOS)) / 255.0
    g1 = np.asarray(im.filter(ImageFilter.GaussianBlur(5)).resize((1024, 128))) / 255.0
    g2 = np.asarray(im.filter(ImageFilter.GaussianBlur(18)).resize((1024, 128))) / 255.0
    g = np.clip(core * 0.7 + g1 * 1.1 + g2 * 1.5, 0, 1)
    yy = 512 + b * 128
    e = np.clip(np.minimum(np.arange(128), 127 - np.arange(128)) / 8, 0, 1)[:, None]
    sheet[yy:yy + 128, 1024:] = np.stack([core * e, g * e, core * 0, g * e], -1)

# the fireball: a ball of gas marched through a slice at a time. Its skin is pushed about by billowing
# noise that rolls outward, it is hot where the folds are deep, and it tears apart as it cools
N, Q = 170, 72
V = 64
vol = np.zeros((V, V, V))
for o, k in ((8, 1.0), (16, 0.5), (32, 0.26)):
    g = np.random.default_rng(o).random((o, o, o))
    c = np.arange(V) * o / V
    i = c.astype(int)
    f = c - i
    f = f * f * (3 - 2 * f)
    j = (i + 1) % o
    g = g[i] * (1 - f)[:, None, None] + g[j] * f[:, None, None]
    g = g[:, i] * (1 - f)[None, :, None] + g[:, j] * f[None, :, None]
    g = g[:, :, i] * (1 - f)[None, None] + g[:, :, j] * f[None, None]
    vol += np.abs(g * 2 - 1) * k          # (billows: rounded tops, sharp folds)
vol = (vol - vol.min()) / (vol.max() - vol.min())
at = lambda P, s, off: map_coordinates(vol, [(P[k] * s + off[k]) * V % V for k in range(3)], order=1, mode='grid-wrap')
lin = (np.arange(N) + 0.5) / N * 2 - 1
Y, X = np.meshgrid(-lin, lin, indexing='ij')
L = np.array([-0.45, 0.75, 0.48])
L /= np.linalg.norm(L)


def gas(P, t, R):
    q = [p / R for p in P]
    rad = np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2) + 1e-6
    # (sampled along the way out, so the folds roll outward and up)
    pull = 0.34 / (0.4 + rad)
    b = at([v * pull for v in q], 1.0, (0.62, 0.45 - t * 0.16, 0.13)) * 0.62 + at([v * pull for v in q], 2.3, (0.17, 0.8 - t * 0.3, 0.55)) * 0.38
    skin = 0.98 - rad + (b - 0.34) * (0.5 + 0.55 * t)
    tear = np.clip((t - 0.34) / 0.66, 0, 1)
    d = np.clip(skin * (6.5 - 4.2 * t) - tear * (1.25 * (1 - b) + 0.35 * tear), 0, 1)
    return d, b, rad


for i in range(36):
    t = i / 35
    R = 0.32 + 0.66 * (1 - (1 - t) ** 3)
    lit, fl, T = np.zeros((N, N)), np.zeros((N, N)), np.ones((N, N))
    for k in range(Q):
        z = 1 - (k + 0.5) / Q * 2
        P = [X, Y - 0.06 * t, np.full_like(X, z)]
        d, b, rad = gas(P, t, R)
        if d.max() <= 0:
            continue
        a = 1 - np.exp(-d * (17 - 9 * t) / Q * 2.6)
        sh = np.zeros((N, N))
        for h in (0.07, 0.17, 0.32):
            sh += gas([P[c] + L[c] * h for c in range(3)], t, R)[0]
        light = 0.16 + 0.95 * np.exp(-sh * 1.15)
        heat = np.clip(1.28 - t * 2.35 + (0.42 - b) * 1.5 * (0.6 + t) - rad * 0.28, 0, 1.2)
        lit += T * a * light
        fl += T * a * heat
        T *= 1 - a
    A = 1 - T
    e = np.clip(np.minimum(np.arange(N), N - 1 - np.arange(N)) / 9, 0, 1)
    e = np.minimum(e[:, None], e[None])
    k = np.maximum(A, 1e-3)
    cx, cy = (i % 6) * N, (i // 6) * N
    sheet[cy:cy + N, cx:cx + N] = np.stack([np.clip(lit / k, 0, 1), np.clip(fl / k, 0, 1), A * 0, A * e * (1 - max(0, t - 0.6) * 2.4)], -1)
# (alpha is kept from ever being nothing: a browser drops the colours under a clear pixel)
a = np.clip(sheet[..., 3], 0, 1) * (254 / 255) + 1 / 255
im = np.dstack([sheet[..., 0], sheet[..., 1], a])
Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype('uint8'), 'RGB').save(os.path.join(root, 'public/boost/fx.webp'), quality=88, method=6)
print('fx.webp', os.path.getsize(os.path.join(root, 'public/boost/fx.webp')))
