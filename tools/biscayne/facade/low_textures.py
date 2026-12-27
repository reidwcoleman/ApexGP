"""Three more facade layers, all drawn here (own work, no pictures used): a16/n16 rough hand-thrown plaster (Spanish houses), a17/n17 glass blocks, a18/n18 cast reliefs of the thirties
(frieze of scrolls, fountain, sunrise, cast vent, chevrons; their places: RELIEF in src/biscayne/build/low_kit.ts).   venv/bin/python tools/biscayne/facade/low_textures.py ; afterwards tools/biscayne/first.py"""
import math, os, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
O = 'public/biscayne/facade/'; R = np.random.default_rng(11)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
def save(k, c, nx, ny, r, q=80):
    c = np.clip(c / c.mean() * .5, .01, 1); im = Image.fromarray((np.clip(srgb(c), 0, 1) * 255).round().astype('u1')); im.save(f'{O}a{k}.webp', quality=q, method=6)
    n = np.stack([nx, ny, r], 2); im = Image.fromarray((np.clip(n, 0, 1) * 255).round().astype('u1')).resize((512, 512), Image.LANCZOS); im.save(f'{O}n{k}.webp', quality=90, method=6); print(k, os.path.getsize(f'{O}a{k}.webp') // 1000, os.path.getsize(f'{O}n{k}.webp') // 1000, 'kB')
def normals(h, m, up=1):  # h in metres, m = metres of the whole picture; up=1: rows go up the wall
    s = h.shape[0] / m; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s / 2 * up; l = np.sqrt(gx * gx + gy * gy + 1); return .5 - gx / l * .5, .5 - gy / l * .5
def noise(n, s, seed):
    g = np.random.default_rng(seed).normal(size=(n, n)); a = gaussian_filter(g, s, mode='wrap'); return a / a.std()
N = 1024
# 16: thrown and roughly smoothed plaster: flat lumps with ragged edges, hollows between them, a trowel's drag across
wx, wy = noise(N, 14, 1) * 9, noise(N, 14, 2) * 9; yy, xx = np.mgrid[0:N, 0:N].astype('f8')
warp = lambda a: map_coordinates(a, [(yy + wy) % N, (xx + wx) % N], order=1, mode='wrap')
a = warp(noise(N, 11, 3)); b = warp(noise(N, 5, 4)); drag = gaussian_filter(np.random.default_rng(5).normal(size=(N, N)), (1.2, 16), mode='wrap'); drag /= drag.std()
h = np.tanh(a * 1.5) * .55 + np.tanh(b * 1.7) * .22 + drag * .05 + noise(N, 1.3, 6) * .035; h *= .0042; nx, ny = normals(h, 2.4)
ao = np.clip((h - gaussian_filter(h, 16, mode='wrap')) / .0042, -1, 1); c = 1 + ao * .22 + noise(N, 2, 7) * .015; c = c[..., None] * (1 + np.stack([ao * .01, ao * 0, -ao * .012], 2)); save(16, c, nx, ny, np.full((N, N), .88) - ao * .05)
# 17: glass blocks, 4 x 4 in .8 m: hollow, so a bright rim, a darker heart that shows the room bent, waves in the glass
u, v = (xx / N * 4) % 1, (yy / N * 4) % 1; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); idx = (yy / N * 4).astype(int) * 4 + (xx / N * 4).astype(int); rnd = R.random(16)[idx]; r2 = R.random(16)[idx]
glass = 1 / (1 + np.exp(-(e - .035) / .006)); rim = np.exp(-((e - .075) / .022) ** 2); inner = np.clip((e - .11) / .05, 0, 1); wave = np.sin(u * 19 + r2 * 9) * np.sin(v * 17 + rnd * 7)
lum = .30 + rim * .62 + inner * (.02 + .17 * v + .11 * (rnd - .5) + .06 * wave); col = np.stack([lum * .80, lum * 1.0, lum * .97], 2); joint = np.stack([.78 + 0 * u, .77 + 0 * u, .73 + 0 * u], 2); c = col * glass[..., None] + joint * (1 - glass[..., None])
h = glass * .006 + np.clip(e / .12, 0, 1) ** .5 * .004 * glass + wave * .0007 * inner; h = gaussian_filter(h, 1.5, mode='wrap'); nx, ny = normals(h, .8); save(17, c, nx, ny, .8 * (1 - glass) + glass * .10, 78)
# 18: reliefs. drawn twice as large as they are kept; the pictures stand upright (row 0 = top)
S = 2048; im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
def spiral(cx, cy, r, turns, a0, w, sg=1, v=255):
    p = [(cx + math.cos(a0 + sg * t * turns * 6.283) * r * (1 - t) ** .8, cy + math.sin(a0 + sg * t * turns * 6.283) * r * (1 - t) ** .8) for t in np.linspace(0, 1, 90)]
    for i in range(89): d.line([p[i], p[i + 1]], fill=v, width=max(3, int(w * (1 - i / 120))))
# frieze 0..1 x 0..1/4, repeats sideways: rolling scrolls over a fan
d.rectangle((0, 14, S, 30), fill=210); d.rectangle((0, 482, S, 498), fill=210)
for i in range(4):
    x = 256 + i * 512; spiral(x - 70, 250, 165, 1.7, 2.4, 26); spiral(x + 170, 330, 92, 1.4, -.6, 20, -1)
    for k in range(7): a = math.pi + .15 + k * .42; d.line([(x + 60 + math.cos(a) * 40, 470 + math.sin(a) * 40), (x + 60 + math.cos(a) * 118, 470 + math.sin(a) * 118)], fill=235, width=20)
    d.arc((x + 60 - 138, 470 - 138, x + 60 + 138, 470 + 138), 180, 360, fill=255, width=14); d.ellipse((x + 200, 78, x + 250, 128), fill=230)
# fountain 0..1/2 x 1/4..3/4
def cell(x0, y0, w, h): d.rectangle((x0 + 12, y0 + 12, x0 + w - 12, y0 + h - 12), outline=150, width=16)
cell(0, 512, 1024, 1024); cx = 512; by = 1440
for k in range(-4, 5):
    if k == 0: d.line([(cx, by - 40), (cx, 640)], fill=255, width=30); continue
    s = 1 if k > 0 else -1; q = abs(k); top = 640 + q * 70; W = q * 92; p = []
    for t in np.linspace(0, 1, 60): p.append((cx + s * (W * (1 - math.cos(t * math.pi)) / 2 + q * 10), by - 40 - math.sin(t * math.pi * .78) / math.sin(math.pi * .5) * (by - 40 - top)))
    d.line(p, fill=250 - q * 16, width=26, joint='curve'); ex, ey = p[-1]; spiral(ex + s * 20, ey, 34, 1.1, math.pi if s > 0 else 0, 14, s)
for k in range(3): d.rounded_rectangle((cx - 150 - k * 70, by - 30 + k * 34, cx + 150 + k * 70, by - 6 + k * 34), 8, fill=200 + k * 20)
# sunrise with palms and birds 1/2..1 x 1/4..3/4
cell(1024, 512, 1024, 1024); cx = 1536; cy = 1290
for k in range(13):
    a = math.pi + k * math.pi / 12; r1 = 430 if k % 2 == 0 else 360; q = .055; d.polygon([(cx + math.cos(a - q * .5) * 175, cy + math.sin(a - q * .5) * 175), (cx + math.cos(a + q * .5) * 175, cy + math.sin(a + q * .5) * 175), (cx + math.cos(a + q) * r1, cy + math.sin(a + q) * r1), (cx + math.cos(a - q) * r1, cy + math.sin(a - q) * r1)], fill=205)
d.pieslice((cx - 150, cy - 150, cx + 150, cy + 150), 180, 360, fill=245)
for k in range(4): y = cy + 24 + k * 44; d.line([(1064 + i, y + 11 * math.sin(i / 38 + k)) for i in range(0, 944, 6)], fill=235, width=20)
for s in (-1, 1):
    x = cx + s * 350; d.line([(x + s * 30 * (1 - t) ** 2, cy + 10 - t * 420) for t in np.linspace(0, 1, 20)], fill=255, width=28)
    for k in range(7): a = -math.pi / 2 + (k - 3) * .62; d.line([(x + math.cos(a) * 150 * t, cy - 410 + math.sin(a) * 110 * t + 90 * t * t) for t in np.linspace(0, 1, 14)], fill=250, width=24)
# chevrons 1/2..1 x 3/4..1
for k in range(-2, 14):
    x = 1024 + k * 96; d.line([(x, 2040), (x + 128, 1792), (x, 1544)], fill=230 if k % 3 else 255, width=38)
# cast vent 0..1/2 x 3/4..1 : deep holes between bars
d.rectangle((0, 1536, 1023, 2047), fill=170)
for i in range(6):
    for j in range(3): x, y = 30 + i * 162, 1562 + j * 156; d.rounded_rectangle((x, y, x + 140, y + 136), 10, fill=0); d.ellipse((x + 34, y + 32, x + 106, y + 104), fill=170); d.ellipse((x + 52, y + 50, x + 88, y + 86), fill=0); d.line((x, y + 68, x + 34, y + 68), fill=170, width=20); d.line((x + 106, y + 68, x + 140, y + 68), fill=170, width=20); d.line((x + 70, y, x + 70, y + 32), fill=170, width=20); d.line((x + 70, y + 104, x + 70, y + 136), fill=170, width=20)
d.rectangle((0, 1530, S, 1541), fill=0)
im.paste(0, (1000, 1541, 1024, 2048)); dep = np.asarray(im, 'f8') / 255; soft = gaussian_filter(dep, 3.2); round_ = gaussian_filter(dep, 9); h = (soft * .55 + round_ * .45); h = np.asarray(Image.fromarray(h.astype('f4')).resize((N, N), Image.BOX), 'f8')
nx, ny = normals(h * .016, 1.0, -1); shade = np.clip(h - gaussian_filter(h, 9), -1, 1); vent = np.zeros((N, N)); vent[768:, :512] = 1 - np.clip(h[768:, :512] * 2.2, 0, 1)
c = 1 + shade * .9 - .10 * (1 - h) ; c = c * (1 - .86 * vent) + noise(N, 2, 9) * .012; save(18, np.repeat(np.clip(c, .03, 2)[..., None], 3, 2), nx, ny, np.full((N, N), .85), 84)
