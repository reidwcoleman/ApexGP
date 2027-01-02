"""More small print for the street, painted into the empty lower right of signs.png (after signs.mjs): paddles, bus flags, banners of invented festivals, chalk boards, food truck, bicycle dock.
 venv python signs2.py -> assets-src/biscayne/props/build/{signs.png,signs.json} and public/biscayne/props/signs.webp"""
import json, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); B = ROOT + '/assets-src/biscayne/props/build'; OUT = ROOT + '/public/biscayne/props'
im = Image.open(B + '/signs.png').convert('RGB'); at = json.load(open(B + '/signs.json')); r = random.Random(4); S = '/System/Library/Fonts/Supplemental/'
F = lambda n, s: ImageFont.truetype({'cond': S + 'DIN Condensed Bold.ttf', 'bold': S + 'Arial Bold.ttf', 'black': S + 'Arial Black.ttf', 'chalk': S + 'Chalkduster.ttf', 'script': S + 'Brush Script.ttf', 'round': S + 'Arial Rounded Bold.ttf', 'narrow': S + 'Arial Narrow Bold.ttf'}[n], s)
def tile(n, x, y, w, h, bg, draw, k=3):
    """drawn three times as large, so that small letters have soft edges"""
    t = Image.new('RGB', (w * k, h * k), bg); d = ImageDraw.Draw(t); d.k = k; draw(d, w, h, t); im.paste(t.resize((w, h), Image.LANCZOS), (x, y)); at[n] = [x, y, x + w, y + h]
def tx(d, s, x, y, f, size, c, fit=None):
    k = d.k; q = F(f, round(size * k))
    if fit:
        while d.textlength(s, font=q) > fit * k and size > 5: size *= .95; q = F(f, round(size * k))
    d.text((x * k, y * k), s, font=q, fill=c, anchor='mm')
bx = lambda d, a, b, c, e, f, r_=0, o=None, w=0: d.rounded_rectangle([a * d.k, b * d.k, c * d.k, e * d.k], r_ * d.k, fill=f, outline=o, width=w * d.k)
el = lambda d, x, y, a, f: d.ellipse([(x - a) * d.k, (y - a) * d.k, (x + a) * d.k, (y + a) * d.k], fill=f)
def ped(d, x, y, s, c):  # a walking figure
    p = lambda *q: [((x + a * s) * d.k, (y + b * s) * d.k) for a, b in q]; w = round(.11 * s * d.k); el(d, x + .04 * s, y - .42 * s, .085 * s, c)
    for l in (p((.02, -.3), (-.04, .02)), p((.02, -.26), (.17, -.1), (.29, -.07)), p((.0, -.26), (-.15, -.14), (-.19, .0)), p((-.04, .02), (.11, .2), (.15, .45)), p((-.04, .02), (-.12, .24), (-.27, .43))): d.line(l, fill=c, width=w, joint='curve'); [d.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=c) for q in l]
def paddle(d, w, h, t):
    bx(d, 0, 0, w, h, '#d7e021'); bx(d, 12, 14, w - 12, h - 14, '#f3f3ee', 8, '#111111', 3); tx(d, 'STATE', w / 2, 48, 'cond', 46, '#111'); tx(d, 'LAW', w / 2, 88, 'cond', 46, '#111'); k = d.k; d.polygon([(34 * k, 122 * k), ((w - 34) * k, 122 * k), (w / 2 * k, 200 * k)], fill='#b3191f'); d.polygon([(54 * k, 132 * k), ((w - 54) * k, 132 * k), (w / 2 * k, 178 * k)], fill='#f3f3ee'); tx(d, 'TO', w / 2, 220, 'cond', 30, '#111'); ped(d, w / 2, 282, 92, '#111'); tx(d, 'WITHIN', w / 2, 350, 'cond', 32, '#111'); tx(d, 'CROSSWALK', w / 2, 380, 'cond', 32, '#111', w - 30)
tile('paddle', 600, 1184, 150, 410, '#d7e021', paddle)
def bus(d, x, y, s, c, b): bx(d, x - s, y - .75 * s, x + s, y + .55 * s, c, .2 * s); [bx(d, x + a * s, y - .5 * s, x + (a + .5) * s, y - .05 * s, b, .06 * s) for a in (-.82, -.25, .32)]; [(el(d, x + a * s, y + .58 * s, .22 * s, c), el(d, x + a * s, y + .58 * s, .1 * s, b)) for a in (-.5, .5)]
def round_(d, w, h, t): el(d, w / 2, h / 2, w / 2, '#0e7a46'); el(d, w / 2, h / 2, w / 2 - 7, '#f2f3ef'); el(d, w / 2, h / 2, w / 2 - 14, '#1b74b8'); bus(d, w / 2, h / 2 - 2, 38, '#f2f3ef', '#1b74b8')
tile('busround', 750, 1184, 150, 150, '#0e7a46', round_)
def routes(d, w, h, t):
    bx(d, 0, 0, w, h, '#0f8a4b', 8)
    for i, (n, a, b) in enumerate((('36', 'BAYSHORE', 'STATION'), ('14', 'HOSPITAL', 'VIA ALTON'), ('79', 'NORTHSIDE', 'STATION'), ('100', 'LAGOON MALL', 'TERMINAL'), ('150', 'AIRPORT', 'EXPRESS'))): y = 28 + i * 46; tx(d, n, 34, y, 'black', 26, '#f4f5ef'); tx(d, a, 103, y - 8, 'narrow', 14, '#f4f5ef', 82); tx(d, b, 103, y + 9, 'narrow', 14, '#f4f5ef', 82)
tile('busroutes', 750, 1334, 150, 260, '#0f8a4b', routes)
def trolley(d, w, h, t): el(d, w / 2, h / 2, w / 2, '#f2f3ef'); el(d, w / 2, h / 2, w / 2 - 5, '#1d3f8f'); bus(d, w / 2, 42, 22, '#f2f3ef', '#1d3f8f'); bx(d, 4, 68, w - 4, 96, '#f2f3ef'); tx(d, 'TROLLEY', w / 2, 83, 'narrow', 22, '#1d3f8f'); tx(d, 'FREE RIDE', w / 2, 112, 'bold', 13, '#f7d23c')
tile('trolley', 600, 1594, 150, 150, '#1d3f8f', trolley)
def stophere(d, w, h, t): bx(d, 0, 0, w, h, '#f1f1ec', 10); bx(d, 5, 5, w - 5, h - 5, None, 8, '#111111', 3); d.regular_polygon((45 * d.k, 44 * d.k, 30 * d.k), 8, rotation=22.5, fill='#b3191f'); tx(d, 'STOP', 45, 45, 'cond', 24, '#fff'); tx(d, 'HERE', 103, 34, 'cond', 26, '#111'); tx(d, 'FOR', 103, 60, 'cond', 26, '#111'); ped(d, 78, 108, 62, '#111')
tile('stophere', 750, 1594, 150, 150, '#f1f1ec', stophere)
def diamond(d, w, h, t): k = d.k; d.polygon([(w / 2 * k, 2 * k), ((w - 2) * k, h / 2 * k), (w / 2 * k, (h - 2) * k), (2 * k, h / 2 * k)], fill='#c9dc1a'); d.line([(w / 2 * k, 8 * k), ((w - 8) * k, h / 2 * k), (w / 2 * k, (h - 8) * k), (8 * k, h / 2 * k), (w / 2 * k, 8 * k)], fill='#111', width=3 * k); ped(d, w / 2, h / 2, 104, '#111')
tile('pedx', 600, 1744, 180, 180, '#c9dc1a', diamond)
# banners of invented festivals
def b0(d, w, h, t): bx(d, 0, 0, w, h * .62, '#f7f5ee'); bx(d, 0, h * .62, w, h, '#e2417e'); tx(d, 'SOL', w / 2, 48, 'black', 56, '#111', w - 16); tx(d, 'SAL', w / 2, 100, 'black', 56, '#0c8f8a', w - 16); tx(d, 'SUR', w / 2, 152, 'black', 56, '#e2417e', w - 16); el(d, w / 2, 212, 26, '#f4a81c'); tx(d, 'BEACH', w / 2, 300, 'bold', 25, '#fff'); tx(d, 'ART WEEK', w / 2, 328, 'bold', 22, '#fff', w - 14); tx(d, 'MARCH 6 – 15', w / 2, 362, 'narrow', 18, '#ffe7f0')
def b1(d, w, h, t):
    for i in range(h * d.k): q = i / (h * d.k); d.line([(0, i), (w * d.k, i)], fill=(int(20 + 225 * q), int(110 + 50 * q), int(150 - 60 * q)))
    k = d.k; el(d, w / 2, 250, 44, '#fdf1c5'); d.line([(w / 2 * k, 400 * k), (w * .56 * k, 200 * k)], fill='#12323a', width=6 * k); [d.line([(w * .56 * k, 200 * k), ((w * .56 + a) * k, (200 + b) * k)], fill='#12323a', width=7 * k) for a, b in ((-46, 24), (-50, -4), (-30, -28), (8, -36), (38, -22), (48, 6), (40, 32))]; tx(d, 'bay', w / 2, 44, 'round', 50, '#fff'); tx(d, 'nights', w / 2, 90, 'round', 40, '#fff', w - 14); tx(d, 'free music · fridays', w / 2, 126, 'narrow', 17, '#fff', w - 12)
def b2(d, w, h, t):
    for i, c in enumerate(('#0c8f8a', '#f7f5ee', '#f47b20', '#f7f5ee', '#1b4f8f')): bx(d, 0, i * 76, w, i * 76 + 76, c)
    tx(d, '305', w / 2, 40, 'black', 60, '#fff'); tx(d, 'HALF', w / 2, 114, 'black', 44, '#1b4f8f', w - 14); tx(d, 'MARATHON', w / 2, 190, 'black', 36, '#fff', w - 10); tx(d, 'RUN THE', w / 2, 254, 'bold', 26, '#f47b20'); tx(d, 'CAUSEWAY', w / 2, 280, 'bold', 22, '#f47b20', w - 12); tx(d, 'JAN 25', w / 2, 342, 'black', 34, '#fff')
for i, b in enumerate((b0, b1, b2)): tile(f'banner{i}', 900 + i * 140, 1184, 140, 380, '#fff', b)
# boards on the pavement
def chalk(lines, frame):
    def f(d, w, h, t):
        bx(d, 0, 0, w, h, frame); bx(d, 9, 9, w - 9, h - 9, '#1b1e1d')
        for _ in range(46): x, y, a = r.uniform(10, w - 60), r.uniform(10, h - 20), r.uniform(20, 60); bx(d, x, y, min(x + a, w - 9), y + r.uniform(2, 9), '#212524')
        [tx(d, s, w / 2, y, fo, z, c, w - 26) for s, y, fo, z, c in lines]
    return f
tile('chalk0', 1320, 1184, 190, 290, '#222', chalk((('Happy', 46, 'chalk', 42, '#f3efe2'), ('Hour', 94, 'chalk', 46, '#f6d76b'), ('4 – 7 pm', 142, 'chalk', 28, '#f3efe2'), ('mojitos  9', 188, 'chalk', 22, '#9fdcc9'), ('oysters  2', 218, 'chalk', 22, '#9fdcc9'), ('live music', 256, 'chalk', 21, '#f08aa0')), '#6d4a2c'))
tile('chalk1', 1510, 1184, 190, 290, '#222', chalk((('BRUNCH', 46, 'chalk', 36, '#f3efe2'), ('all day', 84, 'chalk', 28, '#f08aa0'), ('avocado toast 14', 130, 'chalk', 19, '#f3efe2'), ('croqueta eggs 16', 158, 'chalk', 19, '#f3efe2'), ('cuban coffee 4', 186, 'chalk', 19, '#f3efe2'), ('table for you', 226, 'chalk', 22, '#f6d76b'), ('right now', 254, 'chalk', 24, '#f6d76b')), '#1f5a52'))
def board2(d, w, h, t): bx(d, 0, 0, w, h, '#f5f3ec', 8); bx(d, 0, 0, w, 92, '#1481b8', 8); tx(d, 'BIKES', w / 2, 36, 'black', 42, '#fff', w - 16); tx(d, 'SCOOTERS · BEACH GEAR', w / 2, 72, 'narrow', 17, '#fff', w - 16); tx(d, '$15', w / 2, 142, 'black', 66, '#e0462c'); tx(d, '2 HOURS', w / 2, 192, 'black', 26, '#111'); tx(d, 'CHAIR + UMBRELLA $30', w / 2, 226, 'narrow', 18, '#111', w - 16); tx(d, 'ask inside', w / 2, 260, 'script', 30, '#1481b8')
tile('board2', 1700, 1184, 190, 290, '#f5f3ec', board2)
def valet(d, w, h, t): bx(d, 0, 0, w, h, '#14181d', 6); bx(d, 6, 6, w - 6, h - 6, None, 4, '#c8a45a', 2); tx(d, 'VALET', w / 2, 40, 'black', 38, '#f3ead2', w - 20); tx(d, 'PARKING', w / 2, 76, 'bold', 25, '#c8a45a', w - 20); tx(d, '$ 40', w / 2, 116, 'bold', 22, '#f3ead2')
tile('valet', 1890, 1184, 158, 145, '#14181d', valet)
def closed(d, w, h, t): bx(d, 0, 0, w, h, '#f0781c', 6); bx(d, 4, 4, w - 4, h - 4, None, 5, '#111111', 3); tx(d, 'SIDEWALK', w / 2, 38, 'cond', 38, '#111'); tx(d, 'CLOSED', w / 2, 74, 'cond', 40, '#111'); tx(d, 'USE OTHER SIDE', w / 2, 112, 'cond', 25, '#111', w - 16)
tile('sideclosed', 1890, 1329, 158, 145, '#f0781c', closed)
# the food truck: side and menu
def truck(d, w, h, t):
    bx(d, 0, 0, w, h, '#f2b23a'); bx(d, 0, h - 46, w, h, '#d2432f'); k = d.k
    for i in range(14): d.pieslice([(i * w / 14) * k, -34 * k, ((i + 1) * w / 14) * k, 34 * k], 0, 180, fill='#d2432f' if i % 2 else '#f8f2e2')
    tx(d, 'El Pelícano', w * .36, 92, 'script', 84, '#17465c'); tx(d, 'AREPAS · TACOS · CROQUETAS', w * .36, 152, 'black', 23, '#d2432f'); tx(d, 'little haven st. · miami', w * .36, 182, 'bold', 16, '#17465c'); tx(d, 'frío - caliente - rico', w / 2, h - 24, 'round', 26, '#f8f2e2'); el(d, w * .82, 104, 58, '#f8f2e2'); el(d, w * .84, 92, 18, '#17465c'); d.polygon([((w * .84 + 12) * k, 86 * k), ((w * .84 + 74) * k, 112 * k), ((w * .84 + 6) * k, 118 * k)], fill='#e98a1f')
tile('truck', 900, 1564, 560, 250, '#f2b23a', truck)
def tmenu(d, w, h, t): bx(d, 0, 0, w, h, '#15181a'); tx(d, 'MENÚ', w / 2, 24, 'black', 26, '#f2b23a'); [(tx(d, a, 62, 56 + i * 26, 'narrow', 17, '#f5efe0', 100), tx(d, b, w - 24, 56 + i * 26, 'bold', 16, '#f2b23a')) for i, (a, b) in enumerate((('AREPA REINA', '9'), ('TACO PESCADO', '5'), ('CROQUETAS x6', '7'), ('PAN CON LECHÓN', '11'), ('YUCA FRITA', '5'), ('GUARAPO', '6')))]
tile('truckmenu', 1460, 1474, 160, 216, '#15181a', tmenu)
def dock(d, w, h, t): bx(d, 0, 0, w, h, '#f3f5f4', 6); bx(d, 0, 0, w, 58, '#1a9bc7', 6); tx(d, 'BAYCYCLE', w / 2, 30, 'round', 27, '#fff', w - 14); bx(d, 12, 70, w - 12, 170, '#cfe4d6'); [bx(d, 12 + a, 70 + b, 12 + a + c, 70 + b + e, '#9ec7d6') for a, b, c, e in ((0, 0, 30, 100), (70, 20, 60, 34))]; [bx(d, 12, 70 + y, w - 12, 73 + y, '#fff') for y in (26, 52, 78)]; el(d, w / 2, 118, 7, '#d2432f'); tx(d, 'unlock with app or card', w / 2, 186, 'narrow', 14, '#333', w - 14); tx(d, '30 min  $5', w / 2, 206, 'bold', 17, '#1a9bc7')
tile('dock', 1620, 1474, 160, 216, '#fff', dock)
def screen(d, w, h, t): # printed mesh on a site fence
    bx(d, 0, 0, w, h, '#16443c'); tx(d, 'ALTAMAR', w * .3, 60, 'cond', 74, '#e9dfc6'); tx(d, 'BAYFRONT RESIDENCES', w * .3, 108, 'narrow', 20, '#e9dfc6'); tx(d, 'FROM $2.4 MILLION · 2028', w * .77, 74, 'narrow', 20, '#c7a968'); tx(d, 'altamar-miami.example', w * .77, 104, 'bold', 15, '#e9dfc6')
tile('mesh', 1460, 1690, 560, 150, '#16443c', screen)
def tags(d, w, h, t): # what gets stuck and sprayed on cabinets
    bx(d, 0, 0, w, h, '#8f9796'); q = [('#f0c419', 'LOCO', '#111'), ('#e0492f', 'baby!', '#fff'), ('#f4f2ea', 'HELLO', '#d2203a'), ('#1f1f22', 'no sleep', '#7de0c4'), ('#3b9bd1', '305', '#fff'), ('#f4f2ea', 'lost cat', '#222'), ('#d8478a', 'amor', '#fff'), ('#111111', 'KVLT', '#fff')]
    for i, (c, s, e) in enumerate(q): x, y = 8 + (i % 4) * 47, 10 + (i // 4) * 62 + r.uniform(-4, 14); bx(d, x, y, x + 42, y + 30 + (i % 3) * 6, c, 3); tx(d, s, x + 21, y + 16, 'round' if i % 2 else 'black', 15, e, 36)
tile('tags', 780, 1744, 120, 0 + 180, '#8f9796', tags)
def orange(d, w, h, t): bx(d, 0, 0, w, h, '#ef5a14'); [bx(d, 0, h * a, w, h * (a + .2), '#f2f0ea') for a in (.18, .58)]
tile('drum', 1900, 1474, 148, 216, '#ef5a14', orange)
im.save(B + '/signs.png'); json.dump(at, open(B + '/signs.json', 'w')); im.save(OUT + '/signs.webp', quality=82, method=6); im.crop((590, 1180, 2048, 1930)).save('/tmp/none.jpg') if 0 else None; print(os.path.getsize(OUT + '/signs.webp') // 1024, 'KB')
