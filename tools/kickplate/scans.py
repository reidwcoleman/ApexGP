# Kickplate's surfaces and skies. python3 tools/kickplate/scans.py ~/ApexGP/assets-src/lf public/kickplate
# Scans are Poly Haven's (CC0): a colour map, and the normal's x and y with the roughness in one. The colours are divided
# by their mean in the shader, so a scan gives the grain and the room gives the colour. Carpet, wallpaper and the hall's
# tiles are made here.
import sys, json, os
import numpy as np, cv2
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
# key: [scan, metres a tile covers, {rough: times the scan's own, shine: how much a floor of it mirrors, vary: how far its colour wanders}]
S = {
    'brick': ['castle_brick_07', 2.0, {'vary': .3, 'chroma': .42, 'hard': .7}], 'brick2': ['brick_wall_001', 1.9, {'vary': .3, 'chroma': .5, 'hard': .7}], 'plaster': ['painted_plaster_wall', 2.4, {'vary': .22}], 'ceil': ['clay_plaster', 3, {'vary': .12}],
    'boards': ['old_wood_floor', 2.2, {'shine': .22, 'rough': .85, 'vary': .3}], 'parquet': ['herringbone_parquet', 1.6, {'shine': .5, 'rough': .7, 'vary': .22}], 'lino': ['linoleum_brown', 1.8, {'shine': .42, 'rough': .55, 'vary': .3}],
    'tile': ['long_white_tiles', 1.6, {'rough': .5, 'vary': .1}], 'mosaic': ['marble_tiles', 1.3, {'rough': .55, 'shine': .3, 'vary': .12}], 'slab': ['concrete_pavement_02', 2.4, {'rough': .8, 'shine': .14, 'vary': .25}],
    'conc': ['concrete_floor_worn_001', 3, {'rough': .85, 'shine': .2, 'vary': .3}], 'wood': ['dark_wooden_planks', 1.6, {'rough': .75, 'vary': .2}], 'metal': ['green_metal_rust', 1.8, {'rough': .8, 'metal': .3}],
    'asphalt': ['asphalt_02', 3, {'vary': .35}], 'cloth': ['rough_linen', .8, {}], 'planks': ['wood_plank_wall', 2.6, {'rough': .85, 'vary': .3}], 'stone': ['rustic_stone_wall', 2.4, {'vary': .3}],
    'flags': ['stone_tiles_02', 2.6, {'rough': .75, 'shine': .22, 'vary': .3}], 'slate': ['roof_slates_03', 3, {'vary': .3}], 'earth': ['brown_mud_leaves_01', 3.2, {'vary': .4}], 'grass': ['leafy_grass', 3, {'vary': .4}],
    'gravel': ['clean_pebbles', 1.6, {'vary': .35}], 'cobble': ['cobblestone_floor_04', 2.6, {'vary': .25}],
}
N = 1024
info = json.load(open(f'{out}/materials.json')) if os.path.exists(f'{out}/materials.json') else {}
info = {}
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def calm(col, chroma, hard):
    """a scan nearer to its own mean: less of its colour, less of its light and dark"""
    m = col.mean((0, 1)); d = col - m; g = d.mean(2, keepdims=True); return m + (g + (d - g) * chroma) * hard
def put(k, col, nx, ny, rough, size, more):
    """col 0..1 as seen; nx, ny -1..1; rough 0..1"""
    Image.fromarray((np.clip(col, 0, 1) * 255).round().astype('uint8')).save(f'{out}/{k}_c.webp', quality=76, method=6)
    Image.fromarray(np.dstack([np.clip(nx * .5 + .5, 0, 1), np.clip(ny * .5 + .5, 0, 1), np.clip(rough, 0, 1)]).__mul__(255).round().astype('uint8')).save(f'{out}/{k}_n.webp', quality=80, method=6)
    info[k] = {'size': size, 'mean': [round(float(v), 4) for v in lin(np.clip(col, 0, 1)).reshape(-1, 3).mean(0)], **more}
for k, (name, size, more) in S.items():
    g = lambda s: np.asarray(Image.open(f'{src}/tex/{name}_{s}.jpg').convert('RGB').resize((N, N), Image.LANCZOS)) / 255
    n = g('nor'); more = dict(more); c = calm(g('diff'), more.pop('chroma', .7), more.pop('hard', .85)); put(k, c, n[..., 0] * 2 - 1, n[..., 1] * 2 - 1, g('arm')[..., 1], size, more)

# ---- made here. noise that tiles: random phases on whole frequencies
rng = np.random.default_rng(5)
def fbm(lo, hi, slope=1.2, n=N):
    f = np.fft.fftfreq(n) * n; fx, fy = np.meshgrid(f, f); r = np.hypot(fx, fy); a = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** slope, 0)
    v = np.real(np.fft.ifft2(a * np.exp(2j * np.pi * rng.random((n, n))))); return (v - v.mean()) / v.std()
def slopes(h, k): return -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
y, x = np.mgrid[0:N, 0:N] / N
# a wool carpet: short pile, a little trodden
pile = fbm(90, 500, .1); mott = fbm(1, 14, 1.4); nx, ny = slopes(pile, .16)
c = .5 + pile * .06 + mott * .008; put('carpet', np.dstack([c, c * .985, c * .96]), nx, ny, np.full((N, N), .97), 1.1, {'vary': .1})
# a damask paper: a leaf within an ogee, dropped by half, a shade brighter and glossier than its ground
def motif(u, v):
    u, v = (u + .5) % 1 - .5, .5 - (v + .5) % 1; r, a = np.hypot(u * 1.5, v), np.arctan2(u * 1.5, v)
    s = lambda e: 1 / (1 + np.exp(-e * 90))
    petal = s(.33 * (.62 + .38 * np.cos(a * 6)) * (1 + .25 * np.cos(a)) - r) - s(.24 * (.6 + .4 * np.cos(a * 6 + np.pi)) - r) * .75 + s(.07 - r)
    vein = s(.006 - np.abs(np.sin(a * 3)) * r) * s(.3 - r) * .8
    edge = .5 - .36 * np.cos(v * 2 * np.pi) * .5 - .16; ogee = s(.012 - np.abs(np.abs(u) - (.25 + .2 * np.cos(v * 2 * np.pi))))
    dots = s(.018 - np.hypot(np.abs(u) - .4, np.abs(v) - .16)) + s(.013 - np.hypot(np.abs(u) - .33, np.abs(v) - .25))
    return np.clip(np.maximum.reduce([petal - vein, ogee, dots]), 0, 1)
P = lambda ny_, nx_: np.maximum(motif(x * nx_, y * ny_), motif(x * nx_ + .5, y * ny_ + .5))
m = P(1, 2); m = cv2.GaussianBlur(m, (0, 0), 1.1); weave = fbm(120, 480, .2); age = fbm(1, 7, 1.5); g = .55 + m * .1 + weave * .012 + age * .02
nx, ny = slopes(m * 2.2 + weave * .1, .5); put('paper', np.dstack([g, g * .99, g * .965]), nx, ny, .92 - m * .3, 1.04, {'vary': .14})
# the hall's floor: marble squares, dark and light, forty centimetres
T = 4; i, j = np.floor(x * T), np.floor(y * T); e = np.minimum(np.minimum(x * T % 1, 1 - x * T % 1), np.minimum(y * T % 1, 1 - y * T % 1)); dark = (i + j) % 2
veins = np.zeros((N, N))
for q in range(3): w = fbm(2, 26, 1.7); veins = np.maximum(veins, np.exp(-np.abs(w) * (26 - q * 6)) * (.9 - q * .25))
cloud = fbm(2, 40, 1.6); tint = np.take(rng.normal(0, .035, 16), (i * T + j).astype(int)); L = .8 + cloud * .025 - veins * .17 + tint; K = .19 + cloud * .012 + veins * .3 + tint * .5
g = np.where(dark > 0, K, L); grout = 1 / (1 + np.exp(-(e - .0085) * 900)); g = g * grout + .34 * (1 - grout); warm = np.where(dark > 0, 1.0, .955)
nx, ny = slopes(grout * 2 + fbm(2, 9, 1.6) * .02, .5); wear = fbm(1, 12, 1.4); put('check', np.dstack([g, g * (.97 + .03 * warm), g * warm * .985]), nx, ny, np.where(grout > .5, .3 + wear * .035 + (dark == 0) * .03, .9), 1.6, {'shine': .62, 'rough': .75, 'vary': .1})
json.dump(info, open(f'{out}/materials.json', 'w'))
print(len(info), 'surfaces', sum(os.path.getsize(f'{out}/{k}_{s}.webp') for k in info for s in 'cn') // 1024, 'KB')

# ---- the skies: the top half and a little under the horizon, turned so that the photograph's sun is where the plan's is
def sky(name, path, sun, stretch, sat=1.):
    h = cv2.imread(path, cv2.IMREAD_UNCHANGED)[..., ::-1].astype('float64'); H, W = h.shape[:2]
    lum = cv2.GaussianBlur(h.mean(2), (0, 0), W / 400); sy, sx = np.unravel_index(lum[:H // 2 + 20].argmax(), lum[:H // 2 + 20].shape)
    # a point (azimuth a from +x towards +z) is at u = a / 2pi + .5
    want = (np.arctan2(sun[2], sun[0]) / (2 * np.pi) + .5) * W; h = np.roll(h, int(round(want - sx)), 1)
    el = (.5 - (np.arange(H) + .5) / H) * np.pi; w = np.cos(el)[:, None] * np.sin(np.maximum(el, 0))[:, None]
    cap = np.percentile(h[:H // 2], 99.4); q = np.minimum(h, cap); g = q.mean(2, keepdims=True); q = g + (q - g) * sat
    up = (q * np.maximum(w, 0)[..., None]).sum((0, 1)) / (np.maximum(w, 0).sum() * W)
    k = stretch / up.mean(); q *= k
    top = cv2.resize(q[:int(H * .54)].astype('float32'), (2048, int(1024 * .54)), interpolation=cv2.INTER_AREA); M = float(np.percentile(top, 99.9))
    Image.fromarray((np.sqrt(np.clip(top / M, 0, 1)) * 255 + rng.random(top.shape) - .5).clip(0, 255).round().astype('uint8')).save(f'{out}/sky_{name}.webp', quality=88, method=6)
    z = lambda a, b: [round(float(v), 3) for v in q[int(H * (.5 - b / 180)):int(H * (.5 - a / 180))].mean((0, 1))]
    print(name, 'sun was at', round((.5 - sy / H) * 180), 'deg; peak', round(M, 2), 'low sky', z(0, 12), 'high', z(50, 89), os.path.getsize(f'{out}/sky_{name}.webp') // 1024, 'KB')
    return round(M, 3)
unit = lambda v: np.array(v) / np.linalg.norm(v)
hd = os.path.join(src, '../../public/saltwater/sky')
if not os.path.isdir(hd): hd = 'public/saltwater/sky'
json.dump({'tannery': sky('tannery', f'{hd}/kloofendal_48d_partly_cloudy_puresky.hdr', unit((.52, .56, -.78)), 1.15, 1.05), 'lodge': sky('lodge', f'{hd}/qwantani_dusk_2_puresky.hdr', unit((-.62, .2, -.76)), .42, 1.05)}, open(f'{out}/skies.json', 'w'))
