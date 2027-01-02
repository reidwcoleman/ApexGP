"""Puts triangles in long ribbons and their corners in order of first use: the file packs smaller and the graphics card's corner cache works."""
import numpy as np, numba as nb
@nb.njit(cache=True)
def _walk(adj, kind, seed):
    n = len(kind); seen = np.zeros(n, np.bool_); out = np.empty(n, np.int64); c = 0; back = np.empty(n * 3 + 1, np.int64)
    for s in seed:
        if seen[s]: continue
        top = 0; back[0] = s; top = 1
        while top:
            top -= 1; t = back[top]
            while t >= 0 and not seen[t]:
                seen[t] = True; out[c] = t; c += 1; best = -1; low = 9
                for e in range(3):
                    u = adj[t, e]
                    if u < 0 or seen[u]: continue
                    free = 0
                    for g in range(3):
                        w = adj[u, g]
                        if w >= 0 and not seen[w]: free += 1
                    if kind[u] != kind[t]: free += 4
                    if free < low:
                        if best >= 0: back[top] = best; top += 1
                        best = u; low = free
                    else: back[top] = u; top += 1
                t = best
    return out
def order(p, i, k, *att):
    """corners, triangles, kind per triangle, more arrays per corner -> the same in the new order"""
    if not len(i): return (p, i, k, *att)
    n = len(p); e = np.concatenate([i[:, [0, 1]], i[:, [1, 2]], i[:, [2, 0]]]); key = np.minimum(e[:, 0], e[:, 1]) * n + np.maximum(e[:, 0], e[:, 1]); o = np.argsort(key, kind='stable'); s = np.flatnonzero(key[o][1:] == key[o][:-1]); adj = np.full(len(i) * 3, -1); a, b = o[s], o[s + 1]; m = len(i); t = lambda x: x % m * 3 + x // m; adj[t(a)] = b % m; adj[t(b)] = a % m
    c = p[i].mean(1); g = np.floor(c[:, 0] / 32) * 64 + np.floor(c[:, 2] / 32); w = _walk(adj.reshape(-1, 3), k, np.lexsort((g, k))); i, k = i[w], k[w]
    u, first = np.unique(i.ravel(), return_index=True); r = u[np.argsort(first)]; new = np.zeros(n, np.int64); new[r] = np.arange(len(r)); return (p[r], new[i], k, *(x[r] for x in att))
