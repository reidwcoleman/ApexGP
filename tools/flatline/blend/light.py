# the baked light as pictures: python3 tools/flatline/blend/light.py WORK. Their white is 6; they are kept as square roots
import sys, os, numpy as np
from PIL import Image
W, OUT = sys.argv[1], 'public/flatline'; a, b = (np.load(f'{W}/{n}.npy').astype(np.float32) for n in ('L0', 'L1'))
def save(v, f, px, q):
    i = Image.fromarray((np.sqrt(np.clip(v / 6, 0, 1))[::-1] * 255 + .5).astype(np.uint8))
    if px != i.width: i = i.resize((px, px), Image.LANCZOS)
    i.save(f'{OUT}/{f}', quality=q, method=4); print(f, px, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB', 'mean', v.mean((0, 1)).round(3))
save(np.maximum(0, a - b), 'light.webp', a.shape[0], 82); save(a, 'light_low.webp', a.shape[0] // 2, 80)
