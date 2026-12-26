"""What the map's tables do not have: motorway signs, power lines, parking signs, one-way signs, volleyball, showers, dune grass, bollards, bike stands.  venv python place.py -> public/biscayne/props/extra.binz (same rows as things.binz; `wire` = x0 y0 z0 x1 y1 z1)"""
import sys, os, json, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; import bx
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon; from shapely.strtree import STRtree; import shapely
G = os.environ.get('GEO_OUT', ROOT + '/public/biscayne/geo/'); rng = np.random.default_rng(12); T, _ = bx.read(G + 'things.binz'); N, nm = bx.read(G + 'net.binz'); M = json.load(open(G + 'map.json')); B, _ = bx.read(G + 'buildings.binz')
Z = [(z['id'], Polygon(z['poly']).buffer(0)) for z in M['zones']]; zone = lambda x, z: next((i for i, p in Z if p.contains(Point(x, z))), '')
houses = STRtree([Polygon(B['pts'][a:b]).buffer(0) for a, b in zip(B['start'][:-1], B['start'][1:])]); lp = N['lp']; ls = N['ls'].astype(int); lanes = [lp[a:b] for a, b in zip(ls[:-1], ls[1:])]; allp = np.concatenate(lanes); LT = cKDTree(allp[:, [0, 2]]); lw = np.repeat(N['width'], np.diff(ls)); taken = cKDTree(np.concatenate([v[:, [0, 2]] for k, v in T.items() if len(v) and k not in ('ac_roof', 'yacht', 'boat', 'pool', 'bush')])); out = {}; mine = []
from sample import World; W = World(); WALK = (1, 2, 4, 7, 13)   # the ground's own triangles and what they are
def free(x, z, r=.8, road=.5, house=.5, near=None):
    d, i = LT.query([x, z], k=8)
    if (d < lw[i] / 2 + road).any(): return False
    if taken.query([x, z])[0] < r or any((x - a) ** 2 + (z - b) ** 2 < r * r for a, b in mine[-400:]): return False
    if near is None: return len(houses.query(Point(x, z), predicate='dwithin', distance=house)) == 0
    y, kd, _ = W.at(np.array([x]), np.array([z]), np.array([near]))
    if not np.isfinite(y[0]) or kd[0] in (0, 3, 6, 8, 10) or abs(y[0] - near) > .7: return False   # (not on asphalt, a kerb or water)
    return len(houses.query(Point(x, z), predicate='dwithin', distance=house)) == 0
level = lambda x, z, y: float(np.nan_to_num(W.at(np.array([x]), np.array([z]), np.array([y]))[0][0], nan=y))
def verge(q, d, w, back=.45, r=.7, house=.3, deep=9):
    """the first pavement or grass to the right of a lane, `back` behind the kerb: beyond parked cars, cycle lanes and gutters -> x, y, z"""
    f = np.arange(w / 2 + .3, w / 2 + deep, .1); X, Z_ = q[0] + right(d)[0] * f, q[2] + right(d)[1] * f; y, kd, _ = W.at(X, Z_, np.full(len(f), q[1])); path = np.isfinite(y) & (np.abs(y - q[1]) < .6) & np.isin(kd, WALK); m = int(round(back * 10))
    for n in np.flatnonzero(path):
        if path[n:n + m + 5].all() and n + m + 5 <= len(f): return (X[n + m], y[n + m], Z_[n + m]) if free(X[n + m], Z_[n + m], r=r, road=.35, house=house) else None
def put(k, x, y, z, yaw, sc=1., seed=None): out.setdefault(k, []).append((x, y, z, yaw, sc, rng.random() if seed is None else seed)); mine.append((x, z))
yaw_of = lambda d: np.arctan2(d[0], d[1])
def walk(p, gap, a=12): s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]; q = np.arange(a, s[-1] - 8, gap); return [(np.array([np.interp(t, s, p[:, k]) for k in range(3)]), (lambda u: u / max(np.hypot(*u), 1e-6))(np.array([np.interp(t + 1, s, p[:, k]) - np.interp(t - 1, s, p[:, k]) for k in (0, 2)]))) for t in q]
right = lambda d: np.array([-d[1], d[0]])   # right-hand side of travel (x east, z south)
# motorway signs: the outermost right lane, every 700 m or so
for i, p in enumerate(lanes):
    if N['cls'][i] > 1 or N['kind'][i] or N['right'][i] >= 0: continue
    L = np.hypot(*np.diff(p[:, [0, 2]], axis=0).T).sum()
    if L < 100: continue
    for q, d in walk(p, 90, 60):
        o = next((o for f in (2.2, 3, 3.8, 4.6, 5.6, 7, 8.5) for o in [q[[0, 2]] + right(d) * (N['width'][i] / 2 + f)] if free(*o, r=1.2, road=.8, house=2, near=q[1])), None)
        if o is not None and q[1] < 4.5 and not any((o[0] - r[0]) ** 2 + (o[1] - r[2]) ** 2 < 260 ** 2 for r in out.get('gantry', [])): put('gantry', o[0], level(o[0], o[1], q[1]), o[1], yaw_of(-d), 1, int(rng.integers(0, 4)))
# wooden poles and wires down one side of the older streets
done = set(); wires = []
for i, p in enumerate(lanes):
    if N['kind'][i] or N['cls'][i] not in (3, 4) or N['right'][i] >= 0 or len(p) < 6: continue
    m = p[len(p) // 2]; z = zone(m[0], m[2]); d0 = p[-1][[0, 2]] - p[0][[0, 2]]
    if z not in ('overtown', 'little_havana', 'wynwood', 'edgewater') or not (d0[1] > abs(d0[0]) or d0[0] > abs(d0[1])): continue   # only the lanes going south or east: one side of each street
    last = None
    for q, d in walk(p, 38, 7):
        o = verge(q, d, N['width'][i], back=.3, r=1., house=.6) if q[1] < 5 else None
        if o is None: last = None; continue
        hit = np.array([o[0], o[2]]); ya = yaw_of(d); put('powerpole', hit[0], o[1] - .05, hit[1], ya); cur = (hit, o[1], ya)
        if last and np.hypot(*(hit - last[0])) < 60:
            for x, h, zz in ((-1.1, 10.6, .14), (-.45, 10.6, .14), (.45, 10.6, .14), (1.1, 10.6, .14), (-.4, 8.45, .13), (.4, 8.4, .13), (.0, 7.6, .16)): e = []; [e.extend((c[0] + x * np.cos(y) + zz * np.sin(y), b + h, c[1] - x * np.sin(y) + zz * np.cos(y))) for c, b, y in (last, cur)]; wires.append(e)
        last = cur
# little signs on posts beside ordinary streets
for i, p in enumerate(lanes):
    if N['kind'][i] or N['cls'][i] not in (2, 3, 4) or N['right'][i] >= 0: continue
    z = zone(*p[len(p) // 2][[0, 2]]); L = np.hypot(*np.diff(p[:, [0, 2]], axis=0).T).sum()
    for j, (q, d) in enumerate(walk(p, 58, 16 + 9 * (i % 4))):
        if q[1] > 5: continue
        k = ('sign_tow', 'sign_nopark', 'sign_speed', 'sign_tow')[(i + j) % 4] if z in ('ocean_drive', 'south_beach', 'south_pointe', 'downtown', 'brickell') else ('sign_speed' if (i * 7 + j) % 9 == 0 else None)
        if k == 'sign_speed' and N['speed'][i] > 16: continue
        if not k or rng.random() >= .7: continue
        o = verge(q, d, N['width'][i])
        if o: put(k, *o, yaw_of(-d))
# the beach: nets, showers, warnings, sea oats on the dune
lg = T['lifeguard']
from scipy.interpolate import LinearNDInterpolator
_sand = {}
def sand(x, z, y):  # the real height there, from the ground's own triangles' corners (a towel 5 cm too low is gone)
    k = (int(np.floor(x / 256)), int(np.floor(z / 256)))
    if k not in _sand:
        fn = f'{G}g_{k[0]}_{k[1]}.binz'; q = None
        if os.path.exists(fn):
            g, _ = bx.read(fn); p = np.unique(np.round(np.asarray(g['pos'], float).reshape(-1, 3), 3), axis=0); _, i = np.unique(np.round(p[:, [0, 2]], 1), axis=0, return_index=True); q = LinearNDInterpolator(p[i][:, [0, 2]], p[i][:, 1]) if len(i) > 4 else None
        _sand[k] = q
    v = _sand[k](x - k[0] * 256, z - k[1] * 256) if _sand[k] is not None else np.nan; return float(v) if np.isfinite(v) and abs(float(v) - y) < 3 else y
for n, r in enumerate(lg):
    f = np.array([np.sin(r[3]), np.cos(r[3])]); s = np.array([f[1], -f[0]]); y = r[1]
    for k, a, b, yw in (('swimsign', 3., 9., r[3]), ('volleyball', -26., 22., r[3] + np.pi / 2), ('volleyball', -26., 38., r[3] + np.pi / 2), ('shower', -58., -14., r[3])):
        x, z = r[[0, 2]] + f * a + s * b
        if free(x, z, r=3.5 if k == 'volleyball' else 1, road=6 if k != 'shower' else 1.5): put(k, x, sand(x, z, y), z, yw)
    ew = lambda a, b: r[[0, 2]] + f * a + s * b
    for j in range(430):  # a ragged band behind the sand, in drifts
        x, z = ew(rng.normal(-66, 5.5), rng.uniform(-190, 190))
        if free(x, z, r=.35, road=4, house=3) and np.sin(z * .09) + np.sin(z * .31 + 2) + .6 * np.sin(z * .83) > -.55: put('bush_seaoats', x, sand(x, z, y) - .03, z, 0, rng.uniform(.65, 1.2))
    for b in np.arange(-190, 190, 3.0):  # posts and ropes along the foot of the dune, open where the paths come through
        if abs((b + 190) % 95 - 47) < 4: continue
        x, z = ew(-55.5 + 1.2 * np.sin(b * .03), b)
        if free(x, z, r=.6, road=3, house=2): put('ropefence', x, sand(x, z, y), z, r[3])
    for j in range(95):  # people's camps: thick by the towers and the water, thin toward the dune
        a, b = -rng.gamma(2., 8.) + 6, rng.normal(0, 85); x, z = ew(max(-50, a), b); k = ('beach_a', 'beach_b', 'beach_c', 'beach_c')[int(rng.integers(0, 4))]
        if not free(x, z, r=2.6, road=6, house=2): continue
        h = sand(x, z, y); put(k, x, h, z, r[3] + np.pi + rng.normal(0, .35))
        if rng.random() < .5: put('umbrella', x + 1.7 * np.cos(r[3]), sand(x, z, y), z - 1.7 * np.sin(r[3]), 0)
    for b in (-47, 0, 52, 98):
        x, z = ew(-51, b + 3)
        if free(x, z, r=1.5, road=3, house=2): put('beachbin', x, sand(x, z, y), z, r[3])
# stands for bicycles and rows of bollards near the terraces
for r in T['cafe'][::14]:
    for a in rng.uniform(0, 6.28, 6):
        x, z = r[0] + np.cos(a) * 5, r[2] + np.sin(a) * 5
        if free(x, z, r=1.6, road=.6, house=.8, near=r[1]): put('bikerack', x, level(x, z, r[1]), z, r[3]); break
# sacks on the kerb: beside big bins, and here and there by the street bins of the shopping streets
for r in T['dumpster']:
    for a in rng.uniform(0, 6.28, 8):
        x, z = r[0] + np.cos(a) * 1.9, r[2] + np.sin(a) * 1.9
        if free(x, z, r=1.5, road=.3, house=.4, near=r[1]): put('rubbish', x, level(x, z, r[1]), z, r[3] + rng.normal(0, .3)); break
for r in T['bin']:
    if rng.random() > .10: continue
    for a in rng.uniform(0, 6.28, 6):
        x, z = r[0] + np.cos(a) * 1.25, r[2] + np.sin(a) * 1.25
        if free(x, z, r=1.0, road=.35, house=.4, near=r[1]): put('rubbish', x, level(x, z, r[1]), z, r[3] + rng.normal(0, .5), rng.uniform(.8, 1.05)); break
# one box of switches at every junction with lights
seen = []
for r in T['signal']:
    if any((r[0] - a) ** 2 + (r[2] - b) ** 2 < 45 ** 2 for a, b in seen): continue
    for d_ in (2.2, 3.2, 4.5):
        for a in np.arange(0, 6.28, .5):
            x, z = r[0] + np.cos(a) * d_, r[2] + np.sin(a) * d_
            if free(x, z, r=1.2, road=1.3, house=.7, near=r[1]): put('cabinet', x, level(x, z, r[1]), z, r[3]); seen.append((r[0], r[2])); break
        else: continue
        break
out = {k: np.array(v, 'f4') for k, v in out.items()}; out['wire'] = np.array(wires, 'f4').reshape(-1, 6); bx.write(os.environ.get('PROPS_OUT', ROOT + '/public/biscayne/props/') + 'extra.binz', out, {}); print({k: len(v) for k, v in out.items()}, os.path.getsize(os.environ.get('PROPS_OUT', ROOT + '/public/biscayne/props/') + 'extra.binz') // 1024, 'KB')
