"""Painted name boards of the shops in the Keys: two pictures of 1024 x 512, three boards across and seven down, 42 names (keys_front.ts `board`). All names are invented.
venv python keys_boards.py -> public/biscayne/facade/m12.webp, m13.webp, src/biscayne/build/keys_boards.json (ground and letter colour of each board)   (then tools/biscayne/first.py)
A board is read from 40 m: letters as large as the board allows, a heavy face, ground and letters at least 5 : 1 in brightness, a rim; the paint has weathered a little, not washed out."""
import os, random, math, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); F = ROOT + '/assets-src/biscayne/buildings/fonts/'; K = 3; W, H = 512, 102.4; NAMES = 42
def font(f, s, w=None):
    q = ImageFont.truetype(F + f + ('.ttf' if os.path.exists(F + f + '.ttf') else '-Regular.ttf'), int(s))
    if w: q.set_variation_by_axes([w])
    return q
def fish(d, x, y, s, c, flip=1):
    P = lambda *q: [(x + a * s * flip, y + b * s) for a, b in q]; t = [i / 14 * math.pi for i in range(15)]; d.polygon(P(*[(math.cos(a), -.42 * math.sin(a)) for a in t], *[(-math.cos(a), .38 * math.sin(a)) for a in t]), fill=c); d.polygon(P((-.8, 0), (-1.45, -.5), (-1.25, 0), (-1.45, .5)), fill=c); d.polygon(P((.2, -.3), (-.4, -.72), (-.5, -.2)), fill=c)
def palm(d, x, y, s, c):
    t = [i / 12 for i in range(13)]; d.line([(x + .28 * s * q ** 2, y - s * .82 * q) for q in t], fill=c, width=int(s * .11), joint='curve'); X, Y = x + .28 * s, y - s * .82
    for a, l in ((-2.75, .5), (-3.3, .52), (-2.2, .48), (-1.57, .4), (-.95, .48), (-.4, .5), (.15, .52)): P = [(X + math.cos(a) * l * s * q, Y + math.sin(a) * l * s * q * .8 + .34 * s * q * q) for q in t]; w = [math.sin(q * 3.0 + .12) * s * .1 for q in t]; d.polygon([(p[0], p[1] - k * .4) for p, k in zip(P, w)] + [(p[0], p[1] + k) for p, k in zip(P[::-1], w[::-1])], fill=c)
def flag(d, x, y, w, h, ground): d.rectangle([x, y, x + w, y + h], fill='#b3221f'); d.polygon([(x, y), (x + w * .26, y), (x + w, y + h * .78), (x + w, y + h), (x + w * .74, y + h), (x, y + h * .22)], fill='#f6f3ea')
def lobster(d, x, y, s, c):
    for i in range(6): d.ellipse([x - s * (.2 - i * .014), y + s * (i * .15 - .1), x + s * (.2 - i * .014), y + s * (i * .15 + .1)], fill=c)
    [d.polygon([(x, y + s * .75), (x + a * s, y + s * 1.05), (x + a * s * .4, y + s * 1.1)], fill=c) for a in (-.3, .3)]; [d.arc([x - (s * .9 if e < 0 else 0), y - s * .75, x + (0 if e < 0 else s * .9), y + s * .15], 90 if e < 0 else 270, 270 if e < 0 else 90, fill=c, width=max(2, int(s * .11))) for e in (-1, 1)]
    [d.line([(x, y + j * s * .15), (x + e * s * .46, y + j * s * .15 + s * .16)], fill=c, width=max(2, int(s * .09))) for e in (-1, 1) for j in range(4)]
# grounds: dark and saturated with pale letters, or pale with almost black letters
NAVY, TEAL, RED, GREEN, INK, BLUE, PLUM, BROWN = '#132a4a', '#0e4d55', '#96261a', '#1d4a33', '#202328', '#17497c', '#5b1f42', '#4a2c18'
CREAM, WHITE, YELLOW, AQUA = '#f6ecd0', '#f8f6ef', '#f4c22c', '#cfe7df'
PALE, GOLD = '#fdf6e2', '#ffd450'
B = [  # ground, letters, line below, words, face, text of the line, picture
    (YELLOW, '#7c130c', INK, 'BIG SNAPPER', 'AlfaSlabOne', 'LIVE BAIT · TACKLE · ICE', 'fish'), (WHITE, '#0f2f5e', '#96261a', 'REEF LINE DIVE', 'Bungee', 'RENTALS · AIR FILLS · TRIPS', 'flag'),
    (TEAL, PALE, GOLD, 'Conch Kettle', 'Pacifico', 'BREAKFAST · CHOWDER · PIE', None), (RED, PALE, GOLD, 'SHRIMP SHED', 'Righteous', 'FRESH OFF THE BOAT', 'lob'),
    (NAVY, GOLD, PALE, 'TRADE WIND LIQUORS', 'BebasNeue', 'COLD BEER · WINE · CIGARS', 'palm'), (GREEN, PALE, GOLD, 'Second Tide Thrift', 'Lobster', 'FURNITURE · RODS · OLD GOLD', None),
    (PLUM, PALE, GOLD, 'SHELLS & GIFTS', 'Bungee', 'T-SHIRTS · 3 FOR $20', None), (NAVY, PALE, GOLD, 'BUTTONWOOD MARINE', 'Anton', 'ENGINES · TRAILERS · PARTS', 'fish'),
    ('#0c3a40', PALE, GOLD, 'Café Tres Palmas', 'Pacifico', 'CAFÉ CUBANO · EGGS · KEY LIME', 'palms'), (WHITE, '#123f73', '#123f73', 'ISLAND WASH', 'Righteous', 'COIN LAUNDRY · 6 TO 10', None),
    (RED, PALE, GOLD, 'KEYS HARDWARE', 'AlfaSlabOne', 'LUMBER · SCREENS · PANELS', None), (CREAM, '#0f3a5c', '#96261a', 'BLUEWATER CHARTERS', 'BebasNeue', 'HALF DAY · FULL DAY · ASK FOR LOU', 'fish'),
    (AQUA, '#7c130c', '#123038', 'PELICAN MARKET', 'Bungee', 'SUBS · ICE · LICENSES', None), (PLUM, PALE, GOLD, 'Sunset Hair', 'Lobster', 'WALK-INS WELCOME', 'palm'),
    (INK, PALE, GOLD, 'TIN ROOF BAR-B-Q', 'AlfaSlabOne', 'RIBS · MULLET · SWEET TEA', None), (GREEN, PALE, GOLD, 'MANGROVE KAYAKS', 'Anton', 'HOUR · DAY · FULL MOON', 'palm'),
    (YELLOW, NAVY, '#7c130c', 'HURRICANE GARAGE', 'BebasNeue', 'BRAKES · TIRES · BOAT TRAILERS', None), (BLUE, PALE, GOLD, 'THE LOW KEY', 'AlfaSlabOne', 'TAVERN · LIVE MUSIC FRI & SAT', None),
    (WHITE, '#8a1d12', '#0e4d55', 'STONE CRAB ANNIE', 'Righteous', 'SEAFOOD MARKET · WE SHIP', 'lob'), (CREAM, NAVY, '#96261a', 'OCEANSIDE GOLF CARTS', 'Anton', 'SALES · RENTALS · BATTERIES', None),
    (BROWN, PALE, GOLD, 'MILE 103 DELI', 'BebasNeue', 'CUBAN MIX · COLD DRINKS', None), (TEAL, PALE, GOLD, 'Low Tide Books', 'Lobster', 'USED · TRADED · READ TWICE', None),
    (BLUE, PALE, GOLD, 'BLUE CRAB CAFE', 'Bungee', 'EGGS ALL DAY', None), (CREAM, '#0e4d55', '#8a2414', 'GULF & REEF REALTY', 'Oswald', 'HOMES · DOCKS · DREAMS', 'palm'),
    (WHITE, '#132a4a', '#96261a', 'SANDSPUR VET', 'Righteous', 'DOGS · CATS · PARROTS', None), (GREEN, PALE, GOLD, 'Hammock Garden', 'Pacifico', 'NATIVE PLANTS · MULCH', 'palm'),
    (WHITE, '#96261a', NAVY, 'NAUTILUS PIZZA', 'AlfaSlabOne', 'WE DELIVER TO YOUR BOAT', None), (INK, PALE, '#e9a08c', 'INK HARBOR', 'BebasNeue', 'TATTOO · PIERCING', None),
    (CREAM, '#5a2e14', '#0e4d55', 'Bone Island Bikes', 'Lobster', 'RENT · REPAIR · RIDE', None), (AQUA, NAVY, '#7c130c', 'PORT & STARBOARD', 'Anton', 'BOAT CLEANING · CANVAS', 'fish'),
    (YELLOW, INK, '#7c130c', 'SUNNY PAWN', 'Righteous', 'GOLD · REELS · GUITARS', None), (WHITE, '#7a1c4e', '#0e4d55', 'Flamingo Nails', 'KaushanScript', 'OPEN SUNDAYS', None),
    (TEAL, PALE, GOLD, 'THE RUSTY CLEAT', 'AlfaSlabOne', 'BAR · DOCK · DOMINOES', None), (CREAM, '#7c130c', '#1d4a33', 'KEY FRUIT STAND', 'Bungee', 'MANGO · LYCHEE · AVOCADO', None),
    (WHITE, '#17497c', '#17497c', 'BAYSIDE PHARMACY', 'Anton', 'SUNSCREEN · SEASICK PILLS', None), (RED, PALE, GOLD, 'SMOKED FISH', 'AlfaSlabOne', 'DIP · CRACKERS · NAPKINS', 'fish'),
    (NAVY, PALE, GOLD, 'SQUARE GROUPER TILE', 'Oswald', 'FLOORS · BATHS · SHELL ROCK', None), (BLUE, PALE, GOLD, 'SNORKEL BUS', 'Bungee', 'LEAVES 9 AND 1', 'flag'),
    (GREEN, PALE, GOLD, 'Miss Dot Sewing', 'Lobster', 'SAILS · CUSHIONS · PROM', None), (WHITE, '#96261a', INK, 'QUICK STOP', 'Anton', 'BEER · ICE · CIGARETTES', None),
    (AQUA, '#7c130c', '#123038', 'Treasure Reef Golf', 'KaushanScript', '18 HOLES · 1 CROCODILE', None), (INK, PALE, '#e9a08c', 'NIGHT HERON', 'AlfaSlabOne', 'LOUNGE · ROOMS UPSTAIRS', None)]
assert len(B) == NAMES
def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; c = [v / 12.92 if v < .04 else ((v + .055) / 1.055) ** 2.4 for v in c]; return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def ratio(a, b): x, y = sorted((lum(a), lum(b))); return (y + .05) / (x + .05)
low = min(ratio(b[0], b[1]) for b in B); assert low >= 5, ('contrast', low, [b[3] for b in B if ratio(b[0], b[1]) < 5])
for pic in (0, 1):
    r = random.Random(8 + pic); im = Image.new('RGB', (1536 * K, 768 * K), '#8a857a'); d = ImageDraw.Draw(im)
    for i in range(21):
        g, a, b, s, f, sub, p = B[pic * 21 + i]; x0, y0 = (i % 3) * W * K, (i // 3) * H * K; x1, y1 = x0 + W * K, y0 + H * K; d.rectangle([x0, y0, x1, y1], fill=g)
        d.rectangle([x0 + 5 * K, y0 + 5 * K, x1 - 5 * K, y1 - 5 * K], outline=a, width=4 * K)
        l = 112 * K if p == 'palms' else 92 * K if p else 16 * K; w = (W - 16) * K - l; script = f in ('Pacifico', 'Lobster', 'KaushanScript'); q = (64 if script else 82) * K; cy = y0 + (38 if script else 42) * K
        while True:  # the name fills the board: as wide as there is room, as high as 64 of its 102
            x = d.textbbox((0, 0), s, font=font(f, q))
            if x[2] - x[0] <= w and x[3] - x[1] <= (66 if script else 56) * K: break
            q *= .97
        c = x0 + l + w / 2; d.text((c, cy), s, font=font(f, q), fill=a, anchor='mm', stroke_width=int(1.1 * K) if script else int(.6 * K) if f in ('BebasNeue', 'Oswald') else 0, stroke_fill=a); q = 24 * K
        while d.textlength(sub, font=font('Oswald', q, 700)) > w: q *= .97
        d.text((c, y0 + 83 * K), sub, font=font('Oswald', q, 700), fill=b, anchor='mm'); X, Y = x0 + 52 * K, y0 + 52 * K
        if p == 'fish': fish(d, X + 6 * K, Y, 31 * K, a)
        if p == 'flag': flag(d, X - 30 * K, Y - 27 * K, 68 * K, 54 * K, g)
        if p == 'palm': palm(d, X - 8 * K, Y + 38 * K, 70 * K, a)
        if p == 'lob': lobster(d, X, Y - 20 * K, 48 * K, a)
        if p == 'palms': [palm(d, x0 + (22 + dx) * K, y0 + 90 * K, sz * K, '#a9d39a') for dx, sz in ((0, 56), (30, 78), (62, 62))]
    # years of sun: a few flakes down to the primer where water stands (round the edges of each board), a little dust along its lower edge
    im = im.resize((1024, 512), Image.LANCZOS); n = Image.effect_noise((512, 256), 80).resize((1024, 512), Image.BILINEAR)
    edge = Image.new('L', (1024, 512), 0); e = ImageDraw.Draw(edge)
    for i in range(21):
        x0, y0 = (i % 3) * 1024 / 3, (i // 3) * 68.27; e.rectangle([x0, y0, x0 + 341, y0 + 67], outline=255, width=7); e.rectangle([x0, y0 + 58, x0 + 341, y0 + 68], fill=255)
    flakes = Image.composite(n.point(lambda v: 255 if v > 196 else 0), Image.new('L', im.size, 0), edge)
    im = Image.composite(Image.blend(im, Image.new('RGB', im.size, '#cfc8b6'), .55), im, flakes.filter(ImageFilter.GaussianBlur(.5)))
    d = ImageDraw.Draw(im, 'RGBA')
    for _ in range(260):
        row = r.randrange(7); x = r.random() * 1024; y = (row + 1) * 68.27 - 2 - r.random() ** 2 * 9; d.ellipse([x - r.random() * 7, y - 1.2, x + r.random() * 7, y + 2], fill=(112, 100, 82, 70))
    im.save(f'{ROOT}/public/biscayne/facade/m{12 + pic}.webp', quality=86, method=6)
h = lambda c: [int(c[i:i + 2], 16) for i in (1, 3, 5)]
json.dump([[h(b[0]), h(b[1])] for b in B], open(ROOT + '/src/biscayne/build/keys_boards.json', 'w'), separators=(',', ':'))
print('ok, least contrast %.1f : 1' % low, [os.path.getsize(f'{ROOT}/public/biscayne/facade/m{i}.webp') for i in (12, 13)])
