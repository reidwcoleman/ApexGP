"""Drives every lane every metre over the finished files: steps, holes, slopes, walls in the way, clearance below bridges, links between lanes; and looks for things that stand where they must not."""
from base import *
import glob
from sample import World
def tiles():
    o = {}
    for f in glob.glob(OUT + 'g_*.binz'): a, m = bx.read(f); ix, iz = m['tile']; o[ix, iz] = dict(pos=a['pos'].astype(float) + (ix * T, 0, iz * T), idx=a['idx'].reshape(-1, 3).astype(np.int64), kind=a['kind'])
    return o
def where(x, z, n=8): return ' '.join(f'({a:.0f},{b:.0f})' for a, b in list(zip(x, z))[:n])
def main():
    TL = tiles(); W = World(TL); a, meta = bx.read(OUT + 'net.binz'); p, ls = a['lp'].astype(float), a['ls']; X, Y, Z, own, S0 = [], [], [], [], []; L = 0
    lo = set(meta['loops'])
    for i in range(len(ls) - 1):
        if i in lo: continue          # (the turn at the edge of the map)
        q = p[ls[i]:ls[i + 1]][:, [0, 2, 1]]; c = cum(q[:, :2]); s = np.arange(0, c[-1] + .5, .5).clip(0, c[-1]); r = at(q, s, c); X.append(r[:, 0]); Z.append(r[:, 1]); Y.append(r[:, 2]); own.append(np.full(len(s), i)); S0.append(s); L += c[-1]
    X, Y, Z, own, S0 = map(np.concatenate, (X, Y, Z, own, S0)); y, k, _ = W.at(X, Z, Y); inb = (X > B[0] + 1) & (X < B[2] - 1) & (Z > B[1] + 1) & (Z < B[3] - 1); same = own[1:] == own[:-1]; ds = np.hypot(np.diff(X), np.diff(Z)); dy = np.abs(np.diff(y)); hole = np.isnan(y) & inb
    print('lanes %d, %.1f km, %d places' % (len(ls) - 1, L / 1000, len(X))); print('holes', hole.sum(), where(X[hole], Z[hole])); off = ~np.isin(k, (0, 8, 6)) & ~hole & inb; print('not on asphalt', off.sum(), np.bincount(k[off], minlength=15).tolist() if off.any() else '', where(X[off][::max(1, off.sum() // 12)], Z[off][::max(1, off.sum() // 12)], 12))
    st = same & (dy > .03 + ds * .12); print('steps over 3 cm', st.sum(), where(X[1:][st], Z[1:][st], 14)); sl = same & (ds > .3) & (dy / np.maximum(ds, .01) > .09) & ~st; print('steeper than 9%', sl.sum(), where(X[1:][sl], Z[1:][sl])); d = np.abs(y - Y); print('lane height off by', np.nanpercentile(d, [50, 99, 100]).round(3))
    # wheels 0.85 m left and right
    t = np.c_[np.gradient(X), np.gradient(Z)]; t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]; bad = 0
    for sg in (-.9, .9): yy, kk, _ = W.at(X - t[:, 1] * sg, Z + t[:, 0] * sg, Y); m = (np.abs(yy - y) > .09) & inb; bad += m.sum(); print('wheel %+.1f: uneven' % sg, m.sum(), where(X[m][::max(1, m.sum() // 10)], Z[m][::max(1, m.sum() // 10)], 10))
    # anything low over the lane: ask again from above
    up, _, _ = W.at(X, Z, y + 3.6); m = (up - y > .3) & inb; print('something above the lane lower than 4.8 m', m.sum(), where(X[m][::max(1, m.sum() // 12)], Z[m][::max(1, m.sum() // 12)], 12)); top, _, _ = W.at(X, Z, y + 30, up=False); c = top - y; c = c[(c > .5)]; print('lowest bridge over a lane %.2f m' % (c.min() if len(c) else 99))
    # links
    ns, nx_ = a['ns'], a['nx']; e = p[ls[1:].astype(int) - 1]; b = p[ls[:-1].astype(int)]; src = np.repeat(np.arange(len(ls) - 1), np.diff(ns)); g = np.linalg.norm(e[src] - b[nx_], axis=1); print('links', len(nx_), 'gap max %.3f' % g.max(), 'lanes without a next', (np.diff(ns) == 0).sum())
    import networkx as nx; G = nx.DiGraph(zip(src.tolist(), nx_.tolist())); G.add_edges_from((i, int(j)) for i in range(len(ls) - 1) for j in (a['left'][i], a['right'][i]) if j >= 0); print('strongly connected parts', nx.number_strongly_connected_components(G))
    print('signals', len(meta['signals']), 'lanes with lights', (a['sig'] >= 0).sum(), 'stops', a['stop'].sum(), 'yields', len(a['yx']))
    # things
    th, _ = bx.read(OUT + 'things.binz'); bd = load('buildings'); tr = STRtree(bd['G']); lt = STRtree([LineString(p[ls[i]:ls[i + 1]][:, [0, 2]]) for i in range(len(ls) - 1)]); low = np.array([p[ls[i]:ls[i + 1]][:, 1].max() < 6 for i in range(len(ls) - 1)])
    for k, v in th.items():
        if not len(v) or k in ('ac_roof', 'lamp_highway', 'pool'): continue
        g = shapely.points(v[:, [0, 2]].astype(float)); r = 1.75 if k == 'parked' else 1.1; q, j = lt.query(g, predicate='dwithin', distance=r); q = np.unique(q[low[j]]); inside = np.unique(tr.query(g, predicate='within')[0]); yy, _, _ = W.at(v[:, 0], v[:, 2], v[:, 1]); fl = np.abs(yy - v[:, 1]) > .06 if k not in ('boat', 'yacht') else np.zeros(1)
        if len(q) or len(inside) or fl.sum(): print('  ', k, len(v), 'on a lane', len(q), 'in a house', len(inside), 'floating', int(fl.sum()), where(v[q, 0], v[q, 2], 4))
    m = json.load(open(OUT + 'map.json')); print('places', len(m['places']), 'off their lane', [q['id'] for q in m['places'] if lt.query(Point(q['x'], q['z']).buffer(.4), predicate='intersects').size == 0])
if __name__ == '__main__': main()
