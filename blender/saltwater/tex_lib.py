# Packs the scanned texture sets into the game's texture-array layers:
#   <layer>_c.webp  albedo (sRGB)        <layer>_n.webp  normal x, normal y, roughness
#   python3 blender/saltwater/tex_lib.py [size]
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.expanduser('~/Saltwater-src/tex')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'public', 'saltwater', 'tex')
# keep in sync with lib.LAYERS
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib.py')).read()
ns = {}
exec(src[src.index('LAYERS = '):src.index('# flags:')], ns)
LAYERS = ns['LAYERS']
S = int(sys.argv[1]) if len(sys.argv) > 1 else 1024
os.makedirs(OUT, exist_ok=True)
for name in LAYERS:
    if name == 'flat':
        Image.new('RGB', (S, S), (255, 255, 255)).save(f'{OUT}/flat_c.webp', quality=90)
        Image.new('RGB', (S, S), (128, 128, 255)).save(f'{OUT}/flat_n.webp', quality=90)
        continue
    d = os.path.join(SRC, name)
    c = Image.open(f'{d}/diff.jpg').convert('RGB')
    if c.size != (S, S):
        c = c.resize((S, S), Image.LANCZOS)
    c.save(f'{OUT}/{name}_c.webp', quality=88)
    n = np.asarray(Image.open(f'{d}/nor.jpg').convert('RGB').resize((S, S), Image.LANCZOS))
    r = np.asarray(Image.open(f'{d}/rough.jpg').convert('L').resize((S, S), Image.LANCZOS))
    out = np.stack([n[:, :, 0], n[:, :, 1], r], axis=2)
    Image.fromarray(out.astype(np.uint8)).save(f'{OUT}/{name}_n.webp', quality=90)
    print('layer', name)
