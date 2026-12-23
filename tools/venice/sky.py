"""The sky: finds the sun in the photographed dome, takes it out (Blender and the game shine their own), writes the game's picture."""
import cv2, numpy as np, json, os
PL = os.environ.get('PLACE', 'venice'); SET = dict(venice={}, desert=dict(el=37., az=322., sun=[7.4, 6.15, 4.75]))[PL]     # (the desert's sun is set lower than in the photograph, for longer shadows)
H = os.path.dirname(os.path.abspath(__file__)); A = f'{H}/../../assets-src/{PL}/'; a = cv2.imread(A + 'hdr/sky4k.hdr', -1); h, w = a.shape[:2]; L = a.mean(2); y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(L, (0, 0), 6)), L.shape)
el = 90 - (y + .5) / h * 180; print('sun el', el, 'u', x / w, 'peak', L.max()); yy, xx = np.mgrid[0:h, 0:w]; th = np.arccos(np.clip(np.sin(np.radians(el)) * np.sin(np.pi / 2 - (yy + .5) / h * np.pi) + np.cos(np.radians(el)) * np.cos(np.pi / 2 - (yy + .5) / h * np.pi) * np.cos((xx - x) / w * 2 * np.pi), -1, 1))
dom = np.cos(np.pi / 2 - (yy + .5) / h * np.pi) * (np.pi / h) * (2 * np.pi / w); c = np.median(a[(th > .1) & (th < .13)], 0); d = a.copy(); k = np.clip((th - .035) / .06, 0, 1)[..., None]; cap = np.minimum(a, 9.); d = cap * k + np.minimum(cap, c) * (1 - k)
sun = ((a - d) * dom[..., None]).sum((0, 1)); print('sun irradiance bgr', sun, 'sky irr', (d[:h // 2] * (dom * np.maximum(0, np.sin(np.pi / 2 - (yy + .5) / h * np.pi)))[:h // 2, :, None]).sum((0, 1)))
d[h // 2:] = d[h // 2 - 30:h // 2].mean(0)[None] * .6                       # below the horizon: haze
cv2.imwrite(A + 'build/sky.hdr', cv2.resize(d, (2048, 1024), interpolation=cv2.INTER_AREA).astype(np.float32))
top = cv2.resize(d[:int(h * .54)], (4096, 1106), interpolation=cv2.INTER_AREA); s = 9.; q = np.sqrt(np.clip(top / s, 0, 1)) * 255; out = f'{H}/../../public/{PL}/'; cv2.imwrite(out + 'sky.webp', q.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 95]); cv2.imwrite(out + 'sky_low.webp', cv2.resize(q, (2048, 553), interpolation=cv2.INTER_AREA).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 93])
json.dump(dict(el=float(el), u=float((x + .5) / w), scale=s, cover=.54) | SET, open(out + 'sky.json', 'w')); print(os.path.getsize(out + 'sky.webp') // 1024, 'KB')
