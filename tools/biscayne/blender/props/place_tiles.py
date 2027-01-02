"""The tables of everything that stands about, cut into squares, so that the game fetches and places only what is near.   venv python place_tiles.py     (15 s; after things.py, place.py, plants.py, place2.py, keys.py, wild.py: always the last step)
  geo/things.binz + props/{extra,garden,fore,keys,wild}.binz  ->  props/t/p_<i>_<j>.binz (512 m: what stands in streets and gardens), t_<i>_<j>.binz (1024 m: trees, they are seen from far), w_<i>_<j>.binz (256 m: grass tufts, weeds, dead wood of the Keys), big_<region>.binz (boats, towers of the beach guards, bill boards), lamps_<region>.binz (every lamp: the light of the town is seen from everywhere), port.binz, list.json, and geo/life.binz (what traffic, people and sound want to know).
  In a file: <table> = its rows x y z yaw scale seed, <table>.i = the number each row had in the whole table (what it looks like comes from it), meta.at[<table>] = [[square, first row, rows] ...] in squares of 128 m. Tables that begin with ~ are only there to be asked (what stands just over the border)"""
import math
import sys, os, json, glob; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; import bx, numpy as np
PUB = ROOT + '/public/biscayne/'; OUT = PUB + 'props/t/'; os.makedirs(OUT, exist_ok=True); S = 128; KEYS = 3300   # south of this lies Key Largo, 5 to 8 km from the town
T = {}
for f in [f for f in ('geo/things', 'props/extra', 'props/garden', 'props/fore', 'props/keys', 'props/wild') if os.path.exists(PUB + f + '.binz')]:   # (wild last: the rows before it keep their numbers)
    for k, v in bx.read(PUB + f + '.binz')[0].items(): T[k] = np.concatenate([T[k], v]) if k in T else v
    if f == 'geo/things': OWN = {k: len(v) for k, v in T.items()}; LIFE = {k: T[k] for k in ('parked', 'bench', 'busstop', 'cafe', 'lounger', 'umbrella') if k in T}   # (life/spots.ts, parked.ts, sys/traffic.ts, sys/audio.ts read these and nothing else)
    elif f == 'props/keys': LIFE['parked'] = np.concatenate([LIFE['parked'], bx.read(PUB + f + '.binz')[0]['parked']])   # (the yards and shops of the Keys have cars of their own)
TREES = [k for k in T if k in ('oak', 'fig', 'poinciana', 'mangrove', 'seagrape') or k.startswith(('palm_', 'tree_'))]
NONE = ('uprooted', 'banyan', 'parked', 'pool', 'bush', 'hedge'); PORT = ('container', 'crane', 'cruise_ship'); BIG = ('yacht', 'boat', 'billboard', 'gantry', 'lifeguard', 'crane', 'balustrade'); LAMPS = [k for k in T if k.startswith('lamp_') or k in ('k_lamp', 'k_arm', 'k_pump', 'k_sign_gas', 'k_sign_motel')]
ID = {k: np.arange(len(v)) for k, v in T.items()}
def keep(k, m): T[k], ID[k] = T[k][m], ID[k][m]
# trunks that stand in a lane (plants.py)
up = {(round(x * 4) + a, round(z * 4) + b) for x, z in T['uprooted'][:, [0, 2]].astype(float) for a in (-1, 0, 1) for b in (-1, 0, 1)}
for k in TREES: keep(k, np.array([(round(x * 4), round(z * 4)) not in up for x, z in T[k][:, [0, 2]].astype(float)], bool))
def bridges():
    """no tree grows through a bridge or a ramp: wherever a deck hangs over the ground within the reach of its crown, it is not planted"""
    from sample import World; W = World(); n = 0
    for k in TREES + ['bush_seagrape', 'bush_areca', 'powerpole', 'lamp_street', 'flag'] + [k for k in T if k.startswith(('bush_ham', 'bush_man'))]:
        if k not in T or not len(T[k]): continue
        v = T[k].astype(float); x, y, z, sc = v[:, 0], v[:, 1], v[:, 2], np.where((v[:, 4] > .3) & (v[:, 4] < 3), v[:, 4], 1); palm, thin = k.startswith('palm_'), not (k in TREES); R = (.6 if thin else 4.6 if palm else 6.6) * sc; bad = np.zeros(len(v), bool)
        for r, m in ((0, 1), (.33, 6), (.66, 10), (1, 14)):
            for a in range(m):
                X, Z = x + np.cos(a / m * 6.2832 + r) * R * r, z + np.sin(a / m * 6.2832 + r) * R * r; hi, kd, _ = W.at(X, Z, y + 17); lo, _, _ = W.at(X, Z, y); over = np.isfinite(hi) & (hi > y + 2.4); hang = np.isfinite(lo) & (hi - lo > 2.2); bad |= over & (hang | ((r * R < 3) & np.isin(kd, (0, 8))))
        if bad.any(): print(f'  under or through a deck: {k} {bad.sum()} of {len(v)}', [tuple(np.round(q).astype(int)) for q in v[bad][:3, [0, 2]]]); n += bad.sum(); keep(k, ~bad)
    print('  taken out:', n)
def orchard():
    """the single trees of the map stood about the Keys as in an orchard: a third of them go, the rest close up into groups of two to five, of different heights. By a fixed chance, the same every time; lanes, houses, the lot, signs stay clear"""
    from sample import World; from scipy.spatial import cKDTree; from shapely.geometry import Point, Polygon; from shapely.strtree import STRtree
    W = World(); r = np.random.default_rng(777); N, _ = bx.read(PUB + 'geo/net.binz'); B, _ = bx.read(PUB + 'geo/buildings.binz')
    lp = N['lp'].astype(float); lw = np.repeat(N['width'], np.diff(N['ls'].astype(int))); near = np.flatnonzero(lp[:, 2] > 4000); LT = cKDTree(lp[near][:, [0, 2]]); road = lambda p: float(np.min((lambda d, i: d - lw[near[i]] / 2)(*LT.query(p, k=8))))
    st = B['start'].astype(int); H = [Polygon(B['pts'][st[b]:st[b + 1]]).buffer(0) for b in range(len(B['type'])) if B['pts'][st[b]][1] > 4100]; HT = STRtree(H); house = lambda p: min([H[j].distance(Point(*p)) for j in HT.query(Point(*p), predicate='dwithin', distance=4.)] or [9.])
    LOT = Polygon([(-2951.6, 5760.7), (-2935.4, 5749.1), (-2917.3, 5774.2), (-2933.5, 5785.9)]).buffer(1.5)
    OT = cKDTree(np.concatenate([v[v[:, 2] > 4200][:, [0, 2]] for k, v in T.items() if v.ndim == 2 and v.shape[1] == 6 and (k.startswith(('k_', 'kg_', 'sign_', 'lamp_')) or k in ('powerpole', 'fence', 'parked', 'hydrant', 'flag'))]))
    cones = [(x, z, a) for k, v in T.items() if k.startswith(('kg_', 'k_mm', 'k_sign_', 'sign_')) or k in ('k_croc', 'k_welcome', 'k_dive') for x, y, z, a, *_ in v.astype(float) if z > 4200]; C = []
    for x, z, a in cones: f = -np.array([np.sin(a), np.cos(a)]); o = np.array([x, z]); q = lp[near[LT.query(o)[1]]][[0, 2]]; q = q + f * ((o - q) @ f); C += [(q - f * back, o) for back in (60, 28)]
    A = np.array([c[0] for c in C]); U = np.array([c[1] - c[0] for c in C]); L = np.hypot(*U.T); U = U / np.maximum(L, 1e-6)[:, None]
    def blocks(p): w = p - A; t = (w * U).sum(1); return bool(((t > 6) & (t < L - .5) & (np.abs(w[:, 1] * U[:, 0] - w[:, 0] * U[:, 1]) < 1.6 + .012 * (L - t))).any())
    rows = [(k, i) for k in ('oak', 'fig', 'poinciana', 'seagrape', 'palm_coconut', 'palm_sabal') if k in T for i in np.flatnonzero((T[k][:, 2] > 4200) & (ID[k] < OWN.get(k, 0))) if not LOT.contains(Point(float(T[k][i, 0]), float(T[k][i, 2])))]
    # (fronts.py: no low crown before a shop, a canal home or the marina's boats)
    from fronts import corridors; keys_b = [b for b in range(len(B['type'])) if B['pts'][st[b]][1] > 4300]
    hides = corridors([Polygon(B['pts'][st[b]:st[b + 1]]).buffer(0) for b in keys_b], [int(B['type'][b]) for b in keys_b], lp[near][:, [0, 2]])
    front = np.array([k in ('oak', 'fig', 'poinciana', 'seagrape') and hides((float(T[k][i, 0]), float(T[k][i, 2])), 4.0, trees=True) for k, i in rows])
    gone = front | (r.random(len(rows)) < 1 / 3); kept = [q for q, g in zip(rows, gone) if not g]; P = np.array([T[k][i, [0, 2]] for k, i in kept], float); Y = np.array([T[k][i, 1] for k, i in kept], float); PT = cKDTree(P); free = np.ones(len(kept), bool); new = P.copy(); moved = 0; size = {}
    for s_ in r.permutation(len(kept)):
        if not free[s_]: continue
        n = int(r.integers(2, 6)); d, j = PT.query(P[s_], k=14, distance_upper_bound=10.); g = [int(q) for q in j if q < len(kept) and free[q]][:n]; free[g] = False
        if len(g) < 2: continue
        c = P[g].mean(0); placed = []
        for q in g:
            u = c - P[q]; D = float(np.hypot(*u)); p = P[q]
            for step in (min(3., max(0., D - 1.3)), min(1.6, max(0., D - 1.6))):
                t = P[q] + u / max(D, 1e-6) * step + r.normal(0, .25, 2)
                if any(np.hypot(*(t - o)) < 1.7 for o in placed) or road(t) < min(road(P[q]), 2.6) or house(t) < min(house(P[q]), 1.8) or LOT.contains(Point(*t)) or OT.query(t)[0] < 1.2 or (len(C) and blocks(t) and not blocks(P[q])): continue
                h, kd, _ = W.at(t[:1], t[1:], Y[q:q + 1])
                if not np.isfinite(h[0]) or int(kd[0]) not in (4, 5, 9, 11) or abs(h[0] - Y[q]) > .9 or h[0] < .15: continue
                p = t; Y[q] = h[0] - .02; moved += 1; break
            placed.append(p); new[q] = p
    scale = .6 + .65 * r.random(len(kept))
    for q, (k, i) in enumerate(kept): T[k][i, 0], T[k][i, 1], T[k][i, 2], T[k][i, 4] = new[q, 0], Y[q], new[q, 1], round(scale[q] * 128) / 128
    for k in {k for k, _ in rows}: m = np.ones(len(T[k]), bool); m[[i for (kk, i), g in zip(rows, gone) if g and kk == k]] = False; keep(k, m)
    print(f'  Keys trees: {len(rows)} single ones, {int(front.sum())} from before the fronts, {int(gone.sum())} taken away, {moved} moved into groups')
    # ---- the woods (where eight or more trees stand within 20 m): no even gaps. A field of two sizes says where they are thick; who stands where it is thin goes over to the thick places, 3.5 to 5 m from another, so that crowns touch into patches with ragged rims and clearings between. Tall in the middle, low at the rim; no more trees than before
    rows = [(k, i) for k in ('oak', 'fig', 'poinciana', 'seagrape') if k in T for i in np.flatnonzero((T[k][:, 2] > 4200) & (ID[k] < OWN.get(k, 0)))]
    P = np.array([T[k][i, [0, 2]] for k, i in rows], float); Y = np.array([T[k][i, 1] for k, i in rows], float); PT = cKDTree(P)
    def noise(q, s, seed):
        g = q / s; i = np.floor(g); f = g - i; f = f * f * (3 - 2 * f); h = lambda a, b: np.modf(np.sin(a * 127.1 + b * 311.7 + seed) * 43758.5453)[0] % 1
        return (h(i[..., 0], i[..., 1]) * (1 - f[..., 0]) + h(i[..., 0] + 1, i[..., 1]) * f[..., 0]) * (1 - f[..., 1]) + (h(i[..., 0], i[..., 1] + 1) * (1 - f[..., 0]) + h(i[..., 0] + 1, i[..., 1] + 1) * f[..., 0]) * f[..., 1]
    wood = np.array([len(n) > 8 for n in PT.query_ball_point(P, 20.)]) & np.array([house(p) > 6 and road(p) > 4 for p in P]); d = .62 * noise(P, 70., 1.7) + .38 * noise(P, 22., 9.1); cut = np.quantile(d[wood], .42) if wood.any() else 0
    thick = np.flatnonzero(wood & (d >= cut)); thin = np.flatnonzero(wood & (d < cut)); TT = cKDTree(P[thick]); at = P.copy(); went = 0
    taken = {}; cell = lambda p: (int(p[0] // 4), int(p[1] // 4))
    for q in range(len(P)):
        if not (wood[q] and d[q] < cut): taken.setdefault(cell(at[q]), []).append(q)
    free = lambda t, gap: all(np.hypot(*(t - at[o])) >= gap for a in (-1, 0, 1) for b in (-1, 0, 1) for o in taken.get((cell(t)[0] + a, cell(t)[1] + b), []))
    for q in r.permutation(thin):
        near_ = TT.query_ball_point(P[q], 70.)
        for attempt in range(14):
            if not near_: break
            a = thick[near_[int(r.integers(len(near_)))]]; ang, far = r.uniform(0, 6.283), r.uniform(3.4, 5.0); t = at[a] + far * np.array([math.cos(ang), math.sin(ang)])
            if not free(t, 3.0) or road(t) < 3.2 or house(t) < 3.5 or LOT.contains(Point(*t)) or OT.query(t)[0] < 1.4 or (len(C) and blocks(t)) or hides((float(t[0]), float(t[1])), 4.0, trees=True): continue
            h, kd, _ = W.at(t[:1], t[1:], Y[a:a + 1])
            if not np.isfinite(h[0]) or int(kd[0]) not in (4, 5, 9, 11) or abs(h[0] - Y[a]) > .9 or h[0] < .15: continue
            at[q] = t; Y[q] = h[0] - .02; went += 1; break
        taken.setdefault(cell(at[q]), []).append(q)
    AT = cKDTree(at); n7 = np.array([len(n) - 1 for n in AT.query_ball_point(at, 7.)])
    for q, (k, i) in enumerate(rows):
        if not wood[q]: continue
        s_ = r.uniform(1.0, 1.35) if n7[q] >= 4 else r.uniform(.55, .80) if n7[q] <= 1 else r.uniform(.8, 1.08); T[k][i, 0], T[k][i, 1], T[k][i, 2], T[k][i, 4] = at[q, 0], Y[q], at[q, 1], round(s_ * 128) / 128
    print(f'  Keys woods: {int(wood.sum())} trees, {len(thin)} stood where it is thin, {went} of them moved into the thick')
T = {k: np.array(v) for k, v in T.items()}
if 'noorchard' not in sys.argv: orchard()
EVERY = (T['lamp_street'], ID['lamp_street'])   # (a post that would pierce a deck is not planted, but its light stays: without it the causeways and the port lay dark at night)
if 'nobridge' not in sys.argv: bridges()
def step(v):
    """whole steps of each column: as fine as the numbers are, or 1/2048 m, 1/128, 1/256 (looks are drawn from the place, rounded: with 1/64 m one plant in twenty had another tone)"""
    q = []
    for c, least in zip(v.astype(float).T, (11, 7, 11, 8, 7, 8)): q.append(2. ** -next((k for k in range(least + 1) if np.abs(c * 2 ** k - np.round(c * 2 ** k)).max(initial=0) < 1e-6), least))
    return q
Q = {k: step(v) for k, v in T.items() if v.ndim > 1}; sq = lambda v: (np.floor(v[:, 0] / S).astype(int), np.floor(v[:, 2] / S).astype(int)); COMMON = {}
def write(fn, parts):
    """parts: {table: rows wanted (numbers)}"""
    A, how, at = {}, {}, {}
    for k, ix in sorted(parts.items()):
        if not len(ix): continue
        src = k.lstrip('~'); v = T[src]
        if k[0] == '~': c = np.zeros((len(ix), 6), np.float32); c[:, [0, 2]] = v[ix][:, [0, 2]]; A[k] = c; how[k] = Q[src]; continue
        i, j = sq(v[ix]); o = np.lexsort((ix, j, i)); ix, i, j = ix[o], i[o], j[o]; c = np.flatnonzero(np.r_[True, (np.diff(i) != 0) | (np.diff(j) != 0)]); at[k] = [[int(i[a]), int(j[a]), int(a), int(b - a)] for a, b in zip(c, np.r_[c[1:], len(ix)])]; A[k] = v[ix].astype(np.float32); how[k] = Q[src]; A[k + '.i'] = ID[src][ix].astype(np.int32); how[k + '.i'] = 'delta'
    if A: bx.write(OUT + fn, A, dict(at=at), small=how); return os.path.getsize(OUT + fn)
    return 0
for f in glob.glob(OUT + '*'): os.remove(f)
CTX = {'fig': ('banyan', 3), 'umbrella': ('cafe', 3), 'lamp_street': ('lamp_venetian', 17)}
def cut(names, size, tag):
    L = {}
    for k in names:
        v = T[k]; b = np.floor(v[:, [0, 2]] / size).astype(int); u, inv = np.unique(b, axis=0, return_inverse=True); inv = inv.ravel()
        for n, (i, j) in enumerate(u): L.setdefault((int(i), int(j)), {})[k] = np.flatnonzero(inv == n)
    out = []
    for (i, j), P in sorted(L.items()):
        for k in list(P):
            if k in CTX: c, m = CTX[k]; v = T[c]; P['~' + c] = np.flatnonzero((v[:, 0] > i * size - m) & (v[:, 0] < (i + 1) * size + m) & (v[:, 2] > j * size - m) & (v[:, 2] < (j + 1) * size + m))
        out.append([i, j, write(f'{tag}_{i}_{j}.binz', P)])
    print(tag, len(out), 'files', sum(o[2] for o in out) // 1024, 'KB, largest', max(o[2] for o in out) // 1024); return out
SMALL = [k for k in T if k.startswith(('plant_tall_', 'plant_weed_', 'plant_dead_'))]   # (the Keys' small growth: seen a few dozen metres, so in squares of its own that are fetched late and near)
rest = [k for k in T if k not in TREES and k not in NONE and k not in PORT and k not in BIG and k not in SMALL]; info = dict(s=S, p=cut(rest, 512, 'p'), t=cut(TREES, 1024, 't'), w=cut(SMALL, 256, 'w'), reg={})
for name, side in (('city', lambda v: v[:, 2] < KEYS), ('keys', lambda v: v[:, 2] >= KEYS)):
    B = {k: np.flatnonzero(side(T[k])) for k in BIG if k in T and k != 'crane'}; L = {k: np.flatnonzero(side(T[k])) for k in LAMPS}; L['~lamp_venetian'] = np.flatnonzero(side(T['lamp_venetian'])); print(name, 'big', write(f'big_{name}.binz', B) // 1024, 'KB')
    was = T['lamp_street'], ID['lamp_street']; T['lamp_street'], ID['lamp_street'] = EVERY; L['lamp_street'] = np.flatnonzero(side(EVERY[0])); print(name, 'lamps', write(f'lamps_{name}.binz', L) // 1024, 'KB'); T['lamp_street'], ID['lamp_street'] = was
print('port', write('port.binz', {k: np.arange(len(T[k])) for k in PORT}) // 1024, 'KB'); json.dump(info, open(OUT + 'list.json', 'w'), separators=(',', ':'))
bx.write(PUB + 'geo/life.binz', {k: v.astype(np.float32) for k, v in LIFE.items()}, small={k: step(v) for k, v in LIFE.items()}); print('life', list(LIFE), os.path.getsize(PUB + 'geo/life.binz') // 1024, 'KB; all', sum(os.path.getsize(f) for f in glob.glob(OUT + '*')) // 1024, 'KB')
