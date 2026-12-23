"""Pictures for the rider and the bike (after blender/venice/bike.py): gloves made from the arm model's own stitching, the jersey's print, lettering.
-> public/venice/t/rider_c.webp, rider_n.webp (gloves), bike_c.webp (left half: the sleeve, wrist at the top; right half: lettering, cut out)"""
import numpy as np, cv2, os
from PIL import Image, ImageDraw, ImageFont
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); z = np.load(R + '/assets-src/venice/build/arm_tex.npz'); N = 2048; T = R + '/public/venice/t/'; rng = np.random.default_rng(2)
up = lambda a: cv2.resize(a, (N, N), interpolation=cv2.INTER_CUBIC); c, r, n = (up(np.clip(z[k], 0, 1).astype(np.float32)) for k in 'crn')
def save(f, a, q, q2=6): b = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); b = b[..., [2, 1, 0, 3] if b.shape[2] == 4 else [2, 1, 0]]; cv2.imwrite(T + f + '.webp', b, [cv2.IMWRITE_WEBP_QUALITY, q]); cv2.imwrite(T + 'low/' + f + '.webp', cv2.resize(b, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q - q2]); print(f, os.path.getsize(T + f + '.webp') // 1024, 'KB')
fuzz = cv2.GaussianBlur(rng.normal(0, 1, (N, N)).astype(np.float32), (0, 0), 1.); fuzz = (fuzz / fuzz.std())[..., None]
# ---- gloves. Every corner of the hand knows how far up the hand it is (hf), how far across (ha) and whether it is on the back; painted into the picture face by face
H, F = z['hand'], z['faces']; maps = np.zeros((N, N, 4), np.float32); px = np.c_[H[:, 0], 1 - H[:, 1]] * N
for q in F:
    if H[q, 5].max() > 0: continue
    a = px[q]; x0, y0 = np.floor(a.min(0) - 2).astype(int); x1, y1 = np.ceil(a.max(0) + 3).astype(int); x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(N, x1), min(N, y1)
    if x1 <= x0 or y1 <= y0: continue
    yy, xx = np.mgrid[y0:y1, x0:x1]; d = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
    if abs(d) < 1e-6: continue
    w0 = ((a[1, 1] - a[2, 1]) * (xx - a[2, 0]) + (a[2, 0] - a[1, 0]) * (yy - a[2, 1])) / d; w1 = ((a[2, 1] - a[0, 1]) * (xx - a[2, 0]) + (a[0, 0] - a[2, 0]) * (yy - a[2, 1])) / d; w2 = 1 - w0 - w1; e = 2.5 / max(np.ptp(a[:, 0]), np.ptp(a[:, 1]), 1); m = (w0 > -e) & (w1 > -e) & (w2 > -e); v = w0[..., None] * H[q[0], 2:5] + w1[..., None] * H[q[1], 2:5] + w2[..., None] * H[q[2], 2:5]; maps[y0:y1, x0:x1][m] = np.dstack([v, np.ones_like(w0)])[m]
hf, ha, bk, on = (maps[..., i] for i in range(4)); S_ = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
skin = np.clip((c[..., 0] - c[..., 2]) / .10, 0, 1); skin = cv2.GaussianBlur(cv2.dilate(skin, np.ones((5, 5))), (0, 0), 2); back = S_(.05, .45, bk); ao = np.clip(r[..., 0], 0, 1); lum = c.mean(2); seam = np.clip(lum / (cv2.GaussianBlur(lum, (0, 0), 24) + .02), .5, 1.6)
base = np.array([.115, .122, .130]); teal = np.array([.10, .335, .345]); cream = np.array([.80, .775, .70]); cop = np.array([.66, .315, .13]); G = np.tile(base, (N, N, 1)).astype(np.float32); G *= (.90 + .16 * seam)[..., None]
pal = 1 - back; G = G * (1 - .35 * pal[..., None])      # suede in the palm
def lay(m, col): global G; G = G * (1 - m[..., None]) + col * m[..., None]
top = back * (1 - skin); sweep = hf + ha * .55; dots = (np.hypot((ha * 260) % 1 - .5, (hf * 260) % 1 - .5) < np.clip((.098 - hf) / .07, 0, 1) * .62).astype(np.float32); lay(top * S_(.030, .034, sweep) * S_(.105, .100, sweep) * cv2.GaussianBlur(dots, (0, 0), 1.), teal); lay(top * S_(.066, .067, sweep) * S_(.0775, .0765, sweep), cream); lay(top * S_(.0800, .0808, sweep) * S_(.0840, .0832, sweep), cop); lay(top * S_(.010, .006, hf) * S_(-.030, -.026, hf), teal * .55)
kn = back * S_(.086, .092, hf) * S_(.116, .110, hf) * (1 - skin); G *= (1 - .45 * kn)[..., None]
fing = skin; ribs = .5 + .5 * np.sin(hf * 2 * np.pi / .0045); G = G * (1 - (fing * back * .22 * (ribs > .62))[..., None]) ; G *= (1 + .16 * fuzz * (.6 + .4 * pal[..., None])) * (.55 + .45 * ao)[..., None]; dust = np.clip(cv2.GaussianBlur(rng.random((N // 16, N // 16)).astype(np.float32), (0, 0), 2) * 4 - 1.9, 0, 1); dust = cv2.resize(dust, (N, N), interpolation=cv2.INTER_CUBIC); lay(.20 * dust, np.array([.36, .33, .28])); nx, ny = n[..., 0] - .5, n[..., 1] - .5; k = (1 - .72 * skin); nx, ny = nx * k, ny * k; g = cv2.GaussianBlur(ribs * fing * back, (0, 0), .8); nx += cv2.Sobel(g, -1, 1, 0) * -.10; ny += cv2.Sobel(g, -1, 0, 1) * .10; ro = .90 - .16 * pal - .22 * kn
save('rider_c', G, 90); save('rider_n', np.dstack([nx + .5, ny + .5, ro]), 92)
# ---- the print
FT = '/System/Library/Fonts/'; f_ = lambda s, i=8, n='Avenir Next Condensed.ttc': ImageFont.truetype(FT + n, s, index=i); A = Image.new('RGBA', (N, N), (0, 0, 0, 0)); W = 1024; J = Image.new('RGB', (W, N), (31, 38, 48)); d = ImageDraw.Draw(J)
TE, CR, CO = (22, 92, 98), (226, 219, 201), (201, 99, 42)
d.rectangle([0, 1130, W, N], fill=TE); Y, X = np.mgrid[0:N, 0:W]
for j in range(34):          # one colour breaks up into the other
    for i in range(33): q = 1 - j / 34; s = 15 * q; x = i * 32 + (16 if j % 2 else 0); y = 1130 - j * 15; d.polygon([(x - s, y), (x, y - s), (x + s, y), (x, y + s)], fill=TE)
for a, b, col in ((470, 512, CR), (530, 544, CO)): d.rectangle([0, a, W, b], fill=col)
tx = Image.new('RGBA', (1500, 260), (0, 0, 0, 0)); ImageDraw.Draw(tx).text((20, 10), 'SERENISSIMA', font=f_(210), fill=(64, 138, 142, 255)); tx = tx.crop(tx.getbbox())
for x in (256, 768): q = tx.resize((400, 74)).rotate(90, expand=True); J.paste(q, (x - 37, 1390), q)
sm = Image.new('RGBA', (900, 200), (0, 0, 0, 0)); ImageDraw.Draw(sm).text((10, 10), 'DISCESA', font=f_(150), fill=(*CR, 255)); sm = sm.crop(sm.getbbox()).resize((420, 96))
for x in (46, 558): J.paste(sm.resize((300, 66)), (x + 60, 572), sm.resize((300, 66)))
j = np.asarray(J).astype(np.float32) / 255; rib = (np.sin(X / W * 2 * np.pi * 110) * .5 + .5) * (Y < 120); j *= (1 - .30 * rib)[..., None]; j[118:126] *= .55; st = np.abs(((X / W + .5) % 1) - .5) * W; side = (st < 74) & (Y > 540); mesh = (np.hypot((X % 14) - 7, ((Y + (X // 14 % 2) * 7) % 14) - 7) < 3.4) & side; j[mesh] *= .45
for s in (76, 82): j[(np.abs(st - s) < 1.2) & ((Y // 9) % 3 > 0) & (Y > 540)] *= 1.5
cl = cv2.resize(rng.normal(0, 1, (40, 20)).astype(np.float32), (W, N), interpolation=cv2.INTER_CUBIC)[..., None]; j *= 1 + .035 * cl + .035 * fuzz[:, :W]; mud = np.clip(cv2.resize(rng.random((64, 32)).astype(np.float32), (W, N), interpolation=cv2.INTER_CUBIC) - .84, 0, 1)[..., None] * .8; j = j * (1 - mud) + np.array([.34, .30, .24]) * mud
A.paste(Image.fromarray((np.clip(j, 0, 1) * 255).astype(np.uint8)), (0, 0)); d = ImageDraw.Draw(A)
def word(s, box, col, idx=8, slant=0.): x0, y0, x1, y1 = box; t = Image.new('RGBA', (2600, 420), (0, 0, 0, 0)); ImageDraw.Draw(t).text((60, 20), s, font=f_(300, idx), fill=(*col, 255)); t = t.crop(t.getbbox()); h = y1 - y0; w = min(x1 - x0, int(t.width * h / t.height)); t = t.resize((w, h), Image.LANCZOS); t = t.transform((w + int(h * slant), h), Image.AFFINE, (1, slant, -h * slant, 0, 1, 0), Image.BICUBIC) if slant else t; A.alpha_composite(t, (x0 + max(0, (x1 - x0 - t.width) // 2), y0))
word('DISCESA', (1090, 34, 1720, 126), CR, 8, .22); d.rectangle([1740, 72, 1990, 88], fill=(*CO, 255)); d.rectangle([1034, 72, 1080, 88], fill=(*CO, 255)); word('DISCESA', (1080, 205, 1990, 375), CR, 8, .22); d.rectangle([1090, 392, 1980, 399], fill=(*CO, 255))
word('LAGUNA', (1040, 436, 1330, 486), CR, 8, .2); word('CARBON  780', (1350, 448, 1520, 474), (150, 150, 146), 5); word('LAGUNA', (1552, 436, 1842, 486), CR, 8, .2); word('RISE 25', (1862, 448, 2032, 474), (150, 150, 146), 5)
d.ellipse([1030, 546, 1218, 734], fill=(20, 21, 23, 255), outline=(*CO, 255), width=7); word('D', (1082, 588, 1166, 692), CR, 8, .15)
save('bike_c', np.asarray(A).astype(np.float32) / 255, 90)
