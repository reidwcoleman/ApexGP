"""A house of the Keys shows from its road, and a shop shows whole: what the woods (wild.py), the shrubs (keys.py) and the single trees of the map (place_tiles.py) must leave open.
 Before nine homes in ten a gap as wide as most of the front; the rest live behind their green wall, as people there do. Before every shop on the highway, before every home on a canal and along the
 road side of the marina the whole plot is open: the frontage and 15 m to each side, out to 70 m from the road. On the built-up mile of US-1 the woods stand only on the plots that have no building,
 in runs of 40 m at most and never within 70 m of a wall."""
import os, pickle
import numpy as np
import bx
from scipy.spatial import cKDTree
from shapely.geometry import Point, LineString
from shapely.strtree import STRtree
HOME, SHOP = (5, 6, 18, 19, 14), (4, 11, 20)
hseed = lambda c: float((np.sin(c.x * 12.9898 + c.y * 78.233) * 43758.5453) % 1)
# the highway's middle line south of the bridge (src/biscayne/ground/roads.ts HIGHWAY), the built-up mile of it (stations along the north-east), the marina's basin (keys.py MB)
HWY = LineString([(-3423, 6544), (-2619, 5747), (-2534, 5599), (-1795, 4870)])
NE = np.array([.7071, -.7071]); S0, S1 = float(NE @ (-2970, 6030)), float(NE @ (-2440, 5590))
MARINA = (-2585, -2455, 6245, 6470)
SIDE, DEEP, RUN, BREAK, CLEAR = 15.0, 70.0, 40.0, 20.0, 70.0

NW = np.array([-.7071, -.7071])
def _carriageways():
    """US-1 runs as two roads here, a block of shops between them: the lane points of each, as (station, distance to the north-west) sorted by station"""
    N = bx.read(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..', 'public', 'biscayne', 'geo', 'net.binz')))[0]; ls = N['ls'].astype(int); out = ([], [])
    for l in range(len(ls) - 1):
        if N['kind'][l] != 0 or N['cls'][l] != 2: continue
        for x, z in N['lp'][ls[l]:ls[l + 1]][:, [0, 2]].astype(float):
            s = NE @ (x, z)
            if not S0 - 250 < s < S1 + 250: continue
            h = HWY.distance(Point(x, z))
            if h < 110: out[1 if h > 45 and NW @ (x, z) > NW @ np.array(HWY.interpolate(HWY.project(Point(x, z))).coords[0]) else 0].append((s, NW @ (x, z), x, z))
    return [np.array(sorted(c)) for c in out]

def _canals():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
    for w in ([os.environ['GEO_WORK']] if 'GEO_WORK' in os.environ else []) + ['assets-src/biscayne/geo/work/', 'assets-src/biscayne/geo/w2/']:
        f = os.path.join(root, w, 'keys.pkl')
        if os.path.exists(f): return pickle.load(open(f, 'rb'))['canals']
    raise FileNotFoundError('keys.pkl: set GEO_WORK')

def corridors(polys, types, lanes):
    """polys and types of the buildings, lanes: (n, 2) points on the roads -> hides(o, half width, woods): does a thing at o stand where it must not? `woods`: a piece of the woods' edge or a wall of mangrove"""
    T, S, W = cKDTree(lanes), [], []; canal = _canals(); CW = _carriageways(); CT = [cKDTree(c[:, 2:4]) for c in CW]
    def yard(p, q, n):
        """the whole plot of building p, seen from the point q of its road with n pointing off the road"""
        t = np.array([-n[1], n[0]]); V = np.array(p.exterior.coords) - q; a, d = V @ t, V @ n
        if d.min() < DEEP: W.append((*q, *n, *t, a.min() - SIDE, a.max() + SIDE))
    for p, t in zip(polys, types):
        if t not in HOME and t not in SHOP or p.area < 30: continue
        c = np.array(p.centroid.coords[0]); d, i = T.query(c); r = lanes[i]; n = (c - r) / max(d, 1e-6)
        if d < 60 and canal is not None and t in HOME and canal.distance(p) < 75: yard(p, r, n)   # (the streets between the canals: their homes show whole)
        if t in SHOP:
            shop = False
            for C, K in zip(CW, CT):   # a shop of the highway: from each of its roads that is near, and from the street it stands on
                off, j = K.query(c)
                if off < 95: q = C[j, 2:4]; yard(p, q, (c - q) / max(off, 1e-6)); shop = True
            if shop and d < 40: yard(p, r, n)
        if d > 46 or (t in HOME and (hseed(p.centroid) * 13) % 1 < .10): continue
        S.append((*r, *n, d, np.sqrt(p.area) / 2 * (.95 if t in HOME else 1.25) + .8))
    S, W = np.array(S), np.array(W)
    # the built-up mile: three belts (south of the roads, between them, north of them); in each the stretches where no building stands, cut into runs
    at = lambda k, s: float(np.interp(s, CW[k][:, 0], CW[k][:, 1]))
    def belt(o):
        """(station, belt) of a point near the two roads, or None"""
        s, q = float(NE @ o), float(NW @ o)
        if not S0 - 20 < s < S1 + 20: return None
        a, b = at(0, s), at(1, s)
        if not a - DEEP < q < b + DEEP: return None
        return s, 0 if q < a else 2 if q > b else 1
    built = [[], [], []]
    for p in polys:
        if p.area < 30: continue
        V = np.array(p.exterior.coords); sv, qv = V @ NE, V @ NW; a, b = at(0, sv.mean()), at(1, sv.mean())
        for k, (q0, q1) in enumerate(((a - DEEP, a), (a, b), (b, b + DEEP))):
            if qv.max() > q0 and qv.min() < q1: built[k].append((sv.min() - SIDE, sv.max() + SIDE))
    runs = []
    for iv in built:
        iv.sort(); free, x = [], S0 - 20
        for a, b in iv + [(S1 + 20, S1 + 20)]:
            if a > x: free.append((x, min(a, S1 + 20)))
            x = max(x, b)
        rr = []
        for a, b in free:
            while b - a > 6:
                rr.append((a, min(b, a + RUN))); a += RUN + BREAK
        runs.append(rr)
    mx0, mx1, mz0, mz1 = MARINA; big = [p for p in polys if p.area >= 30]; BT = STRtree(big)
    def hides(o, hw, woods=False, trees=False):
        o = np.asarray(o, float)
        if trees:   # a single low crown (oak, fig, sea grape): out of the front strip of a shop's, a canal home's or the marina's plot; behind it may stand
            w = o - W[:, :2]; d = (w * W[:, 2:4]).sum(1); a = (w * W[:, 4:6]).sum(1)
            return bool(((d > 0) & (d < 26) & (a > W[:, 6] - hw * .5) & (a < W[:, 7] + hw * .5)).any()) or bool(mx0 - 45 < o[0] < mx1 + 45 and mz0 - 45 < o[1] < mz1 + 45 and T.query(o)[0] < 40)
        w = o - S[:, :2]; t = (w * S[:, 2:4]).sum(1); q = np.abs(w[:, 0] * S[:, 3] - w[:, 1] * S[:, 2])
        if ((t > 1) & (t < S[:, 4]) & (q < S[:, 5] + hw * .7)).any(): return True
        w = o - W[:, :2]; d = (w * W[:, 2:4]).sum(1); a = (w * W[:, 4:6]).sum(1)
        if ((d > 0) & (d < DEEP) & (a > W[:, 6] - hw * .7) & (a < W[:, 7] + hw * .7)).any(): return True
        if mx0 - 45 - hw < o[0] < mx1 + 45 + hw and mz0 - 45 - hw < o[1] < mz1 + 45 + hw and T.query(o)[0] < 75: return True   # (boats and racks are seen from every road round the basin)
        if woods:
            z = belt(o)
            if z and (not any(a + hw * .5 <= z[0] <= b - hw * .5 for a, b in runs[z[1]]) or len(BT.query(Point(o), predicate='dwithin', distance=CLEAR))): return True   # (nor against the back wall of the next plot)
        return False
    hides.runs = runs; hides.built = built
    return hides
