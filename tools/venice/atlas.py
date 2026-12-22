"""Pictures on the walls: shop windows (modelled and rendered in Blender), painted street names, race banners, the clock. Layers of 1024."""
import json, math, os, random
try: from PIL import Image, ImageDraw, ImageFont, ImageFilter
except ImportError: pass      # (Blender only wants the layout)
HERE = os.path.dirname(os.path.abspath(__file__)); SH = os.path.join(HERE, '../../assets-src/venice/shops'); OUT = os.path.join(HERE, '../../assets-src/venice/surf')
F = '/System/Library/Fonts/Supplemental/'
def font(n, s):
    for p in (F + n, '/System/Library/Fonts/' + n):
        if os.path.exists(p): return ImageFont.truetype(p, s)
    return ImageFont.truetype(F + 'Times New Roman.ttf', s)
STREETS = ['CAMPO S. APONAL', 'RUGA DEL RAVANO', 'RUGA VECHIA S. ZUANE', 'RUGA DEI ORESI', 'RIALTO', 'SALIZADA PIO X', 'CAMPO S. BORTOLOMIO', 'CALLE DEI STAGNERI', 'CAMPO DELA FAVA', 'CALLE DRIO LA FAVA', 'SOTOPORTEGO LICINI', 'PISSINA S. ZULIAN',
           'CAMPIELO S. ZULIAN', 'MARZARIA S. ZULIAN', 'MARZARIA DEL OROLOGIO', 'SAN MARCO', 'PER RIALTO', 'PER S. MARCO', 'CORTE DEI BOTERI', 'RIO TERA S. APONAL']
NAMES = [('MASCHERE', 0), ('Vetreria del Ponte', 1), ('PELLETTERIA', 0), ('Pasticceria Ortes', 1), ('ORAFO', 0), ('Bacaro alla Riva', 1), ('LIBRERIA', 0), ('Antica Drogheria', 1), ('TABACCHI', 2), ('FARMACIA', 3), ('Osteria al Pozzo', 1), ('CARTA E PENNA', 0), ('GELATERIA', 2), ('Merletti di Burano', 1), ('OTTICA', 0), ('La Bottega del Remo', 1)]
def meta():
    r = dict(shops=[], names=[], streets={}, layers=dict(shopA=0, shopB=1, signs=2, race=3, clock=4))
    for k in range(8): x, y = (k % 4) % 2 * .5, (k % 4) // 2 * .5; r['shops'].append((k // 4, (x + .004, 1 - y - .496, x + .496, 1 - y - .004)))
    for k in range(20): x, y = k % 2 * .5, k // 2 * .06; r['streets'][STREETS[k]] = (2, (x + .004, 1 - y - .056, x + .496, 1 - y - .003))
    for k in range(16): x, y = k % 2 * .5, .6 + k // 2 * .05; r['names'].append((2, (x, 1 - y - .0495, x + .5, 1 - y - .001)))
    return r
def race():
    im = Image.new('RGB', (1024, 1024), '#e9e4d8'); d = ImageDraw.Draw(im); red, ink, teal, gold, white = '#c8102e', '#14181c', '#0d5c63', '#d9a13b', '#f6f2e8'
    def strip(y, h, bg, fn): d.rectangle((0, y, 1024, y + h), fill=bg); fn(y, h)
    def text(x, y, s, f, c, anchor='mm', sp=0): d.text((x, y), s, font=f, fill=c, anchor=anchor)
    bold = 'Arial Narrow Bold Italic.ttf'; blk = 'Arial Black.ttf'; dd = 'Didot.ttc'
    # 0: the long banner on the barriers (128 high)
    strip(0, 128, red, lambda y, h: (text(300, y + 66, 'DISCESA VENEZIA', font(bold, 84), white), text(790, y + 66, 'DISCESA', font(bold, 84), gold), d.polygon([(560, y), (600, y), (560, y + 128), (520, y + 128)], fill=white), d.polygon([(1000, y), (1024, y), (1000, y + 128), (960, y + 128)], fill=white)))
    strip(128, 128, ink, lambda y, h: (text(256, y + 66, 'ACQUALTA', font(blk, 74), '#5fd0d8'), text(768, y + 66, 'TORRE CICLI', font(bold, 86), white), d.rectangle((508, y, 516, y + 128), fill='#333')))
    strip(256, 128, white, lambda y, h: (text(256, y + 66, 'Bruma', font(dd, 104), ink), text(768, y + 66, 'GONDOLIN', font(blk, 72), red), d.rectangle((508, y, 516, y + 128), fill='#ccc')))
    strip(384, 128, teal, lambda y, h: (text(256, y + 66, 'LAGUNA SPORT', font(bold, 76), white), text(768, y + 66, 'Caffè Moro', font(dd, 84), gold)))
    strip(512, 128, ink, lambda y, h: text(512, y + 64, 'PARTENZA', font(blk, 104), white)); strip(640, 128, red, lambda y, h: text(512, y + 64, 'TRAGUARDO', font(blk, 104), white))
    for i in range(16):
        for j in range(2): d.rectangle((i * 64, 768 + j * 64, i * 64 + 63, 768 + j * 64 + 63), fill=white if (i + j) % 2 else ink)
    for k, (bg, fg) in enumerate(((gold, ink), (red, white))):   # arrows: right-pointing chevrons
        d.rectangle((k * 512, 896, k * 512 + 512, 1024), fill=bg)
        for i in range(4): x = k * 512 + 40 + i * 120; d.polygon([(x, 910), (x + 42, 910), (x + 90, 960), (x + 42, 1010), (x, 1010), (x + 48, 960)], fill=fg)
    im.save(f'{OUT}/_race.png')
def signs():
    im = Image.new('RGB', (1024, 1024), '#8a847a'); d = ImageDraw.Draw(im); r = random.Random(4)
    for k, s in enumerate(STREETS):
        x, y = k % 2 * 512, int(k // 2 * .06 * 1024); w, h = 510, 58; c = r.randint(226, 242); d.rectangle((x, y, x + w, y + h), fill=(c, c - 3, c - 12)); d.rectangle((x + 5, y + 5, x + w - 5, y + h - 5), outline=(28, 26, 24), width=4); q = 38
        while d.textlength(s, font=font('Copperplate.ttc', q)) > 460: q -= 1
        d.text((x + w / 2, y + h / 2 + 1), s, font=font('Copperplate.ttc', q), fill=(24, 22, 20), anchor='mm')
    for k, (s, t) in enumerate(NAMES):
        x, y = k % 2 * 512, int((.6 + k // 2 * .05) * 1024); w, h = 511, 50; bg, fg, f = [('#1d1a17', '#d8b25c', 'Didot.ttc'), ('#efe6d2', '#3a241a', 'Bodoni 72.ttc'), ('#123c6b', '#ffffff', 'Arial Bold.ttf'), ('#f2f4f2', '#0b7a3c', 'Arial Bold.ttf')][t]
        d.rectangle((x, y, x + w, y + h), fill=bg); d.rectangle((x + 4, y + 4, x + w - 4, y + h - 4), outline=fg, width=1); d.text((x + w / 2, y + h / 2), s, font=font(f, 34), fill=fg, anchor='mm')
    im = im.filter(ImageFilter.GaussianBlur(.4)); im.save(f'{OUT}/_signs.png')
def clock():
    S = 2048; im = Image.new('RGB', (S, S), (30, 52, 110)); d = ImageDraw.Draw(im); c = S / 2; gold = (226, 178, 84); blue = (22, 44, 120); stone = (206, 198, 182)
    for y in range(0, S, 90):
        for x in range(0, S, 90): d.ellipse((x + 40, y + 40, x + 52, y + 52), fill=gold)
    ring = lambda r, col: d.ellipse((c - r, c - r, c + r, c + r), fill=col); ring(1000, gold); ring(975, stone); ring(745, gold); ring(730, blue); f = font('Didot.ttc', 70); rom = 'I II III IIII V VI VII VIII IX X XI XII XIII XIIII XV XVI XVII XVIII XVIIII XX XXI XXII XXIII XXIIII'.split()
    for i, s in enumerate(rom):
        a = -math.pi / 2 + (i + 1) / 24 * 2 * math.pi + math.pi / 2; t = Image.new('RGBA', (320, 130), (0, 0, 0, 0)); td = ImageDraw.Draw(t); td.text((160, 65), s, font=f, fill=(26, 40, 96), anchor='mm'); t = t.rotate(-math.degrees(a) - 90, expand=True, resample=Image.BICUBIC); im.paste(t, (int(c + math.cos(a) * 862 - t.width / 2), int(c + math.sin(a) * 862 - t.height / 2)), t)
    z = '♈♉♊♋♌♍♎♏♐♑♒♓'; zf = font('Apple Symbols.ttf', 150)
    for i in range(12): a = i / 12 * 2 * math.pi; d.text((c + math.cos(a) * 610, c + math.sin(a) * 610), z[i], font=zf, fill=gold, anchor='mm'); d.line((c + math.cos(a + .26) * 500, c + math.sin(a + .26) * 500, c + math.cos(a + .26) * 730, c + math.sin(a + .26) * 730), fill=gold, width=6)
    ring(505, gold); ring(495, (16, 32, 96)); r = random.Random(2)
    for _ in range(160): a, q = r.random() * 6.28, r.random() ** .5 * 470; s = r.randint(2, 6); d.ellipse((c + math.cos(a) * q - s, c + math.sin(a) * q - s, c + math.cos(a) * q + s, c + math.sin(a) * q + s), fill=gold)
    ring(120, (40, 90, 120)); d.ellipse((c + 180, c - 260, c + 300, c - 140), fill=(230, 226, 210)); a = math.radians(-130); d.line((c, c, c + math.cos(a) * 900, c + math.sin(a) * 900), fill=gold, width=26); q = Image.new('RGB', (1, 1)); sx, sy = c + math.cos(a) * 700, c + math.sin(a) * 700
    for i in range(16): t = i / 16 * 6.283; d.polygon([(sx + math.cos(t) * 120, sy + math.sin(t) * 120), (sx + math.cos(t + .16) * 60, sy + math.sin(t + .16) * 60), (sx + math.cos(t - .16) * 60, sy + math.sin(t - .16) * 60)], fill=gold)
    d.ellipse((sx - 62, sy - 62, sx + 62, sy + 62), fill=gold); im.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/_clock.png')
if __name__ == '__main__':
    L = [Image.new('RGB', (1024, 1024)) for _ in range(2)]
    for i in range(8): L[i // 4].paste(Image.open(f'{SH}/w{i}.png').convert('RGB').resize((512, 512)), (i % 4 % 2 * 512, i % 4 // 2 * 512))      # (blender/venice/shops.py)
    L[0].save(f'{OUT}/_shopA.png'); L[1].save(f'{OUT}/_shopB.png'); race(); signs(); clock()
    s = Image.new('RGB', (2000, 400)); [s.paste(Image.open(f'{OUT}/_{n}.png').resize((400, 400)), (i * 400, 0)) for i, n in enumerate(('shopA', 'shopB', 'signs', 'race', 'clock'))]; s.save('/private/tmp/claude-501/s/148889664309/scratchpad/atlas.jpg')
