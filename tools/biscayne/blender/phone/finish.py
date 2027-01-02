"""The last look of the hand (hand.py): skin by day warmer and deeper, by night a little lighter, then as webp into public/biscayne/ui/phone.   python3 finish.py <folder of hand.py>"""
import sys, os, numpy as np
from PIL import Image
O = sys.argv[1]; OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../public/biscayne/ui/phone'))
for n, dark, sat, warm in (('day', 1.40, 1.07, (1.04, .99, .94)), ('night', .90, 1.0, (1.02, 1, .98))):
    a = np.asarray(Image.open(f'{O}/hand_{n}.png').convert('RGBA')).astype(float) / 255; c = a[..., :3]; m = np.clip((c[..., 0] - c[..., 2] * 1.04) / .06, 0, 1)[..., None]
    q = np.clip(c, 0, 1) ** dark * (1.03 if n == 'day' else 1.06); g = q @ np.array([.3, .59, .11]); q = np.clip((g[..., None] + (q - g[..., None]) * sat) * np.array(warm), 0, 1); a[..., :3] = c + (q - c) * m; im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/hand_{n}.webp', quality=92, alpha_quality=95, method=6); print(n, os.path.getsize(f'{OUT}/hand_{n}.webp'))
