# the baked light as pictures: python3 tools/flatline/blend/light.py WORK. Their white is 6; they are kept as square roots
import sys, os, numpy as np
from PIL import Image
W, OUT = sys.argv[1], 'public/flatline'
if '--night' in sys.argv: a = np.load(f'{W}/N0.npy').astype(np.float32); b = a * 0
else: a, b = (np.load(f'{W}/{n}.npy').astype(np.float32) for n in ('L0', 'L1'))
def save(v, f, px, q):
    i = Image.fromarray((np.sqrt(np.clip(v / 6, 0, 1))[::-1] * 255 + .5).astype(np.uint8))
    if px != i.width: i = i.resize((px, px), Image.LANCZOS)
    i.save(f'{OUT}/{f}', quality=q, method=4); print(f, px, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB', 'mean', v.mean((0, 1)).round(3))
T = '_night' if '--night' in sys.argv else ''
save(np.maximum(0, a - b), f'light{T}.webp', a.shape[0], 82); save(a, f'light_low{T}.webp', a.shape[0] // 2, 80)
