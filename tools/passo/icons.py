"""The cabin's symbols: an 8 x 5 sheet of white on black, lit from behind at night -> public/passo/cars/icons.webp, and the arms' pictures.  python3 tools/passo/icons.py"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, os, numpy as np
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); C = 128; K = 4; N = 'esc sport mode park hazard lock lamp defrost seat fan auto ac recirc start plus minus phone voice menu ok up down vol skip rear cam nose exhaust gate mirror light null'.split()
sheet = Image.new('L', (C * 8, C * 5)); F = lambda s: ImageFont.truetype('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf', int(s * K))
def cell(n):
    im = Image.new('L', (C * K, C * K)); d = ImageDraw.Draw(im); w = 9 * K; P = lambda *q: [(x * K, y * K) for x, y in q]
    def text(t, s, y=64): d.text((64 * K, y * K), t, 255, F(s), anchor='mm')
    line = lambda *q, w=w: d.line(P(*q), 255, w, joint='curve'); arc = lambda x, y, r, a, b, w=w: d.arc([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], a, b, 255, w); dot = lambda x, y, r: d.ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], 255); poly = lambda *q: d.polygon(P(*q), 255); box = lambda a, b, c, e, r=6: d.rounded_rectangle([a * K, b * K, c * K, e * K], r * K, outline=255, width=w)
    T = dict(sport='SPORT', mode='MODE', park='P', auto='AUTO', ac='A/C', menu='MENU', ok='OK', esc='ESC', cam='CAM')
    if n in T: text(T[n], {1: 96, 2: 80, 3: 74, 4: 56, 5: 48}[len(T[n])], 70)
    elif n == 'start': text('ENGINE', 30, 34); text('START', 46, 68); text('STOP', 30, 100)
    elif n == 'hazard': line((64, 22), (108, 100), (20, 100), (64, 22), (66, 26)); line((64, 50), (86, 88), (42, 88), (64, 50), (66, 53), w=6 * K)
    elif n == 'lock': box(34, 58, 94, 104); arc(64, 56, 20, 180, 360); dot(64, 80, 7)
    elif n in ('lamp', 'light'): d.pieslice([44 * K, 34 * K, 108 * K, 94 * K], 270, 90, 255); [line((14, y), (62, y + 6)) for y in (38, 56, 74, 90)]
    elif n in ('defrost', 'rear'): (line((22, 96), (34, 40), (94, 40), (106, 96), (22, 96), (24, 90)) if n == 'defrost' else box(22, 40, 106, 96)); [line((x, 86), (x + 7, 74), (x - 7, 62), (x, 50), w=6 * K) for x in (46, 64, 82)]
    elif n == 'seat': line((40, 26), (48, 80), (92, 84)); line((36, 98), (96, 98)); [line((x, 66), (x + 6, 56), (x - 6, 44), (x, 32), w=6 * K) for x in (70, 90)]
    elif n == 'fan': [d.pieslice([24 * K, 24 * K, 104 * K, 104 * K], a, a + 52, 255) for a in (0, 90, 180, 270)]; d.ellipse([52 * K, 52 * K, 76 * K, 76 * K], 0); dot(64, 64, 7)
    elif n == 'recirc': line((18, 88), (26, 56), (90, 56), (108, 72), (108, 88), (18, 88), (19, 84)); arc(62, 60, 20, 150, 20, 7 * K); poly((80, 58), (92, 74), (72, 74))
    elif n == 'plus': line((64, 28), (64, 100), w=14 * K); line((28, 64), (100, 64), w=14 * K)
    elif n == 'minus': line((28, 64), (100, 64), w=14 * K)
    elif n == 'phone': arc(64, 88, 44, 215, 325, 16 * K); dot(30, 66, 12); dot(98, 66, 12)
    elif n == 'voice': d.rounded_rectangle([50 * K, 20 * K, 78 * K, 74 * K], 14 * K, 255); arc(64, 62, 28, 0, 180); line((64, 90), (64, 108))
    elif n == 'up': poly((64, 34), (102, 88), (26, 88))
    elif n == 'down': poly((64, 94), (102, 40), (26, 40))
    elif n == 'vol': poly((22, 50), (42, 50), (66, 28), (66, 100), (42, 78), (22, 78)); arc(66, 64, 20, 300, 60); arc(66, 64, 36, 300, 60)
    elif n == 'skip': poly((24, 34), (60, 64), (24, 94)); poly((58, 34), (94, 64), (58, 94)); line((100, 34), (100, 94))
    elif n == 'nose': line((14, 92), (30, 66), (74, 54), (112, 60), (112, 92)); line((30, 48), (30, 20), w=8 * K); poly((30, 10), (46, 30), (14, 30))
    elif n == 'exhaust': dot(44, 64, 24); dot(90, 64, 24); d.ellipse([32 * K, 52 * K, 56 * K, 76 * K], 0); d.ellipse([78 * K, 52 * K, 102 * K, 76 * K], 0)
    elif n == 'gate':
        for i in range(4): x = 28 + i * 24; line((x, 40), (x, 88), w=5 * K); d.text((x * K, 28 * K), str(i * 2 + 1), 255, F(26), anchor='mm'); d.text((x * K, 104 * K), str(i * 2 + 2), 255, F(26), anchor='mm')
        line((28, 64), (100, 64), w=5 * K)
    elif n == 'mirror': box(18, 40, 96, 88, 18)
    elif n in '12345678': text(n, 112, 70)
    return im.resize((C, C), Image.LANCZOS)
for i, n in enumerate(N + list('12345678')): sheet.paste(cell(n), (i % 8 * C, i // 8 * C))
sheet.convert('RGB').save(f'{R}/public/passo/cars/icons.webp', quality=88)
A = f'{R}/assets-src/passo/hands/arm_%d.png'
if os.path.exists(A % 0):
    c, o, n = [np.asarray(Image.open(A % i).convert('RGB')).astype(np.float32) / 255 for i in range(3)]; Image.fromarray((np.clip(c * (.35 + .65 * o[..., :1]), 0, 1) * 255).astype(np.uint8)).save(f'{R}/public/passo/cars/arms_c.webp', quality=90); Image.fromarray((np.clip(np.dstack([n[..., 0], n[..., 1], o[..., 1]]), 0, 1) * 255).astype(np.uint8)).save(f'{R}/public/passo/cars/arms_n.webp', quality=92)
