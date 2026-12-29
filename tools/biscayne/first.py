"""Small copies (a quarter as wide) of the pictures that take longest to come: people, the surfaces of ground and houses, wall paintings, the photograph from the air, the house in the Keys, the truck's rust, in one pack. The game begins with these and puts the
real ones in their place while one drives (src/biscayne/packs.ts `small`, people/textures.ts, finer.ts). Run again after changing one of those pictures:
  assets-src/biscayne/venv/bin/python tools/biscayne/first.py"""
import glob, io, json, os, struct
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/biscayne/'); L, B, at = {}, [], 0
def done(name):
    global L, B, at
    h = json.dumps(L, separators=(',', ':')).encode(); open(D + name, 'wb').write(b'PK01' + struct.pack('<I', len(h)) + h + b''.join(B)); print(name, len(L), 'pictures', round(at / 1e6, 2), 'MB'); L, B, at = {}, [], 0
def put(pattern, q, skip=(), by=4):
    global at
    n0 = at
    for f in sorted(glob.glob(D + pattern)):
        n = os.path.relpath(f, D)
        if n in skip: continue
        im = Image.open(f); o = io.BytesIO(); im.convert('RGBA' if im.mode in ('RGBA', 'P') else 'RGB').resize((max(1, im.width // by), max(1, im.height // by)), Image.LANCZOS).save(o, 'WEBP', quality=q, method=6, exact=True); b = o.getvalue(); L[n] = [at, len(b)]; B.append(b); at += len(b)
    print(pattern, round((at - n0) / 1e6, 2), 'MB')
put('people/t/*c.webp', 66, by=3); put('people/t/*[nmka].webp', 60, by=5); put('ground/s_*.webp', 80); put('ground/n_1[23].webp', 48); put('ground/n_*.webp', 74, skip=('ground/n_12.webp', 'ground/n_13.webp')); put('ground/d_*.webp', 80); put('ground/dn_*.webp', 78); put('facade/a[0-9]*.webp', 76); put('facade/n[0-9]*.webp', 70, by=2); put('facade/m[0-9]*.webp', 76)
put('geo/aerial_0.webp', 70, by=3); put('geo/skyvis.webp', 92, by=2); put('ground/water.webp', 86); put('ground/around.webp', 80); put('ground/foam.webp', 80); put('cars/people.webp', 80, by=3); done('first.pack')
# only for who begins in the Keys
put('house/a_*.webp', 76); put('house/n_*.webp', 76); put('cars/mule_wear.webp', 82); done('first_keys.pack')
