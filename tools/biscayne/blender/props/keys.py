"""Where the things of the Keys stand (models: keys1.py): boats and traps in the yards, letter boxes and fences along the lanes, signs along US-1, the marina, lifts on the canals, stone and birds at the water, weeds and thatch palms.
 venv python keys.py -> public/biscayne/props/keys.binz (rows as in things.binz: x y z yaw scale seed; merged with the other tables in sys/props.ts)
 Runs last, after place.py, plants.py and place2.py; keeps clear of all they put down, of lanes, of houses, of the lot of the house (docs/biscayne/KEYS.md). Run it again after a new build of the map (20 s), then onroad.py"""
import sys, os, json, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; os.environ.setdefault('GEO_WORK', next(f'assets-src/biscayne/geo/{w}/' for w in ('work', 'w2') if os.path.exists(f'{ROOT}/assets-src/biscayne/geo/{w}/keys.pkl'))); import bx
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon, LineString; from shapely.strtree import STRtree; import shapely
from sample import World
P_ = ROOT + '/public/biscayne/'; rng = np.random.default_rng(1970); T, X, GD, FO = (bx.read(P_ + f)[0] for f in ('geo/things.binz', 'props/extra.binz', 'props/garden.binz', 'props/fore.binz')); N, _ = bx.read(P_ + 'geo/net.binz'); B, _ = bx.read(P_ + 'geo/buildings.binz'); M = json.load(open(P_ + 'geo/map.json')); W = World(); Z0 = 4300
st = B['start'].astype(int); bi = [b for b in range(len(B['type'])) if B['pts'][st[b]][1] > Z0]; poly = {b: Polygon(B['pts'][st[b]:st[b + 1]]).buffer(0) for b in bi}; houses = STRtree([poly[b] for b in bi])
lp = N['lp'].astype(float); ls = N['ls'].astype(int); keep = lp[:, 2] > Z0 - 2200; lw = np.repeat(N['width'], np.diff(ls)); lane = np.repeat(np.arange(len(ls) - 1), np.diff(ls)); ld = np.gradient(lp[:, [0, 2]], axis=0); ld /= np.maximum(np.hypot(*ld.T), 1e-6)[:, None]; idx = np.where(keep)[0]; LT = cKDTree(lp[idx][:, [0, 2]]); starts = cKDTree(np.array([(p['x'], p['z']) for p in M['places']]))
KEY = lambda t, z=Z0: {k: v[v[:, 2] > z] for k, v in t.items() if v.ndim == 2 and v.shape[1] == 6 and k not in ('wire', 'uprooted', 'banyan', 'ac_roof', 'pool', 'container')}
SKIP = ('tuft', 'boat', 'yacht'); taken = cKDTree(np.concatenate([v[:, [0, 2]] for t in (T, X, GD, FO) for k, v in KEY(t, 3000).items() if k not in SKIP and len(v)])); trunks = cKDTree(np.concatenate([KEY(T)[k][:, [0, 2]] for k in ('oak', 'fig', 'palm_coconut', 'palm_sabal', 'palm_royal') if k in KEY(T)])); boats = KEY(T)['boat']; BT = cKDTree(boats[:, [0, 2]])
LOT = Polygon([(-2951.6, 5760.7), (-2935.4, 5749.1), (-2917.3, 5774.2), (-2933.5, 5785.9)]).buffer(6).union(LineString([(-2947, 5757), (-2962, 5736)]).buffer(6)); out, mine = {}, {}; R = lambda s: float(rng.normal(0, s)); Q = np.pi / 2; hit = lambda p: rng.random() < p
def near_mine(x, z, r): i, j, n = int(x // 4), int(z // 4), int(r // 4) + 1; return any((x - a) ** 2 + (z - b) ** 2 < max(r, s) ** 2 for u in range(i - n, i + n + 1) for v in range(j - n, j + n + 1) for a, b, s in mine.get((u, v), ()))
def road(x, z): d, i = LT.query([x, z], k=6); return float((d - lw[idx[i]] / 2).min()), idx[i[0]]
def free(x, z, y, r=.8, clear=1.2, house=.35, own=None, kinds=(1, 2, 4, 5, 7, 9, 13, 14, 6), slope=.18, trunk=None):
    """the height there, or None: off the asphalt by `clear`, off houses, off all that stands (r), flat enough"""
    if road(x, z)[0] < clear or taken.query([x, z])[0] < r or near_mine(x, z, r if own is None else own) or trunks.query([x, z])[0] < (trunk or r + .3) or starts.query([x, z])[0] < 7 or LOT.contains(Point(x, z)): return None
    a = np.array([0, r * .8, -r * .8, 0, 0]); h, k, _ = W.at(x + a, z + a[[0, 3, 4, 1, 2]], np.full(5, y))
    if not np.isfinite(h).all() or not np.isin(k, kinds).all() or np.abs(h - h[0]).max() > slope or abs(h[0] - y) > 1.2 or h[0] < .35: return None
    if house is not None and len(houses.query(Point(x, z), predicate='dwithin', distance=house + r * .75)): return None
    return float(h[0])
def put(k, x, y, z, yaw=0., sc=1., seed=None, r=.6): out.setdefault(k, []).append((x, y, z, yaw % (2 * np.pi), sc, rng.random() if seed is None else seed)); mine.setdefault((int(x // 4), int(z // 4)), []).append((x, z, r))
from fronts import corridors; hides = corridors([poly[b] for b in bi], [int(B['type'][b]) for b in bi], lp[idx][:, [0, 2]])
def stand(k, x, z, y, yaw, r, sc=1., seed=None, **kw):
    if k in ('bush_seagrape', 'bush_green', 'bush_croton', 'palm_sabal') and hides((x, z), r * sc): return False   # (fronts.py: a house shows from its road)
    h = free(x, z, y, r=r, **kw)
    if h is None: return False
    put(k, x, h, z, yaw, sc, seed, r); return True
spot = lambda x, z, k: (np.sin(np.floor(x + .5) * 12.9898 + np.floor(z + .5) * 78.233 + k * 3.7) * 43758.5453) % 1; neg = lambda x, z: float(np.clip(spot(x / 130, z / 130, 1) * .55 + rng.random() * .5 - .1 + max(0, 1 - np.hypot(x + 2890, z - 5820) / 190) * .42, 0, 1))   # (the same quarters are let go as in build/keys_look.ts)
yaw = lambda d: float(np.arctan2(d[0], d[1])); types = B['type']
ALLT = np.concatenate([KEY(T, 3000)[k][:, [0, 2]] for k in KEY(T, 3000) if k in ('oak', 'fig', 'seagrape', 'mangrove', 'lamp_street') or k.startswith('palm')] + [KEY(X)['powerpole'][:, [0, 2]]])
def view(o, q, f):
    """how many trunks stand between a sign and somebody who drives towards it (from 60 and from 28 m)"""
    n = 0
    for back in (60, 28): a = q - f * back; v = o - a; L_ = np.hypot(*v); v = v / L_; w = ALLT - a; t = w @ v; n += int(((t > 6) & (t < L_ - .5) & (np.abs(w @ np.array([-v[1], v[0]])) < 1.3 + .012 * (L_ - t))).sum())
    return n
# --- signs over and beside the highway: where docs/biscayne/KEYS.md says; the post right of the outer lane
for n, x, y, z, a in (('kg_keys', -3414, 1.3, 3438, 1.62), ('kg_city', -2317.9, 2.9, 5386.7, 2.35), ('kg_last', -1905.4, 2.4, 4973.8, 2.37), ('kg_shut', -3180, 3.0, 6215, -.79), ('kg_shut', -3300.3, 3.0, 6321.1, -.79), ('k_mm0', -2905, 3, 5936, 2.35), ('k_mm1', -2120, 3, 5170, 2.35), ('k_mm1', -2050, 3, 5110, -.79), ('k_croc', -2150, 2.5, 5160, -.79), ('k_croc', -2560, 3, 5690, -.79)):
    d, i = LT.query([x, z], k=40); f = np.array([np.sin(a), np.cos(a)]); i = [j for j in idx[i] if ld[j] @ f > .8]
    if not i: print('no lane', n); continue
    j = i[0]; f = ld[j]; rt = np.array([-f[1], f[0]])
    while N['right'][lane[j]] >= 0: q = N['right'][lane[j]]; s = np.arange(ls[q], ls[q + 1]); j = s[np.hypot(lp[s, 0] - lp[j, 0], lp[s, 2] - lp[j, 2]).argmin()]
    C = []
    for k in range(300):
        q = lp[j, [0, 2]] + f * (k // 6 * 4 * (-1) ** (k // 6)); p = q + rt * (lw[j] / 2 + (3.8 if n[1] == 'g' else 1.7 if n[2] == 'm' else 2.2) + k % 6 * .7); C.append((view(p, lp[j, [0, 2]] + (p - lp[j, [0, 2]]) @ f * f, f) + k * .02, *p))
    for _, *p in sorted(C):
        if stand(n, *p, lp[j, 1], yaw(-f), 1.2 if n[1] == 'g' else .6, clear=.8, house=1.2): break
    else: print('no room', n)
for a, b, yw in ((-1840, 4890, -.79),):   # the welcome board, seen by who comes off the bridge
    d, i = LT.query([a, b], k=160); f = np.array([np.sin(yw), np.cos(yw)]); i = [j for j in idx[i] if ld[j] @ f > .8]; ok = False; C = []
    for j in i:
        for k in range(7): p = lp[j, [0, 2]] + np.array([-ld[j][1], ld[j][0]]) * (lw[j] / 2 + 5 + k * 1.3); C.append((view(p, lp[j, [0, 2]], ld[j]) + k * .05, *p, j))
    for _, x, z, j in sorted(C):
        if stand('k_welcome', x, z, lp[j, 1], yaw(-ld[j]) - .25, 2.6, clear=3, trunk=3.0): ok = True; WEL = np.array([x, z]); print('trunks before the welcome board', round(_, 1)); break
    print('welcome', ok)
def walk(l, step, off):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(lp[ls[l]:ls[l + 1]][:, [0, 2]], axis=0).T))]
    for u in np.arange(off, s[-1], step): j = ls[l] + min(np.searchsorted(s, u), ls[l + 1] - ls[l] - 1); yield lp[j], ld[j], j
big = [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and N['cls'][l] == 2 and lp[ls[l]][2] > Z0 and N['right'][l] < 0]; 
SH = np.array([poly[b].centroid.coords[0] for b in bi if types[b] in (4, 11)]); ST = cKDTree(SH)
for l in big:   # along US-1: planks, mile markers, rail where the water is close
    for p, f, j in walk(l, 23, float(rng.uniform(2, 20))):
        rt = np.array([-f[1], f[0]]); e = p[[0, 2]] + rt * (lw[j] / 2 + rng.uniform(2.6, 4.2))
        if near_mine(*e, 34): continue
        if hit(.5 if ST.query(e)[0] < 90 else .12): pn = getattr(walk, 'n', 0); walk.n = pn + stand(f'k_plank{(0, 6, 3, 1, 7, 2, 4)[pn % 7]}', *e, p[1], yaw(-f) + R(.12), .9, clear=1.4)
RAILS = []
for l in [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and N['cls'][l] in (2, 3) and N['right'][l] < 0 and lp[ls[l]][2] > Z0 - 1200]:
    for p, f, j in walk(l, 3.81, 0):
        if p[1] > 4.6 and p[2] < 4900: continue
        rt = np.array([-f[1], f[0]]); o = p[[0, 2]] + rt * (lw[j] / 2 + 1.5); w = o + rt * np.array([3.5, 6, 8.5])[:, None]; h, k, _ = W.at(w[:, 0], w[:, 1], np.full(3, p[1])); wet = ~np.isfinite(h) | (h < .1)
        if wet.sum() >= 1 and stand('k_rail', *o, p[1], yaw(-rt), .5, own=1.5, clear=.5, slope=.6, house=.2): RAILS.append((l, o[0], out['k_rail'][-1][1], o[1], f[0], f[1], yaw(-rt)))
for i, (l, x, y, z, fx, fz, a) in enumerate(RAILS):   # where a run begins and where it stops: its end goes into the ground
    for d in (-1, 1):
        j = i + d; q = RAILS[j] if 0 <= j < len(RAILS) else None
        if q is None or q[0] != l or np.hypot(q[1] - x, q[3] - z) > 4.6: put('k_railend', x + fx * d * 3.0, y, z + fz * d * 3.0, a if (fx * d) * np.cos(a) - (fz * d) * np.sin(a) > 0 else a + np.pi, 1, None, .3)
print('rail lengths', len(RAILS), 'ends', len(out.get('k_railend', [])))
# --- the long bridge: lamps on its parapets, turn about on either side, and who sits there
n = 0; run = [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and N['cls'][l] == 2 and N['right'][l] < 0 and 3380 < lp[ls[l]][2] < 4900]
for l in run:
    for p, f, j in walk(l, 74, 20):
        rt = np.array([-f[1], f[0]]); u = np.arange(1.2, 7, .1); e = p[[0, 2]] + rt * u[:, None]; h, k, _ = W.at(e[:, 0], e[:, 1], np.full(len(u), p[1] + 1.2)); ok = np.where(np.isfinite(h) & (np.abs(h - p[1]) < 1.6))[0]
        if p[1] < 3.2 or not len(ok) or ok[-1] == len(u) - 1 or near_mine(*e[ok[-1]], 40): continue
        q = e[ok[-1] - 2]; put('k_lamp', *q[:1], float(h[ok[-1] - 2]) - .05, q[1], yaw(-rt), 1, None, 1); n += 1
        if hit(.5): w = q + f * rng.uniform(3, 9); hh = W.at(w[:1], w[1:], np.array([p[1] + 1.2]))[0][0]; hh > p[1] + .5 and put('k_pelican', w[0], float(hh), w[1], yaw(rt) + R(.5), 1, None, .3)
print('bridge lamps', n)
# --- homes: each gets a drive, cars on it, a front, and one or two scenes turned to the drive, things touching (keys1.py)
yard = lambda b: 'home' if types[b] in (5, 6, 18, 19, 14) else 'shop' if types[b] in (4,) else 'works' if types[b] in (11, 20) else ''
# the people of the story stand at these (play/story.ts AT): a clear floor round them; and before every shop door 1.6 m
STORY = [(-2815.3, 5815.8, 5.5), (-2522.2, 6294, 5.0), (-2513, 6238, 6.0), (-2101.5, 5582, 6.0), (-2897.2, 5894.7, 5.0)]
FRONTS = []
for b in bi:
    if types[b] == 4:
        P = B['pts'][st[b]:st[b + 1]].astype(float)
        for i in range(len(P)):
            if B['front'][st[b] + i]:
                p, q = P[i], P[(i + 1) % len(P)]; u = (q - p) / max(np.hypot(*(q - p)), 1e-6); n = np.array([-u[1], u[0]]); FRONTS.append(LineString([p + n * .5, q + n * .5]).buffer(1.5, cap_style=2))
FT = STRtree(FRONTS) if FRONTS else None
DRIVES = []   # middles of the laid gravel: nothing is put on it but cars
def open_floor(x, z, r=.5):
    p = Point(x, z)
    if any(np.hypot(x - a, z - b) < s + r for a, b, s in STORY): return False
    return FT is None or not len(FT.query(p, predicate='dwithin', distance=r * .6))
def fit(x, z, y0, r, under=None, clear=.6, wall=.35):
    """the height for a thing of radius r in a yard, or None"""
    if not open_floor(x, z, r) or any(abs(x - a) < 5 and np.hypot(x - a, z - b) < 1.35 + r * .5 for a, b in DRIVES): return None
    if under is not None:
        if not under.contains(Point(x, z)): return None
        return free(x, z, y0, r=r * .5, own=r * .7, clear=clear, house=None, trunk=r * .5 + .25)
    return free(x, z, y0, r=r * .6, own=r * .7, clear=clear, house=r * wall, trunk=r * .55 + .25)
def turn(o, a):
    s, c = np.sin(a), np.cos(a); return lambda dx, dz: (o[0] + c * dx + s * dz, o[1] - s * dx + c * dz)
def lay(items, o, a, y0, under=None, **kw):
    """which things of a scene fit, anchored at o and turned to a: [(kind, x, h, z, yaw, r)]. items: (kind, dx, dz, dyaw, r)"""
    T_ = turn(o, a); got = []
    for k, dx, dz, da, r in items:
        x, z = T_(dx, dz); h = fit(x, z, y0, r, under, **kw)
        if h is not None: got.append((k, x, h, z, a + da, r))
    return got
def commit(got):
    for k, x, h, z, a, r in got: put(k, x, h, z, a + R(.03), 1, None, r * .72)
D = np.pi / 180
def pickn(*k): return k[int(rng.integers(len(k)))]
def S_boat(): b = pickn('k_boat_trailer', 'k_boat_trailer_b'); return [(b, 0, 0, 0, 2.2), ('k_buckets', 2.0, .6, 40 * D, .6), ('k_ropecoil', -2.0, -.8, 0, .7), ('k_floats', 2.3, -2.2, -80 * D, .5), ('k_tarproll', -2.3, 1.6, 90 * D, .8)], 1
def S_tarp(): return [('k_boat_tarp', 0, 0, 0, 2.0), ('k_tarproll', 2.3, -1.0, 90 * D, .8), ('k_buckets', -2.1, 1.8, 0, .5), ('k_junk', 2.3, 1.7, 30 * D, .7), ('k_pilings', -2.3, -1.3, 90 * D, .9)], 1
def S_traps():
    n = int(rng.integers(3, 7)); w = .87; x0 = -(n - 1) * w / 2; kind = lambda: pickn('k_trapwall_a', 'k_trapwall_a', 'k_trapwall_b')   # (heights differ along the stack, and none stands quite square to the next)
    it = [('k_trapwall_b', x0 - w, R(.1), pickn(0, np.pi) + R(.12), .48)] + [(kind(), x0 + i * w + R(.03), R(.14), pickn(0, np.pi) + R(.1), .48) for i in range(n)]
    if rng.random() < .6: it += [('k_trapwall_b', x0 + n * w, R(.08), np.pi + R(.1), .48)]
    return it + [('k_ropecoil', x0 + .4, 1.45, R(.4), .7), ('k_traps_b', x0 + n * w - .4, 1.7, 20 * D, .8), ('k_floats', x0 - w - 1.1, .2, 0, .45), ('k_buckets', .5, 1.35, R(1), .5)], 4
def S_bbq(): return [('k_grill', 0, 0, R(.3), .6), ('k_lawnchairs', -1.9, .7, 70 * D, .9), ('k_bulbs', -.7, 1.1, 0, .2), ('k_picnic', 2.0, .9, 12 * D, .9), ('k_buckets', 1.0, -1.0, R(3), .4)], 3
def S_car(): return [('k_blockcar', 0, 0, R(.1), 2.0), ('k_junk', 2.1, -1.1, R(1), .7), ('k_generator', 1.9, 1.9, 40 * D, .5), ('k_buckets', -1.9, 1.7, 0, .5), ('k_tarproll', -2.1, -.9, 85 * D, .7)], 1
def S_shed():
    s = pickn('k_shed_a', 'k_shed_b'); return [(s, 0, 0, 0, 1.6), ('k_kayaks', 2.7, -.3, 90 * D, 1.0), ('k_dinghy', -2.6, .1, R(.15), 1.0), ('k_bikes', 1.5, 2.3, R(1.5), .5), ('k_buckets', -1.2, 2.2, R(3), .45), ('k_pilings', .1, -2.3, 0, .9)], 1
def S_line(): return [('k_line', 0, 0, 90 * D, 2.0), ('k_bikes', 1.9, 1.2, R(2), .6), ('k_lawnchairs', -1.6, 1.6, 150 * D, .8), ('k_generator', -2.7, -1.0, R(2), .4)], 1
def S_bench(): return [('k_bench', 0, 0, 0, .9), ('k_generator', 1.9, .3, -20 * D, .45), ('k_buckets', -1.6, .4, R(3), .45), ('k_floats', -1.7, -.4, 0, .4), ('k_ropecoil', .2, 1.3, R(3), .6), ('k_junk', 2.0, -1.0, R(3), .6)], 2
def S_mend(): return [('k_traps_b', 0, 0, R(.3), .8), ('k_ropecoil', 1.6, .4, R(1), .7), ('k_floats', -1.4, -.3, R(.3), .45), ('k_buckets', .4, 1.2, R(3), .45), ('k_traps', -.2, -1.5, R(.1), 1.0)], 2
def S_garden(): return [('k_coralwall', -2.0, 0, 0, .8), ('k_coralwall', .02, 0, R(.04), .8), ('k_coralwall', 2.05, 0, R(.04), .8), ('k_statue', 3.55, -.4, R(1), .35), ('k_flag', -3.5, -.9, 0, .25), ('k_buoys', -.6, -.95, R(.1), .8)], 3
SMALL = [('k_buckets', .45), ('k_bikes', .55), ('k_floats', .45), ('k_ropecoil', .65), ('k_generator', .4), ('k_tarproll', .75), ('k_carts', .6), ('k_lawnchairs', .8), ('k_pilings', .95), ('k_traps_b', .8), ('k_junk', .7), ('k_coralwall', .8), ('k_statue', .35), ('k_dinghy', 1.0), ('k_kayaks', 1.0), ('k_buoys', .9)]
used = {}
def place_scene(maker, i_pool, at, L, y0, away, along=False, under=None, tries=26):
    """the scene where most of it fits, round the sides and back of the house"""
    items, need = maker(); best = []
    for t in range(tries):
        if under is not None: c_ = np.array(under.centroid.coords[0]); o = c_ + rng.normal(0, 2.0, 2); a = away + Q * int(rng.integers(4))
        else:
            i = i_pool[int(rng.integers(len(i_pool)))]; o, a_, *_ = at(i, rng.uniform(.05, .95), rng.uniform(1.6, 6.5)); a = (away + R(.12)) if along else a_ + R(.08) + (np.pi if rng.random() < .15 else 0)
        got = lay(items, o, a, y0, under)
        if len(got) > len(best) and got and got[0][0] == items[0][0]: best = got
        if len(best) == len(items): break
    if len(best) >= need: commit(best); return len(best)
    return 0
def car(x, z, y, a, over=None):
    s, c = np.sin(a), np.cos(a)
    if not open_floor(x, z, 2.5): return False
    h = [free(x + s * t, z + c * t, y, r=1.15, own=1.5, clear=.9, house=over, slope=.2, trunk=1.3) for t in (-1.7, 0, 1.7)]
    if any(v is None for v in h) or len(set(np.round(h, 0))) > 2: return False
    out.setdefault('parked', []).append((x, h[1], z, a, 1, rng.random())); [mine.setdefault((int((x + s * t) // 4), int((z + c * t) // 4)), []).append((x + s * t, z + c * t, 1.4)) for t in (-1.7, 0, 1.7)]; return True
def things_near(c, r=18.0):
    return sum(1 for k, v in out.items() if not k.startswith(('tuft', 'bush', 'palm', 'plant', 'mangrove', 'k_drive', 'k_rock')) for p in v if (p[0] - c[0]) ** 2 + (p[2] - c[1]) ** 2 < r * r)
# driving out of the player's lane: the neighbour's traps and his dog-eared fence, six metres off
def lane_exit():
    a = np.array([-2920.0, 5778.0]); d = np.array([.583, .812]); rt = np.array([-d[1], d[0]])
    dr, j = road(*(a + d * 14)); q = lp[j, [0, 2]]; f = ld[j]; f = f if f @ d > 0 else -f; rt = np.array([-f[1], f[0]]); y0 = float(lp[j, 1])
    for side in (1, -1):
        e = q + rt * side * (lw[j] / 2 + 1.9); ya = yaw(-rt * side)
        got = []
        for k in range(8):
            x, z = e + f * (k * .86 - 7.0); h = fit(x, z, y0, .45, clear=.9)
            if h is not None: got.append(('k_trapwall_b' if k in (0, 3, 7) else 'k_trapwall_a', x, h, z, ya + (np.pi if k in (2, 3, 6) else 0) + (.09, -.05, .02, -.11, .06, 0, -.07, .1)[k], .48))
        if len(got) >= 5:
            commit(got)
            for k in range(3):
                x, z = e + f * (1.3 + k * 2.4); h = fit(x, z, y0, .5, clear=.9)
                if h is not None: put('k_picket_b' if k != 1 else 'k_picket', x, h, z, ya, 1, None, .4)
            commit(lay([('k_floats', -7.9, -.3, 0, .4), ('k_ropecoil', -5.2, -1.5, 0, .6), ('k_buckets', -.6, -1.3, 1, .45)], e, ya, y0))
            return True
    return False
print('lane exit', lane_exit())
homes = [b for b in bi if yard(b) == 'home' and not LOT.contains(Point(poly[b].centroid.coords[0]))]
homes.sort(key=lambda b: np.hypot(poly[b].centroid.x + 2890, poly[b].centroid.y - 5820))   # (the near ones first: they get the room)
stats = []
# Sandspur Lane and the canal streets are walked and lived in: full yards there; the rest of the county is seen in passing
dense = lambda c: np.hypot(c[0] + 2893, c[1] - 5814) < 170 or (-2470 < c[0] < -1590 and 5290 < c[1] < 5990) or (-2700 < c[0] < -1900 and 6380 < c[1] < 6800)
for b in homes:
    pg = poly[b]; c = np.array(pg.centroid.coords[0]); near_ = dense(c); y0 = float(B['base'][b]); P = B['pts'][st[b]:st[b + 1]].astype(float); E = [(P[i], P[(i + 1) % len(P)], B['front'][st[b] + i], B['gap'][st[b] + i]) for i in range(len(P))]; nz = neg(*c); Le = [np.hypot(*(q - p)) for p, q, *_ in E]; fr = max(range(len(E)), key=lambda i: E[i][2] * 30 + min(Le[i], 25) + min(E[i][3], 20) * .4)
    def at(i, s, d, E=E, Le=Le): p, q = E[i][:2]; u = (q - p) / Le[i]; n = np.array([-u[1], u[0]]); return p + u * Le[i] * s + n * d, yaw(n), u, n
    sides = [i for i in range(len(E)) if i != fr and Le[i] > 3 and E[i][3] > 1.6] or [fr]; around = sides + [fr]
    dr, j = road(*c); f = ld[j]; q = lp[j, [0, 2]]; rt = np.array([-f[1], f[0]]); s = 1 if (c - q) @ rt > 0 else -1; nin = rt * s; e = q + nin * (lw[j] / 2); away = yaw(-nin); lane_y = float(lp[j, 1])
    under = pg.buffer(-1.1) if types[b] == 18 and pg.area > 80 else None
    half = min(10., max(Le) * .6); front = float((c - e) @ nin); g0 = None
    if front < 45:
        # the drive: crushed rock from the lane to beside the house, where nothing is in its way
        reach_ = front + 3.0
        wide = float(np.ptp((P - c) @ f)) / 2
        for g in rng.permutation([wide + 2.2, -(wide + 2.2), wide + 4.0, -(wide + 4.0), wide * .4, -wide * .4]):
            path = []
            for t in np.arange(2.0, reach_ + .1, 4.0):
                o = e + nin * t + f * g
                if len(houses.query(Point(o), predicate='dwithin', distance=1.7)) or trunks.query(o)[0] < 1.3 or LOT.buffer(1).contains(Point(o)) or taken.query(o)[0] < .9 or road(*o)[0] < 1.75: break
                h, k_, _ = W.at(o[:1], o[1:], np.array([y0])); h = h[0]
                if not np.isfinite(h) or abs(h - y0) > .7 or k_[0] in (0, 6, 8): break
                path.append((o, h))
            if len(path) >= 2: g0 = float(g); break
        if g0 is not None:
            for o, h in path: out.setdefault(pickn('k_drive_a', 'k_drive_b'), []).append((o[0], float(h), o[1], (yaw(nin) + (np.pi if rng.random() < .5 else 0) + R(.04)) % (2 * np.pi), 1, rng.random())); DRIVES.append((o[0], o[1]))
            # what is parked on it: one or two
            want = 1 + int(near_ and rng.random() < .55); n_ = 0
            for d in (min(front, 5.0), min(front, 5.0) + 5.8, 3.6, reach_ - 2.0, 8.0):
                if n_ >= want: break
                o = e + nin * d + f * (g0 + R(.25)); n_ += car(*o, y0, away + (np.pi if rng.random() < .3 else 0) + R(.05), .4)
        else:
            for t in range(30):
                o = c + rng.normal(0, 9, 2)
                if car(*o, y0, away + (np.pi if rng.random() < .3 else 0) + R(.06), .5): break
    if g0 is None and front < 45: g0 = rng.uniform(-half * .5, half * .5)
    # the front along the lane: letter box, a fence (six houses in ten), the storm's waste waiting for the lorry
    if front < 40:
        box_ = pickn('k_box', 'k_box', 'k_mail_b', 'k_mail_c'); o = e + nin * .75 + f * (g0 + 2.0); h = fit(*o, lane_y, .3, clear=.4)
        if h is not None: put(box_, o[0], h, o[1], away + R(.08), 1, None, .3)
        if rng.random() < (.68 if near_ else .45):
            sort = int(rng.choice(5, p=[.3, .16, .24, .16, .14])); step = (2.4, 2.45, 2.34, 2.05, 2.4)[sort]; lo = -half - 1
            for t in np.arange(lo, half + 1, step):
                if abs(t - g0) < 2.4 or (sort != 0 and rng.random() < .07): continue
                k = (pickn('fence_link', 'fence_link', 'fence_link_b'), 'k_lattice', pickn('k_picket', 'k_picket_b'), 'k_coralwall', 'k_ropepiles')[sort]; o = e + nin * (1.5 + R(.05)) + f * t; h = fit(*o, lane_y, .5, clear=1.0, wall=1.2)
                if h is not None: put(k, o[0], h, o[1], away + R(.035), 1, None, .45)
            if sort in (0, 2) and rng.random() < .45:   # a gate left standing open
                o = e + nin * 3.0 + f * (g0 - 2.3); h = fit(*o, lane_y, .5, clear=1.0)
                if h is not None: put('k_gate', o[0], h, o[1], away + 75 * D + R(.2), 1, None, .5)
        if rng.random() < .22 + nz * .2:
            o = e + nin * .95 + f * (g0 + (-1 if rng.random() < .5 else 1) * rng.uniform(3.5, 6.5)); h = fit(*o, lane_y, .9, clear=.35, wall=.8)
            if h is not None: put(pickn('k_waste_a', 'k_waste_b', 'k_waste_b'), o[0], h, o[1], away + R(.12), 1, None, .9); commit(lay([('k_carts', 2.4, .15, R(.3), .6)], o, away, lane_y, clear=.4))
    # the scenes: two, never the same pair as the neighbour's
    pool = [(S_boat, .2, True), (S_tarp, .1, True), (S_traps, .2, False), (S_bbq, .13, False), (S_car, .07 + nz * .08, True), (S_shed, .18, False), (S_line, .1, False), (S_mend, .1, False), (S_garden, .09, False)]
    done = 0; want = 2 + int(rng.random() < .3) if near_ else 1
    if under is not None: place_scene(pickn(S_bench, S_bench, S_mend, S_bbq), sides, at, Le, y0, away, False, under)
    order = sorted(range(len(pool)), key=lambda i: -(pool[i][1] * rng.uniform(.2, 1.8)) / (1 + .7 * sum(1 for (x_, z_), k_ in used.items() if k_ == i and np.hypot(c[0] - x_, c[1] - z_) < 70)))
    for i in order:
        if done >= want: break
        if place_scene(pool[i][0], around, at, Le, y0, away, pool[i][2]): done += 1; used[(c[0] + done * .01, c[1])] = i
    # against the walls
    for k, p_, r, d in (('k_acstand', .55, .6, .8), ('k_dish', .35, .3, .7), ('k_tank', .28, .9, .8), ('k_junk', .2 + nz * .4, .8, 1.0), ('k_buoys', .14 + nz * .1, .9, .5), ('k_kayaks', .1, 1.0, 1.0)):
        if rng.random() < p_ * (1 if near_ else .5):
            for t in range(6):
                i = sides[int(rng.integers(len(sides)))]; o, a_, *_ = at(i, rng.uniform(.1, .9), d); h = fit(*o, y0, r, clear=.6, wall=-.2)
                if h is not None: put(k, o[0], h, o[1], a_ + (np.pi if k == 'k_tank' and rng.random() < .5 else 0) + R(.05), 1, None, r * .6); break
    # the yard is never bare: small things until fourteen stand within eighteen metres
    for t in range(420):
        if things_near(c) >= (15 if near_ else 6): break
        k, r = SMALL[int(rng.integers(len(SMALL)))]
        i = around[int(rng.integers(len(around)))]; o, a_, *_ = at(i, rng.uniform(-.15, 1.15), rng.uniform(.9, 9.5)); h = fit(*o, y0, r, clear=1.0, wall=.3 if t < 200 else .1)
        if h is not None: put(k, o[0], h, o[1], a_ + R(.5) if t % 2 else away + R(.3), 1, None, r * .7)
    stats.append((b, c, things_near(c)))
    if rng.random() < .10 + nz * .1: o, a_, *_ = at(sides[0], .5, 4 + R(1)); [stand('k_rooster', *(o + rng.normal(0, 1.1, 2)), y0, rng.uniform(0, 6.28), .25, own=.5, sc=(1, .82, .8)[t], clear=1.5) for t in range(int(rng.integers(1, 4)))]
print('dense homes', sum(bool(dense(c)) for b, c, n in stats), 'of', len(stats))
for nm, pt, rad in (('sandspur', (-2893, 5814), 100), ('canals', (-2138, 6550), 250)):
    v = [n for b, c, n in stats if np.hypot(c[0] - pt[0], c[1] - pt[1]) < rad]; print([(int(b), c.round().tolist(), n, bool(dense(c))) for b, c, n in stats if np.hypot(c[0] - pt[0], c[1] - pt[1]) < rad and n < 14]); print(nm, 'homes', len(v), 'things within 18 m: min', min(v or [0]), 'median', int(np.median(v or [0])), 'under 14:', sum(n < 14 for n in v))
for b in bi:
    y = yard(b); pg = poly[b]; c = np.array(pg.centroid.coords[0]); y0 = float(B['base'][b])
    if y in ('', 'home') or LOT.contains(Point(c)): continue
    P = B['pts'][st[b]:st[b + 1]].astype(float); E = [(P[i], P[(i + 1) % len(P)], B['front'][st[b] + i], B['gap'][st[b] + i]) for i in range(len(P))]; nz = neg(*c); L = [np.hypot(*(q - p)) for p, q, *_ in E]; fr = max(range(len(E)), key=lambda i: E[i][2] * 30 + min(L[i], 25) + min(E[i][3], 20) * .4)
    def at(i, s, d): p, q = E[i][:2]; u = (q - p) / L[i]; n = np.array([-u[1], u[0]]); return p + u * L[i] * s + n * d, yaw(n), u, n
    sides = [i for i in range(len(E)) if i != fr and L[i] > 3 and E[i][3] > 1.6] or [fr]; pick = lambda: sides[int(rng.integers(len(sides)))]
    if y == 'shop':
        no = int((np.floor((P[:, 0].min() + P[:, 0].max()) / 2 / 9) * 7 + np.floor((P[:, 1].min() + P[:, 1].max()) / 2 / 9) * 11) % 42); sm = pg.area < 560
        if sm:
            for k, p_, r in (('k_ice', .9 if no in (0, 4, 12) else .3, 1.0), ('k_lp', .8 if no in (0, 10, 12, 16) else .12, 1.0), ('k_traps', .9 if no in (0, 3, 18) else .14, 1.35), ('k_buoys', .9 if no in (0, 3, 6, 18) else .16, 1.3), ('k_kayaks', .95 if no in (15, 1) else .05, 1.5)):
                if hit(p_):
                    for t in range(5):
                        o, a, *_ = at(fr, rng.choice([rng.uniform(.04, .3), rng.uniform(.7, .96)]), .62)
                        if stand(k, *o, y0, a + R(.03), r, house=-.6, own=r + .5): break
            if no in (2, 3, 14, 17, 18): [stand('k_picnic', *(at(fr, rng.uniform(-.1, 1.1), rng.uniform(3.5, 7))[0]), y0, rng.uniform(0, 6.28), 1.2, clear=1.8) for t in range(3)]
            dr, j = road(*c); f = ld[j]; rt = np.array([-f[1], f[0]]); s = np.sign((c - lp[j, [0, 2]]) @ rt); S_ = {0: 'k_sign_bait', 3: 'k_sign_bait', 2: 'k_sign_diner', 1: 'k_dive'}.get(no) or ('k_sign_bait' if no in (12, 18, 35) else 'k_sign_diner' if no in (22, 33) else None)
            if S_ and (any(np.hypot(c[0] - q_[0], c[1] - q_[2]) < (380 if S_ == 'k_sign_bait' else 900) for q_ in out.get(S_, [])) or np.hypot(*(c - WEL)) < 70): S_ = None
            if S_ and dr < 60:
                for t in range(12):
                    o = lp[j, [0, 2]] + rt * s * (lw[j] / 2 + 4 + t * .5 + (lw[j] if s < 0 and N['left'][lane[j]] >= 0 else 0)) + f * R(4)
                    if stand(S_, *o, lp[j, 1], yaw(-f) if S_ != 'k_dive' else 0, 1.1, clear=1.8, trunk=2.5): break
    else:
        for k, p_, r in (('k_traps', .5, 1.35), ('k_traps_b', .4, 1.1), ('k_junk', .5, 1.), ('k_tarp', .5, 1.9), ('k_skiff', .5, 1.9)):
            for t in range(5 if hit(p_) else 0):
                i = pick(); o, a, *_ = at(i, rng.uniform(.05, .95), 1.2 if r < 1.5 else rng.uniform(3, 6))
                if stand(k, *o, y0, a + R(.1), r, house=0, own=r + .4): break
# --- US-1: thirty years of it. Concrete poles down the side the old wooden line is not on, their wires and the drops to the shops; between the shops the tall signs, the marl
# aprons with cars nose in, and the small gear of the roadside, a hundred metres at a time. Outside this stretch there is little but the poles.
US = [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and N['cls'][l] == 2 and N['right'][l] < 0 and lp[ls[l]][2] > 4950 and lp[ls[l]][2] < 6450]
ne = np.array([.7071, -.7071]); nwv = np.array([-.7071, -.7071]); PT = {1: [], -1: []}
for l in US:
    for j in range(ls[l], ls[l + 1]):
        f = ld[j]; rt = np.array([-f[1], f[0]]); d = float(rt @ nwv)
        if abs(d) > .3: PT[1 if d > 0 else -1].append((float(lp[j, [0, 2]] @ ne), j))
for k in PT: PT[k].sort()
# the same two roads on their other edge, along the block that lies between them
PTI = {1: [], -1: []}
for l in [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and N['cls'][l] == 2 and N['left'][l] < 0 and 4950 < lp[ls[l]][2] < 6450]:
    for j in range(ls[l], ls[l + 1]):
        d = float(np.array([-ld[j][1], ld[j][0]]) @ nwv)
        if abs(d) > .3: PTI[1 if d > 0 else -1].append((float(lp[j, [0, 2]] @ ne), j))
for k in PTI: PTI[k].sort()
def at_s(side, s, inner=False):
    """the edge of that road (side: the way its right hand faces), s metres north-east: point, way out off the road, along, height; inner: the edge to the middle block"""
    a = (PTI if inner else PT)[side]; i = min(range(len(a)), key=lambda i: abs(a[i][0] - s)) if a else None
    if i is None or abs(a[i][0] - s) > 40: return None
    j = a[i][1]; f = ld[j].copy(); rt = np.array([-f[1], f[0]]); u = ne - rt * (rt @ ne); u /= np.hypot(*u)
    if inner: rt = -rt
    return lp[j, [0, 2]] + rt * lw[j] / 2 + u * (s - a[i][0]), rt, u, float(lp[j, 1])
TREE = {'palm_royal': (4.0, 17.0), 'palm_coconut': (4.5, 12.0), 'palm_sabal': (2.7, 9.4), 'oak': (6.0, 10.5), 'fig': (6.5, 11.0), 'seagrape': (3.0, 5.0), 'mangrove': (2.5, 4.0), 'poinciana': (6.0, 9.0)}
TR = [(v[0], v[2], v[1], r * v[4], h * v[4]) for tb in (T, GD, X, FO) for k, (r, h) in TREE.items() if k in tb for v in tb[k] if 4900 < v[2] < 6500 and .2 < v[4] < 3]
TRT = cKDTree(np.array([t[:2] for t in TR])) if TR else None
def crowns(p, y):
    """how many crowns a point is inside of"""
    return sum(1 for i in TRT.query_ball_point(p, 8.0) if np.hypot(p[0] - TR[i][0], p[1] - TR[i][1]) < TR[i][3] * .8 and TR[i][2] + TR[i][4] * .4 < y < TR[i][2] + TR[i][4]) if TRT else 0
def off_roofs(a, b, sag, lift=.4):
    """no span through a house or a sign: sampled along its hanging line"""
    for t in np.linspace(.03, .97, 24):
        p = a + (b - a) * t; q = p[[0, 2]]; y = p[1] - sag * 4 * t * (1 - t)
        for i in houses.query(Point(q), predicate='intersects'):
            if y < B['base'][bi[i]] + B['height'][bi[i]] + lift + (1.2 if types[bi[i]] in (5, 6, 18) else 0): return False
        for x, z, top, r in SIGNS:
            if y < top + .25 and np.hypot(q[0] - x, q[1] - z) < r: return False
    return True
wires = []; SIGNS = []
def span(a, b, sag=None): L_ = float(np.hypot(*(b - a)[[0, 2]])); wires.append((*a, *b))
def pole_at(o, y0, yw, lx, ly, lz): c_, s_ = np.cos(yw), np.sin(yw); return np.array([o[0] + c_ * lx + s_ * lz, y0 + ly, o[1] - s_ * lx + c_ * lz])
# tall signs first: the wires must go round them
TALL = dict(k_tall_luna=(7.3, 1.9), k_tall_liq=(7.8, 1.5), k_tall_fish=(5.6, 1.8), k_tall_marine=(6.3, 1.7), k_tall_rooms=(7.6, 1.1), k_tall_dive=(5.8, 1.1), k_tall_multi_a=(5.9, 1.4), k_tall_multi_b=(5.6, 1.4), k_tall_multi_c=(6.3, 1.4), k_sign_diner=(5.2, 1.4), k_sign_bait=(6.5, 2.0), k_sign_motel=(8.3, 1.7), k_sign_gas=(7.0, 1.4))
S0, S1 = float(np.array([-2970, 6030]) @ ne), float(np.array([-2440, 5590]) @ ne)
def outer(o, side):
    """beyond the whole highway on that side: not in the middle strip, not between the arms of a junction"""
    d = {k: min(np.hypot(*(lp[j, [0, 2]] - o)) for _, j in PT[k]) for k in PT}; return d[side] < d[-side] - 5.0
def seen(o, top, p, rt, fwd, y):
    """how many crowns stand between those who drive towards it and the thing"""
    n = 0
    for back in (50, 26, 12):
        e = p - rt * 2.5 - fwd * back
        for t in np.linspace(.15, .93, 12): n += crowns(e + (o - e) * t, y + 1.4 + (top - 1.4) * t)
    return n
def seat(k, side, s, d0, d1, r, turn=0., tries=60, sightline=True, clear=1.6, jig=14.0, top=1.2, inner=False, **kw):
    """the best seen of the places d0..d1 off the road's edge near s, facing who drives up"""
    best = None; found = 0
    for t in range(tries):
        e = at_s(side, s + R(jig) * min(1, t / 6 + .3), inner)
        if e is None: continue
        p, rt, u, y = e; o = p + rt * rng.uniform(d0, d1); fwd = u if side < 0 else -u   # (the way the cars of this side go)
        h = free(*o, y, r=r, clear=clear, **kw)
        if h is None or not (inner or outer(o, side)): continue
        cost = (seen(o, top, p, rt, fwd, y) + crowns(o, h + top * .8) * 4 + (view(o, p - rt * 2 + (o - p) @ fwd * fwd, fwd) * 3 if top > 3 else 0) if sightline else 0) + (np.hypot(*(o - p)) - d0) * .25; found += 1
        if best is None or cost < best[0]: best = (cost, o, h, rt, u, fwd)
        if found >= (14 if sightline else 1): break
    if best is None: return None
    _, o, h, rt, u, fwd = best; put(k, o[0], h, o[1], yaw(-fwd) + turn + R(.05), 1, None, r); return o, h, rt, u
order = {1: ['k_tall_multi_a', 'k_tall_fish', 'k_tall_rooms', 'k_sign_diner', 'k_tall_marine', 'k_tall_multi_c', 'k_tall_liq', 'k_sign_bait', 'k_tall_dive', 'k_tall_multi_b', 'k_sign_gas', 'k_tall_fish', 'k_tall_multi_a', 'k_tall_marine'],
         -1: ['k_tall_dive', 'k_tall_multi_b', 'k_tall_liq', 'k_sign_bait', 'k_tall_multi_c', 'k_sign_diner', 'k_tall_fish', 'k_tall_marine', 'k_tall_multi_a', 'k_tall_rooms', 'k_tall_liq', 'k_tall_multi_b', 'k_sign_motel', 'k_tall_dive']}
luna = np.array([-2821.3, 5808.6]); n = 0
for side in (1, -1):
    if abs(at_s(side, float(luna @ ne))[0] @ np.array([0, 1]) - luna[1]) < 80 and side == (1 if (luna - at_s(1, float(luna @ ne))[0]) @ at_s(1, float(luna @ ne))[1] > 0 else -1):
        got = seat('k_tall_luna', side, float(luna @ ne) + 14, 2.2, 5, 1.5, top=6.1, trunk=2.0, house=.4)
        if got: SIGNS.append((*got[0], got[1] + 7.3, 1.9)); n += 1
    for i, s in enumerate(np.arange(S0 + 18, S1, 47.0)):
        k = order[side][i % len(order[side])]; top, rr = TALL[k]
        got = seat(k, side, s + R(7), 2.1, 7.0, .9, top=top * .8, clear=1.3, trunk=1.6, house=.6)
        if got: SIGNS.append((*got[0], got[1] + top, rr)); n += 1
    for i, s in enumerate(np.arange(S0 + 40, S1 - 20, 62.0)):   # and along the middle block
        k = order[-side][(i * 3 + 2) % len(order[side])]; top, rr = TALL[k]
        got = seat(k, side, s + R(14), 2.1, 6.0, .9, top=top * .8, clear=1.3, trunk=1.6, house=.6, inner=True)
        if got: SIGNS.append((*got[0], got[1] + top, rr)); n += 1
print('tall signs', n, 'strip length', int(S1 - S0))
# every hundred metres of every side: a drive of crushed rock back from the road, cars nose in on limerock at its edge, what a shop sets out there, a boat or a trailer to sell, low grass
BUILT = STRtree([poly[b] for b in bi])
def gravel(o, rt, y, a_=None):
    """one cell of laid rock, where the ground takes it"""
    h_, k_, _ = W.at(o[:1], o[1:], np.array([y])); h_ = h_[0]
    if not np.isfinite(h_) or k_[0] not in (4, 5, 7, 9, 13, 14) or abs(h_ - y) > .9 or road(*o)[0] < 2.3 or W.at(o[:1], o[1:], np.array([h_ + .2]))[1][0] in (0, 6, 8) or BUILT.query(Point(o), predicate='dwithin', distance=.6).size or trunks.query(o)[0] < 1.4 or LOT.distance(Point(o)) < 3: return False
    if any(np.hypot(o[0] - a, o[1] - b) < 1.6 for a, b in DRIVES): return True
    out.setdefault(pickn('k_drive_a', 'k_drive_b'), []).append((o[0], float(h_), o[1], (yaw(rt) + (np.pi if hit(.5) else 0) + R(.06)) % (2 * np.pi), 1, rng.random())); DRIVES.append((o[0], o[1])); return True
def bay(side, inner, s, n):
    """n places nose in, side by side: how many took"""
    e = at_s(side, s, inner)
    if e is None: return 0
    p, rt, u, y = e; d = rng.uniform(4.3, 5.4); got = 0; k0 = R(.05)
    for q in range(n):
        o = p + u * ((q - (n - 1) / 2) * rng.uniform(2.8, 3.3)) + rt * (d + R(.3))
        if not (inner or outer(o, side)) or LOT.distance(Point(o)) < 8: continue
        if car(*o, y, yaw(rt) + k0 + R(.06), .3):
            got += 1
            for dd in (-2.0, .8, 3.4):
                for uu in (-1.3, 1.3): gravel(o + rt * dd + u * uu + rng.normal(0, .25, 2), rt, y)
    return got
def drive(side, inner, s):
    for t in range(14):
        e = at_s(side, s + R(3 + t * 2), inner)
        if e is None: continue
        p, rt, u, y = e; cells = [p + rt * d + u * a for d in (2.6, 5.6, 8.6, 11.6) for a in (-1.5, 1.5)]
        if not (inner or outer(cells[-1], side)): continue
        h_, k_, _ = W.at(np.array([c_[0] for c_ in cells]), np.array([c_[1] for c_ in cells]), np.full(8, y))
        ok = [bool(np.isfinite(a) and k in (4, 5, 7, 9, 13, 14) and abs(a - y) < .9 and road(*c_)[0] > 2.3 and not BUILT.query(Point(c_), predicate='dwithin', distance=.6).size and trunks.query(c_)[0] > 1.4) for c_, a, k in zip(cells, h_, k_)]
        if sum(ok) < 5 or not (ok[0] or ok[1]): continue
        for c_, o_ in zip(cells, ok): o_ and gravel(c_ + rng.normal(0, .2, 2), rt, y)
        return True
    return False
gear = [('k_ice', .8), ('k_lp', .7), ('k_newsbox', .7), ('k_payphone', .45), ('k_kayaks', 1.4), ('k_plywood', .7), ('k_junk', .9)]; nc = nd_ = ng_ = nb = nm = 0
for side in (1, -1):
    for inner, cars_, ndr in ((False, 4, 1), (True, 3, 1)):
        for i, s0 in enumerate(np.arange(S0, S1 - 30, 100.0)):
            share = min(1.0, (S1 - s0) / 100.0)
            if rng.random() < share or i == 0: nd_ += drive(side, inner, s0 + rng.uniform(15, 85) * share)
            want = int(round(cars_ * share)); got = 0
            for t in range(60):
                if got >= want: break
                got += bay(side, inner, s0 + rng.uniform(4, 96) * share, min(want - got, int(rng.integers(1, 4))))
            nc += got
            # what a shop sets out at the edge of its lot, between the bays
            for q in rng.permutation(len(gear))[:(3 if inner else 5)]:
                k, r_ = gear[q]
                for t in range(8):
                    e = at_s(side, s0 + rng.uniform(0, 100) * share, inner)
                    if e is None: continue
                    p, rt, u, y = e; c_ = p + rt * rng.uniform(3.2, 7.5)
                    if stand(k, *c_, y, yaw(-rt) + R(.08), r_, clear=2, trunk=r_ + .4, house=.15):
                        ng_ += 1; [gravel(c_ + u * a + rt * b + rng.normal(0, .25, 2), rt, y) for a, b in ((-.9, -.6), (.9, .5))]; break
            # a boat for sale or a trailer, side on to the road
            if not inner or i % 2:
                k = ('k_forsale', 'k_boat_trailer_b', 'k_boat_trailer', 'k_forsale')[(i + (side > 0) + 2 * inner) % 4]
                for t in range(3):
                    got_ = seat(k, side, s0 + rng.uniform(10, 90) * share, 3.6, 7.0, 3.3,   # (3.3: a hull and its tongue are long, no car in them)
                         turn=R(.2) + (np.pi if hit(.5) else 0), sightline=False, clear=1.6, jig=12, trunk=2.0, inner=inner)
                    if got_: o_, h_, rt_, u_ = got_; nb += 1; [gravel(o_ + u_ * a + rng.normal(0, .25, 2), rt_, h_) for a in (-2.4, 0, 2.4)]; break
            # low muhly in its clumps, and the litter and cone of the shoulder
            for g in range(3 if inner else 5):
                e = at_s(side, s0 + rng.uniform(0, 100) * share, inner)
                if e is None: continue
                p, rt, u, y = e; c_ = p + rt * rng.uniform(1.9, 6.0)
                for t in range(int(rng.integers(2, 7))):
                    o = c_ + u * R(1.5) + rt * R(.7)
                    nm += stand('bush_muhly', *o, y, rng.uniform(0, 6.28), .45, sc=rng.uniform(.5, .95), clear=1.2, own=.6, house=.2)
            for q in range(int(rng.integers(1, 4))):
                e = at_s(side, s0 + rng.uniform(0, 100) * share, inner)
                if e is None: continue
                p, rt, u, y = e; c_ = p + rt * rng.uniform(1.8, 3.0); h_ = free(*c_, y, r=.25, clear=1.4)
                h_ is not None and put('cone_tall' if q == 0 and hit(.3) else 'k_litter', c_[0], h_, c_[1], rng.uniform(0, 6.28), 1, None, .2)
print('parked on the rock', nc, 'drives', nd_, 'gear', ng_, 'boats and trailers', nb, 'muhly', nm)
for side, k, s, d0, d1, r in ((1, 'k_shelter', .22, 2.6, 4.0, 1.8), (-1, 'k_shelter', .71, 2.6, 4.0, 1.8)):
    print(k, bool(seat(k, side, S0 + (S1 - S0) * s, d0, d1, r, sightline=False, clear=1.3, jig=30, trunk=r)))
# small print: five and more to every hundred metres a side
ns = 0; small = ['k_route', 'k_plank0', 'k_plywood', 'sign_speed', 'k_plank3', 'k_mm0', 'k_plank6', 'k_plank1', 'sign_nopark', 'k_plank7', 'k_plywood', 'k_plank2', 'k_route', 'k_plank4', 'k_mm1', 'k_plank5']
for side in (1, -1):
    for inner, step in ((False, 19.0), (True, 31.0)):
        for i, s in enumerate(np.arange(S0 + 6, S1, step)):
            k = small[(i * 3 + (side > 0) * 5 + 2 * inner) % len(small)]; got = seat(k, side, s + R(4), 1.7, 4.0, .35, top=1.6, turn=R(.14), clear=1.3, jig=6, trunk=.8, house=.3, sightline=False, inner=inner); ns += got is not None
            if hit(.3): seat(pickn('cone_tall', 'k_litter', 'k_litter', 'k_culvert'), side, s + 8, 2.0, 3.2, .3, turn=np.pi / 2, clear=1.5, sightline=False, jig=4, trunk=.6, inner=inner)
print('small signs', ns)
# the yellow store has its board over the door
pl_ = poly.get(10784)
if pl_ is not None:
    P = B['pts'][st[10784]:st[10785]].astype(float); E = [(P[i], P[(i + 1) % len(P)], B['front'][st[10784] + i], B['gap'][st[10784] + i]) for i in range(len(P))]   # the same wall keys_look.ts takes for the front
    p, q, *_ = max(E, key=lambda e: e[2] * 30 + min(np.hypot(*(e[1] - e[0])), 25) + min(e[3], 20) * .4); u = (q - p) / np.hypot(*(q - p)); nn = np.array([-u[1], u[0]]); m_ = p + (q - p) * .47
    if pl_.contains(Point(m_ + nn * .5)): nn = -nn
    put('k_lunaboard', *(m_ + nn * .09)[:1], float(B['base'][10784]) + min(3.24, B['height'][10784] - .8), (m_ + nn * .09)[1], yaw(nn), 1, None, .2); print('luna board', (m_ + nn * .09).round(1), round(float(B['height'][10784]), 1))
# before the two shops of the story: what stands against such a wall, clear of the door and of who waits there
for b_, L_ in ((10784, (('k_ice', .10, .62, 1., 0), ('k_newsbox', .245, .5, .4, .08), ('k_lp', .905, .62, .8, 0), ('k_bench', .70, .55, .8, .05), ('k_buckets', .335, .6, .4, .5))),
               (10698, (('k_ice', .338, .62, 1., .03), ('k_bench', .672, .6, .8, .04), ('k_newsbox', .465, .5, .4, -.1), ('k_lp', .06, .62, .8, 0), ('k_picnic', .62, 4.6, 1.2, .4), ('k_picnic', .80, 5.2, 1.2, -.3)))):
    if b_ not in poly: continue
    P = B['pts'][st[b_]:st[b_ + 1]].astype(float); E = [(P[i], P[(i + 1) % len(P)], B['front'][st[b_] + i], B['gap'][st[b_] + i]) for i in range(len(P))]
    p, q, *_ = max(E, key=lambda e: e[2] * 30 + min(np.hypot(*(e[1] - e[0])), 25) + min(e[3], 20) * .4); u = (q - p) / np.hypot(*(q - p)); nn = np.array([-u[1], u[0]])
    if poly[b_].contains(Point((p + q) / 2 + nn * .5)): nn = -nn
    for k_, s_, d_, r_, t_ in L_: o_ = p + (q - p) * s_ + nn * d_; put(k_, o_[0], float(W.at(o_[:1], o_[1:], np.array([float(B['base'][b_])]))[0][0]), o_[1], yaw(nn) + t_, 1, None, r_); print('before', b_, k_, o_.round(1))
# the poles: every 45 m, where the crowns and the roofs let them
PL = []; s = float((np.array([-3400, 6420]) @ ne)); end = float(np.array([-2000, 5040]) @ ne); k = 0
while s < end:
    best = None
    for ds, d in ((0, 2.6), (0, 3.6), (-4, 2.6), (4, 2.6), (0, 4.8), (-4, 4.4), (4, 4.4), (0, 6.4), (-8, 2.6), (8, 2.6), (0, 8.5), (-8, 7.5), (8, 7.5), (-12, 3), (12, 3)):
        e = at_s(1, s + ds)
        if e is None: continue
        p, rt, u, y = e; o = p + rt * d; h_, kd_, _ = W.at(o[0] + np.array([0, .5, -.5, 0, 0]), o[1] + np.array([0, 0, 0, .5, -.5]), np.full(5, y)); h = h_[0]
        if np.isin(kd_, (0, 6, 8)).any() or not np.isfinite(h) or abs(h - y) > 1.6 or h < .3 or road(*o)[0] < 1.4 or houses.query(Point(o), predicate='dwithin', distance=1.6).size or trunks.query(o)[0] < 1.0 or taken.query(o)[0] < .8 or near_mine(*o, .5) or LOT.contains(Point(o)): continue
        cost = crowns(o, h + 13.5) * 6 + crowns(o, h + 8) * 2 + abs(ds) * .1 + abs(d - 2.8) * .5 + (0 if outer(o, 1) else 3)
        if PL:
            a_, yb = PL[-1][0], PL[-1][1]
            for t in (.2, .4, .6, .8): cost += crowns(a_ + (o - a_) * t, yb + 13) * 2 + crowns(a_ + (o - a_) * t, yb + 7.6) * .5
            if not off_roofs(np.array([a_[0], yb + 7.4, a_[1]]), np.array([o[0], h + 7.4, o[1]]), .8): cost += 30
        if best is None or cost < best[0]: best = (cost, o, float(h), u, rt, s + ds)
    if best is None: s += 12; continue
    _, o, h, u, rt, sb = best; yw = yaw(u); can = k % 4 == 2
    put('k_cpole_t' if can else 'k_cpole', o[0], h - .05, o[1], yw, 1, None, .4); PL.append((o, h, yw, -1. if (np.cos(yw) * -rt[0] - np.sin(yw) * -rt[1]) < 0 else 1., rt)); s = sb + 45 + R(2.0); k += 1
print('concrete poles', len(PL), 'crowns at the top wires', sum(crowns(o, h + 13.5) for o, h, *_ in PL), 'at the cables', sum(crowns(o, h + 8) for o, h, *_ in PL))
for (a, ya, wa, sa, _), (b, yb_, wb, sb_, _) in zip(PL, PL[1:]):
    if np.hypot(*(b - a)) > 95: continue
    for lx, ly, lz in ((-.86, 13.72, .15), (.86, 13.72, .15), (0, 14.29, 0)): wires.append((*pole_at(a, ya, wa, lx, ly, lz), *pole_at(b, yb_, wb, lx, ly, lz)))
    for off, ly in ((.2, 8.2), (.24, 8.1), (.215, 8.16), (.2, 7.5)): wires.append((*pole_at(a, ya, wa, off * sa, ly, 0), *pole_at(b, yb_, wb, off * sb_, ly - (.05 if off > .2 else 0), 0)))
# the drops: from the nearest pole, concrete or the old wooden ones across, to the front of every shop and works by the road
WP = [(np.array([v[0], v[2]]), float(v[1])) for v in KEY(X)['powerpole'] if 4950 < v[2] < 6450]; PW = [(o, h + 8.3) for o, h, *_ in PL] + [(o, h + 8.4) for o, h in WP]; PWT = cKDTree(np.array([p[0] for p in PW])); nd = 0
for b in bi:
    pg = poly[b]; c = np.array(pg.centroid.coords[0])
    if types[b] not in (4, 11, 13) or road(*c)[0] > 45 or not 4950 < c[1] < 6450: continue
    d_, ii = PWT.query(c, k=6)
    for d, i in zip(d_, ii):
        if d > 48: break
        o, yo = PW[i]; q = np.array(pg.exterior.interpolate(pg.exterior.project(Point(o))).coords[0]); q = q + (c - q) / max(1e-6, np.hypot(*(c - q))) * .1
        a_ = np.array([o[0], yo, o[1]]); e_ = np.array([q[0], float(B['base'][b] + min(B['height'][b], 6.0) - .25), q[1]]); L_ = np.hypot(*(q - o)); mid = road(*((o + q) / 2))[0]
        ray = LineString([o, q]); blocked = any(j != bi.index(b) and ray.intersects(poly[bi[j]]) for j in houses.query(ray))
        if L_ < 4 or blocked or not off_roofs(a_, a_ + (e_ - a_) * .93, L_ * .017, .15): continue
        wires.append((*a_, *e_)); wires.append((*(a_ + (0, -.18, 0)), *(e_ + (0, -.1, 0)))); nd += 1; break
print('drops to shops', nd, 'wire spans', len(wires))
# --- cars before the shops, for life/parked.ts (rows as `parked` in things.binz); the homes have theirs above
old = [tuple(v[[0, 2]]) for v in KEY(T)['parked']]
for b in bi:
    y = yard(b); pg = poly[b]; c = np.array(pg.centroid.coords[0]); dr, j = road(*c)
    if y != 'shop' or LOT.contains(Point(c)) or dr > 48: continue
    f = ld[j]; rt = np.array([-f[1], f[0]]); s = np.sign((c - lp[j, [0, 2]]) @ rt); y0 = float(B['base'][b]); away = yaw(rt * s)
    e0 = c - rt * s * min(dr * .5, 14); n = int(rng.integers(1, 3 + int(pg.area > 300) * 4)); k0 = rng.uniform(-2, 2)
    for t in range(30):
        if n <= 0: break
        o = c + f * (k0 + int(rng.integers(-7, 8)) * 3.1) - rt * s * (np.sqrt(pg.area) * .5 + rng.uniform(3.2, 5.2)); n -= car(*o, y0, away + R(.04), .7)
print('cars', len(out.get('parked', [])))
# --- the lobster by the road, before the shell shop nearest to the highway; a few billboards
BL = cKDTree(np.concatenate([lp[ls[l]:ls[l + 1]][:, [0, 2]] for l in big])); num = lambda P: int((np.floor((P[:, 0].min() + P[:, 0].max()) / 2 / 9) * 7 + np.floor((P[:, 1].min() + P[:, 1].max()) / 2 / 9) * 11) % 42)
sh = sorted((BL.query(poly[b].centroid.coords[0])[0], b) for b in bi if types[b] == 4 and poly[b].area < 560 and -2850 < poly[b].centroid.x < -1950); sh = sorted(sh, key=lambda q: (num(B['pts'][st[q[1]]:st[q[1] + 1]]) not in (6, 3, 18)) * 60 + q[0]); ok = False
for d0, b in sh[:12]:
    c = np.array(poly[b].centroid.coords[0]); j = idx[LT.query(c, k=1)[1]]; q = BL.data[BL.query(c)[1]]
    for t in range(400):
        o = q + (c - q) * rng.uniform(.2, .7) + rng.normal(0, 7, 2)
        if stand('k_lobster', *o, B['base'][b], yaw(q - o) + .35, 1.7, clear=2.6, trunk=3.4, house=1.2, own=3): ok = True; print('lobster', o.round(1), num(B['pts'][st[b]:st[b + 1]])); break
    if ok: break
for x, z in ((-2790, 5830), (-2230, 5290), (-2040, 5120), (-3120, 6170)):
    for t in range(300):
        q, i = BL.query([x + R(30), z + R(30)]); p = BL.data[i]; j = idx[LT.query(p)[1]]; f = ld[j]; rt = np.array([-f[1], f[0]]); o = p + rt * rng.uniform(9, 17)
        if stand('billboard', *o, lp[j, 1], yaw(-f) + .12, 2.2, clear=4, trunk=5, house=3): break
# --- the filling stations: pumps under their roofs, prices by the road; the motels' sign
for b in [b for b in bi if types[b] == 13]:
    P = B['pts'][st[b]:st[b + 1]].astype(float); r = poly[b].minimum_rotated_rectangle; q = np.array(r.exterior.coords)[:4]; e = [q[1] - q[0], q[2] - q[1]]; e = max(e, key=lambda v: np.hypot(*v)); Lr = np.hypot(*e); u = e / Lr; c = np.array(r.centroid.coords[0]); n = 3 if Lr > 20 else 2
    for t in range(n): o = c + u * (t - (n - 1) / 2) * Lr / n; h = W.at(o[:1], o[1:], np.array([B['base'][b] + .3]))[0][0]; np.isfinite(h) and put('k_pump', o[0], float(h), o[1], yaw(np.array([u[1], -u[0]])), r=1)
    dr, j = road(*c); f = ld[j]; rt = np.array([-f[1], f[0]]); s = np.sign((c - lp[j, [0, 2]]) @ rt)
    for t in range(26):
        o = c + rng.normal(0, 14, 2); d2, j2 = road(*o)
        if 2 < d2 < 9 and stand('k_sign_gas', *o, B['base'][b], yaw(-ld[j2]), 1.6, trunk=2.6): break
mot = 0
for x, z in ((-2663, 5553), (-3204, 6116)):
    q = min((l for l in big), key=lambda l: np.hypot(lp[ls[l]:ls[l + 1], 0] - x, lp[ls[l]:ls[l + 1], 2] - z).min()); s = np.arange(ls[q], ls[q + 1]); j = s[np.hypot(lp[s, 0] - x, lp[s, 2] - z).argmin()]; f = ld[j]; rt = np.array([-f[1], f[0]]); sd = np.sign((np.array([x, z]) - lp[j, [0, 2]]) @ rt)
    for t in range(200):
        o = lp[j, [0, 2]] + rt * (sd * (lw[j] / 2 + 4 + rng.uniform(0, 5)) + (0 if sd > 0 else -22 * rng.random())) + f * R(18)
        if t < 150 and view(o, lp[j, [0, 2]] + (o - lp[j, [0, 2]]) @ f * f, f) > t // 60: continue
        if stand('k_sign_motel', *o, lp[j, 1], yaw(-f), 1.7, clear=2, trunk=2.6): mot += 1; break
print('motel signs', mot)
# --- the marina
quay = lambda x, z: W.at(np.array([x]), np.array([z]), np.array([1.5]))
def some(k, n, box, r, a, tries=400, **kw):
    m = 0
    for t in range(tries):
        if m >= n: break
        x, z = rng.uniform(box[0], box[1]), rng.uniform(box[2], box[3]); m += stand(k, x, z, 1.5, a() if callable(a) else a, r, **kw)
    return m
def shore(x, z, r=2.2):
    """nearest way to the water, if it is within r"""
    for d in np.linspace(.5, r, 5):
        for a in np.arange(12) * np.pi / 6:
            h = W.at(np.array([x + np.sin(a) * d]), np.array([z + np.cos(a) * d]), np.array([1.6]))[0][0]
            if not np.isfinite(h) or h < .2: return a, d
    return None
MB = (-2585, -2455, 6245, 6470); print('racks', some('k_rack', 4, MB, 5.2, lambda: Q * int(rng.integers(2)), clear=2, trunk=4), 'racks', some('k_rack', 2, (-1580, -1490, 5270, 5350), 5.2, 0., clear=2, trunk=4))
# six places in ten on the shelves hold a boat
held = 0
for x, y, z, a, *_ in out.get('k_rack', []):
    T_ = turn((x, z), a)
    for lev in (.72, 3.22, 5.72):
        for dx in (-3.85, -1.35, 1.35, 3.85):
            if rng.random() > .62: continue
            o = T_(dx + R(.05), -.4 + R(.18)); out.setdefault('k_racked', []).append((o[0], y + lev, o[1], (a + (np.pi if rng.random() < .25 else 0) + R(.02)) % (2 * np.pi), rng.uniform(.93, 1.02), rng.random())); held += 1
    for d, da in ((6.0, 0), (7.5, .5), (-6.5, np.pi)):   # before a rack stands the truck that takes them down, where there is room
        o = T_(R(2.0), d)
        if len(out.get('k_forklift', [])) < 2 and stand('k_forklift', *o, y, a + np.pi + da, 1.7, clear=.8, trunk=2.0): break
print('boats on shelves', held)
def one(k, box, r, a, tries=900, **kw):
    for t in range(tries):
        x, z = rng.uniform(box[0], box[1]), rng.uniform(box[2], box[3])
        if stand(k, x, z, 1.5, a() if callable(a) else a, r, **kw): return out[k][-1]
    return None
any_a = lambda: Q * int(rng.integers(4)) + R(.06)
# the yard where hulls are washed and mended
one('k_washpad', MB, 3.4, any_a, clear=1.0, house=1.5)
for t in range(3):
    p = one('k_stands', MB, 2.6, any_a, clear=1.2)
    if p: out.setdefault('k_racked', []).append((p[0], p[1] + .46, p[2], p[3], 1.0, rng.random()))
one('k_icehouse', (-2590, -2500, 6255, 6420), 2.0, any_a, clear=1.5, trunk=2.0)
for t in range(12):
    p = one('k_ropecoil', MB, .7, lambda: rng.uniform(0, 6.28))
    if p: commit(lay([('k_buckets', 1.1, .3, 1, .45), ('k_floats', -1.0, -.2, 0, .4)], (p[0], p[2]), p[3], 1.5))
n = 0
for t in range(3000):   # power pedestals along the water
    if n >= 9: break
    x, z = rng.uniform(-2620, -2440), rng.uniform(6260, 6460); s_ = shore(x, z, 1.6)
    if s_ and all(np.hypot(x - q[0], z - q[2]) > 9 for q in out.get('k_pedestal', [])): n += stand('k_pedestal', x, z, 1.5, s_[0], .3, own=1.0, kinds=(1, 2, 7, 12, 13, 9, 5, 4))
print('pedestals', n)
n = 0
for t in range(6000):
    x, z = rng.uniform(-2620, -2440), rng.uniform(6260, 6460); s = shore(x, z)
    if s is None: continue
    if stand(('k_clean', 'k_pump', 'k_clean', 'k_catch', 'k_pump', 'k_clean')[n % 6], x, z, 1.5, s[0] + (np.pi if n % 6 == 3 else 0), 1.2, own=9, kinds=(1, 2, 7, 12, 13, 9, 5, 4)):
        if n % 6 in (0, 2, 5): [stand('k_pelican', x + rng.uniform(-2.6, 2.6), z + rng.uniform(-2.6, 2.6), 1.5, rng.uniform(0, 6.28), .25, own=.5, kinds=(1, 2, 7, 12, 13, 9, 5, 4)) for _ in range(5)]
        n += 1
    if n >= 11: break
print('quay', n, 'traps', some('k_traps', 14, MB, 1.4, lambda: Q * int(rng.integers(4)) + R(.05)), some('k_skiff', 9, MB, 2.0, lambda: Q * int(rng.integers(4)) + R(.1), clear=1.6), some('k_tarp', 5, MB, 2.0, lambda: rng.uniform(0, 6.28)))
for t in range(300):
    j = LT.query([-2598 + R(3), 6330 + R(30)])[1]; j = idx[j]; f = ld[j]; rt = np.array([-f[1], f[0]]); s = 1 if rt[0] > 0 else -1
    if stand('k_sign_marina', *(lp[j, [0, 2]] + rt * s * (lw[j] * (1.5 if s < 0 else .5) + 4)), lp[j, 1], yaw(-f), 1.9, clear=1.4, trunk=2.4): break
# the sloop that the surge set on the flats, seen from the porch of the house; and the lobster boats lying at the marina
o = np.array([-2943.5, 5754.9]) - np.array([.8115, -.5843]) * 38 - np.array([.5843, .8115]) * 16; put('k_wreck', o[0], .34, o[1], yaw(np.array([.8115, -.5843])) + .12, 1, .5, 6.5)
n = 0
for t in range(4000):
    if n >= 2: break
    x, z = rng.uniform(-2600, -2450), rng.uniform(6250, 6450); ring = [W.at(np.array([x + np.sin(a) * d]), np.array([z + np.cos(a) * d]), np.array([1.6]))[0][0] for d in (0, 3.0, 4.6) for a in np.arange(8) * np.pi / 4]
    ring = np.array([h if np.isfinite(h) else -9 for h in ring])
    s_ = shore(x, z, 9.0)
    if (ring < -.8).all() and s_ and np.hypot(x + 2522, z - 6294) > 9 and BT.query([x, z])[0] > 8 and not near_mine(x, z, 8): put('k_workboat', x, 0., z, s_[0] + np.pi / 2, 1, None, 5); n += 1
print('workboats', n)
# the yard is crushed rock where boats are moved, not lawn; more of them hauled out, and lines and pails left on the docks
for k_, n_, r_ in (('k_boat_trailer', 3, 2.2), ('k_boat_tarp', 2, 2.0), ('k_traps_b', 4, 1.0), ('k_pilings', 3, .8), ('k_tarproll', 3, .7), ('k_junk', 3, .8)):
    some(k_, n_, MB, r_, any_a, clear=1.4)
ng = 0
for k_, v_ in [(k_, list(out.get(k_, []))) for k_ in ('k_rack', 'k_washpad', 'k_stands', 'k_icehouse', 'k_boat_trailer', 'k_boat_tarp', 'k_forklift')]:
    for x, y, z, a, *_ in v_:
        if not (MB[0] - 10 < x < MB[1] + 10 and MB[2] - 10 < z < MB[3] + 10): continue
        T_ = turn((x, z), a)
        for dx in np.arange(-6, 6.1, 3.0) if k_ == 'k_rack' else (-2.0, 1.0):
            for dz in (-3.6, .4, 4.4, 8.4) if k_ == 'k_rack' else (-2.6, 1.6):
                o = T_(dx + R(.4), dz + R(.4)); h_, kd, _ = W.at(o[:1], o[1:], np.array([y]))
                if np.isfinite(h_[0]) and kd[0] in (9, 5, 4) and abs(h_[0] - y) < .4 and road(*o)[0] > 1.5 and not houses.query(Point(o), predicate='dwithin', distance=.8).size and not any(np.hypot(o[0] - q_[0], o[1] - q_[1]) < 2.4 for q_ in DRIVES):
                    out.setdefault(pickn('k_drive_a', 'k_drive_b'), []).append((o[0], float(h_[0]), o[1], (a + R(.5)) % (2 * np.pi), 1.15, rng.random())); DRIVES.append((o[0], o[1])); ng += 1
nq = 0
for t in range(20000):
    if nq >= 18: break
    x, z = rng.uniform(-2600, -2450), rng.uniform(6260, 6440); h_, kd, _ = W.at(x + np.array([0, .7, -.7, 0, 0]), z + np.array([0, 0, 0, .7, -.7]), np.full(5, 1.0))
    if not (np.isfinite(h_).all() and (kd == 12).all()) or near_mine(x, z, 2.6) or taken.query([x, z])[0] < .9 or np.hypot(x + 2522, z - 6294) < 5: continue
    put(('k_ropecoil', 'k_buckets', 'k_ropecoil', 'k_floats', 'k_traps_b')[nq % 5], x, float(h_[0]), z, rng.uniform(0, 6.28), 1, None, .6); nq += 1
print('yard gravel', ng, 'on the docks', nq)
# --- canals and the bay: boats on lifts beside the walls, birds and iguanas on them, reef stone on bare shores
sea = bx.read(P_ + 'ground/lines.binz')[0]['sea'].astype(float); sea = sea[sea[:, 1] > Z0]; cnt = 0; wh = lambda p, y=1.: W.at(p[:, 0], p[:, 1], np.full(len(p), y))[0]
for w in sea:
    p, q, top = w[:2], w[2:4], w[5]; Ls = np.hypot(*(q - p))
    if Ls < 1.5: continue
    u = (q - p) / Ls; n = np.array([u[1], -u[0]]); m = (p + q) / 2; h = wh(np.array([m + n * 2.5, m - n * 2.5]), top); wet = ~np.isfinite(h) | (h < .1)
    if wet[0] == wet[1]: continue
    n = n if wet[0] else -n; hd = houses.query(Point(m), predicate='dwithin', distance=32)
    if .8 < top < 2.4 and Ls > 6 and len(hd) and hit(.34):
        o = p + u * rng.uniform(3, Ls - 3) + n * 2.6; k = np.array([o + u * a + n * d for a in (-4, -2, 0, 2, 4) for d in (-1.3, 0, 1.6, 3)]); h = wh(k, 1.2)
        if (~np.isfinite(h) | (h < -.6)).all() and BT.query(o)[0] > 6.5 and not near_mine(*o, 9) and not LOT.buffer(16).contains(Point(o)): put('k_lift', o[0], 0., o[1], yaw(u if hit(.5) else -u), 1, None, 5); cnt += 1
    for k, p_, r in (('k_iguana', .05, .3), ('k_pelican', .035, .3), ('k_egret', .03, .3)):
        if hit(p_ * min(1, Ls / 12) * 2): o = p + u * rng.uniform(.3, max(.4, Ls - .3)) - n * .28; h = wh(o[None], top)[0]; np.isfinite(h) and not near_mine(*o, 1.5) and road(*o)[0] > 1.5 and not LOT.contains(Point(o)) and put(k, o[0], float(h), o[1], yaw(u) + (0 if k == 'k_iguana' else Q) + R(.5), rng.uniform(.8, 1.1), None, .3)
print('lifts', cnt); mg = np.concatenate([KEY(T)['mangrove'], KEY(GD)['mangrove']]); n = 0
for x, y, z, *_ in mg[rng.permutation(len(mg))][:900]:
    a = rng.uniform(0, 6.28); o = np.array([x + np.sin(a) * rng.uniform(2, 6), z + np.cos(a) * rng.uniform(2, 6)]); h = wh(o[None], 1.)[0]
    if not np.isfinite(h) or not -.5 < h < .9 or road(*o)[0] < 2 or near_mine(*o, 1.4) or LOT.contains(Point(o)): continue
    k = ('k_rock_b', 'k_rock_a', 'k_rock_c', 'k_egret')[int(rng.choice(4, p=[.25, .35, .32, .08]))]; put(k, o[0], float(h) - (.12 if k != 'k_egret' else 0), o[1], rng.uniform(0, 6.28), rng.uniform(.7, 1.35) if k != 'k_egret' else 1, None, .8); n += 1
n = 0
for x, y, z, *_ in mg[rng.permutation(len(mg))]:   # young mangroves before the old ones, out in the shallows
    a = rng.uniform(0, 6.28); o = np.array([x + np.sin(a) * rng.uniform(1.6, 5.5), z + np.cos(a) * rng.uniform(1.6, 5.5)]); h = wh(o[None], 1.)[0]
    if not np.isfinite(h) or not -.75 < h < .12 or road(*o)[0] < 4 or near_mine(*o, 1.3) or LOT.buffer(8).contains(Point(o)) or BT.query(o)[0] < 5: continue
    put('mangrove', o[0], float(h) - .03, o[1], rng.uniform(0, 6.28), rng.uniform(.34, .72), None, .8); n += 1
    if n > 900: break
print('mangroves', n)
for t in range(260):   # the foot of the bridge lies in broken reef
    a, d = rng.uniform(0, 6.28), rng.uniform(4, 34); o = np.array([-1762 + np.sin(a) * d, 4820 + np.cos(a) * d]); h = wh(o[None], 1.)[0]
    if np.isfinite(h) and -.8 < h < 1.6 and road(*o)[0] > 1.8 and not near_mine(*o, .9): put('k_rock_b' if hit(.55) else 'k_rock_a', o[0], float(h) - .15, o[1], rng.uniform(0, 6.28), rng.uniform(.6, 1.3), None, .5)
print('stones', n)
# --- lamps on some of the power poles
pl = KEY(X)['powerpole']; rng.shuffle(pl); on = []
for x, y, z, *_ in pl:
    d, j = road(x, z); q = lp[j, [0, 2]] - np.array([x, z])
    if d < 9 and all(np.hypot(x - a, z - b) > 105 for a, b in on): on.append((x, z)); out.setdefault('k_arm', []).append((x, y, z, yaw(q), 1, .5))
# --- green: weeds in the gravel, thatch palms and shrubs along the plots
n = 0; hc = np.array([poly[b].centroid.coords[0] for b in bi]); HT = cKDTree(hc)
for t in range(26000):
    b = hc[int(rng.integers(len(hc)))]; o = b + rng.normal(0, 17, 2); dr, j = road(*o)
    if dr < .5 or dr > 45: continue
    v = rng.random(); k, r, sc = ('tuft', .15, rng.uniform(.7, 1.5)) if v < .66 else ('bush_muhly', .5, rng.uniform(.6, 1.1)) if v < .74 else ('bush_seagrape', .9, rng.uniform(.55, 1.0)) if v < .88 else ('palm_sabal', 1.3, rng.uniform(.38, .55)) if v < .95 else ('plant_agave', .7, rng.uniform(.8, 1.3))
    if (k == 'tuft' and near_mine(*o, .5)) or any(abs(o[0] - a) < 3 and np.hypot(o[0] - a, o[1] - b_) < 1.7 for a, b_ in DRIVES): continue
    n += stand(k, *o, lp[j, 1], rng.uniform(0, 6.28), r, sc=sc, own=r + .2, clear=.35 if k == 'tuft' else 2.0, house=.1, kinds=(4, 5, 9, 14))
for l in big:   # shrubs that nobody planted, between the highway and the plots
    for p, f, j in walk(l, 9, 3):
        rt = np.array([-f[1], f[0]]); o = p[[0, 2]] + rt * (lw[j] / 2 + rng.uniform(5.5, 16)) + f * R(3)
        if spot(o[0] / 60, o[1] / 60, 3) < .45: continue
        for t in range(int(rng.integers(1, 5))): q = o + rng.normal(0, 1.7, 2); k, r, sc = (('bush_seagrape', .8, rng.uniform(.6, 1.05)), ('bush_green', .8, rng.uniform(.7, 1.2)), ('bush_muhly', .5, 1.), ('palm_sabal', 1.2, rng.uniform(.38, .5)), ('bush_croton', .6, 1.))[int(rng.choice(5, p=[.42, .24, .16, .12, .06]))]; n += stand(k, *q, p[1], rng.uniform(0, 6.28), r, sc=sc, own=r + .1, clear=3.2, house=1.)
print('green', n)
# --- last look at what stands in what: `free` knows circles, but a car, a kayak rack and a hull are long. Here with their true outlines: nothing through a car, nothing long through another thing,
# nothing on the pavement (13). What is wrong moves to the nearest place that is right; where there is none it goes. (No rng: all else stays where it was.)
KD = json.load(open(P_ + 'props/kinds.json')); KD['parked'] = dict(lo=[-.95, 0, -2.45], hi=[.95, 1.5, 2.45]); LONG = ('k_kayaks', 'k_boat_trailer', 'k_boat_trailer_b', 'k_forsale'); FIX = ('k_tall', 'k_rail', 'k_plank', 'k_picket', 'k_gate', 'k_lift', 'k_shed', 'k_cpole', 'k_coral', 'k_lamp', 'k_shelter', 'k_pump', 'k_lattice', 'k_arm', 'k_line')
def outline(k, x, z, a, sc=1., n=0):
    (x0, _, z0), (x1, _, z1) = KD[k]['lo'], KD[k]['hi']; c, s_ = np.cos(a), np.sin(a); U = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)] if not n else [(u, w) for u in np.linspace(x0, x1, n) for w in np.linspace(z0, z1, 2 * n + 1)]
    return np.array([(x + (u * c + w * s_) * sc, z + (w * c - u * s_) * sc) for u, w in U])
rows = [[k, i, *map(float, v[:5])] for k, l in out.items() if (k == 'parked' or k.startswith('k_')) and k in KD and KD[k]['hi'][1] > .3 and not k.startswith(('k_drive', 'k_rock', 'k_litter')) for i, v in enumerate(l)]
C_ = np.array([(q[2], q[4]) for q in rows]); Y_ = np.array([q[3] for q in rows]); RAD = np.array([np.hypot(max(-KD[q[0]]['lo'][0], KD[q[0]]['hi'][0]), max(-KD[q[0]]['lo'][2], KD[q[0]]['hi'][2])) * q[6] for q in rows]); PG = [Polygon(outline(q[0], q[2], q[4], q[5], q[6])) for q in rows]; alive = np.ones(len(rows), bool)
CAR, LG = np.array([q[0] == 'parked' for q in rows]), np.array([q[0] in LONG for q in rows]); FX = np.array([q[0].startswith(FIX) for q in rows]); FLAT = np.array([KD[q[0]]['hi'][1] < .5 for q in rows])
def through(i, pg, c, area, strict=False):
    """what the outline pg of thing i stands in; strict: anything at all, else only what matters (a car, or something long)"""
    n = np.where(alive & (np.hypot(*(C_ - c).T) < RAD + RAD[i]) & (np.abs(Y_ - Y_[i]) < 1.8))[0]
    return [j for j in n if j != i and (strict or CAR[i] or CAR[j] or ((LG[i] or LG[j]) and not (FLAT[i] or FLAT[j]))) and pg.intersection(PG[j]).area > area]
def paved(q, c): g = outline(q[0], *c, q[5], q[6], 3); return bool((W.at(g[:, 0], g[:, 1], np.full(len(g), q[3] + .3))[1] == 13).any())
def fits(i, c):
    q = rows[i]; pg = Polygon(outline(q[0], *c, q[5], q[6])); g = outline(q[0], *c, q[5], q[6], 3); h, k, _ = W.at(g[:, 0], g[:, 1], np.full(len(g), q[3] + .3))
    if not np.isfinite(h).all() or not np.isin(k, (4, 5, 7, 9, 14, 6)).all() or np.ptp(h) > .35 or abs(h.mean() - q[3]) > .6 or min(road(*w)[0] for w in g[::3]) < .9: return None
    if len(houses.query(pg, predicate='dwithin', distance=.3)) or LOT.intersects(pg) or not open_floor(*c, 2.5 if CAR[i] else 1.) or starts.query(c)[0] < 7 or min(min(taken.query(w)[0], trunks.query(w)[0]) for w in g) < .7 or through(i, pg, c, 0, True): return None
    return pg, float(h[len(h) // 2])
moved, gone = {}, {}
for i in sorted(range(len(rows)), key=lambda i: (not CAR[i], RAD[i])):   # the cars first, then the small before the long
    q = rows[i]; hits = through(i, PG[i], C_[i], .04 if CAR[i] else .12)
    if CAR[i]: hits = [j for j in hits if CAR[j] or FX[j]]   # (all else gets out of the way of a car)
    elif FX[i]: continue
    elif not any(CAR[j] for j in hits): hits = [j for j in hits if FX[j] or RAD[j] >= RAD[i]]
    if not hits and not (paved(q, C_[i]) and not (q[0].startswith('k_sign') and KD[q[0]]['hi'][1] > 6)): continue
    s_, c_ = np.sin(q[5]), np.cos(q[5]); steps = sorted(((u, w) for w in np.arange(-7, 7.1, .5) for u in (np.arange(-3, 3.1, .5) if CAR[i] else np.arange(-5, 5.1, .5))), key=lambda t: np.hypot(t[0] * (1.4 if CAR[i] else 1), t[1]))
    for u, w in steps:
        c = np.array([q[2] + u * c_ + w * s_, q[4] - u * s_ + w * c_]); f_ = fits(i, c) if u or w else None
        if f_: PG[i], y_ = f_; C_[i] = c; Y_[i] = y_; l = out[q[0]]; l[q[1]] = (c[0], y_, c[1], *l[q[1]][3:]); moved[q[0]] = moved.get(q[0], 0) + 1; break
    else: alive[i] = False; gone[q[0]] = gone.get(q[0], 0) + 1
for k in gone: bad = {rows[i][1] for i in np.where(~alive)[0] if rows[i][0] == k}; out[k] = [v for i, v in enumerate(out[k]) if i not in bad]
out = {k: v for k, v in out.items() if len(v)}; print('moved', moved, '\ngone', gone)
GRAIN = np.array([32, 128, 32, 64, 32, 32.]); o = {}
for k, v in out.items(): v = np.array(v); v = np.round(v[np.lexsort((v[:, 2], v[:, 0] // 64))] * GRAIN) / GRAIN; v[:, 5] = np.minimum(v[:, 5], 31 / 32); o[k] = v.astype('f4')
# nothing grows out of asphalt or a car park and no rock is laid on the asphalt: asked once more of what is about to be written
for k, v in o.items():
    if k.startswith(('bush_', 'plant_', 'palm_', 'k_drive')) and len(v):
        x, y, z, a, sc = (v[:, c].astype(float) for c in range(5)); drive = k.startswith('k_drive'); bad = np.zeros(len(v), bool)
        for lx, lz in ([(i, j) for i in (-1.75, -.9, 0, .9, 1.75) for j in (-2.25, -1.1, 0, 1.1, 2.25)] if drive else [(0, 0)]):   # a drive is 3.5 by 4.5 m with its tufts: the whole of it, not its middle
            bad |= np.isin(W.at(x + (lx * np.cos(a) + lz * np.sin(a)) * sc, z + (lz * np.cos(a) - lx * np.sin(a)) * sc, y + .2)[1], (0, 8) if drive else (0, 6, 8, 13))
        o[k] = v[~bad]
o['wire'] = np.array(wires, 'f4').reshape(-1, 6); f = os.environ.get('PROPS_OUT', P_ + 'props/') + 'keys.binz'; bx.write(f, o, {}); print({k: len(v) for k, v in o.items()}, os.path.getsize(f) // 1024, 'KB')
