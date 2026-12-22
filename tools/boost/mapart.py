# Boostball's map textures: the leaf sprays, Neo Tokyo's signs and the lettering painted on its deck.
#   python3 tools/boost/mapart.py <folder with the fonts>  ->  public/boost/{leaves,signs,road}.webp
# Fonts (all SIL Open Font License, from github.com/google/fonts): Dela Gothic One (dela.ttf),
# RocknRoll One (rock.ttf), Reggae One (reggae.ttf), DotGothic16 (dot.ttf), Train One (train.ttf).
# Only the drawn letters ship, never the fonts.
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

FONTS = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'boost')
F = lambda n, s: ImageFont.truetype(os.path.join(FONTS, n + '.ttf'), s)


# ---------------------------------------------------------------- leaves: 2 x 2 cells of 512
# (0,0) a broadleaf spray, (1,0) a poplar's upswept spray, (0,1) cherry blossom, (1,1) a hedge's face
def leaf(d, x, y, a, L, W, col, S):
    pts = []
    n = 9
    for s in (1, -1):
        rng = range(n + 1) if s == 1 else range(n, -1, -1)
        for k in rng:
            t = k / n
            w = W * math.sin(math.pi * t ** 0.8) * s
            px, py = t * L, w
            pts.append(((x + px * math.cos(a) - py * math.sin(a)) * S, (y + px * math.sin(a) + py * math.cos(a)) * S))
    d.polygon(pts, fill=col)
    d.line([(x * S, y * S), ((x + L * 0.92 * math.cos(a)) * S, (y + L * 0.92 * math.sin(a)) * S)], fill=tuple(int(c * 0.82) for c in col[:3]) + (255,), width=S)


def spray(kind, S=3):
    r = random.Random(kind * 7 + 5)
    im = Image.new('RGBA', (512 * S, 512 * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if kind in (0, 1, 3):
        n = {0: 230, 1: 210, 3: 520}[kind]
        items = []
        for _ in range(n):
            if kind == 0:
                a, q = r.random() * 6.283, math.sqrt(r.random())
                x, y = 256 + math.cos(a) * q * 190, 256 + math.sin(a) * q * 180
                ang = math.atan2(y - 256, x - 256) + r.uniform(-0.9, 0.9)
                L, W = r.uniform(42, 66), r.uniform(12, 18)
            elif kind == 1:
                # an upswept plume, pointed at the top
                t = r.random() ** 0.8
                w = 150 * (1 - t) ** 0.7 * min(1, 0.35 + t * 4)
                x, y = 256 + r.uniform(-w, w), 470 - t * 410
                ang = -math.pi / 2 + (x - 256) / 260 + r.uniform(-0.8, 0.8)
                L, W = r.uniform(32, 50), r.uniform(11, 16)
            else:
                x, y = r.uniform(-10, 522), r.uniform(-10, 522)
                ang = r.random() * 6.283
                L, W = r.uniform(34, 52), r.uniform(11, 16)
            items.append((r.random(), x, y, ang, L, W))
        items.sort()
        for depth, x, y, ang, L, W in items:
            # (deeper leaves darker: the spray shades itself)
            g = 0.5 + 0.5 * depth
            v = r.uniform(0.88, 1.08) * g
            c = (min(255, int(218 * v * r.uniform(0.86, 1.1))), min(255, int(232 * v)), min(255, int(170 * v * r.uniform(0.8, 1.1))), 255)
            leaf(d, x - math.cos(ang) * L / 2, y - math.sin(ang) * L / 2, ang, L, W, c, S)
    else:
        # cherry blossom: five-petalled flowers massed in a ball
        items = []
        for _ in range(170):
            a, q = r.random() * 6.283, math.sqrt(r.random())
            items.append((r.random(), 256 + math.cos(a) * q * 200, 256 + math.sin(a) * q * 190))
        items.sort()
        for depth, x, y in items:
            v = 0.62 + 0.38 * depth
            R = r.uniform(19, 28)
            a0 = r.random() * 6.283
            for k in range(5):
                a = a0 + k * 1.2566
                px, py = x + math.cos(a) * R * 0.6, y + math.sin(a) * R * 0.6
                pr = R * 0.5
                d.ellipse([(px - pr) * S, (py - pr) * S, (px + pr) * S, (py + pr) * S], fill=(int(255 * v), int(r.uniform(196, 226) * v), int(r.uniform(216, 240) * v), 255))
            d.ellipse([(x - R * 0.2) * S, (y - R * 0.2) * S, (x + R * 0.2) * S, (y + R * 0.2) * S], fill=(int(235 * v), int(110 * v), int(150 * v), 255))
    return im.resize((512, 512), Image.LANCZOS)


atlas = Image.new('RGBA', (1024, 1024))
for k in range(4):
    cell = np.array(spray(k)).astype(np.float32)
    a = cell[..., 3:4] / 255
    # (the colour carried out past the leaves' edges, so no dark fringe where the mips blend)
    idx = ndimage.distance_transform_edt(a[..., 0] < 0.6, return_distances=False, return_indices=True)
    rgb = cell[..., :3][idx[0], idx[1]]
    if k < 3:
        yy, xx = np.mgrid[0:512, 0:512]
        edge = np.clip(np.minimum(np.minimum(xx, 511 - xx), np.minimum(yy, 511 - yy)) / 6, 0, 1)
        a = a * edge[..., None]
    atlas.paste(Image.fromarray(np.concatenate([rgb, a * 255], -1).clip(0, 255).astype(np.uint8), 'RGBA'), ((k % 2) * 512, (k // 2) * 512))
atlas.save(os.path.join(OUT, 'leaves.webp'), quality=86, method=6, exact=True)

# ---------------------------------------------------------------- the signs: 2048 square
# the top half: eight upright signs, 256 x 1024; below, four across and four down, 512 x 256
PINK, CYAN, GOLD, RED, LIME, VIO, WHT, ORG, BLU = '#ff3d9a', '#28e6ff', '#ffc53d', '#ff3a3a', '#8dff5a', '#a45cff', '#f4f6ff', '#ff8a24', '#3d7dff'
sheet = Image.new('RGB', (2048, 2048), '#05050c')


def neon(im, draw_fn, col, glow=10):
    """draw_fn paints a mask; it lands as a hot core in a coloured glow"""
    m = Image.new('L', im.size, 0)
    draw_fn(ImageDraw.Draw(m))
    base = np.array(im).astype(np.float32) / 255
    c = np.array([int(col[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    core = np.array(m).astype(np.float32)[..., None] / 255
    g1 = np.array(m.filter(ImageFilter.GaussianBlur(glow))).astype(np.float32)[..., None] / 255
    g2 = np.array(m.filter(ImageFilter.GaussianBlur(glow * 3))).astype(np.float32)[..., None] / 255
    out = base + c * (g1 * 0.55 + g2 * 0.4)
    out = out * (1 - core) + (c * 0.72 + 0.28) * core
    return Image.fromarray((out.clip(0, 1) * 255).astype(np.uint8))


def fit(font, text, w, h):
    s = 400
    while s > 10:
        f = F(font, s)
        b = f.getbbox(text)
        if b[2] - b[0] <= w and b[3] - b[1] <= h:
            return f, b
        s -= 4


def upright(text, font, col, bg, style):
    im = Image.new('RGB', (256, 1024), bg)
    if style == 'solid':
        # dark letters on a lit box
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([10, 10, 245, 1013], 18, fill=col)
        ink = lambda fn: fn(ImageDraw.Draw(im), '#0a0612')
    n = len(text)
    top, bot = (60, 60) if style != 'rings' else (170, 60)
    step = (1024 - top - bot) / n
    size = int(min(190, step * 0.94))
    f = F(font, size)

    def letters(d, fill=255):
        for k, ch in enumerate(text):
            cy = top + step * (k + 0.5)
            if ch == 'ー':
                # (the long-vowel bar stands upright in vertical writing)
                d.rounded_rectangle([128 - size * 0.06, cy - size * 0.38, 128 + size * 0.06, cy + size * 0.38], size * 0.06, fill=fill)
            else:
                b = f.getbbox(ch)
                d.text((128 - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2), ch, font=f, fill=fill)
    if style == 'solid':
        ink(letters)
        return im
    im = neon(im, lambda d: d.rounded_rectangle([14, 14, 241, 1009], 22, outline=255, width=7), col if style != 'two' else CYAN, 9)
    if style == 'rings':
        im = neon(im, lambda d: [d.ellipse([128 - q, 100 - q, 128 + q, 100 + q], outline=255, width=8) for q in (54, 34, 14)], GOLD, 9)
    return neon(im, letters, col, 11)


def wide(text, font, col, bg, style, sub=None):
    im = Image.new('RGB', (512, 256), bg)
    h = 150 if sub else 190
    f, b = fit(font, text, 430, h)
    cy = 108 if sub else 128
    pos = (256 - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2)
    if style == 'solid':
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([8, 8, 503, 247], 16, fill=col)
        d.text(pos, text, font=f, fill='#0a0612')
        if sub:
            sf, sb = fit('dela', sub, 400, 34)
            d.text((256 - (sb[0] + sb[2]) / 2, 214 - (sb[1] + sb[3]) / 2), sub, font=sf, fill='#0a0612')
        return im
    im = neon(im, lambda d: d.rounded_rectangle([12, 12, 499, 243], 20, outline=255, width=6), {'two': PINK, 'gold': GOLD}.get(style, col), 8)
    im = neon(im, lambda d: d.text(pos, text, font=f, fill=255), col, 9)
    if sub:
        sf, sb = fit('dela', sub, 380, 32)
        im = neon(im, lambda d: d.text((256 - (sb[0] + sb[2]) / 2, 212 - (sb[1] + sb[3]) / 2), sub, font=sf, fill=255), WHT, 6)
    return im


UP = [('ラーメン横丁', 'dela', RED, '#1a0508', 'rings'), ('カラオケ', 'rock', PINK, '#14041a', 'neon'), ('電脳街', 'dela', CYAN, '#03101c', 'neon'), ('居酒屋', 'reggae', GOLD, '#1c0c03', 'solid'),
      ('未来都市', 'dela', VIO, '#0c0420', 'two'), ('ゲームセンター', 'rock', LIME, '#04140a', 'neon'), ('銭湯', 'dela', BLU, '#030a20', 'rings'), ('超音速', 'reggae', ORG, '#1c0a02', 'solid')]
for k, a in enumerate(UP):
    sheet.paste(upright(*a), (k * 256, 0))
WD = [('ブースト', 'rock', ORG, '#180a02', 'neon', 'BOOST'), ('回転寿司', 'dela', RED, '#f2eee4', 'solid', None), ('夜市', 'reggae', PINK, '#160414', 'gold', 'NIGHT MARKET'), ('喫茶ネオン', 'rock', CYAN, '#03121a', 'two', None),
      ('薬局', 'dela', LIME, '#04140a', 'solid', '24H'), ('無限加速', 'dela', GOLD, '#150c02', 'neon', None), ('珈琲', 'reggae', ORG, '#160a04', 'neon', 'COFFEE'), ('電器', 'dela', BLU, '#030a1c', 'solid', 'DENKI'),
      ('ブーストボール', 'rock', CYAN, '#040a1c', 'two', 'BOOSTBALL'), ('青龍', 'reggae', BLU, '#020818', 'neon', 'BLUE DRAGON'), ('橙虎', 'reggae', ORG, '#180802', 'neon', 'ORANGE TIGER'), ('新東京', 'dela', PINK, '#12041a', 'two', 'NEO TOKYO'),
      ('花火', 'reggae', VIO, '#0c0420', 'gold', 'HANABI'), ('ゴール', 'rock', RED, '#180404', 'neon', 'GOAL'), ('空中庭園', 'dela', LIME, '#04120c', 'neon', None), ('温泉', 'dela', WHT, '#c2202c', 'neon', 'ONSEN')]
for k, a in enumerate(WD):
    sheet.paste(wide(*a), ((k % 4) * 512, 1024 + (k // 4) * 256))
sheet.save(os.path.join(OUT, 'signs.webp'), quality=88, method=6)

# ---------------------------------------------------------------- the deck's lettering: distance fields
# (red: 加速, "accelerate", one character over the other; green: a bolt in a broken ring)
S = 4
im = Image.new('L', (256 * S, 512 * S), 0)
d = ImageDraw.Draw(im)
f = F('dela', 232 * S)
for k, ch in enumerate('加速'):
    b = f.getbbox(ch)
    d.text((128 * S - (b[0] + b[2]) / 2, (128 + 256 * k) * S - (b[1] + b[3]) / 2), ch, font=f, fill=255)


def sdf(im, size, spread=20):
    m = np.array(im) > 127
    q = ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)
    q = (q / S / spread * 0.5 + 0.5).clip(0, 1) * 255
    return Image.fromarray(q.astype(np.uint8)).resize(size, Image.BOX)


red = sdf(im, (256, 512))
zero = Image.new('L', (256, 512), 0)
em = Image.new('L', (256 * S, 512 * S), 0)
d = ImageDraw.Draw(em)
bolt = [(150, 24), (72, 146), (122, 146), (100, 232), (186, 104), (132, 104)]
d.polygon([(x * S, y * S) for x, y in bolt], fill=255)
Image.merge('RGB', (red, sdf(em, (256, 512)), zero)).save(os.path.join(OUT, 'road.webp'), lossless=True)
for n in ('leaves', 'signs', 'road'):
    print(n, os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')
