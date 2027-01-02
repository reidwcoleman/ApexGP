"""Shared by all geo scripts: the OpenStreetMap extract in game metres, land and water, the height of the land, small geometry helpers.
Everything slow is cached in assets-src/biscayne/geo/work."""
import json, os, pickle, sys, numpy as np, shapely
from shapely import Polygon, LineString, MultiPolygon, Point, STRtree
from shapely.ops import polygonize, unary_union
sys.path[:0] = [os.path.dirname(__file__), os.path.dirname(os.path.dirname(__file__))]
import bx
from proj import KX, KZ, LAT0, LON0, xz, ll, B, CITY
SRC, OUT, WORK = 'assets-src/biscayne/geo/', os.environ.get('GEO_OUT', 'public/biscayne/geo/'), os.environ.get('GEO_WORK', 'assets-src/biscayne/geo/work/')          # (both can point to a copy: build there, then move everything over at once)
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
if os.environ.get('GEO_NORTH'): B = (B[0], float(os.environ['GEO_NORTH']), *B[2:])          # (only the south, to try things out: GEO_NORTH=2304, a tile border)
BOX = shapely.box(*B); T = 256
Q = 128.                                          # plan coordinates are kept on a 1/128 m grid

def cached(name, make, fresh=False):
    f = WORK + name + '.pkl'
    if os.path.exists(f) and not fresh: return pickle.load(open(f, 'rb'))
    v = make(); pickle.dump(v, open(f, 'wb')); return v
def save(name, v): pickle.dump(v, open(WORK + name + '.pkl', 'wb'))
def load(name): return pickle.load(open(WORK + name + '.pkl', 'rb'))
def geo(g): return np.array([((p['lon'] - LON0) * KX, -(p['lat'] - LAT0) * KZ) for p in g if p], float).reshape(-1, 2)

def _osm():
    """ways: {id, t (tags), p (Nx2), n (node ids)}; nodes: {t, p}; rels: {t, poly}"""
    ways, nodes, rels = [], [], []
    for e in json.load(open(SRC + 'osm_all.json'))['elements']:
        t = e.get('tags', {})
        if e['type'] == 'node': nodes.append(dict(id=e['id'], t=t, p=np.array(xz(e['lat'], e['lon']))))
        elif e['type'] == 'way': ways.append(dict(id=e['id'], t=t, p=geo(e['geometry']), n=e.get('nodes', [])))
        else:
            L = {r: [LineString(geo(m['geometry'])) for m in e['members'] if m.get('geometry') and len(geo(m['geometry'])) > 1 and (m['role'] or 'outer') == r] for r in ('outer', 'inner')}
            f = lambda q: unary_union([shapely.make_valid(p) for p in polygonize(unary_union(q))]) if q else Polygon()
            rels.append(dict(id=e['id'], t=t, poly=f(L['outer']).difference(f(L['inner']))))
    return ways, nodes, rels
ways, nodes, rels = cached('osm', _osm)
def area(w):
    p = w['p']; return shapely.make_valid(Polygon(p)) if len(p) > 3 and np.allclose(p[0], p[-1]) else None
def areas(test):
    """union-ready list of every closed way or relation whose tags pass"""
    o = [area(w) for w in ways if test(w['t'])] + [r['poly'] for r in rels if test(r['t'])]
    return [polys(a) for a in o if a is not None and not a.is_empty]
def polys(g):
    """only the polygon parts of a geometry"""
    if g is None or g.is_empty: return Polygon()
    if g.geom_type in ('Polygon', 'MultiPolygon'): return g
    return unary_union([p for p in getattr(g, 'geoms', []) if p.geom_type in ('Polygon', 'MultiPolygon')])
def parts(g): return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and not p.is_empty]

KEY = load('keys')          # keys.py: cut, canals, mangroves, the lot of the house, the bridge
def _coast(box, W):
    """OSM coastlines keep the land on their left: cut the box along them and ask each face which side it is on"""
    lines = unary_union([LineString(w['p']) for w in W] + [box.exterior]); left = []
    for w in W:
        p = w['p']; d = np.diff(p, axis=0); n = np.hypot(*d.T); ok = n > .5; m = (p[:-1] + p[1:])[ok] / 2; d = d[ok] / n[ok, None]
        left.append(np.c_[m + np.c_[d[:, 1], -d[:, 0]] * .2, np.ones(len(m))]); left.append(np.c_[m - np.c_[d[:, 1], -d[:, 0]] * .2, -np.ones(len(m))])
    V = np.concatenate(left); land = []
    for f in polygonize(lines):
        shapely.prepare(f); i = shapely.contains_xy(f, V[:, 0], V[:, 1]); s = V[i, 2].sum()
        if s > 0: land.append(f)
        elif s == 0: print('coast: face without a side', f.area, f.representative_point())
    return unary_union(land)
def _land():
    """three pieces: the city as it always was, the mainland south of it to where US-1 begins, the Keys"""
    from keys import wild, LOT, M_, U_, W_
    L = [w for w in ways if w['t'].get('natural') == 'coastline']; key, real = [w for w in L if 'keys' in w['t']], [w for w in L if 'keys' not in w['t']]; x0, z0, x1, z1 = CITY; city = _coast(shapely.box(x0 - 100, z0 - 100, x1 + 100, z1 + 100), real)
    south = _coast(shapely.box(x0 - 100, 2650, -2650, 3900), real); flats = wild(np.array([(-400, 2000), (2400, 2000), (2400, 2560), (1500, 2705), (1050, 2742), (700, 2726), (420, 2690), (150, 2640), (-400, 2600)], float), 13., 10., 8)          # (Virginia Key ends in a shore of its own, before the works on it)
    seam = shapely.box(x0 - 100, 2650, -2650, 3900); isle = shapely.box(-2650, 2350, x1 + 100, 3000); city = unary_union([city.difference(seam).difference(isle), city.intersection(isle).intersection(flats)]); keys = _coast(shapely.box(-4100, 4300, -900, 7700), key).intersection(KEY['cut'])
    keys = unary_union([keys, KEY['tip'], KEY['mang'], LOT.buffer(14).intersection(Polygon([M_ - U_ * 40, M_ + U_ * 40, M_ + U_ * 40 + W_ * 60, M_ - U_ * 40 + W_ * 60]))]); front = Polygon([M_ - U_ * 13, M_ + U_ * 13, M_ + U_ * 13 - W_ * 30, M_ - U_ * 13 - W_ * 30]); keys = keys.difference(KEY['canals']).difference(front); keys = unary_union([p.simplify(.25) for p in parts(polys(keys)) if p.area > 90])
    land = unary_union([city, south, keys])
    inner = unary_union([a for a in areas(lambda t: t.get('natural') == 'water' and t.get('water') not in ('pool', 'fountain')) if a.area > 60])
    return shapely.make_valid(land.difference(inner)), inner
LAND, INNER = cached('land', _land)

def shoreline():
    """the ocean beach's waterline"""
    coast = unary_union([LineString(w['p']) for w in ways if w['t'].get('natural') == 'coastline']); beach = polys(unary_union(areas(lambda t: t.get('natural') == 'beach'))); return coast.intersection(beach.buffer(12)).intersection(shapely.box(2500, -3000, 5000, 1700))
class Land:
    """height of the land: the USGS model without its bridges and holes, smoothed, kept between 1.15 and 3.4 m"""
    S = 4.
    def __init__(s):
        def make():
            from PIL import Image; from scipy import ndimage as nd
            Image.MAX_IMAGE_PIXELS = None; from proj import BOX as LL; from keys import LOT, LOT_Y, Z_KEY; w, h = int((B[2] - B[0]) / s.S) + 1, int((B[3] - B[1]) / s.S) + 1
            zz, xx = np.mgrid[0:h, 0:w] * s.S; X, Z = xx + B[0], zz + B[1]; v = np.full(X.shape, np.nan)
            def lay(a, la0, lo0, la1, lo1, la, lo, m):          # one elevation model: a picture over a box of latitude and longitude
                r, c = ((la1 - la) / (la1 - la0) * a.shape[0]).astype(int), ((lo - lo0) / (lo1 - lo0) * a.shape[1]).astype(int); k = m & (r >= 0) & (r < a.shape[0]) & (c >= 0) & (c < a.shape[1]); v[k] = a[r[k], c[k]]
            la, lo = ll(X, Z); im = lambda f: np.array(Image.open(f)).astype(float); lay(im(SRC + 'dl/dem.tif'), *LL, la, lo, Z < CITY[3]); lay(im(SRC + 'keys/dem_south.tif'), 25.735, -80.215, 25.7535, -80.180, la, lo, (Z >= CITY[3]) & (Z < Z_KEY)); lay(np.load(SRC + 'keys/dem_key.npy'), 25.070, -80.470, 25.112, -80.420, 25.135 - (Z - 1050) / 110763, -80.475 + (X + 5950) / 100807.12, Z >= Z_KEY)
            shapely.prepare(LAND); inside = shapely.contains_xy(LAND, X.ravel(), Z.ravel()).reshape(X.shape); good = inside & np.isfinite(v) & (v > .5) & (v < 5.2); v = np.where(good, np.clip(np.nan_to_num(v), 1.1, 3.6), 0)
            num = nd.gaussian_filter(v, 9); den = nd.gaussian_filter(good.astype(float), 9); far = nd.gaussian_filter(v, 60) / np.maximum(nd.gaussian_filter(good.astype(float), 60), 1e-9); far = np.where(nd.gaussian_filter(good.astype(float), 60) > 1e-6, far, 1.7)
            k = np.clip(den * 4, 0, 1); L = np.where(den > 1e-6, num / np.maximum(den, 1e-9), 0) * k + far * (1 - k); L = np.clip(nd.gaussian_filter(L, 15), 1.25, 3.4); g = shapely.points(X.ravel(), Z.ravel()); k = np.flatnonzero(shapely.dwithin(LOT, g, 26)); t = np.clip((shapely.distance(LOT, g[k]) - 8) / 18, 0, 1); q = L.ravel(); q[k] = LOT_Y + (q[k] - LOT_Y) * t * t * (3 - 2 * t); return q.reshape(X.shape).astype('f4')          # (the lot of the house lies flat)
        s.a = cached('landheight', make)
    def __call__(s, x, z):
        from scipy.ndimage import map_coordinates
        r = map_coordinates(s.a, [(np.atleast_1d(np.asarray(z, float)) - B[1]) / s.S, (np.atleast_1d(np.asarray(x, float)) - B[0]) / s.S], order=1, mode='nearest'); return float(r[0]) if np.ndim(x) == 0 else r
land_h = Land()

# ---- lines
def key_(z): return np.asarray(z) > 4300          # is this place in the Keys?
def kerb(z): return .15 - .17 * np.clip((np.asarray(z, float) - 3950) / 400, 0, 1)          # how far a street lies below the ground beside it: 0.15 m in the city, 2 cm above it in the Keys (no kerbs there); changes out on the bridge
def soft_shore():
    """natural banks of the Keys (mangrove, sand, rubble): the open bay and the ocean, but no canals and basins"""
    k = LAND.intersection(shapely.box(-4100, 4300, -900, 7424)); wide = polys(shapely.box(-4100, 4300, -900, 7700).difference(k).buffer(-26, quad_segs=3).buffer(27.5, quad_segs=3)); wide = unary_union([p for p in parts(wide) if p.area > 60000]); return k.boundary.intersection(wide)
def cum(p): return np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
def dedup(p, e=1e-6): k = np.r_[True, np.hypot(*np.diff(p[:, :2], axis=0).T) > e]; return p[k]
def at(p, s, c=None):
    """points at distances s along the polyline (any number of columns, measured in plan)"""
    c = cum(p[:, :2]) if c is None else c; return np.stack([np.interp(s, c, p[:, k]) for k in range(p.shape[1])], -1)
def cut(p, a, b):
    c = cum(p[:, :2]); i = (c > a + 1e-3) & (c < b - 1e-3); return np.concatenate([at(p, [a], c), p[i], at(p, [b], c)])
def side(p, off):
    """the polyline moved to the right of its direction by off (number or one per point), mitred"""
    d = np.diff(p[:, :2], axis=0); d /= np.maximum(np.hypot(*d.T), 1e-9)[:, None]; n = np.c_[-d[:, 1], d[:, 0]]; a, b = np.r_[n[:1], n], np.r_[n, n[-1:]]; m = a + b; m /= np.maximum((m * m).sum(1) / 2, .5)[:, None]
    return p[:, :2] + m * np.broadcast_to(np.asarray(off, float).reshape(-1, 1), (len(p), 1))
def smooth_line(p, r=6., step=3.):
    """rounds the corners of a mapped line: Chaikin on its bends only, ends kept"""
    p = dedup(p, .05)
    for _ in range(3):
        if len(p) < 3: return p
        o = [p[0]]
        for i in range(1, len(p) - 1):
            a, b, c = p[i - 1], p[i], p[i + 1]; u, v = a - b, c - b; lu, lv = np.hypot(*u), np.hypot(*v); cs = -(u @ v) / (lu * lv)
            if cs > .9992: o.append(b); continue
            k = min(r, lu * .3, lv * .3); o += [b + u / lu * k * .5, b + v / lv * k * .5] if k > .25 else [b]
        p = np.array(o + [p[-1]])
    return p

def uturn(a, b, h, R=4.6):
    """turning round at the end of a street: a swing to the right, then a full circle to the left, back into the other lane (a drop shape with one radius)"""
    m = (a[:2] + b[:2]) / 2; u = np.array([np.cos(h), np.sin(h)]); w = np.array([-u[1], u[0]]); off = (a[:2] - m) @ w; sg = 1 if off >= 0 else -1; off = abs(off); w = w * sg
    if off >= R: ang = np.linspace(0, np.pi, 14); q = np.array([m + w * off * np.cos(x) + u * off * np.sin(x) for x in ang])
    else:
        D = np.sqrt((2 * R) ** 2 - (R + off) ** 2); O, C_ = m + w * (off + R), m + u * D; b0 = np.arctan2(D, R + off); up = [O + R * (-w * np.cos(x) + u * np.sin(x)) for x in np.linspace(0, b0, 6)]; ar = [C_ + R * (w * np.cos(x) + u * np.sin(x)) for x in np.linspace(-b0, np.pi + b0, 16)[1:-1]]; dn = [m * 2 + u * 2 * ((p - m) @ u) - (p - m) * 1. for p in up][::-1]; dn = [m + u * ((p - m) @ u) - w * ((p - m) @ w) for p in up][::-1]; q = np.array(up + ar + dn)
    q[0], q[-1] = a[:2], b[:2]; return np.c_[q, np.full(len(q), a[2])]
def loop(p, R=5.3):
    """a street that turns back on itself in a point gets the round end that it has in life"""
    c = cum(p); L = c[-1]
    if L < 40: return p
    s = np.arange(9., L - 9, 1.); h = lambda t: (lambda d: np.arctan2(d[:, 1], d[:, 0]))(at(p, t + .8, c) - at(p, t - .8, c)); t = np.abs((h(s + 7) - h(s - 7) + np.pi) % (2 * np.pi) - np.pi)
    if t.max() < np.radians(138): return p
    m = float(s[np.flatnonzero(t > t.max() - .05)].mean()); a, b = at(p, [m - 8.5, m + 8.5], c); 
    if np.hypot(*(a - b)) > 15: return p
    q = uturn(np.r_[a[:2], 0], np.r_[b[:2], 0], float(h(np.array([m - 8.5]))[0]), R)[:, :2]; print('  round end at', at(p, [m], c)[0].round().tolist()); return np.concatenate([cut(p, 0, m - 8.6), q, cut(p, m + 8.6, L)])

def unary_union(l):      # noqa: replaces shapely's everywhere below: snaps to a 1/1024 m grid when the exact way fails
    l = list(l) if not hasattr(l, 'geom_type') else l
    try: return shapely.union_all(l) if not hasattr(l, 'geom_type') else shapely.unary_union(l)
    except shapely.errors.GEOSException: return shapely.union_all([shapely.make_valid(g) for g in (l if isinstance(l, list) else [l])], grid_size=1 / 1024)

# overlays that fail because of a crossing one part in a million away are done again on a fine grid
def _sure(name):
    f = getattr(shapely.geometry.base.BaseGeometry, name)
    def g(a, b, *k, **kw):
        try: return f(a, b, *k, **kw)
        except shapely.errors.GEOSException: return getattr(shapely, name)(shapely.make_valid(a), shapely.make_valid(b), grid_size=1 / 1024)
    setattr(shapely.geometry.base.BaseGeometry, name, g)
for _n in ('difference', 'intersection', 'union'): _sure(_n)
