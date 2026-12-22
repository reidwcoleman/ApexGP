"""small copies of the pictures the lean (Chromebook) drawing uses, so a slow machine need not fetch and unpack the big ones only to shrink them:
python3 tools/passo/lite.py  ->  public/passo/lite/...   (run again after any of these pictures change)"""
import glob, os
from PIL import Image
R = os.path.join(os.path.dirname(__file__), '../../public/passo/'); n0 = n1 = 0
def small(p, w, q):
    global n0, n1
    im = Image.open(R + p); o = R + 'lite/' + p; os.makedirs(os.path.dirname(o), exist_ok=True)
    if im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(o, 'WEBP', quality=q, method=6, exact=True); n0 += os.path.getsize(R + p); n1 += os.path.getsize(o)
for f in sorted(glob.glob(R + 'forest/ground_*_c.webp') + glob.glob(R + 'forest/bark_*_c.webp')): small(f[len(R):], 512, 80)
for f in sorted(glob.glob(R + 'sky/*.webp')): small(f[len(R):], 2048, 84)
small('forest/leaf_c.webp', 1024, 84); small('smoke.webp', 512, 84); print(n0 // 1024, 'KB ->', n1 // 1024, 'KB')
