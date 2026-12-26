"""The last few places where a lane would feel a step: slits between two decks get a patch, dips and edges are drawn level.  mesh.pkl -> mesh.pkl"""
from base import *
from sample import World
from scipy.spatial import cKDTree
def samples(LN):
    X, own = [], []
    for i, l in enumerate(LN):
        if 'loop' in l: continue
        c = cum(l['q'][:, :2]); s = np.arange(0, c[-1] + .25, .25).clip(0, c[-1]); X.append(at(l['q'], s, c)); own.append(np.full(len(s), i))
    return np.concatenate(X), np.concatenate(own)
def look(W, X, own):
    want = land_h(X[:, 0], X[:, 1]) + X[:, 2] - .1; y, k, _ = W.at(X[:, 0], X[:, 1], want); gone = ~np.isfinite(y) | (np.abs(y - want) > .42); same = own[1:] == own[:-1]; ds = np.hypot(*np.diff(X[:, :2], axis=0).T); st = np.r_[False, same & (np.abs(np.diff(y)) > .022 + .11 * ds)]; st |= np.r_[st[1:], False]; return want, y, gone, st & ~gone
def strip(tiles, p, h, kind, w):
    """a thin patch along p at heights h, w metres to each side, in every tile it touches"""
    l, q = side(p, -w), side(p, w); n = len(p); P = np.concatenate([np.c_[l[:, 0], h, l[:, 1]], np.c_[q[:, 0], h, q[:, 1]]]); k = np.arange(n - 1); I = np.concatenate([np.c_[k, k + 1, k + n], np.c_[k + 1, k + n + 1, k + n]]); g = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])[:, 1]; I[g < 0] = I[g < 0][:, ::-1]; m = dict(pos=P, nrm=np.tile((0, 1., 0), (len(P), 1)), idx=I, kind=np.full(len(I), kind, 'u1'))
    for t in {tuple(v) for v in np.floor(P[:, [0, 2]] / T).astype(int).tolist()}:
        if t in tiles: o = tiles[t]; mm = {**m, 'idx': m['idx'] + len(o['pos'])}; tiles[t] = {k_: np.concatenate([o[k_], mm[k_]]) for k_ in o}
def main():
    LN = load('net0')[0]; X, own = samples(LN); tiles = load('mesh'); near = cKDTree(X[:, :2]); done = 0
    W = World(tiles); want, y, gone, st = look(W, X, own); hump = np.flatnonzero(gone & (y > want) & (y < want + 1.3) & (np.abs(X[:, 2]) < .3))
    hump = np.array([i for i in hump if any(own[j] == own[i] and not gone[j] for j in range(max(i - 48, 0), min(i + 48, len(X))))], int)          # (short ones only: long stretches are the coarse land)
    if len(hump):          # a corner of a ramp that lies over a street: pressed down to the street
        tr = cKDTree(X[hump, :2]); n = 0
        for m in tiles.values():
            p = m['pos']; d, k = tr.query(p[:, [0, 2]], distance_upper_bound=3.2); c = np.flatnonzero(np.isfinite(d)); c = c[(p[c, 1] > want[hump[k[c]]] + .1) & (p[c, 1] < want[hump[k[c]]] + 3.2)]
            if len(c): q = p.copy(); q[c, 1] = want[hump[k[c]]]; m['pos'] = q; n += len(c)
        print('humps', len(hump), 'corners pressed down', n)
    for turn in range(3):
        W = World(tiles); want, y, gone, st = look(W, X, own); print('round', turn, 'missing', gone.sum(), 'steps', st.sum()); patches = 0; i = np.flatnonzero(gone)
        if len(i):
            for r in np.split(i, np.flatnonzero(np.diff(i) > 1) + 1):
                a, b = max(r[0] - 4, 0), min(r[-1] + 4, len(X) - 1); a = a if own[a] == own[r[0]] else r[0]; b = b if own[b] == own[r[0]] else r[-1]
                if a == b or len(r) > 80: continue
                ok = [k for k in range(a, b + 1) if not gone[k]]; h = np.interp(np.arange(a, b + 1), ok, y[ok]) if ok else want[a:b + 1]; strip(tiles, X[a:b + 1, :2], h + .004, 8 if X[a, 2] > .3 else 0, 1.6); patches += 1
        j = np.flatnonzero(st)
        if len(j):
            bad = cKDTree(X[j, :2]); good = ~st & ~gone & np.isfinite(y)
            for t, m in tiles.items():
                p = m['pos']; d, k = bad.query(p[:, [0, 2]], distance_upper_bound=6.); c = np.flatnonzero(np.isfinite(d))
                if not len(c): continue
                f = want[j[k[c]]]; c = c[np.abs(p[c, 1] - f) < .55]
                if not len(c): continue
                pos = p.copy()
                for v in c:          # toward the height that the lanes around ask for
                    q = [s for s in near.query_ball_point(p[v, [0, 2]], 4.5) if abs(want[s] - p[v, 1]) < .7]
                    if len(q) < 2: continue
                    q = np.array(q); w = 1 / (np.hypot(*(X[q, :2] - p[v, [0, 2]]).T) + .3) ** 3; e = (w * X[q, 2]).sum() / w.sum(); up = p[v, 1] - (land_h(p[v, 0], p[v, 2]) + e); base = -.1 if up < .02 else None
                    if base is None: continue          # pavements and parapets stay
                    fall = np.clip((6 - d[v]) / 2.5, 0, 1); pos[v, 1] += (land_h(p[v, 0], p[v, 2]) + e + base - p[v, 1]) * fall
                m['pos'] = pos
        print('  patches', patches)
    # what still steps is paved over: a strip along the upper hull of the heights, 3.5 m before and behind
    for turn in range(3):
        W = World(tiles); want, y, gone, st = look(W, X, own); i = np.flatnonzero(st)
        for r in (np.split(i, np.flatnonzero(np.diff(i) > 16) + 1) if len(i) else []):
            a, b = r[0] - 14, r[-1] + 14; k = np.arange(a, b + 1); k = k[(k >= 0) & (k < len(X))]; k = k[(own[k] == own[r[0]]) & np.isfinite(y[k])]
            if len(k) < 3: continue
            c = np.arange(len(k)) * .25; hull = [0]
            for v in range(1, len(k)):
                while len(hull) > 1 and (y[k[hull[-1]]] - y[k[hull[-2]]]) * (c[v] - c[hull[-2]]) <= (y[k[v]] - y[k[hull[-2]]]) * (c[hull[-1]] - c[hull[-2]]): hull.pop()
                hull.append(v)
            h = np.interp(c, c[hull], y[k[hull]]) + .004; strip(tiles, X[k, :2], h, 8 if X[k[0], 2] > .3 else 0, 1.3)
    # hair-thin slits across bridges: every raised lane once more, every 8 mm, under both wheels and the middle
    W = World(tiles); n = 0
    for l in LN:
        if 'loop' in l or l['q'][:, 2].max() < .012: continue
        c = cum(l['q'][:, :2]); r = at(l['q'], np.arange(0, c[-1], .008), c)
        if len(r) < 70: continue
        for off in (-.9, 0, .9):
            p = side(r, off); w = land_h(p[:, 0], p[:, 1]) + r[:, 2] - .1; h, _, _ = W.at(p[:, 0], p[:, 1], w); g = ~np.isfinite(h) | (np.abs(h - w) > .42)
            if not g.any() or g.mean() > .5: continue
            i = np.flatnonzero(g)
            for q in np.split(i, np.flatnonzero(np.diff(i) > 1) + 1):
                if len(q) > 190: continue
                a, b = max(q[0] - 30, 0), min(q[-1] + 30, len(p) - 1); k = np.arange(a, b + 1); ok = k[~g[k]]
                if len(ok) > 1: strip(tiles, p[[a, b], :2], np.interp([a, b], ok, h[ok]) + .003, 8 if r[a, 2] > .3 else 0, .6); n += 1
    print('slits closed', n)
    W = World(tiles); want, y, gone, st = look(W, X, own); print('left: missing', gone.sum(), 'steps', st.sum()); save('mesh', tiles)
if __name__ == '__main__': main()
