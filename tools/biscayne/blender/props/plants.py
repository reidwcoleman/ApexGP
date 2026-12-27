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
tr = np.concatenate([T[k] for k in ('oak', 'palm_royal', 'palm_date', 'palm_sabal')]); p = tr[:, XZ]; zn = zones(p); d = road(p); near = np.array([len(q) for q in TT.query_ball_point(p, 1.35)]); busy = np.isin(zn, ('brickell', 'downtown', 'bayfront', 'brickell_key', 'ocean_drive', 'south_pointe')); ok = np.isin(zn, CITY) & (d > 1.35) & (d < 13) & (near <= 1) & (rng.random(len(p)) < np.where(busy, .72, .38)); q = tr[ok]; g = ring(q[:, XZ], q[:, 1], 1.15, SOFT); q = q[g]; h = hsh(q[:, 0], q[:, 2], 110, 1) * .8 + rng.random(len(q)) * .2; names = ['bed_liriope', 'bed_ixora', 'bed_croton', 'bed_fern', 'bed_mulch', 'bed_liriope']; c = np.minimum((h * 6).astype(int), 5)
for i, n in enumerate(names): e = c == i; put(n, q[e][:, XZ], q[e][:, 1], rng.random(e.sum()) * 6.2, rng.uniform(.88, 1.12, e.sum()))
bedded = cKDTree(q[:, XZ])
# layers of shrubs before the houses: a tall row by the wall, low ones before it. One garden = one taste
P, S = B['pts'], B['start'].astype(int); BACK = ['bush_areca', 'bush_hibiscus', 'plant_bop', 'bush_croton', 'bush_bougain', 'bush_green', 'bush_areca', 'plant_fern']; FRONT = ['bush_liriope', 'bush_ixora', 'bush_liriope', 'plant_fern', 'bush_liriope', 'bush_ixora']; rows = [[], []]
cz = zones(np.array([P[a:b].mean(0) for a, b in zip(S[:-1], S[1:])]))
for b in range(len(S) - 1):
    t = int(B['type'][b])
    if t in (10, 11, 13, 14, 15, 16) or B['base'][b] > 6 or cz[b] not in CITY: continue
    r = np.random.default_rng(int(B['seed'][b]) + b)
    if r.random() > (.8 if t in (0, 1, 6, 7, 9, 12) else .5): continue
    q = P[S[b]:S[b + 1]]; w = np.roll(q, -1, 0) - q; L = np.hypot(*w.T); fr = B['front'][S[b]:S[b + 1]]; back, front = int(r.integers(0, 8)), int(r.integers(0, 6))
    for i in range(len(q)):
        if L[i] < 2.5 or fr[i] < 1: continue
        u = w[i] / L[i]; n = np.array([u[1], -u[0]]); o = r.random()   # (footprints run counter-clockwise seen from above with z south: outside is on this side; the other one is tried by the ground check)
        for x in np.arange(.9 + r.random(), L[i] - .8, 1.55):
            if np.sin(x * .21 + o * 6) < -.72: continue   # gaps
            for k, (off, st) in enumerate(((.75, 0), (1.55, .7))): rows[k].append((*(q[i] + u * (x + st + r.normal(0, .12)) + n * (off + r.normal(0, .07))), B['base'][b], (FRONT if k else BACK)[front if k else back], r.uniform(.75, 1.15)))
for k in (0, 1):
    a = np.array([(x[0], x[1], x[2], x[4]) for x in rows[k]]); nm = np.array([x[3] for x in rows[k]]); y, kd = kinds(a[:, :2], a[:, 2] + .3); ok = np.isin(kd, GROW) & (np.abs(y - a[:, 2]) < 1.2) & clear(a[:, :2], .25) & (road(a[:, :2]) > 1.2) & (TT.query(a[:, :2])[0] > .8); a, nm, y = a[ok], nm[ok], y[ok]
    for n in np.unique(nm): e = nm == n; put(n, a[e][:, :2], y[e], rng.random(e.sum()) * 6.2, a[e][:, 3])
    print('before houses', k, ok.sum(), 'of', len(ok))
# one traveller's palm or a clump of areca at the corner of a villa's garden
v = [(*(P[S[b]:S[b + 1]].mean(0) + np.array([np.cos(a), np.sin(a)]) * r), B['base'][b], a) for b in range(len(S) - 1) if B['type'][b] in (0, 1, 5, 6) and cz[b] in CITY and B['base'][b] < 6 for a in rng.uniform(0, 6.28, 3) for r in (rng.uniform(8, 13),)]; v = np.array(v); y, kd = kinds(v[:, :2], v[:, 2] + .3); ok = np.isin(kd, SOFT) & clear(v[:, :2], 1.7) & (road(v[:, :2]) > 2.5) & (TT.query(v[:, :2])[0] > 2.2); k = rng.random(len(v)) < .45; print('corners', ok.sum())
for n, e in (('plant_travel', ok & k), ('bush_areca', ok & ~k)): put(n, v[e][:, :2], y[e], v[e][:, 3], rng.uniform(.85, 1.2, e.sum()))
# climbers on garden walls
v = []
for b in np.flatnonzero(B['type'] == 17):
    q = P[S[b]:S[b + 1]]; w = np.roll(q, -1, 0) - q; L = np.hypot(*w.T); r = np.random.default_rng(b)
    if r.random() < .55: continue
    for i in np.flatnonzero(L > 3): u = w[i] / L[i]; n = np.array([u[1], -u[0]]); [v.append((*(q[i] + u * x + n * .45), B['base'][b])) for x in np.arange(r.uniform(1, 4), L[i] - 1, r.uniform(3.5, 9))]
if v: v = np.array(v); y, kd = kinds(v[:, :2], v[:, 2] + .3); ok = np.isin(kd, GROW) & (road(v[:, :2]) > 1.4) & (TT.query(v[:, :2])[0] > .9); put('bush_bougain', v[ok][:, :2], y[ok], rng.random(ok.sum()) * 6.2, rng.uniform(.7, 1.05, ok.sum())); print('climbers', ok.sum())
# groups in the parks: a flowering tree or none, tall plants round it, low ones outside
pk = [z for z in Z if z[0] in ('bayfront', 'ocean_drive', 'south_pointe', 'brickell_key', 'star_island', 'macarthur')]
for name, poly in pk:
    x0, z0, x1, z1 = poly.bounds; q = np.c_[rng.uniform(x0, x1, 9000), rng.uniform(z0, z1, 9000)]; q = q[shapely.contains_xy(poly, q[:, 0], q[:, 1])]; y, kd = kinds(q, 3.); ok = np.isin(kd, SOFT) & (road(q) > 5.5) & (TT.query(q)[0] > 2.6) & clear(q, 4); q, y = q[ok], y[ok]; ok = ring(q, y, 2.6, SOFT); q, y = q[ok], y[ok]; took = []
    for c, h in zip(q, y):
        if len(took) >= 46 or any(np.hypot(*(c - t)) < 17 for t in took): continue
        took.append(c); i = int(hsh(c[0], c[1], 90, 4) * 8); tall, low = BACK[i % 8], FRONT[(i * 5 + 1) % 6]; tree = rng.random()
        if .30 < tree < .5 and TT.query(c)[0] > 4: put('plant_travel', c[None], np.array([h]), rng.random() * 6.2, rng.uniform(.85, 1.15))
        if tree < .30 and TT.query(c)[0] > 6: put('poinciana', c[None], np.array([h]), rng.random() * 6.2, rng.uniform(.75, 1.05))
        for m, rad, nm in ((int(rng.integers(3, 6)), 1.05, tall), (int(rng.integers(6, 10)), 2.05, low)): a = np.arange(m) / m * 6.283 + rng.normal(0, .2, m); e = c + np.c_[np.cos(a), np.sin(a)] * (rad * rng.uniform(.85, 1.12, m))[:, None]; put(nm, e, kinds(e, h + .3)[0], a, rng.uniform(.75, 1.15, m))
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
    n = int(r[4] / .85); o = (np.arange(n) - (n - 1) / 2) * .85 + rng.normal(0, .15, n); q.append(np.c_[r[0] + np.cos(r[3]) * o, np.full(n, r[1]), r[2] - np.sin(r[3]) * o])
po = np.concatenate([T[k][:, :3] for k in ('lamp_street', 'sign_stop', 'sign_street', 'bench', 'signal', 'hydrant', 'lamp_deco')] + [X[k][:, :3] for k in ('powerpole', 'sign_tow', 'sign_speed', 'sign_nopark', 'cabinet', 'transformer', 'backflow') if k in X]); po = np.repeat(po, 2, 0); po[:, XZ] += rng.normal(0, .17, (len(po), 2)); tk = np.concatenate([T[k][:, :3] for k in ('oak', 'palm_royal', 'palm_coconut', 'palm_sabal', 'palm_date')]); tk = tk[np.isin(zones(tk[:, XZ]), CITY)]; tk = np.repeat(tk, 2, 0)[rng.random(len(tk) * 2) < .4]; a = rng.random(len(tk)) * 6.283; tk = tk + np.c_[np.cos(a) * .36, 0 * a, np.sin(a) * .36]; q = np.concatenate(q + [po, tk]); y, kd = kinds(q[:, XZ], q[:, 1] + .2); ok = np.isin(kd, GROW) & (np.abs(y - q[:, 1]) < .5) & (bedded.query(q[:, XZ])[0] > 1.2); q, y = q[ok], y[ok]; put('tuft', q[:, XZ], y, 0, rng.integers(7, 14, len(q)) / 10)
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
