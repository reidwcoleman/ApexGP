# The sky: Poly Haven's "the_sky_is_on_fire" (CC0), turned so the sun is in front of the club, the lamp post, houses and sea
# taken out, and made darker and hotter. python3 sky.py IN.hdr WORK_DIR
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hdr import load
from PIL import Image
a = load(sys.argv[1]); W = sys.argv[2]; H0, W0 = a.shape[:2]
# the lamp post: the sky either side of it, drawn across
for x0, x1, y0, y1 in [(915, 985, 660, 1024), (3835, 3862, 870, 1024)]:
    t = np.linspace(0, 1, x1 - x0)[None, :, None]; a[y0:y1, x0:x1] = a[y0:y1, x0 - 4:x0 - 3] * (1 - t) + a[y0:y1, x1 + 3:x1 + 4] * t
SUN_U, TO_U = .665, .692; OW, OH = 2048, 512
u = (np.arange(OW) + .5) / OW; el = (1 - (np.arange(OH) + .5) / OH) * 90.   # top row: straight up
src = (u - TO_U + SUN_U) % 1; away = np.abs((u - TO_U + .5) % 1 - .5) * 360
k = np.clip((away - 42) / 30, 0, 1); k = k * k * (3 - 2 * k)                 # how much there is on the skyline to hide
lift = k * 17 + .8
E = lift[None] + el[:, None] * (90 - lift[None]) / 90
y = (90 - E) / 180 * H0 - .5; x = np.broadcast_to(src * W0 - .5, y.shape)
y0 = np.clip(np.floor(y).astype(int), 0, H0 - 2); fy = (y - y0)[..., None]; x0 = np.floor(x).astype(int); fx = (x - x0)[..., None]
g = lambda yy, xx: a[yy, xx % W0]
o = (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy
# the grade: blues pulled down, the fire kept
l = (o * [.3, .55, .15]).sum(-1, keepdims=True); c = np.maximum(0, 1 + (o / np.maximum(l, 1e-4) - 1) * 1.45)
l2 = .5 * (l / .85) ** 2.5; l2 = l2 / (1 + l2 / 9)                          # the plain sky goes dark, the fire stays
o = c * l2 * np.array([1.18, .78, .62]) * (.45 + .55 * np.clip(1.15 - el[:, None, None] / 75, 0, 1)); o = np.minimum(o, 14)
np.save(f'{W}/sky_up.npy', o.astype(np.float32))
m = 14.; Image.fromarray((np.sqrt(np.clip(o / m, 0, 1)) * 255 + .5).astype(np.uint8)).save('public/flatline/sky.webp', quality=99, method=6)
lo = o[-14:].mean((0, 1)); print('horizon', lo.round(3), 'mean', o.mean((0, 1)).round(3), 'KB', os.path.getsize('public/flatline/sky.webp') // 1024)
json.dump({'k': m, 'low': lo.tolist()}, open('public/flatline/sky.json', 'w'))
Image.fromarray((np.clip(o / (1 + o * .25), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{W}/sky_up.jpg')

# the same clouds at night: the fire gone out of them, lit from under by the city
l = (o * [.3, .55, .15]).sum(-1, keepdims=True); n = (l / (l + .55)) ** 1.15; up = (el / 90)[:, None, None]
n = n * np.array([.2, .2, .42]) * (.55 + .45 * up) + np.exp(-up * 9) * np.array([.26, .1, .17]) * (.4 + n) + np.array([.006, .007, .016])
np.save(f'{W}/sky_night.npy', n.astype(np.float32)); Image.fromarray((np.sqrt(np.clip(n / 1., 0, 1)) * 255 + .5).astype(np.uint8)).save('public/flatline/sky_night.webp', quality=99, method=6)
print('night mean', n.mean((0, 1)).round(3), 'max', n.max().round(2), os.path.getsize('public/flatline/sky_night.webp') // 1024, 'KB')
