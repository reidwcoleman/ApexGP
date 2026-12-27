"""Four more things that lie on streets: 12 bicycle, 13 chevrons with an arrow, 14 tyres' black streaks before a light, 15 the arrows and letters that pipe men spray.
 venv python decals2.py -> public/biscayne/ground/d_12..15.webp, dn_12..15.webp (planes: normal x, normal z, roughness, shape). Then tools/biscayne/first.py"""
import os, math, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../public/biscayne/ground')) + '/'; N = 512; K = 4; r = np.random.default_rng(3)
no = lambda s: (lambda a: a / a.std())(nd.gaussian_filter(r.normal(size=(N, N)), s, mode='wrap'))
def save(n, rgb, a, rough):
    h = nd.gaussian_filter(a, 1.2); gx, gy = np.gradient(h, axis=1) * -1.2, np.gradient(h, axis=0) * -1.2; q = np.concatenate([np.clip(gx * .5 + .5, 0, 1), np.clip(gy * .5 + .5, 0, 1), np.clip(rough, 0, 1), np.clip(a, 0, 1)], 0)
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype('u1')).save(f'{OUT}d_{n}.webp', quality=80, method=6); Image.fromarray((q * 255).astype('u1')).save(f'{OUT}dn_{n}.webp', quality=80, method=6)
def shape(f): im = Image.new('L', (N * K, N * K), 0); f(ImageDraw.Draw(im), K); return np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float) / 255
paint = lambda t: np.array(t)[None, None] * (1 + .05 * no(3) + .05 * no(14))[..., None]
worn = lambda a, w=.34: a * np.clip(1.25 - w * np.clip(.75 * no(9) + .6 * no(2.2) + .45 * no(1), 0, 2.4), 0, 1)
def bike(d, k):  # drawn 2 m long in the way it goes: circles become ovals
    w = 26 * k; L = lambda *p: d.line([(x * k, y * k) for x, y in p], fill=255, width=w, joint='curve'); o = lambda x, y, a, b: d.ellipse([(x - a) * k, (y - b) * k, (x + a) * k, (y + b) * k], outline=255, width=w); o(120, 330, 92, 128); o(392, 330, 92, 128); L((120, 330), (196, 150), (336, 150), (246, 330), (120, 330)); L((196, 150), (246, 330)); L((392, 330), (322, 84), (376, 84)); L((160, 96), (226, 96)); L((196, 150), (188, 96))
def chev(d, k): P = lambda p: d.polygon([(x * k, y * k) for x, y in p], fill=255); [P([(256, 20 + s), (450, 170 + s), (450, 232 + s), (256, 84 + s), (62, 232 + s), (62, 170 + s)]) for s in (0, 130)]; d.rectangle([222 * k, 290 * k, 290 * k, 500 * k], fill=255)
save(12, paint((.83, .83, .80)), worn(shape(bike)), .62 + .05 * no(4)); save(13, paint((.83, .83, .80)), worn(shape(chev)), .62 + .05 * no(4))
x = np.linspace(-1, 1, N)[None]; y = np.linspace(0, 1, N)[:, None]; bend = .05 * np.sin(y * 2.4 + .4); t = sum(np.exp(-(np.abs(x - bend - c) / .125) ** 6) * (.75 + .25 * np.cos((x - bend - c) * 95)) for c in (-.66, .66)); streak = nd.gaussian_filter1d(r.normal(size=(N, N)), 40, axis=0); streak /= streak.std(); a = t * np.clip(y * 2.2, 0, 1) * np.clip((1.02 - y) * 9, 0, 1) * np.clip(.52 + .16 * streak + .1 * no(18), 0, 1); save(14, np.ones((N, N, 3)) * np.array((.16, .155, .15)), np.clip(a, 0, .8), .5 + 0 * a)
im = Image.new('RGB', (N * K, N * K), (150, 150, 150)); al = Image.new('L', (N * K, N * K), 0)
def spray(c, *ls, w=17):
    for l in ls: p = [(q[0] * K, q[1] * K) for q in l]; ImageDraw.Draw(im).line(p, fill=c, width=(w + 34) * K); ImageDraw.Draw(al).line(p, fill=255, width=w * K, joint='curve')
spray((226, 92, 24), [(60, 380), (300, 190)], [(300, 190), (228, 192)], [(300, 190), (290, 262)]); spray((36, 92, 196), [(300, 420), (460, 300)], [(330, 330), (330, 440)], [(420, 250), (420, 380)]); f = ImageFont.truetype('/System/Library/Fonts/Supplemental/Chalkduster.ttf', 92 * K)
for q, c, m in ((im, (226, 92, 24), 10), (al, 255, 0)): ImageDraw.Draw(q).text((70 * K, 40 * K), 'BECO', font=f, fill=c, stroke_width=(3 + m) * K, stroke_fill=c)
a = np.asarray(al.resize((N, N), Image.LANCZOS)).astype(float) / 255; a = np.clip(nd.gaussian_filter(a, 3.2) * 1.15, 0, 1); save(15, np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float) / 255, worn(a, .22) * .85, .7 + 0 * a)
sheet = Image.new('RGB', (2048, 512)); [sheet.paste(Image.composite(Image.open(f'{OUT}d_{n}.webp'), Image.new('RGB', (N, N), (120, 118, 112)), Image.open(f'{OUT}dn_{n}.webp').convert('L').crop((0, 1536, 512, 2048))), (i * 512, 0)) for i, n in enumerate((12, 13, 14, 15))]; import sys; sys.argv[1:] and sheet.save(sys.argv[1])
