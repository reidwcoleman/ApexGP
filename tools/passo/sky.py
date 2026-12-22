"""A photographed sky (Poly Haven, CC0) as the game's cloud map: red = how much cloud, green = how bright it is. Rows run from the
horizon (top) to straight up.  python3 tools/passo/sky.py <hdri name>"""
import sys, os, numpy as np
from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
def hdr(p):
    d = open(p, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i); q = d[i:j].split(); H, W = int(q[1]), int(q[3]); b = np.frombuffer(d, np.uint8, offset=j + 1); o = np.zeros((H, W, 4), np.uint8); k = 0
    for y in range(H):
        k += 4
        for c in range(4):
            x = 0
            while x < W:
                n = int(b[k]); k += 1
                if n > 128: o[y, x:x + n - 128, c] = b[k]; k += 1; x += n - 128
                else: o[y, x:x + n, c] = b[k:k + n]; k += n; x += n
    return o[..., :3].astype(np.float32) * np.exp2(o[..., 3:].astype(np.float32) - 136)
a = hdr(f'{R}/assets-src/passo/hdri/{sys.argv[1]}.hdr'); H, W = a.shape[:2]; a = a[:H // 2][::-1]; l = a.mean(2); l = np.minimum(l, np.percentile(l, 99.2)); blue = a[..., 2] / np.maximum(a[..., 0], 1e-4); rank = lambda x: np.interp(x, np.sort(x.ravel())[::97], np.linspace(0, 1, len(x.ravel()[::97])))
# cloud is where the sky is not blue; in an all-over grey sky, where it is heaviest
cl = rank(-blue + .15 * l / l.mean()); from_h = np.linspace(0, 1, H // 2)[:, None]; br = l / np.maximum(np.stack([l.mean(1)] * W, 1), 1e-4); g = np.clip(.62 + (br - 1) * .75, .12, 1)
im = Image.fromarray(np.uint8(np.dstack([cl, g, g]) * 255)).resize((2048, 512), Image.LANCZOS); im.save(f'{R}/public/passo/sky.webp', quality=88, method=6); im.resize((1000, 250)).save(sys.argv[2]); print(a.shape, os.path.getsize(f'{R}/public/passo/sky.webp') // 1024)
