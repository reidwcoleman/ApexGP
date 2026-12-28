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
def stand(k, x, z, y, yaw, r, sc=1., seed=None, **kw):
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
for l in [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and N['cls'][l] in (2, 3) and N['right'][l] < 0 and lp[ls[l]][2] > Z0 - 1200]:
    for p, f, j in walk(l, 3.81, 0):
        if p[1] > 4.6 and p[2] < 4900: continue
        rt = np.array([-f[1], f[0]]); o = p[[0, 2]] + rt * (lw[j] / 2 + 1.5); w = o + rt * np.array([3.5, 6, 8.5])[:, None]; h, k, _ = W.at(w[:, 0], w[:, 1], np.full(3, p[1])); wet = ~np.isfinite(h) | (h < .1)
        if wet.sum() >= 1: stand('k_rail', *o, p[1], yaw(-rt), .5, own=1.5, clear=.5, slope=.6, house=.2)
# --- the long bridge: lamps on its parapets, turn about on either side, and who sits there
n = 0; run = [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and N['cls'][l] == 2 and N['right'][l] < 0 and 3380 < lp[ls[l]][2] < 4900]
for l in run:
    for p, f, j in walk(l, 74, 20):
        rt = np.array([-f[1], f[0]]); u = np.arange(1.2, 7, .1); e = p[[0, 2]] + rt * u[:, None]; h, k, _ = W.at(e[:, 0], e[:, 1], np.full(len(u), p[1] + 1.2)); ok = np.where(np.isfinite(h) & (np.abs(h - p[1]) < 1.6))[0]
        if p[1] < 3.2 or not len(ok) or ok[-1] == len(u) - 1 or near_mine(*e[ok[-1]], 40): continue
        q = e[ok[-1] - 2]; put('k_lamp', *q[:1], float(h[ok[-1] - 2]) - .05, q[1], yaw(-rt), 1, None, 1); n += 1
        if hit(.5): w = q + f * rng.uniform(3, 9); hh = W.at(w[:1], w[1:], np.array([p[1] + 1.2]))[0][0]; hh > p[1] + .5 and put('k_pelican', w[0], float(hh), w[1], yaw(rt) + R(.5), 1, None, .3)
print('bridge lamps', n)
# --- homes
yard = lambda b: 'home' if types[b] in (5, 6, 18, 19, 14) else 'shop' if types[b] in (4,) else 'works' if types[b] in (11, 20) else ''
for b in bi:
    y = yard(b); pg = poly[b]; c = np.array(pg.centroid.coords[0]); y0 = float(B['base'][b])
    if not y or LOT.contains(Point(c)): continue
    P = B['pts'][st[b]:st[b + 1]].astype(float); E = [(P[i], P[(i + 1) % len(P)], B['front'][st[b] + i], B['gap'][st[b] + i]) for i in range(len(P))]; nz = neg(*c); L = [np.hypot(*(q - p)) for p, q, *_ in E]; fr = max(range(len(E)), key=lambda i: E[i][2] * 30 + min(L[i], 25) + min(E[i][3], 20) * .4)
    def at(i, s, d): p, q = E[i][:2]; u = (q - p) / L[i]; n = np.array([-u[1], u[0]]); return p + u * L[i] * s + n * d, yaw(n), u, n
    sides = [i for i in range(len(E)) if i != fr and L[i] > 3 and E[i][3] > 1.6] or [fr]; pick = lambda: sides[int(rng.integers(len(sides)))]
    if y == 'home':
        for k, p_, r, d in (('k_tank', .20, .9, .75), ('k_junk', .10 + nz * .5, 1.0, 1.1), ('k_traps', .08 + nz * .26, 1.35, 1.0), ('k_traps_b', .05 + nz * .2, 1.1, 1.3), ('k_kayaks', .09, 1.5, 1.0), ('k_buoys', .06 + nz * .12, 1.3, .55)):
            if hit(p_): i = pick(); o, a, *_ = at(i, rng.uniform(.15, .85), d + .3); stand(k, *o, y0, a + R(.08) + (np.pi if k == 'k_tank' and hit(.5) else 0), r, house=-.3, own=r + .4)
        for k, p_, r in (('k_skiff', .15, 1.9), ('k_tarp', .10 + nz * .12, 1.9), ('k_line', .10 + nz * .06, 2.3), ('k_picnic', .10, 1.2)):
            for t in range(7 if hit(p_) else 0):
                i = pick(); o, a, *_ = at(i, rng.uniform(-.1, 1.1), rng.uniform(2.6, 6))
                if stand(k, *o, y0, a + (Q if k == 'k_line' else 0) + R(.16), r, clear=1.6, sc=1): break
        if types[b] == 18 and pg.area > 90:   # what lives below a house on legs
            cx, cz = c; f = yaw(E[fr][1] - E[fr][0]); u = np.array([np.sin(f), np.cos(f)]); v = np.array([u[1], -u[0]])
            for k, p_, r, sc in (('k_tarp', .16, 1.9, .84), ('k_picnic', .24, 1.2, 1), ('k_traps', .2, 1.3, 1), ('k_junk', .24, 1., 1), ('k_kayaks', .14, 1.4, 1)):
                if hit(p_):
                    for t in range(4):
                        o = c + u * R(2.2) + v * R(1.6)
                        if pg.buffer(-1.2).contains(Point(o)) and stand(k, *o, y0, f + Q * int(rng.integers(4)) + R(.1), r, house=None, sc=sc): break
        dr, j = road(*c); f = ld[j]
        if dr < 34:   # the edge of the plot along the lane: a letter box, a fence, stones, palms that somebody planted
            q = lp[j, [0, 2]]; rt = np.array([-f[1], f[0]]); s = np.sign((c - q) @ rt); e = q + rt * s * (lw[j] / 2); 
            if s > 0 or N['left'][lane[j]] < 0:
                if s < 0: e = e - rt * lw[j]
                a = yaw(-rt * s); half = min(9., max(L) * .55); yd = lp[j, 1]; g0 = rng.uniform(-half * .5, half * .5)
                if hit(.62): stand('k_box', *(e + rt * s * 1.25 + f * (g0 + 2.0)), yd, a, .35, clear=.9, seed=rng.random())
                v = rng.random()
                if v < .34:
                    k = 'fence_link' if v < .10 + nz * .1 else 'fence_wood' if v < .16 + nz * .05 else 'fence_picket'
                    for t in np.arange(-half, half, 2.4):
                        if abs(t - g0) > 2.6: o = e + rt * s * 2.6 + f * t; stand(k, *o, yd, a, .5, own=1.0, clear=1.6, sc=1, trunk=.45, house=1)
                elif v < .56:
                    for t in np.arange(-half, half, 1.7):
                        if abs(t - g0) > 2.4 and hit(.85): o = e + rt * s * (1.9 + R(.1)) + f * (t + R(.15)); stand('k_rock_a' if hit(.7) else 'k_rock_c', *o, yd, rng.uniform(0, 6.28), .4, sc=rng.uniform(.5, .85), own=.9, clear=1.1)
        if hit(.10 + nz * .1): o, a, *_ = at(pick(), .5, 4 + R(1)); [stand('k_rooster', *(o + rng.normal(0, 1.1, 2)), y0, rng.uniform(0, 6.28), .25, own=.5, sc=(1, .82, .8)[t], clear=1.5) for t in range(int(rng.integers(1, 4)))]
    elif y == 'shop':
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
# --- cars in the yards and before the shops, for life/parked.ts (rows as `parked` in things.binz)
def car(x, z, y, a, over=None):
    s, c = np.sin(a), np.cos(a); h = [free(x + s * t, z + c * t, y, r=1.15, own=1.7, clear=1.0, house=over, slope=.2, trunk=1.5) for t in (-1.7, 0, 1.7)]
    if any(v is None for v in h) or len(set(np.round(h, 0))) > 2: return False
    out.setdefault('parked', []).append((x, h[1], z, a, 1, rng.random())); [mine.setdefault((int((x + s * t) // 4), int((z + c * t) // 4)), []).append((x + s * t, z + c * t, 1.5)) for t in (-1.7, 0, 1.7)]; return True
old = [tuple(v[[0, 2]]) for v in KEY(T)['parked']]
for b in bi:
    y = yard(b); pg = poly[b]; c = np.array(pg.centroid.coords[0]); dr, j = road(*c)
    if y not in ('home', 'shop') or LOT.contains(Point(c)) or dr > 48 or np.hypot(*(c - (-2934, 5768))) < 30: continue
    f = ld[j]; rt = np.array([-f[1], f[0]]); s = np.sign((c - lp[j, [0, 2]]) @ rt); y0 = float(B['base'][b]); away = yaw(rt * s)
    if y == 'home':
        want = int(rng.choice([0, 1, 1, 2]))
        for t in range(24):
            if want <= 0: break
            under = types[b] == 18 and hit(.5); o = c + (rng.normal(0, 2.4, 2) if under else rng.normal(0, 9, 2)); want -= car(*o, y0, away + (np.pi if hit(.3) else 0) + R(.06), None if under and pg.buffer(-1).contains(Point(o)) else .5)
    else:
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
n = 0
for t in range(6000):
    x, z = rng.uniform(-2620, -2440), rng.uniform(6260, 6460); s = shore(x, z)
    if s is None: continue
    if stand(('k_clean', 'k_pump', 'k_clean', 'k_catch', 'k_pump', 'k_clean')[n % 6], x, z, 1.5, s[0] + (np.pi if n % 6 == 3 else 0), 1.2, own=9, kinds=(1, 2, 7, 12, 13, 9, 5, 4)):
        if n % 6 in (0, 2, 5): [stand('k_pelican', x + rng.uniform(-2.6, 2.6), z + rng.uniform(-2.6, 2.6), 1.5, rng.uniform(0, 6.28), .25, own=.5, kinds=(1, 2, 7, 12, 13, 9, 5, 4)) for _ in range(5)]
        n += 1
    if n >= 11: break
print('quay', n, 'traps', some('k_traps', 14, MB, 1.4, lambda: Q * int(rng.integers(4)) + R(.05)), some('k_skiff', 9, MB, 2.0, lambda: Q * int(rng.integers(4)) + R(.1), clear=1.6), some('k_tarp', 5, MB, 2.0, lambda: rng.uniform(0, 6.28)), some('k_ice', 1, (-2600, -2560, 6280, 6450), 1.2, Q))
for t in range(300):
    j = LT.query([-2598 + R(3), 6330 + R(30)])[1]; j = idx[j]; f = ld[j]; rt = np.array([-f[1], f[0]]); s = 1 if rt[0] > 0 else -1
    if stand('k_sign_marina', *(lp[j, [0, 2]] + rt * s * (lw[j] * (1.5 if s < 0 else .5) + 4)), lp[j, 1], yaw(-f), 1.9, clear=1.4, trunk=2.4): break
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
    if k == 'tuft' and near_mine(*o, .5): continue
    n += stand(k, *o, lp[j, 1], rng.uniform(0, 6.28), r, sc=sc, own=r + .2, clear=.35 if k == 'tuft' else 2.0, house=.1, kinds=(4, 5, 9, 14))
for l in big:   # shrubs that nobody planted, between the highway and the plots
    for p, f, j in walk(l, 9, 3):
        rt = np.array([-f[1], f[0]]); o = p[[0, 2]] + rt * (lw[j] / 2 + rng.uniform(5.5, 16)) + f * R(3)
        if spot(o[0] / 60, o[1] / 60, 3) < .45: continue
        for t in range(int(rng.integers(1, 5))): q = o + rng.normal(0, 1.7, 2); k, r, sc = (('bush_seagrape', .8, rng.uniform(.6, 1.05)), ('bush_green', .8, rng.uniform(.7, 1.2)), ('bush_muhly', .5, 1.), ('palm_sabal', 1.2, rng.uniform(.38, .5)), ('bush_croton', .6, 1.))[int(rng.choice(5, p=[.42, .24, .16, .12, .06]))]; n += stand(k, *q, p[1], rng.uniform(0, 6.28), r, sc=sc, own=r + .1, clear=3.2, house=1.)
print('green', n)
GRAIN = np.array([32, 128, 32, 64, 32, 32.]); o = {}
for k, v in out.items(): v = np.array(v); v = np.round(v[np.lexsort((v[:, 2], v[:, 0] // 64))] * GRAIN) / GRAIN; v[:, 5] = np.minimum(v[:, 5], 31 / 32); o[k] = v.astype('f4')
f = os.environ.get('PROPS_OUT', P_ + 'props/') + 'keys.binz'; bx.write(f, o, {}); print({k: len(v) for k, v in o.items()}, os.path.getsize(f) // 1024, 'KB')
