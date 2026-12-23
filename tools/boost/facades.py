#!/usr/bin/env python3
"""Neo Tokyo's facade tiles (blender/boostfacades.py renders them, <kind>_a.png and <kind>_b.png) packed
into what ships: seven columns, one a kind, the wall on top and its rooms' light below.
  python3 tools/boost/facades.py <folder of tiles>   ->  public/boost/facades.webp, facades_s.webp (Chromebook mode)
  ... <folder> miami   ->  facades_miami.webp, facades_miami_s.webp"""
import os, sys
from PIL import Image

KINDS = ['flats', 'office', 'capsule', 'works', 'club', 'block', 'street']
MIAMI = ['condo', 'glass', 'deco', 'stucco', 'lounge', 'ribbon', 'strip']  # (in the same slots)
CITY = '_miami' if 'miami' in sys.argv[2:] else ''
if CITY:
    KINDS = MIAMI
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'boost')
for name, w, h, q in (('facades' + CITY, 512, 1024, 80), ('facades' + CITY + '_s', 256, 512, 82)):
    im = Image.new('RGB', (w * 7, h * 2))
    for i, k in enumerate(KINDS):
        for j, s in enumerate('ab'):
            im.paste(Image.open(os.path.join(sys.argv[1], f'{k}_{s}.png')).convert('RGB').resize((w, h), Image.LANCZOS), (i * w, j * h))
    p = os.path.join(OUT, name + '.webp')
    im.save(p, quality=q, method=6)
    print(name, im.size, os.path.getsize(p) // 1024, 'KB')
