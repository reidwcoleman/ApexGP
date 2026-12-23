"""Surfaces of the desert, from the scans: colour, and slope + roughness, 1024 across. Then the race banners. (cloth_c/_n.png are Venice's, copied over.)"""
import numpy as np, cv2, os
from PIL import Image, ImageDraw, ImageFont
H = os.path.dirname(os.path.abspath(__file__)); T, OUT = H + '/../../assets-src/desert/tex/', H + '/../../assets-src/desert/surf/'; N = 1024
def even(c, k):      # takes the slow light and dark out, so that it does not show as a repeat
    q = cv2.resize(c, (128, 128), interpolation=cv2.INTER_AREA); b = cv2.resize(cv2.GaussianBlur(np.tile(q, (3, 3, 1)), (0, 0), k / 8), (3 * N, 3 * N), interpolation=cv2.INTER_CUBIC)[N:2 * N, N:2 * N]; return c / np.maximum(b, 4) * b.mean((0, 1))
for name, n, bump, ev in (('sand', 'red_sand', 1.6, 90), ('dirt', 'red_laterite_soil_stones', 1.2, 90), ('gravel', 'red_dirt_mud_01', 1.1, 120), ('sandstone', 'sandstone_cracks', 1.3, 160), ('cliff', 'cliff_side', 1.2, 330), ('rough', 'rock_face_03', 1.2, 200), ('planks', 'raw_plank_wall', 1., 0), ('ply', 'plywood', 1., 0), ('paint', 'distressed_painted_planks', 1., 0)):
    c, nn, r = (cv2.resize(cv2.imread(f'{T}{n}_{k}.jpg'), (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) for k in 'cnr'); c = even(c, ev) if ev else c; v = nn / 127.5 - 1; x, y = v[..., 2] * bump, v[..., 1] * bump
    cv2.imwrite(f'{OUT}{name}_c.png', np.clip(c, 0, 255).astype(np.uint8)); cv2.imwrite(f'{OUT}{name}_n.png', np.clip(np.dstack([r[..., 1], y * 127.5 + 127.5, x * 127.5 + 127.5]), 0, 255).astype(np.uint8)); print(name, c.mean((0, 1)).round()[::-1])
FT = '/System/Library/Fonts/Avenir Next Condensed.ttc'; S = 2; im = Image.new('RGB', (1024 * S, 1024 * S)); d = ImageDraw.Draw(im)
B = [('DISCESA', '#1b6a70', '#efe6d0', 8), ('RED LEDGE', '#c43a22', '#fbeedb', 8), ('SERENISSIMA', '#20303c', '#e8dcc0', 8), ('LAGUNA', '#e07a2c', '#22282c', 9), ('CAÑON 26 M', '#efe6d0', '#a8321e', 8), ('MESA CICLI', '#26333a', '#f0a040', 9), ('SAGE & STONE', '#7c8d74', '#f8f0de', 5), ('TORRE CICLI', '#efe6d0', '#1b6a70', 9),
     ('RED LEDGE', '#26333a', '#e0482c', 8), ('DISCESA', '#efe6d0', '#c43a22', 8), ('SLICKROCK', '#c98a4a', '#2a2420', 8), ('LAGUNA', '#1b6a70', '#f2c070', 9), ('MESA CICLI', '#c43a22', '#fbeedb', 9), ('SERENISSIMA', '#efe6d0', '#20303c', 8), ('RED LEDGE', '#e07a2c', '#fff4e0', 8), ('DISCESA', '#20303c', '#efe6d0', 8)]
for i, (s, a, b, w) in enumerate(B):
    x, y = (i // 8) * 512 * S, (i % 8) * 128 * S; d.rectangle([x, y, x + 512 * S, y + 128 * S], fill=a); t = Image.new('RGBA', (2400, 420), (0, 0, 0, 0)); ImageDraw.Draw(t).text((40, 20), s, font=ImageFont.truetype(FT, 300, index=w), fill=b); t = t.crop(t.getbbox()); k = min(440 * S / t.width, 74 * S / t.height); t = t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS); im.paste(t, (x + (512 * S - t.width) // 2, y + (128 * S - t.height) // 2), t); d.rectangle([x, y + 118 * S, x + 512 * S, y + 122 * S], fill=b)
im.resize((1024, 1024), Image.LANCZOS).save(OUT + '_race.png')
