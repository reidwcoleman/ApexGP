"""Twelve grey pictures, 4 x 3 on one sheet, 512 dots each, all repeat: heights and tones of what a cabin and its driver are made of -> public/biscayne/cars/trim.webp (read by src/biscayne/cars/trim.ts)
Sources (assets-src/biscayne/hands/tex): ambientCG Leather037, Leather030, Fingerprints003, SurfaceImperfections003; Poly Haven scuba_suede, rough_linen, denim_fabric_04 (all CC0). The rest is worked out here."""
import os, sys, numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as G, map_coordinates
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../..')); T = R + '/assets-src/biscayne/hands/tex/'; S = 512; rng = np.random.default_rng(5)
def pic(p, s=S): return np.asarray(Image.open(T + p).convert('L').resize((s, s), Image.LANCZOS), float) / 255
def norm(a, lo=.5, hi=99.5): a, b = a, np.percentile(a, [lo, hi]); return np.clip((a - b[0]) / (b[1] - b[0]), 0, 1)
def high(a, s): return a - G(a, s, mode='wrap')
def cloud(first, n, fall=.55, stretch=(1, 1)):
    o = np.zeros((S, S)); w = 1.
    for i in range(n): k = first * 2 ** i; a = rng.random((max(2, round(k * stretch[0])), max(2, round(k * stretch[1])))); y, x = np.meshgrid(np.arange(S) * a.shape[0] / S, np.arange(S) * a.shape[1] / S, indexing='ij'); o += w * map_coordinates(a, [y, x], order=3, mode='grid-wrap'); w *= fall
    return norm(o, .1, 99.9)
def cells(n, jit=.8, stretch=1.):  # distance to the borders of cells
    c = (np.stack(np.meshgrid(np.arange(n), np.arange(n), indexing='ij'), -1) + .5 + (rng.random((n, n, 2)) - .5) * jit) / n; y, x = np.meshgrid((np.arange(S) + .5) / S, (np.arange(S) + .5) / S, indexing='ij'); gi, gj = (y * n).astype(int), (x * n).astype(int); D = []
    for a in (-2, -1, 0, 1, 2):
        for b in (-2, -1, 0, 1, 2): q = c[(gi + a) % n, (gj + b) % n]; d0 = (q[..., 0] - y + .5) % 1 - .5; d1 = (q[..., 1] - x + .5) % 1 - .5; D.append(np.hypot(d0, d1 * stretch) * n)
    D = np.sort(np.stack(D), 0); return D[1] - D[0], D[0]
P = {}
P['leather'] = norm(high(pic('Leather037/Leather037_1K-JPG_Displacement.jpg'), 30))
w = high(pic('Leather030/Leather030_1K-JPG_Color.jpg'), 60); P['crease'] = norm(G(w, 1.6, mode='wrap'))
P['suede'] = norm(high(pic('scuba_suede/nor_gl.jpg') if not os.path.exists(T + 'scuba_suede/Displacement.jpg') else pic('scuba_suede/Displacement.jpg'), 20))
P['nap'] = norm(cloud(3, 5, .62, (1, .45)) + .35 * high(pic('scuba_suede/Diffuse.jpg'), 30) * 6)
P['linen'] = norm(high(pic('rough_linen/Displacement.jpg'), 24))
P['denim'] = norm(high(pic('denim_fabric_04/Displacement.jpg'), 24))
y, x = np.meshgrid(np.arange(S) / S, np.arange(S) / S, indexing='ij')  # belt webbing, 48 mm over the sheet: ribs along it, a herringbone of threads across every rib
rib = np.abs(np.sin(np.pi * x * 24)) ** .6; way = np.where((np.floor(x * 24) % 2) > 0, 1, -1); th = np.abs(np.sin(np.pi * (y * 40 + way * x * 24 * .8))) ** .7; P['belt'] = norm(rib * (.55 + .45 * th) + .05 * high(rng.random((S, S)), 2))
f = pic('Fingerprints003/Fingerprints003_1K-JPG_Opacity.jpg'); P['prints'] = np.clip(f * 1.25, 0, 1); d = rng.random((S, S)); dust = np.zeros((S, S)); q = rng.integers(0, S, (900, 2)); dust[q[:, 0], q[:, 1]] = rng.random(900) ** 2; q = rng.integers(0, S, (90, 2))
for a, b in q: # lint: short bent threads
    t = rng.random() * 6.28; k = rng.normal(0, .12)
    for i in range(rng.integers(6, 22)): dust[int(a) % S, int(b) % S] = .5; a += np.sin(t); b += np.cos(t); t += k
P['dust'] = np.clip(G(dust, .7, mode='wrap') * 2.6 + .25 * norm(high(pic('SurfaceImperfections003/SurfaceImperfections003_1K-JPG_Opacity.jpg'), 40)) ** 2, 0, 1)
e, r0 = cells(46, .9, 1.25); e2, _ = cells(24, .95, .8); pores = np.clip(1 - r0 / .30, 0, 1) ** 1.5 * (rng.random((S, S)) * 0 + 1); P['skin'] = norm(np.clip(e * 2.6, 0, 1) ** .55 * .8 + np.clip(e2 * 3, 0, 1) ** .5 * .55 - .25 * pores + .12 * high(rng.random((S, S)), 1.5)); P['skintone'] = norm(cloud(5, 5, .72) + .25 * G(rng.random((S, S)) > .9985, 2.0, mode='wrap') * 14)
P['cloud'] = cloud(4, 6, .55)
ORDER = ['leather', 'crease', 'suede', 'nap', 'linen', 'denim', 'belt', 'prints', 'dust', 'skin', 'skintone', 'cloud']
a = np.zeros((S * 3, S * 4))
for i, k in enumerate(ORDER): a[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = G(P[k], .75, mode='wrap') if k in ('leather', 'suede', 'linen', 'denim', 'skin') else P[k]
o = R + '/public/biscayne/cars/trim.webp'; Image.fromarray((a * 255 + .5).astype(np.uint8)).save(o, quality=22, method=6); print(os.path.getsize(o))
