"""The palms behind the settings: two sabal palms of this game against an evening sky, cut out as shadows.  palms.py <pa.jpg.3.jpg> <pa.jpg.4.jpg>  -> public/biscayne/ui/palms.webp (only its alpha counts, kit.ts gives the colour)"""
import os, sys, numpy as np, cv2
from PIL import Image
def cut(f, x0, x1, y0, crown):
    g = cv2.cvtColor(cv2.imread(f), cv2.COLOR_BGR2GRAY).astype(np.float32); m = np.clip((118 - cv2.GaussianBlur(g, (0, 0), .7)) / 26 + .5, 0, 1)[y0:, x0:x1]; b = (m > .5).astype(np.uint8); n, l, s, _ = cv2.connectedComponentsWithStats(b); k = 1 + np.argmax(s[1:, 4]); keep = cv2.dilate((l == k).astype(np.uint8), np.ones((3, 3), np.uint8)); m = m * keep
    row = m[crown - 30:crown]; xs = np.where(row.mean(0) > .6)[0]; a, z = xs.min(), xs.max(); m[crown:] = 0; m[crown:, a:z + 1] = 1; return m, (a + z) / 2
P = [cut(sys.argv[1], 700, 1230, 60, 540), cut(sys.argv[2], 660, 1240, 60, 660)]; W, H = 1440, 840; out = np.zeros((H, W), np.float32)
for i, cx, top, size, a, flip in [(1, 190, 430, .78, .50, True), (0, 1222, 236, 1.10, .74, False), (1, 640, 40, 1.34, .84, False)]:
    m, mid = P[i]; m = np.pad(m, ((0, 900), (0, 0)), mode='edge'); M = np.float32([[-size if flip else size, 0, cx + (mid * size if flip else -mid * size)], [0, size, top]]); w = cv2.warpAffine(m, M, (W, H), flags=cv2.INTER_AREA); out = np.maximum(out * (1 - w), w * a) if a > .8 else np.maximum(out, w * a)
f = np.zeros((H, W, 4), np.uint8); f[..., 3] = (out * 255).round() // 6 * 6; p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/biscayne/ui/palms.webp'); Image.fromarray(f).save(p, quality=60, method=6, alpha_quality=70); print(os.path.getsize(p))
