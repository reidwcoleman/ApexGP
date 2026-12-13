#!/usr/bin/env python3
"""Convert a Poly Haven HDRI (4096 x 2048 .hdr, CC0) into Splitline's sky files.

  python3 tools/splitline/sky.py <file.hdr> <id> [--sky-only]

Writes public/splitline/sky/<id>_sky.webp (the upper 56 % of the sphere, the background),
<id>_env.webp (1024 x 512, the whole sphere, for image-based light) and the entry in skies.json.
Each channel is stored as v = log2(L K + 1) / R, K = 1 / the sky's median luminance (src/splitline/sky.ts).
The background uses its own, shorter range (Rs = 5: up to 31 x the median, 1.4 % a step; at R = 12 the
steps are 3.3 % a channel and a clear sky bands into colours), lossless; the sun's disc is drawn by the
shader. --sky-only rewrites just the background of a sky already in skies.json, keeping its numbers.
"""
import sys, json, os
import numpy as np, cv2
from PIL import Image

src, sid = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'splitline', 'sky')
img = cv2.cvtColor(cv2.imread(src, cv2.IMREAD_UNCHANGED), cv2.COLOR_BGR2RGB).astype(np.float64)
H, W = img.shape[:2]
assert (W, H) == (4096, 2048), (W, H)
lum = img @ np.array([0.2126, 0.7152, 0.0722])
mf = os.path.join(out, 'skies.json')
man = json.load(open(mf))
only = '--sky-only' in sys.argv
R, Rs, h = 12.0, 5.0, 0.56
sky = man[sid]['sky'] if only else float(np.median(lum[: int(H * 0.45)]))
K = man[sid]['K'] if only else 1.0 / sky
enc = lambda a, r: (np.clip(np.log2(a * K + 1) / r, 0, 1) * 255 + 0.5).astype(np.uint8)
Image.fromarray(enc(img[: int(H * h)], Rs)).save(os.path.join(out, f'{sid}_sky.webp'), lossless=True, method=6)
if only:
    man[sid]['Rs'] = Rs
else:
    blur = cv2.GaussianBlur(lum.astype(np.float32), (0, 0), 3)
    y, x = np.unravel_index(int(np.argmax(blur[: H // 2])), blur[: H // 2].shape)
    th, phi = (y + 0.5) / H * np.pi, ((x + 0.5) / W - 0.5) * 2 * np.pi
    horizon = img[int(H * 0.465): int(H * 0.495)].reshape(-1, 3).mean(0)
    env = cv2.resize(np.minimum(img, 4095.0 / K).astype(np.float32), (1024, 512), interpolation=cv2.INTER_AREA)
    Image.fromarray(enc(env.astype(np.float64), R)).save(os.path.join(out, f'{sid}_env.webp'), quality=95, method=6)
    man[sid] = {'K': K, 'R': R, 'Rs': Rs, 'horizon': [float(v) for v in horizon], 'sky': sky, 'sunPix': [int(x), int(y)], 'sunLum': float(lum[y, x]),
                'sunDir': [float(np.cos(phi) * np.sin(th)), float(np.cos(th)), float(np.sin(phi) * np.sin(th))], 'h': h}
    print(sid, 'sky median', round(sky, 3), 'sun elevation', round(90 - np.degrees(th), 1), 'deg, sun lum', round(float(lum[y, x])), 'horizon', np.round(horizon, 2))
json.dump(man, open(mf, 'w'), indent=1)
print(sid, 'sky', os.path.getsize(os.path.join(out, f'{sid}_sky.webp')) // 1024, 'KB')
