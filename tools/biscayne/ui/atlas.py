"""Pictures for the progress pages from full-size shots of the game:  atlas.py <folder with t0..t3.jpg.N.jpg and c1, c2>   -> public/biscayne/ui/places.webp, ui/cards/*.webp, src/biscayne/play/ui/shots.ts"""
import json, os, sys
from PIL import Image, ImageEnhance
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'); D = sys.argv[1]; U = R + '/public/biscayne/ui/'; ids = [p['id'] for p in json.load(open(R + '/public/biscayne/geo/map.json'))['places']]; C, w, h = 7, 300, 168
s = Image.new('RGB', (C * w, -(-len(ids) // C) * h))
for i in range(len(ids)):
    m = Image.open(f'{D}/t{i // 11}.jpg.{i % 11 + 1}.jpg').convert('RGB').resize((w, h), Image.LANCZOS); s.paste(ImageEnhance.Color(m).enhance(1.12), (i % C * w, i // C * h))
s.save(U + 'places.webp', quality=74, method=6); open(R + '/src/biscayne/play/ui/shots.ts', 'w').write("/** Which place is where in public/biscayne/ui/places.webp (written by tools/biscayne/ui/atlas.py) */\nexport const SHOTS = { cols: %d, ids: '%s'.split(' ') };\n" % (C, ' '.join(ids)))
os.makedirs(U + 'cards', exist_ok=True); CARDS = json.load(open(D + '/cards.json'))
for k, (f, x, y, H) in CARDS.items():  # picture, middle of the cut and its height as shares of the picture
    m = Image.open(f'{D}/{f}').convert('RGB'); W0, H0 = m.size; hh = H * H0; ww = hh * 484 / 720; cx, cy = x * W0, y * H0; m = m.crop([int(v) for v in (cx - ww / 2, cy - hh / 2, cx + ww / 2, cy + hh / 2)]).resize((484, 720), Image.LANCZOS); ImageEnhance.Contrast(ImageEnhance.Color(m).enhance(1.15)).enhance(1.06).save(U + f'cards/{k}.webp', quality=76, method=6)
print(sum(os.path.getsize(U + 'cards/' + f) for f in os.listdir(U + 'cards')), os.path.getsize(U + 'places.webp'))
