"""Fetch the Microsoft Rocketbox avatars and clips we use (MIT) into assets-src/biscayne/people. Colour maps are kept as png/webp-lossless to save disk.
   python fetch.py avatars | anims     Files already on this Mac from older games are read from there."""
import json, os, sys, io, subprocess, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
ROOT = os.path.abspath(os.path.dirname(__file__) + '/../../..'); OUT = ROOT + '/assets-src/biscayne/people'; HOME = os.path.expanduser('~')
RAW = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
F = ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_03', 'Female_Adult_08', 'Female_Adult_11', 'Female_Adult_12', 'Female_Adult_13', 'Female_Adult_15', 'Female_Adult_17', 'Female_Party_01', 'Female_Party_02', 'Sports_Female_01', 'Sports_Female_02', 'Business_Female_01', 'Business_Female_03', 'Business_Female_04', 'Medical_Female_01', 'Security_Female_01', 'Female_Adult_05', 'Female_Adult_14']
M = ['Male_Adult_01', 'Male_Adult_02', 'Male_Adult_03', 'Male_Adult_04', 'Male_Adult_06', 'Male_Adult_08', 'Male_Adult_09', 'Male_Adult_10', 'Male_Adult_11', 'Male_Adult_12', 'Male_Adult_14', 'Male_Adult_16', 'Male_Adult_17', 'Male_Adult_20', 'Sports_Male_01', 'Sports_Male_02', 'Sports_Male_03', 'Sports_Male_04', 'Business_Male_01', 'Business_Male_03', 'Business_Male_05', 'Business_Male_06', 'Business_Male_07', 'Construction_Male_03', 'Construction_Male_07', 'Construction_Male_08', 'Police_Male_01', 'Police_Male_06', 'Security_Male_01', 'Wood_Male_01', 'Pilot_Female_02', 'Police_Male_04']
tree = json.load(open(OUT + '/tree.json'))['tree']; paths = [e['path'] for e in tree if e['type'] == 'blob']
def get(url):
    for k in range(4):
        try: return urllib.request.urlopen(url, timeout=120).read()
        except Exception as e: err = e
    raise err
def avatar(n):
    d = f'{OUT}/avatars/{n}'; os.makedirs(d, exist_ok=True); got = []
    cat = 'Adults' if any(p.startswith(f'Assets/Avatars/Adults/{n}/') for p in paths) else 'Professions'
    for p in paths:
        if not p.startswith(f'Assets/Avatars/{cat}/{n}/'): continue
        b = os.path.basename(p)
        if p.endswith('.fbx'):
            o = f'{d}/{b}'
            if not os.path.exists(o): open(o, 'wb').write(get(RAW + urllib.parse.quote(p)))
        elif p.endswith('.tga') and 'wrinkle' not in b:
            o = f'{d}/{b[:-4]}.png'
            if os.path.exists(o): continue
            src = next((q for q in (f'{HOME}/{g}/assets-src/rocketbox/avatars/{n}/{b}' for g in ('ApexGP', 'ApexGP-city')) if os.path.exists(q)), None)
            im = Image.open(src) if src else Image.open(io.BytesIO(get(RAW + urllib.parse.quote(p)))); im.load(); im.save(o, compress_level=1)
        got.append(b)
    return n, len(got)
if __name__ == '__main__':
    if sys.argv[1] == 'avatars':
        with ThreadPoolExecutor(6) as ex:
            for n, k in ex.map(avatar, sys.argv[2:] or F + M): print(n, k, flush=True)
    else:
        want = sys.argv[2:]
        def one(b):
            p = next(p for p in paths if p.endswith('/' + b)); o = f'{OUT}/anims/{b}'
            if not os.path.exists(o):
                src = next((q for q in (f'{HOME}/{g}/assets-src/rocketbox/anims/{b}' for g in ('ApexGP', 'ApexGP-city')) if os.path.exists(q)), None)
                open(o, 'wb').write(open(src, 'rb').read() if src else get(RAW + urllib.parse.quote(p)))
            return b
        with ThreadPoolExecutor(8) as ex:
            for b in ex.map(one, want): print(b)
