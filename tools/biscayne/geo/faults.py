"""Faults a driver would meet, that check.py does not see: walls and posts on lanes, lanes of different roads on top of each other, hairpins, pavements on asphalt, stop lines on crossings.  -> a list, worst first"""
from base import *
from sample import World
def main():
    a, m = bx.read(OUT + 'net.binz'); p, ls, kd = a['lp'].astype(float), a['ls'].astype(int), a['kind']; loops = set(m['loops']); n = len(ls) - 1; L = [LineString(p[ls[i]:ls[i + 1]][:, [0, 2]]) for i in range(n)]; tr = STRtree(L); w = a['width']
    b, _ = bx.read(OUT + 'walls.binz'); W = b['walls'].astype(float).reshape(-1, 6); g = shapely.linestrings(W[:, :4].reshape(-1, 2, 2)); q, j = tr.query(g, predicate='dwithin', distance=.95); bad = {}
    for x, i in zip(q, j):
        if i in loops: continue
        c = np.array(shapely.shortest_line(L[i], g[x]).coords); y = np.interp(L[i].project(Point(c[0])), cum(p[ls[i]:ls[i + 1]][:, [0, 2]]), p[ls[i]:ls[i + 1]][:, 1])
        if W[x, 5] > y + .15 and W[x, 4] < y + 1.4: bad.setdefault(tuple((c[1] // 6).astype(int)), []).append((round(float(np.hypot(*(c[0] - c[1]))), 2), i, x, c[1].round(1).tolist(), round(float(W[x, 5] - y), 2)))
    print('walls on lanes', len(bad)); [print('  ', len(v), min(v)) for v in list(bad.values())[:40]]
    P_ = b['posts'].astype(float).reshape(-1, 6); q, j = tr.query(shapely.points(P_[:, :2]), predicate='dwithin', distance=1.6); k = [(x, i) for x, i in zip(q, j) if i not in loops and P_[x, 4] > p[ls[i], 1] + .3 and p[ls[i]:ls[i + 1], 1].min() < P_[x, 4] - 1 and P_[x, 3] < p[ls[i]:ls[i + 1], 1].min() + 1]; print('posts on lanes', len(k), [(int(i), P_[x, :2].round(1).tolist()) for x, i in k[:20]])
    # lanes on top of each other
    s_ = [np.linspace(0, l.length, max(2, int(l.length / 3) + 1)) for l in L]; own = np.concatenate([np.full(len(s), i) for i, s in enumerate(s_)]); X = np.concatenate([at(p[ls[i]:ls[i + 1]][:, [0, 2, 1]], s) for i, s in enumerate(s_)]); D = np.concatenate([np.gradient(at(p[ls[i]:ls[i + 1]][:, [0, 2]], s), axis=0) for i, s in enumerate(s_)]); D /= np.maximum(np.hypot(*D.T), 1e-6)[:, None]
    from scipy.spatial import cKDTree
    pr = cKDTree(np.c_[X[:, :2], X[:, 2] * 1.5]).query_pairs(2.6, output_type='ndarray'); u, v = own[pr[:, 0]], own[pr[:, 1]]; ok = (u != v) & (kd[u] == 0) & (kd[v] == 0) & ~np.isin(u, list(loops)) & ~np.isin(v, list(loops)); d = X[pr[:, 1], :2] - X[pr[:, 0], :2]; cs = (D[pr[:, 0]] * D[pr[:, 1]]).sum(1); lat = np.abs(d[:, 0] * D[pr[:, 0], 1] - d[:, 1] * D[pr[:, 0], 0]); lon = np.abs((d * D[pr[:, 0]]).sum(1)); ok &= (np.abs(cs) > .9) & (lon < 1.7) & (lat < 2.1)
    nx_ = {}; src = np.repeat(np.arange(n), np.diff(a['ns'])); [nx_.setdefault(int(x), set()).add(int(y)) for x, y in zip(src, a['nx'])]; prev = {}; [prev.setdefault(y, set()).add(x) for x, l in nx_.items() for y in l]; near = lambda i, j: j in nx_.get(i, ()) or i in nx_.get(j, ()) or prev.get(i, set()) & prev.get(j, set()) or nx_.get(i, set()) & nx_.get(j, set()); O = {}
    for (x, y), i, j, l, c in zip(pr[ok], u[ok], v[ok], lat[ok], cs[ok]):
        if c > 0 and near(i, j): continue
        O.setdefault((min(i, j), max(i, j)), []).append((round(float(l), 2), int(np.sign(c)), X[x, :2].round().tolist()))
    print('lanes on lanes', len(O)); [print('  ', k, len(v), 'same way' if v[0][1] > 0 else 'HEAD ON', min(v)) for k, v in sorted(O.items(), key=lambda z: (z[1][0][1], -len(z[1])))[:60]]
    # hairpins
    R = []
    for i in range(n):
        if kd[i] or i in loops: continue
        q = p[ls[i]:ls[i + 1]][:, [0, 2]]
        if len(q) < 4: continue
        h = np.unwrap(np.arctan2(*np.diff(q, axis=0).T[::-1])); s = np.hypot(*np.diff(q, axis=0).T); r = (s[1:] + s[:-1]) / 2 / np.maximum(np.abs(np.diff(h)), 1e-4); k = r.argmin(); R.append((r[k].round(2), i, q[k + 1].round().tolist(), m['streets'][a['road'][i]]))
    print('sharp bends', [x for x in sorted(R)[:14]])
    # walks on asphalt
    T_ = World(); wp, we, wk = a['wp'].astype(float), a['we'].astype(int), a['wk']; bad = []
    for e, ((i, j), k) in enumerate(zip(we, wk)):
        if k == 1: continue
        t = np.linspace(.08, .92, 6)[:, None]; q = wp[i] + (wp[j] - wp[i]) * t; bad.append((e, q, np.hypot(*(wp[j] - wp[i])[[0, 2]])))
    Q = np.concatenate([q for _, q, _ in bad]); _, kk, _ = T_.at(Q[:, 0], Q[:, 2], Q[:, 1]); f = np.isin(kk, (0, 8)).reshape(-1, 6).mean(1); L_ = np.array([l for *_, l in bad]); print('pavement on the road: %d edges of %d mostly, %.0f m' % ((f > .5).sum(), len(f), (f * L_).sum()), [(bad[i][0], bad[i][1][2][[0, 2]].round().tolist()) for i in np.flatnonzero(f > .5)[:12]])
if __name__ == '__main__': main()
