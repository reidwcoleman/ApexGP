"""A house of the Keys shows from its road: before nine homes in ten, and before every shop, the woods (wild.py) and the shrubs (keys.py) leave a gap as wide as most of its front. The rest live behind their green wall, as people there do."""
import numpy as np
from scipy.spatial import cKDTree
HOME, SHOP = (5, 6, 18, 19, 14), (4, 11, 20)
hseed = lambda c: float((np.sin(c.x * 12.9898 + c.y * 78.233) * 43758.5453) % 1)
def corridors(polys, types, lanes):
    """polys and types of the buildings, lanes: (n, 2) points on the roads -> hides(o, half width): does a thing at o stand before a front?"""
    T, S = cKDTree(lanes), []
    for p, t in zip(polys, types):
        if t not in HOME and t not in SHOP or p.area < 30: continue
        c = np.array(p.centroid.coords[0]); d, i = T.query(c); r = lanes[i]
        if d > 46 or (t in HOME and (hseed(p.centroid) * 13) % 1 < .10): continue
        S.append((*r, *((c - r) / max(d, 1e-6)), d, np.sqrt(p.area) / 2 * (.95 if t in HOME else 1.25) + .8))
    S = np.array(S)
    def hides(o, hw):
        w = np.asarray(o) - S[:, :2]; t = (w * S[:, 2:4]).sum(1); q = np.abs(w[:, 0] * S[:, 3] - w[:, 1] * S[:, 2]); return bool(((t > 1) & (t < S[:, 4]) & (q < S[:, 5] + hw * .7)).any())
    return hides
