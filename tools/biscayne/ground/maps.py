"""What the ground's shaders need to know beyond the triangles, from the geo builder's work files (assets-src/biscayne/geo/work):
 lines.binz   road edges, edges between hard and soft ground, lanes: straight pieces sorted by tile (the loader paints distance maps from them)
 decals.binz  covers, grates, patches, cracks, laid out once for the whole city
 shore.json   where the sea begins at every z of the ocean beach
 water.webp   colour of the water from the aerial photograph without boats, wakes and land (rgb), and how deep it is (alpha: 255 = shore, 0 = 80 m out and more)
Run: tools/biscayne/heavy.sh cpu assets-src/biscayne/venv/bin/python tools/biscayne/ground/maps.py [lines decals shore water]"""
import os, sys
sys.path[:0] = ['tools/biscayne/geo', 'tools/biscayne']
from base import *
DST = os.environ.get('GROUND_OUT', 'public/biscayne/ground/'); os.makedirs(DST, exist_ok=True); T = 256
def segs(g):
    """edges with the inside on their left (x to the right, z up)"""
    from shapely.geometry.polygon import orient
    o = []
    for q in shapely.get_parts(shapely.get_rings([orient(p, 1.) for p in shapely.get_parts(g)])): c = shapely.get_coordinates(q); o.append(np.c_[c[:-1], c[1:]])
    return np.concatenate(o)
def by_tile(s, tiles, extra=None):
    """each piece belongs to the tile of its middle; long ones are cut"""
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]); k = np.maximum(np.ceil(L / 60).astype(int), 1); i = np.repeat(np.arange(len(s)), k); j = np.concatenate([np.arange(n) for n in k]) if len(k) else i; t0, t1 = (j / k[i])[:, None], ((j + 1) / k[i])[:, None]; a, b = s[i, :2], s[i, 2:4]; r = np.c_[a + (b - a) * t0, a + (b - a) * t1]
    c = np.floor((r[:, :2] + r[:, 2:]) / 2 / T).astype(int); key = {t: n for n, t in enumerate(tiles)}; q = np.array([key.get((x, z), -1) for x, z in c]); ok = q >= 0; o = np.argsort(q[ok], kind='stable'); st = np.searchsorted(q[ok][o], np.arange(len(tiles) + 1)); return r[ok][o].astype('f4'), st.astype('u4'), (extra[i][ok][o] if extra is not None else None)
def whole(g):
    """without the hair-thin slits where two regions meet: both of their edges lie on one line, no dot could tell which side it is on, and the gutter's concrete was drawn in loops all over the junction"""
    cl = g.buffer(.1, join_style='mitre', mitre_limit=2).buffer(-.1, join_style='mitre', mitre_limit=2); thin = lambda q: q.area < .12 * q.length / 2
    add = [p.buffer(.01) for p in shapely.get_parts(cl.difference(g)) if p.geom_type == 'Polygon' and p.length > 1]; g = polys(unary_union([g, *add])); n = 0; o = []
    for p in shapely.get_parts(g): h = [r for r in p.interiors if not thin(shapely.Polygon(r))]; n += len(p.interiors) - len(h); o.append(shapely.Polygon(p.exterior, h))
    print('slits closed', len(add), 'thin holes', n); return unary_union(o)
def lines():
    tiles = [tuple(t) for t in json.load(open(OUT + 'map.json'))['tiles']]; R, plan = load('regions'), dict(load('plan')); road = whole(polys(unary_union([R['road'], R['solids']]))).simplify(.03)
    edge = segs(road); soft = segs(polys(unary_union([plan[k] for k in ('grass', 'sand', 'dirt', 'ballast', 'median')])).simplify(.25))[:, [2, 3, 0, 1]]; print('edges', len(edge), len(soft))
    n, meta = bx.read(OUT + 'net.binz'); P, S = n['lp'], n['ls']; rows, ex = [], []; g = land_h(P[:, 0], P[:, 2])
    # how old the asphalt is: one number for a street from junction to junction (90 bleached almost white to 150 grey; 20 to 50 laid lately, dark), now and then a single lane was laid anew. 255 = a way through a junction. The order matters: between two numbers the shader sees everything in between
    E = load('roads')['E']; et = STRtree([LineString(e['p'][:, :2]) for e in E]); rg = np.random.default_rng(23); nb_ = {}; [nb_.setdefault(k, []).append(i) for i, e in enumerate(E) for k in (e['n0'], e['n1'])]; era = rg.random(len(E)); era = np.array([np.mean([era[i], *(era[q] for k in (E[i]['n0'], E[i]['n1']) for q in nb_[k] if E[q]['name'] == E[i]['name'])]) for i in range(len(E))]); laid = np.where((rg.random(len(E)) < .15) & (np.array([e['cls'] for e in E]) < 5), rg.integers(20, 50, len(E)), 90 + np.clip((era - .5) * 1.7 + .5, 0, 1) * 60).astype(int)
    def years(p): m = len(p) // 2; q = (p[m - 1][[0, 2]] + p[m][[0, 2]]) / 2; v = laid[et.nearest(Point(q))]; return int(rg.integers(35, 60)) if v >= 90 and rg.random() < .05 else int(v)
    for l in range(len(S) - 1):
        p = P[S[l]:S[l + 1]]
        if len(p) < 2 or n['cls'][l] > 4: continue
        code = 255 if n['kind'][l] == 1 else years(p)
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]; low = (p[:, 1] - g[S[l]:S[l + 1]]) < 2.6; stop = n['sig'][l] >= 0 or n['stop'][l] == 1
        # keep only the corners a lane really has
        q = p[:, [0, 2]]; keep = [0]
        for i in range(1, len(q) - 1):
            a = q[keep[-1]]; u = q[i + 1] - a; w = q[i] - a
            if abs(u[0] * w[1] - u[1] * w[0]) / max(np.hypot(*u), 1e-6) > .05 or d[i] - d[keep[-1]] > 14 or low[i] != low[keep[-1]]: keep.append(i)
        keep.append(len(q) - 1)
        for a, b in zip(keep[:-1], keep[1:]):
            if low[a]: rows.append([*q[a], *q[b]]); br = lambda x: np.clip(1 - (d[-1] - x) / 45, 0, 1) if stop else 0.; ex.append([br(d[a]) * 255, br(d[b]) * 255, code])
    e, es, _ = by_tile(edge, tiles); s, ss, _ = by_tile(soft, tiles); a, as_, x = by_tile(np.array(rows), tiles, np.array(ex)); q, q2 = (1 / 32,) * 4, (1 / 8,) * 4
    # quays and banks: walls for whoever swims against them
    b = segs(LAND.simplify(.4)); m = (b[:, :2] + b[:, 2:]) / 2; k = (m[:, 0] > B[0] + 1) & (m[:, 0] < B[2] - 1) & (m[:, 1] > B[1] + 1) & (m[:, 1] < B[3] - 1); sh = np.array(json.load(open(OUT + 'water.json'))['beach']); st_ = LineString(sh).buffer(15); shapely.prepare(st_); k &= ~shapely.contains_xy(st_, *m.T); b, m = b[k], m[k]; sea = np.c_[b, np.full(len(b), -4.), land_h(m[:, 0], m[:, 1]) - .06].astype('f4')
    bx.write(DST + 'lines.binz', dict(edge=e, edgeStart=es, soft=s, softStart=ss, lane=a, laneStart=as_, laneInfo=x.astype('u1'), sea=sea), dict(tiles=tiles), small=dict(edge=q, soft=q2, lane=q2, sea=(1 / 32,) * 6)); print('lines', len(e), len(s), len(a), os.path.getsize(DST + 'lines.binz') / 1e6, 'MB')
COVER, STORM, COVER2, BOXLID, GRATE, PATCH, DAMAGE, SEAL, SEAL2, CRACK, SLABLID, CRACK2, BIKE, CHEVRON, STREAKS, SPRAY, KNOBS, GHOST = range(18)   # (12 to 15: decals2.py; 5 to 9, 11, 16, 17 are worked out in ground/roads.ts without a picture)
def decals():
    from sample import World
    W = World(); E = load('roads')['E']; rng = np.random.default_rng(11); rows = []; road = load('regions')['road']; shapely.prepare(road); inner = road.buffer(-.9); shapely.prepare(inner)
    def put(x, z, near, yaw, sx, sz, t, seed=None): rows.append((x, z, near, yaw, sx, sz, t, rng.random() if seed is None else seed))
    for i, e in enumerate(E):
        L = cum(e['p'][:, :2])[-1]
        if e['cls'] == 5 or L < 8: continue
        q = np.c_[e['p'][:, :2], e['e']]; wl, wr = e['wl'], e['wr']; high = np.max(e['e']) > 1.5; bad = np.clip(rng.beta(1.6, 2.6) * (1.1 if e['cls'] >= 3 else .7), 0, 1); off = np.array(e['off']); lw = e['lw']
        def at_(s, o): a = at(q, [s, min(s + .5, L)]) if s + .5 < L else at(q, [s - .5, s]); u = a[1, :2] - a[0, :2]; u = u / max(np.hypot(*u), 1e-6); c = at(q, [s])[0]; return c[0] - u[1] * o, c[1] + u[0] * o, c[2], np.arctan2(u[0], u[1])
        def spots(gap, lo=4): s = lo + rng.random() * gap; o = []; 
        def every(gap):
            s = rng.random() * gap + 3
            while s < L - 3: yield s; s += gap * rng.uniform(.5, 1.6)
        if high:      # bridges only get small patches
            for s in every(60): x, z, y, a = at_(s, rng.uniform(-max(wl - 1.5, 0), max(wr - 1.5, .01))); put(x, z, y, a, rng.uniform(.5, 1.2), rng.uniform(.8, 2.5), PATCH, rng.random() * .97)
            continue
        # every repair has a reason, and is cut square to the street: new asphalt round a cover, a service pipe from the kerb, a trench along a lane or right across, a pothole in a wheel track
        young = lambda: rng.random() * .97
        for s in every(46):
            x, z, y, a = at_(s, rng.choice(off) + rng.choice([-.1, .1, lw / 2 - .7]))
            if rng.random() < .5: q_ = rng.random() < .55; w = rng.uniform(1.15, 1.4) if q_ else rng.uniform(1.3, 1.9); put(x, z, y, a, w, w if q_ else w * rng.uniform(1, 1.3), PATCH, .982 + rng.random() * .017 if q_ else young())
            put(x, z, y, a + rng.random() * .6, .72, .72, rng.choice([COVER, COVER, STORM, COVER2]))
        for s in every(85 / (.3 + bad)):
            sg, w = ((1, wr), (-1, wl))[rng.integers(2)]; n = rng.uniform(1.4, max(min(w - .8, 4.5), 1.5)); x, z, y, a = at_(s, sg * (w - .50 - n / 2)); put(x, z, y, a, n, rng.uniform(.8, 2.1), PATCH, young())
        for s in every(75 / (.15 + bad)): o = rng.choice(off) + rng.choice([-.84, .84]) + rng.normal() * .12; x, z, y, a = at_(s, o); put(x, z, y, a, rng.uniform(.5, .95), rng.uniform(.55, 1.5), PATCH, young())
        straight = lambda a, b: abs(np.angle(np.exp(1j * (at_(a, 0)[3] - at_(b, 0)[3])))) < .012
        if rng.random() < .42 * (.4 + bad) and L > 25:
            s = rng.uniform(6, L - 14); se = young()
            if rng.random() < .5:
                o = rng.choice(off) + rng.uniform(-.9, .9); w = rng.uniform(.65, 1.15); e_ = min(L - 5, s + rng.uniform(10, 55))
                while s < e_ - 3:
                    n = min(18., e_ - s)
                    if not straight(s, s + n): break
                    x, z, y, a = at_(s + n / 2, o); put(x, z, y, a, w, n + .02, PATCH, se); s += n
            else: a0, b0 = (-wl + .5, wr - .5) if rng.random() < .6 else ((-wl + .5, 0) if rng.random() < .5 else (0, wr - .5)); n = b0 - a0; x, z, y, a = at_(s, (a0 + b0) / 2); (put(x, z, y, a, n, rng.uniform(.7, 1.1), PATCH, se) if 1 < n < 19 else None)
        if bad > .38:
            for s in every(80 / bad): x, z, y, a = at_(s, rng.choice(off) + rng.choice([-.8, .8])); put(x, z, y, a, rng.uniform(.8, 1.5), rng.uniform(1.6, 3.6), DAMAGE)
        # cracks open along the paver's seams (3.3 m apart, STRIP in roads.ts) and in the wheel tracks, and right across every dozen metres; in some streets tar was poured into nearly all of them
        filled = .85 if rng.random() < .30 else .08; pick = lambda: rng.choice([SEAL, SEAL2]) if rng.random() < filled else rng.choice([CRACK, CRACK2]); ks = np.arange(np.ceil((-wl + 1.2) / 3.3), np.floor((wr - 1.2) / 3.3) + 1)
        for s in every(24 / (.08 + bad)):
            o = rng.choice(ks) * 3.3 + rng.normal() * .04 if rng.random() < .55 and len(ks) else rng.choice(off) + rng.choice([-1, 1]) * rng.uniform(.6, 1.1); n = rng.uniform(3, 15); s = min(s, max(L - n - 2, 2)); n = min(n, L - s - 1)
            if n > 2 and straight(s, s + n): x, z, y, a = at_(s, o); put(x, z, y, a, n, .1, pick())
        for s in every(19 / (.06 + bad)): sg = rng.choice([-1, 1]); w = wr if sg < 0 else wl; o = -sg * (w - .52) if rng.random() < .6 else -sg * rng.uniform(0, max(w - 1, .1)); x, z, y, a = at_(s, o); n = min(rng.uniform(2, 9), w - .52 + (wl if sg < 0 else wr) - .6); put(x, z, y, a - sg * np.pi / 2 + rng.normal() * .06, n, .1, pick())
        if rng.random() < .16 and L > 40 and len(off) > 1:      # the old line beside the new one, from before the lanes were moved
            s = rng.uniform(8, L - 26); o = rng.choice(off) + lw / 2 + rng.choice([-1, 1]) * rng.uniform(.32, .6)
            if straight(s, s + 16): x, z, y, a = at_(s + 8, o); put(x, z, y, a, .11, rng.uniform(9, 16), GHOST)
        for sg, w in ((1, wr), (-1, wl)):
            for s in every(70): x, z, y, a = at_(s, sg * (w - .36)); put(x, z, y, a + np.pi / 2, 1.25, .72, GRATE)
            for s in every(34): x, z, y, a = at_(s, sg * (w + rng.uniform(.8, 1.4))); put(x, z, y, a, .62, .62, rng.choice([BOXLID, SLABLID]))
    # Dec 26: bicycles and chevrons on the green lanes, tyres' streaks before the lights, what pipe men spray
    green = []
    for ix, iz in json.load(open(OUT + 'map.json'))['tiles']:
        g, _ = bx.read(f'{OUT}g_{ix}_{iz}.binz')
        if 'midx' in g and len(g['midx']): t_ = np.asarray(g['midx']).reshape(-1, 3); t_ = t_[np.asarray(g['mcol'])[t_[:, 0]] == 2]; p = np.asarray(g['mpos'], float).reshape(-1, 3)[:, [0, 2]] + (ix * 256, iz * 256); a = p[t_]; green.append(a[np.abs((a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0])) > .002])
    green = np.concatenate(green); GT = STRtree(shapely.polygons(np.concatenate([green, green[:, :1]], 1))); on = lambda x, z: len(GT.query(Point(x, z), predicate='intersects')) > 0; n_, _ = bx.read(OUT + 'net.binz'); P_, S_ = n_['lp'].astype(float), n_['ls'].astype(int); had = []
    for l in range(len(S_) - 1):
        p = P_[S_[l]:S_[l + 1]]
        if n_['kind'][l] or n_['cls'][l] > 4 or len(p) < 3 or p[:, 1].max() > 5: continue
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]; w = float(n_['width'][l])
        def lane(s): a, b = (np.array([np.interp(v, d, p[:, k]) for k in range(3)]) for v in (max(s - .5, 0), min(s + .5, d[-1]))); u = (b - a)[[0, 2]]; return (a + b) / 2, u / max(np.hypot(*u), 1e-6)
        s = 9 + rng.random() * 6
        while s < d[-1] - 6:
            c, u = lane(s); s += 2.5; hit = False
            for sg in (1, -1):
                n = np.array([-u[1], u[0]]) * sg; e = [on(*(c[[0, 2]] + n * (w / 2 + v))) for v in (.4, 1.2, 1.9, 2.3)]
                if not all(e[:2]): continue
                two = all(e); q = c[[0, 2]] + n * (w / 2 + (.72 if two else .95))
                if any((q[0] - h[0]) ** 2 + (q[1] - h[1]) ** 2 < 17 ** 2 for h in had): continue
                had.append(q); 
                for o, back in ((0, sg < 0), (1.25, sg > 0)) if two else ((0, False),):
                    f = -u if back else u; v = q + n * o; ya = np.arctan2(f[0], f[1]) + np.pi; put(v[0], v[1], 0, ya, .92, 1.75, BIKE, 0.); put(v[0] + f[0] * 2.0, v[1] + f[1] * 2.0, 0, ya, .85, 1.3, CHEVRON, 0.)
        if (n_['sig'][l] >= 0 and rng.random() < .55) or rng.random() < .03:
            c, u = lane(max(d[-1] - rng.uniform(4.5, 9), 1)); q = c[[0, 2]] + np.array([-u[1], u[0]]) * rng.normal() * .25; put(q[0], q[1], 0, np.arctan2(u[0], u[1]) + rng.normal() * .03, 2.05, rng.uniform(5, 9), STREAKS, 0.)
        if rng.random() < .16: c, u = lane(rng.random() * d[-1]); q = c[[0, 2]] + np.array([-u[1], u[0]]) * rng.uniform(-.2, w / 2); put(q[0], q[1], 0, rng.random() * 6.28, 1.25, 1.25, SPRAY, 0.)
    # yellow plates with knobs where a crossing meets the pavement, square to the kerb
    wp, we, wk = n_['wp'].astype(float), n_['we'].astype(int), n_['wk']; rb = STRtree(shapely.get_parts(road)); nk_ = 0; seen_ = []
    for a, b in we[wk == 1]:
        A_, B_ = wp[a][[0, 2]], wp[b][[0, 2]]; u = B_ - A_; l_ = np.hypot(*u)
        if l_ < 4 or max(wp[a][1], wp[b][1]) > 4: continue
        u = u / l_; mid = Point((A_ + B_) / 2); hit = rb.query(mid, predicate='intersects')
        if not len(hit): continue
        poly = rb.geometries[hit[0]]; cut = LineString([A_ - u * 3, B_ + u * 3]).intersection(poly); cut = min(shapely.get_parts(cut), key=lambda g: g.distance(mid)) if not cut.is_empty else None
        if cut is None or cut.geom_type != 'LineString': continue
        for q in (cut.coords[0], cut.coords[-1]):
            q = np.array(q); rings = shapely.get_parts(shapely.get_rings(poly)); ri = rings[np.argmin(shapely.distance(rings, Point(q)))]; t_ = ri.project(Point(q)); c0, c1 = (np.array(ri.interpolate((t_ + v) % ri.length).coords[0]) for v in (-.4, .4)); t = (c1 - c0) / max(np.hypot(*(c1 - c0)), 1e-6); nn = np.array([-t[1], t[0]]); out = q - np.array(mid.coords[0]); nn *= np.sign(nn @ out) or 1
            if nn @ out / max(np.hypot(*out), 1e-6) < .75: nn = out / np.hypot(*out)
            v = q + nn * .50
            if any((v[0] - h[0]) ** 2 + (v[1] - h[1]) ** 2 < 2.2 for h in seen_[-60:]): continue
            seen_.append(v); nk_ += 1; put(v[0], v[1], 0, np.arctan2(nn[0], nn[1]), 1.22, .61, KNOBS)
    print('plates', nk_)
    r = np.array(rows, float); y, k, _ = W.at(r[:, 0], r[:, 1], land_h(r[:, 0], r[:, 1]) + r[:, 2]); t = r[:, 6]; side_ = np.isin(t, (BOXLID, SLABLID, KNOBS)); half = np.hypot(r[:, 4], r[:, 5]) / 2
    ok = np.isfinite(y) & np.where(side_, np.isin(k, (2, 1, 7, 13)), np.isin(k, (0, 8)))
    ed = STRtree(shapely.linestrings(segs(polys(road)).reshape(-1, 2, 2))); near_ = shapely.distance(ed.geometries[ed.nearest(shapely.points(r[:, :2]))], shapely.points(r[:, :2])); ok &= (t != GRATE) | (near_ < .62)          # (grates belong at a kerb, not where two carriageways meet)
    # nothing may hang over the kerb: every corner has to lie on the same sort of ground
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        c, s = np.cos(r[:, 3]), np.sin(r[:, 3]); dx, dz = a * r[:, 4] / 2, b * r[:, 5] / 2; X, Z = r[:, 0] + c * dx + s * dz, r[:, 1] - s * dx + c * dz; yy, kk, _ = W.at(X, Z, np.nan_to_num(y)); loose = np.isin(t, (SEAL, SEAL2, CRACK, CRACK2, STREAKS, GHOST, DAMAGE)); ok &= loose | (np.isfinite(yy) & (np.abs(yy - y) < np.where(t == PATCH, .30, .09)) & np.where(side_, np.isin(kk, (2, 1, 7, 13)), np.isin(kk, (0, 8))))
    fr_ = W.at(r[:, 0] - np.sin(r[:, 3]) * .85, r[:, 1] - np.cos(r[:, 3]) * .85, np.nan_to_num(y))[0]; ok &= (t != KNOBS) | (np.abs(np.nan_to_num(fr_, nan=9) - y) < .075)          # (only where the kerb is let down)
    # what is drawn first lies lowest: old lines, cracks, then repairs over them, then streaks, covers and signs
    lay = np.zeros(18, int); lay[[PATCH]] = 1; lay[[STREAKS, SPRAY]] = 2; lay[[COVER, STORM, COVER2, BOXLID, GRATE, SLABLID, BIKE, CHEVRON, KNOBS]] = 3; r[:, 2] = np.nan_to_num(y); r = r[ok]; r = r[np.argsort(lay[r[:, 6].astype(int)], kind='stable')]; tk = np.floor(r[:, :2] / T).astype(int); tiles = [tuple(v) for v in json.load(open(OUT + 'map.json'))['tiles']]; key = {v: n for n, v in enumerate(tiles)}; q = np.array([key.get(tuple(v), 9999) for v in tk]); r = r[q < 9999]; q = q[q < 9999]; o = np.argsort(q, kind='stable'); r = r[o]; q = q[o]; st = np.searchsorted(q, np.arange(len(tiles) + 1)).astype('u4')
    r[:, 3] = np.mod(r[:, 3], 2 * np.pi); bx.write(DST + 'decals.binz', dict(p=r[:, :3].astype('f4'), s=r[:, 3:6].astype('f4'), t=r[:, 6].astype('u1'), seed=np.minimum(r[:, 7] * 255, 255).astype('u1'), start=st), dict(tiles=tiles), small=dict(p=(1 / 32, 1 / 32, 1 / 16), s=(1 / 64, 1 / 64, 1 / 64))); print('decals', len(r), 'of', len(rows), np.bincount(r[:, 6].astype(int)), os.path.getsize(DST + 'decals.binz') / 1e6)
def shore():
    b = np.array(json.load(open(OUT + 'water.json'))['beach']); o = np.argsort(b[:, 1]); b = b[o]; zs = np.arange(-3000, 1304, 4.); x = np.interp(zs, b[:, 1], b[:, 0]); from scipy.ndimage import gaussian_filter1d; x = gaussian_filter1d(x, 1.2, mode='nearest'); json.dump(dict(z0=-3000, dz=4, x=[round(float(v), 2) for v in x]), open(DST + 'shore.json', 'w'), separators=(',', ':')); print('shore', len(x), x.min(), x.max(), 'monotone', (np.diff(b[:, 1]) > 0).all())
def boats():
    """rounds for the boats that are under way: along the shores of every open stretch of water, clear of land, bridges, docks and moorings -> boats.json { loops: [[x, z, x, z ...], ...] } (a point every 24 m)"""
    RG = load('regions'); th, _ = bx.read(OUT + 'things.binz'); no = [LAND.buffer(38), load('docks').buffer(30), unary_union([p['poly'] for p in RG['pc']]).buffer(16)]; w = polys(BOX.buffer(-60).difference(polys(unary_union(no)))); moor = np.concatenate([th[k][:, [0, 2]] for k in ('boat', 'yacht')]); mt = STRtree(shapely.points(moor)); out = []
    for p in sorted(parts(polys(w.buffer(-14).buffer(14))), key=lambda p: -p.area)[:9]:
        for inset in (22, 70):
            for q in parts(polys(p.buffer(-inset))):
                if q.exterior.length < 900: continue
                r = polys(Polygon(q.exterior).buffer(-24, quad_segs=6).buffer(24, quad_segs=6)); 
                for u in parts(r):
                    l = u.exterior; n = int(l.length / 24); s = np.arange(n) * l.length / n; c = shapely.get_coordinates(l.interpolate(s)); from scipy.ndimage import gaussian_filter1d; c = gaussian_filter1d(c, 1.2, axis=0, mode='wrap'); near = np.array([len(mt.query(Point(a).buffer(13), predicate='intersects')) for a in c]); wet = shapely.contains_xy(w, *c.T)
                    if n > 30 and wet.all() and (near > 0).mean() < .04: out.append([round(float(v), 1) for a in c for v in a]); print('  round', round(l.length), 'moorings near', int((near > 0).sum()), c[0].round().tolist())
    json.dump(dict(loops=out), open(DST + 'boats.json', 'w'), separators=(',', ':')); print('boats: rounds', len(out), os.path.getsize(DST + 'boats.json') // 1024, 'KB')
WX, WZ, WS = (-4900, -2850), (5100, 3150), 4.9
def water():
    """land, boats, wakes and shadows of towers go; what is left is spread under them"""
    from PIL import Image; from scipy import ndimage as nd; import photo, cv2
    W, H = 2048, 1228; a = np.array(photo.rgb()[::2, ::2]); a = cv2.resize(a, (W * 2, H * 2), interpolation=cv2.INTER_AREA); hh, ww = H * 2, W * 2; m = np.ones((hh, ww), 'u1'); sx, sz = ww / 10000, hh / 6000
    f = lambda g: [np.round((shapely.get_coordinates(r) - (-4900, -2850)) * (sx, sz)).astype(np.int32) for r in shapely.get_parts(shapely.get_rings(shapely.get_parts(g)))]
    land = np.zeros((hh, ww), 'u1'); cv2.fillPoly(land, f(LAND), 1); dist = cv2.distanceTransform(1 - land, cv2.DIST_L2, 5) / sx; c = a.astype('f4'); lum = c.mean(2); med = cv2.medianBlur(cv2.resize(a, (ww // 4, hh // 4), interpolation=cv2.INTER_AREA), 9).astype('f4'); med = cv2.resize(med, (ww, hh), interpolation=cv2.INTER_CUBIC); sat = c.max(2) - c.min(2)
    bad = (land > 0) | (np.abs(c - med).max(2) > 20) | (sat < 26) | (c[..., 0] > c[..., 2] + 14); bad = cv2.dilate(bad.astype('u1'), np.ones((5, 5), 'u1')) > 0; ocean = np.zeros_like(bad)
    w = (~bad).astype('f4'); c = np.where(bad[..., None], 0, c); out = np.zeros_like(c); have = np.zeros((hh, ww), 'f4')
    for s in (2, 5, 12, 30, 80, 200):      # holes are filled from their surroundings, near ones first
        d = cv2.GaussianBlur(w, (0, 0), s); q = cv2.GaussianBlur(c, (0, 0), s) / np.maximum(d, 1e-6)[..., None]; t = np.clip(d * (6 if s < 100 else 1e4), 0, 1) * (1 - have); out += q * t[..., None]; have += t
    k = cv2.GaussianBlur(w, (0, 0), 1.5)[..., None]; c = c + 0; out = np.where(w[..., None] > 0, c * k + out * (1 - k), out)
    # the two flights of the photograph differ east of x = 3300 in the south: carried over smoothly
    im = cv2.resize(out, (W, H), interpolation=cv2.INTER_AREA); al = 255 - np.clip(cv2.resize(dist.astype('f4'), (W, H)), 0, 80) / 80 * 255; al = np.maximum(al, 3)          # (where the picture is wholly transparent the packer throws its colours away)
    slow = cv2.GaussianBlur(im, (0, 0), 14); lu = im.mean(2, keepdims=True) / np.maximum(slow.mean(2, keepdims=True), 1); im = np.where(lu < .82, slow * .86, np.where(lu > 1.3, slow * 1.25, im)); im = cv2.GaussianBlur(im, (0, 0), 1.2)          # blots left by shadows of ships and bridges
    Image.fromarray(np.dstack([im, al]).clip(0, 255).astype('u1'), 'RGBA').save(DST + 'water.webp', quality=84, method=6, alpha_quality=90, exact=True); Image.fromarray(im.clip(0, 255).astype('u1')).save('assets-src/biscayne/ground/water.jpg'); print('water', os.path.getsize(DST + 'water.webp') / 1e6)
if __name__ == '__main__':
    for n in sys.argv[1:] or ['lines', 'decals', 'shore', 'water', 'boats']: globals()[n]()
