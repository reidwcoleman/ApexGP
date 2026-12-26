"""Sixteen surfaces for everything hard, 512 dots = 1 metre, 4 x 4 on one picture.  venv python hardpics.py -> public/biscayne/props/{hard,hardn,signs,ads}.webp
hard: colour as a multiplier (grey .8 = leave the paint as it is), alpha = where paint is worn. hardn: normal x y, roughness (.5 = as told)"""
import os, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); SRC = ROOT + '/assets-src/biscayne/props'; B = SRC + '/build'; OUT = ROOT + '/public/biscayne/props'; S = 512; rng = np.random.default_rng(8)
def n(sy, sx=None): q = nd.gaussian_filter(rng.normal(size=(S, S)), (sy, sx or sy), mode='wrap'); return q / q.std()
def fbm(s): return (n(s) + n(s / 2) * .5 + n(s / 4) * .25 + n(s / 8) * .12) / 1.2
def nor(h, k): gy, gx = np.gradient(np.pad(h, 1, mode='wrap')); return np.stack([-gx[1:-1, 1:-1] * k, gy[1:-1, 1:-1] * k], 2)
def lay(v, h=None, k=1., r=0, wear=None, normal=None):
    v = v if np.ndim(v) == 3 else np.repeat(np.asarray(v)[..., None], 3, 2); wear = np.zeros((S, S)) if wear is None else wear; N = nor(h, k) if normal is None else normal; return np.clip(np.dstack([v, wear]), 0, 1), np.clip(np.dstack([N[..., :2] * .5 + .5, .5 + np.broadcast_to(r, (S, S))]), 0, 1)
def scan(name, grey=.0, gain=.8, bump=1., crop=1024, wear=None):
    f = lambda s: np.asarray(Image.open(f'{SRC}/tex/{name}_{s}.jpg').convert('RGB').resize((S, S), Image.LANCZOS)).astype(float) / 255; c = f('c'); c = c * (1 - grey) + c.mean(2, keepdims=True) * grey; c = c / c.mean((0, 1)) * gain; q = f('n'); r = f('r')[..., 0]; return lay(c, normal=(q[..., :2] * 2 - 1) * bump, r=(r - r.mean()) * .8, wear=wear)
chips = np.clip((fbm(14) + n(2.5) * .55 - 1.75) * 3, 0, 1); drip = np.clip(n(60, 3) * .5 + n(20, 2) * .35, -1, 1); y, x = np.mgrid[0:S, 0:S] / S
L = [lay(.8 + .035 * fbm(40) + .05 * np.minimum(drip, 0), n(3) * .5 + n(1.2) * .25 - chips * 1.5, .1, .05 * fbm(20) + chips * .3, chips),
     None, lay(.8 + .05 * fbm(20) - .1 * np.clip(n(4) - 1, 0, 1), n(1.6) + n(5), .16, .05 * n(6), chips * .8), scan('brushed_concrete', .3), scan('teak_veneer', .3, .8, 1.),
     lay(.8 + .02 * fbm(50), n(2), .02, .03 * fbm(30)), scan('rough_linen', .6, .8, 1.1), lay(.8 + .06 * n(1), n(1), .3, .04 * n(3)), lay(.8 + .035 * n(40, .6) + .02 * n(.6), n(30, .6), .05, .1 * n(50, .7)), scan('rusty_metal_02', 0, .8),
     scan('white_planks_clean', .7, .82, 1.), None, scan('gravel_concrete_02', .3), None, None, None]
p = rng.random((420, 2)) * S; d = np.full((S, S), 1e9); v = np.zeros((S, S)); yy, xx = np.mgrid[0:S, 0:S]
for i, (a, b) in enumerate(p): q = np.minimum(abs(yy - a), S - abs(yy - a)) ** 2 + np.minimum(abs(xx - b), S - abs(xx - b)) ** 2; m = q < d; d[m] = q[m]; v[m] = i
g = rng.random(420)[v.astype(int)]; L[1] = lay(.76 + .09 * g + .03 * fbm(30), n(2), .03, (g - .5) * .22 + .05 * fbm(30), chips * .25)                          # zinc flowers
w = np.maximum(np.sin(x * 2 * np.pi * 32) * (np.floor(y * 32) % 2 * 2 - 1), 0) ** .5; w2 = np.maximum(-np.sin(x * 2 * np.pi * 32) * (np.floor(y * 32) % 2 * 2 - 1), 0) ** .5; h = np.maximum(w, w2 * .7) * (.6 + .4 * np.abs(np.sin(y * np.pi * 32))); L[11] = lay(.45 + .45 * h + .05 * n(8), h, 2.2, 0)  # woven
s = (y * 16) % 1; h = np.clip(1 - s * 1.25, 0, 1); L[13] = lay(.28 + .62 * (s < .8) * (1 - .35 * s), h * 9, .35, 0)                                              # louvres
c, q = scan('teak_veneer', .1, .8); f = (x * 16) % 1; seam = (f < .1) * 1.; c[..., :3] *= (1 - seam * .93)[..., None] * (.93 + .1 * rng.random(16)[np.floor(x * 16).astype(int)])[..., None]; q[..., 2] += seam * .2; L[14] = (np.clip(c, 0, 1), np.clip(q, 0, 1))   # yacht deck
a, b = (x + y) * 20 % 1, (x - y) * 20 % 1; h = np.maximum(np.exp(-((a - .5) / .12) ** 2), np.exp(-((b - .5) / .12) ** 2)); L[15] = lay(.12 + .68 * h, h * 4, .5, 0)          # wire mesh
col = np.vstack([np.hstack([L[r * 4 + k][0] for k in range(4)]) for r in range(4)]); nn = np.vstack([np.hstack([L[r * 4 + k][1] for k in range(4)]) for r in range(4)]); u8 = lambda a: (a * 255).astype(np.uint8)
Image.fromarray(np.dstack([u8(col[..., :3]), 255 - u8(col[..., 3]) // 2])).save(OUT + '/hard.webp', quality=78, alpha_quality=60, method=6); Image.fromarray(u8(nn)).save(OUT + '/hardn.webp', quality=72, method=6); Image.fromarray(u8(col[..., :3])).save(B + '/look_hard.jpg')
for k in ('signs', 'ads'): Image.open(f'{B}/{k}.png').convert('RGB').save(f'{OUT}/{k}.webp', quality=82, method=6)
print({f: os.path.getsize(f'{OUT}/{f}.webp') // 1024 for f in ('hard', 'hardn', 'signs', 'ads')})
