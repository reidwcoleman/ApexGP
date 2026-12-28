"""Metromover, Metrorail and the elevated railway: heights by the same linear program as the roads, beams swept along the track, columns; and the wooden docks.
mesh0.pkl -> mesh.pkl;  also public/biscayne/geo/walls.binz: what a car bumps into that belongs to the ground (parapets, ramp walls, columns)."""
from base import *
from regions import num0
from mesh import box, merge
import mapbox_earcut as earcut
D = load('roads'); E = D['E']; RG = load('regions')
MM = [(-1.6, .35), (-1.32, .35), (-1.32, 0), (1.32, 0), (1.32, .35), (1.6, .35), (1.6, -.25), (.95, -.5), (.8, -1.4), (-.8, -1.4), (-.95, -.5), (-1.6, -.25)]          # cross sections: metres right of the track, above its top
MR = [(-2.1, .8), (-1.88, .8), (-1.8, 0), (1.8, 0), (1.88, .8), (2.1, .8), (2.1, -.3), (1.2, -.6), (1., -2.1), (-1., -2.1), (-1.2, -.6), (-2.1, -.3)]
GIRDER = [(-2.7, -1.12), (2.7, -1.12), (1.8, -2.48), (-1.8, -2.48)]          # under each carriageway of the long bridge to the Keys
BLOCK = [(-.30, 0), (-.27, .10), (-.12, .34), (-.09, .92), (.09, .92), (.12, .34), (.27, .10), (.30, 0)]          # a concrete barrier across a road
CLOSED = [(-5.1, .85), (-4.82, .85), (-4.78, 0), (4.78, 0), (4.82, .85), (5.1, .85), (5.1, -1.15), (-5.1, -1.15)]          # the bridge that is closed for works, at the other end of the highway
def tracks():
    o = []
    for w in ways:
        t = w['t']; k = t.get('railway')
        if k not in ('monorail', 'light_rail', 'subway', 'rail') or len(w['p']) < 2 or t.get('tunnel') or not BOX.buffer(-3).intersects(LineString(w['p'])): continue
        o.append(dict(p=w['p'], n=w['n'], k=k, b=t.get('bridge') not in (None, 'no'), lay=num0(t.get('layer')) or (1 if k != 'rail' or t.get('bridge') else 0), mv=t.get('bridge') == 'movable'))
    return o
def solve(TR):
    from scipy.optimize import linprog; from scipy.sparse import coo_matrix
    dk = [(LineString(e['p'][:, :2]), e) for e in E if e['e'].max() > 2.2]; tr = STRtree([l for l, _ in dk]); gr = STRtree([LineString(e['p'][:, :2]) for e in E]); shapely.prepare(LAND); vid = {}; cost, lb, ub, rows = [], [], [], []; rhs = []; R_, C_, V_ = [], [], []
    def var(c, l=0., u=None): cost.append(c); lb.append(l); ub.append(u); return len(cost) - 1
    def le(terms, r):
        for v, a in terms: R_.append(len(rhs)); C_.append(v); V_.append(a)
        rhs.append(r)
    for t in TR:
        ids = []; q = []; s = []; c = cum(t['p']); t['p'] = t['p'].copy()
        for a, b, na, nb in zip(c[:-1], c[1:], t['n'][:-1], t['n'][1:]):
            m = max(1, int(np.ceil((b - a) / 11)))
            for j in range(m): ids.append(na if j == 0 else None); s.append(a + (b - a) * j / m)
        ids.append(t['n'][-1]); s.append(c[-1]); q = at(t['p'], np.array(s)); iv = []
        for nd in ids:
            if nd is None: iv.append(var(.02)); continue
            if nd not in vid: vid[nd] = var(.02)
            iv.append(vid[nd])
        t['iv'], t['s'], t['q'] = np.array(iv), np.array(s), q; land = shapely.contains_xy(LAND, *q.T); g = .045 if t['k'] == 'monorail' else .03; el = t['k'] != 'rail' or t['b']
        for k, v in enumerate(iv):
            if not el: continue
            want = {'monorail': 7.2, 'subway': 8.2, 'light_rail': 7.2, 'rail': 7.6}[t['k']]
            if not land[k]: want = 17. if t['k'] in ('monorail', 'subway') else 2.2 if t['mv'] or q[k, 0] > -2700 else want
            elif t['k'] == 'rail' and q[k, 0] > -2900: want = 1.
            x = var(8.); le([(v, -1), (x, -1)], -want)
            j = tr.query(Point(q[k]).buffer(7), predicate='intersects')
            for i in j:
                l, e = dk[i]; h = np.interp(l.project(Point(q[k])), cum(e['p']), e['e'])
                if h < 2.2: continue
                if t['lay'] > e['layer'] or h < 13.6: x = var(60.); le([(v, -1), (x, -1)], -(h + 6.9))
                else: x = var(60.); le([(v, 1), (x, -1)], h - 6.2)
        for k in range(len(iv) - 1): ds = max(s[k + 1] - s[k], .3); x = var(300.); le([(iv[k], 1), (iv[k + 1], -1), (x, -1)], g * ds); le([(iv[k + 1], 1), (iv[k], -1), (x, -1)], g * ds); y = var(.4); le([(iv[k], 1), (iv[k + 1], -1), (y, -1)], 0); le([(iv[k + 1], 1), (iv[k], -1), (y, -1)], 0)
        for k in range(1, len(iv) - 1): a, b = max(s[k] - s[k - 1], .3), max(s[k + 1] - s[k], .3); x = var(80.); kk = (a + b) / 2 / 600.; le([(iv[k - 1], 1 / a), (iv[k], -1 / a - 1 / b), (iv[k + 1], 1 / b), (x, -1)], kk); le([(iv[k - 1], -1 / a), (iv[k], 1 / a + 1 / b), (iv[k + 1], -1 / b), (x, -1)], kk)
    r = linprog(cost, coo_matrix((V_, (R_, C_)), (len(rhs), len(cost))).tocsr(), rhs, bounds=list(zip(lb, ub)), method='highs'); print('rails', r.message[:40], 'highest', max(r.x[t['iv']].max() for t in TR))
    for t in TR: t['e'] = r.x[t['iv']]
def rdp(q, tol):
    k = {0, len(q) - 1}; st = [(0, len(q) - 1)]
    while st:
        i, j = st.pop()
        if j - i < 2: continue
        a, d = q[i], q[j] - q[i]; r = q[i + 1:j] - a; dist = np.linalg.norm(r - np.outer(r @ d / max(d @ d, 1e-9), d), axis=1); m = int(dist.argmax())
        if dist[m] > tol: k.add(i + 1 + m); st += [(i, i + 1 + m), (i + 1 + m, j)]
    return sorted(k)
def sweep(p, y, prof, kind=3):
    """a beam: profile (metres right, metres up; clockwise seen along the track) carried along p, flat faces"""
    pr = np.array(prof, float); n = len(pr); d = np.roll(pr, -1, 0) - pr; nn = np.c_[-d[:, 1], d[:, 0]]; nn /= np.hypot(*nn.T)[:, None]; m = len(p); u = np.gradient(p, axis=0) if m > 1 else None; u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]; w = np.c_[-u[:, 1], u[:, 0]]; P, N, I = [], [], []
    for k in range(n):
        b = k * 2 * m
        for a in (pr[k], pr[(k + 1) % n]): xy = side(p, a[0]); P.append(np.c_[xy[:, 0], y + a[1], xy[:, 1]]); N.append(np.c_[w[:, 0] * nn[k, 0], np.full(m, nn[k, 1]), w[:, 1] * nn[k, 0]])
        i = np.arange(m - 1) + b; I.append(np.concatenate([np.c_[i, i + 1, i + m], np.c_[i + 1, i + m + 1, i + m]]))
    P, N, I = map(np.concatenate, (P, N, I)); g = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); f = (g * N[I[:, 0]]).sum(1) < 0; I[f] = I[f][:, ::-1]; return dict(pos=P, nrm=N, idx=I, kind=np.full(len(I), kind, 'u1'))
def column(c, r, y0, y1, n=10, kind=3):
    a = np.arange(n) * 2 * np.pi / n; q = np.c_[np.cos(a), np.sin(a)]; P = np.concatenate([np.c_[c[0] + q[:, 0] * r, np.full(n, y), c[1] + q[:, 1] * r] for y in (y0, y1)]); N = np.tile(np.c_[q[:, 0], np.zeros(n), q[:, 1]], (2, 1)); i = np.arange(n); j = (i + 1) % n; return dict(pos=P, nrm=N, idx=np.concatenate([np.c_[i, i + n, j], np.c_[j, i + n, j + n]]), kind=np.full(2 * n, kind, 'u1'))
def prism(g, y0, y1, kind):
    """a slab from a polygon"""
    g = shapely.orient_polygons(g) if hasattr(shapely, 'orient_polygons') else shapely.geometry.polygon.orient(g); r = [np.array(g.exterior.coords)[:-1]] + [np.array(h.coords)[:-1] for h in g.interiors]; v = np.concatenate(r); f = earcut.triangulate_float64(v, np.cumsum([len(x) for x in r]).astype('u4')).reshape(-1, 3).astype(np.int64); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; s = (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]; f[s > 0] = f[s > 0][:, ::-1]
    P, N, I, K, n = [np.c_[v[:, 0], np.full(len(v), y1), v[:, 1]]], [np.tile((0, 1., 0), (len(v), 1))], [f], [np.full(len(f), kind, 'u1')], len(v)
    for q in r:
        for a, b in zip(q, np.roll(q, -1, 0)): d = b - a; m = np.array([d[1], 0, -d[0]]) / max(np.hypot(*d), 1e-6); P.append(np.array([(*a[:1], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])])); N.append(np.tile(m, (4, 1))); t = np.array([(n, n + 2, n + 1), (n, n + 3, n + 2)]); g_ = np.cross(P[-1][2] - P[-1][0], P[-1][1] - P[-1][0]); I.append(t if g_ @ m > 0 else t[:, ::-1]); K.append(np.full(2, kind, 'u1')); n += 4
    return dict(pos=np.concatenate(P), nrm=np.concatenate(N), idx=np.concatenate(I), kind=np.concatenate(K))
def main():
    tiles = load('mesh0'); posts = [(x, z, r, y0, y1, 1.) for x, z, r, y0, y1 in load('piers')]; TR = tracks(); solve(TR); key = lambda q: tuple(np.floor(np.asarray(q) / T).astype(int).tolist()); nt = 0; clear = polys(unary_union([RG['road'].buffer(1.), RG['svc'].buffer(.3), RG['solids'].buffer(.6), RG['blds'].buffer(.5)])); shapely.prepare(clear); decks = STRtree([p['poly'] for p in RG['pc']]); pc = RG['pc']; lim = BOX.buffer(-2, join_style='mitre'); shapely.prepare(lim)
    WL = []
    def add(k, m):
        nonlocal nt
        nt += len(m['idx']); merge(tiles, k, m)
    for t in TR:
        q, e = t['q'], t['e']; y = land_h(*q.T) + e; ins = shapely.contains_xy(lim, *q.T); up = (e > .8) & ins
        if up.sum() < 2: continue
        k = rdp(np.c_[q, y * 4], .07); prof = MM if t['k'] in ('monorail', 'light_rail') else MR
        for a, b in zip(k[:-1], k[1:]):          # one straight piece at a time, each in the tile it lies in
            if not (up[a] and up[b]): continue
            m0 = (q[a] + q[b]) / 2; L = np.hypot(*(q[b] - q[a])); ps = np.array([q[a], q[b]]); ys = np.array([y[a], y[b]]); pf = prof
            if min(e[a], e[b]) < 2.6 and t['k'] == 'rail': pf = [(x, v if v > -.1 else -e[a] - 1.2) for x, v in prof]
            da = ps[1] - ps[0]; u = da / max(L, 1e-6); prv, nxt = max(a - 1, 0), min(b + 1, len(q) - 1); m = sweep(ps, ys, pf); add(key(m0), m)
        c = t['s']; s = 6. + (hash(str(t['n'][0])) % 7); wet_ = 24.
        while s < c[-1] - 1:
            p = at(q, [s], c)[0]; ee = np.interp(s, c, e); yy = np.interp(s, c, y); u = at(q, [min(s + 1, c[-1])], c)[0] - at(q, [max(s - 1, 0)], c)[0]; u /= np.hypot(*u); low = prof[8][1]
            if ee < 3 or not lim.contains(Point(p)): s += 8; continue
            blocked = clear.contains(Point(p)) or any(pc[j]['e'].mean() < ee - 1 for j in decks.query(Point(p).buffer(1.), predicate='intersects'))
            if blocked: s += 3; continue
            on = LAND.contains(Point(p)); g = float(land_h(*p)); r = .58 if prof is MM else .85; add(key(p), column(p, r, g - .3 if on else -4., yy + low - .5)); add(key(p), box(p, np.array([-u[1], u[0]]), 1.35 if prof is MM else 2., .7 if prof is MM else .95, yy + low - .75, yy + low + .03)); posts.append((*p, r, g - .3, yy, 1.)); s += 23. if on else 30.
    # the long bridge: a box girder from end to end
    for p in pc:
        if p['solid'] or p['p'][:, 1].mean() < 3300 or p['e'].max() < 1.6: continue
        q, e = p['p'][:, :2], np.asarray(p['e']); y = land_h(*q.T) + e; k = rdp(np.c_[q, y * 4], .1)
        for a, b in zip(k[:-1], k[1:]): add(key((q[a] + q[b]) / 2), sweep(np.array([q[a], q[b]]), np.array([y[a], y[b]]), GIRDER))
    # the closed one: three spans that end over the water
    a0 = KEY['stub'][-1]; d = KEY['stub'][-1] - KEY['stub'][0]; d = d / np.hypot(*d); y0 = float(land_h(*a0)); ps = np.array([a0 + d * s for s in (-3, 18, 42, 66)]); ys = y0 + np.array([0, .9, 1.9, 2.6]); n = np.array([-d[1], d[0]])
    for a in range(3): add(key((ps[a] + ps[a + 1]) / 2), sweep(ps[a:a + 2], ys[a:a + 2], CLOSED)); w_ = [(ps[a] + n * o, ps[a + 1] + n * o) for o in (-4.95, 4.95)]; WL.extend([(*u, *v, ys[a] - .2, ys[a + 1] + .85) for u, v in w_])
    for s_, y_ in ((1.2, y0 + .1), (64.5, ys[-1] - .03)): q = ps[0] + d * (s_ + 3); A_, B_ = q - n * 4.8, q + n * 4.8; add(key(q), sweep(np.array([A_, B_]), np.array([y_, y_]), BLOCK)); WL.append((*A_, *B_, y_ - .3, y_ + .95))          # (a row of concrete across its mouth and one at its open end: nobody drives off it)
    for s, y in ((20, ys[1]), (43, ys[2]), (64.5, ys[3])):
        c = a0 + d * s; add(key(c), box(c, n, 4.6, .6, y - 2.1, y - 1.1))
        for o in (-3.2, 3.2): add(key(c), column(c + n * o, .55, -4., y - 2.)); posts.append((*(c + n * o), .55, -4., y, 1.))
    add(key(ps[3]), box(ps[3], d, .12, 5.0, ys[3] - 1.1, ys[3] + .02))
    # docks: planks 0.95 m over the sea on piles
    sea = polys(BOX.difference(LAND.buffer(-.4))); W = [w for w in ways if w['t'].get('man_made') == 'pier' and w['t'].get('floating') != 'x']; g = polys(unary_union([area(w) if area(w) is not None and area(w).area > 3 else LineString(w['p']).buffer(.9 if cum(w['p'])[-1] < 40 else 1.3, cap_style='flat', join_style='mitre') for w in W] + load('yards')['docks'])); nd = 0
    decksolid = polys(unary_union([d['open'] for d in RG['S'].values()])); g = polys(g.intersection(sea).simplify(.08)); save('docks', g)
    for p in parts(g):
        for q in parts(polys(p)):
            if q.area < 3: continue
            nd += 1; x0, z0, x1, z1 = q.bounds
            for ix in range(int(x0 // T), int(x1 // T) + 1):
                for iz in range(int(z0 // T), int(z1 // T) + 1):
                    for c in parts(polys(q.intersection(shapely.box(ix * T, iz * T, ix * T + T, iz * T + T)))):
                        if c.area > .5: add((ix, iz), prism(c, .62, .95, 12))
            ex = q.exterior; s = np.arange(1., ex.length, 5.5); pts = shapely.get_coordinates(ex.interpolate(s))
            for a in pts:
                if not LAND.buffer(.3).contains(Point(a)): add(key(a), column(a, .16, -3.2, 1.25, 5, 12))
    save('mesh', tiles); w = np.concatenate([load('walls')] + ([np.array(WL)] if WL else [])); w = w[np.hypot(w[:, 2] - w[:, 0], w[:, 3] - w[:, 1]) > .05]; f = lambda a: (np.round(np.array(a) * 64) / 64).astype('f4').reshape(-1, 6); bx.write(OUT + 'walls.binz', dict(walls=f(w), posts=f(posts)), dict(walls='x0 z0 x1 z1 y0 y1: parapets and ramp walls', posts='x z radius y0 y1 strength: columns'), small=dict(walls=1 / 64, posts=1 / 64)); print('rail and dock triangles', nt, 'docks', nd, 'walls', len(w), 'posts', len(posts), 'MB %.2f' % (os.path.getsize(OUT + 'walls.binz') / 1e6))
if __name__ == '__main__': main()
