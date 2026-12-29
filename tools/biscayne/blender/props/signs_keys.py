"""Small print of the Keys, painted into the rest of the empty room of signs.png (after signs.mjs and signs2.py): highway signs, mile markers, the welcome board, signs on poles, planks along the road. Every shop is invented; places and road numbers are real.
 venv python signs_keys.py -> assets-src/biscayne/props/build/{signs.png,signs.json} and public/biscayne/props/signs.webp"""
import json, os, random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); B = ROOT + '/assets-src/biscayne/props/build'; OUT = ROOT + '/public/biscayne/props'; FF = ROOT + '/assets-src/biscayne/buildings/fonts/'
im = Image.open(B + '/signs.png').convert('RGB'); at = json.load(open(B + '/signs.json')); S = '/System/Library/Fonts/Supplemental/'; K = 4
def F(n, s):
    p = {'cond': S + 'DIN Condensed Bold.ttf', 'bold': S + 'Arial Bold.ttf', 'narrow': S + 'Arial Narrow Bold.ttf', 'round': S + 'Arial Rounded Bold.ttf'}.get(n) or next(FF + n + e for e in ('.ttf', '-Regular.ttf') if os.path.exists(FF + n + e)); return ImageFont.truetype(p, max(4, int(s)))
OLD = dict(k_bait=1.0, k_motel=.7, k_diner=1.0, k_gas=.45, k_ice=.8, k_lp=.6, k_catch=1.0, k_marina=.8, t_luna=1.0, t_fish=1.1, t_marine=.9, t_liq=1.2, t_dive=.9, t_rooms=1.3, t_claws=.8, t_us1=.35, t_phone=1.1); OLD.update({f'k_plank{i}': (.9, .5, 1.2, .7, 1.0, .4, .8, 1.1)[i] for i in range(8)})
def years(t, n, much):
    """what thirty summers do to a face out of doors: paint chalks and goes pale, most at the top; rust runs from the screws; road dust lies on the lower edge; here and there the paint has lifted"""
    r = random.Random(sum(map(ord, n)) * 7919); w, h = t.size; grain = Image.effect_noise((w // 3 + 1, h // 3 + 1), 60).resize((w, h)); blot = Image.effect_noise((w // 40 + 2, h // 40 + 2), 90).resize((w, h), Image.BICUBIC)
    top = Image.linear_gradient('L').resize((w, h)); pale = Image.composite(Image.new('L', (w, h), int(34 * much)), Image.new('L', (w, h), int(70 * much)), top)
    t = Image.composite(Image.new('RGB', (w, h), (203, 196, 178)), t, pale); t = Image.composite(Image.new('RGB', (w, h), (214, 208, 192)), t, blot.point(lambda v: int(max(0, v - 150) * .55 * much))); t = Image.composite(Image.new('RGB', (w, h), (92, 80, 62)), t, blot.point(lambda v: int(max(0, 104 - v) * .45 * much)))
    mask = Image.new('L', (w, h), 0); d = ImageDraw.Draw(mask)
    for sx, sy in [(.04, .06), (.96, .06), (.5, .04), (.04, .92), (.96, .92)] + [(r.uniform(.08, .92), 0) for _ in range(int(4 * much))]:
        x, y = sx * w, sy * h; L = r.uniform(.12, .55) * h * much; q = r.uniform(.004, .011) * w + 2
        d.ellipse([x - q, y - q, x + q, y + q], fill=190)
        for i in range(24): u = i / 24; d.line([(x + math.sin(u * 7 + sx * 9) * q * .2, y + L * u), (x + math.sin((u + 1 / 24) * 7 + sx * 9) * q * .2, y + L * (u + 1 / 24))], fill=int(150 * (1 - u)), width=max(1, int(q * (1.3 - u))))
    for _ in range(int(26 * much)): x, y, q = r.uniform(0, w), r.choice((r.uniform(0, h), r.uniform(.86 * h, h))), r.uniform(1.5, 7); d.polygon([(x + math.cos(a) * q * r.uniform(.5, 1.6), y + math.sin(a) * q * r.uniform(.4, 1.1)) for a in (0, 1.3, 2.5, 3.8, 5.1)], fill=int(r.uniform(90, 200)))
    t = Image.composite(Image.new('RGB', (w, h), (122, 74, 42)), t, mask.filter(ImageFilter.GaussianBlur(1.4)))
    low = Image.linear_gradient('L').resize((w, h)).point(lambda v: int(max(0, v - 196) * 1.5 * min(much, 1))); t = Image.composite(Image.new('RGB', (w, h), (132, 118, 92)), t, low)
    return Image.composite(Image.new('RGB', (w, h), (120, 114, 100)), t, grain.point(lambda v: int(abs(v - 128) * .5 * much)))
def tile(n, x, y, w, h, bg, draw):
    t = Image.new('RGB', (w * K, h * K), bg); d = ImageDraw.Draw(t); draw(d, w, h)
    if n in OLD: t = years(t, n, OLD[n])
    im.paste(t.resize((w, h), Image.LANCZOS), (x, y)); at[n] = [x, y, x + w, y + h]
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
# --- tall signs of other decades, and small print of the roadside; in the last free corners of the sheet
def luna(d, w, h):  # enamel: the yellow store on the highway
    bx(d, 0, 0, w, h, '#c9a94a'); d.rectangle([0, 112 * K, w * K, 146 * K], fill='#e8e2cd'); bx(d, 5, 5, w - 5, h - 5, None, 12, '#7d2f24', 2.6); el(d, 44, 40, 24, 24, '#e8e2cd'); el(d, 54, 34, 21, 21, '#c9a94a')
    tx(d, 'MERCADO', w / 2 + 28, 36, 'AlfaSlabOne', 40, '#7d2f24', w - 100); tx(d, 'LUNA', w / 2 + 6, 82, 'AlfaSlabOne', 52, '#7d2f24', w - 40); tx(d, 'ICE · BAIT · CAFE CUBANO · LOTTO', w / 2, 129, 'Oswald', 21, '#27323c', w - 24); tx(d, 'envios a toda America', w / 2, 157, 'Pacifico', 15, '#5b231b', w - 40)
tile('t_luna', 401, 229, 366, 170, '#c9a94a', luna)
def fish(d, w, h):
    bx(d, 0, 0, w, h, '#e6e4d8'); d.rectangle([0, 0, w * K, 44 * K], fill='#26556b'); tx(d, "CAPTAIN RAE'S", w / 2, 23, 'Righteous', 30, '#f1ead6', w - 16); tx(d, 'FISH HOUSE', w / 2, 74, 'AlfaSlabOne', 40, '#a8382b', w - 20); pg(d, [(58, 114), (96, 98), (158, 100), (196, 112), (224, 98), (219, 114), (224, 130), (196, 116), (158, 128), (96, 130)], '#26556b'); el(d, 84, 110, 4, 4, '#e6e4d8'); tx(d, 'SMOKED DIP', 250, 108, 'narrow', 15, '#27323c', 90); tx(d, 'EAT IN · TAKE OUT', 250, 126, 'narrow', 13, '#27323c', 92)
tile('t_fish', 701, 789, 298, 138, '#e6e4d8', fish)
def marine(d, w, h):  # a reader board: letters have blown away
    bx(d, 0, 0, w, h, '#e4e2d8'); d.rectangle([0, 0, w * K, 40 * K], fill='#8c2f25'); tx(d, "DUTCH'S OUTBOARD", w / 2, 21, 'Anton', 25, '#eee8d8', w - 16); [d.line([(8 * K, y * K), ((w - 8) * K, y * K)], fill='#a9a99f', width=K) for y in (68, 94, 120)]
    for y, row, gone in ((57, 'WE FIX WHAT THE', ()), (83, 'SALT BREAKS', (7,)), (109, 'PROPS  LOWER UNITS', (12,))):
        q = 17; x = w / 2 - len(row) * 12.6 / 2
        for i, c in enumerate(row):
            if i not in gone: tx(d, c, x + i * 12.6 + 6, y + (1.6 if (i * 7 + y) % 11 == 0 else 0), 'cond', 24, '#15191c')
tile('t_marine', 601, 1925, 298, 122, '#e4e2d8', marine)
def liq(d, w, h):
    bx(d, 0, 0, w, h, '#1f4a52'); [pg(d, [(w / 2, 62), (w / 2 + 170 * math.cos(a), 62 + 170 * math.sin(a)), (w / 2 + 170 * math.cos(a + .16), 62 + 170 * math.sin(a + .16))], '#2b5c63') for a in (i * .42 for i in range(15))]; el(d, w / 2, 58, 34, 34, '#d99a3c'); pg(d, [(w / 2 - 18, 40), (w / 2 + 18, 40), (w / 2, 62)], '#efe6cf'); d.line([(w / 2 * K, 62 * K), (w / 2 * K, 80 * K)], fill='#efe6cf', width=3 * K)
    tx(d, 'LIQUOR', w / 2, 122, 'BebasNeue', 56, '#f0e3c0', w - 16); tx(d, 'Package Store', w / 2, 157, 'Pacifico', 18, '#e7b45a', w - 16); tx(d, 'COLD BEER', w / 2, 184, 'Oswald', 20, '#f0e3c0', w - 16)
tile('t_liq', 1, 729, 158, 198, '#1f4a52', liq)
def dive(d, w, h):
    bx(d, 0, 0, w, h, '#b33126'); pg(d, [(0, 0), (20, 0), (w, h * .36), (w, h * .36 + 24)], '#e9e6da'); [tx(d, c, w / 2, 92 + i * 32, 'AlfaSlabOne', 36, '#f4f1e6', None, 'mm', ('#4b140f', 1.4)) for i, c in enumerate('DIVE')]
tile('t_dive', 1781, 1477, 118, 214, '#b33126', dive)
def rooms(d, w, h): bx(d, 0, 0, w, h, '#2c3a40'); bx(d, 4, 4, w - 4, h - 4, None, 6, '#9fb7ad', 1.6); [tx(d, c, w / 2, 36 + i * 45, 'Righteous', 42, '#d8d3bd') for i, c in enumerate('ROOMS')]; tx(d, 'by week', w / 2, h - 30, 'Pacifico', 17, '#d68a6a', w - 10)
tile('t_rooms', 1201, 497, 78, 290, '#2c3a40', rooms)
def claws(d, w, h): bx(d, 0, 0, w, h, '#e7e0cc'); [d.line([(0, y * K), (w * K, y * K)], fill='#cfc6ab', width=K) for y in (28, 56, 84)]; tx(d, 'STONE CRAB', w / 2, 30, 'Bungee', 25, '#8c2f25', w - 14); tx(d, 'claws', w / 2 - 8, 66, 'Lobster', 36, '#1f4a52', w - 30); tx(d, 'FRI  SAT  ½ MI', w / 2, 97, 'Staatliches', 20, '#222', w - 16)
tile('t_claws', 1861, 189, 186, 110, '#e7e0cc', claws)
def sale(d, w, h):  # a flap of cardboard and a thick marker
    bx(d, 0, 0, w, h, '#a98a5d'); [d.line([(x * K, 0), ((x + 3) * K, h * K)], fill='#9d7f55', width=K) for x in range(6, w, 9)]; tx(d, 'FOR SALE', w / 2, 28, 'Staatliches', 38, '#191713', w - 16); tx(d, '18ft SKIFF  runs good', w / 2, 58, 'narrow', 19, '#191713', w - 16); tx(d, '$4200 obo  555-0142', w / 2, 82, 'narrow', 21, '#191713', w - 14)
tile('t_sale', 1797, 925, 250, 98, '#a98a5d', sale)
def us1(d, w, h): bx(d, 0, 0, w, h, '#141414'); shield(d, w / 2, h / 2 + 2, 76); tx(d, '1', w / 2, h / 2 + 12, 'Anton', 48, '#111')
tile('t_us1', 657, 1, 126, 98, '#141414', us1)
def phone(d, w, h): bx(d, 0, 0, w, h, '#1d4f8c'); tx(d, 'TELEPHONE', w / 2, 30, 'bold', 20, '#eef1f4', w - 14); bx(d, w / 2 - 30, 52, w / 2 + 30, 60, '#eef1f4', 4); [bx(d, w / 2 + s * 30 - 9, 52, w / 2 + s * 30 + 9, 74, '#eef1f4', 5) for s in (-1, 1)]
tile('t_phone', 1321, 1477, 138, 86, '#1d4f8c', phone)
im.save(B + '/signs.png'); json.dump(at, open(B + '/signs.json', 'w')); im.save(OUT + '/signs.webp', quality=82, method=6); print(os.path.getsize(OUT + '/signs.webp') // 1024, 'KB'); im.crop((0, 800, 2048, 2048)).save('/tmp/keys_signs.jpg') if os.environ.get('LOOK') else None; im.crop((1700, 280, 2048, 1200)).save('keys_signs2.jpg') if os.environ.get('LOOK') else None
