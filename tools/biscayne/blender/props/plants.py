"""Where gardeners planted what the map does not have: beds round street trees, layered shrubs before houses, climbers on walls, mangroves and sea grapes along the bay, uncut grass at fences and trunks.
heavy.sh cpu venv python plants.py -> public/biscayne/props/garden.binz (rows as in things.binz: x y z yaw scale seed). Run it again after a new build of the map or of things.binz"""
import sys, os, json, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; import bx
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon; from shapely.strtree import STRtree; import shapely
from sample import World
G = ROOT + '/public/biscayne/geo/'; rng = np.random.default_rng(77); T, _ = bx.read(G + 'things.binz'); X, _ = bx.read(ROOT + '/public/biscayne/props/extra.binz'); N, _ = bx.read(G + 'net.binz'); M = json.load(open(G + 'map.json')); B, _ = bx.read(G + 'buildings.binz'); W = World()
SOFT = (4, 14); GROW = (4, 14, 9)   # KIND: grass, median, bare soil
Z = [(z['id'], Polygon(z['poly']).buffer(0)) for z in M['zones']]; ZT = STRtree([p for _, p in Z])
def zones(xz):
    out = np.full(len(xz), '', object); a, b = ZT.query(shapely.points(xz), predicate='within'); out[a] = [Z[i][0] for i in b]; return out
lp, ls = N['lp'], N['ls'].astype(int); LT = cKDTree(lp[:, [0, 2]]); lw = np.repeat(N['width'], np.diff(ls)); XZ = [0, 2]
road = lambda xz, k=5: (lambda d, i: (d - lw[i] / 2).min(1))(*LT.query(xz, k=k))          # metres to the edge of the nearest lane
houses = STRtree([Polygon(B['pts'][a:b]).buffer(0) for a, b in zip(B['start'][:-1], B['start'][1:])])
def clear(xz, d): out = np.ones(len(xz), bool); out[np.unique(houses.query(shapely.points(xz), predicate='dwithin', distance=d)[0])] = False; return out
things = np.concatenate([v[:, :3] for t in (T, X) for k, v in t.items() if v.ndim == 2 and v.shape[1] == 6 and len(v) and k not in ('ac_roof', 'yacht', 'boat', 'pool', 'bush', 'hedge', 'wire', 'parked', 'jetski', 'container', 'cruise_ship')]); TT = cKDTree(things[:, XZ]); out = {}
def hsh(x, z, c, k): v = np.sin(np.floor(np.asarray(x) / c) * 127.1 + np.floor(np.asarray(z) / c) * 311.7 + k * 17.3) * 43758.5453; return v - np.floor(v)
def kinds(xz, near): y, k, _ = W.at(xz[:, 0], xz[:, 1], near); return y, k
def put(k, xz, y, yaw, sc):
    if len(xz): out.setdefault(k, []).append(np.c_[np.round(xz[:, 0] * 20) / 20, np.round(y, 2), np.round(xz[:, 1] * 20) / 20, np.round(np.broadcast_to(yaw, len(xz)), 2), np.round(np.broadcast_to(sc, len(xz)), 2), np.zeros(len(xz))])
def ring(xz, y, r, ks, n=8):
    """does the whole disc lie on soft level ground?"""
    ok = np.ones(len(xz), bool)
    for a in np.arange(n) / n * 6.283: q, k = kinds(xz + r * np.array([np.cos(a), np.sin(a)]), y + .2); ok &= np.isin(k, ks) & (np.abs(q - y) < .16)
    return ok
CITY = ('brickell', 'downtown', 'bayfront', 'brickell_key', 'south_beach', 'ocean_drive', 'south_pointe', 'star_island', 'palm_island', 'venetian', 'sunset_isles', 'edgewater', 'macarthur')
# beds round the feet of street trees and palms
tr = np.concatenate([T[k] for k in ('oak', 'palm_royal', 'palm_date', 'palm_sabal')]); p = tr[:, XZ]; zn = zones(p); d = road(p); near = np.array([len(q) for q in TT.query_ball_point(p, 1.35)]); busy = np.isin(zn, ('brickell', 'downtown', 'bayfront', 'brickell_key', 'ocean_drive', 'south_pointe')); ok = np.isin(zn, CITY) & (d > 1.35) & (d < 13) & (near <= 1) & (rng.random(len(p)) < np.where(busy, .72, .38)); q = tr[ok]; g = ring(q[:, XZ], q[:, 1], 1.15, SOFT); q = q[g]; h = hsh(q[:, 0], q[:, 2], 110, 1) * .8 + rng.random(len(q)) * .2; names = ['bed_liriope', 'bed_ixora', 'bed_croton', 'bed_fern', 'bed_mulch', 'bed_green']; c = np.minimum((h * 6).astype(int), 5)
for i, n in enumerate(names): e = c == i; put(n, q[e][:, XZ], q[e][:, 1], rng.random(e.sum()) * 6.2, rng.uniform(.88, 1.12, e.sum()))
bedded = cKDTree(q[:, XZ])
# ---- shrubs, hedges and climbers are only proposed here (want) and set down together at the end (settle), the largest first, so that no plant ever stands in another, in a wall, a trunk or a bed
R_ = dict(bush_areca=.85, bush_bougain=1.0, bush_hibiscus=.72, bush_green=.66, bush_ixora=.46, bush_ficus=.52, bush_croton=.46, bush_seagrape=1.0, bush_muhly=.55, bush_liriope=.24, plant_bop=.6, plant_philo=.62, plant_fern=.48, plant_agave=.44, plant_travel=1.0); asked = []
RANK = {k: (0 if r > .8 else 1 if r > .58 else 2 if r > .3 else 3) for k, r in R_.items()}
def want(k, xz, y, yaw, sc, dh=0., rank=None):
    xz = np.asarray(xz, float).reshape(-1, 2); n = len(xz); f = lambda v: np.broadcast_to(v, n); [asked.append((RANK[k] if rank is None else rank, k, *q)) for q in zip(xz[:, 0], xz[:, 1], f(y), f(yaw), f(sc), f(dh))]
P, S = B['pts'], B['start'].astype(int); cz = zones(np.array([P[a:b].mean(0) for a, b in zip(S[:-1], S[1:])])); plots = [i for i in range(len(S) - 1) if B['type'][i] not in (13, 14, 16, 17)]; PT = STRtree([Polygon(P[S[i]:S[i + 1]]).buffer(0) for i in plots]); plot_of = lambda xz: np.array(plots)[PT.nearest(shapely.points(np.asarray(xz, float).reshape(-1, 2)))]
# every plot has one gardener: a taste (tall ones at the wall, middle ones, a border) and how well it is kept: 0 neat, 1 grown out, 2 dry and thin
TASTE = [(('bush_ficus',), ('bush_ficus',), 'bush_liriope'), (('bush_areca', 'plant_philo'), ('plant_philo', 'plant_fern'), 'plant_fern'), (('bush_hibiscus', 'bush_green'), ('bush_ixora',), 'bush_liriope'), (('bush_seagrape', 'bush_green'), ('bush_muhly', 'plant_agave'), 'bush_muhly'), (('plant_bop', 'bush_areca'), ('bush_croton', 'bush_green'), 'bush_liriope'), (('bush_bougain', 'bush_green'), ('bush_ixora', 'bush_croton'), 'bush_ixora'), (('bush_green',), ('bush_ficus', 'bush_ixora'), 'bush_ixora'), (('bush_areca', 'bush_hibiscus'), ('bush_croton', 'plant_fern'), 'bush_liriope')]
def rr(i, k): v = np.sin((int(i) % 9973) * 12.9898 + k * 78.233 + 1.7) * 43758.5453; return v - np.floor(v)
taste = lambda i: TASTE[int(rr(i, 1) * 8)]; care = lambda i: (0, 0, 0, 1, 1, 2)[int(rr(i, 2) * 6)]
rows = []
for b in range(len(S) - 1):
    t = int(B['type'][b])
    if t in (10, 11, 13, 14, 15, 16, 17) or B['base'][b] > 6 or cz[b] not in CITY: continue
    r = np.random.default_rng(int(B['seed'][b]) + b)
    if r.random() > (.8 if t in (0, 1, 6, 7, 9, 12) else .5): continue
    q = P[S[b]:S[b + 1]]; w = np.roll(q, -1, 0) - q; L = np.hypot(*w.T); fr = B['front'][S[b]:S[b + 1]]; tall, mid, low = taste(b); ca = care(b); thin = (.04, .10, .42)[ca]; grow = (1., 1.16, .84)[ca]; vary = (.05, .16, .14)[ca]
    for i in range(len(q)):
        if L[i] < 2.5 or fr[i] < 1: continue
        u = w[i] / L[i]; n = np.array([u[1], -u[0]]); x = .8 + r.random() * .5; k = int(r.integers(0, 9))
        while x < L[i] - .7:   # groups of three to six of one sort, now and then a way through
            nm = tall[k % len(tall)]; md = mid[k % len(mid)]; cnt = int(r.integers(3, 7)); step = R_[nm] * 1.75 * grow
            for j in range(cnt):
                if x > L[i] - .6: break
                if r.random() > thin: rows.append((*(q[i] + u * (x + r.normal(0, .06 + .1 * (ca > 0))) + n * (R_[nm] * grow + .22 + r.normal(0, .05))), B['base'][b], nm, grow * r.uniform(1 - vary, 1 + vary), ca, 0))
                m_ = max(1, round(step / (R_[md] * 1.9)))
                for h in range(m_):
                    if r.random() > thin: rows.append((*(q[i] + u * (x + (h + .5) / m_ * step + r.normal(0, .06)) + n * (R_[nm] * 2 * grow + .30 + R_[md] * grow + r.normal(0, .06))), B['base'][b], md, grow * r.uniform(1 - vary, 1 + vary), ca, 1))
                    if r.random() > thin * 1.4 and low != md: rows.append((*(q[i] + u * (x + (h + .3) / m_ * step + r.normal(0, .06)) + n * (R_[nm] * 2 * grow + .36 + R_[md] * 2 * grow + R_[low] + r.normal(0, .05))), B['base'][b], low, r.uniform(.88, 1.12), ca, 2))
                x += step * r.uniform(.94, 1.1)
            k += 1; x += r.uniform(.2, 2.6) if r.random() < .55 else 0
a = np.array([(x[0], x[1], x[2], x[4], x[5]) for x in rows]); nm = np.array([x[3] for x in rows]); y, kd = kinds(a[:, :2], a[:, 2] + .3); ok = np.isin(kd, GROW) & (np.abs(y - a[:, 2]) < 1.2) & (road(a[:, :2]) > 1.2); a, nm, y = a[ok], nm[ok], y[ok]
for n in np.unique(nm): e = nm == n; want(n, a[e][:, :2], y[e], rng.random(e.sum()) * 6.2, a[e][:, 3])
print('before houses', ok.sum(), 'of', len(ok))
# one traveller's palm or a clump of areca at the corner of a villa's garden
v = [(*(P[S[b]:S[b + 1]].mean(0) + np.array([np.cos(a), np.sin(a)]) * r), B['base'][b], a) for b in range(len(S) - 1) if B['type'][b] in (0, 1, 5, 6) and cz[b] in CITY and B['base'][b] < 6 for a in rng.uniform(0, 6.28, 3) for r in (rng.uniform(8, 13),)]; v = np.array(v); y, kd = kinds(v[:, :2], v[:, 2] + .3); ok = np.isin(kd, SOFT) & clear(v[:, :2], 1.7) & (road(v[:, :2]) > 2.5) & (TT.query(v[:, :2])[0] > 2.2); k = rng.random(len(v)) < .45; print('corners', ok.sum())
for n, e in (('plant_travel', ok & k), ('bush_areca', ok & ~k)): want(n, v[e][:, :2], y[e], v[e][:, 3], rng.uniform(.85, 1.2, e.sum()))
# the hedges of the map: its three-metre pieces are joined to runs again, each run is one planting (sort, height, how neat), and is laid anew in lengths that close at the corners
H = T['hedge']; hu = np.c_[np.cos(H[:, 3]), -np.sin(H[:, 3])]; hc = H[:, XZ].astype(float); E = np.stack([hc - hu * H[:, 4:5] / 2, hc + hu * H[:, 4:5] / 2], 1); et = cKDTree(E.reshape(-1, 2)); link = {}; near_ = {}
for i, j in et.query_pairs(1.3):
    if i // 2 == j // 2: continue
    d = np.hypot(*(E[i // 2, i % 2] - E[j // 2, j % 2])); oi, oj = (hu[i // 2] * (1 if i % 2 else -1)), (hu[j // 2] * (1 if j % 2 else -1))
    if d < .7 and oi @ oj < -.94: link.setdefault(i, j); link.setdefault(j, i)
    else: near_.setdefault(i // 2, set()).add(j // 2); near_.setdefault(j // 2, set()).add(i // 2)
done, runs, run_of = set(), [], {}
for s0 in range(len(H)):
    if s0 in done: continue
    e, seen = s0 * 2, {s0}
    while e in link and link[e] // 2 not in seen: e = link[e] ^ 1; seen.add(e // 2)
    pts, k, e = [E[e // 2, e % 2]], e // 2, e; mem = []
    while True:
        mem.append(k); done.add(k); o = e ^ 1; pts.append(E[k, o % 2])
        if o not in link or link[o] // 2 in done: break
        e = link[o]; k = e // 2
    for q in mem: run_of[q] = len(runs)
    runs.append((np.array(pts), mem))
grp = list(range(len(runs)))
def top(i):
    while grp[i] != i: i = grp[i]
    return i
for i, js in near_.items():
    for j in js: grp[top(run_of[i])] = top(run_of[j])
bend = lambda a, b: np.arctan2(a[0] * b[1] - a[1] * b[0], a @ b)   # (lengths are a little longer where a hedge bends, or a gap opens on its outer side)
HK = {'hedge_a': (1.35, .86), 'hedge_b': (.62, .58), 'hedge_c': (1.95, .92), 'hedge_d': (.72, .64)}; hs = []; laid = []
for ri, (pts, mem) in enumerate(runs):
    g = top(ri); own = plot_of(runs[g][0].mean(0))[0]; v = rr(own, 5); sort = 'hedge_a' if v < .42 else 'hedge_c' if v < .64 else 'hedge_d' if v < .83 else 'hedge_b'; ca = care(own); hh, ww = HK[sort]; r = np.random.default_rng(g * 7 + 3); size = r.uniform(.90, 1.10) * (1.06 if ca == 1 else 1); dh = r.uniform(-.12, .22) * hh; seg = np.hypot(*np.diff(pts, axis=0).T); s_ = np.r_[0, np.cumsum(seg)]
    if s_[-1] < 1.2: continue
    ex = [ww * size * .46 if any(run_of[q] != ri for q in near_.get(m, ())) else 0 for m in (mem[0], mem[-1])]; tot = s_[-1] + sum(ex); n = max(1, round(tot / (2 * size))); size = tot / n / 2 * (1.014 + (ww * .30 * abs(bend(pts[1] - pts[0], pts[-1] - pts[-2])) / n / size if len(pts) > 2 else 0)); at = lambda t: pts[0] + (pts[1] - pts[0]) / seg[0] * t if t < 0 else pts[-1] + (pts[-1] - pts[-2]) / seg[-1] * (t - s_[-1]) if t > s_[-1] else np.array([np.interp(t, s_, pts[:, 0]), np.interp(t, s_, pts[:, 1])]); y0 = H[mem[0], 1]
    for j in range(n):
        p0, p1 = at(j / n * tot - ex[0]), at((j + 1) / n * tot - ex[0]); c, d = (p0 + p1) / 2, p1 - p0; yaw = np.arctan2(-d[1], d[0]) + (np.pi if r.random() < .5 else 0); nm = sort + ('2' if sort in ('hedge_a', 'hedge_c') and r.random() < (.12, .75, .4)[ca] else '')
        if ca == 2 and r.random() < .05: continue   # one that died
        hs.append((*c, y0, yaw, size, dh * 7.4 / size, nm, ww * size / 2, *d / max(np.hypot(*d), 1e-6)))
hx = np.array([[q[0], q[1], q[2], q[7], q[8], q[9]] for q in hs]); y, kd = kinds(hx[:, :2], hx[:, 2] + .4); ok = (np.abs(y - hx[:, 2]) < .5) & (road(hx[:, :2]) > .9)
for f in (-.42, 0, .42): c = hx[:, :2] + hx[:, 4:6] * f * 2; ok &= clear(c, .05) & (TT.query(c)[0] > .55); ok &= np.array([houses.query(shapely.Point(p), predicate='dwithin', distance=w * .8).size == 0 for p, w in zip(c, hx[:, 3])])
for q, k, yy in zip(hs, ok, y):
    if k: want(q[6], [q[0], q[1]], yy, q[3], q[4], q[5], -1)
print('hedges', ok.sum(), 'of', len(ok), 'in', len(runs), 'runs')
# the single shrubs of the map, now in the taste of the plot they stand on
b = T['bush']; own = plot_of(b[:, XZ]); rnd = rng.random(len(b)); y, kd = kinds(b[:, XZ], b[:, 1] + .3); fine = clear(b[:, XZ], .55)
for (x, _, z, a, sc, _), o, v, yy, f in zip(b, own, rnd, y, fine):
    if f: tl, md, lo = taste(o); nm = (tl + md)[int(v * (len(tl) + len(md)))]; want(nm, [x, z], yy, a, min(1.25, max(.8, sc)) * (1., 1.12, .85)[care(o)]); [want(lo, [x + np.cos(q) * (R_[nm] + R_[lo]) * 1.12, z + np.sin(q) * (R_[nm] + R_[lo]) * 1.12], yy, q, .9 + .2 * v) for q in np.arange(5) * .72 + a if v < .5]
# climbers: bougainvillea that has grown over a garden wall and hangs down on both sides
v = []
for b in np.flatnonzero(B['type'] == 17):
    q = P[S[b]:S[b + 1]]; w = np.roll(q, -1, 0) - q; L = np.hypot(*w.T); r = np.random.default_rng(b)
    if r.random() < .45 or len(q) != 4 or not 1.6 < B['height'][b] < 2.3: continue
    i = int(np.argmax(L[:2])); u = w[i] / L[i]; mid = q.mean(0); half = L[i] / 2
    if half < 2.6: continue
    for x in np.arange(-half + 1.9 + r.random() * 2, half - 1.8, r.uniform(4.5, 16)): v.append((*(mid + u * (x + r.normal(0, .3))), B['base'][b], *u, B['height'][b], r.random()))
v = np.array(v); nn = np.c_[-v[:, 4], v[:, 3]]; okk = np.zeros(len(v), int); yy = v[:, 2].copy()
for sg in (1, -1): y, kd = kinds(v[:, :2] + nn * sg * .5, v[:, 2] + .3); e = np.isin(kd, GROW) & (okk == 0) & (np.abs(y - v[:, 2]) < .5); okk[e] = sg; yy[e] = y[e]
ok = (okk != 0) & (road(v[:, :2]) > 1.7) & (TT.query(v[:, :2])[0] > 1.0)
for q, sg, y0 in zip(v[ok], okk[ok], yy[ok]): d = q[3:5] * sg; want('climb_bougain', q[:2], q[2] + q[5] - 1.90, np.arctan2(-d[1], d[0]), .9 + .22 * q[6], 0, -1)
print('climbers', ok.sum())
def settle():
    """sets down what was asked for: hedges and climbers, then the tall, the middle and the low ones. What would stand in another, in a trunk, in a bed or in a wall is left out"""
    CELL = 2.5; grid = {}; n0 = len(asked); kept = 0
    def hits(x, z, r):
        i, j = int(x // CELL), int(z // CELL)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for x2, z2, r2 in grid.get((i + a, j + b), ()):
                    if (x - x2) ** 2 + (z - z2) ** 2 < ((r + r2) * .84) ** 2: return True
        return False
    add = lambda x, z, r: grid.setdefault((int(x // CELL), int(z // CELL)), []).append((x, z, r))
    for q in np.concatenate([v for k, l in out.items() if k.startswith('bed_') and 'strip' not in k for v in l]): add(q[0], q[2], 1.12 * q[4])
    pos = np.array([(q[2], q[3]) for q in asked]); rad = np.array([R_.get(q[1], .4) * q[6] for q in asked]); fine = np.array([q[0] < 0 for q in asked]) | (TT.query(pos)[0] > rad * .75 + .22)
    # every plant on soil, level with what was meant, well clear of the lanes, and not hanging over a kerb
    up = np.array([float(q[4]) for q in asked]); low_ = np.array([q[0] >= 0 for q in asked]); fine &= ~low_ | (road(pos) > .35 + rad * .8)
    for a in (None, .4, 1.97, 3.54, 5.11): i = np.flatnonzero(fine & low_); o = 0 if a is None else np.c_[np.cos(a) * rad[i], np.sin(a) * rad[i]] * .55; y, kd = kinds(pos[i] + o, up[i] + .3); fine[i[~(np.isin(kd, GROW) & (np.abs(y - up[i]) < .22))]] = False
    for lim in (.15, .3, .45, .6, .75): e = (rad * .82 > lim) & fine & np.array([q[0] >= 0 for q in asked]); idx = np.flatnonzero(e); fine[idx[~clear(pos[idx], lim)]] = False
    for i in sorted(range(n0), key=lambda i: asked[i][0]):
        if not fine[i]: continue
        rank, k, x, z, y, yaw, sc, dh = asked[i]; c, s_ = np.cos(yaw), -np.sin(yaw)
        if rank < 0:
            if k.startswith('climb') and hits(x, z, .5): continue
            for f in (-.8, -.3, .3, .8): add(x + c * f * sc * (1.4 if k.startswith('climb') else 1), z + s_ * f * sc * (1.4 if k.startswith('climb') else 1), .42 * sc if not k.startswith('climb') else .55)
        elif hits(x, z, rad[i]): continue
        else: add(x, z, rad[i])
        out.setdefault(k, []).append(np.array([[round(x * 20) / 20 if rank >= 0 else round(x * 100) / 100, round(y * 50) / 50, round(z * 20) / 20 if rank >= 0 else round(z * 100) / 100, round(yaw % 6.2832, 1) if rank >= 0 else round(yaw, 3), round(sc * 25) / 25 if rank >= 0 else round(sc, 3), round(dh, 1)]])); kept += 1
    print('shrubs set down', kept, 'of', n0)
# groups in the parks: a flowering tree or none, tall plants round it, low ones outside
pk = [z for z in Z if z[0] in ('bayfront', 'ocean_drive', 'south_pointe', 'brickell_key', 'star_island', 'macarthur')]
for name, poly in pk:
    x0, z0, x1, z1 = poly.bounds; q = np.c_[rng.uniform(x0, x1, 9000), rng.uniform(z0, z1, 9000)]; q = q[shapely.contains_xy(poly, q[:, 0], q[:, 1])]; y, kd = kinds(q, 3.); ok = np.isin(kd, SOFT) & (road(q) > 5.5) & (TT.query(q)[0] > 2.6) & clear(q, 4); q, y = q[ok], y[ok]; ok = ring(q, y, 3.6, SOFT); q, y = q[ok], y[ok]; took = []
    for c, h in zip(q, y):
        if len(took) >= 46 or any(np.hypot(*(c - t)) < 17 for t in took): continue
        took.append(c); i = int(hsh(c[0], c[1], 90, 4) * 8); tl, md, low = TASTE[i % 8]; tall = tl[int(rng.integers(0, len(tl)))]; tree = rng.random()
        if .30 < tree < .5 and TT.query(c)[0] > 4: want('plant_travel', c[None], h, rng.random() * 6.2, rng.uniform(.85, 1.15))
        if tree < .30 and TT.query(c)[0] > 6: put('poinciana', c[None], np.array([h]), rng.random() * 6.2, rng.uniform(.75, 1.05))
        for m, rad, nm in ((int(rng.integers(3, 6)), 1.0 + R_[tall] * .5, tall), (int(rng.integers(7, 11)), 1.75 + R_[tall], md[0]), (int(rng.integers(9, 15)), 2.25 + R_[tall] + R_[md[0]], low)): a = np.arange(m) / m * 6.283 + rng.normal(0, .2, m); e = c + np.c_[np.cos(a), np.sin(a)] * (rad * rng.uniform(.85, 1.12, m))[:, None]; want(nm, e, kinds(e, h + .3)[0], a, rng.uniform(.85, 1.12, m))
    print(name, 'groups', len(took))
# the bay's edge: mangroves and sea grapes in thickets, not everywhere (much of it is a wall that people keep clear)
WJ = json.load(open(G + 'water.json')); e = []
for q in WJ['polys']:
    q = np.array(q['ring'] if isinstance(q, dict) else (q[0] if np.ndim(q[0]) == 2 else q), float).reshape(-1, 2); w = np.roll(q, -1, 0) - q; L = np.hypot(*w.T)
    for i in np.flatnonzero(L > .5): u = w[i] / L[i]; n = np.array([u[1], -u[0]]); [e.append((*(q[i] + u * x), *n)) for x in np.arange(rng.random() * 2, L[i], 2.3)]
e = np.array(e); e = e[e[:, 0] < 2350]; found = 0
for sg in (1, -1):
    c = e[:, :2] + e[:, 2:] * sg * 1.5 + rng.normal(0, .35, (len(e), 2)); y, kd = kinds(c, 2.2); h = np.sin(c[:, 0] * .021 + 1) + np.sin(c[:, 1] * .027 + 2) + .7 * np.sin((c[:, 0] + c[:, 1]) * .071); ok = np.isin(kd, (4, 9, 5, 14)) & (h > .35) & (road(c) > 4.5) & clear(c, 5) & (TT.query(c)[0] > 1.6); c, y, h = c[ok], y[ok], h[ok]; keep = []; kt = []
    for i in range(len(c)):
        if all(np.hypot(*(c[i] - c[j])) > 1.9 for j in keep[-12:]): keep.append(i)
    c, y, h = c[keep], y[keep], h[keep]; m = rng.random(len(c)); lo = y < 1.5; k1 = lo & (m < .42); k2 = ~k1 & (m < .8); put('mangrove', c[k1], y[k1] - .1, m[k1] * 60 % 6.2, rng.uniform(.6, 1.05, k1.sum())); put('bush_seagrape', c[k2], y[k2], m[k2] * 60 % 6.2, rng.uniform(.8, 1.3, k2.sum())); found += len(c)
print('shore', found)
settle()
# planted strips along wide pavements, between the kerb and the people: four or five lengths, then a way through
wp, we = N['wp'], N['we'].astype(int); wd = wp[we[:, 1]][:, XZ] - wp[we[:, 0]][:, XZ]; wn = np.maximum(1, (np.hypot(*wd.T) / 1.2).astype(int)); wi = np.repeat(np.arange(len(we)), wn); wt = np.concatenate([(np.arange(n) + .5) / n for n in wn]); ped = cKDTree(wp[we[wi, 0]][:, XZ] + wd[wi] * wt[:, None]); cross = cKDTree(np.concatenate([T['signal'][:, XZ], T['sign_stop'][:, XZ], T['signal_ped'][:, XZ]])); strips = []
for i in range(len(ls) - 1):
    if N['kind'][i] or N['cls'][i] not in (2, 3, 4) or N['right'][i] >= 0: continue
    q = lp[ls[i]:ls[i + 1]]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, XZ], axis=0).T))]
    if s[-1] < 40 or q[0, 1] > 5: continue
    if zones(q[len(q) // 2][XZ][None])[0] not in ('brickell', 'downtown', 'bayfront', 'brickell_key', 'south_beach', 'edgewater', 'south_pointe'): continue
    r = np.random.default_rng(i); at = 14 + r.random() * 6; look = int(hsh(q[0, 0], q[0, 2], 200, 7) * 4)
    while at < s[-1] - 16:
        n = int(r.integers(3, 6))
        for j in range(n):
            t = at + j * 2.0; c = np.array([np.interp(t, s, q[:, k]) for k in range(3)]); d = np.array([np.interp(t + 1.5, s, q[:, k]) - np.interp(t - 1.5, s, q[:, k]) for k in (0, 2)]); d /= max(np.hypot(*d), 1e-6); strips.append((*c, *d, N['width'][i] / 2, look, r.random()))
        at += n * 2.0 + r.uniform(4, 15)
Q = np.array(strips); rt = np.c_[-Q[:, 4], Q[:, 3]]; off = np.full(len(Q), np.nan); WK = (1, 2, 7)
for f in np.arange(.2, 7, .15):   # the kerb: the first pavement beside the lane
    y, kd = kinds(Q[:, [0, 2]] + rt * (Q[:, 5] + f)[:, None], Q[:, 1] + .2); hit = np.isnan(off) & np.isin(kd, WK); off[hit] = f
ok = ~np.isnan(off); ys = []
for a in (.45, 1.0, 1.9, 2.8, 3.7):
    y, kd = kinds(Q[:, [0, 2]] + rt * (Q[:, 5] + np.nan_to_num(off) + a)[:, None], Q[:, 1] + .3); ok &= np.isin(kd, WK); ys.append(y)
c = Q[:, [0, 2]] + rt * (Q[:, 5] + np.nan_to_num(off) + 1.12)[:, None]
for e in (-1.05, 1.05): y, kd = kinds(c + Q[:, 3:5] * e, Q[:, 1] + .3); ok &= np.isin(kd, WK) & (np.abs(y - ys[1]) < .05)
ok &= (road(c) > 1.5) & (cross.query(c)[0] > 13) & (TT.query(c)[0] > 1.55) & (ped.query(c)[0] > 1.35) & clear(c, 2.2); g = c[ok]; print('strips', ok.sum(), 'of', len(ok))
for k in range(4): e = Q[ok][:, 6] == k; put('bed_strip_' + 'abcd'[k], g[e], ys[1][ok][e], np.arctan2(-Q[ok][e][:, 4], Q[ok][e][:, 3]), 1.)
# grass the mower cannot reach: along fences, round posts and trunks
fe = T['fence']; q = []
for r in fe:
    n = int(r[4] / 1.8); o = (np.arange(n) - (n - 1) / 2) * 1.8 + rng.normal(0, .5, n); q.append(np.c_[r[0] + np.cos(r[3]) * o, np.full(n, r[1]), r[2] - np.sin(r[3]) * o])
po = np.concatenate([T[k][:, :3] for k in ('lamp_street', 'sign_stop', 'sign_street', 'bench', 'signal', 'hydrant', 'lamp_deco')] + [X[k][:, :3] for k in ('powerpole', 'sign_tow', 'sign_speed', 'sign_nopark', 'cabinet', 'transformer', 'backflow') if k in X]); po = np.repeat(po, 2, 0); po = po[rng.random(len(po)) < .68]; po[:, XZ] += rng.normal(0, .17, (len(po), 2)); tk = np.concatenate([T[k][:, :3] for k in ('oak', 'palm_royal', 'palm_coconut', 'palm_sabal', 'palm_date')]); tk = tk[np.isin(zones(tk[:, XZ]), CITY)]; tk = np.repeat(tk, 2, 0)[rng.random(len(tk) * 2) < .28]; a = rng.random(len(tk)) * 6.283; tk = tk + np.c_[np.cos(a) * .36, 0 * a, np.sin(a) * .36]; # and at the foot of garden walls, in short stretches
wl = []
for b in np.flatnonzero(B['type'] == 17):
    e = P[S[b]:S[b + 1]]; w = np.roll(e, -1, 0) - e; L = np.hypot(*w.T); r = np.random.default_rng(b + 5)
    for i in np.flatnonzero(L > 2.5):
        u = w[i] / L[i]; n = np.array([u[1], -u[0]]); x = r.random() * 3
        while x < L[i]: wl += [(*(e[i] + u * min(L[i], x + j * .3 + r.normal(0, .06)) + n * r.uniform(.03, .09)), B['base'][b]) for j in range(int(r.integers(1, 4)))]; x += r.uniform(1.6, 6)
wl = np.array(wl)[:, [0, 2, 1]]; q = np.concatenate(q + [po, tk, wl]); y, kd = kinds(q[:, XZ], q[:, 1] + .2); ok = np.isin(kd, GROW) & (np.abs(y - q[:, 1]) < .5) & (bedded.query(q[:, XZ])[0] > 1.2); q, y = q[ok], y[ok]; put('tuft', q[:, XZ], y, 0, rng.integers(7, 14, len(q)) / 10)
# trunks of the map that stand in a lane (the photograph shows the crown, not the foot): the game leaves them out
dl, dr = [], []
for i0, i1, w in zip(ls[:-1], ls[1:], N['width']): c0 = lp[i0:i1]; s0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c0, axis=0), axis=1))]; t0 = np.arange(0, s0[-1], 1.); dl.append(np.stack([np.interp(t0, s0, c0[:, k]) for k in range(3)], 1)); dr += [w / 2] * len(t0)
dl, dr = np.concatenate(dl), np.array(dr); dt = cKDTree(dl[:, XZ])
for k in ('oak', 'fig', 'palm_sabal', 'palm_royal', 'palm_coconut', 'palm_date', 'seagrape'): v = T[k]; d, i = dt.query(v[:, XZ], k=4); g = np.where(np.abs(dl[i][:, :, 1] - v[:, 1:2]) > 3, 99, d - dr[i]).min(1) < .5; put('uprooted', v[g][:, XZ], v[g][:, 1], 0, 1)
print('trunks in lanes', sum(map(len, out['uprooted'])))
# which figs may be banyans: their pillars stand up to 5.6 m from the trunk, so no road, no bicycle lane, no house and no path of the walkers within 6.4 m, and soft ground nearly all round. The others are figs without pillars
fg = T['fig']; q = fg[:, XZ]; y = fg[:, 1]; free = clear(q, 6.4) & (road(q) > 6.4) & (ped.query(q)[0] > 6.); soft_ = np.zeros(len(q)); n = 0
for r in (1.5, 2.5, 3.5, 4.5, 5.5, 6.4):
    for a in np.arange(12) / 12 * 6.283 + r: yy, kd = kinds(q + r * np.array([np.cos(a), np.sin(a)]), y + .3); free &= ~np.isin(kd, (0, 6, 8)) & (np.abs(yy - y) < .4); soft_ += np.isin(kd, GROW); n += 1
free &= soft_ > n * .88; put('banyan', q[free], y[free], 0, 1); print('banyans', free.sum(), 'of', len(q), 'figs')
out = {k: np.concatenate(v).astype('f4') for k, v in out.items()}; out = {k: v[np.lexsort((v[:, 2], np.floor(v[:, 0] / 64)))] for k, v in out.items()}; fn = os.environ.get('PROPS_OUT', ROOT + '/public/biscayne/props/') + 'garden.binz'; bx.write(fn, out, {}); print({k: len(v) for k, v in out.items()}, sum(map(len, out.values())), os.path.getsize(fn) // 1024, 'KB')
