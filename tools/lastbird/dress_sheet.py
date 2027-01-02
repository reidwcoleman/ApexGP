# The sheet for blend/dress.py: colour, and bumps with roughness.  python3 -I tools/lastbird/dress_sheet.py FOLDER_OF_GLTF
import sys, json, numpy as np; from PIL import Image
D = sys.argv[1]; S = json.load(open(D + '/slots.json')); K = 512; C = Image.new('RGB', (K * 4, K * 4), (90, 90, 90)); N = Image.new('RGB', (K * 4, K * 4), (128, 128, 200))
for i, s in enumerate(S):
    at = (i % 4 * K, i // 4 * K); C.paste(Image.open(s['c']).convert('RGB').resize((K, K), Image.LANCZOS), at)
    n = np.asarray(Image.open(s['n']).convert('RGB').resize((K, K), Image.LANCZOS)).copy() if 'n' in s else np.full((K, K, 3), 128, np.uint8); n[..., 2] = np.asarray(Image.open(s['r']).convert('RGB').resize((K, K), Image.LANCZOS))[..., 1] if 'r' in s else 180; N.paste(Image.fromarray(n), at)
C.save('public/lastbird/dress_c.webp', quality=84); N.save('public/lastbird/dress_n.webp', quality=84); C.resize((1024, 1024), Image.LANCZOS).save('public/lastbird/dress_low.webp', quality=80)
