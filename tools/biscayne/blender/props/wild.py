"""Where what grows by itself stands in the Keys (models: wilds.py): the woods along the roads and between the plots, mangrove on the bare shores, grass at the foot of things, weeds, dead wood.
 venv python wild.py -> public/biscayne/props/wild.binz (rows x y z yaw scale seed, merged by place_tiles.py). Runs after keys.py and keeps clear of everything it and the others put down; then place_tiles.py.
 A piece of the woods is wide and shallow (W x 3 m, its face +z). Two rows stand along a road: the second higher, seed >= .5 (place.ts never draws it at its finest)."""
import sys, os, json, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; os.environ.setdefault('GEO_WORK', next(f'assets-src/biscayne/geo/{w}/' for w in ('work', 'w2') if os.path.exists(f'{ROOT}/assets-src/biscayne/geo/{w}/keys.pkl'))); import bx
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, box as Box; from shapely.strtree import STRtree; import shapely
from sample import World
P_ = ROOT + '/public/biscayne/'; rng = np.random.default_rng(2207); W = World(); Z0 = 4200
T, X, GD, FO = (bx.read(P_ + f)[0] for f in ('geo/things.binz', 'props/extra.binz', 'props/garden.binz', 'props/fore.binz')); K = bx.read(os.environ.get('PROPS_OUT', P_ + 'props/') + 'keys.binz')[0]
N, _ = bx.read(P_ + 'geo/net.binz'); B, _ = bx.read(P_ + 'geo/buildings.binz'); M = json.load(open(P_ + 'geo/map.json')); WALLS = bx.read(P_ + 'geo/walls.binz')[0]['walls']
# --- what there is ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
st = B['start'].astype(int); bi = [b for b in range(len(B['type'])) if B['pts'][st[b]][1] > Z0]; polys = [Polygon(B['pts'][st[b]:st[b + 1]]).buffer(0) for b in bi]; houses = STRtree(polys); btype = np.array([int(B['type'][b]) for b in bi])
HOME, SHOP = (5, 6, 18, 19, 14), (4, 11, 20)
hseed = lambda c: float((np.sin(c.x * 12.9898 + c.y * 78.233) * 43758.5453) % 1); YARD = np.array([5.5 + 3.5 * hseed(p.centroid) if t in HOME else 13. if t in SHOP else 2.5 for p, t in zip(polys, btype)])   # (how far round a building the ground is somebody's)
lp = N['lp'].astype(float); ls = N['ls'].astype(int); lw = np.repeat(N['width'], np.diff(ls)); near_ = np.flatnonzero(lp[:, 2] > Z0 - 200); LT = cKDTree(lp[near_][:, [0, 2]]); ld = np.gradient(lp[:, [0, 2]], axis=0); ld /= np.maximum(np.hypot(*ld.T), 1e-6)[:, None]
wp = N['wp'].astype(float); walk = [np.zeros((0, 2))]
for a, b in N['we'].astype(int):
    p, q = wp[a][[0, 2]], wp[b][[0, 2]]
    if p[1] > Z0 and np.hypot(*(q - p)) < 200: walk.append(p + (q - p) * np.linspace(0, 1, max(2, int(np.hypot(*(q - p)) / .8) + 1))[:, None])
WT = cKDTree(np.concatenate(walk))
def road(P):
    """metres from each point to the edge of the nearest lane"""
    d, i = LT.query(P, k=8); return (d - lw[near_[i]] / 2).min(1)
GREEN = ('oak', 'fig', 'poinciana', 'seagrape', 'mangrove', 'tuft', 'bush', 'hedge', 'banyan', 'uprooted', 'wire', 'pool', 'ac_roof')   # (what grows may grow together; the rest is stood clear of)
obj = [v[v[:, 2] > Z0][:, [0, 2]] for t in (T, X, GD, FO, K) for k, v in t.items() if v.ndim == 2 and v.shape[1] == 6 and k not in GREEN and not k.startswith(('bush_', 'plant_'))]
for t in (T, K):   # a car is five metres long, not a point
    if 'parked' in t: q = np.asarray(t['parked'], float); q = q[q[:, 2] > Z0]; obj += [np.stack([q[:, 0] + np.sin(q[:, 3]) * e, q[:, 2] + np.cos(q[:, 3]) * e], 1) for e in (-2.3, -1.2, 1.2, 2.3)]
OT = cKDTree(np.concatenate(obj))
wet = [np.asarray(K[k])[:, [0, 2]] for k in ('k_lift', 'k_rack', 'k_pedestal', 'k_workboat') if k in K] + [t['boat'][t['boat'][:, 2] > Z0][:, [0, 2]] for t in (T, K) if 'boat' in t] + [t[k][t[k][:, 2] > Z0][:, [0, 2]] for t, k in ((FO, 'pile'), (FO, 'ladder'), (FO, 'fender')) if k in t]
DT = cKDTree(np.concatenate(wet))
LOT = Polygon([(-2951.6, 5760.7), (-2935.4, 5749.1), (-2917.3, 5774.2), (-2933.5, 5785.9)]); LOT1 = LOT.buffer(1.0)
SPAWN = np.array([(p['x'], p['z']) for p in M['places'] if p['z'] > Z0]); STORY = np.array([(-2815.3, 5815.8), (-2522.2, 6294), (-2513, 6238), (-2101.5, 5582), (-2897.2, 5894.7), (-1870, 4277)])   # (play/story.ts AT)
PARK = (-2352., 5593., -2143., 5852.)   # the ball fields of the community park (docs/biscayne/KEYS.md); trees keep to its rim
# --- sight lines to signs (keys.py `view`): from where a driver reads them ----------------------------------------------------------------------------------------------------------------------------
cones = []
for t, backs in ((K, (60, 28)), (T, (30,)), (X, (45,))):
    for k, v in t.items():
        if not (k.startswith(('kg_', 'k_mm', 'k_sign_', 'sign_')) or k in ('k_croc', 'k_welcome', 'k_dive', 'billboard')): continue
        for x, y, z, a, *_ in np.asarray(v, float):
            if z < Z0: continue
            f = -np.array([np.sin(a), np.cos(a)]); o = np.array([x, z]); d, i = LT.query(o, k=1); q = lp[near_[i]][[0, 2]]; q = q + f * ((o - q) @ f)
            for back in backs: p = q - f * back; u = o - p; L = np.hypot(*u); cones.append((*p, *(u / L), L))
C = np.array(cones)
def seen_through(P):
    """True where a point stands before a sign"""
    w = P[:, None] - C[None, :, :2]; t = (w * C[None, :, 2:4]).sum(2); s = np.abs(w[..., 1] * C[None, :, 2] - w[..., 0] * C[None, :, 3]); return bool(((t > 6) & (t < C[None, :, 4] - .5) & (s < 1.3 + .012 * (C[None, :, 4] - t))).any())
SOFT = (4, 5, 9, 11)
def ground(P, y):
    h, k, _ = W.at(P[:, 0], P[:, 1], np.broadcast_to(y, len(P))); return h, k
def local(o, yaw, u, v): c, s = np.cos(yaw), np.sin(yaw); return np.stack([o[0] + c * u + s * v, o[1] - s * u + c * v], 1)

def room(o, yaw, hw, hd, y0, lane=2.4, yard=True, house=1.5, field=True, soft=SOFT, high=9.):
    """may a thing of half width hw and half depth hd stand at o? the height of the ground there, or None"""
    U = np.array([-1, -.5, 0, .5, 1, -1, 0, 1, -1, -.5, 0, .5, 1]) * hw; V_ = np.r_[np.full(5, -1.), np.zeros(3), np.full(5, 1.)] * hd; P = local(o, yaw, U, V_)
    if SPAWN.size and np.hypot(*(SPAWN - o).T).min() < 7 + hw * .6: return None
    if np.hypot(*(STORY - o).T).min() < 6 + hw * .6: return None
    if field and PARK[0] < o[0] < PARK[2] and PARK[1] < o[1] < PARK[3]: return None
    rect = Polygon(P[[0, 4, 12, 8]])
    if rect.intersects(LOT1): return None
    R = float(np.hypot(hw, hd))
    for j in houses.query(rect, predicate='dwithin', distance=14.):
        d = rect.distance(polys[j])
        if d < house or (yard and d < YARD[j] - 1.): return None
    for i in OT.query_ball_point(o, R + .7):
        p = OT.data[i] - o; c, s = np.cos(yaw), np.sin(yaw); u, v = c * p[0] - s * p[1], s * p[0] + c * p[1]
        if abs(u) < hw + .5 and abs(v) < hd + .5: return None
    if road(P).min() < lane: return None
    if WT.query(P, k=1)[0].min() < 1.1: return None
    h, k = ground(np.r_[o[None], P], y0)
    if not np.isfinite(h).all() or not np.isin(k, soft).all() or np.abs(h - h[0]).max() > 1.0 or abs(h[0] - y0) > 2.5 or h[0] < .12: return None
    hi, _ = ground(P[::2], h[0] + 17)
    if ((hi > h[0] + 2.4) & (hi < h[0] + high + 8) & (hi - h[1::2][:len(hi)] > 2.2)).any(): return None
    if len(C) and seen_through(P): return None
    return float(h[0])
out = {}; cell = {}
def put(k, x, y, z, yaw, sc, seed): out.setdefault(k, []).append((x, y, z, yaw % (2 * np.pi), sc, seed))
def crowded(o, r, row):
    i, j = int(o[0] // 8), int(o[1] // 8)
    return any(np.hypot(o[0] - a, o[1] - b) < (r if q == row else r * .7) for u in (i - 1, i, i + 1) for v in (j - 1, j, j + 1) for a, b, q in cell.get((u, v), ()))
def mark(o, row): cell.setdefault((int(o[0] // 8), int(o[1] // 8)), []).append((o[0], o[1], row))
# --- the woods' edge along every road ------------------------------------------------------------------------------------------------------------------------------------------------------------------
HW = dict(a=3.0, b=2.75, c=3.25, d=3.0, e=3.5, f=2.5)
TALL = dict(a=5.2, b=6.0, c=6.8, d=7.4, e=5.6, f=6.4)   # (the models' heights, wilds.py HAM)
def noise(s, p, k):
    i = np.floor(s / p); t = s / p - i; h = lambda n: (np.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1; t = t * t * (3 - 2 * t); return h(i) * (1 - t) + h(i + 1) * t
SHOWN = dict(c='e', d='b')   # (every sort that stands somewhere is draws of its own each frame: of the six pieces four are planted, e has the vine curtain, f the dead crown)
fronts = []   # (place, direction out of the woods) of what was planted, for the grass and litter at their feet
from fronts import corridors; hides = corridors(polys, btype, lp[near_][:, [0, 2]])   # (a house shows from its road)
def piece(o, yaw, sc, kind, y0, row, seed, **kw):
    if hides(o, HW[kind] * sc, True): return False
    y = room(o, yaw, HW[kind] * sc, 1.45 * sc, y0, **kw)
    if y is None: return False
    put('bush_ham_' + kind, o[0], y - .10, o[1], yaw, sc, seed); mark(o, row); fronts.append((o, yaw, HW[kind] * sc, 1.45 * sc, y, row)); return True
lanes = [l for l in range(len(ls) - 1) if N['kind'][l] == 0 and lp[ls[l]:ls[l + 1], 2].max() > Z0 + 30 and ls[l + 1] - ls[l] > 1]
lanes.sort(key=lambda l: -int(N['cls'][l]))
for row in (1, 2):
    for l in lanes:
        P = lp[ls[l]:ls[l + 1]]; s_ = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, [0, 2]], axis=0).T))]; D = ld[ls[l]:ls[l + 1]]; w = float(N['width'][l]); last = ''
        for side in (1, -1):
            s = float(rng.uniform(0, 3)); crown = s + float(rng.uniform(3, 18))   # (where the next tall one stands)
            while s < s_[-1]:
                j = min(int(np.searchsorted(s_, s)), len(P) - 1); j0 = max(0, j - 1); t = 0 if s_[j] == s_[j0] else (s - s_[j0]) / (s_[j] - s_[j0]); p = P[j0] * (1 - t) + P[j] * t; f = D[j]; n = np.array([-f[1], f[0]]) * side
                if p[2] < Z0 + 20: s += 4; continue
                wave = .65 * noise(s, 11., l * 2 + side) + .35 * noise(s, 4.3, l * 7 + side); kind = 'abcdef'[int(rng.integers(6))]
                if kind == last: kind = 'abcdef'[('abcdef'.index(kind) + 1 + int(rng.integers(4))) % 6]
                if kind == 'f' and rng.random() < .55: kind = 'd'   # (a dead crown now and then, not every sixth)
                kind = SHOWN.get(kind, kind)
                # 2.5 to 7 m along the road: mostly low and uneven, a tall crown every 12 to 20 m
                if s >= crown: kind = 'bfab'[int(rng.integers(4))]; high = float(rng.uniform(6.1, 7.0))
                else: high = float(rng.uniform(2.6, 4.5) if row == 1 else rng.uniform(3.2, 5.6)) + wave * .5
                sc = high / TALL[kind]; off = w / 2 + 4.7 + wave * 2.4 + (0 if row == 1 else 2.3 + float(rng.uniform(-.6, 4.6)))
                yaw = float(np.arctan2(-n[0], -n[1])) + float(rng.normal(0, .14 if row == 1 else .55)); done = False
                if row == 2 and rng.random() < .14: s += float(rng.uniform(2, 7)); continue   # (holes and knots behind: from the air no second line)
                for k_, sc_, da, do in ((kind, sc, 0, 0), (kind, max(.42, sc * .8), 0, .9), ('abee'[int(rng.integers(4))], max(.44, sc * .66), 0, .2)):
                    o = p[[0, 2]] + n * (off + do)
                    if crowded(o, 3.1 * sc_ if row == 1 else 3.4, row): continue
                    if piece(o, yaw + da, sc_, k_, p[1], row, float(rng.uniform(0, .47)) + (.5 if row == 2 else 0), high=8 * sc_):
                        done = True; last = k_; s += HW[k_] * 2 * sc_ * (.82 if row == 1 else float(rng.uniform(.55, 1.6)))
                        if high > 5.9: crown = s + float(rng.uniform(9, 17))
                        break
                if not done: s += 2.2
    print('row', row, sum(len(v) for v in out.values()), flush=True)
# --- borders between the plots --------------------------------------------------------------------------------------------------------------------------------------------------------------------------
n0 = sum(len(v) for v in out.values())
for jb, b in enumerate(bi):
    if int(B['type'][b]) not in HOME: continue
    P = B['pts'][st[b]:st[b + 1]].astype(float); E = [(P[i], P[(i + 1) % len(P)], B['front'][st[b] + i], float(B['gap'][st[b] + i])) for i in range(len(P))]
    sides = sorted([e for e in E if e[2] <= 1 and np.hypot(*(e[1] - e[0])) > 4 and e[3] > 5], key=lambda e: -np.hypot(*(e[1] - e[0])))[:3]
    for q, (a, c, fr, gap) in enumerate(sides):
        if (hseed(polys[jb].centroid) * 7 + q) % 2 >= 1: continue
        u = (c - a) / np.hypot(*(c - a)); n = np.array([-u[1], u[0]])
        if polys[jb].contains(shapely.Point(*((a + c) / 2 + n))): n = -n
        off = min(gap * .5, float(rng.uniform(5.2, 7.5))); L = np.hypot(*(c - a)); s = -2.5; y0 = float(B['base'][b]); sort = rng.random(); had = {k: len(v) for k, v in out.items()}
        while s < L + 2.5:
            o = a + u * s + n * (off + float(rng.normal(0, .35)))
            if sort < .66:
                sc = float(rng.uniform(.58, .80)); kind = 'abcde'[int(rng.integers(5))]; kind = SHOWN.get(kind, kind); yaw = float(np.arctan2(-n[0], -n[1])) + float(rng.normal(0, .1))
                if not crowded(o, 2.4, 3): piece(o, yaw, sc, kind, y0, 3, float(rng.uniform(0, .47)), yard=False, lane=2.8, field=False, high=8 * sc)
                s += HW[kind] * 2 * sc * .82
            else:
                k = 'plant_thatch_' + ('a' if rng.random() < .65 else 'b'); y = room(o, 0, .6, .6, y0, yard=False, lane=2.2, field=False)
                if y is not None and not crowded(o, 1.6, 3): put(k, o[0], y - .05, o[1], rng.uniform(0, 6.28), float(rng.uniform(.75, 1.2)), float(rng.uniform(0, .97))); mark(o, 3)
                s += float(rng.uniform(1.3, 3.6))
        # (nothing stands alone on clean ground: a run of one is taken away again, and what stays gets long grass and weeds at its feet)
        new = [(k, p) for k, v in out.items() for p in v[had.get(k, 0):]]
        if len(new) < 2:
            for k in {k for k, _ in new}: del out[k][had.get(k, 0):]
            continue
        for k, p in new:
            for j in range(5):
                q = np.array([p[0], p[2]]) + u * float(rng.uniform(-2.2, 2.2)) * p[4] + n * float(rng.choice([-1, 1]) * rng.uniform(.4, 1.6)); tall = j < 2; y = room(q, 0, .3, .3, y0, yard=False, lane=1.2, field=False)
                if y is not None: put(('plant_tall_' if tall else 'plant_weed_') + 'abc'[int(rng.integers(3))], q[0], y - .03, q[1], rng.uniform(0, 6.28), float(rng.uniform(.7, 1.25)), float(rng.uniform(0, .97)))
print('borders', sum(len(v) for v in out.values()) - n0, flush=True)
# thatch palms before the woods' edge, here and there
n0 = len(fronts)
for o, yaw, hw, hd, y, row in fronts[:n0]:
    if row == 1 and rng.random() < .045:
        q = local(o, yaw, np.array([rng.uniform(-hw, hw)]), np.array([hd + rng.uniform(0, .5)]))[0]; h = room(q, 0, .5, .5, y, lane=1.9)
        if h is not None: put('plant_thatch_a', q[0], h - .08, q[1], rng.uniform(0, 6.28), float(rng.uniform(.7, 1.15)), float(rng.uniform(0, .97)))
# --- mangrove on the shores that have no wall -----------------------------------------------------------------------------------------------------------------------------------------------------------
wa = WALLS[(WALLS[:, 1] > Z0 - 50) | (WALLS[:, 3] > Z0 - 50)].astype(float); wpts = np.concatenate([wa[i, :2] + (wa[i, 2:4] - wa[i, :2]) * np.linspace(0, 1, max(2, int(np.hypot(*(wa[i, 2:4] - wa[i, :2])))))[:, None] for i in range(len(wa))] or [np.zeros((1, 2))]); XT = cKDTree(wpts)
# a piece of the woods with no other beside it is a round bush alone on the grass: out
_names = [k for k in out if k.startswith('bush_ham_')]; _at = cKDTree(np.array([[r[0], r[2]] for k in _names for r in out[k]])); _gone = 0
for k in _names:
    keep = [r for r in out[k] if len(_at.query_ball_point((r[0], r[2]), 7.0)) > 1]; _gone += len(out[k]) - len(keep); out[k] = keep
print('lone pieces out', _gone, flush=True)
n0 = sum(len(v) for v in out.values()); from base import load   # (the natural banks: geo/mesh.py)
for line in shapely.get_parts(load('soft')):
    R = shapely.get_coordinates(line)
    if len(R) < 2 or R[:, 1].max() < Z0 + 100: continue
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(R, axis=0).T))]; s = float(rng.uniform(0, 2))
    while s < L[-1]:
        j = max(1, min(int(np.searchsorted(L, s, 'right')), len(R) - 1)); a, b = R[j - 1], R[j]; t = (s - L[j - 1]) / max(L[j] - L[j - 1], 1e-6); p = a + (b - a) * t; u = (b - a) / max(np.hypot(*(b - a)), 1e-6); n = np.array([-u[1], u[0]])
        k_ = 'abc'[int(rng.integers(3))]; sc = float(rng.uniform(.75, 1.2)); step = 5 * sc * .82
        if hides(p, 2.5 * sc): s += step; continue   # (no mangrove before a front or the marina's boats)
        h, kd = ground(np.array([p + n * 2.0, p - n * 2.0]), 1.0); hh = np.where(np.isfinite(h), h, -9.)
        if hh[1] > hh[0]: n = -n   # (n points to the land)
        if XT.query(p)[0] < 2.5 or noise(s, 37., len(R)) < .16: s += 4; continue   # (a gap now and then: a bit of bare shore)
        o = p + n * float(rng.uniform(-.1, .7)); yaw = float(np.arctan2(n[0], n[1])) + float(rng.normal(0, .2)) + (np.pi if road(o[None])[0] > 14 else 0); P = local(o, yaw, np.array([-1, 0, 1, 0]) * 2.3 * sc, np.array([0, 0, 0, -1.3]) * sc)
        if p[1] < Z0 + 60 or road(P).min() < 2.6 or DT.query(P, k=1)[0].min() < 3.0 or OT.query(o)[0] < 1.6 or len(houses.query(shapely.Point(*o), predicate='dwithin', distance=1.5 + 1.6 * sc)) or LOT1.distance(shapely.Point(*o)) < 3 or (SPAWN.size and np.hypot(*(SPAWN - o).T).min() < 9) or np.hypot(*(STORY - o).T).min() < 8 or (len(C) and seen_through(P)): s += 3; continue
        hh, kk = ground(np.r_[o[None], P], 1.0)
        if np.isin(kk, (0, 1, 2, 6, 7, 8, 12, 13, 14)).any() or (np.isfinite(hh[0]) and hh[0] > 1.8) or crowded(o, 3.0, 4): s += 3; continue
        put('bush_man_' + k_, o[0], float(np.clip(hh[0] if np.isfinite(hh[0]) else 0, 0, .55)) - .06, o[1], yaw, sc, float(rng.uniform(0, .97))); mark(o, 4); s += step
print('mangrove', sum(len(v) for v in out.values()) - n0, flush=True)
# --- the green tunnel: on Sandspur Lane big crowns from both sides meet over the road -----------------------------------------------------------------------------------------------------------------
TK = cKDTree(np.concatenate([T[k][:, [0, 2]] for k in ('oak', 'fig', 'poinciana', 'seagrape', 'palm_coconut', 'palm_sabal') if k in T]))
_n = 0; TUNNEL = ('tree_gumbo', 'tree_gumbo_b', 'tree_mahog', 'tree_gumbo', 'tree_oak_d', 'tree_mahog')   # (named, not left to the game's mix: no flame tree every third one)
TITLE = shapely.LineString([(-2910.0, 5781.2), (-2913.2, 5779.5), (-2925.0, 5773.6)])   # (play/title_paths.ts: from the end of the lane over the truck to the house)
for st_ in M['streets']:
    if st_['name'] != 'Sandspur Lane': continue
    R = np.array(st_['pts'], float); L = np.r_[0, np.cumsum(np.hypot(*np.diff(R, axis=0).T))]
    for side in (1, -1):
        s = 2.0 + (0 if side > 0 else 5.4)
        while s < L[-1]:
            j = max(1, min(int(np.searchsorted(L, s, 'right')), len(R) - 1)); a, b = R[j - 1], R[j]; u = (b - a) / max(np.hypot(*(b - a)), 1e-6); n = np.array([-u[1], u[0]]) * side; p = a + u * (s - L[j - 1]); done = False
            y0 = float(lp[near_[LT.query(p)[1]]][1])
            for off in (4.0, 4.6, 5.3):
                o = p + n * (off + float(rng.uniform(-.3, 1.1)))
                if TK.query(o)[0] < 3.2 or LOT1.distance(shapely.Point(*o)) < 3.5: continue
                y = room(o, 0, .3, .3, y0, yard=False, lane=1.3, house=3.2, field=False)
                if y is None: continue
                row = (TUNNEL[int(rng.integers(len(TUNNEL)))], o[0], y - .08, o[1], float(rng.uniform(0, 6.28)), float(rng.uniform(.72, 1.05)), float(rng.uniform(0, .97)))
                if TITLE.distance(shapely.Point(*o)) > 4.2: put(*row); _n += 1   # (none before the lens of the title's first shot)
                done = True; break
            s += float(rng.uniform(9.0, 12.5)) if done else 2.0
print('tunnel trees', _n, flush=True)
# --- grass, weeds, dead wood ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------
def spots(C_, need, kinds_, sizes, lane, names, clear_obj=0., sink=.03):
    """candidates (x, z, y near) thinned to `need` good ones, of the given names"""
    C_ = np.asarray(C_, float)
    if not len(C_): return 0
    C_ = C_[rng.permutation(len(C_))][:int(need * 2.2)]; P = C_[:, :2]; h, k = ground(P, C_[:, 2]); ok = np.isfinite(h) & np.isin(k, kinds_) & (np.abs(h - C_[:, 2]) < 1.6) & (h > .15) & (road(P) > lane) & (C_[:, 1] > Z0)
    for j in np.flatnonzero(ok):
        pt = shapely.Point(*P[j])
        if LOT1.contains(pt) or len(houses.query(pt, predicate='dwithin', distance=.12)): ok[j] = False
    if clear_obj: ok &= OT.query(P)[0] > clear_obj
    ok &= ~((np.hypot(P[:, None, 0] - SPAWN[None, :, 0], P[:, None, 1] - SPAWN[None, :, 1]) < 2.5).any(1))
    ix = np.flatnonzero(ok)[:need]
    for j in ix: put(names[int(rng.integers(len(names)))], P[j, 0], h[j] - sink, P[j, 1], rng.uniform(0, 6.28), float(rng.uniform(*sizes)), float(rng.uniform(0, .97)))
    return len(ix)
def clumps(at, y, n, spread):
    """n places round each of `at`: grass comes in tufts that touch, not one by one"""
    k = rng.integers(1, n + 1, len(at)); A = np.repeat(at, k, axis=0); return np.c_[A + rng.normal(0, spread, A.shape), np.repeat(y, k)]
def along(a, b, y, step, off=0.):
    L = np.hypot(*(b - a)); u = (b - a) / max(L, 1e-6); s = np.arange(rng.uniform(0, step), L, step) * 1.; return [(*(a + u * q + np.array([-u[1], u[0]]) * off), y) for q in s]
NAT = (4, 5, 9)
# tall grass: at the feet of fences, poles and posts, of walls, before the woods
feet = []; fy = []
for t, ks in ((K, [k for k in K if k.startswith(('fence_', 'k_picket', 'k_lattice', 'k_coralwall', 'k_rail', 'k_plank', 'kg_', 'k_mm', 'k_sign', 'k_box', 'k_mail', 'k_shed', 'k_tank', 'k_dish', 'k_junk', 'k_blockcar'))]), (X, ['powerpole', 'cabinet', 'transformer', 'sign_speed']), (T, ['fence', 'sign_stop', 'sign_street', 'hydrant'])):
    for k in ks:
        if k not in t: continue
        v = np.asarray(t[k], float); v = v[v[:, 2] > Z0]; wide = k.startswith(('fence', 'k_picket', 'k_lattice', 'k_coralwall', 'k_rail'))
        for x, y, z, a, sc, _ in v:
            if wide:
                for u in (-.95, -.2, .6): q = local((x, z), a, np.array([u]), np.array([rng.choice([-.28, .28])]))[0]; feet.append(q); fy.append(y)
            else:
                for i in range(3): feet.append((x + rng.normal(0, .35), z + rng.normal(0, .35))); fy.append(y)
print('grass at things', spots(clumps(np.array(feet), np.array(fy), 3, .22), 3600, NAT, (.6, 1.05), .7, ['plant_tall_a', 'plant_tall_a', 'plant_tall_b', 'plant_tall_c']), flush=True)
wall = []
for jb, b in enumerate(bi):
    P = B['pts'][st[b]:st[b + 1]].astype(float); y0 = float(B['base'][b])
    if int(B['type'][b]) == 18: continue   # (on stilts: nothing to lean against)
    for i in range(len(P)):
        a, c = P[i], P[(i + 1) % len(P)]
        if B['front'][st[b] + i] >= 2 or rng.random() < .45: continue
        u = (c - a) / max(np.hypot(*(c - a)), 1e-6); n = np.array([-u[1], u[0]]); off = .3 if not polys[jb].contains(shapely.Point(*((a + c) / 2 + n * .3))) else -.3
        wall += along(a, c, y0, 1.3, off)
wall = np.array(wall); print('grass at walls', spots(clumps(wall[:, :2], wall[:, 2], 2, .16), 1800, NAT, (.45, .9), .8, ['plant_tall_a', 'plant_tall_a', 'plant_tall_b']), flush=True)
foot = [(*local(o, yaw, np.array([rng.uniform(-hw, hw)]), np.array([hd + rng.uniform(-.2, .8)]))[0], y) for o, yaw, hw, hd, y, row in fronts if row != 2 for _ in range(2)]
foot = np.array(foot); print('grass before the woods', spots(clumps(foot[:, :2], foot[:, 2], 4, .3), 9000 - 5400, NAT, (.55, 1.15), 1.9, ['plant_tall_a', 'plant_tall_b', 'plant_tall_b', 'plant_tall_c'], clear_obj=.4), flush=True)
# weeds: in the gravel of the shoulders, at the foot of the woods, in the yards
edge = []
for l in lanes:
    P = lp[ls[l]:ls[l + 1]]; D = ld[ls[l]:ls[l + 1]]; s_ = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, [0, 2]], axis=0).T))]
    for side in (1, -1):
        for s in np.arange(rng.uniform(0, 3), s_[-1], 3.2):
            j = min(int(np.searchsorted(s_, s)), len(P) - 1); n = np.array([-D[j][1], D[j][0]]) * side; edge.append((*(P[j, [0, 2]] + n * (float(N['width'][l]) / 2 + rng.uniform(.5, 3.6)) + D[j] * rng.uniform(-1.5, 1.5)), P[j, 1]))
edge = np.array(edge); W3 = ['plant_weed_a', 'plant_weed_b', 'plant_weed_c']
print('weeds on the shoulders', spots(clumps(edge[:, :2], edge[:, 2], 3, .5), 8000, (4, 5, 9, 15), (.5, 1.1), .35, W3, clear_obj=.35, sink=.01), flush=True)
yards = []
for jb, b in enumerate(bi):
    if int(B['type'][b]) not in HOME: continue
    c = np.array(polys[jb].centroid.coords[0]); r = np.sqrt(polys[jb].area / np.pi)
    for i in range(7): a = rng.uniform(0, 6.28); yards.append((*(c + np.array([np.cos(a), np.sin(a)]) * (r + rng.uniform(1, 8))), float(B['base'][b])))
yards = np.array(yards); front2 = np.array([(*local(o, yaw, np.array([rng.uniform(-hw, hw)]), np.array([hd + rng.uniform(0, 1.6)]))[0], y) for o, yaw, hw, hd, y, row in fronts if row != 2])
C_ = np.r_[clumps(yards[:, :2], yards[:, 2], 2, .5), clumps(front2[:, :2], front2[:, 2], 2, .6)]
print('weeds in yards and at the woods', spots(C_, 6000, NAT, (.55, 1.25), .9, W3, clear_obj=.45, sink=.01), flush=True)
# dead wood: in the woods, on the shores, at the back of yards
floor = np.array([(*local(o, yaw, np.array([rng.uniform(-hw, hw)]), np.array([rng.uniform(.6, 1.0) * hd + .4]))[0], y) for o, yaw, hw, hd, y, row in fronts])
print('dead wood in the woods', spots(floor, 1200, NAT, (.6, 1.15), 2.6, ['plant_dead_a', 'plant_dead_a', 'plant_dead_b', 'plant_dead_c'], clear_obj=.8), flush=True)
shore = [(x + rng.normal(0, 1.2), z + rng.normal(0, 1.2), y + .2) for k in out if k.startswith('bush_man') for x, y, z, *_ in out[k]]
print('dead wood on the shores', spots(shore, 300, (4, 5, 9, 11), (.6, 1.1), 1.5, ['plant_dead_c', 'plant_dead_c', 'plant_dead_a']), flush=True)
# vines that have taken the chain link
for k in ('fence_link', 'fence_link_b'):
    for x, y, z, a, sc, _ in np.asarray(K.get(k, []), float).reshape(-1, 6):
        if z > Z0 and rng.random() < .16 and LOT1.distance(shapely.Point(x, z)) > .5: put('climb_vine_a', x, y - .02, z, a, float(rng.uniform(.8, 1.15)), float(rng.uniform(0, .97)))
# (the numbers are kept coarse, the game fetches them: 8 to 16 cm, the small things' turn in steps of half a radian; of the seed only the row is used)
o = {}
for k, v in sorted(out.items()):
    big = k.startswith(('bush_', 'climb_', 'plant_thatch')); G = np.array([16, 64, 16, 16, 32, 2.] if big else [8, 32, 8, 2, 8, 2.]); v = np.array(v); v[:, 5] = np.where(v[:, 5] >= .5, .5, 0)
    v = np.round(v[np.lexsort((v[:, 2] * (1 - 2 * ((v[:, 0] // 16) % 2)), v[:, 0] // 16))] * G) / G; o[k] = v.astype('f4')
f = os.environ.get('PROPS_OUT', P_ + 'props/') + 'wild.binz'; bx.write(f + '.part', o, {}); os.replace(f + '.part', f); print({k: len(v) for k, v in o.items()}, os.path.getsize(f) // 1024, 'KB')
