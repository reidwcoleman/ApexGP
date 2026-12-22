"""arrays of triangles -> the 20-byte vertices the game reads (shared by real.py and cockpit.py)"""
import numpy as np, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import carlib as C
MATS = C.MATS + ['gen', 'genm', 'texl', 'tex', 'clear', 'leather', 'stitch', 'suede', 'gauge', 'screen', 'mirror', 'glove', 'cloth', 'knit', 'led', 'icon', 'rev']; M = {k: i for i, k in enumerate(MATS)}

# ------------------------------------------------------------------ the shade things throw on each other, then bytes
def pack(L, tree, stat=None, reach=.5):
    P, N, mat, col, uv = L; P3, N3 = P.reshape(-1, 3), N.reshape(-1, 3); mm = np.repeat(mat, 3); st = np.repeat(stat, 3) if stat is not None else np.zeros(len(mm), bool); c4 = np.clip(np.round(np.sqrt(np.clip(col.reshape(-1, 4), 0, 1)) * 255), 0, 255).astype(np.uint8); u2 = np.clip(np.round(uv.reshape(-1, 2) * 65535), 0, 65535).astype(np.uint16)
    pk = np.clip(np.round(np.stack([-P3[:, 0], P3[:, 2], P3[:, 1]], 1) * 8000), -32767, 32767).astype(np.int16); g = np.stack([-N3[:, 0], N3[:, 2], N3[:, 1]], 1); s = np.abs(g).sum(1, keepdims=True); g = g / np.maximum(s, 1e-9); ox, oy = g[:, 0].copy(), g[:, 1].copy(); neg = g[:, 2] < 0; a, b = ox[neg].copy(), oy[neg].copy(); ox[neg] = (1 - np.abs(b)) * np.where(a >= 0, 1, -1); oy[neg] = (1 - np.abs(a)) * np.where(b >= 0, 1, -1); oc = np.clip(np.round(np.stack([ox, oy], 1) * 400) / 400 * 32767, -32767, 32767).astype(np.int16)
    D = np.dtype([('p', '<i2', 3), ('m', 'u1'), ('a', 'u1'), ('n', '<i2', 2), ('u', '<u2', 2), ('c', 'u1', 4)]); V = np.zeros(len(P3), D); V['p'], V['m'], V['n'], V['u'], V['c'] = pk, mm + 64 * st, oc, u2, c4; raw = V.view(np.uint8).reshape(len(V), D.itemsize); _, first, inv = np.unique(raw.view(np.dtype((np.void, D.itemsize))).ravel(), return_index=True, return_inverse=True); v = V[first].copy(); ao = np.zeros(len(first)); memo = {}
    for i, j in enumerate(first):
        p, n = P3[j], N3[j]; key = (*(np.round(p * 60).astype(int)), *(np.round(n * 3).astype(int))); x = memo.get(key)
        if x is None: x = memo[key] = C.occl(tree, Vector(p), Vector(n), reach)
        ao[i] = x
    v['a'] = np.clip(np.round(ao * 255), 0, 255); ix = inv.reshape(-1, 3); ix = ix[(ix[:, 0] != ix[:, 1]) & (ix[:, 1] != ix[:, 2]) & (ix[:, 0] != ix[:, 2])]; return v.tobytes(), ix.astype('<u4').tobytes(), len(v), ix.size
def tree_of(P): # coarse is enough for shade
    n = len(P); road = np.array([[[-6, -6, 0], [6, -6, 0], [6, 6, 0]], [[-6, -6, 0], [6, 6, 0], [-6, 6, 0]]], np.float32); Q = np.concatenate([P, road]); return BVHTree.FromPolygons(Q.reshape(-1, 3).tolist(), [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(n + 2)])

