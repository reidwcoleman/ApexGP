"""What people have put before their doors: seats, planters and bicycle stands on the forecourts of towers and squares, carts beside houses, cartons and crates behind shops.  venv python place2.py -> public/biscayne/props/fore.binz (rows as in things.binz)
 Runs after place.py and plants.py and keeps clear of all they put down, of lanes, of houses and of the lines people walk along. Run it again after a new build of the map or of extra.binz (20 s)"""
import sys, os, json, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; import bx
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon; from shapely.strtree import STRtree; import shapely
from sample import World
P_ = ROOT + '/public/biscayne/'; rng = np.random.default_rng(77); T, _ = bx.read(P_ + 'geo/things.binz'); X, _ = bx.read(P_ + 'props/extra.binz'); N, nm = bx.read(P_ + 'geo/net.binz'); B, _ = bx.read(P_ + 'geo/buildings.binz'); M = json.load(open(P_ + 'geo/map.json')); W = World()
GD = {}
if os.path.exists(P_ + 'props/garden.binz'): GD, _ = bx.read(P_ + 'props/garden.binz')
Z = [(z['id'], Polygon(z['poly']).buffer(0)) for z in M['zones']]; zone = lambda x, z: next((i for i, p in Z if p.contains(Point(x, z))), '')
houses = STRtree([Polygon(B['pts'][a:b]).buffer(0) for a, b in zip(B['start'][:-1], B['start'][1:])]); ls = N['ls'].astype(int); lp = N['lp']; LT = cKDTree(lp[:, [0, 2]]); lw = np.repeat(N['width'], np.diff(ls)); ld = np.gradient(lp[:, [0, 2]].astype(float), axis=0); ld /= np.maximum(np.hypot(*ld.T), 1e-6)[:, None]
walks = STRtree(shapely.linestrings(np.stack([N['wp'][N['we'][:, 0]][:, [0, 2]], N['wp'][N['we'][:, 1]][:, [0, 2]]], 1))); starts = cKDTree(np.array([(p['x'], p['z']) for p in M['places']]))
taken = cKDTree(np.concatenate([v[:, [0, 2]] for t in (T, X, GD) for k, v in t.items() if len(v) and v.shape[1] == 6 and k not in ('ac_roof', 'yacht', 'boat', 'pool', 'wire', 'container', 'uprooted', 'banyan', 'tuft')])); out = {}; mine = {}
def near_mine(x, z, r): i, j, n = int(x // 4), int(z // 4), int(r // 4) + 1; return any((x - a) ** 2 + (z - b) ** 2 < r * r for u in range(i - n, i + n + 1) for v in range(j - n, j + n + 1) for a, b in mine.get((u, v), ()))
PAVED = (1, 2, 7, 13)
def free(x, z, y, r=.8, road=1.4, house=.7, walk=1.0, own=None, kinds=PAVED):
    d, i = LT.query([x, z], k=8)
    if (d < lw[i] / 2 + road).any() or taken.query([x, z])[0] < r or near_mine(x, z, r if own is None else own) or starts.query([x, z])[0] < 5: return None
    a = np.array([0, r * .8, -r * .8, 0, 0]); h, k, _ = W.at(x + a, z + a[[0, 3, 4, 1, 2]], np.full(5, y))
    if not np.isfinite(h).all() or not np.isin(k, kinds).all() or np.abs(h - h[0]).max() > .07 or abs(h[0] - y) > .7: return None
    if len(houses.query(Point(x, z), predicate='dwithin', distance=house)) or (walk and len(walks.query(Point(x, z), predicate='dwithin', distance=walk))): return None
    return float(h[0])
def put(k, x, y, z, yaw, sc=1., seed=None): out.setdefault(k, []).append((x, y, z, yaw, sc, rng.random() if seed is None else seed)); mine.setdefault((int(x // 4), int(z // 4)), []).append((x, z))
def group(items, x, z, y, a, **kw):
    """a set of things in its own axes (s along, f across): all or most of them must have room"""
    c, s = np.cos(a), np.sin(a); ok = []
    for k, u, v, t, r in items: X_, Z_ = x + u * c + v * s, z - u * s + v * c; h = free(X_, Z_, y, r=r, own=.9, **kw); ok.append(None if h is None else (k, X_, h, Z_, a + t))
    if sum(o is not None for o in ok) < max(1, len(items) * .75): return False
    [put(*o) for o in ok if o]; return True
def stand(x, z, y, a, m):
    """hoops for bicycles, .85 m apart: one row for the whole stand, its scale = how many"""
    c, s = np.cos(a), np.sin(a); hs = [free(x + (j - (m - 1) / 2) * .85 * c, z - (j - (m - 1) / 2) * .85 * s, y, r=.45, own=1.4) for j in range(m)]
    if any(h is None for h in hs): return False
    put('hoop', x, float(np.mean(hs)), z, a, m)
    for e in (-.3, .3): q = (x + e * c * m, z - e * s * m); mine.setdefault((int(q[0] // 4), int(q[1] // 4)), []).append(q)
    return True
R = lambda s: float(rng.normal(0, s)); Q = np.pi / 2
# --- open paving: from every house wall that looks at a street, and over the squares, one grid point in turn
cand = []
for ix, iz in M['tiles']:
    g = np.arange(0, 256, 4.) + 2; gx, gz = np.meshgrid(ix * 256 + g, iz * 256 + g); p = np.c_[gx.ravel(), gz.ravel()] + rng.uniform(-1.6, 1.6, (gx.size, 2)); d, i = LT.query(p); k = (d < 34) & (d > 3.2); p, i = p[k], i[k]
    if not len(p): continue
    y0 = lp[i, 1]; h, kd, _ = W.at(p[:, 0], p[:, 1], y0); k = np.isfinite(h) & np.isin(kd, PAVED) & (np.abs(h - y0) < .8); cand.append(np.c_[p[k], h[k], i[k]])
cand = np.concatenate(cand); rng.shuffle(cand); gap = np.minimum(taken.query(cand[:, :2])[0], 9); cand = cand[gap > 2.5]; print('open places', len(cand)); n = 0
WANT = {'brickell': 1, 'downtown': 1, 'bayfront': .8, 'brickell_key': .9, 'edgewater': .7, 'south_pointe': .7, 'south_beach': .55, 'ocean_drive': .35, 'wynwood': .55, 'little_havana': .6, 'overtown': .35, 'sunset_isles': 0, 'star_island': 0, 'palm_island': 0, 'venetian': 0, 'port': 0, 'macarthur': 0}
for x, z, y, i in cand:
    zn = zone(x, z)
    if rng.random() > WANT.get(zn, .4) or near_mine(x, z, 13.5 + 8 * (np.sin(x * .021) * np.sin(z * .017 + 1) + 1)): continue
    a = np.arctan2(*ld[int(i)]) + Q; posh = zn in ('brickell', 'downtown', 'bayfront', 'brickell_key', 'edgewater', 'south_pointe'); v = rng.random(); st = int(np.floor(x / 90) * 7 + np.floor(z / 90) * 13) % 4; bench = ('bench_d', 'bench_c', 'bench_d', 'bench_c')[st]; pl = ('planter_long', 'planter_steel', 'planter_dark', 'planter_bowl')[(st * 3 + 1) % 4]; w = {'planter_long': 2.9, 'planter_steel': 2.0, 'planter_dark': 1.7, 'planter_bowl': 2.6}[pl]
    # (one square, one sort of planter and one sort of seat: whoever planned it bought them together)
    if v < .30: ok = group([(pl, (j - 1) * w + R(.05), R(.05), R(.03), .75) for j in range(int(rng.integers(2, 4)))], x, z, y, a)
    elif v < .55: ok = group([(bench, -1.3, 0, R(.05), .8), (pl, 1.2 if w < 2 else 1.7, .1, R(.03), .75), ('bin_b', -3.0, -.1, R(.04), .6)][:int(rng.integers(2, 4))], x, z, y, a)
    elif v < .68: ok = group([(bench, 0, -1.35, R(.05), .8), (bench, .15 + R(.1), 1.35, np.pi + R(.05), .8), (pl, w / 2 + 1.6, 0, Q + R(.03), .75)], x, z, y, a)
    elif v < .86: ok = stand(x, z, y, a, int(rng.integers(3, 7)))
    else: ok = group([(pl, 0, 0, R(.05), .75), (bench, w / 2 + 1.35, .1, R(.05), .8)], x, z, y, a)
    n += ok
print('groups', n)
# --- carts beside houses, cartons and crates at the side and back walls of shops
for b in range(len(B['type'])):
    t = int(B['type'][b]); home = t in (3, 5, 6, 1); shop = t in (4, 0, 2, 11, 10); s0, s1 = int(B['start'][b]), int(B['start'][b + 1])
    if B['base'][b] > 5 or not (home or shop) or rng.random() > (.4 if home else .5): continue
    e = [(w, B['pts'][w].astype(float), B['pts'][w + 1 if w + 1 < s1 else s0].astype(float)) for w in range(s0, s1)]; e = [q for q in e if np.hypot(*(q[2] - q[1])) > 2.6 and B['gap'][q[0]] > 2.2 and (B['front'][q[0]] < 3 if home else B['front'][q[0]] == 1)]
    if not e: continue
    w, p, q = e[int(rng.integers(len(e)))]; L = np.hypot(*(q - p)); u = (q - p) / L; nn = np.array([-u[1], u[0]]); y0 = float(B['base'][b]); ya = np.arctan2(*nn); s = L * rng.choice([.14, .86]) if home else L * rng.uniform(.2, .8); col = np.floor(rng.random() * 3)
    if home:
        for j in range(int(rng.choice([1, 2, 2, 3]))):
            x, z = p + u * (s + (j - .5) * .74) + nn * (.5 + abs(R(.05))); h = free(x, z, y0, r=.55, road=.9, house=.28, walk=.6, own=.55, kinds=PAVED + (4, 9))
            if h is not None: put('cart', x, h, z, ya + R(.09) + (rng.uniform(-.7, .7) if rng.random() < .15 else 0), 1, (col + rng.random() * .9) / 3 if j == 0 else ((col + j) % 3 + .4) / 3)
    else:
        for j, k in enumerate(rng.permutation(['cartons', 'crates', 'cart', 'cart'])[:int(rng.integers(1, 4))]):
            x, z = p + u * (s + (j - 1) * 1.15) + nn * .52; h = free(x, z, y0, r=.6, road=.9, house=.24, walk=.6, own=.7)
            if h is not None: put(k, x, h, z, ya + R(.1), 1, .9 if k == 'cart' else None)
# --- along the bay: ladders, rubber strips and mooring piles, thick before villas, thin before parks
sea = bx.read(P_ + 'ground/lines.binz')[0]['sea'].astype(float); boats = cKDTree(np.concatenate([T[k][:, [0, 2]] for k in ('yacht', 'boat')]))
for w in sea:
    p, q, top = w[:2], w[2:4], w[5]; L = np.hypot(*(q - p))
    if L < 7 or not .5 < top < 2.6: continue
    u = (q - p) / L; n = np.array([u[1], -u[0]]); m = (p + q) / 2
    if np.isfinite(W.at(np.array([m[0] + n[0] * 3]), np.array([m[1] + n[1] * 3]), np.array([1.]))[0][0]): n = -n
    if np.isfinite(W.at(np.array([m[0] + n[0] * 3]), np.array([m[1] + n[1] * 3]), np.array([1.]))[0][0]): continue
    ya = np.arctan2(*n); s = rng.uniform(3, 14)
    while s < L - 2:
        o = p + u * s; v = rng.random(); land = W.at(np.array([o[0] - n[0] * .5]), np.array([o[1] - n[1] * .5]), np.array([top]))[0][0]; y = float(land) if np.isfinite(land) and abs(land - top) < .5 else top
        if LT.query(o)[0] < 5: s += 20; continue
        if v < .34: put("ladder", o[0], y, o[1], ya)
        elif v < .46:
            for e in (0, 1.9): put("fender", o[0] + u[0] * e, y, o[1] + u[1] * e, ya)
        else:
            for e in np.arange(int(rng.integers(2, 5))) * 4.6:
                a = o + u * (e + R(.25)) + n * (3.4 + R(.2))
                if s + e < L - 1 and LT.query(a)[0] > 9 and not np.isfinite(W.at(a[0] + np.array([0, .8, -.8, 0, 0]), a[1] + np.array([0, 0, 0, .8, -.8]), np.full(5, 4.))[0]).any() and boats.query(a)[0] > 3.2 and taken.query(a)[0] > 1.5: put('pile', a[0], rng.uniform(-.15, .2), a[1], rng.random() * 6.28)
        s += rng.uniform(20, 52)
GRAIN = np.array([32, 128, 32, 64, 8, 32.])   # steps that are whole in binary: the file is half as large
def tidy(k, v): v = np.array(v); G_ = GRAIN * (1 if k in ('ladder', 'fender', 'cart') else np.array([.5, .5, .5, .5, 1, .5])); v = np.round(v[np.lexsort((v[:, 2], v[:, 0] // 64))] * G_) / G_; v[:, 5] = np.minimum(v[:, 5], 31 / 32); return v.astype('f4')
o = {str(k): tidy(k, v) for k, v in out.items()}; bx.write(os.environ.get('PROPS_OUT', P_ + 'props/') + 'fore.binz', o, {}); print({k: len(v) for k, v in o.items()}, os.path.getsize(os.environ.get('PROPS_OUT', P_ + 'props/') + 'fore.binz') // 1024, 'KB')
