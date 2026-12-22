"""Tyre smoke with a body: 4 puffs, 16 moments each, worked out as real volumes and lit from four sides.
python3 tools/passo/smoke.py -> public/passo/smoke.webp   8 x 8 cells of 128: R light from the right, G from above, B from behind (what comes through), A how thick.
A cell is 4 moments wide, 4 puffs ... laid out row by row: puff p, moment t at cell p * 16 + t."""
import numpy as np, os
from scipy.ndimage import zoom, gaussian_filter, map_coordinates
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
S = 128; n = 96; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); ax = np.linspace(-1, 1, n, dtype=np.float32); X, Y, Z = np.meshgrid(ax, ax, ax, indexing='ij')
def noise(rng, f, octs=4, p=.55):
    o = np.zeros((n, n, n), np.float32); a = 1; tot = 0
    for _ in range(octs):
        k = int(f) + 3; g = zoom(rng.random((k, k, k)).astype(np.float32), (n + 8) / k, order=3)[:n, :n, :n]; o += a * g; tot += a; a *= p; f *= 2
        if f > 40: break
    return o / tot
def puff(p):
    rng = np.random.default_rng(100 + p); W = [noise(rng, 2.2, 3) - .5 for _ in range(3)]; D = noise(rng, 3.0, 5, .62); D2 = noise(rng, 6.0, 4, .6); B = [(rng.uniform(-.34, .34, 3), rng.uniform(.30, .50)) for _ in range(9)]; out = []
    for t in range(16):
        u = t / 15; w = .30 + 1.05 * u; x, y, z = X + W[0] * w, Y + W[1] * w, Z + W[2] * w; r = np.full(X.shape, 9., np.float32)
        for c, R in B: d = np.sqrt((x - c[0] * (1 + .25 * u)) ** 2 + (y - c[1] * (1 + .25 * u)) ** 2 + (z - c[2] * (1 + .25 * u)) ** 2) / R; r = -np.log(np.exp(-6 * r) + np.exp(-6 * d)) / 6
        shift = u * 14; idx = [np.clip(q, 0, n - 1) for q in (np.arange(n) + shift * .5,)]; e = map_coordinates(D2, np.meshgrid(idx[0], np.arange(n), np.arange(n), indexing='ij'), order=1); q = (D * .62 + e * .38 - .5) * 2.6
        dens = np.clip((1.02 - r + q * (.55 + .5 * u)) * (2.6 - 1.2 * u), 0, 1); dens *= np.clip((1 - np.sqrt(X ** 2 + Y ** 2 + Z ** 2)) * 5, 0, 1); dens = gaussian_filter(dens, .6 + .5 * u); k = 13. * (1 - .45 * u) / n
        T = lambda axis, rev: np.exp(-k * .9 * (np.flip(np.cumsum(np.flip(dens, axis), axis), axis) if rev else np.cumsum(dens, axis)))
        see = np.exp(-k * np.cumsum(dens, 2)); a = see * dens * k      # looked at along z
        L = [T(0, True), T(1, True), T(2, True)]; A = 1 - np.exp(-k * dens.sum(2)); s = a.sum(2) + 1e-4; ch = [(a * q2).sum(2) / s for q2 in L] + [A]; img = np.stack([zoom(c.T[::-1], S / n, order=1) for c in ch], -1); out.append(np.clip(img, 0, 1))
    return out
with ThreadPoolExecutor(4) as ex: P = list(ex.map(puff, range(4)))
sheet = np.zeros((S * 8, S * 8, 4), np.float32)
for p in range(4):
    for t in range(16): c = p * 16 + t; sheet[(c // 8) * S:(c // 8 + 1) * S, (c % 8) * S:(c % 8 + 1) * S] = P[p][t]
im = Image.fromarray((sheet * 255).astype(np.uint8), 'RGBA'); im.save(f'{ROOT}/public/passo/smoke.webp', quality=84, method=6, exact=True); print('smoke', os.path.getsize(f'{ROOT}/public/passo/smoke.webp') // 1024, 'KB', [float(np.max(sheet[..., i])) for i in range(4)])
