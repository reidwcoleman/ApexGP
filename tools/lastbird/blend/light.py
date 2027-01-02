# the baked light as pictures: python3 tools/lastbird/blend/light.py WORK. Their white is 6; kept as cube roots, which is kind to the dark. light.webp is all but
# the sun's own beam, sun.webp is only where that falls, light_low.webp is both together at half the size
import sys, os, numpy as np
from PIL import Image
W, OUT = sys.argv[1], 'public/lastbird'; a = np.load(f'{W}/L0.npy').astype(np.float32); b = np.load(f'{W}/L1.npy').astype(np.float32); P = a.shape[0]
def save(v, f, px, q):
    i = Image.fromarray((np.cbrt(np.clip(v / 6, 0, 1))[::-1] * 255 + .5).astype(np.uint8)); i = i if px == P else i.resize((px, px), Image.LANCZOS); i.save(f'{OUT}/{f}', quality=q, method=4, use_sharp_yuv=True); print(f, px, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB', 'mean', v.mean((0, 1)).round(3))
save(np.maximum(0, a - b), 'light.webp', P, 90); save(a, 'light_low.webp', P // 2, 90)
s = np.clip(b[..., 0] / max(.01, np.percentile(b[..., 0], 99.5)), 0, 1)[::-1]; i = Image.fromarray((s * 255).astype(np.uint8)).resize((P // 2, P // 2), Image.LANCZOS); i.save(f'{OUT}/sun.webp', quality=70, method=4); print('sun.webp', os.path.getsize(f'{OUT}/sun.webp') // 1024, 'KB')
