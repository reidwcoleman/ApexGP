"""Small copies (a quarter as wide) of the pictures that take longest to come: people, the surfaces of ground and houses, wall paintings, in one pack. The game begins with these and puts the
real ones in their place while one drives (src/biscayne/packs.ts `small`, people/textures.ts, finer.ts). Run again after changing one of those pictures:
  assets-src/biscayne/venv/bin/python tools/biscayne/first.py"""
import glob, io, json, os, struct
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/biscayne/'); L, B, at = {}, [], 0
def put(pattern, q, skip=(), by=4):
    global at
    n0 = at
    for f in sorted(glob.glob(D + pattern)):
        n = os.path.relpath(f, D)
        if n in skip: continue
        im = Image.open(f); o = io.BytesIO(); im.convert('RGBA' if im.mode in ('RGBA', 'P') else 'RGB').resize((max(1, im.width // by), max(1, im.height // by)), Image.LANCZOS).save(o, 'WEBP', quality=q, method=6, exact=True); b = o.getvalue(); L[n] = [at, len(b)]; B.append(b); at += len(b)
    print(pattern, round((at - n0) / 1e6, 2), 'MB')
put('people/t/*c.webp', 70, by=2); put('people/t/*[nmka].webp', 70, by=3); put('ground/s_*.webp', 80, ('ground/s_0.webp',)); put('ground/n_*.webp', 78, ('ground/n_0.webp',)); put('ground/d_*.webp', 82); put('ground/dn_*.webp', 82); put('facade/a[0-9]*.webp', 78); put('facade/m[0-9]*.webp', 78)
h = json.dumps(L, separators=(',', ':')).encode(); open(D + 'first.pack', 'wb').write(b'PK01' + struct.pack('<I', len(h)) + h + b''.join(B)); print(len(L), 'pictures', round(at / 1e6, 2), 'MB')
