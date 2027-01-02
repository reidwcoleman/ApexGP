"""What the map's tables do not have: motorway signs, power lines, parking signs, one-way signs, volleyball, showers, dune grass, bollards, bike stands.  venv python place.py -> public/biscayne/props/extra.binz (same rows as things.binz; `wire` = x0 y0 z0 x1 y1 z1)"""
import sys, os, json, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; import bx
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon; from shapely.strtree import STRtree; import shapely
G = os.environ.get('GEO_OUT', ROOT + '/public/biscayne/geo/'); rng = np.random.default_rng(12); T, _ = bx.read(G + 'things.binz'); N, nm = bx.read(G + 'net.binz'); M = json.load(open(G + 'map.json')); B, _ = bx.read(G + 'buildings.binz')
Z = [(z['id'], Polygon(z['poly']).buffer(0)) for z in M['zones']]; zone = lambda x, z: next((i for i, p in Z if p.contains(Point(x, z))), '')
houses = STRtree([Polygon(B['pts'][a:b]).buffer(0) for a, b in zip(B['start'][:-1], B['start'][1:])]); lp = N['lp']; ls = N['ls'].astype(int); lanes = [lp[a:b] for a, b in zip(ls[:-1], ls[1:])]; allp = np.concatenate(lanes); LT = cKDTree(allp[:, [0, 2]]); lw = np.repeat(N['width'], np.diff(ls)); taken = cKDTree(np.concatenate([v[:, [0, 2]] for k, v in T.items() if len(v) and k not in ('ac_roof', 'yacht', 'boat', 'pool', 'bush')])); out = {}
class Mine(dict):   # everything put down so far, by squares of 4 m
    def append(s, p): s.setdefault((int(p[0] // 4), int(p[1] // 4)), []).append(p)
    def near(s, x, z, r): i, j, n = int(x // 4), int(z // 4), int(r // 4) + 1; return any((x - a) ** 2 + (z - b) ** 2 < r * r for u in range(i - n, i + n + 1) for v in range(j - n, j + n + 1) for a, b in s.get((u, v), ()))
mine = Mine()
from sample import World; W = World(); WALK = (1, 2, 4, 7, 13, 9)   # (9: the coral shoulders of the Keys, and soil)   # the ground's own triangles and what they are
def free(x, z, r=.8, road=.5, house=.5, near=None):
    d, i = LT.query([x, z], k=8)
    if (d < lw[i] / 2 + road).any(): return False
    if taken.query([x, z])[0] < r or mine.near(x, z, r): return False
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
    m = p[len(p) // 2]; keys = m[2] > 4300          # (in the Keys along the highway too: a line of poles on one side of it all the way)
    if N['kind'][i] or N['cls'][i] not in ((0, 1, 2, 3, 4) if keys else (3, 4)) or N['right'][i] >= 0 or len(p) < 6: continue
    z = zone(m[0], m[2]); d0 = p[-1][[0, 2]] - p[0][[0, 2]]
    if keys and d0[0] + .3 * d0[1] <= 0: continue
    if not keys and (z not in ('overtown', 'little_havana', 'wynwood', 'edgewater') or not (d0[1] > abs(d0[0]) or d0[0] > abs(d0[1]))): continue   # only the lanes going south or east: one side of each street
    last = None
    for q, d in walk(p, 38, 7):
        o = verge(q, d, N['width'][i], back=.3, r=1., house=.6) if q[1] < 5 else None
        if o is None: last = None; continue
        hit = np.array([o[0], o[2]]); ya = yaw_of(d); put('powerpole', hit[0], o[1] - .05, hit[1], ya); cur = (hit, o[1], ya)
        if last and np.hypot(*(hit - last[0])) < 60:
            for x, h, zz in ((-1.1, 10.6, .14), (-.45, 10.6, .14), (.45, 10.6, .14), (1.1, 10.6, .14), (-.4, 8.45, .13), (.4, 8.4, .13), (.0, 7.6, .16)): e = []; [e.extend((c[0] + x * np.cos(y) + zz * np.sin(y), b + h, c[1] - x * np.sin(y) + zz * np.cos(y))) for c, b, y in (last, cur)]; wires.append(e)
        last = cur
# the end of the road in the Keys: the old bridge is closed for works (docs/biscayne/KEYS.md: from the turning place at `stub`, the way it goes)
stub, su = np.array([-3472., 6492.1]), np.array([-.7099, .7043])
if M['bounds'][3] > 6600:
    sr = np.array([-su[1], su[0]]); sy = level(*(stub + su * 12), 3.)
    for k_, s_, e_, turn in [('barrier', 9, e, .06 * i) for i, e in enumerate((-4.6, -1.7, 1.2, 4.1))] + [('drum', 6.6, e, 0) for e in (-5.8, -3.1, -.4, 2.3, 5.)] + [('cone_tall', 4.6, e, 0) for e in (-5.2, -2.6, 0, 2.6)] + [('sideclosed', 7.6, 5.9, 0), ('pallet', 15, -3.6, .4), ('pallet', 16.6, -3.2, 1.2), ('drum', 14, 3.8, 0), ('barrier', 24, -2, .1), ('barrier', 24.2, 1.6, -.08)]:
        q_ = stub + su * s_ + sr * e_; put(k_, q_[0], level(*q_, sy), q_[1], yaw_of(-su) + turn, 1, .37)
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
# ---- Dec 26: what photographs of these streets are full of (models: street2.py)
CITY = ('ocean_drive', 'south_beach', 'south_pointe', 'downtown', 'brickell', 'bayfront', 'wynwood', 'edgewater', 'brickell_key'); BEACH = ('ocean_drive', 'south_beach', 'south_pointe')
green = []   # the paint of the bicycle lanes
for ix, iz in M['tiles']:
    g, _ = bx.read(f'{G}g_{ix}_{iz}.binz')
    if 'midx' not in g or not len(g['midx']): continue
    t = np.asarray(g['midx']).reshape(-1, 3); t = t[np.asarray(g['mcol'])[t[:, 0]] == 2]; p = np.asarray(g['mpos'], float).reshape(-1, 3)[:, [0, 2]] + (ix * 256, iz * 256); a = p[t]; a = a[np.abs((a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0])) > .002]; green.append(a)
GT = STRtree(shapely.polygons(np.concatenate([np.concatenate(green), np.concatenate(green)[:, :1]], 1))); is_green = lambda x, z: len(GT.query(Point(x, z), predicate='intersects')) > 0
wm = (N['we'][N['wk'] == 1]); cross_ = (N['wp'][wm[:, 0]] + N['wp'][wm[:, 1]]) / 2; clights = N['wsig'][N['wk'] == 1] >= 0; CT = cKDTree(cross_[:, [0, 2]])
quiet = lambda x, z, r: CT.query([x, z])[0] > r
# cones of the city, or ribbed rubber backs, on the line between the cars and the bicycles
for i, p in enumerate(lanes):
    if N['kind'][i] or N['cls'][i] > 4: continue
    k = 0
    for q, d in walk(p, 1.55, 6):
        for s in (1, -1):
            if q[1] > 4: continue
            o = q[[0, 2]] + right(d) * s * (N['width'][i] / 2 + .34); k += 1; b = np.floor((q[0] * .3 + q[2]) / 74) % 5; tall = b in (0, 1, 3) and zone(*o) == 'ocean_drive'
            if b == 4 or k % (14 if tall else 4) or not is_green(*o) or not is_green(*(o + right(d) * s * .5)) or not quiet(*o, 5) or not free(*o, r=1.0, road=.12, house=1): continue
            put('cone_tall' if tall else 'armadillo', o[0] + (rng.normal() * .06 if tall else 0), level(o[0], o[1], q[1]), o[1], rng.random() * 6.28 if tall else yaw_of(d) + np.pi / 2)
# crossings without lights: the paddle on the middle line, the yellow sign and "stop here" at the kerb
for c, lit in zip(cross_, clights):
    if lit or zone(c[0], c[2]) not in CITY: continue
    for j in LT.query_ball_point([c[0], c[2]], 5.5):
        i = int(np.searchsorted(ls, j, side='right') - 1); p = lanes[i]
        if N['kind'][i] or N['cls'][i] not in (2, 3, 4) or N['right'][i] >= 0 or (i, round(float(c[0]))) in done: continue
        done.add((i, round(float(c[0])))); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]; t = s[np.argmin(np.hypot(p[:, 0] - c[0], p[:, 2] - c[2]))] - 5.2
        if t < 3 or t > s[-1] - 2: continue
        q = np.array([np.interp(t, s, p[:, k]) for k in range(3)]); d = np.array([np.interp(t + 1, s, p[:, k]) - np.interp(t - 1, s, p[:, k]) for k in (0, 2)]); d = d / max(np.hypot(*d), 1e-6); w = N['width'][i]
        o = verge(q, d, w)
        if o and rng.random() < .75: put('sign_pedx' if rng.random() < .6 else 'sign_stophere', *o, yaw_of(-d))
        m_ = q[[0, 2]] - right(d) * (w / 2 + .16)
        if N['left'][i] < 0 and rng.random() < .55 and free(*m_, r=1.2, road=.03, house=1) and abs(level(m_[0], m_[1], q[1]) - q[1]) < .2: put('paddle', m_[0], level(m_[0], m_[1], q[1]), m_[1], yaw_of(d))
# boards before the restaurants, desks of the valets
for n, r in enumerate(T['cafe']):
    if n % 5 != 2: continue
    for a in rng.uniform(0, 6.28, 10):
        x, z = r[0] + np.cos(a) * 2.9, r[2] + np.sin(a) * 2.9
        if free(x, z, r=1.25, road=1.1, house=.7, near=r[1]): d, j = LT.query([x, z]); put(f'board_{int(rng.integers(0, 3))}', x, level(x, z, r[1]), z, r[3] + np.pi / 2 + rng.normal(0, .35)); break
for i, p in enumerate(lanes):
    if N['kind'][i] or N['cls'][i] not in (2, 3, 4) or N['right'][i] >= 0: continue
    z = zone(*p[len(p) // 2][[0, 2]])
    if z in ('ocean_drive', 'south_beach', 'brickell', 'south_pointe', 'downtown'):
        for q, d in walk(p, 150, 20 + 13 * (i % 7)):
            o = verge(q, d, N['width'][i], back=.75, r=1.7, house=1.2) if q[1] < 5 else None
            if o and rng.random() < .5: put('valet', *o, yaw_of(-right(d)) + rng.normal(0, .15)); [put('cone_tall', o[0] + d[0] * s, o[1], o[2] + d[1] * s, 0) for s in (-1.5,) if free(o[0] + d[0] * s, o[2] + d[1] * s, r=.8, road=.3, near=o[1])]
    # bicycles to hire: a row of docks across the kerb
    if z in CITY and i % 9 == 4:
        for q, d in walk(p, 420, 30):
            o = verge(q, d, N['width'][i], back=1.25, r=.5, house=1.5) if q[1] < 5 else None
            if not o: continue
            P_ = [np.array([o[0], o[2]]) + d * (k * .76) for k in range(9)]
            if not all(free(*a, r=1.1 if k else 1.4, road=1.2, house=1.4, near=o[1]) for k, a in enumerate(P_[1:-1])) or not all(np.isin(W.at(np.array([a[0] + right(d)[0] * e]), np.array([a[1] + right(d)[1] * e]), np.array([o[1]]))[1][0], WALK) for a in P_ for e in (-.95, .95)): continue
            [put('dockkiosk' if k == 0 else 'dockbike' if rng.random() < .62 else 'dockempty', a[0], level(a[0], a[1], o[1]), a[1], yaw_of(-right(d))) for k, a in enumerate(P_)]; break
# scooters: a few in a row near benches, stands and corners, some fallen over
for k_, share in (('bench', .16), ('bin', .055), ('newsbox', .14)):
    for r in T[k_]:
        if rng.random() > share or zone(r[0], r[2]) not in CITY: continue
        n = int(rng.integers(1, 5)); a = r[3] + rng.normal(0, .2)
        for j in range(n):
            x, z = r[0] + np.cos(a) * (1.7 + j * .56), r[2] - np.sin(a) * (1.7 + j * .56)
            if free(x, z, r=.45, road=.7, house=.5, near=r[1]) and taken.query([x, z])[0] > 1.3: put('escooter_down' if rng.random() < .16 else 'escooter', x, level(x, z, r[1]), z, a + rng.normal(0, .16) + (rng.uniform(-1, 1) if rng.random() < .2 else 0), 1, np.floor(a * 7) % 1.)
# flags of the bus and the trolley beside the shelters
for r in T['busstop']:
    e, f = np.array([np.cos(r[3]), -np.sin(r[3])]), np.array([np.sin(r[3]), np.cos(r[3])])
    for k_, s in (('busflag', 3.0), ('trolley', 3.9)):
        for sg in (1, -1):
            x, z = r[[0, 2]] + e * s * sg + f * .55
            if (k_ == 'busflag' or (zone(x, z) in BEACH and rng.random() < .6)) and free(x, z, r=.7, road=.3, house=.5, near=r[1]): put(k_, x, level(x, z, r[1]), z, r[3] + np.pi / 2); break
# pipes and boxes before the houses; fences and pallets round the building sites
for b in range(len(B['type'])):
    t = int(B['type'][b]); s0, s1 = int(B['start'][b]), int(B['start'][b + 1])
    if t in (13, 14, 15, 17): continue
    if t != 16 and rng.random() > .34: continue
    for w in range(s0, s1):
        p, q = B['pts'][w].astype(float), B['pts'][w + 1 if w + 1 < s1 else s0].astype(float); L = np.hypot(*(q - p))
        if B['front'][w] < 2 or L < 5: continue
        u = (q - p) / L; n = np.array([u[1], -u[0]])
        if houses.query(Point(*((p + q) / 2 + n * .3)), predicate='within').size: n = -n
        ya = np.arctan2(n[0], n[1]); y0 = float(B['base'][b])
        if t == 16:
            for s in np.arange(1.6, L - 1.4, 3.02):
                x, z = p + u * s + n * 1.7
                if free(x, z, r=.9, road=.5, house=.3, near=y0): put('sitefence', x, level(x, z, y0), z, ya)
            continue
        s = L * rng.choice([.12, .88]); x, z = p + u * s + n * .62; kd = W.at(np.array([x]), np.array([z]), np.array([y0]))[1][0]
        if free(x, z, r=1.3, road=1.2, house=.35, near=y0): put('transformer' if kd == 4 and rng.random() < .3 else 'backflow', *( (x, level(x, z, y0), z) if kd != 4 else (x + n[0] * .5, level(x + n[0] * .5, z + n[1] * .5, y0), z + n[1] * .5)), ya); break
# works on the pavement: drums, a board, a pallet
for i, p in enumerate(lanes):
    if N['kind'][i] or N['cls'][i] not in (2, 3, 4) or N['right'][i] >= 0 or i % 11 != 5: continue
    if zone(*p[len(p) // 2][[0, 2]]) not in CITY: continue
    for q, d in walk(p, 900, 34):
        o = verge(q, d, N['width'][i], back=.55, r=1.2, house=1.4) if q[1] < 5 else None
        if not o: continue
        for k_, s, e in (('sideclosed', 0, 0), ('drum', 2.4, 0), ('drum', 4.4, .1), ('drum', 6.6, 0), ('pallet', 3.6, 1.25), ('barrier', 8.6, .2), ('sitefence', 5.6, 1.5)):
            x, z = np.array([o[0], o[2]]) + d * s + right(d) * e
            if free(x, z, r=.75, road=.3, house=.6, near=o[1]): put(k_, x, level(x, z, o[1]), z, yaw_of(-d) if k_ != 'sitefence' else yaw_of(-right(d)))
        break
# vans that sell food: on squares and wide paving, serving side to the open
n_ = 0
for z_id, want in (('wynwood', 6), ('bayfront', 3), ('downtown', 3), ('south_pointe', 1), ('edgewater', 2), ('brickell', 2)):
    for poly in [q for i, q in Z if i == z_id]:
        x0, z0, x1, z1 = poly.bounds; got = 0
        for _ in range(4000):
            if got >= want: break
            x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
            if not poly.contains(Point(x, z)): continue
            y, kd, _ = W.at(np.array([x]), np.array([z]), np.array([2.]))
            if not np.isfinite(y[0]) or kd[0] not in (1, 2, 7, 13) or not free(x, z, r=4.2, road=1.6, house=4.4): continue
            d, j = LT.query([x, z], k=1)
            if d > 16: continue
            i = int(np.searchsorted(ls, j, side='right') - 1); q = lanes[i]; k = min(j - ls[i], len(q) - 2); dv = q[k + 1][[0, 2]] - q[k][[0, 2]]; ya = np.arctan2(dv[0], dv[1]); c, s = np.cos(ya), np.sin(ya); g = [(a * c + b * s, -a * s + b * c) for a in (-1.5, 0, 1.5, 2.6) for b in (-3.6, 0, 3.6)]; Y, K_, _ = W.at(np.array([x + a for a, _ in g]), np.array([z + b for _, b in g]), np.full(len(g), y[0]))
            if np.isin(K_, (1, 2, 7, 13)).all() and np.abs(Y - y[0]).max() < .12: put('foodtruck', x, float(y[0]), z, ya); [put('board_0', x + 2.4 * c + 2.8 * s, float(y[0]), z - 2.4 * s + 2.8 * c, ya + 1.4)]; got += 1; n_ += 1
print('food vans', n_)
# the beach: long rows of blue hoods that the hotels put out
for n, r in enumerate(lg):
    f = np.array([np.sin(r[3]), np.cos(r[3])]); s = np.array([f[1], -f[0]]); y = r[1]; ew = lambda a, b: r[[0, 2]] + f * a + s * b
    for b0, m_, a0 in ((-150, 13, -40), (28, 11, -36), (96, 14, -41)):
        col = rng.choice([.1, .1, .1, .5, .9])
        for row in range(2 if m_ > 12 else 1):
            for k in range(m_):
                x, z = ew(a0 - row * 3.4 + rng.normal(0, .08), b0 + k * 2.35 + rng.normal(0, .06))
                if rng.random() < .93 and free(x, z, r=1.3, road=6, house=3): put('cabana', x, sand(x, z, y), z, r[3] + rng.normal(0, .03), 1, col)
# the bay: marks along the channels, birds on old piles before the sea walls
BL = json.load(open(os.environ.get('GROUND_OUT', ROOT + '/public/biscayne/ground/') + 'boats.json'))['loops']; got = []
for n, l in enumerate(BL):
    p = np.array(l).reshape(-1, 2)
    for k in range(5, len(p) - 1, 12):
        u = p[k + 1] - p[k - 1]; u /= max(np.hypot(*u), 1e-6)
        for sg, k_ in ((1, 'mark_red'), (-1, 'mark_green')):
            o = p[k] + np.array([-u[1], u[0]]) * 19 * sg; land = np.isfinite(W.at(o[0] + np.array([0, 8, -8, 0, 0]), o[1] + np.array([0, 0, 0, 8, -8]), np.zeros(5))[0]).any()
            if land or LT.query(o)[0] < 24 or taken.query(o)[0] < 12 or any(np.hypot(*(o - g)) < 210 for g in got) or min(np.hypot(*(np.array(q).reshape(-1, 2) - o).T).min() for q in BL) < 12: continue
            got.append(o); put(k_, o[0], 0, o[1], np.arctan2(u[0], u[1])); break
sea = bx.read(os.environ.get('GROUND_OUT', ROOT + '/public/biscayne/ground/') + 'lines.binz')[0]['sea']
for w in sea[::3]:
    p, q = w[:2].astype(float), w[2:4].astype(float); L = np.hypot(*(q - p))
    if L < 12 or rng.random() > .45: continue
    u = (q - p) / L; n = np.array([u[1], -u[0]]); o = (p + q) / 2
    if np.isfinite(W.at(np.array([o[0] + n[0] * 4]), np.array([o[1] + n[1] * 4]), np.zeros(1))[0][0]): n = -n
    for k in range(int(rng.integers(1, 4))):
        a = o + n * 7.5 + u * k * 3.1
        if not np.isfinite(W.at(np.array([a[0]]), np.array([a[1]]), np.zeros(1))[0][0]) and LT.query(a)[0] > 9 and taken.query(a)[0] > 7: put('pile_bird', a[0], rng.uniform(-.35, .3), a[1], rng.random() * 6.28)
# ---- the Venetian Causeway keeps its white cast balustrade and its lanterns. The parapets of the map are lowered to a plinth there (ground/rails.json, read by ground/worker.ts); the solid wall stays as it is
w_ = bx.read(G + 'walls.binz')[0]['walls'].astype(float); ids = [i for i, n in enumerate(nm['streets']) if 'enetian' in str(n)]; VP = np.concatenate([lanes[i] for i in range(len(lanes)) if N['road'][i] in ids]); VT = cKDTree(VP[:, [0, 2]]); mid = (w_[:, :2] + w_[:, 2:4]) / 2; dv, jv = VT.query(mid); dl = w_[:, 2:4] - w_[:, :2]; Lw = np.hypot(*dl.T); top = w_[:, 5] - VP[jv, 1]
w_ = w_[(dv < 8.5) & (top > .7) & (top < 1.35) & (Lw > .8) & (np.abs(dl[:, 1]) < np.abs(dl[:, 0]) * .6)]; w_ = np.where((w_[:, 0] > w_[:, 2])[:, None], w_[:, [2, 3, 0, 1, 4, 5]], w_); mid = (w_[:, :2] + w_[:, 2:4]) / 2; un = (w_[:, 2:4] - w_[:, :2]) / np.hypot(*(w_[:, 2:4] - w_[:, :2]).T)[:, None]; nn = np.c_[-un[:, 1], un[:, 0]]; _, jv = VT.query(mid); side = np.sign(((VP[jv][:, [0, 2]] - mid) * nn).sum(1)); nn *= side[:, None]   # nn: toward the lanes
MT = STRtree(shapely.linestrings(np.stack([w_[:, :2], w_[:, 2:4]], 1))); inner = np.array([not any(True for j in MT.query(shapely.linestrings([mid[i] + nn[i] * .2, mid[i] + nn[i] * .42]), predicate='intersects') if j != i) for i in range(len(w_))]); two_ = np.array([any(True for j in MT.query(shapely.linestrings([mid[i] - nn[i] * .2, mid[i] - nn[i] * .42]), predicate='intersects') if j != i) for i in range(len(w_))]); q_ = w_[inner]; nq = nn[inner];   # (on the higher spans the map lists the outer face only)
rails, used, by = [], set(), {}; near_v = [v for v in {(int(a // 256) + i, int(b // 256) + j) for a, b in w_[:, :2] for i in (-1, 0, 1) for j in (-1, 0, 1)} if os.path.exists(f'{G}g_{v[0]}_{v[1]}.binz')]; tops = np.concatenate([np.asarray(bx.read(f'{G}g_{a}_{b}.binz')[0]['pos'], float).reshape(-1, 3) + (a * 256, 0, b * 256) for a, b in near_v]); tops = cKDTree(np.unique(tops.round(2), axis=0))
hits = lambda p: np.array([len(tops.query_ball_point([a, h, b], .2)) >= 2 for a, b, h in p]).mean()   # share of points that really have both upper edges of a parapet round them
[by.setdefault((round(p[0]), round(p[1])), []).append(i) for i, p in enumerate(q_[:, :2])]
for i in np.argsort(q_[:, 0]):
    if i in used: continue
    chain = [i]; used.add(i)
    while True:
        e = q_[chain[-1], 2:4]; nx = [j for a in (-1, 0, 1) for b in (-1, 0, 1) for j in by.get((round(e[0]) + a, round(e[1]) + b), []) if j not in used and np.hypot(*(q_[j, :2] - e)) < .6]
        if not nx: break
        chain.append(nx[0]); used.add(nx[0])
    c = q_[chain]; ends = lambda k_: np.array([hits(np.array([[*(w[:2] + n * k_), w[5]], [*(w[2:4] + n * k_), w[5]]])) for w, n in zip(c, nq[chain])]); hm, hp = ends(-.145), ends(.145); off = nq[chain] * np.where(hm >= hp, -.145, .145)[:, None]; share = np.maximum(hm, hp).mean()   # each piece of the wall is the inner or the outer face: the ground itself tells which
    pts = np.r_[np.c_[c[:, :2] + off, c[:, 5]], [[*(c[-1, 2:4] + off[-1]), c[-1, 5]]]]; pts[1:-1, :2] = (c[:-1, 2:4] + off[:-1] + c[1:, :2] + off[1:]) / 2; pts[1:-1, 2] = (c[:-1, 5] + c[1:, 5]) / 2; s = np.r_[0, np.cumsum(np.hypot(*np.diff(pts[:, :2], axis=0).T))]
    print('   rail', c[0, :2].round(), round(s[-1]), 'm, seen in the ground', round(share, 2))
    if s[-1] < 5 or share < .5: continue
    rails.append([round(float(v), 2) for p in pts for v in p]); n = max(3, round(s[-1] / 3.0)); step = s[-1] / n; at_ = lambda t: np.array([np.interp(t, s, pts[:, k]) for k in range(3)])
    for k in range(n):
        a, b = at_(k * step), at_((k + 1) * step); m_ = (a + b) / 2; h = np.hypot(*(b - a)[:2]); put('balustrade', m_[0], m_[2] - .92, m_[1], np.arctan2(-(b - a)[1], (b - a)[0]), h / 3.0, (b - a)[2] / h)
        if k % 4 == 1: put('lamp_venetian', a[0], a[2] + .16, a[1], np.arctan2(*nq[chain[0]]))
json.dump(rails, open(os.environ.get('GROUND_OUT', ROOT + '/public/biscayne/ground/') + 'rails.json', 'w'), separators=(',', ':')); print('balustrades', len(rails), 'runs')
out = {k: np.array(v, 'f4') for k, v in out.items()}; out['wire'] = np.array(wires, 'f4').reshape(-1, 6); fine_ = lambda k, v: v if k == 'balustrade' or not len(v) else (np.round(v.astype(float) * (g_ := np.full(6, 32.) if k == 'wire' else np.array([64, 128, 64, 128, 64, 64.]))) / g_).astype('f4'); out = {k: fine_(k, v) for k, v in out.items()}   # (whole binary steps: a third smaller)
bx.write(os.environ.get('PROPS_OUT', ROOT + '/public/biscayne/props/') + 'extra.binz', out, {}); print({k: len(v) for k, v in out.items()}, os.path.getsize(os.environ.get('PROPS_OUT', ROOT + '/public/biscayne/props/') + 'extra.binz') // 1024, 'KB')
