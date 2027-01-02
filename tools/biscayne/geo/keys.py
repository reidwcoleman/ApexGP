"""The southern half of the world, spliced into the same data the city is made from: real Miami down to 25.735 N, and real Key Largo, moved by a fixed shift (docs/biscayne/KEYS.md) to the south of the city.
Its cut ends become mangrove shore; our own low bridge joins US-1 to the Rickenbacker Causeway; the highway's other end turns round where a bridge is closed for works.
Reads assets-src/biscayne/geo/{osm.json, county_buildings.json, keys/*} and the photograph (work/ndvi.npy, nir.npy), writes  osm_all.json, houses_all.json, keys/dem_key.npy and work/keys.pkl (cut, canals, mangroves, the lot ...).
  assets-src/biscayne/venv/bin/python tools/biscayne/geo/keys.py"""
import json, os, sys, math, struct, pickle, numpy as np, shapely
from shapely import Polygon, LineString, Point
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(__file__)); from proj import xz, ll, B
SRC = 'assets-src/biscayne/geo/'; K = SRC + 'keys/'; WORK = os.environ.get('GEO_WORK', SRC + 'work/'); os.makedirs(WORK, exist_ok=True)
CK = math.cos(math.radians(25.1)) * 111319.5
def k2g(lat, lon): return (lon + 80.475) * CK - 5950, (25.135 - lat) * 110763 + 1050          # the shift, once and for all
XY = lambda *p: np.array(p, float) + (-5950, 1050)          # KEYS.md's X, Y -> game
Z_KEY = 4300.          # everything south of this belongs to the Keys (open bay on both sides of the line)
# ---- the lot of the house (KEYS.md): M = middle of its shore side, u along the shore, w inland
M_, U_, W_ = np.array([-2943.5, 5754.9]), np.array([.8115, -.5843]), np.array([.5843, .8115]); LOT = Polygon([M_ - U_ * 10, M_ + U_ * 10, M_ + U_ * 10 + W_ * 31, M_ - U_ * 10 + W_ * 31]); LOT_Y = 1.30
CUT = XY((3000, 3700), (3560, 3560), (3680, 3590), (3762, 3622), (3800, 3668), (3815, 3720), (3835, 3775), (3862, 3812), (3900, 3806), (3950, 3822), (3985, 3830), (4030, 3806), (4075, 3790), (4118, 3772), (4150, 3738), (4180, 3706), (4212, 3730), (4236, 3765), (4300, 3742), (4420, 3738), (4520, 3748), (4590, 3790), (4640, 3850), (4720, 3905), (4900, 3905), (4900, 6300), (3560, 6230), (3480, 6205), (3400, 6185), (3300, 6195), (3200, 6180), (3100, 6190), (3000, 6165), (2900, 6150), (2800, 6165), (2700, 6130), (2600, 6090), (2560, 6000), (2540, 5900), (2520, 5800), (2500, 5720), (2480, 5670), (2455, 5610), (2435, 5540), (2420, 5470), (2405, 5400), (2390, 5320), (2370, 5250), (2340, 5180), (2250, 5120), (2250, 4600))
def wild(p, amp=9., step=9., seed=5):
    """a natural line instead of a straight cut"""
    q = np.vstack([p, p[:1]]); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; s = np.arange(0, L[-1], step); r = np.c_[np.interp(s, L, q[:, 0]), np.interp(s, L, q[:, 1])]; g = np.random.default_rng(seed); from scipy.ndimage import gaussian_filter1d as gf; r = gf(r, 1.6, axis=0, mode='wrap')
    n = sum(gf(g.normal(size=(len(s), 2)), w, axis=0, mode='wrap') * math.sqrt(w) * a for w, a in ((5, 1.3), (1.6, .8))); return shapely.make_valid(Polygon(r + n * amp))
def bridge(P0, h0, P1, h1, R0=320., R1=600.):
    """centre line: arc, straight, arc, from pose to pose, both arcs to the left -> points every 8 m, their distance along"""
    from scipy.optimize import brentq
    ln = lambda h: np.array([math.sin(h), -math.cos(h)]); C0, C1 = P0 + ln(h0) * R0, P1 + ln(h1) * R1          # (h in the plan: x east, z south; left of the way = minus the normal)
    a0 = lambda h: C0 - ln(h) * R0; a1 = lambda h: C1 - ln(h) * R1
    def f(h): d = a1(h) - a0(h); return math.sin(h) * d[0] - math.cos(h) * d[1]
    hs = np.linspace(h0 - 2.4, h0 - .3, 400); v = [f(h) for h in hs]; best = None
    for i in range(len(hs) - 1):
        if v[i] * v[i + 1] < 0:
            h = brentq(f, hs[i], hs[i + 1]); d = a1(h) - a0(h)
            if d @ (math.cos(h), math.sin(h)) > 0 and h > h1 - .02: best = h
    h = best; o = [a0(t) for t in np.linspace(h0, h, int(R0 * abs(h - h0) / 8) + 1)]; a, b = a0(h), a1(h); n = int(np.hypot(*(b - a)) / 8); o += [a + (b - a) * t for t in np.linspace(0, 1, n + 1)[1:]]; o += [a1(t) for t in np.linspace(h, h1, int(R1 * abs(h1 - h) / 8) + 1)[1:]]; return np.array(o), h
def main():
    A = json.load(open(SRC + 'osm.json'))['elements']; S = json.load(open(K + 'osm_south.json'))['elements']; Q = json.load(open(K + 'osm_key.json'))['elements']; have = {(e['type'], e['id']) for e in A}; S = [e for e in S if (e['type'], e['id']) not in have]; print('south adds', len(S))
    g2 = lambda x, z: dict(zip(('lat', 'lon'), ll(x, z)))
    # north of the seam nothing of the south's own may change the city; Virginia Key ends in a shore of its own, the high bridge to it is gone
    drop = {42677342, 42691106}; keep = []
    far = lambda e: e['type'] == 'way' and e.get('geometry') and (lambda p: p[0] > -2985 and p[1] > 2700)(xz(np.mean([q['lat'] for q in e['geometry'] if q]), np.mean([q['lon'] for q in e['geometry'] if q])))
    A = [e for e in A if e.get('id') not in drop and not ('Rickenbacker' in e.get('tags', {}).get('name', '') and far(e))]; S = [e for e in S if e.get('id') not in drop and not (far(e) and e.get('tags', {}).get('natural') != 'coastline') and not (e['type'] == 'node' and xz(e['lat'], e['lon'])[0] > -2960)]
    # ---- Key Largo in game metres; ids get a digit in front so that nothing meets by chance
    cut = wild(CUT); ways, nodes = {}, []; nid = lambda i: 7_000_000_000_000 + i; NP = {}
    for e in Q:
        t = e.get('tags', {})
        if e['type'] == 'node': p = k2g(e['lat'], e['lon']); nodes.append(dict(id=nid(e['id']), t=t, p=np.array(p))); continue
        if e['type'] == 'relation' or not e.get('geometry'): continue
        p = np.array([k2g(q['lat'], q['lon']) for q in e['geometry'] if q]); n = [nid(i) for i in e['nodes']]
        if len(n) != len(p): continue
        ways[e['id']] = dict(id=nid(e['id']), t=dict(t), p=p, n=n)
    new = [0]
    def fresh(): new[0] += 1; return 8_000_000_000_000 + new[0]
    def insert(w, q):
        """a node in way w where it passes q -> its id, place"""
        l = LineString(w['p']); s = l.project(Point(q)); r = np.array(l.interpolate(s).coords[0]); c = np.r_[0, np.cumsum(np.hypot(*np.diff(w['p'], axis=0).T))]; i = int(np.searchsorted(c, s)); i = min(max(i, 1), len(c) - 1)
        for j in (i - 1, i):
            if abs(c[j] - s) < 3: return w['n'][j], w['p'][j]
        k = fresh(); w['p'] = np.insert(w['p'], i, r, 0); w['n'] = w['n'][:i] + [k] + w['n'][i:]; return k, r
    add = lambda p, n, **t: ways.__setitem__(-len(ways) - 1, dict(id=fresh(), t={k.replace('_', ':') if k == 'lanes_forward' else k: v for k, v in t.items()}, p=np.array(p, float), n=list(n)))
    TR = [w for w in ways.values() if w['t'].get('highway') == 'trunk']; hd = lambda w: (w['p'][-1] - w['p'][0]) @ (1, -1) > 0; NB, SB = [w for w in TR if hd(w)], [w for w in TR if not hd(w)]
    for w in TR: w['t']['name'] = 'Overseas Highway'
    near = lambda L, q: min(L, key=lambda w: LineString(w['p']).distance(Point(q)))
    # the bridge.  NB leaves the key, SB comes back; at Hobie Island they meet the causeway's own carriageways
    q0 = XY(4182, 3764); a, b = near(NB, q0), near(SB, q0); ia, pa = insert(a, q0); ib, pb = insert(b, q0); j = a['n'].index(ia); d = a['p'][j] - a['p'][j - 1]; h0 = math.atan2(d[1], d[0]); a['p'], a['n'] = a['p'][:j + 1], a['n'][:j + 1]; j = b['n'].index(ib); b['p'], b['n'] = b['p'][j:], b['n'][j:]
    for w in list(ways.values()):          # what is left of both beyond
        if w in TR and w is not a and w is not b and w['p'].mean(0)[0] > pa[0]: w['dead'] = 1
    HW = next(e for e in S if e['id'] == 475911019)          # westbound: begins at the old bridge's foot
    HE = next(e for e in S + A if e['id'] == 134407969); wn, en = HW['nodes'][0], HE['nodes'][-1]; wp, ep = (np.array(xz(*[e['geometry'][i][k] for k in ('lat', 'lon')])) for e, i in ((HW, 0), (HE, -1))); print('Hobie Island: west', wp.round(1), 'east', ep.round(1))
    mid = (wp + ep) / 2; C, h = bridge((pa + pb) / 2, h0, mid, -math.pi); s = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]; u = np.gradient(C, axis=0); u /= np.hypot(*u.T)[:, None]; rt = np.c_[-u[:, 1], u[:, 0]]; L = s[-1]; half0, half1 = np.hypot(*(pa - pb)) / 2, np.hypot(*(wp - ep)) / 2; sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); half = half0 + (5.35 - half0) * sm(s / 190) + (half1 - 5.35) * sm((s - L + 90) / 90)
    nb, sb = C + rt * half[:, None], (C - rt * half[:, None])[::-1]; nb[0], nb[-1], sb[0], sb[-1] = pa, wp, ep, pb; tip = LineString(C[s < 118]).buffer(27, quad_segs=6); print('bridge: length %.0f, straight heading %.1f deg west of north' % (L, math.degrees(math.pi / 2 + h) * -1), 'half', round(half0, 1), round(half1, 1))
    T = dict(highway='trunk', oneway='yes', lanes='2', maxspeed='55 mph', name='Overseas Highway'); F0, F1 = 104, 40          # metres of the way that lie on land at each end
    for p, n0, n1, flip in ((nb, ia, wn, 0), (sb, en, ib, 1)):
        c = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; e0, e1 = (F1, F0) if flip else (F0, F1); i, j = int(np.searchsorted(c, e0)), int(np.searchsorted(c, c[-1] - e1)); n = [n0] + [fresh() for _ in p[1:-1]] + [n1]; add(p[:i + 1], n[:i + 1], **T); [add(p[a_:b_ + 1], n[a_:b_ + 1], bridge='yes', layer='1', piece=str(a_), **T) for a_, b_ in zip(np.linspace(i, j, 8).astype(int)[:-1], np.linspace(i, j, 8).astype(int)[1:])]; add(p[j:], n[j:], **T)          # (in pieces of some 270 m: no lane of the city is longer than a kilometre)
    # the other end: SB turns round to the left into NB
    q1 = XY(2476, 5440); b = near(SB, q1); ib, p1 = insert(b, q1); j = b['n'].index(ib); d = b['p'][j] - b['p'][j - 1]; d /= np.hypot(*d); a = near(NB, p1 + np.array([d[1], -d[0]]) * 75); ln = np.array([d[1], -d[0]]); x = LineString([p1, p1 + ln * 160]).intersection(LineString(a['p'])); p2 = np.array(x.coords[0]); ia, p2 = insert(a, p2); w_ = np.hypot(*(p2 - p1)); c = (p1 + p2) / 2; r = w_ / 2; print('turning place across', round(w_, 1), p1.round(1), p2.round(1))
    ring = [c + (p1 - c) * math.cos(t) + d * r * math.sin(t) for t in np.linspace(0, math.pi, 19)]; ring[0], ring[-1] = p1, p2; add(ring, [ib] + [fresh() for _ in ring[1:-1]] + [ia], highway='trunk', oneway='yes', lanes='2', maxspeed='25 mph', name='Overseas Highway', turning='1'); stub = [b['p'][j], b['p'][j] + d * 22, b['p'][j] + d * 44]; add(stub, [fresh()] * 1 + [fresh(), fresh()], highway='service', name='closed')
    b['p'], b['n'] = b['p'][:j + 1], b['n'][:j + 1]; k = a['n'].index(ia); a['p'], a['n'] = a['p'][k:], a['n'][k:]
    for w in TR:
        if w is not a and w is not b and w['p'].mean(0)[0] < min(p1[0], p2[0]): w['dead'] = 1
    # the lane to the house, and a gap in the middle of the highway in front of it
    lane = near([w for w in ways.values() if w['t'].get('highway') == 'service'], XY(3045, 4750)); e0 = XY(3030, 4728); print('lane', lane['p'][0].round(1), lane['p'][-1].round(1), len(lane['p']))
    if np.hypot(*(lane['p'][0] - e0)) > np.hypot(*(lane['p'][-1] - e0)): lane['p'], lane['n'] = lane['p'][::-1], lane['n'][::-1]
    lane['p'][0] = e0; lane['t'] = dict(highway='residential', name='Sandspur Lane', maxspeed='15 mph', lw='2.35', sandy='1'); tn = {n for w in SB for n in w['n']}; f = next(i for i, n in enumerate(lane['n']) if n in tn); lane['p'], lane['n'] = lane['p'][:f + 1], lane['n'][:f + 1]; jn, jp = lane['n'][-1], lane['p'][-1]; print('lane meets the highway at', jp.round(1))
    # median openings: a way between the two carriageways is a street
    live = [w for w in TR if 'dead' not in w]; ns, nn = {n for w in live if not hd(w) for n in w['n']}, {n for w in live if hd(w) for n in w['n']}; gaps = 0; pos = {}
    for w in list(ways.values()):
        if w['t'].get('highway') == 'service' and set(w['n']) & ns and set(w['n']) & nn:
            i, k = sorted((next(i for i, n in enumerate(w['n']) if n in ns), next(i for i, n in enumerate(w['n']) if n in nn)))
            if LineString(w['p'][i:k + 1]).length < 60: gaps += 1; add(w['p'][i:k + 1], w['n'][i:k + 1], highway='residential', lanes='2', gap='1'); pos[w['n'][i]] = w['p'][i]; pos[w['n'][k]] = w['p'][k]
    if not any(np.hypot(*(p - jp)) < 60 for p in pos.values()): o = near([w for w in live if hd(w)], jp); q = np.array(shapely.shortest_line(LineString(o['p']), Point(jp)).coords[0]); k, q = insert(o, q); add([jp, q], [jn, k], highway='residential', lanes='2', gap='1'); gaps += 1
    print('openings in the median', gaps)
    # ---- what is kept: inside the cut; houses, private streets
    land_ends = unary_union([cut, tip]); shapely.prepare(land_ends); out = []
    for w in ways.values():
        if 'dead' in w or len(w['p']) < 2: continue
        t = w['t']; syn = w['id'] >= 8_000_000_000_000; h = t.get('highway')
        if h in ('trunk',) or syn: out.append(w); continue
        if h and h in ('residential', 'unclassified', 'tertiary') and t.get('access') in ('private', 'no'): t['highway'] = 'service'
        if t.get('natural') == 'coastline': out.append(w); continue
        m = shapely.contains_xy(land_ends, *w['p'].T)
        if m.all(): out.append(w); continue
        if not m.any() or t.get('natural') or t.get('leisure') or t.get('landuse') or 'building' in t or t.get('man_made') == 'pier' and m.mean() < .1: 
            if t.get('man_made') == 'pier' and land_ends.distance(LineString(w['p'])) < 1: out.append(w)
            continue
        i = 0          # (streets that cross the cut: the piece inside, ended 14 m before it)
        while i < len(m):
            if not m[i]: i += 1; continue
            k = i
            while k + 1 < len(m) and m[k + 1]: k += 1
            if k - i >= 1: out.append({**w, 'id': fresh(), 'p': w['p'][i:k + 1], 'n': w['n'][i:k + 1]})
            i = k + 1
    lotb = LOT.buffer(1.); ring_ = LineString(ring); rl = unary_union([LineString(w['p']) for w in out if w['t'].get('highway') == 'trunk' and w['id'] >= 8_000_000_000_000]).buffer(13)
    n0 = len(out); out = [w for w in out if not (w['t'].get('man_made') == 'pier' and LineString(w['p']).distance(LOT) < 7)]; print('docks taken from the lot', n0 - len(out))          # (the house has its own)
    nodes = [n for n in nodes if land_ends.contains(Point(n['p'])) and Point(n['p']).distance(LOT) > 4]
    # ---- canals that the map has only as lines: as wide as the photograph shows; mangroves in the lagoon the same way
    import photo, cv2
    N, V = photo.nir(), photo.ndvi(); C_ = np.load(WORK + 'rgb.npy', mmap_mode='r'); x0, z0, x1, z1 = -3560, 4640, -1180, 7300; r0, c0 = photo.px(x0, z0); r1, c1 = photo.px(x1, z1); nir, ndv, rgb = np.array(N[r0:r1, c0:c1]), np.array(V[r0:r1, c0:c1]), np.array(C_[r0:r1, c0:c1]); 
    lum = rgb.astype('f4').mean(2); wet = ((nir < 62) & (lum < 92) & (ndv < 118)).astype('u1'); wet = cv2.morphologyEx(cv2.medianBlur(wet, 5), cv2.MORPH_CLOSE, np.ones((9, 9), 'u1')); wet = cv2.morphologyEx(wet, cv2.MORPH_OPEN, np.ones((7, 7), 'u1')); print('nir', np.percentile(nir, [5, 25, 50, 75, 95]), 'wet', wet.mean())
    def rast(g): m = np.zeros(wet.shape, 'u1'); cv2.fillPoly(m, [np.round((shapely.get_coordinates(r) - (x0, z0)) * 2).astype(np.int32) for r in shapely.get_parts(shapely.get_rings(shapely.get_parts(g)))], 1); return m
    def outline(m, tol, least):
        cs, hi = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); o = []
        for i, c in enumerate(cs):
            if hi[0][i][3] >= 0 or len(c) < 8: continue
            hs = []; k = hi[0][i][2]
            while k >= 0: hs += [cs[k][:, 0] / 2 + (x0, z0)] if len(cs[k]) > 40 else []; k = hi[0][k][0]
            p = shapely.make_valid(Polygon(c[:, 0] / 2 + (x0, z0), hs)); o += [q for q in shapely.get_parts(p) if q.geom_type == 'Polygon' and q.area > least]
        return unary_union(o).simplify(tol) if o else Polygon()
    cl = [LineString(w['p']) for w in ways.values() if w['t'].get('waterway') == 'canal']; road = unary_union([LineString(w['p']).buffer(6.5) for w in out if w['t'].get('highway') in ('residential', 'tertiary', 'trunk')]); core = unary_union([l.buffer(7., cap_style='flat') for l in cl]); band = unary_union([l.buffer(17, cap_style='flat') for l in cl]); can = outline(wet & rast(band), .8, 120); canals = unary_union([can, core]).buffer(1.6).buffer(-1.6).difference(road).intersection(cut); canals = unary_union([p for p in shapely.get_parts(canals) if p.area > 250]).simplify(.5)
    lag = Polygon(XY((2440, 5640), (2900, 5640), (3000, 5650), (3110, 5790), (3100, 5900), (3060, 6300), (2480, 6300))); green = ((ndv > 140) & (nir > 60)).astype('u1'); green = cv2.morphologyEx(cv2.medianBlur(green, 7), cv2.MORPH_CLOSE, np.ones((11, 11), 'u1')); green = cv2.morphologyEx(green, cv2.MORPH_OPEN, np.ones((9, 9), 'u1')) & rast(lag.intersection(cut)); mang = outline(green, .9, 130)
    print('canals km2 %.3f' % (canals.area / 1e6), 'mangrove land km2 %.3f' % (mang.area / 1e6))
    # ---- everything as OpenStreetMap elements in the city's own degrees
    E = []
    for w in out:
        t = {k: v for k, v in w['t'].items()}; t['keys'] = '1'; E.append(dict(type='way', id=w['id'], tags=t, nodes=w['n'], geometry=[g2(*p) for p in w['p']]))
    for n in nodes: E.append(dict(type='node', id=n['id'], tags={**n['t'], 'keys': '1'}, **g2(*n['p'])))
    json.dump(dict(elements=A + S + E), open(SRC + 'osm_all.json', 'w')); print('elements', len(A), '+', len(S), '+', len(E))
    # ---- houses: the county's for the mainland, FEMA's for the Keys
    H = json.load(open(SRC + 'county_buildings.json'))['features']; m = json.load(open(K + 'houses_south.json')).get('features', []); H += m; rl = unary_union([rl, ring_.buffer(11), LineString(stub).buffer(9), lotb]); shapely.prepare(rl); hs = 0; gone = []
    for f in json.load(open(K + 'houses_key.json'))['features']:
        g = f['geometry']; f2 = lambda r: [list(ll(*k2g(b, a)))[::-1] for a, b in r]; p = shapely.make_valid(shapely.transform(shapely.from_geojson(json.dumps(g)), lambda c: np.array([k2g(b, a) for a, b in c])))
        if not land_ends.contains(p.centroid) or p.intersects(rl): gone += [p] if p.intersects(rl) else []; continue
        g = dict(type=g['type'], coordinates=[f2(r) for r in g['coordinates']] if g['type'] == 'Polygon' else [[f2(r) for r in q] for q in g['coordinates']]); pr = f['properties']; H.append(dict(type='Feature', geometry=g, properties=dict(HEIGHT=0, keys=1, h=pr.get('HEIGHT'), occ=pr.get('OCC_CLS'), use=pr.get('PRIM_OCC')))); hs += 1
    json.dump(dict(type='FeatureCollection', features=H), open(SRC + 'houses_all.json', 'w')); print('houses of the Keys', hs, 'in the way', len(gone))
    # ---- the elevation model (a tile of 32 x 32 of two planes: height, mask)
    d = open(K + 'dem_key.tif', 'rb').read(); o = struct.unpack('<I', d[4:8])[0]; n = struct.unpack('<H', d[o:o + 2])[0]; tg = {}
    for i in range(n):
        t, ty, c, v = struct.unpack('<HHI4s', d[o + 2 + i * 12:o + 14 + i * 12]); sz = {3: 2, 4: 4, 12: 8, 16: 8}.get(ty, 1); raw = v if sz * c <= 4 else d[struct.unpack('<I', v)[0]:][:sz * c]; tg[t] = np.frombuffer(raw[:sz * c], {3: '<u2', 4: '<u4', 12: '<f8', 16: '<u8'}.get(ty, 'u1'))
    w, h_, rps = int(tg[256][0]), int(tg[257][0]), int(tg[278][0]); pl = int(tg.get(284, [1])[0]); a = b''.join(d[int(i):int(i) + int(c)] for i, c in zip(tg[273], tg[279])); a = np.frombuffer(a, '<f4'); a = a[:w * h_ * 2].reshape(h_, w, 2)[..., 0] if pl == 1 else a[:w * h_].reshape(h_, w); np.save(K + 'dem_key.npy', a); print('elevation', a.shape, np.nanpercentile(a, [1, 25, 50, 75, 99]).round(2))
    pickle.dump(dict(cut=land_ends, tip=tip, canals=canals, mang=mang, lag=lag, lot=LOT, centre=C, F0=F0, F1=F1, ring=np.array(ring), stub=np.array(stub), drive=e0, wp=wp), open(WORK + 'keys.pkl', 'wb'))
if __name__ == '__main__': main()
