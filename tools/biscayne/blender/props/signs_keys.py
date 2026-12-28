"""Small print of the Keys, painted into the rest of the empty room of signs.png (after signs.mjs and signs2.py): highway signs, mile markers, the welcome board, signs on poles, planks along the road. Every shop is invented; places and road numbers are real.
 venv python signs_keys.py -> assets-src/biscayne/props/build/{signs.png,signs.json} and public/biscayne/props/signs.webp"""
import json, os, random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); B = ROOT + '/assets-src/biscayne/props/build'; OUT = ROOT + '/public/biscayne/props'; FF = ROOT + '/assets-src/biscayne/buildings/fonts/'
im = Image.open(B + '/signs.png').convert('RGB'); at = json.load(open(B + '/signs.json')); S = '/System/Library/Fonts/Supplemental/'; K = 4
def F(n, s):
    p = {'cond': S + 'DIN Condensed Bold.ttf', 'bold': S + 'Arial Bold.ttf', 'narrow': S + 'Arial Narrow Bold.ttf', 'round': S + 'Arial Rounded Bold.ttf'}.get(n) or next(FF + n + e for e in ('.ttf', '-Regular.ttf') if os.path.exists(FF + n + e)); return ImageFont.truetype(p, max(4, int(s)))
def tile(n, x, y, w, h, bg, draw):
    t = Image.new('RGB', (w * K, h * K), bg); d = ImageDraw.Draw(t); draw(d, w, h); im.paste(t.resize((w, h), Image.LANCZOS), (x, y)); at[n] = [x, y, x + w, y + h]
def tx(d, s, x, y, f, size, c, fit=None, a='mm', edge=None):
    q = F(f, size * K)
    while fit and d.textlength(s, font=q) > fit * K: size *= .96; q = F(f, size * K)
    d.text((x * K, y * K), s, font=q, fill=c, anchor=a, **(dict(stroke_width=int(edge[1] * K), stroke_fill=edge[0]) if edge else {}))
bx = lambda d, a, b, c, e, f=None, r=0, o=None, w=0: d.rounded_rectangle([a * K, b * K, c * K, e * K], r * K, fill=f, outline=o, width=int(w * K)); el = lambda d, x, y, a, b, f: d.ellipse([(x - a) * K, (y - b) * K, (x + a) * K, (y + b) * K], fill=f); pg = lambda d, P, f: d.polygon([(x * K, y * K) for x, y in P], fill=f)
def shield(d, x, y, s, no='1'):  # US route: white shield on black
    P = [(-.5, -.42), (-.32, -.5), (0, -.42), (.32, -.5), (.5, -.42), (.46, -.2), (.52, .1), (.36, .36), (0, .52), (-.36, .36), (-.52, .1), (-.46, -.2)]; bx(d, x - s * .58, y - s * .58, x + s * .58, y + s * .58, '#101010', 3); pg(d, [(x + a * s, y + b * s) for a, b in P], '#f4f4f0'); tx(d, no, x, y + s * .02, 'cond', s * .82, '#101010')
def green(rows, no=None, foot=None, ground='#0a6b3d'):
    def f(d, w, h):
        bx(d, 0, 0, w, h, ground); bx(d, 4, 4, w - 4, h - 4, None, 9, '#f2f5f2', 2.4); y0 = 12
        if no: shield(d, 32, 32, 40); tx(d, no, 62, 34, 'narrow', 26, '#f5f8f5', w - 80, 'lm'); y0 = 58
        n = len(rows); H = (h - y0 - 10) / n
        for i, r in enumerate(rows):
            y = y0 + H * (i + .5)
            if len(r) == 2: tx(d, r[0], 16, y, 'narrow', min(38, H * .82), '#f5f8f5', w - 76, 'lm'); tx(d, r[1], w - 16, y, 'narrow', min(38, H * .82), '#f5f8f5', None, 'rm')
            else: tx(d, r[0], w / 2, y, 'narrow', min(38, H * .82), '#f5f8f5', w - 28)
    return f
X0 = 1793
tile('kg_city', X0, 300, 255, 156, '#0a6b3d', green([('Miami', '5'), ('Miami Beach', '9')], 'NORTH')); tile('kg_last', X0, 456, 255, 156, '#0a6b3d', green([('Brickell', '4'), ('Downtown', '5')], 'NORTH')); tile('kg_keys', X0, 612, 255, 156, '#0a6b3d', green([('Key Largo',), ('Overseas Hwy',)], 'SOUTH'))
def shut(d, w, h): bx(d, 0, 0, w, h, '#e8701a'); bx(d, 4, 4, w - 4, h - 4, None, 9, '#111', 2.4); [tx(d, s, w / 2, y, 'cond', 44, '#111', w - 26) for s, y in (('BRIDGE OUT AHEAD', 36), ('NO TRAFFIC PAST MM 99', 80), ('LOCAL ACCESS ONLY', 122))]
tile('kg_shut', X0, 768, 255, 156, '#e8701a', shut)
def croc(d, w, h):
    bx(d, 0, 0, w, h, '#f2c21c'); bx(d, 5, 5, w - 5, h - 5, None, 8, '#111', 3); y = 62; pg(d, [(34, y + 10), (58, y - 4), (90, y - 12), (150, y - 14), (190, y - 6), (228, y + 16), (190, y + 12), (150, y + 14), (96, y + 14), (60, y + 14)], '#111'); [pg(d, [(x, y + 10), (x + 14, y + 10), (x + 8 + e, y + 28), (x - 4 + e, y + 28)], '#111') for x, e in ((84, -5), (148, 5))]; [pg(d, [(96 + i * 9, y - 11), (100 + i * 9, y - 19), (105 + i * 9, y - 12)], '#111') for i in range(8)]; el(d, 62, y - 2, 2.5, 2.5, '#f2c21c'); tx(d, 'CROCODILE CROSSING', w / 2, 116, 'cond', 34, '#111', w - 30); tx(d, 'NEXT 2 MILES', w / 2, 142, 'cond', 22, '#111')
tile('k_croc', 1792, 1024, 256, 160, '#f2c21c', croc)
def welcome(d, w, h):  # sunset over the bay, a heron, two palms: painted boards
    for i in range(h * K): q = i / (h * K); c = [(26, 74, 112), (232, 106, 74), (246, 190, 92)]; u = min(1, q / .62) * 1.0; a = [c[0][j] + (c[1][j] - c[0][j]) * min(1, u * 1.6) if u < .62 else c[1][j] + (c[2][j] - c[1][j]) * (u - .62) / .38 for j in range(3)]; d.line([(0, i), (w * K, i)], fill=tuple(int(v) for v in a))
    el(d, w * .5, h * .66, 34, 34, '#fbe7a6'); d.rectangle([0, h * .66 * K, w * K, h * K], fill='#1c6d7c'); [bx(d, w * .5 - 40 + i * 5, h * .69 + i * 9, w * .5 + 40 - i * 5, h * .69 + i * 9 + 2.4, '#f5cf86', 1) for i in range(5)]
    for x, s in ((44, 1), (76, .78), (w - 40, .95)):
        d.line([(x * K, h * K), ((x + 7) * K, (h - 60 * s) * K), ((x + 12) * K, (h - 104 * s) * K)], fill='#143038', width=5 * K); [pg(d, [(x + 12, h - 104 * s), (x + 12 + math.cos(a) * 20 * s, h - 104 * s + math.sin(a) * 15 * s - 6 * s), (x + 12 + math.cos(a) * 40 * s, h - 104 * s + math.sin(a) * 22 * s + 9 * s)], '#143038') for a in (-3.3, -2.7, -2.1, -1.2, -.6, 0, .4, 2.9)]
    X = w - 96; d.line([(X * K, (h - 4) * K), (X * K, (h - 40) * K)], fill='#143038', width=2 * K); el(d, X + 2, h - 50, 13, 8, '#143038'); d.line([((X + 12) * K, (h - 54) * K), ((X + 10) * K, (h - 72) * K), ((X + 17) * K, (h - 82) * K)], fill='#143038', width=4 * K, joint='curve'); pg(d, [(X + 14, h - 85), (X + 40, h - 79), (X + 15, h - 78)], '#143038')
    tx(d, 'welcome to', w / 2 - 70, 26, 'Pacifico', 24, '#fdf3d8'); tx(d, 'Key Largo', w / 2, 68, 'Pacifico', 66, '#fdf6e4', w - 150, 'mm', ('#17384a', 2.5)); bx(d, w / 2 - 128, h - 27, w / 2 + 128, h - 7, '#fdf3d8', 5); tx(d, 'SLOW DOWN. THE FISH ARE NOT IN A HURRY.', w / 2, h - 16.5, 'narrow', 13, '#17384a', 244); bx(d, 1.5, 1.5, w - 1.5, h - 1.5, None, 0, '#f5efdf', 4)
tile('k_welcome', 1280, 840, 513, 184, '#1a4a70', welcome)
for i, n in enumerate(('103', '104')):
    def mm(d, w, h, n=n): bx(d, 0, 0, w, h, '#0a6b3d'); bx(d, 1.5, 1.5, w - 1.5, h - 1.5, None, 3, '#f2f5f2', 1.4); tx(d, 'MM', w / 2, 20, 'narrow', 17, '#f5f8f5'); [tx(d, c, w / 2, 48 + j * 33, 'narrow', 36, '#f5f8f5') for j, c in enumerate(n)]
    tile(f'k_mm{i}', 1200 + i * 40, 788, 40, 140, '#0a6b3d', mm)
# --- on poles
def bait(d, w, h): bx(d, 0, 0, w, h, '#f6d23a'); bx(d, 3, 3, w - 3, h - 3, None, 0, '#b3221f', 3); tx(d, 'LIVE', w / 2, 38, 'AlfaSlabOne', 52, '#b3221f', w - 24); tx(d, 'BAIT', w / 2, 92, 'AlfaSlabOne', 68, '#b3221f', w - 20); bx(d, 0, 128, w, 162, '#1d3f73'); tx(d, 'TACKLE · ICE · BEER', w / 2, 145, 'Oswald', 21, '#fff', w - 14); tx(d, 'OPEN 5 AM', w / 2, 184, 'Anton', 34, '#1d3f73', w - 20); tx(d, 'fish lie, we don\'t', w / 2, 216, 'Pacifico', 17, '#b3221f')
tile('k_bait', 0, 1584, 200, 232, '#f6d23a', bait)
def motel(d, w, h):
    bx(d, 0, 0, w, h, '#0d2b3a'); bx(d, 4, 4, w - 4, h - 4, None, 10, '#35e0d2', 2.4); tx(d, 'Pelican', w / 2, 36, 'Pacifico', 42, '#ff6f9c'); tx(d, 'Perch', w / 2 + 14, 78, 'Pacifico', 42, '#ff6f9c'); [tx(d, c, 32 + i * 34, 128, 'Righteous', 48, '#ffd15a') for i, c in enumerate('MOTEL')]; tx(d, 'POOL · KITCHENS · COLOR TV', w / 2, 170, 'Oswald', 16, '#e9f2ee', w - 20); bx(d, 24, 188, w - 24, 218, '#081a24', 4, '#ff4a3a', 1.6); tx(d, 'VACANCY', w / 2, 203, 'TiltNeon', 25, '#ff5b45')
tile('k_motel', 200, 1584, 200, 232, '#0d2b3a', motel)
def diner(d, w, h): bx(d, 0, 0, w, h, '#e9f1ee'); d.rectangle([0, 0, w * K, 26 * K], fill='#d9583f'); [d.rectangle([x * K, 0, (x + 12) * K, 26 * K], fill='#f6f3ea') for x in range(12, w, 24)]; tx(d, 'the', 44, 48, 'Pacifico', 22, '#1f6f78'); tx(d, 'CONCH', w / 2, 82, 'Righteous', 58, '#d9583f', w - 22); tx(d, 'KETTLE', w / 2, 128, 'Righteous', 52, '#1f6f78', w - 22); bx(d, 10, 156, w - 10, 224, '#fbfaf4', 2, '#1f6f78', 1.6); [tx(d, s, w / 2, 170 + i * 20, 'narrow', 18, '#222', w - 30) for i, s in enumerate(('FISH SANDWICH 14', 'KEY LIME PIE 7', 'YES WE HAVE A/C'))]
tile('k_diner', 400, 1584, 200, 232, '#e9f1ee', diner)
def gas(d, w, h):
    bx(d, 0, 0, w, h, '#f4f3ee'); d.rectangle([0, 0, w * K, 62 * K], fill='#1c7f8c'); el(d, 28, 32, 17, 17, '#f6d23a'); tx(d, 'GULF BREEZE', 52, 25, 'Anton', 24, '#fff', w - 60, 'lm'); tx(d, 'fuel', 52, 48, 'Pacifico', 15, '#fff', None, 'lm')
    for i, (a, b) in enumerate((('REG', '3.59'), ('PLUS', '3.99'), ('DIESEL', '4.19'))): y = 90 + i * 50; tx(d, a, 10, y, 'narrow', 21, '#1c2b33', 60, 'lm'); bx(d, 74, y - 20, w - 8, y + 20, '#14181a', 3); tx(d, b, (66 + w) / 2, y, 'Oswald', 34, '#ffb03a')
tile('k_gas', 0, 1816, 170, 232, '#f4f3ee', gas)
def ice(d, w, h): bx(d, 0, 0, w, h, '#eef2f4'); tx(d, 'ICE', w / 2, h * .47, 'Anton', 92, '#1b62ad', w - 20); [d.polygon([((x + a) * K, (y + b) * K) for a, b in ((0, -9), (3, -3), (9, 0), (3, 3), (0, 9), (-3, 3), (-9, 0), (-3, -3))], fill='#8cc1e6') for x, y in ((18, 22), (w - 18, 26), (24, h - 20), (w - 22, h - 22))]
tile('k_ice', 170, 1816, 150, 116, '#eef2f4', ice)
def gas2(d, w, h): bx(d, 0, 0, w, h, '#d8dcda'); bx(d, 6, 6, w - 6, h - 6, '#b3221f', 6); tx(d, 'PROPANE', w / 2, 40, 'Anton', 40, '#fff', w - 24); tx(d, 'TANK EXCHANGE', w / 2, 74, 'Oswald', 20, '#fff', w - 24); tx(d, 'NO SMOKING', w / 2, 98, 'narrow', 15, '#ffd9d2')
tile('k_lp', 170, 1932, 150, 116, '#d8dcda', gas2)
def scale(d, w, h): bx(d, 0, 0, w, h, '#1d4f73'); tx(d, "TODAY'S CATCH", w / 2, 26, 'AlfaSlabOne', 26, '#f6efd9', w - 18); tx(d, 'Ocean Bay Docks', w / 2, 58, 'Pacifico', 24, '#f6c94a', w - 18); tx(d, 'KEY LARGO, FLORIDA', w / 2, 92, 'Oswald', 19, '#f6efd9', w - 18)
tile('k_catch', 320, 1816, 280, 116, '#1d4f73', scale)
def dock(d, w, h): bx(d, 0, 0, w, h, '#f1efe6'); bx(d, 3, 3, w - 3, h - 3, None, 0, '#1b3f66', 2.5); tx(d, 'MARINA', w / 2, 34, 'Anton', 44, '#1b3f66', w - 24); tx(d, 'FUEL · RAMP · BAIT · SHOWERS', w / 2, 72, 'Oswald', 20, '#b3221f', w - 24); tx(d, 'NO WAKE. NO KIDDING.', w / 2, 97, 'narrow', 16, '#333')
tile('k_marina', 320, 1932, 280, 116, '#f1efe6', dock)
P = [('FRESH SHRIMP', 'STONE CRAB · HOGFISH', '#f4efe0', '#a83224'), ('KEY LIME PIE', 'ON A STICK', '#cfe3b8', '#2f5a34'), ('FISHING', 'CHARTERS · CALL LOU', '#1f4f7a', '#f7f0dc'), ('KAYAKS', 'BY THE HOUR', '#e8a02c', '#23313a'), ('HONEY', 'BOILED PEANUTS', '#7a3b22', '#f5dfa8'), ('PRIVATE ROAD', 'SLOW · KIDS · CHICKENS', '#e9e6da', '#22313a'), ('THRIFT', 'SAT & SUN', '#d95d43', '#fbf3dc'), ('BOAT SLIP', 'FOR RENT · ASK INSIDE', '#f2f1ea', '#1b5f8a')]
for i, (a, b, g, c) in enumerate(P):
    def plank(d, w, h, a=a, b=b, g=g, c=c): bx(d, 0, 0, w, h, g); tx(d, a, w / 2, 39, ['AlfaSlabOne', 'Lobster', 'Bungee', 'Righteous', 'AlfaSlabOne', 'Anton', 'BebasNeue', 'Staatliches'][i], 46, c, w - 22); tx(d, b, w / 2, 80, 'Oswald', 23, c, w - 26); [d.line([(0, y * K), (w * K, y * K)], fill=tuple(int(v * .7) for v in Image.new('RGB', (1, 1), g).getpixel((0, 0))), width=K) for y in (h * .33, h * .66)]
    tile(f'k_plank{i}', 900 + (i % 4) * 287, 1840 + i // 4 * 104, 287, 104, g, plank)
im.save(B + '/signs.png'); json.dump(at, open(B + '/signs.json', 'w')); im.save(OUT + '/signs.webp', quality=82, method=6); print(os.path.getsize(OUT + '/signs.webp') // 1024, 'KB'); im.crop((0, 800, 2048, 2048)).save('/tmp/keys_signs.jpg') if os.environ.get('LOOK') else None; im.crop((1700, 280, 2048, 1200)).save('keys_signs2.jpg') if os.environ.get('LOOK') else None
