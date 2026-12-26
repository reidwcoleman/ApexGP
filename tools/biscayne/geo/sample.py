"""Asks the finished triangles for the height of the ground, thousands of points at a time (same rule as src/biscayne/shared.ts: the surface nearest below `near` + 1.2 m)."""
from base import *
import numba as nb
@nb.njit(cache=True)
def _build(P, I, x0, z0, nx, nz, c):
    cnt = np.zeros(nx * nz + 1, np.int64); pos = cnt.copy(); lst = np.zeros(0, np.int64)
    for ps in range(2):
        for t in range(len(I)):
            a, b, d = P[I[t, 0]], P[I[t, 1]], P[I[t, 2]]
            if abs((b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0])) < 1e-7: continue
            i0 = int((min(a[0], b[0], d[0]) - x0) / c); i1 = int((max(a[0], b[0], d[0]) - x0) / c); j0 = int((min(a[2], b[2], d[2]) - z0) / c); j1 = int((max(a[2], b[2], d[2]) - z0) / c)
            for j in range(max(j0, 0), min(j1, nz - 1) + 1):
                for i in range(max(i0, 0), min(i1, nx - 1) + 1):
                    k = j * nx + i
                    if ps == 0: cnt[k + 1] += 1
                    else: lst[pos[k]] = t; pos[k] += 1
        if ps == 0:
            for k in range(nx * nz): cnt[k + 1] += cnt[k]
            pos = cnt.copy(); lst = np.zeros(cnt[-1], np.int64)
    return cnt, lst
@nb.njit(cache=True)
def _at(P, I, x0, z0, nx, nz, c, cnt, lst, X, Z, Y, up):
    out = np.full(len(X), np.nan); tri = np.full(len(X), -1)
    for q in range(len(X)):
        i = int((X[q] - x0) // c); j = int((Z[q] - z0) // c)
        if i < 0 or j < 0 or i >= nx or j >= nz: continue
        best = 1e9
        for s in range(cnt[j * nx + i], cnt[j * nx + i + 1]):
            t = lst[s]; a, b, d = P[I[t, 0]], P[I[t, 1]], P[I[t, 2]]; ux, uz, vx, vz = b[0] - a[0], b[2] - a[2], d[0] - a[0], d[2] - a[2]; det = ux * vz - uz * vx; wx, wz = X[q] - a[0], Z[q] - a[2]; r = (wx * vz - wz * vx) / det; g = (ux * wz - uz * wx) / det
            if r < -1e-4 or g < -1e-4 or r + g > 1.0002 or (up and det > 0): continue
            y = a[1] + r * (b[1] - a[1]) + g * (d[1] - a[1]); top = Y[q] + 1.2; sc = 1e6 + y - top if y > top else top - y
            if sc < best: best = sc; out[q] = y; tri[q] = t
    return out, tri
class World:
    def __init__(s, tiles=None):
        tiles = tiles or load('mesh'); P, I, K, n = [], [], [], 0
        for m in tiles.values(): P.append(m['pos']); I.append(m['idx'] + n); K.append(m['kind']); n += len(m['pos'])
        s.P, s.I, s.K = np.concatenate(P), np.concatenate(I).astype(np.int64), np.concatenate(K); s.x0, s.z0, s.c = B[0] - 400, B[1] - 400, 4.; s.nx, s.nz = int((B[2] - B[0] + 800) / s.c) + 1, int((B[3] - B[1] + 800) / s.c) + 1; s.cnt, s.lst = _build(s.P, s.I, s.x0, s.z0, s.nx, s.nz, s.c)
    def at(s, x, z, near, up=True):
        """-> height (nan if nothing), KIND, triangle; only faces that look up"""
        x, z = np.asarray(x, float), np.asarray(z, float); y, t = _at(s.P, s.I, s.x0, s.z0, s.nx, s.nz, s.c, s.cnt, s.lst, x, z, np.broadcast_to(np.asarray(near, float), x.shape).astype(float), up); return y, np.where(t >= 0, s.K[t], 255), t
