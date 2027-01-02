"""Parks and beaches as a few plain shapes for the small map: public/biscayne/geo/mini.binz (green, sand: rings of whole metres).
From the same ground triangles that are drawn (g_*.binz): their kind on a raster of 4 m, small lawns and front gardens smoothed away. Run again after the ground changes:
  tools/biscayne/heavy.sh cpu assets-src/biscayne/venv/bin/python tools/biscayne/geo/minimap.py"""
import glob, os, re, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from shapely.geometry import box, Polygon
from shapely.ops import unary_union
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')); sys.path.insert(0, os.path.join(ROOT, 'tools/biscayne')); import bx
GEO, C = os.environ.get('GEO_OUT', os.path.join(ROOT, 'public/biscayne/geo')).rstrip('/'), 4
tiles = [(int(m[1]), int(m[2]), f) for f in glob.glob(GEO + '/g_*.binz') if (m := re.search(r'g_(-?\d+)_(-?\d+)\.binz', f))]
x0, z0 = min(t[0] for t in tiles) * 256, min(t[1] for t in tiles) * 256; W, H = (max(t[0] for t in tiles) + 1) * 256 - x0, (max(t[1] for t in tiles) + 1) * 256 - z0
im = Image.new('L', (W // C, H // C), 0); d = ImageDraw.Draw(im)
GREEN, SAND = {4, 9, 13}, {5, 11}
for ix, iz, f in tiles:
    a = bx.read(f)[0]; p = a['pos'].reshape(-1, 3); t = a['idx'].reshape(-1, 3); k = a['kind']; ox, oz = (ix * 256 - x0) / C, (iz * 256 - z0) / C; q = np.stack([p[:, 0] / C + ox, p[:, 2] / C + oz], 1)
    for kind, col in ((GREEN, 1), (SAND, 2)):
        for tri in t[np.isin(k, list(kind))]: d.polygon([tuple(q[i]) for i in tri], fill=col)
g = np.asarray(im); out = {}
for name, v, share, least in (('green', 1, .62, 9000), ('sand', 2, .5, 2500)):
    m = nd.uniform_filter((g == v).astype(np.float32), 9 if v == 1 else 5) > share; m = nd.binary_opening(m, iterations=2); rows = []
    for j in range(m.shape[0]):
        e = np.flatnonzero(np.diff(np.concatenate([[0], m[j].astype(np.int8), [0]]))); rows += [box(a * C + x0, j * C + z0, b * C + x0, (j + 1) * C + z0) for a, b in zip(e[::2], e[1::2])]
    u = unary_union(rows).buffer(9).buffer(-14).buffer(7).simplify(2.5); P = [q for q in (u.geoms if hasattr(u, 'geoms') else [u]) if q.area > least]; rings = []
    for q in P: rings += [list(q.exterior.coords)[:-1]] + [list(h.coords)[:-1] for h in q.interiors if Polygon(h).area > 3000]
    out[name] = np.array([c for r in rings for c in r], np.float32).round().astype(np.int16).reshape(-1, 2); out[name + '_n'] = np.array([len(r) for r in rings], np.uint16); print(name, len(rings), 'rings', len(out[name]), 'points', round(sum(q.area for q in P) / 1e6, 2), 'km2')
bx.write(GEO + '/mini.binz', out); print(os.path.getsize(GEO + '/mini.binz'), 'bytes')
