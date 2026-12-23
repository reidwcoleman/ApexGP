# Miami Keys' pictures: its painted signs (laid out as Neo Tokyo's are, see mapart.py), the silhouettes on the boards
# round its goals, and its leaves.
#   python3 tools/boost/miamiart.py <folder with the fonts>  ->  public/boost/{signs,road,leaves}_miami.webp
# Fonts (SIL Open Font License, or Apache for Yellowtail; github.com/google/fonts): Pacifico, Righteous, Yellowtail,
# Bungee, Lobster. Only the drawn letters ship, never the fonts.
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

FONTS = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'boost')
F = lambda n, s: ImageFont.truetype(os.path.join(FONTS, n + '.ttf'), int(s))
CREAM, TEAL, CORAL, SUN, NAVY, INK = '#f6ecd6', '#1f9a96', '#ee6a4c', '#f6b93a', '#17405e', '#21303a'


def bez(p, n=40):
    """a curve through its handles (any number of them)"""
    out = []
    for k in range(n + 1):
        t, q = k / n, [np.array(a, float) for a in p]
        while len(q) > 1:
            q = [a * (1 - t) + b * t for a, b in zip(q, q[1:])]
        out.append(tuple(q[0]))
    return out


def palm(d, x, y, h, fill=255, lean=0.12, line=0):
    """a palm standing at x, y (px, y down), h tall; a silhouette, or a line that wide"""
    top = (x + lean * h, y - h)
    tr = bez([(x, y), (x + lean * h * 0.1, y - h * 0.5), top], 24)
    if line:
        d.line(tr, fill=fill, width=line, joint='curve')
    else:
        for k, (a, b) in enumerate(zip(tr, tr[1:])):
            d.line([a, b], fill=fill, width=max(2, int(h * (0.075 - 0.035 * k / 24))))
    # (each frond arches up and out and hangs over; as a silhouette, a crescent with a ragged under edge)
    for k, deg in enumerate((-178, -152, -128, -104, -76, -50, -26, -2)):
        a = math.radians(deg)
        L = h * (0.4 + 0.04 * math.sin(k * 2.3))
        up = abs(math.sin(a))
        c = (top[0] + math.cos(a) * L * 0.55, top[1] - L * (0.22 + 0.5 * up))
        e = (top[0] + math.cos(a) * L * (0.95 + 0.25 * up) + (k - 3.5) * L * 0.05, top[1] + L * (0.42 - 0.42 * up))
        rib = bez([top, c, e], 28)
        if line:
            d.line(rib, fill=fill, width=line, joint='curve')
            continue
        low = []
        for j, (px, py) in enumerate(rib):
            t = j / 28
            w = L * 0.2 * math.sin(math.pi * min(1, t * 0.9 + 0.06)) ** 0.8
            low.append((px - math.cos(a) * w * 0.25 * (j % 2), py + w * (1.0 if j % 2 else 0.35)))
        d.polygon(rib + low[::-1], fill=fill)


def fit(font, text, w, h):
    s = 420
    while s > 10:
        f = F(font, s)
        b = f.getbbox(text)
        if b[2] - b[0] <= w and b[3] - b[1] <= h:
            return f, b
        s -= 4


def put(d, text, f, b, cx, cy, fill=255):
    d.text((cx - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2), text, font=f, fill=fill)


def marlin(d, cx, cy, L, turn, fill=255, inner=None):
    """L long, its nose turned `turn` degrees up from the right; inner: its belly and eye instead"""
    c, q = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    P = lambda u, v: (cx + (u * c - v * q) * L, cy - (u * q + v * c) * L)
    top = bez([(0.24, 0.012), (0.16, 0.05), (0.02, 0.098), (-0.2, 0.066), (-0.4, 0.014)], 40)
    bot = bez([(-0.4, -0.014), (-0.18, -0.05), (0.02, -0.09), (0.17, -0.045), (0.24, -0.012)], 40)
    if inner:
        mid = bez([(0.24, -0.004), (0.1, -0.03), (-0.1, -0.02), (-0.4, -0.004)], 30)
        d.polygon([P(*p) for p in bot + mid], fill=fill)
        x, y = P(0.165, 0.022)
        r = L * 0.011
        d.ellipse([x - r, y - r, x + r, y + r], fill=fill)
        return
    d.polygon([P(*p) for p in top + bot], fill=fill)
    d.polygon([P(0.22, 0.014), P(0.5, 0.004), P(0.22, -0.012)], fill=fill)
    sail = [(0.15, 0.03), (0.1, 0.15), (0.075, 0.165), (0.055, 0.12), (0.0, 0.085), (-0.1, 0.075), (-0.2, 0.06), (-0.27, 0.025)]
    d.polygon([P(*p) for p in sail], fill=fill)
    for v in (1, -1):
        d.polygon([P(*p) for p in [(-0.37, 0.0)] + bez([(-0.38, 0.02 * v), (-0.44, 0.08 * v), (-0.5, 0.21 * v)], 10) + bez([(-0.5, 0.21 * v), (-0.45, 0.06 * v), (-0.43, 0.0)], 10)], fill=fill)
    d.polygon([P(0.13, -0.03), P(0.0, -0.13), P(0.07, -0.04)], fill=fill)
    d.polygon([P(-0.2, -0.03), P(-0.29, -0.085), P(-0.27, -0.02)], fill=fill)


# ---------------------------------------------------------------- the signs: 2048 square, painted
def worn(im, seed, k=0.5):
    """sun and salt: the paint thinned in patches and along the grain"""
    r = np.random.default_rng(seed)
    w, h = im.size
    n = ndimage.gaussian_filter(r.random((h, w)), 9) * 9 + ndimage.gaussian_filter(r.random((h, w)), (0.8, 9)) * 2.2
    n = (n - n.mean()) / n.std()
    a = np.clip((n - 1.35) * 0.9, 0, 1)[..., None] * k
    x = np.array(im).astype(np.float32)
    x = x * (1 - a) + np.array([196, 178, 150], np.float32) * a
    return Image.fromarray((x * (0.97 + 0.03 * np.clip(n, -1, 1)[..., None])).clip(0, 255).astype(np.uint8))


def words(im, text, font, w, h, cx, cy, fill, shade=None):
    f, b = fit(font, text, w, h)
    d = ImageDraw.Draw(im)
    if shade:
        for k in range(1, 6):
            put(d, text, f, b, cx + k, cy + k, shade)
    put(d, text, f, b, cx, cy, fill)


def board(bg, edge, inner=None):
    im = Image.new('RGB', (512, 256), edge)
    d = ImageDraw.Draw(im)
    d.rectangle([12, 12, 499, 243], fill=bg)
    if inner:
        d.rectangle([22, 22, 489, 233], outline=inner, width=4)
    return im


def cell(k, im):
    k -= 8
    sheet.paste(im, ((k % 4) * 512, 1024 + (k // 4) * 256))


sheet = Image.new('RGB', (2048, 2048), CREAM)
# the motel's upright
im = Image.new('RGB', (256, 1024), CORAL)
d = ImageDraw.Draw(im)
d.rectangle([14, 14, 241, 1009], outline=CREAM, width=8)
for k, ch in enumerate('MOTEL'):
    d.ellipse([44, 46 + k * 188, 212, 214 + k * 188], fill=CREAM)
    f = F('bungee', 140)
    b = f.getbbox(ch)
    d.text((128 - (b[0] + b[2]) / 2, 130 + k * 188 - (b[1] + b[3]) / 2), ch, font=f, fill=TEAL)
sheet.paste(worn(im, 1), (0, 0))
# the beach bar
im = board('#8a5a34', '#5b3a22')
words(im, 'The Tipsy', 'yellowtail', 300, 64, 250, 62, SUN, '#3c2413')
words(im, 'PELICAN', 'bungee', 420, 84, 256, 140, CREAM, '#3c2413')
words(im, 'COLD DRINKS  WARM WATER', 'righteous', 420, 28, 256, 212, SUN)
cell(8, worn(im, 2, 0.35))
im = board(CREAM, CORAL, CORAL)
words(im, 'BAIT & ICE', 'bungee', 420, 84, 256, 96, NAVY, '#d9c7a0')
marlin(ImageDraw.Draw(im), 262, 186, 300, 6, CORAL)
cell(9, worn(im, 3))
im = board(TEAL, CREAM)
words(im, 'Coral Cove', 'pacifico', 420, 116, 256, 104, CREAM, '#0f5f5c')
words(im, 'POOL   TV   VACANCY', 'righteous', 400, 34, 256, 206, SUN)
cell(13, worn(im, 4))
im = board(NAVY, CREAM, SUN)
words(im, 'BOAT YARD', 'bungee', 430, 86, 256, 104, CREAM, '#0a2233')
words(im, 'HAUL OUT  REPAIRS  PAINT', 'righteous', 400, 32, 256, 194, SUN)
cell(14, worn(im, 5))
# the plane's banner: drawn wide, squeezed into its cell, which the model stretches again
b_ = Image.new('RGB', (740, 256), CREAM)
d = ImageDraw.Draw(b_)
d.rectangle([0, 0, 26, 256], fill=CORAL)
d.rectangle([714, 0, 740, 256], fill=CORAL)
words(b_, 'BOOSTBALL', 'bungee', 640, 130, 370, 128, CORAL, '#e3cfa4')
cell(16, b_.resize((512, 256), Image.LANCZOS))
im = Image.new('RGB', (512, 256), '#46b4b0')
words(im, 'Miami Keys', 'pacifico', 410, 150, 256, 126, CREAM, '#1c6f6c')
cell(19, im)
sheet.save(os.path.join(OUT, 'signs_miami.webp'), quality=86, method=6)

# ---------------------------------------------------------------- distance fields, 256 x 512 a picture
# red: a marlin, nose up; green: a palm; blue: the marlin's belly and eye
S = 4
W, H = 256 * S, 512 * S


def field(fn):
    im = Image.new('L', (W, H), 0)
    fn(ImageDraw.Draw(im))
    m = np.array(im) > 127
    d = ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)
    d = d.reshape(H // S, S, W // S, S).mean((1, 3)) / S
    return (np.clip(d / 20 * 0.5 + 0.5, 0, 1) * 255).astype(np.uint8)


M = (W * 0.5, H * 0.5, H * 0.94, 90)
im = np.stack([field(lambda d: marlin(d, *M)), field(lambda d: palm(d, W * 0.43, H * 1.0, H * 0.7 * 0.78, lean=0.12)), field(lambda d: marlin(d, *M, inner=1))], -1)
Image.fromarray(im).save(os.path.join(OUT, 'road_miami.webp'), quality=92, method=6)
for n in ('signs_miami', 'road_miami'):
    print(n, os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')

# ---------------------------------------------------------------- the leaves (laid out as leaves.webp is): a palm's frond where the
# broadleaf spray is, that spray where the poplar's is, the blossom and the hedge as they are
S = 4
im = Image.new('RGBA', (512 * S, 512 * S), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
for j in range(46):
    # (its rib along the middle, its root at the left; leaflets swept toward the tip, longest a third of the way out)
    t = j / 45
    x = 14 + t * 452
    L = 246 * math.sin(math.pi * min(1, 0.16 + t * 0.8)) ** 0.75
    for s in (-1, 1):
        a = math.radians(66 - 40 * t)
        ex, ey = x + math.cos(a) * L * 0.72, 256 + s * math.sin(a) * L
        nx, ny = -math.sin(a) * s, math.cos(a)
        w = 5.6
        g = 0.78 + 0.22 * ((j * 7 + (s > 0) * 3) % 5) / 4
        mx, my = x + (ex - x) * 0.42, 256 + (ey - 256) * 0.42
        P = [(x - w * 0.7, 256), (mx - abs(nx) * w, my + ny * w * s), (ex, ey), (mx + abs(nx) * w, my - ny * w * s), (x + w * 0.7, 256)]
        d.polygon([(a_ * S, b_ * S) for a_, b_ in P], fill=(int(205 * g), int(236 * g), int(150 * g), 255))
d.polygon([(4 * S, 249 * S), (4 * S, 263 * S), (500 * S, 257 * S), (500 * S, 255 * S)], fill=(226, 214, 150, 255))
cell = np.array(im.resize((512, 512), Image.LANCZOS)).astype(np.float32)
a = cell[..., 3:4] / 255
idx = ndimage.distance_transform_edt(a[..., 0] < 0.6, return_distances=False, return_indices=True)
rgb = cell[..., :3][idx[0], idx[1]]
at = Image.open(os.path.join(OUT, 'leaves.webp')).convert('RGBA')
at.paste(at.crop((0, 0, 512, 512)), (512, 0))
at.paste(Image.fromarray(np.concatenate([rgb, a * 255], -1).clip(0, 255).astype(np.uint8), 'RGBA'), (0, 0))
at.save(os.path.join(OUT, 'leaves_miami.webp'), quality=84, method=6, exact=True)
print('leaves_miami', os.path.getsize(os.path.join(OUT, 'leaves_miami.webp')) // 1024, 'KB')
