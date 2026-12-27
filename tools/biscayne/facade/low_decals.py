"""What time, tenants and spray cans leave on walls, and the faces of machines: drips, rust, cracks, broken plaster, graffiti, notices, vending machines, pavement boards. All drawn here, all words invented.
Writes public/biscayne/facade/low.webp (2048 x 1024; the sign material shows it with mode 4) and src/biscayne/build/low_decals.json { group: [[u0, v0, u1, v1, width/height], ...] }.   venv/bin/python tools/biscayne/facade/low_decals.py"""
import json, math, os, random, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter
F = 'assets-src/biscayne/buildings/fonts/'; W = 'public/biscayne/facade/low.webp'; N = 2048; H = 1024; R = random.Random(9); G = np.random.default_rng(9); todo = []; out = {}
def font(f, s, w=None):
    q = ImageFont.truetype(F + f + ('.ttf' if os.path.exists(F + f + '.ttf') else '-Regular.ttf'), s)
    if w:
        try: q.set_variation_by_axes([w])
        except Exception: pass
    return q
def put(g, im): out.setdefault(g, []).append(None); todo.append((im, g, len(out[g]) - 1))
def rgba(col, a): h, w = a.shape; o = np.zeros((h, w, 4)); o[..., :3] = col; o[..., 3] = np.clip(a, 0, 1) * 255; return Image.fromarray(o.astype('u1'), 'RGBA')
def drip(w, h, col, seed, narrow=False):  # starts dark under an edge, runs down in fingers and fades
    g = np.random.default_rng(seed); x = np.arange(w); a = np.zeros((h, w)); y = np.arange(h)[:, None] / h
    for _ in range(4 if narrow else 16):
        c = g.normal(w / 2, w * (.05 if narrow else .17)); s = g.uniform(1.4, 5 if not narrow else 3.5); L = g.uniform(.35, 1) * (1 - abs(c - w / 2) / w); st = g.uniform(.25, .7); wob = np.cumsum(g.normal(0, .12, h))[:, None]
        a = np.maximum(a, st * np.exp(-((x[None] - c - wob) / s) ** 2) * np.clip(1 - y / max(L, .1), 0, 1) ** .8)
    wide = np.exp(-((x[None] - w / 2) / (w * (.10 if narrow else .26))) ** 2) * np.clip(1 - y * 1.7, 0, 1) ** 1.6 * (.34 if narrow else .5); n = gaussian_filter(g.normal(size=(h, w)), (22, 1.6)); n = n / n.std() * .16 + 1; a = np.clip((a * .62 + wide * .8) * n, 0, .7); a *= np.clip(np.minimum(x, w - 1 - x) / 6, 0, 1)[None] * np.clip((h - 1 - np.arange(h))[:, None] / 12, 0, 1); return rgba(col, a)
for i in range(5): put('drip', drip(120, 330, (44, 40, 33) if i != 2 else (40, 48, 32), 20 + i))
for i in range(3): put('rust', drip(56, 230, (112, 60, 28), 40 + i, True))
def crack(w, h, seed):
    g = random.Random(seed); s = 3; im = Image.new('L', (w * s, h * s), 0); d = ImageDraw.Draw(im)
    def go(x, y, a, L, wd):
        while L > 0:
            q = g.uniform(5, 16) * s; a2 = a + g.gauss(0, .55); x2, y2 = x + math.cos(a2) * q, y + math.sin(a2) * q; d.line((x, y, x2, y2), fill=255, width=max(1, int(wd))); x, y = x2, y2; L -= q / s; wd = max(1.2, wd * .985)
            if g.random() < .10 and L > 40: go(x, y, a + g.choice((-1, 1)) * g.uniform(.6, 1.2), L * g.uniform(.25, .6), wd * .7)
    go(w * s * g.uniform(.35, .6), 0, math.pi / 2, h * 1.05, 3.6); a = np.asarray(im.resize((w, h), Image.LANCZOS), 'f4') / 255; hal = gaussian_filter(a, 3) * .55; return rgba((52, 48, 42), np.clip(a * .95 + hal, 0, .9))
for i in range(4): put('crack', crack(180, 300, 60 + i))
def spall(w, h, seed):  # plaster fallen off, the block under it
    g = np.random.default_rng(seed); n = gaussian_filter(g.normal(size=(h, w)), 16); n /= n.std(); y, x = np.mgrid[0:h, 0:w]; e = 1 - np.hypot((x - w / 2) / (w * .42), (y - h / 2) / (h * .40)) + n * .22; m = np.clip(e * 26, 0, 1); f = gaussian_filter(g.normal(size=(h, w)), 1.2); f = f / f.std() * 9; base = 142 + f - 34 * ((np.abs((y % 62) - 31) > 28) | (np.abs(((x + (y // 62) % 2 * 60) % 120) - 60) > 57)); up = np.roll(m, 7, 0); base = base * (1 - .55 * np.clip(m - up, 0, 1)); o = np.zeros((h, w, 4)); o[..., :3] = np.clip(base[..., None] * np.array([1, .97, .91]), 0, 255); o[..., 3] = m * 255; return Image.fromarray(o.astype('u1'), 'RGBA')
for i in range(2): put('spall', spall(250, 190, 80 + i))
# graffiti: fat letters, bent, each with its fill, its shade and its outline; and quick one-line tags
def bend(im, k, ph): a = np.asarray(im); h, w = a.shape[:2]; o = np.zeros_like(a); [o.__setitem__((slice(None), x), np.roll(a[:, x], int(k * math.sin(x / w * 5 + ph)), 0)) for x in range(w)]; return Image.fromarray(o, 'RGBA')
def throw(s, f, px, fill, fill2, edge, seed):
    q = font(f, px); w = int(sum(q.getlength(c) for c in s) * .84) + 70; h = int(px * 1.55); L = Image.new('RGBA', (w, h), (0, 0, 0, 0)); x = 30; g = random.Random(seed); lay = []
    for c in s: lay.append((c, x, h * .5 + g.uniform(-px * .07, px * .07), g.uniform(-9, 9))); x += q.getlength(c) * .84
    def draw(col, st, dx=0, dy=0):
        nonlocal L
        for c, X, Y, r in lay: t = Image.new('RGBA', (w, h), (0, 0, 0, 0)); ImageDraw.Draw(t).text((X + dx, Y + dy), c, col, q, anchor='lm', stroke_width=st, stroke_fill=col); L = Image.alpha_composite(L, t.rotate(r, center=(X, Y), resample=Image.BICUBIC))
    draw(edge, 12, 9, 9); draw(edge, 11); draw((255, 255, 255, 255), 6)
    for c, X, Y, r in lay:
        t = Image.new('RGBA', (w, h), (0, 0, 0, 0)); ImageDraw.Draw(t).text((X, Y), c, edge, q, anchor='lm', stroke_width=4, stroke_fill=edge); m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).text((X, Y), c, 255, q, anchor='lm'); y = np.linspace(0, 1, h)[:, None, None]; gr = (np.array(fill)[None, None] * (1 - y) + np.array(fill2)[None, None] * y).repeat(w, 1); fl = np.dstack([gr, np.asarray(m)]).astype('u1'); t = Image.alpha_composite(t, Image.fromarray(fl, 'RGBA')); L = Image.alpha_composite(L, t.rotate(r, center=(X, Y), resample=Image.BICUBIC))
    d = ImageDraw.Draw(L); [d.line((X + 8, h * .5 - px * .24, X + 8, h * .5 - px * .24 + g.uniform(.1, .3) * px), fill=(255, 255, 255, 235), width=4) for c, X, Y, r in lay]; a = np.asarray(L).astype('f4'); n = gaussian_filter(G.normal(size=a.shape[:2]), 3); n /= n.std(); a[..., 3] *= np.clip(1.25 - np.abs(n) * .14, .6, 1); return bend(Image.fromarray(a.astype('u1'), 'RGBA'), px * .06, seed)
for i, (s, f, a, b, e) in enumerate([('BRUMA', 'Bungee', (255, 120, 60), (255, 214, 70), (30, 20, 60, 255)), ('SOKE', 'Bungee', (80, 220, 240), (60, 90, 230), (16, 16, 20, 255)), ('Lunes', 'Lobster', (255, 80, 170), (150, 60, 220), (18, 18, 22, 255)), ('PIKO', 'AlfaSlabOne', (210, 214, 220), (130, 138, 150), (14, 14, 16, 255)), ('Vaina', 'Pacifico', (120, 235, 120), (20, 150, 110), (24, 20, 44, 255))]): put('throw', throw(s, f, 104, a, b, e, i + 3))
for i, (s, c) in enumerate([('nolo', (20, 20, 24)), ('Marea', (190, 30, 40)), ('ZUR 9', (28, 50, 130)), ('ay ay', (240, 240, 238)), ('tinto', (22, 22, 22))]):
    q = font(['KaushanScript', 'Sacramento', 'KaushanScript', 'Lobster', 'Sacramento'][i], 84); w = int(q.getlength(s)) + 40; t = Image.new('RGBA', (w, 120), c + (0,)); d = ImageDraw.Draw(t); d.text((18, 58), s, c + (255,), q, anchor='lm', stroke_width=3 if i in (1, 4) else 1, stroke_fill=c + (255,)); d.line([(14, 104), (w * .5, 97), (w - 20, 106)], fill=c + (255,), width=5); [d.line((x, 78, x, 78 + R.randint(8, 34)), fill=c + (190,), width=2) for x in (R.randint(30, w - 30) for _ in range(4))]; put('tag', bend(t, 5, i))
# notices
def plate(w, h, bg, rows, edge=None, r=8):
    s = 2; t = Image.new('RGBA', (w * s, h * s), (0, 0, 0, 0)); d = ImageDraw.Draw(t); d.rounded_rectangle((0, 0, w * s - 1, h * s - 1), r * s, fill=bg)
    if edge: d.rounded_rectangle((5 * s, 5 * s, w * s - 5 * s, h * s - 5 * s), r * s * .7, outline=edge, width=3 * s)
    for txt, y, px, col, f in rows:
        while font(f, px * s, 700).getlength(txt) > w * s * .86: px -= 1
        d.text((w * s / 2, h * s * y), txt, col, font(f, px * s, 700), anchor='mm')
    return t.resize((w, h), Image.LANCZOS)
RED, INK, PAP = '#b3242a', '#1c1c1e', '#f3f1ea'
put('note', plate(120, 170, PAP, [('NO', .14, 34, RED, 'Oswald'), ('PARKING', .33, 30, RED, 'Oswald'), ('TOW-AWAY', .55, 20, INK, 'Oswald'), ('ZONE', .68, 20, INK, 'Oswald'), ('24 HOURS', .87, 14, INK, 'Oswald')], RED)); put('note', plate(170, 110, PAP, [('PRIVATE PROPERTY', .3, 22, INK, 'Oswald'), ('PROPIEDAD PRIVADA', .56, 16, INK, 'Oswald'), ('NO TRESPASSING', .8, 15, RED, 'Oswald')], INK)); put('note', plate(150, 110, '#e9c52a', [('CUIDADO', .28, 26, INK, 'Oswald'), ('CON EL PERRO', .55, 18, INK, 'Oswald'), ('BEWARE OF DOG', .8, 13, INK, 'Oswald')], INK)); put('note', plate(150, 100, '#c8322f', [('SE ALQUILA', .34, 26, '#fff', 'Oswald'), ('FOR RENT', .72, 24, '#fff', 'Oswald')])); put('note', plate(70, 70, '#e8c42c', [('!', .5, 48, INK, 'Oswald')], INK, 5))
# pavement boards: chalk
CH = [['HOY', 'Cortadito 2', 'Croquetas 1.5', 'Pan con bistec 9', 'Batido mango 6'], ['HAPPY HOUR', '4 to 8', 'Mojito 9', 'Sangria 8', 'Oysters 2 ea'], ['SURF', 'rentals', 'board 25', 'lessons 60', 'wax & repair'], ['TODAY', 'Key lime pie', 'Iced coffee', 'Guava pastry', 'Smoothies']]
for i, L in enumerate(CH):
    t = Image.new('RGBA', (180, 270), '#23282a'); a = np.asarray(t).astype('f4'); n = gaussian_filter(G.normal(size=(270, 180)), (3, 9)); a[..., :3] += (n / n.std() * 5)[..., None]; t = Image.fromarray(np.clip(a, 0, 255).astype('u1'), 'RGBA'); d = ImageDraw.Draw(t); d.text((90, 40), L[0], ['#f4d35e', '#ff8fa3', '#7fd8e8', '#f7f3e8'][i], font('KaushanScript', 40 if len(L[0]) < 7 else 24), anchor='mm'); d.line((30, 66, 150, 64), fill='#d9d6cc', width=2)
    for k, s in enumerate(L[1:]): d.text((90, 98 + k * 40), s, '#f1eee4', font('KaushanScript', 23), anchor='mm')
    put('chalk', t)
# machines
def vend(a, b, s1):
    t = Image.new('RGBA', (190, 360), a); d = ImageDraw.Draw(t); d.rectangle((0, 0, 190, 58), fill=b); d.text((95, 30), s1, '#fff', font('Righteous', 34), anchor='mm'); d.rectangle((14, 70, 132, 292), fill='#10151a')
    for r in range(6):
        for c in range(6): x, y = 20 + c * 18.6, 76 + r * 36; q = R.choice(['#d8413a', '#2f7fd0', '#f0b429', '#3aa65b', '#e9e6dc', '#8a4fc0', '#ff7a3c']); d.rounded_rectangle((x, y + 4, x + 14, y + 27), 3, fill=q); d.rectangle((x, y + 12, x + 14, y + 17), fill='#f5f3ee'); d.line((16, y + 30, 130, y + 30), fill='#59626a', width=2)
    d.rectangle((144, 84, 178, 134), fill='#1b2228'); d.rectangle((148, 88, 174, 102), fill='#58e0b0'); [d.rectangle((148 + c * 9, 108 + r * 8, 154 + c * 9, 113 + r * 8), fill='#c8ccd0') for r in range(3) for c in range(3)]; d.rectangle((150, 150, 172, 156), fill='#0a0a0a'); d.rectangle((20, 308, 126, 342), fill='#0c0f12'); d.rectangle((20, 308, 126, 312), fill='#7d858c'); return t
put('vend', vend('#1f5fae', '#123a78', 'FRÍO')); put('vend', vend('#b52c33', '#7d1620', 'ZAZ')); t = Image.new('RGBA', (260, 230), '#eef2f4'); d = ImageDraw.Draw(t); d.rectangle((0, 0, 260, 74), fill='#1d5fa8'); d.text((130, 38), 'ICE · HIELO', '#fff', font('Anton', 42), anchor='mm'); [d.rounded_rectangle((8 + i * 126, 84, 126 + i * 126, 222), 5, fill='#dfe6ea', outline='#9aa6ae', width=3) for i in range(2)]; [d.rectangle((108 + i * 36, 130, 116 + i * 36, 176), fill='#7e8a92') for i in range(2)]; put('ice', t)
t = Image.new('RGBA', (120, 230), '#23415f'); d = ImageDraw.Draw(t); d.rectangle((0, 0, 120, 44), fill='#f0b429'); d.text((60, 23), 'ATM', '#1c1c1e', font('Anton', 34), anchor='mm'); d.rectangle((24, 58, 96, 104), fill='#0d1a24'); d.rectangle((28, 62, 92, 100), fill='#4f9fd0'); [d.rectangle((38 + c * 15, 114 + r * 12, 49 + c * 15, 123 + r * 12), fill='#cfd4d8') for r in range(4) for c in range(3)]; d.rectangle((28, 172, 92, 178), fill='#0a0a0a'); d.rectangle((24, 192, 96, 206), fill='#10161c'); put('atm', t)
def round_(px, fn): t = Image.new('RGBA', (px * 3, px * 3), (0, 0, 0, 0)); fn(ImageDraw.Draw(t), px * 3); return t.resize((px, px), Image.LANCZOS)
def fan(d, s):
    d.ellipse((2, 2, s - 2, s - 2), fill='#1a1c1d'); c = s / 2
    for k in range(5): a = k * 1.2566; d.pieslice((s * .1, s * .1, s * .9, s * .9), math.degrees(a), math.degrees(a) + 44, fill='#3a3e40')
    for r in range(7, 48, 5): d.ellipse((c - s * r / 100, c - s * r / 100, c + s * r / 100, c + s * r / 100), outline='#c9cac6', width=4)
    [d.line((c, c, c + math.cos(k * .785) * s * .47, c + math.sin(k * .785) * s * .47), fill='#c9cac6', width=5) for k in range(8)]; d.ellipse((c - s * .09, c - s * .09, c + s * .09, c + s * .09), fill='#c9cac6')
put('fan', round_(120, fan))
def dial(d, s): d.ellipse((2, 2, s - 2, s - 2), fill='#aeb4b6'); d.ellipse((s * .08, s * .08, s * .92, s * .92), fill='#e4e6e2'); d.rectangle((s * .24, s * .28, s * .76, s * .46), fill='#22282c'); [d.ellipse((s * (.2 + k * .16), s * .52, s * (.32 + k * .16), s * .64), outline='#30363a', width=4) for k in range(4)]; d.rectangle((s * .3, s * .72, s * .7, s * .78), fill='#50585c')
put('dial', round_(64, dial))
def drum(d, s): d.rounded_rectangle((0, 0, s, s), 12, fill='#eef0f0'); d.rectangle((0, 0, s, s * .16), fill='#cfd6da'); d.ellipse((s * .14, s * .22, s * .86, s * .94), fill='#9aa3a8'); d.ellipse((s * .22, s * .30, s * .78, s * .86), fill='#1e272d'); d.pieslice((s * .22, s * .30, s * .78, s * .86), 20, 160, fill='#4c6f8c'); d.ellipse((s * .78, s * .04, s * .86, s * .12), fill='#38424a')
put('drum', round_(130, drum)); t = Image.new('RGBA', (60, 200), '#f4f2ec'); d = ImageDraw.Draw(t); [d.polygon([(0, y), (60, y - 60), (60, y - 40), (0, y + 20)], fill=c) for k in range(6) for y, c in ((k * 80, '#c22a30'), (k * 80 - 40, '#22418f'))]; put('barber', t)
im = Image.new('RGBA', (N, H), (128, 122, 112, 0)); x, y, row = 4, 4, 0
for t, g, i in sorted(todo, key=lambda q: -q[0].size[1]):
    w, h = t.size
    if x + w + 8 > N: x = 4; y += row + 8; row = 0
    assert y + h < H, ('sheet full', g, y, h); im.paste(t, (x, y)); out[g][i] = [round(x / N, 5), round(y / H, 5), round((x + w) / N, 5), round((y + h) / H, 5), round(w / h, 3)]; x += w + 8; row = max(row, h)
print('used', y + row, 'of', H); im.save(W, quality=88, method=6, exact=True); print(os.path.getsize(W) // 1000, 'kB'); json.dump(out, open('src/biscayne/build/low_decals.json', 'w'), separators=(',', ':'))
bg = Image.new('RGBA', im.size, '#cfc6b4'); bg.alpha_composite(im); bg.convert('RGB').save('/tmp/biscayne_low_decals.jpg')
