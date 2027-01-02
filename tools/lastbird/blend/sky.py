# The sky: Poly Haven's "scythian_tombs_puresky" (CC0), turned to put its sun off the starboard bow, darkened to the end of a
# storm.  python3 sky.py IN.hdr WORK
import sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hdr import load
from PIL import Image
a = load(sys.argv[1]); W = sys.argv[2]; H0, W0 = a.shape[:2]; up = a[:H0 // 2]
l = up.mean(2); b = np.sort(l.ravel())[-400:].mean(); y, x = np.unravel_index(l.argmax(), l.shape); print('sun at elevation', round(90 - (y + .5) / H0 * 180, 1), 'u', round(x / W0, 3), 'peak', l.max().round(1), 'mean', l.mean().round(3))
SUN = np.array([.62, .30, -.70]); SUN /= np.linalg.norm(SUN); TO_U = (math.atan2(SUN[2], SUN[0]) / math.tau + .5) % 1; SUN_U = x / W0
OW, OH = 2048, 512; u = (np.arange(OW) + .5) / OW; el = (1 - (np.arange(OH) + .5) / OH) * 90
yy = np.clip((90 - el) / 180 * H0 - .5, 0, H0 // 2 - 1.01); xx = ((u - TO_U + SUN_U) % 1) * W0 - .5; k = W0 // OW
blur = up[:, :].copy()
if k > 1: blur = up[:H0 // 2 // k * k, :W0 // k * k].reshape(H0 // 2 // k, k, W0 // k, k, 3).mean((1, 3)); yy = yy / k; xx = xx / k
h, w = blur.shape[:2]; y0 = np.clip(np.floor(yy).astype(int), 0, h - 2); fy = np.clip(yy - y0, 0, 1)[:, None, None]; x0 = np.floor(xx).astype(int); fx = (xx - x0)[None, :, None]
g = lambda r, c: blur[np.clip(r, 0, h - 1)][:, c % w]
o = (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy
m = (o @ [.3, .59, .11]).mean(); o = o / m * .42                                                   # an overcast's worth of light
L = (o @ [.3, .59, .11])[..., None]; c = np.maximum(0, 1 + (o / np.maximum(L, 1e-4) - 1) * 1.25); near = np.cos((u - TO_U) * math.tau)[None, :, None] * .5 + .5; E = el[:, None, None] / 90
L2 = .42 * (L / .42) ** 1.45; storm = .62 + .55 * near ** 1.5                                            # heavier clouds, darkest away from the sun
warm = np.array([1.12, 1.0, .84]) * near ** 3 + np.array([.88, .98, 1.12]) * (1 - near ** 3)
o = np.minimum(c * L2 * storm * warm, 9).astype(np.float32); np.save(f'{W}/sky_up.npy', o)
M = 9.; Image.fromarray((np.clip(o / M, 0, 1) ** .25 * 255 + np.random.default_rng(1).random(o.shape)).clip(0, 255).astype(np.uint8)).save('public/lastbird/sky.webp', quality=97, method=6)   # (kept as its fourth root: the dark clouds need the steps)
lo = o[-10:].mean(0); json.dump({'k': M, 'sun': SUN.round(4).tolist(), 'horizon': o[-10:].mean((0, 1)).round(4).tolist()}, open('public/lastbird/sky.json', 'w'))
print('TO_U', TO_U, 'horizon', o[-10:].mean((0, 1)).round(3), 'mean', o.mean((0, 1)).round(3), 'max', o.max((0, 1)).round(2), os.path.getsize('public/lastbird/sky.webp') // 1024, 'KB')
Image.fromarray((np.clip(o * 1.1 / (1 + o * .35), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{W}/sky.jpg')
