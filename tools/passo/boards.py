"""The boards round Passo Nero's circuits: invented names, braking markers, chequers. python3 tools/passo/boards.py -> public/passo/boards.webp (4 columns x 8 rows, 4:1 each)"""
import os
from PIL import Image, ImageDraw, ImageFont
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); W, H = 768, 192; im = Image.new('RGB', (W * 4, H * 8), (20, 20, 22)); F = '/System/Library/Fonts/Supplemental/'
def f(n, s): return ImageFont.truetype(F + n, s)
AD = [('ORBITA', '#f2f0ea', '#b3202a', 'Arial Black.ttf'), ('KESTREL OIL', '#0d2c54', '#f6c945', 'Arial Bold.ttf'), ('NORDLYS', '#101418', '#7fe0d0', 'Futura.ttc'), ('HALCYON', '#1557a5', '#ffffff', 'Arial Black.ttf'), ('Valdombra', '#e9e4d6', '#214c36', 'Georgia Bold.ttf'), ('TORRENTE', '#d8461f', '#ffffff', 'Arial Bold Italic.ttf'), ('SATO & VIK', '#ffffff', '#16181c', 'Arial Bold.ttf'), ('MERIDIANA', '#0f5a4a', '#f1efe6', 'Georgia Bold Italic.ttf'),
      ('PASSO NERO', '#0d0f11', '#ff8a3c', 'Futura.ttc'), ('FERROLUX', '#f4c20d', '#121212', 'Arial Black.ttf'), ('Alba Radio', '#7a1535', '#ffd9c0', 'Georgia Bold.ttf'), ('GRANIT', '#2b2f36', '#d9dde2', 'Arial Black.ttf'), ('OCTAVE 98', '#ffffff', '#c4161c', 'Arial Bold Italic.ttf'), ('LUMEN', '#f7f7f5', '#1a64c8', 'Futura.ttc'), ('BRISA', '#12a0b8', '#ffffff', 'Arial Black.ttf'), ('CORVARA', '#c4421a', '#ffffff', 'Arial Bold.ttf')]
def cell(i): return (i % 4 * W, i // 4 * H)
d = ImageDraw.Draw(im)
def word(i, t, bg, fg, font, frac=.62):
    x, y = cell(i); d.rectangle([x, y, x + W - 1, y + H - 1], fill=bg); s = int(H * frac)
    while True:
        q = f(font, s); b = d.textbbox((0, 0), t, font=q)
        if b[2] - b[0] < W * .84: break
        s -= 4
    d.text((x + (W - b[2] - b[0]) / 2, y + (H - b[3] - b[1]) / 2), t, font=q, fill=fg)
for i, a in enumerate(AD): word(i, *a)
for i, n in enumerate(('150', '100', '50')): word(16 + i, n, '#f4f3ee', '#101114', 'Arial Black.ttf', .8)
x, y = cell(19); [d.rectangle([x + a * 32, y + b * 32, x + a * 32 + 31, y + b * 32 + 31], fill='#f2f1ec' if (a + b) & 1 else '#0e0f11') for a in range(24) for b in range(6)]
for j, (a, b) in enumerate((('#c8261e', '#ecece8'), ('#1c4fa0', '#ecece8'), ('#e4621b', '#efefea'), ('#1f7a3d', '#ecece8'))): x, y = cell(20 + j); [d.rectangle([x + k * 96, y, x + k * 96 + 95, y + H - 1], fill=a if k & 1 else b) for k in range(8)]
for j, t in enumerate(('BOX 1', 'BOX 2', 'BOX 3', 'BOX 4')): word(24 + j, t, '#17191d', '#e8e6e0', 'Arial Bold.ttf', .5)
im.save(f'{R}/public/passo/boards.webp', quality=88, method=6); print(im.size)
