"""Painted name boards of the shops in the Keys: two pictures of 1024 x 512, three boards across and seven down, 42 names (keys_home.ts `board`). All names are invented.  venv python keys_boards.py -> public/biscayne/facade/m12.webp, m13.webp   (then tools/biscayne/first.py)"""
import os, random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); F = ROOT + '/assets-src/biscayne/buildings/fonts/'; r = random.Random(8); K = 3; W, H = 512, 102.4; NAMES = 42
def font(f, s, w=None):
    q = ImageFont.truetype(F + f + ('.ttf' if os.path.exists(F + f + '.ttf') else '-Regular.ttf'), int(s))
    if w: q.set_variation_by_axes([w])
    return q
def fish(d, x, y, s, c, flip=1):
    P = lambda *q: [(x + a * s * flip, y + b * s) for a, b in q]; t = [i / 14 * math.pi for i in range(15)]; d.polygon(P(*[(math.cos(a), -.36 * math.sin(a)) for a in t], *[(-math.cos(a), .32 * math.sin(a)) for a in t]), fill=c); d.polygon(P((-.8, 0), (-1.45, -.42), (-1.25, 0), (-1.45, .42)), fill=c); d.polygon(P((.2, -.3), (-.4, -.62), (-.5, -.2)), fill=c); d.ellipse([x + .62 * s * flip - s * .06, y - .1 * s - s * .06, x + .62 * s * flip + s * .06, y - .1 * s + s * .06], fill='#111')
def palm(d, x, y, s, c):
    t = [i / 12 for i in range(13)]; d.line([(x + .28 * s * q ** 2, y - s * .82 * q) for q in t], fill=c, width=int(s * .085), joint='curve'); X, Y = x + .28 * s, y - s * .82
    for a, l in ((-2.75, .5), (-3.3, .52), (-2.2, .48), (-1.57, .4), (-.95, .48), (-.4, .5), (.15, .52)): P = [(X + math.cos(a) * l * s * q, Y + math.sin(a) * l * s * q * .8 + .34 * s * q * q) for q in t]; w = [math.sin(q * 3.0 + .12) * s * .075 for q in t]; d.polygon([(p[0], p[1] - k * .4) for p, k in zip(P, w)] + [(p[0], p[1] + k) for p, k in zip(P[::-1], w[::-1])], fill=c)
def flag(d, x, y, w, h): d.rectangle([x, y, x + w, y + h], fill='#c81f27'); d.polygon([(x, y), (x + w * .26, y), (x + w, y + h * .78), (x + w, y + h), (x + w * .74, y + h), (x, y + h * .22)], fill='#f4f2ea')
def lobster(d, x, y, s, c):
    for i in range(6): d.ellipse([x - s * (.16 - i * .012) , y + s * (i * .15 - .1), x + s * (.16 - i * .012), y + s * (i * .15 + .1)], fill=c)
    [d.polygon([(x, y + s * .75), (x + a * s, y + s * 1.05), (x + a * s * .4, y + s * 1.1)], fill=c) for a in (-.3, .3)]; [d.arc([x - (s * .9 if e < 0 else 0), y - s * .75, x + (0 if e < 0 else s * .9), y + s * .15], 90 if e < 0 else 270, 270 if e < 0 else 90, fill=c, width=max(2, int(s * .05))) for e in (-1, 1)]
    [d.line([(x, y + j * s * .15), (x + e * s * .42, y + j * s * .15 + s * .16)], fill=c, width=max(2, int(s * .045))) for e in (-1, 1) for j in range(4)]
B = [ # ground, letters, second colour, words, font, line below, picture
 ('#f3c931', '#b3221f', '#1d3f73', 'BIG SNAPPER', 'AlfaSlabOne', 'LIVE BAIT · TACKLE · ICE', 'fish'), ('#f4f1e6', '#17406e', '#c81f27', 'REEF LINE DIVE', 'Bungee', 'RENTALS · AIR FILLS · TRIPS DAILY', 'flag'),
 ('#e7f0ea', '#d9583f', '#1f6f78', 'The Conch Kettle', 'Pacifico', 'BREAKFAST · CHOWDER · KEY LIME PIE', None), ('#1f7f86', '#f8f3df', '#f3c931', 'SHRIMP SHED', 'Righteous', 'FRESH OFF THE BOAT', 'lob'),
 ('#17264a', '#f4d24a', '#e9503f', 'TRADE WIND LIQUORS', 'BebasNeue', 'COLD BEER · WINE · CIGARS', 'palm'), ('#efe5cb', '#3b5a45', '#a8492f', 'Second Tide Thrift', 'Lobster', 'FURNITURE · RODS · OLD GOLD', None),
 ('#f2f4f0', '#cf3f73', '#27807f', 'SHELLS & GIFTS', 'Bungee', 'T-SHIRTS · 3 FOR $20 · POSTCARDS', None), ('#23405f', '#f3efe2', '#e6a13a', 'BUTTONWOOD MARINE', 'Anton', 'ENGINES · TRAILERS · PARTS', 'fish'),
 ('#cfe6c5', '#2f5a34', '#e0803a', "Aunt Ruby's Pies", 'Pacifico', 'KEY LIME · COCONUT · GUAVA', None), ('#f0eee4', '#2a6ea8', '#2a6ea8', 'ISLAND WASH', 'Righteous', 'COIN LAUNDRY · OPEN 6 TO 10', None),
 ('#b63427', '#f6eedb', '#f3c931', 'KEYS HARDWARE', 'AlfaSlabOne', 'LUMBER · SCREENS · STORM PANELS', None), ('#f6f1e2', '#1d5f8a', '#d1452f', 'BLUEWATER CHARTERS', 'BebasNeue', 'HALF DAY · FULL DAY · ASK FOR LOU', 'fish'),
 ('#bfe0dc', '#d1452f', '#24464f', 'PELICAN MARKET', 'Bungee', 'SUBS · ICE · FISHING LICENSES', None), ('#f7ead0', '#7a2f4a', '#27807f', 'Sunset Hair', 'Lobster', 'WALK-INS WELCOME', 'palm'),
 ('#e9e4d3', '#26382f', '#a33b26', 'TIN ROOF BAR-B-Q', 'AlfaSlabOne', 'RIBS · MULLET · SWEET TEA', None), ('#2b6a55', '#f5efd9', '#f3c931', 'MANGROVE KAYAKS', 'Anton', 'HOUR · DAY · FULL MOON', 'palm'),
 ('#f2c13a', '#1f2f4c', '#b3221f', 'HURRICANE GARAGE', 'BebasNeue', 'BRAKES · TIRES · BOAT TRAILERS', None), ('#27507a', '#f8f4e6', '#f0a63a', 'THE LOW KEY', 'Limelight', 'TAVERN · LIVE MUSIC FRI & SAT', None),
 ('#f4efe2', '#a83224', '#2f6f7a', 'STONE CRAB ANNIE', 'Righteous', 'SEAFOOD MARKET · WE SHIP', 'lob'), ('#dfe9ee', '#33546e', '#c8752f', 'OCEANSIDE GOLF CARTS', 'Anton', 'SALES · RENTALS · BATTERIES', None),
 ('#f0e2b4', '#27507a', '#c9553d', 'MILE 103 DELI', 'BebasNeue', 'CUBAN MIX · COLD DRINKS', None), ('#3b6f63', '#f6eed8', '#f3c931', 'Low Tide Books', 'Lobster', 'USED · TRADED · READ TWICE', None), ('#e9785a', '#fbf4e2', '#17264a', 'BLUE CRAB CAFE', 'Bungee', 'EGGS ALL DAY', None), ('#f3f1ea', '#1f6f78', '#e0803a', 'GULF & REEF REALTY', 'Oswald', 'HOMES · DOCKS · DREAMS', 'palm'),
 ('#d8e6ea', '#2f3f63', '#b3221f', 'SANDSPUR VET', 'Righteous', 'DOGS · CATS · PARROTS', None), ('#5a7f3c', '#f7f2dc', '#f2c53a', 'Hammock Garden', 'Pacifico', 'NATIVE PLANTS · MULCH', 'palm'), ('#f6f3e8', '#b3221f', '#1d3f73', 'NAUTILUS PIZZA', 'AlfaSlabOne', 'WE DELIVER TO YOUR BOAT', None), ('#2a2f38', '#f2efe6', '#e9785a', 'INK HARBOR', 'BebasNeue', 'TATTOO · PIERCING', None),
 ('#efe9d8', '#7a4a2a', '#2f6f7a', 'Bone Island Bikes', 'Lobster', 'RENT · REPAIR · RIDE', None), ('#bcd9e6', '#1d3f73', '#d1452f', 'PORT & STARBOARD', 'Anton', 'BOAT CLEANING · CANVAS', 'fish'), ('#f2c637', '#22313a', '#b3221f', 'SUNNY PAWN', 'Righteous', 'GOLD · REELS · GUITARS', None), ('#f7f4ea', '#a8386a', '#2f8f9d', 'Flamingo Nails', 'KaushanScript', 'OPEN SUNDAYS', None),
 ('#24464f', '#f4e9c8', '#e0a02c', 'THE RUSTY CLEAT', 'AlfaSlabOne', 'BAR · DOCK · DOMINOES', None), ('#dfe9c9', '#8a2b28', '#3f6b45', 'KEY FRUIT STAND', 'Bungee', 'MANGO · LYCHEE · AVOCADO', None), ('#f5efe0', '#2b62a0', '#2b62a0', 'BAYSIDE PHARMACY', 'Montserrat', 'SUNSCREEN · SEASICK PILLS', None), ('#a8492f', '#f7ead0', '#f2c53a', 'SMOKED FISH', 'AlfaSlabOne', 'DIP · CRACKERS · NAPKINS', 'fish'),
 ('#eef2ee', '#24464f', '#c9553d', 'SQUARE GROUPER TILE', 'Oswald', 'FLOORS · BATHS · SHELL ROCK', None), ('#3d7fb5', '#fbf7ea', '#f3c931', 'SNORKEL BUS', 'Bungee', 'LEAVES 9 AND 1', 'flag'), ('#efe1c0', '#4a5a3a', '#a33b26', 'Miss Dot Alterations', 'Lobster', 'SAILS · CUSHIONS · PROM', None), ('#f1f1ec', '#c23a26', '#1d1f21', 'QUICK STOP', 'Anton', 'BEER · ICE · CIGARETTES', None),
 ('#cfe3ea', '#d9583f', '#1f6f78', 'Treasure Reef Mini Golf', 'KaushanScript', '18 HOLES · 1 CROCODILE', None), ('#1c4f5c', '#f3efe0', '#e9a08c', 'NIGHT HERON', 'Limelight', 'LOUNGE · ROOMS UPSTAIRS', None)]
for pic in (0, 1):
    im = Image.new('RGB', (1536 * K, int(512 * 1.5) * K), '#d8d2c0'); d = ImageDraw.Draw(im)
    for i in range(21):
        g, a, b, s, f, sub, p = B[pic * 21 + i]; x0, y0 = (i % 3) * W * K, (i // 3) * H * K; x1, y1 = x0 + W * K, y0 + H * K; d.rectangle([x0, y0, x1, y1], fill=g); m = 5 * K
        if i % 3 != 2: d.rectangle([x0 + m, y0 + m, x1 - m, y1 - m], outline=b, width=2 * K)
        l = 92 * K if p else 20 * K; w = (W - 24) * K - l; low = f in ('Pacifico', 'Lobster', 'KaushanScript'); q = (52 if low else 66) * K; at = (36 if low else 43) * K   # script letters reach far below the line
        while d.textbbox((0, 0), s, font=font(f, q))[2] > w: q *= .96
        c = x0 + l + w / 2; d.text((c + 2 * K, y0 + at + 2 * K), s, font=font(f, q), fill=tuple(int(v * .72) for v in Image.new('RGB', (1, 1), g).getpixel((0, 0))), anchor='mm'); d.text((c, y0 + at), s, font=font(f, q), fill=a, anchor='mm'); q = 19 * K
        while d.textlength(sub, font=font('Oswald', q, 600)) > w: q *= .96
        d.text((c, y0 + 82 * K), sub, font=font('Oswald', q, 600), fill=b, anchor='mm'); X, Y = x0 + 52 * K, y0 + 52 * K
        if p == 'fish': fish(d, X + 4 * K, Y, 30 * K, a)
        if p == 'flag': flag(d, X - 32 * K, Y - 24 * K, 66 * K, 48 * K)
        if p == 'palm': palm(d, X - 8 * K, Y + 36 * K, 62 * K, b)
        if p == 'lob': lobster(d, X, Y - 18 * K, 44 * K, b)
    # years of sun: paint that has gone in scratches and along the lower edge
    im = im.resize((1024, 512), Image.LANCZOS); n = Image.effect_noise((256, 512), 90).resize((1024, 512)).filter(ImageFilter.GaussianBlur(1.1)); old = Image.blend(im, Image.new('RGB', im.size, '#d9d3c4'), .55); im = Image.composite(old, im, n.point(lambda v: max(0, min(255, (v - 184) * 6)))); im.save(f'{ROOT}/public/biscayne/facade/m{12 + pic}.webp', quality=88, method=6)
print('ok')
