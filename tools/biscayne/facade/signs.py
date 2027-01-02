"""Every letter on every building: hotel names, shop names, blade signs, numbers, menus, posters. All names are invented.
Writes public/biscayne/facade/signs.webp (white letters on nothing, painted by the vertex colour; posters keep their own colours) and src/biscayne/build/signs.json { group: [[u0, v0, u1, v1, width/height], ...] }"""
import json, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = 'assets-src/biscayne/buildings/fonts/'; N = 2048; im = Image.new('RGBA', (N, N), (255, 255, 255, 0)); R = random.Random(4); out = {}
todo = []
def place(t, g): out.setdefault(g, []).append(None); todo.append((t, g, len(out[g]) - 1))
def pack():  # rows of falling height
    x = y = 2; row = 0
    for t, g, i in sorted(todo, key=lambda q: -q[0].size[1]):
        w, h = t.size
        if x + w + 6 > N: x = 2; y += row + 6; row = 0
        assert y + h < N, ('atlas full', g); im.paste(t, (x, y)); out[g][i] = [round(x / N, 5), round(y / N, 5), round((x + w) / N, 5), round((y + h) / N, 5), round(w / h, 3)]; x += w + 6; row = max(row, h)
    print('used', y + row, 'of', N)
def font(f, s, wght=None):
    q = ImageFont.truetype(F + f + ('.ttf' if os.path.exists(F + f + '.ttf') else '-Regular.ttf'), s)
    if wght:
        try: q.set_variation_by_axes([wght])
        except Exception: pass
    return q
def text(s, f, px, wght=None, sp=0, stroke=0):
    q = font(f, px, wght); d = ImageDraw.Draw(Image.new('L', (4, 4))); ws = [d.textlength(c, q) for c in s] if sp else None; b = d.textbbox((0, 0), s, q, stroke_width=stroke); W = int((sum(ws) + sp * (len(s) - 1)) if sp else b[2] - b[0]) + 6; H = b[3] - b[1] + 6; m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    if sp:
        x = 3
        for c, w in zip(s, ws): d.text((x, 3 - b[1]), c, 255, q, stroke_width=stroke); x += w + sp
    else: d.text((3 - b[0], 3 - b[1]), s, 255, q, stroke_width=stroke)
    t = Image.new('RGBA', (W, H), (255, 255, 255, 0)); t.putalpha(m); return t
def stacked(s, f, px, wght=None):
    q = font(f, px, wght); d = ImageDraw.Draw(Image.new('L', (4, 4))); bs = [d.textbbox((0, 0), c, q) for c in s]; W = max(b[2] - b[0] for b in bs) + 6; st = int(px * .86); m = Image.new('L', (W, st * len(s) + 6), 0); d = ImageDraw.Draw(m)
    for i, (c, b) in enumerate(zip(s, bs)): d.text(((W - (b[2] - b[0])) / 2 - b[0], 3 + i * st - b[1] + (st - (b[3] - b[1])) / 2), c, 255, q)
    t = Image.new('RGBA', m.size, (255, 255, 255, 0)); t.putalpha(m); return t
HOTELS = [('CORALINE', 'Limelight'), ('HALCYON', 'Federo'), ('VELERO', 'Righteous'), ('SEAGLASS', 'JosefinSans'), ('LORIENT', 'Limelight'), ('BRISA MAR', 'BebasNeue'), ('CAPRICE', 'Righteous'), ('AZULINA', 'Federo'), ('NEPTUNA', 'Limelight'), ('FLORIANA', 'PoiretOne'), ('MOONTIDE', 'Righteous'), ('ARGENTA', 'BebasNeue'), ('LUNETTA', 'Limelight'), ('TROPICAIRE', 'Fascinate'), ('ZEPHYRA', 'JosefinSans'), ('ORCHIDEA', 'Federo'), ('PELAGO', 'Righteous'), ('SANDRIFT', 'BebasNeue'), ('MARISOL', 'Limelight'), ('EL FARO', 'Righteous'), ('PALOMA', 'Limelight'), ('DUNEWAY', 'Federo'), ('SOLANA', 'Fascinate'), ('LA GARZA', 'Limelight'), ('BELMAR', 'BebasNeue'), ('TIDEMARK', 'Righteous'), ('CASIMIR', 'JosefinSans'), ('ALBA', 'Limelight'), ('PERLITA', 'Fascinate'), ('OCTAVIA', 'Federo'), ('KEYSTONE', 'BebasNeue')]
for s, f in HOTELS: place(text(s, f, 58 if f != 'PoiretOne' else 64, 600, 8, 1 if f == 'PoiretOne' else 0), 'hotel')
for s, f in HOTELS: place(stacked(s.replace(' ', ''), f, 40, 600), 'blade')
for s, f in [('HOTEL', 'Limelight'), ('HOTEL', 'BebasNeue'), ('BAR', 'Righteous'), ('CAFE', 'Limelight'), ('SUITES', 'Federo'), ('PARKING', 'BebasNeue'), ('FARMACIA', 'BebasNeue'), ('LIQUOR', 'Righteous')]: place(stacked(s, f, 56), 'bladeword')
SHOPS = [('Café Tres Palmas', 'Pacifico'), ('LA VENTANITA', 'Bungee'), ('Botánica San Telmo', 'Lobster'), ('SALT & CITRUS', 'JosefinSans'), ('Nena\'s Cafetería', 'Pacifico'), ('BLUE HERON SURF CO', 'BebasNeue'), ('Joyería Amparo', 'PlayfairDisplay'), ('FLAMINGO LIQUORS', 'Righteous'), ('Papá Chucho', 'Lobster'), ('SOL Y SOMBRA', 'Limelight'), ('EL RINCÓN CUBANO', 'AlfaSlabOne'), ('MANGO STREET TEES', 'Bungee'), ('Peluquería Yoli', 'KaushanScript'), ('OCEANA OPTICAL', 'Montserrat'), ('LAVANDERÍA 24 HR', 'Anton'), ('Paradiso Gelato', 'Pacifico'), ('SMOKE & VAPE', 'Anton'), ('THE CORNER GROVE', 'Oswald'), ('Casa Lucumí', 'PlayfairDisplay'), ('TIDELINE SWIM', 'JosefinSans'), ('MERCADO LUNA', 'Staatliches'), ('Doña Berta Bakery', 'Lobster'), ('NEON PARROT', 'Righteous'), ('Farmacia Rosales', 'Montserrat'), ('VINYL ISLAND', 'Bungee'), ('LINEN & LIME', 'PoiretOne'), ('Ceviche Alley', 'KaushanScript'), ('BICICLETAS PEPE', 'Anton'), ('ATELIER MAR', 'JosefinSans'), ('Hola Tacos', 'Pacifico'), ('SUNBURN SOUVENIRS', 'BebasNeue'), ('PERLA NAILS', 'Federo'), ('Galería Ortega', 'PlayfairDisplay'), ('DOMINO PARK CIGARS', 'Limelight'), ('ISLA PIZZA', 'AlfaSlabOne'), ('Coco Rico Juice', 'Pacifico'), ('GIMNASIO TITÁN', 'Anton'), ('THIRD WAVE COFFEE', 'Oswald'), ('Marea Raw Bar', 'KaushanScript'), ('SAGE BOOKS', 'PlayfairDisplay'), ('Panadería Sol', 'Lobster'), ('GOLDEN HOUR EYEWEAR', 'JosefinSans'), ('MOTO ISLA', 'Bungee'), ('Little Conch Bistro', 'Pacifico'), ('CORAL & CO', 'PlayfairDisplay'), ('TACO BRUJO', 'AlfaSlabOne'), ('NORTE COFFEE ROASTERS', 'Oswald'), ('ALMA YOGA', 'Federo'), ('PIXEL ARCADE', 'Righteous'), ('RUM & RADIO', 'Limelight'), ('Heladería Copo', 'KaushanScript'), ('DESIGN DEPOT', 'Montserrat')]
for s, f in SHOPS: place(text(s, f, 47, 600, 0, 1 if f == 'PoiretOne' else 0), 'shop')
for s, f, st in [('OPEN', 'TiltNeon', 0), ('Cocktails', 'Sacramento', 1), ('PIZZA', 'Monoton', 0), ('Bar', 'Pacifico', 0), ('TATTOO', 'TiltNeon', 0), ('ABIERTO', 'TiltNeon', 0), ('LIVE MUSIC', 'Monoton', 0), ('Mojitos', 'Sacramento', 1), ('CAFÉ', 'Monoton', 0), ('24 HRS', 'TiltNeon', 0)]: place(text(s, f, 60, None, 0, st), 'neon')
for s in ['OCEANFRONT DINING', 'BREAKFAST LUNCH DINNER', 'VACANCY', 'VALET', 'APARTMENTS', 'SE ALQUILA', 'FOR LEASE', 'LOBBY', 'PARKING', 'LADIES & MENS WEAR', 'CAFÉ CUBANO · PASTELITOS', 'JEWELRY · WATCHES · REPAIR', 'CIGARS · BEER · WINE · ICE', 'HAIR & NAILS', 'EXIT', 'PUBLIC PARKING', 'CLEARANCE 7\'-0"', 'RESTAURANT', 'POOL BAR', 'SELF STORAGE', 'AUTO GLASS · TIRES', 'WHOLESALE FLOWERS']: place(text(s, 'Oswald', 34, 500, 2), 'small')
for s in ['Miramar Court', 'The Palmetto', 'Villa Serena', 'Casa Delfín', 'Ocean Breeze', 'Las Brisas', 'The Euclidean', 'Sunset Arms', 'Flora Apts', 'La Paloma']: place(text(s, 'KaushanScript', 52), 'house')
for c in '0123456789': place(text(c, 'JosefinSans', 46, 700), 'digit')
for s in ['BANCO DEL ISTMO', 'MERIDIAN TRUST', 'BAYLINE CAPITAL', 'ALTAMAR', 'CORDELL & VEGA', 'SOLARA ENERGY', 'ONE TIDEWATER', 'NOVA ATLÁNTICA']: place(text(s, 'Montserrat', 48, 700, 4), 'tower')
for s in ['LUMA ARENA', 'TORRE DE LA LIBERTAD', 'MUSEUM']: place(text(s, 'Montserrat', 48, 800, 4), 'civic')
# posters, menus and window vinyls: their own colours
PAL = [('#f25f5c', '#ffe066', '#247ba0'), ('#0b3954', '#bfd7ea', '#ff6663'), ('#ff9f1c', '#fff', '#2ec4b6'), ('#2d3047', '#e0a458', '#fff'), ('#7b2d8b', '#f9c80e', '#ff4365'), ('#eee5d5', '#1d3557', '#e63946'), ('#06d6a0', '#073b4c', '#ffd166'), ('#111', '#ff2e88', '#22e0ff')]
def poster(w, h, i):
    a, b, c = PAL[i % len(PAL)]; t = Image.new('RGBA', (w, h), a); d = ImageDraw.Draw(t); k = i % 4
    if k == 0: d.ellipse((w * .15, h * .12, w * .85, h * .12 + w * .7), fill=b); [d.rectangle((0, h * (.42 + j * .05), w, h * (.44 + j * .05)), fill=a) for j in range(4)]
    if k == 1: [d.polygon([(w / 2, h * .45), (w * (.5 + .7 * __import__('math').cos(j * .5236)), h * .45 + w * .7 * __import__('math').sin(j * .5236)), (w * (.5 + .7 * __import__('math').cos(j * .5236 + .26)), h * .45 + w * .7 * __import__('math').sin(j * .5236 + .26))], fill=b) for j in range(12)]; d.ellipse((w * .3, h * .45 - w * .2, w * .7, h * .45 + w * .2), fill=c)
    if k == 2: [d.rectangle((w * (.1 + j * .16), h * (.55 - R.random() * .4), w * (.22 + j * .16), h * .62), fill=b if j % 2 else c) for j in range(5)]
    if k == 3: [d.arc((w * (.5 - r), h * .38 - w * r, w * (.5 + r), h * .38 + w * r), 0, 360, b, 5) for r in (.12, .2, .28, .36)]; d.ellipse((w * .42, h * .38 - w * .08, w * .58, h * .38 + w * .08), fill=c)
    W = [('NOCHE', 'DE SON'), ('HAPPY', 'HOUR'), ('SUNSET', 'SESSIONS'), ('SALSA', 'FRIDAYS'), ('ART', 'WEEKEND'), ('FERIA', 'DEL MAR'), ('TROPICAL', 'BRUNCH'), ('REGATTA', '2026')][i % 8]
    for j, s in enumerate(W):
        px = 38
        while ImageDraw.Draw(t).textlength(s, font('Anton', px)) > w * .84: px -= 2
        d.text((w / 2, h * (.68 + j * .15)), s, b if j else '#fff' if a != '#eee5d5' else c, font('Anton', px), anchor='mm')
    [d.rectangle((w * .2, h * (.93 + j * .025), w * .8, h * (.935 + j * .025)), fill=b) for j in range(2)]; return t
for i in range(10): place(poster(110, 160, i), 'poster')
def menu(w, h, i):
    dark = i % 2; t = Image.new('RGBA', (w, h), '#20262a' if dark else '#f6f0e2'); d = ImageDraw.Draw(t); c = '#efe8d8' if dark else '#2a211b'; d.rectangle((4, 4, w - 5, h - 5), outline=c); d.text((w / 2, 18), ['MENÚ', 'BRUNCH', 'MARISCOS', 'COCTELES'][i % 4], c, font('Limelight', 17), anchor='mm'); f = font('Oswald', 8)
    IT = 'Ceviche clásico|Ropa vieja|Pan con lechón|Mahi tacos|Yuca frita|Grouper sandwich|Tostones|Vaca frita|Arroz con pollo|Key lime pie|Flan de coco|Café con leche|Mojito|Stone crab|Medianoche|Picadillo'.split('|')
    for j in range(int((h - 40) / 11)): d.text((10, 34 + j * 11), R.choice(IT), c, f, anchor='lm'); d.text((w - 10, 34 + j * 11), str(R.randint(6, 38)), c, f, anchor='rm')
    return t
for i in range(6): place(menu(110, 160, i), 'menu')
def vinyl(i):  # a bright shop board: ground colour, stripe, words
    a, b, c = PAL[(i * 3 + 1) % len(PAL)]; t = Image.new('RGBA', (300, 64), a); d = ImageDraw.Draw(t); d.rectangle((0, 54, 300, 64), fill=c); d.text((150, 27), ['BEACHWEAR 50% OFF', 'ATM · CASH · ICE', 'FRESH COCONUTS', 'SOUVENIRS · GIFTS', 'JUGOS NATURALES', 'PHONE REPAIR', 'BIKE & SCOOTER', 'CUBAN SANDWICHES'][i], b, font('Anton', 32), anchor='mm'); return t
for i in range(8): place(vinyl(i), 'board')
def tag(i):  # street art scrawl on back walls and shutters
    t = Image.new('RGBA', (220, 90), (255, 255, 255, 0)); d = ImageDraw.Draw(t); q = font(['Bungee', 'KaushanScript', 'Pacifico', 'Bungee'][i], 52); s = ['KOKO', 'ola305', 'marz', 'ZUMO'][i]; a, b, c = PAL[i * 2 % 8]; d.text((112, 44), s, b, q, anchor='mm', stroke_width=7, stroke_fill=c); d.text((108, 41), s, a, q, anchor='mm', stroke_width=2, stroke_fill='#111'); return t
for i in range(4): place(tag(i), 'tag')
pack(); print({k: len(v) for k, v in out.items()})
im.save('public/biscayne/facade/signs.webp', quality=88, method=6); json.dump(out, open('src/biscayne/build/signs.json', 'w'), separators=(',', ':')); prev = Image.new('RGB', (N, N), (40, 44, 60)); prev.paste(im, (0, 0), im); prev.save('assets-src/biscayne/buildings/signs_preview.jpg')
