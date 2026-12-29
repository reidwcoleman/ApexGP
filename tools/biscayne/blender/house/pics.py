"""Pictures of the house: scanned surfaces that repeat (layers 0..11), sheets with the skins of the furniture, one painted sheet of our own (posters, calendar, labels).
 -> assets-src/biscayne/house/build/{cells.json, alb_*.png, nr_*.png}, public/biscayne/house/{a_*.webp, n_*.webp}.  python -I pics.py   (a: colour + how high the grain lies; n: normal x, y + roughness)"""
import os, json, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..')); S = R + '/assets-src/biscayne/house/'; B = S + 'build/'; O = R + '/public/biscayne/house/'; os.makedirs(B, exist_ok=True); N = 1024
TILES = ['rough_wood', 'wood_peeling_paint_weathered', 'wood_floor_worn', 'old_linoleum_flooring_01', 'rusty_metal_sheet', 'concrete_wall_008', 'plywood', 'long_white_tiles', 'rough_linen', 'distressed_painted_planks', 'wood_table_worn', 'coral_ground_02']
CELL = {512: 'television_02 sofa_03 boombox electric_stove painted_wooden_cabinet painted_wooden_cabinet_02 metal_tool_chest'.split(),
 256: 'plastic_monobloc_chair_01 stone_fire_pit cardboard_box_01 propane_tank lifebuoy life_jacket rubber_boots fishermans_hat plastic_crate_02 vintage_microwave trashbag power_box_01 metal_jerrycan old_tyre garden_hose_wall_mounted_01 painted_wooden_chair_02 painted_wooden_nightstand painted_wooden_bench wooden_table_02 pot_enamel_01 potted_plant_04 rusted_wheel_rim_01 desk_lamp_arm_01 alarm_clock_01 Ukulele_01 vintage_suitcase throw_pillows_01 wooden_bucket_01 wooden_crate_01 old_bed_frame barrel_03 wooden_ladder ocean_buoy electric_stove#1 painted_wooden_stool ceiling_fan'.split(),
 128: 'baseball_bat bleach_bottle plunger plastic_broom brass_pan_01 can_rusted wicker_basket_01 bananas plastic_bottle_gallon modified_thermos Lantern_01 binoculars machete'.split()}
def im(f, s, mode='RGB'): return Image.open(f).convert(mode).resize((s, s), Image.LANCZOS)
def low(a): return np.asarray(Image.fromarray(a.astype('u1')).filter(ImageFilter.GaussianBlur(40)), float)
alb, nr, mean = [], [], []
for t in TILES:
    c = np.asarray(im(f'{S}tex/{t}_c.jpg', N), float); n = np.asarray(im(f'{S}tex/{t}_n.jpg', N), float); r = np.asarray(im(f'{S}tex/{t}_r.jpg', N, 'L'), float); h = np.asarray(im(f'{S}tex/{t}_h.jpg', N, 'L'), float) if os.path.exists(f'{S}tex/{t}_h.jpg') else c.mean(2)
    if t == 'rough_linen': g = c.mean(2, keepdims=True); c = np.clip(g / g.mean() * 205, 0, 255).repeat(3, 2)      # (white cloth: every blanket, curtain and tarpaulin gives its own colour)
    if t == 'wood_floor_worn': g = c.mean(2, keepdims=True); c = np.clip((c * .45 + g * .55) * .82, 0, 255)          # (varnish long gone)
    if t == 'concrete_wall_008': c = c * np.array([1.0, .99, .95])
    h = np.argsort(np.argsort(h.ravel())).reshape(N, N) / (N * N) * 255                                               # (evenly spread: a limit of .3 takes three tenths of the wood)
    if t == 'wood_peeling_paint_weathered':      # the siding: the flakes of a real peeling board say where paint goes first; the paint itself is neutral, the colour is the shader's
        bare = ndimage.gaussian_filter(c[..., 0] - c[..., 2], 1.2) > 22      # (the photograph's own bare wood: taken out of the paint's lightness below)
        # where paint goes first: few, broad patches drawn out along the grain (some 4-10 cm by 20-60 cm on the wall), their rims ragged. (Fine noise here made black dashes all over every board.)
        nz = lambda s, seed: (lambda q: q / q.std())(ndimage.gaussian_filter(np.random.default_rng(seed).normal(0, 1, (N, N)), s, mode='wrap'))
        big = ndimage.binary_closing(ndimage.gaussian_filter(c[..., 0] - c[..., 2], (3, 7), mode='wrap') > 22, np.ones((5, 13))); d = np.where(big, -ndimage.distance_transform_edt(big, sampling=(2.0, 1)), ndimage.distance_transform_edt(~big, sampling=(2.0, 1)))
        d = .2 * np.clip(d, -60, 60) + 30 * nz((20, 75), 2) + 5 * nz((7, 22), 1) + 1.6 * nz((1.6, 4), 4); h = np.argsort(np.argsort(d.ravel())).reshape(N, N) / (N * N) * 255
        lum = c.mean(2); lum = np.where(bare, np.median(lum[~bare]), lum); pv = lum - ndimage.gaussian_filter(lum, 14, mode='wrap'); wd = np.rot90(np.asarray(im(f'{S}tex/rough_wood_c.jpg', N, 'L'), float)); gr = wd - ndimage.gaussian_filter(wd, 7, mode='wrap')
        g = 186 * (1 + .060 * pv / pv.std() + .055 * gr / gr.std() + .020 * nz(30, 3) + .030 * nz((1, 22), 5)) - 40 * np.clip(-gr / gr.std() - 2.0, 0, 1); c = np.dstack([g, g, g]).clip(0, 255)
    if t == 'distressed_painted_planks':           # the boards inside: their grooves and grain stay, the orange patches go (what wear there is, the corners say: at hands, frames, the chair)
        spot = ndimage.binary_dilation(ndimage.gaussian_filter(c[..., 0] - c[..., 2], 2) > 30, iterations=5); lum = c.mean(2); lum = np.where(spot, ndimage.median_filter(np.where(spot, np.median(lum[~spot]), lum), 9), lum); lum = lum * (1 + .03 * (lambda q: q / q.std())(ndimage.gaussian_filter(np.random.default_rng(8).normal(0, 1, (N, N)), (30, 3), mode='wrap'))); c = np.clip(lum[..., None] * np.array([1.0, .985, .95]), 0, 255)
    if t == 'coral_ground_02': g = c.mean(2, keepdims=True); c = np.clip((c * .35 + g * .65) * 1.05, 0, 255)      # (coral and shell, greyed: what the lot is made of)
    alb.append(np.dstack([c, h]).astype('u1')); nr.append(np.dstack([n[..., :2], r]).astype('u1')); mean.append([float(x) for x in ((c / 255) ** 2.2).mean((0, 1))])
# the furniture
cells, sheet, X, Y, H = {}, None, 0, 0, 0
def place(s):
    global sheet, X, Y, H
    if sheet is None or (X + s > N and Y + H + s > N): alb.append(np.full((N, N, 4), 128, 'u1')); nr.append(np.full((N, N, 3), 128, 'u1')); sheet = len(alb) - 1; X = Y = H = 0; mean.append([1, 1, 1])
    if X + s > N: X = 0; Y += H; H = 0
    p = (sheet, X, Y); X += s; H = max(H, s); return p
for s, names in CELL.items():
    for q in names:
        m, _, k = q.partition('#'); g = json.load(open(f'{S}mod/{m}/{m}.gltf')); M = g['materials'][int(k or 0)]; tx = lambda i: f"{S}mod/{m}/{g['images'][g['textures'][i]['source']]['uri']}"; pb = M['pbrMetallicRoughness']
        L, x, y = place(s); c = Image.open(tx(pb['baseColorTexture']['index'])).convert('RGBA'); a = np.asarray(c.resize((s, s), Image.LANCZOS)); alb[L][y:y + s, x:x + s] = a; nm = im(tx(M['normalTexture']['index']), s) if 'normalTexture' in M else Image.new('RGB', (s, s), (128, 128, 255)); nr[L][y:y + s, x:x + s, :2] = np.asarray(nm)[..., :2]
        rm = pb.get('metallicRoughnessTexture'); arm = np.asarray(im(tx(rm['index']), s)) if rm else np.full((s, s, 3), 160, 'u1'); nr[L][y:y + s, x:x + s, 2] = arm[..., 1]; cells[q] = {'l': L, 'x': x / N, 'y': y / N, 's': s / N, 'mat': M.get('name'), 'metal': float((arm[..., 2] if rm else arm[..., 0] * 0).mean() / 255)}
# our own sheet: papers, posters, labels. (every word and mark in it is invented)
F = lambda z, b=True, f='/System/Library/Fonts/Supplemental/Arial Bold.ttf': ImageFont.truetype(f if b else f.replace(' Bold', ''), z); G = lambda z: ImageFont.truetype('/System/Library/Fonts/Supplemental/Georgia Bold.ttf', z); H1 = lambda z: ImageFont.truetype('/System/Library/Fonts/Supplemental/Impact.ttf', z); HAND = lambda z: ImageFont.truetype('/System/Library/Fonts/Supplemental/Bradley Hand Bold.ttf', z)
A = Image.new('RGB', (N, N), (236, 230, 214)); d = ImageDraw.Draw(A); art = {}; rg = np.random.default_rng(3)
def cell(n, x, y, w, h, bg): d.rectangle([x, y, x + w - 1, y + h - 1], fill=bg); art[n] = [x / N, y / N, w / N, h / N]; return x, y
def mid(x, y, s, f, c): d.text((x, y), s, font=f, fill=c, anchor='mm')
def grad(x, y, w, h, cols):
    k = np.linspace(0, len(cols) - 1, h); a = np.array(cols, float); i = np.minimum(k.astype(int), len(cols) - 2); f = (k - i)[:, None]; A.paste(Image.fromarray(np.repeat(((a[i] * (1 - f) + a[i + 1] * f))[:, None], w, 1).astype('u1')), (x, y))
x, y = cell('charter', 0, 0, 256, 360, (240, 226, 190)); grad(0, 0, 256, 230, [(250, 176, 84), (244, 120, 92), (96, 60, 110)]); d.ellipse([88, 90, 168, 170], fill=(255, 236, 170)); d.polygon([(0, 190), (256, 178), (256, 232), (0, 232)], fill=(24, 76, 104)); d.polygon([(60, 182), (196, 176), (178, 204), (78, 206)], fill=(238, 238, 232)); d.rectangle([110, 152, 146, 180], fill=(225, 225, 220)); d.line([(128, 152), (90, 96)], fill=(40, 30, 40), width=2); d.line([(128, 152), (170, 98)], fill=(40, 30, 40), width=2); mid(128, 262, 'SALTY PELICAN', H1(38), (170, 44, 36)); mid(128, 298, 'HALF DAY CHARTERS', F(20), (30, 60, 80)); mid(128, 326, 'tarpon - snook - snapper', G(17), (70, 60, 50)); mid(128, 346, 'cash only, no refunds for weather', F(11), (90, 80, 70))
x, y = cell('calendar', 256, 0, 200, 300, (250, 248, 240)); grad(256, 0, 200, 130, [(120, 190, 220), (190, 224, 230), (40, 130, 150)]); d.polygon([(256, 96), (330, 88), (456, 100), (456, 130), (256, 130)], fill=(60, 130, 90)); mid(356, 146, 'JUNE', G(24), (170, 40, 36))
for i in range(35):
    q, w = i % 7, i // 7; d.rectangle([260 + q * 27.6, 162 + w * 26, 286 + q * 27.6, 186 + w * 26], outline=(190, 186, 176)); n = i - 1
    if 0 < n < 31: d.text((263 + q * 27.6, 163 + w * 26), str(n), font=F(11), fill=(60, 60, 60)); (n < 18 and d.line([(264 + q * 27.6, 184 + w * 26), (283 + q * 27.6, 166 + w * 26)], fill=(190, 30, 30), width=2))
d.text((312, 218), 'RENT!!', font=HAND(20), fill=(30, 40, 150))
x, y = cell('chart', 456, 0, 312, 300, (222, 232, 226))                                                       # a sea chart of our own coast
for k in range(9): pts = [(456 + t, 40 + k * 26 + 22 * np.sin(t / 47 + k * .7) + 9 * np.sin(t / 17 + k)) for t in range(0, 312, 6)]; d.line(pts, fill=(140, 176, 186), width=1)
d.polygon([(500, 296), (520, 240), (560, 200), (590, 160), (640, 120), (660, 60), (690, 40), (684, 90), (650, 150), (610, 196), (566, 240), (540, 296)], fill=(232, 212, 150), outline=(120, 100, 60))
for _ in range(120): d.text((460 + rg.integers(0, 296), 6 + rg.integers(0, 280)), str(rg.integers(2, 31)), font=F(9, False), fill=(90, 110, 120))
d.text((470, 14), 'UPPER KEYS', font=G(20), fill=(60, 70, 80)); d.line([(600, 210), (720, 100)], fill=(190, 40, 40), width=2); d.ellipse([714, 94, 726, 106], outline=(190, 40, 40), width=2); d.text((690, 110), 'grouper', font=HAND(17), fill=(190, 40, 40))
for i, (sk, bd) in enumerate([([(236, 196, 160), (210, 150, 110)], (30, 70, 110)), ([(180, 210, 226), (150, 180, 190)], (120, 50, 40)), ([(250, 190, 120), (220, 110, 90)], (40, 50, 50))]):
    x, y = cell(f'photo{i}', 768 + (i % 2) * 128, (i // 2) * 128, 128, 128, (240, 236, 226)); grad(x + 8, y + 8, 112, 60, sk); d.rectangle([x + 8, y + 62, x + 119, y + 104], fill=(60, 110, 120))
    for q in range(2 + i % 2): fx = x + 40 + q * 32; d.rectangle([fx - 11, y + 62, fx + 11, y + 104], fill=tuple(np.array(bd) + q * 30)); d.ellipse([fx - 9, y + 40, fx + 9, y + 62], fill=(150, 104, 80)); d.pieslice([fx - 10, y + 38, fx + 10, y + 60], 180, 360, fill=(50, 36, 30))
x, y = cell('photo3', 896, 128, 128, 128, (240, 236, 226)); grad(904, 136, 112, 96, [(250, 200, 130), (200, 100, 90), (60, 70, 100)]); d.polygon([(920, 214), (960, 196), (1000, 214)], fill=(30, 26, 30))
x, y = cell('bait', 768, 256, 256, 128, (238, 206, 60)); mid(896, 296, 'LIVE BAIT', H1(56), (30, 30, 30)); mid(896, 348, 'ICE  -  SHRIMP  -  PINFISH', F(17), (170, 30, 26))
x, y = cell('can', 0, 360, 256, 128, (222, 224, 220)); d.rectangle([0, 384, 256, 462], fill=(20, 74, 120)); mid(64, 424, 'MANATEE', H1(28), (250, 240, 210)); mid(192, 424, 'MANATEE', H1(28), (250, 240, 210)); mid(64, 446, 'light lager', G(13), (230, 210, 150)); mid(192, 446, 'light lager', G(13), (230, 210, 150)); d.rectangle([0, 466, 256, 472], fill=(200, 60, 40))
x, y = cell('cereal', 256, 300, 160, 220, (230, 110, 40)); d.ellipse([276, 390, 396, 500], fill=(245, 240, 225)); mid(336, 340, 'SUNNY', H1(44), (255, 240, 120)); mid(336, 374, 'FLAKES', H1(30), (255, 255, 255)); [d.ellipse([296 + a, 420 + b, 312 + a, 434 + b], fill=(214, 160, 70)) for a, b in [(0, 0), (22, 8), (44, 2), (12, 24), (38, 26), (60, 20)]]
x, y = cell('notes', 416, 300, 160, 160, (250, 236, 130)); [d.text((424, 310 + i * 28), t, font=HAND(22), fill=(40, 50, 120)) for i, t in enumerate(['call Ray re:', 'outboard $$', 'ice, bleach', 'fix STEP', 'ELECTRIC DUE'])]
x, y = cell('bill', 576, 300, 180, 230, (246, 246, 242)); d.rectangle([576, 300, 756, 330], fill=(40, 60, 90)); d.text((584, 306), 'KEYS LIGHT & WATER', font=F(14), fill=(255, 255, 255)); [d.rectangle([586, 344 + i * 16, 586 + rg.integers(60, 150), 349 + i * 16], fill=(150, 150, 150)) for i in range(9)]; mid(672, 502, 'FINAL NOTICE', H1(30), (200, 30, 30))
x, y = cell('mag', 768, 384, 160, 210, (30, 110, 130)); d.ellipse([788, 450, 910, 540], fill=(190, 200, 190)); d.polygon([(900, 494), (926, 470), (926, 520)], fill=(170, 184, 176)); d.ellipse([806, 482, 814, 490], fill=(20, 20, 20)); mid(848, 412, 'FLATS', H1(50), (255, 230, 90)); mid(848, 570, '101 ways to lose a tarpon', F(12), (255, 255, 255))
x, y = cell('mag2', 928, 384, 96, 130, (150, 40, 44)); mid(976, 410, 'TRUCK', H1(30), (255, 255, 255)); d.rectangle([938, 450, 1014, 480], fill=(220, 220, 210)); d.ellipse([946, 472, 964, 490], fill=(20, 20, 20)); d.ellipse([990, 472, 1008, 490], fill=(20, 20, 20))
x, y = cell('clock', 0, 490, 200, 200, (236, 232, 218)); d.ellipse([4, 494, 196, 686], outline=(60, 60, 60), width=5); [mid(100 + 74 * np.sin(k / 6 * np.pi), 590 - 74 * np.cos(k / 6 * np.pi), str(k or 12), G(22), (40, 40, 40)) for k in range(12)]
x, y = cell('plate', 200, 520, 200, 100, (240, 240, 232)); mid(300, 534, 'FLORIDA', F(14), (20, 120, 70)); mid(300, 575, 'KEY 70B', H1(52), (30, 100, 70)); mid(300, 610, 'Sunshine State', G(12), (200, 110, 30))
x, y = cell('mailbox', 400, 530, 200, 80, (60, 66, 72)); mid(500, 570, '1960', H1(54), (232, 226, 200))
x, y = cell('stain', 600, 540, 160, 160, (230, 230, 230)); 
x, y = cell('rug', 0, 700, 400, 260, (150, 60, 50))
for k, c in enumerate([(196, 164, 120), (60, 80, 96), (206, 180, 140), (150, 60, 50), (70, 88, 100), (190, 150, 100)]): d.rectangle([14 + k * 14, 714 + k * 14, 386 - k * 14, 946 - k * 14], fill=c)
x, y = cell('flag', 400, 700, 300, 180, (250, 246, 236)); [d.rectangle([400, 700 + i * 30, 700, 715 + i * 30], fill=(190, 70, 60)) for i in range(6)]; d.rectangle([400, 700, 520, 790], fill=(60, 96, 130)); mid(460, 745, 'fish on', G(24), (250, 240, 220))
x, y = cell('towel', 700, 600, 324, 220, (128, 140, 136)); [d.rectangle([700, 600 + i * 44, 1024, 614 + i * 44], fill=(166, 154, 128) if i % 2 else (142, 112, 98)) for i in range(5)]
x, y = cell('books', 400, 880, 624, 144, (90, 60, 40)); bx = 400
while bx < 1016: w = int(rg.integers(16, 34)); c = rg.integers(40, 170); c = tuple(int(c * k) for k in [(1, .82, .62), (1, .45, .38), (.55, .72, .62), (.5, .62, .8), (.95, .9, .78), (.5, .42, .38)][rg.integers(6)]); d.rectangle([bx, 880, bx + w - 2, 1023], fill=c); d.rectangle([bx + 3, 900, bx + w - 5, 912], fill=(220, 200, 140)); bx += w
for i in range(4): x, y, w, h = (int(v * N) for v in art[f'photo{i}']); q = A.crop((x + 8, y + 8, x + 120, y + 104)).filter(ImageFilter.GaussianBlur(1.6)); A.paste(Image.blend(q, Image.new('RGB', q.size, (196, 164, 128)), .34), (x + 8, y + 8))      # (old colour prints, seen through dusty glass)
a = np.asarray(A.filter(ImageFilter.GaussianBlur(.6)), float); g = rg.normal(0, 1, (N, N)); g = np.asarray(Image.fromarray((g * 30 + 128).clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(9)), float); a = (a * (.90 + (g - 128)[..., None] / 90 * .5) * np.array([1, .985, .93])).clip(0, 255)      # (yellowed, handled)
alb.append(np.dstack([a, np.full((N, N), 200)]).astype('u1')); nr.append(np.dstack([np.full((N, N), 128), np.full((N, N), 128), np.full((N, N), 190)]).astype('u1')); mean.append([1, 1, 1])
# the words painted on the lane gable after the water, with a 7 cm brush: a mask of 3.28 x .62 m (320 dots a metre), strokes 5 cm wide, capitals 42 cm high; shell.py lays it on the boards
# every letter is its brush strokes, in its own box (0..1 across, 0..1 down) and how wide it is in metres; C = a round stroke
C = 'c'
GLYPH = {'5': (.18, [[(.92, .0), (.14, .02), (.09, .45)], [C, (.09, .45), (.46, .37), (.80, .43), (.96, .65), (.88, .89), (.56, 1.0), (.22, .98), (.02, .87)]]),
 '7': (.18, [[(.0, .03), (.98, .0)], [C, (.98, .0), (.68, .36), (.46, .68), (.37, 1.0)]]),
 '6': (.18, [[C, (.84, .07), (.53, .01), (.24, .18), (.07, .48), (.04, .76), (.21, .96), (.52, 1.0), (.83, .91), (.96, .70), (.83, .49), (.55, .42), (.27, .47), (.07, .66)]]),
 '9': (.18, [[C, (.94, .28), (.76, .50), (.46, .57), (.16, .50), (.03, .29), (.16, .08), (.47, .0), (.80, .07), (.94, .28), (.93, .57), (.83, 1.0)]]),
 'S': (.18, [[C, (.92, .12), (.63, .0), (.27, .02), (.07, .20), (.17, .40), (.50, .50), (.84, .60), (.96, .80), (.77, .97), (.42, 1.0), (.05, .88)]]),
 'T': (.19, [[(.0, .03), (1.0, .0)], [(.52, .03), (.48, 1.0)]]),
 'I': (.035, [[(.5, .0), (.45, 1.0)]]),
 'L': (.15, [[(.07, .0), (.02, .99), (.98, .97)]]),
 'H': (.165, [[(.04, .0), (.01, 1.0)], [(.96, .01), (.99, 1.0)], [(.03, .53), (.97, .48)]]),
 'E': (.15, [[(.96, .01), (.06, .02), (.03, .99), (.99, .97)], [(.05, .50), (.80, .48)]]),
 'R': (.17, [[(.05, 1.0), (.06, .01), (.55, .0)], [C, (.55, .0), (.88, .11), (.93, .30), (.70, .48), (.06, .52)], [(.40, .52), (.97, 1.0)]])}
def rounded(pts, n=6):
    """a curve through the points (Catmull-Rom): a hand does not paint a six with corners"""
    P = np.array(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for t in np.linspace(0, 1, n, endpoint=False): out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]
def lettering(text='5769 STILL HERE', gap=.07, space=.11, W=3.28, H=.62, dpm=320, k=3):
    sw, sh = int(W * dpm), int(H * dpm); rs = np.random.default_rng(11); M = Image.new('L', (sw * k, sh * k), 0); md = ImageDraw.Draw(M); D = dpm * k; top, cap = .07, .42
    total = sum(space if ch == ' ' else GLYPH[ch][0] + gap for ch in text) - gap; x = (W - total) / 2; ends = []
    def dot(p, r, v=255): md.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=v)
    for ch in text:
        if ch == ' ': x += space; continue
        wd, strokes = GLYPH[ch]; lean = rs.uniform(.0, .035); dy = rs.uniform(-.016, .016); tall = rs.uniform(.95, 1.04)
        for st in strokes:
            q = [np.array(((x + u * wd + lean * cap * (1 - v)) * D, (top + dy + cap * tall * v) * D)) + rs.normal(0, .0025 * D, 2) for u, v in (st[1:] if st[0] == C else st)]
            if st[0] == C: q = rounded(q)
            wide = .025 * D * rs.uniform(.96, 1.08)      # (half of 5 cm)
            for a, b in zip(q, q[1:]):
                n = max(2, int(np.linalg.norm(b - a) / (.008 * D))); side = np.array([a[1] - b[1], b[0] - a[0]]) / max(np.linalg.norm(b - a), 1e-9); bow = rs.normal(0, .004 * D)
                for i in range(n + 1): t = i / n; dot(a + (b - a) * t + side * bow * np.sin(np.pi * t), wide * (1 + .07 * np.sin(t * 7 + a[0])))
            ends.append(q[-1] if q[-1][1] > q[0][1] else q[0])
        x += wd + gap
    low = [e for e in ends if e[1] > (top + cap * .9) * D]
    for i in rs.choice(len(low), 5, replace=False):      # (it ran)
        a = low[i] + (rs.uniform(-.008, .008) * D, 0); l = rs.uniform(.045, .10) * D; md.line([tuple(a), (a[0] + rs.uniform(-2, 2) * k, a[1] + l)], fill=255, width=int(.014 * D)); dot((a[0], a[1] + l), .0095 * D)
    mk = np.asarray(M.filter(ImageFilter.GaussianBlur(k * .8)).resize((sw, sh), Image.LANCZOS), float) / 255
    rag = ndimage.gaussian_filter(rs.normal(0, 1, (sh, sw)), 2.2); return np.clip(mk + .06 * rag / rag.std() * (mk > .03) * (mk < .97), 0, 1).astype('f4')
np.save(B + 'spray.npy', lettering())
if __name__ == '__main__':
    SIZE = {3: 768, 4: 768, 5: 512, 6: 512, 7: 768, 8: 512, 10: 640, 11: 512}      # (soft pictures need no more; the game brings all to 1024. Alpha from 96 up: a canvas forgets the colour of clear dots)
    q = int(sys.argv[1]) if len(sys.argv) > 1 else 80; tot = 0
    for i, (a, n) in enumerate(zip(alb, nr)):
        f, g = f'{O}a_{i}.webp', f'{O}n_{i}.webp'; a = a.copy(); a[..., 3] = 96 + (a[..., 3] * (159 / 255)).astype('u1') if i < len(TILES) else 255; z = SIZE.get(i, N); Image.fromarray(a, 'RGBA').resize((z, z), Image.LANCZOS).save(f, quality=q, alpha_quality=30, method=6, exact=True); Image.fromarray(n, 'RGB').resize((512, 512), Image.LANCZOS).save(g, quality=82, method=6); Image.fromarray(a[..., :3]).resize((512, 512)).save(f'{B}see_{i}.jpg'); tot += os.path.getsize(f) + os.path.getsize(g); print(i, os.path.getsize(f) >> 10, os.path.getsize(g) >> 10)
    json.dump({'tiles': TILES, 'mean': mean, 'cells': cells, 'art': art, 'artLayer': len(alb) - 1, 'n': len(alb)}, open(B + 'cells.json', 'w')); print('layers', len(alb), 'KB', tot >> 10)
