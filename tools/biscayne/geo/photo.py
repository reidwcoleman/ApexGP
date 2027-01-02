"""The aerial photograph as arrays in game metres: rgb (0.5 m per dot, 20000 x 12000) and vegetation index (NDVI, -1..1 as 0..255)."""
import os, numpy as np
SRC = 'assets-src/biscayne/geo/'; WORK = os.environ.get('GEO_WORK', SRC + 'work/')          # (not from base.py: keys.py needs the photograph before the map is there)
from PIL import Image
X0, Z0, NX, NZ, PX = -4900, -2850, 20, 21, 1000          # (rows 12 to 14: the bay south of the city, 15 to 20: Key Largo, moved: fetch_keys.py)
def build():
    A = np.lib.format.open_memmap(WORK + 'rgb.npy', 'w+', 'u1', (NZ * PX, NX * PX, 3)); V = np.lib.format.open_memmap(WORK + 'ndvi.npy', 'w+', 'u1', (NZ * PX, NX * PX)); N = np.lib.format.open_memmap(WORK + 'nir.npy', 'w+', 'u1', (NZ * PX, NX * PX))
    for j in range(NZ):
        for i in range(NX):
            s = np.s_[j * PX:(j + 1) * PX, i * PX:(i + 1) * PX]
            try: A[s] = np.array(Image.open(f'{SRC}dl/naip_{i}_{j}_rgb.jpg')); q = np.array(Image.open(f'{SRC}dl/naip_{i}_{j}_nir.jpg')).astype('f4')
            except FileNotFoundError: continue
            N[s] = q[..., 0]; V[s] = np.clip(((q[..., 0] - q[..., 1]) / np.maximum(q[..., 0] + q[..., 1], 1) + 1) * 127.5, 0, 255)
def rgb(): return np.load(WORK + 'rgb.npy', mmap_mode='r')
def ndvi(): return np.load(WORK + 'ndvi.npy', mmap_mode='r')
def nir(): return np.load(WORK + 'nir.npy', mmap_mode='r')
def px(x, z): return ((np.asarray(z) - Z0) * 2).astype(int).clip(0, NZ * PX - 1), ((np.asarray(x) - X0) * 2).astype(int).clip(0, NX * PX - 1)
def crop(x0, z0, x1, z1, scale=5):
    """picture of a piece of the map, scale dots per metre"""
    r0, c0 = px(x0, z0); r1, c1 = px(x1, z1); return Image.fromarray(np.array(rgb()[r0:r1, c0:c1])).resize((int((x1 - x0) * scale), int((z1 - z0) * scale)), Image.BICUBIC)
if __name__ == '__main__': build(); print(np.percentile(ndvi()[::50, ::50], [5, 25, 50, 75, 90, 95]))
