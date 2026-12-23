# Neon Miami's pictures: its signs (laid out as Neo Tokyo's are, see mapart.py) and the art painted on its
# deck and shown on its walls.
#   python3 tools/boost/miamiart.py <folder with the fonts>  ->  public/boost/{signs,road,leaves}_miami.webp
# Fonts (SIL Open Font License, or Apache for Yellowtail; github.com/google/fonts): Monoton, Pacifico, Limelight,
# Righteous, Yellowtail, Bungee, Lobster. Only the drawn letters ship, never the fonts.
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

FONTS = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'boost')
F = lambda n, s: ImageFont.truetype(os.path.join(FONTS, n + '.ttf'), int(s))
PINK, TURQ, GOLD, RED, LIME, VIO, WHT, ORG, BLU = '#ff3d9a', '#22f0dc', '#ffc53d', '#ff4a4a', '#9dff5a', '#b06aff', '#fff6f2', '#ff8a34', '#4a8dff'
INK = '#140614'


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
    """a palm standing at x, y (px, y down), h tall; line: drawn as a tube that wide, else a silhouette"""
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


def flamingo(d, x, y, h, fill=255, line=0, eye=0):
    """standing on one leg at x, y, facing left"""
    P = lambda a, b: (x + a * h, y - b * h)
    body = [P(*p) for p in bez([(-0.13, 0.5), (-0.2, 0.36), (0.06, 0.32), (0.3, 0.44)], 20)] + [P(*p) for p in bez([(0.3, 0.44), (0.2, 0.62), (0.0, 0.66), (-0.13, 0.5)], 20)]
    neck = [P(*p) for p in bez([(-0.1, 0.5), (-0.36, 0.52), (-0.02, 0.86), (-0.15, 0.99), (-0.27, 0.98), (-0.26, 0.86)], 40)]
    w = line or int(h * 0.05)
    if line:
        d.line(body + body[:1], fill=fill, width=line, joint='curve')
        d.line([P(*p) for p in bez([(-0.02, 0.52), (0.1, 0.42), (0.27, 0.45)], 14)], fill=fill, width=line)
    else:
        d.polygon(body, fill=fill)
        for a, b in neck[::2]:
            d.ellipse([a - w * 0.62, b - w * 0.62, a + w * 0.62, b + w * 0.62], fill=fill)
        a, b = neck[33]
        d.ellipse([a - w * 0.95, b - w * 0.8, a + w * 0.95, b + w * 0.8], fill=fill)
    d.line(neck, fill=fill, width=w, joint='curve')
    hx, hy = neck[-1]
    d.polygon([(hx - h * 0.03, hy - h * 0.03), (hx + h * 0.03, hy - h * 0.02), (hx + h * 0.02, hy + h * 0.05), (hx - h * 0.015, hy + h * 0.085), (hx - h * 0.03, hy + h * 0.03)], fill=fill)
    lw = line or max(2, int(h * 0.018))
    d.line([P(0.04, 0.36), P(0.02, 0.0)], fill=fill, width=lw)
    d.line([P(0.02, 0.005), P(-0.07, 0.0)], fill=fill, width=lw)
    d.line([P(0.1, 0.37), P(0.2, 0.2), P(0.03, 0.16)], fill=fill, width=lw, joint='curve')


def sun(d, x, y, r, fill=255, cut=0):
    d.ellipse([x - r, y - r, x + r, y + r], fill=fill)
    for k in range(7):
        t = k / 7
        yy = y + r * (-0.08 + 1.08 * t)
        d.rectangle([x - r - 2, yy, x + r + 2, yy + r * (0.028 + 0.072 * t)], fill=cut)


# ---------------------------------------------------------------- the signs: 2048 square
def neon(im, draw_fn, col, glow=10):
    m = Image.new('L', im.size, 0)
    draw_fn(ImageDraw.Draw(m))
    base = np.array(im).astype(np.float32) / 255
    c = np.array([int(col[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    core = np.array(m).astype(np.float32)[..., None] / 255
    g1 = np.array(m.filter(ImageFilter.GaussianBlur(glow))).astype(np.float32)[..., None] / 255
    g2 = np.array(m.filter(ImageFilter.GaussianBlur(glow * 3))).astype(np.float32)[..., None] / 255
    out = base + c * (g1 * 0.6 + g2 * 0.45)
    out = out * (1 - core) + (c * 0.74 + 0.26) * core
    return Image.fromarray((out.clip(0, 1) * 255).astype(np.uint8))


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


def upright(text, font, col, bg, style):
    im = Image.new('RGB', (256, 1024), bg)
    solid = style == 'solid'
    if solid:
        ImageDraw.Draw(im).rounded_rectangle([10, 10, 245, 1013], 60, fill=col)
    else:
        rim = {'turq': TURQ, 'pink': PINK, 'gold': GOLD}.get(style, col)
        im = neon(im, lambda d: d.rounded_rectangle([14, 14, 241, 1009], 100, outline=255, width=7), rim, 9)
        im = neon(im, lambda d: d.rounded_rectangle([30, 30, 225, 993], 84, outline=255, width=3), rim, 6)
    top = 210
    ic = {'sun': lambda d: sun(d, 128, 128, 62), 'palm': lambda d: palm(d, 112, 196, 118, line=7), 'bird': lambda d: flamingo(d, 128, 208, 160, line=6)}
    which = ('sun', 'palm', 'bird')[len(text) % 3]
    if not solid:
        im = neon(im, ic[which], {'sun': ORG, 'palm': LIME, 'bird': PINK}[which], 8)
    else:
        top = 60
    step = (1024 - top - 60) / len(text)
    fs = min(190, step * 1.02)
    f = F(font, fs)
    cap = f.getbbox('H')

    def letters(d, fill=255):
        for k, ch in enumerate(text):
            b = f.getbbox(ch)
            d.text((128 - (b[0] + b[2]) / 2, top + step * (k + 0.5) - (cap[1] + cap[3]) / 2), ch, font=f, fill=fill)
    if solid:
        letters(ImageDraw.Draw(im), INK)
        return im
    return neon(im, letters, col, 11)


def wide(text, font, col, bg, style, sub=None, icon=None):
    im = Image.new('RGB', (512, 256), bg)
    W = 430 if not icon else 330
    cx = 256 if not icon else 300
    f, b = fit(font, text, W, 120 if sub else 170)
    cy = 104 if sub else 128
    if style == 'solid':
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([8, 8, 503, 247], 40, fill=col)
        put(d, text, f, b, cx, cy, INK)
        if sub:
            sf, sb = fit('righteous', sub, 400, 34)
            put(d, sub, sf, sb, cx, 210, INK)
        if icon:
            {'palm': lambda: palm(d, 62, 226, 170, INK), 'bird': lambda: flamingo(d, 86, 232, 205, INK), 'sun': lambda: sun(d, 80, 130, 56, INK, col)}[icon]()
        return im
    rim = {'turq': TURQ, 'pink': PINK, 'gold': GOLD}.get(style, col)
    im = neon(im, lambda d: d.rounded_rectangle([12, 12, 499, 243], 50, outline=255, width=6), rim, 8)
    if icon:
        im = neon(im, {'palm': lambda d: palm(d, 74, 216, 150, line=6), 'bird': lambda d: flamingo(d, 92, 224, 184, line=6), 'sun': lambda d: sun(d, 84, 122, 52)}[icon], {'palm': LIME, 'bird': PINK, 'sun': ORG}[icon], 8)
    im = neon(im, lambda d: put(d, text, f, b, cx, cy), col, 9)
    if sub:
        sf, sb = fit('righteous', sub, 340, 30)
        im = neon(im, lambda d: put(d, sub, sf, sb, cx, 206), WHT, 6)
    return im


sheet = Image.new('RGB', (2048, 2048), '#05050c')
UP = [('OCEAN', 'limelight', TURQ, '#03121a', 'pink'), ('HOTEL', 'righteous', PINK, '#1a0414', 'turq'), ('PALMS', 'limelight', LIME, '#04140c', 'pink'), ('DISCO', 'bungee', GOLD, '#1c0c03', 'solid'),
      ('TROPIC', 'righteous', ORG, '#1c0a04', 'gold'), ('SUNSET', 'limelight', PINK, '#180420', 'gold'), ('CORAL', 'limelight', RED, '#1a0508', 'turq'), ('MOTEL', 'bungee', TURQ, '#031414', 'solid')]
for k, a in enumerate(UP):
    sheet.paste(upright(*a), (k * 256, 0))
WD = [('BOOST', 'monoton', ORG, '#180a02', 'neon'), ('Flamingo', 'lobster', PINK, '#f8eee8', 'solid', None, 'bird'), ('Miami Nights', 'yellowtail', PINK, '#160414', 'turq'), ('Paradise', 'pacifico', TURQ, '#03121a', 'pink', None, 'palm'),
      ('ARCADE', 'bungee', LIME, '#04140a', 'solid', 'OPEN ALL NIGHT'), ('Ocean Avenue', 'yellowtail', GOLD, '#150c02', 'pink'), ('CAFÉ', 'limelight', ORG, '#160a04', 'gold', 'CUBANO', 'sun'), ('SURF CLUB', 'righteous', BLU, '#030a1c', 'solid', None),
      ('BOOSTBALL', 'monoton', TURQ, '#040a1c', 'pink'), ('Blue Marlin', 'lobster', BLU, '#020818', 'neon', 'SEAFOOD'), ('Hot Mango', 'lobster', ORG, '#180802', 'neon', 'DANCE HALL'), ('MIAMI', 'monoton', PINK, '#160414', 'turq'),
      ('Starlite', 'pacifico', VIO, '#0c0420', 'gold', 'DRIVE IN'), ('GOAL', 'monoton', RED, '#180404', 'neon'), ('Pink Palms', 'pacifico', PINK, '#04120c', 'neon', None, 'palm'), ('TURBO', 'bungee', WHT, '#c2207a', 'neon', 'CAR WASH')]
for k, a in enumerate(WD):
    sheet.paste(wide(*a), ((k % 4) * 512, 1024 + (k // 4) * 256))
sheet.save(os.path.join(OUT, 'signs_miami.webp'), quality=88, method=6)

# ---------------------------------------------------------------- distance fields, 256 x 512 a picture
# red: the mural on the deck (a striped sun, two palms across it, the sea); green: a palm; blue: a flamingo
S = 4
W, H = 256 * S, 512 * S


def field(fn):
    im = Image.new('L', (W, H), 0)
    fn(ImageDraw.Draw(im))
    m = np.array(im) > 127
    d = ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)
    d = d.reshape(H // S, S, W // S, S).mean((1, 3)) / S
    return (np.clip(d / 20 * 0.5 + 0.5, 0, 1) * 255).astype(np.uint8)


def mural(d):
    cx, cy, r = W / 2, H * 0.4, W * 0.45
    sun(d, cx, cy, r)
    # (the palms stand in front: a dark gap round each, then the tree)
    for x, h, ln in ((W * 0.36, H * 0.56, 0.03), (W * 0.7, H * 0.4, 0.05)):
        base = H * 0.83
        t = Image.new('L', (W, H), 0)
        palm(ImageDraw.Draw(t), x, base, h, lean=ln)
        gap = Image.fromarray(((ndimage.distance_transform_edt(np.array(t) < 128) < 5 * S) * 255).astype(np.uint8))
        d.bitmap((0, 0), gap, fill=0)
        d.bitmap((0, 0), t, fill=255)
    for k in range(4):
        y = H * (0.85 + k * 0.035)
        w = W * (0.46 - k * 0.085)
        d.line([(cx + (q / 40 * 2 - 1) * w, y + math.sin(q / 40 * math.tau * 3 + k) * 5 * S) for q in range(41)], fill=255, width=6 * S)


im = np.stack([field(mural), field(lambda d: palm(d, W * 0.48, H * 0.985, H * 0.56, lean=0.04)), field(lambda d: flamingo(d, W * 0.52, H * 0.985, H * 0.86))], -1)
Image.fromarray(im).save(os.path.join(OUT, 'road_miami.webp'), quality=92, method=6)
for n in ('signs_miami', 'road_miami'):
    print(n, os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')

# ---------------------------------------------------------------- the leaves (laid out as leaves.webp is): a palm's frond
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
at = Image.new('RGBA', (1024, 1024), (180, 200, 130, 0))
at.paste(Image.fromarray(np.concatenate([rgb, a * 255], -1).clip(0, 255).astype(np.uint8), 'RGBA'), (0, 0))
at.save(os.path.join(OUT, 'leaves_miami.webp'), quality=84, method=6, exact=True)
print('leaves_miami', os.path.getsize(os.path.join(OUT, 'leaves_miami.webp')) // 1024, 'KB')
