"""Everything that stands on the ground, one table per sort, rows x,y,z,yaw,scale,seed.  -> public/biscayne/geo/things.binz   (yaw 0 faces south, forward = [sin yaw, cos yaw])"""
from base import *
from sample import World
from zones import zone_of, IDS
from roads import num
from scipy import ndimage as nd
import photo
D = load('roads'); E = D['E']; C = D['C']; P = D['P']; RG = load('regions'); BD = load('buildings'); NET = load('net'); LN = NET['LN']
for e, (ws, w) in zip(E, RG['W']): e['Ws'], e['W'] = ws, w; e['L'] = cum(e['p'])[-1]
rnd = np.random.default_rng(25)
SORTS = 'palm_coconut palm_royal palm_sabal palm_date oak seagrape fig bush hedge lamp_street lamp_deco lamp_highway signal signal_ped sign_stop sign_street bench bin hydrant meter bollard busstop newsbox parked cafe umbrella lounger lifeguard yacht boat ac_roof dumpster cone fence billboard planter flag pool cruise_ship container crane mangrove'.split()
SOUTH = 'GEO_NORTH' in os.environ          # (only the south is built, to try things out: no beach, no port)
LOTB = unary_union([KEY['lot'].buffer(1.5), Point(KEY['drive']).buffer(5.5)]); shapely.prepare(LOTB)          # the lot of the house stays bare
yaw_of = lambda d: np.arctan2(d[..., 0], d[..., 1])            # the yaw whose forward is d (x, z)
class Put:
    """places things: never on a lane, in a house, in the water or in each other"""
    def __init__(s):
        s.t = {k: [] for k in SORTS}; s.g = {}; s.W = World(); s.road = RG['road']; s.level = polys(unary_union([RG['road'], RG['svc']])); s.solid = RG['solids']; s.bl = STRtree(BD['G']); s.piers = load('piers')
        s.decks = polys(unary_union([d['open'] for d in RG['S'].values()])).buffer(9)
        for g in (s.road, s.level, LAND, s.solid, s.decks): shapely.prepare(g)
        s.rd = STRtree(segs(s.level)); s.lane = STRtree([LineString(l['q'][:, :2]) for l in LN if l['q'][:, 2].max() < 5 and l['cls'] < 9])
        for x, z, r, *_ in s.piers: s.g.setdefault((int(x // 4), int(z // 4)), []).append((x, z, r))
    def free(s, x, z, r):
        i, j = int(x // 4), int(z // 4)
        for a in range(i - 2, i + 3):
            for b in range(j - 2, j + 3):
                for (u, v, q) in s.g.get((a, b), ()):
                    if (u - x) ** 2 + (v - z) ** 2 < (q + r) ** 2: return False
        return True
    def many(s, sort, p, yaw=0., scale=1., seed=None, r=.4, off_road=.25, off_house=None, water=False, near=None, wet=False, inside=None, road_ok=False):
        """p: Nx2 -> how many found a place"""
        p = np.asarray(p, float).reshape(-1, 2); n = len(p)
        if not n: return 0
        yaw, scale = np.broadcast_to(yaw, n), np.broadcast_to(scale, n); seed = rnd.random(n) if seed is None else np.broadcast_to(seed, n); g = shapely.points(p); ok = np.ones(n, bool)
        if not road_ok: ok &= ~shapely.contains_xy(s.level, *p.T); ok &= shapely.distance(g, s.rd.geometries[s.rd.nearest(g)]) >= off_road
        ok &= ~shapely.contains_xy(LOTB, *p.T); ok &= ~shapely.contains_xy(LAND, *p.T) if water else shapely.contains_xy(LAND, *p.T); ok &= ~shapely.contains_xy(s.solid, *p.T); oh = r if off_house is None else off_house
        if oh is not None: a, _ = s.bl.query(g, predicate='dwithin', distance=max(oh, .01)); ok[a] = False
        nr = land_h(*p.T) if near is None else near
        if water: y = np.zeros(n); ok &= ~shapely.contains_xy(s.decks, *p.T)          # (no masts below a bridge)
        else: y, kd, _ = s.W.at(p[:, 0], p[:, 1], nr); ok &= np.isfinite(y) & (kd != 10); ok &= wet | (kd != 11)
        c = 0
        for i in np.flatnonzero(ok):
            x, z = p[i]
            if r and not s.free(x, z, r): continue
            if r: s.g.setdefault((int(x // 4), int(z // 4)), []).append((x, z, r))
            s.t[sort].append((x, y[i], z, yaw[i], scale[i], seed[i])); c += 1
        return c
def segs(g):
    from mesh import segs_of
    return shapely.linestrings(segs_of(g))
def along(e, sg, gap, out=.7, a=8., b=8., jit=0.):
    """points beside the kerb of an edge, with the yaw that looks at the road"""
    s = np.arange(a, e['L'] - b, gap); s = s + rnd.uniform(-jit, jit, len(s)) if jit else s
    if not len(s): return np.zeros((0, 2)), np.zeros(0), s
    q = at(np.c_[e['p'][:, :2], e['e']], s); u = at(e['p'][:, :2], s + .5) - at(e['p'][:, :2], s - .5); u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]; n = np.c_[-u[:, 1], u[:, 0]] * sg; w = np.interp(s, e['Ws'], e['W'][1 if sg > 0 else 0]); return q[:, :2] + n * (w + out)[:, None], yaw_of(-n), s
def main():
    global S_RD; S = Put(); T_ = S.t; S_RD = S.rd; zo = lambda p: np.array(IDS)[zone_of(*np.asarray(p).reshape(-1, 2).T)]
    beach = ('ocean_drive', 'south_beach', 'south_pointe'); isles = ('star_island', 'palm_island', 'venetian', 'sunset_isles')
    mid = np.array([at(e['p'][:, :2], [e['L'] / 2])[0] for e in E]); ez = zo(mid)
    # ---- signals: a mast on the far right corner, its arm over the lanes it speaks to
    legs = {}
    for l in LN:
        if 'edge' in l: legs.setdefault((l['edge'], l['fwd'], 'x'), []).append(l)
    inc = {}
    for i, e in enumerate(E): inc.setdefault(e['c0'], []).append((i, 0)); inc.setdefault(e['c1'], []).append((i, 1))
    for sg in NET['sigs']:
        for (i, k), (_, g, gl) in sg['legs'].items():
            e = E[i]; ls = legs.get((i, k == 1, 'x'), [])
            if not ls: continue
            p1 = ls[0]['q'][-1][:2]; d = ls[0]['q'][-1][:2] - ls[0]['q'][-2][:2]; d /= np.hypot(*d); right = np.array([-d[1], d[0]]); c = C[sg['c']]['p']; edge = max((l['q'][-1][:2] - p1) @ right for l in ls) + ls[0]['w'] / 2; inner = min((l['q'][-1][:2] - p1) @ right for l in ls); far = (c - p1) @ d
            for back in (2, 3, 1, 0, -1): # beyond the junction, the first free corner on the right
                hit = False
                for extra in np.arange(edge + .8, edge + 9, .6):
                    pos = p1 + d * (2 * far + 1.5 * back) + right * extra
                    if (2 * far + 1.5 * back) < 7: continue
                    if S.many('signal', [pos], yaw_of(-d), max(4., extra - inner - .3), g, r=.3, off_road=.5): hit = True; break
                if hit: break
            else:
                pos = p1 + d * 1. + right * (edge + 1); S.many('signal', [pos], yaw_of(-d), max(3.5, edge - inner + .8), g, r=.3, off_road=.35)
    for l in LN:            # stop signs
        if l['stop'] and l['right'] < 0 and 'edge' in l:
            d = l['q'][-1][:2] - l['q'][-2][:2]; d /= np.hypot(*d); right = np.array([-d[1], d[0]])
            for ex in np.arange(l['w'] / 2 + .6, 7, .5):
                if S.many('sign_stop', [l['q'][-1][:2] + right * ex - d * .3], yaw_of(-d), r=.2, off_road=.4): break
    for ci, l in inc.items():         # street names at the corners
        ns = {E[i]['name'] for i, k in l if E[i]['name']}
        if len(ns) < 2 or max(E[i]['cls'] for i, _ in l) > 4 and len(l) < 3: continue
        for a in np.arange(.8, 7, 1.57):
            for r_ in np.arange(6, 17, 1.):
                if S.many('sign_street', [C[ci]['p'] + r_ * np.array([np.cos(a), np.sin(a)])], a, r=.2, off_road=.45): break
            else: continue
            break
    g_ = {}
    from zones import ZONES
    from sample import World
    a = bx.read(OUT + 'net.binz')[0]; w, we, wk = a['wp'], a['we'], a['wk']; ps, yw, sd = [], [], []
    for (i, j), k, g in zip(we, wk, a['wsig']):
        if k == 1 and g >= 0:
            p, q = w[i][[0, 2]], w[j][[0, 2]]; d = q - p; L = np.hypot(*d)
            if L < 4: continue
            d = d / L; n = np.array([-d[1], d[0]])
            for o, s in ((p, 1), (q, -1)): ps.append(o - d * s * .7 + n * 1.9); yw.append(yaw_of(d * s)); sd.append(g)
    S.many('signal_ped', np.array(ps), np.array(yw), 1, np.array(sd), r=.25, off_road=.3)
    # ---- lamps
    lampn = [n['p'] for n in nodes if n['t'].get('highway') == 'street_lamp']; near = S.rd.nearest(shapely.points(np.array(lampn))); q = shapely.get_coordinates(shapely.line_interpolate_point(S.rd.geometries[near], shapely.line_locate_point(S.rd.geometries[near], shapely.points(np.array(lampn))))); S.many('lamp_street', lampn, yaw_of(q - np.array(lampn)), r=.4, off_road=.3)
    for i, e in enumerate(E):
        z = ez[i]
        if e['inner'] or e['L'] < 24: continue
        if 'keys' in e['t']:          # few lamps there: on the highway only round its lights, one now and then in the other streets
            if e['cls'] == 2:
                if e['bridge']: continue
                p, y, s = along(e, 1, 58, 2.6, 20, 12); near_ = np.array([min((np.hypot(*(C[g['c']]['p'] - q)) for g in NET['sigs']), default=1e9) < 170 for q in p], bool); S.many('lamp_highway', p[near_], y[near_], 1, r=.5, off_road=.6) if len(p) and near_.any() else 0
            elif 'sandy' not in e['t'] and 'gap' not in e['t']: p, y, s = along(e, 1 if i % 2 else -1, 105, 1.4, 30, 20, 8); S.many('lamp_street', p, y, r=.4, off_road=.7)
            continue
        if e['cls'] <= 1 or e['hw'].startswith('trunk') or z == 'macarthur':
            if e['hw'].endswith('link') and e['L'] < 60: continue
            for sg in ((1,) if e['one'] else (1, -1)):
                hi = e['e'].max() > 0; s = np.arange(20, e['L'] - 12, 52.)
                if not len(s): continue
                q = at(np.c_[e['p'][:, :2], e['e']], s); u = at(e['p'][:, :2], s + .5) - at(e['p'][:, :2], s - .5); u /= np.hypot(*u.T)[:, None]; n = np.c_[-u[:, 1], u[:, 0]] * sg; up = q[:, 2] > .05; w = np.interp(s, e['Ws'], e['W'][1 if sg > 0 else 0]); o = w + np.where(up, .16, 1.1); p = q[:, :2] + n * o[:, None]
                S.many('lamp_highway', p[~up], yaw_of(-n[~up]), 1, r=.5, off_road=.6)
                for pp, nn, h in zip(p[up], n[up], q[up, 2]):       # on the parapet of a bridge
                    y, kd, _ = S.W.at([pp[0]], [pp[1]], [land_h(*pp) + h + .9])
                    if np.isfinite(y[0]) and abs(y[0] - land_h(*pp) - h) < 1.2 and kd[0] == 3: T_['lamp_highway'].append((pp[0], y[0], pp[1], yaw_of(-nn), 1, rnd.random()))
            continue
        deco = z == 'ocean_drive' or e['name'] in ('Lincoln Road', 'Española Way') or z == 'bayfront'; gap = 24 if deco else 30 if e['cls'] <= 3 else 36
        for sg in ((1, -1) if e['cls'] <= 3 or deco else (1 if i % 2 else -1,)):
            if e['one'] and sg == -1 and not np.isfinite(e['sw'][0]): continue
            p, y, s = along(e, sg, gap, .65, 11 if sg > 0 else 11 + gap / 2, 10); S.many('lamp_deco' if deco else 'lamp_street', p, y, r=.4, off_road=.4)
    # ---- parked cars: in the bays along the kerb, then in the lots
    for i, e in enumerate(E):
        if e['inner']: continue
        for sg, pk, bk in ((1, e['pr'], e.get('br', 0)), (-1, e['pl'], e.get('bl', 0))):
            if not pk: continue
            a0, b0 = [max((cum(l['q'])[0] for l in []), default=0)] * 2; lsf = legs.get((i, True, 'x'), []) + legs.get((i, False, 'x'), []); lp = LineString(e['p'][:, :2]); sp = [lp.project(Point(l['q'][k][:2])) for l in lsf for k in (0, -1)]; a0, b0 = (min(sp), max(sp)) if sp else (12, e['L'] - 12); s = np.arange(max(a0, 7) + 5.4, min(b0, e['L'] - 7) - 4.5, 6.7); full = .86 if ez[i] in beach or ez[i] in ('downtown', 'brickell') else .5; s = s[rnd.random(len(s)) < full]
            if not len(s): continue
            q = at(e['p'][:, :2], s); u = at(e['p'][:, :2], s + .5) - at(e['p'][:, :2], s - .5); u /= np.hypot(*u.T)[:, None]; n = np.c_[-u[:, 1], u[:, 0]] * sg; w = np.interp(s, e['Ws'], e['W'][1 if sg > 0 else 0]); d = u if e['one'] or sg > 0 else -u; p = q + n * (w - 1.12 - rnd.uniform(0, .12, len(s)))[:, None]; h = np.interp(s, cum(e['p']), e['e']); m = h < .01
            for l_ in lsf[:1]: S.many('parked', p[m], yaw_of(d[m]) + rnd.normal(0, .012, m.sum()), 1, rnd.integers(0, 60000, m.sum()), r=1.6, road_ok=True, off_house=.6)
    Y = load('yards')          # car parks: palms on the kerbed islands, cars only in the painted bays
    S.many('palm_royal', Y['sep_pts'], rnd.uniform(0, 6.28, len(Y['sep_pts'])), rnd.uniform(.85, 1.05, len(Y['sep_pts'])), r=.7, road_ok=True, off_house=1.2); ip = Y['isl_pts'][::2]; iz = zo(ip)
    for k in ('palm_sabal', 'palm_royal', 'palm_coconut'): m = np.array([(('palm_coconut' if z in beach else 'palm_royal') if h < .45 else 'palm_sabal') == k for z, h in zip(iz, np.sin(ip[:, 0] * .11 + ip[:, 1] * .07) * .5 + .5)]); S.many(k, ip[m], rnd.uniform(0, 6.28, m.sum()), rnd.uniform(.75, .95, m.sum()), r=.6, road_ok=True, off_house=1.2)
    for r in Y['rows']:
        o, u, n = r[:2], r[2:4], r[4:6]; c = o + u * (np.arange(int(r[6])) + .5)[:, None] * 2.6 + n * 2.72; m = rnd.random(len(c)) < .66; k = int(m.sum()); S.many('parked', c[m], yaw_of(n) + np.where(rnd.random(k) < .8, 0, np.pi), 1, rnd.integers(0, 60000, k), r=1.2, road_ok=True, off_house=.5)
    lots = RG['lots']; shapely.prepare(lots)
    # ---- street furniture
    bs = np.array([n['p'] for n in nodes if n['t'].get('highway') == 'bus_stop' and n['t'].get('shelter') != 'no']); g = S.rd.nearest(shapely.points(bs)); q = shapely.get_coordinates(shapely.line_interpolate_point(S.rd.geometries[g], shapely.line_locate_point(S.rd.geometries[g], shapely.points(bs)))); d = bs - q; d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; d = np.where(shapely.contains_xy(S.level, *bs.T)[:, None], -d, d); S.many('busstop', q + d * 2.2, yaw_of(-d), r=1.9, off_road=1.)
    for k, o in (('bench', 'bench'), ('waste_basket', 'bin')): v = np.array([n['p'] for n in nodes if n['t'].get('amenity') == k]); S.many(o, v, rnd.choice([0, np.pi / 2, np.pi, -np.pi / 2], len(v)), r=.6, off_road=.4)
    for i, e in enumerate(E):
        z = ez[i]
        if e['inner'] or e['cls'] not in (2, 3, 4) or e['e'].max() > 0 or e['hw'].startswith('trunk') or e['L'] < 30: continue
        city = z in beach or z in ('downtown', 'brickell', 'bayfront', 'edgewater')
        for sg in (1, -1):
            if e['one'] and sg == -1 and not np.isfinite(e['sw'][0]): continue
            if sg == 1: p, y, s = along(e, sg, 95, .6, 15, 15, 10); S.many('hydrant', p, y, r=.4)
            if not city: continue
            if e['pr' if sg > 0 else 'pl']: p, y, s = along(e, sg, 40.2, .5, 18, 12); S.many('meter', p, y, r=.2)
            p, y, s = along(e, sg, 62, .75, 19, 14, 6); S.many('bin', p, y, r=.4)
            if z in beach or e['cls'] <= 3: p, y, s = along(e, sg, 88, .9, 30, 20, 12); S.many('bench', p, y, r=.9)
            if e['cls'] <= 3: p, y, s = along(e, sg, 140, .7, 26, 20, 20); S.many('newsbox', p, y, r=.5)
            if z in ('downtown', 'brickell'): p, y, s = along(e, sg, 46, 1.1, 22, 16, 5); S.many('planter', p, y, r=.7)
    # ---- the beach
    lg = np.array([w['p'][:-1].mean(0) for w in ways if w['t'].get('building') == 'lifeguard_tower']); S.many('lifeguard', lg, np.pi / 2 - .15, r=5, off_house=None)
    shore = load('shore'); sh = STRtree(shapely.get_parts(shore)); sand = next(g for n, g in load('plan') if n == 'sand'); shapely.prepare(sand)
    for k in range(0 if SOUTH else 46):            # clubs: blocks of loungers in pairs under umbrellas
        l = max(shapely.get_parts(shapely.line_merge(shore)), key=lambda g: g.length); s = l.length * (k + .5) / 46 + rnd.uniform(-20, 20); a, b = (np.array(l.interpolate(np.clip(s + o, 0, l.length)).coords[0]) for o in (-6, 6)); u = (b - a) / np.hypot(*(b - a)); n = np.array([-u[1], u[0]]); c = (a + b) / 2; n = n if LAND.contains(Point(c + n * 10)) else -n; big = rnd.random() < .6; rows, cols = (4, rnd.integers(6, 13)) if big else (1, 3); col = rnd.random()
        for r_ in range(rows):
            for q_ in range(cols): m = c + n * (27 + r_ * 5.2) + u * (q_ - cols / 2) * 4.6 + rnd.normal(0, .25, 2); ok = S.many('umbrella', [m], 0, 1, col, r=.3, off_road=6); [S.many('lounger', [m + u * o - n * .3], yaw_of(-n) + rnd.normal(0, .06), 1, col, r=.55, off_road=6) for o in (-1.05, 1.05)] if ok else 0
    if not SOUTH: l = max(shapely.get_parts(shapely.line_merge(shore)), key=lambda g: g.length); s = rnd.uniform(0, l.length, 900); q = shapely.get_coordinates(l.interpolate(s)); u = shapely.get_coordinates(l.interpolate(np.minimum(s + 3, l.length))) - q; n = np.c_[-u[:, 1], u[:, 0]] / np.maximum(np.hypot(*u.T), 1e-6)[:, None]; sg = np.where(shapely.contains_xy(LAND, *(q + n * 9).T), 1, -1)[:, None]; S.many('umbrella', q + n * sg * rnd.gamma(3, 6, 900)[:, None] + n * sg * 11, 0, 1, None, r=1.6, off_road=6)
    # ---- tables on the pavement
    cafes = [n['p'] for n in nodes if n['t'].get('amenity') in ('restaurant', 'cafe', 'bar', 'ice_cream') and n['t'].get('indoor') != 'yes']; walk = polys(unary_union([g for n, g in load('plan') if n in ('sidewalk', 'paver')])); shapely.prepare(walk); wn = STRtree(shapely.get_parts(walk.buffer(-.9).boundary))
    def tables(c, u, n_):
        for t in range(n_):
            m = c + u * (t - (n_ - 1) / 2) * 3.1
            if walk.contains(Point(m)) and S.many('cafe', [m], rnd.uniform(0, 6.28), 1, None, r=1.15, off_road=1.4, off_house=.9): S.many('umbrella', [m + (.05, .05)], 0, 1, rnd.random(), r=0, off_road=1., off_house=.3)
    for c in cafes:
        g = shapely.get_parts(walk.buffer(0)) if False else None; j = wn.nearest(Point(c)); q = np.array(wn.geometries[j].interpolate(wn.geometries[j].project(Point(c))).coords[0])
        if np.hypot(*(q - c)) < 26: q2 = np.array(wn.geometries[j].interpolate(wn.geometries[j].project(Point(c)) + 1).coords[0]); d = q2 - q; tables(q, d / max(np.hypot(*d), 1e-6), rnd.integers(2, 5))
    for i, e in enumerate(E):        # Ocean Drive's west side is one long terrace
        if e['name'] == 'Ocean Drive' and -1050 < mid[i][1] < 330:
            west = -1 if at(e['p'][:, :2], [e['L']])[0][1] < e['p'][0][1] else 1; p, y, s = along(e, west, 3.0, 3.4, 9, 9); S_ = [S.many('cafe', [a], rnd.uniform(0, 6), 1, None, r=1.1, off_road=1.6, off_house=.8) and S.many('umbrella', [a + (.05, .05)], 0, 1, .1 + .8 * ((k // 9 * .37) % 1), r=0, off_road=1., off_house=.2) for k, a in enumerate(p) if (k % 9) < 7]
    lr = [w['p'] for w in ways if w['t'].get('name') == 'Lincoln Road' and w['t'].get('highway') in ('pedestrian', 'footway')]
    for p in lr:
        s = np.arange(4, cum(p)[-1] - 4, 3.2)
        if len(s): q = at(p, s); u = at(p, s + .3) - at(p, s - .3); n = np.c_[-u[:, 1], u[:, 0]] / np.maximum(np.hypot(*u.T), 1e-6)[:, None]; [S.many('cafe', [a + b * o], rnd.uniform(0, 6), 1, None, r=1.1, off_house=1) and S.many('umbrella', [a + b * o], 0, 1, rnd.random(), r=0) for k, (a, b) in enumerate(zip(q, n)) for o in (-3.6, 3.6) if (k % 12) < 7]; [S.many('planter', [a + b * o], 0, 1, None, r=.7) for k, (a, b) in enumerate(zip(q, n)) for o in (-1., 1.) if k % 12 == 9]
    # ---- boats
    pier = [w for w in ways if w['t'].get('man_made') == 'pier']; docks = polys(unary_union([area(w) if area(w) is not None and area(w).area > 3 else LineString(w['p']).buffer(1.1, cap_style='flat') for w in pier] + load('yards')['docks'])); dt = STRtree(segs(docks)); berth = 0
    ashore = polys(unary_union([p for p in parts(docks) if p.distance(LAND) < 4])); shapely.prepare(ashore)          # (breakwaters out in the bay have no berths)
    bas = shapely.box(-2600, 6260, -2380, 6460); shapely.prepare(bas)          # (the marina's basin: full; the private docks along the bay: a boat here and there)
    for g in dt.geometries:
        if not ashore.intersects(g): continue
        c = shapely.get_coordinates(g); d = c[1] - c[0]; L = np.hypot(*d)
        if L < 7: continue
        u = d / L; n = np.array([-u[1], u[0]]); n = -n if docks.contains(Point(c.mean(0) + n * .3)) else n; big = L > 16
        keys = c[0, 1] > 4300; large = big and rnd.random() < (.45 if not keys else .2 if bas.contains(Point(c[0])) else 0); gap = 7.6 if large else 5.4
        for s in np.arange(3.2, L - 2, gap if big else 9.):
            if rnd.random() < (.62 if keys and not bas.contains(Point(c[0])) else .3 if keys else .16): continue
            m = c[0] + u * s; bl = 11 if large else 5.4; k = 'yacht' if large else 'boat'; perp = big; d2 = n if perp else u; o = m + n * ((bl * .75 + 1.) if perp else 2.4)
            if LAND.distance(Point(o)) > 2.5 and docks.distance(Point(o)) > (1.6 if perp else 1.2): berth += S.many(k, [o], yaw_of(d2) + (np.pi if rnd.random() < .5 else 0), (rnd.uniform(.55, .72) if keys else rnd.uniform(.72, .95)) if large else rnd.uniform(.9, 1.3), None, r=3.5 if large else 2.5, water=True, off_road=1)
    bay = shapely.box(-2400, -2600, 1700, 1500).difference(LAND.buffer(35)); shapely.prepare(bay)
    for k in range(260):
        p = rnd.uniform((-2400, -2600), (1700, 1500))
        if bay.contains(Point(p)) and rnd.random() < .5: S.many('boat' if rnd.random() < .7 else 'yacht', [p], rnd.uniform(0, 6.28), rnd.uniform(.8, 1.3), None, r=8, water=True, off_road=20)
    # the Keys: sailing boats at anchor off the bay side, skiffs along the sea walls of the canals
    off = np.array([(-3010, 5560), (-3075, 5640), (-3040, 5480), (-3130, 5700), (-3170, 5610), (-3100, 5790), (-3215, 5760), (-3260, 5850), (-2990, 5400), (-3090, 5530), (-2900, 5330), (-3190, 5480), (-3330, 5930), (-2840, 5150), (-2965, 5250), (-3300, 5700)], float); S.many('boat', off, 2.2 + rnd.normal(0, .15, len(off)), rnd.uniform(1., 1.5, len(off)), None, r=8, water=True, off_road=6)
    kw = LAND.boundary.intersection(shapely.box(-4000, 4400, -1000, 7400)).difference(load('soft').buffer(3)); kb = 0
    for g in segs(LAND.intersection(shapely.box(-4000, 4400, -1000, 7400))):
        if g.length < 9 or kw.distance(g.centroid) > .5: continue
        c = shapely.get_coordinates(g); d = (c[1] - c[0]) / g.length; n = np.array([-d[1], d[0]]); n = -n if LAND.contains(Point(c.mean(0) + n * .4)) else n
        for s in np.arange(5 + rnd.uniform(0, 6), g.length - 4, 13.5):
            o = c[0] + d * s + n * 2.1
            if rnd.random() < .42 and LAND.distance(Point(o + n * 3.2)) > 3 and docks.distance(Point(o)) > 4.5: kb += S.many('boat', [o], yaw_of(d) + (np.pi if rnd.random() < .5 else 0), rnd.uniform(.85, 1.3), None, r=3.4, water=True, off_road=1)
    print('skiffs in the canals', kb)
    # ---- roofs, yards
    for g, h, b, t, z in zip(BD['G'], BD['H'], BD['base'], BD['type'], BD['zone']):
        if t in (5, 6, 13, 14, 15, 16, 10, 18, 19, 20) or g.area < 120: continue
        x0, z0, x1, z1 = g.bounds; q = g.buffer(-2.2)
        if q.is_empty: continue
        shapely.prepare(q); n = int(min(9, g.area / 130 + 1)); c = rnd.uniform((x0, z0), (x1, z1), (n * 5, 2)); c = c[shapely.contains_xy(q, *c.T)][:n]; y = b + (h - 0) if False else None
        top = float(min(land_h(*np.array(g.exterior.coords).T)) - .05 + h)
        for p in c: T_['ac_roof'].append((p[0], top, p[1], rnd.choice([0, np.pi / 2]) + .1 * (z % 2), 1, rnd.random()))
    for e, z in zip(E, ez):
        if e['cls'] == 5 and z in beach + ('downtown', 'brickell', 'overtown', 'wynwood'): [S.many('dumpster', *along(e, sg, 26, 1.15, 9 + 8 * (sg > 0), 6, 6)[:2], r=1.1, off_road=.9, off_house=.65) for sg in (1, -1)]
    for a in areas(lambda t: t.get('landuse') == 'construction'):
        for g in parts(a):
            L = g.exterior.length; s = np.arange(1.75, L, 3.5); q = shapely.get_coordinates(g.exterior.interpolate(s)); d = shapely.get_coordinates(g.exterior.interpolate(s + .5)) - q; S.many('fence', q, yaw_of(np.c_[-d[:, 1], d[:, 0]]), 3.5, .9, r=.3, off_road=.4)
    for w in ways:
        b = w['t'].get('barrier')
        if b in ('fence', 'wall', 'hedge') and len(w['p']) > 1: s = np.arange(1.5, cum(w['p'])[-1], 3.); q = at(w['p'], s); d = at(w['p'], s + .4) - at(w['p'], s - .4); S.many('hedge' if b == 'hedge' else 'fence', q, yaw_of(np.c_[-d[:, 1], d[:, 0]]), 3., .1 if b == 'fence' else .5, r=.3, off_road=.4) if len(s) else 0
    for c, out in [(c, 0.) for c in Y['hedges']] + [(c, 1.) for c, k, v in Y['walls'] if k == 1]:        # clipped hedges in front of the villas, and behind the railings
        L = cum(c)[-1]
        if L < 2.4: continue
        n_ = max(1, round(L / 3.)); s = (np.arange(n_) + .5) * L / n_; q = at(c, s); d = at(c, np.minimum(s + .4, L)) - at(c, np.maximum(s - .4, 0)); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; n = np.c_[-d[:, 1], d[:, 0]]
        if out: n = np.where((S.road.distance(shapely.points(q + n)) > S.road.distance(shapely.points(q - n)))[:, None], n, -n); q = q + n * .75
        S.many('hedge', q, yaw_of(n), L / n_, None, r=1.1, off_road=.9, off_house=.3)
    for c, k, v in Y['walls']:          # colour before the walls: a bush here and there
        if k == 0 and v % 5 < 2 and cum(c)[-1] > 5: q = at(c, np.array([.3, .5, .85]) * cum(c)[-1]); d = at(c, np.array([.35, .55, .9]) * cum(c)[-1]) - q; d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; n = np.c_[-d[:, 1], d[:, 0]]; n = np.where((S.road.distance(shapely.points(q + n)) > S.road.distance(shapely.points(q - n)))[:, None], -n, n); S.many('bush', q + n * .75, rnd.uniform(0, 6.28, 3), rnd.uniform(.8, 1.2, 3), None, r=.7, off_road=1., off_house=.2)
    pr = np.array([p[:2] for p in Y['palms']]); S.many('palm_royal', pr, rnd.uniform(0, 6.28, len(pr)), rnd.uniform(.9, 1.06, len(pr)), None, r=.9, off_road=.6, off_house=.7)
    for i, e in enumerate(E):
        if e['cls'] == 0 and e['e'].max() > 3 and e['L'] > 150: p, y, s = along(e, 1, 260, 16, 60, 60); S.many('billboard', p, y + .5, 1, None, r=3, off_road=2.5, off_house=3)
    for w in ways:
        if w['t'].get('leisure') == 'swimming_pool' and area(w) is not None and area(w).area > 8: a = area(w); c = a.representative_point(); T_['pool'].append((c.x, land_h(c.x, c.y) - .22, c.y, 0, np.sqrt(a.area), rnd.random()))
    for a in Y['pools']: c = a.centroid; T_['pool'].append((c.x, land_h(c.x, c.y) - .22, c.y, 0, np.sqrt(a.area), rnd.random()))
    for w in ways:
        if w['t'].get('amenity') in ('school', 'courthouse', 'police', 'townhall', 'library', 'cruise_terminal') and area(w) is not None: b = area(w).bounds; S.many('flag', [(b[0] - 3, b[3] + 3)], 0, r=.3, off_road=1)
    cn = np.array([w['p'].mean(0) for w in ways if w['t'].get('highway') == 'construction']); S.many('cone', np.concatenate([cn + rnd.normal(0, 3, cn.shape) for _ in range(4)]), 0, r=.3)
    # bollards where a street for walking meets one for cars
    for w in ways:
        if w['t'].get('highway') == 'pedestrian' and area(w) is None and len(w['p']) > 1:
            for a, b in ((w['p'][0], w['p'][1]), (w['p'][-1], w['p'][-2])):
                d = (b - a) / max(np.hypot(*(b - a)), 1e-6); n = np.array([-d[1], d[0]])
                for s in np.arange(0, 9, .5):
                    if S.road.distance(Point(a + d * s)) > 1.2: S.many('bollard', [a + d * s + n * o for o in np.arange(-6, 6.1, 1.5)], 0, 1, None, r=.2, off_road=.6); break
    port(S) if not SOUTH else 0; trees(S, zo); clear(T_); out = {}
    for k in SORTS: a = np.array(T_[k], float).reshape(-1, 6); a = a[np.lexsort((np.floor(a[:, 2] / 64), np.floor(a[:, 0] / 64)))]; out[k] = (np.round(a * [64, 256, 64, 256, 64, 256]) / [64, 256, 64, 256, 64, 256]).astype('f4')
    # nothing grows through the long bridge or stands on the closed one: what is within 13 m of the middle of the deck where that is clear of the ground
    if len(KEY['centre']):
        c_ = LineString(KEY['centre']); over = unary_union([shapely.ops.substring(c_, 38, c_.length - 30).buffer(13), LineString(KEY['stub']).buffer(7.6)])
        for k in out:
            if k not in ('boat', 'yacht', 'lamp_highway') and len(out[k]): out[k] = out[k][~shapely.contains_xy(over, out[k][:, 0], out[k][:, 2])]
    bx.write(OUT + 'things.binz', out, dict(sorts=SORTS), small={k: (1 / 64, 1 / 256, 1 / 64, 1 / 256, 1 / 64, 1 / 256) for k in SORTS}); print({k: len(v) for k, v in out.items()}, 'MB %.2f' % (os.path.getsize(OUT + 'things.binz') / 1e6))

def clear(t):
    """nothing stands where cars drive: what is nearer than 1.15 m to the middle of a lane (a parked car: its body over the lane) goes, and so do cars parked on a crossing or away from every kerb"""
    from lanes import zebra
    low = STRtree([LineString(l['q'][:, :2]) for l in LN if l['q'][:, 2].max() < 4.5 and 'loop' not in l]); zb = STRtree([LineString(w['p']).buffer(1.9) for w in ways if len(w['p']) > 1 and zebra(w['t'])]); lots = RG['lots']; n = {}
    for k, v in t.items():
        if not v or k in ('ac_roof', 'lamp_highway', 'pool', 'yacht', 'boat', 'cruise_ship', 'container'): continue
        a = np.array(v, float); g = shapely.points(a[:, [0, 2]]); ok = np.ones(len(a), bool)
        if k == 'parked':
            f = np.c_[np.sin(a[:, 3]), np.cos(a[:, 3])] * 2.3; s = np.c_[f[:, 1], -f[:, 0]] / 2.3 * .93; c = a[:, [0, 2]]; body = shapely.polygons(np.stack([c + f + s, c + f - s, c - f - s, c - f + s], 1)); q, _ = low.query(body, predicate='dwithin', distance=.95); ok[q] = False; q, _ = zb.query(body, predicate='intersects'); ok[q] = False
            inlot = shapely.contains_xy(lots, *c.T); d = shapely.distance(S_RD.geometries[S_RD.nearest(g)], g); ok &= inlot | (d < 1.75)
        else: q, _ = low.query(g, predicate='dwithin', distance=1.15); ok[q] = False
        if k == 'fig': q, _ = low.query(g, predicate='dwithin', distance=6.2); w = np.zeros(len(a), bool); w[q] = True; w &= ok; t['oak'].extend([r for r, o in zip(v, w) if o]); ok &= ~w          # (its hanging roots come down four metres from the trunk: beside a street an oak stands instead)
        n[k] = int((~ok).sum()); t[k] = [r for r, o in zip(v, ok) if o]
    print('taken off lanes and crossings', {k: v for k, v in n.items() if v})
def port(S):
    """Dodge Island: cruise ships at the terminals on its north side (seen all along the MacArthur Causeway), container stacks and quay cranes on the south side"""
    A, u = np.array([-1974., -454.]), np.array([.9149, .4037]); n = np.array([u[1], -u[0]]); LB = LAND.boundary; shapely.prepare(LB)
    for s in (330, 690, 1050, 1410, 1770, 2130):        # berths ~360 m apart; scale 1 = a ship 300 m long and 38 m wide
        p = A + u * s - n * 60
        while LAND.contains(Point(p)) or LB.distance(Point(p)) < 24.5: p = p + n * 1.
        if LB.distance(Point(p)) < 40: S.t['cruise_ship'].append((*np.r_[p[0], 0, p[1]], yaw_of(-u), rnd.uniform(.86, 1.04), rnd.random()))
    yard = parts(LAND.intersection(shapely.box(-1950, -100, 1400, 1500))); yard = max(yard, key=lambda g: g.area).buffer(-34); free = yard.difference(polys(unary_union([RG['road'].buffer(16), RG['svc'].buffer(5), RG['blds'].buffer(9), RG['solids'].buffer(9)]))); shapely.prepare(free); rows = []
    for v in np.arange(170, 640, 34):         # blocks of 6 rows, 12.19 x 2.44 m boxes, scale = how many on top of each other
        for s in np.arange(300, 3300, 12.9):
            if int(s // 12.9) % 17 == 0: continue
            for k in range(6):
                p = A + u * s - n * (v + k * 2.9)
                if rnd.random() < .8 and free.contains(Point(p + u * 6.5)) and free.contains(Point(p - u * 6.5)): rows.append((p, max(1, int(rnd.normal(3.1, 1.1)))))
    P_ = np.array([p for p, _ in rows]).reshape(-1, 2); y, _, _ = S.W.at(P_[:, 0], P_[:, 1], land_h(*P_.T))
    for (p, k), h in zip(rows, y):
        if np.isfinite(h): S.t['container'].append((p[0], h, p[1], yaw_of(u), min(k, 5), rnd.random())); S.g.setdefault((int(p[0] // 4), int(p[1] // 4)), []).append((*p, 3.))
    for s in np.arange(900, 2900, 210):
        p = A + u * s - n * 300
        while LAND.contains(Point(p)) and s: p = p - n * 1.
        p = p + n * 16
        if yard.buffer(30).contains(Point(p)): S.t['crane'].append((p[0], land_h(*p), p[1], yaw_of(-n), 1, rnd.random()))
def trees(S, zo):
    """mapped trees first, then the crowns that the infrared photograph shows"""
    beach = ('ocean_drive', 'south_beach', 'south_pointe'); isles = ('star_island', 'palm_island', 'venetian', 'sunset_isles', 'brickell_key')
    # what the city planted along its avenues
    ROW = {'Brickell Avenue': 'palm_royal', 'Biscayne Boulevard': 'palm_royal', 'Alton Road': 'palm_royal', 'Dade Boulevard': 'palm_royal', 'Venetian Way': 'palm_royal', 'Star Island Drive': 'palm_royal', 'Palm Avenue': 'palm_royal', 'Ocean Drive': 'palm_coconut', 'Collins Avenue': 'palm_coconut', 'MacArthur Causeway': 'palm_coconut', 'Washington Avenue': 'palm_date', '5th Street': 'palm_date', 'South Pointe Drive': 'palm_date', 'Lincoln Road': 'palm_date', 'Brickell Key Drive': 'palm_date', 'South Miami Avenue': 'palm_date', 'Convention Center Drive': 'palm_royal', '17th Street': 'palm_royal', 'Port Boulevard': 'palm_royal', 'North Miami Avenue': 'palm_sabal'}
    re_ = [e for e in E if e['name'] in ROW and e['e'].max() < .5]; rt = STRtree([LineString(e['p'][:, :2]) for e in re_])
    def row(p):
        """the avenue's own palm for places right beside it"""
        j, d = rt.query_nearest(shapely.points(p), max_distance=17, return_distance=True, all_matches=False); o = np.full(len(p), None, object); o[j[0]] = [ROW[re_[k]['name']] for k in j[1]]; return o
    bank = load('soft'); wetl = KEY['mang'].union(polys(KEY['lag'].intersection(LAND))); shapely.prepare(bank); shapely.prepare(wetl)
    def kind(z, palm, big, r, sandy):
        if z in ('key_largo', 'overseas'): return ('palm_coconut' if r < .58 else 'palm_sabal' if r < .93 else 'palm_royal') if palm else 'seagrape' if r < .34 or sandy else 'fig' if big and r > .9 else 'oak'          # (the oak stands for the gumbo limbos of the hammocks)
        if palm: return 'palm_coconut' if z in beach + isles + ('bayfront', 'macarthur') and r < (.9 if sandy else .6) else 'palm_royal' if r < .82 and z in ('brickell', 'brickell_key', 'downtown', 'star_island', 'palm_island', 'venetian', 'sunset_isles', 'bayfront', 'south_pointe') else 'palm_date' if r > .92 and z in ('brickell', 'south_beach', 'south_pointe', 'downtown') else 'palm_sabal'
        return 'seagrape' if sandy or r < .16 and z in beach else 'fig' if big and r > .72 else 'oak'
    def shift(p):
        """trunks stand beside the road even where the crown hangs over it"""
        g = shapely.points(p); j = S.rd.nearest(g); l = S.rd.geometries[j]; q = shapely.get_coordinates(shapely.line_interpolate_point(l, shapely.line_locate_point(l, g))); d = np.hypot(*(p - q).T); ins = shapely.contains_xy(S.level, *p.T); v = np.where(ins[:, None], q - p, p - q) / np.maximum(d, 1e-3)[:, None]; m = (ins & (d < 2.6)) | (~ins & (d < .9)); return np.where(m[:, None], q + v * .95, p)
    m = [n for n in nodes if n['t'].get('natural') == 'tree']; p = shift(np.array([n['p'] for n in m])); z = zo(p); r = rnd.random(len(p)); own = row(p)
    for i, n in enumerate(m):
        lt = n['t'].get('leaf_type'); palm = lt == 'palm' or n['t'].get('taxon') == 'Arecaceae' or lt is None and (r[i] * 7 % 1) < (.75 if z[i] in beach else .5); S.many(own[i] if palm and own[i] and r[i] < .9 else kind(z[i], palm, False, r[i], False), [p[i]], rnd.uniform(0, 6.28), rnd.uniform(.82, 1.18), None, r=1.4, off_road=.7, off_house=1.1)
    print('mapped trees placed', sum(len(S.t[k]) for k in SORTS[:7]))
    N = photo.nir(); V = photo.ndvi(); found = 0; plan = load('plan'); sand = next(g for n, g in plan if n == 'sand'); near_sand = polys(sand.simplify(1).buffer(45)); shapely.prepare(near_sand); keep = []
    for r0 in range(0, N.shape[0], 2000):
        for c0 in range(0, N.shape[1], 2000):
            a, b = max(r0 - 40, 0), max(c0 - 40, 0); n = np.array(N[a:r0 + 2040, b:c0 + 2040]).astype('f4'); v = np.array(V[a:r0 + 2040, b:c0 + 2040]).astype('f4')
            if v.max() < 140: continue
            veg = nd.gaussian_filter((v > 146).astype('f4'), 1.2); g = n * np.clip((v - 135) / 30, 0, 1)
            sm = nd.gaussian_filter(g, 2.6) - nd.gaussian_filter(g, 7.5); lg = nd.gaussian_filter(g, 5.5) - nd.gaussian_filter(g, 15)
            dens = nd.uniform_filter(veg, 21)
            for lay, size, th in ((lg, 17, 14.), (sm, 9, 11.)):
                pk = (lay == nd.maximum_filter(lay, size)) & (lay > th) & (veg > .55); rr, cc = np.nonzero(pk); k = (rr + a >= r0) & (rr + a < r0 + 2000) & (cc + b >= c0) & (cc + b < c0 + 2000); rr, cc = rr[k], cc[k]; keep.append(np.c_[(cc + b) / 2 + photo.X0, (rr + a) / 2 + photo.Z0, np.full(len(rr), size), lay[rr, cc], dens[rr, cc], v[rr, cc]])
    k = np.concatenate(keep); ok = shapely.contains_xy(LAND, k[:, 0], k[:, 1]); k = k[ok]; k = k[np.lexsort((-k[:, 3], -k[:, 2]))]; p = shift(k[:, :2]); z = zo(p); sd = shapely.contains_xy(near_sand, *p.T); r = rnd.random(len(p)); own = row(p); print('crowns seen', len(k))
    lawn = next(g for n, g in plan if n == 'grass'); shapely.prepare(lawn); bare = (z == 'port') & ~shapely.contains_xy(lawn, *k[:, :2].T)          # blue containers look green to the infrared band
    st_ = STRtree([LineString(e['p'][:, :2]) for i, e in enumerate(E) if e['cls'] in (3, 4) and zo(at(e['p'][:, :2], [e['L'] / 2]))[0] in isles[:4]]); g_ = shapely.points(p); lane_ = np.zeros(len(p), bool); lane_[st_.query(g_, predicate='dwithin', distance=11.)[0]] = True          # (the avenues of the islands belong to their palms)
    for i in range(len(k)):
        if bare[i] or lane_[i] and r[i] < .75: continue
        big = k[i, 2] > 10; dense = k[i, 4]; palm = not big and dense < .62 or big and dense < .3; beachy = z[i] in beach
        if palm is False and beachy and sd[i] and r[i] < .35: palm = True
        s = own[i] if palm and own[i] and r[i] < .9 else kind(z[i], palm, big and dense > .75, r[i], bool(sd[i]) and beachy); sc = rnd.uniform(.8, 1.2) if palm else np.clip(k[i, 3] / 40, .7, 1.3) * (1. if big else .7)
        if k[i, 1] > 4300:          # at the water's edge and in the wetlands of the Keys: mangroves
            q = Point(p[i]); wet_ = wetl.contains(q) or bank.distance(q) < (7 + 9 * r[i])
            if wet_ and not (palm and r[i] < .35 and bank.distance(q) > 2.5): s, sc = 'mangrove', float(np.clip(k[i, 3] / 34, .55, 1.35))
        S.many(s, [p[i]], rnd.uniform(0, 6.28), sc, None, r=1.5 if palm or s == 'mangrove' else 2.9 if big else 2., off_road=.8, off_house=1. if palm else 2.2)
    # the hammocks of the Keys stand as a wall along the streets: the photograph's crowns are only those that rise over the others, so what grows between them is added, thick beside the street and thinner behind
    wood = polys(unary_union([g for g in parts(lawn) if g.area > 900 and g.centroid.y > 4300])); wood = polys(wood.buffer(-5, quad_segs=2).buffer(4.4, quad_segs=2)).difference(KEY['lot'].buffer(7)); shapely.prepare(wood); rl = STRtree([LineString(e['p'][:, :2]) for e in E if 'keys' in e['t'] and e['cls'] < 5]); n0 = sum(len(S.t[k]) for k in ('oak', 'seagrape', 'bush', 'palm_sabal')); x0, z0, x1, z1 = wood.bounds if not wood.is_empty else (0, 0, 0, 0)
    for gap, reach in ((4.3, 30), (7., 62), (11., 150)):
        g = np.stack(np.meshgrid(np.arange(x0, x1, gap), np.arange(z0, z1, gap)), -1).reshape(-1, 2); g = g + rnd.uniform(-.42, .42, g.shape) * gap if len(g) else g
        if not len(g): continue
        g = g[shapely.contains_xy(wood, *g.T)]; near_ = np.zeros(len(g), bool); near_[rl.query(shapely.points(g), predicate='dwithin', distance=reach)[0]] = True; g = g[near_]; u = rnd.random(len(g)); wet_ = shapely.contains_xy(wetl, *g.T) | shapely.dwithin(bank, shapely.points(g), 12); order_ = rnd.permutation(len(g)); g, u, wet_ = g[order_], u[order_], wet_[order_]; big_ = gap > 5
        for sort, lo, hi, s0, s1, rr in (('mangrove', -1, 9, .6, 1.1, 1.5), ('oak', 0, .50, .5, .86, 1.9), ('seagrape', .50, .76, .7, 1.15, 1.6), ('palm_sabal', .76, .86, .45, .8, 1.1), ('bush', .86, 1, 1., 1.7, 1.)):
            m = wet_ if sort == 'mangrove' else ~wet_ & (u >= lo) & (u < hi); k_ = int(m.sum()); S.many(sort, g[m], rnd.uniform(0, 6.28, k_), rnd.uniform(s0, s1, k_) * (1.15 if big_ else 1), None, r=rr, off_road=1.6, off_house=2.2)
    print('undergrowth of the hammocks', sum(len(S.t[k]) for k in ('oak', 'seagrape', 'bush', 'palm_sabal')) - n0)
    # low green: along fronts and in the dunes
    veg = next(g for n, g in plan if n == 'grass'); q = [g for g in parts(veg) if 10 < g.area < 260]; c = np.array([g.representative_point().coords[0] for g in q]); S.many('bush', c, rnd.uniform(0, 6.28, len(c)), rnd.uniform(.7, 1.4, len(c)), None, r=.8, off_road=.8)
if __name__ == '__main__': main()
