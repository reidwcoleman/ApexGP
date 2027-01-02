"""The soft parts of the big map (play/ui/mapgl.ts) as one small picture: how far every place is from the shore, from sand and from grass.
  assets-src/biscayne/venv/bin/python tools/biscayne/ui/chart.py   -> public/biscayne/ui/chart.webp   (GEO_OUT, UI_OUT: a copy)
8 m a dot over the bounds of map.json. R = metres of water to the nearest shore (x 1.2), G = sand, B = green: signed distance, 128 = the edge, 2 steps a metre. The shore line itself is drawn from water.json, sharp at every size."""
import json, os, sys, numpy as np, cv2
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt
R = os.path.join(os.path.dirname(__file__), '../../..'); G = os.environ.get('GEO_OUT', R + '/public/biscayne/geo/'); UI = os.environ.get('UI_OUT', R + '/public/biscayne/ui/'); sys.path.insert(0, R + '/tools/biscayne'); import bx
m = json.load(open(G + 'map.json')); w = json.load(open(G + 'water.json')); x0, z0, x1, z1 = m['bounds']; S = 4; W, H = int((x1 - x0) / S), int((z1 - z0) / S)
P = lambda p: ((np.asarray(p, float)[:, :2] - (x0, z0)) / S * 16).round().astype(np.int32)
wat = np.zeros((H, W), np.uint8)
rings = []
for r in w['polys']: rings += r if isinstance(r, list) and isinstance(r[0][0], list) else [r if isinstance(r, list) else r.get('ring') or r['pts']]
cv2.fillPoly(wat, [P(q) for q in rings], 1, shift=4)  # (even-odd: islands are rings of their own)
kind = np.full((H, W), 255, np.uint8)
for ix, iz in m['tiles']:
    f = f'{G}g_{ix}_{iz}.binz'
    if not os.path.exists(f): continue
    a, _ = bx.read(f); pos = np.asarray(a['pos']).reshape(-1, 3); idx = np.asarray(a['idx']).reshape(-1, 3); kd = np.asarray(a['kind'])
    for k in (4, 14, 9, 13, 12, 11, 5):
        T = idx[kd == k]
        if not len(T): continue
        q = pos[T][:, :, [0, 2]] + (ix * 256, iz * 256); q = ((q - (x0, z0)) / S * 16).round().astype(np.int32)
        for tri in q: cv2.fillConvexPoly(kind, tri, int(k), shift=4)
sand = np.isin(kind, (5, 11)).astype(np.uint8); green = np.isin(kind, (4, 14, 9)).astype(np.uint8)
# small lawns between houses are noise on a map: only what stays after opening
green = cv2.morphologyEx(cv2.morphologyEx(green, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); sand = cv2.morphologyEx(sand, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)); sand = cv2.morphologyEx(sand, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
sand |= ((edt(1 - sand) * S < 40) & (wat > 0)).astype(np.uint8)  # (runs out under the water: the shore line cuts it)
sd = lambda k: np.clip((edt(k) - edt(1 - k)) * S * 2 + 128, 0, 255)
o = np.dstack([np.clip(edt(wat) * S * 1.2, 0, 255), sd(sand), sd(green)]).astype(np.float32); o = cv2.resize(cv2.GaussianBlur(o, (0, 0), .8), (W // 2, H // 2), interpolation=cv2.INTER_AREA)
Image.fromarray(o.astype(np.uint8)).save(UI + 'chart.webp', quality=88, method=6); print(o.shape, os.path.getsize(UI + 'chart.webp'), wat.mean(), sand.mean(), green.mean())
if len(sys.argv) > 1: Image.fromarray(np.dstack([wat * 255, sand * 255, green * 255])).save(sys.argv[1])
